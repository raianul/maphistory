"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { TurnstileProvider, useTurnstile } from "./Turnstile";
import {
  bn,
  FREE_TEXT_MAX,
  filledCategories,
  isRequired,
  JELA_CATEGORIES,
  NICKNAME_MAX,
  PICKS_PER_CATEGORY,
  possessive,
  REQUIRED_CATEGORIES,
  type JelaCandidate,
  type JelaCategory,
  type JelaItems,
  type JelaPick,
} from "@/lib/jela/shared";

/*
 * "আমার জেলার সেরা ৩": one category at a time. Two are always there (জায়গা and বুলি); the others
 * are added from "আরও যোগ করুন". A new category starts filled with its top 3 suggestions, so a
 * visitor can make the card in one tap and only swaps what they disagree with. Tap suggestions (our
 * places first, then the AI-prepared ones, labelled), search them, or write your own (not for
 * people); picks are ordered 1, 2, 3 in the order tapped, ↑ moves one up. Then an optional name and
 * the invisible bot check, and the list is saved: its page shows the card.
 */

const SHOWN = 12;
const tagOf = (c: JelaCandidate) => (c.origin === "place" ? "মানচিত্রে আছে" : c.origin === "visitor" ? "পাঠকদের পছন্দ" : "✦ AI-প্রস্তাব");
const samePick = (a: JelaPick, b: JelaPick) => (a.cid != null && a.cid === b.cid) || (!!a.place && a.place === b.place) || a.name === b.name;
const toPick = (c: JelaCandidate): JelaPick => (c.id != null ? { name: c.name, cid: c.id } : { name: c.name, place: c.place! });

export function ListBuilder({
  district,
  suggestions,
  initial,
  turnstileKey,
}: {
  district: { slug: string; name: string };
  suggestions: JelaCandidate[];
  initial: { items: JelaItems; nickname: string } | null;
  turnstileKey: string | null;
}) {
  const router = useRouter();
  /** A category's top suggestions, as picks: what a slot starts with. */
  const topPicks = (key: JelaCategory) => suggestions.filter((s) => s.category === key).slice(0, PICKS_PER_CATEGORY).map(toPick);
  const [items, setItems] = useState<JelaItems>(() => {
    const start: JelaItems = { ...(initial?.items ?? {}) };
    for (const k of REQUIRED_CATEGORIES) if (!start[k]?.length) start[k] = topPicks(k);
    return start;
  });
  // The optional categories in this list: those it already has, and those added since.
  const [extra, setExtra] = useState<JelaCategory[]>(() => filledCategories(initial?.items ?? {}).filter((k) => !isRequired(k)));
  const active = JELA_CATEGORIES.filter((k) => k.required || extra.includes(k.key));
  const optional = JELA_CATEGORIES.filter((k) => !k.required && !extra.includes(k.key));
  const [cat, setCat] = useState(0);
  const [step, setStep] = useState<"pick" | "name">("pick");
  const [q, setQ] = useState("");
  const [why, setWhy] = useState(false);
  const [all, setAll] = useState(false);
  const [own, setOwn] = useState("");
  const [nickname, setNickname] = useState(initial?.nickname ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const c = active[Math.min(cat, active.length - 1)];
  const picks = items[c.key] ?? [];
  const filled = filledCategories(items);
  const missing = REQUIRED_CATEGORIES.filter((k) => !items[k]?.length);
  const ready = missing.length === 0;
  const of = possessive(district.name);

  const pool = suggestions.filter((s) => s.category === c.key);
  const query = q.trim().toLowerCase();
  const found = query ? pool.filter((s) => s.name.toLowerCase().includes(query)) : pool;
  const list = all || query ? found : found.slice(0, SHOWN);

  useEffect(() => {
    track("jela_builder_open", { district: district.slug });
  }, [district.slug]);

  function setPicks(key: JelaCategory, next: JelaPick[]) {
    setItems((prev) => ({ ...prev, [key]: next }));
    setError(null);
  }

  function toggle(p: JelaPick) {
    const at = picks.findIndex((x) => samePick(x, p));
    if (at >= 0) return setPicks(c.key, picks.filter((_, i) => i !== at));
    if (picks.length >= PICKS_PER_CATEGORY) return setError(`${bn(PICKS_PER_CATEGORY)}টি বাছা হয়ে গেছে। আগে একটি সরান।`);
    setPicks(c.key, [...picks, p]);
  }

  function addOwn() {
    const text = own.replace(/\s+/g, " ").trim();
    if (!text) return;
    if ([...text].length > FREE_TEXT_MAX) return setError(`সর্বোচ্চ ${bn(FREE_TEXT_MAX)} অক্ষর।`);
    if (picks.some((p) => p.name.toLowerCase() === text.toLowerCase())) return setError("এটি আগেই বাছা হয়েছে।");
    if (picks.length >= PICKS_PER_CATEGORY) return setError(`${bn(PICKS_PER_CATEGORY)}টি বাছা হয়ে গেছে। আগে একটি সরান।`);
    setPicks(c.key, [...picks, { name: text, own: true }]);
    setOwn("");
  }

  function moveUp(i: number) {
    if (i === 0) return;
    const next = [...picks];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    setPicks(c.key, next);
  }

  function addCategory(key: JelaCategory) {
    track("jela_add_category", { district: district.slug, category: key });
    const next = [...extra, key];
    setExtra(next);
    setItems((prev) => ({ ...prev, [key]: prev[key]?.length ? prev[key] : topPicks(key) }));
    go(JELA_CATEGORIES.filter((k) => k.required || next.includes(k.key)).findIndex((k) => k.key === key));
  }

  function dropCategory(key: JelaCategory) {
    setExtra((prev) => prev.filter((k) => k !== key));
    setItems((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    go(0);
  }

  function go(i: number) {
    setCat(i);
    setQ("");
    setAll(false);
    setOwn("");
    setError(null);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (step === "name") {
    return (
      <TurnstileProvider siteKey={turnstileKey} action="jela_save">
      <NameStep
        district={district}
        items={items}
        nickname={nickname}
        setNickname={setNickname}
        saving={saving}
        error={error}
        onBack={() => {
          setStep("pick");
          setError(null);
        }}
        onSave={async (token) => {
          setSaving(true);
          setError(null);
          const clean = Object.fromEntries(Object.entries(items).filter(([, v]) => v && v.length));
          const r = await fetch("/api/jela/lists", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ district: district.slug, nickname, items: clean, token }),
          }).catch(() => null);
          const d = r ? await r.json().catch(() => ({})) : {};
          if (!r?.ok) {
            setSaving(false);
            setError(d.error ?? "সংরক্ষণ করা গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।");
            return false;
          }
          track("jela_list_saved", { district: district.slug, categories: filled.length, status: d.status, edit: initial ? 1 : 0 });
          router.push(`${d.path}?new=1`);
          return true;
        }}
      />
      </TurnstileProvider>
    );
  }

  return (
    <div ref={top} className="scroll-mt-4">
      <p className="text-meta font-semibold text-accent">ধাপ ১ / ২ · {district.name}</p>
      <h1 className="mt-1 text-display font-bold tracking-tight">আপনার {of} সেরা ৩</h1>
      <p className="mt-0.5 text-meta text-ink-2">প্রস্তাব থেকে সেরা ৩টি আগেই বসানো আছে। যেটা মানেন না, ✕ দিয়ে সরিয়ে নিজেরটা বাছুন। জায়গা আর বুলি দিয়েই কার্ড হয়ে যায়।</p>

      <nav aria-label="বিষয়" className="-mx-4 mt-4 overflow-x-auto px-4 pb-1">
        <ul className="flex gap-2">
          {active.map((k, i) => {
            const n = items[k.key]?.length ?? 0;
            return (
              <li key={k.key} className="shrink-0">
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-current={k.key === c.key ? "step" : undefined}
                  className={`flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-meta transition-colors ${
                    k.key === c.key ? "border-accent bg-accent-soft font-semibold text-accent" : "border-line-strong bg-card text-ink-2 hover:border-accent"
                  }`}
                >
                  <span aria-hidden>{k.icon}</span>
                  {k.short}
                  {n > 0 && (
                    <span className="grid size-5 place-items-center rounded-full bg-accent text-micro font-semibold text-on-accent" aria-label={`${bn(n)}টি বাছা`}>
                      {bn(n)}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <section aria-labelledby="cat-title" className="mt-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="cat-title" className="text-lead font-semibold">
            <span aria-hidden>{c.icon} </span>
            {c.label}
          </h2>
          {!c.required && (
            <button type="button" onClick={() => dropCategory(c.key)} className="h-9 shrink-0 text-meta text-muted underline hover:text-danger">
              বিষয়টি বাদ দিন
            </button>
          )}
        </div>

        {/* The picks so far, 1 · 2 · 3. */}
        <ol className="mt-2 grid gap-2" aria-label="আপনার বাছাই">
          {Array.from({ length: PICKS_PER_CATEGORY }, (_, i) => {
            const p = picks[i];
            return (
              <li key={i} className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 ${p ? "border-accent/40 bg-accent-soft" : "border-dashed border-line-strong"}`}>
                <span className="w-5 shrink-0 font-bold text-[#b27a10]">{bn(i + 1)}</span>
                {p ? (
                  <>
                    <span className="min-w-0 flex-1 font-semibold">
                      {p.name}
                      {p.own && <span className="ms-1.5 text-micro font-normal text-muted">(নিজের লেখা)</span>}
                    </span>
                    {i > 0 && (
                      <button type="button" onClick={() => moveUp(i)} aria-label={`${p.name} উপরে নিন`} className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-hover">
                        ↑
                      </button>
                    )}
                    <button type="button" onClick={() => toggle(p)} aria-label={`${p.name} সরান`} className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-hover">
                      ✕
                    </button>
                  </>
                ) : (
                  <span className="text-meta text-muted">নিচ থেকে বাছুন</span>
                )}
              </li>
            );
          })}
        </ol>

        {pool.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-meta font-semibold text-ink-2">প্রস্তাব থেকে ট্যাপ করুন</p>
            <button
              type="button"
              onClick={() => {
                setWhy((w) => !w);
                if (!why) track("jela_ask_ai", { district: district.slug, category: c.key });
              }}
              aria-pressed={why}
              className="h-9 rounded-full border border-accent/40 px-3 text-meta font-semibold text-accent hover:bg-accent-soft"
            >
              {why ? "সংক্ষেপে দেখুন" : "✦ AI-কে জিজ্ঞেস করুন: কেন বিখ্যাত?"}
            </button>
          </div>
        )}

        {pool.length > SHOWN && (
          <label className="mt-2 block">
            <span className="sr-only">প্রস্তাবে খুঁজুন</span>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="খুঁজুন"
              className="h-11 w-full rounded-xl border border-line-strong bg-card px-3 outline-none focus:border-accent focus:ring-4 focus:ring-accent-ring"
            />
          </label>
        )}

        {pool.length === 0 ? (
          <p className="mt-4 rounded-xl bg-card p-3 text-meta text-muted">
            {c.free ? "এই বিষয়ে প্রস্তাব এখনো তৈরি হয়নি। নিচে নিজে লিখুন।" : "এই জেলার ইতিহাসের মানুষের তালিকা এখনো তৈরি হয়নি। অন্য বিষয়গুলো বাছুন।"}
          </p>
        ) : (
          <ul className={`mt-2 ${why ? "grid gap-2" : "flex flex-wrap gap-2"}`}>
            {list.map((s) => {
              const p = toPick(s);
              const on = picks.some((x) => samePick(x, p));
              return (
                <li key={`${s.origin}:${s.id ?? s.place}`}>
                  <button
                    type="button"
                    onClick={() => toggle(p)}
                    aria-pressed={on}
                    className={`text-start transition-colors ${why ? "flex w-full flex-col gap-0.5 rounded-xl border p-3" : "flex min-h-11 items-center gap-1.5 rounded-full border px-3.5"} ${
                      on ? "border-accent bg-accent text-on-accent" : "border-line-strong bg-card hover:border-accent"
                    }`}
                  >
                    <span className="font-semibold">
                      {on && "✓ "}
                      {s.name}
                    </span>
                    {why && (
                      <>
                        {s.reason && <span className={`text-meta ${on ? "text-on-accent/90" : "text-ink-2"}`}>{s.reason}</span>}
                        <span className={`text-micro ${on ? "text-on-accent/80" : "text-muted"}`}>{tagOf(s)}</span>
                      </>
                    )}
                    {!why && s.origin === "place" && <span className={`text-micro ${on ? "text-on-accent/80" : "text-muted"}`}>📍</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {!all && !query && found.length > SHOWN && (
          <button type="button" onClick={() => setAll(true)} className="mt-2 h-10 text-meta font-semibold text-accent hover:underline">
            আরও {bn(found.length - SHOWN)}টি দেখুন
          </button>
        )}
        {query && found.length === 0 && <p className="mt-2 text-meta text-muted">“{q}” প্রস্তাবে নেই।{c.free ? " নিচে নিজে লিখুন।" : ""}</p>}

        {c.free ? (
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addOwn();
            }}
          >
            <label className="min-w-0 flex-1">
              <span className="sr-only">অন্য কিছু? নিজে লিখুন</span>
              <input
                value={own}
                onChange={(e) => setOwn(e.target.value)}
                maxLength={FREE_TEXT_MAX}
                placeholder={c.key === "dialect" ? "শব্দ = মানে (৪০ অক্ষর)" : `অন্য কিছু? নিজে লিখুন (${bn(FREE_TEXT_MAX)} অক্ষর)`}
                className="h-12 w-full rounded-xl border border-line-strong bg-card px-3 outline-none focus:border-accent focus:ring-4 focus:ring-accent-ring"
              />
            </label>
            <button type="submit" disabled={!own.trim()} className="h-12 shrink-0 rounded-xl bg-accent-soft px-4 font-semibold text-accent hover:bg-accent-soft-hover disabled:opacity-50">
              যোগ করুন
            </button>
          </form>
        ) : (
          <p className="mt-4 text-micro text-muted">ইতিহাসের মানুষ শুধু তালিকা থেকে বাছা যায়: ২০০০ সালের আগে প্রয়াত মানুষ, যাতে আজকের রাজনীতি না আসে।</p>
        )}

        {error && (
          <p className="mt-2 text-meta text-danger" role="alert">
            {error}
          </p>
        )}
        {optional.length > 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-line-strong p-3">
            <p className="text-meta font-semibold">আরও যোগ করুন (ঐচ্ছিক)</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {optional.map((k) => (
                <li key={k.key}>
                  <button type="button" onClick={() => addCategory(k.key)} className="flex h-10 items-center gap-1.5 rounded-full border border-line-strong bg-card px-3.5 text-meta hover:border-accent">
                    <span aria-hidden>+ {k.icon}</span>
                    {k.short}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-4 text-micro text-muted">
          ✦ AI-প্রস্তাব: AI দিয়ে আগে থেকে তৈরি, পাশে কেন বিখ্যাত তা লেখা। বাছাই আপনার। আপনার নিজের লেখা অটো-চেক হয়; খারাপ বা রাজনৈতিক কথা পাবলিক হয় না।
        </p>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-xl gap-2">
          {active.findIndex((k) => k.key === c.key) < active.length - 1 && (
            <button type="button" onClick={() => go(active.findIndex((k) => k.key === c.key) + 1)} className="h-12 flex-1 rounded-full bg-accent-soft font-semibold text-accent hover:bg-accent-soft-hover">
              পরের বিষয় →
            </button>
          )}
          <button
            type="button"
            disabled={!ready}
            onClick={() => {
              setStep("name");
              setError(null);
              window.scrollTo({ top: 0 });
            }}
            className="h-12 flex-1 rounded-full bg-accent font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:bg-line-strong disabled:text-muted"
          >
            {ready ? "কার্ড বানাই" : `${missing.map((k) => JELA_CATEGORIES.find((x) => x.key === k)!.short).join(" আর ")} বাছুন`}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Step 2: an optional name, the bot check, save. */
function NameStep({
  district,
  items,
  nickname,
  setNickname,
  saving,
  error,
  onBack,
  onSave,
}: {
  district: { slug: string; name: string };
  items: JelaItems;
  nickname: string;
  setNickname: (s: string) => void;
  saving: boolean;
  error: string | null;
  onBack: () => void;
  onSave: (token: string | null) => Promise<boolean>;
}) {
  const { getToken, ready, failed: checkFailed } = useTurnstile();
  const filled = filledCategories(items);
  const waiting = !ready;

  return (
    <div>
      <button type="button" onClick={onBack} className="text-meta text-muted hover:text-accent">
        ← তালিকায় ফিরুন
      </button>
      <p className="mt-3 text-meta font-semibold text-accent">ধাপ ২ / ২ · {district.name}</p>
      <h1 className="mt-1 text-display font-bold tracking-tight">কার্ডে নাম দেবেন?</h1>
      <p className="mt-0.5 text-meta text-muted">ঐচ্ছিক। ডাকনাম বা প্রথম নাম চলবে। ফোন নম্বর বা ইমেইল লাগবে না।</p>
      <form
        className="mt-4 flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          // A token is good once: getToken() asks for the next one.
          await onSave(await getToken());
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="text-micro font-semibold text-muted">কার্ডে নাম (ঐচ্ছিক)</span>
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={NICKNAME_MAX}
            placeholder="যেমন: রাকিব"
            autoComplete="nickname"
            className="h-12 rounded-xl border border-line-strong bg-card px-3 text-body outline-none focus:border-accent focus:ring-4 focus:ring-accent-ring"
          />
        </label>
        <p className="text-meta text-ink-2">
          {bn(filled.length)}টি বিষয়: {filled.map((k) => JELA_CATEGORIES.find((c) => c.key === k)!.short).join(", ")}
        </p>
        {checkFailed && <p className="text-meta text-danger">যাচাই করা গেল না। পাতাটি আবার খুলে চেষ্টা করুন।</p>}
        {error && (
          <p className="text-meta text-danger" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={saving || waiting}
          className="h-12 rounded-full bg-accent font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {saving ? "কার্ড তৈরি হচ্ছে…" : waiting ? "এক মুহূর্ত…" : "কার্ড বানাই"}
        </button>
        <p className="text-micro text-muted">সংরক্ষণ করলে তালিকাটি পাবলিক পাতায় দেখা যাবে। এই ফোন থেকে পরে বদলাতে বা মুছতে পারবেন।</p>
      </form>
    </div>
  );
}

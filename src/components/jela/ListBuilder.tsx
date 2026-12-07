"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { TurnstileProvider, useTurnstile } from "./Turnstile";
import {
  bn,
  builderPath,
  categoryOf,
  FREE_TEXT_MAX,
  meaningOf,
  NICKNAME_MAX,
  PICKS_PER_CATEGORY,
  possessive,
  topTitle,
  wordParts,
  type JelaCandidate,
  type JelaCategory,
  type JelaItems,
  type JelaPick,
} from "@/lib/jela/shared";

/*
 * "আমার জেলার সেরা ৩": one category, one card. Tap 3 suggestions (our places first, then the
 * AI-prepared ones, labelled), search them, or write your own (not for people); picks are ordered
 * 1, 2, 3 in the order tapped, ↑ moves one up. Nothing is picked for the visitor: their 3 are
 * what makes their card worth sharing. Then an optional name and the invisible bot check, and the
 * category is saved into the visitor's list for the district: its page shows the card.
 */

const SHOWN = 12;
const tagOf = (c: JelaCandidate) => (c.origin === "place" ? "মানচিত্রে আছে" : c.origin === "visitor" ? "পাঠকদের পছন্দ" : "✦ AI-প্রস্তাব");
const samePick = (a: JelaPick, b: JelaPick) => (a.cid != null && a.cid === b.cid) || (!!a.place && a.place === b.place) || a.name === b.name;
const toPick = (c: JelaCandidate): JelaPick =>
  c.id != null ? { name: c.name, cid: c.id, ...(c.category === "dialect" && c.reason ? { note: meaningOf(c.reason) } : {}) } : { name: c.name, place: c.place! };

export function ListBuilder({
  district,
  category,
  others,
  suggestions,
  initial,
  turnstileKey,
}: {
  district: { slug: string; name: string };
  /** The category this card is for. */
  category: JelaCategory;
  /** The other categories the visitor can make a card for (links). */
  others: JelaCategory[];
  suggestions: JelaCandidate[];
  initial: { items: JelaItems; nickname: string } | null;
  turnstileKey: string | null;
}) {
  const router = useRouter();
  const c = categoryOf(category)!;
  const [picks, setPicksState] = useState<JelaPick[]>(initial?.items[category] ?? []);
  const [step, setStep] = useState<"pick" | "name">("pick");
  const [q, setQ] = useState("");
  const [why, setWhy] = useState(category === "dialect");
  const [all, setAll] = useState(false);
  const [own, setOwn] = useState("");
  const [nickname, setNickname] = useState(initial?.nickname ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = picks.length > 0;
  const of = possessive(district.name);
  const pool = suggestions.filter((s) => s.category === category);
  const query = q.trim().toLowerCase();
  const found = query ? pool.filter((s) => s.name.toLowerCase().includes(query)) : pool;
  const list = all || query ? found : found.slice(0, SHOWN);
  const title = `আপনার ${of} ${topTitle(category, PICKS_PER_CATEGORY)}`;

  useEffect(() => {
    track("jela_builder_open", { district: district.slug, category });
  }, [district.slug, category]);

  function setPicks(next: JelaPick[]) {
    setPicksState(next);
    setError(null);
  }

  function toggle(p: JelaPick) {
    const at = picks.findIndex((x) => samePick(x, p));
    if (at >= 0) return setPicks(picks.filter((_, i) => i !== at));
    if (picks.length >= PICKS_PER_CATEGORY) return setError(`${bn(PICKS_PER_CATEGORY)}টি বাছা হয়ে গেছে। আগে একটি সরান।`);
    setPicks([...picks, p]);
  }

  function addOwn() {
    const text = own.replace(/\s+/g, " ").trim();
    if (!text) return;
    if ([...text].length > FREE_TEXT_MAX) return setError(`সর্বোচ্চ ${bn(FREE_TEXT_MAX)} অক্ষর।`);
    if (picks.some((p) => p.name.toLowerCase() === text.toLowerCase())) return setError("এটি আগেই বাছা হয়েছে।");
    if (picks.length >= PICKS_PER_CATEGORY) return setError(`${bn(PICKS_PER_CATEGORY)}টি বাছা হয়ে গেছে। আগে একটি সরান।`);
    setPicks([...picks, { name: text, own: true }]);
    setOwn("");
  }

  function moveUp(i: number) {
    if (i === 0) return;
    const next = [...picks];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    setPicks(next);
  }

  if (step === "name") {
    return (
      <TurnstileProvider siteKey={turnstileKey} action="jela_save">
        <NameStep
          district={district}
          title={title}
          picks={picks}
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
            // This card's picks join the visitor's other cards for the district (one list).
            const items = Object.fromEntries(Object.entries({ ...(initial?.items ?? {}), [category]: picks }).filter(([, v]) => v && v.length));
            const r = await fetch("/api/jela/lists", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ district: district.slug, nickname, items, token }),
            }).catch(() => null);
            const d = r ? await r.json().catch(() => ({})) : {};
            if (!r?.ok) {
              setSaving(false);
              setError(d.error ?? "সংরক্ষণ করা গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।");
              return false;
            }
            track("jela_list_saved", { district: district.slug, category, status: d.status, edit: initial?.items[category] ? 1 : 0 });
            router.push(`${d.path}?c=${category}&new=1`);
            return true;
          }}
        />
      </TurnstileProvider>
    );
  }

  return (
    <div>
      <p className="text-meta font-semibold text-accent">ধাপ ১ / ২ · {district.name}</p>
      <h1 className="mt-1 text-display font-bold tracking-tight text-balance">{title}</h1>
      <p className="mt-0.5 text-meta text-ink-2">
        {category === "dialect" ? `${of} মানুষ কোন ৩টি শব্দে সবচেয়ে বেশি চেনা যায়? নিচ থেকে বাছুন বা নিজে লিখুন।` : "নিচ থেকে ট্যাপ করে বাছুন বা নিজে লিখুন।"}
      </p>

      <section aria-label={c.label} className="mt-4">
        {/* The picks so far, 1 · 2 · 3. */}
        <ol className="grid gap-2" aria-label="আপনার বাছাই">
          {Array.from({ length: PICKS_PER_CATEGORY }, (_, i) => {
            const p = picks[i];
            const parts = p && category === "dialect" ? wordParts(p) : null;
            return (
              <li key={i} className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 ${p ? "border-accent/40 bg-accent-soft" : "border-dashed border-line-strong"}`}>
                <span className="w-5 shrink-0 font-bold text-[#b27a10]">{bn(i + 1)}</span>
                {p ? (
                  <>
                    <span className="min-w-0 flex-1 font-semibold">
                      {parts ? parts.word : p.name}
                      {parts?.meaning && <span className="ms-1.5 font-normal text-ink-2">= {parts.meaning}</span>}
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
                if (!why) track("jela_ask_ai", { district: district.slug, category });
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
        <p className="mt-4 text-micro text-muted">
          ✦ AI-প্রস্তাব: AI দিয়ে আগে থেকে তৈরি, পাশে {category === "dialect" ? "মানে" : "কেন বিখ্যাত তা"} লেখা। বাছাই আপনার। আপনার নিজের লেখা অটো-চেক হয়; খারাপ বা রাজনৈতিক কথা পাবলিক হয় না।
        </p>

        {others.length > 0 && (
          <p className="mt-6 flex flex-wrap items-center gap-2 text-meta text-ink-2">
            অন্য কার্ড:
            {others.map((k) => (
              <a key={k} href={builderPath(district.slug, k)} className="flex h-9 items-center gap-1 rounded-full border border-line-strong bg-card px-3 hover:border-accent">
                <span aria-hidden>{categoryOf(k)!.icon}</span>
                {categoryOf(k)!.short}
              </a>
            ))}
          </p>
        )}
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-xl">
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
            {ready ? (picks.length < PICKS_PER_CATEGORY ? `${bn(picks.length)}টি দিয়েই কার্ড বানাই` : "কার্ড বানাই") : `${bn(PICKS_PER_CATEGORY)}টি বাছুন`}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Step 2: an optional name, the bot check, save. */
function NameStep({
  district,
  title,
  picks,
  nickname,
  setNickname,
  saving,
  error,
  onBack,
  onSave,
}: {
  district: { slug: string; name: string };
  title: string;
  picks: JelaPick[];
  nickname: string;
  setNickname: (s: string) => void;
  saving: boolean;
  error: string | null;
  onBack: () => void;
  onSave: (token: string | null) => Promise<boolean>;
}) {
  const { getToken, ready, failed: checkFailed } = useTurnstile();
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
          {title}: {picks.map((p) => wordParts(p).word).join(" · ")}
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

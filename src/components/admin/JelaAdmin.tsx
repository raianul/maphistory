"use client";

import { useCallback, useEffect, useState } from "react";
import { DISTRICTS, DIVISIONS, districtsOf, getDistrict } from "@/lib/bd-areas";
import { ago } from "@/lib/format";
import type { AdminJelaList } from "@/lib/jela/db";
import { CATEGORY_KEYS, categoryOf, JELA_CATEGORIES, listPath, type JelaCategory, type JelaStatus } from "@/lib/jela/shared";
import { adminFetch } from "@/lib/supabase-browser";
import { AdminApp } from "./AdminApp";

type Data = { lists: AdminJelaList[]; ready: boolean; threshold: number; open: JelaCategory[]; districts: string[] | null };

const REASONS: Record<string, string> = {
  "bad-word": "bad word",
  politics: "politics",
  phone: "phone number",
  link: "link",
  emoji: "more than one emoji",
  unchecked: "AI check unavailable",
  reports: "3 reports",
  "like-burst": "a burst of likes from new visitors (likes held)",
};

/** /admin/jela: the "জেলার সেরা" threshold, and every list with hide / show and the team label. */
export function JelaAdmin() {
  return <AdminApp>{() => <Lists />}</AdminApp>;
}

function Lists() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"" | JelaStatus>("");
  const [threshold, setThreshold] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await adminFetch(`/api/admin/jela${status ? `?status=${status}` : ""}`);
    const d = await r.json().catch(() => ({}));
    if (r.ok) {
      setData(d as Data);
      setThreshold(String((d as Data).threshold));
    } else setError(d.error ?? `HTTP ${r.status}`);
  }, [status]);

  useEffect(() => {
    queueMicrotask(load);
  }, [load]);

  async function saveThreshold() {
    setBusy("threshold");
    setError(null);
    const r = await adminFetch("/api/admin/jela", { method: "PUT", body: JSON.stringify({ threshold: Number(threshold) }) });
    const d = await r.json().catch(() => ({}));
    setBusy(null);
    if (r.ok) setData(d as Data);
    else setError(d.error ?? `HTTP ${r.status}`);
  }

  async function toggleOpen(key: JelaCategory) {
    if (!data) return;
    const open = data.open.includes(key) ? data.open.filter((k) => k !== key) : [...data.open, key];
    if (!open.length) return setError("At least one category stays open.");
    setBusy("open");
    setError(null);
    const r = await adminFetch("/api/admin/jela", { method: "PUT", body: JSON.stringify({ open }) });
    const d = await r.json().catch(() => ({}));
    setBusy(null);
    if (r.ok) setData(d as Data);
    else setError(d.error ?? `HTTP ${r.status}`);
  }

  /** Saves the open districts: "all", or the given slugs. */
  async function setDistricts(districts: string[] | "all") {
    setBusy("districts");
    setError(null);
    const r = await adminFetch("/api/admin/jela", { method: "PUT", body: JSON.stringify({ districts }) });
    const d = await r.json().catch(() => ({}));
    setBusy(null);
    if (r.ok) setData(d as Data);
    else setError(d.error ?? `HTTP ${r.status}`);
  }

  /** Opens or closes some districts (one, or a whole division). */
  function toggleDistricts(slugs: string[], on: boolean) {
    if (!data) return;
    const now = new Set(data.districts ?? DISTRICTS.map((d) => d.slug));
    for (const s of slugs) if (on) now.add(s); else now.delete(s);
    setDistricts(now.size === DISTRICTS.length ? "all" : [...now]);
  }

  async function change(id: string, patch: { status?: JelaStatus; team?: boolean; likes_held?: boolean }) {
    setBusy(id);
    setError(null);
    const r = await adminFetch("/api/admin/jela", { method: "PATCH", body: JSON.stringify({ id, ...patch }) });
    const d = await r.json().catch(() => ({}));
    setBusy(null);
    if (r.ok) load();
    else setError(d.error ?? `HTTP ${r.status}`);
  }

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 md:px-10 md:py-7">
      <header>
        <h1 className="text-display font-bold tracking-tight">আমার জেলা</h1>
        <p className="mt-1 text-meta text-muted">Visitors&apos; top-3 lists. Lists whose own words fail the automatic check stay private to their maker; 3 reports hide a list.</p>
      </header>
      {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-meta text-red-800">{error}</p>}
      {data && !data.ready && (
        <p className="rounded-2xl bg-accent-soft px-4 py-3 text-meta text-ink">
          Run <code className="rounded bg-card px-1">supabase/migrations/20261210000000_amar_jela.sql</code> in Supabase (SQL Editor) first.
        </p>
      )}

      <OpenDistricts open={data?.districts} busy={!data || busy === "districts"} onAll={() => setDistricts("all")} onOnly={(slug) => setDistricts([slug])} onToggle={toggleDistricts} />

      <section className="rounded-2xl border border-line bg-card px-5 py-4">
        <h2 className="font-semibold">Open categories</h2>
        <p className="mt-1 text-meta text-ink-2">One category, one card. Visitors can only make cards for the open ones; release them one at a time. Closing one keeps the cards already made.</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {JELA_CATEGORIES.map((c) => {
            const on = data?.open.includes(c.key) ?? false;
            return (
              <li key={c.key}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  disabled={!data || busy === "open"}
                  onClick={() => toggleOpen(c.key)}
                  className={`flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-meta disabled:opacity-60 ${on ? "border-accent bg-accent font-semibold text-on-accent" : "border-line-strong bg-card text-ink-2"}`}
                >
                  <span aria-hidden>{c.icon}</span>
                  {c.short}
                  <span className="text-micro">{on ? "· open" : "· closed"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-2xl border border-line bg-card px-5 py-4">
        <h2 className="font-semibold">“জেলার সেরা” threshold</h2>
        <p className="mt-1 text-meta text-ink-2">How many public visitor lists a district needs before its ranking shows. Team lists don&apos;t count. Default 10; use 5 for launch weeks.</p>
        <form
          className="mt-3 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveThreshold();
          }}
        >
          <label className="sr-only" htmlFor="jela-threshold">
            Threshold
          </label>
          <input id="jela-threshold" type="number" min={1} max={100} value={threshold} onChange={(e) => setThreshold(e.target.value)} className="h-10 w-24 rounded-xl border border-line-strong px-3" />
          <button type="submit" disabled={!data?.ready || busy === "threshold"} className="h-10 rounded-full bg-accent px-4 font-semibold text-on-accent disabled:opacity-50">
            Save
          </button>
        </form>
      </section>

      <section aria-label="Lists" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Lists {data ? `(${data.lists.length})` : ""}</h2>
          <select value={status} onChange={(e) => setStatus(e.target.value as "" | JelaStatus)} className="h-10 rounded-xl border border-line-strong bg-card px-3 text-meta" aria-label="Filter by status">
            <option value="">All</option>
            <option value="public">Public</option>
            <option value="private">Private (failed check)</option>
            <option value="hidden">Hidden</option>
          </select>
        </div>
        {data?.lists.length === 0 && <p className="text-meta text-muted">No lists yet.</p>}
        <ul className="grid gap-2">
          {data?.lists.map((l) => (
            <li key={l.id} className="rounded-2xl border border-line bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <a href={listPath(l.district, l.id)} target="_blank" rel="noreferrer" className="font-semibold hover:text-accent">
                  {getDistrict(l.district)?.name_bn} · {l.nickname || "(no name)"}
                </a>
                <span className={`rounded-full px-2 py-0.5 text-micro font-semibold ${l.status === "public" ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>{l.status}</span>
                {l.team && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-micro font-semibold text-accent">team</span>}
                {l.reports > 0 && <span className="text-micro text-danger">{l.reports} report(s)</span>}
                {l.likes_held && <span className="rounded-full bg-warning-soft px-2 py-0.5 text-micro font-semibold text-warning">likes held</span>}
                <span className="ms-auto text-micro text-muted">{ago(l.created_at)}</span>
              </div>
              {l.moderation?.reason && (
                <p className="mt-1 text-micro text-warning">
                  Why: {REASONS[l.moderation.reason] ?? l.moderation.reason}
                  {l.moderation.text ? ` (“${l.moderation.text}”)` : ""}
                </p>
              )}
              <p className="mt-1 text-meta text-ink-2">
                {CATEGORY_KEYS.filter((k) => l.items[k]?.length)
                  .map((k) => `${categoryOf(k)!.short}: ${l.items[k]!.map((p) => p.name + (p.own ? "*" : "")).join(", ")}`)
                  .join(" · ")}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {l.status !== "public" ? (
                  <button type="button" disabled={busy === l.id} onClick={() => change(l.id, { status: "public" })} className="h-9 rounded-full border border-line-strong px-3 text-meta font-semibold hover:border-accent">
                    Make public
                  </button>
                ) : (
                  <button type="button" disabled={busy === l.id} onClick={() => change(l.id, { status: "hidden" })} className="h-9 rounded-full border border-line-strong px-3 text-meta font-semibold hover:border-danger">
                    Hide
                  </button>
                )}
                {l.likes_held && (
                  <button type="button" disabled={busy === l.id} onClick={() => change(l.id, { likes_held: false })} className="h-9 rounded-full border border-line-strong px-3 text-meta font-semibold hover:border-accent">
                    Release likes
                  </button>
                )}
                <button type="button" disabled={busy === l.id} onClick={() => change(l.id, { team: !l.team })} className="h-9 rounded-full border border-line-strong px-3 text-meta font-semibold hover:border-accent">
                  {l.team ? "Not a team list" : "Mark as Place & Past টিমের তালিকা"}
                </button>
              </div>
            </li>
          ))}
        </ul>
        <p className="text-micro text-muted">* the visitor&apos;s own words (checked automatically).</p>
      </section>
    </main>
  );
}

/**
 * Which districts are open for cards: one at a time, or a whole division. Closed ones show
 * "শীঘ্রই খুলছে · পেজ ফলো করুন" on /buli and on their page; cards already made stay.
 */
function OpenDistricts({
  open,
  busy,
  onAll,
  onOnly,
  onToggle,
}: {
  open: string[] | null | undefined;
  busy: boolean;
  onAll: () => void;
  onOnly: (slug: string) => void;
  onToggle: (slugs: string[], on: boolean) => void;
}) {
  const isOpen = (slug: string) => open === null || !!open?.includes(slug);
  const count = open === null ? DISTRICTS.length : (open?.length ?? 0);
  const pill = "h-9 rounded-full border px-3 text-meta disabled:opacity-60";
  return (
    <section className="rounded-2xl border border-line bg-card px-5 py-4">
      <h2 className="font-semibold">Open districts</h2>
      <p className="mt-1 text-meta text-ink-2">
        {open === undefined ? "…" : `${count} of ${DISTRICTS.length} open.`} Visitors can only make cards in open districts; the others show “শীঘ্রই খুলছে · পেজ ফলো করুন” on the /buli map and on their page. Closing one keeps the cards already made.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy || open === null} onClick={onAll} className={`${pill} border-line-strong bg-card font-semibold text-ink`}>
          Open all 64
        </button>
        <button type="button" disabled={busy} onClick={() => onOnly("dhaka")} className={`${pill} border-line-strong bg-card font-semibold text-ink`}>
          Dhaka district only
        </button>
      </div>
      <div className="mt-4 flex flex-col gap-4">
        {DIVISIONS.map((dv) => {
          const ds = districtsOf(dv.slug);
          const opened = ds.filter((d) => isOpen(d.slug)).length;
          return (
            <div key={dv.slug}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-meta font-semibold">
                  {dv.name_en} division <span className="font-normal text-muted">· {opened}/{ds.length} open</span>
                </h3>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onToggle(ds.map((d) => d.slug), opened < ds.length)}
                  className="text-meta font-semibold text-accent hover:underline disabled:opacity-60"
                >
                  {opened < ds.length ? "Open whole division" : "Close whole division"}
                </button>
              </div>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {ds.map((d) => {
                  const on = isOpen(d.slug);
                  return (
                    <li key={d.slug}>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        disabled={busy}
                        onClick={() => onToggle([d.slug], !on)}
                        className={`${pill} ${on ? "border-accent bg-accent font-semibold text-on-accent" : "border-line-strong bg-card text-ink-2"}`}
                      >
                        {d.name_en}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

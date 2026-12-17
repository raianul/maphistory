"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { WeekDay, WeekItem } from "@/lib/events/db";
import type { ApproveOutcome, OverdueStory } from "@/lib/events/publish";
import { isOverdue } from "@/lib/events/schedule";
import { adminFetch } from "@/lib/supabase-browser";
import { StatusBadge } from "./shared";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const btn = "h-11 rounded-full px-5 text-meta font-semibold transition-colors disabled:opacity-50";

/** "Mon 8 Dec, 6 pm" in Bangladesh time. */
const dhaka = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "short", day: "numeric", month: "short", hour: "numeric", hour12: true }).format(new Date(iso));

/** Waiting for approval: not published, nothing blocking it, not approved yet. */
const approvable = (it: WeekItem) => it.status !== "published" && it.problems.length === 0 && !it.publish_at;

/**
 * /admin/events/week: the next 7 days of "On this day" in one list. Tick the drafts to approve (or
 * approve every ready one at once); each is then published as AI-checked at 6 pm Bangladesh time on
 * the evening before its date, by the daily scheduled publish. Nothing here marks anything verified.
 */
export function WeekApprove() {
  const [days, setDays] = useState<WeekDay[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ApproveOutcome[] | null>(null);
  const [overdue, setOverdue] = useState<OverdueStory[]>([]);
  const [autoPublish, setAutoPublish] = useState(true);
  const [caughtUp, setCaughtUp] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await adminFetch("/api/admin/events/week?days=7").catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) return setError(d.error ?? "Couldn't load the week");
    setDays(d.days);
    setOverdue(d.overdue ?? []);
    setAutoPublish(d.autoPublish !== false);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once on open
    load();
  }, [load]);

  const items = (days ?? []).flatMap((d) => d.items);
  // A story can show on more than one day: each once.
  const ready = [...new Map(items.filter(approvable).map((it) => [it.event_id, it])).values()];
  const toggle = (id: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function send(ids: string[], action: "approve" | "unapprove") {
    if (!ids.length) return;
    setBusy(true);
    setError(null);
    const r = await adminFetch("/api/admin/events/approve", { method: "POST", body: JSON.stringify({ ids, action }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r || !r.ok) return setError(d.error ?? "Couldn't approve");
    if (action === "approve") setReport(d.results);
    setPicked(new Set());
    await load();
  }

  /** Publishes every approved story whose time has passed, now (what the daily cron should have done). */
  async function publishOverdue() {
    setBusy(true);
    setError(null);
    const r = await adminFetch("/api/admin/events/approve", { method: "POST", body: JSON.stringify({ action: "publish-due" }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r || !r.ok) return setError(d.error ?? "Couldn't publish");
    const blocked = (d.blocked ?? []) as { title: string; problems: string[] }[];
    setCaughtUp(
      `${d.published?.length ?? 0} published now` + (blocked.length ? ` · ${blocked.length} blocked: ${blocked.map((b) => `${b.title} (${b.problems.join("; ")})`).join(", ")}` : ""),
    );
    await load();
  }

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 md:px-6">
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <Link href="/admin/events/today" className="text-meta text-muted hover:text-ink">
            ← On this day
          </Link>
          <h1 className="mt-1 text-display font-bold tracking-tight">Approve the week</h1>
          <p className="mt-1 text-meta text-muted">
            Approved stories go live as <span className="font-semibold text-accent">✦ AI-checked</span> at 6 pm Bangladesh time on the evening before their
            date. If that time has already passed, they go live straight away. Approving never marks anything verified.
          </p>
        </div>
      </header>

      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-2xl bg-card/95 p-3 shadow-float backdrop-blur">
        <button type="button" disabled={busy || picked.size === 0} onClick={() => send([...picked], "approve")} className={`${btn} bg-accent text-on-accent hover:bg-accent-hover`}>
          {busy ? "…" : picked.size ? `Approve ${picked.size} selected` : "Approve selected"}
        </button>
        <button type="button" disabled={busy || ready.length === 0} onClick={() => send(ready.map((it) => it.event_id), "approve")} className={`${btn} bg-accent-soft text-accent hover:bg-accent-soft-hover`}>
          Approve all ready ({ready.length})
        </button>
      </div>

      {!autoPublish && (
        <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-meta text-warning">
          <span className="font-semibold">Automatic publishing is off.</span> CRON_SECRET isn&rsquo;t set in Vercel (Settings → Environment Variables →
          Production), so the 6 pm publish is refused and approved stories don&rsquo;t go live by themselves. Add it, redeploy, and use &ldquo;Publish
          overdue&rdquo; below meanwhile.
        </p>
      )}
      {overdue.length > 0 && (
        <section aria-label="Overdue" className="rounded-[20px] border border-warning bg-warning-soft p-4 text-warning">
          <h2 className="flex flex-wrap items-center gap-2 font-bold">
            {overdue.length} approved {overdue.length === 1 ? "story isn't" : "stories aren't"} live yet, past their time
            <button type="button" disabled={busy} onClick={publishOverdue} className={`${btn} ms-auto bg-accent text-on-accent hover:bg-accent-hover`}>
              {busy ? "…" : `Publish ${overdue.length} overdue now`}
            </button>
          </h2>
          <ul className="mt-2 grid gap-0.5 text-meta">
            {overdue.map((o) => (
              <li key={o.id}>
                • <Link href={`/admin/events/${o.id}/preview`} className="underline">{o.title}</Link> · was due {dhaka(o.publish_at)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {caughtUp && <p className="rounded-control bg-success-soft px-3 py-2 text-meta text-success">{caughtUp}</p>}
      {error && <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-meta text-warning">{error}</p>}
      {report && report.length > 0 && <Report results={report} onClose={() => setReport(null)} />}
      {!days && !error && <p className="text-muted">Loading…</p>}

      {days?.map((d) => {
        const date = new Date(Date.UTC(d.year, d.month - 1, d.day));
        return (
          <section key={`${d.month}-${d.day}`} aria-label={`${d.day} ${MONTHS[d.month - 1]}`} className="rounded-[20px] border border-line bg-card p-4">
            <h2 className="flex items-baseline gap-2 font-bold">
              {WEEKDAYS[date.getUTCDay()]} {d.day} {MONTHS[d.month - 1]}
              {d.items.length === 0 && <span className="text-meta font-normal text-warning">No story yet</span>}
              {d.items.length === 0 && (
                <Link href={`/admin/events/today?day=${d.day}&month=${d.month}`} className="ms-auto text-meta font-semibold text-accent hover:underline">
                  Find one →
                </Link>
              )}
            </h2>
            <ul className="mt-2 grid gap-2">
              {d.items.map((it) => (
                <Row key={it.event_id} it={it} checked={picked.has(it.event_id)} onToggle={() => toggle(it.event_id)} onUnapprove={() => send([it.event_id], "unapprove")} busy={busy} />
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}

function Row({ it, checked, onToggle, onUnapprove, busy }: { it: WeekItem; checked: boolean; onToggle: () => void; onUnapprove: () => void; busy: boolean }) {
  const can = approvable(it);
  return (
    <li className="flex items-start gap-3 rounded-2xl bg-paper p-3">
      <input
        type="checkbox"
        className="mt-1 size-5 shrink-0 accent-[var(--accent)] disabled:opacity-30"
        checked={checked}
        disabled={!can || busy}
        onChange={onToggle}
        aria-label={`Approve ${it.date_title}`}
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-snug">
          {it.date_title} <span className="font-normal text-muted">· {it.year}</span>
        </p>
        {it.title !== it.date_title && <p className="text-meta text-muted">{it.title}</p>}
        {it.status === "published" ? (
          <p className="mt-1 text-meta text-success">✓ Live</p>
        ) : it.publish_at ? (
          <p className={`mt-1 flex flex-wrap items-center gap-2 text-meta ${isOverdue(it) ? "text-warning" : "text-accent"}`}>
            {isOverdue(it) ? `⚠ Approved, overdue: was due ${dhaka(it.publish_at)}` : `✓ Approved: goes live ${dhaka(it.publish_at)}`}
            <button type="button" disabled={busy} onClick={onUnapprove} className="text-muted underline hover:text-ink">
              Cancel
            </button>
          </p>
        ) : it.problems.length > 0 ? (
          <ul className="mt-1 grid gap-0.5 text-meta text-warning">
            {it.problems.map((p) => (
              <li key={p}>• {p}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-meta text-muted">Ready to approve</p>
        )}
      </div>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <StatusBadge status={it.status} />
        <Link href={`/admin/events/${it.event_id}/preview`} className="text-meta font-semibold text-accent hover:underline">
          Preview
        </Link>
      </span>
    </li>
  );
}

function Report({ results, onClose }: { results: ApproveOutcome[]; onClose: () => void }) {
  const n = (o: ApproveOutcome["outcome"]) => results.filter((r) => r.outcome === o).length;
  const blocked = results.filter((r) => r.outcome === "blocked" || r.outcome === "skipped");
  return (
    <div className="rounded-2xl bg-success-soft px-4 py-3 text-meta text-success">
      <p className="font-semibold">
        {n("scheduled")} approved for their dates · {n("published")} live now{blocked.length ? ` · ${blocked.length} not approved` : ""}
        <button type="button" onClick={onClose} className="ms-3 font-normal underline">
          Close
        </button>
      </p>
      {blocked.length > 0 && (
        <ul className="mt-1 grid gap-0.5 text-warning">
          {blocked.map((r) => (
            <li key={r.id}>
              • {r.title || r.id}: {r.outcome === "blocked" ? r.problems.join("; ") : r.reason}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

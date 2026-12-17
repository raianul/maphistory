"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { storyCheck, type EventSource, type HistoricalEvent, type TimelineStep, type EventDate } from "@/lib/events/schema";
import { isOverdue } from "@/lib/events/schedule";
import { adminFetch } from "@/lib/supabase-browser";
import { CheckBadge, dateBn, StatusBadge } from "./shared";
import { DatesPanel } from "./DatesPanel";
import { TimelinePreview } from "./TimelinePreview";

type Loaded = { event: HistoricalEvent; sources: EventSource[]; steps: TimelineStep[]; dates?: EventDate[]; problems: string[] };
const btn = "h-11 rounded-full px-5 text-meta font-semibold transition-colors disabled:opacity-50";
/** "Mon 8 Dec, 6 pm" in Bangladesh time. */
const dhakaTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "short", day: "numeric", month: "short", hour: "numeric", hour12: true }).format(new Date(iso));

/**
 * /admin/events/[id]/preview: the event as visitors will see it (text and the timeline on the map),
 * with the two things an admin does next: publish it as AI-checked (it never marks anything
 * verified; only an admin's own tick on a source or step does), or edit.
 */
export function EventPreview({ id }: { id: string }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<{ message: string; problems?: string[] } | null>(null);
  // Notes from generation (kept in this browser tab until published).
  const [warnings] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(sessionStorage.getItem(`draft-warnings:${id}`) ?? "[]");
    } catch {
      return [];
    }
  });
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const router = useRouter();

  useEffect(() => {
    adminFetch(`/api/admin/events/${id}`).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (r.ok) setData(d);
      else setError({ message: d.error ?? `HTTP ${r.status}` });
    });
  }, [id]);

  async function move(to: "published" | "review") {
    setBusy(true);
    setError(null);
    const r = await adminFetch(`/api/admin/events/${id}/status`, { method: "POST", body: JSON.stringify({ to }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setError({ message: d.error ?? `HTTP ${r.status}`, problems: d.problems });
    if (to === "published") sessionStorage.removeItem(`draft-warnings:${id}`);
    setData(d);
  }

  /** Approve it for its date (or withdraw that); a story already due is published at once. */
  async function approve(action: "approve" | "unapprove") {
    setBusy(true);
    setError(null);
    const r = await adminFetch("/api/admin/events/approve", { method: "POST", body: JSON.stringify({ ids: [id], action }) });
    const d = await r.json().catch(() => ({}));
    const out = d.results?.[0];
    if (!r.ok || out?.outcome === "blocked" || out?.outcome === "skipped") {
      setBusy(false);
      return setError({ message: d.error ?? out?.reason ?? "Couldn't approve", problems: out?.problems });
    }
    const fresh = await adminFetch(`/api/admin/events/${id}`);
    setBusy(false);
    if (fresh.ok) setData(await fresh.json());
  }

  async function remove() {
    const r = await adminFetch(`/api/admin/events/${id}`, { method: "DELETE" });
    if (r.ok) router.push("/admin/events/today");
    else setError({ message: (await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}` });
  }

  if (!data) return <p className="p-8 text-muted">{error?.message ?? "Loading…"}</p>;
  const { event, sources, steps, problems } = data;
  const published = event.status === "published";

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-center gap-3 text-meta">
        <Link
          href={event.event_month && event.event_day ? `/admin/events/today?day=${event.event_day}&month=${event.event_month}&country=${event.country ?? "BD"}` : "/admin/events/today"}
          className="text-muted hover:text-ink"
        >
          ← On this day
        </Link>
        <Link href="/admin/events" className="text-muted hover:text-ink">
          All events
        </Link>
      </div>

      <header className="mt-3 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-meta text-muted">
            {dateBn(event)}
            {event.place_name && ` · ${event.place_name}`}
          </p>
          <h1 className="mt-1 text-display font-bold tracking-tight">{event.title}</h1>
        </div>
        <span className="flex shrink-0 flex-wrap gap-1">
          <StatusBadge status={event.status} />
          <CheckBadge level={storyCheck(event, sources, steps)} />
        </span>
      </header>

      {/* What to do next */}
      <div className="sticky top-0 z-10 mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-card/95 p-3 shadow-float backdrop-blur">
        {published ? (
          <>
            <span className="text-meta font-semibold text-success">✓ Published: visitors can see it</span>
            <Link href={`/map?event=${event.slug}`} target="_blank" className={`${btn} ms-auto grid place-items-center bg-hover text-ink-2 hover:bg-pressed`}>
              View on site ↗
            </Link>
            <button type="button" disabled={busy} onClick={() => move("review")} className={`${btn} bg-warning-soft text-warning hover:bg-warning-soft-hover`}>
              Unpublish
            </button>
          </>
        ) : (
          <>
            {event.publish_at ? (
              <span className={`flex flex-wrap items-center gap-2 text-meta font-semibold ${isOverdue(event) ? "text-warning" : "text-accent"}`}>
                {isOverdue(event)
                  ? `⚠ Approved, overdue: was due ${dhakaTime(event.publish_at)}. Publish it now`
                  : `✓ Approved: goes live ${dhakaTime(event.publish_at)}`}
                <button type="button" disabled={busy} onClick={() => approve("unapprove")} className="font-normal text-muted underline hover:text-ink">
                  Cancel
                </button>
              </span>
            ) : (
              <button type="button" disabled={busy || problems.length > 0} onClick={() => approve("approve")} className={`${btn} bg-accent text-on-accent hover:bg-accent-hover`}>
                {busy ? "…" : "Approve for its date"}
              </button>
            )}
            <button type="button" disabled={busy || problems.length > 0} onClick={() => move("published")} className={`${btn} bg-accent-soft text-accent hover:bg-accent-soft-hover`}>
              Publish now
            </button>
            <span className="basis-full text-micro text-muted">
              Approved stories go live at 6 pm Bangladesh time the evening before their date. Either way visitors see &ldquo;AI-checked&rdquo;; only your own tick on each source and step makes it verified.
            </span>
          </>
        )}
        <Link href={`/admin/events/${id}`} className={`${btn} grid place-items-center bg-accent-soft text-accent hover:bg-accent-soft-hover ${published ? "" : "ms-auto"}`}>
          Edit
        </Link>
        {!published &&
          (confirmDelete ? (
            <span className="flex gap-1">
              <button type="button" onClick={remove} className={`${btn} bg-danger text-white`}>
                Delete
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className={`${btn} text-muted`}>
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className={`${btn} text-danger hover:bg-hover`}>
              Discard
            </button>
          ))}
      </div>

      {!published && problems.length > 0 && (
        <div className="mt-3 rounded-control bg-warning-soft px-3 py-2 text-meta text-warning">
          <p className="font-semibold">Fix before publishing (in Edit):</p>
          {problems.map((p) => (
            <p key={p}>• {p}</p>
          ))}
        </div>
      )}
      {!published && warnings.length > 0 && (
        <div className="mt-3 rounded-control border border-dashed border-warning/50 px-3 py-2 text-meta text-warning">
          <p className="font-semibold">AI draft: please check</p>
          {warnings.map((w) => (
            <p key={w}>• {w}</p>
          ))}
        </div>
      )}
      {error && (
        <div role="alert" className="mt-3 rounded-control bg-warning-soft px-3 py-2 text-meta text-warning">
          <p className="font-semibold">{error.message}</p>
          {error.problems?.map((p) => <p key={p}>• {p}</p>)}
        </div>
      )}

      <div className="mt-5 grid gap-5 md:grid-cols-[1fr_1fr]">
        <section className="rounded-2xl bg-card p-4 shadow-float md:p-5">
          {event.summary && <p className="text-lead font-semibold leading-snug">{event.summary}</p>}
          {event.narrative && <p className="mt-3 text-body whitespace-pre-line text-ink-2">{event.narrative}</p>}
          {!event.summary && !event.narrative && <p className="text-meta text-muted">No text yet.</p>}
        </section>
        <section className="rounded-2xl bg-card p-4 shadow-float md:p-5">
          <h2 className="text-meta font-semibold text-ink-2">Sources ({sources.length})</h2>
          <ul className="mt-2 grid gap-1.5 text-meta">
            {sources.map((s) => (
              <li key={s.id}>
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noreferrer" className="hover:text-accent hover:underline">
                    {s.title} ↗
                  </a>
                ) : (
                  s.title
                )}
                {s.notes && <span className="block text-micro text-muted">{s.notes}</span>}
              </li>
            ))}
            {!sources.length && <li className="text-muted">No sources</li>}
          </ul>
        </section>
      </div>

      <DatesPanel data={data} onChange={setData} />

      <section className="mt-5 rounded-2xl bg-card p-4 shadow-float md:p-5" aria-label="Timeline">
        <h2 className="font-semibold">Timeline ({steps.length} {steps.length === 1 ? "step" : "steps"})</h2>
        <p className="mt-1 text-meta text-muted">As visitors will see it. If a place or text is wrong, fix it in &ldquo;Edit&rdquo;.</p>
        <div className="mt-3">
          <TimelinePreview event={event} steps={steps} />
        </div>
      </section>
    </div>
  );
}

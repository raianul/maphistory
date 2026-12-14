"use client";

import { useState } from "react";
import { SpecialDayBanner } from "@/components/home/SpecialDayBanner";
import { MONTHS_BN } from "@/lib/events/days";
import { todayInDhaka } from "@/lib/events/schema";
import { DAY_LIMITS, specialDayFor, youtubeIdOf, type SpecialDay, type SpecialDayLink } from "@/lib/special-days";

const card = "overflow-hidden rounded-2xl border border-line bg-card";
const input = "h-11 w-full rounded-xl border border-line bg-card px-3 text-body outline-none focus:ring-2 focus:ring-accent-ring";
const btn = "h-10 rounded-full border border-line-strong px-4 text-meta font-semibold text-ink-2 hover:bg-hover disabled:opacity-40";
const bnNum = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });
const dateBn = (d: { month: number; day: number }) => `${bnNum(d.day)} ${MONTHS_BN[d.month - 1]}`;

/**
 * Admin → হোম পেজ → Hero: the default hero, or a special day's hero on its date. Saved with the
 * rest of the page (the Save bar).
 */
export function DayHeroesAdmin({
  days,
  onChange,
  places,
}: {
  days: SpecialDay[];
  onChange: (days: SpecialDay[]) => void;
  places: { slug: string; label: string }[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const today = todayInDhaka();
  const now = specialDayFor(today, days);
  const sorted = [...days].sort((a, b) => a.month - b.month || a.day - b.day);
  const set = (id: string, patch: Partial<SpecialDay>) => onChange(days.map((d) => (d.id === id ? { ...d, ...patch } : d)));

  function add() {
    const id = `day-${Date.now().toString(36)}`;
    onChange([...days, { id, on: false, month: today.month, day: today.day, year: null, eyebrow: "", title: "নতুন দিন", line: "", links: [] }]);
    setOpen(id);
  }

  return (
    <section aria-labelledby="h-hero">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 id="h-hero" className="text-lead font-bold">
            Hero: default or a special day
          </h2>
          <p className="mt-0.5 text-meta text-muted">
            On a day below, its hero is the top of the home page and the default hero (বুলি or the map) moves to the middle. Every other day shows the default. Days switch at
            midnight Bangladesh time.
          </p>
        </div>
        <button type="button" onClick={add} disabled={days.length >= DAY_LIMITS.days} className={`${btn} shrink-0`}>
          + Add a day
        </button>
      </div>

      <p className="mt-3 rounded-2xl bg-hover px-4 py-3 text-meta text-ink-2">
        Today ({dateBn(today)}): {now ? <strong>{now.title}</strong> : <strong>the default hero</strong>}
        {now ? " (a special day)" : ""}. Save to apply changes.
      </p>

      <ul className={`${card} mt-3`}>
        {sorted.map((d, i) => (
          <li key={d.id} className={i ? "border-t border-line" : ""}>
            <div className="flex items-center gap-3 px-4 py-2.5">
              <button type="button" onClick={() => setOpen(open === d.id ? null : d.id)} aria-expanded={open === d.id} className="min-w-0 flex-1 text-start">
                <span className="block truncate font-semibold">{d.title}</span>
                <span className="text-micro text-muted">
                  {dateBn(d)}
                  {d.year ? ` ${bnNum(d.year)} only` : ", every year"}
                  {now?.id === d.id ? " · showing today" : ""}
                  {d.on ? "" : " · off"}
                </span>
              </button>
              <span className="text-micro font-semibold text-accent">{open === d.id ? "Close" : "Edit"}</span>
              <Toggle on={d.on} label={`Show ${d.title} on its day`} onChange={(v) => set(d.id, { on: v })} />
            </div>
            {open === d.id && (
              <DayForm
                day={d}
                places={places}
                onChange={(patch) => set(d.id, patch)}
                onDelete={() => {
                  if (confirm(`Delete "${d.title}"?`)) onChange(days.filter((x) => x.id !== d.id));
                }}
              />
            )}
          </li>
        ))}
        {!days.length && <li className="px-4 py-3 text-meta text-muted">No special days: the default hero always shows.</li>}
      </ul>
    </section>
  );
}

function DayForm({
  day: d,
  places,
  onChange,
  onDelete,
}: {
  day: SpecialDay;
  places: { slug: string; label: string }[];
  onChange: (patch: Partial<SpecialDay>) => void;
  onDelete: () => void;
}) {
  const [video, setVideo] = useState(d.youtubeId ?? "");
  const [pick, setPick] = useState("");
  const setLink = (i: number, patch: Partial<SpecialDayLink>) => onChange({ links: d.links.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const moveLink = (i: number, to: number) => {
    if (to < 0 || to >= d.links.length) return;
    const next = [...d.links];
    const [x] = next.splice(i, 1);
    next.splice(to, 0, x);
    onChange({ links: next });
  };
  const daysInMonth = new Date(2024, d.month, 0).getDate();

  return (
    <div className="flex flex-col gap-4 border-t border-line bg-paper px-4 py-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-meta font-semibold">
          Day
          <select className={input} value={d.day} onChange={(e) => onChange({ day: Number(e.target.value) })}>
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-meta font-semibold">
          Month
          <select className={input} value={d.month} onChange={(e) => onChange({ month: Number(e.target.value), day: Math.min(d.day, new Date(2024, Number(e.target.value), 0).getDate()) })}>
            {MONTHS_BN.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-meta font-semibold">
          Year
          <select className={input} value={d.year ?? ""} onChange={(e) => onChange({ year: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Every year</option>
            {[0, 1, 2].map((k) => {
              const y = new Date().getFullYear() + k;
              return (
                <option key={y} value={y}>
                  {y} only
                </option>
              );
            })}
          </select>
        </label>
      </div>

      <label className="flex flex-col gap-1 text-meta font-semibold">
        Small line above the title
        <input className={input} value={d.eyebrow} maxLength={DAY_LIMITS.label} placeholder="১৬ ডিসেম্বর · বিজয় দিবস" onChange={(e) => onChange({ eyebrow: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-meta font-semibold">
        Title
        <input className={input} value={d.title} maxLength={DAY_LIMITS.title} onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-meta font-semibold">
        Text (one or two sentences)
        <textarea className={`${input} h-auto min-h-24 py-2`} value={d.line} maxLength={DAY_LIMITS.line} onChange={(e) => onChange({ line: e.target.value })} />
      </label>

      <div className="flex flex-col gap-2">
        <p className="text-meta font-semibold">Links ({d.links.length}/{DAY_LIMITS.links}): places, stories, maps</p>
        {d.links.map((l, i) => (
          <div key={i} className="grid gap-2 rounded-xl border border-line bg-card p-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <input className={input} value={l.label} placeholder="Name shown" aria-label="Name shown" onChange={(e) => setLink(i, { label: e.target.value })} />
            <input className={input} value={l.note ?? ""} placeholder="Small note (optional)" aria-label="Small note" onChange={(e) => setLink(i, { note: e.target.value })} />
            <input className={input} value={l.href} placeholder="/place/… or https://…" aria-label="Link" onChange={(e) => setLink(i, { href: e.target.value })} />
            <div className="flex items-center gap-1">
              <button type="button" className={btn} onClick={() => moveLink(i, i - 1)} disabled={i === 0} aria-label="Move up">
                ↑
              </button>
              <button type="button" className={btn} onClick={() => moveLink(i, i + 1)} disabled={i === d.links.length - 1} aria-label="Move down">
                ↓
              </button>
              <button type="button" className={btn} onClick={() => onChange({ links: d.links.filter((_, j) => j !== i) })} aria-label="Remove link">
                ✕
              </button>
            </div>
          </div>
        ))}
        {d.links.length < DAY_LIMITS.links && (
          <div className="flex flex-wrap gap-2">
            <input
              list={`places-${d.id}`}
              className={`${input} min-w-0 flex-1`}
              value={pick}
              placeholder="Add a place: type its name…"
              aria-label="Add a place"
              onChange={(e) => {
                const v = e.target.value;
                const p = places.find((x) => x.label === v);
                if (p) {
                  onChange({ links: [...d.links, { href: `/place/${p.slug}`, label: p.label }] });
                  setPick("");
                } else setPick(v);
              }}
            />
            <datalist id={`places-${d.id}`}>
              {places.map((p) => (
                <option key={p.slug} value={p.label} />
              ))}
            </datalist>
            <button type="button" className={btn} onClick={() => onChange({ links: [...d.links, { href: "", label: "" }] })}>
              + Other link
            </button>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-meta font-semibold">
          YouTube video (link or id, optional)
          <input
            className={input}
            value={video}
            placeholder="https://youtu.be/…"
            onChange={(e) => {
              setVideo(e.target.value);
              const id = youtubeIdOf(e.target.value);
              onChange({ youtubeId: id || undefined });
            }}
          />
          {video && !d.youtubeId && <span className="text-micro font-normal text-red-700">Not a YouTube link</span>}
        </label>
        <label className="flex flex-col gap-1 text-meta font-semibold">
          Video title
          <input className={input} value={d.videoTitle ?? ""} maxLength={DAY_LIMITS.title} disabled={!d.youtubeId} onChange={(e) => onChange({ videoTitle: e.target.value })} />
        </label>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-meta font-semibold">Preview on a phone (the home page&apos;s top on that day)</p>
        <div className="mx-auto w-full max-w-[390px] overflow-hidden rounded-[28px] border-4 border-ink/80">
          <SpecialDayBanner day={{ ...d, links: d.links.filter((l) => l.href && l.label) }} hero />
        </div>
      </div>

      <div>
        <button type="button" onClick={onDelete} className="h-10 rounded-full px-4 text-meta font-semibold text-red-700 hover:bg-red-50">
          Delete this day
        </button>
      </div>
    </div>
  );
}

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-accent" : "bg-line-strong"}`}>
      <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${on ? "start-[calc(100%-1.625rem)]" : "start-0.5"}`} />
    </button>
  );
}

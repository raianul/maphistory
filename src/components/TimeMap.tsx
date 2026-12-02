"use client";

import { getTimeEra, itemsIn, TIME_ERAS, timeRange, type TimeEraId, type TimeItem, type TimeSel, type TimeShow } from "@/lib/time-eras";
import { SidePanel } from "./SidePanel";

/*
 * "সময়ের মানচিত্র": pick an era (or a decade in it) and the map shows only what belongs to it, places
 * at the year their history begins and events at their year. The controls float along the bottom on
 * wide screens; on phones they sit at the top of the panel's sheet.
 */

const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });

export type { TimeSel, TimeShow } from "@/lib/time-eras";

/** The decades a slider can stop at in an era (the oldest era starts at its oldest item). */
function decadesOf(era: TimeEraId, items: TimeItem[]): [number, number] | null {
  const e = getTimeEra(era);
  if (e.to - e.from < 20) return null;
  const inEra = items.filter((i) => i.year >= e.from && i.year <= e.to).map((i) => i.year);
  const from = Math.floor((era === "ancient" && inEra.length ? Math.min(...inEra) : e.from) / 10) * 10;
  const to = Math.floor(Math.min(e.to, new Date().getFullYear()) / 10) * 10;
  return [from, to];
}

const decadeLabel = (d: number) => (d < 0 ? `খ্রিস্টপূর্ব ${bn(-d)}-এর দশক` : `${bn(d)}-এর দশক`);

/** The era buttons (with how much each has), the decade slider and the places / events switch. */
export function TimeControls({
  items,
  sel,
  show,
  onSel,
  onShow,
  onClose,
  className = "",
}: {
  items: TimeItem[] | null;
  sel: TimeSel;
  show: TimeShow;
  onSel: (s: TimeSel) => void;
  onShow: (s: TimeShow) => void;
  /** Leaves the time map (desktop's floating controls). */
  onClose?: () => void;
  className?: string;
}) {
  const era = getTimeEra(sel.era);
  const all = items ?? [];
  const shown = all.filter((i) => show === "both" || i.kind === show);
  const counts = TIME_ERAS.map((e) => shown.filter((i) => i.year >= e.from && i.year <= e.to).length);
  const max = Math.max(1, ...counts);
  const here = itemsIn(all, sel, show);
  const places = here.filter((i) => i.kind === "place").length;
  const events = here.length - places;
  const decades = decadesOf(sel.era, all);
  const [from, to] = timeRange(sel);

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="text-lead font-bold leading-tight">
            {sel.decade !== null ? decadeLabel(sel.decade) : `${era.bn}${sel.era === "y1971" ? "" : " আমল"}`}{" "}
            <span className="text-body font-normal text-muted">· {sel.decade !== null ? `${bn(from)}–${bn(to)}` : era.range}</span>
          </p>
          <p className="text-meta text-muted">
            {items === null
              ? "আনা হচ্ছে…"
              : here.length === 0
                ? "এই সময়ের কিছু এখনো মানচিত্রে নেই"
                : [places ? `${bn(places)}টি জায়গার ইতিহাস শুরু` : "", events ? `${bn(events)}টি ঘটনা` : ""].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div role="group" aria-label="দেখান" className="flex gap-0.5 rounded-full bg-hover p-0.5">
          {(
            [
              ["both", "দুটোই"],
              ["place", "জায়গা"],
              ["event", "ঘটনা"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={show === id}
              onClick={() => onShow(id)}
              className={`h-8 rounded-full px-3 text-meta transition-colors ${show === id ? "bg-card font-semibold shadow-sm" : "text-ink-2 hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="সময়ের মানচিত্র বন্ধ করুন" className="grid size-9 place-items-center rounded-full text-muted hover:bg-hover hover:text-ink">
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M5 5l10 10M15 5 5 15" />
            </svg>
          </button>
        )}
      </div>

      {/* Each era: a bar for how much it has, and its button. */}
      <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
        <div className="grid min-w-[520px] grid-cols-[1fr_1fr_1.3fr_2.2fr_1fr_0.8fr_1fr] gap-1">
          {TIME_ERAS.map((e, i) => {
            const on = e.id === sel.era;
            return (
              <div key={e.id} className="flex flex-col justify-end gap-1">
                <div className="flex h-10 items-end">
                  <div
                    className="w-full rounded-t-[4px] transition-[height]"
                    style={{ height: `${Math.max(6, (counts[i] / max) * 100)}%`, background: e.hex, opacity: on ? 1 : 0.35 }}
                    title={`${bn(counts[i])}টি`}
                  />
                </div>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onSel({ era: e.id, decade: null })}
                  className="h-10 rounded-[10px] px-1 text-meta transition-shadow"
                  style={on ? { background: e.hex, color: "#fff", fontWeight: 700, boxShadow: `0 0 0 3px ${e.soft}` } : { background: e.soft, color: e.text }}
                >
                  {e.bn}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* A decade within the era. */}
      {decades && (
        <div className="flex items-center gap-3">
          <input
            id="time-decade"
            type="range"
            min={decades[0]}
            max={decades[1]}
            step={10}
            value={sel.decade ?? decades[0]}
            onChange={(e) => onSel({ era: sel.era, decade: Number(e.target.value) })}
            aria-label="দশক"
            className="min-w-0 flex-1"
            style={{ accentColor: era.hex }}
          />
          {sel.decade !== null ? (
            <button type="button" onClick={() => onSel({ era: sel.era, decade: null })} className="shrink-0 text-meta font-semibold text-accent hover:underline">
              পুরো আমল
            </button>
          ) : (
            <span className="shrink-0 text-micro text-muted">টেনে দশক বেছে নিন</span>
          )}
        </div>
      )}
    </div>
  );
}

/** The side panel (phones: the sheet): the controls on phones, then what the chosen time holds, by year. */
export function TimePanel({
  items,
  sel,
  show,
  onSel,
  onShow,
  onPick,
  onClose,
}: {
  items: TimeItem[] | null;
  sel: TimeSel;
  show: TimeShow;
  onSel: (s: TimeSel) => void;
  onShow: (s: TimeShow) => void;
  onPick: (i: TimeItem) => void;
  onClose: () => void;
}) {
  const era = getTimeEra(sel.era);
  const list = itemsIn(items ?? [], sel, show);
  return (
    <SidePanel title="সময়ের মানচিত্র" onClose={onClose}>
      <div className="pb-10">
        <TimeControls items={items} sel={sel} show={show} onSel={onSel} onShow={onShow} className="mb-5 md:hidden" />
        <header className="hidden md:block">
          <p className="text-meta font-semibold" style={{ color: era.text }}>
            সময়ের মানচিত্র
          </p>
          <h1 className="text-display font-bold tracking-tight">{sel.decade !== null ? decadeLabel(sel.decade) : `${era.bn}${sel.era === "y1971" ? "" : " আমল"}`}</h1>
          <p className="mt-1 text-meta text-ink-2">এই সময়ে যেসব জায়গার ইতিহাস শুরু, আর যা ঘটেছিল, সাল ধরে।</p>
        </header>
        {items === null ? (
          <p className="mt-6 text-meta text-muted">আনা হচ্ছে…</p>
        ) : list.length === 0 ? (
          <p className="mt-6 text-meta text-muted">এই সময়ের কিছু এখনো মানচিত্রে নেই। অন্য আমল বা দশক বেছে নিন।</p>
        ) : (
          <ol className="mt-4 grid">
            {list.map((i) => (
              <li key={`${i.kind}:${i.slug}`}>
                <button type="button" onClick={() => onPick(i)} className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-start transition-colors hover:bg-hover active:bg-pressed">
                  <span className="w-14 shrink-0 pt-0.5 text-meta font-bold" style={{ color: i.kind === "place" ? era.text : undefined }}>
                    {i.year < 0 ? `খ্রি.পূ. ${bn(-i.year)}` : bn(i.year)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{i.name}</span>
                    <span className="block text-micro text-muted">{i.kind === "place" ? "জায়গা · ইতিহাস শুরু" : `ঘটনা${i.date ? ` · ${i.date}` : ""} · ধাপে ধাপে মানচিত্রে`}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-6 text-micro text-muted">জায়গার সাল মানে সেই জায়গার ইতিহাস যেখান থেকে শুরু; সবসময় নির্মাণের সাল নয়।</p>
      </div>
    </SidePanel>
  );
}

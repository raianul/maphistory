"use client";

import { useState } from "react";
import type { AiPlace } from "@/lib/ai/types";
import { areaPath, areaStoryTarget, districtsOf, getDistrict, getDivision, tripPath, type AreaLevel } from "@/lib/bd-areas";
import type { AreaCountsData, AreaSelection } from "@/lib/area-layers";
import type { MapPin } from "@/lib/map-pin";
import { AiPanel } from "./AiPanel";
import { useFeature } from "./Features";
import { possessive } from "@/lib/jela/shared";
import { TripEntry } from "./TripPlan";

const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });

/**
 * A division's or district's panel: its story (written by the AI once, saved, like a place's),
 * and before it, what is inside: a division's districts, a district's places on the map.
 */
export function AreaPanel({
  level,
  slug,
  counts,
  pins,
  initial,
  onDistrict,
  onDivision,
  onPlace,
  onExplore,
  onTrip,
  onClose,
}: {
  level: AreaLevel;
  slug: string;
  counts: AreaCountsData;
  /** A district's places (null while loading). */
  pins: MapPin[] | null;
  /** The saved story, already loaded with the page. */
  initial?: AiPlace;
  onDistrict: (slug: string) => void;
  onDivision: (slug: string) => void;
  onPlace: (p: MapPin) => void;
  onExplore?: (name: string) => void;
  /** A district's visit plan ("ঘুরে দেখুন"). */
  onTrip?: () => void;
  onClose: () => void;
}) {
  const trip = useFeature("trip");
  const jela = useFeature("jela");
  const target = areaStoryTarget(level, slug);
  if (!target) return null;
  return (
    <AiPanel
      target={target}
      initial={initial}
      onClose={onClose}
      onExplore={onExplore}
      shareUrl={areaPath(level, slug)}
      extra={
        level === "division" ? (
          <DivisionDistricts division={slug} counts={counts} onDistrict={onDistrict} />
        ) : (
          <>
            {/* A plan needs at least two places to choose between. */}
            {trip && onTrip && (pins?.length ?? 0) >= 2 && <TripEntry name={getDistrict(slug)?.name_bn ?? ""} href={tripPath(slug)} onOpen={onTrip} />}
            {jela && <JelaEntry slug={slug} />}
            <DistrictPlaces district={slug} pins={pins} onPlace={onPlace} onDivision={onDivision} />
          </>
        )
      }
    />
  );
}

/** "আমার জেলার সেরা ৩": the district's lists page, from its panel. */
function JelaEntry({ slug }: { slug: string }) {
  const name = getDistrict(slug)?.name_bn ?? "";
  return (
    <a href={`/jela/${slug}`} className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-line px-4 py-3 text-start transition-colors hover:border-accent hover:bg-hover">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FFC65C] font-bold text-[#15112A]" aria-hidden>
        ৩
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">আপনার {possessive(name)} সেরা ৩</span>
        <span className="block text-meta text-ink-2">পাঠকদের তালিকা দেখুন, নিজেরটা বানিয়ে শেয়ার করুন</span>
      </span>
      <span className="text-accent" aria-hidden>
        →
      </span>
    </a>
  );
}

const sectionTitle = "mb-2 flex items-baseline justify-between gap-2 text-body font-bold";

/** A division's districts, each with how many places it has: tapping one goes there. */
function DivisionDistricts({ division, counts, onDistrict }: { division: string; counts: AreaCountsData; onDistrict: (slug: string) => void }) {
  const list = districtsOf(division);
  const total = counts.divisions[division] ?? 0;
  return (
    <section className="mt-6" aria-label="জেলাসমূহ">
      <h2 className={sectionTitle}>
        <span>জেলাসমূহ</span>
        <span className="text-meta font-normal text-muted">
          {bn(list.length)}টি জেলা{total ? ` · ${bn(total)}টি জায়গা` : ""}
        </span>
      </h2>
      <ul className="grid grid-cols-2 gap-2">
        {list.map((d) => {
          const n = counts.districts[d.slug] ?? 0;
          return (
            <li key={d.slug}>
              {/* A real link (search engines follow it); a tap stays on the map. */}
              <a
                href={areaPath("district", d.slug)}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  onDistrict(d.slug);
                }}
                className="flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl border border-line px-3 py-2 text-start transition-colors hover:border-accent/40 hover:bg-accent-soft"
              >
                <span className="font-semibold">{d.name_bn}</span>
                <span className={`text-micro ${n ? "text-accent" : "text-muted"}`}>{n ? `${bn(n)}টি` : "—"}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** How many of a district's places show before "সবগুলো দেখুন". */
const FIRST_PLACES = 8;

/** A district's places on the map (the most liked first): tapping one opens it. And the way up to its division. */
function DistrictPlaces({ district, pins, onPlace, onDivision }: { district: string; pins: MapPin[] | null; onPlace: (p: MapPin) => void; onDivision: (slug: string) => void }) {
  const [all, setAll] = useState(false);
  const d = getDistrict(district);
  const division = getDivision(d?.division);
  const sorted = [...(pins ?? [])].sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0) || Number(b.verified) - Number(a.verified));
  // Every place is in the HTML (as a link search engines follow); past the first few, hidden until "সবগুলো দেখুন".
  return (
    <section className="mt-6" aria-label="এই জেলার জায়গা">
      <h2 className={sectionTitle}>
        <span>এই জেলার জায়গা</span>
        {division && (
          <button type="button" onClick={() => onDivision(division.slug)} className="text-meta font-semibold text-accent hover:underline">
            {division.name_bn} বিভাগ →
          </button>
        )}
      </h2>
      {pins === null ? (
        <div className="flex flex-col gap-2" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className="skeleton h-12 rounded-2xl" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <p className="rounded-2xl bg-hover px-4 py-3 text-meta text-muted">এই জেলার কোনো জায়গা এখনো মানচিত্রে যোগ হয়নি।</p>
      ) : (
        <>
          <ul className="flex flex-col gap-1">
            {sorted.map((p, i) => (
              <li key={`${p.name}@${p.lat},${p.lng}`} hidden={!all && i >= FIRST_PLACES}>
                <a
                  href={p.slug ? `/place/${p.slug}` : "#"}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    e.preventDefault();
                    onPlace(p);
                  }}
                  className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl px-2 py-1.5 text-start transition-colors hover:bg-hover"
                >
                  {p.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a small outside picture (Commons / YouTube)
                    <img src={p.thumb} alt="" className="size-10 shrink-0 rounded-xl bg-hover object-cover" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                  ) : (
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent" aria-hidden>
                      <span className="size-2 rounded-full bg-accent" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.label}</span>
                    {p.line && <span className="block truncate text-meta text-muted">{p.line}</span>}
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {sorted.length > FIRST_PLACES && (
            <button type="button" onClick={() => setAll((a) => !a)} className="mt-2 h-10 w-full rounded-full border border-line text-meta font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink">
              {all ? "কম দেখান" : `সবগুলো দেখুন (${bn(sorted.length)}টি)`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

/**
 * Where on the map the visitor is: বাংলাদেশ › ঢাকা বিভাগ › গাজীপুর জেলা. Each step goes back up; the
 * last one reopens its panel when it is closed. With nothing chosen, a hint to pick a division.
 */
export function AreaTrail({
  sel,
  infoOpen,
  hint,
  onCountry,
  onDivision,
  onInfo,
}: {
  sel: AreaSelection;
  infoOpen: boolean;
  /** Show "pick a division" when nothing is chosen (the whole country is in view). */
  hint: boolean;
  onCountry: () => void;
  onDivision: (slug: string) => void;
  onInfo: () => void;
}) {
  const division = getDivision(sel.division);
  const district = getDistrict(sel.district);
  if (!division && !hint) return null;
  const step = "flex h-9 shrink-0 items-center rounded-full px-3 text-meta whitespace-nowrap transition-colors";
  const sep = (
    <svg viewBox="0 0 20 20" className="size-3.5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="m8 5 5 5-5 5" />
    </svg>
  );
  const last = district ? `${district.name_bn} জেলা` : division ? `${division.name_bn} বিভাগ` : null;
  return (
    <nav aria-label="এলাকা" className="no-scrollbar pointer-events-auto mt-2 flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-full bg-card p-1 shadow-float">
      {division ? (
        <button type="button" onClick={onCountry} className={`${step} text-ink-2 hover:bg-hover hover:text-ink`}>
          বাংলাদেশ
        </button>
      ) : (
        <span className={`${step} gap-1.5 text-ink-2`}>
          <span className="font-semibold text-ink">বাংলাদেশ</span>· একটি বিভাগ বেছে নিন
        </span>
      )}
      {division && district && (
        <>
          {sep}
          <button type="button" onClick={() => onDivision(division.slug)} className={`${step} text-ink-2 hover:bg-hover hover:text-ink`}>
            {division.name_bn} বিভাগ
          </button>
        </>
      )}
      {last && (
        <>
          {sep}
          <button
            type="button"
            onClick={onInfo}
            aria-pressed={infoOpen}
            title={infoOpen ? undefined : "ইতিহাস ও তথ্য দেখুন"}
            className={`${step} gap-1.5 font-semibold ${infoOpen ? "bg-accent-soft text-accent" : "text-ink hover:bg-hover"}`}
          >
            {last}
            {!infoOpen && (
              <span className="grid size-5 place-items-center rounded-full bg-accent text-[0.7rem] font-bold text-on-accent" aria-hidden>
                i
              </span>
            )}
          </button>
        </>
      )}
    </nav>
  );
}

import Link from "next/link";
import { AREA_SHAPES } from "@/lib/bd-area-shapes";
import { DISTRICTS, DIVISIONS } from "@/lib/bd-areas";
import { frameFor, project, shapePath } from "@/lib/home-page";
import { bn, jelaPath } from "@/lib/jela/shared";
import { BD_BOUNDS } from "@/lib/region";

const W = 360;
const [[WEST, SOUTH], [EAST, NORTH]] = BD_BOUNDS;
const FRAME = frameFor([WEST, SOUTH, EAST, NORTH], W, 6);
/** The 64 districts, simplified for a phone-sized drawing (drawn once per server; ~20 KB of SVG). */
const PATHS = AREA_SHAPES.features
  .filter((f) => f.properties.level === "district")
  .map((f) => ({ slug: f.properties.slug, d: shapePath(f.geometry, FRAME, 0.008) }));
const DIVISION_PATHS = AREA_SHAPES.features.filter((f) => f.properties.level === "division").map((f) => ({ slug: f.properties.slug, d: shapePath(f.geometry, FRAME, 0.008) }));
const byslug = new Map(DISTRICTS.map((d) => [d.slug, d]));

/** The shade steps, by how many cards a district has. */
export const SHADES = [
  { min: 0, fill: "#FFF3D6", label: "০" },
  { min: 1, fill: "#FFD98A", label: "১+" },
  { min: 10, fill: "#FFB938", label: "১০+" },
  { min: 50, fill: "#E08A00", label: "৫০+" },
] as const;
const CLOSED = "#E4E1EC";

export const shadeOf = (cards: number) => [...SHADES].reverse().find((s) => cards >= s.min)!.fill;

/**
 * Bangladesh's 64 districts as a tappable map (plain SVG from the server, no map library): open
 * districts shaded by how many cards they have, closed ones grey. Every district opens its page;
 * a closed one says "শীঘ্রই খুলছে" there. Open districts are named when only a few are open.
 */
export function DistrictMap({ counts, open }: { counts: Map<string, number>; open: (slug: string) => boolean }) {
  const openCount = DISTRICTS.filter((d) => open(d.slug)).length;
  const named = openCount <= 12;
  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${FRAME.w} ${FRAME.h}`} className="mx-auto h-auto w-full max-w-[26rem]" role="group" aria-label="বাংলাদেশের ৬৪ জেলার মানচিত্র: জেলায় ট্যাপ করুন">
        {PATHS.map((p) => {
          const d = byslug.get(p.slug);
          if (!d) return null;
          const isOpen = open(p.slug);
          const cards = counts.get(p.slug) ?? 0;
          const label = isOpen ? `${d.name_bn}: ${cards ? `${bn(cards)}টি কার্ড` : "প্রথম কার্ড আপনার"}` : `${d.name_bn}: শীঘ্রই খুলছে`;
          return (
            <Link key={p.slug} href={jelaPath(p.slug)} aria-label={label} className="group outline-none">
              <path
                d={p.d}
                fill={isOpen ? shadeOf(cards) : CLOSED}
                stroke="#FFFFFF"
                strokeWidth="0.8"
                strokeLinejoin="round"
                className="transition-[filter] group-hover:brightness-95 group-focus-visible:brightness-90"
              >
                <title>{label}</title>
              </path>
            </Link>
          );
        })}
        <g aria-hidden pointerEvents="none">
          {DIVISION_PATHS.map((p) => (
            <path key={p.slug} d={p.d} fill="none" stroke="#6b5b95" strokeOpacity="0.55" strokeWidth="1.1" strokeLinejoin="round" />
          ))}
        </g>
        <g aria-hidden pointerEvents="none">
          {named
            ? DISTRICTS.filter((d) => open(d.slug)).map((d) => {
                const [x, y] = project(FRAME, d.label[0], d.label[1]);
                return (
                  <text key={d.slug} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fill="#15112A" fontSize="11" fontWeight="700" paintOrder="stroke" stroke="#FFFFFF" strokeWidth="3">
                    {d.name_bn}
                  </text>
                );
              })
            : DIVISIONS.map((d) => {
                const [x, y] = project(FRAME, d.label[0], d.label[1]);
                return (
                  <text key={d.slug} x={x} y={y} textAnchor="middle" fill="#3A3160" fontSize="10" fontWeight="600" paintOrder="stroke" stroke="#FFFFFF" strokeWidth="2.5">
                    {d.name_bn}
                  </text>
                );
              })}
        </g>
      </svg>
      <figcaption className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-micro text-muted">
        <span>কার্ড:</span>
        {SHADES.map((s) => (
          <span key={s.min} className="flex items-center gap-1">
            <span className="size-3 rounded-sm border border-line" style={{ background: s.fill }} aria-hidden />
            {s.label}
          </span>
        ))}
        {openCount < DISTRICTS.length && (
          <span className="flex items-center gap-1">
            <span className="size-3 rounded-sm border border-line" style={{ background: CLOSED }} aria-hidden />
            শীঘ্রই খুলছে
          </span>
        )}
      </figcaption>
    </figure>
  );
}

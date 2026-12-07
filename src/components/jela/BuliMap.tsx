"use client";

import Link from "next/link";
import type { BuliDistrict } from "@/lib/jela/buli-data";
import type { BuliGeo } from "@/lib/jela/buli-map";
import { bn, BULI_PATH } from "@/lib/jela/shared";

/** The shade steps by card count: more cards, a brighter district. */
const STEPS = [0, 1, 5, 20, 100] as const;
const THEMES = {
  // The night home page: purple to amber.
  dark: { ramp: ["#4a3f6e", "#6b5b95", "#8a7ab3", "#c79a4a", "#FFC65C"], closed: "#2A2342", stroke: "#15112A", division: "#15112A", selected: "#FFC65C", label: "#fafaf9", halo: "#15112A" },
  // /buli on paper: light to deep purple.
  light: { ramp: ["#ece9f3", "#d6cfe6", "#ab9fcb", "#8a7ab3", "#6b5b95"], closed: "#FFFFFF", stroke: "#FFFFFF", division: "#6b5b95", selected: "#FFC65C", label: "#15112A", halo: "#FFFFFF" },
} as const;

export const shadeIndex = (cards: number): number => STEPS.reduce<number>((i, s, k) => (cards >= s ? k : i), 0);

export function Legend({ theme = "light", closed }: { theme?: keyof typeof THEMES; closed: boolean }) {
  const t = THEMES[theme];
  const muted = theme === "dark" ? "text-[#ab9fcb]" : "text-[#4a3f6e]";
  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-micro ${muted}`}>
      <span>কম কার্ড</span>
      <span className="flex overflow-hidden rounded-sm border border-black/5" aria-hidden>
        {t.ramp.map((c) => (
          <span key={c} className="h-2.5 w-5" style={{ background: c }} />
        ))}
      </span>
      <span>বেশি কার্ড</span>
      {closed && (
        <span className="ms-2 flex items-center gap-1">
          <span className="h-2.5 w-5 rounded-sm border border-[#d6cfe6]" style={{ background: t.closed }} aria-hidden />
          শীঘ্রই খুলছে
        </span>
      )}
    </div>
  );
}

/**
 * Bangladesh's 64 districts, shaded by card count; closed districts plain. With `onSelect` a tap
 * picks a district (on /buli); without, each district links to /buli?d=<district> (home page).
 * `bubbles`: a few districts' top word, drawn as speech bubbles. Every district is a real link or
 * button with its name, so the map works by keyboard and screen reader too.
 */
export function BuliMap({
  geo,
  districts,
  theme = "light",
  selected,
  onSelect,
  bubbles = [],
  names = false,
  className = "",
}: {
  geo: BuliGeo;
  districts: BuliDistrict[];
  theme?: keyof typeof THEMES;
  selected?: string | null;
  onSelect?: (slug: string) => void;
  bubbles?: { slug: string; word: string }[];
  /** Name the open districts (when only a few are open). */
  names?: boolean;
  className?: string;
}) {
  const t = THEMES[theme];
  const info = new Map(districts.map((d) => [d.slug, d]));
  const at = new Map(geo.districts.map((d) => [d.slug, d.label]));
  return (
    <svg viewBox={`0 0 ${geo.w} ${geo.h}`} className={`block h-auto w-full ${className}`} role="group" aria-label="বাংলাদেশের ৬৪ জেলার মানচিত্র">
      {geo.districts.map((p) => {
        const d = info.get(p.slug);
        if (!d) return null;
        const fill = p.slug === selected ? t.selected : d.open ? t.ramp[shadeIndex(d.cards)] : t.closed;
        const label = d.open ? `${d.bn}: ${d.cards ? `${bn(d.cards)}টি কার্ড` : "প্রথম কার্ড আপনার"}` : `${d.bn}: শীঘ্রই খুলছে`;
        const shape = (
          <path d={p.d} fill={fill} stroke={t.stroke} strokeWidth="0.6" strokeLinejoin="round" className="transition-[filter] group-hover:brightness-110 group-focus-visible:brightness-125">
            <title>{label}</title>
          </path>
        );
        return onSelect ? (
          <g
            key={p.slug}
            role="button"
            tabIndex={0}
            aria-label={label}
            aria-pressed={p.slug === selected}
            className="group cursor-pointer outline-none"
            onClick={() => onSelect(p.slug)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(p.slug);
              }
            }}
          >
            {shape}
          </g>
        ) : (
          <Link key={p.slug} href={`${BULI_PATH}?d=${p.slug}`} aria-label={label} className="group outline-none">
            {shape}
          </Link>
        );
      })}
      <g aria-hidden pointerEvents="none">
        {geo.divisions.map((p) => (
          <path key={p.slug} d={p.d} fill="none" stroke={t.division} strokeOpacity={theme === "dark" ? 1 : 0.5} strokeWidth="1" strokeLinejoin="round" />
        ))}
      </g>
      {names && (
        <g aria-hidden pointerEvents="none">
          {districts
            .filter((d) => d.open && at.has(d.slug))
            .map((d) => {
              const [x, y] = at.get(d.slug)!;
              return (
                <text key={d.slug} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fill={t.label} fontSize="10" fontWeight="700" paintOrder="stroke" stroke={t.halo} strokeWidth="2.5">
                  {d.bn}
                </text>
              );
            })}
        </g>
      )}
      <g aria-hidden pointerEvents="none">
        {bubbles.map((b) => {
          const p = at.get(b.slug);
          if (!p) return null;
          const w = Math.max(40, b.word.length * 8.5 + 18);
          const [x, y] = [Math.min(Math.max(p[0], w / 2 + 2), geo.w - w / 2 - 2), p[1]];
          return (
            <g key={b.slug}>
              <rect x={x - w / 2} y={y - 32} width={w} height="20" rx="10" fill="#fafaf9" />
              <text x={x} y={y - 18} textAnchor="middle" fontSize="11" fontWeight="600" fill="#15112A">
                {b.word}
              </text>
              <circle cx={p[0]} cy={y - 4} r="3" fill="#fafaf9" />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

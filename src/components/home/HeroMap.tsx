import Link from "next/link";
import { AREA_SHAPES } from "@/lib/bd-area-shapes";
import { DIVISIONS } from "@/lib/bd-areas";
import { frameFor, project, shapePath } from "@/lib/home-page";
import { MAP_PATH } from "@/lib/links";
import { BD_BOUNDS } from "@/lib/region";

const W = 520;
const [[WEST, SOUTH], [EAST, NORTH]] = BD_BOUNDS;
const FRAME = frameFor([WEST, SOUTH, EAST, NORTH], W, 24);
/** The divisions, flat and simplified (drawn once per server render; a few KB of SVG). */
const DIVISION_PATHS = AREA_SHAPES.features
  .filter((f) => f.properties.level === "division")
  .map((f) => ({
    slug: f.properties.slug,
    d: shapePath(f.geometry, FRAME, 0.02),
  }));

/**
 * The desktop hero's drawing: Bangladesh's divisions in flat purple, the featured places as amber
 * pins with their Bangla names, joined by a dotted route. Each pin opens the map on its place.
 * No map library: plain SVG from the server.
 */
export function HeroMap({
  pins,
}: {
  pins: { slug: string; label: string; lat: number; lng: number }[];
}) {
  // A name only where it has room: a pin close to one already named stays unnamed (its link still says it).
  const named: [number, number][] = [];
  const pts = pins.map((p) => {
    const at = project(FRAME, p.lng, p.lat);
    const room = named.every(
      ([x, y]) => Math.abs(x - at[0]) > 90 || Math.abs(y - at[1]) > 18,
    );
    if (room) named.push(at);
    return { ...p, at, room };
  });
  // The dotted route: north to south, so it reads as a journey down the country.
  const route = [...pts].sort((a, b) => b.lat - a.lat);
  return (
    <svg
      viewBox={`0 0 ${FRAME.w} ${FRAME.h}`}
      className="h-full max-h-[620px] w-full"
      role="group"
      aria-label="বাংলাদেশের মানচিত্রে বাছাই করা জায়গা"
    >
      <g>
        {DIVISION_PATHS.map((p) => (
          <path
            key={p.slug}
            d={p.d}
            fill="#3A3160"
            stroke="#15112A"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        ))}
      </g>
      <g aria-hidden>
        {DIVISIONS.map((d) => {
          const [x, y] = project(FRAME, d.label[0], d.label[1]);
          return (
            <text
              key={d.slug}
              x={x}
              y={y}
              textAnchor="middle"
              fill="#8F86B3"
              fontSize="11"
              fontWeight="600"
            >
              {d.name_bn}
            </text>
          );
        })}
      </g>
      {route.length > 1 && (
        <polyline
          points={route.map((p) => p.at.join(",")).join(" ")}
          fill="none"
          stroke="#FFC65C"
          strokeOpacity="0.55"
          strokeWidth="1.6"
          strokeDasharray="2 5"
          strokeLinecap="round"
          aria-hidden
        />
      )}
      {pts.map((p) => (
        <Link
          key={p.slug}
          href={`${MAP_PATH}?place=${p.slug}`}
          aria-label={`${p.label}: মানচিত্রে দেখুন`}
          className="group"
        >
          <g transform={`translate(${p.at[0]} ${p.at[1]})`}>
            <circle
              r="13"
              fill="#FFC65C"
              opacity="0.18"
              className="transition-opacity group-hover:opacity-40"
            />
            <path
              d="M0 0c-1.8-3.6-7-7.4-7-12.2a7 7 0 0 1 14 0C7-7.4 1.8-3.6 0 0z"
              fill="#FFC65C"
              stroke="#15112A"
              strokeWidth="1.2"
            />
            <circle cy="-12" r="2.4" fill="#15112A" />
            {p.room && (
              <text
                x="10"
                y="-8"
                fill="#FFFFFF"
                fontSize="12.5"
                fontWeight="600"
                paintOrder="stroke"
                stroke="#15112A"
                strokeWidth="3"
                strokeLinejoin="round"
                className="group-hover:fill-[#FFC65C]"
              >
                {p.label}
              </text>
            )}
          </g>
        </Link>
      ))}
    </svg>
  );
}

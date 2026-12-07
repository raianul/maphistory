/**
 * "আমার জেলা" share card: the district's outline in night purple with our places as amber pins,
 * "আমার কুমিল্লা", the visitor's top 3 in each category they filled, their name, and the invitation
 * to make one's own. Two sizes: a Facebook post or story (1080×1350) and a link preview
 * (1200×630). Bangla text is shaped with HarfBuzz (bangla-text.ts). Server-side only.
 */
import { ImageResponse } from "next/og";
import { areaShape } from "../bd-area-shapes";
import { getDistrict } from "../bd-areas";
import { categoryOf, CATEGORY_KEYS, bn, possessive, topTitle, type JelaCategory, type JelaItems } from "../jela/shared";
import { markSvg } from "../logo";
import { SITE } from "../places";
import { banglaSvg, svgDataUrl, type ShapedText } from "./bangla-text";

export const JELA = { night: "#15112A", shape: "#2A2342", edge: "#8A7FB8", amber: "#FFC65C", soft: "#C9C3E0", panel: "rgba(255,255,255,0.07)" };

const img = (t: ShapedText) => (
  // eslint-disable-next-line @next/next/no-img-element -- drawn into the generated image
  <img src={svgDataUrl(t.svg)} width={t.width} height={t.height} alt="" />
);

type Ring = [number, number][];

/**
 * The district's outline (and pins) as an SVG `size` px square: longitude scaled by the cosine of
 * the latitude, so the shape isn't stretched.
 */
export function outlineSvg(district: string, pins: { lat: number; lng: number }[], size: number): string | null {
  const f = areaShape("district", district);
  if (!f) return null;
  const polys: Ring[][] = f.geometry.type === "Polygon" ? [f.geometry.coordinates as Ring[]] : (f.geometry.coordinates as Ring[][]);
  const outer = polys.map((p) => p[0]);
  const pts = outer.flat();
  const lats = pts.map((p) => p[1]);
  const lngs = pts.map((p) => p[0]);
  const [s, n, w, e] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const k = Math.cos((((s + n) / 2) * Math.PI) / 180);
  const pad = size * 0.06;
  const scale = (size - 2 * pad) / Math.max((e - w) * k, n - s);
  const ox = (size - (e - w) * k * scale) / 2;
  const oy = (size - (n - s) * scale) / 2;
  const at = (lng: number, lat: number) => [ox + (lng - w) * k * scale, oy + (n - lat) * scale] as const;
  const d = outer.map((ring) => ring.map(([x, y], i) => `${i ? "L" : "M"}${at(x, y).map((v) => v.toFixed(1)).join(" ")}`).join("") + "Z").join("");
  const r = size / 90;
  const dots = pins
    .filter((p) => p.lat >= s && p.lat <= n && p.lng >= w && p.lng <= e)
    .slice(0, 40)
    .map((p, i) => {
      const [x, y] = at(p.lng, p.lat);
      const glow = i < 3 ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 3).toFixed(1)}" fill="${JELA.amber}" opacity="0.22"/>` : "";
      return `${glow}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${JELA.amber}"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><path d="${d}" fill="${JELA.shape}" stroke="${JELA.edge}" stroke-width="${(size / 200).toFixed(1)}" stroke-linejoin="round"/>${dots}</svg>`;
}

export type JelaCardInput = {
  district: string;
  nickname: string | null;
  /** Null: the card without picks (a private list seen by someone else, or a district's invitation). */
  items: JelaItems | null;
  team?: boolean;
  pins: { lat: number; lng: number }[];
  format: "post" | "link";
  /** One category only: "বাগেরহাটের সেরা ৩টি বুলি", its picks large. */
  only?: JelaCategory;
};

export async function jelaCard({ district, nickname, items, team, pins, format, only }: JelaCardInput): Promise<Response> {
  const d = getDistrict(district)!;
  const post = format === "post";
  const size = post ? { width: 1080, height: 1350 } : { width: 1200, height: 630 };
  const single = only && items?.[only]?.length ? only : undefined;
  const rows = single ? [single] : items ? CATEGORY_KEYS.filter((k) => items[k]?.length) : [];
  // The link card has room for 3 categories; the post for all 6, smaller when there are many.
  const shown = post ? rows : rows.slice(0, 3);
  const dense = post && shown.length > 4;
  // Each category: its #1 large, #2 and #3 smaller beneath (left out on a crowded link card).
  const rest = post || shown.length <= 2;
  const pad = post ? 80 : 56;
  const inner = post ? size.width - 2 * pad : 760;
  const fs = post ? (dense ? { label: 20, first: 32, rest: 22 } : { label: 28, first: 48, rest: 32 }) : { label: 16, first: 28, rest: 19 };
  // A single category: no label, all three large.
  const big = post ? 64 : 28;
  const shapeSize = post ? (dense ? 460 : 560) : 500;
  const shape = outlineSvg(district, pins, shapeSize);
  const footerNote = team ? "Place & Past টিমের তালিকা" : "পাঠকের পছন্দ · AI-প্রস্তাব থেকে বাছাই";

  const [eyebrow, mine, name, by, cta, place, amp, past, tagline, note, more, empty] = await Promise.all([
    banglaSvg("আমার জেলার সেরা ৩", { size: post ? 34 : 24, color: JELA.soft, maxWidth: inner, maxLines: 1, weight: "Regular" }),
    single
      ? banglaSvg(topTitle(single, items![single]!.length), { size: post ? 80 : 42, color: "#ffffff", maxWidth: inner, maxLines: 1 })
      : banglaSvg("আমার", { size: post ? (dense ? 92 : 104) : 64, color: "#ffffff", maxWidth: 400, maxLines: 1 }),
    single
      ? banglaSvg(possessive(d.name_bn), { size: post ? 80 : 42, color: JELA.amber, maxWidth: inner - (post ? 300 : 220), maxLines: 1 })
      : banglaSvg(d.name_bn, { size: post ? (dense ? 92 : 104) : 64, color: JELA.amber, maxWidth: inner - (post ? 300 : 220), maxLines: 1 }),
    nickname ? banglaSvg(`— ${nickname}`, { size: post ? 36 : 24, color: "#ffffff", maxWidth: inner, maxLines: 1 }) : Promise.resolve(null),
    banglaSvg(`আপনার তালিকা কী? ${SITE.domain.replace(/^www\./, "")}/jela/${district}`, { size: post ? 34 : 22, color: JELA.night, maxWidth: inner - 40, maxLines: 1 }),
    banglaSvg("Place", { size: post ? 36 : 26, color: "#ffffff", maxWidth: 300, maxLines: 1, fontFile: "Fraunces-SemiBold", lineHeight: 1.2 }),
    banglaSvg("&", { size: post ? 36 : 26, color: JELA.amber, maxWidth: 100, maxLines: 1, fontFile: "Fraunces-SemiBoldItalic", lineHeight: 1.2 }),
    banglaSvg("Past", { size: post ? 36 : 26, color: "#ffffff", maxWidth: 300, maxLines: 1, fontFile: "Fraunces-SemiBold", lineHeight: 1.2 }),
    banglaSvg(SITE.tagline, { size: post ? 24 : 17, color: JELA.soft, maxWidth: 520, maxLines: 1, weight: "Regular" }),
    banglaSvg(footerNote, { size: post ? 22 : 16, color: JELA.soft, maxWidth: 420, maxLines: 1, weight: "Regular" }),
    rows.length > shown.length ? banglaSvg(`+ আরও ${bn(rows.length - shown.length)}টি বিষয়`, { size: 20, color: JELA.soft, maxWidth: 400, maxLines: 1, weight: "Regular" }) : Promise.resolve(null),
    banglaSvg(`${possessive(d.name_bn)} সেরা ৩টি জিনিস কী? আপনার তালিকা বানান।`, { size: post ? 44 : 30, color: "#ffffff", maxWidth: inner, maxLines: 2 }),
  ]);
  const pickSvg = (n: number, name: string, size: number, color: string) =>
    Promise.all([
      banglaSvg(bn(n), { size, color: JELA.amber, maxWidth: 80, maxLines: 1, lineHeight: 1.25 }),
      banglaSvg(name, { size, color, maxWidth: inner - 110, maxLines: 1, lineHeight: 1.25 }),
    ]);
  const rowSvgs = await Promise.all(
    shown.map(async (k) => {
      const picks = items![k]!;
      if (single) return { label: null, first: null, others: await Promise.all(picks.map((p, i) => pickSvg(i + 1, p.name, big, "#ffffff"))) };
      const [label, first, others] = await Promise.all([
        banglaSvg(categoryOf(k)!.label, { size: fs.label, color: JELA.soft, maxWidth: inner, maxLines: 1, weight: "Regular" }),
        pickSvg(1, picks[0].name, fs.first, "#ffffff"),
        rest ? Promise.all(picks.slice(1).map((p, i) => pickSvg(i + 2, p.name, fs.rest, JELA.soft))) : Promise.resolve([]),
      ]);
      return { label, first, others };
    }),
  );
  const mark = { svg: markSvg({ pin: JELA.amber, amp: JELA.night }), width: post ? 36 : 26, height: post ? 45 : 32 };

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: JELA.night, color: "#ffffff" }}>
        {shape && (
          // eslint-disable-next-line @next/next/no-img-element -- drawn into the generated image
          <img
            src={svgDataUrl(shape)}
            alt=""
            width={shapeSize}
            height={shapeSize}
            style={post ? { position: "absolute", right: -90, top: dense ? -70 : -40, opacity: 0.95 } : { position: "absolute", right: -10, top: 50, opacity: 0.95 }}
          />
        )}
        <div style={{ position: "relative", display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: post ? `${dense ? pad - 16 : pad + 10}px ${pad}px ${pad - 24}px` : `${pad - 16}px ${pad}px ${pad - 26}px` }}>
          <div style={{ display: "flex", flexDirection: "column", gap: post ? 4 : 0 }}>
            {img(eyebrow)}
            {single ? (
              // "বাগেরহাটের / সেরা ৩টি বুলি"
              <div style={{ display: "flex", flexDirection: "column" }}>
                {img(name)}
                {img(mine)}
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "flex-end", gap: post ? 24 : 16 }}>
                {img(mine)}
                {img(name)}
              </div>
            )}
          </div>
          {single ? (
            <div style={{ display: "flex", flexDirection: "column", gap: post ? 28 : 8, marginTop: post ? 70 : 14, width: inner }}>
              {rowSvgs[0].others.map(([n, t], j) => (
                <div key={j} style={{ display: "flex", alignItems: "center", gap: post ? 20 : 12, background: JELA.panel, borderRadius: post ? 24 : 14, padding: post ? "22px 32px" : "4px 18px" }}>
                  {img(n)}
                  {img(t)}
                </div>
              ))}
            </div>
          ) : shown.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: post ? (dense ? 8 : 20) : 8, marginTop: post ? (dense ? 20 : 40) : 14, width: inner }}>
              {rowSvgs.map((r, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", gap: post ? (dense ? 0 : 4) : 0, background: JELA.panel, borderRadius: post ? 24 : 14, padding: post ? (dense ? "8px 26px" : "20px 28px") : "6px 16px" }}>
                  {r.label && img(r.label)}
                  {r.first && (
                    <div style={{ display: "flex", alignItems: "center", gap: post ? 14 : 8 }}>
                      {img(r.first[0])}
                      {img(r.first[1])}
                    </div>
                  )}
                  {r.others.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", columnGap: post ? 28 : 18 }}>
                      {r.others.map(([n, t], j) => (
                        <div key={j} style={{ display: "flex", alignItems: "center", gap: post ? 10 : 6 }}>
                          {img(n)}
                          {img(t)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ display: "flex", marginTop: post ? 80 : 40, width: inner }}>{img(empty)}</div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: post ? 20 : 10, marginTop: "auto" }}>
            {/* The maker's name gets its own line: beside the CTA it was cut off at the right edge. */}
            {by && <div style={{ display: "flex" }}>{img(by)}</div>}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20, width: size.width - 2 * pad }}>
              <div style={{ display: "flex", padding: post ? "16px 24px" : "8px 16px", borderRadius: post ? 18 : 12, background: JELA.amber }}>{img(cta)}</div>
              {more ? img(more) : null}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", width: size.width - 2 * pad }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div style={{ display: "flex", marginRight: 6 }}>{img(mark)}</div>
                  {img(place)}
                  {img(amp)}
                  {img(past)}
                </div>
                {img(tagline)}
              </div>
              {img(note)}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      headers: { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" },
    },
  );
}

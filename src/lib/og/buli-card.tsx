/**
 * The বুলি share card (design A, "bold poster"): amber ground, "বাগেরহাটের সেরা ৩ বুলি" in
 * Baloo Da 2, the #1 word large in a night box with its meaning, an example and how many people of
 * the district chose it beside a small map of Bangladesh with the district lit, #2 and #3 in
 * white cards, then the invitation. Three sizes: a Facebook
 * post (1080×1350), a story (1080×1920) and a link preview (1200×630). Server-side only.
 */
import { ImageResponse } from "next/og";
import { getDistrict } from "../bd-areas";
import { BULI_GEO } from "../jela/buli-map";
import { bn, possessive } from "../jela/shared";
import { SITE } from "../places";
import { banglaSvg, svgDataUrl, type ShapedText } from "./bangla-text";

const C = { amber: "#FFC65C", night: "#15112A", plum: "#6b5b95", soft: "#C9C3E0", grey: "#5f6369", brown: "#3b2a00", white: "#ffffff" };

const img = (t: ShapedText | null) =>
  t && (
    // eslint-disable-next-line @next/next/no-img-element -- drawn into the generated image
    <img src={svgDataUrl(t.svg)} width={t.width} height={t.height} alt="" />
  );

/** Bangladesh's districts, the chosen one lit in amber: an SVG for the night box (same shapes as /buli). */
export function miniMapSvg(slug: string): string {
  const { w, h, districts } = BULI_GEO;
  const lit = districts.find((d) => d.slug === slug);
  const rest = districts.filter((d) => d !== lit).map((d) => d.d).join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${w + 8} ${h + 8}" width="${w + 8}" height="${h + 8}">` +
    `<path d="${rest}" fill="#3A3160" stroke="${C.night}" stroke-width="0.8" stroke-linejoin="round"/>` +
    (lit ? `<path d="${lit.d}" fill="${C.amber}" stroke="${C.amber}" stroke-width="2.5" stroke-linejoin="round"/>` : "") +
    `</svg>`
  );
}

export type BuliWord = { word: string; meaning: string | null; example: string | null };

export type BuliCardInput = {
  district: string;
  nickname: string | null;
  /** The visitor's 1–3 words, in order. */
  words: BuliWord[];
  /** How many of the district's counted lists chose word #1, of how many. Null: not shown. */
  votes: { n: number; total: number } | null;
  format: "post" | "story" | "link";
};

export async function buliCard({ district, nickname, words, votes, format }: BuliCardInput): Promise<Response> {
  const d = getDistrict(district)!;
  const story = format === "story";
  const link = format === "link";
  const size = link ? { width: 1200, height: 630 } : { width: 1080, height: story ? 1920 : 1350 };
  // Feed and story follow the 540-px design at 2×; the link card is its own, side by side.
  const k = link ? 1 : 2;
  const pad = link ? { t: 34, x: 52, b: 28 } : story ? { t: 112, x: 64, b: 96 } : { t: 52, x: 64, b: 44 };
  const inner = size.width - 2 * pad.x;
  const heroW = link ? 640 : inner;
  const sideW = link ? inner - heroW - 24 : (inner - 24) / 2;
  const [first, ...rest] = words;
  const fs = {
    brand: 15 * k,
    pill: 15 * k,
    title: link ? 50 : (story ? 52 : 38) * k,
    badge: 14 * k,
    hero: link ? 76 : (story ? 84 : 64) * k,
    heroMeaning: link ? 30 : 26 * k,
    heroExample: link ? 22 : 17 * k,
    meter: link ? 16 : 13 * k,
    word: link ? 44 : 34 * k,
    meaning: link ? 20 : 16 * k,
    example: link ? 16 : 13 * k,
    cta: link ? 24 : 19 * k,
    foot: link ? 14 : 12 * k,
  };
  const of = possessive(d.name_bn);
  // The map in the night box, on the right; the text keeps the rest of the width.
  const mapW = link ? 128 : (story ? 150 : 118) * k;
  const mapH = Math.round(mapW * ((BULI_GEO.h + 8) / (BULI_GEO.w + 8)));
  const textW = heroW - (link ? 52 : (story ? 48 : 44) * k) - mapW - 16 * k;
  const domain = SITE.domain.replace(/^www\./, "");

  const [place, amp, past, pill, t1, t2, badgeNum, badgeText, heroWord0, heroMeaning, heroExample, meterText, cta, tagline, note] = await Promise.all([
    banglaSvg("Place", { size: fs.brand, color: C.night, maxWidth: 200, maxLines: 1, fontFile: "Fraunces-SemiBold", lineHeight: 1.2 }),
    banglaSvg("&", { size: fs.brand, color: C.plum, maxWidth: 60, maxLines: 1, fontFile: "Fraunces-SemiBoldItalic", lineHeight: 1.2 }),
    banglaSvg("Past", { size: fs.brand, color: C.night, maxWidth: 200, maxLines: 1, fontFile: "Fraunces-SemiBold", lineHeight: 1.2 }),
    banglaSvg("আমার জেলার বুলি", { size: fs.pill, color: C.night, maxWidth: 400, maxLines: 1, lineHeight: 1.3 }),
    banglaSvg(of, { size: fs.title, color: C.night, maxWidth: inner, maxLines: 1, fontFile: "BalooDa2-ExtraBold", lineHeight: 1.15 }),
    banglaSvg(`সেরা ${bn(words.length)} বুলি`, { size: fs.title, color: C.plum, maxWidth: inner, maxLines: 1, fontFile: "BalooDa2-ExtraBold", lineHeight: 1.15 }),
    banglaSvg("১", { size: fs.badge * 1.3, color: C.night, maxWidth: 60, maxLines: 1, fontFile: "BalooDa2-ExtraBold", lineHeight: 1.1 }),
    banglaSvg(nickname ? `${possessive(nickname)} এক নম্বর` : "আমার এক নম্বর", { size: fs.badge, color: C.soft, maxWidth: textW - 50 * k, maxLines: 1, weight: "Regular" }),
    banglaSvg(first.word, { size: fs.hero, color: C.white, maxWidth: textW, maxLines: 1, fontFile: "BalooDa2-ExtraBold", lineHeight: 1.1 }),
    first.meaning ? banglaSvg(`মানে: ${first.meaning}`, { size: fs.heroMeaning, color: C.amber, maxWidth: textW, maxLines: 1, fontFile: "HindSiliguri-Bold" }) : Promise.resolve(null),
    first.example ? banglaSvg(`“${first.example}”`, { size: fs.heroExample, color: C.white, maxWidth: textW, maxLines: 1, weight: "Regular" }) : Promise.resolve(null),
    votes ? banglaSvg(`${bn(votes.n)} জন ${d.name_bn}বাসীর পছন্দ`, { size: fs.meter, color: C.soft, maxWidth: 360 * k, maxLines: 1, weight: "Regular" }) : Promise.resolve(null),
    banglaSvg(`আপনার জেলার বুলি কী? ${domain}`, { size: fs.cta, color: C.night, maxWidth: inner, maxLines: 1, fontFile: "HindSiliguri-Bold" }),
    banglaSvg(SITE.tagline, { size: fs.foot, color: C.brown, maxWidth: inner / 2, maxLines: 1, weight: "Regular" }),
    banglaSvg("পাঠকের পছন্দ · AI-প্রস্তাব থেকে বাছাই", { size: fs.foot, color: C.brown, maxWidth: inner / 2, maxLines: 1, weight: "Regular" }),
  ]);
  // A long #1 word is one unbreakable line: shrink it to fit beside the map rather than run into it.
  const heroWord =
    heroWord0 && heroWord0.width > textW
      ? await banglaSvg(first.word, { size: Math.floor((fs.hero * textW) / heroWord0.width), color: C.white, maxWidth: textW, maxLines: 1, fontFile: "BalooDa2-ExtraBold", lineHeight: 1.1 })
      : heroWord0;
  const cards = await Promise.all(
    rest.map(async (w, i) =>
      Promise.all([
        banglaSvg(bn(i + 2), { size: fs.badge, color: C.plum, maxWidth: 60, maxLines: 1, fontFile: "HindSiliguri-Bold" }),
        banglaSvg(w.word, { size: fs.word, color: C.night, maxWidth: sideW - 32 * k, maxLines: 1, fontFile: "BalooDa2-ExtraBold", lineHeight: 1.1 }),
        w.meaning ? banglaSvg(`মানে: ${w.meaning}`, { size: fs.meaning, color: C.night, maxWidth: sideW - 32 * k, maxLines: 1 }) : Promise.resolve(null),
        w.example ? banglaSvg(`“${w.example}”`, { size: fs.example, color: C.grey, maxWidth: sideW - 32 * k, maxLines: 1, weight: "Regular" }) : Promise.resolve(null),
      ]),
    ),
  );
  const share = votes && votes.total > 0 ? Math.max(0.06, Math.min(1, votes.n / votes.total)) : 0;

  const hero = (
    <div style={{ display: "flex", alignItems: "center", gap: 16 * k, width: heroW, background: C.night, borderRadius: link ? 24 : (story ? 22 : 22) * k, padding: link ? "18px 26px" : story ? `${26 * k}px ${24 * k}px` : `${14 * k}px ${22 * k}px` }}>
    <div style={{ display: "flex", flexDirection: "column", gap: 4 * k, width: textW }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 * k }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 34 * k, height: 34 * k, borderRadius: 999, background: C.amber }}>{img(badgeNum)}</div>
        {img(badgeText)}
      </div>
      {img(heroWord)}
      {img(heroMeaning)}
      {img(heroExample)}
      {votes && (
        <div style={{ display: "flex", alignItems: "center", gap: 10 * k, marginTop: 4 * k }}>
          <div style={{ display: "flex", flex: 1, height: 10 * k, borderRadius: 5 * k, background: "rgba(255,255,255,0.15)" }}>
            <div style={{ display: "flex", width: `${Math.round(share * 100)}%`, height: 10 * k, borderRadius: 5 * k, background: C.amber }} />
          </div>
          {img(meterText)}
        </div>
      )}
    </div>
    {/* eslint-disable-next-line @next/next/no-img-element -- drawn into the generated image */}
    <img src={svgDataUrl(miniMapSvg(district))} width={mapW} height={mapH} alt="" />
    </div>
  );
  const others = cards.length > 0 && (
    <div style={{ display: "flex", flexDirection: link ? "column" : "row", gap: link ? 16 : 12 * k, width: link ? sideW : inner }}>
      {cards.map(([n, w, m, ex], i) => (
        <div key={i} style={{ display: "flex", flexDirection: "column", gap: 2 * k, width: sideW, background: C.white, borderRadius: 16 * k, padding: `${14 * k}px ${16 * k}px` }}>
          {img(n)}
          {img(w)}
          {img(m)}
          {img(ex)}
        </div>
      ))}
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", gap: link ? 14 : (story ? 22 : 12) * k, background: C.amber, padding: `${pad.t}px ${pad.x}px ${pad.b}px` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: inner }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 * k }}>
            {img(place)}
            {img(amp)}
            {img(past)}
          </div>
          <div style={{ display: "flex", padding: `${4 * k}px ${12 * k}px`, borderRadius: 999, border: `${2 * k}px solid ${C.night}` }}>{img(pill)}</div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", columnGap: 12 * k, width: inner }}>
          {img(t1)}
          {img(t2)}
        </div>
        {link ? (
          <div style={{ display: "flex", gap: 24, width: inner }}>
            {hero}
            {others}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: (story ? 22 : 12) * k, width: inner }}>
            {hero}
            {others}
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 * k, marginTop: "auto", width: inner }}>
          {img(cta)}
          <div style={{ display: "flex", justifyContent: "space-between", width: inner }}>
            {img(tagline)}
            {img(note)}
          </div>
        </div>
      </div>
    ),
    { ...size, headers: { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}

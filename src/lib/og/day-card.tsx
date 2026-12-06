/**
 * The "On this day" card as an image: the date, the day's events (year and headline) and the
 * address of its page. Two sizes: a Facebook post (1080×1350, 4:5, the tallest a feed shows whole),
 * with the first event's photo on top when it has one, and a link preview (1200×630, the day page's
 * og:image). Bangla text is shaped with HarfBuzz (bangla-text.ts). Server-side only.
 */
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { dayLabel, dayPath } from "../events/days";
import { markSvg } from "../logo";
import { SITE } from "../places";
import { THEME } from "../theme";
import { banglaSvg, svgDataUrl, type ShapedText } from "./bangla-text";
import { photoData } from "./card";

export type DayCardEvent = { title: string; year: number | null; summary?: string | null; photo?: string; credit?: string };

const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });
const bnYear = (y: number) => (y < 0 ? `খ্রি.পূ. ${bn(-y)}` : bn(y));

const img = (t: ShapedText) => (
  // eslint-disable-next-line @next/next/no-img-element -- drawn into the generated image
  <img src={svgDataUrl(t.svg)} width={t.width} height={t.height} alt="" />
);

export async function dayCard({ md, events, format }: { md: string; events: DayCardEvent[]; format: "post" | "link" }): Promise<Response> {
  const post = format === "post";
  const size = post ? { width: 1080, height: 1350 } : { width: 1200, height: 630 };
  const sorted = [...events].sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
  const pictured = post ? sorted.find((e) => e.photo) : undefined;
  const photo = await photoData(pictured?.photo);
  // The photo's author and licence (Wikimedia Commons licences ask for it), on the photo.
  const credit = photo && pictured?.credit ? await banglaSvg(pictured.credit, { size: 20, color: "#ffffff", maxWidth: size.width - 60, maxLines: 1, weight: "Regular", lineHeight: 1.2 }) : null;
  const photoH = 470;
  // The post with a photo has room for 3 events, without one for 5; the link card for 3, centred in
  // the middle 600 px (Facebook's phone app crops link cards to a near-square).
  const shown = sorted.slice(0, post ? (photo ? 3 : 5) : 3);
  const extra = sorted.length - shown.length;
  const inner = post ? size.width - 160 : 640;
  const muted = "#5b5f66";
  const yearW = post ? 150 : 110;
  // On the post, a day with few events gets a line of each one's story under its headline.
  const withSummary = post && shown.length <= (photo ? 2 : 3);
  const textW = inner - yearW - (post ? 24 : 14);
  const [eyebrow, title, empty, more, wordmark, domain, ...rows] = await Promise.all([
    banglaSvg("আজকের দিনে বাংলাদেশের ইতিহাসে", { size: post ? 40 : 28, color: THEME.accent, maxWidth: inner, maxLines: 1 }),
    banglaSvg(dayLabel(md), { size: post ? 112 : 76, color: THEME.ink, maxWidth: inner, maxLines: 1 }),
    banglaSvg("এই দিনের ইতিহাস দেখুন মানচিত্রে", { size: post ? 44 : 30, color: muted, maxWidth: inner, maxLines: 2, weight: "Regular" }),
    banglaSvg(`আরও ${bn(extra)}টি ঘটনা →`, { size: post ? 36 : 24, color: THEME.accent, maxWidth: inner, maxLines: 1 }),
    banglaSvg(SITE.name, { size: post ? 42 : 30, color: THEME.ink, maxWidth: 500, maxLines: 1, fontFile: "Fraunces-SemiBold" }),
    banglaSvg(`${SITE.domain}${dayPath(md)}`, { size: post ? 30 : 22, color: muted, maxWidth: post ? 640 : 560, maxLines: 1, weight: "Regular" }),
    ...shown.flatMap((e) => [
      banglaSvg(e.year != null ? bnYear(e.year) : "—", { size: post ? 52 : 30, color: THEME.accent, maxWidth: yearW, maxLines: 1 }),
      banglaSvg(e.title, { size: post ? 46 : 28, color: THEME.ink, maxWidth: textW, maxLines: post ? 2 : 1, weight: withSummary ? "SemiBold" : "Regular", lineHeight: 1.3 }),
    ]),
  ]);
  const summaries = await Promise.all(
    shown.map((e) => (withSummary && e.summary ? banglaSvg(e.summary, { size: 32, color: muted, maxWidth: textW, maxLines: shown.length === 1 ? (photo ? 4 : 6) : photo ? 2 : 3, weight: "Regular", lineHeight: 1.4 }) : Promise.resolve(null))),
  );
  const mark = { svg: markSvg({ pin: THEME.accent, amp: "#ffffff" }), width: post ? 46 : 34, height: post ? 58 : 42 };

  const png = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f8f4f0", position: "relative" }}>
        {photo ? (
          <div style={{ display: "flex", position: "relative", width: size.width, height: photoH }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- drawn into the generated image */}
            <img src={photo} alt="" width={size.width} height={photoH} style={{ width: size.width, height: photoH, objectFit: "cover" }} />
            {credit && <div style={{ position: "absolute", right: 0, bottom: 0, display: "flex", padding: "4px 12px", background: "rgba(0,0,0,0.55)" }}>{img(credit)}</div>}
          </div>
        ) : (
          <div style={{ display: "flex", width: "100%", height: 14, background: THEME.accent }} />
        )}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flexGrow: 1,
            padding: post ? (photo ? "44px 80px 56px" : "110px 80px 70px") : "34px 72px 28px",
            justifyContent: post ? "flex-start" : "space-between",
            alignItems: post ? "stretch" : "center",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: post ? 6 : 2, alignItems: post ? "flex-start" : "center" }}>
            {img(eyebrow)}
            {img(title)}
          </div>
          {shown.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: post ? (photo ? 30 : 48) : 10, alignItems: post ? "flex-start" : "center", marginTop: post ? (photo ? 36 : 80) : 0 }}>
              {shown.map((_, i) => (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: post ? 24 : 14 }}>
                  <div style={post ? { display: "flex", width: yearW, flexShrink: 0 } : { display: "flex", flexShrink: 0 }}>{img(rows[i * 2])}</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {img(rows[i * 2 + 1])}
                    {summaries[i] && img(summaries[i])}
                  </div>
                </div>
              ))}
              {extra > 0 && <div style={{ display: "flex", marginTop: post ? 4 : 0 }}>{img(more)}</div>}
            </div>
          ) : (
            <div style={{ display: "flex", marginTop: post ? 80 : 0 }}>{img(empty)}</div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: post ? 16 : 12, marginTop: post ? "auto" : 0 }}>
            {img(mark)}
            {img(wordmark)}
            <div style={{ display: "flex", marginLeft: post ? 20 : 10 }}>{img(domain)}</div>
          </div>
        </div>
      </div>
    ),
    size,
  );
  // With a photo the PNG is 1–2 MB; as JPEG ~200 KB (and Facebook recompresses to JPEG anyway).
  const body = photo ? await sharp(Buffer.from(await png.arrayBuffer())).jpeg({ quality: 86, mozjpeg: true }).toBuffer() : await png.arrayBuffer();
  return new Response(new Uint8Array(body), {
    headers: { "Content-Type": photo ? "image/jpeg" : "image/png", "Cache-Control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" },
  });
}

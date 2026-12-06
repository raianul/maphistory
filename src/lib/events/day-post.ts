// Client-safe: the daily Facebook post for "On this day": its caption and the addresses it uses.

import { dayLabel, dayPath, eventPath } from "./days";

/** What the caption needs of one event (a PublicEventCard has all of it). */
export type PostEvent = { slug: string; title: string; year: number | null; summary: string | null; place_name: string | null };

const bnNum = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });
const bnYear = (y: number) => (y < 0 ? `খ্রিস্টপূর্ব ${bnNum(-y)}` : bnNum(y));

/** A summary cut at a word to about `max` characters, ending "…" if cut. */
export function shorten(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[,;:।\s]+$/, "")}…`;
}

/** The image to post: /og/day/12-14?format=post (1080×1350), or the link preview (1200×630). */
export const dayCardPath = (md: string, format: "post" | "link" = "post") => (format === "post" ? `/og/day/${md}?format=post` : `/og/day/${md}`);

/**
 * The post's text: the date, each event (oldest first) with a line of its story, and the link to
 * the day's page. One event: its own page is linked too, since that is where its story is.
 */
export function dayCaption(md: string, events: PostEvent[], siteUrl: string): string {
  const label = dayLabel(md);
  const sorted = [...events].sort((a, b) => (a.year ?? 0) - (b.year ?? 0)).slice(0, 5);
  const url = (p: string) => `${siteUrl.replace(/\/+$/, "")}${p}`;
  if (!sorted.length) return `আজ ${label}। এই দিনে বাংলাদেশের ইতিহাসে কী ঘটেছিল, দেখুন মানচিত্রে:\n${url(dayPath(md))}`;
  const lines = sorted.map((e) => {
    const head = `${e.year != null ? `${bnYear(e.year)}: ` : ""}${e.title}`;
    const where = e.place_name ? ` (${e.place_name})` : "";
    return `📍 ${head}${where}${e.summary ? `\n${shorten(e.summary, sorted.length > 2 ? 140 : 260)}` : ""}`;
  });
  const more = events.length > sorted.length ? `\n\nআরও ${bnNum(events.length - sorted.length)}টি ঘটনা পাতায়।` : "";
  const links = sorted.length === 1 ? `পুরো গল্প: ${url(eventPath(sorted[0].slug))}\nএই দিনের সব ঘটনা: ${url(dayPath(md))}` : `পুরো গল্প, মানচিত্রে: ${url(dayPath(md))}`;
  return `আজ ${label}। এই দিনে বাংলাদেশের ইতিহাসে:\n\n${lines.join("\n\n")}${more}\n\n${links}\n\n#আজকের_দিনে #বাংলাদেশের_ইতিহাস #PlaceAndPast`;
}

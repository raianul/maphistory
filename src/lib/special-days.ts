import { todayInDhaka } from "./events/schema";

/*
 * The home page's hero: the default (বুলি or the map home page), or a special day's hero on that
 * date in Bangladesh. The admin sets the days in Admin → হোম পেজ (stored with the home settings);
 * until the admin saves any, the built-in days below are used. Pure and client-safe.
 */

export type SpecialDayLink = { href: string; label: string; note?: string };

export type SpecialDay = {
  id: string;
  /** Off: kept, never shown. */
  on: boolean;
  month: number;
  day: number;
  /** Only in this year (e.g. an Eid); null = every year. */
  year: number | null;
  /** Small line above the title, e.g. "১৪ ডিসেম্বর · শহীদ বুদ্ধিজীবী দিবস". */
  eyebrow: string;
  title: string;
  /** One or two sentences. */
  line: string;
  /** Places, stories, maps to open: in order. */
  links: SpecialDayLink[];
  /** A YouTube video id to feature, if any. */
  youtubeId?: string;
  videoTitle?: string;
};

export const DAY_LIMITS = { days: 40, links: 6, title: 120, line: 400, label: 80 } as const;

export const DEFAULT_SPECIAL_DAYS: SpecialDay[] = [
  {
    id: "martyred-intellectuals-day",
    on: true,
    month: 12,
    day: 14,
    year: null,
    eyebrow: "১৪ ডিসেম্বর · শহীদ বুদ্ধিজীবী দিবস",
    title: "শ্রদ্ধা জানাই জাতির শ্রেষ্ঠ সন্তানদের",
    line: "বিজয়ের মাত্র দুই দিন আগে, ১৯৭১-এর ডিসেম্বরে দেশের শিক্ষক, চিকিৎসক, সাংবাদিক, সাহিত্যিকদের তুলে নিয়ে হত্যা করা হয়েছিল। যেখানে তাঁদের পাওয়া গিয়েছিল, সেই জায়গাগুলো দেখুন মানচিত্রে।",
    links: [
      { href: "/place/rayer-bazar-killing-ground-memorial", label: "রায়েরবাজার বধ্যভূমি স্মৃতিসৌধ", note: "মোহাম্মদপুর, ঢাকা" },
      { href: "/place/jalladkhana-killing-field", label: "জল্লাদখানা বধ্যভূমি", note: "মিরপুর, ঢাকা" },
      { href: "/1971?m=12", label: "১৯৭১-এর ডিসেম্বর, মানচিত্রে", note: "মুক্তিযুদ্ধের মানচিত্র" },
    ],
    youtubeId: "OXH1w6OwWEc",
    videoTitle: "রায়েরবাজার বধ্যভূমি: ইটের দেয়াল কেন, কেন ভাঙা?",
  },
];

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const daysIn = (m: number) => [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
/** A link on this site ("/…") or an https page; nothing else. */
const safeHref = (v: unknown) => {
  const s = str(v, 300);
  return (s.startsWith("/") && !s.startsWith("//")) || s.startsWith("https://") ? s : "";
};
const YT = /^[A-Za-z0-9_-]{11}$/;

/** Takes a YouTube id or link and gives the id ("" if none). */
export function youtubeIdOf(v: string): string {
  const s = v.trim();
  if (YT.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : "";
}

/** One stored day, or null when it can't be shown (no valid date or title). */
function normalizeDay(raw: unknown, i: number): SpecialDay | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const month = int(r.month, 1, 12);
  const day = month ? int(r.day, 1, daysIn(month)) : null;
  const title = str(r.title, DAY_LIMITS.title);
  if (!month || !day || !title) return null;
  const links = (Array.isArray(r.links) ? r.links : [])
    .map((l) => {
      const o = (l && typeof l === "object" ? l : {}) as Record<string, unknown>;
      const href = safeHref(o.href);
      const label = str(o.label, DAY_LIMITS.label);
      const note = str(o.note, DAY_LIMITS.label);
      return href && label ? { href, label, ...(note ? { note } : {}) } : null;
    })
    .filter((l): l is SpecialDayLink => !!l)
    .slice(0, DAY_LIMITS.links);
  const youtubeId = youtubeIdOf(str(r.youtubeId, 200));
  const id = str(r.id, 60).replace(/[^a-z0-9-]/gi, "") || `day-${month}-${day}-${i}`;
  return {
    id,
    on: r.on !== false,
    month,
    day,
    year: int(r.year, 2000, 2100),
    eyebrow: str(r.eyebrow, DAY_LIMITS.label),
    title,
    line: str(r.line, DAY_LIMITS.line),
    links,
    ...(youtubeId ? { youtubeId, videoTitle: str(r.videoTitle, DAY_LIMITS.title) } : {}),
  };
}

/** Any stored value as a list of days; not a list (never saved) = the built-in days. Ids made unique. */
export function normalizeDays(raw: unknown): SpecialDay[] {
  if (!Array.isArray(raw)) return DEFAULT_SPECIAL_DAYS;
  const seen = new Set<string>();
  return raw
    .slice(0, DAY_LIMITS.days)
    .map(normalizeDay)
    .filter((d): d is SpecialDay => !!d)
    .map((d) => {
      let id = d.id;
      for (let n = 2; seen.has(id); n++) id = `${d.id}-${n}`;
      seen.add(id);
      return { ...d, id };
    });
}

/** The day whose hero shows on this date: a this-year-only day first, then an every-year one. */
export function specialDayFor(d: { year?: number; month: number; day: number }, days: SpecialDay[] = DEFAULT_SPECIAL_DAYS): SpecialDay | null {
  const on = days.filter((s) => s.on && s.month === d.month && s.day === d.day);
  return on.find((s) => s.year !== null && s.year === d.year) ?? on.find((s) => s.year === null) ?? null;
}

/** Today's special day in Bangladesh, if any. */
export const specialDayToday = (days: SpecialDay[] = DEFAULT_SPECIAL_DAYS, now = new Date()) => specialDayFor(todayInDhaka(now), days);

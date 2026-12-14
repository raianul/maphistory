import { todayInDhaka } from "./events/schema";

/*
 * National days that get a banner at the top of the home page (both layouts), on that day in
 * Bangladesh only. To add a day: add an entry here. Nothing else to change.
 */

export type SpecialDayLink = { href: string; label: string; note?: string };

export type SpecialDay = {
  id: string;
  month: number;
  day: number;
  /** Small line above the title, e.g. "১৪ ডিসেম্বর". */
  eyebrow: string;
  title: string;
  /** One or two sentences, plain and respectful. */
  line: string;
  /** The places to visit on the map (each a place page or a map link). */
  links: SpecialDayLink[];
  /** A Place & Past YouTube video id to feature, if there is one. */
  youtubeId?: string;
  videoTitle?: string;
};

export const SPECIAL_DAYS: SpecialDay[] = [
  {
    id: "martyred-intellectuals-day",
    month: 12,
    day: 14,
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

/** Today's special day in Bangladesh, if any. */
export function specialDayFor(d: { month: number; day: number }, days: SpecialDay[] = SPECIAL_DAYS): SpecialDay | null {
  return days.find((s) => s.month === d.month && s.day === d.day) ?? null;
}

export const specialDayToday = (now = new Date()) => specialDayFor(todayInDhaka(now));

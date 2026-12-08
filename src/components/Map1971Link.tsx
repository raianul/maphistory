import Link from "next/link";
import { MAP1971_PATH } from "@/lib/map1971";
import { MONTHS_BN } from "@/lib/events/days";

/*
 * Ways into the 1971 map (/1971) from the rest of the site. Each caller shows them only with the
 * map1971 switch on (Admin → Settings), so they appear when the map opens.
 */

/** The home pages (both layouts): a maroon banner near the top. */
export function Map1971Banner({ className = "" }: { className?: string }) {
  return (
    <Link
      href={MAP1971_PATH}
      className={`flex items-center gap-4 rounded-[20px] bg-[#8f2638] px-5 py-4 text-white transition-colors hover:bg-[#7a1f30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFC65C] md:gap-5 md:px-7 md:py-5 ${className}`}
    >
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-white/15 font-[family-name:var(--font-serif-bn)] text-xl font-bold md:size-14 md:text-2xl">
        ৭১
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-[#ffd3da]">মুক্তিযুদ্ধ ১৯৭১ · নতুন</span>
        <span className="block font-[family-name:var(--font-serif-bn)] text-xl leading-snug font-bold md:text-2xl">মুক্তিযুদ্ধের মানচিত্র</span>
        <span className="block text-[15px] leading-snug text-[#ffe8ec]">২৫ মার্চ থেকে ১৬ ডিসেম্বর: কোথায় কী ঘটেছিল</span>
      </span>
      <span className="hidden shrink-0 rounded-full bg-white px-5 py-2.5 font-semibold text-[#8f2638] sm:block">মানচিত্র দেখুন →</span>
      <span aria-hidden className="shrink-0 text-2xl sm:hidden">
        →
      </span>
    </Link>
  );
}

/** A day with 1971 events (আজকের দিনে): that month on the 1971 map. */
export function Map1971DayLink({ month, className = "" }: { month: number; className?: string }) {
  const m = month >= 3 && month <= 12 ? month : null;
  return (
    <Link
      href={m ? `${MAP1971_PATH}?m=${m}` : MAP1971_PATH}
      className={`flex items-center gap-3 rounded-2xl border border-[#8f2638]/25 bg-[#fbf1f3] px-4 py-3 transition-colors hover:bg-[#f6e3e7] ${className}`}
    >
      <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-[#8f2638]" />
      <span className="min-w-0 flex-1">
        <span className="block text-meta font-semibold text-[#8f2638]">মুক্তিযুদ্ধের মানচিত্রে দেখুন</span>
        <span className="block text-micro text-ink-2">{m ? `১৯৭১-এর ${MONTHS_BN[m - 1]} মাসে কোথায় কী ঘটেছিল` : "১৯৭১-এ কোথায় কী ঘটেছিল"}</span>
      </span>
      <span aria-hidden className="text-[#8f2638]">
        →
      </span>
    </Link>
  );
}

/** Whether a day's events include 1971 (the war year). */
export const has1971 = (events: { year: number | null }[]) => events.some((e) => e.year === 1971);

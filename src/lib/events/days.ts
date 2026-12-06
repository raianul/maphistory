// Client-safe: days of the year as page addresses (/on-this-day/12-14) and Bangla labels.

export const MONTHS_BN = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

const bnNum = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });

/** A real day of the year as MM-DD (29 February included), or null. */
export function parseDay(md: string): { month: number; day: number } | null {
  const m = /^(\d{2})-(\d{2})$/.exec(md);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(2000, month, 0)).getUTCDate()) return null;
  return { month, day };
}

/** "12-14" → "১৪ ডিসেম্বর". */
export function dayLabel(md: string): string {
  const d = parseDay(md);
  return d ? `${bnNum(d.day)} ${MONTHS_BN[d.month - 1]}` : md;
}

export const dayPath = (md: string) => `/on-this-day/${md}`;
export const eventPath = (slug: string) => `/event/${slug}`;

/** The day before and after (MM-DD), for moving through the year. */
export function nearDays(md: string): { prev: string; next: string } {
  const d = parseDay(md)!;
  const t = Date.UTC(2000, d.month - 1, d.day);
  const fmt = (ms: number) => {
    const x = new Date(ms);
    return `${String(x.getUTCMonth() + 1).padStart(2, "0")}-${String(x.getUTCDate()).padStart(2, "0")}`;
  };
  return { prev: fmt(t - 86_400_000), next: fmt(t + 86_400_000) };
}

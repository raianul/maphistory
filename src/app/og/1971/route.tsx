import { placeCard } from "@/lib/og/card";

/** The /1971 map's share card (মুক্তিযুদ্ধের মানচিত্র). */
export async function GET() {
  return placeCard({ name: "মুক্তিযুদ্ধের মানচিত্র ১৯৭১", line: "যুদ্ধ · গণহত্যা · বীরশ্রেষ্ঠ · মুক্ত দিবস: মার্চ থেকে ডিসেম্বর" });
}

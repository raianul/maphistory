import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Map1971 } from "@/components/map1971/Map1971";
import { featureOn } from "@/lib/features";
import { serifBn } from "@/lib/fonts";
import { MAP1971_PATH, parseFilter, parseMonth } from "@/lib/map1971";
import { map1971Items, map1971Preview } from "@/lib/map1971-data";

// ?f= and ?m= pick the chip and month on the first paint; the data itself is cached.
export const dynamic = "force-dynamic";

const title = "মুক্তিযুদ্ধের মানচিত্র ১৯৭১: যুদ্ধ, গণহত্যা, বীরশ্রেষ্ঠ ও মুক্ত দিবস";
const description =
  "১৯৭১ সালের মুক্তিযুদ্ধ মানচিত্রে: কোথায় যুদ্ধ হয়েছিল, কোথায় গণহত্যা, বীরশ্রেষ্ঠরা কোথায় শহীদ হন, কোন জেলা কবে শত্রুমুক্ত হয়। মার্চ থেকে ডিসেম্বর, মাস ধরে দেখুন, সূত্রসহ।";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: MAP1971_PATH },
  openGraph: { type: "website", locale: "bn_BD", url: MAP1971_PATH, title: "মুক্তিযুদ্ধের মানচিত্র ১৯৭১", description, images: [{ url: "/og/1971", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title: "মুক্তিযুদ্ধের মানচিত্র ১৯৭১", description, images: ["/og/1971"] },
};

/** মুক্তিযুদ্ধের মানচিত্র: 1971's battles, massacres, Bir Sreshtho and liberation days on one map. */
export default async function Map1971Page({ searchParams }: PageProps<"/1971">) {
  const preview = map1971Preview();
  if (!preview && !(await featureOn("map1971"))) redirect("/");
  const sp = await searchParams;
  const items = await map1971Items();
  return (
    <div className={`${serifBn.variable} map-1971`}>
      <Map1971 items={items} initialFilter={parseFilter(sp.f)} initialMonth={parseMonth(sp.m)}>
        <p className="text-meta font-semibold text-[#8f2638]">মুক্তিযুদ্ধ ১৯৭১</p>
        <h1 className="mt-0.5 font-[family-name:var(--font-serif-bn)] text-[1.6rem] leading-snug font-extrabold md:[font-family:inherit] md:text-display md:font-bold md:tracking-tight">মুক্তিযুদ্ধের মানচিত্র</h1>
        <p className="mt-1 text-meta text-muted md:text-body md:text-ink-2">২৫ মার্চ থেকে ১৬ ডিসেম্বর: কোথায় কী ঘটেছিল। চিহ্নে চাপ দিন, গল্প পড়ুন।</p>
      </Map1971>
    </div>
  );
}

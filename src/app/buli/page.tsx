import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DistrictMap } from "@/components/jela/DistrictMap";
import { DistrictPicker } from "@/components/jela/DistrictPicker";
import { DIVISIONS, districtsOf } from "@/lib/bd-areas";
import { featureOn } from "@/lib/features";
import { listCounts, openDistricts } from "@/lib/jela/db";
import { BULI_PATH, districtOpen } from "@/lib/jela/shared";

// The card counts change as people save: refreshed every few minutes.
export const revalidate = 300;

const title = "আপনার জেলার বুলি কী? সেরা ৩ বুলির কার্ড বানান";
const description = "বাংলাদেশের মানচিত্রে আপনার জেলা বেছে নিন, জেলার সেরা ৩টি আঞ্চলিক বুলি বাছুন, কার্ড বানিয়ে শেয়ার করুন। লগইন লাগবে না।";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: BULI_PATH },
  openGraph: { type: "website", locale: "bn_BD", url: BULI_PATH, title, description, images: [{ url: "/og/jela/district/dhaka", width: 1200, height: 630 }] },
};

/** "আমার জেলার বুলি": the district map. Tap a district (or search, or "আমার কাছাকাছি"), make its card. */
export default async function BuliPage() {
  if (!(await featureOn("jela"))) redirect("/");
  const [counts, open] = await Promise.all([listCounts().catch(() => new Map<string, number>()), openDistricts()]);
  const isOpen = (slug: string) => districtOpen(open, slug);
  // Open districts first (in each division, and divisions with an open one first).
  const groups = DIVISIONS.map((dv) => ({
    slug: dv.slug,
    name: dv.name_bn,
    districts: districtsOf(dv.slug)
      .map((d) => ({ slug: d.slug, bn: d.name_bn, en: d.name_en, lists: counts.get(d.slug) ?? 0, open: isOpen(d.slug) }))
      .sort((a, b) => Number(b.open) - Number(a.open)),
  })).sort((a, b) => Number(b.districts.some((d) => d.open)) - Number(a.districts.some((d) => d.open)));
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 md:py-12">
      <p className="text-meta font-semibold text-accent">আমার জেলার বুলি</p>
      <h1 className="mt-1 text-display font-bold tracking-tight text-balance">আপনার জেলার বুলি কী?</h1>
      <p className="mt-1 text-meta text-muted">মানচিত্রে আপনার জেলায় ট্যাপ করুন, সেরা ৩টি বুলি বাছুন, কার্ড বানিয়ে শেয়ার করুন। লগইন লাগবে না।</p>
      <DistrictPicker groups={groups} map={<DistrictMap counts={counts} open={isOpen} />} />
    </div>
  );
}

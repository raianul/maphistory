import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DistrictPicker } from "@/components/jela/DistrictPicker";
import { DIVISIONS, districtsOf } from "@/lib/bd-areas";
import { featureOn } from "@/lib/features";
import { listCounts } from "@/lib/jela/db";

// The list counts change as people save: refreshed every few minutes.
export const revalidate = 300;

const title = "আমার জেলার সেরা ৩: আপনার জেলার সেরা জিনিস কী?";
const description = "আপনার জেলার সেরা জায়গা, খাবার, উৎসব, হস্তশিল্প, ইতিহাসের মানুষ আর আঞ্চলিক বুলি বেছে নিন, কার্ড বানিয়ে শেয়ার করুন। লগইন লাগবে না।";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/jela" },
  openGraph: { type: "website", locale: "bn_BD", url: "/jela", title, description, images: [{ url: "/og/jela/district/cumilla", width: 1200, height: 630 }] },
};

/** "আমার জেলা": pick a district, then make its top-3 list. */
export default async function JelaPage() {
  if (!(await featureOn("jela"))) redirect("/");
  const counts = await listCounts().catch(() => new Map<string, number>());
  const groups = DIVISIONS.map((dv) => ({
    slug: dv.slug,
    name: dv.name_bn,
    districts: districtsOf(dv.slug).map((d) => ({ slug: d.slug, bn: d.name_bn, en: d.name_en, lists: counts.get(d.slug) ?? 0 })),
  }));
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 md:py-12">
      <p className="text-meta font-semibold text-accent">আমার জেলার সেরা ৩</p>
      <h1 className="mt-1 text-display font-bold tracking-tight text-balance">আপনার জেলা কোনটি?</h1>
      <p className="mt-1 text-meta text-muted">যে জেলার সেরা ৩ বানাবেন, সেটি বেছে নিন। লগইন লাগবে না।</p>
      <DistrictPicker groups={groups} />
    </div>
  );
}

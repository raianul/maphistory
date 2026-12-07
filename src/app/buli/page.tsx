import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DistrictPicker } from "@/components/jela/DistrictPicker";
import { DIVISIONS, getDistrict } from "@/lib/bd-areas";
import { featureOn } from "@/lib/features";
import { serifBn } from "@/lib/fonts";
import { buliData } from "@/lib/jela/buli-data";
import { BULI_GEO } from "@/lib/jela/buli-map";
import { BULI_PATH } from "@/lib/jela/shared";

// Rendered per request (?d= picks a district); the data is three small queries.
export const dynamic = "force-dynamic";

const title = "আপনার জেলার বুলি কী? সেরা ৩ বুলির কার্ড বানান";
const description = "বাংলাদেশের মানচিত্রে আপনার জেলা বেছে নিন, জেলার সেরা ৩টি আঞ্চলিক বুলি বাছুন, কার্ড বানিয়ে শেয়ার করুন। লগইন লাগবে না।";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: BULI_PATH },
  openGraph: { type: "website", locale: "bn_BD", url: BULI_PATH, title, description, images: [{ url: "/og/jela/district/dhaka", width: 1200, height: 630 }] },
};

/** "আমার জেলার বুলি": the district map. Tap a district (or search, or "আমার কাছাকাছি"), make its card. */
export default async function BuliPage({ searchParams }: PageProps<"/buli">) {
  if (!(await featureOn("jela"))) redirect("/");
  const asked = (await searchParams).d;
  const data = await buliData();
  return (
    <div className={`${serifBn.variable} mx-auto w-full max-w-xl px-4 py-6 md:py-10`}>
      <p className="text-meta font-semibold text-[#6b5b95]">আমার জেলার বুলি</p>
      <h1 className="mt-1 font-[family-name:var(--font-serif-bn)] text-[1.75rem] leading-snug font-extrabold md:text-4xl">আপনার জেলা কোনটি?</h1>
      <DistrictPicker
        geo={BULI_GEO}
        districts={data.districts}
        divisions={DIVISIONS.map((d) => ({ slug: d.slug, name: d.name_bn }))}
        initial={typeof asked === "string" && getDistrict(asked) ? asked : null}
      />
    </div>
  );
}

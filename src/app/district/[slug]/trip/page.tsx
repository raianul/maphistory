import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { AreaPage } from "@/lib/area-page";
import { DISTRICTS, getDistrict, tripPath } from "@/lib/bd-areas";
import { SITE } from "@/lib/places";
import { savedTripData } from "@/lib/trip-ai";

/*
 * A district's visit plan: /district/<slug>/trip. The map with the plan open, the plan already in
 * the HTML when the district has been judged (only what is saved: a page render never asks the AI).
 * Kept for an hour.
 */
export const dynamicParams = false;
export const revalidate = 3600;

export function generateStaticParams() {
  return DISTRICTS.map((d) => ({ slug: d.slug }));
}

const load = cache(async (slug: string) => savedTripData(slug).catch(() => null));

export async function generateMetadata({ params }: PageProps<"/district/[slug]/trip">): Promise<Metadata> {
  const { slug } = await params;
  const d = getDistrict(slug);
  if (!d) return {};
  const data = await load(slug);
  const must = (data?.places ?? []).filter((p) => p.tier === "must").sort((a, b) => a.rank - b.rank).map((p) => p.label);
  const title = `${d.name_bn} ঘুরে দেখা: কোথায় যাবেন, কোন পথে | ${SITE.name}`;
  const description = must.length
    ? `${d.name_bn} জেলায় অবশ্যই দেখুন: ${must.slice(0, 5).join(", ")}। হাতে যতটুকু সময়, সেই অনুযায়ী পথ আর কাছের জায়গা, মানচিত্রে।`
    : `${d.name_bn} জেলার ঐতিহাসিক জায়গা আর দর্শনীয় স্থান, হাতে যতটুকু সময় সেই অনুযায়ী পথে, মানচিত্রে।`;
  const url = tripPath(slug);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    // Not judged yet: nothing to show search engines until it is.
    robots: data ? undefined : { index: false, follow: true },
    openGraph: { type: "website", locale: "bn_BD", siteName: SITE.name, url, title, description, images: [{ url: "/og/home", width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: ["/og/home"] },
  };
}

export default async function DistrictTripPage({ params }: PageProps<"/district/[slug]/trip">) {
  const { slug } = await params;
  if (!getDistrict(slug)) notFound();
  return <AreaPage level="district" slug={slug} trip={{ data: await load(slug) }} />;
}

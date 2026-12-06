/**
 * A division's or district's own page (/division/<slug>, /district/<slug>): the map with that area
 * chosen and its panel open, its saved story already in the HTML (for search engines and link
 * previews) once it has been written. Server-side only.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PlaceMap } from "@/components/PlaceMap";
import { areaPath, areaStoryTarget, areaTitle, districtsOf, getDistrict, getDivision, type AreaLevel } from "./bd-areas";
import { findStory, listMapPins } from "./db";
import type { TripData } from "./trip-plan";
import { getPlaces, SITE } from "./places";
import { seoOverride } from "./seo-overrides";

const load = cache(async (level: AreaLevel, slug: string) => {
  const area = level === "division" ? getDivision(slug) : getDistrict(slug);
  const target = areaStoryTarget(level, slug);
  if (!area || !target) return null;
  const saved = await findStory(target).catch((e) => {
    console.error(e);
    return undefined;
  });
  return { area, target, story: saved && saved.status !== "hidden" ? saved : undefined };
});

export async function areaMetadata(level: AreaLevel, slug: string): Promise<Metadata> {
  const found = await load(level, slug);
  if (!found) return {};
  const { area, story } = found;
  const name = areaTitle(level, area);
  // "ঢাকা বিভাগের …", "গাজীপুর জেলার …"
  const of = level === "division" ? `${name}ের` : `${name}র`;
  const override = await seoOverride(areaPath(level, slug));
  const title = override ? `${override.title} | ${SITE.name}` : `${of} ইতিহাস ও ঐতিহাসিক স্থান | ${SITE.name}`;
  const inside =
    level === "division"
      ? `${districtsOf(slug).map((d) => d.name_bn).join(", ")} জেলা`
      : `${getDivision((area as { division?: string }).division)?.name_bn ?? ""} বিভাগের এই জেলার ঐতিহাসিক জায়গা`;
  const description = override?.description ?? (story?.story.summary_bn?.slice(0, 160) || `${of} ইতিহাস, মানচিত্রে: ${inside}।`);
  const url = areaPath(level, slug);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url, languages: { bn: url, "x-default": url } },
    openGraph: { type: "website", locale: "bn_BD", siteName: SITE.name, url, title, description, images: [{ url: "/og/home", width: 1200, height: 630, alt: name }] },
    twitter: { card: "summary_large_image", title, description, images: ["/og/home"] },
  };
}

/** A district's places on the map, in the page's HTML (its panel lists them as links). */
const districtPins = cache(async (slug: string) => listMapPins({ district: slug }, 2000).catch(() => []));

/**
 * @param trip the district's visit plan open (/district/<slug>/trip), with its saved judgement
 *   when there is one (null: none yet, the browser asks for it).
 */
export async function AreaPage({ level, slug, trip }: { level: AreaLevel; slug: string; trip?: { data: TripData | null } }) {
  const found = await load(level, slug);
  if (!found) notFound();
  const { area, story } = found;
  const pins = level === "district" ? await districtPins(slug) : undefined;
  return (
    <>
      <h1 className="sr-only">{trip ? `${area.name_bn} ঘুরে দেখা` : areaTitle(level, area)}</h1>
      <PlaceMap
        curated={getPlaces().map((p) => p.slug)}
        initialArea={{
          level,
          slug,
          ...(pins ? { pins } : {}),
          ...(story ? { story: { id: story.id, slug: story.slug, story: story.story, image: story.image, model: story.model, status: story.status, verifiedAt: story.verifiedAt } } : {}),
        }}
        {...(trip ? { initialTrip: { district: slug, ...(trip.data ? { places: trip.data.places } : {}) } } : {})}
      />
    </>
  );
}

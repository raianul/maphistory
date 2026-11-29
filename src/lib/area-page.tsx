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
import { findStory } from "./db";
import { getPlaces, SITE } from "./places";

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
  const title = `${of} ইতিহাস ও ঐতিহাসিক স্থান | ${SITE.name}`;
  const inside =
    level === "division"
      ? `${districtsOf(slug).map((d) => d.name_bn).join(", ")} জেলা`
      : `${getDivision((area as { division?: string }).division)?.name_bn ?? ""} বিভাগের এই জেলার ঐতিহাসিক জায়গা`;
  const description = story?.story.summary_bn?.slice(0, 160) || `${of} ইতিহাস, মানচিত্রে: ${inside}।`;
  const url = areaPath(level, slug);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url, languages: { bn: url, "x-default": url } },
    openGraph: { type: "website", locale: "bn_BD", siteName: SITE.name, url, title, description, images: [{ url: "/og/home", width: 1200, height: 630, alt: name }] },
    twitter: { card: "summary_large_image", title, description, images: ["/og/home"] },
  };
}

export async function AreaPage({ level, slug }: { level: AreaLevel; slug: string }) {
  const found = await load(level, slug);
  if (!found) notFound();
  const { area, story } = found;
  return (
    <>
      <h1 className="sr-only">{areaTitle(level, area)}</h1>
      <PlaceMap
        curated={getPlaces().map((p) => p.slug)}
        initialArea={{
          level,
          slug,
          ...(story ? { story: { id: story.id, slug: story.slug, story: story.story, image: story.image, model: story.model, status: story.status, verifiedAt: story.verifiedAt } } : {}),
        }}
      />
    </>
  );
}

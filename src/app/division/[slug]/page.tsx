import type { Metadata } from "next";
import { AreaPage, areaMetadata } from "@/lib/area-page";
import { DIVISIONS } from "@/lib/bd-areas";

// All 8 built ahead of time; the story inside is refreshed at most hourly.
export const dynamicParams = false;
export const revalidate = 3600;

export function generateStaticParams() {
  return DIVISIONS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: PageProps<"/division/[slug]">): Promise<Metadata> {
  return areaMetadata("division", (await params).slug);
}

export default async function DivisionPage({ params }: PageProps<"/division/[slug]">) {
  return <AreaPage level="division" slug={(await params).slug} />;
}

import type { Metadata } from "next";
import { AreaPage, areaMetadata } from "@/lib/area-page";
import { DISTRICTS } from "@/lib/bd-areas";

// All 64 built ahead of time; the story inside is refreshed at most hourly.
export const dynamicParams = false;
export const revalidate = 3600;

export function generateStaticParams() {
  return DISTRICTS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: PageProps<"/district/[slug]">): Promise<Metadata> {
  return areaMetadata("district", (await params).slug);
}

export default async function DistrictPage({ params }: PageProps<"/district/[slug]">) {
  return <AreaPage level="district" slug={(await params).slug} />;
}

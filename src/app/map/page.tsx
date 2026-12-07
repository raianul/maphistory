import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PlaceMap } from "@/components/PlaceMap";
import { featureOn } from "@/lib/features";
import { getPlaces, SITE } from "@/lib/places";

const title = `বাংলাদেশের ইতিহাসের মানচিত্র: ঐতিহাসিক জায়গা, ঘটনা ও গল্প | ${SITE.name}`;
const description =
  "বাংলাদেশের মানচিত্রে প্রতিটি জায়গার ইতিহাস: মসজিদ, মন্দির, প্রাসাদ, দুর্গ, স্মৃতিসৌধ, আজকের দিনে কী ঘটেছিল আর ধাপে ধাপে ইতিহাসের ঘটনা, ছবি ও ভিডিও-সহ।";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/map", languages: { bn: "/map", "x-default": "/map" } },
  // Replaces the layout's openGraph as a whole, so all of it is here.
  openGraph: {
    type: "website",
    locale: "bn_BD",
    siteName: SITE.name,
    url: "/map",
    title,
    description,
    images: [{ url: "/og/home", width: 1200, height: 630, alt: "বাংলাদেশের প্রতিটি জায়গার ইতিহাস, মানচিত্রে" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/og/home"] },
};

// A static page: the map loads its pins itself, square by square, from /api/pins/z/x/y.
// The admin can close it (Admin → Settings → The map page): it then goes to the home page.
export default async function MapPage() {
  if (!(await featureOn("map"))) redirect("/");
  return (
    <>
      <h1 className="sr-only">বাংলাদেশের ইতিহাসের মানচিত্র · {SITE.name}</h1>
      <PlaceMap curated={getPlaces().map((p) => p.slug)} />
    </>
  );
}

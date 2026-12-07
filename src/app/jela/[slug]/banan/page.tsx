import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ListBuilder } from "@/components/jela/ListBuilder";
import { getDistrict } from "@/lib/bd-areas";
import { featureOn } from "@/lib/features";
import { openCategories, openDistricts, suggestionsFor, visitorList } from "@/lib/jela/db";
import { pageVisitor } from "@/lib/jela/request";
import { CATEGORY_KEYS, districtOpen, filledCategories, isCategory, jelaPath, possessive } from "@/lib/jela/shared";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/jela/[slug]/banan">): Promise<Metadata> {
  const d = getDistrict((await params).slug);
  return d ? { title: { absolute: `আপনার ${possessive(d.name_bn)} সেরা ৩ বানান` }, robots: { index: false }, alternates: { canonical: `/jela/${d.slug}` } } : {};
}

/** The card builder for one category (?c=, else the first open one): picks, then a name. */
export default async function JelaBuilderPage({ params, searchParams }: PageProps<"/jela/[slug]/banan">) {
  if (!(await featureOn("jela"))) redirect("/");
  const d = getDistrict((await params).slug);
  if (!d) notFound();
  const visitor = await pageVisitor();
  const [suggestions, mine, open, districts] = await Promise.all([suggestionsFor(d.slug), visitor ? visitorList(d.slug, visitor) : Promise.resolve(null), openCategories(), openDistricts()]);
  // A closed district ("শীঘ্রই খুলছে"): only a visitor who already made a card there can edit it.
  if (!mine && !districtOpen(districts, d.slug)) redirect(jelaPath(d.slug));
  // A visitor can make a card for an open category, or edit one they already made.
  const had = mine ? filledCategories(mine.items) : [];
  const allowed = CATEGORY_KEYS.filter((k) => open.includes(k) || had.includes(k));
  const asked = (await searchParams).c;
  const category = isCategory(asked) && allowed.includes(asked) ? asked : open[0];
  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-6 pb-32 md:pt-10">
      <ListBuilder
        district={{ slug: d.slug, name: d.name_bn }}
        category={category}
        others={allowed.filter((k) => k !== category)}
        suggestions={suggestions.filter((x) => x.category === category)}
        initial={mine ? { items: mine.items, nickname: mine.nickname ?? "" } : null}
        turnstileKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null}
      />
    </div>
  );
}

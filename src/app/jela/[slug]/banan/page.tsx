import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ListBuilder } from "@/components/jela/ListBuilder";
import { getDistrict } from "@/lib/bd-areas";
import { featureOn } from "@/lib/features";
import { suggestionsFor, visitorList } from "@/lib/jela/db";
import { pageVisitor } from "@/lib/jela/request";
import { possessive } from "@/lib/jela/shared";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/jela/[slug]/banan">): Promise<Metadata> {
  const d = getDistrict((await params).slug);
  return d ? { title: { absolute: `আপনার ${possessive(d.name_bn)} সেরা ৩ বানান` }, robots: { index: false }, alternates: { canonical: `/jela/${d.slug}` } } : {};
}

/** The list builder: a category at a time, picks from suggestions or own words, then a name. */
export default async function JelaBuilderPage({ params }: PageProps<"/jela/[slug]/banan">) {
  if (!(await featureOn("jela"))) redirect("/");
  const d = getDistrict((await params).slug);
  if (!d) notFound();
  const visitor = await pageVisitor();
  const [suggestions, mine] = await Promise.all([suggestionsFor(d.slug), visitor ? visitorList(d.slug, visitor) : Promise.resolve(null)]);
  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-6 pb-32 md:pt-10">
      <ListBuilder
        district={{ slug: d.slug, name: d.name_bn }}
        suggestions={suggestions}
        initial={mine ? { items: mine.items, nickname: mine.nickname ?? "" } : null}
        turnstileKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null}
      />
    </div>
  );
}

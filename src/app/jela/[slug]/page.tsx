import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ListRow, listTitle } from "@/components/jela/ListBits";
import { areaPath, getDistrict } from "@/lib/bd-areas";
import { featureOn } from "@/lib/features";
import { districtLists, rankThreshold, visitorList } from "@/lib/jela/db";
import { pageVisitor } from "@/lib/jela/request";
import { bn, builderPath, jelaPath, listPath, possessive } from "@/lib/jela/shared";
import { SITE } from "@/lib/places";

// Reads the visitor's cookie (to show their own list), so it is rendered per request.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/jela/[slug]">): Promise<Metadata> {
  const d = getDistrict((await params).slug);
  if (!d) return {};
  const title = `${possessive(d.name_bn)} সেরা কী? আমার জেলার সেরা ৩ | ${SITE.name}`;
  const description = `${possessive(d.name_bn)} সেরা জায়গা, খাবার, উৎসব, হস্তশিল্প আর আঞ্চলিক বুলি: পাঠকদের তালিকা দেখুন, নিজের তালিকা বানিয়ে শেয়ার করুন।`;
  const url = jelaPath(d.slug);
  const image = { url: `/og/jela/district/${d.slug}`, width: 1200, height: 630, alt: title };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", locale: "bn_BD", siteName: SITE.name, url, title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

/** A district's "আমার জেলা" page: make your list, or see your own and other people's. */
export default async function JelaDistrictPage({ params }: PageProps<"/jela/[slug]">) {
  if (!(await featureOn("jela"))) redirect("/");
  const d = getDistrict((await params).slug);
  if (!d) notFound();
  const visitor = await pageVisitor();
  const [mine, { lists, count }, threshold] = await Promise.all([
    visitor ? visitorList(d.slug, visitor) : Promise.resolve(null),
    districtLists(d.slug),
    rankThreshold(),
  ]);
  const of = possessive(d.name_bn);
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 md:py-12">
      <Link href="/jela" className="text-meta text-muted hover:text-accent">
        ← সব জেলা
      </Link>
      <p className="mt-4 text-meta font-semibold text-accent">আমার জেলার সেরা ৩</p>
      <h1 className="mt-1 text-display font-bold tracking-tight text-balance">{of} সেরা কী?</h1>
      <p className="mt-1 text-ink-2">জায়গা, খাবার, উৎসব, হস্তশিল্প, ইতিহাসের মানুষ, আঞ্চলিক বুলি: প্রতিটিতে আপনার সেরা ৩টি বাছুন, কার্ড বানিয়ে শেয়ার করুন। এক মিনিট লাগে, লগইন লাগে না।</p>

      {mine ? (
        <div className="mt-5 flex flex-col gap-2 rounded-2xl border border-accent/30 bg-accent-soft p-4">
          <p className="font-semibold">আপনার তালিকা: {listTitle(mine, d.name_bn)}</p>
          <div className="grid grid-cols-2 gap-2">
            <Link href={listPath(d.slug, mine.id)} className="grid h-12 place-items-center rounded-full bg-accent font-semibold text-on-accent hover:bg-accent-hover">
              কার্ড ও শেয়ার
            </Link>
            <Link href={builderPath(d.slug)} className="grid h-12 place-items-center rounded-full bg-card font-semibold text-accent hover:bg-accent-soft-hover">
              তালিকা বদলান
            </Link>
          </div>
        </div>
      ) : (
        <Link href={builderPath(d.slug)} className="mt-5 grid h-14 place-items-center rounded-full bg-accent text-lead font-semibold text-on-accent transition-colors hover:bg-accent-hover">
          আপনার {of} সেরা ৩ বানান
        </Link>
      )}

      <section aria-labelledby="best" className="mt-8 rounded-2xl border border-line bg-card p-4">
        <h2 id="best" className="font-semibold">
          জেলার সেরা <span className="text-meta font-normal text-muted">· পাঠকদের ভোটে</span>
        </h2>
        {count < threshold ? (
          <p className="mt-1 text-meta text-ink-2">
            {bn(threshold)}টি তালিকা হলে এখানে পাঠকদের বাছাইয়ে {of} সেরাগুলো দেখা যাবে। এখন {bn(count)}টি।{" "}
            <span className="font-semibold text-accent">প্রথম {bn(threshold)} জনের একজন হোন।</span>
          </p>
        ) : (
          <p className="mt-1 text-meta text-ink-2">{bn(count)}টি তালিকা হয়েছে। পাঠকদের ভোটে জেলার সেরা শিগগিরই এখানে দেখা যাবে।</p>
        )}
      </section>

      {lists.length > 0 && (
        <section aria-labelledby="recent" className="mt-8">
          <h2 id="recent" className="mb-2 font-semibold">
            {of} নতুন তালিকা
          </h2>
          <ul className="grid gap-2">
            {lists.map((l) => (
              <ListRow key={l.id} list={l} districtBn={d.name_bn} />
            ))}
          </ul>
          <p className="mt-2 text-micro text-muted">পাঠকের পছন্দ, AI বা Place &amp; Past-এর মত নয়।</p>
        </section>
      )}

      <p className="mt-8 text-center">
        <Link href={areaPath("district", d.slug)} className="font-semibold text-accent hover:underline">
          {of} ইতিহাস মানচিত্রে দেখুন →
        </Link>
      </p>
    </div>
  );
}

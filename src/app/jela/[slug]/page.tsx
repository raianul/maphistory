import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ListRow } from "@/components/jela/ListBits";
import { RankingTabs } from "@/components/jela/RankingTabs";
import { TurnstileProvider } from "@/components/jela/Turnstile";
import { areaPath, getDistrict } from "@/lib/bd-areas";
import { featureOn } from "@/lib/features";
import { districtLists, openCategories, openDistricts, rankThreshold, visitorList } from "@/lib/jela/db";
import { districtRanking, likesOf, monthBest, weekTop } from "@/lib/jela/rank";
import { pageVisitor } from "@/lib/jela/request";
import { bn, BULI_PATH, builderPath, categoryOf, districtOpen, jelaPath, listPath, possessive, topTitle } from "@/lib/jela/shared";
import { FacebookIcon } from "@/components/SocialLinks";
import { FACEBOOK_URL } from "@/lib/links";
import { SITE } from "@/lib/places";

// Reads the visitor's cookie (to show their own list), so it is rendered per request.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/jela/[slug]">): Promise<Metadata> {
  const d = getDistrict((await params).slug);
  if (!d) return {};
  const title = `${possessive(d.name_bn)} সেরা কী? আমার জেলার সেরা ৩ | ${SITE.name}`;
  const description = `${possessive(d.name_bn)} সেরা জায়গা, আঞ্চলিক বুলি, খাবার আর উৎসব: পাঠকদের তালিকা দেখুন, নিজের তালিকা বানিয়ে শেয়ার করুন।`;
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
export default async function JelaDistrictPage({ params, searchParams }: PageProps<"/jela/[slug]">) {
  if (!(await featureOn("jela"))) redirect("/");
  const d = getDistrict((await params).slug);
  if (!d) notFound();
  const visitor = await pageVisitor();
  const tab = (await searchParams).tab === "new" ? "new" : "week";
  const [threshold, open, districts] = await Promise.all([rankThreshold(), openCategories(), openDistricts()]);
  const [mine, recent, week, ranking, best] = await Promise.all([
    visitor ? visitorList(d.slug, visitor) : Promise.resolve(null),
    districtLists(d.slug),
    weekTop(d.slug),
    districtRanking(d.slug, threshold),
    monthBest(d.slug),
  ]);
  // Closed ("শীঘ্রই খুলছে"): no builder, no ranking; a visitor who made a card before still sees theirs.
  const closed = !districtOpen(districts, d.slug) && !mine;
  const feed = tab === "week" && week.length ? week : recent.lists;
  const likes = await likesOf([...new Set([...feed.map((l) => l.id), ...(best ? [best.list.id] : [])])], visitor);
  const count = ranking.lists;
  // Only the released categories are shown (one category, one card).
  const shownRanking = Object.fromEntries(Object.entries(ranking.categories).filter(([k]) => open.includes(k as never)));
  const of = possessive(d.name_bn);
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 md:py-12">
      <Link href={BULI_PATH} className="text-meta text-muted hover:text-accent">
        ← সব জেলা
      </Link>
      <p className="mt-4 text-meta font-semibold text-accent">আমার জেলার সেরা ৩</p>
      <h1 className="mt-1 text-display font-bold tracking-tight text-balance">{of} সেরা কী?</h1>
      <p className="mt-1 text-ink-2">
        {closed
          ? `${of} মানুষকে কোন ৩টি শব্দে চেনা যায়? জেলাটি খুললে আপনার সেরা ৩ বুলি বেছে কার্ড বানাতে পারবেন।`
          : open.length === 1 && open[0] === "dialect"
          ? `${of} মানুষকে কোন ৩টি শব্দে চেনা যায়? আপনার সেরা ৩ বুলি বাছুন, কার্ড বানিয়ে শেয়ার করুন।`
          : `${open.map((k) => categoryOf(k)!.short).join(", ")}: প্রতিটির সেরা ৩ বাছুন, কার্ড বানিয়ে শেয়ার করুন।`}{" "}
        {!closed && "আধা মিনিট লাগে, লগইন লাগে না।"}
      </p>

      {closed && (
        <section className="mt-5 rounded-2xl border border-dashed border-line-strong bg-card p-5 text-center">
          <p className="text-lead font-bold">শীঘ্রই খুলছে</p>
          <p className="mt-1 text-meta text-ink-2">{of} বুলির কার্ড এখনো খোলেনি। খুললেই জানাবো: Place &amp; Past পেজ ফলো করুন।</p>
          <a href={FACEBOOK_URL} target="_blank" rel="noreferrer" className="mx-auto mt-3 flex h-12 max-w-xs items-center justify-center gap-2 rounded-full bg-[#1877F2] font-semibold text-white">
            <FacebookIcon /> পেজ ফলো করুন
          </a>
          <p className="mt-3">
            <Link href={BULI_PATH} className="text-meta font-semibold text-accent hover:underline">
              খোলা জেলাগুলো মানচিত্রে দেখুন →
            </Link>
          </p>
        </section>
      )}

      <div className={`mt-5 flex flex-col gap-2 ${closed ? "hidden" : ""}`}>
        {open.map((k) => {
          const made = mine?.items[k]?.length ? mine : null;
          return made ? (
            <div key={k} className="flex flex-col gap-2 rounded-2xl border border-accent/30 bg-accent-soft p-4">
              <p className="font-semibold">
                <span aria-hidden>{categoryOf(k)!.icon} </span>
                আপনার {topTitle(k, made.items[k]!.length)}: {made.items[k]!.map((p) => p.name).join(" · ")}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Link href={listPath(d.slug, made.id, k)} className="grid h-12 place-items-center rounded-full bg-accent font-semibold text-on-accent hover:bg-accent-hover">
                  কার্ড ও শেয়ার
                </Link>
                <Link href={builderPath(d.slug, k)} className="grid h-12 place-items-center rounded-full bg-card font-semibold text-accent hover:bg-accent-soft-hover">
                  বদলান
                </Link>
              </div>
            </div>
          ) : (
            <Link key={k} href={builderPath(d.slug, k)} className="grid h-14 place-items-center rounded-full bg-accent text-lead font-semibold text-on-accent transition-colors hover:bg-accent-hover">
              <span>
                <span aria-hidden>{categoryOf(k)!.icon} </span>
                আপনার {of} {topTitle(k, 3)} বানান
              </span>
            </Link>
          );
        })}
      </div>

      <section aria-labelledby="best" className={`mt-8 rounded-2xl border border-line bg-card p-4 ${closed ? "hidden" : ""}`}>
        <h2 id="best" className="font-semibold">
          জেলার সেরা <span className="text-meta font-normal text-muted">· পাঠকদের ভোটে</span>
        </h2>
        {ranking.ready ? (
          <>
            <p className="mt-0.5 text-micro text-muted">পাঠকদের ভোটে · {bn(count)} জনের তালিকা থেকে। AI বা Place &amp; Past-এর মত নয়।</p>
            <RankingTabs categories={shownRanking} />
          </>
        ) : (
          <p className="mt-1 text-meta text-ink-2">
            {bn(threshold)}টি তালিকা হলে এখানে পাঠকদের বাছাইয়ে {of} সেরাগুলো দেখা যাবে। এখন {bn(count)}টি।{" "}
            <span className="font-semibold text-accent">প্রথম {bn(threshold)} জনের একজন হোন।</span>
          </p>
        )}
      </section>

      <TurnstileProvider siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null} action="jela_like">
        {best && (
          <section aria-labelledby="month" className="mt-8">
            <h2 id="month" className="mb-2 font-semibold">
              এই মাসের সেরা তালিকা
            </h2>
            <ul>
              <ListRow list={best.list} districtBn={d.name_bn} like={likes.get(best.list.id)} mineList={mine?.id === best.list.id} badge="এই মাসের সেরা" />
            </ul>
          </section>
        )}

        {recent.lists.length > 0 && (
          <section aria-labelledby="recent" className="mt-8">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 id="recent" className="font-semibold">
                {of} তালিকা
              </h2>
              <nav aria-label="তালিকার ক্রম" className="flex gap-1 text-meta">
                {(["week", "new"] as const).map((t) => (
                  <Link
                    key={t}
                    href={t === "week" ? jelaPath(d.slug) : `${jelaPath(d.slug)}?tab=new`}
                    aria-current={tab === t ? "page" : undefined}
                    scroll={false}
                    className={`flex h-9 items-center rounded-full px-3 ${tab === t ? "bg-accent-soft font-semibold text-accent" : "text-ink-2 hover:bg-hover"}`}
                  >
                    {t === "week" ? "সেরা এই সপ্তাহে" : "নতুন"}
                  </Link>
                ))}
              </nav>
            </div>
            {tab === "week" && !week.length && <p className="mb-2 text-micro text-muted">এই সপ্তাহে এখনো কোনো ❤ নেই, তাই নতুনগুলো দেখানো হচ্ছে।</p>}
            <ul className="grid gap-2">
              {feed.map((l) => (
                <ListRow key={l.id} list={l} districtBn={d.name_bn} like={likes.get(l.id)} mineList={mine?.id === l.id} />
              ))}
            </ul>
            <p className="mt-2 text-micro text-muted">পাঠকের পছন্দ, AI বা Place &amp; Past-এর মত নয়। এক ফোন থেকে প্রতি তালিকায় একবার ❤।</p>
          </section>
        )}
      </TurnstileProvider>

      <p className="mt-8 text-center">
        <Link href={areaPath("district", d.slug)} className="font-semibold text-accent hover:underline">
          {of} ইতিহাস মানচিত্রে দেখুন →
        </Link>
      </p>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LikeButton } from "@/components/jela/LikeButton";
import { ListActions } from "@/components/jela/ListActions";
import { TurnstileProvider } from "@/components/jela/Turnstile";
import { firstPicks, ListBody, listTitle, TeamBadge } from "@/components/jela/ListBits";
import { FacebookIcon, YoutubeIcon } from "@/components/SocialLinks";
import { getDistrict } from "@/lib/bd-areas";
import { featureOn } from "@/lib/features";
import { getList } from "@/lib/jela/db";
import { likesOf, monthBest } from "@/lib/jela/rank";
import { pageVisitor } from "@/lib/jela/request";
import { builderPath, cardPath, isListId, jelaPath, listPath, possessive } from "@/lib/jela/shared";
import { FACEBOOK_URL, YOUTUBE_URL } from "@/lib/links";
import { SITE } from "@/lib/places";

// Its maker sees edit and delete (from their cookie): rendered per request.
export const dynamic = "force-dynamic";

async function load(slug: string, id: string) {
  const d = getDistrict(slug);
  if (!d || !isListId(id)) return null;
  const visitor = await pageVisitor();
  const found = await getList(id, visitor);
  if (!found || found.list.district !== slug) return null;
  // Not public: only its maker sees it.
  if (found.list.status !== "public" && !found.mine) return null;
  return { d, visitor, ...found };
}

export async function generateMetadata({ params }: PageProps<"/jela/[slug]/list/[id]">): Promise<Metadata> {
  const { slug, id } = await params;
  const found = await load(slug, id);
  if (!found) return { robots: { index: false } };
  const { d, list } = found;
  const title = `${listTitle(list, d.name_bn)}: আমার জেলার সেরা ৩ | ${SITE.name}`;
  const description = `${firstPicks(list.items)}। আপনার ${possessive(d.name_bn)} সেরা ৩ কী? তালিকা বানিয়ে শেয়ার করুন।`;
  const image = { url: cardPath(list.id, list.updated_at), width: 1200, height: 630, alt: title };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: listPath(slug, id) },
    robots: list.status === "public" ? undefined : { index: false },
    openGraph: { type: "article", locale: "bn_BD", siteName: SITE.name, url: listPath(slug, id), title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

/** A saved list: its card, its picks, sharing; edit and delete for its maker, report for others. */
export default async function JelaListPage({ params, searchParams }: PageProps<"/jela/[slug]/list/[id]">) {
  if (!(await featureOn("jela"))) redirect("/");
  const { slug, id } = await params;
  const found = await load(slug, id);
  if (!found) notFound();
  const { d, list, mine, visitor } = found;
  const isPublic = list.status === "public";
  const [likes, best] = isPublic ? await Promise.all([likesOf([list.id], visitor), monthBest(d.slug)]) : [null, null];
  const like = likes?.get(list.id);
  const fresh = mine && (await searchParams).new === "1";
  const of = possessive(d.name_bn);
  const date = new Date(list.created_at).toLocaleDateString("bn-BD", { day: "numeric", month: "long", timeZone: "Asia/Dhaka" });
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 md:py-10">
      <Link href={jelaPath(d.slug)} className="text-meta text-muted hover:text-accent">
        ← {d.name_bn} জেলা
      </Link>
      <header className="mt-3">
        <p className="flex flex-wrap items-center gap-2 text-meta text-muted">
          {list.team ? <TeamBadge /> : <span>পাঠকের তালিকা</span>} · {date}
          {best?.list.id === list.id && <span className="rounded-full bg-[#FFF3D6] px-2 py-0.5 text-micro font-semibold text-[#8a5a12]">এই মাসের সেরা</span>}
        </p>
        <h1 className="mt-1 text-display font-bold tracking-tight">{fresh ? "আপনার কার্ড তৈরি" : listTitle(list, d.name_bn)}</h1>
      </header>

      {mine && list.status !== "public" && (
        <p className="mt-3 rounded-2xl bg-warning-soft px-4 py-3 text-meta text-warning">
          {list.status === "hidden"
            ? "রিপোর্টের কারণে তালিকাটি এখন লুকানো, শুধু আপনি দেখছেন। কার্ডটি আপনি এখনো শেয়ার করতে পারেন।"
            : "আপনার লেখা কোনো শব্দ অটো-চেকে পাস করেনি, তাই তালিকাটি শুধু আপনি দেখছেন। কার্ডটি আপনি এখনো ডাউনলোড করে শেয়ার করতে পারেন, বা লেখা বদলে আবার চেষ্টা করুন।"}
        </p>
      )}

      {/* eslint-disable-next-line @next/next/no-img-element -- a generated card, shown as is */}
      <img
        src={cardPath(list.id, list.updated_at, "post")}
        alt={`${listTitle(list, d.name_bn)}: ${firstPicks(list.items)}`}
        width={1080}
        height={1350}
        className="mt-4 aspect-[4/5] w-full rounded-2xl bg-[#15112A] shadow-sm"
      />

      <TurnstileProvider siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null} action="jela_like">
        {like && (
          <div className="mt-3 flex items-center justify-center gap-2">
            <LikeButton id={list.id} likes={like.likes} mine={like.mine} own={mine} />
            <span className="text-micro text-muted">{mine ? "আপনার তালিকা · অন্যরা ❤ দিতে পারেন" : "এক ফোন থেকে একবার ❤"}</span>
          </div>
        )}
      </TurnstileProvider>

      <ListActions
        id={list.id}
        district={{ slug: d.slug, name: d.name_bn }}
        url={listPath(d.slug, list.id)}
        card={cardPath(list.id, list.updated_at, "post")}
        title={listTitle(list, d.name_bn)}
        mine={mine}
        isPublic={list.status === "public"}
      />

      {fresh && (
        <section className="mt-6 rounded-2xl border border-line bg-card p-4 text-center">
          <p className="font-semibold">{of} নতুন গল্প পেতে Place &amp; Past ফলো করুন</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href={FACEBOOK_URL} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#1877F2] font-semibold text-white">
              <FacebookIcon /> ফেসবুক
            </a>
            <a href={YOUTUBE_URL} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#c4302b] font-semibold text-white">
              <YoutubeIcon /> ইউটিউব
            </a>
          </div>
        </section>
      )}

      <section aria-label="তালিকা" className="mt-6">
        <ListBody items={list.items} />
        <p className="mt-2 text-micro text-muted">{list.team ? "Place & Past টিমের তালিকা" : "পাঠকের পছন্দ, AI বা Place & Past-এর মত নয়"} · প্রস্তাবগুলো AI দিয়ে তৈরি</p>
      </section>

      {!mine && (
        <Link href={builderPath(d.slug)} className="mt-6 grid h-14 place-items-center rounded-full bg-accent text-lead font-semibold text-on-accent transition-colors hover:bg-accent-hover">
          আপনার {of} সেরা ৩ বানান
        </Link>
      )}
      <p className="mt-6 text-center">
        <Link href={`/district/${d.slug}`} className="font-semibold text-accent hover:underline">
          {of} ইতিহাস মানচিত্রে দেখুন →
        </Link>
      </p>
    </div>
  );
}

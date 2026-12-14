import type { Metadata } from "next";
import Link from "next/link";
import { BuliHome } from "@/components/home/BuliHome";
import { HeroMap } from "@/components/home/HeroMap";
import { LogoMark, Wordmark } from "@/components/Logo";
import { FacebookIcon, YoutubeIcon } from "@/components/SocialLinks";
import { tripPath } from "@/lib/bd-areas";
import { dayLabel, dayPath } from "@/lib/events/days";
import type { PublicEventCard } from "@/lib/events/public";
import { featureOn } from "@/lib/features";
import { Map1971Banner } from "@/components/Map1971Link";
import { SpecialDayBanner } from "@/components/home/SpecialDayBanner";
import { specialDayToday } from "@/lib/special-days";
import { homeData, type HomeData } from "@/lib/home-data";
import { buliData } from "@/lib/jela/buli-data";
import { shownSections, type HomeSectionId } from "@/lib/home-page";
import { serifBn } from "@/lib/fonts";
import { FACEBOOK_URL, MAP_PATH, YOUTUBE_URL } from "@/lib/links";
import { SITE } from "@/lib/places";

const serif = serifBn;

const title = `বাংলাদেশের ইতিহাস, মানচিত্রে: প্রতিটি জায়গার অচেনা গল্প | ${SITE.name}`;
const description =
  "বাংলাদেশের প্রতিটি জায়গার ইতিহাস, মানচিত্রে: আজকের দিনে কী ঘটেছিল, ধাপে ধাপে সময়রেখা, জেলা ঘুরে দেখার পরিকল্পনা, আর মসজিদ, মন্দির, প্রাসাদ, দুর্গ, স্মৃতিসৌধের গল্প, ছবি ও ভিডিও-সহ।";

const mapMetadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/", languages: { bn: "/", "x-default": "/" } },
  // Replaces the layout's openGraph as a whole, so all of it is here.
  openGraph: {
    type: "website",
    locale: "bn_BD",
    siteName: SITE.name,
    url: "/",
    title,
    description,
    images: [{ url: "/og/home", width: 1200, height: 630, alt: "বাংলাদেশের প্রতিটি জায়গার ইতিহাস, মানচিত্রে" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/og/home"] },
};

const buliTitle = `আপনার জেলার বুলি কী? এক দেশ, ৬৪ জেলা, ৬৪ রকম বাংলা | ${SITE.name}`;
const buliDescription = "আপনার জেলার সেরা ৩টি আঞ্চলিক বুলি বেছে নিন, কার্ড বানিয়ে শেয়ার করুন। বাংলাদেশের ৬৪ জেলার বুলির মানচিত্র। লগইন লাগবে না।";
const buliMetadata: Metadata = {
  title: { absolute: buliTitle },
  description: buliDescription,
  alternates: { canonical: "/", languages: { bn: "/", "x-default": "/" } },
  openGraph: { type: "website", locale: "bn_BD", siteName: SITE.name, url: "/", title: buliTitle, description: buliDescription, images: [{ url: "/og/jela/district/dhaka", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title: buliTitle, description: buliDescription, images: ["/og/jela/district/dhaka"] },
};

/** The page the admin chose (Admin → হোম পেজ): the বুলি page, or the map home page. */
export async function generateMetadata(): Promise<Metadata> {
  const [data, jela] = await Promise.all([homeData(), featureOn("jela")]);
  return data.settings.mode !== "map" && jela ? buliMetadata : mapMetadata;
}

// Server-rendered from cached data (10 minutes; the admin's changes drop the cache at once).
export const revalidate = 600;

const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });
const h2 = "font-[family-name:var(--font-serif-bn)] text-[1.375rem] leading-snug font-bold md:text-2xl";
const more = "shrink-0 text-meta font-semibold text-accent hover:text-accent-hover";
const card = "rounded-2xl border border-line bg-card";
const eventUrl = (e: PublicEventCard) => `${MAP_PATH}?event=${encodeURIComponent(e.slug)}${e.md ? `&on=${e.md}` : ""}${e.step ? `&step=${e.step}` : ""}`;

export default async function Home() {
  const [data, birthday, trip, jela, map, map1971] = await Promise.all([homeData(), featureOn("birthday"), featureOn("trip"), featureOn("jela"), featureOn("map"), featureOn("map1971")]);
  const special = specialDayToday(data.settings.days);
  if (data.settings.mode !== "map" && jela) return <BuliHome data={data} buli={await buliData()} mapOn={map} map1971={map1971} special={special} />;
  const shown = shownSections(data.settings).filter((s) => s !== "trips" || trip);
  // With videos to show, the follow box joins their row as the last card.
  const withFollow = shown.includes("follow") && shown.includes("video") && data.videos.length > 0;
  const sections = withFollow ? shown.filter((s) => s !== "follow") : shown;
  return (
    <div className={`home-page ${serif.variable} bg-paper`}>
      <HomeHeader />
      {/* On a special day (Admin → হোম পেজ) its hero comes first; the usual hero follows. */}
      {special && <SpecialDayBanner day={special} hero />}
      <Hero data={data} jela={jela} sub={!!special} />
      {map1971 && (
        <div className="mx-auto max-w-6xl px-4 pt-6 md:px-8 md:pt-10">
          <Map1971Banner />
        </div>
      )}
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-8 md:grid md:grid-flow-dense md:grid-cols-2 md:items-start md:gap-x-6 md:gap-y-12 md:px-8 md:py-14 lg:grid-cols-3">
        {sections.map((id) => (
          <Section key={id} id={id} data={data} birthday={birthday} withFollow={withFollow} />
        ))}
      </div>
      <HomeFooter />
    </div>
  );
}

/** The night header: brand, the main ways in, About (✦ AI). */
function HomeHeader() {
  const link = "hidden h-10 items-center rounded-full px-3 text-body text-[#D9D4EA] transition-colors hover:bg-white/10 hover:text-white md:flex";
  return (
    <header className="bg-[#15112A] ps-[max(1rem,env(safe-area-inset-left))] pe-[max(1rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] md:px-8">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2">
        <Link href="/" aria-label={SITE.name} className="flex h-11 items-center gap-2 text-white">
          <LogoMark className="h-7 w-auto" />
          <Wordmark className="text-xl text-white" />
        </Link>
        <nav aria-label="প্রধান" className="ms-auto flex items-center gap-1">
          <Link href={MAP_PATH} className={link}>
            মানচিত্র
          </Link>
          <Link href={`${MAP_PATH}?day=today`} className={link}>
            আজকের দিনে
          </Link>
          <Link href={`${MAP_PATH}?view=collections`} className={link}>
            সংগ্রহ
          </Link>
          <Link href="/about" className="flex h-10 items-center gap-1.5 rounded-full px-3 text-meta font-semibold text-[#D9D4EA] hover:bg-white/10 hover:text-white">
            <span className="rounded-full border border-[#FFC65C]/50 px-1.5 text-micro text-[#FFC65C]">✦ AI</span>
            আমাদের কথা
          </Link>
        </nav>
      </div>
    </header>
  );
}

function Hero({ data, jela, sub = false }: { data: HomeData; jela: boolean; sub?: boolean }) {
  const Title = sub ? "h2" : "h1";
  return (
    <section className="relative overflow-hidden bg-[#15112A] text-white">
      <div aria-hidden className="pointer-events-none absolute -end-16 -top-10 size-64 rounded-full bg-[radial-gradient(circle,rgba(255,198,92,0.32)_0%,rgba(255,198,92,0)_70%)]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pt-7 pb-9 md:px-8 md:py-16 lg:grid-cols-2 lg:gap-14">
        <div className="flex flex-col gap-4 md:gap-5">
          <p className="text-meta font-semibold text-[#FFC65C]">বাংলাদেশের ইতিহাস, মানচিত্রে</p>
          <Title className="font-[family-name:var(--font-serif-bn)] text-[2.125rem] leading-[1.3] font-bold md:text-5xl md:leading-[1.25]">আপনার চেনা জায়গার অচেনা গল্প</Title>
          <p className="max-w-xl text-lead leading-relaxed text-[#D9D4EA] md:text-lg">
            মসজিদ, মন্দির, প্রাসাদ, দুর্গ, বধ্যভূমি আর নদী। কোথায়, কবে, কীভাবে: সব এক মানচিত্রে, সূত্রসহ।
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href={MAP_PATH}
              className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-[#FFC65C] px-7 text-lg font-bold text-[#15112A] transition-colors hover:bg-[#ffd27f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFC65C]"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
                <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />
              </svg>
              মানচিত্র খুলুন
            </Link>
            <Link href={`${MAP_PATH}?day=today`} className="hidden h-[52px] items-center justify-center rounded-full border border-[#4A4268] px-6 font-semibold text-white transition-colors hover:bg-white/10 sm:flex">
              আজকের দিনে কী ঘটেছিল?
            </Link>
          </div>
          {/* A plain form: the map opens with the search's results (works without JavaScript). */}
          <form action={MAP_PATH} method="get" role="search" className="flex h-12 max-w-xl items-center gap-2.5 rounded-full bg-[#2A2342] ps-4 pe-1.5 text-[#B9B2D3] focus-within:ring-2 focus-within:ring-[#FFC65C]">
            <svg viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <label htmlFor="home-q" className="sr-only">
              জায়গা, ঘটনা বা জেলা খুঁজুন
            </label>
            <input
              id="home-q"
              name="q"
              type="search"
              required
              minLength={2}
              placeholder="জায়গা, ঘটনা বা জেলা খুঁজুন"
              className="h-full min-w-0 flex-1 bg-transparent text-body text-white outline-none placeholder:text-[#B9B2D3]"
            />
            <button type="submit" className="h-9 shrink-0 rounded-full bg-white/10 px-4 text-meta font-semibold text-white hover:bg-white/20">
              খুঁজুন
            </button>
          </form>
          {jela && (
            <Link
              href="/buli"
              className="flex max-w-xl items-center gap-3 rounded-2xl border border-[#4A4268] bg-[#1F1A38] px-4 py-3 transition-colors hover:bg-[#2A2342] focus-visible:outline-2 focus-visible:outline-[#FFC65C]"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FFC65C] text-lg font-bold text-[#15112A]" aria-hidden>
                ৩
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-white">আপনার জেলার সেরা ৩ কী?</span>
                <span className="block text-meta text-[#D9D4EA]">জায়গা, খাবার, উৎসব বেছে কার্ড বানান, শেয়ার করুন</span>
              </span>
              <span className="text-[#FFC65C]" aria-hidden>
                →
              </span>
            </Link>
          )}
        </div>
        {/* Desktop only: the drawn map (phones go straight to the real one). */}
        {data.pins.length > 0 && (
          <div className="hidden h-[620px] items-center justify-center rounded-3xl border border-[#3A3258] bg-[#1B1633] p-5 lg:flex">
            <HeroMap pins={data.pins} />
          </div>
        )}
      </div>
    </section>
  );
}

function Section({ id, data, birthday, withFollow }: { id: HomeSectionId; data: HomeData; birthday: boolean; withFollow: boolean }) {
  switch (id) {
    case "today":
      return <Today data={data} birthday={birthday} />;
    case "collections":
      return <Collections data={data} />;
    case "trips":
      return <Trips data={data} />;
    case "events":
      return <Upcoming data={data} />;
    case "video":
      return <Videos data={data} withFollow={withFollow} />;
    case "follow":
      return <Follow />;
  }
}

function Head({ title, link, sub }: { title: string; link?: { href: string; text: string }; sub?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={h2}>{title}</h2>
        {link && (
          <Link href={link.href} className={more}>
            {link.text} →
          </Link>
        )}
      </div>
      {sub && <p className="text-body text-ink-2">{sub}</p>}
    </div>
  );
}

function EventRow({ e, line }: { e: PublicEventCard; line?: string }) {
  return (
    <Link href={eventUrl(e)} className="-m-1 flex items-start gap-3 rounded-xl p-1 transition-colors hover:bg-hover">
      <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-accent-soft font-bold text-accent">{e.year ? bn(e.year) : "—"}</span>
      <span className="flex min-w-0 flex-col gap-1">
        <strong className="line-clamp-2 text-body leading-snug">{e.title}</strong>
        <span className="truncate text-meta text-muted">{line ?? [e.place_name, e.step_count > 1 ? "ধাপে ধাপে মানচিত্রে" : null].filter(Boolean).join(" · ")}</span>
      </span>
    </Link>
  );
}

function Today({ data, birthday }: { data: HomeData; birthday: boolean }) {
  const day = data.today;
  const events = day?.events.slice(0, 3) ?? [];
  if (!events.length && !birthday) return null;
  return (
    <section className="flex flex-col gap-3">
      <Head title="আজকের দিনে" link={{ href: "/on-this-day", text: "সব দিন" }} />
      <div className={`${card} flex flex-col gap-3.5 p-4 md:p-5`}>
        {day && events.length > 0 && (
          <>
            <Link href={dayPath(day.shown)} className="self-start rounded-full bg-accent-soft px-2.5 py-1 text-meta font-semibold text-accent hover:bg-accent-soft-hover">
              {day.next ? `পরের ঘটনা · ${dayLabel(day.shown)}` : `আজ · ${dayLabel(day.shown)}`}
            </Link>
            {events.map((e, i) => (
              <div key={e.slug} className={i ? "border-t border-line pt-3.5" : undefined}>
                <EventRow e={e} />
              </div>
            ))}
          </>
        )}
        {birthday && (
          <Link href="/birthday" className="flex h-11 items-center justify-center rounded-full border border-line-strong font-semibold text-ink transition-colors hover:bg-hover">
            আপনার জন্মদিনে কী ঘটেছিল?
          </Link>
        )}
      </div>
    </section>
  );
}

function Collections({ data }: { data: HomeData }) {
  if (!data.collections.length) return null;
  return (
    <section className="flex flex-col gap-3 md:col-span-2 lg:col-span-3">
      <Head title="বাছাই করা সংগ্রহ" link={{ href: `${MAP_PATH}?view=collections`, text: "সব" }} sub="একটি বিষয়ের জায়গাগুলো এক সঙ্গে, ক্রম অনুযায়ী।" />
      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
        {data.collections.map((c) => (
          <li key={c.slug} className="w-[220px] shrink-0 snap-start md:w-auto">
            <Link href={`${MAP_PATH}?collection=${c.slug}`} className={`${card} flex h-full flex-col overflow-hidden transition-shadow hover:shadow-float`}>
              {c.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element -- a small outside picture (Commons / YouTube)
                <img src={c.thumb} alt="" loading="lazy" className="h-[120px] w-full bg-[#2A2342] object-cover" />
              ) : (
                <span className="h-[120px] bg-[#2A2342]" aria-hidden />
              )}
              <span className="flex flex-col gap-1 p-3">
                <strong className="line-clamp-2 text-body leading-snug">{c.title_bn}</strong>
                <span className="text-meta text-muted">{bn(c.count)}টি জায়গা</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Trips({ data }: { data: HomeData }) {
  const t = data.trip;
  if (!t || !data.districts.length) return null;
  const chip = "flex h-10 items-center rounded-full px-4 text-body font-semibold transition-colors";
  return (
    <section className="flex flex-col gap-3">
      <Head title="ঘুরে দেখুন" sub="একটি জেলা বেছে নিন: কী অবশ্যই দেখবেন, কী সময় থাকলে, আর মানচিত্রে পথ।" />
      <div className={`${card} flex flex-col gap-3 p-4 md:p-5`}>
        <div className="flex flex-wrap gap-2">
          {data.districts.map((d, i) => (
            <Link key={d.slug} href={tripPath(d.slug)} className={`${chip} ${i === 0 ? "bg-accent text-on-accent hover:bg-accent-hover" : "bg-accent-soft text-[#4b3f6d] hover:bg-accent-soft-hover"}`}>
              {d.name}
            </Link>
          ))}
          <Link href={`${MAP_PATH}?view=trips`} className={`${chip} border border-line-strong font-normal text-ink-2 hover:bg-hover`}>
            সব জেলা
          </Link>
        </div>
        <div className="flex flex-col gap-2">
          {t.must.length > 0 && (
            <p className="flex items-start gap-2.5 text-body">
              <span className="mt-0.5 shrink-0 rounded-md bg-success-soft px-2 py-0.5 text-micro font-bold text-success">অবশ্যই</span>
              {t.must.join(" · ")}
            </p>
          )}
          {t.later.length > 0 && (
            <p className="flex items-start gap-2.5 text-body">
              <span className="mt-0.5 shrink-0 rounded-md bg-warning-soft px-2 py-0.5 text-micro font-bold text-warning">সময় থাকলে</span>
              {t.later.join(" · ")}
            </p>
          )}
        </div>
        <Link href={tripPath(t.district)} className="font-semibold text-accent hover:text-accent-hover">
          {t.name} জেলার পুরো পরিকল্পনা দেখুন →
        </Link>
      </div>
    </section>
  );
}

function Upcoming({ data }: { data: HomeData }) {
  if (!data.upcoming.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <Head title="ইতিহাসের ঘটনা" link={{ href: `${MAP_PATH}?view=time`, text: "সময়রেখা" }} sub="প্রতিটি ঘটনা ধাপে ধাপে, মানচিত্রে।" />
      <ol className="ms-2 flex flex-col gap-4 border-s-2 border-line-strong ps-4">
        {data.upcoming.map((e) => (
          <li key={e.slug} className="relative">
            <span aria-hidden className="absolute -start-[23px] top-1.5 size-3 rounded-full bg-[var(--era-bangladesh)]" />
            <Link href={eventUrl(e)} className="flex flex-col gap-0.5 hover:text-accent">
              <span className="text-meta font-bold text-[var(--era-bangladesh)]">
                {e.day}
                {e.year ? ` ${bn(e.year)}` : ""}
              </span>
              <strong className="text-body leading-snug">{e.title}</strong>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Videos({ data, withFollow }: { data: HomeData; withFollow: boolean }) {
  if (!data.videos.length) return null;
  return (
    <section className="flex flex-col gap-3 md:col-span-2 lg:col-span-3">
      <Head title="নতুন ভিডিও" link={{ href: YOUTUBE_URL, text: "সব ভিডিও" }} />
      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 lg:grid-cols-4">
        {data.videos.map((v) => (
          <li key={v.url} className="w-[260px] shrink-0 snap-start md:w-auto">
            <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-[#15112A] text-white">
              <a href={v.url} target="_blank" rel="noreferrer" className="group relative block aspect-video overflow-hidden bg-[#2A2342]" aria-label={`${v.title}: YouTube-এ দেখুন`}>
                {v.thumb && (
                  // eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail
                  <img
                    src={v.thumb}
                    alt=""
                    loading="lazy"
                    // YouTube's 4:3 thumbnails carry black bars above and below a 16:9 picture: let them fall outside the frame.
                    className={`opacity-90 transition-opacity group-hover:opacity-100 ${/\/(hq|sd)default\./.test(v.thumb) ? "absolute inset-x-0 top-1/2 w-full -translate-y-1/2" : "size-full object-cover"}`}
                  />
                )}
                <span className="absolute inset-0 grid place-items-center">
                  <span className="grid size-12 place-items-center rounded-full bg-white/90 text-[#15112A] shadow-lg">
                    <svg viewBox="0 0 24 24" className="ms-0.5 size-6" fill="currentColor" aria-hidden>
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </span>
                </span>
              </a>
              <div className="flex flex-col gap-1 p-3">
                <a href={v.url} target="_blank" rel="noreferrer" className="line-clamp-2 text-body font-bold leading-snug hover:text-[#FFC65C]">
                  {v.title}
                </a>
                {v.place && (
                  <Link href={`${MAP_PATH}?place=${v.place.slug}`} className="text-meta text-[#B9B2D3] hover:text-[#FFC65C]">
                    {v.place.name} · মানচিত্রে দেখুন →
                  </Link>
                )}
              </div>
            </div>
          </li>
        ))}
        {withFollow && (
          <li className="hidden md:block">
            <FollowCard />
          </li>
        )}
      </ul>
      {/* Phones: under the swipe row, where it is seen without swiping to the end. */}
      {withFollow && (
        <div className="md:hidden">
          <FollowCard />
        </div>
      )}
    </section>
  );
}

const followBtn = "flex h-11 items-center justify-center gap-2 rounded-full px-4 text-body font-semibold text-white transition-opacity hover:opacity-90";

/** The follow box as a card in the video row. */
function FollowCard() {
  return (
    <div className={`${card} flex h-full flex-col justify-center gap-3 p-4`}>
      <div className="flex flex-col gap-1">
        <strong className="font-[family-name:var(--font-serif-bn)] text-[1.25rem] leading-snug font-bold">সঙ্গে থাকুন</strong>
        <p className="text-meta text-ink-2">নতুন জায়গা, নতুন ভিডিও আর আজকের দিনের গল্প, প্রতিদিন।</p>
      </div>
      <a href={YOUTUBE_URL} target="_blank" rel="noreferrer" className={`${followBtn} bg-[#C4302B]`}>
        <YoutubeIcon className="size-5" />
        YouTube-এ সাবস্ক্রাইব
      </a>
      <a href={FACEBOOK_URL} target="_blank" rel="noreferrer" className={`${followBtn} bg-[#1877F2]`}>
        <FacebookIcon className="size-5" />
        Facebook-এ ফলো করুন
      </a>
    </div>
  );
}

function Follow() {
  const btn = "flex h-12 items-center sm:flex-1 md:flex-none justify-center gap-2 rounded-full font-semibold text-white transition-opacity hover:opacity-90";
  return (
    <section className="flex flex-col gap-3">
      <Head title="সঙ্গে থাকুন" sub="নতুন জায়গা, নতুন ভিডিও আর আজকের দিনের গল্প, প্রতিদিন।" />
      <div className={`${card} flex flex-col gap-2.5 p-4 sm:flex-row md:flex-col md:p-5`}>
        <a href={FACEBOOK_URL} target="_blank" rel="noreferrer" className={`${btn} bg-[#1877F2]`}>
          <FacebookIcon className="size-5" />
          Facebook-এ ফলো করুন
        </a>
        <a href={YOUTUBE_URL} target="_blank" rel="noreferrer" className={`${btn} bg-[#C4302B]`}>
          <YoutubeIcon className="size-5" />
          YouTube-এ সাবস্ক্রাইব
        </a>
      </div>
    </section>
  );
}

function HomeFooter() {
  return (
    <footer className="border-t border-line bg-paper ps-[max(1rem,env(safe-area-inset-left))] pe-[max(1rem,env(safe-area-inset-right))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 pt-6">
        <p className="flex items-start gap-2 rounded-2xl bg-accent-soft p-4 text-meta text-ink-2">
          <span className="shrink-0 rounded-full border border-accent/40 bg-card px-1.5 text-micro font-semibold text-accent">✦ AI</span>
          <span>
            এই সাইটের লেখা AI দিয়ে লেখা ও যাচাই করা, সূত্রসহ। তবুও ভুল থাকতে পারে। ভুল চোখে পড়লে প্রতিটি জায়গার পাতায় “ভুল জানান” দিয়ে আমাদের জানান।{" "}
            <Link href="/about#ai" className="font-semibold text-accent hover:underline">
              কীভাবে লেখা হয়
            </Link>
          </span>
        </p>
        <nav aria-label="সাইট" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-meta text-muted">
          <Link href="/" className="flex items-center gap-1.5 text-ink">
            <LogoMark className="h-5 w-auto" />
            <Wordmark className="text-body" />
          </Link>
          <Link href={MAP_PATH} className="hover:text-ink">
            মানচিত্র
          </Link>
          <Link href="/about" className="hover:text-ink">
            আমাদের কথা
          </Link>
          <Link href="/about#ai" className="hover:text-ink">
            কীভাবে লেখা হয়
          </Link>
          <Link href="/privacy" className="hover:text-ink">
            গোপনীয়তা নীতি
          </Link>
        </nav>
      </div>
    </footer>
  );
}

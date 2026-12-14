import Link from "next/link";
import { BuliMap } from "@/components/jela/BuliMap";
import { Map1971Banner } from "@/components/Map1971Link";
import { SpecialDayBanner } from "@/components/home/SpecialDayBanner";
import type { SpecialDay } from "@/lib/special-days";
import { FacebookIcon, YoutubeIcon } from "@/components/SocialLinks";
import { dayPath } from "@/lib/events/days";
import { serifBn } from "@/lib/fonts";
import type { HomeData } from "@/lib/home-data";
import type { BuliData, BuliDistrict } from "@/lib/jela/buli-data";
import { BULI_GEO } from "@/lib/jela/buli-map";
import { bn, BULI_PATH, builderPath, jelaPath, possessive } from "@/lib/jela/shared";
import { FACEBOOK_URL, MAP_PATH, YOUTUBE_URL } from "@/lib/links";
import { SITE } from "@/lib/places";

const h2 = "m-0 font-[family-name:var(--font-serif-bn)] text-[1.375rem] font-bold leading-snug md:text-2xl";
/** "[n] জন কার্ড বানিয়েছেন" shows from this many cards. */
const SHOW_TOTAL_FROM = 10;

/** Up to three districts' top word as bubbles on the map: open and busy districts first, spread apart. */
function pickBubbles(ds: BuliDistrict[]): { slug: string; word: string }[] {
  const at = new Map(BULI_GEO.districts.map((d) => [d.slug, d.label]));
  const order = ds.filter((d) => d.words.length && at.has(d.slug)).sort((a, b) => Number(b.open) - Number(a.open) || b.cards - a.cards || Number(b.voted) - Number(a.voted));
  const out: { slug: string; word: string; p: [number, number] }[] = [];
  for (const d of order) {
    const p = at.get(d.slug)!;
    if (out.every((o) => Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) > 90)) out.push({ slug: d.slug, word: d.words[0].name, p });
    if (out.length === 3) break;
  }
  return out;
}

/**
 * The বুলি home page (Admin → হোম পেজ → "বুলি"): the district map in a night hero, a sample card,
 * three steps, the leading districts, the map's opening date, the videos and the footer.
 * The map home page stays as it was (the "মানচিত্র" choice).
 */
export function BuliHome({ data, buli, mapOn, map1971 = false, special = null }: { data: HomeData; buli: BuliData; mapOn: boolean; map1971?: boolean; special?: SpecialDay | null }) {
  const open = buli.districts.filter((d) => d.open);
  // The sample card: the open district with the most cards (Dhaka at launch), its top 3 words.
  const sample = [...open].sort((a, b) => b.cards - a.cards || b.words.length - a.words.length).find((d) => d.words.length >= 3) ?? null;
  const leading = [...open].filter((d) => d.cards > 0).sort((a, b) => b.cards - a.cards).slice(0, 3);
  const today = data.today ? dayPath(data.today.date) : "/on-this-day";
  // On a national day (src/lib/special-days.ts) its tribute is the hero, and the বুলি hero moves
  // down to the middle of the page.
  const BuliTitle = special ? "h2" : "h1";
  const buliHero = (
    <section className="mx-auto flex max-w-[1200px] flex-col gap-3.5 px-5 pt-5 pb-7 md:flex-row md:items-center md:gap-12 md:px-8 md:pt-10 md:pb-16">
      <div className="flex min-w-0 flex-col gap-3.5 md:flex-[1_1_460px] md:gap-5">
        <p className="font-semibold text-[#FFC65C] md:text-[17px]">আমার জেলার বুলি</p>
        <BuliTitle className="font-[family-name:var(--font-serif-bn)] text-[31px] leading-[1.3] font-extrabold md:text-[56px] md:leading-[1.25]">
          এক দেশ, ৬৪ জেলা,
          <br />
          ৬৪ রকম বাংলা
        </BuliTitle>
        <p className="text-[17px] leading-relaxed text-[#d6cfe6] md:max-w-[520px] md:text-xl">আপনার জেলার সেরা ৩টি বুলি বেছে নিন। কার্ড বানিয়ে শেয়ার করুন। লগইন লাগবে না।</p>
        <HeroMap buli={buli} className="md:hidden" />
        <div className="flex flex-col items-center gap-3 md:flex-row md:gap-4">
          <Link href={BULI_PATH} className="flex h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[#FFC65C] text-lg font-bold text-[#15112A] hover:bg-[#ffd27f] md:h-14 md:w-auto md:px-7 md:text-[19px]">
            ম্যাপে আপনার জেলা বাছুন
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
          {buli.total >= SHOW_TOTAL_FROM && <span className="text-sm text-[#ab9fcb] md:text-[15px]">{bn(buli.total)} জন কার্ড বানিয়েছেন</span>}
        </div>
        {sample && <SampleCard d={sample} className="mt-3 hidden md:flex" />}
      </div>
      <HeroMap buli={buli} className="hidden md:flex md:max-w-[460px] md:flex-[1_1_380px]" />
    </section>
  );
  return (
    <div className={`home-page ${serifBn.variable} bg-[#fafaf9] text-[#15112A]`}>
      <div className={`${special ? "bg-[#141318]" : "bg-[#15112A]"} text-[#fafaf9]`}>
        <header className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 ps-[max(1rem,env(safe-area-inset-left))] pe-[max(1rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 md:px-8 md:py-4">
          <Link href="/" className="font-[family-name:var(--font-fraunces)] text-[22px] font-semibold text-[#fafaf9] italic md:text-[26px]">
            {SITE.name}
          </Link>
          <nav aria-label="প্রধান" className="flex items-center gap-1 md:gap-2">
            <Link href={BULI_PATH} className="hidden px-3 py-2.5 font-semibold text-[#FFC65C] md:block">
              বুলি
            </Link>
            <a href={YOUTUBE_URL} target="_blank" rel="noreferrer" className="px-2 py-2.5 text-[15px] text-[#d6cfe6] hover:text-white md:px-3 md:text-base">
              ভিডিও
            </a>
            <Link href={today} className="px-2 py-2.5 text-[15px] text-[#d6cfe6] hover:text-white md:px-3 md:text-base">
              আজকের দিনে
            </Link>
            <a href={FACEBOOK_URL} target="_blank" rel="noreferrer" className="ms-2 hidden rounded-full bg-[#fafaf9] px-[18px] py-2.5 text-[15px] font-semibold text-[#15112A] md:block">
              ফেসবুকে ফলো করুন
            </a>
          </nav>
        </header>

        {special ? <SpecialDayBanner day={special} hero /> : buliHero}
      </div>

      {/* The 1971 map (switch on): right under the hero. */}
      {map1971 && (
        <div className="mx-auto max-w-[1200px] px-5 pt-6 md:px-8 md:pt-10">
          <Map1971Banner />
        </div>
      )}

      {/* The বুলি hero, in the middle on a national day. */}
      {special && <div className="mt-7 bg-[#15112A] text-[#fafaf9] md:mt-14">{buliHero}</div>}

      <div className="mx-auto grid max-w-[1200px] gap-6 px-5 pt-7 pb-2 md:grid-cols-[repeat(auto-fit,minmax(300px,1fr))] md:px-8 md:pt-14">
        {sample && (
          <section className="flex flex-col gap-3.5 md:hidden">
            <h2 className={h2}>কার্ডটা দেখতে এমন</h2>
            <SampleCard d={sample} />
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h2 className={h2}>এক মিনিটেই হয়ে যায়</h2>
          <ol className="flex flex-col gap-2.5">
            {["ম্যাপ থেকে আপনার জেলা বাছুন", "সেরা ৩টি বুলি বাছুন, বা নিজে লিখুন", "কার্ড ফেসবুকে শেয়ার করুন"].map((s, i) => (
              <li key={s} className="flex items-center gap-3 rounded-[14px] border border-[#ece9f3] bg-white px-3.5 py-3">
                <span className="grid size-8 flex-none place-items-center rounded-full bg-[#6b5b95] font-bold text-white" aria-hidden>
                  {bn(i + 1)}
                </span>
                <span className="text-base">{s}</span>
              </li>
            ))}
          </ol>
        </section>

        {leading.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className={h2}>এখন এগিয়ে যে জেলা</h2>
            <ol className="flex flex-col rounded-[14px] border border-[#ece9f3] bg-white">
              {leading.map((d, i) => (
                <li key={d.slug} className="border-b border-[#ece9f3] last:border-0">
                  <Link href={jelaPath(d.slug)} className="flex justify-between px-4 py-3.5 text-base hover:bg-[#f6f4fa]">
                    <span>
                      {bn(i + 1)}. {d.bn}
                    </span>
                    <span className="font-semibold text-[#6b5b95]">{bn(d.cards)} কার্ড</span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="flex flex-col gap-2.5 rounded-[20px] bg-[#2A2342] p-5 text-[#fafaf9] md:p-[22px]">
          {mapOn ? (
            <>
              <p className="text-sm font-semibold text-[#FFC65C]">ইতিহাসের মানচিত্র</p>
              <h2 className="font-[family-name:var(--font-serif-bn)] text-[22px] leading-snug font-bold">আপনার চেনা জায়গার অচেনা গল্প</h2>
              <Link href={MAP_PATH} className="mt-auto grid h-12 place-items-center rounded-full border-[1.5px] border-[#FFC65C] font-semibold text-[#FFC65C] hover:bg-white/5">
                মানচিত্রে দেখুন
              </Link>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-[#FFC65C]">আসছে ১৬ ডিসেম্বর, বিজয় দিবসে</p>
              <h2 className="font-[family-name:var(--font-serif-bn)] text-[22px] leading-snug font-bold">খুলছে ইতিহাসের ম্যাপ, শুরু ঢাকা দিয়ে</h2>
              <p className="text-[15px] leading-relaxed text-[#d6cfe6]">আপনার চেনা জায়গার অচেনা গল্প। একে একে খুলবে সব জেলা।</p>
              <a href={FACEBOOK_URL} target="_blank" rel="noreferrer" className="mt-auto grid h-12 place-items-center rounded-full border-[1.5px] border-[#FFC65C] text-center font-semibold text-[#FFC65C] hover:bg-white/5">
                ফেসবুকে ফলো করুন, খুললেই জানবেন
              </a>
            </>
          )}
        </section>
      </div>

      {data.videos.length > 0 && (
        <section className="mx-auto flex max-w-[1200px] flex-col gap-3 px-5 pt-7 pb-2 md:gap-3.5 md:px-8 md:pt-6 md:pb-14">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className={h2}>আমাদের ভিডিও</h2>
            <a href={YOUTUBE_URL} target="_blank" rel="noreferrer" className="text-meta font-semibold text-[#6b5b95]">
              সব ভিডিও
            </a>
          </div>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(240px,1fr))] md:gap-5">
            {data.videos.map((v, i) => (
              // Two on a phone (one row), all on a wider screen.
              <li key={v.url} className={i >= 2 ? "hidden md:block" : undefined}>
                <a href={v.url} target="_blank" rel="noreferrer" className="group block">
                  <span className="relative block aspect-video overflow-hidden rounded-xl bg-[#d6cfe6]">
                    {v.thumb && (
                      // eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail
                      <img src={v.thumb} alt="" loading="lazy" className={/\/(hq|sd)default\./.test(v.thumb) ? "absolute inset-x-0 top-1/2 w-full -translate-y-1/2" : "size-full object-cover"} />
                    )}
                    <span className="absolute inset-0 grid place-items-center">
                      <span className="grid size-10 place-items-center rounded-full bg-white/90 text-[#15112A] shadow-lg">
                        <svg viewBox="0 0 24 24" className="ms-0.5 size-5" fill="currentColor" aria-hidden>
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </span>
                    </span>
                  </span>
                  <span className="mt-1.5 line-clamp-2 text-sm font-semibold group-hover:text-[#6b5b95] md:text-base">{v.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="mt-6 bg-[#15112A] text-[#ab9fcb] md:mt-0">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-sm md:flex-row md:flex-wrap md:items-center md:justify-between md:px-8 md:py-6 md:text-[15px]">
          <p>
            <span className="font-[family-name:var(--font-fraunces)] text-lg text-[#fafaf9] italic md:text-xl">{SITE.name}</span>
            <span className="block md:inline"> {""}<span className="hidden md:inline">· </span>আপনার চেনা জায়গার অচেনা গল্প</span>
          </p>
          <nav aria-label="সাইট" className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <a href={FACEBOOK_URL} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white">
              <FacebookIcon /> ফেসবুক
            </a>
            <a href={YOUTUBE_URL} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white">
              <YoutubeIcon /> ইউটিউব
            </a>
            <Link href="/about" className="hover:text-white">
              আমাদের কথা
            </Link>
            <Link href="/privacy" className="hover:text-white">
              গোপনীয়তা নীতি
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function HeroMap({ buli, className = "" }: { buli: BuliData; className?: string }) {
  return (
    <div className={`flex-col gap-2.5 ${className}`}>
      <div className="mx-3 mt-1 md:mx-0">
        <BuliMap geo={BULI_GEO} districts={buli.districts} theme="dark" bubbles={pickBubbles(buli.districts)} />
      </div>
      <p className="text-center text-[13px] text-[#ab9fcb] md:text-sm">যত বেশি কার্ড, তত উজ্জ্বল জেলা</p>
    </div>
  );
}

/** A sample of the card: a real district's top 3 words (readers' votes, else the AI's). */
function SampleCard({ d, className = "flex" }: { d: BuliDistrict; className?: string }) {
  return (
    <Link href={builderPath(d.slug, "dialect")} className={`flex-col gap-3 rounded-[20px] bg-[#15112A] p-5 text-[#fafaf9] md:max-w-[440px] md:bg-[#2A2342] ${className}`}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-[family-name:var(--font-serif-bn)] text-xl font-bold md:text-[19px]">{possessive(d.bn)} সেরা ৩ বুলি</span>
        <span className="text-xs text-[#ab9fcb]">নমুনা</span>
      </span>
      <span className="flex flex-col gap-2 md:grid md:grid-cols-3">
        {d.words.slice(0, 3).map((w, i) => (
          <span key={w.name} className="block rounded-xl bg-[#2A2342] px-3.5 py-2.5 md:bg-[#15112A] md:p-2.5">
            <span className="block text-[22px] font-bold text-[#FFC65C] md:text-[19px]">
              <span className="md:hidden">{bn(i + 1)}. </span>
              {w.name}
            </span>
            {w.meaning && <span className="mt-0.5 block text-sm text-[#d6cfe6] md:text-[13px]">মানে: {w.meaning}</span>}
          </span>
        ))}
      </span>
      <span className="text-xs text-[#ab9fcb] md:hidden">placeandpast.com/buli · {d.voted ? "পাঠকের পছন্দ" : "AI-প্রস্তাব থেকে বাছাই"}</span>
    </Link>
  );
}

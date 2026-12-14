import Link from "next/link";
import type { SpecialDay } from "@/lib/special-days";

/** A special day's hero (Admin → হোম পেজ): the home page's top on that day, or a card. Plain, quiet colours. */
export function SpecialDayBanner({ day, hero = false, className = "" }: { day: SpecialDay; hero?: boolean; className?: string }) {
  // As the hero: the page's h1, full width on the dark top. Otherwise a card.
  const Title = hero ? "h1" : "h2";
  const box = hero ? "bg-[#141318] text-white" : "overflow-hidden rounded-[20px] border border-[#2d2a33] bg-[#141318] text-white";
  const inner = hero ? "mx-auto max-w-[1200px] px-5 pt-4 pb-8 @3xl:gap-12 @3xl:px-8 @3xl:pt-10 @3xl:pb-16" : "p-5 @3xl:gap-8 @3xl:p-7";
  return (
    <section aria-labelledby={`sd-${day.id}`} className={`@container ${box} ${className}`}>
      <div className={`grid gap-5 @3xl:grid-cols-[1fr_minmax(0,420px)] ${inner}`}>
        <div className="flex flex-col gap-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#e7b9b9]">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-[#c8102e]" />
            {day.eyebrow}
          </p>
          <Title
            id={`sd-${day.id}`}
            className={`font-[family-name:var(--font-serif-bn)] leading-snug font-bold ${hero ? "text-[1.875rem] @3xl:text-[3rem] @3xl:leading-[1.25]" : "text-[1.5rem] @3xl:text-[1.875rem]"}`}
          >
            {day.title}
          </Title>
          <p className="text-[15px] leading-relaxed text-[#d6d3dc] @3xl:text-base">{day.line}</p>
          <ul className="mt-1 flex flex-col gap-2">
            {day.links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="flex min-h-12 items-center gap-3 rounded-xl bg-white/[0.07] px-4 py-2.5 transition-colors hover:bg-white/[0.13] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFC65C]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{l.label}</span>
                    {l.note && <span className="block text-sm text-[#aaa5b5]">{l.note}</span>}
                  </span>
                  <span aria-hidden className="text-lg text-[#e7b9b9]">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {day.youtubeId && (
          <a
            href={`https://www.youtube.com/watch?v=${day.youtubeId}`}
            target="_blank"
            rel="noopener"
            className="group flex flex-col gap-2 self-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFC65C]"
          >
            <span className="relative block aspect-video overflow-hidden rounded-xl bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail */}
              <img src={`https://i.ytimg.com/vi/${day.youtubeId}/hqdefault.jpg`} alt="" loading="lazy" className="size-full object-cover opacity-90 transition-opacity group-hover:opacity-100" />
              <span aria-hidden className="absolute inset-0 grid place-items-center">
                <span className="grid size-14 place-items-center rounded-full bg-black/65">
                  <svg viewBox="0 0 24 24" className="ms-1 size-7 fill-white">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
              </span>
            </span>
            <span className="text-sm text-[#aaa5b5]">ভিডিও · ইউটিউবে দেখুন</span>
            <span className="font-semibold leading-snug">{day.videoTitle}</span>
          </a>
        )}
      </div>
    </section>
  );
}

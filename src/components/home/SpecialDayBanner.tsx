import Link from "next/link";
import type { SpecialDay } from "@/lib/special-days";

/** A national day's tribute, under the home page's hero (src/lib/special-days.ts). Plain, quiet colours. */
export function SpecialDayBanner({ day, className = "" }: { day: SpecialDay; className?: string }) {
  return (
    <section aria-labelledby={`sd-${day.id}`} className={`overflow-hidden rounded-[20px] border border-[#2d2a33] bg-[#141318] text-white ${className}`}>
      <div className="grid gap-5 p-5 md:grid-cols-[1fr_minmax(0,380px)] md:gap-8 md:p-7">
        <div className="flex flex-col gap-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#e7b9b9]">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-[#c8102e]" />
            {day.eyebrow}
          </p>
          <h2 id={`sd-${day.id}`} className="scroll-mt-24 font-[family-name:var(--font-serif-bn)] text-[1.5rem] leading-snug font-bold md:text-[1.875rem]">
            {day.title}
          </h2>
          <p className="text-[15px] leading-relaxed text-[#d6d3dc] md:text-base">{day.line}</p>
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

/** A thin line at the very top of the home page that jumps to the tribute (the hero is long on phones). */
export function SpecialDayStrip({ day }: { day: SpecialDay }) {
  return (
    <a
      href={`#sd-${day.id}`}
      className="flex min-h-11 items-center justify-center gap-2 bg-[#141318] px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-center text-[15px] text-[#f1eef5] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FFC65C]"
    >
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-[#c8102e]" />
      <span>
        {day.eyebrow} <span className="font-semibold underline underline-offset-4">শ্রদ্ধাঞ্জলি ↓</span>
      </span>
    </a>
  );
}

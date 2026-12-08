import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { dayCardPath } from "@/lib/events/day-post";
import { dayLabel, dayPath, eventPath, nearDays, parseDay } from "@/lib/events/days";
import { eventsOnDay } from "@/lib/events/public";
import { todayInDhaka } from "@/lib/events/schema";
import { SITE } from "@/lib/places";
import { featureOn } from "@/lib/features";
import { has1971, Map1971DayLink } from "@/components/Map1971Link";

/*
 * One day of the year: /on-this-day/12-14. What happened in Bangladesh on that date, year by year,
 * each linking to its event's page. A day with nothing yet points to the next one (and isn't indexed).
 * Kept for an hour; event changes clear it at once.
 */
export const dynamicParams = true;
export const revalidate = 3600;

const load = cache(async (md: string) => {
  const d = parseDay(md);
  if (!d) return null;
  const r = await eventsOnDay(d.month, d.day, todayInDhaka().year).catch((e) => {
    console.error(e);
    return null;
  });
  return r ? { ...r, events: r.next ? [] : [...r.events].sort((a, b) => (a.year ?? 0) - (b.year ?? 0)) } : null;
});

const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });

export async function generateMetadata({ params }: PageProps<"/on-this-day/[day]">): Promise<Metadata> {
  const { day } = await params;
  const r = await load(day);
  if (!r) return {};
  const label = dayLabel(day);
  const title = `${label}: এই দিনে বাংলাদেশের ইতিহাসে | ${SITE.name}`;
  const description = r.events.length
    ? `${label}-এ যা ঘটেছিল: ${r.events.map((e) => `${e.year ? `${bn(e.year)}: ` : ""}${e.title}`).slice(0, 4).join("; ")}।`
    : `${label}-এ বাংলাদেশের ইতিহাসে কী ঘটেছিল, মানচিত্রে।`;
  const url = dayPath(day);
  return {
    title: { absolute: title },
    description: description.slice(0, 200),
    alternates: { canonical: url },
    robots: r.events.length ? undefined : { index: false, follow: true },
    openGraph: { type: "website", locale: "bn_BD", siteName: SITE.name, url, title, description, images: [{ url: dayCardPath(day, "link"), width: 1200, height: 630, alt: label }] },
    twitter: { card: "summary_large_image", images: [dayCardPath(day, "link")] },
  };
}

export default async function DayPage({ params }: PageProps<"/on-this-day/[day]">) {
  const { day } = await params;
  const [r, map1971] = await Promise.all([load(day), featureOn("map1971")]);
  if (!r) notFound();
  const label = dayLabel(day);
  const { prev, next } = nearDays(day);
  return (
    <article className="mx-auto w-full max-w-2xl px-4 py-8 pb-16 md:py-12">
      <Breadcrumbs
        trail={[
          { name: "মানচিত্র", href: "/map" },
          { name: "আজকের দিনে", href: "/on-this-day" },
          { name: label, href: dayPath(day) },
        ]}
      />
      <p className="mt-5 text-meta font-semibold text-accent">এই দিনে বাংলাদেশের ইতিহাসে</p>
      <h1 className="mt-1 text-display font-bold tracking-tight">{label}</h1>

      {r.events.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-hover px-4 py-3 text-meta text-muted">
          এই দিনের কোনো ঘটনা এখনো যোগ হয়নি।{" "}
          {r.shown !== day && (
            <Link href={dayPath(r.shown)} className="font-semibold text-accent hover:underline">
              পরের ঘটনা: {dayLabel(r.shown)} →
            </Link>
          )}
        </p>
      ) : (
        <ol className="mt-6 flex flex-col gap-3">
          {r.events.map((e) => (
            <li key={`${e.slug}-${e.year}`}>
              <Link href={eventPath(e.slug)} className="flex gap-4 rounded-2xl border border-line bg-card p-4 transition-colors hover:border-accent/50 hover:bg-hover">
                <span className="grid h-12 min-w-14 shrink-0 place-items-center rounded-xl bg-accent-soft px-2 font-bold text-accent">{e.year ? bn(e.year) : "—"}</span>
                <span className="min-w-0">
                  <span className="block font-bold leading-snug">{e.title}</span>
                  {e.story_title && e.story_title !== e.title && <span className="block text-meta text-muted">{e.story_title}</span>}
                  {e.summary && <span className="mt-1 line-clamp-3 block text-meta text-ink-2">{e.summary}</span>}
                  {e.place_name && <span className="mt-1 block text-micro text-muted">{e.place_name}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}

      {map1971 && has1971(r.events) && <Map1971DayLink month={Number(r.shown.slice(0, 2))} className="mt-6" />}

      <nav aria-label="অন্য দিন" className="mt-8 flex justify-between gap-3 text-meta font-semibold">
        <Link href={dayPath(prev)} className="text-accent hover:underline">
          ← {dayLabel(prev)}
        </Link>
        <Link href="/on-this-day" className="text-muted hover:text-ink">
          সারা বছর
        </Link>
        <Link href={dayPath(next)} className="text-accent hover:underline">
          {dayLabel(next)} →
        </Link>
      </nav>
    </article>
  );
}

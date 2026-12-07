import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CheckLabel } from "@/components/CheckLabel";
import { dayLabel, dayPath } from "@/lib/events/days";
import { publicEvent } from "@/lib/events/public";
import { SITE } from "@/lib/places";
import { clip, firstSentence, jsonLdText } from "@/lib/seo";

/*
 * An event's own page: /event/<slug>. The whole story as a page (summary, narrative, the timeline
 * step by step with its places, sources), for reading, sharing and search engines; "মানচিত্রে দেখুন"
 * plays the timeline on the map (/?event=<slug>). Rendered on first visit, then kept for an hour
 * (an admin change to events clears it at once, through the events cache).
 */
export const dynamicParams = true;
export const revalidate = 3600;

const load = cache(async (slug: string) => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return null;
  return publicEvent(slug).catch((e) => {
    console.error(e);
    return null;
  });
});

const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });
const yearBn = (y: number | null | undefined) => (y === null || y === undefined ? null : y < 0 ? `খ্রিস্টপূর্ব ${bn(-y)}` : bn(y));

/** The narrative's paragraphs (blank lines between them). */
const paragraphs = (text: string | null | undefined) => (text ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

export async function generateMetadata({ params }: PageProps<"/event/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const e = await load(slug);
  if (!e) return {};
  const when = e.date_label || yearBn(e.event_year);
  const title = `${e.title}${when ? ` (${when})` : ""} | ${SITE.name}`;
  const description = clip(firstSentence(e.summary || e.narrative || e.title, 160), 160);
  const url = `/event/${slug}`;
  const images = e.cover_image ? [{ url: e.cover_image.src, alt: e.title }] : [{ url: "/og/home", width: 1200, height: 630, alt: e.title }];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url, languages: { bn: url, "x-default": url } },
    openGraph: { type: "article", locale: "bn_BD", siteName: SITE.name, url, title, description, images },
    twitter: { card: "summary_large_image", title, description, images: images.map((i) => i.url) },
  };
}

export default async function EventPage({ params }: PageProps<"/event/[slug]">) {
  const { slug } = await params;
  const e = await load(slug);
  if (!e) notFound();
  const when = e.date_label || yearBn(e.event_year);
  const onMap = `/map?event=${slug}`;
  const article = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: e.title,
    description: e.summary ?? undefined,
    inLanguage: "bn",
    url: `${SITE.url}/event/${slug}`,
    ...(e.cover_image ? { image: [e.cover_image.src] } : {}),
    ...(e.lat !== null && e.lng !== null
      ? { contentLocation: { "@type": "Place", name: e.place_name ?? undefined, geo: { "@type": "GeoCoordinates", latitude: e.lat, longitude: e.lng } } }
      : {}),
    publisher: { "@type": "Organization", name: SITE.name, url: SITE.url },
  };
  return (
    <article className="mx-auto w-full max-w-2xl px-4 py-8 pb-16 md:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(article) }} />
      <Breadcrumbs
        trail={[
          { name: "মানচিত্র", href: "/map" },
          { name: "আজকের দিনে", href: "/on-this-day" },
          { name: e.title, href: `/event/${slug}` },
        ]}
      />
      <p className="mt-5 text-meta font-semibold text-accent">{[e.kind === "person" ? "জীবন" : "ঘটনা", when].filter(Boolean).join(" · ")}</p>
      <h1 className="mt-1 text-display font-bold tracking-tight">{e.title}</h1>
      {e.place_name && (
        <p className="mt-1 text-meta text-muted">
          {e.place_slug ? (
            <Link href={`/place/${e.place_slug}`} className="text-accent hover:underline">
              {e.place_name}
            </Link>
          ) : (
            e.place_name
          )}
          {e.city && e.city !== e.place_name ? `, ${e.city}` : ""}
        </p>
      )}

      <CheckLabel check={e.check} className="mt-3" />

      <Link href={onMap} className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 font-semibold text-on-accent transition-colors hover:bg-accent-hover">
        ▶ মানচিত্রে {e.steps.length > 1 ? `ধাপে ধাপে দেখুন (${bn(e.steps.length)} ধাপ)` : "দেখুন"}
      </Link>

      {e.summary && <p className="mt-6 text-lead">{e.summary}</p>}
      {e.cover_image && (
        <figure className="mt-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- Commons image, licence checked */}
          <img src={e.cover_image.src} alt="" className="aspect-video w-full rounded-media object-cover" />
          <figcaption className="mt-1.5 truncate text-micro text-muted">
            ছবি:{" "}
            <a href={e.cover_image.credit.sourceUrl} target="_blank" rel="noreferrer" className="hover:text-ink hover:underline">
              {e.cover_image.credit.author}
            </a>{" "}
            · {e.cover_image.credit.license}
          </figcaption>
        </figure>
      )}
      {paragraphs(e.narrative).map((p, i) => (
        <p key={i} className="mt-4 text-body leading-relaxed text-ink-2">
          {p}
        </p>
      ))}

      {e.steps.length > 0 && (
        <section className="mt-10" aria-labelledby="timeline">
          <h2 id="timeline" className="text-lead font-bold">
            {e.kind === "person" ? "জীবনের পথ" : "যেভাবে ঘটেছিল"}
          </h2>
          <ol className="mt-4 flex flex-col gap-5 border-s-2 border-accent/30 ps-5">
            {e.steps.map((s, i) => (
              <li key={s.id} className="relative">
                <span className="absolute -start-[1.95rem] top-0.5 grid size-6 place-items-center rounded-full bg-accent text-micro font-bold text-on-accent">{bn(i + 1)}</span>
                {s.date_label && <p className="text-micro font-semibold text-accent">{s.date_label}</p>}
                <h3 className="font-bold leading-snug">{s.title}</h3>
                {s.place_name && (
                  <p className="text-meta text-muted">
                    {s.place_slug ? (
                      <Link href={`/place/${s.place_slug}`} className="text-accent hover:underline">
                        {s.place_name}
                      </Link>
                    ) : (
                      s.place_name
                    )}
                  </p>
                )}
                {paragraphs(s.narrative).map((p, k) => (
                  <p key={k} className="mt-1.5 text-meta leading-relaxed text-ink-2">
                    {p}
                  </p>
                ))}
              </li>
            ))}
          </ol>
        </section>
      )}

      {e.dates.length > 0 && (
        <section className="mt-10" aria-labelledby="dates">
          <h2 id="dates" className="text-lead font-bold">
            যেসব দিনে মনে করা হয়
          </h2>
          <ul className="mt-3 flex flex-col gap-1.5">
            {e.dates.map((d) => (
              <li key={`${d.md}-${d.year}`}>
                <Link href={dayPath(d.md)} className="text-meta hover:text-accent">
                  <span className="font-semibold text-accent">
                    {dayLabel(d.md)} {yearBn(d.year)}
                  </span>{" "}
                  · {d.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {e.sources.length > 0 && (
        <section className="mt-10" aria-labelledby="sources">
          <h2 id="sources" className="text-lead font-bold">
            সূত্র
          </h2>
          <ol className="mt-3 flex list-decimal flex-col gap-1.5 ps-5 text-meta text-ink-2">
            {e.sources.map((s) => (
              <li key={s.id}>
                <a href={s.url ?? undefined} target="_blank" rel="noreferrer" className="hover:text-ink hover:underline">
                  {s.title}
                </a>
                {s.author_or_publisher && <span className="text-muted"> · {s.author_or_publisher}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <p className="mt-10 text-micro text-muted">
        <span className="rounded-full border border-accent/40 bg-accent-soft px-1.5 font-semibold text-accent">✦ AI</span> সূত্র পড়ে AI দিয়ে লেখা। ভুল থাকতে পারে;{" "}
        <Link href="/about" className="text-accent underline">
          কীভাবে লেখা হয়
        </Link>
        ।
      </p>
    </article>
  );
}

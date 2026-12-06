import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { dayLabel, dayPath, MONTHS_BN } from "@/lib/events/days";
import { eventDays } from "@/lib/events/public";
import { todayInDhaka } from "@/lib/events/schema";
import { SITE } from "@/lib/places";

/*
 * "আজকের দিনে" for the whole year: /on-this-day. Every day that has events, month by month, each
 * linking to its day page; today first. Kept for an hour; event changes clear it at once.
 */
export const revalidate = 3600;

const title = `আজকের দিনে: বছরের প্রতিটি দিনে বাংলাদেশের ইতিহাস | ${SITE.name}`;
const description = "বছরের প্রতিটি দিনে বাংলাদেশে কী ঘটেছিল: জন্ম, মৃত্যু, যুদ্ধ, আন্দোলন আর প্রতিষ্ঠার গল্প, মানচিত্রে।";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/on-this-day" },
  openGraph: { type: "website", locale: "bn_BD", siteName: SITE.name, url: "/on-this-day", title, description, images: [{ url: "/og/home", width: 1200, height: 630, alt: "আজকের দিনে" }] },
};

const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });
const pad = (n: number) => String(n).padStart(2, "0");

export default async function YearPage() {
  const days = await eventDays().catch(() => [] as string[]);
  const t = todayInDhaka();
  const today = `${pad(t.month)}-${pad(t.day)}`;
  const byMonth = MONTHS_BN.map((name, i) => ({ name, days: days.filter((d) => d.startsWith(`${pad(i + 1)}-`)) }));
  return (
    <article className="mx-auto w-full max-w-2xl px-4 py-8 pb-16 md:py-12">
      <Breadcrumbs
        trail={[
          { name: "মানচিত্র", href: "/map" },
          { name: "আজকের দিনে", href: "/on-this-day" },
        ]}
      />
      <h1 className="mt-5 text-display font-bold tracking-tight">আজকের দিনে</h1>
      <p className="mt-2 text-body text-ink-2">বছরের প্রতিটি দিনে বাংলাদেশে কী ঘটেছিল। একটি দিন বেছে নিন।</p>
      <Link href={dayPath(today)} className="mt-5 inline-flex h-11 items-center rounded-full bg-accent px-5 font-semibold text-on-accent transition-colors hover:bg-accent-hover">
        আজ, {dayLabel(today)} →
      </Link>
      {days.length === 0 ? (
        <p className="mt-8 text-meta text-muted">এখনো কোনো ঘটনা যোগ হয়নি।</p>
      ) : (
        <div className="mt-8 flex flex-col gap-6">
          {byMonth
            .filter((m) => m.days.length)
            .map((m) => (
              <section key={m.name} aria-label={m.name}>
                <h2 className="mb-2 text-body font-bold">
                  {m.name} <span className="font-normal text-muted">· {bn(m.days.length)} দিন</span>
                </h2>
                <ul className="flex flex-wrap gap-1.5">
                  {m.days.map((d) => (
                    <li key={d}>
                      <Link
                        href={dayPath(d)}
                        className={`grid h-10 min-w-10 place-items-center rounded-xl border px-2 text-meta transition-colors ${d === today ? "border-accent bg-accent font-bold text-on-accent" : "border-line bg-card hover:border-accent/50 hover:bg-hover"}`}
                      >
                        {bn(Number(d.slice(3)))}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}
    </article>
  );
}

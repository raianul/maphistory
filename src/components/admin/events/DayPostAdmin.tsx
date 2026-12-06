"use client";

import { useEffect, useState } from "react";
import { dayCaption, dayCardPath } from "@/lib/events/day-post";
import { dayLabel, dayPath, nearDays, parseDay } from "@/lib/events/days";
import type { OnThisDay } from "@/lib/events/public";
import { todayInDhaka } from "@/lib/events/schema";
import { siteUrl } from "@/lib/site";

const pad = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dayEn = (md: string) => {
  const d = parseDay(md)!;
  return `${d.day} ${MONTHS[d.month - 1]}`;
};

/**
 * /admin/events/post: the day's Facebook post, ready to put up. The card image (download it), the
 * caption (copy it) and the day's page; today by default (Bangladesh time), any day by ?date=MM-DD.
 */
export function DayPostAdmin() {
  const t = todayInDhaka();
  const todayMd = `${pad(t.month)}-${pad(t.day)}`;
  const [md, setMd] = useState(() => {
    const q = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("date");
    return q && parseDay(q) ? q : todayMd;
  });
  const [data, setData] = useState<{ md: string; day: OnThisDay | null; error: string | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const [caption, setCaption] = useState<{ md: string; text: string } | null>(null);

  useEffect(() => {
    let live = true;
    const url = new URL(window.location.href);
    if (md === todayMd) url.searchParams.delete("date");
    else url.searchParams.set("date", md);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
    fetch(`/api/events/on-this-day?date=${md}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (live) setData(r.ok ? { md, day: d as OnThisDay, error: null } : { md, day: null, error: d.error ?? `HTTP ${r.status}` });
      })
      .catch(() => live && setData({ md, day: null, error: "Can't reach the server" }));
    return () => {
      live = false;
    };
  }, [md, todayMd]);

  const loaded = data?.md === md ? data : null;
  const own = loaded?.day && !loaded.day.next ? loaded.day.events : [];
  const nextDay = loaded?.day?.next ? loaded.day.shown : null;
  // The caption as written for the day, until edited here (an edit is kept for that day only).
  const text = caption?.md === md ? caption.text : dayCaption(md, own, siteUrl("/"));
  const { prev, next } = nearDays(md);
  const image = dayCardPath(md, "post");
  const page = siteUrl(dayPath(md));

  async function copy() {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const btn = "inline-flex h-10 items-center rounded-full border border-line-strong bg-card px-4 text-meta font-semibold hover:bg-hover";
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 md:px-8 md:py-7">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-display font-bold tracking-tight">Facebook post</h1>
        <button type="button" className={btn} onClick={() => setMd(prev)} aria-label="Previous day">
          ←
        </button>
        <input
          type="date"
          className="h-10 rounded-control border border-line-strong bg-card px-3 text-meta outline-none focus:border-accent focus:ring-2 focus:ring-accent-ring"
          value={`${t.year}-${md}`}
          onChange={(e) => {
            const v = e.target.value.slice(5);
            if (parseDay(v)) setMd(v);
          }}
        />
        <button type="button" className={btn} onClick={() => setMd(next)} aria-label="Next day">
          →
        </button>
        {md !== todayMd && (
          <button type="button" className={btn} onClick={() => setMd(todayMd)}>
            Today
          </button>
        )}
      </header>

      <p className="text-meta text-ink-2">
        One post a day: download the card, copy the caption, post both on the Facebook page. <span className="text-muted">The card and caption list the day&rsquo;s published events.</span>
      </p>

      {loaded?.error && <p className="rounded-xl bg-danger-soft px-4 py-3 text-meta text-danger">{loaded.error}</p>}
      {loaded && !loaded.error && own.length === 0 && (
        <p className="rounded-xl bg-warning-soft px-4 py-3 text-meta text-warning">
          No published events on {dayEn(md)} yet: the card says &ldquo;see the day&rsquo;s history on the map&rdquo;.{" "}
          <a href={`/admin/events/today?day=${parseDay(md)!.day}&month=${parseDay(md)!.month}`} className="font-semibold underline">
            Find events for this day
          </a>
          {nextDay && (
            <>
              {" "}
              or{" "}
              <button type="button" className="font-semibold underline" onClick={() => setMd(nextDay)}>
                go to the next day with events ({dayEn(nextDay)})
              </button>
            </>
          )}
          .
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <section className="flex flex-col gap-3">
          <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element -- the generated card itself, as it will be posted */}
            <img key={md} src={image} alt={`Card for ${dayEn(md)}`} width={1080} height={1350} className="block aspect-[4/5] h-auto w-full bg-hover" />
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={image} download={`placeandpast-${md}`} className="inline-flex h-10 items-center rounded-full bg-accent px-4 text-meta font-semibold text-on-accent hover:bg-accent-hover">
              Download card
            </a>
            <a href={image} target="_blank" rel="noreferrer" className={btn}>
              Open full size ↗
            </a>
          </div>
        </section>

        <section className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">Caption · {dayLabel(md)}</h2>
            {caption?.md === md && (
              <button type="button" className="text-micro font-semibold text-muted hover:text-ink" onClick={() => setCaption(null)}>
                Reset
              </button>
            )}
          </div>
          <textarea
            value={text}
            onChange={(e) => setCaption({ md, text: e.target.value })}
            rows={16}
            className="w-full rounded-2xl border border-line-strong bg-card p-4 text-meta leading-relaxed outline-none focus:border-accent focus:ring-2 focus:ring-accent-ring"
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copy} className="inline-flex h-10 items-center rounded-full bg-accent px-4 text-meta font-semibold text-on-accent hover:bg-accent-hover">
              {copied ? "Copied ✓" : "Copy caption"}
            </button>
            <a href={page} target="_blank" rel="noreferrer" className={btn}>
              Open the day&rsquo;s page ↗
            </a>
            <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(page)}`} target="_blank" rel="noreferrer" className={btn}>
              Share as a link ↗
            </a>
          </div>
          <p className="text-micro text-muted">
            &ldquo;Share as a link&rdquo; posts the page with its wide preview card instead; the downloaded card plus caption usually reaches more people.
          </p>
        </section>
      </div>
    </main>
  );
}

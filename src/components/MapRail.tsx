"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { ExploreData } from "@/lib/home-data";
import type { PublicEventCard } from "@/lib/events/public";
import { FACEBOOK_URL, YOUTUBE_URL } from "@/lib/links";
import { useFeature } from "./Features";
import { LogoBadge } from "./Logo";
import { dayBn } from "./OnThisDayPanel";
import { SidePanel } from "./SidePanel";
import { FacebookIcon, YoutubeIcon } from "./SocialLinks";

/*
 * The map page's frame (desktop): the left rail, the অন্বেষণ panel that fills the right column when
 * nothing else is open, the district list for ঘুরে দেখুন, the first-visit hint and (phones) the
 * "আজ · আজকের দিনে" pill. The data comes from /api/explore, fetched once per visit.
 */

const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });

/** What the rail can show. */
export type RailItem = "map" | "collections" | "time" | "otd" | "trips";

const ICONS: Record<RailItem | "home", string> = {
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14",
  collections: "M4 7h16M6 4h12M3 10h18v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z",
  time: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  otd: "M4 5h16v16H4zM4 10h16M9 3v4M15 3v4",
  trips: "M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  home: "M4 11 12 4l8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z",
};

const LABELS: Record<RailItem, string> = { map: "মানচিত্র", collections: "সংগ্রহ", time: "সময়রেখা", otd: "আজকের দিনে", trips: "ঘুরে দেখুন" };

export function RailIcon({ d, className = "size-[22px]" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}
export const railIcon = (id: RailItem | "home") => ICONS[id];

/** Desktop: the rail on the left. Each item changes what the panel (and the map) shows. */
export function MapRail({ active, onPick }: { active: RailItem | null; onPick: (id: RailItem) => void }) {
  const item = "flex w-[80px] flex-col items-center gap-1 rounded-2xl py-2 text-micro leading-tight transition-colors";
  // মুক্তিযুদ্ধের মানচিত্র (/1971): its own page, shown with the map1971 switch on.
  const map1971 = useFeature("map1971");
  const on1971 = usePathname() === "/1971";
  return (
    <nav aria-label="মানচিত্রের বিভাগ" className="fixed inset-y-0 start-0 z-30 hidden w-[var(--rail-w)] flex-col items-center gap-1 border-e border-line bg-card py-4 md:flex">
      <Link href="/" aria-label="Place & Past: হোম পেজ" title="হোম পেজ" className="mb-3 rounded-full focus-visible:outline-2 focus-visible:outline-accent">
        <LogoBadge className="size-12" />
      </Link>
      {(Object.keys(LABELS) as RailItem[]).map((id) => {
        const on = active === id;
        return (
          <button key={id} type="button" onClick={() => onPick(id)} aria-current={on ? "page" : undefined} className={`${item} ${on ? "font-semibold text-accent" : "text-ink-2 hover:text-ink"}`}>
            <span className={`grid h-8 w-14 place-items-center rounded-full transition-colors ${on ? "bg-accent-soft" : "group-hover:bg-hover"}`}>
              <RailIcon d={ICONS[id]} />
            </span>
            {LABELS[id]}
          </button>
        );
      })}
      {map1971 && (
        <Link href="/1971" aria-current={on1971 ? "page" : undefined} className={`${item} ${on1971 ? "font-semibold text-[#8f2638]" : "text-ink-2 hover:text-ink"}`}>
          <span className={`grid h-8 w-14 place-items-center rounded-full font-bold transition-colors ${on1971 ? "bg-[#fbe9ec]" : ""}`} aria-hidden>
            <span className="text-[15px] leading-none text-[#8f2638]">৭১</span>
          </span>
          মুক্তিযুদ্ধ
        </Link>
      )}
      <Link href="/" className={`${item} mt-auto text-ink-2 hover:text-ink`}>
        <span className="grid h-8 w-14 place-items-center rounded-full">
          <RailIcon d={ICONS.home} />
        </span>
        হোম
      </Link>
    </nav>
  );
}

/** /api/explore, once per page load (shared by the panel, the pins and the phone pill). */
let explorePromise: Promise<ExploreData | null> | null = null;
export function useExplore(): ExploreData | null {
  const [data, setData] = useState<ExploreData | null>(null);
  useEffect(() => {
    let live = true;
    explorePromise ??= fetch("/api/explore")
      .then((r) => (r.ok ? (r.json() as Promise<ExploreData>) : null))
      .catch(() => null);
    explorePromise.then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, []);
  return data;
}

function Heading({ title, more }: { title: string; more?: { label: string; onClick: () => void } }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h3 className="text-lead font-bold">{title}</h3>
      {more && (
        <button type="button" onClick={more.onClick} className="text-meta font-semibold text-accent hover:text-accent-hover">
          {more.label} →
        </button>
      )}
    </div>
  );
}

/**
 * Desktop: the right column when nothing else is open (অন্বেষণ): today's events, two chosen
 * collections, the places opened most this week, and a follow bar. Phones don't show it.
 */
export function ExplorePanel({
  data,
  onEvent,
  onAllDays,
  onCollection,
  onAllCollections,
  onPlace,
}: {
  data: ExploreData | null;
  onEvent: (e: PublicEventCard) => void;
  onAllDays: () => void;
  onCollection: (slug: string) => void;
  onAllCollections: () => void;
  onPlace: (slug: string) => void;
}) {
  const day = data?.today;
  const events = day?.events.slice(0, 3) ?? [];
  const row = "-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl p-2 text-start transition-colors hover:bg-hover";
  return (
    <aside aria-label="অন্বেষণ" className="fixed inset-y-0 end-0 z-10 hidden w-[var(--panel-w)] flex-col bg-paper shadow-[var(--panel-shadow)] md:flex">
      <div className="flex-1 overflow-y-auto overscroll-contain px-6 pt-6 pb-6">
        <h2 className="text-display font-bold tracking-tight">অন্বেষণ</h2>
        <p className="mt-1 text-body text-ink-2">আজকের দিনে, বাছাই করা সংগ্রহ আর বেশি দেখা জায়গা</p>

        {!data && (
          <div className="mt-6 grid gap-3" aria-hidden>
            <div className="skeleton h-24 rounded-2xl" />
            <div className="skeleton h-24 rounded-2xl" />
          </div>
        )}

        {day && events.length > 0 && (
          <section className="mt-6">
            <Heading title={`${day.next ? "পরের ঘটনা" : "আজকের দিনে"} · ${dayBn(day.shown)}`} more={{ label: "সব দিন", onClick: onAllDays }} />
            <ul className="mt-2">
              {events.map((e) => (
                <li key={e.slug}>
                  <button type="button" onClick={() => onEvent(e)} className={row}>
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-meta font-bold text-accent">{e.year ? bn(e.year) : "—"}</span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-body leading-snug font-semibold">{e.title}</span>
                      <span className="block truncate text-meta text-muted">{[e.place_name, "মানচিত্রে দেখুন"].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {data && data.collections.length > 0 && (
          <section className="mt-6">
            <Heading title="বাছাই করা সংগ্রহ" more={{ label: "সব", onClick: onAllCollections }} />
            <ul className="mt-3 grid grid-cols-2 gap-3">
              {data.collections.map((c) => (
                <li key={c.slug}>
                  <button type="button" onClick={() => onCollection(c.slug)} className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-card text-start transition-shadow hover:shadow-float">
                    {c.thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a small outside picture (Commons / YouTube)
                      <img src={c.thumb} alt="" loading="lazy" className="h-24 w-full bg-hover object-cover" />
                    ) : (
                      <span className="h-24 w-full bg-[#2A2342]" aria-hidden />
                    )}
                    <span className="p-2.5">
                      <span className="line-clamp-2 text-body leading-snug font-semibold">{c.title_bn}</span>
                      <span className="text-meta text-muted">{bn(c.count)}টি জায়গা</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {data && data.popular.length > 0 && (
          <section className="mt-6">
            <Heading title="এই সপ্তাহে বেশি দেখা" />
            <ol className="mt-2">
              {data.popular.map((p, i) => (
                <li key={p.slug}>
                  <button type="button" onClick={() => onPlace(p.slug)} className={row}>
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-hover text-meta font-bold text-ink-2">{bn(i + 1)}</span>
                    <span className="min-w-0 truncate text-body font-semibold">{p.label}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
      <FollowBar />
    </aside>
  );
}

/** "প্রতিদিন নতুন ইতিহাস পেতে ফলো করুন" with Facebook and YouTube buttons. */
export function FollowBar({ card = false }: { card?: boolean }) {
  const btn = "flex h-10 items-center gap-1.5 rounded-full px-3.5 text-meta font-semibold text-white transition-opacity hover:opacity-90";
  return (
    <div className={card ? "mt-8 rounded-2xl bg-accent-soft p-4" : "flex flex-wrap items-center gap-2 border-t border-line bg-card px-6 py-3"}>
      <p className={`text-meta font-semibold text-ink ${card ? "mb-3" : "me-auto"}`}>প্রতিদিন নতুন ইতিহাস পেতে ফলো করুন</p>
      <div className="flex gap-2">
        <a href={FACEBOOK_URL} target="_blank" rel="noreferrer" className={`${btn} bg-[#1877F2]`}>
          <FacebookIcon className="size-4" />
          Facebook
        </a>
        <a href={YOUTUBE_URL} target="_blank" rel="noreferrer" className={`${btn} bg-[#C4302B]`}>
          <YoutubeIcon className="size-4" />
          YouTube
        </a>
      </div>
    </div>
  );
}

/** ঘুরে দেখুন: the districts with a visit plan; one opens its plan on the map. */
export function TripsList({ data, onPick, onClose }: { data: ExploreData | null; onPick: (district: string) => void; onClose: () => void }) {
  return (
    <SidePanel title="ঘুরে দেখুন" onClose={onClose}>
      <h2 className="text-display font-bold tracking-tight">ঘুরে দেখুন</h2>
      <p className="mt-1 text-body text-ink-2">একটি জেলা বেছে নিন: কী অবশ্যই দেখবেন, কী সময় থাকলে, আর মানচিত্রে পথ।</p>
      {!data ? (
        <div className="skeleton mt-5 h-24 rounded-2xl" aria-hidden />
      ) : data.trips.length ? (
        <ul className="mt-5 flex flex-wrap gap-2">
          {data.trips.map((d) => (
            <li key={d.slug}>
              <button type="button" onClick={() => onPick(d.slug)} className="flex h-10 items-center rounded-full bg-accent-soft px-4 text-body font-semibold text-accent transition-colors hover:bg-accent-soft-hover">
                {d.name}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-body text-muted">এখনো কোনো জেলার পরিকল্পনা তৈরি হয়নি। মানচিত্রে একটি জেলা বেছে নিয়ে “ঘুরে দেখুন” চাপুন।</p>
      )}
    </SidePanel>
  );
}

/** First visit only: how to start. Remembered once closed (or once the visitor opens anything). */
export const HINT_KEY = "pp-map-hint-seen";
export function FirstVisitHint({ onClose }: { onClose: () => void }) {
  return (
    <div role="status" className="pointer-events-auto flex max-w-sm animate-[rise_.3s_var(--ease-out)] items-center gap-3 rounded-2xl bg-ink py-2.5 ps-4 pe-1.5 text-body text-paper shadow-menu">
      <span>
        <span className="md:hidden">একটি পিনে ট্যাপ করুন, বা কোনো বিভাগে ঢুকুন</span>
        <span className="hidden md:inline">একটি পিনে ক্লিক করুন, বা কোনো বিভাগে ঢুকুন</span>
      </span>
      <button type="button" onClick={onClose} aria-label="বন্ধ করুন" className="grid size-9 shrink-0 place-items-center rounded-full text-paper/80 hover:bg-white/10 hover:text-paper">
        <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M5 5l10 10M15 5 5 15" />
        </svg>
      </button>
    </div>
  );
}

/** Phones: "আজ ৭ ডিসেম্বর · আজকের দিনে" under the search; opens the day's list. */
export function TodayPill({ data, onClick }: { data: ExploreData | null; onClick: () => void }) {
  const date = data?.today?.date;
  return (
    <button type="button" onClick={onClick} className="pointer-events-auto mt-2 flex h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-meta shadow-float md:hidden">
      <span className="size-2 rounded-full bg-[#FFC65C]" aria-hidden />
      {date && <span className="text-ink-2">আজ {dayBn(date)} ·</span>}
      <span className="font-semibold text-accent">আজকের দিনে</span>
    </button>
  );
}

"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { track } from "@/lib/analytics";
import type { BuliDistrict } from "@/lib/jela/buli-data";
import type { BuliGeo } from "@/lib/jela/buli-map";
import { bn, BULI_PATH, builderPath, jelaPath, possessive } from "@/lib/jela/shared";
import { FACEBOOK_URL } from "@/lib/links";
import { BuliMap, Legend } from "./BuliMap";

type Division = { slug: string; name: string };

/*
 * /buli: a search (Bangla or English: "kumilla", "কুমিল্লা") and "আমার কাছাকাছি" (asks the phone for
 * its location once, only when tapped, never kept) above the district map. A tap on the map, or a
 * found district, opens its card below the map: make a card, or "শীঘ্রই খুলছে" for a closed one.
 * Under it, the districts by division.
 */
export function DistrictPicker({ geo, districts, divisions, initial }: { geo: BuliGeo; districts: BuliDistrict[]; divisions: Division[]; initial: string | null }) {
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string | null>(initial);
  const [near, setNear] = useState<{ state: "idle" | "busy" } | { state: "error"; message: string }>({ state: "idle" });
  const panel = useRef<HTMLElement>(null);
  const query = q.trim().toLowerCase();
  // English spellings people type: Cumilla/Comilla/Kumilla, Chattogram/Chittagong, Jashore/Jessore…
  const loose = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "").replace(/[ck]/g, "k").replace(/[oui]/g, "u").replace(/(.)\1+/g, "$1");
  const matches = (d: BuliDistrict) => d.bn.includes(q.trim()) || loose(d.en).includes(loose(query)) || d.slug.includes(query);
  const found = query ? districts.filter(matches) : [];
  const chosen = districts.find((d) => d.slug === selected) ?? null;
  const someClosed = districts.some((d) => !d.open);

  function select(slug: string) {
    setSelected(slug);
    window.history.replaceState(window.history.state, "", `${BULI_PATH}?d=${slug}`);
    track("buli_map_pick", { district: slug });
    // The district's card is under the map: bring it into view on a phone.
    requestAnimationFrame(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  }

  function findNear() {
    if (!navigator.geolocation) return setNear({ state: "error", message: "এই ফোনে লোকেশন পাওয়া যাচ্ছে না।" });
    setNear({ state: "busy" });
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const r = await fetch(`/api/jela/near?lat=${pos.coords.latitude.toFixed(3)}&lng=${pos.coords.longitude.toFixed(3)}`).catch(() => null);
        const d = r?.ok ? await r.json().catch(() => null) : null;
        if (!d?.district) return setNear({ state: "error", message: "কাছাকাছি কোনো জেলা পাওয়া যায়নি। ম্যাপ বা তালিকা থেকে বেছে নিন।" });
        track("jela_near", { district: d.district });
        setNear({ state: "idle" });
        select(d.district);
      },
      () => setNear({ state: "error", message: "লোকেশনের অনুমতি পাওয়া যায়নি। ম্যাপ বা তালিকা থেকে বেছে নিন।" }),
      { timeout: 10_000, maximumAge: 600_000 },
    );
  }

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label className="flex flex-col">
          <span className="sr-only">জেলা খুঁজুন</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="জেলা খুঁজুন (বাংলা বা English)"
            className="h-12 rounded-xl border border-[#d6cfe6] bg-card px-4 text-body outline-none focus:border-accent focus:ring-4 focus:ring-accent-ring"
          />
        </label>
        {query && (
          <ul className="flex flex-col overflow-hidden rounded-xl border border-line bg-card" aria-label="খোঁজের ফল">
            {found.length === 0 && <li className="px-4 py-3 text-meta text-muted">এই নামে কোনো জেলা পাওয়া যায়নি।</li>}
            {found.slice(0, 8).map((d) => (
              <li key={d.slug} className="border-b border-line last:border-0">
                <button
                  type="button"
                  onClick={() => {
                    setQ("");
                    select(d.slug);
                  }}
                  className="flex min-h-12 w-full items-center justify-between px-4 text-start hover:bg-hover"
                >
                  <span className="font-semibold">{d.bn}</span>
                  <span className="text-micro text-muted">{d.open ? (d.cards ? `${bn(d.cards)}টি কার্ড` : "প্রথম কার্ড আপনার") : "শীঘ্রই খুলছে"}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={findNear}
          disabled={near.state === "busy"}
          className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#ece9f3] font-semibold text-[#6b5b95] transition-colors hover:bg-[#e0dbec] disabled:opacity-60"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
          {near.state === "busy" ? "খোঁজা হচ্ছে…" : "আমার কাছাকাছি"}
        </button>
        {near.state === "error" && <p className="text-center text-micro text-danger">{near.message}</p>}
      </div>

      <div className="flex flex-col gap-2 px-2">
        <BuliMap geo={geo} districts={districts} selected={selected} onSelect={select} names={districts.filter((d) => d.open).length <= 12} className="mx-auto max-w-[24rem]" />
        <Legend closed={someClosed} />
        <p className="text-center text-micro text-[#4a3f6e]">ম্যাপে আপনার জেলায় চাপ দিন</p>
      </div>

      <section ref={panel} aria-live="polite" className="scroll-mb-4">
        {chosen && <Chosen d={chosen} />}
      </section>

      <section aria-labelledby="by-list" className="flex flex-col gap-2">
        <h2 id="by-list" className="font-[family-name:var(--font-serif-bn)] text-lead font-bold">
          বা তালিকা থেকে বাছুন
        </h2>
        <div className="overflow-hidden rounded-2xl border border-[#ece9f3] bg-card">
          {[...divisions]
            // Divisions with open districts first, then the busiest (Dhaka at launch).
            .sort((a, b) => {
              const score = (dv: Division) => districts.filter((d) => d.division === dv.slug).reduce((n, d) => n + (d.open ? 1000 : 0) + d.cards, 0);
              return (someClosed ? score(b) - score(a) : 0) || (b.slug === "dhaka" ? 1 : 0) - (a.slug === "dhaka" ? 1 : 0);
            })
            .map((dv) => {
            const ds = districts.filter((d) => d.division === dv.slug).sort((a, b) => Number(b.open) - Number(a.open));
            const opened = ds.filter((d) => d.open).length;
            return (
              <details key={dv.slug} className="group border-b border-[#ece9f3] last:border-0" open={someClosed && opened > 0}>
                <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
                  <span className="font-semibold">{dv.name} বিভাগ</span>
                  <span className="flex items-center gap-2 text-meta text-[#4a3f6e]">
                    {someClosed ? `${bn(opened)}/${bn(ds.length)} খোলা` : `${bn(ds.length)} জেলা`}
                    <svg viewBox="0 0 24 24" className="size-4 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </span>
                </summary>
                <ul className="grid grid-cols-2 gap-2 px-3 pb-3">
                  {ds.map((d) => (
                    <li key={d.slug}>
                      <Link
                        href={jelaPath(d.slug)}
                        className={`flex min-h-13 flex-col justify-center rounded-xl border px-3 py-2 font-semibold transition-colors ${d.open ? "border-line bg-card hover:border-accent hover:bg-accent-soft" : "border-dashed border-line-strong text-ink-2"}`}
                      >
                        {d.bn}
                        <span className="text-micro font-normal text-muted">{!d.open ? "শীঘ্রই খুলছে" : d.cards ? `${bn(d.cards)}টি কার্ড` : "প্রথম কার্ড আপনার"}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/** The tapped district: make its card, or "শীঘ্রই খুলছে" with the follow button. */
function Chosen({ d }: { d: BuliDistrict }) {
  const top = d.words[0]?.name;
  return (
    <div className="flex flex-col gap-3 rounded-[20px] bg-[#15112A] p-5 text-[#fafaf9]">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-[family-name:var(--font-serif-bn)] text-[1.375rem] font-bold">{d.bn}</p>
        <span className="text-meta text-[#ab9fcb]">{d.open ? `${bn(d.cards)}টি কার্ড` : "শীঘ্রই খুলছে"}</span>
      </div>
      {d.open ? (
        <>
          {top && (
            <p className="text-meta text-[#d6cfe6]">
              {d.voted ? "এখন সবার উপরে" : "যেমন"}: <span className="font-bold text-[#FFC65C]">“{top}”</span>
            </p>
          )}
          <Link href={builderPath(d.slug, "dialect")} className="grid h-[50px] place-items-center rounded-full bg-[#FFC65C] text-lead font-bold text-[#15112A] hover:bg-[#ffd27f]">
            {possessive(d.bn)} বুলি-কার্ড বানান
          </Link>
          <Link href={jelaPath(d.slug)} className="py-1.5 text-center text-[#d6cfe6] hover:text-white">
            {d.cards ? "অন্যদের কার্ড দেখুন" : `${possessive(d.bn)} পাতা দেখুন`}
          </Link>
        </>
      ) : (
        <>
          <p className="text-meta text-[#d6cfe6]">{possessive(d.bn)} বুলির কার্ড এখনো খোলেনি। খুললেই জানাবো: Place &amp; Past পেজ ফলো করুন।</p>
          <a href={FACEBOOK_URL} target="_blank" rel="noreferrer" className="grid h-[50px] place-items-center rounded-full border-[1.5px] border-[#FFC65C] font-semibold text-[#FFC65C] hover:bg-white/5">
            ফেসবুকে ফলো করুন, খুললেই জানবেন
          </a>
        </>
      )}
    </div>
  );
}

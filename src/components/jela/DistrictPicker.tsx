"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { track } from "@/lib/analytics";
import { bn, jelaPath } from "@/lib/jela/shared";

type Group = { slug: string; name: string; districts: { slug: string; bn: string; en: string; lists: number; open: boolean }[] };

/*
 * The 64 districts by division, with a search (Bangla or English: "kumilla", "কুমিল্লা") and
 * "আমার কাছাকাছি", which asks the phone for its location once, only when tapped, and never keeps it.
 * `map` (the district map) sits under those two, above the list; it is hidden while searching.
 */
export function DistrictPicker({ groups, map }: { groups: Group[]; map?: ReactNode }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [near, setNear] = useState<{ state: "idle" | "busy" } | { state: "error"; message: string }>({ state: "idle" });
  const query = q.trim().toLowerCase();
  // English spellings people type: Cumilla/Comilla/Kumilla, Chattogram/Chittagong, Jashore/Jessore…
  const loose = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "").replace(/[ck]/g, "k").replace(/[oui]/g, "u").replace(/(.)\1+/g, "$1");
  const matches = (d: Group["districts"][number]) => !query || d.bn.includes(q.trim()) || loose(d.en).includes(loose(query)) || d.slug.includes(query);
  const shown = groups.map((g) => ({ ...g, districts: g.districts.filter(matches) })).filter((g) => g.districts.length);

  function findNear() {
    if (!navigator.geolocation) return setNear({ state: "error", message: "এই ফোনে লোকেশন পাওয়া যাচ্ছে না।" });
    setNear({ state: "busy" });
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const r = await fetch(`/api/jela/near?lat=${pos.coords.latitude.toFixed(3)}&lng=${pos.coords.longitude.toFixed(3)}`).catch(() => null);
        const d = r?.ok ? await r.json().catch(() => null) : null;
        if (!d?.district) return setNear({ state: "error", message: "কাছাকাছি কোনো জেলা পাওয়া যায়নি। তালিকা থেকে বেছে নিন।" });
        track("jela_near", { district: d.district });
        router.push(jelaPath(d.district));
      },
      () => setNear({ state: "error", message: "লোকেশনের অনুমতি পাওয়া যায়নি। তালিকা থেকে বেছে নিন।" }),
      { timeout: 10_000, maximumAge: 600_000 },
    );
  }

  return (
    <div className="mt-5 flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1">
          <span className="sr-only">জেলা খুঁজুন</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="জেলা খুঁজুন (বাংলা বা English)"
            className="h-12 rounded-xl border border-line-strong bg-card px-4 text-body outline-none focus:border-accent focus:ring-4 focus:ring-accent-ring"
          />
        </label>
        <button
          type="button"
          onClick={findNear}
          disabled={near.state === "busy"}
          className="flex h-11 items-center justify-center gap-2 rounded-full bg-accent-soft font-semibold text-accent transition-colors hover:bg-accent-soft-hover disabled:opacity-60"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
          {near.state === "busy" ? "খোঁজা হচ্ছে…" : "আমার কাছাকাছি জেলা"}
        </button>
        <p className="text-center text-micro text-muted">{near.state === "error" ? <span className="text-danger">{near.message}</span> : "লোকেশন একবারই দেখা হয়, কোথাও রাখা হয় না।"}</p>
      </div>

      {!query && map}

      {shown.length === 0 && <p className="text-center text-meta text-muted">এই নামে কোনো জেলা পাওয়া যায়নি।</p>}
      {shown.map((g) => (
        <section key={g.slug} aria-labelledby={`dv-${g.slug}`}>
          <h2 id={`dv-${g.slug}`} className="mb-2 text-meta font-semibold text-muted">
            {g.name} বিভাগ
          </h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {g.districts.map((d) => (
              <li key={d.slug}>
                <Link
                  href={jelaPath(d.slug)}
                  className={`flex min-h-14 flex-col justify-center rounded-xl border px-3 py-2 font-semibold transition-colors ${d.open ? "border-line bg-card hover:border-accent hover:bg-accent-soft" : "border-dashed border-line-strong bg-paper text-ink-2"}`}
                >
                  {d.bn}
                  <span className="text-micro font-normal text-muted">{!d.open ? "শীঘ্রই খুলছে" : d.lists ? `${bn(d.lists)}টি কার্ড` : "প্রথম কার্ড আপনার"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

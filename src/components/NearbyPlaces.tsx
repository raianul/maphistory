"use client";

import { useEffect, useState } from "react";
import type { MapPin } from "@/lib/map-pin";
import { bnDistance, haversine } from "@/lib/format";
import { PlaceLink } from "./PlaceLink";

/** How far a place may be to count as "near" (metres), and how many show. */
const NEAR_M = 15_000;
const MAX = 6;

/**
 * "কাছেই আরও": the closest other places of the same district, as a strip of small cards. Each
 * opens in the map like any place link. Nothing when the district has no others nearby.
 */
export function NearbyPlaces({ district, at, slug }: { district: string; at: { lat: number; lng: number }; slug?: string }) {
  const [pins, setPins] = useState<MapPin[] | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/pins/district/${district}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ pins: MapPin[] }>) : { pins: [] }))
      .then((d) => setPins(d.pins ?? []))
      .catch(() => !ctrl.signal.aborted && setPins([]));
    return () => ctrl.abort();
  }, [district]);
  const near = (pins ?? [])
    .filter((p) => p.slug && p.slug !== slug && !(p.lat === at.lat && p.lng === at.lng))
    .map((p) => ({ p, d: haversine(at, p) }))
    .filter((x) => x.d < NEAR_M)
    .sort((a, b) => a.d - b.d)
    .slice(0, MAX);
  if (!near.length) return null;
  return (
    <section className="mt-8" aria-label="কাছেই আরও">
      <h2 className="text-lead font-bold">কাছেই আরও</h2>
      <ul className="no-scrollbar -mx-5 mt-3 flex snap-x gap-3 overflow-x-auto px-5 pb-1 md:-mx-6 md:px-6">
        {near.map(({ p, d }) => (
          <li key={p.slug} className="w-36 shrink-0 snap-start">
            <PlaceLink slug={p.slug!} source="nearby" className="block overflow-hidden rounded-2xl border border-line bg-card transition-shadow hover:shadow-float">
              {p.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element -- a small outside picture (Commons / YouTube)
                <img src={p.thumb} alt="" loading="lazy" className="h-20 w-full bg-hover object-cover" />
              ) : (
                <span className="block h-20 w-full bg-accent-soft" aria-hidden />
              )}
              <span className="block p-2">
                <span className="line-clamp-2 text-meta leading-snug font-semibold text-ink">{p.label}</span>
                <span className="text-micro text-muted">{bnDistance(d)} দূরে</span>
              </span>
            </PlaceLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

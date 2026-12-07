"use client";

import Link from "next/link";
import { useState } from "react";
import { bn, categoryOf, type JelaCategory } from "@/lib/jela/shared";
import type { RankRow } from "@/lib/jela/rank";

/** "জেলার সেরা": a tab per category, its top picks with how many people chose each. */
export function RankingTabs({ categories }: { categories: Partial<Record<JelaCategory, RankRow[]>> }) {
  const keys = Object.keys(categories) as JelaCategory[];
  const [tab, setTab] = useState(keys[0]);
  const rows = categories[tab] ?? [];
  const max = rows[0]?.points ?? 1;
  return (
    <div>
      <div role="tablist" aria-label="বিষয়" className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={k === tab}
            onClick={() => setTab(k)}
            className={`h-9 shrink-0 rounded-full border px-3.5 text-meta ${k === tab ? "border-accent bg-accent-soft font-semibold text-accent" : "border-line-strong bg-card text-ink-2"}`}
          >
            {categoryOf(k)!.short}
          </button>
        ))}
      </div>
      <ol role="tabpanel" className="mt-3 grid gap-3">
        {rows.map((r, i) => (
          <li key={r.name} className="flex flex-col gap-1">
            <div className="flex items-baseline gap-2">
              <span className="w-5 shrink-0 font-bold text-[#b27a10]">{bn(i + 1)}</span>
              {r.place ? (
                <Link href={`/place/${r.place}`} className="min-w-0 flex-1 font-semibold underline decoration-line-strong underline-offset-4 hover:text-accent">
                  {r.name}
                </Link>
              ) : (
                <span className="min-w-0 flex-1 font-semibold">{r.name}</span>
              )}
              <span className="shrink-0 text-micro text-muted">{bn(r.lists)} জন</span>
            </div>
            <div className="ms-7 h-1.5 rounded-full bg-line">
              <div className="h-1.5 rounded-full bg-[#FFC65C]" style={{ width: `${Math.max(6, Math.round((100 * r.points) / max))}%` }} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

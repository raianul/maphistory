"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { track } from "@/lib/analytics";
import { ListActions } from "./ListActions";
import { cardPath, categoryOf, topTitle, type JelaCategory } from "@/lib/jela/shared";

/*
 * One category, one card ("বাগেরহাটের সেরা ৩টি বুলি"). When the visitor has made cards for more than
 * one category, a switch above it picks which; download, share and the link follow the choice.
 */
export function ListCard({
  id,
  updatedAt,
  initial,
  categories,
  counts,
  alt,
  actions,
  children,
}: {
  id: string;
  updatedAt: string;
  initial: JelaCategory;
  /** The list's filled categories, in order. */
  categories: JelaCategory[];
  counts: Partial<Record<JelaCategory, number>>;
  alt: string;
  actions: Omit<ComponentProps<typeof ListActions>, "card">;
  /** Shown between the card and its actions (the ❤). */
  children?: ReactNode;
}) {
  const [only, setOnly] = useState<JelaCategory>(initial);
  const card = cardPath(id, updatedAt, "post", only);
  const choices = categories.length > 1 ? categories : [];
  return (
    <>
      {choices.length > 0 && (
        <div className="-mx-4 mt-4 overflow-x-auto px-4" role="group" aria-label="কোন কার্ড">
          <div className="flex gap-2">
            {choices.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={only === k}
                onClick={() => {
                  setOnly(k);
                  track("jela_card_switch", { category: k });
                  // The address follows, so a copied or shared link opens this card.
                  window.history.replaceState(null, "", `?c=${k}`);
                }}
                className={`flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-meta ${only === k ? "border-accent bg-accent-soft font-semibold text-accent" : "border-line-strong bg-card text-ink-2"}`}
              >
                <span aria-hidden>{categoryOf(k)!.icon}</span>
                {topTitle(k, counts[k] ?? 3)}
              </button>
            ))}
          </div>
        </div>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- a generated card, shown as is */}
      <img src={card} alt={alt} width={1080} height={1350} className={`mt-3 aspect-[4/5] w-full rounded-2xl shadow-sm ${only === "dialect" ? "bg-[#FFC65C]" : "bg-[#15112A]"}`} />
      {children}
      <ListActions {...actions} url={`${actions.url}?c=${only}`} card={card} category={only} storyCard={only === "dialect" ? cardPath(id, updatedAt, "story", only) : undefined} />
    </>
  );
}

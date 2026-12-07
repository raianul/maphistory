"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { track } from "@/lib/analytics";
import { ListActions } from "./ListActions";
import { cardPath, categoryOf, topTitle, type JelaCategory } from "@/lib/jela/shared";

/*
 * A list's card with a switch above it: the whole list, or one category alone
 * ("বাগেরহাটের সেরা ৩টি বুলি", good for a post of its own). Download and share follow the choice.
 */
export function ListCard({
  id,
  updatedAt,
  categories,
  counts,
  alt,
  actions,
  children,
}: {
  id: string;
  updatedAt: string;
  /** The list's filled categories, in order. */
  categories: JelaCategory[];
  counts: Partial<Record<JelaCategory, number>>;
  alt: string;
  actions: Omit<ComponentProps<typeof ListActions>, "card">;
  /** Shown between the card and its actions (the ❤). */
  children?: ReactNode;
}) {
  const [only, setOnly] = useState<JelaCategory | null>(null);
  const card = cardPath(id, updatedAt, "post", only ?? undefined);
  const choices: (JelaCategory | null)[] = categories.length > 1 ? [null, ...categories] : [];
  return (
    <>
      {choices.length > 0 && (
        <div className="-mx-4 mt-4 overflow-x-auto px-4" role="group" aria-label="কোন কার্ড">
          <div className="flex gap-2">
            {choices.map((k) => (
              <button
                key={k ?? "all"}
                type="button"
                aria-pressed={only === k}
                onClick={() => {
                  setOnly(k);
                  if (k) track("jela_card_single", { category: k });
                }}
                className={`flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-meta ${only === k ? "border-accent bg-accent-soft font-semibold text-accent" : "border-line-strong bg-card text-ink-2"}`}
              >
                {k ? (
                  <>
                    <span aria-hidden>{categoryOf(k)!.icon}</span>
                    {topTitle(k, counts[k] ?? 3)}
                  </>
                ) : (
                  "পুরো তালিকা"
                )}
              </button>
            ))}
          </div>
        </div>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- a generated card, shown as is */}
      <img src={card} alt={alt} width={1080} height={1350} className="mt-3 aspect-[4/5] w-full rounded-2xl bg-[#15112A] shadow-sm" />
      {children}
      <ListActions {...actions} card={card} />
    </>
  );
}

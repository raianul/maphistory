"use client";

import { useState } from "react";
import { track } from "@/lib/analytics";
import { bn } from "@/lib/jela/shared";
import { useTurnstile } from "./Turnstile";

/** ❤ on a list: one per phone, not on one's own list (that shows the count only). */
export function LikeButton({ id, likes: initialLikes, mine: initialMine, own, size = "md" }: { id: string; likes: number; mine: boolean; own: boolean; size?: "sm" | "md" }) {
  const { getToken } = useTurnstile();
  const [likes, setLikes] = useState(initialLikes);
  const [mine, setMine] = useState(initialMine);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const heart = (
    <svg viewBox="0 0 24 24" className={size === "sm" ? "size-5" : "size-6"} fill={mine ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
    </svg>
  );

  if (own) {
    return (
      <span className="flex items-center gap-1 text-meta text-muted" title="নিজের তালিকায় ভোট দেওয়া যায় না">
        {heart}
        {bn(likes)}
      </span>
    );
  }

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    const next = !mine;
    setBusy(true);
    setNote(null);
    // Shown at once; put back if the server says no.
    setMine(next);
    setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
    const token = next ? await getToken() : null;
    const r = await fetch(`/api/jela/lists/${id}/like`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ like: next, token }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) {
      setMine(!next);
      setLikes((n) => Math.max(0, n + (next ? -1 : 1)));
      setNote(d.error ?? "ভোট দেওয়া গেল না");
      return;
    }
    setMine(d.mine);
    setLikes(d.likes);
    if (next) track("jela_like", { list: id });
  }

  return (
    <span className="flex flex-col items-center">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={mine}
        aria-label={mine ? "ভালো লাগা ফিরিয়ে নিন" : "ভালো লেগেছে"}
        className={`flex items-center gap-1 rounded-full font-semibold transition-colors ${size === "sm" ? "h-10 px-2 text-meta" : "h-12 px-4"} ${mine ? "text-[#d0344a]" : "text-ink-2 hover:text-[#d0344a]"}`}
      >
        {heart}
        {bn(likes)}
      </button>
      {note && <span className="text-micro text-danger">{note}</span>}
    </span>
  );
}

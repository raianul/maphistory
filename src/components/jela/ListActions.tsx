"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { track } from "@/lib/analytics";
import { builderPath, jelaPath, possessive, topTitle, type JelaCategory } from "@/lib/jela/shared";
import { siteUrl } from "@/lib/site";

/*
 * Under a list's card: share it (the phone's share sheet: Facebook, WhatsApp, Messenger…), download
 * the card for a post or story, copy the link; for its maker edit and delete; for others "রিপোর্ট".
 */
export function ListActions({
  id,
  district,
  url: path,
  card,
  title,
  mine,
  isPublic,
  category,
  storyCard,
}: {
  id: string;
  district: { slug: string; name: string };
  url: string;
  card: string;
  title: string;
  mine: boolean;
  isPublic: boolean;
  /** The card's category: edit links go to it. */
  category?: JelaCategory;
  /** The card at story size (1080×1920), where there is one. */
  storyCard?: string;
}) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const [reporting, setReporting] = useState<"closed" | "open" | "sent">("closed");
  const [reason, setReason] = useState("");
  const url = siteUrl(path);
  const top = category ? topTitle(category, 3) : "সেরা ৩";
  const text = mine ? `আমার ${possessive(district.name)} ${top} 👇 আপনার জেলার কী?` : `${title}: ${top} 👇`;

  async function share() {
    track("jela_share", { district: district.slug, mine: mine ? 1 : 0 });
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch {
        // cancelled or not allowed: Facebook below
      }
    }
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, "_blank", "noopener,width=640,height=560");
  }

  async function download(which: "post" | "story" = "post") {
    track("jela_download", { district: district.slug, category: category ?? "", size: which });
    setNote("ছবি তৈরি হচ্ছে…");
    const r = await fetch(which === "story" && storyCard ? storyCard : card).catch(() => null);
    if (!r?.ok) return setNote("ছবি তৈরি করা গেল না");
    const blob = await r.blob();
    const file = new File([blob], `placeandpast-${district.slug}-${category ?? "list"}-${which}-${id}.png`, { type: blob.type || "image/png" });
    if (navigator.canShare?.({ files: [file] }) && window.matchMedia("(pointer: coarse)").matches) {
      try {
        // Shared as a picture the card is already in the post: the caption sends people to the home page.
        await navigator.share({ files: [file], title, text: `${text} ${siteUrl("/").replace(/\/$/, "")}` });
        setNote(null);
        return;
      } catch {
        // cancelled: download instead
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    setNote("ছবি ডাউনলোড হয়েছে");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNote("লিংক কপি হয়েছে");
    } catch {
      setNote(url);
    }
  }

  async function remove() {
    if (!confirm("তালিকাটি মুছে ফেলবেন? এটি আর ফেরানো যাবে না।")) return;
    const r = await fetch(`/api/jela/lists/${id}`, { method: "DELETE" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) return setNote(d.error ?? "মোছা গেল না");
    track("jela_delete", { district: district.slug });
    router.push(jelaPath(district.slug));
    router.refresh();
  }

  async function report() {
    const r = await fetch(`/api/jela/lists/${id}/report`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) return setNote(d.error ?? "পাঠানো গেল না");
    setReporting("sent");
  }

  const wa = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
  return (
    <div className="mt-4 flex flex-col gap-2">
      {isPublic && (
        <button type="button" onClick={share} className="h-12 rounded-full bg-accent font-semibold text-on-accent transition-colors hover:bg-accent-hover">
          শেয়ার করুন (ফেসবুক, মেসেঞ্জার…)
        </button>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => download()} className="h-12 rounded-full bg-accent-soft font-semibold text-accent transition-colors hover:bg-accent-soft-hover">
          ছবি ডাউনলোড
        </button>
        {isPublic ? (
          <a href={wa} target="_blank" rel="noreferrer" onClick={() => track("jela_whatsapp", { district: district.slug })} className="grid h-12 place-items-center rounded-full bg-accent-soft font-semibold text-accent hover:bg-accent-soft-hover">
            WhatsApp
          </a>
        ) : (
          <Link href={builderPath(district.slug, category)} className="grid h-12 place-items-center rounded-full bg-accent-soft font-semibold text-accent hover:bg-accent-soft-hover">
            লেখা বদলান
          </Link>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-meta">
        {storyCard && (
          <button type="button" onClick={() => download("story")} className="h-10 text-ink-2 underline hover:text-accent">
            স্টোরির ছবি
          </button>
        )}
        {isPublic && (
          <button type="button" onClick={copy} className="h-10 text-ink-2 underline hover:text-accent">
            লিংক কপি
          </button>
        )}
        {mine && (
          <>
            <Link href={builderPath(district.slug, category)} className="flex h-10 items-center text-ink-2 underline hover:text-accent">
              তালিকা বদলান
            </Link>
            <button type="button" onClick={remove} className="h-10 text-danger underline">
              মুছে ফেলুন
            </button>
          </>
        )}
        {!mine && reporting === "closed" && (
          <button type="button" onClick={() => setReporting("open")} className="h-10 text-muted underline hover:text-ink">
            রিপোর্ট
          </button>
        )}
      </div>
      {note && (
        <p className="text-center text-meta text-muted" role="status">
          {note}
        </p>
      )}
      {reporting === "open" && (
        <form
          className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-3"
          onSubmit={(e) => {
            e.preventDefault();
            report();
          }}
        >
          <label className="flex flex-col gap-1">
            <span className="text-meta font-semibold">কী সমস্যা? (ঐচ্ছিক)</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="যেমন: গালি, রাজনীতি, ভুল জেলা" className="h-11 rounded-xl border border-line-strong px-3 outline-none focus:border-accent" />
          </label>
          <div className="flex gap-2">
            <button type="submit" className="h-11 flex-1 rounded-full bg-accent font-semibold text-on-accent">
              রিপোর্ট পাঠান
            </button>
            <button type="button" onClick={() => setReporting("closed")} className="h-11 rounded-full px-4 text-ink-2">
              বাতিল
            </button>
          </div>
        </form>
      )}
      {reporting === "sent" && <p className="text-center text-meta text-success">ধন্যবাদ, রিপোর্ট পাঠানো হয়েছে।</p>}
    </div>
  );
}

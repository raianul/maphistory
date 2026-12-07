/**
 * "আমার জেলা": visitors' own top-3 lists for their district. The categories, the shape of a list
 * and its checks. Client-safe (the builder and the server both use it).
 */

export const JELA_CATEGORIES = [
  // One category, one card. Which ones visitors can make is an admin setting (বুলি first).
  { key: "place", label: "ঘুরে দেখার জায়গা", short: "জায়গা", noun: "জায়গা", icon: "📍", free: true },
  { key: "dialect", label: "আঞ্চলিক শব্দ বা বুলি", short: "বুলি", noun: "বুলি", icon: "💬", free: true },
  { key: "food", label: "খাবার ও মিষ্টি", short: "খাবার", noun: "খাবার", icon: "🍮", free: true },
  { key: "festival", label: "উৎসব ও মেলা", short: "উৎসব", noun: "উৎসব", icon: "🎉", free: true },
  { key: "craft", label: "হস্তশিল্প ও পণ্য", short: "হস্তশিল্প", noun: "হস্তশিল্প", icon: "🧺", free: true },
  // Historical figures only, from the prepared list: no free text (no living people, no politics).
  { key: "people", label: "ইতিহাসের মানুষ", short: "মানুষ", noun: "ইতিহাসের মানুষ", icon: "📜", free: false },
] as const;

export type JelaCategory = (typeof JELA_CATEGORIES)[number]["key"];
export const CATEGORY_KEYS = JELA_CATEGORIES.map((c) => c.key) as JelaCategory[];
export const categoryOf = (key: string) => JELA_CATEGORIES.find((c) => c.key === key);
export const isCategory = (k: unknown): k is JelaCategory => typeof k === "string" && CATEGORY_KEYS.includes(k as JelaCategory);

/** The categories open when the admin hasn't chosen: বুলি only, for the launch. */
export const DEFAULT_OPEN_CATEGORIES: JelaCategory[] = ["dialect"];
/** "সেরা ৩টি বুলি", "সেরা ২ জন ইতিহাসের মানুষ": a single category card's title. */
export const topTitle = (k: JelaCategory, n: number) => `সেরা ${bn(n)}${k === "people" ? " জন " : "টি "}${categoryOf(k)!.noun}`;

export const PICKS_PER_CATEGORY = 3;
export const FREE_TEXT_MAX = 40;
export const NICKNAME_MAX = 20;
/** Lists a district needs before its "জেলার সেরা" ranking shows (the admin can lower it for launch weeks). */
export const DEFAULT_RANK_THRESHOLD = 10;

/**
 * Which districts of the history map are open (Admin → Settings): null = all of them (the
 * default, so nothing closes until the admin chooses), else these slugs. Not for বুলি: its cards
 * are open in every district.
 */
export type OpenDistricts = string[] | null;
export const districtOpen = (open: OpenDistricts, slug: string) => open === null || open.includes(slug);

/** The district map's page: tap a district, make its card. */
export const BULI_PATH = "/buli";

/**
 * One pick: a suggestion (cid), one of our map places (place), or the visitor's own words (own).
 * `note` is a word's meaning (বুলি), copied from the suggestion when the list is saved.
 */
export type JelaPick = { name: string; cid?: number; place?: string; own?: true; note?: string };

/**
 * A বুলি pick as word and meaning: a suggestion carries its meaning in `note`; a visitor's own
 * words are written "শব্দ = মানে" (or "শব্দ: মানে").
 */
export function wordParts(p: JelaPick): { word: string; meaning: string | null } {
  if (p.note) return { word: p.name, meaning: p.note };
  const m = p.name.match(/^(.+?)\s*[=:–-]\s*(.+)$/);
  return m ? { word: m[1].trim(), meaning: m[2].trim() } : { word: p.name, meaning: null };
}

/** "মানে: কে · উদাহরণ: কেডা আইছে?" → its meaning and example. */
export function buliReason(reason: string): { meaning: string; example: string | null } {
  const [m, ex] = reason.split(/\s+·\s+উদাহরণ\s*[:ঃ]\s*/);
  return { meaning: m.replace(/^\s*মানে\s*[:ঃ]\s*/, "").trim(), example: ex?.replace(/^["“”]+|["“”]+$/g, "").trim() || null };
}

export const buliReasonText = (meaning: string, example: string | null) => `মানে: ${meaning}${example ? ` · উদাহরণ: ${example}` : ""}`;

/** "মানে: কোথায়" → "কোথায়": a suggestion's reason as a meaning. */
export const meaningOf = (reason: string) =>
  reason
    .split(/\s+·\s+উদাহরণ/)[0]
    .replace(/^\s*মানে\s*[:ঃ]\s*/, "")
    .trim();
export type JelaItems = Partial<Record<JelaCategory, JelaPick[]>>;

/** A suggestion to pick from: one of our places in the district, or an AI-prepared one. */
export type JelaCandidate = { id?: number; category: JelaCategory; name: string; reason: string; place?: string; source?: string; origin: "place" | "ai" | "visitor" };

export type JelaStatus = "public" | "private" | "hidden";

/** A saved list as pages show it. */
export type JelaList = {
  id: string;
  district: string;
  nickname: string | null;
  items: JelaItems;
  status: JelaStatus;
  team: boolean;
  created_at: string;
  updated_at: string;
};

/** Text as it is stored: trimmed, single spaces, no control characters. */
export const cleanText = (s: string) =>
  s
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f​⁠﻿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Categories with at least one pick, in the fixed order. */
export const filledCategories = (items: JelaItems) => CATEGORY_KEYS.filter((k) => (items[k]?.length ?? 0) > 0);

/**
 * A list sent by the builder, checked for shape only (which suggestions and places exist is checked
 * on the server, and so is which categories are open): known categories, 1–3 picks each, at least one
 * category, text within limits, no
 * pick twice in a category, no free text for people.
 */
export function parseItems(raw: unknown): { ok: true; items: JelaItems } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "তালিকা পড়া গেল না।" };
  const items: JelaItems = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isCategory(key)) return { ok: false, error: "অজানা বিষয়।" };
    if (!Array.isArray(value)) return { ok: false, error: "তালিকা পড়া গেল না।" };
    if (value.length === 0) continue;
    if (value.length > PICKS_PER_CATEGORY) return { ok: false, error: `প্রতিটি বিষয়ে সর্বোচ্চ ${bn(PICKS_PER_CATEGORY)}টি।` };
    const picks: JelaPick[] = [];
    for (const p of value) {
      if (!p || typeof p !== "object") return { ok: false, error: "তালিকা পড়া গেল না।" };
      const { name, cid, place, own } = p as Record<string, unknown>;
      const text = typeof name === "string" ? cleanText(name) : "";
      if (!text) return { ok: false, error: "খালি নাম চলবে না।" };
      if (own === true) {
        if (!categoryOf(key)?.free) return { ok: false, error: "ইতিহাসের মানুষ শুধু তালিকা থেকে বাছুন।" };
        if ([...text].length > FREE_TEXT_MAX) return { ok: false, error: `নিজের লেখা সর্বোচ্চ ${bn(FREE_TEXT_MAX)} অক্ষর।` };
        picks.push({ name: text, own: true });
      } else if (typeof cid === "number" && Number.isInteger(cid) && cid > 0) {
        picks.push({ name: text.slice(0, 60), cid });
      } else if (typeof place === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(place) && place.length <= 80) {
        picks.push({ name: text.slice(0, 60), place });
      } else return { ok: false, error: "তালিকা পড়া গেল না।" };
    }
    const seen = new Set(picks.map((p) => p.name.toLowerCase()));
    if (seen.size !== picks.length) return { ok: false, error: "একই জিনিস দুবার বাছা হয়েছে।" };
    items[key] = picks;
  }
  if (!filledCategories(items).length) return { ok: false, error: "অন্তত একটি বাছুন।" };
  return { ok: true, items };
}

/** A nickname as stored (null when empty), or an error. */
export function parseNickname(raw: unknown): { ok: true; nickname: string | null } | { ok: false; error: string } {
  if (raw == null || raw === "") return { ok: true, nickname: null };
  if (typeof raw !== "string") return { ok: false, error: "নাম পড়া গেল না।" };
  const n = cleanText(raw);
  if ([...n].length > NICKNAME_MAX) return { ok: false, error: `নাম সর্বোচ্চ ${bn(NICKNAME_MAX)} অক্ষর।` };
  return { ok: true, nickname: n || null };
}

export const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });

/** "রাকিব" → "রাকিবের", "সুমি" → "সুমির", "Rakib" → "Rakib-এর". */
export function possessive(name: string): string {
  const last = name.trim().slice(-1);
  if (/[ক-হড়-য়ৎং]/.test(last)) return `${name}ের`;
  if (/[অ-ঔা-ৌ]/.test(last)) return `${name}র`;
  return `${name}-এর`;
}

/** "কুমিল্লা" → "কুমিল্লার" (district names end in a vowel sign or a consonant). */
export const ofPlace = possessive;

/** The list's page and its pages' addresses. */
export const jelaPath = (district: string) => `/jela/${district}`;
export const builderPath = (district: string, category?: JelaCategory) => `/jela/${district}/banan${category ? `?c=${category}` : ""}`;
export const listPath = (district: string, id: string, category?: JelaCategory) => `/jela/${district}/list/${id}${category ? `?c=${category}` : ""}`;
export const cardPath = (id: string, updatedAt: string, format?: "post" | "story", only?: JelaCategory) =>
  `/og/jela/${id}?v=${Date.parse(updatedAt).toString(36)}${format ? `&format=${format}` : ""}${only ? `&only=${only}` : ""}`;

/** A list's id: 8 lowercase letters and digits. */
export const isListId = (s: string) => /^[a-z0-9]{8}$/.test(s);

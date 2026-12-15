/**
 * মুক্তিযুদ্ধের মানচিত্র (/1971): the filter chips, marker colours and month strip, and how a
 * 1971 event or place gets its kind. Client-safe (no database): the page and its tests share it.
 */
import { MONTHS_BN } from "./events/days";
import type { MapKind } from "./events/schema";

export type { MapKind };

/** One marker's story on the /1971 map (an event, or a 1971 place). */
export type Item1971 = {
  /** "e:<slug>" or "p:<slug>": unique across events and places. */
  id: string;
  type: "event" | "place";
  slug: string;
  title: string;
  /** null: shown under সব only, in grey. */
  kind: MapKind | null;
  lat: number;
  lng: number;
  /** More markers for the same story (an operation in several places). */
  extra: { name: string; lat: number; lng: number }[];
  /** 3–12, when the month is known (events); null for places. */
  month: number | null;
  /** For sorting within the year: month * 100 + day (0 when unknown). */
  order: number;
  /** As shown: date_label, else "২৫ মার্চ ১৯৭১"; places: null. */
  date: string | null;
  /** District or town, in Bangla. */
  where: string | null;
  summary: string | null;
  /** A few lines of the story (clipped). */
  story: string | null;
  sources: { title: string; url: string | null }[];
  /** Written with AI help and not yet checked by a person against its sources. */
  ai: boolean;
  /** Its own page: /event/<slug> or /place/<slug>; null when it has none (a draft preview). */
  href: string | null;
};

// ── Filter chips ────────────────────────────────────────────────────────────────────────

export const FILTERS = [
  { id: "sob", param: null, bn: "সব", kinds: null },
  { id: "juddho", param: "juddho", bn: "যুদ্ধ", kinds: ["battle", "resistance"] },
  { id: "gonohotta", param: "gonohotta", bn: "গণহত্যা", kinds: ["massacre"] },
  { id: "birsreshtho", param: "birsreshtho", bn: "বীরশ্রেষ্ঠ", kinds: ["birsreshtho"] },
  { id: "mukto", param: "mukto", bn: "মুক্ত দিবস", kinds: ["liberation"] },
] as const satisfies readonly { id: string; param: string | null; bn: string; kinds: readonly MapKind[] | null }[];

export type FilterId = (typeof FILTERS)[number]["id"];

/** The chip a URL's ?f= names; anything else (or nothing) is সব. */
export function parseFilter(f: unknown): FilterId {
  const v = Array.isArray(f) ? f[0] : f;
  return FILTERS.find((x) => x.param !== null && x.param === v)?.id ?? "sob";
}

/** The ?f= value for a chip (null for সব). */
export const filterParam = (id: FilterId): string | null => FILTERS.find((x) => x.id === id)!.param;

/** Whether a story shows under a chip: সব shows everything (turning points, memorials and unset too). */
export function inFilter(kind: MapKind | null, id: FilterId): boolean {
  const kinds = FILTERS.find((x) => x.id === id)!.kinds as readonly MapKind[] | null;
  return kinds === null || (kind !== null && kinds.includes(kind));
}

// ── Month strip ─────────────────────────────────────────────────────────────────────────

/** মার্চ … ডিসেম্বর (the war's months). */
export const MONTHS_1971 = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => ({ month: m, bn: MONTHS_BN[m - 1] }));

/** The month a URL's ?m= names (3–12), else null (every month). */
export function parseMonth(m: unknown): number | null {
  const v = Number(Array.isArray(m) ? m[0] : m);
  return Number.isInteger(v) && v >= 3 && v <= 12 ? v : null;
}

/** What the map shows for a chip and a month. A month hides the stories with no month (the places). */
export function visibleItems(items: Item1971[], f: FilterId, month: number | null): Item1971[] {
  return items.filter((i) => inFilter(i.kind, f) && (month === null || i.month === month));
}

/** Each chip's count for the chosen month, so a chip never promises what isn't there. */
export function filterCounts(items: Item1971[], month: number | null): Record<FilterId, number> {
  const counts = Object.fromEntries(FILTERS.map((x) => [x.id, 0])) as Record<FilterId, number>;
  for (const i of items) {
    if (month !== null && i.month !== month) continue;
    for (const x of FILTERS) {
      // বীরশ্রেষ্ঠ counts the heroes (there are seven), not their tombs: a tomb is the same
      // hero again, so it shows on the map and in the list but adds nothing to the chip.
      if (x.id === "birsreshtho" && i.type === "place") continue;
      if (inFilter(i.kind, x.id)) counts[x.id]++;
    }
  }
  return counts;
}

/** Each month's count under a chip. */
export function monthCounts(items: Item1971[], f: FilterId): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const i of items) if (i.month !== null && inFilter(i.kind, f)) counts[i.month] = (counts[i.month] ?? 0) + 1;
  return counts;
}

// ── The list ────────────────────────────────────────────────────────────────────────────

/** One heading of the list and its stories. */
export type ListSection = { id: string; title: string; items: Item1971[] };

/**
 * The list beside (or under) the map: the dated events by date, one section per month (মার্চ …
 * ডিসেম্বর), then the places with no date (স্মৃতিস্থান) and any event whose month is unknown.
 */
export function listSections(items: Item1971[]): ListSection[] {
  const dated = items.filter((i) => i.month !== null).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, "bn"));
  const sections: ListSection[] = [];
  for (const i of dated) {
    const id = `m${i.month}`;
    const last = sections.at(-1);
    if (last?.id === id) last.items.push(i);
    else sections.push({ id, title: MONTHS_BN[i.month! - 1], items: [i] });
  }
  const places = items.filter((i) => i.month === null && i.type === "place");
  if (places.length) sections.push({ id: "places", title: "স্মৃতিস্থান", items: places });
  const undated = items.filter((i) => i.month === null && i.type === "event");
  if (undated.length) sections.push({ id: "undated", title: "তারিখ জানা নেই", items: undated });
  return sections;
}

// ── Colours ─────────────────────────────────────────────────────────────────────────────

/** Marker colours (white ring around each; all ≥ 3:1 against the light base map). */
export const KIND_COLOR: Record<MapKind | "none", string> = {
  battle: "#2e7d32",
  resistance: "#2e7d32",
  massacre: "#8f1d2c",
  birsreshtho: "#b8860b",
  liberation: "#1f5fa8",
  turning: "#5b4b8a",
  memorial: "#5f6b78",
  none: "#5f6b78",
};

export const KIND_BN: Record<MapKind, string> = {
  battle: "যুদ্ধ",
  resistance: "প্রতিরোধ",
  massacre: "গণহত্যা",
  birsreshtho: "বীরশ্রেষ্ঠ",
  liberation: "মুক্ত দিবস",
  turning: "গুরুত্বপূর্ণ মোড়",
  memorial: "স্মৃতিস্থল",
};

/** A chip's colour (সব has none). */
export const FILTER_COLOR: Record<FilterId, string | null> = {
  sob: null,
  juddho: KIND_COLOR.battle,
  gonohotta: KIND_COLOR.massacre,
  birsreshtho: KIND_COLOR.birsreshtho,
  mukto: KIND_COLOR.liberation,
};

// ── Kinds of stories with none set ───────────────────────────────────────────────────────

/**
 * An event saved before map_kind existed (or left empty): its kind guessed from its title and
 * slug. Null when nothing fits; the editor can always set it in the admin.
 */
export function guessEventKind(title: string, slug = ""): MapKind | null {
  const t = `${title} ${slug}`;
  if (/বীরশ্রেষ্ঠ|birsreshtho|bir-sreshtho/i.test(t)) return "birsreshtho";
  if (/শত্রুমুক্ত|শত্রু মুক্ত|মুক্ত দিবস|হানাদারমুক্ত|liberation-of|liberation-day|শহর দখল|পরাজয়|পতন|defeat-of|fall-of/i.test(t)) return "liberation";
  if (/গণহত্যা|হত্যাযজ্ঞ|হত্যাকাণ্ড|হত্যা|অপহরণ|বধ্যভূমি|massacre|genocide|killing|abduction|murder/i.test(t)) return "massacre";
  if (/(?<!মুক্তি)যুদ্ধ|battle|airdrop|এয়ারড্রপ|বিমান হামলা|attack/i.test(t)) return "battle";
  if (/আত্মসমর্পণ|বিজয়|victory|surrender/i.test(t)) return "turning";
  return null;
}

/** 1971 places whose name doesn't say what they are. */
const PLACE_KIND_BY_SLUG: Record<string, MapKind> = {
  // The first armed resistance, Joydebpur, 19 March 1971.
  "jagrata-chourangi": "battle",
  // Built on the Gollamari killing field.
  "gollamari-martyrs-memorial": "massacre",
  // A monument by the bridge, not a battlefield ("যুদ্ধ স্মৃতি" in মুক্তিযুদ্ধ স্মৃতিস্তম্ভ misleads).
  "samaddar-bridge-war-of-liberation-monument": "memorial",
  // A killing field's memorial ("স্মৃতিসৌধ" alone would say memorial).
  "shahid-sagar": "massacre",
};

/** Places whose history begins in 1971 but that are not war sites: kept off the /1971 map. */
const NOT_WAR_PLACES = new Set(["khan-jahan-ali-bridge"]);

/**
 * 1971 memorials whose story begins in another year (the plan, the mill, the town before the war):
 * on the /1971 map anyway.
 */
const WAR_PLACES_ANY_YEAR = new Set([
  // জাতীয় স্মৃতিসৌধ, Savar: planned 1972, built 1979–82, for the martyrs of 1971.
  "national-martyrs-monument",
  // ৩০ গোডাউন বধ্যভূমি স্মৃতিস্তম্ভ, Barishal: a 1971 killing field (its story starts in 1947).
  "30-godown-genocide-monument",
  // শহীদ সাগর, Natore: the North Bengal Sugar Mill pond, the Gopalpur massacre of 5 May 1971.
  "shahid-sagar",
]);

/** Whether a place whose history doesn't begin in 1971 is a 1971 memorial all the same. */
export const isWarPlaceAnyYear = (slug: string): boolean => WAR_PLACES_ANY_YEAR.has(slug);

/** Whether a 1971 place belongs on the /1971 map. */
export function isWarPlace(slug: string): boolean {
  return !NOT_WAR_PLACES.has(slug);
}

/**
 * A 1971 place's kind, from its name and what it is: killing fields → massacre, battlefields →
 * battle, Bir Sreshtho tombs → birsreshtho, everything else → memorial.
 */
export function placeKind(slug: string, name: string, what = ""): MapKind {
  if (PLACE_KIND_BY_SLUG[slug]) return PLACE_KIND_BY_SLUG[slug];
  const t = `${name} ${what}`;
  if (/বীরশ্রেষ্ঠ/.test(t)) return "birsreshtho";
  if (/বধ্যভূমি|গণহত্যা|গণকবর|killing|mass-grave|genocide/i.test(`${t} ${slug}`)) return "massacre";
  if (/যুদ্ধক্ষেত্র|রণক্ষেত্র|রণাঙ্গন|যুদ্ধ স্মৃতি|battle/i.test(`${t} ${slug}`)) return "battle";
  return "memorial";
}

// ── Dates ───────────────────────────────────────────────────────────────────────────────

const bn = (n: number) => new Intl.NumberFormat("bn-BD", { useGrouping: false }).format(n);

/** "২৫ মার্চ ১৯৭১" (or the event's own date_label). */
export function date1971(e: { date_label?: string | null; event_year?: number | null; event_month?: number | null; event_day?: number | null }): string | null {
  if (e.date_label) return e.date_label;
  if (!e.event_month) return e.event_year ? bn(e.event_year) : null;
  const y = e.event_year ? ` ${bn(e.event_year)}` : "";
  return `${e.event_day ? `${bn(e.event_day)} ` : ""}${MONTHS_BN[e.event_month - 1]}${y}`;
}

/** A Bangla number (for chip counts). */
export const bnCount = bn;

/** Clips a story to about `max` characters at a sentence or word end. */
export function clipStory(text: string | null | undefined, max = 420): string | null {
  const t = text?.trim();
  if (!t) return null;
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf("।"), cut.lastIndexOf(". "));
  return end > max * 0.5 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

export const MAP1971_PATH = "/1971";

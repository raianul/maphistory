// Client-safe: the eras of "সময়ের মানচিত্র" (the time map), and which era a year falls in.

export type TimeEraId = "ancient" | "sultanate" | "mughal" | "british" | "pakistan" | "y1971" | "bangladesh";

/** In order; each year belongs to exactly one (from and to inclusive). Colours follow the site's era colours. */
export const TIME_ERAS: { id: TimeEraId; bn: string; range: string; from: number; to: number; hex: string; soft: string; text: string }[] = [
  { id: "ancient", bn: "প্রাচীন", range: "১২০৪-এর আগে", from: -5000, to: 1203, hex: "#a0522d", soft: "#f6ece6", text: "#6e3a1f" },
  { id: "sultanate", bn: "সুলতানি", range: "১২০৪–১৫৭৬", from: 1204, to: 1575, hex: "#2e7d6b", soft: "#e6f1ee", text: "#1f5a4c" },
  { id: "mughal", bn: "মুঘল", range: "১৫৭৬–১৭৫৭", from: 1576, to: 1756, hex: "#a8741a", soft: "#f5eddd", text: "#74500f" },
  { id: "british", bn: "ব্রিটিশ", range: "১৭৫৭–১৯৪৭", from: 1757, to: 1946, hex: "#6b5b95", soft: "#efedf5", text: "#4b3f6d" },
  { id: "pakistan", bn: "পাকিস্তান", range: "১৯৪৭–১৯৭১", from: 1947, to: 1970, hex: "#3f6f8a", soft: "#e5eef3", text: "#2c5266" },
  { id: "y1971", bn: "১৯৭১", range: "মুক্তিযুদ্ধের বছর", from: 1971, to: 1971, hex: "#8f2638", soft: "#f4e3e6", text: "#8f2638" },
  { id: "bangladesh", bn: "বাংলাদেশ", range: "১৯৭২–বর্তমান", from: 1972, to: 2100, hex: "#b8324b", soft: "#f6e5e8", text: "#8e2539" },
];

export const isTimeEra = (v: unknown): v is TimeEraId => TIME_ERAS.some((e) => e.id === v);
export const getTimeEra = (id: TimeEraId) => TIME_ERAS.find((e) => e.id === id)!;

/** The era a year falls in. */
export function eraOf(year: number): TimeEraId {
  return (TIME_ERAS.find((e) => year >= e.from && year <= e.to) ?? TIME_ERAS[TIME_ERAS.length - 1]).id;
}

/** One place or event on the time map. */
export type TimeItem = {
  kind: "place" | "event";
  slug: string;
  name: string;
  /** A place: the year its history begins (its first period); an event: its year. */
  year: number;
  lat: number;
  lng: number;
  /** An event's date as shown, e.g. "২৫ মার্চ ১৯৭১". */
  date?: string;
};

export type TimeShow = "both" | "place" | "event";
export type TimeSel = { era: TimeEraId; decade: number | null };

/** The years a selection covers (a decade, else its whole era). */
export function timeRange(sel: TimeSel): [number, number] {
  if (sel.decade !== null) return [sel.decade, sel.decade + 9];
  const e = getTimeEra(sel.era);
  return [e.from, e.to];
}

/** What the map and the list show for a selection. */
export function itemsIn(items: TimeItem[], sel: TimeSel, show: TimeShow): TimeItem[] {
  const [from, to] = timeRange(sel);
  return items.filter((i) => i.year >= from && i.year <= to && (show === "both" || i.kind === show));
}

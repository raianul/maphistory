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
  /** An event's month (1–12), when known: for a single year's month by month view (১৯৭১). */
  month?: number;
};

export type TimeShow = "both" | "place" | "event";
/** The chosen time: an era, a decade in it, or (a one-year era like ১৯৭১) a month. */
export type TimeSel = { era: TimeEraId; decade: number | null; month?: number | null };

/** An era that is a single year (১৯৭১): it goes month by month instead of by decade. */
export const isYearEra = (era: TimeEraId) => getTimeEra(era).from === getTimeEra(era).to;

/** The years a selection covers (a decade, else its whole era). */
export function timeRange(sel: TimeSel): [number, number] {
  const e = getTimeEra(sel.era);
  // A decade never reaches past its era (পাকিস্তান's "১৯৭০-এর দশক" is 1970 alone, not ১৯৭১).
  if (sel.decade !== null) return [Math.max(sel.decade, e.from), Math.min(sel.decade + 9, e.to)];
  return [e.from, e.to];
}

/** What the map and the list show for a selection. */
export function itemsIn(items: TimeItem[], sel: TimeSel, show: TimeShow): TimeItem[] {
  const [from, to] = timeRange(sel);
  const month = sel.month ?? null;
  return items.filter((i) => i.year >= from && i.year <= to && (show === "both" || i.kind === show) && (month === null || i.month === month));
}

/** The decades an era's slider covers (the oldest era starts at its oldest item); null for a one-year era. */
export function decadesOf(era: TimeEraId, items: TimeItem[]): [number, number] | null {
  const e = getTimeEra(era);
  if (e.to - e.from < 20) return null;
  const inEra = items.filter((i) => i.year >= e.from && i.year <= e.to).map((i) => i.year);
  const from = Math.floor((era === "ancient" && inEra.length ? Math.min(...inEra) : e.from) / 10) * 10;
  const to = Math.floor(Math.min(e.to, new Date().getFullYear()) / 10) * 10;
  return [from, to];
}

/**
 * ▶'s next stop after `sel`: the next decade that has something to show (into the next eras), or in
 * a one-year era the next month with something; null at the end of history.
 */
export function nextStop(sel: TimeSel, items: TimeItem[], show: TimeShow): TimeSel | null {
  const shown = items.filter((i) => show === "both" || i.kind === show);
  const startEra = TIME_ERAS.findIndex((e) => e.id === sel.era);
  for (let k = startEra; k < TIME_ERAS.length; k++) {
    const era = TIME_ERAS[k];
    if (isYearEra(era.id)) {
      const after = k === startEra ? (sel.month ?? 0) : 0;
      for (let m = after + 1; m <= 12; m++) if (shown.some((i) => i.year === era.from && i.month === m)) return { era: era.id, decade: null, month: m };
      // Nothing by month (or no months known) and not yet here: the year as a whole.
      if (k !== startEra && shown.some((i) => i.year === era.from)) return { era: era.id, decade: null, month: null };
      continue;
    }
    const range = decadesOf(era.id, items);
    if (!range) continue;
    const after = k === startEra && sel.decade !== null ? sel.decade : range[0] - 10;
    for (let d = after + 10; d <= range[1]; d += 10) {
      const [from, to] = timeRange({ era: era.id, decade: d });
      if (shown.some((i) => i.year >= from && i.year <= to)) return { era: era.id, decade: d };
    }
  }
  return null;
}

/** An item's label on its pin and in the list: its year, or in a one-year era (১৯৭১) its day and month ("৭ মার্চ") when known. */
export function timeLabel(i: TimeItem, sel: TimeSel | null): string {
  if (sel && isYearEra(sel.era) && i.date) {
    const day = i.date.replace(/\s*[০-৯0-9]{4}\s*$/, "").trim();
    if (day) return day;
  }
  const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });
  return i.year < 0 ? `খ্রি.পূ. ${bn(-i.year)}` : bn(i.year);
}

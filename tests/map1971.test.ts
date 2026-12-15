import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_FLAGS } from "../src/lib/feature-list";
import { EventFields } from "../src/lib/events/schema";
import { clipStory, date1971, filterCounts, filterParam, guessEventKind, inFilter, monthCounts, parseFilter, parseMonth, isWarPlace, isWarPlaceAnyYear, listSections, placeKind, visibleItems, type Item1971 } from "../src/lib/map1971";
import { toImportRow, toImportRows } from "../src/lib/map1971-import";

const item = (id: string, kind: Item1971["kind"], month: number | null): Item1971 => ({
  id,
  type: month === null ? "place" : "event",
  slug: id,
  title: id,
  kind,
  lat: 23.7,
  lng: 90.4,
  extra: [],
  month,
  order: (month ?? 0) * 100,
  date: null,
  where: null,
  summary: null,
  story: null,
  sources: [],
  ai: true,
  href: null,
});

const ITEMS = [
  item("searchlight", "massacre", 3),
  item("rajarbagh", "resistance", 3),
  item("kalurghat", "turning", 3),
  item("kumira", "battle", 3),
  item("rouf", "birsreshtho", 4),
  item("rouf-tomb", "birsreshtho", null),
  item("jashore", "liberation", 12),
  item("victory", null, 12),
  item("rayer-bazar", "massacre", null),
  item("shabash", "memorial", null),
];

describe("/1971 filter chips", () => {
  it("reads ?f= and falls back to সব", () => {
    expect(parseFilter("juddho")).toBe("juddho");
    expect(parseFilter("gonohotta")).toBe("gonohotta");
    expect(parseFilter("birsreshtho")).toBe("birsreshtho");
    expect(parseFilter("mukto")).toBe("mukto");
    expect(parseFilter(["mukto", "x"])).toBe("mukto");
    expect(parseFilter("sob")).toBe("sob");
    expect(parseFilter(undefined)).toBe("sob");
    expect(parseFilter("anything")).toBe("sob");
    expect(filterParam("sob")).toBeNull();
    expect(filterParam("gonohotta")).toBe("gonohotta");
  });

  it("যুদ্ধ is battle + resistance; turning, memorial and unset only under সব", () => {
    expect(inFilter("battle", "juddho")).toBe(true);
    expect(inFilter("resistance", "juddho")).toBe(true);
    expect(inFilter("massacre", "juddho")).toBe(false);
    for (const k of ["turning", "memorial", null] as const) {
      expect(inFilter(k, "sob")).toBe(true);
      for (const f of ["juddho", "gonohotta", "birsreshtho", "mukto"] as const) expect(inFilter(k, f)).toBe(false);
    }
  });

  it("counts each chip, for the chosen month", () => {
    expect(filterCounts(ITEMS, null)).toEqual({ sob: 10, juddho: 2, gonohotta: 2, birsreshtho: 1, mukto: 1 });
    expect(filterCounts(ITEMS, 3)).toEqual({ sob: 4, juddho: 2, gonohotta: 1, birsreshtho: 0, mukto: 0 });
    expect(monthCounts(ITEMS, "sob")).toEqual({ 3: 4, 4: 1, 12: 2 });
    expect(monthCounts(ITEMS, "gonohotta")).toEqual({ 3: 1 });
  });

  it("combines the chip with the month; a month hides the places (no month)", () => {
    expect(visibleItems(ITEMS, "gonohotta", null).map((i) => i.id)).toEqual(["searchlight", "rayer-bazar"]);
    expect(visibleItems(ITEMS, "gonohotta", 3).map((i) => i.id)).toEqual(["searchlight"]);
    expect(visibleItems(ITEMS, "sob", 12).map((i) => i.id)).toEqual(["jashore", "victory"]);
    expect(visibleItems(ITEMS, "mukto", 4)).toEqual([]);
  });

  it("reads ?m= as a war month only", () => {
    expect(parseMonth("12")).toBe(12);
    expect(parseMonth("3")).toBe(3);
    expect(parseMonth("2")).toBeNull();
    expect(parseMonth("13")).toBeNull();
    expect(parseMonth("x")).toBeNull();
    expect(parseMonth(undefined)).toBeNull();
  });
});

describe("/1971 kinds", () => {
  it("guesses the kind of events saved before map_kind", () => {
    expect(guessEventKind("বীরশ্রেষ্ঠ মোহাম্মদ রুহুল আমিন", "mohammad-ruhul-amin-1971-ng5t")).toBe("birsreshtho");
    expect(guessEventKind("কোটালীপাড়া শত্রুমুক্তকরণ", "liberation-of-kotalipara-1971-6fsh")).toBe("liberation");
    expect(guessEventKind("নীলফামারী জেলা শত্রু মুক্ত হয়")).toBe("liberation");
    expect(guessEventKind("আজমিরিগঞ্জের যুদ্ধ", "battle-of-ajmiriganj-1971-c3ve")).toBe("battle");
    expect(guessEventKind("টাঙ্গাইল এয়ারড্রপ", "tangail-airdrop-1971-71sv")).toBe("battle");
    expect(guessEventKind("সাংবাদিক নিজাম উদ্দীন আহমেদকে অপহরণ ও হত্যা")).toBe("massacre");
    expect(guessEventKind("পাকিস্তানি বাহিনীর আত্মসমর্পণ ও বিজয় অর্জন", "victory-day-1971")).toBe("turning");
    expect(guessEventKind("মুক্তিযুদ্ধের সহায়ক শরীফ ইমামের মৃত্যু", "death-of-sharif-imam-1971-tqu5")).toBeNull();
  });

  it("gives each 1971 place a kind from its name", () => {
    expect(placeKind("rayer-bazar-killing-ground-memorial", "রায়েরবাজার বধ্যভূমি স্মৃতিসৌধ")).toBe("massacre");
    expect(placeKind("chuknagar-genocide-memorial", "চুকনগর গণহত্যা স্মৃতিসৌধ")).toBe("massacre");
    expect(placeKind("golaidanga-battlefield", "গোলাইডাঙ্গা যুদ্ধক্ষেত্র")).toBe("battle");
    expect(placeKind("shiromoni-battle-memorial", "শিরোমণি যুদ্ধ স্মৃতিসৌধ", "স্মৃতিসৌধ ও ঐতিহাসিক রণক্ষেত্র")).toBe("battle");
    expect(placeKind("tomb-of-birsreshtho-ruhul-amin", "বীরশ্রেষ্ঠ রুহুল আমিনের মাজার")).toBe("birsreshtho");
    expect(placeKind("jagrata-chourangi", "জাগ্রত চৌরঙ্গী", "ভাস্কর্য")).toBe("battle");
    expect(placeKind("gollamari-martyrs-memorial", "গল্লামারী শহীদ স্মৃতিসৌধ")).toBe("massacre");
    expect(placeKind("mujibnagar-complex-and-memorial", "মুজিবনগর স্মৃতিসৌধ")).toBe("memorial");
    expect(placeKind("samaddar-bridge-war-of-liberation-monument", "সমদ্দার সেতু মুক্তিযুদ্ধ স্মৃতিস্তম্ভ", "স্মৃতিস্তম্ভ")).toBe("memorial");
  });

  it("keeps 1971 places that are not war sites off the map", () => {
    expect(isWarPlace("khan-jahan-ali-bridge")).toBe(false);
    expect(isWarPlace("jalladkhana-killing-field")).toBe(true);
  });

  it("writes the date in Bangla, or the event's own label", () => {
    expect(date1971({ event_year: 1971, event_month: 3, event_day: 25 })).toBe("২৫ মার্চ ১৯৭১");
    expect(date1971({ event_year: 1971, event_month: 12 })).toBe("ডিসেম্বর ১৯৭১");
    expect(date1971({ event_year: 1971, event_month: 8, event_day: 16, date_label: "১৫–১৬ আগস্ট ১৯৭১" })).toBe("১৫–১৬ আগস্ট ১৯৭১");
  });

  it("clips a long story at a sentence end", () => {
    const s = "প্রথম বাক্য। ".repeat(60);
    const c = clipStory(s, 100)!;
    expect(c.length).toBeLessThanOrEqual(100);
    expect(c.endsWith("।")).toBe(true);
    expect(clipStory("ছোট।")).toBe("ছোট।");
    expect(clipStory("  ")).toBeNull();
  });

  it("keeps the /1971 switch off until it is turned on, and the others on", () => {
    expect(DEFAULT_FLAGS.map1971).toBe(false);
    expect(DEFAULT_FLAGS.map).toBe(true);
    expect(DEFAULT_FLAGS.jela).toBe(true);
  });
});

const RAW = {
  slug: "operation-jackpot-1971",
  title: "অপারেশন জ্যাকপট",
  event_year: 1971,
  event_month: 8,
  event_day: 16,
  date_precision: "day",
  date_label: null,
  recurring: true,
  place_name: "চট্টগ্রাম বন্দর",
  city: "চট্টগ্রাম",
  country: "BD",
  lat: 22.31,
  lng: 91.8,
  category: "liberation",
  kind: "event",
  map_kind: "resistance",
  pin: "approximate",
  date_note: "Some sources say 15 August night.",
  extra_pins: [
    { name: "মোংলা", lat: 22.48, lng: 89.6 },
    { name: "চাঁদপুর", lat: 23.23, lng: 90.65 },
  ],
  summary: "নৌ-কমান্ডোরা একই রাতে কয়েকটি বন্দরে জাহাজ ডোবান।",
  narrative: "…",
  sources: [
    { title: "Operation Jackpot", url: "https://en.wikipedia.org/wiki/Operation_Jackpot", author_or_publisher: "Wikipedia", source_type: "encyclopedia" },
    { title: "Banglapedia", url: "https://en.banglapedia.org/x", author_or_publisher: "Banglapedia", source_type: "encyclopedia" },
  ],
  status: "draft",
  ai_assisted: true,
};

describe("/1971 import mapping", () => {
  it("makes a draft, AI-assisted event with map_kind and extra pins", () => {
    const { event, sources } = toImportRow(RAW);
    expect(event).toMatchObject({
      slug: "operation-jackpot-1971",
      status: "draft",
      ai_assisted: true,
      kind: "event",
      country: "BD",
      recurring: true,
      map_kind: "resistance",
      date_precision: "day",
      extra_pins: RAW.extra_pins,
    });
    // Not database columns: never sent.
    expect(event).not.toHaveProperty("pin");
    expect(event).not.toHaveProperty("date_note");
    expect(event).not.toHaveProperty("category");
    expect(event).not.toHaveProperty("sources");
    // Passes the admin's own checks.
    expect(EventFields.safeParse(event).success).toBe(true);
    expect(sources).toHaveLength(2);
  });

  it("saves sources as unverified AI suggestions in order, with the date note on the first", () => {
    const { sources } = toImportRow(RAW);
    expect(sources.map((s) => [s.position, s.origin, s.verified])).toEqual([
      [0, "ai_suggestion", false],
      [1, "ai_suggestion", false],
    ]);
    expect(sources[0].notes).toBe("Some sources say 15 August night.");
    expect(sources[1].notes).toBeNull();
    expect(sources[0].url).toBe("https://en.wikipedia.org/wiki/Operation_Jackpot");
  });

  it("leaves extra pins empty as null, and refuses bad entries with the slug", () => {
    expect(toImportRow({ ...RAW, extra_pins: [] }).event.extra_pins).toBeNull();
    expect(() => toImportRows([{ ...RAW, map_kind: "war" }])).toThrow(/operation-jackpot-1971: map_kind/);
    expect(() => toImportRows([{ ...RAW, lat: null }])).toThrow(/operation-jackpot-1971/);
    expect(() => toImportRows([RAW, RAW])).toThrow(/appears twice/);
    expect(() => toImportRows({})).toThrow(/array/);
  });

  const file = `${process.env.HOME}/Personal/placeandpast/1971-map/all-events.json`;
  it.skipIf(!existsSync(file))("reads the whole 1971 event set", () => {
    const rows = toImportRows(JSON.parse(readFileSync(file, "utf8")));
    expect(rows.length).toBeGreaterThanOrEqual(49);
    expect(rows.every((r) => r.event.status === "draft" && r.event.ai_assisted && r.event.map_kind)).toBe(true);
  });
});

describe("listSections", () => {
  it("puts dated events first, by month and date, and the places last under স্মৃতিস্থান", () => {
    const dec16 = { ...item("victory", "turning", 12), order: 1216 };
    const dec3 = { ...item("dec3", "battle", 12), order: 1203 };
    const mar = item("searchlight", "massacre", 3);
    const place = item("chourangi", "battle", null);
    const undated = { ...item("nodate", "battle", null), type: "event" as const };
    const s = listSections([place, dec16, undated, mar, dec3]);
    expect(s.map((x) => x.title)).toEqual(["মার্চ", "ডিসেম্বর", "স্মৃতিস্থান", "তারিখ জানা নেই"]);
    expect(s[1].items.map((i) => i.id)).toEqual(["dec3", "victory"]);
    expect(s[2].items.map((i) => i.id)).toEqual(["chourangi"]);
  });

  it("has no empty sections", () => {
    expect(listSections([])).toEqual([]);
    expect(listSections([item("a", "battle", 4)]).map((x) => x.id)).toEqual(["m4"]);
  });
});

describe("1971 memorials from other years", () => {
  it("keeps জাতীয় স্মৃতিসৌধ, ৩০ গোডাউন and শহীদ সাগর on the map", () => {
    expect(isWarPlaceAnyYear("national-martyrs-monument")).toBe(true);
    expect(isWarPlaceAnyYear("30-godown-genocide-monument")).toBe(true);
    expect(isWarPlaceAnyYear("shahid-sagar")).toBe(true);
    expect(isWarPlaceAnyYear("lalbagh-fort")).toBe(false);
    expect(placeKind("national-martyrs-monument", "জাতীয় স্মৃতিসৌধ")).toBe("memorial");
    expect(placeKind("30-godown-genocide-monument", "৩০ গোডাউন বধ্যভূমি স্মৃতিস্তম্ভ")).toBe("massacre");
    expect(placeKind("shahid-sagar", "শহীদ সাগর")).toBe("massacre");
  });
});

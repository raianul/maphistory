import { describe, expect, it } from "vitest";
import { dayCaption, dayCardPath, shorten } from "../src/lib/events/day-post";

const SITE = "https://www.placeandpast.com/";
const ev = (o: Partial<Parameters<typeof dayCaption>[1][number]> = {}) => ({ slug: "s", title: "ঘটনা", year: 1971, summary: null, place_name: null, ...o });

describe("dayCaption", () => {
  it("lists the day's events oldest first, with the day page's link and hashtags", () => {
    const text = dayCaption("12-14", [ev({ slug: "b", title: "পরে", year: 1990 }), ev({ slug: "a", title: "আগে", year: 1971, place_name: "ঢাকা" })], SITE);
    expect(text.startsWith("আজ ১৪ ডিসেম্বর। এই দিনে বাংলাদেশের ইতিহাসে:")).toBe(true);
    expect(text.indexOf("১৯৭১: আগে (ঢাকা)")).toBeLessThan(text.indexOf("১৯৯০: পরে"));
    expect(text).toContain("পুরো গল্প, মানচিত্রে: https://www.placeandpast.com/on-this-day/12-14");
    expect(text).toContain("#আজকের_দিনে");
  });

  it("links one event's own page as well", () => {
    const text = dayCaption("03-26", [ev({ slug: "independence", summary: "স্বাধীনতার ঘোষণা।" })], SITE);
    expect(text).toContain("পুরো গল্প: https://www.placeandpast.com/event/independence");
    expect(text).toContain("এই দিনের সব ঘটনা: https://www.placeandpast.com/on-this-day/03-26");
    expect(text).toContain("স্বাধীনতার ঘোষণা।");
  });

  it("shows at most five and says how many more", () => {
    const text = dayCaption("01-01", Array.from({ length: 7 }, (_, i) => ev({ slug: `e${i}`, year: 1900 + i })), SITE);
    expect(text.match(/📍/g)).toHaveLength(5);
    expect(text).toContain("আরও ২টি ঘটনা পাতায়।");
  });

  it("a day without events points to its page", () => {
    expect(dayCaption("02-29", [], SITE)).toBe("আজ ২৯ ফেব্রুয়ারি। এই দিনে বাংলাদেশের ইতিহাসে কী ঘটেছিল, দেখুন মানচিত্রে:\nhttps://www.placeandpast.com/on-this-day/02-29");
  });

  it("years before Christ read as such", () => {
    expect(dayCaption("05-01", [ev({ year: -300 })], SITE)).toContain("খ্রিস্টপূর্ব ৩০০: ঘটনা");
  });
});

describe("shorten", () => {
  it("keeps short text and cuts long text at a word", () => {
    expect(shorten("  এক   দুই ", 20)).toBe("এক দুই");
    expect(shorten("এক দুই তিন চার পাঁচ ছয়", 14)).toBe("এক দুই তিন…");
  });
});

describe("dayCardPath", () => {
  it("is the post size by default, the link card on request", () => {
    expect(dayCardPath("12-16")).toBe("/og/day/12-16?format=post");
    expect(dayCardPath("12-16", "link")).toBe("/og/day/12-16");
  });
});

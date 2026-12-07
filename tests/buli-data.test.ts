import { describe, expect, it } from "vitest";
import { topWords } from "../src/lib/jela/buli-data";
import { normalizeHome } from "../src/lib/home-page";

describe("বুলি top words", () => {
  const cands = [
    { district: "sylhet", name: "কিতা", reason: "মানে: কী · উদাহরণ: কিতা খবর?" },
    { district: "sylhet", name: "হকল", reason: "মানে: সব" },
    { district: "dhaka", name: "মামা", reason: "মানে: বন্ধু" },
  ];
  it("uses readers' votes first, with the stored meaning", () => {
    const t = topWords(cands, [
      { district: "sylhet", name: "হকল", points: 9 },
      { district: "sylhet", name: "কিতা", points: 3 },
    ]);
    expect(t.get("sylhet")).toEqual({ voted: true, words: [{ name: "হকল", meaning: "সব" }, { name: "কিতা", meaning: "কী" }] });
  });
  it("falls back to the AI's words in order", () => {
    expect(topWords(cands, []).get("dhaka")).toEqual({ voted: false, words: [{ name: "মামা", meaning: "বন্ধু" }] });
  });
});

describe("home page choice", () => {
  it("shows the বুলি page unless the admin picked the map", () => {
    expect(normalizeHome({}).mode).toBe("buli");
    expect(normalizeHome({ mode: "map" }).mode).toBe("map");
    expect(normalizeHome({ mode: "x" }).mode).toBe("buli");
  });
});

import { describe, expect, it } from "vitest";
import { judgePlaces, tripPrompt } from "../src/lib/trip-ai";

const row = (slug: string, label: string) => ({ slug, name_bn: label, lat: 22.67, lng: 89.74, kind: null, label, kind_bn: "মসজিদ", era: "সুলতানি আমল", summary: "একটি পুরোনো মসজিদ।", photo: null });
const places = [row("shat-gombuj", "ষাট গম্বুজ মসজিদ"), row("singair", "সিংড়া মসজিদ"), row("mazar", "খান জাহান আলীর মাজার")];

describe("district trip judgement", () => {
  it("lists every place, numbered, in the prompt", () => {
    const p = tripPrompt("বাগেরহাট", places);
    expect(p).toContain("1. ষাট গম্বুজ মসজিদ (মসজিদ, সুলতানি আমল)");
    expect(p).toContain("3. খান জাহান আলীর মাজার");
  });

  it("reads the AI's answer, fills in what it left out, and numbers the ranks", async () => {
    const answer = '```json\n{"places":[{"id":3,"tier":"must","rank":2,"visit_min":45,"why_bn":"শহরের প্রতিষ্ঠাতার সমাধি"},{"id":1,"tier":"must","rank":1,"visit_min":60,"why_bn":"বিশ্ব ঐতিহ্য"},{"id":9,"tier":"must","rank":1}]}\n```';
    const j = await judgePlaces("বাগেরহাট", places, async () => answer);
    expect(j.map((x) => [x.slug, x.tier, x.rank])).toEqual([
      ["shat-gombuj", "must", 1],
      ["mazar", "must", 2],
      // Not judged (and id 9 doesn't exist): extra time, last.
      ["singair", "extra", 3],
    ]);
    expect(j[0].visit_min).toBe(60);
  });

  it("always has a must-see, and keeps visit times sensible", async () => {
    const j = await judgePlaces("বাগেরহাট", places, async () => '{"places":[{"id":2,"tier":"nice","rank":1,"visit_min":2},{"id":1,"tier":"extra","rank":2,"visit_min":9000}]}');
    expect(j[0]).toMatchObject({ slug: "singair", tier: "must", visit_min: 10 });
    expect(j[1].visit_min).toBe(480);
  });

  it("fails clearly on an answer it can't read", async () => {
    await expect(judgePlaces("বাগেরহাট", places, async () => "sorry")).rejects.toThrow(/AI/);
  });
});

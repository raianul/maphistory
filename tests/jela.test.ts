import { describe, expect, it } from "vitest";
import { parseCandidates, candidatesPrompt } from "../src/lib/jela/candidates";
import { ipDayHash, newListId, ownTexts } from "../src/lib/jela/db";
import { moderate, ruleCheck } from "../src/lib/jela/moderation";
import { builderPath, districtOpen, cardPath, isListId, listPath, meaningOf, parseItems, parseNickname, possessive, topTitle, wordParts } from "../src/lib/jela/shared";
import { verifyTurnstile } from "../src/lib/jela/turnstile";
import { outlineSvg } from "../src/lib/og/jela-card";

const three = {
  place: [{ name: "শালবন বিহার", place: "shalban-vihara" }, { name: "ধর্মসাগর", cid: 4 }],
  dialect: [{ name: "হাছা", cid: 12 }],
  food: [{ name: "রসমালাই", cid: 9 }],
  craft: [{ name: "খাদি কাপড়", own: true }],
};

describe("a list's shape", () => {
  it("accepts categories of 1–3 picks", () => {
    const r = parseItems(three);
    expect(r.ok).toBe(true);
    if (r.ok) expect(Object.keys(r.items)).toEqual(["place", "dialect", "food", "craft"]);
  });

  it("needs at least one category: one category makes a card", () => {
    expect(parseItems({ dialect: three.dialect })).toMatchObject({ ok: true });
    expect(parseItems({ place: [], dialect: [] })).toMatchObject({ ok: false });
  });

  it("refuses more than 3 picks, the same pick twice, and own words for people", () => {
    const four = [1, 2, 3, 4].map((n) => ({ name: `x${n}`, cid: n }));
    expect(parseItems({ ...three, place: four })).toMatchObject({ ok: false });
    expect(parseItems({ ...three, food: [{ name: "রসমালাই", cid: 9 }, { name: "রসমালাই", own: true }] })).toMatchObject({ ok: false });
    expect(parseItems({ ...three, people: [{ name: "কেউ একজন", own: true }] })).toMatchObject({ ok: false, error: expect.stringContaining("ইতিহাসের মানুষ") });
  });

  it("limits own words to 40 characters and cleans spaces", () => {
    expect(parseItems({ ...three, craft: [{ name: "ক".repeat(41), own: true }] })).toMatchObject({ ok: false });
    const r = parseItems({ ...three, craft: [{ name: "  খাদি\n  কাপড় ", own: true }] });
    expect(r.ok && r.items.craft?.[0].name).toBe("খাদি কাপড়");
  });

  it("refuses unknown categories and picks that are neither a suggestion, a place nor own words", () => {
    expect(parseItems({ ...three, sports: [{ name: "x", cid: 1 }] })).toMatchObject({ ok: false });
    expect(parseItems({ ...three, food: [{ name: "x" }] })).toMatchObject({ ok: false });
    expect(parseItems(null)).toMatchObject({ ok: false });
  });

  it("nicknames are optional and at most 20 characters", () => {
    expect(parseNickname("")).toEqual({ ok: true, nickname: null });
    expect(parseNickname(" রাকিব ")).toEqual({ ok: true, nickname: "রাকিব" });
    expect(parseNickname("ক".repeat(21))).toMatchObject({ ok: false });
  });

  it("lists the visitor's own words for moderation", () => {
    const r = parseItems(three);
    expect(r.ok && ownTexts(r.items, "রাকিব")).toEqual([
      { kind: "nickname", text: "রাকিব" },
      { kind: "pick", category: "craft", text: "খাদি কাপড়" },
    ]);
  });
});

describe("Bangla possessive", () => {
  it.each([
    ["রাকিব", "রাকিবের"],
    ["সুমি", "সুমির"],
    ["কুমিল্লা", "কুমিল্লার"],
    ["চট্টগ্রাম", "চট্টগ্রামের"],
    ["Rakib", "Rakib-এর"],
  ])("%s → %s", (name, out) => expect(possessive(name)).toBe(out));
});

describe("ids and addresses", () => {
  it("makes 8-character ids", () => {
    const ids = new Set(Array.from({ length: 200 }, newListId));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(isListId(id)).toBe(true);
  });

  it("puts the edit time in the card's address, so an edit gets a new card", () => {
    expect(cardPath("ab12cd34", "2026-12-07T10:00:00Z")).not.toBe(cardPath("ab12cd34", "2026-12-07T10:05:00Z"));
    expect(cardPath("ab12cd34", "2026-12-07T10:00:00Z", "post")).toContain("format=post");
  });

  it("hashes the network signal per day", () => {
    expect(ipDayHash("1.2.3.4", "ua", "2026-12-07")).toBe(ipDayHash("1.2.3.4", "ua", "2026-12-07"));
    expect(ipDayHash("1.2.3.4", "ua", "2026-12-07")).not.toBe(ipDayHash("1.2.3.4", "ua", "2026-12-08"));
  });
});

describe("moderation rules", () => {
  it.each(["রসমালাই", "মাতৃভাণ্ডারের মিষ্টি", "বালুর চর", "গুদামঘর", "Bogurar doi", "কী করছ = কিতা করো 🙂", "Barisal"])("lets %s through", (t) => expect(ruleCheck(t).ok).toBe(true));
  it.each([
    ["খানকি", "bad-word"],
    ["এটা বাল", "bad-word"],
    ["what the fuck", "bad-word"],
    ["নৌকা মার্কা", "politics"],
    ["vote BNP", "politics"],
    ["ফোন ০১৭১১ ২২৩৩৪৪", "phone"],
    ["01711223344", "phone"],
    ["www.shop.com", "link"],
    ["🍮🍮", "emoji"],
  ])("stops %s (%s)", (t, reason) => expect(ruleCheck(t)).toMatchObject({ ok: false, reason }));

  it("asks the AI only when there are own words, and fails safe when it can't answer", async () => {
    let asked = 0;
    const ask = async () => {
      asked++;
      return '{"results":[{"id":1,"ok":true}]}';
    };
    expect(await moderate("কুমিল্লা", [], ask)).toEqual({ ok: true });
    expect(asked).toBe(0);
    expect(await moderate("কুমিল্লা", [{ kind: "nickname", text: "রাকিব" }], ask)).toEqual({ ok: true });
    expect(asked).toBe(1);
    expect(await moderate("কুমিল্লা", [{ kind: "nickname", text: "রাকিব" }], async () => "sorry")).toMatchObject({ ok: false, reason: "unchecked" });
    expect(
      await moderate("কুমিল্লা", [{ kind: "nickname", text: "রাকিব" }], async () => {
        throw new Error("503");
      }),
    ).toMatchObject({ ok: false, reason: "unchecked" });
  });

  it("fails a list when the AI fails any of its texts, and never asks about rule failures", async () => {
    const two = [
      { kind: "nickname" as const, text: "রাকিব" },
      { kind: "pick" as const, category: "food", text: "অমুক দোকান" },
    ];
    expect(await moderate("কুমিল্লা", two, async () => '{"results":[{"id":1,"ok":true},{"id":2,"ok":false,"reason":"advertisement"}]}')).toMatchObject({ ok: false, reason: "ai: advertisement", text: "অমুক দোকান" });
    let asked = false;
    await moderate("কুমিল্লা", [{ kind: "pick", text: "www.x.com" }], async () => {
      asked = true;
      return "";
    });
    expect(asked).toBe(false);
  });
});

describe("AI suggestions", () => {
  it("asks for every category, and leaves out our own places", () => {
    const p = candidatesPrompt("কুমিল্লা", "Cumilla", ["শালবন বিহার"]);
    for (const k of ["place", "food", "festival", "craft", "people", "dialect"]) expect(p).toContain(`${k}:`);
    expect(p).toContain("শালবন বিহার");
  });

  it("keeps good rows: no duplicates, no long names, people only if they died before 2000, no rule failures", () => {
    const answer = JSON.stringify({
      place: [
        { name_bn: "ধর্মসাগর", reason_bn: "প্রাচীন দিঘি", source_url: "https://example.org/x" },
        { name_bn: "ধর্মসাগর", reason_bn: "আবার" },
        { name_bn: "শালবন বিহার", reason_bn: "আমাদের মানচিত্রে আছে" },
        { name_bn: "ক".repeat(45), reason_bn: "" },
      ],
      food: [{ name_bn: "রসমালাই", reason_bn: "কুমিল্লার নামেই চেনা", source_url: "not a url" }],
      people: [
        { name_bn: "নবাব ফয়জুন্নেসা", reason_bn: "নারী শিক্ষার পথিকৃৎ", died: 1903 },
        { name_bn: "আজকের কেউ", reason_bn: "", died: 2015 },
        { name_bn: "জন্মসাল জানা নেই", reason_bn: "" },
      ],
      dialect: [{ name_bn: "বাল", reason_bn: "" }, { name_bn: "কিতা", reason_bn: "মানে: কী" }],
    });
    const rows = parseCandidates("cumilla", answer, ["শালবন বিহার"]);
    expect(rows.map((r) => [r.category, r.name_bn, r.rank])).toEqual([
      ["place", "ধর্মসাগর", 1],
      ["dialect", "কিতা", 1],
      ["food", "রসমালাই", 1],
      ["people", "নবাব ফয়জুন্নেসা", 1],
    ]);
    expect(rows[0].source_url).toBe("https://example.org/x");
    expect(rows[1].source_url).toBeNull();
  });
});

describe("the card's district outline", () => {
  it("draws the district with its pins, square", () => {
    const svg = outlineSvg("cumilla", [{ lat: 23.42, lng: 91.13 }, { lat: 10, lng: 10 }], 400)!;
    expect(svg).toMatch(/^<svg [^>]*width="400" height="400"/);
    expect(svg).toContain("<path d=\"M");
    // The pin inside the district is drawn (with its glow); the one far away isn't.
    expect(svg.match(/<circle/g)?.length).toBe(2);
  });

  it("is null for an unknown district", () => expect(outlineSvg("atlantis", [], 100)).toBeNull());
});

describe("Turnstile", () => {
  it("is skipped without a secret (local development), and checks the token with one", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    expect(await verifyTurnstile(undefined)).toBe(true);
    process.env.TURNSTILE_SECRET_KEY = "s";
    try {
      expect(await verifyTurnstile(undefined)).toBe(false);
      const ok = (async () => new Response('{"success":true}')) as unknown as typeof fetch;
      const no = (async () => new Response('{"success":false}')) as unknown as typeof fetch;
      expect(await verifyTurnstile("t", "1.2.3.4", ok)).toBe(true);
      expect(await verifyTurnstile("t", "1.2.3.4", no)).toBe(false);
    } finally {
      delete process.env.TURNSTILE_SECRET_KEY;
    }
  });
});

describe("single-category card", () => {
  it("is titled by its category and count", () => {
    expect(topTitle("dialect", 3)).toBe("সেরা ৩টি বুলি");
    expect(topTitle("people", 2)).toBe("সেরা ২ জন ইতিহাসের মানুষ");
  });

  it("is addressed with &only=", () => {
    expect(cardPath("abcd1234", "2026-12-07T10:00:00Z", "post", "dialect")).toMatch(/&format=post&only=dialect$/);
  });
});

describe("বুলি: word and meaning", () => {
  it("takes a suggestion's meaning, or splits the visitor's own 'শব্দ = মানে'", () => {
    expect(meaningOf("মানে: কোথায়")).toBe("কোথায়");
    expect(wordParts({ name: "ক্যাডা", cid: 1, note: "কোথায়" })).toEqual({ word: "ক্যাডা", meaning: "কোথায়" });
    expect(wordParts({ name: "হাছা = সত্যি", own: true })).toEqual({ word: "হাছা", meaning: "সত্যি" });
    expect(wordParts({ name: "কিতা", own: true })).toEqual({ word: "কিতা", meaning: null });
  });

  it("links to one category's builder and card", () => {
    expect(builderPath("sylhet", "dialect")).toBe("/jela/sylhet/banan?c=dialect");
    expect(listPath("sylhet", "ab12cd34", "dialect")).toBe("/jela/sylhet/list/ab12cd34?c=dialect");
  });
});

describe("বুলি check", async () => {
  const { buliReason, buliReasonText, parseBuli } = await import("../src/lib/jela/buli");

  it("reads and writes a meaning with its example", () => {
    expect(buliReason("মানে: কোথায়")).toEqual({ meaning: "কোথায়", example: null });
    expect(buliReason(buliReasonText("কে", "কেডা আইছে?"))).toEqual({ meaning: "কে", example: "কেডা আইছে?" });
    expect(meaningOf(buliReasonText("কে", "কেডা আইছে?"))).toBe("কে");
  });

  it("takes the model's corrections for known ids only", () => {
    const rows = [
      { id: 1, name: "ক্যাডা", reason: "মানে: কোথায়" },
      { id: 2, name: "মোগো", reason: "মানে: আমাদের" },
    ];
    const answer = JSON.stringify({ words: [{ id: 1, meaning: "কে", example: "“ক্যাডা আইছে?”", keep: true }, { id: 2, meaning: "আমাদের", example: "মোগো বাড়ি", keep: true }, { id: 9, meaning: "x" }] });
    const out = parseBuli(rows, answer);
    expect(out.map((c) => [c.name, c.meaning, c.example, c.changed])).toEqual([
      ["ক্যাডা", "কে", "ক্যাডা আইছে?", true],
      ["মোগো", "আমাদের", "মোগো বাড়ি", false],
    ]);
  });
});

describe("history map open districts", () => {
  it("keeps every district open until the admin chooses", () => {
    expect(districtOpen(null, "bagerhat")).toBe(true);
    expect(districtOpen(["dhaka"], "dhaka")).toBe(true);
    expect(districtOpen(["dhaka"], "bagerhat")).toBe(false);
    expect(districtOpen([], "dhaka")).toBe(false);
  });
});

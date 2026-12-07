/** The "letters from another script" check on AI drafts: Bangla's full stops are not foreign. */
import { describe, expect, it } from "vitest";
import { hasForeignScript } from "../../src/lib/research/generate";

describe("hasForeignScript", () => {
  it("accepts Bangla with the danda । and double danda ॥", () => {
    expect(hasForeignScript("তিনি ১৯২৫ সালে জন্মগ্রহণ করেন। তারপর ঢাকায় আসেন॥")).toBe(false);
  });

  it("flags stray Telugu or Devanagari letters", () => {
    expect(hasForeignScript("জন্మగ్రహణ")).toBe(true);
    expect(hasForeignScript("ঢাকা में")).toBe(true);
  });

  it("empty text is fine", () => {
    expect(hasForeignScript(null)).toBe(false);
    expect(hasForeignScript("")).toBe(false);
  });
});

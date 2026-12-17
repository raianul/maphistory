/** The scheduled publish only runs for Vercel's cron (Bearer CRON_SECRET). */
import { describe, expect, it } from "vitest";
import { cronConfigured, isCronRequest } from "../src/lib/cron";

const req = (auth?: string) => new Request("http://x/api/cron/publish", { headers: auth ? { authorization: auth } : {} });

describe("isCronRequest", () => {
  it("refuses everything when CRON_SECRET isn't set", () => {
    expect(isCronRequest(req("Bearer "), "")).toBe(false);
    expect(isCronRequest(req("Bearer undefined"), undefined)).toBe(false);
  });
  it("refuses a wrong or missing secret", () => {
    expect(isCronRequest(req(), "s3cret-s3cret-s3cret")).toBe(false);
    expect(isCronRequest(req("Bearer nope"), "s3cret-s3cret-s3cret")).toBe(false);
  });
  it("accepts Vercel's header", () => expect(isCronRequest(req("Bearer s3cret-s3cret-s3cret"), "s3cret-s3cret-s3cret")).toBe(true));
});

describe("cronConfigured", () => {
  it("is off without CRON_SECRET (the cause of the stuck 15–16 Dec stories)", () => {
    expect(cronConfigured(undefined)).toBe(false);
    expect(cronConfigured("")).toBe(false);
  });
  it("is off with a secret too short to be safe", () => expect(cronConfigured("short")).toBe(false));
  it("is on with a 16+ character secret", () => expect(cronConfigured("s3cret-s3cret-s3cret")).toBe(true));
});

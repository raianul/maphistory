/**
 * The scheduled publish (and the admin's "Publish overdue now"): every approved story whose time has
 * passed goes live, however late, including stories stuck for days because the cron never ran.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: string; title: string; slug: string; status: string; publish_at: string | null };
const rows: Row[] = [];
const calls: { filters: string[] } = { filters: [] };

/** A tiny stand-in for the Supabase query builder: just the filters publish.ts uses. */
function query() {
  let list = [...rows];
  const q = {
    select: () => q,
    not: (col: keyof Row, op: string, v: null) => ((calls.filters.push(`not ${String(col)} ${op} ${v}`), (list = list.filter((r) => r[col] !== null))), q),
    lte: (col: keyof Row, v: string) => ((calls.filters.push(`lte ${String(col)}`), (list = list.filter((r) => Date.parse(r[col] as string) <= Date.parse(v)))), q),
    in: (col: keyof Row, v: string[]) => ((list = list.filter((r) => v.includes(r[col] as string))), q),
    order: () => q,
    limit: () => Promise.resolve({ data: list, error: null }),
  };
  return q;
}

vi.mock("../src/lib/db", () => ({ db: () => ({ from: () => query() }) }));
vi.mock("../src/lib/events/cache", () => ({ invalidatePublicEvents: vi.fn() }));
const published: { id: string; by: string | null }[] = [];
vi.mock("../src/lib/events/db", () => ({
  getEvent: async (id: string) => {
    const r = rows.find((x) => x.id === id);
    return r && { event: { ...r }, sources: [], steps: [], dates: [] };
  },
  publishDates: async () => {},
  setEventStatus: async (e: Row, _to: string, by: string | null) => {
    published.push({ id: e.id, by });
    const r = rows.find((x) => x.id === e.id)!;
    r.status = "published";
    r.publish_at = null;
  },
}));
const problems = new Map<string, string[]>();
vi.mock("../src/lib/events/schema", async (orig) => ({
  ...(await orig<typeof import("../src/lib/events/schema")>()),
  publishProblems: (e: Row) => problems.get(e.id) ?? [],
}));

const { publishDue, overdueApproved } = await import("../src/lib/events/publish");

const now = new Date("2026-12-17T12:00:30Z"); // the 17 Dec cron run, 6 pm Dhaka
beforeEach(() => {
  rows.length = 0;
  published.length = 0;
  problems.clear();
  rows.push(
    { id: "36cc3fe5", title: "15 Dec, stuck 3 days", slug: "a", status: "draft", publish_at: "2026-12-14T12:00:00+00:00" },
    { id: "37edfde1", title: "16 Dec, stuck 2 days", slug: "b", status: "draft", publish_at: "2026-12-15T12:00:00+00:00" },
    { id: "50bd822e", title: "18 Dec, due tonight", slug: "c", status: "draft", publish_at: "2026-12-17T12:00:00+00:00" },
    { id: "9c782664", title: "19 Dec, tomorrow", slug: "d", status: "draft", publish_at: "2026-12-18T12:00:00+00:00" },
    { id: "f11bfd41", title: "already live", slug: "e", status: "published", publish_at: null },
    { id: "7fccff04", title: "not approved", slug: "f", status: "draft", publish_at: null },
  );
});

describe("publishDue", () => {
  it("publishes stuck stories and tonight's, not tomorrow's, unapproved or live ones", async () => {
    const r = await publishDue(now);
    expect(r.published.sort()).toEqual(["a", "b", "c"]);
    expect(r.blocked).toEqual([]);
    expect(rows.find((x) => x.id === "9c782664")!.status).toBe("draft");
    expect(rows.find((x) => x.id === "7fccff04")!.status).toBe("draft");
  });
  it("before 6 pm Dhaka, tonight's story waits", async () => {
    const r = await publishDue(new Date("2026-12-17T11:59:00Z"));
    expect(r.published.sort()).toEqual(["a", "b"]);
  });
  it("the cron publishes as nobody; the admin's catch-up as that admin", async () => {
    await publishDue(now);
    expect(published.every((p) => p.by === null)).toBe(true);
    published.length = 0;
    rows.find((x) => x.id === "9c782664")!.publish_at = "2026-12-17T00:00:00Z";
    await publishDue(now, "admin-1");
    expect(published).toEqual([{ id: "9c782664", by: "admin-1" }]);
  });
  it("a story that now fails its checklist stays a draft, keeps its approval and is reported", async () => {
    problems.set("37edfde1", ["Needs a source"]);
    const r = await publishDue(now);
    expect(r.blocked).toEqual([{ id: "37edfde1", title: "16 Dec, stuck 2 days", problems: ["Needs a source"] }]);
    expect(rows.find((x) => x.id === "37edfde1")!.publish_at).not.toBeNull();
  });
  it("running twice publishes nothing more", async () => {
    await publishDue(now);
    expect((await publishDue(now)).published).toEqual([]);
  });
});

describe("overdueApproved", () => {
  it("lists approved, unpublished stories whose time has passed", async () => {
    expect((await overdueApproved(new Date("2026-12-17T06:37:00Z"))).map((o) => o.id)).toEqual(["36cc3fe5", "37edfde1"]);
  });
});

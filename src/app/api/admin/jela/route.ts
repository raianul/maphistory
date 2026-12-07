import { requireAdmin } from "@/lib/admin-auth";
import { getDistrict } from "@/lib/bd-areas";
import { adminLists, openCategories, openDistricts, rankThreshold, setOpenCategories, setOpenDistricts, setRankThreshold, updateListAdmin } from "@/lib/jela/db";
import { CATEGORY_KEYS, isCategory, isListId, type JelaStatus } from "@/lib/jela/shared";

/*
 * Admin → আমার জেলা.
 *   GET  ?district=&status=           → { lists, ready, threshold }
 *   PUT  { threshold: 5 }             → the "জেলার সেরা" threshold (lists a district needs)
 *   PUT  { open: ["dialect", …] }      → the categories visitors can make a card for
 *   PUT  { districts: ["dhaka", …] | "all" } → the districts open for cards (the rest: "শীঘ্রই খুলছে")
 *   PATCH { id, status?, team?, likes_held? } → hide / show a list, mark it "Place & Past টিমের তালিকা",
 *                                      or release likes held after a burst
 */
const noStore = { "Cache-Control": "no-store" };
const STATUSES: JelaStatus[] = ["public", "private", "hidden"];

async function state(url: string) {
  const u = new URL(url);
  const district = u.searchParams.get("district") ?? undefined;
  const status = u.searchParams.get("status") as JelaStatus | null;
  const [lists, threshold, open, districts] = await Promise.all([
    adminLists({ ...(district && getDistrict(district) ? { district } : {}), ...(status && STATUSES.includes(status) ? { status } : {}) }),
    rankThreshold(),
    openCategories(),
    openDistricts(),
  ]);
  return { ...lists, threshold, open, districts };
}

export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  try {
    return Response.json(await state(req.url), { headers: noStore });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const body = (await req.json().catch(() => null)) as { threshold?: unknown; open?: unknown; districts?: unknown } | null;
  if (body && "districts" in body) {
    const d = body.districts;
    if (d !== "all" && !(Array.isArray(d) && d.every((s) => typeof s === "string" && getDistrict(s)))) return Response.json({ error: 'Expected { districts: [slug, …] | "all" }' }, { status: 400 });
    try {
      await setOpenDistricts(d === "all" ? null : [...new Set(d as string[])], admin.email ?? admin.userId);
      return Response.json(await state(req.url), { headers: noStore });
    } catch (e) {
      console.error(e);
      return Response.json({ error: (e as Error).message }, { status: 500 });
    }
  }
  const n = body?.threshold;
  const open = Array.isArray(body?.open) ? CATEGORY_KEYS.filter((k) => (body.open as unknown[]).includes(k)) : null;
  if (open && (!open.length || !(body!.open as unknown[]).every(isCategory))) return Response.json({ error: "Expected { open: [category, …] } with at least one" }, { status: 400 });
  if (!open && (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 100)) return Response.json({ error: "Expected { threshold: 1–100 } or { open: [...] }" }, { status: 400 });
  try {
    if (open) await setOpenCategories(open, admin.email ?? admin.userId);
    else await setRankThreshold(n as number, admin.email ?? admin.userId);
    return Response.json(await state(req.url), { headers: noStore });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const body = (await req.json().catch(() => null)) as { id?: unknown; status?: unknown; team?: unknown; likes_held?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  const status = STATUSES.includes(body?.status as JelaStatus) ? (body!.status as JelaStatus) : undefined;
  const team = typeof body?.team === "boolean" ? body.team : undefined;
  const likes_held = typeof body?.likes_held === "boolean" ? body.likes_held : undefined;
  if (!isListId(id) || (status === undefined && team === undefined && likes_held === undefined)) return Response.json({ error: "Expected { id, status? , team? }" }, { status: 400 });
  try {
    await updateListAdmin(id, { status, team, likes_held });
    return Response.json({ ok: true }, { headers: noStore });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

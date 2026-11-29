import { requireAdmin } from "@/lib/admin-auth";
import { isFeatureKey } from "@/lib/feature-list";
import { listFeatureRows, setFeature } from "@/lib/features";

/** Admin → Settings: every feature's switch. */
export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  try {
    return Response.json(await listFeatureRows(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** Turns one feature on or off: { key: "birthday", enabled: false }. */
export async function PUT(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const body = (await req.json().catch(() => null)) as { key?: unknown; enabled?: unknown } | null;
  if (!body || !isFeatureKey(body.key) || typeof body.enabled !== "boolean") return Response.json({ error: "Expected { key, enabled }" }, { status: 400 });
  try {
    await setFeature(body.key, body.enabled, admin.email ?? admin.userId);
    return Response.json(await listFeatureRows(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

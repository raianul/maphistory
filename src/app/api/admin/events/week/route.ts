import { requireAdmin } from "@/lib/admin-auth";
import { weekAhead } from "@/lib/events/db";

/** The next ?days= (default 7, at most 14) days of "On this day", each with its stories, their approval and what blocks them. */
export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const n = Number(new URL(req.url).searchParams.get("days") ?? 7);
  if (!Number.isInteger(n) || n < 1 || n > 14) return Response.json({ error: "days: 1–14" }, { status: 400 });
  try {
    return Response.json({ days: await weekAhead(n) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

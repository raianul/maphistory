import { requireAdmin } from "@/lib/admin-auth";
import { cronConfigured } from "@/lib/cron";
import { weekAhead } from "@/lib/events/db";
import { overdueApproved } from "@/lib/events/publish";

/**
 * The next ?days= (default 7, at most 14) days of "On this day", each with its stories, their
 * approval and what blocks them. Also: whether the daily scheduled publish can run (autoPublish:
 * CRON_SECRET set) and the approved stories whose time has passed but that aren't live (overdue).
 */
export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const n = Number(new URL(req.url).searchParams.get("days") ?? 7);
  if (!Number.isInteger(n) || n < 1 || n > 14) return Response.json({ error: "days: 1–14" }, { status: 400 });
  try {
    const [days, overdue] = await Promise.all([weekAhead(n), overdueApproved()]);
    return Response.json({ days, overdue, autoPublish: cronConfigured() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

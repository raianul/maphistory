import { requireAdmin } from "@/lib/admin-auth";
import { invalidatePublicEvents } from "@/lib/events/cache";
import { approveEvent, unapproveEvent, type ApproveOutcome } from "@/lib/events/publish";
import { z } from "zod";

const Body = z.object({
  ids: z.array(z.uuid()).min(1).max(100),
  /** approve (default): schedule for 18:00 Dhaka the evening before its date; unapprove: withdraw. */
  action: z.enum(["approve", "unapprove"]).default("approve"),
});

/**
 * Approve stories for publishing, one or a whole week at once: { ids, action }. Each approved story
 * is published as AI-checked (never verified) by the daily cron at 18:00 Dhaka on the evening
 * before its date, or at once when that time has already passed. Answers with each story's outcome.
 */
export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { ids, action } = parsed.data;
  try {
    if (action === "unapprove") {
      for (const id of ids) await unapproveEvent(id);
      return Response.json({ results: ids.map((id) => ({ id, outcome: "unapproved" })) });
    }
    const results: ApproveOutcome[] = [];
    // One at a time: a week is a few dozen stories at most, and the database stays calm.
    for (const id of ids) results.push(await approveEvent(id, admin.userId));
    if (results.some((r) => r.outcome === "published")) invalidatePublicEvents();
    return Response.json({ results });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

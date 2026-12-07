import { requireAdmin } from "@/lib/admin-auth";
import { invalidatePublicEvents } from "@/lib/events/cache";
import { getEvent, setEventStatus, withProblems } from "@/lib/events/db";
import { publishEvent } from "@/lib/events/publish";
import { canMove, EVENT_STATUSES, STATUS_EN, type EventStatus } from "@/lib/events/schema";

/**
 * Move an event through draft → research → review → published → archived: { to: "<status>" }.
 * Only the allowed moves; publishing only when the checklist passes. Publishing makes the story
 * AI-checked (its first publication time marks it) and NEVER marks a source or step verified: only a
 * person's own "verified" tick does that (AI transparency rule). Anything that changes what
 * visitors can see clears the public cache at once (so unpublishing takes effect immediately).
 */
export async function POST(req: Request, { params }: RouteContext<"/api/admin/events/[id]/status">) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as { to?: unknown } | null;
  const to = body?.to;
  if (typeof to !== "string" || !(EVENT_STATUSES as readonly string[]).includes(to)) {
    return Response.json({ error: "Unknown status" }, { status: 400 });
  }
  try {
    const found = await getEvent(id);
    if (!found) return Response.json({ error: "Not found" }, { status: 404 });
    const from = found.event.status;
    if (!canMove(from, to as EventStatus)) {
      return Response.json({ error: `Can't move directly from "${STATUS_EN[from]}" to "${STATUS_EN[to as EventStatus]}"` }, { status: 409 });
    }
    // Publishing makes the story AI-checked; it verifies nothing (lib/events/publish.ts).
    if (to === "published") {
      const r = await publishEvent(found, admin.userId);
      if (!r.ok) return Response.json({ error: "Fix these before publishing", problems: r.problems }, { status: 409 });
      return Response.json(withProblems(r.bundle));
    }
    const event = await setEventStatus(found.event, to as EventStatus, admin.userId);
    if (from === "published") invalidatePublicEvents();
    return Response.json(withProblems({ ...found, event }));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

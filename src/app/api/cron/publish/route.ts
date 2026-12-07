import { isCronRequest } from "@/lib/cron";
import { publishDue } from "@/lib/events/publish";

/**
 * The daily scheduled publish (vercel.json: 12:00 UTC = 18:00 Bangladesh): publishes every
 * approved "On this day" story whose time has come, as AI-checked. Never verifies anything.
 * Only Vercel's cron may call it: it sends `Authorization: Bearer $CRON_SECRET`. Without
 * CRON_SECRET set, nothing runs.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!isCronRequest(req)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await publishDue();
    if (result.blocked.length) console.warn("scheduled publish: blocked", JSON.stringify(result.blocked));
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("scheduled publish:", e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

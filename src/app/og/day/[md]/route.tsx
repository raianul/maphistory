import { parseDay } from "@/lib/events/days";
import { eventsOnDay } from "@/lib/events/public";
import { todayInDhaka } from "@/lib/events/schema";
import { dayCard } from "@/lib/og/day-card";

/**
 * A day's "On this day" card: /og/day/12-14 (the day page's link preview, 1200×630) or
 * ?format=post (1080×1350, to download and post on Facebook). A day without events of its own gets
 * the card without events (never the next day's).
 */
export async function GET(req: Request, { params }: RouteContext<"/og/day/[md]">) {
  const { md: raw } = await params;
  const md = raw.replace(/\.(png|jpg)$/, "");
  const d = parseDay(md);
  if (!d) return new Response("Not found", { status: 404 });
  const r = await eventsOnDay(d.month, d.day, todayInDhaka().year).catch((e) => {
    console.error(e);
    return null;
  });
  const events = r && !r.next ? r.events.map((e) => ({ title: e.title, year: e.year, summary: e.summary, photo: e.cover_image?.src, credit: e.cover_image ? `Photo: ${e.cover_image.credit.author} · ${e.cover_image.credit.license}` : undefined })) : [];
  const format = new URL(req.url).searchParams.get("format") === "post" ? "post" : "link";
  return dayCard({ md, events, format });
}

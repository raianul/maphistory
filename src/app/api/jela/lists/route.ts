import { NextResponse, type NextRequest } from "next/server";
import { getDistrict } from "@/lib/bd-areas";
import { featureOn } from "@/lib/features";
import { openCategories, openDistricts, resolvePicks, saveList, visitorList } from "@/lib/jela/db";
import { keepVisitor, requestVisitor } from "@/lib/jela/request";
import { districtOpen, filledCategories, listPath, parseItems, parseNickname } from "@/lib/jela/shared";
import { verifyTurnstile } from "@/lib/jela/turnstile";

/*
 * "আমার জেলা": save the visitor's list for a district.
 *   POST { district, nickname?, items, token } → { id, path, status }
 * One list per visitor per district: saving again edits it (same address). `token` is the
 * Turnstile bot check's. A list whose own words fail the checks is saved private.
 */

const noStore = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => Response.json({ error }, { status, headers: noStore });

export async function POST(req: NextRequest) {
  if (!(await featureOn("jela"))) return fail("এই সুবিধা এখন বন্ধ আছে।", 404);
  const body = (await req.json().catch(() => null)) as { district?: unknown; nickname?: unknown; items?: unknown; token?: unknown } | null;
  const district = typeof body?.district === "string" ? body.district : "";
  if (!getDistrict(district)) return fail("জেলা পাওয়া যায়নি।");
  const items = parseItems(body?.items);
  if (!items.ok) return fail(items.error);
  const nickname = parseNickname(body?.nickname);
  if (!nickname.ok) return fail(nickname.error);
  const v = requestVisitor(req);
  if (!(await verifyTurnstile(body?.token, v.ip))) return fail("যাচাই করা গেল না। পাতাটি আবার খুলে চেষ্টা করুন।", 403);
  try {
    // Only open categories, except ones the visitor's list already had before a category closed.
    const [open, before, districts] = await Promise.all([openCategories(), visitorList(district, v.visitor), openDistricts()]);
    // A closed district takes no new lists (one made before it closed can still be edited).
    if (!before && !districtOpen(districts, district)) return fail("এই জেলা এখনো খোলেনি। শীঘ্রই খুলছে।");
    const had = before ? filledCategories(before.items) : [];
    if (filledCategories(items.items).some((k) => !open.includes(k) && !had.includes(k))) return fail("এই বিষয়টি এখনো খোলেনি।");
    const resolved = await resolvePicks(district, items.items);
    if (!resolved.ok) return fail(resolved.error);
    const { list } = await saveList({ district, nickname: nickname.nickname, items: resolved.items, visitor: v.visitor, ipDay: v.ipDay });
    return keepVisitor(NextResponse.json({ id: list.id, path: listPath(district, list.id), status: list.status }, { headers: noStore }), v);
  } catch (e) {
    console.error(e);
    return fail("সংরক্ষণ করা গেল না, একটু পরে আবার চেষ্টা করুন।", 503);
  }
}

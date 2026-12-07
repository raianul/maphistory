/**
 * Who is asking, for the "আমার জেলা" API and pages: the visitor cookie (the same random id as place
 * 👍, stored only hashed) and the network/browser signal. Server-side only.
 */
import type { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { newVisitorToken, VISITOR_COOKIE, visitorKey } from "../reactions";
import { ipDayHash } from "./db";

const YEAR = 60 * 60 * 24 * 365;
const goodToken = (t: string | undefined): t is string => !!t && /^[0-9a-f-]{36}$/i.test(t);

export const clientIp = (h: Headers) => h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;

/** An API request's visitor: their cookie's token (a new one when they have none) and its hash. */
export function requestVisitor(req: NextRequest) {
  const existing = req.cookies.get(VISITOR_COOKIE)?.value;
  const token = goodToken(existing) ? existing : newVisitorToken();
  return {
    token,
    isNew: token !== existing,
    visitor: visitorKey(token),
    ip: clientIp(req.headers),
    ipDay: ipDayHash(clientIp(req.headers), req.headers.get("user-agent")),
  };
}

/** Sets the visitor cookie on a response, when the visitor had none. */
export function keepVisitor(res: NextResponse, v: { token: string; isNew: boolean }) {
  if (v.isNew) res.cookies.set(VISITOR_COOKIE, v.token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: YEAR });
  return res;
}

/** A page's visitor (hashed), when they have the cookie. */
export async function pageVisitor(): Promise<string | undefined> {
  const t = (await cookies()).get(VISITOR_COOKIE)?.value;
  return goodToken(t) ? visitorKey(t) : undefined;
}

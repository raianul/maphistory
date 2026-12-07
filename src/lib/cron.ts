/**
 * Whether a request comes from Vercel's cron: it sends `Authorization: Bearer $CRON_SECRET`.
 * Without CRON_SECRET set, nothing is accepted.
 */
export function isCronRequest(req: Request, secret = process.env.CRON_SECRET): boolean {
  return !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * Whether a request comes from Vercel's cron: it sends `Authorization: Bearer $CRON_SECRET`.
 * Without CRON_SECRET set, nothing is accepted.
 */
export function isCronRequest(req: Request, secret = process.env.CRON_SECRET): boolean {
  return !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * Whether the daily scheduled publish can run at all. Vercel only sends the Bearer header when
 * CRON_SECRET is set in the project's Production environment (and the site was redeployed after
 * adding it); without it every cron call is refused and approved stories never go live. The admin
 * shows a warning when this is false.
 */
export function cronConfigured(secret = process.env.CRON_SECRET): boolean {
  return !!secret && secret.trim().length >= 16;
}

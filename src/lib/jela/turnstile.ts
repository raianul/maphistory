/**
 * Cloudflare Turnstile: an invisible check that a real browser, not a script, saves a list. Free,
 * and asks nothing of real visitors. Needs NEXT_PUBLIC_TURNSTILE_SITE_KEY (browser) and
 * TURNSTILE_SECRET_KEY (server). Without the secret (local development) the check is skipped.
 * Server-side only.
 */

export const turnstileOn = () => !!process.env.TURNSTILE_SECRET_KEY;

/** Whether the browser's token is good (single use, valid for 5 minutes). */
export async function verifyTurnstile(token: unknown, ip?: string | null, fetcher: typeof fetch = fetch): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const r = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(8000) });
    const data = (await r.json().catch(() => null)) as { success?: boolean } | null;
    return data?.success === true;
  } catch (e) {
    console.error("turnstile:", (e as Error).message);
    return false;
  }
}

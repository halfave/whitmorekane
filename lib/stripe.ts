import 'server-only';

// Minimal Stripe client (no SDK): form-encoded calls with the secret key from the environment.
export const stripeReady = () => !!process.env.STRIPE_SECRET_KEY;

export async function stripe(path: string, params?: Record<string, string | number>, method: 'POST' | 'GET' = 'POST', idempotencyKey?: string) {
  const body = params ? new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])) : undefined;
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}) },
    body,
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || `Stripe error ${r.status}`);
  return j;
}

import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';

// A link that opens a claim without the ZIP code, for the person the owner asks to find the receipts.
// Format: "<issued-at seconds>.<signature>". Valid for 30 days.
const sign = (claimId: string, ts: string) =>
  createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(`handoff|${claimId}|${ts}`).digest('hex').slice(0, 32);

export const handoffKey = (claimId: string) => {
  const ts = String(Math.floor(Date.now() / 1000));
  return `${ts}.${sign(claimId, ts)}`;
};

export function handoffKeyValid(claimId: string, key: string | null | undefined) {
  const [ts, sig] = String(key || '').split('.');
  if (!ts || !sig || Date.now() / 1000 - Number(ts) > 30 * 86400) return false;
  const want = Buffer.from(sign(claimId, ts)), got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

import 'server-only';
import { createHmac } from 'crypto';
import { admin } from '@/lib/server';

// First-party usage log (no cookies, no third parties). One row per thing a visitor or the server does.
// Read it in Supabase (table "events") or download it from /sushi.

const EVENT_RE = /^[a-z0-9_:.-]{1,64}$/;

export const deviceOf = (ua: string | null) =>
  !ua ? null : /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|iphone|android/i.test(ua) ? 'phone' : /bot|crawl|spider|preview/i.test(ua) ? 'bot' : 'desktop';

// The visitor's IP is never stored; a keyed hash lets us count distinct visitors.
export const ipHash = (req?: Request | null) => {
  const ip = req?.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return ip ? createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(`ip|${ip}`).digest('hex').slice(0, 16) : null;
};

export const cleanCode = (s: any) => (typeof s === 'string' ? s.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 12) || null : null);

type Opts = {
  claim?: { id: string; claim_code?: string | null } | null;
  code?: string | null;
  props?: Record<string, any>;
  req?: Request | null;
  source?: 'web' | 'server';
  path?: string | null;
  sessionId?: string | null;
  referrer?: string | null;
};

// Never throws: tracking must not break anything the owner is doing.
export async function track(event: string, o: Opts = {}) {
  try {
    if (!EVENT_RE.test(event)) return;
    const ua = o.req?.headers.get('user-agent')?.slice(0, 300) || null;
    let claimId = o.claim?.id || null;
    const code = cleanCode(o.claim?.claim_code || o.code);
    if (!claimId && code) {
      const { data } = await admin.from('claims').select('id').eq('claim_code', code).maybeSingle();
      claimId = data?.id || null;
    }
    const props = JSON.parse(JSON.stringify(o.props || {}));
    if (JSON.stringify(props).length > 4000) return;
    await admin.from('events').insert({
      source: o.source || 'server', event, session_id: o.sessionId?.slice(0, 64) || null, claim_id: claimId, claim_code: code,
      path: o.path?.slice(0, 300) || null, referrer: o.referrer?.slice(0, 300) || null, props,
      device: deviceOf(ua), ua, ip_hash: ipHash(o.req),
    });
  } catch { /* best-effort */ }
}

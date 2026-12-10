import { NextRequest, NextResponse } from 'next/server';
import { track, cleanCode } from '@/lib/track';

// Browser events from components/Analytics.tsx (sent with navigator.sendBeacon).
export async function POST(req: NextRequest) {
  let body: any = null;
  try { body = JSON.parse(await req.text()); } catch { return new NextResponse(null, { status: 204 }); }
  const list: any[] = Array.isArray(body?.events) ? body.events.slice(0, 25) : [];
  for (const e of list) {
    if (typeof e?.e !== 'string') continue;
    const path = typeof e.path === 'string' ? e.path : null;
    // A claim page's path carries its code: /claim/ABCD1234
    const code = cleanCode(e.code) || cleanCode(path?.match(/^\/claim\/([A-Za-z0-9]+)/)?.[1]);
    await track(e.e, {
      source: 'web', req, code, path, sessionId: typeof body.sid === 'string' ? body.sid : null,
      referrer: typeof e.ref === 'string' ? e.ref : null, props: e.p && typeof e.p === 'object' ? e.p : {},
    });
  }
  return new NextResponse(null, { status: 204 });
}

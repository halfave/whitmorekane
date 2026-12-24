import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { draftAlerts, draftReminders, creditAlerts } from '@/lib/jobs';

export const dynamic = 'force-dynamic';

// Called every 10 minutes by the database (pg_cron job "portal-jobs") with the shared secret.
// Safe to call as often as you like: every message is sent at most once.
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET || '';
  const given = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!secret) return NextResponse.json({ error: 'Not configured.' }, { status: 503 });
  if (given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  const run = async (f: () => Promise<number>) => { try { return await f(); } catch (e: any) { console.error('portal job failed', e?.message || e); return -1; } };
  return NextResponse.json({ draftAlerts: await run(() => draftAlerts()), draftReminders: await run(() => draftReminders()), creditAlerts: await run(() => creditAlerts()) });
}

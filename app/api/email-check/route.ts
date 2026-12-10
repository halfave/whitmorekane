import { NextRequest, NextResponse } from 'next/server';
import { emailLooksDeliverable } from '@/lib/emailCheck';

// Used by the signing form to catch a mistyped address before the owner signs.
export async function GET(req: NextRequest) {
  const email = String(req.nextUrl.searchParams.get('email') || '').slice(0, 200);
  return NextResponse.json({ ok: await emailLooksDeliverable(email) }, { headers: { 'cache-control': 'no-store' } });
}

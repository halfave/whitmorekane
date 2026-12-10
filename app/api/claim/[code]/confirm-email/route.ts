import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { admin } from '@/lib/server';
import { confirmToken } from '@/lib/confirm';
import { alertStaff } from '@/lib/alert';

// The owner pressed "Confirm my email" on the page their signed-copy email links to.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json().catch(() => ({}));
  const { data: a } = await admin.from('authorizations').select('id,claim_id,signer_email,email_verified_at').eq('id', String(b.a || '')).maybeSingle();
  const bad = NextResponse.json({ error: 'This confirmation link is not valid. Email claims@whitmorekane.com if you need help.' }, { status: 400 });
  if (!a) return bad;
  const want = Buffer.from(confirmToken(a.id, a.signer_email)), got = Buffer.from(String(b.t || ''));
  if (want.length !== got.length || !timingSafeEqual(want, got)) return bad;
  const { data: claim } = await admin.from('claims').select('*').eq('id', a.claim_id).maybeSingle();
  if (!claim || String(claim.claim_code).toUpperCase() !== code.toUpperCase()) return bad;
  if (!a.email_verified_at) {
    await admin.from('authorizations').update({ email_verified_at: new Date().toISOString() }).eq('id', a.id);
    await alertStaff(claim, 'Owner confirmed their email', [a.signer_email]);
  }
  return NextResponse.json({ ok: true, email: a.signer_email });
}

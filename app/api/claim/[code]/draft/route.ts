import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, isSigned } from '@/lib/server';
import { track, ipHash } from '@/lib/track';
import { cleanDraft, draftCookieName, draftCookieValue, sameToken, UNSIGNED } from '@/lib/drafts';

const HOUR_AGO = () => new Date(Date.now() - 3600_000).toISOString();
const NOTHING = () => NextResponse.json({});

// The name, title and email typed on the signing form, saved as the owner leaves each field so we can help them finish.
// Same claim code + ZIP check as the claim page. The form ignores any failure here: saving never blocks signing.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  let b: any = {};
  try { b = await req.json(); } catch { return NextResponse.json({ error: 'Bad request.' }, { status: 400 }); }
  const claim = await loadClaim(code, b.zip);
  if (!claim) return NextResponse.json({ error: 'Claim not found.' }, { status: 404 });
  if (isSigned(claim.status) || !UNSIGNED.includes(claim.status)) return NextResponse.json({ error: 'Nothing to save.' }, { status: 409 });

  // Rate limit, counted from the "draft saved" log lines: 30 an hour per claim, 60 an hour per visitor.
  const ip = ipHash(req);
  const [{ count: byClaim }, { count: byIp }] = await Promise.all([
    admin.from('events').select('id', { count: 'exact', head: true }).eq('event', 'draft_saved').eq('claim_id', claim.id).gte('at', HOUR_AGO()),
    ip ? admin.from('events').select('id', { count: 'exact', head: true }).eq('event', 'draft_saved').eq('ip_hash', ip).gte('at', HOUR_AGO()) : Promise.resolve({ count: 0 } as any),
  ]);
  if ((byClaim || 0) >= 30 || (byIp || 0) >= 60) return NextResponse.json({ error: 'Too many saves. Try again later.' }, { status: 429 });

  const d = cleanDraft(b);
  if (!d.signer_name && !d.signer_title && !d.signer_email) return NextResponse.json({ ok: true });
  const { error } = await admin.from('claim_drafts').upsert({ claim_id: claim.id, ...d, updated_at: new Date().toISOString() }, { onConflict: 'claim_id' });
  if (error) return NextResponse.json({ error: 'Could not save.' }, { status: 500 });

  // The log line says only that a draft was saved. Nothing that was typed goes in it.
  await track('draft_saved', { claim, req });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(draftCookieName(claim.claim_code), draftCookieValue(claim.id, d), {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/api/claim', maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

// Prefill. Answers with the saved details only for the browser that typed them (its signed cookie must match what is
// saved). Anyone else with the code and ZIP gets an empty answer.
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const claim = await loadClaim(code, req.nextUrl.searchParams.get('zip'));
  if (!claim || !UNSIGNED.includes(claim.status)) return NOTHING();
  const cookie = req.cookies.get(draftCookieName(claim.claim_code))?.value || '';
  if (!cookie) return NOTHING();
  const { data: d } = await admin.from('claim_drafts').select('signer_name,signer_title,signer_email').eq('claim_id', claim.id).maybeSingle();
  if (!d || !sameToken(cookie, draftCookieValue(claim.id, d))) return NOTHING();
  const res = NextResponse.json({ signerName: d.signer_name || '', signerTitle: d.signer_title || '', signerEmail: d.signer_email || '' });
  res.headers.set('cache-control', 'no-store');
  return res;
}

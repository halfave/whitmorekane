import { NextRequest, NextResponse } from 'next/server';
import { loadClaim, isSigned, publicView } from '@/lib/server';
import { sendHandoff } from '@/lib/handoff';

// The owner sends an upload-only link to whoever pays their violations (accountant, bookkeeper, managing agent).
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json();
  const claim = await loadClaim(code, b.zip);
  if (!claim || !isSigned(claim.status)) return NextResponse.json({ error: 'Sign the authorization first.' }, { status: 403 });
  if (['paid', 'closed'].includes(claim.status)) return NextResponse.json({ error: 'This claim no longer needs receipts.' }, { status: 409 });
  const r = await sendHandoff(claim, b.email);
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });
  return NextResponse.json({ ok: true, view: await publicView(claim) });
}

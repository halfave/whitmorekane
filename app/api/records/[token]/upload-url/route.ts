import { NextRequest, NextResponse } from 'next/server';
import { loadHandoff } from '@/lib/handoff';
import { signUpload } from '@/lib/proof';

// Upload-only link: proof of payment for this claim's records, and nothing else.
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const h = await loadHandoff(token);
  if (!h) return NextResponse.json({ error: 'This link has expired.' }, { status: 404 });
  const b = await req.json();
  if (!b.summons) return NextResponse.json({ error: 'Pick a record.' }, { status: 400 });
  const r = await signUpload(h.claim, b, ['proof_of_payment']);
  return NextResponse.json(r.body, { status: r.status });
}

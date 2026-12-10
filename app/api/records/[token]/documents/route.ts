import { NextRequest, NextResponse } from 'next/server';
import { loadHandoff, recordsView } from '@/lib/handoff';
import { recordDocument } from '@/lib/proof';

export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const h = await loadHandoff(token);
  if (!h) return NextResponse.json({ error: 'This link has expired.' }, { status: 404 });
  const b = await req.json();
  if (!b.summons) return NextResponse.json({ error: 'Pick a record.' }, { status: 400 });
  const r = await recordDocument(h.claim, b, { kinds: ['proof_of_payment'], by: h.handoff.email });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });
  return NextResponse.json({ ok: true, view: await recordsView(h.claim) });
}

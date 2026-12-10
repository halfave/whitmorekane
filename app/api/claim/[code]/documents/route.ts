import { NextRequest, NextResponse } from 'next/server';
import { loadClaim, isSigned, publicView } from '@/lib/server';
import { recordDocument } from '@/lib/proof';

// Records a file the owner uploaded, or marks a record "can't find it". See lib/proof.ts.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json();
  const claim = await loadClaim(code, b.zip);
  if (!claim || !isSigned(claim.status)) return NextResponse.json({ error: 'Sign the authorization first.' }, { status: 403 });
  const r = await recordDocument(claim, b);
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });
  return NextResponse.json({ ok: true, view: await publicView(claim) });
}

import { NextRequest, NextResponse } from 'next/server';
import { loadClaim, isSigned } from '@/lib/server';
import { signUpload } from '@/lib/proof';

// Returns a one-time signed upload URL into the private bucket.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json();
  const claim = await loadClaim(code, b.zip);
  if (!claim || !isSigned(claim.status)) return NextResponse.json({ error: 'Sign the authorization first.' }, { status: 403 });
  const r = await signUpload(claim, b);
  return NextResponse.json(r.body, { status: r.status });
}

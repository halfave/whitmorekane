import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, BUCKET } from '@/lib/server';

const TYPES: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', heic: 'image/heic' };

// The scan of the agency's refund check, shown to the owner once it has arrived.
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const claim = await loadClaim(code, req.nextUrl.searchParams.get('zip'));
  if (!claim || !['paid', 'closed'].includes(claim.status)) return NextResponse.json({ error: 'Not available.' }, { status: 403 });
  const { data: docs } = await admin.from('documents').select('storage_path,file_name').eq('claim_id', claim.id).eq('kind', 'refund_check').order('uploaded_at', { ascending: false }).limit(1);
  const doc = docs?.[0];
  if (!doc) return NextResponse.json({ error: 'Not available.' }, { status: 404 });
  const { data } = await admin.storage.from(BUCKET).download(doc.storage_path);
  if (!data) return NextResponse.json({ error: 'Not available.' }, { status: 404 });
  const ext = (doc.storage_path.split('.').pop() || '').toLowerCase();
  return new NextResponse(Buffer.from(await data.arrayBuffer()), {
    headers: { 'content-type': TYPES[ext] || 'application/octet-stream', 'content-disposition': 'inline; filename="refund-check.' + (ext || 'pdf') + '"', 'cache-control': 'no-store' },
  });
}

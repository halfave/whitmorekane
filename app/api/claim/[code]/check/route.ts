import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, BUCKET } from '@/lib/server';

const TYPES: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', heic: 'image/heic' };

// Stand-in check image for the demo claim.
const DEMO_CHECK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 400" font-family="Georgia,serif"><rect width="900" height="400" fill="#eef3ee" stroke="#13302a" stroke-width="4"/><text x="40" y="60" font-size="26" fill="#13302a">THE CITY OF NEW YORK</text><text x="40" y="88" font-size="15" fill="#4a5550">SAMPLE CHECK FOR DEMONSTRATION ONLY</text><text x="860" y="60" font-size="20" text-anchor="end" fill="#13302a">No. 0303290000</text><text x="40" y="170" font-size="16" fill="#4a5550">PAY TO THE ORDER OF</text><text x="40" y="205" font-size="28" fill="#13302a">SAMPLE OWNER LLC</text><text x="860" y="205" font-size="30" text-anchor="end" fill="#13302a">$5,625.00</text><line x1="40" y1="220" x2="860" y2="220" stroke="#13302a"/><text x="40" y="260" font-size="16" fill="#4a5550">Five thousand six hundred twenty-five and 00/100 dollars</text><text x="450" y="350" font-size="54" text-anchor="middle" fill="#a8703f" opacity="0.35" transform="rotate(-8 450 330)">SAMPLE</text></svg>`;

// The scan of the agency's refund check, shown to the owner once it has arrived.
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (code.toUpperCase() === 'DEMO') return new NextResponse(DEMO_CHECK, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' } });
  const claim = await loadClaim(code, req.nextUrl.searchParams.get('zip'));
  // Shown once the refund is issued, or to an owner looking at the photo they sent us.
  if (!claim || !(['paid', 'closed'].includes(claim.status) || claim.owner_reported_check_at)) return NextResponse.json({ error: 'Not available.' }, { status: 403 });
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

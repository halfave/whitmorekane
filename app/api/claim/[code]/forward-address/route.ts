import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, publicView } from '@/lib/server';
import { alertStaff } from '@/lib/alert';

// Asked only once the agency's check has arrived: where to mail it.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json();
  const claim = await loadClaim(code, b.zip);
  if (!claim || !['paid', 'closed'].includes(claim.status)) return NextResponse.json({ error: 'Not available yet.' }, { status: 403 });
  if (claim.check_forwarded_on) return NextResponse.json({ error: 'Your check has already been mailed. Email claims@whitmorekane.com if the address was wrong.' }, { status: 409 });
  const addr = String(b.address || '').trim();
  if (addr.length < 8) return NextResponse.json({ error: 'Please enter a full mailing address.' }, { status: 400 });
  const { data: saved, error } = await admin.from('claimant_info')
    .update({ mailing_address: addr, forward_address_at: new Date().toISOString() })
    .eq('claim_id', claim.id).select('claim_id');
  if (error || !saved?.length) return NextResponse.json({ error: 'Could not save your address.' }, { status: 500 });
  await alertStaff(claim, 'Mailing address for the check saved', [addr]);
  return NextResponse.json(await publicView(claim));
}

import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, publicView } from '@/lib/server';
import { alertStaff } from '@/lib/alert';

const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

// "I got the check": the agency mailed the refund check to the owner instead of to us.
// Records what the owner reports and tells staff. Staff confirm the amount before any fee is invoiced.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json().catch(() => ({}));
  const claim = await loadClaim(code, b.zip);
  if (!claim || claim.status !== 'filed') return NextResponse.json({ error: 'Not available for this claim.' }, { status: 403 });
  if (claim.check_holder || claim.owner_reported_check_at) return NextResponse.json({ error: 'We already have the check details for this claim. Email claims@whitmorekane.com to correct them.' }, { status: 409 });

  const date = String(b.checkDate || '');
  const t = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T12:00:00Z`).getTime() : NaN;
  if (!Number.isFinite(t) || t > Date.now() + 2 * 86400_000 || t < Date.parse('2020-01-01')) return NextResponse.json({ error: 'Enter the date printed on the check.' }, { status: 400 });
  const number = String(b.checkNumber || '').trim();
  if (!/^[A-Za-z0-9-]{1,30}$/.test(number)) return NextResponse.json({ error: 'Enter the check number (letters and digits only).' }, { status: 400 });
  const amount = Math.round(Number(String(b.amount ?? '').replace(/[$,\s]/g, '')) * 100) / 100;
  if (!(amount > 0) || amount > 10_000_000) return NextResponse.json({ error: 'Enter the amount of the check.' }, { status: 400 });
  const path = String(b.path || '');
  if (!path.startsWith(`${claim.id}/refund_check/`) || path.includes('..')) return NextResponse.json({ error: 'Please add a photo of the check.' }, { status: 400 });

  // Only the first report is taken (the "is null" conditions), so a double tap cannot record two.
  const { data: won, error } = await admin.from('claims')
    .update({ check_holder: 'owner', owner_reported_check_at: new Date().toISOString(), check_issued_on: date, check_number: number, check_amount: amount })
    .eq('id', claim.id).eq('status', 'filed').is('check_holder', null).is('owner_reported_check_at', null).select('*');
  if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 });
  if (!won?.length) return NextResponse.json({ error: 'We already have the check details for this claim.' }, { status: 409 });
  await admin.from('documents').insert({ claim_id: claim.id, kind: 'refund_check', storage_path: path, file_name: String(b.fileName || '').slice(0, 200) || null });

  await alertStaff(won[0], 'Owner has the refund check', [
    `Check ${number} dated ${date} for ${usd(amount)}, as reported by the owner. A photo is on the claim.`,
    'Confirm the amount in admin before the fee is invoiced.',
  ]);
  return NextResponse.json(await publicView(won[0]));
}

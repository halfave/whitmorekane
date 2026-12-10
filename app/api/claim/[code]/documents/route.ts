import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, isSigned, publicView } from '@/lib/server';
import { alertStaff } from '@/lib/alert';

// Records a file after the browser finished uploading it. With `summons`, the file is filed under that
// one record. The same file can be recorded for several records (one receipt often covers several).
// `cantFind` marks a record as "owner can't find proof" instead of attaching a file.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json();
  const claim = await loadClaim(code, b.zip);
  if (!claim || !isSigned(claim.status)) return NextResponse.json({ error: 'Sign the authorization first.' }, { status: 403 });
  const all: string[] = claim.summons_numbers?.length ? claim.summons_numbers : claim.violation_number ? [claim.violation_number] : [];
  const summons = b.summons ? String(b.summons) : null;
  if (summons && !all.includes(summons)) return NextResponse.json({ error: 'That record is not part of this claim.' }, { status: 400 });

  if (typeof b.cantFind === 'boolean') {
    if (!summons) return NextResponse.json({ error: 'Pick a record.' }, { status: 400 });
    await admin.from('refund_records').update({ proof_unavailable: b.cantFind }).eq('claim_id', claim.id).eq('ticket_number', summons);
    if (b.cantFind) await alertStaff(claim, 'Owner can’t find a receipt', [`Record ${summons}: request the payment record from the agency.`]);
    return NextResponse.json({ ok: true, view: await publicView(claim) });
  }

  if (!['photo_id', 'proof_of_payment', 'authority', 'other'].includes(b.kind)) return NextResponse.json({ error: 'Bad document type.' }, { status: 400 });
  const path = String(b.path || '');
  if (!path.startsWith(`${claim.id}/${b.kind}/`)) return NextResponse.json({ error: 'Bad path.' }, { status: 400 });
  const { error } = await admin.from('documents').insert({
    claim_id: claim.id, kind: b.kind, storage_path: path, file_name: b.fileName || null, summons_number: summons,
  });
  if (error) return NextResponse.json({ error: 'Could not record upload.' }, { status: 500 });
  if (summons) await admin.from('refund_records').update({ proof_unavailable: false }).eq('claim_id', claim.id).eq('ticket_number', summons);
  if (b.kind === 'proof_of_payment') {
    const { data: have } = await admin.from('documents').select('summons_number').eq('claim_id', claim.id).eq('kind', 'proof_of_payment');
    const covered = new Set((have || []).map((x: any) => x.summons_number).filter(Boolean)).size;
    await alertStaff(claim, 'Receipt uploaded', [`${summons ? `Record ${summons}` : 'Whole claim'}: ${b.fileName || 'file'}`, all.length > 1 ? `${covered} of ${all.length} records now have a receipt.` : '']);
  } else {
    await alertStaff(claim, 'Document uploaded', [`${String(b.kind).replace(/_/g, ' ')}: ${b.fileName || 'file'}`]);
  }
  return NextResponse.json({ ok: true, view: await publicView(claim) });
}

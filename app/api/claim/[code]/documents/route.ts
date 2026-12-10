import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, isSigned, publicView } from '@/lib/server';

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
    return NextResponse.json({ ok: true, view: await publicView(claim) });
  }

  const path = String(b.path || '');
  if (!path.startsWith(`${claim.id}/${b.kind}/`)) return NextResponse.json({ error: 'Bad path.' }, { status: 400 });
  const { error } = await admin.from('documents').insert({
    claim_id: claim.id, kind: b.kind, storage_path: path, file_name: b.fileName || null, summons_number: summons,
  });
  if (error) return NextResponse.json({ error: 'Could not record upload.' }, { status: 500 });
  if (summons) await admin.from('refund_records').update({ proof_unavailable: false }).eq('claim_id', claim.id).eq('ticket_number', summons);
  return NextResponse.json({ ok: true, view: await publicView(claim) });
}

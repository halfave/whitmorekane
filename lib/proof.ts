import 'server-only';
import { admin, BUCKET } from '@/lib/server';
import { alertStaff } from '@/lib/alert';

const EXT = /\.(pdf|jpg|jpeg|png|heic|webp)$/i;
export const OWNER_KINDS = ['photo_id', 'proof_of_payment', 'authority', 'other'];

export const summonsOf = (claim: any): string[] =>
  claim.summons_numbers?.length ? claim.summons_numbers : claim.violation_number ? [claim.violation_number] : [];

type Out = { status: number; body: any };

// One-time signed upload URL into the private bucket.
export async function signUpload(claim: any, b: any, kinds: string[] = OWNER_KINDS): Promise<Out> {
  if (!kinds.includes(b.kind)) return { status: 400, body: { error: 'Bad document type.' } };
  const fileName = String(b.fileName || '');
  if (!EXT.test(fileName)) return { status: 400, body: { error: 'Upload a PDF or image.' } };
  if (b.summons && !summonsOf(claim).includes(String(b.summons))) return { status: 400, body: { error: 'That record is not part of this claim.' } };
  const sub = b.summons ? `${String(b.summons).replace(/[^\w]/g, '')}/` : '';
  const path = `${claim.id}/${b.kind}/${sub}${Date.now()}-${fileName.replace(/[^\w.\-]/g, '_')}`;
  const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { status: 500, body: { error: 'Upload unavailable.' } };
  return { status: 200, body: { path, token: data.token } };
}

// Records a file after the browser finished uploading it. With `summons`, the file is filed under that
// one record. The same file can be recorded for several records (one receipt often covers several).
// `cantFind` marks a record as "can't find proof" instead of attaching a file.
// `by` names who did it when it was not the owner (their accountant, through an upload-only link).
export async function recordDocument(claim: any, b: any, opts: { kinds?: string[]; by?: string } = {}): Promise<Out> {
  const kinds = opts.kinds || OWNER_KINDS;
  const who = opts.by ? `Uploaded by ${opts.by} (accountant link).` : '';
  const all = summonsOf(claim);
  const summons = b.summons ? String(b.summons) : null;
  if (summons && !all.includes(summons)) return { status: 400, body: { error: 'That record is not part of this claim.' } };

  if (typeof b.cantFind === 'boolean') {
    if (!summons) return { status: 400, body: { error: 'Pick a record.' } };
    await admin.from('refund_records').update({ proof_unavailable: b.cantFind }).eq('claim_id', claim.id).eq('ticket_number', summons);
    if (b.cantFind) {
      await alertStaff(claim, opts.by ? 'Accountant can’t find a receipt' : 'Owner can’t find a receipt', [`Record ${summons}: request the payment record from the agency.`, opts.by ? `Marked by ${opts.by} (accountant link).` : '']);
    }
    return { status: 200, body: { ok: true } };
  }

  if (!kinds.includes(b.kind)) return { status: 400, body: { error: 'Bad document type.' } };
  const path = String(b.path || '');
  if (!path.startsWith(`${claim.id}/${b.kind}/`)) return { status: 400, body: { error: 'Bad path.' } };
  const { error } = await admin.from('documents').insert({
    claim_id: claim.id, kind: b.kind, storage_path: path, file_name: b.fileName || null, summons_number: summons,
  });
  if (error) return { status: 500, body: { error: 'Could not record upload.' } };
  if (summons) await admin.from('refund_records').update({ proof_unavailable: false }).eq('claim_id', claim.id).eq('ticket_number', summons);
  if (b.kind === 'proof_of_payment') {
    const { data: have } = await admin.from('documents').select('summons_number').eq('claim_id', claim.id).eq('kind', 'proof_of_payment');
    const covered = new Set((have || []).map((x: any) => x.summons_number).filter(Boolean)).size;
    await alertStaff(claim, 'Receipt uploaded', [`${summons ? `Record ${summons}` : 'Whole claim'}: ${b.fileName || 'file'}`, all.length > 1 ? `${covered} of ${all.length} records now have a receipt.` : '', who]);
  } else {
    await alertStaff(claim, 'Document uploaded', [`${String(b.kind).replace(/_/g, ' ')}: ${b.fileName || 'file'}`]);
  }
  return { status: 200, body: { ok: true } };
}

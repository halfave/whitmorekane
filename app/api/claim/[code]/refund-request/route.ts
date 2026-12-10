import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { admin, loadClaim, isSigned, publicView, BUCKET } from '@/lib/server';
import { ppu1ForClaim, ppu1Fields } from '@/lib/packet';
import { buildPpu1 } from '@/lib/ppu1';
import { alertStaff } from '@/lib/alert';

const pdfResponse = (bytes: Uint8Array | Buffer, name: string) =>
  new NextResponse(Buffer.from(bytes), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${name}"`, 'cache-control': 'no-store' },
  });

// GET: the owner's agency refund request (PPU1). Draft until signed; after signing, the frozen signed copy.
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  // Demo claim: the real agency form filled with sample details. Nothing is stored.
  if (code.toUpperCase() === 'DEMO') {
    const demo = await buildPpu1({
      requestorName: 'Jordan Sample', phone: '(212) 555-0100', email: 'jordan@example.com',
      mailingAddress: 'c/o Whitmore Kane, 30-10 41st Avenue, Suite 218, Long Island City, NY 11101',
      respondent: 'SAMPLE OWNER LLC', summons: 'DEMO0001X', reason: 'overpayment', signaturePng: null, signedAt: null,
    }, ['DEMO0001X', 'DEMO0002X', 'DEMO0003X']);
    return pdfResponse(demo, 'Refund-request-DEMO.pdf');
  }
  const claim = await loadClaim(code, req.nextUrl.searchParams.get('zip'));
  if (!claim || !isSigned(claim.status)) return NextResponse.json({ error: 'Not available.' }, { status: 403 });
  // ?fields=1: what the form says, so the portal can show it as a page instead of a PDF viewer.
  if (req.nextUrl.searchParams.get('fields')) {
    const f = await ppu1Fields(claim.id);
    if (!f) return NextResponse.json({ error: 'Not available.' }, { status: 400 });
    return NextResponse.json({ requestorName: f.requestorName, phone: f.phone, email: f.email, mailingAddress: f.mailingAddress, respondent: f.respondent, summons: f.summons, reason: 'Overpayment', agency: claim.agency_name || 'OATH Hearings Division' });
  }
  const name = `Refund-request-${claim.claim_code}.pdf`;
  if (claim.refund_request_pdf_path) {
    const { data } = await admin.storage.from(BUCKET).download(claim.refund_request_pdf_path);
    if (data) return pdfResponse(Buffer.from(await data.arrayBuffer()), name);
  }
  const bytes = await ppu1ForClaim(claim.id);
  if (!bytes) return NextResponse.json({ error: 'Not available.' }, { status: 400 });
  return pdfResponse(bytes, name);
}

// POST: owner signs the refund request with the signature they drew on the agreement.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json();
  const claim = await loadClaim(code, b.zip);
  if (!claim || !isSigned(claim.status)) return NextResponse.json({ error: 'Sign the authorization first.' }, { status: 403 });
  if (!b.certify) return NextResponse.json({ error: 'Please confirm the certification.' }, { status: 400 });
  const sig = String(b.signaturePng || '');
  if (!claim.refund_request_signed_at && (!sig.startsWith('data:image/png;base64,') || sig.length > 300_000)) return NextResponse.json({ error: 'Please sign in the box.' }, { status: 400 });
  const { count } = await admin.from('claimant_info').select('claim_id', { count: 'exact', head: true }).eq('claim_id', claim.id);
  if (!count) return NextResponse.json({ error: 'Complete your information first.' }, { status: 400 });

  if (!claim.refund_request_signed_at) {
    // The phone number on the agency form, entered on this step.
    const phone = String(b.phone || '').replace(/[^\d()+\-. ]/g, '').trim().slice(0, 25);
    if (phone) await admin.from('claimant_info').update({ phone }).eq('claim_id', claim.id);
    const { data: a } = await admin.from('authorizations').select('signer_name,signer_email').eq('claim_id', claim.id).order('signed_at', { ascending: false }).limit(1);
    const patch: any = {
      refund_request_signed_at: new Date().toISOString(),
      refund_request_signature_png: sig,
      refund_request_signer: a?.[0]?.signer_name || null,
      refund_request_ip: req.headers.get('x-forwarded-for')?.split(',')[0] || null,
      refund_request_ua: req.headers.get('user-agent'),
      status: claim.status === 'signed' ? 'info_submitted' : claim.status,
    };
    await admin.from('claims').update(patch).eq('id', claim.id);
    Object.assign(claim, patch);
    await alertStaff(claim, 'Refund request signed: ready to file', [`Signed by ${patch.refund_request_signer || 'the owner'}.`]);

    // Freeze the signed form: store the exact PDF and its fingerprint, then email a copy.
    const bytes = await ppu1ForClaim(claim.id);
    if (bytes) {
      const file = `Refund-request-${claim.claim_code}-signed.pdf`;
      const path = `${claim.id}/ppu1/${Date.now()}-${file}`;
      const up = await admin.storage.from(BUCKET).upload(path, Buffer.from(bytes), { contentType: 'application/pdf' });
      if (!up.error) {
        const digest = createHash('sha256').update(Buffer.from(bytes)).digest('hex');
        await admin.from('claims').update({ refund_request_pdf_path: path, refund_request_sha256: digest }).eq('id', claim.id);
        await admin.from('documents').insert({ claim_id: claim.id, kind: 'ppu1', storage_path: path, file_name: file });
        Object.assign(claim, { refund_request_pdf_path: path, refund_request_sha256: digest });
      }
      // No email for this one: the signed copy is on the owner's claim page, and they hear from us when it is filed.
    }
  }
  return NextResponse.json(await publicView(claim));
}

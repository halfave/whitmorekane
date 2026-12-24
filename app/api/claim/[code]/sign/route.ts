import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, publicView, isSigned, claimAgreement, BUCKET } from '@/lib/server';
import { AGREEMENT_VERSION, sha256 } from '@/lib/agreement';
import { draftCookieName } from '@/lib/drafts';
import { ESIGN_VERSION } from '@/lib/esign';
import { agreementPdf } from '@/lib/agreementPdf';
import { sendMail } from '@/lib/mail';
import { greetName } from '@/lib/emailTemplates';
import { alertStaff } from '@/lib/alert';
import { confirmToken } from '@/lib/confirm';
import { emailLooksDeliverable } from '@/lib/emailCheck';

export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json();
  const claim = await loadClaim(code, b.zip);
  if (!claim) return NextResponse.json({ error: 'Claim not found.' }, { status: 404 });
  if (isSigned(claim.status)) return NextResponse.json(await publicView(claim));

  const name = String(b.signerName || '').trim();
  const email = String(b.signerEmail || '').trim().toLowerCase();
  const png = String(b.signaturePng || '');
  if (!name || !email || !b.accept || !b.esignConsent) return NextResponse.json({ error: 'Name, email and both confirmations are required.' }, { status: 400 });
  if (!png.startsWith('data:image/png;base64,') || png.length > 300_000) return NextResponse.json({ error: 'Please draw your signature.' }, { status: 400 });

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email.' }, { status: 400 });
  if (!(await emailLooksDeliverable(email))) return NextResponse.json({ error: 'That email address doesn’t look right. Check for a typo after the @.' }, { status: 400 });

  // The owner signs the version their page showed them. If the current version changed while the page was open
  // (or the page is an old copy), nothing is signed: they are sent back to read the current text.
  const { version, text } = claimAgreement(claim);
  if (String(b.agreementVersion || AGREEMENT_VERSION) !== version) {
    return NextResponse.json({ error: 'The agreement was updated while this page was open. Please read the current version below, then sign.', reload: true }, { status: 409 });
  }
  const hash = await sha256(text);
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || null;
  const ua = req.headers.get('user-agent');
  const now = new Date();
  const { data: auth, error } = await admin.from('authorizations').insert({
    claim_id: claim.id,
    agreement_version: version,
    agreement_sha256: hash,
    agreement_text: text,
    signer_name: name,
    signer_title: b.signerTitle || null,
    signer_email: email,
    typed_signature: name,
    signature_png: png,
    ip, user_agent: ua,
    esign_consent_at: now.toISOString(),
    esign_disclosure_version: ESIGN_VERSION,
    // Confirmed afterwards, from the button in the signed-copy email.
    email_verified_at: null,
  }).select('id, signed_at').single();
  if (error || !auth) return NextResponse.json({ error: 'Could not save your signature. Please try again.' }, { status: 500 });

  await admin.from('claims').update({ status: 'signed' }).eq('id', claim.id);
  claim.status = 'signed';

  // Signed copy: stored privately and emailed to the signer.
  try {
    const bytes = await agreementPdf({
      text, signerName: name, signerTitle: b.signerTitle || null, signerEmail: email, signaturePng: png,
      signedAt: new Date(auth.signed_at || now), ip, userAgent: ua, sha256: hash, version,
      claimCode: claim.claim_code, esignVersion: ESIGN_VERSION, emailVerifiedAt: null,
    });
    const file = `Whitmore-Kane-Agreement-${claim.claim_code}.pdf`;
    const path = `${claim.id}/other/${Date.now()}-${file}`;
    const up = await admin.storage.from(BUCKET).upload(path, Buffer.from(bytes), { contentType: 'application/pdf' });
    if (!up.error) await admin.from('documents').insert({ claim_id: claim.id, kind: 'other', storage_path: path, file_name: file });
    // Sent an hour later, so it doesn't pull the owner out of the receipts step they go straight into.
    const mail = {
      to: email,
      template: 'wk-signed-agreement' as const,
      url: `https://whitmorekane.com/confirm?c=${claim.claim_code}&a=${auth.id}&t=${confirmToken(auth.id, email)}`,
      vars: { OWNER_NAME: greetName(name), RESPONDENT: claim.respondent_name, CLAIM_CODE: claim.claim_code },
      attachments: [{ filename: file, content: bytes }],
    };
    const sent = (await sendMail({ ...mail, scheduledAt: 'in 1 hour' })) || (await sendMail(mail));
    if (sent) await admin.from('authorizations').update({ copy_emailed_at: new Date().toISOString() }).eq('id', auth.id);
  } catch { /* the signature record is saved; the copy can be resent by staff */ }

  await alertStaff(claim, 'Agreement signed', [`Signed by ${name}${b.signerTitle ? `, ${b.signerTitle}` : ''}\n${email}`]);
  const res = NextResponse.json(await publicView(claim));
  res.cookies.set(draftCookieName(claim.claim_code), '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/claim', maxAge: 0 });
  return res;
}

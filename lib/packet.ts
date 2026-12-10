import 'server-only';
import { admin } from '@/lib/server';
import { buildPpu1 } from '@/lib/ppu1';

// Builds OATH's PPU1 refund request from everything we know about the claim.
// Works before the owner signs (draft); signature and date are stamped only once they sign the refund request.
// Reason is always overpayment.
export async function ppu1Fields(claimId: string) {
  const [{ data: c }, { data: info }, { data: auths }] = await Promise.all([
    admin.from('claims').select('*').eq('id', claimId).single(),
    admin.from('claimant_info').select('*').eq('claim_id', claimId).maybeSingle(),
    admin.from('authorizations').select('*').eq('claim_id', claimId).order('signed_at', { ascending: false }).limit(1),
  ]);
  if (!c) return null;
  const a = auths?.[0];
  const signed = !!c.refund_request_signed_at;
  // The agency's check always comes to the firm; the env var only overrides the address.
  const firm = process.env.FIRM_MAILING_ADDRESS || '30-10 41st Avenue, Suite 218, Long Island City, NY 11101';
  const base = {
    requestorName: a?.signer_name || info?.contact_name || '',
    phone: info?.phone || null,
    email: a?.signer_email || info?.email || '',
    // The agency mails the check to us; we verify it and forward it to the owner (agreement §4).
    mailingAddress: firm ? `c/o Whitmore Kane, ${firm}` : info?.mailing_address || '',
    respondent: c.respondent_name,
    reason: 'overpayment',
    // The signature drawn on the refund request itself (older claims fall back to the agreement signature).
    signaturePng: signed ? c.refund_request_signature_png || a?.signature_png : null,
    signedAt: signed ? new Date(c.refund_request_signed_at) : null,
  };
  // The agency form has room for one summons, so a bundled claim gets one form per summons in a single PDF.
  const summons: string[] = (c.summons_numbers?.length ? c.summons_numbers : [c.violation_number]).filter(Boolean);
  return { ...base, summons };
}

export async function ppu1ForClaim(claimId: string) {
  const f = await ppu1Fields(claimId);
  if (!f) return null;
  return buildPpu1({ ...f, summons: f.summons[0] || '' }, f.summons);
}

import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { currentAgreement } from '@/lib/agreement';

// Service-role client. Server routes only; never import from a client component.
export const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
);

export const BUCKET = 'claim-docs';

export async function loadClaim(code: string, zip?: string | null) {
  const { data, error } = await admin
    .from('claims')
    .select('*')
    .eq('claim_code', String(code || '').replace(/[^a-z0-9]/gi, '').toUpperCase())
    .maybeSingle();
  if (error || !data) return null;
  // Compare 5-digit ZIPs so "10001-1234" or stray spaces still match.
  const z5 = (v: any) => String(v || '').replace(/\D/g, '').slice(0, 5);
  if (data.respondent_zip && z5(zip) !== z5(data.respondent_zip)) return null;
  return data;
}

// The short name owners know an issuing agency by, for "DOB violation 0XXXXXXX".
function shortAgency(a?: string | null) {
  const s = String(a || '').toUpperCase();
  if (s.includes('BUILDINGS')) return 'DOB';
  if (s.includes('FIRE')) return 'FDNY';
  if (s.includes('SANITATION') || s.startsWith('DOS')) return 'Sanitation';
  if (s.startsWith('DEP')) return 'DEP';
  if (s.includes('TRANSPORTATION')) return 'DOT';
  if (s.includes('DOHMH')) return 'Health Department';
  return null;
}

const SIGNED = ['signed', 'info_submitted', 'filed', 'paid', 'closed', 'credit_applied'];
export const isSigned = (status: string) => SIGNED.includes(status);

// The agreement this claim's owner is shown and would sign right now. The claim page displays this exact text
// and the sign route hashes this exact text, so what is read is what is signed.
export const claimAgreement = (c: any) =>
  currentAgreement({ respondent: c.respondent_name, amount: Number(c.amount || 0), feePct: Number(c.fee_pct), code: c.claim_code });

// What the owner sees. Identifying details stay hidden until they sign.
export async function publicView(c: any) {
  const signed = isSigned(c.status);
  let hasInfo = false;
  let hasForwardAddress = false;
  let docs: string[] = [];
  let records: any[] = [];
  let check: any = null;
  let fee: any = null;
  const summons: string[] = c.summons_numbers?.length ? c.summons_numbers : c.violation_number ? [c.violation_number] : [];
  if (signed) {
    const [{ data: info }, { data: d }, { data: recs }] = await Promise.all([
      admin.from('claimant_info').select('mailing_address').eq('claim_id', c.id).maybeSingle(),
      admin.from('documents').select('kind,summons_number,file_name,storage_path,uploaded_at').eq('claim_id', c.id).order('uploaded_at'),
      admin.from('refund_records').select('ticket_number,issuing_agency,violation_date,property_address,property_borough,paid_amount,penalty_imposed,credit,proof_unavailable').eq('claim_id', c.id),
    ]);
    // "Refund issued": the agency's check is out, held by us (the usual case) or by the owner.
    const issued = ['paid', 'closed'].includes(c.status);
    if (issued || c.owner_reported_check_at) {
      check = {
        amount: c.check_amount != null ? Number(c.check_amount) : null,
        number: c.check_number || null,
        issuedOn: c.check_issued_on || null,
        receivedOn: c.check_received_on || null,
        mailedOn: c.check_forwarded_on || null,
        hasImage: (d || []).some((x: any) => x.kind === 'refund_check'),
      };
    }
    if (issued) {
      const { data: l } = await admin.from('claim_ledger').select('*').eq('claim_id', c.id).maybeSingle();
      // The fee exists only once staff have confirmed the check amount and invoiced it.
      // (Claims closed before invoices were recorded keep the figure worked out from the check.)
      const recovered = Number(l?.refunded || 0) + Number(l?.offset || 0) || Number(c.check_amount || 0);
      const total = Number(l?.fee_invoiced || 0) || (c.status === 'closed' ? Math.round(recovered * Number(c.fee_pct)) / 100 : 0);
      const settled = Number(l?.fee_paid || 0) + Number(l?.fee_waived || 0);
      if (total > 0) fee = { total, paid: settled >= total - 0.005, due: Math.max(0, Math.round((total - settled) * 100) / 100), payUrl: c.fee_payment_url || null, ach: !!c.fee_payment_url || !!process.env.STRIPE_SECRET_KEY };
    }
    hasInfo = !!info;
    hasForwardAddress = !!info?.mailing_address;
    docs = Array.from(new Set((d || []).map((x: any) => x.kind)));
    // One line per summons, each with its own proof of payment.
    const proofs = (d || []).filter((x: any) => x.kind === 'proof_of_payment');
    const whole = proofs.filter((x: any) => !x.summons_number);
    const R = new Map((recs || []).map((r: any) => [r.ticket_number, r]));
    records = summons.map((n) => {
      const r: any = R.get(n);
      const mine = proofs.filter((x: any) => x.summons_number === n);
      const p = mine[mine.length - 1] || (summons.length === 1 ? whole[whole.length - 1] : null);
      return {
        summons: n,
        year: r?.violation_date ? Number(String(r.violation_date).slice(0, 4)) : c.violation_date && summons.length === 1 ? Number(String(c.violation_date).slice(0, 4)) : null,
        property: r ? [r.property_address, r.property_borough && r.property_borough[0] + r.property_borough.slice(1).toLowerCase()].filter(Boolean).join(', ') : summons.length === 1 ? c.property_address : null,
        paid: r?.paid_amount != null ? Number(r.paid_amount) : summons.length === 1 && c.amount_paid != null ? Number(c.amount_paid) : null,
        credit: r?.credit != null ? Number(r.credit) : summons.length === 1 ? Number(c.amount) : null,
        proof: p ? { fileName: p.file_name || 'Uploaded file', path: p.storage_path } : null,
        cantFind: !!r?.proof_unavailable,
        agency: shortAgency(r?.issuing_agency),
      };
    });
  }
  return {
    code: c.claim_code,
    respondent: c.respondent_name,
    amount: Number(c.amount),
    agency: signed ? c.agency_name || c.agency_label : c.agency_label,
    feePct: Number(c.fee_pct),
    status: c.status,
    signed,
    hasInfo,
    hasForwardAddress,
    docs,
    records,
    check,
    fee,
    // Who has the agency's check. Empty until it is known; treated as the Firm once the refund is issued.
    checkHolder: c.check_holder === 'owner' ? 'owner' : ['paid', 'closed'].includes(c.status) || c.check_holder === 'firm' ? 'firm' : null,
    ownerReportedCheck: !!c.owner_reported_check_at,
    canReportCheck: c.status === 'filed' && !c.check_holder && !c.owner_reported_check_at,
    agreement: signed ? null : claimAgreement(c),
    refundRequestSigned: !!c.refund_request_signed_at,
    filedAt: c.filed_at,
    respondentAddress: signed ? c.respondent_address || null : null,
    details: signed
      ? {
          summons,
          property: c.property_address,
          penalty: c.penalty_imposed != null ? Number(c.penalty_imposed) : null,
          paid: c.amount_paid != null ? Number(c.amount_paid) : null,
        }
      : null,
  };
}

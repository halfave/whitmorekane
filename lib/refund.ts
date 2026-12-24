import 'server-only';
import { admin } from '@/lib/server';
import { feeDueWhenOwnerHoldsCheck } from '@/lib/agreement';
import { ownerInvoiceMail } from '@/lib/ownerMail';

const usd = (n: any) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

// Why a fee should not be invoiced automatically, or null when it can be.
// Agreements before 2026-12-23a make the fee due when the check reaches the Firm, so when the owner holds the
// check staff decide case by case.
export async function invoiceReviewNote(c: { id: string; check_holder?: string | null }) {
  if (c.check_holder !== 'owner') return null;
  const { data: a } = await admin.from('authorizations').select('agreement_version').eq('claim_id', c.id).order('signed_at', { ascending: false }).limit(1);
  const v = a?.[0]?.agreement_version;
  if (feeDueWhenOwnerHoldsCheck(v)) return null;
  return v ? 'Signed on older agreement. Review before invoicing.' : 'No signed agreement on file. Review before invoicing.';
}

// Invoices the fee once: fee_pct of the confirmed Recovered Amount (refund confirmed by staff, plus any offsets).
// A claim can only ever hold one fee invoice (unique index), so a double click or a second request does nothing.
export async function invoiceFee(claimId: string): Promise<{ invoiced?: number; already?: boolean; nothing?: boolean }> {
  const [{ data: c }, { data: l }] = await Promise.all([
    admin.from('claims').select('fee_pct').eq('id', claimId).single(),
    admin.from('claim_ledger').select('*').eq('claim_id', claimId).single(),
  ]);
  if (Number(l?.fee_invoiced || 0) > 0) return { already: true };
  const recovered = Number(l?.refunded || 0) + Number(l?.offset || 0);
  const fee = Math.round(recovered * Number(c?.fee_pct || 0)) / 100;
  if (!(fee > 0)) return { nothing: true };
  const { error } = await admin.from('payments').insert({
    claim_id: claimId, kind: 'fee_invoiced', amount: fee,
    notes: `${Number(c?.fee_pct)}% of ${usd(recovered)} recovered (refunded ${usd(l?.refunded)} + offset ${usd(l?.offset)})`,
  });
  if (error) return { already: true };
  await ownerInvoiceMail(claimId);
  return { invoiced: fee };
}

// When the owner holds the check there is nothing to mail, so the claim closes once the fee is settled.
// Returns true if this call closed it.
export async function closeIfOwnerSettled(claimId: string) {
  const [{ data: c }, { data: l }] = await Promise.all([
    admin.from('claims').select('status,check_holder').eq('id', claimId).single(),
    admin.from('claim_ledger').select('*').eq('claim_id', claimId).single(),
  ]);
  if (c?.check_holder !== 'owner' || c.status !== 'paid') return false;
  const invoiced = Number(l?.fee_invoiced || 0);
  if (!(invoiced > 0) || Number(l?.fee_paid || 0) + Number(l?.fee_waived || 0) < invoiced - 0.005) return false;
  const { data } = await admin.from('claims').update({ status: 'closed' }).eq('id', claimId).eq('status', 'paid').eq('check_holder', 'owner').select('id');
  return !!data?.length;
}

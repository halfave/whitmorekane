import 'server-only';
import { admin } from '@/lib/server';
import { sendMail } from '@/lib/mail';
import { greetName, type TemplateId, type Vars } from '@/lib/emailTemplates';

const usd = (n: any) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

// Sends the claim's most recent signer one of the owner emails. Best-effort; never throws.
async function mailOwner(claimId: string, template: TemplateId, vars: (c: any) => Vars) {
  try {
    const [{ data: c }, { data: a }] = await Promise.all([
      admin.from('claims').select('*').eq('id', claimId).single(),
      admin.from('authorizations').select('signer_name,signer_email').eq('claim_id', claimId).order('signed_at', { ascending: false }).limit(1),
    ]);
    const to = a?.[0]?.signer_email;
    if (!c || !to || !c.claim_code) return;
    await sendMail({ to, template, url: `https://whitmorekane.com/claim/${c.claim_code}`, vars: { OWNER_NAME: greetName(a?.[0]?.signer_name), CLAIM_CODE: c.claim_code, ...vars(c) } });
  } catch { /* best-effort */ }
}

// Emails the owner when staff marks their claim as filed. Mailed shows on the owner's claim page.
export async function ownerStatusMail(claimId: string, status: string, prev?: string | null) {
  if (status === prev) return;
  // Moving a claim back to filed from a later stage is a correction, not news.
  if (status === 'filed' && !['paid', 'closed', 'credit_applied'].includes(prev || '')) await mailOwner(claimId, 'wk-filed', (c) => ({ RESPONDENT: c.respondent_name }));
}

// Sent when the fee is invoiced, which only happens after staff confirm the check amount.
// Firm holds the check: "your check has arrived" (pay, then we mail it). Owner holds it: no mailing wording.
export async function ownerInvoiceMail(claimId: string) {
  const { data: c } = await admin.from('claims').select('check_holder').eq('id', claimId).single();
  await mailOwner(claimId, c?.check_holder === 'owner' ? 'wk-refund-confirmed' : 'wk-check-arrived',
    (c) => ({ RESPONDENT: c.respondent_name, FEE_PCT: String(Number(c.fee_pct)), FOR_AMOUNT: c.check_amount ? ` for ${usd(c.check_amount)}` : '' }));
}

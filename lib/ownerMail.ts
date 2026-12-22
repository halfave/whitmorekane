import 'server-only';
import { admin } from '@/lib/server';
import { sendMail } from '@/lib/mail';
import { greetName, type TemplateId, type Vars } from '@/lib/emailTemplates';

const usd = (n: any) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

// Sends the claim's most recent signer one of the owner emails. Best-effort; never throws.
async function mailOwner(claimId: string, template: TemplateId, vars: (c: any) => Vars | null) {
  try {
    const [{ data: c }, { data: a }] = await Promise.all([
      admin.from('claims').select('*').eq('id', claimId).single(),
      admin.from('authorizations').select('signer_name,signer_email').eq('claim_id', claimId).order('signed_at', { ascending: false }).limit(1),
    ]);
    const to = a?.[0]?.signer_email;
    if (!c || !to || !c.claim_code) return;
    const v = vars(c);
    if (!v) return;
    await sendMail({ to, template, url: `https://whitmorekane.com/claim/${c.claim_code}`, vars: { OWNER_NAME: greetName(a?.[0]?.signer_name), CLAIM_CODE: c.claim_code, ...v } });
  } catch { /* best-effort */ }
}

// Emails the owner when staff moves their claim to a stage they care about: filed, and check arrived.
// Mailed shows on the owner's claim page.
export async function ownerStatusMail(claimId: string, status: string, prev?: string | null) {
  if (status === prev) return;
  // Moving a claim back to filed from a later stage is a correction, not news.
  if (status === 'filed' && !['paid', 'closed'].includes(prev || '')) await mailOwner(claimId, 'wk-filed', (c) => ({ RESPONDENT: c.respondent_name }));
  if (status === 'paid') await mailOwner(claimId, 'wk-check-arrived', (c) => ({ RESPONDENT: c.respondent_name, FEE_PCT: String(Number(c.fee_pct)), FOR_AMOUNT: c.check_amount ? ` for ${usd(c.check_amount)}` : '' }));
}

// Emails the owner when the fee payment link is added after their check has already arrived.
export async function ownerPayLinkMail(claimId: string) {
  await mailOwner(claimId, 'wk-pay-online', (c) => (c.fee_payment_url ? { FEE_PCT: String(Number(c.fee_pct)) } : null));
}

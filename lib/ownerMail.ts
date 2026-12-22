import 'server-only';
import { admin } from '@/lib/server';
import { sendMail } from '@/lib/mail';

const usd = (n: any) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

// Names typed in all capitals read as shouting in a greeting.
const greet = (n?: string | null) => {
  const t = (n || '').trim();
  return `Hi ${t && t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s'-])[a-z]/g, (m) => m.toUpperCase()) : t},`.replace(' ,', ',');
};

// Subject, heading, body and button for each stage the owner is emailed about.
export function ownerStatusTemplates(c: any): Record<string, { subject: string; heading: string; body: string; cta: string }> {
  return {
      filed: {
        subject: `We filed your refund request – claim ${c.claim_code}`, heading: 'Your refund request is filed',
        body: `We filed your refund request for ${c.respondent_name} with the agency today.\n\nChecks are typically issued 3 to 4 weeks after a claim is accepted. We handle any questions the agency has and will email you as soon as the check arrives. There is nothing you need to do right now.\n\nTo check your status, use your claim code (${c.claim_code}) and the ZIP code printed on your letter.`,
        cta: 'Check your claim status',
      },
      paid: {
        subject: `Your check has arrived – claim ${c.claim_code}`, heading: 'Your check has arrived',
        body: `Good news. We received and verified the agency's check${c.check_amount ? ` for ${usd(c.check_amount)}` : ''}, made out to ${c.respondent_name}.\n\nOpen your claim to see the check, confirm where to mail it and pay our ${Number(c.fee_pct)}% fee by check or ACH. We mail your check uncashed by certified mail the business day your payment clears.\n\nYou will need your claim code (${c.claim_code}) and ZIP code.`,
        cta: 'See your check',
      },
      closed: {
        subject: `Your check is in the mail – claim ${c.claim_code}`, heading: 'Your check is on its way',
        body: `We mailed your check today, uncashed, by certified mail. Thank you for working with us.\n\nIf it has not arrived within 7 business days, reply to this email with your claim code.`,
        cta: 'View your claim',
      },
    };
}

// Emails the owner when staff moves their claim to a stage they care about. Best-effort; never throws.
export async function ownerStatusMail(claimId: string, status: string, prev?: string | null) {
  try {
    // Filing and the check's arrival are emailed; mailed shows on the owner's claim page.
    if (status === prev || !['filed', 'paid'].includes(status)) return;
    // Moving a claim back to filed from a later stage is a correction, not news.
    if (status === 'filed' && ['paid', 'closed'].includes(prev || '')) return;
    const [{ data: c }, { data: a }] = await Promise.all([
      admin.from('claims').select('*').eq('id', claimId).single(),
      admin.from('authorizations').select('signer_name,signer_email').eq('claim_id', claimId).order('signed_at', { ascending: false }).limit(1),
    ]);
    const to = a?.[0]?.signer_email;
    if (!c || !to || !c.claim_code) return;
    const hi = greet(a?.[0]?.signer_name);
    const url = `https://whitmorekane.com/claim/${c.claim_code}`;
    const sign = 'Whitmore Kane\nclaims@whitmorekane.com';
    const M = ownerStatusTemplates(c);
    const m = M[status];
    await sendMail({ to, subject: m.subject, heading: m.heading, cta: { label: m.cta, url }, text: `${hi}\n\n${m.body}\n\n${sign}` });
  } catch { /* best-effort */ }
}

// Emails the owner when the fee payment link is added after their check has already arrived.
export async function ownerPayLinkMail(claimId: string) {
  try {
    const [{ data: c }, { data: a }] = await Promise.all([
      admin.from('claims').select('*').eq('id', claimId).single(),
      admin.from('authorizations').select('signer_name,signer_email').eq('claim_id', claimId).order('signed_at', { ascending: false }).limit(1),
    ]);
    const to = a?.[0]?.signer_email;
    if (!c || !to || !c.claim_code || !c.fee_payment_url) return;
    await sendMail({
      to,
      subject: `You can now pay online – claim ${c.claim_code}`,
      heading: 'You can now pay online',
      cta: { label: 'Open your claim', url: `https://whitmorekane.com/claim/${c.claim_code}` },
      text: `${`Hi ${a?.[0]?.signer_name || ''},`.replace(' ,', ',')}\n\nA secure payment link is now in your claim. Open it to see your check and pay our ${Number(c.fee_pct)}% fee online by bank transfer instead of mailing a check. We mail your check uncashed by certified mail the business day your payment clears.\n\nYou will need your claim code (${c.claim_code}) and ZIP code.\n\nWhitmore Kane\nclaims@whitmorekane.com`,
    });
  } catch { /* best-effort */ }
}

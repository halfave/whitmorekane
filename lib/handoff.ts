import 'server-only';
import { randomBytes } from 'crypto';
import { admin, isSigned, publicView } from '@/lib/server';
import { sendMail } from '@/lib/mail';
import { alertStaff } from '@/lib/alert';

const SITE = 'https://whitmorekane.com';
const usd = (n: any) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_PER_DAY = 3;

// Who signed the agreement: the person the accountant knows.
async function signerOf(claimId: string) {
  const { data } = await admin.from('authorizations').select('signer_name,signer_email').eq('claim_id', claimId).order('signed_at', { ascending: false }).limit(1);
  return data?.[0] || null;
}

// What the person holding an upload-only link sees: which payments need a record, and nothing about the agreement or the refund.
export async function recordsView(claim: any) {
  const v = await publicView(claim);
  const signer = await signerOf(claim.id);
  return {
    respondent: claim.respondent_name,
    owner: signer?.signer_name || null,
    closed: ['paid', 'closed'].includes(claim.status),
    records: (v.records || []).map((r: any) => ({ ...r, credit: null })),
  };
}

// Finds the claim behind an upload-only link. Null if the link is unknown, expired, or the claim is not signed.
export async function loadHandoff(token: string, touch = false) {
  const t = String(token || '');
  if (!/^[A-Za-z0-9_-]{30,80}$/.test(t)) return null;
  const { data: h } = await admin.from('record_handoffs').select('*').eq('token', t).maybeSingle();
  if (!h || new Date(h.expires_at).getTime() < Date.now()) return null;
  const { data: claim } = await admin.from('claims').select('*').eq('id', h.claim_id).maybeSingle();
  if (!claim || !isSigned(claim.status)) return null;
  if (touch) {
    await admin.from('record_handoffs').update({ last_opened_at: new Date().toISOString(), open_count: Number(h.open_count || 0) + 1 }).eq('id', h.id);
    if (!h.last_opened_at) await alertStaff(claim, 'Accountant opened the upload link', [`Sent to ${h.email}.`]);
  }
  return { handoff: h, claim };
}

// Creates the link and emails it. The owner must already have signed.
export async function sendHandoff(claim: any, rawEmail: string): Promise<{ status: number; body: any }> {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 200) return { status: 400, body: { error: 'Enter a valid email address.' } };
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { count } = await admin.from('record_handoffs').select('id', { count: 'exact', head: true }).eq('claim_id', claim.id).gte('created_at', since);
  if ((count || 0) >= MAX_PER_DAY) return { status: 429, body: { error: 'You’ve sent this a few times today. Email claims@whitmorekane.com and we’ll help.' } };

  const token = randomBytes(24).toString('base64url');
  const { error } = await admin.from('record_handoffs').insert({ claim_id: claim.id, token, email });
  if (error) return { status: 500, body: { error: 'Could not create the link. Please try again.' } };

  const [v, signer] = await Promise.all([publicView(claim), signerOf(claim.id)]);
  const recs = (v.records || []).filter((r: any) => !r.proof);
  const list = recs.length ? recs : v.records || [];
  const n = list.length;
  const who = signer?.signer_name || claim.respondent_name;
  const lines = list.map((r: any) =>
    `• Summons ${r.summons}${r.paid != null ? `, paid ${usd(r.paid)}` : ''}${r.year ? ` (issued ${r.year})` : ''}${r.property ? `, ${r.property}` : ''}`).join('\n');
  const url = `${SITE}/records/${token}`;
  const ok = await sendMail({
    to: email,
    subject: `${who} asked you for ${n === 1 ? 'a payment record' : `${n} payment records`} (5 minutes)`,
    heading: n === 1 ? 'One payment record needed' : `${n} payment records needed`,
    cta: { label: n === 1 ? 'Upload the record' : 'Upload the records', url },
    text: [
      `${who} is claiming a refund from New York City for ${claim.respondent_name} and asked us to send you this. We need proof of ${n === 1 ? 'this payment' : 'these payments'}:`,
      lines,
      `Any one of these works for each payment:\n1. The CityPay receipt email. Search your inbox for "CityPay" or noreply@finance.nyc.gov.\n2. The cancelled check, front and back.\n3. The bank or card statement line showing the payment. Black out everything else.`,
      `Use the button below to upload. There is no account to create and nothing to sign.\n${url}`,
      `Can't find one? Click "I can't find this one" next to that payment and we will request the record from the City.`,
      `Questions? Reply to this email.`,
      'Whitmore Kane\nclaims@whitmorekane.com',
    ].join('\n\n'),
  });
  if (!ok) {
    await admin.from('record_handoffs').delete().eq('token', token);
    return { status: 502, body: { error: 'We could not send that email. Check the address and try again.' } };
  }
  await alertStaff(claim, 'Owner sent the receipts request to someone else', [`Sent to ${email}.`, `${n} record${n === 1 ? '' : 's'} requested.`]);
  return { status: 200, body: { ok: true } };
}

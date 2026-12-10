import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, isSigned } from '@/lib/server';
import { handoffKey } from '@/lib/handoff';
import { sendMail } from '@/lib/mail';
import { alertStaff } from '@/lib/alert';
import { emailLooksDeliverable } from '@/lib/emailCheck';

const ROLES: Record<string, string> = { accountant: 'accountant', admin: 'office administrator', other: 'the person who pays the bills' };

// The owner sends the receipts step to whoever pays their bills. The link opens the claim at that step.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json().catch(() => ({}));
  const claim = await loadClaim(code, b.zip);
  if (!claim || !isSigned(claim.status)) return NextResponse.json({ error: 'Sign the agreement first.' }, { status: 403 });
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !(await emailLooksDeliverable(email))) return NextResponse.json({ error: 'That email address doesn’t look right.' }, { status: 400 });
  if (claim.handoff_sent_at && Date.now() - new Date(claim.handoff_sent_at).getTime() < 60_000) return NextResponse.json({ error: 'Just sent. Give it a minute before sending again.' }, { status: 429 });
  if (Number(claim.handoff_count || 0) >= 10) return NextResponse.json({ error: 'Too many sends for this claim. Email claims@whitmorekane.com and we’ll help.' }, { status: 429 });

  const { data: a } = await admin.from('authorizations').select('signer_name').eq('claim_id', claim.id).order('signed_at', { ascending: false }).limit(1);
  const who = a?.[0]?.signer_name || 'The owner';
  const n = claim.summons_numbers?.length || 1;
  const url = `https://whitmorekane.com/claim/${claim.claim_code}?k=${handoffKey(claim.id)}`;
  const note = String(b.note || '').trim().slice(0, 500);
  const sent = await sendMail({
    to: email,
    subject: `Please find ${n > 1 ? `${n} payment receipts` : 'a payment receipt'} for ${claim.respondent_name}`,
    heading: 'Can you find these receipts?',
    cta: { label: 'Open the claim', url },
    text: `Hi,\n\n${who} at ${claim.respondent_name} asked us to send you this.${note ? `\n\n“${note}”` : ''}\n\n${claim.respondent_name} is owed money back from a New York City agency because ${n > 1 ? `${n} fines were overpaid` : 'a fine was overpaid'}. The agency will only issue the refund with proof of each original payment.\n\nThe payments were made online through NYC CityPay, so the fastest place to look is email: search for “CityPay” or the violation numbers shown on the page. Each receipt is an email from noreply@finance.nyc.gov.\n\nThe button below opens the claim at the step where the receipts are uploaded. No account or password needed. The link works for 30 days.\n\nWhitmore Kane\nclaims@whitmorekane.com`,
  });
  if (!sent) return NextResponse.json({ error: 'We couldn’t send that email. Check the address and try again.' }, { status: 502 });
  await admin.from('claims').update({ handoff_email: email, handoff_role: String(b.role || ''), handoff_sent_at: new Date().toISOString(), handoff_count: Number(claim.handoff_count || 0) + 1 }).eq('id', claim.id);
  await alertStaff(claim, 'Receipts step sent to someone else', [`Sent to ${email} (${ROLES[b.role] || 'helper'}) by ${who}.`]);
  return NextResponse.json({ ok: true });
}

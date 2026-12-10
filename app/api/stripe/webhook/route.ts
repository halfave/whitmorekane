import { NextRequest, NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { admin } from '@/lib/server';
import { alertStaff } from '@/lib/alert';
import { sendMail } from '@/lib/mail';

// Stripe calls this when a fee invoice is paid. Records the payment, tells staff to mail the check, thanks the owner.
export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const raw = await req.text();
  if (!secret) return NextResponse.json({ error: 'Not configured.' }, { status: 503 });

  // Verify Stripe's signature: "t=timestamp,v1=hmac_sha256(timestamp.body)".
  const parts = Object.fromEntries((req.headers.get('stripe-signature') || '').split(',').map((p) => p.split('=') as [string, string]));
  const expected = createHmac('sha256', secret).update(`${parts.t}.${raw}`).digest('hex');
  const given = String(parts.v1 || '');
  const fresh = Math.abs(Date.now() / 1000 - Number(parts.t || 0)) < 300;
  if (!fresh || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return NextResponse.json({ error: 'Bad signature.' }, { status: 400 });
  }

  const event = JSON.parse(raw);
  if (event.type !== 'invoice.paid') return NextResponse.json({ ok: true });
  const inv = event.data?.object || {};
  const claimId = inv.metadata?.claim_id;
  if (!claimId) return NextResponse.json({ ok: true });
  const { data: claim } = await admin.from('claims').select('*').eq('id', claimId).maybeSingle();
  if (!claim) return NextResponse.json({ ok: true });

  // Stripe can deliver the same event twice: one payment row per invoice.
  const { count } = await admin.from('payments').select('id', { count: 'exact', head: true }).eq('claim_id', claimId).eq('reference', inv.id);
  if (count) return NextResponse.json({ ok: true });
  const amount = Number(inv.amount_paid || 0) / 100;
  const { error } = await admin.from('payments').insert({ claim_id: claimId, kind: 'fee_paid', amount, method: 'ach', reference: inv.id, notes: 'Paid by bank transfer through Stripe' });
  if (error) return NextResponse.json({ error: 'Could not record payment.' }, { status: 500 });

  await alertStaff(claim, 'Fee paid by ACH: mail the check', [`$${amount.toFixed(2)} received through Stripe. Mail the owner’s check and mark the claim closed.`]);
  const { data: a } = await admin.from('authorizations').select('signer_name,signer_email').eq('claim_id', claimId).order('signed_at', { ascending: false }).limit(1);
  if (a?.[0]?.signer_email) {
    await sendMail({
      to: a[0].signer_email,
      subject: `We received your payment – claim ${claim.claim_code}`,
      heading: 'Payment received',
      cta: { label: 'View your claim', url: `https://whitmorekane.com/claim/${claim.claim_code}` },
      text: `${`Hi ${a[0].signer_name || ''},`.replace(' ,', ',')}\n\nThank you. We received your payment of $${amount.toFixed(2)}. Your check goes out uncashed by certified mail, and your claim page shows when it has been mailed.\n\nWhitmore Kane\nclaims@whitmorekane.com`,
    });
  }
  return NextResponse.json({ ok: true });
}

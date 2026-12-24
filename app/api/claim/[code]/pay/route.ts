import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, publicView } from '@/lib/server';
import { stripe, stripeReady } from '@/lib/stripe';
import { alertStaff } from '@/lib/alert';

// "Pay by ACH": creates (once) a Stripe invoice for the fee that the owner pays by sending a bank transfer
// to the account details Stripe shows. The owner pushes the money, so it cannot be pulled back like a card or debit.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json().catch(() => ({}));
  const claim = await loadClaim(code, b.zip);
  if (!claim || claim.status !== 'paid') return NextResponse.json({ error: 'Not available yet.' }, { status: 403 });
  const view = await publicView(claim);
  if (!view.fee || view.fee.paid) return NextResponse.json({ error: 'There is nothing to pay.' }, { status: 400 });
  if (claim.fee_payment_url) return NextResponse.json({ url: claim.fee_payment_url });
  if (!stripeReady()) return NextResponse.json({ error: 'ACH payment isn’t available yet. Pay by check, or email claims@whitmorekane.com.' }, { status: 503 });

  try {
    const { data: a } = await admin.from('authorizations').select('signer_name,signer_email').eq('claim_id', claim.id).order('signed_at', { ascending: false }).limit(1);
    const cents = Math.round(view.fee.due * 100);
    // Stripe treats a repeat of the same key as the same request, so two taps cannot create two invoices.
    const once = (step: string) => `wk-fee-${step}-${claim.id}-${cents}`;
    const customer = await stripe('customers', {
      name: claim.respondent_name, ...(a?.[0]?.signer_email ? { email: a[0].signer_email } : {}),
      'metadata[claim_code]': claim.claim_code, 'metadata[claim_id]': claim.id,
    }, 'POST', once('customer'));
    const invoice = await stripe('invoices', {
      customer: customer.id, collection_method: 'send_invoice', days_until_due: 5, auto_advance: 'false',
      pending_invoice_items_behavior: 'exclude',
      'payment_settings[payment_method_types][0]': 'customer_balance',
      description: `Recovery fee for claim ${claim.claim_code}`,
      'metadata[claim_code]': claim.claim_code, 'metadata[claim_id]': claim.id,
    }, 'POST', once('invoice'));
    await stripe('invoiceitems', {
      customer: customer.id, invoice: invoice.id, amount: cents, currency: 'usd',
      description: `Recovery fee, ${Number(claim.fee_pct)}% of funds recovered (claim ${claim.claim_code})`,
    }, 'POST', once('item'));
    const done = await stripe(`invoices/${invoice.id}/finalize`, { auto_advance: 'false' }, 'POST', once('finalize'));
    if (!done.hosted_invoice_url) throw new Error('No invoice link returned.');
    await admin.from('claims').update({ fee_payment_url: done.hosted_invoice_url }).eq('id', claim.id);
    await alertStaff(claim, 'Owner chose to pay by ACH', [`Invoice for $${view.fee.due.toFixed(2)} created in Stripe. You will get another alert when the payment lands.`]);
    return NextResponse.json({ url: done.hosted_invoice_url });
  } catch (e: any) {
    await alertStaff(claim, 'ACH invoice could not be created', [String(e?.message || e)]);
    return NextResponse.json({ error: 'We couldn’t set up the ACH payment just now. Pay by check, or email claims@whitmorekane.com and we’ll send a link.' }, { status: 502 });
  }
}

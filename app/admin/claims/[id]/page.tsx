import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { admin, BUCKET } from '@/lib/server';
import { ownerStatusMail } from '@/lib/ownerMail';
import { requireAdmin } from '@/lib/admin';
import { invoiceFee as invoiceFeeOnce, invoiceReviewNote, closeIfOwnerSettled } from '@/lib/refund';
import { AGREEMENT_VERSION_V2 } from '@/lib/agreement';
import Attach from '@/app/sushi/Attach';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

const usd = (n: any) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const inp = 'mt-1 w-full rounded border border-[#cfcac0] px-2 py-1.5 text-sm';
const card = 'rounded-lg border border-[#e3e0d8] bg-white p-5';
const STATUSES = ['found', 'sent', 'viewed', 'signed', 'info_submitted', 'filed', 'paid', 'closed', 'credit_applied', 'declined'];
// The database keeps the name "paid" for the step shown everywhere as "Refund issued".
const STATUS_LABEL: Record<string, string> = { paid: 'refund issued' };
const when = (v?: string | null) => (v ? new Date(v).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }) : '—');
const KINDS: Record<string, string> = {
  refund_received: 'Refund received by owner',
  offset_applied: 'Credit offset by agency',
  fee_invoiced: 'Fee invoiced',
  fee_paid: 'Fee paid to us',
  fee_waived: 'Fee waived',
};

async function updateClaim(f: FormData) {
  'use server';
  await requireAdmin();
  const id = String(f.get('id'));
  const status = String(f.get('status'));
  // Only a real https link is saved, so a typo can never become the owner's Pay button.
  const link = String(f.get('fee_payment_url') || '').trim();
  const patch: any = { status, admin_notes: String(f.get('admin_notes') || '') || null, fee_payment_url: /^https:\/\/\S+$/.test(link) ? link : null };
  const { data: before } = await admin.from('claims').select('status,filed_at,check_received_on,check_forwarded_on,check_holder').eq('id', id).single();
  if (status === 'filed' && !before?.filed_at) patch.filed_at = new Date().toISOString();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  // Received and mailed dates are about a check the Firm holds. When the owner has it they stay empty.
  const firmHolds = before?.check_holder !== 'owner';
  if (status === 'paid' && firmHolds && !before?.check_received_on) patch.check_received_on = today;
  if (status === 'closed' && firmHolds && before?.status === 'paid' && !before?.check_forwarded_on) patch.check_forwarded_on = today;
  await admin.from('claims').update(patch).eq('id', id);
  await ownerStatusMail(id, status, before?.status);
  revalidatePath(`/admin/claims/${id}`);
}

async function addPayment(f: FormData) {
  'use server';
  await requireAdmin();
  const id = String(f.get('id'));
  const amount = Number(String(f.get('amount') || '').replace(/[$,]/g, ''));
  if (!amount) redirect(`/admin/claims/${id}`);
  await admin.from('payments').insert({
    claim_id: id,
    kind: String(f.get('kind')),
    amount,
    occurred_on: String(f.get('occurred_on') || '') || undefined,
    method: String(f.get('method') || '') || null,
    reference: String(f.get('reference') || '') || null,
    notes: String(f.get('notes') || '') || null,
  });
  // Owner holds the check and the fee is now settled: nothing to mail, so the claim closes.
  await closeIfOwnerSettled(id);
  revalidatePath(`/admin/claims/${id}`);
  revalidatePath('/admin');
}

// Manual invoice, for the cases that are not invoiced automatically. One invoice per claim, ever.
async function invoiceFee(f: FormData) {
  'use server';
  await requireAdmin();
  const id = String(f.get('id'));
  await invoiceFeeOnce(id);
  revalidatePath(`/admin/claims/${id}`);
}

const money = (v: FormDataEntryValue | null) => { const n = Number(String(v || '').replace(/[$,\s]/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null; };
const dateOrNull = (v: FormDataEntryValue | null) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);

// "Refund issued": who has the check, and its details. Saving alone confirms nothing and invoices nothing.
async function writeCheck(f: FormData) {
  const id = String(f.get('id'));
  const holder = String(f.get('check_holder') || '');
  await admin.from('claims').update({
    check_holder: holder === 'firm' || holder === 'owner' ? holder : null,
    check_issued_on: dateOrNull(f.get('check_issued_on')),
    check_number: String(f.get('check_number') || '').trim().slice(0, 30) || null,
    check_amount: money(f.get('check_amount')),
    // The date the FIRM received the check. Never set for a check the owner holds.
    check_received_on: holder === 'owner' ? null : dateOrNull(f.get('check_received_on')),
  }).eq('id', id);
  return id;
}

async function saveCheck(f: FormData) {
  'use server';
  await requireAdmin();
  const id = await writeCheck(f);
  revalidatePath(`/admin/claims/${id}`);
  revalidatePath('/admin');
}

// The "confirm amount" button: saves what is on the form, then confirms it.
async function saveAndConfirmCheck(f: FormData) {
  'use server';
  await requireAdmin();
  const id = await writeCheck(f);
  await confirmCheck(id);
  revalidatePath(`/admin/claims/${id}`);
  revalidatePath('/admin');
}

// Staff confirm the amount on the check. This is the only thing that can lead to a fee invoice.
// Firm holds it: invoice, the owner pays, we mail the check, then close.
// Owner holds it: invoice (unless they signed an older agreement, which staff review first); it closes when paid.
async function confirmCheck(id: string) {
  const { data: c } = await admin.from('claims').select('*').eq('id', id).single();
  if (!c || !c.check_holder || !(Number(c.check_amount) > 0) || !['filed', 'paid'].includes(c.status)) return;
  const amount = Number(c.check_amount);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  // One "refund received" entry per claim: confirming again corrects it instead of adding a second.
  const { data: got } = await admin.from('payments').select('id').eq('claim_id', id).eq('kind', 'refund_received').order('created_at').limit(1);
  const entry = { amount, method: 'check', reference: c.check_number || null, notes: `Check amount confirmed by staff. Check held by ${c.check_holder === 'owner' ? 'the owner' : 'the Firm'}.` };
  if (got?.[0]) await admin.from('payments').update(entry).eq('id', got[0].id);
  else await admin.from('payments').insert({ claim_id: id, kind: 'refund_received', ...entry });
  await admin.from('claims').update({
    status: 'paid',
    ...(c.check_holder === 'firm' && !c.check_received_on ? { check_received_on: today } : {}),
  }).eq('id', id);
  if (!(await invoiceReviewNote(c))) await invoiceFeeOnce(id);
}

async function deletePayment(f: FormData) {
  'use server';
  await requireAdmin();
  const id = String(f.get('id'));
  await admin.from('payments').delete().eq('id', String(f.get('payment_id'))).eq('claim_id', id);
  revalidatePath(`/admin/claims/${id}`);
}

export default async function ClaimAdmin({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [{ data: c }, { data: auths }, { data: info }, { data: docs }, { data: pays }, { data: l }, { data: draft }] = await Promise.all([
    admin.from('claims').select('*').eq('id', id).maybeSingle(),
    admin.from('authorizations').select('*').eq('claim_id', id).order('signed_at'),
    admin.from('claimant_info').select('*').eq('claim_id', id).maybeSingle(),
    admin.from('documents').select('*').eq('claim_id', id).order('uploaded_at'),
    admin.from('payments').select('*').eq('claim_id', id).order('occurred_on'),
    admin.from('claim_ledger').select('*').eq('claim_id', id).maybeSingle(),
    admin.from('claim_drafts').select('*').eq('claim_id', id).maybeSingle(),
  ]);
  if (!c) notFound();
  const reviewNote = await invoiceReviewNote(c);
  const confirmed = (pays || []).some((p: any) => p.kind === 'refund_received');
  const invoiced = Number(l?.fee_invoiced || 0) > 0;
  const canConfirm = ['filed', 'paid'].includes(c.status);

  const links = await Promise.all((docs || []).map(async (d: any) => {
    const { data } = await admin.storage.from(BUCKET).createSignedUrl(d.storage_path, 300);
    return { ...d, url: data?.signedUrl };
  }));
  const feeDue = Number(l?.fee_invoiced || 0) - Number(l?.fee_paid || 0) - Number(l?.fee_waived || 0);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="grid gap-5">
      <Link href="/admin" className="text-sm underline">← All claims</Link>

      <div className={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-medium uppercase text-[#13302a]">{c.violation_number || c.summons_numbers?.join(', ')}</h1>
          <div className="font-mono text-sm">Code {c.claim_code || '— (not generated)'}{c.respondent_zip ? ` · ZIP ${c.respondent_zip}` : ''}</div>
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div><dt className="inline text-[#6b7480]">Owner: </dt><dd className="inline">{c.respondent_name}</dd></div>
          <div><dt className="inline text-[#6b7480]">Owner address: </dt><dd className="inline">{c.respondent_address || '—'}</dd></div>
          <div><dt className="inline text-[#6b7480]">Property: </dt><dd className="inline">{c.property_address || '—'}</dd></div>
          <div><dt className="inline text-[#6b7480]">Agency: </dt><dd className="inline">{c.agency_name}</dd></div>
          <div><dt className="inline text-[#6b7480]">Penalty / paid: </dt><dd className="inline">{usd(c.penalty_imposed)} / {usd(c.amount_paid)}</dd></div>
          <div><dt className="inline text-[#6b7480]">Credit owed: </dt><dd className="inline font-semibold">{usd(c.amount)}</dd></div>
          <div><dt className="inline text-[#6b7480]">Fee: </dt><dd className="inline">{Number(c.fee_pct)}%</dd></div>
          <div><dt className="inline text-[#6b7480]">Filed: </dt><dd className="inline">{c.filed_at ? new Date(c.filed_at).toLocaleDateString() : '—'}</dd></div>
          <div><dt className="inline text-[#6b7480]">Refund request signed: </dt><dd className="inline">{c.refund_request_signed_at ? `${new Date(c.refund_request_signed_at).toLocaleString()} by ${c.refund_request_signer || '—'} (IP ${c.refund_request_ip || '—'})` : '—'}</dd></div>
        </dl>
        {(
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            <a href={`/api/admin/claims/${c.id}/ppu1`} target="_blank" rel="noreferrer" className="rounded border border-[#13302a] px-3 py-1.5">
              {c.refund_request_signed_at ? 'Download signed PPU1' : 'Preview PPU1 (unsigned)'}
            </a>
            {c.refund_request_signed_at && (
              <a className="rounded border border-[#13302a] px-3 py-1.5"
                href={`mailto:penaltyprocessing@oath.nyc.gov?cc=ClerksOffice@oath.nyc.gov&subject=${encodeURIComponent(`Refund Request – ${c.respondent_name} – Summons ${c.violation_number || (c.summons_numbers || []).join(', ')}`)}&body=${encodeURIComponent(`Dear Penalty Processing Unit,\n\nOn behalf of respondent ${c.respondent_name}, attached is a signed refund request (PPU1) for summons ${c.violation_number}, with proof of payment.\n\nPenalty imposed: ${usd(c.penalty_imposed)}\nAmount paid: ${usd(c.amount_paid)}\nCredit requested: ${usd(c.amount)}\n\nThank you,\nWhitmore Kane\nclaims@whitmorekane.com`)}`}>
                Draft email to OATH
              </a>
            )}
          </div>
        )}
        <form action={updateClaim} className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end">
          <input type="hidden" name="id" value={c.id} />
          <label className="text-xs">Status
            <select name="status" defaultValue={c.status} className={inp}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s] || s.replace('_', ' ')}</option>)}</select>
          </label>
          <label className="text-xs">Internal notes<input name="admin_notes" defaultValue={c.admin_notes || ''} className={inp} /></label>
          <label className="text-xs sm:col-span-3">ACH invoice link. Filled in automatically when the owner clicks “Pay by ACH”; paste one here only to override it.<input name="fee_payment_url" type="url" placeholder="https://" defaultValue={c.fee_payment_url || ''} className={inp} /></label>
          <button className="rounded bg-[#13302a] px-4 py-2 text-sm text-white">Save</button>
        </form>
      </div>

      <div className={card}>
        <h2 className="text-lg font-medium uppercase text-[#13302a]">Refund issued</h2>
        <p className="mt-1 text-sm text-[#6b7480]">
          {c.check_holder === 'owner' ? 'The owner has the check. Nothing to mail: confirm the amount, the fee is invoiced, and the claim closes when it is paid.'
            : c.check_holder === 'firm' ? 'We have the check. Confirm the amount, the fee is invoiced and paid, then mail the check and close.'
            : 'Set who has the agency’s check once it is issued.'}
        </p>
        {c.owner_reported_check_at && <p className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-900">The owner reported getting the check on {when(c.owner_reported_check_at)}. The details below are what they entered; their photo is under Documents. Check them against the photo before you confirm.</p>}
        {reviewNote && <p className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-sm font-semibold text-amber-900">{reviewNote}</p>}
        <form action={saveCheck} className="mt-3 grid gap-2 sm:grid-cols-5 sm:items-end">
          <input type="hidden" name="id" value={c.id} />
          <label className="text-xs">Who has the check
            <select name="check_holder" defaultValue={c.check_holder || ''} className={inp}><option value="">Not issued yet</option><option value="firm">We have it</option><option value="owner">The owner has it</option></select>
          </label>
          <label className="text-xs">Check date<input name="check_issued_on" type="date" defaultValue={c.check_issued_on || ''} className={inp} /></label>
          <label className="text-xs">Check number<input name="check_number" defaultValue={c.check_number || ''} className={inp} /></label>
          <label className="text-xs">Amount<input name="check_amount" defaultValue={c.check_amount ?? ''} className={inp} /></label>
          <label className="text-xs">Date we received it<input name="check_received_on" type="date" defaultValue={c.check_received_on || ''} disabled={c.check_holder === 'owner'} className={inp} /></label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-5">
            <button className="rounded border border-[#13302a] px-3 py-1.5 text-sm">Save details</button>
            {canConfirm && !invoiced && (
              <button formAction={saveAndConfirmCheck} data-confirm className="rounded bg-[#13302a] px-3 py-1.5 text-sm text-white">
                {reviewNote ? 'Save and confirm amount (no invoice)' : `Save, confirm amount and invoice ${Number(c.fee_pct)}% fee`}
              </button>
            )}
            <span className="text-xs text-[#6b7480]">
              {invoiced ? `Amount confirmed. Fee invoiced: ${usd(l?.fee_invoiced)}.` : confirmed ? 'Amount confirmed. Fee not invoiced.' : 'Amount not confirmed yet. No fee is invoiced until you confirm.'}
            </span>
          </div>
        </form>
        <div className="mt-3 flex items-center gap-2 text-xs text-[#6b7480]">Add the check image (choose “Refund check”): <Attach id={c.id} /></div>
      </div>

      <div className={card}>
        <h2 className="text-lg font-medium uppercase text-[#13302a]">Money</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div><div className="text-xs text-[#6b7480]">Refunded</div>{usd(l?.refunded)}</div>
          <div><div className="text-xs text-[#6b7480]">Offset by agency</div>{usd(l?.offset)}</div>
          <div><div className="text-xs text-[#6b7480]">Fee invoiced</div>{usd(l?.fee_invoiced)}</div>
          <div><div className="text-xs text-[#6b7480]">Fee outstanding</div><span className={feeDue > 0 ? 'font-semibold text-amber-800' : ''}>{usd(feeDue)}</span></div>
        </div>
        <table className="mt-4 w-full text-sm">
          <tbody>
            {(pays || []).map((p: any) => (
              <tr key={p.id} className="border-t border-[#e3e0d8]">
                <td className="py-2 pr-2">{p.occurred_on}</td>
                <td className="py-2 pr-2">{KINDS[p.kind]}</td>
                <td className="py-2 pr-2 text-right">{usd(p.amount)}</td>
                <td className="py-2 pr-2 text-xs text-[#6b7480]">{[p.method, p.reference, p.notes].filter(Boolean).join(' · ')}</td>
                <td className="py-2 text-right">
                  <form action={deletePayment}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="payment_id" value={p.id} /><button className="text-xs underline">Remove</button></form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={addPayment} className="mt-4 grid gap-2 sm:grid-cols-6 sm:items-end">
          <input type="hidden" name="id" value={c.id} />
          <label className="text-xs sm:col-span-2">Entry<select name="kind" className={inp}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="text-xs">Amount<input name="amount" required className={inp} /></label>
          <label className="text-xs">Date<input name="occurred_on" type="date" defaultValue={today} className={inp} /></label>
          <label className="text-xs">Method / ref<input name="reference" placeholder="check #, Zelle…" className={inp} /></label>
          <button className="rounded border border-[#13302a] px-3 py-1.5 text-sm">Add</button>
        </form>
        {!invoiced && Number(l?.refunded || 0) + Number(l?.offset || 0) > 0 && (
          <form action={invoiceFee} className="mt-3">
            <input type="hidden" name="id" value={c.id} />
            {reviewNote && <p className="mb-1 text-sm font-semibold text-amber-900">{reviewNote}</p>}
            <button className="text-sm underline">Invoice {Number(c.fee_pct)}% of recovered amount (refund + offsets){reviewNote ? ' after review' : ''}</button>
          </form>
        )}
      </div>

      <div className={card}>
        <h2 className="text-lg font-medium uppercase text-[#13302a]">Authorization</h2>
        {auths?.length ? auths.map((a: any) => (
          <p key={a.id} className="mt-2 text-sm">
            Signed by <b>{a.signer_name}</b>{a.signer_title ? `, ${a.signer_title}` : ''} ({a.signer_email}) on {new Date(a.signed_at).toLocaleString()} · IP {a.ip || '—'} · agreement v{a.agreement_version}{a.agreement_version < AGREEMENT_VERSION_V2 ? ' (older agreement)' : ''} · <span className="font-mono text-xs">{a.agreement_sha256.slice(0, 12)}</span>
          </p>
        )) : draft ? (
          <div className="mt-2 rounded bg-amber-50 p-3 text-sm">
            <div className="font-semibold text-amber-900">Started, not signed</div>
            <div className="mt-1"><b>{draft.signer_name || 'No name yet'}</b>{draft.signer_title ? `, ${draft.signer_title}` : ''} · {draft.signer_email || 'no email yet'}</div>
            <div className="text-xs text-[#6b7480]">
              Started {when(draft.started_at)} · last typed {when(draft.updated_at)}
              {draft.alerted_at ? ` · you were alerted ${when(draft.alerted_at)}` : ''}
              {draft.reminder_sent_at ? ` · reminder emailed ${when(draft.reminder_sent_at)}` : ''}
              {draft.opted_out_at ? ` · opted out of reminders ${when(draft.opted_out_at)}` : ''}
            </div>
          </div>
        ) : <p className="mt-2 text-sm text-[#6b7480]">Not signed yet.</p>}
      </div>

      <div className={card}>
        <h2 className="text-lg font-medium uppercase text-[#13302a]">Claimant info</h2>
        {info ? (
          <dl className="mt-2 grid gap-1 text-sm">
            <div><dt className="inline text-[#6b7480]">Entity: </dt><dd className="inline">{info.entity_name}</dd></div>
            <div><dt className="inline text-[#6b7480]">Contact: </dt><dd className="inline">{info.contact_name}{info.contact_title ? `, ${info.contact_title}` : ''} · {info.email} · {info.phone || '—'}</dd></div>
            <div><dt className="inline text-[#6b7480]">Check mailing address: </dt><dd className="inline">{info.mailing_address}</dd></div>
            <div><dt className="inline text-[#6b7480]">Paid by owner: </dt><dd className="inline">{info.paid_by_respondent === false ? `No — ${info.payer_name || 'unknown payer'}` : info.paid_by_respondent ? 'Yes' : 'Not sure'}</dd></div>
            <div><dt className="inline text-[#6b7480]">Refund reason: </dt><dd className="inline">{info.refund_reason}{info.reason_explain ? ` — ${info.reason_explain}` : ''}</dd></div>
            <div><dt className="inline text-[#6b7480]">Payment confirmation: </dt><dd className="inline">
              {info.pay_unknown ? <b className="text-amber-800">Owner can’t find it — request payment record from agency</b>
                : [info.pay_receipt_number, info.pay_date, info.pay_amount != null ? usd(info.pay_amount) : null, info.pay_method, info.pay_last4 ? `…${info.pay_last4}` : null].filter(Boolean).join(' · ') || '—'}
            </dd></div>
            {info.notes && <div><dt className="inline text-[#6b7480]">Notes: </dt><dd className="inline">{info.notes}</dd></div>}
          </dl>
        ) : <p className="mt-2 text-sm text-[#6b7480]">Not submitted yet.</p>}
        <h3 className="mt-4 text-sm font-medium">Documents</h3>
        <ul className="mt-1 text-sm">
          {links.length ? links.map((d) => (
            <li key={d.id}><span className="text-[#6b7480]">{d.kind.replace(/_/g, ' ')}:</span> <a className="underline" href={d.url} target="_blank" rel="noreferrer">{d.file_name || 'file'}</a></li>
          )) : <li className="text-[#6b7480]">None yet.</li>}
        </ul>
      </div>
    </div>
  );
}

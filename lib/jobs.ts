import 'server-only';
import { admin } from '@/lib/server';
import { alertStaff } from '@/lib/alert';
import { sendResendTemplate } from '@/lib/mail';
import { greetName } from '@/lib/emailTemplates';
import { UNSIGNED, unsubUrl } from '@/lib/drafts';

// Background jobs, run every 10 minutes by /api/cron/portal-jobs.
// Each one "claims" a message in the database before sending it (an update or insert that only one caller can win),
// so running a job twice, or two runs overlapping, sends one message.

const usd = (n: any) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const HOUR = 3600_000;

// New York wall-clock hour, and the instant today began there.
export function newYork(now: Date) {
  const ny = new Date(now.toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const offset = now.getTime() - ny.getTime();
  const midnight = new Date(ny.getFullYear(), ny.getMonth(), ny.getDate());
  return { hour: ny.getHours(), midnight: new Date(midnight.getTime() + offset) };
}

// 1. Signer details were saved over an hour ago and the claim is still unsigned: one staff alert, ever.
// The alert carries the claim code, respondent and amount. It never includes the email address.
export async function draftAlerts(now = new Date()) {
  const { data: due } = await admin.from('claim_drafts').select('claim_id, claims!inner(status)')
    .is('alerted_at', null).lt('updated_at', new Date(now.getTime() - HOUR).toISOString()).in('claims.status', UNSIGNED).limit(50);
  let sent = 0;
  for (const d of due || []) {
    const { data: c } = await admin.from('claims').select('*').eq('id', d.claim_id).maybeSingle();
    if (!c || !UNSIGNED.includes(c.status)) continue;
    const { data: won } = await admin.from('claim_drafts').update({ alerted_at: now.toISOString() }).eq('claim_id', d.claim_id).is('alerted_at', null).select('claim_id');
    if (!won?.length) continue;
    await alertStaff(c, 'Started signing, not finished', ['Entered their details over an hour ago and has not signed.']);
    sent++;
  }
  return sent;
}

// 2. Still unsigned the day after the details were last saved: ONE reminder email at 10am New York time, then never again.
// Skipped when the claim is signed, declined or closed, or the person opted out. Status is read again right before sending.
export async function draftReminders(now = new Date()) {
  const { hour, midnight } = newYork(now);
  if (hour < 10 || hour >= 20) return 0;
  const { data: due } = await admin.from('claim_drafts').select('claim_id, claims!inner(status)')
    .is('reminder_sent_at', null).is('opted_out_at', null).not('signer_email', 'is', null)
    .lt('updated_at', midnight.toISOString()).gte('updated_at', new Date(midnight.getTime() - 72 * HOUR).toISOString())
    .in('claims.status', UNSIGNED).limit(50);
  let sent = 0;
  for (const d of due || []) {
    // Claim the send first. Only one run can flip reminder_sent_at from empty.
    const { data: won } = await admin.from('claim_drafts').update({ reminder_sent_at: now.toISOString() })
      .eq('claim_id', d.claim_id).is('reminder_sent_at', null).is('opted_out_at', null).select('*');
    const draft = won?.[0];
    if (!draft?.signer_email) continue;
    // Right before sending: is the claim still unsigned, and still not opted out?
    const [{ data: c }, { count: signatures }, { data: again }] = await Promise.all([
      admin.from('claims').select('*').eq('id', d.claim_id).maybeSingle(),
      admin.from('authorizations').select('id', { count: 'exact', head: true }).eq('claim_id', d.claim_id),
      admin.from('claim_drafts').select('opted_out_at').eq('claim_id', d.claim_id).maybeSingle(),
    ]);
    if (!c || !c.claim_code || !UNSIGNED.includes(c.status) || signatures || again?.opted_out_at) continue;
    const r = await sendResendTemplate({
      to: draft.signer_email, template: 'wk-draft-reminder', idempotencyKey: `wk-draft-reminder/${d.claim_id}`,
      headers: { 'List-Unsubscribe': `<${unsubUrl(d.claim_id, true)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      vars: {
        OWNER_NAME: greetName(draft.signer_name), RESPONDENT: c.respondent_name, CLAIM_CODE: c.claim_code,
        BUTTON_URL: `https://whitmorekane.com/claim/${c.claim_code}`, UNSUBSCRIBE_URL: unsubUrl(d.claim_id),
        // The template reads "We found {{{AMOUNT_TEXT}}} owed to …"; with no amount on file it falls back to "a refund".
        ...(Number(c.amount) > 0 ? { AMOUNT_TEXT: `an estimated ${usd(c.amount)}` } : {}),
      },
    });
    if (r.ok) { sent++; continue; }
    if (r.status >= 500 || r.status === 429) {
      // Resend was down or busy and sent nothing: release the claim so the next run tries again.
      await admin.from('claim_drafts').update({ reminder_sent_at: null }).eq('claim_id', d.claim_id);
    } else if (r.status !== 0) {
      // Resend refused it (template missing or unpublished, bad address). It stays marked so it is never retried blindly.
      await alertStaff(c, 'Reminder email was not sent', [`Resend refused the "wk-draft-reminder" template (status ${r.status}). No reminder went out for this claim.`]);
    }
  }
  return sent;
}

// 3. The daily balance snapshot shows a filed claim's credit shrank or cleared: one staff alert.
// Nothing else happens: no status change, no email to the owner, no invoice.
export async function creditAlerts() {
  const { data: drops } = await admin.rpc('wk_credit_drops');
  let sent = 0;
  for (const d of (drops as any[]) || []) {
    // One row per claim per new credit level; a second insert of the same level fails and is skipped.
    const { error } = await admin.from('credit_alerts').insert({ claim_id: d.claim_id, credit: d.credit, previous_credit: d.previous_credit, snapshot_date: d.snapshot_date });
    if (error) continue;
    const { data: c } = await admin.from('claims').select('*').eq('id', d.claim_id).maybeSingle();
    if (!c) continue;
    await alertStaff(c, 'Credit changed', [
      'Credit changed. Check issued or applied to another balance?',
      `City records showed ${usd(d.previous_credit)} on ${d.previous_date} and ${usd(d.credit)} on ${d.snapshot_date}.`,
    ]);
    sent++;
  }
  return sent;
}

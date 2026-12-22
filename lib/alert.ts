import 'server-only';
import { admin } from '@/lib/server';
import { sendMail } from '@/lib/mail';
import { track } from '@/lib/track';

const TO = process.env.STAFF_ALERT_EMAIL || 'claims@whitmorekane.com';
const NTFY_URL = process.env.NTFY_URL || 'https://ntfy.sh';
const NTFY_TOPIC = process.env.NTFY_TOPIC;
const usd = (n: any) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

// Pushes staff alerts to the ntfy app when an owner does something in the portal (email only if NTFY_TOPIC is unset).
// Never throws: an alert must not break the owner's step.
export async function alertStaff(c: any, event: string, lines: string[] = []) {
  await track('portal:' + event.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 56), { claim: c, props: { label: event, detail: lines.filter(Boolean).join(' | ').slice(0, 500), status: c.status } });
  try {
    const count = c.summons_numbers?.length || 1;
    const url = `https://whitmorekane.com/admin/claims/${c.id}`;
    const body = [
      `${c.respondent_name}\nClaim ${c.claim_code} · ${usd(c.amount)} · ${count} record${count === 1 ? '' : 's'}`,
      ...lines.filter(Boolean),
    ].join('\n\n');
    if (NTFY_TOPIC) {
      const money = /paid|pay|ACH/i.test(event);
      await fetch(NTFY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(process.env.NTFY_TOKEN ? { Authorization: `Bearer ${process.env.NTFY_TOKEN}` } : {}) },
        body: JSON.stringify({
          topic: NTFY_TOPIC,
          title: `${event} · ${usd(c.amount)}`,
          message: body,
          click: url,
          tags: [money ? 'moneybag' : /opened/i.test(event) ? 'eyes' : 'bell'],
          priority: /opened/i.test(event) ? 2 : money || /signed/i.test(event) ? 4 : 3,
        }),
        signal: AbortSignal.timeout(5000),
      });
      return;
    }
    await sendMail({
      to: TO,
      template: 'wk-staff-alert',
      url,
      vars: {
        EVENT: event, RESPONDENT: c.respondent_name, CLAIM_CODE: c.claim_code || 'no code', AMOUNT: usd(c.amount), RECORDS: `${count} record${count === 1 ? '' : 's'}`,
        DETAILS: lines.filter(Boolean).join('\n\n') || 'No details.',
        WHEN: `${new Date().toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' })} Eastern`,
      },
    });
  } catch { /* alerts are best-effort */ }
}

// "Someone opened their claim": at most one alert per claim every 30 minutes, since the page reloads the claim as it goes.
export async function recordView(c: any) {
  try {
    const now = new Date();
    const last = c.view_alerted_at ? new Date(c.view_alerted_at).getTime() : 0;
    const first = !c.last_viewed_at;
    const due = now.getTime() - last > 30 * 60_000;
    await admin.from('claims').update({
      last_viewed_at: now.toISOString(), view_count: Number(c.view_count || 0) + 1, ...(due ? { view_alerted_at: now.toISOString() } : {}),
    }).eq('id', c.id);
    if (due) await alertStaff(c, first ? 'Claim opened for the first time' : 'Claim opened again', [`Status: ${String(c.status).replace('_', ' ')}`]);
  } catch { /* best-effort */ }
}

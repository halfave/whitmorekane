import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';

// Signer details typed on the signing form before the owner signs (table "claim_drafts").

const mac = (s: string) => createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(s).digest('hex').slice(0, 40);
export const sameToken = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Claims that can still be signed. Anything else (signed, filed, declined, closed…) gets no alert and no reminder.
export const UNSIGNED = ['found', 'sent', 'viewed'];

export type DraftFields = { signer_name: string | null; signer_title: string | null; signer_email: string | null };

// Prefill cookie: proves this browser typed exactly what is saved. If anyone else saves different details for the
// claim, the cookie stops matching, so the code and ZIP alone never reveal a saved name or email.
export const draftCookieName = (code: string) => `wk_draft_${String(code).replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 12)}`;
export const draftCookieValue = (claimId: string, d: DraftFields) =>
  mac(`draft|${claimId}|${JSON.stringify([d.signer_name || '', d.signer_title || '', d.signer_email || ''])}`);

// Opt-out link in the reminder email.
export const unsubToken = (claimId: string) => mac(`unsub|${claimId}`);
export const unsubUrl = (claimId: string, api = false) => `https://whitmorekane.com/${api ? 'api/' : ''}unsubscribe?c=${claimId}&t=${unsubToken(claimId)}`;

const clean = (v: any, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// Trims, strips control characters and caps lengths. An email that isn't a plausible address is not saved.
export function cleanDraft(b: any): DraftFields {
  const email = clean(b?.signerEmail, 254).toLowerCase();
  return {
    signer_name: clean(b?.signerName, 120) || null,
    signer_title: clean(b?.signerTitle, 120) || null,
    signer_email: /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email) ? email : null,
  };
}

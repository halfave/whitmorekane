import 'server-only';
import { admin } from '@/lib/server';
import { track } from '@/lib/track';
import { sameToken, unsubToken } from '@/lib/drafts';

// Records the opt-out. True when the link is genuine (including when the person had already opted out).
export async function optOut(claimId?: string | null, token?: string | null) {
  const id = String(claimId || ''), t = String(token || '');
  if (!/^[0-9a-f-]{36}$/i.test(id) || !sameToken(t, unsubToken(id))) return false;
  const { data } = await admin.from('claim_drafts').update({ opted_out_at: new Date().toISOString() }).eq('claim_id', id).is('opted_out_at', null).select('claim_id');
  if (data?.length) await track('reminder_opt_out', { claim: { id } });
  return true;
}

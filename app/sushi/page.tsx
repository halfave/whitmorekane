import { redirect } from 'next/navigation';
import { admin, BUCKET } from '@/lib/server';
import { isAdmin } from '@/lib/admin';
import Tracker from './Tracker';
import Dashboard from './Dashboard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Whitmore Kane dashboard', robots: { index: false, follow: false } };

const isTest = (c: any) => /^TEST/.test(c.violation_number || '') || /^TEST/.test(c.claim_code || '');

export default async function Sushi() {
  if (!(await isAdmin())) redirect('/admin/login?next=/sushi');
  const since = new Date(Date.now() - 60 * 86400_000).toISOString();
  const [{ data: claims }, { data: docs }, { data: infos }, { data: ledger }, { data: expenses }, { data: events }] = await Promise.all([
    admin.from('claims').select('*').is('merged_into', null),
    admin.from('documents').select('*').order('uploaded_at'),
    admin.from('claimant_info').select('claim_id'),
    admin.from('claim_ledger').select('*'),
    admin.from('expenses').select('*').order('spent_on', { ascending: false }),
    admin.from('events').select('at,source,event,session_id,claim_id,claim_code,path,props,device,referrer').gte('at', since).order('at', { ascending: false }).limit(20000),
  ]);
  const hasInfo = new Set((infos || []).map((x: any) => x.claim_id));
  const files = await Promise.all((docs || []).map(async (x: any) => {
    const { data } = await admin.storage.from(BUCKET).createSignedUrl(x.storage_path, 3600);
    return { id: x.id, claim_id: x.claim_id, kind: x.kind, name: x.file_name || x.kind, url: data?.signedUrl || '' };
  }));
  const real = (claims || []).filter((c: any) => !isTest(c));
  const testIds = new Set((claims || []).filter(isTest).map((c: any) => c.id));
  const realIds = new Set(real.map((c: any) => c.id));
  const rows = real.map((c: any) => ({
    id: c.id, violation: c.violation_number || (c.summons_numbers || []).join(', '), date: c.violation_date, respondent: c.respondent_name,
    agency: c.issuing_agency || 'DOB', property: c.property_address, feePct: Number(c.fee_pct ?? 15), penalty: c.penalty_imposed, paid: c.amount_paid, owed: c.amount,
    code: c.claim_code, zip: c.respondent_zip, status: c.status, filedAt: c.filed_at, filedBy: c.filed_by,
    ppuDraft: hasInfo.has(c.id), ppuSigned: !!c.refund_request_signed_at,
    check: { issued: c.check_issued_on, number: c.check_number, amount: c.check_amount, received: c.check_received_on, forwarded: c.check_forwarded_on },
    files: files.filter((f) => f.claim_id === c.id),
  }));
  return (
    <>
      <Dashboard
        claims={real}
        ledger={(ledger || []).filter((l: any) => realIds.has(l.claim_id))}
        expenses={expenses || []}
        events={(events || []).filter((e: any) => !e.claim_id || !testIds.has(e.claim_id))}
      />
      <Tracker rows={rows} />
    </>
  );
}

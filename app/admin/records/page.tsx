import Link from 'next/link';
import { admin } from '@/lib/server';
import { requireAdmin } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

const PER = 100;
const usd = (n: any) => (n == null ? '—' : Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' }));
const day = (s: string | null) => (s ? new Date(s).toLocaleDateString('en-US', { timeZone: 'America/New_York' }) : '—');
const inp = 'mt-1 w-full rounded border border-[#cfcac0] px-2 py-1.5 text-sm';

type SP = { q?: string; min?: string; agency?: string; mail?: string | string[]; sort?: string; p?: string };

// City records showing a credit balance. This table is the source of truth for prospects:
// it is loaded from NYC Open Data, and claims are created from its rows.
export default async function Records({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q || '').trim(), min = Number(sp.min || 1000) || 0, agency = sp.agency || '', mail = sp.mail == null ? '1' : ([] as string[]).concat(sp.mail).includes('1') ? '1' : '0', sort = sp.sort || 'recent';
  const page = Math.max(1, Number(sp.p || 1) || 1);

  let query = admin.from('refund_records').select('*', { count: 'exact' }).gte('credit', min);
  if (q) {
    const s = q.replace(/[%,()]/g, ' ').toUpperCase();
    query = query.or(`ticket_number.ilike.%${s}%,respondent_name.ilike.%${s}%,mail_name.ilike.%${s}%,property_address.ilike.%${s}%`);
  }
  if (agency === 'dob') query = query.ilike('issuing_agency', '%BUILDINGS%');
  if (agency === 'other') query = query.not('issuing_agency', 'ilike', '%BUILDINGS%');
  if (mail === '1') query = query.not('mail_address', 'is', null);
  query = sort === 'amount' ? query.order('credit', { ascending: false }) : query.order('violation_date', { ascending: false, nullsFirst: false });
  const [{ data: rows, count, error }, { data: stat }] = await Promise.all([
    query.range((page - 1) * PER, page * PER - 1),
    admin.from('refund_records').select('last_checked_at').order('last_checked_at', { ascending: false }).limit(1),
  ]);
  const pages = Math.max(1, Math.ceil((count || 0) / PER));
  const link = (p: number) => `/admin/records?${new URLSearchParams({ q, min: String(min), agency, mail, sort, p: String(p) })}`;

  return (
    <div className="grid gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-medium uppercase text-[#13302a]">City refund records</h1>
        <Link href="/admin" className="text-sm underline">Claims</Link>
      </div>
      <p className="text-sm text-[#6b7480]">
        Every City summons showing a credit of $250 or more, from NYC Open Data (OATH Hearings Division Case Status). Mailing addresses and the
        DOB balance come from the DOB ECB data set and exist for DOB summonses only. Last checked {day(stat?.[0]?.last_checked_at || null)}.
      </p>

      <form className="grid gap-3 rounded-lg border border-[#e3e0d8] bg-white p-4 sm:grid-cols-5">
        <label className="text-xs sm:col-span-2">Search summons, name or property<input name="q" defaultValue={q} className={inp} /></label>
        <label className="text-xs">Minimum credit<input name="min" defaultValue={min} className={inp} /></label>
        <label className="text-xs">Agency
          <select name="agency" defaultValue={agency} className={inp}><option value="">All</option><option value="dob">Buildings</option><option value="other">Other agencies</option></select>
        </label>
        <label className="text-xs">Sort
          <select name="sort" defaultValue={sort} className={inp}><option value="recent">Most recent</option><option value="amount">Largest credit</option></select>
        </label>
        <label className="flex items-center gap-2 text-xs sm:col-span-4">
          <input type="hidden" name="mail" value="0" /><input type="checkbox" name="mail" value="1" defaultChecked={mail === '1'} /> Only records with a mailing address
        </label>
        <button className="rounded bg-[#13302a] px-4 py-2 text-sm text-white">Apply</button>
      </form>

      {error && <p className="text-sm text-red-700">{error.message}</p>}
      <div className="text-sm text-[#6b7480]">{(count || 0).toLocaleString()} records · page {page} of {pages.toLocaleString()}</div>

      <div className="overflow-x-auto rounded-lg border border-[#e3e0d8] bg-white">
        <table className="w-full text-[13px]">
          <thead className="bg-[#f1efe9] text-left text-xs text-[#6b7480]">
            <tr>
              <th className="p-2.5">Summons</th><th className="p-2.5">Issued</th><th className="p-2.5">Respondent / mailing address</th><th className="p-2.5">Property</th>
              <th className="p-2.5">Result</th><th className="p-2.5 text-right">Paid</th><th className="p-2.5 text-right">Penalty</th><th className="p-2.5 text-right">Credit</th>
              <th className="p-2.5 text-right">DOB balance</th><th className="p-2.5">Claim</th>
            </tr>
          </thead>
          <tbody>
            {(rows || []).map((r: any) => {
              const mismatch = r.dob_balance_due != null && Number(r.dob_balance_due) !== Number(r.balance_due);
              return (
                <tr key={r.ticket_number} className="border-t border-[#e3e0d8] align-top">
                  <td className="p-2.5 font-mono">{r.ticket_number}<div className="font-sans text-[11px] text-[#6b7480]">{r.issuing_agency}</div></td>
                  <td className="p-2.5 whitespace-nowrap">{day(r.violation_date)}</td>
                  <td className="p-2.5">{r.mail_name || r.respondent_name}
                    <div className="text-[11px] text-[#6b7480]">{r.mail_address ? `${r.mail_address}, ${r.mail_city || ''} ${r.mail_zip || ''}` : `No mailing address · ZIP ${r.respondent_zip || '—'}`}</div></td>
                  <td className="p-2.5">{r.property_address}<div className="text-[11px] text-[#6b7480]">{r.property_borough}</div></td>
                  <td className="p-2.5">{r.hearing_result}</td>
                  <td className="p-2.5 text-right tabular-nums">{usd(r.paid_amount)}</td>
                  <td className="p-2.5 text-right tabular-nums">{usd(r.penalty_imposed)}</td>
                  <td className="p-2.5 text-right font-semibold tabular-nums text-[#13302a]">{usd(r.credit)}</td>
                  <td className={`p-2.5 text-right tabular-nums ${mismatch ? 'text-red-700' : ''}`} title={mismatch ? 'DOB and OATH disagree' : ''}>{usd(r.dob_balance_due)}</td>
                  <td className="p-2.5">{r.claim_id ? <Link className="underline" href={`/admin/claims/${r.claim_id}`}>Open</Link> : '—'}</td>
                </tr>
              );
            })}
            {!rows?.length && <tr><td className="p-3 text-[#6b7480]" colSpan={10}>No records match.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm">
        {page > 1 ? <Link className="underline" href={link(page - 1)}>Previous</Link> : <span />}
        {page < pages ? <Link className="underline" href={link(page + 1)}>Next</Link> : <span />}
      </div>
    </div>
  );
}

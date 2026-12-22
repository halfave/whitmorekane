import { addExpense, deleteExpense, confirmExpense } from './actions';

// Business dashboard at the top of /sushi: outreach, conversion funnel, site usage, money in and out.

// Credit applied means it was filed and is finished, but no check ever arrived, so it ranks with filed.
const RANK: Record<string, number> = { found: 0, sent: 1, viewed: 2, signed: 3, info_submitted: 4, filed: 5, paid: 6, closed: 7, credit_applied: 5, declined: -1 };
const usd = (n: number, cents = false) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: cents ? 2 : 0, minimumFractionDigits: cents ? 2 : 0 });
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
const day = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
const nyDate = (d: string | Date) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const time = (d: string) => new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
const title = (s: string) => (s || '').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bLlc\b/g, 'LLC').replace(/\bL\.p\./g, 'L.P.').replace(/\bHdfc\b/g, 'HDFC');

const card = 'min-w-0 rounded-lg border border-[#e3ddd1] bg-white p-5 shadow-sm';
const h2 = 'text-[13px] font-semibold uppercase tracking-wide text-[#6b7480]';

export default function Dashboard({ claims, ledger, expenses, events }: { claims: any[]; ledger: any[]; expenses: any[]; events: any[] }) {
  const L = new Map(ledger.map((l) => [l.claim_id, l]));
  const byId = new Map(claims.map((c) => [c.id, c]));
  const outreach = claims.filter((c) => c.outreach_batch);
  const mailed = outreach.filter((c) => c.letter_sent_at);
  const letters = mailed.reduce((s, c) => s + (c.letter_ids?.length || 1), 0);
  const held = outreach.filter((c) => !c.letter_sent_at);
  const reached = (c: any, k: string) => RANK[c.status] >= RANK[k];
  const opened = mailed.filter((c) => c.viewed_at || c.last_viewed_at || reached(c, 'viewed'));

  const feesCollected = ledger.reduce((s, l) => s + Number(l.fee_paid || 0), 0);
  const refunded = ledger.reduce((s, l) => s + Number(l.refunded || 0), 0);
  const spend = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const estSpend = expenses.filter((e) => e.is_estimate).reduce((s, e) => s + Number(e.amount || 0), 0);
  const mailSpend = expenses.filter((e) => e.category === 'Mailing').reduce((s, e) => s + Number(e.amount || 0), 0);
  const mailedValue = mailed.reduce((s, c) => s + Number(c.amount || 0), 0);
  const mailedFees = mailed.reduce((s, c) => s + Number(c.amount || 0) * Number(c.fee_pct ?? 15) / 100, 0);
  const signed = mailed.filter((c) => reached(c, 'signed'));

  const funnel: [string, number][] = [
    ['Letters mailed', mailed.length],
    ['Opened their claim', opened.length],
    ['Signed agreement', signed.length],
    ['Uploaded proof', mailed.filter((c) => reached(c, 'info_submitted')).length],
    ['Filed with the city', mailed.filter((c) => reached(c, 'filed')).length],
    ['Check received', mailed.filter((c) => reached(c, 'paid')).length],
    ['Check forwarded', mailed.filter((c) => reached(c, 'closed')).length],
  ];

  // Outreach log: one line per mailing day
  const batches = new Map<string, { claims: number; letters: number; value: number; batch: string }>();
  for (const c of mailed) {
    const k = nyDate(c.letter_sent_at);
    const b = batches.get(k) || { claims: 0, letters: 0, value: 0, batch: c.outreach_batch };
    b.claims++; b.letters += c.letter_ids?.length || 1; b.value += Number(c.amount || 0);
    batches.set(k, b);
  }
  const spendByRef = new Map<string, number>();
  for (const e of expenses) if (e.reference) spendByRef.set(e.reference, (spendByRef.get(e.reference) || 0) + Number(e.amount));

  // Site usage (last 30 days, browser events)
  const cutoff = Date.now() - 30 * 86400_000;
  const web = events.filter((e) => e.source === 'web' && new Date(e.at).getTime() >= cutoff);
  const views = web.filter((e) => e.event === 'page_view');
  const sessions = new Set(web.map((e) => e.session_id).filter(Boolean));
  const days: { d: string; n: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = nyDate(new Date(Date.now() - i * 86400_000));
    days.push({ d, n: new Set(web.filter((e) => nyDate(e.at) === d).map((e) => e.session_id)).size });
  }
  const maxDay = Math.max(1, ...days.map((x) => x.n));
  const count = (list: any[], key: (e: any) => string | null | undefined, n = 6) => {
    const m = new Map<string, number>();
    for (const e of list) { const k = key(e); if (k) m.set(k, (m.get(k) || 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
  };
  const topPages = count(views, (e) => (e.path?.startsWith('/claim/') ? '/claim/…' : e.path));
  const topClicks = count(web.filter((e) => e.event === 'click'), (e) => e.props?.text);
  const devices = count(views.filter((e) => e.props?.landing), (e) => e.device);
  const qrVisits = views.filter((e) => e.props?.from_qr_or_link).length;
  const lookups = events.filter((e) => e.event === 'claim_loaded' && new Date(e.at).getTime() >= cutoff);
  const failed = events.filter((e) => e.event === 'claim_lookup_failed' && new Date(e.at).getTime() >= cutoff);
  const errors = web.filter((e) => e.event === 'js_error').length;

  // Recent activity: portal milestones and claim lookups, newest first
  const recent = events.filter((e) => e.source === 'server' || e.event === 'file_selected').slice(0, 30);

  const tiles: [string, string, string?][] = [
    ['Letters mailed', String(letters), `${mailed.length} owners${held.length ? ` · ${held.length} on hold` : ''}`],
    ['Recoverable in the mail', usd(mailedValue), `${usd(mailedFees)} potential fees`],
    ['Opened their claim', String(opened.length), `${pct(opened.length, mailed.length)} of owners mailed`],
    ['Signed agreements', String(signed.length), `${pct(signed.length, mailed.length)} of owners mailed`],
    ['Total spend', usd(spend, true), estSpend ? `${usd(estSpend, true)} estimated` : 'all confirmed'],
    ['Cost per letter', letters ? usd(mailSpend / letters, true) : '—', signed.length ? `${usd(spend / signed.length)} per signed claim` : 'no signed claims yet'],
    ['Fees collected', usd(feesCollected), `${usd(refunded)} returned to owners`],
    ['Net', usd(feesCollected - spend, true), 'fees collected minus spend'],
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 font-[family-name:var(--font-display)] text-[#1f2a26]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-medium text-[#13302a]">Whitmore Kane</h1>
          <p className="text-sm text-[#6b7480]">{day(new Date().toISOString())} · business dashboard</p>
        </div>
        <div className="flex gap-4 text-sm">
          <a href="/sushi/events.csv" className="text-[#a8703f] underline">Download all events (CSV)</a>
          <a href="/admin" className="text-[#a8703f] underline">Claims admin</a>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([k, v, sub]) => (
          <div key={k} className="rounded-lg border border-[#e3ddd1] bg-white p-4 shadow-sm">
            <div className="text-[12px] text-[#6b7480]">{k}</div>
            <div className="mt-1 text-[22px] font-semibold tabular-nums text-[#13302a]">{v}</div>
            {sub && <div className="mt-0.5 text-[12px] text-[#6b7480]">{sub}</div>}
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className={card}>
          <h2 className={h2}>Conversion (owners mailed)</h2>
          <div className="mt-3 grid gap-2">
            {funnel.map(([k, n]) => (
              <div key={k} className="grid grid-cols-[120px_1fr_64px] sm:grid-cols-[150px_1fr_70px] items-center gap-3 text-sm">
                <span>{k}</span>
                <div className="h-5 rounded bg-[#f3efe7]"><div className="h-5 rounded bg-[#13302a]" style={{ width: `${funnel[0][1] ? Math.max(n ? 2 : 0, (n / funnel[0][1]) * 100) : 0}%` }} /></div>
                <span className="text-right tabular-nums"><b>{n}</b> <span className="text-[#6b7480]">{pct(n, funnel[0][1])}</span></span>
              </div>
            ))}
          </div>
        </section>

        <section className={card}>
          <h2 className={h2}>Outreach log</h2>
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-[12px] text-[#6b7480]"><tr><th className="pb-2">Mailed</th><th>Batch</th><th className="text-right">Owners</th><th className="text-right">Letters</th><th className="text-right">Recoverable</th><th className="text-right">Cost</th></tr></thead>
            <tbody>
              {[...batches.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([d, b]) => (
                <tr key={d} className="border-t border-[#efe9de]">
                  <td className="py-2">{day(d)}</td><td>{b.batch}</td><td className="text-right tabular-nums">{b.claims}</td><td className="text-right tabular-nums">{b.letters}</td>
                  <td className="text-right tabular-nums">{usd(b.value)}</td><td className="text-right tabular-nums">{spendByRef.has(b.batch) ? usd(spendByRef.get(b.batch)!, true) : '—'}</td>
                </tr>
              ))}
              {!batches.size && <tr><td colSpan={6} className="py-3 text-[#6b7480]">No letters mailed yet.</td></tr>}
            </tbody>
          </table></div>
          {held.length > 0 && (
            <p className="mt-3 text-[13px] text-[#6b7480]">On hold, not mailed: {held.map((c) => title(c.respondent_name)).join(', ')}.</p>
          )}
        </section>
      </div>

      <section className={`${card} mt-4`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className={h2}>Website, last 30 days</h2>
          <span className="text-[12px] text-[#6b7480]">Tracking started Dec 10, 2026</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 md:grid-cols-6">
          {[['Visitors', sessions.size], ['Page views', views.length], ['Arrived by QR or letter link', qrVisits], ['Claims opened', new Set(lookups.map((e) => e.claim_code)).size], ['Failed claim lookups', failed.length], ['Page errors', errors]].map(([k, v]) => (
            <div key={k as string}><div className="text-[12px] text-[#6b7480]">{k}</div><div className="text-lg font-semibold tabular-nums">{v as number}</div></div>
          ))}
        </div>
        <div className="mt-4 flex h-24 items-end gap-[3px]" aria-label="Visitors per day">
          {days.map((x) => (
            <div key={x.d} className="flex-1" title={`${day(x.d)}: ${x.n} visitor${x.n === 1 ? '' : 's'}`}>
              <div className="rounded-t bg-[#a8703f]" style={{ height: `${(x.n / maxDay) * 88}px`, minHeight: x.n ? 3 : 1, opacity: x.n ? 1 : 0.25 }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-[#6b7480]"><span>{day(days[0].d)}</span><span>Today</span></div>
        <div className="mt-4 grid gap-4 text-sm md:grid-cols-3">
          {[['Top pages', topPages], ['Most-clicked', topClicks], ['Devices (visits)', devices]].map(([k, list]) => (
            <div key={k as string}>
              <div className="text-[12px] font-semibold text-[#6b7480]">{k as string}</div>
              <ul className="mt-1 grid gap-1">
                {(list as [string, number][]).map(([a, n]) => <li key={a} className="flex justify-between gap-3"><span className="truncate">{a}</span><span className="tabular-nums text-[#6b7480]">{n}</span></li>)}
                {!(list as any[]).length && <li className="text-[#6b7480]">No data yet.</li>}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className={card}>
          <div className="flex items-baseline justify-between"><h2 className={h2}>Spend</h2><span className="text-sm font-semibold tabular-nums">{usd(spend, true)}</span></div>
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-[12px] text-[#6b7480]"><tr><th className="pb-2">Date</th><th>Vendor</th><th>Category</th><th>What</th><th className="text-right">Amount</th><th /></tr></thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id} className="border-t border-[#efe9de] align-top">
                  <td className="whitespace-nowrap py-2 pr-2">{day(e.spent_on)}</td><td className="pr-2">{e.vendor}</td><td className="pr-2">{e.category}</td>
                  <td className="pr-2 text-[13px] text-[#4a5550]">{e.description}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{usd(e.amount, true)}{e.is_estimate && <div className="text-[11px] text-[#a8703f]">estimate</div>}</td>
                  <td className="whitespace-nowrap pl-2 text-right">
                    {e.is_estimate && (
                      <form action={confirmExpense} className="mb-1 flex justify-end gap-1">
                        <input type="hidden" name="id" value={e.id} />
                        <input name="amount" placeholder="actual" className="w-16 rounded border border-[#d9d2c4] px-1 text-[12px]" />
                        <button className="text-[12px] text-[#13302a] underline">Confirm</button>
                      </form>
                    )}
                    <form action={deleteExpense}><input type="hidden" name="id" value={e.id} /><button className="text-[12px] text-[#6b7480] underline">Remove</button></form>
                  </td>
                </tr>
              ))}
              {!expenses.length && <tr><td colSpan={6} className="py-3 text-[#6b7480]">No spend recorded.</td></tr>}
            </tbody>
          </table></div>
          <form action={addExpense} className="mt-4 grid grid-cols-2 gap-2 border-t border-[#efe9de] pt-4 text-sm sm:grid-cols-6">
            <input type="date" name="spent_on" defaultValue={nyDate(new Date())} className="rounded border border-[#d9d2c4] px-2 py-1.5 sm:col-span-1" />
            <input name="vendor" required placeholder="Vendor" className="rounded border border-[#d9d2c4] px-2 py-1.5" />
            <select name="category" className="rounded border border-[#d9d2c4] px-2 py-1.5">
              {['Mailing', 'Software', 'Legal', 'Filing fees', 'Data', 'Marketing', 'Bank fees', 'Other'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <input name="description" placeholder="What for" className="rounded border border-[#d9d2c4] px-2 py-1.5 sm:col-span-2" />
            <input name="amount" required inputMode="decimal" placeholder="$0.00" className="rounded border border-[#d9d2c4] px-2 py-1.5" />
            <label className="flex items-center gap-1.5 text-[13px] text-[#4a5550] sm:col-span-3"><input type="checkbox" name="is_estimate" /> Estimate (confirm later)</label>
            <button className="rounded bg-[#13302a] px-4 py-1.5 text-white sm:col-span-3 sm:justify-self-end">Add expense</button>
          </form>
        </section>

        <section className={card}>
          <h2 className={h2}>Recent portal activity</h2>
          <ul className="mt-3 grid gap-2 text-sm">
            {recent.map((e, i) => {
              const c = e.claim_id ? byId.get(e.claim_id) : null;
              const what = e.event === 'claim_loaded' ? 'Opened claim' : e.event === 'claim_lookup_failed' ? `Couldn’t open claim ${e.claim_code || ''}` : e.event === 'file_selected' ? 'Picked a file to upload' : e.props?.label || e.event;
              return (
                <li key={i} className="flex justify-between gap-3 border-b border-[#f3efe7] pb-1.5">
                  <span><b className="font-medium">{what}</b>{c ? <span className="text-[#6b7480]"> · {title(c.respondent_name)}</span> : null}</span>
                  <span className="whitespace-nowrap text-[12px] text-[#6b7480]">{time(e.at)}</span>
                </li>
              );
            })}
            {!recent.length && <li className="text-[#6b7480]">Nothing yet. Letters arrive in about 3–5 business days.</li>}
          </ul>
        </section>
      </div>

    </div>
  );
}

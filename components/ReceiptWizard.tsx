'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import PaymentExamples from '@/components/PaymentExamples';
import type { ProofRecord } from '@/components/ProofList';

const usd = (n: number | null | undefined) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const post = (url: string, body: object) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

type Method = 'online' | 'check' | 'unsure';
const WHERE: Record<Method, { t: string; d: string }> = {
  online: { t: 'Search your email for “CityPay”', d: 'The City emails a receipt when a fine is paid online. No email? A bank or card statement page showing the charge works too (look for “NYC ECB”, “NYC DOF” or “CityPay”).' },
  check: { t: 'Find the cancelled check', d: 'Your bank’s website keeps images of cleared checks. A photo or download of the front and back is what we need.' },
  unsure: { t: 'Try these, in order', d: 'Search your email for “CityPay”. Then check bank or card statements for “NYC ECB”, “NYC DOF” or “CityPay”. If it was paid by check, your bank’s website has an image of it.' },
};

// Step 2 as one question per screen: who paid, how, then one screen per payment, then a short review.
export default function ReceiptWizard({ view, code, zip, onView, onDone }: {
  view: { respondent: string; amount: number; records?: ProofRecord[] }; code: string; zip: string; onView: (v: any) => void; onDone: (v: any) => void;
}) {
  const records = view.records || [];
  const n = records.length;
  // Screens: 0 intro, 1 who paid, 2 how, 3..3+n-1 one per payment, 3+n review.
  const REVIEW = 3 + n;
  const firstOpen = records.findIndex((r) => !r.proof && !r.cantFind);
  const started = records.some((r) => r.proof || r.cantFind);
  const [at, setAt] = useState(started ? (firstOpen === -1 ? REVIEW : 3 + firstOpen) : 0);
  const [paidBy, setPaidBy] = useState<'yes' | 'no' | 'unsure' | ''>(started ? 'yes' : '');
  const [payerName, setPayerName] = useState('');
  const [method, setMethod] = useState<Method | ''>(started ? 'unsure' : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const top = useRef<HTMLDivElement>(null);
  const uploaded = useMemo(() => Array.from(new Map(records.filter((r) => r.proof).map((r) => [r.proof!.path, r.proof!])).values()), [records]);

  const go = (i: number) => { setErr(''); setAt(Math.max(0, Math.min(REVIEW, i))); };
  useEffect(() => { top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [at]);

  async function save(summons: string, body: object) {
    const r = await post(`/api/claim/${code}/documents`, { ...body, summons, zip });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Could not save.');
    onView(j.view);
  }
  async function upload(summons: string, file?: File) {
    if (!file) return;
    setErr(''); setBusy(true);
    try {
      const r = await post(`/api/claim/${code}/upload-url`, { kind: 'proof_of_payment', fileName: file.name, summons, zip });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const { error } = code === 'DEMO' ? { error: null } : await supabase.storage.from('claim-docs').uploadToSignedUrl(j.path, j.token, file);
      if (error) throw new Error('Upload failed. Please try again.');
      await save(summons, { kind: 'proof_of_payment', path: j.path, fileName: file.name });
      setBusy(false); go(at + 1); return;
    } catch (e: any) { setErr(e.message || 'Upload failed. Please try again.'); }
    setBusy(false);
  }
  async function act(summons: string, body: object) {
    setErr(''); setBusy(true);
    try { await save(summons, body); setBusy(false); go(at + 1); return; } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  async function finish() {
    setErr(''); setBusy(true);
    const none = !records.some((r) => r.proof);
    const r = await post(`/api/claim/${code}/info`, { entityName: view.respondent, paidBy: paidBy || 'unsure', payerName, payMethod: method || null, payUnknown: none, zip });
    const j = await r.json(); setBusy(false);
    r.ok ? onDone(j) : setErr(j.error);
  }

  const q = 'text-[24px] font-medium leading-snug text-[#13302a] sm:text-[28px]';
  const sub = 'mt-3 text-[15px] leading-relaxed text-[#4a5550]';
  const choice = (on: boolean) => `flex w-full items-center gap-3 border-2 px-5 py-4 text-left text-[16px] font-medium transition ${on ? 'border-[#a8703f] bg-[#fbf6ef] text-[#13302a]' : 'border-[#ddd5c7] bg-white text-[#13302a] hover:border-[#a8703f]'}`;
  const primary = 'inline-flex items-center justify-center rounded-full bg-gradient-to-b from-[#c9935f] to-[#a8703f] px-8 py-3.5 text-[15px] font-semibold text-white shadow-sm disabled:opacity-50 max-sm:w-full';
  const total = REVIEW + 1;
  const rec = at >= 3 && at < REVIEW ? records[at - 3] : null;
  const key = (k: string) => <span className="grid h-7 w-7 shrink-0 place-items-center rounded border border-[#cfc8bc] text-[12px] font-bold text-[#6b756f]">{k}</span>;

  return (
    <div ref={top} className="min-w-0 scroll-mt-24 overflow-hidden border border-[#e6e0d5] bg-white">
      <div className="h-1.5 bg-[#eee8dc]"><div className="h-full bg-[#a8703f] transition-all duration-500" style={{ width: `${(at / (total - 1)) * 100}%` }} /></div>
      <div className="flex items-center justify-between px-6 pt-4 text-[12px] font-bold uppercase tracking-[0.15em] text-[#6b756f] sm:px-10">
        <span>Step 2 · Your receipts</span>
        {at > 0 && <button type="button" onClick={() => go(at - 1)} className="py-1 font-medium normal-case tracking-normal text-[#13302a] underline">← Back</button>}
      </div>

      <div key={at} className="wk-step-in min-h-[340px] px-6 pb-10 pt-8 sm:px-10">
        {at === 0 && (
          <>
            <h2 className={q}>You are owed {usd(view.amount)} because you overpaid{n > 1 ? ` on ${n} payments` : ''}.</h2>
            <p className={sub}>To submit your claim, the agency needs proof of {n > 1 ? 'each original payment' : 'the original payment'}: an emailed receipt, a statement page or a cancelled check. We’ll go through {n > 1 ? 'them one at a time' : 'it'} and show you where to look.</p>
            <p className="mt-2 text-[14px] text-[#6b756f]">About 5 minutes. You can stop and come back with your claim code.</p>
            <button type="button" onClick={() => go(1)} className={`mt-8 ${primary}`}>Start</button>
          </>
        )}

        {at === 1 && (
          <>
            <h2 className={q}>Who made the original payment{n > 1 ? 's' : ''}?</h2>
            <p className={sub}>The agency sends a refund to whoever paid.</p>
            <div className="mt-6 grid gap-3">
              {([['yes', view.respondent], ['no', 'Someone else (a managing agent, contractor, expediter…)'], ['unsure', 'I’m not sure']] as const).map(([v, l], i) => (
                <button key={v} type="button" onClick={() => { setPaidBy(v); if (v !== 'no') go(2); }} className={choice(paidBy === v)}>{key('ABC'[i])}<span>{l}</span></button>
              ))}
            </div>
            {paidBy === 'no' && (
              <div className="mt-5">
                <label className="text-[14px] font-medium text-[#2b3631]">Who paid, if you know
                  <input autoFocus value={payerName} onChange={(e) => setPayerName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); go(2); } }} className="mt-1 w-full border-b-2 border-[#cfc8bc] bg-transparent py-2 text-[18px] outline-none focus:border-[#a8703f]" placeholder="Name or company" />
                </label>
                <button type="button" onClick={() => go(2)} className={`mt-6 ${primary}`}>Next</button>
              </div>
            )}
          </>
        )}

        {at === 2 && (
          <>
            <h2 className={q}>How {n > 1 ? 'were they' : 'was it'} paid?</h2>
            <p className={sub}>This tells us where your receipt{n > 1 ? 's are' : ' is'}.</p>
            <div className="mt-6 grid gap-3">
              {([['online', 'Online, by card or bank account'], ['check', 'By check or money order'], ['unsure', 'I’m not sure']] as const).map(([v, l], i) => (
                <button key={v} type="button" onClick={() => { setMethod(v); go(3); }} className={choice(method === v)}>{key('ABC'[i])}<span>{l}</span></button>
              ))}
            </div>
          </>
        )}

        {rec && (
          <>
            {n > 1 && <div className="text-[12px] font-bold uppercase tracking-[0.15em] text-[#a8703f]">Payment {at - 2} of {n}</div>}
            <h2 className={`${q} ${n > 1 ? 'mt-2' : ''}`}>Find the receipt for {rec.paid != null ? <>the <span className="whitespace-nowrap">{usd(rec.paid)}</span> payment</> : 'this payment'}{rec.year ? ` from ${rec.year}` : ''}.</h2>
            <p className="mt-2 text-[14px] text-[#6b756f]">Record <b className="font-mono text-[#13302a]">{rec.summons}</b>{rec.property ? <> · {rec.property}</> : null}{rec.credit != null ? <> · you’re owed {usd(rec.credit)} back</> : null}</p>

            <div className="mt-5 border-l-4 border-[#a8703f] bg-[#fbf6ef] px-4 py-3">
              <div className="text-[15px] font-semibold text-[#13302a]">{WHERE[(method || 'unsure') as Method].t}</div>
              <p className="mt-1 text-[14px] text-[#4a5550]">{WHERE[(method || 'unsure') as Method].d}</p>
              <details className="mt-2">
                <summary className="cursor-pointer text-[13px] font-medium text-[#13302a] underline">See what it looks like</summary>
                <div className="mt-3"><PaymentExamples violation={rec.summons} respondent={view.respondent} paid={rec.paid} /></div>
              </details>
            </div>

            {rec.proof ? (
              <div className="mt-6">
                <div className="border-2 border-green-700/40 bg-green-50/60 px-4 py-3 text-[15px] font-medium text-green-900">✓ {rec.proof.fileName}</div>
                <div className="mt-5 flex flex-wrap items-center gap-4">
                  <button type="button" onClick={() => go(at + 1)} className={primary}>Next</button>
                  <label className={`cursor-pointer text-[14px] font-medium text-[#13302a] underline ${busy ? 'pointer-events-none opacity-50' : ''}`}>
                    Replace this file<input type="file" accept=".pdf,image/*" className="sr-only" onChange={(e) => { upload(rec.summons, e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                </div>
              </div>
            ) : (
              <div className="mt-6 grid gap-3">
                <label className={`${primary} cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}>
                  {busy ? 'Uploading…' : 'Upload the receipt'}
                  <input type="file" accept=".pdf,image/*" className="sr-only" onChange={(e) => { upload(rec.summons, e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                {uploaded.slice(-3).map((u) => (
                  <button key={u.path} type="button" disabled={busy} onClick={() => act(rec.summons, { kind: 'proof_of_payment', path: u.path, fileName: u.fileName })} className={choice(false)}>
                    <span className="min-w-0 truncate">Same receipt as before: “{u.fileName}”</span>
                  </button>
                ))}
                <button type="button" disabled={busy} onClick={() => act(rec.summons, { cantFind: true })} className={choice(rec.cantFind)}>
                  <span>I can’t find it right now</span>
                </button>
                <p className="text-[13px] text-[#6b756f]">A PDF or a phone photo is fine. It only needs to show the amount and the date paid.</p>
                <p className="text-[13px] font-medium text-[#8a4b12]">The agency will not refund this payment without proof of payment. If you skip it, {rec.credit != null ? `your ${usd(rec.credit)}` : 'this refund'} waits until you add it.</p>
              </div>
            )}
          </>
        )}

        {at === REVIEW && (
          <>
            <h2 className={q}>{records.every((r) => r.proof) ? 'That’s everything we need.' : `${records.filter((r) => !r.proof).length} receipt${records.filter((r) => !r.proof).length === 1 ? ' is' : 's are'} still missing.`}</h2>
            <ul className="mt-5 grid gap-2">
              {records.map((r, i) => (
                <li key={r.summons} className="flex items-center justify-between gap-3 border border-[#e6e0d5] px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium text-[#13302a]">{r.paid != null ? usd(r.paid) : `Payment ${i + 1}`}{r.year ? <span className="font-normal text-[#6b756f]"> · {r.year}</span> : null}</div>
                    <div className={`break-words text-[13px] ${r.proof ? 'text-green-800' : 'font-medium text-[#8a4b12]'}`}>{r.proof ? `✓ ${r.proof.fileName}` : 'Receipt still needed. No refund for this payment without it.'}</div>
                  </div>
                  <button type="button" onClick={() => go(3 + i)} className="shrink-0 py-1 text-[13px] font-medium text-[#13302a] underline">{r.proof ? 'Change' : 'Add'}</button>
                </li>
              ))}
            </ul>
            {records.some((r) => !r.proof) && <p className="mt-3 text-[13px] text-[#6b756f]">The agency only refunds payments it has proof for. You can continue now, but each payment without a receipt is on hold until you add it from this page.</p>}
            <button type="button" disabled={busy} onClick={finish} className={`mt-7 ${primary}`}>{busy ? 'Saving…' : 'Continue to step 3'}</button>
          </>
        )}

        {err && <p className="mt-4 text-[14px] text-red-700">{err}</p>}
      </div>
    </div>
  );
}

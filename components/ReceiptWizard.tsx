'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { ProofRecord } from '@/components/ProofList';

const usd = (n: number | null | undefined) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const post = (url: string, body: object) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const PAYERS = [
  ['self', 'Myself'],
  ['accountant', 'My accountant'],
  ['admin', 'An office administrator'],
  ['other', 'Someone else'],
] as const;
type Payer = (typeof PAYERS)[number][0];
const WHO: Record<Payer, string> = { self: 'you', accountant: 'your accountant', admin: 'your office administrator', other: 'them' };

// Step 2 as one question per screen: who pays the bills (and, if someone else, send it to them),
// then one screen per payment, then a short review.
export default function ReceiptWizard({ view, code, zip, helper = false, onView, onDone }: {
  view: { respondent: string; amount: number; records?: ProofRecord[] }; code: string; zip: string; helper?: boolean; onView: (v: any) => void; onDone: (v: any) => void;
}) {
  const records = view.records || [];
  const n = records.length;
  // Screens: 0 intro, 1 who pays the bills, 2..2+n-1 one per payment, 2+n review.
  const FIRST = 2, REVIEW = FIRST + n;
  const firstOpen = records.findIndex((r) => !r.proof && !r.cantFind);
  const started = records.some((r) => r.proof || r.cantFind);
  const [at, setAt] = useState(started || helper ? (firstOpen === -1 ? REVIEW : FIRST + firstOpen) : 0);
  const [payer, setPayer] = useState<Payer | ''>(helper ? 'self' : '');
  const [handoff, setHandoff] = useState({ email: '', note: '' });
  const [sentTo, setSentTo] = useState('');
  const [hunt, setHunt] = useState(0); // 0 main screen; 1 other emails; 2 bank statements; 3 ask who else paid
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const top = useRef<HTMLDivElement>(null);
  const uploaded = useMemo(() => Array.from(new Map(records.filter((r) => r.proof).map((r) => [r.proof!.path, r.proof!])).values()), [records]);

  const go = (i: number) => { setErr(''); setHunt(0); setAt(Math.max(0, Math.min(REVIEW, i))); };
  const mounted = useRef(false);
  useEffect(() => { if (mounted.current) top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); mounted.current = true; }, [at]);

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
      setHunt(0); setBusy(false); return;
    } catch (e: any) { setErr(e.message || 'Upload failed. Please try again.'); }
    setBusy(false);
  }
  async function act(summons: string, body: object) {
    setErr(''); setBusy(true);
    try { await save(summons, body); setBusy(false); go(at + 1); return; } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  async function sendHandoff(e: React.FormEvent, role: string = payer) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await post(`/api/claim/${code}/handoff`, { email: handoff.email, note: handoff.note, role, zip });
      const j = await r.json();
      if (r.ok) setSentTo(handoff.email.trim()); else setErr(j.error || 'Could not send.');
    } catch { setErr('We could not reach the server. Try again.'); }
    setBusy(false);
  }
  async function finish() {
    setErr(''); setBusy(true);
    const none = !records.some((r) => r.proof);
    const r = await post(`/api/claim/${code}/info`, {
      entityName: view.respondent, paidBy: 'yes', payMethod: 'online', payUnknown: none, zip, helper,
      notes: payer ? `Bills paid by: ${PAYERS.find((p) => p[0] === payer)?.[1]}${sentTo ? ` (receipts step sent to ${sentTo})` : ''}${helper ? ' · completed from a helper link' : ''}` : null,
    });
    const j = await r.json(); setBusy(false);
    r.ok ? onDone(j) : setErr(j.error);
  }

  const q = 'text-[24px] font-medium leading-snug text-[#13302a] sm:text-[28px]';
  const sub = 'mt-3 text-[15px] leading-relaxed text-[#4a5550]';
  const choice = (on: boolean) => `flex w-full items-center gap-3 border-2 px-5 py-4 text-left text-[16px] font-medium transition ${on ? 'border-[#a8703f] bg-[#fbf6ef] text-[#13302a]' : 'border-[#ddd5c7] bg-white text-[#13302a] hover:border-[#a8703f]'}`;
  const primary = 'inline-flex items-center justify-center rounded-full bg-gradient-to-b from-[#c9935f] to-[#a8703f] px-8 py-3.5 text-[15px] font-semibold text-white shadow-sm disabled:opacity-50 max-sm:w-full';
  const field = 'mt-1 w-full border-b-2 border-[#cfc8bc] bg-transparent py-2 text-[18px] outline-none focus:border-[#a8703f]';
  const rec = at >= FIRST && at < REVIEW ? records[at - FIRST] : null;
  const fileInput = (summons: string) => <input type="file" accept=".pdf,image/*" className="sr-only" onChange={(e) => { upload(summons, e.target.files?.[0]); e.target.value = ''; }} />;
  const Drop = ({ label }: { label: string }) => !rec ? null : (
    <label className={`flex cursor-pointer flex-col items-center justify-center gap-1 border-2 border-dashed border-[#c9935f] bg-[#fbf6ef] px-4 py-8 text-center transition hover:bg-[#f7eee2] ${busy ? 'pointer-events-none opacity-60' : ''}`}>
      <span className="text-[16px] font-semibold text-[#13302a]">{busy ? 'Uploading…' : label}</span>
      <span className="text-[13px] text-[#6b756f]">PDF, screenshot or photo</span>
      {fileInput(rec.summons)}
    </label>
  );
  const Done = () => !rec?.proof ? null : (
    <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-green-700/40 bg-green-50/60 px-4 py-3">
      <span className="min-w-0 truncate text-[15px] font-medium text-green-900">✓ {rec.proof.fileName}</span>
      <label className={`shrink-0 cursor-pointer text-[13px] font-medium text-[#13302a] underline ${busy ? 'pointer-events-none opacity-50' : ''}`}>Replace{fileInput(rec.summons)}</label>
    </div>
  );
  const Reuse = () => !rec || rec.proof || !uploaded.length ? null : (
    <div className="mt-2 grid gap-1">
      {uploaded.slice(-2).map((u) => (
        <button key={u.path} type="button" disabled={busy} onClick={() => act(rec.summons, { kind: 'proof_of_payment', path: u.path, fileName: u.fileName })} className="truncate text-left text-[13px] font-medium text-[#13302a] underline">Same receipt as before (“{u.fileName}”)</button>
      ))}
    </div>
  );

  const key = (k: string) => <span className="grid h-7 w-7 shrink-0 place-items-center rounded border border-[#cfc8bc] text-[12px] font-bold text-[#6b756f]">{k}</span>;
  const owed = helper ? `${view.respondent} is owed` : 'You are owed';

  return (
    <div ref={top} className="min-w-0 scroll-mt-24 overflow-hidden border border-[#e6e0d5] bg-white">
      <div className="h-1.5 bg-[#eee8dc]"><div className="h-full bg-[#a8703f] transition-all duration-500" style={{ width: `${(at / REVIEW) * 100}%` }} /></div>
      <div className="flex items-center justify-between px-6 pt-4 text-[12px] font-bold uppercase tracking-[0.15em] text-[#6b756f] sm:px-10">
        <span>Step 2 · Receipts</span>
        {at > (helper ? FIRST : 0) && <button type="button" onClick={() => go(at === FIRST && helper ? FIRST : at - 1)} className="py-1 font-medium normal-case tracking-normal text-[#13302a] underline">← Back</button>}
      </div>

      <div key={at} className="wk-step-in min-h-[340px] px-6 pb-10 pt-8 sm:px-10">
        {at === 0 && (
          <>
            <h2 className={q}>{owed} {usd(view.amount)} because {n > 1 ? `${n} payments were overpaid` : 'a payment was overpaid'}.</h2>
            <p className={sub}>To submit the claim, the agency needs proof of {n > 1 ? 'each original payment' : 'the original payment'}. They were paid online, so each one has a CityPay receipt email. We’ll go through {n > 1 ? 'them one at a time' : 'it'}.</p>
            <p className="mt-2 text-[14px] text-[#6b756f]">About 5 minutes.</p>
            <button type="button" onClick={() => go(1)} className={`mt-8 ${primary}`}>Start</button>
          </>
        )}

        {at === 1 && !sentTo && (
          <>
            <h2 className={q}>Who usually pays your bills?</h2>
            <div className="mt-6 grid gap-3">
              {PAYERS.map(([v, l], i) => (
                <button key={v} type="button" onClick={() => { setPayer(v); if (v === 'self') go(FIRST); }} className={choice(payer === v)}>{key('ABCD'[i])}<span>{l}</span></button>
              ))}
            </div>
            {payer && payer !== 'self' && (
              <form onSubmit={sendHandoff} className="wk-step-in mt-8 border-t border-[#e6e0d5] pt-6">
                <h3 className="text-[20px] font-medium leading-snug text-[#13302a]">This means digging up old receipts. Want us to send it to {WHO[payer]} to pull the records and upload them?</h3>
                <p className="mt-2 text-[14px] text-[#4a5550]">They’ll get an email with a link that opens this exact step. No login needed.</p>
                <label className="mt-5 block text-[14px] font-medium text-[#2b3631]">Their email
                  <input required type="email" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} autoFocus value={handoff.email} onChange={(e) => setHandoff({ ...handoff, email: e.target.value })} className={field} placeholder="name@company.com" />
                </label>
                <label className="mt-5 block text-[14px] font-medium text-[#2b3631]">A note to them <span className="font-normal text-[#6b756f]">(optional)</span>
                  <input value={handoff.note} onChange={(e) => setHandoff({ ...handoff, note: e.target.value })} maxLength={300} className={field} placeholder="Can you find these for me?" />
                </label>
                <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                  <button disabled={busy || !handoff.email} className={primary}>{busy ? 'Sending…' : 'Send it to them'}</button>
                  <button type="button" onClick={() => go(FIRST)} className="py-2 text-[14px] font-medium text-[#13302a] underline">I’ll find them myself</button>
                </div>
              </form>
            )}
          </>
        )}

        {at === 1 && sentTo && (
          <>
            <h2 className={q}>Sent to {sentTo}.</h2>
            <p className={sub}>They’ll get a link that opens this step. Their uploads show up here, and we’ll file as soon as the receipts are in.</p>
            <p className="mt-2 text-[14px] text-[#6b756f]">The agency won’t release the refund without them, so it’s worth a quick nudge if you don’t see them come in.</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
              <button type="button" onClick={() => go(FIRST)} className={primary}>Look for them myself too</button>
              <button type="button" onClick={() => { setSentTo(''); setHandoff({ email: '', note: '' }); }} className="py-2 text-[14px] font-medium text-[#13302a] underline">Send to someone else</button>
            </div>
          </>
        )}

        {rec && hunt === 0 && (
          <>
            {n > 1 && <div className="text-[12px] font-bold uppercase tracking-[0.15em] text-[#a8703f]">Payment {at - FIRST + 1} of {n}</div>}
            <h2 className={`${q} ${n > 1 ? 'mt-2' : ''}`}>
              {helper ? `${view.respondent} paid` : 'You paid'} {rec.paid != null ? <span className="whitespace-nowrap">{usd(rec.paid)}</span> : 'a fine'} to NYC CityPay for {rec.agency ? `${rec.agency} ` : ''}violation <span className="whitespace-nowrap font-mono">{rec.summons}</span>{rec.year ? ` in ${rec.year}` : ''}.
            </h2>
            <p className="mt-3 text-[16px] text-[#4a5550]">Upload the CityPay receipt. Search your email for <b>“CityPay”</b> or <b>“{rec.summons}”</b>.</p>

            <div className="mt-6">{rec.proof ? <Done /> : <Drop label="Upload the receipt" />}<Reuse /></div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <button type="button" disabled={!rec.proof || busy} onClick={() => go(at + 1)} className={primary}>Next</button>
              {!rec.proof && <button type="button" onClick={() => setHunt(1)} className="py-2 text-[13px] text-[#6b756f] underline">I can’t find it right now</button>}
            </div>

            <figure className="mt-8 border-t border-[#e6e0d5] pt-5">
              <figcaption className="text-[13px] font-semibold text-[#13302a]">What the receipt looks like</figcaption>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/example-citypay.png" alt="A real NYC CityPay receipt for a violation payment, with personal details blurred" loading="lazy" className="mt-2 w-full max-w-[460px] border border-[#e6e0d5]" />
            </figure>
          </>
        )}

        {rec && hunt > 0 && (
          <>
            <div className="text-[12px] font-bold uppercase tracking-[0.15em] text-[#a8703f]">Let’s find it · {hunt} of 3</div>
            {hunt === 1 && <>
              <h2 className={`${q} mt-2`}>Was it paid from a different email address?</h2>
              <p className={sub}>CityPay sends the receipt to whatever email was typed in when paying. Search any other inboxes you or your company use for <b>“CityPay”</b> or <b>“{rec.summons}”</b>, including archived and spam folders.</p>
            </>}
            {hunt === 2 && <>
              <h2 className={`${q} mt-2`}>Check your bank or card statements.</h2>
              <p className={sub}>Look for a charge of <b>{rec.paid != null ? usd(rec.paid) : 'the payment'}</b>{rec.year ? <> in <b>{rec.year}</b></> : null} named “NYC CityPay”, “NYC DOF” or “NYC ECB”, and upload a screenshot of that page.</p>
              <p className="mt-3 border-l-4 border-[#8a4b12] bg-[#fbf3ea] px-4 py-3 text-[15px] font-medium text-[#5c3209]">Before you upload, black out your account number and every other transaction. Leave only that one charge showing.</p>
            </>}
            {hunt === 3 && <>
              <h2 className={`${q} mt-2`}>Who else might have paid it?</h2>
              <p className={sub}>Often it’s an accountant, office manager, expediter, contractor or attorney. We can email them a link to this exact step so they can upload it.</p>
              {sentTo ? <p className="mt-4 text-[15px] font-medium text-green-800">✓ Sent to {sentTo}.</p> : (
                <form onSubmit={(e) => sendHandoff(e, 'other')} className="mt-5 flex flex-wrap items-end gap-3">
                  <label className="min-w-[220px] flex-1 text-[14px] font-medium text-[#2b3631]">Their email
                    <input required type="email" inputMode="email" autoCapitalize="none" spellCheck={false} value={handoff.email} onChange={(e) => setHandoff({ ...handoff, email: e.target.value })} className={field} placeholder="name@company.com" />
                  </label>
                  <button disabled={busy || !handoff.email} className="rounded-full border-2 border-[#13302a] px-6 py-2.5 text-[14px] font-semibold text-[#13302a] disabled:opacity-40">{busy ? 'Sending…' : 'Send them the link'}</button>
                </form>
              )}
            </>}

            <div className="mt-7"><Drop label="Found it. Upload the receipt" /></div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              {hunt < 3
                ? <button type="button" onClick={() => setHunt(hunt + 1)} className={primary}>Not there either</button>
                : <button type="button" disabled={busy} onClick={() => act(rec.summons, { cantFind: true })} className={primary}>Skip this one for now</button>}
              <button type="button" onClick={() => setHunt(hunt - 1)} className="py-2 text-[13px] text-[#6b756f] underline">Back</button>
            </div>
            {hunt === 2 && <p className="mt-6 text-[11px] leading-relaxed text-[#8a938d]">We use a bank statement only to submit this claim. We don’t share it, and we delete it when your case is closed.</p>}
            {hunt === 3 && <p className="mt-4 text-[13px] font-medium text-[#8a4b12]">The agency will not refund this payment without a receipt. If you skip it, {rec.credit != null ? `the ${usd(rec.credit)}` : 'this refund'} waits until it’s added.</p>}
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
                  <button type="button" onClick={() => go(FIRST + i)} className="shrink-0 py-1 text-[13px] font-medium text-[#13302a] underline">{r.proof ? 'Change' : 'Add'}</button>
                </li>
              ))}
            </ul>
            {records.some((r) => !r.proof) && <p className="mt-3 text-[13px] text-[#6b756f]">The agency only refunds payments it has proof for. You can continue now, but each payment without a receipt is on hold until it’s added from this page.</p>}
            <button type="button" disabled={busy} onClick={finish} className={`mt-7 ${primary}`}>{busy ? 'Saving…' : helper ? 'Done' : 'Continue to step 3'}</button>
          </>
        )}

        {err && <p className="mt-4 text-[14px] text-red-700">{err}</p>}
      </div>
    </div>
  );
}

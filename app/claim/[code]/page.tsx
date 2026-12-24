'use client';
import { use, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ESIGN_DISCLOSURE } from '@/lib/esign';
import { agreementText, FIRM } from '@/lib/agreement';
import SignaturePad from '@/components/SignaturePad';
import PaymentExamples from '@/components/PaymentExamples';
import FindReceipt from '@/components/FindReceipt';
import AddressLookup from '@/components/AddressLookup';
import ProofList, { type ProofRecord } from '@/components/ProofList';
import ReceiptWizard from '@/components/ReceiptWizard';

type View = {
  code: string; respondent: string; amount: number; agency: string; feePct: number; status: string;
  signed: boolean; hasInfo: boolean; hasForwardAddress: boolean; docs: string[]; records?: ProofRecord[];
  check?: { amount: number | null; number: string | null; issuedOn?: string | null; receivedOn: string | null; mailedOn: string | null; hasImage: boolean } | null;
  // Who has the agency's check, whether the owner told us it came to them, and whether they can still tell us.
  checkHolder?: 'firm' | 'owner' | null; ownerReportedCheck?: boolean; canReportCheck?: boolean;
  // The agreement a new signer reads and signs, exactly as the server will record it.
  agreement?: { version: string; text: string } | null;
  fee?: { total: number; paid: boolean; due: number; payUrl: string | null; ach?: boolean } | null;
  refundRequestSigned: boolean; filedAt: string | null; respondentAddress?: string | null;
  details: { summons: string[]; property: string | null; penalty: number | null; paid: number | null } | null;
};

const usd = (n: number | null | undefined) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const input = 'mt-1 w-full rounded-sm border border-[#cfc8bc] bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#13302a] focus:ring-1 focus:ring-[#13302a]';
const label = 'text-[13px] font-medium text-[#2b3631]';
const card = 'border border-[#e6e0d5] bg-white p-6 sm:p-8';
const btn = 'rounded-full bg-gradient-to-b from-[#c9935f] to-[#a8703f] px-8 py-3 text-[14px] font-semibold text-white shadow-sm disabled:opacity-50';
const post = (url: string, body: object) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export default function ClaimPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [zip, setZip] = useState('');
  const [view, setView] = useState<View | null>(null);
  const [err, setErr] = useState('');

  const [needZip, setNeedZip] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load(z: string, typed = false) {
    setBusy(true); setErr('');
    try {
      const r = await fetch(`/api/claim/${encodeURIComponent(code)}?zip=${encodeURIComponent(z)}`);
      const j = await r.json();
      if (r.ok) {
        try { sessionStorage.setItem(`claim_zip_${code}`, z); } catch {}
        setZip(z); setView(j); setNeedZip(false);
      } else {
        // Arriving from an email link or a new device: ask for the ZIP instead of showing an error.
        setNeedZip(true);
        if (typed) setErr('That ZIP code doesn’t match this claim. Use the ZIP code from the address on your letter.');
      }
    } catch { setNeedZip(true); if (typed) setErr('We could not reach the server. Check your connection and try again.'); }
    setBusy(false);
  }

  const [helper, setHelper] = useState(false);
  useEffect(() => {
    // Opened from the owner's "send to whoever pays the bills" email: the link carries a key instead of the ZIP.
    const k = new URLSearchParams(window.location.search).get('k');
    if (k) {
      setHelper(true);
      fetch(`/api/claim/${encodeURIComponent(code)}?k=${encodeURIComponent(k)}`).then(async (r) => {
        const j = await r.json();
        if (r.ok && j.zip != null) {
          try { sessionStorage.setItem(`claim_zip_${code}`, j.zip); } catch {}
          setZip(j.zip); setView(j);
        } else { setErr('This link has expired. Ask the owner to send it again, or email claims@whitmorekane.com.'); }
      }).catch(() => setErr('We could not reach the server. Check your connection and try again.'));
      return;
    }
    let z = '';
    try { z = sessionStorage.getItem(`claim_zip_${code}`) || ''; } catch {}
    setZip(z);
    load(z);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  // Once we have filed, the owner sees their status even if we gathered the paperwork ourselves.
  const step = !view ? 0 : ['filed', 'paid', 'closed', 'credit_applied'].includes(view.status) ? 4 : !view.signed ? 1 : !view.hasInfo ? 2 : !view.refundRequestSigned ? 3 : 4;

  // After finishing a step, land at the top of the next one instead of mid-page.
  const lastStep = useRef(0);
  useEffect(() => {
    if (lastStep.current && step > lastStep.current) window.scrollTo({ top: 0, behavior: 'smooth' });
    lastStep.current = step;
  }, [step]);

  return (
    <div className="font-[family-name:var(--font-display)]">
      <section className={view ? 'bg-[#f4efe6]' : 'hidden'}>
        <div className="mx-auto max-w-3xl px-4 py-8 text-center">
          {step === 4 && <h1 className="text-[30px] font-medium uppercase leading-tight text-[#13302a] sm:text-[36px]">{view?.status === 'credit_applied' || (view?.status === 'closed' && view.checkHolder === 'owner') ? 'Your claim is complete' : 'Your claim is in progress'}</h1>}
          {view && (step < 4 || view.refundRequestSigned) && <Steps step={step} />}
        </div>
      </section>

      <div className="mx-auto grid max-w-3xl gap-6 px-4 py-10">
        {!view && needZip && (
          <form className={card} onSubmit={(e) => { e.preventDefault(); load(zip.trim(), true); }}>
            <h2 className="text-[20px] font-medium text-[#13302a]">Open claim {code.toUpperCase()}</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[#4a554f]">To protect your claim, enter the ZIP code from the address on your letter.</p>
            <label className={`${label} mt-5 block`} htmlFor="claim-zip">ZIP code</label>
            <input id="claim-zip" className={`${input} max-w-[220px]`} value={zip} onChange={(e) => setZip(e.target.value)} inputMode="numeric" autoComplete="postal-code" required autoFocus placeholder="5-digit ZIP" />
            {err && <p className="mt-3 text-[14px] text-red-700">{err}</p>}
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <button className={btn} disabled={busy}>{busy ? 'Checking…' : 'Open my claim'}</button>
              <a href="/" className="text-[14px] underline">Use a different claim code</a>
            </div>
          </form>
        )}
        {!view && !needZip && !err && <div className={card}>Loading your claim…</div>}
        {!view && !needZip && err && <div className={card}><p className="text-[14px] text-red-700">{err}</p></div>}
        {/* Step 2 is a focused one-question flow, so the claim summary card steps aside for it. */}
        {/* The claim summary is for deciding whether to sign; after that it steps aside. */}
        {view && step === 1 && !helper && <Summary view={view} />}
        {step === 1 && <AuthorizeStep view={view!} code={code} zip={zip} onDone={setView} onReload={() => load(zip)} />}
        {step === 2 && <DetailsStep view={view!} code={code} zip={zip} helper={helper} onDone={setView} onView={setView} />}
        {helper && step >= 3 && (
          <div className={card}>
            <h2 className="text-[22px] font-medium text-[#13302a]">Thank you. The receipts are in.</h2>
            <p className="mt-2 text-[14px] text-[#4a5550]">We’ve let {view?.respondent} know, and they’ll sign the last form. There’s nothing else you need to do.</p>
          </div>
        )}
        {!helper && step === 3 && <RefundRequestStep code={code} zip={zip} agency={view!.agency} count={view!.details?.summons.length || 1} onDone={setView} />}
        {!helper && step === 4 && <Track view={view!} code={code} zip={zip} onDone={setView} />}
        <p className="text-center text-[13px] text-[#6b756f]">
          Questions? Email <a className="underline" href={`mailto:claims@whitmorekane.com?subject=Claim%20${code}`}>claims@whitmorekane.com</a> with your claim code.
        </p>
      </div>
    </div>
  );
}

function Steps({ step }: { step: number }) {
  const s = ['Sign the agreement', 'Upload your old receipts', 'Sign the refund request'];
  return (
    <ol className="mx-auto mt-8 grid max-w-2xl grid-cols-3 gap-3 text-left">
      {s.map((l, i) => {
        const n = i + 1, done = n < step, now = n === step;
        return (
          <li key={l} className="grid gap-2">
            <div className={`h-1.5 rounded-full ${done || now ? 'bg-[#a8703f]' : 'bg-[#ddd5c7]'}`} />
            <div className={`text-[11px] font-bold uppercase tracking-[0.15em] ${now ? 'text-[#a8703f]' : done ? 'text-[#a8703f]' : 'text-[#9a9388]'}`}>
              {done ? '✓ Done' : `Step ${n}`}
            </div>
            {/* A step's name appears only once the owner reaches it. */}
            {(done || now) && <div className={`text-[13px] font-medium sm:text-[14px] ${now ? 'text-[#13302a]' : 'text-[#4a5550]'}`}>{l}</div>}
          </li>
        );
      })}
    </ol>
  );
}

function Summary({ view }: { view: View }) {
  return (
    <div className={`${card} grid gap-6 sm:grid-cols-[1fr_auto] sm:items-center`}>
      <div>
        <div className="flex flex-wrap justify-between gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#6b756f]">
          <span>Claimant</span><span className="text-[#a8703f]">Claim {view.code}</span>
        </div>
        <div className="mt-1 text-[18px] font-medium text-[#13302a]">{view.respondent}</div>
        <p className="mt-2 text-[14px] text-[#4a5550]">Held by {view.agency}.</p>
        {view.details ? (
          <dl className="mt-3 grid gap-1 text-[14px]">
            {view.details.summons.length > 3
              ? <div><dt className="inline text-[#6b756f]">Records: </dt><dd className="inline font-medium">{view.details.summons.length} separate payments</dd></div>
              : <div><dt className="inline text-[#6b756f]">Record number{view.details.summons.length > 1 ? 's' : ''}: </dt><dd className="inline break-words font-medium">{view.details.summons.join(', ')}</dd></div>}
            {view.details.property && view.details.summons.length === 1 && <div><dt className="inline text-[#6b756f]">Property: </dt><dd className="inline">{view.details.property}</dd></div>}
            {view.details.summons.length === 1 && view.details.paid != null && view.details.penalty != null && Math.abs(view.details.paid - view.details.penalty - view.amount) < 0.01 ? (
              <div className="mt-1">
                You paid <b>{usd(view.details.paid)}</b>. The penalty was <b>{usd(view.details.penalty)}</b>, so you’re owed{' '}
                <b>{usd(view.amount)}</b> back.
              </div>
            ) : (
              <div className="mt-1">You’re owed <b>{usd(view.amount)}</b> back{view.details.summons.length > 1 ? ` across ${view.details.summons.length} payments` : ''}.</div>
            )}
          </dl>
        ) : null}
      </div>
      <div className="border-t border-[#e6e0d5] pt-4 text-left sm:border-l sm:border-t-0 sm:pl-8 sm:pt-0 sm:text-right">
        <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#6b756f]">Amount</div>
        <div className="mt-1 text-[36px] font-medium leading-none text-[#13302a]">{usd(view.amount)}</div>
      </div>
      {/* The fee note is for deciding whether to sign; once signed it's in their agreement. */}
      {!view.signed && <p className="bg-[#f4efe6] p-3 text-[12px] leading-relaxed text-[#4a5550] sm:col-span-2">
        {FIRM} handles the paperwork, the agency and any issues that come up for {view.feePct}% of what we recover. You don’t pay
        unless we recover your funds. The fee applies to the full amount recovered, even if the City uses part of it to pay
        your other open balances.
      </p>}
    </div>
  );
}

function AuthorizeStep({ view, code, zip, onDone, onReload }: { view: View; code: string; zip: string; onDone: (v: View) => void; onReload: () => void }) {
  const [f, setF] = useState({ signerName: '', signerTitle: '', signerEmail: '', accept: false, esignConsent: false });
  const [sig, setSig] = useState('');
  const [showEsign, setShowEsign] = useState(false);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  // The text comes from the server, which signs exactly this version.
  const text = view.agreement?.text || agreementText({ respondent: view.respondent, amount: view.amount, feePct: view.feePct, code: view.code });

  // Name, title and email are saved as the owner leaves each field, so we can help them finish. Saving is
  // best-effort and silent: nothing here can stop them from signing.
  const saved = useRef('');
  // One save in the air at a time, and only the newest details wait behind it, so an older save can never land last.
  const waiting = useRef<string | null>(null);
  const draftBusy = useRef(false);
  function sendDraft(force = false) {
    if (!waiting.current || (draftBusy.current && !force)) return;
    const body = waiting.current;
    waiting.current = null;
    draftBusy.current = true;
    // keepalive: the save still goes out if the page is closed straight after. A failed save is ignored: it never blocks signing.
    try {
      fetch(`/api/claim/${code}/draft`, { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true })
        .catch(() => {}).finally(() => { draftBusy.current = false; sendDraft(); });
    } catch { draftBusy.current = false; }
  }
  // Leaving the page with details still waiting: send them now.
  useEffect(() => {
    const leave = () => sendDraft(true);
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function saveDraft(next: Partial<typeof f> = {}) {
    const d = { signerName: f.signerName, signerTitle: f.signerTitle, signerEmail: f.signerEmail, ...next };
    const body = { signerName: d.signerName, signerTitle: d.signerTitle, signerEmail: d.signerEmail };
    const key = JSON.stringify(body);
    if (key === saved.current || !(body.signerName + body.signerTitle + body.signerEmail).trim()) return;
    saved.current = key;
    waiting.current = JSON.stringify({ ...body, zip });
    sendDraft();
  }
  // Coming back in the same browser: fill in what was typed last time.
  useEffect(() => {
    fetch(`/api/claim/${code}/draft?zip=${encodeURIComponent(zip)}`).then(async (r) => {
      const j = r.ok ? await r.json() : null;
      if (!j || !(j.signerName || j.signerTitle || j.signerEmail)) return;
      saved.current = JSON.stringify({ signerName: j.signerName || '', signerTitle: j.signerTitle || '', signerEmail: j.signerEmail || '' });
      setF((cur) => (cur.signerName || cur.signerTitle || cur.signerEmail ? cur : { ...cur, signerName: j.signerName || '', signerTitle: j.signerTitle || '', signerEmail: j.signerEmail || '' }));
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, zip]);

  const [emailErr, setEmailErr] = useState(''); const [emailFix, setEmailFix] = useState(''); const [emailGood, setEmailGood] = useState(false);

  // Checks the address when the owner leaves the field: format, common typos, and whether the domain takes mail.
  async function checkEmail() {
    const v = f.signerEmail.trim().toLowerCase();
    if (!v) return;
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(v)) return setEmailErr('Enter a full email address, like name@company.com.');
    const [user, domain] = v.split('@');
    const TYPOS: Record<string, string> = {
      'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gnail.com': 'gmail.com', 'gmaill.com': 'gmail.com',
      'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hotmail.con': 'hotmail.com',
      'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'aol.con': 'aol.com', 'icloud.con': 'icloud.com', 'iclould.com': 'icloud.com',
    };
    const fixed = TYPOS[domain] || (/\.(con|cmo|vom|comm)$/.test(domain) ? domain.replace(/\.(con|cmo|vom|comm)$/, '.com') : '');
    if (fixed) return setEmailFix(`${user}@${fixed}`);
    try {
      const r = await fetch(`/api/email-check?email=${encodeURIComponent(v)}`);
      const j = await r.json();
      if (j.ok === false) setEmailErr('That email address doesn’t look right. Check for a typo after the @.'); else setEmailGood(true);
    } catch { /* never block on a network hiccup */ }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (emailErr) return setErr('Please fix your email address first.');
    if (!sig) return setErr('Please draw your signature.');
    setBusy(true); setErr('');
    try {
      const r = await post(`/api/claim/${code}/sign`, { ...f, signaturePng: sig, zip, agreementVersion: view.agreement?.version });
      const j = await r.json(); setBusy(false);
      if (r.ok) return onDone(j);
      setErr(j.error || 'Could not sign. Please try again.');
      if (j.reload) onReload();   // the agreement changed: show the current text before they sign
    } catch { setBusy(false); setErr('We could not reach the server. Check your connection and try again.'); }
  }

  return (
    <form onSubmit={submit} className={card}>
      <h2 className="text-[22px] font-medium uppercase text-[#13302a]">Step 1 · Sign the agreement</h2>
      <p className="mt-2 text-[14px] text-[#4a5550]">Read the agreement, then sign. We’ll email you a signed copy for your records.</p>
      <pre className="mt-5 max-h-72 overflow-auto whitespace-pre-wrap border border-[#e6e0d5] bg-[#fbf9f5] p-4 font-[family-name:var(--font-display)] text-[13px] leading-relaxed text-[#2b3631]">{text}</pre>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className={label}>Your full name<input required className={input} maxLength={120} autoComplete="name" value={f.signerName} onChange={(e) => setF({ ...f, signerName: e.target.value })} onBlur={() => saveDraft()} /></label>
        <label className={label}>Title (e.g. President, Member, Officer)<input className={input} maxLength={120} autoComplete="organization-title" value={f.signerTitle} onChange={(e) => setF({ ...f, signerTitle: e.target.value })} onBlur={() => saveDraft()} /></label>
        <label className={`${label} sm:col-span-2`}>Email (we send your signed copy here)
          <input required type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} className={`${input} ${emailErr ? 'border-red-600' : ''}`} value={f.signerEmail}
            onChange={(e) => { setF({ ...f, signerEmail: e.target.value }); setEmailErr(''); setEmailFix(''); setEmailGood(false); }} onBlur={() => { checkEmail(); saveDraft(); }} aria-invalid={!!emailErr} maxLength={254} />
          {emailFix && <button type="button" onClick={() => { setF({ ...f, signerEmail: emailFix }); saveDraft({ signerEmail: emailFix }); setEmailFix(''); setEmailErr(''); }} className="mt-1 block text-left text-[13px] font-normal text-[#a8703f] underline">Did you mean {emailFix}?</button>}
          {emailErr && <span className="mt-1 block text-[13px] font-normal text-red-700">{emailErr}</span>}
          {emailGood && !emailErr && !emailFix && <span className="mt-1 block text-[13px] font-normal text-green-800">✓ Looks good</span>}
          <span className="mt-1 block text-[12px] font-normal text-[#6b756f]">We’ll save this so we can help you finish.</span>
        </label>
        <div className="sm:col-span-2"><div className={label}>Signature</div><div className="mt-1"><SignaturePad onChange={setSig} /></div></div>
      </div>
      <label className="mt-5 flex items-start gap-2 text-[14px]">
        <input type="checkbox" checked={f.esignConsent} onChange={(e) => setF({ ...f, esignConsent: e.target.checked })} className="mt-1 accent-[#13302a]" />
        <span>
          I agree to use electronic records and signatures for this claim, and I can open and keep PDF files.{' '}
          <button type="button" onClick={() => setShowEsign(!showEsign)} className="py-1 text-[#a8703f] underline">{showEsign ? 'Hide details' : 'Read the details'}</button>
        </span>
      </label>
      {showEsign && <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap border border-[#e6e0d5] bg-[#fbf9f5] p-4 font-[family-name:var(--font-display)] text-[12px] leading-relaxed text-[#2b3631]">{ESIGN_DISCLOSURE}</pre>}
      <label className="mt-3 flex items-start gap-2 text-[14px]">
        <input type="checkbox" checked={f.accept} onChange={(e) => setF({ ...f, accept: e.target.checked })} className="mt-1 accent-[#13302a]" />
        I am authorized to act for {view.respondent}. I agree to the terms above, including that I cannot cancel after signing and that
        Whitmore Kane has six months to recover these funds.
      </label>
      {err && <p className="mt-3 text-[14px] text-red-700">{err}</p>}
      <button disabled={busy || !f.accept || !f.esignConsent} className={`mt-6 ${btn}`}>{busy ? 'Signing…' : 'Sign and continue'}</button>
    </form>
  );
}

function DetailsStep({ view, code, zip, helper, onDone, onView }: { view: View; code: string; zip: string; helper: boolean; onDone: (v: View) => void; onView: (v: View) => void }) {
  return <ReceiptWizard view={view} code={code} zip={zip} helper={helper} onDone={onDone} onView={onView} />;
}

function RefundRequestStep({ code, zip, agency, count, onDone }: { code: string; zip: string; agency: string; count: number; onDone: (v: View) => void }) {
  type F = { requestorName: string; phone: string | null; email: string; mailingAddress: string; respondent: string; summons: string[]; reason: string; agency: string };
  const [f, setF] = useState<F | null>(null);
  const [sig, setSig] = useState('');
  const [phone, setPhone] = useState('');
  const [certify, setCertify] = useState(false);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const today = new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', timeZone: 'America/New_York' });

  useEffect(() => {
    fetch(`/api/claim/${code}/refund-request?fields=1&zip=${encodeURIComponent(zip)}`).then(async (r) => {
      const j = await r.json(); if (r.ok) { setF(j); setPhone(j.phone || ''); } else setErr(j.error || 'Could not load the form.');
    }).catch(() => setErr('We could not reach the server. Try again.'));
  }, [code, zip]);

  async function sign() {
    if (!sig) return setErr('Please sign in the box.');
    setBusy(true); setErr('');
    const r = await post(`/api/claim/${code}/refund-request`, { certify, signaturePng: sig, phone, zip });
    const j = await r.json(); setBusy(false);
    r.ok ? onDone(j) : setErr(j.error);
  }

  const row = (k: string, v: React.ReactNode) => (
    <div className="grid gap-0.5 border-b border-[#e6e0d5] py-2.5 sm:grid-cols-[210px_1fr] sm:gap-4">
      <dt className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#6b756f]">{k}</dt>
      <dd className="break-words text-[15px] font-medium text-[#13302a]">{v || '—'}</dd>
    </div>
  );

  return (
    <div className={card}>
      <h2 className="text-[22px] font-medium uppercase text-[#13302a]">Step 3 · Sign the refund request</h2>
      <p className="mt-2 text-[14px] text-[#4a5550]">This is {agency}’s official refund request, filled in for you. Check the details, then sign at the bottom.</p>

      {!f && !err && <p className="mt-6 text-[14px] text-[#6b756f]">Loading your form…</p>}
      {f && (
        <div className="mt-6 border border-[#d6cec0]">
          <div className="border-b border-[#d6cec0] bg-[#13302a] px-5 py-3 text-white">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#e0b98f]">{f.agency}</div>
            <div className="mt-0.5 text-[17px] font-semibold">Form to request a refund</div>
          </div>
          <dl className="px-5 pb-2 pt-1">
            {row('Requested by', f.requestorName)}
            {row('Phone', <input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Best number if the agency has a question" className="w-full border-b border-[#cfc8bc] bg-transparent py-1 text-[15px] font-medium outline-none focus:border-[#a8703f]" />)}
            {row('Email', f.email)}
            {row('Mail the refund check to', f.mailingAddress)}
            {row('Respondent', f.respondent)}
            {row(f.summons.length > 1 ? `Violations (${f.summons.length})` : 'Violation', <span className="font-mono text-[14px]">{f.summons.join(', ')}</span>)}
            {row('Reason for refund', <>☒ {f.reason}</>)}
          </dl>

          <div className="border-t-2 border-[#13302a] bg-[#fbf9f5] px-5 py-5">
            <div className="text-[12px] font-bold uppercase tracking-[0.15em] text-[#13302a]">Signature and certification</div>
            <label className="mt-3 flex items-start gap-2 text-[14px] text-[#2b3631]">
              <input type="checkbox" checked={certify} onChange={(e) => setCertify(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#13302a]" />
              <span>I, <b>{f.requestorName}</b>, certify under penalty of perjury that I am authorized to submit this request and that, to the best of my knowledge, the information on it and in the attachments is true.</span>
            </label>
            <div className="mt-5 grid gap-5 sm:grid-cols-[1fr_170px] sm:items-end">
              <div>
                <div className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-[#a8703f]"><span aria-hidden>✍</span> Sign here</div>
                <SignaturePad onChange={setSig} />
              </div>
              <div>
                <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#6b756f]">Date</div>
                <div className="mt-1 border-b border-[#13302a] pb-1 font-mono text-[18px] text-[#13302a]">{today}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {err && <p className="mt-4 text-[14px] text-red-700">{err}</p>}
      <button onClick={sign} disabled={busy || !certify || !sig || !f} className={`mt-6 max-sm:w-full ${btn}`}>{busy ? 'Signing…' : 'Sign refund request'}</button>
    </div>
  );
}

function Track({ view, code, zip, onDone }: { view: View; code: string; zip: string; onDone: (v: View) => void }) {
  const credited = view.status === 'credit_applied';   // the agency used the credit on other balances; no check comes
  const filed = credited || ['filed', 'paid', 'closed'].includes(view.status);
  const paid = ['paid', 'closed'].includes(view.status);   // "Refund issued": the agency's check is out, with us or with the owner
  const closed = view.status === 'closed';
  const ownerHas = view.checkHolder === 'owner';           // the check went to the owner: nothing for us to mail
  const mailed = closed && !ownerHas;
  const feePaid = !!view.fee?.paid;
  const day = (s?: string | null) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '');
  const items = [
    { t: 'Agreement signed', done: true },
    ...(view.refundRequestSigned ? [{ t: 'Refund request signed', done: true }] : []),
    { t: `Filed with ${view.agency}`, done: filed, d: filed ? (view.filedAt ? new Date(view.filedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }) : '') : 'We file within 2 business days.' },
    { t: 'Agency review', done: paid || credited, d: paid || credited ? '' : 'Checks are typically issued 3 to 4 weeks after a claim is accepted. We handle any questions that come up.' },
    credited
      ? { t: 'Credit applied', done: true, d: 'The agency applied your credit to other open balances instead of mailing a check.' }
      : {
          t: 'Refund issued', done: paid,
          d: paid ? (ownerHas ? 'The agency mailed the check to you.' : view.check?.receivedOn ? `We received the check on ${day(view.check.receivedOn)}.` : '')
            : view.ownerReportedCheck ? 'Thank you. We’re confirming the check details you sent.' : 'We’ll email you as soon as the check arrives.',
        },
    // The fee step appears once the refund is issued. The mailing step exists only when we hold the check.
    ...(paid ? [
      { t: 'Fee paid', done: feePaid, d: '' },
      ...(ownerHas ? [] : [{ t: 'Check mailed to you', done: mailed, d: mailed ? day(view.check?.mailedOn) : '' }]),
    ] : []),
  ];
  return (
    <>
    {paid && !closed && !ownerHas && <CheckArrived view={view} code={code} zip={zip} onDone={onDone} />}
    {paid && !closed && ownerHas && <OwnerHasCheck view={view} code={code} zip={zip} />}
    {mailed && (
      <div className="border-2 border-green-700/40 bg-green-50/60 p-6 sm:p-8">
        <h2 className="text-[22px] font-medium text-[#13302a]">Your check is on its way</h2>
        <p className="mt-2 text-[14px] text-[#2b3631]">We mailed it uncashed by certified mail{view.check?.mailedOn ? ` on ${day(view.check.mailedOn)}` : ''}. Thank you for working with us.</p>
      </div>
    )}
    {closed && ownerHas && (
      <div className="border-2 border-green-700/40 bg-green-50/60 p-6 sm:p-8">
        <h2 className="text-[22px] font-medium text-[#13302a]">Your claim is complete</h2>
        <p className="mt-2 text-[14px] text-[#2b3631]">You have your refund check and we’ve received your payment. Thank you for working with us.</p>
      </div>
    )}
    {view.canReportCheck && <GotCheck code={code} zip={zip} onDone={onDone} />}
    {!paid && view.ownerReportedCheck && (
      <div className="border-2 border-green-700/40 bg-green-50/60 p-6 sm:p-8">
        <h2 className="text-[22px] font-medium text-[#13302a]">Thank you. We have your check details.</h2>
        <p className="mt-2 text-[14px] text-[#2b3631]">The check is yours to deposit. We’re confirming the amount{view.check?.amount ? ` (${usd(view.check.amount)})` : ''}, and your invoice will appear on this page. We’ll email you when it’s ready.</p>
      </div>
    )}
    {!filed && (
      <div className="border border-[#ecdcb8] bg-[#fbf6e9] p-6 sm:p-8">
        <h2 className="text-[22px] font-medium text-[#13302a]">Here’s what’s next</h2>
        <ul className="mt-4 grid gap-2 text-[15px] text-[#2b3631] [&>li]:ml-5 [&>li]:list-[square] [&>li]:marker:text-[#a8703f]">
          <li>We file your refund request with {view.agency} within <b>2 business days</b>.</li>
          <li>The agency reviews it. Checks are typically issued <b>3 to 4 weeks</b> after a claim is accepted. If the agency asks for anything, we handle it and email you only if we need you.</li>
          <li>We email you as soon as your check arrives.</li>
        </ul>
      </div>
    )}
    {!paid && !credited && !(filed && !view.refundRequestSigned) && (view.records || []).some((r) => !r.proof) && (
      <div className={card}>
        <h2 className="text-[22px] font-medium uppercase text-[#13302a]">Receipts still needed</h2>
        <p className="mb-4 mt-2 text-[14px] text-[#4a5550]">Add any receipts you’ve found since. Each one we have speeds up that payment’s refund.</p>
        <ProofList records={view.records || []} code={code} zip={zip} onView={onDone} />
      </div>
    )}
    <div className={card}>
      <h2 className="text-[22px] font-medium uppercase text-[#13302a]">Status</h2>
      <ol className="mt-6 grid gap-0">
        {items.map((it, i) => (
          <li key={it.t} className="relative flex gap-4 pb-6 last:pb-0">
            {i < items.length - 1 && <span className={`absolute left-[11px] top-6 h-full w-0.5 ${it.done ? 'bg-[#a8703f]' : 'bg-[#e0d9cd]'}`} />}
            <span className={`relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] ${it.done ? 'bg-[#a8703f] text-white' : 'border-2 border-[#d6cec0] bg-white'}`}>{it.done ? '✓' : ''}</span>
            <div>
              <div className={`text-[15px] font-medium ${it.done ? 'text-[#13302a]' : 'text-[#6b756f]'}`}>{it.t}</div>
              {it.d && <div className="text-[13px] text-[#6b756f]">{it.d}</div>}
            </div>
          </li>
        ))}
      </ol>
      {view.refundRequestSigned && <a href={`/api/claim/${code}/refund-request?zip=${encodeURIComponent(zip)}`} target="_blank" rel="noreferrer" className="mt-6 inline-block text-[14px] underline">
        Download your signed refund request
      </a>}
    </div>
    <div className="flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#13302a] text-[13px] font-semibold text-white">WK</span>
      <div className="bg-[#eef4f2] px-4 py-3 text-[14px] text-[#2b3631]">
        Need help? Email our claims team at <a className="text-[#a8703f] underline" href={`mailto:claims@whitmorekane.com?subject=Claim%20${code}`}>claims@whitmorekane.com</a> and include your claim code.
      </div>
    </div>
    </>
  );
}

// "Pay our fee": by check, or by ACH through a secure invoice page. Used whether we hold the check or the owner does.
function PayFee({ view, code, zip, note }: { view: View; code: string; zip: string; note: string }) {
  const fee = view.fee;
  const [achBusy, setAchBusy] = useState(false); const [achErr, setAchErr] = useState('');

  // Opens the secure invoice page with the bank details for the transfer (created the first time it is asked for).
  async function payAch() {
    if (fee?.payUrl) { window.open(fee.payUrl, '_blank', 'noopener'); return; }
    setAchBusy(true); setAchErr('');
    try {
      const r = await post(`/api/claim/${code}/pay`, { zip });
      const j = await r.json();
      if (r.ok && j.url) window.location.href = j.url; else setAchErr(j.error || 'ACH payment isn’t available right now.');
    } catch { setAchErr('We could not reach the server. Try again.'); }
    setAchBusy(false);
  }
  // No invoice yet: we are still confirming the amount on the check.
  if (!fee) return <p className="mt-1 text-[14px] text-[#4a5550]">We’re confirming the amount on the check. Your invoice will appear here, and we’ll email you when it’s ready.</p>;
  if (fee.paid) return <p className="mt-1 text-[14px] text-green-900">Payment received. Thank you.</p>;
  return (
    <>
      <p className="mt-1 text-[14px] text-[#4a5550]">{fee.ach ? `Choose how to pay ${usd(fee.due)}.` : 'Pay by check. To pay by ACH instead, email claims@whitmorekane.com and we’ll send a secure link.'}</p>
      <div className={`mt-3 grid gap-4 ${fee.ach ? 'lg:grid-cols-2' : ''}`}>
        <div className="border border-[#e6e0d5] bg-[#faf8f4] p-4">
          <div className="text-[16px] font-semibold text-[#13302a]">Pay by check</div>
          <dl className="mt-3 grid gap-2 text-[14px] text-[#2b3631]">
            <div><dt className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#6b756f]">Amount</dt><dd className="text-[18px] font-semibold text-[#13302a]">{usd(fee.due)}</dd></div>
            <div><dt className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#6b756f]">Pay to the order of</dt><dd className="font-semibold">Whitmore Kane LLC</dd></div>
            <div><dt className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#6b756f]">Memo line</dt><dd className="font-semibold">Claim {view.code}</dd></div>
            <div><dt className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#6b756f]">Mail to</dt><dd>Whitmore Kane LLC<br />30-10 41st Avenue, Suite 218<br />Long Island City, NY 11101</dd></div>
          </dl>
        </div>
        {fee.ach && (
          <div className="border border-[#e6e0d5] bg-[#faf8f4] p-4">
            <div className="text-[16px] font-semibold text-[#13302a]">Pay by ACH</div>
            <p className="mt-3 text-[14px] text-[#4a5550]">Send a bank transfer from your own bank. We give you the account details and an invoice on a secure page. Fastest option, and there is no card fee.</p>
            <button type="button" onClick={payAch} disabled={achBusy} className={`mt-4 inline-flex items-center justify-center max-sm:w-full ${btn}`}>{achBusy ? 'Opening…' : `Pay ${usd(fee.due)} by ACH`}</button>
            {achErr && <p className="mt-3 text-[14px] text-red-700">{achErr}</p>}
          </div>
        )}
      </div>
      <p className="mt-3 text-[13px] text-[#6b756f]">{note}</p>
    </>
  );
}

// Shown once the agency's check has arrived with us: see the check, confirm the address, pay the fee, and it ships when the fee clears.
function CheckArrived({ view, code, zip, onDone }: { view: View; code: string; zip: string; onDone: (v: View) => void }) {
  const c = view.check, fee = view.fee;
  const img = `/api/claim/${code}/check?zip=${encodeURIComponent(zip)}`;
  const num = 'grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold';
  const addressDone = view.hasForwardAddress, feeDone = !!fee?.paid;
  return (
    <div className="border-2 border-[#a8703f] bg-white p-6 sm:p-8">
      <h2 className="text-[22px] font-medium text-[#13302a]">Good news: your check has arrived</h2>
      <p className="mt-2 text-[14px] text-[#4a5550]">We’ve received and verified the agency’s check. It is made out to you, and we will never cash it.</p>

      {c?.hasImage && (
        <div className="mt-5">
          <div className="hidden border border-[#e6e0d5] sm:block"><iframe src={img} title="Your refund check" className="h-[300px] w-full" /></div>
          <a href={img} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center justify-center rounded-full border border-[#13302a] px-6 py-2.5 text-[14px] font-semibold text-[#13302a] max-sm:w-full">View your check</a>
        </div>
      )}

      <ol className="mt-7 grid gap-6">
        <li className="flex gap-3">
          <span className={`${num} ${addressDone ? 'bg-green-700 text-white' : 'bg-[#13302a] text-white'}`}>{addressDone ? '✓' : 1}</span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-semibold text-[#13302a]">Tell us where to mail it</div>
            {addressDone ? <p className="mt-1 text-[14px] text-green-900">Mailing address saved.</p> : <ForwardAddress view={view} code={code} zip={zip} onDone={onDone} />}
          </div>
        </li>
        <li className="flex gap-3">
          <span className={`${num} ${feeDone ? 'bg-green-700 text-white' : 'bg-[#13302a] text-white'}`}>{feeDone ? '✓' : 2}</span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-semibold text-[#13302a]">Pay our fee</div>
            <PayFee view={view} code={code} zip={zip} note="This page updates when your payment arrives and when your check is mailed." />
          </div>
        </li>
        <li className="flex gap-3">
          <span className={`${num} border-2 border-[#d6cec0] bg-white text-[#6b756f]`}>3</span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-semibold text-[#13302a]">We mail your check</div>
            <p className="mt-1 text-[14px] text-[#4a5550]">Your original check goes out the same business day your payment clears, uncashed, by USPS Certified Mail with tracking. Payments that clear after 3 p.m. Eastern ship the next business day.</p>
          </div>
        </li>
      </ol>
    </div>
  );
}

// The agency mailed the check to the owner. There is nothing for us to send, so this is only the confirmed amount and the fee.
function OwnerHasCheck({ view, code, zip }: { view: View; code: string; zip: string }) {
  const c = view.check;
  return (
    <div className="border-2 border-[#a8703f] bg-white p-6 sm:p-8">
      <h2 className="text-[22px] font-medium text-[#13302a]">Your refund has been issued</h2>
      <p className="mt-2 text-[14px] text-[#4a5550]">
        The agency sent the check straight to you{c?.amount ? <>, and we’ve confirmed it for <b>{usd(c.amount)}</b></> : ''}. It is yours to deposit.
      </p>
      <div className="mt-6">
        <div className="text-[16px] font-semibold text-[#13302a]">Pay our fee</div>
        <PayFee view={view} code={code} zip={zip} note="This page updates when your payment arrives." />
      </div>
    </div>
  );
}

// While the claim is with the agency: the check normally comes to us, but sometimes the City mails it to the owner.
function GotCheck({ code, zip, onDone }: { code: string; zip: string; onDone: (v: View) => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ checkDate: '', checkNumber: '', amount: '' });
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const today = new Date().toLocaleDateString('en-CA');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setErr('Please add a photo of the check.');
    setBusy(true); setErr('');
    try {
      const r = await post(`/api/claim/${code}/upload-url`, { kind: 'refund_check', fileName: file.name, zip });
      const j = await r.json();
      if (!r.ok) { setBusy(false); return setErr(j.error || 'Could not upload the photo.'); }
      // The demo claim never stores files.
      const { error } = code === 'DEMO' ? { error: null } : await supabase.storage.from('claim-docs').uploadToSignedUrl(j.path, j.token, file);
      if (error) { setBusy(false); return setErr('The photo didn’t upload. Please try again.'); }
      const r2 = await post(`/api/claim/${code}/got-check`, { ...f, path: j.path, fileName: file.name, zip });
      const j2 = await r2.json(); setBusy(false);
      r2.ok ? onDone(j2) : setErr(j2.error || 'Could not save. Please try again.');
    } catch { setBusy(false); setErr('We could not reach the server. Check your connection and try again.'); }
  }

  return (
    <div className={card}>
      <h2 className="text-[22px] font-medium uppercase text-[#13302a]">Your refund check</h2>
      <p className="mt-2 text-[14px] text-[#4a5550]">The City usually mails the check to us. If it comes to you, tell us here.</p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-4 rounded-full border border-[#13302a] px-6 py-2.5 text-[14px] font-semibold text-[#13302a] max-sm:w-full">I got the check</button>
      ) : (
        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-3">
          <label className={label}>Date on the check<input required type="date" max={today} className={input} value={f.checkDate} onChange={(e) => setF({ ...f, checkDate: e.target.value })} /></label>
          <label className={label}>Check number<input required inputMode="numeric" maxLength={30} className={input} value={f.checkNumber} onChange={(e) => setF({ ...f, checkNumber: e.target.value })} /></label>
          <label className={label}>Amount<input required inputMode="decimal" placeholder="$0.00" maxLength={16} className={input} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
          <div className="sm:col-span-3">
            <div className={label}>Photo of the check</div>
            <label className="mt-1 flex cursor-pointer items-center justify-center rounded-sm border border-dashed border-[#a8703f] bg-[#fbf9f5] px-4 py-4 text-center text-[14px] font-medium text-[#13302a]">
              {file ? file.name : 'Take a photo or choose a file'}
              <input type="file" accept=".pdf,image/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </label>
            <p className="mt-1 text-[12px] text-[#6b756f]">The front of the check is enough.</p>
          </div>
          {err && <p className="text-[14px] text-red-700 sm:col-span-3">{err}</p>}
          <div className="flex flex-wrap items-center gap-4 sm:col-span-3">
            <button disabled={busy} className={`max-sm:w-full ${btn}`}>{busy ? 'Sending…' : 'Send check details'}</button>
            <button type="button" onClick={() => setOpen(false)} className="text-[14px] underline">Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}

function ForwardAddress({ view, code, zip, onDone }: { view: View; code: string; zip: string; onDone: (v: View) => void }) {
  const onFile = view.respondentAddress || '';
  const [choice, setChoice] = useState(onFile ? 'file' : 'other');
  const [name, setName] = useState(view.respondent);
  const [other, setOther] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const street = choice === 'file' ? onFile : other;
    const r = await post(`/api/claim/${code}/forward-address`, { address: `${name.trim()}\n${street.trim()}`, zip });
    const j = await r.json(); setBusy(false);
    r.ok ? onDone(j) : setErr(j.error);
  }
  const radio = 'flex cursor-pointer items-start gap-3 border p-4 text-[14px]';
  return (
    <form onSubmit={save} className="mt-3">
      <label className={label}>Name on the envelope<input required className={input} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="mt-4 grid gap-3">
        {onFile && (
          <label className={`${radio} ${choice === 'file' ? 'border-[#a8703f] bg-[#fbf9f5]' : 'border-[#ddd5c7]'}`}>
            <input type="radio" name="addr" checked={choice === 'file'} onChange={() => setChoice('file')} className="mt-1 accent-[#13302a]" />
            <span className="min-w-0"><span className="block font-medium text-[#13302a]">Address on file</span><span className="break-words">{onFile}</span></span>
          </label>
        )}
        <label className={`${radio} ${choice === 'other' ? 'border-[#a8703f] bg-[#fbf9f5]' : 'border-[#ddd5c7]'}`}>
          <input type="radio" name="addr" checked={choice === 'other'} onChange={() => setChoice('other')} className="mt-1 accent-[#13302a]" />
          <span className="block font-medium text-[#13302a]">A different address</span>
        </label>
        {choice === 'other' && <AddressLookup value={other} onChange={setOther} className={input} />}
      </div>
      {err && <p className="mt-3 text-[14px] text-red-700">{err}</p>}
      <button disabled={busy} className="mt-4 rounded-full bg-[#13302a] px-6 py-2.5 text-[14px] font-semibold text-white disabled:opacity-50 max-sm:w-full">{busy ? 'Saving…' : 'Save mailing address'}</button>
    </form>
  );
}

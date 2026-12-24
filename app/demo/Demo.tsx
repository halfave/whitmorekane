'use client';
import { useState } from 'react';
import ClaimPage from '../claim/[code]/page';

// A click-through of the owner portal with sample data. Every request the portal makes for claim DEMO
// is answered here in the browser: nothing is saved, emailed, filed or charged.
const PARAMS = Promise.resolve({ code: 'DEMO' });
const RECS = [
  { summons: 'DEMO0001X', agency: 'DOB', year: 2024, property: '123 Sample Street, Brooklyn', paid: 5000, credit: 2500 },
  { summons: 'DEMO0002X', agency: 'DOB', year: 2024, property: '123 Sample Street, Brooklyn', paid: 3750, credit: 1875 },
  { summons: 'DEMO0003X', agency: 'DOB', year: 2025, property: '45 Example Avenue, Queens', paid: 2500, credit: 1250 },
];
const AMOUNT = 5625, FEE_PCT = 15, FEE = 843.75;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

type S = {
  status: string; signed: boolean; hasInfo: boolean; rr: boolean; filedAt: string | null;
  proofs: Record<string, { fileName: string; path: string }>; cant: Record<string, boolean>;
  addr: boolean; feePaid: boolean; mailed: boolean;
  holder: 'firm' | 'owner' | null; reported: boolean;
};
const fresh = (): S => ({ status: 'viewed', signed: false, hasInfo: false, rr: false, filedAt: null, proofs: {}, cant: {}, addr: false, feePaid: false, mailed: false, holder: null, reported: false });
const allProofs = () => Object.fromEntries(RECS.map((r) => [r.summons, { fileName: 'CityPay receipt.pdf', path: 'demo/receipt.pdf' }]));
const STAGES: { label: string; make: () => S }[] = [
  { label: 'Owner opens claim', make: fresh },
  { label: 'Upload receipts', make: () => ({ ...fresh(), status: 'signed', signed: true }) },
  { label: 'Sign refund request', make: () => ({ ...fresh(), status: 'signed', signed: true, hasInfo: true, proofs: allProofs() }) },
  { label: 'In progress', make: () => ({ ...fresh(), status: 'info_submitted', signed: true, hasInfo: true, rr: true, proofs: allProofs() }) },
  { label: 'Filed', make: () => ({ ...fresh(), status: 'filed', signed: true, hasInfo: true, rr: true, proofs: allProofs(), filedAt: new Date().toISOString() }) },
  { label: 'Refund issued', make: () => ({ ...fresh(), status: 'paid', signed: true, hasInfo: true, rr: true, proofs: allProofs(), filedAt: new Date(Date.now() - 24 * 864e5).toISOString() }) },
  { label: 'Fee paid', make: () => ({ ...fresh(), status: 'paid', signed: true, hasInfo: true, rr: true, proofs: allProofs(), filedAt: new Date(Date.now() - 24 * 864e5).toISOString(), addr: true, feePaid: true }) },
  { label: 'Check mailed', make: () => ({ ...fresh(), status: 'closed', signed: true, hasInfo: true, rr: true, proofs: allProofs(), filedAt: new Date(Date.now() - 24 * 864e5).toISOString(), addr: true, feePaid: true, mailed: true }) },
];

let state: S = fresh();
// The agreement shown to a new signer, passed in by the server page so the demo matches the live portal.
let agreement: { version: string; text: string } | null = null;

function view() {
  const s = state;
  const arrived = ['paid', 'closed'].includes(s.status);
  return {
    code: 'DEMO', respondent: 'SAMPLE OWNER LLC', amount: AMOUNT, feePct: FEE_PCT, status: s.status,
    agency: s.signed ? 'the City agency' : 'a New York City agency',
    signed: s.signed, hasInfo: s.hasInfo, hasForwardAddress: s.addr,
    docs: Object.keys(s.proofs).length ? ['proof_of_payment'] : [],
    records: s.signed ? RECS.map((r) => ({ ...r, proof: s.proofs[r.summons] || null, cantFind: !!s.cant[r.summons] })) : [],
    checkHolder: s.holder === 'owner' ? 'owner' : arrived ? 'firm' : null, ownerReportedCheck: s.reported, canReportCheck: s.status === 'filed' && !s.reported,
    agreement: s.signed ? null : agreement,
    check: arrived || s.reported ? { amount: AMOUNT, number: '0303290000', receivedOn: today(), mailedOn: s.mailed ? today() : null, hasImage: true } : null,
    fee: arrived ? { total: FEE, paid: s.feePaid, due: s.feePaid ? 0 : FEE, payUrl: '/demo/pay', ach: true } : null,
    refundRequestSigned: s.rr, filedAt: s.filedAt,
    respondentAddress: s.signed ? '123 Sample Street, New York, NY 10001' : null,
    details: s.signed ? { summons: RECS.map((r) => r.summons), property: null, penalty: null, paid: null } : null,
  };
}

function handle(path: string, method: string, b: any): [number, any] {
  const s = state;
  if (!path && method === 'GET') return [200, view()];
  if (path === 'verify-email') {
    if (b.step === 'send') return [200, { sent: true }];
    return /^\d{6}$/.test(String(b.otp || '').replace(/\D/g, '')) ? [200, { verified: true }] : [400, { error: 'Demo: type any 6 digits.' }];
  }
  if (path === 'sign') { s.signed = true; s.status = 'signed'; return [200, view()]; }
  if (path === 'upload-url') return [200, { path: `demo/${Date.now()}-${b.fileName || 'receipt.pdf'}`, token: 'demo' }];
  if (path === 'documents') {
    if (typeof b.cantFind === 'boolean') s.cant[b.summons] = b.cantFind;
    else if (b.summons) { s.proofs[b.summons] = { fileName: b.fileName || 'Uploaded file', path: b.path }; s.cant[b.summons] = false; }
    return [200, { ok: true, view: view() }];
  }
  if (path === 'info') {
    if (!String(b.entityName || '').trim()) return [400, { error: 'Please enter the owner or company name.' }];
    if (!b.payUnknown && !Object.keys(s.proofs).length && !Object.values(s.cant).some(Boolean)) return [400, { error: 'Upload proof for at least one record, or tick “I can’t find it.”' }];
    s.hasInfo = true; return [200, view()];
  }
  if (path === 'refund-request' && method === 'GET') return [200, { requestorName: 'Jordan Sample', phone: '(212) 555-0100', email: 'jordan@example.com', mailingAddress: 'c/o Whitmore Kane, 30-10 41st Avenue, Suite 218, Long Island City, NY 11101', respondent: 'SAMPLE OWNER LLC', summons: RECS.map((r) => r.summons), reason: 'Overpayment', agency: 'OATH Hearings Division' }];
  if (path === 'refund-request') {
    if (!b.certify) return [400, { error: 'Please confirm the certification.' }];
    s.rr = true; s.status = 'info_submitted'; return [200, view()];
  }
  if (path === 'handoff') return /@/.test(String(b.email || '')) ? [200, { ok: true }] : [400, { error: 'That email address doesn’t look right.' }];
  if (path === 'draft') return [200, {}];
  if (path === 'got-check') { s.holder = 'owner'; s.reported = true; return [200, view()]; }
  if (path === 'forward-address') { s.addr = true; return [200, view()]; }
  return [404, { error: 'Not part of the demo.' }];
}

if (typeof window !== 'undefined' && !(window as any).__wkDemo) {
  (window as any).__wkDemo = true;
  const real = window.fetch.bind(window);
  window.fetch = async (input: any, init?: any) => {
    const url = typeof input === 'string' ? input : input?.url || String(input);
    const m = url.match(/\/api\/claim\/DEMO(?:\/([a-z-]+))?(?:\?|$)/i);
    if (!m) return real(input, init);
    let body: any = {};
    try { body = init?.body ? JSON.parse(init.body) : {}; } catch {}
    const [status, json] = handle(m[1] || '', String(init?.method || 'GET').toUpperCase(), body);
    await new Promise((r) => setTimeout(r, 300));
    return new Response(JSON.stringify(json), { status, headers: { 'content-type': 'application/json' } });
  };
}

export default function Demo({ current }: { current: { version: string; text: string } }) {
  agreement = current;
  const [n, setN] = useState(0);       // remounts the portal when a stage is picked
  const [at, setAt] = useState(0);
  const pick = (i: number) => { state = STAGES[i].make(); setAt(i); setN((x) => x + 1); window.scrollTo({ top: 0 }); };
  return (
    <div>
      <div className="sticky top-0 z-40 border-b border-[#a8703f] bg-[#13302a] text-white">
        <div className="mx-auto max-w-5xl px-4 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[12px]">
            <span><b className="tracking-[0.15em] text-[#e0b98f]">DEMO</b> · Sample data. Nothing is saved, emailed, filed or charged.</span>
            <span className="flex gap-4"><a className="underline" href="/demo/sample-letter.pdf" target="_blank" rel="noreferrer">The letter</a><a className="underline" href="/demo/emails" target="_blank" rel="noreferrer">The emails</a></span>
          </div>
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
            {STAGES.map((s, i) => (
              <button key={s.label} onClick={() => pick(i)} className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-medium ${i === at ? 'border-[#c9935f] bg-[#c9935f] text-[#13302a]' : 'border-white/30 text-white'}`}>{i + 1}. {s.label}</button>
            ))}
          </div>
        </div>
      </div>
      <ClaimPage key={n} params={PARAMS} />
    </div>
  );
}

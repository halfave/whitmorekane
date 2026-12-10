'use client';
import { useState } from 'react';

export type HandoffInfo = { email: string; sentAt: string; opened: boolean } | null;

const post = (url: string, body: object) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

// "Someone else pays our violations": one email address, and they get an upload-only link.
export default function Handoff({ code, zip, count, handoff, onView }: { code: string; zip: string; count: number; handoff: HandoffInfo; onView: (v: any) => void }) {
  const [email, setEmail] = useState('');
  const [again, setAgain] = useState(false);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const many = count > 1;

  async function send() {
    setErr('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) { setErr('Enter their email address.'); return; }
    setBusy(true);
    try {
      const r = await post(`/api/claim/${code}/handoff`, { email: email.trim(), zip });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Could not send. Please try again.');
      setEmail(''); setAgain(false); onView(j.view);
    } catch (e: any) { setErr(e.message || 'Could not send. Please try again.'); }
    setBusy(false);
  }

  if (handoff && !again) {
    const when = new Date(handoff.sentAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/New_York' });
    return (
      <div className="border-2 border-green-700/40 bg-green-50/60 p-5">
        <div className="text-[16px] font-semibold text-[#13302a]">✓ Sent to {handoff.email}</div>
        <p className="mt-1 text-[14px] text-[#2b3631]">
          We emailed them on {when} with a link to upload the receipt{many ? 's' : ''}. They don’t need an account or your claim code.
          {handoff.opened ? ' They’ve opened it.' : ' We’ll email you if we still need anything.'}
        </p>
        <button type="button" onClick={() => setAgain(true)} className="mt-3 text-[13px] font-medium text-[#13302a] underline">Send it to a different address</button>
      </div>
    );
  }

  return (
    <div className="border-2 border-[#a8703f] bg-white p-5">
      <div className="text-[16px] font-semibold text-[#13302a]">Who has your payment records?</div>
      <p className="mt-1 text-[14px] text-[#4a5550]">
        Enter the email of your accountant, bookkeeper or managing agent. We’ll send them the list of payment{many ? 's' : ''} and a link to upload
        the receipt{many ? 's' : ''}. That’s all they can do: they can’t see or change your agreement.
      </p>
      <div className="mt-4 flex flex-wrap items-start gap-3">
        <input type="email" inputMode="email" autoComplete="off" placeholder="name@theirfirm.com" value={email} onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } }}
          aria-label="Their email address"
          className="min-w-0 flex-1 basis-[240px] rounded-sm border border-[#cfc8bc] bg-white px-3 py-2.5 text-[15px] outline-none focus:border-[#13302a] focus:ring-1 focus:ring-[#13302a]" />
        <button type="button" onClick={send} disabled={busy}
          className="rounded-full bg-gradient-to-b from-[#c9935f] to-[#a8703f] px-7 py-2.5 text-[14px] font-semibold text-white shadow-sm disabled:opacity-50">
          {busy ? 'Sending…' : 'Send them the request'}
        </button>
      </div>
      {err && <p className="mt-2 text-[13px] text-red-700">{err}</p>}
      {handoff && again && <button type="button" onClick={() => setAgain(false)} className="mt-3 text-[13px] underline">Cancel</button>}
    </div>
  );
}

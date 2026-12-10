'use client';
import { useEffect, useState } from 'react';

// Landing page for the "Confirm this is your email" button. The confirmation happens on a button press here,
// not on page load, so an email scanner that opens the link can't confirm on the owner's behalf.
export default function Confirm() {
  const [q, setQ] = useState<{ c: string; a: string; t: string } | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setQ({ c: p.get('c') || '', a: p.get('a') || '', t: p.get('t') || '' });
  }, []);

  async function confirm() {
    if (!q) return;
    setState('busy');
    try {
      const r = await fetch(`/api/claim/${encodeURIComponent(q.c)}/confirm-email`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a: q.a, t: q.t }) });
      const j = await r.json();
      if (r.ok) { setMsg(j.email || ''); setState('done'); } else { setMsg(j.error || 'This link is not valid.'); setState('error'); }
    } catch { setMsg('We could not reach the server. Try again.'); setState('error'); }
  }

  return (
    <section className="bg-[#f4efe6] font-[family-name:var(--font-display)]">
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        {state === 'done' ? (
          <>
            <h1 className="text-[28px] font-medium uppercase text-[#13302a]">Email confirmed</h1>
            <p className="mt-4 text-[15px] text-[#4a5550]">Thank you. {msg ? `We’ll send updates about your claim to ${msg}.` : 'We’ll send updates about your claim to this address.'} There is nothing else to do here.</p>
            {q?.c && <a href={`/claim/${q.c}`} className="mt-6 inline-block text-[14px] underline">Go to your claim</a>}
          </>
        ) : (
          <>
            <h1 className="text-[28px] font-medium uppercase text-[#13302a]">Confirm your email</h1>
            <p className="mt-4 text-[15px] text-[#4a5550]">Press the button to confirm this is the email address you used to sign your Whitmore Kane agreement.</p>
            <button onClick={confirm} disabled={state === 'busy' || !q?.a} className="mt-6 rounded-full bg-gradient-to-b from-[#c9935f] to-[#a8703f] px-8 py-3 text-[14px] font-semibold text-white shadow-sm disabled:opacity-50">{state === 'busy' ? 'Confirming…' : 'Confirm my email'}</button>
            {state === 'error' && <p className="mt-4 text-[14px] text-red-700">{msg}</p>}
          </>
        )}
      </div>
    </section>
  );
}

'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';

export type ProofRecord = {
  summons: string; year: number | null; property: string | null; paid: number | null; credit: number | null;
  proof: { fileName: string; path: string } | null; cantFind: boolean;
};

const usd = (n: number | null | undefined) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const post = (url: string, body: object) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

// One row per record on the claim, each with its own upload button and a clear done / still-needed state.
// `api` points the same list at an upload-only link (someone other than the owner); `helper` words it for them.
export default function ProofList({ records, code, zip, onView, api, helper = false }: { records: ProofRecord[]; code: string; zip: string; onView: (v: any) => void; api?: string; helper?: boolean }) {
  const base = api || `/api/claim/${code}`;
  const [busy, setBusy] = useState<string>('');   // summons currently uploading
  const [err, setErr] = useState<{ s: string; m: string } | null>(null);
  const [reuse, setReuse] = useState<string>(''); // summons whose "use a receipt I already uploaded" menu is open
  const many = records.length > 1;
  const done = records.filter((r) => r.proof).length;
  const asked = records.filter((r) => !r.proof && r.cantFind).length;
  // Receipts already uploaded, so one receipt that covers several records only has to be uploaded once.
  const uploaded = Array.from(new Map(records.filter((r) => r.proof).map((r) => [r.proof!.path, r.proof!])).values());

  async function save(summons: string, body: object) {
    const r = await post(`${base}/documents`, { ...body, summons, zip });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Could not save.');
    onView(j.view);
  }

  async function upload(summons: string, file?: File) {
    if (!file) return;
    setErr(null); setBusy(summons);
    try {
      const r = await post(`${base}/upload-url`, { kind: 'proof_of_payment', fileName: file.name, summons, zip });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const { error } = await supabase.storage.from('claim-docs').uploadToSignedUrl(j.path, j.token, file);
      if (error) throw new Error('Upload failed. Please try again.');
      await save(summons, { kind: 'proof_of_payment', path: j.path, fileName: file.name });
    } catch (e: any) { setErr({ s: summons, m: e.message || 'Upload failed. Please try again.' }); }
    setBusy('');
  }

  async function act(summons: string, body: object) {
    setErr(null); setBusy(summons);
    try { await save(summons, body); setReuse(''); } catch (e: any) { setErr({ s: summons, m: e.message }); }
    setBusy('');
  }

  return (
    <div>
      {many && (
        <div className="mb-4 border border-[#e6e0d5] bg-[#fbf9f5] p-4">
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-[15px] font-semibold text-[#13302a]">{done} of {records.length} receipts uploaded</div>
            <div className="text-[12px] text-[#6b756f]">{done === records.length ? 'All done' : `${records.length - done - asked} still needed${asked ? ` · ${asked} we’ll request for you` : ''}`}</div>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e6e0d5]"><div className="h-full bg-[#a8703f] transition-all" style={{ width: `${(done / records.length) * 100}%` }} /></div>
          <p className="mt-3 text-[13px] text-[#4a5550]">
            {helper ? 'There are' : 'Your claim covers'} {records.length} separate payments. Upload a receipt for each one below. One receipt often covers several
            payments: upload it once, then pick <b>Use a receipt I already uploaded</b> on the others.
          </p>
        </div>
      )}

      <ol className="grid gap-3">
        {records.map((r, i) => {
          const ok = !!r.proof, wait = busy === r.summons;
          const others = uploaded.filter((u) => u.path !== r.proof?.path);
          return (
            <li key={r.summons} className={`border-2 p-4 ${ok ? 'border-green-700/40 bg-green-50/60' : r.cantFind ? 'border-[#ddd5c7] bg-[#fbf9f5]' : 'border-[#a8703f] bg-white'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 gap-3">
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[14px] font-semibold ${ok ? 'bg-green-700 text-white' : 'bg-[#13302a] text-white'}`}>{ok ? '✓' : i + 1}</span>
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold text-[#13302a]">
                      {r.paid != null ? <>Payment of {usd(r.paid)}</> : <>Payment {i + 1}</>}{r.year ? <span className="font-normal text-[#4a5550]"> · {r.year}</span> : null}
                    </div>
                    <div className="mt-0.5 text-[13px] text-[#4a5550]">Record <b className="font-mono text-[#13302a]">{r.summons}</b>{r.property ? <> · {r.property}</> : null}</div>
                    {!helper && r.credit != null && <div className="mt-0.5 text-[12px] text-[#6b756f]">You’re owed {usd(r.credit)} back on this one.</div>}
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] ${ok ? 'bg-green-700 text-white' : r.cantFind ? 'bg-[#e6e0d5] text-[#4a5550]' : 'bg-[#a8703f] text-white'}`}>
                  {ok ? 'Uploaded' : r.cantFind ? 'We’ll request it' : 'Receipt needed'}
                </span>
              </div>

              {ok && <div className="mt-3 truncate pl-11 text-[13px] font-medium text-green-900">✓ {r.proof!.fileName}</div>}

              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 pl-11">
                <label className={`cursor-pointer rounded-full px-6 py-2.5 text-[14px] font-semibold shadow-sm ${ok ? 'border border-[#13302a] text-[#13302a]' : 'bg-gradient-to-b from-[#c9935f] to-[#a8703f] text-white'} ${wait ? 'pointer-events-none opacity-60' : ''}`}>
                  {wait ? 'Uploading…' : ok ? 'Replace file' : 'Upload receipt'}
                  <input type="file" accept=".pdf,image/*" className="sr-only" onChange={(e) => { upload(r.summons, e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                {!ok && others.length > 0 && (
                  <button type="button" onClick={() => setReuse(reuse === r.summons ? '' : r.summons)} className="text-[13px] font-medium text-[#13302a] underline">Use a receipt I already uploaded</button>
                )}
                {!ok && (
                  <label className="flex items-center gap-2 text-[13px] text-[#4a5550]">
                    <input type="checkbox" checked={r.cantFind} disabled={wait} onChange={(e) => act(r.summons, { cantFind: e.target.checked })} className="accent-[#13302a]" />
                    I can’t find this one
                  </label>
                )}
              </div>

              {reuse === r.summons && !ok && (
                <div className="mt-3 grid gap-2 pl-11">
                  {others.map((u) => (
                    <button key={u.path} type="button" disabled={wait} onClick={() => act(r.summons, { kind: 'proof_of_payment', path: u.path, fileName: u.fileName })}
                      className="truncate border border-[#cfc8bc] bg-white px-3 py-2 text-left text-[13px] hover:border-[#a8703f]">Use “{u.fileName}” for this payment too</button>
                  ))}
                </div>
              )}
              {err?.s === r.summons && <p className="mt-2 pl-11 text-[13px] text-red-700">{err.m}</p>}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-[12px] text-[#6b756f]">PDF or a phone photo. For a check, include the front and back. {helper ? 'You can come back to this link and add the rest later.' : 'You can come back with your claim code and add the rest later.'}</p>
    </div>
  );
}

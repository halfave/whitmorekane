'use client';
import { use, useEffect, useState } from 'react';
import FindReceipt from '@/components/FindReceipt';
import ProofList, { type ProofRecord } from '@/components/ProofList';

type View = { respondent: string; owner: string | null; closed: boolean; records: ProofRecord[] };

// Upload-only page for whoever pays the owner's violations. Reached from an emailed link: no account, no code, nothing to sign.
export default function RecordsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [view, setView] = useState<View | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    fetch(`/api/records/${encodeURIComponent(token)}`)
      .then(async (r) => { const j = await r.json(); r.ok ? setView(j) : setErr(j.error || 'This link is not valid.'); })
      .catch(() => setErr('We could not reach the server. Check your connection and try again.'));
  }, [token]);

  const records = view?.records || [];
  const many = records.length > 1;
  const left = records.filter((r) => !r.proof && !r.cantFind).length;
  const done = !!view && records.length > 0 && left === 0;

  return (
    <div className="font-[family-name:var(--font-display)]">
      <section className="bg-[#f4efe6]">
        <div className="mx-auto max-w-3xl px-4 py-8 text-center">
          <h1 className="text-[28px] font-medium uppercase leading-tight text-[#13302a] sm:text-[34px]">Payment records{view ? ` for ${view.respondent}` : ''}</h1>
          {view && (
            <p className="mx-auto mt-3 max-w-[560px] text-[15px] text-[#4a5550]">
              {view.owner ? `${view.owner} asked` : 'The owner asked'} you to upload proof of {many ? `these ${records.length} payments` : 'this payment'} to New York City.
              No account, nothing to sign, about 5 minutes.
            </p>
          )}
        </div>
      </section>

      <div className="mx-auto grid max-w-3xl gap-6 px-4 py-10">
        {!view && !err && <div className="border border-[#e6e0d5] bg-white p-6">Loading…</div>}
        {err && (
          <div className="border border-[#e6e0d5] bg-white p-6 sm:p-8">
            <h2 className="text-[20px] font-medium text-[#13302a]">This link isn’t working</h2>
            <p className="mt-2 text-[14px] text-[#4a5550]">{err}</p>
          </div>
        )}
        {view?.closed && (
          <div className="border-2 border-green-700/40 bg-green-50/60 p-6 sm:p-8">
            <h2 className="text-[20px] font-medium text-[#13302a]">Nothing more is needed</h2>
            <p className="mt-2 text-[14px] text-[#2b3631]">This claim has been completed. Thank you.</p>
          </div>
        )}
        {view && !view.closed && (
          <>
            {done && (
              <div className="border-2 border-green-700/40 bg-green-50/60 p-6 sm:p-8">
                <h2 className="text-[22px] font-medium text-[#13302a]">All done. Thank you.</h2>
                <p className="mt-2 text-[14px] text-[#2b3631]">We have what we need{view.owner ? ` and will let ${view.owner} know` : ''}. You can close this page.</p>
              </div>
            )}
            <div className="border border-[#e6e0d5] bg-white p-6 sm:p-8">
              <FindReceipt many={many} helper />
              <div className="mt-8 border-t border-[#e6e0d5] pt-6">
                <h2 className="text-[18px] font-semibold text-[#13302a]">{many ? 'Upload a receipt for each payment' : 'Upload the receipt'}</h2>
                <div className="mt-4">
                  <ProofList records={records} code="" zip="" api={`/api/records/${encodeURIComponent(token)}`} helper onView={(v) => setView(v)} />
                </div>
              </div>
            </div>
          </>
        )}
        <p className="text-center text-[13px] text-[#6b756f]">
          Questions? Email <a className="underline" href="mailto:claims@whitmorekane.com">claims@whitmorekane.com</a>.
        </p>
      </div>
    </div>
  );
}

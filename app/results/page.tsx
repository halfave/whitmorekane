import Link from 'next/link';

export const metadata = { title: 'Results | Whitmore Kane' };

// Update this list as claims are filed and checks arrive.
const CLAIMS: { amount: number; filed: string; paid?: string; days?: number }[] = [
  { amount: 3125.0, filed: 'November 24, 2026', paid: 'December 2, 2026', days: 8 },
  { amount: 18828.35, filed: 'November 28, 2026' },
  { amount: 17019.97, filed: 'November 28, 2026' },
  { amount: 752.03, filed: 'November 28, 2026' },
];

const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export default function Results() {
  const recovered = CLAIMS.filter((c) => c.paid);
  const pending = CLAIMS.filter((c) => !c.paid);
  const sum = (l: typeof CLAIMS) => l.reduce((s, c) => s + c.amount, 0);

  return (
    <>
      <section className="bg-[#f4efe6]">
        <div className="mx-auto max-w-[900px] px-[15px] py-[60px] text-center">
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#a8703f]">Results</div>
          <h1 className="mt-4 text-[34px] font-medium uppercase leading-[1.1] text-[#13302a] sm:text-[40px]">Claims we’ve filed</h1>
          <p className="mx-auto mt-3 max-w-[560px] text-[#4a5550]">
            Every claim we have filed with a New York City agency, and where it stands. We list pending claims too, not only the ones that have paid.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1170px] px-[15px] py-[60px]">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="border border-[#e6e0d5] p-6">
            <div className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#a8703f]">Recovered</div>
            <div className="mt-2 text-[32px] font-medium text-[#13302a]">{usd(sum(recovered))}</div>
            <p className="mt-1 text-[13px] text-[#4a5550]">{recovered.length} claim{recovered.length === 1 ? '' : 's'} paid by the agency</p>
          </div>
          <div className="border border-[#e6e0d5] p-6">
            <div className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#a8703f]">Filed and pending</div>
            <div className="mt-2 text-[32px] font-medium text-[#13302a]">{usd(sum(pending))}</div>
            <p className="mt-1 text-[13px] text-[#4a5550]">{pending.length} claim{pending.length === 1 ? '' : 's'} awaiting the agency</p>
          </div>
        </div>

        <div className="mt-10 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b-2 border-[#13302a] text-[11px] font-bold uppercase tracking-[0.15em] text-[#13302a]">
                <th className="py-3 pr-4">Amount</th>
                <th className="py-3 pr-4">Filed</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3">Check issued</th>
              </tr>
            </thead>
            <tbody>
              {CLAIMS.map((c, i) => (
                <tr key={i} className="border-b border-[#e6e0d5]">
                  <td className="py-3 pr-4 font-semibold text-[#13302a]">{usd(c.amount)}</td>
                  <td className="py-3 pr-4 text-[#4a5550]">{c.filed}</td>
                  <td className="py-3 pr-4">
                    {c.paid ? (
                      <span className="rounded-full bg-[#13302a] px-3 py-1 text-[12px] font-medium text-white">Recovered</span>
                    ) : (
                      <span className="rounded-full border border-[#a8703f] px-3 py-1 text-[12px] font-medium text-[#a8703f]">Pending</span>
                    )}
                  </td>
                  <td className="py-3 text-[#4a5550]">{c.paid ? `${c.paid} (${c.days} days after filing)` : 'Awaiting the agency'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 max-w-[700px] text-[12px] text-[#6b756f]">
          Amounts are the refunds requested. A pending claim may be paid in full, reduced or denied by the agency. Past results do not guarantee the outcome of any other claim.
        </p>
      </section>

      <section className="bg-[#f4efe6]">
        <div className="mx-auto flex max-w-[1170px] flex-col items-center gap-4 px-[15px] py-[45px] text-center sm:flex-row sm:justify-between sm:text-left">
          <h2 className="text-[22px] font-medium uppercase text-[#13302a]">Got a letter from us?</h2>
          <Link href="/got-a-letter" className="inline-flex h-[42px] items-center rounded-full bg-gradient-to-b from-[#c9935f] to-[#a8703f] px-10 text-[14px] font-medium text-white shadow-sm">Enter your claim code</Link>
        </div>
      </section>
    </>
  );
}

// The short version of "how do I find my old receipt", shown right above the upload buttons.
const WAYS: [string, string, string][] = [
  ['Search your email', 'Search for “CityPay”. The City emails a receipt when a fine is paid online.', 'Fastest'],
  ['Check a bank or card statement', 'Look for a charge named “NYC ECB”, “NYC DOF” or “CityPay”. Black out everything else on the page.', ''],
  ['Use the cancelled check', 'If it was paid by check, a photo of the front and back works.', ''],
];

export default function FindReceipt({ many = false }: { many?: boolean }) {
  return (
    <div>
      <h3 className="text-[18px] font-semibold text-[#13302a]">How to find your receipt{many ? 's' : ''}</h3>
      <p className="mt-1 text-[14px] text-[#4a5550]">Any one of these works. It only needs to show the amount and the date it was paid.</p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-3">
        {WAYS.map(([t, d, tag], i) => (
          <li key={t} className="border border-[#e6e0d5] bg-white p-4">
            <div className="flex items-center gap-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#13302a] text-[12px] font-semibold text-white">{i + 1}</span>
              {tag && <span className="rounded-full bg-[#f4efe6] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#a8703f]">{tag}</span>}
            </div>
            <div className="mt-2 text-[15px] font-semibold text-[#13302a]">{t}</div>
            <p className="mt-1 text-[13px] leading-relaxed text-[#4a5550]">{d}</p>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[13px] text-[#4a5550]">
        <b className="text-[#13302a]">Someone else pays your bills?</b> Ask your managing agent or bookkeeper to search their email and statements too.
      </p>
    </div>
  );
}

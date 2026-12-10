import Link from 'next/link';
import { CLAIMS, usd } from '@/lib/results';

// Scrolling bar of filed claims. Pauses on hover/focus; static for reduced-motion users.
export default function ResultsTicker() {
  const items = CLAIMS.map((c) => (c.paid ? `${usd(c.amount)} recovered · check issued ${c.paid}` : `${usd(c.amount)} filed ${c.filed} · pending`));
  const Row = ({ hidden }: { hidden?: boolean }) => (
    <ul aria-hidden={hidden} className="wk-ticker-row flex shrink-0 items-center">
      {[...items, ...items].map((t, i) => (
        <li key={i} className="flex items-center whitespace-nowrap px-6 text-[13px] font-medium text-white/90">
          <span className={`mr-3 inline-block h-[7px] w-[7px] rounded-full ${t.includes('recovered') ? 'bg-[#e0b083]' : 'border border-[#e0b083]'}`} />
          {t}
        </li>
      ))}
    </ul>
  );
  return (
    <Link href="/results" aria-label="Claims we have filed. See all results." className="wk-ticker block overflow-hidden border-b border-[#a8703f]/40 bg-[#13302a] py-[11px]">
      <div className="flex w-max">
        <Row />
        <Row hidden />
      </div>
    </Link>
  );
}

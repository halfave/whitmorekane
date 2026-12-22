'use client';
import { useRef, useState } from 'react';

export type Check = { src: string; amount: string; date: string };

// One check at a time: swipe, or tap the small arrows on the image.
export default function CheckCarousel({ checks }: { checks: Check[] }) {
  const [i, setI] = useState(0);
  const start = useRef<number | null>(null);
  const go = (n: number) => setI((n + checks.length) % checks.length);
  const arrow = 'group absolute top-1/2 grid h-11 w-11 -translate-y-1/2 items-center px-1';
  const dot = 'grid h-[22px] w-[22px] place-items-center rounded-full bg-[#13302a]/55 transition-colors group-hover:bg-[#13302a]';
  const svg = { viewBox: '0 0 10 10', width: 10, height: 10, fill: 'none', stroke: '#fff', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
  return (
    <div
      role="region" aria-roledescription="carousel" aria-label="Refund checks we recovered"
      className="relative touch-pan-y overflow-clip border border-[#e6e0d5]"
      onPointerDown={(e) => { start.current = e.clientX; }}
      onPointerUp={(e) => {
        if (start.current === null) return;
        const d = e.clientX - start.current;
        start.current = null;
        if (Math.abs(d) > 40) go(i + (d < 0 ? 1 : -1));
      }}
      onPointerCancel={() => { start.current = null; }}
    >
      <div className="flex transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `translateX(-${i * 100}%)` }}>
        {checks.map((c, n) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={c.src} src={c.src} alt={`A City of New York refund check for ${c.amount} dated ${c.date}, with the payee and account details blurred`} aria-hidden={n !== i} width={2000} height={911} draggable={false} className="h-auto w-full shrink-0 select-none" />
        ))}
      </div>
      <button type="button" aria-label="Previous check" onClick={() => go(i - 1)} className={`${arrow} left-0 justify-items-start`}>
        <span className={dot}><svg {...svg}><path d="M6.5 1.5 3 5l3.5 3.5" /></svg></span>
      </button>
      <button type="button" aria-label="Next check" onClick={() => go(i + 1)} className={`${arrow} right-0 justify-items-end`}>
        <span className={dot}><svg {...svg}><path d="M3.5 1.5 7 5 3.5 8.5" /></svg></span>
      </button>
    </div>
  );
}

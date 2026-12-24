import { optOut } from './optOut';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Unsubscribe | Whitmore Kane', robots: { index: false } };

// The opt-out link in the reminder email lands here. Opening it is enough: no login, nothing to type.
export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ c?: string; t?: string }> }) {
  const { c, t } = await searchParams;
  const ok = await optOut(c, t);
  return (
    <div className="mx-auto max-w-[640px] px-[15px] py-[70px] font-[family-name:var(--font-display)]">
      <h1 className="text-[30px] font-medium text-[#13302a]">{ok ? 'You’re unsubscribed' : 'This link didn’t work'}</h1>
      <p className="mt-4 text-[15px] leading-relaxed text-[#4a5550]">
        {ok
          ? 'We won’t send you reminder emails about this claim. Your claim itself is unchanged, and you can still open it any time with the code and ZIP code on your letter.'
          : 'We couldn’t read this unsubscribe link. Email claims@whitmorekane.com and we’ll take you off reminders right away.'}
      </p>
      <p className="mt-6 text-[13px] text-[#6b756f]">Whitmore Kane LLC, 30-10 41st Avenue, Suite 218, Long Island City, NY 11101</p>
    </div>
  );
}

import ClaimForm from '@/components/ClaimForm';

export const metadata = { title: 'Page not found | Whitmore Kane' };

export default function NotFound() {
  return (
    <section className="bg-[#f4efe6] font-[family-name:var(--font-display)]">
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-[30px] font-medium uppercase leading-tight text-[#13302a] sm:text-[36px]">We can’t find that page</h1>
        <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-[#4a5550]">
          If you received a letter from us, enter the claim code and ZIP code printed on it.
        </p>
        <div className="mx-auto mt-8 max-w-[720px] bg-white p-4 text-left shadow-sm"><ClaimForm inline /></div>
        <p className="mt-6 text-[14px] text-[#4a5550]">
          Or go to the <a className="underline" href="/">home page</a>. Questions? Email{' '}
          <a className="underline" href="mailto:claims@whitmorekane.com">claims@whitmorekane.com</a>.
        </p>
      </div>
    </section>
  );
}

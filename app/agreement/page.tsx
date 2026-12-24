import { currentAgreement } from '@/lib/agreement';

export const metadata = {
  title: 'Sample agreement | Whitmore Kane',
  description: 'The full recovery services authorization and fee agreement Whitmore Kane LLC asks owners to sign, shown before any claim code is entered.',
};

// The exact agreement owners sign, with placeholders where their own details go.
export default function SampleAgreement() {
  const current = currentAgreement({ respondent: '[Owner name]', amount: 0, feePct: 15 });
  const text = current.text
    .replace('Estimated amount: $0.00', 'Estimated amount: [the amount shown on the owner’s letter]');
  return (
    <>
      <section className="bg-[#f4efe6]">
        <div className="mx-auto max-w-[900px] px-[15px] py-[50px]">
          <h1 className="text-[34px] font-medium text-[#13302a] sm:text-[40px]">Sample agreement</h1>
          <p className="mt-2 text-[13px] text-[#6b756f]">Agreement version {current.version}</p>
          <p className="mt-4 max-w-[700px] text-[15px] text-[#4a5550]">
            This is the full agreement an owner signs with Whitmore Kane LLC, word for word, with placeholders where the owner’s name and amount appear.
            Nothing is signed on this page. Owners read and sign their own copy in the claims portal and receive a signed PDF by email.
          </p>
        </div>
      </section>
      <div className="mx-auto max-w-[900px] px-[15px] py-[50px]">
        <pre className="whitespace-pre-wrap border border-[#e6e0d5] bg-white p-6 font-[family-name:var(--font-display)] text-[14px] leading-relaxed text-[#2b3631]">{text}</pre>
      </div>
    </>
  );
}

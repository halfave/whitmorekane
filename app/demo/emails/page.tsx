import { brandedHtml } from '@/lib/mail';
import { ownerStatusTemplates } from '@/lib/ownerMail';

// Every email the portal sends, rendered with sample data. Nothing here is sent.
export default function DemoEmails() {
  const c = { claim_code: 'DEMO', respondent_name: 'SAMPLE OWNER LLC', check_amount: 5625, fee_pct: 15 };
  const url = 'https://whitmorekane.com/demo';
  const hi = 'Hi Jordan Sample,';
  const sign = 'Whitmore Kane\nclaims@whitmorekane.com';
  const T = ownerStatusTemplates(c);
  const owner = (k: string) => ({ subject: T[k].subject, heading: T[k].heading, cta: { label: T[k].cta, url }, text: `${hi}\n\n${T[k].body}\n\n${sign}` });
  const mails: { to: string; when: string; m: any }[] = [
    { to: 'Owner', when: 'When they confirm their email before signing', m: { subject: 'Your Whitmore Kane code: 482913', heading: 'Confirm your email', code: '482913', text: `Your verification code is 482913\n\nEnter it on the claim page to confirm your email before signing. It expires in 15 minutes.\n\nIf you didn't request this, ignore this email.\n\n${sign}` } },
    { to: 'Owner', when: 'Right after they sign the agreement (PDF attached)', m: { subject: 'Your signed agreement – claim DEMO', heading: 'Your signed agreement', cta: { label: 'Return to your claim', url }, text: `${hi}\n\nThanks for signing. Your signed recovery agreement for SAMPLE OWNER LLC is attached. Keep it for your records.\n\nNext, return to your claim page to finish the remaining steps.\n\nWe now have six months to recover your funds. You pay nothing unless money comes back. Questions? Email claims@whitmorekane.com with your claim code.\n\n${sign}` } },
    { to: 'Owner', when: 'Right after they sign the refund request (PDF attached)', m: { subject: 'Your signed refund request – claim DEMO', heading: 'Your refund request is signed', cta: { label: 'Check your claim status', url }, text: `${hi}\n\nYour signed refund request for SAMPLE OWNER LLC is attached. We'll file it with the agency and keep you posted.\n\n${sign}` } },
    { to: 'Owner', when: 'When you mark the claim filed', m: owner('filed') },
    { to: 'Owner', when: 'When you mark the check as arrived', m: owner('paid') },
    { to: 'Owner', when: 'When you mark the check as mailed', m: owner('closed') },
    { to: 'You', when: 'Each time an owner does something in the portal', m: { subject: '[Portal] Agreement signed · SAMPLE OWNER LLC · $5,625.00 · DEMO', heading: 'Agreement signed', cta: { label: 'Open this claim', url: 'https://whitmorekane.com/admin' }, text: `SAMPLE OWNER LLC\nClaim DEMO · $5,625.00 · 3 records\n\nSigned by Jordan Sample, Managing Member\njordan@example.com\n\nDec 10, 2026, 9:14 AM Eastern` } },
  ];
  return (
    <section className="bg-[#f4efe6]">
      <div className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-[28px] font-medium uppercase text-[#13302a]">The emails</h1>
        <p className="mt-2 text-[14px] text-[#4a5550]">Samples only. Nothing on this page is sent. <a className="underline" href="/demo">Back to the demo</a></p>
        <div className="mt-8 grid gap-10">
          {mails.map(({ to, when, m }) => (
            <div key={m.subject}>
              <div className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#a8703f]">To: {to} · {when}</div>
              <div className="mt-1 text-[15px] font-semibold text-[#13302a]">{m.subject}</div>
              <iframe title={m.subject} srcDoc={brandedHtml(m)} className="mt-3 h-[560px] w-full border border-[#e6e0d5] bg-white" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

import { builtIn } from '@/lib/mail';
import { TEMPLATES, type TemplateId } from '@/lib/emailTemplates';

// Every email the portal sends, filled in with sample data from the copy in this repo. Nothing here is sent.
const SAMPLE = {
  OWNER_NAME: 'Jordan Sample', RESPONDENT: 'SAMPLE OWNER LLC', CLAIM_CODE: 'DEMO', CODE: '482913', AMOUNT: '$843.75', FOR_AMOUNT: ' for $5,625.00', FEE_PCT: '15',
  RECEIPTS: '3 payment receipts', FINES: '3 fines were overpaid', NOTE: '', EVENT: 'Agreement signed', RECORDS: '3 records',
  DETAILS: 'Signed by Jordan Sample, Managing Member', WHEN: 'Dec 10, 2026, 9:14 AM Eastern',
};

export default function DemoEmails() {
  return (
    <section className="bg-[#f4efe6]">
      <div className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-[28px] font-medium uppercase text-[#13302a]">The emails</h1>
        <p className="mt-2 text-[14px] text-[#4a5550]">Samples only. Nothing on this page is sent. <a className="underline" href="/demo">Back to the demo</a></p>
        <div className="mt-8 grid gap-10">
          {(Object.keys(TEMPLATES) as TemplateId[]).map((id) => {
            const m = builtIn(id, SAMPLE, 'https://whitmorekane.com/demo');
            return (
              <div key={id}>
                <div className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#a8703f]">To: {TEMPLATES[id].to} · {TEMPLATES[id].when}</div>
                <div className="mt-1 text-[15px] font-semibold text-[#13302a]">{m.subject}</div>
                <iframe title={m.subject} srcDoc={m.html} className="mt-3 h-[560px] w-full border border-[#e6e0d5] bg-white" />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

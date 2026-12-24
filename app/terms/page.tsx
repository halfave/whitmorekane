import Link from 'next/link';
import LegalPage, { CONTACT } from '@/components/LegalPage';

export const metadata = { title: 'Terms & Conditions | Whitmore Kane' };

export default function Terms() {
  return (
    <LegalPage
      title="Terms and Conditions"
      intro="These terms govern your use of whitmorekane.com and our claims portal."
      sections={[
        ['Agreement to terms', <>
          <p>By using this website or the claims portal, you agree to these terms. If you don’t agree, please don’t use the site.</p>
          <p>You must be at least 18 years old to use the portal. If you use it for a company or another person, you confirm that you are authorized to act for them, and these terms apply to them as well as to you.</p>
        </>],
        ['Services', <>
          <p>Whitmore Kane LLC helps people and businesses recover money held by New York City agencies. Our work on any specific claim, including our fee, is governed by the authorization and fee agreement you sign in the portal. If that agreement conflicts with these terms, the agreement controls. You can read the full text in our <Link href="/agreement">sample agreement</Link>.</p>
          <p>You may recover these funds yourself. You do not need Whitmore Kane or any other firm to claim money owed to you. Until you sign an agreement with us, you owe us nothing and we have no obligation to work on your claim.</p>
        </>],
        ['Estimates and public records', <p>Amounts and claim details shown in our letters, on this website and in the portal are estimates based on public agency records. Those records can be incomplete, out of date or wrong, and they can change. The agency decides the actual amount. An estimate is not a promise that any amount is owed to you or will be paid.</p>],
        ['Outcomes', <p>Refund decisions are made by the agency holding the money, not by us. We can’t guarantee that a refund will be issued, how much it will be, or how long it will take. An agency may deny or reduce a refund, ask for more documents, pay a different person, or apply all or part of it to other balances.</p>],
        ['User responsibilities', <>
          <ul>
            <li>Give us accurate, complete information and documents</li>
            <li>Only sign for a company if you are authorized to act for it</li>
            <li>Keep your claim code private</li>
            <li>Don’t misuse the site, interfere with it or try to access information that isn’t yours</li>
          </ul>
          <p>We rely on what you give us. We are not responsible for a delay, denial or loss caused by information or documents that are inaccurate, incomplete or late, or by a signature from someone who was not authorized to sign.</p>
        </>],
        ['Your claim code and portal access', <p>The portal opens a claim to anyone who enters its claim code and the ZIP code on the letter. Keep both private and tell us right away if you think someone else has used them. You are responsible for activity on your claim that uses your claim code, unless it results from our own error. We may suspend or end access to the portal if we believe it is being misused.</p>],
        ['Electronic signatures and communications', <p>When you sign in the portal, you agree to sign electronically and to receive your agreement, notices and other records from us electronically, by email or in the portal. Your electronic signature has the same effect as a signature on paper. You can ask us for a paper copy at any time.</p>],
        ['Emails', <p>We send emails about your claim, such as your signed agreement and status updates. If you enter your contact details to sign and do not finish, we may send one reminder email, which you can opt out of with the link in it. See our <Link href="/privacy">Privacy Policy</Link>.</p>],
        ['Text messages', <p>We don’t currently send text messages. See our <Link href="/privacy">Privacy Policy</Link> for how we would ask for consent if that changes.</p>],
        ['Payments', <p>Our fee, and when it is due, are set by the agreement you sign. Bank transfers are handled by a third-party payment processor under its own terms; we do not store your bank account details. We never endorse, deposit or cash a refund check made out to you.</p>],
        ['Third-party services', <p>The site relies on services run by others, such as agency websites, public data feeds, email and payment providers. We are not responsible for their content, availability or errors, or for how an agency handles a refund request.</p>],
        ['Intellectual property', <p>The content, design and logo on this site belong to Whitmore Kane LLC. You may not copy or reuse them without our permission. Photographs are used under license.</p>],
        ['Disclaimer', <>
          <p>This website and the portal are provided “as is” and “as available,” without warranties of any kind, express or implied, including warranties of accuracy, merchantability, fitness for a particular purpose and non-infringement. We do not promise that the site will be uninterrupted, secure or free of errors.</p>
          <p>Information on this site is general and is not legal, tax or financial advice. We are not a law firm, and using this site does not create an attorney-client relationship. Talk to a lawyer or accountant about your own situation.</p>
          <p>We are an independent company and are not affiliated with, endorsed by or acting for the City of New York or any government agency.</p>
        </>],
        ['Limitation of liability', <>
          <p>To the fullest extent the law allows, Whitmore Kane LLC and its owners, employees and agents are not liable for indirect, incidental, special, consequential or punitive damages, or for lost profits, lost data or lost opportunity, arising from your use of this website or the portal.</p>
          <p>To the fullest extent the law allows, our total liability for any claim arising from your use of this website or the portal is limited to the greater of the fees you paid us in the 12 months before the claim arose or $100.</p>
          <p>Nothing in these terms limits liability that cannot be limited by law, or any obligation in an agreement you sign with us.</p>
        </>],
        ['Indemnification', <p>To the extent the law allows, you agree to cover losses, costs and reasonable legal fees that Whitmore Kane LLC incurs because you gave us false or misleading information or documents, signed without authority, misused the site, or broke these terms.</p>],
        ['Governing law and disputes', <>
          <p>These terms are governed by the laws of the State of New York, without regard to its conflict-of-laws rules. Any dispute about these terms or this website will be resolved in the state or federal courts in New York County, New York, and you agree to the jurisdiction of those courts.</p>
          <p>To the extent the law allows, any claim about this website must be brought within one year after it arises.</p>
        </>],
        ['General', <p>If a court finds part of these terms unenforceable, the rest stays in effect. If we don’t enforce a term, we have not waived it. These terms, our Privacy Policy and any agreement you sign with us are the whole understanding between us about this website. You may not transfer your rights under these terms without our consent.</p>],
        ['Privacy', <p>Our <Link href="/privacy">Privacy Policy</Link> explains how we handle your information.</p>],
        ['Changes', <p>We may update these terms. The date at the top shows when they last changed, and the updated terms apply from that date. Changes to these terms do not change an agreement you have already signed.</p>],
        ['Contact', CONTACT],
      ]}
    />
  );
}

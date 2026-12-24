export const FIRM = 'Whitmore Kane';
export const FIRM_LEGAL = 'Whitmore Kane LLC';
export const AGREEMENT_VERSION = '2026-12-10c';

export type AgreementParams = { respondent: string; amount: number; feePct: number; code?: string };

export function agreementText(p: AgreementParams) {
  const amt = p.amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  return `RECOVERY SERVICES AUTHORIZATION AND FEE AGREEMENT

Owner: ${p.respondent}
Firm: ${FIRM_LEGAL}${p.code ? `\nClaim: ${p.code}` : ''}
Estimated amount: ${amt}

1. You may recover these funds yourself. You do not need ${FIRM} or any other firm to claim money owed to you. Before signing this agreement, you can contact the holding agency directly and pay no fee. Once you sign, section 8 applies.

2. Scope and authorization. This agreement covers only refunds of duplicate payments, overpayments and payments on dismissed violations on the record or records identified for this claim, and any other records the Owner adds to the refund request it signs. The Owner authorizes the Firm to identify the funds, prepare the refund request for the Owner's signature, submit it with supporting documents to the holding agency, and communicate with that agency on the Owner's behalf about this refund only.

3. Disclosure after signing. On signing, the Firm will disclose the holding agency, each record number and amount, and the property involved. These will also be listed on the refund request the Owner signs.

4. Payer. Agencies refund the person or entity that made the original payment. The Owner confirms that it made the payment, or that it will have the payer sign the refund request. If the payer is someone else, this agreement still applies to the refund.

5. Agent to receive the refund. The Owner appoints the Firm as its agent to receive the refund check for this claim and directs the agency to mail it to the Firm's mailing address. The check remains the Owner's property. The Firm will never endorse, deposit or cash it. The Firm will verify the check and show the Owner an image of it in the claim portal. The Owner authorizes the Firm to hold the check until the fee in section 6 is paid. The Firm will mail the check, uncashed, to the Owner by certified mail on the business day the Owner's fee payment clears, or the next business day if it clears after 3:00 p.m. Eastern time. If the agency mails the check or any notice to the Owner or the payer instead, the Owner will send the Firm a copy within 10 days, and the fee is still owed.

6. Fee. The fee is ${p.feePct}% of the Recovered Amount. "Recovered Amount" means the full refund or credit the agency approves, including any part the agency applies to other balances, summonses or debts owed by the Owner or the payer instead of paying it out. The fee is owed whether the Recovered Amount is paid by check, applied as an offset, or both. It is based on the actual Recovered Amount, not the estimate above. No fee is owed if nothing is recovered, and there are no upfront fees.

7. When the fee is due. The fee is due when the agency's refund check reaches the Firm, or when the agency approves a credit or offset, whichever comes first. The Firm will send the Owner an invoice through the claim portal, payable, at the Owner's choice, by check made out to Whitmore Kane LLC and mailed to the Firm's address or by bank transfer through the claim portal. The fee is paid before the check is mailed. Unpaid amounts after 30 days accrue interest at 1% per month, and the Owner will pay reasonable costs of collection.

8. Term and no cancellation. This agreement takes effect when the Owner signs it and the Owner cannot cancel it. The Firm has an exclusive period of six (6) months from the signing date to recover the funds. During that period the Owner will not seek the refund itself or through anyone else, and the fee in section 6 applies to any refund, credit or offset the agency approves on the records in this claim, even if the Owner or anyone acting for the Owner deals with the agency directly. If the Firm has not recovered the funds within the six months, this agreement ends and no fee is owed.

9. Accuracy. The Owner confirms that the information and documents it provides are true and that the signer is authorized to act for the Owner.

10. Not a law firm. ${FIRM} is not a law firm, does not give legal advice and is not affiliated with the City of New York or any of its agencies.

11. Governing law. This agreement is governed by New York law. Any dispute will be resolved in the state or federal courts in New York County, New York.

12. Electronic signature. The Owner agrees to sign electronically. The signature drawn below is the Owner's legal signature on this agreement and, once the Owner reviews and approves it, on the agency refund request.`;
}

// Version 2026-12-23a: the same agreement with two sentences of section 7 changed, so the fee is due wherever
// the agency's check lands. Built from the earlier text so that nothing else can differ. Earlier versions are
// never edited: each signer's own text and hash are stored on their authorization.
export const AGREEMENT_VERSION_V2 = '2026-12-23a';
const V2_CHANGES: [string, string][] = [
  ["The fee is due when the agency's refund check reaches the Firm, or when the agency approves a credit or offset, whichever comes first.",
   "The fee is due when the agency's refund check reaches the Firm, the Owner or the payer, or when the agency approves a credit or offset, whichever comes first."],
  ['The fee is paid before the check is mailed.',
   'If the Firm holds the check, the fee is paid before the check is mailed to the Owner.'],
];
export function agreementTextV2(p: AgreementParams) {
  let t = agreementText(p);
  for (const [from, to] of V2_CHANGES) {
    if (t.split(from).length !== 2) throw new Error('Agreement text changed: cannot build version ' + AGREEMENT_VERSION_V2);
    t = t.replace(from, () => to);
  }
  return t;
}

// Version 2026-12-23b: version 2026-12-23a word for word, with four sections added at the end. Nothing else changes.
export const AGREEMENT_VERSION_V3 = '2026-12-23b';
const V3_ADDED = [
  "13. No guarantee. The holding agency decides whether to issue a refund, in what amount and when. The Firm does not guarantee that any refund will be issued, its amount, or how long it will take.",
  "14. Limit of liability. To the fullest extent the law allows, the Firm is not liable for indirect, incidental or consequential damages, and the Firm's total liability under this agreement will not exceed the greater of the fee the Owner paid the Firm on this claim or $100. This limit does not apply to the Firm's obligations for the Owner's refund check under section 5, or to liability that cannot be limited by law.",
  "15. Indemnity. The Owner will reimburse the Firm for losses, costs and reasonable legal fees the Firm incurs because information or documents the Owner provided were false or misleading, or because the signer was not authorized to act for the Owner.",
  "16. Severability. If any part of this agreement is found unenforceable, the rest remains in effect.",
];
export const agreementTextV3 = (p: AgreementParams) => [agreementTextV2(p), ...V3_ADDED].join('\n\n');

// The newer versions are offered to new signers only once AGREEMENT_V2 is switched on (server environment).
export const agreementV2On = () => ['on', '1', 'true', 'yes'].includes(String(process.env.AGREEMENT_V2 || '').trim().toLowerCase());

// The agreement a new signer is shown and signs right now.
export function currentAgreement(p: AgreementParams) {
  return agreementV2On()
    ? { version: AGREEMENT_VERSION_V3, text: agreementTextV3(p) }
    : { version: AGREEMENT_VERSION, text: agreementText(p) };
}

// True for agreements that make the fee due when the check reaches the Owner or the payer, not only the Firm.
// Version names start with their date, so they sort in order.
export const feeDueWhenOwnerHoldsCheck = (version?: string | null) => !!version && version >= AGREEMENT_VERSION_V2;

export async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

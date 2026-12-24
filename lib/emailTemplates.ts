// Every email the site sends. The live versions are the "wk-" templates in Resend, edited there; the copy here is
// the backup used only if Resend rejects a template send, and the source for the /demo/emails preview.
// {{{NAME}}} marks a value filled in at send time. Keep the names the same in both places.
export type Template = { name: string; when: string; to: 'Owner' | 'Helper'; subject: string; heading: string; body: string; cta?: string; code?: string };

const SIGN = '\n\nWhitmore Kane\nclaims@whitmorekane.com';

export const TEMPLATES = {
  'wk-email-code': {
    name: 'Whitmore Kane: email code', to: 'Owner', when: 'When they confirm their email before signing',
    subject: 'Your Whitmore Kane code: {{{CODE}}}', heading: 'Confirm your email', code: '{{{CODE}}}',
    body: `Your verification code is {{{CODE}}}\n\nEnter it on the claim page to confirm your email before signing. It expires in 15 minutes.\n\nIf you didn't request this, ignore this email.${SIGN}`,
  },
  'wk-signed-agreement': {
    name: 'Whitmore Kane: signed agreement', to: 'Owner', when: 'One hour after they sign the agreement (PDF attached)',
    subject: 'Your signed agreement – claim {{{CLAIM_CODE}}}', heading: 'Your signed agreement', cta: 'Confirm this is your email',
    body: `Hi {{{OWNER_NAME}}},\n\nYour signed recovery agreement for {{{RESPONDENT}}} is attached. Keep it for your records.\n\nOne quick thing: please confirm this is your email address with the button below, so we know our updates reach you.\n\nWe have six months to recover your funds, and you pay nothing unless money comes back. Questions? Email claims@whitmorekane.com with your claim code.${SIGN}`,
  },
  'wk-receipts-request': {
    name: 'Whitmore Kane: receipts request', to: 'Helper', when: 'When the owner sends the receipts step to someone else',
    subject: 'Please find {{{RECEIPTS}}} for {{{RESPONDENT}}}', heading: 'Can you find these receipts?', cta: 'Open the claim',
    body: `Hi,\n\n{{{OWNER_NAME}}} at {{{RESPONDENT}}} asked us to send you this.{{{NOTE}}}\n\n{{{RESPONDENT}}} is owed money back from a New York City agency on {{{PAYMENTS}}}. The agency will only issue the refund with proof of each original payment.\n\nThe payments were made online through NYC CityPay, so the fastest place to look is email: search for “CityPay” or the violation numbers shown on the page. Each receipt is an email from noreply@finance.nyc.gov.\n\nThe button below opens the claim at the step where the receipts are uploaded. No account or password needed. The link works for 30 days.${SIGN}`,
  },
  'wk-filed': {
    name: 'Whitmore Kane: refund request filed', to: 'Owner', when: 'When you mark the claim as filed',
    subject: 'We filed your refund request – claim {{{CLAIM_CODE}}}', heading: 'Your refund request is filed', cta: 'Check your claim status',
    body: `Hi {{{OWNER_NAME}}},\n\nWe filed your refund request for {{{RESPONDENT}}} with the agency today.\n\nChecks are typically issued 3 to 4 weeks after a claim is accepted. We handle any questions the agency has and will email you as soon as the check arrives. There is nothing you need to do right now.\n\nTo check your status, use your claim code ({{{CLAIM_CODE}}}) and the ZIP code printed on your letter.${SIGN}`,
  },
  'wk-check-arrived': {
    name: 'Whitmore Kane: check arrived', to: 'Owner', when: 'When you confirm the amount of a check we hold and the fee is invoiced',
    subject: 'Your check has arrived – claim {{{CLAIM_CODE}}}', heading: 'Your check has arrived', cta: 'See your check',
    body: `Hi {{{OWNER_NAME}}},\n\nGood news. We received and verified the agency's check{{{FOR_AMOUNT}}} on your claim for {{{RESPONDENT}}}.\n\nOpen your claim to see the check, confirm where to mail it and pay our {{{FEE_PCT}}}% fee by check or ACH. We mail your check uncashed by certified mail the business day your payment clears.\n\nYou will need your claim code ({{{CLAIM_CODE}}}) and the ZIP code printed on your letter.${SIGN}`,
  },
  'wk-refund-confirmed': {
    name: 'Whitmore Kane: refund confirmed (owner has the check)', to: 'Owner', when: 'When you confirm the amount of a check the owner holds and the fee is invoiced',
    subject: 'Your refund is confirmed – claim {{{CLAIM_CODE}}}', heading: 'Your refund is confirmed', cta: 'Open your claim',
    body: `Hi {{{OWNER_NAME}}},\n\nThank you for telling us the agency's check reached you. We confirmed the check{{{FOR_AMOUNT}}} on your claim for {{{RESPONDENT}}}. It is yours to deposit.\n\nOpen your claim to see your invoice and pay our {{{FEE_PCT}}}% fee by check or ACH.\n\nYou will need your claim code ({{{CLAIM_CODE}}}) and the ZIP code printed on your letter.${SIGN}`,
  },
} satisfies Record<string, Template>;

// The "you started signing" reminder (wk-draft-reminder) lives only in Resend: there is no copy of it here,
// and if Resend cannot send it nothing goes out.

export type TemplateId = keyof typeof TEMPLATES;
export type Vars = Record<string, string>;

// Values land in HTML, a subject line and plain text alike, so angle brackets are dropped rather than encoded.
export const cleanVars = (v: Vars): Vars => Object.fromEntries(Object.entries(v).map(([k, s]) => [k, String(s ?? '').replace(/[<>]/g, '').slice(0, 2000)]));
export const fill = (s: string, v: Vars) => s.replace(/\{\{\{(\w+)\}\}\}/g, (_, k) => v[k] ?? '');

// Name for "Hi …,". Names typed in all capitals are softened; no name reads "Hi there,".
export const greetName = (n?: string | null) => {
  const t = (n || '').trim();
  if (!t) return 'there';
  return t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s'-])[a-z]/g, (m) => m.toUpperCase()) : t;
};

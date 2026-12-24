import 'server-only';
import { TEMPLATES, cleanVars, fill, type Template, type TemplateId, type Vars } from '@/lib/emailTemplates';

type Att = { filename: string; content: Uint8Array | Buffer };
type Mail = {
  subject: string;
  text: string;            // plain-text version; also the body of the branded HTML
  heading?: string;        // headline shown at the top of the HTML email
  code?: string;           // one-time code, shown large
  cta?: { label: string; url: string };
};

const SITE = 'https://whitmorekane.com';
const RESEND = process.env.RESEND_API_URL || 'https://api.resend.com';
const ADDRESS = '30-10 41st Avenue, Suite 218, Long Island City, NY 11101';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Branded HTML wrapper: dark green header with the logo, copper rule, white body, quiet footer.
// Table layout and inline styles only, so it renders the same in Gmail, Outlook and Apple Mail.
export function brandedHtml(p: Pick<Mail, 'text' | 'heading' | 'code' | 'cta' | 'subject'>) {
  // Drop the plain-text sign-off; the HTML footer carries it.
  const body = p.text.replace(/\n*Whitmore Kane\nclaims@whitmorekane\.com\s*$/, '').trim();
  const paras = body.split(/\n{2,}/).filter((t) => !(p.code && t.includes(p.code)))
    .map((t) => `<p style="margin:0 0 16px;font:15px/1.6 Helvetica,Arial,sans-serif;color:#333333;">${esc(t).replace(/\n/g, '<br>')}</p>`).join('');
  const code = p.code
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 22px;"><tr><td style="border:1px solid #e6e0d5;background:#f4efe6;padding:14px 26px;font:700 30px/1 'Courier New',Courier,monospace;letter-spacing:6px;color:#13302a;">${esc(p.code)}</td></tr></table>`
    : '';
  const cta = p.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 6px;"><tr><td style="background:#a8703f;border-radius:999px;"><a href="${esc(p.cta.url)}" style="display:inline-block;padding:12px 34px;font:500 14px/1 Helvetica,Arial,sans-serif;color:#ffffff;text-decoration:none;">${esc(p.cta.label)}</a></td></tr></table>`
    : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(p.subject)}</title></head>
<body style="margin:0;padding:0;background:#f4efe6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4efe6;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e6e0d5;">
<tr><td style="background:#13302a;padding:14px 28px 10px;"><a href="${SITE}"><img src="${SITE}/email-logo.png" width="208" height="74" alt="Whitmore Kane" style="display:block;border:0;"></a></td></tr>
<tr><td style="height:3px;background:#a8703f;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:34px 36px 30px;">
${p.heading ? `<h1 style="margin:0 0 18px;font:500 22px/1.25 Helvetica,Arial,sans-serif;text-transform:uppercase;letter-spacing:.02em;color:#13302a;">${esc(p.heading)}</h1>` : ''}
${code}${paras}${cta}
</td></tr>
<tr><td style="padding:20px 36px 26px;border-top:1px solid #e6e0d5;font:12px/1.6 Helvetica,Arial,sans-serif;color:#6b756f;">
<strong style="color:#13302a;">Whitmore Kane LLC</strong><br>${ADDRESS.replace(', Long Island', '<br>Long Island')}<br>
<a href="mailto:claims@whitmorekane.com" style="color:#a8703f;">claims@whitmorekane.com</a> &nbsp;|&nbsp; <a href="${SITE}" style="color:#a8703f;">whitmorekane.com</a>
<p style="margin:12px 0 0;font-size:11px;color:#8a938d;">Whitmore Kane LLC is not a law firm and is not affiliated with the City of New York or any government agency. We will never ask for your Social Security number, and you pay nothing unless your funds are recovered.</p>
</td></tr></table></td></tr></table></body></html>`;
}

// The email as built from the copy in this repo.
export function builtIn(id: TemplateId, vars: Vars, url?: string) {
  const t: Template = TEMPLATES[id];
  const v = cleanVars(vars);
  const m = { subject: fill(t.subject, v), heading: fill(t.heading, v), text: fill(t.body, v), ...(t.code ? { code: fill(t.code, v) } : {}), ...(t.cta && url ? { cta: { label: t.cta, url } } : {}) };
  return { subject: m.subject, text: m.text, html: brandedHtml(m) };
}

// Sends one of the "wk-" templates in Resend. If Resend rejects it (unpublished, renamed or a missing value), the
// built-in copy goes out instead. Returns true on success; never throws (email is a copy, not the record).
export async function sendMail(p: { to: string; template: TemplateId; vars: Vars; url?: string; attachments?: Att[]; scheduledAt?: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const base = {
    from: process.env.MAIL_FROM || 'Whitmore Kane <claims@whitmorekane.com>',
    to: [p.to],
    reply_to: 'claims@whitmorekane.com',
    ...(p.scheduledAt ? { scheduled_at: p.scheduledAt } : {}),
    attachments: (p.attachments || []).map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString('base64') })),
  };
  const post = (body: object) => fetch(`${RESEND}/emails`, {
    method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ ...base, ...body }),
  });
  try {
    const r = await post({ template: { id: p.template, variables: { ...cleanVars(p.vars), ...(p.url ? { BUTTON_URL: p.url } : {}) } } });
    if (r.ok) return true;
    console.error('Resend template send failed, using built-in copy', p.template, r.status, (await r.text()).slice(0, 300));
    return (await post(builtIn(p.template, p.vars, p.url))).ok;
  } catch {
    return false;
  }
}

// Sends a template that exists only in Resend. No built-in copy: if Resend refuses, nothing is sent.
// The idempotency key makes Resend drop a repeat of the same send. status 0 means the request never got an answer.
export async function sendResendTemplate(p: { to: string; template: string; vars: Vars; idempotencyKey: string; headers?: Record<string, string> }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, status: -1 };
  try {
    const r = await fetch(`${RESEND}/emails`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'idempotency-key': p.idempotencyKey },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || 'Whitmore Kane <claims@whitmorekane.com>', to: [p.to], reply_to: 'claims@whitmorekane.com',
        ...(p.headers ? { headers: p.headers } : {}),
        template: { id: p.template, variables: cleanVars(p.vars) },
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) console.error('Resend template send failed', p.template, r.status, (await r.text()).slice(0, 300));
    return { ok: r.ok, status: r.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

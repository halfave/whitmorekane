import 'server-only';
import { readFile } from 'fs/promises';
import path from 'path';
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';

// Signed copy of the recovery agreement: letterhead, numbered sections, signature block and a certificate page.
// The agreement text itself is rendered verbatim (it is what was hashed); only the layout is added here.
export async function agreementPdf(p: {
  text: string; signerName: string; signerTitle?: string | null; signerEmail: string; signaturePng: string;
  signedAt: Date; ip?: string | null; userAgent?: string | null; sha256: string; version: string; claimCode: string;
  esignVersion: string; emailVerifiedAt?: Date | null;
}) {
  const pdf = await PDFDocument.create();
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const serifItal = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const W = 612, H = 792, M = 72, TOP = H - 64, BOTTOM = 72, CW = W - 2 * M;
  const ink = rgb(0.1, 0.12, 0.12);
  const green = rgb(0.075, 0.188, 0.165); // #13302a
  const copper = rgb(0.659, 0.439, 0.247); // #a8703f
  const grey = rgb(0.42, 0.46, 0.44);
  const rule = rgb(0.82, 0.8, 0.76);

  const safe = (s: string) =>
    s.replace(/[^\x20-\x7E\n]/g, (c) => ({ '’': "'", '‘': "'", '“': '"', '”': '"', '–': '-', '—': '-', '·': '-' } as any)[c] ?? '');
  const et = (d: Date) => d.toLocaleString('en-US', { timeZone: 'America/New_York' }) + ' ET';

  const logo = await pdf.embedPng(await readFile(path.join(process.cwd(), 'lib/forms/logo-light.png')));

  const pages: PDFPage[] = [];
  let page!: PDFPage;
  let y = 0;

  const letterhead = (first: boolean) => {
    if (first) {
      // The Whitmore Kane logo (script W and wordmark), same artwork as the letters.
      const lh = 44, lw = lh * (logo.width / logo.height);
      page.drawImage(logo, { x: M - 6, y: TOP - 22, width: lw, height: lh });
      const r1 = 'claims@whitmorekane.com', r2 = 'whitmorekane.com';
      page.drawText(r1, { x: W - M - sans.widthOfTextAtSize(r1, 8), y: TOP + 2, size: 8, font: sans, color: grey });
      page.drawText(r2, { x: W - M - sans.widthOfTextAtSize(r2, 8), y: TOP - 9, size: 8, font: sans, color: grey });
      page.drawLine({ start: { x: M, y: TOP - 26 }, end: { x: W - M, y: TOP - 26 }, thickness: 1.2, color: green });
      page.drawLine({ start: { x: M, y: TOP - 29 }, end: { x: W - M, y: TOP - 29 }, thickness: 0.4, color: copper });
      y = TOP - 62;
    } else {
      page.drawText('WHITMORE KANE', { x: M, y: TOP, size: 10, font: serifBold, color: green });
      const t = `Recovery Services Agreement - Claim ${p.claimCode}`;
      page.drawText(t, { x: W - M - serif.widthOfTextAtSize(t, 9), y: TOP, size: 9, font: serif, color: grey });
      page.drawLine({ start: { x: M, y: TOP - 8 }, end: { x: W - M, y: TOP - 8 }, thickness: 0.5, color: rule });
      y = TOP - 32;
    }
  };
  const newPage = () => {
    page = pdf.addPage([W, H]);
    pages.push(page);
    letterhead(pages.length === 1);
  };
  const ensure = (h: number) => { if (y - h < BOTTOM) newPage(); };

  // Split into lines that fit `width`, keeping track of the font of each run (for "N. Heading." in bold).
  const wrapRuns = (runs: { t: string; f: PDFFont }[], sz: number, width: number) => {
    const lines: { t: string; f: PDFFont }[][] = [];
    let cur: { t: string; f: PDFFont }[] = [];
    let curW = 0;
    for (const r of runs) {
      for (const word of r.t.split(/\s+/).filter(Boolean)) {
        const piece = (curW ? ' ' : '') + word;
        const w = r.f.widthOfTextAtSize(piece, sz);
        if (curW + w > width && curW) { lines.push(cur); cur = [{ t: word, f: r.f }]; curW = r.f.widthOfTextAtSize(word, sz); }
        else {
          const last = cur[cur.length - 1];
          if (last && last.f === r.f) last.t += piece; else cur.push({ t: piece, f: r.f });
          curW += w;
        }
      }
    }
    if (cur.length) lines.push(cur);
    return lines;
  };
  const drawRuns = (runs: { t: string; f: PDFFont }[], x: number, yy: number, sz: number, color = ink) => {
    let xx = x;
    let prev: PDFFont | null = null;
    for (const r of runs) {
      let t = r.t;
      // Clear gap between a bold section heading and the body that follows it.
      if (prev && prev !== r.f) { t = t.trimStart(); xx = Math.round((xx + 5) * 100) / 100; }
      page.drawText(t, { x: xx, y: yy, size: sz, font: r.f, color });
      xx += r.f.widthOfTextAtSize(t, sz);
      prev = r.f;
    }
  };
  const paragraph = (runs: { t: string; f: PDFFont }[], sz = 10.5, lh = 15, indent = 0, color = ink) => {
    for (const ln of wrapRuns(runs, sz, CW - indent)) { ensure(lh); drawRuns(ln, M + indent, y, sz, color); y -= lh; }
  };

  newPage();

  // Parse the agreement text: title, header fields, numbered sections.
  const paras = safe(p.text).split('\n').map((s) => s.trim()).filter(Boolean);
  const title = paras.shift() || 'AGREEMENT';
  const fields: [string, string][] = [];
  while (paras.length && /^[A-Za-z ]+: /.test(paras[0]) && !/^\d+\./.test(paras[0])) {
    const s = paras.shift()!; const i = s.indexOf(': ');
    fields.push([s.slice(0, i), s.slice(i + 2)]);
  }

  // Title
  const tSize = 13.5;
  const tw = serifBold.widthOfTextAtSize(title, tSize);
  page.drawText(title, { x: (W - tw) / 2, y, size: tSize, font: serifBold, color: green });
  y -= 30;

  // Parties box
  const rowH = 17, boxH = fields.length * rowH + 14;
  page.drawRectangle({ x: M, y: y - boxH + 10, width: CW, height: boxH, borderColor: rule, borderWidth: 0.8, color: rgb(0.98, 0.97, 0.95) });
  let fy = y - 6;
  for (const [k, v] of fields) {
    page.drawText(k.toUpperCase(), { x: M + 14, y: fy, size: 7.5, font: sansBold, color: grey });
    const vf = k === 'Owner' ? serifBold : serif;
    let vs = 10.5; // long owner names shrink to stay inside the box
    while (vs > 6.5 && vf.widthOfTextAtSize(v, vs) > CW - 144) vs -= 0.25;
    page.drawText(v, { x: M + 130, y: fy, size: vs, font: vf, color: ink });
    fy -= rowH;
  }
  y -= boxH + 16;

  // Sections: "N. Heading. Body..." -> bold "N.  Heading." then body.
  for (const para of paras) {
    const m = para.match(/^(\d+)\.\s+([^.]+\.)\s*(.*)$/);
    if (m) {
      ensure(40);
      y -= 4;
      paragraph([{ t: `${m[1]}.  ${m[2]}`, f: serifBold }, { t: ` ${m[3]}`, f: serif }]);
      y -= 6;
    } else {
      paragraph([{ t: para, f: serif }]);
      y -= 6;
    }
  }

  // Signature block
  ensure(170);
  y -= 18;
  page.drawText('IN WITNESS WHEREOF, the Owner has signed this Agreement on the date below.', { x: M, y, size: 10.5, font: serifItal, color: ink });
  y -= 34;

  const colW = (CW - 36) / 2, xL = M, xR = M + colW + 36;
  page.drawText('OWNER', { x: xL, y, size: 7.5, font: sansBold, color: grey });
  page.drawText('FIRM', { x: xR, y, size: 7.5, font: sansBold, color: grey });
  y -= 8;
  const img = await pdf.embedPng(Buffer.from(p.signaturePng.split(',')[1], 'base64'));
  const s = Math.min(190 / img.width, 46 / img.height);
  const sigBase = y - 50;
  page.drawImage(img, { x: xL + 4, y: sigBase + 3, width: img.width * s, height: img.height * s });
  page.drawText('Whitmore Kane LLC', { x: xR + 4, y: sigBase + 8, size: 11, font: serifItal, color: green });
  for (const x of [xL, xR]) page.drawLine({ start: { x, y: sigBase }, end: { x: x + colW, y: sigBase }, thickness: 0.7, color: ink });
  let ly = sigBase - 13;
  const signedDate = p.signedAt.toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
  const left = [
    `Name: ${safe(p.signerName)}`,
    `Title: ${safe(p.signerTitle || '-')}`,
    `For: ${fields.find(([k]) => k === 'Owner')?.[1] || ''}`,
    `Date: ${signedDate}`,
  ];
  const right = ['Name: Susan Wu', 'Title: Manager', 'For: Whitmore Kane LLC', `Date: ${signedDate}`];
  for (let i = 0; i < left.length; i++) {
    // Long owner or signer names shrink to stay inside their column.
    let sz = 9.5;
    while (sz > 6 && serif.widthOfTextAtSize(left[i], sz) > colW - 12) sz -= 0.25;
    let txt = left[i];
    while (txt.length > 8 && serif.widthOfTextAtSize(txt, sz) > colW - 12) txt = txt.slice(0, -2);
    page.drawText(txt === left[i] ? txt : `${txt}...`, { x: xL, y: ly, size: sz, font: serif, color: ink });
    page.drawText(right[i], { x: xR, y: ly, size: 9.5, font: serif, color: ink });
    ly -= 13;
  }
  y = ly - 10;

  // Certificate of electronic signature (own page)
  newPage();
  const ct = 'CERTIFICATE OF ELECTRONIC SIGNATURE';
  page.drawText(ct, { x: (W - serifBold.widthOfTextAtSize(ct, 13)) / 2, y, size: 13, font: serifBold, color: green });
  y -= 18;
  const sub = 'This record documents how and when the Agreement was signed.';
  page.drawText(sub, { x: (W - serifItal.widthOfTextAtSize(sub, 10)) / 2, y, size: 10, font: serifItal, color: grey });
  y -= 30;
  const rows: [string, string][] = [
    ['Claim', p.claimCode],
    ['Signer', `${safe(p.signerName)}${p.signerTitle ? `, ${safe(p.signerTitle)}` : ''}`],
    ['Signer email', p.signerEmail],
    ['Email verified', p.emailVerifiedAt ? `By one-time code, ${et(p.emailVerifiedAt)}` : 'To be confirmed by the signer from the emailed copy'],
    ['Signed', et(p.signedAt)],
    ['IP address', p.ip || 'unknown'],
    ['Browser', safe((p.userAgent || 'unknown').slice(0, 160))],
    ['E-sign consent', `Consented to electronic records and signatures (disclosure version ${p.esignVersion})`],
    ['Agreement version', p.version],
    ['Document hash', `SHA-256 ${p.sha256}`],
  ];
  const labelW = 120;
  page.drawLine({ start: { x: M, y: y + 12 }, end: { x: W - M, y: y + 12 }, thickness: 0.6, color: rule });
  for (const [k, v] of rows) {
    const lines = wrapRuns([{ t: v, f: k === 'Document hash' ? sans : serif }], k === 'Document hash' ? 8 : 10, CW - labelW);
    page.drawText(k.toUpperCase(), { x: M, y, size: 7.5, font: sansBold, color: grey });
    let yy = y;
    for (const ln of lines) { drawRuns(ln, M + labelW, yy, k === 'Document hash' ? 8 : 10); yy -= 13; }
    y = yy - 4;
  }
  page.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.6, color: rule });

  // Footers
  const n = pages.length;
  pages.forEach((pg, i) => {
    const l = `Agreement version ${p.version}`;
    const r = `Page ${i + 1} of ${n}`;
    pg.drawLine({ start: { x: M, y: 50 }, end: { x: W - M, y: 50 }, thickness: 0.4, color: rule });
    pg.drawText(l, { x: M, y: 38, size: 7.5, font: sans, color: grey });
    const c = `Claim ${p.claimCode}`;
    pg.drawText(c, { x: (W - sans.widthOfTextAtSize(c, 7.5)) / 2, y: 38, size: 7.5, font: sans, color: grey });
    pg.drawText(r, { x: W - M - sans.widthOfTextAtSize(r, 7.5), y: 38, size: 7.5, font: sans, color: grey });
  });

  return pdf.save();
}

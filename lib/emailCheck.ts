import 'server-only';
import { resolveMx, resolve4 } from 'dns/promises';

// True unless we can positively tell the address can't receive mail: bad format, or a domain with no mail server.
// DNS hiccups never block anyone (we answer "ok" when unsure).
export async function emailLooksDeliverable(email: string): Promise<boolean> {
  const m = /^[^@\s]+@([^@\s]+\.[a-z]{2,})$/i.exec(email.trim());
  if (!m) return false;
  const domain = m[1].toLowerCase();
  const gone = (e: any) => ['ENOTFOUND', 'ENODATA', 'ESERVFAIL', 'NXDOMAIN'].includes(e?.code);
  const timeout = new Promise<'slow'>((r) => setTimeout(() => r('slow'), 2500));
  const check = (async () => {
    try { if ((await resolveMx(domain)).some((x) => x.exchange && x.exchange !== '.')) return true; }
    catch (e) { if (!gone(e)) return true; }
    try { return (await resolve4(domain)).length > 0; }   // some small domains take mail on their A record
    catch (e) { return !gone(e); }
  })();
  const r = await Promise.race([check, timeout]);
  return r === 'slow' ? true : r;
}

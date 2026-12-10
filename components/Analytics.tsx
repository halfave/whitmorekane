'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

// First-party usage tracking. No cookies and no third parties: events go to /api/track and land in the "events" table.
// Logs page views, clicks on links and buttons, which form fields were used (never what was typed), file picks,
// time on page, scroll depth and JavaScript errors. Call window.wkTrack('name', {...}) for anything specific.

declare global { interface Window { wkTrack?: (e: string, p?: Record<string, any>) => void } }

const SKIP = /^\/(admin|sushi|demo)(\/|$)/;
const HIDE_PARAMS = new Set(['k', 'zip']);   // helper keys and ZIP codes are never logged

type Ev = { e: string; path: string; p?: Record<string, any>; ref?: string; code?: string };
const queue: Ev[] = [];
let sid = '';

function sessionId() {
  if (sid) return sid;
  try { sid = sessionStorage.getItem('wk_sid') || ''; } catch {}
  if (!sid) {
    sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
    try { sessionStorage.setItem('wk_sid', sid); } catch {}
  }
  return sid;
}

function flush() {
  if (!queue.length) return;
  const body = JSON.stringify({ sid: sessionId(), events: queue.splice(0, 25) });
  try {
    if (!navigator.sendBeacon?.('/api/track', new Blob([body], { type: 'application/json' })))
      fetch('/api/track', { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch {}
}

const here = () => location.pathname;
function push(e: string, p?: Record<string, any>, extra?: Partial<Ev>) {
  if (SKIP.test(here())) return;
  queue.push({ e, path: here(), ...(p ? { p } : {}), ...extra });
  if (queue.length >= 10) flush();
}

const label = (el: Element) =>
  ((el.getAttribute('data-track') || el.getAttribute('aria-label') || (el as HTMLElement).innerText || (el as HTMLInputElement).value || el.getAttribute('title') || '')
    .replace(/\s+/g, ' ').trim().slice(0, 80));

function query() {
  const out: Record<string, string> = {};
  new URLSearchParams(location.search).forEach((v, k) => { out[k] = HIDE_PARAMS.has(k) ? '(hidden)' : v.slice(0, 60); });
  return out;
}

export default function Analytics() {
  const path = usePathname();
  const page = useRef({ path: '', start: 0, scroll: 0 });

  // One-time listeners
  useEffect(() => {
    window.wkTrack = (e, p) => push(String(e).toLowerCase().replace(/[^a-z0-9_:.-]/g, '_').slice(0, 64), p);

    const onClick = (ev: MouseEvent) => {
      const el = (ev.target as Element)?.closest?.('a,button,[role=button],summary,label,[data-track]');
      if (!el || el.closest('[data-no-track]')) return;
      const a = el as HTMLAnchorElement;
      const href = el.tagName === 'A' ? a.getAttribute('href') || '' : '';
      push('click', {
        el: el.tagName.toLowerCase(), text: label(el),
        ...(href ? { href: href.startsWith('mailto:') ? 'mailto' : href.slice(0, 200), external: a.host && a.host !== location.host } : {}),
        ...((el as HTMLButtonElement).disabled ? { disabled: true } : {}),
      });
    };
    const onChange = (ev: Event) => {
      const el = ev.target as HTMLInputElement;
      if (!el || !('name' in el) || el.closest?.('[data-no-track]')) return;
      const field = el.name || el.id || el.getAttribute('aria-label') || el.placeholder || el.type;
      if (el.type === 'file') push('file_selected', { field, count: el.files?.length || 0, types: Array.from(el.files || []).map((f) => f.type || f.name.split('.').pop()).slice(0, 5), kb: Math.round(Array.from(el.files || []).reduce((s, f) => s + f.size, 0) / 1024) });
      else if (el.type === 'checkbox' || el.type === 'radio') push('field_toggle', { field, checked: el.checked });
      else push('field_filled', { field: String(field).slice(0, 60), type: el.type || el.tagName.toLowerCase(), empty: !el.value });
    };
    const onDrop = (ev: DragEvent) => push('file_dropped', { count: ev.dataTransfer?.files?.length || 0 });
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - innerHeight;
      const pct = h > 0 ? Math.round((scrollY / h) * 100) : 100;
      if (pct > page.current.scroll) page.current.scroll = pct;
    };
    const onError = (ev: ErrorEvent) => push('js_error', { message: String(ev.message).slice(0, 200), src: (ev.filename || '').split('/').pop() });
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        if (page.current.path) push('page_leave', { seconds: Math.round((Date.now() - page.current.start) / 1000), scroll: page.current.scroll });
        flush();
      }
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('change', onChange, true);
    document.addEventListener('drop', onDrop, true);
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('error', onError);
    document.addEventListener('visibilitychange', onHide);
    const t = setInterval(flush, 4000);
    return () => {
      document.removeEventListener('click', onClick, true); document.removeEventListener('change', onChange, true);
      document.removeEventListener('drop', onDrop, true); removeEventListener('scroll', onScroll); removeEventListener('error', onError);
      document.removeEventListener('visibilitychange', onHide); clearInterval(t);
    };
  }, []);

  // Page views
  useEffect(() => {
    if (page.current.path && page.current.path !== path)
      push('page_leave', { seconds: Math.round((Date.now() - page.current.start) / 1000), scroll: page.current.scroll, to: path }, { path: page.current.path });
    const first = !page.current.path;
    page.current = { path, start: Date.now(), scroll: 0 };
    const q = query();
    push('page_view', {
      title: document.title.slice(0, 100), ...(Object.keys(q).length ? { query: q } : {}),
      ...(first ? { landing: true, screen: `${screen.width}x${screen.height}`, lang: navigator.language } : {}),
      ...(q.code ? { from_qr_or_link: true } : {}),
    }, first && document.referrer ? { ref: document.referrer } : undefined);
  }, [path]);

  return null;
}

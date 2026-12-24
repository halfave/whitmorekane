'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const KEY = 'wk_privacy_choice';
const EVENT = 'wk-privacy-open';

// Notice-only banner: the site runs no ads or third-party analytics (first-party usage log only) and its only cookie
// is the functional one that refills the signing form, so there is nothing to opt in or out of. "Privacy Preferences" reopens it.
export default function PrivacyBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let seen = false;
    try { seen = !!localStorage.getItem(KEY); } catch {}
    if (!seen) setOpen(true);
    const reopen = () => setOpen(true);
    window.addEventListener(EVENT, reopen);
    return () => window.removeEventListener(EVENT, reopen);
  }, []);

  const close = () => {
    try { localStorage.setItem(KEY, new Date().toISOString()); } catch {}
    setOpen(false);
  };

  if (!open) return null;
  return (
    <div role="dialog" aria-label="Your privacy choices" className="border-b border-[#e6e0d5] bg-[#fbf9f5]">
      <div className="mx-auto flex max-w-[1170px] flex-col gap-2 px-[15px] py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="text-[12px] leading-relaxed text-[#4a5550]">
          <b className="text-[#13302a]">Your privacy.</b> No ads or third-party trackers, and we never sell your information. We keep our own record of how the site is used, never what you type. Contact details you enter to sign are saved with your claim. When you sign a document,
          we record your IP address and browser to verify your signature. <Link href="/privacy" className="text-[#a8703f] underline">Privacy Policy</Link>
        </div>
        <button onClick={close} className="h-[32px] shrink-0 self-start rounded-full border border-[#13302a] px-5 text-[13px] font-medium text-[#13302a] sm:self-auto">
          Got it
        </button>
      </div>
    </div>
  );
}

export function PrivacyPreferencesLink() {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(EVENT))} className="hover:text-[#13302a]">
      Privacy Preferences
    </button>
  );
}

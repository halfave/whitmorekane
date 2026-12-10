'use client';
import { useState } from 'react';
import SignaturePad from '@/components/SignaturePad';

// A pad to draw a signature and save it as an image. Nothing is uploaded; the file downloads to the device.
export default function DrawSignature() {
  const [png, setPng] = useState('');
  return (
    <section className="bg-[#f4efe6]">
      <div className="mx-auto max-w-xl px-4 py-12">
        <h1 className="text-[26px] font-medium uppercase text-[#13302a]">Draw your signature</h1>
        <p className="mt-2 text-[14px] text-[#4a5550]">Sign in the box, then save the image. Nothing is uploaded from this page.</p>
        <div className="mt-6 bg-white p-4"><SignaturePad onChange={setPng} /></div>
        <a href={png || undefined} download="susan-wu-signature.png" aria-disabled={!png}
          className={`mt-4 inline-flex items-center justify-center rounded-full bg-gradient-to-b from-[#c9935f] to-[#a8703f] px-8 py-3 text-[14px] font-semibold text-white ${png ? '' : 'pointer-events-none opacity-50'}`}>Save signature image</a>
      </div>
    </section>
  );
}

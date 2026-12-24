import { NextRequest, NextResponse } from 'next/server';
import { optOut } from '@/app/unsubscribe/optOut';

// One-click unsubscribe from mail apps (the List-Unsubscribe header on the reminder email).
export async function POST(req: NextRequest) {
  const ok = await optOut(req.nextUrl.searchParams.get('c'), req.nextUrl.searchParams.get('t'));
  return NextResponse.json({ ok }, { status: ok ? 200 : 400 });
}

export async function GET(req: NextRequest) {
  return NextResponse.redirect(new URL(`/unsubscribe${req.nextUrl.search}`, req.nextUrl.origin));
}

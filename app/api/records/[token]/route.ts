import { NextRequest, NextResponse } from 'next/server';
import { loadHandoff, recordsView } from '@/lib/handoff';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const h = await loadHandoff(token, true);
  if (!h) return NextResponse.json({ error: 'This link has expired or is not valid. Ask the person who sent it for a new one.' }, { status: 404 });
  return NextResponse.json(await recordsView(h.claim));
}

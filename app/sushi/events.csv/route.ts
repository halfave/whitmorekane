import { NextResponse } from 'next/server';
import { admin } from '@/lib/server';
import { isAdmin } from '@/lib/admin';

export const dynamic = 'force-dynamic';

// Every tracked event as a CSV for analysis (Excel, Sheets, Python).
export async function GET() {
  if (!(await isAdmin())) return new NextResponse('Not allowed', { status: 403 });
  const cols = ['at', 'source', 'event', 'session_id', 'claim_code', 'path', 'device', 'referrer', 'props'];
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from('events').select(cols.join(',')).order('at').range(from, from + 999);
    if (!data?.length) break;
    rows.push(...data);
    if (data.length < 1000 || rows.length >= 200000) break;
  }
  const esc = (v: any) => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
  return new NextResponse(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="whitmorekane-events-${new Date().toISOString().slice(0, 10)}.csv"` } });
}

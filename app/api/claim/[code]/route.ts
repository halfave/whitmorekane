import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, publicView } from '@/lib/server';
import { recordView } from '@/lib/alert';
import { handoffKeyValid } from '@/lib/handoff';
import { track } from '@/lib/track';

export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const key = req.nextUrl.searchParams.get('k');
  let zip = req.nextUrl.searchParams.get('zip');
  // A helper link from the owner opens the claim without the ZIP code.
  if (key) {
    const { data: c } = await admin.from('claims').select('id,respondent_zip').eq('claim_code', String(code).replace(/[^a-z0-9]/gi, '').toUpperCase()).maybeSingle();
    if (c && handoffKeyValid(c.id, key)) zip = c.respondent_zip || '';
  }
  const claim = await loadClaim(code, zip);
  if (!claim) {
    await track('claim_lookup_failed', { code, req, props: { zip_given: !!zip, helper_link: !!key } });
    return NextResponse.json({ error: 'We couldn’t find that claim. Check the code and ZIP on your letter.' }, { status: 404 });
  }
  await track('claim_loaded', { claim, req, props: { status: claim.status, helper_link: !!key } });

  if (claim.status === 'sent') {
    await admin.from('claims').update({ status: 'viewed', viewed_at: new Date().toISOString() }).eq('id', claim.id);
    claim.status = 'viewed';
  }
  await recordView(claim);
  return NextResponse.json({ ...(await publicView(claim)), ...(key ? { zip } : {}) });
}

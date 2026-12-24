import { NextRequest, NextResponse } from 'next/server';
import { admin, loadClaim, isSigned, BUCKET } from '@/lib/server';

const KINDS = ['photo_id', 'proof_of_payment', 'authority', 'other'];
const EXT = /\.(pdf|jpg|jpeg|png|heic|webp)$/i;

// Returns a one-time signed upload URL into the private bucket.
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await req.json();
  const claim = await loadClaim(code, b.zip);
  if (!claim || !isSigned(claim.status)) return NextResponse.json({ error: 'Sign the authorization first.' }, { status: 403 });
  // A photo of the refund check, only while the owner can still report that the check came to them.
  const checkPhoto = b.kind === 'refund_check' && claim.status === 'filed' && !claim.check_holder && !claim.owner_reported_check_at;
  if (!KINDS.includes(b.kind) && !checkPhoto) return NextResponse.json({ error: 'Bad document type.' }, { status: 400 });
  const fileName = String(b.fileName || '');
  if (!EXT.test(fileName)) return NextResponse.json({ error: 'Upload a PDF or image.' }, { status: 400 });

  const all: string[] = claim.summons_numbers?.length ? claim.summons_numbers : claim.violation_number ? [claim.violation_number] : [];
  if (b.summons && !all.includes(String(b.summons))) return NextResponse.json({ error: 'That record is not part of this claim.' }, { status: 400 });
  const sub = b.summons ? `${String(b.summons).replace(/[^\w]/g, '')}/` : '';
  const path = `${claim.id}/${b.kind}/${sub}${Date.now()}-${fileName.replace(/[^\w.\-]/g, '_')}`;
  const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: 'Upload unavailable.' }, { status: 500 });
  return NextResponse.json({ path, token: data.token });
}

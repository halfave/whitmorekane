'use server';
import { revalidatePath } from 'next/cache';
import { admin } from '@/lib/server';
import { isAdmin } from '@/lib/admin';
import { ownerStatusMail } from '@/lib/ownerMail';



export async function setStatus(id: string, status: string) {
  if (!(await isAdmin()) || !['found','sent','viewed','signed','info_submitted','filed','paid','closed','credit_applied','declined'].includes(status)) return { error: 'Not allowed' };
  const patch: any = { status };
  const { data } = await admin.from('claims').select('filed_at,status').eq('id', id).single();
  if (status === 'filed' && !data?.filed_at) patch.filed_at = new Date().toISOString();
  const { error } = await admin.from('claims').update(patch).eq('id', id);
  if (!error) await ownerStatusMail(id, status, data?.status);
  revalidatePath('/sushi');
  return error ? { error: error.message } : { ok: true };
}

export async function saveDetails(id: string, v: Record<string, string>) {
  if (!(await isAdmin())) return { error: 'Not allowed' };
  const s = (k: string) => (v[k] || '').trim() || null;
  const amt = s('check_amount');
  const { error } = await admin.from('claims').update({
    filed_at: s('filed_at'), check_issued_on: s('check_issued_on'), check_number: s('check_number'),
    check_amount: amt ? Number(amt.replace(/[$,]/g, '')) : null,
    check_received_on: s('check_received_on'), check_forwarded_on: s('check_forwarded_on'),
  }).eq('id', id);
  revalidatePath('/sushi');
  return error ? { error: error.message } : { ok: true };
}

const num = (v: FormDataEntryValue | null) => Number(String(v || '').replace(/[$,\s]/g, ''));

export async function addExpense(f: FormData) {
  if (!(await isAdmin())) return;
  const amount = num(f.get('amount'));
  const vendor = String(f.get('vendor') || '').trim().slice(0, 80);
  if (!vendor || !Number.isFinite(amount) || amount === 0) return;
  await admin.from('expenses').insert({
    spent_on: String(f.get('spent_on') || '') || new Date().toISOString().slice(0, 10),
    vendor, category: String(f.get('category') || 'Other').slice(0, 40),
    description: String(f.get('description') || '').trim().slice(0, 300) || null,
    amount, is_estimate: f.get('is_estimate') === 'on',
  });
  revalidatePath('/sushi');
}

export async function deleteExpense(f: FormData) {
  if (!(await isAdmin())) return;
  await admin.from('expenses').delete().eq('id', String(f.get('id')));
  revalidatePath('/sushi');
}

export async function confirmExpense(f: FormData) {
  if (!(await isAdmin())) return;
  const amount = num(f.get('amount'));
  await admin.from('expenses').update({ is_estimate: false, ...(Number.isFinite(amount) && amount ? { amount } : {}) }).eq('id', String(f.get('id')));
  revalidatePath('/sushi');
}

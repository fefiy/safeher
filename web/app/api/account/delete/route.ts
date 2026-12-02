import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/server';
import { isStaffRole } from '@/lib/types';

// Survivor deletes her own account. Her profile, cases, referrals, consents and
// notifications are removed by ON DELETE CASCADE; voice recordings are removed from storage here. Staff accounts are managed by admins.
export async function POST() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (isStaffRole(session.profile?.role)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const db = createAdminClient();

  // Storage files are not removed by the cascade: delete her voice recordings first.
  const { data: notes, error: listError } = await db
    .from('voice_notes')
    .select('storage_path')
    .eq('survivor_id', session.userId);
  // 42P01 / PGRST205: table not created yet — nothing to remove.
  if (listError && listError.code !== '42P01' && listError.code !== 'PGRST205') {
    return NextResponse.json({ error: 'delete_failed' }, { status: 500 });
  }
  const paths = (notes ?? []).map((n) => n.storage_path as string);
  for (let i = 0; i < paths.length; i += 100) {
    const { error: removeError } = await db.storage.from('voice-notes').remove(paths.slice(i, i + 100));
    if (removeError) return NextResponse.json({ error: 'delete_failed' }, { status: 500 });
  }

  const { error } = await db.auth.admin.deleteUser(session.userId);
  if (error) return NextResponse.json({ error: 'delete_failed' }, { status: 500 });
  return NextResponse.json({ ok: true });
}

'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { requirePageAccess } from '@/lib/auth/guards';
import { getAuth } from '@/lib/auth/instance';
import { getPrisma } from '@/lib/db';
import { getLogger } from '@/lib/logger';
import { requestAccountDeletion, updateSettings } from '@/lib/personal/account';

// STU-15 save and OV-20 deletion request (PRD C.14, C.1). Authorized on the server first (`account.manage`, owner
// only); the user id is the session's, never a form field. Nothing from the form is logged.

export type SaveState = { status: 'idle' | 'saved' | 'invalid' | 'error'; language?: 'bn' | 'en' };

const num = (v: FormDataEntryValue | null): number =>
  typeof v === 'string' && /^\d{1,4}$/.test(v.trim()) ? Number(v.trim()) : Number.NaN;

export async function saveSettingsAction(_prev: SaveState, fd: FormData): Promise<SaveState> {
  const session = await requirePageAccess('account.manage', {
    nextPath: '/me/settings',
    resource: (id) => ({ ownerId: id }),
  });
  const year = fd.get('hscYear');
  const lang = fd.get('uiLanguage') === 'EN' ? 'EN' : 'BN';
  try {
    const out = await updateSettings(getPrisma(), session.user, {
      displayName: typeof fd.get('displayName') === 'string' ? String(fd.get('displayName')) : '',
      hscYear: typeof year === 'string' && year.trim() !== '' ? num(year) : null,
      dailyGoal: num(fd.get('dailyGoal')),
      uiLanguage: lang,
    });
    if (out.status === 400) return { status: 'invalid' };
    if (out.status !== 200) return { status: 'error' };
    return { status: 'saved', language: lang === 'EN' ? 'en' : 'bn' };
  } catch {
    getLogger().error('settings.save_failed');
    return { status: 'error' };
  }
}

/** OV-20 confirm: record the request, revoke every session, sign out, and say so on the sign-in page. */
export async function requestDeletionAction(): Promise<{ status: 'error' } | never> {
  const session = await requirePageAccess('account.manage', {
    nextPath: '/me/settings',
    resource: (id) => ({ ownerId: id }),
  });
  const h = await headers();
  try {
    const out = await requestAccountDeletion(getPrisma(), session.user);
    if (out.status !== 200) return { status: 'error' };
  } catch {
    getLogger().error('settings.delete_request_failed');
    return { status: 'error' };
  }
  try {
    await getAuth().api.signOut({ headers: h }); // clears the cookie; the session row is already gone
  } catch {
    // The goal (no valid session) holds either way.
  }
  redirect('/login?status=deleted');
}

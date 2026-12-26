import { SettingsView } from '@/components/admin/platform/settings-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadSettingsPage } from '@/lib/settings/service';
import { signOutAction } from '../../(auth)/actions';
import { previewSettingAction, saveSettingAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** ADM-25 (+ OV-29, P2-S9b). Authorizes first (`settings.manage`: Super Admin only). */
export default async function SettingsPage() {
  const { user } = await requirePageAccess('settings.manage', { nextPath: '/admin/settings' });
  const prisma = getPrisma();
  const [me, out] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    loadSettingsPage(prisma, user),
  ]);
  if (out.status !== 200) throw new Error('settings_unauthorized'); // unreachable: authorized above
  return (
    <SettingsView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status="success"
      data={out.body}
      actions={{ preview: previewSettingAction, save: saveSettingAction }}
      signOutAction={signOutAction}
    />
  );
}

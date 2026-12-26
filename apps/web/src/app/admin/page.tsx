import { AdminHomeView } from '@/components/admin/admin-home-view';
import { getDict } from '@/i18n';
import { canStartImport, visibleNav } from '@/lib/admin-nav';
import { loadDashboard } from '@/lib/admin/dashboard';
import { can } from '@/lib/auth/authorize';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { signOutAction } from '../(auth)/actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

export default async function AdminHomePage() {
  // Authorize before any data access (PRD L.10): guests -> /login?next=/admin, non-staff -> 403 page.
  const { user } = await requirePageAccess('admin.access', { nextPath: '/admin' });
  const prisma = getPrisma();
  // The content progress dashboard is for roles that see questions (the payments Admin sees payments tiles only).
  const [me, dashboard] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    can(user, 'question.view') ? loadDashboard(prisma, user) : Promise.resolve(null),
  ]);
  return (
    <AdminHomeView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status="success"
      showImport={canStartImport(user)}
      dashboard={dashboard}
      signOutAction={signOutAction}
    />
  );
}

import { DevicesView } from '@/components/auth/devices-view';
import { getDict } from '@/i18n';
import { listOwnSessions } from '@/lib/auth/devices';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { revokeDeviceAction } from '../../actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

export default async function DevicesPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const session = await requirePageAccess('session.manage', {
    nextPath: '/me/devices',
    resource: (id) => ({ ownerId: id }),
  });
  const sessions = await listOwnSessions(getPrisma(), session.user, session.sessionId);
  const { notice } = await searchParams;
  return (
    <main id="main" className="mx-auto max-w-[640px] px-4 py-6 tablet:py-10">
      <DevicesView
        t={getDict('bn')}
        lang="bn"
        status="success"
        sessions={sessions}
        now={new Date().toISOString()}
        signOutAction={revokeDeviceAction}
        notice={notice === 'signed-out' ? 'signed-out' : undefined}
      />
    </main>
  );
}

import { z } from 'zod';
import { ImportWizardLive } from '@/components/admin/imports/import-wizard-live';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { signOutAction } from '../../../(auth)/actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

const search = z.object({ batch: z.uuid().optional() });

/** ADM-04. `?batch=<id>` reopens an unfinished import (history links here). */
export default async function NewImportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requirePageAccess('import.run', { nextPath: '/admin/imports/new' });
  const q = search.safeParse(await searchParams);
  const me = await getPrisma().user.findUnique({
    where: { id: user.id },
    select: { displayName: true },
  });
  return (
    <ImportWizardLive
      t={getDict('bn')}
      lang="bn"
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      initialBatchId={q.success ? (q.data.batch ?? null) : null}
      signOutAction={signOutAction}
    />
  );
}

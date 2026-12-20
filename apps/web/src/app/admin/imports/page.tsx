import { z } from 'zod';
import { ImportHistoryView } from '@/components/admin/imports/import-history-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadHistory } from '@/lib/imports/loaders';
import { signOutAction } from '../../(auth)/actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

const search = z.object({ cursor: z.uuid().optional() });

/** ADM-05. Authorizes first; the list query never reads the uploaded file (see loaders.ts). */
export default async function ImportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requirePageAccess('import.run', { nextPath: '/admin/imports' });
  const q = search.safeParse(await searchParams);
  const prisma = getPrisma();
  const [me, page] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    loadHistory(prisma, q.success ? q.data.cursor : undefined),
  ]);
  return (
    <ImportHistoryView
      t={getDict('bn')}
      lang="bn"
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status={
        page.batches.length === 0 && !q.success
          ? 'empty'
          : page.batches.length === 0
            ? 'empty'
            : 'success'
      }
      batches={page.batches}
      moreHref={page.nextCursor ? `/admin/imports?cursor=${page.nextCursor}` : null}
      signOutAction={signOutAction}
    />
  );
}

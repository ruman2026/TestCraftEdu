import { notFound } from 'next/navigation';
import { z } from 'zod';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { isRowAction, loadReport } from '@/lib/imports/loaders';
import { signOutAction } from '../../../(auth)/actions';
import { ImportReportLive } from './report-client';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

const params = z.object({ batchId: z.uuid() });
const search = z.object({
  action: z.string().refine(isRowAction).optional(),
  code: z
    .string()
    .regex(/^[A-Z0-9_]{2,60}$/)
    .optional(),
  cursor: z.uuid().optional(),
});

/** ADM-06. Authorizes first; row text is not loaded here, the drawer fetches one row when opened. */
export default async function ImportReportPage({
  params: rawParams,
  searchParams,
}: {
  params: Promise<{ batchId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requirePageAccess('import.run', { nextPath: '/admin/imports' });
  const p = params.safeParse(await rawParams);
  if (!p.success) notFound();
  const q = search.safeParse(await searchParams);
  const filter = q.success
    ? {
        ...(q.data.action && isRowAction(q.data.action) ? { action: q.data.action } : {}),
        ...(q.data.code ? { code: q.data.code } : {}),
      }
    : {};
  const prisma = getPrisma();
  const [me, report] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    loadReport(prisma, p.data.batchId, filter, q.success ? q.data.cursor : undefined),
  ]);
  if (!report) notFound();
  const base = `/admin/imports/${report.batch.id}`;
  const href = (f: { action?: string; code?: string }) => {
    const s = new URLSearchParams();
    if (f.action) s.set('action', f.action);
    if (f.code) s.set('code', f.code);
    const qs = s.toString();
    return qs ? `${base}?${qs}` : base;
  };
  return (
    <ImportReportLive
      batchId={report.batch.id}
      t={getDict('bn')}
      lang="bn"
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status="success"
      batch={report.batch}
      rows={report.rows}
      filter={filter}
      filterBase={base}
      errorCodes={report.errorCodes}
      moreHref={
        report.nextCursor
          ? `${href(filter)}${Object.keys(filter).length ? '&' : '?'}cursor=${report.nextCursor}`
          : null
      }
      downloadHref={`/api/admin/imports/${report.batch.id}/failed-rows`}
      signOutAction={signOutAction}
    />
  );
}

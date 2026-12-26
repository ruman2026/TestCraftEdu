import { DuplicatesView } from '@/components/admin/duplicates/duplicates-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { z } from 'zod';
import { staffActor } from '@/lib/admin/action-support';
import { can } from '@/lib/auth/authorize';
import { getPrisma } from '@/lib/db';
import { listDuplicatePairs } from '@/lib/questions/duplicates';
import { signOutAction } from '../../(auth)/actions';
import { resolveDuplicateAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** ADM-12 (P2-S9a). `question.edit` first; an editor only sees pairs whose BOTH questions are in their subjects. */
export default async function DuplicatesPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  // `staffActor` authorizes first (guest -> /login, wrong role -> 403) and builds the audit actor.
  const actor = await staffActor('question.edit', '/admin/duplicates');
  const user = actor.user;
  const raw = (await searchParams).cursor;
  const cursor = z
    .uuid()
    .optional()
    .catch(undefined)
    .parse(Array.isArray(raw) ? raw[0] : raw);
  const prisma = getPrisma();
  const [me, page] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    listDuplicatePairs(prisma, actor, { ...(cursor ? { cursor } : {}) }),
  ]);
  return (
    <DuplicatesView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status={page.items.length === 0 ? 'empty' : 'success'}
      pairs={page.items}
      openCount={page.openCount}
      canMerge={can(user, 'question.manage')}
      moreHref={page.nextCursor ? `/admin/duplicates?cursor=${page.nextCursor}` : null}
      onResolve={resolveDuplicateAction}
      signOutAction={signOutAction}
    />
  );
}

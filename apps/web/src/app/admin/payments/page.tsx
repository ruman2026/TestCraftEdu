import { PaymentsListView } from '@/components/admin/payments/list-view';
import { paymentListQuery } from '@/dto/admin/payments';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { listPayments } from '@/lib/payments/admin-queries';
import { signOutAction } from '../../(auth)/actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** ADM-15 (P2-S8b). Authorizes first (`payment.review`: Admin, Super Admin; a guest goes to sign-in, anyone else gets the 403 page). */
export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requirePageAccess('payment.review', { nextPath: '/admin/payments' });
  const sp = await searchParams;
  // The queue is the default view. An explicit empty status ("সব") means every status.
  const rawStatus = first(sp['status']);
  const parsed = paymentListQuery.safeParse({
    status: rawStatus === undefined ? 'PENDING' : rawStatus || undefined,
    q: first(sp['q'])?.trim() || undefined,
    from: first(sp['from']) || undefined,
    to: first(sp['to']) || undefined,
    cursor: first(sp['cursor']) || undefined,
  });
  const query = parsed.success ? parsed.data : { status: 'PENDING' as const };
  const prisma = getPrisma();
  const [me, out] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    listPayments(prisma, user, query),
  ]);
  if (out.status !== 200) {
    if (out.code === 'BAD_CURSOR') throw new Error('payments_bad_cursor');
    throw new Error('payments_unauthorized'); // unreachable: authorized above
  }
  const keep = new URLSearchParams();
  for (const k of ['q', 'from', 'to'] as const) if (query[k]) keep.set(k, query[k] as string);
  keep.set('status', query.status ?? '');
  return (
    <PaymentsListView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status={out.body.items.length === 0 ? 'empty' : 'success'}
      data={out.body}
      filters={{ status: query.status ?? '', q: query.q, from: query.from, to: query.to }}
      moreHref={
        out.body.nextCursor
          ? `/admin/payments?${keep.toString()}&cursor=${encodeURIComponent(out.body.nextCursor)}`
          : null
      }
      signOutAction={signOutAction}
    />
  );
}

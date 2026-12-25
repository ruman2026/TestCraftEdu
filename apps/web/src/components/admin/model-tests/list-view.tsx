'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import type { ModelTestListDTO } from '@/dto/admin/model-tests';
import { fmt, formatCount, type Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { windowText } from '@/components/exam/format';
import type { ModelTestActionResponse } from '@/app/admin/model-tests/actions';
import { StatusChip } from './status-chip';

// ADM-23 Model tests list (PRD C.9, G.1). One row per test: title, status, window, ranked, Premium-only, questions and
// attempts. "নতুন মডেল টেস্ট" creates a draft and opens its editor. The server actions authorize again.

export type ModelTestsListStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';

export interface ModelTestsListActions {
  create: (input: { title: string }) => Promise<ModelTestActionResponse>;
}

export function ModelTestsListView({
  t,
  user,
  nav,
  status,
  data,
  moreHref,
  actions,
  signOutAction,
  referenceId,
  previewCreate,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: ModelTestsListStatus;
  data: ModelTestListDTO;
  moreHref: string | null;
  actions?: ModelTestsListActions;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  referenceId?: string;
  /** Gallery: open the create dialog. */
  previewCreate?: boolean;
}) {
  const m = t.modelTestsAdmin;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  const [creating, setCreating] = useState(previewCreate ?? false);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  const create = () =>
    start(async () => {
      setError('');
      if (!title.trim()) return setError(m.errors.invalid);
      try {
        const r = await actions?.create({ title: title.trim() });
        if (!r) return;
        if (r.ok && r.examId) router.push(`/admin/model-tests/${r.examId}`);
        else if (!r.ok) setError(m.errors[r.error] ?? m.errors.failed);
      } catch {
        setError(m.errors.failed);
      }
    });

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/model-tests"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[860px] flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-title text-ink desktop:text-display">{m.title}</h1>
          <Button onClick={() => setCreating(true)} disabled={offline || !actions}>
            {m.newButton}
          </Button>
        </div>
        <p className="text-ui text-ink-muted">{m.description}</p>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={m.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-20" />
              ))}
            </div>
          </DelayedSkeleton>
        )}
        {status === 'error' && (
          <ErrorState
            message={m.failed}
            referenceLabel={m.reference}
            referenceId={referenceId}
            action={
              <Button variant="secondary" onClick={() => router.refresh()}>
                {t.common.retry}
              </Button>
            }
          />
        )}
        {status === 'empty' && <EmptyState message={m.empty} />}

        {(status === 'success' || status === 'offline') && (
          <ul
            className="flex flex-col divide-y divide-hairline border-y border-hairline"
            data-testid="model-test-rows"
          >
            {data.items.map((e) => (
              <li key={e.id} data-testid="model-test-row">
                <Link
                  href={`/admin/model-tests/${e.id}`}
                  className="flex min-h-16 flex-col gap-1 py-3 hover:bg-tint"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-ui text-ink">{e.title}</span>
                    <StatusChip t={t} status={e.status} />
                    {e.ranked && (
                      <span className="rounded-pill bg-brand-tint px-2 py-0.5 text-caption text-brand">
                        {m.ranked}
                      </span>
                    )}
                    {e.premium && (
                      <span className="rounded-pill bg-brand-tint px-2 py-0.5 text-caption text-brand">
                        {m.premium}
                      </span>
                    )}
                  </span>
                  <span className="num text-caption text-ink-muted">
                    {windowText(e.windowStartAt, e.windowEndAt, 'bn', {
                      range: m.windowRange,
                      from: m.windowFrom,
                      until: m.windowUntil,
                      anytime: m.anytime,
                    })}
                    {' · '}
                    {fmt(m.questionsCount, { n: formatCount(e.questionCount, 'bn') })}
                    {' · '}
                    {fmt(m.attemptsCount, { n: formatCount(e.attemptCount, 'bn') })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {moreHref && (status === 'success' || status === 'offline') && (
          <div>
            <Link href={moreHref} className={buttonClass('secondary')}>
              {m.more}
            </Link>
          </div>
        )}
      </div>

      <Dialog open={creating} onClose={() => setCreating(false)} title={m.createTitle} wide>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <TextField
            label={m.titleLabel}
            value={title}
            maxLength={160}
            onChange={(e) => setTitle(e.target.value)}
            error={error || undefined}
            autoComplete="off"
          />
          {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
          <Button
            type="submit"
            fullWidth
            loading={pending}
            loadingLabel={m.creating}
            disabled={offline || !actions}
          >
            {m.create}
          </Button>
          <Button type="button" variant="ghost" fullWidth onClick={() => setCreating(false)}>
            {t.common.cancel}
          </Button>
        </form>
      </Dialog>
    </AdminShell>
  );
}

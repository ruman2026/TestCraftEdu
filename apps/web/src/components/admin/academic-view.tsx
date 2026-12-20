import type { Dict, Lang } from '@/i18n';
import type { AcademicActions, AcademicNodeDTO, GroupOptionDTO } from '@/dto/admin/academic';
import type { NavItem } from '@/lib/admin-nav';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { AcademicTree, type TreePreview } from './academic-tree';

export type AcademicStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';

/** ADM-02 (P1-S3). Permission denied is the shared 403 page (SYS-03), enforced before this renders. */
export function AcademicView({
  t,
  lang,
  user,
  nav,
  status,
  nodes,
  groupOptions,
  actions,
  referenceId,
  preview,
  signOutAction,
  onRetry,
}: {
  t: Dict;
  lang: Lang;
  user: ShellUser;
  nav: NavItem[];
  status: AcademicStatus;
  nodes: AcademicNodeDTO[];
  groupOptions: readonly GroupOptionDTO[];
  actions?: AcademicActions;
  referenceId?: string;
  preview?: TreePreview;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
}) {
  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/academic"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[880px] flex-col gap-4">
        <h1 className="text-title text-ink desktop:text-display">{t.academic.title}</h1>

        {status === 'offline' && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={t.common.working} delayMs={0}>
            <div className="flex flex-col gap-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          </DelayedSkeleton>
        )}

        {status === 'error' && (
          <ErrorState
            message={t.system.error.title}
            referenceLabel={t.common.reference}
            referenceId={referenceId}
            action={
              <Button variant="secondary" onClick={onRetry}>
                {t.common.retry}
              </Button>
            }
          />
        )}

        {status === 'empty' && (
          <EmptyState
            message={t.academic.emptyTitle}
            action={<p className="num text-caption text-ink-muted">{t.academic.emptyHint}</p>}
          />
        )}

        {(status === 'success' || status === 'offline') && (
          <AcademicTree
            t={t}
            lang={lang}
            nodes={nodes}
            groupOptions={groupOptions}
            actions={actions}
            offline={status === 'offline'}
            preview={preview}
          />
        )}
      </div>
    </AdminShell>
  );
}

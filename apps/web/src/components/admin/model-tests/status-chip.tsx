import { cn } from '@/components/ui/cn';
import { CheckCircleIcon, InfoIcon, XOctagonIcon } from '@/components/ui/icons';
import type { ExamStatusDTO } from '@/dto/admin/model-tests';
import type { Dict } from '@/i18n';

const pill = 'inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-caption';

/** Lifecycle status as icon + word, never colour alone (DESIGN_SYSTEM §2.3). */
export function StatusChip({ t, status }: { t: Dict; status: ExamStatusDTO }) {
  const look = {
    DRAFT: { box: 'bg-tint text-ink-muted', Icon: InfoIcon },
    PUBLISHED: { box: 'bg-success-tint text-success-text', Icon: CheckCircleIcon },
    CLOSED: { box: 'bg-warning-tint text-warning-text', Icon: XOctagonIcon },
    ARCHIVED: { box: 'bg-tint text-ink-muted', Icon: XOctagonIcon },
  }[status];
  return (
    <span className={cn(pill, look.box)} data-status={status}>
      <look.Icon size={14} />
      {t.modelTestsAdmin.status[status]}
    </span>
  );
}

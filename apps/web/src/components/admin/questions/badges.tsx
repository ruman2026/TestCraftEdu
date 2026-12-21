import type { Dict } from '@/i18n';
import type { QuestionStatusDTO, TriageDTO } from '@/dto/admin/questions';
import { cn } from '@/components/ui/cn';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  EyeOffIcon,
  InfoIcon,
  XOctagonIcon,
} from '@/components/ui/icons';

const pill = 'inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-caption';

/** Triage = icon + word, never colour alone (DESIGN_SYSTEM §2.3, §4.3). */
export function TriageBadge({ t, triage }: { t: Dict; triage: TriageDTO }) {
  const look = {
    GREEN: { box: 'bg-success-tint text-success-text', Icon: CheckCircleIcon },
    YELLOW: { box: 'bg-warning-tint text-warning-text', Icon: AlertTriangleIcon },
    RED: { box: 'bg-danger-tint text-danger-text', Icon: XOctagonIcon },
    NOT_RUN: { box: 'bg-tint text-ink-muted', Icon: InfoIcon },
  }[triage];
  return (
    <span className={cn(pill, look.box)} data-triage={triage}>
      <look.Icon size={14} />
      {t.questions.triage[triage]}
    </span>
  );
}

export function QuestionStatusChip({ t, status }: { t: Dict; status: QuestionStatusDTO }) {
  const look = {
    DRAFT: { box: 'bg-tint text-ink-muted', Icon: InfoIcon },
    PUBLISHED: { box: 'bg-success-tint text-success-text', Icon: CheckCircleIcon },
    HIDDEN_PENDING_REVIEW: { box: 'bg-warning-tint text-warning-text', Icon: EyeOffIcon },
    ARCHIVED: { box: 'bg-tint text-ink-muted', Icon: XOctagonIcon },
  }[status];
  return (
    <span className={cn(pill, look.box)}>
      <look.Icon size={14} />
      {t.questions.status[status]}
    </span>
  );
}

/** A plain label chip (sample, exam only, …): a word, never colour alone. */
export function TagChip({
  children,
  tone = 'warning',
}: {
  children: string;
  tone?: 'warning' | 'info';
}) {
  return (
    <span
      className={cn(
        pill,
        tone === 'warning' ? 'bg-warning-tint text-warning-text' : 'bg-brand-tint text-brand',
      )}
    >
      {children}
    </span>
  );
}

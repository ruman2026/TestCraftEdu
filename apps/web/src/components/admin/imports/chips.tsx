import type { ReactNode } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type { ImportBatchStatus, ImportCountsDTO, ImportRowAction } from '@/dto/admin/imports';
import { cn } from '@/components/ui/cn';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  CheckIcon,
  InfoIcon,
  PencilIcon,
  PlusIcon,
  SpinnerIcon,
  XOctagonIcon,
} from '@/components/ui/icons';

type Tone = 'success' | 'warning' | 'danger' | 'brand' | 'neutral';
const TONE: Record<Tone, string> = {
  success: 'bg-success-tint text-success-text',
  warning: 'bg-warning-tint text-warning-text',
  danger: 'bg-danger-tint text-danger-text',
  brand: 'bg-brand-tint text-brand',
  neutral: 'bg-tint text-ink-muted',
};

function Chip({ tone, icon, children }: { tone: Tone; icon: ReactNode; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-caption whitespace-nowrap',
        TONE[tone],
      )}
    >
      {icon}
      {children}
    </span>
  );
}

const STATUS: Record<ImportBatchStatus, { tone: Tone; Icon: typeof InfoIcon }> = {
  VALIDATING: { tone: 'brand', Icon: SpinnerIcon },
  VALIDATED: { tone: 'brand', Icon: CheckIcon },
  COMMITTING: { tone: 'brand', Icon: SpinnerIcon },
  COMMITTED: { tone: 'success', Icon: CheckCircleIcon },
  PARTIAL: { tone: 'warning', Icon: AlertTriangleIcon },
  FAILED: { tone: 'danger', Icon: XOctagonIcon },
  ROLLED_BACK: { tone: 'neutral', Icon: InfoIcon },
  DISCARDED: { tone: 'neutral', Icon: XOctagonIcon },
};

/** Status is icon + plain word, never colour alone (DESIGN_SYSTEM §2.3). */
export function BatchStatusChip({ t, status }: { t: Dict; status: ImportBatchStatus }) {
  const { tone, Icon } = STATUS[status];
  return (
    <Chip tone={tone} icon={<Icon size={14} />}>
      {t.imports.status[status]}
    </Chip>
  );
}

const ACTION: Record<ImportRowAction, { tone: Tone; Icon: typeof InfoIcon }> = {
  CREATE: { tone: 'success', Icon: PlusIcon },
  NEW_VERSION: { tone: 'brand', Icon: PencilIcon },
  SKIP_IDENTICAL: { tone: 'neutral', Icon: CheckIcon },
  METADATA_ONLY: { tone: 'neutral', Icon: InfoIcon },
  ERROR: { tone: 'danger', Icon: XOctagonIcon },
  HELD_DUPLICATE: { tone: 'warning', Icon: AlertTriangleIcon },
};

export function ActionChip({ t, action }: { t: Dict; action: ImportRowAction }) {
  const { tone, Icon } = ACTION[action];
  return (
    <Chip tone={tone} icon={<Icon size={14} />}>
      {t.imports.actions[action]}
    </Chip>
  );
}

/** "২৫টি নতুন · ২টি নতুন সংস্করণ" — only the parts that are not zero. */
export function countsLine(t: Dict, lang: Lang, c: ImportCountsDTO): string {
  const n = (k: ImportRowAction) => c.byAction[k] ?? 0;
  const parts = [
    n('CREATE') > 0 && fmt(t.imports.counts.created, { n: formatCount(n('CREATE'), lang) }),
    n('NEW_VERSION') > 0 &&
      fmt(t.imports.counts.versions, { n: formatCount(n('NEW_VERSION'), lang) }),
    n('ERROR') > 0 && fmt(t.imports.counts.errors, { n: formatCount(n('ERROR'), lang) }),
    n('HELD_DUPLICATE') > 0 &&
      fmt(t.imports.counts.held, { n: formatCount(n('HELD_DUPLICATE'), lang) }),
  ].filter((x): x is string => typeof x === 'string');
  return parts.length > 0 ? parts.join(' · ') : t.imports.counts.none;
}

/** Fixed zone, so a screenshot is the same on every machine and the team always sees Dhaka time. */
export function formatWhen(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Dhaka',
  }).format(new Date(iso));
}

export function ProgressBar({
  done,
  total,
  label,
}: {
  done: number;
  total: number;
  label: string;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className="h-2 w-full overflow-hidden rounded-pill bg-track"
    >
      <div className="h-full rounded-pill bg-brand" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Plain-language headline for a message: our own wording when we know the code, the server's text otherwise. */
export function msgTitle(t: Dict, m: { code: string; message: string }): string {
  return (t.imports.codes as Record<string, string>)[m.code] ?? m.message;
}

/** Copy for a failed action or upload, by its code. */
export function actionError(t: Dict, code: string): string {
  return (t.imports.actionErrors as Record<string, string>)[code] ?? t.imports.actionErrors.generic;
}

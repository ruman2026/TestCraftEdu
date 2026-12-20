import type { Dict } from '@/i18n';
import type { NodeStatus } from '@/dto/admin/academic';
import { CheckCircleIcon, EyeOffIcon, XOctagonIcon } from '@/components/ui/icons';
import { cn } from '@/components/ui/cn';

const LOOK: Record<NodeStatus, { box: string; Icon: typeof CheckCircleIcon }> = {
  ACTIVE: { box: 'bg-success-tint text-success-text', Icon: CheckCircleIcon },
  HIDDEN: { box: 'bg-warning-tint text-warning-text', Icon: EyeOffIcon },
  ARCHIVED: { box: 'bg-tint text-ink-muted', Icon: XOctagonIcon },
};

/** Status is icon + word, never colour alone (DESIGN_SYSTEM §2.3). */
export function StatusBadge({ t, status }: { t: Dict; status: NodeStatus }) {
  const { box, Icon } = LOOK[status];
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-caption', box)}
    >
      <Icon size={14} />
      {t.academic.status[status]}
    </span>
  );
}

export const statusOptions = (t: Dict): { value: NodeStatus; label: string }[] => [
  { value: 'ACTIVE', label: t.academic.status.ACTIVE },
  { value: 'HIDDEN', label: t.academic.status.HIDDEN },
  { value: 'ARCHIVED', label: t.academic.status.ARCHIVED },
];

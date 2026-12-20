import type { ReactNode } from 'react';
import { cn } from './cn';
import { AlertTriangleIcon, CheckCircleIcon, InfoIcon, WifiOffIcon, XOctagonIcon } from './icons';

export type BannerTone = 'info' | 'success' | 'warning' | 'error' | 'offline';

const TONE: Record<BannerTone, { box: string; icon: string; Icon: typeof InfoIcon }> = {
  info: { box: 'bg-brand-tint text-ink', icon: 'text-brand', Icon: InfoIcon },
  success: {
    box: 'bg-success-tint text-success-text',
    icon: 'text-success-ui',
    Icon: CheckCircleIcon,
  },
  warning: {
    box: 'bg-warning-tint text-warning-text',
    icon: 'text-warning-ui',
    Icon: AlertTriangleIcon,
  },
  error: { box: 'bg-danger-tint text-danger-text', icon: 'text-danger-ui', Icon: XOctagonIcon },
  offline: { box: 'bg-warning-tint text-warning-text', icon: 'text-warning-ui', Icon: WifiOffIcon },
};

/** §4.2 banner: strip with icon + one sentence + optional action. Errors are announced immediately. */
export function Banner({
  tone,
  children,
  action,
}: {
  tone: BannerTone;
  children: ReactNode;
  action?: ReactNode;
}) {
  const { box, icon, Icon } = TONE[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-control px-4 py-3 text-ui', box)}
    >
      <Icon size={20} className={cn('mt-[2px] shrink-0', icon)} />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import { cn } from '@/components/ui/cn';
import { CheckIcon } from '@/components/ui/icons';

export type WizardStep = 0 | 1 | 2 | 3;

/**
 * Four steps. On a phone only the current label shows ("ধাপ ২/৪"); from tablet up all four read out.
 * The current step is announced with aria-current, finished steps carry a tick (not colour alone).
 */
export function Stepper({ t, lang, current }: { t: Dict; lang: Lang; current: WizardStep }) {
  const labels = [
    t.imports.steps.file,
    t.imports.steps.check,
    t.imports.steps.review,
    t.imports.steps.save,
  ];
  return (
    <nav aria-label={t.imports.steps.aria} className="flex flex-col gap-2">
      <p className="text-caption text-ink-muted tablet:sr-only">
        {fmt(t.imports.steps.step, {
          n: formatCount(current + 1, lang),
          total: formatCount(labels.length, lang),
        })}
      </p>
      <ol className="flex items-center gap-2">
        {labels.map((label, i) => {
          const done = i < current;
          const here = i === current;
          return (
            <li
              key={label}
              aria-current={here ? 'step' : undefined}
              className={cn('flex items-center gap-2', i < labels.length - 1 && 'flex-1')}
            >
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-pill text-caption',
                  here && 'bg-brand text-on-brand',
                  done && 'bg-brand-tint text-brand',
                  !here && !done && 'border border-control text-ink-muted',
                )}
              >
                {done ? (
                  <CheckIcon size={14} />
                ) : (
                  <span className="num">{formatCount(i + 1, lang)}</span>
                )}
              </span>
              <span
                className={cn(
                  'text-ui whitespace-nowrap',
                  here ? 'text-ink' : 'hidden text-ink-muted tablet:inline',
                )}
              >
                {label}
              </span>
              {i < labels.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn('h-px flex-1 bg-hairline', done && 'bg-brand')}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

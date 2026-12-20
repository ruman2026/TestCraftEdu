import { useId, type SelectHTMLAttributes } from 'react';
import { cn } from './cn';
import { ChevronDownIcon } from './icons';

/** §4.2 select: native element (best on budget phones), label above, 48 px. */
export function SelectField({
  label,
  hideLabel,
  options,
  className,
  ...rest
}: {
  label: string;
  /** Visually hidden label for dense rows (still announced). */
  hideLabel?: boolean;
  options: readonly { value: string; label: string }[];
  className?: string;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className' | 'id' | 'children'>) {
  const id = useId();
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-ui text-ink'}>
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          {...rest}
          className="h-12 w-full appearance-none rounded-control border-[1.5px] border-control bg-surface ps-3 pe-10 text-ui text-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon
          size={18}
          className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-ink-muted"
        />
      </div>
    </div>
  );
}

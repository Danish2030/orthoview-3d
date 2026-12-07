import { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from './cn';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string = string> {
  id?: string;
  label: string;
  hideLabel?: boolean;
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  containerClassName?: string;
}

export function Select<T extends string = string>({
  id: providedId,
  label,
  hideLabel = false,
  value,
  onChange,
  options,
  disabled = false,
  size = 'sm',
  className,
  containerClassName,
}: SelectProps<T>) {
  const generatedId = useId();
  const selectId = providedId || generatedId;

  return (
    <div className={cn('flex flex-col gap-1', containerClassName)}>
      <label
        htmlFor={selectId}
        className={
          hideLabel
            ? 'sr-only'
            : 'text-[11px] font-semibold tracking-wide text-[var(--ink-secondary)]'
        }
      >
        {label}
      </label>
      <div className="relative">
        <select
          id={selectId}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value as T)}
          className={cn(
            'w-full appearance-none rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-primary)] pr-8 transition-colors vd-focus-ring cursor-pointer disabled:opacity-50 disabled:pointer-events-none',
            size === 'sm' ? 'h-8 pl-2.5 text-[12px]' : 'h-9 pl-3 text-[13px]',
            className
          )}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="w-3.5 h-3.5 text-[var(--ink-muted)] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
        />
      </div>
    </div>
  );
}

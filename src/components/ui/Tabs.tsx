import React, { useRef } from 'react';
import { cn } from './cn';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
  disabled?: boolean;
}

export interface TabsProps<T extends string = string> {
  items: TabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  variant?: 'pill' | 'underline';
  size?: 'sm' | 'md';
  className?: string;
}

export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  variant = 'pill',
  size = 'sm',
  className,
}: TabsProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const enabledIndexes = items
      .map((item, idx) => (item.disabled ? -1 : idx))
      .filter((idx) => idx !== -1);
    if (enabledIndexes.length === 0) return;

    const currentIdx = items.findIndex((item) => item.id === value);
    const pos = Math.max(0, enabledIndexes.indexOf(currentIdx));
    let targetIdx: number | null = null;

    if (e.key === 'ArrowRight') {
      targetIdx = enabledIndexes[(pos + 1) % enabledIndexes.length];
    } else if (e.key === 'ArrowLeft') {
      targetIdx = enabledIndexes[(pos - 1 + enabledIndexes.length) % enabledIndexes.length];
    } else if (e.key === 'Home') {
      targetIdx = enabledIndexes[0];
    } else if (e.key === 'End') {
      targetIdx = enabledIndexes[enabledIndexes.length - 1];
    }

    if (targetIdx !== null) {
      e.preventDefault();
      const target = items[targetIdx];
      onChange(target.id);
      refs.current[targetIdx]?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        variant === 'pill'
          ? 'inline-flex items-center gap-1 p-1 rounded-[var(--radius-md)] bg-[var(--surface-sunken)] border border-[var(--border-subtle)]'
          : 'flex items-center gap-2 border-b border-[var(--border-subtle)]',
        className
      )}
    >
      {items.map((item, idx) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            onKeyDown={handleTabKeyDown}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 font-semibold transition-colors cursor-pointer vd-focus-ring disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap',
              size === 'sm' ? 'h-7 px-2.5 text-[11px]' : 'h-8 px-3 text-[12px]',
              variant === 'pill'
                ? cn(
                    'rounded-[var(--radius-sm)]',
                    selected
                      ? 'bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-sm)] border border-[var(--border-subtle)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  )
                : cn(
                    'border-b-2 -mb-px pb-1.5',
                    selected
                      ? 'border-[var(--accent-ink)] text-[var(--ink-primary)]'
                      : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  )
            )}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span className="px-1.5 py-0.25 rounded-full text-[10px] font-mono bg-[var(--surface-sunken)] text-[var(--ink-secondary)]">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

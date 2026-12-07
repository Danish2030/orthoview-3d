import React from 'react';
import { cn } from './cn';

export type BadgeTone = 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  size?: BadgeSize;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--surface-sunken)] text-[var(--ink-secondary)] border-[var(--border-subtle)]',
  accent: 'bg-[var(--accent-soft)] text-[var(--accent-ink)] border-[var(--accent-hex)]/30',
  info: 'bg-[var(--tone-info-bg)] text-[var(--tone-info-ink)] border-[var(--tone-info-border)]',
  success:
    'bg-[var(--tone-success-bg)] text-[var(--tone-success-ink)] border-[var(--tone-success-border)]',
  warning:
    'bg-[var(--tone-warning-bg)] text-[var(--tone-warning-ink)] border-[var(--tone-warning-border)]',
  danger:
    'bg-[var(--tone-danger-bg)] text-[var(--tone-danger-ink)] border-[var(--tone-danger-border)]',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-[10px] leading-4 gap-1',
  md: 'px-2.5 py-0.5 text-[11px] leading-4 gap-1.5',
};

export const Badge: React.FC<BadgeProps> = ({
  tone = 'neutral',
  size = 'sm',
  className,
  children,
  ...rest
}) => (
  <span
    className={cn(
      'inline-flex items-center rounded-full border font-semibold whitespace-nowrap select-none',
      TONE_CLASSES[tone],
      SIZE_CLASSES[size],
      className
    )}
    {...rest}
  >
    {children}
  </span>
);

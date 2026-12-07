import React from 'react';
import { cn } from './cn';
import { KeyboardShortcutHint } from './KeyboardShortcutHint';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'accent';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export const BUTTON_BASE =
  'inline-flex items-center justify-center font-semibold transition-colors cursor-pointer select-none vd-focus-ring disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap';

export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--ink-primary)] text-[var(--surface-card)] hover:opacity-90 border border-transparent shadow-[var(--shadow-sm)]',
  accent:
    'bg-[var(--accent-hex)] text-[var(--accent-on)] hover:opacity-95 border border-transparent shadow-[var(--shadow-sm)]',
  secondary:
    'bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:bg-[var(--surface-hover)] border border-[var(--border-subtle)]',
  outline:
    'bg-transparent text-[var(--ink-primary)] hover:bg-[var(--surface-hover)] border border-[var(--border-strong)]',
  ghost:
    'bg-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-hover)] border border-transparent',
  danger:
    'bg-[var(--tone-danger-bg)] text-[var(--tone-danger-ink)] hover:brightness-95 border border-[var(--tone-danger-border)]',
};

export const BUTTON_SIZES: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-[11px] rounded-[var(--radius-sm)] gap-1',
  sm: 'h-8 px-3 text-[12px] rounded-[var(--radius-md)] gap-1.5',
  md: 'h-9 px-3.5 text-[13px] rounded-[var(--radius-md)] gap-2',
  lg: 'h-10 px-4.5 text-[14px] rounded-[var(--radius-lg)] gap-2',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  shortcut?: string | string[];
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'secondary',
      size = 'sm',
      loading = false,
      leftIcon,
      rightIcon,
      shortcut,
      type = 'button',
      disabled,
      className,
      children,
      ...rest
    },
    ref
  ) => (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className)}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="w-3.5 h-3.5 rounded-full border-2 border-current/25 border-t-current animate-spin"
        />
      ) : (
        leftIcon
      )}
      <span>{children}</span>
      {rightIcon}
      {shortcut && <KeyboardShortcutHint keys={shortcut} className="ml-0.5 opacity-85" />}
    </button>
  )
);

Button.displayName = 'Button';

import React from 'react';
import { BUTTON_BASE, BUTTON_VARIANTS, ButtonSize, ButtonVariant } from './Button';
import { cn } from './cn';

const ICON_SIZES: Record<ButtonSize, string> = {
  xs: 'w-7 h-7 rounded-[var(--radius-sm)]',
  sm: 'w-8 h-8 rounded-[var(--radius-md)]',
  md: 'w-9 h-9 rounded-[var(--radius-md)]',
  lg: 'w-10 h-10 rounded-[var(--radius-lg)]',
};

export interface IconButtonProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label'
> {
  'aria-label': string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  active?: boolean;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      variant = 'ghost',
      size = 'sm',
      active = false,
      type = 'button',
      className,
      children,
      ...rest
    },
    ref
  ) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        BUTTON_BASE,
        BUTTON_VARIANTS[variant],
        ICON_SIZES[size],
        active && 'bg-[var(--accent-soft)] text-[var(--accent-ink)] border-[var(--accent-hex)]/40',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  )
);

IconButton.displayName = 'IconButton';

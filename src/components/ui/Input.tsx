import React, { useId } from 'react';
import { cn } from './cn';

export interface InputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'size' | 'prefix'
> {
  label?: string;
  hideLabel?: boolean;
  error?: string;
  hint?: string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  inputSize?: 'sm' | 'md';
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      id: providedId,
      label,
      hideLabel = false,
      error,
      hint,
      prefix,
      suffix,
      inputSize = 'sm',
      containerClassName,
      className,
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = providedId || generatedId;
    const messageId = `${inputId}-msg`;
    const hasMessage = Boolean(error || hint);

    return (
      <div className={cn('flex flex-col gap-1', containerClassName)}>
        {label && (
          <label
            htmlFor={inputId}
            className={
              hideLabel
                ? 'sr-only'
                : 'text-[11px] font-semibold tracking-wide text-[var(--ink-secondary)]'
            }
          >
            {label}
          </label>
        )}
        <div
          className={cn(
            'flex items-center gap-1.5 rounded-[var(--radius-md)] border bg-[var(--surface-card)] text-[var(--ink-primary)] transition-colors focus-within:ring-2 focus-within:ring-[var(--focus-ring-color)]',
            error ? 'border-[var(--tone-danger-border)]' : 'border-[var(--border-subtle)]',
            inputSize === 'sm' ? 'h-8 px-2.5 text-[12px]' : 'h-9 px-3 text-[13px]'
          )}
        >
          {prefix && <span className="text-[var(--ink-muted)] shrink-0 select-none">{prefix}</span>}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={error ? true : undefined}
            aria-describedby={hasMessage ? messageId : undefined}
            className={cn(
              'w-full min-w-0 bg-transparent text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none',
              className
            )}
            {...rest}
          />
          {suffix && (
            <span className="text-[var(--ink-muted)] shrink-0 select-none text-[11px] font-mono">
              {suffix}
            </span>
          )}
        </div>
        {error ? (
          <p
            id={messageId}
            role="alert"
            className="text-[11px] font-medium text-[var(--tone-danger-ink)]"
          >
            {error}
          </p>
        ) : hint ? (
          <p id={messageId} className="text-[11px] text-[var(--ink-muted)]">
            {hint}
          </p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';

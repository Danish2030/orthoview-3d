import React from 'react';
import { cn } from './cn';

export interface StatusBarProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

export const StatusBar: React.FC<StatusBarProps> = ({ className, children, ...rest }) => (
  <div
    role="status"
    aria-live="polite"
    className={cn(
      'h-7 px-3 border-t border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[11px] font-mono text-[var(--ink-secondary)] flex items-center justify-between gap-3 select-none',
      className
    )}
    {...rest}
  >
    {children}
  </div>
);

export const StatusBarItem: React.FC<{
  label?: string;
  value: React.ReactNode;
  className?: string;
}> = ({ label, value, className }) => (
  <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
    {label && <span className="text-[var(--ink-muted)]">{label}</span>}
    <span className="font-semibold text-[var(--ink-primary)] vd-num-tabular">{value}</span>
  </span>
);

export const StatusBarDivider: React.FC = () => (
  <span aria-hidden="true" className="w-px h-3.5 bg-[var(--border-subtle)] shrink-0" />
);

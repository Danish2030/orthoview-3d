import React from 'react';
import { cn } from './cn';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className,
}) => (
  <div
    className={cn(
      'rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-panel)] p-6 text-center flex flex-col items-center justify-center gap-2',
      className
    )}
  >
    {icon && (
      <div className="w-10 h-10 rounded-[var(--radius-md)] bg-[var(--surface-card)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-secondary)]">
        {icon}
      </div>
    )}
    <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">{title}</h3>
    <p className="text-[12px] text-[var(--ink-muted)] max-w-sm leading-relaxed">{description}</p>
    {action && <div className="mt-2">{action}</div>}
  </div>
);

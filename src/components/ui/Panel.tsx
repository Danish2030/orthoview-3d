import React from 'react';
import { cn } from './cn';

export interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  surface?: 'panel' | 'card' | 'sunken';
}

const SURFACE_CLASSES: Record<NonNullable<PanelProps['surface']>, string> = {
  panel: 'bg-[var(--surface-panel)]',
  card: 'bg-[var(--surface-card)] shadow-[var(--shadow-sm)]',
  sunken: 'bg-[var(--surface-sunken)]',
};

export const Panel: React.FC<PanelProps> = ({ surface = 'card', className, children, ...rest }) => (
  <section
    className={cn(
      'rounded-[var(--radius-lg)] border border-[var(--border-subtle)] text-[var(--ink-primary)] overflow-hidden',
      SURFACE_CLASSES[surface],
      className
    )}
    {...rest}
  >
    {children}
  </section>
);

export interface PanelHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  className?: string;
}

export const PanelHeader: React.FC<PanelHeaderProps> = ({
  title,
  subtitle,
  actions,
  className,
}) => (
  <div
    className={cn(
      'flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[var(--border-subtle)]',
      className
    )}
  >
    <div className="min-w-0">
      <h3 className="text-[12px] font-bold text-[var(--ink-primary)] truncate">{title}</h3>
      {subtitle && (
        <p className="text-[11px] text-[var(--ink-muted)] truncate mt-0.5">{subtitle}</p>
      )}
    </div>
    {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
  </div>
);

export interface PanelSectionProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
}

export const PanelSection: React.FC<PanelSectionProps> = ({
  title,
  className,
  children,
  ...rest
}) => (
  <div className={cn('px-3.5 py-3 space-y-2.5', className)} {...rest}>
    {title && (
      <div className="text-[10px] font-mono uppercase tracking-[0.12em] font-semibold text-[var(--ink-muted)]">
        {title}
      </div>
    )}
    {children}
  </div>
);

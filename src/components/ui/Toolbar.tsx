import React from 'react';
import { cn } from './cn';

export interface ToolbarProps extends React.HTMLAttributes<HTMLDivElement> {
  'aria-label': string;
  orientation?: 'horizontal' | 'vertical';
}

export const Toolbar: React.FC<ToolbarProps> = ({
  orientation = 'horizontal',
  className,
  children,
  ...rest
}) => (
  <div
    role="toolbar"
    aria-orientation={orientation}
    className={cn(
      'inline-flex items-center gap-1 p-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] shadow-[var(--shadow-sm)]',
      orientation === 'vertical' ? 'flex-col' : 'flex-row flex-wrap',
      className
    )}
    {...rest}
  >
    {children}
  </div>
);

export const ToolbarSeparator: React.FC<{ orientation?: 'horizontal' | 'vertical' }> = ({
  orientation = 'vertical',
}) => (
  <span
    role="separator"
    aria-orientation={orientation}
    className={cn(
      'bg-[var(--border-subtle)] shrink-0',
      orientation === 'vertical' ? 'w-px h-4 mx-0.5' : 'h-px w-4 my-0.5'
    )}
  />
);

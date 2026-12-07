import React, { useId, useState } from 'react';
import { cn } from './cn';
import { KeyboardShortcutHint } from './KeyboardShortcutHint';

export interface TooltipProps {
  content: string;
  shortcut?: string | string[];
  side?: 'top' | 'bottom';
  children: React.ReactNode;
  className?: string;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  shortcut,
  side = 'top',
  children,
  className,
}) => {
  const [visible, setVisible] = useState(false);
  const tooltipId = useId();

  return (
    <span
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocusCapture={() => setVisible(true)}
      onBlurCapture={() => setVisible(false)}
      aria-describedby={visible ? tooltipId : undefined}
    >
      {children}
      {visible && (
        <span
          id={tooltipId}
          role="tooltip"
          className={cn(
            'pointer-events-none absolute left-1/2 -translate-x-1/2 z-[var(--z-tooltip)] whitespace-nowrap rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--ink-primary)] text-[var(--surface-card)] px-2 py-1 text-[11px] font-medium shadow-[var(--shadow-md)] inline-flex items-center gap-1.5',
            side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          )}
        >
          <span>{content}</span>
          {shortcut && <KeyboardShortcutHint keys={shortcut} />}
        </span>
      )}
    </span>
  );
};

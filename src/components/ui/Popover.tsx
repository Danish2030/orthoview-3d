import React, { useEffect, useId, useRef, useState } from 'react';
import { cn } from './cn';

export interface PopoverProps {
  trigger: (props: {
    'aria-expanded': boolean;
    'aria-controls': string;
    onClick: () => void;
  }) => React.ReactNode;
  align?: 'left' | 'right';
  className?: string;
  children: React.ReactNode;
}

export const Popover: React.FC<PopoverProps> = ({
  trigger,
  align = 'right',
  className,
  children,
}) => {
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn('relative inline-block', className)}>
      {trigger({
        'aria-expanded': open,
        'aria-controls': popoverId,
        onClick: () => setOpen((prev) => !prev),
      })}
      {open && (
        <div
          id={popoverId}
          className={cn(
            'absolute top-full mt-2 z-[var(--z-popover)] min-w-[220px] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-lg)] p-3',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
};

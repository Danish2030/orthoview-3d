import React, { useEffect, useId, useRef, useState } from 'react';
import { cn } from './cn';
import { KeyboardShortcutHint } from './KeyboardShortcutHint';

export interface DropdownItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string | string[];
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface DropdownProps {
  trigger: (props: {
    'aria-expanded': boolean;
    'aria-haspopup': 'menu';
    'aria-controls': string;
    onClick: () => void;
  }) => React.ReactNode;
  items: DropdownItem[];
  align?: 'left' | 'right';
  className?: string;
}

export const Dropdown: React.FC<DropdownProps> = ({
  trigger,
  items,
  align = 'left',
  className,
}) => {
  const [open, setOpen] = useState(false);
  const menuId = useId();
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
        'aria-haspopup': 'menu',
        'aria-controls': menuId,
        onClick: () => setOpen((prev) => !prev),
      })}
      {open && (
        <div
          id={menuId}
          role="menu"
          className={cn(
            'absolute top-full mt-1.5 min-w-[200px] z-[var(--z-popover)] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-lg)] p-1',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={cn(
                'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-left text-[12px] font-medium transition-colors cursor-pointer vd-focus-ring disabled:opacity-45 disabled:pointer-events-none',
                item.danger
                  ? 'text-[var(--tone-danger-ink)] hover:bg-[var(--tone-danger-bg)]'
                  : 'text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]'
              )}
            >
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {item.shortcut && <KeyboardShortcutHint keys={item.shortcut} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

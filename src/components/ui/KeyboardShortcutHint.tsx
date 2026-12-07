import React from 'react';
import { cn } from './cn';

export interface KeyboardShortcutHintProps {
  keys: string | string[];
  className?: string;
}

export const KeyboardShortcutHint: React.FC<KeyboardShortcutHintProps> = ({ keys, className }) => {
  const parts = Array.isArray(keys) ? keys : keys.split('+').map((s) => s.trim());

  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 font-mono text-[10px] leading-none text-[var(--ink-muted)]',
        className
      )}
    >
      {parts.map((key, idx) => (
        <kbd
          key={`${key}-${idx}`}
          className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-[var(--radius-xs)] bg-[var(--surface-sunken)] text-[var(--ink-primary)] border border-[var(--border-subtle)] font-mono text-[10px] font-semibold"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
};

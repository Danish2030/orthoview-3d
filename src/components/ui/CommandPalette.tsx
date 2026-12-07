import React, { useId, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { IconButton } from './IconButton';
import { KeyboardShortcutHint } from './KeyboardShortcutHint';
import { cn } from './cn';

export interface CommandPaletteItem {
  id: string;
  label: string;
  category?: string;
  keywords?: string[];
  icon?: React.ReactNode;
  shortcut?: string | string[];
  onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: CommandPaletteItem[];
  placeholder?: string;
  title?: string;
}

const CommandPaletteInner: React.FC<Omit<CommandPaletteProps, 'open'>> = ({
  onClose,
  items,
  placeholder = 'Type a command or search...',
  title = 'Command Palette',
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useFocusTrap<HTMLDivElement>(true, onClose, inputRef);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const hay = [item.label, item.category ?? '', ...(item.keywords ?? [])]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, query]);

  const clampedIndex = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : 0;

  return (
    <div className="fixed inset-0 z-[var(--z-command)] flex items-start justify-center pt-[12vh] px-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Dismiss command palette overlay"
        onClick={onClose}
        className="fixed inset-0 bg-[var(--surface-overlay)] backdrop-blur-sm border-0 cursor-default"
      />
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative z-10 w-full max-w-lg rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-lg)] overflow-hidden"
      >
        <h2 id={titleId} className="sr-only">
          {title}
        </h2>
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-[var(--border-subtle)]">
          <Search aria-hidden="true" className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            aria-label="Filter commands"
            placeholder={placeholder}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && filtered.length > 0) {
                e.preventDefault();
                setActiveIndex((prev) => (prev + 1) % filtered.length);
              } else if (e.key === 'ArrowUp' && filtered.length > 0) {
                e.preventDefault();
                setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
              } else if (e.key === 'Enter' && filtered[clampedIndex]) {
                e.preventDefault();
                const chosen = filtered[clampedIndex];
                onClose();
                chosen.onSelect();
              }
            }}
            className="w-full bg-transparent text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <IconButton aria-label={`Close ${title}`} onClick={onClose} size="xs" variant="ghost">
            <X className="w-3.5 h-3.5" />
          </IconButton>
        </div>

        <ul
          role="listbox"
          aria-label="Matching commands"
          className="max-h-72 overflow-y-auto p-1.5 space-y-0.5"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-[12px] text-[var(--ink-muted)]">
              No matching commands found.
            </li>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === clampedIndex;
              return (
                <li key={item.id} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onClose();
                      item.onSelect();
                    }}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-md)] text-left text-[12px] cursor-pointer transition-colors vd-focus-ring',
                      selected
                        ? 'bg-[var(--accent-soft)] text-[var(--ink-primary)]'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)]'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {item.icon}
                      <span className="font-semibold text-[var(--ink-primary)] truncate">
                        {item.label}
                      </span>
                      {item.category && (
                        <span className="text-[10px] font-mono text-[var(--ink-muted)]">
                          {item.category}
                        </span>
                      )}
                    </span>
                    {item.shortcut && <KeyboardShortcutHint keys={item.shortcut} />}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
};

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, ...rest }) => {
  if (!open) return null;
  return <CommandPaletteInner {...rest} />;
};

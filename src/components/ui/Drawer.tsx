import React, { useId } from 'react';
import { X } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { IconButton } from './IconButton';
import { cn } from './cn';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: 'left' | 'right';
  widthClassName?: string;
  children: React.ReactNode;
}

export const Drawer: React.FC<DrawerProps> = ({
  open,
  onClose,
  title,
  side = 'left',
  widthClassName = 'w-80 max-w-[90vw]',
  children,
}) => {
  const titleId = useId();
  const ref = useFocusTrap<HTMLDivElement>(open, onClose);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[var(--z-drawer)] flex">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Dismiss drawer overlay"
        onClick={onClose}
        className="fixed inset-0 bg-[var(--surface-overlay)] backdrop-blur-[2px] border-0 cursor-default"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'relative z-10 h-full bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-subtle)] shadow-[var(--shadow-lg)] flex flex-col',
          side === 'right' ? 'ml-auto border-l' : 'mr-auto border-r',
          widthClassName
        )}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)]">
          <h2 id={titleId} className="text-[13px] font-bold text-[var(--ink-primary)] truncate">
            {title}
          </h2>
          <IconButton aria-label={`Close ${title}`} onClick={onClose} size="xs" variant="ghost">
            <X className="w-4 h-4" />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
};

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  height?: 'auto' | 'half' | 'full';
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  height = 'half',
  children,
}) => {
  const titleId = useId();
  const ref = useFocusTrap<HTMLDivElement>(open, onClose);

  if (!open) return null;

  const heightCls =
    height === 'full' ? 'h-[88vh]' : height === 'half' ? 'max-h-[65vh]' : 'max-h-[82vh]';

  return (
    <div className="fixed inset-0 z-[var(--z-drawer)] flex items-end justify-center">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Dismiss sheet overlay"
        onClick={onClose}
        className="fixed inset-0 bg-[var(--surface-overlay)] border-0 cursor-default"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'relative z-10 w-full max-w-2xl rounded-t-[var(--radius-xl)] border-t border-x border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-lg)] flex flex-col pb-safe',
          heightCls
        )}
      >
        <div className="pt-2 pb-1 flex justify-center" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-[var(--border-strong)]" />
        </div>
        <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-[var(--border-subtle)]">
          <h2 id={titleId} className="text-[13px] font-bold text-[var(--ink-primary)] truncate">
            {title}
          </h2>
          <IconButton aria-label={`Close ${title}`} onClick={onClose} size="xs" variant="ghost">
            <X className="w-4 h-4" />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
};

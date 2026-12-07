import React, { useId } from 'react';
import { X } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { IconButton } from './IconButton';
import { cn } from './cn';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: React.ReactNode;
  initialFocusRef?: React.RefObject<HTMLElement>;
  className?: string;
  children: React.ReactNode;
}

const MODAL_SIZES: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  footer,
  initialFocusRef,
  className,
  children,
}) => {
  const titleId = useId();
  const containerRef = useFocusTrap<HTMLDivElement>(open, onClose, initialFocusRef);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 animate-fade-in">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Dismiss modal overlay"
        onClick={onClose}
        className="fixed inset-0 bg-[var(--surface-overlay)] backdrop-blur-sm border-0 cursor-default"
      />
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'relative z-10 w-full rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-lg)] overflow-hidden flex flex-col max-h-[88vh] animate-scale-in',
          MODAL_SIZES[size],
          className
        )}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--surface-panel)]">
          <div>
            <h2 id={titleId} className="text-[15px] font-bold text-[var(--ink-primary)]">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[12px] text-[var(--ink-muted)] mt-0.5 leading-snug">{subtitle}</p>
            )}
          </div>
          <IconButton aria-label={`Close ${title}`} onClick={onClose} size="sm" variant="ghost">
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--surface-panel)] flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { IconButton } from './IconButton';
import { cn } from './cn';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastProps {
  id: string;
  title: string;
  detail?: string;
  tone?: ToastTone;
  onDismiss: (id: string) => void;
}

const TONE_MAP: Record<
  ToastTone,
  {
    wrapper: string;
    icon: React.ReactNode;
  }
> = {
  info: {
    wrapper: 'border-[var(--tone-info-border)] text-[var(--ink-primary)]',
    icon: <Info aria-hidden="true" className="w-4 h-4 text-[var(--tone-info-ink)] shrink-0" />,
  },
  success: {
    wrapper: 'border-[var(--tone-success-border)] text-[var(--ink-primary)]',
    icon: (
      <CheckCircle2
        aria-hidden="true"
        className="w-4 h-4 text-[var(--tone-success-ink)] shrink-0"
      />
    ),
  },
  warning: {
    wrapper: 'border-[var(--tone-warning-border)] text-[var(--ink-primary)]',
    icon: (
      <AlertCircle aria-hidden="true" className="w-4 h-4 text-[var(--tone-warning-ink)] shrink-0" />
    ),
  },
  error: {
    wrapper: 'border-[var(--tone-danger-border)] text-[var(--ink-primary)]',
    icon: (
      <AlertCircle aria-hidden="true" className="w-4 h-4 text-[var(--tone-danger-ink)] shrink-0" />
    ),
  },
};

export const Toast: React.FC<ToastProps> = ({ id, title, detail, tone = 'info', onDismiss }) => {
  const cfg = TONE_MAP[tone];
  return (
    <div
      role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}
      className={cn(
        'pointer-events-auto flex items-start gap-2.5 rounded-[var(--radius-lg)] border bg-[var(--surface-card)] px-3 py-2.5 shadow-[var(--shadow-lg)]',
        cfg.wrapper
      )}
    >
      {cfg.icon}
      <div className="min-w-0 flex-1">
        <div className="text-[12px] font-semibold text-[var(--ink-primary)] leading-snug">
          {title}
        </div>
        {detail && (
          <div className="text-[11px] text-[var(--ink-muted)] mt-0.5 leading-snug">{detail}</div>
        )}
      </div>
      <IconButton
        aria-label="Dismiss notification"
        onClick={() => onDismiss(id)}
        size="xs"
        variant="ghost"
      >
        <X className="w-3.5 h-3.5" />
      </IconButton>
    </div>
  );
};

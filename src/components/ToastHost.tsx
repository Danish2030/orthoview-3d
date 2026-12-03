import React from 'react';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  title: string;
  detail?: string;
  tone?: 'success' | 'info' | 'warning';
}

interface ToastHostProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastHost: React.FC<ToastHostProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[80] flex flex-col gap-2 max-w-xs sm:max-w-sm pointer-events-none"
    >
      {toasts.map((t) => {
        const tone = t.tone || 'success';
        const Icon =
          tone === 'warning' ? AlertTriangle : tone === 'info' ? Info : CheckCircle2;
        const iconCls =
          tone === 'warning'
            ? 'text-amber-500'
            : tone === 'info'
              ? 'text-sky-500'
              : 'text-emerald-500';

        return (
          <div
            key={t.id}
            className="pointer-events-auto rounded-2xl glass-modal px-3.5 py-2.5 flex items-start gap-2.5 shadow-2xl animate-panel-pop"
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconCls}`} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold leading-tight">{t.title}</div>
              {t.detail && (
                <div className="text-[11px] opacity-70 mt-0.5 leading-snug">{t.detail}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="p-1 rounded-full opacity-55 hover:opacity-100 cursor-pointer shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

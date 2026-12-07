import React from 'react';
import { Toast } from './ui/Toast';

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
      className="fixed bottom-4 right-4 z-[var(--z-toast)] flex flex-col gap-2 max-w-xs sm:max-w-sm pointer-events-none"
    >
      {toasts.map((t) => (
        <Toast
          key={t.id}
          id={t.id}
          title={t.title}
          detail={t.detail}
          tone={t.tone || 'success'}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  );
};

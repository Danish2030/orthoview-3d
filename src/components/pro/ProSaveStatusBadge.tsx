import React from 'react';
import type { ProSaveStatus } from '../../hooks/useProProjectState';

interface ProSaveStatusBadgeProps {
  saveStatus?: ProSaveStatus;
  isDark: boolean;
}

const SAVE_STATUS_LABELS: Record<ProSaveStatus, { label: string; title: string }> = {
  saved: {
    label: 'Saved',
    title: 'All Pro project changes saved to local browser storage',
  },
  saving: {
    label: 'Saving...',
    title: 'Debounced autosave pending (~300 ms)',
  },
  error: {
    label: 'Save failed',
    title: 'Could not write to local browser storage (quota exceeded)',
  },
  blocked: {
    label: 'Recovery mode',
    title: 'Autosave paused to protect existing stored data until you act',
  },
  paused: {
    label: 'Manual save',
    title: 'Autosave disabled in Settings — click Save Now or re-enable Autosave',
  },
};

export const ProSaveStatusBadge: React.FC<ProSaveStatusBadgeProps> = ({
  saveStatus = 'saved',
  isDark,
}) => {
  const meta = SAVE_STATUS_LABELS[saveStatus];
  const toneClass =
    saveStatus === 'saved'
      ? isDark
        ? 'bg-emerald-950/75 border-emerald-500/40 text-emerald-200'
        : 'bg-emerald-50 border-emerald-700/35 text-emerald-900'
      : saveStatus === 'saving'
        ? isDark
          ? 'bg-sky-950/75 border-sky-500/40 text-sky-200'
          : 'bg-sky-50 border-sky-700/35 text-sky-900'
        : saveStatus === 'error'
          ? isDark
            ? 'bg-rose-950/75 border-rose-500/40 text-rose-200'
            : 'bg-rose-50 border-rose-700/35 text-rose-900'
          : isDark
            ? 'bg-amber-950/75 border-amber-500/40 text-amber-200'
            : 'bg-amber-50 border-amber-700/35 text-amber-950';

  return (
    <span
      data-testid="pro-save-status"
      aria-live="polite"
      title={meta.title}
      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-cad-mono font-semibold shrink-0 ${toneClass}`}
    >
      {meta.label}
    </span>
  );
};

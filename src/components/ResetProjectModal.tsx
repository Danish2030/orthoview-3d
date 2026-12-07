import React from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';

export interface ResetProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloadBackup: () => void;
  onConfirmReset: () => void;
}

export const ResetProjectModal: React.FC<ResetProjectModalProps> = ({
  isOpen,
  onClose,
  onDownloadBackup,
  onConfirmReset,
}) => {
  const modalRef = useFocusTrap(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-reset-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
    >
      <div
        ref={modalRef}
        className="max-w-md w-full rounded-2xl border border-amber-500/40 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 p-5 shadow-2xl space-y-3"
      >
        <h2 id="pro-reset-dialog-title" className="text-sm font-bold">
          Reset Pro Project to Defaults?
        </h2>
        <p className="text-xs opacity-85 leading-relaxed">
          Download a JSON backup of your current project and recovery snapshots first. Confirming
          will overwrite the stored Pro project with default starter rooms and settings.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onDownloadBackup}
            className="px-3.5 py-1.5 rounded-full bg-amber-700 text-white text-xs font-semibold cursor-pointer hover:bg-amber-800"
          >
            Download Backup JSON
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirmReset();
              onClose();
            }}
            className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white text-xs font-semibold cursor-pointer hover:bg-rose-700"
          >
            Confirm Reset Project
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-full border border-current/25 text-xs font-semibold cursor-pointer hover:bg-current/10"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

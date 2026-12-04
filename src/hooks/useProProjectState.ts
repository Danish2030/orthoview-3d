import { useCallback, useEffect } from 'react';
import { DEFAULT_PRO_PROJECT, ProProjectState, sanitizeProProject } from '../types/pro';
import { useHistory } from './useHistory';
import { readStorageJson, STORAGE_KEYS, writeStorageJson } from '../utils/storage';

export function useProProjectState(onQuotaExceeded?: (key: string) => void) {
  const proHistory = useHistory<ProProjectState>(
    () =>
      readStorageJson<ProProjectState>(STORAGE_KEYS.PRO_PROJECT, DEFAULT_PRO_PROJECT, {
        validate: sanitizeProProject,
      }),
    { limit: 40 }
  );

  const proProject = proHistory.present;

  useEffect(() => {
    writeStorageJson(STORAGE_KEYS.PRO_PROJECT, proProject, { onQuotaExceeded });
  }, [proProject, onQuotaExceeded]);

  const resetProProject = useCallback(() => {
    proHistory.set(DEFAULT_PRO_PROJECT);
    writeStorageJson(STORAGE_KEYS.PRO_PROJECT, DEFAULT_PRO_PROJECT, { onQuotaExceeded });
  }, [proHistory, onQuotaExceeded]);

  return {
    proProject,
    canUndo: proHistory.canUndo,
    canRedo: proHistory.canRedo,
    updateProProject: proHistory.set,
    undoPro: proHistory.undo,
    redoPro: proHistory.redo,
    resetProProject,
  };
}

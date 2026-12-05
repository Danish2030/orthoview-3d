import { useCallback, useEffect, useMemo, useState } from 'react';
import { DEFAULT_PRO_PROJECT, ProProjectState } from '../types/pro';
import { useHistory } from './useHistory';
import { LocalStorageProjectStore } from '../services/providers';

export function useProProjectState(onQuotaExceeded?: (key: string) => void) {
  const store = useMemo(() => new LocalStorageProjectStore({ onQuotaExceeded }), [onQuotaExceeded]);
  const [futureSchemaVersion, setFutureSchemaVersion] = useState<number | null>(() => {
    const status = store.inspectProProjectSchema();
    return status.status === 'future' ? status.schemaVersion : null;
  });

  const proHistory = useHistory<ProProjectState>(() => store.loadProProject(DEFAULT_PRO_PROJECT), {
    limit: 40,
  });

  const proProject = proHistory.present;

  useEffect(() => {
    if (futureSchemaVersion !== null) return;
    store.saveProProject(proProject);
  }, [store, proProject, futureSchemaVersion]);

  const resetProProject = useCallback(() => {
    setFutureSchemaVersion(null);
    proHistory.set(DEFAULT_PRO_PROJECT);
    store.saveProProject(DEFAULT_PRO_PROJECT);
  }, [proHistory, store]);

  return {
    proProject,
    futureSchemaVersion,
    canUndo: proHistory.canUndo,
    canRedo: proHistory.canRedo,
    updateProProject: proHistory.set,
    undoPro: proHistory.undo,
    redoPro: proHistory.redo,
    resetProProject,
  };
}

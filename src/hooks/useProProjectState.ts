import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_PRO_PROJECT, ProProjectState } from '../types/pro';
import { HistoryUpdateOptions, useHistory } from './useHistory';
import { LocalStorageProjectStore } from '../services/providers';

export type ProSaveStatus = 'saved' | 'saving' | 'error' | 'blocked' | 'paused';

export type ProStorageRecoveryIssue =
  { kind: 'future'; schemaVersion: number } | { kind: 'corrupt' };

export const PRO_AUTOSAVE_DEBOUNCE_MS = 300;

export interface UseProProjectStateOptions {
  autosaveEnabled?: boolean;
}

export function useProProjectState(
  onQuotaExceeded?: (key: string) => void,
  options?: UseProProjectStateOptions
) {
  const autosaveEnabled = options?.autosaveEnabled ?? true;
  const store = useMemo(() => new LocalStorageProjectStore({ onQuotaExceeded }), [onQuotaExceeded]);

  const [storageRecoveryIssue, setStorageRecoveryIssue] = useState<ProStorageRecoveryIssue | null>(
    () => {
      const status = store.inspectProProjectSchema();
      if (status.status === 'future' && status.schemaVersion !== null) {
        return { kind: 'future', schemaVersion: status.schemaVersion };
      }
      if (status.status === 'corrupt') {
        return { kind: 'corrupt' };
      }
      return null;
    }
  );

  const futureSchemaVersion =
    storageRecoveryIssue?.kind === 'future' ? storageRecoveryIssue.schemaVersion : null;
  const corruptSchemaDetected = storageRecoveryIssue?.kind === 'corrupt';

  const proHistory = useHistory<ProProjectState>(() => store.loadProProject(DEFAULT_PRO_PROJECT), {
    limit: 40,
  });

  const proProject = proHistory.present;

  const [writeStatus, setWriteStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const saveStatus: ProSaveStatus =
    storageRecoveryIssue !== null
      ? 'blocked'
      : !autosaveEnabled && writeStatus === 'saving'
        ? 'paused'
        : writeStatus;

  const recoveryIssueRef = useRef<ProStorageRecoveryIssue | null>(storageRecoveryIssue);
  const lastCommittedProjectRef = useRef<ProProjectState>(proProject);
  const pendingProjectRef = useRef<ProProjectState | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    recoveryIssueRef.current = storageRecoveryIssue;
  }, [storageRecoveryIssue]);

  const flushSave = useCallback((): boolean => {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (recoveryIssueRef.current !== null) {
      pendingProjectRef.current = null;
      return false;
    }
    const nextToSave = pendingProjectRef.current;
    if (nextToSave === null) {
      return true;
    }
    pendingProjectRef.current = null;
    const ok = store.saveProProject(nextToSave);
    if (isMountedRef.current) {
      setWriteStatus(ok ? 'saved' : 'error');
      if (ok) {
        setLastSavedAt(Date.now());
      }
    }
    return ok;
  }, [store]);

  useEffect(() => {
    if (storageRecoveryIssue !== null) {
      pendingProjectRef.current = null;
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      return;
    }

    if (proProject === lastCommittedProjectRef.current) {
      if (autosaveEnabled && pendingProjectRef.current !== null && saveTimerRef.current === null) {
        saveTimerRef.current = setTimeout(() => {
          saveTimerRef.current = null;
          flushSave();
        }, PRO_AUTOSAVE_DEBOUNCE_MS);
      }
      return;
    }
    lastCommittedProjectRef.current = proProject;
    pendingProjectRef.current = proProject;

    if (!autosaveEnabled) {
      return;
    }

    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      flushSave();
    }, PRO_AUTOSAVE_DEBOUNCE_MS);
  }, [proProject, storageRecoveryIssue, autosaveEnabled, flushSave]);

  const autosaveEnabledRef = useRef<boolean>(autosaveEnabled);
  useEffect(() => {
    autosaveEnabledRef.current = autosaveEnabled;
  }, [autosaveEnabled]);

  useEffect(() => {
    const handlePageHide = () => {
      if (autosaveEnabledRef.current) {
        flushSave();
      }
    };
    const handleVisibilityChange = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden' &&
        autosaveEnabledRef.current
      ) {
        flushSave();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', handlePageHide);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', handlePageHide);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [flushSave]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, []);

  const updateProProject = useCallback(
    (
      next: ProProjectState | ((curr: ProProjectState) => ProProjectState),
      options?: HistoryUpdateOptions
    ) => {
      proHistory.set(next, options);
      if (recoveryIssueRef.current === null) {
        setWriteStatus('saving');
      }
    },
    [proHistory]
  );

  const undoPro = useCallback(() => {
    if (proHistory.canUndo) {
      proHistory.undo();
      if (recoveryIssueRef.current === null) {
        setWriteStatus('saving');
      }
    }
  }, [proHistory]);

  const redoPro = useCallback(() => {
    if (proHistory.canRedo) {
      proHistory.redo();
      if (recoveryIssueRef.current === null) {
        setWriteStatus('saving');
      }
    }
  }, [proHistory]);

  const resetProProject = useCallback(() => {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingProjectRef.current = null;
    recoveryIssueRef.current = null;
    setStorageRecoveryIssue(null);
    lastCommittedProjectRef.current = DEFAULT_PRO_PROJECT;
    proHistory.set(DEFAULT_PRO_PROJECT);
    const ok = store.saveProProject(DEFAULT_PRO_PROJECT);
    setWriteStatus(ok ? 'saved' : 'error');
    if (ok) {
      setLastSavedAt(Date.now());
    }
  }, [proHistory, store]);

  /**
   * Loads a decoded shared `#project=...` payload into the active workspace state
   * without writing over the user's persisted `localStorage` project.
   */
  const loadSharedProject = useCallback(
    (sharedProject: ProProjectState) => {
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      pendingProjectRef.current = null;
      lastCommittedProjectRef.current = sharedProject;
      proHistory.set(sharedProject);
    },
    [proHistory]
  );

  return {
    proProject,
    futureSchemaVersion,
    corruptSchemaDetected,
    storageRecoveryIssue,
    saveStatus,
    lastSavedAt,
    flushSave,
    canUndo: proHistory.canUndo,
    canRedo: proHistory.canRedo,
    updateProProject,
    undoPro,
    redoPro,
    resetProProject,
    loadSharedProject,
  };
}

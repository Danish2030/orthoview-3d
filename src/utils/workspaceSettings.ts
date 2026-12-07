import { useCallback, useEffect, useState } from 'react';
import { readStorageJson, STORAGE_KEYS, writeStorageJson } from './storage';

import type { ViewportRenderMode } from '../components/pro/ViewportRenderModeControl';

export type SnapIntervalMm = 50 | 100 | 250 | 500 | 1000;
export type ReducedMotionPref = 'system' | 'reduce' | 'full';
export type RenderQualityPref = 'auto' | 'low' | 'medium' | 'high';
export type DrawingScaleOption = '1:50' | '1:100' | '1:200' | '1:500';

export interface WorkspaceSettings {
  gridVisible: boolean;
  snapMm: SnapIntervalMm;
  autosaveEnabled: boolean;
  reducedMotion: ReducedMotionPref;
  renderQuality: RenderQualityPref;
  renderMode: ViewportRenderMode;
  drawingScale: DrawingScaleOption;
}

export const SNAP_INTERVAL_OPTIONS: readonly SnapIntervalMm[] = [50, 100, 250, 500, 1000];
export const DRAWING_SCALE_OPTIONS: readonly DrawingScaleOption[] = [
  '1:50',
  '1:100',
  '1:200',
  '1:500',
];

export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceSettings = {
  gridVisible: true,
  snapMm: 250,
  autosaveEnabled: true,
  reducedMotion: 'system',
  renderQuality: 'auto',
  renderMode: 'technical',
  drawingScale: '1:100',
};

const VALID_SNAPS = new Set<number>(SNAP_INTERVAL_OPTIONS);
const VALID_SCALES = new Set<string>(DRAWING_SCALE_OPTIONS);
const VALID_MOTION = new Set<string>(['system', 'reduce', 'full']);
const VALID_QUALITY = new Set<string>(['auto', 'low', 'medium', 'high']);
const VALID_RENDER_MODES = new Set<string>(['technical', 'shaded', 'realistic']);

/**
 * Normalizes untrusted workspace settings payloads safely without throwing.
 */
export function sanitizeWorkspaceSettings(raw: unknown): WorkspaceSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_WORKSPACE_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const snapNum =
    typeof obj.snapMm === 'number' && VALID_SNAPS.has(obj.snapMm)
      ? (obj.snapMm as SnapIntervalMm)
      : DEFAULT_WORKSPACE_SETTINGS.snapMm;
  const reducedMotion =
    typeof obj.reducedMotion === 'string' && VALID_MOTION.has(obj.reducedMotion)
      ? (obj.reducedMotion as ReducedMotionPref)
      : DEFAULT_WORKSPACE_SETTINGS.reducedMotion;
  const renderQuality =
    typeof obj.renderQuality === 'string' && VALID_QUALITY.has(obj.renderQuality)
      ? (obj.renderQuality as RenderQualityPref)
      : DEFAULT_WORKSPACE_SETTINGS.renderQuality;
  const renderMode =
    typeof obj.renderMode === 'string' && VALID_RENDER_MODES.has(obj.renderMode)
      ? (obj.renderMode as ViewportRenderMode)
      : DEFAULT_WORKSPACE_SETTINGS.renderMode;
  const drawingScale =
    typeof obj.drawingScale === 'string' && VALID_SCALES.has(obj.drawingScale)
      ? (obj.drawingScale as DrawingScaleOption)
      : DEFAULT_WORKSPACE_SETTINGS.drawingScale;

  return {
    gridVisible:
      typeof obj.gridVisible === 'boolean'
        ? obj.gridVisible
        : DEFAULT_WORKSPACE_SETTINGS.gridVisible,
    snapMm: snapNum,
    autosaveEnabled:
      typeof obj.autosaveEnabled === 'boolean'
        ? obj.autosaveEnabled
        : DEFAULT_WORKSPACE_SETTINGS.autosaveEnabled,
    reducedMotion,
    renderQuality,
    renderMode,
    drawingScale,
  };
}

/**
 * Loads persisted workspace settings with legacy/malformed safety.
 */
export function loadWorkspaceSettings(
  fallback: WorkspaceSettings = DEFAULT_WORKSPACE_SETTINGS
): WorkspaceSettings {
  return readStorageJson<WorkspaceSettings>(STORAGE_KEYS.WORKSPACE_SETTINGS, fallback, {
    validate: sanitizeWorkspaceSettings,
  });
}

/**
 * Saves workspace settings into versioned storage envelope.
 */
export function saveWorkspaceSettings(
  settings: WorkspaceSettings,
  onQuotaExceeded?: (key: string) => void
): boolean {
  return writeStorageJson(STORAGE_KEYS.WORKSPACE_SETTINGS, sanitizeWorkspaceSettings(settings), {
    wrapSchemaVersion: true,
    onQuotaExceeded,
  });
}

/**
 * Synchronizes user reduced-motion override onto `document.documentElement.dataset.motion`.
 */
export function applyReducedMotionPreference(pref: ReducedMotionPref): void {
  if (typeof document === 'undefined') return;
  if (pref === 'system') {
    delete document.documentElement.dataset.motion;
  } else {
    document.documentElement.dataset.motion = pref;
  }
}

/**
 * React hook managing persistent workspace preferences (`grid`, `snap`, `autosave`, `motion`, `quality`, `scale`).
 */
export function useWorkspaceSettings(onQuotaExceeded?: (key: string) => void) {
  const [settings, setSettings] = useState<WorkspaceSettings>(() => loadWorkspaceSettings());

  useEffect(() => {
    applyReducedMotionPreference(settings.reducedMotion);
  }, [settings.reducedMotion]);

  const updateSettings = useCallback(
    (updater: Partial<WorkspaceSettings> | ((curr: WorkspaceSettings) => WorkspaceSettings)) => {
      setSettings((prev) => {
        const nextRaw = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
        const clean = sanitizeWorkspaceSettings(nextRaw);
        saveWorkspaceSettings(clean, onQuotaExceeded);
        return clean;
      });
    },
    [onQuotaExceeded]
  );

  const resetSettings = useCallback(() => {
    const clean = { ...DEFAULT_WORKSPACE_SETTINGS };
    setSettings(clean);
    saveWorkspaceSettings(clean, onQuotaExceeded);
  }, [onQuotaExceeded]);

  return {
    settings,
    updateSettings,
    resetSettings,
  };
}

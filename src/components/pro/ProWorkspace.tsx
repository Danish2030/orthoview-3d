import React, { useCallback, useState, useEffect, lazy, Suspense, useMemo } from 'react';
import '../../styles/fonts-mono.css';
import {
  ArrowLeft,
  Layers,
  Settings,
  Download,
  Printer,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Home,
  Grid,
  TrendingUp,
  Columns,
  Cpu,
  Compass,
  FileSpreadsheet,
  FileCode,
  FileText,
  Undo2,
  Redo2,
  HelpCircle,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ProProjectState,
  ProModuleId,
  CadLayerId,
  DEFAULT_CAD_LAYERS,
  ThemeMode,
} from '../../types';
import { AccentId, ACCENT_THEMES } from '../../utils/accentTheme';
import { exportGfcSvgSheetFile, printGfcSheet } from '../../utils/browserExport';
import { exportProjectAsDxfAsync, exportBoqAsCsvAsync } from '../../utils/exportWorkerClient';
import { ErrorBoundary } from '../ErrorBoundary';
import { StudioSkeleton } from '../StudioSkeleton';
import { ToastItem } from '../ToastHost';
import { DEFAULT_PRO_PROJECT } from '../../types/pro';
import type { ProSaveStatus } from '../../hooks/useProProjectState';
import type { HistoryUpdateOptions } from '../../hooks/useHistory';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  WorkspaceSettings,
  saveWorkspaceSettings,
} from '../../utils/workspaceSettings';
import { CommandPalette } from '../ui';
import { ProSaveStatusBadge } from './ProSaveStatusBadge';
import { ProSettingsModal, ProSettingsTab } from './ProSettingsModal';
import { buildProCommandPaletteItems } from './buildProCommands';

const FloorPlanStudio = lazy(() =>
  import('./FloorPlanStudio').then((m) => ({ default: m.FloorPlanStudio }))
);
const ColumnGridStudio = lazy(() =>
  import('./ColumnGridStudio').then((m) => ({ default: m.ColumnGridStudio }))
);
const StaircaseStudio = lazy(() =>
  import('./StaircaseStudio').then((m) => ({ default: m.StaircaseStudio }))
);
const ElevationSectionStudio = lazy(() =>
  import('./ElevationSectionStudio').then((m) => ({ default: m.ElevationSectionStudio }))
);
const MepOverlayStudio = lazy(() =>
  import('./MepOverlayStudio').then((m) => ({ default: m.MepOverlayStudio }))
);
const SitePlanFarStudio = lazy(() =>
  import('./SitePlanFarStudio').then((m) => ({ default: m.SitePlanFarStudio }))
);
const BoqScheduleStudio = lazy(() =>
  import('./BoqScheduleStudio').then((m) => ({ default: m.BoqScheduleStudio }))
);

export interface ProWorkspaceProps {
  project: ProProjectState;
  onUpdateProject: (next: ProProjectState, options?: HistoryUpdateOptions) => void;
  initialModule?: ProModuleId;
  theme: ThemeMode;
  onToggleTheme: () => void;
  accentId: AccentId;
  onSelectAccent: (id: AccentId) => void;
  onBackToProDashboard: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onModuleChange?: (mod: ProModuleId) => void;
  onOpenShortcuts?: () => void;
  saveStatus?: ProSaveStatus;
  onResetProject?: () => void;
  onRequestReset?: () => void;
  onToast?: (toast: Omit<ToastItem, 'id'>) => void;
  workspaceSettings?: WorkspaceSettings;
  onUpdateWorkspaceSettings?: (updater: Partial<WorkspaceSettings>) => void;
  onResetWorkspaceSettings?: () => void;
  onFlushSave?: () => void;
  onDownloadBackup?: () => void;
  isSharedPreview?: boolean;
  onSaveSharedCopy?: () => void;
  onNavigateAcademicStudio?: () => void;
  onNavigateAcademicDashboard?: () => void;
}

const PRO_MODULE_TABS: {
  id: ProModuleId;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'floor-plan', label: 'Floor Plan', shortLabel: 'Plan', icon: Home },
  { id: 'column-grid', label: 'Column Grid', shortLabel: 'Columns', icon: Grid },
  { id: 'staircase', label: 'Staircase', shortLabel: 'Stair', icon: TrendingUp },
  { id: 'elevation-section', label: 'Section', shortLabel: 'Section', icon: Columns },
  { id: 'mep-overlay', label: 'MEP', shortLabel: 'MEP', icon: Cpu },
  { id: 'site-far', label: 'Site & FAR', shortLabel: 'Site', icon: Compass },
  { id: 'boq-schedule', label: 'BOQ', shortLabel: 'BOQ', icon: FileSpreadsheet },
];

export const ProWorkspace: React.FC<ProWorkspaceProps> = ({
  project,
  onUpdateProject,
  initialModule = 'floor-plan',
  theme,
  onToggleTheme,
  accentId,
  onSelectAccent,
  onBackToProDashboard,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onModuleChange,
  onOpenShortcuts,
  saveStatus = 'saved',
  onResetProject,
  onRequestReset,
  onToast,
  workspaceSettings: controlledSettings,
  onUpdateWorkspaceSettings,
  onResetWorkspaceSettings,
  onFlushSave,
  onDownloadBackup,
  isSharedPreview = false,
  onSaveSharedCopy,
  onNavigateAcademicStudio,
  onNavigateAcademicDashboard,
}) => {
  const isDark = theme === 'blueprint';
  const [prevInitialModule, setPrevInitialModule] = useState<ProModuleId>(initialModule);
  const [activeModule, setActiveModule] = useState<ProModuleId>(initialModule);
  const [isLayerMenuOpen, setIsLayerMenuOpen] = useState(false);
  const [settingsModal, setSettingsModal] = useState<{ open: boolean; tab: ProSettingsTab }>({
    open: false,
    tab: 'workspace',
  });
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isExportingPro, setIsExportingPro] = useState(false);
  const [localSettings, setLocalSettings] = useState<WorkspaceSettings>(DEFAULT_WORKSPACE_SETTINGS);

  const settings = controlledSettings ?? localSettings;
  const updateSettings = useCallback(
    (updater: Partial<WorkspaceSettings>) => {
      if (onUpdateWorkspaceSettings) {
        onUpdateWorkspaceSettings(updater);
      } else {
        setLocalSettings((prev) => {
          const next = { ...prev, ...updater };
          saveWorkspaceSettings(next);
          return next;
        });
      }
    },
    [onUpdateWorkspaceSettings]
  );

  if (initialModule !== prevInitialModule) {
    setPrevInitialModule(initialModule);
    setActiveModule(initialModule);
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLayerMenuOpen(false);
        setIsExportMenuOpen(false);
        setSettingsModal((prev) => (prev.open ? { ...prev, open: false } : prev));
        setIsCommandPaletteOpen(false);
        return;
      }
      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }
      if (isMod && e.key === ',') {
        e.preventDefault();
        setSettingsModal({ open: true, tab: 'workspace' });
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (!isMod && !e.altKey && e.key >= '1' && e.key <= '7') {
        const modIdx = Number(e.key) - 1;
        const tab = PRO_MODULE_TABS[modIdx];
        if (tab) {
          e.preventDefault();
          setActiveModule(tab.id);
          onModuleChange?.(tab.id);
        }
        return;
      }
      if (!isMod) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (canUndo && onUndo) {
          e.preventDefault();
          onUndo();
          onToast?.({ title: 'Undid last change', tone: 'info' });
        }
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        if (canRedo && onRedo) {
          e.preventDefault();
          onRedo();
          onToast?.({ title: 'Redid change', tone: 'info' });
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canUndo, canRedo, onUndo, onRedo, onToast, onModuleChange]);

  const activeLayers = useMemo(
    () =>
      project.activeLayerIds || [
        'A-WALL',
        'A-DOOR',
        'S-COLS',
        'E-LITE',
        'P-PIPE',
        'M-HVAC',
        'A-DIMS',
      ],
    [project.activeLayerIds]
  );

  const handleToggleLayer = (layerId: CadLayerId) => {
    const nextLayers: CadLayerId[] = activeLayers.includes(layerId)
      ? activeLayers.filter((l: CadLayerId) => l !== layerId)
      : [...activeLayers, layerId];
    onUpdateProject({ ...project, activeLayerIds: nextLayers });
  };

  const handleToggleUnit = () => {
    const nextUnit = project.unitSystem === 'metric' ? 'imperial' : 'metric';
    onUpdateProject({ ...project, unitSystem: nextUnit });
  };

  const latestRevision =
    project.gfcMeta.revisions[project.gfcMeta.revisions.length - 1]?.rev || 'R1';

  const commandPaletteItems = useMemo(
    () =>
      buildProCommandPaletteItems({
        project,
        onUpdateProject,
        theme,
        onToggleTheme,
        settings,
        onUpdateSettings: updateSettings,
        onOpenModule: (mod) => {
          setActiveModule(mod);
          onModuleChange?.(mod);
        },
        onOpenSettings: (tab = 'workspace') => setSettingsModal({ open: true, tab }),
        onOpenShortcuts,
        onBackToProHub: onBackToProDashboard,
        onNavigateAcademicStudio,
        onNavigateAcademicDashboard,
        canUndo,
        canRedo,
        onUndo: onUndo
          ? () => {
              onUndo();
              onToast?.({ title: 'Undid last change', tone: 'info' });
            }
          : undefined,
        onRedo: onRedo
          ? () => {
              onRedo();
              onToast?.({ title: 'Redid change', tone: 'info' });
            }
          : undefined,
        onExportDxf: () => {
          setIsExportingPro(true);
          exportProjectAsDxfAsync(project)
            .then(() =>
              onToast?.({
                title: 'AutoCAD .DXF exported',
                detail: `${project.name}.dxf`,
                tone: 'success',
              })
            )
            .catch((err) =>
              onToast?.({ title: 'DXF export failed', detail: String(err), tone: 'warning' })
            )
            .finally(() => setIsExportingPro(false));
        },
        onExportSvg: () => {
          exportGfcSvgSheetFile(project, activeModule);
          onToast?.({
            title: 'GFC SVG Sheet saved',
            detail: `${activeModule} (${project.gfcMeta.sheetSize})`,
            tone: 'success',
          });
        },
        onExportCsv: () => {
          setIsExportingPro(true);
          exportBoqAsCsvAsync(project)
            .then(() =>
              onToast?.({
                title: 'BOQ CSV exported',
                detail: 'Includes joinery & rates',
                tone: 'success',
              })
            )
            .catch((err) =>
              onToast?.({ title: 'BOQ export failed', detail: String(err), tone: 'warning' })
            )
            .finally(() => setIsExportingPro(false));
        },
        onPrintSheet: () => {
          printGfcSheet(project, activeModule);
          onToast?.({
            title: 'Print sheet opened',
            detail: `ISO ${project.gfcMeta.sheetSize}`,
            tone: 'info',
          });
        },
      }),
    [
      project,
      onUpdateProject,
      theme,
      onToggleTheme,
      settings,
      updateSettings,
      onModuleChange,
      onOpenShortcuts,
      onBackToProDashboard,
      onNavigateAcademicStudio,
      onNavigateAcademicDashboard,
      canUndo,
      canRedo,
      onUndo,
      onRedo,
      onToast,
      activeModule,
    ]
  );

  return (
    <div
      className={`w-screen h-screen flex flex-col overflow-hidden font-sans select-none transition-colors duration-300 ${
        isDark ? 'dark mono-canvas-dark text-[#f4f4f6]' : 'mono-canvas-light text-[#0d0d10]'
      }`}
    >
      {/* Top Header Rail (Row 1: Brand + Tools — Fits Cleanly down to 390px) */}
      <header
        className={`h-13 py-2 px-3 sm:px-5 shrink-0 flex items-center justify-between gap-2 border-b relative z-40 ${
          isDark ? 'border-white/10 bg-black/40' : 'border-black/10 bg-white/75'
        } backdrop-blur-md`}
      >
        {/* Left: Back & Project Title */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToProDashboard}
            className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-medium shrink-0 vd-focus-ring ${
              isDark ? 'hover:bg-white/10 text-white/90' : 'hover:bg-black/5 text-black/90'
            }`}
            title="Return to Pro Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="sm:hidden sr-only">Pro Hub</span>
            <span className="hidden sm:inline">Pro Hub</span>
          </button>

          <div className="h-4 w-[1px] bg-current/15 shrink-0" />

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold tracking-tight truncate max-w-[95px] sm:max-w-[220px] md:max-w-[300px]">
                {project.gfcMeta.projectTitle}
              </span>
              <ProSaveStatusBadge saveStatus={saveStatus} isDark={isDark} />
            </div>
            <span className="hidden sm:inline text-[10px] text-[var(--ink-muted)] font-cad-mono tracking-wider truncate">
              {project.gfcMeta.drawingNo} • REV {latestRevision}
            </span>
          </div>
        </div>

        {/* Right: Controls & Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Command Palette Trigger (Ctrl/Cmd+K) */}
          <button
            type="button"
            onClick={() => {
              setIsCommandPaletteOpen(true);
              setIsLayerMenuOpen(false);
              setIsExportMenuOpen(false);
            }}
            title="Command Palette (Ctrl+K)"
            className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer border vd-focus-ring ${
              isDark ? 'border-white/10 hover:bg-white/10' : 'border-black/10 hover:bg-black/5'
            }`}
          >
            <Search aria-hidden="true" className="w-3.5 h-3.5" />
            <span className="lg:hidden sr-only">Commands</span>
            <span className="hidden lg:inline text-[11px] opacity-75">Commands</span>
            <kbd
              aria-hidden="true"
              className="hidden xl:inline-block px-1 py-0.5 text-[9px] font-mono rounded border border-current/20 opacity-65"
            >
              ⌘K
            </kbd>
          </button>

          {/* Undo / Redo Controls (Ctrl+Z / Ctrl+Y) */}
          {(onUndo || onRedo) && (
            <div
              className={`hidden sm:flex items-center rounded-xl border p-0.5 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-black/10 bg-black/[0.03]'}`}
            >
              <button
                type="button"
                aria-label="Undo"
                onClick={() => {
                  if (canUndo && onUndo) {
                    onUndo();
                    onToast?.({ title: 'Undid last change', tone: 'info' });
                  }
                }}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
                className={`p-1.5 rounded-lg transition-colors ${
                  canUndo
                    ? isDark
                      ? 'hover:bg-white/10 cursor-pointer'
                      : 'hover:bg-black/10 cursor-pointer'
                    : 'opacity-30 cursor-not-allowed'
                }`}
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Redo"
                onClick={() => {
                  if (canRedo && onRedo) {
                    onRedo();
                    onToast?.({ title: 'Redid change', tone: 'info' });
                  }
                }}
                disabled={!canRedo}
                title="Redo (Ctrl+Y)"
                className={`p-1.5 rounded-lg transition-colors ${
                  canRedo
                    ? isDark
                      ? 'hover:bg-white/10 cursor-pointer'
                      : 'hover:bg-black/10 cursor-pointer'
                    : 'opacity-30 cursor-not-allowed'
                }`}
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Unit Toggle Button */}
          <button
            type="button"
            onClick={handleToggleUnit}
            className={`px-2 sm:px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-cad-mono uppercase font-semibold transition-colors cursor-pointer border ${
              project.unitSystem === 'metric'
                ? isDark
                  ? 'border-sky-500/35 bg-sky-500/15 text-sky-300'
                  : 'border-sky-600/35 bg-sky-500/15 text-sky-800'
                : isDark
                  ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                  : 'border-amber-600/35 bg-amber-500/15 text-amber-800'
            }`}
            title={`Active: ${project.unitSystem === 'metric' ? 'Metric (mm / m²)' : 'Imperial (ft-in / sq.ft)'} — Click to switch`}
          >
            <span className="sm:hidden">{project.unitSystem === 'metric' ? 'M' : 'FT'}</span>
            <span className="hidden sm:inline">
              {project.unitSystem === 'metric' ? 'METRIC' : 'IMPERIAL'}
            </span>
          </button>

          {/* CAD Layers Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsLayerMenuOpen(!isLayerMenuOpen);
                setIsExportMenuOpen(false);
                setSettingsModal((prev) => ({ ...prev, open: false }));
              }}
              className={`p-1.5 sm:p-2 rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer border vd-focus-ring ${
                isLayerMenuOpen
                  ? 'glass-pill-active'
                  : isDark
                    ? 'border-white/10 hover:bg-white/10'
                    : 'border-black/10 hover:bg-black/5'
              }`}
              title="Toggle CAD Layers"
            >
              <Layers className="w-4 h-4" />
              <span className="md:hidden sr-only">CAD Layers</span>
              <span className="hidden md:inline text-[11px] font-cad-mono tabular-nums">
                {activeLayers.length}/7
              </span>
            </button>

            {/* Layer Popover Dropdown */}
            {isLayerMenuOpen && (
              <div
                className={`absolute right-0 mt-2 w-64 rounded-2xl p-3 border shadow-2xl z-50 glass-modal ${
                  isDark ? 'border-white/15' : 'border-black/15'
                }`}
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-current/10">
                  <span className="text-xs font-semibold">AutoCAD Layers</span>
                  <span className="text-[10px] font-cad-mono opacity-50">DXF Layers</span>
                </div>
                <div className="space-y-1">
                  {DEFAULT_CAD_LAYERS.map((layer) => {
                    const isVisible = activeLayers.includes(layer.id);
                    return (
                      <button
                        key={layer.id}
                        type="button"
                        onClick={() => handleToggleLayer(layer.id)}
                        className={`w-full px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between transition-colors cursor-pointer ${
                          isVisible
                            ? isDark
                              ? 'bg-white/10 text-white'
                              : 'bg-black/5 text-black'
                            : 'opacity-40 hover:opacity-75'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: layer.color }}
                          />
                          <span className="font-cad-mono text-[11px]">{layer.label}</span>
                        </div>
                        {isVisible ? (
                          <Eye className="w-3.5 h-3.5 opacity-75" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 opacity-40" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Sheet & Title Block Setup Trigger */}
          <button
            type="button"
            aria-label="GFC Sheet and Title Block Settings"
            onClick={() => {
              setSettingsModal({ open: true, tab: 'gfc' });
              setIsLayerMenuOpen(false);
              setIsExportMenuOpen(false);
            }}
            className={`p-1.5 sm:p-2 rounded-xl transition-colors cursor-pointer border vd-focus-ring ${
              isDark ? 'border-white/10 hover:bg-white/10' : 'border-black/10 hover:bg-black/5'
            }`}
            title="GFC Sheet & Title Block Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* Workspace Preferences Trigger */}
          <button
            type="button"
            aria-label="Workspace Settings and Preferences"
            onClick={() => {
              setSettingsModal({ open: true, tab: 'workspace' });
              setIsLayerMenuOpen(false);
              setIsExportMenuOpen(false);
            }}
            className={`hidden sm:flex p-1.5 sm:p-2 rounded-xl transition-colors cursor-pointer border vd-focus-ring ${
              isDark ? 'border-white/10 hover:bg-white/10' : 'border-black/10 hover:bg-black/5'
            }`}
            title="Workspace Settings (Ctrl+,)"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          {/* Accent Switcher */}
          <div className="hidden xl:flex items-center gap-1 px-2 py-1 rounded-full glass-pill">
            {ACCENT_THEMES.map((acc) => (
              <button
                key={acc.id}
                type="button"
                aria-label={`Select ${acc.label} accent`}
                aria-pressed={accentId === acc.id}
                onClick={() => onSelectAccent(acc.id)}
                title={acc.label}
                className={`w-3 h-3 rounded-full ${acc.dotClass} transition-transform cursor-pointer vd-focus-ring ${
                  accentId === acc.id
                    ? 'ring-2 ring-offset-1 ring-current scale-110'
                    : 'opacity-40 hover:opacity-100'
                }`}
              />
            ))}
          </div>

          {/* Shortcuts Trigger */}
          {onOpenShortcuts && (
            <button
              type="button"
              aria-label="Keyboard Shortcuts"
              onClick={onOpenShortcuts}
              className={`hidden md:flex p-2 rounded-xl transition-colors cursor-pointer border vd-focus-ring ${
                isDark ? 'border-white/10 hover:bg-white/10' : 'border-black/10 hover:bg-black/5'
              }`}
              title="Keyboard Shortcuts (?)"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}

          {/* Theme Toggle */}
          <button
            type="button"
            aria-label={isDark ? 'Switch to Paper Light Mode' : 'Switch to Blueprint Dark Mode'}
            onClick={onToggleTheme}
            className={`p-1.5 sm:p-2 rounded-xl transition-colors cursor-pointer border vd-focus-ring ${
              isDark ? 'border-white/10 hover:bg-white/10' : 'border-black/10 hover:bg-black/5'
            }`}
            title="Toggle Blueprint / Paper Mode"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Export Menu Dropdown Trigger */}
          <div className="relative">
            <button
              type="button"
              disabled={isExportingPro}
              onClick={() => {
                setIsExportMenuOpen(!isExportMenuOpen);
                setIsLayerMenuOpen(false);
                setSettingsModal((prev) => ({ ...prev, open: false }));
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm disabled:opacity-60 vd-focus-ring ${isDark ? 'bg-white text-black hover:bg-zinc-200' : 'bg-[#0d0d10] text-white hover:bg-zinc-800'}`}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="sm:hidden sr-only">
                {isExportingPro ? 'Generating...' : 'Export'}
              </span>
              <span className="hidden sm:inline">
                {isExportingPro ? 'Generating...' : 'Export'}
              </span>
            </button>

            {/* Export Options Menu */}
            {isExportMenuOpen && (
              <div
                className={`absolute right-0 mt-2 w-56 rounded-2xl p-2 border shadow-2xl z-50 glass-modal ${
                  isDark ? 'border-white/15' : 'border-black/15'
                }`}
              >
                <div className="px-2.5 py-1 text-[10px] font-cad-mono opacity-50 uppercase tracking-wider">
                  Deliverables &amp; Formats
                </div>
                <button
                  type="button"
                  disabled={isExportingPro}
                  onClick={async () => {
                    setIsExportingPro(true);
                    setIsExportMenuOpen(false);
                    try {
                      await exportProjectAsDxfAsync(project);
                      onToast?.({
                        title: 'AutoCAD .DXF exported',
                        detail: `${project.name}.dxf`,
                        tone: 'success',
                      });
                    } catch (err) {
                      onToast?.({
                        title: 'DXF export failed',
                        detail: String(err),
                        tone: 'warning',
                      });
                    } finally {
                      setIsExportingPro(false);
                    }
                  }}
                  className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60 ${
                    isDark ? 'hover:bg-white/10' : 'hover:bg-black/5'
                  }`}
                >
                  <FileCode className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <div>
                    <div className="font-semibold">AutoCAD .DXF</div>
                    <div className="text-[10px] opacity-60">Layered R12 Drawing</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    exportGfcSvgSheetFile(project, activeModule);
                    setIsExportMenuOpen(false);
                    onToast?.({
                      title: 'GFC SVG Sheet saved',
                      detail: `${activeModule} (${project.gfcMeta.sheetSize})`,
                      tone: 'success',
                    });
                  }}
                  className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                    isDark ? 'hover:bg-white/10' : 'hover:bg-black/5'
                  }`}
                >
                  <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <div className="font-semibold">GFC Drawing Sheet (.SVG)</div>
                    <div className="text-[10px] opacity-60">Print-ready with title block</div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isExportingPro}
                  onClick={async () => {
                    setIsExportingPro(true);
                    setIsExportMenuOpen(false);
                    try {
                      await exportBoqAsCsvAsync(project);
                      onToast?.({
                        title: 'BOQ CSV exported',
                        detail: 'Includes joinery & rates',
                        tone: 'success',
                      });
                    } catch (err) {
                      onToast?.({
                        title: 'BOQ export failed',
                        detail: String(err),
                        tone: 'warning',
                      });
                    } finally {
                      setIsExportingPro(false);
                    }
                  }}
                  className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60 ${
                    isDark ? 'hover:bg-white/10' : 'hover:bg-black/5'
                  }`}
                >
                  <FileSpreadsheet className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <div>
                    <div className="font-semibold">BOQ &amp; Schedules (.CSV)</div>
                    <div className="text-[10px] opacity-60">Takeoff &amp; joinery schedule</div>
                  </div>
                </button>

                <div className="my-1 border-t border-current/10" />

                <button
                  type="button"
                  onClick={() => {
                    printGfcSheet(project, activeModule);
                    setIsExportMenuOpen(false);
                    onToast?.({
                      title: 'Print sheet opened',
                      detail: `ISO ${project.gfcMeta.sheetSize}`,
                      tone: 'info',
                    });
                  }}
                  className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                    isDark ? 'hover:bg-white/10' : 'hover:bg-black/5'
                  }`}
                >
                  <Printer className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <div>
                    <div className="font-semibold">Print GFC Sheet</div>
                    <div className="text-[10px] opacity-60">1:1 scale browser print</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Dedicated Full-Width Pro Module Navigation Strip (Zero Clipping on 1024-1440px Desktop & Smooth Scroll on 390px Mobile) */}
      <nav
        className={`px-3 sm:px-5 py-1.5 border-b flex items-center lg:justify-center gap-1.5 overflow-x-auto scrollbar-none shrink-0 z-20 ${
          isDark ? 'border-white/10 bg-white/[0.02]' : 'border-black/10 bg-black/[0.02]'
        }`}
      >
        {PRO_MODULE_TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const isActive = activeModule === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveModule(tab.id);
                onModuleChange?.(tab.id);
              }}
              className={`px-3 py-1.5 rounded-full text-xs shrink-0 flex items-center gap-1.5 transition-all cursor-pointer ${
                isActive
                  ? isDark
                    ? 'bg-[#f4f4f6] text-[#09090b] font-semibold shadow-sm'
                    : 'bg-[#0d0d10] text-white font-semibold shadow-sm'
                  : isDark
                    ? 'text-white/70 hover:text-white hover:bg-white/10 font-medium'
                    : 'text-black/70 hover:text-black hover:bg-black/5 font-medium'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">
                {idx + 1}. {tab.label}
              </span>
              <span className="lg:hidden">{tab.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Click-outside backdrop for open Layer/Export dropdowns */}
      {(isLayerMenuOpen || isExportMenuOpen) && (
        <button
          type="button"
          aria-label="Close dropdown menu"
          className="fixed inset-0 z-30 border-0 p-0 bg-transparent cursor-default"
          onClick={() => {
            setIsLayerMenuOpen(false);
            setIsExportMenuOpen(false);
          }}
        />
      )}

      {isSharedPreview && (
        <div
          role="status"
          className={`px-4 py-2 text-xs border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${
            isDark
              ? 'bg-amber-950/80 border-amber-500/30 text-amber-100'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <span>Shared preview — autosave is paused so saved projects stay untouched.</span>
          {onSaveSharedCopy && (
            <button
              type="button"
              onClick={onSaveSharedCopy}
              className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                isDark
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'bg-amber-800 text-white hover:bg-amber-900'
              }`}
            >
              Save Copy to My Projects
            </button>
          )}
        </div>
      )}

      {/* Main Studio Viewport */}
      <main id="pro-active-stage" className="flex-1 min-h-0 overflow-hidden relative">
        <ErrorBoundary
          key={activeModule}
          moduleName={PRO_MODULE_TABS.find((t) => t.id === activeModule)?.label || 'Pro Studio'}
          onResetData={() => {
            if (onResetProject) {
              onResetProject();
            } else {
              onUpdateProject(DEFAULT_PRO_PROJECT);
            }
          }}
        >
          <Suspense fallback={<StudioSkeleton label="Loading Pro CAD module..." />}>
            {activeModule === 'floor-plan' && (
              <FloorPlanStudio
                project={project}
                onUpdateProject={onUpdateProject}
                theme={theme}
                accentId={accentId}
                activeLayers={activeLayers}
                onToggleLayer={handleToggleLayer}
                settings={settings}
                onUpdateSettings={updateSettings}
                onToast={onToast}
              />
            )}

            {activeModule === 'column-grid' && (
              <ColumnGridStudio
                project={project}
                onUpdateProject={onUpdateProject}
                theme={theme}
                accentId={accentId}
                activeLayers={activeLayers}
                onToggleLayer={handleToggleLayer}
                settings={settings}
                onUpdateSettings={updateSettings}
              />
            )}

            {activeModule === 'staircase' && (
              <StaircaseStudio
                project={project}
                onUpdateProject={onUpdateProject}
                theme={theme}
                accentId={accentId}
                activeLayers={activeLayers}
                onToggleLayer={handleToggleLayer}
                settings={settings}
                onUpdateSettings={updateSettings}
              />
            )}

            {activeModule === 'elevation-section' && (
              <ElevationSectionStudio
                project={project}
                onUpdateProject={onUpdateProject}
                theme={theme}
                accentId={accentId}
                activeLayers={activeLayers}
                onToggleLayer={handleToggleLayer}
                settings={settings}
                onUpdateSettings={updateSettings}
              />
            )}

            {activeModule === 'mep-overlay' && (
              <MepOverlayStudio
                project={project}
                onUpdateProject={onUpdateProject}
                theme={theme}
                accentId={accentId}
                activeLayers={activeLayers}
                onToggleLayer={handleToggleLayer}
                settings={settings}
                onUpdateSettings={updateSettings}
              />
            )}

            {activeModule === 'site-far' && (
              <SitePlanFarStudio
                project={project}
                onUpdateProject={onUpdateProject}
                theme={theme}
                accentId={accentId}
                activeLayers={activeLayers}
                onToggleLayer={handleToggleLayer}
                settings={settings}
                onUpdateSettings={updateSettings}
              />
            )}

            {activeModule === 'boq-schedule' && (
              <BoqScheduleStudio
                project={project}
                onUpdateProject={onUpdateProject}
                theme={theme}
                accentId={accentId}
                activeLayers={activeLayers}
                onToggleLayer={handleToggleLayer}
                settings={settings}
                onUpdateSettings={updateSettings}
              />
            )}
          </Suspense>
        </ErrorBoundary>
      </main>

      <CommandPalette
        open={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        items={commandPaletteItems}
        title="VectorDesk Pro Command Palette"
        placeholder="Jump to module, export, grid, units, or settings..."
      />

      {settingsModal.open && (
        <ProSettingsModal
          key={settingsModal.tab}
          open={settingsModal.open}
          onClose={() => setSettingsModal((prev) => ({ ...prev, open: false }))}
          initialTab={settingsModal.tab}
          project={project}
          onUpdateProject={onUpdateProject}
          theme={theme}
          onToggleTheme={onToggleTheme}
          accentId={accentId}
          onSelectAccent={onSelectAccent}
          settings={settings}
          onUpdateSettings={updateSettings}
          onResetSettings={
            onResetWorkspaceSettings ?? (() => setLocalSettings(DEFAULT_WORKSPACE_SETTINGS))
          }
          saveStatus={saveStatus}
          onFlushSave={onFlushSave}
          onDownloadBackup={onDownloadBackup}
          onRequestResetProject={onRequestReset ?? onResetProject}
          onToast={onToast}
        />
      )}
    </div>
  );
};
export default ProWorkspace;

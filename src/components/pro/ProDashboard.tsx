import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/fonts-mono.css';
import {
  ArrowLeft,
  Building2,
  Layers,
  FileSpreadsheet,
  Grid,
  Maximize2,
  Wind,
  Compass,
  Download,
  Printer,
  Sun,
  Moon,
  ChevronRight,
  Edit2,
  Check,
  RotateCcw,
  Search,
  SlidersHorizontal,
  HelpCircle,
  Copy,
  Trash2,
  Plus,
  FolderOpen,
} from 'lucide-react';
import { FormulaTooltip } from './FormulaTooltip';
import { ProSaveStatusBadge } from './ProSaveStatusBadge';
import { ProProjectThumbnail } from './ProProjectThumbnail';
import { ProSettingsModal, ProSettingsTab } from './ProSettingsModal';
import { buildProCommandPaletteItems } from './buildProCommands';
import type { ProSaveStatus } from '../../hooks/useProProjectState';
import { ProModuleId, ProProjectState } from '../../types/pro';
import { ThemeMode, UserProfile } from '../../types';
import { AccentId, ACCENT_THEMES, getResolvedAccent } from '../../utils/accentTheme';
import { formatArea, formatVolume } from '../../utils/proUnits';
import { computeBuildingMetrics } from '../../utils/proMetrics';
import { computeBoqTakeoff } from '../../utils/proExport';
import {
  exportProjectAsDxf,
  exportGfcSvgSheetFile,
  printGfcSheet,
} from '../../utils/browserExport';
import { exportBoqAsCsvAsync } from '../../utils/exportWorkerClient';
import {
  ProGalleryState,
  createGalleryProjectFromPreset,
  deleteGalleryProject,
  duplicateGalleryProject,
  loadProGallery,
  saveProGallery,
  switchGalleryProject,
  syncActiveProjectInGallery,
} from '../../utils/proGallery';
import { PRO_STARTER_PRESETS, ProPresetId } from '../../utils/proPresets';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  WorkspaceSettings,
  saveWorkspaceSettings,
} from '../../utils/workspaceSettings';
import { CommandPalette } from '../ui';
import { ToastItem } from '../ToastHost';

interface ProDashboardProps {
  project: ProProjectState;
  onUpdateProject: (next: ProProjectState) => void;
  user?: UserProfile | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  accentId: AccentId;
  onSelectAccent: (id: AccentId) => void;
  onBackToMainDashboard?: () => void;
  onBackToHome?: () => void;
  onOpenModule: (moduleId: ProModuleId) => void;
  saveStatus?: ProSaveStatus;
  onRequestReset?: () => void;
  onToast?: (toast: Omit<ToastItem, 'id'>) => void;
  onOpenShortcuts?: () => void;
  workspaceSettings?: WorkspaceSettings;
  onUpdateWorkspaceSettings?: (updater: Partial<WorkspaceSettings>) => void;
  onResetWorkspaceSettings?: () => void;
  onFlushSave?: () => void;
  onDownloadBackup?: () => void;
  gallery?: ProGalleryState;
  onSelectGalleryProject?: (projectId: string) => void;
  onCreateGalleryProject?: (presetId: ProPresetId) => void;
  onDuplicateGalleryProject?: (projectId: string) => void;
  onDeleteGalleryProject?: (projectId: string) => void;
  isSharedPreview?: boolean;
  onExitSharedPreview?: () => void;
  onNavigateAcademicStudio?: () => void;
  onNavigateAcademicDashboard?: () => void;
}

const renderModuleGraphic = (id: ProModuleId, color: string) => {
  switch (id) {
    case 'floor-plan':
      return (
        <svg viewBox="0 0 180 70" className="w-full h-16">
          <rect x="14" y="8" width="152" height="54" fill="none" stroke={color} strokeWidth="2.2" />
          <line x1="82" y1="8" x2="82" y2="62" stroke={color} strokeWidth="1.6" />
          <line x1="82" y1="36" x2="166" y2="36" stroke={color} strokeWidth="1.6" />
          <path
            d="M 42 62 A 14 14 0 0 1 56 48 L 56 62"
            fill="none"
            stroke="#f59e0b"
            strokeWidth="1.4"
          />
          <rect
            x="22"
            y="16"
            width="26"
            height="16"
            rx="2"
            fill={color}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="1"
          />
          <rect
            x="92"
            y="14"
            width="32"
            height="16"
            rx="2"
            fill={color}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="1"
          />
        </svg>
      );
    case 'column-grid':
      return (
        <svg viewBox="0 0 180 70" className="w-full h-16">
          {[36, 90, 144].map((x) => (
            <line
              key={x}
              x1={x}
              y1="12"
              x2={x}
              y2="62"
              stroke={color}
              strokeDasharray="3 3"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
          ))}
          {[22, 48].map((y) => (
            <line
              key={y}
              x1="16"
              y1={y}
              x2="164"
              y2={y}
              stroke={color}
              strokeDasharray="3 3"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
          ))}
          {[36, 90, 144].map((x) =>
            [22, 48].map((y) => (
              <g key={`${x}-${y}`}>
                <rect
                  x={x - 9}
                  y={y - 7}
                  width="18"
                  height="14"
                  fill="none"
                  stroke={color}
                  strokeOpacity="0.45"
                  strokeDasharray="2 2"
                  strokeWidth="1"
                />
                <rect x={x - 4} y={y - 4} width="8" height="8" fill={color} />
              </g>
            ))
          )}
        </svg>
      );
    case 'staircase':
      return (
        <svg viewBox="0 0 180 70" className="w-full h-16">
          <path
            d="M 18 58 L 38 58 L 38 48 L 58 48 L 58 38 L 78 38 L 78 28 L 98 28 L 98 18 L 158 18"
            fill="none"
            stroke={color}
            strokeWidth="2.2"
          />
          <line
            x1="18"
            y1="62"
            x2="104"
            y2="24"
            stroke={color}
            strokeOpacity="0.45"
            strokeWidth="3"
          />
          <line x1="18" y1="42" x2="98" y2="6" stroke="#f59e0b" strokeWidth="1.5" />
          <line x1="98" y1="6" x2="158" y2="6" stroke="#f59e0b" strokeWidth="1.5" />
        </svg>
      );
    case 'elevation-section':
      return (
        <svg viewBox="0 0 180 70" className="w-full h-16">
          <line x1="10" y1="60" x2="170" y2="60" stroke="#64748b" strokeWidth="2" />
          <rect
            x="34"
            y="16"
            width="112"
            height="44"
            fill={color}
            fillOpacity="0.1"
            stroke={color}
            strokeWidth="1.8"
          />
          <rect
            x="28"
            y="13"
            width="124"
            height="5"
            fill={color}
            fillOpacity="0.35"
            stroke={color}
            strokeWidth="1.2"
          />
          <rect
            x="78"
            y="34"
            width="22"
            height="26"
            fill="#f59e0b"
            fillOpacity="0.22"
            stroke="#f59e0b"
            strokeWidth="1.3"
          />
          <rect
            x="44"
            y="28"
            width="22"
            height="16"
            fill={color}
            fillOpacity="0.22"
            stroke={color}
            strokeWidth="1.2"
          />
          <rect
            x="112"
            y="28"
            width="22"
            height="16"
            fill={color}
            fillOpacity="0.22"
            stroke={color}
            strokeWidth="1.2"
          />
        </svg>
      );
    case 'mep-overlay':
      return (
        <svg viewBox="0 0 180 70" className="w-full h-16">
          <rect
            x="16"
            y="10"
            width="148"
            height="50"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.25"
            strokeWidth="1.4"
          />
          <path
            d="M 32 34 Q 65 14 96 34 T 148 34"
            fill="none"
            stroke="#eab308"
            strokeDasharray="4 2"
            strokeWidth="1.6"
          />
          <line x1="28" y1="50" x2="150" y2="50" stroke="#06b6d4" strokeWidth="1.8" />
          <circle cx="32" cy="34" r="5" fill="#eab308" />
          <circle cx="96" cy="34" r="5" fill="#eab308" />
          <circle cx="148" cy="34" r="5" fill="#a855f7" />
          <circle cx="144" cy="50" r="4.5" fill="#06b6d4" />
        </svg>
      );
    case 'site-far':
      return (
        <svg viewBox="0 0 180 70" className="w-full h-16">
          <rect
            x="16"
            y="6"
            width="148"
            height="12"
            fill="currentColor"
            fillOpacity="0.1"
            stroke="#64748b"
            strokeWidth="1"
          />
          <line
            x1="16"
            y1="12"
            x2="164"
            y2="12"
            stroke="#f59e0b"
            strokeDasharray="6 4"
            strokeWidth="1.2"
          />
          <rect
            x="34"
            y="22"
            width="112"
            height="42"
            fill="none"
            stroke="#ef4444"
            strokeWidth="1.6"
          />
          <rect
            x="48"
            y="30"
            width="84"
            height="26"
            fill={color}
            fillOpacity="0.16"
            stroke={color}
            strokeDasharray="4 2"
            strokeWidth="1.4"
          />
        </svg>
      );
    case 'boq-schedule':
      return (
        <svg viewBox="0 0 180 70" className="w-full h-16">
          <rect x="20" y="38" width="20" height="24" rx="3" fill="#38bdf8" />
          <rect x="48" y="20" width="20" height="42" rx="3" fill="#ef4444" />
          <rect x="76" y="28" width="20" height="34" rx="3" fill="#f59e0b" />
          <rect x="104" y="44" width="20" height="18" rx="3" fill="#10b981" />
          <circle
            cx="148"
            cy="38"
            r="18"
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeDasharray="72 45"
          />
        </svg>
      );
  }
};

export const ProDashboard: React.FC<ProDashboardProps> = ({
  project,
  onUpdateProject,
  theme,
  onToggleTheme,
  accentId,
  onSelectAccent,
  onBackToMainDashboard,
  onBackToHome,
  onOpenModule,
  saveStatus = 'saved',
  onRequestReset,
  onToast,
  onOpenShortcuts,
  workspaceSettings: controlledSettings,
  onUpdateWorkspaceSettings,
  onResetWorkspaceSettings,
  onFlushSave,
  onDownloadBackup,
  gallery: controlledGallery,
  onSelectGalleryProject,
  onCreateGalleryProject,
  onDuplicateGalleryProject,
  onDeleteGalleryProject,
  isSharedPreview = false,
  onExitSharedPreview,
  onNavigateAcademicStudio,
  onNavigateAcademicDashboard,
}) => {
  const handleBack = onBackToMainDashboard || onBackToHome;
  const isDark = theme === 'blueprint';
  const resolvedAccentHex = getResolvedAccent(accentId, isDark).hex;
  const [isEditingName, setIsEditingName] = useState(false);
  const [projNameInput, setProjNameInput] = useState(project.name);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [settingsModal, setSettingsModal] = useState<{ open: boolean; tab: ProSettingsTab }>({
    open: false,
    tab: 'workspace',
  });
  const [localSettings, setLocalSettings] = useState<WorkspaceSettings>(DEFAULT_WORKSPACE_SETTINGS);
  const [localGallery, setLocalGallery] = useState<ProGalleryState>(() =>
    loadProGallery(project, { skipSync: isSharedPreview })
  );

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

  const syncedGallery = useMemo(
    () =>
      controlledGallery ??
      (isSharedPreview ? localGallery : syncActiveProjectInGallery(localGallery, project)),
    [controlledGallery, isSharedPreview, localGallery, project]
  );

  useEffect(() => {
    if (controlledGallery || isSharedPreview) return;
    saveProGallery(syncedGallery, () => {
      onToast?.({
        title: 'Browser storage full',
        detail: 'Export a project backup; localStorage quota was exceeded.',
        tone: 'warning',
      });
    });
  }, [controlledGallery, isSharedPreview, syncedGallery, onToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCommandPaletteOpen(false);
        setSettingsModal((prev) => (prev.open ? { ...prev, open: false } : prev));
        return;
      }
      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      } else if (isMod && e.key === ',') {
        e.preventDefault();
        setSettingsModal({ open: true, tab: 'workspace' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleGallerySwitch = (id: string) => {
    if (onSelectGalleryProject) {
      onExitSharedPreview?.();
      onSelectGalleryProject(id);
      return;
    }
    const res = switchGalleryProject(syncedGallery, id);
    if (!res) return;
    onExitSharedPreview?.();
    setLocalGallery(res.gallery);
    saveProGallery(res.gallery);
    onUpdateProject(res.activeProject);
  };

  const handleGalleryCreate = (presetId: ProPresetId) => {
    if (onCreateGalleryProject) {
      onExitSharedPreview?.();
      onCreateGalleryProject(presetId);
      return;
    }
    onExitSharedPreview?.();
    const res = createGalleryProjectFromPreset(syncedGallery, project, presetId);
    setLocalGallery(res.gallery);
    saveProGallery(res.gallery);
    onUpdateProject(res.activeProject);
    onToast?.({ title: 'Created new project', detail: res.activeProject.name, tone: 'success' });
  };

  const handleGalleryDuplicate = (id: string) => {
    if (onDuplicateGalleryProject) {
      onDuplicateGalleryProject(id);
      return;
    }
    const res = duplicateGalleryProject(syncedGallery, id);
    if (!res) return;
    setLocalGallery(res.gallery);
    saveProGallery(res.gallery);
    onUpdateProject(res.activeProject);
    onToast?.({ title: 'Duplicated project', detail: res.activeProject.name, tone: 'success' });
  };

  const handleGalleryDelete = (id: string) => {
    if (onDeleteGalleryProject) {
      onDeleteGalleryProject(id);
      return;
    }
    const res = deleteGalleryProject(syncedGallery, id);
    if (!res) return;
    setLocalGallery(res.gallery);
    saveProGallery(res.gallery);
    if (project.id !== res.activeProject.id) {
      onUpdateProject(res.activeProject);
    }
    onToast?.({ title: 'Removed project from gallery', tone: 'info' });
  };

  const commandPaletteItems = useMemo(
    () =>
      buildProCommandPaletteItems({
        project,
        onUpdateProject,
        theme,
        onToggleTheme,
        settings,
        onUpdateSettings: updateSettings,
        onOpenModule,
        onOpenSettings: (tab = 'workspace') => setSettingsModal({ open: true, tab }),
        onOpenShortcuts,
        onNavigateAcademicStudio,
        onNavigateAcademicDashboard,
        onExportDxf: () => {
          exportProjectAsDxf(project);
          onToast?.({ title: 'DXF exported', detail: `${project.name}.dxf`, tone: 'success' });
        },
        onExportSvg: () => {
          exportGfcSvgSheetFile(project, 'floor-plan');
          onToast?.({
            title: 'GFC Sheet downloaded',
            detail: 'Floor plan ISO sheet (.svg)',
            tone: 'success',
          });
        },
        onExportCsv: () => {
          exportBoqAsCsvAsync(project)
            .then(() => onToast?.({ title: 'BOQ CSV exported', tone: 'success' }))
            .catch((err) =>
              onToast?.({ title: 'BOQ export failed', detail: String(err), tone: 'warning' })
            );
        },
        onPrintSheet: () => {
          printGfcSheet(project, 'floor-plan');
          onToast?.({ title: 'Print sheet opened', tone: 'info' });
        },
      }),
    [
      project,
      onUpdateProject,
      theme,
      onToggleTheme,
      settings,
      updateSettings,
      onOpenModule,
      onOpenShortcuts,
      onNavigateAcademicStudio,
      onNavigateAcademicDashboard,
      onToast,
    ]
  );

  useEffect(() => {
    if (isEditingName) {
      nameInputRef.current?.focus();
    }
  }, [isEditingName]);

  // Compute live KPI metrics from single source of truth (matches FloorPlan, Site/FAR, BOQ)
  const kpis = useMemo(() => {
    const metrics = computeBuildingMetrics(project);
    const takeoff = computeBoqTakeoff(project);
    const latestRev = project.gfcMeta.revisions[project.gfcMeta.revisions.length - 1] || {
      rev: 'R2',
      status: 'GFC',
    };

    return {
      numFloors: metrics.numFloors,
      carpetAreaSqM: metrics.totalCarpetAreaSqM,
      netClearFloorAreaSqM: metrics.totalNetClearFloorAreaSqM,
      reraCarpetAreaSqM: metrics.totalReraCarpetAreaSqM,
      builtUpAreaSqM: metrics.totalBuiltUpAreaSqM,
      builtUpPerFloorSqM: metrics.builtUpPerFloorSqM,
      plotAreaSqM: metrics.plotAreaSqM,
      coveragePct: metrics.groundCoveragePct,
      achievedFar: metrics.achievedFar,
      farCompliant: metrics.farCompliant,
      coverageCompliant: metrics.coverageCompliant,
      totalConcreteCuM: takeoff.totalConcreteCuM,
      latestRev,
    };
  }, [project]);

  const handleSaveProjectName = () => {
    const trimmed = projNameInput.trim();
    if (trimmed) {
      onUpdateProject({
        ...project,
        name: trimmed,
        gfcMeta: { ...project.gfcMeta, projectTitle: trimmed },
      });
    }
    setIsEditingName(false);
  };

  const PRO_MODULE_CARDS: {
    id: ProModuleId;
    title: string;
    badge: string;
    description: string;
    icon: React.ElementType;
    color: string;
  }[] = [
    {
      id: 'floor-plan',
      title: '2D-to-3D Floor Plan Studio',
      badge: 'Interactive CAD',
      description:
        'Parametric room layout, wall thicknesses (230/115mm), door swings, window openings & real-time 3D extrusion.',
      icon: Building2,
      color: '#38bdf8',
    },
    {
      id: 'column-grid',
      title: 'Column Grid & RCC Detailing',
      badge: 'RCC Layout',
      description:
        'Center-line grid bubbles, bay spacing, plinth beams, rebar schedules & automated RCC cross-section detailing.',
      icon: Grid,
      color: '#ef4444',
    },
    {
      id: 'staircase',
      title: 'Staircase Designer',
      badge: 'Vertical Circulation',
      description:
        'Dog-legged, L-shaped & Open-well stairs. Auto-checks 2R+T comfort rule, headroom clearance (>2.1m) & waist slab section.',
      icon: Layers,
      color: '#fbbf24',
    },
    {
      id: 'elevation-section',
      title: 'Elevation & Cross-Section',
      badge: 'CAD Material Hatch',
      description:
        'Front, Rear, Side Elevations & Section A-A cut. Features standard RL level markers (GL, PL, Sill, Lintel, Roof, Parapet).',
      icon: Maximize2,
      color: '#34d399',
    },
    {
      id: 'mep-overlay',
      title: 'MEP Services Overlay',
      badge: 'BIM Integration',
      description:
        'Underlay floor plans with electrical lighting/DB runs, plumbing water supply & drainage slopes (1:60), and HVAC ducts.',
      icon: Wind,
      color: '#a855f7',
    },
    {
      id: 'site-far',
      title: 'Site Plan, Setbacks & FAR',
      badge: 'Municipal Bylaws',
      description:
        'Dimensioned site boundaries, road width, front/rear/side setbacks, buildable footprint, Ground Coverage % & FAR index.',
      icon: Compass,
      color: '#f97316',
    },
    {
      id: 'boq-schedule',
      title: 'Live BOQ & Joinery Schedule',
      badge: 'Costing & Takeoff',
      description:
        'Instant concrete m³, brick/block counts, plaster area, tile counts, steel tonnage, and tabular Door/Window joinery schedule.',
      icon: FileSpreadsheet,
      color: '#06b6d4',
    },
  ];

  return (
    <div
      className={`min-h-screen w-full flex flex-col font-sans select-none transition-colors duration-300 ${
        isDark ? 'dark bg-[#08080a] text-[#f4f4f6]' : 'bg-[#eceef0] text-[#0d0d10]'
      }`}
    >
      {/* Top Professional Navigation Header */}
      <header className="min-h-16 py-2 px-4 sm:px-8 border-b glass-panel flex flex-wrap items-center justify-between gap-3 z-30 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            aria-label="Return to Main Dashboard"
            onClick={handleBack}
            className="px-3 py-1.5 rounded-full glass-pill text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer hover:border-current/30 shrink-0 vd-focus-ring"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Main Dashboard</span>
          </button>

          <div className="h-5 w-[1px] bg-current opacity-15 shrink-0" />

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center text-white shadow-md shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              {isEditingName ? (
                <div className="flex items-center gap-1">
                  <input
                    ref={nameInputRef}
                    type="text"
                    aria-label="Project name"
                    value={projNameInput}
                    onChange={(e) => setProjNameInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveProjectName()}
                    className="px-2 py-0.5 rounded-lg border border-current/25 bg-transparent text-sm font-bold glass-input"
                  />
                  <button
                    type="button"
                    aria-label="Save project name"
                    onClick={handleSaveProjectName}
                    className="p-1 rounded-full text-emerald-700 dark:text-emerald-400 cursor-pointer vd-focus-ring"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-bold text-sm sm:text-base tracking-tight truncate">
                    {project.name}
                  </span>
                  <button
                    type="button"
                    aria-label="Rename project"
                    onClick={() => {
                      setProjNameInput(project.name);
                      setIsEditingName(true);
                    }}
                    title="Rename project"
                    className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0 vd-focus-ring rounded"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                </div>
              )}
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] font-cad-mono font-bold shrink-0">
                PRO BUILDER
              </span>
              <ProSaveStatusBadge saveStatus={saveStatus} isDark={isDark} />
            </div>
          </div>
        </div>

        {/* Right Settings Strip */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Command Palette Trigger (Ctrl+K) */}
          <button
            type="button"
            onClick={() => setIsCommandPaletteOpen(true)}
            title="Quick Command Palette (Ctrl+K)"
            className="px-2.5 py-1.5 rounded-full glass-pill text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer hover:border-current/30 shrink-0 vd-focus-ring"
          >
            <Search aria-hidden="true" className="w-3.5 h-3.5" />
            <span className="md:hidden sr-only">Commands</span>
            <span className="hidden md:inline">Commands</span>
            <kbd
              aria-hidden="true"
              className="hidden xl:inline px-1 py-0.5 text-[9px] font-mono rounded border border-current/20 opacity-65"
            >
              ⌘K
            </kbd>
          </button>

          {/* Unit System Toggle (Metric <-> Imperial) */}
          <div className="p-0.5 rounded-full glass-pill flex items-center text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => onUpdateProject({ ...project, unitSystem: 'metric' })}
              className={`px-2.5 py-1 rounded-full transition-all cursor-pointer vd-focus-ring ${
                project.unitSystem === 'metric'
                  ? 'glass-pill-active'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Metric
            </button>
            <button
              type="button"
              onClick={() => onUpdateProject({ ...project, unitSystem: 'imperial' })}
              className={`px-2.5 py-1 rounded-full transition-all cursor-pointer vd-focus-ring ${
                project.unitSystem === 'imperial'
                  ? 'glass-pill-active'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Imperial
            </button>
          </div>

          {/* 4-Dot Liquid Accent Switcher */}
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full glass-pill shadow-inner">
            {ACCENT_THEMES.map((themeCfg) => (
              <button
                key={themeCfg.id}
                type="button"
                aria-label={`Select ${themeCfg.label} accent`}
                aria-pressed={accentId === themeCfg.id}
                onClick={() => onSelectAccent(themeCfg.id)}
                title={themeCfg.label}
                className={`w-3.5 h-3.5 rounded-full transition-all cursor-pointer vd-focus-ring ${themeCfg.dotClass} ${
                  accentId === themeCfg.id
                    ? 'ring-2 ring-offset-2 ring-current scale-110'
                    : 'opacity-40 hover:opacity-80'
                }`}
              />
            ))}
          </div>

          {/* Workspace Settings Trigger */}
          <button
            type="button"
            aria-label="Open Workspace Settings"
            onClick={() => setSettingsModal({ open: true, tab: 'workspace' })}
            title="Workspace Settings (Ctrl+,)"
            className="w-8 h-8 rounded-full glass-pill flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer vd-focus-ring shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          {/* Keyboard Shortcuts Trigger */}
          {onOpenShortcuts && (
            <button
              type="button"
              aria-label="Keyboard Shortcuts"
              onClick={onOpenShortcuts}
              title="Keyboard Shortcuts (?)"
              className="hidden sm:flex w-8 h-8 rounded-full glass-pill items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer vd-focus-ring shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}

          {/* Reset Project Trigger */}
          {onRequestReset && (
            <button
              type="button"
              onClick={onRequestReset}
              aria-label="Reset Pro project"
              title="Backup and reset Pro project to defaults"
              className="px-2.5 py-1 rounded-full glass-pill text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:border-rose-500/40 shrink-0 vd-focus-ring"
            >
              <RotateCcw className="w-3 h-3 text-rose-500" />
              <span>Reset</span>
            </button>
          )}

          {/* Dark / Light Toggle */}
          <button
            type="button"
            aria-label={isDark ? 'Switch to Paper Light Mode' : 'Switch to Blueprint Dark Mode'}
            onClick={onToggleTheme}
            title={isDark ? 'Switch to Paper (Light)' : 'Switch to Blueprint (Dark)'}
            className="w-8 h-8 rounded-full glass-pill flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer vd-focus-ring"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-zinc-700" />
            )}
          </button>
        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 min-h-0 max-w-[1400px] w-full mx-auto p-4 sm:p-8 space-y-6 overflow-y-auto custom-scrollbar">
        {/* KPI Strip (`S2-04`: clean wrapping across 390 / 768 / 1440) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="p-4 rounded-2xl glass-card flex flex-col justify-between">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)] uppercase tracking-wider inline-flex items-center gap-1">
              Built-Up Area
              <FormulaTooltip
                metric="Built-up area"
                formula="Sum across floors of rectilinear room-union Shoelace areas minus upper-floor stair/lift voids."
              />
            </span>
            <div className="mt-2">
              <span className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--accent-ink)] font-cad-mono tabular-nums">
                {formatArea(kpis.builtUpAreaSqM, project.unitSystem)}
              </span>
              <span className="block text-[10px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
                {kpis.numFloors > 1
                  ? `${kpis.numFloors} storeys • ${formatArea(kpis.builtUpPerFloorSqM, project.unitSystem)}/flr`
                  : 'Total gross floor area'}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl glass-card flex flex-col justify-between">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)] uppercase tracking-wider inline-flex items-center gap-1">
              Net clear floor area
              <FormulaTooltip
                metric="Net clear floor area"
                formula="Built-Up Area minus exterior wall footprint, internal partition footprint, and upper-floor voids."
              />
            </span>
            <div className="mt-2 space-y-1">
              <span className="text-xl sm:text-2xl font-bold tracking-tight font-cad-mono tabular-nums">
                {formatArea(kpis.netClearFloorAreaSqM, project.unitSystem)}
              </span>
              <div className="text-[10px] text-[var(--ink-secondary)] leading-snug">
                <span className="inline-flex items-center gap-1 font-medium">
                  RERA-style carpet area (clear area + internal partition footprint):{' '}
                  <strong className="font-cad-mono tabular-nums whitespace-nowrap">
                    {formatArea(kpis.reraCarpetAreaSqM, project.unitSystem)}
                  </strong>
                  <FormulaTooltip
                    metric="RERA-style carpet area"
                    formula="Net clear floor area + internal partition wall footprint (= Built-Up Area minus exterior walls). Estimate for non-apartment buildings."
                  />
                </span>
                <span className="block text-[9px] text-[var(--ink-muted)]">
                  Estimate for non-apartment buildings
                </span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl glass-card flex flex-col justify-between">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)] uppercase tracking-wider inline-flex items-center gap-1">
              Drawn FAR Index
              <FormulaTooltip
                metric="FAR"
                formula="Total Drawn Built-Up Area (all floors minus upper-floor stair/lift voids) divided by Plot Area."
              />
            </span>
            <div className="mt-2">
              <span
                className={`text-xl sm:text-2xl font-bold tracking-tight font-cad-mono tabular-nums ${
                  kpis.farCompliant && kpis.coverageCompliant
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {kpis.achievedFar.toFixed(2)}
              </span>
              <span className="flex flex-wrap items-center gap-1 text-[10px] text-[var(--ink-muted)] mt-1 tabular-nums">
                <span>
                  Drawn Coverage: {kpis.coveragePct.toFixed(1)}% (Max{' '}
                  {project.sitePlot.maxGroundCoveragePct}%)
                </span>
                <FormulaTooltip
                  metric="Ground coverage"
                  formula="(Ground-Floor Built-Up Footprint divided by Plot Area) times 100%."
                />
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl glass-card flex flex-col justify-between">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)] uppercase tracking-wider">
              Est. Concrete
            </span>
            <div className="mt-2">
              <span className="text-xl sm:text-2xl font-bold tracking-tight font-cad-mono tabular-nums">
                {formatVolume(kpis.totalConcreteCuM, project.unitSystem)}
              </span>
              <span className="block text-[10px] text-[var(--ink-muted)] mt-0.5">
                Footings, Columns, Beams &amp; Slabs
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl glass-card flex flex-col justify-between sm:col-span-2 lg:col-span-1">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)] uppercase tracking-wider">
              Release Status
            </span>
            <div className="mt-2">
              <span className="text-xl sm:text-2xl font-bold tracking-tight font-cad-mono text-rose-700 dark:text-rose-400">
                {kpis.latestRev.rev} ({kpis.latestRev.status})
              </span>
              <span className="block text-[10px] text-[var(--ink-muted)] mt-0.5">
                GFC Release Workflow
              </span>
            </div>
          </div>
        </section>

        {/* Multi-Project Gallery with Real SVG Architectural Thumbnails (`S2-03`) */}
        <section aria-label="Project Gallery" className="space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-[var(--accent-ink)]" />
                <span>Project Gallery ({syncedGallery.projects.length})</span>
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Switch active project, create from architectural templates, or duplicate layouts
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {PRO_STARTER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleGalleryCreate(preset.id)}
                  className="px-2.5 py-1 rounded-full glass-pill text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:border-[var(--accent-hex)] vd-focus-ring"
                  title={`Create new project from ${preset.label} preset`}
                >
                  <Plus className="w-3 h-3" />
                  <span>{preset.shortLabel}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleGalleryDuplicate(syncedGallery.activeProjectId)}
                className="px-2.5 py-1 rounded-full glass-pill text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:border-current/30 vd-focus-ring"
                title="Duplicate active project"
              >
                <Copy className="w-3 h-3" />
                <span>Duplicate</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {syncedGallery.projects.map((entry) => {
              const isActive = entry.id === project.id;
              const entryMetrics = computeBuildingMetrics(entry.project);
              return (
                <article
                  key={entry.id}
                  className={`p-4 rounded-2xl glass-card flex flex-col justify-between gap-3 transition-all ${
                    isActive ? 'ring-2 ring-[var(--accent-hex)] border-transparent' : ''
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm truncate text-[var(--ink-primary)]">
                            {entry.name}
                          </span>
                          {isActive && (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-cad-mono font-bold uppercase bg-[var(--accent-soft)] text-[var(--accent-ink)] shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-cad-mono text-[var(--ink-muted)] mt-0.5 tabular-nums">
                          {entry.project.rooms.length} rooms • {entryMetrics.numFloors}F •{' '}
                          {formatArea(entryMetrics.totalBuiltUpAreaSqM, project.unitSystem)}
                        </div>
                      </div>
                      <span className="text-[10px] font-cad-mono text-[var(--ink-muted)] shrink-0">
                        {entry.updatedAt}
                      </span>
                    </div>

                    <ProProjectThumbnail
                      project={entry.project}
                      isDark={isDark}
                      accentHex={resolvedAccentHex}
                      className="w-full h-24 rounded-xl"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isActive) handleGallerySwitch(entry.id);
                          onOpenModule('floor-plan');
                        }}
                        className="px-3 py-1 rounded-full glass-pill-active text-[11px] font-semibold cursor-pointer vd-focus-ring"
                      >
                        Open Studio
                      </button>
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => handleGallerySwitch(entry.id)}
                          className="px-2.5 py-1 rounded-full glass-pill text-[11px] font-semibold cursor-pointer vd-focus-ring"
                        >
                          Activate
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Duplicate ${entry.name}`}
                        onClick={() => handleGalleryDuplicate(entry.id)}
                        title="Duplicate project"
                        className="p-1.5 rounded-full hover:bg-current/10 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer vd-focus-ring"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {syncedGallery.projects.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Delete ${entry.name}`}
                          onClick={() => handleGalleryDelete(entry.id)}
                          title="Delete project from gallery"
                          className="p-1.5 rounded-full hover:bg-rose-500/15 text-[var(--ink-muted)] hover:text-rose-500 cursor-pointer vd-focus-ring"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 7 Professional Builders Modules Grid (`S2-04`: Flagship featured card + balanced 3×2 grid) */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                Professional Drawing &amp; Engineering Studios
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Complete architectural, structural, MEP, and estimation suites
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  exportProjectAsDxf(project);
                  onToast?.({
                    title: 'DXF exported',
                    detail: `${project.name}.dxf`,
                    tone: 'success',
                  });
                }}
                className="px-3 py-1.5 rounded-full glass-pill text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:border-current/30"
              >
                <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Export .DXF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportGfcSvgSheetFile(project, 'floor-plan');
                  onToast?.({
                    title: 'GFC Sheet downloaded',
                    detail: 'Floor plan ISO sheet (.svg)',
                    tone: 'success',
                  });
                }}
                className="px-3 py-1.5 rounded-full glass-pill text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:border-current/30"
              >
                <Printer className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>GFC Sheet</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {PRO_MODULE_CARDS.map((card, idx) => {
              const Icon = card.icon;
              const isFlagship = idx === 0;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onOpenModule(card.id)}
                  className={`p-5 rounded-3xl glass-card hover:border-[var(--accent-hex)] transition-all cursor-pointer group flex flex-col justify-between gap-4 shadow-sm hover:shadow-xl text-left w-full ${
                    isFlagship ? 'md:col-span-2 lg:col-span-3' : ''
                  }`}
                >
                  <div
                    className={
                      isFlagship
                        ? 'grid grid-cols-1 lg:grid-cols-5 gap-4 items-center w-full'
                        : 'space-y-3'
                    }
                  >
                    <div className={isFlagship ? 'lg:col-span-3 space-y-3' : 'space-y-3'}>
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className="w-10 h-10 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110"
                          style={{ backgroundColor: `${card.color}20`, color: card.color }}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider border border-[var(--border-subtle)] text-[var(--ink-secondary)]">
                          {card.badge}
                        </span>
                      </div>

                      {!isFlagship && (
                        <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.03] border border-current/10 p-2 overflow-hidden">
                          {renderModuleGraphic(card.id, card.color)}
                        </div>
                      )}

                      <div>
                        <h3 className="font-bold text-base group-hover:text-[var(--accent-ink)] transition-colors">
                          {card.title}
                        </h3>
                        <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed line-clamp-2">
                          {card.description}
                        </p>
                      </div>
                    </div>

                    {isFlagship && (
                      <div className="lg:col-span-2">
                        <ProProjectThumbnail
                          project={project}
                          isDark={isDark}
                          accentHex={resolvedAccentHex}
                          className="w-full h-32 rounded-2xl"
                        />
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-current/10 flex items-center justify-between text-xs font-semibold text-[var(--accent-ink)] w-full">
                    <span>Launch Studio</span>
                    <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      <CommandPalette
        open={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        items={commandPaletteItems}
        title="VectorDesk Pro Command Palette"
        placeholder="Jump to studio, export, settings, or template..."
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
          onRequestResetProject={onRequestReset}
          onToast={onToast}
        />
      )}
    </div>
  );
};

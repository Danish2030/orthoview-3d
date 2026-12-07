import { useState, useMemo, useRef, useEffect, useCallback, lazy, Suspense } from 'react';
import type * as THREE from 'three';
import { Columns, Box, FileText, SlidersHorizontal } from 'lucide-react';
import { ToastHost, ToastItem } from './components/ToastHost';
import { StudioSkeleton } from './components/StudioSkeleton';
import { buildHashRoute, parseHashRoute } from './utils/hashRouter';
import { useThemeAccent } from './hooks/useThemeAccent';
import { useProProjectState } from './hooks/useProProjectState';
import { useAcademicState } from './hooks/useAcademicState';
import { useFocusTrap } from './hooks/useFocusTrap';
import { subscribeErrorReports } from './utils/errorReporter';
import { collectStorageBackup, CURRENT_STORAGE_SCHEMA_VERSION } from './utils/storage';
import { useWorkspaceSettings } from './utils/workspaceSettings';
import {
  ProGalleryState,
  createGalleryProjectFromPreset,
  deleteGalleryProject,
  duplicateGalleryProject,
  loadProGallery,
  saveProGallery,
  switchGalleryProject,
  syncActiveProjectInGallery,
} from './utils/proGallery';
import { ProPresetId } from './utils/proPresets';
import { triggerTextDownload } from './core/download';
import { localAuthProvider, LocalStorageAuthProvider } from './services/providers';
import { LandingPage } from './components/LandingPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DEFAULT_SLOTTED_CYLINDER_SPEC, SOLID_PRESETS } from './data/solidPresets';
import { parseEngineeringQuestion } from './utils/questionParser';
import { Q1_DEFAULT_LINE, Q2_DEFAULT_PLANOMETRIC } from './utils/examBank';

const Header = lazy(() => import('./components/Header').then((m) => ({ default: m.Header })));
const Sidebar = lazy(() => import('./components/Sidebar').then((m) => ({ default: m.Sidebar })));
const Viewport3D = lazy(() =>
  import('./components/Viewport3D').then((m) => ({ default: m.Viewport3D }))
);
const OrthographicSheet = lazy(() =>
  import('./components/OrthographicSheet').then((m) => ({ default: m.OrthographicSheet }))
);
const LineSolverStudio = lazy(() =>
  import('./components/LineSolverStudio').then((m) => ({ default: m.LineSolverStudio }))
);
const PlanometricStudio = lazy(() =>
  import('./components/PlanometricStudio').then((m) => ({ default: m.PlanometricStudio }))
);
const Dashboard = lazy(() =>
  import('./components/Dashboard').then((m) => ({ default: m.Dashboard }))
);
const ProDashboard = lazy(() =>
  import('./components/pro/ProDashboard').then((m) => ({ default: m.ProDashboard }))
);
const ProWorkspace = lazy(() =>
  import('./components/pro/ProWorkspace').then((m) => ({ default: m.ProWorkspace }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const ExportModal = lazy(() =>
  import('./components/ExportModal').then((m) => ({ default: m.ExportModal }))
);
const QuestionSolverModal = lazy(() =>
  import('./components/QuestionSolverModal').then((m) => ({ default: m.QuestionSolverModal }))
);
const TheoryModal = lazy(() =>
  import('./components/TheoryModal').then((m) => ({ default: m.TheoryModal }))
);
const QuizModal = lazy(() =>
  import('./components/QuizModal').then((m) => ({ default: m.QuizModal }))
);
const ShortcutsModal = lazy(() =>
  import('./components/ShortcutsModal').then((m) => ({ default: m.ShortcutsModal }))
);
import {
  AppView,
  CompositePartSpec,
  HighlightTarget,
  LineProblemParams,
  PlanometricParams,
  ProModuleId,
  SavedQuestionRecord,
  SideViewMode,
  SolidDimensions,
  SolidRotation,
  SolidType,
  StudioModule,
  UniversalPartBlueprint,
  UserProfile,
} from './types';

const DEFAULT_SAVED_QUESTIONS: SavedQuestionRecord[] = [
  {
    id: 'q-1',
    title: 'Q1: Line AB (60mm, 30° HP / 45° VP)',
    question: 'Line AB 60mm, end A in HP & 30mm in front of VP, 30° HP, 45° VP.',
    module: 'lines',
    solidType: 'l-block',
    dimensions: { length: 60, width: 30, height: 0 },
    rotation: { x: 30, y: 45, z: 0 },
    lineParams: Q1_DEFAULT_LINE,
    createdAt: 'Module 1',
  },
  {
    id: 'q-2',
    title: 'Q2: Planometric (100×50 + 3 Blocks)',
    question: 'Planometric view 100x50mm base with 25/25/25, 20/10/10, 30/20/20 blocks.',
    module: 'planometric',
    solidType: 'l-block',
    dimensions: { length: 100, width: 50, height: 25 },
    rotation: { x: 0, y: 0, z: 0 },
    planometricParams: Q2_DEFAULT_PLANOMETRIC,
    createdAt: 'Module 1',
  },
  {
    id: 'q-3',
    title: 'Q3: Hexagonal Pyramid (45° HP / 40° VP)',
    question: 'Hexagonal pyramid resting on corner, slant edge 45° HP, axis 40° VP.',
    module: 'orthographic',
    solidType: 'hex-pyramid',
    dimensions: { length: 50, width: 50, height: 60 },
    rotation: { x: 45, y: 40, z: 0 },
    sideViewMode: 'left',
    createdAt: 'Module 2',
  },
  {
    id: 'q-9',
    title: 'Q9: Slotted Bracket (FV, TV & RHSV)',
    question: 'Machined bracket 100x64x75mm with Right-Hand Side View.',
    module: 'orthographic',
    solidType: 'machined-bracket',
    dimensions: { length: 100, width: 64, height: 75 },
    rotation: { x: 0, y: 0, z: 0 },
    sideViewMode: 'right',
    createdAt: 'Module 5',
  },
];

export function App() {
  const [user, setUser] = useState<UserProfile | null>(() => localAuthProvider.getProfile());

  const initialRoute = useMemo(
    () => parseHashRoute(typeof window !== 'undefined' ? window.location.hash : ''),
    []
  );
  const [view, setView] = useState<AppView>(initialRoute.view);
  const [isAuthOpen, setIsAuthOpen] = useState<boolean>(false);
  const [authContext, setAuthContext] = useState<string | undefined>(undefined);
  const [pendingAction, setPendingAction] = useState<'dashboard' | 'solver' | null>(null);
  const [phase2Banner, setPhase2Banner] = useState<string | null>(null);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isTheoryOpen, setIsTheoryOpen] = useState<boolean>(false);
  const [isQuizOpen, setIsQuizOpen] = useState<boolean>(false);
  const [isSolverOpen, setIsSolverOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isResetProjectModalOpen, setIsResetProjectModalOpen] = useState<boolean>(false);
  const [isConfirmingRecoveryReset, setIsConfirmingRecoveryReset] = useState<boolean>(false);
  const resetModalRef = useFocusTrap(isResetProjectModalOpen, () =>
    setIsResetProjectModalOpen(false)
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  const handleStorageQuotaExceeded = useCallback(() => {
    pushToast({
      title: 'Browser storage full',
      detail: 'Export a project backup; localStorage quota was exceeded.',
      tone: 'warning',
    });
  }, [pushToast]);

  const authProvider = useMemo(
    () => new LocalStorageAuthProvider({ onQuotaExceeded: handleStorageQuotaExceeded }),
    [handleStorageQuotaExceeded]
  );

  const {
    theme,
    isDark,
    toggleTheme: handleToggleTheme,
    accentId,
    resolvedAccent,
    selectAccent: handleSelectAccent,
  } = useThemeAccent(handleStorageQuotaExceeded);

  const {
    activeModule,
    setActiveModule,
    savedQuestions,
    setSavedQuestions,
    lineParams,
    setLineParams,
    planometricParams,
    setPlanometricParams,
    academicHistory,
    currentSolid,
    dimensions,
    rotation,
    titleBlockMeta,
    setDimensions,
    setRotation,
    setTitleBlockMeta,
    titleBlockOptions,
    setTitleBlockOptions,
    displayOptions,
    setDisplayOptions,
    selectSolidPreset,
  } = useAcademicState(user, DEFAULT_SAVED_QUESTIONS, handleStorageQuotaExceeded);

  const {
    settings: workspaceSettings,
    updateSettings: updateWorkspaceSettings,
    resetSettings: resetWorkspaceSettings,
  } = useWorkspaceSettings(handleStorageQuotaExceeded);

  const {
    proProject,
    futureSchemaVersion,
    storageRecoveryIssue,
    saveStatus,
    flushSave,
    canUndo: canUndoPro,
    canRedo: canRedoPro,
    updateProProject: handleUpdateProProject,
    undoPro: handleUndoPro,
    redoPro: handleRedoPro,
    resetProProject: handleResetProProject,
  } = useProProjectState(handleStorageQuotaExceeded, {
    autosaveEnabled: workspaceSettings.autosaveEnabled,
  });

  const [galleryBase, setGalleryBase] = useState<ProGalleryState>(() => loadProGallery(proProject));
  const proGallery = useMemo(
    () => syncActiveProjectInGallery(galleryBase, proProject),
    [galleryBase, proProject]
  );

  useEffect(() => {
    saveProGallery(proGallery, handleStorageQuotaExceeded);
  }, [proGallery, handleStorageQuotaExceeded]);

  const handleSelectGalleryProject = useCallback(
    (projectId: string) => {
      const res = switchGalleryProject(proGallery, projectId);
      if (!res) return;
      setGalleryBase(res.gallery);
      handleUpdateProProject(res.activeProject);
    },
    [proGallery, handleUpdateProProject]
  );

  const handleCreateGalleryProject = useCallback(
    (presetId: ProPresetId) => {
      const res = createGalleryProjectFromPreset(proGallery, proProject, presetId);
      setGalleryBase(res.gallery);
      handleUpdateProProject(res.activeProject);
      pushToast({ title: 'Created new project', detail: res.activeProject.name, tone: 'success' });
    },
    [proGallery, proProject, handleUpdateProProject, pushToast]
  );

  const handleDuplicateGalleryProject = useCallback(
    (projectId: string) => {
      const res = duplicateGalleryProject(proGallery, projectId);
      if (!res) return;
      setGalleryBase(res.gallery);
      handleUpdateProProject(res.activeProject);
      pushToast({ title: 'Duplicated project', detail: res.activeProject.name, tone: 'success' });
    },
    [proGallery, handleUpdateProProject, pushToast]
  );

  const handleDeleteGalleryProject = useCallback(
    (projectId: string) => {
      const res = deleteGalleryProject(proGallery, projectId);
      if (!res) return;
      setGalleryBase(res.gallery);
      if (proProject.id !== res.activeProject.id) {
        handleUpdateProProject(res.activeProject);
      }
      pushToast({ title: 'Removed project from gallery', tone: 'info' });
    },
    [proGallery, proProject.id, handleUpdateProProject, pushToast]
  );

  const handleDownloadRecoveryBackup = useCallback(() => {
    const reason =
      storageRecoveryIssue?.kind === 'corrupt'
        ? 'corrupt-pro-project'
        : storageRecoveryIssue?.kind === 'future'
          ? `future-schema-v${storageRecoveryIssue.schemaVersion}`
          : 'manual-backup-before-reset';
    flushSave();
    const json = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        reason,
        storage: collectStorageBackup(),
      },
      null,
      2
    );
    triggerTextDownload(json, 'vectordesk_storage_backup.json', 'application/json;charset=utf-8');
    pushToast({
      title: 'Backup downloaded',
      detail: 'Exported localStorage backup before schema reset.',
      tone: 'success',
    });
  }, [storageRecoveryIssue, flushSave, pushToast]);

  // Surface unexpected background errors / unhandled rejections as non-blocking toast warnings
  useEffect(() => {
    return subscribeErrorReports((entry) => {
      if (entry.source === 'boundary') return;
      pushToast({
        title: 'Unexpected background error',
        detail: entry.message,
        tone: 'warning',
      });
    });
  }, [pushToast]);

  // Global keyboard shortcuts ('?' toggles ShortcutsModal, 'Esc' closes overlays, Ctrl+Z/Y handles Academic undo/redo)
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsShortcutsOpen(false);
        setIsExportModalOpen(false);
        setIsTheoryOpen(false);
        setIsQuizOpen(false);
        setIsSolverOpen(false);
        setIsAuthOpen(false);
        setIsMobileSidebarOpen(false);
        setIsResetProjectModalOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && view === 'studio') {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          if (academicHistory.canUndo) {
            e.preventDefault();
            academicHistory.undo();
            pushToast({ title: 'Undid change', tone: 'info' });
          }
          return;
        }
        if (key === 'y' || (key === 'z' && e.shiftKey)) {
          if (academicHistory.canRedo) {
            e.preventDefault();
            academicHistory.redo();
            pushToast({ title: 'Redid change', tone: 'info' });
          }
          return;
        }
      }
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [view, academicHistory, pushToast]);

  // v3.6.0 Synchronized Hover Highlighting (3D <-> 2D)
  const [hoveredTarget, setHoveredTarget] = useState<HighlightTarget>(null);

  // v3.6.0 Resizable Split-Pane & Studio Layout Mode (Pointer Events + ResizeObserver)
  const [studioLayout, setStudioLayout] = useState<'split' | '3d' | '2d'>('split');
  const [splitPct, setSplitPct] = useState<number>(44);
  const isDraggingSplitRef = useRef<boolean>(false);
  const studioMainRef = useRef<HTMLElement | null>(null);

  const endSplitDrag = (target?: HTMLElement | null, pointerId?: number) => {
    if (!isDraggingSplitRef.current) return;
    isDraggingSplitRef.current = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    if (target && pointerId !== undefined && target.hasPointerCapture(pointerId)) {
      target.releasePointerCapture(pointerId);
    }
  };

  const handleSplitPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    isDraggingSplitRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const handleSplitPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDraggingSplitRef.current) return;
    const mainEl = studioMainRef.current ?? document.getElementById('cad-studio-main');
    if (!mainEl) return;
    const rect = mainEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const clientX = e.clientX - rect.left;
    const pct = (clientX / rect.width) * 100;
    setSplitPct(Math.min(72, Math.max(28, pct)));
  };

  const handleSplitPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    endSplitDrag(e.currentTarget, e.pointerId);
  };

  const handleSplitKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplitPct((prev) => Math.max(28, prev - 2));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplitPct((prev) => Math.min(72, prev + 2));
    }
  };
  const [compositeSpec, setCompositeSpec] = useState<CompositePartSpec>(
    DEFAULT_SLOTTED_CYLINDER_SPEC
  );
  const [universalBlueprint, setUniversalBlueprint] = useState<UniversalPartBlueprint | undefined>(
    undefined
  );
  const [customPartName, setCustomPartName] = useState<string | null>(null);

  const [activeProModule, setActiveProModule] = useState<ProModuleId>(
    initialRoute.proModule ?? 'floor-plan'
  );

  // Seed initial Studio sub-module once if deep-linked via hash
  useEffect(() => {
    if (initialRoute.studioModule && initialRoute.studioModule !== 'orthographic') {
      setActiveModule(initialRoute.studioModule);
    }
  }, [initialRoute.studioModule, setActiveModule]);

  // Bidirectional URL hash synchronization (#/studio, #/pro/floor-plan, etc.)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextHash = buildHashRoute(view, activeModule, activeProModule);
    const curHash = window.location.hash || '#/';
    if (nextHash !== curHash && (window.location.hash !== '' || nextHash !== '#/')) {
      window.location.hash = nextHash;
    }
  }, [view, activeModule, activeProModule]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      const parsed = parseHashRoute(window.location.hash);
      setView(parsed.view);
      if (parsed.studioModule) setActiveModule(parsed.studioModule);
      if (parsed.proModule) setActiveProModule(parsed.proModule);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [setActiveModule]);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleOpenProDashboard = () => {
    setView('pro-dashboard');
  };

  const handleOpenProModule = (mod: ProModuleId) => {
    setActiveProModule(mod);
    setView('pro-studio');
  };

  useEffect(() => {
    if (user) {
      authProvider.saveProfile(user);
    } else {
      authProvider.clearProfile();
    }
  }, [user, authProvider]);

  const canvasesRef = useRef<{
    front: HTMLCanvasElement | null;
    top: HTMLCanvasElement | null;
    leftSide: HTMLCanvasElement | null;
    isometric: HTMLCanvasElement | null;
  }>({
    front: null,
    top: null,
    leftSide: null,
    isometric: null,
  });

  const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null);

  useEffect(() => {
    const needsGeometry =
      (view === 'studio' && activeModule === 'orthographic') || isExportModalOpen;
    if (!needsGeometry) return;

    let cancelled = false;
    let built: THREE.BufferGeometry | null = null;
    import('./utils/geometryGenerators').then(({ createSolidGeometry }) => {
      if (cancelled) return;
      built = createSolidGeometry(currentSolid, dimensions, compositeSpec, universalBlueprint);
      setGeometry((prev) => {
        if (prev && prev !== built) prev.dispose();
        return built;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [
    view,
    activeModule,
    isExportModalOpen,
    currentSolid,
    dimensions,
    compositeSpec,
    universalBlueprint,
  ]);

  useEffect(() => {
    return () => {
      geometry?.dispose();
    };
    // Dispose active BufferGeometry cleanly on final unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentPreset = useMemo(() => {
    return SOLID_PRESETS.find((p) => p.id === currentSolid) || SOLID_PRESETS[0];
  }, [currentSolid]);

  const openAuthGate = (nextAction: 'dashboard' | 'solver', message?: string) => {
    setPendingAction(nextAction);
    setAuthContext(message);
    setIsAuthOpen(true);
  };

  const handleAuthenticated = (profile: UserProfile) => {
    setUser(profile);
    if (pendingAction === 'solver') {
      setView('studio');
      setIsSolverOpen(true);
    } else {
      setView('dashboard');
    }
    setPendingAction(null);
  };

  const handleSignOut = () => {
    setUser(null);
    setView('landing');
  };

  const handleSelectSolid = (type: SolidType) => {
    setCustomPartName(null);
    setUniversalBlueprint(undefined);
    selectSolidPreset(type);
  };

  const handleApplyQuestionSolution = ({
    targetModule,
    solidType,
    dimensions: nextDims,
    rotation: nextRot,
    sideViewMode,
    lineParams: nextLine,
    planometricParams: nextPlano,
    questionText,
    phase2Note,
    exportAfter,
  }: {
    targetModule: StudioModule;
    solidType: SolidType;
    dimensions: SolidDimensions;
    rotation: SolidRotation;
    sideViewMode?: SideViewMode;
    lineParams?: LineProblemParams;
    planometricParams?: PlanometricParams;
    questionText?: string;
    phase2Note?: string;
    exportAfter?: boolean;
  }) => {
    setActiveModule(targetModule);
    setPhase2Banner(phase2Note || null);

    if (targetModule === 'lines' && nextLine) {
      setLineParams(nextLine);
    } else if (targetModule === 'planometric' && nextPlano) {
      setPlanometricParams(nextPlano);
    } else {
      academicHistory.set((prev) => ({
        ...prev,
        currentSolid: solidType,
        dimensions: nextDims,
        rotation: nextRot,
      }));
      if (sideViewMode) {
        setDisplayOptions((prev) => ({ ...prev, sideViewMode }));
      }
    }

    const preset = SOLID_PRESETS.find((p) => p.id === solidType) || SOLID_PRESETS[0];
    const newRecord: SavedQuestionRecord = {
      id: `q-${Date.now()}`,
      title:
        questionText && questionText.length <= 42
          ? questionText
          : targetModule === 'lines'
            ? `Line AB (${nextLine?.trueLength ?? 60}mm)`
            : targetModule === 'planometric'
              ? `Planometric (${nextPlano?.baseX ?? 100}×${nextPlano?.baseY ?? 50})`
              : `${preset.name.split('(')[0].trim()} (${nextDims.length}×${nextDims.width}×${nextDims.height})`,
      question: questionText || preset.name,
      module: targetModule,
      solidType,
      dimensions: nextDims,
      rotation: nextRot,
      sideViewMode,
      lineParams: nextLine,
      planometricParams: nextPlano,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setSavedQuestions((prev) => [newRecord, ...prev].slice(0, 12));
    setView('studio');

    if (exportAfter && targetModule === 'orthographic') {
      setTimeout(async () => {
        try {
          const [{ createSolidGeometry }, { exportSheetAsPNG }] = await Promise.all([
            import('./utils/geometryGenerators'),
            import('./utils/exportDrawingSheet'),
          ]);
          const tempGeom = createSolidGeometry(solidType, nextDims, compositeSpec);
          try {
            await exportSheetAsPNG({
              geometry: tempGeom,
              solidName: preset.name,
              dimensions: nextDims,
              rotation: nextRot,
              sideViewMode: sideViewMode || displayOptions.sideViewMode,
              titleBlockMeta,
              titleBlockOptions,
            });
          } finally {
            tempGeom.dispose();
          }
        } catch (err) {
          console.error('Export error:', err);
        }
      }, 350);
    }
  };

  const handleQuickSolveFromDashboard = (rawText: string) => {
    const parsed = parseEngineeringQuestion(rawText);
    handleApplyQuestionSolution({
      targetModule: parsed.targetModule,
      solidType: parsed.solidType,
      dimensions: parsed.dimensions,
      rotation: parsed.rotation,
      sideViewMode: parsed.sideViewMode,
      lineParams: parsed.lineParams,
      planometricParams: parsed.planometricParams,
      questionText: rawText,
    });
  };

  const handleLoadRecord = (record: SavedQuestionRecord) => {
    const mod = record.module || 'orthographic';
    setActiveModule(mod);
    setPhase2Banner(null);
    if (mod === 'lines' && record.lineParams) {
      setLineParams(record.lineParams);
    } else if (mod === 'planometric' && record.planometricParams) {
      setPlanometricParams(record.planometricParams);
    } else {
      if (record.compositeSpec) {
        setCompositeSpec(record.compositeSpec);
      }
      setUniversalBlueprint(record.universalBlueprint);
      academicHistory.set((prev) => ({
        ...prev,
        currentSolid: record.solidType,
        dimensions: record.dimensions,
        rotation: record.rotation,
      }));
      if (record.sideViewMode) {
        setDisplayOptions((prev) => ({ ...prev, sideViewMode: record.sideViewMode! }));
      }
    }
    setView('studio');
  };

  const handleResetRotation = () => {
    setRotation({ x: 0, y: 0, z: 0 });
  };

  const handleExportSheet = () => {
    setIsExportModalOpen(true);
  };

  const handleOpenSolverGated = () => {
    if (!user) {
      openAuthGate(
        'solver',
        'Create a local profile or continue as Guest to access the 24EST1004-C Exam Bank and Question Solver.'
      );
      return;
    }
    setIsSolverOpen(true);
  };

  return (
    <div
      style={
        {
          '--accent-hex': resolvedAccent.hex,
          '--accent-ink': resolvedAccent.ink,
          '--accent-glow': resolvedAccent.glow,
          '--accent-soft': resolvedAccent.soft,
          '--accent-on': resolvedAccent.onAccent,
        } as React.CSSProperties
      }
      className="min-h-screen w-full relative"
    >
      {storageRecoveryIssue !== null && (
        <div
          role="alert"
          className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-lg z-50 rounded-2xl border border-amber-500/40 bg-amber-50 dark:bg-zinc-900 text-amber-950 dark:text-amber-100 p-4 shadow-2xl flex flex-col gap-2.5"
        >
          <div className="text-xs font-bold">
            {storageRecoveryIssue.kind === 'future'
              ? `Newer Saved Data Detected (Schema v${futureSchemaVersion})`
              : 'Corrupted Saved Project Data Detected'}
          </div>
          <p className="text-[11px] opacity-90 leading-relaxed">
            {storageRecoveryIssue.kind === 'future'
              ? `Your browser storage contains project data from schema v${futureSchemaVersion}, while this build supports v${CURRENT_STORAGE_SCHEMA_VERSION}. Preserving stored data in default view — download a backup before starting fresh.`
              : 'Saved project JSON in local storage could not be parsed. A raw backup copy was preserved and autosave is paused so existing data is not overwritten — download a backup before starting fresh.'}
          </p>
          {!isConfirmingRecoveryReset ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadRecoveryBackup}
                className="px-3 py-1.5 rounded-full bg-amber-700 text-white text-[11px] font-semibold cursor-pointer hover:bg-amber-800"
              >
                Download Backup JSON
              </button>
              <button
                type="button"
                onClick={() => setIsConfirmingRecoveryReset(true)}
                className="px-3 py-1.5 rounded-full border border-current/25 text-[11px] font-semibold cursor-pointer hover:bg-current/10"
              >
                Start Fresh
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 space-y-2">
              <p className="text-[11px] font-medium">
                Download a backup JSON first if needed. Starting fresh will replace the stored
                project with defaults — confirm reset?
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadRecoveryBackup}
                  className="px-3 py-1.5 rounded-full bg-amber-700 text-white text-[11px] font-semibold cursor-pointer hover:bg-amber-800"
                >
                  Download Backup JSON
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleResetProProject();
                    setIsConfirmingRecoveryReset(false);
                  }}
                  className="px-3 py-1.5 rounded-full bg-rose-600 text-white text-[11px] font-semibold cursor-pointer hover:bg-rose-700"
                >
                  Confirm Start Fresh
                </button>
                <button
                  type="button"
                  onClick={() => setIsConfirmingRecoveryReset(false)}
                  className="px-3 py-1.5 rounded-full border border-current/25 text-[11px] font-semibold cursor-pointer hover:bg-current/10"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {view === 'landing' && (
        <div className="animate-view-enter">
          <LandingPage
            theme={theme}
            onToggleTheme={handleToggleTheme}
            user={user}
            onOpenAuth={(msg) => openAuthGate('dashboard', msg)}
            onEnterDashboard={() => setView('dashboard')}
            onOpenStudio={() => {
              setActiveModule('orthographic');
              setView('studio');
            }}
            onOpenTheory={() => setIsTheoryOpen(true)}
            onSelectSolidAndOpen={(type) => {
              handleSelectSolid(type);
              setActiveModule('orthographic');
              setPhase2Banner(null);
              setView('studio');
            }}
            accentId={accentId}
            onSelectAccent={handleSelectAccent}
            onOpenProDashboard={handleOpenProDashboard}
          />
        </div>
      )}

      {view === 'dashboard' && user && (
        <div className="animate-view-enter">
          <Suspense fallback={<StudioSkeleton label="Loading Dashboard..." />}>
            <Dashboard
              user={user}
              theme={theme}
              onToggleTheme={handleToggleTheme}
              currentSolid={currentSolid}
              dimensions={dimensions}
              savedQuestions={savedQuestions}
              onSignOut={handleSignOut}
              onGoHome={() => setView('landing')}
              onOpenStudio={(mod) => {
                setActiveModule(mod || 'orthographic');
                setPhase2Banner(null);
                setView('studio');
              }}
              onOpenSolverModal={() => setIsSolverOpen(true)}
              onOpenTheory={() => setIsTheoryOpen(true)}
              onOpenQuiz={() => setIsQuizOpen(true)}
              onLoadRecord={handleLoadRecord}
              onDeleteRecord={(id) => setSavedQuestions((prev) => prev.filter((r) => r.id !== id))}
              onQuickSolveQuestion={handleQuickSolveFromDashboard}
              onSelectSolidAndOpen={(type) => {
                handleSelectSolid(type);
                setActiveModule('orthographic');
                setPhase2Banner(null);
                setView('studio');
              }}
              onOpenExport={handleExportSheet}
              accentId={accentId}
              onSelectAccent={handleSelectAccent}
              onOpenProDashboard={handleOpenProDashboard}
              onOpenProModule={handleOpenProModule}
            />
          </Suspense>
        </div>
      )}

      {view === 'studio' && (
        <Suspense fallback={<StudioSkeleton label="Loading CAD Studio..." />}>
          <div
            className={`w-screen h-screen flex flex-col overflow-hidden font-sans select-none transition-colors duration-300 animate-view-enter ${
              isDark ? 'dark mono-canvas-dark text-[#f4f4f6]' : 'mono-canvas-light text-[#0d0d10]'
            }`}
          >
            <Header
              activeModule={activeModule}
              onSelectModule={(mod) => {
                setActiveModule(mod);
                setPhase2Banner(null);
              }}
              solidName={currentPreset.name}
              dimensions={dimensions}
              theme={theme}
              user={user}
              onBackToDashboard={() =>
                user
                  ? setView('dashboard')
                  : openAuthGate(
                      'dashboard',
                      'Create a local profile or continue as Guest to open your workspace dashboard.'
                    )
              }
              onGoHome={() => setView('landing')}
              onToggleTheme={handleToggleTheme}
              onOpenTheory={() => setIsTheoryOpen(true)}
              onOpenQuiz={() => setIsQuizOpen(true)}
              onOpenSolver={handleOpenSolverGated}
              onExportSheet={handleExportSheet}
              onOpenShortcuts={() => setIsShortcutsOpen(true)}
              canUndo={academicHistory.canUndo}
              canRedo={academicHistory.canRedo}
              onUndo={() => {
                academicHistory.undo();
                pushToast({ title: 'Undid change', tone: 'info' });
              }}
              onRedo={() => {
                academicHistory.redo();
                pushToast({ title: 'Redid change', tone: 'info' });
              }}
              isExporting={false}
              accentId={accentId}
              onSelectAccent={handleSelectAccent}
            />

            {phase2Banner && (
              <div className="px-5 py-2 text-xs border-b border-current/10 glass-panel flex items-center justify-between gap-3 shrink-0">
                <span className="opacity-85">{phase2Banner}</span>
                <button
                  onClick={() => setPhase2Banner(null)}
                  className="text-[11px] opacity-60 hover:opacity-100 underline cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {activeModule === 'lines' && (
              <Suspense fallback={<StudioSkeleton label="Loading Line Solver..." />}>
                <LineSolverStudio
                  params={lineParams}
                  onChangeParams={setLineParams}
                  theme={theme}
                  studentName={user?.name}
                />
              </Suspense>
            )}

            {activeModule === 'planometric' && (
              <Suspense fallback={<StudioSkeleton label="Loading Planometric Studio..." />}>
                <PlanometricStudio
                  params={planometricParams}
                  onChangeParams={setPlanometricParams}
                  theme={theme}
                />
              </Suspense>
            )}

            {activeModule === 'orthographic' && (
              <div className="flex-1 min-h-0 flex overflow-hidden relative">
                {/* Desktop Sidebar (Docked Left) */}
                {isDesktop && (
                  <Sidebar
                    currentSolid={currentSolid}
                    onSelectSolid={handleSelectSolid}
                    dimensions={dimensions}
                    onUpdateDimensions={setDimensions}
                    rotation={rotation}
                    onUpdateRotation={setRotation}
                    onResetRotation={handleResetRotation}
                    theme={theme}
                    onToggleTheme={handleToggleTheme}
                    displayOptions={displayOptions}
                    onUpdateDisplayOptions={setDisplayOptions}
                    isCollapsed={isSidebarCollapsed}
                    onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
                    accentId={accentId}
                  />
                )}

                {/* Mobile / Tablet Slide-Over Inspector Drawer (< 1024px) */}
                {!isDesktop && isMobileSidebarOpen && (
                  <>
                    <button
                      type="button"
                      aria-label="Close inspector sidebar"
                      className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs border-0 p-0 cursor-default"
                      onClick={() => setIsMobileSidebarOpen(false)}
                    />
                    <div className="fixed inset-y-0 left-0 z-40 flex h-full shadow-2xl">
                      <Sidebar
                        currentSolid={currentSolid}
                        onSelectSolid={handleSelectSolid}
                        dimensions={dimensions}
                        onUpdateDimensions={setDimensions}
                        rotation={rotation}
                        onUpdateRotation={setRotation}
                        onResetRotation={handleResetRotation}
                        theme={theme}
                        onToggleTheme={handleToggleTheme}
                        displayOptions={displayOptions}
                        onUpdateDisplayOptions={setDisplayOptions}
                        isCollapsed={false}
                        onToggleCollapse={() => setIsMobileSidebarOpen(false)}
                        onCloseMobile={() => setIsMobileSidebarOpen(false)}
                        accentId={accentId}
                      />
                    </div>
                  </>
                )}

                {/* Right Column: Non-Overlapping Sub-Bar + Main Split / 3D / 2D Stage */}
                <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
                  {/* Dedicated Studio View Switcher Bar (Never Overlaps ViewCube or Sheet!) */}
                  <div className="px-3 sm:px-4 py-1.5 border-b border-current/10 glass-panel flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
                    <div className="flex items-center gap-2 min-w-0">
                      {!isDesktop && (
                        <button
                          type="button"
                          onClick={() => setIsMobileSidebarOpen(true)}
                          className="px-3 py-1 rounded-full glass-pill-active text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Controls</span>
                        </button>
                      )}
                      <span className="text-[11px] font-medium text-[var(--ink-secondary)] truncate hidden sm:inline">
                        {customPartName || currentPreset.name}
                      </span>
                      <span className="text-[11px] font-cad-mono text-[var(--ink-muted)] hidden md:inline tabular-nums">
                        • {dimensions.length}×{dimensions.width}×{dimensions.height} mm
                      </span>
                    </div>

                    {/* Layout Mode Toggle Pill (Full 3D / Split / Full 2D Sheet) */}
                    <div className="flex items-center gap-1 p-0.5 rounded-full glass-pill shadow-sm ml-auto">
                      <button
                        type="button"
                        aria-pressed={studioLayout === '3d'}
                        onClick={() => setStudioLayout('3d')}
                        className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1.5 vd-focus-ring ${
                          studioLayout === '3d'
                            ? 'glass-pill-active'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        <Box className="w-3.5 h-3.5" />
                        <span className="sm:hidden sr-only">Full 3D</span>
                        <span className="hidden sm:inline">Full 3D</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={studioLayout === 'split'}
                        onClick={() => setStudioLayout('split')}
                        className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1.5 vd-focus-ring ${
                          studioLayout === 'split'
                            ? 'glass-pill-active'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        <Columns className="w-3.5 h-3.5" />
                        <span>Split</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={studioLayout === '2d'}
                        onClick={() => setStudioLayout('2d')}
                        className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1.5 vd-focus-ring ${
                          studioLayout === '2d'
                            ? 'glass-pill-active'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span className="sm:hidden sr-only">Full 2D Sheet</span>
                        <span className="hidden sm:inline">Full 2D Sheet</span>
                      </button>
                    </div>
                  </div>

                  <main
                    id="cad-studio-main"
                    ref={studioMainRef}
                    className="flex-1 min-h-0 relative flex flex-col lg:flex-row gap-2 lg:gap-0 p-2 sm:p-3 overflow-hidden"
                  >
                    {/* 3D Viewport Pane */}
                    {(studioLayout === 'split' || studioLayout === '3d') && (
                      <section
                        style={
                          studioLayout === 'split' && isDesktop
                            ? { width: `${splitPct}%` }
                            : { width: '100%' }
                        }
                        className={`${
                          studioLayout === 'split' && !isDesktop ? 'h-1/2 min-h-[260px]' : 'h-full'
                        } min-h-0 relative overflow-hidden flex flex-col transition-[width] duration-75`}
                      >
                        <ErrorBoundary moduleName="3D Viewport">
                          {geometry ? (
                            <Viewport3D
                              geometry={geometry}
                              dimensions={dimensions}
                              rotation={rotation}
                              theme={theme}
                              displayOptions={displayOptions}
                              onResetRotation={handleResetRotation}
                              onUpdateDisplayOptions={setDisplayOptions}
                              accentId={accentId}
                              hoveredTarget={hoveredTarget}
                              onHoverTarget={setHoveredTarget}
                            />
                          ) : (
                            <StudioSkeleton label="Preparing 3D solid..." />
                          )}
                        </ErrorBoundary>
                      </section>
                    )}

                    {/* Draggable Split Handle (Visible on desktop split mode) */}
                    {studioLayout === 'split' && (
                      <button
                        type="button"
                        aria-label={`Resize 3D and 2D panes (${Math.round(splitPct)}% 3D width, use left/right arrows)`}
                        onPointerDown={handleSplitPointerDown}
                        onPointerMove={handleSplitPointerMove}
                        onPointerUp={handleSplitPointerUp}
                        onPointerCancel={handleSplitPointerUp}
                        onKeyDown={handleSplitKeyDown}
                        className="hidden lg:flex w-3 hover:w-4 items-center justify-center cursor-col-resize group shrink-0 relative z-20 select-none touch-none -mx-1 bg-transparent border-0 p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-hex)] rounded"
                      >
                        <div className="w-[3px] h-12 rounded-full bg-current/25 group-hover:bg-[var(--accent-hex)] group-hover:scale-y-125 transition-all shadow-sm" />
                      </button>
                    )}

                    {/* 2D Orthographic Sheet Pane */}
                    {(studioLayout === 'split' || studioLayout === '2d') && (
                      <section
                        style={
                          studioLayout === 'split' && isDesktop
                            ? { width: `${100 - splitPct}%` }
                            : { width: '100%' }
                        }
                        className={`${
                          studioLayout === 'split' && !isDesktop ? 'h-1/2 min-h-[260px]' : 'h-full'
                        } min-h-0 relative overflow-hidden flex flex-col transition-[width] duration-75`}
                      >
                        <ErrorBoundary moduleName="2D Orthographic Sheet">
                          {geometry ? (
                            <OrthographicSheet
                              geometry={geometry}
                              dimensions={dimensions}
                              rotation={rotation}
                              theme={theme}
                              displayOptions={displayOptions}
                              solidName={customPartName || currentPreset.name}
                              titleBlockMeta={titleBlockMeta}
                              onUpdateTitleBlockMeta={setTitleBlockMeta}
                              accentId={accentId}
                              hoveredTarget={hoveredTarget}
                              onHoverTarget={setHoveredTarget}
                              onCanvasesReady={(canvases) => {
                                canvasesRef.current = canvases;
                              }}
                            />
                          ) : (
                            <StudioSkeleton label="Projecting 2D sheet..." />
                          )}
                        </ErrorBoundary>
                      </section>
                    )}
                  </main>
                </div>
              </div>
            )}
          </div>
        </Suspense>
      )}

      {view === 'pro-dashboard' && (
        <div className="animate-view-enter">
          <ErrorBoundary
            moduleName="Professional Sub-Dashboard"
            onResetData={handleResetProProject}
          >
            <Suspense fallback={<StudioSkeleton label="Loading Pro Builders Hub..." />}>
              <ProDashboard
                project={proProject}
                onUpdateProject={handleUpdateProProject}
                theme={theme}
                onToggleTheme={handleToggleTheme}
                accentId={accentId}
                onSelectAccent={handleSelectAccent}
                onBackToHome={() => setView('dashboard')}
                onOpenModule={handleOpenProModule}
                saveStatus={saveStatus}
                onRequestReset={() => setIsResetProjectModalOpen(true)}
                onToast={pushToast}
                onOpenShortcuts={() => setIsShortcutsOpen(true)}
                workspaceSettings={workspaceSettings}
                onUpdateWorkspaceSettings={updateWorkspaceSettings}
                onResetWorkspaceSettings={resetWorkspaceSettings}
                onFlushSave={flushSave}
                onDownloadBackup={handleDownloadRecoveryBackup}
                gallery={proGallery}
                onSelectGalleryProject={handleSelectGalleryProject}
                onCreateGalleryProject={handleCreateGalleryProject}
                onDuplicateGalleryProject={handleDuplicateGalleryProject}
                onDeleteGalleryProject={handleDeleteGalleryProject}
                onNavigateAcademicStudio={() => {
                  setActiveModule('orthographic');
                  setView('studio');
                }}
                onNavigateAcademicDashboard={() => setView('dashboard')}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
      )}

      {view === 'pro-studio' && (
        <div className="animate-view-enter">
          <ErrorBoundary
            moduleName="Professional CAD Workspace"
            onResetData={handleResetProProject}
          >
            <Suspense fallback={<StudioSkeleton label="Loading Pro CAD Workspace..." />}>
              <ProWorkspace
                project={proProject}
                onUpdateProject={handleUpdateProProject}
                initialModule={activeProModule}
                theme={theme}
                onToggleTheme={handleToggleTheme}
                accentId={accentId}
                onSelectAccent={handleSelectAccent}
                onBackToProDashboard={() => setView('pro-dashboard')}
                canUndo={canUndoPro}
                canRedo={canRedoPro}
                onUndo={handleUndoPro}
                onRedo={handleRedoPro}
                onModuleChange={setActiveProModule}
                onOpenShortcuts={() => setIsShortcutsOpen(true)}
                saveStatus={saveStatus}
                onResetProject={handleResetProProject}
                onRequestReset={() => setIsResetProjectModalOpen(true)}
                onToast={pushToast}
                workspaceSettings={workspaceSettings}
                onUpdateWorkspaceSettings={updateWorkspaceSettings}
                onResetWorkspaceSettings={resetWorkspaceSettings}
                onFlushSave={flushSave}
                onDownloadBackup={handleDownloadRecoveryBackup}
                onNavigateAcademicStudio={() => {
                  setActiveModule('orthographic');
                  setView('studio');
                }}
                onNavigateAcademicDashboard={() => setView('dashboard')}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
      )}

      <Suspense fallback={null}>
        {isAuthOpen && (
          <AuthModal
            isOpen={isAuthOpen}
            onClose={() => setIsAuthOpen(false)}
            theme={theme}
            onSelectProfile={handleAuthenticated}
            contextMessage={authContext}
            authProvider={authProvider}
          />
        )}

        {isExportModalOpen && geometry && (
          <ExportModal
            isOpen={isExportModalOpen}
            onClose={() => setIsExportModalOpen(false)}
            theme={theme}
            geometry={geometry}
            solidName={customPartName || currentPreset.name}
            dimensions={dimensions}
            rotation={rotation}
            sideViewMode={displayOptions.sideViewMode}
            titleBlockMeta={titleBlockMeta}
            titleBlockOptions={titleBlockOptions}
            onUpdateTitleBlockMeta={setTitleBlockMeta}
            onUpdateTitleBlockOptions={setTitleBlockOptions}
            onToast={pushToast}
          />
        )}

        {isSolverOpen && (
          <QuestionSolverModal
            isOpen={isSolverOpen}
            onClose={() => setIsSolverOpen(false)}
            theme={theme}
            onApplySolution={handleApplyQuestionSolution}
          />
        )}

        {isTheoryOpen && (
          <TheoryModal isOpen={isTheoryOpen} onClose={() => setIsTheoryOpen(false)} theme={theme} />
        )}

        {isQuizOpen && (
          <QuizModal isOpen={isQuizOpen} onClose={() => setIsQuizOpen(false)} theme={theme} />
        )}

        {isShortcutsOpen && (
          <ShortcutsModal
            isOpen={isShortcutsOpen}
            onClose={() => setIsShortcutsOpen(false)}
            theme={theme}
          />
        )}
      </Suspense>

      {isResetProjectModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pro-reset-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        >
          <div
            ref={resetModalRef}
            className="max-w-md w-full rounded-2xl border border-amber-500/40 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 p-5 shadow-2xl space-y-3"
          >
            <h2 id="pro-reset-dialog-title" className="text-sm font-bold">
              Reset Pro Project to Defaults?
            </h2>
            <p className="text-xs opacity-85 leading-relaxed">
              Download a JSON backup of your current project and recovery snapshots first.
              Confirming will overwrite the stored Pro project with default starter rooms and
              settings.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadRecoveryBackup}
                className="px-3.5 py-1.5 rounded-full bg-amber-700 text-white text-xs font-semibold cursor-pointer hover:bg-amber-800"
              >
                Download Backup JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  handleResetProProject();
                  setIsResetProjectModalOpen(false);
                }}
                className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white text-xs font-semibold cursor-pointer hover:bg-rose-700"
              >
                Confirm Reset Project
              </button>
              <button
                type="button"
                onClick={() => setIsResetProjectModalOpen(false)}
                className="px-3.5 py-1.5 rounded-full border border-current/25 text-xs font-semibold cursor-pointer hover:bg-current/10"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastHost
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export default App;

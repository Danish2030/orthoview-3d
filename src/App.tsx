import { useState, useMemo, useRef, useEffect, useCallback, lazy, Suspense } from 'react';
import type * as THREE from 'three';
import { ToastHost, ToastItem } from './components/ToastHost';
import { StudioSkeleton } from './components/StudioSkeleton';
import { buildHashRoute, parseHashRoute } from './utils/hashRouter';
import { useThemeAccent } from './hooks/useThemeAccent';
import { useProProjectState } from './hooks/useProProjectState';
import { useAcademicState } from './hooks/useAcademicState';
import { subscribeErrorReports } from './utils/errorReporter';
import { collectStorageBackup, CURRENT_STORAGE_SCHEMA_VERSION } from './utils/storage';
import { useWorkspaceSettings } from './utils/workspaceSettings';
import { triggerTextDownload } from './core/download';
import { localAuthProvider, LocalStorageAuthProvider } from './services/providers';
import { LandingPage } from './components/LandingPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DEFAULT_SLOTTED_CYLINDER_SPEC, SOLID_PRESETS } from './data/solidPresets';
import { Q1_DEFAULT_LINE, Q2_DEFAULT_PLANOMETRIC } from './utils/examBank';

const AcademicStudioView = lazy(() =>
  import('./components/AcademicStudioView').then((m) => ({ default: m.AcademicStudioView }))
);
const ResetProjectModal = lazy(() =>
  import('./components/ResetProjectModal').then((m) => ({ default: m.ResetProjectModal }))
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

  const [isTheoryOpen, setIsTheoryOpen] = useState<boolean>(false);
  const [isQuizOpen, setIsQuizOpen] = useState<boolean>(false);
  const [isSolverOpen, setIsSolverOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isResetProjectModalOpen, setIsResetProjectModalOpen] = useState<boolean>(false);
  const [isConfirmingRecoveryReset, setIsConfirmingRecoveryReset] = useState<boolean>(false);
  const [sharedPreviewActive, setSharedPreviewActive] = useState<boolean>(() =>
    Boolean(initialRoute.sharedProjectToken)
  );
  const [sharedProjectTokenToLoad, setSharedProjectTokenToLoad] = useState<string | null>(
    () => initialRoute.sharedProjectToken ?? null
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
    loadSharedProject,
  } = useProProjectState(handleStorageQuotaExceeded, {
    autosaveEnabled: workspaceSettings.autosaveEnabled && !sharedPreviewActive,
  });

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

  const initialStudioSyncedRef = useRef(
    !initialRoute.studioModule || initialRoute.studioModule === 'orthographic'
  );

  // Seed initial Studio sub-module once if deep-linked via hash
  useEffect(() => {
    if (initialRoute.studioModule && initialRoute.studioModule !== 'orthographic') {
      setActiveModule(initialRoute.studioModule);
    }
  }, [initialRoute.studioModule, setActiveModule]);

  // Lazy-decode shared `#project=...` URL hash without bloating landing chunk or overwriting saved projects
  useEffect(() => {
    const token = sharedProjectTokenToLoad;
    if (!token) return;
    let cancelled = false;
    import('./engine/hashCodec')
      .then(({ tryDecodeProjectFromHash }) => tryDecodeProjectFromHash(token))
      .then((res) => {
        if (cancelled) return;
        setSharedProjectTokenToLoad(null);
        if (res.ok) {
          const previewProject = {
            ...res.project,
            id: `shared-preview-${Date.now().toString(36)}`,
          };
          setSharedPreviewActive(true);
          loadSharedProject(previewProject);
          setActiveProModule('floor-plan');
          setView('pro-studio');
          pushToast({
            title: `Loaded shared project: ${previewProject.name}`,
            detail:
              'Opened from share link without overwriting your existing saved browser project.',
            tone: 'info',
          });
        } else {
          setSharedPreviewActive(false);
          pushToast({
            title: 'Invalid shared project link',
            detail: res.error,
            tone: 'warning',
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSharedProjectTokenToLoad(null);
          setSharedPreviewActive(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [sharedProjectTokenToLoad, loadSharedProject, pushToast]);

  // Bidirectional URL hash synchronization (#/studio, #/pro/floor-plan, etc.)
  useEffect(() => {
    if (typeof window === 'undefined' || sharedProjectTokenToLoad) return;
    if (!initialStudioSyncedRef.current) {
      if (activeModule === initialRoute.studioModule) {
        initialStudioSyncedRef.current = true;
      } else {
        return;
      }
    }
    const nextHash = buildHashRoute(view, activeModule, activeProModule);
    const curHash = window.location.hash || '#/';
    if (nextHash !== curHash && (window.location.hash !== '' || nextHash !== '#/')) {
      window.location.hash = nextHash;
    }
  }, [view, activeModule, activeProModule, sharedProjectTokenToLoad, initialRoute.studioModule]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      const parsed = parseHashRoute(window.location.hash);
      if (parsed.sharedProjectToken) {
        setSharedPreviewActive(true);
        setSharedProjectTokenToLoad(parsed.sharedProjectToken);
        return;
      }
      setView(parsed.view);
      if (parsed.studioModule) setActiveModule(parsed.studioModule);
      if (parsed.proModule) setActiveProModule(parsed.proModule);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [setActiveModule]);

  const handleSaveSharedCopy = useCallback(() => {
    const savedCopy = {
      ...proProject,
      id: `proj-shared-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setSharedPreviewActive(false);
    handleUpdateProProject(savedCopy);
    pushToast({
      title: 'Saved copy to your browser',
      detail: `"${savedCopy.name}" is now saved and autosave is resumed.`,
      tone: 'success',
    });
  }, [proProject, handleUpdateProProject, pushToast]);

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
            import('./utils/browserExport'),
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

  const handleQuickSolveFromDashboard = async (rawText: string) => {
    const { parseEngineeringQuestion } = await import('./utils/questionParser');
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
                    setSharedPreviewActive(false);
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
          <AcademicStudioView
            activeModule={activeModule}
            onSelectModule={setActiveModule}
            phase2Banner={phase2Banner}
            onDismissBanner={() => setPhase2Banner(null)}
            solidName={currentPreset.name}
            customPartName={customPartName}
            currentSolid={currentSolid}
            onSelectSolid={handleSelectSolid}
            geometry={geometry}
            dimensions={dimensions}
            onUpdateDimensions={setDimensions}
            rotation={rotation}
            onUpdateRotation={setRotation}
            onResetRotation={handleResetRotation}
            theme={theme}
            onToggleTheme={handleToggleTheme}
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
            onOpenTheory={() => setIsTheoryOpen(true)}
            onOpenQuiz={() => setIsQuizOpen(true)}
            onOpenSolver={handleOpenSolverGated}
            onExportSheet={handleExportSheet}
            onOpenShortcuts={() => setIsShortcutsOpen(true)}
            canUndo={academicHistory.canUndo}
            canRedo={academicHistory.canRedo}
            onUndo={academicHistory.undo}
            onRedo={academicHistory.redo}
            accentId={accentId}
            onSelectAccent={handleSelectAccent}
            displayOptions={displayOptions}
            onUpdateDisplayOptions={setDisplayOptions}
            lineParams={lineParams}
            onChangeLineParams={setLineParams}
            planometricParams={planometricParams}
            onChangePlanometricParams={setPlanometricParams}
            titleBlockMeta={titleBlockMeta}
            onUpdateTitleBlockMeta={setTitleBlockMeta}
            onToast={pushToast}
            onCanvasesReady={(canvases) => {
              canvasesRef.current = canvases;
            }}
          />
        </Suspense>
      )}

      {view === 'pro-dashboard' && (
        <div className="animate-view-enter">
          <ErrorBoundary
            moduleName="Professional Sub-Dashboard"
            onResetData={() => {
              setSharedPreviewActive(false);
              handleResetProProject();
            }}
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
                isSharedPreview={sharedPreviewActive}
                onExitSharedPreview={() => setSharedPreviewActive(false)}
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
            onResetData={() => {
              setSharedPreviewActive(false);
              handleResetProProject();
            }}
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
                onResetProject={() => {
                  setSharedPreviewActive(false);
                  handleResetProProject();
                }}
                onRequestReset={() => setIsResetProjectModalOpen(true)}
                onToast={pushToast}
                workspaceSettings={workspaceSettings}
                onUpdateWorkspaceSettings={updateWorkspaceSettings}
                onResetWorkspaceSettings={resetWorkspaceSettings}
                onFlushSave={flushSave}
                onDownloadBackup={handleDownloadRecoveryBackup}
                isSharedPreview={sharedPreviewActive}
                onSaveSharedCopy={handleSaveSharedCopy}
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
        {isResetProjectModalOpen && (
          <ResetProjectModal
            isOpen={isResetProjectModalOpen}
            onClose={() => setIsResetProjectModalOpen(false)}
            onDownloadBackup={handleDownloadRecoveryBackup}
            onConfirmReset={() => {
              setSharedPreviewActive(false);
              handleResetProProject();
            }}
          />
        )}
      </Suspense>

      <ToastHost
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export default App;

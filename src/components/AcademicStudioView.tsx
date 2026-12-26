import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';
import { Box, Columns, FileText, ListChecks, SlidersHorizontal } from 'lucide-react';
import { buildConstructionSteps, type ConstructionStep } from '../utils/constructionSteps';
import { ConstructionPlayer } from './ConstructionPlayer';
import {
  DisplayOptions,
  HighlightTarget,
  LineProblemParams,
  PlanometricParams,
  SolidDimensions,
  SolidRotation,
  SolidType,
  StudioModule,
  ThemeMode,
  UserProfile,
} from '../types';
import type { AccentId } from '../utils/accentTheme';
import type { ToastItem } from './ToastHost';
import { ErrorBoundary } from './ErrorBoundary';
import { StudioSkeleton } from './StudioSkeleton';

const Header = lazy(() => import('./Header').then((m) => ({ default: m.Header })));
const Sidebar = lazy(() => import('./Sidebar').then((m) => ({ default: m.Sidebar })));
const Viewport3D = lazy(() => import('./Viewport3D').then((m) => ({ default: m.Viewport3D })));
const OrthographicSheet = lazy(() =>
  import('./OrthographicSheet').then((m) => ({ default: m.OrthographicSheet }))
);
const LineSolverStudio = lazy(() =>
  import('./LineSolverStudio').then((m) => ({ default: m.LineSolverStudio }))
);
const PlanometricStudio = lazy(() =>
  import('./PlanometricStudio').then((m) => ({ default: m.PlanometricStudio }))
);

export interface AcademicStudioViewProps {
  activeModule: StudioModule;
  onSelectModule: (mod: StudioModule) => void;
  phase2Banner: string | null;
  onDismissBanner: () => void;
  solidName: string;
  customPartName: string | null;
  currentSolid: SolidType;
  onSelectSolid: (type: SolidType) => void;
  geometry: THREE.BufferGeometry | null;
  dimensions: SolidDimensions;
  onUpdateDimensions: (dims: SolidDimensions) => void;
  rotation: SolidRotation;
  onUpdateRotation: (rot: SolidRotation) => void;
  onResetRotation: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: UserProfile | null;
  onBackToDashboard: () => void;
  onGoHome: () => void;
  onOpenTheory: () => void;
  onOpenQuiz: () => void;
  onOpenSolver: () => void;
  onExportSheet: () => void;
  onOpenShortcuts: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  accentId: AccentId;
  onSelectAccent: (accent: AccentId) => void;
  displayOptions: DisplayOptions;
  onUpdateDisplayOptions: React.Dispatch<React.SetStateAction<DisplayOptions>>;
  lineParams: LineProblemParams;
  onChangeLineParams: (next: LineProblemParams) => void;
  planometricParams: PlanometricParams;
  onChangePlanometricParams: (next: PlanometricParams) => void;
  titleBlockMeta: import('../types').TitleBlockMeta;
  onUpdateTitleBlockMeta: (meta: import('../types').TitleBlockMeta) => void;
  onToast: (t: Omit<ToastItem, 'id'>) => void;
  onCanvasesReady: (canvases: {
    front: HTMLCanvasElement | null;
    top: HTMLCanvasElement | null;
    leftSide: HTMLCanvasElement | null;
    isometric: HTMLCanvasElement | null;
  }) => void;
}

export const AcademicStudioView: React.FC<AcademicStudioViewProps> = ({
  activeModule,
  onSelectModule,
  phase2Banner,
  onDismissBanner,
  solidName,
  customPartName,
  currentSolid,
  onSelectSolid,
  geometry,
  dimensions,
  onUpdateDimensions,
  rotation,
  onUpdateRotation,
  onResetRotation,
  theme,
  onToggleTheme,
  user,
  onBackToDashboard,
  onGoHome,
  onOpenTheory,
  onOpenQuiz,
  onOpenSolver,
  onExportSheet,
  onOpenShortcuts,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  accentId,
  onSelectAccent,
  displayOptions,
  onUpdateDisplayOptions,
  lineParams,
  onChangeLineParams,
  planometricParams,
  onChangePlanometricParams,
  titleBlockMeta,
  onUpdateTitleBlockMeta,
  onToast,
  onCanvasesReady,
}) => {
  const isDark = theme === 'blueprint';
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [hoveredTarget, setHoveredTarget] = useState<HighlightTarget>(null);
  const [studioLayout, setStudioLayout] = useState<'split' | '3d' | '2d'>('split');
  const [splitPct, setSplitPct] = useState(44);
  const [isStepGuideOpen, setIsStepGuideOpen] = useState(false);
  const isDraggingSplitRef = useRef(false);

  const orthoSteps = useMemo(
    () =>
      buildConstructionSteps({
        kind: 'orthographic',
        solidType: currentSolid,
        solidName: customPartName || solidName,
        dimensions,
        rotation,
        transferMethod: displayOptions.transferMethod,
        sideViewMode: displayOptions.sideViewMode,
      }),
    [
      currentSolid,
      customPartName,
      solidName,
      dimensions,
      rotation,
      displayOptions.transferMethod,
      displayOptions.sideViewMode,
    ]
  );

  const handleOrthoStepChange = useCallback(
    ({
      step,
      showConstructionLines,
    }: {
      step: ConstructionStep;
      showConstructionLines: boolean;
    }) => {
      setHoveredTarget(step.quadrantHighlight ?? null);
      if (displayOptions.showProjectors !== showConstructionLines) {
        onUpdateDisplayOptions((prev) => ({
          ...prev,
          showProjectors: showConstructionLines,
        }));
      }
    },
    [displayOptions.showProjectors, onUpdateDisplayOptions]
  );
  const studioMainRef = useRef<HTMLElement | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileSidebarOpen(false);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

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

  return (
    <div
      className={`w-screen h-screen flex flex-col overflow-hidden font-sans select-none transition-colors duration-300 animate-view-enter ${
        isDark ? 'dark mono-canvas-dark text-[#f4f4f6]' : 'mono-canvas-light text-[#0d0d10]'
      }`}
    >
      <Header
        activeModule={activeModule}
        onSelectModule={(mod) => {
          onSelectModule(mod);
          onDismissBanner();
        }}
        solidName={solidName}
        dimensions={dimensions}
        theme={theme}
        user={user}
        onBackToDashboard={onBackToDashboard}
        onGoHome={onGoHome}
        onToggleTheme={onToggleTheme}
        onOpenTheory={onOpenTheory}
        onOpenQuiz={onOpenQuiz}
        onOpenSolver={onOpenSolver}
        onExportSheet={onExportSheet}
        onOpenShortcuts={onOpenShortcuts}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={() => {
          onUndo();
          onToast({ title: 'Undid change', tone: 'info' });
        }}
        onRedo={() => {
          onRedo();
          onToast({ title: 'Redid change', tone: 'info' });
        }}
        isExporting={false}
        accentId={accentId}
        onSelectAccent={onSelectAccent}
      />

      {phase2Banner && (
        <div className="px-5 py-2 text-xs border-b border-current/10 glass-panel flex items-center justify-between gap-3 shrink-0">
          <span className="opacity-85">{phase2Banner}</span>
          <button
            onClick={onDismissBanner}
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
            onChangeParams={onChangeLineParams}
            theme={theme}
            studentName={user?.name}
          />
        </Suspense>
      )}

      {activeModule === 'planometric' && (
        <Suspense fallback={<StudioSkeleton label="Loading Planometric Studio..." />}>
          <PlanometricStudio
            params={planometricParams}
            onChangeParams={onChangePlanometricParams}
            theme={theme}
          />
        </Suspense>
      )}

      {activeModule === 'orthographic' && (
        <div className="flex-1 min-h-0 flex overflow-hidden relative">
          {isDesktop && (
            <Sidebar
              currentSolid={currentSolid}
              onSelectSolid={onSelectSolid}
              dimensions={dimensions}
              onUpdateDimensions={onUpdateDimensions}
              rotation={rotation}
              onUpdateRotation={onUpdateRotation}
              onResetRotation={onResetRotation}
              theme={theme}
              onToggleTheme={onToggleTheme}
              displayOptions={displayOptions}
              onUpdateDisplayOptions={onUpdateDisplayOptions}
              isCollapsed={isSidebarCollapsed}
              onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
              accentId={accentId}
            />
          )}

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
                  onSelectSolid={onSelectSolid}
                  dimensions={dimensions}
                  onUpdateDimensions={onUpdateDimensions}
                  rotation={rotation}
                  onUpdateRotation={onUpdateRotation}
                  onResetRotation={onResetRotation}
                  theme={theme}
                  onToggleTheme={onToggleTheme}
                  displayOptions={displayOptions}
                  onUpdateDisplayOptions={onUpdateDisplayOptions}
                  isCollapsed={false}
                  onToggleCollapse={() => setIsMobileSidebarOpen(false)}
                  onCloseMobile={() => setIsMobileSidebarOpen(false)}
                  accentId={accentId}
                />
              </div>
            </>
          )}

          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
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
                  {customPartName || solidName}
                </span>
                <span className="text-[11px] font-cad-mono text-[var(--ink-muted)] hidden md:inline tabular-nums">
                  • {dimensions.length}×{dimensions.width}×{dimensions.height} mm
                </span>
              </div>

              <div className="flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  data-testid="toggle-orthographic-steps"
                  aria-label="Steps construction guide"
                  aria-pressed={isStepGuideOpen}
                  onClick={() => {
                    const next = !isStepGuideOpen;
                    setIsStepGuideOpen(next);
                    if (!next) setHoveredTarget(null);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1.5 vd-focus-ring ${
                    isStepGuideOpen
                      ? 'bg-[var(--accent-hex)] text-[var(--accent-on)]'
                      : 'glass-pill text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="sm:hidden sr-only">Steps</span>
                  <span className="hidden sm:inline">Steps</span>
                </button>

                <div className="flex items-center gap-1 p-0.5 rounded-full glass-pill shadow-sm">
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
            </div>

            {isStepGuideOpen && (
              <div className="px-3 pt-2 shrink-0 z-20">
                <ConstructionPlayer
                  steps={orthoSteps}
                  title="Orthographic Solid Construction Engine"
                  isDark={isDark}
                  onStepChange={handleOrthoStepChange}
                />
              </div>
            )}

            <main
              id="cad-studio-main"
              ref={studioMainRef}
              className="flex-1 min-h-0 relative flex flex-col lg:flex-row gap-2 lg:gap-0 p-2 sm:p-3 overflow-hidden"
            >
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
                        onResetRotation={onResetRotation}
                        onUpdateDisplayOptions={onUpdateDisplayOptions}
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
                        solidName={customPartName || solidName}
                        titleBlockMeta={titleBlockMeta}
                        onUpdateTitleBlockMeta={onUpdateTitleBlockMeta}
                        accentId={accentId}
                        hoveredTarget={hoveredTarget}
                        onHoverTarget={setHoveredTarget}
                        onCanvasesReady={onCanvasesReady}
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
  );
};

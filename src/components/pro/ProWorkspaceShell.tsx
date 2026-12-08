import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  Grid3X3,
  Layers,
  Magnet,
  Maximize2,
  MousePointer2,
  Move,
  PanelRightClose,
  PanelRightOpen,
  Sliders,
  X,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
} from 'lucide-react';
import { CadLayerId, DEFAULT_CAD_LAYERS, UnitSystem } from '../../types/pro';
import {
  SNAP_INTERVAL_OPTIONS,
  DRAWING_SCALE_OPTIONS,
  WorkspaceSettings,
} from '../../utils/workspaceSettings';
import { formatLength } from '../../utils/proUnits';
import {
  BottomSheet,
  Drawer,
  IconButton,
  StatusBar,
  StatusBarDivider,
  StatusBarItem,
  Toolbar,
  ToolbarSeparator,
} from '../ui';
import { ViewportRenderModeControl } from './ViewportRenderModeControl';

export type ProToolId = 'select' | 'pan';

export interface ProCursorCoordMm {
  x: number;
  y: number;
}

/**
 * Converts a mouse pointer position inside an SVG drawing element into snapped/rounded millimeter coordinates.
 */
export function getSvgCursorCoordMm(
  e: React.MouseEvent<SVGSVGElement>,
  snapMm?: number
): ProCursorCoordMm | null {
  const svg = e.currentTarget;
  if (!svg || typeof svg.createSVGPoint !== 'function') return null;
  const ctm = svg.getScreenCTM?.();
  if (!ctm) return null;
  try {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const transformed = pt.matrixTransform(ctm.inverse());
    if (!Number.isFinite(transformed.x) || !Number.isFinite(transformed.y)) return null;
    const step = snapMm && snapMm > 0 ? snapMm : 1;
    return {
      x: Math.round(transformed.x / step) * step,
      y: Math.round(transformed.y / step) * step,
    };
  } catch {
    return null;
  }
}

export interface ProWorkspaceShellProps {
  moduleTitle: string;
  inspectorTitle: string;
  inspectorCloseLabel: string;
  isDark: boolean;
  unitSystem: UnitSystem;
  settings: WorkspaceSettings;
  onUpdateSettings: (updater: Partial<WorkspaceSettings>) => void;
  activeLayers?: CadLayerId[];
  onToggleLayer?: (layerId: CadLayerId) => void;
  zoom?: number;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onZoomReset?: () => void;
  cursorCoord?: ProCursorCoordMm | null;
  viewportToolbarLeft?: React.ReactNode;
  viewportToolbarRight?: React.ReactNode;
  inspectorHeaderActions?: React.ReactNode;
  inspectorContent: React.ReactNode;
  isInspectorOpenMobile: boolean;
  onSetInspectorOpenMobile: (open: boolean) => void;
  activeTool?: ProToolId;
  onSelectTool?: (tool: ProToolId) => void;
  webglFallbackReason?: string | null;
  statusExtra?: React.ReactNode;
  children: React.ReactNode;
}

function useMediaMatches(query: string, fallback: boolean): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return fallback;
    }
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const update = () => setMatches(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, [query]);

  return matches;
}

/**
 * Shared Pro workstation layout wrapping every CAD module (`S2-01` / `A3` / `S3-05`):
 * left tool rail, center viewport header with `Technical | Shaded | Realistic` switch,
 * single-mounted right `<aside>` / mobile `<BottomSheet>` inspector, and bottom `StatusBar`.
 */
export const ProWorkspaceShell: React.FC<ProWorkspaceShellProps> = ({
  moduleTitle,
  inspectorTitle,
  inspectorCloseLabel,
  isDark,
  unitSystem,
  settings,
  onUpdateSettings,
  activeLayers,
  onToggleLayer,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  cursorCoord,
  viewportToolbarLeft,
  viewportToolbarRight,
  inspectorHeaderActions,
  inspectorContent,
  isInspectorOpenMobile,
  onSetInspectorOpenMobile,
  activeTool: controlledTool,
  onSelectTool,
  webglFallbackReason,
  statusExtra,
  children,
}) => {
  const isDesktopLg = useMediaMatches('(min-width: 1024px)', true);
  const isTabletUp = useMediaMatches('(min-width: 640px)', true);
  const [internalTool, setInternalTool] = useState<ProToolId>('select');
  const [isDesktopInspectorOpen, setIsDesktopInspectorOpen] = useState<boolean>(true);
  const [inspectorTab, setInspectorTab] = useState<'properties' | 'layers'>('properties');
  const panelHeadingId = useId();

  const activeTool = controlledTool ?? internalTool;
  const setTool = (next: ProToolId) => {
    if (onSelectTool) {
      onSelectTool(next);
    } else {
      setInternalTool(next);
    }
  };

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'g') {
        e.preventDefault();
        onUpdateSettings({ gridVisible: !settings.gridVisible });
      } else if (key === 'i') {
        e.preventDefault();
        if (isDesktopLg) {
          setIsDesktopInspectorOpen((prev) => !prev);
        } else {
          onSetInspectorOpenMobile(!isInspectorOpenMobile);
        }
      } else if ((e.key === '+' || e.key === '=') && onZoomIn) {
        e.preventDefault();
        onZoomIn();
      } else if (e.key === '-' && onZoomOut) {
        e.preventDefault();
        onZoomOut();
      } else if (e.key === '0' && onZoomReset) {
        e.preventDefault();
        onZoomReset();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [
    isDesktopLg,
    isInspectorOpenMobile,
    onSetInspectorOpenMobile,
    onUpdateSettings,
    onZoomIn,
    onZoomOut,
    onZoomReset,
    settings.gridVisible,
  ]);

  const handleCycleSnap = () => {
    const idx = SNAP_INTERVAL_OPTIONS.indexOf(settings.snapMm);
    const next = SNAP_INTERVAL_OPTIONS[(idx + 1) % SNAP_INTERVAL_OPTIONS.length];
    onUpdateSettings({ snapMm: next });
  };

  const handleCycleScale = () => {
    const idx = DRAWING_SCALE_OPTIONS.indexOf(settings.drawingScale);
    const next = DRAWING_SCALE_OPTIONS[(idx + 1) % DRAWING_SCALE_OPTIONS.length];
    onUpdateSettings({ drawingScale: next });
  };

  const coordDisplay = useMemo(() => {
    if (!cursorCoord) return 'X: --  Y: --';
    return `X: ${formatLength(cursorCoord.x, unitSystem)}  Y: ${formatLength(cursorCoord.y, unitSystem)}`;
  }, [cursorCoord, unitSystem]);

  const toolButtons = (orientation: 'vertical' | 'horizontal') => (
    <Toolbar
      aria-label={`${moduleTitle} drafting tools`}
      orientation={orientation}
      className={
        orientation === 'vertical'
          ? 'w-10 py-1.5 px-1 border-0 shadow-none bg-transparent'
          : 'py-1 px-1.5'
      }
    >
      <IconButton
        aria-label="Select and inspect tool"
        aria-pressed={activeTool === 'select'}
        size="xs"
        variant={activeTool === 'select' ? 'primary' : 'ghost'}
        onClick={() => setTool('select')}
        title="Select / Inspect"
      >
        <MousePointer2 className="w-3.5 h-3.5" />
      </IconButton>
      <IconButton
        aria-label="Pan and orbit view tool"
        aria-pressed={activeTool === 'pan'}
        size="xs"
        variant={activeTool === 'pan' ? 'primary' : 'ghost'}
        onClick={() => setTool('pan')}
        title="Pan / Orbit"
      >
        <Move className="w-3.5 h-3.5" />
      </IconButton>

      {(onZoomIn || onZoomOut || onZoomReset) && (
        <>
          <ToolbarSeparator orientation={orientation === 'vertical' ? 'horizontal' : 'vertical'} />
          {onZoomIn && (
            <IconButton
              aria-label="Zoom in (+)"
              size="xs"
              variant="ghost"
              onClick={onZoomIn}
              title="Zoom In (+)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </IconButton>
          )}
          {onZoomOut && (
            <IconButton
              aria-label="Zoom out (-)"
              size="xs"
              variant="ghost"
              onClick={onZoomOut}
              title="Zoom Out (-)"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </IconButton>
          )}
          {onZoomReset && (
            <IconButton
              aria-label="Reset zoom to fit sheet (0)"
              size="xs"
              variant="ghost"
              onClick={onZoomReset}
              title="Fit View (0)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </IconButton>
          )}
        </>
      )}

      <ToolbarSeparator orientation={orientation === 'vertical' ? 'horizontal' : 'vertical'} />
      <IconButton
        aria-label={settings.gridVisible ? 'Hide drafting grid (G)' : 'Show drafting grid (G)'}
        aria-pressed={settings.gridVisible}
        size="xs"
        variant={settings.gridVisible ? 'secondary' : 'ghost'}
        onClick={() => onUpdateSettings({ gridVisible: !settings.gridVisible })}
        title={`Drafting Grid: ${settings.gridVisible ? 'On' : 'Off'} (G)`}
      >
        <Grid3X3 className="w-3.5 h-3.5" />
      </IconButton>
      <IconButton
        aria-label={`Snap interval ${settings.snapMm} mm — click to cycle`}
        size="xs"
        variant="ghost"
        onClick={handleCycleSnap}
        title={`Snap: ${settings.snapMm} mm (click to cycle)`}
      >
        <Magnet className="w-3.5 h-3.5" />
      </IconButton>
    </Toolbar>
  );

  const layersBody = activeLayers ? (
    <div className="space-y-1.5" role="region" aria-label="CAD Layer Visibility">
      <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)] text-[11px] font-cad-mono text-[var(--ink-muted)]">
        <span>CAD LAYERS</span>
        <span>
          {activeLayers.length}/{DEFAULT_CAD_LAYERS.length} visible
        </span>
      </div>
      {DEFAULT_CAD_LAYERS.map((layer) => {
        const isVisible = activeLayers.includes(layer.id);
        return (
          <button
            key={layer.id}
            type="button"
            disabled={!onToggleLayer}
            onClick={() => onToggleLayer?.(layer.id)}
            className={`w-full px-2.5 py-2 rounded-xl text-xs flex items-center justify-between transition-colors ${
              onToggleLayer ? 'cursor-pointer' : 'cursor-default'
            } ${
              isVisible
                ? isDark
                  ? 'bg-white/10 text-white'
                  : 'bg-black/5 text-black'
                : 'opacity-45 hover:opacity-75'
            } vd-focus-ring`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: layer.color }}
              />
              <span className="font-cad-mono text-[11px] truncate">{layer.label}</span>
            </span>
            {isVisible ? (
              <Eye className="w-3.5 h-3.5 opacity-80 shrink-0" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 opacity-45 shrink-0" />
            )}
          </button>
        );
      })}
    </div>
  ) : null;

  const inspectorInner = (
    <>
      {activeLayers && (
        <div
          role="tablist"
          aria-label="Inspector section switch"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inspectorTab === 'properties'}
            onClick={() => setInspectorTab('properties')}
            className={`py-1 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer vd-focus-ring ${
              inspectorTab === 'properties'
                ? 'bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            Properties
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inspectorTab === 'layers'}
            onClick={() => setInspectorTab('layers')}
            className={`py-1 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer vd-focus-ring ${
              inspectorTab === 'layers'
                ? 'bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>Layers ({activeLayers.length})</span>
          </button>
        </div>
      )}
      {inspectorTab === 'layers' && layersBody ? layersBody : inspectorContent}
    </>
  );

  return (
    <div className="w-full h-full min-h-0 flex flex-col overflow-hidden relative">
      {/* Main Studio Body Row: Left Tool Palette + Center Viewport + Right Desktop Inspector */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Desktop Left Drafting Tool Palette (Extensible for Stage 3+ CAD Tools) */}
        {isDesktopLg && (
          <div
            aria-label="Left drafting tool palette"
            data-testid="pro-left-tool-palette"
            className="w-12 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--surface-panel)] flex flex-col items-center py-2 gap-2 z-20"
          >
            {toolButtons('vertical')}
          </div>
        )}

        {/* Center Viewport Area */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col h-full overflow-hidden relative">
          {/* Center Viewport Control Strip */}
          {isDesktopLg ? (
            <div className="px-4 py-2 z-20 shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-panel)]/85 backdrop-blur-sm">
              <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2">
                {viewportToolbarLeft}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                {viewportToolbarRight}
                <ViewportRenderModeControl
                  value={webglFallbackReason ? 'technical' : settings.renderMode}
                  onChange={(mode) => onUpdateSettings({ renderMode: mode })}
                  disabledModes={webglFallbackReason ? ['shaded', 'realistic'] : undefined}
                  fallbackReason={webglFallbackReason ?? undefined}
                />
                <button
                  type="button"
                  onClick={() => setIsDesktopInspectorOpen((prev) => !prev)}
                  aria-expanded={isDesktopInspectorOpen}
                  aria-label={
                    isDesktopInspectorOpen ? 'Collapse inspector panel' : 'Expand inspector panel'
                  }
                  title={`${isDesktopInspectorOpen ? 'Hide' : 'Show'} Inspector (I)`}
                  className="px-2.5 py-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:border-[var(--border-strong)] vd-focus-ring"
                >
                  {isDesktopInspectorOpen ? (
                    <PanelRightClose className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <PanelRightOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden xl:inline">Inspector</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="px-2.5 py-2 z-20 shrink-0 flex flex-col gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-panel)]/90 backdrop-blur-sm">
              <div className="flex flex-wrap items-center justify-between gap-1.5 w-full min-w-0">
                <div
                  className="min-w-0 max-w-full overflow-x-auto scrollbar-none"
                  data-testid="pro-compact-tool-palette"
                >
                  {toolButtons('horizontal')}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 max-w-full ml-auto">
                  <ViewportRenderModeControl
                    value={webglFallbackReason ? 'technical' : settings.renderMode}
                    onChange={(mode) => onUpdateSettings({ renderMode: mode })}
                    disabledModes={webglFallbackReason ? ['shaded', 'realistic'] : undefined}
                    fallbackReason={webglFallbackReason ?? undefined}
                  />
                  <button
                    type="button"
                    onClick={() => onSetInspectorOpenMobile(true)}
                    className="px-2.5 py-1 rounded-full glass-pill-active text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 vd-focus-ring"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Inspector</span>
                  </button>
                </div>
              </div>
              {(viewportToolbarLeft || viewportToolbarRight) && (
                <div className="flex flex-wrap items-center justify-between gap-2 w-full min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
                    {viewportToolbarLeft}
                  </div>
                  {viewportToolbarRight && (
                    <div className="flex items-center gap-1.5 shrink-0">{viewportToolbarRight}</div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Primary Center Drawing / 3D Canvas Stage */}
          <div
            data-grid-visible={settings.gridVisible ? 'true' : 'false'}
            data-active-tool={activeTool}
            className="flex-1 min-h-0 flex flex-col overflow-hidden relative"
          >
            {children}
          </div>
        </div>

        {/* Desktop Right Inspector Panel (<aside>, collapsible) */}
        {isDesktopLg && isDesktopInspectorOpen && (
          <aside
            aria-labelledby={panelHeadingId}
            className="w-80 border-l border-[var(--border-subtle)] glass-panel p-4 flex flex-col gap-3.5 overflow-y-auto shrink-0 custom-scrollbar"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Sliders className="w-4 h-4 text-[var(--accent-hex)] shrink-0" />
                <span id={panelHeadingId} className="font-semibold text-sm truncate">
                  {inspectorTitle}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {inspectorHeaderActions}
                <IconButton
                  aria-label="Collapse inspector sidebar"
                  size="xs"
                  variant="ghost"
                  onClick={() => setIsDesktopInspectorOpen(false)}
                  title="Collapse Inspector (I)"
                >
                  <PanelRightClose className="w-3.5 h-3.5" />
                </IconButton>
              </div>
            </div>
            {inspectorInner}
          </aside>
        )}
      </div>

      {/* Tablet (>=640px, <1024px) & Mobile (<640px) Single-Mounted Inspector Overlay */}
      {!isDesktopLg &&
        isInspectorOpenMobile &&
        (isTabletUp ? (
          <Drawer
            open={isInspectorOpenMobile}
            onClose={() => onSetInspectorOpenMobile(false)}
            title={inspectorTitle}
            side="right"
            widthClassName="w-80 sm:w-96 max-w-[92vw]"
          >
            <div className="space-y-3.5">
              {inspectorHeaderActions && (
                <div className="flex items-center justify-end gap-1.5">
                  {inspectorHeaderActions}
                </div>
              )}
              {inspectorInner}
            </div>
          </Drawer>
        ) : (
          <BottomSheet
            open={isInspectorOpenMobile}
            onClose={() => onSetInspectorOpenMobile(false)}
            title={inspectorTitle}
            height="full"
          >
            <div className="space-y-3.5">
              {inspectorHeaderActions && (
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                  <span className="text-[11px] font-cad-mono text-[var(--ink-muted)]">ACTIONS</span>
                  <div className="flex items-center gap-1.5">{inspectorHeaderActions}</div>
                </div>
              )}
              {inspectorInner}
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  aria-label={`Done — ${inspectorCloseLabel}`}
                  onClick={() => onSetInspectorOpenMobile(false)}
                  className="px-3.5 py-1.5 rounded-full border border-[var(--border-subtle)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Done</span>
                </button>
              </div>
            </div>
          </BottomSheet>
        ))}

      {/* Bottom Pro Workstation Status Bar (`S2-01` / `A3`) */}
      <StatusBar data-testid="pro-status-bar" className="shrink-0 overflow-x-hidden">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 overflow-hidden">
          <StatusBarItem value={coordDisplay} className="truncate" />
          <StatusBarDivider />
          <button
            type="button"
            onClick={() => onUpdateSettings({ gridVisible: !settings.gridVisible })}
            aria-pressed={settings.gridVisible}
            className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--ink-primary)] hover:text-[var(--accent-ink)] cursor-pointer vd-focus-ring rounded px-1"
            title="Toggle drafting grid (G)"
          >
            <span className="text-[var(--ink-muted)]">Grid</span>{' '}
            <span className="font-semibold">{settings.gridVisible ? 'On' : 'Off'}</span>
          </button>
          <StatusBarDivider />
          <button
            type="button"
            onClick={handleCycleSnap}
            className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-[var(--ink-primary)] hover:text-[var(--accent-ink)] cursor-pointer vd-focus-ring rounded px-1"
            title="Click to cycle snap grid spacing"
          >
            <span className="text-[var(--ink-muted)]">Snap</span>{' '}
            <span className="font-semibold vd-num-tabular">{settings.snapMm} mm</span>
          </button>
          <span className="hidden sm:inline-flex">
            <StatusBarDivider />
          </span>
          <StatusBarItem
            label="Units"
            value={unitSystem === 'metric' ? 'MM' : 'FT-IN'}
            className="hidden md:inline-flex"
          />
          <span className="hidden md:inline-flex">
            <StatusBarDivider />
          </span>
          <button
            type="button"
            onClick={handleCycleScale}
            className="hidden lg:inline-flex items-center gap-1 text-[11px] font-mono text-[var(--ink-primary)] hover:text-[var(--accent-ink)] cursor-pointer vd-focus-ring rounded px-1"
            title="Click to cycle default drawing scale"
          >
            <span className="text-[var(--ink-muted)]">Scale</span>{' '}
            <span className="font-semibold vd-num-tabular">{settings.drawingScale}</span>
          </button>
          {typeof zoom === 'number' && (
            <>
              <span className="hidden sm:inline-flex">
                <StatusBarDivider />
              </span>
              <StatusBarItem
                label="Zoom"
                value={`${Math.round(zoom * 100)}%`}
                className="hidden sm:inline-flex"
              />
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {statusExtra && <span className="hidden lg:inline-flex">{statusExtra}</span>}
          <StatusBarItem
            value={
              (webglFallbackReason ? 'technical' : settings.renderMode) === 'realistic'
                ? 'Realistic'
                : (webglFallbackReason ? 'technical' : settings.renderMode) === 'shaded'
                  ? 'Shaded'
                  : 'Technical'
            }
          />
        </div>
      </StatusBar>
    </div>
  );
};

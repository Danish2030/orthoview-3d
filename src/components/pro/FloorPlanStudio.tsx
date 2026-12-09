import React, { useState, useMemo, lazy, Suspense } from 'react';
import { Camera, Plus, Trash2, DoorOpen, LayoutTemplate } from 'lucide-react';
import { FormulaTooltip } from './FormulaTooltip';
import type { RenderHostHandle } from '../../render/core/RenderHost';
import {
  CadLayerId,
  ExteriorCameraPreset,
  FloorPlanLevel,
  ProProjectState,
  ProRoom,
} from '../../types/pro';
import { ThemeMode } from '../../types';
import { AccentId, getResolvedAccent } from '../../utils/accentTheme';
import { PRO_STARTER_PRESETS, ProPresetId, applyStarterPreset } from '../../utils/proPresets';
import { formatLength, formatArea } from '../../utils/proUnits';
import { computeBuildingMetrics } from '../../utils/proMetrics';
import { buildFloorPlanGeometry, buildWallSolidSpans } from '../../utils/floorPlanGeometry';
import { DEFAULT_WORKSPACE_SETTINGS, WorkspaceSettings } from '../../utils/workspaceSettings';
import { ProCursorCoordMm, ProWorkspaceShell, getSvgCursorCoordMm } from './ProWorkspaceShell';
import type { HistoryUpdateOptions } from '../../hooks/useHistory';
import type { ToastItem } from '../ToastHost';
import type { TextureFallbackEvent } from '../../render/assets/textureLoader';
import { StudioSkeleton } from '../StudioSkeleton';

const FloorPlan3DCanvas = lazy(() =>
  import('./FloorPlan3DCanvas').then((m) => ({ default: m.FloorPlan3DCanvas }))
);
const MaterialPicker = lazy(() =>
  import('../render/MaterialPicker').then((m) => ({ default: m.MaterialPicker }))
);
const ExteriorControls = lazy(() =>
  import('../render/ExteriorControls').then((m) => ({ default: m.ExteriorControls }))
);
const InteriorControls = lazy(() =>
  import('../render/InteriorControls').then((m) => ({ default: m.InteriorControls }))
);
const RenderExportModal = lazy(() =>
  import('../render/RenderExportModal').then((m) => ({ default: m.RenderExportModal }))
);

interface FloorPlanStudioProps {
  project: ProProjectState;
  onUpdateProject: (next: ProProjectState, options?: HistoryUpdateOptions) => void;
  theme: ThemeMode;
  accentId: AccentId;
  activeLayers: CadLayerId[];
  onToggleLayer?: (layerId: CadLayerId) => void;
  settings?: WorkspaceSettings;
  onUpdateSettings?: (updater: Partial<WorkspaceSettings>) => void;
  onToast?: (toast: Omit<ToastItem, 'id'>) => void;
}

const renderRoomFurniture = (
  name: string,
  x: number,
  y: number,
  w: number,
  d: number,
  isDark: boolean
) => {
  const lower = name.toLowerCase();
  const stroke = isDark ? 'rgba(228,228,231,0.35)' : 'rgba(15,23,42,0.35)';
  const fill = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.05)';
  const cx = x + w / 2;

  if (lower.includes('bed')) {
    const bw = Math.min(1800, w * 0.48);
    const bd = Math.min(2000, d * 0.5);
    const bx = cx - bw / 2;
    const by = y + 360;
    return (
      <g stroke={stroke} fill={fill} strokeWidth="22" pointerEvents="none">
        <rect x={bx} y={by} width={bw} height={bd} rx="60" />
        <rect x={bx + 120} y={by + 90} width={bw / 2 - 180} height={320} rx="50" />
        <rect x={bx + bw / 2 + 60} y={by + 90} width={bw / 2 - 180} height={320} rx="50" />
        <line x1={bx} y1={by + 560} x2={bx + bw} y2={by + 560} />
      </g>
    );
  }
  if (lower.includes('living') || lower.includes('hall')) {
    const sw = Math.min(2200, w * 0.52);
    return (
      <g stroke={stroke} fill={fill} strokeWidth="22" pointerEvents="none">
        {/* L-Sofa + Coffee Table */}
        <rect x={x + 420} y={y + 420} width={sw} height={700} rx="80" />
        <rect x={x + 420} y={y + 1120} width={700} height={1100} rx="80" />
        <rect x={x + 1350} y={y + 1350} width={950} height={620} rx="60" />
      </g>
    );
  }
  if (lower.includes('kitchen')) {
    return (
      <g stroke={stroke} fill={fill} strokeWidth="22" pointerEvents="none">
        {/* L-shaped Kitchen Counter + 4-Burner Hob + Sink */}
        <path
          d={`M ${x + 280} ${y + 280} H ${x + w - 280} V ${y + 880} H ${x + 880} V ${y + d - 280} H ${x + 280} Z`}
        />
        <circle cx={x + w - 700} cy={y + 520} r="90" />
        <circle cx={x + w - 480} cy={y + 520} r="90" />
        <circle cx={x + w - 700} cy={y + 720} r="90" />
        <circle cx={x + w - 480} cy={y + 720} r="90" />
        <rect x={x + 380} y={y + 1150} width={400} height={680} rx="40" />
      </g>
    );
  }
  if (lower.includes('bath') || lower.includes('toilet') || lower.includes('wc')) {
    return (
      <g stroke={stroke} fill={fill} strokeWidth="22" pointerEvents="none">
        <rect x={x + 340} y={y + 340} width={380} height={220} rx="30" />
        <ellipse cx={x + 530} cy={y + 760} rx="180" ry="240" />
        <ellipse cx={x + w - 520} cy={y + 520} rx="220" ry="160" />
      </g>
    );
  }
  return null;
};

export const FloorPlanStudio: React.FC<FloorPlanStudioProps> = ({
  project,
  onUpdateProject,
  theme,
  accentId,
  activeLayers,
  onToggleLayer,
  settings = DEFAULT_WORKSPACE_SETTINGS,
  onUpdateSettings = () => undefined,
  onToast,
}) => {
  const isDark = theme === 'blueprint';
  const accentHex = getResolvedAccent(accentId, isDark).hex;
  const [activeFloorIdx, setActiveFloorIdx] = useState<number>(0);
  const [selectedRoomId, setSelectedRoomId] = useState<string>(project.rooms[0]?.id || '');
  const [inspectorSection, setInspectorSection] = useState<
    'rooms' | 'materials' | 'exterior' | 'interior'
  >('rooms');
  const [walkthroughActive, setWalkthroughActive] = useState(false);
  const [walkthroughRoomReq, setWalkthroughRoomReq] = useState<{
    roomId?: string;
    nonce: number;
  } | null>(null);
  const [cameraPresetReq, setCameraPresetReq] = useState<{
    preset: ExteriorCameraPreset;
    nonce: number;
  } | null>(null);
  const [viewMode, setViewMode] = useState<'2d' | 'split' | '3d'>('split');
  const [isRenderExportOpen, setIsRenderExportOpen] = useState(false);
  const [renderHost, setRenderHost] = useState<RenderHostHandle | null>(null);
  const [webglFallbackReason, setWebglFallbackReason] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [cursorCoord, setCursorCoord] = useState<ProCursorCoordMm | null>(null);
  const [panOffsetMm, setPanOffsetMm] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeTool, setActiveTool] = useState<'select' | 'pan'>('select');
  const [dragPanStart, setDragPanStart] = useState<{
    clientX: number;
    clientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const metrics = useMemo(() => computeBuildingMetrics(project), [project]);
  const numFloors = metrics.numFloors;
  const safeFloorIdx = Math.min(activeFloorIdx, numFloors - 1);

  const explicitFloor = useMemo(
    () => project.floorPlans?.find((lvl) => lvl.floorIndex === safeFloorIdx),
    [project.floorPlans, safeFloorIdx]
  );

  const activeRooms = useMemo(() => {
    if (explicitFloor?.rooms && explicitFloor.rooms.length > 0) {
      return explicitFloor.rooms;
    }
    return project.rooms;
  }, [explicitFloor, project.rooms]);

  const activeFloorMetrics = metrics.floorMetrics[safeFloorIdx] ?? metrics.floorMetrics[0];

  const selectedRoom = useMemo(
    () => activeRooms.find((r) => r.id === selectedRoomId) || activeRooms[0],
    [activeRooms, selectedRoomId]
  );

  const floorPlanGeometry = useMemo(
    () => buildFloorPlanGeometry(activeRooms, project.buildingLevels.floorHeightMm ?? 3000),
    [activeRooms, project.buildingLevels.floorHeightMm]
  );

  // Unified Net Clear, RERA-style Carpet & Built-Up Areas + bounding coordinates (matches ProDashboard & BOQ)
  const { netClearFloorAreaSqM, reraCarpetAreaSqM, builtUpAreaSqM, minX, minY, maxX, maxY } =
    useMemo(
      () => ({
        netClearFloorAreaSqM: metrics.totalNetClearFloorAreaSqM,
        reraCarpetAreaSqM: metrics.totalReraCarpetAreaSqM,
        builtUpAreaSqM: metrics.totalBuiltUpAreaSqM,
        minX: floorPlanGeometry.minX,
        minY: floorPlanGeometry.minY,
        maxX: floorPlanGeometry.maxX,
        maxY: floorPlanGeometry.maxY,
      }),
      [
        metrics.totalNetClearFloorAreaSqM,
        metrics.totalReraCarpetAreaSqM,
        metrics.totalBuiltUpAreaSqM,
        floorPlanGeometry,
      ]
    );

  const materializeFloorPlans = (): FloorPlanLevel[] => {
    const existing = project.floorPlans ?? [];
    const levels: FloorPlanLevel[] = [];
    for (let i = 0; i < numFloors; i++) {
      const found = existing.find((l) => l.floorIndex === i);
      if (found) {
        levels.push(found);
      } else {
        levels.push({
          id: `floor-${i}`,
          floorIndex: i,
          label: i === 0 ? 'Ground Floor' : `Floor ${i + 1}`,
          rooms: project.rooms.map((r) => ({
            ...r,
            doors: r.doors.map((d) => ({ ...d })),
            windows: r.windows.map((w) => ({ ...w })),
          })),
        });
      }
    }
    return levels;
  };

  const commitFloorRooms = (nextFloorRooms: ProRoom[]) => {
    const hasCustom = Boolean(project.floorPlans && project.floorPlans.length > 0);
    if (!hasCustom && safeFloorIdx === 0) {
      onUpdateProject({ ...project, rooms: nextFloorRooms });
      return;
    }
    const levels = materializeFloorPlans().map((lvl) =>
      lvl.floorIndex === safeFloorIdx ? { ...lvl, rooms: nextFloorRooms } : lvl
    );
    const groundRooms = safeFloorIdx === 0 ? nextFloorRooms : project.rooms;
    onUpdateProject({
      ...project,
      rooms: groundRooms,
      floorPlans: levels,
    });
  };

  const handleUpdateFloorVoid = (field: 'stairVoidSqM' | 'liftVoidSqM', rawVal: string) => {
    if (safeFloorIdx < 1) return;
    const parsed = rawVal.trim() === '' ? 0 : Number(rawVal);
    const cleanVal = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    const levels = materializeFloorPlans().map((lvl) =>
      lvl.floorIndex === safeFloorIdx ? { ...lvl, [field]: cleanVal } : lvl
    );
    onUpdateProject({ ...project, floorPlans: levels });
  };

  // Update a single room on active floor
  const handleUpdateRoom = (updated: ProRoom) => {
    const nextRooms = activeRooms.map((r) => (r.id === updated.id ? updated : r));
    commitFloorRooms(nextRooms);
  };

  // Add Room on active floor
  const handleAddRoom = () => {
    const newId = `room-${Date.now()}`;
    const newRoom: ProRoom = {
      id: newId,
      name: `New Room ${activeRooms.length + 1}`,
      x: maxX > 0 ? maxX : 0,
      y: 0,
      width: 3600,
      depth: 3000,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: `d-${Date.now()}`, wall: 'S', offset: 1000, widthMm: 900, tag: 'D2' }],
      windows: [
        {
          id: `w-${Date.now()}`,
          wall: 'N',
          offset: 1000,
          widthMm: 1200,
          sillMm: 900,
          heightMm: 1200,
          tag: 'W2',
        },
      ],
      floorType: 'vitrified',
    };
    commitFloorRooms([...activeRooms, newRoom]);
    setSelectedRoomId(newId);
  };

  // Delete Room on active floor
  const handleDeleteRoom = (id: string) => {
    if (activeRooms.length <= 1) return;
    const next = activeRooms.filter((r) => r.id !== id);
    commitFloorRooms(next);
    if (selectedRoomId === id) setSelectedRoomId(next[0].id);
  };

  // 2D Viewport Bounding centered & zoom-driven in SVG viewBox (zero CSS clipping)
  const rawW = Math.max(4000, maxX - minX);
  const rawH = Math.max(4000, maxY - minY);
  const pad = Math.max(900, Math.round(Math.max(rawW, rawH) * 0.16));
  const baseW = rawW + pad * 2;
  const baseH = rawH + pad * 2;
  const vbW = baseW / zoomLevel;
  const vbH = baseH / zoomLevel;
  const vbCx = (minX + maxX) / 2 + panOffsetMm.x;
  const vbCy = (minY + maxY) / 2 + panOffsetMm.y;
  const viewBoxStr = `${Math.round(vbCx - vbW / 2)} ${Math.round(vbCy - vbH / 2)} ${Math.round(vbW)} ${Math.round(vbH)}`;

  const gridStep = 1000;
  const gridMinX = Math.floor((minX - pad) / gridStep) * gridStep;
  const gridMaxX = Math.ceil((maxX + pad) / gridStep) * gridStep;
  const gridMinY = Math.floor((minY - pad) / gridStep) * gridStep;
  const gridMaxY = Math.ceil((maxY + pad) / gridStep) * gridStep;
  const xGridTicks: number[] = [];
  for (let gx = gridMinX; gx <= gridMaxX; gx += gridStep) xGridTicks.push(gx);
  const yGridTicks: number[] = [];
  for (let gy = gridMinY; gy <= gridMaxY; gy += gridStep) yGridTicks.push(gy);

  const showWalls = activeLayers.includes('A-WALL');
  const showDoors = activeLayers.includes('A-DOOR');
  const showDims = activeLayers.includes('A-DIMS');
  const doorStroke = isDark ? '#fbbf24' : '#d97706';
  const winStroke = isDark ? '#38bdf8' : '#0284c7';
  const dimStroke = isDark ? '#94a3b8' : '#475569';

  const viewportToolbarLeft = (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      {/* 2D / Split / 3D Mode Selector */}
      <div className="p-1 rounded-full glass-pill flex items-center gap-1 text-[11px] font-semibold shadow-sm max-w-full overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => setViewMode('2d')}
          className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            viewMode === '2d' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
          }`}
        >
          2D Plan
        </button>
        <button
          type="button"
          onClick={() => setViewMode('split')}
          className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            viewMode === 'split' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
          }`}
        >
          Split 2D/3D
        </button>
        <button
          type="button"
          onClick={() => setViewMode('3d')}
          className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            viewMode === '3d' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
          }`}
        >
          3D Model
        </button>
      </div>

      {/* Stage 9 Render Export, Turntable Video & Photo Mode Launcher */}
      <button
        type="button"
        data-testid="open-render-export"
        onClick={() => {
          if (viewMode === '2d') setViewMode('split');
          setIsRenderExportOpen(true);
        }}
        className="px-3 py-1.5 rounded-full glass-pill hover:bg-current/10 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 vd-focus-ring"
      >
        <Camera className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Render &amp; Photo</span>
      </button>

      {/* Floor Selector when multi-storey (per-floor plan + void editing) */}
      {numFloors > 1 && (
        <div
          className="p-1 rounded-full glass-pill flex items-center gap-1 text-[11px] font-semibold"
          role="tablist"
          aria-label="Floor plan level selector"
        >
          {metrics.floorMetrics.map((fm) => (
            <button
              key={fm.id}
              type="button"
              role="tab"
              aria-selected={safeFloorIdx === fm.floorIndex}
              onClick={() => {
                setActiveFloorIdx(fm.floorIndex);
                const lvlRooms =
                  project.floorPlans?.find((l) => l.floorIndex === fm.floorIndex)?.rooms ??
                  project.rooms;
                if (lvlRooms.length > 0) setSelectedRoomId(lvlRooms[0].id);
              }}
              className={`px-2.5 py-1 rounded-full transition-all cursor-pointer ${
                safeFloorIdx === fm.floorIndex
                  ? 'glass-pill-active'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              {fm.floorIndex === 0 ? 'G (Flr 1)' : `Flr ${fm.floorIndex + 1}`}
            </button>
          ))}
        </div>
      )}

      {/* Area Metric Badge */}
      <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-full glass-pill text-[11px] font-medium font-cad-mono tabular-nums">
        <span className="opacity-65 inline-flex items-center gap-1 font-sans">
          Net clear floor area:
          <FormulaTooltip
            metric="Net clear floor area"
            formula="Built-Up Area minus exterior wall footprint, internal partition footprint, and upper-floor voids."
          />
        </span>
        <span style={{ color: accentHex }} className="font-bold">
          {formatArea(netClearFloorAreaSqM, project.unitSystem)}
        </span>
        <span className="opacity-30">•</span>
        <span className="opacity-65 inline-flex items-center gap-1 font-sans">
          RERA-style carpet (est.):
          <FormulaTooltip
            metric="RERA-style carpet area"
            formula="Net clear floor area + internal partition wall footprint (= Built-Up Area minus exterior walls). Estimate for non-apartment buildings."
          />
        </span>
        <span className="font-bold">{formatArea(reraCarpetAreaSqM, project.unitSystem)}</span>
        <span className="opacity-30">•</span>
        <span className="opacity-65 inline-flex items-center gap-1 font-sans">
          Built-up area:
          <FormulaTooltip
            metric="Built-up area"
            formula="Sum across floors of rectilinear room-union Shoelace areas minus upper-floor stair/lift voids."
          />
        </span>
        <span className="font-bold">{formatArea(builtUpAreaSqM, project.unitSystem)}</span>
        {numFloors > 1 && <span className="opacity-55">({numFloors}F)</span>}
      </div>

      {/* 1-Tap Starter Presets */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-2xl sm:rounded-full glass-pill text-[11px] max-w-full">
        <span className="hidden sm:flex items-center gap-1 pl-2 pr-1 text-[10px] font-cad-mono uppercase opacity-60">
          <LayoutTemplate className="w-3 h-3" />
          Templates
        </span>
        {PRO_STARTER_PRESETS.map((preset) => {
          const handleSelectPreset = (id: ProPresetId) => {
            const nextProj = applyStarterPreset(project, id);
            onUpdateProject(nextProj);
            setActiveFloorIdx(0);
            setPanOffsetMm({ x: 0, y: 0 });
            if (nextProj.rooms.length > 0) {
              setSelectedRoomId(nextProj.rooms[0].id);
            }
          };
          const isCurrent =
            (preset.id === '2bhk-villa' && project.id === 'proj-default-2bhk') ||
            project.id === `proj-${preset.id}`;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectPreset(preset.id)}
              title={`${preset.label} (${preset.areaHint})`}
              className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer shrink-0 ${
                isCurrent ? 'glass-pill-active' : 'opacity-65 hover:opacity-100 hover:bg-current/5'
              }`}
            >
              {preset.shortLabel}
            </button>
          );
        })}
      </div>
    </div>
  );

  const stageViewport = (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* 2D Floor Plan SVG Canvas */}
      {(viewMode === '2d' || viewMode === 'split') && (
        <div
          className={`relative min-h-0 overflow-hidden flex items-center justify-center select-none ${
            viewMode === 'split'
              ? 'w-full lg:w-1/2 h-1/2 lg:h-full border-b lg:border-b-0 lg:border-r border-current/10'
              : 'w-full h-full'
          }`}
        >
          {/* Zoom Controls (2D Canvas Only) */}
          <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1 p-1 rounded-full glass-pill text-xs shadow-lg">
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
              className="w-7 h-7 rounded-full flex items-center justify-center opacity-75 hover:opacity-100 cursor-pointer"
              aria-label="Zoom out floor plan"
              title="Zoom Out"
            >
              -
            </button>
            <span className="w-12 text-center tabular-nums font-cad-mono text-[11px]">
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
              className="w-7 h-7 rounded-full flex items-center justify-center opacity-75 hover:opacity-100 cursor-pointer"
              aria-label="Zoom in floor plan"
              title="Zoom In"
            >
              +
            </button>
          </div>

          <svg
            id="gfc-floor-plan-svg"
            viewBox={viewBoxStr}
            onMouseMove={(e) => {
              setCursorCoord(getSvgCursorCoordMm(e, settings.snapMm));
              if (dragPanStart && activeTool === 'pan') {
                const dx = e.clientX - dragPanStart.clientX;
                const dy = e.clientY - dragPanStart.clientY;
                const scaleFactor = vbW / Math.max(300, e.currentTarget.clientWidth || 600);
                setPanOffsetMm({
                  x: Math.round(dragPanStart.origX - dx * scaleFactor),
                  y: Math.round(dragPanStart.origY - dy * scaleFactor),
                });
              }
            }}
            onMouseDown={(e) => {
              if (activeTool === 'pan') {
                setDragPanStart({
                  clientX: e.clientX,
                  clientY: e.clientY,
                  origX: panOffsetMm.x,
                  origY: panOffsetMm.y,
                });
              }
            }}
            onMouseUp={() => setDragPanStart(null)}
            onMouseLeave={() => {
              setCursorCoord(null);
              setDragPanStart(null);
            }}
            className={`w-full h-full ${activeTool === 'pan' ? 'cursor-grab active:cursor-grabbing' : ''}`}
          >
            <defs>
              {/* Architectural Hatch Pattern for Walls */}
              <pattern
                id="brickHatch"
                width="400"
                height="400"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="400"
                  stroke={winStroke}
                  strokeWidth="40"
                  strokeOpacity="0.25"
                />
              </pattern>
            </defs>

            {/* Dynamic 1m Grid guidelines (controlled by Workspace Settings Grid toggle) */}
            {settings.gridVisible && (
              <g opacity="0.14" stroke="currentColor" strokeWidth="20" strokeDasharray="100 100">
                {xGridTicks.map((gx) => (
                  <line key={`gx-${gx}`} x1={gx} y1={gridMinY} x2={gx} y2={gridMaxY} />
                ))}
                {yGridTicks.map((gy) => (
                  <line key={`gy-${gy}`} x1={gridMinX} y1={gy} x2={gridMaxX} y2={gy} />
                ))}
              </g>
            )}

            {/* Rooms Floor Fills & Labels */}
            {activeRooms.map((room) => {
              const isSelected = room.id === selectedRoomId;
              const rm = floorPlanGeometry.roomMetricsById.get(room.id);
              const extT = room.wallExtMm;
              const intW = Math.max(100, room.width - 2 * extT);
              const intD = Math.max(100, room.depth - 2 * extT);
              const titleFont = Math.min(
                210,
                Math.max(110, Math.round(Math.min(intW, intD) * 0.085))
              );
              const subFont = Math.min(150, Math.max(85, Math.round(titleFont * 0.72)));
              const areaFont = Math.min(130, Math.max(80, Math.round(titleFont * 0.64)));
              const cx = rm ? rm.centroid.x : room.x + room.width / 2;
              const cy = rm ? rm.centroid.y : room.y + room.depth / 2;
              const roomCarpetSqM = rm ? rm.carpetAreaSqM : (intW * intD) / 1000000;
              const polyPoints = rm
                ? rm.polygon.map((p) => `${p.x},${p.y}`).join(' ')
                : `${room.x},${room.y} ${room.x + room.width},${room.y} ${room.x + room.width},${room.y + room.depth} ${room.x},${room.y + room.depth}`;

              return (
                <g
                  key={room.id}
                  onClick={() => setSelectedRoomId(room.id)}
                  className="cursor-pointer"
                >
                  {/* Room Floor Fill & Click Area */}
                  <polygon
                    points={polyPoints}
                    fill={isSelected ? 'var(--accent-soft)' : isDark ? '#18181b' : '#f8fafc'}
                    stroke={isSelected ? 'var(--accent-hex)' : isDark ? '#3f3f46' : '#cbd5e1'}
                    strokeWidth="25"
                    className="transition-colors"
                  />

                  {/* Architectural Furniture & Fixture Vector Blocks */}
                  {renderRoomFurniture(room.name, room.x, room.y, room.width, room.depth, isDark)}

                  {/* Room Label & Exact Carpet Area (Scaled to room size) */}
                  <g transform={`translate(${cx}, ${cy})`} textAnchor="middle">
                    <text
                      y={-Math.round(subFont * 0.6)}
                      fontSize={titleFont}
                      fontWeight="700"
                      fill="currentColor"
                    >
                      {room.name}
                    </text>
                    <text
                      y={Math.round(subFont * 0.9)}
                      fontSize={subFont}
                      fontWeight="600"
                      opacity="0.65"
                      fill="currentColor"
                    >
                      {formatLength(room.width, project.unitSystem)} ×{' '}
                      {formatLength(room.depth, project.unitSystem)}
                    </text>
                    <text
                      y={Math.round(subFont * 2.1)}
                      fontSize={areaFont}
                      fontWeight="600"
                      fill={accentHex}
                    >
                      {formatArea(roomCarpetSqM, project.unitSystem)}
                    </text>
                  </g>

                  {/* Outer Dimension Callouts */}
                  {showDims && isSelected && (
                    <g opacity="0.9">
                      {/* Width dimension */}
                      <line
                        x1={room.x}
                        y1={room.y - 160}
                        x2={room.x + room.width}
                        y2={room.y - 160}
                        stroke={dimStroke}
                        strokeWidth="25"
                      />
                      <text
                        x={room.x + room.width / 2}
                        y={room.y - 235}
                        fontSize="140"
                        fontWeight="600"
                        textAnchor="middle"
                        fill={dimStroke}
                      >
                        {formatLength(room.width, project.unitSystem)}
                      </text>
                      {/* Depth dimension */}
                      <line
                        x1={room.x - 160}
                        y1={room.y}
                        x2={room.x - 160}
                        y2={room.y + room.depth}
                        stroke={dimStroke}
                        strokeWidth="25"
                      />
                      <text
                        x={room.x - 230}
                        y={room.y + room.depth / 2}
                        fontSize="140"
                        fontWeight="600"
                        textAnchor="end"
                        fill={dimStroke}
                      >
                        {formatLength(room.depth, project.unitSystem)}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Deduplicated Canonical Walls (Exterior + Shared Interior, broken at openings) */}
            {showWalls && (
              <g pointerEvents="none">
                {floorPlanGeometry.walls.map((wall) =>
                  buildWallSolidSpans(wall).map((span, sIdx) => {
                    const x = wall.orientation === 'H' ? span.start : wall.x0;
                    const y = wall.orientation === 'H' ? wall.y0 : span.start;
                    const w = wall.orientation === 'H' ? span.end - span.start : wall.x1 - wall.x0;
                    const h = wall.orientation === 'H' ? wall.y1 - wall.y0 : span.end - span.start;
                    return (
                      <rect
                        key={`${wall.id}-s${sIdx}`}
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        fill="url(#brickHatch)"
                        stroke={isDark ? '#e4e4e7' : '#0f172a'}
                        strokeWidth={wall.kind === 'exterior' ? '40' : '28'}
                      />
                    );
                  })
                )}
              </g>
            )}

            {/* Canonical Doors & Windows aligned to host wall thickness */}
            {showDoors && (
              <g pointerEvents="none">
                {floorPlanGeometry.openings.map((op) => {
                  if (op.kind === 'door') {
                    let arcPath = '';
                    let labelX = op.start + 50;
                    let labelY = op.y1 + 140;
                    if (op.wallSide === 'S') {
                      arcPath = `M ${op.start} ${op.y1} L ${op.start} ${op.y1 + op.widthMm} A ${op.widthMm} ${op.widthMm} 0 0 0 ${op.end} ${op.y1}`;
                      labelX = op.start + 60;
                      labelY = op.y1 + 180;
                    } else if (op.wallSide === 'N') {
                      arcPath = `M ${op.start} ${op.y0} L ${op.start} ${op.y0 - op.widthMm} A ${op.widthMm} ${op.widthMm} 0 0 1 ${op.end} ${op.y0}`;
                      labelX = op.start + 60;
                      labelY = op.y0 - 90;
                    } else if (op.wallSide === 'W') {
                      arcPath = `M ${op.x1} ${op.start} L ${op.x1 + op.widthMm} ${op.start} A ${op.widthMm} ${op.widthMm} 0 0 0 ${op.x1} ${op.end}`;
                      labelX = op.x1 + 80;
                      labelY = op.start + 150;
                    } else {
                      arcPath = `M ${op.x0} ${op.start} L ${op.x0 - op.widthMm} ${op.start} A ${op.widthMm} ${op.widthMm} 0 0 1 ${op.x0} ${op.end}`;
                      labelX = op.x0 - 260;
                      labelY = op.start + 150;
                    }
                    return (
                      <g key={op.id}>
                        <path
                          d={arcPath}
                          fill="none"
                          stroke={doorStroke}
                          strokeWidth="25"
                          strokeDasharray="30 20"
                        />
                        <text
                          x={labelX}
                          y={labelY}
                          fontSize="135"
                          fill={doorStroke}
                          fontWeight="bold"
                        >
                          {op.tag}
                        </text>
                      </g>
                    );
                  }
                  const isHoriz = op.orientation === 'H';
                  const w = op.x1 - op.x0;
                  const h = op.y1 - op.y0;
                  return (
                    <g key={op.id}>
                      <rect
                        x={op.x0}
                        y={op.y0}
                        width={w}
                        height={h}
                        fill={isDark ? '#1e293b' : '#e0f2fe'}
                        stroke={winStroke}
                        strokeWidth="25"
                      />
                      <line
                        x1={isHoriz ? op.x0 : (op.x0 + op.x1) / 2}
                        y1={isHoriz ? (op.y0 + op.y1) / 2 : op.y0}
                        x2={isHoriz ? op.x1 : (op.x0 + op.x1) / 2}
                        y2={isHoriz ? (op.y0 + op.y1) / 2 : op.y1}
                        stroke={winStroke}
                        strokeWidth="35"
                      />
                      <text
                        x={op.x0 + 30}
                        y={op.y0 - 45}
                        fontSize="130"
                        fill={winStroke}
                        fontWeight="bold"
                      >
                        {op.tag}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}
          </svg>
        </div>
      )}

      {/* 3D Extrusion Canvas */}
      {(viewMode === '3d' || viewMode === 'split') && (
        <Suspense fallback={<StudioSkeleton label="Loading 3D Floor Plan..." />}>
          <FloorPlan3DCanvas
            rooms={activeRooms}
            floorHeightMm={project.buildingLevels.floorHeightMm ?? 3000}
            isDark={isDark}
            minX={minX}
            maxX={maxX}
            minY={minY}
            maxY={maxY}
            showWalls={showWalls}
            showDoors={showDoors}
            isSplit={viewMode === 'split'}
            mode={webglFallbackReason ? 'technical' : settings.renderMode}
            qualityPref={settings.renderQuality}
            renderConfig={project.render}
            sitePlot={project.sitePlot}
            reducedMotion={
              settings.reducedMotion === 'reduce' ||
              (settings.reducedMotion === 'system' &&
                typeof window !== 'undefined' &&
                typeof window.matchMedia === 'function' &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches)
            }
            cameraPresetRequest={cameraPresetReq}
            walkthroughActive={walkthroughActive}
            walkthroughRoomRequest={walkthroughRoomReq}
            onWalkthroughChange={setWalkthroughActive}
            onWebGLFallback={setWebglFallbackReason}
            onHostReady={setRenderHost}
            onTextureFallback={(ev: TextureFallbackEvent) => {
              onToast?.({
                title: 'Offline procedural material active',
                detail: `${ev.materialId === 'manifest' ? 'Render-pack manifest' : ev.materialId} unavailable — using seeded procedural PBR (${ev.reason}).`,
                tone: 'warning',
              });
            }}
          />
        </Suspense>
      )}
    </div>
  );

  const inspectorContent = (
    <div className="space-y-4">
      {/* Room Properties vs PBR Materials vs Exterior Solar/Site Inspector Tabs (`S4`, `S5`) */}
      <div
        role="tablist"
        aria-label="Floor Plan Inspector Sections"
        className="grid grid-cols-4 gap-1 p-1 rounded-xl glass-pill text-[10px] sm:text-[11px] font-semibold"
      >
        <button
          type="button"
          role="tab"
          aria-selected={inspectorSection === 'rooms'}
          data-testid="inspector-tab-rooms"
          onClick={() => setInspectorSection('rooms')}
          className={`py-1.5 rounded-lg transition-colors cursor-pointer vd-focus-ring ${
            inspectorSection === 'rooms' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
          }`}
        >
          Rooms
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={inspectorSection === 'materials'}
          data-testid="inspector-tab-materials"
          onClick={() => setInspectorSection('materials')}
          className={`py-1.5 rounded-lg transition-colors cursor-pointer vd-focus-ring ${
            inspectorSection === 'materials' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
          }`}
        >
          Materials
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={inspectorSection === 'exterior'}
          data-testid="inspector-tab-exterior"
          onClick={() => setInspectorSection('exterior')}
          className={`py-1.5 rounded-lg transition-colors cursor-pointer vd-focus-ring ${
            inspectorSection === 'exterior' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
          }`}
        >
          Exterior
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={inspectorSection === 'interior'}
          data-testid="inspector-tab-interior"
          onClick={() => setInspectorSection('interior')}
          className={`py-1.5 rounded-lg transition-colors cursor-pointer vd-focus-ring ${
            inspectorSection === 'interior' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
          }`}
        >
          Interior
        </button>
      </div>

      {inspectorSection === 'materials' ? (
        <Suspense fallback={<StudioSkeleton label="Loading PBR Material Library..." />}>
          <MaterialPicker
            renderConfig={project.render}
            renderMode={webglFallbackReason ? 'technical' : settings.renderMode}
            onUpdateRenderConfig={(nextRender, historyOpts) => {
              const nextProj: ProProjectState = { ...project };
              if (nextRender) {
                nextProj.render = nextRender;
              } else {
                delete nextProj.render;
              }
              onUpdateProject(nextProj, historyOpts);
            }}
            onSwitchToRealistic={() => onUpdateSettings({ renderMode: 'realistic' })}
          />
        </Suspense>
      ) : inspectorSection === 'exterior' ? (
        <Suspense fallback={<StudioSkeleton label="Loading Solar & Site Exterior Controls..." />}>
          <ExteriorControls
            renderConfig={project.render}
            renderMode={webglFallbackReason ? 'technical' : settings.renderMode}
            onUpdateRenderConfig={(nextRender, historyOpts) => {
              const nextProj: ProProjectState = { ...project };
              if (nextRender) {
                nextProj.render = nextRender;
              } else {
                delete nextProj.render;
              }
              onUpdateProject(nextProj, historyOpts);
            }}
            onSwitchToRealistic={() => onUpdateSettings({ renderMode: 'realistic' })}
            onSelectCameraPreset={(preset) => {
              setWalkthroughActive(false);
              setCameraPresetReq((prev) => ({ preset, nonce: (prev?.nonce ?? 0) + 1 }));
            }}
          />
        </Suspense>
      ) : inspectorSection === 'interior' ? (
        <Suspense fallback={<StudioSkeleton label="Loading Interior & Walkthrough Controls..." />}>
          <InteriorControls
            rooms={activeRooms}
            renderConfig={project.render}
            renderMode={webglFallbackReason ? 'technical' : settings.renderMode}
            walkthroughActive={walkthroughActive}
            onToggleWalkthrough={(active, roomId) => {
              if (active && settings.renderMode !== 'realistic') {
                onUpdateSettings({ renderMode: 'realistic' });
              }
              setWalkthroughActive(active);
              if (active) {
                setWalkthroughRoomReq((prev) => ({ roomId, nonce: (prev?.nonce ?? 0) + 1 }));
              }
            }}
            onUpdateRenderConfig={(nextRender, historyOpts) => {
              const nextProj: ProProjectState = { ...project };
              if (nextRender) {
                nextProj.render = nextRender;
              } else {
                delete nextProj.render;
              }
              onUpdateProject(nextProj, historyOpts);
            }}
            onSwitchToRealistic={() => onUpdateSettings({ renderMode: 'realistic' })}
          />
        </Suspense>
      ) : (
        <>
          {/* Upper-Floor Cutout Voids (Stairwell & Lift Shaft, floorIndex >= 1) */}
          {safeFloorIdx >= 1 && (
            <div className="p-3 rounded-2xl glass-card space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--accent-hex)]">
                  {activeFloorMetrics.label} Slab Voids
                </span>
                <span className="text-[10px] font-cad-mono opacity-70">
                  Net {formatArea(activeFloorMetrics.builtUpSqM, project.unitSystem)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="fp-stair-void" className="text-[11px] opacity-65">
                    Stair Void (m²)
                  </label>
                  <input
                    id="fp-stair-void"
                    type="number"
                    min={0}
                    step="0.5"
                    value={activeFloorMetrics.stairVoidSqM}
                    onChange={(e) => handleUpdateFloorVoid('stairVoidSqM', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="fp-lift-void" className="text-[11px] opacity-65">
                    Lift Void (m²)
                  </label>
                  <input
                    id="fp-lift-void"
                    type="number"
                    min={0}
                    step="0.5"
                    value={activeFloorMetrics.liftVoidSqM}
                    onChange={(e) => handleUpdateFloorVoid('liftVoidSqM', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                  />
                </div>
              </div>
              <p className="text-[10px] opacity-60 leading-snug">
                Deducted from upper-floor built-up, FAR, slab concrete, ceiling plaster, and tiles
                (never from Ground Coverage).
              </p>
            </div>
          )}

          {/* Active Floor Area Breakdown */}
          <div className="p-3 rounded-2xl glass-card space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="opacity-75 inline-flex items-center gap-1">
                Net clear floor area
                <FormulaTooltip
                  metric="Net clear floor area"
                  formula="Built-Up Area minus exterior wall footprint, internal partition footprint, and upper-floor voids."
                />
              </span>
              <span className="font-cad-mono font-bold tabular-nums">
                {formatArea(activeFloorMetrics.netClearFloorAreaSqM, project.unitSystem)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="opacity-75 inline-flex items-center gap-1">
                RERA-style carpet area (clear area + internal partition footprint)
                <FormulaTooltip
                  metric="RERA-style carpet area"
                  formula="Net clear floor area + internal partition wall footprint (= Built-Up Area minus exterior walls). Estimate for non-apartment buildings."
                />
              </span>
              <span className="font-cad-mono font-bold tabular-nums shrink-0">
                {formatArea(activeFloorMetrics.reraCarpetAreaSqM, project.unitSystem)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="opacity-75 inline-flex items-center gap-1">
                Built-up area ({activeFloorMetrics.label})
                <FormulaTooltip
                  metric="Built-up area"
                  formula="Rectilinear room-union Shoelace area minus upper-floor stair/lift voids."
                />
              </span>
              <span className="font-cad-mono font-bold tabular-nums">
                {formatArea(activeFloorMetrics.builtUpSqM, project.unitSystem)}
              </span>
            </div>
            <p className="text-[10px] opacity-60 leading-snug pt-0.5">
              RERA-style carpet area is an estimate for non-apartment buildings.
            </p>
          </div>

          {/* Room Picker Selector */}
          <div className="space-y-1">
            <label htmlFor="fp-active-room" className="text-[11px] font-medium opacity-60">
              Select Active Room ({activeFloorMetrics.label})
            </label>
            <select
              id="fp-active-room"
              value={selectedRoom?.id || selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass-input text-xs font-semibold cursor-pointer"
            >
              {activeRooms.map((r) => (
                <option
                  key={r.id}
                  value={r.id}
                  className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                >
                  {r.name} ({formatLength(r.width, project.unitSystem)} ×{' '}
                  {formatLength(r.depth, project.unitSystem)})
                </option>
              ))}
            </select>
          </div>

          {selectedRoom && (
            <div className="space-y-4 text-xs">
              {/* Room Name */}
              <div className="space-y-1">
                <label htmlFor="fp-room-name" className="text-[11px] opacity-60">
                  Room Label
                </label>
                <input
                  id="fp-room-name"
                  type="text"
                  value={selectedRoom.name}
                  onChange={(e) => handleUpdateRoom({ ...selectedRoom, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl glass-input font-medium"
                />
              </div>

              {/* Width & Depth Inputs */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="fp-room-w" className="text-[11px] opacity-60">
                    Width (X) mm
                  </label>
                  <input
                    id="fp-room-w"
                    type="number"
                    step="100"
                    value={selectedRoom.width}
                    onChange={(e) =>
                      handleUpdateRoom({
                        ...selectedRoom,
                        width: Math.max(1000, Number(e.target.value) || 1000),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                  />
                  <span className="text-[10px] opacity-55 font-cad-mono">
                    {formatLength(selectedRoom.width, project.unitSystem)}
                  </span>
                </div>
                <div className="space-y-1">
                  <label htmlFor="fp-room-d" className="text-[11px] opacity-60">
                    Depth (Y) mm
                  </label>
                  <input
                    id="fp-room-d"
                    type="number"
                    step="100"
                    value={selectedRoom.depth}
                    onChange={(e) =>
                      handleUpdateRoom({
                        ...selectedRoom,
                        depth: Math.max(1000, Number(e.target.value) || 1000),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                  />
                  <span className="text-[10px] opacity-55 font-cad-mono">
                    {formatLength(selectedRoom.depth, project.unitSystem)}
                  </span>
                </div>
              </div>

              {/* Position X & Y */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="fp-room-x" className="text-[11px] opacity-60">
                    Offset X mm
                  </label>
                  <input
                    id="fp-room-x"
                    type="number"
                    step="100"
                    value={selectedRoom.x}
                    onChange={(e) =>
                      handleUpdateRoom({ ...selectedRoom, x: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="fp-room-y" className="text-[11px] opacity-60">
                    Offset Y mm
                  </label>
                  <input
                    id="fp-room-y"
                    type="number"
                    step="100"
                    value={selectedRoom.y}
                    onChange={(e) =>
                      handleUpdateRoom({ ...selectedRoom, y: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                  />
                </div>
              </div>

              {/* Wall Thickness */}
              <div className="space-y-1">
                <span className="text-[11px] opacity-60 block">Wall Thickness</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleUpdateRoom({ ...selectedRoom, wallExtMm: 230 })}
                    className={`py-1.5 rounded-xl border text-center font-semibold cursor-pointer ${
                      selectedRoom.wallExtMm === 230
                        ? 'glass-pill-active border-[var(--accent-hex)]'
                        : 'border-current/15 opacity-65'
                    }`}
                  >
                    230 mm (9&quot; Ext)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdateRoom({ ...selectedRoom, wallExtMm: 115 })}
                    className={`py-1.5 rounded-xl border text-center font-semibold cursor-pointer ${
                      selectedRoom.wallExtMm === 115
                        ? 'glass-pill-active border-[var(--accent-hex)]'
                        : 'border-current/15 opacity-65'
                    }`}
                  >
                    115 mm (4.5&quot; Part)
                  </button>
                </div>
              </div>

              {/* Door Controls */}
              <div className="pt-2 border-t border-current/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold flex items-center gap-1.5 text-xs">
                    <DoorOpen className="w-3.5 h-3.5 text-amber-500" />
                    Doors ({selectedRoom.doors.length})
                  </span>
                  <button
                    onClick={() => {
                      const newDoor = {
                        id: `d-${Date.now()}`,
                        wall: 'S' as const,
                        offset: 1000,
                        widthMm: 900,
                        tag: `D${selectedRoom.doors.length + 1}`,
                      };
                      handleUpdateRoom({
                        ...selectedRoom,
                        doors: [...selectedRoom.doors, newDoor],
                      });
                    }}
                    className="text-[10px] text-[var(--accent-hex)] underline font-medium cursor-pointer"
                  >
                    + Add Door
                  </button>
                </div>

                {selectedRoom.doors.map((door, idx) => (
                  <div
                    key={door.id}
                    className="p-2 rounded-xl bg-current/5 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="font-bold font-cad-mono">{door.tag}</span>
                    <select
                      aria-label={`Door ${door.tag} host wall`}
                      value={door.wall}
                      onChange={(e) => {
                        const nextDoors = [...selectedRoom.doors];
                        nextDoors[idx] = { ...door, wall: e.target.value as 'N' | 'S' | 'E' | 'W' };
                        handleUpdateRoom({ ...selectedRoom, doors: nextDoors });
                      }}
                      className="glass-input rounded-lg px-1.5 py-0.5 text-[10px]"
                    >
                      <option
                        className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                        value="N"
                      >
                        North Wall
                      </option>
                      <option
                        className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                        value="S"
                      >
                        South Wall
                      </option>
                      <option
                        className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                        value="W"
                      >
                        West Wall
                      </option>
                      <option
                        className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                        value="E"
                      >
                        East Wall
                      </option>
                    </select>
                    <span className="font-cad-mono tabular-nums">
                      {formatLength(door.widthMm, project.unitSystem)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete door ${door.tag}`}
                      onClick={() => {
                        handleUpdateRoom({
                          ...selectedRoom,
                          doors: selectedRoom.doors.filter((d) => d.id !== door.id),
                        });
                      }}
                      className="text-rose-500 hover:opacity-100 cursor-pointer p-0.5 vd-focus-ring"
                      title="Delete Door"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Delete Room */}
              {activeRooms.length > 1 && (
                <button
                  onClick={() => handleDeleteRoom(selectedRoom.id)}
                  className="w-full mt-4 py-2 rounded-xl text-rose-500 border border-rose-500/25 hover:bg-rose-500/10 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Room</span>
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <>
      <ProWorkspaceShell
        moduleTitle="Floor Plan"
        inspectorTitle="Room Inspector"
        inspectorCloseLabel="Close Room Inspector"
        isDark={isDark}
        unitSystem={project.unitSystem}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        activeLayers={activeLayers}
        onToggleLayer={onToggleLayer}
        zoom={zoomLevel}
        onZoomIn={() => setZoomLevel((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
        onZoomOut={() => setZoomLevel((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
        onZoomReset={() => {
          setZoomLevel(1);
          setPanOffsetMm({ x: 0, y: 0 });
        }}
        cursorCoord={cursorCoord}
        viewportToolbarLeft={viewportToolbarLeft}
        inspectorHeaderActions={
          <button
            type="button"
            onClick={handleAddRoom}
            className="px-2.5 py-1 rounded-full glass-pill-active text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Room</span>
          </button>
        }
        inspectorContent={inspectorContent}
        isInspectorOpenMobile={isInspectorOpen}
        onSetInspectorOpenMobile={setIsInspectorOpen}
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        webglFallbackReason={webglFallbackReason}
        statusExtra={
          <span>
            {activeFloorMetrics.label} • {activeRooms.length} rooms
          </span>
        }
      >
        {stageViewport}
      </ProWorkspaceShell>

      {isRenderExportOpen && (
        <Suspense fallback={null}>
          <RenderExportModal
            isOpen={isRenderExportOpen}
            onClose={() => setIsRenderExportOpen(false)}
            isDark={isDark}
            projectId={project.id}
            projectName={project.name}
            host={renderHost}
            renderConfig={project.render}
            renderMode={webglFallbackReason ? 'technical' : settings.renderMode}
            onUpdateRenderConfig={(nextRender, historyOpts) => {
              const nextProj: ProProjectState = { ...project };
              if (nextRender) {
                nextProj.render = nextRender;
              } else {
                delete nextProj.render;
              }
              onUpdateProject(nextProj, historyOpts);
            }}
            onSwitchToRealistic={() => onUpdateSettings({ renderMode: 'realistic' })}
            onResetHomeCamera={() =>
              setCameraPresetReq((prev) => ({ preset: 'corner', nonce: (prev?.nonce ?? 0) + 1 }))
            }
          />
        </Suspense>
      )}
    </>
  );
};

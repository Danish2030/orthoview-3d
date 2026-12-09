import React, { lazy, Suspense, useId, useMemo, useState } from 'react';
import { MapPin, CheckCircle2, AlertTriangle, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';
import { CadLayerId, ProProjectState, SitePlotParams } from '../../types/pro';
import { ThemeMode } from '../../types';
import { AccentId, getResolvedAccent } from '../../utils/accentTheme';
import { formatArea, formatLength, formatPlotArea } from '../../utils/proUnits';
import { computeBuildingMetrics } from '../../utils/proMetrics';
import { DEFAULT_WORKSPACE_SETTINGS, WorkspaceSettings } from '../../utils/workspaceSettings';
import { computeSiteFootprintTransform } from '../../render/scenes/siteVolumeScene';
import { FormulaTooltip } from './FormulaTooltip';
import { ProCursorCoordMm, ProWorkspaceShell, getSvgCursorCoordMm } from './ProWorkspaceShell';
import { StudioSkeleton } from '../StudioSkeleton';

const Site3DCanvas = lazy(() =>
  import('./Site3DCanvas').then((m) => ({ default: m.Site3DCanvas }))
);

interface SitePlanFarStudioProps {
  project: ProProjectState;
  onUpdateProject: (next: ProProjectState) => void;
  theme: ThemeMode;
  accentId: AccentId;
  activeLayers: CadLayerId[];
  onToggleLayer?: (layerId: CadLayerId) => void;
  settings?: WorkspaceSettings;
  onUpdateSettings?: (updater: Partial<WorkspaceSettings>) => void;
}

export const SitePlanFarStudio: React.FC<SitePlanFarStudioProps> = ({
  project,
  onUpdateProject,
  theme,
  accentId,
  activeLayers,
  onToggleLayer,
  settings = DEFAULT_WORKSPACE_SETTINGS,
  onUpdateSettings = () => undefined,
}) => {
  const isDark = theme === 'blueprint';
  const site = project.sitePlot;
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [zoom, setZoom] = useState<number>(1);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [cursorCoord, setCursorCoord] = useState<ProCursorCoordMm | null>(null);
  const [webglFallbackReason, setWebglFallbackReason] = useState<string | null>(null);
  const fid = useId();
  const accentHex = getResolvedAccent(accentId, isDark).hex;

  const handleUpdate = (updated: SitePlotParams) => {
    onUpdateProject({ ...project, sitePlot: updated });
  };

  const parseFiniteInput = (raw: string, fallback: number): number => {
    if (raw.trim() === '') return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  };

  // Single source of truth for site plot, bylaws & floor plan actuals
  const metrics = useMemo(() => computeBuildingMetrics(project), [project]);
  const calc = useMemo(
    () => ({
      pW: site.plotWidthMm,
      pD: site.plotDepthMm,
      bW: metrics.buildableWidthMm,
      bD: metrics.buildableDepthMm,
      plotAreaSqM: metrics.plotAreaSqM,
      buildableFootprintSqM: metrics.buildableFootprintSqM,
      groundFloorBuiltUpSqM: metrics.groundFloorBuiltUpSqM,
      groundCoveragePct: metrics.groundCoveragePct,
      allowableGroundCoveragePct: metrics.allowableGroundCoveragePct,
      totalAllowableBuiltUpSqM: metrics.totalAllowableBuiltUpSqM,
      allowableEnvelopeFar: metrics.allowableEnvelopeFar,
      achievedFar: metrics.achievedFar,
      actualBuiltUpSqM: metrics.totalBuiltUpAreaSqM,
      actualPlanFar: metrics.actualPlanFar,
      footprintFitsSetbackEnvelope: metrics.footprintFitsSetbackEnvelope,
      drawnWidthMm: metrics.totalWidthMm,
      drawnDepthMm: metrics.totalDepthMm,
      hasZeroBuildableArea: metrics.hasZeroBuildableArea,
      farCompliant: metrics.farCompliant,
      coverageCompliant: metrics.coverageCompliant,
    }),
    [metrics, site.plotWidthMm, site.plotDepthMm]
  );

  const plotFormatted = formatPlotArea(calc.plotAreaSqM, project.unitSystem);

  const roadGap = 900;
  const roadTopY = -(site.roadWidthMm + roadGap);
  const roadCenterY = -(site.roadWidthMm / 2 + roadGap);

  const baseVbX = -4600;
  const baseVbY = roadTopY - 1400;
  const baseVbW = Math.max(site.plotWidthMm + 9200, 14000);
  const baseVbH = site.plotDepthMm + Math.abs(roadTopY) + 3400;
  const vbW = baseVbW / zoom;
  const vbH = baseVbH / zoom;
  const vbX = baseVbX + baseVbW / 2 - vbW / 2;
  const vbY = baseVbY + baseVbH / 2 - vbH / 2;

  // Ground-floor room footprint mapped into plot buildable envelope using proMetrics single source of truth
  const footprint = useMemo(
    () => computeSiteFootprintTransform(project, metrics),
    [project, metrics]
  );

  const viewportToolbarLeft = (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      <div className="p-1 rounded-full glass-pill flex items-center gap-1 text-[11px] font-semibold shadow-sm">
        <button
          type="button"
          data-testid="site-view-2d"
          onClick={() => setViewMode('2d')}
          className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer ${
            viewMode === '2d' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
          }`}
        >
          2D Site
        </button>
        <button
          type="button"
          data-testid="site-view-3d"
          onClick={() => setViewMode('3d')}
          className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer ${
            viewMode === '3d' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
          }`}
        >
          3D Envelope
        </button>
      </div>
      {/* Plot Area Badge */}
      <div className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold flex items-center gap-2 font-cad-mono tabular-nums">
        <MapPin className="w-3.5 h-3.5 text-rose-500" />
        <span className="opacity-70 font-sans">Plot:</span>
        <span style={{ color: accentHex }} className="font-bold">
          {plotFormatted.primary}
        </span>
        <span className="opacity-65 font-normal hidden sm:inline">({plotFormatted.cents})</span>
      </div>

      {/* FAR Status Pill */}
      <div
        className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border font-cad-mono tabular-nums ${
          calc.hasZeroBuildableArea
            ? isDark
              ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
              : 'bg-rose-500/15 border-rose-600/40 text-rose-700'
            : calc.farCompliant
              ? isDark
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : 'bg-emerald-500/15 border-emerald-600/30 text-emerald-700'
              : isDark
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                : 'bg-rose-500/15 border-rose-600/30 text-rose-700'
        }`}
      >
        {calc.farCompliant && !calc.hasZeroBuildableArea ? (
          <CheckCircle2 className="w-3.5 h-3.5" />
        ) : (
          <AlertTriangle className="w-3.5 h-3.5" />
        )}
        <span>
          {calc.hasZeroBuildableArea
            ? 'Zero Buildable Envelope!'
            : `Drawn FAR: ${calc.achievedFar.toFixed(2)} / ${site.maxPermissibleFar.toFixed(2)}`}
        </span>
      </div>

      {/* Dimensional Setback Fit Pill */}
      <div
        className={`hidden xl:flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border font-cad-mono tabular-nums ${
          calc.footprintFitsSetbackEnvelope
            ? isDark
              ? 'bg-sky-500/15 border-sky-500/30 text-sky-300'
              : 'bg-sky-500/15 border-sky-600/30 text-sky-800'
            : isDark
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
              : 'bg-rose-500/15 border-rose-600/30 text-rose-700'
        }`}
      >
        <span>
          {calc.hasZeroBuildableArea
            ? 'Setback Envelope Invalid'
            : calc.footprintFitsSetbackEnvelope
              ? 'Fits dimensionally'
              : 'Footprint Exceeds Setbacks'}
        </span>
      </div>
    </div>
  );

  const viewportToolbarRight =
    viewMode === '2d' ? (
      <div className="hidden sm:flex items-center gap-1 p-1 rounded-full glass-pill text-[11px]">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
          aria-label="Zoom out site plan"
          title="Zoom Out"
          className="p-1 rounded-full hover:bg-current/10 cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="px-1 font-cad-mono text-[10px] tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
          aria-label="Zoom in site plan"
          title="Zoom In"
          className="p-1 rounded-full hover:bg-current/10 cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          aria-label="Reset site plan fit"
          title="Reset Fit"
          className="p-1 rounded-full hover:bg-current/10 cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>
    ) : null;

  const stageViewport = (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div
        role="note"
        className="px-3 sm:px-4 py-1.5 border-b border-amber-500/20 bg-amber-500/[0.06] text-[11px] font-medium text-amber-800 dark:text-amber-300 shrink-0"
      >
        Estimate only. Verify against local rules and a qualified professional.
      </div>
      {viewMode === '3d' ? (
        <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-4 overflow-hidden">
          <Suspense fallback={<StudioSkeleton />}>
            <Site3DCanvas
              project={project}
              isDark={isDark}
              accentHex={accentHex}
              mode={settings.renderMode}
              qualityPref={settings.renderQuality}
              onWebGLFallback={setWebglFallbackReason}
            />
          </Suspense>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-4 overflow-hidden">
          <svg
            viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
            preserveAspectRatio="xMidYMid meet"
            onMouseMove={(e) => setCursorCoord(getSvgCursorCoordMm(e, settings.snapMm))}
            onMouseLeave={() => setCursorCoord(null)}
            className="w-full h-full max-h-[82vh]"
          >
            {/* Abutting Public Road on Front */}
            <g>
              <rect
                x="-3200"
                y={roadTopY}
                width={site.plotWidthMm + 6400}
                height={site.roadWidthMm}
                fill={isDark ? '#1c1c22' : '#dbe3ec'}
                stroke={isDark ? '#52525b' : '#64748b'}
                strokeWidth="45"
              />
              <line
                x1="-3200"
                y1={roadTopY + 550}
                x2={site.plotWidthMm + 3200}
                y2={roadTopY + 550}
                stroke={isDark ? '#52525b' : '#94a3b8'}
                strokeWidth="22"
              />
              <line
                x1="-3200"
                y1={-roadGap - 550}
                x2={site.plotWidthMm + 3200}
                y2={-roadGap - 550}
                stroke={isDark ? '#52525b' : '#94a3b8'}
                strokeWidth="22"
              />

              <line
                x1="-3200"
                y1={roadCenterY}
                x2={site.plotWidthMm + 3200}
                y2={roadCenterY}
                stroke="#f59e0b"
                strokeWidth="65"
                strokeDasharray="360 220"
              />
              <rect
                x={site.plotWidthMm / 2 - 4200}
                y={roadCenterY - 260}
                width="8400"
                height="500"
                rx="120"
                fill={isDark ? '#09090b' : '#ffffff'}
                fillOpacity="0.92"
                stroke={isDark ? '#3f3f46' : '#cbd5e1'}
                strokeWidth="25"
              />
              <text
                x={site.plotWidthMm / 2}
                y={roadCenterY + 80}
                fontSize="260"
                fontWeight="800"
                textAnchor="middle"
                fill={isDark ? '#f4f4f6' : '#0f172a'}
              >
                ABUTTING PUBLIC ROAD ({formatLength(site.roadWidthMm, project.unitSystem)} WIDE)
              </text>
            </g>

            {/* Dual-Tone North Compass Rose */}
            <g
              transform={`translate(${site.plotWidthMm + 2300}, 1500) rotate(${site.northAngleDeg})`}
            >
              <circle
                cx="0"
                cy="0"
                r="850"
                fill={isDark ? '#141418' : '#ffffff'}
                stroke={isDark ? '#e4e4e7' : '#0f172a'}
                strokeWidth="45"
              />
              <circle
                cx="0"
                cy="0"
                r="680"
                fill="none"
                stroke={isDark ? '#52525b' : '#cbd5e1'}
                strokeWidth="18"
                strokeDasharray="60 40"
              />
              <polygon points="0,-620 260,340 0,160" fill={accentHex} />
              <polygon points="0,-620 -260,340 0,160" fill={isDark ? '#e4e4e7' : '#0f172a'} />
              <text
                x="0"
                y="-960"
                fontSize="340"
                fontWeight="900"
                textAnchor="middle"
                fill={isDark ? '#f4f4f6' : '#0f172a'}
              >
                N
              </text>
            </g>

            {/* Main Gate Entry Arrow */}
            <g>
              <line
                x1={site.plotWidthMm * 0.25}
                y1={-roadGap}
                x2={site.plotWidthMm * 0.25}
                y2="650"
                stroke={accentHex}
                strokeWidth="55"
              />
              <polygon
                points={`${site.plotWidthMm * 0.25},820 ${site.plotWidthMm * 0.25 - 180},460 ${site.plotWidthMm * 0.25 + 180},460`}
                fill={accentHex}
              />
              <text
                x={site.plotWidthMm * 0.25 + 260}
                y="420"
                fontSize="220"
                fontWeight="800"
                fill={accentHex}
              >
                ENTRY GATE
              </text>
            </g>

            {/* Plot Boundary */}
            <rect
              x="0"
              y="0"
              width={site.plotWidthMm}
              height={site.plotDepthMm}
              fill={isDark ? '#141418' : '#ffffff'}
              stroke="#ef4444"
              strokeWidth="85"
            />

            {/* Buildable Envelope or Warning Overlay */}
            {calc.hasZeroBuildableArea ? (
              <g
                transform={`translate(${site.plotWidthMm / 2}, ${site.plotDepthMm / 2})`}
                textAnchor="middle"
              >
                <rect
                  x="-4200"
                  y="-650"
                  width="8400"
                  height="1300"
                  rx="180"
                  fill="rgba(239, 68, 68, 0.14)"
                  stroke="#ef4444"
                  strokeWidth="65"
                  strokeDasharray="180 100"
                />
                <text y="-80" fontSize="360" fontWeight="900" fill="#ef4444">
                  SETBACKS EXCEED PLOT DIMENSIONS
                </text>
                <text y="340" fontSize="250" fontWeight="700" fill={isDark ? '#fca5a5' : '#b91c1c'}>
                  Reduce setbacks or increase plot width/depth
                </text>
              </g>
            ) : (
              <>
                <rect
                  x={site.setbackLeftMm}
                  y={site.setbackFrontMm}
                  width={calc.bW}
                  height={calc.bD}
                  fill={isDark ? 'rgba(56, 189, 248, 0.12)' : 'rgba(2, 132, 199, 0.08)'}
                  stroke={accentHex}
                  strokeWidth="55"
                  strokeDasharray="220 120"
                />

                {footprint.plottedRooms.length > 0 && (
                  <g data-testid="site-plotted-footprint">
                    {footprint.plottedRooms.map((room) => (
                      <g key={room.roomId}>
                        <polygon
                          points={room.polygonMm.map((p) => `${p.x},${p.y}`).join(' ')}
                          fill={
                            !footprint.fitsSetbackEnvelope
                              ? isDark
                                ? 'rgba(239, 68, 68, 0.14)'
                                : 'rgba(239, 68, 68, 0.10)'
                              : isDark
                                ? 'rgba(148, 163, 184, 0.16)'
                                : 'rgba(51, 65, 85, 0.08)'
                          }
                          stroke={
                            !footprint.fitsSetbackEnvelope
                              ? '#ef4444'
                              : isDark
                                ? '#cbd5e1'
                                : '#334155'
                          }
                          strokeWidth="30"
                        />
                        {room.widthMm >= 1800 && room.depthMm >= 1400 && (
                          <text
                            x={room.centroidMm.x}
                            y={room.centroidMm.y + 45}
                            fontSize="175"
                            fontWeight="700"
                            textAnchor="middle"
                            fill={isDark ? '#e2e8f0' : '#1e293b'}
                            opacity="0.72"
                          >
                            {room.name.toUpperCase()}
                          </text>
                        )}
                      </g>
                    ))}
                    {footprint.wallSegmentsMm.map((w, idx) => (
                      <line
                        key={`site-wall-${idx}`}
                        x1={w.x0}
                        y1={w.y0}
                        x2={w.x1}
                        y2={w.y1}
                        stroke={
                          !footprint.fitsSetbackEnvelope
                            ? '#ef4444'
                            : isDark
                              ? '#e4e4e7'
                              : '#0f172a'
                        }
                        strokeWidth={w.isExterior ? '70' : '40'}
                      />
                    ))}
                  </g>
                )}

                <g
                  transform={`translate(${site.setbackLeftMm + calc.bW / 2}, ${site.setbackFrontMm + calc.bD / 2})`}
                  textAnchor="middle"
                >
                  <rect
                    x="-2650"
                    y="-420"
                    width="5300"
                    height="1120"
                    rx="140"
                    fill={isDark ? '#09090b' : '#ffffff'}
                    fillOpacity="0.82"
                  />
                  <text
                    y="-160"
                    fontSize="330"
                    fontWeight="900"
                    fill={isDark ? '#f4f4f6' : '#0f172a'}
                  >
                    MAX BUILDABLE ENVELOPE
                  </text>
                  <text
                    y="210"
                    fontSize="280"
                    fontWeight="700"
                    fill={isDark ? '#cbd5e1' : '#334155'}
                  >
                    {formatLength(calc.bW, project.unitSystem)} ×{' '}
                    {formatLength(calc.bD, project.unitSystem)}
                  </text>
                  <text y="560" fontSize="255" fontWeight="800" fill={accentHex}>
                    Allowable Envelope: {formatArea(calc.buildableFootprintSqM, project.unitSystem)}{' '}
                    ({calc.allowableGroundCoveragePct.toFixed(1)}% Max Allowable)
                  </text>
                </g>
              </>
            )}

            {/* Setback Dimension Callouts */}
            <g
              stroke={isDark ? '#94a3b8' : '#475569'}
              fill={isDark ? '#e2e8f0' : '#1e293b'}
              strokeWidth="32"
            >
              <line
                x1={site.plotWidthMm / 2}
                y1="0"
                x2={site.plotWidthMm / 2}
                y2={Math.min(site.plotDepthMm, site.setbackFrontMm)}
              />
              <text
                x={site.plotWidthMm / 2 + 160}
                y={Math.min(site.plotDepthMm / 2, site.setbackFrontMm / 2) + 70}
                fontSize="220"
                fontWeight="700"
                stroke="none"
              >
                Front: {formatLength(site.setbackFrontMm, project.unitSystem)}
              </text>

              <line
                x1={site.plotWidthMm / 2}
                y1={Math.max(0, site.plotDepthMm - site.setbackRearMm)}
                x2={site.plotWidthMm / 2}
                y2={site.plotDepthMm}
              />
              <text
                x={site.plotWidthMm / 2 + 160}
                y={site.plotDepthMm - Math.min(site.plotDepthMm / 2, site.setbackRearMm / 2) + 70}
                fontSize="220"
                fontWeight="700"
                stroke="none"
              >
                Rear: {formatLength(site.setbackRearMm, project.unitSystem)}
              </text>

              <line
                x1="0"
                y1={site.plotDepthMm / 2}
                x2={Math.min(site.plotWidthMm, site.setbackLeftMm)}
                y2={site.plotDepthMm / 2}
              />
              <text
                x={Math.min(site.plotWidthMm / 2, site.setbackLeftMm / 2)}
                y={site.plotDepthMm / 2 - 120}
                fontSize="210"
                textAnchor="middle"
                fontWeight="700"
                stroke="none"
              >
                {formatLength(site.setbackLeftMm, project.unitSystem)}
              </text>

              <line
                x1={Math.max(0, site.plotWidthMm - site.setbackRightMm)}
                y1={site.plotDepthMm / 2}
                x2={site.plotWidthMm}
                y2={site.plotDepthMm / 2}
              />
              <text
                x={site.plotWidthMm - Math.min(site.plotWidthMm / 2, site.setbackRightMm / 2)}
                y={site.plotDepthMm / 2 - 120}
                fontSize="210"
                textAnchor="middle"
                fontWeight="700"
                stroke="none"
              >
                {formatLength(site.setbackRightMm, project.unitSystem)}
              </text>
            </g>

            {/* Plot Overall Dimension Lines */}
            <g stroke="#ef4444" fill="#ef4444" strokeWidth="42">
              <line x1="0" y1="-360" x2={site.plotWidthMm} y2="-360" />
              <line x1="0" y1="-520" x2="0" y2="-200" />
              <line x1={site.plotWidthMm} y1="-520" x2={site.plotWidthMm} y2="-200" />
              <text
                x={site.plotWidthMm / 2}
                y="-480"
                fontSize="270"
                fontWeight="800"
                textAnchor="middle"
                stroke="none"
              >
                PLOT WIDTH: {formatLength(site.plotWidthMm, project.unitSystem)}
              </text>

              <line x1="-600" y1="0" x2="-600" y2={site.plotDepthMm} />
              <line x1="-760" y1="0" x2="-440" y2="0" />
              <line x1="-760" y1={site.plotDepthMm} x2="-440" y2={site.plotDepthMm} />
              <text
                x="-820"
                y={site.plotDepthMm / 2}
                fontSize="270"
                fontWeight="800"
                textAnchor="end"
                stroke="none"
              >
                PLOT DEPTH: {formatLength(site.plotDepthMm, project.unitSystem)}
              </text>
            </g>
          </svg>
        </div>
      )}
    </div>
  );

  const inspectorContent = (
    <div className="space-y-4">
      <div className="text-[10px] text-[var(--ink-muted)] font-cad-mono">Setback Rules</div>
      {/* Plot Dimensions */}
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label htmlFor={`${fid}-pw`} className="text-[11px] opacity-60">
              Plot Width (mm)
            </label>
            <input
              id={`${fid}-pw`}
              type="number"
              min={1}
              step="500"
              value={site.plotWidthMm}
              onChange={(e) =>
                handleUpdate({
                  ...site,
                  plotWidthMm: parseFiniteInput(e.target.value, site.plotWidthMm),
                })
              }
              className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
            />
            <span className="text-[10px] opacity-55 font-cad-mono">
              {formatLength(site.plotWidthMm, project.unitSystem)}
            </span>
          </div>
          <div className="space-y-1">
            <label htmlFor={`${fid}-pd`} className="text-[11px] opacity-60">
              Plot Depth (mm)
            </label>
            <input
              id={`${fid}-pd`}
              type="number"
              min={1}
              step="500"
              value={site.plotDepthMm}
              onChange={(e) =>
                handleUpdate({
                  ...site,
                  plotDepthMm: parseFiniteInput(e.target.value, site.plotDepthMm),
                })
              }
              className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
            />
            <span className="text-[10px] opacity-55 font-cad-mono">
              {formatLength(site.plotDepthMm, project.unitSystem)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label htmlFor={`${fid}-rw`} className="text-[11px] opacity-60">
              Road Width (mm)
            </label>
            <input
              id={`${fid}-rw`}
              type="number"
              min={0}
              step="500"
              value={site.roadWidthMm}
              onChange={(e) =>
                handleUpdate({
                  ...site,
                  roadWidthMm: Math.max(0, parseFiniteInput(e.target.value, site.roadWidthMm)),
                })
              }
              className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor={`${fid}-fl`} className="text-[11px] opacity-60">
              Envelope Storeys
            </label>
            <input
              id={`${fid}-fl`}
              type="number"
              min={1}
              max={20}
              step={1}
              value={site.proposedFloors}
              onChange={(e) =>
                handleUpdate({
                  ...site,
                  proposedFloors: parseFiniteInput(e.target.value, site.proposedFloors),
                })
              }
              className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
            />
          </div>
        </div>

        {/* Mandatory Setbacks */}
        <div className="pt-2 border-t border-current/10 space-y-2">
          <span className="font-semibold text-xs text-[var(--accent-hex)]">Mandatory Setbacks</span>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor={`${fid}-sf`} className="text-[11px] opacity-60">
                Front (Road) mm
              </label>
              <input
                id={`${fid}-sf`}
                type="number"
                min={0}
                step="250"
                value={site.setbackFrontMm}
                onChange={(e) =>
                  handleUpdate({
                    ...site,
                    setbackFrontMm: parseFiniteInput(e.target.value, site.setbackFrontMm),
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${fid}-sr`} className="text-[11px] opacity-60">
                Rear mm
              </label>
              <input
                id={`${fid}-sr`}
                type="number"
                min={0}
                step="250"
                value={site.setbackRearMm}
                onChange={(e) =>
                  handleUpdate({
                    ...site,
                    setbackRearMm: parseFiniteInput(e.target.value, site.setbackRearMm),
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor={`${fid}-sl`} className="text-[11px] opacity-60">
                Left Side mm
              </label>
              <input
                id={`${fid}-sl`}
                type="number"
                min={0}
                step="250"
                value={site.setbackLeftMm}
                onChange={(e) =>
                  handleUpdate({
                    ...site,
                    setbackLeftMm: parseFiniteInput(e.target.value, site.setbackLeftMm),
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${fid}-sri`} className="text-[11px] opacity-60">
                Right Side mm
              </label>
              <input
                id={`${fid}-sri`}
                type="number"
                min={0}
                step="250"
                value={site.setbackRightMm}
                onChange={(e) =>
                  handleUpdate({
                    ...site,
                    setbackRightMm: parseFiniteInput(e.target.value, site.setbackRightMm),
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
              />
            </div>
          </div>
        </div>

        {/* FAR Limits */}
        <div className="pt-2 border-t border-current/10 space-y-2">
          <span className="font-semibold text-xs text-[var(--accent-hex)]">
            Bylaw Permissible Limits
          </span>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor={`${fid}-far`} className="text-[11px] opacity-60">
                Max FAR Index
              </label>
              <input
                id={`${fid}-far`}
                type="number"
                min={0.1}
                step="0.1"
                value={site.maxPermissibleFar}
                onChange={(e) =>
                  handleUpdate({
                    ...site,
                    maxPermissibleFar: parseFiniteInput(e.target.value, site.maxPermissibleFar),
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${fid}-cov`} className="text-[11px] opacity-60">
                Max Coverage %
              </label>
              <input
                id={`${fid}-cov`}
                type="number"
                min={1}
                max={100}
                step="5"
                value={site.maxGroundCoveragePct}
                onChange={(e) =>
                  handleUpdate({
                    ...site,
                    maxGroundCoveragePct: parseFiniteInput(
                      e.target.value,
                      site.maxGroundCoveragePct
                    ),
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
              />
            </div>
          </div>
        </div>

        {(metrics.validationErrors.length > 0 || metrics.validationWarnings.length > 0) && (
          <div
            role="status"
            className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
              metrics.validationErrors.length > 0
                ? 'bg-rose-500/10 border-rose-500/35 text-rose-500 dark:text-rose-300'
                : 'bg-amber-500/10 border-amber-500/35 text-amber-700 dark:text-amber-300'
            }`}
          >
            {metrics.validationErrors.map((msg) => (
              <div key={msg}>✕ {msg}</div>
            ))}
            {metrics.validationWarnings.map((msg) => (
              <div key={msg}>⚠ {msg}</div>
            ))}
          </div>
        )}

        {/* Compliance Report Card */}
        <div className="pt-3 border-t border-current/10 space-y-2.5">
          <span className="font-semibold text-xs text-[var(--accent-hex)]">
            Drawn Building Compliance
          </span>
          <div className="p-3 rounded-2xl glass-card space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="opacity-75">Ground Footprint:</span>
              <span className="font-cad-mono font-bold tabular-nums">
                {formatArea(calc.groundFloorBuiltUpSqM, project.unitSystem)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="opacity-75 inline-flex items-center gap-1">
                Drawn Ground Coverage:
                <FormulaTooltip
                  metric="Ground coverage"
                  formula="(Ground-Floor Built-Up Footprint divided by Plot Area) times 100%."
                />
              </span>
              <span
                className={`font-cad-mono font-bold tabular-nums ${calc.coverageCompliant ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
              >
                {calc.groundCoveragePct.toFixed(1)}% / {site.maxGroundCoveragePct}%{' '}
                {calc.coverageCompliant ? '✓' : '⚠'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="opacity-75 inline-flex items-center gap-1">
                Drawn Built-Up ({metrics.numFloors}F):
                <FormulaTooltip
                  metric="Built-up area"
                  formula="Sum across floors of rectilinear room-union Shoelace areas minus upper-floor stair/lift voids."
                />
              </span>
              <span className="font-cad-mono font-bold tabular-nums">
                {formatArea(calc.actualBuiltUpSqM, project.unitSystem)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="opacity-75 inline-flex items-center gap-1">
                Net clear floor area:
                <FormulaTooltip
                  metric="Net clear floor area"
                  formula="Built-Up Area minus exterior wall footprint, internal partition footprint, and upper-floor voids."
                />
              </span>
              <span className="font-cad-mono font-bold tabular-nums">
                {formatArea(metrics.totalNetClearFloorAreaSqM, project.unitSystem)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="opacity-75 inline-flex items-center gap-1">
                RERA-style carpet area (clear area + internal partition footprint):
                <FormulaTooltip
                  metric="RERA-style carpet area"
                  formula="Net clear floor area + internal partition wall footprint (= Built-Up Area minus exterior walls). Estimate for non-apartment buildings."
                />
              </span>
              <span className="font-cad-mono font-bold tabular-nums shrink-0">
                {formatArea(metrics.totalReraCarpetAreaSqM, project.unitSystem)}
              </span>
            </div>
            <p className="text-[10px] opacity-60 leading-snug">
              RERA-style carpet area is an estimate for non-apartment buildings.
            </p>
            <div className="flex items-center justify-between">
              <span className="opacity-75">Setback Fit Check:</span>
              <span
                className={`font-cad-mono font-bold tabular-nums ${calc.footprintFitsSetbackEnvelope ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
              >
                {calc.footprintFitsSetbackEnvelope ? 'Fits dimensionally' : 'Exceeds Setbacks'}
              </span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-current/10 font-bold">
              <span className="inline-flex items-center gap-1">
                Drawn FAR:
                <FormulaTooltip
                  metric="FAR"
                  formula="Total Drawn Built-Up Area (all floors minus upper-floor stair/lift voids) divided by Plot Area."
                />
              </span>
              <span
                className={`font-cad-mono tabular-nums ${calc.farCompliant ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
              >
                {calc.achievedFar.toFixed(2)} / {site.maxPermissibleFar.toFixed(2)}{' '}
                {calc.hasZeroBuildableArea
                  ? '✕ Invalid'
                  : calc.farCompliant
                    ? '✓ Pass'
                    : '⚠ Exceeds'}
              </span>
            </div>
          </div>

          <span className="font-semibold text-xs opacity-80 block pt-1">
            Allowable Envelope (Setback Maximums)
          </span>
          <div className="p-3 rounded-2xl glass-card space-y-1.5 text-[11px] opacity-90">
            <div className="flex items-center justify-between">
              <span className="opacity-75">Allowable Coverage:</span>
              <span className="font-cad-mono font-bold tabular-nums">
                {calc.allowableGroundCoveragePct.toFixed(1)}% (
                {formatArea(calc.buildableFootprintSqM, project.unitSystem)})
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="opacity-75">Allowable Built-Up ({site.proposedFloors}F):</span>
              <span className="font-cad-mono font-bold tabular-nums">
                {formatArea(calc.totalAllowableBuiltUpSqM, project.unitSystem)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="opacity-75">Allowable Envelope FAR:</span>
              <span className="font-cad-mono font-bold tabular-nums">
                {calc.allowableEnvelopeFar.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="p-2.5 rounded-xl border border-current/10 bg-current/[0.03] text-[10px] leading-relaxed opacity-75 space-y-1">
            <p>
              Building placement is centered inside the buildable envelope for visual setback
              verification; setback fit checks overall footprint dimensions (
              {formatLength(calc.drawnWidthMm, project.unitSystem)} ×{' '}
              {formatLength(calc.drawnDepthMm, project.unitSystem)} vs{' '}
              {formatLength(calc.bW, project.unitSystem)} ×{' '}
              {formatLength(calc.bD, project.unitSystem)}).
            </p>
            <p>
              Porches, projections, and chajjas may count toward ground coverage in local rules.
            </p>
            <p>
              FAR rules vary locally (stairs, parking, lift shafts, and balconies may be excluded or
              partially counted).
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <ProWorkspaceShell
      moduleTitle="Site & FAR"
      inspectorTitle="Site & Setbacks"
      inspectorCloseLabel="Close site setback inspector"
      isDark={isDark}
      unitSystem={project.unitSystem}
      settings={settings}
      onUpdateSettings={onUpdateSettings}
      activeLayers={activeLayers}
      onToggleLayer={onToggleLayer}
      zoom={zoom}
      onZoomIn={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
      onZoomOut={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
      onZoomReset={() => setZoom(1)}
      cursorCoord={cursorCoord}
      viewportToolbarLeft={viewportToolbarLeft}
      viewportToolbarRight={viewportToolbarRight}
      inspectorContent={inspectorContent}
      isInspectorOpenMobile={isInspectorOpen}
      onSetInspectorOpenMobile={setIsInspectorOpen}
      webglFallbackReason={webglFallbackReason}
      statusExtra={<span>Coverage {calc.groundCoveragePct.toFixed(1)}%</span>}
    >
      {stageViewport}
    </ProWorkspaceShell>
  );
};

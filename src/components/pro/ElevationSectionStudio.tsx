import React, { useId, useState, useMemo } from 'react';
import { Sliders, Scissors, ZoomIn, ZoomOut, Maximize2, X } from 'lucide-react';
import { BuildingLevels, CadLayerId, ProProjectState } from '../../types/pro';
import { ThemeMode } from '../../types';
import { AccentId, getResolvedAccent } from '../../utils/accentTheme';
import { formatElevation, formatLength } from '../../utils/proUnits';
import { computeBuildingMetrics } from '../../utils/proMetrics';

interface ElevationSectionStudioProps {
  project: ProProjectState;
  onUpdateProject: (next: ProProjectState) => void;
  theme: ThemeMode;
  accentId: AccentId;
  activeLayers: CadLayerId[];
}

export const ElevationSectionStudio: React.FC<ElevationSectionStudioProps> = ({
  project,
  onUpdateProject,
  theme,
  accentId,
}) => {
  const isDark = theme === 'blueprint';
  const levels = project.buildingLevels;
  const [viewMode, setViewMode] = useState<'front' | 'rear' | 'side' | 'section'>('front');
  const [zoom, setZoom] = useState<number>(1);
  const [hoveredLevel, setHoveredLevel] = useState<string | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const fid = useId();
  const accentHex = getResolvedAccent(accentId, isDark).hex;

  const metrics = useMemo(() => computeBuildingMetrics(project), [project]);
  const totalWidthMm = Math.max(3000, metrics.maxX - metrics.minX);
  const totalDepthMm = Math.max(3000, metrics.maxY - metrics.minY);

  const handleUpdateLevels = (updated: BuildingLevels) => {
    onUpdateProject({ ...project, buildingLevels: updated });
  };

  const parseFiniteInput = (raw: string, fallback: number): number => {
    if (raw.trim() === '') return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  };

  const spanMm = viewMode === 'side' ? totalDepthMm : totalWidthMm;
  const rawPlinth = levels.plinthHeightMm ?? 600;
  const plinth = Math.max(0, Number.isFinite(rawPlinth) ? rawPlinth : 600);
  const rawFloorH = levels.floorHeightMm ?? 3000;
  const floorH = Math.max(2000, Number.isFinite(rawFloorH) ? rawFloorH : 3000);
  const rawSlab = levels.slabThicknessMm ?? 125;
  const slabT = Number.isFinite(rawSlab) && rawSlab > 0 ? rawSlab : 125;
  const rawParapet = levels.parapetHeightMm ?? 900;
  const parapet = Math.max(0, Number.isFinite(rawParapet) ? rawParapet : 900);
  const numFloors = metrics.numFloors;
  const totalHeightAboveGl = metrics.totalHeightAboveGlMm;

  // Enlarged horizontal/vertical padding so left RL markers and top dimension never clip
  const baseVbX = -4600;
  const baseVbY = -(totalHeightAboveGl + 1150);
  const baseVbW = spanMm + 6400;
  const baseVbH = totalHeightAboveGl + 2400;
  const vbW = baseVbW / zoom;
  const vbH = baseVbH / zoom;
  const vbX = baseVbX + baseVbW / 2 - vbW / 2;
  const vbY = baseVbY + baseVbH / 2 - vbH / 2;

  const roofTopY = -(plinth + numFloors * (floorH + slabT));

  // Build non-overlapping dynamic level markers across all storeys formatted in active units
  const levelMarkers = useMemo(() => {
    const markers: { label: string; y: number; val: string }[] = [
      { label: 'GROUND LEVEL (GL)', y: 0, val: formatElevation(0, project.unitSystem) },
      { label: 'PLINTH LEVEL (PL)', y: -plinth, val: formatElevation(plinth, project.unitSystem) },
      {
        label: 'F1 SILL LEVEL',
        y: -(plinth + levels.sillLevelMm),
        val: formatElevation(plinth + levels.sillLevelMm, project.unitSystem),
      },
      {
        label: 'F1 LINTEL LEVEL',
        y: -(plinth + levels.lintelLevelMm),
        val: formatElevation(plinth + levels.lintelLevelMm, project.unitSystem),
      },
    ];
    for (let f = 1; f <= numFloors; f++) {
      const slabH = plinth + f * (floorH + slabT);
      markers.push({
        label: f === numFloors ? 'ROOF SLAB LEVEL' : `FLOOR ${f} SLAB TOP`,
        y: -slabH,
        val: formatElevation(slabH, project.unitSystem),
      });
    }
    markers.push({
      label: 'PARAPET TOP',
      y: -totalHeightAboveGl,
      val: formatElevation(totalHeightAboveGl, project.unitSystem),
    });
    return markers;
  }, [
    plinth,
    levels.sillLevelMm,
    levels.lintelLevelMm,
    floorH,
    slabT,
    numFloors,
    totalHeightAboveGl,
    project.unitSystem,
  ]);

  // Guard door + left/right window geometry so narrow buildings never overlap
  const doorW = Math.min(1200, Math.round(spanMm * 0.22));
  const doorX = Math.round((spanMm - doorW) * 0.48);
  const winW = Math.min(1400, Math.max(600, Math.round(spanMm * 0.18)));
  const leftWinSpace = doorX - 360;
  const rightWinSpace = spanMm - (doorX + doorW) - 360;

  return (
    <div className="w-full h-full min-h-0 flex flex-col lg:flex-row overflow-hidden relative">
      {/* Center Drafting Stage */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col h-full overflow-hidden relative">
        {/* Top Mode Selector Bar */}
        <div className="px-3 sm:px-4 pt-3 pb-2 z-20 shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-current/10 bg-current/[0.02]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="p-1 rounded-full glass-pill flex items-center gap-1 text-[11px] font-semibold shadow-sm overflow-x-auto scrollbar-none max-w-full">
              {(['front', 'rear', 'side', 'section'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setViewMode(mode)}
                  className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                    viewMode === mode ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  {mode === 'section' && <Scissors className="w-3 h-3 text-rose-500" />}
                  <span>
                    {mode === 'front'
                      ? 'Front'
                      : mode === 'rear'
                        ? 'Rear'
                        : mode === 'side'
                          ? 'Side'
                          : 'Section A-A'}
                  </span>
                </button>
              ))}
            </div>

            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill text-[11px] font-semibold">
              <span className="opacity-65">Total Height:</span>
              <span style={{ color: accentHex }} className="font-bold font-cad-mono tabular-nums">
                {formatLength(totalHeightAboveGl, project.unitSystem)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-full glass-pill text-[11px]">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                title="Zoom Out"
                className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 font-cad-mono text-[10px] tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                title="Zoom In"
                className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset Fit"
                className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsInspectorOpen(true)}
              className="lg:hidden px-3 py-1.5 rounded-full glass-pill-active text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Inspector</span>
            </button>
          </div>
        </div>

        {/* Elevation / Section SVG Canvas */}
        <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-4 overflow-hidden">
          <svg
            viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full max-h-[82vh]"
          >
            <defs>
              <pattern id="elevBrick" width="360" height="180" patternUnits="userSpaceOnUse">
                <rect
                  width="360"
                  height="180"
                  fill="none"
                  stroke="#64748b"
                  strokeWidth="14"
                  strokeOpacity="0.45"
                />
                <line
                  x1="180"
                  y1="0"
                  x2="180"
                  y2="180"
                  stroke="#64748b"
                  strokeWidth="14"
                  strokeOpacity="0.45"
                />
              </pattern>

              <pattern id="concreteHatch" width="240" height="240" patternUnits="userSpaceOnUse">
                <polygon
                  points="35,45 48,68 22,68"
                  fill={isDark ? '#94a3b8' : '#334155'}
                  opacity="0.45"
                />
                <polygon
                  points="165,135 178,158 152,158"
                  fill={isDark ? '#94a3b8' : '#334155'}
                  opacity="0.45"
                />
                <circle
                  cx="110"
                  cy="190"
                  r="8"
                  fill={isDark ? '#94a3b8' : '#334155'}
                  opacity="0.4"
                />
                <circle
                  cx="200"
                  cy="60"
                  r="7"
                  fill={isDark ? '#94a3b8' : '#334155'}
                  opacity="0.4"
                />
              </pattern>

              <pattern
                id="earthHatch"
                width="280"
                height="280"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="280"
                  y2="0"
                  stroke="#64748b"
                  strokeWidth="22"
                  strokeOpacity="0.35"
                />
                <line
                  x1="0"
                  y1="140"
                  x2="280"
                  y2="140"
                  stroke="#64748b"
                  strokeWidth="18"
                  strokeOpacity="0.3"
                  strokeDasharray="35 30"
                />
              </pattern>
            </defs>

            {/* Natural Ground Level (GL) & Earth Fill */}
            <rect x="-1200" y="0" width={spanMm + 2400} height="850" fill="url(#earthHatch)" />
            <line
              x1="-1200"
              y1="0"
              x2={spanMm + 1200}
              y2="0"
              stroke={isDark ? '#94a3b8' : '#334155'}
              strokeWidth="45"
            />

            {/* Section Footings below GL */}
            {viewMode === 'section' && (
              <g>
                {[0, spanMm * 0.55, spanMm - 230].map((fx, idx) => (
                  <g key={`ftg-${idx}`}>
                    <rect
                      x={fx - 260}
                      y="320"
                      width="750"
                      height="240"
                      fill="url(#concreteHatch)"
                      stroke={isDark ? '#e4e4e7' : '#0f172a'}
                      strokeWidth="30"
                    />
                    <rect
                      x={fx}
                      y="0"
                      width="230"
                      height="320"
                      fill={isDark ? '#27272a' : '#cbd5e1'}
                      stroke={isDark ? '#e4e4e7' : '#0f172a'}
                      strokeWidth="28"
                    />
                  </g>
                ))}
              </g>
            )}

            {/* Plinth Masonry */}
            <rect
              x="0"
              y={-plinth}
              width={spanMm}
              height={plinth}
              fill={isDark ? '#27272a' : '#cbd5e1'}
              stroke={isDark ? '#e4e4e7' : '#0f172a'}
              strokeWidth="40"
            />

            {/* Entrance Plinth Steps */}
            {viewMode === 'front' && (
              <g>
                <rect
                  x={doorX - 120}
                  y={-plinth * 0.66}
                  width={doorW + 240}
                  height={plinth * 0.33}
                  fill={isDark ? '#3f3f46' : '#e2e8f0'}
                  stroke={isDark ? '#e4e4e7' : '#0f172a'}
                  strokeWidth="25"
                />
                <rect
                  x={doorX - 220}
                  y={-plinth * 0.33}
                  width={doorW + 440}
                  height={plinth * 0.33}
                  fill={isDark ? '#3f3f46' : '#f1f5f9'}
                  stroke={isDark ? '#e4e4e7' : '#0f172a'}
                  strokeWidth="25"
                />
              </g>
            )}

            {/* Main Building Floors */}
            {Array.from({ length: numFloors }).map((_, floorIdx) => {
              const floorBaseY = -(plinth + floorIdx * (floorH + slabT));
              const floorTopY = floorBaseY - floorH;
              const slabTopY = floorTopY - slabT;
              const showGroundDoor = floorIdx === 0 && viewMode === 'front';

              const windows: { wx: number; ww: number }[] = [];
              if (showGroundDoor) {
                if (leftWinSpace >= winW) {
                  windows.push({ wx: Math.round((doorX - winW) * 0.45), ww: winW });
                }
                if (rightWinSpace >= winW) {
                  windows.push({
                    wx: Math.round(doorX + doorW + (spanMm - (doorX + doorW) - winW) * 0.55),
                    ww: winW,
                  });
                }
              } else {
                windows.push(
                  { wx: Math.round(spanMm * 0.14), ww: winW },
                  { wx: Math.round(spanMm - spanMm * 0.14 - winW), ww: winW }
                );
              }

              return (
                <g key={`floor-${floorIdx}`}>
                  <rect
                    x="0"
                    y={floorTopY}
                    width={spanMm}
                    height={floorH}
                    fill={isDark ? '#18181b' : '#ffffff'}
                    stroke={isDark ? '#e4e4e7' : '#0f172a'}
                    strokeWidth="45"
                  />

                  {viewMode !== 'section' && (
                    <g>
                      {showGroundDoor && (
                        <g>
                          <rect
                            x={doorX}
                            y={floorBaseY - 2100}
                            width={doorW}
                            height="2100"
                            fill="#f59e0b"
                            fillOpacity="0.14"
                            stroke="#d97706"
                            strokeWidth="36"
                          />
                          <line
                            x1={doorX + doorW / 2}
                            y1={floorBaseY - 2100}
                            x2={doorX + doorW / 2}
                            y2={floorBaseY}
                            stroke="#d97706"
                            strokeWidth="22"
                          />
                          <circle
                            cx={doorX + doorW / 2 - 70}
                            cy={floorBaseY - 1050}
                            r="30"
                            fill="#d97706"
                          />
                          <circle
                            cx={doorX + doorW / 2 + 70}
                            cy={floorBaseY - 1050}
                            r="30"
                            fill="#d97706"
                          />
                          <rect
                            x={doorX - 150}
                            y={floorBaseY - 2240}
                            width={doorW + 300}
                            height="120"
                            fill={isDark ? '#3f3f46' : '#cbd5e1'}
                            stroke={isDark ? '#e4e4e7' : '#0f172a'}
                            strokeWidth="24"
                          />
                        </g>
                      )}

                      {windows.map((win, wi) => {
                        const wy = floorBaseY - levels.lintelLevelMm;
                        const wh = Math.max(600, levels.lintelLevelMm - levels.sillLevelMm);
                        return (
                          <g key={`win-${floorIdx}-${wi}`}>
                            <rect
                              x={win.wx}
                              y={wy}
                              width={win.ww}
                              height={wh}
                              fill={accentHex}
                              fillOpacity="0.16"
                              stroke={accentHex}
                              strokeWidth="34"
                            />
                            <line
                              x1={win.wx + win.ww / 3}
                              y1={wy}
                              x2={win.wx + win.ww / 3}
                              y2={wy + wh}
                              stroke={accentHex}
                              strokeWidth="18"
                            />
                            <line
                              x1={win.wx + (win.ww * 2) / 3}
                              y1={wy}
                              x2={win.wx + (win.ww * 2) / 3}
                              y2={wy + wh}
                              stroke={accentHex}
                              strokeWidth="18"
                            />
                            <line
                              x1={win.wx}
                              y1={wy + wh / 2}
                              x2={win.wx + win.ww}
                              y2={wy + wh / 2}
                              stroke={accentHex}
                              strokeWidth="16"
                            />
                            <rect
                              x={win.wx - 140}
                              y={wy - 110}
                              width={win.ww + 280}
                              height="100"
                              fill={isDark ? '#3f3f46' : '#cbd5e1'}
                              stroke={isDark ? '#e4e4e7' : '#0f172a'}
                              strokeWidth="22"
                            />
                            <rect
                              x={win.wx - 60}
                              y={wy + wh}
                              width={win.ww + 120}
                              height="75"
                              fill={isDark ? '#3f3f46' : '#cbd5e1'}
                              stroke={isDark ? '#e4e4e7' : '#0f172a'}
                              strokeWidth="20"
                            />
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {viewMode === 'section' && (
                    <g>
                      <rect
                        x="0"
                        y={floorTopY}
                        width="230"
                        height={floorH}
                        fill="url(#elevBrick)"
                        stroke={isDark ? '#e4e4e7' : '#0f172a'}
                        strokeWidth="32"
                      />
                      <rect
                        x={spanMm - 230}
                        y={floorTopY}
                        width="230"
                        height={floorH}
                        fill="url(#elevBrick)"
                        stroke={isDark ? '#e4e4e7' : '#0f172a'}
                        strokeWidth="32"
                      />
                      <rect
                        x={spanMm * 0.55}
                        y={floorTopY}
                        width="150"
                        height={floorH}
                        fill="url(#elevBrick)"
                        stroke={isDark ? '#e4e4e7' : '#0f172a'}
                        strokeWidth="28"
                      />
                      <rect
                        x={spanMm * 0.55}
                        y={floorBaseY - 2100}
                        width="150"
                        height="2100"
                        fill={isDark ? '#09090b' : '#ffffff'}
                        stroke="#d97706"
                        strokeWidth="26"
                      />
                      <text
                        x={spanMm * 0.28}
                        y={floorTopY + floorH * 0.52}
                        fontSize="145"
                        fontWeight="700"
                        textAnchor="middle"
                        fill={isDark ? '#94a3b8' : '#475569'}
                      >
                        LIVING / HALL (F{floorIdx + 1})
                      </text>
                      <text
                        x={spanMm * 0.77}
                        y={floorTopY + floorH * 0.52}
                        fontSize="145"
                        fontWeight="700"
                        textAnchor="middle"
                        fill={isDark ? '#94a3b8' : '#475569'}
                      >
                        BEDROOM (F{floorIdx + 1})
                      </text>
                    </g>
                  )}

                  <rect
                    x="-350"
                    y={slabTopY}
                    width={spanMm + 700}
                    height={slabT}
                    fill="url(#concreteHatch)"
                    stroke={isDark ? '#e4e4e7' : '#0f172a'}
                    strokeWidth="36"
                  />
                </g>
              );
            })}

            {/* Parapet Wall & Coping */}
            <rect
              x="0"
              y={-totalHeightAboveGl}
              width={spanMm}
              height={parapet}
              fill={isDark ? '#27272a' : '#e2e8f0'}
              stroke={isDark ? '#e4e4e7' : '#0f172a'}
              strokeWidth="40"
            />
            <rect
              x="-80"
              y={-totalHeightAboveGl - 80}
              width={spanMm + 160}
              height="80"
              fill={isDark ? '#3f3f46' : '#cbd5e1'}
              stroke={isDark ? '#e4e4e7' : '#0f172a'}
              strokeWidth="26"
            />

            {/* Overall Width Dimension on Top */}
            <g
              stroke={isDark ? '#94a3b8' : '#475569'}
              fill={isDark ? '#e2e8f0' : '#0f172a'}
              strokeWidth="22"
            >
              <line
                x1="0"
                y1={-totalHeightAboveGl - 420}
                x2={spanMm}
                y2={-totalHeightAboveGl - 420}
              />
              <line x1="0" y1={-totalHeightAboveGl - 520} x2="0" y2={-totalHeightAboveGl - 320} />
              <line
                x1={spanMm}
                y1={-totalHeightAboveGl - 520}
                x2={spanMm}
                y2={-totalHeightAboveGl - 320}
              />
              <text
                x={spanMm / 2}
                y={-totalHeightAboveGl - 500}
                fontSize="155"
                fontWeight="800"
                textAnchor="middle"
                stroke="none"
              >
                BUILDING SPAN: {formatLength(spanMm, project.unitSystem)}
              </text>
            </g>

            {/* Right-Side Slab Datum Note (Clear of slab chajja edge) */}
            <text
              x={spanMm + 470}
              y={roofTopY + slabT / 2 + 35}
              fontSize="110"
              fontWeight="600"
              fill={isDark ? '#94a3b8' : '#475569'}
            >
              SLAB ({formatLength(slabT, project.unitSystem)})
            </text>

            {/* Standard Architectural Level Markers (Dynamic & Unit-Aware) */}
            {levelMarkers.map((lvl, idx) => {
              const isHov = hoveredLevel === lvl.label;
              return (
                <g
                  key={`lvl-${idx}-${lvl.label}`}
                  transform={`translate(-550, ${lvl.y})`}
                  onMouseEnter={() => setHoveredLevel(lvl.label)}
                  onMouseLeave={() => setHoveredLevel(null)}
                  className="cursor-pointer"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2={spanMm + 1250}
                    y2="0"
                    stroke={isHov ? accentHex : '#94a3b8'}
                    strokeWidth={isHov ? '28' : '16'}
                    strokeDasharray="55 35"
                    opacity={isHov ? 0.95 : 0.55}
                  />
                  <polygon
                    points="0,0 -95,-45 -95,45"
                    fill={isHov ? accentHex : isDark ? '#e4e4e7' : '#0f172a'}
                  />
                  <circle
                    cx="-185"
                    cy="0"
                    r="82"
                    fill={isDark ? '#09090b' : '#ffffff'}
                    stroke={isHov ? accentHex : isDark ? '#e4e4e7' : '#0f172a'}
                    strokeWidth="22"
                  />
                  <text
                    x="-185"
                    y="30"
                    fontSize="92"
                    fontWeight="800"
                    textAnchor="middle"
                    fill={isDark ? '#f4f4f6' : '#0f172a'}
                  >
                    {idx + 1}
                  </text>
                  <text
                    x="-300"
                    y="-18"
                    fontSize="120"
                    fontWeight="700"
                    textAnchor="end"
                    fill={isDark ? '#f4f4f6' : '#0f172a'}
                  >
                    {lvl.label}
                  </text>
                  <text
                    x="-300"
                    y="116"
                    fontSize="130"
                    fontWeight="800"
                    textAnchor="end"
                    fill={accentHex}
                  >
                    RL {lvl.val}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Mobile Inspector Backdrop (< lg) */}
      {isInspectorOpen && (
        <button
          type="button"
          aria-label="Close elevation inspector"
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs border-0 p-0 cursor-default lg:hidden"
          onClick={() => setIsInspectorOpen(false)}
        />
      )}

      {/* Right Building Levels Inspector */}
      <aside
        className={`${
          isInspectorOpen
            ? 'fixed inset-y-0 right-0 z-40 flex w-80 max-w-[90vw] shadow-2xl'
            : 'hidden lg:flex lg:w-80'
        } border-l border-current/10 glass-panel p-4 flex-col gap-4 overflow-y-auto shrink-0 custom-scrollbar`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[var(--accent-hex)]" />
            <span className="font-semibold text-sm">Level Heights</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-[var(--ink-muted)] font-cad-mono">2D CAD Sheet</span>
            <button
              type="button"
              aria-label="Close elevation inspector"
              onClick={() => setIsInspectorOpen(false)}
              className="lg:hidden p-1 rounded-lg hover:bg-current/10 cursor-pointer vd-focus-ring"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <span className="text-[11px] opacity-60 block">Number of Storeys</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleUpdateLevels({ ...levels, numFloors: 1 })}
                className={`py-1.5 rounded-xl border text-center font-semibold cursor-pointer ${
                  levels.numFloors === 1
                    ? 'glass-pill-active border-[var(--accent-hex)]'
                    : 'border-current/15 opacity-60'
                }`}
              >
                G Only (Single)
              </button>
              <button
                type="button"
                onClick={() => handleUpdateLevels({ ...levels, numFloors: 2 })}
                className={`py-1.5 rounded-xl border text-center font-semibold cursor-pointer ${
                  levels.numFloors === 2
                    ? 'glass-pill-active border-[var(--accent-hex)]'
                    : 'border-current/15 opacity-60'
                }`}
              >
                G + 1 (Two Storey)
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor={`${fid}-plinth`} className="text-[11px] opacity-60">
              Plinth Height above GL (mm)
            </label>
            <input
              id={`${fid}-plinth`}
              type="number"
              min={0}
              step="50"
              value={levels.plinthHeightMm}
              onChange={(e) =>
                handleUpdateLevels({
                  ...levels,
                  plinthHeightMm: parseFiniteInput(e.target.value, levels.plinthHeightMm),
                })
              }
              className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${fid}-floor`} className="text-[11px] opacity-60">
              Floor-to-Ceiling Clear Height (mm)
            </label>
            <input
              id={`${fid}-floor`}
              type="number"
              min={2000}
              step="100"
              value={levels.floorHeightMm}
              onChange={(e) =>
                handleUpdateLevels({
                  ...levels,
                  floorHeightMm: parseFiniteInput(e.target.value, levels.floorHeightMm),
                })
              }
              className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor={`${fid}-sill`} className="text-[11px] opacity-60">
                Sill Level mm
              </label>
              <input
                id={`${fid}-sill`}
                type="number"
                min={0}
                step="50"
                value={levels.sillLevelMm}
                onChange={(e) =>
                  handleUpdateLevels({
                    ...levels,
                    sillLevelMm: parseFiniteInput(e.target.value, levels.sillLevelMm),
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${fid}-lintel`} className="text-[11px] opacity-60">
                Lintel Level mm
              </label>
              <input
                id={`${fid}-lintel`}
                type="number"
                min={1200}
                step="50"
                value={levels.lintelLevelMm}
                onChange={(e) =>
                  handleUpdateLevels({
                    ...levels,
                    lintelLevelMm: parseFiniteInput(e.target.value, levels.lintelLevelMm),
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor={`${fid}-slab`} className="text-[11px] opacity-60">
                Roof Slab mm
              </label>
              <input
                id={`${fid}-slab`}
                type="number"
                min={1}
                step="25"
                value={levels.slabThicknessMm}
                onChange={(e) =>
                  handleUpdateLevels({
                    ...levels,
                    slabThicknessMm: parseFiniteInput(e.target.value, levels.slabThicknessMm),
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${fid}-para`} className="text-[11px] opacity-60">
                Parapet mm
              </label>
              <input
                id={`${fid}-para`}
                type="number"
                min={0}
                step="50"
                value={levels.parapetHeightMm}
                onChange={(e) =>
                  handleUpdateLevels({
                    ...levels,
                    parapetHeightMm: parseFiniteInput(e.target.value, levels.parapetHeightMm),
                  })
                }
                className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
              />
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
        </div>

        {/* Total Height Breakdown Summary Card */}
        <div className="pt-3 border-t border-current/10 space-y-2 text-xs">
          <span className="font-semibold text-[var(--accent-hex)]">Vertical Stack Summary</span>
          <div className="p-3 rounded-2xl glass-card space-y-1 text-[11px] font-cad-mono tabular-nums">
            <div className="flex justify-between opacity-75">
              <span>Plinth:</span>
              <span>{formatLength(plinth, project.unitSystem)}</span>
            </div>
            <div className="flex justify-between opacity-75">
              <span>{numFloors} × (Clear + Slab):</span>
              <span>{formatLength(numFloors * (floorH + slabT), project.unitSystem)}</span>
            </div>
            <div className="flex justify-between opacity-75">
              <span>Parapet:</span>
              <span>{formatLength(parapet, project.unitSystem)}</span>
            </div>
            <div className="flex justify-between font-bold text-xs pt-1 border-t border-current/10 text-[var(--accent-hex)]">
              <span>Total Above GL:</span>
              <span>{formatLength(totalHeightAboveGl, project.unitSystem)}</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};

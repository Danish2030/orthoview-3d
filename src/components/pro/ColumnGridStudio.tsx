import React, { useId, useState, useMemo } from 'react';
import { Grid, Layers, Sliders, CheckCircle2, FileSpreadsheet, RefreshCw, X } from 'lucide-react';
import { CadLayerId, ColumnItem, ProProjectState, buildColumnGridFromRooms } from '../../types/pro';
import { ThemeMode } from '../../types';
import { AccentId } from '../../utils/accentTheme';
import { formatLength } from '../../utils/proUnits';
import { computeBuildingMetrics } from '../../utils/proMetrics';

interface ColumnGridStudioProps {
  project: ProProjectState;
  onUpdateProject: (next: ProProjectState) => void;
  theme: ThemeMode;
  accentId: AccentId;
  activeLayers: CadLayerId[];
}

export const ColumnGridStudio: React.FC<ColumnGridStudioProps> = ({
  project,
  onUpdateProject,
  theme,
  activeLayers,
}) => {
  const isDark = theme === 'blueprint';
  const grid = project.columnGrid;
  const [selectedColId, setSelectedColId] = useState<string>(grid.columns[0]?.id || '');
  const [detailMode, setDetailMode] = useState<'grid' | 'section' | 'split'>('split');
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const fid = useId();

  const selectedCol = useMemo(
    () => grid.columns.find((c) => c.id === selectedColId) || grid.columns[0],
    [grid.columns, selectedColId]
  );

  // Derive cumulative grid axis coordinates directly from xSpans & ySpans
  const { xAxes, yAxes, totalXSpan, totalYSpan, plinthSegments } = useMemo(() => {
    const xs: { label: string; coord: number }[] = [{ label: 'A', coord: 0 }];
    let curX = 0;
    grid.xSpans.forEach((s, idx) => {
      curX += s.spanMm;
      xs.push({ label: String.fromCharCode(66 + idx), coord: curX });
    });
    // Ensure grid covers all column X positions if custom columns exist
    grid.columns.forEach((c) => {
      if (!xs.some((a) => Math.abs(a.coord - c.x) < 15)) {
        xs.push({ label: c.gridX, coord: c.x });
      }
    });
    xs.sort((a, b) => a.coord - b.coord);

    const ys: { label: string; coord: number }[] = [{ label: '1', coord: 0 }];
    let curY = 0;
    grid.ySpans.forEach((s, idx) => {
      curY += s.spanMm;
      ys.push({ label: String(idx + 2), coord: curY });
    });
    grid.columns.forEach((c) => {
      if (!ys.some((a) => Math.abs(a.coord - c.y) < 15)) {
        ys.push({ label: c.gridY, coord: c.y });
      }
    });
    ys.sort((a, b) => a.coord - b.coord);

    const tX = Math.max(3000, xs[xs.length - 1]?.coord || 0);
    const tY = Math.max(3000, ys[ys.length - 1]?.coord || 0);

    // Connect adjacent columns sharing a horizontal or vertical grid line with plinth beams
    const segs: { x1: number; y1: number; x2: number; y2: number }[] = [];
    ys.forEach((row) => {
      const rowCols = grid.columns
        .filter((c) => Math.abs(c.y - row.coord) < 50)
        .sort((a, b) => a.x - b.x);
      for (let i = 0; i < rowCols.length - 1; i++) {
        segs.push({
          x1: rowCols[i].x,
          y1: rowCols[i].y,
          x2: rowCols[i + 1].x,
          y2: rowCols[i + 1].y,
        });
      }
    });
    xs.forEach((colAxis) => {
      const colCols = grid.columns
        .filter((c) => Math.abs(c.x - colAxis.coord) < 50)
        .sort((a, b) => a.y - b.y);
      for (let i = 0; i < colCols.length - 1; i++) {
        segs.push({
          x1: colCols[i].x,
          y1: colCols[i].y,
          x2: colCols[i + 1].x,
          y2: colCols[i + 1].y,
        });
      }
    });

    return { xAxes: xs, yAxes: ys, totalXSpan: tX, totalYSpan: tY, plinthSegments: segs };
  }, [grid.xSpans, grid.ySpans, grid.columns]);

  // Unified structural column height from buildingLevels + 1500mm foundation
  const metrics = useMemo(() => computeBuildingMetrics(project), [project]);
  const colHeightM = metrics.columnHeightM;

  // Handle column update
  const handleUpdateCol = (updated: ColumnItem) => {
    const nextCols = grid.columns.map((c) => (c.id === updated.id ? updated : c));
    onUpdateProject({
      ...project,
      columnGrid: { ...grid, columns: nextCols },
    });
  };

  // Sync grid & column centers from Floor Plan rooms
  const handleSyncGridFromPlan = () => {
    const synced = buildColumnGridFromRooms(project.rooms, grid, project.buildingLevels.numFloors);
    onUpdateProject({
      ...project,
      columnGrid: synced,
    });
    if (synced.columns.length > 0) {
      setSelectedColId(synced.columns[0].id);
    }
  };

  // Rebar / Steel calculation for the selected column
  const rebarSummary = useMemo(() => {
    if (!selectedCol) return { mainSteelKg: 0, stirrupSteelKg: 0, totalSteelKg: 0 };
    const barWeightPerM = (selectedCol.mainBarsDiaMm * selectedCol.mainBarsDiaMm) / 162;
    const mainWeight = colHeightM * selectedCol.mainBarsCount * barWeightPerM;

    const cover = 40;
    const innerW = Math.max(80, selectedCol.widthMm - 2 * cover);
    const innerD = Math.max(80, selectedCol.depthMm - 2 * cover);
    const pM = (2 * innerW + 2 * innerD + 150) / 1000;
    const numStirrups = Math.ceil((colHeightM * 1000) / Math.max(75, selectedCol.stirrupSpacingMm));
    const stirrupWeightPerM = (selectedCol.stirrupDiaMm * selectedCol.stirrupDiaMm) / 162;
    const stirrupWeight = numStirrups * pM * stirrupWeightPerM;

    return {
      mainSteelKg: mainWeight,
      stirrupSteelKg: stirrupWeight,
      totalSteelKg: mainWeight + stirrupWeight,
    };
  }, [selectedCol, colHeightM]);

  const showCols = activeLayers.includes('S-COLS');
  const showDims = activeLayers.includes('A-DIMS');
  const beamStroke = isDark ? '#38bdf8' : '#0284c7';
  const dimStroke = isDark ? '#94a3b8' : '#475569';

  // Proportional cross-section geometry & non-clipping viewBox
  const secW = Math.max(200, selectedCol?.widthMm || 300);
  const secD = Math.max(200, selectedCol?.depthMm || 450);
  const secVbW = secW + 520;
  const secVbH = secD + 220;

  const barPositions = useMemo(() => {
    const count = selectedCol?.mainBarsCount || 8;
    const left = 52;
    const right = secW - 52;
    const top = 52;
    const bot = secD - 52;
    const midX = secW / 2;
    const midY = secD / 2;
    const base = [
      { cx: left, cy: top },
      { cx: right, cy: top },
      { cx: left, cy: bot },
      { cx: right, cy: bot },
      { cx: left, cy: midY },
      { cx: right, cy: midY },
      { cx: midX, cy: top },
      { cx: midX, cy: bot },
    ];
    return base.slice(0, count);
  }, [selectedCol?.mainBarsCount, secW, secD]);

  return (
    <div className="w-full h-full min-h-0 flex flex-col lg:flex-row overflow-hidden relative">
      {/* Center Drafting Stage */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col h-full overflow-hidden relative">
        {/* Dedicated Top Controls Strip */}
        <div className="px-3 sm:px-4 pt-3 pb-2 z-20 shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-current/10 bg-current/[0.02]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="p-1 rounded-full glass-pill flex items-center gap-1 text-[11px] font-semibold shadow-sm">
              <button
                onClick={() => setDetailMode('grid')}
                className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer ${
                  detailMode === 'grid' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
                }`}
              >
                Structural Grid
              </button>
              <button
                onClick={() => setDetailMode('split')}
                className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer ${
                  detailMode === 'split' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
                }`}
              >
                Split View
              </button>
              <button
                onClick={() => setDetailMode('section')}
                className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer ${
                  detailMode === 'section' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
                }`}
              >
                RCC Section
              </button>
            </div>

            <button
              onClick={() => {
                onUpdateProject({
                  ...project,
                  columnGrid: { ...grid, showPlinthBeam: !grid.showPlinthBeam },
                });
              }}
              className={`px-3 py-1.5 rounded-full glass-pill text-[11px] font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer ${
                grid.showPlinthBeam ? 'text-[var(--accent-hex)]' : 'opacity-60'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="font-cad-mono tabular-nums">
                Beams ({formatLength(grid.beamWidthMm, project.unitSystem)} ×{' '}
                {formatLength(grid.beamDepthMm, project.unitSystem)})
              </span>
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

        {/* Drawing Canvases */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Grid Layout View */}
          {(detailMode === 'grid' || detailMode === 'split') && (
            <div
              className={`relative min-h-0 overflow-hidden flex items-center justify-center select-none p-3 sm:p-4 ${
                detailMode === 'split'
                  ? 'w-full lg:w-3/5 h-1/2 lg:h-full border-b lg:border-b-0 lg:border-r border-current/10'
                  : 'w-full h-full'
              }`}
            >
              <svg
                viewBox={`-2400 -2400 ${totalXSpan + 4800} ${totalYSpan + 4800}`}
                className="w-full h-full max-h-[85vh]"
              >
                {/* X Grid Lines (Dynamic from xSpans) */}
                {xAxes.map((axis) => (
                  <g key={`x-grid-${axis.label}-${axis.coord}`}>
                    <line
                      x1={axis.coord}
                      y1={-1300}
                      x2={axis.coord}
                      y2={totalYSpan + 1300}
                      stroke="#ef4444"
                      strokeWidth="30"
                      strokeDasharray="180 50 50 50"
                      opacity="0.8"
                    />
                    <circle
                      cx={axis.coord}
                      cy={-1550}
                      r="280"
                      fill={isDark ? '#09090b' : '#ffffff'}
                      stroke="#ef4444"
                      strokeWidth="40"
                    />
                    <text
                      x={axis.coord}
                      y={-1470}
                      fontSize="240"
                      fontWeight="bold"
                      textAnchor="middle"
                      fill="#ef4444"
                    >
                      {axis.label}
                    </text>
                    <circle
                      cx={axis.coord}
                      cy={totalYSpan + 1550}
                      r="280"
                      fill={isDark ? '#09090b' : '#ffffff'}
                      stroke="#ef4444"
                      strokeWidth="40"
                    />
                    <text
                      x={axis.coord}
                      y={totalYSpan + 1630}
                      fontSize="240"
                      fontWeight="bold"
                      textAnchor="middle"
                      fill="#ef4444"
                    >
                      {axis.label}
                    </text>
                  </g>
                ))}

                {/* Y Grid Lines (Dynamic from ySpans) */}
                {yAxes.map((axis) => (
                  <g key={`y-grid-${axis.label}-${axis.coord}`}>
                    <line
                      x1={-1300}
                      y1={axis.coord}
                      x2={totalXSpan + 1300}
                      y2={axis.coord}
                      stroke="#ef4444"
                      strokeWidth="30"
                      strokeDasharray="180 50 50 50"
                      opacity="0.8"
                    />
                    <circle
                      cx={-1550}
                      cy={axis.coord}
                      r="280"
                      fill={isDark ? '#09090b' : '#ffffff'}
                      stroke="#ef4444"
                      strokeWidth="40"
                    />
                    <text
                      x={-1550}
                      y={axis.coord + 80}
                      fontSize="240"
                      fontWeight="bold"
                      textAnchor="middle"
                      fill="#ef4444"
                    >
                      {axis.label}
                    </text>
                    <circle
                      cx={totalXSpan + 1550}
                      cy={axis.coord}
                      r="280"
                      fill={isDark ? '#09090b' : '#ffffff'}
                      stroke="#ef4444"
                      strokeWidth="40"
                    />
                    <text
                      x={totalXSpan + 1550}
                      y={axis.coord + 80}
                      fontSize="240"
                      fontWeight="bold"
                      textAnchor="middle"
                      fill="#ef4444"
                    >
                      {axis.label}
                    </text>
                  </g>
                ))}

                {/* Dynamic Plinth Beams Network connecting grid columns */}
                {grid.showPlinthBeam && (
                  <g opacity="0.6">
                    {plinthSegments.map((seg, i) => (
                      <line
                        key={`beam-${i}`}
                        x1={seg.x1}
                        y1={seg.y1}
                        x2={seg.x2}
                        y2={seg.y2}
                        stroke={beamStroke}
                        strokeWidth={grid.beamWidthMm}
                      />
                    ))}
                  </g>
                )}

                {/* Columns & Footings */}
                {showCols &&
                  grid.columns.map((col, idx) => {
                    const isSelected = col.id === (selectedCol?.id || selectedColId);
                    return (
                      <g
                        key={col.id}
                        onClick={() => setSelectedColId(col.id)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={col.x - col.footingWidthMm / 2}
                          y={col.y - col.footingLengthMm / 2}
                          width={col.footingWidthMm}
                          height={col.footingLengthMm}
                          fill={isSelected ? 'rgba(239, 68, 68, 0.14)' : 'none'}
                          stroke="#ef4444"
                          strokeWidth="25"
                          strokeDasharray="60 40"
                          opacity="0.75"
                        />
                        <rect
                          x={col.x - col.widthMm / 2}
                          y={col.y - col.depthMm / 2}
                          width={col.widthMm}
                          height={col.depthMm}
                          fill={isSelected ? '#ef4444' : isDark ? '#27272a' : '#cbd5e1'}
                          stroke="#ef4444"
                          strokeWidth="40"
                        />
                        <text
                          x={col.x + col.widthMm / 2 + 80}
                          y={col.y - col.depthMm / 2}
                          fontSize="160"
                          fontWeight="bold"
                          fill={isSelected ? '#ef4444' : 'currentColor'}
                        >
                          C{idx + 1} ({col.gridX}-{col.gridY})
                        </text>
                      </g>
                    );
                  })}

                {/* Dynamic X and Y Bay Dimensions Callouts (A-DIMS) */}
                {showDims && (
                  <g opacity="0.9">
                    {xAxes.slice(0, -1).map((a, i) => {
                      const next = xAxes[i + 1];
                      const span = next.coord - a.coord;
                      if (span <= 0) return null;
                      return (
                        <g key={`xdim-${i}`}>
                          <line
                            x1={a.coord}
                            y1={-900}
                            x2={next.coord}
                            y2={-900}
                            stroke={dimStroke}
                            strokeWidth="25"
                          />
                          <text
                            x={(a.coord + next.coord) / 2}
                            y={-990}
                            fontSize="180"
                            fontWeight="600"
                            textAnchor="middle"
                            fill={dimStroke}
                          >
                            {formatLength(span, project.unitSystem)}
                          </text>
                        </g>
                      );
                    })}
                    {yAxes.slice(0, -1).map((a, i) => {
                      const next = yAxes[i + 1];
                      const span = next.coord - a.coord;
                      if (span <= 0) return null;
                      return (
                        <g key={`ydim-${i}`}>
                          <line
                            x1={-900}
                            y1={a.coord}
                            x2={-900}
                            y2={next.coord}
                            stroke={dimStroke}
                            strokeWidth="25"
                          />
                          <text
                            x={-1000}
                            y={(a.coord + next.coord) / 2 + 60}
                            fontSize="170"
                            fontWeight="600"
                            textAnchor="end"
                            fill={dimStroke}
                          >
                            {formatLength(span, project.unitSystem)}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                )}
              </svg>
            </div>
          )}

          {/* RCC Column Cross-Section Detail View */}
          {(detailMode === 'section' || detailMode === 'split') && (
            <div
              className={`relative min-h-0 overflow-y-auto flex flex-col items-center justify-center p-4 sm:p-6 custom-scrollbar ${
                detailMode === 'split' ? 'w-full lg:w-2/5 h-1/2 lg:h-full' : 'w-full h-full'
              }`}
            >
              <div className="w-full max-w-sm flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-bold text-[var(--accent-hex)] uppercase tracking-wider flex items-center gap-1.5">
                  <Grid className="w-3.5 h-3.5" />
                  RCC Section: {selectedCol?.gridX}-{selectedCol?.gridY}
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 font-bold font-cad-mono tabular-nums">
                  {selectedCol
                    ? `${formatLength(selectedCol.widthMm, project.unitSystem)} × ${formatLength(selectedCol.depthMm, project.unitSystem)}`
                    : ''}
                </span>
              </div>

              {/* Proportional Vector SVG Cross-Section with Unclipped Labels */}
              <svg
                viewBox={`-110 -80 ${secVbW} ${secVbH}`}
                className="w-full max-w-[330px] max-h-[260px]"
              >
                {/* Concrete Boundary */}
                <rect
                  x="0"
                  y="0"
                  width={secW}
                  height={secD}
                  fill={isDark ? '#1c1c21' : '#f1f5f9'}
                  stroke="#ef4444"
                  strokeWidth="6"
                />

                {/* Concrete Hatch triangles */}
                <g fill="currentColor" opacity="0.15">
                  <polygon
                    points={`${secW * 0.18},${secD * 0.16} ${secW * 0.21},${secD * 0.19} ${secW * 0.15},${secD * 0.19}`}
                  />
                  <polygon
                    points={`${secW * 0.62},${secD * 0.3} ${secW * 0.65},${secD * 0.33} ${secW * 0.59},${secD * 0.33}`}
                  />
                  <polygon
                    points={`${secW * 0.34},${secD * 0.62} ${secW * 0.37},${secD * 0.65} ${secW * 0.31},${secD * 0.65}`}
                  />
                  <polygon
                    points={`${secW * 0.72},${secD * 0.8} ${secW * 0.75},${secD * 0.83} ${secW * 0.69},${secD * 0.83}`}
                  />
                </g>

                {/* Stirrup Link (40mm clear cover) */}
                <rect
                  x="40"
                  y="40"
                  width={secW - 80}
                  height={secD - 80}
                  rx="10"
                  fill="none"
                  stroke={beamStroke}
                  strokeWidth="4"
                />
                <path d="M 60 50 L 40 40 L 75 75" fill="none" stroke={beamStroke} strokeWidth="4" />

                {/* Main Longitudinal Steel Bars */}
                {barPositions.map((bar, i) => (
                  <circle
                    key={`bar-${i}`}
                    cx={bar.cx}
                    cy={bar.cy}
                    r="12"
                    fill="#ef4444"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                ))}

                {/* Callout Annotations (Well within viewBox) */}
                <line
                  x1={secW - 40}
                  y1="52"
                  x2={secW + 55}
                  y2="30"
                  stroke={dimStroke}
                  strokeWidth="2"
                />
                <text x={secW + 65} y="36" fontSize="20" fill="#ef4444" fontWeight="bold">
                  {selectedCol?.mainBarsCount} - Ø{selectedCol?.mainBarsDiaMm} mm Fe500
                </text>

                <line
                  x1={secW - 40}
                  y1={secD * 0.45}
                  x2={secW + 55}
                  y2={secD * 0.45}
                  stroke={dimStroke}
                  strokeWidth="2"
                />
                <text
                  x={secW + 65}
                  y={secD * 0.45 + 6}
                  fontSize="18"
                  fill={beamStroke}
                  fontWeight="bold"
                >
                  Stirrups Ø{selectedCol?.stirrupDiaMm} @ {selectedCol?.stirrupSpacingMm} c/c
                </text>

                <line
                  x1="0"
                  y1={secD + 26}
                  x2={secW}
                  y2={secD + 26}
                  stroke={dimStroke}
                  strokeWidth="2"
                />
                <text
                  x={secW / 2}
                  y={secD + 52}
                  fontSize="19"
                  textAnchor="middle"
                  fill={dimStroke}
                  fontWeight="600"
                >
                  Clear Cover = 40 mm
                </text>
              </svg>

              {/* 3D Isometric Footing & Column Pedestal Graphic */}
              <div className="w-full max-w-sm mt-2 pt-2 border-t border-current/10">
                <div className="text-[10px] font-cad-mono uppercase tracking-wider opacity-60 mb-1 text-center">
                  3D Isometric Pad Footing &amp; Column Stub
                </div>
                <svg viewBox="0 0 260 130" className="w-full h-24">
                  <polygon
                    points="130,122 232,90 130,58 28,90"
                    fill={isDark ? '#18181b' : '#e2e8f0'}
                    stroke="#64748b"
                    strokeWidth="1.5"
                  />
                  <polygon
                    points="130,108 214,82 130,56 46,82"
                    fill="rgba(239,68,68,0.14)"
                    stroke="#ef4444"
                    strokeWidth="1.6"
                  />
                  <polygon
                    points="46,82 130,108 130,92 64,72"
                    fill="rgba(239,68,68,0.22)"
                    stroke="#ef4444"
                    strokeWidth="1.3"
                  />
                  <polygon
                    points="214,82 130,108 130,92 196,72"
                    fill="rgba(239,68,68,0.12)"
                    stroke="#ef4444"
                    strokeWidth="1.3"
                  />
                  <polygon
                    points="64,72 130,92 130,68 106,60"
                    fill="rgba(56,189,248,0.12)"
                    stroke="#ef4444"
                    strokeWidth="1.3"
                  />
                  <polygon
                    points="196,72 130,92 130,68 154,60"
                    fill="rgba(56,189,248,0.08)"
                    stroke="#ef4444"
                    strokeWidth="1.3"
                  />
                  <polygon
                    points="106,60 130,68 130,22 106,14"
                    fill={isDark ? '#27272a' : '#cbd5e1'}
                    stroke="#ef4444"
                    strokeWidth="1.5"
                  />
                  <polygon
                    points="154,60 130,68 130,22 154,14"
                    fill={isDark ? '#1f1f24' : '#e2e8f0'}
                    stroke="#ef4444"
                    strokeWidth="1.5"
                  />
                  <polygon
                    points="130,22 154,14 130,6 106,14"
                    fill="rgba(239,68,68,0.28)"
                    stroke="#ef4444"
                    strokeWidth="1.5"
                  />
                  {[116, 125, 135, 144].map((rx) => (
                    <line
                      key={rx}
                      x1={rx}
                      y1="14"
                      x2={rx}
                      y2="2"
                      stroke={beamStroke}
                      strokeWidth="2"
                    />
                  ))}
                  <text
                    x="10"
                    y="24"
                    fontSize="8.5"
                    fontFamily="monospace"
                    fill="currentColor"
                    opacity="0.75"
                  >
                    FTG:{' '}
                    {selectedCol
                      ? `${formatLength(selectedCol.footingWidthMm, project.unitSystem)}×${formatLength(selectedCol.footingLengthMm, project.unitSystem)}`
                      : ''}
                  </text>
                  <text x="10" y="38" fontSize="8.5" fontFamily="monospace" fill={beamStroke}>
                    {selectedCol?.mainBarsCount}-Ø{selectedCol?.mainBarsDiaMm} Dowels
                  </text>
                </svg>
              </div>

              {/* Steel Weight Summary Card */}
              <div className="w-full max-w-sm mt-2 p-3 rounded-2xl glass-card text-xs space-y-1">
                <div className="flex items-center justify-between text-[11px] opacity-75">
                  <span>Main Bars (L={formatLength(colHeightM * 1000, project.unitSystem)}):</span>
                  <span className="font-cad-mono font-bold tabular-nums">
                    {rebarSummary.mainSteelKg.toFixed(1)} kg
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] opacity-75">
                  <span>Ties / Links Weight:</span>
                  <span className="font-cad-mono font-bold tabular-nums">
                    {rebarSummary.stirrupSteelKg.toFixed(1)} kg
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs font-bold pt-1 border-t border-current/10">
                  <span>Total Steel per Column:</span>
                  <span className="text-[var(--accent-hex)] font-cad-mono tabular-nums">
                    {rebarSummary.totalSteelKg.toFixed(1)} kg
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Inspector Backdrop (< lg) */}
      {isInspectorOpen && (
        <button
          type="button"
          aria-label="Close column inspector"
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs border-0 p-0 cursor-default lg:hidden"
          onClick={() => setIsInspectorOpen(false)}
        />
      )}

      {/* Right Column Parameter Inspector */}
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
            <span className="font-semibold text-sm">Column Settings</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-[var(--ink-muted)] font-cad-mono">
              Concept Layout
            </span>
            <button
              type="button"
              aria-label="Close column inspector"
              onClick={() => setIsInspectorOpen(false)}
              className="lg:hidden p-1 rounded-lg hover:bg-current/10 cursor-pointer vd-focus-ring"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sync Grid Button */}
        <button
          type="button"
          onClick={handleSyncGridFromPlan}
          className="w-full py-2 px-3 rounded-xl glass-pill text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:border-[var(--accent-hex)]"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[var(--accent-hex)]" />
          <span>Sync Grid from Floor Plan</span>
        </button>

        {/* Selected Column Dropdown */}
        <div className="space-y-1">
          <label htmlFor={`${fid}-col`} className="text-[11px] font-medium opacity-60">
            Selected Column ID
          </label>
          <select
            id={`${fid}-col`}
            value={selectedCol?.id || selectedColId}
            onChange={(e) => setSelectedColId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl glass-input text-xs font-semibold cursor-pointer"
          >
            {grid.columns.map((c, idx) => (
              <option
                key={c.id}
                value={c.id}
                className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
              >
                C{idx + 1} ({c.gridX}-{c.gridY}) • {formatLength(c.widthMm, project.unitSystem)} ×{' '}
                {formatLength(c.depthMm, project.unitSystem)}
              </option>
            ))}
          </select>
        </div>

        {selectedCol && (
          <div className="space-y-4 text-xs">
            {/* Dimensions Width & Depth */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor={`${fid}-w`} className="text-[11px] opacity-60">
                  Width (X) mm
                </label>
                <input
                  id={`${fid}-w`}
                  type="number"
                  step="25"
                  value={selectedCol.widthMm}
                  onChange={(e) =>
                    handleUpdateCol({
                      ...selectedCol,
                      widthMm: Math.max(150, Number(e.target.value) || 230),
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={`${fid}-d`} className="text-[11px] opacity-60">
                  Depth (Y) mm
                </label>
                <input
                  id={`${fid}-d`}
                  type="number"
                  step="25"
                  value={selectedCol.depthMm}
                  onChange={(e) =>
                    handleUpdateCol({
                      ...selectedCol,
                      depthMm: Math.max(150, Number(e.target.value) || 230),
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                />
              </div>
            </div>

            {/* Footing Dimensions */}
            <div className="pt-2 border-t border-current/10 space-y-2">
              <span className="font-semibold text-xs flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-rose-500" />
                Foundation Pad
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor={`${fid}-fw`} className="text-[11px] opacity-60">
                    Pad Width mm
                  </label>
                  <input
                    id={`${fid}-fw`}
                    type="number"
                    step="50"
                    value={selectedCol.footingWidthMm}
                    onChange={(e) =>
                      handleUpdateCol({
                        ...selectedCol,
                        footingWidthMm: Math.max(600, Number(e.target.value) || 900),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor={`${fid}-fl`} className="text-[11px] opacity-60">
                    Pad Length mm
                  </label>
                  <input
                    id={`${fid}-fl`}
                    type="number"
                    step="50"
                    value={selectedCol.footingLengthMm}
                    onChange={(e) =>
                      handleUpdateCol({
                        ...selectedCol,
                        footingLengthMm: Math.max(600, Number(e.target.value) || 900),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                  />
                </div>
              </div>
            </div>

            {/* Reinforcement Configuration */}
            <div className="pt-2 border-t border-current/10 space-y-2">
              <span className="font-semibold text-xs flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--accent-hex)]" />
                Reinforcement Steel
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor={`${fid}-bars`} className="text-[11px] opacity-60">
                    Bar Count
                  </label>
                  <select
                    id={`${fid}-bars`}
                    value={selectedCol.mainBarsCount}
                    onChange={(e) =>
                      handleUpdateCol({ ...selectedCol, mainBarsCount: Number(e.target.value) })
                    }
                    className="w-full px-3 py-1.5 rounded-xl glass-input font-semibold cursor-pointer"
                  >
                    <option
                      value="4"
                      className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                    >
                      4 nos.
                    </option>
                    <option
                      value="6"
                      className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                    >
                      6 nos.
                    </option>
                    <option
                      value="8"
                      className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                    >
                      8 nos.
                    </option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor={`${fid}-dia`} className="text-[11px] opacity-60">
                    Main Bar Dia
                  </label>
                  <select
                    id={`${fid}-dia`}
                    value={selectedCol.mainBarsDiaMm}
                    onChange={(e) =>
                      handleUpdateCol({ ...selectedCol, mainBarsDiaMm: Number(e.target.value) })
                    }
                    className="w-full px-3 py-1.5 rounded-xl glass-input font-semibold cursor-pointer"
                  >
                    <option
                      value="12"
                      className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                    >
                      Ø12 mm
                    </option>
                    <option
                      value="16"
                      className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                    >
                      Ø16 mm
                    </option>
                    <option
                      value="20"
                      className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                    >
                      Ø20 mm
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="space-y-1">
                  <label htmlFor={`${fid}-stir`} className="text-[11px] opacity-60">
                    Stirrup Dia
                  </label>
                  <select
                    id={`${fid}-stir`}
                    value={selectedCol.stirrupDiaMm}
                    onChange={(e) =>
                      handleUpdateCol({ ...selectedCol, stirrupDiaMm: Number(e.target.value) })
                    }
                    className="w-full px-3 py-1.5 rounded-xl glass-input font-semibold cursor-pointer"
                  >
                    <option
                      value="8"
                      className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                    >
                      Ø8 mm
                    </option>
                    <option
                      value="10"
                      className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}
                    >
                      Ø10 mm
                    </option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor={`${fid}-sp`} className="text-[11px] opacity-60">
                    Spacing c/c (mm)
                  </label>
                  <input
                    id={`${fid}-sp`}
                    type="number"
                    step="25"
                    value={selectedCol.stirrupSpacingMm}
                    onChange={(e) =>
                      handleUpdateCol({
                        ...selectedCol,
                        stirrupSpacingMm: Math.max(75, Number(e.target.value) || 150),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};

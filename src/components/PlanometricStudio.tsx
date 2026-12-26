import React, { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { Download, Plus, Trash2, RotateCcw, Layers, Wand2 } from 'lucide-react';
import { PlanometricBlock, PlanometricParams, ThemeMode } from '../types';
import { buildConstructionSteps, type ConstructionStep } from '../utils/constructionSteps';
import { Q2_DEFAULT_PLANOMETRIC } from '../utils/examBank';
import { parsePlanometricQuestion } from '../utils/questionParser';
import { ConstructionPlayer } from './ConstructionPlayer';
import { StudioSkeleton } from './StudioSkeleton';

const Planometric3DCanvas = lazy(() =>
  import('./Planometric3DCanvas').then((m) => ({ default: m.Planometric3DCanvas }))
);

interface PlanometricStudioProps {
  params: PlanometricParams;
  onChangeParams: (next: PlanometricParams) => void;
  theme: ThemeMode;
}

const COS45 = Math.SQRT1_2;

export const PlanometricStudio: React.FC<PlanometricStudioProps> = ({
  params,
  onChangeParams,
  theme,
}) => {
  const isDark = theme === 'blueprint';
  const [showHidden, setShowHidden] = useState(true);
  const [viewMode, setViewMode] = useState<'2d' | '3d' | 'presentation'>('2d');
  const [questionText, setQuestionText] = useState('');
  const [parsedStatus, setParsedStatus] = useState<string | null>(null);
  const [activePrimitives, setActivePrimitives] = useState<Set<string> | null>(null);
  const [showConstructionLines, setShowConstructionLines] = useState(true);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const steps = useMemo(() => buildConstructionSteps({ kind: 'planometric', params }), [params]);

  const handleStepChange = useCallback(
    ({
      step,
      showConstructionLines: show,
    }: {
      step: ConstructionStep;
      showConstructionLines: boolean;
    }) => {
      setActivePrimitives(new Set(step.primitives));
      setShowConstructionLines(show);
    },
    []
  );

  const hasPrim = (id: string) => (activePrimitives ? activePrimitives.has(id) : true);
  const showExtrusions = hasPrim('extrusions');
  const showStepHidden = showHidden && hasPrim('hidden');

  const handleSolvePlanometricQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim()) return;
    const result = parsePlanometricQuestion(questionText);
    onChangeParams(result.params);
    setParsedStatus(result.notes.join(' • '));
  };

  const updateBlock = (id: string, field: keyof PlanometricBlock, value: number | string) => {
    onChangeParams({
      ...params,
      blocks: params.blocks.map((b) => (b.id === id ? { ...b, [field]: value } : b)),
    });
  };

  const addBlock = () => {
    const idx = params.blocks.length + 1;
    const newBlock: PlanometricBlock = {
      id: `b-${Date.now()}`,
      label: `Block ${idx}`,
      x: 20,
      y: 10,
      dx: 20,
      dy: 15,
      dz: 15,
    };
    onChangeParams({ ...params, blocks: [...params.blocks, newBlock] });
  };

  const removeBlock = (id: string) => {
    onChangeParams({
      ...params,
      blocks: params.blocks.filter((b) => b.id !== id),
    });
  };

  const handleExportSVG = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `VectorDesk_Planometric_${params.baseX}x${params.baseY}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // True 45°/45° Planometric projection (right angles in plan preserved!)
  const scale = 2.6;
  const cx = 310;
  const cy = 370;

  const proj = (x: number, y: number, z: number) => ({
    sx: cx + (x - y) * COS45 * scale,
    sy: cy - (x + y) * COS45 * scale - z * scale,
  });

  const ptsStr = (pts: { sx: number; sy: number }[]) =>
    pts.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ');

  // Painter's depth sort: back-most (largest x+y) drawn first
  const sortedBlocks = [...params.blocks].sort(
    (a, b) => b.x + b.dx / 2 + b.y + b.dy / 2 - (a.x + a.dx / 2 + a.y + a.dy / 2)
  );

  const strokeInk = isDark ? '#f4f4f6' : '#0d0d10';
  const strokeMuted = isDark ? '#71717a' : '#71717a';
  const topFill = isDark ? '#27272c' : '#ffffff';
  const leftFill = isDark ? '#1c1c21' : '#e4e4e7';
  const rightFill = isDark ? '#141418' : '#d4d4d8';
  const baseFill = isDark ? '#111115' : '#f4f4f5';

  // Base plate corners
  const basePts = [
    proj(0, 0, 0),
    proj(params.baseX, 0, 0),
    proj(params.baseX, params.baseY, 0),
    proj(0, params.baseY, 0),
  ];

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 overflow-y-auto lg:overflow-hidden">
      {/* Left Control Panel */}
      <aside className="lg:col-span-4 rounded-[24px] glass-panel border p-5 flex flex-col justify-between lg:overflow-y-auto custom-scrollbar space-y-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[10px] uppercase tracking-[0.18em] opacity-55 font-semibold">
                Module 1 • True Plan 45°/45°
              </div>
              <h2 className="text-lg font-semibold tracking-[-0.02em] mt-0.5">
                Planometric Builder
              </h2>
            </div>
            <button
              onClick={() => onChangeParams(Q2_DEFAULT_PLANOMETRIC)}
              className="px-3 py-1.5 rounded-full glass-pill text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Load Q2</span>
            </button>
          </div>

          {/* Ask / Paste Planometric Question Box */}
          <form
            onSubmit={handleSolvePlanometricQuestion}
            className="p-3.5 rounded-2xl glass-card space-y-2.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 opacity-80" />
                Ask Planometric Question
              </span>
              <span className="text-[10px] opacity-55">Auto-Draw 45°/45°</span>
            </div>
            <textarea
              rows={2}
              aria-label="Engineering graphics planometric question"
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="e.g. Base 120x60 mm with blocks 30/30/30 top-left, 25/20/15 at (50, 15), and 35/25/20 bottom-right..."
              className="w-full p-2.5 rounded-xl text-[11px] glass-input resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setQuestionText(
                    'Draw the planometric view of base 100x50 mm with blocks 25/25/25 top-left, 20/10/10 at (50, 10), and 30/20/20 bottom-right.'
                  )
                }
                className="text-[10px] opacity-60 hover:opacity-100 underline cursor-pointer"
              >
                Try sample
              </button>
              <button
                type="submit"
                disabled={!questionText.trim()}
                className="px-3.5 py-1.5 rounded-full glass-pill-active text-[11px] font-semibold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
              >
                <Wand2 className="w-3 h-3" />
                <span>Draw Planometric</span>
              </button>
            </div>
            {parsedStatus && (
              <div className="text-[10px] opacity-75 pt-1.5 border-t border-current/10 leading-relaxed">
                {parsedStatus}
              </div>
            )}
          </form>

          {/* Base Plate Dimensions */}
          <div className="p-3.5 rounded-2xl glass-card space-y-2.5">
            <div className="text-xs font-semibold">Base Plate (mm)</div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] opacity-60 block">Base X</span>
                <input
                  type="number"
                  min={20}
                  max={180}
                  value={params.baseX}
                  onChange={(e) =>
                    onChangeParams({ ...params, baseX: Math.max(20, Number(e.target.value) || 20) })
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl glass-input tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] opacity-60 block">Base Y</span>
                <input
                  type="number"
                  min={20}
                  max={120}
                  value={params.baseY}
                  onChange={(e) =>
                    onChangeParams({ ...params, baseY: Math.max(20, Number(e.target.value) || 20) })
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl glass-input tabular-nums"
                />
              </label>
            </div>
          </div>

          {/* Blocks List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">
                X / Y / Z Blocks ({params.blocks.length})
              </span>
              <button
                onClick={addBlock}
                className="px-2.5 py-1 rounded-full glass-pill text-[11px] font-medium flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Block</span>
              </button>
            </div>

            {params.blocks.map((blk) => (
              <div key={blk.id} className="p-3 rounded-2xl glass-card space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    aria-label={`Block label for ${blk.label}`}
                    value={blk.label}
                    onChange={(e) => updateBlock(blk.id, 'label', e.target.value)}
                    className="text-xs font-semibold bg-transparent focus:outline-none w-full"
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${blk.label}`}
                    onClick={() => removeBlock(blk.id)}
                    className="p-1 rounded-full opacity-70 hover:opacity-100 cursor-pointer"
                    title="Remove block"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-5 gap-1.5 text-[10px]">
                  {[
                    { f: 'x' as const, t: 'Pos X' },
                    { f: 'y' as const, t: 'Pos Y' },
                    { f: 'dx' as const, t: 'X' },
                    { f: 'dy' as const, t: 'Y' },
                    { f: 'dz' as const, t: 'Z' },
                  ].map((col) => (
                    <label key={col.f} className="space-y-0.5">
                      <span className="opacity-55 block">{col.t}</span>
                      <input
                        type="number"
                        value={blk[col.f]}
                        onChange={(e) => updateBlock(blk.id, col.f, Number(e.target.value) || 0)}
                        className="w-full px-1.5 py-1 text-[11px] rounded-lg glass-input tabular-nums"
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <label className="flex items-center justify-between p-3 rounded-2xl glass-card text-xs cursor-pointer">
            <span className="font-medium">Show Hidden Back Edges</span>
            <input
              type="checkbox"
              checked={showHidden}
              onChange={(e) => setShowHidden(e.target.checked)}
              className="w-4 h-4 cursor-pointer"
            />
          </label>
        </div>

        <button
          onClick={handleExportSVG}
          className="w-full py-2.5 rounded-full glass-pill-active text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Planometric (SVG)</span>
        </button>
      </aside>

      {/* Right Dual Sheet: 2D Plan + 45°/45° Planometric View */}
      <section
        className={`lg:col-span-8 min-h-[380px] lg:min-h-0 rounded-[24px] border overflow-hidden flex flex-col ${
          isDark
            ? 'bg-[#0b0b0e] border-white/15 text-[#f4f4f6]'
            : 'bg-[#fafafb] border-black/15 text-[#0d0d10]'
        }`}
      >
        <div className="px-5 py-3 border-b border-current/10 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2 font-semibold">
            <Layers className="w-4 h-4 opacity-70" />
            <span>Planometric Projection &amp; 3D Diorama</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="p-0.5 rounded-full glass-pill flex items-center gap-0.5 text-[11px] font-semibold">
              <button
                type="button"
                data-testid="planometric-view-2d"
                aria-pressed={viewMode === '2d'}
                onClick={() => setViewMode('2d')}
                className={`px-2.5 py-1 rounded-full cursor-pointer ${
                  viewMode === '2d' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
                }`}
              >
                2D CAD
              </button>
              <button
                type="button"
                data-testid="planometric-view-3d"
                aria-pressed={viewMode === '3d'}
                onClick={() => setViewMode('3d')}
                className={`px-2.5 py-1 rounded-full cursor-pointer ${
                  viewMode === '3d' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
                }`}
              >
                3D Diorama
              </button>
              <button
                type="button"
                data-testid="planometric-view-presentation"
                aria-pressed={viewMode === 'presentation'}
                onClick={() => setViewMode('presentation')}
                className={`px-2.5 py-1 rounded-full cursor-pointer ${
                  viewMode === 'presentation' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
                }`}
              >
                Presentation
              </button>
            </div>
            <span className="text-[11px] opacity-80 tabular-nums hidden sm:inline">
              Base {params.baseX} × {params.baseY} mm
            </span>
          </div>
        </div>

        {viewMode !== '2d' ? (
          <div className="flex-1 min-h-0 flex flex-col">
            <Suspense fallback={<StudioSkeleton label="Loading 3D Planometric Diorama..." />}>
              <Planometric3DCanvas
                params={params}
                isDark={isDark}
                presentationMode={viewMode === 'presentation'}
              />
            </Suspense>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
            <svg
              ref={svgRef}
              viewBox="0 0 720 460"
              className="w-full h-full max-h-[540px]"
              style={{ fontFamily: "'Inter Variable', system-ui, sans-serif" }}
            >
              <rect width="720" height="460" fill={isDark ? '#0b0b0e' : '#fafafb'} />

              {/* 45°/45° Base Plate */}
              <polygon
                points={ptsStr(basePts)}
                fill={baseFill}
                stroke={strokeInk}
                strokeWidth="1.8"
              />

              {/* Axis Reference Lines at Origin */}
              {showConstructionLines && hasPrim('axes') && (
                <>
                  <line
                    x1={proj(0, 0, 0).sx}
                    y1={proj(0, 0, 0).sy}
                    x2={proj(params.baseX + 20, 0, 0).sx}
                    y2={proj(params.baseX + 20, 0, 0).sy}
                    stroke={strokeMuted}
                    strokeWidth="1"
                    strokeDasharray="4 3"
                  />
                  <text
                    x={proj(params.baseX + 24, 0, 0).sx}
                    y={proj(params.baseX + 24, 0, 0).sy}
                    fill={strokeMuted}
                    fontSize="11"
                    fontWeight="600"
                  >
                    X (45°)
                  </text>

                  <line
                    x1={proj(0, 0, 0).sx}
                    y1={proj(0, 0, 0).sy}
                    x2={proj(0, params.baseY + 20, 0).sx}
                    y2={proj(0, params.baseY + 20, 0).sy}
                    stroke={strokeMuted}
                    strokeWidth="1"
                    strokeDasharray="4 3"
                  />
                  <text
                    x={proj(0, params.baseY + 24, 0).sx - 28}
                    y={proj(0, params.baseY + 24, 0).sy}
                    fill={strokeMuted}
                    fontSize="11"
                    fontWeight="600"
                  >
                    Y (45°)
                  </text>

                  <line
                    x1={proj(0, 0, 0).sx}
                    y1={proj(0, 0, 0).sy}
                    x2={proj(0, 0, 42).sx}
                    y2={proj(0, 0, 42).sy}
                    stroke={strokeMuted}
                    strokeWidth="1"
                    strokeDasharray="4 3"
                  />
                  <text
                    x={proj(0, 0, 46).sx - 12}
                    y={proj(0, 0, 46).sy}
                    fill={strokeMuted}
                    fontSize="11"
                    fontWeight="600"
                  >
                    Z (90°)
                  </text>
                </>
              )}

              {/* Render Sorted Blocks */}
              {sortedBlocks.map((b) => {
                const p000 = proj(b.x, b.y, 0);
                const p100 = proj(b.x + b.dx, b.y, 0);
                const p110 = proj(b.x + b.dx, b.y + b.dy, 0);
                const p010 = proj(b.x, b.y + b.dy, 0);

                const p001 = proj(b.x, b.y, b.dz);
                const p101 = proj(b.x + b.dx, b.y, b.dz);
                const p111 = proj(b.x + b.dx, b.y + b.dy, b.dz);
                const p011 = proj(b.x, b.y + b.dy, b.dz);

                const centerTop = proj(b.x + b.dx / 2, b.y + b.dy / 2, b.dz);

                return (
                  <g key={b.id}>
                    {/* 2D Footprint Outline before Extrusion */}
                    {hasPrim('footprints') && !showExtrusions && (
                      <polygon
                        points={ptsStr([p000, p100, p110, p010])}
                        fill={isDark ? 'rgba(99, 102, 241, 0.14)' : 'rgba(13, 13, 16, 0.08)'}
                        stroke={strokeInk}
                        strokeWidth="1.2"
                        strokeDasharray="4 3"
                      />
                    )}
                    {/* Hidden back vertical/base edges */}
                    {showExtrusions && showStepHidden && showConstructionLines && (
                      <>
                        <line
                          x1={p110.sx}
                          y1={p110.sy}
                          x2={p111.sx}
                          y2={p111.sy}
                          stroke={strokeMuted}
                          strokeWidth="0.9"
                          strokeDasharray="3 3"
                        />
                        <line
                          x1={p100.sx}
                          y1={p100.sy}
                          x2={p110.sx}
                          y2={p110.sy}
                          stroke={strokeMuted}
                          strokeWidth="0.9"
                          strokeDasharray="3 3"
                        />
                        <line
                          x1={p010.sx}
                          y1={p010.sy}
                          x2={p110.sx}
                          y2={p110.sy}
                          stroke={strokeMuted}
                          strokeWidth="0.9"
                          strokeDasharray="3 3"
                        />
                      </>
                    )}
                    {showExtrusions && (
                      <>
                        {/* Front-Left Face (y=0 side -> actually x=b.x face) */}
                        <polygon
                          points={ptsStr([p000, p010, p011, p001])}
                          fill={leftFill}
                          stroke={strokeInk}
                          strokeWidth="1.6"
                          strokeLinejoin="round"
                        />
                        {/* Front-Right Face (y=b.y face) */}
                        <polygon
                          points={ptsStr([p000, p100, p101, p001])}
                          fill={rightFill}
                          stroke={strokeInk}
                          strokeWidth="1.6"
                          strokeLinejoin="round"
                        />
                        {/* Top Face (z=b.dz) */}
                        <polygon
                          points={ptsStr([p001, p101, p111, p011])}
                          fill={topFill}
                          stroke={strokeInk}
                          strokeWidth="1.6"
                          strokeLinejoin="round"
                        />
                        <text
                          x={centerTop.sx}
                          y={centerTop.sy + 3}
                          textAnchor="middle"
                          fill={strokeInk}
                          fontSize="9.5"
                          fontWeight="600"
                        >
                          {b.dx}/{b.dy}/{b.dz}
                        </text>
                      </>
                    )}
                  </g>
                );
              })}

              {/* Inset 2D Reference Plan (Top-Left Corner) */}
              <g transform="translate(24, 24)">
                <rect
                  x="0"
                  y="0"
                  width="172"
                  height="112"
                  rx="14"
                  fill={isDark ? '#121216' : '#ffffff'}
                  stroke={strokeMuted}
                  strokeOpacity="0.3"
                />
                <text x="12" y="18" fill={strokeMuted} fontSize="9.5" fontWeight="600">
                  2D PLAN REFERENCE
                </text>
                <g transform="translate(16, 28)">
                  <rect
                    x="0"
                    y="0"
                    width="140"
                    height={(params.baseY / Math.max(1, params.baseX)) * 140}
                    fill="none"
                    stroke={strokeInk}
                    strokeWidth="1.2"
                  />
                  {params.blocks.map((b) => {
                    const s = 140 / Math.max(1, params.baseX);
                    const hTotal = params.baseY * s;
                    return (
                      <rect
                        key={b.id}
                        x={b.x * s}
                        y={hTotal - (b.y + b.dy) * s}
                        width={b.dx * s}
                        height={b.dy * s}
                        fill={isDark ? 'rgba(255,255,255,0.14)' : 'rgba(13,13,16,0.1)'}
                        stroke={strokeInk}
                        strokeWidth="1"
                      />
                    );
                  })}
                </g>
              </g>
            </svg>
          </div>
        )}

        {viewMode === '2d' && (
          <div className="px-4 pb-3 shrink-0">
            <ConstructionPlayer
              steps={steps}
              title="Planometric Construction Engine"
              isDark={isDark}
              defaultAtEnd
              onStepChange={handleStepChange}
            />
          </div>
        )}
      </section>
    </div>
  );
};

import React, { useId, useState, useMemo } from 'react';
import { Zap, Droplets, Wind, Trash2, Sliders, X } from 'lucide-react';
import { CadLayerId, MepNode, ProProjectState } from '../../types/pro';
import { ThemeMode } from '../../types';
import { AccentId } from '../../utils/accentTheme';
import { formatLength } from '../../utils/proUnits';

interface MepOverlayStudioProps {
  project: ProProjectState;
  onUpdateProject: (next: ProProjectState) => void;
  theme: ThemeMode;
  accentId: AccentId;
  activeLayers: CadLayerId[];
}

export const MepOverlayStudio: React.FC<MepOverlayStudioProps> = ({
  project,
  onUpdateProject,
  theme,
  activeLayers,
}) => {
  const isDark = theme === 'blueprint';
  const [filterDiscipline, setFilterDiscipline] = useState<
    'all' | 'electrical' | 'plumbing' | 'hvac'
  >('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('');
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const fid = useId();

  const showElec =
    activeLayers.includes('E-LITE') &&
    (filterDiscipline === 'all' || filterDiscipline === 'electrical');
  const showPlumb =
    activeLayers.includes('P-PIPE') &&
    (filterDiscipline === 'all' || filterDiscipline === 'plumbing');
  const showHvac =
    activeLayers.includes('M-HVAC') && (filterDiscipline === 'all' || filterDiscipline === 'hvac');

  // Compute bounding box from rooms
  const { minX, minY, maxX, maxY } = useMemo(() => {
    let minx = Infinity;
    let miny = Infinity;
    let maxx = -Infinity;
    let maxy = -Infinity;
    for (const r of project.rooms) {
      minx = Math.min(minx, r.x);
      miny = Math.min(miny, r.y);
      maxx = Math.max(maxx, r.x + r.width);
      maxy = Math.max(maxy, r.y + r.depth);
    }
    return {
      minX: minx === Infinity ? 0 : minx,
      minY: miny === Infinity ? 0 : miny,
      maxX: maxx === -Infinity ? 8000 : maxx,
      maxY: maxy === -Infinity ? 8000 : maxy,
    };
  }, [project.rooms]);

  // Fixture count summary
  const fixtureStats = useMemo(() => {
    let lights = 0;
    let acs = 0;
    let taps = 0;
    let drains = 0;
    let diffusers = 0;
    let dbs = 0;

    for (const n of project.mepNodes) {
      if (n.type === 'light') lights++;
      else if (n.type === 'ac') acs++;
      else if (n.type === 'tap') taps++;
      else if (n.type === 'drain') drains++;
      else if (n.type === 'diffuser') diffusers++;
      else if (n.type === 'db') dbs++;
    }

    return { lights, acs, taps, drains, diffusers, dbs, total: project.mepNodes.length };
  }, [project.mepNodes]);

  const handleAddNode = (discipline: 'electrical' | 'plumbing' | 'hvac', type: MepNode['type']) => {
    const firstRoom = project.rooms[0];
    const newNode: MepNode = {
      id: `mep-${Date.now()}`,
      roomId: firstRoom?.id || 'room-1',
      type,
      discipline,
      x: firstRoom ? Math.round(firstRoom.x + firstRoom.width / 2) : 2000,
      y: firstRoom ? Math.round(firstRoom.y + firstRoom.depth / 2) : 2000,
      tag: `${type.toUpperCase()}-${project.mepNodes.length + 1}`,
      specs: `Standard ${type.toUpperCase()} point`,
    };
    onUpdateProject({ ...project, mepNodes: [...project.mepNodes, newNode] });
    setSelectedNodeId(newNode.id);
  };

  const handleDeleteNode = (id: string) => {
    const next = project.mepNodes.filter((n) => n.id !== id);
    onUpdateProject({ ...project, mepNodes: next });
    if (selectedNodeId === id) setSelectedNodeId('');
  };

  const selectedNode = project.mepNodes.find((n) => n.id === selectedNodeId);

  // Dynamic routing coordinates scaled cleanly to active building footprint
  const spanX = Math.max(4000, maxX - minX);
  const spanY = Math.max(4000, maxY - minY);
  const icX = Math.round(minX + spanX * 0.55);
  const icY = maxY + 620;
  const legendY = maxY + 1320;
  const legendWidth = Math.max(5200, Math.round(spanX * 0.95));

  const elecColor = isDark ? '#eab308' : '#ca8a04';
  const plumbColor = isDark ? '#06b6d4' : '#0891b2';
  const hvacColor = isDark ? '#a855f7' : '#7e22ce';

  const plumbNodes = project.mepNodes.filter((n) => n.discipline === 'plumbing');
  const hvacNodes = project.mepNodes.filter((n) => n.discipline === 'hvac');
  const hvacTrunkX =
    hvacNodes.length > 0
      ? Math.round(hvacNodes.reduce((s, n) => s + n.x, 0) / hvacNodes.length)
      : Math.round(minX + spanX * 0.28);
  const hvacTopY = minY + Math.round(spanY * 0.14);
  const hvacBotY = maxY - Math.round(spanY * 0.14);

  const lastDrainNode = plumbNodes[plumbNodes.length - 1];

  return (
    <div className="w-full h-full min-h-0 flex flex-col lg:flex-row overflow-hidden relative">
      {/* Center Stage */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col h-full overflow-hidden relative">
        {/* Top Discipline Filter Bar (Zero Canvas Overlap) */}
        <div className="px-3 sm:px-4 pt-3 pb-2 z-20 shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-current/10 bg-current/[0.02]">
          <div className="p-1 rounded-full glass-pill flex items-center gap-1 text-[11px] font-semibold shadow-sm overflow-x-auto scrollbar-none max-w-full">
            <button
              onClick={() => setFilterDiscipline('all')}
              className={`px-3 py-1 rounded-full transition-all cursor-pointer shrink-0 ${
                filterDiscipline === 'all' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
              }`}
            >
              All Services
            </button>
            <button
              onClick={() => setFilterDiscipline('electrical')}
              className={`px-3 py-1 rounded-full transition-all cursor-pointer flex items-center gap-1 shrink-0 text-amber-600 dark:text-amber-400 ${
                filterDiscipline === 'electrical'
                  ? 'glass-pill-active font-bold'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Zap className="w-3 h-3" />
              <span>Electrical</span>
            </button>
            <button
              onClick={() => setFilterDiscipline('plumbing')}
              className={`px-3 py-1 rounded-full transition-all cursor-pointer flex items-center gap-1 shrink-0 text-cyan-700 dark:text-cyan-400 ${
                filterDiscipline === 'plumbing'
                  ? 'glass-pill-active font-bold'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Droplets className="w-3 h-3" />
              <span>Plumbing</span>
            </button>
            <button
              onClick={() => setFilterDiscipline('hvac')}
              className={`px-3 py-1 rounded-full transition-all cursor-pointer flex items-center gap-1 shrink-0 text-purple-700 dark:text-purple-400 ${
                filterDiscipline === 'hvac'
                  ? 'glass-pill-active font-bold'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Wind className="w-3 h-3" />
              <span>HVAC</span>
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

        {/* SVG Drawing Canvas */}
        <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-4 overflow-hidden">
          <svg
            viewBox={`${minX - 1100} ${minY - 1000} ${Math.max(5600, maxX - minX + 2200)} ${Math.max(4600, maxY - minY + 3050)}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full max-h-[85vh]"
          >
            {/* 1. Muted Architectural Floor Plan Underlay */}
            <g opacity="0.38">
              {project.rooms.map((room) => (
                <g key={`underlay-${room.id}`}>
                  <rect
                    x={room.x}
                    y={room.y}
                    width={room.width}
                    height={room.depth}
                    fill={isDark ? '#18181b' : '#f8fafc'}
                    stroke="currentColor"
                    strokeWidth="40"
                  />
                  <text
                    x={room.x + 180}
                    y={room.y + 300}
                    fontSize="125"
                    fontWeight="600"
                    textAnchor="start"
                    fill="currentColor"
                    opacity="0.6"
                  >
                    {room.name}
                  </text>
                </g>
              ))}
            </g>

            {/* 2. Dynamic Plumbing Soil Drainage Line to Exterior Inspection Chamber (P-PIPE) */}
            {showPlumb && (
              <g>
                {lastDrainNode && (
                  <path
                    d={`M ${lastDrainNode.x} ${lastDrainNode.y} L ${maxX + 450} ${lastDrainNode.y} L ${maxX + 450} ${icY} L ${icX} ${icY}`}
                    fill="none"
                    stroke={plumbColor}
                    strokeWidth="55"
                    strokeDasharray="140 50"
                    opacity="0.82"
                  />
                )}
                <text
                  x={maxX + 620}
                  y={
                    (lastDrainNode ? lastDrainNode.y : minY + spanY * 0.4) +
                    (icY - (lastDrainNode ? lastDrainNode.y : minY + spanY * 0.4)) / 2
                  }
                  fontSize="140"
                  fontWeight="bold"
                  fill={plumbColor}
                  transform={`rotate(90 ${maxX + 620} ${(lastDrainNode ? lastDrainNode.y : minY + spanY * 0.4) + (icY - (lastDrainNode ? lastDrainNode.y : minY + spanY * 0.4)) / 2})`}
                  textAnchor="middle"
                >
                  SLOPE 1:60 ➤
                </text>
                <rect
                  x={icX - 200}
                  y={icY - 200}
                  width="400"
                  height="400"
                  fill={plumbColor}
                  stroke="#ffffff"
                  strokeWidth="20"
                />
                <text x={icX + 270} y={icY + 50} fontSize="145" fontWeight="bold" fill={plumbColor}>
                  IC-1 ({formatLength(450, project.unitSystem)} ×{' '}
                  {formatLength(450, project.unitSystem)})
                </text>
              </g>
            )}

            {/* 3. Dynamic HVAC Supply Duct Trunk (M-HVAC) */}
            {showHvac && (
              <g opacity="0.78">
                <rect
                  x={hvacTrunkX - 180}
                  y={hvacTopY}
                  width="360"
                  height={Math.max(1200, hvacBotY - hvacTopY)}
                  fill="rgba(168, 85, 247, 0.15)"
                  stroke={hvacColor}
                  strokeWidth="36"
                  strokeDasharray="80 40"
                />
                <line
                  x1={hvacTrunkX}
                  y1={hvacTopY}
                  x2={hvacTrunkX}
                  y2={Math.max(hvacTopY + 1200, hvacBotY)}
                  stroke={hvacColor}
                  strokeWidth="22"
                />
                {hvacNodes.map((hn) => (
                  <line
                    key={`hvac-br-${hn.id}`}
                    x1={hvacTrunkX}
                    y1={hn.y}
                    x2={hn.x}
                    y2={hn.y}
                    stroke={hvacColor}
                    strokeWidth="22"
                    strokeDasharray="60 35"
                  />
                ))}
                <text
                  x={hvacTrunkX + 120}
                  y={(hvacTopY + Math.max(hvacTopY + 1200, hvacBotY)) / 2}
                  fontSize="140"
                  fontWeight="bold"
                  fill={hvacColor}
                  textAnchor="middle"
                  transform={`rotate(90 ${hvacTrunkX + 120} ${(hvacTopY + Math.max(hvacTopY + 1200, hvacBotY)) / 2})`}
                >
                  SUPPLY DUCT
                </text>
              </g>
            )}

            {/* 4. MEP Schematic Conduit & Piping Interconnects */}
            <g pointerEvents="none">
              {project.mepNodes
                .filter((n) => n.discipline === 'electrical' && n.type !== 'db')
                .map((n) => {
                  const db = project.mepNodes.find((d) => d.type === 'db');
                  if (!showElec) return null;
                  const sx = db ? db.x : minX + 350;
                  const sy = db ? db.y : minY + 350;
                  const mx = (sx + n.x) / 2;
                  const my = Math.min(sy, n.y) - 380;
                  return (
                    <path
                      key={`elec-arc-${n.id}`}
                      d={`M ${sx} ${sy} Q ${mx} ${my} ${n.x} ${n.y}`}
                      fill="none"
                      stroke={elecColor}
                      strokeWidth="26"
                      strokeDasharray="110 70"
                      opacity="0.72"
                    />
                  );
                })}

              {showPlumb &&
                plumbNodes.length >= 2 &&
                plumbNodes.slice(0, -1).map((n, idx) => {
                  const nxt = plumbNodes[idx + 1];
                  return (
                    <g key={`pipe-run-${n.id}`}>
                      <line
                        x1={n.x}
                        y1={n.y}
                        x2={nxt.x}
                        y2={nxt.y}
                        stroke={plumbColor}
                        strokeWidth="32"
                        strokeDasharray="160 60"
                        opacity="0.7"
                      />
                      <text
                        x={(n.x + nxt.x) / 2}
                        y={(n.y + nxt.y) / 2 - 90}
                        fontSize="110"
                        fontWeight="bold"
                        fill={plumbColor}
                        textAnchor="middle"
                      >
                        SLOPE 1:60 →
                      </text>
                    </g>
                  );
                })}
            </g>

            {/* 5. MEP Nodes / Fixture Glyphs */}
            {project.mepNodes.map((node) => {
              const isSelected = node.id === selectedNodeId;
              let isVisible = false;
              if (node.discipline === 'electrical' && showElec) isVisible = true;
              if (node.discipline === 'plumbing' && showPlumb) isVisible = true;
              if (node.discipline === 'hvac' && showHvac) isVisible = true;
              if (!isVisible) return null;

              const color =
                node.discipline === 'electrical'
                  ? elecColor
                  : node.discipline === 'plumbing'
                    ? plumbColor
                    : hvacColor;

              return (
                <g
                  key={node.id}
                  onClick={() => setSelectedNodeId(node.id)}
                  className="cursor-pointer"
                >
                  {isSelected && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r="180"
                      fill={color}
                      fillOpacity="0.25"
                      stroke={color}
                      strokeWidth="15"
                    />
                  )}

                  {node.type === 'light' && (
                    <g>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="90"
                        fill={color}
                        stroke="#ffffff"
                        strokeWidth="20"
                      />
                      <line
                        x1={node.x - 70}
                        y1={node.y - 70}
                        x2={node.x + 70}
                        y2={node.y + 70}
                        stroke="#ffffff"
                        strokeWidth="15"
                      />
                      <line
                        x1={node.x - 70}
                        y1={node.y + 70}
                        x2={node.x + 70}
                        y2={node.y - 70}
                        stroke="#ffffff"
                        strokeWidth="15"
                      />
                    </g>
                  )}

                  {node.type === 'db' && (
                    <g>
                      <rect
                        x={node.x - 80}
                        y={node.y - 80}
                        width="160"
                        height="160"
                        fill="#0f172a"
                        stroke={elecColor}
                        strokeWidth="25"
                      />
                      <line
                        x1={node.x - 80}
                        y1={node.y + 80}
                        x2={node.x + 80}
                        y2={node.y - 80}
                        stroke={elecColor}
                        strokeWidth="20"
                      />
                    </g>
                  )}

                  {node.type === 'ac' && (
                    <g>
                      <rect
                        x={node.x - 120}
                        y={node.y - 60}
                        width="240"
                        height="120"
                        rx="20"
                        fill={elecColor}
                        stroke="#ffffff"
                        strokeWidth="15"
                      />
                      <text
                        x={node.x}
                        y={node.y + 25}
                        fontSize="70"
                        fontWeight="bold"
                        textAnchor="middle"
                        fill="#0f172a"
                      >
                        AC
                      </text>
                    </g>
                  )}

                  {node.type === 'tap' && (
                    <g>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="80"
                        fill={plumbColor}
                        stroke="#ffffff"
                        strokeWidth="15"
                      />
                      <polygon
                        points={`${node.x},${node.y - 120} ${node.x - 40},${node.y - 60} ${node.x + 40},${node.y - 60}`}
                        fill={plumbColor}
                      />
                    </g>
                  )}

                  {node.type === 'drain' && (
                    <g>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="90"
                        fill="none"
                        stroke={plumbColor}
                        strokeWidth="25"
                      />
                      <circle cx={node.x} cy={node.y} r="40" fill={plumbColor} />
                    </g>
                  )}

                  {node.type === 'diffuser' && (
                    <g>
                      <rect
                        x={node.x - 90}
                        y={node.y - 90}
                        width="180"
                        height="180"
                        fill="none"
                        stroke={hvacColor}
                        strokeWidth="25"
                      />
                      <line
                        x1={node.x - 90}
                        y1={node.y - 90}
                        x2={node.x + 90}
                        y2={node.y + 90}
                        stroke={hvacColor}
                        strokeWidth="15"
                      />
                      <line
                        x1={node.x - 90}
                        y1={node.y + 90}
                        x2={node.x + 90}
                        y2={node.y - 90}
                        stroke={hvacColor}
                        strokeWidth="15"
                      />
                    </g>
                  )}

                  <text
                    x={node.x + 110}
                    y={node.y + 40}
                    fontSize="130"
                    fontWeight="bold"
                    fill={color}
                  >
                    {node.tag}
                  </text>
                </g>
              );
            })}

            {/* On-Canvas MEP Legend Box Positioned Clearly Below IC-1 */}
            <g transform={`translate(${minX}, ${legendY})`}>
              <rect
                x="0"
                y="0"
                width={legendWidth}
                height="480"
                rx="90"
                fill={isDark ? '#141418' : '#ffffff'}
                fillOpacity="0.92"
                stroke={isDark ? '#3f3f46' : '#cbd5e1'}
                strokeWidth="25"
              />
              <circle cx="280" cy="240" r="80" fill={elecColor} />
              <text x="420" y="280" fontSize="140" fontWeight="bold" fill="currentColor">
                ELECTRICAL (E-LITE)
              </text>
              <circle cx={Math.round(legendWidth * 0.4)} cy="240" r="80" fill={plumbColor} />
              <text
                x={Math.round(legendWidth * 0.4) + 140}
                y="280"
                fontSize="140"
                fontWeight="bold"
                fill="currentColor"
              >
                PLUMBING (P-PIPE)
              </text>
              <rect
                x={Math.round(legendWidth * 0.74)}
                y="165"
                width="150"
                height="150"
                fill="none"
                stroke={hvacColor}
                strokeWidth="30"
              />
              <text
                x={Math.round(legendWidth * 0.74) + 210}
                y="280"
                fontSize="140"
                fontWeight="bold"
                fill="currentColor"
              >
                HVAC (M-HVAC)
              </text>
            </g>
          </svg>
        </div>
      </div>

      {/* Mobile Inspector Backdrop (< lg) */}
      {isInspectorOpen && (
        <button
          type="button"
          aria-label="Close MEP services inspector"
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs border-0 p-0 cursor-default lg:hidden"
          onClick={() => setIsInspectorOpen(false)}
        />
      )}

      {/* Right Sidebar: Fixture Palette & Inspector */}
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
            <span className="font-semibold text-sm">MEP Services</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-[var(--ink-muted)] font-cad-mono">
              Schematic Layout
            </span>
            <button
              type="button"
              aria-label="Close MEP services inspector"
              onClick={() => setIsInspectorOpen(false)}
              className="lg:hidden p-1 rounded-lg hover:bg-current/10 cursor-pointer vd-focus-ring"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Fixture Add Quick Buttons */}
        <div className="space-y-2">
          <span className="text-[11px] font-medium opacity-60">Add Service Point</span>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              onClick={() => handleAddNode('electrical', 'light')}
              className="p-2 rounded-xl border border-amber-500/35 hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>+ Light Point</span>
            </button>
            <button
              onClick={() => handleAddNode('electrical', 'ac')}
              className="p-2 rounded-xl border border-amber-500/35 hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>+ AC Power</span>
            </button>
            <button
              onClick={() => handleAddNode('plumbing', 'tap')}
              className="p-2 rounded-xl border border-cyan-500/35 hover:bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Droplets className="w-3.5 h-3.5" />
              <span>+ Water Tap</span>
            </button>
            <button
              onClick={() => handleAddNode('plumbing', 'drain')}
              className="p-2 rounded-xl border border-cyan-500/35 hover:bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Droplets className="w-3.5 h-3.5" />
              <span>+ Drain Trap</span>
            </button>
            <button
              onClick={() => handleAddNode('hvac', 'diffuser')}
              className="col-span-2 p-2 rounded-xl border border-purple-500/35 hover:bg-purple-500/10 text-purple-700 dark:text-purple-400 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Wind className="w-3.5 h-3.5" />
              <span>+ HVAC Supply Diffuser</span>
            </button>
          </div>
        </div>

        {/* Selected Node Inspector */}
        {selectedNode && (
          <div className="p-3 rounded-2xl glass-card space-y-2.5 text-xs border border-current/10">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs font-cad-mono">{selectedNode.tag}</span>
              <button
                type="button"
                aria-label={`Delete service point ${selectedNode.tag}`}
                onClick={() => handleDeleteNode(selectedNode.id)}
                className="text-rose-500 hover:opacity-100 cursor-pointer p-0.5 vd-focus-ring"
                title="Delete Service Point"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              <label htmlFor={`${fid}-spec`} className="text-[10px] opacity-60">
                Specification
              </label>
              <input
                id={`${fid}-spec`}
                type="text"
                value={selectedNode.specs || ''}
                onChange={(e) => {
                  const next = project.mepNodes.map((n) =>
                    n.id === selectedNode.id ? { ...n, specs: e.target.value } : n
                  );
                  onUpdateProject({ ...project, mepNodes: next });
                }}
                className="w-full px-2.5 py-1 rounded-lg glass-input font-medium"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor={`${fid}-nx`} className="text-[10px] opacity-60">
                  X (mm)
                </label>
                <input
                  id={`${fid}-nx`}
                  type="number"
                  step="100"
                  value={selectedNode.x}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    onUpdateProject({
                      ...project,
                      mepNodes: project.mepNodes.map((n) =>
                        n.id === selectedNode.id ? { ...n, x: val } : n
                      ),
                    });
                  }}
                  className="w-full px-2 py-1 rounded-lg glass-input tabular-nums font-cad-mono"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={`${fid}-ny`} className="text-[10px] opacity-60">
                  Y (mm)
                </label>
                <input
                  id={`${fid}-ny`}
                  type="number"
                  step="100"
                  value={selectedNode.y}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    onUpdateProject({
                      ...project,
                      mepNodes: project.mepNodes.map((n) =>
                        n.id === selectedNode.id ? { ...n, y: val } : n
                      ),
                    });
                  }}
                  className="w-full px-2 py-1 rounded-lg glass-input tabular-nums font-cad-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* Fixture Schedule Summary Card */}
        <div className="pt-2 border-t border-current/10 space-y-2 text-xs">
          <span className="font-semibold text-xs text-[var(--accent-hex)]">
            Connected Fixture Schedule
          </span>
          <div className="p-3 rounded-2xl glass-card space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="opacity-75">Ceiling Lights / Lamps:</span>
              <span className="font-bold font-cad-mono tabular-nums">
                {fixtureStats.lights} nos.
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="opacity-75">Dedicated AC Points:</span>
              <span className="font-bold font-cad-mono tabular-nums">{fixtureStats.acs} nos.</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="opacity-75">Main Distribution Board:</span>
              <span className="font-bold font-cad-mono tabular-nums">{fixtureStats.dbs} nos.</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="opacity-75">Plumbing Taps / Sinks:</span>
              <span className="font-bold font-cad-mono tabular-nums">{fixtureStats.taps} nos.</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="opacity-75">Drainage Traps / ICs:</span>
              <span className="font-bold font-cad-mono tabular-nums">
                {fixtureStats.drains} nos.
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="opacity-75">HVAC Air Diffusers:</span>
              <span className="font-bold font-cad-mono tabular-nums">
                {fixtureStats.diffusers} nos.
              </span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-current/10 font-bold">
              <span>Total Service Points:</span>
              <span className="text-[var(--accent-hex)] font-cad-mono tabular-nums">
                {fixtureStats.total} nos.
              </span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};

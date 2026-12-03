import React, { useState, useRef, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Plus,
  Trash2,
  Box,
  DoorOpen,
  Sliders,
  LayoutTemplate,
  X,
} from 'lucide-react';
import { CadLayerId, ProProjectState, ProRoom } from '../../types/pro';
import { ThemeMode } from '../../types';
import { AccentId, getResolvedAccent } from '../../utils/accentTheme';
import { PRO_STARTER_PRESETS, ProPresetId, applyStarterPreset } from '../../utils/proPresets';
import { formatLength, formatArea } from '../../utils/proUnits';
import { computeBuildingMetrics } from '../../utils/proMetrics';

interface FloorPlanStudioProps {
  project: ProProjectState;
  onUpdateProject: (next: ProProjectState) => void;
  theme: ThemeMode;
  accentId: AccentId;
  activeLayers: CadLayerId[];
}


const renderRoomFurniture = (name: string, x: number, y: number, w: number, d: number, isDark: boolean) => {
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
        <path d={`M ${x + 280} ${y + 280} H ${x + w - 280} V ${y + 880} H ${x + 880} V ${y + d - 280} H ${x + 280} Z`} />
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
}) => {
  const isDark = theme === 'blueprint';
  const accentHex = getResolvedAccent(accentId, isDark).hex;
  const [selectedRoomId, setSelectedRoomId] = useState<string>(project.rooms[0]?.id || '');
  const [viewMode, setViewMode] = useState<'2d' | 'split' | '3d'>('split');
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);

  // 3D Three.js canvas ref
  const canvas3dRef = useRef<HTMLCanvasElement | null>(null);
  const container3dRef = useRef<HTMLDivElement | null>(null);

  const selectedRoom = useMemo(
    () => project.rooms.find((r) => r.id === selectedRoomId) || project.rooms[0],
    [project.rooms, selectedRoomId]
  );

  // Unified Carpet & Built-Up Areas + bounding coordinates (matches ProDashboard & BOQ)
  const {
    numFloors,
    carpetAreaSqM,
    builtUpAreaSqM,
    minX,
    minY,
    maxX,
    maxY,
  } = useMemo(() => {
    const m = computeBuildingMetrics(project);
    return {
      numFloors: m.numFloors,
      carpetAreaSqM: m.totalCarpetAreaSqM,
      builtUpAreaSqM: m.totalBuiltUpAreaSqM,
      minX: m.minX,
      minY: m.minY,
      maxX: m.maxX,
      maxY: m.maxY,
    };
  }, [project]);

  // Update a single room
  const handleUpdateRoom = (updated: ProRoom) => {
    const nextRooms = project.rooms.map((r) => (r.id === updated.id ? updated : r));
    onUpdateProject({ ...project, rooms: nextRooms });
  };

  // Add Room
  const handleAddRoom = () => {
    const newId = `room-${Date.now()}`;
    const newRoom: ProRoom = {
      id: newId,
      name: `New Room ${project.rooms.length + 1}`,
      x: maxX > 0 ? maxX : 0,
      y: 0,
      width: 3600,
      depth: 3000,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: `d-${Date.now()}`, wall: 'S', offset: 1000, widthMm: 900, tag: 'D2' }],
      windows: [{ id: `w-${Date.now()}`, wall: 'N', offset: 1000, widthMm: 1200, sillMm: 900, heightMm: 1200, tag: 'W2' }],
      floorType: 'vitrified',
    };
    onUpdateProject({ ...project, rooms: [...project.rooms, newRoom] });
    setSelectedRoomId(newId);
  };

  // Delete Room
  const handleDeleteRoom = (id: string) => {
    if (project.rooms.length <= 1) return;
    const next = project.rooms.filter((r) => r.id !== id);
    onUpdateProject({ ...project, rooms: next });
    if (selectedRoomId === id) setSelectedRoomId(next[0].id);
  };

  // 3D Extrusion Effect with Three.js
  useEffect(() => {
    if (viewMode === '2d') return;
    const canvas = canvas3dRef.current;
    const container = container3dRef.current;
    if (!canvas || !container) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? 0x09090b : 0xf8fafc);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    const spanMax = Math.max(4000, maxX - minX, maxY - minY);
    const camera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 50, 80000);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    camera.position.set(centerX + spanMax * 0.95, spanMax * 1.1, centerY + spanMax * 1.25);
    camera.lookAt(centerX, 0, centerY);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.target.set(centerX, 0, centerY);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, isDark ? 0.9 : 1.2);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xfffaed, isDark ? 1.6 : 1.4);
    dirLight.position.set(centerX + 6000, 12000, centerY + 8000);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    scene.add(dirLight);

    // Ground Grid
    const groundGrid = new THREE.GridHelper(30000, 30, isDark ? 0x27272a : 0xc7d2fe, isDark ? 0x18181b : 0xe2e8f0);
    groundGrid.position.set(centerX, -10, centerY);
    scene.add(groundGrid);

    // Build 3D Walls & Floor Slabs from rooms
    const wallMaterial = new THREE.MeshStandardMaterial({
      color: isDark ? 0x27272a : 0xf1f5f9,
      roughness: 0.35,
      metalness: 0.1,
    });
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0xe2e8f0,
      roughness: 0.6,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    const wallHeight = project.buildingLevels.floorHeightMm || 3000;
    const meshesToDispose: THREE.Mesh[] = [];
    const geomsToDispose: THREE.BufferGeometry[] = [];

    project.rooms.forEach((r) => {
      // Floor Slab Mesh
      const floorGeom = new THREE.BoxGeometry(r.width, 100, r.depth);
      geomsToDispose.push(floorGeom);
      const floorMesh = new THREE.Mesh(floorGeom, floorMaterial);
      floorMesh.position.set(r.x + r.width / 2, 50, r.y + r.depth / 2);
      floorMesh.receiveShadow = true;
      scene.add(floorMesh);
      meshesToDispose.push(floorMesh);

      // 4 Perimeter Extruded Walls (Synced with A-WALL CAD layer)
      if (!activeLayers.includes('A-WALL')) return;
      const t = r.wallExtMm;
      // North Wall
      const nGeom = new THREE.BoxGeometry(r.width, wallHeight, t);
      geomsToDispose.push(nGeom);
      const nMesh = new THREE.Mesh(nGeom, wallMaterial);
      nMesh.position.set(r.x + r.width / 2, 100 + wallHeight / 2, r.y + r.depth - t / 2);
      nMesh.castShadow = true;
      nMesh.receiveShadow = true;
      scene.add(nMesh);
      meshesToDispose.push(nMesh);

      // South Wall
      const sGeom = new THREE.BoxGeometry(r.width, wallHeight, t);
      geomsToDispose.push(sGeom);
      const sMesh = new THREE.Mesh(sGeom, wallMaterial);
      sMesh.position.set(r.x + r.width / 2, 100 + wallHeight / 2, r.y + t / 2);
      sMesh.castShadow = true;
      sMesh.receiveShadow = true;
      scene.add(sMesh);
      meshesToDispose.push(sMesh);

      // West Wall
      const wGeom = new THREE.BoxGeometry(t, wallHeight, Math.max(0, r.depth - 2 * t));
      geomsToDispose.push(wGeom);
      const wMesh = new THREE.Mesh(wGeom, wallMaterial);
      wMesh.position.set(r.x + t / 2, 100 + wallHeight / 2, r.y + r.depth / 2);
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      scene.add(wMesh);
      meshesToDispose.push(wMesh);

      // East Wall
      const eGeom = new THREE.BoxGeometry(t, wallHeight, Math.max(0, r.depth - 2 * t));
      geomsToDispose.push(eGeom);
      const eMesh = new THREE.Mesh(eGeom, wallMaterial);
      eMesh.position.set(r.x + r.width - t / 2, 100 + wallHeight / 2, r.y + r.depth / 2);
      eMesh.castShadow = true;
      eMesh.receiveShadow = true;
      scene.add(eMesh);
      meshesToDispose.push(eMesh);
    });

    let animId: number;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const observer = new ResizeObserver(handleResize);
    observer.observe(container);

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      observer.disconnect();
      cancelAnimationFrame(animId);
      controls.dispose();
      renderer.dispose();
      wallMaterial.dispose();
      floorMaterial.dispose();
      geomsToDispose.forEach((g) => g.dispose());
    };
  }, [viewMode, project.rooms, project.buildingLevels.floorHeightMm, isDark, minX, maxX, minY, maxY, activeLayers]);

  // 2D Viewport Bounding centered & zoom-driven in SVG viewBox (zero CSS clipping)
  const rawW = Math.max(4000, maxX - minX);
  const rawH = Math.max(4000, maxY - minY);
  const pad = Math.max(900, Math.round(Math.max(rawW, rawH) * 0.16));
  const baseW = rawW + pad * 2;
  const baseH = rawH + pad * 2;
  const vbW = baseW / zoomLevel;
  const vbH = baseH / zoomLevel;
  const vbCx = (minX + maxX) / 2;
  const vbCy = (minY + maxY) / 2;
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

  return (
    <div className="w-full h-full min-h-0 flex flex-col lg:flex-row overflow-hidden relative">
      {/* Center Drafting & 3D Stage */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col h-full overflow-hidden relative">
        {/* Dedicated Top Controls & Starter Presets Strip (Zero Canvas Overlap) */}
        <div className="px-3 sm:px-4 pt-3 pb-2 z-20 shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-current/10 bg-current/[0.02]">
          <div className="flex flex-wrap items-center gap-2">
            {/* 2D / Split / 3D Mode Selector */}
            <div className="p-1 rounded-full glass-pill flex items-center gap-1 text-[11px] font-semibold shadow-sm">
              <button
                onClick={() => setViewMode('2d')}
                className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer ${
                  viewMode === '2d' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
                }`}
              >
                2D Plan
              </button>
              <button
                onClick={() => setViewMode('split')}
                className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer ${
                  viewMode === 'split' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
                }`}
              >
                Split 2D/3D
              </button>
              <button
                onClick={() => setViewMode('3d')}
                className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer ${
                  viewMode === '3d' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
                }`}
              >
                3D Model
              </button>
            </div>

            {/* Area Metric Badge */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full glass-pill text-[11px] font-medium font-cad-mono tabular-nums">
              <span className="opacity-65">Carpet:</span>
              <span style={{ color: accentHex }} className="font-bold">{formatArea(carpetAreaSqM, project.unitSystem)}</span>
              <span className="opacity-30">•</span>
              <span className="opacity-65">Built-Up:</span>
              <span className="font-bold">{formatArea(builtUpAreaSqM, project.unitSystem)}</span>
              {numFloors > 1 && <span className="opacity-55">({numFloors}F)</span>}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* 1-Tap Starter Presets */}
            <div className="flex items-center gap-1 p-1 rounded-full glass-pill text-[11px] overflow-x-auto scrollbar-none max-w-full">
              <span className="hidden sm:flex items-center gap-1 pl-2 pr-1 text-[10px] font-cad-mono uppercase opacity-60">
                <LayoutTemplate className="w-3 h-3" />
                Templates
              </span>
              {PRO_STARTER_PRESETS.map((preset) => {
                const handleSelectPreset = (id: ProPresetId) => {
                  const nextProj = applyStarterPreset(project, id);
                  onUpdateProject(nextProj);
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

            {/* Mobile Inspector Toggle (< lg) */}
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

        {/* Drawing Workspace */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* 2D Floor Plan SVG Canvas */}
          {(viewMode === '2d' || viewMode === 'split') && (
            <div
              className={`relative min-h-0 overflow-hidden flex items-center justify-center select-none ${
                viewMode === 'split' ? 'w-full lg:w-1/2 h-1/2 lg:h-full border-b lg:border-b-0 lg:border-r border-current/10' : 'w-full h-full'
              }`}
            >
              {/* Zoom Controls (2D Canvas Only) */}
              <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1 p-1 rounded-full glass-pill text-xs shadow-lg">
                <button
                  onClick={() => setZoomLevel((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                  className="w-7 h-7 rounded-full flex items-center justify-center opacity-75 hover:opacity-100 cursor-pointer"
                  title="Zoom Out"
                >
                  -
                </button>
                <span className="w-12 text-center tabular-nums font-cad-mono text-[11px]">{Math.round(zoomLevel * 100)}%</span>
                <button
                  onClick={() => setZoomLevel((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
                  className="w-7 h-7 rounded-full flex items-center justify-center opacity-75 hover:opacity-100 cursor-pointer"
                  title="Zoom In"
                >
                  +
                </button>
              </div>

              <svg
                id="gfc-floor-plan-svg"
                viewBox={viewBoxStr}
                className="w-full h-full"
              >
                <defs>
                  {/* Architectural Hatch Pattern for Walls */}
                  <pattern id="brickHatch" width="400" height="400" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2="400" stroke={winStroke} strokeWidth="40" strokeOpacity="0.25" />
                  </pattern>
                </defs>

                {/* Dynamic 1m Grid guidelines */}
                <g opacity="0.14" stroke="currentColor" strokeWidth="20" strokeDasharray="100 100">
                  {xGridTicks.map((gx) => (
                    <line key={`gx-${gx}`} x1={gx} y1={gridMinY} x2={gx} y2={gridMaxY} />
                  ))}
                  {yGridTicks.map((gy) => (
                    <line key={`gy-${gy}`} x1={gridMinX} y1={gy} x2={gridMaxX} y2={gy} />
                  ))}
                </g>

                {/* Rooms Rendering */}
                {project.rooms.map((room) => {
                  const isSelected = room.id === selectedRoomId;
                  const extT = room.wallExtMm;
                  const intW = Math.max(100, room.width - 2 * extT);
                  const intD = Math.max(100, room.depth - 2 * extT);
                  const titleFont = Math.min(210, Math.max(110, Math.round(Math.min(intW, intD) * 0.085)));
                  const subFont = Math.min(150, Math.max(85, Math.round(titleFont * 0.72)));
                  const areaFont = Math.min(130, Math.max(80, Math.round(titleFont * 0.64)));

                  return (
                    <g key={room.id} onClick={() => setSelectedRoomId(room.id)} className="cursor-pointer">
                      {/* Room Floor Fill & Click Area */}
                      <rect
                        x={room.x}
                        y={room.y}
                        width={room.width}
                        height={room.depth}
                        fill={isSelected ? 'var(--accent-soft)' : isDark ? '#18181b' : '#f8fafc'}
                        stroke={isSelected ? 'var(--accent-hex)' : isDark ? '#3f3f46' : '#cbd5e1'}
                        strokeWidth="30"
                        className="transition-colors"
                      />

                      {/* Architectural Furniture & Fixture Vector Blocks */}
                      {renderRoomFurniture(room.name, room.x, room.y, room.width, room.depth, isDark)}

                      {/* Exterior Wall Thickness Band */}
                      {showWalls && (
                        <path
                          d={`M ${room.x} ${room.y} L ${room.x + room.width} ${room.y} L ${room.x + room.width} ${room.y + room.depth} L ${room.x} ${room.y + room.depth} Z M ${room.x + extT} ${room.y + extT} L ${room.x + extT} ${room.y + extT + intD} L ${room.x + extT + intW} ${room.y + extT + intD} L ${room.x + extT + intW} ${room.y + extT} Z`}
                          fill="url(#brickHatch)"
                          stroke={isDark ? '#e4e4e7' : '#0f172a'}
                          strokeWidth="45"
                          fillRule="evenodd"
                        />
                      )}

                      {/* Doors */}
                      {showDoors &&
                        room.doors.map((door) => {
                          let dx = room.x;
                          let dy = room.y;
                          let arcPath = '';
                          if (door.wall === 'S') {
                            dx = room.x + door.offset;
                            dy = room.y;
                            arcPath = `M ${dx} ${dy} L ${dx} ${dy + door.widthMm} A ${door.widthMm} ${door.widthMm} 0 0 0 ${dx + door.widthMm} ${dy}`;
                          } else if (door.wall === 'N') {
                            dx = room.x + door.offset;
                            dy = room.y + room.depth;
                            arcPath = `M ${dx} ${dy} L ${dx} ${dy - door.widthMm} A ${door.widthMm} ${door.widthMm} 0 0 1 ${dx + door.widthMm} ${dy}`;
                          } else if (door.wall === 'W') {
                            dx = room.x;
                            dy = room.y + door.offset;
                            arcPath = `M ${dx} ${dy} L ${dx + door.widthMm} ${dy} A ${door.widthMm} ${door.widthMm} 0 0 0 ${dx} ${dy + door.widthMm}`;
                          } else {
                            dx = room.x + room.width;
                            dy = room.y + door.offset;
                            arcPath = `M ${dx} ${dy} L ${dx - door.widthMm} ${dy} A ${door.widthMm} ${door.widthMm} 0 0 1 ${dx} ${dy + door.widthMm}`;
                          }

                          return (
                            <g key={door.id}>
                              {/* Clear wall opening */}
                              <line
                                x1={dx}
                                y1={dy}
                                x2={door.wall === 'E' || door.wall === 'W' ? dx : dx + door.widthMm}
                                y2={door.wall === 'E' || door.wall === 'W' ? dy + door.widthMm : dy}
                                stroke={isDark ? '#09090b' : '#ffffff'}
                                strokeWidth="70"
                              />
                              {/* 90-degree swing arc */}
                              <path d={arcPath} fill="none" stroke={doorStroke} strokeWidth="25" strokeDasharray="30 20" />
                              <text x={dx + 50} y={dy + 50} fontSize="135" fill={doorStroke} fontWeight="bold">
                                {door.tag}
                              </text>
                            </g>
                          );
                        })}

                      {/* Windows */}
                      {showDoors &&
                        room.windows.map((win) => {
                          const wx = win.wall === 'E' ? room.x + room.width : win.wall === 'W' ? room.x : room.x + win.offset;
                          const wy = win.wall === 'N' ? room.y + room.depth : win.wall === 'S' ? room.y : room.y + win.offset;
                          const isHoriz = win.wall === 'N' || win.wall === 'S';

                          return (
                            <g key={win.id}>
                              {/* Window sill frame */}
                              <rect
                                x={isHoriz ? wx : wx - extT / 2}
                                y={isHoriz ? wy - extT / 2 : wy}
                                width={isHoriz ? win.widthMm : extT}
                                height={isHoriz ? extT : win.widthMm}
                                fill={isDark ? '#1e293b' : '#e2e8f0'}
                                stroke={winStroke}
                                strokeWidth="25"
                              />
                              <line
                                x1={wx}
                                y1={wy}
                                x2={isHoriz ? wx + win.widthMm : wx}
                                y2={isHoriz ? wy : wy + win.widthMm}
                                stroke={winStroke}
                                strokeWidth="35"
                              />
                              <text x={wx + 30} y={wy - 45} fontSize="130" fill={winStroke} fontWeight="bold">
                                {win.tag}
                              </text>
                            </g>
                          );
                        })}

                      {/* Room Label & Dimensions (Scaled to room size) */}
                      <g transform={`translate(${room.x + room.width / 2}, ${room.y + room.depth / 2})`} textAnchor="middle">
                        <text y={-Math.round(subFont * 0.6)} fontSize={titleFont} fontWeight="700" fill="currentColor">
                          {room.name}
                        </text>
                        <text y={Math.round(subFont * 0.9)} fontSize={subFont} fontWeight="600" opacity="0.65" fill="currentColor">
                          {formatLength(intW, project.unitSystem)} × {formatLength(intD, project.unitSystem)}
                        </text>
                        <text y={Math.round(subFont * 2.1)} fontSize={areaFont} fontWeight="600" fill={accentHex}>
                          {formatArea((intW * intD) / 1000000, project.unitSystem)}
                        </text>
                      </g>

                      {/* Outer Dimension Callouts */}
                      {showDims && isSelected && (
                        <g opacity="0.9">
                          {/* Width dimension */}
                          <line x1={room.x} y1={room.y - 160} x2={room.x + room.width} y2={room.y - 160} stroke={dimStroke} strokeWidth="25" />
                          <text x={room.x + room.width / 2} y={room.y - 235} fontSize="140" fontWeight="600" textAnchor="middle" fill={dimStroke}>
                            {formatLength(room.width, project.unitSystem)}
                          </text>
                          {/* Depth dimension */}
                          <line x1={room.x - 160} y1={room.y} x2={room.x - 160} y2={room.y + room.depth} stroke={dimStroke} strokeWidth="25" />
                          <text x={room.x - 230} y={room.y + room.depth / 2} fontSize="140" fontWeight="600" textAnchor="end" fill={dimStroke}>
                            {formatLength(room.depth, project.unitSystem)}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* 3D Extrusion Canvas */}
          {(viewMode === '3d' || viewMode === 'split') && (
            <div
              ref={container3dRef}
              className={`relative min-h-0 overflow-hidden ${
                viewMode === 'split' ? 'w-full lg:w-1/2 h-1/2 lg:h-full' : 'w-full h-full'
              }`}
            >
              <canvas ref={canvas3dRef} className="w-full h-full block cursor-grab active:cursor-grabbing" />
              <div className="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-full glass-pill text-[11px] flex items-center gap-2">
                <Box className="w-3.5 h-3.5 opacity-75" />
                <span>Extruded 3D Orbit View</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Inspector Backdrop (< lg) */}
      {isInspectorOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setIsInspectorOpen(false)}
        />
      )}

      {/* Right Parametric Inspector Sidebar */}
      <aside
        className={`${
          isInspectorOpen
            ? 'fixed inset-y-0 right-0 z-40 flex w-80 max-w-[90vw] shadow-2xl'
            : 'hidden lg:flex lg:w-80'
        } border-l border-current/10 glass-panel p-4 flex-col gap-4 overflow-y-auto shrink-0 custom-scrollbar`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[var(--accent-hex)]" />
            <span className="font-semibold text-sm">Room Inspector</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleAddRoom}
              className="px-2.5 py-1 rounded-full glass-pill-active text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add Room</span>
            </button>
            <button
              type="button"
              onClick={() => setIsInspectorOpen(false)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-current/10 cursor-pointer"
              title="Close Inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Room Picker Selector */}
        <div className="space-y-1">
          <label className="text-[11px] font-medium opacity-60">Select Active Room</label>
          <select
            value={selectedRoom?.id || selectedRoomId}
            onChange={(e) => setSelectedRoomId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl glass-input text-xs font-semibold cursor-pointer"
          >
            {project.rooms.map((r) => (
              <option key={r.id} value={r.id} className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'}>
                {r.name} ({formatLength(r.width, project.unitSystem)} × {formatLength(r.depth, project.unitSystem)})
              </option>
            ))}
          </select>
        </div>

        {selectedRoom && (
          <div className="space-y-4 text-xs">
            {/* Room Name */}
            <div className="space-y-1">
              <label className="text-[11px] opacity-60">Room Label</label>
              <input
                type="text"
                value={selectedRoom.name}
                onChange={(e) => handleUpdateRoom({ ...selectedRoom, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl glass-input font-medium"
              />
            </div>

            {/* Width & Depth Inputs */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] opacity-60">Width (X) mm</label>
                <input
                  type="number"
                  step="100"
                  value={selectedRoom.width}
                  onChange={(e) => handleUpdateRoom({ ...selectedRoom, width: Math.max(1000, Number(e.target.value) || 1000) })}
                  className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                />
                <span className="text-[10px] opacity-55 font-cad-mono">{formatLength(selectedRoom.width, project.unitSystem)}</span>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] opacity-60">Depth (Y) mm</label>
                <input
                  type="number"
                  step="100"
                  value={selectedRoom.depth}
                  onChange={(e) => handleUpdateRoom({ ...selectedRoom, depth: Math.max(1000, Number(e.target.value) || 1000) })}
                  className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                />
                <span className="text-[10px] opacity-55 font-cad-mono">{formatLength(selectedRoom.depth, project.unitSystem)}</span>
              </div>
            </div>

            {/* Position X & Y */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] opacity-60">Offset X mm</label>
                <input
                  type="number"
                  step="100"
                  value={selectedRoom.x}
                  onChange={(e) => handleUpdateRoom({ ...selectedRoom, x: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] opacity-60">Offset Y mm</label>
                <input
                  type="number"
                  step="100"
                  value={selectedRoom.y}
                  onChange={(e) => handleUpdateRoom({ ...selectedRoom, y: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 rounded-xl glass-input tabular-nums font-cad-mono"
                />
              </div>
            </div>

            {/* Wall Thickness */}
            <div className="space-y-1">
              <label className="text-[11px] opacity-60">Wall Thickness</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleUpdateRoom({ ...selectedRoom, wallExtMm: 230 })}
                  className={`py-1.5 rounded-xl border text-center font-semibold cursor-pointer ${
                    selectedRoom.wallExtMm === 230 ? 'glass-pill-active border-[var(--accent-hex)]' : 'border-current/15 opacity-65'
                  }`}
                >
                  230 mm (9&quot; Ext)
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateRoom({ ...selectedRoom, wallExtMm: 115 })}
                  className={`py-1.5 rounded-xl border text-center font-semibold cursor-pointer ${
                    selectedRoom.wallExtMm === 115 ? 'glass-pill-active border-[var(--accent-hex)]' : 'border-current/15 opacity-65'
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
                    handleUpdateRoom({ ...selectedRoom, doors: [...selectedRoom.doors, newDoor] });
                  }}
                  className="text-[10px] text-[var(--accent-hex)] underline font-medium cursor-pointer"
                >
                  + Add Door
                </button>
              </div>

              {selectedRoom.doors.map((door, idx) => (
                <div key={door.id} className="p-2 rounded-xl bg-current/5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold font-cad-mono">{door.tag}</span>
                  <select
                    value={door.wall}
                    onChange={(e) => {
                      const nextDoors = [...selectedRoom.doors];
                      nextDoors[idx] = { ...door, wall: e.target.value as 'N' | 'S' | 'E' | 'W' };
                      handleUpdateRoom({ ...selectedRoom, doors: nextDoors });
                    }}
                    className="glass-input rounded-lg px-1.5 py-0.5 text-[10px]"
                  >
                    <option className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'} value="N">North Wall</option>
                    <option className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'} value="S">South Wall</option>
                    <option className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'} value="W">West Wall</option>
                    <option className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-black'} value="E">East Wall</option>
                  </select>
                  <span className="font-cad-mono tabular-nums">{formatLength(door.widthMm, project.unitSystem)}</span>
                  <button
                    onClick={() => {
                      handleUpdateRoom({
                        ...selectedRoom,
                        doors: selectedRoom.doors.filter((d) => d.id !== door.id),
                      });
                    }}
                    className="text-rose-500 hover:opacity-100 cursor-pointer p-0.5"
                    title="Delete Door"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>

            {/* Delete Room */}
            {project.rooms.length > 1 && (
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
      </aside>
    </div>
  );
};

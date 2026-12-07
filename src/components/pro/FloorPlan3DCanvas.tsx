import React, { useEffect, useId, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { ProRoom } from '../../types/pro';
import { buildFloorPlanGeometry, buildWall3DSegments } from '../../utils/floorPlanGeometry';
import { createOnDemandLoop, disposeObject3D } from '../../utils/threeLifecycle';
import { useViewportKeyboard } from '../../hooks/useViewportKeyboard';

export interface FloorPlan3DCanvasProps {
  rooms: ProRoom[];
  floorHeightMm: number;
  isDark: boolean;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  showWalls: boolean;
  showDoors?: boolean;
  isSplit: boolean;
}

export const FloorPlan3DCanvas: React.FC<FloorPlan3DCanvasProps> = ({
  rooms,
  floorHeightMm,
  isDark,
  minX,
  maxX,
  minY,
  maxY,
  showWalls,
  showDoors = true,
  isSplit,
}) => {
  const canvas3dRef = useRef<HTMLCanvasElement | null>(null);
  const container3dRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const loopInvalidateRef = useRef<(() => void) | null>(null);
  const homePoseRef = useRef<{
    pos: [number, number, number];
    target: [number, number, number];
  } | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const sceneDescId = useId();

  useEffect(() => {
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

    const spanMax = Math.max(4000, maxX - minX, maxY - minY);
    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      50,
      80000
    );
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const homePos: [number, number, number] = [
      centerX + spanMax * 0.95,
      spanMax * 1.1,
      centerY + spanMax * 1.25,
    ];
    homePoseRef.current = { pos: homePos, target: [centerX, 0, centerY] };
    camera.position.set(...homePos);
    camera.lookAt(centerX, 0, centerY);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.target.set(centerX, 0, centerY);
    cameraRef.current = camera;
    controlsRef.current = controls;

    const ambientLight = new THREE.AmbientLight(0xffffff, isDark ? 0.9 : 1.2);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xfffaed, isDark ? 1.6 : 1.4);
    dirLight.position.set(centerX + 6000, 12000, centerY + 8000);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    scene.add(dirLight);

    const groundGrid = new THREE.GridHelper(
      30000,
      30,
      isDark ? 0x27272a : 0xc7d2fe,
      isDark ? 0x18181b : 0xe2e8f0
    );
    groundGrid.position.set(centerX, -10, centerY);
    scene.add(groundGrid);

    const wallExtMaterial = new THREE.MeshStandardMaterial({
      color: isDark ? 0x334155 : 0xf1f5f9,
      roughness: 0.4,
      metalness: 0.08,
    });
    const wallIntMaterial = new THREE.MeshStandardMaterial({
      color: isDark ? 0x27272a : 0xe2e8f0,
      roughness: 0.45,
      metalness: 0.06,
    });
    const frameMaterial = new THREE.MeshStandardMaterial({
      color: isDark ? 0xb45309 : 0x78350f,
      roughness: 0.5,
      metalness: 0.12,
    });
    const glassMaterial = new THREE.MeshStandardMaterial({
      color: isDark ? 0x38bdf8 : 0x0ea5e9,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0xe2e8f0,
      roughness: 0.6,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    const wallHeight = floorHeightMm || 3000;
    const geometryModel = buildFloorPlanGeometry(rooms, wallHeight);

    for (const slab of geometryModel.floorSlabs) {
      const sw = slab.x1 - slab.x0;
      const sd = slab.y1 - slab.y0;
      if (sw < 1 || sd < 1) continue;
      const floorGeom = new THREE.BoxGeometry(sw, 100, sd);
      const floorMesh = new THREE.Mesh(floorGeom, floorMaterial);
      floorMesh.position.set((slab.x0 + slab.x1) / 2, 50, (slab.y0 + slab.y1) / 2);
      floorMesh.receiveShadow = true;
      scene.add(floorMesh);
    }

    if (showWalls) {
      for (const wall of geometryModel.walls) {
        const wallMat = wall.kind === 'exterior' ? wallExtMaterial : wallIntMaterial;
        const segments = buildWall3DSegments(wall, wallHeight, 100, showDoors);
        for (const seg of segments) {
          const boxGeom = new THREE.BoxGeometry(seg.sx, seg.sy, seg.sz);
          const mat =
            seg.kind === 'frame' ? frameMaterial : seg.kind === 'glass' ? glassMaterial : wallMat;
          const mesh = new THREE.Mesh(boxGeom, mat);
          mesh.position.set(seg.cx, seg.cy, seg.cz);
          if (seg.kind !== 'glass') {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
          }
          scene.add(mesh);
        }
      }
    }

    const loop = createOnDemandLoop({
      container,
      canvas,
      renderer,
      scene,
      camera,
      controls,
      onContextChange: setContextLost,
    });
    loopInvalidateRef.current = () => loop.invalidate(4);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      loop.renderNow();
    };
    const observer = new ResizeObserver(handleResize);
    observer.observe(container);

    return () => {
      observer.disconnect();
      loopInvalidateRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      loop.dispose();
      controls.dispose();
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, [rooms, floorHeightMm, isDark, minX, maxX, minY, maxY, showWalls, showDoors]);

  const orbitBy = (dTheta: number, dPhi: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const offset = cam.position.clone().sub(ctrl.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta += dTheta;
    sph.phi = Math.max(0.2, Math.min(Math.PI * 0.48, sph.phi + dPhi));
    offset.setFromSpherical(sph);
    cam.position.copy(ctrl.target).add(offset);
    cam.lookAt(ctrl.target);
    ctrl.update();
    loopInvalidateRef.current?.();
  };

  const zoomBy = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const offset = cam.position.clone().sub(ctrl.target);
    const nextDist = Math.max(1200, Math.min(45000, offset.length() * factor));
    offset.setLength(nextDist);
    cam.position.copy(ctrl.target).add(offset);
    ctrl.update();
    loopInvalidateRef.current?.();
  };

  const resetView = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    const home = homePoseRef.current;
    if (!cam || !ctrl || !home) return;
    cam.position.set(...home.pos);
    ctrl.target.set(...home.target);
    cam.lookAt(ctrl.target);
    ctrl.update();
    loopInvalidateRef.current?.();
  };

  useViewportKeyboard(container3dRef, {
    onOrbit: orbitBy,
    onZoom: zoomBy,
    onReset: resetView,
  });

  return (
    <div
      ref={container3dRef}
      role="region"
      aria-label="Interactive 3D floor plan viewport"
      tabIndex={0}
      className={`relative min-h-0 overflow-hidden vd-focus-ring ${
        isSplit ? 'w-full lg:w-1/2 h-1/2 lg:h-full' : 'w-full h-full'
      }`}
    >
      <p id={sceneDescId} className="sr-only">
        Interactive 3D extruded floor plan with {rooms.length} rooms and {floorHeightMm} mm ceiling
        height. Focus the viewport and press Arrow keys to orbit, plus or minus to zoom, R to reset,
        or use the toolbar buttons.
      </p>
      <canvas
        ref={canvas3dRef}
        aria-label="Interactive 3D extruded floor plan canvas"
        aria-describedby={sceneDescId}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
      />
      {contextLost && (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 text-white text-xs px-4 text-center"
        >
          3D WebGL context paused by browser — resize or reload to restore.
        </div>
      )}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <div className="px-3 py-1.5 rounded-full glass-pill text-[11px] flex items-center gap-2">
          <Box className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Extruded 3D Orbit View</span>
        </div>
        <div
          role="toolbar"
          aria-label="Floor plan 3D camera controls"
          className="flex items-center gap-0.5 p-1 rounded-full glass-pill"
        >
          <button
            type="button"
            aria-label="Orbit floor plan left"
            onClick={() => orbitBy(-0.25, 0)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Orbit floor plan right"
            onClick={() => orbitBy(0.25, 0)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom floor plan in"
            onClick={() => zoomBy(0.85)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom floor plan out"
            onClick={() => zoomBy(1.18)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Reset floor plan camera"
            onClick={resetView}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

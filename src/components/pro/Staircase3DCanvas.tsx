import React, { useEffect, useId, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { StaircaseConfig } from '../../types/pro';
import { createOnDemandLoop, disposeObject3D } from '../../utils/threeLifecycle';
import { useViewportKeyboard } from '../../hooks/useViewportKeyboard';

export interface StaircaseCalcMetrics {
  totalRisers: number;
  actualRiser: number;
  risersFlight1: number;
  risersMid: number;
  risersFlight2: number;
  treadsFlight1: number;
  treadsMid: number;
  treadsFlight2: number;
  goingFlight1: number;
  goingMid: number;
  goingFlight2: number;
  wellGap: number;
  totalStaircaseLength: number;
  totalStaircaseWidth: number;
  comfortMetric: number;
  comfortPass: boolean;
  pitchDeg: number;
  headroomMm: number;
  headroomPass: boolean;
  midLandingHeight: number;
  secondLandingHeight: number;
}

export interface Staircase3DCanvasProps {
  stair: StaircaseConfig;
  calc: StaircaseCalcMetrics;
  isDark: boolean;
  accentHex: string;
  handrailH: number;
}

export const Staircase3DCanvas: React.FC<Staircase3DCanvasProps> = ({
  stair,
  calc,
  isDark,
  accentHex,
  handrailH,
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
    scene.background = new THREE.Color(isDark ? 0x09090b : 0xf4f6f9);

    const centerX = calc.totalStaircaseLength / 2;
    const centerY = stair.floorHeightMm / 2;
    const centerZ = calc.totalStaircaseWidth / 2;

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      10,
      30000
    );
    const homePos: [number, number, number] = [
      centerX + 3800,
      stair.floorHeightMm + 2600,
      centerZ + 4200,
    ];
    homePoseRef.current = { pos: homePos, target: [centerX, centerY, centerZ] };
    camera.position.set(...homePos);
    camera.lookAt(centerX, centerY, centerZ);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(centerX, centerY, centerZ);
    cameraRef.current = camera;
    controlsRef.current = controls;

    const ambientLight = new THREE.AmbientLight(0xffffff, isDark ? 0.75 : 1.0);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    dirLight.position.set(centerX + 4000, 7500, centerZ + 3500);
    dirLight.castShadow = true;
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.5);
    fillLight.position.set(-3000, 3000, -3000);
    scene.add(fillLight);

    const gridHelper = new THREE.GridHelper(
      12000,
      24,
      isDark ? 0x3f3f46 : 0x94a3b8,
      isDark ? 0x18181b : 0xe2e8f0
    );
    gridHelper.position.set(centerX, 0, centerZ);
    scene.add(gridHelper);

    const concreteMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x3f4756 : 0xdbe2ea,
      roughness: 0.65,
      metalness: 0.08,
    });
    const treadMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x52525b : 0xf8fafc,
      roughness: 0.35,
      metalness: 0.12,
    });
    const accentColor = new THREE.Color(accentHex);
    const handrailMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.25,
      metalness: 0.75,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0xa1a1aa : 0x475569,
      roughness: 0.3,
      metalness: 0.7,
    });

    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material
    ) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Mesh(g, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    };

    const addRailSegment = (p1: THREE.Vector3, p2: THREE.Vector3) => {
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const len = dir.length();
      if (len < 10) return;
      const g = new THREE.CylinderGeometry(24, 24, len, 10);
      const m = new THREE.Mesh(g, handrailMat);
      m.position.copy(p1).add(p2).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      scene.add(m);

      [p1, p2].forEach((pt) => {
        const pg = new THREE.CylinderGeometry(16, 16, handrailH, 8);
        const pm = new THREE.Mesh(pg, postMat);
        pm.position.set(pt.x, pt.y - handrailH / 2, pt.z);
        scene.add(pm);
      });
    };

    const W = stair.flightWidthMm;
    const T = stair.treadMm;
    const R = calc.actualRiser;
    const L = stair.landingWidthMm;
    const slabT = stair.waistSlabMm;

    for (let i = 0; i < calc.treadsFlight1; i++) {
      const stepTopY = (i + 1) * R;
      const blockH = Math.min(stepTopY, slabT + R);
      addBox(T, blockH, W, i * T + T / 2, stepTopY - blockH / 2, W / 2, concreteMat);
      addBox(T + 18, 28, W + 10, i * T + T / 2, stepTopY + 14, W / 2, treadMat);
    }
    addBox(
      50,
      R + slabT,
      W,
      calc.goingFlight1 + 25,
      calc.midLandingHeight - (R + slabT) / 2,
      W / 2,
      concreteMat
    );

    addRailSegment(
      new THREE.Vector3(80, R + handrailH, W - 60),
      new THREE.Vector3(calc.goingFlight1, calc.midLandingHeight + handrailH, W - 60)
    );

    if (stair.type === 'dog-legged') {
      addBox(
        L,
        slabT,
        2 * W + 100,
        calc.goingFlight1 + L / 2,
        calc.midLandingHeight - slabT / 2,
        W + 50,
        concreteMat
      );
      addBox(
        L,
        28,
        2 * W + 100,
        calc.goingFlight1 + L / 2,
        calc.midLandingHeight + 14,
        W + 50,
        treadMat
      );

      for (let i = 0; i < calc.treadsFlight2; i++) {
        const stepTopY = calc.midLandingHeight + (i + 1) * R;
        const blockH = slabT + R;
        const sx = calc.goingFlight1 - (i * T + T / 2);
        const sz = W + 100 + W / 2;
        addBox(T, blockH, W, sx, stepTopY - blockH / 2, sz, concreteMat);
        addBox(T + 18, 28, W + 10, sx, stepTopY + 14, sz, treadMat);
      }
      addRailSegment(
        new THREE.Vector3(calc.goingFlight1, calc.midLandingHeight + handrailH, W + 160),
        new THREE.Vector3(80, stair.floorHeightMm + handrailH, W + 160)
      );
      addRailSegment(
        new THREE.Vector3(calc.goingFlight1, calc.midLandingHeight + handrailH, W - 60),
        new THREE.Vector3(calc.goingFlight1, calc.midLandingHeight + handrailH, W + 160)
      );
    } else if (stair.type === 'l-shaped') {
      addBox(
        W,
        slabT,
        W,
        calc.goingFlight1 + W / 2,
        calc.midLandingHeight - slabT / 2,
        W / 2,
        concreteMat
      );
      addBox(W, 28, W, calc.goingFlight1 + W / 2, calc.midLandingHeight + 14, W / 2, treadMat);

      for (let i = 0; i < calc.treadsFlight2; i++) {
        const stepTopY = calc.midLandingHeight + (i + 1) * R;
        const blockH = slabT + R;
        const sx = calc.goingFlight1 + W / 2;
        const sz = W + i * T + T / 2;
        addBox(W, blockH, T, sx, stepTopY - blockH / 2, sz, concreteMat);
        addBox(W + 10, 28, T + 18, sx, stepTopY + 14, sz, treadMat);
      }
      addRailSegment(
        new THREE.Vector3(calc.goingFlight1 + 60, calc.midLandingHeight + handrailH, W),
        new THREE.Vector3(
          calc.goingFlight1 + 60,
          stair.floorHeightMm + handrailH,
          W + calc.goingFlight2
        )
      );
    } else {
      const qL = L;
      addBox(
        qL,
        slabT,
        W,
        calc.goingFlight1 + qL / 2,
        calc.midLandingHeight - slabT / 2,
        W / 2,
        concreteMat
      );
      addBox(qL, 28, W, calc.goingFlight1 + qL / 2, calc.midLandingHeight + 14, W / 2, treadMat);

      for (let i = 0; i < calc.treadsMid; i++) {
        const stepTopY = calc.midLandingHeight + (i + 1) * R;
        const blockH = slabT + R;
        const sx = calc.goingFlight1 + qL / 2;
        const sz = W + i * T + T / 2;
        addBox(qL, blockH, T, sx, stepTopY - blockH / 2, sz, concreteMat);
        addBox(qL + 10, 28, T + 18, sx, stepTopY + 14, sz, treadMat);
      }

      const z2Start = W + calc.wellGap;
      addBox(
        qL,
        slabT,
        W,
        calc.goingFlight1 + qL / 2,
        calc.secondLandingHeight - slabT / 2,
        z2Start + W / 2,
        concreteMat
      );
      addBox(
        qL,
        28,
        W,
        calc.goingFlight1 + qL / 2,
        calc.secondLandingHeight + 14,
        z2Start + W / 2,
        treadMat
      );

      for (let i = 0; i < calc.treadsFlight2; i++) {
        const stepTopY = calc.secondLandingHeight + (i + 1) * R;
        const blockH = slabT + R;
        const sx = calc.goingFlight1 - (i * T + T / 2);
        const sz = z2Start + W / 2;
        addBox(T, blockH, W, sx, stepTopY - blockH / 2, sz, concreteMat);
        addBox(T + 18, 28, W + 10, sx, stepTopY + 14, sz, treadMat);
      }

      addRailSegment(
        new THREE.Vector3(calc.goingFlight1 + 60, calc.midLandingHeight + handrailH, W),
        new THREE.Vector3(calc.goingFlight1 + 60, calc.secondLandingHeight + handrailH, z2Start)
      );
      addRailSegment(
        new THREE.Vector3(calc.goingFlight1, calc.secondLandingHeight + handrailH, z2Start + 60),
        new THREE.Vector3(80, stair.floorHeightMm + handrailH, z2Start + 60)
      );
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
  }, [stair, calc, isDark, accentHex, handrailH]);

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
    const nextDist = Math.max(900, Math.min(20000, offset.length() * factor));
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
      aria-label="Interactive 3D staircase viewport"
      tabIndex={0}
      className="w-full h-full min-h-0 relative vd-focus-ring"
    >
      <p id={sceneDescId} className="sr-only">
        Interactive 3D staircase model ({stair.type}, floor height {stair.floorHeightMm} mm,{' '}
        {calc.totalRisers} risers). Focus viewport to orbit with Arrow keys, zoom with plus or
        minus, R to reset, or use camera toolbar buttons.
      </p>
      <canvas
        ref={canvas3dRef}
        aria-label="Interactive 3D staircase canvas"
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
      <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1 rounded-full glass-pill text-[10px] font-cad-mono text-[var(--ink-secondary)]">
          Drag or arrow keys to orbit • {stair.type.toUpperCase()} 3D Model
        </div>
        <div
          role="toolbar"
          aria-label="Staircase 3D camera controls"
          className="pointer-events-auto flex items-center gap-0.5 p-1 rounded-full glass-pill"
        >
          <button
            type="button"
            aria-label="Orbit staircase left"
            onClick={() => orbitBy(-0.25, 0)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Orbit staircase right"
            onClick={() => orbitBy(0.25, 0)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom staircase in"
            onClick={() => zoomBy(0.85)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom staircase out"
            onClick={() => zoomBy(1.18)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Reset staircase camera"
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

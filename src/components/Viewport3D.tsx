import React, { useEffect, useId, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  RotateCcw,
  Box,
  Play,
  Pause,
  Sparkles,
  Scissors,
  Eye,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ViewCube } from './ViewCube';
import { AccentId, getAccentConfig } from '../utils/accentTheme';
import { useViewportKeyboard } from '../hooks/useViewportKeyboard';
import {
  acquireSharedAcademicRenderer,
  createStage3RenderLoop,
  ResourceTracker,
  type Stage3RenderLoopHandle,
} from '../render/core';
import { prefersReducedMotion } from '../render/controls/academicTween';
import {
  buildAcademicStencilSectionGroup,
  buildProjectorLinesGroup,
  createThickSilhouetteEdges,
  resolveAcademicSolidMaterial,
  type ProjectorLinesResult,
  type ThickSilhouetteResult,
} from '../render/scenes/academicSolidRig';
import { disposeObject3D } from '../utils/threeLifecycle';
import {
  DisplayOptions,
  HighlightTarget,
  SolidDimensions,
  SolidRotation,
  ThemeMode,
} from '../types';

interface Viewport3DProps {
  geometry: THREE.BufferGeometry;
  dimensions: SolidDimensions;
  rotation: SolidRotation;
  theme: ThemeMode;
  displayOptions: DisplayOptions;
  onResetRotation: () => void;
  onUpdateDisplayOptions: (opts: DisplayOptions) => void;
  accentId?: AccentId;
  hoveredTarget?: HighlightTarget;
  onHoverTarget?: (target: HighlightTarget) => void;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  geometry,
  dimensions,
  rotation,
  theme,
  displayOptions,
  onResetRotation,
  onUpdateDisplayOptions,
  accentId = 'mono',
  hoveredTarget,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const savedCamPosRef = useRef<THREE.Vector3 | null>(null);
  const savedTargetRef = useRef<THREE.Vector3 | null>(null);
  const isUserDraggingRef = useRef<boolean>(false);
  const prevGeometryRef = useRef<THREE.BufferGeometry | null>(null);
  const loopRef = useRef<Stage3RenderLoopHandle | null>(null);
  const highlightGroupRef = useRef<THREE.Group | null>(null);
  const isAutoSpinRef = useRef<boolean>(false);
  const isUnfoldPlayingRef = useRef<boolean>(false);
  const lastMatrixRef = useRef<number[] | null>(null);

  const [webglContextLost, setWebglContextLost] = useState<boolean>(false);
  const [cameraMode, setCameraMode] = useState<'isometric' | 'front' | 'top' | 'side' | 'free'>(
    'isometric'
  );
  const [isUnfoldPlaying, setIsUnfoldPlaying] = useState<boolean>(false);
  const [cameraMatrix, setCameraMatrix] = useState<number[]>([
    1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
  ]);

  // v3.6.0 Studio Toolbar & Section Cut state
  const [isWireframe, setIsWireframe] = useState<boolean>(false);
  const [isXRay, setIsXRay] = useState<boolean>(false);
  const [isAutoSpin, setIsAutoSpin] = useState<boolean>(false);
  const [isExploded, setIsExploded] = useState<boolean>(false);
  const [sectionCutOpen, setSectionCutOpen] = useState<boolean>(false);
  const [sectionAxis, setSectionAxis] = useState<'off' | 'x' | 'y' | 'z'>('off');
  const [sectionFlip, setSectionFlip] = useState<boolean>(false);
  const [sectionOffsetPct, setSectionOffsetPct] = useState<number>(0);

  const isDark = theme === 'blueprint';

  // Animation of the Unfold Glass Box (honors prefers-reduced-motion cleanly)
  useEffect(() => {
    isUnfoldPlayingRef.current = isUnfoldPlaying;
    if (!isUnfoldPlaying) return;
    if (prefersReducedMotion()) {
      const target = displayOptions.unfoldProgress >= 100 ? 0 : 100;
      queueMicrotask(() => {
        onUpdateDisplayOptions({
          ...displayOptions,
          show3DPlanes: true,
          unfoldProgress: target,
        });
        setIsUnfoldPlaying(false);
      });
      return;
    }
    const interval = setInterval(() => {
      onUpdateDisplayOptions({
        ...displayOptions,
        show3DPlanes: true,
        unfoldProgress: (displayOptions.unfoldProgress + 2) % 102,
      });
    }, 40);
    return () => clearInterval(interval);
  }, [isUnfoldPlaying, displayOptions, onUpdateDisplayOptions]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    // Shared Academic WebGL2 context pool (`S3-02`, `S-3`: 5 contexts -> 1)
    let loop: Stage3RenderLoopHandle | null = null;
    const lease = acquireSharedAcademicRenderer({
      onContextLost: () => {
        setWebglContextLost(true);
        loop?.setContextLost(true);
      },
      onContextRestored: () => {
        setWebglContextLost(false);
        loop?.setContextLost(false);
        loop?.invalidate(2);
      },
    });
    if (lease.isContextLost()) {
      queueMicrotask(() => setWebglContextLost(true));
    }

    // Scene + deterministic ResourceTracker (`S8-01`)
    const tracker = new ResourceTracker();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? 0x0a0a0c : 0xf4f5f7);

    // Camera
    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / container.clientHeight,
      0.1,
      2500
    );
    const isoDist = 185;
    if (savedCamPosRef.current) {
      camera.position.copy(savedCamPosRef.current);
    } else {
      camera.position.set(isoDist, isoDist * 0.85, isoDist * 1.15);
    }
    cameraRef.current = camera;

    // Orbit Controls
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxDistance = 750;
    controls.minDistance = 50;
    if (savedTargetRef.current) {
      controls.target.copy(savedTargetRef.current);
    } else {
      controls.target.set(0, 0, 0);
    }
    camera.lookAt(controls.target);
    const onControlStart = () => {
      isUserDraggingRef.current = true;
    };
    const onControlEnd = () => {
      isUserDraggingRef.current = false;
      if (isAutoSpinRef.current) {
        loopRef.current?.invalidate(1);
      }
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);
    controlsRef.current = controls;

    // 4-Point CAD Studio Lighting Rig
    const ambientLight = new THREE.AmbientLight(isDark ? 0x94a3b8 : 0xffffff, isDark ? 0.8 : 0.95);
    scene.add(ambientLight);

    // 1. Key Light (Soft Warm Studio Key)
    const keyLight = new THREE.DirectionalLight(0xfffaed, isDark ? 1.6 : 1.3);
    keyLight.position.set(160, 240, 180);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.bias = -0.0001;
    scene.add(keyLight);

    // 2. Fill Light (Cool Sky Blue)
    const fillLight = new THREE.DirectionalLight(
      isDark ? 0xe4e4e7 : 0xffffff,
      isDark ? 0.85 : 0.65
    );
    fillLight.position.set(-180, 120, -140);
    scene.add(fillLight);

    // 3. Rim / Specular Edge Light
    const rimLight = new THREE.DirectionalLight(isDark ? 0xa1a1aa : 0xe4e4e7, isDark ? 0.75 : 0.5);
    rimLight.position.set(0, -120, -220);
    scene.add(rimLight);

    // 4. Top Softbox
    const topLight = new THREE.DirectionalLight(0xffffff, 0.5);
    topLight.position.set(0, 300, 0);
    scene.add(topLight);

    // Drafting Table Ground Grid
    const maxDim = Math.max(dimensions.height, dimensions.width, dimensions.length);
    const gridY = -maxDim * 0.78;
    const gridHelper = new THREE.GridHelper(
      240,
      24,
      isDark ? 0x52525b : 0x71717a,
      isDark ? 0x1c1c21 : 0xd4d4d8
    );
    gridHelper.position.y = gridY;
    gridHelper.visible = displayOptions.show3DGrid;
    scene.add(gridHelper);

    // Soft Ambient Contact Shadow Underneath Solid
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const shadowCtx = shadowCanvas.getContext('2d');
    if (shadowCtx) {
      const gradient = shadowCtx.createRadialGradient(64, 64, 10, 64, 64, 64);
      gradient.addColorStop(0, isDark ? 'rgba(0, 0, 0, 0.75)' : 'rgba(15, 23, 42, 0.5)');
      gradient.addColorStop(0.5, isDark ? 'rgba(0, 0, 0, 0.35)' : 'rgba(15, 23, 42, 0.2)');
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      shadowCtx.fillStyle = gradient;
      shadowCtx.fillRect(0, 0, 128, 128);
    }
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    const contactShadowGeom = new THREE.PlaneGeometry(maxDim * 1.8, maxDim * 1.8);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(contactShadowGeom, contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = gridY + 0.5;
    scene.add(contactShadow);

    // Coordinate Axes Triad (Red=X, Green=Y, Blue=Z)
    const axesHelper = new THREE.AxesHelper(70);
    axesHelper.visible = displayOptions.show3DAxes;
    axesHelper.position.set(-75, gridY + 2, -75);
    scene.add(axesHelper);

    // ==========================================
    // GLASS BOX & UNFOLDING PROJECTION PLANES
    // ==========================================
    const boxSize = 140;
    const unfoldRatio = displayOptions.unfoldProgress / 100;

    const glassBoxGroup = new THREE.Group();
    glassBoxGroup.visible = displayOptions.show3DPlanes;

    // 1. Vertical Plane (V.P.) - Fixed at the rear
    const vpMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: isDark ? 0.18 : 0.12,
      roughness: 0.1,
      transmission: 0.85,
      thickness: 1.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const vpGeom = new THREE.PlaneGeometry(boxSize, boxSize);
    const vpMesh = new THREE.Mesh(vpGeom, vpMat);
    vpMesh.position.set(0, 0, -boxSize / 2);
    glassBoxGroup.add(vpMesh);

    const vpEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(vpGeom),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 })
    );
    vpEdges.position.copy(vpMesh.position);
    glassBoxGroup.add(vpEdges);

    // 2. Horizontal Plane (H.P.) - Hinged at bottom-back X-Y line
    const hpMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: isDark ? 0.18 : 0.12,
      roughness: 0.1,
      transmission: 0.85,
      thickness: 1.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hpGeom = new THREE.PlaneGeometry(boxSize, boxSize);

    const hpPivot = new THREE.Group();
    hpPivot.position.set(0, -boxSize / 2, -boxSize / 2);

    const hpMesh = new THREE.Mesh(hpGeom, hpMat);
    hpMesh.rotation.x = Math.PI / 2;
    hpMesh.position.set(0, 0, boxSize / 2);
    hpPivot.add(hpMesh);

    const hpEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(hpGeom),
      new THREE.LineBasicMaterial({ color: 0x10b981, linewidth: 2 })
    );
    hpEdges.position.copy(hpMesh.position);
    hpEdges.rotation.copy(hpMesh.rotation);
    hpPivot.add(hpEdges);

    hpPivot.rotation.x = unfoldRatio * (Math.PI / 2);
    glassBoxGroup.add(hpPivot);

    // 3. Right Profile Plane (R.P.P.) - Hinged along vertical X1-Y1 line
    const ppMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: isDark ? 0.18 : 0.12,
      roughness: 0.1,
      transmission: 0.85,
      thickness: 1.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ppGeom = new THREE.PlaneGeometry(boxSize, boxSize);

    const ppPivot = new THREE.Group();
    ppPivot.position.set(boxSize / 2, 0, -boxSize / 2);

    const ppMesh = new THREE.Mesh(ppGeom, ppMat);
    ppMesh.rotation.y = Math.PI / 2;
    ppMesh.position.set(0, 0, boxSize / 2);
    ppPivot.add(ppMesh);

    const ppEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(ppGeom),
      new THREE.LineBasicMaterial({ color: 0xf59e0b, linewidth: 2 })
    );
    ppEdges.position.copy(ppMesh.position);
    ppEdges.rotation.copy(ppMesh.rotation);
    ppPivot.add(ppEdges);

    ppPivot.rotation.y = unfoldRatio * (Math.PI / 2);
    glassBoxGroup.add(ppPivot);

    scene.add(glassBoxGroup);

    // ==========================================
    // OBSERVER SIGHT ARROWS (EYES)
    // ==========================================
    const sightGroup = new THREE.Group();
    sightGroup.visible = displayOptions.showSightArrows;

    const createSightArrow = (origin: THREE.Vector3, dir: THREE.Vector3, color: number) => {
      const arrowHelper = new THREE.ArrowHelper(dir, origin, 45, color, 12, 7);
      sightGroup.add(arrowHelper);
    };

    createSightArrow(new THREE.Vector3(0, 0, maxDim + 55), new THREE.Vector3(0, 0, -1), 0x38bdf8);
    createSightArrow(new THREE.Vector3(0, maxDim + 55, 0), new THREE.Vector3(0, -1, 0), 0x10b981);
    createSightArrow(new THREE.Vector3(-maxDim - 55, 0, 0), new THREE.Vector3(1, 0, 0), 0xf59e0b);

    scene.add(sightGroup);

    // ==========================================
    // SOLID MESH & STAGE 8 RIG (`Line2`, Stencil Cut, Projectors)
    // ==========================================
    const solidGroup = new THREE.Group();
    solidGroup.rotation.set(
      THREE.MathUtils.degToRad(rotation.x),
      THREE.MathUtils.degToRad(rotation.y),
      THREE.MathUtils.degToRad(rotation.z),
      'XYZ'
    );
    scene.add(solidGroup);

    const isTransparentStyle = isXRay || displayOptions.renderStyle === 'glass';
    const solidMaterial = resolveAcademicSolidMaterial({
      style: displayOptions.renderStyle,
      isDark,
      isWireframe,
      isXRay,
      tracker,
    });

    // Synced accent color for Section Cut & 3D Highlighting
    const accentColorHex =
      accentId === 'mono' ? (isDark ? '#38bdf8' : '#0284c7') : getAccentConfig(accentId).hex;
    const accentThreeColor = new THREE.Color(accentColorHex);

    let activeClipPlanes: THREE.Plane[] = [];

    geometry.computeBoundingBox();
    const solidBox =
      geometry.boundingBox ||
      new THREE.Box3(
        new THREE.Vector3(-dimensions.length / 2, 0, -dimensions.width / 2),
        new THREE.Vector3(dimensions.length / 2, dimensions.height, dimensions.width / 2)
      );

    if (sectionAxis !== 'off') {
      const minVal =
        sectionAxis === 'x'
          ? solidBox.min.x
          : sectionAxis === 'y'
            ? solidBox.min.y
            : solidBox.min.z;
      const maxVal =
        sectionAxis === 'x'
          ? solidBox.max.x
          : sectionAxis === 'y'
            ? solidBox.max.y
            : solidBox.max.z;
      const centerVal = (minVal + maxVal) / 2;
      const halfSpan = (maxVal - minVal) / 2 || 30;
      const offsetVal = centerVal + (sectionOffsetPct / 100) * halfSpan;

      let normal = new THREE.Vector3(0, 0, 1);
      let planeCenter = new THREE.Vector3(0, 0, 0);

      if (sectionAxis === 'x') {
        normal = new THREE.Vector3(sectionFlip ? 1 : -1, 0, 0);
        planeCenter = new THREE.Vector3(
          offsetVal,
          (solidBox.min.y + solidBox.max.y) / 2,
          (solidBox.min.z + solidBox.max.z) / 2
        );
      } else if (sectionAxis === 'y') {
        normal = new THREE.Vector3(0, sectionFlip ? 1 : -1, 0);
        planeCenter = new THREE.Vector3(
          (solidBox.min.x + solidBox.max.x) / 2,
          offsetVal,
          (solidBox.min.z + solidBox.max.z) / 2
        );
      } else if (sectionAxis === 'z') {
        normal = new THREE.Vector3(0, 0, sectionFlip ? 1 : -1);
        planeCenter = new THREE.Vector3(
          (solidBox.min.x + solidBox.max.x) / 2,
          (solidBox.min.y + solidBox.max.y) / 2,
          offsetVal
        );
      }

      const cutPlaneSize = Math.max(dimensions.length, dimensions.width, dimensions.height) * 1.5;

      if (!isTransparentStyle) {
        const stencilRig = buildAcademicStencilSectionGroup({
          geometry,
          rotationEuler: solidGroup.rotation,
          sectionAxis,
          sectionFlip,
          planeCenter,
          normal,
          cutPlaneSize,
          isDark,
          accentColor: accentThreeColor,
          tracker,
        });
        activeClipPlanes = [stencilRig.clipPlane];
        solidMaterial.clippingPlanes = activeClipPlanes;
        solidMaterial.clipShadows = true;
        solidMaterial.side = THREE.FrontSide;
        scene.add(stencilRig.group);
      } else {
        const clipPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, planeCenter);
        activeClipPlanes = [clipPlane];
        solidMaterial.clippingPlanes = activeClipPlanes;
        solidMaterial.clipShadows = true;
        solidMaterial.side = THREE.DoubleSide;
      }
    }

    const solidMesh = new THREE.Mesh(geometry, solidMaterial);
    solidMesh.castShadow = !isTransparentStyle;
    solidMesh.receiveShadow = true;
    solidGroup.add(solidMesh);

    // Crisp Screen-Space Silhouette Edges (`LineSegments2` + `LineMaterial`)
    const initW = Math.max(1, container.clientWidth);
    const initH = Math.max(1, container.clientHeight);
    let thickEdges: ThickSilhouetteResult | null = null;
    try {
      thickEdges = createThickSilhouetteEdges({
        geometry,
        thresholdAngleDeg: 24,
        color: isDark ? 0xf4f4f6 : 0x0d0d10,
        linewidthPx: isWireframe ? 2.6 : 2.1,
        width: initW,
        height: initH,
        clippingPlanes: activeClipPlanes,
        tracker,
      });
      solidGroup.add(thickEdges.line);
    } catch {
      const edgesGeom = tracker.trackGeometry(new THREE.EdgesGeometry(geometry, 24));
      const edgesMat = tracker.trackMaterial(
        new THREE.LineBasicMaterial({
          color: isDark ? 0xf4f4f6 : 0x0d0d10,
          clippingPlanes: activeClipPlanes,
        })
      );
      solidGroup.add(new THREE.LineSegments(edgesGeom, edgesMat));
    }

    // Hidden Lines in 3D View (dashed behind faces)
    if (displayOptions.showHiddenLines) {
      const hiddenGeom = tracker.trackGeometry(new THREE.EdgesGeometry(geometry, 24));
      const dashedMat = tracker.trackMaterial(
        new THREE.LineDashedMaterial({
          color: isDark ? 0x71717a : 0x64748b,
          dashSize: 3,
          gapSize: 2,
          depthFunc: THREE.GreaterDepth,
          depthWrite: false,
          clippingPlanes: activeClipPlanes,
        })
      );
      const hiddenLines = new THREE.LineSegments(hiddenGeom, dashedMat);
      hiddenLines.computeLineDistances();
      solidGroup.add(hiddenLines);
    }

    // Glowing Projector Lines connecting solid vertices onto HP / VP / RPP (`S8-01`)
    let projectorRig: ProjectorLinesResult | null = null;
    if (displayOptions.show3DPlanes && displayOptions.showProjectors) {
      const worldBox = solidBox.clone();
      const rotMatrix = new THREE.Matrix4().makeRotationFromEuler(solidGroup.rotation);
      worldBox.applyMatrix4(rotMatrix);
      projectorRig = buildProjectorLinesGroup({
        box: worldBox,
        boxSize,
        unfoldRatio,
        isDark,
        tracker,
      });
      scene.add(projectorRig.group);
    }

    // Synchronized 2D <-> 3D Hover Highlighting Group (updated in separate effect below)
    const highlightGroup = new THREE.Group();
    scene.add(highlightGroup);
    highlightGroupRef.current = highlightGroup;

    if (isExploded) {
      glassBoxGroup.scale.set(1.22, 1.22, 1.22);
      sightGroup.scale.set(1.22, 1.22, 1.22);
      if (projectorRig) projectorRig.group.scale.set(1.22, 1.22, 1.22);
    }

    // Render-on-Demand Loop with Solid Switch Spring Transition & Auto-Spin
    const reducedMotion = prefersReducedMotion();
    const shouldAnimateScale = !reducedMotion && prevGeometryRef.current !== geometry;
    prevGeometryRef.current = geometry;
    let scaleDone = !shouldAnimateScale;
    const solidAnimStartTime = performance.now();
    let lastMatrixUpdate = 0;
    lastMatrixRef.current = null;

    loop = createStage3RenderLoop({
      container,
      canvas,
      controls,
      camera,
      isContextLost: () => lease.isContextLost(),
      onRender: () => {
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        lease.renderToCanvas2D({
          targetCanvas: canvas,
          scene,
          camera,
          cssWidth: w,
          cssHeight: h,
          dpr: Math.min(window.devicePixelRatio || 1, 2),
          clearColor: isDark ? 0x0a0a0c : 0xf4f5f7,
          clearAlpha: 1,
          useShadows: true,
          toneMappingExposure: isDark ? 1.15 : 1.05,
        });
      },
      onBeforeRender: () => {
        let keepGoing = false;
        if (!scaleDone) {
          const elapsed = performance.now() - solidAnimStartTime;
          const progress = Math.min(1, Math.max(0, elapsed / 260));
          const smoothScale = 0.92 + 0.08 * (1 - Math.pow(1 - progress, 3));
          solidGroup.scale.set(smoothScale, smoothScale, smoothScale);
          if (progress >= 1) {
            solidGroup.scale.set(1, 1, 1);
            scaleDone = true;
          } else {
            keepGoing = true;
          }
        }
        if (projectorRig && isUnfoldPlayingRef.current) {
          projectorRig.setDashOffset((performance.now() * 0.015) % 6, reducedMotion);
        }
        if (isAutoSpinRef.current && !isUserDraggingRef.current) {
          solidGroup.rotation.y += 0.008;
          keepGoing = true;
        }
        return keepGoing;
      },
      onAfterRender: (time, cameraMoved) => {
        if ((cameraMoved || !lastMatrixRef.current) && time - lastMatrixUpdate > 30) {
          const elems = Array.from(camera.matrixWorldInverse.elements);
          const prev = lastMatrixRef.current;
          const changed = !prev || elems.some((v, idx) => Math.abs(v - prev[idx]) > 1e-4);
          if (changed) {
            lastMatrixRef.current = elems;
            setCameraMatrix(elems);
          }
          lastMatrixUpdate = time;
        }
      },
    });
    loopRef.current = loop;
    if (shouldAnimateScale || isAutoSpinRef.current) {
      loop.invalidate(1);
    }

    // Resize Observer
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;

      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      thickEdges?.setResolution(w, h);
      loop?.renderNow();
    };

    const resizeObserver = new ResizeObserver(() => handleResize());
    resizeObserver.observe(container);

    return () => {
      savedCamPosRef.current = camera.position.clone();
      savedTargetRef.current = controls.target.clone();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      resizeObserver.disconnect();
      loop?.dispose();
      loopRef.current = null;
      highlightGroupRef.current = null;
      controls.dispose();
      tracker.disposeAll();
      disposeObject3D(scene, new Set([geometry]));
      lease.release();
    };
  }, [
    geometry,
    dimensions,
    rotation,
    theme,
    displayOptions,
    isDark,
    isWireframe,
    isXRay,
    isExploded,
    sectionAxis,
    sectionFlip,
    sectionOffsetPct,
    accentId,
  ]);

  // Decoupled Auto-Spin loop wake/sleep without rebuilding WebGL context
  useEffect(() => {
    isAutoSpinRef.current = isAutoSpin;
    if (isAutoSpin) {
      loopRef.current?.invalidate(1);
    }
  }, [isAutoSpin]);

  // Decoupled 2D <-> 3D Hover Highlighting without rebuilding WebGLRenderer
  useEffect(() => {
    const highlightGroup = highlightGroupRef.current;
    if (!highlightGroup) return;

    disposeObject3D(highlightGroup);
    highlightGroup.clear();

    const maxDim = Math.max(dimensions.height, dimensions.width, dimensions.length);
    const accentColorHex =
      accentId === 'mono' ? (isDark ? '#38bdf8' : '#0284c7') : getAccentConfig(accentId).hex;
    const accentThreeColor = new THREE.Color(accentColorHex);

    if (hoveredTarget === 'fv') {
      highlightGroup.add(
        new THREE.ArrowHelper(
          new THREE.Vector3(0, 0, -1),
          new THREE.Vector3(0, dimensions.height / 2, maxDim + 50),
          42,
          0x38bdf8,
          14,
          8
        )
      );
    } else if (hoveredTarget === 'tv') {
      highlightGroup.add(
        new THREE.ArrowHelper(
          new THREE.Vector3(0, -1, 0),
          new THREE.Vector3(0, maxDim + 50, 0),
          42,
          0x10b981,
          14,
          8
        )
      );
    } else if (hoveredTarget === 'sv') {
      const svDir =
        displayOptions.sideViewMode === 'right'
          ? new THREE.Vector3(-1, 0, 0)
          : new THREE.Vector3(1, 0, 0);
      const svOrigin =
        displayOptions.sideViewMode === 'right'
          ? new THREE.Vector3(maxDim + 50, dimensions.height / 2, 0)
          : new THREE.Vector3(-maxDim - 50, dimensions.height / 2, 0);
      highlightGroup.add(new THREE.ArrowHelper(svDir, svOrigin, 42, 0xf59e0b, 14, 8));
    } else if (
      hoveredTarget === 'length' ||
      hoveredTarget === 'width' ||
      hoveredTarget === 'height'
    ) {
      geometry.computeBoundingBox();
      const bbox =
        geometry.boundingBox ||
        new THREE.Box3(
          new THREE.Vector3(-dimensions.length / 2, 0, -dimensions.width / 2),
          new THREE.Vector3(dimensions.length / 2, dimensions.height, dimensions.width / 2)
        );
      const p1 = new THREE.Vector3();
      const p2 = new THREE.Vector3();
      if (hoveredTarget === 'length') {
        p1.set(bbox.min.x, bbox.min.y - 4, bbox.max.z + 4);
        p2.set(bbox.max.x, bbox.min.y - 4, bbox.max.z + 4);
      } else if (hoveredTarget === 'height') {
        p1.set(bbox.max.x + 4, bbox.min.y, bbox.max.z + 4);
        p2.set(bbox.max.x + 4, bbox.max.y, bbox.max.z + 4);
      } else if (hoveredTarget === 'width') {
        p1.set(bbox.max.x + 4, bbox.min.y - 4, bbox.min.z);
        p2.set(bbox.max.x + 4, bbox.min.y - 4, bbox.max.z);
      }
      const barGeom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
      const barMat = new THREE.LineBasicMaterial({
        color: accentThreeColor,
        linewidth: 3,
      });
      highlightGroup.add(new THREE.Line(barGeom, barMat));
    }

    loopRef.current?.invalidate(1);
  }, [hoveredTarget, geometry, dimensions, displayOptions.sideViewMode, accentId, isDark]);

  const setCameraPreset = (
    preset: 'isometric' | 'front' | 'top' | 'side' | 'back' | 'right' | 'left' | 'bottom' | 'reset'
  ) => {
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!controls || !camera) return;

    const dist = 190;
    switch (preset) {
      case 'isometric':
        camera.position.set(dist * 0.9, dist * 0.85, dist * 1.15);
        camera.up.set(0, 1, 0);
        setCameraMode('isometric');
        break;
      case 'front':
        camera.position.set(0, 0, dist * 1.35);
        camera.up.set(0, 1, 0);
        setCameraMode('front');
        break;
      case 'top':
        camera.position.set(0, dist * 1.35, 0);
        camera.up.set(0, 0, -1);
        setCameraMode('top');
        break;
      case 'side':
      case 'left':
        camera.position.set(-dist * 1.35, 0, 0);
        camera.up.set(0, 1, 0);
        setCameraMode('side');
        break;
      case 'right':
        camera.position.set(dist * 1.35, 0, 0);
        camera.up.set(0, 1, 0);
        setCameraMode('free');
        break;
      case 'back':
        camera.position.set(0, 0, -dist * 1.35);
        camera.up.set(0, 1, 0);
        setCameraMode('free');
        break;
      case 'bottom':
        camera.position.set(0, -dist * 1.35, 0);
        camera.up.set(0, 0, 1);
        setCameraMode('free');
        break;
      case 'reset':
        camera.position.set(dist * 0.9, dist * 0.85, dist * 1.15);
        camera.up.set(0, 1, 0);
        onResetRotation();
        setCameraMode('isometric');
        break;
    }
    controls.target.set(0, 0, 0);
    controls.update();
    loopRef.current?.invalidate(4);
  };

  const sceneDescId = useId();

  const orbitCameraBy = (dTheta: number, dPhi: number) => {
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!controls || !camera) return;
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += dTheta;
    spherical.phi = Math.max(0.15, Math.min(Math.PI - 0.15, spherical.phi + dPhi));
    offset.setFromSpherical(spherical);
    camera.position.copy(controls.target).add(offset);
    camera.lookAt(controls.target);
    controls.update();
    setCameraMode('free');
    loopRef.current?.invalidate(4);
  };

  const zoomCameraBy = (factor: number) => {
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!controls || !camera) return;
    const offset = camera.position.clone().sub(controls.target);
    const dist = Math.max(70, Math.min(480, offset.length() * factor));
    offset.setLength(dist);
    camera.position.copy(controls.target).add(offset);
    controls.update();
    loopRef.current?.invalidate(4);
  };

  useViewportKeyboard(containerRef, {
    onOrbit: orbitCameraBy,
    onZoom: zoomCameraBy,
    onReset: () => setCameraPreset('reset'),
  });

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="Interactive 3D solid viewport"
      tabIndex={0}
      className={`relative w-full h-full select-none overflow-hidden rounded-[24px] border vd-focus-ring ${
        isDark
          ? 'bg-[#0a0a0c] border-white/10 text-[#f4f4f6]'
          : 'bg-[#f4f5f7] border-black/15 text-[#0d0d10]'
      }`}
    >
      <p id={sceneDescId} className="sr-only">
        3D engineering model viewport ({dimensions.length} by {dimensions.width} by{' '}
        {dimensions.height} mm; rotation X {rotation.x}°, Y {rotation.y}°, Z {rotation.z}°). Focus
        the viewport container and use Arrow keys to orbit, plus or minus to zoom, R to reset, or
        use the camera toolbar buttons.
      </p>
      <canvas
        ref={canvasRef}
        aria-label="Interactive 3D engineering model canvas"
        aria-describedby={sceneDescId}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
      />
      {webglContextLost && (
        <div
          role="alert"
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 text-white text-xs px-4 text-center"
        >
          WebGL 3D context paused by browser — resize pane or reload to restore.
        </div>
      )}

      {/* Top HUD Bar: Title + Camera Presets on left, ViewCube on right */}
      <div className="absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-2 pointer-events-none">
        <div className="flex flex-col items-start gap-2 pointer-events-auto min-w-0">
          <div className="px-3 py-1.5 rounded-full glass-pill flex items-center gap-2 text-[11px] font-semibold tracking-[-0.01em] max-w-full">
            <Box className="w-3.5 h-3.5 opacity-80 shrink-0" />
            <span className="truncate">
              3D Studio<span className="hidden xl:inline"> • First Quadrant</span>
            </span>
          </div>

          {/* Quick Camera Preset & A5 Keyboard/Pointer Camera Bar */}
          <div className="flex flex-col items-start gap-1.5">
            <div
              role="toolbar"
              aria-label="3D Camera controls"
              className="flex items-center flex-wrap gap-0.5 p-1 rounded-full glass-pill shadow-lg"
            >
              <button
                type="button"
                aria-label="Iso — Isometric camera view"
                aria-pressed={cameraMode === 'isometric'}
                onClick={() => setCameraPreset('isometric')}
                title="Isometric View"
                className={`px-2 py-1 text-[11px] font-medium rounded-full flex items-center gap-1 transition-all cursor-pointer vd-focus-ring ${
                  cameraMode === 'isometric'
                    ? 'glass-pill-active font-semibold'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Iso</span>
              </button>

              <button
                type="button"
                aria-label="FV — Direct Front View (VP)"
                aria-pressed={cameraMode === 'front'}
                onClick={() => setCameraPreset('front')}
                title="Direct Front View (VP)"
                className={`px-2 py-1 text-[11px] font-medium rounded-full transition-all cursor-pointer vd-focus-ring ${
                  cameraMode === 'front'
                    ? 'glass-pill-active font-semibold'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                FV
              </button>

              <button
                type="button"
                aria-label="TV — Direct Top View (HP)"
                aria-pressed={cameraMode === 'top'}
                onClick={() => setCameraPreset('top')}
                title="Direct Top View (HP)"
                className={`px-2 py-1 text-[11px] font-medium rounded-full transition-all cursor-pointer vd-focus-ring ${
                  cameraMode === 'top'
                    ? 'glass-pill-active font-semibold'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                TV
              </button>

              <button
                type="button"
                aria-label="LHSV — Direct Left Side View (RPP)"
                aria-pressed={cameraMode === 'side'}
                onClick={() => setCameraPreset('side')}
                title="Direct Left Side View (RPP)"
                className={`px-2 py-1 text-[11px] font-medium rounded-full transition-all cursor-pointer vd-focus-ring ${
                  cameraMode === 'side'
                    ? 'glass-pill-active font-semibold'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                LHSV
              </button>

              <div className="w-[1px] h-3.5 bg-current/20 mx-0.5" />

              <button
                type="button"
                aria-label="Reset — Camera & Orientation"
                onClick={() => setCameraPreset('reset')}
                title="Reset Camera & Orientation"
                className="px-2 py-1 text-[11px] font-medium rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1 transition-all cursor-pointer vd-focus-ring"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Reset</span>
              </button>
            </div>

            <div
              role="toolbar"
              aria-label="3D Camera orbit and zoom controls"
              className="flex items-center gap-0.5 p-1 rounded-full glass-pill shadow-md"
            >
              <button
                type="button"
                aria-label="Orbit camera left"
                onClick={() => orbitCameraBy(-0.25, 0)}
                title="Orbit Left"
                className="p-1 text-[11px] rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer vd-focus-ring"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Orbit camera right"
                onClick={() => orbitCameraBy(0.25, 0)}
                title="Orbit Right"
                className="p-1 text-[11px] rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer vd-focus-ring"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Zoom camera in"
                onClick={() => zoomCameraBy(0.85)}
                title="Zoom In"
                className="p-1 text-[11px] rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer vd-focus-ring"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Zoom camera out"
                onClick={() => zoomCameraBy(1.18)}
                title="Zoom Out"
                className="p-1 text-[11px] rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer vd-focus-ring"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 3D CAD ViewCube (Top Right) */}
        <div className="pointer-events-auto shrink-0 scale-[0.78] sm:scale-90 lg:scale-100 origin-top-right">
          <ViewCube
            cameraMatrix={cameraMatrix}
            onSelectView={(view) => {
              if (view === 'isometric') setCameraPreset('isometric');
              else if (view === 'front') setCameraPreset('front');
              else if (view === 'top') setCameraPreset('top');
              else if (view === 'left') setCameraPreset('left');
              else if (view === 'right') setCameraPreset('right');
              else if (view === 'back') setCameraPreset('back');
              else if (view === 'bottom') setCameraPreset('bottom');
            }}
            theme={theme}
          />
        </div>
      </div>

      {/* Bottom HUD Stack (Non-overlapping flex column) */}
      <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-col items-center gap-2 pointer-events-none">
        {/* Floating Section Cut Control Popover */}
        {sectionCutOpen && (
          <div className="pointer-events-auto w-full max-w-[300px] p-3.5 rounded-2xl glass-card shadow-2xl border border-current/15 animate-panel-pop space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold tracking-tight flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5" />
                Section Cut Plane
              </span>
              <button
                type="button"
                aria-label="Close Section Cut Panel"
                onClick={() => setSectionCutOpen(false)}
                className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer vd-focus-ring"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Axis Selector */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl glass-pill text-[11px] font-semibold">
              {(['off', 'x', 'y', 'z'] as const).map((axis) => (
                <button
                  key={axis}
                  type="button"
                  onClick={() => setSectionAxis(axis)}
                  className={`flex-1 py-1 rounded-lg uppercase transition-all cursor-pointer ${
                    sectionAxis === axis
                      ? 'glass-pill-active'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {axis}
                </button>
              ))}
            </div>

            {sectionAxis !== 'off' && (
              <>
                {/* Flip Direction */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--ink-secondary)]">Flip Normal</span>
                  <button
                    type="button"
                    onClick={() => setSectionFlip((prev) => !prev)}
                    className="px-2.5 py-1 rounded-lg glass-pill text-[10px] font-semibold cursor-pointer"
                  >
                    {sectionFlip ? 'Inverted (-)' : 'Normal (+)'}
                  </button>
                </div>

                {/* Offset Slider + Keyboard-Operable Draggable Plane Handle (`S8-01`) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--ink-secondary)]">Cut Plane Handle</span>
                    <span className="font-semibold tabular-nums">{sectionOffsetPct}%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="section-handle-minus"
                      aria-label="−10% Move cut plane backward"
                      onClick={() => setSectionOffsetPct((v) => Math.max(-100, v - 10))}
                      className="px-2 py-1 rounded-lg glass-pill text-[10px] font-bold cursor-pointer vd-focus-ring"
                    >
                      −10%
                    </button>
                    <input
                      type="range"
                      data-testid="section-handle-slider"
                      aria-label="Cut plane position handle"
                      min="-100"
                      max="100"
                      value={sectionOffsetPct}
                      onChange={(e) => setSectionOffsetPct(Number(e.target.value))}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowLeft' || e.key === '[') {
                          e.preventDefault();
                          setSectionOffsetPct((v) => Math.max(-100, v - 5));
                        } else if (e.key === 'ArrowRight' || e.key === ']') {
                          e.preventDefault();
                          setSectionOffsetPct((v) => Math.min(100, v + 5));
                        }
                      }}
                      className="w-full cad-range"
                    />
                    <button
                      type="button"
                      data-testid="section-handle-plus"
                      aria-label="+10% Move cut plane forward"
                      onClick={() => setSectionOffsetPct((v) => Math.min(100, v + 10))}
                      className="px-2 py-1 rounded-lg glass-pill text-[10px] font-bold cursor-pointer vd-focus-ring"
                    >
                      +10%
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Glass Box Folding Controller Bar */}
        <div className="pointer-events-auto w-full px-3.5 py-2 rounded-[18px] glass-card flex flex-wrap items-center justify-between gap-2.5 shadow-lg">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsUnfoldPlaying(!isUnfoldPlaying)}
              className="px-3 py-1.5 rounded-full glass-pill-active text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
            >
              {isUnfoldPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>{isUnfoldPlaying ? 'Pause' : 'Unfold'}</span>
            </button>

            <div className="hidden lg:flex flex-col">
              <span className="text-xs font-semibold tracking-[-0.01em] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 opacity-75" />
                Glass Box Rotation
              </span>
              <span className="text-[10px] text-[var(--ink-muted)]">
                Unfold HP &amp; RPP into 2D orthographic sheet
              </span>
            </div>
          </div>

          {/* Unfold Progress Slider */}
          <div className="flex items-center gap-2 flex-1 min-w-[140px] max-w-[220px]">
            <span className="text-[10px] font-medium text-[var(--ink-muted)]">3D</span>
            <input
              type="range"
              aria-label="Glass box unfold progress percentage"
              min="0"
              max="100"
              value={displayOptions.unfoldProgress}
              onChange={(e) => {
                setIsUnfoldPlaying(false);
                onUpdateDisplayOptions({
                  ...displayOptions,
                  show3DPlanes: true,
                  unfoldProgress: Number(e.target.value),
                });
              }}
              className="w-full cad-range"
            />
            <span className="text-[10px] font-medium text-[var(--ink-muted)]">2D</span>
            <span className="text-[11px] font-semibold w-9 text-right tabular-nums">
              {displayOptions.unfoldProgress}%
            </span>
          </div>
        </div>

        {/* Bottom Axis + CAD Toolbar + Angle Bar */}
        <div className="pointer-events-auto w-full flex flex-wrap items-center justify-between gap-2">
          {/* Axis Triad & Reference Planes Legend (`S8-01`) */}
          <div className="hidden sm:flex px-2.5 py-1.5 rounded-full glass-pill text-[11px] items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" aria-hidden="true" />
              <span className="font-medium">X</span>
            </div>
            <div className="flex items-center gap-1">
              <span
                className="w-2 h-2 rounded-full bg-emerald-500 inline-block"
                aria-hidden="true"
              />
              <span className="font-medium">Y</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-sky-500 inline-block" aria-hidden="true" />
              <span className="font-medium">Z</span>
            </div>
            {displayOptions.show3DPlanes && (
              <>
                <span className="opacity-30">|</span>
                <span className="text-[10px] font-cad-mono font-bold text-sky-600 dark:text-sky-300">
                  VP
                </span>
                <span className="text-[10px] font-cad-mono font-bold text-emerald-700 dark:text-emerald-300">
                  HP
                </span>
                <span className="text-[10px] font-cad-mono font-bold text-amber-700 dark:text-amber-300">
                  PP
                </span>
              </>
            )}
          </div>

          {/* CAD Studio Toolbar */}
          <div
            role="toolbar"
            aria-label="Viewport display toggles"
            className="flex items-center flex-wrap justify-center gap-1 p-1 rounded-full glass-pill shadow-xl mx-auto"
          >
            <button
              type="button"
              aria-label="Wireframe — Toggle Wireframe"
              aria-pressed={isWireframe}
              onClick={() => setIsWireframe((prev) => !prev)}
              title="Toggle Wireframe"
              className={`px-2.5 py-1 text-[11px] font-medium rounded-full flex items-center gap-1 transition-all cursor-pointer vd-focus-ring ${
                isWireframe
                  ? 'glass-pill-active font-semibold'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Wireframe</span>
            </button>

            <button
              type="button"
              aria-label="X-Ray — Toggle X-Ray Glass"
              aria-pressed={isXRay}
              onClick={() => setIsXRay((prev) => !prev)}
              title="Toggle X-Ray Glass"
              className={`px-2.5 py-1 text-[11px] font-medium rounded-full flex items-center gap-1 transition-all cursor-pointer vd-focus-ring ${
                isXRay
                  ? 'glass-pill-active font-semibold'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">X-Ray</span>
            </button>

            <button
              type="button"
              aria-label="Spin — Auto-Spin 3D Solid"
              aria-pressed={isAutoSpin}
              onClick={() => setIsAutoSpin((prev) => !prev)}
              title="Auto-Spin 3D Solid"
              className={`px-2.5 py-1 text-[11px] font-medium rounded-full flex items-center gap-1 transition-all cursor-pointer vd-focus-ring ${
                isAutoSpin
                  ? 'glass-pill-active font-semibold'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isAutoSpin ? 'animate-spin' : ''}`} />
              <span className="hidden xl:inline">Spin</span>
            </button>

            <button
              type="button"
              aria-label="Explode — Explode Projection Planes"
              aria-pressed={isExploded}
              onClick={() => setIsExploded((prev) => !prev)}
              title="Explode Projection Planes"
              className={`px-2.5 py-1 text-[11px] font-medium rounded-full flex items-center gap-1 transition-all cursor-pointer vd-focus-ring ${
                isExploded
                  ? 'glass-pill-active font-semibold'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Explode</span>
            </button>

            <button
              type="button"
              aria-label="Section — Section Cut Plane"
              aria-pressed={sectionAxis !== 'off' || sectionCutOpen}
              onClick={() => setSectionCutOpen((prev) => !prev)}
              title="Section Cut Plane"
              className={`px-2.5 py-1 text-[11px] font-medium rounded-full flex items-center gap-1 transition-all cursor-pointer vd-focus-ring ${
                sectionAxis !== 'off' || sectionCutOpen
                  ? 'glass-pill-active font-semibold'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Section</span>
            </button>

            <div className="w-[1px] h-3.5 bg-current/20 mx-0.5" />

            <button
              type="button"
              aria-label="Reset ISO — Reset Camera & Isometric View"
              onClick={() => setCameraPreset('reset')}
              title="Reset Camera & Isometric View"
              className="px-2 py-1 text-[11px] font-medium rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1 transition-all cursor-pointer vd-focus-ring"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Reset ISO</span>
            </button>
          </div>

          {/* Real-time Orientation Readout */}
          <div className="px-2.5 py-1.5 rounded-full glass-pill text-[11px] font-cad-mono tabular-nums shrink-0">
            <span className="text-[var(--ink-muted)] hidden sm:inline">Angle: </span>
            <span className="font-semibold">X {rotation.x}°</span>
            <span className="opacity-35 mx-1">•</span>
            <span className="font-semibold">Y {rotation.y}°</span>
            <span className="opacity-35 mx-1">•</span>
            <span className="font-semibold">Z {rotation.z}°</span>
          </div>
        </div>
      </div>
    </div>
  );
};

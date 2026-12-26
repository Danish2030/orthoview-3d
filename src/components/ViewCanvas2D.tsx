import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { SolidDimensions, SolidRotation, ThemeMode } from '../types';
import { acquireSharedAcademicRenderer } from '../render/core/SharedAcademicRenderer';
import { disposeObject3D } from '../utils/threeLifecycle';

interface ViewCanvas2DProps {
  viewType: 'front' | 'top' | 'leftSide' | 'rightSide' | 'isometric';
  geometry: THREE.BufferGeometry;
  dimensions: SolidDimensions;
  rotation: SolidRotation;
  theme: ThemeMode;
  showHiddenLines: boolean;
  showDimensions: boolean;
  showCenterLines: boolean;
  label: string;
  sublabel: string;
  planeName: string;
  quadrant: string;
  dimensionsSummary: string;
  showShadedViews?: boolean;
  onCanvasReady?: (
    type: 'front' | 'top' | 'leftSide' | 'rightSide' | 'isometric',
    canvas: HTMLCanvasElement
  ) => void;
}

export const ViewCanvas2D: React.FC<ViewCanvas2DProps> = ({
  viewType,
  geometry,
  dimensions,
  rotation,
  theme,
  showHiddenLines,
  showDimensions,
  showCenterLines,
  label,
  sublabel,
  planeName,
  quadrant,
  dimensionsSummary,
  showShadedViews = false,
  onCanvasReady,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    if (onCanvasReady) {
      onCanvasReady(viewType, canvas);
    }

    const isDark = theme === 'blueprint';
    const bgColor = isDark ? 0x0b0b0e : 0xfafafb;
    const meshFaceColor = isDark ? 0x15151a : 0xffffff;
    const visibleEdgeColor = isDark ? 0xf4f4f6 : 0x0d0d10;
    const hiddenEdgeColor = isDark ? 0x71717a : 0x9ca3af;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(bgColor);

    // Lighting (enhanced key + fill directional contrast when Lambert Shaded 2D is active)
    const ambientLight = new THREE.AmbientLight(
      0xffffff,
      showShadedViews ? (isDark ? 0.55 : 0.65) : isDark ? 0.9 : 1.0
    );
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(
      0xffffff,
      showShadedViews ? (isDark ? 1.15 : 0.95) : isDark ? 0.4 : 0.2
    );
    dirLight.position.set(60, 120, 95);
    scene.add(dirLight);

    if (showShadedViews) {
      const fillLight = new THREE.DirectionalLight(isDark ? 0x94a3b8 : 0xe2e8f0, 0.45);
      fillLight.position.set(-70, -40, -60);
      scene.add(fillLight);
    }

    // Group for the solid with applied rotation
    const solidGroup = new THREE.Group();
    solidGroup.rotation.set(
      THREE.MathUtils.degToRad(rotation.x),
      THREE.MathUtils.degToRad(rotation.y),
      THREE.MathUtils.degToRad(rotation.z),
      'XYZ'
    );
    scene.add(solidGroup);

    // 1. Solid Mesh (Pure CAD matte fill OR optional Lambert flat-shaded face normals `S8-03`)
    const shadedColor = isDark ? 0x475569 : 0xcbd5e1;
    const meshMaterial = showShadedViews
      ? new THREE.MeshLambertMaterial({
          color: shadedColor,
          flatShading: true,
          polygonOffset: true,
          polygonOffsetFactor: 1.5,
          polygonOffsetUnits: 1.5,
          depthTest: true,
          depthWrite: true,
        })
      : new THREE.MeshStandardMaterial({
          color: meshFaceColor,
          roughness: 0.6,
          metalness: 0.1,
          polygonOffset: true,
          polygonOffsetFactor: 1.5,
          polygonOffsetUnits: 1.5,
          depthTest: true,
          depthWrite: true,
        });
    const solidMesh = new THREE.Mesh(geometry, meshMaterial);
    solidMesh.renderOrder = 0;
    solidGroup.add(solidMesh);

    // 2. Visible Edges (Solid Lines)
    const edgesGeom = new THREE.EdgesGeometry(geometry, 20);
    const visibleLineMat = new THREE.LineBasicMaterial({
      color: visibleEdgeColor,
      linewidth: 2,
      depthTest: true,
      depthWrite: true,
      depthFunc: THREE.LessEqualDepth,
    });
    const visibleEdges = new THREE.LineSegments(edgesGeom, visibleLineMat);
    visibleEdges.renderOrder = 1;
    solidGroup.add(visibleEdges);

    // 3. Hidden Edges (Dashed Lines)
    if (showHiddenLines) {
      const hiddenGeom = edgesGeom.clone();
      const dashedLineMat = new THREE.LineDashedMaterial({
        color: hiddenEdgeColor,
        dashSize: 2.2,
        gapSize: 1.5,
        scale: 1,
        depthTest: true,
        depthWrite: false,
        depthFunc: THREE.GreaterDepth,
      });
      const hiddenEdges = new THREE.LineSegments(hiddenGeom, dashedLineMat);
      hiddenEdges.computeLineDistances();
      hiddenEdges.renderOrder = 2;
      solidGroup.add(hiddenEdges);
    }

    // 4. Center Lines (BIS Type G: Long Dash - Dot - Long Dash)
    if (showCenterLines) {
      const centerMat = new THREE.LineDashedMaterial({
        color: isDark ? 0xef4444 : 0xdc2626,
        dashSize: 6,
        gapSize: 2,
        scale: 1,
      });
      const centerGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -60, 0),
        new THREE.Vector3(0, 60, 0),
        new THREE.Vector3(-60, 0, 0),
        new THREE.Vector3(60, 0, 0),
      ]);
      const centerLines = new THREE.LineSegments(centerGeom, centerMat);
      centerLines.computeLineDistances();
      solidGroup.add(centerLines);
    }

    // Camera setup for Orthographic Views
    const frustumSize = 135;
    const aspect = container.clientWidth / container.clientHeight;
    let camera: THREE.OrthographicCamera;
    const camDistance = 300;

    if (viewType === 'front') {
      camera = new THREE.OrthographicCamera(
        (-frustumSize * aspect) / 2,
        (frustumSize * aspect) / 2,
        frustumSize / 2,
        -frustumSize / 2,
        1,
        1000
      );
      camera.position.set(0, 0, camDistance);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);
    } else if (viewType === 'top') {
      camera = new THREE.OrthographicCamera(
        (-frustumSize * aspect) / 2,
        (frustumSize * aspect) / 2,
        frustumSize / 2,
        -frustumSize / 2,
        1,
        1000
      );
      camera.position.set(0, camDistance, 0);
      camera.up.set(0, 0, -1);
      camera.lookAt(0, 0, 0);
    } else if (viewType === 'leftSide') {
      camera = new THREE.OrthographicCamera(
        (frustumSize * aspect) / 2,
        (-frustumSize * aspect) / 2,
        frustumSize / 2,
        -frustumSize / 2,
        1,
        1000
      );
      camera.position.set(-camDistance, 0, 0);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);
    } else if (viewType === 'rightSide') {
      camera = new THREE.OrthographicCamera(
        (-frustumSize * aspect) / 2,
        (frustumSize * aspect) / 2,
        frustumSize / 2,
        -frustumSize / 2,
        1,
        1000
      );
      camera.position.set(camDistance, 0, 0);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);
    } else {
      const isoFrustum = 160;
      camera = new THREE.OrthographicCamera(
        (-isoFrustum * aspect) / 2,
        (isoFrustum * aspect) / 2,
        isoFrustum / 2,
        -isoFrustum / 2,
        1,
        1200
      );
      camera.position.set(camDistance * 0.72, camDistance * 0.68, camDistance * 0.72);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);
    }

    camera.updateProjectionMatrix();

    const render = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      lease.renderToCanvas2D({
        targetCanvas: canvas,
        scene,
        camera,
        cssWidth: w,
        cssHeight: h,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
        clearColor: bgColor,
        clearAlpha: 1,
        useShadows: false,
      });
    };

    const lease = acquireSharedAcademicRenderer({
      onContextLost: () => {
        // Shared renderer handles preventing default browser blackouts; restore repaints automatically
      },
      onContextRestored: () => {
        render();
      },
    });
    render();

    // Resize handler
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;

      const newAspect = w / h;
      const activeFrustum = viewType === 'isometric' ? 160 : frustumSize;
      if (viewType === 'leftSide') {
        camera.left = (activeFrustum * newAspect) / 2;
        camera.right = (-activeFrustum * newAspect) / 2;
      } else {
        camera.left = (-activeFrustum * newAspect) / 2;
        camera.right = (activeFrustum * newAspect) / 2;
      }
      camera.top = activeFrustum / 2;
      camera.bottom = -activeFrustum / 2;
      camera.updateProjectionMatrix();

      render();
    };

    const resizeObserver = new ResizeObserver(() => handleResize());
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      disposeObject3D(scene, new Set([geometry]));
      lease.release();
    };
  }, [
    viewType,
    geometry,
    dimensions,
    rotation,
    theme,
    showHiddenLines,
    showCenterLines,
    showShadedViews,
    onCanvasReady,
  ]);

  const isDark = theme === 'blueprint';

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden transition-colors duration-200 ${
        isDark ? 'bg-[#0b0b0e] text-[#f4f4f6]' : 'bg-[#fafafb] text-[#0d0d10]'
      }`}
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="absolute inset-0 pointer-events-none opacity-45"
        style={{
          backgroundImage: isDark
            ? `radial-gradient(circle, rgba(255, 255, 255, 0.14) 1px, transparent 1px)`
            : `radial-gradient(circle, rgba(15, 15, 20, 0.14) 1px, transparent 1px)`,
          backgroundSize: '18px 18px',
        }}
      />

      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`${label} (${planeName}) — ${dimensionsSummary}`}
        className="w-full h-full block relative z-0"
      />

      {/* Minimalist View Header Tag */}
      <div className="absolute top-2 left-2.5 right-16 z-10 pointer-events-none flex flex-col gap-0.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] sm:text-[11px] font-semibold tracking-[-0.01em] px-2 sm:px-2.5 py-0.5 rounded-full glass-pill truncate max-w-full">
            {label}
          </span>
          <span
            className={`hidden sm:inline-block text-[10px] font-medium px-2 py-0.5 rounded-full ${
              isDark ? 'bg-white/10 text-zinc-300' : 'bg-black/5 text-slate-700'
            }`}
          >
            {planeName}
          </span>
        </div>
        <span className="hidden sm:block text-[10px] text-[var(--ink-muted)] pl-1 tabular-nums truncate">
          {sublabel} • {dimensionsSummary}
        </span>
      </div>

      {/* Quadrant Indicator tucked Top-Right so X/Y Reference Badges never overlap */}
      {quadrant && (
        <div className="hidden sm:block absolute top-2.5 right-3 pointer-events-none z-10">
          <span className="text-[9px] font-medium tracking-[0.14em] uppercase opacity-40">
            {quadrant}
          </span>
        </div>
      )}

      {/* Clean Monochrome Dimension Callouts */}
      {showDimensions && (
        <div className="hidden sm:flex absolute inset-0 pointer-events-none z-10 items-center justify-center">
          {viewType === 'front' && (
            <>
              <div className="absolute bottom-5 flex items-center gap-1 text-[10px] font-semibold tabular-nums opacity-75">
                <span>◄── L = {dimensions.length} mm ──►</span>
              </div>
              <div className="absolute right-5 flex flex-col items-center gap-1 text-[10px] font-semibold tabular-nums opacity-75 rotate-90">
                <span>◄── H = {dimensions.height} mm ──►</span>
              </div>
            </>
          )}

          {viewType === 'top' && (
            <>
              <div className="absolute bottom-5 flex items-center gap-1 text-[10px] font-semibold tabular-nums opacity-75">
                <span>◄── L = {dimensions.length} mm ──►</span>
              </div>
              <div className="absolute left-5 flex flex-col items-center gap-1 text-[10px] font-semibold tabular-nums opacity-75 -rotate-90">
                <span>◄── W = {dimensions.width} mm ──►</span>
              </div>
            </>
          )}

          {(viewType === 'leftSide' || viewType === 'rightSide') && (
            <>
              <div className="absolute bottom-5 flex items-center gap-1 text-[10px] font-semibold tabular-nums opacity-75">
                <span>◄── W = {dimensions.width} mm ──►</span>
              </div>
              <div className="absolute right-5 flex flex-col items-center gap-1 text-[10px] font-semibold tabular-nums opacity-75 rotate-90">
                <span>◄── H = {dimensions.height} mm ──►</span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Faint Center Crosshair */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-20">
        <div className="w-4 h-[1px] bg-current" />
        <div className="h-4 w-[1px] absolute bg-current" />
      </div>
    </div>
  );
};

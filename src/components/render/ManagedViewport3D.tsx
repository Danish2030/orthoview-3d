import React, { useEffect, useId, useRef, useState } from 'react';
import * as THREE from 'three';
import { Box, ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useViewportKeyboard } from '../../hooks/useViewportKeyboard';
import {
  createRenderHost,
  type RenderHostBuildContext,
  type RenderHostHandle,
} from '../../render/core/RenderHost';
import type { RenderQualityPref } from '../../utils/workspaceSettings';
import type { ViewportRenderMode } from '../pro/ViewportRenderModeControl';

export interface CameraPoseMetres {
  pos: [number, number, number];
  target: [number, number, number];
}

export interface ManagedViewport3DProps {
  hostId: string;
  mode: ViewportRenderMode;
  qualityPref: RenderQualityPref;
  ariaRegionLabel: string;
  ariaCanvasLabel: string;
  toolbarLabel: string;
  sceneDescription: string;
  badgeText: string;
  footerText?: string;
  boundsKey: string;
  homePose: CameraPoseMetres;
  minDistanceM?: number;
  maxDistanceM?: number;
  buildScene: (ctx: RenderHostBuildContext) => void;
  overlayTopLeft?: React.ReactNode;
  onWebGLFallback?: (reason: string) => void;
  testId?: string;
}

/**
 * Shared accessible `RenderHost` canvas container (`A5`, `S3-01`, `S-4`, `S-6`).
 * Handles mount-once WebGL2 lifecycle, live mode/quality switching, camera fitting,
 * keyboard + toolbar camera controls, context loss, and Technical WebGL fallback.
 */
export const ManagedViewport3D: React.FC<ManagedViewport3DProps> = ({
  hostId,
  mode,
  qualityPref,
  ariaRegionLabel,
  ariaCanvasLabel,
  toolbarLabel,
  sceneDescription,
  badgeText,
  footerText = 'Drag or arrow keys to orbit • + / - to zoom • R to reset',
  boundsKey,
  homePose,
  minDistanceM = 1.0,
  maxDistanceM = 80.0,
  buildScene,
  overlayTopLeft,
  onWebGLFallback,
  testId,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hostRef = useRef<RenderHostHandle | null>(null);
  const lastBoundsKeyRef = useRef<string | null>(null);
  const homePoseRef = useRef<CameraPoseMetres>(homePose);
  const onFallbackRef = useRef(onWebGLFallback);
  const initialModeRef = useRef(mode);
  const initialQualityRef = useRef(qualityPref);

  const [contextLost, setContextLost] = useState(false);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const descId = useId();

  useEffect(() => {
    homePoseRef.current = homePose;
  }, [homePose]);

  useEffect(() => {
    onFallbackRef.current = onWebGLFallback;
  }, [onWebGLFallback]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const host = createRenderHost({
      id: hostId,
      container,
      canvas,
      qualityPref: initialQualityRef.current,
      mode: initialModeRef.current,
      fov: 42,
      near: 0.05,
      far: 240,
      onContextLossChange: (lost) => setContextLost(lost),
      onWebGLFallback: (reason) => {
        setFallbackReason(reason);
        onFallbackRef.current?.(reason);
      },
    });
    hostRef.current = host;
    lastBoundsKeyRef.current = null;

    return () => {
      hostRef.current = null;
      host.dispose();
    };
  }, [hostId]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.updateQualityAndMode(qualityPref, mode);
  }, [qualityPref, mode]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.rebuildScene(buildScene);

    if (lastBoundsKeyRef.current !== boundsKey) {
      lastBoundsKeyRef.current = boundsKey;
      const pose = homePoseRef.current;
      host.camera.position.set(...pose.pos);
      host.controls.target.set(...pose.target);
      host.camera.lookAt(host.controls.target);
      host.controls.update();
    }
    host.invalidate(2);
  }, [buildScene, boundsKey, mode, qualityPref]);

  const orbitBy = (dTheta: number, dPhi: number) => {
    const host = hostRef.current;
    if (!host) return;
    const offset = host.camera.position.clone().sub(host.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta += dTheta;
    sph.phi = Math.max(0.18, Math.min(Math.PI * 0.49, sph.phi + dPhi));
    offset.setFromSpherical(sph);
    host.camera.position.copy(host.controls.target).add(offset);
    host.camera.lookAt(host.controls.target);
    host.controls.update();
    host.invalidate(3);
  };

  const zoomBy = (factor: number) => {
    const host = hostRef.current;
    if (!host) return;
    const offset = host.camera.position.clone().sub(host.controls.target);
    const nextDist = Math.max(minDistanceM, Math.min(maxDistanceM, offset.length() * factor));
    offset.setLength(nextDist);
    host.camera.position.copy(host.controls.target).add(offset);
    host.controls.update();
    host.invalidate(3);
  };

  const resetView = () => {
    const host = hostRef.current;
    if (!host) return;
    const pose = homePoseRef.current;
    host.camera.position.set(...pose.pos);
    host.controls.target.set(...pose.target);
    host.camera.lookAt(host.controls.target);
    host.controls.update();
    host.invalidate(2);
  };

  useViewportKeyboard(containerRef, {
    onOrbit: orbitBy,
    onZoom: zoomBy,
    onReset: resetView,
  });

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      role="region"
      aria-label={ariaRegionLabel}
      tabIndex={0}
      className="w-full h-full min-h-0 relative overflow-hidden vd-focus-ring"
    >
      <p id={descId} className="sr-only">
        {sceneDescription}
      </p>
      <canvas
        ref={canvasRef}
        aria-label={ariaCanvasLabel}
        aria-describedby={descId}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
      />
      {fallbackReason && (
        <div
          role="status"
          data-testid="webgl-fallback-notice"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[var(--surface-canvas)]/95 text-[var(--ink-primary)] text-xs px-6 text-center gap-2"
        >
          <span className="font-semibold">2D Technical Fallback Active</span>
          <span className="text-[var(--ink-muted)] max-w-sm">{fallbackReason}</span>
        </div>
      )}
      {contextLost && !fallbackReason && (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 text-white text-xs px-4 text-center"
        >
          3D WebGL context paused by browser — resize or reload to restore.
        </div>
      )}
      {overlayTopLeft && (
        <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5 pointer-events-auto">
          {overlayTopLeft}
        </div>
      )}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <div className="px-3 py-1.5 rounded-full glass-pill text-[11px] font-medium flex items-center gap-1.5">
          <Box className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{badgeText}</span>
        </div>
      </div>
      <div className="absolute bottom-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="hidden sm:block px-3 py-1 rounded-full glass-pill text-[10px] font-cad-mono text-[var(--ink-secondary)]">
          {footerText}
        </div>
        <div
          role="toolbar"
          aria-label={toolbarLabel}
          className="pointer-events-auto ml-auto flex items-center gap-0.5 p-1 rounded-full glass-pill"
        >
          <button
            type="button"
            aria-label="Orbit left"
            onClick={() => orbitBy(-0.25, 0)}
            className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Orbit right"
            onClick={() => orbitBy(0.25, 0)}
            className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => zoomBy(0.85)}
            className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => zoomBy(1.18)}
            className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Reset camera"
            onClick={resetView}
            className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};

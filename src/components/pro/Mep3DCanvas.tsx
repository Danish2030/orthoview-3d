import React, { useCallback, useMemo } from 'react';
import * as THREE from 'three';
import type { MepNode, ProRoom } from '../../types/pro';
import type { RenderHostBuildContext } from '../../render/core/RenderHost';
import { createStudioLighting } from '../../render/lighting/StudioLighting';
import { mmBoundsToM, mmToM } from '../../render/core/units';
import { buildFloorPlanGeometry } from '../../utils/floorPlanGeometry';
import { buildMepScene } from '../../render/scenes/mepScene';
import type { RenderQualityPref } from '../../utils/workspaceSettings';
import type { ViewportRenderMode } from './ViewportRenderModeControl';
import { ManagedViewport3D } from '../render/ManagedViewport3D';

export interface Mep3DCanvasProps {
  rooms: ProRoom[];
  mepNodes: MepNode[];
  floorHeightMm: number;
  showElec: boolean;
  showPlumb: boolean;
  showHvac: boolean;
  isDark: boolean;
  mode?: ViewportRenderMode;
  qualityPref?: RenderQualityPref;
  onWebGLFallback?: (reason: string) => void;
}

export const Mep3DCanvas: React.FC<Mep3DCanvasProps> = ({
  rooms,
  mepNodes,
  floorHeightMm,
  showElec,
  showPlumb,
  showHvac,
  isDark,
  mode = 'technical',
  qualityPref = 'auto',
  onWebGLFallback,
}) => {
  const geomBounds = useMemo(() => {
    const geom = buildFloorPlanGeometry(rooms, floorHeightMm);
    return mmBoundsToM(geom, 4000);
  }, [rooms, floorHeightMm]);

  const ceilingHM = mmToM(Math.max(2400, floorHeightMm));
  const homePose = useMemo(
    () => ({
      pos: [
        geomBounds.centerXM + geomBounds.spanMaxM * 0.78,
        ceilingHM * 1.45,
        geomBounds.centerYM + geomBounds.spanMaxM * 0.85,
      ] as [number, number, number],
      target: [geomBounds.centerXM, ceilingHM * 0.45, geomBounds.centerYM] as [
        number,
        number,
        number,
      ],
    }),
    [geomBounds, ceilingHM]
  );

  const boundsKey = `${rooms.length}:${geomBounds.spanXM.toFixed(2)}:${geomBounds.spanYM.toFixed(2)}`;

  const buildScene = useCallback(
    ({ scene, renderer, tracker, quality, mode: activeMode }: RenderHostBuildContext) => {
      scene.background = new THREE.Color(isDark ? 0x09090b : 0xf4f6f9);

      const built = buildMepScene({
        rooms,
        mepNodes,
        floorHeightMm,
        showElec,
        showPlumb,
        showHvac,
        mode: activeMode,
        isDark,
        tracker,
      });
      scene.add(built.group);

      createStudioLighting(scene, renderer, tracker, {
        mode: activeMode,
        isDark,
        centerX: built.centerM[0],
        centerZ: built.centerM[2],
        spanMaxM: built.spanMaxM,
        heightM: built.heightM,
        shadowsEnabled: quality.shadowsEnabled,
        shadowMapSize: quality.shadowMapSize === 2048 ? 2048 : 1024,
      });
    },
    [rooms, mepNodes, floorHeightMm, showElec, showPlumb, showHvac, isDark]
  );

  return (
    <ManagedViewport3D
      hostId="mep-3d"
      testId="mep-3d-viewport"
      mode={mode}
      qualityPref={qualityPref}
      ariaRegionLabel="Interactive 3D MEP services viewport"
      ariaCanvasLabel="Interactive 3D MEP services canvas"
      toolbarLabel="MEP 3D camera controls"
      sceneDescription={`Interactive 3D MEP piping, electrical conduit, and HVAC ductwork inside translucent walls (${mepNodes.length} service points). Focus viewport and use Arrow keys to orbit, plus or minus to zoom, or R to reset.`}
      badgeText="3D MEP · Translucent Shell"
      footerText="Amber: Electrical · Cyan: Plumbing · Purple: HVAC"
      boundsKey={boundsKey}
      homePose={homePose}
      minDistanceM={1.5}
      maxDistanceM={45}
      buildScene={buildScene}
      onWebGLFallback={onWebGLFallback}
      overlayTopLeft={
        <div
          className="px-2.5 py-1 rounded-full glass-pill text-[10px] font-cad-mono flex items-center gap-2.5"
          aria-label="MEP discipline legend"
        >
          {showElec && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-yellow-400" aria-hidden="true" />
              E-LITE
            </span>
          )}
          {showPlumb && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-cyan-500" aria-hidden="true" />
              P-PIPE
            </span>
          )}
          {showHvac && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-purple-500" aria-hidden="true" />
              M-HVAC
            </span>
          )}
        </div>
      }
    />
  );
};

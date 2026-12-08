import React, { useCallback, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { PlanometricParams } from '../types';
import type { RenderHostBuildContext } from '../render/core/RenderHost';
import { createStudioLighting } from '../render/lighting/StudioLighting';
import {
  buildPlanometricDioramaScene,
  computeIsometricCameraPose,
  computePlanometricCameraPose,
  PLANOMETRIC_UNIT_TO_M,
} from '../render/scenes/planometricDioramaScene';
import type { ViewportRenderMode } from './pro/ViewportRenderModeControl';
import { ManagedViewport3D } from './render/ManagedViewport3D';

export interface Planometric3DCanvasProps {
  params: PlanometricParams;
  isDark: boolean;
  presentationMode: boolean;
  initialMode?: ViewportRenderMode;
}

export const Planometric3DCanvas: React.FC<Planometric3DCanvasProps> = ({
  params,
  isDark,
  presentationMode,
  initialMode = 'realistic',
}) => {
  const [renderMode, setRenderMode] = useState<ViewportRenderMode>(
    presentationMode ? 'realistic' : initialMode
  );
  const [cameraPreset, setCameraPreset] = useState<'isometric' | 'planometric'>('isometric');

  const baseW = Math.max(1.2, (params.baseX || 100) * PLANOMETRIC_UNIT_TO_M);
  const baseD = Math.max(1.2, (params.baseY || 50) * PLANOMETRIC_UNIT_TO_M);
  const maxZ = Math.max(1.2, ...params.blocks.map((b) => (b.dz || 10) * PLANOMETRIC_UNIT_TO_M));
  const spanMaxM = Math.max(baseW, baseD, maxZ * 1.4, 2.5);
  const centerM: [number, number, number] = useMemo(
    () => [baseW * 0.5, maxZ * 0.42, baseD * 0.5],
    [baseW, maxZ, baseD]
  );

  const homePose = useMemo(
    () =>
      cameraPreset === 'isometric'
        ? computeIsometricCameraPose(centerM, spanMaxM)
        : computePlanometricCameraPose(centerM, spanMaxM),
    [cameraPreset, centerM, spanMaxM]
  );

  const boundsKey = `${params.baseX}:${params.baseY}:${params.blocks.length}:${cameraPreset}:${presentationMode}`;

  const buildScene = useCallback(
    ({ scene, renderer, tracker, quality, mode: activeMode }: RenderHostBuildContext) => {
      if (presentationMode) {
        scene.background = new THREE.Color(isDark ? 0x090b10 : 0xf8fafc);
      } else {
        scene.background = new THREE.Color(isDark ? 0x0b0b0e : 0xf1f5f9);
      }

      const built = buildPlanometricDioramaScene({
        params,
        mode: presentationMode ? 'realistic' : activeMode,
        tier: quality.tier,
        isDark,
        presentationMode,
        anisotropy: quality.textureAnisotropy,
        tracker,
      });
      scene.add(built.group);

      createStudioLighting(scene, renderer, tracker, {
        mode: presentationMode ? 'realistic' : activeMode,
        isDark,
        centerX: built.centerM[0],
        centerZ: built.centerM[2],
        spanMaxM: built.spanMaxM + 1.5,
        heightM: built.maxHeightM + 1.2,
        shadowsEnabled: quality.shadowsEnabled,
        shadowMapSize: quality.shadowMapSize === 2048 ? 2048 : 1024,
      });
    },
    [params, isDark, presentationMode]
  );

  return (
    <ManagedViewport3D
      hostId="planometric-3d"
      testId="planometric-3d-viewport"
      mode={presentationMode ? 'realistic' : renderMode}
      qualityPref="auto"
      ariaRegionLabel="Planometric 3D textured diorama viewport"
      ariaCanvasLabel="Interactive Planometric 3D textured room diorama canvas"
      toolbarLabel="Planometric 3D camera controls"
      sceneDescription={`Planometric 3D diorama (${params.baseX} × ${params.baseY} mm base, ${params.blocks.length} textured blocks, ${cameraPreset === 'isometric' ? 'true 35.26° isometric' : '45° planometric'} camera). Focus viewport and press Arrow keys to orbit, plus/minus to zoom, or R to reset.`}
      badgeText={
        presentationMode
          ? 'Presentation Render'
          : renderMode === 'realistic'
            ? '3D Textured Diorama'
            : renderMode === 'shaded'
              ? 'Shaded Clay'
              : 'Technical Line'
      }
      footerText={`${cameraPreset === 'isometric' ? 'True Isometric (35.26°)' : 'Planometric 45°'} · Drag or Arrow keys`}
      boundsKey={boundsKey}
      homePose={homePose}
      minDistanceM={1.8}
      maxDistanceM={35}
      buildScene={buildScene}
      overlayTopLeft={
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="p-0.5 rounded-full glass-pill flex items-center gap-0.5 text-[10px] font-semibold">
            <button
              type="button"
              data-testid="planometric-cam-iso"
              aria-pressed={cameraPreset === 'isometric'}
              onClick={() => setCameraPreset('isometric')}
              className={`px-2.5 py-1 rounded-full cursor-pointer ${
                cameraPreset === 'isometric' ? 'glass-pill-active' : 'opacity-70 hover:opacity-100'
              }`}
            >
              Isometric (35.3°)
            </button>
            <button
              type="button"
              data-testid="planometric-cam-plan"
              aria-pressed={cameraPreset === 'planometric'}
              onClick={() => setCameraPreset('planometric')}
              className={`px-2.5 py-1 rounded-full cursor-pointer ${
                cameraPreset === 'planometric'
                  ? 'glass-pill-active'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              Planometric 45°
            </button>
          </div>
          {!presentationMode && (
            <div className="p-0.5 rounded-full glass-pill flex items-center gap-0.5 text-[10px] font-semibold">
              {(['technical', 'shaded', 'realistic'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  data-testid={`planometric-render-${m}`}
                  aria-pressed={renderMode === m}
                  onClick={() => setRenderMode(m)}
                  className={`px-2 py-1 rounded-full capitalize cursor-pointer ${
                    renderMode === m ? 'glass-pill-active' : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
        </div>
      }
    />
  );
};

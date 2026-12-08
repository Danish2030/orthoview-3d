import React, { useCallback, useMemo } from 'react';
import * as THREE from 'three';
import type { ProProjectState } from '../../types/pro';
import type { RenderHostBuildContext } from '../../render/core/RenderHost';
import { createStudioLighting } from '../../render/lighting/StudioLighting';
import { createSunSkyRig } from '../../render/lighting/sunSky';
import {
  buildSiteVolumeScene,
  computeSiteEnvelope3DMetrics,
} from '../../render/scenes/siteVolumeScene';
import type { RenderQualityPref } from '../../utils/workspaceSettings';
import { ManagedViewport3D } from '../render/ManagedViewport3D';
import type { ViewportRenderMode } from './ViewportRenderModeControl';

export interface Site3DCanvasProps {
  project: ProProjectState;
  isDark: boolean;
  accentHex: string;
  mode?: ViewportRenderMode;
  qualityPref?: RenderQualityPref;
  onWebGLFallback?: (reason: string) => void;
}

const MODE_LABELS: Record<ViewportRenderMode, string> = {
  technical: 'Technical 3D',
  shaded: 'Shaded 3D',
  realistic: 'Realistic 3D',
};

export const Site3DCanvas: React.FC<Site3DCanvasProps> = ({
  project,
  isDark,
  accentHex,
  mode = 'technical',
  qualityPref = 'auto',
  onWebGLFallback,
}) => {
  const env = useMemo(() => computeSiteEnvelope3DMetrics(project), [project]);
  const spanM = Math.max(env.plotWidthM, env.plotDepthM, 10);

  const homePose = useMemo(
    () => ({
      pos: [
        env.plotWidthM * 0.5 + spanM * 0.78,
        Math.max(8, env.envelopeHeightM * 1.45),
        -spanM * 0.72,
      ] as [number, number, number],
      target: [
        env.plotWidthM * 0.5,
        Math.max(1.8, env.envelopeHeightM * 0.42),
        env.plotDepthM * 0.45,
      ] as [number, number, number],
    }),
    [env.plotWidthM, env.plotDepthM, env.envelopeHeightM, spanM]
  );

  const boundsKey = `${env.plotWidthM.toFixed(2)}:${env.plotDepthM.toFixed(2)}:${env.envelopeHeightM.toFixed(2)}`;

  const buildScene = useCallback(
    ({ scene, renderer, tracker, quality, mode: activeMode }: RenderHostBuildContext) => {
      scene.background = new THREE.Color(isDark ? 0x09090b : 0xeff6ff);

      const safeTier = quality.tier === 'technical-only' ? 'low' : quality.tier;
      const built = buildSiteVolumeScene({
        scene,
        project,
        mode: activeMode,
        tier: safeTier,
        isDark,
        accentHex,
        anisotropy: quality.textureAnisotropy,
        tracker,
      });

      const heightMax = Math.max(
        4,
        built.envelopeMetrics.envelopeHeightM,
        built.envelopeMetrics.buildingHeightM
      );

      if (activeMode === 'realistic') {
        createSunSkyRig(scene, renderer, tracker, {
          centerX: env.plotWidthM * 0.5,
          centerZ: env.plotDepthM * 0.5,
          spanMaxM: spanM + 4,
          heightM: heightMax,
          tier: safeTier,
          shadowsEnabled: quality.shadowsEnabled,
          shadowMapSize: quality.shadowMapSize,
          solarConfig: project.render?.time,
        });
      } else {
        createStudioLighting(scene, renderer, tracker, {
          mode: activeMode,
          isDark,
          centerX: env.plotWidthM * 0.5,
          centerZ: env.plotDepthM * 0.5,
          spanMaxM: spanM + 4,
          heightM: heightMax,
          shadowsEnabled: quality.shadowsEnabled,
          shadowMapSize: quality.shadowMapSize,
        });
      }
    },
    [project, isDark, accentHex, env.plotWidthM, env.plotDepthM, spanM]
  );

  return (
    <ManagedViewport3D
      hostId="site-3d"
      mode={mode}
      qualityPref={qualityPref}
      ariaRegionLabel="Site Plan 3D Setback Envelope Viewport"
      ariaCanvasLabel="Interactive 3D Site Plot, Setback Volume Envelope, Road & Sun Shadow Viewport"
      toolbarLabel="Site 3D camera controls"
      sceneDescription={`Plot ${env.plotWidthM.toFixed(1)} m × ${env.plotDepthM.toFixed(1)} m with ${project.sitePlot.proposedFloors}-storey allowable setback envelope and sun shadows`}
      badgeText={`Site Envelope • ${MODE_LABELS[mode]}`}
      boundsKey={boundsKey}
      homePose={homePose}
      minDistanceM={4.0}
      maxDistanceM={120.0}
      buildScene={buildScene}
      onWebGLFallback={onWebGLFallback}
      testId="site-3d-canvas"
      overlayTopLeft={
        <div className="px-2.5 py-1 rounded-full glass-pill text-[10px] font-cad-mono font-bold shadow-sm border border-current/15">
          {env.fitsSetbackEnvelope ? 'Within Setback Volume' : 'Building Exceeds Setback Envelope'}
        </div>
      }
    />
  );
};

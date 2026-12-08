import React, { useCallback, useMemo } from 'react';
import * as THREE from 'three';
import type { StaircaseConfig, StairRailingStyle, StairTreadMaterial } from '../../types/pro';
import { createStudioLighting } from '../../render/lighting/StudioLighting';
import { buildStaircaseScene } from '../../render/scenes/staircaseScene';
import { mmToM } from '../../render/core/units';
import type { RenderHostBuildContext } from '../../render/core/RenderHost';
import type { RenderQualityPref } from '../../utils/workspaceSettings';
import type { ViewportRenderMode } from './ViewportRenderModeControl';
import { ManagedViewport3D } from '../render/ManagedViewport3D';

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
  mode?: ViewportRenderMode;
  qualityPref?: RenderQualityPref;
  treadMaterial?: StairTreadMaterial;
  railingStyle?: StairRailingStyle;
  onWebGLFallback?: (reason: string) => void;
}

const MODE_LABELS: Record<ViewportRenderMode, string> = {
  technical: 'Technical 3D',
  shaded: 'Shaded 3D',
  realistic: 'Realistic 3D',
};

export const Staircase3DCanvas: React.FC<Staircase3DCanvasProps> = ({
  stair,
  calc,
  isDark,
  accentHex,
  handrailH,
  mode = 'technical',
  qualityPref = 'auto',
  treadMaterial = 'stone',
  railingStyle = 'steel',
  onWebGLFallback,
}) => {
  const lenM = mmToM(calc.totalStaircaseLength);
  const widM = mmToM(calc.totalStaircaseWidth);
  const flHM = mmToM(stair.floorHeightMm);

  const homePose = useMemo(
    () => ({
      pos: [lenM / 2 + 3.8, flHM + 2.5, widM / 2 + 4.1] as [number, number, number],
      target: [lenM / 2, flHM / 2, widM / 2] as [number, number, number],
    }),
    [lenM, widM, flHM]
  );

  const boundsKey = `${stair.type}:${calc.totalStaircaseLength}:${calc.totalStaircaseWidth}:${stair.floorHeightMm}`;

  const buildScene = useCallback(
    ({ scene, renderer, tracker, quality, mode: activeMode }: RenderHostBuildContext) => {
      scene.background = new THREE.Color(isDark ? 0x09090b : 0xf4f6f9);

      const built = buildStaircaseScene({
        stair,
        calc,
        mode: activeMode,
        tier: quality.tier,
        isDark,
        accentHex,
        handrailH,
        treadMaterial,
        railingStyle,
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
    [stair, calc, isDark, accentHex, handrailH, treadMaterial, railingStyle]
  );

  return (
    <ManagedViewport3D
      hostId="staircase-3d"
      testId="staircase-3d-viewport"
      mode={mode}
      qualityPref={qualityPref}
      ariaRegionLabel="Interactive 3D staircase viewport"
      ariaCanvasLabel="Interactive 3D staircase canvas"
      toolbarLabel="Staircase 3D camera controls"
      sceneDescription={`Interactive 3D staircase model (${stair.type}, ${calc.totalRisers} risers, ${treadMaterial} treads, ${railingStyle} balustrade) in ${MODE_LABELS[mode]} mode. Focus viewport and press Arrow keys to orbit, plus or minus to zoom, or R to reset.`}
      badgeText={`${MODE_LABELS[mode]} · ${treadMaterial}`}
      footerText={`Drag or arrow keys to orbit • ${stair.type.toUpperCase()} · ${railingStyle} rail`}
      boundsKey={boundsKey}
      homePose={homePose}
      minDistanceM={1.2}
      maxDistanceM={25}
      buildScene={buildScene}
      onWebGLFallback={onWebGLFallback}
    />
  );
};

import React, { useCallback, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Eye } from 'lucide-react';
import type { ColumnGridConfig } from '../../types/pro';
import type { RenderHostBuildContext } from '../../render/core/RenderHost';
import { createStudioLighting } from '../../render/lighting/StudioLighting';
import { buildColumnGridScene } from '../../render/scenes/columnGridScene';
import { mmToM } from '../../render/core/units';
import type { RenderQualityPref } from '../../utils/workspaceSettings';
import type { ViewportRenderMode } from './ViewportRenderModeControl';
import { ManagedViewport3D } from '../render/ManagedViewport3D';

export interface ColumnGrid3DCanvasProps {
  grid: ColumnGridConfig;
  plinthSegments: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  colHeightM: number;
  selectedColId?: string;
  totalXSpanMm: number;
  totalYSpanMm: number;
  isDark: boolean;
  accentHex: string;
  mode?: ViewportRenderMode;
  qualityPref?: RenderQualityPref;
  onWebGLFallback?: (reason: string) => void;
}

export const ColumnGrid3DCanvas: React.FC<ColumnGrid3DCanvasProps> = ({
  grid,
  plinthSegments,
  colHeightM,
  selectedColId,
  totalXSpanMm,
  totalYSpanMm,
  isDark,
  accentHex,
  mode = 'technical',
  qualityPref = 'auto',
  onWebGLFallback,
}) => {
  const [xrayMode, setXrayMode] = useState(true);

  const spanXM = Math.max(3, mmToM(totalXSpanMm));
  const spanZM = Math.max(3, mmToM(totalYSpanMm));
  const spanMaxM = Math.max(spanXM, spanZM, colHeightM);

  const homePose = useMemo(
    () => ({
      pos: [spanXM * 0.5 + spanMaxM * 0.9, colHeightM * 0.85, spanZM * 0.5 + spanMaxM * 0.95] as [
        number,
        number,
        number,
      ],
      target: [spanXM * 0.5, colHeightM * 0.25, spanZM * 0.5] as [number, number, number],
    }),
    [spanXM, spanZM, spanMaxM, colHeightM]
  );

  const boundsKey = `${grid.columns.length}:${totalXSpanMm}:${totalYSpanMm}:${colHeightM}`;

  const buildScene = useCallback(
    ({ scene, renderer, tracker, quality, mode: activeMode }: RenderHostBuildContext) => {
      scene.background = new THREE.Color(isDark ? 0x09090b : 0xf4f6f9);

      const built = buildColumnGridScene({
        grid,
        plinthSegments,
        colHeightM,
        selectedColId,
        xrayMode,
        mode: activeMode,
        tier: quality.tier,
        isDark,
        accentHex,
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
    [grid, plinthSegments, colHeightM, selectedColId, xrayMode, isDark, accentHex]
  );

  return (
    <ManagedViewport3D
      hostId="column-grid-3d"
      testId="column-grid-3d-viewport"
      mode={mode}
      qualityPref={qualityPref}
      ariaRegionLabel="Interactive 3D RCC column grid and rebar viewport"
      ariaCanvasLabel="Interactive 3D RCC column grid canvas"
      toolbarLabel="Column Grid 3D camera controls"
      sceneDescription={`Interactive 3D structural grid (${grid.columns.length} columns, footings, plinth beams, and Fe500 reinforcement inside 40 mm concrete cover). Focus viewport and use Arrow keys to orbit, plus or minus to zoom, or R to reset.`}
      badgeText={xrayMode ? 'X-Ray Rebar' : 'Solid RCC'}
      footerText={`${grid.columns.length} columns · Fe500 Rebar & 40 mm cover · Ground at Y=0`}
      boundsKey={boundsKey}
      homePose={homePose}
      minDistanceM={1.5}
      maxDistanceM={45}
      buildScene={buildScene}
      onWebGLFallback={onWebGLFallback}
      overlayTopLeft={
        <button
          type="button"
          data-testid="column-xray-toggle"
          aria-pressed={xrayMode}
          onClick={() => setXrayMode((prev) => !prev)}
          className={`px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer vd-focus-ring ${
            xrayMode
              ? 'bg-[var(--accent-hex)] text-[var(--accent-on)]'
              : 'glass-pill hover:opacity-100'
          }`}
        >
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{xrayMode ? 'X-Ray Rebar: On' : 'X-Ray Rebar: Off'}</span>
        </button>
      }
    />
  );
};

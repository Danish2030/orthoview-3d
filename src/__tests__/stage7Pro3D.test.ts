import * as THREE from 'three';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { StaircaseCalcMetrics } from '../components/pro/Staircase3DCanvas';
import { ResourceTracker } from '../render/core/ResourceTracker';
import { mmToM } from '../render/core/units';
import {
  COLUMN_CLEAR_COVER_MM,
  buildColumnGridScene,
  computeColumnRebarLayout,
} from '../render/scenes/columnGridScene';
import {
  buildElevationSection3DScene,
  computeElevationProjectionFrame,
  createSectionClipPlane,
} from '../render/scenes/elevationSectionRender';
import { buildMepScene, declutterMepLabels } from '../render/scenes/mepScene';
import {
  buildSiteVolumeScene,
  computeSiteFootprintTransform,
} from '../render/scenes/siteVolumeScene';
import {
  MAX_BALUSTER_SPACING_M,
  buildStaircaseScene,
  generateBalusterSegmentPositions,
} from '../render/scenes/staircaseScene';
import { DEFAULT_PRO_PROJECT, sanitizeProProject } from '../types/pro';
import { CURRENT_STORAGE_SCHEMA_VERSION } from '../utils/storage';
import { computeBuildingMetrics } from '../utils/proMetrics';

function makeStairCalc(type: 'dog-legged' | 'l-shaped' | 'open-well'): StaircaseCalcMetrics {
  const floorHeightMm = 3000;
  const riserMm = 165;
  const treadMm = 260;
  const flightWidthMm = 1050;
  const landingWidthMm = 1050;
  const totalRisers = Math.round(floorHeightMm / riserMm);
  const actualRiser = floorHeightMm / totalRisers;
  const risersFlight1 = type === 'open-well' ? 7 : Math.ceil(totalRisers / 2);
  const risersMid = type === 'open-well' ? 4 : 0;
  const risersFlight2 = totalRisers - risersFlight1 - risersMid;
  const treadsFlight1 = Math.max(1, risersFlight1 - 1);
  const treadsMid = type === 'open-well' ? Math.max(1, risersMid - 1) : 0;
  const treadsFlight2 = Math.max(1, risersFlight2 - 1);
  const goingFlight1 = treadsFlight1 * treadMm;
  const goingMid = treadsMid * treadMm;
  const goingFlight2 = treadsFlight2 * treadMm;
  const wellGap = type === 'open-well' ? Math.max(600, goingMid + 150) : 120;
  const totalStaircaseLength =
    type === 'dog-legged'
      ? Math.max(goingFlight1, goingFlight2) + landingWidthMm
      : type === 'l-shaped'
        ? goingFlight1 + landingWidthMm
        : Math.max(goingFlight1, goingFlight2) + landingWidthMm * 2;
  const totalStaircaseWidth =
    type === 'dog-legged'
      ? flightWidthMm * 2 + wellGap
      : type === 'l-shaped'
        ? flightWidthMm + landingWidthMm + goingFlight2
        : flightWidthMm * 2 + wellGap;
  return {
    totalRisers,
    actualRiser,
    risersFlight1,
    risersMid,
    risersFlight2,
    treadsFlight1,
    treadsMid,
    treadsFlight2,
    goingFlight1,
    goingMid,
    goingFlight2,
    wellGap,
    totalStaircaseLength,
    totalStaircaseWidth,
    comfortMetric: 2 * actualRiser + treadMm,
    comfortPass: true,
    pitchDeg: (Math.atan2(actualRiser, treadMm) * 180) / Math.PI,
    headroomMm: 2200,
    headroomPass: true,
    midLandingHeight: risersFlight1 * actualRiser,
    secondLandingHeight: (risersFlight1 + risersMid) * actualRiser,
  };
}

describe('Stage 7: Structural, MEP, Site & Rendered Elevations/Sections (S7-01..S7-05)', () => {
  it('S7-01: enforces <= 100 mm baluster spacing, nosings, continuous handrails & stone/tile/timber/glass finishes', () => {
    const seg = generateBalusterSegmentPositions(
      new THREE.Vector3(0, 0.9, 0),
      new THREE.Vector3(2.35, 2.4, 0)
    );
    expect(seg.actualSpacingM).toBeLessThanOrEqual(MAX_BALUSTER_SPACING_M + 1e-6);
    expect(seg.positions.length).toBeGreaterThanOrEqual(22);

    const tracker = new ResourceTracker();
    for (const type of ['dog-legged', 'l-shaped', 'open-well'] as const) {
      const calc = makeStairCalc(type);
      const res = buildStaircaseScene({
        stair: { ...DEFAULT_PRO_PROJECT.staircase, type },
        calc,
        mode: 'realistic',
        tier: 'medium',
        isDark: false,
        accentHex: '#0284c7',
        handrailH: 900,
        treadMaterial: 'timber',
        railingStyle: 'glass',
        tracker,
      });

      expect(res.maxBalusterSpacingM).toBeLessThanOrEqual(0.101);
      expect(res.nosingCount).toBeGreaterThanOrEqual(calc.treadsFlight1 + calc.treadsFlight2);
      expect(res.railSegmentCount).toBeGreaterThan(2);

      const glassMesh = res.group.getObjectByName('StairGlassBalustrade') as THREE.Mesh | undefined;
      expect(glassMesh).toBeDefined();
      expect((glassMesh!.material as THREE.Material).transparent).toBe(true);
      expect((glassMesh!.material as THREE.Material).depthWrite).toBe(false);
    }

    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);
  });

  it('S7-02: matches Column Grid Fe500 rebar counts, 40 mm cover, stirrup spacing & X-Ray depth ordering', () => {
    const tracker = new ResourceTracker();
    const baseCol = DEFAULT_PRO_PROJECT.columnGrid.columns[0];
    const col8 = { ...baseCol, mainBarsCount: 8, stirrupSpacingMm: 150 };
    const col10 = { ...baseCol, id: 'col-10', mainBarsCount: 10, stirrupSpacingMm: 125 };

    const layout8 = computeColumnRebarLayout(col8, 4.5, COLUMN_CLEAR_COVER_MM);
    expect(layout8.mainBarPositionsM).toHaveLength(8);
    expect(layout8.clearCoverM).toBeCloseTo(0.04, 5);
    expect(layout8.stirrupCount).toBe(Math.ceil((4.5 * 1000) / 150));

    const maxAllowedX = layout8.widthM * 0.5 - layout8.clearCoverM;
    const maxAllowedZ = layout8.depthM * 0.5 - layout8.clearCoverM;
    for (const pos of layout8.mainBarPositionsM) {
      expect(Math.abs(pos.xM)).toBeLessThan(maxAllowedX);
      expect(Math.abs(pos.zM)).toBeLessThan(maxAllowedZ);
    }

    const layout10 = computeColumnRebarLayout(col10, 4.5);
    expect(layout10.mainBarPositionsM).toHaveLength(10);

    const xrayScene = buildColumnGridScene({
      grid: { ...DEFAULT_PRO_PROJECT.columnGrid, columns: [col8, col10] },
      plinthSegments: [{ x1: col8.x, y1: col8.y, x2: col8.x + 3600, y2: col8.y }],
      colHeightM: 4.5,
      xrayMode: true,
      mode: 'shaded',
      tier: 'medium',
      isDark: false,
      accentHex: '#0284c7',
      tracker,
    });

    expect(xrayScene.totalMainBars).toBe(18);
    const shafts = xrayScene.group.getObjectByName('ColumnConcreteShafts') as THREE.Mesh;
    const rebar = xrayScene.group.getObjectByName('ColumnMainRebar') as THREE.Mesh;
    expect((shafts.material as THREE.Material).transparent).toBe(true);
    expect((shafts.material as THREE.Material).depthWrite).toBe(false);
    expect(shafts.renderOrder).toBe(2);
    expect(rebar.renderOrder).toBe(1);

    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);
  });

  it('S7-03: declutters clustered 2D MEP labels with zero overlap & builds ordered translucent walls in 3D', () => {
    const clusteredNodes = [
      {
        id: 'n1',
        roomId: 'r1',
        type: 'light' as const,
        discipline: 'electrical' as const,
        x: 2000,
        y: 2000,
        tag: 'LT-1',
      },
      {
        id: 'n2',
        roomId: 'r1',
        type: 'switch' as const,
        discipline: 'electrical' as const,
        x: 2020,
        y: 2010,
        tag: 'SW-1',
      },
      {
        id: 'n3',
        roomId: 'r1',
        type: 'ac' as const,
        discipline: 'hvac' as const,
        x: 2040,
        y: 2000,
        tag: 'AC-1',
      },
      {
        id: 'n4',
        roomId: 'r1',
        type: 'tap' as const,
        discipline: 'plumbing' as const,
        x: 2010,
        y: 2030,
        tag: 'TAP-1',
      },
    ];
    const placed = declutterMepLabels(clusteredNodes);
    const coords = Object.values(placed);
    expect(coords).toHaveLength(4);
    for (let i = 0; i < coords.length; i++) {
      for (let j = i + 1; j < coords.length; j++) {
        const dist = Math.hypot(coords[i].xMm - coords[j].xMm, coords[i].yMm - coords[j].yMm);
        expect(dist).toBeGreaterThan(150);
      }
    }

    const tracker = new ResourceTracker();
    const mep = buildMepScene({
      rooms: DEFAULT_PRO_PROJECT.rooms,
      mepNodes: DEFAULT_PRO_PROJECT.mepNodes,
      floorHeightMm: DEFAULT_PRO_PROJECT.buildingLevels.floorHeightMm,
      showElec: true,
      showPlumb: true,
      showHvac: true,
      mode: 'shaded',
      isDark: false,
      tracker,
    });
    expect(mep.elecRunCount).toBeGreaterThan(0);
    expect(mep.plumbRunCount).toBeGreaterThan(0);
    expect(mep.hvacRunCount).toBeGreaterThan(0);

    const walls = mep.group.getObjectByName('MepTranslucentWalls') as THREE.Mesh;
    const elec = mep.group.getObjectByName('MepElectricalRuns') as THREE.Mesh;
    expect((walls.material as THREE.Material).depthWrite).toBe(false);
    expect(walls.renderOrder).toBeGreaterThan(elec.renderOrder);

    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);
  });

  it('S7-04: maps Site 2D plotted rooms from computeBuildingMetrics and builds translucent 3D setback volume', () => {
    const metrics = computeBuildingMetrics(DEFAULT_PRO_PROJECT);
    const transform = computeSiteFootprintTransform(DEFAULT_PRO_PROJECT, metrics);
    expect(transform.fitsSetbackEnvelope).toBe(metrics.footprintFitsSetbackEnvelope);
    expect(transform.plottedRooms).toHaveLength(DEFAULT_PRO_PROJECT.rooms.length);

    // Oversized setbacks force footprint violation deterministically
    const tightSite = {
      ...DEFAULT_PRO_PROJECT,
      sitePlot: {
        ...DEFAULT_PRO_PROJECT.sitePlot,
        plotWidthMm: 9000,
        setbackLeftMm: 2000,
        setbackRightMm: 2000,
      },
    };
    const tightMetrics = computeBuildingMetrics(tightSite);
    const tightTransform = computeSiteFootprintTransform(tightSite, tightMetrics);
    expect(tightTransform.fitsSetbackEnvelope).toBe(false);
    expect(tightTransform.drawnMinXMm).toBeLessThan(tightTransform.envelopeMinXMm);

    const tracker = new ResourceTracker();
    const scene = new THREE.Scene();
    const built = buildSiteVolumeScene({
      scene,
      project: DEFAULT_PRO_PROJECT,
      mode: 'realistic',
      tier: 'medium',
      isDark: false,
      accentHex: '#0284c7',
      anisotropy: 4,
      tracker,
    });

    expect(built.envelopeMesh).not.toBeNull();
    expect((built.envelopeMesh!.material as THREE.Material).transparent).toBe(true);
    expect((built.envelopeMesh!.material as THREE.Material).depthWrite).toBe(false);
    expect(built.floorCountRendered).toBe(metrics.numFloors);

    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);
  });

  it('S7-05: frames ortho elevation 1:1 with metrics and creates stencil-capped hatched Section A-A', () => {
    const metrics = computeBuildingMetrics(DEFAULT_PRO_PROJECT);
    const frontFrame = computeElevationProjectionFrame('front', metrics, 1.6, 1);
    const sideFrame = computeElevationProjectionFrame('side', metrics, 1.6, 1);

    expect(frontFrame.spanMm).toBe(metrics.maxX - metrics.minX);
    expect(sideFrame.spanMm).toBe(metrics.maxY - metrics.minY);
    expect(frontFrame.totalHeightM).toBeCloseTo(mmToM(metrics.totalHeightAboveGlMm), 4);
    expect(frontFrame.top).toBeGreaterThan(0);
    expect(frontFrame.bottom).toBeCloseTo(-frontFrame.top, 6);
    expect(frontFrame.camPos[1] + frontFrame.bottom).toBeLessThanOrEqual(0);
    expect(frontFrame.camPos[1] + frontFrame.top).toBeGreaterThanOrEqual(frontFrame.totalHeightM);
    expect(frontFrame.camPos[2]).toBeGreaterThan(10);
    expect(sideFrame.camPos[0]).toBeGreaterThan(10);

    expect(createSectionClipPlane('front')).toBeNull();
    expect(createSectionClipPlane('section')).not.toBeNull();

    const tracker = new ResourceTracker();
    const scene = new THREE.Scene();
    const builtSec = buildElevationSection3DScene({
      scene,
      project: DEFAULT_PRO_PROJECT,
      viewMode: 'section',
      mode: 'realistic',
      tier: 'medium',
      isDark: false,
      anisotropy: 4,
      tracker,
    });

    expect(builtSec.clipPlane).not.toBeNull();
    expect(builtSec.stencilSolidCount).toBeGreaterThan(2);
    expect(builtSec.stencilCapMesh).not.toBeNull();
    const capMat = builtSec.stencilCapMesh!.material as THREE.MeshStandardMaterial;
    expect(capMat.stencilWrite).toBe(true);
    expect(capMat.stencilFunc).toBe(THREE.NotEqualStencilFunc);
    expect(capMat.stencilZPass).toBe(THREE.ZeroStencilOp);
    expect(builtSec.hatchTexture?.wrapS).toBe(THREE.RepeatWrapping);

    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);
  });

  it('A10: preserves valid render.staircase finishes while keeping schema v1 and legacy fixtures compatible', () => {
    expect(CURRENT_STORAGE_SCHEMA_VERSION).toBe(1);
    const sanitized = sanitizeProProject({
      ...DEFAULT_PRO_PROJECT,
      render: {
        ...DEFAULT_PRO_PROJECT.render,
        staircase: { treadMaterial: 'timber', railingStyle: 'glass' },
      },
      futureStage7Unknown: { ok: true },
    });
    expect(sanitized.render?.staircase).toEqual({
      treadMaterial: 'timber',
      railingStyle: 'glass',
    });
    expect(sanitized._preservedUnknown).toEqual({ futureStage7Unknown: { ok: true } });

    const invalid = sanitizeProProject({
      ...DEFAULT_PRO_PROJECT,
      render: {
        staircase: {
          treadMaterial: 'invalid' as 'stone',
          railingStyle: 'invalid' as 'steel',
        },
      },
    });
    expect(invalid.render?.staircase).toBeUndefined();

    const fixturesDir = path.resolve(process.cwd(), 'tests/fixtures/legacy');
    for (const file of ['v4.1.4.json', 'v4.1.5.json', '03aa5a2.json']) {
      const payload = JSON.parse(fs.readFileSync(path.join(fixturesDir, file), 'utf8'));
      const migrated = sanitizeProProject(payload.proProject ?? payload);
      expect(migrated.rooms.length).toBeGreaterThan(0);
    }
  });
});

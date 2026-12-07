import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ResourceTracker } from '../render/core/ResourceTracker';
import { computeFittedShadowParams, createSunSkyRig } from '../render/lighting/sunSky';
import { buildBuildingScene } from '../render/scenes/buildingScene';
import { buildSiteScene, computeSiteLayout, createMulberry32 } from '../render/scenes/siteScene';
import { DEFAULT_PRO_PROJECT, sanitizeProProject, type ProRoom } from '../types/pro';

describe('Stage 5: Exterior Realism — Sun/Sky, Roofs, Chajjas, Site Context & Additive Schema', () => {
  it('fits shadow frustum and normalBias strictly in metres to prevent acne & peter-panning (S5-02, A12)', () => {
    const small = computeFittedShadowParams(8, 3, 1024);
    const large = computeFittedShadowParams(24, 9, 2048);

    expect(small.frustumHalf).toBeGreaterThanOrEqual(4.5);
    expect(large.frustumHalf).toBeGreaterThan(small.frustumHalf);
    expect(small.bias).toBeLessThan(0);
    expect(small.normalBias).toBeGreaterThanOrEqual(0.008);
    expect(small.normalBias).toBeLessThanOrEqual(0.032);
    expect(large.far).toBeGreaterThan(small.far);
  });

  it('creates Physical Sky on Medium/High day, lightweight fallback on Low/Night, and disposes cleanly', () => {
    const tracker = new ResourceTracker();
    const scene = new THREE.Scene();

    const highDay = createSunSkyRig(scene, null, tracker, {
      centerX: 4,
      centerZ: 3,
      spanMaxM: 14,
      heightM: 4,
      tier: 'high',
      shadowsEnabled: true,
      shadowMapSize: 2048,
      solarConfig: { dateISO: '2026-03-21', minutes: 630, latitude: 8.5, longitude: 76.9 },
    });
    expect(highDay.skyMesh).not.toBeNull();
    expect(highDay.sunLight.intensity).toBeGreaterThan(1.0);
    expect(highDay.sunLight.castShadow).toBe(true);
    expect(highDay.moonLight.intensity).toBe(0);
    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);

    const lowDay = createSunSkyRig(new THREE.Scene(), null, tracker, {
      centerX: 4,
      centerZ: 3,
      spanMaxM: 14,
      heightM: 4,
      tier: 'low',
      shadowsEnabled: false,
      shadowMapSize: 1024,
      solarConfig: { preset: 'day' },
    });
    expect(lowDay.skyMesh).toBeNull();
    tracker.disposeAll();

    const highNight = createSunSkyRig(new THREE.Scene(), null, tracker, {
      centerX: 4,
      centerZ: 3,
      spanMaxM: 14,
      heightM: 4,
      tier: 'high',
      shadowsEnabled: true,
      shadowMapSize: 2048,
      solarConfig: { preset: 'night' },
    });
    expect(highNight.skyMesh).toBeNull();
    expect(highNight.sunLight.intensity).toBe(0);
    expect(highNight.sunLight.castShadow).toBe(false);
    expect(highNight.moonLight.intensity).toBeGreaterThan(0);
    expect(highNight.mood.nightEmissiveFactor).toBe(1);
    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);
  });

  it('builds Flat/Mono/Gable roofs, chajjas, balcony railings & capped night emissive glass in Realistic only', () => {
    const roomsWithBalcony: ProRoom[] = [
      ...DEFAULT_PRO_PROJECT.rooms,
      {
        id: 'room-balcony-test',
        name: 'Front Balcony',
        x: 0,
        y: 8000,
        width: 3500,
        depth: 1500,
        wallExtMm: 230,
        wallIntMm: 115,
        doors: [],
        windows: [],
      },
    ];

    for (const [roofType, expectedMeshName] of [
      ['flat', 'MergedRoofFlatParapet'],
      ['mono', 'MergedRoofMonoPitch'],
      ['gable', 'MergedRoofGable'],
    ] as const) {
      const tracker = new ResourceTracker();
      const scene = new THREE.Scene();
      const res = buildBuildingScene({
        scene,
        rooms: roomsWithBalcony,
        floorHeightMm: 3000,
        isDark: false,
        showWalls: true,
        showDoors: true,
        mode: 'realistic',
        anisotropy: 4,
        tier: 'high',
        exteriorConfig: { roofType, showChajjas: true, showBalcony: true },
        nightEmissiveFactor: 1.0,
        tracker,
      });

      const names: string[] = [];
      res.group.traverse((obj) => {
        if (obj.name) names.push(obj.name);
      });
      expect(names).toContain(expectedMeshName);
      expect(names).toContain('MergedWindowChajjas');
      expect(names).toContain('MergedBalconyRailings');
      expect(res.roofPeakHeightM).toBeGreaterThan(res.wallHeightM);

      // Verify night emissive intensity stays below HDR bloom threshold (1.0) per A9
      const glassMesh = res.group.getObjectByName('MergedOpeningGlass') as THREE.Mesh | undefined;
      expect(glassMesh).toBeDefined();
      const glassMat = glassMesh!.material as THREE.MeshStandardMaterial;
      expect(glassMat.emissiveIntensity).toBeGreaterThan(0.5);
      expect(glassMat.emissiveIntensity).toBeLessThanOrEqual(0.85);

      tracker.disposeAll();
      expect(tracker.getTotalCount()).toBe(0);
    }

    // Technical cutaway keeps open top (zero roof/chajja meshes)
    const techTracker = new ResourceTracker();
    const techRes = buildBuildingScene({
      scene: new THREE.Scene(),
      rooms: roomsWithBalcony,
      floorHeightMm: 3000,
      isDark: true,
      showWalls: true,
      showDoors: true,
      mode: 'technical',
      anisotropy: 1,
      tier: 'low',
      tracker: techTracker,
    });
    expect(techRes.group.getObjectByName('MergedRoofFlatParapet')).toBeUndefined();
    expect(techRes.group.getObjectByName('MergedWindowChajjas')).toBeUndefined();
    techTracker.disposeAll();
  });

  it('builds deterministic site context with InstancedMesh trees, tier scaling, and reduced-motion sway stop (S5-04, S5-05)', () => {
    const boundsM = {
      minXM: 0,
      maxXM: 8.5,
      minYM: 0,
      maxYM: 7.5,
      centerXM: 4.25,
      centerYM: 3.75,
      spanXM: 8.5,
      spanYM: 7.5,
      spanMaxM: 8.5,
    };

    // Deterministic mulberry32 PRNG produces identical sequences for the same seed
    const rngA = createMulberry32(4205);
    const rngB = createMulberry32(4205);
    expect([rngA(), rngA(), rngA()]).toEqual([rngB(), rngB(), rngB()]);

    const layoutLow = computeSiteLayout(boundsM, DEFAULT_PRO_PROJECT.sitePlot, 'low');
    const layoutHigh = computeSiteLayout(boundsM, DEFAULT_PRO_PROJECT.sitePlot, 'high');
    expect(layoutLow.treePlacements.length).toBeLessThanOrEqual(layoutHigh.treePlacements.length);

    // Every tree lies strictly outside the building footprint
    for (const t of layoutHigh.treePlacements) {
      const insideBuilding =
        t.x >= boundsM.minXM - 1.0 &&
        t.x <= boundsM.maxXM + 1.0 &&
        t.z >= boundsM.minYM - 1.0 &&
        t.z <= boundsM.maxYM + 1.0;
      expect(insideBuilding).toBe(false);
    }

    const tracker = new ResourceTracker();
    const scene = new THREE.Scene();
    const builtHigh = buildSiteScene({
      scene,
      boundsM,
      sitePlot: DEFAULT_PRO_PROJECT.sitePlot,
      tier: 'high',
      anisotropy: 4,
      tracker,
      exteriorConfig: {
        showNeighbours: true,
        neighbourHeightMm: 7500,
        showTrees: true,
        treeSeed: 4205,
      },
      reducedMotion: false,
    });

    expect(builtHigh.instancedTreeMeshCount).toBeLessThanOrEqual(4);
    expect(builtHigh.group.getObjectByName('SiteGrassTerrain')).toBeDefined();
    expect(builtHigh.group.getObjectByName('MergedCompoundWall')).toBeDefined();
    expect(builtHigh.group.getObjectByName('MergedCompoundGate')).toBeDefined();
    expect(builtHigh.group.getObjectByName('SiteAbuttingRoad')).toBeDefined();
    expect(builtHigh.group.getObjectByName('SiteSidewalkAndDriveway')).toBeDefined();
    expect(builtHigh.group.getObjectByName('MergedNeighbourMassing')).toBeDefined();
    expect(builtHigh.windSwayEnabled).toBe(true);
    expect(builtHigh.updateWindSway(1.5)).toBe(true);
    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);

    // prefers-reduced-motion disables sway cleanly
    const rmBuilt = buildSiteScene({
      scene: new THREE.Scene(),
      boundsM,
      sitePlot: DEFAULT_PRO_PROJECT.sitePlot,
      tier: 'high',
      anisotropy: 4,
      tracker,
      reducedMotion: true,
    });
    expect(rmBuilt.windSwayEnabled).toBe(false);
    expect(rmBuilt.updateWindSway(1.5)).toBe(false);
    tracker.disposeAll();
  });

  it('sanitizes additive Stage 5 render.time & render.exterior cleanly while preserving legacy fixtures (A10)', () => {
    const raw = {
      ...DEFAULT_PRO_PROJECT,
      render: {
        materials: { 'exterior-wall': 'brick-clay' },
        time: {
          dateISO: '2026-06-21',
          minutes: 1035,
          latitude: 40.7128,
          longitude: -74.006,
          preset: 'golden',
        },
        exterior: {
          roofType: 'gable',
          showSiteContext: true,
          showChajjas: true,
          showBalcony: true,
          showNeighbours: true,
          neighbourHeightMm: 999999, // clamped to 15000
          showTrees: true,
          treeSeed: 12345,
        },
      },
      futureUnknownStage5Field: { preserved: true },
    };

    const clean = sanitizeProProject(raw);
    expect(clean.render?.materials?.['exterior-wall']).toBe('brick-clay');
    expect(clean.render?.time?.preset).toBe('golden');
    expect(clean.render?.time?.minutes).toBe(1035);
    expect(clean.render?.exterior?.roofType).toBe('gable');
    expect(clean.render?.exterior?.neighbourHeightMm).toBe(15000);
    expect(clean.render?.exterior?.treeSeed).toBe(12345);
    expect(clean._preservedUnknown).toEqual({ futureUnknownStage5Field: { preserved: true } });

    // Confirm all 3 committed legacy fixtures still sanitize cleanly with zero regressions
    const fixturesDir = path.resolve(process.cwd(), 'tests/fixtures/legacy');
    for (const file of ['v4.1.4.json', 'v4.1.5.json', '03aa5a2.json']) {
      const payload = JSON.parse(fs.readFileSync(path.join(fixturesDir, file), 'utf8'));
      const migrated = sanitizeProProject(payload.proProject ?? payload);
      expect(migrated.rooms.length).toBeGreaterThan(0);
    }
  });
});

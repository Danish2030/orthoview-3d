import { describe, expect, it, vi, afterEach } from 'vitest';
import * as THREE from 'three';
import {
  MM_TO_M,
  M_TO_MM,
  mmToM,
  mToMm,
  mmTupleToM,
  mmSpanToM,
  mmBoundsToM,
  DEFAULT_EXPOSURE,
  DEFAULT_TONE_MAPPING_PRESET,
  clampExposure,
  applyRendererColorManagement,
  resolveQualityConfig,
  ResourceTracker,
  attachContextLossHandlers,
  hasCameraConverged,
  type WebGLCapabilitiesProbe,
} from '../render/core';
import { SafeGTAOPass } from '../render/post/SafeGTAOPass';
import { buildBuildingScene } from '../render/scenes/buildingScene';
import { DEFAULT_PRO_PROJECT } from '../types/pro';

const FULL_CAPS: WebGLCapabilitiesProbe = {
  webgl2Supported: true,
  supportsFloatColorBuffer: true,
  maxTextureSize: 8192,
  isMobileViewport: false,
  deviceMemoryGb: 16,
  hardwareConcurrency: 8,
};

describe('Stage 3 Render Core Foundation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('S-7 / A12: converts mm project coordinates accurately into metres at the scene boundary', () => {
    expect(MM_TO_M).toBe(0.001);
    expect(M_TO_MM).toBe(1000);
    expect(mmToM(3000)).toBeCloseTo(3.0, 6);
    expect(mToMm(4.25)).toBeCloseTo(4250, 6);
    expect(mmToM(Number.NaN)).toBe(0);
    expect(mToMm(Number.POSITIVE_INFINITY)).toBe(0);
    expect(mmTupleToM(1500, 3000, -250)).toEqual([1.5, 3.0, -0.25]);
    expect(mmSpanToM(1200, 4000)).toBeCloseTo(4.0, 6);

    const bounds = mmBoundsToM({ minX: 0, maxX: 8000, minY: 1000, maxY: 7000 });
    expect(bounds.spanXM).toBeCloseTo(8.0, 6);
    expect(bounds.spanYM).toBeCloseTo(6.0, 6);
    expect(bounds.centerXM).toBeCloseTo(4.0, 6);
    expect(bounds.centerYM).toBeCloseTo(4.0, 6);
    expect(bounds.spanMaxM).toBeCloseTo(8.0, 6);
  });

  it('A7: enforces ACESFilmicToneMapping default, SRGBColorSpace, and bounded exposure', () => {
    expect(DEFAULT_TONE_MAPPING_PRESET).toBe('aces');
    expect(DEFAULT_EXPOSURE).toBe(1.0);
    expect(clampExposure(0.05)).toBe(0.25);
    expect(clampExposure(9)).toBe(2.5);
    expect(clampExposure(Number.NaN)).toBe(DEFAULT_EXPOSURE);

    const mockRenderer = {
      outputColorSpace: THREE.NoColorSpace,
      toneMapping: THREE.NoToneMapping,
      toneMappingExposure: 0,
    } as unknown as THREE.WebGLRenderer;

    applyRendererColorManagement(mockRenderer);
    expect(THREE.ColorManagement.enabled).toBe(true);
    expect(mockRenderer.outputColorSpace).toBe(THREE.SRGBColorSpace);
    expect(mockRenderer.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(mockRenderer.toneMappingExposure).toBe(1.0);

    applyRendererColorManagement(mockRenderer, { toneMapping: 'agx', exposure: 1.25 });
    expect(mockRenderer.toneMapping).toBe(THREE.AgXToneMapping);
    expect(mockRenderer.toneMappingExposure).toBe(1.25);
  });

  it('A8 / A9 / A15: QualityManager resolves tiers, float fallbacks, MSAA vs SMAA, and WebGL2 unavailability', () => {
    const highCfg = resolveQualityConfig('auto', FULL_CAPS);
    expect(highCfg.tier).toBe('high');
    expect(highCfg.useComposer).toBe(true);
    expect(highCfg.useSmaa).toBe(true);
    expect(highCfg.antialiasDirect).toBe(false);
    expect(highCfg.useGtao).toBe(true);
    expect(highCfg.useBloom).toBe(false);
    expect(highCfg.renderTargetType).toBe(THREE.HalfFloatType);

    const lowCfg = resolveQualityConfig('low', FULL_CAPS);
    expect(lowCfg.tier).toBe('low');
    expect(lowCfg.useComposer).toBe(false);
    expect(lowCfg.useSmaa).toBe(false);
    expect(lowCfg.antialiasDirect).toBe(true);

    const noFloatCfg = resolveQualityConfig('high', {
      ...FULL_CAPS,
      supportsFloatColorBuffer: false,
    });
    expect(noFloatCfg.renderTargetType).toBe(THREE.UnsignedByteType);
    expect(noFloatCfg.useGtao).toBe(false);

    const mobileAutoCfg = resolveQualityConfig('auto', {
      ...FULL_CAPS,
      isMobileViewport: true,
    });
    expect(mobileAutoCfg.tier).toBe('low');

    const noWebgl2Cfg = resolveQualityConfig('high', {
      ...FULL_CAPS,
      webgl2Supported: false,
    });
    expect(noWebgl2Cfg.tier).toBe('technical-only');
    expect(noWebgl2Cfg.technicalOnlyFallback).toBe(true);
    expect(noWebgl2Cfg.fallbackReason).toMatch(/WebGL2/i);
  });

  it('S-6: ResourceTracker tracks and disposes geometries, materials, textures, and targets cleanly', () => {
    const tracker = new ResourceTracker();
    const geom = new THREE.BoxGeometry(1, 1, 1);
    const sharedGeom = new THREE.BoxGeometry(1, 1, 1);
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const mat = new THREE.MeshStandardMaterial({ map: tex });
    const rt = new THREE.WebGLRenderTarget(16, 16);

    const geomSpy = vi.spyOn(geom, 'dispose');
    const sharedSpy = vi.spyOn(sharedGeom, 'dispose');
    const texSpy = vi.spyOn(tex, 'dispose');
    const matSpy = vi.spyOn(mat, 'dispose');
    const rtSpy = vi.spyOn(rt, 'dispose');

    const group = new THREE.Group();
    group.add(new THREE.Mesh(geom, mat));
    group.add(new THREE.Mesh(sharedGeom, mat));

    tracker.trackObject3D(group, new Set([sharedGeom]));
    tracker.trackRenderTarget(rt);

    expect(tracker.getCounts()).toEqual({
      geometries: 1,
      materials: 1,
      textures: 1,
      renderTargets: 1,
      disposables: 0,
    });

    tracker.disposeAll();
    expect(geomSpy).toHaveBeenCalledTimes(1);
    expect(sharedSpy).toHaveBeenCalledTimes(0);
    expect(texSpy).toHaveBeenCalledTimes(1);
    expect(matSpy).toHaveBeenCalledTimes(1);
    expect(rtSpy).toHaveBeenCalledTimes(1);
    expect(tracker.getTotalCount()).toBe(0);
    sharedGeom.dispose();
  });

  it('S-6: SafeGTAOPass sets defines.PERSPECTIVE_CAMERA correctly and disposes every owned shader & texture', () => {
    const scene = new THREE.Scene();
    const perspCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    const orthoCam = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);

    const passPersp = new SafeGTAOPass(scene, perspCam, 64, 64);
    expect(passPersp.gtaoMaterial.defines.PERSPECTIVE_CAMERA).toBe(1);

    const gtaoMatSpy = vi.spyOn(passPersp.gtaoMaterial, 'dispose');
    const blendMatSpy = vi.spyOn(passPersp.blendMaterial, 'dispose');
    const pdMatSpy = vi.spyOn(passPersp.pdMaterial, 'dispose');
    const copyMatSpy = vi.spyOn(passPersp.copyMaterial, 'dispose');
    const depthMatSpy = vi.spyOn(passPersp.depthRenderMaterial, 'dispose');
    const normMatSpy = vi.spyOn(passPersp.normalMaterial, 'dispose');
    const depthTexSpy = vi.spyOn(passPersp.depthTexture, 'dispose');

    passPersp.dispose();
    expect(gtaoMatSpy).toHaveBeenCalledTimes(1);
    expect(blendMatSpy).toHaveBeenCalledTimes(1);
    expect(pdMatSpy).toHaveBeenCalledTimes(1);
    expect(copyMatSpy).toHaveBeenCalledTimes(1);
    expect(depthMatSpy).toHaveBeenCalledTimes(1);
    expect(normMatSpy).toHaveBeenCalledTimes(1);
    expect(depthTexSpy).toHaveBeenCalledTimes(1);

    const passOrtho = new SafeGTAOPass(scene, orthoCam, 64, 64);
    expect(passOrtho.gtaoMaterial.defines.PERSPECTIVE_CAMERA).toBe(0);
    passOrtho.dispose();
  });

  it('S-4: scale-normalized RenderLoop convergence behaves consistently across 0.15 m and 25 m scales', () => {
    const targetSmall = new THREE.Vector3(0, 0, 0);
    const smallPosA = new THREE.Vector3(0.15, 0.12, 0.15);
    const smallPosConverged = new THREE.Vector3(0.150002, 0.12, 0.15);
    const smallPosMoving = new THREE.Vector3(0.155, 0.12, 0.15);
    const forward = new THREE.Vector3(0, 0, -1);

    expect(
      hasCameraConverged(smallPosA, smallPosConverged, targetSmall, targetSmall, forward, forward)
    ).toBe(true);
    expect(
      hasCameraConverged(smallPosA, smallPosMoving, targetSmall, targetSmall, forward, forward)
    ).toBe(false);

    const targetBig = new THREE.Vector3(5, 1, 5);
    const bigPosA = new THREE.Vector3(25, 18, 25);
    const bigPosConverged = new THREE.Vector3(25.0005, 18, 25);
    const bigPosMoving = new THREE.Vector3(25.25, 18, 25);
    expect(
      hasCameraConverged(bigPosA, bigPosConverged, targetBig, targetBig, forward, forward)
    ).toBe(true);
    expect(hasCameraConverged(bigPosA, bigPosMoving, targetBig, targetBig, forward, forward)).toBe(
      false
    );
  });

  it('S-5 / S-7: buildingScene converts mm -> m and merges static geometry buckets within <= 80 draw calls', () => {
    const tracker = new ResourceTracker();
    const scene = new THREE.Scene();

    const built = buildBuildingScene({
      scene,
      rooms: DEFAULT_PRO_PROJECT.rooms,
      floorHeightMm: DEFAULT_PRO_PROJECT.buildingLevels.floorHeightMm ?? 3000,
      isDark: false,
      showWalls: true,
      showDoors: true,
      mode: 'technical',
      anisotropy: 2,
      tracker,
    });

    expect(built.wallHeightM).toBeCloseTo(3.0, 5);
    expect(built.mergedPartCount).toBeGreaterThanOrEqual(4);
    expect(built.mergedPartCount).toBeLessThanOrEqual(12);

    // Count actual renderable leaf objects (Meshes + LineSegments) in scene graph
    let renderableCount = 0;
    const box = new THREE.Box3();
    built.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        renderableCount += 1;
      }
    });
    box.setFromObject(built.group);

    expect(renderableCount).toBeLessThanOrEqual(80);
    // Metres bounding box (~10-20 m rather than ~10,000-20,000 mm)
    const size = box.getSize(new THREE.Vector3());
    expect(size.y).toBeCloseTo(3.1, 1);
    expect(size.x).toBeLessThan(100);
    expect(size.z).toBeLessThan(100);

    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);
  });

  it('A15: attachContextLossHandlers prevents default blackout and forwards lost/restored lifecycle callbacks', () => {
    const canvas = document.createElement('canvas');
    const onLost = vi.fn();
    const onRestored = vi.fn();
    const detach = attachContextLossHandlers(canvas, { onLost, onRestored });

    const lostEvt = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(lostEvt);
    expect(lostEvt.defaultPrevented).toBe(true);
    expect(onLost).toHaveBeenCalledTimes(1);

    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(onRestored).toHaveBeenCalledTimes(1);

    detach();
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(onRestored).toHaveBeenCalledTimes(1);
  });
});

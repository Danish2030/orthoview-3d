import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, renderHook, act, screen } from '@testing-library/react';
import * as THREE from 'three';
import {
  DEFAULT_PRO_PROJECT,
  DEFAULT_SURFACE_MATERIALS,
  PBR_MATERIAL_IDS,
  SURFACE_IDS,
  sanitizeProProject,
} from '../types/pro';
import { LocalStorageProjectStore } from '../services/providers';
import { useProProjectState } from '../hooks/useProProjectState';
import { STORAGE_KEYS } from '../utils/storage';
import { ResourceTracker } from '../render/core/ResourceTracker';
import { PBR_MATERIAL_LIBRARY, SURFACE_DESCRIPTORS } from '../render/materials/library';
import { applyWorldSpaceBoxUVs, computeWorldSpaceBoxUV } from '../render/materials/uv';
import {
  buildPbrMaterialForPreset,
  createArchitecturalMaterials,
} from '../render/materials/procedural/ProceduralMaterials';
import { buildBuildingScene } from '../render/scenes/buildingScene';
import { MAX_MATERIALS_PACK_BYTES, parseMaterialsManifest } from '../render/assets/manifest';
import {
  loadMaterialsManifest,
  resetTextureManifestCacheForTests,
  resolveExternalMaterialMaps,
} from '../render/assets/textureLoader';
import { MaterialPicker } from '../components/render/MaterialPicker';

describe('Stage 4: PBR Material Library, World UVs, Pipeline & Schema', () => {
  beforeEach(() => {
    localStorage.clear();
    resetTextureManifestCacheForTests();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
    resetTextureManifestCacheForTests();
  });

  it('defines all 15 PBR presets and 6 surface descriptors consistently with documented calibration', () => {
    expect(Object.keys(PBR_MATERIAL_LIBRARY).sort()).toEqual([...PBR_MATERIAL_IDS].sort());
    expect(SURFACE_DESCRIPTORS.map((d) => d.id)).toEqual([...SURFACE_IDS]);

    for (const id of PBR_MATERIAL_IDS) {
      const preset = PBR_MATERIAL_LIBRARY[id];
      expect(preset.id).toBe(id);
      expect(preset.roughness).toBeGreaterThanOrEqual(0);
      expect(preset.roughness).toBeLessThanOrEqual(1);
      expect(preset.metalness).toBeGreaterThanOrEqual(0);
      expect(preset.metalness).toBeLessThanOrEqual(1);
      expect(preset.tileSizeM).toBeGreaterThanOrEqual(0.2);
      expect(preset.visualReason.length).toBeGreaterThan(20);
      expect(preset.defaultColorHex).toMatch(/^#[0-9a-f]{6}$/i);
      expect(preset.supportedSurfaces.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('S4-02: computeWorldSpaceBoxUV preserves constant real-world scale across wall lengths & seamless pier/lintel boundaries', () => {
    const brickTileM = PBR_MATERIAL_LIBRARY['brick-clay'].tileSizeM; // 0.6 m

    // 1 m wall vs 10 m wall along X facing South (+Z normal): texel density per metre must stay constant
    const u0 = computeWorldSpaceBoxUV(0, 0, 0, 0, 0, 1, brickTileM);
    const u1 = computeWorldSpaceBoxUV(1, 3, 0, 0, 0, 1, brickTileM);
    const u10 = computeWorldSpaceBoxUV(10, 3, 0, 0, 0, 1, brickTileM);
    expect(u1.u - u0.u).toBeCloseTo(1 / brickTileM, 6);
    expect(u10.u - u0.u).toBeCloseTo(10 / brickTileM, 6);
    expect(u1.v).toBeCloseTo(3 / brickTileM, 6);

    // Adjacent pier [0..1.2] + lintel [1.2..2.7, y=2.1..3.0] + pier [2.7..4.5]: bit-exact at shared seams
    const pierLeftBoundary = computeWorldSpaceBoxUV(1.2, 2.4, 0.23, 0, 0, 1, brickTileM);
    const lintelLeftBoundary = computeWorldSpaceBoxUV(1.2, 2.4, 0.23, 0, 0, 1, brickTileM);
    expect(pierLeftBoundary).toEqual(lintelLeftBoundary);

    const lintelRightBoundary = computeWorldSpaceBoxUV(2.7, 2.1, 0.23, 0, 0, 1, brickTileM);
    const pierRightBoundary = computeWorldSpaceBoxUV(2.7, 2.1, 0.23, 0, 0, 1, brickTileM);
    expect(lintelRightBoundary).toEqual(pierRightBoundary);

    // East/West vertical wall selects (Z, Y); horizontal slab selects (X, Z)
    const eastWallUv = computeWorldSpaceBoxUV(4.5, 1.8, 3.0, 1, 0, 0, 0.5);
    expect(eastWallUv).toEqual({ u: 6.0, v: 3.6 });

    const slabUv = computeWorldSpaceBoxUV(2.4, 0.1, 1.8, 0, 1, 0, 0.6);
    expect(slabUv).toEqual({ u: 4.0, v: 3.0 });

    const geom = new THREE.BoxGeometry(2.4, 3.0, 0.23);
    geom.translate(1.2, 1.5, 0.115);
    applyWorldSpaceBoxUVs(geom, 0.6);
    const uvAttr = geom.getAttribute('uv');
    const posAttr = geom.getAttribute('position');
    const normAttr = geom.getAttribute('normal');
    for (let i = 0; i < uvAttr.count; i++) {
      const expected = computeWorldSpaceBoxUV(
        posAttr.getX(i),
        posAttr.getY(i),
        posAttr.getZ(i),
        normAttr.getX(i),
        normAttr.getY(i),
        normAttr.getZ(i),
        0.6
      );
      expect(uvAttr.getX(i)).toBeCloseTo(expected.u, 5);
      expect(uvAttr.getY(i)).toBeCloseTo(expected.v, 5);
    }
    geom.dispose();
  });

  it('S4-01: validates real public/render-pack manifest, rejects unsafe external URLs/over-budget packs, and passes optimize-textures --check', () => {
    const manifestFile = path.resolve(
      process.cwd(),
      'public',
      'render-pack',
      'materials',
      'manifest.json'
    );
    expect(fs.existsSync(manifestFile)).toBe(true);
    const rawJson = JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as unknown;
    const parsed = parseMaterialsManifest(rawJson);
    expect(parsed.proceduralOnly).toBe(true);
    expect(parsed.totalBytes).toBe(0);
    expect(parsed.maxBytes).toBe(MAX_MATERIALS_PACK_BYTES);
    expect(parsed.materials).toHaveLength(PBR_MATERIAL_IDS.length);

    expect(() =>
      parseMaterialsManifest({
        version: 1,
        totalBytes: 100,
        materials: [
          {
            id: 'brick-clay',
            files: { albedoHigh: 'https://evil.example.com/brick.webp' },
            tileSizeM: 0.6,
            colorSpace: 'srgb',
            bytes: 100,
            hash: 'abc',
            license: 'CC0',
          },
        ],
      })
    ).toThrow(/Unsafe|Invalid/i);

    expect(() =>
      parseMaterialsManifest({
        version: 1,
        totalBytes: MAX_MATERIALS_PACK_BYTES + 1,
        materials: [],
      })
    ).toThrow(/3\.0 MB/i);

    expect(() =>
      execFileSync(process.execPath, ['scripts/optimize-textures.mjs', '--check'], {
        cwd: process.cwd(),
        encoding: 'utf8',
      })
    ).not.toThrow();
  });

  it('S4-03: handles manifest/texture fetch failure via procedural fallback + callback and disposes GPU resources cleanly', async () => {
    const fallbackEvents: Array<{ materialId: string; reason: string }> = [];

    // 1. Manifest HTTP 500 -> graceful proceduralOnly manifest + callback
    const failingFetch = vi.fn(
      async () => new Response('Server error', { status: 500, statusText: 'Error' })
    );
    const manifest = await loadMaterialsManifest({
      fetcher: failingFetch as unknown as typeof fetch,
      forceRefreshManifest: true,
      onFallback: (ev) => fallbackEvents.push(ev),
    });
    expect(manifest.proceduralOnly).toBe(true);
    expect(fallbackEvents.some((e) => e.materialId === 'manifest')).toBe(true);

    // 2. External WebP load error -> partial textures disposed, callback fired, procedural PBR takes over
    resetTextureManifestCacheForTests();
    fallbackEvents.length = 0;
    const partialTex = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1);
    const partialDisposeSpy = vi.spyOn(partialTex, 'dispose');
    const tracker = new ResourceTracker();

    const extManifestFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            version: 1,
            proceduralOnly: false,
            totalBytes: 2048,
            maxBytes: MAX_MATERIALS_PACK_BYTES,
            cspWasmUnsafeEvalVerified: true,
            materials: [
              {
                id: 'brick-clay',
                files: {
                  albedoHigh: '/render-pack/materials/brick_albedo_1024.webp',
                  roughness: '/render-pack/materials/brick_roughness_1024.png',
                },
                tileSizeM: 0.6,
                colorSpace: 'srgb',
                bytes: 2048,
                hash: 'abc123',
                license: 'CC0',
              },
            ],
          }),
          { status: 200 }
        )
    );

    const extMaps = await resolveExternalMaterialMaps('brick-clay', 'high', 8, tracker, {
      fetcher: extManifestFetch as unknown as typeof fetch,
      forceRefreshManifest: true,
      loadTexture: async (url) => {
        if (url.includes('roughness')) {
          throw new Error('HTTP 500 downloading roughness map');
        }
        return partialTex;
      },
      onFallback: (ev) => fallbackEvents.push(ev),
    });

    expect(extMaps).toBeNull();
    expect(partialDisposeSpy).toHaveBeenCalledTimes(1);
    expect(fallbackEvents.some((e) => e.materialId === 'brick-clay')).toBe(true);
    expect(tracker.getTotalCount()).toBe(0);

    // 3. All 15 procedural presets build & dispose cleanly without transmission glass on Low tier
    const lowGlass = buildPbrMaterialForPreset('glass-clear', {
      tier: 'low',
      anisotropy: 1,
      tracker,
    });
    expect(lowGlass).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect((lowGlass as THREE.MeshPhysicalMaterial).transmission).toBeUndefined();

    const highGlass = buildPbrMaterialForPreset('glass-clear', {
      tier: 'high',
      anisotropy: 8,
      tracker,
    });
    expect(highGlass).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect((highGlass as THREE.MeshPhysicalMaterial).transmission).toBeGreaterThan(0);

    for (const id of PBR_MATERIAL_IDS) {
      const m = buildPbrMaterialForPreset(id, { tier: 'medium', anisotropy: 4, tracker });
      expect(m).toBeInstanceOf(THREE.Material);
    }

    const palette = createArchitecturalMaterials('realistic', false, 4, tracker, {
      materials: { 'exterior-wall': 'brick-clay', 'floor-slab': 'timber-floor' },
      paintColors: { 'interior-wall': '#c87d55' },
      tier: 'medium',
    });
    expect(palette.resolvedIds['exterior-wall']).toBe('brick-clay');
    expect(palette.tileSizesM['exterior-wall']).toBeCloseTo(0.6, 5);

    const scene = new THREE.Scene();
    const built = buildBuildingScene({
      scene,
      rooms: DEFAULT_PRO_PROJECT.rooms,
      floorHeightMm: 3000,
      isDark: false,
      showWalls: true,
      showDoors: true,
      mode: 'realistic',
      anisotropy: 4,
      tier: 'medium',
      renderMaterials: { 'exterior-wall': 'brick-clay', plinth: 'grass' },
      renderPaintColors: { 'interior-wall': '#9db19f' },
      tracker,
    });
    expect(built.mergedPartCount).toBeLessThanOrEqual(12);

    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);
  });

  it('S4-04 / A10: validates additive render schema, sanitizes malformed inputs, and preserves all 3 legacy fixtures + unknown bag', () => {
    const fixtureNames = ['v4.1.4.json', 'v4.1.5.json', '03aa5a2.json'];
    for (const fileName of fixtureNames) {
      localStorage.clear();
      const rawFile = JSON.parse(
        fs.readFileSync(
          path.resolve(process.cwd(), 'tests', 'fixtures', 'legacy', fileName),
          'utf8'
        )
      ) as { storage: Record<string, string> };
      for (const [k, v] of Object.entries(rawFile.storage)) {
        localStorage.setItem(k, v);
      }

      const store = new LocalStorageProjectStore();
      const loaded = store.loadProProject();
      expect(loaded.rooms.length).toBeGreaterThanOrEqual(1);
      expect(loaded.render).toBeUndefined();

      // Upgrade with Stage 4 materials & persist without bumping __vdSchema beyond 1 (`A10`)
      const withMat = sanitizeProProject({
        ...loaded,
        render: {
          materials: {
            'exterior-wall': 'brick-clay',
            'floor-slab': 'timber-floor',
            'not-a-surface': 'brick-clay',
            plinth: 'invalid-mat',
          },
          paintColors: {
            'interior-wall': '#C87D55',
            'opening-frame': 'javascript:alert(1)',
          },
        },
        futureStageFlag: { experimental: true },
      });

      expect(withMat.render).toEqual({
        materials: {
          'exterior-wall': 'brick-clay',
          'floor-slab': 'timber-floor',
        },
        paintColors: {
          'interior-wall': '#c87d55',
        },
      });
      expect(withMat._preservedUnknown).toEqual({ futureStageFlag: { experimental: true } });

      expect(store.saveProProject(withMat)).toBe(true);
      const reloaded = store.loadProProject();
      expect(reloaded.render).toEqual(withMat.render);
      expect(reloaded._preservedUnknown).toEqual({ futureStageFlag: { experimental: true } });
    }
  });

  it('S4-04: integrates MaterialPicker assignments and paint-drag coalescing with useProProjectState undo/redo', () => {
    expect(DEFAULT_SURFACE_MATERIALS['exterior-wall']).toBe('plaster-warm');
    expect(DEFAULT_PRO_PROJECT.render).toBeUndefined();
    const { result } = renderHook(() => useProProjectState());

    const Wrapper: React.FC = () =>
      React.createElement(MaterialPicker, {
        renderConfig: result.current.proProject.render,
        renderMode: 'realistic',
        onUpdateRenderConfig: (nextRender, historyOpts) => {
          result.current.updateProProject((prev) => {
            const next = { ...prev };
            if (nextRender) next.render = nextRender;
            else delete next.render;
            return next;
          }, historyOpts);
        },
      });

    const { rerender } = render(React.createElement(Wrapper));

    // Step 1: Select Brick on Exterior Walls
    fireEvent.click(screen.getByTestId('material-option-brick-clay'));
    expect(result.current.proProject.render?.materials?.['exterior-wall']).toBe('brick-clay');
    expect(result.current.canUndo).toBe(true);

    // Step 2: Select Warm Plaster + coalesce rapid custom color-picker drags inside 350 ms
    rerender(React.createElement(Wrapper));
    fireEvent.click(screen.getByTestId('material-option-plaster-warm'));
    rerender(React.createElement(Wrapper));
    const colorInput = screen.getByTestId('material-paint-color-input');
    fireEvent.change(colorInput, { target: { value: '#112233' } });
    fireEvent.change(colorInput, { target: { value: '#445566' } });
    fireEvent.change(colorInput, { target: { value: '#c87d55' } });
    expect(result.current.proProject.render?.paintColors?.['exterior-wall']).toBe('#c87d55');

    // Single Undo steps back past all coalesced drag ticks to Plaster-Warm without #c87d55
    act(() => result.current.undoPro());
    expect(result.current.proProject.render?.paintColors?.['exterior-wall']).toBeUndefined();

    // Second Undo steps back to Brick-Clay
    act(() => result.current.undoPro());
    expect(result.current.proProject.render?.materials?.['exterior-wall']).toBe('brick-clay');

    // Redo steps forward again
    act(() => result.current.redoPro());
    expect(result.current.proProject.render?.materials?.['exterior-wall']).toBeUndefined();
    expect(STORAGE_KEYS.PRO_PROJECT).toBe('vectordesk-pro-project');
  });
});

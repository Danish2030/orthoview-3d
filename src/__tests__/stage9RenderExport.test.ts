import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  computeAspectDimensions,
  computeTiledRenderPlan,
  MAX_STILL_PIXELS,
  unpremultiplyRgbaBuffer,
} from '../render/export/tiledCapture';
import { detectVideoCaptureCapability, estimateVideoSizeMB } from '../render/export/videoCapture';
import {
  buildGalleryMetadataExportJson,
  RENDER_GALLERY_STORE_NAME,
  saveRenderToGallery,
} from '../render/export/renderGalleryDb';
import { collectStorageBackup, STORAGE_KEYS } from '../utils/storage';
import { DEFAULT_PRO_PROJECT, sanitizeProProject } from '../types/pro';
import { createPostPipeline } from '../render/post/PostPipeline';

describe('Stage 9: Render Export, Alpha PNG, Video Probe, Gallery Quota & Photo Mode', () => {
  it('S9-01/A14: computes seamless tiled setViewOffset plans within <= 64 MP and hardware limits', () => {
    const dims4x = computeAspectDimensions(1280, 720, 4, '16:9');
    expect(dims4x).toEqual({ width: 5120, height: 2880 });

    const plan = computeTiledRenderPlan(dims4x.width, dims4x.height, 2048, 16);
    expect(plan.valid).toBe(true);
    expect(plan.cols).toBe(3);
    expect(plan.rows).toBe(2);
    expect(plan.tiles).toHaveLength(6);

    // Every tile + padding stays <= 2048 px hardware cap
    for (const tile of plan.tiles) {
      expect(tile.drawWidth).toBeLessThanOrEqual(2048);
      expect(tile.drawHeight).toBeLessThanOrEqual(2048);
      expect(tile.drawOffsetX + tile.drawWidth).toBeLessThanOrEqual(plan.fullWidth);
      expect(tile.drawOffsetY + tile.drawHeight).toBeLessThanOrEqual(plan.fullHeight);
    }

    // Center interior tile crops exact overlap padding
    const middleTile = plan.tiles.find((t) => t.col === 1 && t.row === 1)!;
    expect(middleTile.cropX).toBe(16);
    expect(middleTile.cropY).toBe(16);

    // Sum of cropped tile pixel areas equals exact target canvas area with zero overlap or gap
    const areaSum = plan.tiles.reduce((acc, t) => acc + t.tileWidth * t.tileHeight, 0);
    expect(areaSum).toBe(plan.fullWidth * plan.fullHeight);

    // Rejects > 64 MP cleanly with user-readable message
    const huge = computeTiledRenderPlan(9000, 8000, 4096, 16);
    expect(huge.valid).toBe(false);
    expect(huge.totalPixels).toBeGreaterThan(MAX_STILL_PIXELS);
    expect(huge.error).toContain('64.0 MP');
  });

  it('S9-02/A14: un-premultiplies FBO RGBA buffers back to straight alpha without dark edge halos', () => {
    // Straight RGB [100, 200, 250] at a=128 in FBO premultiplied storage -> [50, 100, 125, 128]
    const premulRowTop = [50, 100, 125, 128, 0, 0, 0, 0];
    const premulRowBottom = [255, 255, 255, 255, 10, 20, 30, 0];
    const src = new Uint8Array([...premulRowTop, ...premulRowBottom]);

    const straightNoFlip = unpremultiplyRgbaBuffer(src, 2, 2, false);
    expect(Math.abs(straightNoFlip[0] - 100)).toBeLessThanOrEqual(1);
    expect(Math.abs(straightNoFlip[1] - 199)).toBeLessThanOrEqual(1);
    expect(Math.abs(straightNoFlip[2] - 249)).toBeLessThanOrEqual(1);
    expect(straightNoFlip[3]).toBe(128);
    // Transparent pixels zero out RGB cleanly
    expect(Array.from(straightNoFlip.slice(4, 8))).toEqual([0, 0, 0, 0]);
    expect(Array.from(straightNoFlip.slice(12, 16))).toEqual([0, 0, 0, 0]);

    // flipY puts bottom row first
    const flipped = unpremultiplyRgbaBuffer(src, 2, 2, true);
    expect(Array.from(flipped.slice(0, 4))).toEqual([255, 255, 255, 255]);
    expect(flipped[11]).toBe(128);
  });

  it('S9-03/A15: selects best supported MediaRecorder codec and reports clear fallback when unsupported', () => {
    const noStream = detectVideoCaptureCapability(() => true, false);
    expect(noStream.supported).toBe(false);
    expect(noStream.reason).toContain('captureStream');

    const vp8Only = detectVideoCaptureCapability((m) => m === 'video/webm;codecs=vp8', true);
    expect(vp8Only).toEqual({
      supported: true,
      mimeType: 'video/webm;codecs=vp8',
      extension: 'webm',
    });

    const safariMp4 = detectVideoCaptureCapability((m) => m === 'video/mp4', true);
    expect(safariMp4).toEqual({
      supported: true,
      mimeType: 'video/mp4',
      extension: 'mp4',
    });

    const noneSupported = detectVideoCaptureCapability(() => false, true);
    expect(noneSupported.supported).toBe(false);
    expect(noneSupported.reason).toContain('codec');

    expect(estimateVideoSizeMB(4, 1280, 720)).toBeGreaterThan(0.5);
  });

  it('S9-04: handles IndexedDB QuotaExceededError gracefully and exports gallery metadata inside storage backup', async () => {
    // Simulate QuotaExceededError during objectStore.put
    const quotaFactory = {
      open: () => {
        const openReq: Record<string, unknown> = {
          result: {
            objectStoreNames: { contains: () => true },
            close: vi.fn(),
            transaction: () => {
              const putReq: Record<string, unknown> = {};
              const tx: Record<string, unknown> = {
                objectStore: () => ({
                  put: () => {
                    queueMicrotask(() => {
                      const err = new DOMException('Quota exceeded', 'QuotaExceededError');
                      putReq.error = err;
                      if (typeof putReq.onerror === 'function') {
                        (putReq.onerror as () => void)();
                      }
                    });
                    return putReq;
                  },
                }),
              };
              return tx;
            },
          },
        };
        queueMicrotask(() => {
          if (typeof openReq.onsuccess === 'function') {
            (openReq.onsuccess as () => void)();
          }
        });
        return openReq;
      },
    } as unknown as IDBFactory;

    const entry = {
      id: 'rnd-1',
      projectId: 'proj-1',
      projectName: 'Sunrise Villa',
      title: 'Test Still',
      createdAt: '2026-12-08T12:00:00Z',
      width: 1920,
      height: 1080,
      transparentBg: false,
      mimeType: 'image/png',
      bytes: 123456,
      thumbnailDataUrl: 'data:image/png;base64,AAA',
      blob: new Blob(['x'], { type: 'image/png' }),
    };

    const failRes = await saveRenderToGallery(entry, quotaFactory);
    expect(failRes.ok).toBe(false);
    if (!failRes.ok) {
      expect(failRes.errorType).toBe('quota_exceeded');
      expect(failRes.message).toContain('quota');
    }

    // Verify metadata export JSON & lightweight localStorage metadata sync inside collectStorageBackup
    const mockDbRows = [entry];
    const okFactory = {
      open: () => {
        const openReq: Record<string, unknown> = {
          result: {
            objectStoreNames: { contains: () => true },
            close: vi.fn(),
            transaction: (_store: string, mode: string) => {
              const req: Record<string, unknown> = {};
              const tx: Record<string, unknown> = {
                objectStore: (name: string) => {
                  expect(name).toBe(RENDER_GALLERY_STORE_NAME);
                  return {
                    put: () => {
                      queueMicrotask(() => {
                        if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
                      });
                      return req;
                    },
                    getAll: () => {
                      queueMicrotask(() => {
                        req.result = mockDbRows;
                        if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
                        if (mode === 'readonly' && typeof tx.oncomplete === 'function') {
                          (tx.oncomplete as () => void)();
                        }
                      });
                      return req;
                    },
                  };
                },
              };
              return tx;
            },
          },
        };
        queueMicrotask(() => {
          if (typeof openReq.onsuccess === 'function') (openReq.onsuccess as () => void)();
        });
        return openReq;
      },
    } as unknown as IDBFactory;

    const saved = await saveRenderToGallery(entry, okFactory);
    expect(saved).toEqual({ ok: true, id: 'rnd-1' });

    const backup = collectStorageBackup();
    const meta = backup[STORAGE_KEYS.GALLERY_META] as Array<Record<string, unknown>>;
    expect(Array.isArray(meta)).toBe(true);
    expect(meta[0].title).toBe('Test Still');
    expect(meta[0].thumbnailDataUrl).toBeUndefined();
    expect(meta[0].blob).toBeUndefined();

    const parsedExport = JSON.parse(buildGalleryMetadataExportJson([entry]));
    expect(parsedExport.count).toBe(1);
    expect(parsedExport.items[0].width).toBe(1920);
  });

  it('S9-05: sanitizes additive render.photo settings & cleanly disposes BokehPass inside PostPipeline', () => {
    const sanitized = sanitizeProProject({
      ...DEFAULT_PRO_PROJECT,
      customUnknownProp: { keep: 123 },
      render: {
        photo: {
          exposure: 9.5,
          fov: 5,
          bokehEnabled: true,
          focusDistanceM: 18.44,
          aperture: 0.5,
          bookmarks: [
            {
              id: 'bm-1',
              label: 'Corner Hero',
              pos: [10, 8, 12],
              target: [3, 1.5, 4],
              fov: 38,
              exposure: 1.15,
              createdAt: '2026-12-08T12:00:00Z',
            },
          ],
        },
      },
    });

    expect(sanitized.render?.photo?.exposure).toBe(2.5);
    expect(sanitized.render?.photo?.fov).toBe(18);
    expect(sanitized.render?.photo?.bokehEnabled).toBe(true);
    expect(sanitized.render?.photo?.bookmarks).toHaveLength(1);
    expect(sanitized._preservedUnknown).toEqual({ customUnknownProp: { keep: 123 } });

    const fakeRenderer = {
      capabilities: { isWebGL2: true, maxTextureSize: 4096 },
      getDrawingBufferSize: (v: THREE.Vector2) => v.set(640, 480),
      getPixelRatio: () => 1,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1,
      outputColorSpace: THREE.SRGBColorSpace,
    } as unknown as THREE.WebGLRenderer;

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(40, 640 / 480, 0.1, 100);
    const pipeline = createPostPipeline({
      renderer: fakeRenderer,
      scene,
      camera: cam,
      width: 640,
      height: 480,
      pixelRatio: 1,
      quality: {
        tier: 'medium',
        dprCap: 1.5,
        useComposer: true,
        useGtao: false,
        useSmaa: false,
        useBloom: false,
        textureAnisotropy: 2,
        shadowsEnabled: true,
        shadowMapSize: 1024,
        antialiasDirect: false,
        renderTargetType: THREE.HalfFloatType,
        technicalOnlyFallback: false,
      },
      mode: 'realistic',
      bokeh: { enabled: true, focus: 12, aperture: 0.002 },
    });

    expect(pipeline).not.toBeNull();
    pipeline?.setBokehParams(20, 0.004);
    expect(() => pipeline?.dispose()).not.toThrow();
  });
});

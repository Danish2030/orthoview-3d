import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';

export const MAX_STILL_PIXELS = 64_000_000;
export const MAX_HARDWARE_TILE_PX = 4096;

export type StillAspectPreset = 'viewport' | '16:9' | '4:3' | '1:1' | 'a3-landscape';

export interface TiledGridRect {
  col: number;
  row: number;
  viewX: number;
  viewY: number;
  tileWidth: number;
  tileHeight: number;
  /** Expanded camera frustum rectangle including overlap padding (`A14`). */
  drawOffsetX: number;
  drawOffsetY: number;
  drawWidth: number;
  drawHeight: number;
  cropX: number;
  cropY: number;
}

export interface TiledRenderPlan {
  valid: boolean;
  error?: string;
  fullWidth: number;
  fullHeight: number;
  totalPixels: number;
  cols: number;
  rows: number;
  maxInnerTilePx: number;
  borderPadPx: number;
  tiles: TiledGridRect[];
}

export function computeAspectDimensions(
  baseWidth: number,
  baseHeight: number,
  scaleMultiplier: number,
  aspect: StillAspectPreset
): { width: number; height: number } {
  const safeBaseW = Math.max(320, Math.round(baseWidth));
  const safeBaseH = Math.max(240, Math.round(baseHeight));
  const safeScale = Math.max(1, Math.min(8, scaleMultiplier));

  if (aspect === 'viewport') {
    return {
      width: Math.round(safeBaseW * safeScale),
      height: Math.round(safeBaseH * safeScale),
    };
  }

  let ratio = safeBaseW / safeBaseH;
  if (aspect === '16:9') ratio = 16 / 9;
  else if (aspect === '4:3') ratio = 4 / 3;
  else if (aspect === '1:1') ratio = 1;
  else if (aspect === 'a3-landscape') ratio = 420 / 297;

  const targetW = Math.round(safeBaseW * safeScale);
  const targetH = Math.max(240, Math.round(targetW / ratio));
  return { width: targetW, height: targetH };
}

/**
 * Computes seamless `camera.setViewOffset` tile grid (`A14`).
 * - Enforces `<= 64 MP` (`MAX_STILL_PIXELS`) with explicit error message.
 * - Clamps inner tile size so `innerTile + 2 * borderPadPx <= min(maxTextureSize, 4096)`.
 */
export function computeTiledRenderPlan(
  targetWidth: number,
  targetHeight: number,
  maxTextureSize: number = MAX_HARDWARE_TILE_PX,
  borderPadPx = 16
): TiledRenderPlan {
  const fullWidth = Math.round(targetWidth);
  const fullHeight = Math.round(targetHeight);
  const totalPixels = fullWidth * fullHeight;

  if (
    !Number.isFinite(fullWidth) ||
    !Number.isFinite(fullHeight) ||
    fullWidth <= 0 ||
    fullHeight <= 0
  ) {
    return {
      valid: false,
      error: 'Output width and height must be positive integers.',
      fullWidth: 0,
      fullHeight: 0,
      totalPixels: 0,
      cols: 0,
      rows: 0,
      maxInnerTilePx: 0,
      borderPadPx: 0,
      tiles: [],
    };
  }

  if (totalPixels > MAX_STILL_PIXELS) {
    const mp = (totalPixels / 1_000_000).toFixed(1);
    return {
      valid: false,
      error: `Requested resolution (${fullWidth}×${fullHeight}, ${mp} MP) exceeds the 64.0 MP maximum export cap.`,
      fullWidth,
      fullHeight,
      totalPixels,
      cols: 0,
      rows: 0,
      maxInnerTilePx: 0,
      borderPadPx: 0,
      tiles: [],
    };
  }

  const hardwareCap = Math.max(
    128,
    Math.min(MAX_HARDWARE_TILE_PX, Math.floor(maxTextureSize || MAX_HARDWARE_TILE_PX))
  );
  const safePad = Math.max(0, Math.min(64, Math.floor(borderPadPx)));
  const maxInnerTilePx = Math.max(64, hardwareCap - safePad * 2);

  const cols = Math.ceil(fullWidth / maxInnerTilePx);
  const rows = Math.ceil(fullHeight / maxInnerTilePx);
  const baseTileW = Math.ceil(fullWidth / cols);
  const baseTileH = Math.ceil(fullHeight / rows);

  const tiles: TiledGridRect[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const viewX = col * baseTileW;
      const viewY = row * baseTileH;
      const tileWidth = Math.min(baseTileW, fullWidth - viewX);
      const tileHeight = Math.min(baseTileH, fullHeight - viewY);

      const padLeft = viewX > 0 ? Math.min(safePad, viewX) : 0;
      const padTop = viewY > 0 ? Math.min(safePad, viewY) : 0;
      const padRight =
        viewX + tileWidth < fullWidth ? Math.min(safePad, fullWidth - (viewX + tileWidth)) : 0;
      const padBottom =
        viewY + tileHeight < fullHeight ? Math.min(safePad, fullHeight - (viewY + tileHeight)) : 0;

      tiles.push({
        col,
        row,
        viewX,
        viewY,
        tileWidth,
        tileHeight,
        drawOffsetX: viewX - padLeft,
        drawOffsetY: viewY - padTop,
        drawWidth: tileWidth + padLeft + padRight,
        drawHeight: tileHeight + padTop + padBottom,
        cropX: padLeft,
        cropY: padTop,
      });
    }
  }

  return {
    valid: true,
    fullWidth,
    fullHeight,
    totalPixels,
    cols,
    rows,
    maxInnerTilePx,
    borderPadPx: safePad,
    tiles,
  };
}

/**
 * Converts WebGL FBO premultiplied RGBA pixels into straight RGBA expected by 2D Canvas `ImageData` (`A14`),
 * eliminating black edge halos around semi-transparent silhouettes and architectural glass.
 */
export function unpremultiplyRgbaBuffer(
  src: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  flipY = false
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const srcRow = flipY ? height - 1 - y : y;
    for (let x = 0; x < width; x += 1) {
      const srcIdx = (srcRow * width + x) * 4;
      const dstIdx = (y * width + x) * 4;
      const a = src[srcIdx + 3];
      if (a === 0) {
        out[dstIdx] = 0;
        out[dstIdx + 1] = 0;
        out[dstIdx + 2] = 0;
        out[dstIdx + 3] = 0;
      } else if (a === 255) {
        out[dstIdx] = src[srcIdx];
        out[dstIdx + 1] = src[srcIdx + 1];
        out[dstIdx + 2] = src[srcIdx + 2];
        out[dstIdx + 3] = 255;
      } else {
        out[dstIdx] = Math.min(255, Math.round((src[srcIdx] * 255) / a));
        out[dstIdx + 1] = Math.min(255, Math.round((src[srcIdx + 1] * 255) / a));
        out[dstIdx + 2] = Math.min(255, Math.round((src[srcIdx + 2] * 255) / a));
        out[dstIdx + 3] = a;
      }
    }
  }
  return out;
}

export interface CaptureTiledStillOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  targetWidth: number;
  targetHeight: number;
  transparentBg: boolean;
  watermarkText?: string;
  signal?: AbortSignal;
  onProgress?: (completedTiles: number, totalTiles: number) => void;
}

export interface CaptureTiledStillResult {
  blob: Blob;
  previewDataUrl: string;
  width: number;
  height: number;
  tileCount: number;
  cols: number;
  rows: number;
}

/**
 * Renders a seamless high-resolution still (`<= 64 MP`) using `camera.setViewOffset` tiling,
 * disabling screen-space passes (`GTAO`/`SMAA`) that cause tile boundary discontinuities (`A14`),
 * matching the live view's tone mapping + exposure via `OutputPass`.
 */
export async function captureTiledStill(
  opts: CaptureTiledStillOptions
): Promise<CaptureTiledStillResult> {
  const {
    renderer,
    scene,
    camera,
    targetWidth,
    targetHeight,
    transparentBg,
    watermarkText,
    signal,
    onProgress,
  } = opts;

  const cap = renderer.capabilities?.maxTextureSize ?? MAX_HARDWARE_TILE_PX;
  // Use slightly tighter tile cap so rendering stays quick & well under browser memory ceiling
  const plan = computeTiledRenderPlan(targetWidth, targetHeight, Math.min(cap, 2048), 16);
  if (!plan.valid) {
    throw new Error(plan.error ?? 'Invalid tiled render configuration.');
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = plan.fullWidth;
  outCanvas.height = plan.fullHeight;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Unable to allocate 2D stitching canvas.');
  }

  const tileCanvas = document.createElement('canvas');
  const tileCtx = tileCanvas.getContext('2d');
  if (!tileCtx) {
    throw new Error('Unable to allocate 2D tile scratch canvas.');
  }

  const shotCamera = camera.clone();
  shotCamera.aspect = plan.fullWidth / plan.fullHeight;
  shotCamera.updateProjectionMatrix();

  const savedBg = scene.background;
  const savedClearAlpha = renderer.getClearAlpha();
  const savedClearColor = new THREE.Color();
  renderer.getClearColor(savedClearColor);

  const hiddenForAlpha: THREE.Object3D[] = [];
  if (transparentBg) {
    scene.background = null;
    scene.traverse((obj) => {
      if (
        obj.visible &&
        (obj.name === 'PhysicalSkyDome' ||
          obj.name === 'SiteHorizonGround' ||
          obj.name === 'SiteGrassTerrain' ||
          obj.name === 'BackdropCyclorama' ||
          obj.name === 'PlanometricBackdrop' ||
          obj instanceof THREE.GridHelper ||
          obj.userData?.vdHideOnTransparent === true)
      ) {
        hiddenForAlpha.push(obj);
        obj.visible = false;
      }
    });
  }

  // Reusable tile composer (no screen-space GTAO/SMAA -> zero boundary seams per A14)
  const firstTile = plan.tiles[0];
  let rt = new THREE.WebGLRenderTarget(firstTile.drawWidth, firstTile.drawHeight, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });

  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, shotCamera);
  renderPass.clear = true;
  if (transparentBg) {
    renderPass.clearAlpha = 0;
    renderPass.clearColor = new THREE.Color(0x000000);
  }
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(outputPass);

  try {
    for (let i = 0; i < plan.tiles.length; i += 1) {
      if (signal?.aborted) {
        throw new DOMException('Render aborted by user.', 'AbortError');
      }
      const tile = plan.tiles[i];

      if (rt.width !== tile.drawWidth || rt.height !== tile.drawHeight) {
        rt.dispose();
        composer.dispose();
        rt = new THREE.WebGLRenderTarget(tile.drawWidth, tile.drawHeight, {
          format: THREE.RGBAFormat,
          type: THREE.UnsignedByteType,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        });
      }

      composer.setPixelRatio(1);
      composer.setSize(tile.drawWidth, tile.drawHeight);

      if (transparentBg) {
        renderer.setClearColor(0x000000, 0);
        renderer.setClearAlpha(0);
      }

      shotCamera.setViewOffset(
        plan.fullWidth,
        plan.fullHeight,
        tile.drawOffsetX,
        tile.drawOffsetY,
        tile.drawWidth,
        tile.drawHeight
      );
      shotCamera.updateProjectionMatrix();

      // Render passes writing into composer's read/write buffers (never touching live screen canvas)
      outputPass.renderToScreen = false;
      composer.render();

      const readTarget = composer.readBuffer;
      const pixels = new Uint8Array(tile.drawWidth * tile.drawHeight * 4);
      renderer.readRenderTargetPixels(readTarget, 0, 0, tile.drawWidth, tile.drawHeight, pixels);

      const straight = transparentBg
        ? unpremultiplyRgbaBuffer(pixels, tile.drawWidth, tile.drawHeight, true)
        : (() => {
            // Still flip Y cleanly for 2D ImageData
            const out = new Uint8ClampedArray(tile.drawWidth * tile.drawHeight * 4);
            const rowBytes = tile.drawWidth * 4;
            for (let y = 0; y < tile.drawHeight; y += 1) {
              const srcStart = (tile.drawHeight - 1 - y) * rowBytes;
              out.set(pixels.subarray(srcStart, srcStart + rowBytes), y * rowBytes);
            }
            return out;
          })();

      tileCanvas.width = tile.drawWidth;
      tileCanvas.height = tile.drawHeight;
      const tileImg = tileCtx.createImageData(tile.drawWidth, tile.drawHeight);
      tileImg.data.set(straight);
      tileCtx.putImageData(tileImg, 0, 0);

      outCtx.drawImage(
        tileCanvas,
        tile.cropX,
        tile.cropY,
        tile.tileWidth,
        tile.tileHeight,
        tile.viewX,
        tile.viewY,
        tile.tileWidth,
        tile.tileHeight
      );

      onProgress?.(i + 1, plan.tiles.length);
      await new Promise((r) => setTimeout(r, 0));
    }

    if (watermarkText && watermarkText.trim()) {
      const margin = Math.max(16, Math.round(plan.fullWidth * 0.015));
      const fontSize = Math.max(13, Math.round(plan.fullWidth * 0.014));
      outCtx.save();
      outCtx.font = `600 ${fontSize}px 'Inter Variable', system-ui, sans-serif`;
      outCtx.textAlign = 'right';
      outCtx.textBaseline = 'bottom';
      outCtx.fillStyle = transparentBg ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.72)';
      outCtx.strokeStyle = transparentBg ? 'rgba(255, 255, 255, 0.75)' : 'rgba(15, 23, 42, 0.72)';
      outCtx.lineWidth = Math.max(2, Math.round(fontSize * 0.16));
      outCtx.strokeText(watermarkText.trim(), plan.fullWidth - margin, plan.fullHeight - margin);
      outCtx.fillText(watermarkText.trim(), plan.fullWidth - margin, plan.fullHeight - margin);
      outCtx.restore();
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      outCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('PNG encoding failed on canvas.'))),
        'image/png'
      );
    });

    // Generate compact 320px thumbnail data URL for IndexedDB Gallery & instant preview
    const thumbW = Math.min(320, plan.fullWidth);
    const thumbH = Math.max(1, Math.round((thumbW / plan.fullWidth) * plan.fullHeight));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbW;
    thumbCanvas.height = thumbH;
    const thumbCtx = thumbCanvas.getContext('2d');
    thumbCtx?.drawImage(outCanvas, 0, 0, thumbW, thumbH);
    const previewDataUrl = thumbCanvas.toDataURL('image/png');

    return {
      blob,
      previewDataUrl,
      width: plan.fullWidth,
      height: plan.fullHeight,
      tileCount: plan.tiles.length,
      cols: plan.cols,
      rows: plan.rows,
    };
  } finally {
    shotCamera.clearViewOffset();
    for (const obj of hiddenForAlpha) {
      obj.visible = true;
    }
    scene.background = savedBg;
    renderer.setClearColor(savedClearColor, savedClearAlpha);
    renderer.setRenderTarget(null);
    outputPass.dispose();
    renderPass.dispose();
    composer.dispose();
    rt.dispose();
  }
}

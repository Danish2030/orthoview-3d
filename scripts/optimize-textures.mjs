#!/usr/bin/env node
/**
 * VectorDesk Stage 4 Texture Pipeline (`scripts/optimize-textures.mjs`, `S4-01`, `A13`).
 *
 * Scans optional CC0 texture directories under `assets-src/textures/<materialId>/`:
 *  - When raw images exist: resizes cleanly to <= 1024px (High/Medium) and <= 512px (Low) WebP/PNG
 *    via headless Chromium Canvas (zero extra runtime dependencies), generates SHA-256 checksums,
 *    verifies total pack size <= 3.0 MB (`3,145,728 B`), and writes `public/render-pack/materials/manifest.json`.
 *  - When `assets-src/textures/` is empty or absent: emits a valid `proceduralOnly: true` (`0 B`)
 *    manifest confirming all 15 PBR materials operate offline via seeded procedural generation.
 *  - Always verifies `vercel.json` CSP explicitly includes `'wasm-unsafe-eval'` (and forbids `'unsafe-eval'`)
 *    before allowing any WASM-assisted compression mode (`--ktx2`, `A13`).
 *
 * Usage:
 *   node scripts/optimize-textures.mjs [--check] [--ktx2]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const REPO_ROOT = process.cwd();
const VERCEL_JSON = path.join(REPO_ROOT, 'vercel.json');
const ASSETS_SRC_TEXTURES = path.join(REPO_ROOT, 'assets-src', 'textures');
const OUT_DIR = path.join(REPO_ROOT, 'public', 'render-pack', 'materials');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');
const MAX_MATERIALS_BYTES = 3 * 1024 * 1024; // 3,145,728 B

const KNOWN_MATERIALS = [
  { id: 'brick-clay', tileSizeM: 0.6 },
  { id: 'plaster-warm', tileSizeM: 1.2 },
  { id: 'plaster-white', tileSizeM: 1.0 },
  { id: 'rcc-concrete', tileSizeM: 1.5 },
  { id: 'tile-porcelain', tileSizeM: 0.6 },
  { id: 'marble-granite', tileSizeM: 0.8 },
  { id: 'timber-floor', tileSizeM: 0.9 },
  { id: 'timber-door', tileSizeM: 0.5 },
  { id: 'glass-clear', tileSizeM: 1.0 },
  { id: 'brushed-steel', tileSizeM: 0.4 },
  { id: 'aluminium-frame', tileSizeM: 0.4 },
  { id: 'roof-tile', tileSizeM: 0.5 },
  { id: 'grass', tileSizeM: 2.0 },
  { id: 'asphalt', tileSizeM: 1.8 },
  { id: 'fabric', tileSizeM: 0.35 },
];

function verifyVercelCsp() {
  if (!fs.existsSync(VERCEL_JSON)) {
    throw new Error('Missing vercel.json for CSP verification (A13)');
  }
  const cfg = JSON.parse(fs.readFileSync(VERCEL_JSON, 'utf8'));
  const headers = cfg.headers?.find((h) => h.source === '/(.*)')?.headers ?? [];
  const cspHeader = headers.find((h) => h.key.toLowerCase() === 'content-security-policy');
  const value = cspHeader?.value ?? '';
  if (!value.includes("'wasm-unsafe-eval'")) {
    throw new Error("vercel.json CSP is missing 'wasm-unsafe-eval' required by A13");
  }
  if (value.includes("'unsafe-eval'")) {
    throw new Error("vercel.json CSP must never include 'unsafe-eval' (A13)");
  }
  return value;
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function findSourceChannelFile(dirPath, patterns) {
  if (!fs.existsSync(dirPath)) return null;
  const files = fs.readdirSync(dirPath);
  for (const pat of patterns) {
    const found = files.find((f) => pat.test(f));
    if (found) return path.join(dirPath, found);
  }
  return null;
}

async function resizeImageWithChromium(page, srcPath, maxSize, mimeType, quality) {
  const bytes = fs.readFileSync(srcPath);
  const ext = path.extname(srcPath).toLowerCase().slice(1) || 'png';
  const srcMime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
  const dataUri = `data:${srcMime};base64,${bytes.toString('base64')}`;

  const outBase64 = await page.evaluate(
    async ({ uri, targetMax, outMime, q }) => {
      const img = new Image();
      img.src = uri;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      const scale = Math.min(1, targetMax / Math.max(img.width, img.height));
      const w = Math.max(4, Math.round(img.width * scale));
      const h = Math.max(4, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const encoded = canvas.toDataURL(outMime, q);
      return encoded.split(',')[1] || '';
    },
    { uri: dataUri, targetMax: maxSize, outMime: mimeType, q: quality }
  );
  return Buffer.from(outBase64, 'base64');
}

async function processMaterialTextures(checkOnly, ktx2Requested) {
  const csp = verifyVercelCsp();
  console.log("[optimize-textures] Verified vercel.json CSP contains 'wasm-unsafe-eval'.");
  if (ktx2Requested) {
    console.log(
      '[optimize-textures] KTX2 flag confirmed CSP compatibility; external Basis transcoder not bundled until assets-src raster packs require it.'
    );
  }

  if (checkOnly) {
    if (!fs.existsSync(MANIFEST_PATH)) {
      throw new Error(`Missing materials manifest at ${MANIFEST_PATH}`);
    }
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    if (manifest.version !== 1) {
      throw new Error(`Unexpected manifest version: ${manifest.version}`);
    }
    if (typeof manifest.totalBytes !== 'number' || manifest.totalBytes > MAX_MATERIALS_BYTES) {
      throw new Error(`Materials totalBytes ${manifest.totalBytes} exceeds ${MAX_MATERIALS_BYTES}`);
    }
    if (!csp.includes("'wasm-unsafe-eval'")) {
      throw new Error('CSP check failed');
    }
    console.log(
      `[optimize-textures] CHECK PASS: proceduralOnly=${Boolean(manifest.proceduralOnly)}, materials=${manifest.materials?.length ?? 0}, totalBytes=${manifest.totalBytes} B / ${MAX_MATERIALS_BYTES} B`
    );
    return;
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const hasSourceDirs =
    fs.existsSync(ASSETS_SRC_TEXTURES) &&
    KNOWN_MATERIALS.some((m) => fs.existsSync(path.join(ASSETS_SRC_TEXTURES, m.id)));

  const entries = [];
  let totalBytes = 0;

  if (!hasSourceDirs) {
    for (const mat of KNOWN_MATERIALS) {
      entries.push({
        id: mat.id,
        files: {},
        tileSizeM: mat.tileSizeM,
        colorSpace: mat.id === 'glass-clear' ? 'linear-mixed' : 'srgb',
        bytes: 0,
        hash: 'procedural',
        license: 'Procedural (VectorDesk original)',
      });
    }
  } else {
    const { chromium } = await import('@playwright/test');
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage();
      for (const mat of KNOWN_MATERIALS) {
        const srcDir = path.join(ASSETS_SRC_TEXTURES, mat.id);
        const colorSrc = findSourceChannelFile(srcDir, [
          /_(Color|Albedo|diff)\.(png|jpe?g|webp)$/i,
        ]);
        const roughSrc = findSourceChannelFile(srcDir, [/_Roughness\.(png|jpe?g|webp)$/i]);
        const normSrc = findSourceChannelFile(srcDir, [/_Normal(GL)?\.(png|jpe?g|webp)$/i]);

        const files = {};
        let matBytes = 0;
        const hashChunks = [];

        if (colorSrc) {
          const highBuf = await resizeImageWithChromium(page, colorSrc, 1024, 'image/webp', 0.82);
          const lowBuf = await resizeImageWithChromium(page, colorSrc, 512, 'image/webp', 0.78);
          const highOut = path.join(OUT_DIR, `${mat.id}_albedo_1024.webp`);
          const lowOut = path.join(OUT_DIR, `${mat.id}_albedo_512.webp`);
          fs.writeFileSync(highOut, highBuf);
          fs.writeFileSync(lowOut, lowBuf);
          files.albedoHigh = `/render-pack/materials/${mat.id}_albedo_1024.webp`;
          files.albedoLow = `/render-pack/materials/${mat.id}_albedo_512.webp`;
          matBytes += highBuf.length + lowBuf.length;
          hashChunks.push(highBuf, lowBuf);
        }

        if (roughSrc) {
          const rBuf = await resizeImageWithChromium(page, roughSrc, 1024, 'image/png', 1.0);
          const rOut = path.join(OUT_DIR, `${mat.id}_roughness_1024.png`);
          fs.writeFileSync(rOut, rBuf);
          files.roughness = `/render-pack/materials/${mat.id}_roughness_1024.png`;
          matBytes += rBuf.length;
          hashChunks.push(rBuf);
        }

        if (normSrc) {
          const nBuf = await resizeImageWithChromium(page, normSrc, 1024, 'image/png', 1.0);
          const nOut = path.join(OUT_DIR, `${mat.id}_normal_1024.png`);
          fs.writeFileSync(nOut, nBuf);
          files.normal = `/render-pack/materials/${mat.id}_normal_1024.png`;
          matBytes += nBuf.length;
          hashChunks.push(nBuf);
        }

        totalBytes += matBytes;
        entries.push({
          id: mat.id,
          files,
          tileSizeM: mat.tileSizeM,
          colorSpace: Object.keys(files).length > 0 ? 'srgb' : 'linear-mixed',
          bytes: matBytes,
          hash: hashChunks.length > 0 ? sha256Buffer(Buffer.concat(hashChunks)) : 'procedural',
          license:
            Object.keys(files).length > 0
              ? 'CC0 1.0 (ambientCG / assets-src)'
              : 'Procedural (VectorDesk original)',
        });
      }
    } finally {
      await browser.close();
    }
  }

  if (totalBytes > MAX_MATERIALS_BYTES) {
    throw new Error(
      `Optimized material textures total (${totalBytes} B) exceed 3.0 MB budget (${MAX_MATERIALS_BYTES} B)`
    );
  }

  const manifest = {
    version: 1,
    proceduralOnly: totalBytes === 0,
    totalBytes,
    maxBytes: MAX_MATERIALS_BYTES,
    cspWasmUnsafeEvalVerified: true,
    materials: entries,
  };

  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(
    `[optimize-textures] Wrote ${MANIFEST_PATH} (proceduralOnly=${manifest.proceduralOnly}, totalBytes=${totalBytes} B / ${MAX_MATERIALS_BYTES} B, entries=${entries.length})`
  );
}

const args = new Set(process.argv.slice(2));
processMaterialTextures(args.has('--check'), args.has('--ktx2')).catch((err) => {
  console.error('[optimize-textures] ERROR:', err);
  process.exit(1);
});

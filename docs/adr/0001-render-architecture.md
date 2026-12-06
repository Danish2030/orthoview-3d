# ADR-0001: Shared Three.js WebGL2 Render Architecture (`src/render/`)

**Status:** Proposed (Stage 0 Plan — awaiting user approval)  
**Date:** 2026-12-07  
**Branch:** `phase-cd-experience` (`main@59f304c`)  
**Target Stack:** React `^18.3.1`, TypeScript `^5.3.3`, Vite `^5.1.4`, Three.js `^0.160.0` (verified `REVISION: '160'`)

---

## 1. Context & Verified Technical Constraints

VectorDesk currently mounts multiple standalone Three.js scenes directly inside React components (`Viewport3D.tsx`, `ViewCanvas2D.tsx`, `FloorPlan3DCanvas.tsx`, `Staircase3DCanvas.tsx`), each creating its own `WebGLRenderer`, lights, `ResizeObserver`, and `dispose()` cleanup:

- **Context duplication & rebuild churn:** Editing a room in `FloorPlan3DCanvas.tsx:38-183` or staircase parameter in `Staircase3DCanvas.tsx:50-340` unmounts and reconstructs an entire `WebGLRenderer` context instead of updating scene geometry inside a persistent `RenderHost`. Mounting Academic `Viewport3D` alongside `OrthographicSheet` (`4 × ViewCanvas2D`) simultaneously opens **5 concurrent `webgl2` contexts**.
- **Un-merged baseline draw calls:** Even with flat boxes, Pro `2BHK` creates individual `BoxGeometry` + `Mesh` instances per wall segment/opening span (`120` draw calls for `1,428` triangles on baseline measurement).
- **Missing tone mapping & IBL in Pro scenes:** `FloorPlan3DCanvas` and `Staircase3DCanvas` omit `toneMapping`, `outputColorSpace` normalization, and `PMREMGenerator` environment lighting (`RoomEnvironment`), while `Blueprint` dark walls (`0x27272a`) blend into the slab (`0x1e293b`).
- **Installed Three.js r160 API verification (`node_modules/three`):**
  - `THREE.ACESFilmicToneMapping` (`4`), `THREE.AgXToneMapping` (`6`), `THREE.SRGBColorSpace` (`'srgb'`), `THREE.NoColorSpace` (`''`) are present.
  - `three/examples/jsm/` includes `RoomEnvironment`, `Sky`, `CSM`, `Line2`/`LineMaterial`, `BufferGeometryUtils.mergeGeometries`, `PointerLockControls`, `EffectComposer`, `RenderPass`, `GTAOPass`, `SSAOPass`, `SAOPass`, `UnrealBloomPass`, `SMAAPass`, and `OutputPass` (supports `AgXToneMapping` and `ACESFilmicToneMapping`).
  - **Two upstream r160 `GTAOPass.js` defects identified by direct source inspection:**
    1. `GTAOPass.js:64` assigns `this.gtaoMaterial.definesPERSPECTIVE_CAMERA = ...` (missing `.` in `defines.PERSPECTIVE_CAMERA`), silently leaving `PERSPECTIVE_CAMERA` undefined unless corrected on instantiation.
    2. `GTAOPass.js:150-163` `dispose()` omits `this.gtaoMaterial.dispose()`, `this.blendMaterial.dispose()`, and internally created `this.depthTexture?.dispose()`.
  - **External ecosystem compatibility with `three@0.160.0` + `react@^18.3.1`:**
    - Latest `pmndrs/postprocessing@6.39.6` requires `three >= 0.168.0` (only legacy `6.36.0` supports `0.157.0..0.167.x`).
    - Latest `three-gpu-pathtracer@0.0.30` requires `three >= 0.187.0` and `react ^19.0.0`; only legacy `0.0.20` (`MIT`) supports `three >= 0.151.0` alongside `three-mesh-bvh >= 0.7.0` and `xatlas-web ^0.1.0`.

---

## 2. Architecture Decision

### Decision 1 — Consolidated `src/render/` Layer Owned via `RenderHost`

Centralize renderer lifecycle, demand-based scheduling, color management, resource tracking, quality scaling, and context recovery in `src/render/`:

- **`core/`:**
  - `RenderHost`: owns `THREE.WebGLRenderer` + canvas binding, keeps renderer alive across project edits (`scene` swaps without recreating WebGL context), and consolidates `ViewCanvas2D` offscreen captures.
  - `RenderLoop`: built on `createOnDemandLoop` (`threeLifecycle.ts`) with world-unit-aware damping convergence checks (`distanceToSquared` scaled appropriately for millimeter Pro scenes vs centimeter Academic scenes), `IntersectionObserver`, `visibilitychange`, zero idle rAF ticks, and instant snap under `prefers-reduced-motion`.
  - `QualityManager`: probes WebGL2 capability, `maxTextureSize`, `hardwareConcurrency`, `deviceMemory`, and `(pointer: coarse)` mobile hint; runs pure tier transition `(samples, currentTier) -> nextTier` (auto-downgrade when 90-frame p95 exceeds `24 ms`, manual override persisted).
  - `ResourceTracker`: tracks every `BufferGeometry`, `Material`, `Texture`, `WebGLRenderTarget`, `EffectComposer`, `PMREMGenerator`, and JSM pass — including an explicit wrapper disposing `GTAOPass`'s leaked `gtaoMaterial`, `blendMaterial`, and `depthTexture`. Dev/E2E introspection (`renderer.info.memory/render` + tracker counts) exposed **only** under `import.meta.env.VITE_E2E === 'true'`.
  - `ContextLoss`: intercepts `webglcontextlost` (`preventDefault()`) / `webglcontextrestored` with clean user notice and deterministic rebuild from project state.
  - `ColorManagement`: enforces `outputColorSpace = SRGBColorSpace`, linear `NoColorSpace` on data maps (normal, roughness, metalness, AO), `SRGBColorSpace` on color/emissive maps, and single-pass `OutputPass` tone mapping (`ACESFilmicToneMapping` default; `AgXToneMapping` option evaluated alongside UI contrast).

### Decision 2 — Built-in `three/examples/jsm` Post-Processing Stack

- **Choice:** Use built-in `three/examples/jsm/postprocessing/` (`EffectComposer` with `HalfFloatType` target, `RenderPass`, patched r160 `GTAOPass` or `SSAOPass`, HDR-thresholded `UnrealBloomPass` `>= 1.05`, `SMAAPass`, `OutputPass`) rather than adding external `postprocessing` or silently upgrading `three`.
- **Rationale:** Zero external npm dependency, `MIT` license alignment, zero CSP/worker impact, and verified support for `AgX` & `ACESFilmic` inside r160 `OutputPass`.
- **Low-tier bypass:** `Low` renders directly to the screen framebuffer (zero composer overhead) and preserves crisp `Technical` line mode completely untouched by AO/Bloom.

### Decision 3 — Asset Pipeline, Procedural Fallbacks & Chunk Splitting

- **No runtime hotlinking / offline guarantee:** Procedural `CanvasTexture` + `DataTexture` generators (`materials/procedural.ts`) synthesize albedo, roughness, and normal detail for all 14 core surface types so `Realistic` renders cleanly with **zero downloaded files**.
- **Texture compression (`scripts/optimize-textures.mjs`):** Author WebP (`albedo`/`emissive`, compact `<= 1024 px` + `512 px` Low cap) and lossless PNG (`NoColorSpace` normal/roughness/AO) plus validated `manifest.json` (`{ id, files, tileSizeM, colorSpace, bytes, hash, license }`). Avoid runtime Basis/KTX2 WASM decoders unless self-hosted transcoders prove faster loading under strict `vercel.json` CSP cleanly inside Stage 4.
- **Lazy bundle separation:** Isolate `vendor-three`, `render-core` (`Technical` + `Shaded` baseline), and `render-pack` (dynamic `import()` loaded only on first `Shaded`/`Realistic` opt-in) via `vite.config.ts` `manualChunks` so the Landing payload grows by at most `+10%`.
- **Determinism:** Use seeded PRNG (`mulberry32`) for foliage scatter, surface noise seeds, and layout variation so automated screenshot regression tests remain deterministic.

### Decision 4 — Stage 9 Opt-In Path-Tracing Evaluation Gate

- **Do NOT install `three-gpu-pathtracer` in Stages 0–8.**
- **Stage 9 Spike:** Evaluate `three-gpu-pathtracer@0.0.20` (`MIT`) in an isolated desktop-only lazy chunk behind an opt-in toggle (`Ultra` mode), testing WebGL2 float targets, BVH build memory, `xatlas-web` WASM CSP behavior (`'wasm-unsafe-eval'`), cancel/abort, and zero-leak cleanup.
- **Fallback if unviable:** Document exact blockers in `docs/render-architecture.md` and skip path tracing cleanly rather than upgrading `three` unexpectedly or shipping unstable experimental GPU code. `"Ultra"` UI copy must honestly match what is actually implemented.

### Decision 5 — Optional Schema Evolution (`__vdSchema`)

- Add optional `render?: { mode, quality, exposure, time, materials, furniture, site, cameraBookmarks }` inside `ProProjectState`, clamped and defaulted on read (`mode: 'technical'`, `quality: 'auto'`) so all `tests/fixtures/legacy/*.json` payloads upgrade seamlessly.
- Preserve `__vdSchema = 1` while `render` properties remain purely additive/optional; increment to `__vdSchema = 2` alongside immutable `vectordesk-pro-project.backup-pre-v2` safeguards and updated `docs/ROLLBACK.md` only if/when incompatible storage shapes arrive.

---

## 3. Alternatives Considered & Trade-offs

| Option                                                                                              | Pros                                                         | Cons                                                                                                       | Decision                                                  |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Upgrade `three` to `0.17x+` + latest `pmndrs/postprocessing` + `three-gpu-pathtracer@0.0.30`        | Newer built-in pathtracer/GTAO fixes                         | Breaks `react@^18.3.1` peer constraint (`pathtracer@0.0.30` wants React 19), widens bundle/regression risk | **Rejected** without explicit upgrade ADR & user sign-off |
| `three@0.160.0` JSM `EffectComposer` + patched `GTAOPass` wrapper + isolated Stage 9 evaluation     | Zero new runtime dependencies, `MIT` clean, tiny CSP surface | Requires 5-line r160 `GTAOPass` define & disposal wrapper                                                  | **Adopted**                                               |
| Single `WebGLRenderer` per React component (`Viewport3D`, `ViewCanvas2D`, `FloorPlan`, `Staircase`) | Simpler local React `useEffect`                              | Exhausts browser WebGL context caps (`5+` concurrent), destroys GPU buffers on minor state edits           | **Replaced** by `RenderHost` in Stages 3 & 8              |

---

## 4. Verification & Reversibility

- Every incremental stage migrating off legacy component renderers passes `npm run verify:all`, WebGL `WEBGL_lose_context` recovery tests, 20-switch `ResourceTracker` baseline return assertions (`VITE_E2E` only), zero-idle-rAF assertions, and perceptual visual checks.
- Reversible cleanly per stage via additive `Technical | Shaded | Realistic` routing (`Technical` remains unaltered default throughout).

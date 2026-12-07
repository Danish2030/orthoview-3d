# ADR-0001: Shared Three.js WebGL2 Render Architecture (`src/render/`)

**Status:** Proposed (Stage 0 Plan v1.1 — awaiting user approval)  
**Date:** 2026-12-07  
**Branch:** `phase-cd-experience` (`main@59f304c`)  
**Target Stack:** React `^18.3.1`, TypeScript `^5.3.3`, Vite `^5.1.4`, Three.js `^0.160.0` (verified `REVISION: '160'`)

---

## 1. Context & Measured Technical Constraints (`main@59f304c`)

Real telemetry and inspection of installed `three@0.160.0` revealed five concrete architectural constraints:

1. **Multi-Context Explosion (`S-3`):** Mounting Academic `Viewport3D` alongside `OrthographicSheet` (`4 × ViewCanvas2D`) opens **5 concurrent `webgl2` contexts** (`1` main + `4` sheet canvases). Editing parameters in `FloorPlan3DCanvas.tsx` or `Staircase3DCanvas.tsx` destroys and reallocates an entire `WebGLRenderer` context instead of reusing a persistent host (`478 -> 976` cumulative WebGL buffers across preset switches).
2. **Un-merged Baseline Geometry (`S-5`):** Pro `FloorPlan3DCanvas.tsx:138-149` instantiates separate `BoxGeometry` + `Mesh` objects per wall segment/opening span, producing **`120–125` draw calls per frame** for only `1,428–1,488` triangles — already breaking the `<= 80` Low-tier draw-call ceiling before adding realism.
3. **Millimetre Camera Coordinates & Damping Tail (`S-4`, `S-7`, `A12`):** Existing Pro 3D canvases work directly in millimetres (`camera ~ 10,000 mm`) while `threeLifecycle.ts:135-137` uses a fixed world-space convergence check (`prevCamPos.distanceToSquared(camera.position) > 1e-7`). Because `OrbitControls` exponential damping tails exceed `1e-7 mm²` for seconds after drag release, every tested scene (`Academic`, `Floor Plan`, `Staircase`) recorded **`23–50` idle render frames over `2s` even `4.5s` after mouseup**.
4. **Installed Three r160 Upstream APIs & `GTAOPass.js` Bugs (`S-6`):**
   - Verified present in `node_modules/three`: `ACESFilmicToneMapping` (`4`), `AgXToneMapping` (`6`), `SRGBColorSpace`, `NoColorSpace`, `RoomEnvironment`, `Sky`, `CSM`, `Line2`/`LineMaterial`, `BufferGeometryUtils.mergeGeometries`, `PointerLockControls`, `EffectComposer`, `RenderPass`, `GTAOPass`, `SSAOPass`, `SAOPass`, `UnrealBloomPass`, `SMAAPass`, and `OutputPass`.
   - **Verified `three@0.160.0/examples/jsm/postprocessing/GTAOPass.js` bugs:**
     - Line `64`: typo `this.gtaoMaterial.definesPERSPECTIVE_CAMERA = ...` leaves `PERSPECTIVE_CAMERA` unset.
     - Lines `150–163`: `dispose()` omits `this.gtaoMaterial.dispose()`, `this.blendMaterial.dispose()`, and internally created `this.depthTexture?.dispose()`.
5. **External Library Compatibility (`A4`, `A13`):**
   - `three-gpu-pathtracer@0.0.30` requires `three >= 0.187.0` and `react ^19.0.0`, incompatible with VectorDesk's `three@^0.160.0` + `react@^18.3.1`.
   - `pmndrs/postprocessing@6.39.6` requires `three >= 0.168.0`.

---

## 2. Architecture Decisions (Amended by v1.1 `A1`–`A17`)

### Decision 1 — Single Shared Renderer (`RenderHost`) & Scene-Boundary Metre Conversion (`S-3`, `S-4`, `S-7`, `A12`)

- **Shared `RenderHost` (`src/render/core/RenderHost.ts`):** Owns a persistent `THREE.WebGLRenderer`, handles `webglcontextlost`/`webglcontextrestored` (`ContextLoss.ts`), and migrates `FloorPlan3DCanvas`, `Staircase3DCanvas`, and `Viewport3D`.
- **Consolidate Academic 5-Context Sheet (`S-3`):** Replace the `4` separate `WebGLRenderer` instances in `ViewCanvas2D.tsx` with a single shared renderer using **`renderer.setViewport` / `renderer.setScissor`** (or blitted offscreen captures onto `2D` canvases from one shared offscreen renderer), capping concurrent `webgl2` contexts in `#/studio` at **`<= 2`** (ideally `1` when single-host captured) — verified under forced `WEBGL_lose_context`.
- **Strict Unit Boundary (`A12` / `S-7`):** Keep all CAD/project state (`rooms`, `buildingLevels`, `columnGrid`, `staircase`, `sitePlot`, `mepNodes`, metrics, DXF/SVG exporters, legacy fixtures) cleanly in **millimetres (`mm`)**. Convert **once at the `src/render/scenes/` boundary (`MM_TO_M = 0.001`)** so camera `near`/`far` (e.g. `0.1 m`–`500 m`), shadow frustums, `shadow.bias`/`normalBias`, `tileSizeM`, and OrbitControls scale cleanly in real **metres**. Add unit tests verifying pure conversion math.
- **Scale-Independent `RenderLoop` (`S-4`):** Replace hardcoded `1e-7` world-distance check with normalized angular + metre-scaled convergence threshold and damped-tail termination. **Acceptance Gate:** `0` rendered frames in the `1 s` window after the last control change + damping settle across all scenes.
- **Static Mesh Merging (`S-5`):** Merge static wall, slab, and opening frame spans per material via `BufferGeometryUtils.mergeGeometries` inside `buildingScene.ts` while preserving picking metadata for interactive highlights cleanly via material groups/overlay highlights. **Gate:** `Floor Plan <= 80` draw calls on `Low` tier before any new PBR materials.

### Decision 2 — Tone Mapping, Composer AA, Wrapped GTAO & Strict Bloom (`S-6`, `A7`, `A8`, `A9`, `A15`)

- **Tone Mapping (`A7`):** `ACESFilmicToneMapping` (`exposure = 1.0`, clamped `[0.25, 2.5]`) is the default. Evaluate `AgXToneMapping` (`6`) only after capturing a **side-by-side comparison** in Stage 3; apply tone mapping once in `OutputPass` (or direct renderer on `Low`).
- **Anti-Aliasing (`A8`):** Enable **`SMAAPass`** inside `EffectComposer` on `Medium`/`High` (with SMAA jitter off during deterministic captures per `A11`); enable hardware **`MSAA`** only when bypassing the composer (direct-to-screen tiers).
- **AO (`S-6`):** Wrap r160 `GTAOPass` in Stage 3 (`pass.gtaoMaterial.defines.PERSPECTIVE_CAMERA = camera.isPerspectiveCamera ? 1 : 0; pass.gtaoMaterial.needsUpdate = true;`) and dispose `gtaoMaterial`, `blendMaterial`, and internal `depthTexture` explicitly inside `ResourceTracker` — validated by a 20-switch GPU memory & program leak test — or keep AO disabled on `Low`/`Medium` and enabled on `High` only with clean leak verification.
- **Bloom (`A9`):** Use HDR-thresholded `UnrealBloomPass` (`threshold > 1.0`) **strictly** on emissive night luminaires/projectors. Only ship enabled if real daylight exterior screenshots prove sunlit walls/surfaces have zero bloom glow; otherwise disable bloom completely.
- **Float Target Browser Fallback (`A15`):** Probe `EXT_color_buffer_float` / `HalfFloatType` FBO completeness cleanly for Chrome, Edge, Firefox, and Safari/iOS `16.4+`; fall back cleanly to `UnsignedByteType` LDR pipeline when float targets are unsupported.

### Decision 3 — Path Tracing Deferred (`A4`) & Stage 9 Tiled Stills (`A14`)

- **Ultra Path Tracing Out of Scope on r160 (`A4`):** `three-gpu-pathtracer` is moved cleanly to [`docs/BACKLOG.md`](../BACKLOG.md) as **"requires a separate Three.js upgrade ADR"** (`three@^0.160.0` + `react@^18.3.1` conflict with latest pathtracer).
- **Stage 9 Stills (`A14`):** Deliver `1x`/`2x`/`4x` tiled hardware renders via `camera.setViewOffset` clamped `<= min(maxTextureSize, 4096)` per tile and `<= 64 MP` total, either **padding tiles cleanly (`borderPadPx`)** or **disabling screen-space passes (`GTAO`, `SMAA`)** during multi-tile captures so zero tile seams appear. Transparent PNG stills route through an explicit alpha path (`alpha: true`, `setClearAlpha(0)`, sky/backdrop hidden, premultiplied alpha edges verified).

### Decision 4 — Interactive Canvas Accessibility (`A5`)

- Never assign `role="img"` or `role="application"` (unless tested) to an interactive WebGL `<canvas>`.
- Attach `aria-label` + static `aria-describedby` textual building/solid summary to interactive canvases, expose keyboard camera control through **real toolbar buttons** (`orbit`, `zoom`, `reset`) plus key handlers on a focusable container, throttle any `aria-live` updates, reserve `role="img"` strictly for static `<img>`/thumbnail previews, verify with Axe, and record manual screen-reader test tasks.

### Decision 5 — CSP, WASM Decoders & Self-Hosted Fonts (`A13`, `S-2`)

- **CSP (`A13`):** Existing [vercel.json](../../vercel.json) already permits `script-src 'self' 'wasm-unsafe-eval'`. **`'unsafe-eval'` MUST NEVER be added.** Self-hosted `meshopt` WASM/JS decoders (Stage 4/6) are allowed only insofar as `'wasm-unsafe-eval'` satisfies Chromium, Firefox, and Safari/iOS `16.4+` with zero CSP violation events in Playwright (`smoke.spec.ts`).
- **Fonts (`S-2`):** Stage 1 replaces Google Fonts `<link>` tags with self-hosted Latin `.woff2` files for **at most two font families** (`Inter` variable + `JetBrains Mono`), `font-display: swap`, and `<link rel="preload" as="font" crossorigin>`, within a strict **separate `<= 60 kB` first-load `.woff2` budget** (dropping unused `Plus Jakarta Sans` unless proven under budget).
- **Schema Preservation (`A10`):** Fix `sanitizeProProject` (`src/types/pro.ts:1211-1226`) so unknown fields survive load/sanitize/save round-trips unchanged (with dedicated unit test). Additive `render?: ...` properties retain `__vdSchema = 1`; non-additive schema changes bump `__vdSchema`, create `vectordesk-pro-project.backup-pre-v<N>`, and update `docs/ROLLBACK.md`.

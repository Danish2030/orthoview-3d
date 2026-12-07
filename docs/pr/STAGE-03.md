# Stage 3 PR Body & Pre-Coding Plan — Render Foundation (`S-3` .. `S-7`, `A3`, `A7` .. `A9`, `A12`, `A15`)

**Compare / Open PR URL:** https://github.com/Danish2030/orthoview-3d/compare/main...phase-cd-stage-3?expand=1  
**Base Branch:** `main` (`fb3782c`)  
**Head Branch:** `phase-cd-stage-3`

---

## Pre-Coding Stage 3 Plan (Recorded Before Editing Source Code)

### A. Architectural Scope (`STAGE 3 ONLY`)

1. **`src/render/core/` Infrastructure (`S3-01`, `S-7`, `A7`, `A12`, `A15`):**
   - `units.ts`: Canonical scene-boundary conversion (`MM_TO_M = 0.001`, `M_TO_MM = 1000`, finite bounds helpers) keeping all stored project JSON/CAD state strictly in millimetres while rendering WebGL scenes in metres.
   - `ColorManagement.ts`: Enables `THREE.ColorManagement.enabled = true`, enforces `SRGBColorSpace` output, defaults to `ACESFilmicToneMapping` (`exposure = 1.0`), and exposes `AgXToneMapping` comparison toggle (`A7`).
   - `QualityManager.ts`: Resolves `auto | low | medium | high` preferences against WebGL2 + `EXT_color_buffer_float` / `HalfFloatType` / hardware capability probes, degrading cleanly to `UnsignedByteType` LDR render targets or `'technical-only'` 2D SVG fallback when WebGL2 is unavailable (`A15`).
   - `ResourceTracker.ts`: Tracks `BufferGeometry`, `Material`, `Texture`, `WebGLRenderTarget`, and disposable helper handles for deterministic teardown.
   - `ContextLoss.ts`: Central `webglcontextlost` (`preventDefault()`, pause render loop) and `webglcontextrestored` (rebuild/re-invalidate) coordinator.
   - `RenderLoop.ts`: Scale-normalized camera/target convergence replacing the scale-dependent `1e-7` distance check (`S-4`), bounded damping tail termination, `IntersectionObserver` + `visibilitychange` pausing, and strict **`0` idle renders in the `1 s` window after settle**.
   - `RenderHost.ts`: Persistent multi-mode renderer host owning lifecycle, resizing, post-processing integration, and a read-only `VITE_E2E`-gated telemetry handle (`window.__vdRenderProbe`).

2. **Academic Shared WebGL Renderer (`S3-02`, `S-3`):**
   - `SharedAcademicRenderer.ts`: Consolidates Academic Studio's `5` concurrent `webgl2` contexts (`Viewport3D` + `4 × ViewCanvas2D`) onto **1 shared `WebGLRenderer`** using `setViewport` / `setScissor` (`scissorTest = true`) and synchronous 2D canvas blitting (`ViewCanvas2D`), preserving `role="img"` on orthographic sheet previews while keeping `A5` interactive semantics (`aria-label` + `aria-describedby`) on `Viewport3D`.

3. **Merged Floor Plan Geometry, Lighting, Procedural PBR & Post (`S3-04`..`S3-07`, `S-5`, `S-6`, `A3`, `A8`, `A9`):**
   - `src/render/scenes/buildingScene.ts`: Converts walls/slabs/frames/glazing at `MM_TO_M = 0.001` (`S-7`) and merges static spans per material group using `BufferGeometryUtils.mergeGeometries` so Floor Plan `Low` tier renders well within **`<= 80` draw calls** (`S-5`).
   - `src/render/lighting/StudioLighting.ts`: Neutral `RoomEnvironment` PMREM + metre-fitted `DirectionalLight` `PCFSoftShadowMap` shadows for `Shaded` / `Realistic` modes (`ACESFilmicToneMapping` default).
   - `src/render/materials/procedural/ProceduralMaterials.ts`: Seeded (`mulberry32`) deterministic offline `CanvasTexture` PBR maps (stucco concrete, warm plaster, timber frame, glazed glass, tiled floor) mapped with world-space metre UVs for `Realistic` mode.
   - `src/render/post/SafeGTAOPass.ts` & `PostPipeline.ts`: Fixes r160 `GTAOPass.js` (`defines.PERSPECTIVE_CAMERA`, full disposal of `gtaoMaterial`, `blendMaterial`, and `depthTexture`), routes `SMAAPass` strictly inside `EffectComposer` on `Medium`/`High` (`MSAA` direct on `Low` per `A8`), keeps `UnrealBloomPass` (`threshold > 1.0`) disabled on daylight surfaces (`A9`), and falls back cleanly to `UnsignedByteType` (`A15`).
   - `ViewportRenderModeControl.tsx` & `FloorPlan3DCanvas.tsx`: Exposes **`Technical | Shaded | Realistic`** mode selection (`A3`), persists selection via `WorkspaceSettings`, and migrates `FloorPlan3DCanvas` & `Viewport3D` cleanly onto `src/render/`.
   - Lazy code-splitting in `vite.config.ts` so `Landing` entry transfer stays `<= +10%`.

4. **CI Split & Automated Stage 3 Verification (`S3-08`):**
   - Split `tests/e2e/accessibility.spec.ts` into separate `blueprint` and `paper` test blocks so CI stays well below `180 s`.
   - Add Vitest + Playwright E2E coverage for `MM_TO_M` conversion, `QualityManager` fallbacks, `SafeGTAOPass` disposal, `RenderLoop` `0` idle renders, `<= 80` Low-tier draw calls, 20-switch `ResourceTracker` / `renderer.info.memory` leak verification (`VITE_E2E`), `5 -> 1` Academic shared renderer, and `WEBGL_lose_context` recovery.

---

### B. Expected Screenshot Diffs (`390×844`, `768×1024`, `1440×900` × `blueprint` & `paper`)

1. **`pro-floor-plan` (`desktop-1440`, `tablet-768`, `mobile-390` × `blueprint` & `paper`):**
   - **Viewport mode control (`A3`):** `ViewportRenderModeControl` now displays **`Technical | Shaded | Realistic`** instead of `Technical` alone.
   - **`Technical` (default):** Same clean orthographic architectural massing & crisp neutral edges on Floor Plan, with merged geometry in metres (`S-5`, `S-7`) — expected perceptual parity with Stage 2 renders outside the 3-segment mode switcher.
   - **`Shaded` (new):** Warm neutral `RoomEnvironment` IBL reflection tinting, cleaner `PCFSoftShadowMap` shadows, and matte clay wall tones without procedural grain.
   - **`Realistic` (new):** Procedural architectural masonry/stucco concrete, interior plaster, timber door/window frames, tiled slab slabs, and reflective sky-tinted glass panes.
2. **`academic-studio` (`desktop-1440`, `mobile-390` × `blueprint` & `paper`):**
   - Visual output of `Viewport3D` and the 4 `ViewCanvas2D` quadrants remains matching Stage 2 line weights and colors while backed by 1 shared `WebGLRenderer` (`S-3`).
3. **Unchanged Surfaces:**
   - `landing`, `academic-dashboard`, `pro-dashboard`, and the other 6 Pro modules (`column-grid` through `boq-schedule`) outside the 3-button mode control label in the shared shell header.

---

### C. Target Numeric Acceptance Gates

| Gate ID               | Acceptance Target                                                                                                | Verification Method                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| **S3-01 / S-7 / A12** | `MM_TO_M = 0.001` boundary accuracy                                                                              | Vitest unit suite (`renderCore.test.ts`)     |
| **S3-02 / S-3**       | Academic WebGL2 contexts consolidated `5 -> <= 1` (`setViewport`/`setScissor`) + `WEBGL_lose_context` recovery   | Playwright E2E (`render-foundation.spec.ts`) |
| **S3-03 / S-4**       | **`0` idle renders** in `1 s` window after control settle                                                        | Vitest + Playwright `VITE_E2E` probe         |
| **S3-04 / S-5**       | Floor Plan `Low` tier **`<= 80` draw calls** via `mergeGeometries`                                               | Vitest + Playwright `VITE_E2E` probe         |
| **S3-05 / S-6**       | **`0` leaked** geometries/textures/materials/targets across `20` mode/project switches (`SafeGTAOPass` disposal) | Vitest + Playwright `VITE_E2E` probe         |
| **S3-07 / A15**       | `EXT_color_buffer_float` -> `UnsignedByteType` & WebGL2 missing -> `Technical` fallback; Landing delta `<= +10%` | Vitest + Vite build bundle audit             |

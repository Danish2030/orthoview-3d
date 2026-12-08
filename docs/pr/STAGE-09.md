# Stage 9 PR Body & Pre-Coding Plan — Tiled High Stills, Transparent PNG, Turntable Video, IndexedDB Gallery & Photo Mode (`S9-01` .. `S9-05`, `A4`, `A14`, `A15`)

**Base Branch:** `phase-cd-stage-8` (`49b18b4`, stacked while PR #18 awaits merge; final Stage 7–13 rollup must be retargeted to `main` after PR #18 merges)  
**Head Branch:** `phase-cd-stage-9`

---

## Pre-Coding Stage 9 Plan (`STAGE 9 ONLY`)

### A. Architectural Scope & File Map

> Note (`A4`): Ultra path tracing (`three-gpu-pathtracer`) remains out of scope on `three@^0.160.0` (tracked in [`docs/BACKLOG.md`](../BACKLOG.md)). Stage 9 delivers **4x Tiled High-Quality hardware stills** (`<= 64 MP`) instead.

1. **Tiled High-Res Stills & Premultiplied-Alpha PNG Export (`S9-01`, `S9-02`, `A14`, `src/render/export/tiledCapture.ts`):**
   - Pure grid planner `computeTiledRenderPlan`: presets (`1x`, `2x`, `4x`, `Custom`), aspect ratios (`16:9`, `4:3`, `1:1`, `A3 3:2`), hard **`64 MP` (`64,000,000 px`) cap** with descriptive validation message, and hardware-clamped tile dimensions `<= min(renderer.capabilities.maxTextureSize, 4096)`.
   - Renders each tile via `camera.setViewOffset` with overlap padding (`borderPadPx`) or disabled screen-space passes (`GTAO` / `SMAA` skipped across multi-tile stitches per `A14` / `R-08`) using `RenderPass -> OutputPass` into an `RGBAFormat` render target so `ACESFilmicToneMapping` + exposure + `SRGBColorSpace` output match the live viewport identically.
   - Transparent PNG path sets `scene.background = null` (hiding sky dome & terrain plane while keeping architectural geometry), clears to `clearAlpha(0)`, and un-premultiplies FBO RGBA pixel rows before `2D Canvas` `putImageData` (`unpremultiplyRgbaBuffer`) to prevent dark silhouette/glass halos (`A14`).
   - Supports optional bottom-right project watermark, live tile progress, and cancellation between async tile yields.

2. **Turntable Video Capture with Codec Probe & Fallback (`S9-03`, `A15`, `src/render/export/videoCapture.ts`):**
   - `detectSupportedVideoMimeType()` probes `MediaRecorder.isTypeSupported` (`video/webm;codecs=vp9` -> `vp8` -> `video/mp4`) cleanly.
   - When `captureStream` or `MediaRecorder` or supported MIME codecs are unavailable (e.g. Safari/iOS variants or restricted sandboxes), returns `{ supported: false, reason }` without throwing uncaught exceptions (`A15`).
   - Deterministic orbital turntable stepping (`durationSec`, `fps`), estimated output size telemetry, progress callback, and cancellable `AbortController`.

3. **IndexedDB Render Gallery & Quota Handling (`S9-04`, `src/render/export/renderGalleryDb.ts`, `src/utils/storage.ts`):**
   - Dependency-free `IndexedDB` wrapper (`vectordesk-render-gallery`) storing rendered PNG/WebM blobs + thumbnail data URLs + camera metadata; **never stores renders inside `localStorage`**.
   - Surfaces `navigator.storage.estimate()` usage meter (`used / quota`), thumbnail grid preview, single delete, Export All JSON metadata + downloads, and graceful `QuotaExceededError` handling.
   - Mirrors compact gallery metadata summary into `collectStorageBackup()` (`src/utils/storage.ts`) so backups include gallery index metadata without bloating `localStorage`.

4. **Photo Mode, Optional Bokeh DOF & Imperative `RenderHost` Hooks (`S9-05`, `src/render/post/PostPipeline.ts`, `src/render/core/RenderHost.ts`, `src/types/pro.ts`, `src/components/pro/FloorPlan3DCanvas.tsx`, `src/components/pro/FloorPlanStudio.tsx`, `src/components/render/RenderExportModal.tsx`):**
   - Additive optional `ProRenderConfig.photo?: { exposure, fov, bokehEnabled, focusDistanceM, aperture, bookmarks }` keeping `__vdSchema = 1` (`A10`, legacy fixtures intact).
   - Optional Photo-Mode `BokehPass` (`three/examples/jsm/postprocessing/BokehPass.js`) cleanly disposed alongside `EffectComposer`; zero overhead when inactive.
   - Lazy-loaded `"Render & Photo"` studio dialog accessible from `FloorPlanStudio` toolbar (`0 B` added to Core Landing bundle).

---

### B. Expected Screenshot Diffs (`390×844`, `768×1024`, `1440×900` × `blueprint` & `paper`)

1. **`pro-floor-plan`:** Adds a compact `"Render & Photo"` action pill in the viewport toolbar; 3D canvas framing, materials, exterior, and interior scenes remain unchanged by default.
2. **Stage 9 Dedicated Captures:** Verify live Photo Mode (exposure / FOV / DOF / camera bookmark switching), 4x Tiled Render & Transparent PNG checkerboard preview, Turntable Video recorder panel, and IndexedDB Gallery quota meter.

---

### C. Target Stage 9 Acceptance Gates

| Gate ID       | Acceptance Target                                                                                   | Verification Method                                     |
| ------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| **S9-01/A14** | `computeTiledRenderPlan` `<= 64 MP`, `setViewOffset` tile stitching, seamless `GTAO/SMAA` exclusion | Unit (`src/__tests__/stage9RenderExport.test.ts`) + E2E |
| **S9-02/A14** | Transparent PNG `clearAlpha(0)` + `unpremultiplyRgbaBuffer` eliminates dark silhouette halos        | Unit (`stage9RenderExport.test.ts`) + E2E               |
| **S9-03/A15** | `MediaRecorder` `isTypeSupported` codec detection (`vp9/vp8/mp4`) + clean unsupported fallback      | Unit + E2E (`tests/e2e/stage9-render-export.spec.ts`)   |
| **S9-04**     | IndexedDB render gallery quota meter + `QuotaExceededError` handling + metadata in storage backup   | Unit (`stage9RenderExport.test.ts`) + `storage.ts`      |
| **S9-05/A4**  | Photo Mode (exposure, FOV, optional DOF, bookmarks, reset); Ultra remains out of scope (`BACKLOG`)  | Unit + E2E + `verify:all -- --skip-legacy-build`        |

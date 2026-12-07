# Stage 4 PR Body & Pre-Coding Plan — Materials & Texture Pipeline (`S4-01` .. `S4-04`, `A10`, `A13`)

**Compare / Open PR URL:** https://github.com/Danish2030/orthoview-3d/compare/phase-cd-stage-3...phase-cd-stage-4?expand=1  
**Base Branch:** `phase-cd-stage-3` (`60d4a64`) _(stacked on Stage 3 Render Foundation; retarget to `main` if Stage 3 merges first)_  
**Head Branch:** `phase-cd-stage-4`

---

## Pre-Coding Stage 4 Bundle Audit (`phase-cd-stage-3 @ 60d4a64`)

Measured from `npm run build` (`vite build`) and `npm run analyze` (`vite build --mode analyze` -> `dist/stats.html`) before writing any Stage 4 code:

- **Core Landing Transfer (`index.html` + `index-*.js` + `vendor-react-*.js` + `index-*.css`):** **`100,920 B` (`100.92 kB` gz)** against **`101,549 B` (`101.5 kB` gz)** ceiling (`+9.32%` over Stage 0 `92,319 B`; only **`629 B`** headroom).
- **Full Landing App Shell (incl. `vendor-icons-*.js` `10,573 B` gz):** `111,493 B` gz vs `112,711 B` cap (`+8.81%`).
- **Fonts (`inter-latin-wght-normal.woff2` `48,256 B` raw):** tracked separately (`<= 60 kB` `.woff2` ceiling).
- **Lazy Chunks Already Isolated (`0 B` in `dist/index.html` preloads):** `render-core` (`68,208 B` gz), `vendor-three` (`152,115 B` gz).

### 1. Five Largest Contributors to the Core Entry Chunk (`assets/index-*.js`, `140.81 kB` raw / `42.33 kB` minified gz; `255,038 B` / `60,668 B` pre-minification sum in `dist/stats.html`)

| Rank | Module (`assets/index-*.js`)             | Unminified Raw | Unmin Module Gzip (`stats.html`) | Approx Minified Gzip | Role & Deferrability                                                                                                             |
| ---- | ---------------------------------------- | -------------- | -------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `src/App.tsx`                            | `55,843 B`     | `10,216 B`                       | `~7.1 kB`            | Root router + recovery banner + inline `view === 'studio'` JSX (`~300` lines) + `ResetProjectModal` + static non-Landing imports |
| 2    | `src/types/pro.ts`                       | `30,670 B`     | `6,813 B`                        | `~4.7 kB`            | `DEFAULT_PRO_PROJECT`, `buildColumnGridFromRooms`, and `sanitizeProProject` loaded on mount for global storage recovery check    |
| 3    | `src/components/HeroProjectionStage.tsx` | `27,699 B`     | `6,656 B`                        | `~4.6 kB`            | Landing `#/` hero interactive isometric animation stage (required on Landing)                                                    |
| 4    | `src/utils/questionParser.ts`            | `17,208 B`     | `4,747 B`                        | `~3.3 kB`            | B.Tech word-problem NLP parser statically imported in `App.tsx` solely for `handleQuickSolveFromDashboard` (unused on `#/`)      |
| 5    | `src/components/LandingPage.tsx`         | `27,860 B`     | `4,462 B`                        | `~3.1 kB`            | Landing `#/` marketing & CTA UI (required on Landing)                                                                            |

_(Honorable #6–#10 inside `assets/index-*.js` unused on `#/`: `src/utils/proPresets.ts` `15,361 B` / `2,552 B` unmin gz; `ErrorBoundary.tsx` `10,611 B` / `2,069 B` unmin gz; `src/data/solidPresets.ts` `5,567 B` / `1,690 B` unmin gz; `src/utils/examBank.ts` `5,492 B` / `1,668 B` unmin gz; `src/utils/proGallery.ts` `6,095 B` / `1,668 B` unmin gz.)_

### 2. Deferrals & `'render-pack'` Split Plan (Recovering `> 5 kB` gz Headroom)

1. **Dynamic import `src/utils/questionParser.ts` inside `App.tsx:handleQuickSolveFromDashboard`:** removes `17,208 B` raw (`~3.1–3.4 kB` minified gz) from `index-*.js`.
2. **Move `proGallery` + `proPresets` ownership from `App.tsx` into lazy `ProDashboard.tsx`:** `ProDashboard` already imports `proGallery.ts` / `proPresets.ts` and has internal gallery handlers; moving gallery ownership out of `App.tsx` removes `21,456 B` raw (`~2.7–3.0 kB` minified gz) from `index-*.js`.
3. **Extract lazy `AcademicStudioView` + `ResetProjectModal` out of `App.tsx`:** moves the inline `view === 'studio'` JSX (`~300` lines + `useViewportKeyboard` + `ErrorBoundary` wrap) and `isResetProjectModalOpen` dialog out of `index-*.js` into lazy route/modal chunks (`~2.5–3.2 kB` minified gz).
4. **Isolate Stage 4 assets into lazy `'render-pack'` (`vite.config.ts` `manualChunks`):** `src/render/materials/**`, `src/render/assets/**`, and `MaterialPicker` stay strictly outside Core Landing (`0 B` entry impact).

- **Estimated Core Landing Headroom Recovered:** **`~8.3–9.6 kB` gz** (well above `5 kB` -> Core Landing drops cleanly to `~91.3–92.6 kB` gz, eliminating any need to raise the `101.5 kB` ceiling).

---

## Pre-Coding Stage 4 Plan (`STAGE 4 ONLY`)

### A. Architectural Scope

1. **CSP Verification (`A13`):**
   - Verified `vercel.json` line 9 explicitly includes `script-src 'self' 'wasm-unsafe-eval'; ... worker-src 'self' blob:;` without `'unsafe-eval'`. Any optional KTX2/meshopt transcoding flag in `scripts/optimize-textures.mjs` verifies `'wasm-unsafe-eval'` before emitting decoders; default offline procedural + WebP/PNG pipeline emits zero external `.wasm` blobs.

2. **PBR Material Library & Procedural Fallbacks (`src/render/materials/library.ts`, `src/render/materials/procedural/ProceduralMaterials.ts`):**
   - Author **`15` calibrated architectural PBR presets** covering all required categories (`brick-clay`, `plaster-warm`, `plaster-white`, `rcc-concrete`, `tile-porcelain`, `marble-granite`, `timber-floor`, `timber-door`, `glass-clear`, `brushed-steel`, `aluminium-frame`, `roof-tile`, `grass`, `asphalt`, `fabric`).
   - Every preset defines `roughness`, `metalness`, `visualReason`, `tileSizeM` (metres), `defaultColorHex`, `paintable`, `supportedSurfaces`, and a seeded (`mulberry32`) **zero-download procedural `CanvasTexture` generator** (albedo sRGB + roughness NoColorSpace).
   - Glass uses tier-gated `MeshStandardMaterial` (Low) / `MeshPhysicalMaterial` Fresnel+IOR (Medium) / `transmission` (High) — never transmission on Low.

3. **Pure World-Space Metre UVs (`src/render/materials/uv.ts`):**
   - Implement pure deterministic `computeWorldSpaceBoxUV(xM, yM, zM, nx, ny, nz, tileSizeM)` and `applyWorldSpaceBoxUVs(geometry, tileSizeM)` using world coordinates in metres divided by `tileSizeM`, choosing the box axis from face normals.
   - Guarantees constant real-world texel scale across varying wall lengths and bit-exact seam continuity across adjoining piers and lintels.

4. **Texture Optimization Pipeline & Manifest Loader (`scripts/optimize-textures.mjs`, `src/render/assets/manifest.ts`, `src/render/assets/textureLoader.ts`, `public/render-pack/materials/manifest.json`):**
   - `scripts/optimize-textures.mjs` validates `vercel.json` `'wasm-unsafe-eval'`, processes optional CC0 textures placed in gitignored `assets-src/textures/<id>/` (`<= 1024 px` High/Medium, `<= 512 px` Low, SHA-256 checksums, `<= 3.0 MB = 3,145,728 B` budget), or emits a valid `proceduralOnly: true` (`0 B`) manifest when `assets-src/` is absent.
   - `manifest.ts` validates loaded JSON strictly (`version === 1`, same-origin `/render-pack/...` URLs only, finite bounds, `totalBytes <= 3_145_728`).
   - `textureLoader.ts` tracks textures in `ResourceTracker`, catches manifest/texture fetch or decode failures, falls back seamlessly to procedural materials, and emits a single non-blocking fallback notification hook (wired to `ToastHost` in `FloorPlanStudio`).

5. **Versioned Additive Schema, Undo/Redo & `MaterialPicker` UI (`src/types/pro.ts`, `src/hooks/useProProjectState.ts`, `src/components/render/MaterialPicker.tsx`, `src/components/pro/FloorPlanStudio.tsx`):**
   - **Schema Changes (`A10`):** Add purely optional `ProProjectState.render?: { materials?: Partial<Record<SurfaceId, PbrMaterialId>>; paintColors?: Partial<Record<SurfaceId, string>> }`. Because this is 100% additive/optional, `__vdSchema` remains `1` cleanly (`CURRENT_STORAGE_SCHEMA_VERSION = 1`), legacy fixtures (`v4.1.4.json`, `v4.1.5.json`, `03aa5a2.json`) migrate unchanged with `.backup-pre-v1` intact, and `'render'` is registered in `KNOWN_PRO_PROJECT_KEYS` while `_preservedUnknown` continues preserving unrecognized fields. Update `docs/ROLLBACK.md` with Stage 4 additive notes.
   - **Undo/Redo Coalescing:** Extend `useProProjectState.updateProProject` to accept optional `HistoryUpdateOptions` (`coalesceKey`) forwarded cleanly through `ProWorkspace` and `FloorPlanStudio` so discrete material picks create clean undo steps and color-tint drags coalesce inside `350 ms`.
   - **UI (`MaterialPicker`):** Add `Rooms | Materials` tab inside `FloorPlanStudio`'s right Inspector drawer/panel allowing per-surface material selection (`Exterior Wall`, `Interior Wall`, `Floor Slab`, `Frames & Doors`, `Window Glass`, `Plinth / Site`), paint/tint color picking on paintable plaster/fabric surfaces, live Realistic-mode shortcut, and Undoable Reset.

---

### B. Expected Screenshot Diffs (`390×844`, `768×1024`, `1440×900` × `blueprint` & `paper`)

1. **`pro-floor-plan` (`Technical` mode, default):**
   - Right Inspector header now shows compact `Rooms | Materials` tab switcher; Room Properties controls and canvas 2D/3D Technical appearance remain visually unchanged except the new `Rooms | Materials` toggle.
2. **`pro-floor-plan` (`Realistic` mode + `MaterialPicker` panel):**
   - Distinct procedural PBR surfaces visible across Exterior Wall (`Kiln Clay Brick` mortar & clay vs `Warm Plaster` / painted hex tint), `Board-Formed RCC Concrete` plinth, `Vitrified Porcelain Tile` / `Oak Timber Plank` / `Honed Granite` floors, `Teak Timber` / `Anodized Aluminium` frames, and `Float Glass` openings with seamless world-space metre UVs across piers and lintels.
3. **Unchanged Surfaces:**
   - `landing`, `academic-dashboard`, `academic-studio`, `pro-dashboard`, and the other 6 Pro modules (`column-grid` through `boq-schedule`).

---

### C. Target Stage 4 Acceptance Gates

| Gate ID          | Acceptance Target                                                                                                                                                                | Verification Method                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| **Bundle Audit** | Recover `>= 5 kB` gz in Core Landing (`<= 101.5 kB` cap); isolate `'render-pack'` lazy chunk (`0 B` Landing delta)                                                               | Vite build (`dist/`) + `dist/stats.html` audit      |
| **S4-01**        | `scripts/optimize-textures.mjs` validates `'wasm-unsafe-eval'` CSP, generates/verifies manifest `<= 3.0 MB` (`0 B` when procedural-only), documented in `docs/ASSET-LICENSES.md` | CLI check + unit manifest schema tests              |
| **S4-02**        | Pure world-space box UV (`tileSizeM`) maintains constant texel density and bit-exact pier/lintel seam continuity                                                                 | Vitest UV unit suite (`materialsPipeline.test.ts`)  |
| **S4-03**        | All `15` PBR presets render offline with `0` downloaded assets; network/manifest error triggers procedural fallback + non-blocking toast + `0` GPU leaks                         | Vitest fallback tests + Playwright CSP/fallback E2E |
| **S4-04 / A10**  | Additive `render.materials` + `render.paintColors` persist via `__vdSchema = 1`, integrate with `useHistory` undo/redo & coalescing, and load all 3 legacy fixtures cleanly      | Vitest + `legacy-migration` + Playwright E2E        |

---

### D. Implemented Stage 4 Architecture & Measured Final Results

1. **Bundle Audit & Deferrals Landing Recovery (Measured on Clean Production `dist/`):**
   - **Pre-Stage 4 Core Landing (`60d4a64`):** `100,920 B` gz vs `101,549 B` ceiling (`629 B` headroom).
   - **Post-Stage 4 Deferrals (`questionParser.ts` dynamic import, `proGallery`/`proPresets` moved to lazy `ProDashboard`, lazy `AcademicStudioView` + `ResetProjectModal`, `'render-pack'` split):**
     - **Core Landing (`index.html` `779 B` + `index-*.js` `33,283 B` + `index-*.css` `14,793 B` + `vendor-react` `43,063 B`):** **`91,918 B` (`91.92 kB` gz)** — **`-9,002 B` (`-9.00 kB`) vs Stage 3**, **`-0.43%` below Stage 0 (`92,319 B`)**, leaving **`9,631 B`** headroom under `101.5 kB`!
     - **Full Landing App Shell (`+ vendor-icons` `10,574 B` gz):** **`102,492 B` (`102.49 kB` gz, `+0.03%` vs Stage 0)**.
     - **Isolated Lazy Render Chunks (`0 B` in `dist/index.html` preloads):** `render-pack` **`7,038 B` gz** (`19,291 B` raw), `MaterialPicker` **`2,362 B` gz**, `render-core` **`66,692 B` gz**, `vendor-three` **`152,967 B` gz**.

2. **PBR Materials, World UVs, Pipeline & UI (`src/render/`, `scripts/`, `src/components/render/`):**
   - [`src/render/materials/library.ts`](../../src/render/materials/library.ts): `15` documented PBR presets across all `14` categories (`brick-clay`, `plaster-warm`, `plaster-white`, `rcc-concrete`, `tile-porcelain`, `marble-granite`, `timber-floor`, `timber-door`, `glass-clear`, `brushed-steel`, `aluminium-frame`, `roof-tile`, `grass`, `asphalt`, `fabric`) mapped to `6` architectural surfaces (`exterior-wall`, `interior-wall`, `floor-slab`, `opening-frame`, `opening-glass`, `plinth`).
   - [`src/render/materials/uv.ts`](../../src/render/materials/uv.ts): Pure `computeWorldSpaceBoxUV` & `applyWorldSpaceBoxUVs` anchored in metres / `tileSizeM` (bit-exact across adjoining piers/lintels and `GroundPlinth`).
   - [`src/render/materials/procedural/ProceduralMaterials.ts`](../../src/render/materials/procedural/ProceduralMaterials.ts): Seeded (`mulberry32`) deterministic procedural generator for all `15` materials (`0 B` external raster image files downloaded) with Low/Medium/High glass tier gating (`Standard` transparent on Low, `Physical` IOR/transmission on Medium/High) and custom hex tinting on paintable plasters & fabrics.
   - [`scripts/optimize-textures.mjs`](../../scripts/optimize-textures.mjs), [`public/render-pack/materials/manifest.json`](../../public/render-pack/materials/manifest.json), [`src/render/assets/manifest.ts`](../../src/render/assets/manifest.ts), & [`src/render/assets/textureLoader.ts`](../../src/render/assets/textureLoader.ts): Verifies `vercel.json` `'wasm-unsafe-eval'` CSP (`A13`), enforces `<= 3.0 MB` same-origin manifest policy, serves `proceduralOnly: true` (`0 B` external images) cleanly offline, and triggers a non-blocking `ToastHost` notice on manifest/texture failure.
   - [`src/types/pro.ts`](../../src/types/pro.ts), [`src/hooks/useProProjectState.ts`](../../src/hooks/useProProjectState.ts), [`src/components/render/MaterialPicker.tsx`](../../src/components/render/MaterialPicker.tsx), & [`src/components/pro/FloorPlanStudio.tsx`](../../src/components/pro/FloorPlanStudio.tsx): Additive `render?: { materials, paintColors }` validated on load (`__vdSchema` stays `1` per `A10`, `_preservedUnknown` untouched), undo/redo + color-drag coalescing, and per-surface `MaterialPicker` inspector tab.

3. **Real Texture Asset Size Statement (`0 B` External Images) & GPU Probe Re-Verification (`VITE_E2E=1`):**
   - **External Texture Files Used:** **`0 B`** (`proceduralOnly: true`, all `15` PBR presets synthesized deterministically via seeded CanvasTextures offline). Documented in [`docs/ASSET-LICENSES.md`](../ASSET-LICENSES.md) and [`docs/ROLLBACK.md`](../ROLLBACK.md).
   - **Render Probe (`VITE_E2E=1`):** Low tier Floor Plan **`9` draw calls** (`1,428` triangles), **`0` idle renders** over `1.2 s`, **`0` leaked geometries (`9 -> 9`) and `0` leaked textures (`2 -> 2`)** across `21` rapid High-tier switches (`PMREM RoomEnvironment` + renderer `_transmissionRenderTarget`).

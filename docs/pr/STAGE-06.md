# Stage 6 PR Body & Pre-Coding Plan — Interior Realism & Walkthrough (`S6-01` .. `S6-05`, `A5`, `A10`, `A11`, `A12`, `A13`)

**Base Branch:** `main` (`536bf6b`)  
**Head Branch:** `phase-cd-stage-6`

---

## Pre-Coding Stage 6 Plan (`STAGE 6 ONLY`)

### A. Architectural Scope

1. **Room-Type Interior Finishes & Canonical Cutout Joinery (`S6-01`, `src/render/scenes/interiorScene.ts`):**
   - Automatic room-category inference (`living`, `bedroom`, `kitchen`, `bath`, `shop`, `other`) driving default PBR floor, wall, ceiling, and skirting finishes — editable per room and per surface with full Undo/Redo (`useHistory`).
   - Perimeter skirting boards (`0.10 m × 0.018 m`) break cleanly at every canonical door opening derived directly from `buildFloorPlanGeometry` / `buildWall3DSegments` (zero overlay indicators).
   - Detailed doors (hinged timber leaves + brushed-steel lever handles, open in walkthrough for clear passage) and window mullions/transoms placed 1:1 inside canonical `buildWall3DSegments` openings.

2. **Procedural Furniture Catalog, Wall Snapping & AABB Collision (`S6-02`, `src/render/interior/furnitureCatalog.ts`):**
   - `10` calibrated architectural catalog items (`bed-queen`, `wardrobe`, `sofa-3seat`, `dining-set`, `tv-unit`, `kitchen-counter`, `wc-toilet`, `wash-basin`, `shower-enclosure`, `shop-counter`) rendered with procedural merged PBR geometry (`0 B` external asset downloads, strictly under the `<= 3.5 MB` interior sub-budget).
   - Pure snap-to-wall helper with configurable clearance and AABB collision detection against room walls and sibling furniture items.
   - Rooms smaller than a catalog item's minimum dimensions emit a structured non-blocking warning instead of crashing.
   - Deterministic (`mulberry32`) optional auto-layout button to populate all rooms cleanly in one click.

3. **Capped Shadowless Interior Lighting & Luminaires (`S6-03`, `A9`):**
   - Strictly capped at **`<= 4`** shadowless (`castShadow = false`) warm interior `PointLight`s per view, paired with emissive ceiling disc luminaires (`emissiveIntensity <= 0.85`, below HDR bloom threshold) and Stage 3's `SafeGTAOPass` ambient occlusion on `High` tier.

4. **First-Person Walkthrough Mode (`S6-04`, `A5`, `src/render/controls/walkthrough.ts`):**
   - Eye height strictly `1.6 m`, horizontal capsule radius `0.24 m` tested against solid wall/sill AABBs derived directly from `buildWall3DSegments` so solid walls block cleanly while door openings permit smooth room-to-room passage.
   - Supports `WASD` / arrow movement, pointer-lock mouse look with `Esc` exit, on-screen touch directional/look pad (`>= 44 px` targets), keyboard-accessible discrete stepper (`Forward / Back / Strafe / Turn / Room Jump`) with instant steps under `prefers-reduced-motion`, and automatic `0` idle renders when stationary (`S-4`).

5. **Additive Schema, Lazy UI & Performance Budgets (`S6-05`, `A10`, `A13`):**
   - Additive optional `ProRenderConfig.interior?: ProInteriorConfig` (`__vdSchema` stays `1`, `_preservedUnknown` preserved, all 3 legacy fixtures `v4.1.4`, `v4.1.5`, `03aa5a2` load unchanged).
   - Lazy-loaded `src/components/render/InteriorControls.tsx` (`Rooms | Materials | Exterior | Interior` inspector tab) and `'render-core'` chunk isolation keep Core Landing `<= 101.55 kB` gz (`0 B` render preload) and `vercel.json` CSP (`'wasm-unsafe-eval'`, no `'unsafe-eval'`) strictly intact.

---

### B. Expected Screenshot Diffs (`390×844`, `768×1024`, `1440×900` × `blueprint` & `paper`)

1. **`pro-floor-plan` (`Technical` & `Shaded` modes):**
   - Right Inspector tab bar gains a 4th compact tab (`Rooms | Materials | Exterior | Interior`); 3D toolbar adds an `Orbit | Walk` toggle button. Technical & Shaded 3D cutaway geometry remains unchanged.
2. **`pro-floor-plan` (`Realistic` mode + `Interior` tab / `Walkthrough`):**
   - Per-room PBR floor finishes, doorway-aware skirting, detailed door leaves/handles & window mullions, merged procedural furniture, ceiling luminaires + `<= 4` shadowless point lights, and first-person `1.6 m` eye-level HUD with keyboard/touch stepper.
3. **Unchanged Surfaces:**
   - `landing`, `academic-dashboard`, `academic-studio`, `pro-dashboard`, and the other 6 Pro modules.

---

### C. Target Stage 6 Acceptance Gates

| Gate ID               | Acceptance Target                                                                                                                                                                    | Verification Method                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| **S6-01**             | Room-type finishes (floor, walls, ceiling, skirting) + detailed doors/windows matching `buildWall3DSegments` cutouts 1:1                                                             | `src/__tests__/interiorWalkthrough.test.ts` |
| **S6-02**             | `10`-item furniture catalog (`<= 3.5 MB` sub-budget, `0 B` external), snap-to-wall, AABB wall/item collision, small-room warning (zero crash), deterministic auto-layout             | Unit + Playwright E2E                       |
| **S6-03**             | `<= 4` shadowless interior `PointLight`s + emissive luminaires (`<= 0.85` `A9`) + `GTAO`                                                                                             | `src/__tests__/interiorWalkthrough.test.ts` |
| **S6-04 / A5**        | Walkthrough `1.6 m` eye height, capsule wall collision, doorway passage, `WASD` + pointer lock (`Esc`), touch pad (`>= 44 px`), keyboard stepper, reduced-motion instant transitions | Unit + `tests/e2e/interior-realism.spec.ts` |
| **S6-05 / A10 / A13** | Core Landing `<= 101.55 kB` gz, interior pack `<= 3.5 MB`, High draw calls `<= 250`, `0` GPU leaks, strict CSP, `__vdSchema = 1` legacy fixtures intact                              | Vite build + Vitest + CI E2E                |

---

### D. Implemented Stage 6 Architecture & Measured Final Results

1. **Bundle & Asset Budget Verification (Measured on Clean Production `dist/`):**
   - **Core Landing (`index.html` `775 B` + `index-*.js` `34,451 B` + `index-*.css` `15,011 B` + `vendor-react` `43,128 B`):** **`93,365 B` (`91.18 KiB` / `93.37 kB` gz)** — **`+1.13%` vs Stage 0 (`92,319 B`)**, leaving **`8,185 B` (`8.19 kB`) headroom** under the `101.55 kB` ceiling.
   - **Full Landing App Shell (`+ vendor-icons` `11,824 B`):** **`105,189 B` (`105.19 kB` gz, `+2.66%` vs Stage 0)** under the `112.7 kB` cap.
   - **Isolated Lazy Chunks (`0 B` preloaded in `dist/index.html`):** `InteriorControls` **`3,150 B` gz**, `ExteriorControls` **`2,979 B` gz**, `render-pack` **`7,057 B` gz**, `render-core` **`81,343 B` gz**, `vendor-three` **`154,817 B` gz**.
   - **External Interior/Furniture Pack Asset Size (`S6-05`):** **`0 B`** (10 parametric procedural catalog models merged per PBR material bucket; well under the `<= 3.5 MB` interior sub-budget).
   - **CSP Compliance (`A13`):** `vercel.json` retains strict `script-src 'self' 'wasm-unsafe-eval'` with zero `'unsafe-eval'` and zero third-party requests.

2. **Quality & Verification Results:**
   - **Formatting (`prettier --check`):** **PASS**
   - **ESLint (`eslint .`, `jsx-a11y` `'error'`):** **PASS** (`0` errors, `0` warnings)
   - **TypeScript (`tsc --noEmit`):** **PASS** (`0` errors)
   - **Unit & Coverage (`vitest run --coverage`):** **PASS** — **`34` files / `153` tests passed (`0` skipped)**; V8 coverage `85.53%` Stmts / `79.18%` Branch / `88.15%` Funcs / `85.53%` Lines.
   - **Playwright E2E (`tests/e2e/interior-realism.spec.ts`):** Validates room floor finish overrides, deterministic Auto-Furnish, furniture rotation + Undo/Redo, `__vdSchema = 1` reload persistence, `1.6 m` walkthrough HUD with `>= 44 px` touch/keyboard stepper, `Esc` exit back to Orbit, and `<= 250` High-tier draw calls.

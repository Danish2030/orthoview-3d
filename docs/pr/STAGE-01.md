# Stage 1 PR Body & Pre-Coding Plan — Design System, Self-Hosted Fonts, Light Contrast, Standards Cleanup (`S-1`), Fonts Budget (`S-2`), & Sanitizer (`A10`)

**Compare / Open PR URL:** https://github.com/Danish2030/orthoview-3d/compare/phase-cd-experience...phase-cd-stage-1?expand=1  
**Base Branch:** `phase-cd-experience` (`6766d31` — Stage 0 docs)  
**Head Branch:** `phase-cd-stage-1`

---

## Pre-Coding Stage 1 Plan (Recorded Before Editing Source Code)

### A. Planned Axe Baseline Reductions (`tests/a11y-baseline.json`: `10` rules / `182` nodes -> Target `0`)

Baseline state before Stage 1 edits (`tests/a11y-baseline.json`): `10` allowlisted entries (`182` nodes across `88` scanned view states):

1. **`landing / label` (critical):** `HeroProjectionStage.tsx:688` unfold range `<input type="range">` lacks an accessible label -> add `<label>` / `aria-label` + accessible value text -> **REMOVE**.
2. **`academic-dashboard / color-contrast` (serious):** `.bg-sky-600 > span` launch button badge & low-opacity light-mode cards in `Dashboard.tsx` -> align with AA design-system tokens (`>= 4.5:1`) -> **REMOVE**.
3. **`academic-studio / label` (critical):** `Sidebar.tsx` dimension/rotation `<input>` controls lack explicit `<label htmlFor>` / `aria-label` -> migrate to accessible labeled inputs / `NumericInput` -> **REMOVE**.
4. **`academic-studio / button-name` (critical):** `Header.tsx` & `Viewport3D.tsx` icon-only / `hidden sm:inline` buttons lack `aria-label` -> add clear `aria-label` via `IconButton`/`Button` -> **REMOVE**.
5. **`academic-studio / color-contrast` (serious):** `Viewport3D.tsx` translucent `opacity-70` HUD buttons & light-mode chrome contrast `< 4.5:1` -> replace with crisp surface/ink tokens -> **REMOVE**.
6. **`academic-studio / label-content-name-mismatch` (serious):** `ViewCube.tsx` visible label (`FRONT` / `TOP` / `LEFT` / `RIGHT` / `BACK` / `BOT`) mismatches `aria-label` text -> align `aria-label` prefix to contain visible text cleanly -> **REMOVE**.
7. **`pro-dashboard / button-name` (critical):** `ProDashboard.tsx` back button collapses text with `hidden sm:inline` + icon-only edit button without `aria-label` -> add `aria-label` -> **REMOVE**.
8. **`pro-dashboard / color-contrast` (serious):** `ProDashboard.tsx` muted subtitles (`opacity-55`, `.text-[9px]`) under `paper` light theme -> apply semantic `--ink-muted` / `--ink-subtle` AA contrast tokens -> **REMOVE**.
9. **`pro-floor-plan / select-name` (critical) + `pro-* / button-name` (critical across all 7 Pro modules):** `FloorPlanStudio.tsx:1058` door/window wall `<select>` lacks `aria-label`, and `ProWorkspace.tsx` + module inspector close/icon buttons collapse labels at `390px` without `aria-label` -> add `aria-label` across shared Pro header and studio controls -> **REMOVE**.
10. **`pro-boq-schedule / scrollable-region-focusable` (serious):** `BoqScheduleStudio.tsx` `.overflow-x-auto` table wrappers lack `tabIndex={0}` + accessible label -> add keyboard-focusable region attributes -> **REMOVE**.

### B. Expected Screenshot Diffs (`390×844`, `768×1024`, `1440×900` × `blueprint` & `paper`)

1. **`landing` (`paper` & `blueprint`):**
   - `paper`: `HeroProjectionStage` card, solid tabs (`Slotted Cylinder`, `Hex Prism`), X-Ray button, projection HUD, canvas container, slider caption, and `Open Part` switch from near-invisible `white/70` to high-contrast light-paper surfaces & dark ink.
   - `blueprint` & `paper`: typography updates from external Google `Plus Jakarta Sans` + `Inter` to self-hosted `Inter` + `JetBrains Mono` (`S-2`), plus consistent focus rings & design tokens (`src/index.css`).
2. **`academic-dashboard` (`paper` & `blueprint`):**
   - `paper`: the `Interactive 360° CAD Sphere`, `Ask an Engineering Graphics Question`, and `Interactive CAD Lab` cards switch from hardcoded obsidian dark (`#0a0a0c`) to cohesive light `paper` drafting cards (`>= 4.5:1` AA contrast); Pro Suite launch CTA badge contrast fixed.
3. **`academic-studio` (`blueprint` & `paper`):**
   - `Viewport3D` interactive canvas toolbar adds keyboard-operable camera orbit/zoom/reset controls (`A5`), higher-contrast pill chrome (replacing `opacity-70`), clean `ViewCube` label parity, and accessible labeled `Sidebar` inputs + `NumericInput` feet-inches support.
   - `TheoryModal` & `QuizModal`: standards headers/text reworded honestly as engineering textbook references (`S-1`).
4. **`pro-*` (`elevation-section`, `mep-overlay`, `boq-schedule`, `pro-dashboard`):**
   - Removed unverified standard badges (`IS 962 CAD` -> neutral `Orthographic Projection`, `IS 732 / NBC` -> `Services Diagram`, `DSR 2026` -> `Estimate Rates`) and reworded BOQ CSV strings (`IS 1200`, `IS 1786`).
   - Improved light-mode AA contrast on muted labels/badges in `ProDashboard`.
5. **Unchanged visual targets:** Pro module workstation chrome refactor (`Stage 2`), `OrthographicSheet` mobile `TitleBlock` redesign (`Stage 10`), and 3D lighting/PBR shaders (`Stages 3–6`) remain unchanged in Stage 1.

---

## Measured Implementation Summary _(Populated After Stage 1 Verification)_

- _Pending Stage 1 implementation & `verify:all` run._

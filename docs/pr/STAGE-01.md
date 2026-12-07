# Stage 1 PR Body & Pre-Coding Plan — Design System, Self-Hosted Fonts, Light Contrast, Standards Cleanup (`S-1`), Fonts Budget (`S-2`), & Sanitizer (`A10`)

**Compare / Open PR URL:** https://github.com/Danish2030/orthoview-3d/compare/phase-cd-experience...phase-cd-stage-1?expand=1  
**Base Branch:** `phase-cd-experience` (`6766d31` — Stage 0 docs)  
**Head Branch:** `phase-cd-stage-1`

> [!NOTE]
> Step 1 of Stage 1 saved the verbatim Nerd Master Prompt into [`docs/AAA-NERD-MASTER-PROMPT.md`](../AAA-NERD-MASTER-PROMPT.md) in standalone docs commit `4f99df5` (resolving the `[paste the entire nerd master prompt here]` template placeholder using the full Master Prompt text provided in session).

---

## Pre-Coding Stage 1 Plan (Recorded Before Editing Source Code — `5e050ff`)

### A. Planned Axe Baseline Reductions (`tests/a11y-baseline.json`: `10` rules / `182` nodes -> Target `0`)

Baseline state before Stage 1 edits (`tests/a11y-baseline.json`): `17` surface/rule entries (`10` distinct surface/rule classes, `182` nodes across `88` scanned view states):

1. **`landing / label` (critical):** `HeroProjectionStage.tsx:688` unfold range `<input type="range">` lacks an accessible label -> add `<label>` / `aria-label` + accessible value text -> **REMOVE**.
2. **`academic-dashboard / color-contrast` (serious):** `.bg-sky-600 > span` launch button badge & low-opacity light-mode cards in `Dashboard.tsx` -> align with AA design-system tokens (`>= 4.5:1`) -> **REMOVE**.
3. **`academic-studio / label` (critical):** `Sidebar.tsx` dimension/rotation `<input>` controls lack explicit `<label htmlFor>` / `aria-label` -> migrate to accessible labeled inputs -> **REMOVE**.
4. **`academic-studio / button-name` (critical):** `Header.tsx` & `Viewport3D.tsx` icon-only / `hidden sm:inline` buttons lack `aria-label` / `sr-only` text -> add accessible names -> **REMOVE**.
5. **`academic-studio / color-contrast` (serious):** `Viewport3D.tsx` translucent `opacity-70` HUD buttons & light-mode chrome contrast `< 4.5:1` -> replace with crisp surface/ink tokens -> **REMOVE**.
6. **`academic-studio / label-content-name-mismatch` (serious):** `ViewCube.tsx` visible label (`FRONT V.P.` / `TOP H.P.` / `LEFT R.P.P.`) mismatches `aria-label` text -> align accessible names cleanly -> **REMOVE**.
7. **`pro-dashboard / button-name` (critical):** `ProDashboard.tsx` back button collapses text with `hidden sm:inline` + icon-only edit button without `aria-label` -> add accessible names -> **REMOVE**.
8. **`pro-dashboard / color-contrast` (serious):** `ProDashboard.tsx` muted subtitles (`opacity-55`, `.text-[9px]`) under `paper` light theme -> apply semantic `--ink-muted` / `--accent-ink` AA contrast tokens -> **REMOVE**.
9. **`pro-floor-plan / select-name` (critical) + `pro-* / button-name` (critical across all 7 Pro modules):** `FloorPlanStudio.tsx:1058` door/window wall `<select>` lacks `aria-label`, and `ProWorkspace.tsx` + module inspector close/icon buttons collapse labels at `390px` without `aria-label` / `sr-only` -> add accessible labels -> **REMOVE**.
10. **`pro-boq-schedule / scrollable-region-focusable` (serious):** `BoqScheduleStudio.tsx` `.overflow-x-auto` table wrappers lack `tabIndex={0}` + accessible region labels -> add keyboard-focusable region attributes -> **REMOVE**.

### B. Expected Screenshot Diffs (`390×844`, `768×1024`, `1440×900` × `blueprint` & `paper`)

1. **`landing` (`paper` & `blueprint`):**
   - `paper`: `HeroProjectionStage` card, solid tabs (`Slotted Cylinder`, `Hex Prism`), X-Ray button, projection HUD, canvas container, slider caption, and `Open Part` switch from faint light-on-dark to high-contrast light-paper surfaces & dark ink, with Orbit/ISO toolbar buttons (`A5`).
   - `blueprint` & `paper`: typography updates from Google CDN `Plus Jakarta Sans` + `Inter` to self-hosted `Inter Variable` + `JetBrains Mono` (`S-2`).
2. **`academic-dashboard` (`paper` & `blueprint`):**
   - `paper`: `Interactive 360° CAD Sphere`, `Ask an Engineering Graphics Question`, and `Interactive CAD Lab` outer cards switch from hardcoded obsidian dark (`#0a0a0c`) to cohesive light `paper` drafting cards (`>= 4.5:1` AA contrast); Pro launch CTA badge contrast (`bg-sky-700`, `5.93:1`) fixed.
3. **`academic-studio` (`blueprint` & `paper`):**
   - `Viewport3D` adds clean Orbit/Zoom/Reset `A5` camera toolbar pills (`Iso FV TV LHSV | Reset` row 1 + `< > + -` row 2), high-contrast HUD buttons, crisp `ViewCube` faces, and `solidPresets.ts` neutral naming.
   - `TheoryModal`, `QuizModal`, & `dailyChallenges.ts`: standards references reworded honestly as engineering textbook study conventions (`S-1`).
4. **`pro-*` (`elevation-section`, `mep-overlay`, `boq-schedule`, `pro-dashboard`, `pro-site-far`):**
   - Replaced unverified standard badges (`IS 962 CAD` -> `2D CAD Sheet`, `IS 732 / NBC` -> `Schematic Layout`, `DSR 2026` -> `Estimate Only`, `Bylaws 2026` -> `Setback Rules`) and reworded BOQ CSV descriptions (`IS 1200`, `IS 1786`).
   - Light-mode AA contrast fixed across `ProDashboard` KPI cards & module badges.
5. **Unchanged visual targets:** Pro workstation shell overhaul (`Stage 2`), `OrthographicSheet` mobile `TitleBlock` redesign (`Stage 10`), and 3D lighting/PBR shaders (`Stages 3–6`).

---

## Measured Implementation Summary

### 1. Commit Stack (`phase-cd-stage-1` stacked on `6766d31`)

1. `4f99df5` — `docs: add AAA Nerd Master Prompt verbatim`
2. `5e050ff` — `docs(pr): record Stage 1 pre-coding screenshot and Axe removal plan`
3. `ade48b8` — `feat(fonts): self-host Inter Variable and JetBrains Mono and strip external font CDN (S-2)`
4. `094de0f` — `fix(schema): preserve unknown project fields in bounded opaque bag (A10)`
5. `bdd196e` — `feat(design-system): add semantic tokens, UI primitives, and unit tests`
6. `1744137` — `chore(standards): remove or reword unverified standards claims (S-1)`
7. `ee3f28b` — `fix(a11y): fix paper-theme contrast, A5 canvas accessibility, and zero Axe baseline`
8. `94516be` — `chore(polish): align Viewport3D camera bar and solidPresets wording (S-1)`
9. `e96743c` — `docs(stage-1): document design system, QA progress, and measured Stage 1 PR report`
10. _(Head)_ — `fix(toast): keep dismiss aria-label generic so notification close buttons do not collide with CTA locators`

### 2. Fonts Budget (`S-2`) & Landing Bundle Delta

- **Google CDN stripped completely:** Removed `<link>` tags from [`index.html`](../index.html) and `https://fonts.googleapis.com` / `https://fonts.gstatic.com` from [`vercel.json`](../vercel.json) CSP (`font-src 'self'`, `style-src 'self' 'unsafe-inline'`, enforced in [`src/__tests__/securityHeaders.test.ts`](../src/__tests__/securityHeaders.test.ts)).
- **Self-hosted `.woff2` inventory (`SIL OFL 1.1` documented in [`docs/ASSET-LICENSES.md`](../ASSET-LICENSES.md)):**
  - First-load preloaded font (`#/`): **`inter-latin-wght-normal-*.woff2` = `48,256 B` (`47.13 kB <= 60 kB` ceiling)**.
  - Lazy workbench font (loaded only on `#/dashboard`, `#/studio`, `#/pro*`): `jetbrains-mono-latin-400-normal` (`21,168 B`) + `jetbrains-mono-latin-600-normal` (`21,860 B`).
  - Consolidated `Plus Jakarta Sans` CSS references cleanly onto `Inter Variable`.
- **Landing Entry Transfer Delta (`HTML + JS + CSS`, excluding fonts):**
  - Core shell (`index.html` + `index.js` + `vendor-react.js` + `index.css`): `92,319 B` -> **`96,998 B` (`94.72 kB`, `+4,679 B` / `+5.07%`)**.
  - Full entry incl. `vendor-icons.js`: `102,465 B` -> **`107,144 B` (`104.63 kB`, `+4,679 B` / `+4.57% <= +10%`)**.

### 3. Accessibility (`A5` & Axe Baseline Reduction)

- **Baseline shrunk completely to zero:** [`tests/a11y-baseline.json`](../tests/a11y-baseline.json) reduced from `17` entries (`10` distinct rule/surface pairs, **`182` nodes**) to **`0` entries / `0` serious or critical nodes** across all `88` scanned view states (`390px`/`1280px` × `blueprint`/`paper` × `mono`/`cyan`).
- **`A5` Interactive Canvas Checks:** Automated Playwright test in [`tests/e2e/accessibility.spec.ts`](../tests/e2e/accessibility.spec.ts) verifies zero `role="img"` on interactive `<canvas>`, non-empty `aria-label`, valid `aria-describedby` target, focusable viewport container (`tabIndex=0`), and keyboard/toolbar camera operation.
- **Manual Screen-Reader Checklist Notes (`A5`):** Keyboard-only focus order and live/static canvas descriptions are automated on Chromium/Edge; human verification recommended on NVDA/VoiceOver (`Safari/macOS` or `Windows Narrator`) before release to confirm screen-reader announcement pacing without verbosity on rapid orbit steps.

### 4. Intentional Golden Snapshot Delta (`S-1` BOQ CSV)

- Removing `as per IS 1200` and `(IS 1786)` from [`src/utils/proExport.ts`](../src/utils/proExport.ts) lines 190 & 206 intentionally updated **only two strings** in [`src/__tests__/__snapshots__/exportGolden.test.ts.snap`](../src/__tests__/__snapshots__/exportGolden.test.ts.snap) (`-> (preliminary estimate)` and `-> (estimated quantity)`). All DXF, SVG, STL snapshots and numerical quantities/totals are 100% unchanged.

### 5. Verification Command Results (After Final Edit)

- See `node scripts/verify-all.mjs --skip-legacy-build` run output attached in PR summary (`EXIT_CODE = 0`).

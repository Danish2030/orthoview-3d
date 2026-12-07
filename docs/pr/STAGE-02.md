# Stage 2 PR Body & Pre-Coding Plan — Pro Workspace Shell, Command Palette, Shortcuts, Settings & Geometry-Thumbnail Project Gallery (`A3` Technical Only)

**Compare / Open PR URL:** https://github.com/Danish2030/orthoview-3d/compare/phase-cd-stage-1...phase-cd-stage-2?expand=1  
**Base Branch:** `phase-cd-stage-1` (`97fbfcd`)  
**Head Branch:** `phase-cd-stage-2`

---

## Pre-Coding Stage 2 Plan (Recorded Before Editing Application Source Code)

### A. Architectural Scope (`STAGE 2 ONLY`)

1. **Unified Pro Workstation Shell (`ProWorkspaceShell`, `S2-01`):**
   - **Top Bar (`ProWorkspace`):** Project title + GFC drawing metadata, live save badge (`ProSaveStatusBadge`), Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), active Units toggle (`METRIC`/`IMPERIAL`), Command Palette trigger (`Ctrl/Cmd+K`), CAD Layers popover (`7/7`), Workspace Settings & GFC Title Block Setup triggers, Keyboard Shortcuts (`?`), Theme/Accent quick controls, and `.DXF` / `.SVG` / `.CSV` / Print Export menu.
   - **Module Strip (`<nav aria-label="Pro modules">`):** Keeps module tab buttons (`1. Floor Plan` .. `7. BOQ`) accessible across `390px`, `768px`, and `1440px` viewports.
   - **Left Tool Palette (`ProToolPalette`):** Collapsible vertical drafting rail on desktop (`lg+`, compact horizontal tool bar on `< lg`) built on `Toolbar`, providing interactive tool selection (`Select`, `Pan`), `Zoom In`, `Zoom Out`, `Fit Sheet`, `Grid On/Off`, `Snap` interval cycling, and a clean drafting-tools extension slot for upcoming stages.
   - **Center Viewport (`#pro-active-stage`) with `Technical`-Only Mode Control (`S2-02` / `A3`):**
     - Dedicated viewport toolbar holding each module's primary sub-view toggles (e.g., `2D Plan` / `Split 2D/3D` / `3D Model`) alongside a **`ViewportRenderModeControl`** (`role="radiogroup"`, `aria-label="Viewport render mode"`).
     - Per Amendment **`A3`** and explicit Stage 2 acceptance rules: **only `Technical` is present and selectable** (`Shaded` and `Realistic` are completely absent from the DOM until Stage 3 lands — not disabled, not stubbed).
     - Tracks live pointer coordinates (`X / Y` in active Metric or Imperial units) across SVG viewports.
   - **Right Inspector & Layers Panel (`<aside>` on desktop `lg+`, responsive `Drawer`/`BottomSheet` on `< lg`):**
     - Collapsible desktop `<aside>` preserving semantic landmarks (`Drawn Ground Coverage:`, `Drawn FAR:`, `Net clear floor area`) and inspector controls.
     - Mobile & tablet (`390×844`, `768×1024`) open a real `BottomSheet` / `Drawer` instead of squeezing a desktop panel, targeting **zero horizontal overflow** across all 7 modules.
   - **Bottom Status Bar (`StatusBar`, `StatusBarItem`):** Live cursor coordinates (`X / Y`), interactive Grid toggle (`On/Off`), Snap interval (`50–1000 mm`), Active Units (`METRIC` / `IMPERIAL`), Drawing Scale (`1:100` / selectable), Zoom (`%`), and Active Mode (`Technical`).
   - **Rollout order:** Migrate **`FloorPlanStudio` first**, validate shell ergonomics & tests, then migrate the remaining **6 Pro modules** (`ColumnGridStudio`, `StaircaseStudio`, `ElevationSectionStudio`, `MepOverlayStudio`, `SitePlanFarStudio`, `BoqScheduleStudio`).

2. **Productivity Modals & Multi-Project Gallery (`S2-03`, `S2-04`):**
   - **Command Palette (`Ctrl/Cmd+K`):** Built on `src/components/ui/CommandPalette.tsx` across `ProWorkspace` and `ProDashboard` with module switching (Pro + Academic navigation), zoom/grid/snap/theme/undo/redo commands, exports, settings, and shortcuts.
   - **Keyboard Shortcuts Sheet (`?`):** Updated `ShortcutsModal.tsx` covering `Ctrl+K`, `?`, `G` (Grid), `I` (Inspector), `1–7` (Pro module jump), `+`/`-`/`0` (Zoom), and `Ctrl+Z`/`Ctrl+Y`.
   - **Settings Modal (`ProSettingsModal`):** Persistent workspace preferences (`vectordesk-workspace-settings`) for units, theme, accent, grid visibility, snap spacing, drawing scale, autosave enablement & status, reduced-motion override, render quality preference (`auto`/`low`/`medium`/`high` stored for Stage 3+), integrated GFC Title Block tab (`#gfc-title` IDs preserved), and JSON backup/restore/reset controls.
   - **Project Gallery with Real Geometry Thumbnails (`proThumbnail.ts` & `proGalleryStore.ts`):**
     - Multi-project localStorage gallery synchronized with `vectordesk-pro-project` without breaking `__vdSchema = 1` (`A10`), `v4.1.4` / `v4.1.5` / `03aa5a2` fixtures, or backup keys.
     - Deterministic SVG thumbnail renderer `buildProjectPlanThumbnailSvg()` computed directly from `buildFloorPlanGeometry(project.rooms)` walls, floor slabs, openings, and structural columns (`role="img"`, dynamic accessible `aria-label`).
     - Supports Create from starter preset (`1BHK`, `2BHK`, `3BHK`, `Shop`), Duplicate, Rename, Switch, and Delete.

---

### B. Expected Screenshot Diffs (`1440×900`, `768×1024`, `390×844` × `blueprint` & `paper`)

1. **`pro-floor-plan` (`desktop-1440`, `tablet-768`, `mobile-390` × `blueprint` & `paper`):**
   - Gains full Pro Workstation Chrome: slim left vertical tool rail (`Select`, `Zoom +/-`, `Fit`, `Grid`, `Snap`), center viewport header displaying both `2D Plan / Split 2D/3D / 3D Model` and the **`Technical`-only** mode selector (`Technical` selected; no `Shaded`/`Realistic`), collapsible right `<aside>` Inspector with Floor Plan parameters + quick Layers toggle on desktop (`BottomSheet`/`Drawer` on `390px`/`768px`), and bottom `StatusBar` showing live cursor `X/Y`, `Grid`, `Snap`, `Units`, `Scale`, `Zoom %`, and `Technical`.
2. **`pro-column-grid`, `pro-staircase`, `pro-elevation-section`, `pro-mep-overlay`, `pro-site-far`, `pro-boq-schedule`:**
   - All six remaining Pro studios adopt the exact same `ProWorkspaceShell` chrome (left tool palette, viewport sub-bar with `Technical`-only control, collapsible desktop `<aside>` / mobile `BottomSheet` inspector, bottom `StatusBar`), unified token borders/surfaces, and zero horizontal overflow on `390×844` and `768×1024` (notably wide tables in `boq-schedule` and control strips in `staircase`/`elevation-section`).
3. **`pro-dashboard` (`desktop-1440`, `tablet-768`, `mobile-390` × `blueprint` & `paper`):**
   - Replaces the uneven 7-card `lg:grid-cols-3` trailing orphan tile (`S2-04`) with a balanced layout (featured flagship Floor Plan studio card + 6 symmetric engineering module cards in `lg:grid-cols-3` / `md:grid-cols-2`), fixes compact KPI label wrapping (`RERA-style carpet area`), adds topbar Command Palette / Settings / Shortcuts triggers, and introduces the **Project Gallery** displaying real SVG architectural geometry thumbnails (`buildProjectPlanThumbnailSvg`) with Switch / New / Duplicate / Rename / Delete actions.
4. **Unchanged / Non-Regression Surfaces:**
   - `landing`, `academic-dashboard`, and `academic-studio` layouts, `ExportModal` SVG preview image, Axe `0`-violation baseline (`tests/a11y-baseline.json`), and Stage 3–9 Three.js shaders/realism (**explicitly deferred to Stages 3–9; `Technical` only in Stage 2 per `A3`**).

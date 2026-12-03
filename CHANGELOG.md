# Changelog

All notable changes to **VectorDesk** (`Danish2030/orthoview-3d`) are documented in this file.

The format adheres to [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

- Repository hygiene (`node_modules` and `dist` untracked, `ALL_SOURCE_CODE.md` removed), MIT `LICENSE`, and build-time `package.json` version synchronization.

---

## [4.1.5] - 2026-12-04

### Fixed
- **Unified Pro Building Metrics:** Added shared `computeBuildingMetrics` helper (`src/utils/proMetrics.ts`) so Pro Dashboard KPIs, Floor Plan areas, Column heights, and Site FAR calculations stay mathematically consistent.
- **Staircase 2D/3D Accuracy & Handrail:** Fixed 1-tread landing overshoot in Dog-Legged, L-Shaped, and Open-Well staircases across 2D sections and 3D Three.js models, and wired `handrailHeightMm`.
- **Dynamic Column Grid & MEP Routing:** Synced `ColumnGridStudio` grid lines and plinth beams dynamically to `xSpans`/`ySpans`, added `"Sync Grid from Floor Plan"`, and computed `MepOverlayStudio` pipe/IC/HVAC runs from active room bounds.
- **Theme Contrast & Responsive Layout:** Eliminated Light Mode contrast regressions across Sidebar, LandingPage, OrthographicSheet, ProDashboard, and ProWorkspace (`390px` mobile and `1440px` desktop without tab clipping); fixed `ViewCanvas2D` `[Y]`/`[Y1]` quadrant badge collisions.
- **Imperial Unit Formatting:** Converted BOQ table rows (`displayRows`), Elevation benchmarks, Joinery schedules, and Site Plan area readouts consistently when switching Metric / Imperial.

### Added
- Keyboard shortcuts modal (`?` / `Esc`) and non-blocking toast notification host (`ShortcutsModal`, `ToastHost`).

---

## [4.1.4] - 2026-12-04

### Fixed
- Dynamic DXF `$INSUNITS`, `$MEASUREMENT`, and `$LUNITS` header variables with Metric/Imperial scaling across Academic and Professional DXF exports.

---

## [4.1.3] - 2026-11-28

### Added
- 40-step Undo/Redo history stack (`Ctrl+Z` / `Ctrl+Y`) across Professional CAD modules.
- Built-in **1BHK / 2BHK / 3BHK / Commercial Shop** Floor Plan templates and CAD layer sync.

---

## [4.1.2] - 2026-11-28

### Fixed
- AutoCAD DXF `LINE` Y2 coordinate bug, live GFC `.SVG`/`.PDF` print capture, multi-floor BOQ quantity calculations, and 3D Floor Plan Z-fighting.

---

## [4.1.1] - 2026-11-26

### Fixed
- React `ErrorBoundary` wrapping Pro & Academic studios, `sanitizeProProject` validation on `localStorage` restore, and mobile/light-mode layout fixes.

---

## [4.1.0] - 2026-11-25

### Added
- True 2D & 3D Three.js Staircase geometry for **Dog-Legged**, **L-Shaped**, and **Open-Well** staircases.
- Expanded architectural detailing across Elevation/Section, Column Grid, and Site Plan SVG sheets.

---

## [4.0.1] - 2026-11-25

### Fixed
- Staircase, Elevation/Section, and Site Plan `viewBox` clipping, Light Mode stroke contrast, and 2D zoom/pan controls.

---

## [4.0.0] - 2026-11-25

### Added
- **Rebrand to VectorDesk** — dual-stream CAD architecture housing both **Academic Engineering Graphics** and the **Professional Builders & Civil CAD Stream**.
- Added 7 Pro CAD modules: Floor Plan (2D -> 3D), Column Grid & Footings, Staircase Designer, Elevation & Cross-Section, MEP Overlay, Site Plan & FAR Calculator, and Live BOQ & Joinery Schedule.

---

## [3.6.1] - 2026-11-25

### Fixed
- Fixed Auto-Spin orbit drag check, preserved camera orbit across hover highlights and section cuts, clipped CAD edge geometry, and synced liquid-glass accent tokens.

---

## [3.6.0] - 2026-11-25

### Added
- Immersive 3D Studio workspace overhaul, Liquid-Glass accent themes (*Pure Mono*, *Blueprint Cyan*, *AutoCAD Emerald*, *Amber Technical*), minimalist landing hero (`HeroProjectionStage`), and authenticated Bento Dashboard.

---

## [3.5.0] - 2026-11-25

### Added
- Interactive landing page showcase (3D projection unfold hero, X-Ray loupe, 1st/3rd angle toggle, exploded CSG, type-to-morph, layer inspector). (Note: experimental Vision proxy added in `v3.3.0`–`v3.5.1` was removed in `v3.5.2` to keep the app 100% browser-native.)

---

## [3.4.0] - 2026-11-25

### Added
- Interactive 360° CAD orb, segmented mastery meter, daily view challenge, `Ctrl+K` command palette, and mobile dock.

---

## [3.2.0] - 2026-11-24

### Added
- AutoCAD A3 white sheet renderer and multi-format Export Modal (`.PNG`, `.DXF`, `.PDF`, `.SVG`, `.STL`) with customizable title block options, quadrant divider selector (`v3.2.4`), and line color palettes (`v3.2.5`).

---

## [3.0.0] - 2026-11-24

### Added
- Line & Traces Solver, Planometric Builder, RHSV support, 6 exam solids, two-stage inclination, and 10-question engineering graphics bank.

---

## [2.1.0] - 2026-11-23

### Added
- Architectural monochrome CAD workspace (`Viewport3D`, `OrthographicSheet`, `TitleBlock`, `ViewCube`, `Sidebar`) following homepage and frosted Bento Dashboard (`v2.0.0`).

---

## [1.0.0] - 2026-11-22

### Added
- Initial release of OrthoView 3D with interactive First-Angle Orthographic Projections and automated GitHub Pages deployment.

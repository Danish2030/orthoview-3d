<div align="center">

# VectorDesk

### Dual-Stream Browser 3D & 2D CAD Studio — Academic Engineering Graphics & Professional Builders CAD

[![Live App (Vercel)](https://img.shields.io/badge/Live_App-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://orthoview-3d-sepia.vercel.app)
[![GitHub Pages](https://img.shields.io/badge/Mirror-GitHub_Pages-222222?style=for-the-badge&logo=github)](https://danish2030.github.io/orthoview-3d/)
[![Version](https://img.shields.io/badge/Version-4.1.5-38bdf8?style=for-the-badge)](https://github.com/Danish2030/orthoview-3d/releases)
[![Build](https://github.com/Danish2030/orthoview-3d/actions/workflows/deploy.yml/badge.svg)](https://github.com/Danish2030/orthoview-3d/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg?style=for-the-badge)](./LICENSE)

**Zero install. Runs completely in your browser on desktop or mobile.**  
[Launch VectorDesk Live ->](https://orthoview-3d-sepia.vercel.app) · [Changelog](./CHANGELOG.md) · [Contributing](./CONTRIBUTING.md)

</div>

---

## Overview

**VectorDesk** unites two traditionally disconnected CAD workflows inside one fast, browser-native React + Three.js (WebGL) application:

1. **Academic Stream (B.Tech Engineering Graphics):** Interactive 3D solid modeling, live X/Y/Z section cutting, and First-Angle & Third-Angle multi-view Orthographic drawing generation (aligned with classroom B.Tech Engineering Graphics conventions; full ISO 128 / BIS SP:46 drawing-standard validation is not claimed — see Honest Roadmap).
2. **Professional Stream (Builders, Civil & Architectural CAD):** Seven integrated construction planning, structural framing, staircase, elevation/section, MEP overlay, site FAR compliance, and BOQ estimation modules with Metric/Imperial switching and production CAD/print exports.

---

## Who Is VectorDesk For?

| Audience                                                 | Core Workflows                                                                                                                                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Engineering Students (`B.Tech` / `Diploma` / `GATE`)** | Visualize orthographic projections (`FV`, `TV`, `LHSV`, `RHSV`), practice university exam banks, solve inclined-line & traces problems, and inspect internal bores with live section-cut planes. |
| **Civil Engineers & Architects**                         | Lay out parametric 1BHK/2BHK/3BHK/Shop plans, verify `2R + T` staircase ergonomics, check site setback & FAR compliance, and generate GFC drawing sheets.                                        |
| **Builders & Estimators**                                | Generate multi-floor concrete, steel reinforcement, masonry, plaster, and tile Bills of Quantities (`.CSV` & GFC `.PDF`/`.SVG`) plus layered AutoCAD R12 `.DXF` files.                           |

---

## Feature Matrix

### 1. Academic Stream — B.Tech Engineering Graphics

| Module                                        | Capabilities                                                                                                                                                                                                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Orthographic Studio (`3D <-> 2D`)**         | WebGL Three.js solid viewport with OrbitControls, ViewCube, **Wireframe**, **X-Ray**, **Auto-Spin**, **Explode**, and live **X / Y / Z Section-Cut Plane**. Synchronized resizable split-pane where hovering 2D views (`FV`, `TV`, `LHSV/RHSV`) pulses 3D projection rays and faces. |
| **Solids & CSG Composites**                   | Standard prisms, pyramids, cones, frustums, cylinders, plus CSG cutouts (`three-bvh-csg`) such as Slotted Cylinder Bracket and Stepped T-Block with R10 groove.                                                                                                                      |
| **Line & Traces Solver**                      | Analytical solver & step-by-step locus viewer for inclined straight lines, true length (`TL`), true inclinations (`θ`, `φ`), and HT/VT trace determination.                                                                                                                          |
| **Planometric Builder**                       | Interactive 3D planometric room & block builder with live geometric controls.                                                                                                                                                                                                        |
| **Exam Bank, Question Solver, Theory & Quiz** | Built-in university question bank (`24EST1004-C` style presets), text-to-drawing question parser, projection theory guide, and interactive quiz with mastery tracking.                                                                                                               |
| **Drawing Sheet Composer & Export**           | White AutoCAD A3 sheet preview with editable college Title Block, quadrant divider toggle (`Dotted` / `Solid` / `None`), customizable line color palette, and `.DXF`, `.SVG`, `.PDF`, `.PNG`, `.STL` export.                                                                         |

### 2. Professional Stream — Builders & Civil CAD (`7 Modules`)

| #     | Module                                  | Capabilities                                                                                                                                                                                                                                                                |
| ----- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **Floor Plan Studio (`2D -> 3D`)**      | Parametric rooms, multi-floor levels with upper-floor stair/lift voids, `230mm` / `115mm` walls, doors & windows, Net Clear Floor Area, RERA-style carpet estimate, Built-Up area, **1BHK / 2BHK / 3BHK / Shop** presets, centered SVG zoom/pan, and live 3D WebGL preview. |
| **2** | **Column Grid & Structural Framing**    | Dynamic `xSpans` / `ySpans` center-line grids, 1-click **"Sync Grid from Floor Plan"**, isolated/combined footings, plinth beams, and unclipped RCC column/stirrup cross-section detailer.                                                                                  |
| **3** | **Staircase Designer (`2D + 3D`)**      | True 2D plan, longitudinal section, and 3D Three.js models for **Dog-Legged**, **L-Shaped**, and **Open-Well** staircases with `2R + T` comfort, handrail height, and headroom checks.                                                                                      |
| **4** | **Elevation & Cross-Section Generator** | Front, Rear, Side Elevations and Section A-A with dynamic multi-storey GL/PL/Sill/Lintel/Slab benchmarks and CAD material hatching (Brick, RCC, Earth Fill).                                                                                                                |
| **5** | **MEP Services Overlay**                | Toggleable **Electrical (`E-LITE`)**, **Plumbing (`P-PIPE` + inspection chambers)**, and **HVAC (`M-HVAC`)** runs routed dynamically from room bounds and synced to CAD Layers.                                                                                             |
| **6** | **Site Plan, Setback & FAR Calculator** | Plot envelope diagram, dimensional setback fit check, zero-buildable-envelope validation, drawn Ground Coverage % & drawn FAR vs. allowable envelope limits, `m²` / `sq.ft` / **Cents** conversion, and regulatory verification notice.                                     |
| **7** | **Live BOQ & Joinery Schedule**         | Multi-floor concrete, rebar steel, masonry, plaster, and tile takeoff (`metric` & `imperial`), Net Clear / RERA-style / Built-Up summary + estimate notice, and Door/Window Schedule with `.CSV`, `.DXF`, and GFC `.SVG` / `.PDF` export.                                   |

---

## Keyboard Shortcuts

| Shortcut                                | Scope                  | Action                                       |
| --------------------------------------- | ---------------------- | -------------------------------------------- |
| `?`                                     | Global                 | Open keyboard shortcuts modal                |
| `Escape`                                | Global                 | Close active modal, drawer, popover, or menu |
| `Ctrl/Cmd + K`                          | Academic Dashboard     | Toggle Command Palette                       |
| `Ctrl/Cmd + Z`                          | Professional Workspace | Undo last Pro project edit (up to 40 steps)  |
| `Ctrl/Cmd + Y` / `Ctrl/Cmd + Shift + Z` | Professional Workspace | Redo undone Pro project edit                 |

---

## Architecture

```mermaid
flowchart LR
    App["App.tsx (Stream Router, Theme & Modals)"] --> AcDash["Academic Dashboard"]
    App --> AcStudio["Academic Studio"]
    App --> ProHub["Pro Dashboard & ProWorkspace"]

    subgraph Academic["Academic Stream"]
        AcStudio --> View3D["Viewport3D (Three.js + CSG + Section Cut)"]
        AcStudio --> Sheet2D["OrthographicSheet + ViewCanvas2D"]
        AcStudio --> Solvers["LineSolver & Planometric Studios"]
        AcStudio --> Exporters["exportDrawingSheet (DXF / SVG / PDF / PNG / STL)"]
    end

    subgraph Professional["Professional Builders Stream (7 Modules)"]
        ProHub --> Mods["FloorPlan · ColumnGrid · Staircase · Elevation · MEP · SiteFAR · BOQ"]
        Mods --> Metrics["proMetrics.ts & proUnits.ts (Single Source of Truth)"]
        Metrics --> ProExp["proExport.ts (Layered DXF R12 · GFC SVG/PDF · BOQ CSV)"]
    end

    Shared["accentTheme.ts & localStorage State"] --> App
```

---

## Tech Stack & Browser Support

- **Frontend:** React `18`, TypeScript (`strict: true`), Vite (`5.x`), Tailwind CSS (`darkMode: 'class'`)
- **3D Engine:** Three.js `0.160.0` + `three-bvh-csg`
- **Drafting & Exports:** Custom precision SVG CAD engine, AutoCAD R12 (`AC1009`) layered `.DXF`, A1/A2/A3 GFC `.SVG`/`.PDF`, `.STL`, `.CSV`
- **Browser Support:** Modern evergreen browsers with WebGL and ES2020 support — Chrome/Edge `110+`, Firefox `115+`, Safari `16+` on Desktop (`1024px+`) and Mobile (`390px+`).

---

## Local Development

```bash
# 1. Clone the repository
git clone https://github.com/Danish2030/orthoview-3d.git
cd orthoview-3d

# 2. Install dependencies (Node.js >= 20; see .nvmrc)
npm install

# 3. Start development server
npm run dev

# 4. Run quality & production build checks
npm run lint
npm run typecheck
npm run build
```

> **Note:** VectorDesk runs purely client-side (`localStorage` persistence). No API keys or backend environment variables are required. Deployment automatically adapts `vite.config.ts` `base` (`/` on Vercel, `/orthoview-3d/` on GitHub Pages).

---

## Project Documentation & Policies

- [CHANGELOG.md](./CHANGELOG.md) — Version history (`v1.0.0` to `v4.1.5`)
- [CONTRIBUTING.md](./CONTRIBUTING.md) — Contributor workflow, CAD standards, and theme rules
- [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) — Community standards
- [SECURITY.md](./SECURITY.md) — Local privacy model and vulnerability reporting
- [LICENSE](./LICENSE) — MIT License

---

## Honest Roadmap

- [x] Dual-Stream Architecture (Academic B.Tech Graphics + 7 Pro Builders Modules)
- [x] Unified Metric/Imperial calculations, dynamic Column Grid sync, and 3-type Staircase 2D/3D engine
- [x] AutoCAD R12 (`AC1009`) layered `.DXF`, GFC `.SVG`/`.PDF`, `.CSV`, and `.STL` exports with input escaping & enforced CSP headers
- [x] Dual theme (`Blueprint Dark` / `Paper Light`) + 4 synced liquid-glass accents
- [x] Polygon Union Geometry, Multi-Floor Voids, Drawn Ground Coverage/FAR & Net Clear vs. RERA-Style Carpet Estimates
- [x] Automated Unit, Component, Golden Snapshot & Playwright E2E Test Suite (`ci.yml` on `main`)
- [ ] Interactive 2D Wall / Door / Window Drafting & Grid Snapping
- [ ] Development of Surfaces & True Shape of Section Views
- [ ] JSON Project Export/Import, URL State Sharing & Full WCAG AA Accessibility Audit

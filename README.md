<div align="center">

# VectorDesk
### Dual-Stream Browser 3D & 2D CAD Studio — Academic Engineering Graphics & Professional Builders CAD

[![Live App (Vercel)](https://img.shields.io/badge/Live_App-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://orthoview-3d-sepia.vercel.app)
[![GitHub Pages](https://img.shields.io/badge/Mirror-GitHub_Pages-222222?style=for-the-badge&logo=github)](https://danish2030.github.io/orthoview-3d/)
[![Version](https://img.shields.io/badge/Version-4.1.5-38bdf8?style=for-the-badge)](https://github.com/Danish2030/orthoview-3d/releases)
[![Build](https://github.com/Danish2030/orthoview-3d/actions/workflows/deploy.yml/badge.svg)](https://github.com/Danish2030/orthoview-3d/actions/workflows/deploy.yml)

**Zero install. Runs directly in your browser on desktop or mobile.**  
[Launch VectorDesk Live ->](https://orthoview-3d-sepia.vercel.app)

</div>

---

## Why VectorDesk?

**VectorDesk** brings two high-friction CAD workflows into one fast, browser-native React + Three.js (WebGL) workspace:

1. **Academic Stream (B.Tech Engineering Graphics):** Helps first-year engineering students visualize 3D solids, slice open internal bores/grooves with live section-cut planes, and generate ISO 128 / BIS SP:46 First-Angle Orthographic sheets (FV, TV, LHSV/RHSV) in real time.
2. **Professional Stream (Builders, Civil & Architectural CAD):** A dedicated Pro Sub-Dashboard with **7 modular drafting & estimation studios**, Metric <-> Imperial unit switching, AIA/BIS CAD layers, 40-step Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), and production `.DXF`, `.SVG`, `.PDF`, and `.CSV` exports.

---

## Key Features

### 1. Academic Stream — B.Tech Engineering Graphics
* **Interactive 3D Viewport (Three.js / WebGL):** Smooth orbit controls, **Wireframe**, **X-Ray**, **Auto-Spin**, **Explode**, and a live **X / Y / Z Section-Cut Plane** with glowing section hatch lines.
* **Synchronized 3D <-> 2D Orthographic Sheet:** Resizable split-pane (`Full 3D` / `Split` / `Full 2D`) where hovering view frames (`FV`, `TV`, `LHSV`) or dimensions highlights the matching 3D face and pulses projection rays.
* **Line Projection & Planometric Studios:** Dedicated solvers for inclined lines, true lengths, loci, and planometric views.
* **Exam Bank, Theory Guide & Quiz:** Built-in university-style problems, interactive theory reference, and practice quizzes.
* **CAD & Print Exports:** Export clean `.DXF`, `.SVG`, `.STL`, and high-resolution drawing sheets.

### 2. Professional Stream — Builders & Civil CAD (7 Modules)
| Module | Capabilities |
|---|---|
| **1. Floor Plan Studio (2D -> 3D)** | Parametric rooms, 230mm/115mm walls, doors & windows, live Carpet vs. Built-Up area, **1BHK / 2BHK / 3BHK / Commercial Shop** starter presets, and live 3D extruded WebGL preview. |
| **2. Column Grid & Structural Framing** | Center-line grids (`A-E` / `1-5`), isolated/combined footings, plinth beams, RCC column/beam cross-section detailer, and 3D isometric footing view. |
| **3. Staircase Designer (2D + 3D)** | True 2D plan, longitudinal section, and 3D Three.js models for **Dog-Legged**, **L-Shaped**, and **Open-Well** staircases with `2R + T` comfort and headroom checks. |
| **4. Elevation & Cross-Section Generator** | Front, Rear, Side Elevations and Section A-A with GL/PL/Sill/Lintel markers and CAD material hatching (Brick, RCC, Earth Fill). |
| **5. MEP Services Overlay** | Toggleable **Electrical (`E-LITE`)**, **Plumbing (`P-PIPE` with slope runs)**, and **HVAC (`M-HVAC`)** overlays synced with the CAD Layer Manager. |
| **6. Site Plan, Setback & FAR Calculator** | Plot envelope visualization with Ground Coverage %, permissible FAR compliance, and instant `m2` / `sq.ft` / **Cents** conversion. |
| **7. Live BOQ & Joinery Schedule** | Multi-floor concrete, steel, brick/AAC block, plaster, and tile takeoff engine + Door/Window Schedule with 1-click `.CSV` and print-ready **GFC `.PDF` / `.SVG`** sheets. |

### 3. Workspace Craft
* **Synced Liquid-Glass Accents:** Switch globally between *Pure Mono*, *Blueprint Cyan*, *AutoCAD Emerald*, and *Amber Technical* across Dark Blueprint and Light Drafting Sheet themes.
* **Full Undo / Redo:** 40-step history stack across all Pro modules (`Ctrl+Z` / `Ctrl+Y`).
* **AutoCAD R12 `.DXF` Export:** Valid layered `.DXF` (`A-WALL`, `A-DOOR`, `S-COLS`, `E-LITE`, `P-PIPE`, `M-HVAC`, `A-DIMS`) with door swing arcs and room labels.

---

## Tech Stack

* **Frontend:** React 18, TypeScript (Strict Mode), Vite
* **3D / WebGL:** Three.js (`OrbitControls`, `EdgesGeometry`, real-time `localClippingEnabled`)
* **2D Drafting & Export:** Custom SVG CAD engine, AutoCAD R12 `.DXF` generator, ISO 5457 GFC `.PDF`/`.SVG` print composer, `.CSV` BOQ exporter
* **Styling:** Tailwind CSS with custom Liquid-Glass UI & themeable CSS variables

---

## Run Locally

```bash
# Clone the repository
git clone https://github.com/Danish2030/orthoview-3d.git
cd orthoview-3d

# Install dependencies
npm install

# Start local dev server
npm run dev

# Build for production
npm run build
```

---

## Roadmap
- [x] Dual-Stream Architecture (Academic + Professional Builders Hub)
- [x] Live 3D Section-Cut Plane & Synchronized 3D <-> 2D Highlighting
- [x] AutoCAD Layered `.DXF`, GFC `.PDF`/`.SVG` & Live `.CSV` BOQ Exports
- [x] Undo/Redo History & 1BHK/2BHK/3BHK/Shop Floor Plan Templates
- [ ] Direct 2D Canvas Drag-and-Snap Wall & Door Drafting
- [ ] Development of Surfaces & Section of Solids (True Shape)
- [ ] Multi-Floor (G+1/G+2) First-Person 3D Walkthrough

---

## License

MIT License — built by [Danish Jubily](https://www.linkedin.com/in/danish-jubily). If VectorDesk helped you with Engineering Graphics or drafting, consider leaving a star!

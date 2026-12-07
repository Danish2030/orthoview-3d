# VectorDesk — Product Backlog & Explicit Non-Goals

Items listed here are intentionally **out of scope** for the VectorDesk AAA Experience & Realism program (Stages 0–13, amended by v1.1 `A4` & `A17`) and will not be built during this program. Architectural hooks remain modular so future releases can evaluate them independently.

---

## Explicitly Out-of-Scope Items

1. **Ultra Path-Traced Stills (`three-gpu-pathtracer` / BVH Path Tracing) — (`A4`)**
   - Out of scope on installed `three@^0.160.0` (`three-gpu-pathtracer@0.0.30` requires `three >= 0.187.0` and `react ^19.0.0`, while Stage 9 ships **4x tiled High-quality hardware stills** instead).
   - **Requirement to revisit:** Requires a separate Three.js upgrade ADR verifying React 18/19 compatibility, WASM CSP rules, and bundle impact.

2. **Interactive 2D CAD Drafting Engine**
   - Pointer-event freehand wall/polyline/line/circle/arc drafting, real-time object snapping (endpoint/midpoint/intersection/perpendicular), Shift ortho-lock, polar tracking, and CAD modify tools (`move`, `copy`, `rotate`, `mirror`, `offset`, `trim`, `extend`).
   - _Shell readiness reserved in Stage 2:_ Left tool palette slot in `ProWorkspace.tsx` leaves room cleanly without breaking existing parametric room editing.

3. **Development of Surfaces (Engineering Graphics)**
   - Unfolded lateral surface nets (`true-length` developments) for prisms, pyramids, cylinders, cones, and frustums with seam/fold markers.

4. **Sections of Solids (True-Shape Auxiliary Workflows)**
   - Multi-plane cutting section workflows and dedicated auxiliary true-shape projections beyond Stage 8 single-plane filled/hatched section caps on `Viewport3D`.

5. **User-Uploaded Arbitrary 3D Models**
   - Importing external `.glb`, `.gltf`, `.obj`, `.fbx`, or `.step` assets supplied by end users (carries untrusted mesh validation, parser attack surface, and memory-limit concerns).

6. **User Accounts, Backend API, Database & Cloud Sync**
   - Authentication backends, remote project storage, REST/GraphQL servers, or user data telemetry. Auth interfaces remain clean local `AuthProvider` / `ProjectStore` abstractions backed by `localStorage` and IndexedDB render history.

7. **Multiplayer / Real-Time Collaboration**
   - CRDT/WebSocket live cursor presence or shared editing sessions.

8. **PWA / Offline App Install (`A17`)**
   - App-installable Service Worker / Web App Manifest caching layer (asset URLs work from same-origin without hotlinking, but formal PWA installation is excluded).

9. **Internationalization / Localization (`i18n`, `A17`)**
   - Multi-language UI translation bundles or locale-switching frameworks.

10. **Native App Shells (`A17`)**
    - Electron, Tauri, Capacitor, or platform-specific desktop/mobile store wrappers.

# VectorDesk — Product Backlog & Explicit Non-Goals

Items listed here are intentionally **out of scope** for the VectorDesk AAA Experience & Realism program (Stages 0–13) and will not be built during this program. Architectural hooks (for example, leaving a dedicated left tool-palette slot in the Stage 2 Pro Workspace shell) remain reserved so future phases can adopt them cleanly without rewrites.

---

## Explicitly Out-of-Scope Items

1. **Interactive 2D CAD Drafting Engine**
   - Pointer-event freehand wall/polyline/line/circle/arc drafting, real-time object snapping (endpoint/midpoint/intersection/perpendicular), Shift ortho-lock, polar tracking, and CAD modify tools (`move`, `copy`, `rotate`, `mirror`, `offset`, `trim`, `extend`).
   - _Shell readiness reserved in Stage 2:_ Left tool palette slot in `ProWorkspace.tsx` (`Stage 2`) leaves room cleanly without breaking existing parametric room editing.

2. **Development of Surfaces (Engineering Graphics)**
   - Unfolded lateral surface nets (`true-length` developments) for prisms, pyramids, cylinders, cones, and frustums with seam/fold markers.

3. **Sections of Solids (True-Shape Auxiliary Workflows)**
   - Multi-plane cutting section workflows and dedicated auxiliary true-shape projections beyond Stage 8 single-plane filled/hatched section caps on `Viewport3D`.

4. **User-Uploaded Arbitrary 3D Models**
   - Importing external `.glb`, `.gltf`, `.obj`, `.fbx`, or `.step` assets supplied by end users (carries untrusted mesh validation, parser attack surface, and memory-limit concerns).

5. **User Accounts, Backend API, Database & Cloud Sync**
   - Authentication backends, remote project storage, REST/GraphQL servers, or user data telemetry. Auth interfaces remain clean local `AuthProvider` / `ProjectStore` abstractions backed by `localStorage` and IndexedDB render history.

6. **Multiplayer / Real-Time Collaboration**
   - CRDT/WebSocket live cursor presence or shared editing sessions.

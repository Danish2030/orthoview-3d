# VectorDesk 5.0 — Live Progress Log

**Last Updated:** 2026-12-04  
**Active Milestone:** Phase A Complete — Auth Honesty, Output Escaping, CSP Security Headers & Landing Motion Gating  
**Remote Sync Status:** Synced to `origin/main` (`v4.1.5` tagged and published to GitHub Releases & GitHub Pages).

---

## What Is Done

- **Baseline & Engineering Hardening (`53482d7` -> `85e3d7a`):**
  - Untracked `node_modules/` and `dist/`, removed `ALL_SOURCE_CODE.md`, added MIT `LICENSE`, synced `__APP_VERSION__` from `package.json`, neutralized personal defaults, added `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue/PR templates, `.nvmrc`, `engines`, bundle `analyze`, ESLint 9 (`jsx-a11y` `'error'`), Prettier, Husky + `lint-staged`, Vitest + V8 coverage gates, DXF/SVG/STL/CSV golden snapshot tests, Playwright E2E smoke tests, CI/Dependabot workflows, reducer-based `useHistory` across Pro & Academic, versioned `storage.ts`, hash routing, `src/core/` CAD writers, Three.js code splitting + lazy loading (`100.53 kB` main entry vs `1,315.71 kB` pre-split), WebGL demand rendering (`threeLifecycle.ts`), Web Worker STL/Pro-DXF/BOQ offload (`cadExport.worker.ts`), Pointer Events split-pane drag, `useFocusTrap`, and `ErrorBoundary` diagnostics/backup recovery.
- **Phase A — Auth Honesty, Security & Cleanup (Complete):**
  - Replaced fake password authentication in `AuthModal.tsx` with honest **Create Profile / Continue as Guest / Demo Profile** flow and added `AuthProvider` & `ProjectStore` extension interfaces (`e17e04d`).
  - Escaped user-supplied strings across SVG/HTML/DXF exports and blocked CSV formula injection (`ecc9003`).
  - Fixed `storage.test.ts` `QuotaExceededError` spy to target `Storage.prototype` on Node 22 / Linux CI.
  - Added strict CSP (`script-src 'self' 'wasm-unsafe-eval'`, Google Fonts, WebGL, Web Workers) and browser hardening headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`) in `vercel.json`, removed inline `<script>` blocks from print popups, and added unit + Playwright enforced-CSP tests.
  - Deleted stale binary `public/orthoview3d-source-code.zip` and gated `HeroProjectionStage.tsx` / `InteractiveOrb.tsx` Canvas 2D loops with `prefers-reduced-motion` and true off-screen/hidden-tab `requestAnimationFrame` pause.

---

## Exact Next Steps (Phase 6 Roadmap)

1. **Multi-Project Save, Load & Share:** Named Pro projects in `ProjectStore`, versioned JSON export/import, and compressed URL-hash sharing.
2. **Direct 2D Canvas Drafting (`FloorPlanStudio`):** Pointer-event wall/door/window drafting with snapping, ortho lock, and corner cleanup.
3. **Academic Expansion:** Development of Surfaces and Section of Solids (True Shape) using `three-bvh-csg`.
4. **Export & PWA:** glTF/GLB export, simple DXF import, and offline PWA manifest + service worker.

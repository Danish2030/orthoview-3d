AAA MEANING
Two things together: (1) a premium, consistent professional UI/UX; (2) much more realistic RENDERED graphics. Realism comes first: convincing real-time architectural and engineering visualization in the browser, plus an optional path-traced "Ultra" still. It is not offline V-Ray or Lumion, and nothing may claim photorealism that the app cannot show. Every screenshot must come from the real app.

RENDERING GOALS
- Render modes: Technical (current line look, stays default) | Shaded | Realistic. DXF, SVG, PDF and the exam sheets stay line-based and unchanged.
- Pro exterior: sky and sun from date/time/latitude, time-of-day presets including night with emissive windows, terrain, boundary wall and gate, road, trees (instanced), neighbours as massing, facade and roof materials, glass with reflections, sunshades, balcony slabs, real shadows.
- Pro interior: real door and window geometry, room-type finishes, skirting and ceiling, a furniture and fixtures library placed by room type, ceiling and window lighting, subtle ambient occlusion, camera presets and a first-person walkthrough.
- Other Pro modules: staircase materials and railings; column grid with an X-ray mode showing rebar and stirrups; colored 3D MEP runs; site plan 3D with setback envelope and sun shadows; rendered elevations and sections with material fills.
- B.Tech and planning: studio-lit solids with material styles (Technical Clay, Brushed Metal, Transparent Acrylic, Blueprint), crisp outlines, filled section caps with hatching, reference planes (HP, VP, PP) as translucent glass sheets with glowing projector lines, textured planometric rooms with furniture and soft shadows, isometric presentation renders, shaded 2D views as an option.
- Materials: PBR library (brick, plaster/paint, RCC, tile, marble/granite, timber, glass, steel, aluminium, roof tile, grass, asphalt, fabric); world-space UVs in meters so textures keep real-world scale; an asset pipeline that compresses textures; procedural fallbacks so the app works with zero downloaded assets.
- Lighting and post: correct color management and tone mapping, neutral procedural environment, soft shadows, optional SSAO/GTAO, bloom for emissive lights only, SMAA, exposure and FOV controls, optional depth of field.
- Export: high-resolution tiled renders (1x/2x/4x), transparent PNG, turntable video via MediaRecorder with feature detection, an optional path-traced Ultra still (evaluate three-gpu-pathtracer for license, Three.js version compatibility, bundle impact, memory and CSP; desktop only, behind a toggle), saved renders in IndexedDB with quota handling.

UI/UX GOALS
- Design system: tokens and primitives (Button, Input with feet-inches support, Tabs, Modal, Drawer/BottomSheet, Tooltip, Toast, Skeleton, EmptyState, CommandPalette and more), documented in docs/AAA-DESIGN-SYSTEM.md, glass effects kept subtle.
- Pro workspace shell: top bar (project, saved state, undo/redo, export, settings), left tool palette, center viewport with the Technical | Shaded | Realistic switch, right inspector/layers/materials, bottom status bar (coordinates, grid, snap, units, scale). Leave room for the later drafting-tool palette.
- Command palette and shortcut sheet in both streams, visible saved state, safe export dialog with a preview, formula tooltips beside every computed number, estimate-only notices on FAR and BOQ.
- Student UX: step-by-step construction mode, "what I understood" question parser view, practice and mock-test UI, original SVG teaching illustrations.
- Mobile: pointer events, pinch and two-finger pan, tab-based 2D/3D, bottom sheets, 44 px touch targets.
- Brand and landing: 3 original logo options as SVG (I choose), real renders and short real capture clips on the landing page, Open Graph image, SEO metadata, a guided first-run tour, example projects.

RULES FOR THE PROGRAM
- Preserve every feature, localStorage key, both themes and all four accents. Schema changes need versioning, migration and tests with real legacy fixtures (the legacy fixture suite already exists).
- Keep the CSP working and extend the CSP E2E test for anything that loads blobs, workers, images, fonts or wasm. Self-host open-license fonts and remove Google Fonts if possible.
- No runtime hotlinking. Heavy assets lazy-load in a separate render pack chunk; landing first load grows by at most 10%; propose an asset budget (default at most 10 MB lazy).
- Licensing: every texture, HDRI, model, font and illustration is original, procedural or CC0/permissive, recorded with source, author and license in docs/ASSET-LICENSES.md after checking the license page.
- Quality tiers Low/Medium/High/Ultra with automatic fallback and manual override; demand-based rendering (no idle loops); dispose all GPU resources with tests; if WebGL2 is unsupported, Technical mode still works with a clear message.
- Accessibility must not regress; the Axe baseline in tests/a11y-baseline.json may only shrink. Reduced motion is honored.
- Stages, each with its own PR, tests, real screenshots and an approval stop: 0 plan; 1 design system; 2 Pro workspace shell; 3 render foundation; 4 materials and texture pipeline; 5 exterior realism; 6 interior realism; 7 other Pro modules; 8 B.Tech and planning realism plus learning UX; 9 render/export/photo mode; 10 drawing and sheet graphics; 11 brand, landing and SEO; 12 mobile and empty/error states; 13 final QA and docs.
- Out of scope for this program (list in docs/BACKLOG.md): interactive 2D drafting engine, development of surfaces, sections of solids.

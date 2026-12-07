# VectorDesk — Third-Party Asset & Font Licenses

Every external font, texture, HDRI, model, icon, and illustration shipped by VectorDesk must be original, procedural, CC0, or cleanly permissively licensed with source and verification dates recorded here.

---

## Self-Hosted Fonts (Stage 1)

| Asset File (`node_modules` -> Vite `dist/assets/`) | Source Package / URL                                                                                                     | Author / Maintainer           | License                                   | License URL                  | Date Checked | Modifications                                                                            | Raw Size                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------- | ----------------------------------------- | ---------------------------- | ------------ | ---------------------------------------------------------------------------------------- | ----------------------- |
| `inter-latin-wght-normal.woff2` (`Inter Variable`) | [`@fontsource-variable/inter`](https://www.npmjs.com/package/@fontsource-variable/inter) (Fontsource / Rasmus Andersson) | Rasmus Andersson / Fontsource | **SIL Open Font License 1.1** (`OFL-1.1`) | https://openfontlicense.org/ | 2026-12-07   | Loaded Latin variable subset (`wght`) with `font-display: swap` & `<link rel="preload">` | `48,256 B` (`47.1 KiB`) |
| `jetbrains-mono-latin-400-normal.woff2`            | [`@fontsource/jetbrains-mono`](https://www.npmjs.com/package/@fontsource/jetbrains-mono) (JetBrains / Fontsource)        | JetBrains s.r.o. / Fontsource | **SIL Open Font License 1.1** (`OFL-1.1`) | https://openfontlicense.org/ | 2026-12-07   | Loaded Latin `400` subset lazily on Workspace/Studio routes (`font-display: swap`)       | `21,168 B` (`20.7 KiB`) |
| `jetbrains-mono-latin-600-normal.woff2`            | [`@fontsource/jetbrains-mono`](https://www.npmjs.com/package/@fontsource/jetbrains-mono) (JetBrains / Fontsource)        | JetBrains s.r.o. / Fontsource | **SIL Open Font License 1.1** (`OFL-1.1`) | https://openfontlicense.org/ | 2026-12-07   | Loaded Latin `600` subset lazily on Workspace/Studio routes (`font-display: swap`)       | `21,860 B` (`21.3 KiB`) |

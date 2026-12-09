# VectorDesk AAA Program — Non-Blocking Known Issues Log

Issues logged here during Stages 7–12 do not fail current automated gates (`verify:all`) and are scheduled for polish/remediation in **Stage 13** (or earlier if touched).

| ID        | Stage Logged | Area                        | Observation                                                                                                                                                                                             | Planned Resolution                                                                       |
| --------- | ------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **KI-01** | Stage 7      | `MepOverlayStudio` (2D SVG) | `declutterMepLabels` guarantees `0` overlaps between MEP fixture tags themselves, though room name captions can still sit near `EWC-1` on tight bathrooms (`desktop-1440__paper__pro-mep-overlay.png`). | Include room caption rects in `declutterMepLabels` obstacle list during Stage 13 polish. |

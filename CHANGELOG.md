# Changelog

All notable changes to the Gate Rush Alpha (Three.js prototype of AirPort Mania).

## Alpha 0.9.1 (WIP) — 2026-12-09

Geometry and content pass on top of 0.9.0.

- Terminal: less roof overhang so the glass facades show from the default camera; lit glazed gable ends and skylights (`W.litGlass`, warm panes with mullions).
- Jet bridges: lit glazed band, glazed cab front, rotunda at the terminal end.
- Apron dressing per stand: traffic cones, red equipment-restraint box around the baggage gear, gate number painted on the ground; floating gate labels shrunk.
- Hall: three hanging departure boards along the airside facade, above head height and outside the build grid.
- Passengers: more casual outfits in bright colors and varied suitcases.
- UI: dark skin extended to airline contracts, gauges, advice boxes and the financial report.
- README screenshots regenerated from the real 3D build.

## Alpha 0.9.0 — 2026-12-09

Visual overhaul ("golden hour") driven by the dream-loop workflow and the art references.

- Lighting: low warm key light, weaker hemisphere fill, light warm haze; image-based lighting from three procedural PMREM environments (day, storm, night).
- Post-processing: 4× MSAA HalfFloat render target, `UnrealBloomPass` with a threshold, tilt-shift with split-toning and an HDR-safe S-curve. Blur eases off as the camera gets closer.
- Materials: standing-seam metal roof, solar panels, cleaner apron concrete, greener grass, deeper sea, plane window rows and wider cheatlines.
- Characters: shared `makeFigure()` (big head, arms, shoes, hair, mouth) with 6 passenger profiles and role uniforms for staff.
- UI: "Ops Dark Glass" skin (Barlow Semi Condensed numerals, with a fallback to Nunito); layout unchanged.
- Camera: higher, wider default overview showing the whole island.
- No new mandatory dependency (only `UnrealBloomPass` from Three.js r160 examples, same CDN). Save format v1 unchanged.

## Alpha 0.8.8

- Undo (last 3 actions), autosave every 30 s plus a .json export/import, fewer passengers in Normal mode, compact Two Point–style UI layout, control tower with controllers and a lift, B-key path overlay.

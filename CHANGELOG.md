# Changelog

All notable changes to the Gate Rush browser alpha (Three.js).

## Unreleased

- **Start new airport** (Normal) now starts with an empty terminal: you build everything. Planes start landing once a check-in desk and a security checkpoint are open, and crises wait for the first flight. Check-in agents and security officers are no longer hired at the start (gate and ground crews still are).
- Passenger thoughts now appear as comic-book speech bubbles above their heads, with the actual line. Only a few talk at once, and neighbours in a queue take turns so bubbles don't pile up.
- Rewrote every passenger thought, backstory, review, headline and classified ad: shorter, more specific, funnier.
- Removed the mood diamond above passengers' heads.
- New **Sandbox** in the main menu: a large empty world with a grid. Pick any of the 90 library models from a palette with thumbnails and place it piece after piece; drag to build a straight row. Each piece drops in with a bounce, a dust puff and a synthesized note (a row plays a rising melody). Rotate (R), erase (X), undo (Ctrl/Cmd+Z), clear all. Objects sit on top of runway and apron slabs. Kept in its own browser storage (`gateRush.sandbox.v1`), separate from game saves.
- Split the game code into one file per domain under `src/` (core, construction, modes, save, animation, VFX, audio, render, UI). `build.py` assembles them; the first split built a byte-identical `index.html`.
- Added an event bus: gameplay no longer calls the UI or the sound directly.
- Seeded the simulation's randomness: the same seed and time steps replay the same game. 
- `src/core/Traffic.js` is now the single source of the traffic core.
- Passengers have a personality: a profile (business, tourist, family…), two traits (grumpy, foodie, nervous flyer…), a short backstory, thoughts shown as bubbles and a diary, and a written review with 1–5 stars when they board or storm off. Click a passenger to open their card and follow them. Traits change patience in queues, spending and needs.
- Live crises: strikes, VIPs, tornado, earthquake, fog, heatwave, scandals (the CEO and the secretary), fires, cartel smuggling, and airside trouble (bag avalanche, seagulls on the runway, fuel spill, tug vs wing, missing mechanic, dead tower radio, wrong gate, cat in the hold, overweight plane), and movie nods with invented names (snakes on a plane, a plane with nobody at the controls, a left-behind kid to find in the crowd as a mini-game, a three-step mercenary siege of the tower, a traveller who moves into the terminal, a charming fake pilot, a lagoon landing after a goose strike, a passenger's premonition, a hijacked prison plane, a surprise presidential visit, a vanished daughter, threatening texts, an arrivals hug fest, air-show showoffs, and a 1944 plane out of a time rift), plus viral moments (an unattended bag that empties the terminal, an influencer dancing on the tarmac, the King spotted in the VIP lounge). 52 crises in all. Each crisis offers 2–3 reactions with a cost, a chance of success, staff requirements and sometimes a follow-up crisis. A countdown applies a default reaction. Handling crises in a row pays a "cool head" bonus. No crises in the tutorial.
- Nonstop crisis pacing ("Gate Rush"): the next crisis comes 20–35 s after the last decision, down to 3–10 s at rush level 5. The rush level rises with passengers boarded (60, 150, 300, 600) and is shown on the crisis card. Event modes run a bit slower.
- The Gate Rush Gazette: a newspaper printed every three game hours from what happened (crises, records, missed flights, money, reviews), with letters from passengers, weather and classifieds.
- All story text is hand-written in `personas.json`, `stories.json` and `crises.json` and combined with phrase templates and seeded randomness. No LLM runs during play. The save format is unchanged (stories are not saved yet).
- Passengers, cars, litter and staff keep their state in a `body` (position and heading). Meshes, bubbles and animation are views created from bus events (`src/render/views.js`); the simulation runs without them.
- Game modes are separate modules registered with a director (`src/modes/director.js`): zombies, UFO, storm and rush each keep their rules and their visuals apart. A new mode is one file, one include line and one `scenarios.json` row.
- Planes, the tower lift, jet bridges and storm lighting are views; the simulation only keeps their state.
- The simulation runs in fixed steps of 1/20 s with interpolated views: the same game at any frame rate.
- Gameplay positions moved to `layout.json`.
- The gameplay core runs in Node (`tests/node_sim.mjs`) and plays the same game as the browser.
- Save format v2 stores the seed and random state. v1 saves are migrated on load; added a v2 fixture.

## Alpha 0.12.1 — 2026-12-14

- Reworked the playable terminal, control tower, lift and boarding bridges. Kept the original four-gate model in the collection and all five simulation gates.
- Improved day and night lighting, reflections, satin metal, concrete and studio shadows. Added screen-space contact shading with a cheaper Low path.
- Re-exported the library from both English Blender files. Added rendering and idle checks, and instanced repeated scenery.

## Alpha 0.12.0 — 2026-12-14

- Integrated the two Blender exports as a single offline library of 90 models. The runtime shares geometry and retains per-surface color, roughness, metalness, transparency and emission.
- Fitted Terminal A to the five active gates, including an independently retractable head and boarding tunnel at each stand. The main hall still opens for construction.
- Replaced airport furnishings, ground vehicles and runway tiles. Added a remote control tower, northern boarding stands and a baggage carousel beside the warehouse.
- Added a full-detail 3D collection with dimensions, orbit, zoom and a cutaway view.
- Retained v1 saves and the traffic graph. Added a 0.11 save fixture and offline asset checks. Rebuilt the HTML and refreshed the screenshots.

## Alpha 0.11.0 — 2026-12-14

- Redesigned the gate view, terminal glazing, jet bridges, aircraft and apron equipment.
- Adjusted the HUD for laptop screens and updated tutorial directions.
- Fixed camera tracking after switching views and restoring saves. Retained pause when resuming from the menu.
- Embedded Three.js r160 in the HTML for offline play and added a browser simulation test.

## Alpha 0.10.0 (WIP) — 2026-12-14

- **UI "Ops Center"** laid out like the art reference (module `OC`): logo and tabs at the top, time and weather pills at the top right, airport and stats cards on the left, alerts, next flights and gate utilization on the right, a 2D vector minimap (click to move, zoom, views) and the build dock at the bottom. Old HUD elements stay in the DOM with their IDs and handlers; `OC` moves or mirrors them.
- **Bigger island** (`ISL` 47×40 → 84×64): runways visually extended to 128 m with new thresholds and numbers (09L/27R, 09R/27L), parallel north taxiway with end loops, remote stand apron with 4 parked planes, maintenance base (2 hangars), cargo terminal (3 cargo planes), fuel farm, long-stay car park (instanced cars), extended avenue, coastal road, rocky mountains, surf ring. Scenery only: the simulation, traffic graph and save format are unchanged.
- **Performance tiers** (`PERF`): Low / Mid / High in Settings. Each tier sets resolution, shadows (none / 2048 PCF / 4096 PCF soft), bloom, MSAA (0 / 2 / 4), tilt-shift samples (6 / 10 / 16), tree density (40 / 75 / 100 %), night point lights and a 30 fps cap on Low. Old GPUs (Intel HD 3000–6000, GT 6xxM…) get Low on first launch, and a slow frame rate for 8 s triggers a suggestion.
- **Draw calls cut by about 65 %**: `staticBatch()` merges fixed scenery by equivalent material inside each group (animated groups keep working), and `bakeColors()` merges the fixed parts of characters, cars and planes into one vertex-coloured mesh. Night point lights are only enabled at night.
- Camera: wider default view and a longer zoom range (210); fog, sky and shadow frustum resized for the bigger island.
- Docs: Game Design Document (`docs/GDD.md`), `AGENTS.md` + `CLAUDE.md` (rules for coding agents), `CONTRIBUTING.md` (build, test, versioning).
- Test harness mock: added `Shape.holes`, `Path`, `ConeGeometry`, `Matrix3`, `Matrix4.makeRotationY/setPosition`.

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

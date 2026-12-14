# Gate Rush Alpha 0.12.1 · Blender assets

## Playing and inspecting the models

Open `index.html` in a recent desktop browser with WebGL 2 and `DecompressionStream` support. The local file includes Three.js r160, the game data and every mesh. A web server can also supply updated versions of `catalog.json` and `scenarios.json`. Deploy those files together with the HTML.

From the main menu choose **3D collection**. Drag to orbit, scroll to zoom, and use the selector or arrows to change models. **Open roof** reveals the interior of Terminal A. Press **Esc** to return.

![Terminal A in the collection](screenshots/scene-collection.png)

## Terminal and island

The collection preserves the assembled terminal with 2,977 mesh objects and four gates. The island uses two facing vaulted halls at a uniform scale. They meet at a central strip above the existing 18 × 9 grid. Ground-floor wall panels fit the clear height required by the building system. The control tower, including the removable crown, uses one scale on all axes. The deck height determines the elevator stop and controller positions. The five stands G1 through G5 keep their flight assignments. The bridge tunnels and heads extend independently. Open the hall with **T** to build on the ground floor. Player furniture, paths and staff use the existing v1 save format.

The island uses components from all 89 modules and Terminal A. Some models only appear during service or construction. The original simulation still controls aircraft and characters. Items with Blender geometry have a `BrowserModels` list in [catalog.json](../catalog.json).

## Rebuilding

Run these commands at the repository root with Python 3. The included export is enough for the standard build.

```sh
python3 build.py
python3 tests/assets.py
```

To update the artwork, keep both original files in a separate folder. The exporter expects `gate_rush_modules.blend` and `gate_rush_terminal.blend` from the English 0.12.1 library. Keep the `module` custom property on each asset collection and the `terminal_a_assembly` collection in the terminal file. Run Blender 5.2 in background mode, then rebuild and retest.

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/export_airport.py -- "/path/to/Modules"
python3 build.py
python3 tests/assets.py
```

[model_names.json](../tools/model_names.json) maps module IDs to English names. The exporter reads each object's local transform and material overrides. The source projects use solid Principled materials. Image textures, linked libraries and arbitrary node graphs require exporter changes.

## Export and rendering

- [manifest.json](../assets/manifest.json) lists SHA-256 digests of the source files and pack, object counts, triangle counts and bounds in meters.
- `assets/airport.grpack` is a gzip-compressed JSON document, format 1. It stores 1,175 shared meshes, 46 materials and 90 models. Each part references a mesh, a 3 × 4 transform and a local material palette.
- Each mesh contains local bounds, unsigned 16-bit vertex coordinates and triangle indices, and one 8-bit material slot per triangle. Binary arrays use little-endian encoding and Base64. The collection uses the full geometry. Gameplay uses a simplified mesh where available.
- [airport.js](../src/render/airport.js) converts Blender coordinates for Three.js and batches opaque and translucent surfaces separately. It preserves linear color, roughness, metallic, alpha and emission. Night lighting adjusts the window glow. A small mipmapped grain texture changes the roughness of painted and brushed surfaces. Repeated static parts share instance batches. Moving gates and building cutaways remain independent.
- [light.js](../src/render/light.js) samples depth on opposite sides of each visible surface to shade contacts on Mid and High. The Low preset skips that pass. The gallery uses its own projection, a wider shadow filter on the floor and a separate exposure setting.
- [collection.js](../src/render/collection.js) reuses the game renderer and releases preview batches when switching models.

After changing a release file, regenerate the repository inventory with `python3 tools/release.py`. Check it with `python3 tools/release.py --check`. The inventory excludes itself, Git metadata and local caches.

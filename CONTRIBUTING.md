# Contributing to Gate Rush

Gate Rush uses a single HTML template, two JSON tables, a local Three.js bundle and an embedded Blender library. Read [`AGENTS.md`](AGENTS.md) for the rules and [`docs/GDD.md`](docs/GDD.md) for the design before you change gameplay.

## Setup

Use Python 3 and a desktop browser with WebGL 2 and gzip stream decompression. From the project root, build and test the offline game.

```bash
python3 build.py
python3 tests/assets.py
# Open index.html directly, or serve this folder with python3 -m http.server 8000
```

## Making a change

1. See [the Blender pipeline](docs/ASSETS.md) for graphics changes. Edit `src/` (code, one file per domain) or `template.html` (HTML, CSS, include order), `catalog.json` (items and staff) or `scenarios.json` (modes).
2. Run `python3 build.py`. Never edit `index.html` by hand.
3. Play-test: start **Normal**, run it at ×3 for a few game hours, and try **Low** and **High** in Settings › Graphics & performance.
4. Run the behavior tests (see below) if you touched simulation, traffic, economy, placement or saves.
5. Add a line to `CHANGELOG.md` under the version in progress.

### Changing numbers

Balance values belong in the JSON tables or in `CONFIG`. When you change one, note the reason in the commit message. If it affects the GDD tables, update `docs/GDD.md` too.

### Adding an item or a staff type

1. Add a row to `catalog.json`: give it a unique `Name` and fill `Category`, `Menu`, `Cost`, `UpkeepPerHour`, `W`/`D` (cells), and `NeedType`/`ServiceTimeSec` if it serves passengers.
2. Map its `BrowserModels` in `src/render/airport.js` or use the shared procedural geometries in `src/render/entities.js`. Name any part that animates.
3. Check placement rules, undo, selling and save/load with the new item.

## Tests

Run `python3 tests/smoke.py` with Playwright installed and `CHROME` set to the browser executable for offline startup, old saves, construction, bridges and simulation checks.

Additional behavior tests live in the *AirPort Mania Skills* library (separate folder or repo):

```bash
cd airport-mania-skills
bash run_all_tests.sh /path/to/gate-rush /path/to/chrome
```

There are 9 fixtures, and all must pass. If the game starts using a Three.js API the mock lacks, extend `shared/alpha-harness/mock-three/`.

## Commits, versions and tags

- Version format: **Alpha MAJOR.MINOR.PATCH**. Bump MINOR for features and PATCH for fixes and tuning.
- Commit message: `Alpha 0.12.1: integrate Blender airport assets`. Keep one topic per commit when you can.
- Each published build gets a tag `alpha-X.Y.Z` and a GitHub Release with the highlights from `CHANGELOG.md`.
- Run `python3 tools/release.py` after updating all files and verify with `python3 tools/release.py --check`. Include `RELEASE.json` in the commit.
- Before tagging, follow the release checklist in `AGENTS.md`.

## Screenshots

README images in `docs/screenshots/` are captured from the real build, never mock-ups. Capture them at 1600 × 900, with the **High** tier, in Normal mode after a few game hours. Crop the UI parts from the same full-screen capture.

## License and credits

© Alexandre Panizzoli / PixBlend. Ask before reusing the game's code or art outside this project.

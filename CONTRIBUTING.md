# Contributing to Gate Rush

Thanks for helping. Gate Rush is a deliberately simple codebase: one HTML source file, two JSON tables and a Python build script. Read [`AGENTS.md`](AGENTS.md) for the rules and [`docs/GDD.md`](docs/GDD.md) for the design before you change gameplay.

## Setup

You need Python 3 and a recent Chrome, Edge, Firefox or Safari. There is nothing to install.

```bash
git clone https://github.com/alexpanizzoli/<repo>.git
cd <repo>
python3 build.py
python3 -m http.server 8000      # open http://localhost:8000
```

## Making a change

1. Edit `template.html` (code), `catalog.json` (items and staff) or `scenarios.json` (modes).
2. Run `python3 build.py`. Never edit `index.html` by hand.
3. Play-test: start **Normal**, run it at ×3 for a few game hours, and try **Low** and **High** in Settings › Graphics & performance.
4. Run the behavior tests (see below) if you touched simulation, traffic, economy, placement or saves.
5. Add a line to `CHANGELOG.md` under the version in progress.

### Changing numbers

Balance values belong in the JSON tables or in `CONFIG`. When you change one, note the reason in the commit message. If it affects the GDD tables, update `docs/GDD.md` too.

### Adding an item or a staff type

1. Add a row to `catalog.json`: give it a unique `Name` and fill `Category`, `Menu`, `Cost`, `UpkeepPerHour`, `W`/`D` (cells), and `NeedType`/`ServiceTimeSec` if it serves passengers.
2. Give it a procedural model in `template.html`, using shared geometries and materials. Name any part that animates.
3. Check placement rules, undo, selling and save/load with the new item.

## Tests

Behavior tests live in the *AirPort Mania Skills* library (separate folder or repo):

```bash
cd airport-mania-skills
bash run_all_tests.sh /path/to/gate-rush /path/to/chrome
```

There are 9 fixtures, and all must pass. If the game starts using a Three.js API the mock lacks, extend `shared/alpha-harness/mock-three/`.

## Commits, versions and tags

- Version format: **Alpha MAJOR.MINOR.PATCH**. Bump MINOR for features and PATCH for fixes and tuning.
- Commit message: `Alpha 0.10.1: fix gate bar colors`. Keep one topic per commit when you can.
- Each published build gets a tag `alpha-X.Y.Z` and a GitHub Release with the highlights from `CHANGELOG.md`.
- Before tagging, follow the release checklist in `AGENTS.md`.

## Screenshots

README images in `docs/screenshots/` are captured from the real build, never mock-ups. Capture them at 1600 × 900, with the **High** tier, in Normal mode after a few game hours. Crop the UI parts from the same full-screen capture.

## License and credits

© Alexandre Panizzoli / PixBlend. Ask before reusing the game's code or art outside this project.

# ✈️ Gate Rush — WebGL prototype

**Build the busiest little airport on the island.**
Gate Rush is a 3D airport management game that runs in your browser, with a tilt-shift miniature look. Lay out the terminal, hire staff, sign airline contracts, and keep planes moving without gridlock on the runways.

This browser **Alpha** is the R&D prototype for **Gate Rush** on PC. The PC version will run on Unreal Engine 5.

> **Version: Alpha 0.12.1** · JavaScript + Three.js r160 · no framework, nothing to install

<p align="center"><img src="docs/screenshots/scene-over.png" width="900" alt="Gate Rush overview at golden hour"></p>

| Apron | Terminal interior | Night |
|---|---|---|
| <img src="docs/screenshots/scene-apron.png" width="290" alt="Apron"> | <img src="docs/screenshots/scene-hall.png" width="290" alt="Terminal interior"> | <img src="docs/screenshots/scene-night.png" width="290" alt="Night mode"> |

### Play Alpha 0.12.1

Open **[index.html](index.html)** in a modern desktop browser with WebGL 2 and gzip stream decompression. No server, login or network connection is required. Start a new airport, or open **3D collection** on the main menu. If you have an older airport, export its save from Preferences before moving to a different file or browser. Import the JSON in the new build.

### What's new in 0.12.1

- Two opposing vaulted halls replace the stretched roof. The tower now keeps the proportions of the Blender model.
- Directional sunlight, softer studio shadows, window reflections, a brushed finish on metal and apron tire marks make the materials easier to distinguish. Mid and High also use depth-based contact shading.
- The Blender importer reads the English library. Use [the export guide](docs/ASSETS.md) when changing models.

### What's new in 0.12

- The glazed hall, elevated lounge, solar roofs, tower, ground vehicles, signs, runways and service buildings now use the Blender library. All 89 modules and Terminal A ship in the page.
- Gate bridges move with arrivals and departures. Hire baggage and fuel staff to see the new vehicles in service. Open the hall with **T** and place a check-in desk, scanner, bench, information point, plant or bin.
- **3D collection** displays the source models at full detail. Drag to orbit, scroll to zoom, use the arrows to switch models and select **Open roof** to inspect Terminal A. Press **Esc** to return.
- The reference terminal has four gates. The island keeps five working stands, the existing 18 × 9 building grid and v1 saves. The ground floor follows your layout.

| Terminal A | Fuel truck |
|---|---|
| ![Terminal A with four bridges](docs/screenshots/scene-collection.png) | ![Fuel truck](docs/screenshots/scene-vehicle.png) |

See [the asset pipeline](docs/ASSETS.md) and [the complete file inventory](RELEASE.json).

### What's new in 0.11

- Start beside the gates. Change views using the selector on the minimap.
- Explore the glazed terminal gallery, aircraft liveries, jet bridges and service vehicles.
- Play offline by opening the generated HTML. The bundled engine is Three.js 0.160.0, including the addons listed in `vendor/entry.js`. Its MIT license is embedded in the build.
- The tutorial now points to the current controls. Save format v1 is unchanged.

### What's new in 0.10

- **Ops Center interface** laid out like the art reference: logo and tabs (Operations, Construction, Finances, Staff, Contracts, Reports) at the top, time and weather at the top right, airport and stats cards on the left, alerts, next flights and gate utilization on the right, a minimap at the bottom left and the build dock at the bottom.
- **Bigger island:** runways twice as long, a parallel north taxiway with loops, a remote stand apron, a maintenance base with hangars, a cargo terminal, a fuel farm, a long-stay car park, a coastal road and mountains. It is scenery only, so gameplay and saves are unchanged.
- **Performance: Low / Mid / High** in Settings › Graphics & performance. Low targets older Macs (30 fps cap, no shadows, no bloom, fewer trees, lower resolution). Older GPUs get Low automatically on first launch, and the game suggests Low if it runs slowly.
- **Fewer draw calls:** fixed scenery is merged by material, and characters, cars and planes are baked into one mesh each, which cuts draw calls by about 65 % (2,487 → 809 on Low).

<p align="center"><img src="docs/screenshots/scene-low.png" width="600" alt="Low performance setting"><br><sub>The Low setting: no shadows, thinner forest, 30 fps cap.</sub></p>

### What's new in 0.9

- **Golden-hour look:** low warm sun, image-based lighting, selective bloom, 4× MSAA and a warm color grade on top of the tilt-shift.
- **Terminal and gates:** standing-seam metal roof with lit glazed gables and skylights, glass jet bridges with rotundas, cones, red safety zones and stand numbers painted on the ground.
- **Characters:** figurine-style passengers (casual, business, tourist, senior, backpacker, child) and staff in role uniforms (hi-vis vests, caps, ties), with 6 skin tones.
- **UI:** "Ops Dark Glass" skin with navy glass panels, a blue accent and condensed numerals. Panel positions are unchanged.
- Save format v1 is unchanged, so existing saves still load. See [CHANGELOG.md](CHANGELOG.md).

<p align="center"><img src="docs/screenshots/ui-main-menu.png" width="420" alt="Main menu"></p>

---

## Contents

1. [The game at a glance](#1-the-game-at-a-glance)
2. [Controls](#2-controls)
3. [Interface](#3-interface)
4. [Game modes](#4-game-modes)
5. [Building the terminal](#5-building-the-terminal)
6. [Staff](#6-staff)
7. [Passengers](#7-passengers)
8. [Flights, airlines and runways](#8-flights-airlines-and-runways)
9. [Economy](#9-economy)
10. [Saving](#10-saving)
11. [For developers](#11-for-developers)
12. [Roadmap](#12-roadmap)

---

## 1. The game at a glance

- **A model-kit airport** on an island: a 5-gate terminal, two runways (arrivals and departures), a control tower, a business office for airline deals, a baggage warehouse, hangars, a fire station and parking lots.
- **You build the terminal** on an 18 × 9 grid: check-in desks, security, shops, restaurants, a VIP lounge, a kids' play area, benches, plants, and more.
- **Passengers** arrive by car, go through check-in and then security, wander around based on what they want and how much time they have left, and finally board. How happy they are directly affects your income.
- **Planes** land, taxi, park, get refueled, loaded and inspected, then take off again. A traffic control system makes sure nothing ever conflicts on the runways.
- **Everything is generated in code**: 3D models built from simple shapes, plus music and sound effects synthesized in real time. No external files.

## 2. Controls

| Action | Mouse / keyboard |
|---|---|
| Rotate the camera | left-click + drag |
| Pan the camera | right-click + drag |
| Zoom | mouse wheel, trackpad scroll or pinch |
| Place an item | left-click (the tool stays active so you can keep placing) |
| Rotate the item | **R** |
| Cancel the current tool | right-click |
| Undo the last 3 actions | **Ctrl/Cmd + Z** or ↶ |
| Pause / resume | **Space** |
| Speed ×1 / ×2 / ×3 | **1** / **2** / **3** |
| Lift the terminal roof | **T** |
| Night / day | **N** |
| Contracts | **C** |
| Show plane, vehicle and passenger paths | **B** |
| Music | **M** |
| Close panels | **Esc** |
| Move the camera from the minimap | click on the minimap |

Clicking a building (tower, office, warehouse, bag drop) slowly brings the camera in and lifts its roof. Clicking a staff member or a vehicle opens their card and follows them.

## 3. Interface

```
┌ ✈ Gate Rush │ Operations · Construction · Finances · Staff · Contracts · Reports ─── ↶ ⏸ ▶ ⏩ ×3  Date/time │ ☀ 24°C 🔊 ⚙ ┐
│ Airport card (rating, scenario)                                                            Alerts (n) · Log    │
│ Boarded    · Satisfaction · Flights · Cash                                                 Next flights        │
│                                          3D view                                           Gate utilization    │
│ Minimap (click to move, +/−, views)         [ Inspect · Business · Decor · Building · Staff · Contracts · Sell ] │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

<img src="docs/screenshots/ui-top.png" width="900" alt="Top bar">

| Airport and stats | Alerts, flights, gates | Minimap |
|---|---|---|
| <img src="docs/screenshots/ui-left.png" width="240"> | <img src="docs/screenshots/ui-right.png" width="270"> | <img src="docs/screenshots/ui-minimap.png" width="260"> |

- **Tabs**: Operations opens the control tower flight board, Construction opens the Building menu, Finances shows the ledger, Staff opens hiring, Contracts lists the airlines, Reports opens the full financial report.
- **Airport card**: stars follow satisfaction (one star per 20 %); the bar shows progress to the next star. Click it to open the scenario and its objectives.
- **Stat rows** are clickable: passengers, satisfaction details, flight board, ledger.
- **Alerts**: what needs you right now, with how long it has been going on. Click an alert to jump to it. **Log ▾** shows every announcement.
- **Next Flights** lets you follow an active flight by clicking its row. Select a camera view on the minimap or drag the camera to stop following.
- **Gate utilization**: one segment per gate: in use (plane taxiing), boarding, turnaround, available.
- **Minimap**: click to move the camera there; **+/−** zoom, **⤢** enlarges it, the menu switches camera views.
- **Weather**: click ☀ / 🌙 to switch day and night.

| Build menu | Staff card |
|---|---|
| <img src="docs/screenshots/ui-build-business.png" width="420"> | <img src="docs/screenshots/ui-staff-card.png" width="240"> |

## 4. Game modes

| Mode | What it's about | Starting cash | Length |
|---|---|---|---|
| 🎓 **Tutorial** | Empty terminal and 20 guided steps; the first plane lands as soon as you open a check-in desk | \$30,000 | untimed |
| 🏝️ **Normal** | Sandbox: grow your airport at your own pace, with growth goals | \$25,000 | untimed |
| 🛸 **Aliens** | A flying saucer beams up cars and passengers and blocks gates; click it 3 times to chase it off | \$25,000 | 5 min |
| 🧟 **Zombies** | Toy zombies crawl out of the parking lots; click them and evacuate as many passengers as you can | \$25,000 | 5 min |
| ⛈️ **Storm** | Diverted flights unload shaken passengers who need comfort (cafés, benches) | \$25,000 | 5 min 30 s |
| ⚡ **Rush mode** | Rush hour: timed express flights pay a bonus for every on-time departure | \$25,000 | 6 min |

"Start new airport" jumps straight into Normal mode. "Start tutorial" unlocks the other modes once you finish or skip the tutorial.

## 5. Building the terminal

- Placement is checked against the grid: the cells must be free, the entrance and gates must stay clear, the **access cell** in front of the item must be open, and **no walkway can be cut off**. If a spot doesn't work, the game tells you why (for example, "Access blocked — press R to rotate").
- Decor with no service (plants, trash bins) can go anywhere, even right against the windows.
- **Selling** refunds 50% of the price, **moving** an item (Inspect → Move) is free, and **undo** refunds 100%.

| Item | Price | Upkeep / hr | Purpose |
|---|---|---|---|
| 🛂 Check-in Desk | \$550 | \$45 | required step 1 |
| 🛃 Security Checkpoint | \$900 | \$70 | required step 2 |
| ℹ️ Information Desk | \$600 | \$30 | helps lost passengers |
| ☕ Croissant Café | \$750 | \$65 | hunger |
| 🍝 Bistro Restaurant | \$1,800 | \$120 | hunger |
| 🛍️ Duty-Free Shop | \$1,100 | \$85 | shopping |
| 🧸 Kids Play Area | \$900 | \$40 | play (required by Sunny Holidays) |
| 👑 VIP Lounge | \$2,500 | \$140 | VIPs (required by Azure Wings) |
| 🛋️ Comfort Bench | \$200 | \$5 | rest |
| 🌿 Potted Plant | \$150 | \$5 | lifts the mood nearby |
| 🗑️ Trash Bin | \$120 | \$3 | less litter |

The restrooms, security room and janitor's closet are fixed rooms on the east side of the hall.

## 6. Staff

Every staff member has a **salary**, a **skill** level and a **morale** level (efficiency = skill × morale). A heavy workload wears them down; rest and raises bring morale back up. If morale drops too low, they quit. You can give a raise (+15%) or pay for training (\$250).

| Terminal | Price | Salary / hr | | Ground crew | Price | Salary / hr |
|---|---|---|---|---|---|---|
| 🧑‍💼 Check-in Agent | \$200 | \$18 | | 🦺 Aircraft Marshaller | \$200 | \$16 |
| 🎫 Boarding Agent | \$250 | \$20 | | 🧳 Baggage Handler (tug) | \$220 | \$18 |
| 👮 Security Officer | \$300 | \$30 | | ⛽ Fuel Truck Operator | \$260 | \$20 |
| 💁 Information Agent | \$200 | \$18 | | 🔧 Aircraft Mechanic | \$300 | \$25 |
| 🧽 Janitor | \$150 | \$15 | | 🅿️ Parking Attendant | \$180 | \$15 |
| 🤵 VIP Host | \$350 | \$35 | | 🎧 Air Traffic Controller | \$600 | \$30 |
| 💼 Business Manager | \$1,500 | \$60 | | | | |

- Without an agent, a desk serves passengers **2.2 times slower**. Without a ground crew, a slow outside contractor handles the work.
- **Air traffic controllers** ride the elevator up the tower. The wait between two landing or pushback clearances is 8 s with no controller, 3 s with one, 1.2 s with two and 0.4 s with three.
- The **Business Manager** works out of the office: +15% flight fees and +25% signing bonuses.

## 7. Passengers

1. They arrive by car (1 to 3 per car), each one tied to a specific flight.
2. **Check-in, then security**, in that order (80% of them drop off a bag).
3. If they have more than 17 seconds to spare (29 for an express flight), they take care of what they feel like doing (food, shopping, rest, restrooms, play, VIP, info), picking whichever service is least busy and closest.
4. They head to their gate and board through the jet bridge, at a pace set by the boarding agent.

**Satisfaction** (0–100) drops while they wait in line or at the gate, and goes up when they get served. A passenger who boards at 70 or higher builds up the **combo** (×1.5 after 5 in a row, ×2 after 12, ×3 after 25), which multiplies your revenue. An unhappy or missed passenger breaks it.

## 8. Flights, airlines and runways

| Airline | Profile | Requirement | Fee / flight | Signing bonus |
|---|---|---|---|---|
| 🐦 Pelican Air | budget carrier, big loads | — | \$220 | \$400 |
| 🏝️ Island Hopper | small planes, quick turnarounds | — | \$180 | \$250 |
| ☀️ Sunny Holidays | families with kids | kids play area | \$300 | \$600 |
| ⚡ Polar Express | business shuttles, express flights | 2 security checkpoints | \$420 | \$800 |
| 👑 Azure Wings | premium, lots of VIPs | VIP lounge | \$520 | \$1,200 |

<img src="docs/screenshots/ui-contracts.png" width="420" align="right" alt="Airline contracts">

- Every plane under contract generates a flight at regular intervals. If no gate is free, the flight circles in a holding pattern; if it waits too long, it gets canceled (−\$250) and your relationship with the airline takes a hit. An unhappy airline pulls a plane.
- The contracts panel shows your **bottleneck** (gates, check-in or security) and how many more planes you can take on.
- **Ground turnaround**: a plane only leaves once it's **refueled**, all its **bags** are loaded, and it has no mechanical issue (a 15% risk if a mechanic hasn't inspected it).
- **Delays** cost \$12 per game minute. Past a certain point the plane leaves anyway, and everyone left behind counts as missed (−\$60 each).
- **Conflict-free traffic**: planes and vehicles reserve runways, crossings and stands before they move, and a monitor automatically detects and clears any gridlock. Press **B** to see it (reserved lanes show up in red).

<br clear="right">

<img src="docs/screenshots/ui-flight-board.png" width="560" alt="Control tower flight board">

## 9. Economy

- **Income**: flight fees; a \$45 tax per boarded passenger (×2.5 for VIPs); shop sales (×3 for VIPs); parking; and bonuses (+\$400 for a full plane, +\$600 for an on-time express flight). The combo multiplies all of it.
- **Hourly costs** (every game hour, which is 25 seconds of simulation): a \$180 base, plus each item's upkeep, plus salaries.
- **Penalties**: delays, missed passengers, bags left behind (−\$30 each), cancellations and broken contracts.
- **Bankruptcy** at −\$5,000: the game stops and offers a \$15,000 bailout.

<img src="docs/screenshots/ui-financial-report.png" width="760" alt="Financial report">

## 10. Saving

- **Autosave** in your browser every 30 seconds and when you close the page. Pick up where you left off with **Continue** on the main menu.
- **Performance**: Preferences → Graphics & performance → **Low / Mid / High**. Pick Low on older computers.
- **Save file**: Preferences → System → ⬇️ Export / ⬆️ Import (`.json`), to keep a backup or move to another computer.
- What gets saved: the mode, cash and accounts, your layout, staff, contracts, day and time, stats, night mode and camera. Planes and passengers in progress are not saved; traffic restarts when you load. Saves from older builds (format v1) are converted automatically.

<img src="docs/screenshots/ui-preferences.png" width="420" alt="Preferences">

## 11. For developers

### Run it

Open `index.html` directly in a modern desktop browser with WebGL enabled. The engine and data are embedded. When using a server for development, keep both JSON files next to the HTML to override the embedded tables.

### Build it

```bash
python3 build.py    # packs the airport, engine and tables into index.html
```

| File | Purpose |
|---|---|
| `template.html` | HTML, CSS and the ordered list of `src/` files |
| `src/` | game code, one folder per domain: `core`, `construction`, `modes`, `save`, `anim`, `fx`, `audio`, `render`, `ui` |
| `index.html` | generated build, the file you publish |
| `catalog.json` | items, rooms and staff (rows in Unreal DataTable format, keyed by `Name`) |
| `scenarios.json` | game modes, tutorial, starting staff and contracts |
| `src/core/Traffic.js` | traffic core (graph, reservations, deadlock prevention), no Three.js dependency |
| `src/core/TrafficGraph.json` | graph exported for Unreal Engine |
| `src/render/` | airport mesh decoder, material shader and interactive collection |
| `assets/` | compressed meshes, model dimensions and source fingerprints |
| `tools/` | optional Blender re-export and release inventory |
| `ARCHITECTURE.md` | architecture and Unreal migration plan |
| `docs/GDD.md` | Game Design Document |
| `AGENTS.md` / `CLAUDE.md` | rules and workflow for coding agents |
| `CONTRIBUTING.md` | how to build, test, version and tag |

When you publish, ship `index.html` **and** any JSON files you changed: the game reads the external files first.

### Debugging

`window.GateRush` exposes every system (`Sim`, `Grid`, `Eco`, `Traffic`, `Staff`, `Contracts`, `SaveGame`…). For example, run `GateRush.Traffic.exportGraph()` in the console. Press **B** to see paths and reservations.

### Tests

Run `python3 tests/assets.py` to check the embedded geometry and offline build. Run `CHROME=/path/to/chromium python3 tests/smoke.py` with Python Playwright installed. The smoke test uses the real Three.js scene and renders the collection and advances the game clock without drawing intermediate frames. It checks Normal and Tutorial on Low and High, including placement, undo, save restoration and boarding. This is a simulation test and does not measure FPS. Run `node tests/node_sim.mjs` to play the gameplay core alone, without a browser.


The *AirPort Mania Skills* library provides a test harness (Playwright with a mocked Three.js) and 9 behavior tests covering runway exclusivity, gridlock, the passenger flow, plane phase transitions, placement, the economy and saving.

## 12. Roadmap

- **Alpha (in progress)**: balancing Normal mode, arrivals and baggage claim, passport control, catering, a star rating system, heat maps.
- **Gate Rush Beta (PC)**: port the validated systems to Unreal Engine 5, modular assets (Blender, Substance), a CommonUI interface, and a PC release.

---

*All screenshots are captured from the real-time Three.js build (software rendering, so a GPU will look slightly sharper). © Alexandre Panizzoli / PixBlend.*

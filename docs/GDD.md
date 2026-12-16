# Gate Rush — Game Design Document

| | |
|---|---|
| **Project** | Gate Rush — browser alpha (Three.js) → PC beta and release (Unreal Engine 5) |
| **Version** | Alpha 0.12.1 — December 2026 |
| **Author** | Alexandre Panizzoli / PixBlend |
| **Genre** | Airport management / tycoon, real-time with pause |
| **Platform** | Web browser (Alpha); PC (Beta) |
| **Status** | Playable prototype. Every number in this document comes from `catalog.json`, `scenarios.json` or `CONFIG` in `template.html`. |

---

## 1. Vision

### 1.1 Pitch

*Run a miniature island airport at golden hour.* You lay out the terminal, hire the crew and sign airlines. Then you watch the passengers and planes you've set in motion. It's a model-kit diorama you can play, with a tilt-shift look, and every passenger, plane and baggage tug is simulated.

### 1.2 Design pillars

1. **Readable at a glance.** The player always knows what's wrong and where. Every alert, stat row and announcement is clickable and leads to the spot on the map.
2. **A living miniature.** Things move all the time: cars drop people off, tugs push back, marshallers wave wands. The diorama is fun to watch even on pause.
3. **Short loops, visible causes.** Decisions pay off (or fail) within a game hour, which is 25 s, so cause and effect stay obvious.
4. **Fair simulation.** No hidden dice where it matters. Runway conflicts are impossible by design, and queues, delays and missed passengers come from capacity the player controls.
5. **Cozy, not punishing.** Bankruptcy comes with a bailout, and silly modes (aliens, zombies) sit next to the sandbox.

### 1.3 References

- **Management feel:** Two Point Hospital / Two Point Museum (legible UI, playful tone), Airport CEO (operations depth).
- **Look:** tilt-shift miniature photography, Studio BUCK–style dioramas, warm golden-hour concept art (the project's own references: island overview, terminal hall, apron, UI mock-up, character sheet).

### 1.4 Target player

Management and tycoon fans who like watching systems run, play 20–60 minute sessions, and are on mid-range laptops. The game has to run on a 2012 MacBook (see §9.3).

---

## 2. Core loop

| Time scale | Player does | Game answers with |
|---|---|---|
| **Seconds** | Watches queues, clicks alerts, nudges speed | Passengers served or stuck, satisfaction going up or down, combo building up or breaking |
| **Game hour (25 s)** | Places desks, shops and checkpoints; hires or trains staff | Hourly ledger: fees, sales and taxes against upkeep and wages |
| **Day** | Signs or drops airline contracts, expands the terminal | More flights per hour, new requirements (kids area, VIP lounge, 2 checkpoints) |
| **Scenario** | Meets the objectives (passengers, satisfaction, cash, event goals) | Win screen, unlocks, score |

**The tension:** adding contracts brings in money but needs gates, desks, checkpoints and staff. If capacity lags behind demand, the result is delays, missed passengers, a broken combo and angry airlines.

---

## 3. World

### 3.1 The island

- A squircle-shaped island about 170 × 130 m, with beach and surf, surrounded by sea. Rocky hills sit in the north-east.
- **Playable core:**
  - a 5-gate terminal on an 18 × 9 build grid;
  - an arrivals runway and a departures runway;
  - the apron with jet bridges;
  - the control tower, business office, bag drop and baggage warehouse;
  - the fire station, car parks and the access avenue.
- **Scenery ring (0.12)**
  - runways visually extended to 128 m, a parallel north taxiway with loops and a remote apron with parked planes;
  - a maintenance base (hangars), a cargo terminal, a fuel farm and a long-stay car park;
  - a coastal road.
  
  None of it is simulated yet. It sets the scale and leaves room for later features (§11).

### 3.2 Time, day and weather

- The clock starts at 15:42. One game hour is 25 s at ×1, and the speeds are pause, ×1, ×2 and ×3.
- Day and night is a manual toggle (**N** or the weather pill). At night, terminal glass, apron floodlights, runway edge lights and plane navigation lights come on.
- Storms are a scenario event: rain, dark sky and diverted flights.

---

## 4. Systems

### 4.1 Terminal building

- **Grid** of 18 × 9 cells of 1.55 m. Gates sit along the airside facade and the entrance on the landside facade. Restrooms, the security room and the janitor's closet are fixed rooms on the east side.
- **Placement rules:**
  - the cells must be free;
  - the item's access cell must be open;
  - the entrance and gates stay clear;
  - no walkway can be cut off (the reachability check runs on every placement).
  
  Each rejection explains itself, for example "Access blocked — press R to rotate".
- **Economy of building:**
  - selling refunds 50 %;
  - moving an item is free;
  - undo (last 3 actions) refunds 100 %.

| Item | Cost | Upkeep / h | Role |
|---|---|---|---|
| Check-in Desk | $550 | $45 | Mandatory step 1 (80 % of passengers drop a bag) |
| Security Checkpoint | $900 | $70 | Mandatory step 2 |
| Information Desk | $600 | $30 | Lost passengers |
| Croissant Café | $750 | $65 | Hunger |
| Bistro Restaurant | $1,800 | $120 | Hunger, higher spend |
| Duty-Free Shop | $1,100 | $85 | Shopping |
| Kids Play Area | $900 | $40 | Play; required by Sunny Holidays |
| VIP Lounge | $2,500 | $140 | VIPs; required by Azure Wings |
| Comfort Bench | $200 | $5 | Rest |
| Potted Plant | $150 | $5 | Mood aura |
| Trash Bin | $120 | $3 | Less litter |

### 4.2 Passengers

**Flow:**
1. Arrive by car (1–3 per car), each tied to a flight.
2. Check-in, then security.
3. With spare time (more than 17 s, or 29 s for express), meet one need: food, shopping, rest, restrooms, play, VIP or info. They pick the least busy, closest service.
4. Go to the gate and board through the jet bridge, at the boarding agent's pace.

**Satisfaction** (0–100) drops while queuing or waiting and rises when served.

**Combo:** each passenger who boards at satisfaction 70 or higher adds to a streak.

| Streak | Revenue multiplier |
|---|---|
| 5 | ×1.5 |
| 12 | ×2 |
| 25 | ×3 |

An unhappy or missed passenger breaks the streak.

**Archetypes** (visual and needs flavor): casual, business, tourist, senior, backpacker, child, VIP (×2.5 tax, ×3 shop spend).

### 4.3 Flights and airlines

- **Contracts:** every plane under contract generates a flight on a fixed rotation. Signing pays a bonus; each flight pays a fee.

| Airline | Profile | Requirement | Fee / flight | Signing bonus |
|---|---|---|---|---|
| Pelican Air | Budget, big loads | — | $220 | $400 |
| Island Hopper | Small planes, quick turnarounds | — | $180 | $250 |
| Sunny Holidays | Families | Kids play area | $300 | $600 |
| Polar Express | Business shuttles, express | 2 security checkpoints | $420 | $800 |
| Azure Wings | Premium, many VIPs | VIP lounge | $520 | $1,200 |

- **Flight lifecycle:** inbound → holding (if no gate) → landing → taxi in → parked (deboard, refuel, bags, inspection, boarding) → pushback → taxi out → take-off.
- **Departure conditions:** the plane is refueled, all bags are loaded, and it has no mechanical fault. Skipping the mechanic's inspection carries a 15 % fault risk.
- **Failure states:**
  - holding too long cancels the flight (−$250 and a relationship hit);
  - delays cost $12 per game minute;
  - past the maximum delay the plane leaves, and each passenger left behind costs −$60;
  - an unhappy airline pulls a plane.
- The **Contracts panel** shows the current bottleneck (gates, check-in or security) and how many more planes the airport can take.

### 4.4 Air and ground traffic

- Planes and service vehicles move on a **traffic graph** (runways, taxiways, service roads, stands) with **all-or-nothing reservations**: a mover reserves every segment it needs before it moves.
- Conflicts are impossible by construction: one plane per runway, no vehicle inside a plane's path. A monitor detects gridlock and resolves it (ghost pass after 3 yields).
- **Control tower:** air traffic controllers walk in, ride the lift and sit at a console. Each one shortens the wait between clearances:

| Controllers | Wait between clearances |
|---|---|
| 0 | 8 s |
| 1 | 3 s |
| 2 | 1.2 s |
| 3 | 0.4 s |

- **B** shows paths and reservations.

### 4.5 Staff

- Each staff member has a salary, a **skill** and a **morale**. Efficiency = skill × morale.
- Workload lowers morale; rest and raises restore it. Staff with very low morale quit.
- Actions: a raise (+15 % salary) or training ($250).
- With no agent, a desk works 2.2× slower. With no ground crew, a slow outside contractor does the job.

| Terminal | Hire | Wage / h | Ground | Hire | Wage / h |
|---|---|---|---|---|---|
| Check-in Agent | $200 | $18 | Marshaller | $200 | $16 |
| Boarding Agent | $250 | $20 | Baggage Handler | $220 | $18 |
| Security Officer | $300 | $30 | Fuel Operator | $260 | $20 |
| Information Agent | $200 | $18 | Mechanic | $300 | $25 |
| Janitor | $150 | $15 | Parking Attendant | $180 | $15 |
| VIP Host | $350 | $35 | Air Traffic Controller | $600 | $30 |
| Business Manager | $1,500 | $60 | | | |

The Business Manager gives +15 % flight fees and +25 % signing bonuses.

### 4.6 Economy

- **Income:**
  - flight fees;
  - a $45 tax per boarded passenger (×2.5 for VIPs);
  - shop sales (×3 for VIPs);
  - parking ($15);
  - bonuses: +$400 for a full plane, +$600 for an on-time express.
  
  The combo multiplies all of it.
- **Hourly costs:** $180 base, plus item upkeep, plus wages.
- **Penalties:** delays, missed passengers, bags left behind (−$30 each), cancellations and broken contracts.
- **Bankruptcy** at −$5,000. The game pauses and offers a $15,000 bailout.

### 4.7 Events

| Event | Mode | Mechanic |
|---|---|---|
| UFO | Aliens | A saucer beams up cars and passengers and blocks gates; click it 3 times to repel it |
| Zombies | Zombies | Toy zombies leave the car parks; click them and evacuate passengers (bonus per evacuee) |
| Storm | Storm | Diverted flights bring shaken passengers who need comfort (cafés, benches) |
| Rush hour | Rush mode | Timed express flights pay a bonus when they leave on time |

---

### 4.8 Stories: personalities, crises and the Gazette

All story text is hand-written in `personas.json`, `stories.json` and `crises.json`, then combined with phrase templates and seeded randomness. No LLM runs during play. Details: [STORIES.md](STORIES.md).

- **Personalities.** Each passenger gets a profile (business, tourist, family, senior, backpacker, casual, VIP), two traits (grumpy, foodie, nervous flyer, shopaholic…), a name, a hometown, a job and a one-line backstory. Traits change patience in queues, spending and needs. Passengers think out loud at key moments, in comic-book speech bubbles above their heads (a few at a time, never stacked on top of each other), and every line goes into their diary and write a 1–5 star review when they board or storm off. Click a passenger to read their card and follow them.
- **Live crises, nonstop.** Outside the tutorial a new crisis comes 20–35 s after the last decision, down to 3–10 s at rush level 5 (levels rise at 60, 150, 300 and 600 passengers boarded, and decision time shrinks by up to 20 %). This is the "Gate Rush" pressure. Topics: strikes, VIPs, tornado, earthquake, fog, heatwave, scandals (the CEO and the secretary), fires, cartel smuggling, and airside trouble (bags, seagulls, fuel, mechanics, tower radio), movie nods (snakes on a plane, no pilot, a lost kid to spot in the crowd, a mercenary siege, a stranded traveller living in the terminal, a fake pilot, a lagoon landing, a premonition, a hijacked prison plane, a presidential visit, a vanished daughter, threatening texts, an arrivals hug fest, air-show showoffs, a 1944 plane from a time rift) and viral moments (an unattended bag, an influencer on the tarmac, the King spotted in the VIP lounge). The player picks one of 2–3 reactions before a countdown ends. Reactions show their cost and chance, some need specific staff, and some trigger a follow-up crisis later. Consecutive good outcomes pay a growing "cool head" bonus.
- **The Gazette.** A newspaper printed every three game hours from what actually happened: lead story, briefs, letters from passengers, numbers, weather, classifieds.

## 5. Modes and progression

| Mode | Start cash | Length | Objectives | Starting contracts |
|---|---|---|---|---|
| Tutorial | $30,000 | untimed | 20 guided steps, 50 passengers | none (the first plane lands when a desk opens) |
| Normal | $25,000 | untimed, starts with an empty terminal (planes land once a check-in desk and a security checkpoint are open) | 150 passengers, satisfaction ≥ 70 %, $50,000 cash | Pelican, Island, Sunny |
| Aliens | $25,000 | 5 min | 150 passengers, satisfaction ≥ 50 %, UFO repelled 3 times | Pelican ×2, Island, Azure |
| Zombies | $25,000 | 5 min | 100 passengers evacuated, satisfaction ≥ 40 % | Pelican ×2, Island ×2 |
| Storm | $25,000 | 5 min 30 s | 150 passengers, 100 shaken passengers comforted, satisfaction ≥ 55 % | Pelican ×2, Island, Sunny |
| Rush mode | $25,000 | 6 min | 170 passengers, 15 express flights on time, satisfaction ≥ 60 % | Polar ×3, Pelican |

- **Sandbox** (main menu): a large empty world with a grid and no money or simulation. The player picks any library model and places it piece after piece (drag for a row), with a drop-and-bounce animation, a dust puff and a synthesized note per piece.
- "Start new airport" opens Normal. The event modes unlock after the tutorial is finished or skipped.
- Normal uses `PaxScale` 0.45, so the crowds are smaller and easier to read.
- **Rating:** the airport card shows one star per 20 % satisfaction, with a bar for progress to the next star. A real star-rating system is planned (§11).

---

## 6. UI and UX

### 6.1 Layout ("Ops Center", 0.10)

```
┌ Logo │ Operations · Construction · Finances · Staff · Contracts · Reports ─── ↶ ⏸ ▶ ⏩ ×3  Date/time │ Weather 🔊 ⚙ ┐
│ Airport card (code, rating, scenario)                                                  Alerts (n) · Log      │
│ Passengers · Satisfaction · Flights today · Cash (with trends)                         Next flights          │
│                                       3D diorama                                       Gate utilization      │
│ Minimap (click to move, zoom, views)        [ Inspect · Business · Decor · Building · Staff · Contracts · Sell ] │
└────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Principles

- **Everything points somewhere:** alerts, announcements, stat rows and minimap clicks all move the camera to the cause.
- **Explain refusals:** placement and hiring failures always give the reason and the fix.
- **One click to the answer:** each tab opens exactly one panel, and **Esc** closes them all.
- **Glanceable state:** the gate-utilization bar, flight-status chips and alert ages let the player triage without opening panels.
- **Undo** covers the last 3 build or staff actions. Camera moves never count.
- **Accessibility (to do):** colorblind-safe status colors, UI scale, remappable keys.

### 6.3 Controls

Rotate: left drag · Pan: right drag · Zoom: wheel or pinch · Rotate item: **R** · Undo: **Ctrl/Cmd+Z** · Pause: **Space** · Speeds: **1–3** · Roof: **T** · Night: **N** · Contracts: **C** · Paths: **B** · Music: **M** · Close: **Esc**.

---

## 7. Art direction

- **Miniature diorama at golden hour:**
  - a low warm sun with long soft shadows;
  - image-based lighting from a procedural sky;
  - selective bloom on lights and lit glass;
  - a warm/cool split-tone grade;
  - tilt-shift depth of field that eases off when the camera is close.
- **Palette:**
  - warm concrete apron and dark asphalt;
  - saturated greens and deep teal sea;
  - white aircraft with colored airline liveries;
  - amber interior glow.
- **Architecture:** a standing-seam metal roof with lit glazed gables and skylights, solar panels, and glass jet bridges with rotundas.
- **Characters:** figurine proportions (big head, short limbs), 6 skin tones, readable silhouettes by role:
  - hi-vis vests and ear defenders for the ground crew;
  - caps for security and janitors;
  - ties for management and controllers;
  - suitcases, briefcases and backpacks for passengers.
- **UI:** "Ops Dark Glass": navy translucent panels, a blue accent, condensed numerals (Barlow Semi Condensed) and status colors (green ok, amber warning, red problem, blue info).
- **Alpha 0.12** embeds 89 Blender modules and the assembled Terminal A. Passengers, aircraft, traffic logic and shops retain their procedural systems. The building envelope opens to reveal the player's functional ground floor. The static reference terminal can be inspected with all its original furniture from the main menu.
- **Model gallery** shows catalogue codes, dimensions in metres and component counts. Browsing pauses the active session through the main menu and leaves the layout unchanged. See [asset details](ASSETS.md).

---

## 8. Audio

- Music and sound effects are **synthesized in real time** (Web Audio): a playlist of procedural tracks (next and previous track), UI clicks and event sounds. There are no audio files.
- Volume and mute live in the top-right sound menu, and **M** toggles the music.
- Beta: recorded ambiences (terminal murmur, jet spool-up), and announcement voice-over in several languages.

---

## 9. Technical design (summary)

The details are in [`ARCHITECTURE.md`](../ARCHITECTURE.md). The agent and contributor rules are in [`AGENTS.md`](../AGENTS.md) and [`CONTRIBUTING.md`](../CONTRIBUTING.md).

### 9.1 Alpha stack

- The build combines `template.html`, `src/render`, `assets/airport.grpack` and the JSON tables in one playable `index.html`.
- Three.js r160 and the required addons are embedded from `vendor`. A modern browser with WebGL 2 and `DecompressionStream` can play offline.
- The data tables use Unreal DataTable conventions (rows keyed by `Name`), so they port to UE5 as they are.
- The traffic core (`src/core/Traffic.js`) has no Three.js dependency, and its graph is exported for Unreal (`TrafficGraph.json`).

### 9.2 Save system

- Save format **v2** (adds the random seed; v1 saves are migrated), stored in localStorage. It autosaves every 30 s and on page hide, and can be exported and imported as `.json`.
- Planes and passengers in flight are not saved; traffic restarts on load.
- Any change to the format needs a migration (v2 → v3).

### 9.3 Performance budget

- Target: **30 fps on a 2012 MacBook (Intel HD 4000)** on Low, and 60 fps on a recent laptop on Mid.

| Tier | Resolution | Shadows | Bloom | MSAA | Trees | FPS cap |
|---|---|---|---|---|---|---|
| Low | 0.8× (max 1×) | off | off | 0 | 40 % | 30 |
| Mid | 1× | 2048 PCF | on | 2× | 75 % | — |
| High | up to 2× | 4096 PCF soft | on | 4× | 100 % | — |

- **Draw-call budget:** under 900 on Low. Static scenery is merged by material, and characters, cars and planes are baked into one vertex-colored mesh each. Measured: 2,487 → 809 draw calls on Low.
- Old GPUs get Low automatically on first launch, and a sustained frame rate under 24 fps suggests it.

---

## 10. Balancing

### 10.1 Key numbers

| Parameter | Value |
|---|---|
| Game hour | 25 s at ×1 |
| Base upkeep | $180 / h |
| Passenger tax | $45 (VIP ×2.5) |
| Landing fee (reference) | $320 |
| Parking fee | $15 |
| Delay penalty | $12 / game min |
| Missed passenger | −$60 |
| Bag left behind | −$30 |
| Cancellation | −$250 |
| Bankruptcy / bailout | −$5,000 / $15,000 |

### 10.2 Known issues

- **Normal mode runs at a loss at the start.** Normal now starts empty, so the opening costs depend on what the player builds. The old starter layout cost about $820/h (rents + wages), while the minimum contract income is about $405/h after `PaxScale` 0.45. The player has to sign contracts or cut costs quickly. Options:
  - lower the base upkeep in Normal;
  - start with one more contract;
  - scale wages with `PaxScale`.
- Express windows in Rush mode need tuning once passport control exists.

---

## 11. Roadmap

### Alpha (Three.js), next

- Balance Normal mode (§10.2).
- Arrivals flow: deboarding to baggage claim to exit.
- Passport control.
- Catering trucks.
- A real star rating (several criteria).
- Heat maps (queues, satisfaction, litter).
- Bring the scenery ring into play: a playable second runway, remote stands served by bus, cargo flights.

### Gate Rush Beta (PC, Unreal Engine 5)

- Port the validated systems:
  - traffic core → `GateTrafficCore`;
  - clock → `AirportClockSubsystem`;
  - data tables → UE DataTables.
- Modular assets (Blender, Substance) matching the asset library sheet; skeletal figurine characters.
- A CommonUI interface rebuilt from the Ops Center layout.
- PC release.
- The migration plan and per-system notes are in the *AirPort Mania Skills* library (7 skills, shared contracts, invariants and cross-engine fixtures).

---

## 12. Open questions

1. Should the second runway become a capacity upgrade the player buys, or stay scenery?
2. Remote stands: bus gameplay (a new staff type) or a simple capacity number?
3. Should night be an automatic day cycle, with fewer flights at night, instead of a toggle?
4. Is the combo multiplier (up to ×3) too strong once satisfaction is easy to keep high?
5. Rating: stars from satisfaction only, or a weighted mix (on-time %, satisfaction, profit, safety)?

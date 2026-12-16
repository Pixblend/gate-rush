// =============================================================================
// 9. SIMULATION ENGINE — horloge, vols, avions, voitures, passagers (Sims-like)
// =============================================================================
class SimulationEngine {
  constructor() {
    this.passengers = []; this.cars = []; this.planes = []; this.flights = [];
    this.gates = LAYOUT.gates.map((p, i) => ({ idx: i, x: p.x, standZ: p.z, cell: { x: CONFIG.gates.doorCells[i], z: 0 }, flight: null }));
    this.parking = LAYOUT.parkingSlots.map(pos => ({ pos: pos.clone(), car: null }));   // places de parking (état : voiture garée)
    this.bridges = LAYOUT.bridges.map(b => ({ ...b, ext: 0, target: 0 }));             // passerelles (état : déploiement)
  }
  // ---------------------------------------------------------------- reset
  /** Aménagement de départ classique (2 check-in, 1 sécurité, café, boutique…). Les tests l'utilisent aussi en mode terminal vide. */
  starterLayout() {
    [['checkin', 3, 5], ['checkin', 11, 5], ['security', 7, 3], ['cafe', 12, 1], ['dutyfree', 1, 1], ['bench', 4, 2], ['bench', 10, 3], ['plant', 0, 7], ['plant', 14, 8], ['plant', 6, 6], ['trash', 14, 3], ['trash', 5, 6]]
      .forEach(([t, x, z]) => { const it = Grid.place(t, x, z, 0); if (it) Bus.emit('item:placed', it, false); else console.warn('starter item not placed', t, x, z); });
  }
  reset(sc) {
    this.sc = sc;
    Clock.reset();
    this.seed = SimRNG.seed(SimRNG.fixed ?? Math.random() * 2 ** 32);   // nouvelle partie = nouvelle graine (non sauvegardée en v1)
    this.passengers.forEach(p => this.disposePassenger(p)); this.passengers = [];
    this.cars.forEach(c => Bus.emit('agent:despawn', 'car', c)); this.cars = [];
    this.planes.forEach(pl => Bus.emit('agent:despawn', 'plane', pl)); this.planes = []; this.flights = [];
    this.atcNext = 0; Traffic.reset(); Traffic.build(this.gates, { ...LAYOUT.ground, RW_ARR: LAYOUT.RW_ARR, RW_DEP: LAYOUT.RW_DEP, pushbackZ: CONFIG.gates.pushbackZ }); this.trafficT = 0;
    this.gates.forEach(g => g.flight = null);
    Bus.emit('items:clear');   // vues des objets (meshes, bulles), annulations
    Grid.clear(); placeRooms();
    (this.litter || []).forEach(l => Bus.emit('agent:despawn', 'litter', l)); this.litter = [];
    this.gates.forEach(g => g.nextBoardT = 0);
    this.parking.forEach(s => s.car = null);
    Object.assign(this, { time: 0, clockMin: CONFIG.time.startMinutes, day: 1, nextFlightT: 2.5, carT: 0.5, rushT: 0, divertQueue: [], flightLog: [], flightCounter: 382,
      satEMA: 80, satisfaction: 80, halted: false, auraT: 0, alerts: 0, issues: [], alertCooldown: {}, paxId: 0, vipFeedT: 0 });
    this.lastHour = Math.floor(this.clockMin / 60);
    this.stats = { boarded: 0, missed: 0, lost: 0, expressOnTime: 0, evacuated: 0, comforted: 0, ufoRepelled: 0, flights: 0 };
    Eco.reset(sc.StartMoney); Combo.reset(); Contracts.reset(sc);
    // Aménagement de départ (le tutoriel démarre avec un terminal vide)
    this.emptyHint = false;
    if (!sc.StartEmpty && !sc.EmptyTerminal) this.starterLayout();
    // Parkings déjà bien remplis
    this.parking.forEach(s => { if (SimRNG.next() < 0.85) this.spawnParkedCar(s); });
    // Avions déjà en embarquement + un en approche
    if (!sc.StartEmpty && !sc.EmptyTerminal) { [0, 1, 3].forEach(g => this.createFlight(this.gates[g], 'normal', { atGate: true })); this.createFlight(this.gates[2], 'normal'); }
    Staff.reset(sc);
    this.bridges.forEach((b, i) => { b.ext = this.gates[i].flight?.plane.phase === 'parked' ? 1 : 0; });
    this.flights.forEach(f => { const k = Math.min(3, f.toSpawn); f.toSpawn -= k; for (let i = 0; i < k; i++) this.spawnPassenger(f, V3(srand(-6, 6), CONFIG.groundY, srand(10.1, 10.5)), null); });
  }
  // ---------------------------------------------------------------- update
  update(dt) {
    if (this.halted) return;
    this.time += dt;
    this.clockMin += dt * CONFIG.time.gameMinPerSimSec;
    if (this.clockMin >= 24 * 60) { this.clockMin -= 24 * 60; this.day++; }
    const hour = Math.floor(this.clockMin / 60);
    if (hour !== this.lastHour) { this.lastHour = hour; const up = Eco.onHour(); Bus.emit('float', V3(14.6, 9, -2.5), `-${fmt$(up)} upkeep`, 'loss'); Bus.emit('feed', '🧾', `Hourly upkeep: -${fmt$(up)}`, 'bad'); }
    this.rushT = Math.max(0, this.rushT - dt); this.vipFeedT -= dt;
    this.updateScheduler(dt); this.updateSpawner(dt);
    this.updateFlights(dt);
    this.planes.forEach(pl => this.updatePlane(pl, dt));
    this.updateBridges(dt);
    this.cars.forEach(c => this.updateCar(c, dt));
    this.passengers.forEach(p => this.updatePassenger(p, dt));
    Staff.update(dt);
    this.trafficT += dt; if (this.trafficT >= 1) { Traffic.monitor(this.trafficT, this.trafficHooks()); this.trafficT = 0; }
    this.bagFlow = this.flights.some(f => f.state === 'boarding' && f.bagsLoaded + f.bagsTransit < f.bags);
    this.auraT -= dt; if (this.auraT <= 0) { this.auraT = 0.5; this.applyAuras(0.5); }
    this.sweep();
    this.updateSatisfaction(); this.updateAlerts();
    if (Eco.money <= CONFIG.economy.bankruptcyAt) { this.halted = true; Bus.emit('sfx', 'fanfare', false); Bus.emit('openModal', 'modal-bankrupt'); }
  }
  /** Passerelles : se déploient vers l'avion garé (0 → 1 en 1,25 s) ; l'embarquement attend ext > 0,98. */
  updateBridges(dt) {
    this.bridges.forEach((b, i) => {
      const f = this.gates[i].flight; b.target = f && f.plane && f.plane.phase === 'parked' && f.state !== 'departing' ? 1 : 0;
      b.ext = clamp(b.ext + Math.sign(b.target - b.ext) * dt * 0.8, 0, 1);
    });
  }
  sweep() {
    if (this.passengers.some(p => p.dead)) this.passengers = this.passengers.filter(p => !p.dead);
    if (this.cars.some(c => c.dead)) this.cars = this.cars.filter(c => !c.dead);
    if (this.planes.some(p => p.dead)) this.planes = this.planes.filter(p => !p.dead);
    if (this.flights.some(f => f.state === 'gone')) this.flights = this.flights.filter(f => f.state !== 'gone');
  }
  // ---------------------------------------------------------------- flights
  updateScheduler(dt) {
    this.nextFlightT -= dt;
    if (Crises.groundStop()) return;   // crise : tornade, brouillard, grève des contrôleurs → aucun nouveau vol
    const free = this.gates.filter(g => !g.flight);
    if (this.divertQueue.length && free.length) {
      const n = this.divertQueue.shift(); this.createFlight(spick(free), 'diverted', { pax: n });
      Bus.emit('banner', '⛈️ Diverted flight!', `${n} shaken passengers are landing — comfort them`, 2600); return;
    }
    if (this.sc.StartEmpty && !Grid.byNeed('checkin').length) { this.nextFlightT = Math.min(this.nextFlightT, 0.5); return; }   // tutoriel : 1er avion dès le 1er check-in
    if (this.sc.EmptyTerminal && (!Grid.byNeed('checkin').length || !Grid.byNeed('security').length)) {   // terminal vide : on attend check-in + sécurité
      if (!this.emptyHint && this.time > 1.5) { this.emptyHint = true; Bus.emit('banner', '🏗️ An empty terminal', 'Build a check-in desk and a security checkpoint: the first planes land as soon as both are open', 5000); }
      this.nextFlightT = Math.min(this.nextFlightT, 0.5); return; }
    if (!this.sc.StartEmpty && Contracts.active()) { Contracts.update(dt, free); return; }   // trafic piloté par les contrats
    if (this.nextFlightT > 0) return;
    const active = this.flights.filter(f => f.state === 'inbound' || f.state === 'boarding').length;
    if (!free.length || active >= this.sc.MaxFlights) { this.nextFlightT = 1; return; }
    if ((this.sc.StartEmpty || this.sc.EmptyTerminal) && this.stats.flights === 0 && active === 0) Bus.emit('banner', '🛬 First flight inbound!', 'Passengers are on their way — watch them check in', 2400);
    this.createFlight(spick(free), SimRNG.next() < this.sc.ExpressRatio ? 'express' : 'normal');
    this.nextFlightT = this.sc.FlightIntervalSec * srand(0.8, 1.2);
  }
  updateSatisfaction() {
    const live = this.passengers.filter(p => !p.dead && p.state !== 'leaving' && p.state !== 'outside');
    const avg = live.length ? live.reduce((s, p) => s + p.sat, 0) / live.length : this.satEMA;
    this.satisfaction = live.length ? avg * 0.55 + this.satEMA * 0.45 : this.satEMA;
  }
  onGridChanged() {
    this.litter.filter(l => !Grid.walkable(l.cell.x, l.cell.z)).forEach(l => this.removeLitter(l));
    Staff.reassign();
    for (const p of this.passengers) if (p.inside && ['to_service', 'to_gate', 'wait_service'].includes(p.state)) { if (p.state === 'to_gate') this.goGate(p); else this.decide(p); } }
  onItemRemoved(it) {
    Bus.emit('item:removed', it);
    for (const p of this.passengers) if (p.targetItem === it) { p.targetItem = null; p.slot = -1; p.body.position.y = CONFIG.floorY; this.decide(p); }
    it.queue = []; it.slots.fill(null);
  }
  updateAlerts() {
    const issues = [], A = (key, icon, text, funny, tip, go = '') => issues.push({ key, icon, text, funny, tip, go });   // go = action du lien bleu
    if (!Grid.byNeed('checkin').length) A('nocheckin', '🛂', 'No check-in desk!', 'No check-in desk. Passengers have started checking each other in. It is not going well.', 'Building → Check-in, then Inspect → Assign agent.', 'menu:Building:checkin');
    else if (!Grid.byNeed('security').length) A('nosecurity', '🛃', 'No security checkpoint — passengers are stuck!', 'No security. Travellers are “self-screening”. Nobody feels safer.', 'Building → Security, then Inspect → Assign officer.', 'menu:Building:security');
    for (const it of Grid.items.values()) if (it.queue.length >= 6) A('queue' + it.type, '🐌', `Queue overflowing: ${it.def.FullName}`, `The queue at the ${it.def.Label} now has its own postcode.`, `Build another ${it.def.Label}, and check it has an agent.`, it.def.StaffType && !Staff.isStaffed(it) ? 'inspect:' + it.id : `menu:${it.def.Menu}:${it.type}`);
    this.flights.forEach(f => {
      if (f.state === 'boarding' && this.time > f.deadline) A('delay' + f.code, '⚠️', '', `Flight ${f.code} is late. The pilot is pretending to check the tyres.`, 'More desks upstream and a Boarding agent at the gate.', 'menu:Staff:staff_boarding');
      if (f.blocked) A('ufo' + f.code, '🛸', '', `A saucer is parked over gate G${f.gate.idx + 1}. It did not pay for parking.`, 'Click the saucer 3 times to chase it away.', 'cam:tarmac');
      if (f.state === 'boarding' && !Staff.isGateStaffed(f.gate.idx) && !Staff.hasAssigned('gate' + f.gate.idx)) A('noagent' + f.gate.idx, '🎫', `Gate G${f.gate.idx + 1} has no boarding agent — slow boarding`, `Gate G${f.gate.idx + 1}: no agent, so passengers are boarding by vibes.`, 'Staff → hire a Boarding agent.', 'menu:Staff:staff_boarding');
    });
    Events.alerts(A);   // alertes propres au mode (zombies…)
    for (const it of Grid.items.values()) {
      if (it.def.StaffType && !Staff.isStaffed(it) && !Staff.hasAssigned(it.id)) {
        const ag = CATALOG[it.def.StaffType];
        A('nostaff' + it.def.StaffType, ag.Icon, it.def.NoStaffMode === 'slow' ? `${it.def.FullName} has no ${ag.Label} — half speed` : `${it.def.FullName} is closed — no ${ag.Label}`,
          `${it.def.FullName}: the “back in 5 minutes” sign has been up for an hour.`, `Inspect → click the ${it.def.Label} → Assign.`, 'inspect:' + it.id);
      }
      if (it.type === 'toilets' && it.clean < CONFIG.hygiene.dirtyAt) A('wc', '🚻', 'The toilets are filthy — hire a Janitor', 'The toilets have achieved sentience. Not in a good way.', 'Staff → hire a Janitor.', 'menu:Staff:staff_janitor');
    }
    if (this.litter.length >= 8) A('litter', '🗑️', 'Litter is piling up — add Trash bins & Janitors', 'Litter is piling up. A pigeon has started a family in it.', 'Trash bins next to cafés, plus a Janitor.', 'menu:Decor:trash');
    this.issues = issues; this.alerts = issues.length;
    for (const i of issues) {
      if (!i.text) continue;
      if ((this.alertCooldown[i.key] ?? -99) < this.time - 20) { this.alertCooldown[i.key] = this.time; Bus.emit('feed', i.icon, i.text, 'bad'); }
    }
  }
}
// Les méthodes de chaque domaine sont écrites dans leur propre fichier (classe « mixin »)
// puis copiées sur SimulationEngine : vols et avions (flights.js), arrivées et passagers
// (passengers.js), animation des passagers (anim/passengers.js). UE5 : un composant par domaine.
function mixin(target, source) {
  for (const k of Object.getOwnPropertyNames(source.prototype)) if (k !== 'constructor')
    Object.defineProperty(target.prototype, k, Object.getOwnPropertyDescriptor(source.prototype, k));
}
const Sim = new SimulationEngine();

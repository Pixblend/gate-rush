// =============================================================================
// 9. SIMULATION ENGINE — horloge, vols, avions, voitures, passagers (Sims-like)
// =============================================================================
class SimulationEngine {
  constructor() {
    this.passengers = []; this.cars = []; this.planes = []; this.flights = [];
    this.gates = WORLD.gatePositions.map((p, i) => ({ idx: i, x: p.x, standZ: p.z, cell: { x: CONFIG.gates.doorCells[i], z: 0 }, flight: null }));
  }
  // ---------------------------------------------------------------- reset
  reset(sc) {
    this.sc = sc;
    this.passengers.forEach(p => this.disposePassenger(p)); this.passengers = [];
    this.cars.forEach(c => scene.remove(c.mesh)); this.cars = [];
    this.planes.forEach(pl => { scene.remove(pl.mesh); UI.bubbles.release(pl.bubble); }); this.planes = []; this.flights = [];
    this.atcNext = 0; Traffic.reset(); Traffic.build(this.gates, { ...WORLD.ground, RW_ARR: WORLD.RW_ARR, RW_DEP: WORLD.RW_DEP, pushbackZ: CONFIG.gates.pushbackZ }); this.trafficT = 0;
    this.gates.forEach(g => g.flight = null);
    for (const it of Grid.items.values()) { const m = Build.meshes.get(it.id); if (m) Build.furnitureRoot.remove(m); }
    for (const it of Grid.items.values()) UI.bubbles.release(it.sbubble);
    Undo.reset(); Build.meshes.clear(); Grid.clear(); placeRooms(); Build.hoverItem = null; Build.anims = [];
    (this.litter || []).forEach(l => scene.remove(l.mesh)); this.litter = [];
    this.gates.forEach(g => g.nextBoardT = 0);
    WORLD.parkingSlots.forEach(s => s.car = null);
    Object.assign(this, { time: 0, clockMin: CONFIG.time.startMinutes, day: 1, nextFlightT: 2.5, carT: 0.5, rushT: 0, divertQueue: [], flightLog: [], flightCounter: 382,
      satEMA: 80, satisfaction: 80, halted: false, auraT: 0, alerts: 0, issues: [], alertCooldown: {}, paxId: 0, vipFeedT: 0 });
    this.lastHour = Math.floor(this.clockMin / 60);
    this.stats = { boarded: 0, missed: 0, lost: 0, expressOnTime: 0, evacuated: 0, comforted: 0, ufoRepelled: 0, flights: 0 };
    Eco.reset(sc.StartMoney); Combo.reset(); Contracts.reset(sc);
    // Aménagement de départ (le tutoriel démarre avec un terminal vide)
    if (!sc.StartEmpty) [['checkin', 3, 5], ['checkin', 11, 5], ['security', 7, 3], ['cafe', 12, 1], ['dutyfree', 1, 1], ['bench', 4, 2], ['bench', 10, 3], ['plant', 0, 7], ['plant', 14, 8], ['plant', 6, 6], ['trash', 14, 3], ['trash', 5, 6]]
      .forEach(([t, x, z]) => { if (!Build.placeFree(t, x, z, 0)) console.warn('starter item not placed', t, x, z); });
    // Parkings déjà bien remplis
    WORLD.parkingSlots.forEach(s => { if (Math.random() < 0.85) this.spawnParkedCar(s); });
    // Avions déjà en embarquement + un en approche
    if (!sc.StartEmpty) { [0, 1, 3].forEach(g => this.createFlight(this.gates[g], 'normal', { atGate: true })); this.createFlight(this.gates[2], 'normal'); }
    Staff.reset(sc);
    WORLD.bridges.forEach((b, i) => { b.ext = this.gates[i].flight?.plane.phase === 'parked' ? 1 : 0; WORLD.layoutBridge(b); });
    this.flights.forEach(f => { const k = Math.min(3, f.toSpawn); f.toSpawn -= k; for (let i = 0; i < k; i++) this.spawnPassenger(f, V3(rand(-6, 6), CONFIG.groundY, rand(10.1, 10.5)), null); });
  }
  // ---------------------------------------------------------------- update
  update(dt) {
    if (this.halted) return;
    this.time += dt;
    this.clockMin += dt * CONFIG.time.gameMinPerSimSec;
    if (this.clockMin >= 24 * 60) { this.clockMin -= 24 * 60; this.day++; }
    const hour = Math.floor(this.clockMin / 60);
    if (hour !== this.lastHour) { this.lastHour = hour; const up = Eco.onHour(); UI.float(V3(14.6, 9, -2.5), `-${fmt$(up)} upkeep`, 'loss'); UI.feed('🧾', `Hourly upkeep: -${fmt$(up)}`, 'bad'); }
    WORLD.radar.rotation.y += dt * 1.8;
    this.rushT = Math.max(0, this.rushT - dt); this.vipFeedT -= dt;
    this.updateScheduler(dt); this.updateSpawner(dt);
    this.updateFlights(dt);
    this.planes.forEach(pl => this.updatePlane(pl, dt));
    WORLD.updateBridges(this.gates, dt);
    this.cars.forEach(c => this.updateCar(c, dt));
    this.passengers.forEach(p => this.updatePassenger(p, dt));
    Staff.update(dt);
    this.trafficT += dt; if (this.trafficT >= 1) { Traffic.monitor(this.trafficT, this.trafficHooks()); this.trafficT = 0; }
    WORLD.bagFlow = this.flights.some(f => f.state === 'boarding' && f.bagsLoaded + f.bagsTransit < f.bags);
    this.auraT -= dt; if (this.auraT <= 0) { this.auraT = 0.5; this.applyAuras(0.5); }
    this.sweep();
    this.updateSatisfaction(); this.updateAlerts();
    if (Eco.money <= CONFIG.economy.bankruptcyAt) { this.halted = true; SoundFX.fanfare(false); UI.openModal('modal-bankrupt'); }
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
    const free = this.gates.filter(g => !g.flight);
    if (this.divertQueue.length && free.length) {
      const n = this.divertQueue.shift(); this.createFlight(pick(free), 'diverted', { pax: n });
      UI.banner('⛈️ Diverted flight!', `${n} shaken passengers are landing — comfort them`, 2600); return;
    }
    if (this.sc.StartEmpty && !Grid.byNeed('checkin').length) { this.nextFlightT = Math.min(this.nextFlightT, 0.5); return; }   // tutoriel : 1er avion dès le 1er check-in
    if (!this.sc.StartEmpty && Contracts.active()) { Contracts.update(dt, free); return; }   // trafic piloté par les contrats
    if (this.nextFlightT > 0) return;
    const active = this.flights.filter(f => f.state === 'inbound' || f.state === 'boarding').length;
    if (!free.length || active >= this.sc.MaxFlights) { this.nextFlightT = 1; return; }
    if (this.sc.StartEmpty && this.stats.flights === 0 && active === 0) UI.banner('🛬 First flight inbound!', 'Passengers are on their way — watch them check in', 2400);
    this.createFlight(pick(free), Math.random() < this.sc.ExpressRatio ? 'express' : 'normal');
    this.nextFlightT = this.sc.FlightIntervalSec * rand(0.8, 1.2);
  }
  createFlight(gate, type, opts = {}) {
    const c = opts.airline ?? (type !== 'diverted' && !this.sc.StartEmpty ? Contracts.randomContract() : null), A = c?.a;
    const prefix = A ? A.Code : { express: 'EX', diverted: 'DV', normal: 'GR' }[type];
    const win = (type === 'express' ? CONFIG.flights.expressWindowSec : CONFIG.flights.normalWindowSec) * this.sc.WindowScale;
    const paxTarget = opts.pax ?? Math.max(2, Math.round((A ? randi(A.PaxMin, A.PaxMax) : randi(this.sc.PaxMin, this.sc.PaxMax)) * (this.sc.PaxScale ?? 1)));
    const f = { code: `${prefix}-${this.flightCounter++}`, type, gate, paxTarget, toSpawn: type === 'diverted' ? 0 : paxTarget, reserved: 0, boarded: 0, airline: c,
      vipChance: A?.VipChance, playChance: A?.PlayChance, bags: 0, bagsLoaded: 0, bagsTransit: 0, fueled: !!opts.atGate, fuelClaimed: null, inspected: !!opts.atGate, mechClaimed: null, techHold: 0, techRolled: false, parkedT: 0, marshal: null, dest: type === 'diverted' ? 'Diverted (storm)' : A ? pick(A.Dests) : pick(['Barcelona', 'Rome', 'Vienna', 'Oslo', 'Prague', 'Athens']),
      pax: new Set(), createdAt: this.time, deadline: type === 'diverted' ? Infinity : this.time + win, state: 'inbound', blocked: false, delay: 0, penaltyAcc: 0 };
    gate.flight = f; this.flights.push(f);
    f.plane = this.spawnPlane(f, !!opts.atGate);
    if (opts.atGate) f.state = 'boarding';
    // Journal de la tour de contrôle (vols du jour)
    f.log = { day: this.day, code: f.code, icon: A ? A.Icon : type === 'diverted' ? '⛈️' : '✈️', airline: A ? A.Label : type === 'diverted' ? 'Diverted' : type === 'express' ? 'Express charter' : 'Charter',
      dest: f.dest, gate: gate.idx + 1, arr: this.clockMin, sched: isFinite(f.deadline) ? this.clockMin + (f.deadline - this.time) * CONFIG.time.gameMinPerSimSec : null, f };
    this.flightLog.push(f.log); if (this.flightLog.length > 300) this.flightLog.shift();
    if (!opts.atGate && type !== 'diverted') UI.feed(A ? A.Icon : type === 'express' ? '⚡' : '🛬', `${A ? A.Label + ' ' : 'Flight '}${f.code} inbound → gate G${gate.idx + 1}`, 'info');
    return f;
  }
  updateFlights(dt) {
    const F = CONFIG.flights;
    for (const f of this.flights) {
      if (f.toSpawn > 0 && f.deadline - this.time < this.cutoff(f)) { f.paxTarget -= f.toSpawn; f.toSpawn = 0; }
      if (f.state !== 'boarding') continue;
      const allIn = f.toSpawn === 0 && f.reserved === 0 && f.pax.size === 0;
      if (this.time > f.deadline) {
        if (!f.delay && this.sc.DelayPenaltyScale > 0) UI.feed('⚠️', `Flight ${f.code} is delayed!`, 'bad');
        f.delay += dt;
        f.penaltyAcc += CONFIG.economy.delayPenaltyPerGameMin * CONFIG.time.gameMinPerSimSec * dt * this.sc.DelayPenaltyScale;
        if (f.penaltyAcc >= 25) { Eco.spend('penalties', f.penaltyAcc, f.plane.mesh.position, 'delay'); f.penaltyAcc = 0; }
      }
      if (f.blocked) continue;
      if (f.plane.phase === 'parked') this.groundService(f, dt);
      if (allIn && f.plane.phase === 'parked' && !f.techRolled) {   // sans inspection mécanicien : risque de panne technique
        f.techRolled = true;
        if (!f.inspected && Math.random() < 0.15) { f.techHold = this.time + 10; UI.feed('🔧', `${f.code}: technical issue! Waiting for a mechanic`, 'bad'); }
      }
      if (allIn && f.plane.phase === 'parked' && this.groundReady(f)) this.depart(f, false);
      else if (f.delay > this.sc.MaxDelaySec) this.depart(f, true);
    }
  }
  /** Réponses du moniteur anti-deadlock : céder le passage / débloquer proprement */
  trafficHooks() {
    const find = id => ({ pl: this.planes.find(p => p.agent === id), st: Staff.list.find(x => x.agent === id) });
    return {
      yieldAgent: (id, why) => {
        const { pl, st } = find(id);
        if (st) { Ground.yieldTo(st); UI.feed('🚦', `Ground control: ${st.def.Label} ${st.name} gives way (${why})`, 'info'); }
        else if (pl && (pl.phase === 'approach' || pl.phase === 'holding')) { Traffic.releaseAll(id); pl.phase = 'go_around'; UI.feed('🛫', `${pl.flight.code}: go-around ordered by the tower`, 'info'); }
        else if (pl) { const keep = pl.phase === 'parked' || pl.phase === 'pushback_wait' ? [`STAND${pl.flight.gate.idx}`] : []; for (const r of [...(Traffic.agents.get(id)?.held || [])]) if (!keep.includes(r)) Traffic.release(id, r); }
      },
      recover: (id, why) => {
        const { pl, st } = find(id);
        if (st) { Ground.recover(st); UI.feed('🛠️', `Ground control cleared a stuck ${st.def.Label.toLowerCase()} (${why})`, 'info'); }
        else if (pl) { const ag = Traffic.agents.get(id); if (ag) ag.stillT = 0; }   // avion : les attentes de clairance sont toujours légitimes
      },
    };
  }
  /** Service au sol de secours (sous-traitant lent) : l'équipe embauchée fait tout plus vite */
  groundService(f, dt) {
    f.parkedT += dt;
    if (!f.fueled && f.parkedT > 18 && !f.fuelClaimed) f.fueled = true;
    const rate = 0.25 + (Staff.count('staff_baggage') ? 0 : 0.3);
    if (f.bagsLoaded + f.bagsTransit < f.bags) f.bagsLoaded = Math.min(f.bags - f.bagsTransit, f.bagsLoaded + rate * dt);
    if (f.techHold > this.time && !Staff.count('staff_mechanic') && f.techHold - this.time > 10) f.techHold = this.time + 10;
  }
  groundReady(f) { return f.fueled && f.bagsLoaded >= f.bags - 0.001 && !(f.techHold > this.time); }
  groundWaiting(f) { const w = []; if (!f.fueled) w.push('⛽'); if (f.bagsLoaded < f.bags - 0.001) w.push(`🧳${Math.ceil(f.bags - f.bagsLoaded)}`); if (f.techHold > this.time) w.push('🔧'); return w.join(' '); }
  cutoff(f) { return f.type === 'express' ? CONFIG.flights.expressCutoffSec : CONFIG.flights.spawnCutoffSec; }
  depart(f, forced) {
    f.state = 'departing';
    if (f.penaltyAcc > 0) { Eco.spend('penalties', f.penaltyAcc); f.penaltyAcc = 0; }
    const missed = [...f.pax];
    missed.forEach(p => {
      this.stats.missed++;
      if (p.state === 'abducted') { f.pax.delete(p); p.flight = null; return; }
      this.sendLeaving(p, '😡'); p.sat = Math.min(p.sat, 15); this.recordSat(p.sat);
    });
    if (missed.length) { Eco.spend('penalties', missed.length * CONFIG.economy.missedPaxPenalty, f.plane.mesh.position, 'missed'); Combo.break(`${missed.length} missed passenger(s)`); }
    const lostBags = Math.ceil(f.bags - f.bagsLoaded - 0.001);
    if (lostBags > 0) { this.stats.bagsLost = (this.stats.bagsLost || 0) + lostBags; Eco.spend('penalties', lostBags * 30); UI.feed('🧳', `${f.code} left ${lostBags} bag(s) behind (-${fmt$(lostBags * 30)})`, 'bad'); }
    const pos = f.plane.mesh.position;
    const fee = Eco.earn('flights', f.airline ? f.airline.a.Fee * (Staff.hasManager() ? CONFIG.manager.feeMult : 1) : CONFIG.economy.landingFee);
    if (f.airline) f.airline.revenue = (f.airline.revenue || 0) + fee;
    const late = this.time > f.deadline + CONFIG.contracts.lateGraceSec;   // tolérance de quelques secondes
    Contracts.onDepart(f, late);
    if (f.log) Object.assign(f.log, { dep: this.clockMin, late, boarded: f.boarded, target: f.paxTarget, f: null });
    let icon = '🛫', msg = `${f.code} takes off — ${f.boarded}/${f.paxTarget} on board`;
    if (f.boarded >= f.paxTarget && f.paxTarget >= 4) { Eco.earn('bonuses', CONFIG.economy.fullPlaneBonus * Combo.mult, pos, 'gold'); icon = '🎉'; msg = `Full plane! ${f.code} (+${fmt$(CONFIG.economy.fullPlaneBonus * Combo.mult)})`; SoundFX.chime(1); }
    if (f.type === 'express' && !late) { this.stats.expressOnTime++; Eco.earn('bonuses', CONFIG.economy.punctualityBonus * Combo.mult, V3(pos.x, pos.y + 1, pos.z), 'gold'); icon = '⚡'; msg = `${f.code} right on time! Punctuality bonus`; SoundFX.cash(); }
    if (late) { icon = '🐢'; msg = `${f.code} left late (${Math.round(f.delay)}s)`; }
    UI.feed(icon, msg, late ? 'bad' : 'good');
    this.stats.flights++;
    f.plane.phase = 'pushback_wait';
  }
  // ---------------------------------------------------------------- planes
  spawnPlane(f, atGate) {
    const livery = f.type === 'diverted' ? 0x64748b : f.airline ? f.airline.a.Color : pick([0x38bdf8, 0xf43f5e, 0xfacc15, 0xa855f7, 0x10b981, 0xf97316]);
    const mesh = makeAirplane(livery, f.type === 'express'); scene.add(mesh);
    const i = f.gate.idx, agent = Traffic.register('plane', f.code, f.type === 'diverted' ? 30 : 20);
    // état cinématique pur (x,y,z,yaw…) → le mesh n'est qu'une projection (syncPlane)
    const pl = { mesh, flight: f, phase: atGate ? 'parked' : 'holding', t: 0, speed: 0, agent, s: { x: -78, y: 12, z: WORLD.RW_ARR, yaw: 0, rz: 0, rx: 0 },
      bubble: UI.bubbles.acquire('plane'), dead: false, hold: rand(0, 6) };
    if (atGate) { Object.assign(pl.s, { x: f.gate.x, y: 0.25, z: f.gate.standZ, yaw: -Math.PI / 2 }); Traffic.acquire(agent, [`STAND${i}`]); Traffic.agents.get(agent).parked = true; }
    this.syncPlane(pl); this.planes.push(pl); return pl;
  }
  syncPlane(pl) { const m = pl.mesh, s = pl.s; m.position.set(s.x, s.y, s.z); m.rotation.set(s.rx, s.yaw, s.rz); }
  /** Pas cinématique vers (tx,tz) sur l'état pur ; true à l'arrivée */
  stepTo(st, tx, tz, speed, dt, reverse = false, turn = 5) {
    const dx = tx - st.x, dz = tz - st.z, d = Math.hypot(dx, dz), step = speed * dt;
    if (d > 0.01) st.yaw = lerpAngle(st.yaw, yawVeh(dx, dz) + (reverse ? Math.PI : 0), Math.min(1, dt * turn));
    if (d <= step) { st.x = tx; st.z = tz; return true; }
    st.x += dx / d * step; st.z += dz / d * step; return false;
  }
  moveVehicle(mesh, tx, tz, speed, dt, reverse = false, turn = 5) {
    const dx = tx - mesh.position.x, dz = tz - mesh.position.z, d = Math.hypot(dx, dz), step = speed * dt;
    if (d > 0.01) mesh.rotation.y = lerpAngle(mesh.rotation.y, yawVeh(dx, dz) + (reverse ? Math.PI : 0), Math.min(1, dt * turn));
    if (d <= step) { mesh.position.x = tx; mesh.position.z = tz; return true; }
    mesh.position.x += dx / d * step; mesh.position.z += dz / d * step; return false;
  }
  /**
   * Avions : chaque segment du graphe airside exige des ressources réservées en tout-ou-rien.
   *  holding  → clairance atterrissage [RWY_ARR, COLi, STANDi]   (attente en vol = légitime)
   *  rollout  → à la bretelle : clairance de traversée [RWY_DEP, XINGi]   (attente sur piste = légitime)
   *  taxi_in  → libère RWY_ARR quand la queue a dégagé la piste, RWY_DEP / XINGi / COLi au poste
   *  pushback_wait → clairance [COLi, XINGi, RWY_DEP] ; pushback libère STANDi (porte libre)
   *  lineup   → libère COLi et XINGi ; takeoff libère RWY_DEP passé le bout de piste
   */
  updatePlane(pl, dt) {
    const f = pl.flight, g = f.gate, i = g.idx, storm = Events.storm.w, st = pl.s, A = pl.agent, ag = Traffic.agents.get(A), HALF = 5.8;
    pl.t += dt; if (ag) { ag.legitWait = false; ag.parked = false; }
    switch (pl.phase) {
      case 'holding': {   // circuit d'attente hors de l'île tant que la piste/colonne/poste ne sont pas libres
        pl.hold += dt * 0.6; Object.assign(st, { x: -86 + Math.cos(pl.hold) * 7, z: WORLD.RW_ARR + Math.sin(pl.hold) * 7, y: 12, yaw: -pl.hold - Math.PI / 2, rz: 0.25, rx: 0 });
        if (ag) ag.legitWait = true;
        if (dt > 0 && Tower.ready() && Traffic.acquire(A, ['RWY_ARR', `COL${i}`, `STAND${i}`, ...Traffic.zones(-44, g.x + 6)], 'landing clearance')) { Tower.granted(); pl.phase = 'approach'; pl.t = 0; Object.assign(st, { x: -78, z: WORLD.RW_ARR, y: 12, yaw: 0, rz: 0 }); }
        break;
      }
      case 'approach': {
        const k = Math.min(1, pl.t / 6.5), td = Math.min(-14, g.x - 7);
        st.x = lerp(-78, td, k); st.y = 12 * Math.pow(1 - k, 1.4) + 0.25 + Math.sin(pl.t * 5) * 0.35 * storm * (1 - k);
        st.rz = 0.07 * k; st.rx = Math.sin(pl.t * 9) * 0.14 * storm * (1 - k);
        if (k >= 1) { pl.phase = 'rollout'; pl.speed = 13; st.rx = st.rz = 0; st.y = 0.25; }
        break;
      }
      case 'rollout':
        if (st.x < g.x) { pl.speed = Math.max(4, pl.speed - 7 * dt); st.x = Math.min(g.x, st.x + pl.speed * dt);
          Traffic.zones(-44, st.x - 7).forEach(r => Traffic.release(A, r)); break; }   // zones dépassées rendues
        if (ag) ag.legitWait = true;   // arrêté à la bretelle en attendant la traversée
        if (dt > 0 && Traffic.acquire(A, ['RWY_DEP', `XING${i}`, `COL${i}`, `STAND${i}`, 'RWY_ARR'], 'runway crossing')) pl.phase = 'taxi_in';
        break;
      case 'taxi_in': {
        const k = f.marshal?.state === 'working' ? 1.4 : Staff.count('staff_marshal') ? 1 : 0.8;   // placeur présent : roulage plus rapide
        const done = this.stepTo(st, g.x, g.standZ, 4.2 * k, dt);
        if (st.z - HALF > WORLD.RW_ARR + 3.3) Traffic.release(A, 'RWY_ARR');          // la queue a dégagé la piste d'arrivée
        if (st.z - HALF > WORLD.RW_DEP + 3.3) { Traffic.release(A, 'RWY_DEP'); Traffic.zones(-44, 40).forEach(r => Traffic.release(A, r)); }   // … puis la piste de départ
        if (done) {
          Traffic.release(A, 'RWY_ARR'); Traffic.release(A, 'RWY_DEP'); Traffic.release(A, `XING${i}`); Traffic.release(A, `COL${i}`); Traffic.zones(-44, 40).forEach(r => Traffic.release(A, r));
          pl.phase = 'parked'; st.yaw = -Math.PI / 2; f.state = 'boarding';
          if (f.type === 'diverted') this.unloadDiverted(f);
          else UI.feed('🛬', `${f.code} at gate G${i + 1} — now boarding`, 'info');
        }
        break;
      }
      case 'parked': if (ag) ag.parked = true; break;
      case 'pushback_wait':   // départ autorisé seulement quand la colonne, le croisement de service et la piste de départ sont libres
        if (ag) { ag.legitWait = true; ag.parked = true; }
        if (dt > 0 && Tower.ready() && Traffic.acquire(A, [`COL${i}`, `XING${i}`, 'RWY_DEP', ...Traffic.zones(g.x - 7, 40)], 'pushback clearance')) { pl.phase = 'pushback'; Tower.granted(); }
        break;
      case 'pushback':
        if (this.stepTo(st, g.x, CONFIG.gates.pushbackZ, 1.8, dt, true, 0)) { pl.phase = 'taxi_out'; Traffic.release(A, `STAND${i}`); if (g.flight === f) g.flight = null; }
        break;
      case 'taxi_out':   // s'arrête nez sur la piste de départ (jamais sur la piste d'arrivée)…
        if (this.stepTo(st, g.x, WORLD.RW_DEP + 2.6, 4.5, dt)) { pl.phase = 'lineup'; pl.t = 0; }
        break;
      case 'lineup':     // … puis vire vers l'est en rejoignant l'axe
        st.yaw = lerpAngle(st.yaw, 0, Math.min(1, dt * 4)); st.z = lerp(st.z, WORLD.RW_DEP, Math.min(1, dt * 4)); st.x += dt * 1.5;
        if (pl.t > 0.8) { pl.phase = 'takeoff'; pl.speed = 3; pl.t = 0; Traffic.release(A, `COL${i}`); Traffic.release(A, `XING${i}`); }
        break;
      case 'takeoff':
        pl.speed += 9 * dt; st.x += pl.speed * dt;
        if (st.x > g.x + 14) { st.y += pl.speed * 0.22 * dt; st.rz = Math.min(0.22, st.rz + dt * 0.25); st.rx = Math.sin(pl.t * 8) * 0.1 * storm; }
        Traffic.zones(-44, st.x - 7).forEach(r => Traffic.release(A, r));
        if (st.x > 34) { Traffic.release(A, 'RWY_DEP'); Traffic.zones(-44, 40).forEach(r => Traffic.release(A, r)); }
        if (st.x > 85) { pl.dead = true; f.state = 'gone'; scene.remove(pl.mesh); UI.bubbles.release(pl.bubble); Traffic.unregister(A); }
        break;
      case 'go_around':   // résolution anti-deadlock : remise des gaz puis retour en circuit d'attente
        st.x += 14 * dt; st.y = Math.min(12, st.y + 4 * dt); st.rz = 0.1;
        if (st.y >= 12) { pl.phase = 'holding'; st.rz = 0; }
        break;
    }
    if (!pl.dead) { this.syncPlane(pl); Traffic.report(A, st.x, st.z, ['approach', 'rollout', 'taxi_in', 'pushback', 'taxi_out', 'lineup', 'takeoff', 'go_around', 'holding'].includes(pl.phase) && !(pl.phase === 'rollout' && st.x >= g.x)); }
    const m = pl.mesh;
    // Bulle avion
    if (!pl.dead) {
      let html = '', cls = 'plane';
      const icon = f.type === 'express' ? '⚡' : f.type === 'diverted' ? '⛈️' : '✈️';
      if (pl.phase === 'holding') html = `🔄 ${f.code} holding — runway busy`;
      else if (pl.phase === 'rollout' && pl.s.x >= g.x) { html = `✋ ${f.code} waiting to cross`; cls += ' warn'; }
      else if (pl.phase === 'approach' || pl.phase === 'rollout' || pl.phase === 'taxi_in') html = `🛬 ${f.code} → G${g.idx + 1}`;
      else if (pl.phase === 'pushback_wait') html = `⏸ ${f.code} awaiting pushback clearance`;
      else if (pl.phase === 'parked') {
        if (f.blocked) { html = `🛸 Gate blocked!`; cls += ' warn'; }
        else if (f.state === 'boarding' && this.time > f.deadline) { html = `⚠️ Delayed +${Math.ceil(this.time - f.deadline)}s · ${f.boarded}/${f.paxTarget}`; cls += ' warn'; }
        else if (f.state === 'boarding') { const w = this.groundWaiting(f); html = `${icon} ${f.code} · 🧑 ${f.boarded}/${f.paxTarget} · ⏱ ${Math.max(0, Math.ceil(f.deadline - this.time))}s${w ? ` · ⏳ ${w}` : ''}`; if (f.type === 'express') cls += ' express'; }
      } else if (pl.phase === 'pushback' || pl.phase === 'taxi_out') html = `🛫 ${f.code}`;
      UI.bubbles.place(pl.bubble, m.position, 6.6, html, !!html && (cls.includes('warn') || pl.phase !== 'parked' || camera.position.distanceTo(m.position) < 19), cls);
    }
  }
  unloadDiverted(f) {
    f.deadline = this.time + CONFIG.flights.divertedWindowSec;
    const door = Grid.cellCenter(f.gate.cell.x, 0);
    for (let i = 0; i < f.paxTarget; i++) {
      const p = this.spawnPassenger(f, V3(door.x + rand(-0.5, 0.5), CONFIG.floorY, door.z + rand(0, 0.4)), [], { sat: rand(35, 48), inside: true, vipChance: 0 });
      p.flowStep = CONFIG.pax.flow.length; p.needs.hunger = rand(0.7, 1); p.needs.rest = rand(0.7, 1); p.needs.shopping = rand(0, 0.3); p.stressed = true;
      this.decide(p);
    }
    UI.feed('⛈️', `${f.code}: ${f.paxTarget} shaken passengers disembark`, 'info');
  }
  // ---------------------------------------------------------------- cars
  spawnParkedCar(slot) {
    const mesh = makeCar(); mesh.position.copy(slot.pos); scene.add(mesh);
    const c = { mesh, slot, flight: null, k: 0, path: [], idx: 0, state: 'parked', timer: rand(10, 90), dead: false, abducted: false, dropped: true };
    slot.car = c; this.cars.push(c); return c;
  }
  spawnCar(flight, k) {
    const free = WORLD.parkingSlots.filter(s => !s.car);
    const park = free.length && (!flight || Math.random() < (flight.type === 'express' ? 0.15 : 0.62)); // Express : dépose-minute
    if (!park && !flight) return;
    const mesh = makeCar(); mesh.position.set(-36, 0.22, 15); scene.add(mesh);
    const c = { mesh, flight, k, slot: null, state: 'driving', timer: 0, dead: false, abducted: false, dropped: false, idx: 0, speed: rand(7.5, 9.5) };
    if (park) { c.slot = pick(free); c.slot.car = c; c.mode = 'park'; c.path = [V3(17.5, 0, 15), V3(17.5, 0, c.slot.pos.z), V3(c.slot.pos.x, 0, c.slot.pos.z)]; }
    else { c.mode = 'dropoff'; c.stopX = rand(-5, 5); c.path = [V3(-15.5, 0, 15), V3(-14.2, 0, 11.4), V3(c.stopX, 0, 11.4)]; }
    this.cars.push(c);
  }
  updateSpawner(dt) {
    this.carT -= dt; if (this.carT > 0) return;
    this.carT = this.sc.CarIntervalSec * rand(0.7, 1.3) / (this.rushT > 0 ? 2.6 : 1);
    if (this.cars.filter(c => c.state !== 'parked').length >= CONFIG.limits.maxCars + (this.rushT > 0 ? 6 : 0)) return;
    if (this.passengers.length >= CONFIG.pax.maxInTerminal) return;
    const cands = this.flights.filter(f => f.toSpawn > 0 && f.state !== 'departing' && f.deadline - this.time > this.cutoff(f));
    if (!cands.length) { if (Math.random() < 0.3) this.spawnCar(null, 0); return; }
    const f = cands.reduce((a, b) => a.deadline < b.deadline ? a : b);
    const k = Math.min(f.toSpawn, randi(1, 3)); f.toSpawn -= k; f.reserved += k; this.spawnCar(f, k);
  }
  dropPassengers(c, from) {
    if (c.dropped) return; c.dropped = true;
    const f = c.flight; if (!f) return;
    f.reserved -= c.k;
    if (f.state !== 'boarding' && f.state !== 'inbound') { f.paxTarget -= c.k; return; }
    for (let i = 0; i < c.k; i++) {
      const start = V3(from.x + rand(-0.4, 0.4), CONFIG.groundY, from.z + rand(-0.3, 0.3));
      const ex = pick([-0.775, 0.775]);
      const path = c.mode === 'park'
        ? [V3(19.6, 0, start.z), V3(15.5, 0, 10.35), V3(ex, 0, 10.35)]
        : [V3(start.x, 0, 10.35), V3(ex, 0, 10.35)];
      this.spawnPassenger(f, start, path);
    }
  }
  removeCar(c) {
    if (c.dead) return; c.dead = true; scene.remove(c.mesh);
    if (c.slot && c.slot.car === c) c.slot.car = null;
    if (c.flight && !c.dropped) { c.flight.reserved -= c.k; c.flight.paxTarget -= c.k; c.dropped = true; }
  }
  updateCar(c, dt) {
    if (c.dead || c.abducted) return;
    const m = c.mesh;
    const follow = () => { const t = c.path[c.idx]; if (!t) return true; if (this.moveVehicle(m, t.x, t.z, c.speed, dt, false, 8)) c.idx++; return c.idx >= c.path.length; };
    if (c.state === 'driving') {
      if (follow()) {
        if (c.mode === 'park') {
          c.state = 'parked'; c.timer = rand(25, 70);
          { const gd = Staff.list.find(x => x.type === 'staff_parking'); Eco.earn('parking', CONFIG.economy.parkingFee * (gd ? 1 + 0.4 * Staff.eff(gd) : 1), m.position); if (gd) gd.tasks++; }
          this.dropPassengers(c, V3(c.slot.pos.x - 1, 0, c.slot.pos.z));
        } else { c.state = 'dropping'; c.timer = 1.1; this.dropPassengers(c, V3(c.stopX, 0, 10.2)); }
      }
    } else if (c.state === 'dropping') {
      c.timer -= dt; if (c.timer <= 0) { c.state = 'leaving'; c.idx = 0; c.path = [V3(14.2, 0, 11.4), V3(15.5, 0, 15), V3(42, 0, 15)]; }
    } else if (c.state === 'parked') {
      c.timer -= dt; if (c.timer <= 0) { c.state = 'leaving'; c.idx = 0; c.path = [V3(17.5, 0, c.slot.pos.z), V3(17.5, 0, 15), V3(42, 0, 15)]; c.speed = 8; }
    } else if (c.state === 'leaving') {
      if (c.slot && c.idx >= 1 && c.slot.car === c) c.slot.car = null;
      if (follow()) this.removeCar(c);
    }
  }
  // ---------------------------------------------------------------- passengers
  spawnPassenger(f, start, outdoorPath, opts = {}) {
    const vip = Math.random() < (opts.vipChance ?? f.vipChance ?? this.sc.VipChance);
    const mesh = makePassenger(vip); mesh.position.copy(start); scene.add(mesh);
    const p = { id: ++this.paxId, mesh, flight: f, vip, sat: opts.sat ?? CONFIG.pax.baseSat + rand(-6, 6),
      needs: { vip: vip ? 1 : 0, play: Math.random() < (f.playChance ?? 0.18) ? rand(0.5, 1) : 0, hunger: rand(0.1, 0.9), shopping: Math.min(1, rand(0, 1) * (vip ? 1.4 : 1)), rest: rand(0, 0.6), toilet: Math.random() < 0.55 ? rand(0.3, 0.95) : 0, info: Math.random() < 0.22 ? rand(0.5, 1) : 0 },
      state: 'outside', path: outdoorPath, pathIdx: 0, inside: !!opts.inside, flowStep: 0, waitNeed: null, bridge: null, targetItem: null, slot: -1, timer: 0, waitT: 0, retryT: 0,
      panic: false, panicT: 0, comforted: false, stressed: false, jitter: { x: rand(-0.28, 0.28), z: rand(-0.28, 0.28) }, walkPhase: rand(0, 6), yawT: 0,
      moving: false, gemTier: -1, bubble: UI.bubbles.acquire(vip ? 'vip' : ''), dead: false };
    if (!outdoorPath) {
      const ex = pick([-0.775, 0.775]); p.path = [V3(ex, 0, 10.35)];
    }
    if (p.path.length === 0 && p.inside) p.state = 'idle';
    else if (p.path) p.path.push(Grid.cellCenter(p.path.length && p.path[p.path.length - 1].x > 0 ? 8 : 7, 8));
    f.pax.add(p); this.passengers.push(p);
    if (vip) { SoundFX.vip(); if (this.vipFeedT <= 0) { UI.feed('👑', `VIP passenger for ${f.code} — spends ×${CONFIG.economy.vipSpendMult}`, 'gold'); this.vipFeedT = 8; } }
    return p;
  }
  disposePassenger(p) { scene.remove(p.mesh); p.mesh.getObjectByName('gem')?.material.dispose(); UI.bubbles.release(p.bubble); }
  removePassenger(p) { if (p.dead) return; this.detach(p); if (p.flight) p.flight.pax.delete(p); p.dead = true; this.disposePassenger(p); }
  /** Pièce fixe dans laquelle se trouve l'entité (toilettes…) ou null. */
  roomAt(pos) { const c = Grid.clampCell(Grid.worldToCell(pos)), it = Grid.itemAt(c.x, c.z); return it && it.fixed ? it : null; }
  cellOf(p) { const r = this.roomAt(p.mesh.position); return r ? { ...r.access } : Grid.clampCell(Grid.worldToCell(p.mesh.position)); }
  setPath(p, cells, endPoint = null) {
    const room = p.inside ? this.roomAt(p.mesh.position) : null;
    p.path = cells.map(c => { const v = Grid.cellCenter(c.x, c.z); v.x += p.jitter.x; v.z += p.jitter.z; return v; });
    if (room) p.path.unshift(roomDoor(room), accessPos(room));
    if (endPoint) p.path.push(endPoint); p.pathIdx = 0;
  }
  followPath(p, speed, dt) {
    if (!p.path || p.pathIdx >= p.path.length) { p.moving = false; return true; }
    let move = speed * dt; const pos = p.mesh.position; p.moving = true;
    while (move > 0 && p.pathIdx < p.path.length) {
      const t = p.path[p.pathIdx], dx = t.x - pos.x, dz = t.z - pos.z, d = Math.hypot(dx, dz);
      if (d > 0.001) p.yawT = yawChar(dx, dz);
      if (d <= move) { pos.x = t.x; pos.z = t.z; move -= d; p.pathIdx++; } else { pos.x += dx / d * move; pos.z += dz / d * move; move = 0; }
    }
    return p.pathIdx >= p.path.length;
  }
  decide(p) {
    const f = p.flight;
    if (!f || f.state === 'departing' || f.state === 'gone') { this.sendLeaving(p, '😡'); return; }
    const flow = CONFIG.pax.flow;
    if (p.flowStep < flow.length) {
      const need = flow[p.flowStep];
      if (!this.goService(p, need)) { p.state = 'wait_service'; p.waitNeed = need; p.retryT = 1.5; this.walkNear(p, p.flowStep === 0 ? { x: pick([6, 9]), z: 6 } : { x: pick([5, 10]), z: 3 }, 2); }
      return;
    }
    const remaining = f.deadline - this.time;
    const needWindow = CONFIG.pax.minTimeForNeeds + (f.type === 'express' ? CONFIG.pax.expressNeedsExtra : 0);
    if (!p.panic && remaining > needWindow) {
      const needs = Object.entries(p.needs).filter(n => n[1] > 0.35).sort((a, b) => b[1] - a[1]);
      for (const [n] of needs) if (this.goService(p, n)) return;
    }
    this.goGate(p);
  }
  goService(p, need) {
    const items = Grid.byNeed(need).filter(it => Staff.canServe(it)); if (!items.length) return false;
    const from = this.cellOf(p); let best = null, bs = Infinity;
    for (const it of items) {
      const load = (it.slots.filter(Boolean).length + it.queue.length) / Math.max(1, it.slots.length);
      const s = load * 4 + (Math.abs(it.access.x - from.x) + Math.abs(it.access.z - from.z)) * 0.25;
      if (s < bs) { bs = s; best = it; }
    }
    const path = Grid.findPath(from, best.access); if (!path) return false;
    p.targetItem = best; p.state = 'to_service'; this.setPath(p, path); return true;
  }
  walkNear(p, cell, r) {
    const opts = [];
    for (let x = cell.x - r; x <= cell.x + r; x++) for (let z = cell.z - r; z <= cell.z + r; z++) if (Grid.walkable(x, z) && Grid.reserved[x][z] !== 'entrance') opts.push({ x, z });
    const target = opts.length ? pick(opts) : cell, path = Grid.findPath(this.cellOf(p), target);
    if (path) this.setPath(p, path); else p.path = [];
  }
  goGate(p) {
    const g = p.flight.gate; p.state = 'to_gate';
    const opts = []; for (let x = g.cell.x - 1; x <= g.cell.x + 1; x++) for (let z = 0; z <= 1; z++) if (Grid.walkable(x, z)) opts.push({ x, z });
    const path = Grid.findPath(this.cellOf(p), opts.length ? pick(opts) : g.cell);
    if (path) this.setPath(p, path); else p.path = [Grid.cellCenter(g.cell.x, 0)];
    p.pathIdx = 0;
  }
  arriveAtService(p) {
    const it = p.targetItem;
    if (!it || !it.alive) { p.targetItem = null; this.decide(p); return; }
    const slot = it.slots.indexOf(null);
    if (slot >= 0) this.startService(it, p, slot);
    else { it.queue.push(p); p.state = 'queued'; p.waitT = 0; this.layoutQueue(it); }
  }
  layoutQueue(it) { it.queue.forEach((q, k) => { q.path = [queueSpot(it, k)]; q.pathIdx = 0; }); }
  startService(it, p, slot) {
    it.slots[slot] = p; p.slot = slot; p.state = 'service'; p.timer = it.def.ServiceTimeSec * (p.vip ? 0.75 : 1) * rand(0.85, 1.2);
    if (it.def.NoStaffMode === 'slow' && !Staff.isStaffed(it)) p.timer *= CONFIG.staff.slowMult;   // poste sans agent : 2× plus lent
    else if (it.def.StaffType) { const ag = Staff.assignedTo(it); if (ag) { p.timer *= Staff.speed(ag); ag.tasks++; ag.skill = Math.min(1, ag.skill + CONFIG.hr.xpPerTask); } }   // efficacité de l'agent
    const sp = serviceSpot(it, slot); p.path = Array.isArray(sp) ? sp : [sp]; p.pathIdx = 0;
  }
  endService(p) {
    const it = p.targetItem, def = it.def;
    it.slots[p.slot] = null; p.slot = -1; p.targetItem = null; p.mesh.position.y = CONFIG.floorY;
    if (CONFIG.pax.flow[p.flowStep] === def.NeedType) p.flowStep++; else if (p.needs[def.NeedType] !== undefined) p.needs[def.NeedType] = 0;
    it.served = (it.served || 0) + 1;
    if (def.Revenue > 0) it.revenue = (it.revenue || 0) + Eco.earn('shops', def.Revenue * (p.vip ? CONFIG.economy.vipSpendMult : 1) * Combo.mult, p.mesh.position, p.vip ? 'gold' : 'gain');
    let gain = def.SatisfactionGain;
    if (it.type === 'toilets') { if (it.clean < CONFIG.hygiene.dirtyAt) { gain = -8; UI.float(p.mesh.position, '🤢', 'loss'); } it.clean = Math.max(0, it.clean - CONFIG.hygiene.toiletWear); }
    p.sat = clamp(p.sat + gain * (p.stressed && gain > 0 ? 1.6 : 1), 0, 100);
    if ((def.NeedType === 'hunger' || def.NeedType === 'rest') && !p.comforted) { p.comforted = true; this.stats.comforted++; }
    if (def.NeedType === 'hunger') this.spawnLitter(p.mesh.position);
    if (def.NeedType === 'checkin' && p.flight && !p.bagged && Math.random() < 0.8) { p.bagged = true; p.flight.bags++; }   // bagage déposé au comptoir
    this.pullQueue(it);
    if (it.fixed) { p.state = 'exit_room'; p.path = [roomDoor(it), accessPos(it)]; p.pathIdx = 0; }
    else this.decide(p);
  }
  pullQueue(it) {
    let s; while (it.queue.length && (s = it.slots.indexOf(null)) >= 0) this.startService(it, it.queue.shift(), s);
    this.layoutQueue(it);
  }
  detach(p) {
    const it = p.targetItem; if (!it) return;
    const qi = it.queue.indexOf(p); if (qi >= 0) it.queue.splice(qi, 1);
    if (p.slot >= 0 && it.slots[p.slot] === p) it.slots[p.slot] = null;
    p.slot = -1; p.targetItem = null; if (it.alive) this.pullQueue(it);
  }
  sendLeaving(p, emoji = '😡') {
    this.detach(p); if (p.flight) p.flight.pax.delete(p);
    p.state = 'leaving'; p.leaveEmoji = emoji; p.panic = false;
    if (p.inside) {
      const ex = pick(Grid.entrance.filter(c => c.z === 8)), path = Grid.findPath(this.cellOf(p), ex);
      this.setPath(p, path || []); const e = Grid.cellCenter(ex.x, 8);
      p.path.push(V3(e.x, 0, 10.4), V3(e.x + rand(-3, 3), 0, 13.5));
    } else p.path = [V3(p.mesh.position.x + rand(-2, 2), 0, 13.5)];
    p.pathIdx = 0;
  }
  panic(p) {
    if (['boarding', 'leaving', 'abducted'].includes(p.state)) return;
    if (!p.panic) {
      p.panic = true; p.sat -= 6;
      const notCheckin = p.targetItem && !CONFIG.pax.flow.includes(p.targetItem.def.NeedType);
      if ((p.state === 'queued' || p.state === 'service' || p.state === 'to_service') && notCheckin) { this.detach(p); this.decide(p); }
    }
    p.panicT = 6;
  }
  scare(p) {
    if (['boarding', 'leaving', 'abducted'].includes(p.state)) return false;
    this.stats.lost++; p.sat = 0; this.recordSat(0); this.sendLeaving(p, '😱'); SoundFX.groan(); return true;
  }
  startBoarding(p) {
    // Porte → (couloir de jetée) → passerelle inclinée → porte avant gauche de l'avion
    const g = p.flight.gate, b = WORLD.bridges[g.idx], door = Grid.cellCenter(g.cell.x, 0), Y = CONFIG.floorY;
    const pts = [door, V3(door.x, Y, -4.35)];
    if (b.z0 < -5) { const side = g.x < 0 ? -1 : 1; pts.push(V3(side * 13, Y, -5.5), V3(b.x, Y, -5.5)); }
    pts.push(V3(b.x, Y, b.z0), V3(b.x, Y, b.doorZ + 0.25), V3(g.x - CONFIG.plane.doorSide + 0.3, Y, b.doorZ));
    p.state = 'boarding'; p.path = pts; p.pathIdx = 0; p.bridge = b;
  }
  board(p) {
    const f = p.flight; f.boarded++; f.pax.delete(p);
    const C = CONFIG.combo;
    if (p.sat >= C.happyAt) Combo.hit(); else if (p.sat < C.breakAt) Combo.break('unhappy passenger');
    Eco.earn('flights', CONFIG.economy.taxPerPax * (p.vip ? CONFIG.economy.vipTaxMult : 1) * Combo.mult, V3(f.gate.x, 3.5, f.gate.standZ + 3), p.vip ? 'gold' : 'gain');
    this.stats.boarded++; this.recordSat(p.sat);
    if (Events.type === 'zombies' && this.sc.EvacBonusPerPax) { this.stats.evacuated++; Eco.earn('bonuses', this.sc.EvacBonusPerPax); }
    p.flight = null; this.removePassenger(p);
  }
  recordSat(s) { this.satEMA = this.satEMA * 0.92 + clamp(s, 0, 100) * 0.08; }
  updatePassenger(p, dt) {
    if (p.dead || p.state === 'abducted') { if (!p.dead) this.drawPassenger(p, dt); return; }
    if (p.panic) { p.panicT -= dt; if (p.panicT <= 0) p.panic = false; }
    const P = CONFIG.pax, drainMult = p.vip ? P.vipDrainMult : 1, f = p.flight;
    const speed = (p.panic || p.state === 'leaving' && p.leaveEmoji === '😱' ? P.panicSpeed : P.walkSpeed) * (p.vip ? 1.05 : 1);
    const remaining = f ? f.deadline - this.time : 0;
    switch (p.state) {
      case 'outside': if (this.followPath(p, speed, dt)) { p.inside = true; this.decide(p); } break;
      case 'idle': this.decide(p); break;
      case 'to_service': if (this.followPath(p, speed, dt)) this.arriveAtService(p); break;
      case 'queued':
        this.followPath(p, speed, dt); p.sat -= P.queueDrain * drainMult * dt; p.waitT += dt;
        if (p.targetItem && !CONFIG.pax.flow.includes(p.targetItem.def.NeedType) && (remaining < 7 || p.waitT > 22)) { p.needs[p.targetItem.def.NeedType] = 0.2; p.sat -= 4; this.detach(p); this.goGate(p); }
        break;
      case 'service':
        if (this.followPath(p, speed * 0.8, dt)) {
          const it = p.targetItem; p.yawT = yawChar(-itemFront(it).x, -itemFront(it).z);
          if (it.type === 'bench') { p.yawT = yawChar(itemFront(it).x, itemFront(it).z); p.mesh.position.y = CONFIG.floorY + 0.14; }
          p.timer -= dt; if (p.timer <= 0) this.endService(p);
        }
        break;
      case 'wait_service':
        this.followPath(p, speed, dt); p.sat -= P.queueDrain * (this.sc.StartEmpty ? 0.4 : 1.3) * drainMult * dt; p.retryT -= dt;
        if (p.retryT <= 0) { p.retryT = 1.5; if (Grid.byNeed(p.waitNeed).length) this.decide(p); }
        break;
      case 'exit_room': if (this.followPath(p, speed, dt)) this.decide(p); break;
      case 'to_gate': if (this.followPath(p, speed, dt)) { p.state = 'at_gate'; p.retryT = 2; } break;
      case 'at_gate':
        this.followPath(p, speed, dt);
        if (f.state === 'boarding' && !f.blocked && f.plane.phase === 'parked' && WORLD.bridges[f.gate.idx].ext > 0.98 && this.time >= f.gate.nextBoardT) {
          // Agent d'embarquement présent : flux rapide ; sinon un passager toutes les 1,5 s
          const ag = Staff.list.find(s => s.post?.key === 'gate' + f.gate.idx && s.state === 'at_post'); if (ag) { ag.tasks++; ag.skill = Math.min(1, ag.skill + CONFIG.hr.xpPerTask * 0.3); }
          f.gate.nextBoardT = this.time + (ag ? CONFIG.staff.boardGapStaffed * Staff.speed(ag) : CONFIG.staff.boardGapUnstaffed);
          this.startBoarding(p); break;
        }
        p.sat -= P.idleDrain * drainMult * dt; p.needs.rest = Math.min(1, p.needs.rest + 0.012 * dt);
        p.retryT -= dt; if (p.retryT <= 0) { p.retryT = 2.5; if (remaining > P.minTimeForNeeds + 3 && !p.panic) this.decide(p); }
        break;
      case 'boarding': if (this.followPath(p, speed, dt)) this.board(p); break;
      case 'leaving': if (this.followPath(p, speed, dt)) this.removePassenger(p); break;
    }
    p.sat = clamp(p.sat, 0, 100);
    if (!p.dead) this.drawPassenger(p, dt);
  }
  drawPassenger(p, dt) {
    const m = p.mesh, model = m.children[0];
    if (p.state !== 'abducted') {
      m.rotation.y = lerpAngle(m.rotation.y, p.yawT, Math.min(1, dt * 10));
      let base = p.state === 'service' && p.targetItem?.type === 'bench' && p.pathIdx >= p.path.length ? CONFIG.floorY + 0.14 : p.inside ? CONFIG.floorY : CONFIG.groundY;
      if (p.state === 'boarding' && p.bridge) { const b = p.bridge; base = lerp(CONFIG.floorY, CONFIG.plane.doorY, clamp((b.z0 - m.position.z) / (b.z0 - b.doorZ), 0, 1)); }
      if (p.moving && p.pathIdx < (p.path?.length ?? 0)) {
        p.walkPhase += dt * (p.panic ? 20 : 13);
        m.position.y = base + Math.abs(Math.sin(p.walkPhase)) * 0.12;
        model.getObjectByName('legL').rotation.x = Math.sin(p.walkPhase) * 0.6; model.getObjectByName('legR').rotation.x = -Math.sin(p.walkPhase) * 0.6; model.getObjectByName('armL').rotation.x = -Math.sin(p.walkPhase) * 0.5;
      } else { m.position.y = base; model.getObjectByName('legL').rotation.x = 0; model.getObjectByName('legR').rotation.x = 0; }
    }
    const gem = model.getObjectByName('gem'); gem.rotation.y += dt * 2.5;
    const tier = p.sat >= 70 ? 2 : p.sat >= 40 ? 1 : 0;
    if (tier !== p.gemTier) { p.gemTier = tier; const c = [0xef4444, 0xfacc15, 0x22c55e][tier]; gem.material.color.setHex(c); gem.material.emissive.setHex(c); }
    // Bulles façon Sims
    let html = '', show = State.cutaway;
    const ico = p.targetItem?.def.Icon ?? '';
    switch (p.state) {
      case 'to_service': html = ico; break;
      case 'queued': html = `⏳${ico}`; show = true; break;
      case 'service': html = p.targetItem?.type === 'bench' ? '💤' : `${ico}✨`; break;
      case 'wait_service': html = `😤 ${CATALOG_ROWS.find(r => r.NeedType === p.waitNeed)?.Icon ?? ''}?`; show = true; break;
      case 'to_gate': case 'at_gate': html = p.sat < 40 ? '😠' : `✈️G${(p.flight?.gate.idx ?? 0) + 1}`; break;
      case 'boarding': html = '🎫'; break;
      case 'leaving': html = p.leaveEmoji; show = true; break;
      case 'abducted': html = '😵'; show = true; break;
    }
    if (p.panic) { html = '😱'; show = true; }
    if (p.vip && html) html = '👑' + html;
    UI.bubbles.place(p.bubble, m.position, 1.95, html, show && !!html, p.vip ? 'vip' : p.panic ? 'warn' : '');
  }
  applyAuras(dt) {
    const plants = []; for (const it of Grid.items.values()) if (it.def.ComfortRadius > 0 && Staff.canServe(it)) plants.push({ c: itemCenter(it), r: it.def.ComfortRadius, g: it.def.ComfortPerSec });
    const H = CONFIG.hygiene;
    for (const p of this.passengers) {
      if (!p.inside || p.dead) continue;
      for (const pl of plants) if (p.mesh.position.distanceTo(pl.c) < pl.r) p.sat = Math.min(100, p.sat + pl.g * dt);
      let n = 0; for (const l of this.litter) if (p.mesh.position.distanceTo(l.pos) < H.litterRadius && ++n >= 2) break;
      if (n) p.sat = Math.max(0, p.sat - H.litterDrain * n * dt);
    }
  }
  // ---------------------------------------------------------------- déchets (ramassés par les agents d'entretien)
  spawnLitter(pos) {
    const H = CONFIG.hygiene;
    for (const it of Grid.items.values()) if (it.def.LitterRadius > 0 && itemCenter(it).distanceTo(pos) < it.def.LitterRadius) return;   // une poubelle proche absorbe
    if (Math.random() > H.litterChance || this.litter.length >= H.litterMax) return;
    const c0 = Grid.clampCell(Grid.worldToCell(pos)); let cell = null;
    for (let r = 0; r <= 2 && !cell; r++) { const opts = []; for (let x = c0.x - r; x <= c0.x + r; x++) for (let z = c0.z - r; z <= c0.z + r; z++) if (Grid.walkable(x, z) && !Grid.reserved[x][z] && !this.roomAt(Grid.cellCenter(x, z))) opts.push({ x, z }); if (opts.length) cell = pick(opts); }
    if (!cell) return;
    const v = Grid.cellCenter(cell.x, cell.z, CONFIG.floorY + 0.01); v.x += rand(-0.45, 0.45); v.z += rand(-0.45, 0.45);
    const mesh = makeLitter(); mesh.position.copy(v); mesh.rotation.y = rand(0, 6); scene.add(mesh);
    this.litter.push({ mesh, pos: v, cell, claimed: null, dead: false });
  }
  removeLitter(l) { if (l.dead) return; l.dead = true; scene.remove(l.mesh); this.litter = this.litter.filter(x => x !== l); }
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
    UI.bubbles.release(it.sbubble); it.sbubble = null;
    for (const p of this.passengers) if (p.targetItem === it) { p.targetItem = null; p.slot = -1; p.mesh.position.y = CONFIG.floorY; this.decide(p); }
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
    if (Events.zombies.length) A('zombies', '🧟', '', `${Events.zombies.length} zombie(s) wandering about. None of them have a ticket.`, 'Click zombies to bonk them (+$40 each).', 'cam:interior');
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
      if ((this.alertCooldown[i.key] ?? -99) < this.time - 20) { this.alertCooldown[i.key] = this.time; UI.feed(i.icon, i.text, 'bad'); }
    }
  }
}
const Sim = new SimulationEngine();

{ // responsable bagages dans l'entrepôt (animation)
  const w = makeStaff('wh_worker'); scene.add(w); WORLD.whWorker.mesh = w;
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.26), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 })); bag.position.set(0.32, 0.5, 0.12); w.children[0].add(bag); WORLD.whWorker.carry = bag;
}


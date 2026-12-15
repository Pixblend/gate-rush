// =============================================================================
// 9a. VOLS ET AVIONS — création des vols, escale (sol), départs, cinématique des avions
//     Méthodes de SimulationEngine (voir mixin dans sim.js). État avion : pl.s = {x,y,z,yaw,rz,rx}.
// =============================================================================
class SimFlights {
  createFlight(gate, type, opts = {}) {
    const c = opts.airline ?? (type !== 'diverted' && !this.sc.StartEmpty ? Contracts.randomContract() : null), A = c?.a;
    const prefix = A ? A.Code : { express: 'EX', diverted: 'DV', normal: 'GR' }[type];
    const win = (type === 'express' ? CONFIG.flights.expressWindowSec : CONFIG.flights.normalWindowSec) * this.sc.WindowScale;
    const paxTarget = opts.pax ?? Math.max(2, Math.round((A ? srandi(A.PaxMin, A.PaxMax) : srandi(this.sc.PaxMin, this.sc.PaxMax)) * (this.sc.PaxScale ?? 1)));
    const f = { code: `${prefix}-${this.flightCounter++}`, type, gate, paxTarget, toSpawn: type === 'diverted' ? 0 : paxTarget, reserved: 0, boarded: 0, airline: c,
      vipChance: A?.VipChance, playChance: A?.PlayChance, bags: 0, bagsLoaded: 0, bagsTransit: 0, fueled: !!opts.atGate, fuelClaimed: null, inspected: !!opts.atGate, mechClaimed: null, techHold: 0, techRolled: false, parkedT: 0, marshal: null, dest: type === 'diverted' ? 'Diverted (storm)' : A ? spick(A.Dests) : spick(['Barcelona', 'Rome', 'Vienna', 'Oslo', 'Prague', 'Athens']),
      pax: new Set(), createdAt: this.time, deadline: type === 'diverted' ? Infinity : this.time + win, state: 'inbound', blocked: false, delay: 0, penaltyAcc: 0 };
    gate.flight = f; this.flights.push(f);
    f.plane = this.spawnPlane(f, !!opts.atGate);
    if (opts.atGate) f.state = 'boarding';
    // Journal de la tour de contrôle (vols du jour)
    f.log = { day: this.day, code: f.code, icon: A ? A.Icon : type === 'diverted' ? '⛈️' : '✈️', airline: A ? A.Label : type === 'diverted' ? 'Diverted' : type === 'express' ? 'Express charter' : 'Charter',
      dest: f.dest, gate: gate.idx + 1, arr: this.clockMin, sched: isFinite(f.deadline) ? this.clockMin + (f.deadline - this.time) * CONFIG.time.gameMinPerSimSec : null, f };
    this.flightLog.push(f.log); if (this.flightLog.length > 300) this.flightLog.shift();
    if (!opts.atGate && type !== 'diverted') Bus.emit('feed', A ? A.Icon : type === 'express' ? '⚡' : '🛬', `${A ? A.Label + ' ' : 'Flight '}${f.code} inbound → gate G${gate.idx + 1}`, 'info');
    return f;
  }
  updateFlights(dt) {
    const F = CONFIG.flights;
    for (const f of this.flights) {
      if (f.toSpawn > 0 && f.deadline - this.time < this.cutoff(f)) { f.paxTarget -= f.toSpawn; f.toSpawn = 0; }
      if (f.state !== 'boarding') continue;
      const allIn = f.toSpawn === 0 && f.reserved === 0 && f.pax.size === 0;
      if (this.time > f.deadline) {
        if (!f.delay && this.sc.DelayPenaltyScale > 0) Bus.emit('feed', '⚠️', `Flight ${f.code} is delayed!`, 'bad');
        f.delay += dt;
        f.penaltyAcc += CONFIG.economy.delayPenaltyPerGameMin * CONFIG.time.gameMinPerSimSec * dt * this.sc.DelayPenaltyScale;
        if (f.penaltyAcc >= 25) { Eco.spend('penalties', f.penaltyAcc, f.plane.mesh.position, 'delay'); f.penaltyAcc = 0; }
      }
      if (f.blocked) continue;
      if (f.plane.phase === 'parked') this.groundService(f, dt);
      if (allIn && f.plane.phase === 'parked' && !f.techRolled) {   // sans inspection mécanicien : risque de panne technique
        f.techRolled = true;
        if (!f.inspected && SimRNG.next() < 0.15) { f.techHold = this.time + 10; Bus.emit('feed', '🔧', `${f.code}: technical issue! Waiting for a mechanic`, 'bad'); }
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
        if (st) { Ground.yieldTo(st); Bus.emit('feed', '🚦', `Ground control: ${st.def.Label} ${st.name} gives way (${why})`, 'info'); }
        else if (pl && (pl.phase === 'approach' || pl.phase === 'holding')) { Traffic.releaseAll(id); pl.phase = 'go_around'; Bus.emit('feed', '🛫', `${pl.flight.code}: go-around ordered by the tower`, 'info'); }
        else if (pl) { const keep = pl.phase === 'parked' || pl.phase === 'pushback_wait' ? [`STAND${pl.flight.gate.idx}`] : []; for (const r of [...(Traffic.agents.get(id)?.held || [])]) if (!keep.includes(r)) Traffic.release(id, r); }
      },
      recover: (id, why) => {
        const { pl, st } = find(id);
        if (st) { Ground.recover(st); Bus.emit('feed', '🛠️', `Ground control cleared a stuck ${st.def.Label.toLowerCase()} (${why})`, 'info'); }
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
    if (lostBags > 0) { this.stats.bagsLost = (this.stats.bagsLost || 0) + lostBags; Eco.spend('penalties', lostBags * 30); Bus.emit('feed', '🧳', `${f.code} left ${lostBags} bag(s) behind (-${fmt$(lostBags * 30)})`, 'bad'); }
    const pos = f.plane.mesh.position;
    const fee = Eco.earn('flights', f.airline ? f.airline.a.Fee * (Staff.hasManager() ? CONFIG.manager.feeMult : 1) : CONFIG.economy.landingFee);
    if (f.airline) f.airline.revenue = (f.airline.revenue || 0) + fee;
    const late = this.time > f.deadline + CONFIG.contracts.lateGraceSec;   // tolérance de quelques secondes
    Contracts.onDepart(f, late);
    if (f.log) Object.assign(f.log, { dep: this.clockMin, late, boarded: f.boarded, target: f.paxTarget, f: null });
    let icon = '🛫', msg = `${f.code} takes off — ${f.boarded}/${f.paxTarget} on board`;
    if (f.boarded >= f.paxTarget && f.paxTarget >= 4) { Eco.earn('bonuses', CONFIG.economy.fullPlaneBonus * Combo.mult, pos, 'gold'); icon = '🎉'; msg = `Full plane! ${f.code} (+${fmt$(CONFIG.economy.fullPlaneBonus * Combo.mult)})`; Bus.emit('sfx', 'chime', 1); }
    if (f.type === 'express' && !late) { this.stats.expressOnTime++; Eco.earn('bonuses', CONFIG.economy.punctualityBonus * Combo.mult, V3(pos.x, pos.y + 1, pos.z), 'gold'); icon = '⚡'; msg = `${f.code} right on time! Punctuality bonus`; Bus.emit('sfx', 'cash'); }
    if (late) { icon = '🐢'; msg = `${f.code} left late (${Math.round(f.delay)}s)`; }
    Bus.emit('feed', icon, msg, late ? 'bad' : 'good');
    this.stats.flights++;
    f.plane.phase = 'pushback_wait';
  }
  // ---------------------------------------------------------------- planes
  spawnPlane(f, atGate) {
    const livery = f.type === 'diverted' ? 0x64748b : f.airline ? f.airline.a.Color : spick([0x38bdf8, 0xf43f5e, 0xfacc15, 0xa855f7, 0x10b981, 0xf97316]);
    const mesh = makeAirplane(livery, f.type === 'express'); scene.add(mesh);
    const i = f.gate.idx, agent = Traffic.register('plane', f.code, f.type === 'diverted' ? 30 : 20);
    // état cinématique pur (x,y,z,yaw…) → le mesh n'est qu'une projection (syncPlane)
    const pl = { mesh, flight: f, phase: atGate ? 'parked' : 'holding', t: 0, speed: 0, agent, s: { x: -78, y: 12, z: WORLD.RW_ARR, yaw: 0, rz: 0, rx: 0 },
      bubble: UI.bubbles.acquire('plane'), dead: false, hold: srand(0, 6) };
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
          else Bus.emit('feed', '🛬', `${f.code} at gate G${i + 1} — now boarding`, 'info');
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
      const p = this.spawnPassenger(f, V3(door.x + srand(-0.5, 0.5), CONFIG.floorY, door.z + srand(0, 0.4)), [], { sat: srand(35, 48), inside: true, vipChance: 0 });
      p.flowStep = CONFIG.pax.flow.length; p.needs.hunger = srand(0.7, 1); p.needs.rest = srand(0.7, 1); p.needs.shopping = srand(0, 0.3); p.stressed = true;
      this.decide(p);
    }
    Bus.emit('feed', '⛈️', `${f.code}: ${f.paxTarget} shaken passengers disembark`, 'info');
  }
  // ---------------------------------------------------------------- cars
}
mixin(SimulationEngine, SimFlights);

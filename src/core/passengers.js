// =============================================================================
// 9a-bis. PASSAGERS — voitures et dépose, parcours (enregistrement, sûreté, besoins, porte),
//         files d'attente, satisfaction, auras et déchets. Méthodes de SimulationEngine.
// =============================================================================
class SimPassengers {
  spawnParkedCar(slot) {
    const mesh = makeCar(); mesh.position.copy(slot.pos); scene.add(mesh);
    const c = { mesh, slot, flight: null, k: 0, path: [], idx: 0, state: 'parked', timer: srand(10, 90), dead: false, abducted: false, dropped: true };
    slot.car = c; this.cars.push(c); return c;
  }
  spawnCar(flight, k) {
    const free = WORLD.parkingSlots.filter(s => !s.car);
    const park = free.length && (!flight || SimRNG.next() < (flight.type === 'express' ? 0.15 : 0.62)); // Express : dépose-minute
    if (!park && !flight) return;
    const mesh = makeCar(); mesh.position.set(-36, 0.22, 15); scene.add(mesh);
    const c = { mesh, flight, k, slot: null, state: 'driving', timer: 0, dead: false, abducted: false, dropped: false, idx: 0, speed: srand(7.5, 9.5) };
    if (park) { c.slot = spick(free); c.slot.car = c; c.mode = 'park'; c.path = [V3(17.5, 0, 15), V3(17.5, 0, c.slot.pos.z), V3(c.slot.pos.x, 0, c.slot.pos.z)]; }
    else { c.mode = 'dropoff'; c.stopX = srand(-5, 5); c.path = [V3(-15.5, 0, 15), V3(-14.2, 0, 11.4), V3(c.stopX, 0, 11.4)]; }
    this.cars.push(c);
  }
  updateSpawner(dt) {
    this.carT -= dt; if (this.carT > 0) return;
    this.carT = this.sc.CarIntervalSec * srand(0.7, 1.3) / (this.rushT > 0 ? 2.6 : 1);
    if (this.cars.filter(c => c.state !== 'parked').length >= CONFIG.limits.maxCars + (this.rushT > 0 ? 6 : 0)) return;
    if (this.passengers.length >= CONFIG.pax.maxInTerminal) return;
    const cands = this.flights.filter(f => f.toSpawn > 0 && f.state !== 'departing' && f.deadline - this.time > this.cutoff(f));
    if (!cands.length) { if (SimRNG.next() < 0.3) this.spawnCar(null, 0); return; }
    const f = cands.reduce((a, b) => a.deadline < b.deadline ? a : b);
    const k = Math.min(f.toSpawn, srandi(1, 3)); f.toSpawn -= k; f.reserved += k; this.spawnCar(f, k);
  }
  dropPassengers(c, from) {
    if (c.dropped) return; c.dropped = true;
    const f = c.flight; if (!f) return;
    f.reserved -= c.k;
    if (f.state !== 'boarding' && f.state !== 'inbound') { f.paxTarget -= c.k; return; }
    for (let i = 0; i < c.k; i++) {
      const start = V3(from.x + srand(-0.4, 0.4), CONFIG.groundY, from.z + srand(-0.3, 0.3));
      const ex = spick([-0.775, 0.775]);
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
          c.state = 'parked'; c.timer = srand(25, 70);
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
    const vip = SimRNG.next() < (opts.vipChance ?? f.vipChance ?? this.sc.VipChance);
    const mesh = makePassenger(vip); mesh.position.copy(start); scene.add(mesh);
    const p = { id: ++this.paxId, mesh, flight: f, vip, sat: opts.sat ?? CONFIG.pax.baseSat + srand(-6, 6),
      needs: { vip: vip ? 1 : 0, play: SimRNG.next() < (f.playChance ?? 0.18) ? srand(0.5, 1) : 0, hunger: srand(0.1, 0.9), shopping: Math.min(1, srand(0, 1) * (vip ? 1.4 : 1)), rest: srand(0, 0.6), toilet: SimRNG.next() < 0.55 ? srand(0.3, 0.95) : 0, info: SimRNG.next() < 0.22 ? srand(0.5, 1) : 0 },
      state: 'outside', path: outdoorPath, pathIdx: 0, inside: !!opts.inside, flowStep: 0, waitNeed: null, bridge: null, targetItem: null, slot: -1, timer: 0, waitT: 0, retryT: 0,
      panic: false, panicT: 0, comforted: false, stressed: false, jitter: { x: srand(-0.28, 0.28), z: srand(-0.28, 0.28) }, walkPhase: srand(0, 6), yawT: 0,
      moving: false, gemTier: -1, bubble: UI.bubbles.acquire(vip ? 'vip' : ''), dead: false };
    if (!outdoorPath) {
      const ex = spick([-0.775, 0.775]); p.path = [V3(ex, 0, 10.35)];
    }
    if (p.path.length === 0 && p.inside) p.state = 'idle';
    else if (p.path) p.path.push(Grid.cellCenter(p.path.length && p.path[p.path.length - 1].x > 0 ? 8 : 7, 8));
    f.pax.add(p); this.passengers.push(p);
    if (vip) { Bus.emit('sfx', 'vip'); if (this.vipFeedT <= 0) { Bus.emit('feed', '👑', `VIP passenger for ${f.code} — spends ×${CONFIG.economy.vipSpendMult}`, 'gold'); this.vipFeedT = 8; } }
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
      if (!this.goService(p, need)) { p.state = 'wait_service'; p.waitNeed = need; p.retryT = 1.5; this.walkNear(p, p.flowStep === 0 ? { x: spick([6, 9]), z: 6 } : { x: spick([5, 10]), z: 3 }, 2); }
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
    const target = opts.length ? spick(opts) : cell, path = Grid.findPath(this.cellOf(p), target);
    if (path) this.setPath(p, path); else p.path = [];
  }
  goGate(p) {
    const g = p.flight.gate; p.state = 'to_gate';
    const opts = []; for (let x = g.cell.x - 1; x <= g.cell.x + 1; x++) for (let z = 0; z <= 1; z++) if (Grid.walkable(x, z)) opts.push({ x, z });
    const path = Grid.findPath(this.cellOf(p), opts.length ? spick(opts) : g.cell);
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
    it.slots[slot] = p; p.slot = slot; p.state = 'service'; p.timer = it.def.ServiceTimeSec * (p.vip ? 0.75 : 1) * srand(0.85, 1.2);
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
    if (it.type === 'toilets') { if (it.clean < CONFIG.hygiene.dirtyAt) { gain = -8; Bus.emit('float', p.mesh.position, '🤢', 'loss'); } it.clean = Math.max(0, it.clean - CONFIG.hygiene.toiletWear); }
    p.sat = clamp(p.sat + gain * (p.stressed && gain > 0 ? 1.6 : 1), 0, 100);
    if ((def.NeedType === 'hunger' || def.NeedType === 'rest') && !p.comforted) { p.comforted = true; this.stats.comforted++; }
    if (def.NeedType === 'hunger') this.spawnLitter(p.mesh.position);
    if (def.NeedType === 'checkin' && p.flight && !p.bagged && SimRNG.next() < 0.8) { p.bagged = true; p.flight.bags++; }   // bagage déposé au comptoir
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
      const ex = spick(Grid.entrance.filter(c => c.z === 8)), path = Grid.findPath(this.cellOf(p), ex);
      this.setPath(p, path || []); const e = Grid.cellCenter(ex.x, 8);
      p.path.push(V3(e.x, 0, 10.4), V3(e.x + srand(-3, 3), 0, 13.5));
    } else p.path = [V3(p.mesh.position.x + srand(-2, 2), 0, 13.5)];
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
    this.stats.lost++; p.sat = 0; this.recordSat(0); this.sendLeaving(p, '😱'); Bus.emit('sfx', 'groan'); return true;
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
    if (SimRNG.next() > H.litterChance || this.litter.length >= H.litterMax) return;
    const c0 = Grid.clampCell(Grid.worldToCell(pos)); let cell = null;
    for (let r = 0; r <= 2 && !cell; r++) { const opts = []; for (let x = c0.x - r; x <= c0.x + r; x++) for (let z = c0.z - r; z <= c0.z + r; z++) if (Grid.walkable(x, z) && !Grid.reserved[x][z] && !this.roomAt(Grid.cellCenter(x, z))) opts.push({ x, z }); if (opts.length) cell = spick(opts); }
    if (!cell) return;
    const v = Grid.cellCenter(cell.x, cell.z, CONFIG.floorY + 0.01); v.x += srand(-0.45, 0.45); v.z += srand(-0.45, 0.45);
    const mesh = makeLitter(); mesh.position.copy(v); mesh.rotation.y = srand(0, 6); scene.add(mesh);
    this.litter.push({ mesh, pos: v, cell, claimed: null, dead: false });
  }
  removeLitter(l) { if (l.dead) return; l.dead = true; scene.remove(l.mesh); this.litter = this.litter.filter(x => x !== l); }
}
mixin(SimulationEngine, SimPassengers);

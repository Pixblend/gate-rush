// =============================================================================
// 9b. STAFF MANAGER — agents d'embarquement, sûreté, info, entretien
//     Données : lignes Category="Staff" de catalog.json (Cost = embauche, UpkeepPerHour = salaire)
// =============================================================================
const STAFF_TYPES = CATALOG_ROWS.filter(r => r.Category === 'Staff').map(r => r.Name);
const Staff = {
  list: [], staffed: new Set(),
  count(t) { return this.list.filter(s => s.type === t).length; },
  wages() { return this.list.reduce((a, s) => a + this.wage(s), 0); },
  wage(s) { return Math.round(s.def.UpkeepPerHour * s.wageMult); },
  /** Efficacité réelle = compétence × moral : 0,3 → 1 */
  eff(s) { return clamp(s.skill * (0.6 + 0.4 * s.morale / 100), 0.3, 1); },
  /** Multiplicateur de durée de travail : agent efficace → plus rapide (1,12 → 0,7) */
  speed(s) { return s ? 1.3 - 0.6 * this.eff(s) : 1; },
  raise(s) { const H = CONFIG.hr; if (s.wageMult >= H.raiseMax) { SoundFX.error(); UI.feed('🚫', `${s.name} is already at the top of the pay scale`, 'bad'); return; }
    s.wageMult = Math.min(H.raiseMax, s.wageMult + H.raiseStep); s.morale = Math.min(100, s.morale + H.raiseMorale); SoundFX.cash(); UI.feed('💶', `${s.name} got a raise: ${fmt$(this.wage(s))}/h`, 'good'); },
  train(s) { const H = CONFIG.hr; if (s.skill >= 1) { SoundFX.error(); UI.feed('🎓', `${s.name} is already fully trained`, 'info'); return; }
    if (!Eco.canAfford(H.trainCost)) { SoundFX.error(); UI.feed('❌', 'Not enough money!', 'bad'); return; }
    Eco.money -= H.trainCost; s.skill = Math.min(1, s.skill + H.trainGain); s.morale = Math.min(100, s.morale + 5); s.trained++; SoundFX.chime(1); UI.feed('🎓', `${s.name} completed a training (-${fmt$(H.trainCost)})`, 'good'); },
  dismiss(s) { this.dispose(s); this.list.splice(this.list.indexOf(s), 1); SoundFX.pop(300); UI.feed('👋', `${s.name} (${s.def.Label}) let go`, 'neutral'); this.reassign(); UI.refreshStaff(); },
  /** Moral : charge de travail, repos, salaire ; démission si trop bas */
  hrTick(s, dt) {
    const H = CONFIG.hr; let d;
    if (s.state === 'at_post') { const it = s.post && Grid.items.get(s.post.key); const busy = it ? it.queue.length >= 2 : s.post?.key.startsWith('gate') && Sim.gates[+s.post.key.slice(4)]?.flight?.state === 'boarding'; d = busy ? H.moraleBusy : H.moraleOnDuty; }
    else if (s.state === 'working' || s.state === 'to_task') d = H.moraleBusy * 0.6;
    else if (s.type === 'staff_manager') d = Contracts.pending.length ? H.moraleBusy * 0.5 : H.moraleOnDuty;
    else d = H.moraleRest;
    d += (s.wageMult - 1) * H.moralePayBonus;
    s.morale = clamp(s.morale + d * dt, 0, 100);
    if (s.morale < H.quitAt && !s.quitWarned) { s.quitWarned = true; UI.feed('😤', `${s.name} (${s.def.Label}) is about to quit — give a raise or some rest!`, 'bad'); }
    if (s.morale >= H.quitAt + 10) s.quitWarned = false;
    if (s.morale <= 2) { UI.banner(`😤 ${s.name} quit!`, `${s.def.Label}: overworked and underpaid`, 2600); this.dispose(s); this.list.splice(this.list.indexOf(s), 1); this.reassign(); UI.refreshStaff(); return false; }
    return true;
  },
  isStaffed(it) { return this.staffed.has(it.id); },
  isGateStaffed(i) { return this.staffed.has('gate' + i); },
  hasAssigned(key) { return this.list.some(s => s.post && s.post.key === key); },
  canServe(it) { return !(it.def.StaffType && it.def.NoStaffMode === 'closed' && !this.isStaffed(it)); },
  reset(sc) {
    this.list.forEach(s => this.dispose(s)); this.list = []; this.staffed.clear();
    const start = { staff_checkin: sc.StaffCheckin | 0, staff_boarding: sc.StaffBoarding | 0, staff_security: sc.StaffSecurity | 0, staff_info: sc.StaffInfo | 0, staff_janitor: sc.StaffJanitor | 0,
      staff_parking: sc.StaffParking | 0, staff_controller: sc.StaffController ?? 1, staff_mechanic: sc.StaffMechanic | 0, staff_marshal: sc.StaffMarshal | 0, staff_baggage: sc.StaffBaggage | 0, staff_fuel: sc.StaffFuel | 0 };
    for (const [t, n] of Object.entries(start)) for (let i = 0; i < n; i++) this.spawn(t);
    this.reassign(true); UI.refreshStaff();
  },
  spawn(type) {
    const ground = Ground.TYPES.has(type);
    const ctrl = type === 'staff_controller';
    const def = CATALOG[type], mesh = ground ? makeGroundUnit(type) : makeStaff(type), sp = type === 'staff_manager' ? WORLD.managerSpot : ctrl ? Tower.spawnPos() : ground ? Ground.base(type, this.count(type)) : pick(this.homeSpots(type));
    if (ctrl) { const hs = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 6, 14, Math.PI), smat(0x111827, 0.4)); hs.position.y = HEAD_Y + 0.02; mesh.children[0].add(hs); }   // casque radio
    if (type === 'staff_manager' || ground || ctrl) mesh.position.copy(sp); else mesh.position.set(sp.x + rand(-0.2, 0.2), CONFIG.floorY, sp.z + rand(-0.2, 0.2)); scene.add(mesh);
    const used = new Set(this.list.map(x => x.name)), free = CONFIG.hr.names.filter(n => !used.has(n));
    const s = { type, def, mesh, post: null, state: 'idle', path: [], pathIdx: 0, moving: false, yawT: rand(0, 6), walkPhase: rand(0, 6), task: null, timer: 0, thinkT: rand(0, 0.6), inside: true, bubble: UI.bubbles.acquire(''),
      name: free.length ? pick(free) : pick(CONFIG.hr.names) + ' ' + (this.list.length + 1), skill: rand(0.55, 0.85), morale: rand(70, 85), wageMult: 1, hiredAt: Sim.time ?? 0, hiredDay: Sim.day ?? 1, tasks: 0, trained: 0, quitWarned: false };
    mesh.traverse(o => o.userData.staff = s);
    if (ctrl) Tower.arrive(s);
    if (Ground.TYPES.has(type) && type !== 'staff_parking') s.agent = Traffic.register(Ground.isVehicle(type) ? 'vehicle' : 'walker', `${def.Label} ${s.name}`, Ground.isVehicle(type) ? 10 : 5);
    this.list.push(s); return s;
  },
  homeType(type) { return type === 'staff_security' ? 'secroom' : 'closet'; },
  homeSpots(type) { return type === 'staff_security' ? WORLD.secSpots : WORLD.closetSpots; },
  assignedTo(it) { return this.list.find(s => s.post && s.post.key === it.id) || null; },
  /** Inspect → « Assign » : prend un agent libre, sinon en embauche un. */
  assignTo(it) {
    const type = it.def.StaffType; if (!type) return; it.noStaff = false;
    if (this.assignedTo(it)) return;
    let s = this.list.find(x => x.type === type && !x.post) || this.hire(type, true); if (!s) return;
    s.post = this.itemPost(it); this.goPost(s, false); SoundFX.pop(700);
    UI.feed(CATALOG[type].Icon, `${CATALOG[type].Label} assigned to ${it.def.FullName}`, 'good'); UI.refreshStaff();
  },
  /** Inspect → « Release » : l'agent retourne en salle de repos, le poste reste fermé jusqu'à réaffectation. */
  release(it) {
    it.noStaff = true; const s = this.assignedTo(it); if (!s) return;
    s.post = null; this.goCloset(s); SoundFX.pop(380);
    UI.feed(s.def.Icon, `${s.def.Label} sent back to the staff room`, 'neutral');
  },
  hasManager() { return this.list.some(s => s.type === 'staff_manager'); },
  dispose(s) { if (s.type === 'staff_controller') Tower.leave(s); scene.remove(s.mesh); UI.bubbles.release(s.bubble); if (s.task) s.task.ref.claimed = null; if (s.job) Ground.release(s); if (s.agent) Traffic.unregister(s.agent); },
  hire(type, noAssign = false) {
    const def = CATALOG[type];
    const max = type === 'staff_manager' ? 1 : type === 'staff_controller' ? WORLD.towerSeats.length : CONFIG.staff.maxPerType;
    if (this.count(type) >= max) { SoundFX.error(); UI.feed('🚫', `Max ${max} × ${def.Label}`, 'bad'); return null; }
    if (!Eco.canAfford(def.Cost)) { SoundFX.error(); UI.feed('❌', 'Not enough money!', 'bad'); return null; }
    Eco.money -= def.Cost; const s = this.spawn(type);
    Undo.push(`${def.FullName} hired`, () => { if (!this.list.includes(s)) return false; this.dispose(s); this.list.splice(this.list.indexOf(s), 1); Eco.money += def.Cost; this.reassign(); UI.refreshStaff(); });
    SoundFX.pop(620); UI.float(s.mesh.position, '-' + fmt$(def.Cost), 'loss');
    UI.feed(def.Icon, `${def.FullName} hired (-${fmt$(def.Cost)} · ${fmt$(def.UpkeepPerHour)}/h)`, 'neutral');
    if (!noAssign) this.reassign(); UI.refreshStaff(); return s;
  },
  fire(type) {
    const mine = this.list.filter(s => s.type === type); if (!mine.length) return;
    const s = mine.find(x => !x.post) || mine[mine.length - 1];
    this.dispose(s); this.list.splice(this.list.indexOf(s), 1);
    SoundFX.pop(300); UI.feed('👋', `${s.def.FullName} let go`, 'neutral');
    Undo.push(`${s.def.FullName} let go`, () => { const n = this.spawn(type); Object.assign(n, { name: s.name, skill: s.skill, morale: s.morale, wageMult: s.wageMult, hiredAt: s.hiredAt, hiredDay: s.hiredDay, tasks: s.tasks, trained: s.trained }); this.reassign(); UI.refreshStaff(); });
    this.reassign(); UI.refreshStaff();
  },
  // ---------- postes
  posts(type) {
    const out = [], Y = CONFIG.floorY;
    if (type === 'staff_boarding') Sim.gates.forEach(g => { const c = Grid.cellCenter(g.cell.x, 0); out.push({ key: 'gate' + g.idx, cell: g.cell, tail: [V3(c.x + 0.55, Y, c.z - 0.4)], face: { x: 0, z: 1 } }); });
    else for (const it of Grid.items.values()) if (it.def.StaffType === type && !it.noStaff) out.push(this.itemPost(it));
    return out;
  },
  itemPost(it) {
    const f = itemFront(it), l = itemLat(it), c = itemCenter(it), a = accessPos(it), Y = CONFIG.floorY;
    if (it.type === 'infodesk' || it.type === 'checkin') { const back = it.type === 'checkin' ? 0.68 : 0.45, side = it.type === 'checkin' ? 0.55 : 0;   // derrière le comptoir, en le contournant
      return { key: it.id, cell: it.access, face: f,
        tail: [V3(c.x + l.x * 1.75 + f.x * 0.6, Y, c.z + l.z * 1.75 + f.z * 0.6), V3(c.x + l.x * 1.75 - f.x * back, Y, c.z + l.z * 1.75 - f.z * back), V3(c.x + l.x * side - f.x * back, Y, c.z + l.z * side - f.z * back)] }; }
    const p = V3(a.x + l.x * 1.3 + f.x * 0.1, Y, a.z + l.z * 1.3 + f.z * 0.1), pc = Grid.clampCell(Grid.worldToCell(p));
    return { key: it.id, cell: Grid.walkable(pc.x, pc.z) ? pc : it.access, tail: [p], face: { x: -l.x, z: -l.z } };
  },
  reassign(instant = false) {
    for (const type of STAFF_TYPES) {
      if (type === 'staff_janitor' || type === 'staff_manager' || type === 'staff_controller' || Ground.TYPES.has(type)) continue;
      const posts = this.posts(type), crew = this.list.filter(s => s.type === type);
      crew.forEach(s => { if (s.post) s.post = posts.find(p => p.key === s.post.key) || null; });
      const taken = new Set(crew.filter(s => s.post).map(s => s.post.key));
      for (const p of posts) {
        if (taken.has(p.key)) continue;
        const s = crew.find(x => !x.post); if (!s) break;
        s.post = p; taken.add(p.key); this.goPost(s, instant);
      }
      crew.filter(s => !s.post && (s.state === 'to_post' || s.state === 'at_post')).forEach(s => this.goCloset(s));
    }
  },
  route(s, cell, tail = []) {
    const pos = s.mesh.position, room = Sim.roomAt(pos), pre = [];
    let from = Grid.clampCell(Grid.worldToCell(pos));
    if (room) { pre.push(roomDoor(room), accessPos(room)); from = room.access; }
    const cells = cell ? (Grid.findPath(from, cell) || []) : [];
    s.path = [...pre, ...cells.map(c => Grid.cellCenter(c.x, c.z)), ...tail]; s.pathIdx = 0;
  },
  goPost(s, instant) {
    const p = s.post;
    if (instant) { s.mesh.position.copy(p.tail[p.tail.length - 1]); s.path = []; s.pathIdx = 0; s.state = 'at_post'; return; }
    this.route(s, p.cell, p.tail); s.state = 'to_post';
  },
  goCloset(s) {
    const home = this.homeType(s.type), cl = [...Grid.items.values()].find(i => i.type === home);
    if (!cl) { s.state = 'idle'; return; }
    this.route(s, cl.access, [roomDoor(cl), pick(this.homeSpots(s.type)).clone()]); s.state = 'to_closet';
  },
  // ---------- entretien
  findTask(s) {
    const wc = [...Grid.items.values()].find(i => i.type === 'toilets'); let task = null;
    if (wc && wc.clean < 60 && !wc.claimed) task = { kind: 'toilets', ref: wc };
    else {
      let best = null, bd = Infinity;
      for (const l of Sim.litter) { if (l.claimed || l.dead) continue; const d = l.pos.distanceTo(s.mesh.position); if (d < bd) { bd = d; best = l; } }
      if (best) task = { kind: 'litter', ref: best };
      else if (wc && wc.clean < 92 && !wc.claimed) task = { kind: 'toilets', ref: wc };
    }
    if (!task) return false;
    task.ref.claimed = s; s.task = task; s.state = 'to_task';
    if (task.kind === 'toilets') this.route(s, wc.access, [roomDoor(wc), V3(roomDoor(wc).x + 0.7, CONFIG.floorY, roomDoor(wc).z - 1.2)]);
    else { const c = task.ref.cell; this.route(s, Grid.walkable(c.x, c.z) ? c : null, [task.ref.pos.clone()]); }
    return true;
  },
  finishTask(s) {
    const t = s.task; s.task = null; s.tasks++; s.skill = Math.min(1, s.skill + CONFIG.hr.xpPerTask);
    if (t.kind === 'toilets') { t.ref.clean = 100; t.ref.claimed = null; UI.float(s.mesh.position, '✨ Clean!', 'info'); }
    else { Sim.removeLitter(t.ref); UI.float(s.mesh.position, '🧹', 'info'); }
    if (!this.findTask(s)) this.goCloset(s);
  },
  // ---------- boucle
  update(dt) {
    this.staffed.clear(); Tower.tick(dt);
    const sp = CONFIG.staff.walkSpeed;
    for (const s of [...this.list]) {
      if (!this.hrTick(s, dt)) continue;
      if (Ground.TYPES.has(s.type)) { Ground.update(s, dt); continue; }
      if (s.type === 'staff_controller') { Tower.update(s, dt); continue; }
      if (s.type === 'staff_manager') {   // reste à son bureau de l'Business Office ; petite animation de travail
        s.walkPhase += dt; s.mesh.position.set(WORLD.managerSpot.x, 0.3, WORLD.managerSpot.z); s.mesh.rotation.y = Math.sin(s.walkPhase * 0.7) * 0.5;
        s.mesh.children[0].position.y = Math.abs(Math.sin(s.walkPhase * 3)) * 0.03;
        const sel = UI.inspItem?.staff === s; UI.bubbles.place(s.bubble, s.mesh.position, 1.9, sel ? `⭐ ${s.name}` : '', sel, 'vip'); continue;
      }
      switch (s.state) {
        case 'to_post': if (Sim.followPath(s, sp, dt)) s.state = 'at_post'; break;
        case 'at_post':
          if (!s.post) { this.goCloset(s); break; }
          s.yawT = yawChar(s.post.face.x, s.post.face.z); this.staffed.add(s.post.key); break;
        case 'to_closet': if (Sim.followPath(s, sp, dt)) s.state = 'idle'; break;
        case 'idle':
          if (s.post) { this.goPost(s, false); break; }
          if (s.type === 'staff_janitor') { s.thinkT -= dt; if (s.thinkT <= 0) { s.thinkT = 0.6; this.findTask(s); } }
          break;
        case 'to_task':
          if (!s.task || (s.task.kind === 'litter' && s.task.ref.dead)) { s.task = null; if (!this.findTask(s)) this.goCloset(s); break; }
          if (Sim.followPath(s, sp * 1.15, dt)) { s.state = 'working'; s.timer = (s.task.kind === 'toilets' ? 3.5 : 1.3) * this.speed(s); }
          break;
        case 'working': s.timer -= dt; if (s.timer <= 0) this.finishTask(s); break;
      }
      this.draw(s, dt);
    }
    // Bulles d'état des postes (visibles en vue intérieure)
    for (const it of Grid.items.values()) {
      if (it.type === 'toilets') {
        if (!it.sbubble) it.sbubble = UI.bubbles.acquire('');
        UI.bubbles.place(it.sbubble, roomDoor(it), 2.7, `🚻 ${Math.round(it.clean)}%${it.clean < CONFIG.hygiene.dirtyAt ? ' 🤢' : ''}`, State.cutaway && it.clean < 75, it.clean < CONFIG.hygiene.dirtyAt ? 'warn' : '');
        continue;
      }
      if (!it.def.StaffType) continue;
      if (!it.sbubble) it.sbubble = UI.bubbles.acquire('warn');
      UI.bubbles.place(it.sbubble, itemCenter(it), 2.6, `${CATALOG[it.def.StaffType].Icon}❓ no staff`, State.cutaway && !this.staffed.has(it.id), 'warn');
    }
  },
  draw(s, dt) {
    const m = s.mesh, model = m.children[0];
    m.rotation.y = lerpAngle(m.rotation.y, s.yawT, Math.min(1, dt * 10));
    const legL = model.getObjectByName('legL'), legR = model.getObjectByName('legR');
    if (s.moving && s.pathIdx < s.path.length) {
      s.walkPhase += dt * 12; m.position.y = CONFIG.floorY + Math.abs(Math.sin(s.walkPhase)) * 0.1;
      legL.rotation.x = Math.sin(s.walkPhase) * 0.55; legR.rotation.x = -Math.sin(s.walkPhase) * 0.55;
    } else { m.position.y = CONFIG.floorY; legL.rotation.x = legR.rotation.x = 0; }
    const tool = model.getObjectByName('tool');
    if (tool) { s.walkPhase += s.state === 'working' ? dt * 10 : 0; tool.rotation.z = s.state === 'working' ? -0.15 + Math.sin(s.walkPhase) * 0.45 : -0.15; }
    const sel = UI.inspItem?.staff === s, txt = sel ? `⭐ ${s.name}` : s.state === 'working' ? '🧽' : s.morale < CONFIG.hr.quitAt + 8 ? '😤' : '';
    UI.bubbles.place(s.bubble, m.position, 1.9, txt, (State.cutaway || sel) && !!txt, sel ? 'vip' : s.morale < CONFIG.hr.quitAt + 8 ? 'warn' : '');
  },
};


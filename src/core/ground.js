// =============================================================================
// 9b-bis. GROUND CREW — placeurs, bagagistes (tracteurs), avitailleurs, mécaniciens, gardien de parking
//         Déplacements en ligne droite sur l'aire de trafic via une voie de service derrière les avions (LANE)
// =============================================================================
// Contrôleurs aériens : entrent par la porte de la tour, prennent l'ascenseur, s'installent à un pupitre.
// Gameplay : délai entre deux clairances (atterrissage / repoussage) selon le nombre de contrôleurs en poste.
const Tower = {
  GAP: [8, 3, 1.2, 0.4],   // secondes entre clairances pour 0/1/2/3 contrôleurs en poste
  door() { return V3(20.6 - 3.5, 0.25, -3.0); },
  liftPos() { return V3(20.6 - 1.38, 0.25, -3.0); },
  spawnPos() { return V3(20.6 - 6, 0.25, -3.0 + srand(-0.6, 0.6)); },
  onDuty() { return Staff.list.filter(s => s.type === 'staff_controller' && s.state === 'at_post').length; },
  ready() { return Sim.time >= (Sim.atcNext || 0); },
  granted() { const n = this.onDuty(); Sim.atcNext = Sim.time + this.GAP[Math.min(3, n)]; const on = Staff.list.filter(s => s.type === 'staff_controller' && s.state === 'at_post'); if (on.length) spick(on).tasks++; },
  arrive(s) { s.seat = WORLD.towerSeats.find(t => !t.who) || null; if (s.seat) s.seat.who = s; s.state = 'walk_in'; s.path = [this.door(), this.liftPos()]; s.pathIdx = 0; },
  leave(s) { if (s.seat) s.seat.who = null; const L = WORLD.lift; if (L.rider === s) { L.rider = null; L.target = L.bottom; } L.queue = L.queue.filter(x => x !== s); },
  tick(dt) { const L = WORLD.lift, dy = L.target - L.y; L.y += Math.sign(dy) * Math.min(Math.abs(dy), dt * 2.6); L.g.position.y = L.y; },   // ascenseur (temps de simulation)
  update(s, dt) {
    const m = s.mesh, L = WORLD.lift, sp = CONFIG.staff.walkSpeed;
    switch (s.state) {
      case 'walk_in': if (Sim.followPath(s, sp, dt)) { s.state = 'wait_lift'; L.queue.includes(s) || L.queue.push(s); } break;
      case 'wait_lift':
        if (!L.rider && L.queue[0] === s) { L.target = L.bottom; if (Math.abs(L.y - L.bottom) < 0.02) { L.rider = s; L.queue.shift(); L.target = L.top; s.state = 'ride_up'; } }
        break;
      case 'ride_up':
        m.position.set(20.6 - 1.38, 0.2 + L.y + 0.06, -3.0);
        if (Math.abs(L.y - L.top) < 0.02) { L.rider = null; L.target = L.bottom; s.state = s.seat ? 'to_seat' : 'at_post'; s.path = s.seat ? [V3(s.seat.x, 0, s.seat.z)] : []; s.pathIdx = 0; }
        break;
      case 'to_seat': if (Sim.followPath(s, sp * 0.7, dt)) s.state = 'at_post'; m.position.y = 0.2 + L.top; break;
      case 'at_post': { s.walkPhase += dt; m.position.y = 0.2 + L.top;
        if (s.seat) m.rotation.y = s.seat.r + Math.sin(s.walkPhase * 0.6) * 0.5; break; }
    }
    if (s.state === 'walk_in' || s.state === 'to_seat') { const t = s.path[s.pathIdx]; if (t) m.rotation.y = lerpAngle(m.rotation.y, yawChar(t.x - m.position.x, t.z - m.position.z), Math.min(1, dt * 10)); }
    const sel = UI.inspItem?.staff === s; UI.bubbles.place(s.bubble, m.position, 1.9, sel ? `⭐ ${s.name}` : '', sel, 'vip');
  },
};

const Ground = {
  TYPES: new Set(['staff_marshal', 'staff_baggage', 'staff_fuel', 'staff_mechanic', 'staff_parking']),
  base(type, i) {
    const G = WORLD.ground;
    if (type === 'staff_baggage') return V3(G.bagDock.x, 0.25, G.bagDock.z - 2.2 + (i % 4) * 1.5);
    if (type === 'staff_fuel') return V3(G.fuelDepot.x + (i % 4) * 1.4, 0.25, G.fuelDepot.z);
    if (type === 'staff_mechanic') return V3(G.hangar.x - (i % 3) * 0.8, 0.25, G.hangar.z);
    if (type === 'staff_marshal') return V3(G.rampHut.x - 1 - (i % 4) * 0.7, 0.25, G.rampHut.z);
    return V3(G.booth.x - 0.1, 0.25, G.booth.z + 0.05);
  },
  isVehicle: t => t === 'staff_baggage' || t === 'staff_fuel',
  speed(s) { return (this.isVehicle(s.type) ? 7.5 : 3.4) * (0.8 + 0.4 * Staff.eff(s)); },
  HOME: { staff_baggage: 'B_bags', staff_fuel: 'B_fuel', staff_mechanic: 'B_mech', staff_marshal: 'B_ramp' },
  /** Itinéraire sur le graphe sol (Dijkstra) : nœud de départ le plus proche → nœud cible, puis position finale exacte */
  routeTo(s, targetNode, finalPos = null) {
    const p = s.mesh.position, N = Traffic.nodes;
    const start = s.atNode && N.has(s.atNode) ? s.atNode : Traffic.nearest(p.x, p.z).id;
    let ids = Traffic.path(start, targetNode);
    if (!ids) { ids = [targetNode]; }   // graphe incomplet : ligne droite (ne devrait pas arriver)
    const walker = !this.isVehicle(s.type), off = walker ? 1.1 : 0.5;
    s.path = []; s.pathNodes = [];
    ids.forEach((id, k) => {
      const n = N.get(id), prev = N.get(ids[k - 1]), nxt = N.get(ids[k + 1]);
      // circulation à droite sur toutes les voies : décalage perpendiculaire au sens de marche (pas de face-à-face)
      const a = prev || n, b = nxt || n; let dx = b.x - a.x, dz = b.z - a.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const end = k === ids.length - 1 && !finalPos;
      s.path.push(V3(n.x + (end ? 0 : dz * off), 0.25, n.z + (end ? 0 : -dx * off))); s.pathNodes.push(id);
    });
    if (finalPos) { s.path.push(V3(finalPos.x, 0.25, finalPos.z)); s.pathNodes.push(null); }
    s.pathIdx = 0; s.atNode = null; s.target = targetNode;
  },
  goHome(s) {
    const b = this.base(s.type, Staff.list.filter(x => x.type === s.type).indexOf(s));
    this.routeTo(s, this.HOME[s.type], b); s.state = 'to_closet'; s.jobText = 'Heading back to base';
  },
  release(s) { const j = s.job; if (!j) return; const f = j.f;
    if (j.kind === 'bags') f.bagsTransit = Math.max(0, f.bagsTransit - j.load); else if (j.kind === 'fuel') f.fuelClaimed = null; else if (j.kind === 'mech') f.mechClaimed = null; else if (j.kind === 'marshal') f.marshal = null;
    s.job = null; },
  /** Suivi du chemin avec réservation des croisements (XING) et des postes de service, + distance de sécurité entre véhicules */
  follow(s, dt) {
    const A = s.agent, ag = Traffic.agents.get(A), m = s.mesh;
    if (ag) { ag.legitWait = false; ag.parked = false; }
    // libère les nœuds dépassés : croisements à 1,8 m ; postes de service une fois revenu sur la voie
    const onLane = Math.abs(m.position.z - WORLD.ground.LANE) < 1.3;
    for (const h of [...(s.heldNodes || [])]) { const n = Traffic.nodes.get(h); if (!n) { s.heldNodes.delete(h); continue; }
      const far = Math.hypot(n.x - m.position.x, n.z - m.position.z) > 1.8;
      if (far && (n.res.startsWith('XING') || (onLane && s.pathNodes[s.pathIdx] !== h && !s.pathNodes.slice(s.pathIdx).includes(h)))) { Traffic.release(A, n.res); s.heldNodes.delete(h); } }
    if (s.pathIdx >= s.path.length) { s.moving = false; return true; }
    const t = s.path[s.pathIdx], nid = s.pathNodes[s.pathIdx], node = nid && Traffic.nodes.get(nid);
    const dx = t.x - m.position.x, dz = t.z - m.position.z, d = Math.hypot(dx, dz);
    // réservation à l'approche (≤ 3 m) : croisement de colonne ; poste de service réservé dès l'entrée de la bretelle
    const svcAhead = s.pathNodes.slice(s.pathIdx, s.pathIdx + 2).map(id => id && Traffic.nodes.get(id)).find(nn => nn?.res?.startsWith('SVC'));
    if (svcAhead && !s.heldNodes?.has(svcAhead.id) && d < 3) {
      if (!Traffic.acquire(A, [svcAhead.res], 'service spot busy')) { s.moving = false; if (ag) ag.legitWait = true; return false; }
      (s.heldNodes ||= new Set()).add(svcAhead.id);
    }
    if (node?.res && d < 3 && !(s.heldNodes?.has(nid))) {
      // « ne pas bloquer le carrefour » : on n'entre que si la sortie est libre
      const nxt = s.path[s.pathIdx + 1], exitBlocked = nxt && this.blockedAhead(s, node.x, node.z, nxt);
      if (exitBlocked || !Traffic.acquire(A, [node.res], node.res.startsWith('XING') ? 'yield to aircraft' : 'service spot busy')) { s.moving = false; if (ag) ag.legitWait = true; return false; }
      (s.heldNodes ||= new Set()).add(nid);
    }
    // distance de sécurité (véhicules uniquement)
    if (s.ghostT > 0) s.ghostT -= dt;   // passe-droit anti-famine : après 3 cessions, il passe en priorité
    const blk = this.isVehicle(s.type) && !(s.ghostT > 0) && this.blockedAhead(s, m.position.x, m.position.z, t);
    if (blk) { s.moving = false; if (ag) { ag.legitWait = true; ag.waitFor = blk.agent ? 'AG:' + blk.agent : null; } return false; }
    if (ag) ag.waitFor = null;
    const step = this.speed(s) * dt; s.moving = true;
    if (d > 0.02) m.rotation.y = lerpAngle(m.rotation.y, this.isVehicle(s.type) ? yawVeh(dx, dz) : yawChar(dx, dz), Math.min(1, dt * 8));
    if (d <= step) { m.position.x = t.x; m.position.z = t.z; if (nid) s.atNode = nid; s.pathIdx++; return s.pathIdx >= s.path.length; }
    m.position.x += dx / d * step; m.position.z += dz / d * step; s.atNode = null; return false;
  },
  /** Un autre véhicule devant, dans le même sens, à moins de 2,6 m ? */
  blockedAhead(s, x, z, t) {
    const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    for (const o of Staff.list) {
      if (o === s || !this.isVehicle(o.type) || !o.mesh || o.state === 'idle' || o.state === 'at_post') continue;   // garés au dépôt : places hors voie
      if (o.moving && Math.sin(o.mesh.rotation.y) * ux + Math.cos(o.mesh.rotation.y) * uz < -0.3) continue;            // sens opposé : voie de droite séparée
      const ox = o.mesh.position.x - x, oz = o.mesh.position.z - z, along = ox * ux + oz * uz, lat = Math.abs(-ox * uz + oz * ux);
      if (along > 0.2 && along < 2.6 && lat < 0.7) return o;
    }
    return null;
  },
  /** Résolutions anti-deadlock */
  yieldTo(s) {   // libère ses réservations, recule d'1 m et recalcule un itinéraire en pénalisant le nœud disputé
    const now = performance.now() / 1000; if (now - (s.yieldAt || 0) > 30) s.yields = 0; s.yieldAt = now;
    if (++s.yields >= 3) { s.yields = 0; s.ghostT = 2.5; const ag = Traffic.agents.get(s.agent); if (ag) { ag.prio = 99; setTimeout(() => { if (Traffic.agents.get(s.agent)) ag.prio = 10; }, 6000); } return; }
    for (const h of [...(s.heldNodes || [])]) Traffic.release(s.agent, Traffic.nodes.get(h)?.res); s.heldNodes?.clear();
    const m = s.mesh; m.position.x -= Math.sin(m.rotation.y) * 1.0; m.position.z -= Math.cos(m.rotation.y) * 1.0;
    if (s.target) { const fp = s.path[s.path.length - 1]; Traffic.penalty = new Map([[s.pathNodes[s.pathIdx], 40]]); this.routeTo(s, s.target, s.pathNodes[s.pathNodes.length - 1] === null ? fp : null); Traffic.penalty = null; }
  },
  recover(s) {   // aucun progrès sans raison : on le « remorque » jusqu'au prochain point libre
    const t = s.path?.[s.pathIdx]; if (t) { s.mesh.position.x = t.x; s.mesh.position.z = t.z; s.pathIdx++; }
    for (const h of [...(s.heldNodes || [])]) Traffic.release(s.agent, Traffic.nodes.get(h)?.res); s.heldNodes?.clear();
  },
  parked: f => f.state === 'boarding' && f.plane.phase === 'parked' && !f.blocked,
  findJob(s) {
    const T = s.type, F = Sim.flights;
    if (T === 'staff_baggage') {
      const cand = F.filter(f => this.parked(f) && f.bags - f.bagsLoaded - f.bagsTransit >= (f.toSpawn === 0 && f.reserved === 0 ? 1 : 3)).sort((a, b) => a.deadline - b.deadline)[0];
      if (!cand) return false;
      const load = Math.min(6, Math.floor(cand.bags - cand.bagsLoaded - cand.bagsTransit)); if (load < 1) return false; cand.bagsTransit += load;
      s.job = { kind: 'bags', f: cand, load }; s.jobText = `Taking ${load} bag(s) to ${cand.code}`;
      for (let k = 0; k < 6; k++) { const b = s.mesh.getObjectByName('bag' + k); if (b) b.visible = k < load; }
      this.routeTo(s, `S_bag${cand.gate.idx}`);
    } else if (T === 'staff_fuel') {
      const cand = F.filter(f => this.parked(f) && !f.fueled && !f.fuelClaimed).sort((a, b) => a.deadline - b.deadline)[0];
      if (!cand) return false;
      cand.fuelClaimed = s; s.job = { kind: 'fuel', f: cand }; s.jobText = `Refuelling ${cand.code}`;
      this.routeTo(s, `S_fuel${cand.gate.idx}`);
    } else if (T === 'staff_mechanic') {
      const cand = F.filter(f => this.parked(f) && !f.inspected && !f.mechClaimed).sort((a, b) => (b.techHold > Sim.time) - (a.techHold > Sim.time) || a.deadline - b.deadline)[0];
      if (!cand) return false;
      cand.mechClaimed = s; s.job = { kind: 'mech', f: cand }; s.jobText = `Inspecting ${cand.code}`;
      this.routeTo(s, `S_mech${cand.gate.idx}`);
    } else if (T === 'staff_marshal') {
      const cand = F.filter(f => f.state === 'inbound' && !f.marshal && f.plane && (f.plane.phase === 'approach' || f.plane.phase === 'rollout' || f.plane.phase === 'taxi_in')).sort((a, b) => a.createdAt - b.createdAt)[0];
      if (!cand) return false;
      cand.marshal = s; s.job = { kind: 'marshal', f: cand }; s.jobText = `Guiding ${cand.code} to gate G${cand.gate.idx + 1}`;
      this.routeTo(s, `S_mar${cand.gate.idx}`);
    } else return false;
    s.state = 'to_task'; return true;
  },
  update(s, dt) {
    const m = s.mesh;
    if (s.type === 'staff_parking') {   // le gardien reste à sa cabine ; la barrière se lève de temps en temps
      s.state = 'at_post'; s.jobText = 'At the car park booth'; s.walkPhase += dt;
      m.position.copy(WORLD.ground.booth); m.rotation.y = Math.sin(s.walkPhase * 0.5) * 0.6 + Math.PI / 2;
      if (WORLD.boothArm) WORLD.boothArm.rotation.z = Math.max(0, Math.sin(s.walkPhase * 0.9)) * 1.2;
    } else switch (s.state) {
      case 'idle': case 'at_post':
        s.state = 'idle'; s.jobText = 'Waiting at base'; s.thinkT = (s.thinkT ?? 0) - dt;
        if (s.thinkT <= 0) { s.thinkT = 0.4; this.findJob(s); }
        break;
      case 'to_task': {
        const f = s.job?.f; if (!f || f.state === 'departing' || f.state === 'gone') { this.release(s); this.goHome(s); break; }
        if (this.follow(s, dt)) { s.state = 'working'; s.timer = { bags: 1.8, fuel: 3.2, mech: 3.5, marshal: 99 }[s.job.kind] * Staff.speed(s); }
        break;
      }
      case 'working': {
        const j = s.job, f = j.f;
        if (j.kind === 'marshal') {   // reste face au nez de l'avion jusqu'à l'arrêt, bâtons qui s'agitent
          m.rotation.y = lerpAngle(m.rotation.y, yawChar(-1, -1), Math.min(1, dt * 6));
          const k = Math.sin(Sim.time * 7) * 0.6; const wl = m.getObjectByName('wandL'), wr = m.getObjectByName('wandR'); if (wl) wl.rotation.z = -0.5 - k; if (wr) wr.rotation.z = 0.5 + k;
          if (f.state !== 'inbound' && f.plane.phase === 'parked') { s.timer = Math.min(s.timer, 1.2); }
          if (f.state === 'gone' || f.state === 'departing') s.timer = 0;
          s.timer -= dt; if (s.timer <= 0) { f.marshal = null; s.job = null; s.tasks++; if (!this.findJob(s)) this.goHome(s); }
          break;
        }
        if (f.state === 'departing' || f.state === 'gone') { this.release(s); this.goHome(s); break; }
        s.timer -= dt;
        if (j.kind === 'mech') m.rotation.y += dt * 2;
        if (s.timer <= 0) {
          if (j.kind === 'bags') { Sim.stats.bagsLoaded = (Sim.stats.bagsLoaded || 0) + j.load; f.bagsLoaded += j.load; f.bagsTransit -= j.load; for (let k = 0; k < 6; k++) { const b = m.getObjectByName('bag' + k); if (b) b.visible = false; } Bus.emit('float', m.position, `🧳 +${j.load}`, 'info'); }
          else if (j.kind === 'fuel') { f.fueled = true; f.fuelClaimed = null; Bus.emit('float', m.position, '⛽ Full', 'info'); }
          else if (j.kind === 'mech') { f.inspected = true; f.mechClaimed = null; if (f.techHold > Sim.time) { f.techHold = 0; Bus.emit('feed', '🔧', `${f.code}: fixed by the mechanic`, 'good'); } Bus.emit('float', m.position, '🔧 OK', 'info'); }
          s.job = null; s.tasks++; s.skill = Math.min(1, s.skill + CONFIG.hr.xpPerTask);
          if (!this.findJob(s)) this.goHome(s);
        }
        break;
      }
      case 'to_closet': if (this.follow(s, dt)) { s.state = 'idle'; m.rotation.y = lerpAngle(m.rotation.y, this.isVehicle(s.type) ? Math.PI : 0, 1); } else if (s.thinkT !== undefined) { s.thinkT -= dt; if (s.thinkT <= 0) { s.thinkT = 0.6; if (this.findJob(s)) break; } } break;
      default: s.state = 'idle';
    }
    // marche des personnages
    if (!this.isVehicle(s.type)) {
      const g = m.children[0], legL = g.getObjectByName('legL'), legR = g.getObjectByName('legR');
      if (s.moving && (s.state === 'to_task' || s.state === 'to_closet')) { s.walkPhase += dt * 12; legL.rotation.x = Math.sin(s.walkPhase) * 0.55; legR.rotation.x = -Math.sin(s.walkPhase) * 0.55; m.position.y = 0.25 + Math.abs(Math.sin(s.walkPhase)) * 0.08; }
      else { legL.rotation.x = legR.rotation.x = 0; m.position.y = 0.25; }
    }
    if (s.state !== 'to_task' && s.state !== 'to_closet') s.moving = false;
    if (s.agent) { Traffic.report(s.agent, m.position.x, m.position.z, s.moving); const ag = Traffic.agents.get(s.agent); if (ag && (s.state === 'idle' || s.state === 'working' || s.state === 'at_post')) { ag.parked = true; } }
    const sel = UI.inspItem?.staff === s;
    UI.bubbles.place(s.bubble, m.position, this.isVehicle(s.type) ? 1.8 : 1.9, sel ? `⭐ ${s.name}` : s.morale < CONFIG.hr.quitAt + 8 ? '😤' : '', sel || s.morale < CONFIG.hr.quitAt + 8, sel ? 'vip' : 'warn');
  },
};


// =============================================================================
// VUES DES AGENTS — passagers, voitures, déchets, personnel
//     Le gameplay crée des agents avec un corps (agent.body = position + orientation) et annonce
//     'agent:spawn' / 'agent:despawn' sur le bus. Ce module crée le mesh et la bulle, recopie le
//     corps vers le mesh à chaque image, puis lance l'animation. Sans ce module (serveur, tests
//     Node), la simulation tourne sans aucun mesh. UE5 : un Actor par agent, ou Mass + ISM.
// =============================================================================
const Views = {
  kinds: {
    passenger: {
      make: p => { p.bubble = UI.bubbles.acquire(p.vip ? 'vip' : ''); return makePassenger(p.vip); },
      drop: p => { p.mesh.getObjectByName('gem')?.material.dispose(); UI.bubbles.release(p.bubble); },
      list: () => Sim.passengers, rot: false,                       // l'orientation est lissée par l'animation
      draw: (p, dt) => Sim.drawPassenger(p, dt),
    },
    car: { make: () => makeCar(), list: () => Sim.cars, rot: true },
    litter: { make: () => makeLitter(), rot: true },                // immobile : placé une fois
    plane: {   // avions : état cinématique pl.s = {x,y,z,yaw,rz,rx} → mesh ; bulle de phase
      make: pl => { pl.bubble = UI.bubbles.acquire('plane'); return makeAirplane(pl.livery, pl.flight.type === 'express'); },
      drop: pl => UI.bubbles.release(pl.bubble),
      list: () => Sim.planes,
      sync: (pl, k = 1) => { const m = pl.mesh, s = pl.s, p = pl.prev && k < 1 ? pl.prev : s;
        m.position.set(lerp(p.x, s.x, k), lerp(p.y, s.y, k), lerp(p.z, s.z, k)); m.rotation.set(lerp(p.rx, s.rx, k), lerpAngle(p.yaw, s.yaw, k), lerp(p.rz, s.rz, k)); },
      draw: pl => {
        const f = pl.flight, g = f.gate, m = pl.mesh;
        let html = '', cls = 'plane';
        const icon = f.type === 'express' ? '⚡' : f.type === 'diverted' ? '⛈️' : '✈️';
        if (pl.phase === 'holding') html = `🔄 ${f.code} holding — runway busy`;
        else if (pl.phase === 'rollout' && pl.s.x >= g.x) { html = `✋ ${f.code} waiting to cross`; cls += ' warn'; }
        else if (pl.phase === 'approach' || pl.phase === 'rollout' || pl.phase === 'taxi_in') html = `🛬 ${f.code} → G${g.idx + 1}`;
        else if (pl.phase === 'pushback_wait') html = `⏸ ${f.code} awaiting pushback clearance`;
        else if (pl.phase === 'parked') {
          if (f.blocked) { html = `🛸 Gate blocked!`; cls += ' warn'; }
          else if (f.state === 'boarding' && Sim.time > f.deadline) { html = `⚠️ Delayed +${Math.ceil(Sim.time - f.deadline)}s · ${f.boarded}/${f.paxTarget}`; cls += ' warn'; }
          else if (f.state === 'boarding') { const w = Sim.groundWaiting(f); html = `${icon} ${f.code} · 🧑 ${f.boarded}/${f.paxTarget} · ⏱ ${Math.max(0, Math.ceil(f.deadline - Sim.time))}s${w ? ` · ⏳ ${w}` : ''}`; if (f.type === 'express') cls += ' express'; }
        } else if (pl.phase === 'pushback' || pl.phase === 'taxi_out') html = `🛫 ${f.code}`;
        UI.bubbles.place(pl.bubble, m.position, 6.6, html, !!html && (cls.includes('warn') || pl.phase !== 'parked' || camera.position.distanceTo(m.position) < 19), cls);
      },
    },
    staff: {
      make: s => {
        const m = Ground.TYPES.has(s.type) ? makeGroundUnit(s.type) : makeStaff(s.type);
        if (s.type === 'staff_controller') { const hs = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 6, 14, Math.PI), smat(0x111827, 0.4)); hs.position.y = HEAD_Y + 0.02; m.children[0].add(hs); }   // casque radio
        m.traverse(o => o.userData.staff = s); s.bubble = UI.bubbles.acquire(''); return m;
      },
      drop: s => UI.bubbles.release(s.bubble),
      list: () => Staff.list,
      rot: s => Ground.TYPES.has(s.type) || s.type === 'staff_controller' || s.type === 'staff_manager',   // sinon lissée par l'animation
      draw: (s, dt) => Staff.draw(s, dt),
    },
  },
  spawn(kind, a) {
    const K = this.kinds[kind], m = K.make(a); a.mesh = m;
    if (K.sync) K.sync(a); else { m.position.copy(a.body.position); m.rotation.y = a.body.rotation.y; } scene.add(m);
  },
  despawn(kind, a) { if (!a.mesh || !a.mesh.parent) return; scene.remove(a.mesh); this.kinds[kind].drop?.(a); },
  /** Avant chaque pas de simulation : mémorise la pose courante, pour interpoler l'affichage. */
  snapshot() {
    for (const K of Object.values(this.kinds)) {
      if (!K.list) continue;
      for (const a of K.list()) {
        const p = a.prev || (a.prev = {}), s = a.s;
        if (s) { p.x = s.x; p.y = s.y; p.z = s.z; p.yaw = s.yaw; p.rx = s.rx; p.rz = s.rz; }
        else if (a.body) { const b = a.body.position; p.x = b.x; p.y = b.y; p.z = b.z; p.yaw = a.body.rotation.y; }
      }
    }
  },
  /** Corps → mesh (interpolé entre le pas précédent et le pas courant, k = alpha), puis animation. dt = temps de simulation de l'image (0 en pause). */
  update(dt, k = 1) {
    WORLD.lift.g.position.y = Tower.lift.y;   // cabine de l'ascenseur de la tour
    WORLD.drawBridges(Sim.bridges);            // passerelles télescopiques
    // Bulles d'état des postes (visibles en vue intérieure)
    for (const it of Grid.items.values()) {
      if (it.type === 'toilets') {
        if (!it.sbubble) it.sbubble = UI.bubbles.acquire('');
        UI.bubbles.place(it.sbubble, roomDoor(it), 2.7, `🚻 ${Math.round(it.clean)}%${it.clean < CONFIG.hygiene.dirtyAt ? ' 🤢' : ''}`, State.cutaway && it.clean < 75, it.clean < CONFIG.hygiene.dirtyAt ? 'warn' : '');
        continue;
      }
      if (!it.def.StaffType) continue;
      if (!it.sbubble) it.sbubble = UI.bubbles.acquire('warn');
      UI.bubbles.place(it.sbubble, itemCenter(it), 2.6, `${CATALOG[it.def.StaffType].Icon}❓ no staff`, State.cutaway && !Staff.staffed.has(it.id), 'warn');
    }
    if (WORLD.boothArm) { const g = Staff.list.find(s => s.type === 'staff_parking'); if (g) WORLD.boothArm.rotation.z = Math.max(0, Math.sin(g.walkPhase * 0.9)) * 1.2; }   // barrière du parking
    for (const K of Object.values(this.kinds)) {
      if (!K.list) continue;
      for (const a of K.list()) {
        if (a.dead || !a.mesh) continue;
        if (K.sync) { K.sync(a, k); K.draw?.(a, dt); continue; }
        const b = a.body.position, p = a.prev;
        if (p && k < 1) a.mesh.position.set(lerp(p.x, b.x, k), lerp(p.y, b.y, k), lerp(p.z, b.z, k)); else a.mesh.position.copy(b);
        if (a.beamK != null) { a.mesh.rotation.y += dt * 4; a.mesh.scale.setScalar(1 - a.beamK * 0.6); }   // aspiré par une soucoupe
        else { if (a.mesh.scale.x !== 1) a.mesh.scale.setScalar(1); if (typeof K.rot === 'function' ? K.rot(a) : K.rot) a.mesh.rotation.y = p && k < 1 ? lerpAngle(p.yaw, a.body.rotation.y, k) : a.body.rotation.y; }
        K.draw?.(a, dt);
      }
    }
  },
};
Bus.on('agent:spawn', (kind, a) => Views.spawn(kind, a));
Bus.on('agent:despawn', (kind, a) => Views.despawn(kind, a));
// Décor lié aux règles : tuiles des portes et de l'entrée (cases réservées par la grille).
CONFIG.gates.doorCells.forEach(x => WORLD.tiles[x][0].material = WORLD.tileMats.gate);
ENTRANCE_CELLS.forEach(([x, z]) => WORLD.tiles[x][z].material = WORLD.tileMats.entrance);
{ // responsable bagages dans l'entrepôt (animation)
  const w = makeStaff('wh_worker'); scene.add(w); WORLD.whWorker.mesh = w;
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.26), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 })); bag.position.set(0.32, 0.5, 0.12); w.children[0].add(bag); WORLD.whWorker.carry = bag;
}
Bus.on('item:removed', it => { UI.bubbles.release(it.sbubble); it.sbubble = null; });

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
    const m = this.kinds[kind].make(a);
    m.position.copy(a.body.position); m.rotation.y = a.body.rotation.y; scene.add(m); a.mesh = m;
  },
  despawn(kind, a) { if (!a.mesh || !a.mesh.parent) return; scene.remove(a.mesh); this.kinds[kind].drop?.(a); },
  /** Corps → mesh, puis animation. dt = temps de simulation de l'image (0 en pause). */
  update(dt) {
    for (const K of Object.values(this.kinds)) {
      if (!K.list) continue;
      for (const a of K.list()) {
        if (a.dead || !a.mesh) continue;
        a.mesh.position.copy(a.body.position);
        if (a.beamK != null) { a.mesh.rotation.y += dt * 4; a.mesh.scale.setScalar(1 - a.beamK * 0.6); }   // aspiré par une soucoupe
        else { if (a.mesh.scale.x !== 1) a.mesh.scale.setScalar(1); if (typeof K.rot === 'function' ? K.rot(a) : K.rot) a.mesh.rotation.y = a.body.rotation.y; }
        K.draw?.(a, dt);
      }
    }
  },
};
Bus.on('agent:spawn', (kind, a) => Views.spawn(kind, a));
Bus.on('agent:despawn', (kind, a) => Views.despawn(kind, a));

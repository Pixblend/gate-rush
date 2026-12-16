// =============================================================================
// MODE ALIENS — une soucoupe enlève voitures et passagers et bloque des portes ;
//     trois clics la font fuir. Données : scenarios.json, EventType 'ufo', vagues 'Ufo'
//     (Count = nombre de cibles avant de repartir), ObjUfoRepelled.
// =============================================================================
Events.register({
  name: 'ufo', waves: ['Ufo'], ufo: null,
  reset() { if (this.ufo) Bus.emit('agent:despawn', 'ufo', this.ufo); this.ufo = null; },
  onWave(w) { this.spawn(w.Count); },
  spawn(quota) {
    if (this.ufo) { this.ufo.quota += quota; return; }
    this.ufo = { body: new Body(V3(-70, 24, -40)), state: 'enter', quota, hits: 0, target: null, t: 0, beamT: 0, wob: 0, gateT: 0, label: '🛸' };
    Bus.emit('agent:spawn', 'ufo', this.ufo);
    Bus.emit('sfx', 'ufo'); Bus.emit('banner', '🛸 UFO ALERT!', 'It beams up cars & passengers — click it 3 times!', 2600);
    Bus.emit('feed', '🛸', 'Saucer spotted above the apron', 'bad');
  },
  targetPos(t) {
    if (t.kind === 'gate') return V3(t.ref.x, 0.25, t.ref.standZ - 1.5);
    return t.ref.body.position;
  },
  chooseTarget() {
    const cars = Sim.cars.filter(c => !c.dead && !c.abducted);
    const pax = Sim.passengers.filter(p => !p.dead && !p.inside && (p.state === 'outside' || p.state === 'leaving'));
    const gates = Sim.gates.filter(g => g.flight && g.flight.state === 'boarding' && !g.flight.blocked);
    const r = SimRNG.next();
    if (r < 0.3 && gates.length) return { kind: 'gate', ref: spick(gates) };
    if (r < 0.62 && pax.length) return { kind: 'pax', ref: spick(pax) };
    if (cars.length) return { kind: 'car', ref: spick(cars) };
    if (gates.length) return { kind: 'gate', ref: spick(gates) };
    return null;
  },
  releaseTarget(u) {
    const t = u.target; if (!t) return;
    if (t.kind === 'gate' && t.ref.flight) t.ref.flight.blocked = false;
    if (t.kind === 'car' && u.state === 'beam') { t.ref.abducted = false; t.ref.body.position.y = 0.22; t.ref.beamK = null; }
    if (t.kind === 'pax' && u.state === 'beam') { const p = t.ref; p.state = p.prevState; p.body.position.y = CONFIG.groundY; p.beamK = null; }
    u.target = null;
  },
  hit() {
    const u = this.ufo; if (!u || u.state === 'leave') return;
    u.hits++; u.wob = 1; Bus.emit('sfx', 'bonk'); Bus.emit('juice', u.body.position.clone(), 0xf9a8d4);
    if (u.hits >= 3) {
      this.releaseTarget(u); u.state = 'leave';
      Sim.stats.ufoRepelled++; Eco.earn('bonuses', CONFIG.economy.ufoRepelBonus, u.body.position, 'gold');
      Bus.emit('banner', '🛸 Saucer repelled!', `+${fmt$(CONFIG.economy.ufoRepelBonus)} bonus`, 1800); Bus.emit('sfx', 'chime', 2);
    }
  },
  update(dt) {
    const u = this.ufo; if (!u) return;
    const m = u.body; u.t += dt; u.wob = Math.max(0, u.wob - dt * 2);
    const fly = (x, y, z, sp) => { const d = V3(x, y, z).sub(m.position), l = d.length(); if (l <= sp * dt) { m.position.set(x, y, z); return true; } m.position.addScaledVector(d, sp * dt / l); return false; };
    u.label = '🛸';
    switch (u.state) {
      case 'enter': if (fly(0, 9, -6, 16)) u.state = 'choose'; break;
      case 'choose':
        if (u.quota <= 0) { u.state = 'leave'; break; }
        u.target = this.chooseTarget(); u.state = u.target ? 'move' : 'cool'; u.cool = 1.5; break;
      case 'cool': u.cool -= dt; if (u.cool <= 0) u.state = 'choose'; break;
      case 'move': {
        const t = u.target;
        if (!t || (t.kind !== 'gate' && (t.ref.dead || t.ref.abducted || (t.kind === 'pax' && t.ref.inside))) || (t.kind === 'gate' && !t.ref.flight)) { u.state = 'choose'; break; }
        const tp = this.targetPos(t);
        if (fly(tp.x, 9.5 + Math.sin(u.t * 2) * 0.2, tp.z, 9)) {
          if (t.kind === 'gate') { u.state = 'jam'; u.gateT = 9; t.ref.flight.blocked = true; Bus.emit('feed', '🛸', `The saucer is blocking gate G${t.ref.idx + 1}!`, 'bad'); }
          else {
            u.state = 'beam'; u.beamT = 0; u.y0 = tp.y; Bus.emit('sfx', 'ufo');
            if (t.kind === 'car') t.ref.abducted = true;
            else { t.ref.prevState = t.ref.state; t.ref.state = 'abducted'; }
          }
        }
        break;
      }
      case 'beam': {   // la cible monte dans le rayon ; sa vue tourne et rétrécit selon beamK
        const t = u.target, obj = t.ref.body; u.beamT += dt; const k = Math.min(1, u.beamT / 2.6);
        obj.position.y = lerp(u.y0, 6.3, easeInOut(k)); t.ref.beamK = k;
        m.position.x = lerp(m.position.x, obj.position.x, dt * 3); m.position.z = lerp(m.position.z, obj.position.z, dt * 3);
        u.label = '🛸 beaming…';
        if (k >= 1) {
          if (t.kind === 'car') { Sim.removeCar(t.ref); Bus.emit('feed', '🛸', 'A car got beamed up!', 'bad'); }
          else { Sim.stats.lost++; Sim.recordSat(0); Sim.removePassenger(t.ref); Bus.emit('feed', '🛸', 'A passenger got abducted!', 'bad'); Combo.break('alien abduction'); }
          u.target = null; u.quota--; u.state = 'cool'; u.cool = 1.4;
        }
        break;
      }
      case 'jam':
        u.gateT -= dt; u.label = `🛸 blocking G${u.target.ref.idx + 1}`;
        m.position.y = 9.5 + Math.sin(u.t * 2) * 0.2;
        if (u.gateT <= 0) { this.releaseTarget(u); u.quota--; u.state = 'cool'; u.cool = 1.4; }
        break;
      case 'leave':
        if (fly(75, 34, 40, 18)) { u.dead = true; Bus.emit('agent:despawn', 'ufo', u); this.ufo = null; return; }
        break;
    }
  },
  // ---------------------------------------------------------------- vue
  views: {
    ufo: {
      make: u => { u.bubble = UI.bubbles.acquire('warn'); return makeUfo(); },
      drop: u => UI.bubbles.release(u.bubble),
      list: () => { const u = Events.modules.get('ufo').ufo; return u ? [u] : []; }, rot: false,
      draw: (u, dt) => {
        const m = u.mesh, beam = m.getObjectByName('beam');
        m.getObjectByName('model').rotation.y += dt * 1.6;
        m.getObjectByName('lights').children.forEach((l, i) => l.material.emissiveIntensity = 0.6 + Math.sin(u.t * 8 + i) * 0.6);
        m.rotation.z = Math.sin(u.t * 30) * 0.25 * u.wob + Math.sin(u.t * 1.6) * 0.05;
        beam.visible = u.state === 'beam' || u.state === 'jam';
        if (beam.visible) { const h = Math.max(0.5, m.position.y - 0.25); beam.scale.set(1, h, 1); beam.position.y = -h / 2; beam.material.opacity = 0.25 + Math.sin(u.t * 12) * 0.08; }
        UI.bubbles.place(u.bubble, m.position, 1.6, `${u.label} ${'❤️'.repeat(Math.max(0, 3 - u.hits))}`, true, 'warn');
      },
    },
  },
  view: {
    click(raycaster) {
      const M = Events.modules.get('ufo'), u = M.ufo;
      if (u?.mesh && raycaster.intersectObject(u.mesh.getObjectByName('model'), true).length) { M.hit(); return true; }
      return false;
    },
  },
});

// =============================================================================
// 10. EVENT DIRECTOR — zombies, soucoupe, orage, rush
// =============================================================================
const Events = {
  type: 'none', zombies: [], ufo: null,
  storm: { w: 0, target: 0, lightT: 4, flash: 0, bolt: null, boltT: 0 },
  init() {
    // Pluie
    const N = 1500, pos = new Float32Array(N * 6); this.rainData = [];
    for (let i = 0; i < N; i++) this.rainData.push({ x: rand(-45, 45), y: rand(0, 26), z: rand(-38, 38) });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xc7dcf2, transparent: true, opacity: 0 }));
    this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
    // Nuages d'orage
    this.clouds = new THREE.Group(); this.cloudMat = new THREE.MeshStandardMaterial({ color: 0x8794a6, roughness: 1, transparent: true, opacity: 0 });
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Group(); c.position.set(rand(-40, 40), rand(15, 19), rand(-30, 25));
      for (let j = 0; j < 5; j++) { const s = new THREE.Mesh(new THREE.SphereGeometry(rand(2.2, 3.6), 12, 10), this.cloudMat); s.position.set(j * 2.6 - 5, rand(-0.6, 0.8), rand(-1.5, 1.5)); s.scale.y = 0.65; c.add(s); }
      c.userData.v = rand(0.6, 1.4); this.clouds.add(c);
    }
    this.clouds.visible = false; scene.add(this.clouds);
  },
  reset(type) {
    this.type = type;
    this.zombies.forEach(z => { scene.remove(z.mesh); UI.bubbles.release(z.bubble); }); this.zombies = [];
    if (this.ufo) { scene.remove(this.ufo.mesh); UI.bubbles.release(this.ufo.bubble); this.ufo = null; }
    this.storm.target = type === 'storm' ? 1 : 0; this.storm.lightT = 6;
  },
  trigger(w) {
    switch (w.Type) {
      case 'Zombies': this.spawnZombies(w.Count); break;
      case 'Ufo': this.spawnUfo(w.Count); break;
      case 'Diverted': Sim.divertQueue.push(w.Count); break;
      case 'RushHour': {
        Sim.rushT = 22; const g = Sim.gates.find(g => !g.flight); if (g) Sim.createFlight(g, 'express');
        Bus.emit('banner', '⚡ RUSH HOUR', `A wave of cars is coming — open more desks!`, 2600); Bus.emit('sfx', 'chime', 2); break;
      }
    }
  },
  // ---------- zombies
  spawnZombies(n) {
    for (let i = 0; i < n; i++) {
      const s = spick(WORLD.parkingSlots), mesh = makeZombie();
      mesh.position.set(s.pos.x + srand(-0.5, 0.5), -1.3, s.pos.z + 1.2); scene.add(mesh);
      this.zombies.push({ mesh, rise: 0, life: 60, target: null, retarget: 0, pause: 0, t: srand(0, 6), dead: false, bubble: UI.bubbles.acquire('danger') });
      Build.juice(V3(mesh.position.x, 0.2, mesh.position.z), 0x86efac);
    }
    Bus.emit('sfx', 'groan'); Bus.emit('banner', '🧟 ZOMBIE EVACUATION!', `${n} toy zombies crawl out of the car parks — click them!`, 2600);
    Bus.emit('feed', '🧟', `${n} zombies rise from the car parks`, 'bad');
  },
  bonkZombie(z) {
    z.dead = true; scene.remove(z.mesh); UI.bubbles.release(z.bubble);
    Build.juice(V3(z.mesh.position.x, 0.3, z.mesh.position.z), 0xbbf7d0); Bus.emit('sfx', 'bonk');
    Eco.earn('bonuses', CONFIG.economy.zombieBonk, z.mesh.position, 'gold');
  },
  updateZombies(dt) {
    for (const z of this.zombies) {
      if (z.dead) continue; const m = z.mesh; z.t += dt;
      if (z.rise < 1) { z.rise = Math.min(1, z.rise + dt / 0.9); m.position.y = lerp(-1.3, 0.2, elasticOut(z.rise)); continue; }
      z.life -= dt;
      if (z.life <= 0) { m.position.y -= dt * 1.5; if (m.position.y < -1.4) { z.dead = true; scene.remove(m); UI.bubbles.release(z.bubble); } continue; }
      z.retarget -= dt;
      if (z.retarget <= 0 || !z.target || z.target.dead || ['leaving', 'boarding', 'abducted'].includes(z.target.state)) {
        z.retarget = 1; let best = null, bd = 50;
        for (const p of Sim.passengers) { if (p.dead || ['leaving', 'boarding', 'abducted'].includes(p.state)) continue; const d = p.mesh.position.distanceTo(m.position); if (d < bd) { bd = d; best = p; } }
        z.target = best;
      }
      const tp = z.target ? z.target.mesh.position : V3(0, 0, 10.4);
      const G = CONFIG.grid, inside = m.position.x > G.origin.x && m.position.x < G.origin.x + G.cols * G.cell && m.position.z < 9.6 && m.position.z > -4.5;
      if (z.pause > 0) z.pause -= dt;
      else {
        const dx = tp.x - m.position.x, dz = tp.z - m.position.z, d = Math.hypot(dx, dz), sp = 1.25 * dt;
        if (d > 0.05) { m.position.x += dx / d * Math.min(sp, d); m.position.z += dz / d * Math.min(sp, d); m.rotation.y = lerpAngle(m.rotation.y, yawChar(dx, dz), dt * 5); }
        if (z.target && d < 0.6 && Sim.scare(z.target)) { z.pause = 2.6; z.target = null; }
      }
      m.position.y = (inside ? CONFIG.floorY : CONFIG.groundY) + Math.abs(Math.sin(z.t * 6)) * 0.06;
      const model = m.children[0]; model.rotation.z = Math.sin(z.t * 3) * 0.12;
      model.getObjectByName('legL').rotation.x = Math.sin(z.t * 6) * 0.4; model.getObjectByName('legR').rotation.x = -Math.sin(z.t * 6) * 0.4;
      model.getObjectByName('armL').rotation.x = Math.PI / 2 + Math.sin(z.t * 4) * 0.15; model.getObjectByName('armR').rotation.x = Math.PI / 2 - Math.sin(z.t * 4) * 0.15;
      for (const p of Sim.passengers) if (!p.dead && p.mesh.position.distanceTo(m.position) < CONFIG.pax.panicRadius) Sim.panic(p);
      UI.bubbles.place(z.bubble, m.position, 1.8, z.pause > 0 ? '👻 BOO!' : '🧟', z.pause > 0 || State.cutaway, 'danger');
    }
    if (this.zombies.some(z => z.dead)) this.zombies = this.zombies.filter(z => !z.dead);
  },
  // ---------- soucoupe
  spawnUfo(quota) {
    if (this.ufo) { this.ufo.quota += quota; return; }
    const mesh = makeUfo(); mesh.position.set(-70, 24, -40); scene.add(mesh);
    this.ufo = { mesh, state: 'enter', quota, hits: 0, target: null, t: 0, beamT: 0, wob: 0, gateT: 0, bubble: UI.bubbles.acquire('warn') };
    Bus.emit('sfx', 'ufo'); Bus.emit('banner', '🛸 UFO ALERT!', 'It beams up cars & passengers — click it 3 times!', 2600);
    Bus.emit('feed', '🛸', 'Saucer spotted above the apron', 'bad');
  },
  ufoTargetPos(t) {
    if (t.kind === 'gate') return V3(t.ref.x, 0.25, t.ref.standZ - 1.5);
    return t.ref.mesh.position;
  },
  chooseUfoTarget() {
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
  releaseUfoTarget(u) {
    const t = u.target; if (!t) return;
    if (t.kind === 'gate' && t.ref.flight) t.ref.flight.blocked = false;
    if (t.kind === 'car' && u.state === 'beam') { t.ref.abducted = false; t.ref.mesh.position.y = 0.22; t.ref.mesh.scale.setScalar(1); }
    if (t.kind === 'pax' && u.state === 'beam') { const p = t.ref; p.state = p.prevState; p.mesh.scale.setScalar(1); p.mesh.position.y = CONFIG.groundY; }
    u.target = null;
  },
  hitUfo() {
    const u = this.ufo; if (!u || u.state === 'leave') return;
    u.hits++; u.wob = 1; Bus.emit('sfx', 'bonk'); Build.juice(u.mesh.position.clone(), 0xf9a8d4);
    if (u.hits >= 3) {
      this.releaseUfoTarget(u); u.state = 'leave'; u.mesh.getObjectByName('beam').visible = false;
      Sim.stats.ufoRepelled++; Eco.earn('bonuses', CONFIG.economy.ufoRepelBonus, u.mesh.position, 'gold');
      Bus.emit('banner', '🛸 Saucer repelled!', `+${fmt$(CONFIG.economy.ufoRepelBonus)} bonus`, 1800); Bus.emit('sfx', 'chime', 2);
    }
  },
  updateUfo(dt) {
    const u = this.ufo; if (!u) return;
    const m = u.mesh, beam = m.getObjectByName('beam'); u.t += dt;
    m.getObjectByName('model').rotation.y += dt * 1.6;
    m.getObjectByName('lights').children.forEach((l, i) => l.material.emissiveIntensity = 0.6 + Math.sin(u.t * 8 + i) * 0.6);
    u.wob = Math.max(0, u.wob - dt * 2); m.rotation.z = Math.sin(u.t * 30) * 0.25 * u.wob + Math.sin(u.t * 1.6) * 0.05;
    const fly = (x, y, z, sp) => { const d = V3(x, y, z).sub(m.position), l = d.length(); if (l <= sp * dt) { m.position.set(x, y, z); return true; } m.position.addScaledVector(d, sp * dt / l); return false; };
    let label = '🛸';
    switch (u.state) {
      case 'enter': if (fly(0, 9, -6, 16)) u.state = 'choose'; break;
      case 'choose':
        if (u.quota <= 0) { u.state = 'leave'; break; }
        u.target = this.chooseUfoTarget(); u.state = u.target ? 'move' : 'cool'; u.cool = 1.5; break;
      case 'cool': u.cool -= dt; if (u.cool <= 0) u.state = 'choose'; break;
      case 'move': {
        const t = u.target;
        if (!t || (t.kind !== 'gate' && (t.ref.dead || t.ref.abducted || (t.kind === 'pax' && t.ref.inside))) || (t.kind === 'gate' && !t.ref.flight)) { u.state = 'choose'; break; }
        const tp = this.ufoTargetPos(t);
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
      case 'beam': {
        const t = u.target, obj = t.ref.mesh; u.beamT += dt; const k = Math.min(1, u.beamT / 2.6);
        obj.position.y = lerp(u.y0, 6.3, easeInOut(k)); obj.rotation.y += dt * 4; obj.scale.setScalar(1 - k * 0.6);
        m.position.x = lerp(m.position.x, obj.position.x, dt * 3); m.position.z = lerp(m.position.z, obj.position.z, dt * 3);
        label = '🛸 beaming…';
        if (k >= 1) {
          if (t.kind === 'car') { Sim.removeCar(t.ref); Bus.emit('feed', '🛸', 'A car got beamed up!', 'bad'); }
          else { Sim.stats.lost++; Sim.recordSat(0); Sim.removePassenger(t.ref); Bus.emit('feed', '🛸', 'A passenger got abducted!', 'bad'); Combo.break('alien abduction'); }
          u.target = null; u.quota--; u.state = 'cool'; u.cool = 1.4;
        }
        break;
      }
      case 'jam':
        u.gateT -= dt; label = `🛸 blocking G${u.target.ref.idx + 1}`;
        m.position.y = 9.5 + Math.sin(u.t * 2) * 0.2;
        if (u.gateT <= 0) { this.releaseUfoTarget(u); u.quota--; u.state = 'cool'; u.cool = 1.4; }
        break;
      case 'leave':
        if (fly(75, 34, 40, 18)) { scene.remove(m); UI.bubbles.release(u.bubble); this.ufo = null; return; }
        break;
    }
    beam.visible = u.state === 'beam' || u.state === 'jam';
    if (beam.visible) { const h = Math.max(0.5, m.position.y - 0.25); beam.scale.set(1, h, 1); beam.position.y = -h / 2; beam.material.opacity = 0.25 + Math.sin(u.t * 12) * 0.08; }
    UI.bubbles.place(u.bubble, m.position, 1.6, `${label} ${'❤️'.repeat(3 - u.hits)}`, true, 'warn');
  },
  // ---------- orage
  updateStorm(dt, simRunning) {
    const s = this.storm;
    s.w = lerp(s.w, s.target, Math.min(1, dt * 0.6)); if (Math.abs(s.w - s.target) < 0.002) s.w = s.target;
    const w = s.w;
    // Nuit : transition douce (~1,5 s), combinée à l'orage
    State.nightW = lerp(State.nightW, State.night ? 1 : 0, Math.min(1, dt * 1.6)); if (Math.abs(State.nightW - (State.night ? 1 : 0)) < 0.002) State.nightW = State.night ? 1 : 0;
    const n = State.nightW;
    sun.intensity = lerp(lerp(LIGHT.sun, 0.55, w), 0.7, n); sun.color.copy(COLORS.sunClear).lerp(COLORS.sunStorm, w).lerp(COLORS.moon, n);
    rim.intensity = lerp(0.58, 0.28, n);
    const U = WORLD.sky.material.uniforms;
    U.top.value.copy(COLORS.skyTop).lerp(COLORS.skyTopS, w).lerp(COLORS.skyTopN, n); U.mid.value.copy(COLORS.skyMid).lerp(COLORS.skyMidS, w).lerp(COLORS.skyMidN, n); U.bot.value.copy(COLORS.skyBot).lerp(COLORS.skyBotS, w).lerp(COLORS.skyBotN, n);
    hemi.intensity = lerp(lerp(LIGHT.hemi, 0.45, w), 0.32, n) + s.flash * 2.2;
    scene.background.copy(COLORS.skyClear).lerp(COLORS.skyStorm, w).lerp(COLORS.skyNight, n);
    scene.fog.color.copy(COLORS.fogClear).lerp(COLORS.fogStorm, w).lerp(COLORS.fogNight, n); scene.fog.density = lerp(lerp(LIGHT.fog, LIGHT.fogStorm, w), LIGHT.fogNight, n * (1 - w));
    WORLD.waterMat.color.copy(COLORS.waterClear).lerp(COLORS.waterStorm, w).lerp(COLORS.waterNight, n);
    renderer.toneMappingExposure = lerp(.9,1.03,n);
    scene.environment = n > 0.5 ? ENV.night : w > 0.5 ? ENV.storm : ENV.day;
    // Protect the ivory facade and aircraft paint from broad daylight bloom.
    bloomPass.strength = lerp(.16,.29,n); bloomPass.threshold = lerp(1.22,.93,n);
    WORLD.setNight(n);
    this.rain.visible = this.clouds.visible = w > 0.02;
    if (this.rain.visible) {
      this.rain.material.opacity = 0.55 * w; this.cloudMat.opacity = 0.85 * w;
      this.rain.position.set(controls.target.x, 0, controls.target.z);
      const arr = this.rain.geometry.attributes.position.array, fall = simRunning ? dt * 26 : dt * 6;
      this.rainData.forEach((d, i) => {
        d.y -= fall; d.x += fall * 0.12; if (d.y < 0) { d.y += 26; d.x = rand(-45, 45); }
        arr.set([d.x, d.y, d.z, d.x - 0.12, d.y - 0.75, d.z], i * 6);
      });
      this.rain.geometry.attributes.position.needsUpdate = true;
      this.clouds.children.forEach(c => { c.position.x += c.userData.v * dt; if (c.position.x > 50) c.position.x = -50; });
    }
    s.flash = Math.max(0, s.flash - dt * 3.5);
    document.getElementById('flash').style.opacity = (s.flash * 0.55).toFixed(3);
    if (w > 0.6 && simRunning) {
      s.lightT -= dt;
      if (s.lightT <= 0) {
        s.lightT = rand(3, 8); s.flash = 1; Bus.emit('sfx', 'thunder', 0.25);
        const x0 = rand(-30, 30), z0 = rand(-25, 20), pts = []; let x = x0, z = z0;
        for (let y = 17; y >= 0; y -= 1.7) { pts.push(V3(x, y, z)); x += rand(-1, 1); z += rand(-1, 1); }
        if (s.bolt) scene.remove(s.bolt);
        s.bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xfefce8 })); scene.add(s.bolt); s.boltT = 0.18;
      }
    }
    if (s.bolt) { s.boltT -= dt; if (s.boltT <= 0) { scene.remove(s.bolt); s.bolt.geometry.dispose(); s.bolt = null; } }
  },
  update(dt) { this.updateZombies(dt); this.updateUfo(dt); },
  handleClick(raycaster) {
    if (this.ufo) { if (raycaster.intersectObject(this.ufo.mesh.getObjectByName('model'), true).length) { this.hitUfo(); return true; } }
    for (const z of this.zombies) if (!z.dead && z.rise >= 1 && raycaster.intersectObject(z.mesh, true).length) { this.bonkZombie(z); return true; }
    return false;
  },
};
Events.init();


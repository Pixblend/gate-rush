// =============================================================================
// MODE ZOMBIES — des zombies-jouets sortent des parkings, effraient les passagers ;
//     le joueur les assomme d'un clic et évacue les passagers (bonus par évacué).
//     Données : scenarios.json, EventType 'zombies', vagues 'Zombies', EvacBonusPerPax.
// =============================================================================
Events.register({
  name: 'zombies', waves: ['Zombies'], list: [],
  reset() { this.list.forEach(z => { z.dead = true; Bus.emit('agent:despawn', 'zombie', z); }); this.list = []; },
  onWave(w) { this.spawn(w.Count); },
  spawn(n) {
    for (let i = 0; i < n; i++) {
      const s = spick(WORLD.parkingSlots);
      const z = { body: new Body(V3(s.pos.x + srand(-0.5, 0.5), -1.3, s.pos.z + 1.2)), rise: 0, life: 60, target: null, retarget: 0, pause: 0, t: srand(0, 6), dead: false };
      this.list.push(z); Bus.emit('agent:spawn', 'zombie', z);
      Bus.emit('juice', V3(z.body.position.x, 0.2, z.body.position.z), 0x86efac);
    }
    Bus.emit('sfx', 'groan'); Bus.emit('banner', '🧟 ZOMBIE EVACUATION!', `${n} toy zombies crawl out of the car parks — click them!`, 2600);
    Bus.emit('feed', '🧟', `${n} zombies rise from the car parks`, 'bad');
  },
  bonk(z) {
    const p = z.body.position; z.dead = true; Bus.emit('agent:despawn', 'zombie', z);
    Bus.emit('juice', V3(p.x, 0.3, p.z), 0xbbf7d0); Bus.emit('sfx', 'bonk');
    Eco.earn('bonuses', CONFIG.economy.zombieBonk, p, 'gold');
  },
  update(dt) {
    for (const z of this.list) {
      if (z.dead) continue; const m = z.body; z.t += dt;
      if (z.rise < 1) { z.rise = Math.min(1, z.rise + dt / 0.9); m.position.y = lerp(-1.3, 0.2, elasticOut(z.rise)); continue; }
      z.life -= dt;
      if (z.life <= 0) { m.position.y -= dt * 1.5; if (m.position.y < -1.4) { z.dead = true; Bus.emit('agent:despawn', 'zombie', z); } continue; }
      z.retarget -= dt;
      if (z.retarget <= 0 || !z.target || z.target.dead || ['leaving', 'boarding', 'abducted'].includes(z.target.state)) {
        z.retarget = 1; let best = null, bd = 50;
        for (const p of Sim.passengers) { if (p.dead || ['leaving', 'boarding', 'abducted'].includes(p.state)) continue; const d = p.body.position.distanceTo(m.position); if (d < bd) { bd = d; best = p; } }
        z.target = best;
      }
      const tp = z.target ? z.target.body.position : V3(0, 0, 10.4);
      const G = CONFIG.grid, inside = m.position.x > G.origin.x && m.position.x < G.origin.x + G.cols * G.cell && m.position.z < 9.6 && m.position.z > -4.5;
      if (z.pause > 0) z.pause -= dt;
      else {
        const dx = tp.x - m.position.x, dz = tp.z - m.position.z, d = Math.hypot(dx, dz), sp = 1.25 * dt;
        if (d > 0.05) { m.position.x += dx / d * Math.min(sp, d); m.position.z += dz / d * Math.min(sp, d); m.rotation.y = lerpAngle(m.rotation.y, yawChar(dx, dz), dt * 5); }
        if (z.target && d < 0.6 && Sim.scare(z.target)) { z.pause = 2.6; z.target = null; }
      }
      m.position.y = (inside ? CONFIG.floorY : CONFIG.groundY) + Math.abs(Math.sin(z.t * 6)) * 0.06;
      for (const p of Sim.passengers) if (!p.dead && p.body.position.distanceTo(m.position) < CONFIG.pax.panicRadius) Sim.panic(p);
    }
    if (this.list.some(z => z.dead)) this.list = this.list.filter(z => !z.dead);
  },
  alerts(A) { if (this.list.length) A('zombies', '🧟', '', `${this.list.length} zombie(s) wandering about. None of them have a ticket.`, 'Click zombies to bonk them (+$40 each).', 'cam:interior'); },
  // ---------------------------------------------------------------- vue
  views: {
    zombie: {
      make: z => { z.bubble = UI.bubbles.acquire('danger'); return makeZombie(); },
      drop: z => UI.bubbles.release(z.bubble),
      list: () => Events.modules.get('zombies').list, rot: true,
      draw: z => {
        if (z.rise < 1 || z.life <= 0) return;
        const model = z.mesh.children[0]; model.rotation.z = Math.sin(z.t * 3) * 0.12;
        model.getObjectByName('legL').rotation.x = Math.sin(z.t * 6) * 0.4; model.getObjectByName('legR').rotation.x = -Math.sin(z.t * 6) * 0.4;
        model.getObjectByName('armL').rotation.x = Math.PI / 2 + Math.sin(z.t * 4) * 0.15; model.getObjectByName('armR').rotation.x = Math.PI / 2 - Math.sin(z.t * 4) * 0.15;
        UI.bubbles.place(z.bubble, z.mesh.position, 1.8, z.pause > 0 ? '👻 BOO!' : '🧟', z.pause > 0 || State.cutaway, 'danger');
      },
    },
  },
  view: {
    click(raycaster) {
      const M = Events.modules.get('zombies');
      for (const z of M.list) if (!z.dead && z.rise >= 1 && z.mesh && raycaster.intersectObject(z.mesh, true).length) { M.bonk(z); return true; }
      return false;
    },
  },
});

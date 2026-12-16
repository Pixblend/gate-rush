// =============================================================================
// MODE ORAGE — le ciel se couvre, des vols déroutés arrivent avec des passagers
//     secoués qu'il faut réconforter. Règles : intensité de l'orage (state.w, lue par les
//     avions) et vagues 'Diverted'. Vue : pluie, nuages, éclairs. La lumière du ciel suit
//     state.w dans render/environment.js. Données : scenarios.json, EventType 'storm'.
// =============================================================================
Events.register({
  name: 'storm', waves: ['Diverted'], state: { w: 0, target: 0 },
  reset() { this.state.target = 0; },
  start() { this.state.target = 1; },
  onWave(w) { Sim.divertQueue.push(w.Count); },
  update(dt) {
    const s = this.state; s.w = lerp(s.w, s.target, Math.min(1, dt * 0.6)); if (Math.abs(s.w - s.target) < 0.002) s.w = s.target;
  },
  // ---------------------------------------------------------------- vue
  view: {
    lightT: 6, flash: 0, bolt: null, boltT: 0,
    init() {
      const N = 1500, pos = new Float32Array(N * 6); this.rainData = [];
      for (let i = 0; i < N; i++) this.rainData.push({ x: rand(-45, 45), y: rand(0, 26), z: rand(-38, 38) });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xc7dcf2, transparent: true, opacity: 0 }));
      this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
      this.clouds = new THREE.Group(); this.cloudMat = new THREE.MeshStandardMaterial({ color: 0x8794a6, roughness: 1, transparent: true, opacity: 0 });
      for (let i = 0; i < 9; i++) {
        const c = new THREE.Group(); c.position.set(rand(-40, 40), rand(15, 19), rand(-30, 25));
        for (let j = 0; j < 5; j++) { const s = new THREE.Mesh(new THREE.SphereGeometry(rand(2.2, 3.6), 12, 10), this.cloudMat); s.position.set(j * 2.6 - 5, rand(-0.6, 0.8), rand(-1.5, 1.5)); s.scale.y = 0.65; c.add(s); }
        c.userData.v = rand(0.6, 1.4); this.clouds.add(c);
      }
      this.clouds.visible = false; scene.add(this.clouds);
    },
    update(dt, simRunning) {
      const w = Events.storm.w;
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
      this.flash = Math.max(0, this.flash - dt * 3.5);
      document.getElementById('flash').style.opacity = (this.flash * 0.55).toFixed(3);
      if (w > 0.6 && simRunning) {
        this.lightT -= dt;
        if (this.lightT <= 0) {
          this.lightT = rand(3, 8); this.flash = 1; SoundFX.thunder(0.25);
          const x0 = rand(-30, 30), z0 = rand(-25, 20), pts = []; let x = x0, z = z0;
          for (let y = 17; y >= 0; y -= 1.7) { pts.push(V3(x, y, z)); x += rand(-1, 1); z += rand(-1, 1); }
          if (this.bolt) scene.remove(this.bolt);
          this.bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xfefce8 })); scene.add(this.bolt); this.boltT = 0.18;
        }
      }
      if (this.bolt) { this.boltT -= dt; if (this.boltT <= 0) { scene.remove(this.bolt); this.bolt.geometry.dispose(); this.bolt = null; } }
    },
  },
});

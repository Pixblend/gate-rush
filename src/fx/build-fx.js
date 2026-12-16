// =============================================================================
// VFX — construction : pose élastique, poussière, onde de choc. Purement visuel.
//     UE5 : Niagara (poussière, anneau) + Timeline (pose élastique).
// =============================================================================
Object.assign(Build, {
  juice(pos, color) {
    for (let i = 0; i < 12; i++) {
      const p = new THREE.Mesh(GEO.puff, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
      p.position.set(pos.x + rand(-0.6, 0.6), pos.y + 0.15, pos.z + rand(-0.6, 0.6)); p.scale.setScalar(rand(0.7, 1.3)); scene.add(p);
      const a = rand(0, Math.PI * 2), s = rand(1.4, 3.2);
      this.fx.push({ mesh: p, kind: 'dust', v: V3(Math.cos(a) * s, rand(1.2, 2.6), Math.sin(a) * s), life: 0, max: rand(0.45, 0.65) });
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.55, 32), new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, pos.y + 0.03, pos.z); scene.add(ring);
    this.fx.push({ mesh: ring, kind: 'ring', life: 0, max: 0.5 });
  },
  update(dt) {
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i]; a.t += dt; const p = Math.min(1, a.t / a.dur), e = elasticOut(p);
      a.mesh.scale.set(1 + (1 - e) * 0.3, Math.max(0.05, e), 1 + (1 - e) * 0.3);
      a.mesh.position.y = a.y + (1 - Math.min(1, p * 2.5)) * 0.9;
      if (p >= 1) { a.mesh.scale.setScalar(1); a.mesh.position.y = a.y; this.anims.splice(i, 1); }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.life += dt; const r = f.life / f.max;
      if (f.kind === 'dust') { f.mesh.position.addScaledVector(f.v, dt); f.v.y -= 4 * dt; f.mesh.scale.multiplyScalar(1 + dt * 1.2); }
      else f.mesh.scale.setScalar(1 + r * 3.6);
      f.mesh.material.opacity = (1 - r) * 0.85;
      if (r >= 1) { scene.remove(f.mesh); f.mesh.material.dispose(); if (f.kind === 'ring') f.mesh.geometry.dispose(); this.fx.splice(i, 1); }
    }
  },
});
Bus.on('juice', (pos, color) => Build.juice(pos, color));   // effets demandés par le gameplay (zombies, soucoupe…)

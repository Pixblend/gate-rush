// =============================================================================
// 14. BOUCLE PRINCIPALE
// =============================================================================
// =============================================================================
// 14b. TRAFFIC OVERLAY (rendu de debug, touche G) : graphe sol + airside, rouge = réservé
// =============================================================================
const TrafficOverlay = {   // touche B : chemins en direct des avions, véhicules et de la foule + réseau (rouge = réservé)
  on: false, group: null, t: 0, MAX: 9000,
  build() {
    const g = new THREE.Group(); g.renderOrder = 5; const segs = [];
    const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthTest: false });
    const pos = [], col = [], push = (a, b, y) => { pos.push(a.x, y, a.z, b.x, y, b.z); col.push(0, 1, 0.5, 0, 1, 0.5); };
    Traffic.edges.forEach(e => { const a = Traffic.nodes.get(e.from), b = Traffic.nodes.get(e.to); segs.push({ res: [a.res, b.res].filter(Boolean) }); push(a, b, 0.35); });
    const AN = new Map(Traffic.airside.nodes.map(n => [n.id, n]));
    Traffic.airside.edges.forEach(e => { const a = AN.get(e.from), b = AN.get(e.to); segs.push({ res: e.res }); push(a, b, 0.5); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.add(new THREE.LineSegments(geo, lineMat));
    // chemins dynamiques (tampon fixe, drawRange)
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(this.MAX * 6), 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(this.MAX * 6), 3));
    const pl = new THREE.LineSegments(pg, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false })); pl.renderOrder = 6; g.add(pl);
    this.group = g; this.segs = segs; this.geo = geo; this.pgeo = pg; scene.add(g);
  },
  toggle(force) {
    this.on = force ?? !this.on; if (this.on && !this.group) this.build(); if (this.group) this.group.visible = this.on; this.t = 0;
    UI.feed('🧭', this.on ? 'Paths: planes = orange · vehicles = yellow · crowd = cyan · red = reserved lane. [B] to hide' : 'Paths hidden', 'info');
  },
  /** Trajectoire prévue d'un avion selon sa phase */
  planeRoute(p) {
    const g = p.flight?.gate, st = p.s, R = [[st.x, st.z]]; if (!g) return R;
    const A = WORLD.RW_ARR, D = WORLD.RW_DEP, td = Math.min(-14, g.x - 7);
    switch (p.phase) {
      case 'holding': case 'go_around': R.push([-78, A], [td, A], [g.x, A], [g.x, g.standZ]); break;
      case 'approach': R.push([td, A], [g.x, A], [g.x, g.standZ]); break;
      case 'rollout': R.push([g.x, A], [g.x, g.standZ]); break;
      case 'taxi_in': R.push([g.x, g.standZ]); break;
      case 'parked': case 'pushback_wait': case 'pushback': R.push([g.x, CONFIG.gates.pushbackZ], [g.x, D], [85, D]); break;
      default: R.push([85, D]);
    }
    return R;
  },
  update(dt) {
    if (!this.on || !this.group) return; this.t -= dt; if (this.t > 0) return; this.t = 0.15;
    const c = this.geo.attributes.color; if (!c?.array) return;
    this.segs.forEach((sg, i) => { const busy = sg.res.some(r => Traffic.holders.has(r)); const v = busy ? [1, 0.2, 0.2] : [0.1, 0.6, 0.4]; for (let k = 0; k < 2; k++) c.array.set(v, (i * 2 + k) * 3); });
    c.needsUpdate = true;
    const P = this.pgeo.attributes.position, C = this.pgeo.attributes.color; if (!P?.array) return; let n = 0;
    const seg = (ax, az, bx, bz, y, col) => { if (n >= this.MAX) return; P.array.set([ax, y, az, bx, y, bz], n * 6); C.array.set([...col, ...col], n * 6); n++; };
    const poly = (pts, y, col) => { for (let k = 1; k < pts.length; k++) seg(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], y, col); };
    const fromPath = (o) => { const m = o.mesh.position, out = [[m.x, m.z]]; for (let k = o.pathIdx | 0; k < (o.path?.length || 0); k++) out.push([o.path[k].x, o.path[k].z]); return out; };
    for (const p of Sim.planes) if (!p.dead) poly(this.planeRoute(p), Math.max(0.6, p.s.y), [1, 0.55, 0.1]);
    for (const s of Staff.list) if (s.path?.length && s.mesh) poly(fromPath(s), 0.55, Ground.isVehicle?.(s.type) ? [1, 0.85, 0.1] : [0.75, 0.5, 1]);
    for (const p of Sim.passengers) if (!p.dead && p.path?.length && p.mesh) poly(fromPath(p), CONFIG.floorY + 0.25, [0.2, 0.85, 1]);
    this.pgeo.setDrawRange(0, n * 2); P.needsUpdate = true; C.needsUpdate = true;
  },
};


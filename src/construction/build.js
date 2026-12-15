// =============================================================================
// 8. BUILD CONTROLLER — ghost preview, pose élastique, poussière, onde de choc
// =============================================================================
// Annuler (Ctrl/Cmd+Z ou bouton ↶) : les 3 dernières actions de gestion — construire, vendre, déplacer, embaucher, licencier
const Undo = {
  stack: [], MAX: 3, busy: false,
  push(label, undo) { if (this.busy) return; this.stack.push({ label, undo }); if (this.stack.length > this.MAX) this.stack.shift(); UI.refreshUndo?.(); },
  live(it) { while (it && it.movedTo) it = it.movedTo; return it && it.alive !== false && Grid.items.get(it.id) === it ? it : null; },
  run() {
    const a = this.stack.pop(); if (!a) { SoundFX.error(); UI.feed('↶', 'Nothing to undo', 'neutral'); return; }
    this.busy = true; let ok = false; try { ok = a.undo() !== false; } finally { this.busy = false; }
    SoundFX.pop(ok ? 380 : 200); UI.feed('↶', ok ? `Undone: ${a.label}` : `Can't undo: ${a.label}`, ok ? 'info' : 'bad'); UI.refreshUndo?.();
  },
  reset() { this.stack = []; UI.refreshUndo?.(); },
};
/** Repose un élément ailleurs (utilisé par l'annulation d'un déplacement) */
function relocateItem(it, gx, gz, rot) {
  Grid.remove(it.id); Sim.onItemRemoved(it);
  const n = Grid.place(it.type, gx, gz, rot) || Grid.place(it.type, it.gx, it.gz, it.rot); if (!n) return null;
  Object.assign(n, { served: it.served, revenue: it.revenue, noStaff: it.noStaff }); it.movedTo = n;
  const m = Build.meshes.get(it.id); Build.meshes.delete(it.id); if (m) { m.position.copy(itemCenter(n)); m.rotation.y = n.rot * Math.PI / 2; Build.meshes.set(n.id, m); }
  Sim.onGridChanged(); return n;
}

const Build = {
  tool: 'select', rot: 0, hover: { x: -1, z: -1 }, ghostCache: {}, meshes: new Map(), anims: [], fx: [], hoverItem: null,
  init() {
    this.ghostRoot = new THREE.Group(); scene.add(this.ghostRoot);
    this.marker = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, depthWrite: false }));
    this.marker.rotation.x = -Math.PI / 2; this.marker.visible = false; scene.add(this.marker);
    this.furnitureRoot = new THREE.Group(); scene.add(this.furnitureRoot);
  },
  isBuildTool(t = this.tool) { return !!CATALOG[t]?.Buildable; },
  moving: null, selected: null,
  /** Type affiché en fantôme : objet à construire, ou objet en cours de déplacement. */
  /** Rotation utilisée : celle du joueur, ou retournée de 180° si l'accès tombe contre un mur (même empreinte). */
  fitRot(type, x, z) { if (this.checkAt(type, x, z, this.rot).ok) return this.rot; const alt = (this.rot + 2) % 4; return this.checkAt(type, x, z, alt).ok ? alt : this.rot; },
  checkAt(type, x, z, rot) { return Grid.check(type, x, z, rot); },
  ghostType() { return this.tool === 'move' ? (this.moving?.type ?? null) : this.isBuildTool() ? this.tool : null; },
  setTool(t) {
    if (this.moving && t !== 'move') this.cancelMove();
    this.tool = t; SoundFX.pop(520); UI.setTool(t);
    if (this.isBuildTool() || t === 'bulldoze' || t === 'move') setCutaway(true);
    WORLD.gridHelper.visible = this.isBuildTool() || t === 'move';
    this.refreshGhost(); this.setHoverItem(null);
  },
  rotate() { this.rot = (this.rot + 1) % 4; SoundFX.pop(640); this.refreshGhost(); },
  getGhost(type) {
    if (!this.ghostCache[type]) {
      const g = makeFurniture(type);
      g.traverse(o=>{if(o.isMesh){o.material=AirportAssets.localMaterial(o.material);o.material.transparent=true;o.material.opacity=.6;o.castShadow=false;}});
      this.ghostCache[type] = g; this.ghostRoot.add(g);
    }
    return this.ghostCache[type];
  },
  refreshGhost() {
    Object.values(this.ghostCache).forEach(g => g.visible = false); this.marker.visible = false;
    const type = this.ghostType();
    if (!type || !Grid.inBounds(this.hover.x, this.hover.z)) { UI.helperReason(''); return; }
    const rot = this.fitRot(type, this.hover.x, this.hover.z);
    const g = this.getGhost(type), r = this.checkAt(type, this.hover.x, this.hover.z, rot);
    const { w, d } = Grid.dims(CATALOG[type], rot);
    const pos = Grid.footprintCenter(this.hover.x, this.hover.z, w, d);
    const afford = this.moving || Eco.canAfford(CATALOG[type].Cost), ok = r.ok && afford;
    if (r.reason === 'Space occupied') { UI.helperReason(r.reason); return; }   // ne pas superposer le fantôme à un objet existant
    g.visible = true; g.position.copy(pos); g.position.y += 0.05; g.rotation.y = rot * Math.PI / 2;
    g.traverse(o => { if (o.isMesh) { o.material.emissive.setHex(ok ? 0x10b981 : 0xef4444); o.material.emissiveIntensity = 0.55; } });
    if (r.access && Grid.inBounds(r.access.x, r.access.z)) { this.marker.visible = true; this.marker.position.copy(Grid.cellCenter(r.access.x, r.access.z, 0.31)); this.marker.material.color.setHex(ok ? 0x38bdf8 : 0xf87171); }
    UI.helperReason(!r.ok ? r.reason : !afford ? 'Not enough money' : '');
  },
  spawnMesh(item, animate) {
    const m = makeFurniture(item.type); const pos = itemCenter(item);
    m.position.copy(pos); m.rotation.y = item.rot * Math.PI / 2; this.furnitureRoot.add(m); this.meshes.set(item.id, m);
    if (animate) { m.scale.setScalar(0.05); m.position.y = pos.y + 0.9; this.anims.push({ mesh: m, y: pos.y, t: 0, dur: 0.6 }); }
  },
  placeFree(type, gx, gz, rot) { const it = Grid.place(type, gx, gz, rot); if (it) this.spawnMesh(it, false); return it; },
  tryPlace() {
    const type = this.tool, def = CATALOG[type], { x, z } = this.hover;
    if (!Eco.canAfford(def.Cost)) { SoundFX.error(); UI.feed('❌', 'Not enough money!', 'bad'); return; }
    const rot = this.fitRot(type, x, z);
    const r = this.checkAt(type, x, z, rot); if (!r.ok) { SoundFX.error(); UI.feed('🚫', r.reason, 'bad'); return; }
    this.buildNow(type, x, z, rot);
    UI.helperReason(`✅ placed — click again for another, right-click to stop`, true);   // l'outil reste actif
  },
  /** Construction effective (paiement, mesh, recalcul) */
  buildNow(type, x, z, rot, quiet = false) {
    const def = CATALOG[type], it = Grid.place(type, x, z, rot); if (!it) return null;
    Eco.money -= def.Cost; // investissement (hors bilan d'exploitation)
    this.spawnMesh(it, true);
    const pos = itemCenter(it); SoundFX.pop(460); this.juice(pos, 0xffffff); UI.float(pos, '-' + fmt$(def.Cost), 'loss');
    if (!quiet) UI.feed('✨', `${def.FullName} built (-${fmt$(def.Cost)})`, 'neutral');
    Undo.push(`${def.FullName} built`, () => { const cur = Undo.live(it); if (!cur) return false;
      if (UI.inspItem === cur) UI.closeInspect(); Grid.remove(cur.id); const mm = this.meshes.get(cur.id); this.furnitureRoot.remove(mm); this.meshes.delete(cur.id);
      Eco.money += def.Cost; UI.float(itemCenter(cur), '+' + fmt$(def.Cost), 'gain'); Sim.onItemRemoved(cur); Sim.onGridChanged(); });
    Sim.onGridChanged(); this.refreshGhost(); return it;
  },
  tryRemove() {
    const it = Grid.itemAt(this.hover.x, this.hover.z); if (!it) return;
    if (it.fixed) { SoundFX.error(); UI.feed('🚫', `${it.def.FullName} is part of the building`, 'bad'); return; }
    if (UI.inspItem === it) UI.closeInspect();
    Grid.remove(it.id); const m = this.meshes.get(it.id); this.furnitureRoot.remove(m); this.meshes.delete(it.id); this.hoverItem = null;
    const refund = Math.floor(it.def.Cost * CONFIG.economy.refundRatio), pos = itemCenter(it);
    Eco.money += refund; SoundFX.pop(260); this.juice(pos, 0xfca5a5); UI.float(pos, '+' + fmt$(refund), 'gain');
    UI.feed('🚜', `${it.def.FullName} sold (+${fmt$(refund)})`, 'neutral');
    Undo.push(`${it.def.FullName} sold`, () => { if (!Grid.check(it.type, it.gx, it.gz, it.rot).ok) return false;
      const n = Grid.place(it.type, it.gx, it.gz, it.rot); if (!n) return false; Object.assign(n, { served: it.served, revenue: it.revenue }); it.movedTo = n;
      this.spawnMesh(n, true); Eco.money -= refund; UI.float(pos, '-' + fmt$(refund), 'loss'); Sim.onGridChanged(); });
    Sim.onItemRemoved(it); Sim.onGridChanged();
  },
  paint(item, hex) { const m = item && this.meshes.get(item.id); if (m) m.traverse(o => { if (o.isMesh && o.material.emissive) o.material.emissive.setHex(hex); }); },
  setHoverItem(it) {
    if (this.hoverItem === it) return;
    this.paint(this.hoverItem, this.hoverItem && this.hoverItem === this.selected ? 0x0b2a5c : 0x000000); this.hoverItem = it;
    this.paint(it, this.tool === 'move' ? 0x1d4ed8 : 0x991b1b);
  },
  select(it) { if (this.selected && this.selected !== this.hoverItem) this.paint(this.selected, 0); this.selected = it; this.paint(it, it ? 0x0b2a5c : 0); },
  // ---------- déplacement (outil Move) : ramasser puis reposer gratuitement
  pickUp(it) {
    if (!it) return;
    if (it.fixed) { SoundFX.error(); UI.feed('🚫', `${it.def.FullName} is part of the building`, 'bad'); return; }
    if (UI.inspItem === it) UI.closeInspect();
    this.setHoverItem(null); if (this.selected === it) this.select(null);
    Grid.remove(it.id); const m = this.meshes.get(it.id); if (m) m.visible = false;
    Sim.onItemRemoved(it); this.moving = it; this.rot = it.rot; SoundFX.pop(560);
    UI.setTool('move'); this.refreshGhost(); Sim.onGridChanged();
  },
  dropMoving(x, z, restore = false) {
    const old = this.moving; if (!old) return false;
    const gx = restore ? old.gx : x, gz = restore ? old.gz : z, rot = restore ? old.rot : this.fitRot(old.type, x, z);
    if (!restore) { const r = Grid.check(old.type, gx, gz, rot); if (!r.ok) { SoundFX.error(); UI.feed('🚫', r.reason, 'bad'); return false; } }
    const it = Grid.place(old.type, gx, gz, rot);
    const m = this.meshes.get(old.id); this.meshes.delete(old.id); this.moving = null;
    if (!it) { if (m) this.furnitureRoot.remove(m); Eco.money += old.def.Cost; UI.feed('↩️', `${old.def.FullName} refunded`, 'neutral'); Sim.onGridChanged(); return false; }
    Object.assign(it, { served: old.served, revenue: old.revenue, noStaff: old.noStaff }); old.movedTo = it;
    if (!restore) Undo.push(`${it.def.FullName} moved`, () => { const cur = Undo.live(it); if (!cur) return false; return !!relocateItem(cur, old.gx, old.gz, old.rot); });
    if (m) { m.visible = true; m.position.copy(itemCenter(it)); m.rotation.y = it.rot * Math.PI / 2; this.meshes.set(it.id, m); }
    if (!restore) { this.juice(itemCenter(it), 0xbfdbfe); SoundFX.pop(460); UI.feed('✋', `${it.def.FullName} moved`, 'neutral'); }
    Sim.onGridChanged(); UI.setTool(this.tool); this.refreshGhost(); return true;
  },
  cancelMove() { if (this.moving) this.dropMoving(0, 0, true); },
  moveClick() { if (this.moving) this.dropMoving(this.hover.x, this.hover.z); else this.pickUp(Grid.itemAt(this.hover.x, this.hover.z)); },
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
};
Build.init();


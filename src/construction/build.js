// =============================================================================
// 8. BUILD CONTROLLER — ghost preview, pose élastique, poussière, onde de choc
// =============================================================================
// Annuler (Ctrl/Cmd+Z ou bouton ↶) : les 3 dernières actions de gestion — construire, vendre, déplacer, embaucher, licencier
// Le gameplay propose une action annulable par Bus.emit('undoable', libellé, fonction).
const Undo = {
  stack: [], MAX: 3, busy: false,
  push(label, undo) { if (this.busy) return; this.stack.push({ label, undo }); if (this.stack.length > this.MAX) this.stack.shift(); UI.refreshUndo?.(); },
  live(it) { while (it && it.movedTo) it = it.movedTo; return it && it.alive !== false && Grid.items.get(it.id) === it ? it : null; },
  run() {
    const a = this.stack.pop(); if (!a) { Bus.emit('sfx', 'error'); Bus.emit('feed', '↶', 'Nothing to undo', 'neutral'); return; }
    this.busy = true; let ok = false; try { ok = a.undo() !== false; } finally { this.busy = false; }
    Bus.emit('sfx', 'pop', ok ? 380 : 200); Bus.emit('feed', '↶', ok ? `Undone: ${a.label}` : `Can't undo: ${a.label}`, ok ? 'info' : 'bad'); UI.refreshUndo?.();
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
    this.tool = t; Bus.emit('sfx', 'pop', 520); UI.setTool(t);
    if (this.isBuildTool() || t === 'bulldoze' || t === 'move') setCutaway(true);
    WORLD.gridHelper.visible = this.isBuildTool() || t === 'move';
    this.refreshGhost(); this.setHoverItem(null);
  },
  rotate() { this.rot = (this.rot + 1) % 4; Bus.emit('sfx', 'pop', 640); this.refreshGhost(); },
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
  placeFree(type, gx, gz, rot) { const it = Grid.place(type, gx, gz, rot); if (it) Bus.emit('item:placed', it, false); return it; },
  tryPlace() {
    const type = this.tool, def = CATALOG[type], { x, z } = this.hover;
    if (!Eco.canAfford(def.Cost)) { Bus.emit('sfx', 'error'); Bus.emit('feed', '❌', 'Not enough money!', 'bad'); return; }
    const rot = this.fitRot(type, x, z);
    const r = this.checkAt(type, x, z, rot); if (!r.ok) { Bus.emit('sfx', 'error'); Bus.emit('feed', '🚫', r.reason, 'bad'); return; }
    this.buildNow(type, x, z, rot);
    UI.helperReason(`✅ placed — click again for another, right-click to stop`, true);   // l'outil reste actif
  },
  /** Construction effective (paiement, mesh, recalcul) */
  buildNow(type, x, z, rot, quiet = false) {
    const def = CATALOG[type], it = Grid.place(type, x, z, rot); if (!it) return null;
    Eco.money -= def.Cost; // investissement (hors bilan d'exploitation)
    this.spawnMesh(it, true);
    const pos = itemCenter(it); Bus.emit('sfx', 'pop', 460); this.juice(pos, 0xffffff); Bus.emit('float', pos, '-' + fmt$(def.Cost), 'loss');
    if (!quiet) Bus.emit('feed', '✨', `${def.FullName} built (-${fmt$(def.Cost)})`, 'neutral');
    Undo.push(`${def.FullName} built`, () => { const cur = Undo.live(it); if (!cur) return false;
      if (UI.inspItem === cur) UI.closeInspect(); Grid.remove(cur.id); const mm = this.meshes.get(cur.id); this.furnitureRoot.remove(mm); this.meshes.delete(cur.id);
      Eco.money += def.Cost; Bus.emit('float', itemCenter(cur), '+' + fmt$(def.Cost), 'gain'); Sim.onItemRemoved(cur); Sim.onGridChanged(); });
    Sim.onGridChanged(); this.refreshGhost(); return it;
  },
  tryRemove() {
    const it = Grid.itemAt(this.hover.x, this.hover.z); if (!it) return;
    if (it.fixed) { Bus.emit('sfx', 'error'); Bus.emit('feed', '🚫', `${it.def.FullName} is part of the building`, 'bad'); return; }
    if (UI.inspItem === it) UI.closeInspect();
    Grid.remove(it.id); const m = this.meshes.get(it.id); this.furnitureRoot.remove(m); this.meshes.delete(it.id); this.hoverItem = null;
    const refund = Math.floor(it.def.Cost * CONFIG.economy.refundRatio), pos = itemCenter(it);
    Eco.money += refund; Bus.emit('sfx', 'pop', 260); this.juice(pos, 0xfca5a5); Bus.emit('float', pos, '+' + fmt$(refund), 'gain');
    Bus.emit('feed', '🚜', `${it.def.FullName} sold (+${fmt$(refund)})`, 'neutral');
    Undo.push(`${it.def.FullName} sold`, () => { if (!Grid.check(it.type, it.gx, it.gz, it.rot).ok) return false;
      const n = Grid.place(it.type, it.gx, it.gz, it.rot); if (!n) return false; Object.assign(n, { served: it.served, revenue: it.revenue }); it.movedTo = n;
      this.spawnMesh(n, true); Eco.money -= refund; Bus.emit('float', pos, '-' + fmt$(refund), 'loss'); Sim.onGridChanged(); });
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
    if (it.fixed) { Bus.emit('sfx', 'error'); Bus.emit('feed', '🚫', `${it.def.FullName} is part of the building`, 'bad'); return; }
    if (UI.inspItem === it) UI.closeInspect();
    this.setHoverItem(null); if (this.selected === it) this.select(null);
    Grid.remove(it.id); const m = this.meshes.get(it.id); if (m) m.visible = false;
    Sim.onItemRemoved(it); this.moving = it; this.rot = it.rot; Bus.emit('sfx', 'pop', 560);
    UI.setTool('move'); this.refreshGhost(); Sim.onGridChanged();
  },
  dropMoving(x, z, restore = false) {
    const old = this.moving; if (!old) return false;
    const gx = restore ? old.gx : x, gz = restore ? old.gz : z, rot = restore ? old.rot : this.fitRot(old.type, x, z);
    if (!restore) { const r = Grid.check(old.type, gx, gz, rot); if (!r.ok) { Bus.emit('sfx', 'error'); Bus.emit('feed', '🚫', r.reason, 'bad'); return false; } }
    const it = Grid.place(old.type, gx, gz, rot);
    const m = this.meshes.get(old.id); this.meshes.delete(old.id); this.moving = null;
    if (!it) { if (m) this.furnitureRoot.remove(m); Eco.money += old.def.Cost; Bus.emit('feed', '↩️', `${old.def.FullName} refunded`, 'neutral'); Sim.onGridChanged(); return false; }
    Object.assign(it, { served: old.served, revenue: old.revenue, noStaff: old.noStaff }); old.movedTo = it;
    if (!restore) Undo.push(`${it.def.FullName} moved`, () => { const cur = Undo.live(it); if (!cur) return false; return !!relocateItem(cur, old.gx, old.gz, old.rot); });
    if (m) { m.visible = true; m.position.copy(itemCenter(it)); m.rotation.y = it.rot * Math.PI / 2; this.meshes.set(it.id, m); }
    if (!restore) { this.juice(itemCenter(it), 0xbfdbfe); Bus.emit('sfx', 'pop', 460); Bus.emit('feed', '✋', `${it.def.FullName} moved`, 'neutral'); }
    Sim.onGridChanged(); UI.setTool(this.tool); this.refreshGhost(); return true;
  },
  cancelMove() { if (this.moving) this.dropMoving(0, 0, true); },
  moveClick() { if (this.moving) this.dropMoving(this.hover.x, this.hover.z); else this.pickUp(Grid.itemAt(this.hover.x, this.hover.z)); },
};
Build.init();
Bus.on('undoable', (label, undo) => Undo.push(label, undo));
Bus.on('item:placed', (it, animate) => Build.spawnMesh(it, animate));
Bus.on('items:clear', () => {
  for (const it of Grid.items.values()) { const m = Build.meshes.get(it.id); if (m) Build.furnitureRoot.remove(m); UI.bubbles.release(it.sbubble); }
  Undo.reset(); Build.meshes.clear(); Build.hoverItem = null; Build.anims = [];
});


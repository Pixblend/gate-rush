// =============================================================================
// 13. INPUT, CAMÉRA, CUTAWAY
// =============================================================================
function setCutaway(open) {
  if (State.cutaway === open) return; State.cutaway = open; Scenario.view.cutaway = open; SoundFX.whoosh(open);
  UI.$('cam-terminal').classList.toggle('on', open);
}
function setOfficeOpen(open) { if (State.officeOpen === open) return; State.officeOpen = open; SoundFX.whoosh(open); UI.$('cam-office').classList.toggle('on', open); }
function setSpeed(s) { State.speed = s; SoundFX.pop(480); document.querySelectorAll('.sp[data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === s)); }
const CAM_PRESETS = {
  global: { pos: V3(-52, 104, 98), target: V3(2, 0, -6), roof: false },
  tarmac: { pos: V3(-29.6, 15.65, -36.4), target: V3(1.3, 2.22, -9.6), roof: false },
  parking: { pos: V3(6, 24, 36), target: V3(22, 0, 7), roof: false },
  interior: { pos: V3(-13, 16, 25), target: V3(.4, 1, 2.1), roof: true },
  office: { pos: V3(-36, 15, 25), target: V3(-20.2, 1.6, 8.7), roof: false },
  warehouse: { pos: V3(-52, 15, 2), target: V3(-40, 1.2, -9), roof: false },
};
let camTween = null, camFollow = null;
/** Rapprochement lent de la caméra sur un bâtiment ou un agent (garde l'angle de vue courant). obj = suivi d'un agent mobile. */
function camFocus(target, dist = 22, obj = null) {
  if (State.menu) return;
  const dir = camera.position.clone().sub(controls.target).normalize(), d = Math.min(dist, camera.position.distanceTo(controls.target));
  camFollow = null;
  camTween = { sp: camera.position.clone(), ep: target.clone().add(dir.clone().multiplyScalar(d)), st: controls.target.clone(), et: target.clone(), t: 0, speed: 0.75, obj, off: dir.multiplyScalar(d), smooth: true };
}
controls.addEventListener('start', () => { camFollow = null; camTween = null; });   // l'utilisateur reprend la main
function cameraPreset(name) {
  const p = CAM_PRESETS[name]; if (!p) return; camFollow = null; const selector = document.getElementById('oc-view'); if (selector) selector.value = name; SoundFX.pop(540);
  if (name === 'interior' && State.cutaway && !camTween && controls.target.distanceTo(p.target)<0.2) { setCutaway(false); return; }   // 2e clic sur « Terminal » = refermer le toit
  if (name === 'office' && State.officeOpen && !camTween) { setOfficeOpen(false); UI.closeInspect(); return; }
  setCutaway(p.roof); setOfficeOpen(name === 'office'); if (name === 'office') UI.inspectOffice();
  camTween = { sp: camera.position.clone(), ep: p.pos.clone(), st: controls.target.clone(), et: p.target.clone(), t: 0 };
}

const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2(), floorPlane = new THREE.Plane(V3(0, 1, 0), -CONFIG.floorY);
let downPos = { x: 0, y: 0 };
renderer.domElement.addEventListener('pointermove', e => {
  pointer.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera); const hit = V3(0, 0, 0);
  if (raycaster.ray.intersectPlane(floorPlane, hit)) {
    const c = Grid.worldToCell(hit);
    if (c.x !== Build.hover.x || c.z !== Build.hover.z) { Build.hover = c; Build.refreshGhost(); }
    if (Build.tool === 'bulldoze' || (Build.tool === 'move' && !Build.moving)) Build.setHoverItem(Grid.itemAt(c.x, c.z));
  }
});
renderer.domElement.addEventListener('pointerdown', e => { downPos = { x: e.clientX, y: e.clientY }; SoundFX.ensure(); });
renderer.domElement.addEventListener('pointerup', e => {
  const click = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) <= 6;
  if (e.button === 2) { if (click && Build.tool !== 'select') { Build.setTool('select'); SoundFX.pop(360); } else if (click) UI.closeInspect(); return; }   // clic droit = annuler
  if (e.button !== 0 || !click) return;
  raycaster.setFromCamera(pointer, camera);
  if (Events.handleClick(raycaster)) return;
  if (Build.tool === 'select') {
    const paxM = Sim.passengers.filter(p => p.mesh && !p.dead && (State.cutaway || !p.inside)).map(p => p.mesh);   // passagers : fiche personnalité
    const hitP = paxM.length && raycaster.intersectObjects(paxM, true)[0];
    if (hitP) { let o = hitP.object; while (o && !o.userData.pax) o = o.parent; if (o) { StoryUI.inspectPax(o.userData.pax); camFocus(o.position, 11, o); return; } }
    const vis = Staff.list.filter(s => s.type === 'staff_manager' ? State.officeOpen : Ground.TYPES.has(s.type) || s.type === 'staff_controller' ? true : State.cutaway).map(s => s.mesh);
    const hitS = vis.length && raycaster.intersectObjects(vis, true)[0];
    if (hitS) { let o = hitS.object; while (o && !o.userData.staff) o = o.parent; if (o) { UI.inspectStaff(o.userData.staff); camFocus(o.position, 15, o); return; } }
    if (raycaster.intersectObject(WORLD.tower, true).length) { UI.inspectTowerBuilding(); camFocus(V3(20.6, 7.3, -3.0), 24); return; }
    if (raycaster.intersectObject(WORLD.warehouse, true).length) { State.warehouseOpen = true; SoundFX.whoosh(true); UI.inspectWarehouse(); camFocus(V3(-40, 1.2, -9), 20); return; }
    if (raycaster.intersectObject(WORLD.office, true).length) { if (!State.officeOpen) setOfficeOpen(true); UI.inspectOffice(); camFocus(V3(-20.2, 1.4, 8.7), 20); return; }
    if (raycaster.intersectObject(WORLD.bagDrop, true).length) { UI.inspectBagDrop(); camFocus(V3(-18.5, 1.0, -0.45), 18); return; }
    if (!State.cutaway && raycaster.intersectObjects(WORLD.roof.children, true).length) { setCutaway(true); return; }
    const it = State.cutaway ? Grid.itemAt(Build.hover.x, Build.hover.z) : null;
    if (it) UI.inspect(it); else UI.closeInspect();
    return;
  }
  if (Build.tool === 'move') Build.moveClick();
  else if (Build.tool === 'bulldoze') Build.tryRemove(); else Build.tryPlace();
});
renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (State.menu || e.target.closest?.('select, input')) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); Undo.run(); }
  else if (k === 'r') Build.rotate();
  else if (k === 'c') UI.toggleContracts();
  else if (k === 'escape') { UI.toggleContracts(false); UI.toggleTower(false); if (UI.rpOpen) UI.closeReport(); if (Build.tool === 'select') UI.closeInspect(); Build.setTool('select'); }
  else if (k === ' ') { e.preventDefault(); setSpeed(State.speed ? 0 : 1); }
  else if (k === 't') setCutaway(!State.cutaway);
  else if (k === 'n') toggleNight();
  else if (k === 'b') TrafficOverlay.toggle();
  else if (k === 'm') UI.toggleMusic();
  else if (['1', '2', '3'].includes(k)) setSpeed(+k);
});


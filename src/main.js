// =============================================================================
// 14. DÉMARRAGE ET BOUCLE PRINCIPALE
// =============================================================================
Events.init();   // vues des modes (pluie et nuages de l'orage…)
UI.init();
Scenario.start('standard');   // décor vivant derrière le menu principal
AirportAssets.instanceFixed(WORLD.root);
try { WORLD.batchStats = staticBatch(WORLD.root, WORLD); } catch (e) { console.warn('static batch skipped', e); }
Prefs.init(); Menu.init();
try { OC.init(); } catch (e) { console.error('OC layout', e); }
const GAME_VERSION='0.12.1';
scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach(m => { if (m.isMeshStandardMaterial && m.metalness < 0.3 && !m.transparent && m.envMapIntensity === 1) m.envMapIntensity = 0.5; }); });
/*__COLLECTION_JS__*/
window.GateRush = { version: GAME_VERSION, Bus, SimRNG, Story, Personas, Crises, Gazette, StoryUI, Clock, LAYOUT, Tower, Views, Environment, AirportAssets, CollectionView, Sandbox, SaveGame, Undo, Traffic, TrafficOverlay, Prefs, Menu, Contracts, Music, SoundFX, CONFIG, CATALOG, SCENARIOS, Grid, Sim, Eco, Combo, Events, Scenario, Staff, Build, UI, WORLD, State, toggleNight, swapModel, scene, camera, controls, OC, PERF, renderer, composer };

let last = performance.now(), hudT = 0, fpsN = 0, fpsT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (PERF.fpsCap && now - PERF.lastDraw < 1000 / PERF.fpsCap - 2) return; PERF.lastDraw = now;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (CollectionView.active) { CollectionView.draw(); return; }
  if (Sandbox.active) { Sandbox.frame(dt, now); return; }   // bac à sable : sa propre scène, le jeu ne tourne pas
  if (camTween) {
    camTween.t = Math.min(1, camTween.t + dt * (camTween.speed || 2.4)); const e = camTween.smooth ? easeInOut(camTween.t) : 1 - Math.pow(1 - camTween.t, 3);
    if (camTween.obj) { camTween.obj.getWorldPosition(camTween.et); camTween.et.y = 0.6; camTween.ep.copy(camTween.et).add(camTween.off); }   // cible mobile
    camera.position.lerpVectors(camTween.sp, camTween.ep, e); controls.target.lerpVectors(camTween.st, camTween.et, e);
    if (camTween.t >= 1) { if (camTween.obj) camFollow = { obj: camTween.obj, last: camTween.et.clone() }; camTween = null; }
  } else if (camFollow) {   // suivi doux d'un véhicule / employé tant que l'utilisateur ne bouge pas la caméra
    const p = camFollow.obj.getWorldPosition(V3(0, 0, 0)); p.y = 0.6; const dl = p.clone().sub(camFollow.last);
    if (!camFollow.obj.parent || dl.length() > 8) camFollow = null; else { camera.position.add(dl); controls.target.add(dl); camFollow.last.copy(p); }
  }
  if (State.menu && !camTween) {   // menu principal : lent survol de l'île
    const off = camera.position.clone().sub(controls.target), a = dt * 0.06, c = Math.cos(a), sn = Math.sin(a); const x = off.x * c + off.z * sn; off.z = -off.x * sn + off.z * c; off.x = x; camera.position.copy(controls.target).add(off);
  }
  controls.update();
  TrafficOverlay.update(dt); SaveGame.tick(dt);
  fpsN++; fpsT += dt; if (fpsT >= 0.5) { if (Prefs.data.fps) UI.$('fps').textContent = Math.round(fpsN / fpsT) + ' fps'; fpsN = 0; fpsT = 0; }
  const running = State.speed > 0 && !Sim.halted;
  const sdt = running ? dt * State.speed : 0;
  if (running) {   // règles : pas fixes (core/clock.js) ; décor animé : à chaque image
    Clock.advance(dt, State.speed, h => { if (Sim.halted) return; Views.snapshot(); Sim.update(h); Events.update(h); Scenario.update(h); Story.update(h); });
    WORLD.update(sdt);
  }
  Views.update(sdt, Clock.alpha);   // corps des agents → meshes (interpolés entre deux pas), animations et bulles
  Events.updateView(dt, running); Environment.update(dt);   // pluie, éclairs, puis lumière jour / orage / nuit
  // Preserve visibility when the overview camera backs away from the island.
  scene.fog.density *= Math.min(1, 38 / Math.max(1,camera.position.distanceTo(controls.target)));
  Build.update(dt);
  State.roof = lerp(State.roof, State.cutaway ? 1 : 0, Math.min(1, dt * 8));
  WORLD.roof.position.y = 2.9 + State.roof * 6.5; WORLD.roof.scale.setScalar(1 - State.roof * 0.12); WORLD.roof.visible = State.roof < 0.96;
  WORLD.awning.visible = WORLD.roof.visible;
  State.officeRoof = lerp(State.officeRoof, State.officeOpen ? 1 : 0, Math.min(1, dt * 8));
  WORLD.officeTop.position.y = State.officeRoof * 6; WORLD.officeTop.visible = State.officeRoof < 0.96;
  hudT -= dt; if (hudT <= 0) { hudT = 0.2; UI.refresh(); Scenario.tutorialCheck(); OC.update(); StoryUI.refresh(); }
  tiltPass.uniforms.uMax.value = 7 * clamp((camera.position.distanceTo(controls.target) - 10) / 31, 0.32, 1);
  if (!bloomPass.enabled && !State.tilt) renderer.render(scene, camera); else composer.render();
  PERF.sample(now);
}
requestAnimationFrame(frame);
document.getElementById('boot').style.display = 'none';

// =============================================================================
// ANIMATION — personnel : marche, outils, bâtons de placeur, sacs du tracteur, bulles.
//     Lit l'état (s.body, s.state, s.job…), ne change aucune règle. Appelé par render/views.js
//     après la copie du corps vers le mesh. UE5 : AnimBlueprint + widget de bulle.
// =============================================================================
Object.assign(Staff, {
  draw(s, dt) {
    if (Ground.TYPES.has(s.type)) return this.drawGround(s, dt);
    const m = s.mesh, model = m.children[0];
    if (s.type === 'staff_controller' || s.type === 'staff_manager') {   // orientation et hauteur viennent du corps (tour, bureau)
      if (s.type === 'staff_manager') model.position.y = Math.abs(Math.sin(s.walkPhase * 3)) * 0.03;
      const sel = UI.inspItem?.staff === s; UI.bubbles.place(s.bubble, m.position, 1.9, sel ? `⭐ ${s.name}` : '', sel, 'vip'); return;
    }
    m.rotation.y = lerpAngle(m.rotation.y, s.yawT, Math.min(1, dt * 10));   // lissage propre à la vue
    const legL = model.getObjectByName('legL'), legR = model.getObjectByName('legR');
    if (s.moving && s.pathIdx < s.path.length) {
      s.walkPhase += dt * 12; m.position.y = CONFIG.floorY + Math.abs(Math.sin(s.walkPhase)) * 0.1;
      legL.rotation.x = Math.sin(s.walkPhase) * 0.55; legR.rotation.x = -Math.sin(s.walkPhase) * 0.55;
    } else { m.position.y = CONFIG.floorY; legL.rotation.x = legR.rotation.x = 0; }
    const tool = model.getObjectByName('tool');
    if (tool) { s.walkPhase += s.state === 'working' ? dt * 10 : 0; tool.rotation.z = s.state === 'working' ? -0.15 + Math.sin(s.walkPhase) * 0.45 : -0.15; }
    const sel = UI.inspItem?.staff === s, txt = sel ? `⭐ ${s.name}` : s.state === 'working' ? '🧽' : s.morale < CONFIG.hr.quitAt + 8 ? '😤' : '';
    UI.bubbles.place(s.bubble, m.position, 1.9, txt, (State.cutaway || sel) && !!txt, sel ? 'vip' : s.morale < CONFIG.hr.quitAt + 8 ? 'warn' : '');
  },
  drawGround(s, dt) {
    const m = s.mesh, vehicle = Ground.isVehicle(s.type);
    if (s.type === 'staff_baggage') for (let k = 0; k < 6; k++) { const b = m.getObjectByName('bag' + k); if (b) b.visible = k < (s.bagsShown || 0); }
    if (s.type === 'staff_marshal') {   // bâtons qui s'agitent pendant le guidage
      const on = s.state === 'working' && s.job?.kind === 'marshal', k = on ? Math.sin(Sim.time * 7) * 0.6 : null;
      const wl = m.getObjectByName('wandL'), wr = m.getObjectByName('wandR');
      if (on) { if (wl) wl.rotation.z = -0.5 - k; if (wr) wr.rotation.z = 0.5 + k; }
    }
    if (!vehicle) {   // marche des personnages
      const g = m.children[0], legL = g.getObjectByName('legL'), legR = g.getObjectByName('legR');
      if (s.moving && (s.state === 'to_task' || s.state === 'to_closet')) { s.walkPhase += dt * 12; legL.rotation.x = Math.sin(s.walkPhase) * 0.55; legR.rotation.x = -Math.sin(s.walkPhase) * 0.55; m.position.y = 0.25 + Math.abs(Math.sin(s.walkPhase)) * 0.08; }
      else { legL.rotation.x = legR.rotation.x = 0; m.position.y = 0.25; }
    }
    const sel = UI.inspItem?.staff === s;
    UI.bubbles.place(s.bubble, m.position, vehicle ? 1.8 : 1.9, sel ? `⭐ ${s.name}` : s.morale < CONFIG.hr.quitAt + 8 ? '😤' : '', sel || s.morale < CONFIG.hr.quitAt + 8, sel ? 'vip' : 'warn');
  },
});

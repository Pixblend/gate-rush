// =============================================================================
// ANIMATION — personnel : marche, outils, bâtons de placeur. Lit l'état, ne change aucune règle.
// =============================================================================
Object.assign(Staff, {
  draw(s, dt) {
    const m = s.mesh, model = m.children[0];
    m.rotation.y = lerpAngle(m.rotation.y, s.yawT, Math.min(1, dt * 10));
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
});

// =============================================================================
// ANIMATION — passagers : marche, orientation, bulles d'état et bulles de BD (pensées)
//     Lit l'état du passager, ne change aucune règle de jeu. UE5 : AnimBlueprint + widget.
// =============================================================================
class SimPassengerAnim {
  drawPassenger(p, dt) {
    const m = p.mesh, model = m.children[0];
    if (p.state !== 'abducted') {
      m.rotation.y = lerpAngle(m.rotation.y, p.yawT, Math.min(1, dt * 10));
      let base = p.state === 'service' && p.targetItem?.type === 'bench' && p.pathIdx >= p.path.length ? CONFIG.floorY + 0.14 : p.inside ? CONFIG.floorY : CONFIG.groundY;
      if (p.state === 'boarding' && p.bridge) { const b = p.bridge; base = lerp(CONFIG.floorY, CONFIG.plane.doorY, clamp((b.z0 - m.position.z) / (b.z0 - b.doorZ), 0, 1)); }
      if (p.moving && p.pathIdx < (p.path?.length ?? 0)) {
        p.walkPhase += dt * (p.panic ? 20 : 13);
        m.position.y = base + Math.abs(Math.sin(p.walkPhase)) * 0.12;
        model.getObjectByName('legL').rotation.x = Math.sin(p.walkPhase) * 0.6; model.getObjectByName('legR').rotation.x = -Math.sin(p.walkPhase) * 0.6; model.getObjectByName('armL').rotation.x = -Math.sin(p.walkPhase) * 0.5;
      } else { m.position.y = base; model.getObjectByName('legL').rotation.x = 0; model.getObjectByName('legR').rotation.x = 0; }
    }
    // Bulles façon Sims
    let html = '', show = State.cutaway;
    const ico = p.targetItem?.def.Icon ?? '';
    switch (p.state) {
      case 'to_service': html = ico; break;
      case 'queued': html = `⏳${ico}`; show = true; break;
      case 'service': html = p.targetItem?.type === 'bench' ? '💤' : `${ico}✨`; break;
      case 'wait_service': html = `😤 ${CATALOG_ROWS.find(r => r.NeedType === p.waitNeed)?.Icon ?? ''}?`; show = true; break;
      case 'to_gate': case 'at_gate': html = p.sat < 40 ? '😠' : `✈️G${(p.flight?.gate.idx ?? 0) + 1}`; break;
      case 'boarding': html = '🎫'; break;
      case 'leaving': html = p.leaveEmoji; show = true; break;
      case 'abducted': html = '😵'; show = true; break;
    }
    if (p.panic) { html = '😱'; show = true; }
    const pb = p.persona?.bubble;   // pensée récente (personnalité) : bulle de BD avec la phrase, si le passager est visible
    let cls = p.vip ? 'vip' : p.panic ? 'warn' : '';
    if (pb && Sim.time < pb.until && p.state !== 'leaving' && (State.cutaway || !p.inside)) { html = `<b>${pb.text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</b>`; show = true; cls = 'say' + (pb.shout ? ' shout' : ''); }
    if (p.lostKid) { html = '🎈'; show = true; cls = ''; }   // crise « enfant perdu » : le ballon rouge trahit sa cachette
    if (UI.inspItem?.pax === p && p.persona && !cls.startsWith('say')) { html = `⭐ ${p.persona.first}`; show = true; }
    if (p.vip && html && !cls.startsWith('say')) html = '👑' + html;
    UI.bubbles.place(p.bubble, m.position, 1.95, html, show && !!html, cls);
  }
}
mixin(SimulationEngine, SimPassengerAnim);

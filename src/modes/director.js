// =============================================================================
// 10. DIRECTEUR DES MODES — chaque mode de jeu est un module à part (src/modes/<mode>.js)
//     qui s'enregistre ici avec Events.register({...}). scenarios.json choisit le mode
//     (colonne EventType) et ses vagues (Waves[].Type → le module qui déclare ce type).
//     Un module = des RÈGLES (état + update avec le temps de simulation, aucun mesh) et,
//     à part, une VUE (meshes, bulles, clic) qui ne change aucune règle.
//     Créer un mode : copier un module existant, l'ajouter à template.html, ajouter une
//     ligne dans scenarios.json. Voir ARCHITECTURE.md §0.
// =============================================================================
const Events = {
  modules: new Map(), waveOwners: new Map(), type: 'none', active: null,
  register(mod) {
    this.modules.set(mod.name, mod); for (const w of mod.waves || []) this.waveOwners.set(w, mod);
    for (const [kind, view] of Object.entries(mod.views || {})) Views.kinds[kind] = view;   // vues des entités du mode
    return mod;
  },
  /** Nouvelle partie : chaque module se vide, puis le mode du scénario démarre. */
  reset(type) {
    for (const m of this.modules.values()) m.reset?.();
    this.type = type; this.active = this.modules.get(type) || null; this.active?.start?.();
  },
  trigger(w) { this.waveOwners.get(w.Type)?.onWave(w); },
  update(dt) { for (const m of this.modules.values()) m.update?.(dt); },          // règles, temps de simulation
  alerts(A) { for (const m of this.modules.values()) m.alerts?.(A); },
  // ---- présentation
  init() { for (const m of this.modules.values()) m.view?.init?.(); },
  updateView(dt, simRunning) { for (const m of this.modules.values()) m.view?.update?.(dt, simRunning); },
  handleClick(raycaster) { for (const m of this.modules.values()) if (m.view?.click?.(raycaster)) return true; return false; },
  // ---- accès historiques (UI, alertes, tests)
  get zombies() { return this.modules.get('zombies')?.list ?? []; },
  get ufo() { return this.modules.get('ufo')?.ufo ?? null; },
  get storm() { return this.modules.get('storm')?.state ?? { w: 0 }; },
};

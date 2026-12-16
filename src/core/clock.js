// =============================================================================
// 0c. HORLOGE À PAS FIXE — la simulation avance par pas de STEP secondes, quel que soit
//     le nombre d'images par seconde et la vitesse (×1, ×2, ×3). Mêmes pas + même graine
//     = même partie, sur n'importe quelle machine (prérequis du jeu en ligne).
//     L'affichage interpole entre les deux derniers pas avec alpha (render/views.js).
//     UE5 : fixed tick d'un UTickableWorldSubsystem.
// =============================================================================
const Clock = {
  STEP: 1 / 20, MAX_STEPS: 12, acc: 0, alpha: 1, steps: 0,
  /** Ajoute dt × vitesse et lance autant de pas que nécessaire. Retourne le nombre de pas. */
  advance(dt, speed, step) {
    this.acc += dt * speed; let n = 0;
    while (this.acc >= this.STEP - 1e-9 && n < this.MAX_STEPS) { step(this.STEP); this.acc -= this.STEP; n++; this.steps++; }
    if (n === this.MAX_STEPS) this.acc = 0;   // machine trop lente : on ralentit plutôt que d'accumuler du retard
    this.alpha = Math.min(1, Math.max(0, this.acc / this.STEP)); return n;
  },
  reset() { this.acc = 0; this.alpha = 1; },
};

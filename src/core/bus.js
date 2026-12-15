// =============================================================================
// 0b. EVENT BUS — la simulation annonce, la présentation (UI, son, VFX) écoute
//     Le gameplay n'appelle jamais UI.* ni SoundFX.* directement : il émet un événement.
//     Événements actuels (mêmes arguments que la méthode UI du même nom) :
//       feed, banner, float, combo, shake, refreshStaff, refreshLocks, openModal,
//       showTutorial, tutorialProgress, timer, setScenario, openEnd, closeModals
//       sfx (nom du son, ...arguments) → SoundFX[nom]
//     Sans abonné (serveur, tests Node), un événement est simplement ignoré.
//     UE5 : delegates multicast / UGameplayMessageSubsystem.
// =============================================================================
const Bus = {
  handlers: new Map(),
  on(type, fn) { if (!this.handlers.has(type)) this.handlers.set(type, []); this.handlers.get(type).push(fn); return () => this.off(type, fn); },
  off(type, fn) { const h = this.handlers.get(type); if (h) h.splice(h.indexOf(fn) >>> 0, 1); },
  emit(type, ...args) { const h = this.handlers.get(type); if (h) for (const fn of h) fn(...args); },
};

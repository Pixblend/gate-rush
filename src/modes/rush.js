// =============================================================================
// MODE RUSH — vagues d'heures de pointe : vols express et afflux de voitures.
//     Données : scenarios.json, vagues 'RushHour' (EventType 'none' : pas d'entité propre).
// =============================================================================
Events.register({
  name: 'rush', waves: ['RushHour'],
  onWave() {
    Sim.rushT = 22; const g = Sim.gates.find(g => !g.flight); if (g) Sim.createFlight(g, 'express');
    Bus.emit('banner', '⚡ RUSH HOUR', `A wave of cars is coming — open more desks!`, 2600); Bus.emit('sfx', 'chime', 2);
  },
});

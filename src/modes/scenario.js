// =============================================================================
// 11. SCENARIO MANAGER — objectifs, chrono, vagues, victoire/défaite
// =============================================================================
const Scenario = {
  view: { cutaway: false },   // gestes d'interface utiles au tutoriel (mis à jour par l'interface)
  def: null, elapsed: 0, waves: [], ended: false, objectives: [], checkT: 0,
  step: 0,
  start(name) {
    this.def = SCENARIOS[name]; this.elapsed = 0; this.ended = false; this.checkT = 0; this.step = 0;
    this.waves = [...this.def.Waves].sort((a, b) => a.AtSec - b.AtSec);
    Sim.reset(this.def); Events.reset(this.def.EventType);
    const d = this.def, S = () => Sim.stats, o = [];
    if (d.ObjPassengers) o.push({ label: 'Passengers boarded', target: d.ObjPassengers, get: () => S().boarded });
    if (d.ObjExpressOnTime) o.push({ label: 'On-time Express', target: d.ObjExpressOnTime, get: () => S().expressOnTime });
    if (d.ObjEvacuated) o.push({ label: 'Passengers evacuated', target: d.ObjEvacuated, get: () => S().evacuated });
    if (d.ObjComforted) o.push({ label: 'Passengers comforted', target: d.ObjComforted, get: () => S().comforted });
    if (d.ObjUfoRepelled) o.push({ label: 'Saucers repelled', target: d.ObjUfoRepelled, get: () => S().ufoRepelled });
    if (d.ObjMoney) o.push({ label: 'Cash', target: d.ObjMoney, get: () => Eco.money, fmt: fmt$ });
    if (d.ObjMinSatisfaction) o.push({ label: 'Satisfaction', target: d.ObjMinSatisfaction, get: () => Sim.satisfaction, fmt: v => Math.round(v) + '%' });
    if (d.Steps?.length) o.unshift({ label: 'Steps done', target: d.Steps.length, get: () => this.step });
    this.objectives = o;
    Bus.emit('showTutorial');
    Bus.emit('setScenario', d); Bus.emit('closeModals');
    Bus.emit('banner', `${d.Icon} ${d.Label}`, d.Description, 2200); Bus.emit('sfx', 'whoosh', true);
    Bus.emit('feed', d.Icon, `Scenario: ${d.Label}`, 'info');
  },
  /** Vérifie l'objectif de l'étape de tutoriel en cours (appelé par l'UI toutes les 0,2 s, même en pause). */
  tutorialCheck() {
    const st = this.def?.Steps?.[this.step]; if (!st || this.ended) return;
    let v = 0;
    if (st.GoalType === 'cutaway') v = this.view.cutaway ? 1 : 0;   // geste d'interface signalé par la vue
    else if (st.GoalType === 'build') v = [...Grid.items.values()].filter(i => i.type === st.GoalItem).length;
    else if (st.GoalType === 'boarded') v = Sim.stats.boarded;
    else if (st.GoalType === 'combo') v = Combo.best;
    else if (st.GoalType === 'hire') v = Staff.count(st.GoalItem);
    else if (st.GoalType === 'staffed') v = [...Grid.items.values()].filter(i => i.type === st.GoalItem && Staff.isStaffed(i)).length;
    Bus.emit('tutorialProgress', v, st.GoalCount);
    if (v >= st.GoalCount) {
      this.step++; Bus.emit('sfx', 'chime', 2);
      Bus.emit('feed', '✅', `Step complete: ${st.Title}`, 'good');
      Bus.emit('showTutorial');
    }
  },
  allMet() { return this.objectives.every(o => o.get() >= o.target); },
  update(dt) {
    if (this.ended) return;
    this.elapsed += dt;
    while (this.waves.length && this.elapsed >= this.waves[0].AtSec) Events.trigger(this.waves.shift());
    this.checkT -= dt; if (this.checkT > 0) return; this.checkT = 0.5;
    if (this.allMet()) this.end(true);
    else if (this.def.DurationSec > 0 && this.elapsed >= this.def.DurationSec) this.end(false);
  },
  end(win) {
    this.ended = true; Sim.halted = true; Bus.emit('sfx', 'fanfare', win);
    if (win && this.def.Name === 'tutorial') Bus.emit('tutorialWon');   // l'interface débloque les modes
    const s = Sim.stats;
    Bus.emit('openEnd', win, this.def, [
      ['✈️ Flights operated', s.flights], ['🧳 Boarded', s.boarded], ['😡 Missed', s.missed], ['👻 Lost', s.lost],
      ['⚡ On-time Express', s.expressOnTime], ['😊 Satisfaction', Math.round(Sim.satisfaction) + '%'], ['💰 Cash', fmt$(Eco.money)], ['📈 Net result', fmt$(Eco.net)],
    ]);
  },
  continueFree() { this.ended = true; this.waves = []; Sim.halted = false; Bus.emit('closeModals'); Bus.emit('timer', '∞', false); },
  get remaining() { return this.def.DurationSec > 0 ? Math.max(0, this.def.DurationSec - this.elapsed) : null; },
};


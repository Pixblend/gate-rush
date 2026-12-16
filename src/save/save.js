// Format v2 : v1 + graine et état du hasard de la simulation (seed, rng).
// Un fichier v1 (localStorage 'gateRush.save.v1' ou export .json) est migré à la lecture :
// la partie reprend avec une graine neuve. tests/save-v2.json est la fixture v2.
const SaveGame = {
  KEY: 'gateRush.save.v2', OLD_KEYS: ['gateRush.save.v1'], VERSION: 2, t: 0,
  MIGRATIONS: {
    1: d => ({ ...d, v: 2, seed: null, rng: null }),   // v1 → v2 : pas de graine enregistrée
  },
  migrate(d) {
    if (!d || typeof d.v !== 'number') throw new Error('Incompatible save file');
    while (d.v < this.VERSION) { const m = this.MIGRATIONS[d.v]; if (!m) throw new Error(`No migration from save v${d.v}`); d = m(d); }
    if (d.v !== this.VERSION) throw new Error(`Save v${d.v} is newer than this game`);
    return d;
  },
  serialize() {
    const S = Sim;
    return { v: this.VERSION, savedAt: Date.now(), seed: Sim.seed, rng: SimRNG.s, scenario: Scenario.def.Name, label: Scenario.def.Label, elapsed: Scenario.elapsed, step: Scenario.step, unlocked: State.unlocked, night: State.night,
      sim: { time: S.time, clockMin: S.clockMin, day: S.day, satEMA: S.satEMA, satisfaction: S.satisfaction, flightCounter: S.flightCounter, lastHour: S.lastHour, stats: { ...S.stats } },
      eco: { money: Eco.money, start: Eco.start, ledger: { ...Eco.ledger }, history: Eco.history.slice(-120), hourN: Eco.hourN, lastHourNet: Eco.lastHourNet, hourIncome: Eco.hourIncome },
      contracts: Contracts.list.map(c => ({ n: c.a.Name, planes: c.planes, rel: c.rel, flights: c.flights, late: c.late, cancelled: c.cancelled })),
      items: [...Grid.items.values()].filter(i => !i.fixed).map(i => ({ type: i.type, gx: i.gx, gz: i.gz, rot: i.rot, served: i.served || 0, revenue: i.revenue || 0, noStaff: !!i.noStaff })),
      staff: Staff.list.map(x => ({ type: x.type, name: x.name, skill: x.skill, morale: x.morale, wageMult: x.wageMult, hiredDay: x.hiredDay, tasks: x.tasks, trained: x.trained })),
      cam: { p: camera.position.toArray(), t: controls.target.toArray() } };
  },
  restore(d) {
    d = this.migrate(d); if (!SCENARIOS[d.scenario]) throw new Error('Incompatible save file');
    Menu.started = true; State.unlocked = d.unlocked; Menu.close();
    Scenario.start(d.scenario); Scenario.elapsed = d.elapsed || 0; Scenario.step = d.step || 0;
    // terminal : on remplace l'aménagement de départ par celui de la sauvegarde
    for (const it of [...Grid.items.values()]) if (!it.fixed) { Grid.remove(it.id); const m = Build.meshes.get(it.id); if (m) Build.furnitureRoot.remove(m); Build.meshes.delete(it.id); UI.bubbles.release(it.sbubble); }
    for (const r of d.items) { const it = Build.placeFree(r.type, r.gx, r.gz, r.rot); if (it) Object.assign(it, { served: r.served, revenue: r.revenue, noStaff: r.noStaff }); }
    // personnel
    Staff.list.forEach(x => Staff.dispose(x)); Staff.list = [];
    for (const r of d.staff) { if (!CATALOG[r.type]) continue; const x = Staff.spawn(r.type); Object.assign(x, { name: r.name, skill: r.skill, morale: r.morale, wageMult: r.wageMult, hiredDay: r.hiredDay, tasks: r.tasks, trained: r.trained, hiredAt: 0 }); }
    Staff.reassign(true);
    Object.assign(Eco, d.eco); Eco.ledger = { ...Eco.ledger, ...d.eco.ledger };
    for (const r of d.contracts) { const c = Contracts.get(r.n); if (c) Object.assign(c, { planes: r.planes, rel: r.rel, flights: r.flights, late: r.late, cancelled: r.cancelled }); }
    Object.assign(Sim, d.sim); Sim.stats = { ...Sim.stats, ...d.sim.stats };
    if (!!State.night !== !!d.night) toggleNight();
    camFollow = camTween = null;
    if (d.cam) { camera.position.fromArray(d.cam.p); controls.target.fromArray(d.cam.t); }
    Sim.onGridChanged(); Undo.reset(); Bus.emit('refreshLocks'); Bus.emit('refreshStaff'); setSpeed(1);
    if (d.seed != null) { Sim.seed = SimRNG.seed(d.seed); if (d.rng) SimRNG.s = d.rng >>> 0; }   // v2 : le hasard reprend où il en était
    Bus.emit('feed', '💾', `Game restored: ${d.label}, day ${d.sim.day}`, 'gold');
  },
  autosave() { if (!Menu.started || !Scenario.def) return; try { localStorage.setItem(this.KEY, JSON.stringify(this.serialize())); } catch (e) { /* stockage indisponible */ } },
  stored() {   // sauvegarde v2, sinon ancienne v1 (migrée par restore)
    for (const k of [this.KEY, ...this.OLD_KEYS]) { try { const t = localStorage.getItem(k); if (t) return JSON.parse(t); } catch (e) { /* illisible : on essaie la suivante */ } }
    return null;
  },
  tick(dt) { if (State.menu) return; this.t += dt; if (this.t >= 30) { this.t = 0; this.autosave(); } },
  async exportFile() {
    const d = this.serialize(), name = `GateRush_${d.scenario}_day${d.sim.day}.json`, blob = new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' });
    // Dans la visionneuse Claude : capacité « downloads » ; en local : lien de téléchargement classique
    const dl = window.claude?.use ? await window.claude.use('downloads').catch(() => null) : null;
    if (dl) { try { await dl.save({ filename: name, data: blob }); Bus.emit('feed', '💾', `Save file exported: ${name}`, 'good'); }
      catch (e) { Bus.emit('feed', '💾', e?.code === 'declined' ? 'Export cancelled' : `Export unavailable here (${e?.code || 'error'}) — the game is still saved in this browser`, 'neutral'); } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000); Bus.emit('feed', '💾', `Save file exported: ${name}`, 'good');
  },
  importFile() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => { const f = inp.files?.[0]; if (!f) return; try { this.restore(JSON.parse(await f.text())); Prefs.close?.(); this.autosave(); } catch (e) { Bus.emit('sfx', 'error'); alertBox('Could not load this save file: ' + e.message); } };
    inp.click();
  },
};
function alertBox(msg) { Bus.emit('feed', '⚠️', msg, 'bad'); }
addEventListener('pagehide', () => SaveGame.autosave());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') SaveGame.autosave(); });


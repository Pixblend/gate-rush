// =============================================================================
// 15b. CRISES EN DIRECT — grèves, VIP, météo, scandales, incendies, cartels (crises.json)
//     Un directeur tire une crise de temps en temps parmi celles écrites à la main, selon le mode,
//     l'heure (jour / nuit) et l'aéroport (il faut un café pour un feu de cuisine…). Le joueur a
//     quelques secondes pour choisir une réaction ; sans choix, la réaction par défaut s'applique.
//     Une réaction peut coûter de l'argent, demander du personnel, réussir ou rater (SimRNG), et
//     déclencher une suite (FollowUp) : l'enveloppe à l'inspecteur revient en scandale, etc.
//     Série de crises bien gérées = prime « sang-froid ». Effets : voir apply() et docs/STORIES.md.
//     Catégories : Strike, VIP, Weather, Scandal, Fire, Cartel, Airside (tarmac, avions, bagages, tour),
//     Movie (clins d'œil à des films, noms inventés). Un choix peut lancer un mini-jeu (Minigame « find_kid » :
//     retrouver l'enfant perdu dans la foule et cliquer dessus avant la fin du chrono).
//     Annonces : 'crisis:open', 'crisis:resolved', 'feed', 'banner', 'sfx'. UE5 : UCrisisDirector.
// =============================================================================
CONFIG.crises = {
  firstAfterSec: 40,                 // première crise après 40 s de jeu
  // « Gate Rush » : la pression ne retombe jamais. Le niveau monte avec les passagers embarqués ;
  // la pause entre deux crises compte à partir de la décision précédente.
  rush: [
    { boarded: 0,   gapMin: 20, gapMax: 35, decide: 1.0 },
    { boarded: 60,  gapMin: 15, gapMax: 28, decide: 1.0 },
    { boarded: 150, gapMin: 10, gapMax: 20, decide: 0.9 },
    { boarded: 300, gapMin: 6,  gapMax: 14, decide: 0.85 },
    { boarded: 600, gapMin: 3,  gapMax: 10, decide: 0.8 },
  ],
  modePace: { standard: 1, aliens: 1.4, zombies: 1.4, storm: 1.3, express: 1.2 },  // > 1 = plus calme (le mode a déjà ses événements)
  retrySec: 8,                       // aucune crise possible : on réessaie vite
  disabledModes: ['tutorial'],       // pas de crise pendant le tutoriel
  streakBonus: 150,                  // prime par crise réussie d'affilée, à partir de la 2e
  minChance: 0.05, maxChance: 0.95,
  repMin: 20, repMax: 100,           // bornes de la réputation (satisfaction moyenne)
};
const Crises = {
  rows: CRISIS_ROWS, byName: Object.fromEntries(CRISIS_ROWS.map(r => [r.Name, r])),
  reset() {
    Object.assign(this, { active: null, hunt: null, nextAt: CONFIG.crises.firstAfterSec, queue: [], last: {}, log: [], streak: 0, bestStreak: 0, handled: 0, failed: 0, id: 0, hold: false, elapsed: 0,
      mods: { slow: {}, closed: {}, groundStopUntil: 0 } });
    const n = Story.name(); this.ceo = `${n.first} ${n.last}`;
  },
  /** Nom commun de la crise, pour les avis des passagers (« during the strike… »). */
  noun(cat) { return { Strike: 'strike', VIP: 'celebrity circus', Weather: 'weather drama', Scandal: 'scandal', Fire: 'fire scare', Cartel: 'police operation', Airside: 'tarmac chaos', Movie: 'movie-style drama', Viral: 'viral circus' }[cat] ?? 'drama'; },
  get enabled() { const d = Scenario.def; return !!d && !d.StartEmpty && !CONFIG.crises.disabledModes.includes(d.Name); },
  // ---------------------------------------------------------------- effets en cours (lus par la simulation)
  /** Multiplicateur du temps de service d'un poste (grève, lane fermée…). */
  serviceMult(need) { const s = this.mods?.slow[need]; return s && Sim.time < s.until ? s.mult : 1; },
  /** Poste fermé aux nouveaux clients (feu en cuisine, contrôle sanitaire…). */
  isClosed(need) { const u = this.mods?.closed[need]; return !!u && Sim.time < u; },
  /** Plus aucun nouveau vol pendant un arrêt des opérations (tornade, brouillard…). */
  groundStop() { return !!this.mods && Sim.time < this.mods.groundStopUntil; },
  // ---------------------------------------------------------------- directeur
  update(dt) {
    if (!this.mods || !this.enabled || this.hold) return;
    if (!Sim.stats.flights && !Sim.flights.length) return;   // terminal vide : les crises attendent le premier vol
    this.elapsed += dt;
    if (this.hunt) { this.hunt.left -= dt; const k = Sim.passengers.find(p => p.id === this.hunt.pid);
      if (!k || k.dead || ['leaving', 'boarding'].includes(k.state) || this.hunt.left <= 0) this.endHunt(false); return; }
    const a = this.active;
    if (a) { a.left -= dt; if (a.left <= 0) this.resolve(this.defaultChoice(a), true); return; }
    const due = this.queue.findIndex(q => this.elapsed >= q.at);
    if (due >= 0) { const q = this.queue.splice(due, 1)[0]; this.open(this.byName[q.name], q.vars); return; }
    if (this.elapsed < this.nextAt) return;
    const cands = this.rows.filter(r => this.eligible(r));
    if (!cands.length) { this.nextAt = this.elapsed + CONFIG.crises.retrySec; return; }
    let tot = 0; const w = cands.map(r => (tot += this.weight(r)));
    const x = SimRNG.next() * tot; this.open(cands[w.findIndex(v => v >= x)]);
  },
  /** Niveau de rush (1 à 5) selon les passagers embarqués. */
  get level() { const b = Sim.stats?.boarded ?? 0, t = CONFIG.crises.rush; let i = 0; while (i + 1 < t.length && b >= t[i + 1].boarded) i++; return i + 1; },
  gap() { const t = CONFIG.crises.rush[this.level - 1], d = Scenario.def, m = CONFIG.crises.modePace[d?.Name] ?? CONFIG.crises.modePace[d?.EventType] ?? 1;
    return srand(t.gapMin, t.gapMax) * m; },
  weight(r) { const mw = r.ModeWeights || {}, d = Scenario.def; return r.Weight * (mw[d.Name] ?? mw[d.EventType] ?? 1); },
  isNight() { const h = Sim.clockMin / 60; return h >= 20 || h < 6; },
  eligible(r) {
    if (r.FollowUpOnly || this.weight(r) <= 0 || this.elapsed < r.MinElapsedSec) return false;
    if (this.last[r.Name] != null && this.elapsed - this.last[r.Name] < r.CooldownSec) return false;
    if (r.TimeOfDay === 'night' && !this.isNight() || r.TimeOfDay === 'day' && this.isNight()) return false;
    return this.check(r.When).ok;
  },
  /** Conditions « staff:type:n », « item:type », « need:hunger », « flights:n », séparées par des virgules. */
  check(req) {
    for (const c of String(req || '').split(',').map(s => s.trim()).filter(Boolean)) {
      const [kind, a, b] = c.split(':'), n = +(b ?? a) || 1;
      if (kind === 'staff' && Staff.count(a) < n) return { ok: false, why: `needs ${n > 1 ? n + '× ' : 'a '}${CATALOG[a]?.Label ?? a}` };
      if (kind === 'item' && ![...Grid.items.values()].some(i => i.type === a)) return { ok: false, why: `needs a ${CATALOG[a]?.Label ?? a}` };
      if (kind === 'need' && !Grid.byNeed(a).length) return { ok: false, why: `needs a ${a} service` };
      if (kind === 'boarded' && (Sim.stats?.boarded ?? 0) < (+a || 0)) return { ok: false, why: `after ${a} passengers` };
      if (kind === 'flights' && Sim.flights.filter(f => f.state === 'boarding').length < (+a || 1)) return { ok: false, why: 'needs a plane at a gate' };
    }
    return { ok: true, why: '' };
  },
  /** Trous du texte : {gate}, {airline}, {item}, {ceo}, {name}, {dest}. */
  makeVars() {
    const busy = Sim.gates.filter(g => g.flight), g = busy.length ? spick(busy) : spick(Sim.gates), signed = Contracts.list.filter(c => c.planes > 0);
    const food = Grid.byNeed('hunger'), n = Story.name();
    return { gate: g.idx + 1, airline: signed.length ? Story.pick(signed).a.Label : 'Pelican Air', dest: g.flight?.dest ?? 'Lisbon', item: food.length ? Story.pick(food).def.FullName : 'Croissant Café', ceo: this.ceo, name: `${n.first} ${n.last}` };
  },
  open(def, vars) {
    if (!def) return;
    const a = this.active = { id: ++this.id, def, vars: vars || this.makeVars(), left: def.DecideSec * CONFIG.crises.rush[this.level - 1].decide, total: def.DecideSec * CONFIG.crises.rush[this.level - 1].decide, level: this.level, t: Sim.clockMin, day: Sim.day };
    a.title = Story.fill(def.Title, a.vars); a.text = Story.fill(def.Text, a.vars);
    this.last[def.Name] = this.elapsed;
    if (def.OnOpen && Object.keys(def.OnOpen).length) this.apply(def.OnOpen);
    // Quelques passagers réagissent tout de suite (bulles)
    const inside = Sim.passengers.filter(p => p.inside && !p.dead && p.persona);
    for (let k = 0; k < Math.min(4, inside.length); k++) Personas.think(Story.pick(inside), 'crisis_' + def.Category, 0.9);
    Bus.emit('sfx', 'chime', 0); Bus.emit('crisis:open', a);
    Bus.emit('feed', def.Icon, `CRISIS: ${a.title}`, 'bad', { crisis: true });
  },
  // ---------------------------------------------------------------- choix du joueur
  /** Probabilité de réussite d'un choix, bonus de personnel compris. */
  chance(ch) {
    if (ch.ChanceFromSat) return clamp(Sim.satisfaction / 100, CONFIG.crises.minChance, CONFIG.crises.maxChance);
    if (ch.Chance >= 1) return 1;
    const bonus = ch.ChanceBonusStaff ? ch.ChanceBonus * Staff.count(ch.ChanceBonusStaff) : 0;
    return clamp(ch.Chance + bonus, CONFIG.crises.minChance, CONFIG.crises.maxChance);
  },
  /** Le joueur peut-il choisir cette réaction ? { ok, why } */
  allowed(ch) {
    const r = this.check(ch.Requires); if (!r.ok) return r;
    if (ch.Cost > 0 && !Eco.canAfford(ch.Cost)) return { ok: false, why: `costs ${fmt$(ch.Cost)}` };
    return { ok: true, why: '' };
  },
  defaultChoice(a) {
    const C = a.def.Choices, d = a.def.DefaultChoice ?? C.length - 1;
    return this.check(C[d]?.Requires).ok ? d : Math.max(0, C.findIndex(ch => this.check(ch.Requires).ok));
  },
  /** Commande du joueur : choisir la réaction n° idx de la crise en cours. */
  choose(idx) {
    const a = this.active, ch = a?.def.Choices[idx]; if (!ch) return false;
    const ok = this.allowed(ch); if (!ok.ok) { Bus.emit('sfx', 'error'); Bus.emit('feed', '🚫', `Can't do that: ${ok.why}`, 'bad'); return false; }
    this.resolve(idx, false); return true;
  },
  resolve(idx, auto) {
    const a = this.active, def = a.def, ch = def.Choices[idx]; this.active = null;
    if (ch.Cost > 0) Eco.spend('penalties', ch.Cost);
    if (ch.Minigame === 'find_kid' && !auto && this.startHunt(a, idx)) return null;
    const p = this.chance(ch), win = p >= 1 || SimRNG.next() < p;
    return this.finish(a, idx, win, auto, p);
  },
  // ---------------------------------------------------------------- mini-jeu « retrouver l'enfant » (façon livre-jeu)
  startHunt(a, idx) {
    const pool = Sim.passengers.filter(p => p.inside && !p.dead && !['leaving', 'boarding', 'abducted'].includes(p.state));
    if (!pool.length) return false;
    const kid = spick(pool); kid.lostKid = true;
    this.hunt = { a, idx, pid: kid.id, left: a.def.Choices[idx].MinigameSec || 30, total: a.def.Choices[idx].MinigameSec || 30 };
    Bus.emit('crisis:hunt', this.hunt); Bus.emit('feed', '🎈', 'Find the lost kid: open the roof and look for the red balloon!', 'info', { crisis: true });
    return true;
  },
  /** Commande du joueur : il a cliqué sur ce passager. Vrai si c'était l'enfant perdu. */
  spot(p) { if (!this.hunt || p.id !== this.hunt.pid) return false; this.endHunt(true); return true; },
  endHunt(found) {
    const h = this.hunt; this.hunt = null; const k = Sim.passengers.find(p => p.id === h.pid); if (k) k.lostKid = false;
    this.finish(h.a, h.idx, found, false, 0.5);
  },
  finish(a, idx, win, auto, p) {
    const def = a.def, ch = def.Choices[idx], out = win ? ch.Success : ch.Fail;
    this.nextAt = Math.max(this.nextAt, this.elapsed + this.gap());   // prochaine crise : compte à partir d'ici
    this.apply(out.Effects || {}, a.vars);
    let bonus = 0;
    if (out.Good) { this.handled++; this.streak++; this.bestStreak = Math.max(this.bestStreak, this.streak); if (this.streak >= 2) bonus = Eco.earn('bonuses', CONFIG.crises.streakBonus * (this.streak - 1)); }
    else { this.failed++; this.streak = 0; }
    const entry = { id: a.id, name: def.Name, icon: def.Icon, category: def.Category, title: a.title, choice: ch.Label, auto, risky: p < 1, win, good: !!out.Good,
      text: Story.fill(out.Text, a.vars), headline: Story.fill(out.Headline || '', a.vars), streak: this.streak, bonus, day: Sim.day, t: Sim.clockMin };
    this.log.unshift(entry); if (this.log.length > 30) this.log.pop();
    Bus.emit('sfx', out.Good ? 'chime' : 'error', out.Good ? 2 : undefined);
    Bus.emit('feed', out.Good ? '✅' : '💥', `${def.Icon} ${entry.text}`, out.Good ? 'good' : 'bad', { crisis: true });
    if (bonus) Bus.emit('banner', `🧊 Cool head ×${this.streak}`, `${this.streak} crises handled in a row: +${fmt$(bonus)}`, 2200);
    Bus.emit('crisis:resolved', entry);
    return entry;
  },
  // ---------------------------------------------------------------- effets (une seule liste, lisible dans crises.json)
  apply(fx, vars) {
    const inside = () => Sim.passengers.filter(p => p.inside && !p.dead && !['leaving', 'boarding', 'abducted'].includes(p.state));
    if (fx.Money > 0) Eco.earn('bonuses', fx.Money, V3(0, 4, 2), 'gold'); else if (fx.Money < 0) Eco.spend('penalties', -fx.Money, V3(0, 4, 2));
    if (fx.Sat) for (const p of inside()) p.sat = clamp(p.sat + fx.Sat, 0, 100);
    if (fx.Rep) { Sim.satEMA = clamp(Sim.satEMA + fx.Rep, CONFIG.crises.repMin, CONFIG.crises.repMax); Sim.updateSatisfaction(); }
    if (fx.Morale) for (const s of Staff.list) if (!fx.MoraleStaff || s.type === fx.MoraleStaff) s.morale = clamp(s.morale + fx.Morale, 0, 100);
    if (fx.Wage) { for (const s of Staff.list) if (!fx.WageStaff || s.type === fx.WageStaff) s.wageMult = Math.min(CONFIG.hr.raiseMax, s.wageMult + fx.Wage); Bus.emit('refreshStaff'); }
    if (fx.Rel) for (const c of Contracts.list) if (c.planes > 0 && (!fx.RelAirline || c.a.Name === fx.RelAirline)) Contracts.relation(c, fx.Rel);
    if (fx.BreakCombo) Combo.break('crisis');
    const M = this.mods;
    if (fx.SlowNeed) M.slow[fx.SlowNeed] = { mult: fx.SlowMult || 2, until: Math.max(M.slow[fx.SlowNeed]?.until ?? 0, Sim.time + (fx.SlowSec || 30)) };
    if (fx.CloseNeed) M.closed[fx.CloseNeed] = Math.max(M.closed[fx.CloseNeed] ?? 0, Sim.time + (fx.CloseSec || 30));
    if (fx.GroundStopSec) M.groundStopUntil = Math.max(M.groundStopUntil, Sim.time + fx.GroundStopSec);
    if (fx.Panic) { const list = inside(); const n = fx.Panic < 0 ? list.length : Math.min(fx.Panic, list.length);
      for (let k = 0; k < n; k++) { const i = fx.Panic < 0 ? k : srandi(0, list.length - 1); Sim.panic(list[i]); if (fx.Panic > 0) list.splice(i, 1); } }
    if (fx.VipFlight) for (let k = 0; k < fx.VipFlight; k++) { const g = Sim.gates.filter(g => !g.flight); if (g.length) Sim.createFlight(spick(g), 'express'); }
    if (fx.FollowUp && this.byName[fx.FollowUp] && SimRNG.next() < (fx.FollowUpChance ?? 1)) this.queue.push({ name: fx.FollowUp, at: this.elapsed + (fx.FollowUpInSec || 60), vars });
  },
  /** Effets en cours, pour l'interface (bandeau sous la carte de crise). */
  ongoing() {
    if (!this.mods) return [];
    const out = [], now = Sim.time, lbl = n => ({ checkin: 'Check-in', security: 'Security', hunger: 'Food', shopping: 'Shops', toilet: 'Toilets' }[n] ?? n);
    for (const [n, s] of Object.entries(this.mods.slow)) if (now < s.until) out.push({ icon: '🐌', text: `${lbl(n)} ×${s.mult} slower`, left: s.until - now });
    for (const [n, u] of Object.entries(this.mods.closed)) if (now < u) out.push({ icon: '⛔', text: `${lbl(n)} closed`, left: u - now });
    if (now < this.mods.groundStopUntil) out.push({ icon: '🛑', text: 'No new flights', left: this.mods.groundStopUntil - now });
    return out;
  },
};
Bus.on('setScenario', () => Crises.reset());

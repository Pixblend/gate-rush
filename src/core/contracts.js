// =============================================================================
// 9c. CONTRACTS — compagnies sous contrat : nombre d'avions, trafic, relation, capacité
// =============================================================================
const Contracts = {
  list: [], pending: [],
  airline: n => CONFIG.airlines.find(a => a.Name === n),
  active() { return this.list.some(c => c.planes > 0); },
  get(n) { return this.list.find(c => c.a.Name === n); },
  reset(sc) {
    this.list = CONFIG.airlines.map(a => ({ a, planes: 0, rel: CONFIG.contracts.startRel, acc: srand(0.2, 0.9), flights: 0, late: 0, cancelled: 0 }));
    this.pending = [];
    (sc.Contracts || '').split(',').filter(Boolean).forEach(t => { const [n, k] = t.split(':'); const c = this.get(n.trim()); if (c) c.planes = +k || 1; });
  },
  /** Exigence de la compagnie remplie ? ('kidsplay', 'viplounge', 'security:2'…) */
  reqMet(a) {
    if (!a.Requires) return true;
    const [type, n] = a.Requires.split(':'); return [...Grid.items.values()].filter(i => i.type === type).length >= (+n || 1);
  },
  reqLabel(a) { if (!a.Requires) return ''; const [type, n] = a.Requires.split(':'); return `needs ${+n > 1 ? n + '× ' : 'a '}${CATALOG[type]?.Label ?? type}`; },
  randomContract() { const w = this.list.filter(c => c.planes > 0); if (!w.length) return null; let r = SimRNG.next() * w.reduce((a, c) => a + c.planes, 0); for (const c of w) { r -= c.planes; if (r <= 0) return c; } return w[0]; },
  sign(n) {
    const c = this.get(n), C = CONFIG.contracts;
    if (!Sim.sc || Sim.sc.StartEmpty) { Bus.emit('sfx', 'error'); Bus.emit('feed', '🔒', 'Contracts open after the tutorial', 'info'); return; }
    if (c.planes >= C.maxPlanes) { Bus.emit('sfx', 'error'); Bus.emit('feed', '🚫', `${c.a.Label}: max ${C.maxPlanes} planes`, 'bad'); return; }
    if (!this.reqMet(c.a)) { Bus.emit('sfx', 'error'); Bus.emit('feed', '🔒', `${c.a.Label} ${this.reqLabel(c.a)}`, 'bad'); return; }
    if (c.rel < C.leaveAt + 5) { Bus.emit('sfx', 'error'); Bus.emit('feed', '😠', `${c.a.Label} doesn't trust you enough right now`, 'bad'); return; }
    c.planes++; if (c.planes === 1) c.acc = 0.6;
    const bonus = c.a.SignBonus * (Staff.hasManager() ? CONFIG.manager.bonusMult : 1);
    Eco.earn('bonuses', bonus); Bus.emit('sfx', 'cash'); Bus.emit('feed', '✍️', `${c.a.Label}: +1 plane (${c.planes}) · signing bonus +${fmt$(bonus)}`, 'gold');
  },
  drop(n) {
    const c = this.get(n); if (!c.planes) return;
    c.planes--; Eco.spend('penalties', c.a.BreakFee); Bus.emit('sfx', 'pop', 300);
    Bus.emit('feed', '✂️', `${c.a.Label}: −1 plane (${c.planes}) · break fee -${fmt$(c.a.BreakFee)}`, 'neutral');
    if (!c.planes) this.pending = this.pending.filter(r => r.c !== c);
  },
  // ---------- planification : chaque avion génère un vol toutes les RotationSec ; attente si aucune porte libre
  update(dt, free) {
    const C = CONFIG.contracts;
    for (const c of this.list) { if (!c.planes) continue; c.acc += c.planes * dt / c.a.RotationSec; while (c.acc >= 1) { c.acc -= 1; this.pending.push({ c, t: Sim.time, warned: false }); } }
    let active = Sim.flights.filter(f => f.state === 'inbound' || f.state === 'boarding').length;
    while (this.pending.length && free.length && active < Sim.sc.MaxFlights) {
      const r = this.pending.shift(), g = free.splice(Math.floor(SimRNG.next() * free.length), 1)[0];
      Sim.createFlight(g, r.c.a.Express ? 'express' : 'normal', { airline: r.c }); active++;
    }
    for (const r of [...this.pending]) {
      const hold = Sim.time - r.t;
      if (hold > C.holdWarnSec) { r.c.rel = Math.max(0, r.c.rel + C.relHoldPerSec * (Staff.hasManager() ? CONFIG.manager.holdMult : 1) * dt); if (!r.warned) { r.warned = true; Bus.emit('feed', '🛩️', `${r.c.a.Label} flight holding — no free gate`, 'bad'); } }
      if (hold > C.holdCancelSec) {
        this.pending.splice(this.pending.indexOf(r), 1); r.c.cancelled++; this.relation(r.c, C.relCancel);
        Sim.flightLog.push({ day: Sim.day, code: `${r.c.a.Code}-${Sim.flightCounter++}`, icon: r.c.a.Icon, airline: r.c.a.Label, dest: spick(r.c.a.Dests), gate: '—', arr: null, sched: Sim.clockMin, cancelled: true });
        Eco.spend('penalties', C.cancelPenalty); Bus.emit('feed', '❌', `${r.c.a.Label} flight cancelled — too long in the holding pattern (-${fmt$(C.cancelPenalty)})`, 'bad');
      }
    }
  },
  relation(c, d) {
    const C = CONFIG.contracts; if (d > 0 && Staff.hasManager()) d *= CONFIG.manager.relGainMult; c.rel = clamp(c.rel + d, 0, 100);
    if (c.rel < C.leaveAt && c.planes > 0) { c.planes--; c.rel = C.leaveAt + 15; Bus.emit('sfx', 'error'); Bus.emit('banner', `😠 ${c.a.Label} pulls a plane`, 'Too many delays and cancellations', 2600); Bus.emit('feed', '😠', `${c.a.Label} withdrew a plane (${c.planes} left)`, 'bad'); }
  },
  onDepart(f, late) { const c = f.airline; if (!c) return; c.flights++;  if (late) { c.late++; this.relation(c, CONFIG.contracts.relLate); } else this.relation(c, CONFIG.contracts.relOnTime + (f.boarded >= f.paxTarget ? CONFIG.contracts.relFull : 0)); },
  // ---------- capacité : demande contractée vs ce que l'aéroport peut absorber (par heure de jeu)
  capacity() {
    const H = 60 / CONFIG.time.gameMinPerSimSec, sc = Sim.sc || {}, items = [...Grid.items.values()];
    const flightsPerSec = this.list.reduce((a, c) => a + c.planes / c.a.RotationSec, 0);
    const paxPerSec = this.list.reduce((a, c) => a + c.planes / c.a.RotationSec * (c.a.PaxMin + c.a.PaxMax) / 2, 0);
    const turn = CONFIG.flights.normalWindowSec * (sc.WindowScale || 1) + CONFIG.contracts.turnaroundExtraSec;
    const gateCap = Sim.gates.length / turn;
    const desk = need => items.filter(i => i.def.NeedType === need).reduce((a, i) => a + i.slots.length / (i.def.ServiceTimeSec * (Staff.isStaffed(i) || Staff.hasAssigned(i.id) ? 1 : CONFIG.staff.slowMult)), 0);
    const ck = desk('checkin'), se = desk('security');
    const boardStaffed = Sim.gates.filter(g => Staff.isGateStaffed(g.idx) || Staff.hasAssigned('gate' + g.idx)).length;
    const rows = [
      { key: 'gates', icon: '✈️', label: 'Gates', demand: flightsPerSec * H, cap: gateCap * H, unit: 'flights/h', fix: 'Gates are full: no more planes, or swap small planes for bigger ones' },
      { key: 'checkin', icon: '🛂', label: 'Check-in', demand: paxPerSec * H, cap: ck * H, unit: 'pax/h', fix: 'Add a check-in desk or assign its agent' },
      { key: 'security', icon: '🛃', label: 'Security', demand: paxPerSec * H, cap: se * H, unit: 'pax/h', fix: 'Add a security lane or assign an officer' },
    ];
    rows.forEach(r => r.load = r.cap > 0 ? r.demand / r.cap : (r.demand > 0 ? 9 : 0));
    const worst = rows.reduce((a, r) => r.load > a.load ? r : a, rows[0]);
    const planes = this.list.reduce((a, c) => a + c.planes, 0);
    const room = worst.load > 0 && worst.load < 1 ? Math.floor(planes * (1 / worst.load - 1)) : 0;
    return { rows, worst, planes, room, boardStaffed, gates: Sim.gates.length };
  },
};


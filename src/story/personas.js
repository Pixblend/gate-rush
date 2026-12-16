// =============================================================================
// 15a. PERSONNALITÉS DES PASSAGERS — profil, traits, petite histoire, pensées, avis
//     À la création, chaque passager reçoit un profil (archetype) et 2 traits tirés de personas.json.
//     Les traits ont un vrai effet de jeu (patience en file, dépenses, besoins), tiré avec SimRNG.
//     Pendant le trajet, le passager « pense » (bulle + journal) à chaque étape marquante, puis laisse
//     un avis écrit (1 à 5 étoiles) en embarquant ou en partant. Phrases : stories.json (Story).
//     Annonces : 'pax:thought' (p, entrée), 'pax:review' (avis). UE5 : composant UPassengerPersona.
// =============================================================================
CONFIG.speech = { maxAtOnce: 5, minGap: 3.2, baseSec: 2.4, perChar: 0.05, maxSec: 6 };   // bulles de BD : combien à la fois, combien de temps

const Personas = {
  traits: PERSONA_ROWS.filter(r => r.Kind === 'Trait'),
  archetypes: PERSONA_ROWS.filter(r => r.Kind === 'Archetype'),
  reviews: [], stats: { reviews: 0, stars: 0 }, t: 0,
  reset() { this.reviews = []; this.stats = { reviews: 0, stars: 0 }; this.t = 0; this.live = []; },
  /** Tirage pondéré (SimRNG : les traits changent la partie). */
  weighted(rows, w) { let tot = 0; for (const r of rows) tot += w(r); let x = SimRNG.next() * tot; for (const r of rows) { x -= w(r); if (x <= 0) return r; } return rows[rows.length - 1]; },
  /** Donne une personnalité à un passager qui vient d'apparaître. */
  assign(p) {
    const air = p.flight?.airline?.a?.Name;
    const arch = p.vip ? { Name: 'vip', Label: 'VIP', Icon: '👑', Description: 'Expects the red carpet. Brought their own, just in case.', PatienceMult: 1, SpendMult: 1, NeedBias: {} }
      : this.weighted(this.archetypes, r => r.AirlineWeights?.[air] ?? r.Weight);
    const traits = [];
    for (let k = 0; k < 2; k++) {
      const pool = this.traits.filter(t => !traits.includes(t) && !traits.some(o => o.Excludes.includes(t.Name) || t.Excludes.includes(o.Name)));
      if (pool.length) traits.push(this.weighted(pool, r => r.Weight));
    }
    const all = [arch, ...traits];
    const n = Story.name();
    const pp = p.persona = {
      first: n.first, last: n.last, dest: p.flight?.dest ?? 'somewhere nice', home: Story.line('Hometown'), job: Story.line('Job'),
      arch, traits, diary: [], bubble: null, ps: null, svc: null, worst: null, best: null, flags: {},
      patience: all.reduce((a, r) => a * (r.PatienceMult ?? 1), 1),   // > 1 : s'énerve plus vite en file
      spend: all.reduce((a, r) => a * (r.SpendMult ?? 1), 1),
    };
    pp.story = Story.fill(Story.pick((Story.row('Story', arch.Name) || Story.row('Story', 'any')).Lines), this.vars(p, { wish: Story.line('Wish'), pet: Story.line('Pet') }));
    for (const r of all) for (const [need, b] of Object.entries(r.NeedBias || {})) if (p.needs[need] !== undefined && (need !== 'play' || p.needs.play > 0 || b > 0)) p.needs[need] = clamp(p.needs[need] + b, 0, 1);
    return pp;
  },
  vars(p, extra = {}) {
    const pp = p.persona ?? { dest: 'somewhere nice' }, f = p.flight;
    return { first: pp.first, last: pp.last, full: `${pp.first} ${pp.last}`, home: pp.home, job: pp.job, dest: f?.dest ?? pp.dest, airline: f?.airline?.a?.Label ?? 'Gate Rush Charter', gate: (f?.gate?.idx ?? 0) + 1, ...extra };
  },
  /** Le passager pense quelque chose : variante du trait si elle existe, sinon phrase générique du moment. */
  think(p, tag, chance = 1, extra = {}) {
    const pp = p.persona; if (!pp || (chance < 1 && Story.next() > chance)) return null;
    const variants = pp.traits.map(t => tag + '@' + t.Name).concat(tag + '@' + pp.arch.Name).filter(t => Story.has('Thought', t));
    const key = variants.length && Story.next() < 0.7 ? Story.pick(variants) : tag, row = Story.row('Thought', key);
    if (!row) return null;
    const e = { t: Sim.clockMin, day: Sim.day, tag, icon: row.Icon || '💭', text: Story.fill(Story.pick(row.Lines), this.vars(p, extra)) };
    pp.diary.push(e); if (pp.diary.length > 14) pp.diary.shift();
    // Bulle de BD au-dessus de la tête : quelques-unes à la fois seulement, pour rester lisible
    const B = CONFIG.speech, live = this.live = (this.live || []).filter(q => q.persona?.bubble && Sim.time < q.persona.bubble.until);
    const pos = p.body?.position, near = pos && live.some(q => q !== p && q.body && Math.hypot(q.body.position.x - pos.x, q.body.position.z - pos.z) < B.minGap);
    if ((live.length < B.maxAtOnce && !near) || (/^(crisis_|panic)/.test(tag) && live.length < B.maxAtOnce + 3)) {
      pp.bubble = { icon: e.icon, text: e.text, shout: /^(crisis_|panic|queue_long|delay|toilet_dirty)/.test(tag), until: Sim.time + Math.min(B.maxSec, B.baseSec + e.text.length * B.perChar) };
      live.push(p);
    }
    Bus.emit('pax:thought', p, e); return e;
  },
  mood(p) { const s = p.sat; return s >= 85 ? ['Delighted', '😍'] : s >= 70 ? ['Happy', '🙂'] : s >= 50 ? ['OK', '😐'] : s >= 30 ? ['Annoyed', '😠'] : ['Furious', '🤬']; },
  /** Suit les changements d'état des passagers (≈ 4 fois / s de simulation) et déclenche pensées et souvenirs. */
  update(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.25;
    for (const p of Sim.passengers) {
      const pp = p.persona; if (!pp || p.dead) continue;
      const prev = pp.ps, st = p.state;
      if (!pp.flags.arrive && p.inside) { pp.flags.arrive = true; this.think(p, 'arrive', 0.55); }
      if (p.panic && !pp.flags.panic) { pp.flags.panic = true; this.think(p, 'panic'); pp.worst = { topic: 'scared' }; }
      else if (!p.panic) pp.flags.panic = false;
      if (st !== prev) {
        if (prev === 'service' && pp.svc) this.served(p, pp.svc);
        if (st === 'service') pp.svc = p.targetItem;
        if (st === 'queued') { pp.flags.longQ = false; this.think(p, 'queue', 0.35); }
        else if (st === 'wait_service') {
          const need = p.waitNeed, tag = ['checkin', 'security', 'hunger', 'toilet'].includes(need) ? 'missing_' + need : 'missing';
          this.think(p, tag, 0.8); pp.worst = { topic: 'missing', item: CATALOG_ROWS.find(r => r.NeedType === need)?.Label ?? need };
        }
        else if (st === 'at_gate') this.think(p, 'gate_wait', 0.3);
        else if (st === 'boarding') this.think(p, p.sat >= 60 ? 'boarding_happy' : 'boarding_grumpy', 0.8);
        pp.ps = st;
      }
      if (st === 'queued' && p.waitT > 12 && !pp.flags.longQ) {
        pp.flags.longQ = true; this.think(p, 'queue_long', 0.85);
        if (!pp.worst || pp.worst.topic !== 'scared') pp.worst = { topic: 'queue', item: p.targetItem?.def.Label ?? 'desk' };
      }
      if (st === 'at_gate' && p.flight && Sim.time > p.flight.deadline && !pp.flags.delay) { pp.flags.delay = true; this.think(p, 'delay', 0.8); pp.worst = pp.worst?.topic === 'scared' ? pp.worst : { topic: 'delay' }; }
      if (Crises.active && !pp.flags['c' + Crises.active.id]) pp.flags['c' + Crises.active.id] = pp.flags.crisis = Crises.noun(Crises.active.def.Category);
    }
  },
  served(p, it) {
    const pp = p.persona, need = it?.def?.NeedType; if (!need) return; pp.svc = null;
    if (need === 'toilet' && it.clean < CONFIG.hygiene.dirtyAt) { this.think(p, 'toilet_dirty', 0.9); pp.worst = pp.worst || { topic: 'dirty' }; return; }
    this.think(p, 'served_' + need, need === 'checkin' || need === 'security' ? 0.25 : 0.7);
    const topic = { hunger: 'food', shopping: 'shop', rest: 'rest', vip: 'vip' }[need];
    if (topic) pp.best = { topic, item: it.def.FullName };
  },
  /** Fin du séjour (embarquement ou départ fâché) : le passager écrit son avis. */
  review(p) {
    const pp = p.persona; if (!pp || pp.reviewed) return null; pp.reviewed = true;
    const left = p.state === 'leaving', scared = left && p.leaveEmoji === '😱';
    if (left) { pp.worst = { topic: scared ? 'scared' : 'missed' }; this.think(p, scared ? 'scared' : 'missed', 0.9); }
    let stars = p.sat >= 85 ? 5 : p.sat >= 70 ? 4 : p.sat >= 50 ? 3 : p.sat >= 30 ? 2 : 1;
    if (left) stars = Math.min(stars, scared ? 1 : 2);
    let topic = null;
    if (stars <= 3 && pp.worst) topic = pp.worst;
    else if (stars >= 4 && pp.flags.crisis && Story.next() < 0.5) topic = { topic: 'crisis' };
    else if (stars >= 4 && pp.best) topic = pp.best;
    else if (stars >= 4) topic = { topic: 'smooth' };
    else if (pp.worst) topic = pp.worst;
    const v = this.vars(p, { item: topic?.item ?? 'desk', crisis: pp.flags.crisis || 'drama' });
    const text = [topic ? Story.line('Review', 'topic_' + topic.topic, v) : '', Story.line('Review', 'stars' + stars, v)].filter(Boolean).join(' ');
    const r = { id: p.id, name: `${pp.first} ${pp.last[0]}.`, icon: pp.arch.Icon, arch: pp.arch.Label, traits: pp.traits.map(t => t.Icon).join(''), stars, text, story: pp.story, topic: topic?.topic ?? '', dest: v.dest, day: Sim.day, t: Sim.clockMin };
    this.reviews.unshift(r); if (this.reviews.length > 60) this.reviews.pop();
    this.stats.reviews++; this.stats.stars += stars;
    Bus.emit('pax:review', r); return r;
  },
  get avgStars() { return this.stats.reviews ? this.stats.stars / this.stats.reviews : 0; },
};
// Les passagers reçoivent leur personnalité dès leur apparition, et écrivent leur avis en partant.
Bus.on('agent:spawn', (kind, a) => { if (kind === 'passenger' && !a.persona) Personas.assign(a); });
Bus.on('agent:despawn', (kind, a) => { if (kind === 'passenger' && (a.state === 'boarding' || a.state === 'leaving')) Personas.review(a); });

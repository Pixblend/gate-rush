// =============================================================================
// 15c. LA GAZETTE — journal généré à partir de ce qui s'est passé dans la partie
//     Toutes les 3 heures de jeu, une édition sort : la une (l'événement le plus marquant), deux
//     brèves, le courrier des lecteurs (avis des passagers), la météo, les chiffres et des petites
//     annonces. Les faits viennent de la simulation (statistiques, crises, avis) ; les mots viennent
//     de stories.json (Headline, Article, Classified, Weather) et de crises.json (Headline).
//     Annonce : 'gazette:edition' (édition). UE5 : UGazetteSubsystem + widget journal.
// =============================================================================
CONFIG.gazette = { everyGameHours: 3, minGapSec: 45, keep: 12 };
const Gazette = {
  reset() { this.editions = []; this.crises = []; this.reviews = []; this.lastT = 0; this.lastSlot = this.slot(); this.base = this.snap(); this.recordCombo = 0; this.no = 0; },
  slot() { return Math.floor(((Sim.day ?? 1) * 24 * 60 + (Sim.clockMin ?? 0)) / (CONFIG.gazette.everyGameHours * 60)); },
  snap() { const s = Sim.stats || {}; return { ...s, money: Eco.money ?? 0, sat: Sim.satisfaction ?? 0 }; },
  update() {
    if (!this.editions || !Scenario.def || Scenario.def.StartEmpty) return;
    const slot = this.slot(); if (slot === this.lastSlot) return;
    if (Sim.time - this.lastT < CONFIG.gazette.minGapSec) { this.lastSlot = slot; return; }
    this.lastSlot = slot; this.print();
  },
  editionName(h) { return h >= 5 && h < 12 ? 'Morning Edition' : h >= 12 && h < 17 ? 'Afternoon Edition' : h >= 17 && h < 21 ? 'Evening Edition' : 'Late Night Edition'; },
  /** Imprime une édition avec ce qui s'est passé depuis la précédente. */
  print() {
    const now = this.snap(), b = this.base, d = k => (now[k] ?? 0) - (b[k] ?? 0);
    const sat = Math.round(Sim.satisfaction), money = Math.round(now.money - b.money);
    const vars = { n: d('boarded'), f: d('flights'), sat, best: Combo.best, money: fmt$(Math.abs(money)), day: CONFIG.time.days[Sim.day % 7] };
    const stories = [];
    const add = (key, score, v = {}, extra = {}) => stories.push({ key, score, headline: Story.line('Headline', key, { ...vars, ...v }), body: Story.line('Article', key, { ...vars, ...v }), ...extra });
    for (const c of this.crises) stories.push({ key: 'crisis:' + c.name, score: c.good ? 100 : 110, icon: c.icon,
      headline: c.headline || Story.line('Headline', c.good ? 'crisis_good' : 'crisis_bad'), body: `${c.title.replace(/[.!?…]+$/, '')}. ${c.auto ? 'With nobody deciding, the airport went with' : 'Management chose to'} “${c.choice.toLowerCase()}”. ${c.text}`, good: c.good });
    if (Combo.best > this.recordCombo && Combo.best >= 8) add('record_combo', 60);
    if (d('missed') >= 3) add('missed_many', 50 + d('missed'), { n: d('missed') });
    if (d('ufoRepelled') > 0) add('ufo', 70, { n: d('ufoRepelled') });
    if (d('evacuated') >= 5) add('zombies', 65, { n: d('evacuated') });
    if (Events.type === 'storm' && d('comforted') >= 5) add('storm', 55, { n: d('comforted') });
    if (d('expressOnTime') >= 2) add('rush', 50, { n: d('expressOnTime') });
    if (money <= -1000) add('loss', 45); else if (money >= 1500) add('profit', 35);
    if (sat <= 50) add('sat_low', 48); else if (sat >= 85) add('sat_high', 30);
    if (d('boarded') > 0) add('traffic', 20);
    const star = this.reviews.slice().sort((x, y) => y.stars - x.stars || y.text.length - x.text.length)[0];   // portrait d'un passager
    if (star) stories.push({ key: 'traveller', score: 18, headline: Story.line('Headline', 'traveller', { name: star.name.toUpperCase(), dest: star.dest.toUpperCase() }), body: `${star.story} Verdict on the way out: “${star.text}”` });
    add('quiet', 1);
    stories.sort((x, y) => y.score - x.score);
    const seen = new Set(), picked = []; for (const s of stories) { const fam = s.key.split(':')[0]; if (picked.length < 3 && !seen.has(s.key) && !(fam === 'quiet' && picked.length)) { picked.push(s); seen.add(s.key); } }
    // Courrier des lecteurs : le meilleur et le pire avis depuis la dernière édition
    const rv = this.reviews.slice().sort((x, y) => y.stars - x.stars), letters = [];
    if (rv.length) letters.push(rv[0]); if (rv.length > 1 && rv[rv.length - 1].stars < rv[0].stars) letters.push(rv[rv.length - 1]);
    const h = Math.floor(Sim.clockMin / 60) % 24;
    const ed = { no: ++this.no, day: Sim.day, t: Sim.clockMin, date: CONFIG.time.days[Sim.day % 7], name: this.editionName(h),
      lead: picked[0], briefs: picked.slice(1), letters,
      weather: Story.line('Weather', (Events.storm?.w ?? 0) > 0.5 ? 'storm' : h >= 20 || h < 6 ? 'night' : 'clear'),
      ads: [Story.line('Classified'), Story.line('Classified')].filter((x, i, a) => a.indexOf(x) === i),
      numbers: { boarded: d('boarded'), flights: d('flights'), missed: d('missed'), sat, money, stars: Personas.avgStars, crises: this.crises.length, streak: Crises.streak ?? 0 } };
    this.editions.unshift(ed); if (this.editions.length > CONFIG.gazette.keep) this.editions.pop();
    if (Combo.best > this.recordCombo) this.recordCombo = Combo.best;
    this.crises = []; this.reviews = []; this.base = now; this.lastT = Sim.time;
    Bus.emit('gazette:edition', ed);
    Bus.emit('feed', '📰', `The Gazette, ${ed.name.toLowerCase()}: ${ed.lead.headline}`, 'info', { gazette: ed.no });
    return ed;
  },
};
Bus.on('setScenario', () => { Personas.reset(); Gazette.reset(); });
Bus.on('crisis:resolved', e => Gazette.crises?.push(e));
Bus.on('pax:review', r => { if (Gazette.reviews) { Gazette.reviews.push(r); if (Gazette.reviews.length > 40) Gazette.reviews.shift(); } });

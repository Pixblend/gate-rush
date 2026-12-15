// =============================================================================
// 15. HISTOIRES — boîte à phrases (stories.json), hasard « narratif » à graine
//     Tout le texte est écrit à l'avance dans stories.json : lignes { Name, Kind, Tag, Icon, Lines[] }.
//     Le jeu choisit une ligne au hasard et remplit les trous {first}, {dest}… : aucun LLM, aucun réseau.
//     Le hasard des phrases a son propre flux, dérivé de la graine de la partie : choisir une phrase
//     ne change jamais la partie (SimRNG reste intact) et une même graine redonne les mêmes textes.
//     UE5 : DataTable DT_Stories + FText::Format.
// =============================================================================
const Story = {
  rows: new Map(),       // « Kind|Tag » → ligne de stories.json
  s: 1, seedFor: null,
  init() { for (const r of STORY_ROWS) this.rows.set(r.Kind + '|' + (r.Tag || ''), r); },
  /** Flux de hasard des textes : resemé à chaque nouvelle partie (graine de la partie). */
  next() {
    if (this.seedFor !== SimRNG.initial) { this.seedFor = SimRNG.initial; this.s = ((SimRNG.initial ?? 1) ^ 0x9E3779B9) >>> 0 || 1; }
    let t = (this.s = (this.s + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  },
  pick(arr) { return arr && arr.length ? arr[Math.floor(this.next() * arr.length)] : ''; },
  has(kind, tag = '') { return this.rows.has(kind + '|' + tag); },
  row(kind, tag = '') { return this.rows.get(kind + '|' + tag) || null; },
  /** Une ligne au hasard de Kind/Tag, trous remplis. '' si la ligne n'existe pas. */
  line(kind, tag = '', vars = {}) { const r = this.row(kind, tag); return r ? this.fill(this.pick(r.Lines), vars) : ''; },
  /** Remplace {clé} par vars[clé] ; un trou inconnu reste lisible plutôt que de casser la phrase. */
  fill(str, vars = {}) { return String(str ?? '').replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? (k === 'airport' ? 'Gate Rush' : m)); },
  /** Nom complet inventé (prénom + nom), pour les passagers, le PDG, les VIP. */
  name() { return { first: this.line('FirstName'), last: this.line('LastName') }; },
  /** Avance les trois systèmes narratifs d'un pas de simulation (appelé par la boucle principale). */
  update(dt) { Personas.update(dt); Crises.update(dt); Gazette.update(dt); },
};
Story.init();

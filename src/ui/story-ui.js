// =============================================================================
// 15d. INTERFACE DES HISTOIRES — fiche passager, carte de crise, gazette
//     Présentation seulement : lit Personas / Crises / Gazette et envoie les commandes du joueur
//     (Crises.choose). Construit dans la disposition Ops Center, avec le style .oc-card.
//     UE5 : WBP_PassengerCard, WBP_CrisisCard, WBP_Gazette.
// =============================================================================
const StoryUI = {
  ready: false, view: 0, unread: 0, result: null, resultT: 0,
  esc: s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
  hm(m) { return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`; },
  stars(n) { return '★'.repeat(n) + '☆'.repeat(5 - n); },
  init() {
    this.ready = true;
    const hud = document.getElementById('hud');
    // Carte de crise (haut, au centre) + effets en cours
    this.card = OC.el(`<div id="crisis" class="oc-card"></div>`); hud.appendChild(this.card);
    this.fx = OC.el(`<div id="crisis-fx"></div>`); hud.appendChild(this.fx);
    this.card.addEventListener('click', e => {
      const b = e.target.closest('[data-cr]'); if (!b) return;
      if (b.dataset.cr === 'ok') { this.result = null; this.renderCard(); SoundFX.pop(420); }
      else if (b.dataset.cr === 'news') this.openGazette();
      else if (Crises.choose(+b.dataset.cr)) SoundFX.pop(640);
    });
    // Carte « Gazette » dans la colonne de gauche : dernier gros titre, clic = journal
    const news = OC.el(`<button id="oc-news" class="oc-card" title="The Gate Rush Gazette: news, reviews, crises"><span class="nh">📰 The Gazette <span class="gz-dot" id="gz-dot"></span></span><span class="nt" id="oc-news-t">First edition at the top of the hour…</span></button>`);
    news.onclick = () => this.openGazette(); document.getElementById('oc-stats')?.after(news);
    // Journal (fenêtre)
    this.gz = OC.el(`<div id="gazette"><div class="gz-paper" id="gz-paper"></div></div>`); document.body.appendChild(this.gz);
    this.gz.addEventListener('click', e => {
      if (e.target === this.gz || e.target.closest('[data-gz=close]')) { this.closeGazette(); return; }
      const b = e.target.closest('[data-gz]'); if (!b) return;
      const ed = Gazette.editions || [];
      if (b.dataset.gz === 'prev') this.view = Math.min(ed.length - 1, this.view + 1);
      else if (b.dataset.gz === 'next') this.view = Math.max(0, this.view - 1);
      else if (b.dataset.gz.startsWith('pax:')) { const p = Sim.passengers.find(x => x.id === +b.dataset.gz.slice(4) && !x.dead); if (p) { this.closeGazette(); this.inspectPax(p); } return; }
      SoundFX.pop(560); this.renderGazette();
    });
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.gz.classList.contains('open')) this.closeGazette(); });
  },
  refresh() {
    if (!this.ready) this.init();
    Crises.hold = !!State.menu;   // le directeur attend que le joueur soit en jeu
    this.renderCard(); this.renderFx();
    if (this.resultT && Date.now() > this.resultT && !Crises.active) { this.result = null; this.resultT = 0; this.renderCard(); }
  },
  // ---------------------------------------------------------------- carte de crise
  renderCard() {
    const a = Crises.active, r = this.result, c = this.card, h = Crises.hunt; if (!c) return;
    const show = !State.menu && (a || r || h); c.classList.toggle('open', !!show); if (!show) { this._sig = null; return; }
    if (h) {   // mini-jeu : retrouver l'enfant perdu
      if (this._sig !== 'h' + h.pid) { this._sig = 'h' + h.pid; c.className = 'oc-card open live';
        c.innerHTML = `<div class="cr-hd"><span class="cr-ic">🎈</span><div class="cr-ti"><div class="cr-cat">Movie · mini-game</div><div class="cr-tt">Where's the kid?</div></div><div class="cr-tm" id="cr-tm"></div></div>
          <div class="cr-bar"><i id="cr-bar"></i></div><p class="cr-tx">Somewhere in the terminal, a kid with a <b>red balloon 🎈</b> is having the time of their life. Open the roof (<b>T</b>), find the balloon and <b>click the kid</b> before the timer runs out.</p>`; }
      const tm = document.getElementById('cr-tm'), bar = document.getElementById('cr-bar');
      if (tm) { tm.textContent = Math.ceil(h.left) + 's'; tm.classList.toggle('hot', h.left < 8); }
      if (bar) bar.style.width = clamp(h.left / h.total * 100, 0, 100) + '%';
      return;
    }
    if (a) {
      const sig = 'a' + a.id + '|' + a.def.Choices.map(ch => Crises.allowed(ch).ok).join(',');
      if (sig !== this._sig) {
        this._sig = sig; const d = a.def, def = d.Choices[Crises.defaultChoice(a)];
        c.className = 'oc-card open live';
        c.innerHTML = `<div class="cr-hd"><span class="cr-ic">${d.Icon}</span><div class="cr-ti"><div class="cr-cat">${this.esc(d.Category)} · crisis · <span class="cr-lv" title="Rush level rises with passengers boarded: crises come faster">⚡ Rush ${a.level ?? 1}</span></div><div class="cr-tt">${this.esc(a.title)}</div></div><div class="cr-tm" id="cr-tm"></div></div>
          <div class="cr-bar"><i id="cr-bar"></i></div><p class="cr-tx">${this.esc(a.text)}</p>
          <div class="cr-ch">${d.Choices.map((ch, i) => { const ok = Crises.allowed(ch), p = Crises.chance(ch);
            return `<button class="cr-b${ok.ok ? '' : ' locked'}" data-cr="${i}" ${ok.ok ? '' : 'aria-disabled="true"'}><b>${this.esc(ch.Label)}</b><span>${this.esc(ch.Hint)}</span>
              <em>${p < 1 ? `<i class="ch ${p >= 0.7 ? 'hi' : p >= 0.45 ? 'md' : 'lo'}">🎲 ${Math.round(p * 100)}%</i>` : '<i class="ch sure">✔ sure</i>'}${ch.Cost ? ` <i class="co">${fmt$(ch.Cost)}</i>` : ''}${ok.ok ? '' : ` <i class="lk">🔒 ${this.esc(ok.why)}</i>`}</em></button>`; }).join('')}</div>
          <div class="cr-ft">If you don't decide: “${this.esc(def.Label)}”${Crises.streak ? ` · 🧊 ${Crises.streak} in a row` : ''}</div>`;
      }
      const tm = document.getElementById('cr-tm'), bar = document.getElementById('cr-bar');
      if (tm) { tm.textContent = Math.ceil(a.left) + 's'; tm.classList.toggle('hot', a.left < 8); }
      if (bar) bar.style.width = clamp(a.left / a.total * 100, 0, 100) + '%';
      return;
    }
    const sig = 'r' + r.id; if (sig === this._sig) return; this._sig = sig;
    c.className = 'oc-card open ' + (r.good ? 'good' : 'bad');
    c.innerHTML = `<div class="cr-hd"><span class="cr-ic">${r.good ? '✅' : '💥'}</span><div class="cr-ti"><div class="cr-cat">${this.esc(r.category)} · ${r.risky ? (r.win ? 'it worked' : 'it backfired') : r.good ? 'handled' : 'ouch'}</div><div class="cr-tt">${this.esc(r.title)}</div></div></div>
      <p class="cr-tx"><b>${r.auto ? 'Nobody decided, so:' : 'You chose:'} ${this.esc(r.choice)}.</b> ${this.esc(r.text)}</p>
      ${r.bonus ? `<div class="cr-streak">🧊 Cool head ×${r.streak}: +${fmt$(r.bonus)}</div>` : ''}
      <div class="cr-ch one"><button class="cr-b ok" data-cr="ok"><b>OK</b></button>${r.headline ? `<button class="cr-b" data-cr="news"><b>📰 It'll be in the Gazette</b><span>${this.esc(r.headline)}</span></button>` : ''}</div>`;
  },
  renderFx() {
    const list = State.menu ? [] : Crises.ongoing(), sig = list.map(x => x.text + Math.ceil(x.left)).join('|'); if (sig === this._fx) return; this._fx = sig;
    this.fx.innerHTML = list.map(x => `<span class="cfx">${x.icon} ${x.text} <b>${Math.ceil(x.left)}s</b></span>`).join('');
  },
  // ---------------------------------------------------------------- fiche passager
  inspectPax(p) {
    if (Crises.spot(p)) { SoundFX.chime(3); return; }   // mini-jeu : c'était l'enfant perdu !
    State.towerOpen = State.bagDropOpen = false;
    UI.inspItem = { pax: p, alive: true }; Build.select(null); UI.openMenu(null); UI._inspSig = null;
    UI.$('insp').classList.add('open'); this.renderPax(); SoundFX.pop(720);
  },
  paxAction(act) {
    const p = UI.inspItem?.pax; if (!p) return;
    if (act === 'close') UI.closeInspect();
    else if (act === 'follow' && p.mesh && !p.dead) { camFocus(p.mesh.position, 9, p.mesh); SoundFX.pop(600); }
  },
  activity(p) {
    const it = p.targetItem?.def, g = p.flight ? `G${p.flight.gate.idx + 1}` : '';
    return ({ outside: 'Arriving at the terminal', idle: 'Looking around', to_service: `Heading to the ${it?.Label ?? 'desk'}`, queued: `Queuing at the ${it?.Label ?? 'desk'}`,
      service: it?.NeedType === 'rest' ? 'Resting on a bench' : `At the ${it?.Label ?? 'desk'}`, wait_service: `Looking for a ${CATALOG_ROWS.find(r => r.NeedType === p.waitNeed)?.Label ?? 'service'}`,
      exit_room: 'Coming out', to_gate: `Walking to gate ${g}`, at_gate: `Waiting at gate ${g}`, boarding: 'Boarding!', leaving: p.leaveEmoji === '😱' ? 'Running away' : 'Storming out', abducted: 'Being beamed up' })[p.state] ?? '…';
  },
  renderPax() {
    const p = UI.inspItem.pax, pp = p.persona; if (!pp) { UI.closeInspect(); return; }
    const last = pp.diary[pp.diary.length - 1], review = p.dead ? Personas.reviews.find(r => r.id === p.id) : null;
    const sig = `pax|${p.id}|${pp.diary.length}|${p.state}|${Math.round(p.sat / 5)}|${p.dead}`; if (sig === UI._inspSig) return; UI._inspSig = sig;
    const [mood, face] = Personas.mood(p), f = p.flight, col = p.sat >= 70 ? '#22c55e' : p.sat >= 40 ? '#f59e0b' : '#ef4444';
    UI.$('insp').innerHTML = `<div class="hd"><span class="em" style="background:#e0e7ff">${pp.arch.Icon}</span><div style="flex:1"><div class="ttl">${this.esc(pp.first)} ${this.esc(pp.last)}${p.vip ? ' 👑' : ''}</div>
        <div class="sub">${this.esc(pp.arch.Label)} · from ${this.esc(pp.home)} · ${this.esc(pp.job)}</div></div><button class="btn icon-btn" data-act="close">✕</button></div>
      <div class="px-tr">${pp.traits.map(t => `<span class="px-chip" title="${this.esc(t.Description)}">${t.Icon} ${this.esc(t.Label)}</span>`).join('')}</div>
      <p class="px-story">${this.esc(pp.story)}</p>
      <div class="kv"><span>Flight</span><b>${f ? `${f.code} → ${this.esc(f.dest)} · G${f.gate.idx + 1}` : this.esc(pp.dest)}</b></div>
      <div class="kv"><span>Right now</span><b>${p.dead ? 'Gone' : this.activity(p)}</b></div>
      <div class="kv"><span>Mood</span><b><span class="rel" style="display:inline-block;width:90px;height:7px;background:#e2e8f0;border-radius:99px;overflow:hidden;vertical-align:middle"><i style="display:block;height:100%;width:${Math.round(p.sat)}%;background:${col}"></i></span> ${face} ${mood}</b></div>
      ${review ? `<div class="px-rev"><div class="st">${this.stars(review.stars)}</div>“${this.esc(review.text)}”</div>` : last ? `<div class="px-now">💭 “${this.esc(last.text)}”</div>` : ''}
      <div class="px-dia">${pp.diary.slice(0, -1).slice(-5).reverse().map(e => `<div><span class="tm">${this.hm(e.t)}</span>${e.icon} ${this.esc(e.text)}</div>`).join('')}</div>
      <div class="ibtns">${p.dead ? '' : `<button class="btn ibtn" data-act="follow" style="background:#6366f1">🎥 Follow</button>`}</div>`;
  },
  // ---------------------------------------------------------------- gazette
  openGazette(no) {
    const ed = Gazette.editions || []; this.view = no ? Math.max(0, ed.findIndex(e => e.no === no)) : 0;
    this.unread = 0; this.dot(); this.gz.classList.add('open'); SoundFX.pop(500); this.renderGazette();
  },
  closeGazette() { this.gz.classList.remove('open'); SoundFX.pop(400); },
  dot() {
    const d = document.getElementById('gz-dot'); if (d) { d.textContent = this.unread || ''; d.classList.toggle('on', this.unread > 0); }
    const t = document.getElementById('oc-news-t'), ed = Gazette.editions?.[0]; if (t) t.textContent = ed ? ed.lead.headline : 'First edition at the top of the hour…';
  },
  renderGazette() {
    const E = Gazette.editions || [], ed = E[this.view], e = this.esc, el = document.getElementById('gz-paper');
    const mast = `<div class="gz-top"><button class="gz-nav" data-gz="prev" ${this.view >= E.length - 1 ? 'disabled' : ''}>‹ Older</button><span>${ed ? `No. ${ed.no} · ${e(ed.date)} · ${this.hm(ed.t)}` : ''}</span><button class="gz-nav" data-gz="next" ${this.view <= 0 ? 'disabled' : ''}>Newer ›</button><button class="gz-x" data-gz="close">✕</button></div>
      <h1 class="gz-mast">The Gate Rush Gazette</h1><div class="gz-sub"><span>${ed ? e(ed.name) : 'Special preview'}</span><span>“All the news that fits on a boarding pass”</span><span>50¢</span></div>`;
    const reviews = (Personas.reviews || []).slice(0, 6).map(r => `<div class="gz-rv" ${Sim.passengers.some(p => p.id === r.id && !p.dead) ? `data-gz="pax:${r.id}"` : ''}><div class="st">${this.stars(r.stars)}</div>“${e(r.text)}” <i>— ${e(r.name)} ${r.icon}, to ${e(r.dest)}</i></div>`).join('') || '<p class="gz-empty">No reviews yet. Passengers write one as they board, or as they storm off.</p>';
    const crises = (Crises.log || []).slice(0, 5).map(c => `<li class="${c.good ? 'g' : 'b'}">${c.icon} <b>${e(c.title)}</b> — ${e(c.choice)} ${c.good ? '✅' : '💥'}</li>`).join('');
    if (!ed) { el.innerHTML = mast + `<div class="gz-body"><div class="gz-lead"><h2>FIRST EDITION AT THE TOP OF THE HOUR</h2><p>Our reporters are in the terminal, notebooks out. The first edition prints every three game hours, with the day's crises, records and your passengers' reviews.</p></div><div class="gz-side"><h3>Overheard in the terminal</h3>${reviews}</div></div>`; return; }
    const N = ed.numbers;
    el.innerHTML = mast + `<div class="gz-body">
      <div class="gz-lead"><h2>${e(ed.lead.headline)}</h2><p>${e(ed.lead.body)}</p>
        ${ed.briefs.map(b => `<h4>${e(b.headline)}</h4><p>${e(b.body)}</p>`).join('')}
        <h3>Letters to the editor</h3>${ed.letters.map(r => `<div class="gz-rv"><div class="st">${this.stars(r.stars)}</div>“${e(r.text)}” <i>— ${e(r.name)}, ${e(r.arch.toLowerCase())}</i></div>`).join('') || '<p class="gz-empty">The postbag was empty. Suspicious.</p>'}</div>
      <div class="gz-side">
        <div class="gz-box"><h3>By the numbers</h3><div class="gz-num"><span>Boarded</span><b>${N.boarded}</b><span>Flights</span><b>${N.flights}</b><span>Missed</span><b>${N.missed}</b><span>Satisfaction</span><b>${N.sat}%</b><span>Cash</span><b class="${N.money >= 0 ? 'up' : 'dn'}">${N.money >= 0 ? '+' : '−'}${fmt$(Math.abs(N.money))}</b><span>Reviews</span><b>${N.stars ? N.stars.toFixed(1) + ' ★' : '—'}</b></div></div>
        <div class="gz-box"><h3>Weather</h3><p>${e(ed.weather)}</p></div>
        ${crises ? `<div class="gz-box"><h3>Crisis desk</h3><ul class="gz-cr">${crises}</ul><p class="gz-small">Best streak: ${Crises.bestStreak} 🧊</p></div>` : ''}
        <div class="gz-box"><h3>Latest reviews</h3>${reviews}</div>
        <div class="gz-box ads"><h3>Classifieds</h3>${ed.ads.map(a => `<p>${e(a)}</p>`).join('')}</div>
      </div></div>`;
  },
};
// Résultat d'une crise : la carte montre l'issue quelques secondes
Bus.on('crisis:open', () => { StoryUI.result = null; StoryUI.resultT = 0; });
Bus.on('setScenario', () => { StoryUI.unread = 0; StoryUI.result = null; StoryUI.view = 0; StoryUI.dot(); });
Bus.on('crisis:resolved', r => { StoryUI.result = r; StoryUI.resultT = Date.now() + 9000; StoryUI._sig = null; });
Bus.on('gazette:edition', () => { StoryUI.unread++; StoryUI.dot(); if (StoryUI.gz?.classList.contains('open')) StoryUI.renderGazette(); });
// Chaque passager affiché porte une référence vers son état de jeu (pour le clic)
Bus.on('agent:spawn', (kind, a) => { if (kind === 'passenger' && a.mesh) a.mesh.userData.pax = a; });

// =============================================================================
// 12. UI MANAGER — HUD BUCK, bulles projetées, flux, modales
// =============================================================================
const State = { officeOpen: false, officeRoof: 0, speed: 1, cutaway: false, roof: 0, tilt: true, night: false, nightW: 0, unlocked: false };
function unlockModes() { State.unlocked = true; UI.refreshLocks(); }
Bus.on('tutorialWon', () => { if (!State.unlocked) { unlockModes(); UI.feed('🔓', 'All modes unlocked: Normal, Aliens, Zombies, Storm, Rush', 'gold'); } });
function toggleNight(force) {
  State.night = force ?? !State.night; SoundFX.whoosh(!State.night);
  const b = document.getElementById('btn-night'); b.textContent = State.night ? '☀️' : '🌙'; b.classList.toggle('on', State.night);
  UI.feed(State.night ? '🌙' : '☀️', State.night ? 'Night falls — the airport lights up' : 'Back to daylight', 'info');
}
const UI = {
  _helperBase: '',
  $: id => document.getElementById(id),
  init() {
    // Barre de construction verticale (droite) générée depuis catalog.json — 2 clics : catégorie → objet
    const MENUS = [
      { key: 'Business', icon: '🛍️', label: 'Business', grad: '#ffedd5,#fed7aa' },
      { key: 'Decor', icon: '🌿', label: 'Decor', grad: '#d1fae5,#a7f3d0' },
      { key: 'Building', icon: '🏗️', label: 'Building', grad: '#e0e7ff,#c7d2fe' },
      { key: 'Staff', icon: '👷', label: 'Staff', grad: '#fef3c7,#fde68a' },
    ];
    this.$('buildbar').innerHTML =
      `<button class="btn cat active" data-menu="Inspect" style="background:linear-gradient(#e0f2fe,#bae6fd)" title="Inspect / Move"><span class="em">👆</span><span class="nm">Inspect</span></button>`
      + MENUS.map(m => `<button class="btn cat" data-menu="${m.key}" style="background:linear-gradient(${m.grad})" title="${m.label}"><span class="em">${m.icon}</span><span class="nm">${m.label}</span></button>`).join('')
      + `<button class="btn cat" id="cat-contracts" style="background:linear-gradient(#e0e7ff,#a5b4fc)" title="Business Office: airline contracts [C]"><span class="em">📑</span><span class="nm">Contracts</span></button>`
      + `<button class="btn cat tool" data-tool="bulldoze" style="background:linear-gradient(#fee2e2,#fecaca)" title="Sell (50% refund)"><span class="em">🚜</span><span class="nm">Sell</span></button>`;
    const itemBtn = r => `<button class="btn fitem tool" data-tool="${r.Name}" style="background:${r.Tint}" title="${r.FullName}">
        <span class="em">${r.Icon}</span><span><div class="nm">${r.Label}</div><div class="sub">upkeep ${fmt$(r.UpkeepPerHour)}/h</div></span><span class="price">${fmt$(r.Cost)}</span></button>`;
    const staffRow = r => `<div class="fitem staff" data-staff="${r.Name}" style="background:${r.Tint}">
        <span class="em">${r.Icon}</span><span><div class="nm">${r.Label}</div><div class="sub">hire ${fmt$(r.Cost)} · ${fmt$(r.UpkeepPerHour)}/h</div></span>
        <span class="cnt" data-cnt="${r.Name}">0</span>
        <button class="btn sbtn fire" style="background:#94a3b8" title="Let one go">−</button><button class="btn sbtn hire" style="background:#10b981" title="Hire one">+</button></div>`;
    const STAFF_HELP = { staff_controller: 'tower: faster landing & pushback clearances (max 3)', staff_marshal: 'guides planes in: faster taxi', staff_baggage: 'tug: loads bags (planes wait for bags)', staff_fuel: 'refuels planes fast', staff_mechanic: 'inspects planes: no breakdowns', staff_parking: '+parking income', _: 'click anyone in the terminal to see their pay, efficiency and mood', staff_manager: 'works in the Business Office: better contracts', staff_vip: 'opens the VIP lounge', staff_checkin: 'one per check-in desk', staff_boarding: 'one per gate', staff_security: 'one per security lane', staff_info: 'opens an info desk', staff_janitor: 'litter & toilets' };
    const toolRow = (tool, icon, name, sub, bg) => `<button class="btn fitem tool" data-tool="${tool}" style="background:${bg}"><span class="em">${icon}</span><span><div class="nm">${name}</div><div class="sub">${sub}</div></span></button>`;
    this.$('flyout').innerHTML = `<div class="fsec" data-sec="Inspect"><div class="fly-title"><span>👆 Inspect</span><button class="btn icon-btn" data-close>✕</button></div>`
      + toolRow('select', '🔍', 'Inspect an item', 'Click a desk, shop or room: traffic, staff, assign agents', '#e0f2fe')
      + toolRow('move', '✋', 'Move an item', 'Pick it up, drop it elsewhere — free. Right-click cancels', '#ede9fe') + `</div>`
      + MENUS.map(m => `<div class="fsec" data-sec="${m.key}"><div class="fly-title"><span>${m.icon} ${m.label}</span><button class="btn icon-btn" data-close>✕</button></div>`
      + (m.key === 'Staff' ? ['Terminal', 'Ground'].map(grp => `<div class="sgrp">${grp === 'Terminal' ? '🏢 Terminal staff' : '🛫 Ground crew (airside)'}</div>` + CATALOG_ROWS.filter(r => r.Category === 'Staff' && r.Menu === grp).map(staffRow).join('')).join('')
        + `<div class="sub" style="font-size:10.5px;font-weight:800;color:#64748b;margin:8px 4px 0;line-height:1.45">${CATALOG_ROWS.filter(r => r.Category === 'Staff').map(r => `${r.Icon} ${STAFF_HELP[r.Name] ?? ''}`).join(' · ')}<br>👆 ${STAFF_HELP._}</div>`
        : CATALOG_ROWS.filter(r => r.Buildable && r.Menu === m.key).map(itemBtn).join('')) + `</div>`).join('');
    this.$('buildbar').querySelectorAll('.cat[data-menu]').forEach(b => b.onclick = () => this.openMenu(b.dataset.menu === this.menu ? null : b.dataset.menu));
    document.querySelectorAll('.tool[data-tool]').forEach(b => b.onclick = () => Build.setTool(b.dataset.tool));
    this.$('flyout').querySelectorAll('[data-close]').forEach(b => b.onclick = () => this.openMenu(null));
    this.$('insp').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) this.inspectAction(b.dataset.act); });
    this.$('flyout').querySelectorAll('.fitem.staff').forEach(row => {
      row.querySelector('.hire').onclick = () => Staff.hire(row.dataset.staff);
      row.querySelector('.fire').onclick = () => Staff.fire(row.dataset.staff);
    });
    this.$('btn-night').onclick = () => toggleNight();
    this.$('cat-contracts').onclick = () => this.toggleContracts();
    this.$('btn-tower').onclick = () => this.toggleTower();
    this.$('towerp').addEventListener('click', e => { const b = e.target.closest('[data-tw]'); if (!b) return; const a = b.dataset.tw;
      if (a === 'close') this.toggleTower(false); else { this.twTab = a; this._twSig = null; this.renderTower(); SoundFX.pop(560); } });
    this.$('contracts').addEventListener('click', e => { const b = e.target.closest('[data-ct]'); if (!b) return;
      const [act, n] = b.dataset.ct.split(':'); if (act === 'close') this.toggleContracts(false); else if (act === 'add') Contracts.sign(n); else if (act === 'rem') Contracts.drop(n); this.renderContracts(true); });
    // Sélecteur de scénarios
    const tabs = this.$('scenario-tabs');
    tabs.innerHTML = SCENARIO_ROWS.map(s => `<button class="btn tab" data-sc="${s.Name}" title="${s.Description}">${s.Icon} ${s.Label}</button>`).join('');
    // Scénarios verrouillés tant que le tutoriel n'est pas terminé ou passé
    tabs.querySelectorAll('.tab[data-sc]').forEach(b => b.onclick = () => {
      if (b.classList.contains('locked')) { SoundFX.error(); this.feed('🔒', 'Finish or skip the tutorial to unlock this mode', 'info'); return; }
      if (b.dataset.sc !== Scenario.def?.Name) Scenario.start(b.dataset.sc); this.toggleScen(false);
    });
    this.refreshLocks();
    this.$('fids-head').onclick = () => { const f = this.$('fids'); f.classList.toggle('open'); this.$('fids-caret').textContent = f.classList.contains('open') ? '▴' : '▾'; SoundFX.pop(520); };
    this.$('btn-alerts').onclick = () => { SoundFX.pop(500); this.closeInfo(); this.$('alerts-pop').classList.toggle('open'); this.$('ledger').classList.remove('open'); this._idle = null; this._alertSig = null; this.renderAlerts(); };
    this.$('btn-pax').onclick = () => this.openInfo('pax', 'btn-pax');
    this.$('btn-sat').onclick = () => this.openInfo('sat', 'btn-sat');
    this.$('ui-combo').onclick = () => this.openInfo('combo', 'ui-combo');
    this.$('info-x').onclick = () => this.closeInfo();
    this.$('btn-scen-restart').onclick = () => Scenario.start(Scenario.def.Name);
    this.$('banner').onclick = () => this.$('banner').classList.remove('show');
    this.$('btn-tut-min').onclick = () => { const c = this.$('tutorial'); c.classList.toggle('min'); this.$('btn-tut-min').textContent = c.classList.contains('min') ? '+' : '–'; };
    this.$('btn-tut-skip').onclick = () => { unlockModes(); Scenario.start('standard'); this.feed('🔓', 'All modes unlocked: Normal, Aliens, Zombies, Storm, Rush', 'gold'); };
    // Boutons
    this.$('btn-rotate').onclick = () => Build.rotate();
    this.$('btn-cancel').onclick = () => Build.setTool('select');
    this.$('scen-btn').onclick = () => this.toggleScen();
    this.$('btn-scen-close').onclick = () => this.toggleScen(false);
    this.$('btn-report').onclick = () => this.openReport();
    this.$('report').addEventListener('click', e => { if (e.target.closest('[data-rp=close]')) this.closeReport(); });
    this.$('btn-ledger').onclick = () => { SoundFX.pop(500); this.closeInfo(); this.$('ledger').classList.toggle('open'); this.$('alerts-pop').classList.remove('open'); };
    this.$('btn-close-ledger').onclick = e => { e.stopPropagation(); this.$('ledger').classList.remove('open'); };
    document.querySelectorAll('.sp[data-speed]').forEach(b => b.onclick = () => setSpeed(+b.dataset.speed));
    this.$('btn-sound').onclick = e => { e.stopPropagation(); this.$('sndmenu').classList.toggle('open'); };
    this.$('btn-mute-music').onclick = () => this.toggleMusic();
    this.$('btn-track-pause').onclick = () => this.toggleMusic();
    this.$('btn-track-next').onclick = () => { Music.next(); this.refreshSound(); this.feed('🎷', `Now playing: ${Music.name}`, 'info'); };
    this.$('btn-track-prev').onclick = () => { Music.prev(); this.refreshSound(); this.feed('🎷', `Now playing: ${Music.name}`, 'info'); };
    // mini-lecteur intégré à l'horloge (bas droite)

    this.$('btn-mute-sfx').onclick = () => { SoundFX.muted = !SoundFX.muted; if (!SoundFX.muted) SoundFX.pop(560); this.refreshSound(); };
    addEventListener('pointerdown', e => { if (!e.target.closest('#sndmenu, #btn-sound')) this.$('sndmenu').classList.remove('open'); });
    this.$('btn-tilt').onclick = () => { State.tilt = !State.tilt; tiltPass.uniforms.uOn.value = State.tilt ? 1 : 0; this.$('btn-tilt').style.opacity = State.tilt ? 1 : 0.5; Prefs.data.tilt = State.tilt; Prefs.save(); };
    this.$('btn-bailout').onclick = () => { Eco.money += CONFIG.economy.bailout; Sim.halted = false; this.closeModals(); SoundFX.cash(); this.feed('🏦', `Bailout granted (+${fmt$(CONFIG.economy.bailout)})`, 'gold'); };
    this.$('btn-restart').onclick = () => Scenario.start(Scenario.def.Name);
    this.$('btn-replay').onclick = () => Scenario.start(Scenario.def.Name);
    this.$('btn-free').onclick = () => Scenario.continueFree();
    this.$('btn-export').onclick = () => {
      const blob = new Blob([JSON.stringify(Grid.exportLayout(), null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'layout.json'; a.click(); URL.revokeObjectURL(a.href);
      this.feed('💾', 'layout.json exported (UE5 DataTable)', 'info');
    };
    document.querySelectorAll('.cam[data-cam]').forEach(b => b.onclick = () => cameraPreset(b.dataset.cam));
  },
  menu: null,
  openMenu(key) {
    this.menu = key; SoundFX.pop(key ? 600 : 420); if (key) this.closeInspect();
    this.$('flyout').classList.toggle('open', !!key);
    document.querySelectorAll('.fsec').forEach(e => e.classList.toggle('open', e.dataset.sec === key));
    document.querySelectorAll('.cat[data-menu]').forEach(e => e.classList.toggle('open', e.dataset.menu === key));
  },
  refreshStaff() { document.querySelectorAll('[data-cnt]').forEach(e => e.textContent = Staff.count(e.dataset.cnt)); },
  setTool(t) {
    document.querySelectorAll('.tool').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
    document.querySelector('.cat[data-menu="Inspect"]')?.classList.toggle('active', t === 'select' || t === 'move');
    if ((t === 'select' || t === 'bulldoze' || t === 'move') && this.menu) this.openMenu(null);
    if (t !== 'select') this.closeInspect();
    const h = this.$('build-helper'); h.classList.toggle('show', t !== 'select');
    const mv = Build.moving;
    this._helperBase = t === 'bulldoze' ? 'Click an item to sell it (50% refund) · right-click cancels'
      : t === 'move' ? (mv ? `Moving: ${mv.def.FullName} — click to drop it (free) · right-click puts it back` : 'Click an item to pick it up · right-click cancels')
      : t !== 'select' ? `Place: ${CATALOG[t].FullName} (${fmt$(CATALOG[t].Cost)}) · right-click cancels` : '';
    this.$('btn-rotate').style.display = t === 'bulldoze' || (t === 'move' && !mv) ? 'none' : '';
    renderer.domElement.style.cursor = t === 'select' ? '' : t === 'bulldoze' ? 'not-allowed' : t === 'move' && !mv ? 'grab' : 'crosshair';   // curseur = mode en cours
    this.helperReason('');
  },
  helperReason(r, good = false) { this.$('build-helper-text').innerHTML = this._helperBase + (r ? ` <b style="color:${good ? '#059669' : '#e11d48'}">· ${r}</b>` : ''); },
  setScenario(d) {
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.sc === d.Name));
    this.$('scen-title').textContent = `${d.Icon} ${d.Label}`; this.$('scen-cur').textContent = `${d.Icon} ${d.Label}`;
  },
  refreshUndo() { const n = Undo.stack.length, b = this.$('btn-undo'); if (!b) return; this.$('undo-n').textContent = n || ''; b.style.opacity = n ? 1 : 0.45; b.title = n ? `Undo: ${Undo.stack[n - 1].label} (Ctrl/Cmd+Z)` : 'Nothing to undo'; },
  toggleMusic() { Music.toggle(); this.refreshSound(); },
  refreshSound() {
    const m = Music.enabled, f = !SoundFX.muted;
    this.$('lbl-music').textContent = m ? 'ON' : 'OFF'; this.$('btn-mute-music').classList.toggle('off', !m);
    this.$('lbl-sfx').textContent = f ? 'ON' : 'OFF'; this.$('btn-mute-sfx').classList.toggle('off', !f);
    this.$('btn-sound').textContent = !m && !f ? '🔇' : !m || !f ? '🔉' : '🔊';
    this.$('lbl-track').textContent = `♪ ${Music.name}`; this.$('btn-track-pause').textContent = m ? '⏸' : '▶';
  },
  // ---------- tour de contrôle : tableau des vols du jour
  twOpen: false, twTab: 'today',
  toggleTower(force) {
    this.twOpen = force ?? !this.twOpen; this.$('towerp').classList.toggle('open', this.twOpen); this.$('btn-tower').classList.toggle('on', this.twOpen);
    if (this.twOpen) { if (this.ctOpen) this.toggleContracts(false); this.closeInspect(); this.renderTower(); } SoundFX.pop(this.twOpen ? 640 : 420);
  },
  renderTower() {
    if (!this.twOpen) return;
    const hm = m => m == null ? '—' : `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
    const today = Sim.flightLog.filter(l => l.day === Sim.day);
    const dep = today.filter(l => l.dep != null), late = dep.filter(l => l.late).length, canc = today.filter(l => l.cancelled).length, pax = dep.reduce((a, l) => a + (l.boarded || 0), 0);
    const status = l => {
      if (l.cancelled) return ['CANCELLED', 'st-bad'];
      if (l.dep != null) return l.late ? [`DEPARTED ${hm(l.dep)} · LATE`, 'st-late'] : [`DEPARTED ${hm(l.dep)}`, 'st-ok'];
      const f = l.f; if (!f) return ['—', 'st-dim'];
      if (f.blocked) return ['GATE BLOCKED 🛸', 'st-bad'];
      if (f.state === 'inbound') return ['LANDING', 'st-info'];
      if (f.state === 'boarding') return Sim.time > f.deadline ? ['DELAYED', 'st-late'] : f.plane.phase === 'parked' ? ['BOARDING', 'st-ok'] : ['TAXIING', 'st-info'];
      return ['PUSHBACK', 'st-ok'];
    };
    let rows = '';
    if (this.twTab === 'today') {
      rows = [...today].reverse().map(l => { const [t, c] = status(l); const f = l.f; const pb = l.dep != null ? `${l.boarded}/${l.target}` : f ? `${f.boarded}/${f.paxTarget}` : '—';
        return `<tr><td>${hm(l.sched)}</td><td>${l.icon} ${l.code}</td><td>${l.airline}</td><td class="dst">${l.dest}</td><td>${l.gate === '—' ? '—' : 'G' + l.gate}</td><td>${pb}</td><td class="${c}">${t}</td></tr>`; }).join('');
      rows = `<table><tr><th>Dep.</th><th>Flight</th><th>Airline</th><th>Destination</th><th>Gate</th><th>Pax</th><th>Status</th></tr>${rows || '<tr><td colspan="7" class="st-dim">No flight yet today</td></tr>'}</table>`;
    } else {
      // Prochains vols : file d'attente (holding) + estimation d'après les contrats
      const up = Contracts.pending.map(r => ({ t: Sim.clockMin, a: r.c.a, hold: true }));
      for (const c of Contracts.list) { if (!c.planes) continue; const every = c.a.RotationSec / c.planes; let next = (1 - c.acc) * every;
        for (let k = 0; k < 4 && next < 240; k++, next += every) up.push({ t: Sim.clockMin + next * CONFIG.time.gameMinPerSimSec, a: c.a }); }
      up.sort((a, b) => a.t - b.t);
      rows = `<table><tr><th>Arr.</th><th>Airline</th><th>Type</th><th>Pax</th><th>Status</th></tr>${up.slice(0, 14).map(u => `<tr><td>${hm(u.t)}</td><td>${u.a.Icon} ${u.a.Label}</td><td>${u.a.Express ? 'EXPRESS' : 'REGULAR'}</td><td>${u.a.PaxMin}–${u.a.PaxMax}</td><td class="${u.hold ? 'st-late' : 'st-info'}">${u.hold ? 'HOLDING — NO FREE GATE' : 'SCHEDULED'}</td></tr>`).join('') || '<tr><td colspan="5" class="st-dim">No contract: sign airlines in the Business Office</td></tr>'}</table>`;
    }
    const sig = this.twTab + '|' + rows; if (sig === this._twSig) return; this._twSig = sig;
    this.$('towerp').innerHTML = `<div class="tw-head">🗼 Control tower · ${CONFIG.time.days[Sim.day % 7]}<button class="x" data-tw="close">✕</button></div>
      <div class="tw-stats"><span>Flights today <b>${today.filter(l => !l.cancelled).length}</b></span><span>Departed <b>${dep.length}</b></span><span>Late <b>${late}</b></span><span>Cancelled <b>${canc}</b></span><span>Pax flown <b>${pax}</b></span></div>
      <div class="tw-tabs"><button class="tw-tab ${this.twTab === 'today' ? 'on' : ''}" data-tw="today">Today's flights</button><button class="tw-tab ${this.twTab === 'next' ? 'on' : ''}" data-tw="next">Next arrivals</button></div>
      <div class="tw">${rows}</div>`;
  },
  // ---------- rapport financier complet (plein écran flottant)
  rpOpen: false,
  openReport() { this.rpOpen = true; this.$('ledger').classList.remove('open'); this.$('report').classList.add('open'); SoundFX.pop(640); this.renderReport(true); },
  closeReport() { this.rpOpen = false; this.$('report').classList.remove('open'); SoundFX.pop(420); },
  renderReport(force = false) {
    if (!this.rpOpen) return; this._rpT = (this._rpT || 0) + 1; if (!force && this._rpT % 5) return;   // ~1 s
    const L = Eco.ledger, rev = L.flights + L.shops + L.parking + L.bonuses, cost = L.upkeep + L.wages + L.penalties, items = [...Grid.items.values()];
    const sign = v => (v >= 0 ? '+' : '-') + fmt$(Math.abs(v)), cls = v => v >= 0 ? 'pos' : 'neg';
    const kpi = (k, v, c = '') => `<div class="kpi"><div class="k">${k}</div><div class="v ${c}">${v}</div></div>`;
    const bars = (rows, color) => { const mx = Math.max(1, ...rows.map(r => r[1])); return rows.map(([k, v, sub]) => `<div class="hbar"><span>${k}</span><span class="tr"><i style="width:${v / mx * 100}%;background:${color}"></i></span><span class="n">${fmt$(v)}${sub ? `<div style="font-size:10px;color:#94a3b8">${sub}</div>` : ''}</span></div>`).join(''); };
    // courbe de trésorerie (SVG)
    const H = Eco.history, W = 860, Hh = 170, pad = 30, vals = H.map(h => h.money), mn = Math.min(0, ...vals), mx = Math.max(...vals, 1);
    const X = i => pad + (H.length < 2 ? 0 : i / (H.length - 1) * (W - pad * 2)), Y = v => Hh - 20 - (v - mn) / (mx - mn || 1) * (Hh - 40);
    const line = H.map((h, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(h.money).toFixed(1)}`).join(' ');
    const area = H.length > 1 ? `${line} L${X(H.length - 1).toFixed(1)},${Y(mn)} L${X(0)},${Y(mn)} Z` : '';
    const chart = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" height="${Hh}" style="display:block">
      <line x1="${pad}" x2="${W - pad}" y1="${Y(0)}" y2="${Y(0)}" stroke="#cbd5e1" stroke-dasharray="4 4"/>
      <path d="${area}" fill="#10b98122"/><path d="${line}" fill="none" stroke="#10b981" stroke-width="3" stroke-linejoin="round"/>
      ${H.map((h, i) => `<circle cx="${X(i)}" cy="${Y(h.money)}" r="2.5" fill="${h.net >= 0 ? '#10b981' : '#ef4444'}"><title>Hour ${h.h}: ${fmt$(h.money)} (${sign(h.net)}/h)</title></circle>`).join('')}
      <text x="${pad}" y="14" font-size="11" font-weight="800" fill="#64748b">${fmt$(mx)}</text><text x="${pad}" y="${Hh - 4}" font-size="11" font-weight="800" fill="#64748b">${fmt$(mn)}</text>
      <text x="${W - pad}" y="${Hh - 4}" text-anchor="end" font-size="11" font-weight="800" fill="#64748b">${H.length - 1} game hour(s)</text></svg>`;
    // revenus par commerce / type
    const byType = {}; items.forEach(i => { if (!i.revenue) return; byType[i.type] = byType[i.type] || [0, 0]; byType[i.type][0] += i.revenue; byType[i.type][1]++; });
    const shopRows = Object.entries(byType).sort((a, b) => b[1][0] - a[1][0]).map(([t, [v, n]]) => [`${CATALOG[t].Icon} ${CATALOG[t].Label}`, v, `${n} built`]);
    const airRows = Contracts.list.filter(c => c.revenue || c.planes).sort((a, b) => (b.revenue || 0) - (a.revenue || 0)).map(c => [`${c.a.Icon} ${c.a.Label}`, c.revenue || 0, `${c.planes} plane(s) · ${c.flights} flights`]);
    // entretien par type d'objet
    const up = {}; items.forEach(i => { up[i.type] = up[i.type] || [0, 0]; up[i.type][0]++; up[i.type][1] += i.def.UpkeepPerHour; });
    const upRows = Object.entries(up).filter(([, [, v]]) => v > 0).sort((a, b) => b[1][1] - a[1][1]).map(([t, [n, v]]) => `<tr><td>${CATALOG[t].Icon} ${CATALOG[t].Label}</td><td class="r">${n}</td><td class="r">${fmt$(CATALOG[t].UpkeepPerHour)}</td><td class="r"><b>${fmt$(v)}/h</b></td></tr>`).join('');
    // salaires par métier
    const st = {}; Staff.list.forEach(s => { st[s.type] = st[s.type] || { n: 0, w: 0, m: 0, e: 0 }; const o = st[s.type]; o.n++; o.w += Staff.wage(s); o.m += s.morale; o.e += Staff.eff(s); });
    const stRows = Object.entries(st).sort((a, b) => b[1].w - a[1].w).map(([t, o]) => `<tr><td>${CATALOG[t].Icon} ${CATALOG[t].Label}</td><td class="r">${o.n}</td><td class="r">${fmt$(o.w / o.n)}</td><td class="r">${Math.round(o.e / o.n * 100)}%</td><td class="r">${Math.round(o.m / o.n)}%</td><td class="r"><b>${fmt$(o.w)}/h</b></td></tr>`).join('');
    const log = Sim.flightLog, flown = log.filter(l => l.dep != null), late = flown.filter(l => l.late).length;
    if (force) this.$('report').innerHTML = `<div class="rp-head"><span style="font-size:28px">📊</span><span class="ttl">Financial report · ${Scenario.def?.Label ?? ''}</span><span class="sub" style="font-weight:800;color:#64748b">live — updates every second</span><button class="btn icon-btn" data-rp="close" title="Close [Esc]">✕</button></div><div id="rp-body"></div>`;
    this.$('rp-body').innerHTML = `<div class="rp-kpis">${kpi('Cash', fmt$(Eco.money), Eco.money < 0 ? 'neg' : '')}${kpi('Net result', sign(Eco.net), cls(Eco.net))}${kpi('Revenue', fmt$(rev), 'pos')}${kpi('Costs', fmt$(cost), 'neg')}${kpi('Last hour', sign(Eco.lastHourNet) + '/h', cls(Eco.lastHourNet))}</div>
      <div class="rp-card wide"><h3>💰 Cash over time (one dot per game hour — red = losing money that hour)</h3>${chart}</div>
      <div class="rp-grid" style="margin-top:12px">
        <div class="rp-card"><h3>📈 Revenue by source</h3>${bars([['✈️ Flight fees', L.flights], ['☕ Shops & services', L.shops], ['🚗 Parking', L.parking], ['🏆 Bonuses', L.bonuses]], '#10b981')}</div>
        <div class="rp-card"><h3>📉 Costs by source</h3>${bars([['🏗️ Building upkeep', L.upkeep], ['👷 Staff wages', L.wages], ['⏱️ Penalties', L.penalties]], '#ef4444')}
          <div class="sub" style="margin-top:6px;color:#64748b">Now: ${fmt$(Eco.buildingUpkeep())}/h upkeep + ${fmt$(Staff.wages())}/h wages = <b>${fmt$(Eco.upkeepRate())}/h</b></div></div>
        <div class="rp-card"><h3>🛫 Revenue by airline</h3>${airRows.length ? bars(airRows, '#6366f1') : '<div class="sub">No airline under contract yet.</div>'}
          <div class="sub" style="margin-top:6px;color:#64748b">${flown.length} flights flown · ${late} late · ${log.filter(l => l.cancelled).length} cancelled · ${flown.reduce((a, l) => a + (l.boarded || 0), 0)} passengers</div></div>
        <div class="rp-card"><h3>🛍️ Revenue by business</h3>${shopRows.length ? bars(shopRows, '#f59e0b') : '<div class="sub">No shop has earned anything yet.</div>'}</div>
        <div class="rp-card"><h3>🏗️ Upkeep per hour by building</h3><table class="rtab"><tr><th>Item</th><th class="r">Count</th><th class="r">Each</th><th class="r">Total</th></tr>
          <tr><td>🏢 Terminal (fixed)</td><td class="r">1</td><td class="r">${fmt$(CONFIG.economy.baseUpkeepPerHour)}</td><td class="r"><b>${fmt$(CONFIG.economy.baseUpkeepPerHour)}/h</b></td></tr>${upRows}</table></div>
        <div class="rp-card"><h3>👷 Payroll by job</h3>${stRows ? `<table class="rtab"><tr><th>Job</th><th class="r">Staff</th><th class="r">Avg pay</th><th class="r">Efficiency</th><th class="r">Mood</th><th class="r">Total</th></tr>${stRows}</table>` : '<div class="sub">Nobody hired yet.</div>'}</div>
      </div>`;
  },
  ctOpen: false,
  toggleContracts(force) {
    this.ctOpen = force ?? !this.ctOpen; this.$('contracts').classList.toggle('open', this.ctOpen); this.$('cat-contracts').classList.toggle('open', this.ctOpen);
    if (this.ctOpen) { this.openMenu(null); this.closeInfo(); if (this.twOpen) this.toggleTower(false); if (this.scenOpen) this.toggleScen(false); this.renderContracts(true); } SoundFX.pop(this.ctOpen ? 640 : 420);
  },
  renderContracts(full = false) {
    if (!this.ctOpen) return;
    const el = this.$('contracts'), tut = !Sim.sc || Sim.sc.StartEmpty, cap = Contracts.capacity(), C = CONFIG.contracts;
    const col = l => l < 0.75 ? '#22c55e' : l <= 1 ? '#f59e0b' : '#ef4444';
    if (full || !el.dataset.built) {
      el.dataset.built = '1';
      el.innerHTML = `<div class="ct-head"><span style="font-size:24px">📑</span><span class="ttl">Business Office · airline contracts</span><button class="btn icon-btn" data-ct="close">✕</button></div>
        ${tut ? '<div class="advice warn">🔒 Contracts open after the tutorial. Finish or skip it to sign airlines.</div>' : ''}
        <div class="gauges">${cap.rows.map(r => `<div class="gauge"><div class="gt"><span>${r.icon} ${r.label}</span><span id="g-${r.key}-p"></span></div><div class="gbar"><i id="g-${r.key}-b"></i></div><div class="gs" id="g-${r.key}-s"></div></div>`).join('')}</div>
        <div class="advice" id="ct-advice"></div>
        <div class="advice ${Staff.hasManager() ? 'ok' : 'warn'}">${Staff.hasManager() ? '💼 Your Business manager negotiates for you: +15% fees per flight, +25% signing bonuses, relations improve 2× faster, airlines stay patient 2× longer in holding.' : '💼 No Business manager yet. Hire one (Staff tab or Business Office) for +15% fees, +25% bonuses and happier airlines.'}</div>
        <div class="sub" style="font-size:10.5px;color:#64748b;font-weight:800">Each plane under contract flies one round trip every few minutes. More planes = more fees, but if gates or desks saturate, flights hold, run late and the airline gets upset.</div>
        ${Contracts.list.map(c => { const a = c.a, met = Contracts.reqMet(a);
          return `<div class="al-card"><span class="logo" style="background:#${a.Color.toString(16).padStart(6, '0')}33">${a.Icon}</span>
            <div><div class="nm">${a.Label} <span style="color:#94a3b8;font-size:10.5px">${a.Code}</span> ${a.Express ? '<span class="req ok">⚡ express</span>' : ''} ${a.Requires ? `<span class="req ${met ? 'ok' : ''}">${met ? '✅' : '🔒'} ${Contracts.reqLabel(a)}</span>` : ''}</div>
              <div class="tg">${a.Tagline}</div>
              <div class="meta">🧳 ${a.PaxMin}–${a.PaxMax} pax · 👑 ${Math.round(a.VipChance * 100)}% VIP · 💵 ${fmt$(a.Fee)}/flight · ✍️ +${fmt$(a.SignBonus)} per plane</div>
              <div class="meta" id="ct-${a.Name}-m"></div></div>
            <div class="planes"><button class="btn sbtn" data-ct="rem:${a.Name}" style="background:#94a3b8" title="Remove a plane (break fee ${fmt$(a.BreakFee)})">−</button><span class="n" id="ct-${a.Name}-n"></span>
              <button class="btn sbtn" data-ct="add:${a.Name}" style="background:#10b981" title="Add a plane">+</button></div></div>`; }).join('')}`;
    }
    for (const r of cap.rows) {
      this.$(`g-${r.key}-p`).textContent = `${Math.round(r.load * 100)}%`; this.$(`g-${r.key}-p`).style.color = col(r.load);
      const b = this.$(`g-${r.key}-b`); b.style.width = Math.min(100, r.load * 100) + '%'; b.style.background = col(r.load);
      this.$(`g-${r.key}-s`).textContent = `${r.demand.toFixed(r.unit === 'pax/h' ? 0 : 1)} / ${r.cap.toFixed(r.unit === 'pax/h' ? 0 : 1)} ${r.unit}`;
    }
    const adv = this.$('ct-advice'), w = cap.worst, hold = Contracts.pending.length;
    const boardMsg = cap.boardStaffed < cap.gates ? ` · 🎫 ${cap.boardStaffed}/${cap.gates} gates have a boarding agent.` : '';
    if (!cap.planes) { adv.className = 'advice warn'; adv.textContent = '✈️ No planes under contract: no traffic, no income. Sign an airline below.'; }
    else if (w.load > 1) { adv.className = 'advice bad'; adv.textContent = `⛔ Overloaded: ${w.label} at ${Math.round(w.load * 100)}%. ${w.fix} — or remove a plane.${hold ? ` ${hold} flight(s) holding.` : ''}${boardMsg}`; }
    else if (w.load >= 0.75) { adv.className = 'advice warn'; adv.textContent = `⚠️ Near capacity — bottleneck: ${w.label} (${Math.round(w.load * 100)}%). ${w.fix} before signing more.${boardMsg}`; }
    else { adv.className = 'advice ok'; adv.textContent = `✅ Room to grow: about ${Math.max(1, cap.room)} more plane(s) before ${w.label} becomes the bottleneck.${boardMsg}`; }
    for (const c of Contracts.list) {
      const n = this.$(`ct-${c.a.Name}-n`); if (!n) continue; n.textContent = `${c.planes} ✈️`;
      const mood = c.rel >= 70 ? '😊' : c.rel >= 45 ? '😐' : '😠', rc = c.rel >= 70 ? '#22c55e' : c.rel >= 45 ? '#f59e0b' : '#ef4444';
      const fh = c.planes ? (c.planes / c.a.RotationSec * 60 / CONFIG.time.gameMinPerSimSec).toFixed(1) : '0';
      this.$(`ct-${c.a.Name}-m`).innerHTML = `${mood} relation <span class="rel"><i style="width:${c.rel}%;background:${rc}"></i></span> · ${fh} flights/h · flown ${c.flights} · late ${c.late}${c.cancelled ? ` · cancelled ${c.cancelled}` : ''}${c.rel < C.leaveAt + 10 && c.planes ? ' · <b style="color:#dc2626">about to pull a plane!</b>' : ''}`;
    }
  },
  scenOpen: false,
  toggleScen(force) { this.scenOpen = force ?? !this.scenOpen; if (this.scenOpen && this.ctOpen) this.toggleContracts(false); this.$('scen-drop').classList.toggle('open', this.scenOpen); this.$('scen-btn').classList.toggle('open', this.scenOpen); SoundFX.pop(this.scenOpen ? 620 : 420); },
  // ---------- popups d'info des stats du bas (valise, smiley, combo)
  infoMode: null,
  openInfo(mode, anchor) {
    const pop = this.$('info-pop');
    if (this.infoMode === mode) { this.closeInfo(); return; }
    this.infoMode = mode; this.$('alerts-pop').classList.remove('open'); this.$('ledger').classList.remove('open');
    const r = this.$(anchor).getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(innerWidth - 400, r.left - 20)) + 'px';
    pop.classList.add('open'); SoundFX.pop(560); this.renderInfo();
  },
  closeInfo() { this.infoMode = null; this.$('info-pop').classList.remove('open'); },
  renderInfo() {
    const m = this.infoMode; if (!m) return;
    const S = Sim.stats, P = Sim.passengers.filter(p => !p.dead), row = (k, v, cls = '') => `<div class="kv"><span>${k}</span><b class="${cls}">${v}</b></div>`;
    let title = '', html = '';
    if (m === 'pax') {
      title = '🧳 Passengers & flights';
      const flow = CONFIG.pax.flow, g = { arriving: 0, desks: 0, shops: 0, gate: 0, boarding: 0, leaving: 0 };
      for (const p of P) {
        if (p.state === 'outside' && !p.inside) g.arriving++;
        else if (p.state === 'leaving') g.leaving++;
        else if (p.state === 'boarding') g.boarding++;
        else if (p.state === 'to_gate' || p.state === 'at_gate') g.gate++;
        else if (p.flowStep < flow.length) g.desks++;
        else g.shops++;
      }
      const tot = Math.max(1, P.length), seg = (n, c) => `<i style="width:${n / tot * 100}%;background:${c}"></i>`;
      html = row('Boarded so far', S.boarded) + row('In the airport now', `${P.length} / ${CONFIG.pax.maxInTerminal}`) + row('VIPs inside', P.filter(p => p.vip).length)
        + row('Missed their flight', S.missed, S.missed ? 'neg' : '') + row('Scared away or abducted', S.lost, S.lost ? 'neg' : '')
        + `<div class="sect">Where are they?</div><div class="ibar">${seg(g.arriving, '#94a3b8')}${seg(g.desks, '#6366f1')}${seg(g.shops, '#f97316')}${seg(g.gate, '#fbbf24')}${seg(g.boarding, '#10b981')}${seg(g.leaving, '#ef4444')}</div>`
        + `<div style="font-size:11px;font-weight:800;color:#475569">⚪ arriving ${g.arriving} · 🟣 check-in & security ${g.desks} · 🟠 shops & rest ${g.shops} · 🟡 at the gate ${g.gate} · 🟢 boarding ${g.boarding} · 🔴 leaving ${g.leaving}</div>`;
      const fl = Sim.flights.filter(f => f.state !== 'gone').sort((a, b) => a.deadline - b.deadline).slice(0, 6);
      html += `<div class="sect">Flights</div>` + (fl.length ? `<table class="ftab">${fl.map(f => { const left = f.deadline - Sim.time, late = f.state === 'boarding' && left < 0;
        return `<tr><td>${f.type === 'express' ? '⚡' : f.type === 'diverted' ? '⛈️' : '✈️'} <b>${f.code}</b></td><td>G${f.gate.idx + 1}</td><td>${f.boarded} / ${f.paxTarget} 🧳</td><td class="${late ? 'neg' : ''}">${f.state === 'inbound' ? 'landing' : f.state === 'departing' ? 'departing' : !isFinite(left) ? '—' : late ? `late ${Math.round(-left)}s` : `${Math.round(left)}s left`}</td></tr>`; }).join('')}</table>` : '<div class="sub">No flight right now.</div>');
      const q = [...Grid.items.values()].filter(i => CONFIG.pax.flow.includes(i.def.NeedType)).reduce((a, i) => a + i.queue.length, 0);
      html += `<div class="tipline">💡 ${q > 6 ? `${q} people queue at check-in/security: add a desk or assign an agent.` : g.gate > 8 && !Staff.count('staff_boarding') ? 'Lots of people at the gates: a Boarding agent speeds things up.' : 'Passengers who arrive early spend time (and money) in shops and cafés.'}</div>`;
    } else if (m === 'sat') {
      title = '😊 Satisfaction';
      const happy = P.filter(p => p.sat >= 70).length, mid = P.filter(p => p.sat >= 40 && p.sat < 70).length, sad = P.filter(p => p.sat < 40).length, tot = Math.max(1, P.length);
      const queued = P.filter(p => p.state === 'queued' || p.state === 'wait_service').length, wc = [...Grid.items.values()].find(i => i.type === 'toilets');
      const unstaffed = [...Grid.items.values()].filter(i => i.def.StaffType && !Staff.isStaffed(i)).length, plants = [...Grid.items.values()].filter(i => i.type === 'plant').length;
      const late = Sim.flights.filter(f => f.state === 'boarding' && Sim.time > f.deadline).length;
      html = row('Average', `${Math.round(Sim.satisfaction)}%`)
        + `<div class="ibar"><i style="width:${happy / tot * 100}%;background:#22c55e"></i><i style="width:${mid / tot * 100}%;background:#facc15"></i><i style="width:${sad / tot * 100}%;background:#ef4444"></i></div>`
        + `<div style="font-size:11px;font-weight:800;color:#475569">😊 happy ${happy} · 😐 so-so ${mid} · 😟 unhappy ${sad}</div>`
        + `<div class="sect">What is affecting it right now</div>`
        + row('🐌 Waiting in a queue', queued, queued > 5 ? 'neg' : '') + row('🗑️ Litter on the floor', Sim.litter.length, Sim.litter.length > 4 ? 'neg' : '')
        + row('🚻 Toilet cleanliness', wc ? `${Math.round(wc.clean)}%` : '—', wc && wc.clean < CONFIG.hygiene.dirtyAt ? 'neg' : '') + row('🔒 Posts without an agent', unstaffed, unstaffed ? 'neg' : '')
        + row('⏱️ Late flights', late, late ? 'neg' : '') + row('🌿 Plants (comfort aura)', plants, plants ? 'pos' : '');
      html += `<div class="tipline">💡 Shorter queues (more desks + agents), cafés and benches for people with time to spare, plants near queues, clean floors and toilets. Passengers above 70% feed the combo.</div>`;
    } else if (m === 'combo') {
      title = '🔥 Happiness combo';
      const T = CONFIG.combo.tiers, next = T[Combo.tier + 1];
      const atGate = P.filter(p => p.state === 'to_gate' || p.state === 'at_gate' || p.state === 'boarding');
      html = row('Current streak', Combo.count) + row('Multiplier', `×${Combo.mult}`, Combo.tier ? 'pos' : '') + row('Best streak', Combo.best)
        + `<div class="tier">${T.map((t, i) => `<div class="${i === Combo.tier ? 'on' : ''}">${t.at}+<br>×${t.mult}</div>`).join('')}</div>`
        + (next ? `<div class="sub" style="margin-top:4px">${next.at - Combo.count} more happy passenger(s) for ×${next.mult}</div>` : '<div class="sub" style="margin-top:4px">Top tier reached!</div>')
        + `<div class="sect">How it works</div><div style="font-size:11.5px;color:#475569">Each passenger who boards with <b>70%+</b> satisfaction adds 1. One boarding below <b>40%</b>, or an alien abduction, resets it. The multiplier boosts boarding fees and shop revenue.</div>`
        + `<div class="sect">Heading to the planes now</div>` + row('😊 Will add to the streak', atGate.filter(p => p.sat >= CONFIG.combo.happyAt).length, 'pos') + row('😟 Will break it', atGate.filter(p => p.sat < CONFIG.combo.breakAt).length, 'neg');
    }
    this.$('info-title').textContent = title; this.$('info-body').innerHTML = html;
  },

  refreshLocks() { document.querySelectorAll('.tab[data-sc]').forEach(b => { const lock = !State.unlocked && b.dataset.sc !== 'tutorial'; b.classList.toggle('locked', lock); b.innerHTML = b.innerHTML.replace(/^🔒 /, ''); if (lock) b.innerHTML = '🔒 ' + b.innerHTML; }); },
  // ---------- popup « Alerts » : problèmes en cours (avec humour) + conseils du scénario
  SCEN_TIPS: {
    zombies: '🧟 <b>Zombie evacuation.</b> Click zombies to bonk them (+$40). Every passenger you board counts as evacuated, so keep desks staffed and gates moving. Panicking travellers drop what they were doing.',
    ufo: '🛸 <b>Alien visit.</b> Click the saucer 3 times to chase it (+$300). It only beams up what is <i>outside</i>: cars and travellers on the forecourt. If it hovers over a gate, boarding stops for 9 s.',
    storm: '⛈️ <b>Storm.</b> Diverted flights land with shaken passengers: cafés, restaurants and benches comfort them (×1.6 satisfaction). Keep a gate free for them.',
  },
  IDLE_LINES: ['All clear. Even the pigeons are on time.', 'No alerts. Suspicious. Very suspicious.', 'Everything is fine. The coffee machine says hi.', 'Nothing to report. The janitor is polishing the same tile for fun.', 'Quiet terminal. Someone is napping on a bench, and that is OK.'],
  renderAlerts() {
    const pop = this.$('alerts-pop'); if (!pop.classList.contains('open')) return;
    const tip = this.SCEN_TIPS[Events.type], iss = Sim.issues || [];
    const sig = (Events.type) + '|' + iss.map(i => i.key + i.funny).join('|'); if (sig === this._alertSig) return; this._alertSig = sig;
    if (!this._idle) this._idle = pick(this.IDLE_LINES);
    pop.innerHTML = `<h4><span>⚠️ What's going on</span><span class="btn" data-x style="cursor:pointer">✕</span></h4>`
      + (tip ? `<div class="tipbox">${tip}</div>` : '')
      + (iss.length ? iss.map(i => `<div class="al"><span style="font-size:18px">${i.icon}</span><div><div class="t">${i.funny}</div>${i.go ? `<button class="btn tip golink" data-go="${i.go}">👉 ${i.tip} ›</button>` : `<div class="tip">👉 ${i.tip}</div>`}</div></div>`).join('')
        : `<div class="al"><span style="font-size:18px">😌</span><div class="t">${this._idle}</div></div>`);
    pop.querySelector('[data-x]').onclick = () => pop.classList.remove('open');
    pop.querySelectorAll('[data-go]').forEach(b => b.onclick = () => this.goTo(b.dataset.go));
  },
  /** Lien bleu d'une alerte → ouvre directement le bon menu / la bonne fiche, élément en surbrillance */
  goTo(go) {
    const [kind, a, b] = go.split(':'); this.$('alerts-pop').classList.remove('open');
    const flash = el => { if (!el) return; el.classList.add('pulse'); setTimeout(() => el.classList.remove('pulse'), 4000); };
    if (kind === 'menu') {
      Build.setTool('select'); this.openMenu(a);
      flash(a === 'Staff' ? document.querySelector(`[data-staff="${b}"] .hire`) : document.querySelector(`.fitem[data-tool="${b}"]`));
    } else if (kind === 'inspect') {
      const it = Grid.items.get(a); if (!it) return; Build.setTool('select'); setCutaway(true); this.inspect(it); flash(document.querySelector('#insp [data-act=assign]'));
    } else if (kind === 'cam') cameraPreset(a);
  },
  // ---------- panneau Inspect (trafic, personnel, actions)
  inspItem: null,
  inspect(it) {
    this.inspItem = it; Build.select(it); this.openMenu(null); this._inspSig = null;
    this.$('insp').classList.add('open'); this.renderInspect(); SoundFX.pop(640);
  },
  closeInspect() { if (!this.inspItem) return; if (this.inspItem.warehouse) State.warehouseOpen = false; if (this.inspItem.towerB) State.towerOpen = false; if (this.inspItem.bagDrop) State.bagDropOpen = false; camFollow = null; this.inspItem = null; Build.select(null); this.$('insp').classList.remove('open'); },
  renderInspect() {
    const it = this.inspItem; if (!it) return;
    if (it.office) { this.renderOffice(); return; }
    if (it.warehouse) { this.renderWarehouse(); return; }
    if (it.towerB) { this.renderTowerBuilding(); return; }
    if (it.bagDrop) { this.renderBagDrop(); return; }
    if (it.staff) { this.renderStaff(); return; }
    if (it.pax) { StoryUI.renderPax(); return; }   // fiche passager (personnalité, pensées, avis)
    if (!it.alive) { this.closeInspect(); return; }
    const d = it.def, st = d.StaffType ? CATALOG[d.StaffType] : null, ag = st ? Staff.assignedTo(it) : null;
    const sig = `${it.id}|${!!ag}|${!!it.noStaff}|${Staff.list.some(s => s.type === d.StaffType && !s.post)}`;
    if (sig !== this._inspSig) {
      this._inspSig = sig;
      const free = st && Staff.list.some(s => s.type === d.StaffType && !s.post);
      const btns = [];
      if (st) btns.push(ag ? `<button class="btn ibtn" data-act="release" style="background:#94a3b8">↩️ Release agent</button>`
        : `<button class="btn ibtn" data-act="assign" style="background:#10b981">${st.Icon} Assign ${st.Label.toLowerCase()}${free ? '' : ` (hire ${fmt$(st.Cost)})`}</button>`);
      if (!it.fixed) btns.push(`<button class="btn ibtn" data-act="move" style="background:#6366f1">✋ Move</button>`, `<button class="btn ibtn" data-act="sell" style="background:#ef4444">🚜 Sell +${fmt$(Math.floor(d.Cost * CONFIG.economy.refundRatio))}</button>`);
      this.$('insp').innerHTML = `<div class="hd"><span class="em" style="background:${d.Tint}">${d.Icon}</span><div style="flex:1"><div class="ttl">${d.FullName}</div><div class="sub">${it.fixed ? 'Part of the building' : `${d.Category} · upkeep ${fmt$(d.UpkeepPerHour)}/h`}</div></div><button class="btn icon-btn" data-act="close">✕</button></div>
        <div id="insp-kv"></div>${st ? '<div class="staffcard" id="insp-staff"></div>' : ''}<div class="ibtns">${btns.join('')}</div>`;
    }
    const used = it.slots.filter(Boolean).length, kv = [];
    if (it.slots.length) kv.push(['In use', `${used} / ${it.slots.length}`], ['Queue', it.queue.length]);
    if (d.NeedType !== 'none') kv.push(['Served', it.served || 0]);
    if (d.Revenue > 0) kv.push(['Revenue', fmt$(it.revenue || 0)]);
    if (it.type === 'toilets') kv.push(['Cleanliness', `${Math.round(it.clean)}%${it.clean < CONFIG.hygiene.dirtyAt ? ' 🤢' : ''}`]);
    if (it.type === 'secroom' || it.type === 'closet') { const ty = it.type === 'secroom' ? ['staff_security'] : ['staff_checkin', 'staff_boarding', 'staff_info', 'staff_janitor'];
      kv.push(['Resting here', Staff.list.filter(s => ty.includes(s.type) && !s.post && s.state !== 'to_task' && s.state !== 'working').length]); }
    if (d.LitterRadius > 0) kv.push(['Catches litter within', `${d.LitterRadius} m`]);
    if (d.ComfortRadius > 0) kv.push(['Comfort aura', `${d.ComfortRadius} m`]);
    if (st) kv.push(['Status', Staff.isStaffed(it) ? '🟢 Open' : d.NoStaffMode === 'slow' ? '🟠 Half speed' : '🔴 Closed']);
    const box = this.$('insp-kv'); if (box) box.innerHTML = kv.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
    const sc = this.$('insp-staff');
    if (sc) sc.innerHTML = ag ? `<span style="font-size:20px">${st.Icon}</span><div><div style="font-weight:900">${st.FullName}</div><div class="sub">${ag.state === 'at_post' ? 'On duty' : 'On the way…'} · ${fmt$(st.UpkeepPerHour)}/h</div></div>`
      : `<span style="font-size:20px;opacity:.5">${st.Icon}</span><div><div style="font-weight:900">No ${st.Label.toLowerCase()}</div><div class="sub">${it.noStaff ? 'Post closed by you' : 'Waiting for a free agent'}</div></div>`;
  },
  inspectStaff(s) {
    State.towerOpen = State.bagDropOpen = false;
    this.inspItem = { staff: s, alive: true }; Build.select(null); this.openMenu(null); this._inspSig = null;
    this.$('insp').classList.add('open'); this.renderInspect(); SoundFX.pop(700);
  },
  renderStaff() {
    const s = this.inspItem.staff; if (!Staff.list.includes(s)) { this.closeInspect(); return; }
    const d = s.def, eff = Staff.eff(s), bar = (v, c) => `<span class="rel" style="display:inline-block;width:110px;height:7px;background:#e2e8f0;border-radius:99px;overflow:hidden;vertical-align:middle"><i style="display:block;height:100%;width:${Math.round(v)}%;background:${c}"></i></span>`;
    const col = v => v >= 70 ? '#22c55e' : v >= 40 ? '#f59e0b' : '#ef4444';
    const where = s.type === 'staff_manager' ? 'Business Office — negotiating with airlines'
      : s.type === 'staff_controller' ? (s.state === 'at_post' ? 'Control tower — clearing planes' : 'Heading up the tower (lift)')
      : s.post ? (s.post.key.startsWith('gate') ? `Gate G${+s.post.key.slice(4) + 1}` : Grid.items.get(s.post.key)?.def.FullName ?? '—') + (s.state === 'at_post' ? ' · on duty' : ' · on the way')
      : Ground.TYPES.has(s.type) ? (s.jobText || 'Waiting at base') : s.state === 'working' ? 'Cleaning' : s.state === 'to_task' ? 'Heading to a mess' : 'Resting in the staff room';
    const sig = 'staff|' + s.name; const first = sig !== this._inspSig; this._inspSig = sig;
    if (first) this.$('insp').innerHTML = `<div class="hd"><span class="em" style="background:${d.Tint}">${d.Icon}</span><div style="flex:1"><div class="ttl">${s.name}</div><div class="sub">${d.FullName}</div></div><button class="btn icon-btn" data-act="close">✕</button></div>
      <div id="insp-kv"></div>
      <div class="ibtns"><button class="btn ibtn" data-act="raise" style="background:#10b981">💶 Raise +15%</button><button class="btn ibtn" data-act="train" style="background:#6366f1">🎓 Train ${fmt$(CONFIG.hr.trainCost)}</button><button class="btn ibtn" data-act="dismiss" style="background:#94a3b8">👋 Let go</button></div>`;
    const days = Math.max(0, Sim.day - s.hiredDay), hours = Math.floor((Sim.time - s.hiredAt) * CONFIG.time.gameMinPerSimSec / 60);
    const kv = [
      ['Job', where],
      ['Salary', `${fmt$(Staff.wage(s))}/h${s.wageMult > 1 ? ` (+${Math.round((s.wageMult - 1) * 100)}%)` : ''}`],
      ['Efficiency', `${bar(eff * 100, col(eff * 100))} ${Math.round(eff * 100)}%`],
      ['Skill', `${bar(s.skill * 100, '#6366f1')} ${Math.round(s.skill * 100)}%${s.trained ? ` · ${s.trained} training${s.trained > 1 ? 's' : ''}` : ''}`],
      ['HR satisfaction', `${bar(s.morale, col(s.morale))} ${Math.round(s.morale)}% ${s.morale >= 70 ? '😊' : s.morale >= 40 ? '😐' : '😤'}`],
      [{ staff_janitor: 'Messes cleaned', staff_manager: 'Contracts managed', staff_controller: 'Planes cleared', staff_baggage: 'Bag runs', staff_fuel: 'Planes refuelled', staff_mechanic: 'Planes inspected', staff_marshal: 'Planes guided', staff_parking: 'Cars parked' }[s.type] ?? 'Passengers handled', s.type === 'staff_manager' ? Contracts.list.filter(c => c.planes).length : s.tasks],
      ['With the airport', hours < 24 ? `${hours} h` : `${days} day${days > 1 ? 's' : ''}`],
    ];
    this.$('insp-kv').innerHTML = kv.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('')
      + `<div class="sub" style="margin-top:6px;font-size:10.5px">${s.morale < 30 ? '⚠️ Exhausted: a raise or a quieter post would help, or they may quit.' : eff < 0.6 ? '💡 Training makes them faster.' : 'Efficiency = skill × mood. Busy posts tire people out; rest and raises lift their mood.'}</div>`;
  },
  inspectWarehouse() {
    State.towerOpen = State.bagDropOpen = false;
    this.inspItem = { warehouse: true, alive: true }; Build.select(null); this.openMenu(null); this._inspSig = null;
    this.$('insp').classList.add('open'); this.renderInspect(); SoundFX.pop(640);
  },
  renderWarehouse() {
    const d = CATALOG.staff_baggage, n = Staff.count('staff_baggage'), F = Sim.flights.filter(f => f.state === 'boarding');
    const waiting = F.reduce((a, f) => a + Math.max(0, Math.ceil(f.bags - f.bagsLoaded - f.bagsTransit - 0.001)), 0), onTugs = F.reduce((a, f) => a + f.bagsTransit, 0);
    const sig = 'wh|' + n; if (sig !== this._inspSig) { this._inspSig = sig;
      this.$('insp').innerHTML = `<div class="hd"><span class="em" style="background:#fefce8">🧳</span><div style="flex:1"><div class="ttl">Baggage Warehouse</div><div class="sub">Bags from the Bag Drop and check-in desks</div></div><button class="btn icon-btn" data-act="close">✕</button></div>
        <div id="insp-kv"></div>
        <div style="font-size:11px;font-weight:800;color:#475569;margin-top:8px;line-height:1.45">A plane only leaves once all its bags are loaded. Without handlers, a slow contractor does it and flights wait.</div>
        <div class="ibtns"><button class="btn ibtn" data-act="hire_bag" style="background:#10b981">${d.Icon} Hire handler ${fmt$(d.Cost)}</button></div>`; }
    const kv = [['Bags waiting in the warehouse', waiting], ['Bags on the tugs', onTugs], ['Bags loaded so far', Sim.stats.bagsLoaded || 0], ['Bags left behind', Sim.stats.bagsLost || 0], ['Baggage handlers (tugs)', n]];
    this.$('insp-kv').innerHTML = kv.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
  },
  inspectTowerBuilding() {
    this.closeInspect(); this.inspItem = { towerB: true, alive: true }; State.towerOpen = true; SoundFX.whoosh(true); Build.select(null); this.openMenu(null); this._inspSig = null;
    this.$('insp').classList.add('open'); this.renderInspect(); SoundFX.pop(640);
  },
  renderTowerBuilding() {
    if (this._inspSig !== 'tower') { this._inspSig = 'tower';
      this.$('insp').innerHTML = `<div class="hd"><span class="em" style="background:#e0f2fe">🗼</span><div style="flex:1"><div class="ttl">Control Tower</div><div class="sub">Runway & taxiway clearances</div></div><button class="btn icon-btn" data-act="close">✕</button></div>
        <div id="insp-kv"></div>
        <div style="font-size:11px;font-weight:800;color:#475569;margin-top:8px;line-height:1.45">Controllers grant each plane its runway, taxi column and stand all at once. If anything is busy, it holds or waits — no two planes ever share a runway.</div>
        <div class="ibtns"><button class="btn ibtn" data-act="flightboard" style="background:#3b82f6">📋 Today's flights</button></div>`; }
    const P = Sim.planes.filter(p => !p.dead), busy = r => Traffic.holders.has(r) ? '🔴 busy' : '🟢 free';
    const kv = [['Arrival runway', busy('RWY_ARR')], ['Departure runway', busy('RWY_DEP')], ['Planes holding', P.filter(p => p.phase === 'holding').length], ['Planes on the ground', P.filter(p => p.s.y < 1.5).length], ['Flights handled today', Sim.stats.flights || 0], ['Conflicts resolved', Traffic.stats.resolved + Traffic.stats.recovered]];
    this.$('insp-kv').innerHTML = kv.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
  },
  inspectBagDrop() {
    this.closeInspect(); this.inspItem = { bagDrop: true, alive: true }; State.bagDropOpen = true; SoundFX.whoosh(true); Build.select(null); this.openMenu(null); this._inspSig = null;
    this.$('insp').classList.add('open'); this.renderInspect(); SoundFX.pop(640);
  },
  renderBagDrop() {
    if (this._inspSig !== 'bagdrop') { this._inspSig = 'bagdrop';
      this.$('insp').innerHTML = `<div class="hd"><span class="em" style="background:#e0f2fe">🧳</span><div style="flex:1"><div class="ttl">Bag Drop</div><div class="sub">Passengers drop their suitcases here</div></div><button class="btn icon-btn" data-act="close">✕</button></div>
        <div id="insp-kv"></div>
        <div style="font-size:11px;font-weight:800;color:#475569;margin-top:8px;line-height:1.45">Bags ride the covered conveyor to the Baggage Warehouse, then tugs carry them to the planes.</div>
        <div class="ibtns"><button class="btn ibtn" data-act="goto_wh" style="background:#f59e0b">🏭 Baggage Warehouse</button></div>`; }
    const F = Sim.flights.filter(f => f.state === 'boarding'), bags = F.reduce((a, f) => a + Math.ceil(f.bags || 0), 0);
    const kv = [['Flights checking in bags', F.length], ['Bags expected for these flights', bags], ['Bags loaded so far', Sim.stats.bagsLoaded || 0], ['Bags left behind', Sim.stats.bagsLost || 0]];
    this.$('insp-kv').innerHTML = kv.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
  },
  inspectOffice() {
    State.towerOpen = State.bagDropOpen = false;
    this.inspItem = { office: true, alive: true }; Build.select(null); this.openMenu(null); this._inspSig = null;
    this.$('insp').classList.add('open'); this.renderInspect(); SoundFX.pop(640);
  },
  renderOffice() {
    const m = Staff.list.find(s => s.type === 'staff_manager'), d = CATALOG.staff_manager;
    const sig = 'office|' + !!m; if (sig === this._inspSig) return; this._inspSig = sig;
    const planes = Contracts.list.reduce((a, c) => a + c.planes, 0), signed = Contracts.list.filter(c => c.planes).length;
    this.$('insp').innerHTML = `<div class="hd"><span class="em" style="background:#e0e7ff">🏢</span><div style="flex:1"><div class="ttl">Business Office</div><div class="sub">Airline contracts & business</div></div><button class="btn icon-btn" data-act="close">✕</button></div>
      <div class="kv"><span>Airlines under contract</span><b>${signed}</b></div><div class="kv"><span>Planes under contract</span><b>${planes}</b></div>
      <div class="staffcard"><span style="font-size:22px;${m ? '' : 'opacity:.45'}">${d.Icon}</span><div><div style="font-weight:900">${m ? 'Business Manager — at the desk' : 'No Business Manager'}</div>
        <div class="sub">${m ? `${fmt$(d.UpkeepPerHour)}/h · negotiating with airlines` : `Hire ${fmt$(d.Cost)} · ${fmt$(d.UpkeepPerHour)}/h`}</div></div></div>
      <div style="font-size:11px;font-weight:800;color:#475569;margin-top:8px;line-height:1.45">${m ? '✅' : '➕'} +15% fees per flight<br>${m ? '✅' : '➕'} +25% signing bonuses<br>${m ? '✅' : '➕'} Airline relations improve 2× faster<br>${m ? '✅' : '➕'} Airlines wait 2× longer in holding before getting upset</div>
      <div class="ibtns"><button class="btn ibtn" data-act="contracts" style="background:#6366f1">📑 Contracts</button>
        ${m ? '<button class="btn ibtn" data-act="fire_mgr" style="background:#94a3b8">👋 Let go</button>' : `<button class="btn ibtn" data-act="hire_mgr" style="background:#10b981">${d.Icon} Hire manager</button>`}</div>`;
  },
  inspectAction(act) {
    const it = this.inspItem; if (!it) return;
    if (it.pax) { StoryUI.paxAction(act); return; }
    if (it.towerB || it.bagDrop) { if (act === 'close') this.closeInspect(); else if (act === 'flightboard') this.toggleTower(true); else if (act === 'goto_wh') { this.closeInspect(); State.warehouseOpen = true; this.inspectWarehouse(); camFocus(V3(-40, 1.2, -9), 20); } return; }
    if (it.warehouse) { if (act === 'close') { this.closeInspect(); State.warehouseOpen = false; } else if (act === 'hire_bag') Staff.hire('staff_baggage'); this._inspSig = null; if (this.inspItem) this.renderInspect(); return; }
    if (it.staff) {
      if (act === 'close') this.closeInspect();
      else if (act === 'raise') Staff.raise(it.staff);
      else if (act === 'train') Staff.train(it.staff);
      else if (act === 'dismiss') { Staff.dismiss(it.staff); this.closeInspect(); }
      if (this.inspItem) this.renderInspect(); return;
    }
    if (it.office) {
      if (act === 'close') { this.closeInspect(); setOfficeOpen(false); }
      else if (act === 'contracts') this.toggleContracts(true);
      else if (act === 'hire_mgr') Staff.hire('staff_manager');
      else if (act === 'fire_mgr') Staff.fire('staff_manager');
      this._inspSig = null; if (this.inspItem) this.renderInspect(); return;
    }
    if (act === 'close') this.closeInspect();
    else if (act === 'assign') Staff.assignTo(it);
    else if (act === 'release') Staff.release(it);
    else if (act === 'move') { Build.setTool('move'); Build.pickUp(it); }
    else if (act === 'sell') { Build.hover = { x: it.gx, z: it.gz }; Build.tryRemove(); }
    this._inspSig = null; this.renderInspect();
  },
  timer(text, hot) {
    const t = this.$('scen-timer'); t.textContent = text; t.classList.toggle('hot', !!hot);
    const done = Scenario.objectives.filter(o => o.get() >= o.target).length;
    this.$('tab-mini-txt').textContent = `${done}/${Scenario.objectives.length} · ${text}`; this.$('tab-mini').classList.toggle('hot', !!hot); this.$('scen-btn').classList.toggle('hot', !!hot);
  },
  combo(bump) {
    const m = this.$('ui-mult'); m.textContent = 'x' + Combo.mult; m.className = 'mult' + (Combo.tier ? ' t' + Combo.tier : '');
    if (bump) { m.classList.remove('bump'); void m.offsetWidth; m.classList.add('bump'); }
    this.$('ui-combo-n').textContent = Combo.count;
    const T = CONFIG.combo.tiers, next = T[Combo.tier + 1];
    this.$('ui-combo-bar').style.width = next ? ((Combo.count - T[Combo.tier].at) / (next.at - T[Combo.tier].at) * 100) + '%' : '100%';
  },
  shake(id) { const e = this.$(id); e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); },
  feed(icon, text, tone = 'neutral', target = null) {
    // Tableau d'annonces façon écran d'aéroport (heure de jeu · icône · message)
    const f = this.$('event-feed'), el = document.createElement('div'), m = Sim.clockMin ?? 0;
    el.className = `frow new t-${tone}`; el.title = text;
    el.innerHTML = `<span class="ft">${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}</span><span>${icon}</span><span class="fx"></span>`;
    el.querySelector('.fx').textContent = text; el._target = target; el._text = text;
    el.onclick = e => { e.stopPropagation(); this.feedGo(el._text, el._target); };
    f.prepend(el); while (f.children.length > 40) f.lastElementChild.remove();
    this.$('fids-n').textContent = f.children.length;
  },
  /** Clic sur une ligne du Terminal info : retrouve l'objet évoqué et y amène la caméra */
  feedGo(text, target) {
    SoundFX.pop(600); this.closeInspect();
    if (target?.gazette) { StoryUI.openGazette(target.gazette); return; }
    if (target?.crisis) { if (!Crises.active) StoryUI.openGazette(); return; }   // la carte de crise est déjà à l'écran
    if (target?.prefs) { Prefs.open(); document.querySelector('.ptab[data-pt="perf"]')?.click(); return; }
    if (target?.isVector3) { camFocus(target, 20); return; }
    const t = text.toLowerCase();
    const code = text.match(/\b([A-Z]{2}-\d{2,4})\b/)?.[1];
    if (code) { const f = Sim.flights.find(x => x.code === code);
      if (f?.plane?.mesh && !f.plane.dead) { camFocus(f.plane.mesh.position, 26, f.plane.mesh); return; }
      if (f?.gate) { camFocus(V3(f.gate.x, 0.5, f.gate.standZ), 24); return; } }
    const gm = text.match(/\bG(\d)\b/); if (gm) { const g = Sim.gates[+gm[1] - 1]; if (g) { camFocus(V3(g.x, 0.5, g.standZ), 24); return; } }
    const st = Staff.list.find(x => text.includes(x.name)); if (st) { this.inspectStaff(st); camFocus(st.mesh.position, 15, st.mesh); return; }
    if (/warehouse|baggage|bag drop|tug/.test(t)) { State.warehouseOpen = true; this.inspectWarehouse(); camFocus(V3(-40, 1.2, -9), 20); return; }
    if (/office|contract|airline|manager/.test(t)) { setOfficeOpen(true); this.inspectOffice(); camFocus(V3(-20.2, 1.4, 8.7), 20); return; }
    if (/tower|runway|controller|holding|clearance/.test(t)) { this.inspectTowerBuilding(); camFocus(V3(20.6, 7.3, -3.0), 24); return; }
    if (/parking|car park|cars?\b/.test(t)) { cameraPreset('parking'); return; }
    if (/fuel|mechanic|marshal|hangar/.test(t)) { cameraPreset('tarmac'); return; }
    // un élément du terminal cité par son nom (Check-in desk, Café…)
    const it = [...Grid.items.values()].find(i => t.includes(i.def.FullName.toLowerCase()) || t.includes(i.def.Label.toLowerCase()));
    if (it) { setCutaway(true); this.inspect(it); camFocus(itemCenter(it), 16); return; }
    if (/passenger|queue|security|check-in|toilet|litter|mess|janitor|boarding|gate|shop|caf|restaurant|vip|lost/.test(t)) { cameraPreset('interior'); return; }
    cameraPreset('global');
  },
  banner(big, small, ms = 2200) {
    const b = this.$('banner'); this.$('banner-big').textContent = big; this.$('banner-small').textContent = small;
    b.classList.add('show'); clearTimeout(this._bt); this._bt = setTimeout(() => b.classList.remove('show'), ms);
  },
  project(pos, yOff) { const v = pos.clone(); v.y += yOff; v.project(camera); if (v.z > 1) return null; return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; },
  float(pos, text, kind = 'gain') {
    const s = this.project(pos, 1.6); if (!s) return;
    const el = document.createElement('div'); el.className = `floating ${kind}`; el.textContent = text;
    el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; this.$('world-bubbles').appendChild(el); setTimeout(() => el.remove(), 1350);
  },
  bubbles: {
    acquire(cls = '') { const el = document.createElement('div'); el.className = 'world-bubble ' + cls; document.getElementById('world-bubbles').appendChild(el); return { el, html: '', cls, shown: false }; },
    release(b) { b?.el.remove(); },
    place(b, pos, yOff, html, visible, cls) {
      const s = visible ? UI.project(pos, yOff) : null;
      if (!s) { if (b.shown) { b.el.style.display = 'none'; b.shown = false; } return; }
      if (!b.shown) { b.el.style.display = 'block'; b.shown = true; }
      if (html !== b.html) { b.el.innerHTML = html; b.html = html; }
      if (cls !== undefined && cls !== b.cls) { b.el.className = 'world-bubble ' + cls; b.cls = cls; }
      let y = s.y;
      if (cls && cls.startsWith('say')) {   // bulles de BD : on les empile si elles se chevauchent
        const now = performance.now(); if (now - (this._t || 0) > 8) { this._t = now; this._say = []; }
        const w = b.el.offsetWidth, h = b.el.offsetHeight;
        for (let k = 0; k < 6; k++) { const hit = this._say.find(r => Math.abs(r.x - s.x) < (r.w + w) / 2 && y > r.y - r.h - 4 && y - h < r.y + 4); if (!hit) break; y = hit.y - hit.h - 6; }
        this._say.push({ x: s.x, y, w, h });
      }
      b.el.style.transform = `translate(${s.x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
    },
  },
  refresh() {
    const $ = this.$, L = Eco.ledger;
    $('ui-money').textContent = fmt$(Eco.money); $('ui-money').style.color = Eco.money < 0 ? '#e11d48' : '';
    const n = Eco.lastHourNet; $('ui-net').textContent = `${n >= 0 ? '+' : ''}${fmt$(n)} / h`; $('ui-net').className = 'r ' + (n >= 0 ? 'pos' : 'neg');
    $('led-flights').textContent = '+' + fmt$(L.flights); $('led-shops').textContent = '+' + fmt$(L.shops); $('led-parking').textContent = '+' + fmt$(L.parking);
    $('led-bonuses').textContent = '+' + fmt$(L.bonuses); $('led-upkeep-rate').textContent = `-${fmt$(Eco.buildingUpkeep())}/h`; $('led-wages').textContent = `-${fmt$(Staff.wages())}/h`; $('led-wagespaid').textContent = '-' + fmt$(L.wages);
    $('led-upkeep').textContent = '-' + fmt$(L.upkeep); $('led-penalties').textContent = '-' + fmt$(L.penalties);
    $('led-net').textContent = fmt$(Eco.net); $('led-net').className = Eco.net >= 0 ? 'pos' : 'neg';
    $('ui-pax').textContent = Sim.stats.boarded.toLocaleString('en-US');
    $('ui-pax-bar').style.width = Math.min(100, Sim.passengers.length / CONFIG.pax.maxInTerminal * 100) + '%';
    const sat = Math.round(Sim.satisfaction); $('ui-sat').textContent = sat + '%'; $('ui-sat-bar').style.width = sat + '%';
    $('ui-sat-ico').textContent = sat >= 75 ? '😊' : sat >= 45 ? '😐' : '😟';
    $('ui-alerts').textContent = Sim.alerts; $('btn-alerts').classList.toggle('hot', Sim.alerts > 0);
    this.renderAlerts(); this.renderInspect(); this.renderInfo(); this.renderContracts(); this.renderTower(); this.renderReport();
    const hh = String(Math.floor(Sim.clockMin / 60)).padStart(2, '0'), mm = String(Math.floor(Sim.clockMin % 60)).padStart(2, '0');
    $('ui-clock').textContent = `${hh}:${mm}`; $('ui-date').textContent = CONFIG.time.days[Sim.day % 7];
    document.querySelectorAll('.tool[data-tool]').forEach(b => { const d = CATALOG[b.dataset.tool]; if (d) b.classList.toggle('poor', !Eco.canAfford(d.Cost)); });
    this.refreshStaff();
    // Objectifs + chrono
    $('scen-objs').innerHTML = Scenario.objectives.map(o => {
      const v = o.get(), done = v >= o.target, f = o.fmt ?? (x => Math.floor(x));
      return `<li class="${done ? 'done' : ''}"><div class="row"><span>${done ? '✅' : '⬜'} ${o.label}</span><span>${f(v)} / ${f(o.target)}</span></div><div class="mini"><i style="width:${clamp(v / o.target * 100, 0, 100)}%"></i></div></li>`;
    }).join('');
    const r = Scenario.remaining;
    if (!Scenario.ended) this.timer(r === null ? '∞' : `${Math.floor(r / 60)}:${String(Math.floor(r % 60)).padStart(2, '0')}`, r !== null && r < 30);
  },
  showTutorial() {
    const d = Scenario.def, steps = d?.Steps ?? [], card = this.$('tutorial');
    document.querySelectorAll('.pulse').forEach(e => e.classList.remove('pulse'));
    if (!steps.length) { card.classList.remove('show'); return; }
    card.classList.add('show');
    const i = Scenario.step, st = steps[i];
    this.$('tut-step').textContent = `${Math.min(i + 1, steps.length)}/${steps.length}`;
    if (!st) { this.$('tut-title').textContent = '🎉 Tutorial complete!'; this.$('tut-text').textContent = 'You know the basics. Keep boarding passengers or try another scenario.'; this.$('tut-prog').textContent = ''; this.$('tut-bar').style.width = '100%'; return; }
    this.$('tut-title').textContent = st.Title; this.$('tut-text').textContent = st.Text;
    if (st.GoalType === 'build') { document.querySelector(`.tool[data-tool="${st.GoalItem}"]`)?.classList.add('pulse'); document.querySelector(`.cat[data-menu="${CATALOG[st.GoalItem]?.Menu}"]`)?.classList.add('pulse'); }
    if (st.GoalType === 'staffed') document.querySelector('.cat[data-menu="Inspect"]')?.classList.add('pulse');
    if (st.GoalType === 'hire') { document.querySelector(`[data-staff="${st.GoalItem}"] .hire`)?.classList.add('pulse'); document.querySelector('.cat[data-menu="Staff"]')?.classList.add('pulse'); }
    if (st.GoalType === 'cutaway') this.$('cam-terminal').classList.add('pulse');
    if (i > 0) this.banner(`🎓 ${st.Title}`, st.Text.length > 90 ? st.Text.slice(0, 88) + '…' : st.Text, 2400);
  },
  tutorialProgress(v, target) { this.$('tut-prog').textContent = `${Math.min(v, target)} / ${target}`; this.$('tut-bar').style.width = clamp(v / target * 100, 0, 100) + '%'; },
  openModal(id) { this.$(id).classList.add('open'); },
  closeModals() { document.querySelectorAll('.modal').forEach(m => m.classList.remove('open')); },
  openEnd(win, d, stats) {
    this.$('end-ico').textContent = win ? '🏆' : '⏰'; this.$('end-ico').style.background = win ? '#fef3c7' : '#e0e7ff';
    this.$('end-title').textContent = win ? (d.Steps?.length ? 'Tutorial complete!' : 'Objectives reached!') : 'Time is up…';
    this.$('end-text').textContent = win ? `Well done — you beat “${d.Label}”.` : `Some objectives of “${d.Label}” were not reached.`;
    this.$('end-stats').innerHTML = stats.map(([k, v]) => `<div>${k}</div><div style="text-align:right">${v}</div>`).join('');
    this.openModal('modal-end');
  },
};
// La présentation s'abonne aux annonces du gameplay (voir core/bus.js).
['feed', 'banner', 'float', 'combo', 'shake', 'refreshStaff', 'refreshLocks', 'openModal', 'showTutorial', 'tutorialProgress', 'timer', 'setScenario', 'openEnd', 'closeModals']
  .forEach(type => Bus.on(type, (...args) => UI[type](...args)));


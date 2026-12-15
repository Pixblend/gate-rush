// =============================================================================
// v0.10 — DISPOSITION « OPS CENTER » (d'après la maquette de référence)
// Logo + onglets en haut à gauche · temps + météo en haut à droite · colonne gauche (aéroport, stats)
// · colonne droite (alertes, prochains vols, occupation des portes) · minicarte en bas à gauche · dock de construction en bas au centre.
// Les anciens éléments restent dans le DOM (identifiants et gestionnaires inchangés) : ce module les déplace ou les reflète.
// =============================================================================
const OC = {
  hist: [], seen: new Map(), mini: null,
  el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; },
  init() {
    const hud = document.getElementById('hud'), $ = id => document.getElementById(id);
    document.body.classList.add('oc');
    // --- haut gauche : logo + onglets
    const top = this.el(`<div id="oc-top"><div id="oc-logo" class="oc-card" title="Main menu"><div class="ic">✈</div><div><div class="t1">Gate Rush</div><div class="t2">AIRPORT MANAGEMENT</div></div></div>
      <nav id="oc-tabs" class="oc-card">
        <button class="oc-tab on" data-tab="ops"><span class="i">✈</span>Operations</button><button class="oc-tab" data-tab="build"><span class="i">⬡</span>Construction</button>
        <button class="oc-tab" data-tab="fin"><span class="i">▥</span>Finances</button><button class="oc-tab" data-tab="staff"><span class="i">👥</span>Staff</button>
        <button class="oc-tab" data-tab="contracts"><span class="i">📑</span>Contracts</button><button class="oc-tab" data-tab="reports"><span class="i">📋</span>Reports</button></nav></div>`);
    hud.appendChild(top);
    $('oc-logo').onclick = () => Menu.open();
    top.querySelectorAll('.oc-tab').forEach(b => b.onclick = () => this.tab(b.dataset.tab));
    // --- haut droite : temps + météo/système
    const trw = this.el(`<div id="oc-tr"></div>`); hud.appendChild(trw);
    const time = this.el(`<div id="oc-time" class="oc-card"><div class="sp-row"></div><div class="dt"><div class="d"></div><div class="t"></div></div></div>`);
    trw.appendChild(time);
    const spRow = time.querySelector('.sp-row'); spRow.appendChild(UI._undoBtn);
    document.querySelectorAll('.sp[data-speed]').forEach(b => spRow.appendChild(b));
    time.querySelector('.d').appendChild($('ui-date')); time.querySelector('.t').appendChild($('ui-clock'));
    const wx = this.el(`<div id="oc-wx" class="oc-card"><button class="btn wx" id="oc-weather" title="Day / night [N]"><span class="wi">☀️</span><b id="oc-temp">24°C</b></button></div>`);
    trw.appendChild(wx);
    $('oc-weather').onclick = () => $('btn-night').click();
    wx.appendChild($('btn-sound').parentElement); wx.appendChild($('btn-prefs')); $('btn-export').style.display = 'none';
    // --- colonne gauche : carte aéroport + statistiques (+ tutoriel)
    const left = this.el(`<div id="oc-left">
      <div id="oc-airport" class="oc-card" title="Scenario: mode, objectives"><div class="ap-row"><span class="code">GRI</span><span class="pl">✈</span></div>
        <div class="nm" id="oc-apname">Gate Rush Island</div><div class="rt"><span class="stars" id="oc-stars"></span><span class="bar"><i id="oc-rbar"></i></span></div></div>
      <div id="oc-stats" class="oc-card">
        <button class="srow" data-go="pax"><span class="si">👥</span><span class="sv"><span class="sl">Boarded</span><b id="oc-pax">0</b></span><span class="tr" id="oc-pax-tr"></span></button>
        <button class="srow" data-go="sat"><span class="si" id="oc-sat-ico">😊</span><span class="sv"><span class="sl">Satisfaction <em id="oc-mult">x1</em></span><b id="oc-sat">80%</b></span><span class="tr" id="oc-sat-tr"></span></button>
        <button class="srow" data-go="flights"><span class="si">✈️</span><span class="sv"><span class="sl">Flights (today)</span><b id="oc-flt">0</b></span><span class="tr" id="oc-flt-tr"></span></button>
        <button class="srow" data-go="money"><span class="si">💵</span><span class="sv"><span class="sl">Cash</span><b id="oc-cash">$0</b></span><span class="tr" id="oc-cash-tr"></span></button>
      </div></div>`);
    hud.appendChild(left);
    left.appendChild($('scen-drop')); left.appendChild($('tutorial'));
    $('oc-airport').onclick = () => UI.toggleScen();
    left.querySelectorAll('.srow').forEach(b => b.onclick = () => ({ pax: () => $('btn-pax').click(), sat: () => $('btn-sat').click(), flights: () => UI.toggleTower(), money: () => $('btn-ledger').click() })[b.dataset.go]());
    // --- colonne droite : alertes, prochains vols, portes
    const right = this.el(`<div id="oc-right">
      <div id="oc-alerts" class="oc-card"><div class="hd"><span class="hi">⚠️</span><span class="ht">Alerts (<span id="oc-al-n">0</span>)</span><button class="btn lnk" id="oc-log" title="Terminal info: every announcement">Log ▾</button></div><div class="ls" id="oc-al-list"></div></div>
      <div id="oc-flights" class="oc-card"><div class="hd"><span class="hi">✈</span><span class="ht">Next Flights</span></div><div class="ls" id="oc-fl-list"></div></div>
      <div id="oc-gates" class="oc-card"><div class="hd"><span class="hi">▦</span><span class="ht">Gate Utilization</span></div>
        <div class="gu"><span>Gates</span><b id="oc-gu-pct">0%</b></div><div class="gseg" id="oc-gu-seg"></div>
        <div class="lg"><span><i class="c-use"></i>In use (<b id="oc-g-use">0</b>)</span><span><i class="c-board"></i>Boarding (<b id="oc-g-board">0</b>)</span><span><i class="c-turn"></i>Turnaround (<b id="oc-g-turn">0</b>)</span><span><i class="c-free"></i>Available (<b id="oc-g-free">0</b>)</span></div></div></div>`);
    hud.appendChild(right);
    right.querySelector('#oc-alerts .hd .ht').onclick = () => $('btn-alerts').click();
    right.querySelector('#oc-flights .hd').onclick = () => UI.toggleTower();
    $('oc-fl-list').onclick = e => {
      const row = e.target.closest('[data-flight]'); if (!row) return;
      const flight = Sim.flights.find(f => f.code === row.dataset.flight && f.plane && !f.plane.dead);
      if (!flight) { UI.toggleTower(true); return; }
      UI.closeInspect(); setCutaway(false); setOfficeOpen(false);
      camFocus(flight.plane.mesh.position, 26, flight.plane.mesh);
    };
    const fids = $('fids'); right.querySelector('#oc-alerts').appendChild(fids); fids.classList.add('oc-log');
    $('oc-log').onclick = e => { e.stopPropagation(); fids.classList.toggle('show'); };
    // --- bas gauche : minicarte · bas centre : dock de construction
    const mini = this.el(`<div id="oc-mini" class="oc-card"><canvas id="oc-map" width="272" height="184"></canvas>
      <span class="north" id="oc-north">▲<b>N</b></span><button class="btn mb exp" id="oc-mexp" title="Larger map">⤢</button>
      <div class="zm"><button class="btn mb" id="oc-zin" title="Zoom in">+</button><button class="btn mb" id="oc-zout" title="Zoom out">−</button></div>
      <select id="oc-view" title="Camera views"><option value="global">Overview</option><option value="tarmac">Gates</option><option value="interior">Terminal</option><option value="office">Office</option><option value="warehouse">Baggage</option><option value="parking">Car park</option></select></div>`);
    hud.appendChild(mini);
    const dock = this.el(`<div id="oc-dock" class="oc-card"></div>`); hud.appendChild(dock); dock.appendChild($('buildbar'));
    $('oc-view').onchange = e => { cameraPreset(e.target.value); };
    $('oc-zin').onclick = () => this.zoom(0.8); $('oc-zout').onclick = () => this.zoom(1.25);
    $('oc-mexp').onclick = () => { mini.classList.toggle('big'); this.drawMini(true); };
    $('oc-map').addEventListener('pointerdown', e => this.mapClick(e));
    ['tp-nav', 'tp-rail', 'tp-bottom', 'tp-clock', 'statbar', 'topleft'].forEach(id => { const n = $(id); if (n) n.classList.add('oc-hidden'); });
    try { this.initMini(); } catch (e) { console.warn('minimap off', e); this.mini = null; }
    this.update(true);
  },
  tab(t) {
    document.querySelectorAll('.oc-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); SoundFX.pop(560);
    const $ = id => document.getElementById(id);
    if (t === 'ops') { UI.openMenu(null); UI.toggleTower(); }
    else if (t === 'build') UI.openMenu(UI.menu === 'Building' ? null : 'Building');
    else if (t === 'fin') $('btn-ledger').click();
    else if (t === 'staff') UI.openMenu(UI.menu === 'Staff' ? null : 'Staff');
    else if (t === 'contracts') UI.toggleContracts();
    else if (t === 'reports') UI.openReport();
  },
  zoom(k) { const off = camera.position.clone().sub(controls.target); off.setLength(clamp(off.length() * k, controls.minDistance, controls.maxDistance)); camera.position.copy(controls.target).add(off); SoundFX.pop(520); },
  // ---------------- minicarte : vue de dessus rendue une fois (ACES + sRGB en JS), avions et caméra dessinés par-dessus
  B: { x0: -95, x1: 97, z0: -70, z1: 62 },
  initMini() {   // minicarte vectorielle (Canvas 2D) : aucun rendu WebGL supplémentaire, donc gratuite sur les vieux GPU
    this.mini = { base: document.createElement('canvas'), t: 0, night: -1 };
  },
  renderMiniBase() {
    const m = this.mini, W = WORLD, cv = m.base, S = 3;   // dessin en 3 px par mètre / 64 → net même agrandi
    cv.width = (this.B.x1 - this.B.x0) * S; cv.height = (this.B.z1 - this.B.z0) * S;
    const c = cv.getContext('2d'), P = (x, z) => [(x - this.B.x0) * S, (z - this.B.z0) * S];
    const poly = (pts, fill) => { c.beginPath(); pts.forEach(([x, z], i) => { const [a, b] = P(x, z); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.closePath(); c.fillStyle = fill; c.fill(); };
    const rect = (x0, z0, x1, z1, fill, r = 1) => { const [a, b] = P(x0, z0), [a2, b2] = P(x1, z1); c.fillStyle = fill; c.beginPath(); c.roundRect(a, b, a2 - a, b2 - b, r * S); c.fill(); };
    const line = (pts, w, col, dash) => { c.beginPath(); pts.forEach(([x, z], i) => { const [a, b] = P(x, z); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.lineWidth = w * S; c.strokeStyle = col; c.lineJoin = c.lineCap = 'round'; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); };
    const g = c.createRadialGradient(cv.width / 2, cv.height / 2, cv.width * 0.25, cv.width / 2, cv.height / 2, cv.width * 0.7); g.addColorStop(0, '#2aa3b6'); g.addColorStop(1, '#174f80');
    c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
    poly(W.mapBeach, '#e9d39f'); poly(W.mapIsland, '#2f6a33');
    rect(-74, -50, 70, 14, '#5f9a45', 6);                                     // pelouses de l'aéroport
    W.peaks?.forEach(([x, z, r]) => { const [a, b] = P(x, z); c.fillStyle = '#9c8c74'; c.beginPath(); c.moveTo(a, b - r * S); c.lineTo(a + r * S, b + r * 0.8 * S); c.lineTo(a - r * S, b + r * 0.8 * S); c.fill(); });
    // routes
    line([[-78, 15], [82, 15]], 3.2, '#4d5563'); line(W.coastRoad || [], 3, '#4d5563'); line([[17.5, -1], [17.5, 15.5]], 3, '#4d5563');
    // aires de trafic, parkings, bâtiments
    [[-37, -17.5, 26.5, -4.4], [-58, -62, -14, -48], [-80, -17, -47, -2], [44, -17, 80, -3], [48, 4.4, 78, 12.6]].forEach(r => rect(...r, '#cfc9bf', 2));
    rect(20, 21, 44, 33, '#59606c', 1.5); rect(19, -1, 30, 13, '#59606c', 1);
    const Gd = CONFIG.grid; rect(Gd.origin.x - 0.5, Gd.origin.z - 0.5, Gd.origin.x + Gd.cols * Gd.cell + 0.5, Gd.origin.z + Gd.rows * Gd.cell + 0.5, '#d6d0c6', 1);
    for (let k = 0; k < 4; k++) { const x = Gd.origin.x + Gd.cols * Gd.cell * (k + 0.5) / 4; line([[x, Gd.origin.z + 1.5], [x, Gd.origin.z + Gd.rows * Gd.cell - 1.5]], 1.2, '#f2b15f'); }
    rect(48, -2.5, 78, 3.5, '#f3f4f6', 0.5); [-58, -70].forEach(x => rect(x - 4.6, 0.5, x + 4.6, 11.5, '#d5d9de', 4));
    [52, 57.5, 63, 68.5, 74].forEach(x => { const [a, b] = P(x, 8.5); c.fillStyle = '#f3f4f6'; c.beginPath(); c.arc(a, b, 2.1 * S, 0, 7); c.fill(); });
    // pistes et taxiways
    [W.RW_ARR, W.RW_DEP].forEach(z => { rect(-66, z - 3.25, 62, z + 3.25, '#3a3f47', 0.5); line([[-60, z], [58, z]], 0.25, '#f8fafc', [3 * S, 2 * S]); });
    const tx = [[[-60, -46], [56, -46]], [[-60, -46], [-66, -44], [-69, -39], [-68, -33.5], [-64, -31]], [[56, -46], [62, -44], [65, -39], [64, -33.5], [60, -31]], [[-44, -46], [-44, -34.3]], [[-8, -46], [-8, -34.3]],
      [[-37, -21.8], [-37, -28.4]], [[34, -21.6], [34, -28.4]], [[-37, -26.75], [-47, -26.75]], [[34, -26.75], [48, -26.75]], [[-37, -19], [-52, -14]], [[34, -19], [48, -14]]];
    tx.forEach(p => line(p, 2.4, '#4b5361')); tx.forEach(p => line(p, 0.3, '#facc15'));
    c.fillStyle = '#e8473c'; { const [a, b] = P(17, -38); c.fillRect(a, b, 4 * S, 3 * S); }   // caserne
    m.night = State.nightW;
    if (State.nightW > 0.5) { c.fillStyle = 'rgba(8,16,40,.55)'; c.fillRect(0, 0, cv.width, cv.height); }
  },
  toMap(x, z, cv) { const B = this.B; return [(x - B.x0) / (B.x1 - B.x0) * cv.width, (z - B.z0) / (B.z1 - B.z0) * cv.height]; },
  drawMini(force) {
    const m = this.mini, cv = document.getElementById('oc-map'); if (!cv) return;
    const big = document.getElementById('oc-mini').classList.contains('big'), w = big ? 520 : 272, h = Math.round(w * (this.B.z1 - this.B.z0) / (this.B.x1 - this.B.x0));
    if (cv.width !== w) { cv.width = w; cv.height = h; }
    const ctx = cv.getContext('2d');
    if (m) { if (m.night < 0 || Math.abs(m.night - State.nightW) > 0.5) this.renderMiniBase(); ctx.drawImage(m.base, 0, 0, w, h); }
    else { ctx.fillStyle = '#1d5d86'; ctx.fillRect(0, 0, w, h); }
    // avions
    for (const f of Sim.flights) { const pm = f.plane?.mesh; if (!pm || f.plane.dead) continue; const [x, y] = this.toMap(pm.position.x, pm.position.z, cv);
      ctx.fillStyle = f.state === 'boarding' ? '#34d399' : '#fbbf24'; ctx.beginPath(); ctx.arc(x, y, big ? 4 : 2.6, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1; ctx.stroke(); }
    // emprise de la caméra (cible + direction)
    const t = controls.target, [cx, cy] = this.toMap(t.x, t.z, cv), az = Math.atan2(camera.position.x - t.x, camera.position.z - t.z), d = camera.position.distanceTo(t);
    const r = clamp(d * 0.35, 6, 60) * w / 272;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-az); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(-r, -r * 0.6, r * 2, r * 1.2); ctx.restore();
    const nb = document.getElementById('oc-north'); if (nb) nb.style.transform = `rotate(${-az * 180 / Math.PI + 180}deg)`;
  },
  mapClick(e) {
    camFollow = camTween = null;
    const cv = e.currentTarget, r = cv.getBoundingClientRect(), B = this.B;
    const x = B.x0 + (e.clientX - r.left) / r.width * (B.x1 - B.x0), z = B.z0 + (e.clientY - r.top) / r.height * (B.z1 - B.z0);
    const off = camera.position.clone().sub(controls.target); controls.target.set(x, 0, z); camera.position.copy(controls.target).add(off); SoundFX.pop(560);
  },
  // ---------------- mise à jour (≈ 4 fois / s)
  fmtAgo(min) { min = Math.max(0, Math.round(min)); return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h`; },
  trend(el, v, fmt = x => (x >= 0 ? '+' : '') + x) { el.textContent = v === 0 ? '—' : (v > 0 ? '▲ ' : '▼ ') + fmt(v).replace(/^[+-]/, ''); el.className = 'tr ' + (v > 0 ? 'up' : v < 0 ? 'dn' : ''); },
  update(force) {
    const $ = id => document.getElementById(id);
    if (!$('oc-left')) return;
    const sat = Math.round(Sim.satisfaction), today = Sim.flightLog.filter(l => l.day === Sim.day && !l.cancelled), dep = today.filter(l => l.dep != null);
    // historique (pour les tendances) : un point par seconde de simulation, ~60 s
    const now = Sim.time; if (!this.hist.length || now - this.hist[this.hist.length - 1].t >= 1) { this.hist.push({ t: now, pax: Sim.stats.boarded, sat: Sim.satisfaction }); if (this.hist.length > 61) this.hist.shift(); }
    const h0 = this.hist[0] || { pax: 0, sat };
    $('oc-pax').textContent = Sim.stats.boarded.toLocaleString('en-US'); this.trend($('oc-pax-tr'), Sim.stats.boarded - h0.pax);
    $('oc-sat').textContent = sat + '%'; this.trend($('oc-sat-tr'), Math.round(Sim.satisfaction - h0.sat), v => v + '%');
    $('oc-sat-ico').textContent = sat >= 75 ? '😊' : sat >= 45 ? '😐' : '😟'; $('oc-mult').textContent = document.getElementById('ui-mult')?.textContent || 'x1';
    $('oc-flt').textContent = today.length; const lastH = dep.filter(l => Sim.clockMin - l.dep <= 60).length; $('oc-flt-tr').textContent = lastH ? `▲ ${lastH} /h` : '—'; $('oc-flt-tr').className = 'tr ' + (lastH ? 'up' : '');
    $('oc-cash').textContent = fmt$(Eco.money); $('oc-cash').style.color = Eco.money < 0 ? '#fca5a5' : ''; this.trend($('oc-cash-tr'), Math.round(Eco.lastHourNet), v => fmt$(Math.abs(v)) + '/h');
    // carte aéroport : étoiles = satisfaction / 20, barre = progression vers l'étoile suivante
    const st = Sim.satisfaction / 20, full = Math.floor(st); $('oc-stars').textContent = '★'.repeat(full) + '☆'.repeat(5 - full); $('oc-rbar').style.width = (st >= 5 ? 100 : (st - full) * 100) + '%';
    $('oc-apname').textContent = 'Gate Rush Island · ' + (Scenario.def?.Label || 'Normal');
    // alertes
    const iss = Sim.issues || [], keys = new Set(iss.map(i => i.key)); for (const k of [...this.seen.keys()]) if (!keys.has(k)) this.seen.delete(k);
    iss.forEach(i => { if (!this.seen.has(i.key)) this.seen.set(i.key, Sim.clockMin); });
    $('oc-al-n').textContent = iss.length;
    const sigA = iss.slice(0, 4).map(i => i.key + Math.round((Sim.clockMin - this.seen.get(i.key)) / 5)).join('|');
    if (force || sigA !== this._sigA) { this._sigA = sigA;
      $('oc-al-list').innerHTML = iss.length ? iss.slice(0, 4).map((i, k) => { const ago = Sim.clockMin - this.seen.get(i.key), cls = ago >= 30 ? 'bad' : ago >= 10 ? 'warn' : 'new';
        return `<button class="arow" data-i="${k}"><span class="ai">${i.icon}</span><span class="at">${(i.text || i.funny).replace(/</g, '&lt;')}</span><span class="ag ${cls}">${this.fmtAgo(ago)}</span></button>`; }).join('')
        : `<div class="empty">✅ All clear — nothing needs you right now</div>`;
      $('oc-al-list').querySelectorAll('.arow').forEach(b => b.onclick = () => { const i = iss[+b.dataset.i]; if (i?.go) UI.goTo(i.go); else $('btn-alerts').click(); }); }
    document.getElementById('oc-alerts').classList.toggle('hot', iss.length > 0);
    // prochains vols
    const hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
    const rows = today.filter(l => l.dep == null).sort((a, b) => a.sched - b.sched).map(l => { const f = l.f; let s = ['On time', 'ok'];
      if (f?.blocked) s = ['Blocked', 'bad']; else if (f?.state === 'inbound') s = ['Landing', 'info']; else if (f?.state === 'boarding') s = Sim.time > f.deadline ? ['Delayed', 'warn'] : f.plane.phase === 'parked' ? ['Boarding', 'board'] : ['Taxiing', 'info']; else if (f) s = ['Pushback', 'info'];
      return { code: l.code, dest: l.dest, t: hm(l.sched), s }; });
    for (const c of Contracts.list) { if (!c.planes || rows.length >= 6) continue; const every = c.a.RotationSec / c.planes, next = (1 - c.acc) * every;
      rows.push({ code: `${c.a.Code}-${Sim.flightCounter}`, dest: c.a.Dests?.[0] ?? '—', t: hm(Sim.clockMin + next * CONFIG.time.gameMinPerSimSec), s: ['Scheduled', 'dim'] }); }
    const sigF = rows.slice(0, 4).map(r => r.code + r.s[0] + r.dest + r.t).join('|');
    if (force || sigF !== this._sigF) { this._sigF = sigF;
      $('oc-fl-list').innerHTML = rows.slice(0, 4).map(r => `<button type="button" class="frow2" data-flight="${r.code}" title="${r.s[0]==='Scheduled'?'Open flight board':'Follow flight '+r.code}"><b>${r.code}</b><span class="dst">${r.dest}</span><span class="tm">${r.t}</span><span class="chip ${r.s[1]}">${r.s[0]}</span></button>`).join('') || '<div class="empty">No flight scheduled — sign contracts</div>'; }
    // occupation des portes
    const G = Sim.gates || [], cnt = { use: 0, board: 0, turn: 0, free: 0 };
    const cls = G.map(g => { const f = g.flight, pl = f?.plane; let k = 'free';
      if (f) k = pl?.phase === 'parked' ? (f.state === 'boarding' && !f.blocked ? 'board' : 'turn') : 'use'; cnt[k]++; return k; });
    $('oc-gu-pct').textContent = G.length ? Math.round((G.length - cnt.free) / G.length * 100) + '%' : '—';
    const sigG = cls.join(','); if (force || sigG !== this._sigG) { this._sigG = sigG; $('oc-gu-seg').innerHTML = cls.map((k, i) => `<i class="c-${k}" title="G${i + 1}"></i>`).join(''); }
    ['use', 'board', 'turn', 'free'].forEach(k => $('oc-g-' + k).textContent = cnt[k]);
    // météo
    const hr = (Sim.clockMin ?? 0) / 60, temp = Math.round(19 + 6 * Math.sin((hr - 9) / 24 * Math.PI * 2) - (Events.storm?.w ?? 0) * 5);
    $('oc-temp').textContent = temp + '°C'; document.querySelector('#oc-weather .wi').textContent = State.night ? '🌙' : (Events.storm?.w ?? 0) > 0.5 ? '🌧️' : '☀️';
    // minicarte
    this.drawMini();
  },
};
   // carte du tutoriel sous « Terminal info »

const Menu = {
  open: function () {
    const inGame = this.started; document.body.classList.add('in-menu'); State.menu = true;
    UI.$('m-resume').hidden = !inGame;
    const sv = !inGame && SaveGame.stored(); UI.$('m-continue').hidden = !sv;
    if (sv) UI.$('m-continue-sub').textContent = `${sv.label} · day ${sv.sim.day} · ${fmt$(sv.eco.money)} · saved ${new Date(sv.savedAt).toLocaleString()}`; UI.toggleContracts(false); UI.toggleTower(false); UI.closeInspect();
    if (inGame) { this.prevSpeed = State.speed; setSpeed(0); } else SoundFX.quiet = true;
  },
  close() { document.body.classList.remove('in-menu'); State.menu = false; SoundFX.quiet = false; },
  start(mode) {
    this.started = true; State.unlocked = mode !== 'tutorial'; this.close();
    Scenario.start(mode); UI.refreshLocks(); setSpeed(1); cameraPreset('tarmac');
    if (mode !== 'tutorial') UI.feed('🔓', 'New airport: every mode is available from the Scenario menu', 'info');
  },
  init() {
    UI.$('m-new').onclick = () => this.start('standard');
    UI.$('m-continue').onclick = () => { const sv = SaveGame.stored(); try { SaveGame.restore(sv); } catch (e) { alertBox('Save could not be loaded: ' + e.message); this.start('standard'); } };
    UI.$('m-load').onclick = () => this.start('tutorial');
    UI.$('m-prefs').onclick = () => Prefs.open();
    UI.$('p-export').onclick = () => { if (!Menu.started) { alertBox('Start or continue a game first'); return; } SaveGame.exportFile(); };
    UI.$('p-import').onclick = () => SaveGame.importFile();
    UI.$('m-resume').onclick = () => { this.close(); setSpeed(this.prevSpeed ?? 1); };

    this.open();
  },
};

document.getElementById('topleft').appendChild(document.getElementById('tutorial'));
{ // Disposition : nav caméras en haut à droite · barre verticale à droite (construction + son/export/prefs) · stats + scénario en bas au centre · horloge/nuit/tilt/musique en bas à droite
  const hud = document.getElementById('hud'), $ = id => document.getElementById(id);
  const nav = document.createElement('div'); nav.id = 'tp-nav'; nav.className = 'pill'; hud.appendChild(nav);
  ['global', 'tarmac', 'interior', 'office', 'parking'].forEach(k => nav.appendChild(document.querySelector(`.vbtn.cam[data-cam="${k}"]`)));
  nav.insertBefore($('btn-tower'), document.querySelector('.vbtn.cam[data-cam="office"]'));
  const rail = document.createElement('div'); rail.id = 'tp-rail'; hud.appendChild(rail); rail.appendChild($('buildbar'));
  const sys = document.createElement('div'); sys.id = 'tp-sys'; sys.className = 'pill'; rail.appendChild(sys);
  const ub = document.createElement('button'); ub.className = 'btn vbtn'; ub.id = 'btn-undo'; ub.title = 'Undo last action (Ctrl/Cmd+Z) — up to 3'; ub.innerHTML = '↶<span class="ucnt" id="undo-n"></span>';
  ub.onclick = () => Undo.run(); UI._undoBtn = ub;
  sys.appendChild($('btn-sound').parentElement); sys.appendChild($('btn-export')); sys.appendChild($('btn-prefs'));
  const bot = document.createElement('div'); bot.id = 'tp-bottom'; hud.appendChild(bot);
  bot.appendChild(document.querySelector('.corner.tc')); hud.appendChild($('statbar')); $('statbar').id = 'statbar'; $('statbar').classList.add('tp-stats');
  const clk = document.createElement('div'); clk.id = 'tp-clock'; hud.appendChild(clk); clk.appendChild(document.querySelector('.clockseg'));
  document.querySelector('#tp-clock .speeds').appendChild($('btn-night'));
  document.querySelector('#tp-clock .speeds').prepend(UI._undoBtn); UI._undoBtn.classList.add('ck-undo'); UI.refreshUndo(); $('btn-night').classList.add('ck-night'); $('btn-tilt').style.display = 'none'; document.body.appendChild($('btn-tilt'));
  document.querySelector('.viewbar').remove();
}


// Regroupement statique (v0.10) : fusionne les maillages fixes qui partagent un matériau → bien moins d'appels de dessin
// (crucial sur les vieux Mac). Ne touche ni aux objets référencés par WORLD, ni aux objets nommés / porteurs de userData,
// ni aux matériaux transparents ou multiples. Les groupes animés restent animés : la fusion se fait à l'intérieur de chaque groupe.

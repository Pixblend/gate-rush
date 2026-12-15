const Prefs = {
  data: { tilt: true, night: false, uiScale: '1', fps: false, music: true, musicVol: 0.8, track: '0', sfx: true, sfxVol: 1, quality: 'medium', zoom: 1 },
  load() { try { const raw = localStorage.getItem('gaterush.prefs'); if (raw) Object.assign(this.data, JSON.parse(raw)); else this.data.quality = PERF.guess(); } catch (e) {} },
  save() { try { localStorage.setItem('gaterush.prefs', JSON.stringify(this.data)); } catch (e) {} },
  apply() {
    const d = this.data;
    State.tilt = !!d.tilt; tiltPass.uniforms.uOn.value = State.tilt ? 1 : 0; UI.$('btn-tilt').style.opacity = State.tilt ? 1 : 0.5;
    if (!!d.night !== State.night) toggleNight(!!d.night);
    fitHUD(d.uiScale); UI.$('fps').hidden = !d.fps;
    if (d.music !== Music.enabled) Music.toggle(); Music.setVolume(+d.musicVol); if (+d.track !== Music.track) Music.setTrack(+d.track);
    SoundFX.muted = !d.sfx; SoundFX.setVolume(+d.sfxVol); UI.refreshSound();
    PERF.apply(d.quality);
  },
  sync() {   // panneau ← données
    document.querySelectorAll('[data-pref]').forEach(el => { const v = this.data[el.dataset.pref]; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; });
  },
  init() {
    UI.$('prefs').querySelector('[data-pref=track]').innerHTML = Music.TRACKS.map((t, i) => `<option value="${i}">${t.Name}</option>`).join('');
    document.querySelectorAll('[data-pref]').forEach(el => el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
      this.data[el.dataset.pref] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
      this.apply(); this.save();
    }));
    document.querySelectorAll('.ptab').forEach(b => b.onclick = () => { document.querySelectorAll('.ptab').forEach(x => x.classList.toggle('on', x === b)); document.querySelectorAll('.psec').forEach(x => x.classList.toggle('on', x.dataset.ps === b.dataset.pt)); SoundFX.pop(560); });
    UI.$('p-close').onclick = UI.$('p-done').onclick = () => this.close();
    UI.$('p-menu').onclick = () => { this.close(); Menu.open(); };
    UI.$('btn-prefs').onclick = () => this.open();
    document.querySelectorAll('.perf-opt').forEach(b => b.onclick = () => { this.data.quality = b.dataset.q; this.sync(); this.apply(); this.save(); SoundFX.pop(600); });
    this.load(); this.sync(); this.apply();
  },
  open() {   // garder les réglages rapides (boutons du HUD) en phase
    Object.assign(this.data, { tilt: State.tilt, night: State.night, music: Music.enabled, sfx: !SoundFX.muted, track: String(Music.track) });
    this.sync(); UI.$('prefs').classList.add('open'); SoundFX.pop(600);
  },
  close() { UI.$('prefs').classList.remove('open'); this.save(); SoundFX.pop(420); },
};
// Sauvegarde : auto (navigateur, toutes les 30 s + à la fermeture) et fichier externe .json (export / import)

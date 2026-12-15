// =============================================================================
// 2b. MUSIC — jazz d'ambiance généré en temps réel (Rhodes, contrebasse walking, balais, vibraphone)
//     Aucun fichier audio : tout est synthétisé avec Web Audio (UE5 : remplacer par une playlist MetaSounds)
// =============================================================================
const Music = {
  PROG: [], SCALE: [],
  enabled: true, playing: false, bpm: 86, swing: 0.62, step: 0, bar: 0, nextT: 0, timer: null, track: 0,
  // Morceaux : grille [basse MIDI, voicing MIDI] par mesure + gamme du vibraphone
  TRACKS: [
    { Name: 'Departure Lounge', bpm: 86, swing: 0.62, PROG: [   // ii–V–I–vi en Do
      [38, [53, 57, 60, 64]], [43, [53, 57, 59, 64]], [36, [52, 55, 59, 62]], [45, [55, 60, 64, 67]],
      [38, [53, 57, 60, 65]], [43, [53, 56, 59, 62]], [36, [52, 55, 59, 64]], [45, [55, 61, 65, 67]]], SCALE: [72, 74, 76, 79, 81, 84, 86, 88] },
    { Name: 'Night Shift Blues', bpm: 72, swing: 0.65, PROG: [   // blues en Fa, 12 mesures
      [41, [57, 60, 63, 67]], [46, [56, 60, 62, 65]], [41, [57, 60, 63, 67]], [41, [57, 60, 63, 67]], [46, [56, 60, 62, 65]], [46, [56, 60, 62, 65]],
      [41, [57, 60, 63, 67]], [41, [57, 60, 63, 67]], [36, [52, 55, 58, 62]], [46, [56, 60, 62, 65]], [41, [57, 60, 63, 67]], [36, [52, 55, 58, 62]]], SCALE: [65, 68, 70, 72, 75, 77, 80, 82] },
    { Name: 'Gate 5 Bossa', bpm: 112, swing: 0.5, PROG: [
      [36, [52, 55, 59, 62]], [38, [53, 57, 60, 64]], [40, [55, 59, 62, 64]], [45, [55, 61, 64, 67]],
      [38, [53, 57, 60, 64]], [43, [53, 57, 59, 64]], [36, [52, 55, 59, 62]], [36, [52, 55, 59, 64]]], SCALE: [72, 74, 76, 79, 81, 84] },
    { Name: 'Holding Pattern', bpm: 96, swing: 0.6, PROG: [   // modal, façon « So What »
      [38, [53, 57, 60, 64]], [38, [53, 57, 60, 64]], [38, [53, 57, 60, 64]], [38, [53, 57, 60, 64]],
      [39, [54, 58, 61, 65]], [39, [54, 58, 61, 65]], [38, [53, 57, 60, 64]], [38, [53, 57, 60, 64]]], SCALE: [74, 77, 79, 81, 84, 86] },
    { Name: 'Terminal Drift', style: 'electro', bpm: 104, swing: 0.5, PROG: [   // électro atmosphérique : nappes, arpège, kick feutré
      [33, [57, 60, 64, 67]], [29, [57, 60, 64, 65]], [36, [55, 60, 64, 67]], [31, [55, 59, 62, 67]]], SCALE: [69, 72, 74, 76, 79, 81] },
    { Name: 'Final Approach', style: 'orch', bpm: 68, swing: 0.5, PROG: [     // orchestral cinématique : cordes, cors, timbales
      [38, [50, 57, 62, 65]], [34, [50, 58, 62, 65]], [41, [53, 57, 60, 65]], [36, [52, 55, 60, 64]]], SCALE: [62, 64, 65, 67, 69, 72, 74] },
  ],
  volume: 0.8,
  setVolume(v) { this.volume = v; if (this.playing && this.bus) this.bus.gain.setTargetAtTime(0.55 * v, SoundFX.ctx.currentTime, 0.2); },
  get name() { return this.TRACKS[this.track].Name; },
  setTrack(i) { const t = this.TRACKS[i]; this.track = i; Object.assign(this, { bpm: t.bpm, swing: t.swing, PROG: t.PROG, SCALE: t.SCALE, style: t.style || 'jazz' }); this.bar = 0; this.step = 0; },
  next() { this.setTrack((this.track + 1) % this.TRACKS.length); if (!this.enabled) this.toggle(); },
  prev() { this.setTrack((this.track - 1 + this.TRACKS.length) % this.TRACKS.length); if (!this.enabled) this.toggle(); },
  hz: m => 440 * Math.pow(2, (m - 69) / 12),
  init() {
    const A = SoundFX; if (!A.ensure() || this.bus) return !!this.bus;
    const c = A.ctx;
    this.bus = c.createGain(); this.bus.gain.value = 0.0001; this.bus.connect(A.master);
    if (!A._noise) { const n = c.sampleRate * 2; A._noise = c.createBuffer(1, n, c.sampleRate); const d = A._noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
    // Réverbe : réponse impulsionnelle bruitée générée
    const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb = c.createConvolver(); this.verb.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.32;
    this.verb.connect(this.wet); this.wet.connect(this.bus);
    // Rhodes : passe-bas + trémolo
    this.keys = c.createGain(); this.keys.gain.value = 1;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2100;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 4.2; lg.gain.value = 0.18; lfo.connect(lg); lg.connect(this.keys.gain); lfo.start();
    this.keys.connect(lp); lp.connect(this.bus); lp.connect(this.verb);
    return true;
  },
  note(dest, type, f, t, dur, vol, attack = 0.01) {
    const c = SoundFX.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05); return g;
  },
  rhodes(m, t, dur, vol) { this.note(this.keys, 'sine', this.hz(m), t, dur, vol); this.note(this.keys, 'sine', this.hz(m) * 2, t, dur * 0.4, vol * 0.18); },
  brush(t, vol, freq, dur) {
    const c = SoundFX.ctx;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = SoundFX._noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.bus); src.start(t, Math.random()); src.stop(t + dur + 0.05);
  },
  // Une croche (swinguée) : batterie aux balais, walking bass sur les noires, accords et vibraphone
  /** Note filtrée (nappes, cuivres) : 2 oscillateurs désaccordés → passe-bas qui s'ouvre */
  pad(dest, type, f, t, dur, vol, attack, cut0, cut1, detune = 7) {
    const c = SoundFX.ctx, flt = c.createBiquadFilter(), g = c.createGain();
    flt.type = 'lowpass'; flt.frequency.setValueAtTime(cut0, t); flt.frequency.linearRampToValueAtTime(cut1, t + dur * 0.6); flt.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setValueAtTime(vol, t + Math.max(attack, dur - 0.6)); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    [-detune, detune].forEach(d => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = d; o.connect(flt); o.start(t); o.stop(t + dur + 0.05); });
    flt.connect(g); g.connect(dest); g.connect(this.verb);
  },
  kick(t, vol = 0.22) { const c = SoundFX.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.4); },
  scheduleElectro(t, beat, off, root, chord) {
    const barLen = 240 / this.bpm;
    if (beat === 0 && !off) chord.forEach(m => this.pad(this.bus, 'sawtooth', this.hz(m), t, barLen * 1.05, 0.016, 0.8, 300, 1600));
    if (!off) { this.kick(t, beat === 0 ? 0.2 : 0.13); if (beat % 2 === 0) this.note(this.bus, 'sine', this.hz(root + 12), t, barLen / 2.2, 0.12, 0.02); }
    else this.brush(t, 0.03, 9500, 0.05);
    // arpège pulsé (une croche sur deux plus forte), part dans la réverbe
    const n = chord[(this.step + this.bar) % chord.length] + 12;
    this.pad(this.bus, 'square', this.hz(n), t, 0.22, off ? 0.008 : 0.013, 0.005, 1200, 2600, 3);
    if (Math.random() < 0.08) this.note(this.verb, 'sine', this.hz(pick(this.SCALE) + 12), t, 2.5, 0.025, 0.3);
  },
  scheduleOrch(t, beat, off, root, chord) {
    const barLen = 240 / this.bpm;
    if (beat === 0 && !off) {
      chord.forEach(m => this.pad(this.bus, 'sawtooth', this.hz(m), t, barLen * 1.1, 0.014, 0.9, 500, 1400, 9));                      // cordes
      this.pad(this.bus, 'sawtooth', this.hz(root), t, barLen * 1.1, 0.02, 0.6, 200, 500, 5);                                          // contrebasses
      if (this.bar % 2 === 0) { this.kick(t, 0.28); this.note(this.bus, 'sine', this.hz(root - 12) * 2, t, 0.9, 0.12, 0.005); }     // timbales
    }
    if (!off && (beat === 2 || (beat === 0 && this.bar % 4 === 3)) && Math.random() < 0.7) {                                          // cors
      const m = pick(this.SCALE.filter(n => chord.some(c => (n - c) % 12 === 0))) ?? this.SCALE[0];
      this.pad(this.bus, 'sawtooth', this.hz(m), t, barLen * 0.6, 0.018, 0.35, 400, 1100, 4);
    }
    if (off && Math.random() < 0.18) this.note(this.verb, 'sine', this.hz(pick(this.SCALE) + 24), t, 1.6, 0.03, 0.004);                // harpe / célesta
  },
  schedule(t) {
    const beat = this.step >> 1, off = this.step & 1, [root, chord] = this.PROG[this.bar % this.PROG.length], [nextRoot] = this.PROG[(this.bar + 1) % this.PROG.length];
    if (this.style === 'electro' || this.style === 'orch') {
      (this.style === 'electro' ? this.scheduleElectro : this.scheduleOrch).call(this, t, beat, off, root, chord);
      this.step++; if (this.step >= 8) { this.step = 0; this.bar++; } return;
    }
    const night = State.nightW;
    // Balais : ride sur chaque temps + « and » swingué, caisse claire sur 2 et 4
    this.brush(t, off ? 0.035 : 0.05, 7500, 0.09);
    if (!off && (beat === 1 || beat === 3)) this.brush(t, 0.07, 1900, 0.32);
    if (!off && beat === 0) this.note(this.bus, 'sine', 62, t, 0.25, 0.16);   // grosse caisse feutrée
    if (!off) {   // contrebasse : fondamentale, quinte, octave, approche chromatique
      const walk = [root, root + 7, root + (Math.random() < 0.5 ? 12 : 3), nextRoot + (Math.random() < 0.5 ? 1 : -1)][beat];
      this.note(this.bus, 'triangle', this.hz(walk), t, 0.55, 0.16, 0.005);
    }
    // Accords : temps 1 et « and » de 2 (comping), plus doux la nuit
    if ((beat === 0 && !off) || (beat === 1 && off && Math.random() < 0.8)) chord.forEach((m, i) => this.rhodes(m, t + i * 0.012, beat === 0 ? 2.2 : 1.2, (0.035 - night * 0.008) * (beat === 0 ? 1 : 0.7)));
    // Vibraphone : petites phrases éparses
    if (Math.random() < (off ? 0.12 : 0.28) * (this.bar % 4 === 3 ? 0.4 : 1)) {
      const m = pick(this.SCALE.filter(n => chord.some(c => (n - c) % 12 === 0) || Math.random() < 0.4));
      this.note(this.bus, 'sine', this.hz(m), t, 1.4, 0.03, 0.006); this.note(this.verb, 'sine', this.hz(m), t, 1.4, 0.03, 0.006);
    }
    this.step++; if (this.step >= 8) { this.step = 0; this.bar++; }
  },
  tick() {
    const c = SoundFX.ctx, q = 60 / this.bpm;
    while (this.nextT < c.currentTime + 0.35) {
      this.schedule(this.nextT);
      this.nextT += (this.step & 1) ? q * this.swing : q * (1 - this.swing);   // swing ≈ 2/3 – 1/3 (le pas vient d'être incrémenté)
    }
  },
  start() {
    if (this.playing || !this.enabled || !this.init()) return;
    const c = SoundFX.ctx; this.playing = true; this.step = 0; this.nextT = c.currentTime + 0.1;
    this.bus.gain.cancelScheduledValues(c.currentTime); this.bus.gain.setTargetAtTime(0.55 * this.volume, c.currentTime, 1.2);
    this.timer = setInterval(() => this.tick(), 100);
  },
  stop() {
    if (!this.playing) return; this.playing = false; clearInterval(this.timer);
    const c = SoundFX.ctx; this.bus.gain.setTargetAtTime(0.0001, c.currentTime, 0.4);
  },
  toggle() { this.enabled = !this.enabled; if (this.enabled) this.start(); else this.stop(); return this.enabled; },
};
Music.setTrack(0);
// Les navigateurs exigent un geste de l'utilisateur avant de jouer du son
addEventListener('pointerdown', () => { if (Music.enabled && !Music.playing) Music.start(); });


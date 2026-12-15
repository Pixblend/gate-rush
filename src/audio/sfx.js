// =============================================================================
// 2. SOUNDFX — Web Audio synthétisé
// =============================================================================
const SoundFX = {
  ctx: null, master: null, sfx: null, muted: false, quiet: false, volume: 1, _noise: null,
  setVolume(v) { this.volume = v; if (this.sfx) this.sfx.gain.value = v; },
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain(); this.sfx.gain.value = this.volume ?? 1; this.sfx.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  },
  tone({ type = 'sine', f0 = 440, f1 = null, dur = 0.15, vol = 0.1, delay = 0 }) {
    if (this.muted || this.quiet || !this.ensure()) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.85);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur + 0.03);
  },
  noise({ dur = 1, vol = 0.3, freq = 400, delay = 0 }) {
    if (this.muted || this.quiet || !this.ensure()) return;
    if (!this._noise) {
      const len = this.ctx.sampleRate * 2; this._noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this._noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = this.ctx.currentTime + delay, src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = this._noise; f.type = 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfx); src.start(t); src.stop(t + dur + 0.05);
  },
  pop(f = 500) { this.tone({ f0: f * 0.75, f1: f * 1.3, dur: 0.12, vol: 0.13 }); },
  cash() { [587, 880].forEach((f, i) => this.tone({ type: 'triangle', f0: f, dur: 0.22, vol: 0.07, delay: i * 0.07 })); },
  error() { this.tone({ type: 'sawtooth', f0: 190, f1: 120, dur: 0.2, vol: 0.07 }); },
  whoosh(open) { this.tone({ f0: open ? 260 : 480, f1: open ? 520 : 240, dur: 0.22, vol: 0.08 }); this.noise({ dur: 0.35, vol: 0.05, freq: open ? 1800 : 900 }); },
  chime(level) { const n = [523, 659, 784, 1047, 1319]; for (let i = 0; i < level + 2; i++) this.tone({ type: 'triangle', f0: n[i % 5], dur: 0.26, vol: 0.08, delay: i * 0.06 }); },
  vip() { [1319, 1568, 2093].forEach((f, i) => this.tone({ f0: f, dur: 0.16, vol: 0.045, delay: i * 0.05 })); },
  thunder(delay = 0) { this.noise({ dur: 2.0, vol: 0.5, freq: 200, delay }); this.noise({ dur: 0.35, vol: 0.25, freq: 1400, delay }); },
  groan() { this.tone({ type: 'sawtooth', f0: 120, f1: 70, dur: 0.7, vol: 0.05 }); },
  bonk() { this.tone({ type: 'square', f0: 340, f1: 90, dur: 0.12, vol: 0.06 }); this.pop(760); },
  ufo() {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(), g = this.ctx.createGain();
    o.frequency.value = 620; lfo.frequency.value = 7; lg.gain.value = 140; lfo.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(g); g.connect(this.sfx); o.start(t); lfo.start(t); o.stop(t + 1.5); lfo.stop(t + 1.5);
  },
  fanfare(win) {
    const seq = win ? [523, 659, 784, 1047] : [392, 330, 262, 196];
    seq.forEach((f, i) => this.tone({ type: 'triangle', f0: f, dur: 0.3, vol: 0.09, delay: i * 0.14 }));
  },
};
Bus.on('sfx', (name, ...args) => SoundFX[name](...args));

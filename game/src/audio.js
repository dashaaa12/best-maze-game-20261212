// audio.js — soft WebAudio bleeps, synthesised on the fly.
// No audio files, no network: a handful of oscillators with gentle envelopes.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.stepFlip = false;
  }

  /** Create/resume the context. Must be called from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  /** One enveloped tone. `slide` bends the pitch toward a target frequency. */
  tone(freq, { dur = 0.12, type = 'sine', gain = 0.16, slide = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  step() { // alternating soft footfalls on stone
    this.stepFlip = !this.stepFlip;
    this.tone(this.stepFlip ? 210 : 185, { dur: 0.07, type: 'triangle', gain: 0.05, slide: 120 });
  }

  bump() { this.tone(95, { dur: 0.14, type: 'square', gain: 0.06, slide: 60 }); }

  locked() { // dull clank of a gate that wants a key
    this.tone(340, { dur: 0.09, type: 'square', gain: 0.05 });
    this.tone(255, { dur: 0.16, type: 'square', gain: 0.05, delay: 0.09 });
  }

  unlockGate() {
    this.tone(520, { dur: 0.1, type: 'triangle', gain: 0.12 });
    this.tone(780, { dur: 0.22, type: 'triangle', gain: 0.12, delay: 0.1, slide: 1040 });
  }

  key() {
    [880, 1174, 1568].forEach((f, i) =>
      this.tone(f, { dur: 0.18, type: 'sine', gain: 0.1, delay: i * 0.07 }));
  }

  gem() {
    this.tone(1318, { dur: 0.14, gain: 0.09 });
    this.tone(1975, { dur: 0.24, gain: 0.07, delay: 0.06 });
  }

  hint() { this.tone(660, { dur: 0.3, gain: 0.06, slide: 990 }); }

  win() { // a little major arpeggio, lantern raised high
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      this.tone(f, { dur: 0.42, type: 'triangle', gain: 0.13, delay: i * 0.11 }));
  }

  start() {
    this.tone(392, { dur: 0.2, type: 'triangle', gain: 0.1, slide: 587 });
  }
}

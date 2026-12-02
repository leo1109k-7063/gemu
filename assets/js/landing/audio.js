/* =========================================================
   landing/audio.js — 엔진 소리 · 경고음 · 착지 충격음
   ========================================================= */
export class AudioEngine {
  constructor() { this.ctx = null; this.on = true; this.lastBeep = 0; }

  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 80;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass'; filt.frequency.value = 520;
      const gain = this.ctx.createGain(); gain.gain.value = 0.12;
      osc.connect(filt); filt.connect(gain); gain.connect(this.master);
      osc.start();
      this.osc = osc; this.engineGain = gain;
    } catch { /* 소리 없이 진행 */ }
  }

  resume() { this.init(); this.ctx?.resume?.(); }
  setMuted(m) { this.on = !m; if (this.master) this.master.gain.value = this.on ? 0.55 : 0; }
  toggle() { this.setMuted(this.on); return !this.on; }

  update(state) {
    if (!this.ctx || !this.on) return;
    const n = state?.n1 ?? 0;
    this.osc.frequency.setTargetAtTime(55 + n * 180 + (state.reverse ? 40 : 0), this.ctx.currentTime, 0.15);
    this.engineGain.gain.setTargetAtTime(0.03 + n * 0.18, this.ctx.currentTime, 0.2);
    this.master.gain.value = 0.55;
    if ((state.gaStarted || state.engineOut || state.brakeFail) && performance.now() - this.lastBeep > 700) {
      this.lastBeep = performance.now();
      this.beep(880, 0.16, 0.07);
    }
  }

  beep(freq = 660, dur = 0.15, vol = 0.06) {
    if (!this.ctx || !this.on) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'square'; o.frequency.value = freq;
    g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(); o.stop(this.ctx.currentTime + dur);
  }

  thump(v = 0.4) {
    if (!this.ctx || !this.on) return;
    this.beep(60, 0.3, Math.min(0.4, v * 0.4));
    this.beep(38, 0.4, Math.min(0.3, v * 0.3));
  }
}

/* =========================================================
   landing/audio.js — 엔진 소리 · 콜아웃(V1/ROTATE/MINIMUMS/FLARE) · 바람 · 착지음
   ========================================================= */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.on = true;
    this.lastBeep = 0;
    this.windGain = null;
    this.windSrc = null;
    this.spoken = 0;
  }

  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      // 엔진 (톱니 + 로우패스)
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 80;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass'; filt.frequency.value = 520;
      const gain = this.ctx.createGain(); gain.gain.value = 0.12;
      osc.connect(filt); filt.connect(gain); gain.connect(this.master);
      osc.start();
      this.osc = osc; this.engineGain = gain;
      // 바람 소리 (화이트노이즈 → 밴드패스)
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        data[i] = last * 3.2;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 0.6;
      const wg = this.ctx.createGain(); wg.gain.value = 0;
      src.connect(bp); bp.connect(wg); wg.connect(this.master);
      src.start();
      this.windSrc = src; this.windGain = wg;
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
    // 바람 세기 (kt) → 노이즈 게인
    const windKt = state?.wind ? (state.wind.speed * 1.944) : 0;
    const gust = state?.gust ?? 0.4;
    if (this.windGain) this.windGain.gain.setTargetAtTime(Math.min(0.1, windKt / 900 + gust * 0.01), this.ctx.currentTime, 0.4);
    if ((state.gaStarted || state.engineOut || state.brakeFail) && performance.now() - this.lastBeep > 700) {
      this.lastBeep = performance.now();
      this.beep(880, 0.16, 0.07);
    }
  }

  /** 콜아웃 키에 맞는 경고음 + 짧은 음성 안내 */
  callout(key) {
    const map = {
      v1: { freq: 720, dur: 0.14, vol: 0.09, say: 'V one' },
      rotate: { freq: 880, dur: 0.2, vol: 0.1, say: 'rotate' },
      positive: { freq: 980, dur: 0.1, vol: 0.07, say: 'positive rate' },
      minimums: { freq: 520, dur: 0.3, vol: 0.09, say: 'minimums' },
      flare: { freq: 640, dur: 0.12, vol: 0.06, say: 'flare' },
      retard: { freq: 460, dur: 0.18, vol: 0.08, say: 'retard' },
      goaround: { freq: 940, dur: 0.24, vol: 0.12, say: 'go around' },
      eighty: { freq: 600, dur: 0.08, vol: 0.05, say: 'eighty' }
    };
    const c = map[key];
    if (!c) { this.beep(660, 0.05, 0.03); return; }
    this.beep(c.freq, c.dur, c.vol);
    if (key === 'v1' || key === 'rotate' || key === 'minimums' || key === 'flare' || key === 'retard' || key === 'goaround') {
      setTimeout(() => this.beep(c.freq * 1.18, c.dur * 0.8, c.vol * 0.8), 130);
    }
    this.speak(c.say);
  }

  /** Web Speech가 있으면 짧게 영어 콜아웃을 읽습니다. */
  speak(text) {
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
      const now = performance.now();
      if (now - this.spoken < 600) return;
      this.spoken = now;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US'; u.rate = 1.05; u.pitch = 0.95; u.volume = 0.85;
      synth.speak(u);
    } catch { /* 음성 미지원 */ }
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
    this.tireSqueal(v);
  }

  /** 타이어 접지 스키드 (노이즈 버스트) */
  tireSqueal(v = 0.5) {
    if (!this.ctx || !this.on) return;
    try {
      const len = Math.floor(this.ctx.sampleRate * 0.55);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const k = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 2.2) * 0.9;
      }
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 1.4;
      const g = this.ctx.createGain(); g.gain.value = Math.min(0.35, 0.1 + v * 0.35);
      src.connect(bp); bp.connect(g); g.connect(this.ctx.destination);
      src.start();
    } catch { /* 무음 */ }
  }
}

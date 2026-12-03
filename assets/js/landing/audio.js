/* =========================================================
   landing/audio.js — 엔진 소리 · 콜아웃(V1/ROTATE/MINIMUMS/FLARE) · 바람 · 착지음
   ========================================================= */

/** 기체 크기에 맞는 엔진음 프로파일 — 큰 기체는 더 낮고 묵직하게 */
export function engineProfile(spec) {
  const len = Math.max(24, Math.min(80, spec?.length ?? 38));
  // 기체가 길수록 팬 회전음이 낮고, 흡기 저음(럼블)과 볼륨이 커집니다.
  const base = Math.round((82 - len * 0.62) * 10) / 10;
  const gain = Math.round((0.9 + len * 0.0058) * 100) / 100;
  const cutoff = Math.round(760 - len * 5.5);
  const rumble = Math.round(Math.max(0.24, Math.min(0.78, (len - 34) / 50)) * 100) / 100;
  return { base, span: Math.round(150 + len * 0.4), gain, cutoff, rumble, name: spec?.name || '' };
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.on = true;
    this.lastBeep = 0;
    this.windGain = null;
    this.windSrc = null;
    this.spoken = 0;
    this.profile = engineProfile(null);
  }

  /** 메뉴에서 고른 기체에 맞춰 엔진 톤을 바꿉니다. */
  setAircraft(spec) {
    this.profile = engineProfile(spec);
    if (!this.ctx) return;
    this.osc.frequency.setTargetAtTime(this.profile.base, this.ctx.currentTime, 0.3);
    this.filt.frequency.setTargetAtTime(this.profile.cutoff, this.ctx.currentTime, 0.3);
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
      filt.type = 'lowpass'; filt.frequency.value = this.profile.cutoff;
      const gain = this.ctx.createGain(); gain.gain.value = 0.12;
      osc.connect(filt); filt.connect(gain); gain.connect(this.master);
      osc.start();
      this.osc = osc; this.engineGain = gain; this.filt = filt;
      // 저음 럼블 (대형기에서 더 두껍게)
      const sub = this.ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.value = this.profile.base * 0.5;
      const subGain = this.ctx.createGain(); subGain.gain.value = 0.04;
      sub.connect(subGain); subGain.connect(this.master);
      sub.start();
      this.sub = sub; this.subGain = subGain;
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
    const prof = this.profile;
    this.osc.frequency.setTargetAtTime(prof.base + n * prof.span + (state.reverse ? 34 : 0), this.ctx.currentTime, 0.15);
    this.engineGain.gain.setTargetAtTime((0.03 + n * 0.18) * prof.gain, this.ctx.currentTime, 0.2);
    if (this.filt) this.filt.frequency.setTargetAtTime(prof.cutoff + n * 330 + (state.reverse ? 160 : 0), this.ctx.currentTime, 0.25);
    if (this.sub && this.subGain) {
      this.sub.frequency.setTargetAtTime(prof.base * 0.5 + n * prof.span * 0.4, this.ctx.currentTime, 0.2);
      this.subGain.gain.setTargetAtTime((0.015 + n * 0.05) * prof.rumble, this.ctx.currentTime, 0.25);
    }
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

  /** 추락·충돌 충격음 — 저음 붐과 파편 노이즈 */
  crash(v = 1) {
    if (!this.ctx || !this.on) return;
    this.beep(72, 0.55, Math.min(0.45, 0.3 * v));
    this.beep(44, 0.85, Math.min(0.4, 0.26 * v));
    this.beep(28, 1.05, Math.min(0.35, 0.2 * v));
    try {
      const len = Math.floor(this.ctx.sampleRate * 0.8);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const k = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 1.7) * 0.9;
      }
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 950;
      const g = this.ctx.createGain(); g.gain.value = Math.min(0.45, 0.24 + 0.2 * v);
      src.connect(lp); lp.connect(g); g.connect(this.ctx.destination);
      src.start();
    } catch { /* 무음 */ }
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

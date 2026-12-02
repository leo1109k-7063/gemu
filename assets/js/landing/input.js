/* =========================================================
   landing/input.js — 키보드 · 모바일 조이스틱 · 스로틀 슬라이더
   ========================================================= */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Input {
  constructor({ onAction } = {}) {
    this.keys = new Set();
    this.onAction = onAction || (() => {});
    this.throttle = 0.35;
    this.invert = false;
    this.brake = false;
    this.joy = { x: 0, y: 0 };
    this.active = true;
    this.bindKeyboard();
    this.bindTouch();
  }

  bindKeyboard() {
    addEventListener('keydown', e => {
      if (/^(Arrow|Space|Enter)/.test(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat) this.press(e.code);
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.brake = false; this.joy = { x: 0, y: 0 }; this.resetKnob(); });
  }

  press(code) {
    const map = {
      KeyG: 'gear', KeyF: 'flapDown', KeyV: 'flapUp', KeyX: 'spoiler', KeyR: 'reverse',
      KeyC: 'camera', KeyP: 'pause', KeyY: 'invert', KeyM: 'mute', KeyK: 'skip', Escape: 'menu',
      Enter: 'enter'
    };
    if (map[code]) this.onAction(map[code]);
  }

  bindTouch() {
    const root = document.getElementById('mobile-controls');
    if (!root) return;
    // 누르는 동안 유지되는 버튼
    root.querySelectorAll('[data-act]').forEach(btn => {
      const act = btn.dataset.act;
      const hold = btn.dataset.hold === 'true';
      let pid = null;
      btn.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        if (pid !== null) return;
        pid = e.pointerId;
        btn.setPointerCapture?.(e.pointerId);
        btn.classList.add('is-down');
        if (act === 'brake') { this.brake = true; return; }
        if (act === 'throttleUp') { this.throttle = clamp(this.throttle + 0.12, 0, 1); this.updateThrottleUI(); return; }
        if (act === 'throttleDown') { this.throttle = clamp(this.throttle - 0.12, 0, 1); this.updateThrottleUI(); return; }
        if (hold) this.keys.add(act);
        else this.onAction(act);
      });
      const up = e => {
        if (pid !== e.pointerId) return;
        pid = null; btn.classList.remove('is-down');
        if (act === 'brake') this.brake = false;
        if (hold) this.keys.delete(act);
      };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
      btn.addEventListener('contextmenu', e => e.preventDefault());
    });
    // 조이스틱
    const stick = document.getElementById('mc-stick');
    const knob = document.getElementById('mc-knob');
    if (stick && knob) {
      let pid = null;
      const move = e => {
        const r = stick.getBoundingClientRect();
        let x = e.clientX - r.left - r.width / 2;
        let y = e.clientY - r.top - r.height / 2;
        const max = r.width * 0.30;
        const d = Math.hypot(x, y);
        if (d > max) { x = x / d * max; y = y / d * max; }
        knob.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
        this.joy.x = x / max;
        this.joy.y = -y / max;
      };
      stick.addEventListener('pointerdown', e => {
        if (pid !== null) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault(); pid = e.pointerId; stick.setPointerCapture?.(e.pointerId); move(e);
      });
      stick.addEventListener('pointermove', e => { if (pid === e.pointerId) { e.preventDefault(); move(e); } });
      const end = e => {
        if (pid !== e.pointerId) return;
        pid = null; this.joy = { x: 0, y: 0 }; knob.style.transform = 'translate(-50%,-50%)';
      };
      stick.addEventListener('pointerup', end);
      stick.addEventListener('pointercancel', end);
      stick.addEventListener('lostpointercapture', end);
      stick.addEventListener('contextmenu', e => e.preventDefault());
    }
    // 스로틀 슬라이더
    const slider = document.getElementById('mc-throttle');
    const fill = document.getElementById('mc-throttle-fill');
    const thumb = document.getElementById('mc-throttle-thumb');
    if (slider) {
      let pid = null;
      const set = e => {
        const r = slider.getBoundingClientRect();
        const v = 1 - clamp((e.clientY - r.top) / r.height, 0, 1);
        this.throttle = v;
        this.updateThrottleUI();
      };
      slider.addEventListener('pointerdown', e => {
        if (pid !== null) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault(); pid = e.pointerId; slider.setPointerCapture?.(e.pointerId); set(e);
      });
      slider.addEventListener('pointermove', e => { if (pid === e.pointerId) { e.preventDefault(); set(e); } });
      const end = e => { if (pid === e.pointerId) pid = null; };
      slider.addEventListener('pointerup', end);
      slider.addEventListener('pointercancel', end);
      slider.addEventListener('lostpointercapture', end);
      slider.addEventListener('contextmenu', e => e.preventDefault());
    }
    this._slider = slider; this._fill = fill; this._thumb = thumb;
    this.updateThrottleUI();
  }

  updateThrottleUI() {
    const v = clamp(this.throttle, 0, 1);
    if (this._fill) this._fill.style.height = `${v * 100}%`;
    if (this._thumb) this._thumb.style.bottom = `calc(${v * 100}% - 12px)`;
    const label = document.getElementById('mc-throttle-value');
    if (label) label.textContent = `${Math.round(v * 100)}%`;
  }

  resetKnob() {
    const knob = document.getElementById('mc-knob');
    if (knob) knob.style.transform = 'translate(-50%,-50%)';
  }

  setThrottle(v) { this.throttle = clamp(v, 0, 1); this.updateThrottleUI(); }
  setActive(v) { this.active = v; }

  /** 매 프레임 비행 입력 */
  read(dt) {
    let pitch = 0, bank = 0;
    if (this.active) {
      const inv = this.invert ? -1 : 1;
      pitch += ((this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0)) * inv;
      bank += (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
      if (Math.abs(this.joy.y) > 0.08) pitch += this.joy.y * inv;
      if (Math.abs(this.joy.x) > 0.08) bank += this.joy.x;
      if (this.keys.has('KeyW')) { this.throttle = clamp(this.throttle + 0.45 * dt, 0, 1); this.updateThrottleUI(); }
      if (this.keys.has('KeyS')) { this.throttle = clamp(this.throttle - 0.45 * dt, 0, 1); this.updateThrottleUI(); }
    }
    const rudder = (this.keys.has('KeyE') ? 1 : 0) - (this.keys.has('KeyQ') ? 1 : 0);
    const brake = this.brake || this.keys.has('KeyB');
    return {
      pitch: clamp(pitch, -1, 1),
      bank: clamp(bank, -1, 1),
      rudder,
      brake,
      throttle: this.throttle
    };
  }
}

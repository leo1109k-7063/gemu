/* =========================================================
   landing/input.js — 키보드 · 모바일 조이스틱 · 십자 스로틀 패드
   ========================================================= */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Input {
  constructor({ onAction } = {}) {
    this.keys = new Set();
    this.onAction = onAction || (() => {});
    this.throttle = 0.35;
    this.invert = false;
    this.joy = { x: 0, y: 0 };
    this.active = true;
    // 화면 버튼으로 누르고 있는 키 (실제 키보드와 섞이지 않게 따로 보관)
    this.touchKeys = new Set();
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
    addEventListener('blur', () => this.releaseAll());
  }

  press(code) {
    const map = {
      KeyG: 'gear', KeyF: 'flapDown', KeyV: 'flapUp', KeyX: 'spoiler', KeyR: 'reverse',
      KeyC: 'camera', KeyP: 'pause', KeyY: 'invert', KeyM: 'mute', KeyK: 'skip', Escape: 'menu',
      Enter: 'enter'
    };
    if (map[code]) this.onAction(map[code]);
  }

  /** 키보드와 화면 버튼 중 하나라도 누르고 있는지 */
  held(code) { return this.keys.has(code) || this.touchKeys.has(code); }

  bindTouch() {
    const root = document.getElementById('mobile-controls');
    if (!root) return;
    // 화면 버튼: data-hold="true"는 누르고 있는 동안 키 입력처럼, 나머지는 한 번 누를 때 동작
    root.querySelectorAll('[data-key],[data-act]').forEach(btn => {
      const code = btn.dataset.key || '';
      const act = btn.dataset.act || '';
      const hold = btn.dataset.hold === 'true';
      let pid = null;
      const down = e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        if (pid !== null) return;
        pid = e.pointerId;
        btn.setPointerCapture?.(e.pointerId);
        btn.classList.add('is-down');
        if (hold && code) { this.touchKeys.add(code); return; }
        if (act) this.onAction(act);
      };
      const up = e => {
        if (pid !== e.pointerId) return;
        pid = null;
        btn.classList.remove('is-down');
        if (hold && code) this.touchKeys.delete(code);
      };
      btn.addEventListener('pointerdown', down);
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
    // 화면이 가려지면 눌린 상태를 모두 놓습니다.
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  releaseAll() {
    this.keys.clear();
    this.touchKeys.clear();
    this.joy = { x: 0, y: 0 };
    this.resetKnob();
    document.querySelectorAll('#mobile-controls .is-down').forEach(b => b.classList.remove('is-down'));
  }

  resetKnob() {
    const knob = document.getElementById('mc-knob');
    if (knob) knob.style.transform = 'translate(-50%,-50%)';
  }

  setThrottle(v) { this.throttle = clamp(v, 0, 1); }
  setActive(v) { this.active = v; }

  /** 매 프레임 비행 입력 */
  read(dt) {
    let pitch = 0, bank = 0;
    if (this.active) {
      const inv = this.invert ? -1 : 1;
      pitch += ((this.held('ArrowDown') ? 1 : 0) - (this.held('ArrowUp') ? 1 : 0)) * inv;
      bank += (this.held('ArrowRight') ? 1 : 0) - (this.held('ArrowLeft') ? 1 : 0);
      if (Math.abs(this.joy.y) > 0.08) pitch += this.joy.y * inv;
      if (Math.abs(this.joy.x) > 0.08) bank += this.joy.x;
      if (this.held('KeyW')) this.throttle = clamp(this.throttle + 0.45 * dt, 0, 1);
      if (this.held('KeyS')) this.throttle = clamp(this.throttle - 0.45 * dt, 0, 1);
    }
    const rudder = (this.held('KeyE') ? 1 : 0) - (this.held('KeyQ') ? 1 : 0);
    const brake = this.held('KeyB');
    return {
      pitch: clamp(pitch, -1, 1),
      bank: clamp(bank, -1, 1),
      rudder,
      brake,
      throttle: this.throttle
    };
  }
}

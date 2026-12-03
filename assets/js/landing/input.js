/* =========================================================
   landing/input.js — 키보드 · 모바일 조이스틱 · 십자 스로틀 패드
   조작 방식은 3D 개편 직전 버전(cf49043) 그대로입니다.
   · 조이스틱은 방향키(ArrowUp/Down/Left/Right)를 누르는 것과 똑같이 동작합니다.
     (위로 밀면 기수 내림, 아래로 밀면 기수 올림 — Y 키로 상하 반전)
   · 노브는 패드 지름의 28%까지 움직이고, 그 28%를 넘어야 입력이 들어갑니다.
   · 스로틀은 W/S를 누르는 동안 초당 0.35씩 변합니다.
   ========================================================= */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const AXES = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

export class Input {
  constructor({ onAction } = {}) {
    this.keys = new Set();
    this.onAction = onAction || (() => {});
    this.throttle = 0.35;
    this.invert = false;
    this.joy = { x: 0, y: 0 }; // 노브 위치(표시·검증용). 조작은 방향키로 들어갑니다.
    this.active = true;
    // 화면 버튼·조이스틱으로 누르고 있는 키 (실제 키보드와 섞이지 않게 따로 보관)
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
    // 조이스틱 — cf49043과 같이 방향키 4개를 누르는 방식 (데드존 28%, 최대 이동 28%)
    const stick = document.getElementById('mc-stick');
    const knob = document.getElementById('mc-knob');
    if (stick && knob) {
      let pid = null;
      const move = e => {
        const r = stick.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2;
        const y = e.clientY - r.top - r.height / 2;
        const max = r.width * 0.28;
        const dist = Math.hypot(x, y);
        const scale = dist > max ? max / dist : 1;
        const ax = x * scale, ay = y * scale;
        knob.style.transform = `translate(calc(-50% + ${ax}px), calc(-50% + ${ay}px))`;
        this.joy = { x: ax / max, y: -ay / max };
        const dead = max * 0.28;
        const want = { ArrowUp: ay < -dead, ArrowDown: ay > dead, ArrowLeft: ax < -dead, ArrowRight: ax > dead };
        for (const k of AXES) { if (want[k]) this.touchKeys.add(k); else this.touchKeys.delete(k); }
      };
      const stop = () => {
        pid = null;
        this.joy = { x: 0, y: 0 };
        knob.style.transform = 'translate(-50%,-50%)';
        for (const k of AXES) this.touchKeys.delete(k);
      };
      stick.addEventListener('pointerdown', e => {
        if (pid !== null) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault(); pid = e.pointerId; stick.setPointerCapture?.(e.pointerId); move(e);
      });
      stick.addEventListener('pointermove', e => { if (pid === e.pointerId) { e.preventDefault(); move(e); } });
      const end = e => { if (pid !== e.pointerId) return; e.preventDefault(); stop(); };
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

  /** 매 프레임 비행 입력 — cf49043과 같은 식 */
  read(dt) {
    let pitch = 0, bank = 0;
    if (this.active) {
      const inv = this.invert ? -1 : 1;
      pitch = ((this.held('ArrowDown') ? 1 : 0) - (this.held('ArrowUp') ? 1 : 0)) * inv;
      bank = (this.held('ArrowRight') ? 1 : 0) - (this.held('ArrowLeft') ? 1 : 0);
      if (this.held('KeyW')) this.throttle = clamp(this.throttle + 0.35 * dt, 0, 1);
      if (this.held('KeyS')) this.throttle = clamp(this.throttle - 0.35 * dt, 0, 1);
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

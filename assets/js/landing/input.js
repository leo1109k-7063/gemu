/* =========================================================
   landing/input.js — 키보드 · 모바일 조이스틱 · 십자 스로틀 패드
   3D 개편 직전 커밋 e11f2b9(= cf49043) landing.html 의 조작 코드를 그대로 옮겼습니다.
   · 방향키/조이스틱: 위로 밀면 기수 내림(↑), 아래로 밀면 기수 올림(↓) — Y 로 상하 반전
   · 조이스틱 노브는 패드 지름의 28%까지만 움직이고, 그 28%를 넘어야 입력이 들어갑니다.
   · W/S 를 누르는 동안 스로틀 0.35/초 · Q/E 방향타 · B 브레이크(누르는 동안)
   · 좌우는 화면 기준입니다: 오른쪽(→/E/조이스틱 오른쪽)을 넣으면 오른쪽 날개가 내려가고
     기수가 화면 오른쪽으로 돌아갑니다. 3D 월드의 +x 는 기수 정면을 바라봤을 때 화면
     왼쪽이라, 은우가 지적한 대로 오른쪽 입력에 음수 부호를 씁니다 (physics 는 그대로).
   ========================================================= */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Input {
  constructor({ onAction } = {}) {
    this.onAction = onAction || (() => {});
    this.keys = {};              // 키 상태 (옛 코드와 같은 객체)
    this.touchKeys = new Set();  // 화면 버튼·조이스틱으로 눌린 키 (해제용)
    this.throttle = 0.3;         // 옛 버전 시작 스로틀
    this.invert = false;
    this.joy = { x: 0, y: 0 };   // 노브 위치 (표시·검증용)
    this.active = true;
    this.bindKeyboard();
    this.bindMobileControls();
  }

  /* ---------------- 키보드 (옛 코드 그대로) ---------------- */
  bindKeyboard() {
    addEventListener('keydown', e => {
      if (/^(Arrow|Space|Enter)/.test(e.code)) e.preventDefault();
      this.keys[e.code] = true;
      if (!e.repeat) this.press(e.code);
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    addEventListener('blur', () => this.releaseAll());
  }

  /* 옛 press(): 키 하나가 한 번 눌릴 때의 동작. 실제 처리는 main.js 의 act() 가 맡습니다. */
  press(code) {
    if (!this.active && !/^(Enter|KeyP|Escape)$/.test(code)) return;
    this.onAction(code);
  }

  /* ---------------- 모바일 조작 (옛 setupMobileControls 그대로) ---------------- */
  bindMobileControls() {
    const root = document.getElementById('mobile-controls');
    if (!root) return;
    const down = code => { this.touchKeys.add(code); this.keys[code] = true; };
    const up = code => { this.touchKeys.delete(code); this.keys[code] = false; };

    root.querySelectorAll('[data-key]').forEach(button => {
      const code = button.dataset.key, hold = button.dataset.hold === 'true';
      let pointer = null;
      button.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        if (pointer !== null) return;
        pointer = e.pointerId;
        button.setPointerCapture?.(e.pointerId);
        button.classList.add('is-down');
        if (hold) down(code); else this.press(code);
      });
      const release = e => {
        if (pointer !== e.pointerId) return;
        e.preventDefault();
        pointer = null;
        button.classList.remove('is-down');
        if (hold) up(code);
      };
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', e => { if (pointer === e.pointerId) release(e); });
      button.addEventListener('contextmenu', e => e.preventDefault());
    });

    const slider = document.getElementById('mc-throttle-slider');
    if (slider) {
      slider.addEventListener('input', () => {
        if (this.active) this.setThrottle(Number(slider.value) / 100);
        else this.syncThrottleSlider();
      });
      this.syncThrottleSlider();
    }
    const stick = document.getElementById('mc-stick'), knob = document.getElementById('mc-knob');
    if (!stick || !knob) return;
    const dir = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    let active = null;
    const move = e => {
      const r = stick.getBoundingClientRect();
      const x = e.clientX - r.left - r.width / 2;
      const y = e.clientY - r.top - r.height / 2;
      const max = r.width * 0.28;
      const dist = Math.hypot(x, y);
      const scale = dist > max ? max / dist : 1;
      knob.style.transform = `translate(calc(-50% + ${x * scale}px),calc(-50% + ${y * scale}px))`;
      const dead = max * 0.28;
      const ax = x * scale, ay = y * scale;
      this.joy = { x: ax / max, y: -ay / max };
      const want = { ArrowUp: ay < -dead, ArrowDown: ay > dead, ArrowLeft: ax < -dead, ArrowRight: ax > dead };
      dir.forEach(k => want[k] ? down(k) : up(k));
    };
    const stop = () => {
      active = null;
      knob.style.transform = 'translate(-50%,-50%)';
      this.joy = { x: 0, y: 0 };
      dir.forEach(up);
    };
    stick.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (active !== null) return;
      e.preventDefault();
      active = e.pointerId;
      stick.setPointerCapture?.(e.pointerId);
      move(e);
    });
    stick.addEventListener('pointermove', e => { if (e.pointerId === active) { e.preventDefault(); move(e); } });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(ev, e => {
      if (e.pointerId === active) { e.preventDefault(); stop(); }
    });
    stick.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  releaseAll() {
    this.keys = {};
    this.touchKeys.clear();
    this.joy = { x: 0, y: 0 };
    this.resetKnob();
    document.querySelectorAll('#mobile-controls .is-down').forEach(b => b.classList.remove('is-down'));
  }

  resetKnob() {
    const knob = document.getElementById('mc-knob');
    if (knob) knob.style.transform = 'translate(-50%,-50%)';
  }

  syncThrottleSlider() {
    const slider = document.getElementById('mc-throttle-slider');
    if (slider) { slider.value = String(Math.round(this.throttle * 100)); slider.setAttribute('aria-valuetext', slider.value + '%'); }
    const label = document.getElementById('mc-throttle-value');
    if (label) label.textContent = Math.round(this.throttle * 100) + '%';
  }
  setThrottle(v) { this.throttle = clamp(v, 0, 1); this.syncThrottleSlider(); }
  setActive(v) { this.active = v; }

  /** 매 프레임 비행 입력 — 옛 step() 의 입력 계산과 같은 식 */
  read(dt) {
    const held = code => !!(this.keys[code] || this.touchKeys.has(code));
    let pi = 0, ri = 0;
    if (this.active) {
      const inv = this.invert ? -1 : 1;
      pi = ((held('ArrowDown') ? 1 : 0) - (held('ArrowUp') ? 1 : 0)) * inv;
      // 화면 오른쪽 입력 = 음수 (월드 +x 가 화면 왼쪽이므로). phi<0 이 우뱅크·우선회입니다.
      ri = (held('ArrowLeft') ? 1 : 0) - (held('ArrowRight') ? 1 : 0);
      if (held('KeyW')) this.throttle = Math.min(1, this.throttle + 0.35 * dt);
      if (held('KeyS')) this.throttle = Math.max(0, this.throttle - 0.35 * dt);
    }
    this.syncThrottleSlider();
    // E(오른쪽 방향타) = 음수 → 기수가 화면 오른쪽으로 돕니다.
    const ru = (held('KeyQ') ? 1 : 0) - (held('KeyE') ? 1 : 0);
    return {
      pitch: clamp(pi, -1, 1),
      bank: clamp(ri, -1, 1),
      rudder: ru,
      brake: held('KeyB'),
      throttle: this.throttle
    };
  }
}

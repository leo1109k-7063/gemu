/* =========================================================
   landing/view.js — 기장 시점(1인칭 360°) / 비행기 위 3인칭 시점
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PI = Math.PI;
const wrapPI = a => Math.atan2(Math.sin(a), Math.cos(a));

export class ViewController {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.mode = 'cockpit';
    this.yaw = 0;
    this.pitch = 0;
    this.chaseYaw = 0;
    this.chasePitch = 0.13;
    this.chaseDist = 62;
    this.dragging = false;
    this.lastX = 0; this.lastY = 0;
    this.pointerId = null;
    this.smoothPos = new THREE.Vector3(0, 60, -160);
    this.shake = 0;                 // 접지·충돌 충격 잔량 (0 = 흔들림 없음)
    this.shakePos = new THREE.Vector3(); // 이번 프레임에 적용된 위치 흔들림
    this.lastImpact = null;
    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this.bind();
  }

  bind() {
    const el = this.dom;
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this.pointerId !== null) return;
      this.pointerId = e.pointerId;
      this.pointerType = e.pointerType;
      this.dragging = true;
      this.lastX = e.clientX; this.lastY = e.clientY;
      this.moved = 0;
      const now = performance.now();
      // 더블 탭(또는 더블 클릭)으로 정면 시점으로 복귀
      if (e.pointerType !== 'mouse' && now - (this._lastTap || 0) < 320) {
        this._lastTap = 0;
        this.resetLook();
        this.onReset?.();
        this.dragging = false;
        return;
      }
      this._lastTap = now;
      el.setPointerCapture?.(e.pointerId);
      el.style.cursor = 'grabbing';
    });
    el.addEventListener('pointermove', e => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY;
      this.moved += Math.abs(dx) + Math.abs(dy);
      // 터치는 같은 화면 폭에서 360°를 돌 수 있게 감도를 높입니다 (로블록스 스타일).
      const touch = this.pointerType === 'touch' || this.pointerType === 'pen';
      const kx = touch ? 0.0072 : 0.0045;
      const ky = touch ? 0.0048 : 0.003;
      if (this.mode === 'cockpit') {
        this.yaw = wrapPI(this.yaw - dx * kx);
        this.pitch = clamp(this.pitch - dy * ky, -1.35, 1.35);
      } else {
        this.chaseYaw = wrapPI(this.chaseYaw - dx * kx * 1.1);
        this.chasePitch = clamp(this.chasePitch + dy * ky, -0.2, 1.2);
      }
    });
    const end = e => {
      if (e.pointerId !== this.pointerId) return;
      this.dragging = false; this.pointerId = null;
      el.style.cursor = 'grab';
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    el.addEventListener('wheel', e => {
      if (this.mode !== 'chase') return;
      e.preventDefault();
      this.chaseDist = clamp(this.chaseDist + e.deltaY * 0.08, 35, 320);
    }, { passive: false });
    el.style.cursor = 'grab';
  }

  setMode(mode) {
    this.mode = mode === 'chase' ? 'chase' : 'cockpit';
    this.resetLook();
  }

  toggle() { this.setMode(this.mode === 'cockpit' ? 'chase' : 'cockpit'); return this.mode; }

  resetLook() { this.yaw = 0; this.pitch = 0; this.chaseYaw = 0; this.chasePitch = 0.13; }

  /** HUD에 360° 시점 회전량을 보여줄 때 (모드별) */
  lookDegrees() { return Math.round((this.mode === 'cockpit' ? this.yaw : this.chaseYaw) * 180 / PI); }

  update(dt, group, spec, state) {
    const cam = this.camera;
    if (!group) return;
    if (this.mode === 'cockpit') {
      const eyeLocal = new THREE.Vector3(0, spec.cockpit.eyeY, spec.length * spec.cockpit.eyeZ);
      const eye = group.localToWorld(eyeLocal.clone());
      const portraitNow = (cam.aspect || 1) < 0.9;
      const dir = new THREE.Vector3(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch)
      );
      // 세로 화면은 하늘 비중이 커지므로 기본 시선을 살짝 아래로 둬 계기판을 더 보여줍니다.
      // 계기판이 화면 아래로 너무 내려가지 않도록 기본 시선을 살짝 아래로 둡니다.
      if (this.pitch > -0.5) dir.y -= portraitNow ? 0.085 : 0.055;
      dir.normalize().applyQuaternion(group.quaternion);
      // 비행 중 상시 흔들림은 없습니다 — 기장 시점은 완전히 고정되고,
      // 접지·충돌 충격(impact())에서만 잠깐 흔들립니다.
      cam.position.copy(eye);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(group.quaternion);
      cam.up.copy(up);
      // 세로 화면(폰)에서는 가로 화각이 좁아 계기판이 잘리므로 FOV를 넓히고 살짝 뒤로 물러납니다.
      // 가로 화면에서는 화면비가 커져도 기준 화각(75°)을 유지합니다.
      const aspect = cam.aspect || 1;
      const portrait = aspect < 0.9;
      if (portrait) {
        // 세로에서 최소 가로 화각 62°를 확보하고, 그 이상은 과하지 않게 96°에서 멈춥니다.
        const need = 2 * Math.atan(Math.tan((62 * PI / 180) / 2) / Math.max(0.3, aspect)) / PI * 180;
        cam.fov = clamp(need, 84, 94);
      } else {
        cam.fov = 75;
      }
      cam.near = 0.05;
      cam.far = 30000;
      cam.updateProjectionMatrix();
      cam.lookAt(eye.clone().add(dir));
      // 고개를 돌리면 조종실 프레임이 시야를 가리지 않도록 약간 앞으로
      cam.position.addScaledVector(dir, portrait ? -0.36 : 0.02);
      if (portrait) cam.position.y += 0.04;
    } else {
      const dist = this.chaseDist;
      const offset = new THREE.Vector3(
        Math.sin(this.chaseYaw + PI) * Math.cos(this.chasePitch),
        Math.sin(this.chasePitch),
        Math.cos(this.chaseYaw + PI) * Math.cos(this.chasePitch)
      ).multiplyScalar(dist).applyQuaternion(group.quaternion);
      const target = group.position.clone().add(new THREE.Vector3(0, spec.fuselageR + 2, 0));
      const want = target.clone().add(offset);
      const k = 1 - Math.exp(-dt * 5.5);
      this.smoothPos.lerp(want, k);
      cam.position.copy(this.smoothPos);
      cam.up.set(0, 1, 0);
      cam.fov = 58;
      cam.near = 0.1;
      cam.far = 30000;
      cam.updateProjectionMatrix();
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(group.quaternion);
      cam.lookAt(target.clone().addScaledVector(forward, Math.min(30, spec.length * 0.35)));
    }
    // 접지·충돌 충격 흔들림 (impact() 로 들어온 값이 빠르게 줄어듭니다)
    this.shake = Math.max(0, (this.shake || 0) - dt * 3.2);
    this.shakePos.set(0, 0, 0);
    if (this.shake > 0.001) {
      // 기장 시점은 눈이 계기판 바로 앞이라 같은 값이 훨씬 크게 보입니다.
      const amp = this.shake * (this.mode === 'cockpit' ? 0.5 : 1.4);
      this.shakePos.set((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp * 0.7, (Math.random() - 0.5) * amp * 0.6);
      cam.position.add(this.shakePos);
      // 회전 흔들림(살짝 기울기) — 충격 순간에만
      cam.rotateZ((Math.random() - 0.5) * this.shake * 0.035);
      cam.rotateX((Math.random() - 0.5) * this.shake * 0.02);
    }
  }

  /** 충돌·접지 충격 — 화면 흔들림 강도 (0~1.6). value 가 0 이면 흔들림 없음 */
  impact(v = 1) {
    this.shake = Math.max(this.shake || 0, Math.min(1.6, Math.max(0, v)));
    this.lastImpact = { value: v, t: performance.now(), mode: this.mode };
  }

  /** 기수 방향 기준 360° 시점을 HUD에 표시할 때 */
  headingOffset() { return this.mode === 'cockpit' ? this.yaw : this.chaseYaw; }
}

export function makeCamera() {
  const cam = new THREE.PerspectiveCamera(70, 1, 0.05, 30000);
  cam.position.set(0, 6, -20);
  return cam;
}

/** 외부 시점에서 기체를 한 바퀴 도는 메뉴용 카메라 */
export class MenuOrbit {
  constructor(camera) { this.camera = camera; this.t = 0; }
  update(dt, center, radius = 70, height = 26) {
    this.t += dt * 0.25;
    const cam = this.camera;
    cam.position.set(center.x + Math.sin(this.t) * radius, center.y + height, center.z + Math.cos(this.t) * radius);
    cam.up.set(0, 1, 0);
    cam.lookAt(center.x, center.y + 2, center.z);
  }
}

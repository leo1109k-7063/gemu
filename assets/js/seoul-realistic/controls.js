// 🎮 GTA식 3인칭 어깨너머 추적 카메라 · WASD/달리기/점프/질주 40m/s/자유비행 · 모바일 조이스틱
import * as T from '../landing/vendor/three.module.min.js';
import { WORLD_HALF, WATER_Y, clamp } from './map.js?v=20261224npc1';

const TAU = Math.PI * 2;
const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return a + d * Math.min(1, t);
};

export function createControls({ camera, dom, map, world, rig, isTouch }) {
  const player = {
    x: 0, y: 0, z: 0, vy: 0, facingYaw: 0, onGround: true, swim: false,
    moving: false, running: false, speed: 0, phase: 0, moveX: 0, moveZ: 0,
  };
  const cam = { yaw: Math.PI, pitch: 0.24, dist: 4.6, targetDist: 4.6, shoulder: 0.62, fov: 62 };
  const state = { runToggle: false, sprint: false, fly: false, pointerLock: false, fps: 0, quality: 'high' };
  let armedProvider = () => false; // 무기 장착 중에는 R(장전)·F(발사)를 무기 입력에 양보
  const isArmed = () => { try { return !!armedProvider(); } catch { return false; } };
  let lookScale = null; // 스코프 배율 등에 따른 시점 감도 배율 (null이면 기본)
  let actionGuard = null; // 차량 탑승/주행 중에는 이동·비행 토글 키를 양보
  let wheelInterceptor = null; // 스코프 확대/축소 중 휠은 카메라 줌 대신 배율 전환으로
  const applyLook = (dx, dy) => {
    const k = lookScale ? (lookScale() || 1) : 1;
    cam.yaw -= dx * 0.0042 * k;
    cam.pitch = clamp(cam.pitch + dy * 0.0034 * k, -0.42, 1.12);
  };
  const keys = new Set();
  const joy = { x: 0, y: 0, active: false };
  let jumpQueued = false, jumpHeld = false;
  let dragging = false, dragId = null, lastPX = 0, lastPY = 0;
  const camPos = new T.Vector3();
  const camTarget = new T.Vector3();
  let camInit = false;

  const isEditable = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

  /* ---------- 키보드 ---------- */
  const onKeyDown = (e) => {
    if (isEditable(e.target)) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (actionGuard && actionGuard(e.code)) return;
    if (e.code === 'Space' && !e.repeat) { jumpQueued = true; jumpHeld = true; }
    if (e.code === 'KeyR' && !e.repeat && !isArmed()) setSprint(!state.sprint);
    if (e.code === 'KeyF' && !e.repeat && !isArmed()) setFly(!state.fly);
    if (e.code === 'KeyC' && !e.repeat) resetCamera();
    if (e.code === 'KeyP' && !e.repeat) togglePointerLock();
  };
  const onKeyUp = (e) => { keys.delete(e.code); if (e.code === 'Space') jumpHeld = false; };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { keys.clear(); jumpHeld = false; });

  /* ---------- 마우스/터치 드래그 회전 + 휠 줌 ---------- */
  const onContextMenu = (e) => e.preventDefault();
  dom.addEventListener('contextmenu', onContextMenu);
  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    if (dragging) return;
    dragging = true; dragId = e.pointerId; lastPX = e.clientX; lastPY = e.clientY;
    try { dom.setPointerCapture(e.pointerId); } catch {}
  };
  const onPointerMove = (e) => {
    if (!dragging || e.pointerId !== dragId) return;
    const dx = e.clientX - lastPX, dy = e.clientY - lastPY;
    lastPX = e.clientX; lastPY = e.clientY;
    applyLook(dx, dy);
  };
  const endDrag = (e) => { if (e.pointerId === dragId) { dragging = false; dragId = null; } };
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerup', endDrag);
  dom.addEventListener('pointercancel', endDrag);
  const onWheel = (e) => {
    e.preventDefault();
    if (wheelInterceptor && wheelInterceptor(e)) return;
    const k = Math.exp(clamp(e.deltaY, -240, 240) * 0.0014);
    cam.targetDist = clamp(cam.targetDist * k, 1.3, 40);
  };
  dom.addEventListener('wheel', onWheel, { passive: false });

  // 포인터락 (더블클릭 또는 버튼)
  let lockedDrag = false;
  const onLockMove = (e) => {
    if (document.pointerLockElement !== dom) return;
    // 포인터락 중에도 일반 pointermove 가 간헐적으로 오므로 movementX 로 처리
    const dx = e.movementX || 0, dy = e.movementY || 0;
    const k = lookScale ? (lookScale() || 1) : 1;
    cam.yaw -= dx * 0.0024 * k;
    cam.pitch = clamp(cam.pitch + dy * 0.0022 * k, -0.42, 1.12);
  };
  document.addEventListener('mousemove', onLockMove);
  document.addEventListener('pointerlockchange', () => {
    state.pointerLock = document.pointerLockElement === dom;
    document.body.classList.toggle('pointer-locked', state.pointerLock);
  });
  dom.addEventListener('dblclick', togglePointerLock);
  function togglePointerLock() {
    if (document.pointerLockElement === dom) document.exitPointerLock?.();
    else dom.requestPointerLock?.();
  }

  /* ---------- 모바일 조이스틱 ---------- */
  function attachMobile({ joyEl, knobEl, jumpEl, runEl, sprintEl, flyEl }) {
    if (joyEl) {
      let joyId = null, cx = 0, cy = 0;
      const R = 48;
      const start = (e) => {
        if (joyId !== null) return;
        joyId = e.pointerId;
        const r = joyEl.getBoundingClientRect();
        cx = r.left + r.width / 2; cy = r.top + r.height / 2;
        joy.active = true; move(e);
        try { joyEl.setPointerCapture(e.pointerId); } catch {}
        e.preventDefault(); e.stopPropagation();
      };
      const move = (e) => {
        if (e.pointerId !== joyId) return;
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const d = Math.hypot(dx, dy);
        if (d > R) { dx = dx / d * R; dy = dy / d * R; }
        joy.x = dx / R; joy.y = dy / R;
        knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
        e.preventDefault(); e.stopPropagation();
      };
      const end = (e) => {
        if (e.pointerId !== joyId) return;
        joyId = null; joy.active = false; joy.x = 0; joy.y = 0;
        knobEl.style.transform = '';
      };
      joyEl.addEventListener('pointerdown', start);
      joyEl.addEventListener('pointermove', move);
      joyEl.addEventListener('pointerup', end);
      joyEl.addEventListener('pointercancel', end);
      knobEl?.addEventListener('pointerdown', start);
    }
    if (jumpEl) {
      jumpEl.addEventListener('pointerdown', (e) => { e.preventDefault(); jumpQueued = true; jumpHeld = true; });
      jumpEl.addEventListener('pointerup', () => { jumpHeld = false; });
      jumpEl.addEventListener('pointercancel', () => { jumpHeld = false; });
    }
    if (runEl) runEl.addEventListener('pointerdown', (e) => {
      e.preventDefault(); state.runToggle = !state.runToggle;
      runEl.classList.toggle('on', state.runToggle);
    });
    if (sprintEl) sprintEl.addEventListener('pointerdown', (e) => { e.preventDefault(); setSprint(!state.sprint); });
    if (flyEl) flyEl.addEventListener('pointerdown', (e) => { e.preventDefault(); setFly(!state.fly); });
  }

  function setSprint(v) {
    state.sprint = !!v;
    if (state.sprint) state.fly = false;
    document.getElementById('btnSprint')?.classList.toggle('on', state.sprint);
    document.getElementById('btnFly')?.classList.toggle('on', state.fly);
    document.getElementById('flightHud')?.classList.toggle('show', state.fly);
  }
  function setFly(v) {
    state.fly = !!v;
    if (state.fly) {
      state.sprint = false;
      player.vy = 0;
      player.y = Math.max(player.y, player.y + 12);
    }
    document.getElementById('btnFly')?.classList.toggle('on', state.fly);
    document.getElementById('btnSprint')?.classList.toggle('on', state.sprint);
    document.getElementById('flightHud')?.classList.toggle('show', state.fly);
  }
  function resetCamera() {
    cam.yaw = Math.PI; cam.pitch = 0.24; cam.targetDist = 4.6;
  }

  /* ---------- 이동 · 물리 ---------- */
  function updatePlayer(dt) {
    const fwdKey = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const strafeKey = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    let f = fwdKey - joy.y;
    let s = strafeKey + joy.x;
    const mag = Math.hypot(f, s);
    if (mag > 1) { f /= mag; s /= mag; }
    player.moving = mag > 0.06;

    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    // 카메라 전방/우측 (yaw=π 이면 전방 = +z 남쪽, 우측 = -x 서쪽)
    const fx = -sy, fz = -cy, rx = cy, rz = -sy;
    let mx = fx * f + rx * s, mz = fz * f + rz * s;
    const ml = Math.hypot(mx, mz);
    if (ml > 1e-4) { mx /= ml; mz /= ml; }
    player.moveX = mx; player.moveZ = mz;

    const shiftRun = keys.has('ShiftLeft') || keys.has('ShiftRight') || state.runToggle;
    let speed = 0;

    if (state.fly) {
      // 자유 비행: 카메라 방향 수평 40m/s, Space 상승 / C 하강
      speed = 40;
      const vy = (jumpHeld || keys.has('Space') ? 24 : 0) - (keys.has('KeyC') || keys.has('ControlLeft') ? 24 : 0);
      if (player.moving) {
        player.x += mx * speed * dt;
        player.z += mz * speed * dt;
      }
      player.y = clamp(player.y + vy * dt, 2, 620);
      player.vy = 0; player.onGround = false; player.swim = false;
      player.running = player.moving;
      player.facingYaw = lerpAngle(player.facingYaw, Math.atan2(mx || fx, mz || fz), dt * 8);
      if (player.moving) player.phase += dt * 6;
      player.x = clamp(player.x, -WORLD_HALF, WORLD_HALF);
      player.z = clamp(player.z, -WORLD_HALF, WORLD_HALF);
    } else {
      const gi = world.groundInfo(player.x, player.z);
      const inWater = gi.water && !gi.bridge;
      player.swim = inWater;
      if (inWater) player.onGround = false;
      if (player.moving) {
        if (inWater) speed = 3.4;
        else if (state.sprint) speed = 40;
        else if (shiftRun) speed = 11;
        else speed = 5;
        if (!player.onGround && !inWater) speed *= state.sprint ? 1 : 0.92;
        const step = speed * dt;
        let nx = clamp(player.x + mx * step, -WORLD_HALF, WORLD_HALF);
        let nz = clamp(player.z + mz * step, -WORLD_HALF, WORLD_HALF);
        // 급경사(산 절벽) 제한: 한 프레임에 2.8m 이상 상승하면 막음
        const giN = world.groundInfo(nx, nz);
        if (!giN.bridge && giN.y - player.y > 2.8 && !giN.water) {
          // 벽에 막히면 축별로 시도
          const giX = world.groundInfo(nx, player.z);
          if (giX.y - player.y <= 2.8 || giX.water) nz = player.z;
          else {
            const giZ = world.groundInfo(player.x, nz);
            if (giZ.y - player.y <= 2.8 || giZ.water) nx = player.x; else { nx = player.x; nz = player.z; }
          }
        }
        player.x = nx; player.z = nz;
      }
      player.speed = speed;
      player.running = (shiftRun || state.sprint) && player.moving && !inWater;

      const gi2 = world.groundInfo(player.x, player.z);
      if (gi2.water && !gi2.bridge) {
        // 수영: 몸이 물에 반쯤 잠긴 높이로 부유
        const target = WATER_Y - 1.28 + Math.sin(performance.now() * 0.0022) * 0.045;
        if (jumpQueued) { player.vy = 2.6; jumpQueued = false; }
        player.vy -= 9 * dt;
        player.y += player.vy * dt;
        if (player.y < target) { player.y += (target - player.y) * Math.min(1, dt * 6); player.vy = Math.max(player.vy, 0); }
        if (player.y > WATER_Y + 0.4) player.vy -= 16 * dt;
        player.y = clamp(player.y, target - 0.5, WATER_Y + 0.25);
        player.onGround = false;
      } else {
        const groundY = gi2.y;
        if (jumpQueued && player.onGround) { player.vy = 8.3; player.onGround = false; }
        jumpQueued = false;
        if (player.onGround) {
          // 지형·교량 램프를 부드럽게 따라감
          const dy = groundY - player.y;
          if (dy <= 0.6 || Math.abs(dy) < 1.4) {
            player.y += dy * Math.min(1, dt * 16);
            if (Math.abs(groundY - player.y) < 0.03) player.y = groundY;
          }
          if (groundY > player.y + 0.02 && groundY - player.y < 1.6) player.y = groundY;
        } else {
          player.vy -= 26 * dt;
          player.y += player.vy * dt;
          if (player.y <= groundY) { player.y = groundY; player.vy = 0; player.onGround = true; }
        }
        if (player.y < groundY) player.y = groundY;
        // 낮은 구조물(보도 연석 0.17m)은 자연스럽게 밟음 — terrain 그대로
      }

      // 방향 전환
      if (player.moving) {
        const targetYaw = Math.atan2(mx, mz);
        player.facingYaw = lerpAngle(player.facingYaw, targetYaw, dt * 11);
      }
      // 보행 위상
      if (player.moving) {
        const rate = state.sprint ? 18 : (player.running ? 12.2 : 8.6);
        player.phase += dt * rate * (player.swim ? 0.65 : 1);
      } else {
        player.phase += dt * 0.5;
      }
    }

    if (rig) {
      rig.group.position.set(player.x, player.y, player.z);
      rig.group.rotation.y = player.facingYaw;
    }
  }

  /* ---------- 카메라 ---------- */
  function updateCamera(dt) {
    cam.dist += (cam.targetDist - cam.dist) * Math.min(1, dt * 10);
    cam.fov += ((player.running || state.sprint || state.fly ? 70 : 62) - cam.fov) * Math.min(1, dt * 4);
    if (Math.abs(camera.fov - cam.fov) > 0.05) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }

    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const dist = cam.dist;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const rx = cy, rz = -sy;
    const pivotY = player.y + 1.52 + (state.fly ? 0.2 : 0);
    const sh = dist > 1.6 ? cam.shoulder * Math.min(1, dist / 4) : 0;
    const tx = player.x + rx * sh, ty = pivotY, tz = player.z + rz * sh;
    // 카메라 위치 = 타깃 뒤쪽 (yaw 방향 반대)
    let px = tx + sy * cp * dist, py = ty + sp * dist + 0.15, pz = tz + cy * cp * dist;
    // 지면/물 관통 방지
    const gi = world.groundInfo(px, pz);
    const minY = Math.max(gi.bridge ? gi.y + 0.45 : gi.y + 0.45, WATER_Y + 0.35);
    if (py < minY) py = minY;
    py = Math.min(py, 600);
    px = clamp(px, -WORLD_HALF - 50, WORLD_HALF + 50);
    pz = clamp(pz, -WORLD_HALF - 50, WORLD_HALF + 50);
    if (!camInit) { camPos.set(px, py, pz); camTarget.set(tx, ty, tz); camInit = true; }
    const k = 1 - Math.exp(-dt * 16);
    camPos.x += (px - camPos.x) * k; camPos.y += (py - camPos.y) * k; camPos.z += (pz - camPos.z) * k;
    camTarget.x += (tx - camTarget.x) * k; camTarget.y += (ty - camTarget.y) * k; camTarget.z += (tz - camTarget.z) * k;
    camera.position.copy(camPos);
    camera.lookAt(camTarget.x + (-sy) * 1.2, camTarget.y + 0.05, camTarget.z + (-cy) * 1.2);
    if (rig) rig.group.visible = dist > 0.9;
  }

  /* ---------- 순간이동 ---------- */
  function placeAt(x, z, groundY, yaw) {
    player.x = clamp(x, -WORLD_HALF, WORLD_HALF);
    player.z = clamp(z, -WORLD_HALF, WORLD_HALF);
    const gi = world.groundInfo(player.x, player.z);
    player.y = groundY !== undefined ? groundY : (gi.water ? WATER_Y - 1.28 : gi.y);
    player.vy = 0; player.onGround = !gi.water; player.swim = !!gi.water;
    player.facingYaw = yaw ?? player.facingYaw;
    camInit = false;
  }
  function travelToLandmark(id) {
    const lm = map.landmarkById(id);
    if (!lm) return false;
    const sx = lm.x + (lm.spawn?.[0] || 0), sz = lm.z + (lm.spawn?.[1] || 0);
    const dx = lm.x - sx, dz = lm.z - sz;
    const len = Math.hypot(dx, dz) || 1;
    // 카메라가 랜드마크를 향하도록: 전방 = (-sin yaw, -cos yaw) = (dx,dz)/len
    cam.yaw = Math.atan2(-dx / len, -dz / len);
    cam.pitch = lm.camPitch ?? 0.22;
    cam.targetDist = lm.camDist ?? 16; cam.dist = cam.targetDist;
    placeAt(sx, sz, undefined, Math.atan2(dx / len, dz / len));
    return true;
  }
  // 검증용: 특정 좌표에서 특정 시선으로 배치
  function setView(x, z, yaw, pitch = 0.22, dist = 8, yOverride) {
    cam.yaw = yaw; cam.pitch = pitch; cam.targetDist = dist; cam.dist = dist;
    placeAt(x, z, yOverride !== undefined ? yOverride : undefined, yaw + Math.PI);
    // facingYaw = 카메라 전방: forward=(-sin yaw,-cos yaw) → atan2(fx,fz)=atan2(-sin,-cos)=yaw+π
    player.facingYaw = yaw + Math.PI;
  }

  function update(dt) {
    if (state.fly && jumpQueued) { /* jumpQueued는 상승 유지에 사용 */ }
    updatePlayer(dt);
    if (!state.fly) jumpQueued = false;
    updateCamera(dt);
  }

  function getState() {
    return {
      x: +player.x.toFixed(2), y: +player.y.toFixed(2), z: +player.z.toFixed(2),
      yaw: +cam.yaw.toFixed(3), pitch: +cam.pitch.toFixed(3), dist: +cam.dist.toFixed(2),
      facingYaw: +player.facingYaw.toFixed(3), moving: player.moving, running: player.running,
      onGround: player.onGround, swim: player.swim, speed: +player.speed.toFixed(1),
      sprint: state.sprint, fly: state.fly, pointerLock: state.pointerLock, fov: +cam.fov.toFixed(1),
    };
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('mousemove', onLockMove);
  }

  return {
    player, cam, state, keys, joy, update, travelToLandmark, setView, attachMobile,
    setSprint, setFly, resetCamera, togglePointerLock, getState, placeAt, dispose,
    setArmedProvider: (fn) => { armedProvider = fn || (() => false); },
    setLookScale: (fn) => { lookScale = fn || null; },
    setActionGuard: (fn) => { actionGuard = fn || null; },
    setWheelInterceptor: (fn) => { wheelInterceptor = fn || null; },
    isDragging: () => dragging,
  };
}

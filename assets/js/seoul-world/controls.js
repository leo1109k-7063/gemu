// 로블록스 스타일 3인칭 궤도 카메라 + WASD/터치 조작 + 중력·충돌·수영
import * as T from '../landing/vendor/three.module.min.js';
import { TILE, HALF, tileToWorld, worldToTile } from './mapdata.js?v=20261217seoul16';

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
};

export function createControls({ camera, dom, map, world, rig, isTouch }) {
  const player = {
    x: 0, y: 0, z: 0, vy: 0, facingYaw: 0,
    onGround: true, swim: false, moving: false, running: false, speed: 0, phase: 0,
  };
  const cam = { yaw: Math.PI, pitch: 0.34, dist: 14, targetDist: 14 };
  const state = { firstPerson: false, shiftLock: false, runToggle: false, fps: 0 };
  const keys = new Set();
  const joy = { x: 0, y: 0, active: false };
  let jumpQueued = false;
  let dragging = false, dragId = null, lastPX = 0, lastPY = 0;
  let lastStateCb = 0;
  const listeners = [];

  const isEditable = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

  /* ---------- 입력 ---------- */
  const onKeyDown = (e) => {
    if (isEditable(e.target)) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.code === 'Space' && !e.repeat) jumpQueued = true;
    if (e.code === 'KeyX' && !e.repeat) { state.shiftLock = !state.shiftLock; }
    if (e.code === 'KeyC' && !e.repeat) { resetCamera(); }
  };
  const onKeyUp = (e) => keys.delete(e.code);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  listeners.push(() => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); });

  const onContextMenu = (e) => e.preventDefault();
  dom.addEventListener('contextmenu', onContextMenu);

  const onPointerDown = (e) => {
    // 우클릭 드래그(로블록스식) + 좌클릭/터치 드래그 모두 카메라 회전
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    if (dragging) return;
    dragging = true; dragId = e.pointerId; lastPX = e.clientX; lastPY = e.clientY;
    try { dom.setPointerCapture(e.pointerId); } catch {}
  };
  const onPointerMove = (e) => {
    if (!dragging || e.pointerId !== dragId) return;
    const dx = e.clientX - lastPX, dy = e.clientY - lastPY;
    lastPX = e.clientX; lastPY = e.clientY;
    cam.yaw -= dx * 0.0048;
    cam.pitch = clamp(cam.pitch + dy * 0.0036, -0.32, 1.22);
  };
  const endDrag = (e) => {
    if (e.pointerId !== dragId) return;
    dragging = false; dragId = null;
  };
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerup', endDrag);
  dom.addEventListener('pointercancel', endDrag);
  listeners.push(() => {
    dom.removeEventListener('contextmenu', onContextMenu);
    dom.removeEventListener('pointerdown', onPointerDown);
    dom.removeEventListener('pointermove', onPointerMove);
    dom.removeEventListener('pointerup', endDrag);
    dom.removeEventListener('pointercancel', endDrag);
  });

  const onWheel = (e) => {
    e.preventDefault();
    const k = Math.exp(clamp(e.deltaY, -240, 240) * 0.0016);
    cam.targetDist = clamp(cam.targetDist * k, 0.5, 46);
  };
  dom.addEventListener('wheel', onWheel, { passive: false });
  listeners.push(() => dom.removeEventListener('wheel', onWheel));

  /* ---------- 모바일 컨트롤 ---------- */
  function attachMobile({ joyEl, knobEl, jumpEl, runEl }) {
    if (!joyEl) return;
    let joyId = null, cx = 0, cy = 0;
    const R = 44;
    const start = (e) => {
      if (joyId !== null) return;
      joyId = e.pointerId;
      const r = joyEl.getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      joy.active = true;
      move(e);
      try { joyEl.setPointerCapture(e.pointerId); } catch {}
      e.preventDefault();
    };
    const move = (e) => {
      if (e.pointerId !== joyId) return;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      joy.x = dx / R; joy.y = dy / R;
      knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
      e.preventDefault();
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
    if (jumpEl) jumpEl.addEventListener('pointerdown', (e) => { e.preventDefault(); jumpQueued = true; });
    if (runEl) runEl.addEventListener('pointerdown', (e) => {
      e.preventDefault(); state.runToggle = !state.runToggle;
      runEl.classList.toggle('on', state.runToggle);
    });
  }

  /* ---------- 충돌 ---------- */
  function collidesAt(x, z, radius = 0.55) {
    const [ptx, pty] = worldToTile(x, z);
    if (ptx < 1 || pty < 1 || ptx >= map.size - 1 || pty >= map.size - 1) return true;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = ptx + dx, ty = pty + dy;
        const c = map.at(tx, ty);
        const bi = world.buildingInfoAt(tx, ty);
        if (!bi && c !== 3 && c !== 82) continue;
        const [wx, wz] = tileToWorld(tx, ty);
        let hw, hd;
        if (bi) { hw = bi.w / 2; hd = bi.d / 2; }
        else { hw = TILE * 0.5; hd = TILE * 0.5; }
        const nx = clamp(x, wx - hw, wx + hw), nz = clamp(z, wz - hd, wz + hd);
        const ddx = x - nx, ddz = z - nz;
        if (ddx * ddx + ddz * ddz < radius * radius) return true;
      }
    }
    return false;
  }

  function tileCodeAtWorld(x, z) {
    const [tx, ty] = worldToTile(x, z);
    return { tx, ty, code: map.at(tx, ty) };
  }

  /* ---------- 이동·물리 ---------- */
  function updatePlayer(dt) {
    const fwdKey = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const strafeKey = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    let f = fwdKey - joy.y;      // 조이스틱 위(-y) = 전진
    let s = strafeKey + joy.x;
    if (joy.y > 0.86 && Math.abs(joy.x) < 0.4) { /* 뒤로 */ }
    const mag = Math.hypot(f, s);
    if (mag > 1) { f /= mag; s /= mag; }

    const running = keys.has('ShiftLeft') || keys.has('ShiftRight') || state.runToggle;
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    let mx = fx * f + rx * s;
    let mz = fz * f + rz * s;
    const mLen = Math.hypot(mx, mz);
    player.moving = mLen > 0.04;
    if (player.moving) { mx /= mLen; mz /= mLen; }

    const inWater = tileCodeAtWorld(player.x, player.z);
    const swimming = inWater.code === 2;
    player.swim = swimming;

    let speed = 0;
    if (player.moving) {
      speed = swimming ? (running ? 6.0 : 4.4) : (running ? 12.8 : 7.0);
      // 공중에서는 약간 느리게
      if (!player.onGround && !swimming) speed *= 0.85;
      const step = speed * dt;
      const nx = player.x + mx * step, nz = player.z + mz * step;
      if (!collidesAt(nx, player.z)) player.x = nx;
      if (!collidesAt(player.x, nz)) player.z = nz;
      // 월드 경계
      const lim = (HALF - 1.5) * TILE;
      player.x = clamp(player.x, -lim, lim);
      player.z = clamp(player.z, -lim, lim);
    }
    player.speed = speed;
    player.running = running && player.moving;

    // 지형 높이
    const cur = tileCodeAtWorld(player.x, player.z);
    const groundY = world.groundHeightAt(cur.tx, cur.ty);

    if (swimming) {
      player.onGround = false;
      // 부력: 몸이 물에 반쯤 잠긴 높이로 떠오름
      const floatY = -0.62;
      const target = floatY + Math.sin(performance.now() * 0.0022) * 0.05;
      if (jumpQueued) { player.vy = 4.6; jumpQueued = false; }
      player.vy -= 11 * dt;
      player.y += player.vy * dt;
      if (player.y < target) { player.y += (target - player.y) * Math.min(1, dt * 7); player.vy = Math.max(player.vy, 0); }
      if (player.y > 0.55) player.vy -= 20 * dt;
      player.y = clamp(player.y, -1.0, 0.75);
    } else {
      if (jumpQueued && player.onGround) { player.vy = 11.4; player.onGround = false; }
      jumpQueued = false;
      if (player.onGround) {
        // 계단 높이(교량·부두) 자연스럽게 오르기
        player.y += (groundY - player.y) * Math.min(1, dt * 14);
        if (Math.abs(player.y - groundY) < 0.02) player.y = groundY;
        // 발밑 타일이 산/물이 아니고 오르막이면 점프 없이 올라감
        if (groundY > player.y + 0.02 && groundY - player.y < 0.7) player.y = groundY;
      } else {
        player.vy -= 30 * dt;
        player.y += player.vy * dt;
        if (player.y <= groundY) { player.y = groundY; player.vy = 0; player.onGround = true; }
      }
      if (player.y < groundY) player.y = groundY;
    }

    // 방향
    if (state.shiftLock) {
      // 카메라가 보는 방향을 바라봄
      const targetYaw = Math.atan2(fx, fz);
      player.facingYaw = lerpAngle(player.facingYaw, targetYaw, dt * 12);
    } else if (player.moving) {
      const targetYaw = Math.atan2(mx, mz);
      player.facingYaw = lerpAngle(player.facingYaw, targetYaw, dt * 11);
    }

    // 위상(걷기/달리기 애니메이션)
    if (player.moving) player.phase += dt * (player.swim ? 5.5 : (player.running ? 11.5 : 8.2));
    else player.phase += dt * 0.6;

    // 아바타에 전달
    if (rig) {
      rig.group.position.set(player.x, player.y, player.z);
      rig.group.rotation.y = player.facingYaw;
    }
  }

  /* ---------- 카메라 ---------- */
  function updateCamera(dt) {
    // 부드럽게 거리 보간
    cam.dist += (cam.targetDist - cam.dist) * Math.min(1, dt * 12);
    const wantFirst = cam.targetDist <= 1.25;
    state.firstPerson = wantFirst;
    const targetY = player.y + 1.55;

    if (wantFirst) {
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      camera.position.set(player.x, player.y + 1.72, player.z);
      camera.lookAt(player.x - Math.sin(cam.yaw) * cp * 10, player.y + 1.72 - sp * 10, player.z - Math.cos(cam.yaw) * cp * 10);
    } else {
      let dist = Math.max(1.3, cam.dist);
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      let cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < 14; i++) {
        cx = player.x + Math.sin(cam.yaw) * cp * dist;
        cy = targetY + sp * dist;
        cz = player.z + Math.cos(cam.yaw) * cp * dist;
        const [ctx, cty] = worldToTile(cx, cz);
        const bh = world.buildingHeightAt(ctx, cty);
        if (cy > bh + 0.55 && cy > 0.35) break;
        dist *= 0.84;
        if (dist < 1.4) break;
      }
      camera.position.set(cx, Math.max(0.35, cy), cz);
      camera.lookAt(player.x, targetY, player.z);
    }
    if (rig) rig.group.visible = !wantFirst;
  }

  function resetCamera() {
    cam.yaw = Math.PI; cam.pitch = 0.3; cam.targetDist = 9;
  }

  function travelToTile(tx, ty) {
    const [wx, wz] = tileToWorld(tx, ty);
    player.x = wx; player.z = wz;
    player.y = world.groundHeightAt(tx, ty);
    player.vy = 0; player.onGround = true; player.swim = false;
    player.facingYaw = Math.atan2(-Math.sin(cam.yaw), -Math.cos(cam.yaw));
  }
  function travelToLandmark(id) {
    const lm = map.landmarkById(id);
    if (!lm) return false;
    // 랜드마크 구조물 밖 도착 지점이 있으면 그 타일로 (건물 속에 스폰되지 않게)
    const sp = world?.spawnTile?.(id);
    if (sp) travelToTile(sp.tx, sp.ty);
    else travelToTile(lm.x, lm.y);
    // 도착하면 카메라가 랜드마크 조형물을 바라보게 방향을 맞춘다
    const entry = world?.landmarkPositions?.find?.((l) => l.id === id);
    if (entry) {
      const dx = entry.wx - player.x, dz = entry.wz - player.z;
      if (Math.hypot(dx, dz) > 0.5) cam.yaw = Math.atan2(-dx, -dz);
    }
    return true;
  }

  function update(dt) {
    updatePlayer(dt);
    updateCamera(dt);
  }

  function getState() {
    const [tx, ty] = worldToTile(player.x, player.z);
    return {
      tx, ty, x: player.x, y: player.y, z: player.z,
      moving: player.moving, running: player.running, swim: player.swim, onGround: player.onGround,
      firstPerson: state.firstPerson, shiftLock: state.shiftLock, runToggle: state.runToggle,
      yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist,
    };
  }

  const controls = {
    player, cam, state, update, updateCamera, getState,
    attachMobile, travelToTile, travelToLandmark, resetCamera,
    setShiftLock(v) { state.shiftLock = !!v; },
    toggleShiftLock() { state.shiftLock = !state.shiftLock; return state.shiftLock; },
    zoomBy(delta) { cam.targetDist = clamp(cam.targetDist + delta, 0.5, 46); },
    dispose() { for (const fn of listeners) fn(); },
  };
  return controls;
}

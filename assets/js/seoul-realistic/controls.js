// 🎮 GTA식 3인칭 어깨너머 추적 카메라 · WASD/달리기/점프/질주 40m/s/자유비행 · 모바일 조이스틱
import * as T from '../landing/vendor/three.module.min.js';
import { WORLD_HALF, WATER_Y, clamp } from './map.js?v=20261224npc1';

import { WALK_SPEED, RUN_SPEED, SPRINT_SPEED, approachSpeed, gaitDistance } from './character-motion.js?v=20270101motion1';
const TAU = Math.PI * 2;
const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return a + d * Math.min(1, t);
};

export function createControls({ camera, dom, map, world, rig, isTouch }) {
  // 월드별 경계/수면 높이 (부산 real-map 21km · WY 0 / 서울 기본값 폴백)
  const WH = (world && Number.isFinite(world.worldHalf)) ? world.worldHalf : WORLD_HALF;
  const WY = (world && Number.isFinite(world.waterY)) ? world.waterY : WATER_Y;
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
  /* ---------- 건물·랜드마크 충돌 (플레이어 캡슐 vs OBB/AABB, 서브스텝 슬라이드) ----------
     ★ busan6 근본 수정: 기존에는 보행·질주·비행 이동에 건물 충돌 판정이 전혀 없어 벽을 그대로 통과했다.
     - world.buildings(렌더와 동일한 배치: x,z,w,d,yaw,baseY,top) OBB + world.landmarkObstacles(AABB, top)를 검사한다.
     - 한 번에 PLAYER_R(반지름)만큼 겹치면 가장 가까운 면 법선으로 밀어내 슬라이드(벽을 따라 미끄러짐)가 된다.
     - 이동은 0.26m 이하 서브스텝으로 나눠 질주 40m/s·낙하에서도 얇은 건물을 뚫지 않는다.
     - 스폰·텔레포트·착지 시 건물 내부면 가장 가까운 바깥으로 자동 탈출시킨다. */
  const PLAYER_R = 0.34;
  const PLAYER_H = 1.72;
  let vehicleProvider=()=>[];
  function resolveSolidOnce(x, z, y) {
    let hit = false;
    const blds = world.buildings;
    if (blds && world.buildingsNear) {
      const near = world.buildingsNear(x, z);
      for (let i = 0; i < near.length; i++) {
        const b = blds[near[i]]; if (!b) continue;
        const top = b.top !== undefined ? b.top : b.baseY + b.h;
        if (y >= top - 0.08 || y + PLAYER_H <= b.baseY + 0.05) continue; // 위로 넘어가거나 아래층이면 통과
        const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
        const dx = x - b.x, dz = z - b.z;
        const lx = c * dx - s * dz, lz = s * dx + c * dz;
        const hx = b.w / 2, hz = b.d / 2;
        const qx = clamp(lx, -hx, hx), qz = clamp(lz, -hz, hz);
        const ox = lx - qx, oz = lz - qz;
        const d2 = ox * ox + oz * oz;
        if (d2 >= PLAYER_R * PLAYER_R) continue;
        let nlx, nlz, pen;
        if (d2 > 1e-10) { const d = Math.sqrt(d2); nlx = ox / d; nlz = oz / d; pen = PLAYER_R - d; }
        else {
          const px = hx - Math.abs(lx), pz = hz - Math.abs(lz);
          if (px < pz) { nlx = Math.sign(lx) || 1; nlz = 0; pen = PLAYER_R + px; }
          else { nlx = 0; nlz = Math.sign(lz) || 1; pen = PLAYER_R + pz; }
        }
        x += (c * nlx + s * nlz) * pen; z += (-s * nlx + c * nlz) * pen; hit = true;
      }
    }
    const obs = world.landmarkObstacles;
    if (obs) {
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        const otop = o.top || 0;
        if (otop > 0 && y >= otop - 0.08) continue;
        const obase = o.baseY !== undefined ? o.baseY : -1e9;
        if (y + PLAYER_H <= obase + 0.05) continue;
        if (x < o.x0 - PLAYER_R || x > o.x1 + PLAYER_R || z < o.z0 - PLAYER_R || z > o.z1 + PLAYER_R) continue;
        const qx = clamp(x, o.x0, o.x1), qz = clamp(z, o.z0, o.z1);
        const ox = x - qx, oz = z - qz;
        const d2 = ox * ox + oz * oz;
        let nx, nz, pen;
        if (d2 > 1e-10) { const d = Math.sqrt(d2); if (d >= PLAYER_R) continue; nx = ox / d; nz = oz / d; pen = PLAYER_R - d; }
        else {
          const px = Math.min(x - o.x0, o.x1 - x), pz = Math.min(z - o.z0, o.z1 - z);
          if (px < pz) { nx = (x - o.x0 < o.x1 - x) ? -1 : 1; nz = 0; pen = PLAYER_R + px; }
          else { nx = 0; nz = (z - o.z0 < o.z1 - z) ? -1 : 1; pen = PLAYER_R + pz; }
        }
        x += nx * pen; z += nz * pen; hit = true;
      }
    }
    // Parked cars use their own oriented body bounds; boarding temporarily owns the motion.
    for(const car of vehicleProvider()){
      if(Math.abs(x-car.x)>car.def.L/2+car.def.W/2+PLAYER_R||Math.abs(z-car.z)>car.def.L/2+car.def.W/2+PLAYER_R||y>car.y+car.def.H-.08||y+PLAYER_H<car.y)continue;
      const c=Math.cos(car.heading),s=Math.sin(car.heading),dx=x-car.x,dz=z-car.z;
      const lx=c*dx-s*dz,lz=s*dx+c*dz,hx=car.def.W/2,hz=car.def.L/2;
      const qx=clamp(lx,-hx,hx),qz=clamp(lz,-hz,hz),ox=lx-qx,oz=lz-qz;
      const d2=ox*ox+oz*oz;if(d2>=PLAYER_R*PLAYER_R)continue;
      let nx,nz,pen;
      if(d2>1e-10){const d=Math.sqrt(d2);nx=ox/d;nz=oz/d;pen=PLAYER_R-d;}
      else if(hx-Math.abs(lx)<hz-Math.abs(lz)){nx=Math.sign(lx)||1;nz=0;pen=PLAYER_R+hx-Math.abs(lx);}
      else{nx=0;nz=Math.sign(lz)||1;pen=PLAYER_R+hz-Math.abs(lz);}
      x+=(c*nx+s*nz)*pen;z+=(-s*nx+c*nz)*pen;hit=true;
    }
    return { x, z, hit };
  }
  function resolveSolid(x, z, y) {
    let px = x, pz = z, hit = false;
    for (let i = 0; i < 8; i++) {
      const r = resolveSolidOnce(px, pz, y);
      px = r.x; pz = r.z;
      if (!r.hit) break;
      hit = true;
    }
    return { x: px, z: pz, hit };
  }
  function isSolidAt(x, z, y) {
    const r = resolveSolidOnce(x, z, y);
    return Math.hypot(r.x - x, r.z - z) > 1e-6;
  }

  const keys = new Set();
  const joy = { x: 0, y: 0, active: false };
  let jumpQueued = false, jumpHeld = false, moveSpeed = 0;
  let resetMobile = () => {};
  function releaseInputs() { keys.clear(); jumpQueued = jumpHeld = false; moveSpeed=0; joy.x = joy.y = 0; joy.active = false; resetMobile(); }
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
  window.addEventListener('blur', releaseInputs);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseInputs(); });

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
  dom.addEventListener('lostpointercapture', endDrag);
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
      let R = 48;
      const start = (e) => {
        if (joyId !== null) return;
        joyId = e.pointerId;
        const r = joyEl.getBoundingClientRect();
        cx = r.left + r.width / 2; cy = r.top + r.height / 2;
        R = Math.max(20, Math.min(r.width,r.height) * .39);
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
        if (knobEl) knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
        e.preventDefault(); e.stopPropagation();
      };
      const end = (e) => {
        if (e.pointerId !== joyId) return;
        joyId = null; joy.active = false; joy.x = 0; joy.y = 0;
        if (knobEl) knobEl.style.transform = '';
      };
      joyEl.addEventListener('pointerdown', start);
      joyEl.addEventListener('pointermove', move);
      joyEl.addEventListener('pointerup', end);
      joyEl.addEventListener('pointercancel', end);
      joyEl.addEventListener('lostpointercapture', end);
      resetMobile = () => { joyId = null; if (knobEl) knobEl.style.transform = ''; };
      knobEl?.addEventListener('pointerdown', start);
    }
    if (jumpEl) {
      jumpEl.addEventListener('pointerdown', (e) => { e.preventDefault(); jumpQueued = true; jumpHeld = true; try { jumpEl.setPointerCapture(e.pointerId); } catch {} });
      jumpEl.addEventListener('pointerup', () => { jumpHeld = false; });
      jumpEl.addEventListener('pointercancel', () => { jumpHeld = false; });
      jumpEl.addEventListener('lostpointercapture', () => { jumpHeld = false; });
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
    const inputStrength = mag > .09 ? Math.min(1,(mag-.09)/.91) : 0;
    if (mag > 1) { f /= mag; s /= mag; }
    player.moving = inputStrength > 0;
    const oldX=player.x, oldZ=player.z;

    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    // 카메라 전방/우측 (yaw=π 이면 전방 = +z 남쪽, 우측 = -x 서쪽)
    const fx = -sy, fz = -cy, rx = cy, rz = -sy;
    let mx = fx * f + rx * s, mz = fz * f + rz * s;
    const ml = Math.hypot(mx, mz);
    if (ml > 1e-4) { mx /= ml; mz /= ml; }
    if (player.moving) { player.moveX = mx; player.moveZ = mz; }
    else if (moveSpeed > .04) { mx = player.moveX; mz = player.moveZ; }

    const shiftRun = keys.has('ShiftLeft') || keys.has('ShiftRight') || state.runToggle;
    let speed = 0;

    if (state.fly) {
      // 자유 비행: 카메라 방향 수평 40m/s, Space 상승 / C 하강
      speed = 40;
      const vy = (jumpHeld || keys.has('Space') ? 24 : 0) - (keys.has('KeyC') || keys.has('ControlLeft') ? 24 : 0);
      const nY = clamp(player.y + vy * dt, 2, 620);
      if (player.moving) {
        // 비행도 건물 높이 아래면 벽을 뚫지 못하도록 서브스텝 충돌 (건물 위 고도에서는 자유 통과)
        const fdx = mx * speed * dt, fdz = mz * speed * dt;
        const fdist = Math.hypot(fdx, fdz);
        const fSub = Math.max(1, Math.min(16, Math.ceil(fdist / 0.45)));
        for (let i = 0; i < fSub; i++) {
          const rr = resolveSolid(clamp(player.x + fdx / fSub, -WH, WH), clamp(player.z + fdz / fSub, -WH, WH), nY);
          player.x = rr.x; player.z = rr.z;
        }
      }
      player.y = nY;
      // 하강 중 건물 지붕 위에서 내려오면 내부로 들어가지 않도록 바깥으로 밀어낸다
      { const rr = resolveSolid(player.x, player.z, player.y); player.x = clamp(rr.x, -WH, WH); player.z = clamp(rr.z, -WH, WH); }
      player.vy = 0; player.onGround = false; player.swim = false; player.speed = player.moving ? speed : 0; moveSpeed = 0;
      player.running = player.moving;
      player.facingYaw = lerpAngle(player.facingYaw, Math.atan2(mx || fx, mz || fz), dt * 8);
      if (player.moving) player.phase += dt * 6;
      player.x = clamp(player.x, -WH, WH);
      player.z = clamp(player.z, -WH, WH);
    } else {
      const gi = world.groundInfo(player.x, player.z);
      const inWater = gi.water && !gi.bridge;
      player.swim = inWater;
      if (inWater) player.onGround = false;
      const target = inputStrength * (inWater?2.2:state.sprint?SPRINT_SPEED:shiftRun?RUN_SPEED:WALK_SPEED);
      moveSpeed = approachSpeed(moveSpeed,target,dt);
      speed = moveSpeed * (!player.onGround && !inWater ? .92 : 1);
      if (speed > .025) {
        const step = speed * dt;
        // 서브스텝: 0.26m 이하로 쪼개 이동하며 매 스텝 건물·랜드마크 충돌(슬라이드) + 급경사 제한 적용
        const dist = step;
        const nSub = Math.max(1, Math.min(24, Math.ceil(dist / 0.26)));
        const sx = (mx * step) / nSub, sz = (mz * step) / nSub;
        for (let si = 0; si < nSub; si++) {
          let tx = clamp(player.x + sx, -WH, WH);
          let tz = clamp(player.z + sz, -WH, WH);
          let rr = resolveSolid(tx, tz, player.y);
          tx = rr.x; tz = rr.z;
          // 급경사(산 절벽) 제한: 한 스텝에 2.8m 이상 상승하면 막음
          let giN = world.groundInfo(tx, tz);
          if (!giN.bridge && giN.y - player.y > 2.8 && !giN.water) {
            const ax = clamp(player.x + sx, -WH, WH), az = player.z;
            const ra = resolveSolid(ax, az, player.y);
            const ga = world.groundInfo(ra.x, ra.z);
            if (ga.bridge || ga.y - player.y <= 2.8 || ga.water) { tx = ra.x; tz = ra.z; }
            else {
              const bx2 = player.x, bz2 = clamp(player.z + sz, -WH, WH);
              const rb = resolveSolid(bx2, bz2, player.y);
              const gb = world.groundInfo(rb.x, rb.z);
              if (gb.bridge || gb.y - player.y <= 2.8 || gb.water) { tx = rb.x; tz = rb.z; }
              else { tx = player.x; tz = player.z; }
            }
          }
          player.x = tx; player.z = tz;
        }
      }
      const travelled = Math.hypot(player.x-oldX,player.z-oldZ);
      player.speed = travelled / Math.max(dt,.001);
      player.moving = player.speed > .075;
      player.running = player.moving && player.speed > 2.35 && !inWater;

      const gi2 = world.groundInfo(player.x, player.z);
      if (gi2.water && !gi2.bridge) {
        // 수영: 몸이 물에 반쯤 잠긴 높이로 부유
        const target = WY - 1.28 + Math.sin(performance.now() * 0.0022) * 0.045;
        if (jumpQueued) { player.vy = 2.6; jumpQueued = false; }
        player.vy -= 9 * dt;
        player.y += player.vy * dt;
        if (player.y < target) { player.y += (target - player.y) * Math.min(1, dt * 6); player.vy = Math.max(player.vy, 0); }
        if (player.y > WY + 0.4) player.vy -= 16 * dt;
        player.y = clamp(player.y, target - 0.5, WY + 0.25);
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
        // 낙하·착지 중 건물 내부로 들어가면 가장 가까운 바깥으로 탈출
        { const rr = resolveSolid(player.x, player.z, player.y); if (rr.hit) { player.x = clamp(rr.x, -WH, WH); player.z = clamp(rr.z, -WH, WH); const gg = world.groundInfo(player.x, player.z); if (!player.onGround || player.y < gg.y) player.y = gg.water ? Math.max(player.y, WY - 1.28) : gg.y; } }
      }

      // 방향 전환
      if (player.moving) {
        const targetYaw = Math.atan2(mx, mz);
        player.facingYaw = lerpAngle(player.facingYaw, targetYaw, dt * 11);
      }
      // 보행 위상
      if (player.moving) {
        player.phase = (player.phase + TAU * travelled / (player.swim ? 1.4 : gaitDistance(player.speed,player.running))) % TAU;
      } else {
        /* retain last phase until next step */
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
    const minY = Math.max(gi.bridge ? gi.y + 0.45 : gi.y + 0.45, WY + 0.35);
    if (py < minY) py = minY;
    py = Math.min(py, 600);
    px = clamp(px, -WH - 50, WH + 50);
    pz = clamp(pz, -WH - 50, WH + 50);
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
    let px = clamp(x, -WH, WH), pz = clamp(z, -WH, WH);
    let gi = world.groundInfo(px, pz);
    let py = groundY !== undefined ? groundY : (gi.water && !gi.bridge ? WY - 1.28 : gi.y);
    // 스폰·빠른 이동·지도 클릭 텔레포트가 건물/랜드마크 내부면 바깥으로 밀어내고 지면 높이를 다시 잡는다
    const rr = resolveSolid(px, pz, py);
    if (rr.hit) {
      px = clamp(rr.x, -WH, WH); pz = clamp(rr.z, -WH, WH);
      gi = world.groundInfo(px, pz);
      if (groundY === undefined) py = gi.water && !gi.bridge ? WY - 1.28 : gi.y;
    }
    player.x = px; player.z = pz;
    player.y = py;
    player.vy = 0; player.onGround = !gi.water || !!gi.bridge; player.swim = !!gi.water && !gi.bridge;
    moveSpeed = 0; player.speed=0; player.moving=player.running=false; jumpQueued=false;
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
    setSprint, setFly, resetCamera, togglePointerLock, getState, placeAt, dispose, releaseInputs, updateCamera,
    setArmedProvider: (fn) => { armedProvider = fn || (() => false); },
    resolveSolid: (x, z, y) => resolveSolid(x, z, y === undefined ? player.y : y),
    isSolidAt: (x, z, y) => isSolidAt(x, z, y === undefined ? player.y : y),
    setLookScale: (fn) => { lookScale = fn || null; },
    setActionGuard: (fn) => { actionGuard = fn || null; },
    setVehicleProvider:fn=>{vehicleProvider=fn||(()=>[]);},
    setWheelInterceptor: (fn) => { wheelInterceptor = fn || null; },
    isDragging: () => dragging,
  };
}

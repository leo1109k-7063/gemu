// 🚗 서울 맵 GTA 차량 소환 · 탑승/하차 · 주행 물리(구동/제동/조향/드리프트/충돌) · 3인칭 추적 카메라
//    쇼룸 실차 모델(vehicles/model.js)을 그대로 소환하고, specs.js 문자열 제원에서 산출한 물리(vehicle-physics.js)로 달린다.
import * as T from '../landing/vendor/three.module.min.js';
import { CARS, VEHICLE_MAP } from '../vehicles/data.js?v=20261229cars6';
import { makeCar } from '../vehicles/model.js?v=20261229cars6';
import { getPhysics, formatSpecLine, MISSING_SPECS } from './vehicle-physics.js?v=20261230gta1';
import { WORLD_HALF, clamp } from './map.js?v=20261224npc1';

const TAU = Math.PI * 2;
const wrapAngle = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const lerpAngle = (a, b, t) => a + wrapAngle(b - a) * Math.min(1, t);

export function createDriveSystem({ scene, camera, world, controls, rig, weapons, npcs, onEvent, toast }) {
  const MAX_CARS = 3;
  const cars = []; // { serial, def, physics, model, x, y, z, heading, vx, vz, steer, wheelAngle, ... }
  let active = null;
  let serial = 0;
  let clock = 0;
  let handbrakeBtn = false;
  let lastBumpAt = -10;
  const lastPedHit = new Map();
  const camPos = new T.Vector3(), camTarget = new T.Vector3();
  let camInit = false;
  const emit = (type, data) => { try { onEvent?.(type, data); } catch (e) { /* noop */ } };

  /* ==================== 소환 위치 탐색 ==================== */
  function nearbyBuildingIdx(x, z) {
    const out = [];
    for (const dx of [-120, 0, 120]) for (const dz of [-120, 0, 120]) {
      const list = world.buildingsNear(x + dx, z + dz);
      for (let i = 0; i < list.length; i++) out.push(list[i]);
    }
    return out;
  }
  function circleVsOBB(cx, cz, r, b) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const dx = cx - b.x, dz = cz - b.z;
    const lx = c * dx - s * dz, lz = s * dx + c * dz;
    const hx = b.w / 2, hz = b.d / 2;
    const qx = clamp(lx, -hx, hx), qz = clamp(lz, -hz, hz);
    let ox = lx - qx, oz = lz - qz;
    const d2 = ox * ox + oz * oz;
    if (d2 > r * r) return null;
    let dist = Math.sqrt(d2), nlx, nlz;
    if (dist > 1e-4) { nlx = ox / dist; nlz = oz / dist; }
    else {
      const px = hx - Math.abs(lx), pz = hz - Math.abs(lz);
      if (px < pz) { nlx = Math.sign(lx) || 1; nlz = 0; dist = -px; } else { nlx = 0; nlz = Math.sign(lz) || 1; dist = -pz; }
    }
    const nx = c * nlx + s * nlz, nz = -s * nlx + c * nlz;
    return { nx, nz, pen: r - dist };
  }
  function roadNear(px, pz, maxDist) {
    let best = null, bd2 = maxDist * maxDist;
    for (const info of world.roads.roadInfos) {
      const s = info.samples;
      for (let i = 0; i < s.length; i++) {
        const dx = s[i].x - px, dz = s[i].z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 < bd2) { bd2 = d2; best = { x: s[i].x, z: s[i].z, y: s[i].y, tx: s[i].tx, tz: s[i].tz, hw: info.hw, info, dist: Math.sqrt(d2) }; }
      }
    }
    return best;
  }
  let trafficCache = null, trafficCacheAt = -10;
  function trafficPositions() {
    const tr = world.roads?.traffic;
    if (!tr?.getPositions) return [];
    // 소환 탐색에서만 쓰므로 프레임 내 1회 캐시
    if (!trafficCache || clock - trafficCacheAt > 0.2) { trafficCache = tr.getPositions(); trafficCacheAt = clock; }
    return trafficCache;
  }
  function clearSpot(x, z, r, def) {
    if (Math.abs(x) > WORLD_HALF - 12 || Math.abs(z) > WORLD_HALF - 12) return false;
    const gi = world.groundInfo(x, z);
    if (gi.water && !gi.bridge) return false;
    if (world.obstacleAt && world.obstacleAt(x, z, r + 0.2)) return false;
    const idx = nearbyBuildingIdx(x, z);
    for (let i = 0; i < idx.length; i++) if (circleVsOBB(x, z, r, world.buildings[idx[i]])) return false;
    for (const c of trafficPositions()) {
      if (Math.abs(c.x - x) < 9 && Math.abs(c.z - z) < 9 && Math.hypot(c.x - x, c.z - z) < c.len * 0.5 + r + 1.5) return false;
    }
    return true;
  }
  function findSpawnPoint(def) {
    const p = controls.player;
    const yaw = controls.cam.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw); // 카메라(플레이어) 전방
    const R = def.W / 2 + 0.55;
    // 1) 앞쪽 도로 위 (가장 가까운 차로에 차선 오프셋으로)
    for (const ahead of [14, 20, 9, 28, 36, 48]) {
      const rd = roadNear(p.x + fx * ahead, p.z + fz * ahead, 15);
      if (!rd) continue;
      const sign = (rd.tx * fx + rd.tz * fz) >= 0 ? 1 : -1;
      const hx = rd.tx * sign, hz = rd.tz * sign;
      const heading = Math.atan2(hx, hz);
      const laneOff = Math.min(rd.hw * 0.42, 2.6);
      // 우측 통행 차로: 전방 (hx,hz) 기준 오른쪽 = (hz, -hx)
      for (const side of [1, -1]) {
        const sx = rd.x + hz * side * laneOff, sz = rd.z - hx * side * laneOff;
        if (clearSpot(sx, sz, R, def)) return { x: sx, z: sz, heading, onRoad: true, roadName: rd.info.def.name };
      }
      if (clearSpot(rd.x, rd.z, R, def)) return { x: rd.x, z: rd.z, heading, onRoad: true, roadName: rd.info.def.name };
    }
    // 2) 앞쪽 빈 지면 (부채꼴)
    const base = yaw + Math.PI;
    for (const ahead of [7, 10, 14, 5, 18]) for (const ang of [0, -0.35, 0.35, -0.7, 0.7, 1.1, -1.1]) {
      const a = base + ang;
      const sx = p.x + Math.sin(a) * ahead, sz = p.z + Math.cos(a) * ahead;
      if (clearSpot(sx, sz, R, def)) return { x: sx, z: sz, heading: a, onRoad: false };
    }
    // 3) 최후: 앞쪽 4.5m 강제 배치
    return { x: clamp(p.x + Math.sin(base) * 4.5, -WORLD_HALF + 15, WORLD_HALF - 15), z: clamp(p.z + Math.cos(base) * 4.5, -WORLD_HALF + 15, WORLD_HALF - 15), heading: base, onRoad: false };
  }

  /* ==================== 차량 생성/제거 ==================== */
  function disposeCar(inst) {
    try { scene.remove(inst.model.g); } catch {}
    try {
      const geos = new Set(), mats = new Set();
      inst.model.g.traverse((o) => {
        if (o.isMesh) { if (o.geometry) geos.add(o.geometry); for (const m of [].concat(o.material)) if (m) mats.add(m); }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => { m.dispose(); });
    } catch {}
  }
  function removeCar(inst) {
    const i = cars.indexOf(inst);
    if (i >= 0) cars.splice(i, 1);
    if (active === inst) active = null;
    disposeCar(inst);
  }
  function summon(id) {
    const def = VEHICLE_MAP[id];
    if (!def || def.busId) return null;
    const physics = getPhysics(id);
    if (!physics) return null;
    // 최대 대수 초과 시 가장 오래된 비탑승 차량 제거 (탑승 중이면 그 차는 보존)
    let guard = 0;
    while (cars.length >= MAX_CARS && guard++ < 8) {
      const victim = cars.find((c) => c !== active) || cars[0];
      if (!victim) break;
      removeCar(victim);
    }
    const model = makeCar(def);
    model.g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = true; } });
    scene.add(model.g);
    const sp = findSpawnPoint(def);
    const gi = world.groundInfo(sp.x, sp.z);
    const inst = {
      serial: ++serial, def, physics, model,
      x: sp.x, y: gi.y, z: sp.z, heading: sp.heading,
      vx: 0, vz: 0, vF: 0, vR: 0, steer: 0, steerAngle: 0, wheelAngle: 0,
      handbrake: false, lights: false, signal: 'off', onRoad: sp.onRoad, roadName: sp.roadName || '',
      bumps: 0, lastPedKill: 0,
    };
    cars.push(inst);
    applyPose(inst, 0, true);
    emit('summon', { id, name: def.name, count: cars.length, max: MAX_CARS, onRoad: sp.onRoad, roadName: sp.roadName || '', physics });
    return inst;
  }

  /* ==================== 탑승 / 하차 ==================== */
  function nearestCar(maxDist = 4.2) {
    const p = controls.player;
    let best = null, bd = maxDist;
    for (const c of cars) {
      const dx = c.x - p.x, dz = c.z - p.z;
      const d = Math.hypot(dx, dz) - Math.min(1.2, c.def.L * 0.18);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  function nearCar() { return !active && !!nearestCar(4.2); }
  function enter(inst) {
    if (!inst) inst = nearestCar(4.2);
    if (!inst || active) return false;
    active = inst;
    inst.vx = inst.vz = inst.vF = inst.vR = 0; inst.steer = 0; inst.steerAngle = 0;
    controls.cam.yaw = inst.heading + Math.PI;
    controls.cam.pitch = 0.2;
    controls.cam.targetDist = Math.min(14, Math.max(7.5, inst.def.L * 1.75));
    controls.cam.dist = controls.cam.targetDist;
    camInit = false;
    if (rig) rig.group.visible = false;
    try { weapons?.setTrigger(false); } catch {}
    emit('enter', { id: inst.def.id, name: inst.def.name });
    return true;
  }
  function safeExitSpot(inst) {
    // 운전석(왼쪽 = +X 로컬) 밖으로 — 건물·물·장애물 피해 안전 위치 탐색
    const leftX = Math.cos(inst.heading), leftZ = -Math.sin(inst.heading);
    const fx = Math.sin(inst.heading), fz = Math.cos(inst.heading);
    const baseOff = inst.def.W / 2 + 1.0;
    const tries = [
      [leftX, leftZ, baseOff], [-leftX, -leftZ, baseOff],
      [fx, fz, inst.def.L / 2 + 1.2], [-fx, -fz, inst.def.L / 2 + 1.2],
      [leftX, leftZ, baseOff + 1.5], [fx + leftX, fz + leftZ, inst.def.L / 2 + 1.5],
    ];
    for (const [dx, dz, off] of tries) {
      const l = Math.hypot(dx, dz) || 1;
      const x = inst.x + (dx / l) * off, z = inst.z + (dz / l) * off;
      if (Math.abs(x) > WORLD_HALF - 4 || Math.abs(z) > WORLD_HALF - 4) continue;
      const gi = world.groundInfo(x, z);
      if (gi.water && !gi.bridge) continue;
      if (Math.hypot(gi.y - inst.y) > 2.2) continue;
      let blocked = world.obstacleAt ? !!world.obstacleAt(x, z, 0.35) : false;
      if (!blocked) for (const idx of nearbyBuildingIdx(x, z)) if (circleVsOBB(x, z, 0.35, world.buildings[idx])) { blocked = true; break; }
      if (!blocked) return { x, z };
    }
    return { x: inst.x + leftX * baseOff, z: inst.z + leftZ * baseOff };
  }
  function exit() {
    if (!active) return false;
    const inst = active;
    inst.vx = inst.vz = inst.vF = inst.vR = 0; inst.steer = 0; inst.handbrake = false; handbrakeBtn = false;
    const spot = safeExitSpot(inst);
    active = null;
    if (rig) rig.group.visible = true;
    controls.placeAt(spot.x, spot.z, undefined, inst.heading);
    // 하차 직후 차 사고 방지: 카메라를 차 뒤로
    controls.cam.yaw = inst.heading + Math.PI;
    controls.cam.targetDist = 5.4; controls.cam.dist = 5.4; controls.cam.pitch = 0.18;
    emit('exit', { id: inst.def.id, name: inst.def.name, x: spot.x, z: spot.z });
    return true;
  }
  function toggle() {
    if (active) return exit();
    const c = nearestCar(4.2);
    if (c) return enter(c);
    return false;
  }

  /* ==================== 주행 물리 ==================== */
  function bump(kind, strength) {
    if (clock - lastBumpAt < 0.55) return;
    lastBumpAt = clock;
    emit('bump', { kind, strength: +(strength || 0).toFixed(1) });
  }
  function stepActive(inst, dt) {
    const P = inst.physics, def = inst.def;
    const K = controls.keys || new Set();
    const joy = controls.joy || { x: 0, y: 0 };
    let thr = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) - (joy.y || 0);
    let st = (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) - (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (joy.x || 0);
    thr = clamp(thr, -1, 1); st = clamp(st, -1, 1);
    const hand = K.has('Space') || handbrakeBtn || inst.handbrake;
    inst.handbrake = hand;

    const h = inst.heading;
    const fx = Math.sin(h), fz = Math.cos(h);
    let vF = inst.vx * fx + inst.vz * fz;
    const vF0 = vF;
    let braking = false, reversing = false;

    const vmax = P.vmaxMs, vmaxRev = Math.min(12, vmax * 0.22);
    const engineA = (v) => Math.min(P.aGrip, (P.powerW * P.eff) / (P.massKg * Math.max(3.5, Math.abs(v))));
    if (thr > 0.04) {
      if (vF < -0.6) { vF = Math.min(0, vF + P.brakeMs2 * thr * dt); braking = true; }
      else if (!hand) vF += engineA(vF) * thr * dt;
    } else if (thr < -0.04) {
      if (vF > 0.6) { vF = Math.max(0, vF - P.brakeMs2 * (-thr) * dt); braking = true; }
      else { vF -= Math.min(P.aGrip * 0.62, (P.powerW * P.eff * 0.75) / (P.massKg * Math.max(3.5, Math.abs(vF)))) * (-thr) * dt; reversing = vF < -0.1; }
    }
    // R7 공기저항(½ρ·Cd·A·v²/m) + 구름저항(Crr·g) — 스로틀 유무와 무관하게 항상 작용
    vF -= P.dragK * vF * Math.abs(vF) * dt;
    {
      const roll = P.rollDecel * dt;
      if (Math.abs(vF) <= roll) vF = 0; else vF -= Math.sign(vF) * roll;
    }
    if (Math.abs(thr) < 0.04 && !hand && Math.abs(vF) > 0.02) {
      // 엔진 브레이크
      const eb = 0.35 * dt;
      if (Math.abs(vF) <= eb) vF = 0; else vF -= Math.sign(vF) * eb;
    }
    // 핸드브레이크(급제동)
    if (hand) {
      const hb = P.brakeMs2 * 0.82 * dt;
      if (Math.abs(vF) <= hb) vF = 0; else vF -= Math.sign(vF) * hb;
      braking = true;
    }
    vF = clamp(vF, -vmaxRev, vmax);

    // 조향각 (속도가 높을수록 최대 조향 제한)
    inst.steer += (st - inst.steer) * Math.min(1, dt * P.steerRate);
    const steerLimit = P.maxSteer * (1 - 0.6 * Math.min(1, Math.abs(vF) / (vmax * 0.55)));
    inst.steerAngle = inst.steer * steerLimit;

    // 요(yaw) 속도 — 저속은 자전거 모델, 고속은 코너링 한계(측면 g)로 제한
    let yawRate = 0;
    if (Math.abs(vF) > 0.2) {
      const geoYaw = (vF / P.wheelbase) * Math.tan(inst.steerAngle);
      const latCap = P.gripLatMax / Math.max(Math.abs(vF), 5.5);
      yawRate = clamp(geoYaw, -latCap, latCap);
      if (hand) yawRate *= 1.45;
      else yawRate *= 1 + (1 - clamp(P.gripLatRate / 13.5, 0, 1)) * 0.35; // 드리프트 성향 차량은 회전이 조금 더 날카롭게
    }
    // 종방향 변화량을 기존 헤딩 방향으로 속도 벡터에 반영
    const delta = vF - vF0;
    const wvx = inst.vx + fx * delta, wvz = inst.vz + fz * delta;
    // 차체 회전 → 속도 벡터는 관성으로 유지되며 새 헤딩 기준 측면 성분(미끄러짐)이 생긴다
    const dH = yawRate * dt;
    inst.heading = wrapAngle(h + dH);
    const nh = inst.heading, nfx = Math.sin(nh), nfz = Math.cos(nh), nrx = Math.cos(nh), nrz = -Math.sin(nh);
    let newVF = wvx * nfx + wvz * nfz;
    let newVR = wvx * nrx + wvz * nrz;
    // 타이어 그립: 측면 속도 감쇠 (핸드브레이크 시 그립 급감 → 드리프트)
    newVR *= Math.exp(-(hand ? 1.9 : P.gripLatRate) * dt);
    const latVelCap = Math.abs(newVF) * P.drift * 1.4 + 2.5;
    newVR = clamp(newVR, -latVelCap, latVelCap);
    inst.vx = nfx * newVF + nrx * newVR;
    inst.vz = nfz * newVF + nrz * newVR;
    inst.vF = newVF; inst.vR = newVR;

    // 이동 + 충돌
    let px = inst.x + inst.vx * dt, pz = inst.z + inst.vz * dt;
    const R = def.W / 2 + 0.12;
    const capOffs = [def.L * 0.27, -def.L * 0.27];
    const fxn = Math.sin(inst.heading), fzn = Math.cos(inst.heading);
    let collided = false;
    for (let iter = 0; iter < 2; iter++) {
      for (const off of capOffs) {
        const cx = px + fxn * off, cz = pz + fzn * off;
        const idx = nearbyBuildingIdx(cx, cz);
        for (let i = 0; i < idx.length; i++) {
          const hit = circleVsOBB(cx, cz, R, world.buildings[idx[i]]);
          if (hit) {
            px += hit.nx * hit.pen; pz += hit.nz * hit.pen;
            const vn = inst.vx * hit.nx + inst.vz * hit.nz;
            if (vn < 0) { inst.vx -= hit.nx * vn * 1.15; inst.vz -= hit.nz * vn * 1.15; collided = true; }
          }
        }
        if (world.obstacleAt && world.obstacleAt(cx, cz, R)) { px = inst.x; pz = inst.z; inst.vx *= 0.15; inst.vz *= 0.15; collided = true; }
      }
    }
    // 물(한강·샛강·호수) 진입 차단
    const giN = world.groundInfo(px, pz);
    if (giN.water && !giN.bridge) { px = inst.x; pz = inst.z; inst.vx *= 0.1; inst.vz *= 0.1; collided = true; }
    // 맵 경계
    if (Math.abs(px) > WORLD_HALF - 10) { px = clamp(px, -WORLD_HALF + 10, WORLD_HALF - 10); inst.vx *= -0.2; collided = true; }
    if (Math.abs(pz) > WORLD_HALF - 10) { pz = clamp(pz, -WORLD_HALF + 10, WORLD_HALF - 10); inst.vz *= -0.2; collided = true; }

    // NPC 교통 차량 충돌 (관통 방지 · 반발)
    const traffic = world.roads?.traffic?.getPositions ? world.roads.traffic.getPositions() : null;
    if (traffic) {
      const speedNow = Math.hypot(inst.vx, inst.vz);
      for (let i = 0; i < traffic.length; i++) {
        const c = traffic[i];
        if (Math.abs(c.x - px) > 12 || Math.abs(c.z - pz) > 12) continue;
        for (const off of capOffs) {
          const cx = px + fxn * off, cz = pz + fzn * off;
          const rad = R + Math.min(2.0, c.len * 0.24 + 0.8);
          const dx = cx - c.x, dz = cz - c.z;
          const d = Math.hypot(dx, dz);
          if (d < rad && d > 1e-4) {
            const nx = dx / d, nz = dz / d, pen = rad - d;
            px += nx * pen; pz += nz * pen;
            const vn = inst.vx * nx + inst.vz * nz;
            if (vn < 0) { inst.vx -= nx * vn * 1.3; inst.vz -= nz * vn * 1.3; if (speedNow > 1.5) bump('traffic', speedNow); }
            inst.vx *= 0.94; inst.vz *= 0.94;
          }
        }
      }
    }
    // 보행자 충돌 (속도 비례 피해 + 경보)
    if (npcs?.npcs) {
      const speedNow = Math.hypot(inst.vx, inst.vz);
      if (speedNow > 1.6) {
        for (let i = 0; i < npcs.npcs.length; i++) {
          const n = npcs.npcs[i];
          if (n.state === 'dead' || n.state === 'dying') continue;
          if (Math.abs(n.x - px) > 6 || Math.abs(n.z - pz) > 6) continue;
          for (const off of capOffs) {
            const cx = px + fxn * off, cz = pz + fzn * off;
            if (Math.hypot(n.x - cx, n.z - cz) < R + 0.5) {
              const lastT = lastPedHit.get(n.idx) ?? -10;
              if (clock - lastT > 0.7) {
                lastPedHit.set(n.idx, clock);
                const dir = { x: inst.vx / (speedNow || 1), z: inst.vz / (speedNow || 1) };
                try { npcs.hitNpc(n, { damage: Math.min(140, speedNow * 2.4), part: 'body', dir }); } catch {}
                inst.vx *= 0.9; inst.vz *= 0.9;
                bump('ped', speedNow);
              }
              break;
            }
          }
        }
      }
    }
    if (collided && Math.hypot(inst.vx, inst.vz) > 2.5) bump('wall', Math.hypot(inst.vx, inst.vz));
    if (collided) inst.bumps++;
    inst.x = px; inst.z = pz;
    // 충돌 후 헤딩 기준 성분 재계산
    inst.vF = inst.vx * Math.sin(inst.heading) + inst.vz * Math.cos(inst.heading);
    inst.vR = inst.vx * Math.cos(inst.heading) - inst.vz * Math.sin(inst.heading);
    inst.braking = braking; inst.reversing = reversing;
    inst.wheelAngle -= (inst.vF * dt) / Math.max(0.2, def.r);

    // 차선 변경 깜빡이 (조향 입력에 따라)
    inst.signal = Math.abs(st) > 0.45 && Math.abs(inst.vF) > 0.8 ? (st > 0 ? 'left' : 'right') : 'off';
    inst.lights = world.time === 'night' || world.time === 'sunset' || world.time === 'golden';

    applyPose(inst, dt, false);
  }

  function applyPose(inst, dt, snap) {
    const def = inst.def;
    const h = inst.heading;
    const fx = Math.sin(h), fz = Math.cos(h), lx = Math.cos(h), lz = -Math.sin(h);
    const wb2 = def.WB * 0.5, tr2 = def.W * 0.43;
    const gY = (x, z) => { const gi = world.groundInfo(x, z); return gi.y; };
    const hF = gY(inst.x + fx * wb2, inst.z + fz * wb2);
    const hR = gY(inst.x - fx * wb2, inst.z - fz * wb2);
    const hL = gY(inst.x + lx * tr2, inst.z + lz * tr2);
    const hRt = gY(inst.x - lx * tr2, inst.z - lz * tr2);
    const yT = (hF + hR + hL + hRt) / 4;
    if (snap) inst.y = yT; else inst.y += (yT - inst.y) * Math.min(1, dt * 14);
    const pitch = -Math.atan2(hF - hR, def.WB); // 앞이 높으면 노즈 업(rotation.x 음수)
    const roll = Math.atan2(hL - hRt, def.W * 0.86); // 왼쪽(+X)이 높으면 +Z 회전
    const g = inst.model.g;
    g.position.set(inst.x, inst.y, inst.z);
    g.rotation.order = 'YXZ';
    // 미세 서스펜션: 가속/제동 피치
    const accelPitch = clamp((inst.braking ? 0.012 : 0) + (Math.abs(inst.vF) > 0.1 ? -Math.sign(inst.vF) * 0 : 0), -0.02, 0.02);
    g.rotation.set(pitch + accelPitch, h, roll);
    // 바퀴: 모델 자체 update로 조향·깜빡이·라이트 갱신 후 회전각을 주행 속도에 맞춰 덮어쓴다
    try {
      inst.model.update(dt || 0, {
        rolling: false, steer: inst.steer, doorAmount: 0, doorAmounts: [0, 0, 0, 0],
        lights: inst.lights, signal: inst.signal, time: clock,
      });
    } catch {}
    const wheels = inst.model.wheels || [];
    const spdK = 1 - 0.45 * Math.min(1, Math.abs(inst.vF) / (inst.physics.vmaxMs || 80));
    for (const w of wheels) {
      if (w.isFront) w.steer.rotation.y = inst.steer * 0.5 * spdK;
      w.spin.rotation.x = inst.wheelAngle;
    }
  }

  /* ==================== 주행 카메라 ==================== */
  function updateDriveCamera(dt) {
    const inst = active; const cam = controls.cam;
    const spdRatio = clamp(Math.abs(inst.vF) / inst.physics.vmaxMs, 0, 1);
    cam.targetDist = clamp(cam.targetDist, 5.0, 16);
    cam.dist += (cam.targetDist - cam.dist) * Math.min(1, dt * 8);
    const dragging = controls.isDragging ? controls.isDragging() : false;
    if (!dragging) cam.yaw = lerpAngle(cam.yaw, inst.heading + Math.PI, dt * 2.6);
    cam.pitch = clamp(cam.pitch, 0.03, 0.85);
    const targetFov = 62 + 14 * spdRatio;
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 3);
    if (Math.abs(camera.fov - cam.fov) > 0.05) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }

    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const dist = cam.dist;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const tx = inst.x, ty = inst.y + Math.max(1.15, inst.def.H * 0.9), tz = inst.z;
    let px = tx + sy * cp * dist, py = ty + sp * dist + 0.25, pz = tz + cy * cp * dist;
    const gi = world.groundInfo(px, pz);
    const minY = gi.y + 0.5;
    if (py < minY) py = minY;
    px = clamp(px, -WORLD_HALF - 40, WORLD_HALF + 40);
    pz = clamp(pz, -WORLD_HALF - 40, WORLD_HALF + 40);
    if (!camInit) { camPos.set(px, py, pz); camTarget.set(tx, ty, tz); camInit = true; }
    const k = 1 - Math.exp(-dt * 10);
    camPos.x += (px - camPos.x) * k; camPos.y += (py - camPos.y) * k; camPos.z += (pz - camPos.z) * k;
    camTarget.x += (tx - camTarget.x) * k; camTarget.y += (ty - camTarget.y) * k; camTarget.z += (tz - camTarget.z) * k;
    camera.position.copy(camPos);
    // 차보다 살짝 앞을 내다본다
    const fx = Math.sin(inst.heading), fz = Math.cos(inst.heading);
    camera.lookAt(camTarget.x + fx * 2.2, camTarget.y + 0.1, camTarget.z + fz * 2.2);
    if (rig) rig.group.visible = false;
  }

  /* ==================== 프레임 업데이트 ==================== */
  function update(dt) {
    clock += dt;
    let moving = false;
    if (active) {
      stepActive(active, dt);
      updateDriveCamera(dt);
      moving = true;
      // 미니맵·NPC 스트리밍·구역 표시가 차량 위치를 따르도록 플레이어 좌표를 차량에 동기화
      const p = controls.player;
      p.x = active.x; p.y = active.y; p.z = active.z;
      p.facingYaw = active.heading; p.moving = false; p.running = false;
      p.speed = Math.abs(active.vF); p.onGround = true; p.swim = false; p.vy = 0;
    }
    // 비탑승 차량: 지면 높이만 정착
    for (const c of cars) {
      if (c === active) continue;
      c.lights = world.time === 'night' || world.time === 'sunset' || world.time === 'golden';
      c.signal = 'off';
      applyPose(c, 0, false);
    }
    return moving;
  }

  /* ==================== HUD / 상태 ==================== */
  function gearLabel(inst) {
    const P = inst.physics;
    if (inst.vF < -0.3) return 'R';
    if (Math.abs(inst.vF) < 0.35 && !(controls.keys && controls.keys.has('KeyW'))) return 'N';
    if (P.gears <= 1) return 'D'; // IVT·전기 단일 감속기
    const ratio = clamp(Math.abs(inst.vF) / P.vmaxMs, 0, 1);
    const g = clamp(1 + Math.floor(ratio * P.gears * 1.08), 1, P.gears);
    return 'D' + g;
  }
  function getState() {
    const inst = active;
    return {
      driving: !!inst, activeSerial: inst?.serial ?? null,
      carId: inst?.def.id ?? null, name: inst?.def.name ?? null,
      x: inst ? +inst.x.toFixed(2) : null, y: inst ? +inst.y.toFixed(2) : null, z: inst ? +inst.z.toFixed(2) : null,
      heading: inst ? +inst.heading.toFixed(3) : null,
      speedKmh: inst ? Math.round(Math.abs(inst.vF) * 3.6) : 0, vF: inst ? +inst.vF.toFixed(2) : 0,
      steer: inst ? +inst.steer.toFixed(2) : 0, handbrake: !!inst?.handbrake, gear: inst ? gearLabel(inst) : null,
      onRoad: !!inst?.onRoad, roadName: inst?.roadName || '',
      nearCar: nearCar() ? { id: nearestCar(4.2).def.id, name: nearestCar(4.2).def.name, dist: +Math.hypot(nearestCar(4.2).x - controls.player.x, nearestCar(4.2).z - controls.player.z).toFixed(2) } : null,
      cars: cars.map((c) => ({ serial: c.serial, id: c.def.id, name: c.def.name, x: +c.x.toFixed(2), z: +c.z.toFixed(2), heading: +c.heading.toFixed(3), active: c === active })),
      count: cars.length, max: MAX_CARS,
      physics: inst ? inst.physics : null,
    };
  }
  function getTargets() {
    // 총기 레이캐스트용: 소환 차량도 피격 대상
    return cars.map((c) => ({ x: c.x, y: c.y, z: c.z, len: c.def.L, serial: c.serial, def: c.def }));
  }
  function setHandbrake(v) { handbrakeBtn = !!v; }
  function clearAll() { for (const c of [...cars]) removeCar(c); active = null; handbrakeBtn = false; }
  const carList = () => CARS.map((d) => { const p = getPhysics(d.id); return { id: d.id, name: d.name, en: d.en, cat: d.cat, era: d.era, color: d.color, vmaxKmh: p ? p.vmaxKmh : 0, t100: p ? (p.t100Target !== null ? p.t100Target : p.t50Target !== null ? p.t50Target : p.t100) : 0, t100Target: p ? p.t100Target : null, t50Target: p ? p.t50Target : null, powerText: p?.powerText || '', driveText: p?.driveText || '', gearText: p?.gearText || '' }; });

  return {
    summon, enter, exit, toggle, nearCar, nearestCar, update, getState, getTargets, setHandbrake, clearAll,
    isDriving: () => !!active,
    get active() { return active; },
    get cars() { return cars; },
    carList, formatSpecLine, missingSpecs: MISSING_SPECS,
    MAX_CARS,
  };
}

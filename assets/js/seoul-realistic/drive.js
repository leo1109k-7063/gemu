// 🚗 서울 맵 GTA 차량 소환 · 탑승/하차 · 주행 물리(구동/제동/조향/드리프트/충돌) · 3인칭 추적 카메라
//    쇼룸 실차 모델(vehicles/model.js)을 그대로 소환하고, specs.js 문자열 제원에서 산출한 물리(vehicle-physics.js)로 달린다.
import * as T from '../landing/vendor/three.module.min.js';
import { CARS, VEHICLE_MAP } from '../vehicles/data.js?v=20261229cars6';
import { makeCar } from '../vehicles/model.js?v=20270101motion1';
import { SPECS } from '../vehicles/specs.js?v=20261230cars7';
import { getPhysics, formatSpecLine, MISSING_SPECS } from './vehicle-physics.js?v=20261230gta1';
import { WORLD_HALF, clamp } from './map.js?v=20261224npc1';

import { BOARD_SECONDS, standPoint, approachPath, sampleBoard } from './character-motion.js?v=20270101motion1';
import {bodyOf,obbContact,resolveContact} from './openworld-physics.js?v=20270101traffic2';
const TAU = Math.PI * 2;
const wrapAngle = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
// ★ busan6: 차량 충돌 캡슐 — 4개 원(앞·앞안쪽·뒤안쪽·뒤)으로 차체 전장을 빈틈없이 덮는다.
//    (기존 2개 원은 좁은 차량에서 두 원 사이 중앙에 틈이 생겨 건물 모서리가 차체 한가운데로 파고들 수 있었다)
//    원 간격(0.135L)이 반지름에서 만드는 틈(sqrt(r²-(간격/2)²))이 차체 반폭 이상이 되도록 5개 원으로 덮는다.
const capOffsetsOf = (def) => [def.L * 0.27, def.L * 0.135, 0, -def.L * 0.135, -def.L * 0.27];
const capRadiusOf = (def) => def.W / 2 + 0.12;
const lerpAngle = (a, b, t) => a + wrapAngle(b - a) * Math.min(1, t);

// 터치 핸들 조향 곡선: 작은 중앙 데드존(0.025) + 완만한 지수(|u|^1.45) → 직진 미세 보정은 안정적, 풀 입력은 풀조향
const STEER_DEADZONE = 0.025;
const STEER_CURVE_EXP = 1.45;
export function steerCurve(u) {
  const x = clamp(Number(u) || 0, -1, 1);
  const a = Math.abs(x);
  if (a <= STEER_DEADZONE) return 0;
  const t = (a - STEER_DEADZONE) / (1 - STEER_DEADZONE);
  return Math.sign(x) * Math.pow(Math.min(1, t), STEER_CURVE_EXP);
}

/* ==================== 변속기 형태(기어 UI) 분류 ====================
   - manual  : specs.js 변속기 문자열에 MT 사양이 있는 차량 → 수동 H-패턴 기어봉(1~6/R/N)
   - buttons : 기어봉이 없는 전기차(단일 감속기)·로터리 다이얼·칼럼 전자식 → 좌상단 P/R/N/D 버튼
   - auto    : 그 외 AT·DCT·CVT → 좌상단 세로 슬롯 P/R/N/D 기어봉 */
const BUTTON_SHIFTER_IDS = new Set(['battista', 'modely', 'xe8', 'gclass']);
export function shifterTypeOf(id) {
  if (BUTTON_SHIFTER_IDS.has(id)) return 'buttons';
  if (/(\d+)\s*단\s*MT/.test(String(SPECS[id]?.gear || ''))) return 'manual';
  return 'auto';
}
export function manualGearCountOf(id, physics) {
  const m = /(\d+)\s*단\s*MT/.exec(String(SPECS[id]?.gear || ''));
  if (m) return Math.max(3, Math.min(6, parseInt(m[1], 10)));
  return Math.max(3, Math.min(6, physics?.gears || 5));
}

export function createDriveSystem({ scene, camera, world, controls, rig, weapons, npcs, onEvent, toast, manualGear = false, ignitionRequired = false }) {
  const WH = (world && Number.isFinite(world.worldHalf)) ? world.worldHalf : WORLD_HALF;
  const MAX_CARS = 3;
  const cars = []; // { serial, def, physics, model, x, y, z, heading, vx, vz, steer, wheelAngle, ... }
  let active = null, transition = null;
  const traffic=world.roads?.traffic, fleeing=[];
  let collisionCars=[];
  const ownedBodies=()=>cars.map(c=>({...bodyOf(c.x,c.z,c.y,c.heading,c.def.W,c.def.L,c.def.H,c.physics.massKg,c.vx,c.vz),def:c.def}));
  const refreshCollisionCars=()=>{collisionCars=[...cars,...(traffic?.getBodies?.()||[])];};
  controls.setVehicleProvider?.(()=>collisionCars);
  traffic?.setObstacleProvider?.(ownedBodies);
  traffic?.setPlayerProvider?.(()=>({...controls.player,inCar:!!active&&!transition}));
  refreshCollisionCars();
  const boardingPose={}, localVec=new T.Vector3(), wheelL=new T.Vector3(), wheelR=new T.Vector3();
  let serial = 0;
  let clock = 0;
  let handbrakeBtn = false;
  let clutchBtn = false; // 수동변속기 클러치 페달(모바일 버튼) — PC는 C 또는 Shift 키 홀드
  let pedalAccel = false, pedalBrake = false, uiSteer = 0, uiSteerActive = false;
  let lastNeedHintAt = -10, lastRescueAt = -10, lastIgnHintAt = -10;
  const signalModes = ['off', 'left', 'right', 'hazard'];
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
  function clearSpot(x, z, r, def, heading) {
    if (Math.abs(x) > WH - 12 || Math.abs(z) > WH - 12) return false;
    const gi = world.groundInfo(x, z);
    if (gi.water && !gi.bridge) return false;
    if (world.obstacleAt && world.obstacleAt(x, z, r + 0.2)) return false;
    // ★ busan6: 중심 1개 원이 아니라 차량 전장 캡슐(앞·뒤 원)으로 건물·장애물 검사 — 소환 시 차체가 벽을 뚫고 배치되지 않게
    const hh = heading !== undefined ? heading : 0;
    const fxs = Math.sin(hh), fzs = Math.cos(hh);
    const offs = def ? capOffsetsOf(def) : [0];
    for (const off of offs) {
      const cx = x + fxs * off, cz = z + fzs * off;
      if (world.obstacleAt && world.obstacleAt(cx, cz, r + 0.2)) return false;
      const idx = nearbyBuildingIdx(cx, cz);
      for (let i = 0; i < idx.length; i++) if (circleVsOBB(cx, cz, r, world.buildings[idx[i]])) return false;
    }
    for (const c of trafficPositions()) {
      if (Math.abs(c.x - x) < 9 && Math.abs(c.z - z) < 9 && Math.hypot(c.x - x, c.z - z) < c.len * 0.5 + r + 1.5) return false;
    }
    return true;
  }
  // 건물·랜드마크 장애물 밖으로 차체 캡슐을 반복해 밀어낸다 (소환·하차 최후 안전장치)
  function pushOutOfBuildings(x, z, r, heading, def) {
    let qx = x, qz = z;
    const fxs = Math.sin(heading), fzs = Math.cos(heading);
    const offs = def ? capOffsetsOf(def) : [0];
    for (let it = 0; it < 12; it++) {
      let hitAny = false;
      for (const off of offs) {
        const cx = qx + fxs * off, cz = qz + fzs * off;
        const idx = nearbyBuildingIdx(cx, cz);
        for (let i = 0; i < idx.length; i++) {
          const hit = circleVsOBB(cx, cz, r, world.buildings[idx[i]]);
          if (hit) { qx += hit.nx * hit.pen; qz += hit.nz * hit.pen; hitAny = true; }
        }
        const o = world.obstacleAt ? world.obstacleAt(cx, cz, r) : null;
        if (o) {
          const dl = cx - (o.x0 - r), dr = (o.x1 + r) - cx, dn = cz - (o.z0 - r), df = (o.z1 + r) - cz;
          const m = Math.min(dl, dr, dn, df);
          if (m === dl) qx -= dl; else if (m === dr) qx += dr; else if (m === dn) qz -= dn; else qz += df;
          hitAny = true;
        }
      }
      if (!hitAny) break;
    }
    return { x: qx, z: qz };
  }
  function findSpawnPoint(def) {
    const p = controls.player;
    const yaw = controls.cam.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw); // 카메라(플레이어) 전방
    const baseHeading = Math.atan2(fx, fz);
    const R = def.W / 2 + 0.55;
    // 후보 지점 안전 검사 — 지면 높이 연속성(교량 상·하층 구분) · 경사 · 충돌 · 수면
    function groundOK(x, z, strict) {
      if (Math.abs(x) > WH - 14 || Math.abs(z) > WH - 14) return null;
      const gi = world.groundInfo(x, z);
      if (gi.water && !gi.bridge) return null;
      if (Math.abs(gi.y - p.y) > 2.4) return null; // 다른 층(광안대교 상/하층)·절벽 아래로 튀지 않게
      const hw = def.W / 2, hl = def.L / 2;
      const hs = [];
      for (const [lx, lz] of [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]]) {
        const g2 = world.groundInfo(x + lx, z + lz);
        if (g2.water && !g2.bridge) return null;
        if (Math.abs(g2.y - gi.y) > 3.0) return null;
        hs.push(g2.y);
      }
      if (Math.max(...hs) - Math.min(...hs) > 2.0) return null; // 급경사면 회피
      if (strict) {
        const hn = headingNear(x, z);
        if (!clearSpot(x, z, R, def, hn.heading)) return null;
        if (world.roads?.fixtureBlocked?.(x, z, Math.max(1.0, R * 0.85))) return null;
      }
      return gi;
    }
    function headingNear(x, z) {
      // 가까운 도로가 있으면 진행 가능한 도로 방향에 맞추고, 없으면 카메라 전방
      let best = null, bd = 14 * 14;
      for (const info of world.roads.roadInfos) {
        const sm = info.samples;
        for (let i = 0; i < sm.length; i += 2) {
          const dx = sm[i].x - x, dz = sm[i].z - z, d2 = dx * dx + dz * dz;
          if (d2 < bd) { bd = d2; best = { tx: sm[i].tx, tz: sm[i].tz, hw: info.hw, name: info.def.name, id: info.def.id }; }
        }
      }
      if (best) {
        let tx = best.tx, tz = best.tz;
        if (tx * fx + tz * fz < 0) { tx = -tx; tz = -tz; }
        return { heading: Math.atan2(tx, tz), onRoad: Math.sqrt(bd) <= best.hw + 5, roadName: best.name || '' };
      }
      return { heading: baseHeading, onRoad: false, roadName: '' };
    }
    const angles = [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.2, -2.2, Math.PI]; // 정면 → 좌우 → 후방
    const minR = Math.max(4.6, Math.min(6.0, def.W / 2 + 3.4));
    const rings = [minR, +(minR + 1.4).toFixed(1), Math.max(7.2, minR + 2.6), 8.5, 10.5, 12.5, 14.5, 17, 20, 24, 28, 34, 40, 48, 58, 70];
    // 1) 가장 가까운 링부터 안전 지면 탐색 — 기본 4.6~8.5m, 막히면 단계적으로 확장
    for (const rad of rings) for (const ang of angles) {
      const a = yaw + Math.PI + ang;
      const x = p.x + Math.sin(a) * rad, z = p.z + Math.cos(a) * rad;
      if (!groundOK(x, z, true)) continue;
      const hn = headingNear(x, z);
      return { x, z, heading: hn.heading, onRoad: hn.onRoad, roadName: hn.roadName };
    }
    // 2) 시설·교통 충돌만 완화한 폴백 — 수면·높이 연속성·급경사는 반드시 지킴
    for (const rad of [minR, minR + 1.4, 7.5, 9, 11, 13, 16, 20, 25]) for (const ang of angles) {
      const a = yaw + Math.PI + ang;
      const x = p.x + Math.sin(a) * rad, z = p.z + Math.cos(a) * rad;
      if (!groundOK(x, z, false)) continue;
      const hn = headingNear(x, z);
      return { x, z, heading: hn.heading, onRoad: hn.onRoad, roadName: hn.roadName };
    }
    // 3) 최후: 플레이어 전방 4.5m — 그래도 건물/장애물 안이면 바깥으로 밀어낸다 (★ busan6: 소환 위치가 건물 내부가 되지 않게)
    { const sx = clamp(p.x + fx * 4.5, -WH + 15, WH - 15), sz = clamp(p.z + fz * 4.5, -WH + 15, WH - 15);
      const pushed = pushOutOfBuildings(sx, sz, R, baseHeading, def);
      return { x: clamp(pushed.x, -WH + 15, WH - 15), z: clamp(pushed.z, -WH + 15, WH - 15), heading: baseHeading, onRoad: false }; }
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
      // makeCar owns its label textures/materials. Dispose these too, not shared world assets.
      const textures=new Set();
      mats.forEach(m=>{for(const v of Object.values(m))if(v?.isTexture)textures.add(v); m.dispose();});
      textures.forEach(t=>t.dispose());
    } catch {}
  }
  function removeCar(inst) {
    const i = cars.indexOf(inst);
    if (i >= 0) cars.splice(i, 1);
    if (active === inst) exit(true);
    disposeCar(inst);refreshCollisionCars();
  }
  function summon(id) {
    const def = VEHICLE_MAP[id];
    if (!def || def.busId) return null;
    const physics = getPhysics(id);
    if (!physics) return null;
    // 최대 대수 초과 시 가장 오래된 비탑승 차량 제거 (탑승 중이면 그 차는 보존)
    let guard = 0;
    while (cars.length >= MAX_CARS && guard++ < 8) {
      const victim = cars.find((c) => c !== active);
      if (!victim) break;
      removeCar(victim);
    }
    const model = makeCar(def);
    model.g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = true; } });
    scene.add(model.g);
    const sp0 = findSpawnPoint(def);
    // ★ busan6: 소환 지점이 건물·장애물과 겹치면 차체 캡슐을 바깥으로 밀어낸다
    const Rsp = capRadiusOf(def);
    const spP = pushOutOfBuildings(sp0.x, sp0.z, Rsp, sp0.heading, def);
    const sp = { ...sp0, x: spP.x, z: spP.z };
    const gi = world.groundInfo(sp.x, sp.z);
    const inst=makeInst(def,model,physics,{...sp,y:gi.y});
    emit('summon', { id, name: def.name, count: cars.length, max: MAX_CARS, onRoad: sp.onRoad, roadName: sp.roadName || '', physics, shifter:inst.shifter });
    return inst;
  }

  function makeInst(def,model,physics,sp,taken=false){
    const id=def.id;
    const shifter = shifterTypeOf(id);
    const gearCount = shifter === 'manual' ? manualGearCountOf(id, physics) : 1;
    const gearLimits = {};
    for (let g = 1; g <= gearCount; g++) gearLimits[g] = physics.vmaxMs * Math.pow(g / gearCount, 0.9); // 단수별 상한 속도(m/s)
    const inst = {
      serial: ++serial, def, physics, model,
      x: sp.x, y: sp.y, z: sp.z, heading: sp.heading,
      vx: 0, vz: 0, vF: 0, vR: 0, steer: 0, steerAngle: 0, wheelAngle: 0,
      handbrake: false, lights: false, signal: 'off', onRoad: sp.onRoad, roadName: sp.roadName || '',
      ignition: !ignitionRequired, gear: manualGear ? (shifter === 'manual' ? 'N' : 'P') : 'D', sideBrake: false,
      shifter, gearCount, gearLimits, lastShiftHintGear: null,
      taken, bumps: 0, lastPedKill: 0, doorAmounts: new Array(model.doors?.length||4).fill(0), parkedLight: null,
    };
    cars.push(inst);
    applyPose(inst, 0, !taken);refreshCollisionCars();
    return inst;
  }
  function claimTraffic(candidate){
    const t=traffic?.take?.(candidate.trafficId);if(!t)return null;
    while(cars.length>=MAX_CARS){const victim=cars.find(c=>c!==active);if(!victim)break;removeCar(victim);}
    scene.add(t.model.g,t.driverRig.group);
    const inst=makeInst({...t.def,color:'#'+t.color.toString(16).padStart(6,'0')},t.model,t.physics,{...t,onRoad:true,roadName:t.road},true);
    inst.driverRig=t.driverRig;inst.trafficId=t.trafficId;inst.ignition=true;inst.gear=inst.shifter==='manual'?'1':'D';
    refreshCollisionCars();return inst;
  }
  function releaseDriver(inst,point){
    const actor=inst.driverRig;if(!actor)return;inst.driverRig=null;
    actor.endBoardPose?.();
    const stand=standPoint(point),w=worldXZ(inst,stand.x,stand.z);
    actor.group.position.set(w.x,world.groundInfo(w.x,w.z).y,w.z);
    fleeing.push({actor,x:w.x,z:w.z,y:actor.group.position.y,yaw:inst.heading+point.side*Math.PI/2,life:10,phase:0});
    while(fleeing.length>3){const old=fleeing.shift();old.actor.releaseOutfit?.();old.actor.group.removeFromParent();}
  }
  function updateFlee(dt){
    for(let i=fleeing.length-1;i>=0;i--){
      const f=fleeing[i];f.life-=dt;
      if(f.life<=0||Math.hypot(f.x-controls.player.x,f.z-controls.player.z)>80){f.actor.releaseOutfit?.();f.actor.group.removeFromParent();fleeing.splice(i,1);continue;}
      let moved=false;
      for(const turn of [0,.65,-.65,1.35,-1.35]){
        const yaw=f.yaw+turn,x=f.x+Math.sin(yaw)*3.4*dt,z=f.z+Math.cos(yaw)*3.4*dt,gi=world.groundInfo(x,z);
        if((gi.water&&!gi.bridge)||Math.abs(gi.y-f.y)>1||controls.isSolidAt?.(x,z,gi.y))continue;
        f.x=x;f.z=z;f.y=gi.y;f.yaw=yaw;moved=true;break;
      }
      f.phase+=dt*14;f.actor.group.position.set(f.x,f.y,f.z);f.actor.group.rotation.y=f.yaw;
      f.actor.update(dt,{phase:f.phase,moving:moved,running:moved,onGround:true,speed:moved?3.4:0,facingYaw:f.yaw});
    }
  }

  /* ==================== 탑승 / 하차 ==================== */
  function nearestCar(maxDist = 7.2) {
    const p = controls.player;
    let best = null, bd = maxDist;
    for (const c of cars) {
      if(Math.abs(c.y-p.y)>1.7)continue;
      const dx = c.x - p.x, dz = c.z - p.z;
      const d = Math.hypot(dx, dz) - Math.min(1.2, c.def.L * 0.18);
      if (d < bd) { bd = d; best = c; }
    }
    const npc=traffic?.nearest?.(p.x,p.y,p.z,bd);
    return npc||best;
  }
  function nearCar() { return !active && !!nearestCar(7.2); }
  const driverPoint = inst => inst.model.boardingPoints?.find(p=>p.front&&p.side<0);
  function worldXZ(inst,x,z){
    const c=Math.cos(inst.heading),s=Math.sin(inst.heading);
    return {x:inst.x+c*x+s*z,z:inst.z-s*x+c*z};
  }
  function localXZ(inst,x,z){
    const c=Math.cos(inst.heading),s=Math.sin(inst.heading),dx=x-inst.x,dz=z-inst.z;
    return {x:c*dx-s*dz,z:s*dx+c*dz};
  }
  function clearBoardGround(inst,x,z){
    const w=worldXZ(inst,x,z),gi=world.groundInfo(w.x,w.z);
    if(Math.abs(w.x)>WH-2||Math.abs(w.z)>WH-2||(gi.water&&!gi.bridge)||Math.abs(gi.y-inst.y)>1.25)return false;
    if(controls.isSolidAt?.(w.x,w.z,gi.y))return false;
    if(world.obstacleAt?.(w.x,w.z,.32))return false;
    for(const c of cars)if(c!==inst){
      const p=localXZ(c,w.x,w.z);
      if(Math.abs(p.x)<c.def.W/2+.32&&Math.abs(p.z)<c.def.L/2+.32)return false;
    }
    return true;
  }
  function stopCar(inst){
    inst.vx=inst.vz=inst.vF=inst.vR=0;inst.steer=0;inst.steerAngle=0;inst.longAccel=0;
    inst.sideBrake=false;inst.signal='off';inst.handbrake=false;
    releaseInputs(); controls.releaseInputs?.();
    inst.doorAmounts.fill(0);
    try{weapons?.setTrigger(false)}catch{}
  }
  function enter(inst) {
    if (!inst) inst=nearestCar(7.2);
    const taking=inst?.source==='traffic';
    if(!inst||active||!rig||(!taking&&!cars.includes(inst)))return false;
    if(taking){inst=traffic?.prepare?.(inst.trafficId);if(!inst)return false;}
    const p=controls.player, point=driverPoint(inst);
    if(!point||!p.onGround||p.swim||controls.state.fly||Math.hypot(p.x-inst.x,p.z-inst.z)>9){
      toast?.('지면에서 차량에 가까이 접근하세요.');return false;
    }
    const stand=standPoint(point),start=localXZ(inst,p.x,p.z);
    if(!clearBoardGround(inst,stand.x,stand.z)){toast?.('운전석 문 앞 공간이 막혀 있습니다.');return false;}
    const route=approachPath(start,stand,inst.def.W,inst.def.L,(x,z)=>clearBoardGround(inst,x,z));
    if(!route){toast?.('운전석까지 안전한 통로가 없습니다. 차 옆으로 이동하세요.');return false;}
    if(taking){inst=claimTraffic(inst);if(!inst)return false;}
    active=inst;inst.model.g.visible=true;stopCar(inst);
    if(!taking&&ignitionRequired)inst.ignition=false;
    if(!taking&&manualGear)inst.gear=inst.shifter==='manual'?'N':'P';
    inst.lastShiftHintGear=null;
    transition={kind:'enter',point,route,idx:1,x:start.x,z:start.z,time:0,stage:taking?'driverExit':'approach',taking};
    rig.group.visible=true;rig.weaponMount.visible=false;
    controls.cam.targetDist=5.1;
    toast?.(taking?'운전자 하차 및 차량 탈취 중…':'차량 탑승 중…');return true;
  }
  function finishEnter(inst){
    const taken=!!transition?.taking;transition=null;stopCar(inst);
    controls.cam.yaw=inst.heading+Math.PI;controls.cam.pitch=.20;
    controls.cam.targetDist=Math.min(14,Math.max(7.5,inst.def.L*1.75));camInit=false;
    emit('enter',{id:inst.def.id,name:inst.def.name,ignition:!!inst.ignition,gear:inst.gear,shifter:inst.shifter,gearCount:inst.gearCount,taken});
  }
  function poseBoard(inst,point,time,dt,actor=rig){
    const p=controls.player,v=sampleBoard(point,time,boardingPose);
    inst.doorAmounts[point.slot]=v.door;
    if(transition)applyPose(inst,0,false);
    const w=worldXZ(inst,v.x,v.z),gi=v.inside>.999?null:world.groundInfo(w.x,w.z);
    const scale=actor.model.scale.y;
    // The pelvis reaches the actual cushion; root elevation is derived from the pose.
    const hip=.98+(.59-.98)*v.sit;
    localVec.set(v.x,point.seatY+.075*scale-hip*scale,v.z);
    inst.model.g.localToWorld(localVec);
    const ground=gi?.y??inst.y,rootY=ground+(localVec.y-ground)*v.inside;
    const yaw=inst.heading+v.yaw;
    if(actor===rig){p.x=w.x;p.y=rootY;p.z=w.z;p.facingYaw=yaw;p.moving=false;p.running=false;p.speed=0;p.onGround=true;p.swim=false;p.vy=0;}
    actor.group.position.set(w.x,rootY,w.z);actor.group.rotation.y=yaw;actor.group.visible=true;
    v.legDown=(point.seatY+.075*scale-point.floorY-.10*scale)/scale;
    v.legForward=.41;
    v.roofDuck=clamp(Math.acos(clamp((point.ceiling-point.seatY-.27*scale)/(.54*scale),0,1))-.08,0,.66);
    if(inst.model.steering){
      inst.model.steering.localToWorld(wheelL.set(-.115,0,0));inst.model.steering.localToWorld(wheelR.set(.115,0,0));
      v.wheelL=wheelL;v.wheelR=wheelR;
    }else{v.wheelL=v.wheelR=null}
    actor.boardPose(dt,v);
  }
  function updateTransition(dt){
    const inst=active,tr=transition,p=controls.player;
    if(tr.stage==='driverExit'){
      rig.update(dt,{moving:false,onGround:true,facingYaw:p.facingYaw});
      tr.time=Math.min(BOARD_SECONDS,tr.time+dt);
      if(inst.driverRig)poseBoard(inst,tr.point,BOARD_SECONDS-tr.time,dt,inst.driverRig);
      if(tr.time>=BOARD_SECONDS){releaseDriver(inst,tr.point);tr.stage='driverClear';tr.time=0;}
    }else if(tr.stage==='driverClear'){
      rig.update(dt,{moving:false,onGround:true,facingYaw:p.facingYaw});
      tr.time+=dt;if(tr.time>=.65){tr.stage='approach';tr.time=0;}
    }else if(tr.stage==='approach'){
      const target=tr.route[tr.idx];
      const dx=target.x-tr.x,dz=target.z-tr.z,len=Math.hypot(dx,dz),step=Math.min(len,2.0*dt);
      if(len>1e-5){tr.x+=dx/len*step;tr.z+=dz/len*step;}
      if(!clearBoardGround(inst,tr.x,tr.z)){exit(true);toast?.('통로가 막혀 탑승을 취소했습니다.');return;}
      const w=worldXZ(inst,tr.x,tr.z),g=world.groundInfo(w.x,w.z);
      if(step>1e-5)p.facingYaw=lerpAngle(p.facingYaw,inst.heading+Math.atan2(dx,dz),dt*13);
      p.x=w.x;p.y=g.y;p.z=w.z;p.moving=step>0;p.running=false;p.speed=step/Math.max(dt,.001);p.onGround=true;p.vy=0;p.swim=false;
      p.phase=(p.phase+step*TAU/.97)%TAU;
      rig.group.position.set(p.x,p.y,p.z);rig.group.rotation.y=p.facingYaw;rig.group.visible=true;
      rig.update(dt,{phase:p.phase,moving:p.moving,running:false,onGround:true,speed:p.speed,facingYaw:p.facingYaw});
      if(len<=step+.0001){
        tr.idx++;
        if(tr.idx>=tr.route.length){tr.stage='turn';tr.time=0;}
      }
    }else if(tr.stage==='turn'){
      tr.time+=dt;const yaw=inst.heading-tr.point.side*Math.PI/2;
      p.facingYaw=lerpAngle(p.facingYaw,yaw,dt*12);rig.group.rotation.y=p.facingYaw;
      rig.update(dt,{moving:false,onGround:true,facingYaw:p.facingYaw});
      if(tr.time>=.30){tr.stage='door';tr.time=0;}
    }else{
      tr.time=Math.min(BOARD_SECONDS,tr.time+dt);
      const t=tr.kind==='exit'?BOARD_SECONDS-tr.time:tr.time;
      poseBoard(inst,tr.point,t,dt);
      if(tr.time>=BOARD_SECONDS){
        if(tr.kind==='enter')finishEnter(inst);
        else {const w=worldXZ(inst,standPoint(tr.point).x,standPoint(tr.point).z);finishExit(inst,w);return;}
      }
    }
    controls.updateCamera?.(dt);
    rig.group.visible=true;
  }
  function safeExitSpot(inst) {
    // 운전석(왼쪽 = +X 로컬) 밖으로 — 건물·물·장애물 피해 안전 위치 탐색 (★ busan6: 16방향·확장 반경 + 최후 밀어내기)
    const leftX = -Math.cos(inst.heading), leftZ = Math.sin(inst.heading);
    const fx = Math.sin(inst.heading), fz = Math.cos(inst.heading);
    const baseOff = inst.def.W / 2 + 1.0;
    const isFree = (x, z) => {
      if (Math.abs(x) > WH - 4 || Math.abs(z) > WH - 4) return false;
      const gi = world.groundInfo(x, z);
      if (gi.water && !gi.bridge) return false;
      if (Math.hypot(gi.y - inst.y) > 2.2) return false;
      if (world.obstacleAt && world.obstacleAt(x, z, 0.35)) return false;
      for (const idx of nearbyBuildingIdx(x, z)) if (circleVsOBB(x, z, 0.35, world.buildings[idx])) return false;
      return true;
    };
    const dirs = [[leftX, leftZ], [-leftX, -leftZ], [fx, fz], [-fx, -fz]];
    for (let k = 0; k < 16; k++) {
      const th = (k / 16) * Math.PI * 2;
      dirs.push([leftX * Math.cos(th) + fx * Math.sin(th), leftZ * Math.cos(th) + fz * Math.sin(th)]);
    }
    const radii = [baseOff, baseOff + 1.4, baseOff + 2.8, baseOff + 4.5, baseOff + 6.5, baseOff + 9, baseOff + 12];
    for (const rad of radii) {
      for (const [dx, dz] of dirs) {
        const l = Math.hypot(dx, dz) || 1;
        const x = inst.x + (dx / l) * rad, z = inst.z + (dz / l) * rad;
        if (isFree(x, z)) return { x, z };
      }
    }
    // 최후: 왼쪽 기본 지점을 건물·장애물 밖으로 밀어낸 위치
    const pushed = pushOutOfBuildings(inst.x + leftX * baseOff, inst.z + leftZ * baseOff, 0.35, inst.heading, inst.def);
    return { x: pushed.x, z: pushed.z };
  }
  function finishExit(inst,spot){
    if(inst.driverRig)releaseDriver(inst,driverPoint(inst));
    stopCar(inst);applyPose(inst,0,false);active=null;transition=null;inst.parkedLight=null;
    if(ignitionRequired)inst.ignition=false;
    if(manualGear)inst.gear=inst.shifter==='manual'?'N':'P';
    inst.lastShiftHintGear=null;
    rig?.endBoardPose?.();if(rig)rig.group.visible=true;
    controls.placeAt(spot.x,spot.z,undefined,inst.heading);
    controls.cam.yaw=inst.heading+Math.PI;controls.cam.targetDist=5.4;controls.cam.pitch=.18;
    if(rig){const p=controls.player;rig.group.position.set(p.x,p.y,p.z);rig.group.rotation.y=p.facingYaw;}
    emit('exit',{id:inst.def.id,name:inst.def.name,x:spot.x,z:spot.z});
  }
  function exit(force=false){
    if(!active)return false;
    const inst=active,point=driverPoint(inst);
    if(force===true){
      const p=controls.player;
      const spot=transition?.kind==='enter'&&transition.stage!=='door'?{x:p.x,z:p.z}:safeExitSpot(inst);
      finishExit(inst,spot);return true;
    }
    if(transition)return false;
    if(Math.abs(inst.vF)>2.2){toast?.('차량을 정지한 뒤 하차하세요.');return false;}
    const stand=point&&standPoint(point);
    if(!point||!clearBoardGround(inst,stand.x,stand.z)){toast?.('운전석 문이 막혀 있어 하차할 수 없습니다.');return false;}
    stopCar(inst);
    transition={kind:'exit',point,time:0,stage:'door'};
    controls.cam.targetDist=5.4;toast?.('차량 하차 중…');return true;
  }
  function toggle() {
    if (active) return exit();
    const c = nearestCar(7.2);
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
    if (!Number.isFinite(dt) || dt <= 0) dt = 1 / 60;
    dt = Math.min(dt, 0.05);
    // NaN/무한대 가드 — 상태가 깨지면 근처 안전 지면으로 복구
    if (![inst.x, inst.z, inst.vx, inst.vz, inst.heading, inst.steer].every(Number.isFinite)) {
      const sp = findSpawnPoint(inst.def);
      inst.x = sp.x; inst.z = sp.z; inst.heading = sp.heading; inst.vx = inst.vz = inst.vF = inst.vR = 0; inst.steer = 0;
      inst.y = world.groundInfo(inst.x, inst.z).y;
    }
    const P = inst.physics, def = inst.def;
    const K = controls.keys || new Set();
    const joy = controls.joy || { x: 0, y: 0 };
    const keyThr = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);
    const keySteer = (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) - (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0);
    const engineOn = !ignitionRequired || !!inst.ignition;
    // ★ busan6: 수동 클러치는 페달 버튼·C 키·Shift(좌) 홀드로 조작. 자동·버튼식 차량에는 클러치 없음
    const clutchDown = !!manualGear && (clutchBtn || K.has('KeyC') || K.has('ShiftLeft'));
    inst.clutchDown = clutchDown;
    let throttleIn = 0, brakeIn = 0, st = 0;
    const gearNum = /^[1-9]$/.test(inst.gear) ? +inst.gear : 0;
    if (manualGear) {
      const accel = pedalAccel || keyThr > 0.04;
      const brake = pedalBrake || keyThr < -0.04;
      st = clamp(keySteer + uiSteer - (joy.x || 0), -1, 1);
      if (engineOn) {
        // 클러치를 밟으면 동력 차단(액셀을 밟아도 차가 나가지 않고 RPM만 올라간다)
        if ((gearNum > 0 || inst.gear === 'D' || inst.gear === 'R') && !clutchDown) { throttleIn = accel ? 1 : 0; brakeIn = brake ? 1 : 0; }
        else { brakeIn = brake ? 1 : 0; } // P·N·클러치 밟음: 구동 없음
      } else if (brake) brakeIn = 1;
      if (inst.gear === 'P') brakeIn = 1; // 파킹 락
      // 클러치 밟은 채 액셀 → 엔진 회전수(RPM)만 상승하는 느낌 (게이지용)
      const revTarget = engineOn && clutchDown && accel ? 1 : 0;
      inst.engineRev = (inst.engineRev || 0) + (revTarget - (inst.engineRev || 0)) * Math.min(1, dt * 6);
    } else {
      const thr = clamp(keyThr - (joy.y || 0), -1, 1);
      st = clamp(keySteer - (joy.x || 0), -1, 1);
      throttleIn = thr > 0.04 ? thr : 0; brakeIn = thr < -0.04 ? -thr : 0;
      if (!engineOn) throttleIn = 0;
    }
    // 시동 OFF·중립/주차에서 액셀 → 안내 (버그로 멈춘 것과 구분)
    const wantsGo = pedalAccel || keyThr > 0.04;
    if (manualGear && wantsGo && !engineOn) {
      if (clock - lastNeedHintAt > 1.2) { lastNeedHintAt = clock; lastIgnHintAt = clock; emit('needIgnition', {}); }
    } else if (manualGear && wantsGo && engineOn && (inst.shifter === 'manual' ? inst.gear === 'N' : (inst.gear === 'P' || inst.gear === 'N'))) {
      if (clock - lastNeedHintAt > 1.2) { lastNeedHintAt = clock; emit('needGear', { gear: inst.gear, shifter: inst.shifter }); }
    }
    const hand = K.has('Space') || handbrakeBtn || !!inst.sideBrake || (manualGear && inst.gear === 'P');
    inst.handbrake = hand; // 표시용 — inst.handbrake 를 다시 입력으로 읽지 않는다(고착 버그 수정)

    const h = inst.heading;
    const fx = Math.sin(h), fz = Math.cos(h);
    let vF = inst.vx * fx + inst.vz * fz;
    const vF0 = vF;
    let braking = brakeIn > 0.04, reversing = false;

    const vmax = P.vmaxMs, vmaxRev = Math.min(12, vmax * 0.22);
    const engineA = (v) => Math.min(P.aGrip, (P.powerW * P.eff) / (P.massKg * Math.max(3.5, Math.abs(v))));
    if (manualGear) {
      if (throttleIn > 0.04 && !hand) {
        if (inst.gear === 'R') {
          if (vF > 0.6) vF = Math.max(0, vF - P.brakeMs2 * throttleIn * dt);
          else { vF -= Math.min(P.aGrip * 0.62, (P.powerW * P.eff * 0.75) / (P.massKg * Math.max(3.5, Math.abs(vF)))) * throttleIn * dt; reversing = vF < -0.1; }
        } else if (inst.gear === 'D') {
          if (vF < -0.6) vF = Math.min(0, vF + P.brakeMs2 * throttleIn * dt);
          else vF += engineA(vF) * throttleIn * dt;
        } else if (gearNum > 0) {
          // 수동 H-패턴: 단수별 상한 속도 내에서 가속(고단 출발도 부드럽게 가능), 상한 도달 시 엔진 회전 한계로 가속 정지
          const lim = inst.gearLimits?.[gearNum] || vmax;
          if (vF < -0.6) vF = Math.min(0, vF + P.brakeMs2 * throttleIn * dt);
          else if (vF < lim) {
            const gain = clamp(1 - 0.09 * (gearNum - 1), 0.5, 1);
            vF = Math.min(lim, vF + engineA(vF) * gain * throttleIn * dt);
          }
        }
        // 수동: 단수 상한 88% 도달 시 다음 단 안내(단수당 1회)
        if (gearNum > 0 && !hand && gearNum < (inst.gearCount || 1)) {
          const lim = inst.gearLimits?.[gearNum] || vmax;
          if (vF > lim * 0.88 && inst.lastShiftHintGear !== inst.gear) {
            inst.lastShiftHintGear = inst.gear;
            emit('shiftHint', { from: gearNum, to: gearNum + 1 });
          }
        }
      }
      if (brakeIn > 0.04) {
        braking = true;
        const bdec = P.brakeMs2 * Math.max(0.4, brakeIn) * dt;
        if (vF > 0) vF = Math.max(0, vF - bdec);
        else if (vF < 0) vF = Math.min(0, vF + bdec);
      }
    } else {
      const thr = throttleIn - brakeIn;
      if (thr > 0.04) {
        if (vF < -0.6) { vF = Math.min(0, vF + P.brakeMs2 * thr * dt); braking = true; }
        else if (!hand) vF += engineA(vF) * thr * dt;
      } else if (thr < -0.04) {
        if (vF > 0.6) { vF = Math.max(0, vF - P.brakeMs2 * (-thr) * dt); braking = true; }
        else { vF -= Math.min(P.aGrip * 0.62, (P.powerW * P.eff * 0.75) / (P.massKg * Math.max(3.5, Math.abs(vF)))) * (-thr) * dt; reversing = vF < -0.1; }
      }
    }
    // Longitudinal gravity along the road slope (SI units); service/parking brake holds.
    const gh=def.WB*.5;
    const rise=world.groundInfo(inst.x+fx*gh,inst.z+fz*gh).y-world.groundInfo(inst.x-fx*gh,inst.z-fz*gh).y;
    if(!hand&&!(braking&&Math.abs(vF)<.3))vF-=9.81*Math.sin(Math.atan2(rise,def.WB))*dt;
    inst.longAccel=(inst.longAccel||0)+((vF-vF0)/dt-(inst.longAccel||0))*Math.min(1,dt*5);
    // 공기저항 + 구름저항
    vF -= P.dragK * vF * Math.abs(vF) * dt;
    {
      const roll = P.rollDecel * dt;
      if (Math.abs(vF) <= roll) vF = 0; else vF -= Math.sign(vF) * roll;
    }
    if (throttleIn < 0.04 && brakeIn < 0.04 && !hand && !clutchDown && Math.abs(vF) > 0.02) {
      const eb = 0.35 * dt;
      if (Math.abs(vF) <= eb) vF = 0; else vF -= Math.sign(vF) * eb;
    }
    if (hand) {
      const hb = P.brakeMs2 * 0.82 * dt;
      if (Math.abs(vF) <= hb) vF = 0; else vF -= Math.sign(vF) * hb;
      braking = true;
    }
    vF = clamp(vF, -vmaxRev, vmax);

    // 조향각 (속도가 높을수록 최대 조향 제한 · 터치 핸들 드래그 시 빠른 추종 — 시각 핸들은 main.js 에서 1:1 즉시 반영)
    const steerResp = P.steerRate * (uiSteerActive ? 3.6 : 1);
    inst.steer += (st - inst.steer) * Math.min(1, dt * steerResp);
    const steerLimit = P.maxSteer * (1 - 0.6 * Math.min(1, Math.abs(vF) / (vmax * 0.55)));
    inst.steerAngle = inst.steer * steerLimit;

    // 요(yaw) 속도
    let yawRate = 0;
    if (Math.abs(vF) > 0.2) {
      const geoYaw = (vF / P.wheelbase) * Math.tan(inst.steerAngle);
      const latCap = P.gripLatMax / Math.max(Math.abs(vF), 5.5);
      yawRate = clamp(geoYaw, -latCap, latCap);
      if (hand) yawRate *= 1.45;
      else yawRate *= 1 + (1 - clamp(P.gripLatRate / 13.5, 0, 1)) * 0.35;
    }
    const delta = vF - vF0;
    const wvx = inst.vx + fx * delta, wvz = inst.vz + fz * delta;
    const dH = yawRate * dt;
    inst.heading = wrapAngle(h + dH);
    const nh = inst.heading, nfx = Math.sin(nh), nfz = Math.cos(nh), nrx = Math.cos(nh), nrz = -Math.sin(nh);
    let newVF = wvx * nfx + wvz * nfz;
    let newVR = wvx * nrx + wvz * nrz;
    newVR *= Math.exp(-(hand ? 1.9 : P.gripLatRate) * dt);
    const latVelCap = Math.abs(newVF) * P.drift * 1.4 + 2.5;
    newVR = clamp(newVR, -latVelCap, latVelCap);
    inst.vx = nfx * newVF + nrx * newVR;
    inst.vz = nfz * newVF + nrz * newVR;
    inst.vF = newVF; inst.vR = newVR;

    // 이동 + 충돌 (★ busan6: 한 스텝 0.35m 이하 서브스텝 — 300km/h 급 고속에서도 얇은 건물·장애물을 뚫지 않는다)
    const R = capRadiusOf(def);
    const capOffs = capOffsetsOf(def);
    const fxn = Math.sin(inst.heading), fzn = Math.cos(inst.heading);
    let collided = false;
    const giCur = world.groundInfo(inst.x, inst.z);
    const inWaterNow = giCur.water && !giCur.bridge;
    let px = inst.x, pz = inst.z;
    const moveDist = Math.hypot(inst.vx, inst.vz) * dt;
    const nSub = Math.max(1, Math.min(32, Math.ceil(moveDist / 0.35)));
    const subDt = dt / nSub;
    const trafficBodies=traffic?.getBodies?.()||[];
    const otherBodies=cars.filter(c=>c!==inst).map(c=>bodyOf(c.x,c.z,c.y,c.heading,c.def.W,c.def.L,c.def.H,c.physics.massKg,c.vx,c.vz));
    const contacts=trafficBodies.concat(otherBodies),hitIds=new Set();
    const a=bodyOf(px,pz,inst.y,inst.heading,def.W,def.L,def.H,P.massKg,inst.vx,inst.vz);
    for (let s = 0; s < nSub; s++) {
      const sx0 = px, sz0 = pz;
      px += inst.vx * subDt; pz += inst.vz * subDt;
      for (let iter = 0; iter < 3; iter++) {
        let anyHit = false;
        for (const off of capOffs) {
          const cx = px + fxn * off, cz = pz + fzn * off;
          const idx = nearbyBuildingIdx(cx, cz);
          for (let i = 0; i < idx.length; i++) {
            const hit = circleVsOBB(cx, cz, R, world.buildings[idx[i]]);
            if (hit) {
              px += hit.nx * hit.pen; pz += hit.nz * hit.pen;
              const vn = inst.vx * hit.nx + inst.vz * hit.nz;
              if (vn < 0) { inst.vx -= hit.nx * vn * 1.08; inst.vz -= hit.nz * vn * 1.08; }
              collided = true; anyHit = true;
            }
          }
          // 장애물: 이번 서브스텝 시작점 밖→안으로 새로 들어설 때만 막고, 이미 안이면(끼임) 탈출할 수 있게 허용
          if (world.obstacleAt && world.obstacleAt(cx, cz, R)) {
            const ox = sx0 + fxn * off, oz = sz0 + fzn * off;
            if (!world.obstacleAt(ox, oz, R)) { px = sx0; pz = sz0; inst.vx *= 0.15; inst.vz *= 0.15; collided = true; }
          }
        }
        if (!anyHit) break;
      }
      // Vehicle OBB contact at every substep; AI keeps its lane and brakes on impact.
      for(const b of contacts){
        if(Math.abs(px-b.x)>8||Math.abs(pz-b.z)>8)continue;
        Object.assign(a,{x:px,z:pz,y:world.groundInfo(px,pz).y,vx:inst.vx,vz:inst.vz});
        const hit=obbContact(a,b);if(!hit)continue;
        const bb={...b},npc=b.id!==undefined,r=resolveContact(a,bb,hit,{staticB:!npc});
        if(npc){a.x-=hit.nx*(hit.depth+.02)*a.mass/(a.mass+b.mass);a.z-=hit.nz*(hit.depth+.02)*a.mass/(a.mass+b.mass);}
        if(world.obstacleAt?.(a.x,a.z,R)){px=sx0;pz=sz0;inst.vx=inst.vz=0;}
        else {px=a.x;pz=a.z;inst.vx=a.vx;inst.vz=a.vz;}
        if(r.relativeSpeed>1.2){bump('traffic',r.relativeSpeed);if(npc&&!hitIds.has(b.id)){hitIds.add(b.id);traffic.impact?.(b.id,r.relativeSpeed);}}
        inst.bumps++;
      }
      // 물 진입 차단 — 이미 물 안이면 빠져나올 수 있게 허용
      const giS = world.groundInfo(px, pz);
      if (giS.water && !giS.bridge && !inWaterNow) { px = sx0; pz = sz0; inst.vx *= 0.1; inst.vz *= 0.1; collided = true; }
      // 맵 경계
      if (Math.abs(px) > WH - 10) { px = clamp(px, -WH + 10, WH - 10); inst.vx *= -0.2; collided = true; }
      if (Math.abs(pz) > WH - 10) { pz = clamp(pz, -WH + 10, WH - 10); inst.vz *= -0.2; collided = true; }
    }
    const giN = world.groundInfo(px, pz);

    // 보행자 충돌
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
    // 물속에 갇힌 경우 자동 구조(1초 간격)
    if (giN.water && !giN.bridge) {
      if (clock - lastRescueAt > 1.0) {
        lastRescueAt = clock;
        const sp = findSpawnPoint(def);
        const gs = world.groundInfo(sp.x, sp.z);
        if (!gs.water || gs.bridge) {
          inst.x = sp.x; inst.z = sp.z; inst.heading = sp.heading;
          inst.vx = inst.vz = inst.vF = inst.vR = 0;
        }
      }
    }
    inst.vF = inst.vx * Math.sin(inst.heading) + inst.vz * Math.cos(inst.heading);
    inst.vR = inst.vx * Math.cos(inst.heading) - inst.vz * Math.sin(inst.heading);
    if (!Number.isFinite(inst.vF) || !Number.isFinite(inst.vR)) { inst.vx = inst.vz = inst.vF = inst.vR = 0; }
    // 두 바퀴(전·후) 확실한 접지: 지면 높이 수렴 보정
    inst.braking = braking; inst.reversing = reversing;
    inst.wheelAngle -= (inst.vF * dt) / Math.max(0.2, def.r);

    // 방향지시등: 교실 모드에서는 수동(버튼/API), 레거시는 조향 자동
    if (!manualGear) inst.signal = Math.abs(st) > 0.45 && Math.abs(inst.vF) > 0.8 ? (st > 0 ? 'left' : 'right') : 'off';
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
    const accelPitch=clamp(-(inst.longAccel||0)*.003,-.035,.035);
    const lateralRoll=clamp(inst.steerAngle*Math.abs(inst.vF)*.007,-.045,.045);
    g.rotation.set(pitch+accelPitch,h,roll+lateralRoll);
    // 바퀴: 모델 자체 update로 조향·깜빡이·라이트 갱신 후 회전각을 주행 속도에 맞춰 덮어쓴다
    try {
      inst.model.update(dt || 0, {
        rolling: false, steer: inst.steer, doorAmount: 0, doorAmounts: inst.doorAmounts,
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
    if (!Number.isFinite(dt) || dt <= 0) dt = 1 / 60;
    const inst = active; const cam = controls.cam;
    if (!Number.isFinite(cam.dist)) cam.dist = cam.targetDist;
    if (!Number.isFinite(cam.fov)) cam.fov = 62;
    if (!Number.isFinite(camPos.x) || !Number.isFinite(camTarget.x)) camInit = false;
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
    px = clamp(px, -WH - 40, WH + 40);
    pz = clamp(pz, -WH - 40, WH + 40);
    if (!camInit) { camPos.set(px, py, pz); camTarget.set(tx, ty, tz); camInit = true; }
    const k = 1 - Math.exp(-dt * 10);
    camPos.x += (px - camPos.x) * k; camPos.y += (py - camPos.y) * k; camPos.z += (pz - camPos.z) * k;
    camTarget.x += (tx - camTarget.x) * k; camTarget.y += (ty - camTarget.y) * k; camTarget.z += (tz - camTarget.z) * k;
    camera.position.copy(camPos);
    // 차보다 살짝 앞을 내다본다
    const fx = Math.sin(inst.heading), fz = Math.cos(inst.heading);
    camera.lookAt(camTarget.x + fx * 2.2, camTarget.y + 0.1, camTarget.z + fz * 2.2);
  }

  /* ==================== 프레임 업데이트 ==================== */
  function update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) dt = 1 / 60;
    dt = Math.min(dt, 0.05);
    clock += dt;refreshCollisionCars();updateFlee(dt);
    let moving = false;
    if (active) {
      if(transition){updateTransition(dt);return true;}
      stepActive(active, dt);
      updateDriveCamera(dt);
      const seat=driverPoint(active);if(seat)poseBoard(active,seat,BOARD_SECONDS,dt);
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
      const lights=world.time==='night'||world.time==='sunset'||world.time==='golden';
      if(c.parkedLight!==lights){c.lights=lights;c.signal='off';applyPose(c,0,false);c.parkedLight=lights;}
      c.model.g.visible=Math.hypot(c.x-controls.player.x,c.z-controls.player.z)<450;
    }
    return moving;
  }

  /* ==================== HUD / 상태 ==================== */
  function gearLabel(inst) {
    if (!inst) return null;
    if (manualGear) return inst.gear;
    const P = inst.physics;
    if (inst.vF < -0.3) return 'R';
    if (Math.abs(inst.vF) < 0.35 && !(controls.keys && (controls.keys.has('KeyW') || controls.keys.has('ArrowUp')))) return 'N';
    if (P.gears <= 1) return 'D'; // IVT·전기 단일 감속기
    const ratio = clamp(Math.abs(inst.vF) / P.vmaxMs, 0, 1);
    const g = clamp(1 + Math.floor(ratio * P.gears * 1.08), 1, P.gears);
    return 'D' + g;
  }
  function getState() {
    const inst = active, near=inst?null:nearestCar(7.2);
    return {
      driving: !!inst && transition?.kind!=='enter', transition: transition?.kind||null, taking:!!transition?.taking, activeSerial: inst?.serial ?? null,
      carId: inst?.def.id ?? null, name: inst?.def.name ?? null,
      x: inst ? +inst.x.toFixed(2) : null, y: inst ? +inst.y.toFixed(2) : null, z: inst ? +inst.z.toFixed(2) : null,
      heading: inst ? +inst.heading.toFixed(3) : null,
      speedKmh: inst && Number.isFinite(inst.vF) ? Math.round(Math.abs(inst.vF) * 3.6) : 0, vF: inst && Number.isFinite(inst.vF) ? +inst.vF.toFixed(2) : 0,
      steer: inst ? +inst.steer.toFixed(2) : 0, handbrake: !!inst?.handbrake, gear: inst ? gearLabel(inst) : null,
      shifterType: inst ? inst.shifter : null, gearCount: inst ? (inst.gearCount || 1) : 1, manualTrans: !!inst && inst.shifter === 'manual',
      gearLimits: inst ? inst.gearLimits : null,
      ignition: inst ? !!inst.ignition : false, ignitionRequired, manualGear,
      sideBrake: !!inst?.sideBrake, signal: inst?.signal || 'off',
      clutch: !!manualGear && !!inst && (clutchBtn || !!(controls.keys && (controls.keys.has('KeyC') || controls.keys.has('ShiftLeft')))), engineRev: inst ? +(inst.engineRev || 0).toFixed(2) : 0,
      steerAngle: inst ? +inst.steerAngle.toFixed(3) : 0, mode: manualGear ? 'classroom' : 'arcade',
      onRoad: !!inst?.onRoad, roadName: inst?.roadName || '',
      nearCar: near ? { id:near.def.id,name:near.def.name,occupied:!!near.occupied,dist:+Math.hypot(near.x-controls.player.x,near.z-controls.player.z).toFixed(2) } : null,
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
  function setPedals(o = {}) { if ('accel' in o) pedalAccel = !!o.accel; if ('brake' in o) pedalBrake = !!o.brake; if ('clutch' in o) clutchBtn = !!o.clutch; }
  function setClutch(v) { clutchBtn = !!v; }
  function setSteerInput(v, activeDrag) { uiSteer = steerCurve(clamp(Number(v) || 0, -1, 1)); if (activeDrag !== undefined) uiSteerActive = !!activeDrag; }
  function releaseInputs() { pedalAccel = false; pedalBrake = false; clutchBtn = false; uiSteer = 0; uiSteerActive = false; handbrakeBtn = false; }
  function setGear(g) {
    if(transition)return false;
    if (!manualGear || !active) return false;
    g = String(g || '').toUpperCase();
    const inst = active;
    const isManual = inst.shifter === 'manual';
    const valid = isManual
      ? (g === 'N' || g === 'R' || (/^[1-9]$/.test(g) && +g <= (inst.gearCount || 6)))
      : ['P', 'R', 'N', 'D'].includes(g);
    if (!valid) return false;
    if (g === inst.gear) return true;
    // ★ busan6: 수동 H-패턴(9종)은 클러치를 밟은 상태에서만 변속 성공 — 안 밟으면 거부 + 토스트/흔들림 피드백
    if (isManual) {
      const clutchDown = clutchBtn || (controls.keys && (controls.keys.has('KeyC') || controls.keys.has('ShiftLeft')));
      if (!clutchDown) { emit('clutchNeeded', { gear: g, from: inst.gear }); return false; }
    }
    const vF = inst.vF;
    if (g === 'R' && vF > 2.5) { emit('gearBlocked', { gear: g, speedKmh: Math.round(vF * 3.6) }); return false; }
    if (!isManual && (g === 'D' || g === 'P') && vF < -2.5) { emit('gearBlocked', { gear: g, speedKmh: Math.round(-vF * 3.6) }); return false; }
    inst.gear = g;
    inst.lastShiftHintGear = null;
    if (g === 'P') inst.sideBrake = false;
    emit('gear', { gear: g, shifter: inst.shifter });
    return true;
  }
  function setIgnition(on) {
    if(transition)return false;
    if (!active) return false;
    on = !!on;
    if (on === !!active.ignition) return true;
    if (!on) {
      const moving = Math.abs(active.vF) > 1.0;
      const safe = active.gear === 'P' || !!active.sideBrake || pedalBrake || !!(controls.keys && (controls.keys.has('Space') || controls.keys.has('KeyS') || controls.keys.has('ArrowDown')));
      if (moving && !safe) { emit('ignitionBlocked', { speedKmh: Math.round(Math.abs(active.vF) * 3.6) }); return false; }
      active.vx = active.vz = active.vF = active.vR = 0;
    }
    active.ignition = on;
    emit('ignition', { on, gear: active.gear });
    return true;
  }
  function toggleIgnition() { return active ? setIgnition(!active.ignition) : false; }
  function setSideBrake(v) { if (!active) return false; active.sideBrake = !!v; emit('sideBrake', { on: active.sideBrake }); return active.sideBrake; }
  function toggleSideBrake() { return active ? setSideBrake(!active.sideBrake) : false; }
  function setSignal(mode) { if (!active) return 'off'; const m = signalModes.includes(mode) ? mode : 'off'; active.signal = m; emit('signal', { signal: m }); return m; }
  function toggleSignal(mode) { if (!active) return 'off'; const cur = active.signal; return setSignal(cur === mode && mode !== 'off' ? 'off' : mode); }
  function clearAll() { for (const c of [...cars]) removeCar(c);for(const f of fleeing){f.actor.releaseOutfit?.();f.actor.group.removeFromParent();}fleeing.length=0; active = null; handbrakeBtn = false; clutchBtn = false; pedalAccel = pedalBrake = false; uiSteer = 0; uiSteerActive = false; }
  const carList = () => CARS.map((d) => { const p = getPhysics(d.id); return { id: d.id, name: d.name, en: d.en, cat: d.cat, era: d.era, color: d.color, vmaxKmh: p ? p.vmaxKmh : 0, t100: p ? (p.t100Target !== null ? p.t100Target : p.t50Target !== null ? p.t50Target : p.t100) : 0, t100Target: p ? p.t100Target : null, t50Target: p ? p.t50Target : null, powerText: p?.powerText || '', driveText: p?.driveText || '', gearText: p?.gearText || '', shifter: shifterTypeOf(d.id), gearCount: shifterTypeOf(d.id) === 'manual' ? manualGearCountOf(d.id, p) : 1 }; });

  return {
    summon, enter, exit, toggle, nearCar, nearestCar, update, getState, getTargets, setHandbrake, clearAll,
    setPedals, setClutch, setSteerInput, releaseInputs, setGear, setIgnition, toggleIgnition, setSideBrake, toggleSideBrake, setSignal, toggleSignal,
    isDriving: () => !!active, isTransitioning:()=>!!transition,
    get active() { return active; },
    get cars() { return cars; },
    carList, formatSpecLine, missingSpecs: MISSING_SPECS, shifterTypeOf,
    MAX_CARS,
  };
}

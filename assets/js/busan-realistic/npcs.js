// 🚶 유동인구(보행자) NPC — 서울 인도·광장·한강공원·랜드마크 주변 스트리밍 (데스크톱 96 / 모바일 48)
// 플레이어와 같은 아바타·의상 시스템(wardrobe)을 공유하고, 각 NPC는 서로 겹치지 않는 코디를 착용한다.
// 근거리 NPC(PC 18m / 모바일 11m)는 중간 밀도의 얼굴·피부·의상(LOD2), 중거리는 저밀도 LOD1, 그 밖은 숨김 + 플레이어 반경 235m 밖은 재배치.
// 전투: NPC HP·피격(헤드샷/몸통)·비틀거림·넉백·유혈(파티클은 combat/effects)·사망 쓰러짐·기절(스턴건)·시체 정리 후 리스폰.
import * as T from '../landing/vendor/three.module.min.js';
import { createAvatar } from '../seoul-realistic/avatar.js?v=20270101motion1';
import {
  randomOutfit, mulberry32, outfitSignature, outfitSummary,
} from '../seoul-realistic/wardrobe.js?v=20261224npc1';
import { sampleAtDist } from './roads.js?v=20261231busan8';
import {
  terrainHeight, parks, landmarks, beaches, beachAt, inLand, clamp, WORLD_HALF, WATER_Y, hash2, LEGACY_X, LEGACY_Z,
} from './map.js?v=20261231busan8';

const TAU = Math.PI * 2;
const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

/* =====================================================================
   스폰 노드 (인도 · 광화문광장 · 서울광장 · 한강공원 · 공원 · 랜드마크 주변)
   ===================================================================== */
function buildNodes(world) {
  const nodes = [];
  const { roadInfos } = world.roads;
  const freeSpot = (x, z, m = 0.6) => {
    if(world.roads.isCarriageway(x,z,.35))return false;
    if (world.obstacleAt && world.obstacleAt(x, z, m)) return false;
    if (world.insideBuilding && world.insideBuilding(x, z, 0.8)) return false;
    if (world.groundInfo && world.groundInfo(x, z).water) return false;
    return true;
  };
  // 1) 도로 보도 (고속도로 제외 · 보도 폭 있는 모든 도로·교량)
  for (const info of roadInfos) {
    const def = info.def;
    if (def.kind === 'expressway'||def.tunnel||def.layer<0) continue;
    // 좁은 생활 골목은 차가 없는 보행 겸용 공간. 큰 도로 침범은 제외한다.
    if(def.kind==='alley'){
      for(let i=2;i<info.samples.length-2;i+=6){
        const p=info.samples[i];if(world.roads.junctionIndex.near(p.x,p.z,.4,info).some(h=>h.info.def.kind!=='alley'))continue;
        if(!inLand(p.x,p.z)||world.insideBuilding?.(p.x,p.z,.5)||world.obstacleAt?.(p.x,p.z,.5))continue;
        nodes.push({kind:'road',x:p.x,y:p.y+.02,z:p.z,info,off:0,s:p.dist,side:1,tx:p.tx,tz:p.tz});
      }continue;
    }
    if (!info.sw || info.sw < 1.2) continue;
    const s = info.samples;
    const step = s.length > 150 ? 6 : 3;
    for (let i = 2; i < s.length - 2; i += step) {
      const p = s[i];
      if(world.roads.junctionIndex.cut(info,p.dist,3))continue;
      for (const side of [-1, 1]) {
        const off = side * (info.hw + 0.45 + info.sw * 0.55);
        const nx = p.x + p.nx * off, nz = p.z + p.nz * off;
        // 지면 도로가 물·랜드마크 장애물·건물 위로 지나가는 구간은 보행 노드 제외 (교량은 상판 위라 제외 안 함)
        if (def.kind !== 'bridge') {
          if(world.roads.isCarriageway(nx,nz,.25))continue;
          if (inLand(nx, nz) === false && beachAt(nx, nz) == null) continue;
          if (world.groundInfo && world.groundInfo(nx, nz).water) continue;
          if (world.obstacleAt && world.obstacleAt(nx, nz, 0.5)) continue;
          if (world.insideBuilding && world.insideBuilding(nx, nz, 0.8)) continue;
        }
        nodes.push({
          kind: 'road', x: nx, y: p.y + 0.17, z: nz,
          info, off, s: p.dist, side, tx: p.tx, tz: p.tz,
        });
      }
    }
  }
  // 2) 해수욕장 백사장 (해운대 · 광안리) — 해변 산책·일광욕 인파
  for (const b of beaches) {
    const count = b.id === 'haeundae' ? 130 : b.id === 'gwangalli' ? 110 : 40;
    for (let i = 0; i < count; i++) {
      const x = b.cx + (hash2(i, 11, 31) - 0.5) * b.rx * 1.7;
      const z = b.cz + (hash2(i, 12, 31) - 0.5) * b.rz * 1.6;
      if (!beachAt(x, z)) continue;
      if (!freeSpot(x, z)) continue;
      nodes.push({
        kind: 'plaza', x, z, yOff: 0.08, y: world.heightAt(x, z) + 0.08,
        roam: { type: 'rect', x0: b.bb.x0, x1: b.bb.x1, z0: b.bb.z0, z1: b.bb.z1 },
      });
    }
  }
  // 3) 도심 광장 (부산역 광장 · 광안리 해변길 · 남포동 · 영화의전당 광장 · 마린시티 수변공원)
  const plazas = [
    { cx: -1963, cz: 800, rx: 42, rz: 24, n: 26 },   // 부산역 광장 (layout.STATION 이동 반영)
    { cx: 781, cz: -1468, rx: 44, rz: 30, n: 36 },    // 영화의전당 광장 (layout.CINEMA)
    { cx: 1320, cz: -812, rx: 40, rz: 26, n: 22 },    // 마린시티 제니스스퀘어 앞
    { cx: 498, cz: -742, rx: 90, rz: 12, n: 36 },     // 광안해변로 카페거리 보도
    { cx: 1750, cz: -965, rx: 110, rz: 10, n: 40 },   // 해운대해변로 보도
    { cx: -2110, cz: 1400, rx: 54, rz: 40, n: 34 },   // 남포동·국제시장 골목
    { cx: -2091, cz: 1330, rx: 30, rz: 24, n: 16 },   // 용두산공원
    { cx: 2010, cz: -962, rx: 50, rz: 8, n: 26 },     // LCT 앞 광장
    { cx: 1481, cz: -694, rx: 46, rz: 40, n: 24 },    // 동백섬 누리마루
  ];
  for (const pz of plazas.map(p=>({...p,cx:p.cx*LEGACY_X,cz:p.cz*LEGACY_Z,rx:p.rx*LEGACY_X,rz:p.rz*LEGACY_Z}))) {
    for (let i = 0; i < pz.n; i++) {
      const x = pz.cx + (hash2(i, pz.cx | 0, 33) - 0.5) * 2 * pz.rx;
      const z = pz.cz + (hash2(i, pz.cz | 0, 35) - 0.5) * 2 * pz.rz;
      if (!inLand(x, z)) continue;
      const th = world.heightAt(x, z);
      if (th < WATER_Y + 0.05) continue;
      if (!freeSpot(x, z)) continue;
      nodes.push({
        kind: 'plaza', x, z, yOff: 0.14, y: th + 0.14,
        roam: { type: 'ellipse', cx: pz.cx, cz: pz.cz, rx: pz.rx, rz: pz.rz },
      });
    }
  }
  // 4) 공원 산책로 (OSM 공원 폴리곤 내부)
  for (const pk of parks) {
    for (let i = 0; i < 12; i++) {
      const a = hash2(i, pk.x | 0, 43) * TAU, r = Math.sqrt(hash2(i, pk.z | 0, 47)) * 0.7;
      const x = pk.x + Math.cos(a) * r * pk.rx, z = pk.z + Math.sin(a) * r * pk.rz;
      const th = world.heightAt(x, z);
      if (th < WATER_Y + 0.05) continue;
      if (!freeSpot(x, z)) continue;
      nodes.push({ kind: 'path', x, z, yOff: 0.15, y: th + 0.15, roam: { type: 'circle', cx: x, cz: z, r: 20 } });
    }
  }
  // 5) 랜드마크 주변
  for (const l of landmarks) {
    if (l.id === 'gwanganbridge' || l.id === 'busanport') continue;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + l.x * 0.01;
      const r = 20 + hash2(i, l.x | 0, 53) * 38;
      const x = l.x + Math.cos(a) * r, z = l.z + Math.sin(a) * r;
      if (!inLand(x, z)) continue;
      const th = world.heightAt(x, z);
      if (th < WATER_Y + 0.05) continue;
      if (!freeSpot(x, z)) continue;
      nodes.push({ kind: 'plaza', x, z, yOff: 0.13, y: th + 0.13, roam: { type: 'circle', cx: l.x, cz: l.z, r: 55 } });
    }
  }
  return nodes;
}

/* =====================================================================
   유동인구 시스템
   ===================================================================== */
export function createNPCs(scene, opts = {}) {
  const world = opts.world;
  const mobile = !!opts.mobile;
  const count = opts.count || (mobile ? 48 : 96);
  const nearR = mobile ? 11 : 18;
  const midR = mobile ? 64 : 88;
  const recycleR = mobile ? 180 : 240;
  const spawnMin = mobile ? 10 : 12;
  const spawnMax = mobile ? 125 : 155;

  const group = new T.Group(); group.name = 'npcs';
  scene.add(group);

  const nodes = buildNodes(world);
  const areaNodes = nodes.filter((n) => n.kind !== 'road');

  /* ---------- 고유 코디 생성 (시드 RNG + 중복 방지) ---------- */
  const rng = mulberry32(20261224);
  const usedSigs = new Set();
  function freshOutfit(forceAcc) {
    for (let tries = 0; tries < 30; tries++) {
      const o = randomOutfit(rng, { forceAccessory: forceAcc || undefined });
      if (forceAcc && !o.accessories.some((a) => a.id === forceAcc)) continue;
      const sig = outfitSignature(o);
      if (usedSigs.has(sig)) continue;
      usedSigs.add(sig);
      o.beard = (o.frame === 'm' && rng() < 0.28);
      return { o, sig };
    }
    const o = randomOutfit(rng, { forceAccessory: forceAcc || undefined });
    return { o, sig: outfitSignature(o) };
  }

  /* ---------- NPC 풀 생성 ---------- */
  const npcs = [];
  let chatPairsLeft = Math.round(count * 0.075);
  const phoneQuota = Math.round(count * 0.1);
  const idleQuota = Math.round(count * 0.08);
  let phoneUsed = 0, idleUsed = 0;

  // 모드 배정
  const modes = [];
  for (let i = 0; i < chatPairsLeft * 2 && modes.length < count; i++) modes.push('chat');
  for (let i = 0; i < phoneQuota && modes.length < count; i++) modes.push('phone');
  for (let i = 0; i < idleQuota && modes.length < count; i++) modes.push('idle');
  while (modes.length < count) modes.push('walk');
  // 섞기
  for (let i = modes.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [modes[i], modes[j]] = [modes[j], modes[i]];
  }

  for (let i = 0; i < count; i++) {
    const mode = modes[i];
    const { o, sig } = freshOutfit(mode === 'phone' ? 'smartphone' : null);
    const avatar = createAvatar({ deferOutfit: true });
    avatar.setLOD(0); // build the visible outfit lazily, when entering the render radius
    group.add(avatar.group);
    const n = {
      idx: i, mode, avatar, outfit: o, signature: sig, visualReady:false, visualIdle:0,
      x: 0, y: 0, z: 0, yaw: rng() * TAU,
      walkKind: 'road', info: null, off: 0, s: 0, dir: 1, nudge: 0, side: 1,
      roam: null, tx: 0, tz: 0, pauseT: 0, home: null,
      speed: 1.1 + rng() * 0.55, phase: rng() * TAU,
      lod: 0, chatWith: -1, phone: mode === 'phone', lookAround: mode === 'idle',
      headLook: null, animAcc: 0,
      // ---- 전투 상태 ----
      hp: 100, maxHp: 100, state: 'alive',
      staggerT: 0, knockVx: 0, knockVz: 0,
      deadT: 0, deadKind: null, deadTimer: 0, stunTimer: 0, hitCount: 0,
    };
    npcs.push(n);
  }
  // 수다 짝 연결 (연속된 chat NPC 끼리)
  for (let i = 0; i < npcs.length; i++) {
    if (npcs[i].mode !== 'chat' || npcs[i].chatWith >= 0) continue;
    for (let j = i + 1; j < npcs.length; j++) {
      if (npcs[j].mode === 'chat' && npcs[j].chatWith < 0) {
        npcs[i].chatWith = j; npcs[j].chatWith = i;
        break;
      }
    }
    if (npcs[i].chatWith < 0) { npcs[i].mode = 'idle'; npcs[i].lookAround = true; npcs[i].phone = false; }
  }

  /* ---------- 배치 헬퍼 ---------- */
  function collectCandidates(px, pz, minR = spawnMin, maxR = spawnMax) {
    const road = [], area = [];
    const min2 = minR * minR, max2 = maxR * maxR;
    for (const nd of nodes) {
      const dx = nd.x - px, dz = nd.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < min2 || d2 > max2) continue;
      if (nd.kind === 'road') road.push(nd); else area.push(nd);
    }
    return { road, area };
  }

  function placeRoadWalker(n, nd, dirOverride) {
    n.walkKind = 'road';
    n.info = nd.info; n.off = nd.off; n.s = nd.s; n.side = nd.side;
    n.dir = dirOverride || (rng() < 0.5 ? 1 : -1);
    n.nudge = 0; n.pauseT = 0;
    n.x = nd.x; n.y = nd.y; n.z = nd.z;
    n.yaw = Math.atan2(nd.tx * n.dir, nd.tz * n.dir);
  }
  function placeAreaWalker(n, nd) {
    n.walkKind = 'area';
    n.home = nd;
    n.x = nd.x; n.y = nd.y; n.z = nd.z;
    n.roam = nd.roam;
    pickRoamTarget(n);
    n.pauseT = rng() * 2;
  }
  function pickRoamTarget(n) {
    const r = n.roam;
    if (!r) return;
    for (let k = 0; k < 6; k++) {
      let x, z;
      if (r.type === 'rect') {
        x = r.x0 + (r.x1 - r.x0) * (0.05 + rng() * 0.9);
        z = r.z0 + (r.z1 - r.z0) * (0.05 + rng() * 0.9);
      } else if (r.type === 'ellipse') {
        const a = rng() * TAU, rr = Math.sqrt(rng());
        x = r.cx + Math.cos(a) * rr * r.rx; z = r.cz + Math.sin(a) * rr * r.rz;
      } else {
        const a = rng() * TAU, rr = Math.sqrt(rng()) * r.r;
        x = r.cx + Math.cos(a) * rr; z = r.cz + Math.sin(a) * rr;
      }
      if (Math.hypot(x - n.x, z - n.z) > 6 && Math.hypot(x - n.x, z - n.z) < 34) { n.tx = x; n.tz = z; return; }
    }
    n.tx = n.x + (rng() - 0.5) * 8; n.tz = n.z + (rng() - 0.5) * 8;
  }
  function groundOnArea(nd, x, z) {
    return world.heightAt(x, z) + (nd.yOff ?? 0.14);
  }
  function placeStatic(n, nd, offset = 0, side = 1) {
    if (nd.kind === 'road') {
      const off = nd.off + side * offset;
      n.x = nd.x + (-nd.tz) * side * offset;
      n.z = nd.z + nd.tx * side * offset;
      n.y = nd.y;
      n.yaw = Math.atan2(nd.tx, nd.tz) + (rng() - 0.5) * 0.9 + (rng() < 0.5 ? Math.PI : 0);
      return off;
    }
    n.x = nd.x + (rng() - 0.5) * 0.6;
    n.z = nd.z + (rng() - 0.5) * 0.6;
    n.y = nd.y;
    n.yaw = rng() * TAU;
    return 0;
  }
  function spawnOne(n, cands, px, pz) {
    const useRoad = n.mode === 'walk' && cands.road.length && (!cands.area.length || rng() < 0.64);
    const nd = useRoad ? cands.road[Math.floor(rng() * cands.road.length)]
      : (cands.area.length ? cands.area[Math.floor(rng() * cands.area.length)] : cands.road[Math.floor(rng() * cands.road.length)]);
    if (!nd) { n.x = px + 30; n.z = pz + 30; n.y = world.heightAt(n.x, n.z); return; }
    if (n.mode === 'walk') {
      if (nd.kind === 'road') placeRoadWalker(n, nd);
      else placeAreaWalker(n, nd);
      // 교통량 대비 인도가 좁은 교량 등에서도 보이도록
      if (Math.hypot(n.x - px, n.z - pz) > spawnMax + 30) { n.x = px + 20; n.z = pz + 20; }
    } else if (n.mode === 'chat') {
      const partner = npcs[n.chatWith];
      if (nd.kind === 'road') {
        const side = nd.side;
        const tx = nd.tx, tz = nd.tz, nx = -tz, nz = tx;
        n.x = nd.x; n.y = nd.y; n.z = nd.z;
        n.yaw = Math.atan2(tx, tz) + Math.PI / 2;
        if (partner) {
          partner.x = nd.x + tx * 0.72; partner.z = nd.z + tz * 0.72;
          partner.y = nd.y; partner.yaw = Math.atan2(-tx, -tz) + Math.PI / 2;
          partner.info = null; partner.lod = 0; partner.avatar.setLOD(0);
        }
      } else {
        const a = rng() * TAU;
        n.x = nd.x; n.z = nd.z; n.y = nd.y; n.yaw = a;
        if (partner) {
          partner.x = nd.x + Math.sin(a) * 0.72; partner.z = nd.z + Math.cos(a) * 0.72;
          partner.y = nd.y; partner.yaw = a + Math.PI;
          partner.lod = 0; partner.avatar.setLOD(0);
        }
      }
      n.info = null; n.roam = null;
    } else {
      // phone / idle
      if (nd.kind === 'road') {
        n.x = nd.x; n.y = nd.y; n.z = nd.z;
        n.yaw = Math.atan2(nd.tx, nd.tz) + (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 0.8;
      } else {
        n.x = nd.x; n.y = nd.y; n.z = nd.z; n.yaw = rng() * TAU;
      }
      // 도로 한가운데 서지 않도록 off 는 인도 중앙
      n.info = null; n.roam = null;
      if (n.mode === 'idle' && !n.lookAround) n.lookAround = true;
    }
    n.lod = 0;
    n.avatar.setLOD(0);
    n.animAcc = 0;
  }

  /* ---------- 초기 스폰 (플레이어 시작 위치 기준) ---------- */
  let lastPx = null, lastPz = null;
  function spawnAll(px, pz) {
    const nearC = collectCandidates(px, pz, 4, 48);
    const farC = collectCandidates(px, pz, 42, spawnMax);
    // 후보가 부족하면 범위 확장
    if (nearC.road.length + nearC.area.length < 10) { const c2 = collectCandidates(px, pz, 4, 90); nearC.road.push(...c2.road); nearC.area.push(...c2.area); }
    if (farC.road.length + farC.area.length < 10) { const c2 = collectCandidates(px, pz, 40, spawnMax + 120); farC.road.push(...c2.road); farC.area.push(...c2.area); }
    for (const n of npcs) {
      if (n.mode === 'chat' && n.chatWith >= 0 && n.chatWith < n.idx) continue; // 짝은 함께 배치
      const c = rng() < 0.62 ? nearC : farC;
      spawnOne(n, c, px, pz);
    }
  }
  const start = opts.start || { x: 0, z: 190 };
  spawnAll(start.x, start.z);
  lastPx = start.x; lastPz = start.z;

  /* ---------- 업데이트 ---------- */
  let elapsed = 0, frame = 0, lastRecycle = 0, paused = false, refreshPhase = 0;
  function update(dt, player) {
    elapsed += dt; frame++;
    if (paused || !player) return;
    const px = player.x, pz = player.z;

    // 플레이어 순간이동 감지
    if (Math.hypot(px - lastPx, pz - lastPz) > 380) {
      spawnAll(px, pz); lastPx = px; lastPz = pz; lastRecycle = elapsed;
      return;
    }
    lastPx = px; lastPz = pz;

    // 주기적 재배치: 반경 밖은 플레이어 주변으로 리사이클
    let cands = null;
    if (elapsed - lastRecycle > 0.8) {
      lastRecycle = elapsed;
      cands = collectCandidates(px, pz, spawnMin, spawnMax);
      if (cands.road.length + cands.area.length < 8) cands = collectCandidates(px, pz, 12, spawnMax + 100);
      for (const n of npcs) {
        const dx = n.x - px, dz = n.z - pz;
        if (dx * dx + dz * dz > recycleR * recycleR) {
          if (n.state !== 'alive') { respawnNpc(n); continue; }
          if (n.mode === 'chat' && n.chatWith >= 0 && n.chatWith < n.idx) continue;
          spawnOne(n, cands, px, pz);
        }
      }
    }

    let visualBuilds=0;
    const near2 = nearR * nearR, mid2 = midR * midR;
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      let dx = n.x - px, dz = n.z - pz;
      let d2 = dx * dx + dz * dz;

      // ---------- 피격·사망·기절 상태 처리 ----------
      if (n.state !== 'alive') {
        if (n.knockVx !== 0 || n.knockVz !== 0) {
          // 애물(화단·벤치 등) 안으로는 밀려 들어가지 않는다
          const nx = n.x + n.knockVx * dt, nz = n.z + n.knockVz * dt;
          if (!solidAt(nx, n.z, 0.20)) n.x = nx; else n.knockVx *= -0.15;
          if (!solidAt(n.x, nz, 0.20)) n.z = nz; else n.knockVz *= -0.15;
          const decay = Math.exp(-dt * (n.state === 'stun' ? 8 : 4.5));
          n.knockVx *= decay; n.knockVz *= decay;
          if (Math.abs(n.knockVx) < 0.03) n.knockVx = 0;
          if (Math.abs(n.knockVz) < 0.03) n.knockVz = 0;
          n.x = clamp(n.x, -WORLD_HALF, WORLD_HALF); n.z = clamp(n.z, -WORLD_HALF, WORLD_HALF);
          syncCorpseGround(n);
        }
        if (n.state === 'dying') {
          n.deadT = Math.min(1, n.deadT + dt / 0.5);
          if (n.deadT >= 1) {
            n.state = 'dead'; n.deadTimer = 0;
            // 쓰러진 뒤 몸이 장애물과 겹치면 방향/위치를 마지막으로 한 번 정리
            if (corpseBlocked(n.x, n.z, n.yaw)) settleCorpse(n);
          }
        } else if (n.state === 'dead') {
          n.deadTimer += dt;
          if (n.deadTimer > CORPSE_TIME) { respawnNpc(n); }
        } else if (n.state === 'stun') {
          n.stunTimer -= dt;
          n.deadT = Math.min(1, n.deadT + dt / 0.32);
          if (n.stunTimer <= 0) { n.state = 'alive'; n.deadT = 0; n.deadKind = null; n.staggerT = 0.4; }
        }
        if (n.staggerT > 0) n.staggerT = Math.max(0, n.staggerT - dt);
      }

      // ---------- 이동 ----------
      const activeR = (midR + 25) * (midR + 25);
      let moving = false;
      if (n.state === 'alive' && n.staggerT > 0) {
        // 피격 비틀거림(넉백 이동만)
        if (n.knockVx !== 0 || n.knockVz !== 0) {
          n.x += n.knockVx * dt; n.z += n.knockVz * dt;
          const decay = Math.exp(-dt * 7);
          n.knockVx *= decay; n.knockVz *= decay;
          if (Math.abs(n.knockVx) < 0.03) n.knockVx = 0;
          if (Math.abs(n.knockVz) < 0.03) n.knockVz = 0;
          if (n.walkKind === 'area' && n.home) n.y = groundOnArea(n.home, n.x, n.z);
        }
        n.staggerT = Math.max(0, n.staggerT - dt);
      } else if (n.state === 'alive' && d2 < activeR) {
        if (n.mode === 'walk') {
          if (n.walkKind === 'road' && n.info) {
            // 플레이어 근접 회피 + 감속
            const distP = Math.sqrt(d2);
            let nudgeTarget = 0, slow = 1;
            if (distP < 2.2) {
              nudgeTarget = n.side * 0.38;
              if (distP < 0.75) slow = 0.12; else if (distP < 1.35) slow = 0.55;
            }
            n.nudge += (nudgeTarget - n.nudge) * Math.min(1, dt * 4);
            const sNext=n.s+n.dir*n.speed*slow*dt;
            const next=sampleAtDist(n.info.samples,sNext);
            const nx=next.x+next.nx*(n.off+n.nudge),nz=next.z+next.nz*(n.off+n.nudge);
            if(n.info.def.kind!=='bridge'&&((n.info.def.kind==='alley'?world.roads.junctionIndex.near(nx,nz,.2,n.info).some(h=>h.info.def.kind!=='alley'):(world.roads.junctionIndex.cut(n.info,sNext,1)||world.roads.isCarriageway(nx,nz,.2)))||world.obstacleAt?.(nx,nz,.4)||world.insideBuilding?.(nx,nz,.4))){n.dir*=-1;slow=0;}else n.s=sNext;
            const len = n.info.length;
            if (n.s > len - 2) { n.s = len - 2; n.dir = -1; }
            if (n.s < 2) { n.s = 2; n.dir = 1; }
            const p = sampleAtDist(n.info.samples, n.s);
            n.x = p.x + p.nx * (n.off + n.nudge);
            n.z = p.z + p.nz * (n.off + n.nudge);
            n.y = n.info.def.kind==='bridge'?p.y+.17:n.info.def.kind==='alley'?p.y+.02:terrainHeight(n.x,n.z)+.31;
            n.yaw = Math.atan2(p.tx * n.dir, p.tz * n.dir);
            moving = slow > 0.3;
          } else if (n.walkKind === 'area' && n.roam) {
            if (n.pauseT > 0) { n.pauseT -= dt; }
            else {
              const tx = n.tx - n.x, tz = n.tz - n.z;
              const tl = Math.hypot(tx, tz);
              if (tl < 0.6) {
                n.pauseT = 1.2 + rng() * 3.5;
                pickRoamTarget(n);
              } else {
                const step = Math.min(tl, n.speed * dt);
                const nx=n.x+(tx/tl)*step,nz=n.z+(tz/tl)*step;
                if(world.roads.isCarriageway(nx,nz,.25)||world.obstacleAt?.(nx,nz,.4)||world.insideBuilding?.(nx,nz,.4)){pickRoamTarget(n);n.pauseT=.4;}else{n.x=nx;n.z=nz;}
                const gy = groundOnArea(n.home, n.x, n.z);
                n.y += (gy - n.y) * Math.min(1, dt * 8);
                n.yaw = Math.atan2(tx, tz);
                moving = true;
              }
            }
          }
          if (moving) n.phase += dt * n.speed * 4.3;
        } else if (n.mode === 'chat') {
          const partner = npcs[n.chatWith];
          if (partner) {
            const ang = Math.atan2(partner.x - n.x, partner.z - n.z);
            n.yaw += wrapAngle(ang - n.yaw) * Math.min(1, dt * 3);
          }
        }
      }
      dx = n.x - px; dz = n.z - pz; d2 = dx * dx + dz * dz;

      // ---------- LOD ----------
      const level = d2 <= near2 ? 2 : d2 <= mid2 ? 1 : 0;
      if(!level){
        if(n.lod!==0)n.avatar.setLOD(0);n.lod=0;
        if(n.visualReady && (n.visualIdle+=dt)>4){n.avatar.releaseOutfit();n.visualReady=false;n.visualIdle=0;}
        continue;
      }
      n.visualIdle=0;
      if(!n.visualReady){
        if(visualBuilds>=2)continue;
        n.avatar.setLOD(level);n.avatar.setOutfit(n.outfit);n.visualReady=true;n.lod=level;visualBuilds++;
      }else if(level!==n.lod){n.avatar.setLOD(level);n.lod=level;}

      const g = n.avatar.group;
      g.position.set(n.x, n.y, n.z);
      g.rotation.y = n.yaw;

      const alive = n.state === 'alive';
      const distP = Math.sqrt(d2);
      // 플레이어 응시(가까울 때)
      if (alive && distP < 6.5 && !n.phone && n.mode !== 'chat' && level === 2) {
        const ang = Math.atan2(px - n.x, pz - n.z);
        n.headLook = wrapAngle(ang - n.yaw);
      } else n.headLook = null;

      // 애니메이션 (중거리는 격프레임)
      const every = level === 2 ? 1 : 2;
      if ((frame + n.idx) % every === 0) {
        const dtA = dt * every;
        n.animAcc += dtA;
        n.avatar.update(dtA, {
          phase: n.phase, moving: alive && n.mode === 'walk' ? moving || n.pauseT <= 0 : false,
          running: false, onGround: alive, vy: 0, speed: n.speed,
          facingYaw: n.yaw, phone: alive && n.phone, chat: alive && n.mode === 'chat', lookAround: alive && n.lookAround,
          headLook: n.headLook,
          deadT: n.deadT || 0, deadKind: n.deadKind, stun: n.state === 'stun',
          hurt: n.staggerT > 0 && alive ? Math.min(1, n.staggerT / 0.32) : 0,
        });
      }
    }
  }

  /* ---------- 지면 장애물: 쓰러진 몸이 화단·벤치·가로수·가로등 속으로 파고들지 않도록 ---------- */
  function solidAt(x, z, r = 0) {
    const lm = world.landmarks;
    if (lm && lm.obstacleAt && lm.obstacleAt(x, z, r)) return true;
    // ★ busan6: 건물 풋프린트도 장애물로 — 피격 넉백·쓰러짐이 건물 안으로 들어가지 않게
    if (world.insideBuilding && world.insideBuilding(x, z, r)) return true;
    return false;
  }
  function syncCorpseGround(n) {
    if (n.walkKind === 'area' && n.home) n.y = groundOnArea(n.home, n.x, n.z);
    else n.y = world.heightAt(n.x, n.z) + 0.17;
  }
  // Footprint of the fallen body: it tips over backwards, from the heel spot to the head behind.
  function corpseBlocked(x, z, yaw) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const pts = [[0, 0], [0.12, 0], [0.4, 0], [0.85, 0], [1.3, 0], [1.72, 0]];
    for (const [d] of pts) for (const w of [-0.42, 0, 0.42]) {
      const px = x - fx * d + rx * w, pz = z - fz * d + rz * w;
      if (solidAt(px, pz, 0.06)) return true;
    }
    return false;
  }
  // Try turning the fall direction first, then small slides, so the corpse settles on clear ground.
  function settleCorpse(n) {
    n.corpseAdjusted = 0;
    if (!corpseBlocked(n.x, n.z, n.yaw) && !solidAt(n.x, n.z, 0.18)) return;
    const baseYaw = n.yaw;
    for (const off of [0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.35, -1.35, 1.8, -1.8, Math.PI]) {
      if (!corpseBlocked(n.x, n.z, baseYaw + off) && !solidAt(n.x, n.z, 0.18)) { n.yaw = baseYaw + off; n.corpseAdjusted = 1; return; }
    }
    for (const r of [0.3, 0.55, 0.85, 1.15, 1.5, 1.9, 2.4]) {
      for (let k = 0; k < 12; k++) {
        const a = baseYaw + k * TAU / 12;
        const cx = n.x + Math.sin(a) * r, cz = n.z + Math.cos(a) * r;
        if (solidAt(cx, cz, 0.22)) continue;
        for (const yaw of [baseYaw, baseYaw + 0.5, baseYaw - 0.5, baseYaw + Math.PI / 2, baseYaw - Math.PI / 2, baseYaw + Math.PI]) {
          if (corpseBlocked(cx, cz, yaw)) continue;
          n.x = clamp(cx, -WORLD_HALF, WORLD_HALF); n.z = clamp(cz, -WORLD_HALF, WORLD_HALF); n.yaw = yaw;
          n.corpseAdjusted = 2; syncCorpseGround(n);
          return;
        }
      }
    }
  }

  /* ---------- 피격 · 사망 · 기절 · 리스폰 API ---------- */
  const CORPSE_TIME = 14; // 시체 정리까지 (초) — 이후 밀도 유지 리스폰

  function respawnNpc(n) {
    n.hp = n.maxHp; n.state = 'alive'; n.deadT = 0; n.deadKind = null; n.deadTimer = 0;
    n.staggerT = 0; n.knockVx = 0; n.knockVz = 0; n.stunTimer = 0; n.corpseAdjusted = 0;
    const px = lastPx ?? 0, pz = lastPz ?? 190;
    let cands = collectCandidates(px, pz, spawnMin + 6, spawnMax);
    if (cands.road.length + cands.area.length < 6) cands = collectCandidates(px, pz, 14, spawnMax + 120);
    const pool = [...cands.road, ...cands.area];
    if (pool.length) {
      const nd = pool[Math.floor(rng() * pool.length)];
      n.x = nd.x; n.y = nd.y; n.z = nd.z;
      if (nd.kind === 'road') {
        n.walkKind = 'road'; n.info = nd.info; n.off = nd.off; n.s = nd.s; n.side = nd.side;
        n.dir = rng() < 0.5 ? 1 : -1; n.nudge = 0; n.pauseT = 0;
        n.yaw = Math.atan2(nd.tx * n.dir, nd.tz * n.dir);
      } else {
        n.walkKind = 'area'; n.info = null; n.home = nd; n.roam = nd.roam;
        n.x = nd.x + (rng() - 0.5) * 1.5; n.z = nd.z + (rng() - 0.5) * 1.5;
        n.y = nd.y; n.yaw = rng() * TAU; n.pauseT = 0.5;
        n.tx = n.x; n.tz = n.z;
      }
      if (n.mode === 'chat') { n.mode = 'idle'; n.lookAround = true; n.phone = false; }
      n.phone = n.mode === 'phone'; n.lookAround = n.mode === 'idle' || n.lookAround;
    } else {
      n.x = clamp(px + (rng() - 0.5) * 60, -WORLD_HALF, WORLD_HALF); n.z = clamp(pz + (rng() - 0.5) * 60, -WORLD_HALF, WORLD_HALF);
      n.y = world.heightAt(n.x, n.z) + 0.14; n.walkKind = 'area';
    }
    n.lod = 0; n.animAcc = 0; n.headLook = null;
    n.avatar.setLOD(0);
  }

  // NPC 피격 처리 — info: { damage, part: 'head'|'body'|'leg', dir:{x,z}, stun, stunTime, explosive }
  function hitNpc(n, info = {}) {
    if (!n) return { hit: false };
    if (n.state === 'dead' || n.state === 'dying') return { hit: true, already: true, killed: false, hp: n.hp, state: n.state };
    const dir = info.dir || { x: 0, z: 1 };
    if (info.stun) {
      n.state = 'stun'; n.stunTimer = Math.max(n.stunTimer, info.stunTime ?? 5);
      n.deadKind = 'stun'; n.deadT = Math.min(0.35, n.deadT + 0.15);
      n.knockVx += dir.x * 1.4; n.knockVz += dir.z * 1.4; n.staggerT = 0.4;
      n.hitCount++;
      return { hit: true, killed: false, stunned: true, hp: n.hp, state: n.state };
    }
    if (n.state === 'stun') { n.state = 'alive'; n.deadT = 0; n.deadKind = null; n.stunTimer = 0; }
    const dmg = Math.max(0, info.damage ?? 20);
    n.hp = Math.max(0, n.hp - dmg);
    n.hitCount++;
    const knock = info.explosive ? 5.5 : (info.part === 'head' ? 1.7 : 1.1);
    n.knockVx += dir.x * knock; n.knockVz += dir.z * knock;
    n.staggerT = Math.max(n.staggerT, info.explosive ? 0.55 : 0.34);
    if (n.hp <= 0) {
      n.state = 'dying'; n.deadT = 0; n.deadKind = info.explosive ? 'blast' : 'shot'; n.deadTimer = 0;
      n.knockVx += dir.x * (info.explosive ? 6.5 : 2.4); n.knockVz += dir.z * (info.explosive ? 6.5 : 2.4);
      // 죽은 NPC의 위치 기준 바닥 높이 보정
      if (n.walkKind === 'area' && n.home) n.y = groundOnArea(n.home, n.x, n.z);
      settleCorpse(n);
      return { hit: true, killed: true, head: info.part === 'head', hp: 0, state: n.state, x: n.x, y: n.y, z: n.z };
    }
    return { hit: true, killed: false, head: info.part === 'head', hp: n.hp, state: n.state, x: n.x, y: n.y, z: n.z };
  }

  function reviveAll() {
    for (const n of npcs) {
      if (n.state !== 'alive') { n.hp = n.maxHp; n.state = 'alive'; n.deadT = 0; n.deadKind = null; n.stunTimer = 0; n.staggerT = 0; n.knockVx = n.knockVz = 0; n.corpseAdjusted = 0; }
    }
  }

  function combatStats() {
    let alive = 0, dying = 0, dead = 0, stun = 0;
    for (const n of npcs) { if (n.state === 'alive') alive++; else if (n.state === 'stun') stun++; else if (n.state === 'dead') dead++; else dying++; }
    return { alive, dying, dead, stun };
  }

  /* ---------- 통계·디버그 ---------- */
  function getStats() {
    const tops = new Set(), bottoms = new Set(), shoes = new Set(), hair = new Set(), accSet = new Set(), sigs = new Set();
    let longSleeve = 0, shortSleeve = 0, sleeveless = 0, pants = 0, shorts = 0, skirts = 0;
    let near = 0, mid = 0, walk = 0, idle = 0, phone = 0, chat = 0, withAcc = 0, totalAcc = 0, dead = 0, dying = 0, stunned = 0;
    for (const n of npcs) {
      const o = n.outfit;
      tops.add(o.top.id); bottoms.add(o.bottom.id); shoes.add(o.shoes.id); hair.add(o.hair.style); sigs.add(n.signature);
      if (o.top.sleeve === 'long') longSleeve++; else if (o.top.sleeve === 'short') shortSleeve++; else sleeveless++;
      if (o.bottom.kind === 'pants') pants++; else if (o.bottom.kind === 'shorts') shorts++; else skirts++;
      if (n.lod === 2) near++; else if (n.lod === 1) mid++;
      if (n.mode === 'walk') walk++; else if (n.mode === 'phone') phone++; else if (n.mode === 'chat') chat++; else idle++;
      if (n.state === 'dead') dead++; else if (n.state === 'dying') dying++; else if (n.state === 'stun') stunned++;
      for (const a of o.accessories) accSet.add(a.id);
      if (o.accessories.length) { withAcc++; totalAcc += o.accessories.length; }
    }
    return {
      count: npcs.length, materialized: npcs.filter(n=>n.visualReady).length, visible: near + mid, near, mid, walk, idle, phone, chat,
      uniqueOutfits: sigs.size, uniqueTops: tops.size, uniqueBottoms: bottoms.size,
      uniqueShoes: shoes.size, uniqueHair: hair.size, uniqueAccessories: accSet.size,
      sleeveMix: { long: longSleeve, short: shortSleeve, sleeveless },
      bottomMix: { pants, shorts, skirts },
      withAccessory: withAcc, totalAccessories: totalAcc,
      nodeCount: nodes.length, dead, dying, stunned,
    };
  }
  function getPedestrians() {
    const px = lastPx ?? 0, pz = lastPz ?? 190;
    return npcs.map((n) => ({
      i: n.idx, x: +n.x.toFixed(2), y: +n.y.toFixed(2), z: +n.z.toFixed(2),
      dy: +(n.y - world.heightAt(n.x, n.z)).toFixed(3),
      dist: +Math.hypot(n.x - px, n.z - pz).toFixed(1),
      lod: n.lod, mode: n.mode, walkKind: n.walkKind, yaw: +n.yaw.toFixed(2),
      top: n.outfit.top.id, topName: n.outfit.top.name, sleeve: n.outfit.top.sleeve, fabric: n.outfit.top.fabric,
      bottom: n.outfit.bottom.id, bottomName: n.outfit.bottom.name, bottomKind: n.outfit.bottom.kind, bottomLen: n.outfit.bottom.len,
      shoes: n.outfit.shoes.id, shoesName: n.outfit.shoes.name, hair: n.outfit.hair.style, hairName: n.outfit.hair.name,
      accessories: n.outfit.accessories.map((a) => a.id),
      frame: n.outfit.frame, build: n.outfit.build, height: n.outfit.height, skin: n.outfit.skin,
      summary: outfitSummary(n.outfit), signature: n.signature,
      hp: n.hp, maxHp: n.maxHp, state: n.state, deadT: +(n.deadT || 0).toFixed(2), stunTimer: +Math.max(0, n.stunTimer || 0).toFixed(1),
      corpseAdjusted: n.corpseAdjusted || 0, onObstacle: solidAt(n.x, n.z, 0),
    }));
  }
  function setPaused(v) { paused = !!v; }
  function refresh() { spawnAll(lastPx ?? 0, lastPz ?? 190); }

  return { group, npcs, nodes, update, getStats, getPedestrians, setPaused, refresh, count, hitNpc, reviveAll, respawnNpc, combatStats, CORPSE_TIME, corpseBlocked, settleCorpse, solidAt };
}

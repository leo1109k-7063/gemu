// 🚶 유동인구(보행자) NPC — 서울 인도·광장·한강공원·랜드마크 주변 스트리밍 (데스크톱 96 / 모바일 48)
// 플레이어와 같은 아바타·의상 시스템(wardrobe)을 공유하고, 각 NPC는 서로 겹치지 않는 코디를 착용한다.
// 가까움(<42m) 풀 디테일 · 중거리(<102m) 경량 LOD · 그 밖은 숨김 + 플레이어 반경 235m 밖은 재배치.
import * as T from '../landing/vendor/three.module.min.js';
import { createAvatar } from './avatar.js?v=20261228human3';
import {
  randomOutfit, mulberry32, outfitSignature, outfitSummary,
} from './wardrobe.js?v=20261224npc1';
import { sampleAtDist } from './roads.js?v=20261224npc1';
import {
  terrainHeight, riverSamples, riverHalfWidth, parks, landmarks, clamp, WORLD_HALF, WATER_Y, hash2,
} from './map.js?v=20261224npc1';

const TAU = Math.PI * 2;
const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

/* =====================================================================
   스폰 노드 (인도 · 광화문광장 · 서울광장 · 한강공원 · 공원 · 랜드마크 주변)
   ===================================================================== */
function buildNodes(world) {
  const nodes = [];
  const { roadInfos } = world.roads;
  // 1) 도로 보도 (고속도로 제외 · 보도 폭 있는 모든 도로·교량)
  for (const info of roadInfos) {
    const def = info.def;
    if (def.kind === 'expressway') continue;
    if (!info.sw || info.sw < 1.2) continue;
    const s = info.samples;
    const step = s.length > 150 ? 2 : 1;
    for (let i = 2; i < s.length - 2; i += step) {
      const p = s[i];
      for (const side of [-1, 1]) {
        const off = side * (info.hw + 0.45 + info.sw * 0.55);
        nodes.push({
          kind: 'road', x: p.x + p.nx * off, y: p.y + 0.17, z: p.z + p.nz * off,
          info, off, s: p.dist, side, tx: p.tx, tz: p.tz,
        });
      }
    }
  }
  // 2) 광화문광장 (세종대로 동·서측 사이 광장)
  for (let i = 0; i < 300; i++) {
    const x = -48 + hash2(i, 11, 31) * 27, z = -288 + hash2(i, 12, 31) * 298;
    nodes.push({
      kind: 'plaza', x, z, yOff: 0.135, y: world.heightAt(x, z) + 0.135,
      roam: { type: 'rect', x0: -48, x1: -21, z0: -285, z1: 10 },
    });
  }
  // 3) 서울광장
  for (let i = 0; i < 90; i++) {
    const a = hash2(i, 21, 33) * TAU, r = Math.sqrt(hash2(i, 22, 33)) * 92;
    const x = -10 + Math.cos(a) * r, z = 110 + Math.sin(a) * r;
    nodes.push({
      kind: 'plaza', x, z, yOff: 0.135, y: world.heightAt(x, z) + 0.135,
      roam: { type: 'circle', cx: -10, cz: 110, r: 95 },
    });
  }
  // 4) 한강공원 산책로
  for (let i = 1; i < riverSamples.length - 1; i += 2) {
    const p = riverSamples[i], hw = riverHalfWidth(p.x);
    for (const side of [-1, 1]) {
      if (hash2(i, side, 41) > 0.82) continue;
      const off = side * (hw + 69 + (hash2(i, side, 37) - 0.5) * 7);
      const x = p.x + p.nx * off, z = p.z + p.nz * off;
      if (Math.abs(x) > 3420 || Math.abs(z) > 3420) continue;
      const th = terrainHeight(x, z);
      if (th < WATER_Y + 0.05) continue;
      nodes.push({
        kind: 'path', x, z, yOff: 0.22, y: th + 0.22,
        roam: { type: 'circle', cx: x, cz: z, r: 16 },
      });
    }
  }
  // 5) 공원 산책로
  for (const pk of parks) {
    if (pk.riverPark) continue;
    for (let i = 0; i < 10; i++) {
      const a = hash2(i, pk.x | 0, 43) * TAU, r = 0.25 + hash2(i, pk.z | 0, 47) * 0.55;
      const x = pk.x + Math.cos(a) * r * pk.rx, z = pk.z + Math.sin(a) * r * pk.rz;
      if (pk.lake && ((x - pk.x) / (pk.rx * 0.75)) ** 2 + ((z - pk.z) / (pk.rz * 0.75)) ** 2 < 1) continue;
      const th = world.heightAt(x, z);
      if (th < WATER_Y + 0.05) continue;
      nodes.push({
        kind: 'path', x, z, yOff: 0.15, y: th + 0.15,
        roam: { type: 'circle', cx: x, cz: z, r: 22 },
      });
    }
  }
  // 6) 랜드마크 주변
  for (const l of landmarks) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + l.x * 0.01;
      const r = 20 + hash2(i, l.x | 0, 53) * 38;
      const x = l.x + Math.cos(a) * r, z = l.z + Math.sin(a) * r;
      const th = world.heightAt(x, z);
      if (th < WATER_Y + 0.05) continue;
      nodes.push({
        kind: 'plaza', x, z, yOff: 0.13, y: th + 0.13,
        roam: { type: 'circle', cx: l.x, cz: l.z, r: 55 },
      });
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
    avatar.setOutfit(o);
    avatar.setLOD(0);
    group.add(avatar.group);
    const n = {
      idx: i, mode, avatar, outfit: o, signature: sig,
      x: 0, y: 0, z: 0, yaw: rng() * TAU,
      walkKind: 'road', info: null, off: 0, s: 0, dir: 1, nudge: 0, side: 1,
      roam: null, tx: 0, tz: 0, pauseT: 0, home: null,
      speed: 1.1 + rng() * 0.55, phase: rng() * TAU,
      lod: 0, chatWith: -1, phone: mode === 'phone', lookAround: mode === 'idle',
      headLook: null, animAcc: 0,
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
          if (n.mode === 'chat' && n.chatWith >= 0 && n.chatWith < n.idx) continue;
          spawnOne(n, cands, px, pz);
        }
      }
    }

    const near2 = nearR * nearR, mid2 = midR * midR;
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      let dx = n.x - px, dz = n.z - pz;
      let d2 = dx * dx + dz * dz;

      // ---------- 이동 ----------
      const activeR = (midR + 25) * (midR + 25);
      let moving = false;
      if (d2 < activeR) {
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
            n.s += n.dir * n.speed * slow * dt;
            const len = n.info.length;
            if (n.s > len - 2) { n.s = len - 2; n.dir = -1; }
            if (n.s < 2) { n.s = 2; n.dir = 1; }
            const p = sampleAtDist(n.info.samples, n.s);
            n.x = p.x + p.nx * (n.off + n.nudge);
            n.z = p.z + p.nz * (n.off + n.nudge);
            n.y = p.y + 0.17;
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
                n.x += (tx / tl) * step; n.z += (tz / tl) * step;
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
      if (level !== n.lod) { n.avatar.setLOD(level); n.lod = level; }
      if (!level) continue;

      const g = n.avatar.group;
      g.position.set(n.x, n.y, n.z);
      g.rotation.y = n.yaw;

      const distP = Math.sqrt(d2);
      // 플레이어 응시(가까울 때)
      if (distP < 6.5 && !n.phone && n.mode !== 'chat' && level === 2) {
        const ang = Math.atan2(px - n.x, pz - n.z);
        n.headLook = wrapAngle(ang - n.yaw);
      } else n.headLook = null;

      // 애니메이션 (중거리는 격프레임)
      const every = level === 2 ? 1 : 2;
      if ((frame + n.idx) % every === 0) {
        const dtA = dt * every;
        n.animAcc += dtA;
        n.avatar.update(dtA, {
          phase: n.phase, moving: n.mode === 'walk' ? moving || n.pauseT <= 0 : false,
          running: false, onGround: true, vy: 0, speed: n.speed,
          facingYaw: n.yaw, phone: n.phone, chat: n.mode === 'chat', lookAround: n.lookAround,
          headLook: n.headLook,
        });
      }
    }
  }

  /* ---------- 통계·디버그 ---------- */
  function getStats() {
    const tops = new Set(), bottoms = new Set(), shoes = new Set(), hair = new Set(), accSet = new Set(), sigs = new Set();
    let longSleeve = 0, shortSleeve = 0, sleeveless = 0, pants = 0, shorts = 0, skirts = 0;
    let near = 0, mid = 0, walk = 0, idle = 0, phone = 0, chat = 0, withAcc = 0, totalAcc = 0;
    for (const n of npcs) {
      const o = n.outfit;
      tops.add(o.top.id); bottoms.add(o.bottom.id); shoes.add(o.shoes.id); hair.add(o.hair.style); sigs.add(n.signature);
      if (o.top.sleeve === 'long') longSleeve++; else if (o.top.sleeve === 'short') shortSleeve++; else sleeveless++;
      if (o.bottom.kind === 'pants') pants++; else if (o.bottom.kind === 'shorts') shorts++; else skirts++;
      if (n.lod === 2) near++; else if (n.lod === 1) mid++;
      if (n.mode === 'walk') walk++; else if (n.mode === 'phone') phone++; else if (n.mode === 'chat') chat++; else idle++;
      for (const a of o.accessories) accSet.add(a.id);
      if (o.accessories.length) { withAcc++; totalAcc += o.accessories.length; }
    }
    return {
      count: npcs.length, visible: near + mid, near, mid, walk, idle, phone, chat,
      uniqueOutfits: sigs.size, uniqueTops: tops.size, uniqueBottoms: bottoms.size,
      uniqueShoes: shoes.size, uniqueHair: hair.size, uniqueAccessories: accSet.size,
      sleeveMix: { long: longSleeve, short: shortSleeve, sleeveless },
      bottomMix: { pants, shorts, skirts },
      withAccessory: withAcc, totalAccessories: totalAcc,
      nodeCount: nodes.length,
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
    }));
  }
  function setPaused(v) { paused = !!v; }
  function refresh() { spawnAll(lastPx ?? 0, lastPz ?? 190); }

  return { group, npcs, nodes, update, getStats, getPedestrians, setPaused, refresh, count };
}

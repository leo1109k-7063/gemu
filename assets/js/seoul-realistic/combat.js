// 🎯 서울 맵 총기 피격 판정 — 카메라 중앙 조준 레이캐스트(NPC 부위별 헤드/몸통/다리 · 건물 OBB · 지형 · 차량) + 폭발 투사체(AoE) + 유혈/혈흔/탄흔/히트마커
import * as T from '../landing/vendor/three.module.min.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createCombat({ scene, camera, world, npcs, effects, sfx, controls, onHitMarker, extraVehicles = null }) {
  const tmpV = new T.Vector3(), tmpV2 = new T.Vector3(), tmpV3 = new T.Vector3();
  const projectiles = [];
  const stats = { shots: 0, hits: 0, headshots: 0, kills: 0, explosions: 0, stunHits: 0, wallHits: 0, carHits: 0, groundHits: 0, lastHit: null };
  let hitCb = onHitMarker || null;
  const setHitMarker = (fn) => { hitCb = fn; };

  const groundAt = (x, z) => world.heightAt(x, z);
  const waterY = 2.2; // WATER_Y 근사 (map.js WATER_Y 와 동일 수준 — 실제 판정은 groundInfo 사용)
  function groundInfo(x, z) { return world.groundInfo(x, z); }

  /* ---------- 레이-구 충돌 ---------- */
  function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
    const ocx = cx - ox, ocy = cy - oy, ocz = cz - oz;
    const t = ocx * dx + ocy * dy + ocz * dz;
    if (t < 0) return -1;
    const d2 = ocx * ocx + ocy * ocy + ocz * ocz - t * t;
    const r2 = r * r;
    if (d2 > r2) return -1;
    const th = Math.sqrt(r2 - d2);
    const t0 = t - th;
    return t0 > 0.05 ? t0 : (t + th > 0.05 ? t + th : -1);
  }

  /* ---------- 레이-OBB(건물) ---------- */
  const cosYawCache = new Map();
  function rayOBB(ox, oy, oz, dx, dy, dz, b) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const px = ox - b.x, pz = oz - b.z;
    const lox = c * px - s * pz, loz = s * px + c * pz, loy = oy;
    const ldx = c * dx - s * dz, ldz = s * dx + c * dz, ldy = dy;
    const minX = -b.w / 2, maxX = b.w / 2, minY = b.baseY, maxY = b.baseY + b.h, minZ = -b.d / 2, maxZ = b.d / 2;
    let tmin = 0, tmax = 1e9, axis = -1, sign = 0;
    // X
    for (let a = 0; a < 3; a++) {
      const o = a === 0 ? lox : a === 1 ? loy : loz;
      const d = a === 0 ? ldx : a === 1 ? ldy : ldz;
      const mn = a === 0 ? minX : a === 1 ? minY : minZ;
      const mx = a === 0 ? maxX : a === 1 ? maxY : maxZ;
      if (Math.abs(d) < 1e-8) { if (o < mn || o > mx) return null; continue; }
      let t1 = (mn - o) / d, t2 = (mx - o) / d;
      let sg = -1;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; sg = 1; }
      if (t1 > tmin) { tmin = t1; axis = a; sign = sg; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    if (tmin <= 0.05 || axis < 0) return null;
    // 로컬 법선 → 월드
    let nx = 0, ny = 0, nz = 0, lx = 0, lz = 0;
    if (axis === 0) { lx = sign; }
    else if (axis === 1) { ny = sign; }
    else { lz = sign; }
    nx = c * lx + s * lz; nz = -s * lx + c * lz;
    return { t: tmin, nx, ny, nz };
  }

  /* ---------- 레이 vs 지형/수면 (마치 + 이분 정밀화) ---------- */
  function rayTerrain(ox, oy, oz, dx, dy, dz, maxDist) {
    let prevT = 0, prevAbove = oy - groundInfo(ox, oz).y > 0;
    // 시작점이 이미 땅 아래면 즉시 반환
    let t = 0;
    const stepNear = 1.2, stepFar = 2.6;
    while (t < maxDist) {
      t = Math.min(maxDist, t + (t < 50 ? stepNear : stepFar));
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      const gi = groundInfo(x, z);
      const gy = gi.water ? waterY : gi.y;
      const above = y > gy;
      if (prevAbove && !above) {
        // 이분 정밀화
        let a = prevT, b = t;
        for (let k = 0; k < 7; k++) {
          const mid = (a + b) * 0.5;
          const mx = ox + dx * mid, my = oy + dy * mid, mz = oz + dz * mid;
          const mgi = groundInfo(mx, mz);
          const mgy = mgi.water ? waterY : mgi.y;
          if (my > mgy) a = mid; else b = mid;
        }
        const ht = (a + b) * 0.5;
        const hx = ox + dx * ht, hy = oy + dy * ht, hz = oz + dz * ht;
        const hgi = groundInfo(hx, hz);
        // 법선 (경사면 고려)
        let nx = 0, ny = 1, nz = 0;
        if (!hgi.water) {
          const e = 0.6;
          const hL = groundInfo(hx - e, hz).y, hR = groundInfo(hx + e, hz).y;
          const hD = groundInfo(hx, hz - e).y, hU = groundInfo(hx, hz + e).y;
          nx = (hL - hR) / (2 * e); nz = (hD - hU) / (2 * e); ny = 1;
          const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        }
        return { t: ht, nx, ny, nz, x: hx, y: hy, z: hz, water: !!hgi.water };
      }
      prevAbove = above; prevT = t;
      if (t >= maxDist) break;
    }
    return null;
  }

  /* ---------- 레이 vs 차량 (근사 구) ---------- */
  function rayVehicles(ox, oy, oz, dx, dy, dz, maxDist) {
    const traffic = world.roads?.traffic;
    const cars = traffic?.getPositions ? traffic.getPositions() : [];
    const extras = extraVehicles ? (extraVehicles() || []) : [];
    if (!cars.length && !extras.length) return null;
    let best = null;
    const test = (c, isExtra) => {
      const r = 1.05 + (c.len || 4.2) * 0.22;
      const cx = c.x, cy = c.y + 0.75, cz = c.z;
      const ocx = cx - ox, ocy = cy - oy, ocz = cz - oz;
      const proj = ocx * dx + ocy * dy + ocz * dz;
      if (proj < 0.1 || proj > maxDist + r) return;
      const t = raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r);
      if (t > 0 && t < maxDist && (!best || t < best.t)) {
        best = { t, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t, nx: -dx * 0.6, ny: 0.5, nz: -dz * 0.6, car: c, summoned: isExtra };
      }
    };
    for (let i = 0; i < cars.length; i++) test(cars[i], false);
    for (let i = 0; i < extras.length; i++) test(extras[i], true);
    return best;
  }

  /* ---------- 레이 vs NPC (부위별 구) ---------- */
  function rayNpcs(ox, oy, oz, dx, dy, dz, maxDist) {
    let best = null;
    const list = npcs.npcs;
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (n.state === 'dead' || n.state === 'dying') continue;
      const hk = clamp((n.outfit?.height || 1.75) / 1.705, 0.9, 1.15);
      const bw = n.outfit?.build === 'sturdy' ? 1.08 : n.outfit?.build === 'slim' ? 0.94 : 1;
      // 1차 거리 제거
      const cx = n.x - ox, cy = (n.y + 1.0 * hk) - oy, cz = n.z - oz;
      const proj = cx * dx + cy * dy + cz * dz;
      if (proj < -1 || proj > maxDist + 2) continue;
      const perp2 = cx * cx + cy * cy + cz * cz - proj * proj;
      if (perp2 > 1.9 * 1.9) continue;
      const spheres = [
        [n.x, n.y + 1.62 * hk, n.z, 0.155 * hk, 'head'],
        [n.x, n.y + 1.2 * hk, n.z, 0.3 * bw * hk, 'body'],
        [n.x, n.y + 0.84 * hk, n.z, 0.29 * bw * hk, 'body'],
        [n.x, n.y + 0.44 * hk, n.z, 0.23 * bw * hk, 'leg'],
      ];
      for (let k = 0; k < spheres.length; k++) {
        const sp = spheres[k];
        const t = raySphere(ox, oy, oz, dx, dy, dz, sp[0], sp[1], sp[2], sp[3]);
        if (t > 0 && t < maxDist && (!best || t < best.t)) {
          const hx = ox + dx * t, hy = oy + dy * t, hz = oz + dz * t;
          best = {
            t, npc: n, idx: n.idx, part: sp[4],
            x: hx, y: hy, z: hz,
            nx: (hx - sp[0]) / sp[3], ny: (hy - sp[1]) / sp[3], nz: (hz - sp[2]) / sp[3],
          };
        }
      }
    }
    return best;
  }

  /* ---------- 통합 레이캐스트 ---------- */
  function traceRay(origin, dir, maxDist) {
    const ox = origin.x, oy = origin.y, oz = origin.z, dx = dir.x, dy = dir.y, dz = dir.z;
    let best = null;
    const npcHit = rayNpcs(ox, oy, oz, dx, dy, dz, maxDist);
    if (npcHit) best = { ...npcHit, kind: 'npc' };
    // 건물 OBB (전체 순회 + 구형 바운딩 컬 아웃)
    const buildings = world.buildings || [];
    let limit = best ? best.t : maxDist;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const rad = Math.hypot(b.w, b.d) * 0.5 + 1;
      const cx = b.x - ox, cy = b.cy - oy, cz = b.z - oz;
      const proj = cx * dx + cy * dy + cz * dz;
      if (proj < -rad || proj > limit + rad) continue;
      const perp2 = cx * cx + cy * cy + cz * cz - proj * proj;
      if (perp2 > rad * rad) continue;
      const h = rayOBB(ox, oy, oz, dx, dy, dz, b);
      if (h && h.t < limit) {
        best = { kind: 'building', t: h.t, x: ox + dx * h.t, y: oy + dy * h.t, z: oz + dz * h.t, nx: h.nx, ny: h.ny, nz: h.nz };
        limit = h.t;
      }
    }
    const carHit = rayVehicles(ox, oy, oz, dx, dy, dz, limit);
    if (carHit && carHit.t < limit) { best = { ...carHit, kind: 'car' }; limit = carHit.t; }
    const terrHit = rayTerrain(ox, oy, oz, dx, dy, dz, limit);
    if (terrHit && terrHit.t < limit) { best = { ...terrHit, kind: terrHit.water ? 'water' : 'ground' }; }
    return best;
  }

  /* ---------- 폭발 처리 ---------- */
  function explosionAt(pos, def, opts2 = {}) {
    const radius = opts2.radius ?? def.explosionRadius ?? 5;
    stats.explosions++;
    effects.spawnExplosion(pos, radius);
    sfx?.explosion();
    if (def.firework || def.id === 'flare-gun') effects.spawnFireworkBurst(tmpV.copy(pos).setY(pos.y + 1.2), Math.max(3.5, radius));
    // 반경 내 NPC 넉백·사망
    const list = npcs.npcs;
    let anyKill = false, anyHit = false;
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (n.state === 'dead' || n.state === 'dying') continue;
      const dx = n.x - pos.x, dz = n.z - pos.z;
      const dy = (n.y + 0.9) - pos.y;
      const dist = Math.sqrt(dx * dx + dz * dz + dy * dy * 0.55);
      if (dist > radius) continue;
      const fall = 1 - dist / radius;
      const dmg = Math.max(12, def.damage * (0.28 + fall * 0.85));
      const inv = 1 / Math.max(0.3, dist);
      const dir = { x: dx * inv, z: dz * inv };
      const res = npcs.hitNpc(n, { damage: dmg, part: 'body', dir, explosive: true });
      if (res.hit && !res.already) {
        anyHit = true;
        const bp = tmpV2.set(n.x, n.y + 1.05, n.z);
        effects.spawnBlood(bp, tmpV2.set(dir.x, 0.35, dir.z), 7, 1.25);
        if (res.killed) {
          anyKill = true;
          const dgx = n.x + dir.x * 0.9, dgz = n.z + dir.z * 0.9;
          effects.spawnBloodDecal(dgx, 0, dgz, 1.7, groundAt(dgx, dgz));
        }
      }
    }
    if (anyHit) {
      hitCb?.({ kill: anyKill, head: false, count: 1, explosive: true });
      if (anyKill) { stats.kills++; sfx?.hitMarker(true); }
      stats.hits++;
    }
  }

  /* ---------- 투사체 (로켓·유탄·폭죽·호밍) ---------- */
  function spawnProjectile({ def, origin, dir, start }) {
    const speed = def.id === 'rpg' ? 95 : def.id === 'homing-launcher' ? 105 : def.id === 'firework-launcher' ? 85 : def.id === 'grenade-launcher' ? 76 : def.id === 'compact-grenade-launcher' ? 76 : def.id === 'flare-gun' ? 60 : 80;
    projectiles.push({
      def, pos: start.clone(), dir: dir.clone().normalize(), speed,
      traveled: 0, maxDist: Math.max(60, def.range || 150), smokeT: 0, gravity: def.cat === 'heavy' && def.id !== 'homing-launcher' && def.id !== 'rpg' ? 3.2 : 1.4,
      homing: def.id === 'homing-launcher',
    });
  }

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      // 호밍: 전방 부채꼴 내 가장 가까운 NPC로 유도
      if (p.homing) {
        let target = null, bd = 70 * 70;
        for (const n of npcs.npcs) {
          if (n.state === 'dead' || n.state === 'dying') continue;
          const dx = n.x - p.pos.x, dy = (n.y + 1.0) - p.pos.y, dz = n.z - p.pos.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > bd) continue;
          const dot = (dx * p.dir.x + dy * p.dir.y + dz * p.dir.z) / Math.sqrt(d2);
          if (dot < 0.35) continue;
          bd = d2; target = n;
        }
        if (target) {
          tmpV.set(target.x - p.pos.x, (target.y + 1.0) - p.pos.y, target.z - p.pos.z).normalize();
          p.dir.lerp(tmpV, Math.min(1, dt * 2.6)).normalize();
        }
      }
      if (p.gravity) p.dir.y -= p.gravity * dt * 0.06;
      p.dir.normalize();
      const step = p.speed * dt;
      const hit = traceRay(p.pos, p.dir, step + 0.2);
      p.smokeT -= dt;
      if (p.smokeT <= 0) {
        p.smokeT = 0.035;
        effects.spawnSmoke(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5) * 0.3, 0.2 + Math.random() * 0.2, (Math.random() - 0.5) * 0.3, 0.75 + Math.random() * 0.4, 0.16, 0.85, 0.38, p.homing ? 0xb8c8da : 0xb0aca4);
        if (p.def.firework || p.def.id === 'flare-gun') effects.spawnSpark(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5) * 1.5, Math.random() * 1.2, (Math.random() - 0.5) * 1.5, 0.35, [1, 0.6, 0.25], 2.5);
        if (p.homing) effects.spawnSpark(p.pos.x, p.pos.y, p.pos.z, -p.dir.x * 2 + (Math.random() - 0.5), -p.dir.y * 2 + 0.3, -p.dir.z * 2 + (Math.random() - 0.5), 0.22, [0.5, 0.8, 1], 1);
      }
      if (hit) {
        // 피격 지점에서 폭발
        const pos = tmpV.set(hit.x, hit.y + 0.15, hit.z).clone();
        if (p.def.firework || p.def.id === 'flare-gun') explosionAt(pos, { ...p.def, explosionRadius: p.def.firework ? 2.4 : 1.8, damage: p.def.damage }, { radius: p.def.firework ? 2.4 : 1.8 });
        else explosionAt(pos, p.def);
        if (hit.kind === 'building' || hit.kind === 'ground') { effects.spawnDust(pos, tmpV2.set(hit.nx || 0, 0.6, hit.nz || 0), 1.4); }
        projectiles.splice(i, 1);
        continue;
      }
      p.pos.addScaledVector(p.dir, step);
      p.traveled += step;
      if (p.traveled >= p.maxDist) {
        const pos = p.pos.clone();
        if (p.def.firework || p.def.id === 'flare-gun') explosionAt(pos, { ...p.def, explosionRadius: 2.4, damage: p.def.damage }, { radius: 2.4 });
        else explosionAt(pos, p.def);
        projectiles.splice(i, 1);
      }
    }
  }

  /* ---------- 발사 1회 처리 ---------- */
  function fireShot({ def, built, origin, dir, pellets = 1, scoped = false }) {
    stats.shots++;
    // 조준 레이: 카메라 중앙 → 플레이어 위치 근처에서 시작
    const camDir = new T.Vector3(); camera.getWorldDirection(camDir);
    const camPos = camera.position;
    const pl = controls.player;
    tmpV.set(pl.x, pl.y + 1.35, pl.z).sub(camPos);
    let t0 = tmpV.dot(camDir);
    if (t0 < 0.6) t0 = 0.6;
    const start = camPos.clone().addScaledVector(camDir, Math.max(0.6, t0 - 0.35));
    const maxDist = def.range || 120;

    // 로켓 계열: 투사체 생성
    if (def.fireMode === 'rocket') {
      spawnProjectile({ def, origin, dir: camDir, start });
      return { points: [] };
    }

    const points = [];
    const isShotgun = def.pelletCount > 1;
    const shots = [];
    const right = new T.Vector3().crossVectors(camDir, new T.Vector3(0, 1, 0)).normalize();
    const upv = new T.Vector3().crossVectors(right, camDir).normalize();
    // 스코프 조준 중에는 정확 탄도(스프레드 0) — 산탄은 약간의 퍼짐만 유지
    const spread = scoped ? (isShotgun ? 0.02 : 0) : (isShotgun ? 0.038 : (def.fireMode === 'auto' ? 0.008 + def.recoil * 0.01 : 0.003));
    let anyHit = false, anyKill = false, anyHead = false, anyStun = false;
    let decalDone = false;

    for (let p = 0; p < pellets; p++) {
      const d = camDir.clone();
      if (spread > 0) {
        d.addScaledVector(right, (Math.random() - 0.5) * 2 * spread).addScaledVector(upv, (Math.random() - 0.5) * 2 * spread).normalize();
      }
      const hit = traceRay(start, d, maxDist);
      if (!hit) {
        points.push(start.clone().addScaledVector(d, maxDist));
        continue;
      }
      const hp = tmpV3.set(hit.x, hit.y, hit.z);
      points.push(hp.clone());
      const dir2 = { x: d.x, z: d.z };
      if (hit.kind === 'npc') {
        const n = hit.npc;
        if (def.stun) {
          const res = npcs.hitNpc(n, { stun: true, stunTime: 5.2, dir: dir2 });
          if (res.hit && !res.already) {
            anyHit = true; anyStun = true; stats.stunHits++;
            // 전기 스파크·아크 (유혈 없음)
            for (let k = 0; k < 3; k++) {
              tmpV.set(n.x + (Math.random() - 0.5) * 0.3, n.y + 1.15 + (Math.random() - 0.5) * 0.4, n.z + (Math.random() - 0.5) * 0.3);
              effects.spawnArc(hp, tmpV, { color: 0x9fe8ff, life: 0.18 + Math.random() * 0.1, jitter: 0.2 });
            }
            effects.spawnSparks(hp, tmpV.set(0, 0.5, 0), 10, [0.55, 0.85, 1]);
            sfx?.zap();
          }
        } else {
          const mult = hit.part === 'head' ? (def.headMult || 2) : hit.part === 'leg' ? 0.72 : 1;
          const dmg = def.damage * mult;
          const res = npcs.hitNpc(n, { damage: dmg, part: hit.part, dir: dir2 });
          if (res.hit && !res.already) {
            anyHit = true;
            if (res.head) anyHead = true;
            effects.spawnBlood(hp, d, isShotgun ? 4 : 9 + Math.min(14, dmg * 0.14), res.killed ? 1.3 : 1);
            if (res.killed) {
              anyKill = true; stats.kills++;
              const dgx = n.x + d.x * 0.8, dgz = n.z + d.z * 0.8;
              if (!decalDone) { effects.spawnBloodDecal(dgx, 0, dgz, 1.35, groundAt(dgx, dgz)); decalDone = true; }
            } else if (!decalDone && Math.random() < 0.4 && !isShotgun) {
              const dgx = n.x - d.x * 0.4, dgz = n.z - d.z * 0.4;
              effects.spawnBloodDecal(dgx, 0, dgz, 0.7, groundAt(dgx, dgz)); decalDone = true;
            }
            sfx?.hitFlesh();
          }
        }
      } else if (hit.kind === 'building') {
        anyHit = true; stats.wallHits++;
        const nrm = tmpV.set(hit.nx, hit.ny, hit.nz).clone();
        effects.spawnBulletHole(hp, nrm, 0.1 + Math.random() * 0.05);
        effects.spawnSparks(hp, nrm, 8, [1, 0.85, 0.5]);
        effects.spawnSmoke(hp.x, hp.y, hp.z, nrm.x * 0.8, 0.5, nrm.z * 0.8, 0.5, 0.1, 0.5, 0.42, 0xcfc9bc);
        sfx?.hitMetal();
      } else if (hit.kind === 'car') {
        anyHit = true; stats.carHits++;
        const nrm = tmpV.set(hit.nx, hit.ny, hit.nz).normalize().clone();
        effects.spawnSparks(hp, nrm, 12, [1, 0.85, 0.45]);
        effects.spawnSmoke(hp.x, hp.y, hp.z, nrm.x * 0.5, 0.5, nrm.z * 0.5, 0.4, 0.08, 0.35, 0.32, 0xa8a8a8);
        sfx?.hitMetal();
      } else if (hit.kind === 'ground') {
        anyHit = true; stats.groundHits++;
        const nrm = tmpV.set(hit.nx, hit.ny, hit.nz).clone();
        effects.spawnDust(hp, nrm, 1);
        if (!isShotgun && Math.random() < 0.7) effects.spawnBulletHole(hp, nrm, 0.08);
        if (!isShotgun) sfx?.hitFlesh();
      } else if (hit.kind === 'water') {
        anyHit = true; stats.groundHits++;
        for (let k = 0; k < 5; k++) effects.spawnSmoke(hp.x, waterY + 0.1, hp.z, (Math.random() - 0.5) * 0.9, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 0.9, 0.45, 0.1, 0.5, 0.5, 0xd8ecff);
      }
    }
    stats.lastHit = { weapon: def.id, kind: stats.lastHit?.kind, head: anyHead };
    if (anyHit) {
      stats.hits++;
      if (anyHead) stats.headshots++;
      hitCb?.({ kill: anyKill, head: anyHead, count: 1, stun: anyStun });
      sfx?.hitMarker(anyKill, anyHead);
    }
    return { points };
  }

  function update(dt) { updateProjectiles(dt); }

  function getStats() { return { ...stats, activeProjectiles: projectiles.length, npc: npcs.combatStats ? npcs.combatStats() : null }; }
  function clearProjectiles() { projectiles.length = 0; }

  return { fireShot, update, explosionAt, traceRay, getStats, getStatsRaw: () => stats, setHitMarker, clearProjectiles, groundAt };
}

/* =========================================================
   landing/obstacles.js — 산(지형 봉우리)과 건물의 충돌 형상
   world.js(3D 렌더링)와 physics.js(충돌 판정)가 같은 데이터를 쓰도록
   공항 데이터에서 한 번만 만들어 내보냅니다.
   좌표: 월드 (x=동, z=북, y=고도 m). 상자는 회전각 angle(라디안).

   - peaks   : 원뿔 지형 { x, z, radius, height, kind }  (정상 높이 = height)
   - boxes   : 건물 { id, name, x, z, w, d, y0, y1, angle }  (축 정렬 아님 · OBB)
   - city    : 멀리 그리는 도시 건물 (boxes 에도 들어갑니다)
   ========================================================= */
import { makeFrame } from './layout.js?v=20261203r4';
import { airportStyle, runwayEnds } from './data.js?v=20261203r4';

const D = Math.PI / 180;

/* 접근 경로를 비워 두는 폭 (중심선 기준, m) — 정상 글라이드패스가 오탐 없이 지나갑니다. */
const APPROACH_TUBE = 260;
/* 문턱 앞 접근 구간 길이 (m) */
const APPROACH_LEN = 13000;
/* 활주로 끝 너머 이륙·복행 구간 길이 (m) */
const DEPART_LEN = 4500;

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function makeRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- 평면 기하 도우미 ---------- */

/** 회전 상자 안쪽 거리 (0 이면 내부) */
export function boxDistance(box, x, z, pad = 0) {
  const c = Math.cos(box.angle || 0), s = Math.sin(box.angle || 0);
  const dx = x - box.x, dz = z - box.z;
  // three.js Y회전과 같은 방향: local u = dx·cos − dz·sin, local v = dx·sin + dz·cos
  const u = dx * c - dz * s;
  const v = dx * s + dz * c;
  const ou = Math.max(0, Math.abs(u) - box.w / 2 - pad);
  const ov = Math.max(0, Math.abs(v) - box.d / 2 - pad);
  return Math.hypot(ou, ov);
}

/** 원뿔 지형의 (x,z)에서의 높이 — 원뿔 표면과 정확히 일치 */
export function peakHeight(peak, x, z) {
  const d = Math.hypot(x - peak.x, z - peak.z);
  if (d >= peak.radius) return 0;
  return peak.height * (1 - d / peak.radius);
}

/** 여러 봉우리 중 가장 높은 지형 높이 */
export function terrainHeightAt(obstacles, x, z) {
  let h = 0;
  for (const p of obstacles?.peaks || []) {
    if (Math.abs(x - p.x) > p.radius || Math.abs(z - p.z) > p.radius) continue;
    const ph = peakHeight(p, x, z);
    if (ph > h) h = ph;
  }
  return h;
}

/**
 * 한 점(x,z,y)이 건물과 닿는지. yTop 은 그 점에서 위로 뻗는 기체 높이(꼬리).
 * 건물 밑면 y0 위, 윗면 y1 아래로 기체가 걸치면 닿은 것으로 봅니다.
 */
export function buildingHitAt(obstacles, x, z, y, yTop = 0, pad = 0) {
  for (const b of obstacles?.boxes || []) {
    const yBottom = b.y0 ?? 0;
    const yCeil = b.y1 ?? b.h ?? 0;
    if (y > yCeil - 0.05) continue;         // 건물 위를 지나감
    if (y + yTop < yBottom + 0.05) continue; // 건물 아래를 지나감
    if (boxDistance(b, x, z, pad) <= 0) return b;
  }
  return null;
}

/* ---------- 공항 시설 자리 비우기 ---------- */

function facilityBlocked(airport, x, z, radius) {
  for (const r of airport.runways || []) {
    const h = r.hdg[0] * D;
    const dir = { x: Math.sin(h), z: Math.cos(h) };
    const right = { x: Math.cos(h), z: -Math.sin(h) };
    const dx = x - r.center[0], dz = z - r.center[1];
    const u = dx * dir.x + dz * dir.z;
    const v = dx * right.x + dz * right.z;
    if (Math.abs(u) < r.length / 2 + 220 + radius * 0.5 &&
        Math.abs(v) < r.width / 2 + 420 + radius * 0.5) return true;
  }
  for (const t of airport.terminals || []) {
    const box = { x: t.x, z: t.z, w: t.depth, d: t.length, angle: t.angle * D };
    if (boxDistance(box, x, z, radius + 110) <= 0) return true;
  }
  if (airport.tower) {
    if (Math.hypot(x - airport.tower[0], z - airport.tower[1]) < radius + 120) return true;
  }
  return false;
}

/* ---------- 접근·이륙 경로 비우기 ---------- */

function pathBlocked(frames, x, z, radius, top) {
  for (const { end, frame } of frames) {
    const l = frame.toLocal(x, z);
    // 착륙 접근: 문턱 앞 13 km
    const s = -l.z;
    if (s > 0 && s < APPROACH_LEN) {
      const edge = Math.abs(l.x) - radius;
      if (edge < APPROACH_TUBE) {
        const pathY = Math.max(2, 0.052 * s);          // 3° 글라이드패스
        if (top > pathY - 25) return true;
      }
    }
    // 이륙·복행: 활주로 끝 너머
    const s2 = l.z - end.length;
    if (s2 > 0 && s2 < DEPART_LEN) {
      const edge = Math.abs(l.x) - radius;
      if (edge < APPROACH_TUBE) {
        const pathY = Math.max(2, 0.075 * s2);          // 이륙 상승각
        if (top > pathY - 25) return true;
      }
    }
  }
  return false;
}

/* ---------- 건물 (실제 그리는 것과 같은 값) ---------- */

function terminalBoxes(airport) {
  return (airport.terminals || []).map((t, i) => {
    const h = t.height || 22;
    // world.js 의 반원통 지붕(높이 26m 이상 터미널)까지 실루엣에 포함합니다.
    const barrel = h >= 26 ? Math.min(12, t.depth * 0.42 * 0.3) : 0;
    return {
      id: `terminal:${i}`, kind: 'terminal', name: t.name,
      x: t.x, z: t.z, w: t.depth, d: t.length,
      y0: 0, y1: h + barrel + 1, bodyH: h, angle: t.angle * D
    };
  });
}

function towerBox(airport) {
  if (!airport.tower) return null;
  // world.js 와 같은 두 덩어리: 넓은 기단(r16·18m) + 가는 샤프트·캐빈(r11·76m)
  return [
    {
      id: 'tower-base', kind: 'tower', name: '관제탑',
      shape: 'cylinder', x: airport.tower[0], z: airport.tower[1],
      w: 32, d: 32, y0: 0, y1: 18, angle: 0
    },
    {
      id: 'tower', kind: 'tower', name: '관제탑',
      shape: 'cylinder', x: airport.tower[0], z: airport.tower[1],
      w: 22, d: 22, y0: 18, y1: 76, angle: 0
    }
  ];
}

function hangarBoxes(airport, frames) {
  const t = airport.terminals?.[0];
  if (!t) return [];
  // 터미널 옆 네 방향 중 활주로·접근 경로를 침범하지 않는 자리를 골라 격납고를 놓습니다.
  const spots = [
    { x: t.x + (t.depth / 2 + 170), z: t.z - (t.length / 2 + 150), a: t.angle },
    { x: t.x - (t.depth / 2 + 170), z: t.z + (t.length / 2 + 150), a: t.angle + 90 },
    { x: t.x - (t.depth / 2 + 170), z: t.z - (t.length / 2 + 150), a: t.angle },
    { x: t.x + (t.depth / 2 + 170), z: t.z + (t.length / 2 + 150), a: t.angle + 90 },
    { x: t.x + (t.depth / 2 + 340), z: t.z - (t.length / 2 + 320), a: t.angle },
    { x: t.x - (t.depth / 2 + 340), z: t.z + (t.length / 2 + 320), a: t.angle + 90 },
    { x: t.x - (t.depth / 2 + 340), z: t.z - (t.length / 2 + 320), a: t.angle },
    { x: t.x + (t.depth / 2 + 340), z: t.z + (t.length / 2 + 320), a: t.angle + 90 }
  ];
  const out = [];
  for (let i = 0; i < 2; i++) {
    const spot = spots.slice(i).find(s => !facilityBlocked(airport, s.x, s.z, 66) &&
      !(frames && pathBlocked(frames, s.x, s.z, 66, 28))) || spots[i];
    out.push({
      id: `hangar:${i}`, kind: 'hangar', name: '격납고',
      x: spot.x, z: spot.z,
      w: 110, d: 90, y0: 0, y1: 28 + 55, bodyH: 28, angle: spot.a * D
    });
  }
  return out;
}

function cargoBoxes(airport, runwayEnd) {
  const list = airport.terminals || [];
  if (!list.length) return [];
  let far = list[0], farD = -1;
  // world.js 와 같이 '지금 착륙 방향 활주로 중심'에서 가장 먼 여객터미널 옆에 둡니다.
  const cx = runwayEnd.center[0], cz = runwayEnd.center[1];
  for (const t of list) {
    const d = Math.hypot(t.x - cx, t.z - cz);
    if (d > farD) { farD = d; far = t; }
  }
  const a = far.angle * D;
  const n = { x: Math.cos(a), z: -Math.sin(a) };   // 터미널 긴 축의 수직
  const toRun = { x: cx - far.x, z: cz - far.z };
  const outSign = (n.x * toRun.x + n.z * toRun.z) >= 0 ? -1 : 1;
  const baseX = far.x + n.x * outSign * (far.depth / 2 + 165);
  const baseZ = far.z + n.z * outSign * (far.depth / 2 + 165);
  const ldx = Math.sin(a), ldz = Math.cos(a);
  const boxes = [];
  for (let i = 0; i < 2; i++) {
    const off = (i ? 1 : -1) * Math.min(far.length * 0.34, 300);
    boxes.push({
      id: `cargo:${i}`, kind: 'cargo', name: '화물청사',
      x: baseX + ldx * off, z: baseZ + ldz * off,
      w: 120, d: 190, y0: 0, y1: 20, angle: a
    });
  }
  return boxes;
}

function fireBox(airport) {
  if (!airport.tower) return [];
  const r = airport.runways?.[0];
  const hd = (r ? r.hdg[0] : 0) * D;
  return [{
    id: 'fire-station', kind: 'fire', name: '소방서',
    x: airport.tower[0] + 62, z: airport.tower[1] + 46,
    w: 64, d: 34, y0: 0, y1: 11, angle: hd
  }];
}

function tankBoxes(airport, frames) {
  const t = airport.terminals?.[0];
  if (!t) return [];
  const out = [];
  for (let i = 0; i < 3; i++) {
    const x = t.x + t.depth / 2 + 260 + i * 45, z = t.z - 500;
    // 활주로·접근 경로 위에 걸리는 탱크는 그리지도, 충돌시키지도 않습니다.
    if (facilityBlocked(airport, x, z, 20)) continue;
    if (frames && pathBlocked(frames, x, z, 18, 20)) continue;
    out.push({
      id: `fuel-tank:${i}`, kind: 'tank', name: '연료 탱크',
      shape: 'cylinder', radius: 16,
      x, z,
      w: 32, d: 32, y0: 0, y1: 20, angle: 0
    });
  }
  return out;
}

/** 스카이브리지(탑승동 연결 통로) — world.js 와 같은 규칙으로 가장 가까운 두 허브를 잇습니다. */
function skybridgeBox(airport) {
  const hub = (airport.terminals || []).filter(t => /터미널|콘코스|Terminal|concourse/i.test(t.name));
  let pair = null, best = Infinity;
  for (let i = 0; i < hub.length; i++) {
    for (let j = i + 1; j < hub.length; j++) {
      const d = Math.hypot(hub[i].x - hub[j].x, hub[i].z - hub[j].z);
      if (d < 1500 && d < best) { best = d; pair = [hub[i], hub[j]]; }
    }
  }
  if (!pair) return null;
  const [a, b] = pair;
  const dx = b.x - a.x, dz = b.z - a.z;
  const len = Math.max(80, Math.hypot(dx, dz) - (a.depth + b.depth) * 0.4);
  const y = Math.min(a.height || 24, b.height || 24) * 0.55;
  return {
    id: 'skybridge', kind: 'skybridge', name: '스카이브리지',
    x: (a.x + b.x) / 2, z: (a.z + b.z) / 2,
    w: 13, d: len, y0: y - 3.9, y1: y + 4.3, angle: Math.atan2(dx, dz),
    from: a.name, to: b.name, span: best
  };
}

/* ---------- 멀리 보이는 지형·도시 ---------- */

const SCENERY = {
  city: { city: 55 },
  bay: { city: 20, hills: 14 },
  coastal: { city: 10, hills: 20 },
  country: { hills: 20 },
  island: { volcano: 1 },
  tropical: { city: 40 }
};

function makePeaks(theme, rand, frames, airport) {
  const rc = airport.runways?.[0]?.center || [0, 0];
  const peaks = [];
  const plan = SCENERY[theme] || SCENERY.city;

  if (plan.hills) {
    let placed = 0;
    for (let attempt = 0; attempt < plan.hills * 90 && placed < plan.hills; attempt++) {
      const ang = rand() * Math.PI * 2;
      const dist = 4200 + rand() * 5600;
      const radius = 620 + rand() * 700;
      const height = 260 + rand() * 360;
      const x = rc[0] + Math.cos(ang) * dist;
      const z = rc[1] + Math.sin(ang) * dist;
      if (facilityBlocked(airport, x, z, radius)) continue;
      if (pathBlocked(frames, x, z, radius, height)) continue;
      let near = false;
      for (const p of peaks) {
        if (Math.hypot(p.x - x, p.z - z) < (p.radius + radius) * 0.55) { near = true; break; }
      }
      if (near) continue;
      peaks.push({ id: `hill:${placed}`, kind: 'hill', x, z, radius, height });
      placed++;
    }
  }

  if (plan.volcano) {
    let made = false;
    for (const radius of [2300, 1900, 1500]) {
      const height = radius * 0.65;
      for (let k = 0; k < 24 && !made; k++) {
        const ang = (k / 24) * Math.PI * 2 + 0.35;
        const dist = 8200;
        const x = rc[0] + Math.cos(ang) * dist;
        const z = rc[1] + Math.sin(ang) * dist;
        if (facilityBlocked(airport, x, z, radius)) continue;
        if (pathBlocked(frames, x, z, radius, height)) continue;
        peaks.push({ id: 'volcano', kind: 'volcano', x, z, radius, height, snow: true });
        made = true;
      }
      if (made) break;
    }
  }
  return peaks;
}

function makeCityBlocks(theme, rand, frames, airport) {
  const plan = SCENERY[theme] || SCENERY.city;
  const n = plan.city || 0;
  const rc = airport.runways?.[0]?.center || [0, 0];
  const blocks = [];
  let placed = 0;
  for (let attempt = 0; attempt < n * 40 && placed < n; attempt++) {
    const ang = rand() * Math.PI * 2;
    const dist = 2600 + rand() * 4300;
    const w = 40 + rand() * 60;
    const d = w * (0.7 + rand() * 0.6);
    const h = 30 + rand() * 145;
    const x = rc[0] + Math.cos(ang) * dist;
    const z = rc[1] + Math.sin(ang) * dist;
    const radius = Math.hypot(w, d) / 2;
    if (facilityBlocked(airport, x, z, radius)) continue;
    if (pathBlocked(frames, x, z, radius, h)) continue;
    let near = false;
    for (const b of blocks) {
      if (Math.hypot(b.x - x, b.z - z) < (Math.max(b.w, b.d) + Math.max(w, d)) * 0.55) { near = true; break; }
    }
    if (near) continue;
    blocks.push({
      id: `city:${placed}`, kind: 'city', name: '도시 건물',
      x, z, w, d, y0: 0, y1: h, angle: 0, height: h
    });
    placed++;
  }
  return blocks;
}

/* ---------- 공개 ---------- */

/**
 * 공항 하나의 지형·건물 충돌 형상을 만듭니다.
 * @param {object} airport airports-data 의 공항
 * @param {object} runwayEnd data.js runwayEnds 의 착륙 방향
 */
export function buildObstacles(airport, runwayEnd) {
  const style = airportStyle(airport.id);
  const theme = style.theme;
  const rand = makeRand(hashSeed(`${airport.id}|${theme}|obs`));
  const frames = runwayEnds(airport).map(end => ({ end, frame: makeFrame(end) }));

  const peaks = makePeaks(theme, rand, frames, airport);
  const city = makeCityBlocks(theme, rand, frames, airport);
  const boxes = [
    ...terminalBoxes(airport),
    ...hangarBoxes(airport, frames),
    ...cargoBoxes(airport, runwayEnd),
    ...fireBox(airport),
    ...tankBoxes(airport, frames),
    ...city
  ];
  const bridge = skybridgeBox(airport);
  const tower = towerBox(airport);
  if (tower) boxes.push(...tower);
  if (bridge) boxes.push(bridge);

  return {
    airport: airport.id,
    theme,
    peaks,
    boxes,
    city,
    runwayEnd,
    terrainHeightAt: (x, z) => terrainHeightAt({ peaks }, x, z)
  };
}

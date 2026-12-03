/* =========================================================
   landing/terrain.js — 공항 주변 실제 지형 (바다·강·산)
   terrain-data.js 의 마스크(26km 상자, 1=물)를 풀어
   world.js(그리기)와 obstacles.js(충돌·배치)가 함께 씁니다.
   좌표: 월드 (x=동, z=북, m) — 공항 기준점이 원점입니다.
   ========================================================= */
import { TERRAIN_MASKS, TERRAIN_GRID, TERRAIN_BOX_HALF, TERRAIN_HILLS } from './terrain-data.js?v=20261204r1';

const GRID = TERRAIN_GRID;
const HALF = TERRAIN_BOX_HALF;
export { TERRAIN_HILLS };

const cache = new Map();

function decodeMask(b64) {
  const water = new Uint8Array(GRID * GRID);
  if (!b64) return water;
  const bin = typeof atob === 'function'
    ? atob(b64)
    : Buffer.from(b64, 'base64').toString('binary');
  const n = Math.min(bin.length, (GRID * GRID) / 8);
  for (let i = 0; i < n; i++) {
    const v = bin.charCodeAt(i);
    const base = i * 8;
    water[base] = (v >> 7) & 1;
    water[base + 1] = (v >> 6) & 1;
    water[base + 2] = (v >> 5) & 1;
    water[base + 3] = (v >> 4) & 1;
    water[base + 4] = (v >> 3) & 1;
    water[base + 5] = (v >> 2) & 1;
    water[base + 6] = (v >> 1) & 1;
    water[base + 7] = v & 1;
  }
  return water;
}

/* ---------- 공항 시설 자리(활주로·터미널)는 반드시 땅 ============== */

function footprintPoints(airport) {
  const pts = [];
  const push = (x, z) => pts.push([x, z]);
  for (const r of airport.runways || []) {
    const h = (r.hdg?.[0] ?? 0) * Math.PI / 180;
    const dx = Math.sin(h), dz = Math.cos(h);
    const px = Math.cos(h), pz = -Math.sin(h);
    const hl = r.length / 2 + 420, hw = r.width / 2 + 380;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      push(r.center[0] + dx * hl * a + px * hw * b, r.center[1] + dz * hl * a + pz * hw * b);
    }
  }
  for (const t of airport.terminals || []) {
    const a = (t.angle || 0) * Math.PI / 180;
    const c = Math.cos(a), s = Math.sin(a);
    // world.js 와 같은 회전 규칙 (local u=길이, v=깊이)
    for (const u of [-1, 1]) for (const v of [-1, 1]) {
      const lu = u * (t.length / 2 + 160), lv = v * (t.depth / 2 + 160);
      push(t.x + lu * s + lv * c, t.z + lu * c - lv * s);
    }
  }
  if (airport.tower) push(airport.tower[0], airport.tower[1]);
  return pts;
}

/** 단조 사슬 볼록 껍질 */
function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}

function insidePoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
  }
  return inside;
}

/**
 * 공항 하나의 지형.
 *  · water[row*GRID+col] — 1 이면 물 (행 0 = 북쪽)
 *  · isWater(x,z)       — 월드 좌표가 물인지 (공항 시설 자리는 항상 땅)
 *  · isFacility(x,z)    — 활주로·터미널을 감싸는 구역 (밭·나무·건물 배치 제외)
 *  · hills              — 산·구릉 [{id,x,z,radius,height,kind,name}]
 */
export function getTerrain(airport) {
  const id = airport?.id || '';
  if (cache.has(id)) return cache.get(id);
  const water = decodeMask(TERRAIN_MASKS[id]);
  let hull = [];
  try { hull = convexHull(footprintPoints(airport || {})); } catch (e) { hull = []; }

  // 시설 구역 안의 물은 메웁니다 (활주로 아래에 바다가 비치지 않도록).
  if (hull.length >= 3) {
    for (let row = 0; row < GRID; row++) {
      const z = HALF - (row + 0.5) * (2 * HALF / GRID);
      for (let col = 0; col < GRID; col++) {
        const idx = row * GRID + col;
        if (!water[idx]) continue;
        const x = -HALF + (col + 0.5) * (2 * HALF / GRID);
        if (insidePoly(hull, x, z)) water[idx] = 0;
      }
    }
  }

  const hills = (TERRAIN_HILLS[id] || []).map((h, i) => ({
    id: `hill:${id}:${i}`, kind: h[4] || 'hill', name: h[5] || '',
    x: h[0], z: h[1], radius: h[2], height: h[3],
    snow: h[4] === 'volcano'
  }));

  const cellOf = (x, z) => {
    const col = Math.floor((0.5 + x / (2 * HALF)) * GRID);
    const row = Math.floor((0.5 - z / (2 * HALF)) * GRID);
    if (col < 0 || col >= GRID || row < 0 || row >= GRID) return -1;
    return row * GRID + col;
  };

  const terrain = {
    id, grid: GRID, half: HALF, water, hills,
    cellOf,
    at(x, z) {
      const i = cellOf(x, z);
      return i < 0 ? 0 : water[i];
    },
    isFacility(x, z) {
      return hull.length >= 3 && insidePoly(hull, x, z);
    },
    isWater(x, z) {
      if (terrain.isFacility(x, z)) return false;
      return terrain.at(x, z) === 1;
    },
    /** 물이 가장 가까운 거리(셀 단위 대략) — 밭·나무 가장자리 판정용 */
    nearWater(x, z, r = 1) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (terrain.at(x + dx * (2 * HALF / GRID), z + dz * (2 * HALF / GRID)) === 1) return true;
        }
      }
      return false;
    }
  };
  cache.set(id, terrain);
  return terrain;
}

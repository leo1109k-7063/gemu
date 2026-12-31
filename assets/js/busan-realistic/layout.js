// 📐 부산 월드 배치 규칙 — 도로 리본·수면·랜드마크 보호구역·건물 상호 겹침을 한 곳에서 정의하고
//    일반 건물 풋프린트를 자동 축소·소폭 재배치·제외하여 겹침 0건과 지면 접지를 보장한다.
//    (roads.js 표본화 · buildings.js 배치 · landmarks.js 랜드마크 지오메트리/장애물 · world.js 수목/스폰이 모두 이 모듈을 공유)
import * as T from '../landing/vendor/three.module.min.js';
import {
  LANE_W, roads, landmarks, terrainHeight, isWater, beachAt, inRiver, parkAt, hash2, clamp,
} from './map.js?v=20261231busan3';

/* ================= 규칙 상수 ================= */
export const LAYOUT_RULES = {
  roadMargin: 1.0,       // 보도 바깥 여유 (건물 벽 ↔ 보도 경계)
  buildingGap: 0.6,      // 건물 ↔ 건물 최소 이격
  waterMargin: 2.0,      // 건물 ↔ 바다·하천·백사장 여유
  landmarkMargin: 3.0,   // 랜드마크 보호구역 기본 여유
  minScale: 0.18,        // 축소 하한 비율
  minW: 3.4, minD: 2.8,  // 축소 후 최소 가로·세로
  relocRadii: [3, 6, 10, 15],          // 축소만으로 불가할 때 시도하는 이동 반경(m)
  relocScales: [0.75, 0.55, 0.4],      // 이동 시 시도하는 축소 비율
  parkExcluded: true,    // OSM 공원 내부에는 건물 제외
};

/* ================= 랜드마크 공용 지오메트리 (landmarks.js와 동일 좌표) ================= */
// ② 엘시티(LCT)는 map.js의 lct 랜드마크(L.x, L.z) 기준 상대 배치 (포디움 +x-2,+z+6 / 타워 3동)
// ③ 마린시티 — 도로(마린시티1로·3로) 침범과 타워 상호 겹침이 없도록 각 동을 미세 조정한 배치
export const MARINE = {
  doosan: [
    { x: 1237, z: -883, w: 30, d: 26, h: 273, ry: 0.25 },
    { x: 1221, z: -825, w: 30, d: 26, h: 293, ry: 0.25 },
    { x: 1241, z: -805, w: 22.4, d: 19.2, h: 206, ry: 0.25 },
    { x: 1251, z: -858, w: 40, d: 24, h: 46, ry: 0.2 }, // 오피스동
  ],
  ipark: [
    { x: 1309, z: -888, w: 34, d: 22, h: 300, ry: -0.35 },
    { x: 1282, z: -885, w: 34, d: 22, h: 284, ry: -0.35 },
    { x: 1296, z: -847, w: 34, d: 22, h: 268, ry: -0.35 },
  ],
  hyatt: { x: 1209, z: -853, w: 30, d: 24, h: 170 },
  iparkYawOffset: -0.6, // 아이파크 곡면 밴드 회전 보정(landmarks.js와 동일)
};

// ④ 영화의전당 — 수영강변대로·수영강 침범을 피해 동쪽으로 이동하고 수평 크기를 압축 지리에 맞춤(구조 0.7 · 광장 0.6)
export const CINEMA = { x: 776, z: -1475, scale: 0.60, plazaScale: 0.52 };

// 벡스코·신세계 센텀 — 도로(해운대로·APEC로·센텀남대로·수영강변대로)와 겹치지 않는 최종 배치
export const BEXCO = {
  hall1: { x: 1017, z: -1360, w: 76.8, d: 51.6, ry: 0.08, scale: 0.6 },
  hall2: { x: 1015, z: -1204, w: 96, d: 72, ry: -0.12 },
  aud: { x: 1071, z: -1269, w: 46, d: 40, ry: 0.1 },
  shinsegae: { x: 827, z: -1393, w: 72.0, d: 56, ry: 0.15, scale: 0.79 },
};

// ⑧ 부산역 — 중앙대로 corridor 서쪽으로 옮기고 광장 폭을 조정(조망축은 남측 60m 폭 56m)
export const STATION = { bodyW: 114, bodyD: 38, plazaW: 96, plazaD: 56, plazaZ: 26, viewW: 60, viewD: 56, viewZ: 86 };

// ⑨ 황령산 송신탑 마스트 3기 (위치 고정)
export const HWANGNYEONG_MASTS = [[-580, -917, 96], [-556, -951, 86], [-598, -890, 48]];

// 부산항 STS 크레인 5기 (부산항대교 corridor를 피해 2호기 남서로 3m 조정)
export const PORT_CRANES = [[-1220, 1180], [-1123, 1147], [-1010, 1120], [-900, 1094], [-1430, 1215]];

// 부산타워 — 용두산 정상 광장/타워
export const BUSANTOWER = { plazaR: 27, towerR: 9 };

/* ================= 도로 리본 표본화 (three CatmullRom centripetal) ================= */
export function sampleRoadRibbon(def) {
  // Source vertices are already dense; linear interpolation avoids spline overshoot at sharp OSM corners.
  const pts = def.points; const sp = [];
  for (let i=0;i<pts.length-1;i++) {
    const a=pts[i], b=pts[i+1], l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if (l<0.05) continue;
    const n=Math.max(1,Math.ceil(l/5));
    for(let k=0;k<n;k++) sp.push({x:a[0]+(b[0]-a[0])*k/n,z:a[1]+(b[1]-a[1])*k/n});
  }
  const end=pts[pts.length-1]; sp.push({x:end[0],z:end[1]});
  const samples=[];let dist=0;
  for(let i=0;i<sp.length;i++){
    if(i)dist+=Math.hypot(sp[i].x-sp[i-1].x,sp[i].z-sp[i-1].z);
    const a=sp[Math.max(0,i-1)], b=sp[Math.min(sp.length-1,i+1)];
    let tx=b.x-a.x,tz=b.z-a.z;const l=Math.hypot(tx,tz)||1;tx/=l;tz/=l;
    samples.push({x:sp[i].x,z:sp[i].z,tx,tz,nx:-tz,nz:tx,dist});
  }
  const medianW = def.median ? 2.0 : 0;
  const width = def.lanes * (def.laneW || LANE_W) + medianW;
  return { def, samples, length: dist, hw: width / 2, width, medianW, sw: def.sidewalk || 0 };
}

let _ribbons = null;
export function roadRibbons() {
  if (!_ribbons) _ribbons = roads.map(sampleRoadRibbon);
  return _ribbons;
}

let _corridorCache = new Map();
export function roadCorridorSegs(margin) {
  if (_corridorCache.has(margin)) return _corridorCache.get(margin);
  const segs = [];
  for (const r of roadRibbons()) {
    const rad = r.hw + r.sw + margin + 0.8;
    for (let i = 0; i < r.samples.length - 1; i++) {
      const a = r.samples[i], b = r.samples[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1e-6;
      const ux = dx / len, uz = dz / len;
      const O = { cx: (a.x + b.x) / 2, cz: (a.z + b.z) / 2, hw: len / 2 + 0.4, hd: rad, ux, uz, vx: -uz, vz: ux };
      segs.push({ O, bb: obbBBox(O), id: r.def.id, name: r.def.name });
    }
  }
  _corridorCache.set(margin, segs);
  return segs;
}

/* 도로 리본 y 오프셋 — 겹치는 도로 리본끼리 z-fighting이 나지 않도록 겹침 인접 그래프에 레이어를 배정 */
export function assignRoadLayers(roadsList) {
  const pad = 1; // 여유
  const reachOf = (r) => r.lanes * LANE_W / 2 + (r.median ? 1 : 0) + (r.sidewalk || 0) + 30;
  const bboxOf = (r) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of r.points) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const rch = reachOf(r);
    return [x0 - rch, x1 + rch, z0 - rch, z1 + rch];
  };
  const boxes = roadsList.map(bboxOf);
  const layers = new Array(roadsList.length).fill(0);
  for (let i = 0; i < roadsList.length; i++) {
    if (roadsList[i].kind === 'bridge') continue; // 교량은 deckY로 분리
    const used = new Set();
    for (let j = 0; j < i; j++) {
      if (roadsList[j].kind === 'bridge') continue;
      const A = boxes[i], B = boxes[j];
      if (A[0] <= B[1] + pad && A[1] >= B[0] - pad && A[2] <= B[3] + pad && A[3] >= B[2] - pad) used.add(layers[j]);
    }
    let l = 0; while (used.has(l) && l < 31) l++;
    layers[i] = l;
    roadsList[i].yBias = l;
  }
  return 0.012; // 레이어당 높이 간격(m) — 32단계 × 1.2cm = 최대 0.37m
}

/* ================= OBB / 수면 판정 도우미 ================= */
export function obb(cx, cz, w, d, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { cx, cz, hw: w / 2, hd: d / 2, ux: c, uz: -s, vx: s, vz: c };
}
export function satDepth(A, B, gap = 0) {
  const dx = B.cx - A.cx, dz = B.cz - A.cz;
  let minPen = Infinity;
  for (const [ax, az] of [[A.ux, A.uz], [A.vx, A.vz], [B.ux, B.uz], [B.vx, B.vz]]) {
    const rA = A.hw * Math.abs(A.ux * ax + A.uz * az) + A.hd * Math.abs(A.vx * ax + A.vz * az);
    const rB = B.hw * Math.abs(B.ux * ax + B.uz * az) + B.hd * Math.abs(B.vx * ax + B.vz * az);
    const pen = rA + rB + gap - Math.abs(dx * ax + dz * az);
    if (pen <= 0) return pen;
    if (pen < minPen) minPen = pen;
  }
  return minPen;
}
export function obbBBox(O, pad = 0) {
  const rx = Math.abs(O.ux) * O.hw + Math.abs(O.vx) * O.hd;
  const rz = Math.abs(O.uz) * O.hw + Math.abs(O.vz) * O.hd;
  return [O.cx - rx - pad, O.cx + rx + pad, O.cz - rz - pad, O.cz + rz + pad];
}
export function circleDepth(cx, cz, r, O) {
  const dx = cx - O.cx, dz = cz - O.cz;
  const lx = dx * O.ux + dz * O.uz, lz = dx * O.vx + dz * O.vz;
  const qx = Math.max(-O.hw, Math.min(O.hw, lx)), qz = Math.max(-O.hd, Math.min(O.hd, lz));
  return r - Math.hypot(lx - qx, lz - qz);
}
export function waterAt(x, z) { return isWater(x, z) || !!beachAt(x, z); }

class Grid {
  constructor(cell) { this.cell = cell; this.m = new Map(); }
  add(item, x0, x1, z0, z1) {
    for (let gx = Math.floor(x0 / this.cell); gx <= Math.floor(x1 / this.cell); gx++)
      for (let gz = Math.floor(z0 / this.cell); gz <= Math.floor(z1 / this.cell); gz++) {
        const k = gx + ',' + gz; if (!this.m.has(k)) this.m.set(k, []);
        this.m.get(k).push(item);
      }
  }
  near(x, z) { return this.m.get(Math.floor(x / this.cell) + ',' + Math.floor(z / this.cell)) || []; }
}

/* ================= 감천문화마을 계단식 주택 (결정적 배치 · 도로·수면 회피) ================= */
let _gamcheon = null;
export function gamcheonHouses() {
  if (_gamcheon) return _gamcheon;
  const L = landmarks.find((l) => l.id === 'gamcheon'); const cx = L.x, cz = L.z;
  const segs = roadCorridorSegs(LAYOUT_RULES.roadMargin);
  const clearOfRoadsWater = (hx, hz, w, d, yaw) => {
    const O = obb(hx, hz, w, d, yaw); const bb = obbBBox(O, 2);
    for (const sg of segs) {
      const sb = sg.bb;
      if (sb[0] > bb[1] || sb[1] < bb[0] || sb[2] > bb[3] || sb[3] < bb[2]) continue;
      if (satDepth(O, sg.O, 0) > 0) return false;
    }
    // 경계 표본 + 여유
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const pt = (lx, lz) => [hx + lx * c + lz * s, hz - lx * s + lz * c];
    const hw = w / 2, hd = d / 2;
    const edges = [[[-hw, hd], [hw, hd], s, c], [[hw, hd], [hw, -hd], c, -s], [[hw, -hd], [-hw, -hd], -s, -c], [[-hw, -hd], [-hw, hd], -c, s]];
    for (const [a, b, nx, nz] of edges) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(1, Math.ceil(len / 2.5));
      for (let k = 0; k <= n; k++) {
        const t = k / n; const p = pt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
        if (waterAt(p[0], p[1])) return false;
        if (waterAt(p[0] + nx * LAYOUT_RULES.waterMargin, p[1] + nz * LAYOUT_RULES.waterMargin)) return false;
      }
    }
    return true;
  };
  const placed = [];
  for (let row = 0; row < 8; row++) {
    const zBase = cz + 74 - row * 17;
    const nHouse = 5 + ((row * 3) % 3);
    for (let h = 0; h < nHouse; h++) {
      const bx0 = cx - 66 + h * 21 + (hash2(row, h, 3) - 0.5) * 6 + (row % 2) * 6;
      const bz0 = zBase + (hash2(row, h, 5) - 0.5) * 6;
      const w = 8.2 + hash2(row, h, 9) * 4.2, d = 7.4 + hash2(row, h, 11) * 3.2;
      const yaw = (hash2(row, h, 13) - 0.5) * 0.35 + (row % 2 ? 0.08 : -0.05);
      let chosen = null;
      for (const [ox, oz] of [[0, 0], [-4, 0], [4, 0], [0, -3], [0, 3], [-8, 0], [8, 0]]) {
        const hx = bx0 + ox, hz = bz0 + oz;
        if (!clearOfRoadsWater(hx, hz, w, d, yaw)) continue;
        let clash = false;
        for (const p of placed) {
          if (satDepth(obb(hx, hz, w, d, yaw), obb(p.x, p.z, p.w, p.d, p.yaw), 0.5) > 0) { clash = true; break; }
        }
        if (clash) continue;
        chosen = { x: hx, z: hz, w, d, yaw, row, h };
        break;
      }
      if (chosen) placed.push(chosen);
    }
  }
  _gamcheon = placed;
  return placed;
}

/* ================= 부산항 컨테이너 더미 (결정적 배치 · landmarks.js와 동일 규칙) ================= */
let _containers = null;
export function portContainers() {
  if (_containers) return _containers;
  const segs = roadCorridorSegs(LAYOUT_RULES.roadMargin);
  const out = [];
  for (let i = 0; i < 90; i++) {
    const x = -1480 + hash2(i, 1, 9) * 640, z = 1200 + hash2(i, 2, 9) * 130;
    if (terrainHeight(x, z) < 0.6) continue;
    const stack = 1 + Math.floor(hash2(i, 3, 9) * 3);
    const yaw = hash2(i, 5, 9) * 0.3;
    // 부산항대교 corridor(고가 하부 포함)와 겹치는 더미는 제외
    const O = obb(x, z, 12, 2.5, yaw); const bb = obbBBox(O, 2);
    let clash = false;
    for (const sg of segs) {
      const sb = sg.bb;
      if (sb[0] > bb[1] || sb[1] < bb[0] || sb[2] > bb[3] || sb[3] < bb[2]) continue;
      if (satDepth(O, sg.O, 0) > 0) { clash = true; break; }
    }
    if (clash) continue;
    out.push({ x, z, stack, yaw, w: 12, d: 2.5 });
  }
  _containers = out;
  return out;
}

/* ================= 랜드마크 보호 구역 =================
   반환 항목: { kind:'box', x,z,w,d,yaw, m } | { kind:'circle', x,z,r, m } | { kind:'ellipse', x,z,rx,rz, m }
   m: 보호구역 여유 배율(기본 1 → LAYOUT_RULES.landmarkMargin × m). solid:true면 플레이어·차량 장애물. */
export function landmarkZones() {
  const Z = [];
  const box = (name, group, x, z, w, d, yaw = 0, m = 1, solid = true, virtual = false) => Z.push({ kind: 'box', name, group, x, z, w, d, yaw, m, solid, virtual });
  const circ = (name, group, x, z, r, m = 1, solid = true, virtual = false) => Z.push({ kind: 'circle', name, group, x, z, r, m, solid, virtual });
  const lm = (id) => landmarks.find((l) => l.id === id);

  // ② 엘시티(LCT) — 포디움 92×58 + 타워 3동 (map.js lct 좌표 기준)
  { const L = lm('lct'); const x = L.x, z = L.z;
    box('LCT 포디움', 'lct', x - 2, z + 6, 92, 58, 0, 1);
    box('LCT 랜드마크 타워', 'lct', x - 22, z - 4, 36, 30, 0, 1);
    box('LCT 주거 A', 'lct', x + 22, z - 16, 27, 24, 0, 1);
    box('LCT 주거 B', 'lct', x + 22, z + 16, 27, 24, 0, 1); }

  // ③ 마린시티
  for (const t of MARINE.doosan) box('마린시티 두산위브', 'marine', t.x, t.z, t.w, t.d, t.ry, 1);
  for (const t of MARINE.ipark) box('마린시티 아이파크', 'marine', t.x, t.z, t.w, t.d, t.ry + MARINE.iparkYawOffset, 1);
  box('파크하얏트 부산', 'marine', MARINE.hyatt.x, MARINE.hyatt.z, MARINE.hyatt.w, MARINE.hyatt.d, 0, 1);

  // ④ 영화의전당 (빅루프·코어·스몰루프·더블콘·광장)
  { const C = CINEMA, S = C.scale, P = C.plazaScale;
    box('영화의전당 빅루프', 'cinema', C.x + 6 * S, C.z + 4 * S, 132 * S, 56 * S, 0, 1);
    box('영화의전당 코어', 'cinema', C.x - 34 * S, C.z + 2 * S, 34 * S, 34 * S, 0, 1);
    box('영화의전당 코어2', 'cinema', C.x + 6 * S, C.z + 12 * S, 24 * S, 28 * S, 0, 1);
    box('영화의전당 코어3', 'cinema', C.x + 34 * S, C.z - 6 * S, 24 * S, 22 * S, 0, 1);
    box('영화의전당 스몰루프', 'cinema', C.x + 44 * S, C.z + 26 * S, 34 * S, 22 * S, 0, 1);
    circ('영화의전당 더블콘1', 'cinema', C.x - 44 * S, C.z + 22 * S, 9.5 * S, 0.5);
    circ('영화의전당 더블콘2', 'cinema', C.x - 34 * S, C.z + 30 * S, 9.5 * S, 0.5);
    Z.push({ kind: 'ellipse', name: '영화의전당 광장', group: 'cinema', x: C.x + 8 * P, z: C.z + 8 * P, rx: 92.5 * P, rz: 63.6 * P, m: 0, solid: false }); }

  // 벡스코 · 신세계 센텀
  box('벡스코 제1전시장', 'bexco', BEXCO.hall1.x, BEXCO.hall1.z, BEXCO.hall1.w, BEXCO.hall1.d, BEXCO.hall1.ry, 1);
  box('벡스코 제2전시장', 'bexco', BEXCO.hall2.x, BEXCO.hall2.z, BEXCO.hall2.w, BEXCO.hall2.d, BEXCO.hall2.ry, 1);
  box('벡스코 오디토리움', 'bexco', BEXCO.aud.x, BEXCO.aud.z, BEXCO.aud.w, BEXCO.aud.d, BEXCO.aud.ry, 1);
  box('신세계 센텀', 'bexco', BEXCO.shinsegae.x, BEXCO.shinsegae.z, BEXCO.shinsegae.w, BEXCO.shinsegae.d, BEXCO.shinsegae.ry, 1);

  // ⑤ 누리마루 (동백섬) — 기단 r25
  { const L = lm('dongbaek');
    circ('누리마루', 'nurimaru', L.x, L.z, 25, 1);
    circ('동백섬', 'nurimaru', 1481, -694, 56, 0, false, true); } // 동백섬 전체: 섬 안쪽 건물은 지형 원 밖 바다 판정과 별개로 보호

  // ⑥ 부산타워 — 용두산 정상 광장(soft) + 타워 기둥(solid)
  { const L = lm('busantower');
    circ('용두산공원 정상 광장', 'busantower', L.x, L.z, BUSANTOWER.plazaR, 0, false);
    circ('부산타워', 'busantower', L.x, L.z, BUSANTOWER.towerR, 1); }

  // ⑧ 부산역 — 역사 + 광장 + 남측 조망축
  { const L = lm('busanstation'); const x = L.x, z = L.z;
    box('부산역 역사', 'busanstation', x, z, STATION.bodyW, STATION.bodyD, 0, 1);
    box('부산역 광장', 'busanstation', x, z + STATION.plazaZ, STATION.plazaW, STATION.plazaD, 0, 0.4, false);
    box('부산역 남측 조망축', 'busanstation', x, z + STATION.viewZ, STATION.viewW, STATION.viewD, 0, 0, false, true); }

  // ⑨ 황령산 송신탑
  for (const [mx, mz] of HWANGNYEONG_MASTS) circ('황령산 송신탑', 'hwangnyeong', mx, mz, 8, 0.67);

  // ⑩ 감천문화마을 — 계단식 주택군 + 입구 아치
  { const houses = gamcheonHouses();
    for (const h of houses) box('감천문화마을 주택', 'gamcheon', h.x, h.z, h.w, h.d, h.yaw, 0.4);
    const L = lm('gamcheon');
    box('감천문화마을 입구 아치', 'gamcheon', L.x + 84, L.z - 12, 28, 2, 0, 0.67, false);
    // 남측 전망 보호구역 — 마을 앞 회색 아파트(aspect slab)가 도로 모서리와 조망을 가리지 않도록 남측 전경 부지 비움
    box('감천문화마을 남측 전망 보호구역', 'gamcheon', L.x, L.z + 102, 170, 72, 0, 0, false, true); }

  // 부산항 STS 크레인 · 컨테이너 더미
  for (const [px, pz] of PORT_CRANES) box('부산항 크레인', 'port', px, pz, 20, 20, 0, 0.67);
  for (const c of portContainers()) box('부산항 컨테이너', 'port', c.x, c.z, c.w, c.d, c.yaw, 0.4);

  return Z;
}

/* 랜드마크 고유 야드(도로·건물 제외에 쓰이는 보호구역만; 지형 검사용) */
export function zoneMarginOf(z, margin) { return margin * (z.m === undefined ? 1 : z.m); }

/* ================= 일반 건물 배치 해결 ================= */
export function resolveBuildingPlacements(rawBuildings, opts = {}) {
  const R = { ...LAYOUT_RULES, ...opts };
  const segs = roadCorridorSegs(R.roadMargin);
  const zones = landmarkZones();

  // 도로 corridor 격자
  const segGrid = new Grid(60);
  segs.forEach((sg, idx) => segGrid.add(idx, sg.bb[0], sg.bb[1], sg.bb[2], sg.bb[3]));
  // 보호구역 격자 (40m, 여유 포함 bbox)
  const zGrid = new Grid(40);
  zones.forEach((z, i) => {
    const m = zoneMarginOf(z, R.landmarkMargin);
    if (z.kind === 'box') {
      const O = obb(z.x, z.z, z.w + m * 2, z.d + m * 2, z.yaw); const bb = obbBBox(O); zGrid.add(i, bb[0], bb[1], bb[2], bb[3]);
    } else if (z.kind === 'circle') {
      const rr = z.r + m; zGrid.add(i, z.x - rr, z.x + rr, z.z - rr, z.z + rr);
    } else {
      const pad = Math.max(z.rx, z.rz); zGrid.add(i, z.x - pad, z.x + pad, z.z - pad, z.z + pad);
    }
  });
  const accGrid = new Grid(40); const accepted = [];

  function zoneHit(z, cand, O, m) {
    if (z.kind === 'box') return satDepth(O, obb(z.x, z.z, z.w + m * 2, z.d + m * 2, z.yaw), 0) > 0;
    if (z.kind === 'circle') return circleDepth(z.x, z.z, z.r + m, O) > 0;
    const nx = (cand.x - z.x) / z.rx, nz = (cand.z - z.z) / z.rz;
    const r = Math.hypot(nx, nz), br = Math.hypot(cand.w / 2 / z.rx, cand.d / 2 / z.rz);
    return r < 1 + br;
  }
  function perimeter(cand) {
    const yaw = -cand.yaw; const c = Math.cos(yaw), s = Math.sin(yaw);
    const hw = cand.w / 2, hd = cand.d / 2;
    const pt = (lx, lz) => [cand.x + lx * c + lz * s, cand.z - lx * s + lz * c];
    const out = [];
    const edges = [[[-hw, hd], [hw, hd], s, c], [[hw, hd], [hw, -hd], c, -s], [[hw, -hd], [-hw, -hd], -s, -c], [[-hw, -hd], [-hw, hd], -c, s]];
    for (const [a, b, nx, nz] of edges) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(1, Math.ceil(len / 2.5));
      for (let k = 0; k <= n; k++) {
        const t = k / n; const p = pt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
        out.push([p[0], p[1], nx, nz]);
      }
    }
    return out;
  }
  function reasonFor(cand) {
    const O = obb(cand.x, cand.z, cand.w + 0.7, cand.d + 0.7, -cand.yaw);
    if (waterAt(cand.x,cand.z)) return 'water';
    const bb = obbBBox(O);
    // 1) 도로 corridor
    const seenS = new Set();
    for (let gx = Math.floor(bb[0] / 60); gx <= Math.floor(bb[1] / 60); gx++)
      for (let gz = Math.floor(bb[2] / 60); gz <= Math.floor(bb[3] / 60); gz++)
        for (const si of segGrid.near(gx * 60 + 0.1, gz * 60 + 0.1)) {
          if (seenS.has(si)) continue; seenS.add(si);
          if (satDepth(O, segs[si].O, 0) > 0) return 'road';
        }
    // 2) 랜드마크·광장·야드 보호구역
    const seenZ = new Set();
    for (let gx = Math.floor(bb[0] / 40); gx <= Math.floor(bb[1] / 40); gx++)
      for (let gz = Math.floor(bb[2] / 40); gz <= Math.floor(bb[3] / 40); gz++)
        for (const zi of zGrid.near(gx * 40 + 0.1, gz * 40 + 0.1)) {
          if (seenZ.has(zi)) continue; seenZ.add(zi);
          const z = zones[zi];
          if (zoneHit(z, cand, O, zoneMarginOf(z, R.landmarkMargin))) return 'landmark';
        }
    // 3) 바다·하천·백사장 (경계 + 여유)
    for (const [x, z, nx, nz] of perimeter(cand)) {
      if (waterAt(x, z)) return 'water';
      if (waterAt(x + nx * R.waterMargin, z + nz * R.waterMargin)) return 'water';
    }
    // 4) 공원
    if (R.parkExcluded) {
      if (parkAt(cand.x, cand.z)) return 'park';
      for (const [x, z] of perimeter(cand)) if (parkAt(x, z)) return 'park';
    }
    // 5) 이미 배치된 건물 (최소 이격)
    const seenB = new Set();
    for (let gx = Math.floor(bb[0] / 40); gx <= Math.floor(bb[1] / 40); gx++)
      for (let gz = Math.floor(bb[2] / 40); gz <= Math.floor(bb[3] / 40); gz++)
        for (const bi of accGrid.near(gx * 40 + 0.1, gz * 40 + 0.1)) {
          if (seenB.has(bi)) continue; seenB.add(bi);
          if (satDepth(O, accepted[bi], R.buildingGap) > 0) return 'building';
        }
    return null;
  }

  const order = rawBuildings.map((b, i) => ({ b, i })).sort((p, q) => (q.b.w * q.b.d) - (p.b.w * p.b.d) || p.i - q.i);
  const placed = []; const skipped = []; const stats = { raw: rawBuildings.length, placed: 0, skipped: 0, shrunk: 0, moved: 0, skippedBy: { road: 0, landmark: 0, water: 0, park: 0, building: 0 } };
  for (const { b, i } of order) {
    const sMin = Math.max(R.minScale, Math.min(1, R.minW / b.w, R.minD / b.d));
    let chosen = null; let scaled = 1, moved = false;
    if (!reasonFor({ x: b.x, z: b.z, w: b.w, d: b.d, yaw: b.yaw })) chosen = { x: b.x, z: b.z, scale: 1 };
    else {
      let rMin = reasonFor({ x: b.x, z: b.z, w: b.w * sMin, d: b.d * sMin, yaw: b.yaw });
      if (!rMin) {
        let lo = sMin, hi = 1;
        for (let it = 0; it < 9; it++) {
          const mid = (lo + hi) / 2;
          if (!reasonFor({ x: b.x, z: b.z, w: b.w * mid, d: b.d * mid, yaw: b.yaw })) lo = mid; else hi = mid;
        }
        chosen = { x: b.x, z: b.z, scale: lo }; scaled = lo; stats.shrunk++;
      } else {
        outer: for (const rad of R.relocRadii) {
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            const cx = b.x + Math.cos(a) * rad, cz = b.z + Math.sin(a) * rad;
            for (const s of R.relocScales) {
              if (s < sMin - 1e-6) continue;
              if (!reasonFor({ x: cx, z: cz, w: b.w * s, d: b.d * s, yaw: b.yaw })) { chosen = { x: cx, z: cz, scale: s }; scaled = s; moved = true; stats.moved++; break outer; }
            }
          }
        }
        if (!chosen) {
          const key = rMin.split(':')[0];
          stats.skipped++; stats.skippedBy[key] = (stats.skippedBy[key] || 0) + 1;
          skipped.push({ index: i, zone: b.zone, family: b.family, x: b.x, z: b.z, reason: rMin });
          continue;
        }
      }
    }
    // 반올림하지 않는다 — 반올림으로 풋프린트가 커지면 보호 여유(수면·공원 등)를 다시 침범할 수 있음
    const w = b.w * chosen.scale, d = b.d * chosen.scale;
    const x = chosen.x, z = chosen.z;
    const fit = groundFit(x, z, w, d, b.yaw, b.h);
    const rec = { ...b, index: i, x, z, w, d, scale: +scaled.toFixed(3), moved, baseY: fit.baseY, topY: fit.topY, height: fit.height };
    const O = obb(x, z, w + 0.7, d + 0.7, -b.yaw);
    const idx = accepted.length; accepted.push(O); placed.push(rec);
    const bb = obbBBox(O); accGrid.add(idx, bb[0], bb[1], bb[2], bb[3]);
    stats.placed++;
  }
  stats.keptRatio = +(stats.placed / Math.max(1, rawBuildings.length)).toFixed(3);
  return { placed, skipped, stats, rules: R };
}

/* 지면 접지 — 경사면에서 건물 모서리가 뜨지 않도록 가장 낮은 모서리 지형까지 기초를 내리고, 꼭대기는 중심 지형 + 설계 높이 유지 */
export function groundFit(x, z, w, d, yawData, h) {
  const yaw = -yawData; const c = Math.cos(yaw), s = Math.sin(yaw);
  const pt = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const hw = w / 2, hd = d / 2;
  const hc = terrainHeight(x, z);
  let hMin = hc, hMax = hc;
  for (const [lx, lz] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [0, hd], [0, -hd], [hw, 0], [-hw, 0]]) {
    const p = pt(lx, lz); const hh = terrainHeight(p[0], p[1]);
    if (hh < hMin) hMin = hh; if (hh > hMax) hMax = hh;
  }
  const baseY = hMin - 0.6;
  const topY = hc + h;
  return { baseY, topY, height: Math.max(3.4, topY - baseY), groundDrop: +(hc - hMin).toFixed(2) };
}

/* 특정 좌표가 건물 풋프린트 안(여유 margin 포함)인지 — world.js 수목·NPC 스폰 필터용 */
export function makeFootprintTester(boxes) {
  // boxes의 yaw는 buildingBoxes에 저장된 three 회전각(=-OSM yaw) — 그대로 obb에 넘긴다
  const g = new Grid(60);
  boxes.forEach((b, i) => {
    const O = obb(b.x, b.z, b.w + 3, b.d + 3, b.yaw);
    const bb = obbBBox(O); g.add(i, bb[0], bb[1], bb[2], bb[3]);
  });
  return function insideBuilding(x, z, margin = 0) {
    let hit = false;
    for (const i of g.near(x, z)) {
      const b = boxes[i];
      const O = obb(b.x, b.z, b.w + margin * 2, b.d + margin * 2, b.yaw);
      const dx = x - O.cx, dz = z - O.cz;
      const lx = dx * O.ux + dz * O.uz, lz = dx * O.vx + dz * O.vz;
      if (Math.abs(lx) <= O.hw && Math.abs(lz) <= O.hd) { hit = true; break; }
    }
    return hit;
  };
}

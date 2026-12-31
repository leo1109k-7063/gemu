// 🌊 부산 3D 오픈월드 — 실제 부산 지리(OSM 해안선·도로·건물·랜드마크 좌표) 압축 월드 데이터
// 1유닛 ≈ 1m · 21,000m × 21,000m 권역
// 좌표: x = 동쪽(+), z = 남쪽(+) — 부산 중심 (129.102E, 35.135N) 기준
import * as T from '../landing/vendor/three.module.min.js';
import { BUSAN_GEO, LAND, ISLANDS, RIVERS, BEACHES, PARKS, ROAD_DEFS, JUNCTIONS, BUILDINGS } from './geo-data.js?v=20261231busan8';

import { TERRAIN, ROADS as ACTUAL_ROADS, JUNCTIONS as ACTUAL_JUNCTIONS, BUILDINGS as ACTUAL_BUILDINGS } from './realdata.js?v=20261231busan8';

export const WORLD_HALF = 10500;
export const LEGACY_X=91200/30000, LEGACY_Z=110940/40000;
export const WORLD_SIZE = WORLD_HALF * 2;
export const WATER_Y = 0;
export const DECK_Y = 22.0;        // 광안대교 상층 도로 높이
export const DECK_Y_LOWER = 12.0;  // 광안대교 하층 도로 높이
export const EYE_HEIGHT = 1.62;
export const PLAYER_HEIGHT = 1.75;

const { LON0, LAT0 } = BUSAN_GEO; const KX=91200,KZ=110940;
export function geo(lat, lon) {
  return [(lon - LON0) * KX, (LAT0 - lat) * KZ];
}
export const g = geo;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export { clamp, smoothstep };

export function hash2(x, y, salt = 0) {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}

/* ================= 실제 해안선 · 섬 · 하천 · 해변 · 공원 (OSM) ================= */
const transformPoly=p=>p.map(([x,z])=>[x*LEGACY_X,z*LEGACY_Z]);
export const landPoly=transformPoly(LAND[0]);
export const islands=ISLANDS.map(transformPoly);
export const riverPolys=RIVERS.map(transformPoly);

export function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
  }
  return inside;
}
function polyBounds(pts) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
  return { x0, x1, z0, z1 };
}
const landBB = polyBounds(landPoly);
const islandInfo = islands.map((pts) => { const bb = polyBounds(pts); return { pts, bb, cx: (bb.x0 + bb.x1) / 2, cz: (bb.z0 + bb.z1) / 2 }; });

// 해변(모래사장) — OSM natural=beach 다각형
export const beaches = BEACHES.map(raw=>({...raw,pts:transformPoly(raw.pts)})).map((b) => {
  const bb = polyBounds(b.pts);
  const cx = bb.x0 + (bb.x1 - bb.x0) / 2, cz = bb.z0 + (bb.z1 - bb.z0) / 2;
  return { id: /해운대/.test(b.name || '') ? 'haeundae' : /광안/.test(b.name || '') ? 'gwangalli' : /송도/.test(b.name || '') ? 'songdo' : 'beach', name: b.name || '해변', pts: b.pts, cx, cz, rx: (bb.x1 - bb.x0) / 2, rz: (bb.z1 - bb.z0) / 2, bb };
}).filter((b) => /해운대|광안|송도/.test(b.name));
const beachById = Object.fromEntries(beaches.map((b) => [b.id, b]));

export function beachAt(x, z) {
  for (const b of beaches) {
    if (x < b.bb.x0 - 2 || x > b.bb.x1 + 2 || z < b.bb.z0 - 2 || z > b.bb.z1 + 2) continue;
    if (pointInPoly(x, z, b.pts)) return b;
  }
  return null;
}

// 공원 (OSM leisure=park 중 주요 공원)
export const parks = PARKS.map(raw=>({...raw,pts:transformPoly(raw.pts)})).map((p, i) => {
  const bb = polyBounds(p.pts);
  return { id: 'park' + i, name: p.name, pts: p.pts, x: (bb.x0 + bb.x1) / 2, z: (bb.z0 + bb.z1) / 2, rx: Math.max(8, (bb.x1 - bb.x0) / 2), rz: Math.max(8, (bb.z1 - bb.z0) / 2), bb };
});
export function parkAt(x, z) {
  for (const p of parks) {
    if (x < p.bb.x0 || x > p.bb.x1 || z < p.bb.z0 || z > p.bb.z1) continue;
    if (pointInPoly(x, z, p.pts)) return { park: p, q: 0.5 };
  }
  return null;
}

export function inRiver(x,z){return waterClass(x,z)===3;}
function inSeaSide(x, z) {
  // 육지 다각형 바깥 = 바다 (압축 좌표계)
  if (x < landBB.x0 || x > landBB.x1 || z < landBB.z0 || z > landBB.z1) return true;
  if (pointInPoly(x, z, landPoly)) return false;
  for (const is of islandInfo) {
    if (x < is.bb.x0 || x > is.bb.x1 || z < is.bb.z0 || z > is.bb.z1) continue;
    if (pointInPoly(x, z, is.pts)) return false;
  }
  return true;
}
// Fixed grid is shared by terrain, physics and GIS road surfaces. (busan8: Int16/Uint8 바이너리 — realdata.js)
const dem=TERRAIN.height,wb=TERRAIN.water,n=TERRAIN.n,step=TERRAIN.step,half=TERRAIN.half;
function grid(x,z){const u=clamp((x+half)/step,0,n-1.00001),v=clamp((z+half)/step,0,n-1.00001),i=Math.floor(u),j=Math.floor(v);return [i,j,u-i,v-j];}
export function terrainHeight(x,z){const [i,j,u,v]=grid(x,z),k=j*n+i,a=dem[k],b=dem[k+1],c=dem[k+n],d=dem[k+n+1];
 return (u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v))*TERRAIN.scale;
}
export function roadTerrainHeight(x,z){return terrainHeight(x,z);}
export function waterClass(x,z){const i=clamp(Math.round((x+half)/step),0,n-1),j=clamp(Math.round((z+half)/step),0,n-1);return wb[j*n+i];}
export function onDongbaekIsland(x,z){return Math.hypot(x-1481*LEGACY_X,z+694*LEGACY_Z)<58*2.9;}
export function isWater(x,z){return waterClass(x,z)!==0 && !beachAt(x,z);}
export function inLand(x,z){return !isWater(x,z);}
export const mountains = [
  { id: 'hwangnyeong', name: '황령산', x: -585, z: -900, r: 420, h: 150 },
  { id: 'geumnyeon', name: '금련산', x: -45, z: -600, r: 290, h: 86 },
  { id: 'jangsan', name: '장산', x: 1560, z: -2180, r: 400, h: 196 },
  { id: 'seunghak', name: '승학산', x: -3180, z: 760, r: 500, h: 150 },
  { id: 'gudeok', name: '구덕산', x: -2610, z: 720, r: 370, h: 104 },
  { id: 'bongrae', name: '봉래산', x: -1110, z: 1600, r: 330, h: 112 },
  { id: 'yongdusan', name: '용두산', x: -2091, z: 1348, r: 88, h: 26 },
  { id: 'dongbaek', name: '동백섬 구릉', x: 1481, z: -694, r: 76, h: 9 },
  { id: 'igidae', name: '이기대 산지', x: 390, z: 400, r: 280, h: 46 },
  { id: 'dalmaji', name: '달맞이 고개', x: 2430, z: -1180, r: 320, h: 74 },
  { id: 'baegyang', name: '백양산', x: -3000, z: -1500, r: 640, h: 168 },
  { id: 'bae', name: '배산', x: -960, z: -1640, r: 270, h: 66 },
  { id: 'jangsan_spur', name: '장산 남릉', x: 2180, z: -1560, r: 240, h: 60 },
  { id: 'geumjeong', name: '금정산', x: -1560, z: -3350, r: 820, h: 220 },
  { id: 'gamcheon_hill', name: '감천 언덕', x: -2815, z: 1665, r: 200, h: 22 },
].map(m=>({...m,x:m.x*LEGACY_X,z:m.z*LEGACY_Z,r:m.r*2.9,h:m.h*2.9}));

/* ================= 랜드마크 · 빠른 이동 ================= */
const LM = (id, name, desc, x, z, opt = {}) => ({
  id, name, desc, x: Math.round(x), z: Math.round(z),
  spawn: opt.spawn || [0, 0], yaw: opt.yaw || 0,
  camDist: opt.camDist || 18, camPitch: opt.camPitch || 0.22, ...opt,
});

export const legacyLandmarks = [
  LM('haeundae', '해운대 해수욕장', '동쪽 백사장 · 엘시티 조망', 1941, -1010,
    { spawn: [-164.7, 28.9], camDist: 12, camPitch: 0.14, desc: '해운대 백사장 · 해운대해변로 · 엘시티 조망' }),
  LM('lct', '엘시티 (LCT)', '101층 랜드마크 타워 + 주거타워 2동', 2010, -1018,
    { spawn: [32, -42], camDist: 42, camPitch: 0.30, desc: '해운대 엘시티 더샵 · 411m 101층 타워 3동' }),
  LM('dongbaek', '동백섬 · 누리마루', '해안 산책로 · 절벽 · APEC 하우스', 1481, -694,
    { spawn: [34, -30], camDist: 22, camPitch: 0.20, desc: '동백섬 · 누리마루 APEC 하우스' }),
  LM('marine', '마린시티', '해운대 아이파크 · 두산위브더제니스', 1262, -862,
    { spawn: [66, 24], camDist: 34, camPitch: 0.28, desc: '마린시티 초고층 주상복합 타워 군' }),
  LM('centum', '센텀시티 · 영화의전당', '빅루프 캔틸레버 · 벡스코 · 신세계', 776, -1475,
    { spawn: [34, 28], camDist: 26, camPitch: 0.22, desc: '영화의전당 · 벡스코 · 신세계 센텀' }),
  LM('gwangan', '광안리 해수욕장', '곡선 백사장 · 카페거리 · 광안대교', 444, -685,
    { spawn: [-39.4, 16.2], camDist: 16, camPitch: 0.15, desc: '광안리 백사장 · 광안해변로 카페거리' }),
  LM('gwanganbridge', '광안대교 (다이아몬드브리지)', '복층 현수교 · 상층·하층 도로 주행', 790, -430,
    { spawn: [0, 0], camDist: 30, camPitch: 0.26, desc: '광안대교 2층 현수교 · 상층 22m / 하층 12m' }),
  LM('hwangnyeong', '황령산 송신탑', '산지 고저차 · 방송 송신탑 · 전망', -600, -900,
    { spawn: [18, 46], camDist: 24, camPitch: 0.20, desc: '황령산 꼭대기 송신탑 · 부산 시내 전망' }),
  LM('igidae', '이기대 해안 산책로', '남구 해안 절벽 · 광안대교 조망', 210, 160,
    { spawn: [-36, -18], camDist: 18, camPitch: 0.18, desc: '이기대 해안 절벽 산책로' }),
  LM('busantower', '남포동 · 용두산공원 (부산타워)', '120m 전망대 · 자갈치 · BIFF', -2091, 1348,
    { spawn: [-26, 24], camDist: 26, camPitch: 0.22, desc: '부산타워 · 용두산공원 · 남포동' }),
  LM('busanstation', '부산역', '아치형 유리 역사 · 광장 · 중앙대로', -1963, 772,
    { spawn: [-6, 40], camDist: 22, camPitch: 0.18, desc: '부산역 아치형 유리 역사 · 역 광장' }),
  LM('gamcheon', '감천문화마을', '계단식 달동네 색채 주택군 · 골목', -2796, 1548,
    { spawn: [14, -52], camDist: 20, camPitch: 0.20, desc: '감천문화마을 계단식 색채 주택군' }),
  LM('nampo', '남포동 · 국제시장', '골목 상가 · 자갈치시장 · BIFF광장', -2110, 1400,
    { spawn: [-64, 22], camDist: 14, camPitch: 0.16, desc: '남포동 골목 상가 · 국제시장' }),
  LM('busanport', '부산항대교', '사장교 · 부산항 · 영도', -800, 1210,
    { spawn: [0, 0], camDist: 34, camPitch: 0.24, desc: '부산항대교 사장교 · 부산항 크레인' }),
  LM('yeongdo', '영도 · 태종대 방향', '섬 · 부산대교 · 해안', -1230, 1780,
    { spawn: [28, -30], camDist: 18, camPitch: 0.2, desc: '영도 해안 · 부산대교' }),
].map((l) => {
  if (l.id === 'gwanganbridge') {
    // 광안대교 위(상층 중앙) 스폰: 다리 중심선에서 계산
    l.spawn = [0, 0];
  }
  return l;
});
export const landmarks=legacyLandmarks.map(l=>({...l,x:l.x*LEGACY_X,z:l.z*LEGACY_Z,spawn:[l.spawn[0]*LEGACY_X,l.spawn[1]*LEGACY_Z]}));
export const landmarkById = (id) => landmarks.find((l) => l.id === id);

/* ================= 도로망 (OSM 실제 도로를 압축·정제) ================= */
export const LANE_W = 3.6;
export const roads=ACTUAL_ROADS;
export const junctions=ACTUAL_JUNCTIONS;
// Anchor famous bridge fast-travel views to actual OSM bridge centerline.
function longestBridge(pattern){return roads.filter(r=>r.kind==='bridge'&&pattern.test(r.name)).sort((a,b)=>b.length-a.length)[0]||roads.filter(r=>r.kind==='bridge').sort((a,b)=>b.length-a.length)[0];}
export const bridges={gwangan:longestBridge(/광안대교|광안대로/),hangbu:longestBridge(/부산항대교/)};
/* ================= 구역 · 건물 데이터 ================= */
export const districts = [
  { id: 'haeundae', name: '해운대', x: 1800, z: -960, rx: 420, rz: 330 },
  { id: 'marine', name: '마린시티', x: 1262, z: -880, rx: 200, rz: 170 },
  { id: 'centum', name: '센텀시티', x: 880, z: -1480, rx: 330, rz: 300 },
  { id: 'gwangalli', name: '광안리', x: 480, z: -680, rx: 260, rz: 260 },
  { id: 'nampo', name: '남포동·용두산', x: -2100, z: 1390, rx: 230, rz: 230 },
  { id: 'gamcheon', name: '감천문화마을', x: -2796, z: 1548, rx: 260, rz: 260 },
  { id: 'busanstation', name: '부산역·초량', x: -1863, z: 772, rx: 240, rz: 240 },
  { id: 'yeongdo', name: '영도', x: -1100, z: 1700, rx: 520, rz: 520 },
  { id: 'hwangnyeong', name: '황령산', x: -585, z: -900, rx: 470, rz: 470 },
  { id: 'igidae', name: '이기대·남구', x: 360, z: 420, rx: 420, rz: 420 },
  { id: 'busanport', name: '부산항', x: -900, z: 1120, rx: 360, rz: 300 },
  { id: 'songdo', name: '송도', x: -2500, z: 2250, rx: 330, rz: 330 },
  { id: 'deokcheon', name: '덕천·북구', x: -1500, z: -1900, rx: 700, rz: 500 },
].map(d=>({...d,x:d.x*LEGACY_X,z:d.z*LEGACY_Z,rx:d.rx*LEGACY_X,rz:d.rz*LEGACY_Z}));

// 복층 교량(광안대교 상층 22m · 부산항대교 30m) 위 빠른 이동 지점 좌표 계산
function polyMid(points) {
  let total = 0; const segs = [];
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
    segs.push(len); total += len;
  }
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    if (acc + segs[i] >= total / 2) {
      const t = (total / 2 - acc) / (segs[i] || 1);
      const a = points[i], b = points[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      return { x: a[0] + dx * t, z: a[1] + dz * t, tx: dx / l, tz: dz / l };
    }
    acc += segs[i];
  }
  const a = points[0], b = points[points.length - 1];
  return { x: a[0], z: a[1], tx: b[0] - a[0], tz: b[1] - a[1] };
}
{
  const gm = polyMid(bridges.gwangan.points);
  const hm = polyMid(bridges.hangbu.points);
  for (const l of landmarks) {
    if (l.id === 'gwanganbridge') {
      l.x = Math.round(gm.x); l.z = Math.round(gm.z); l.deckY = Math.max(terrainHeight(l.x,l.z)+6,DECK_Y);
      l.yaw = Math.atan2(gm.tx, gm.tz);
      l.camYaw = Math.atan2(-gm.tx, -gm.tz) + 0.5;
      l.camDist = 30; l.camPitch = 0.22;
      l.desc = '광안대교 실제 OSM 도로 · 교량 높이 추정';
    }
    if (l.id === 'busanport') {
      l.x = Math.round(hm.x); l.z = Math.round(hm.z); l.deckY = Math.max(terrainHeight(l.x,l.z)+6,30);
      l.yaw = Math.atan2(hm.tx, hm.tz);
      l.camYaw = Math.atan2(-hm.tx, -hm.tz) + 0.55;
      l.camDist = 34; l.camPitch = 0.22;
    }
  }
}
// 광안대교 하층 빠른 이동용 보조 지점 (지도·테스트 API용)
export const gwanganLowerSpot = (() => { const m = polyMid(bridges.gwangan.points); return { x: Math.round(m.x), z: Math.round(m.z), y: DECK_Y_LOWER, tx: m.tx, tz: m.tz }; })();

export const buildings = ACTUAL_BUILDINGS;

export const mapInfo = {
  center: [LON0, LAT0],
  scaleNote: '실제 OSM 도로 및 Copernicus GLO-30, 1유닛≈1m · 21km×21km',
  worldSize: WORLD_SIZE,
};

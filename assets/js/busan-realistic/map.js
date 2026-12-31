// 🌊 부산 3D 오픈월드 — 실제 부산 지리(OSM 해안선·도로·건물·랜드마크 좌표) 압축 월드 데이터
// 1유닛 = 1m(세로 실척) · 수평 1/3 압축 · 7,000m × 7,000m 권역
// 좌표: x = 동쪽(+), z = 남쪽(+) — 부산 중심 (129.102E, 35.135N) 기준
import * as T from '../landing/vendor/three.module.min.js';
import { BUSAN_GEO, LAND, ISLANDS, RIVERS, BEACHES, PARKS, ROAD_DEFS, JUNCTIONS, BUILDINGS } from './geo-data.js?v=20261231busan3';

import { CLEAN_ROADS } from './topology-data.js?v=20261231busan3';

export const WORLD_HALF = 3500;
export const WORLD_SIZE = WORLD_HALF * 2;
export const WATER_Y = -1.2;
export const DECK_Y = 22.0;        // 광안대교 상층 도로 높이
export const DECK_Y_LOWER = 12.0;  // 광안대교 하층 도로 높이
export const EYE_HEIGHT = 1.62;
export const PLAYER_HEIGHT = 1.75;

const { LON0, LAT0, KX, KZ } = BUSAN_GEO;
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
export const landPoly = LAND[0];
export const islands = ISLANDS;
export const riverPolys = RIVERS;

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
export const beaches = BEACHES.map((b) => {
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
export const parks = PARKS.map((p, i) => {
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

export function inRiver(x, z) {
  for (const r of riverPolys) {
    if (!r || r.length < 4) continue;
    if (pointInPoly(x, z, r)) return true;
  }
  return false;
}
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
export function onDongbaekIsland(x, z) { return Math.hypot(x - 1481, z + 694) < 58; }
export function inLand(x, z) {
  if (inRiver(x, z)) return false;
  if (onDongbaekIsland(x, z)) return true;
  if (!inSeaSide(x, z)) return true;
  // 해수욕장 모래사장은 육지로 취급(걸어 들어갈 수 있는 백사장)
  return !!beachAt(x, z);
}
export function isWater(x, z) {
  if (inRiver(x, z)) return true;
  if (onDongbaekIsland(x, z)) return false;
  if (!inSeaSide(x, z)) return false;
  if (beachAt(x, z)) return false;
  return true;
}

/* ================= 산 · 구릉 (실제 산세를 압축 반영) ================= */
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
];

/* ================= 지형 높이 ================= */
function naturalHeight(x, z) {
  // 바다
  if (inRiver(x, z)) return -3.2;
  const dbk = onDongbaekIsland(x, z);
  if (!inSeaSide(x, z)) {
    // 육지
    if (beachAt(x, z)) return 0.32 + 0.08 * Math.sin(x * 0.045) * Math.sin(z * 0.05);
  } else if (!dbk) {
    if (beachAt(x, z)) return 0.32 + 0.08 * Math.sin(x * 0.045) * Math.sin(z * 0.05);
    // 바다 밑: 해안에서 멀어질수록 깊어짐
    return -4.6 - 2.6 * Math.sin(x * 0.0016 + 0.5) * Math.cos(z * 0.0014);
  }
  // 도시 기본 미세 요철
  let h = 0.9 + 0.32 * Math.sin(x * 0.0022 + 0.4) * Math.cos(z * 0.0021 + 0.2);
  // 산복도로 쪽 도시 사면: 평지에서 경사지로 연속적으로 상승한다.
  for (const [cx,cz,rx,rz,amp] of [[-2180,430,580,620,26],[-2530,1300,420,550,22],[-1360,1850,350,570,18],[2300,-1300,330,440,17]]) {
    const q=((x-cx)/rx)**2+((z-cz)/rz)**2; h += amp*Math.exp(-q*2.7);
  }
  // 산 (종형)
  for (const m of mountains) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d < m.r) {
      const t = d / m.r;
      const f = 1 - t * t;
      const shape = f * f * (0.78 + 0.22 * Math.cos(t * 5.1));
      h += m.h * shape;
    }
  }
  // 공원은 살짝 평탄하게
  const pk = parkAt(x, z);
  if (pk) h *= 0.72;
  // 해변 근처는 모래 높이로 부드럽게
  for (const b of beaches) {
    if (x > b.bb.x0 - 46 && x < b.bb.x1 + 46 && z > b.bb.z0 - 46 && z < b.bb.z1 + 46) {
      const dx = Math.max(b.bb.x0 - x, 0, x - b.bb.x1), dz = Math.max(b.bb.z0 - z, 0, z - b.bb.z1);
      const d = Math.hypot(dx, dz);
      if (d < 46) h = h * (d / 46) + 0.42 * (1 - d / 46);
    }
  }
  return Math.max(0.42, h);
}

/* ================= 랜드마크 · 빠른 이동 ================= */
const LM = (id, name, desc, x, z, opt = {}) => ({
  id, name, desc, x: Math.round(x), z: Math.round(z),
  spawn: opt.spawn || [0, 0], yaw: opt.yaw || 0,
  camDist: opt.camDist || 18, camPitch: opt.camPitch || 0.22, ...opt,
});

export const landmarks = [
  LM('haeundae', '해운대 해수욕장', '동쪽 백사장 · 엘시티 조망', 1935, -935,
    { spawn: [-175, 8], camDist: 12, camPitch: 0.14, desc: '해운대 백사장 · 해운대해변로 · 엘시티 조망' }),
  LM('lct', '엘시티 (LCT)', '101층 랜드마크 타워 + 주거타워 2동', 2010, -1018,
    { spawn: [32, -42], camDist: 42, camPitch: 0.30, desc: '해운대 엘시티 더샵 · 411m 101층 타워 3동' }),
  LM('dongbaek', '동백섬 · 누리마루', '해안 산책로 · 절벽 · APEC 하우스', 1481, -694,
    { spawn: [34, -30], camDist: 22, camPitch: 0.20, desc: '동백섬 · 누리마루 APEC 하우스' }),
  LM('marine', '마린시티', '해운대 아이파크 · 두산위브더제니스', 1262, -862,
    { spawn: [66, 24], camDist: 34, camPitch: 0.28, desc: '마린시티 초고층 주상복합 타워 군' }),
  LM('centum', '센텀시티 · 영화의전당', '빅루프 캔틸레버 · 벡스코 · 신세계', 776, -1475,
    { spawn: [34, 28], camDist: 26, camPitch: 0.22, desc: '영화의전당 · 벡스코 · 신세계 센텀' }),
  LM('gwangan', '광안리 해수욕장', '곡선 백사장 · 카페거리 · 광안대교', 476, -662,
    { spawn: [-23, 16], camDist: 16, camPitch: 0.15, desc: '광안리 백사장 · 광안해변로 카페거리' }),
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
export const landmarkById = (id) => landmarks.find((l) => l.id === id);

/* ================= 도로망 (OSM 실제 도로를 압축·정제) ================= */
export const LANE_W = 3.6;
export const roads = [];
export const junctions = JUNCTIONS.map(([x, z]) => ({ x, z, name: '' }));

let roadSeq = 0;
for (const d of [...ROAD_DEFS.filter(r => r.kind === 'bridge'), ...CLEAN_ROADS]) {
  if (d.kind === 'bridge') {
    if (d.bridgeType === 'gwangan') {
      // gwangan-0 한쪽 차로를 중심선으로 사용, 복층(상층 22m · 하층 12m) 두 장을 만든다
      if (d.id !== 'gwangan-0') continue;
      const pts = d.points.map((p) => [p[0], p[1]]);
      roads.push({ id: 'gwangan_upper', name: '광안대교 상층', kind: 'bridge', bridgeType: 'gwangan', bridgeDeck: 'upper', lanes: 4, median: false, busLane: false, speed: 80, sidewalk: 1.4, yBias: 0, deckY: DECK_Y, points: pts, length: d.length });
      roads.push({ id: 'gwangan_lower', name: '광안대교 하층', kind: 'bridge', bridgeType: 'gwangan', bridgeDeck: 'lower', lanes: 4, median: false, busLane: false, speed: 80, sidewalk: 1.4, yBias: 1, deckY: DECK_Y_LOWER, points: pts.map((p) => [p[0], p[1]]), length: d.length });
      continue;
    }
    if (d.bridgeType === 'hangbu') {
      if (d.id !== ROAD_DEFS.find((q) => q.bridgeType === 'hangbu').id) continue; // 한쪽 방향만
      roads.push({ id: 'hangbu', name: '부산항대교', kind: 'bridge', bridgeType: 'hangbu', lanes: 4, median: false, busLane: false, speed: 70, sidewalk: 1.2, yBias: 0, deckY: 30, points: d.points.map((p) => [p[0], p[1]]), length: d.length });
      continue;
    }
    if (d.bridgeType === 'southarch') { if (d.id !== 'southarch-6') continue; roads.push({ ...d, sidewalk: 1.2, deckY: 14, median: false, laneW: 3.2 }); continue; }
  }
  roads.push({
    id: d.id || ('road' + (roadSeq++)), name: d.name, kind: d.kind, lanes: d.lanes || 4,
    laneW: d.laneW || LANE_W, inferred: !!d.inferred, median: !!d.median, busLane: !!d.busLane, speed: d.speed || 50, sidewalk: d.sw ?? d.sidewalk ?? 2.5,
    yBias: d.yBias || (roadSeq++ % 8), points: d.points, length: d.length || 0,
  });
}
// Graded street corridors, based on existing compressed topography (not survey DEM).
// Flatten only the narrow road bench; surrounding hills retain natural contours.
const gradeGrid=new Map(), GC=32;
const gKey=(x,z)=>Math.floor(x/GC)+','+Math.floor(z/GC);
function initGrades(){
  for(const r of roads){
    if(r.kind==='bridge'||r.kind==='expressway'||r.kind==='alley')continue;
    const width=(r.laneW||LANE_W)*r.lanes/2+(r.median?1:0)+(r.sidewalk||0);
    const reach=width+22;
    const p=r.points.map(([x,z])=>({x,z,h:Math.max(naturalHeight(x,z),isWater(x,z)?3.6:.42)}));
    if(p.length<2)continue;
    // Bidirectional grade envelope: preserve elevation while limiting abrupt rises/drop-offs.
    const grade=r.kind==='arterial'?.105:.16;
    for(let pass=0;pass<3;pass++){
      for(let k=1;k<p.length;k++){const a=p[k-1],b=p[k],d=Math.hypot(b.x-a.x,b.z-a.z);b.h=Math.min(b.h,a.h+d*grade);}
      for(let k=p.length-2;k>=0;k--){const a=p[k+1],b=p[k],d=Math.hypot(b.x-a.x,b.z-a.z);b.h=Math.min(b.h,a.h+d*grade);}
    }
    // Where an original centreline goes over a waterway, keep a low bridge deck above water.
    for(let k=0;k<p.length;k++)if(isWater(p[k].x,p[k].z)){
      const q=p[k];q.h=Math.max(q.h,3.6);
      for(let j=k-1;j>=0;j--){const a=p[j],b=p[j+1];a.h=Math.max(a.h,b.h-Math.hypot(a.x-b.x,a.z-b.z)*grade);if(a.h<=naturalHeight(a.x,a.z)+.05)break;}
      for(let j=k+1;j<p.length;j++){const a=p[j],b=p[j-1];a.h=Math.max(a.h,b.h-Math.hypot(a.x-b.x,a.z-b.z)*grade);if(a.h<=naturalHeight(a.x,a.z)+.05)break;}
    }
    for(let k=1;k<p.length;k++){
      const a=p[k-1],b=p[k],o={a,b,width,reach};
      for(let gx=Math.floor((Math.min(a.x,b.x)-reach)/GC);gx<=Math.floor((Math.max(a.x,b.x)+reach)/GC);gx++)
        for(let gz=Math.floor((Math.min(a.z,b.z)-reach)/GC);gz<=Math.floor((Math.max(a.z,b.z)+reach)/GC);gz++){const key=gx+','+gz;let arr=gradeGrid.get(key);if(!arr)gradeGrid.set(key,arr=[]);arr.push(o);}
    }
  }
}
initGrades();
function gradedHeight(x,z,forRoad=false){
  const base=naturalHeight(x,z);
  if(!forRoad&&isWater(x,z))return base;
  const near=gradeGrid.get(gKey(x,z));if(!near)return base;
  let weight=0,sum=0,max=0;
  for(const q of near){const {a,b,width,reach}=q,dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz;if(l<.01)continue;
    const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/l,0,1),d=Math.hypot(x-a.x-dx*t,z-a.z-dz*t);
    if(d>reach)continue;
    const w=1-smoothstep(width,reach,d);const k=w/Math.max(2,d+2)**2;
    weight+=k;sum+=(a.h+(b.h-a.h)*t)*k;max=Math.max(max,w);
  }
  return weight?base*(1-max)+sum/weight*max:base;
}
export function terrainHeight(x,z){return gradedHeight(x,z,false);}
export function roadTerrainHeight(x,z){return gradedHeight(x,z,true);}

// 광안대교·부산항대교 중앙 좌표(빠른 이동 스폰용)
export const bridges = {
  gwangan: roads.find((r) => r.id === 'gwangan_upper'),
  hangbu: roads.find((r) => r.id === 'hangbu'),
};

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
];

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
      l.x = Math.round(gm.x); l.z = Math.round(gm.z); l.deckY = DECK_Y;
      l.yaw = Math.atan2(gm.tx, gm.tz);
      l.camYaw = Math.atan2(-gm.tx, -gm.tz) + 0.5;
      l.camDist = 30; l.camPitch = 0.22;
      l.desc = '광안대교 복층 현수교 · 상층 22m / 하층 12m 도로 주행';
    }
    if (l.id === 'busanport') {
      l.x = Math.round(hm.x); l.z = Math.round(hm.z); l.deckY = 30;
      l.yaw = Math.atan2(hm.tx, hm.tz);
      l.camYaw = Math.atan2(-hm.tx, -hm.tz) + 0.55;
      l.camDist = 34; l.camPitch = 0.22;
    }
  }
}
// 광안대교 하층 빠른 이동용 보조 지점 (지도·테스트 API용)
export const gwanganLowerSpot = (() => { const m = polyMid(bridges.gwangan.points); return { x: Math.round(m.x), z: Math.round(m.z), y: DECK_Y_LOWER, tx: m.tx, tz: m.tz }; })();

export const buildings = BUILDINGS;

export const mapInfo = {
  center: [LON0, LAT0],
  scaleNote: '부산 실제 지리 1/3 수평 압축 · 1유닛=1m 실척 · 7,000m × 7,000m',
  worldSize: WORLD_SIZE,
};

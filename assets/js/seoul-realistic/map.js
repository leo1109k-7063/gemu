// 🌆 구체적 스킨 탐험 — 서울 실척(압축 지리) 월드 데이터
// 사람 키 1.75m = 1유닛(1m). 서울 실제 좌표를 1/3.57 수평 압축해 7,000m × 7,000m 권역에 담는다.
// (랜드마크·건물·도로·아바타는 1:1 실척, 지리적 거리만 GTA식으로 압축)
import * as T from '../landing/vendor/three.module.min.js';

export const WORLD_HALF = 3500;
export const WORLD_SIZE = WORLD_HALF * 2;
export const WATER_Y = -1.2;
export const DECK_Y = 7.0;
export const EYE_HEIGHT = 1.62;
export const PLAYER_HEIGHT = 1.75;

// 서울 중심(시청 부근) 기준 위경도 → 월드(m)
const LON0 = 126.9783, LAT0 = 37.5667;
const KX = 24740, KZ = 31170;
export function geo(lat, lon) {
  return [ (lon - LON0) * KX, (LAT0 - lat) * KZ ];
}
export const g = geo;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export { clamp, smoothstep };

// 결정적 해시 (건물·나무·차량 배치)
export function hash2(x, y, salt = 0) {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}

/* ================= 한강 · 샛강 ================= */
// 실제 한강 흐름을 따라 동→서 제어점 (lat, lon)
const RIVER_GEO = [
  [37.636, 126.780], [37.596, 126.825], [37.572, 126.855], [37.556, 126.885],
  [37.546, 126.905], [37.539, 126.929], [37.530, 126.940], [37.516, 126.958],
  [37.510, 126.980], [37.514, 126.996], [37.525, 127.011], [37.531, 127.018],
  [37.535, 127.030], [37.532, 127.055], [37.524, 127.086], [37.529, 127.092],
  [37.537, 127.104], [37.545, 127.120], [37.552, 127.160], [37.563, 127.210],
];
const SAET_GEO = [
  [37.522, 126.942], [37.517, 126.944], [37.512, 126.938], [37.510, 126.928],
  [37.513, 126.918], [37.520, 126.912], [37.528, 126.910], [37.535, 126.910],
];

function curve2D(geoPts, step = 30) {
  const pts = geoPts.map(([lat, lon]) => { const [x, z] = geo(lat, lon); return new T.Vector3(x, 0, z); });
  const curve = new T.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
  const len = curve.getLength();
  const n = Math.max(8, Math.ceil(len / step));
  const sp = curve.getSpacedPoints(n);
  let dist = 0;
  const out = [];
  for (let i = 0; i < sp.length; i++) {
    if (i > 0) dist += Math.hypot(sp[i].x - sp[i - 1].x, sp[i].z - sp[i - 1].z);
    const a = sp[Math.max(0, i - 1)], b = sp[Math.min(sp.length - 1, i + 1)];
    let tx = b.x - a.x, tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    out.push({ x: sp[i].x, z: sp[i].z, tx, tz, nx: -tz, nz: tx, dist });
  }
  return out;
}

export const riverSamples = curve2D(RIVER_GEO, 35);
export const saetSamples = curve2D(SAET_GEO, 18);
export const riverCurve3 = new T.CatmullRomCurve3(
  RIVER_GEO.map(([lat, lon]) => { const [x, z] = geo(lat, lon); return new T.Vector3(x, 0, z); }), false, 'centripetal', 0.5);
export const saetCurve3 = new T.CatmullRomCurve3(
  SAET_GEO.map(([lat, lon]) => { const [x, z] = geo(lat, lon); return new T.Vector3(x, 0, z); }), false, 'centripetal', 0.5);

export function riverHalfWidth(x) {
  return 158 + 24 * Math.sin(x * 0.0012 + 0.5) + 8 * Math.sin(x * 0.0031);
}
export const SAET_HALF = 24;

// 최근접 강 중심선 거리 (열린 폴리라인)
function nearestOnSamples(samples, x, z) {
  let best = 1e9, bx = 0, bz = 0;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i], b = samples[i + 1];
    const vx = b.x - a.x, vz = b.z - a.z;
    const l2 = vx * vx + vz * vz || 1;
    let t = ((x - a.x) * vx + (z - a.z) * vz) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = a.x + vx * t, pz = a.z + vz * t;
    const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d2 < best) { best = d2; bx = px; bz = pz; }
  }
  return { d: Math.sqrt(best), px: bx, pz: bz };
}

// 강까지의 '수면 가장자리로부터의 거리(rel)' — 음수면 강 안쪽
export function riverRel(x, z) {
  const r = nearestOnSamples(riverSamples, x, z);
  const r1 = r.d - riverHalfWidth(x);
  const s = nearestOnSamples(saetSamples, x, z);
  const r2 = s.d - SAET_HALF;
  return r2 < r1 ? r2 : r1;
}
export function riverDistance(x, z) { return nearestOnSamples(riverSamples, x, z); }

/* ================= 산 · 공원 ================= */
export const mountains = [
  { id: 'namsan', name: '남산', x: 200, z: 470, r: 400, h: 98 },
  { id: 'inwangsan', name: '인왕산', x: -980, z: -360, r: 480, h: 86 },
  { id: 'bugaksan', name: '북악산', x: 100, z: -1020, r: 460, h: 118 },
  { id: 'bukhansan', name: '북한산', x: 150, z: -3050, r: 1450, h: 330 },
  { id: 'dobongsan', name: '도봉산', x: 2350, z: -2850, r: 1250, h: 315 },
  { id: 'gwanaksan', name: '관악산', x: 680, z: 3480, r: 1350, h: 300 },
  { id: 'uemsan', name: '우면산', x: 1650, z: 3050, r: 750, h: 130 },
  { id: 'yongmasan', name: '용마산', x: 3050, z: -620, r: 760, h: 105 },
  { id: 'achasan', name: '아차산', x: 3450, z: 250, r: 680, h: 88 },
  { id: 'ansan', name: '안산', x: -2500, z: -480, r: 600, h: 95 },
];

export const parks = [
  { id: 'seoulforest', name: '서울숲', x: 1456, z: 700, rx: 250, rz: 170 },
  { id: 'yeouido', name: '여의도공원', x: -1290, z: 1440, rx: 220, rz: 95 },
  { id: 'olympic', name: '올림픽공원', x: 3330, z: 1510, rx: 320, rz: 320 },
  { id: 'namsanpark', name: '남산공원', x: 200, z: 500, rx: 300, rz: 280 },
  { id: 'seokchon', name: '석촌호수', x: 2820, z: 1900, rx: 170, rz: 110, lake: true },
  { id: 'boramae', name: '보라매공원', x: -1150, z: 2420, rx: 220, rz: 180 },
  { id: 'worldcup', name: '월드컵공원', x: -2800, z: 120, rx: 420, rz: 330 },
  { id: 'children', name: '어린이대공원', x: 2270, z: 780, rx: 210, rz: 190 },
  { id: 'hangang_e', name: '한강공원(뚝섬)', x: 1500, z: 1120, rx: 380, rz: 110, riverPark: true },
  { id: 'hangang_j', name: '한강공원(잠실)', x: 2750, z: 1560, rx: 380, rz: 100, riverPark: true },
  { id: 'hangang_b', name: '한강공원(반포)', x: 420, z: 1900, rx: 360, rz: 100, riverPark: true },
  { id: 'hangang_y', name: '한강공원(여의도)', x: -1200, z: 1000, rx: 420, rz: 105, riverPark: true },
  { id: 'hangang_m', name: '한강공원(망원)', x: -1850, z: 760, rx: 360, rz: 105, riverPark: true },
];
export const palaceArea = { x: -60, z: -520, hw: 250, hd: 290 }; // 경복궁 권역(건물 제외)
export const plazaGwang = { x: -32, z: -150, hw: 26, hd: 150 }; // 광화문광장
export const plazaCity = { x: -10, z: 110, r: 110 };            // 서울광장

export function parkAt(x, z) {
  for (const p of parks) {
    const dx = (x - p.x) / p.rx, dz = (z - p.z) / p.rz;
    const q = dx * dx + dz * dz;
    if (q < 1) return { park: p, q };
  }
  return null;
}

/* ================= 지형 높이 ================= */
export function terrainHeight(x, z) {
  // 도시 기본 미세 요철
  let h = 0.5 * Math.sin(x * 0.0027 + 0.3) * Math.cos(z * 0.0023) +
          0.28 * Math.sin(x * 0.0091 + 1.1) * Math.sin(z * 0.0077 + 0.4);
  // 산 (봉긋한 종형)
  for (const m of mountains) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d < m.r) {
      const t = d / m.r;
      const f = (1 - t * t); const shape = f * f * (0.75 + 0.25 * Math.cos(t * 5.1));
      h += m.h * shape;
    }
  }
  // 공원 잔디는 살짝 평탄하게
  const pk = parkAt(x, z);
  if (pk && !pk.park.riverPark) h *= 0.55 + 0.45 * pk.q;
  // 경복궁 권역·광화문광장은 평탄하게 정비
  if (x > palaceArea.x - palaceArea.hw - 50 && x < palaceArea.x + palaceArea.hw + 50 &&
      z > palaceArea.z - palaceArea.hd - 40 && z < palaceArea.z + palaceArea.hd + 40) h *= 0.12;
  if (x > -52 && x < -17 && z > -300 && z < 26) h *= 0.1;
  // 석촌호수 등 호수 지형
  if (pk && pk.park.lake && pk.q < 0.78) {
    const t = smoothstep(0.78, 0.55, pk.q);
    h = h * (1 - t) + (-4.2) * t;
  }
  // 한강/샛강 하천 지형
  const rel = riverRel(x, z);
  if (rel < 60) {
    let bankY;
    if (rel <= 0) bankY = -2.2 + rel * 0.085;
    else bankY = -2.2 + (rel / 60) * 2.2 + rel * 0.008;
    bankY = Math.max(-8.5, bankY);
    const k = smoothstep(60, 28, rel);
    h = h * (1 - k) + bankY * k;
    if (rel <= 4) h = Math.min(h, bankY);
  }
  return h;
}

export function isWater(x, z) {
  const rel = riverRel(x, z);
  if (rel < 12 && terrainHeight(x, z) < WATER_Y - 0.05) return true;
  const pk = parkAt(x, z);
  if (pk && pk.park.lake) return pk.q < 0.62;
  return false;
}

/* ================= 랜드마크 ================= */
const LM = (id, name, desc, lat, lon, opt = {}) => {
  const [x, z] = geo(lat, lon);
  return { id, name, desc, x: Math.round(x), z: Math.round(z), spawn: opt.spawn || [0, 0], yaw: opt.yaw || 0, camDist: opt.camDist || 18, camPitch: opt.camPitch || 0.22, ...opt };
};
export const landmarks = [
  LM('lotte', '롯데월드타워', '잠실 · 555m 123층 타워', 37.5126, 127.1025,
    { spawn: [150, 190], yaw: 0, camDist: 26, camPitch: 0.28, desc: '잠실 · 123층 유리 커튼월 타워' }),
  LM('namsan', 'N서울타워', '남산 정상 · 전망대·팔각정', 37.5512, 126.9882,
    { spawn: [30, 140], yaw: -0.35, camDist: 30, camPitch: 0.22, desc: '남산 정상 · 전망대·팔각정' }),
  LM('gwanghwamun', '광화문·경복궁', '광화문 · 근정전 · 광장', 37.5760, 126.9769,
    { spawn: [0, 190], yaw: 0, camDist: 22, camPitch: 0.2, desc: '해태 홍예문 3개 · 근정전 · 세종대왕·이순신' }),
  LM('b63', '63빌딩', '여의도 · 금빛 유리 타워', 37.5199, 126.9403,
    { spawn: [-200, 60], yaw: -0.8, camDist: 26, camPitch: 0.26, desc: '여의도 · 금빛 반사 유리 프리즘 249m' }),
  LM('assembly', '국회의사당', '여의도 · 청동 돔 · 열주 24개', 37.5318, 126.9141,
    { spawn: [120, 80], yaw: 0.5, camDist: 24, camPitch: 0.22, desc: '여의도 · 청동 돔 · 화강암 열주 24개' }),
  LM('ddp', 'DDP 동대문디자인플라자', '은빛 유선형 알루미늄 곡면', 37.5668, 127.0095,
    { spawn: [-10, 120], yaw: 0.15, camDist: 20, camPitch: 0.24, desc: '은빛 유선형 알루미늄 곡면 · 야간 점등 패널' }),
  LM('cityhall', '서울시청', '신청사 파도 유리 · 구청사 시계탑', 37.5663, 126.9779,
    { spawn: [10, 100], yaw: 0, camDist: 22, camPitch: 0.2, desc: '파도 유리 커튼월 신청사 + 구청사 돔·시계탑' }),
  LM('coex', 'COEX·무역센터', '삼성동 · 무역센터·COEX', 37.5115, 127.0595,
    { spawn: [-40, 150], yaw: 0.2, camDist: 24, camPitch: 0.24, desc: '무역센터 타워 · COEX 미디어 파사드' }),
  // 추가 이동 지점
  LM('gangnam', '강남역·테헤란로', '강남대로 × 테헤란로', 37.4979, 127.0276,
    { spawn: [0, 26], yaw: 0, camDist: 14, camPitch: 0.2, desc: '강남대로 × 테헤란로 교차로' }),
  LM('hongdae', '홍대입구', '젊음의 거리 · 양화로', 37.5558, 126.9236,
    { spawn: [0, 30], yaw: 0, camDist: 14, camPitch: 0.2, desc: '홍대입구 · 양화로' }),
  LM('jamsil', '잠실역·석촌호수', '송파대로 · 롯데월드몰', 37.5133, 127.1003,
    { spawn: [-40, 40], yaw: 0.3, camDist: 16, camPitch: 0.22, desc: '잠실역 · 롯데월드몰' }),
  LM('yeouido', '여의도공원', '여의도 중심 · 공원과 금융가', 37.5220, 126.9260,
    { spawn: [0, 30], yaw: 0, camDist: 14, camPitch: 0.2, desc: '여의도공원 · 여의대로' }),
  LM('seoulforest', '서울숲', '한강변 도시 공원', 37.5444, 127.0374,
    { spawn: [0, 30], yaw: 0.2, camDist: 14, camPitch: 0.21, desc: '한강변 도시 공원' }),
  LM('noryangjin', '노량진·한강대교 남단', '한강대교 · 노량진로', 37.5135, 126.9580,
    { spawn: [0, 30], yaw: 0, camDist: 14, camPitch: 0.2, desc: '한강대교 남단' }),
];
export const landmarkById = (id) => landmarks.find((l) => l.id === id);

/* ================= 도로망 (서울 실제 간선 하드코딩) ================= */
// lanes: 왕복 총 차로 수, median: 중앙분리대, busLane: 파란 버스전용차로, speed: 제한속도(km/h)
export const LANE_W = 3.6;

function riverOffsetRoad(northOffset, name, extra = {}) {
  const pts = [];
  for (const s of riverSamples) {
    const x = s.x + s.nx * northOffset, z = s.z + s.nz * northOffset;
    if (x < -3450 || x > 3450 || z < -3400 || z > 3400) continue;
    pts.push([Math.round(x), Math.round(z)]);
  }
  // 35m 간격이면 촘촘하니 3개마다 솎기
  const slim = pts.filter((_, i) => i % 2 === 0);
  return { id: name.id, name: name.name, kind: 'expressway', lanes: 8, median: true, busLane: false, speed: 80, sidewalk: 1.6, points: slim, ...extra };
}

const P = (pairs) => pairs.map(([lat, lon]) => { const [x, z] = geo(lat, lon); return [Math.round(x), Math.round(z)]; });

export const roads = [
  // ---------- 한강변 동서 고속도로 ----------
  riverOffsetRoad(290, { id: 'gangbyeon', name: '강변북로' }, { yBias: 0 }),
  riverOffsetRoad(-290, { id: 'olympicdaero', name: '올림픽대로' }, { yBias: 1 }),

  // ---------- 한강 교량 10개 ----------
  { id: 'hangang_bridge', name: '한강대교', kind: 'bridge', bridgeType: 'girder', lanes: 8, median: true, busLane: true, speed: 60, sidewalk: 2.2,
    points: P([[37.527, 126.958], [37.5215, 126.958], [37.5105, 126.958], [37.505, 126.958]]) },
  { id: 'banpo_bridge', name: '반포대교', kind: 'bridge', bridgeType: 'banpo', lanes: 8, median: true, busLane: true, speed: 60, sidewalk: 2.4,
    points: P([[37.525, 126.996], [37.5195, 126.996], [37.5085, 126.996], [37.503, 126.996]]) },
  { id: 'dongho_bridge', name: '동호대교', kind: 'bridge', bridgeType: 'truss', lanes: 6, median: true, busLane: false, speed: 60, sidewalk: 2.2,
    points: P([[37.542, 127.018], [37.5365, 127.018], [37.5255, 127.018], [37.520, 127.018]]) },
  { id: 'seongsu_bridge', name: '성수대교', kind: 'bridge', bridgeType: 'arch', lanes: 8, median: true, busLane: false, speed: 60, sidewalk: 2.2,
    points: P([[37.546, 127.030], [37.5405, 127.030], [37.5295, 127.030], [37.524, 127.030]]) },
  { id: 'jamsil_bridge', name: '잠실대교', kind: 'bridge', bridgeType: 'girder', lanes: 8, median: true, busLane: true, speed: 70, sidewalk: 2.2,
    points: P([[37.535, 127.086], [37.5295, 127.086], [37.5185, 127.086], [37.513, 127.086]]) },
  { id: 'olympic_bridge', name: '올림픽대교', kind: 'bridge', bridgeType: 'cable', lanes: 8, median: true, busLane: false, speed: 70, sidewalk: 2.4,
    points: P([[37.540, 127.092], [37.5345, 127.092], [37.5235, 127.092], [37.518, 127.092]]) },
  { id: 'seogang_bridge', name: '서강대교', kind: 'bridge', bridgeType: 'redarch', lanes: 6, median: true, busLane: false, speed: 60, sidewalk: 2.2,
    points: P([[37.550, 126.929], [37.5445, 126.929], [37.5335, 126.929], [37.528, 126.929]]) },
  { id: 'yanghwa_bridge', name: '양화대교', kind: 'bridge', bridgeType: 'girder', lanes: 8, median: true, busLane: true, speed: 70, sidewalk: 2.2,
    points: P([[37.557, 126.905], [37.5515, 126.905], [37.5405, 126.905], [37.535, 126.905]]) },
  { id: 'hannam_bridge', name: '한남대교', kind: 'bridge', bridgeType: 'girder', lanes: 8, median: true, busLane: true, speed: 70, sidewalk: 2.2,
    points: P([[37.536, 127.011], [37.5305, 127.011], [37.5195, 127.011], [37.514, 127.011]]) },
  { id: 'mapo_bridge', name: '마포대교', kind: 'bridge', bridgeType: 'girder', lanes: 8, median: true, busLane: true, speed: 70, sidewalk: 2.2,
    points: P([[37.541, 126.940], [37.5355, 126.940], [37.5245, 126.940], [37.519, 126.940]]) },

  // ---------- 도심 남북 (광화문광장 양옆 분리 차도 + 시청 이남 8차로) ----------
  { id: 'sejong_e', name: '세종대로(동측)', kind: 'arterial', lanes: 4, median: false, busLane: true, speed: 50, sidewalk: 2.0,
    points: [[-16, -262], [-16, -150], [-6, -56], [5, 4]] },
  { id: 'sejong_w', name: '세종대로(서측)', kind: 'arterial', lanes: 4, median: false, busLane: true, speed: 50, sidewalk: 2.0,
    points: [[-53, -262], [-53, -150], [-43, -56], [-25, 4]] },
  { id: 'sejong', name: '세종대로·한강대로', kind: 'arterial', lanes: 8, median: true, busLane: true, speed: 50, sidewalk: 5.5,
    points: P([[37.5663, 126.9779], [37.5600, 126.9755], [37.5535, 126.9720], [37.5450, 126.9658], [37.5350, 126.9690], [37.5310, 126.9650], [37.505, 126.958], [37.500, 126.951], [37.490, 126.930], [37.478, 126.920]]) },

  // ---------- 도심 동서 ----------
  { id: 'jongno', name: '종로', kind: 'arterial', lanes: 6, median: false, busLane: true, speed: 50, sidewalk: 4.5,
    points: P([[37.5760, 126.9620], [37.5760, 126.9769], [37.5730, 126.9840], [37.5718, 126.9915], [37.5710, 126.9990], [37.5712, 127.0090], [37.5725, 127.0200], [37.5745, 127.0320], [37.5760, 127.0420]]) },
  { id: 'euljiro', name: '을지로', kind: 'arterial', lanes: 4, median: false, busLane: false, speed: 50, sidewalk: 4,
    points: P([[37.5660, 126.9780], [37.5655, 126.9900], [37.5650, 127.0000], [37.5645, 127.0092], [37.5650, 127.0200], [37.5660, 127.0320], [37.5670, 127.0420]]) },
  { id: 'sajik', name: '사직로', kind: 'street', lanes: 4, median: false, busLane: false, speed: 50, sidewalk: 3.5,
    points: P([[37.5760, 126.9500], [37.5755, 126.9620], [37.5752, 126.9769], [37.5758, 126.9900], [37.5790, 127.0020]]) },
  { id: 'cheonggye', name: '청계천로', kind: 'street', lanes: 4, median: false, busLane: false, speed: 40, sidewalk: 3,
    points: P([[37.5690, 126.9800], [37.5690, 126.9920], [37.5690, 127.0020], [37.5690, 127.0120], [37.5695, 127.0250], [37.5710, 127.0360]]) },

  // ---------- 강남 ----------
  { id: 'gangnamdaero', name: '강남대로', kind: 'arterial', lanes: 8, median: true, busLane: true, speed: 50, sidewalk: 5.5,
    points: P([[37.514, 127.011], [37.5170, 127.0195], [37.5110, 127.0240], [37.4979, 127.0276], [37.4840, 127.0330], [37.4680, 127.0390]]) },
  { id: 'teheran', name: '테헤란로', kind: 'arterial', lanes: 8, median: true, busLane: true, speed: 60, sidewalk: 5.5,
    points: P([[37.4979, 127.0276], [37.5010, 127.0360], [37.5045, 127.0450], [37.5065, 127.0535], [37.5085, 127.0625], [37.5105, 127.0710], [37.5125, 127.0800]]) },
  { id: 'eonju', name: '언주로', kind: 'arterial', lanes: 6, median: false, busLane: true, speed: 50, sidewalk: 4,
    points: P([[37.524, 127.030], [37.5160, 127.0295], [37.5038, 127.0295], [37.4920, 127.0300], [37.4780, 127.0310]]) },
  { id: 'dosan', name: '도산대로', kind: 'arterial', lanes: 6, median: false, busLane: false, speed: 50, sidewalk: 4,
    points: P([[37.5150, 127.0130], [37.5145, 127.0210], [37.5155, 127.0320], [37.5170, 127.0450], [37.5195, 127.0560]]) },
  { id: 'bongeunsa', name: '봉은사로', kind: 'street', lanes: 4, median: false, busLane: false, speed: 40, sidewalk: 3.5,
    points: P([[37.5030, 127.0380], [37.5075, 127.0490], [37.5110, 127.0580], [37.5140, 127.0660], [37.5170, 127.0750]]) },
  { id: 'songpa', name: '송파대로', kind: 'arterial', lanes: 8, median: true, busLane: true, speed: 60, sidewalk: 5.5,
    points: P([[37.5130, 127.086], [37.5133, 127.1003], [37.5090, 127.1030], [37.4960, 127.1070], [37.4800, 127.1110], [37.4620, 127.1160]]) },
  { id: 'olympic-ro', name: '올림픽로', kind: 'arterial', lanes: 8, median: true, busLane: true, speed: 60, sidewalk: 5,
    points: P([[37.5180, 127.092], [37.5175, 127.1000], [37.5170, 127.1110], [37.5160, 127.1250], [37.5150, 127.1400]]) },
  { id: 'jamsil-conn', name: '잠실대교남단 연결로', kind: 'street', lanes: 4, median: false, busLane: false, speed: 40, sidewalk: 3,
    points: P([[37.513, 127.086], [37.5120, 127.0920], [37.5130, 127.0990]]) },
  { id: 'jamsil-north', name: '자양로', kind: 'street', lanes: 4, median: false, busLane: false, speed: 50, sidewalk: 3.5,
    points: P([[37.535, 127.086], [37.5420, 127.0855], [37.5500, 127.0820], [37.5580, 127.0760]]) },
  { id: 'gangnam-conn', name: '압구정로', kind: 'street', lanes: 4, median: false, busLane: false, speed: 40, sidewalk: 3.5,
    points: P([[37.520, 127.018], [37.5180, 127.0185], [37.5080, 127.0240], [37.5110, 127.0330], [37.5145, 127.0410]]) },

  // ---------- 여의도 · 마포 · 서남 ----------
  { id: 'yeouidaero', name: '여의대로', kind: 'arterial', lanes: 8, median: true, busLane: true, speed: 60, sidewalk: 5.5,
    points: P([[37.519, 126.940], [37.5218, 126.9270], [37.5170, 126.9180], [37.5100, 126.9130]]) },
  { id: 'assembly-ro', name: '국회대로', kind: 'arterial', lanes: 6, median: true, busLane: false, speed: 50, sidewalk: 4.5,
    points: P([[37.528, 126.929], [37.5300, 126.9200], [37.5318, 126.9140], [37.5320, 126.9050], [37.5350, 126.8990]]) },
  { id: 'yanghwa-ro', name: '양화로', kind: 'arterial', lanes: 6, median: false, busLane: true, speed: 50, sidewalk: 4.5,
    points: P([[37.557, 126.905], [37.5558, 126.9140], [37.5558, 126.9236], [37.5560, 126.9370], [37.5575, 126.9500]]) },
  { id: 'sinchon-ro', name: '신촌로', kind: 'arterial', lanes: 6, median: false, busLane: false, speed: 50, sidewalk: 4,
    points: P([[37.5560, 126.9370], [37.5610, 126.9460], [37.5650, 126.9560], [37.5663, 126.9700], [37.5663, 126.9779]]) },
  { id: 'seodaemun', name: '충정로·서대문', kind: 'street', lanes: 4, median: false, busLane: false, speed: 50, sidewalk: 3.5,
    points: P([[37.5600, 126.9550], [37.5630, 126.9640], [37.5660, 126.9730], [37.5663, 126.9779], [37.5660, 126.9850]]) },
  { id: 'mapo-ro', name: '마포대로', kind: 'street', lanes: 4, median: false, busLane: false, speed: 50, sidewalk: 3.5,
    points: P([[37.548, 126.9250], [37.5480, 126.9360], [37.5460, 126.9420], [37.5410, 126.9410]]) },

  // ---------- 반포 · 서초 · 동작 ----------
  { id: 'banpo-south', name: '반포대로·사평대로', kind: 'arterial', lanes: 6, median: true, busLane: true, speed: 50, sidewalk: 4.5,
    points: P([[37.503, 126.996], [37.5050, 127.0030], [37.4960, 127.0060], [37.4850, 127.0080], [37.4730, 127.0100]]) },
  { id: 'banpo-north', name: '반포대로(북)', kind: 'street', lanes: 4, median: false, busLane: false, speed: 50, sidewalk: 3.5,
    points: P([[37.525, 126.996], [37.5350, 126.9920], [37.5470, 126.9860], [37.5580, 126.9810]]) },
  { id: 'noryangjin', name: '노량진로·동작대로', kind: 'arterial', lanes: 6, median: true, busLane: false, speed: 60, sidewalk: 4,
    points: P([[37.505, 126.958], [37.5020, 126.9470], [37.4960, 126.9360], [37.4900, 126.9300], [37.4800, 126.9250], [37.4680, 126.9180]]) },

  // ---------- 동북 · 성동 · 광진 ----------
  { id: 'cheonho', name: '천호대로', kind: 'arterial', lanes: 6, median: true, busLane: true, speed: 60, sidewalk: 4.5,
    points: P([[37.5710, 127.0090], [37.5670, 127.0230], [37.5580, 127.0400], [37.5500, 127.0580], [37.5430, 127.0750], [37.5380, 127.0900], [37.5370, 127.1040]]) },
  { id: 'wangsimni', name: '왕십리로·장충단로', kind: 'street', lanes: 4, median: false, busLane: false, speed: 50, sidewalk: 3.5,
    points: P([[37.542, 127.018], [37.5460, 127.0100], [37.5510, 127.0030], [37.5560, 127.0180], [37.5600, 127.0330], [37.5640, 127.0480]]) },
  { id: 'ittaewon', name: '이태원로', kind: 'street', lanes: 4, median: false, busLane: false, speed: 50, sidewalk: 4,
    points: P([[37.536, 127.011], [37.5345, 127.0000], [37.5345, 126.9900], [37.5420, 126.9840], [37.5500, 126.9810]]) },
];

/* ================= 주요 교차로 (횡단보도·화살표·신호등 배치 기준) ================= */
function xy(lat, lon) { const [x, z] = geo(lat, lon); return { x, z }; }
const J = (name, lat, lon) => ({ name, ...xy(lat, lon) });
export const junctions = [];
junctions.push(
  J('광화문', 37.5760, 126.9769), J('광화문광장', 37.5715, 126.9769), J('시청', 37.5663, 126.9779),
  J('서울역', 37.5535, 126.9720), J('삼각지', 37.5350, 126.9690), J('용산', 37.5310, 126.9650),
  J('강남역', 37.4979, 127.0276), J('역삼', 37.5010, 127.0360), J('선릉', 37.5045, 127.0450),
  J('삼성역', 37.5085, 127.0625), J('잠실역', 37.5133, 127.1003), J('동대문', 37.5650, 127.0092),
  J('홍대입구', 37.5558, 126.9236), J('신촌', 37.5560, 126.9370), J('여의도', 37.5218, 126.9270),
  J('국회', 37.5318, 126.9140), J('합정', 37.5480, 126.9140), J('건대입구', 37.5430, 127.0750),
  J('왕십리', 37.5560, 127.0180), J('압구정', 37.5180, 127.0185), J('논현', 37.5110, 127.0240),
  J('노량진', 37.5020, 126.9470), J('신도림', 37.5086, 126.8912), J('서울숲앞', 37.5440, 127.0374),
  J('반포', 37.5050, 127.0030), J('고속터미널', 37.4960, 127.0060), J('사당방면', 37.4840, 127.0330),
  J('교대', 37.4920, 127.0300), J('청담', 37.5170, 127.0450), J('양재', 37.4840, 126.9580),
);

/* ================= 도로에서 강 건너 여부(교량 램프) ================= */
export function roadSampleLift(x, z) {
  // 교량 도로에만 적용: 수면가장자리 rel 기준
  const rel = riverRel(x, z);
  if (rel <= 0) return 1;
  if (rel >= 130) return 0;
  return 1 - smoothstep(0, 130, rel);
}

/* ================= 건물 권역 ================= */
export const districts = [
  { id: 'gangnam', name: '강남', x: 1700, z: 1900, rx: 1250, rz: 860, hMin: 35, hMax: 190, density: 0.9, style: 'glass' },
  { id: 'yeouido', name: '여의도', x: -1290, z: 1330, rx: 430, rz: 330, hMin: 45, hMax: 180, density: 0.85, style: 'glass' },
  { id: 'downtown', name: '도심', x: 140, z: -20, rx: 760, rz: 580, hMin: 22, hMax: 110, density: 0.82, style: 'mixed' },
  { id: 'jamsil', name: '잠실', x: 3020, z: 1680, rx: 560, rz: 520, hMin: 40, hMax: 150, density: 0.8, style: 'mixed' },
  { id: 'hongdae', name: '홍대·마포', x: -1320, z: 420, rx: 480, rz: 360, hMin: 14, hMax: 55, density: 0.75, style: 'brick' },
  { id: 'yongsan', name: '용산', x: -350, z: 1080, rx: 330, rz: 290, hMin: 30, hMax: 120, density: 0.72, style: 'mixed' },
  { id: 'seongsu', name: '성수·건대', x: 1950, z: 760, rx: 560, rz: 420, hMin: 15, hMax: 75, density: 0.7, style: 'mixed' },
  { id: 'sindorim', name: '영등포·신도림', x: -2100, z: 1750, rx: 640, rz: 560, hMin: 25, hMax: 95, density: 0.7, style: 'mixed' },
  { id: 'jongno_n', name: '강북', x: 300, z: -1200, rx: 1500, rz: 850, hMin: 15, hMax: 65, density: 0.55, style: 'brick' },
  { id: 'gangnam_s', name: '강남 주거', x: 500, z: 2650, rx: 1500, rz: 650, hMin: 35, hMax: 85, density: 0.55, style: 'apartment' },
  { id: 'gangdong', name: '강동·송파', x: 2900, z: 2500, rx: 850, rz: 720, hMin: 30, hMax: 90, density: 0.5, style: 'apartment' },
  { id: 'seocho', name: '서초', x: 800, z: 1500, rx: 700, rz: 420, hMin: 25, hMax: 95, density: 0.62, style: 'mixed' },
  { id: 'west', name: '강서·목동', x: -2600, z: 2450, rx: 800, rz: 600, hMin: 30, hMax: 95, density: 0.45, style: 'apartment' },
];

export const mapInfo = {
  center: [LON0, LAT0],
  scaleNote: '서울 실제 지리 1/3.57 수평 압축 · 1유닛=1m 실척 · 7,000m × 7,000m',
  worldSize: WORLD_SIZE,
};

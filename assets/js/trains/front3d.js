/* =========================================================
   gemu 철도 3D 쇼케이스 — 전면부 진짜 3D 입체 키트 (v5)
   · 2D 캔버스는 오직 '순수 도색'만 담당하고,
     앞유리(개구부 리세스+고무 패킹 프레임+반사 유리), 행선 LED 하우징,
     전조등/미등(베젤·하우징·반사판·렌즈 돔·발광 링), 그릴 루버, 커플러 해치/수납구,
     관통문·손잡이, 배장기/범퍼를 모두 실제 Mesh/Extrude/Lathe/Torus 지오메트리로 만든다.
   · 노즈 곡면(x = surfX(z,y))을 따라 붙는 패치·링·벽면은 (z,y) 평면 좌표에서 만들어
     표면 x 를 샘플링해 입체 단차를 그대로 형상화한다.
   ========================================================= */
import * as T from '../landing/vendor/three.module.min.js';
import { mergeTransformed } from './batch.js?v=20261223trains5';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V2 = (x, y) => new T.Vector2(x, y);
const V3 = (x, y, z) => new T.Vector3(x, y, z);

/* ==================== 노즈 곡면 표면 x 샘플러 ====================
   stations: buildNoseStations() 결과 (x 오름차순, 초타원 단면).
   (z,y) 가 마지막 스테이션(캡) 안이면 캡 평면 x, 아니면 그 점을 포함하는
   가장 앞쪽 단면에서 경계까지 이분탐색으로 x 를 구한다. */
export function makeSurfX(stations, flat = null) {
  const N = stations.length;
  const last = stations[N - 1];
  const capBot = last.cy - last.h;
  const F = (s, z, y) => {
    const az = Math.abs(z) / Math.max(1e-4, s.w), ay = Math.abs(y - s.cy) / Math.max(1e-4, s.h);
    return Math.pow(az, s.n) + Math.pow(ay, s.n);
  };
  const lerpS = (a, b, t) => ({ x: lerp(a.x, b.x, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t), cy: lerp(a.cy, b.cy, t), n: lerp(a.n, b.n, t) });
  return function surfX(z, y) {
    if (F(last, z, y) <= 1) return last.x;
    // 평면 전면 차량: 캡 타원 아래(하단 범퍼·수납구 영역)도 평평한 전면으로 취급
    if (flat && y < capBot + 0.02 && y >= flat.yMin && Math.abs(z) <= flat.hw) return last.x;
    // 바깥이면 가장 가까운 단면의 경계로 끌어당겨 x 를 평가
    if (F(stations[0], z, y) > 1) {
      let bi = 0, bf = 1e9;
      for (let i = 0; i < N; i++) { const f = F(stations[i], z, y); if (f < bf) { bf = f; bi = i; } }
      const s = Math.pow(bf, 1 / stations[bi].n);
      z /= s; y = stations[bi].cy + (y - stations[bi].cy) / s;
      if (F(last, z, y) <= 1) return last.x;
    }
    let lo = -1;
    for (let i = N - 2; i >= 0; i--) { if (F(stations[i], z, y) <= 1) { lo = i; break; } }
    if (lo < 0) return last.x;
    const a = stations[lo], b = stations[lo + 1];
    let t0 = 0, t1 = 1;
    for (let k = 0; k < 14; k++) {
      const t = (t0 + t1) / 2;
      if (F(lerpS(a, b, t), z, y) <= 1) t0 = t; else t1 = t;
    }
    return lerp(a.x, b.x, (t0 + t1) / 2);
  };
}

/* ==================== 둥근 사각형 매핑 ==================== */
export function rrMap(u, v, hw, hh, r) {
  const rr = Math.max(0, Math.min(r, hw, hh));
  const a = Math.max(0, hw - rr), b = Math.max(0, hh - rr);
  const m = Math.max(Math.abs(u), Math.abs(v)) || 1;
  const du = u / m, dv = v / m;
  const l = Math.hypot(du, dv) || 1;
  return [u * a + (du / l) * rr, v * b + (dv / l) * rr];
}

/* 둘레 루프 — 둥근 사각형 경계를 시계반대 방향(위→왼쪽→아래→오른쪽)으로 샘플 */
function loopOf(z0, z1, y0, y1, r, seg = 6) {
  const zc = (z0 + z1) / 2, yc = (y0 + y1) / 2, hw = (z1 - z0) / 2, hh = (y1 - y0) / 2;
  const pts = [];
  const n = seg * 4;
  for (let k = 0; k < n; k++) {
    const t = (k / n) * 4, side = Math.floor(t), f = t - side;
    let u, v;
    if (side === 0) { u = -1 + 2 * f; v = 1; }
    else if (side === 1) { u = 1; v = 1 - 2 * f; }
    else if (side === 2) { u = 1 - 2 * f; v = -1; }
    else { u = -1; v = -1 + 2 * f; }
    const [lz, ly] = rrMap(u, v, hw, hh, r);
    pts.push([zc + lz, yc + ly]);
  }
  return pts;
}

/* ==================== 전면 키트 정의 (17종) ====================
   좌표는 정면(+X)에서 본 (z : +z 가 화면 왼쪽, y : 레일 위 높이 m).
   cuts : 차체 로프트/캡에서 실제로 도려낼 개구부(앞유리 등)
   led  : 행선 표시창 하우징
   lamps: 전조등/미등 3D 유닛
   hatches / grilles / pockets / skirts / slats(장식용 3D 없음)
   ============================================================ */
const R = (v) => v;

export const FRONT_KITS = {
  /* ---------- 1호선 평면 전면: 관통문 + 원형 크롬 베젤 쌍등 ---------- */
  chojeohang: {
    cuts: [
      { z: [-1.18, -0.52], y: [2.46, 3.24], r: 0.09, glass: true },
      { z: [0.52, 1.18], y: [2.46, 3.24], r: 0.09, glass: true },
      { z: [-0.42, 0.42], y: [0.90, 3.30], r: 0.02, door: true },
    ],
    door: { z: [-0.42, 0.42], y: [0.90, 3.30], winZ: 0.33, winY: [2.44, 3.20], handleY: [1.62, 1.94] },
    led: { z: [-0.68, 0.68], y: [3.32, 3.58], r: 0.04, mode: 'roll', frameColor: 0x2a2f35 },
    lamps: [
      { kind: 'round', z: -1.02, y: 1.74, r: 0.105, chrome: true },
      { kind: 'round', z: 1.02, y: 1.74, r: 0.105, chrome: true },
      { kind: 'round', z: -0.78, y: 1.74, r: 0.075, chrome: true },
      { kind: 'round', z: 0.78, y: 1.74, r: 0.075, chrome: true },
    ],
    pockets: [{ z: [-0.32, 0.32], y: [0.74, 0.99], r: 0.025 }],
    skirts: [{ pts: [[-0.10, 0.60], [0.05, 0.62], [0.05, 0.79], [-0.10, 0.81]], width: 2.62, color: 0x2a2f35 }],
  },
  jungjeohang: {
    cuts: [{ z: [-1.06, 1.06], y: [2.46, 3.26], r: 0.07, glass: true, panes: 2 }],
    led: { z: [-0.54, 0.54], y: [3.35, 3.53], r: 0.03, mode: 'led' },
    lamps: [
      { kind: 'rect', z: -1.02, y: 1.74, w: 0.34, h: 0.20 },
      { kind: 'rect', z: 1.02, y: 1.74, w: 0.34, h: 0.20 },
    ],
    pockets: [{ z: [-0.34, 0.34], y: [0.78, 1.03], r: 0.025 }],
    skirts: [{ pts: [[-0.10, 0.60], [0.05, 0.62], [0.05, 0.79], [-0.10, 0.81]], width: 2.62, color: 0x2a2f35 }],
  },
  sinjeohang: {
    cuts: [{ z: [-1.00, 1.00], y: [2.42, 3.24], r: 0.14, glass: true, panes: 2 }],
    led: { z: [-0.53, 0.53], y: [3.35, 3.53], r: 0.03, mode: 'led' },
    lamps: [
      { kind: 'rect', z: -1.00, y: 1.72, w: 0.36, h: 0.20 },
      { kind: 'rect', z: 1.00, y: 1.72, w: 0.36, h: 0.20 },
    ],
    pockets: [{ z: [-0.33, 0.33], y: [0.78, 1.03], r: 0.025 }],
    skirts: [{ pts: [[-0.10, 0.60], [0.05, 0.62], [0.05, 0.79], [-0.10, 0.81]], width: 2.62, color: 0x2a2f35 }],
  },
  napjak: {
    cuts: [{ z: [-1.05, 1.05], y: [2.44, 3.22], r: 0.05, glass: true, panes: 2 }],
    led: { z: [-0.62, 0.62], y: [3.32, 3.52], r: 0.03, mode: 'led' },
    lamps: [
      { kind: 'rect', z: -1.02, y: 1.68, w: 0.42, h: 0.22 },
      { kind: 'rect', z: 1.02, y: 1.68, w: 0.42, h: 0.22 },
    ],
    pockets: [{ z: [-0.34, 0.34], y: [0.76, 1.01], r: 0.025 }],
    skirts: [{ pts: [[-0.10, 0.60], [0.05, 0.62], [0.05, 0.79], [-0.10, 0.81]], width: 2.62, color: 0x232a32 }],
  },
  /* ---------- 311000 큐브: 수평 라이트바 홈 + 돌출 슬림 LED + 수직 DRL ---------- */
  cube: {
    cuts: [{ z: [-0.95, 0.95], y: [2.34, 3.16], r: 0.04, glass: true, panes: 2 }],
    led: { z: [-0.56, 0.56], y: [3.26, 3.41], r: 0.025, mode: 'led' },
    lamps: [
      { kind: 'bar', z: -0.92, y: 1.72, w: 0.30, h: 0.09 },
      { kind: 'bar', z: 0.92, y: 1.72, w: 0.30, h: 0.09 },
      { kind: 'drl', z: -1.14, y: 1.66, w: 0.052, h: 0.40 },
      { kind: 'drl', z: 1.14, y: 1.66, w: 0.052, h: 0.40 },
    ],
    markers: [
      { z: -1.16, y: 1.08, r: 0.045, red: true },
      { z: 1.16, y: 1.08, r: 0.045, red: true },
    ],
    pockets: [{ z: [-0.32, 0.32], y: [0.82, 1.04], r: 0.02 }],
    skirts: [{ pts: [[-0.12, 0.60], [0.04, 0.62], [0.04, 0.81], [-0.12, 0.83]], width: 2.62, color: 0x252d36 }],
  },
  /* ---------- 1호선 둥근 전면 ---------- */
  donggeuli: {
    cuts: [{ z: [-0.95, 0.95], y: [2.40, 3.22], r: 0.22, glass: true, panes: 2 }],
    led: { z: [-0.47, 0.47], y: [3.29, 3.45], r: 0.025, mode: 'led' },
    lamps: [
      { kind: 'rect', z: -0.96, y: 1.82, w: 0.34, h: 0.20 },
      { kind: 'rect', z: 0.96, y: 1.82, w: 0.34, h: 0.20 },
    ],
    pockets: [{ z: [-0.32, 0.32], y: [0.76, 1.00], r: 0.025 }],
    skirts: [{ pts: [[-0.16, 0.58], [0.02, 0.60], [0.02, 0.79], [-0.16, 0.81]], width: 2.46, color: 0x2a3038 }],
  },
  'seoul-round': {
    cuts: [{ z: [-0.96, 0.96], y: [2.34, 3.22], r: 0.22, glass: true, panes: 2 }],
    led: { z: [-0.47, 0.47], y: [3.28, 3.44], r: 0.025, mode: 'led' },
    lamps: [
      { kind: 'round', z: -0.98, y: 1.64, r: 0.16, chrome: true },
      { kind: 'round', z: 0.98, y: 1.64, r: 0.16, chrome: true },
    ],
    pockets: [{ z: [-0.32, 0.32], y: [0.76, 1.00], r: 0.025 }],
    skirts: [{ pts: [[-0.16, 0.58], [0.02, 0.60], [0.02, 0.79], [-0.16, 0.81]], width: 2.46, color: 0x2a3038 }],
  },
  'seoul-gaej': {
    cuts: [{ z: [-0.96, 0.96], y: [2.34, 3.22], r: 0.22, glass: true, panes: 2 }],
    led: { z: [-0.47, 0.47], y: [3.28, 3.44], r: 0.025, mode: 'led' },
    lamps: [
      { kind: 'round', z: -0.98, y: 1.64, r: 0.16, chrome: true },
      { kind: 'round', z: 0.98, y: 1.64, r: 0.16, chrome: true },
    ],
    pockets: [{ z: [-0.32, 0.32], y: [0.76, 1.00], r: 0.025 }],
    skirts: [{ pts: [[-0.16, 0.58], [0.02, 0.60], [0.02, 0.79], [-0.16, 0.81]], width: 2.46, color: 0x2a3038 }],
  },
  'seoul-vvvf': {
    cuts: [{ z: [-0.96, 0.96], y: [2.34, 3.22], r: 0.22, glass: true, panes: 2 }],
    led: { z: [-0.47, 0.47], y: [3.28, 3.44], r: 0.025, mode: 'led' },
    lamps: [
      { kind: 'rect', z: -0.98, y: 1.62, w: 0.34, h: 0.22 },
      { kind: 'rect', z: 0.98, y: 1.62, w: 0.34, h: 0.22 },
    ],
    pockets: [{ z: [-0.32, 0.32], y: [0.76, 1.00], r: 0.025 }],
    skirts: [{ pts: [[-0.16, 0.58], [0.02, 0.60], [0.02, 0.79], [-0.16, 0.81]], width: 2.46, color: 0x232a33 }],
  },
  /* ---------- 311000 뱀눈이: 타원형 붉은 링 베젤 + 2구 프로젝터 ---------- */
  baemnuni: {
    cuts: [{ z: [-0.96, 0.96], y: [2.16, 3.00], r: 0.15, glass: true, panes: 2 }],
    led: { z: [-0.53, 0.53], y: [3.072, 3.218], r: 0.02, mode: 'led' },
    lamps: [
      { kind: 'eye', z: -1.10, y: 1.94, rx: 0.075, ry: 0.095, tail: true },
      { kind: 'eye', z: 1.10, y: 1.94, rx: 0.075, ry: 0.095, tail: true },
      { kind: 'round', z: -0.92, y: 1.72, r: 0.105, chrome: true, twin: true },
      { kind: 'round', z: 0.92, y: 1.72, r: 0.105, chrome: true, twin: true },
    ],
    grilles: [
      { z: [-0.82, -0.56], y: [0.98, 1.10], r: 0.02, dir: 'h', n: 3 },
      { z: [0.56, 0.82], y: [0.98, 1.10], r: 0.02, dir: 'h', n: 3 },
    ],
    pockets: [{ z: [-0.38, 0.38], y: [0.905, 1.145], r: 0.03 }],
    skirts: [{ pts: [[-0.12, 0.62], [0.04, 0.64], [0.04, 0.83], [-0.12, 0.85]], width: 2.62, color: 0x252b32 }],
  },
  /* ---------- 311000 주둥이: 사각 쌍등 2구×2 돌출 하우징 ---------- */
  judungi: {
    cuts: [{ z: [-0.93, 0.93], y: [2.30, 3.14], r: 0.10, glass: true, panes: 2 }],
    led: { z: [-0.43, 0.43], y: [3.175, 3.295], r: 0.02, mode: 'led' },
    lamps: [
      { kind: 'twinbox', z0: [-0.97, -0.53], y: [1.60, 1.84], r: 0.07, projs: [{ z: -0.86, r: 0.080 }, { z: -0.62, r: 0.068 }], yc: 1.72 },
      { kind: 'twinbox', z0: [0.53, 0.97], y: [1.60, 1.84], r: 0.07, projs: [{ z: 0.62, r: 0.068 }, { z: 0.86, r: 0.080 }], yc: 1.72 },
    ],
    grilles: [
      { z: [-0.64, -0.24], y: [1.06, 1.19], r: 0.02, dir: 'v', n: 4 },
      { z: [0.24, 0.64], y: [1.06, 1.19], r: 0.02, dir: 'v', n: 4 },
    ],
    pockets: [{ z: [-0.42, 0.42], y: [0.86, 1.02], r: 0.025 }],
    skirts: [{ pts: [[-0.14, 0.60], [0.02, 0.62], [0.02, 0.81], [-0.14, 0.83]], width: 2.50, color: 0x252c34 }],
  },
  /* ---------- KTX-1 ---------- */
  ktx1: {
    cuts: [{ z: [-0.80, 0.80], y: [2.92, 3.44], r: 0.09, glass: true, panes: 2 }],
    slabs: [
      { z: [-1.32, -1.10], y: [2.72, 3.30], r: 0.07 },
      { z: [1.10, 1.32], y: [2.72, 3.30], r: 0.07 },
    ],
    led: null,
    lamps: [
      { kind: 'rect', z: -0.66, y: 2.10, w: 0.42, h: 0.17 },
      { kind: 'rect', z: 0.66, y: 2.10, w: 0.42, h: 0.17 },
    ],
    grilles: [{ z: [-0.22, 0.22], y: [1.94, 2.34], r: 0.04, dir: 'v', n: 5 }],
    hatches: [{ z: [-0.56, 0.56], y: [0.88, 1.84], r: 0.30, hinges: true, bolts: true, paint: true }],
    skirts: [{ pts: [[-1.55, 0.87], [-0.02, 0.90], [-0.12, 0.72], [-0.55, 0.54], [-1.55, 0.60]], width: 1.22, color: 0x3d434a }],
  },
  /* ---------- KTX-산천 ---------- */
  sancheon: {
    cuts: [{ z: [-0.85, 0.85], y: [2.43, 3.28], r: 0.13, glass: true, panes: 1 }],
    led: { z: [-0.37, 0.37], y: [3.11, 3.23], r: 0.02, mode: 'led', topOff: -0.006, planeOff: -0.028, backOff: -0.038, frameFw: 0.03, frameColor: 0x101419 },
    lamps: [
      { kind: 'bar', z: -0.99, y: 1.88, w: 0.34, h: 0.10, inset: true },
      { kind: 'bar', z: 0.99, y: 1.88, w: 0.34, h: 0.10, inset: true },
    ],
    hatches: [{ z: [-0.29, 0.29], y: [0.86, 1.34], r: 0.10, split: true, hinges: true, bolts: true, paint: true }],
    skirts: [{ pts: [[-1.10, 0.86], [-0.08, 0.92], [-0.10, 0.80], [-0.36, 0.62], [-0.72, 0.56], [-1.10, 0.66]], width: 0.98, color: 0x444b53 }],
  },
  /* ---------- SRT ---------- */
  srt: {
    cuts: [{ z: [-0.85, 0.85], y: [2.43, 3.28], r: 0.13, glass: true, panes: 1 }],
    led: { z: [-0.37, 0.37], y: [3.11, 3.23], r: 0.02, mode: 'led', topOff: -0.006, planeOff: -0.028, backOff: -0.038, frameFw: 0.03, frameColor: 0x101419 },
    lamps: [
      { kind: 'bar', z: -0.99, y: 1.88, w: 0.34, h: 0.10, inset: true },
      { kind: 'bar', z: 0.99, y: 1.88, w: 0.34, h: 0.10, inset: true },
    ],
    hatches: [{ z: [-0.29, 0.29], y: [0.86, 1.34], r: 0.10, split: true, hinges: true, bolts: true, paint: true }],
    skirts: [{ pts: [[-1.10, 0.86], [-0.08, 0.92], [-0.10, 0.80], [-0.36, 0.62], [-0.72, 0.56], [-1.10, 0.66]], width: 0.98, color: 0x444b53 }],
  },
  /* ---------- ITX-새마을 ---------- */
  'itx-saemaeul': {
    cuts: [{ z: [-0.86, 0.86], y: [2.64, 3.32], r: 0.10, glass: true, panes: 2 }],
    led: { z: [-0.40, 0.40], y: [3.37, 3.51], r: 0.02, mode: 'led', frameColor: 0x101419 },
    lamps: [
      { kind: 'bar', z: -0.90, y: 2.10, w: 0.30, h: 0.055, inset: true },
      { kind: 'bar', z: 0.90, y: 2.10, w: 0.30, h: 0.055, inset: true },
    ],
    markers: [
      { z: -1.06, y: 0.94, r: 0.040, red: true },
      { z: 1.06, y: 0.94, r: 0.040, red: true },
    ],
    hatches: [{ z: [-0.22, 0.22], y: [0.95, 1.25], r: 0.06, split: true, paint: true }],
    skirts: [{ pts: [[-1.25, 0.88], [-0.02, 0.92], [-0.10, 0.72], [-0.46, 0.54], [-1.25, 0.60]], width: 1.10, color: 0x30353b }],
  },
  /* ---------- ITX-청춘 ---------- */
  'itx-cheongchun': {
    cuts: [{ z: [-0.84, 0.84], y: [2.46, 3.20], r: 0.11, glass: true, panes: 2 }],
    led: { z: [-0.43, 0.43], y: [3.285, 3.435], r: 0.02, mode: 'led', frameColor: 0x101419 },
    lamps: [
      { kind: 'round', z: -0.99, y: 2.10, r: 0.085, chrome: true, black: true },
      { kind: 'round', z: 0.99, y: 2.10, r: 0.085, chrome: true, black: true },
      { kind: 'round', z: -0.99, y: 1.87, r: 0.070, chrome: true, black: true },
      { kind: 'round', z: 0.99, y: 1.87, r: 0.070, chrome: true, black: true },
      { kind: 'rect', z: -0.99, y: 1.66, w: 0.15, h: 0.09, tail: true },
      { kind: 'rect', z: 0.99, y: 1.66, w: 0.15, h: 0.09, tail: true },
    ],
    pockets: [{ z: [-0.46, 0.46], y: [0.88, 1.40], r: 0.06, coupler: true }],
    skirts: [{ pts: [[-0.95, 0.80], [-0.10, 0.84], [-0.20, 0.62], [-0.46, 0.50], [-0.95, 0.55]], width: 1.12, color: 0x5a6068 }],
  },
  /* ---------- ITX-마음 ---------- */
  'itx-maeum': {
    cuts: [{ z: [-0.86, 0.86], y: [2.55, 3.26], r: 0.13, glass: true, panes: 2 }],
    led: { z: [-0.37, 0.37], y: [3.36, 3.48], r: 0.02, mode: 'led', frameColor: 0x101419 },
    lamps: [
      { kind: 'bar', z: -0.96, y: 2.22, w: 0.30, h: 0.06, inset: true },
      { kind: 'bar', z: 0.96, y: 2.22, w: 0.30, h: 0.06, inset: true },
    ],
    hatches: [{ z: [-0.36, 0.36], y: [0.86, 1.38], r: 0.10, split: true, hinges: true, paint: true }],
    skirts: [{ pts: [[-1.15, 0.88], [-0.02, 0.92], [-0.10, 0.70], [-0.44, 0.54], [-1.15, 0.60]], width: 1.16, color: 0x353a41 }],
  },
};

export function getKit(style) {
  return FRONT_KITS[style] || FRONT_KITS.chojeohang;
}

/* 개구부 목록 → (z,y) 컷 판정 */
export function makeCutTester(cuts) {
  if (!cuts || !cuts.length) return null;
  const rs = cuts.map((c) => {
    const zc = (c.z[0] + c.z[1]) / 2, yc = (c.y[0] + c.y[1]) / 2;
    return { zc, yc, hw: (c.z[1] - c.z[0]) / 2, hh: (c.y[1] - c.y[0]) / 2, r: c.r || 0 };
  });
  return (z, y) => {
    for (const q of rs) {
      const dz = Math.max(0, Math.abs(z - q.zc) - (q.hw - q.r));
      const dy = Math.max(0, Math.abs(y - q.yc) - (q.hh - q.r));
      if (Math.abs(z - q.zc) <= q.hw && Math.abs(y - q.yc) <= q.hh && dz * dz + dy * dy <= q.r * q.r) return true;
    }
    return false;
  };
}

/* ==================== 지오메트리 도우미 ==================== */
function geoFromQuads(quads) {
  const pos = [];
  for (const q of quads) {
    const [a, b, c, d] = q;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function patchGeo(surfX, z0, z1, y0, y1, r, off, uvBox, n = 10) {
  const zc = (z0 + z1) / 2, yc = (y0 + y1) / 2, hw = (z1 - z0) / 2, hh = (y1 - y0) / 2;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = -1 + (2 * i) / n, v = -1 + (2 * j) / n;
    const [lz, ly] = rrMap(u, v, hw, hh, r);
    const z = zc + lz, y = yc + ly;
    pos.push(surfX(z, y) + off, y, z);
    if (uvBox === true) uv.push((z1 - z) / (z1 - z0), (y - y0) / (y1 - y0));
    else if (uvBox) uv.push((uvBox.zb - z) / (2 * uvBox.zb), (y - uvBox.y0) / (uvBox.y1 - uvBox.y0));
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + (n + 1), d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  if (uvBox) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* 둘레 루프 사이 벽면 */
function stripGeo(surfX, loopA, offA, loopB, offB) {
  const quads = [];
  const n = loopA.length;
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    const [za, ya] = loopA[k], [zb, yb] = loopA[k2];
    const [zc, yc] = loopB[k], [zd, yd] = loopB[k2];
    quads.push([
      [surfX(za, ya) + offA, ya, za], [surfX(zb, yb) + offA, yb, zb],
      [surfX(zd, yd) + offB, yd, zd], [surfX(zc, yc) + offB, yc, zc],
    ]);
  }
  return geoFromQuads(quads);
}

/* 표면을 따라가는 프레임 링 (개구부 테두리) — 윗면 + 바깥 턱 + 안쪽 벽(단차) */
function frameGeo(surfX, z0, z1, y0, y1, r, fw, topOff, bottomOff, inset = 0.02) {
  const inner = loopOf(z0 + inset, z1 - inset, y0 + inset, y1 - inset, Math.max(0.005, r - inset));
  const outer = loopOf(z0 - fw, z1 + fw, y0 - fw, y1 + fw, r + fw);
  const g1 = stripGeo(surfX, inner, topOff, outer, topOff);              // 윗면
  const g2 = stripGeo(surfX, outer, topOff, outer, -0.008);             // 바깥 턱(차체에 박히게)
  const g3 = stripGeo(surfX, inner, topOff, inner, bottomOff);          // 안쪽 벽 → 유리/개구부 깊이
  return mergeGeos([g1, g2, g3]);
}

function mergeGeos(list) {
  // position/normal 만 합치는 단순 병합 (비인덱스화)
  const pos = [], nor = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      if (n) nor.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    if (g !== g0) g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  if (nor.length) out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  return out;
}

/* 둥근 사각형 Shape (중심 0,0) */
function rrShape(w, h, r) {
  const s = new T.Shape();
  const hw = w / 2, hh = h / 2;
  r = Math.max(0.001, Math.min(r, hw, hh));
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.absarc(hw - r, -hh + r, r, -Math.PI / 2, 0, false);
  s.lineTo(hw, hh - r);
  s.absarc(hw - r, hh - r, r, 0, Math.PI / 2, false);
  s.lineTo(-hw + r, hh);
  s.absarc(-hw + r, hh - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-hw, -hh + r);
  s.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/* 로컬 좌표 규약: 도형 평면 (sx = -z, sy = y), 압출 z = +X.
   RotY(+90°): (sx,sy,sz) → (sz, sy, -sx)  ⇒ shape x=-z, extrude z=+x. */
const ROTY = new T.Matrix4().makeRotationY(Math.PI / 2);
const ROTZ_NEG = new T.Matrix4().makeRotationZ(-Math.PI / 2);   // Y축 → +X축
const ROTX_PI = new T.Matrix4().makeRotationX(Math.PI);
const T_ID = () => new T.Matrix4();

function ringExtrudeGeo(wOut, hOut, rOut, wIn, hIn, rIn, depth, bevel = 0.006) {
  const sh = rrShape(wOut, hOut, rOut);
  if (wIn > 0.004 && hIn > 0.004) sh.holes.push(rrShape(wIn, hIn, rIn));
  const g = new T.ExtrudeGeometry(sh, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 5,
  });
  g.applyMatrix4(ROTY);     // 이제 로컬 +X 로 압출됨 (0 .. depth)
  return g;
}
function slabExtrudeGeo(w, h, r, depth, bevel = 0.006) {
  return ringExtrudeGeo(w, h, r, 0, 0, 0, depth, bevel);
}

/* ==================== 메인: 전면 3D 키트 건설 ==================== */
export function buildFrontKit(ctx) {
  const { cfg, spec, stations, tipX, box, mats, parts, frontMat, g, ledMat, surfX } = ctx;
  const style = cfg.front.style;
  const kit = getKit(style);
  const tailCar = spec.nose === 'tail';
  const paintPlates = [];      // { geo(uv 포함) } → frontMat 메시
  const glassGeos = [];        // 앞유리 반사 유리 패치
  const ledGeos = [];          // 행선 LED 발광 면
  const B = { solid: [], metal: [], rubber: [], lens: [], emitW: [], emitR: [] };
  const add = (bucket, geo, matrix, color) => { B[bucket].push({ geo, matrix: matrix || T_ID(), color }); };

  const EMIT_W = 0xfff2d0, EMIT_R = 0xff3a22;
  const SEAL = 0x161b21, DARK = 0x0b0e12, STEEL = 0x4a525c;

  /* ---- 1) 앞유리: 프레임 링 + 리세스 반사 유리 + 창살대(분할 창) ---- */
  const RECESS = 0.062, FRAME_TOP = 0.024, FRAME_W = 0.052;
  const glassCuts = (kit.cuts || []).filter((c) => c.glass);
  for (const c of glassCuts) {
    const [z0, z1] = c.z, [y0, y1] = c.y, r = c.r || 0.05;
    // 패킹 프레임(고무) — 개구부 테두리에서 2.8cm 돌출, 안쪽 벽은 유리면(–6.2cm)까지 내려간다
    add('rubber', frameGeo(surfX, z0, z1, y0, y1, r, FRAME_W, FRAME_TOP, -RECESS, 0.014), null, SEAL);
    // 반사 유리 패치 (리세스)
    glassGeos.push(patchGeo(surfX, z0, z1, y0, y1, r, -RECESS, null, 12));
    // 2분할 창살대
    if (c.panes === 2) {
      const mw = 0.024, mTop = -RECESS + 0.030;
      const gTop = patchGeo(surfX, -mw, mw, y0 + 0.01, y1 - 0.01, 0.005, mTop, null, 3);
      const loop = loopOf(-mw, mw, y0 + 0.01, y1 - 0.01, 0.005, 2);
      const gWall = stripGeo(surfX, loop, mTop, loop, -RECESS);
      add('rubber', mergeGeos([gTop, gWall]), null, 0x0c1015);
    }
    // (옵션) 앞유리 속 행선 LED 는 아래 led 처리에서 같은 개구부 안에 배치
  }
  /* ---- 1b) 작은 면 위 유리 슬래브 (KTX-1 운전실 측면창 등) ---- */
  for (const s of kit.slabs || []) {
    const [z0, z1] = s.z, [y0, y1] = s.y, r = s.r || 0.04;
    add('rubber', frameGeo(surfX, z0, z1, y0, y1, r, 0.024, 0.016, -0.004, 0.008), null, SEAL);
    glassGeos.push(patchGeo(surfX, z0 + 0.008, z1 - 0.008, y0 + 0.008, y1 - 0.008, Math.max(0.01, r - 0.008), 0.010, null, 5));
  }

  /* ---- 2) 관통문 (1호선 평면 전면) ---- */
  if (kit.cuts && kit.cuts.some((c) => c.door) && kit.door) {
    const d = kit.door;
    const [dz0, dz1] = d.z, [dy0, dy1] = d.y;
    // 문틀 프레임
    add('rubber', frameGeo(surfX, dz0, dz1, dy0, dy1, 0.03, 0.042, 0.018, -0.06, 0.012), null, 0x1b2026);
    // 문짝 2장 (도색은 frontMat 정투영 UV 로 재사용)
    const win = { z: d.winZ, y: d.winY };
    const leafZ = [[dz0 - 0.005, -0.007], [0.007, dz1 + 0.005]];
    const leafFaceX = tipX - 0.012;      // 문짝 앞면: 차체면보다 1.2cm 안쪽
    const leafT = 0.05;
    const uvBox = box;
    for (let li = 0; li < 2; li++) {
      const [a, b] = leafZ[li];
      const sx0 = -b, sx1 = -a;              // shape x = -z
      const hw = (b - a) / 2, cxShape = (a + b) / 2;
      const hh = (dy1 - dy0 - 0.01) / 2, cy = (dy0 + dy1) / 2;
      const sh = rrShape(hw * 2, hh * 2, 0.016);
      // 문짝 창 개구부 (문짝 중심 기준 로컬 shape 좌표)
      const zw0 = li === 0 ? -win.z : 0.02, zw1 = li === 0 ? -0.02 : win.z;
      const holeGeo = new T.Path();
      const hcx = -((zw0 + zw1) / 2 - cxShape), hcy = (win.y[0] + win.y[1]) / 2 - cy;
      const hw2 = (zw1 - zw0) / 2, hh2 = (win.y[1] - win.y[0]) / 2, hr = 0.06;
      holeGeo.moveTo(hcx - hw2 + hr, hcy - hh2);
      holeGeo.lineTo(hcx + hw2 - hr, hcy - hh2);
      holeGeo.absarc(hcx + hw2 - hr, hcy - hh2 + hr, hr, -Math.PI / 2, 0, false);
      holeGeo.lineTo(hcx + hw2, hcy + hh2 - hr);
      holeGeo.absarc(hcx + hw2 - hr, hcy + hh2 - hr, hr, 0, Math.PI / 2, false);
      holeGeo.lineTo(hcx - hw2 + hr, hcy + hh2);
      holeGeo.absarc(hcx - hw2 + hr, hcy + hh2 - hr, hr, Math.PI / 2, Math.PI, false);
      holeGeo.lineTo(hcx - hw2, hcy - hh2 + hr);
      holeGeo.absarc(hcx - hw2 + hr, hcy - hh2 + hr, hr, Math.PI, Math.PI * 1.5, false);
      sh.holes.push(holeGeo);
      const geo = new T.ExtrudeGeometry(sh, { depth: leafT, bevelEnabled: false, curveSegments: 4 });
      // 로컬 (sx,sy,sz) → 월드 (x = sz + leafBackX, y = sy + cy, z = -sx + cxShape)
      geo.applyMatrix4(ROTY);
      geo.translate(leafFaceX - leafT, cy, cxShape);
      // 정투영 UV 재계산 (전면 도색 캔버스에서 문짝 색·띠를 그대로 받는다)
      const pos = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const z = pos.getZ(i), y = pos.getY(i);
        uv.setXY(i, (uvBox.zb - z) / (2 * uvBox.zb), (y - uvBox.y0) / (uvBox.y1 - uvBox.y0));
      }
      uv.needsUpdate = true;
      const m = new T.Mesh(geo, [frontMat, mats.doorSideMat]);
      g.add(m);
      // 문짝 창 유리 (문짝보다 2cm 안쪽)
      glassGeos.push(patchGeo(surfX, zw0 - 0.02, zw1 + 0.02, win.y[0] - 0.01, win.y[1] + 0.01, 0.05, -0.058, null, 4));
      // 손잡이 바 (세로 그립) + 브래킷
      const hz = (li === 0 ? -0.055 : 0.055);
      const hx = leafFaceX + 0.036, hy0 = d.handleY[0], hy1 = d.handleY[1], hr2 = 0.012;
      const hg = new T.CylinderGeometry(hr2, hr2, hy1 - hy0, 10);
      const hm = new T.Matrix4().makeTranslation(hx, (hy0 + hy1) / 2, hz);   // 세로 손잡이 바 (Y축)
      add('metal', hg, hm, 0xc9cfd5);
      for (const by of [hy0 + 0.06, hy1 - 0.06]) {
        const bg = new T.BoxGeometry(0.036, 0.024, 0.024);
        add('metal', bg, new T.Matrix4().makeTranslation(leafFaceX + 0.018, by, hz), 0xb9bfc6);
      }
    }
  }

  /* ---- 3) 행선 LED / 롤지 표시창 하우징 ---- */
  if (kit.led) {
    const L = kit.led;
    const [z0, z1] = L.z, [y0, y1] = L.y, r = L.r || 0.03;
    const topOff = L.topOff ?? 0.036, planeOff = L.planeOff ?? 0.007, backOff = L.backOff ?? 0.002;
    const fw = L.frameFw ?? 0.04;
    add('solid', frameGeo(surfX, z0, z1, y0, y1, r, fw, topOff, backOff, 0.012), null, L.frameColor ?? 0x151a20);
    add('solid', patchGeo(surfX, z0, z1, y0, y1, r, backOff - 0.0012, null, 4), null, 0x07090c);
    if (ledMat) ledGeos.push(patchGeo(surfX, z0 + 0.012, z1 - 0.012, y0 + 0.010, y1 - 0.010, Math.max(0.006, r - 0.008), planeOff, true, 6));
  }

  /* ---- 4) 전조등·미등 유닛 ---- */
  const surfaceTilt = 0; // (전면 부품은 +X 정렬; 곡면은 살짝 파묻히도록 -0.01 기본)
  const SINK = -0.012;
  function buildRoundUnit(z, y, r, o = {}) {
    const x0 = (o.baseX !== undefined ? o.baseX : surfX(z, y)) + (o.lift ?? 0) + SINK;
    const tail = !!(o.tail || tailCar);
    const emitB = tail ? 'emitR' : 'emitW';
    const lensCol = tail ? 0xe63a26 : 0x8ea6bd;
    // 하우징 컵 (어두운 원통) — 차체에 파묻힘
    add('solid', new T.CylinderGeometry(r + 0.03, r + 0.036, 0.085, 22, 1, true), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 - 0.025, y, z), ROTZ_NEG), o.black ? 0x0c1014 : 0x1a1f25);
    add('solid', new T.CircleGeometry(r + 0.032, 22), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 - 0.066, y, z), ROTY), 0x0a0d11);
    // 베젤 링 (크롬/검정) — Lathe 프로파일을 +X 축으로
    const pts = [
      V2(r + 0.004, 0.002), V2(r + 0.022, 0.008), V2(r + 0.030, 0.024),
      V2(r + 0.026, 0.042), V2(r + 0.008, 0.052), V2(r - 0.001, 0.048),
      V2(r + 0.005, 0.026), V2(r + 0.003, 0.006),
    ];
    const bez = new T.LatheGeometry(pts, 26);
    add(o.chrome === false || o.black ? 'solid' : 'metal', bez, new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0, y, z), ROTZ_NEG), o.black ? 0x14181d : 0xd2d8de);
    // 반사판 (발광 버킷 — 전조등 켜면 밝아진다)
    add(emitB, new T.CircleGeometry(r * 0.94, 22), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.010, y, z), ROTY), tail ? 0x5e1610 : 0x7e8792);
    // 프로젝터 코어(작은 반사컵) — 2구 옵션
    const proj = o.twin ? [{ dz: -r * 0.42, dr: r * 0.42 }, { dz: r * 0.42, dr: r * 0.42 }] : [{ dz: 0, dr: r * 0.46 }];
    for (const pj of proj) {
      add('solid', new T.TorusGeometry(pj.dr, r * 0.05, 8, 22), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.020, y, z + pj.dz), ROTY), 0x30363e);
      add(emitB, new T.CircleGeometry(pj.dr * 0.92, 16), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.018, y, z + pj.dz), ROTY), tail ? 0x7a1c12 : 0x8f98a2);
      add(tail ? 'lens' : 'lens', new T.SphereGeometry(pj.dr * 0.98, 16, 8, 0, TAU, 0, Math.PI / 2).scale(1, 0.55, 1), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.020, y, z + pj.dz), ROTZ_NEG), lensCol);
    }
    // 유리 렌즈 돔
    add('lens', new T.SphereGeometry(r * 0.92, 22, 10, 0, TAU, 0, Math.PI / 2).scale(1, 0.5, 1), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.022, y, z), ROTZ_NEG), lensCol);
    // 발광 링 (베젤 안쪽 홈)
    add(emitB, new T.TorusGeometry(r * 0.985, r * 0.055, 8, 28), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.040, y, z), ROTY), tail ? EMIT_R : EMIT_W);
    return x0;
  }

  function buildRectUnit(z, y, w, h, o = {}) {
    const x0 = (o.baseX !== undefined ? o.baseX : surfX(z, y)) + (o.lift ?? 0) + SINK;
    const tail = !!(o.tail || tailCar);
    const emitB = tail ? 'emitR' : 'emitW';
    const lensCol = tail ? 0xe63a26 : 0x8ea6bd;
    const r = Math.min(w, h) * 0.22;
    // 베젤 프레임 (도려낸 링 압출) — 앞으로 4cm 돌출
    const ring = ringExtrudeGeo(w + 0.05, h + 0.05, r + 0.02, w, h, r, 0.048, 0.006);
    add(o.bezelBucket || 'solid', ring, new T.Matrix4().makeTranslation(x0 - 0.012, y, z), o.bezelColor ?? 0x151a20);
    // 내부 검은 바닥
    add('solid', new T.BoxGeometry(0.008, h + 0.004, w + 0.004), new T.Matrix4().makeTranslation(x0 + 0.004, y, z), 0x080b0e);
    // 반사판 (발광) + 2개의 원형 반사컵
    const bar = new T.BoxGeometry(0.012, h * 0.28, w * 0.80);
    add(emitB, bar, new T.Matrix4().makeTranslation(x0 + 0.022, y, z), tail ? 0x6e1810 : 0x99a2ac);
    for (const sd of [-1, 1]) {
      add(emitB, new T.CircleGeometry(h * 0.30, 16), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.014, y, z + sd * w * 0.28), ROTY), tail ? 0x7a1c12 : 0x7e8792);
    }
    // 유리 커버 (돔형 슬라브)
    const cov = slabExtrudeGeo(w - 0.006, h - 0.006, Math.max(0.006, r - 0.004), 0.012, 0.005);
    add('lens', cov, new T.Matrix4().makeTranslation(x0 + 0.040, y, z), lensCol);
    // 렌즈 뒤 발광 스트립
    add(emitB, new T.BoxGeometry(0.010, h * 0.34, w * 0.86), new T.Matrix4().makeTranslation(x0 + 0.034, y, z), tail ? 0x7a1c12 : 0x9aa2ac);
    return x0;
  }

  function buildBarUnit(z, y, w, h, o = {}) {
    const x0 = (o.baseX !== undefined ? o.baseX : surfX(z, y)) + (o.lift ?? 0) + SINK;
    const tail = !!(o.tail || tailCar);
    const emitB = tail ? 'emitR' : 'emitW';
    const lensCol = tail ? 0xe63a26 : 0x9db4c8;
    // 홈(그루브) 프레임 — 어두운 테두리 안으로 들어간 슬롯
    const groove = ringExtrudeGeo(w + 0.05, h + 0.046, h * 0.5, w + 0.004, h + 0.004, h * 0.3, 0.026, 0.003);
    add('solid', groove, new T.Matrix4().makeTranslation(x0 - 0.012, y, z), o.grooveColor ?? 0x12161b);
    add('solid', new T.BoxGeometry(0.006, h + 0.008, w + 0.008), new T.Matrix4().makeTranslation(x0 + 0.010, y, z), 0x07090c);
    // 돌출 슬림 LED 바 — 렌즈 바 + 발광 코어
    const barLens = slabExtrudeGeo(w, h, h * 0.30, 0.012, 0.003);
    add('lens', barLens, new T.Matrix4().makeTranslation(x0 + 0.012, y, z), lensCol);
    add(emitB, new T.BoxGeometry(0.010, h * 0.55, w * 0.94), new T.Matrix4().makeTranslation(x0 + 0.026, y, z), tail ? 0x9a2416 : 0xd8dde3);
    return x0;
  }

  function buildTwinBox(L) {
    const [z0, z1] = L.z0, [y0, y1] = L.y, yc = L.yc, zc = (z0 + z1) / 2;
    const x0 = surfX(zc, yc) + SINK;
    const w = z1 - z0, h = y1 - y0;
    // 돌출 사각 하우징 셸
    const shell = slabExtrudeGeo(w + 0.02, h + 0.02, L.r + 0.01, 0.062, 0.010);
    add('solid', shell, new T.Matrix4().makeTranslation(x0 - 0.008, yc, zc), 0xa7aeb5);
    // 앞면 어두운 판 (2구가 들어가는 마스크)
    const face = slabExtrudeGeo(w - 0.02, h - 0.02, L.r, 0.012, 0.004);
    add('solid', face, new T.Matrix4().makeTranslation(x0 + 0.054, yc, zc), 0x191e24);
    // 하우징 안쪽 2구 프로젝터
    for (const p of L.projs) buildRoundUnit(p.z, yc, p.r, { baseX: x0 + 0.062, chrome: true, tail: tailCar || p.tail });
  }

  function buildEyeUnit(L) {
    const z = L.z, y = L.y, rx = L.rx, ry = L.ry;
    const x0 = surfX(z, y) + SINK;
    const tail = !!(L.tail || tailCar);
    // 어두운 타원 하우징 베이스
    const base = new T.CircleGeometry(1, 26).scale(rx + 0.03, ry + 0.03, 1);
    add('solid', base.clone().applyMatrix4(ROTY), new T.Matrix4().makeTranslation(x0, y, z), 0x10141a);
    // 검은 테두리 링
    const ringDark = new T.TorusGeometry(1, 0.14, 8, 30).scale(rx + 0.022, ry + 0.022, 1);
    ringDark.applyMatrix4(ROTY);
    add('solid', ringDark, new T.Matrix4().makeTranslation(x0 + 0.010, y, z), 0x0c1015);
    // 붉은 링 발광 베젤
    const ringRed = new T.TorusGeometry(1, 0.105, 10, 32).scale(rx, ry, 1);
    ringRed.applyMatrix4(ROTY);
    add(tail ? 'emitR' : 'emitW', ringRed, new T.Matrix4().makeTranslation(x0 + 0.032, y, z), tail ? EMIT_R : EMIT_W);
    // 붉은 렌즈 링 커버
    const ringLens = new T.TorusGeometry(1, 0.12, 8, 32).scale(rx, ry, 1);
    ringLens.applyMatrix4(ROTY);
    add('lens', ringLens, new T.Matrix4().makeTranslation(x0 + 0.030, y, z), tail ? 0xe63a26 : 0x8ea6bd);
    // 내부 프로젝터 (2구)
    add(tail ? 'emitR' : 'emitW', new T.CircleGeometry(Math.min(rx, ry) * 0.42, 16), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.014, y, z - rx * 0.36), ROTY), tail ? 0x9a2416 : 0xfff1cf);
    add(tail ? 'emitR' : 'emitW', new T.CircleGeometry(Math.min(rx, ry) * 0.42, 16), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.014, y, z + rx * 0.36), ROTY), tail ? 0x9a2416 : 0xfff1cf);
    add('lens', new T.SphereGeometry(Math.min(rx, ry) * 0.44, 14, 8, 0, TAU, 0, Math.PI / 2).scale(1, 0.5, 1), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.016, y, z), ROTZ_NEG), tail ? 0xff4a36 : 0xb9cde0);
  }

  function buildDrl(L) {
    const z = L.z, y = L.y, w = L.w, h = L.h;
    const x0 = surfX(z, y) + SINK;
    // 얇은 수직 슬롯 하우징
    const ring = ringExtrudeGeo(w + 0.03, h + 0.03, 0.012, w, h, 0.008, 0.024, 0.003);
    add('solid', ring, new T.Matrix4().makeTranslation(x0 - 0.010, y, z), 0x14181d);
    // 돌출 슬림 LED 막대
    const bar = slabExtrudeGeo(w * 0.86, h * 0.96, 0.008, 0.016, 0.003);
    add('lens', bar, new T.Matrix4().makeTranslation(x0 + 0.012, y, z), 0xc8dcf0);
    add('emitW', new T.BoxGeometry(0.010, h * 0.8, w * 0.5), new T.Matrix4().makeTranslation(x0 + 0.032, y, z), 0xeaf4ff);
  }

  function buildMarker(L) {
    const z = L.z, y = L.y, r = L.r;
    const x0 = surfX(z, y) + SINK;
    add('solid', new T.CircleGeometry(r + 0.02, 16), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0, y, z), ROTY), 0x11151a);
    const ring = new T.TorusGeometry(r + 0.008, r * 0.24, 8, 20);
    add('solid', ring, new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.014, y, z), ROTY), 0x2a3037);
    add(L.red ? 'emitR' : 'emitW', new T.CircleGeometry(r * 0.9, 16), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.010, y, z), ROTY), L.red ? 0xb62a1c : 0xfff1cf);
    add('lens', new T.SphereGeometry(r * 0.92, 14, 7, 0, TAU, 0, Math.PI / 2).scale(1, 0.55, 1), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(x0 + 0.014, y, z), ROTZ_NEG), L.red ? 0xe63a26 : 0x8ea6bd);
  }

  for (const L of kit.lamps || []) {
    if (L.kind === 'round') buildRoundUnit(L.z, L.y, L.r, L);
    else if (L.kind === 'rect') buildRectUnit(L.z, L.y, L.w, L.h, L);
    else if (L.kind === 'bar') buildBarUnit(L.z, L.y, L.w, L.h, L);
    else if (L.kind === 'twinbox') buildTwinBox(L);
    else if (L.kind === 'eye') buildEyeUnit(L);
    else if (L.kind === 'drl') buildDrl(L);
  }
  for (const M of kit.markers || []) buildMarker(M);

  /* ---- 5) 그릴 / 통풍구 (실제 3D 루버 슬랫 + 어두운 내부 공동) ---- */
  for (const G of kit.grilles || []) {
    const [z0, z1] = G.z, [y0, y1] = G.y, r = G.r || 0.03;
    const zc = (z0 + z1) / 2, yc = (y0 + y1) / 2;
    const x0 = surfX(zc, yc) + SINK;
    add('solid', frameGeo(surfX, z0, z1, y0, y1, r, 0.032, 0.022, -0.05, 0.01), null, 0x1a1f25);
    add('solid', patchGeo(surfX, z0, z1, y0, y1, r, -0.045, null, 4), null, 0x05070a);
    const n = G.n || 4, w = z1 - z0, h = y1 - y0;
    if (G.dir === 'v') {
      for (let i = 0; i < n; i++) {
        const zz = z0 + (w * (i + 0.5)) / n;
        const slat = new T.BoxGeometry(0.030, h - 0.03, Math.max(0.012, w / n * 0.26));
        add('solid', slat, new T.Matrix4().makeTranslation(x0 + 0.004, yc, zz), 0x3b434d);
        add('solid', new T.BoxGeometry(0.018, h - 0.03, Math.max(0.012, w / n * 0.26)), new T.Matrix4().makeTranslation(x0 + 0.022, yc, zz), 0x59626d);
      }
    } else {
      for (let i = 0; i < n; i++) {
        const yy = y0 + (h * (i + 0.5)) / n;
        const slat = new T.BoxGeometry(0.030, Math.max(0.012, h / n * 0.28), w - 0.03);
        add('solid', slat, new T.Matrix4().makeTranslation(x0 + 0.004, yy, zc), 0x3b434d);
        add('solid', new T.BoxGeometry(0.018, Math.max(0.012, h / n * 0.28), w - 0.03), new T.Matrix4().makeTranslation(x0 + 0.022, yy, zc), 0x59626d);
      }
    }
  }

  /* ---- 6) 커플러 해치 (단차 있는 분리 쉘 + 간극) / 수납구 ---- */
  for (const H of kit.hatches || []) {
    const [z0, z1] = H.z, [y0, y1] = H.y, r = H.r || 0.08;
    const gap = 0.012, off = 0.024;
    const plates = H.split
      ? [[z0 + gap, -gap / 2], [gap / 2, z1 - gap]]
      : [[z0 + gap, z1 - gap]];
    for (const [a, b] of plates) {
      const pg = patchGeo(surfX, a, b, y0 + gap, y1 - gap, Math.max(0.01, r - gap), off, box, 12);
      paintPlates.push(pg);
      // 측면 두께 벽 (단차)
      const lp = loopOf(a, b, y0 + gap, y1 - gap, Math.max(0.01, r - gap), 4);
      add('solid', stripGeo(surfX, lp, off, lp, -0.006), null, 0x2c3239);
    }
    if (H.hinges) {
      for (const f of [0.22, 0.78]) {
        const zz = z0 + (z1 - z0) * f;
        const hx = surfX(zz, y1) + off + 0.008;
        add('metal', new T.BoxGeometry(0.034, 0.040, 0.085), new T.Matrix4().makeTranslation(hx, y1 - 0.008, zz), 0x8c949c);
        add('metal', new T.CylinderGeometry(0.012, 0.012, 0.095, 8).rotateZ(Math.PI / 2), new T.Matrix4().makeTranslation(hx + 0.014, y1 - 0.008, zz), 0xb6bdc4);
      }
    }
    if (H.bolts) {
      for (const bz of [z0 + 0.075, z1 - 0.075]) for (const by of [y0 + 0.09, y1 - 0.11]) {
        add('metal', new T.CylinderGeometry(0.013, 0.013, 0.012, 8).rotateZ(Math.PI / 2), new T.Matrix4().makeTranslation(surfX(bz, by) + off + 0.004, by, bz), 0x9aa2aa);
      }
    }
  }
  /* 커플러 수납구 (열린 포켓 + 연결기) */
  for (const P of kit.pockets || []) {
    const [z0, z1] = P.z, [y0, y1] = P.y, r = P.r || 0.03;
    const zc = (z0 + z1) / 2, yc = (y0 + y1) / 2;
    add('rubber', frameGeo(surfX, z0, z1, y0, y1, r, 0.05, 0.022, -0.085, 0.02), null, 0x191d22);
    add('solid', patchGeo(surfX, z0, z1, y0, y1, r, -0.082, null, 4), null, 0x05070a);
    const x0 = surfX(zc, yc);
    // 연결기 헤드 (어두운 금속) — 수납구 안쪽에 매달린 형상
    add('metal', new T.CylinderGeometry(0.055, 0.06, 0.16, 12).rotateX(Math.PI / 2), new T.Matrix4().makeTranslation(x0 - 0.030, yc - 0.01, zc), 0x4a515a);
    add('solid', new T.BoxGeometry(0.085, 0.14, 0.15), new T.Matrix4().makeTranslation(x0 - 0.004, yc, zc), 0x2b3138);
    add('metal', new T.CylinderGeometry(0.03, 0.03, 0.045, 10).rotateZ(Math.PI / 2), new T.Matrix4().makeTranslation(x0 + 0.012, yc, zc), 0x6a727b);
    if (P.coupler) {
      // 점퍼 콘센트 2개 (좌우)
      for (const sd of [-1, 1]) add('metal', new T.BoxGeometry(0.04, 0.07, 0.07), new T.Matrix4().makeTranslation(x0 - 0.045, y1 - 0.12, zc + sd * (z1 - z0) * 0.28), 0x3d434b);
    }
  }

  /* ---- 7) 하부 스커트 / 배장기 (x-y 프로파일 압출) ---- */
  for (const S of kit.skirts || []) {
    const pts = S.pts;   // [xOffsetFromTip, y] 오목/볼록 프로파일
    const sh = new T.Shape();
    pts.forEach(([px, py], i) => (i ? sh.lineTo(px, py) : sh.moveTo(px, py)));
    sh.closePath();
    const geo = new T.ExtrudeGeometry(sh, { depth: S.width, bevelEnabled: false });
    geo.translate(tipX, 0, -S.width / 2);
    add('solid', geo, null, S.color || 0x2a3037);
  }

  /* ---- 8) 버킷 → 메시 ---- */
  const BUCKET_MAT = { solid: 'frontSolidMat', metal: 'frontMetalMat', rubber: 'frontRubberMat', lens: 'frontLensMat', emitW: 'frontEmitWMat', emitR: 'frontEmitRMat' };
  for (const key of Object.keys(B)) {
    if (!B[key].length) continue;
    const mat = mats[BUCKET_MAT[key]];
    if (!mat) continue;
    const geo = mergeTransformed(B[key]);
    const mesh = new T.Mesh(geo, mat);
    if (key === 'lens') mesh.renderOrder = 4;
    if (key === 'emitW' || key === 'emitR') mesh.renderOrder = 3;
    g.add(mesh);
  }
  if (paintPlates.length) {
    for (const pg of paintPlates) {
      const m = new T.Mesh(pg, frontMat);
      g.add(m);
    }
  }
  if (glassGeos.length) {
    const geo = mergeGeos(glassGeos);
    const mesh = new T.Mesh(geo, mats.windshieldMat);
    mesh.renderOrder = 2;
    g.add(mesh);
    parts.frontGlassMeshes = (parts.frontGlassMeshes || 0) + 1;
  }
  if (ledGeos.length && ledMat) {
    const geo = mergeGeosUv(ledGeos);
    const mesh = new T.Mesh(geo, ledMat);
    mesh.renderOrder = 3;
    g.add(mesh);
  }
  // 장식/검수용 카운트
  parts.frontKit = (parts.frontKit || 0) + 1;
}

function mergeGeosUv(list) {
  const pos = [], nor = [], uv = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      if (n) nor.push(n.getX(i), n.getY(i), n.getZ(i));
      if (u) uv.push(u.getX(i), u.getY(i));
    }
    if (g !== g0) g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  if (nor.length) out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  if (uv.length) out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return out;
}

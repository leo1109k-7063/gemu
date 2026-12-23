/* =========================================================
   gemu 철도 3D 쇼케이스 — 열차 3D 모델 빌더 (실물 비율 리모델링판)
   · 차체: 초타원 단면 로프트 + 제어점 스플라인 유선형 노즈(낮게 깔린 멀티 스테이션)
   · 전면: 평면 캡(평면형 전면) / 로프트 곡면 패치(유선형 전면) 위 3D 입체
     전면유리(곡면 패치)·검정 마스크·전조등 베젤/렌즈·행선 LED 돌출 박스·와이퍼·핸드레일
   · 측면: 3D 창틀·출입문 프레임·반사 유리 패널
   · 하부: 대차(차륜 인스턴싱·브레이크 디스크·코일스프링)·연결기·스커트·벨로우즈
   · 지붕: 냉방기 루버·팬 그릴·덕트·팬터그래프(전차선 접촉 정밀)
   ========================================================= */
import * as T from '../landing/vendor/three.module.min.js';
import { getCarSpecs, getDoorCenters, getLiveryBands, colorAt } from './data.js?v=20261223trains6';
import * as TX from './textures.js?v=20261223trains6';
import { BoxBatch, CylBatch, mergeTransformed } from './batch.js?v=20261223trains5';
import { getKit, makeCutTester, makeSurfX, buildFrontKit } from './front3d.js?v=20261223trains5';

const TAU = Math.PI * 2;
export const GAP = 0.62;
export const CONTACT_Y = 5.16;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V3 = (x, y, z) => new T.Vector3(x, y, z);
const UP = new T.Vector3(0, 1, 0);
const UNIT_BOX = new T.BoxGeometry(1, 1, 1);
const UNIT_CYL = new T.CylinderGeometry(0.5, 0.5, 1, 12);
const QUAT_Z_TO_Y = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2);

/* 와이퍼 공유 지오메트리 (차량마다 새로 만들지 않는다 — 지오메트리 수 절감) */
const _sharedGeo = (g) => { g.userData.shared = true; return g; };
const WIPER_GEO = {
  cap: _sharedGeo(new T.CylinderGeometry(0.040, 0.046, 0.034, 12)),
  arm: _sharedGeo(new T.BoxGeometry(0.022, 0.20, 0.022)),
  joint: _sharedGeo(new T.BoxGeometry(0.030, 0.042, 0.034)),
  holder: _sharedGeo(new T.BoxGeometry(0.018, 1, 0.016)),
  blade: _sharedGeo(new T.BoxGeometry(0.014, 1, 0.034)),
  lip: _sharedGeo(new T.BoxGeometry(0.010, 0.96, 0.010)),
  clip: _sharedGeo(new T.BoxGeometry(0.030, 0.022, 0.046)),
};
const GLASS_RECESS = 0.062;

function matBar(a, b, t) {
  const len = a.distanceTo(b) || 0.001;
  const q = new T.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize());
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return new T.Matrix4().compose(mid, q, new T.Vector3(t, len, t));
}
function matCyl(x, y, z, r, h, q = null) {
  return new T.Matrix4().compose(V3(x, y, z), q || new T.Quaternion(), new T.Vector3(r * 2, h, r * 2));
}
function matBox(x, y, z, sx, sy, sz, q = null) {
  return new T.Matrix4().compose(V3(x, y, z), q || new T.Quaternion(), new T.Vector3(sx, sy, sz));
}

/* ---------------- 초타원 단면 ---------------- */
function ringPoint(u, sec) {
  const phi = -Math.PI / 2 + u * TAU;
  const cs = Math.cos(phi), sn = Math.sin(phi);
  const e = 2 / sec.n;
  return [
    sec.w * Math.sign(cs) * Math.pow(Math.abs(cs), e),
    sec.cy + sec.h * Math.sign(sn) * Math.pow(Math.abs(sn), e),
  ];
}

function buildLoft(stations, colorFn, Nu = 56) {
  const Nv = stations.length;
  const pos = [], col = [], uv = [], idx = [];
  const c = new T.Color();
  for (let i = 0; i < Nv; i++) {
    const s = stations[i];
    for (let j = 0; j <= Nu; j++) {
      const u = j / Nu;
      const [z, y] = ringPoint(u, s);
      pos.push(s.x, y, z);
      c.set(colorFn(y, z, s.x, i, s));
      col.push(c.r, c.g, c.b);
      uv.push(u, i / (Nv - 1));
    }
  }
  for (let i = 0; i < Nv - 1; i++) {
    for (let j = 0; j < Nu; j++) {
      const a = i * (Nu + 1) + j, b = a + 1, d = (i + 1) * (Nu + 1) + j, cc = d + 1;
      idx.push(a, d, b, b, d, cc);
    }
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geom.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  return { geom, stations };
}

function buildCap(station, front, colorHex) {
  const Nu = 40;
  const pos = [], idx = [];
  pos.push(station.x, station.cy, 0);
  for (let j = 0; j <= Nu; j++) {
    const [z, y] = ringPoint(j / Nu, station);
    pos.push(station.x, y, z);
  }
  for (let j = 0; j < Nu; j++) {
    if (front) idx.push(0, j + 2, j + 1);
    else idx.push(0, j + 1, j + 2);
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  const mat = new T.MeshLambertMaterial({ color: colorHex, side: T.FrontSide });
  return new T.Mesh(geom, mat);
}

/* 노즈 끝단 캡 — 정면(+X)에서 본 2D 캔버스(z,y)를 정투영
   U(z) = (zb − z)/(2zb): 정면에서 볼 때 +z 가 화면 왼쪽 → 글자가 좌우 반전되지 않는다.
   중심 삼각팬 대신 격자(quad grid)로 만든다 — 팬 꼭짓점 주변의 밉맵 파생값 단절로 생기던 톱니 아티팩트 제거 */
function buildCapGeo(station, box, N = 60, cutTest = null) {
  const n = Math.max(2.2, station.n);
  const pos = [], uv = [], idx = [];
  const U = (z) => clamp((box.zb - z) / (2 * box.zb), 0, 1);
  const V = (y) => clamp((y - box.y0) / (box.y1 - box.y0), 0, 1);
  const X0 = station.x;
  const zs = new Float32Array((N + 1) * (N + 1)), ys = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) {
    const v = -1 + 2 * (j / N);
    for (let i = 0; i <= N; i++) {
      const u = -1 + 2 * (i / N);
      const s = Math.pow(Math.pow(Math.abs(u), n) + Math.pow(Math.abs(v), n), 1 / n);
      const k = s > 1 ? 1 / s : 1;          // 초타원 밖은 경계로 끌어당긴다
      const z = u * k * station.w;
      const y = station.cy + v * k * station.h;
      pos.push(X0, y, z);
      uv.push(U(z), V(y));
      zs[j * (N + 1) + i] = z; ys[j * (N + 1) + i] = y;
    }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + (N + 1), d = c + 1;
    if (cutTest) {
      const cz = (zs[a] + zs[b] + zs[c] + zs[d]) / 4, cy = (ys[a] + ys[b] + ys[c] + ys[d]) / 4;
      if (cutTest(cz, cy)) continue;         // 앞유리 등 개구부 — 실제로 도려낸다
    }
    idx.push(a, c, b, b, c, d);
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  return geom;
}

/* 노즈 로프트 — 바탕 색(버텍스 컬러) 대신 정면 정투영(z,y) UV 를 입힌다 */
function buildLoftPlanar(stations, box, Nu = 84, cutTest = null) {
  const Nv = stations.length;
  const pos = [], uv = [], idx = [];
  const U = (z) => clamp((box.zb - z) / (2 * box.zb), 0, 1);
  const V = (y) => clamp((y - box.y0) / (box.y1 - box.y0), 0, 1);
  const zs = new Float32Array(Nv * (Nu + 1)), ys = new Float32Array(Nv * (Nu + 1));
  for (let i = 0; i < Nv; i++) {
    const s = stations[i];
    for (let j = 0; j <= Nu; j++) {
      const [z, y] = ringPoint(j / Nu, s);
      pos.push(s.x, y, z);
      uv.push(U(z), V(y));
      zs[i * (Nu + 1) + j] = z; ys[i * (Nu + 1) + j] = y;
    }
  }
  for (let i = 0; i < Nv - 1; i++) for (let j = 0; j < Nu; j++) {
    const a = i * (Nu + 1) + j, b = a + 1, d = (i + 1) * (Nu + 1) + j, cc = d + 1;
    if (cutTest) {
      const cz = (zs[a] + zs[b] + zs[d] + zs[cc]) / 4, cy = (ys[a] + ys[b] + ys[d] + ys[cc]) / 4;
      if (cutTest(cz, cy)) continue;         // 개구부는 로프트에서도 실제로 도려낸다
    }
    idx.push(a, d, b, b, d, cc);
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  const sample = (u, v) => {
    const fi = clamp(v, 0, 1) * (Nv - 1);
    const i0 = Math.min(Math.floor(fi), Nv - 2), t = fi - i0;
    const s0 = stations[i0], s1 = stations[i0 + 1];
    const sec = { x: lerp(s0.x, s1.x, t), w: lerp(s0.w, s1.w, t), h: lerp(s0.h, s1.h, t), cy: lerp(s0.cy, s1.cy, t), n: lerp(s0.n, s1.n, t) };
    const [z, y] = ringPoint(u, sec);
    return { x: sec.x, y, z };
  };
  return { geom, sample, stations };
}

/* 와이퍼 기준값 (style 별) — zs: 좌우 피벗 z, y: 유리 하단, len: 블레이드 길이, rot: 초기 기울기 */
const WIPER_DEF = {
  _default: { y: 2.40, zs: [-0.52, 0.52], len: 0.62, rot: 0.42 },
  chojeohang: { y: 2.42, zs: [0.34, 0.34], len: 0.60, rot: 0.50, glassTop: 3.24 },
  'seoul-cho': { y: 2.42, zs: [0.34, 0.34], len: 0.60, rot: 0.50, glassTop: 3.24 },
  jungjeohang: { y: 2.40, zs: [0.36, 0.36], len: 0.64, rot: 0.50, glassTop: 3.26 },
  sinjeohang: { y: 2.36, zs: [-0.52, 0.52], len: 0.66, rot: 0.40, glassTop: 3.24 },
  napjak: { y: 2.38, zs: [-0.56, 0.56], len: 0.66, rot: 0.40, glassTop: 3.22 },
  cube: { y: 2.40, zs: [-0.50, 0.50], len: 0.62, rot: 0.40, glassTop: 3.18 },
  judungi: { y: 2.28, zs: [-0.50, 0.50], len: 0.62, rot: 0.42, glassTop: 3.34 },
  donggeuli: { y: 2.36, zs: [-0.50, 0.50], len: 0.62, rot: 0.42, glassTop: 3.22 },
  baemnuni: { y: 2.16, zs: [-0.48, 0.48], len: 0.64, rot: 0.42, glassTop: 3.00 },
  'seoul-round': { y: 2.30, zs: [-0.50, 0.50], len: 0.62, rot: 0.42, glassTop: 3.22 },
  'seoul-gaej': { y: 2.30, zs: [-0.50, 0.50], len: 0.62, rot: 0.42, glassTop: 3.22 },
  'seoul-vvvf': { y: 2.30, zs: [-0.50, 0.50], len: 0.62, rot: 0.42, glassTop: 3.22 },
  ktx1: { y: 2.86, zs: [-0.42, 0.42], len: 0.48, rot: 0.32, glassTop: 3.48 },
  sancheon: { y: 2.40, zs: [-0.44, 0.44], len: 0.52, rot: 0.32, glassTop: 3.30 },
  srt: { y: 2.44, zs: [-0.44, 0.44], len: 0.52, rot: 0.32, glassTop: 3.30 },
  'itx-saemaeul': { y: 2.42, zs: [-0.40, 0.40], len: 0.46, rot: 0.32, glassTop: 3.34 },
  'itx-cheongchun': { y: 2.42, zs: [-0.42, 0.42], len: 0.50, rot: 0.32, glassTop: 3.22 },
  'itx-maeum': { y: 2.12, zs: [-0.46, 0.46], len: 0.50, rot: 0.32, glassTop: 3.28 },
};

/* ---------------- 노즈 제어점: [t, wFrac, topFrac, botFrac, n] ---------------- */
const NOSE_DEFS = {
  /* 평면형 1호선 전면 */
  flat: { flatCap: true, cap: 0.12, cp: [[0, 1, 1, 0, 4.2], [0.5, 1, 0.999, 0, 4.3], [0.8, 0.998, 0.995, 0, 4.6], [0.94, 0.985, 0.985, 0.003, 5.0], [1, 0.96, 0.98, 0.01, 5.3]] },
  boxy: { flatCap: true, cap: 0.10, cp: [[0, 1, 1, 0, 4.2], [0.55, 1, 1, 0, 4.3], [0.85, 0.994, 0.995, 0, 4.6], [1, 0.96, 0.98, 0.008, 4.9]] },
  sloped: { flatCap: true, cap: 0.12, cp: [[0, 1, 1, 0, 4.2], [0.4, 0.998, 0.998, 0, 4.1], [0.7, 0.985, 0.985, 0.004, 4.2], [0.88, 0.955, 0.99, 0.012, 4.5], [1, 0.93, 0.975, 0.02, 4.8]] },
  cube: { flatCap: true, cap: 0.10, cp: [[0, 1, 1, 0, 4.2], [0.5, 0.998, 0.998, 0, 4.3], [0.8, 0.985, 0.985, 0, 4.7], [0.94, 0.956, 0.985, 0.006, 5.1], [1, 0.93, 0.972, 0.014, 5.4]] },
  /* 둥근 1호선 전면 */
  round:        { cap: 0.14, tip: { w: [0.99, 0.97, 0.93, 0.86, 0.76, 0.66, 0.56], h: [0.995, 0.975, 0.93, 0.86, 0.77, 0.68, 0.60], n: [0.97, 0.95, 0.92, 0.89, 0.86, 0.83, 0.80], f: [0.18, 0.36, 0.54, 0.70, 0.84, 0.94, 1.0] }, cp: [[0, 1, 1, 0, 4.4], [0.25, 0.996, 0.982, 0, 4.1], [0.5, 0.975, 0.930, 0.004, 3.7], [0.72, 0.93, 0.84, 0.010, 3.25], [0.88, 0.84, 0.72, 0.022, 2.9], [0.97, 0.75, 0.63, 0.036, 2.65], [1, 0.71, 0.59, 0.045, 2.55]] },
  snake:        { flatCap: true, cap: 0.12, cp: [[0, 1, 1, 0, 4.4], [0.40, 0.999, 0.998, 0, 4.35], [0.70, 0.994, 0.988, 0, 4.25], [0.87, 0.975, 0.965, 0.003, 4.0], [0.95, 0.93, 0.93, 0.008, 3.6], [1, 0.86, 0.885, 0.015, 3.15]] },
  /* 주둥이 — 충돌흡수장치가 돌출된 평면형 4세대 전면 (둥근 네모 캡) */
  snout:        { flatCap: true, cap: 0.10, cp: [[0, 1, 1, 0, 4.4], [0.30, 0.998, 0.996, 0, 4.35], [0.58, 0.992, 0.985, 0, 4.5], [0.78, 0.972, 0.960, 0.006, 4.75], [0.90, 0.948, 0.938, 0.015, 5.0], [0.97, 0.930, 0.925, 0.022, 5.15], [1, 0.915, 0.915, 0.028, 5.3]] },
  'seoul-round':{ cap: 0.14, tip: { w: [0.99, 0.97, 0.93, 0.86, 0.76, 0.66, 0.56], h: [0.995, 0.975, 0.93, 0.86, 0.77, 0.68, 0.60], n: [0.97, 0.95, 0.92, 0.89, 0.86, 0.83, 0.80], f: [0.18, 0.36, 0.54, 0.70, 0.84, 0.94, 1.0] }, cp: [[0, 1, 1, 0, 4.4], [0.32, 0.996, 0.981, 0, 4.1], [0.6, 0.972, 0.918, 0.004, 3.6], [0.8, 0.92, 0.80, 0.012, 3.15], [0.92, 0.83, 0.68, 0.026, 2.85], [0.98, 0.75, 0.59, 0.038, 2.65], [1, 0.71, 0.555, 0.046, 2.6]] },
  /* 고속철·ITX 유선형 — 끝단은 작은 점이 아니라 납작한 타원 캡으로 마감 */
  ktx1:     { cap: 0.22, tip: { w: [0.995, 0.975, 0.945, 0.90, 0.84, 0.76, 0.64], h: [0.995, 0.975, 0.94, 0.89, 0.82, 0.73, 0.62], n: [0.97, 0.95, 0.92, 0.89, 0.86, 0.83, 0.80], f: [0.18, 0.36, 0.54, 0.70, 0.84, 0.94, 1.0] }, cp: [[0, 1, 1, 0, 4.4], [0.08, 1, 0.994, 0, 4.3], [0.20, 0.985, 0.958, 0, 4.0], [0.34, 0.95, 0.872, 0, 3.7], [0.48, 0.90, 0.748, 0.004, 3.4], [0.62, 0.83, 0.61, 0.010, 3.1], [0.74, 0.74, 0.48, 0.016, 2.85], [0.85, 0.63, 0.372, 0.025, 2.65], [0.93, 0.52, 0.30, 0.035, 2.5], [0.98, 0.42, 0.255, 0.045, 2.4], [1, 0.35, 0.238, 0.052, 2.35]] },
  sancheon: { cap: 0.26, tip: { w: [0.995, 0.98, 0.95, 0.90, 0.84, 0.75, 0.64], h: [0.995, 0.98, 0.94, 0.88, 0.80, 0.74, 0.68], n: [0.97, 0.95, 0.92, 0.88, 0.85, 0.82, 0.80], f: [0.18, 0.36, 0.54, 0.70, 0.84, 0.94, 1.0] }, cp: [[0, 1, 1, 0, 4.4], [0.06, 1, 0.998, 0, 4.4], [0.14, 0.992, 0.975, 0, 4.25], [0.24, 0.968, 0.930, 0, 3.95], [0.36, 0.928, 0.850, 0, 3.6], [0.48, 0.878, 0.740, 0.003, 3.25], [0.60, 0.812, 0.612, 0.010, 2.9], [0.72, 0.722, 0.478, 0.016, 2.6], [0.83, 0.612, 0.330, 0.020, 2.4], [0.92, 0.500, 0.235, 0.022, 2.25], [0.97, 0.400, 0.195, 0.024, 2.15], [1, 0.300, 0.170, 0.028, 2.1]] },
  'itx-v':          { cap: 0.16, tip: { w: [0.995, 0.985, 0.965, 0.935, 0.89, 0.83, 0.74], h: [0.995, 0.985, 0.96, 0.93, 0.88, 0.81, 0.72], n: [0.97, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96], f: [0.18, 0.36, 0.54, 0.70, 0.84, 0.94, 1.0] }, cp: [[0, 1, 1, 0, 4.4], [0.14, 0.99, 0.962, 0, 4.1], [0.32, 0.955, 0.845, 0, 3.6], [0.52, 0.885, 0.665, 0.005, 3.1], [0.70, 0.79, 0.505, 0.012, 2.9], [0.86, 0.655, 0.375, 0.028, 3.0], [0.95, 0.545, 0.30, 0.042, 3.3], [1, 0.47, 0.262, 0.052, 3.6]] },
  'itx-cheongchun': { cap: 0.15, tip: { w: [0.995, 0.98, 0.955, 0.92, 0.87, 0.80, 0.68], h: [0.995, 0.98, 0.95, 0.91, 0.85, 0.78, 0.66], n: [0.97, 0.95, 0.93, 0.91, 0.90, 0.89, 0.88], f: [0.18, 0.36, 0.54, 0.70, 0.84, 0.94, 1.0] }, cp: [[0, 1, 1, 0, 4.4], [0.15, 0.995, 0.968, 0, 4.2], [0.34, 0.96, 0.86, 0, 3.7], [0.55, 0.89, 0.68, 0.005, 3.2], [0.74, 0.77, 0.52, 0.015, 2.85], [0.88, 0.63, 0.40, 0.03, 2.6], [0.96, 0.52, 0.32, 0.045, 2.45], [1, 0.44, 0.285, 0.055, 2.4]] },
  'itx-maeum':      { cap: 0.17, tip: { w: [0.995, 0.985, 0.96, 0.925, 0.87, 0.80, 0.70], h: [0.995, 0.985, 0.955, 0.915, 0.86, 0.78, 0.68], n: [0.97, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96], f: [0.18, 0.36, 0.54, 0.70, 0.84, 0.94, 1.0] }, cp: [[0, 1, 1, 0, 4.4], [0.12, 0.995, 0.978, 0, 4.2], [0.28, 0.97, 0.905, 0, 3.9], [0.45, 0.925, 0.77, 0, 3.5], [0.62, 0.86, 0.60, 0.008, 3.15], [0.78, 0.755, 0.45, 0.02, 2.9], [0.90, 0.63, 0.335, 0.038, 3.0], [0.97, 0.53, 0.285, 0.05, 3.3], [1, 0.47, 0.262, 0.06, 3.6]] },
};

/* =========================================================
   노즈 스테이션 생성 — 제어점 사이를 3차 에르미트로 매끄럽게 보간
   ========================================================= */
function sampleDef(cp, t) {
  const n = cp.length;
  if (t <= cp[0][0]) return cp[0].slice(1);
  if (t >= cp[n - 1][0]) return cp[n - 1].slice(1);
  let i = 0;
  while (i < n - 2 && t > cp[i + 1][0]) i++;
  const a = cp[i], b = cp[i + 1];
  const h = b[0] - a[0];
  const u = (t - a[0]) / h;
  const out = [];
  for (let k = 1; k <= 4; k++) {
    const pa = cp[Math.max(0, i - 1)], pb = cp[Math.min(n - 1, i + 2)];
    const ma = i === 0 ? 0 : ((b[k] - pa[k]) / (b[0] - pa[0])) * h;
    const mb = i + 1 === n - 1 ? 0 : ((pb[k] - a[k]) / (pb[0] - a[0])) * h;
    const u2 = u * u, u3 = u2 * u;
    out.push((2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * ma + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * mb);
  }
  return out;
}

function buildNoseStations(kind, bodyX1, L, noseLen, bodyW, roofY, floorY) {
  const def = NOSE_DEFS[kind] || NOSE_DEFS.boxy;
  const capLen = Math.min(def.cap, noseLen * 0.3);
  const span = noseLen - capLen;
  const mainN = 32;
  const spanH = Math.max(0.2, roofY - floorY);
  const commuterRound=kind==='round'||kind==='seoul-round';
  const regional=kind.startsWith('itx-');
  // A rounded driver's cab is not a train-shaped cone. Keep broad shoulder and
  // lower mask on commuter/ITX stock; only the high-speed power cars taper deeply.
  const club=(wf,tf,bf,t)=>{
    if(commuterRound)return [1-(1-wf)*.42,1-(1-tf)*.38,bf*.50];
    if(regional){
      const k=kind==='itx-v'?.52:kind==='itx-cheongchun'?.58:.46;
      return [1-(1-wf)*k,1-(1-tf)*k,bf*.65];
    }
    return [wf,tf,bf];
  };
  const stations = [];
  const mk = (t, x, wf, tf, bf, nn) => {
    const top = floorY + tf * spanH, bot = floorY + bf * spanH;
    const cy = (top + bot) / 2, h = Math.max(0.02, (top - bot) / 2);
    return { x, w: Math.max(0.03, bodyW * wf), h, cy, n: Math.max(2.2, nn), t, top, bot };
  };
  for (let i = 0; i <= mainN; i++) {
    const t = i / mainN;
    const [wf, tf, bf, nn] = sampleDef(def.cp, t);
    const [ww,tt,bb]=club(wf,tf,bf,t);
    stations.push(mk(t, bodyX1 + t * span, ww, tt, bb, (commuterRound||regional)?Math.max(3.5,nn):nn));
  }
  const tip = stations[stations.length - 1];
  const tTip = tip.t;
  // 둥근 끝단 마감: 평면 전면은 넓은 평평한 캡을 남기고, 유선형 노즈는 납작한 타원 캡(def.tip)으로 매끄럽게 모은다
  const flatCap = !!def.flatCap;
  const W_F = def.tip ? def.tip.w : (flatCap ? [0.997, 0.985, 0.95, 0.87] : [0.99, 0.96, 0.88, 0.72, 0.46, 0.14, 0.04]);
  const H_F = def.tip ? def.tip.h : (flatCap ? [0.999, 0.996, 0.985, 0.965] : [0.995, 0.97, 0.91, 0.77, 0.52, 0.20, 0.06]);
  const N_F = def.tip ? def.tip.n : (flatCap ? [0.98, 0.94, 0.90, 0.85] : [0.97, 0.94, 0.90, 0.87, 0.83, 0.79, 0.75]);
  const fracs = def.tip ? def.tip.f : (flatCap ? [0.28, 0.58, 0.84, 1.0] : [0.17, 0.35, 0.52, 0.68, 0.82, 0.93, 1.0]);
  const tipTop = tip.cy + tip.h, tipBot = tip.cy - tip.h;
  const tipCy = tip.cy, tipH = tip.h, tipW = tip.w, tipN = tip.n;
  for (let k = 0; k < fracs.length; k++) {
    const f = fracs[k];
    const cy = (tipTop + tipBot) / 2;
    const isBroad=commuterRound||regional;
    const h = tipH * (isBroad ? 1-(1-H_F[k])*.36 : H_F[k]);
    const w = tipW * (isBroad ? 1-(1-W_F[k])*.35 : flatCap?1-(1-W_F[k])*.45:W_F[k]);
    const n = Math.max(2.2, tipN * N_F[k]);
    stations.push({
      x: bodyX1 + span + capLen * f, w, h, cy: cy + (tipCy - cy) * 0.2,
      n, t: tTip + f * capLen / Math.max(0.3, noseLen) + f * 0.02,
      top: cy + h, bot: cy - h,
    });
  }
  return { stations, capLen, span, tEnd: stations[stations.length - 1].t };
}

/* =========================================================
   팬터그래프 — 전차선 접촉 높이 정밀(접촉 시 탄소판 상면 = CONTACT_Y - 14mm)
   ========================================================= */
function buildPantograph(type, roofY, parts, mats) {
  const g = new T.Group();
  g.position.y = roofY;
  const topLocal = Math.max(0.35, CONTACT_Y - roofY - 0.014);
  const CARBON_T = 0.03;
  const carbonY = topLocal - CARBON_T / 2;
  const headY = topLocal - CARBON_T - 0.035;
  const STEEL = 0x9aa2ab, INS = 0xdcd9d0, CARBON = 0x2a2d31;
  const P = [];
  const bar = (a, b, t, color) => P.push({ geo: UNIT_BOX, matrix: matBar(a, b, t), color });
  const cyl = (x, y, z, r, h, color) => P.push({ geo: UNIT_CYL, matrix: matCyl(x, y, z, r, h), color });
  // 애자 4개 + 베이스 프레임 (지붕에 밀착)
  for (const sx of [-0.52, 0.52]) for (const sz of [-0.44, 0.44]) {
    cyl(sx, 0.07, sz, 0.06, 0.14, INS);
    cyl(sx, 0.145, sz, 0.075, 0.025, 0xd0ccc0);
  }
  for (const sz of [-0.44, 0.44]) P.push({ geo: UNIT_BOX, matrix: matBox(0, 0.17, sz, 1.46, 0.05, 0.08), color: STEEL });
  for (const sx of [-0.52, 0.52]) P.push({ geo: UNIT_BOX, matrix: matBox(sx, 0.17, 0, 0.07, 0.05, 0.96), color: STEEL });
  if (type === 'diamond') {
    const midY = 0.22 + (headY - 0.26) * 0.5;
    for (const sz of [-0.40, 0.40]) {
      for (const sd of [-1, 1]) {
        bar(V3(0, 0.21, sz), V3(sd * 0.72, midY, sz), 0.034, STEEL);
        bar(V3(sd * 0.72, midY, sz), V3(0, headY, sz), 0.030, STEEL);
      }
      bar(V3(-0.40, midY, sz), V3(0.40, midY, sz), 0.024, STEEL);
    }
    bar(V3(-0.72, midY, -0.40), V3(-0.72, midY, 0.40), 0.028, STEEL);
    bar(V3(0.72, midY, -0.40), V3(0.72, midY, 0.40), 0.028, STEEL);
    for (const sz of [-0.40, 0.40]) for (const sd of [-1, 1]) bar(V3(sd * 0.2, 0.22, sz), V3(sd * 0.5, midY * 0.58, sz), 0.018, STEEL);
  } else {
    const knee = V3(0.32, 0.22 + (headY - 0.24) * 0.62, 0);
    for (const sz of [-0.34, 0.34]) {
      bar(V3(-0.44, 0.21, sz), V3(knee.x, knee.y, sz), 0.04, STEEL);
      bar(V3(knee.x, knee.y, sz), V3(0.0, headY, sz), 0.032, STEEL);
      bar(V3(-0.14, 0.23, sz), V3(knee.x * 0.56, knee.y * 0.62, sz), 0.02, STEEL);
    }
    bar(V3(knee.x, knee.y, -0.34), V3(knee.x, knee.y, 0.34), 0.03, STEEL);
  }
  // 집전판 — 탄소 접촉판 상면이 정확히 topLocal
  for (const bx of [-0.11, 0.11]) {
    P.push({ geo: UNIT_BOX, matrix: matBox(bx, headY, 0, 0.10, 0.045, 1.62), color: STEEL });
    P.push({ geo: UNIT_BOX, matrix: matBox(bx, carbonY, 0, 0.085, CARBON_T, 1.50), color: CARBON });
    // 끝단 혼(horn) — 살짝 아래로 꺾인 마감
    for (const sd of [-1, 1]) P.push({ geo: UNIT_BOX, matrix: matBox(bx, headY - 0.03, sd * 0.84, 0.085, 0.05, 0.16), color: STEEL });
  }
  P.push({ geo: UNIT_BOX, matrix: matBox(0, headY, 0, 0.36, 0.03, 0.06), color: STEEL });
  P.push({ geo: UNIT_BOX, matrix: matBox(0, headY + 0.005, -0.62, 0.035, 0.03, 0.035), color: STEEL });
  P.push({ geo: UNIT_BOX, matrix: matBox(0, headY + 0.005, 0.62, 0.035, 0.03, 0.035), color: STEEL });
  const merged = new T.Mesh(mergeTransformed(P), mats.vertexLambert);
  g.add(merged);
  // 접촉 스파크
  const spark = new T.Sprite(new T.SpriteMaterial({
    map: mats.glowTex, color: 0xbfe6ff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
  }));
  spark.position.set(0, topLocal + 0.06, 0); spark.scale.set(0.9, 0.9, 1);
  g.add(spark);
  parts.pantos.push({ group: g, spark, phase: Math.random() * 10 });
  return g;
}

/* =========================================================
   차량 1량 건설
   ========================================================= */
function buildCar(cfg, spec, cx, parts, mats, opts) {
  const g = new T.Group();
  g.position.x = cx;
  const L = spec.len, w = spec.w, h = spec.h, cy = spec.cy, bodyN = spec.n;
  const livery = getLiveryBands(cfg, spec);
  const colorFnBody = (y) => colorAt(y, livery);
  const noseLen = spec.nose !== 'none' ? cfg.nose.len : 0;
  const capKind = spec.nose !== 'none' ? (NOSE_DEFS[cfg.nose.kind] ? cfg.nose.kind : 'boxy') : null;
  const capLen = capKind ? Math.min(NOSE_DEFS[capKind].cap, noseLen * 0.3) : 0;
  const bodyX0 = -L / 2, bodyX1 = L / 2 - noseLen;
  const roofY = cy + h, floorY = cy - h;
  const flip = spec.nose === 'tail';
  const xf = (x, y, z) => (flip ? [cx - x, y, -z] : [x + cx, y, z]);
  const boxes = parts.boxes, cyls = parts.cyls;
  const addBox = (x, y, z, sx, sy, sz, color) => { const p = xf(x, y, z); boxes.add(p[0], p[1], p[2], sx, sy, sz, color); };
  const addBoxQ = (x, y, z, sx, sy, sz, color, quat) => { const p = xf(x, y, z); boxes.add(p[0], p[1], p[2], sx, sy, sz, color, quat); };
  const addBar = (a, b, t, color) => { const A = xf(a.x, a.y, a.z), B = xf(b.x, b.y, b.z); boxes.bar(V3(A[0], A[1], A[2]), V3(B[0], B[1], B[2]), t, color); };
  const addCyl = (x, y, z, r, hh, color, quat = null) => { const p = xf(x, y, z); cyls.add(p[0], p[1], p[2], r, hh, color, quat); };

  /* --- 차체 로프트 --- */
  const bodyStations = [
    { x: bodyX0, w, h, cy, n: bodyN, t: 0 },
    { x: bodyX1, w, h, cy, n: bodyN, t: 1 },
  ];
  const sideZ=y=>w*Math.pow(Math.max(0,1-Math.pow(clamp(Math.abs((y-cy)/h),0,1),bodyN)),1/bodyN);
  // Split at paint edges to prevent the old interpolated rainbow-like stripes.
  const yLevels=new Set([floorY,roofY]);
  for(let i=1;i<80;i++)yLevels.add(floorY+(roofY-floorY)*i/80);
  for(const y of [livery.roofY,...livery.bands.flatMap(b=>[b.y0,b.y1])]){
    if(y>floorY&&y<roofY){yLevels.add(y-.0005);yLevels.add(y+.0005);}
  }
  const ys=[...yLevels].sort((a,b)=>a-b),pos=[],cols=[],idx=[],normals=[];
  const ccol=new T.Color();
  for(const sd of [1,-1]){
    for(let i=0;i<ys.length-1;i++){
      const y0=ys[i],y1=ys[i+1],z0=sd*sideZ(y0),z1=sd*sideZ(y1),b=pos.length/3;
      pos.push(bodyX0,y0,z0,bodyX1,y0,z0,bodyX1,y1,z1,bodyX0,y1,z1);
      for(const y of [y0,y0,y1,y1]){
        ccol.set(colorFnBody(y));cols.push(ccol.r,ccol.g,ccol.b);
        const slope=(sideZ(Math.min(roofY,y+.001))-sideZ(Math.max(floorY,y-.001)))/.002;
        const n=V3(0,-slope,sd).normalize();normals.push(n.x,n.y,n.z);
      }
      if(sd===1)idx.push(b,b+1,b+2,b,b+2,b+3);else idx.push(b,b+2,b+1,b,b+3,b+2);
    }
  }
  const shell=new T.BufferGeometry();shell.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  shell.setAttribute('color',new T.Float32BufferAttribute(cols,3));shell.setAttribute('normal',new T.Float32BufferAttribute(normals,3));shell.setIndex(idx);
  g.add(new T.Mesh(shell,mats.bodyMat));
  g.add(buildCap({ x: bodyX0, w, h, cy, n: bodyN }, false, '#1f2328'));
  if (spec.nose === 'none') g.add(buildCap({ x: bodyX1, w, h, cy, n: bodyN }, true, '#1f2328'));

  /* --- 노즈 + 전면 --- */
  if (spec.nose !== 'none') {
    const { stations } = buildNoseStations(capKind, bodyX1, L, noseLen, w, roofY, floorY);
    stations[0].n=bodyN;
    // 앞차·뒷차가 같은 전면 캔버스·재질을 공유한다
    const fcKey = cfg.front.style + '|' + cfg.dest + '|' + cfg.number;
    const cache = opts.frontCache || (opts.frontCache = {});
    if (!cache[fcKey]) {
      const ft = TX.makeFrontTexture(cfg, spec);
      const mkTex = (cv) => { const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
      cache[fcKey] = {
        box: ft.box,
        frontMat: new T.MeshPhysicalMaterial({
          map: mkTex(ft.cv), roughness: 0.36, metalness: 0.08, clearcoat: 0.8, clearcoatRoughness: 0.18, envMapIntensity: 1.0,
        }),
        ledMat: new T.MeshBasicMaterial({ map: mkTex(TX.makeFrontLedTexture(cfg)), toneMapped: false, fog: false }),
      };
    }
    const fc = cache[fcKey];
    const box = fc.box;
    const frontMat = fc.frontMat;
    const kit = getKit(cfg.front.style);
    const cutTest = makeCutTester(kit.cuts || []);
    const flatFront0 = !!(NOSE_DEFS[capKind] && NOSE_DEFS[capKind].flatCap);
    const surfX = makeSurfX(stations, flatFront0 ? { yMin: floorY - 0.16, hw: w - 0.14 } : null);
    const tipX = L / 2;
    const isTail = spec.nose === 'tail';
    // 노즈 곡면 — 순수 도색(z,y) 정투영 텍스처. 개구부(앞유리·관통문)는 실제로 도려낸다
    // 평면 캡 차량은 캡에서만, 유선형 차량은 로프트에서만 개구부를 도려낸다
    const noseLoft = buildLoftPlanar(stations, box, 84, flatFront0 ? null : cutTest);
    g.add(new T.Mesh(noseLoft.geom, frontMat));
    const last = stations[stations.length - 1];
    const capGeo = buildCapGeo(last, box, 64, flatFront0 ? cutTest : null);
    g.add(new T.Mesh(capGeo, frontMat));

    // ===== 전면 3D 입체 키트 (프레임·리세스 유리·LED 하우징·전조등·그릴·해치·관통문·범퍼) =====
    buildFrontKit({ cfg, spec, stations, tipX, box, frontMat, g, surfX, ledMat: kit.led ? fc.ledMat : null, mats, parts });

    // 전조등 글로우 스프라이트 — 3D 렌즈 위에서 퍼지는 실제 발광 헤일로
    const flatFront = !!(NOSE_DEFS[capKind] && NOSE_DEFS[capKind].flatCap);
    (cfg.front.lamps || []).forEach((l) => {
      parts.lampMats.push({ mat: mats.frontEmitWMat, tail: isTail || !!l.tail });
      const glow = new T.Sprite(new T.SpriteMaterial({
        map: mats.glowTex, color: l.tail ? 0xff4a30 : 0xfff0c0, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
      }));
      glow.position.set(surfX(l.z, l.y) + 0.24, l.y, l.z);
      const gs = Math.max(0.75, (l.w || 0.2) * 3.0);
      glow.scale.set(gs, gs, 1);
      g.add(glow);
      parts.glowSprites.push({ sprite: glow, tail: isTail || !!l.tail });
    });

    // 와이퍼 — 유리 표면(리세스 –6.2cm)에 블레이드가 1~2cm 밀착하는 3D 와이퍼
    const WD = WIPER_DEF[cfg.front.style] || WIPER_DEF._default;
    const nw = Math.min(2, cfg.front.wipers | 0);
    const wZs = nw === 1 ? [WD.zs[0]] : [WD.zs[0], WD.zs[1]];
    for (let i = 0; i < nw; i++) {
      const wz = wZs[i];
      const wx = surfX(wz, WD.y) - GLASS_RECESS;      // 유리면 x
      const pivot = new T.Group();
      pivot.position.set(wx + 0.006, WD.y, wz);
      const cap = new T.Mesh(WIPER_GEO.cap, mats.wiperMat);
      cap.rotation.z = Math.PI / 2; cap.position.x = 0.006; pivot.add(cap);
      const arm = new T.Mesh(WIPER_GEO.arm, mats.wiperMat);
      arm.position.set(0.012, 0.075, 0); pivot.add(arm);
      const joint = new T.Mesh(WIPER_GEO.joint, mats.wiperMat);
      joint.position.set(0.014, 0.195, 0); pivot.add(joint);
      const bMid = 0.13 + WD.len * 0.38;
      const holder = new T.Mesh(WIPER_GEO.holder, mats.wiperMat);
      holder.position.set(0.016, bMid, 0); holder.scale.y = WD.len; pivot.add(holder);
      const blade = new T.Mesh(WIPER_GEO.blade, mats.wiperMat);
      blade.position.set(0.022, bMid, 0); blade.scale.y = WD.len; pivot.add(blade);
      const lip = new T.Mesh(WIPER_GEO.lip, mats.wiperMat);
      lip.position.set(0.026, bMid, 0.022); lip.scale.y = WD.len; pivot.add(lip);
      for (const fy of [-0.30, 0.0, 0.30]) {
        const clip = new T.Mesh(WIPER_GEO.clip, mats.wiperMat);
        clip.position.set(0.016, bMid + WD.len * fy, 0); pivot.add(clip);
      }
      const baseRot = (i === 0 ? 1 : -1) * WD.rot;
      pivot.rotation.x = baseRot;
      g.add(pivot);
      parts.wipers.push({ pivot, base: baseRot, phase: i * 1.3, amp: 0.30, sweep: 1, axis: 'x' });
    }

    // 사이드 미러(카메라 포드) — 운전실 앞 모서리 양옆
    {
      for (const sd of [-1, 1]) {
        if (flatFront) {
          const my = Math.min(roofY - 0.62, WD.y + 0.52);
          const bx = tipX - 0.02, bz = sd * w * 0.78;
          const oz = bz + sd * 0.24, ox = bx - 0.07;
          addBox(bx - 0.02, my, bz + sd * 0.10, 0.036, 0.036, 0.22, 0x23282e);
          addBox(ox, my + 0.01, oz, 0.085, 0.20, 0.075, 0x1e2329);
          addBox(ox + 0.045, my + 0.01, oz, 0.012, 0.15, 0.055, 0x8fa3b5);
        } else {
          const my = WD.y + 0.48;
          const bz = sd * w * 0.78, by = my;
          const bx = surfX(bz, by);
          const oz = sd * w * 0.90, ox = bx - 0.05;
          addBar(V3(bx - 0.01, by, bz), V3(ox, by + 0.01, oz), 0.028, 0x23282e);
          addBox(ox, by + 0.01, oz, 0.065, 0.15, 0.065, 0x1e2329);
          addBox(ox + 0.036, by + 0.01, oz, 0.012, 0.11, 0.048, 0x8fa3b5);
        }
      }
    }
    // 앞유리 상단 바이저(챙)
    if (flatFront && WD.glassTop) {
      addBox(tipX + 0.012, WD.glassTop + 0.036, 0, 0.085, 0.042, 2.24, 0x15191e);
    }

    /* 하부 스커트 — 노즈 밑으로만 */
    addBox(bodyX1 + noseLen * 0.30, 0.66, 0, noseLen * 0.55, 0.20, w * 1.42, 0x23272c);
    addBox(bodyX1 + noseLen * 0.02, 0.63, 0, 0.26, 0.40, w * 1.86, 0x23272c);

    /* 운전실 (앞차) — 전면 캡 평면 앞으로 튀어나오지 않게 cabEnd 안쪽에만 둔다 */
    if (spec.nose === 'front') {
      const cabEnd = bodyX1 + Math.min(1.05, Math.max(0.6, noseLen - capLen - 0.05));
      const dashTex = new T.CanvasTexture(TX.makeInstrumentTexture(cfg));
      dashTex.colorSpace = T.SRGBColorSpace;
      const dashMat = new T.MeshPhongMaterial({ map: dashTex, shininess: 20, emissive: 0x223344, emissiveMap: dashTex, emissiveIntensity: 0.55 });
      parts.cabDashMat = dashMat;
      addBox(cabEnd - 0.45, 1.86, 0, 0.9, 0.96, 2.3, 0x262c33);
      addBox(cabEnd - 0.32, 2.38, 0, 0.60, 0.07, 2.34, 0x1d2228);   // 천장판 — 평면 캡(x=tipX)과 같은 평면에 닿아 z-파이팅 하지 않게 안쪽으로
      const dashG = new T.Group();
      dashG.position.set(cabEnd - 0.65, 2.9, 0);
      dashG.rotation.y = -Math.PI / 2;
      const dash = new T.Mesh(new T.PlaneGeometry(2.26, 0.64), dashMat);
      dash.rotation.x = -0.22;
      dashG.add(dash);
      g.add(dashG);
      for (const [zz, colr] of [[0.66, 0x2f343a], [-0.66, 0xa5202a]]) {
        addBox(cabEnd - 0.20, 2.46, zz, 0.2, 0.1, 0.16, 0x262c33);
        addBoxQ(cabEnd - 0.22, 2.62, zz, 0.045, 0.3, 0.045, colr, new T.Quaternion().setFromEuler(new T.Euler(0, 0, 0.28)));
        addBox(cabEnd - 0.28, 2.77, zz, 0.085, 0.085, 0.085, 0x1d2228);
      }
      addBox(bodyX1 + 0.12, 3.42, 0, 0.16, 0.28, 2.55, 0x262c33);
      for (const sz of [-1, 1]) {
        addBoxQ(bodyX1 + 0.16, 2.9, sz * 1.2, 0.16, 1.3, 0.24, 0x262c33, new T.Quaternion().setFromEuler(new T.Euler(sz * 0.16, 0, 0)));
        addBox(bodyX1 - 0.55, 2.38, sz * (w - 0.11), 1.5, 2.35, 0.08, 0x262c33);
      }
      addBox(bodyX1 - 0.5, 3.42, 0, 1.9, 0.07, 2.5, 0xb9bfc5);
      const cabLight = new T.Mesh(new T.BoxGeometry(1.2, 0.03, 0.16), mats.lampWhiteMat);
      cabLight.position.set(bodyX1 - 0.45, 3.37, 0); g.add(cabLight);
      addBox(bodyX1 - 1.95, 2.25, 0, 0.1, 2.6, 2.62, 0x262c33);
      parts.cabLocal = { eye: V3(bodyX1 - 0.6, 2.95, 0), look: V3(bodyX1 + 8, 2.55, 0) };
    }
  }

  /* --- 측면 스트립 --- */
  const doorCenters = getDoorCenters(cfg, spec);
  const st = TX.makeSideTexture(cfg, spec, doorCenters);
  const sideTex = new T.CanvasTexture(st.cv);
  sideTex.colorSpace = T.SRGBColorSpace; sideTex.anisotropy = 4;
  const sideMat = new T.MeshPhysicalMaterial({
    map: sideTex, transparent: true, depthWrite: false, roughness: 0.32, metalness: 0.1,
    clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 1.0,
    emissive: new T.Color('#ffdba4'), emissiveIntensity: 0, emissiveMap: sideTex,
  });
  parts.sideMats.push(sideMat);
  const xa = bodyX0, xb = bodyX1;
  for (const sd of [1, -1]) {
    const geo = new T.BufferGeometry(), ps=[],uv=[],ix=[];
    const u0=(xa+L/2)/L,u1=(xb+L/2)/L, ya=Math.max(floorY+.025,st.yb),yb=Math.min(roofY-.025,st.yt);
    for(let i=0;i<=64;i++){
      const y=lerp(ya,yb,i/64),z=sd*(sideZ(y)+.014),v=(y-st.yb)/(st.yt-st.yb);
      ps.push(xa,y,z,xb,y,z);uv.push(u0,v,u1,v);
      if(i){const a=(i-1)*2,b=a+1,c=a+2,d=a+3;if(sd===1)ix.push(a,b,c,b,d,c);else ix.push(a,c,b,b,c,d);}
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(ps,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();
    const m = new T.Mesh(geo, sideMat);
    m.renderOrder = 1;
    g.add(m);
  }

  /* --- 측면 3D 창틀·유리·출입문 프레임 --- */
  const winRects = TX.getSideWindows(cfg, spec, doorCenters);
  for (const sd of [1, -1]) {
    const zFrame = sd * (w + 0.03);
    for (const r of winRects) {
      const ww = r.x1 - r.x0, hh = r.y1 - r.y0, xc = (r.x0 + r.x1) / 2, yc = (r.y0 + r.y1) / 2;
      const metro=cfg.cat==='line1',trim=metro?0x30353a:0x151b21;
      for(const y of [r.y0,r.y1])addBox(xc,y,sd*(sideZ(y)+.023),ww+.055,.027,.032,trim);
      // Vertical jambs follow the curved shell in four short sections.
      for(const x of [r.x0,r.x1])for(let k=0;k<4;k++){
        const y=lerp(r.y0,r.y1,(k+.5)/4);
        addBox(x,y,sd*(sideZ(y)+.024),.028,hh/4+.005,.035,trim);
      }
      if(metro&&/^k1000|^s1000-cho/.test(cfg.id)){
        const y=r.y0+hh*.66;addBox(xc,y,sd*(sideZ(y)+.024),ww,.022,.034,0x565e65);
      }
    }
    // 출입문 프레임
    for (const d of doorCenters) {
      const dw = spec.doorW, dh = spec.doorH, dy = spec.doorY0;
      addBox(d - dw / 2 - 0.04, dy + dh / 2, zFrame, 0.075, dh + 0.08, 0.07, 0x1b2026);
      addBox(d + dw / 2 + 0.04, dy + dh / 2, zFrame, 0.075, dh + 0.08, 0.07, 0x1b2026);
      addBox(d, dy + dh + 0.04, zFrame, dw + 0.15, 0.075, 0.07, 0x1b2026);
      addBox(d, dy - 0.02, sd * (w + 0.035), dw + 0.16, 0.045, 0.085, 0x2b3138);
    }
  }

  /* --- 출입문 (차량별 InstancedMesh) --- */
  if (doorCenters.length) {
    const dtex = new T.CanvasTexture(TX.makeDoorLeafTexture(cfg, spec, spec.doorW, spec.doorH, spec.doorY0));
    dtex.colorSpace = T.SRGBColorSpace;
    const dmat = new T.MeshStandardMaterial({ map: dtex, roughness: 0.34, metalness: 0.12, envMapIntensity: 0.9 });
    const leafW = spec.doorW / 2 - 0.008;
    const leafGeo = new T.BoxGeometry(leafW, spec.doorH, 0.05);
    const items = [];
    for (const d of doorCenters) for (const sd of [1, -1]) for (const k of [-1, 1]) {
      items.push({ x0: d + k * leafW / 2, dir: k, side: sd, y: spec.doorY0 + spec.doorH / 2, z0: sd * (w + 0.014) });
    }
    const inst = new T.InstancedMesh(leafGeo, dmat, items.length);
    inst.frustumCulled = false;
    const qId = new T.Quaternion();
    const qFlip = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
    parts.doorSets.push({ mesh: inst, items, qId, qFlip });
    g.add(inst);
  }

  /* --- 지붕 설비 --- */
  const isStream = cfg.window.style === 'stream';
  const isLoco=spec.carType==='loco'||(cfg.cat==='highspeed'&&spec.nose!=='none');
  const isOld=/^k1000|^s1000-cho/.test(cfg.id);
  const acXs=isLoco?[-3.2]:spec.double?[-4.6,4.6]:isStream?[-4.4,1.8]:isOld?[-5,0,5]:[-4.8,4.8];
  const acH = spec.double ? .18 : isLoco?.12:isStream?.15:isOld?.28:.21;
  const acW = spec.double ? 2.2 : (isStream ? 2.7 : 2.5);
  const acTop = roofY + (spec.double ? 0.18 : (isStream ? 0.13 : 0.20));
  for (const ax of acXs) {
    // 냉방기 본체 (지붕 면에 아래쪽이 묻히도록 배치)
    addBox(ax, roofY + (spec.double ? 0.06 : (isStream ? 0.045 : 0.08)), 0, acW, acH, 1.62, 0xb4b9be);
    addBox(ax, acTop + 0.004, 0, acW * 0.8, 0.02, 1.24, 0x3b4147);
    // 측면 루버 슬랫
    const slatN = Math.round(acW / 0.36);
    for (let i = 0; i < slatN; i++) {
      const sx = ax - acW / 2 + 0.26 + i * ((acW - 0.52) / Math.max(1, slatN - 1));
      for (const sz of [-0.82, 0.82]) addBox(sx, roofY + (spec.double ? 0.08 : (isStream ? 0.055 : 0.09)), sz, 0.17, acH * 0.62, 0.03, 0x2b3036);
    }
    // 팬 그릴 2개
    for (const fx of [-acW * 0.23, acW * 0.23]) {
      addCyl(ax + fx, acTop + 0.02, 0, 0.34, 0.02, 0x22262a);
      addCyl(ax + fx, acTop + 0.033, 0, 0.09, 0.014, 0x596067);
    }
  }
  if(!isLoco){
    const ductLen=Math.min(L-2.6,bodyX1-bodyX0-1.4),ductX=(bodyX0+bodyX1)/2;
    for(const sd of [-1,1])addBox(ductX,roofY+.015,sd*w*.50,ductLen,.045,.20,0x767d84);
  }else{
    for(const sx of [-4.5,-1.4,1.4])for(const sd of [-1,1]){
      if(sx>bodyX1-.6)continue;
      addBox(sx,2.46,sd*(sideZ(2.46)+.022),1.5,.66,.035,0x3e454c);
      for(let k=0;k<10;k++)addBox(sx-.65+k*.145,2.46,sd*(sideZ(2.46)+.044),.055,.57,.025,0x7c838a);
    }
  }
  addBox(-L / 2 + 1.6, roofY + 0.16, -w * 0.35, 0.08, 0.32, 0.08, 0x3c4248);
  if (cfg.panto && cfg.panto.type !== 'none' && cfg.panto.on.includes(spec.index)) {
    const px = spec.index % 2 === 1 ? 2.6 : -2.6;
    const panto = buildPantograph(cfg.panto.type, roofY, parts, mats);
    panto.position.x = px;
    g.add(panto);
  }
  if (cfg.panto && cfg.panto.type === 'none') {
    for (const ex of [-3, 3]) addBox(ex, roofY + 0.03, 0, 1.4, 0.06, 1.4, 0x3c4248);
  }

  /* --- 하부: 대차·기기함 --- */
  const bx = L / 2 - (L > 20 ? 3.4 : 2.8);
  const oX = QUAT_Z_TO_Y;
  for (const bxo of [-bx, bx]) {
    addBox(bxo, 0.60, 0, 2.5, 0.22, 1.86, 0x25292e);           // 대차 프레임
    for (const sz of [-0.94, 0.94]) {
      addBox(bxo,0.55,sz,2.70,.22,.17,0x30353b);
      // Air springs, secondary suspension, dampers and brake rigging.
      addCyl(bxo,.80,sz*.84,isOld?.19:.25,.15,0x24292f);
      addCyl(bxo,.89,sz*.84,isOld?.15:.21,.035,0x626970);
      addBar(V3(bxo-.35,.81,sz),V3(bxo-.70,.43,sz),.075,0x747b81);
      addBar(V3(bxo+.35,.81,sz),V3(bxo+.70,.43,sz),.075,0x747b81);         // 사이드 프레임
      for (const sx of [-0.95, 0.95]) {
        addBox(bxo + sx, 0.52, sz, 0.30, 0.28, 0.20, 0x2f343a); // 액슬박스
        // 1차 현수 코일스프링 (링 스택)
        for (let k = 0; k < 3; k++) addCyl(bxo + sx, 0.71 + k * 0.045, sz, 0.078, 0.03, 0x585f67);
        addBox(bxo + sx, 0.82, sz, 0.20, 0.03, 0.20, 0x3a4046);
      }
    }
    for (const sx of [-0.95, 0.95]) {
      addCyl(bxo + sx, 0.445, 0, 0.07, 1.9, 0x7c838b, oX);        // 차축 (차륜 접지: y0.445 - r0.43 = 레일 상면 0.015)
      for (const sz of [-0.34, 0.34]) addCyl(bxo + sx, 0.445, sz, 0.30, 0.035, 0x565d64, oX); // 브레이크 디스크
      for (const sz of [-0.7175, 0.7175]) {
        const p = xf(bxo + sx, 0.445, sz);
        parts.wheelSpecs.push({ x: p[0], y: p[1], z: p[2] });
      }
    }
    addCyl(bxo + 0.55, 0.80, 0, 0.15, 0.86, 0x3a4046, oX);       // 공기통
  }
  addBox(0,.61,0,L*.50,.32,1.98,0x282d32);
  for(const ex of [-3.4,-.6,2.2]){
    addBox(ex,.61,0,1.7,.46,1.78,0x3a4148);
    for(const sd of [-1,1]){addBox(ex,.63,sd*.91,1.45,.35,.03,0x24292d);
      for(let j=0;j<6;j++)addBox(ex-.58+j*.23,.64,sd*.93,.075,.26,.022,0x5c646c);}
  }
  if(cfg.cat==='highspeed')for(const sd of [-1,1])addBox(0,.79,sd*(w-.16),Math.min(L*.58,bodyX1-bodyX0-1),.27,.12,0x535a61);

  /* --- 객실 내부 (지정 차량) --- */
  if (opts.interior) {
    parts.interiorCarIndex = spec.index;
    const floorIY = cy - h + 0.14, ceilY = cy + h - 0.34;
    const cabCut = spec.nose === 'front' ? 2.2 : 0;
    const Lc = L - 0.9 - cabCut;
    const ioff = -cabCut / 2;
    const wallC = 0xe0e3e6, seatC = new T.Color(cfg.lightSeats || '#2d3f86').getHex();
    addBox(ioff, floorIY, 0, Lc, 0.06, w * 2 - 0.22, 0x4b5056);
    const ceilMesh = new T.Mesh(new T.BoxGeometry(Lc, 0.06, w * 2 - 0.2), mats.intCeilMat);
    ceilMesh.position.set(ioff, ceilY, 0); g.add(ceilMesh);
    for (const sd of [-1, 1]) {
      const zw = sd * (w - 0.075);
      addBox(ioff, floorIY + 0.3, zw, Lc, 0.56, 0.05, wallC);
      addBox(ioff, ceilY - 0.24, zw, Lc, 0.42, 0.05, wallC);
      for (let px = -Lc / 2 + 0.9; px < Lc / 2 - 0.4; px += 1.85) {
        addBox(ioff + px, (floorIY + 0.56 + ceilY - 0.42) / 2, zw, 0.13, ceilY - floorIY - 0.56, 0.05, wallC);
      }
      const glass = new T.Mesh(new T.PlaneGeometry(Lc, ceilY - floorIY - 0.98), mats.intGlassMat);
      glass.position.set(ioff, (floorIY + 0.58 + ceilY - 0.45) / 2, zw - sd * 0.02);
      g.add(glass);
      if(cfg.cat==='line1'){
        for(const r of winRects){
          const sx=(r.x0+r.x1)/2,sw=Math.min(2.6,r.x1-r.x0+.22);
          if(Math.abs(sx-ioff)>Lc/2-.8)continue;
          addBox(sx,floorIY+.46,sd*(w-.37),sw,.14,.52,seatC);
          addBox(sx,floorIY+.76,sd*(w-.14),sw,.55,.13,seatC);
          for(let k=0;k<Math.floor(sw/.48);k++)addBox(sx-sw/2+.48*(k+1),floorIY+.54,sd*(w-.37),.015,.02,.48,0x737b83);
        }
      }else{
        for(let sx=ioff-Lc/2+1.15;sx<ioff+Lc/2-.8;sx+=.96){
          if(doorCenters.some(d=>Math.abs(d-sx)<.82))continue;
          for(const zz of [sd*(w-.40),sd*(w-.89)]){
            addBox(sx,floorIY+.48,zz,.51,.15,.45,seatC);
            addBoxQ(sx-.24,floorIY+.91,zz,.13,.83,.45,seatC,new T.Quaternion().setFromEuler(new T.Euler(0,0,.12)));
            addBox(sx-.25,floorIY+1.34,zz,.15,.16,.40,0xd6d7d3);
            addBox(sx,floorIY+.68,zz-sd*.22,.44,.06,.075,0x5c6469);
          }
        }
        addBox(ioff,ceilY-.28,sd*(w-.32),Lc-1.2,.07,.47,0x9ea7ac);
      }
      for (const px of [-7.6, -4.6, -1.5, 1.5, 4.6, 7.6]) {
        if (Math.abs(px) > Lc / 2 - 0.4) continue;
        addCyl(ioff + px, (floorIY + ceilY) / 2, sd * 0.42, 0.028, ceilY - floorIY, 0xcfd4d9);
      }
      const oXh = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2);
      addCyl(ioff, ceilY - 0.4, sd * 0.5, 0.026, Lc - 0.6, 0xcfd4d9, oXh);
      const lamp = new T.Mesh(new T.BoxGeometry(Lc - 2.2, 0.04, 0.16), mats.intLampMat);
      lamp.position.set(ioff, ceilY - 0.05, sd * 0.62); g.add(lamp);
    }
    for (const ex of [-Lc / 2 + 0.06, Lc / 2 - 0.06]) {
      for (const sd of [-1, 1]) addBox(ioff + ex, (floorIY + ceilY) / 2, sd * 0.9, 0.1, ceilY - floorIY, 0.95, wallC);
      addBox(ioff + ex, ceilY - 0.25, 0, 0.1, 0.5, 1.0, wallC);
      addBox(ioff + ex + Math.sign(ex) * 0.3, (floorIY + ceilY) / 2, 0, 0.05, ceilY - floorIY, 0.9, 0x1a1d21);
    }
    const lcdTex = new T.CanvasTexture(TX.makeInteriorScreenTexture(cfg.dest));
    lcdTex.colorSpace = T.SRGBColorSpace;
    const lcd = new T.Mesh(new T.PlaneGeometry(1.05, 0.27), new T.MeshBasicMaterial({ map: lcdTex, toneMapped: false }));
    lcd.position.set(ioff + 1.6, ceilY - 0.14, 0); lcd.rotation.x = Math.PI / 2; lcd.rotation.y = Math.PI;
    g.add(lcd);
    parts.interiorLocal = { eye: V3(ioff - Lc / 2 + 2.6, floorIY + 1.35, 0.18), look: V3(ioff + Lc / 2, floorIY + 1.3, 0.0) };
  }
  return g;
}

/* =========================================================
   열차 전체 조립
   ========================================================= */
export function buildTrain(cfg) {
  TX.resetTexturePools();
  const specs = getCarSpecs(cfg);
  const root = new T.Group();
  const glowTex = new T.CanvasTexture(TX.makeGlowTexture());
  const boxes = new BoxBatch();
  const cyls = new CylBatch();
  const parts = {
    boxes, cyls, wheels: [], wheelSpecs: [], doorSets: [], pantos: [], lampMats: [], glowSprites: [], headOverlays: [],
    sideMats: [], interiorMats: [], wipers: [], winGlass: [], cabLocal: null, interiorLocal: null, cabDashMat: null,
    interiorCarIndex: 1, glowTex,
  };
  const mats = {
    glowTex,
    bodyMat: new T.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.36, metalness: 0.10, clearcoat: 0.7, clearcoatRoughness: 0.22, envMapIntensity: 0.85,
    }),
    batchMat: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0.3, envMapIntensity: 0.85 }),
    vertexLambert: new T.MeshLambertMaterial({ vertexColors: true }),
    wheelMat: new T.MeshLambertMaterial({ vertexColors: true }),
    wiperMat: new T.MeshStandardMaterial({ color: 0x15181b, roughness: 0.6, metalness: 0.2 }),
    lampWhiteMat: new T.MeshBasicMaterial({ color: 0xfff6e0, toneMapped: false }),
    intLampMat: new T.MeshBasicMaterial({ color: 0xfff4dc, toneMapped: false }),
    intCeilMat: new T.MeshBasicMaterial({ color: 0xd9dee3 }),
    intGlassMat: new T.MeshLambertMaterial({ color: 0xbfe2ff, transparent: true, opacity: 0.13, side: T.DoubleSide, depthWrite: false }),
    glassMat: new T.MeshPhysicalMaterial({
      color: 0x0b1622, roughness: 0.06, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6,
    }),
    sealMat: new T.MeshStandardMaterial({ color: 0x080a0d, roughness: 0.86, metalness: 0.04, envMapIntensity: 0.22 }),
    chromeMat: new T.MeshStandardMaterial({ color: 0xc9cfd5, roughness: 0.18, metalness: 0.92, envMapIntensity: 1.25 }),
    redTrimMat: new T.MeshStandardMaterial({ color: 0xc8202b, roughness: 0.35, metalness: 0.1, envMapIntensity: 0.9 }),
    /* ---- 전면 3D 입체 키트 재질 (버텍스 컬러 병합 메시용) ---- */
    frontSolidMat: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.28, envMapIntensity: 0.9, side: T.DoubleSide }),
    frontMetalMat: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.9, envMapIntensity: 1.3, side: T.DoubleSide }),
    frontRubberMat: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.04, envMapIntensity: 0.22, side: T.DoubleSide }),
    frontLensMat: new T.MeshPhysicalMaterial({
      vertexColors: true, transparent: true, opacity: 0.24, roughness: 0.03, metalness: 0.45,
      clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.35, depthWrite: false, side: T.DoubleSide,
    }),
    frontEmitWMat: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.4, emissive: 0xffe6b0, emissiveIntensity: 0, side: T.DoubleSide }),
    frontEmitRMat: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.35, emissive: 0xff2e18, emissiveIntensity: 0, side: T.DoubleSide }),
    windshieldMat: new T.MeshPhysicalMaterial({
      color: 0x0b1626, roughness: 0.05, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.9,
    }),
    doorSideMat: new T.MeshStandardMaterial({ color: 0x1a1f25, roughness: 0.7, metalness: 0.2 }),
  };

  let total = specs.reduce((s, c) => s + c.len, 0) + GAP * (specs.length - 1);
  // index 0(선두차)이 +X 끝에 오도록 배치한다 (전면이 +X 를 향함)
  let cursor = total / 2;
  const cars = [];
  const interiorIdx = cfg.interiorCar ?? (specs.findIndex((s) => s.index > 0 && !s.double) >= 0 ? specs.findIndex((s) => s.index > 0 && !s.double) : 0);
  const frontCache = {};
  for (const spec of specs) {
    const cx = cursor - spec.len / 2;
    cursor -= spec.len + GAP;
    if (spec.nose === 'tail') {
      const carGroup = buildCarAsTail(cfg, spec, cx, parts, mats, { interior: spec.index === interiorIdx, frontCache });
      root.add(carGroup);
      cars.push({ cx, spec, group: carGroup });
    } else {
      const carGroup = buildCar(cfg, spec, cx, parts, mats, { interior: spec.index === interiorIdx, frontCache });
      root.add(carGroup);
      cars.push({ cx, spec, group: carGroup });
    }
    if (spec.index < specs.length - 1) {
      // 차량 간 밀착 벨로우즈 — 주름(아코디언) 5겹 + 상단 페어링 + 하부 에이프런
      const bx0 = cx - spec.len / 2;
      const bcx = bx0 - GAP / 2;
      const gapLen = GAP + 0.06;
      for (let k = 0; k < 5; k++) {
        const rx = bcx - gapLen / 2 + gapLen * (k + 0.5) / 5;
        const wide = k % 2 === 0;
        boxes.add(rx, spec.cy + 0.02, 0, gapLen / 5 - 0.012, wide ? 2.50 : 2.38, wide ? 2.30 : 2.22, wide ? 0x23272c : 0x33383e);
      }
      // 상단 페어링 (지붕 라인 연결)
      boxes.add(bcx, spec.cy + spec.h - 0.02, 0, GAP + 0.42, 0.10, 2.05, 0x60666d);
      // 하부 커버
      boxes.add(bcx, 0.66, 0, GAP + 0.20, 0.42, 1.8, 0x1c2024);
    }
  }
  // 배치 → 인스턴싱 메시
  const boxMesh = boxes.build(mats.batchMat);
  if (boxMesh) root.add(boxMesh);
  const cylMesh = cyls.build(mats.batchMat);
  if (cylMesh) root.add(cylMesh);

  // 차륜 — 병합 지오메트리 1개를 InstancedMesh 로
  const zCyl = (r, h) => { const gg = new T.CylinderGeometry(r, r, h, 20); gg.rotateX(Math.PI / 2); return gg; };
  const wheelGeo = mergeTransformed([
    {geo:zCyl(.43,.12),matrix:new T.Matrix4(),color:0x565c63},
    {geo:zCyl(.43,.045),matrix:new T.Matrix4().makeTranslation(0,0,.055),color:0x929aa0},
    {geo:zCyl(.43,.045),matrix:new T.Matrix4().makeTranslation(0,0,-.055),color:0x929aa0},
    {geo:zCyl(.34,.15),matrix:new T.Matrix4(),color:0x393f46},
    {geo:zCyl(.18,.18),matrix:new T.Matrix4(),color:0x747c84},
    {geo:zCyl(.457,.022),matrix:new T.Matrix4().makeTranslation(0,0,-.075),color:0x727980},
  ]);
  const wheelInst = new T.InstancedMesh(wheelGeo, mats.wheelMat, Math.max(1, parts.wheelSpecs.length));
  wheelInst.frustumCulled = false;
  root.add(wheelInst);
  parts.wheels.push({ inst: wheelInst, specs: parts.wheelSpecs });
  parts.wheelInst = wheelInst;

  // 측면 창문 반사 유리 — InstancedMesh 1콜
  if (parts.winGlass.length) {
    const paneMat = new T.MeshPhysicalMaterial({
      color: 0x35506b, transparent: true, opacity: 0.34, roughness: 0.05, metalness: 0.6,
      clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, depthWrite: false, side: T.DoubleSide,
    });
    const paneGeo = new T.PlaneGeometry(1, 1);
    const inst = new T.InstancedMesh(paneGeo, paneMat, parts.winGlass.length);
    inst.frustumCulled = false; inst.renderOrder = 3;
    const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3();
    const qFlip = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
    parts.winGlass.forEach((wg, i) => {
      m4.compose(p.set(wg.x, wg.y, wg.z), wg.sd === 1 ? q.identity() : q.copy(qFlip), s.set(wg.w, wg.h, 1));
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
    parts.winGlassInst = inst;
  }

  /* ---------- 상태 ---------- */
  const state = { doorOpen: 0, interior: false, heads: false, raise: 0 };
  let isNight = false;
  const _m4 = new T.Matrix4(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3(1, 1, 1), _rz = new T.Quaternion();
  const _wheelFlip=new T.Quaternion().setFromAxisAngle(V3(0,1,0),Math.PI);
  const info = {
    cfg, root, total, cars, specs, parts, mats, state, frontX: total / 2,
    wheelAngle: 0, boxCount: boxes.items.length, cylCount: cyls.items.length,
    setNight(v) { isNight = v; },
    setDoorOpen(v) { state.doorOpen = v; },
    setInterior(on) { state.interior = on; },
    setHeads(on) { state.heads = on; },
    update(dt, time, runningSpeed) {
      // 차륜 회전
      if (runningSpeed > 0.001) this.wheelAngle -= (runningSpeed * dt) / 0.43;
      const ang = this.wheelAngle;
      _rz.setFromAxisAngle(_p.set(0, 0, 1), ang);
      for (let i = 0; i < parts.wheelSpecs.length; i++) {
        const sp = parts.wheelSpecs[i];
        _q.copy(_rz);
        if(sp.z<0)_q.multiply(_wheelFlip);
        _m4.compose(_p.set(sp.x, sp.y, sp.z),_q,_s);
        wheelInst.setMatrixAt(i, _m4);
      }
      wheelInst.instanceMatrix.needsUpdate = true;
      // 출입문
      const dv = state.doorOpen;
      for (const set of parts.doorSets) {
        for (let i = 0; i < set.items.length; i++) {
          const it = set.items[i];
          _m4.compose(_p.set(it.x0 + it.dir * dv * 0.66, it.y, it.z0 + it.side * dv * 0.035), it.side === 1 ? set.qId : set.qFlip, _s);
          set.mesh.setMatrixAt(i, _m4);
        }
        set.mesh.instanceMatrix.needsUpdate = true;
      }
      // 팬터그래프 승강·스파크 (접촉 시 탄소판이 전차선 14mm 아래 — 파고들지 않음)
      const target = runningSpeed > 0.05 ? 1.0 : 0.86;
      state.raise += (target - state.raise) * Math.min(1, dt * 3.4);
      for (const p of parts.pantos) {
        p.group.scale.y = state.raise + (runningSpeed > 0.05 ? Math.sin(time * 9 + p.phase) * 0.004 : 0);
        const sp = runningSpeed > 0.6 ? (0.25 + Math.random() * 0.65) * (Math.random() > 0.82 ? 1 : 0.15) : 0;
        p.spark.material.opacity += (sp - p.spark.material.opacity) * Math.min(1, dt * 22);
      }
      // 와이퍼
      if (runningSpeed > 0.05) {
        for (const wp of parts.wipers) {
          const ax = wp.axis || 'z';
          wp.pivot.rotation[ax] = wp.base + Math.sin(time * 1.9 + wp.phase) * (wp.amp || 0.42) * (wp.sweep || 1);
        }
      }
      // 조명
      const nightBoost = isNight ? 1 : 0.55;
      for (const lm of parts.lampMats) if (lm.mat && lm.mat.emissiveIntensity !== undefined) lm.mat.emissiveIntensity = state.heads ? (lm.tail ? 1.9 : 2.8) : 0;
      for (const ho of parts.headOverlays) ho.mat.opacity += ((state.heads ? 1 : 0) - ho.mat.opacity) * Math.min(1, dt * 7);
      for (const gs of parts.glowSprites) {
        const want = state.heads ? (gs.tail ? 0.55 : 0.9 * nightBoost) : 0;
        gs.sprite.material.opacity += (want - gs.sprite.material.opacity) * Math.min(1, dt * 6);
      }
      for (const sm of parts.sideMats) sm.emissiveIntensity = (state.interior && isNight) ? 0.85 : 0;
      mats.intLampMat.color.setHex(state.interior ? 0xfff4dc : 0x30343a);
      mats.lampWhiteMat.color.setHex(state.interior ? 0xfff6e0 : 0x2c3036);
      if (parts.cabDashMat) parts.cabDashMat.emissiveIntensity = state.interior ? 1.0 : 0.35;
    },
  };
  return info;
}

/* 꼬리차: 차체·패널·문·팬터는 carGroup 을 180° 돌려 붙이고, 배치 항목은 반전 좌표로 직접 넣는다. */
function buildCarAsTail(cfg, spec, cx, parts, mats, opts) {
  const carGroup = buildCar(cfg, spec, cx, parts, mats, opts);
  carGroup.rotation.y = Math.PI;
  return carGroup;
}

export function disposeObject(root) {
  if (!root) return;
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    const m = o.material;
    if (m) {
      const arr = Array.isArray(m) ? m : [m];
      for (const mm of arr) {
        if (mm.map && mm.map.dispose) mm.map.dispose();
        if (mm.emissiveMap && mm.emissiveMap !== mm.map && mm.emissiveMap.dispose) mm.emissiveMap.dispose();
        mm.dispose();
      }
    }
  });
}

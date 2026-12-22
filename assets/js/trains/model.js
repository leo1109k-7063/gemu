/* =========================================================
   gemu 철도 3D 쇼케이스 — 열차 3D 모델 빌더 (배치 인스턴싱 최적화판)
   · 차체: 초타원 단면 로프트(버텍스 컬러 도색 띠) + 유선형 노즈
   · 전면부: 평면 투영 캔버스 패널 + LED 오버레이 + 전조등 렌즈/발광 + 와이퍼 + 연결기
   · 측면: 창문·출입문 개구부 캔버스 + 인스턴싱된 미끄러지는 출입문
   · 하부 대차(차륜 인스턴싱)·지붕 냉방기·팬터그래프(병합 메시)·실내·운전실
   드로우콜을 줄이려고 작은 박스/원통은 BoxBatch·CylBatch로 묶는다.
   ========================================================= */
import * as T from '../landing/vendor/three.module.min.js';
import { getCarSpecs, getDoorCenters, getLiveryBands, colorAt } from './data.js';
import * as TX from './textures.js';
import { BoxBatch, CylBatch, mergeTransformed } from './batch.js';

const TAU = Math.PI * 2;
export const GAP = 0.62;
export const CONTACT_Y = 5.16;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V3 = (x, y, z) => new T.Vector3(x, y, z);
const UP = new T.Vector3(0, 1, 0);
const UNIT_BOX = new T.BoxGeometry(1, 1, 1);
const UNIT_CYL = new T.CylinderGeometry(0.5, 0.5, 1, 10);
const UNIT_CYL_HI = new T.CylinderGeometry(0.5, 0.5, 1, 18);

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
      c.set(colorFn(y, z, s.x, i));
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
  const sample = (u, v) => {
    const fi = clamp(v, 0, 1) * (Nv - 1);
    const i0 = Math.min(Math.floor(fi), Nv - 2), t = fi - i0;
    const s0 = stations[i0], s1 = stations[i0 + 1];
    const sec = {
      x: lerp(s0.x, s1.x, t), w: lerp(s0.w, s1.w, t), h: lerp(s0.h, s1.h, t),
      cy: lerp(s0.cy, s1.cy, t), n: lerp(s0.n, s1.n, t),
    };
    const [z, y] = ringPoint(u, sec);
    return { x: sec.x, y, z, cy: sec.cy };
  };
  const normalAt = (u, v) => {
    const du = 0.004, dv = 0.02;
    const v0 = Math.min(v, 1 - dv * 0.5), v1 = Math.min(1, v0 + dv);
    const P = sample(u, v0), Pu = sample(u + du, v0), Pv = sample(u, v1);
    const ax = Pv.x - P.x, ay = Pv.y - P.y, az = Pv.z - P.z;
    const bx = Pu.x - P.x, by = Pu.y - P.y, bz = Pu.z - P.z;
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    if (ny * (P.y - P.cy) + nz * P.z < 0) { nx = -nx; ny = -ny; nz = -nz; }
    return { x: nx, y: ny, z: nz };
  };
  return { geom, sample, normalAt };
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

/* ---------------- 노즈 단면 프로필: [t, wK, hK, cyShift(m), nK] ---------------- */
const NOSE_PROFILES = {
  flat: [[0, 1, 1, 0, 1], [0.5, 1, 1, 0, 1.05], [0.8, 0.995, 0.99, 0.01, 1.15], [0.94, 0.95, 0.95, 0.03, 1.3], [1, 0.87, 0.88, 0.05, 1.6]],
  boxy: [[0, 1, 1, 0, 1], [0.55, 1, 1, 0, 1.05], [0.85, 0.99, 0.99, 0, 1.2], [1, 0.93, 0.94, 0.02, 1.45]],
  sloped: [[0, 1, 1, 0, 1], [0.4, 0.995, 0.995, 0, 1.0], [0.7, 0.975, 0.965, -0.005, 1.1], [0.9, 0.93, 0.92, 0, 1.3], [1, 0.86, 0.87, 0.02, 1.55]],
  round: [[0, 1, 1, 0, 1], [0.28, 0.99, 0.985, 0, 0.86], [0.55, 0.95, 0.93, -0.005, 0.72], [0.78, 0.87, 0.82, -0.02, 0.6], [0.92, 0.72, 0.65, -0.045, 0.54], [1, 0.5, 0.43, -0.07, 0.48]],
  snake: [[0, 1, 1, 0, 1], [0.3, 0.99, 0.98, 0, 0.86], [0.58, 0.95, 0.9, -0.01, 0.72], [0.8, 0.84, 0.74, -0.04, 0.6], [0.93, 0.64, 0.52, -0.09, 0.52], [1, 0.4, 0.3, -0.13, 0.46]],
  snout: [[0, 1, 1, 0, 1], [0.25, 0.99, 0.985, 0, 0.92], [0.5, 0.96, 0.93, -0.02, 0.78], [0.72, 0.87, 0.8, -0.06, 0.64], [0.88, 0.7, 0.6, -0.13, 0.54], [1, 0.46, 0.36, -0.2, 0.48]],
  cube: [[0, 1, 1, 0, 1], [0.5, 0.995, 0.995, 0, 1.05], [0.82, 0.97, 0.95, 0, 1.2], [0.95, 0.92, 0.88, 0.01, 1.35], [1, 0.84, 0.82, 0.02, 1.5]],
  'seoul-round': [[0, 1, 1, 0, 1], [0.35, 0.985, 0.98, 0, 0.85], [0.65, 0.93, 0.9, -0.01, 0.72], [0.85, 0.8, 0.72, -0.03, 0.6], [1, 0.56, 0.47, -0.05, 0.52]],
  ktx1: [[0, 1, 1, 0, 1], [0.18, 0.96, 0.95, 0, 0.8], [0.38, 0.86, 0.85, -0.01, 0.65], [0.58, 0.69, 0.67, -0.03, 0.55], [0.76, 0.48, 0.46, -0.06, 0.5], [0.9, 0.28, 0.26, -0.09, 0.48], [1, 0.1, 0.1, -0.13, 0.46]],
  sancheon: [[0, 1, 1, 0, 1], [0.22, 0.97, 0.95, 0, 0.82], [0.45, 0.87, 0.83, -0.01, 0.66], [0.68, 0.69, 0.63, -0.03, 0.56], [0.86, 0.46, 0.4, -0.06, 0.5], [1, 0.17, 0.14, -0.1, 0.46]],
  'itx-v': [[0, 1, 1, 0, 1], [0.26, 0.97, 0.95, 0, 0.85], [0.5, 0.89, 0.83, -0.01, 0.7], [0.74, 0.72, 0.62, -0.04, 0.58], [0.9, 0.5, 0.4, -0.08, 0.52], [1, 0.22, 0.16, -0.11, 0.48]],
  'itx-cheongchun': [[0, 1, 1, 0, 1], [0.32, 0.975, 0.965, 0, 0.86], [0.6, 0.9, 0.86, -0.01, 0.72], [0.82, 0.72, 0.64, -0.03, 0.6], [1, 0.43, 0.35, -0.06, 0.52]],
  'itx-maeum': [[0, 1, 1, 0, 1], [0.24, 0.975, 0.965, 0, 0.84], [0.48, 0.92, 0.88, -0.005, 0.7], [0.7, 0.79, 0.72, -0.02, 0.6], [0.87, 0.59, 0.5, -0.05, 0.53], [1, 0.3, 0.22, -0.09, 0.48]],
};

/* =========================================================
   팬터그래프 — 병합 지오메트리 1장 + 스파크 스프라이트
   ========================================================= */
function buildPantograph(type, roofY, parts, mats) {
  const g = new T.Group();
  g.position.y = roofY;
  const H = Math.max(0.75, CONTACT_Y - roofY - 0.28);
  const headY = 0.26 + H;
  const STEEL = 0x8d949c, INS = 0xd9dde0, CARBON = 0x2b2e32;
  const P = [];
  const bar = (a, b, t, color) => P.push({ geo: UNIT_BOX, matrix: matBar(a, b, t), color });
  const cyl = (x, y, z, r, h, color) => P.push({ geo: UNIT_CYL, matrix: matCyl(x, y, z, r, h), color });
  // 애자 4개 + 베이스 프레임
  for (const sx of [-0.5, 0.5]) for (const sz of [-0.42, 0.42]) cyl(sx, 0.1, sz, 0.055, 0.2, INS);
  for (const sz of [-0.42, 0.42]) P.push({ geo: UNIT_BOX, matrix: matBox(0, 0.22, sz, 1.5, 0.05, 0.07), color: STEEL });
  if (type === 'diamond') {
    for (const sz of [-0.4, 0.4]) {
      for (const sd of [-1, 1]) {
        bar(V3(0, 0.24, sz), V3(sd * 0.78, 0.26 + H * 0.48, sz), 0.035, STEEL);
        bar(V3(sd * 0.78, 0.26 + H * 0.48, sz), V3(0, headY - 0.04, sz), 0.032, STEEL);
      }
      bar(V3(-0.42, 0.26 + H * 0.48, sz), V3(0.42, 0.26 + H * 0.48, sz), 0.025, STEEL);
    }
    bar(V3(-0.78, 0.26 + H * 0.48, -0.4), V3(-0.78, 0.26 + H * 0.48, 0.4), 0.03, STEEL);
    bar(V3(0.78, 0.26 + H * 0.48, -0.4), V3(0.78, 0.26 + H * 0.48, 0.4), 0.03, STEEL);
  } else {
    const knee = V3(0.32, 0.26 + H * 0.6, 0);
    for (const sz of [-0.34, 0.34]) {
      bar(V3(-0.45, 0.26, sz), V3(knee.x, knee.y, sz), 0.04, STEEL);
      bar(V3(knee.x, knee.y, sz), V3(0.02, headY - 0.06, sz), 0.034, STEEL);
      bar(V3(-0.12, 0.28, sz), V3(knee.x * 0.55, knee.y * 0.62, sz), 0.022, STEEL);
    }
    bar(V3(knee.x, knee.y, -0.34), V3(knee.x, knee.y, 0.34), 0.03, STEEL);
  }
  // 집전판 (차량 폭 방향)
  for (const bx of [-0.11, 0.11]) {
    P.push({ geo: UNIT_BOX, matrix: matBox(bx, headY, 0, 0.09, 0.035, 1.7), color: STEEL });
    P.push({ geo: UNIT_BOX, matrix: matBox(bx, headY + 0.036, 0, 0.075, 0.035, 1.55), color: CARBON });
  }
  P.push({ geo: UNIT_BOX, matrix: matBox(0, headY, 0, 0.36, 0.03, 0.06), color: STEEL });
  const merged = new T.Mesh(mergeTransformed(P), mats.vertexLambert);
  g.add(merged);
  // 접촉 스파크 스프라이트
  const spark = new T.Sprite(new T.SpriteMaterial({
    map: mats.glowTex, color: 0xbfe6ff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
  }));
  spark.position.set(0, headY + 0.08, 0); spark.scale.set(0.9, 0.9, 1);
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
  const L = spec.len, w = spec.w, h = spec.h, cy = spec.cy, n = spec.n;
  const livery = getLiveryBands(cfg, spec);
  const colorFn = (y) => colorAt(y, livery);
  const noseLen = spec.nose !== 'none' ? cfg.nose.len : 0;
  const bodyX0 = -L / 2, bodyX1 = L / 2 - noseLen;
  const flip = spec.nose === 'tail';
  const xf = (x, y, z) => (flip ? [cx - x, y, -z] : [x + cx, y, z]);
  const boxes = parts.boxes, cyls = parts.cyls;
  const addBox = (x, y, z, sx, sy, sz, color) => { const p = xf(x, y, z); boxes.add(p[0], p[1], p[2], sx, sy, sz, color); };
  const addBoxQ = (x, y, z, sx, sy, sz, color, quat) => { const p = xf(x, y, z); boxes.add(p[0], p[1], p[2], sx, sy, sz, color, quat); };
  const addBar = (a, b, t, color) => { const A = xf(a.x, a.y, a.z), B = xf(b.x, b.y, b.z); boxes.bar(V3(A[0], A[1], A[2]), V3(B[0], B[1], B[2]), t, color); };
  const addCyl = (x, y, z, r, hh, color, quat = null) => { const p = xf(x, y, z); cyls.add(p[0], p[1], p[2], r, hh, color, quat); };

  /* --- 차체 로프트 --- */
  const bodyLoft = buildLoft([{ x: bodyX0, w, h, cy, n }, { x: bodyX1, w, h, cy, n }], colorFn, 48);
  g.add(new T.Mesh(bodyLoft.geom, mats.bodyMat));
  g.add(buildCap({ x: bodyX0, w, h, cy, n }, false, '#1f2328'));
  if (spec.nose === 'none') g.add(buildCap({ x: bodyX1, w, h, cy, n }, true, '#1f2328'));

  /* --- 노즈 + 전면 패널 --- */
  if (spec.nose !== 'none') {
    const prof = NOSE_PROFILES[cfg.nose.kind] || NOSE_PROFILES.boxy;
    const raw = prof.map(([t, wk, hk, cyS, nK]) => ({
      x: bodyX1 + t * 0.88 * noseLen, w: w * wk, h: h * hk, cy: cy + cyS, n: n * nK,
    }));
    // 끝을 둥글게 닫아 평평한 미도색 앞면(캡)이 드러나지 않게 한다 — 전면 패널이 앞면 전체를 덮는다
    const L0 = raw[raw.length - 1], L1 = raw[raw.length - 2];
    const dyTrend = L0.cy - L1.cy;
    const stations = raw.concat([
      { x: bodyX1 + 0.925 * noseLen, w: L0.w * 0.80, h: L0.h * 0.80, cy: L0.cy + dyTrend * 0.2, n: Math.max(2.2, L0.n * 0.85) },
      { x: bodyX1 + 0.965 * noseLen, w: L0.w * 0.46, h: L0.h * 0.46, cy: L0.cy + dyTrend * 0.35, n: Math.max(2.1, L0.n * 0.72) },
      { x: bodyX1 + 1.0 * noseLen, w: Math.max(0.06, L0.w * 0.10), h: Math.max(0.05, L0.h * 0.10), cy: L0.cy + dyTrend * 0.45, n: 2.0 },
    ]);
    const noseLoft = buildLoft(stations, colorFn, 56);
    g.add(new T.Mesh(noseLoft.geom, mats.bodyMat));
    g.add(buildCap(stations[stations.length - 1], true, colorAt(cy, livery)));

    const ft = TX.makeFrontTexture(cfg, spec);
    const ftex = new T.CanvasTexture(ft.cv);
    ftex.colorSpace = T.SRGBColorSpace; ftex.anisotropy = 4;
    const { zb, y0, y1 } = ft.box;
    const Pv0 = cfg.nose.panelV0 ?? 0.3;
    const NuP = 28, NvP = 16;
    const ppos = [], puv = [], pidx = [], grid = [];
    for (let iv = 0; iv <= NvP; iv++) {
      const v = Pv0 + (1 - Pv0) * (iv / NvP);
      for (let iu = 0; iu <= NuP; iu++) {
        const u = 0.06 + 0.88 * (iu / NuP);
        const p = noseLoft.sample(u, v);
        const nr = noseLoft.normalAt(u, v);
        ppos.push(p.x + nr.x * 0.016, p.y + nr.y * 0.016, p.z + nr.z * 0.016);
        puv.push(clamp((p.z + zb) / (2 * zb), 0, 1), clamp((p.y - y0) / (y1 - y0), 0, 1));
        grid.push({ z: p.z, y: p.y, x: p.x, nx: nr.x, ny: nr.y, nz: nr.z });
      }
    }
    for (let iv = 0; iv < NvP; iv++) {
      for (let iu = 0; iu < NuP; iu++) {
        const a = iv * (NuP + 1) + iu, b = a + 1, d = (iv + 1) * (NuP + 1) + iu, cc = d + 1;
        pidx.push(a, d, b, b, d, cc);
      }
    }
    const pgeom = new T.BufferGeometry();
    pgeom.setAttribute('position', new T.Float32BufferAttribute(ppos, 3));
    pgeom.setAttribute('uv', new T.Float32BufferAttribute(puv, 2));
    pgeom.setIndex(pidx);
    pgeom.computeVertexNormals();
    const pmat = new T.MeshPhongMaterial({
      map: ftex, shininess: 42, specular: 0x445566, side: T.FrontSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    g.add(new T.Mesh(pgeom, pmat));

    const at = (tz, ty) => {
      let best = grid[0], bd = 1e9;
      for (const pt of grid) { const d = (pt.z - tz) ** 2 + (pt.y - ty) ** 2; if (d < bd) { bd = d; best = pt; } }
      return { pos: V3(best.x, best.y, best.z), n: V3(best.nx, best.ny, best.nz).normalize() };
    };
    const isTail = spec.nose === 'tail';

    if (ft.meta.led && !isTail) {
      const led = ft.meta.led;
      const ltex = new T.CanvasTexture(TX.makeLedTexture(led.text, led.color));
      ltex.colorSpace = T.SRGBColorSpace;
      const lm = new T.Mesh(new T.PlaneGeometry(led.w, led.h), new T.MeshBasicMaterial({ map: ltex, toneMapped: false, fog: false }));
      const atPt = at(led.z, led.y);
      lm.position.copy(atPt.pos).addScaledVector(atPt.n, 0.025);
      lm.lookAt(atPt.pos.clone().add(atPt.n).addScaledVector(atPt.n, 1));
      g.add(lm);
    }

    (cfg.front.lamps || []).forEach((l) => {
      const atPt = at(l.z, l.y);
      const geo = l.shape === 'round' ? new T.CircleGeometry(l.w * 0.44, 18) : new T.PlaneGeometry(l.w * 0.86, l.h * 0.74);
      const emisCol = isTail ? 0xff2a1a : 0xffe8b0;
      const lmat = new T.MeshPhongMaterial({
        color: isTail ? 0x4a1512 : 0x39424c, emissive: emisCol, emissiveIntensity: 0,
        shininess: 80, specular: 0x99aabb,
      });
      const lens = new T.Mesh(geo, lmat);
      lens.position.copy(atPt.pos).addScaledVector(atPt.n, 0.035);
      lens.lookAt(atPt.pos.clone().add(atPt.n).addScaledVector(atPt.n, 1));
      g.add(lens);
      parts.lampMats.push({ mat: lmat, tail: isTail });
      const glow = new T.Sprite(new T.SpriteMaterial({
        map: mats.glowTex, color: isTail ? 0xff3222 : 0xfff0c0, transparent: true, opacity: 0,
        depthWrite: false, blending: T.AdditiveBlending,
      }));
      glow.position.copy(atPt.pos).addScaledVector(atPt.n, 0.16);
      const gs = Math.max(1.5, l.w * 4.2);
      glow.scale.set(gs, gs, 1);
      g.add(glow);
      parts.glowSprites.push({ sprite: glow, tail: isTail });
    });

    const nw = cfg.front.wipers | 0;
    for (let i = 0; i < nw; i++) {
      const wz = nw === 1 ? 0.42 : (i === 0 ? -0.66 : 0.66);
      const atPt = at(wz, 2.6);
      const pivot = new T.Group();
      pivot.position.copy(atPt.pos).addScaledVector(atPt.n, 0.07);
      pivot.lookAt(atPt.pos.clone().add(atPt.n).addScaledVector(atPt.n, 1));
      const blade = new T.Mesh(new T.BoxGeometry(0.028, 0.72, 0.026), mats.wiperMat);
      blade.position.y = 0.34;
      pivot.add(blade);
      const baseRot = nw === 1 ? 0.86 : (i === 0 ? -0.98 : 0.98);
      pivot.rotation.z = baseRot;
      g.add(pivot);
      parts.wipers.push({ pivot, base: baseRot, phase: i * 1.3, amp: nw === 1 ? 0.5 : 0.42, sweep: Math.sign(baseRot) });
    }

    /* 연결기·호스·배장기 → 배치 */
    addBox(L / 2 + 0.12, 0.95, 0, 0.5, 0.28, 0.3, 0x1e2226);
    addBox(L / 2 + 0.34, 0.95, 0, 0.24, 0.36, 0.42, 0x1e2226);
    addBox(L / 2 + 0.1, 0.68, -0.16, 0.045, 0.42, 0.045, 0x15181b);
    addBox(L / 2 + 0.1, 0.68, 0.16, 0.045, 0.42, 0.045, 0x15181b);
    addBox(bodyX1 + 0.06, 0.72, 0, 0.12, 0.34, w * 1.55, 0x23272c);

    /* 운전실 (앞차) */
    if (spec.nose === 'front') {
      const dashTex = new T.CanvasTexture(TX.makeInstrumentTexture(cfg));
      dashTex.colorSpace = T.SRGBColorSpace;
      const dashMat = new T.MeshPhongMaterial({ map: dashTex, shininess: 20, emissive: 0x223344, emissiveMap: dashTex, emissiveIntensity: 0.55 });
      parts.cabDashMat = dashMat;
      addBox(bodyX1 + 0.75, 1.86, 0, 0.9, 0.96, 2.3, 0x262c33);
      addBox(bodyX1 + 0.98, 2.38, 0, 0.78, 0.07, 2.34, 0x1d2228);
      const dashG = new T.Group();
      dashG.position.set(bodyX1 + 0.55, 2.9, 0);
      dashG.rotation.y = -Math.PI / 2;
      const dash = new T.Mesh(new T.PlaneGeometry(2.26, 0.64), dashMat);
      dash.rotation.x = -0.22;
      dashG.add(dash);
      g.add(dashG);
      for (const [zz, colr] of [[0.66, 0x2f343a], [-0.66, 0xa5202a]]) {
        addBox(bodyX1 + 1.0, 2.46, zz, 0.2, 0.1, 0.16, 0x262c33);
        addBoxQ(bodyX1 + 0.98, 2.62, zz, 0.045, 0.3, 0.045, colr, new T.Quaternion().setFromEuler(new T.Euler(0, 0, 0.28)));
        addBox(bodyX1 + 0.92, 2.77, zz, 0.085, 0.085, 0.085, 0x1d2228);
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
  const sideMat = new T.MeshPhongMaterial({
    map: sideTex, transparent: true, depthWrite: false, shininess: 30, specular: 0x334455,
    emissive: new T.Color('#ffdba4'), emissiveIntensity: 0, emissiveMap: sideTex,
  });
  parts.sideMats.push(sideMat);
  const xa = bodyX0, xb = bodyX1;
  for (const sd of [1, -1]) {
    const z = sd * (w + 0.012);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([xa, st.yb, z, xb, st.yb, z, xb, st.yt, z, xa, st.yt, z], 3));
    const u0 = (xa + L / 2) / L, u1 = (xb + L / 2) / L;
    geo.setAttribute('uv', new T.Float32BufferAttribute([u0, 0, u1, 0, u1, 1, u0, 1], 2));
    geo.setIndex(sd === 1 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, sideMat);
    m.renderOrder = 1;
    g.add(m);
  }

  /* --- 출입문 (차량별 InstancedMesh) --- */
  if (doorCenters.length) {
    const dtex = new T.CanvasTexture(TX.makeDoorLeafTexture(cfg, spec, spec.doorW, spec.doorH, spec.doorY0));
    dtex.colorSpace = T.SRGBColorSpace;
    const dmat = new T.MeshPhongMaterial({ map: dtex, shininess: 35, specular: 0x334455 });
    const leafW = spec.doorW / 2 - 0.008;
    const leafGeo = new T.BoxGeometry(leafW, spec.doorH, 0.055);
    const items = [];
    for (const d of doorCenters) for (const sd of [1, -1]) for (const k of [-1, 1]) {
      items.push({ x0: d + k * leafW / 2, dir: k, side: sd, y: spec.doorY0 + spec.doorH / 2, z0: sd * (w + 0.02) });
    }
    const inst = new T.InstancedMesh(leafGeo, dmat, items.length);
    inst.frustumCulled = false;
    const qId = new T.Quaternion();
    const qFlip = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
    parts.doorSets.push({ mesh: inst, items, qId, qFlip });
    g.add(inst);
  }

  /* --- 지붕 설비 --- */
  const roofY = cy + h;
  const isStream = cfg.window.style === 'stream';
  const acXs = spec.double ? [-4.6, 4.6] : (isStream ? [-4.4, 4.4] : [-5.0, 0.0, 5.0]);
  for (const ax of acXs) {
    addBox(ax, roofY + (isStream ? 0.05 : 0.08), 0, isStream ? 2.6 : 2.4, isStream ? 0.16 : 0.24, 1.6, 0xa9aeb3);
    addBox(ax, roofY + (isStream ? 0.135 : 0.21), 0, isStream ? 2.0 : 1.8, 0.02, 1.2, 0x3c4248);
  }
  addBox(0, roofY + 0.03, w * 0.55, L - 2.4, 0.07, 0.34, 0x7d8389);
  addBox(-L / 2 + 1.6, roofY + 0.16, -w * 0.35, 0.08, 0.32, 0.08, 0x3c4248);
  if (cfg.panto && cfg.panto.type !== 'none' && cfg.panto.on.includes(spec.index)) {
    const px = spec.index % 2 === 1 ? 2.6 : -2.6;
    const panto = buildPantograph(cfg.panto.type, roofY, parts, mats);
    panto.position.x = px;
    g.add(panto);
  }
  if (cfg.panto && cfg.panto.type === 'none') {
    for (const ex of [-3, 3]) addBox(ex, roofY + 0.035, 0, 1.4, 0.06, 1.4, 0x3c4248);
  }

  /* --- 하부: 대차·기기함 --- */
  const bx = L / 2 - (L > 20 ? 3.4 : 2.8);
  const oZ = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2);
  for (const bxo of [-bx, bx]) {
    addBox(bxo, 0.56, 0, 2.6, 0.26, 1.86, 0x272b30);
    for (const sz of [-0.93, 0.93]) {
      addBox(bxo, 0.5, sz, 2.9, 0.18, 0.16, 0x272b30);
      for (const sx of [-0.5, 0.5]) addCyl(bxo + sx, 0.76, sz, 0.1, 0.2, 0x4a5158);
    }
    for (const sx of [-0.95, 0.95]) {
      addCyl(bxo + sx, 0.43, 0, 0.07, 1.9, 0x7c838b, oZ);
      for (const sz of [-0.7175, 0.7175]) {
        const p = xf(bxo + sx, 0.43, sz);
        parts.wheelSpecs.push({ x: p[0], y: p[1], z: p[2] });
      }
      for (const sz of [-0.98, 0.98]) addBox(bxo + sx, 0.56, sz, 0.34, 0.26, 0.2, 0x272b30);
    }
  }
  addBox(0, 0.58, 0, L * 0.52, 0.42, 2.3, 0x24282d);
  for (const ex of [-2.6, 0.4, 2.6]) addBox(ex, 0.56, 0, 1.3, 0.5, 1.5, 0x272b30);

  /* --- 객실 내부 (지정 차량) --- */
  if (opts.interior) {
    parts.interiorCarIndex = spec.index;
    const floorY = cy - h + 0.14, ceilY = cy + h - 0.34;
    const cabCut = spec.nose === 'front' ? 2.2 : 0;
    const Lc = L - 0.9 - cabCut;
    const ioff = -cabCut / 2;
    const wallC = 0xe0e3e6, seatC = new T.Color(cfg.lightSeats || '#2d3f86').getHex();
    addBox(ioff, floorY, 0, Lc, 0.06, w * 2 - 0.22, 0x4b5056);
    const ceilMesh = new T.Mesh(new T.BoxGeometry(Lc, 0.06, w * 2 - 0.2), mats.intCeilMat);
    ceilMesh.position.set(ioff, ceilY, 0); g.add(ceilMesh);
    for (const sd of [-1, 1]) {
      const zw = sd * (w - 0.075);
      addBox(ioff, floorY + 0.3, zw, Lc, 0.56, 0.05, wallC);
      addBox(ioff, ceilY - 0.24, zw, Lc, 0.42, 0.05, wallC);
      for (let px = -Lc / 2 + 0.9; px < Lc / 2 - 0.4; px += 1.85) {
        addBox(ioff + px, (floorY + 0.56 + ceilY - 0.42) / 2, zw, 0.13, ceilY - floorY - 0.56, 0.05, wallC);
      }
      const glass = new T.Mesh(new T.PlaneGeometry(Lc, ceilY - floorY - 0.98), mats.intGlassMat);
      glass.position.set(ioff, (floorY + 0.58 + ceilY - 0.45) / 2, zw - sd * 0.02);
      g.add(glass);
      for (const sx of [-6.9, -2.3, 2.3, 6.9]) {
        if (Math.abs(sx) > Lc / 2 - 1) continue;
        addBox(ioff + sx, floorY + 0.46, sd * (w - 0.38), 2.5, 0.14, 0.5, seatC);
        addBox(ioff + sx, floorY + 0.78, sd * (w - 0.16), 2.5, 0.56, 0.09, seatC);
      }
      for (const px of [-7.6, -4.6, -1.5, 1.5, 4.6, 7.6]) {
        if (Math.abs(px) > Lc / 2 - 0.4) continue;
        addCyl(ioff + px, (floorY + ceilY) / 2, sd * 0.42, 0.028, ceilY - floorY, 0xcfd4d9);
      }
      const oX = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2);
      addCyl(ioff, ceilY - 0.4, sd * 0.5, 0.026, Lc - 0.6, 0xcfd4d9, oX);
      const lamp = new T.Mesh(new T.BoxGeometry(Lc - 2.2, 0.04, 0.16), mats.intLampMat);
      lamp.position.set(ioff, ceilY - 0.05, sd * 0.62); g.add(lamp);
    }
    for (const ex of [-Lc / 2 + 0.06, Lc / 2 - 0.06]) {
      for (const sd of [-1, 1]) addBox(ioff + ex, (floorY + ceilY) / 2, sd * 0.9, 0.1, ceilY - floorY, 0.95, wallC);
      addBox(ioff + ex, ceilY - 0.25, 0, 0.1, 0.5, 1.0, wallC);
      addBox(ioff + ex + Math.sign(ex) * 0.3, (floorY + ceilY) / 2, 0, 0.05, ceilY - floorY, 0.9, 0x1a1d21);
    }
    const lcdTex = new T.CanvasTexture(TX.makeInteriorScreenTexture(cfg.dest));
    lcdTex.colorSpace = T.SRGBColorSpace;
    const lcd = new T.Mesh(new T.PlaneGeometry(1.05, 0.27), new T.MeshBasicMaterial({ map: lcdTex, toneMapped: false }));
    lcd.position.set(ioff + 1.6, ceilY - 0.14, 0); lcd.rotation.x = Math.PI / 2; lcd.rotation.y = Math.PI;
    g.add(lcd);
    parts.interiorLocal = { eye: V3(ioff - Lc / 2 + 2.6, floorY + 1.35, 0.18), look: V3(ioff + Lc / 2, floorY + 1.3, 0.0) };
  }
  return g;
}

/* =========================================================
   열차 전체 조립
   ========================================================= */
export function buildTrain(cfg) {
  const specs = getCarSpecs(cfg);
  const root = new T.Group();
  const glowTex = new T.CanvasTexture(TX.makeGlowTexture());
  const boxes = new BoxBatch();
  const cyls = new CylBatch();
  const parts = {
    boxes, cyls, wheels: [], wheelSpecs: [], doorSets: [], pantos: [], lampMats: [], glowSprites: [],
    sideMats: [], interiorMats: [], wipers: [], cabLocal: null, interiorLocal: null, cabDashMat: null,
    interiorCarIndex: 1, glowTex,
  };
  const mats = {
    glowTex,
    bodyMat: new T.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x556677 }),
    batchMat: new T.MeshLambertMaterial({ color: 0xffffff }),
    vertexLambert: new T.MeshLambertMaterial({ vertexColors: true }),
    wheelMat: new T.MeshLambertMaterial({ vertexColors: true }),
    wiperMat: new T.MeshLambertMaterial({ color: 0x15181b }),
    lampWhiteMat: new T.MeshBasicMaterial({ color: 0xfff6e0, toneMapped: false }),
    intLampMat: new T.MeshBasicMaterial({ color: 0xfff4dc, toneMapped: false }),
    intCeilMat: new T.MeshBasicMaterial({ color: 0xd9dee3 }),
    intGlassMat: new T.MeshLambertMaterial({ color: 0xbfe2ff, transparent: true, opacity: 0.13, side: T.DoubleSide, depthWrite: false }),
  };

  let total = specs.reduce((s, c) => s + c.len, 0) + GAP * (specs.length - 1);
  // index 0(선두차)이 +X 끝에 오도록 배치한다 (전면이 +X 를 향함)
  let cursor = total / 2;
  const cars = [];
  const interiorIdx = cfg.interiorCar ?? (specs.findIndex((s) => s.index > 0 && !s.double) >= 0 ? specs.findIndex((s) => s.index > 0 && !s.double) : 0);
  for (const spec of specs) {
    const cx = cursor - spec.len / 2;
    cursor -= spec.len + GAP;
    if (spec.nose === 'tail') {
      // 꼬리차는 차체·패널·문을 carGroup 회전으로 뒤집고, 배치 항목은 xf 로 반영
      const carGroup = buildCarAsTail(cfg, spec, cx, parts, mats, { interior: spec.index === interiorIdx });
      root.add(carGroup);
      cars.push({ cx, spec, group: carGroup });
    } else {
      const carGroup = buildCar(cfg, spec, cx, parts, mats, { interior: spec.index === interiorIdx });
      root.add(carGroup);
      cars.push({ cx, spec, group: carGroup });
    }
    if (spec.index < specs.length - 1) {
      boxes.add(cx - spec.len / 2 - GAP / 2, spec.cy + 0.06, 0, GAP + 0.3, 2.5, 2.3, 0x1a1d21);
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
    { geo: zCyl(0.43, 0.11), matrix: new T.Matrix4(), color: 0x383d43 },
    { geo: zCyl(0.475, 0.025), matrix: new T.Matrix4().makeTranslation(0, 0, -0.065), color: 0x70777e },
    { geo: zCyl(0.2, 0.05), matrix: new T.Matrix4().makeTranslation(0, 0, 0.085), color: 0x7c838b },
  ]);
  const wheelInst = new T.InstancedMesh(wheelGeo, mats.wheelMat, Math.max(1, parts.wheelSpecs.length));
  wheelInst.frustumCulled = false;
  root.add(wheelInst);
  parts.wheels.push({ inst: wheelInst, specs: parts.wheelSpecs });   // 호환용
  parts.wheelInst = wheelInst;

  /* ---------- 상태 ---------- */
  const state = { doorOpen: 0, interior: false, heads: false, raise: 0 };
  let isNight = false;
  const _m4 = new T.Matrix4(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3(1, 1, 1), _rz = new T.Quaternion();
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
        _m4.compose(_p.set(sp.x, sp.y, sp.z), _rz, _s);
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
      // 팬터그래프 승강·스파크
      const target = runningSpeed > 0.05 ? 1 : 0.86;
      state.raise += (target - state.raise) * Math.min(1, dt * 3.4);
      for (const p of parts.pantos) {
        p.group.scale.y = state.raise + (runningSpeed > 0.05 ? Math.sin(time * 9 + p.phase) * 0.006 : 0);
        const sp = runningSpeed > 0.6 ? (0.25 + Math.random() * 0.65) * (Math.random() > 0.82 ? 1 : 0.15) : 0;
        p.spark.material.opacity += (sp - p.spark.material.opacity) * Math.min(1, dt * 22);
      }
      // 와이퍼
      if (runningSpeed > 0.05) {
        for (const wp of parts.wipers) wp.pivot.rotation.z = wp.base + Math.sin(time * 1.9 + wp.phase) * 0.42;
      }
      // 조명
      const nightBoost = isNight ? 1 : 0.55;
      for (const lm of parts.lampMats) lm.mat.emissiveIntensity = state.heads ? (lm.tail ? 1.9 : 2.6) : 0;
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

/* 꼬리차: 차체·패널·문·팬터는 carGroup 을 180° 돌려 붙이고, 배치 항목은 반전 좌표로 직접 넣는다.
   buildCar 는 carGroup 을 회전 없이 만들되, flip 이면 배치 좌표만 반전한다(xf). 그래서 여기서는
   carGroup 회전만 건다. */
function buildCarAsTail(cfg, spec, cx, parts, mats, opts) {
  const carGroup = buildCar(cfg, spec, cx, parts, mats, opts);
  // buildCar 안에서 flip=true 로 배치·차륜은 반전 좌표로 들어갔고, 메시들은 로컬 좌표이므로 회전만 적용
  carGroup.rotation.y = Math.PI;
  return carGroup;
}

export function disposeObject(root) {
  if (!root) return;
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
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

// 🚗 서울 실차 교통 NPC — 한국 대표 차종 9종(세단·그랜저·서울 택시·SUV·미니밴·해치백·1톤 트럭·간선 파랑버스·지선 초록버스)
// 차체 프로파일 Extrude + 유리/트림/번호판(버텍스 컬러 병합) + 4바퀴 회전 접지 + 야간 전조등/테일램프 자동 점등 + 차간거리 유지
import * as T from '../landing/vendor/three.module.min.js';
import { LANE_W, clamp, roadTerrainHeight, WATER_Y } from './map.js?v=20261231busan8';
const SPAWN_X = 1780*3.04, SPAWN_Z = -920*2.7735;

/* ---------- 도로 샘플 거리 조회 (roads.js 의존 없이 독립) ---------- */
function sampleAtDist(samples, d) {
  const n = samples.length;
  if (d <= 0) return { ...samples[0], dist: 0 };
  if (d >= samples[n - 1].dist) return { ...samples[n - 1], dist: samples[n - 1].dist };
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (samples[mid].dist <= d) lo = mid; else hi = mid; }
  const a = samples[lo], b = samples[lo + 1];
  const t = (d - a.dist) / Math.max(1e-6, b.dist - a.dist);
  const tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t;
  const l = Math.hypot(tx, tz) || 1;
  const ntx = tx / l, ntz = tz / l;
  return {
    x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t,
    tx: ntx, tz: ntz, nx: -ntz, nz: ntx, dist: d,
  };
}

/* ---------- 차종 정의 (실차 비율 · 한국 도로 감성) ---------- */
const TYPES = {
  sedan: {
    name: '세단(쏘나타)', L: 4.90, W: 1.86,
    profile: [[-2.45, 0.24], [2.45, 0.24], [2.45, 0.74], [2.32, 0.86], [0.98, 0.99], [0.30, 1.40], [-0.95, 1.44], [-1.62, 1.04], [-2.30, 0.98], [-2.45, 0.86]],
    glass: { zFB: 0.98, yFB: 0.99, zRF: 0.30, yRF: 1.40, zRR: -0.95, yRR: 1.44, zRB: -1.62, yRB: 1.04, belt: 1.01, front: 0.34, rear: -1.16 },
    wheel: { r: 0.34, f: 1.52, b: -1.40, w: 0.22, x: 0.80 }, headY: 0.74, tailY: 0.90, plateZ: 2.40,
    colors: [0xf2f3f4, 0xc9cdd1, 0x24292e, 0x555c63, 0x1f3555, 0x8d2b2b, 0x2c5f8f, 0xd9d3c6, 0x8a8f96, 0x6b7078],
  },
  grandeur: {
    name: '대형 세단(그랜저)', L: 5.02, W: 1.90,
    profile: [[-2.51, 0.24], [2.51, 0.24], [2.51, 0.76], [2.38, 0.88], [1.06, 1.02], [0.34, 1.42], [-1.02, 1.47], [-1.72, 1.06], [-2.36, 1.0], [-2.51, 0.88]],
    glass: { zFB: 1.06, yFB: 1.02, zRF: 0.34, yRF: 1.42, zRR: -1.02, yRR: 1.47, zRB: -1.72, yRB: 1.06, belt: 1.04, front: 0.38, rear: -1.24 },
    wheel: { r: 0.35, f: 1.56, b: -1.44, w: 0.23, x: 0.82 }, headY: 0.76, tailY: 0.92, plateZ: 2.46,
    colors: [0x14161a, 0xf2f3f4, 0xc9cdd1, 0x1f3555, 0x3b3f4a, 0x5a4636, 0x8a8f96],
  },
  taxi: {
    name: '서울 택시', L: 4.90, W: 1.86,
    profile: [[-2.45, 0.24], [2.45, 0.24], [2.45, 0.74], [2.32, 0.86], [0.98, 0.99], [0.30, 1.40], [-0.95, 1.44], [-1.62, 1.04], [-2.30, 0.98], [-2.45, 0.86]],
    glass: { zFB: 0.98, yFB: 0.99, zRF: 0.30, yRF: 1.40, zRR: -0.95, yRR: 1.44, zRB: -1.62, yRB: 1.04, belt: 1.01, front: 0.34, rear: -1.16 },
    wheel: { r: 0.34, f: 1.52, b: -1.40, w: 0.22, x: 0.80 }, headY: 0.74, tailY: 0.90, plateZ: 2.40,
    colors: [0xf29a3a, 0xf2f3f4, 0xc9cdd1, 0xe0b83a, 0xffb14a],
    taxi: true,
  },
  suv: {
    name: 'SUV(쏘렌토/싼타페)', L: 4.82, W: 1.92,
    profile: [[-2.41, 0.30], [2.41, 0.30], [2.41, 0.88], [2.30, 1.02], [1.06, 1.10], [0.56, 1.66], [-1.92, 1.72], [-2.26, 1.24], [-2.40, 1.04], [-2.41, 0.90]],
    glass: { zFB: 1.06, yFB: 1.10, zRF: 0.56, yRF: 1.66, zRR: -1.92, yRR: 1.72, zRB: -2.22, yRB: 1.26, belt: 1.12, front: 0.62, rear: -1.86 },
    wheel: { r: 0.37, f: 1.45, b: -1.42, w: 0.25, x: 0.83 }, headY: 0.92, tailY: 1.02, plateZ: 2.36,
    colors: [0x24292e, 0xf2f3f4, 0x555c63, 0x2c4a3a, 0x8a8f96, 0xd9d3c6, 0x1f3555],
  },
  minivan: {
    name: '미니밴(스타리아/카니발)', L: 5.15, W: 1.99,
    profile: [[-2.57, 0.30], [2.57, 0.30], [2.57, 0.84], [2.46, 1.0], [1.95, 1.14], [1.22, 1.84], [-2.24, 1.95], [-2.48, 1.34], [-2.56, 1.06], [-2.57, 0.90]],
    glass: { zFB: 1.95, yFB: 1.14, zRF: 1.22, yRF: 1.84, zRR: -2.24, yRR: 1.95, zRB: -2.46, yRB: 1.36, belt: 1.16, front: 1.30, rear: -2.2 },
    wheel: { r: 0.37, f: 1.62, b: -1.52, w: 0.25, x: 0.87 }, headY: 0.94, tailY: 1.08, plateZ: 2.52,
    colors: [0xf2f3f4, 0x24292e, 0x8a8f96, 0x3b5a6e, 0xd9d3c6, 0x555c63],
  },
  hatch: {
    name: '소형 해치백', L: 4.05, W: 1.78,
    profile: [[-2.02, 0.26], [2.02, 0.26], [2.02, 0.72], [1.90, 0.86], [0.98, 0.96], [0.36, 1.44], [-1.42, 1.50], [-1.86, 1.04], [-2.0, 0.92], [-2.02, 0.80]],
    glass: { zFB: 0.98, yFB: 0.96, zRF: 0.36, yRF: 1.44, zRR: -1.42, yRR: 1.50, zRB: -1.82, yRB: 1.06, belt: 0.98, front: 0.42, rear: -1.38 },
    wheel: { r: 0.31, f: 1.24, b: -1.24, w: 0.20, x: 0.77 }, headY: 0.72, tailY: 0.88, plateZ: 1.98,
    colors: [0xe0b83a, 0x3b6ea8, 0xc94f4f, 0xf2f3f4, 0x35a37a, 0x7a5cc4, 0x24292e],
  },
  truck: {
    name: '1톤 트럭(포터)', L: 5.10, W: 1.74,
    profile: [[0.60, 0.34], [2.55, 0.34], [2.55, 1.0], [2.44, 1.22], [2.18, 1.92], [1.0, 1.96], [0.74, 1.84], [0.60, 1.3]],
    glass: null, belt: 1.22, wheel: { r: 0.32, f: 1.72, b: -1.46, w: 0.22, x: 0.74 }, headY: 0.82, tailY: 0.78, plateZ: 2.5,
    colors: [0x2c5f8f, 0xf2f3f4, 0xc9cdd1, 0x3b6ea8, 0x555c63],
    truck: true,
  },
  bus_blue: {
    name: '간선 시내버스(파랑)', L: 10.9, W: 2.49,
    profile: [[-5.45, 0.35], [5.45, 0.35], [5.5, 0.9], [5.46, 2.95], [5.2, 3.12], [-5.32, 3.12], [-5.46, 2.96], [-5.46, 0.8]],
    glass: null, belt: 1.05, wheel: { r: 0.48, f: 3.42, b: -3.02, w: 0.30, x: 1.07 }, headY: 0.78, tailY: 1.05, plateZ: 5.44,
    colors: [0x2b5fd0], bus: true, routeColor: 0x2b5fd0,
  },
  bus_green: {
    name: '지선 시내버스(초록)', L: 10.2, W: 2.45,
    profile: [[-5.1, 0.35], [5.1, 0.35], [5.15, 0.9], [5.11, 2.9], [4.86, 3.06], [-4.98, 3.06], [-5.11, 2.9], [-5.11, 0.8]],
    glass: null, belt: 1.05, wheel: { r: 0.46, f: 3.2, b: -2.85, w: 0.28, x: 1.05 }, headY: 0.78, tailY: 1.02, plateZ: 5.1,
    colors: [0x2e9b52], bus: true, routeColor: 0x2e9b52,
  },
};
const TYPE_KEYS = Object.keys(TYPES);
const BUS_KEYS = ['bus_blue', 'bus_green'];

/* ---------- 버텍스 컬러 병합 (유리·트림·번호판·버스 도색 등) ---------- */
const unitBox = new T.BoxGeometry(1, 1, 1);
const unitCyl = new T.CylinderGeometry(1, 1, 1, 12);
const cTmpColor = new T.Color();
function colorMerge(items) {
  const pos = [], nor = [], col = [];
  for (const it of items) {
    const src = (it.geo || unitBox).index ? (it.geo || unitBox).toNonIndexed() : (it.geo || unitBox).clone();
    const m = new T.Matrix4().compose(
      new T.Vector3(it.x || 0, it.y || 0, it.z || 0),
      new T.Quaternion().setFromEuler(new T.Euler(it.rx || 0, it.ry || 0, it.rz || 0)),
      new T.Vector3(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1),
    );
    src.applyMatrix4(m);
    cTmpColor.setHex(it.color ?? 0x202428);
    const p = src.attributes.position, n = src.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(cTmpColor.r, cTmpColor.g, cTmpColor.b);
    }
    src.dispose();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
const bx = (w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) => ({ geo: unitBox, x, y, z, sx: w, sy: h, sz: d, rx, ry, rz, color });

/* ---------- 차체 프로파일 Extrude 지오메트리 ---------- */
function bodyGeo(T0) {
  const { profile, W } = T0;
  const shape = new T.Shape();
  shape.moveTo(profile[0][0], profile[0][1]);
  for (let i = 1; i < profile.length; i++) shape.lineTo(profile[i][0], profile[i][1]);
  shape.closePath();
  const depth = W - 0.1;
  const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2, curveSegments: 4 });
  g.rotateY(-Math.PI / 2);
  g.translate(W / 2 - 0.05, 0, 0); // extrude z(-0.05..depth+0.05) → x(0.05-W..0.05) + 이동 → [-W/2, W/2] 중심 정렬
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

/* ---------- 유리·트림·디테일 지오메트리 ---------- */
const GLASS = 0x16283a, GLASS_L = 0x1b3148, DARK = 0x15181c, PLATE = 0xe8e6dc, CHROME = 0xbfc7cf;
function detailGeo(type, T0) {
  const { W, L } = T0;
  const items = [];
  if (T0.bus) {
    const halfL = L / 2;
    // 측면 창밴드 (기둥 간격으로 분할)
    const winY = 1.95, winH = 0.98, x = W / 2 + 0.012;
    const segs = 6, total = L - 1.9;
    for (let i = 0; i < segs; i++) {
      const zc = -halfL + 0.95 + total * (i + 0.5) / segs;
      const w = total / segs - 0.16;
      items.push(bx(0.02, winH, w, x, winY, zc, GLASS_L));
      items.push(bx(0.02, winH, w, -x, winY, zc, GLASS_L));
      // 기둥 (어두운 틴트)
      if (i > 0) {
        const zp = -halfL + 0.95 + total * i / segs;
        items.push(bx(0.022, winH + 0.08, 0.12, x, winY, zp, DARK));
        items.push(bx(0.022, winH + 0.08, 0.12, -x, winY, zp, DARK));
      }
    }
    // 앞 유리 · 뒤 유리
    items.push(bx(W * 0.88, 1.0, 0.03, 0, 2.0, halfL + 0.025, GLASS_L));
    items.push(bx(W * 0.84, 0.8, 0.03, 0, 2.1, -halfL - 0.025, GLASS_L));
    // 앞문(운전석) · 뒤문
    items.push(bx(0.03, 2.15, 0.12, W / 2 + 0.006, 1.6, halfL - 0.95, DARK));
    items.push(bx(0.03, 2.15, 0.12, -W / 2 - 0.006, 1.6, halfL - 2.5, DARK));
    // 흰색 스트라이프 + 도색 라인
    const route = T0.routeColor;
    items.push(bx(0.022, 0.2, L - 1.0, W / 2 + 0.014, 1.28, 0, 0xf2f3f4));
    items.push(bx(0.022, 0.2, L - 1.0, -W / 2 - 0.014, 1.28, 0, 0xf2f3f4));
    items.push(bx(0.022, 0.09, L - 1.0, W / 2 + 0.015, 1.04, 0, route));
    items.push(bx(0.022, 0.09, L - 1.0, -W / 2 - 0.015, 1.04, 0, route));
    // 행선지 LED 보드 (앞면 상단) · 번호판 · 범퍼 · 루프 AC · 사이드미러
    items.push(bx(W * 0.62, 0.24, 0.04, 0, 2.72, halfL + 0.03, 0x0c0f14));
    items.push(bx(W * 0.5, 0.1, 0.045, 0, 2.72, halfL + 0.035, 0xffb23a));
    items.push(bx(0.5, 0.13, 0.03, 0, 0.56, halfL + 0.04, PLATE));
    items.push(bx(0.5, 0.13, 0.03, 0, 0.62, -halfL - 0.04, PLATE));
    items.push(bx(W * 0.94, 0.3, 0.18, 0, 0.5, halfL - 0.02, DARK));
    items.push(bx(W * 0.94, 0.3, 0.18, 0, 0.5, -halfL + 0.02, DARK));
    items.push(bx(1.9, 0.26, 3.4, 0, 3.2, -1.2, 0xcfd3d6));
    items.push(bx(0.12, 0.34, 0.22, W / 2 + 0.2, 1.9, halfL - 0.35, DARK));
    items.push(bx(0.12, 0.34, 0.22, -W / 2 - 0.2, 1.9, halfL - 0.35, DARK));
    return colorMerge(items);
  }
  if (T0.truck) {
    const halfL = L / 2;
    // 화물 적재함 (스틸 베드 + 측면 게이트 + 적재 화물)
    items.push(bx(W, 0.09, 3.15, 0, 0.92, -0.95, 0x6f7880));
    items.push(bx(0.05, 0.36, 3.15, W / 2 - 0.03, 1.14, -0.95, 0x7b858d));
    items.push(bx(0.05, 0.36, 3.15, -W / 2 + 0.03, 1.14, -0.95, 0x7b858d));
    items.push(bx(W, 0.36, 0.05, 0, 1.14, -2.5, 0x7b858d));
    items.push(bx(W * 0.82, 0.22, 4.5, 0, 0.5, 0.0, 0x2a2e33)); // 섀시
    items.push(bx(1.15, 0.05, 0.05, 0, 0.92, 2.53, 0x2a2e33)); // 캡 뒤 프레임
    // 적재 화물 박스 (운반 중인 짐)
    items.push(bx(0.72, 0.55, 0.82, -0.28, 1.33, -1.55, 0xb08a5a));
    items.push(bx(0.6, 0.42, 0.66, 0.36, 1.26, -0.45, 0x8a9bb0));
    items.push(bx(0.55, 0.38, 0.55, -0.2, 1.24, 0.25, 0xc9b28a));
    // 캡 유리
    if (T0.profile) {
      const zFB = 2.2, yFB = 1.26, zRF = 1.86, yRF = 1.92;
      const dz = zRF - zFB, dy = yRF - yFB, len = Math.hypot(dz, dy), ang = Math.atan2(-dy, dz);
      items.push(bx(W * 0.86, 0.03, len * 0.92, 0, (yFB + yRF) / 2 + 0.05, (zFB + zRF) / 2 + 0.04, GLASS_L, ang, 0, 0));
      items.push(bx(0.02, 0.5, 0.62, W / 2 + 0.006, 1.56, 1.45, GLASS_L));
      items.push(bx(0.02, 0.5, 0.62, -W / 2 - 0.006, 1.56, 1.45, GLASS_L));
      items.push(bx(0.02, 0.44, 0.5, W / 2 + 0.008, 1.56, 0.86, GLASS_L));
      items.push(bx(0.02, 0.44, 0.5, -W / 2 - 0.008, 1.56, 0.86, GLASS_L));
    }
    // 그릴 · 범퍼 · 번호판 · 미러 · 창문 (캡)
    items.push(bx(W * 0.62, 0.26, 0.04, 0, 0.98, 2.53, DARK));
    items.push(bx(W * 0.94, 0.26, 0.16, 0, 0.46, 2.48, DARK));
    items.push(bx(W * 0.94, 0.24, 0.14, 0, 0.48, -2.52, DARK));
    items.push(bx(0.42, 0.11, 0.03, 0, 0.58, 2.575, PLATE));
    items.push(bx(0.42, 0.11, 0.03, 0, 0.62, -2.6, PLATE));
    items.push(bx(0.1, 0.26, 0.2, W / 2 + 0.14, 1.42, 1.96, DARK));
    items.push(bx(0.1, 0.26, 0.2, -W / 2 - 0.14, 1.42, 1.96, DARK));
    return colorMerge(items);
  }
  // 승용차 공통
  const G = T0.glass, halfW = W / 2 + 0.012;
  // 측면 창문 (앞/뒤 분할)
  const yBot = G.belt + 0.02, yTop = Math.min(G.yRF, G.yRR) - 0.06;
  const hSide = Math.max(0.2, yTop - yBot);
  const yc = (yBot + yTop) / 2;
  const midZ = (G.front + G.rear) / 2;
  const fwZ0 = midZ + 0.07, fwZ1 = G.front + 0.03;
  const rearZ0 = G.rear - 0.03, rearZ1 = midZ - 0.07;
  if (rearZ1 - rearZ0 > 0.25) {
    items.push(bx(0.03, hSide, rearZ1 - rearZ0, halfW, yc, (rearZ0 + rearZ1) / 2, GLASS_L));
    items.push(bx(0.03, hSide, rearZ1 - rearZ0, -halfW, yc, (rearZ0 + rearZ1) / 2, GLASS_L));
  }
  if (fwZ1 - fwZ0 > 0.25) {
    items.push(bx(0.03, hSide, fwZ1 - fwZ0, halfW, yc, (fwZ0 + fwZ1) / 2, GLASS_L));
    items.push(bx(0.03, hSide, fwZ1 - fwZ0, -halfW, yc, (fwZ0 + fwZ1) / 2, GLASS_L));
  }
  // 앞유리 · 뒷유리 (경사 박스)
  const slopeBox = (z0, y0, z1, y1, width, color) => {
    const dz = z1 - z0, dy = y1 - y0, len = Math.hypot(dz, dy), ang = Math.atan2(-dy, dz);
    // 바깥쪽 법선(위·앞/뒤)으로 살짝 띄워 차체 베벨 밖으로 노출
    const sgn = dz < 0 ? 1 : -1;
    const ny = (-dz / len) * sgn, nz = (dy / len) * sgn;
    items.push(bx(width, 0.025, len * 0.92, 0, (y0 + y1) / 2 + ny * 0.032, (z0 + z1) / 2 + nz * 0.032, color, ang, 0, 0));
  };
  slopeBox(G.zRB + 0.02, G.yRB, G.zRR - 0.02, G.yRR, W * 0.82, GLASS_L);
  slopeBox(G.zFB - 0.02, G.yFB, G.zRF + 0.02, G.yRF, W * 0.84, GLASS_L);
  // 범퍼 · 그릴 · 번호판 · 미러
  const halfL = L / 2;
  items.push(bx(W * 0.92, 0.22, 0.16, 0, 0.36, halfL - 0.05, DARK));
  items.push(bx(W * 0.92, 0.22, 0.16, 0, 0.38, -halfL + 0.05, DARK));
  items.push(bx(W * 0.55, 0.15, 0.05, 0, T0.headY - 0.06, halfL + 0.01, DARK));
  items.push(bx(0.5, 0.12, 0.03, 0, 0.5, halfL + 0.035, PLATE));
  items.push(bx(0.5, 0.12, 0.03, 0, 0.58, -halfL - 0.035, PLATE));
  items.push(bx(0.14, 0.08, 0.10, W / 2 + 0.07, G.belt + 0.03, G.front - 0.28, DARK));
  items.push(bx(0.14, 0.08, 0.10, -W / 2 - 0.07, G.belt + 0.03, G.front - 0.28, DARK));
  // 창문 테두리 얇은 크롬 트림
  items.push(bx(0.012, 0.02, fwZ1 - fwZ0 + 0.05, halfW + 0.008, yBot - 0.015, (fwZ0 + fwZ1) / 2, CHROME));
  items.push(bx(0.012, 0.02, fwZ1 - fwZ0 + 0.05, -halfW - 0.008, yBot - 0.015, (fwZ0 + fwZ1) / 2, CHROME));
  if (T0.taxi) {
    // 서울 택시 캡등 + 빈차 표시등
    items.push(bx(0.44, 0.06, 0.16, 0, 1.47, -0.25, DARK));
    items.push(bx(0.36, 0.15, 0.13, 0, 1.57, -0.25, 0xffc23a));
    items.push(bx(0.3, 0.06, 0.135, 0, 1.58, -0.25, 0xffffff));
  }
  return colorMerge(items);
}

function lightsGeo(type, T0) {
  const { W, L } = T0, halfL = L / 2;
  const items = [];
  const bus = !!T0.bus, truck = !!T0.truck;
  const hx = W / 2 - (bus ? 0.36 : truck ? 0.3 : 0.3), hy = T0.headY, hz = halfL + 0.03;
  const hw = bus ? 0.36 : 0.38, hh = bus ? 0.16 : 0.15;
  items.push(bx(hw, hh, 0.04, hx, hy, hz, 0xfff4d0), bx(hw, hh, 0.04, -hx, hy, hz, 0xfff4d0));
  const ty = T0.tailY, tw = bus ? 0.32 : 0.40, th = bus ? 0.34 : 0.15;
  items.push(bx(tw, th, 0.04, hx, ty, -hz, 0xff2a1e), bx(tw, th, 0.04, -hx, ty, -hz, 0xff2a1e));
  if (bus) {
    // 상단 보조등
    items.push(bx(0.24, 0.1, 0.04, W / 2 - 0.5, 2.7, halfL + 0.04, 0xffb23a), bx(0.24, 0.1, 0.04, -W / 2 + 0.5, 2.7, halfL + 0.04, 0xffb23a));
  }
  return colorMerge(items);
}

/* ---------- 바퀴 (전 차량 공용 InstancedMesh) ---------- */
function wheelGeo() {
  const tire = new T.CylinderGeometry(1, 1, 1, 14);
  tire.rotateZ(Math.PI / 2);
  const rim = new T.CylinderGeometry(0.62, 0.62, 1.04, 10);
  rim.rotateZ(Math.PI / 2);
  const hub = new T.CylinderGeometry(0.2, 0.2, 1.1, 8);
  hub.rotateZ(Math.PI / 2);
  return colorMerge([
    { geo: tire, color: 0x14171a },
    { geo: rim, color: 0x8d97a1 },
    { geo: hub, color: 0x2a3036 },
  ]);
}

/* =====================================================================
   교통 시스템
   ===================================================================== */
export function buildTraffic(group, roadInfos, opts = {}) {
  const low = !!opts.low;
  const mobile = !!opts.mobile;
  const targetCount = opts.count || (mobile ? 60 : low ? 72 : 108);

  // 주행 가능 도로 풀
  const drivable = roadInfos.filter((r) => !r.def.walkOnly && r.def.width>=5 && r.def.kind!=='alley' && r.length > 70);
  const inJunction=(info,d)=> (info.cuts||[]).some(([a,b])=>d>a-5&&d<b+5);
  const laneHalf = (info) => Math.max(1, info.def.oneway?info.def.lanes:Math.floor(info.def.lanes / 2));
  const innerEdge = (info) => (info.medianW || 0) / 2;
  const pickDir=info=>info.def.oneway?1:(Math.random()<.5?1:-1);
  const offset=(info,dir,li)=>info.def.oneway?-info.hw+(li+.5)*info.def.laneW:dir*(innerEdge(info)+(li+.5)*info.def.laneW);

  const masc = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0.42 });
  const vcMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.34 });
  const lightsMat = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: 0x666666 });

  // 타입별 지오메트리 + InstancedMesh 준비
  const geoByType = {};
  for (const k of TYPE_KEYS) {
    const T0 = TYPES[k];
    geoByType[k] = { body: bodyGeo(T0), details: detailGeo(k, T0), lights: lightsGeo(k, T0) };
  }
  const cars = [];
  const well = (info) => info.def.kind === 'arterial' || info.def.kind === 'street' || info.def.kind === 'bridge' || info.def.kind === 'expressway';
  const pickType = (info) => {
    const r = Math.random();
    const allowBus = (info.def.kind === 'arterial' || (info.def.kind === 'bridge' && info.def.lanes >= 8)) && info.length > 220;
    if (allowBus && r < 0.09) return BUS_KEYS[Math.floor(Math.random() * 2)];
    if (allowBus && r < 0.13) return 'truck';
    if (r < 0.25) return 'taxi';
    if (r < 0.42) return 'sedan';
    if (r < 0.54) return 'grandeur';
    if (r < 0.70) return 'suv';
    if (r < 0.79) return 'minivan';
    if (r < 0.95) return 'hatch';
    return 'sedan';
  };
  const baseSpeedFor = (info, type) => {
    const kind = info.def.kind;
    let v = kind === 'expressway' ? 19 + Math.random() * 6 : kind === 'bridge' ? 12 + Math.random() * 4 : kind === 'arterial' ? 10 + Math.random() * 4.5 : 8 + Math.random() * 3;
    if (TYPES[type].bus) v *= 0.78;
    if (type === 'truck') v *= 0.85;
    return Math.min(v,(info.def.speed||50)/3.6);
  };

  // 도로별 초기 차량 수 (길이·차로 비례)
  const totalLen = drivable.reduce((s, r) => s + r.length * r.def.lanes, 0) || 1;
  function spawnOnRoad(info, s = null, dir = null, laneIdx = null, type = null) {
    const lanes = laneHalf(info);
    const ty = type || pickType(info);
    const td = TYPES[ty];
    let li = laneIdx;
    if (li == null) {
      if (td.bus || ty === 'truck') li = lanes - 1; // 커브사이드(버스전용·화물) 차로 선호
      else li = Math.floor(Math.random() * lanes);
    }
    li = clamp(li, 0, lanes - 1);
    const d = info.def.oneway?1:(dir ?? pickDir(info));
    const offMag = innerEdge(info) + li * (info.def.laneW||LANE_W) + (info.def.laneW||LANE_W) / 2;
    const laneOffset = offset(info,d,li);
    const color = td.colors[Math.floor(Math.random() * td.colors.length)];
    const car = {
      type: ty, td, info, infoIdx: drivable.indexOf(info), dir: d, laneIdx: li, laneOffset,
      s: s ?? 10 + Math.random() * Math.max(1, info.length - 20),
      base: baseSpeedFor(info, ty), speed: 0, color,
      len: td.L, spin: Math.random() * 6,
    };
    if(inJunction(info,car.s)||cars.some(c=>c.info===info&&c.dir===d&&c.laneIdx===li&&Math.abs(c.s-car.s)<(c.len+car.len)/2+4))return null;
    car.speed = car.base;
    cars.push(car);
    return car;
  }

  // 초기 배치: 70% 는 도심(플레이어 스폰 인근)에, 30% 는 전 도로에 분산
  let guard = 0;
  while (cars.length < targetCount && guard++ < 4000) {
    const r = Math.random();
    const info = drivable[Math.floor(Math.random() * drivable.length)];
    if (r < 0.7) {
      // 스폰(광화문·도심) 근처 도로 위 우선 배치
      const downtown = drivable.filter((q) => {
        let bd = 1e9;
        for (let i = 0; i < q.samples.length; i += 4) bd = Math.min(bd, Math.hypot(q.samples[i].x - SPAWN_X, q.samples[i].z - SPAWN_Z));
        return bd < 420;
      });
      if (!downtown.length) continue;
      const near = downtown[Math.floor(Math.random() * downtown.length)];
      // 스폰 인근 거리 찾기
      let bestI = 0, bd = 1e9;
      for (let i = 0; i < near.samples.length; i++) { const dd = Math.hypot(near.samples[i].x - SPAWN_X, near.samples[i].z - SPAWN_Z); if (dd < bd) { bd = dd; bestI = i; } }
      if (bd > 380) continue;
      const s = clamp(near.samples[bestI].dist + (Math.random() - 0.5) * 320, 8, near.length - 8);
      // 같은 차로 겹침 방지
      const dir = pickDir(near), li = Math.floor(Math.random() * laneHalf(near));
      if (cars.some((c) => c.info === near && c.dir === dir && c.laneIdx === li && Math.abs(c.s - s) < 12)) continue;
      spawnOnRoad(near, s, dir, li);
    } else {
      spawnOnRoad(info);
    }
  }
  const N = cars.length;
  cars.forEach((c, i) => { c.gidx = i; });

  // 타입별 인스턴스 메시
  const typeMeshes = {};
  const counts = {};
  for (const k of TYPE_KEYS) counts[k] = 0;
  for (const c of cars) counts[c.type]++;
  const dummy = new T.Object3D();
  const colorObj = new T.Color();
  for (const k of TYPE_KEYS) {
    const n = counts[k];
    if (!n) continue;
    const b = new T.InstancedMesh(geoByType[k].body, masc, n);
    const d = new T.InstancedMesh(geoByType[k].details, vcMat, n);
    const l = new T.InstancedMesh(geoByType[k].lights, lightsMat, n);
    b.frustumCulled = false; d.frustumCulled = false; l.frustumCulled = false;
    group.add(b, d, l);
    typeMeshes[k] = { body: b, details: d, lights: l, cursor: 0 };
  }
  for (const c of cars) {
    const tm = typeMeshes[c.type];
    tm.body.setColorAt(tm.cursor, colorObj.setHex(c.color));
    c.inst = tm.cursor++;
  }
  for (const k in typeMeshes) if (typeMeshes[k].body.instanceColor) typeMeshes[k].body.instanceColor.needsUpdate = true;

  // 전 차량 공용 바퀴
  const wheels = new T.InstancedMesh(wheelGeo(), vcMat, N * 4);
  wheels.frustumCulled = false;
  group.add(wheels);

  /* ---------- 배치 행렬 ---------- */
  const qCar = new T.Quaternion(), qSpin = new T.Quaternion(), qW = new T.Quaternion();
  const vPos = new T.Vector3(), vScl = new T.Vector3(), vWPos = new T.Vector3(), vAxisX = new T.Vector3(1, 0, 0);
  const mCar = new T.Matrix4(), mWheel = new T.Matrix4(), mTmp = new T.Matrix4();
  const wheelLocal = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  function writeCar(carf, t) {
    const p = sampleAtDist(carf.info.samples, carf.s);
    const x = p.x + p.nx * carf.laneOffset, z = p.z + p.nz * carf.laneOffset;
    const fx = p.tx * carf.dir, fz = p.tz * carf.dir;
    const yaw = Math.atan2(fx, fz);
    const isGround=carf.info.def.layer===0&&!carf.info.def.bridge&&!carf.info.def.tunnel;
    const y=isGround?Math.max(roadTerrainHeight(x,z),WATER_Y+.25)+.16:p.y;
    dummy.position.set(x, y + 0.015, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    const tm = typeMeshes[carf.type];
    tm.body.setMatrixAt(carf.inst, dummy.matrix);
    tm.details.setMatrixAt(carf.inst, dummy.matrix);
    tm.lights.setMatrixAt(carf.inst, dummy.matrix);
    // 바퀴 4개
    const wh = carf.td.wheel;
    const spinAng = -carf.s * carf.dir * (carf.dir === 1 ? 1 : 1) / Math.max(0.1, wh.r); // 굴러간 거리 / 반지름
    const wl = carf.td.W / 2 - (carf.td.bus ? 0.17 : 0.12);
    // 로컬 위치: 앞좌/앞우/뒤좌/뒤우
    const positions = [
      [wl, wh.r, wh.f], [-wl, wh.r, wh.f], [wl, wh.r, wh.b], [-wl, wh.r, wh.b],
    ];
    qCar.setFromEuler(new T.Euler(0, yaw, 0));
    qSpin.setFromAxisAngle(vAxisX, -spinAng);
    for (let k = 0; k < 4; k++) {
      vPos.set(positions[k][0], positions[k][1], positions[k][2]).applyQuaternion(qCar);
      vWPos.set(x + vPos.x, y + 0.015 + vPos.y, z + vPos.z);
      vScl.set(wh.w, wh.r, wh.r);
      mWheel.compose(vWPos, qSpin, vScl);
      wheels.setMatrixAt(carf.gidx * 4 + k, mWheel);
    }
  }
  for (const c of cars) writeCar(c, 0);
  for (const k in typeMeshes) {
    const tm = typeMeshes[k];
    tm.body.instanceMatrix.needsUpdate = true; tm.details.instanceMatrix.needsUpdate = true; tm.lights.instanceMatrix.needsUpdate = true;
  }
  wheels.instanceMatrix.needsUpdate = true;

  /* ---------- 플레이어 주변 스트리밍 재배치 ---------- */
  let lastStream = -1e9;
  let focus = { x: SPAWN_X, z: SPAWN_Z };
  function streamNear(px, pz, now) {
    // 주변 도로 샘플 수집 (120~330m)
    const cands = [];
    for (const info of drivable) {
      const s = info.samples;
      for (let i = 1; i < s.length - 1; i += 2) {
        const dx = s[i].x - px, dz = s[i].z - pz, d = Math.hypot(dx, dz);
        if (d > 105 && d < 320) cands.push({ info, dist: s[i].dist });
      }
    }
    if (!cands.length) return;
    for (const c of cars) {
      const p = sampleAtDist(c.info.samples, c.s);
      const cx = p.x + p.nx * c.laneOffset, cz = p.z + p.nz * c.laneOffset;
      if (Math.hypot(cx - px, cz - pz) < 430) continue;
      // 빈 곳 찾기
      for (let tries = 0; tries < 8; tries++) {
        const cand = cands[Math.floor(Math.random() * cands.length)];
        const info = cand.info;
        const allowBus = (info.def.kind === 'arterial' || (info.def.kind === 'bridge' && info.def.lanes >= 8)) && info.length > 220;
        let ty = c.type;
        if ((TYPES[ty].bus || ty === 'truck') && !allowBus) ty = 'sedan';
        const lanes = laneHalf(info);
        const li = (TYPES[ty].bus || ty === 'truck') ? lanes - 1 : Math.floor(Math.random() * lanes);
        const dir = pickDir(info);
        const sPos = clamp(cand.dist, 12, info.length - 12);
        if(inJunction(info,sPos))continue;
        const clash = cars.some((o) => o !== c && o.info === info && o.dir === dir && o.laneIdx === li && Math.abs(o.s - sPos) < 16);
        if (clash) continue;
        // 타입 인스턴스 변경은 어려우니 같은 타입 유지; 버스/트럭이 못 가는 도로면 건너뜀
        if (ty !== c.type) continue;
        c.info = info; c.infoIdx = drivable.indexOf(info); c.dir = dir; c.laneIdx = li;
        const offMag = innerEdge(info) + li * (info.def.laneW||LANE_W) + (info.def.laneW||LANE_W) / 2;
        c.laneOffset = offset(info,dir,li);
        c.s = sPos; c.base = baseSpeedFor(info, c.type); c.speed = c.base;
        break;
      }
    }
  }
  function streamAll(px, pz) {
    // 플레이어가 순간이동한 경우: 전 차량 재배치
    const cands = [];
    for (const info of drivable) {
      const s = info.samples;
      for (let i = 1; i < s.length - 1; i += 2) {
        const d = Math.hypot(s[i].x - px, s[i].z - pz);
        if (d > 25 && d < 320) cands.push({ info, dist: s[i].dist });
      }
    }
    if (!cands.length) return;
    for (const c of cars) {
      for (let tries = 0; tries < 10; tries++) {
        const cand = cands[Math.floor(Math.random() * cands.length)];
        const info = cand.info;
        const allowBus = (info.def.kind === 'arterial' || (info.def.kind === 'bridge' && info.def.lanes >= 8)) && info.length > 220;
        if ((TYPES[c.type].bus || c.type === 'truck') && !allowBus) continue;
        if (info.length < 60) continue;
        const lanes = laneHalf(info);
        const li = (TYPES[c.type].bus || c.type === 'truck') ? lanes - 1 : Math.floor(Math.random() * lanes);
        const dir = pickDir(info);
        const sPos = clamp(cand.dist, 12, info.length - 12);
        if (inJunction(info,sPos)||cars.some((o) => o !== c && o.info === info && o.dir === dir && o.laneIdx === li && Math.abs(o.s - sPos) < 14)) continue;
        c.info = info; c.infoIdx = drivable.indexOf(info); c.dir = dir; c.laneIdx = li;
        const offMag = innerEdge(info) + li * (info.def.laneW||LANE_W) + (info.def.laneW||LANE_W) / 2;
        c.laneOffset = offset(info,dir,li);
        c.s = sPos; c.base = baseSpeedFor(info, c.type); c.speed = c.base;
        break;
      }
    }
  }

  /* ---------- 차간거리 유지 + 업데이트 ---------- */
  const buckets = new Map();
  let elapsed = 0, paused = false;
  function update(dt, focusPos) {
    elapsed += dt;
    const px = focusPos ? focusPos.x : focus.x, pz = focusPos ? focusPos.z : focus.z;
    if (Math.hypot(px - focus.x, pz - focus.z) > 380 && elapsed - lastStream > 0.2) {
      streamAll(px, pz); focus.x = px; focus.z = pz; lastStream = elapsed;
    } else if (elapsed - lastStream > 0.7) {
      streamNear(px, pz, elapsed); focus.x = px; focus.z = pz; lastStream = elapsed;
    }
    if (!paused) {
    // 차로별 정렬 → 앞차 거리
    buckets.clear();
    for (let i = 0; i < N; i++) {
      const c = cars[i];
      const key = c.infoIdx + '|' + c.dir + '|' + c.laneIdx;
      let b = buckets.get(key);
      if (!b) { b = []; buckets.set(key, b); }
      b.push(i);
    }
    const leader = new Int32Array(N).fill(-1);
    const gapArr = new Float32Array(N).fill(1e9);
    for (const b of buckets.values()) {
      if (b.length < 2) continue;
      const len = cars[b[0]].info.length;
      b.sort((ia, ib) => {
        const a = cars[ia], c = cars[ib];
        const pa = a.dir === 1 ? a.s : len - a.s, pc = c.dir === 1 ? c.s : len - c.s;
        return pa - pc;
      });
      for (let k = 0; k < b.length; k++) {
        const me = cars[b[k]], next = cars[b[(k + 1) % b.length]];
        const pm = me.dir === 1 ? me.s : len - me.s;
        const pn = next.dir === 1 ? next.s : len - next.s;
        let gap = pn - pm; if (gap <= 0) gap += len;
        leader[b[k]] = b[(k + 1) % b.length];
        gapArr[b[k]] = gap;
      }
    }
    for (let i = 0; i < N; i++) {
      const c = cars[i];
      let target = c.base;
      const cp=sampleAtDist(c.info.samples,c.s);
      if(inJunction(c.info,c.s))for(let j=0;j<N;j++){
        const o=cars[j];if(o===c||o.info===c.info)continue;const op=sampleAtDist(o.info.samples,o.s);
        if(Math.abs(op.y-cp.y)>3)continue;
        const dx=op.x+op.nx*o.laneOffset-cp.x-cp.nx*c.laneOffset,dz=op.z+op.nz*o.laneOffset-cp.z-cp.nz*c.laneOffset;
        const forward=(dx*cp.tx+dz*cp.tz)*c.dir,lat=Math.abs(dx*cp.nx+dz*cp.nz);
        if(forward>0&&forward<(c.len+o.len)*.5+3&&lat<3.5){target=0;break;}
      }
      const li = leader[i];
      if (li >= 0) {
        const gap = gapArr[i];
        const safe = 4.5 + c.len * 0.55 + c.speed * 1.15;
        if (gap < 1.4) target = 0;
        else if (gap < safe) target = Math.min(c.base, cars[li].speed * clamp((gap - 1.4) / Math.max(0.5, safe - 1.4), 0, 1));
      }
      // Approach control: slow at unsigned crossings; red/yellow stop before the line.
      let stopGap=Infinity;
      for(const a of c.info.signals||[]){
        if(a.dir!==c.dir)continue;
        const gap=(a.d-c.s)*c.dir-c.len*.5-.6;
        if(gap>=-0.15&&opts.signalPhase?.(a,elapsed)!=='green')stopGap=Math.min(stopGap,Math.max(0,gap));
      }
      if(stopGap<60)target=Math.min(target,Math.sqrt(2*3*Math.max(0,stopGap)));
      if((c.info.cuts||[]).some(([a,b])=>c.s>=a-12&&c.s<=b+12))target=Math.min(target,7);
      c.speed += (target - c.speed) * Math.min(1, dt * (target < c.speed ? 4.5 : 1.6));
      const travel=Math.min(c.speed*dt,stopGap);
      c.s += c.dir * travel;
      if(stopGap<=.01)c.speed=0;
      if (c.s > c.info.length - 0.5) c.s -= c.info.length - 1;
      if (c.s < 0.5) c.s += c.info.length - 1;
    }
    }
    for (let i = 0; i < N; i++) writeCar(cars[i], elapsed);
    for (const k in typeMeshes) {
      const tm = typeMeshes[k];
      tm.body.instanceMatrix.needsUpdate = true; tm.details.instanceMatrix.needsUpdate = true; tm.lights.instanceMatrix.needsUpdate = true;
    }
    wheels.instanceMatrix.needsUpdate = true;
  }

  function setNight(k) {
    // 낮엔 형광등처럼 은은, 밤/석양엔 전면 점등
    const v = clamp(0.42 + k * 0.9, 0.42, 1.0);
    lightsMat.color.setRGB(v, v, v);
  }

  function getStats() {
    const types = {};
    for (const k of TYPE_KEYS) if (counts[k]) types[k] = { name: TYPES[k].name, count: counts[k] };
    return { count: N, types, typeCount: Object.keys(types).length };
  }

  function recenter(px, pz) { streamAll(px, pz); focus.x = px; focus.z = pz; }
  function setPaused(v) { paused = !!v; }
  function getPositions() {
    const wa = wheels.instanceMatrix.array;
    return cars.map((c, i) => {
      const p = sampleAtDist(c.info.samples, c.s);
      const yy=c.info.def.layer===0&&!c.info.def.bridge&&!c.info.def.tunnel?Math.max(roadTerrainHeight(p.x+p.nx*c.laneOffset,p.z+p.nz*c.laneOffset),WATER_Y+.25)+.16:p.y;
      // 바퀴 0번(앞좌) 월드 y 하단 = translation.y - scaleY
      let wb = null;
      if (c.gidx !== undefined) {
        const o = c.gidx * 4 * 16;
        const ty = wa[o + 13], sy = Math.hypot(wa[o + 4], wa[o + 5], wa[o + 6]);
        wb = +(ty - sy).toFixed(3);
      }
      return {
        i, inst: c.inst, type: c.type, name: c.td.name,
        x: +(p.x + p.nx * c.laneOffset).toFixed(2), y: +(yy + 0.015).toFixed(2), z: +(p.z + p.nz * c.laneOffset).toFixed(2),
        yaw: +Math.atan2(p.tx * c.dir, p.tz * c.dir).toFixed(3), speed: +c.speed.toFixed(1), color: c.color,
        road: c.info.def.name, roadId: c.info.def.id, dir: c.dir, laneIdx: c.laneIdx, s: +c.s.toFixed(2), len: c.len,
        roadLen: +(c.info.length || c.info.samples[c.info.samples.length - 1].dist).toFixed(1), wheelBottom: wb, roadSurfaceY: +(yy).toFixed(3),
      };
    });
  }
  function getNight() { return +lightsMat.color.r.toFixed(3); }
  // 도로 중심선 위 카메라 지점 (건물에 가리지 않는 촬영용): 차량 기준 진행방향 ds(m) 앞, 측면 off, 높이 up
  function getRoadCamera(carArrIdx, ds, up, off = 0) {
    const c = cars[carArrIdx];
    if (!c) return null;
    const len = c.info.length || c.info.samples[c.info.samples.length - 1].dist;
    let sPos = c.s + c.dir * ds;
    while (sPos < 2) sPos += len; while (sPos > len - 2) sPos -= len;
    const p = sampleAtDist(c.info.samples, sPos);
    const cp = sampleAtDist(c.info.samples, c.s);
    const cx = cp.x + cp.nx * c.laneOffset, cz = cp.z + cp.nz * c.laneOffset;
    return {
      pos: [+(p.x + p.nx * (c.dir * off)).toFixed(2), +(p.y + up).toFixed(2), +(p.z + p.nz * (c.dir * off)).toFixed(2)],
      target: [+cx.toFixed(2), +(cp.y + 0.9).toFixed(2), +cz.toFixed(2)],
      road: c.info.def.name,
    };
  }
  return { count: N, update, setNight, getStats, recenter, setPaused, getPositions, getNight, getRoadCamera, types: TYPE_KEYS, cars };
}

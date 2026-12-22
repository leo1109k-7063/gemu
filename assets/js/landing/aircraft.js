/* =========================================================
   landing/aircraft.js — 기체 7종 외부 3D 모델 + 조종실 + 토잉카
   r13: cockpit geometry / captain eye / linked thrust handles
   r12: 분리 조종면 · 기종별 외형 · 그래픽 품질 선택
   r11: 실기(實機) 특징을 살린 정교한 3D 파츠 + 고해상도 도장 텍스처
        · 동체: 기수/꼬리 형상별 스윕 지오메트리 + 창문·도어·치트라인 텍스처
        · 날개: 에어포일 단면 + 기체별 윙렛(블렌디드/각진/샤크렛/레이크드)
        · 엔진: 팬 블레이드 회전 · 역추진 버킷 · 787 셰브런 노즐
        · 조종실: 보잉 요크(움직임) vs 에어버스 사이드스틱+트레이테이블
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import * as TX from './textures.js?v=20261223jumbo3';

const D = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function mat(o) { return new THREE.MeshLambertMaterial(typeof o === 'string' ? { color: o } : o); }
function lam(color, opts = {}) { return new THREE.MeshLambertMaterial(Object.assign({ color }, opts)); }
function glowM(color, opts = {}) { return new THREE.MeshBasicMaterial(Object.assign({ color }, opts)); }

// Exterior only: painted composite/aluminium, no scene or cockpit changes.
function paint(o, roughness = 0.32, metalness = 0.08) {
  return new THREE.MeshPhysicalMaterial({ roughness, metalness, clearcoat: 0.45,
    clearcoatRoughness: 0.27, ...(typeof o === 'string' ? { color: o } : o) });
}
function metal(color, opts = {}) { return paint({ color, ...opts }, 0.42, 0.32); }
import { createExteriorLivery } from './aircraft-livery.js?v=20261223jumbo3';

/* ---------------- 기체별 형상 파라미터 ---------------- */
/* nose: 레이돔 윤곽 (실기 사진 기준)
     k     — 둥글기. 클수록 뭉툭하고 빨리 굵어집니다 (끝은 항상 둥근 타원형).
     lenK  — 기수 길이 배율
     droop — 위에서 코끝으로 흘러내리는 정도 (0..1)
     crown — 기수 위쪽 관(크라운) 눌림 (1 = 원형, 작을수록 위가 평평)
     brow  — 조종실 앞유리 위 턱(stepped brow) 높이 (동체 반지름 대비) */
const SHAPE = {
  a220: {
    nose: { p: 0.80, lenK: 1.00, droop: 0.00, crown: 1.00, brow: 0 }, ryK: 1.0,
    tailPow: 0.92, tailRise: 0.40, tailMin: 0.028, tailLong: 1.0,
    winglet: 'blended', wingletH: 2.5, wingletCant: 8,
    engine: { flat: 1.0, chevron: false, blades: 20, lip: '#d6e0e6', exit: '#33414c' },
    gear: { bogie: 1, wheels: 2, radius: 0.76, width: 0.42 },
    fin: { dorsal: 0, sweep: 0.86, root: 0.135, tip: 0.052 },
    finTip: 'cropped'
  },
  b737: {
    nose: { p: 0.74, lenK: 0.98, droop: 0.00, crown: 0.97, brow: 0 }, ryK: 1.0,
    tailPow: 1.12, tailRise: 0.34, tailMin: 0.032, tailLong: 1.0,
    winglet: 'angular', wingletH: 2.4, wingletCant: 2,
    engine: { flat: 0.74, chevron: false, blades: 24, lip: '#c8d2d8', exit: '#3a4148' },
    gear: { bogie: 1, wheels: 2, radius: 0.72, width: 0.46 },
    fin: { dorsal: 1, sweep: 0.95, root: 0.14, tip: 0.05 },
    finTip: 'squared'
  },
  a320: {
    nose: { p: 0.55, lenK: 0.92, droop: 0.00, crown: 1.00, brow: 0 }, ryK: 1.0,
    tailPow: 1.0, tailRise: 0.36, tailMin: 0.03, tailLong: 1.0,
    winglet: 'sharklet', wingletH: 2.3, wingletCant: 20,
    engine: { flat: 1.0, chevron: false, blades: 18, lip: '#dbe4ea', exit: '#2f3c46' },
    gear: { bogie: 1, wheels: 2, radius: 0.78, width: 0.44 },
    fin: { dorsal: 0, sweep: 0.88, root: 0.14, tip: 0.055 },
    finTip: 'rounded'
  },
  b787: {
    nose: { p: 0.64, lenK: 1.08, droop: 0.15, crown: 0.98, brow: 0 }, ryK: 1.02,
    tailPow: 0.94, tailRise: 0.44, tailMin: 0.026, tailLong: 1.0,
    winglet: 'raked', wingletH: 0, wingletCant: 0,
    engine: { flat: 1.0, chevron: true, blades: 18, lip: '#dfe7ec', exit: '#2c3740' },
    gear: { bogie: 2, wheels: 2, radius: 0.94, width: 0.5 },
    fin: { dorsal: 0, sweep: 0.9, root: 0.13, tip: 0.05 },
    finTip: 'raked'
  },
  b777: {
    nose: { p: 0.66, lenK: 1.04, droop: 0.03, crown: 0.97, brow: 0 }, ryK: 1.02,
    tailPow: 0.88, tailRise: 0.32, tailMin: 0.03, tailLong: 1.0,
    winglet: 'raked', wingletH: 0, wingletCant: 0,
    engine: { flat: 1.0, chevron: false, blades: 22, lip: '#e2e9ee', exit: '#303a42' },
    gear: { bogie: 3, wheels: 2, radius: 1.02, width: 0.56 },
    fin: { dorsal: 0, sweep: 0.92, root: 0.135, tip: 0.048 },
    finTip: 'blade'
  },
  b747: {
    nose: { p: 0.62, lenK: 1.02, droop: 0.05, crown: 0.97, brow: 0 }, ryK: 1.0,
    tailPow: 0.90, tailRise: 0.30, tailMin: 0.028, tailLong: 1.0,
    winglet: 'raked', wingletH: 0, wingletCant: 0,
    // GEnx-2B 스타일 쉐브론 톱니 노즐
    engine: { flat: 1.0, chevron: true, blades: 22, lip: '#e2e9ee', exit: '#303a42' },
    // 747-8: 날개당 2개(본체·윙 기어) × 2축 보기 = 대차 4개
    gear: { bogie: 2, wheels: 2, radius: 0.74, width: 0.5, legs: 2, bodyX: 0.44, bodyDz: 1.5 },
    fin: { dorsal: 0, sweep: 0.95, root: 0.13, tip: 0.05 },
    finTip: 'custom'
  },
  a380: {
    nose: { p: 0.48, lenK: 0.98, droop: 0.02, crown: 0.98, brow: 0 }, ryK: 1.12,
    tailPow: 1.0, tailRise: 0.26, tailMin: 0.03, tailLong: 1.0,
    // A380 고유의 큰 윙팁 펜스
    winglet: 'fence', wingletH: 2.6, wingletCant: 0,
    engine: { flat: 1.0, chevron: false, blades: 20, lip: '#dbe4ea', exit: '#2f3c46' },
    gear: { bogie: 2, wheels: 2, radius: 0.80, width: 0.56, legs: 2, bodyX: 0.43, bodyDz: 1.6 },
    fin: { dorsal: 0, sweep: 0.93, root: 0.17, tip: 0.065 },
    finTip: 'custom'
  }
};
// Render-only silhouettes. No changes to AIRCRAFT performance or camera geometry.
const ADVANCED = {
  a220: { nose:{p:.52,round:2.15,lenK:1.04,droop:.22,crown:.88,brow:.012}, flex:1.38, taper:.84, rake:0 },
  b737: { nose:{p:.55,round:1.75,lenK:1.08,droop:.19,crown:.90,brow:.034}, flex:.94,taper:.95,rake:0 },
  a320: { nose:{p:.43,round:2.65,lenK:.96,droop:.12,crown:.98,brow:.018}, flex:1.02,taper:.80,rake:0 },
  b787: { nose:{p:.53,round:2.0,lenK:1.13,droop:.33,crown:.82,brow:0}, flex:2.65,taper:.76,rake:.055 },
  b777: { nose:{p:.45,round:2.15,lenK:1.02,droop:.12,crown:.97,brow:.018}, flex:1.55,taper:.92,rake:.034 },
  b747: { nose:{p:.56,round:1.9,lenK:1.05,droop:.10,crown:.95,brow:.012}, flex:2.3,taper:.90,rake:.045 },
  a380: { nose:{p:.44,round:2.5,lenK:.98,droop:.05,crown:.98,brow:.018}, flex:1.8,taper:.82,rake:0 }
};
const shapeOf = spec => SHAPE[spec.id] || SHAPE.a220;

/* =========================================================
   지오메트리 헬퍼
   ========================================================= */

/** 링 스윕(동체·나셀) — rings:[{z,rx,ry,ryT,ryB,cy,v}], j 각도 0=위쪽(+Y)
    ryT/ryB 를 주면 위·아래 반지름을 따로 씁니다(기수 크라운·드룹).
    capFront 를 주면 첫 링을 중심점으로 닫아 기수 끝을 막습니다. */
function buildSweep(rings, segs, opts = {}) {
  const pos = [], uv = [], idx = [];
  const n = rings.length;
  for (let i = 0; i < n; i++) {
    const r = rings[i];
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      let yy = ca * r.ry;
      if (r.ryT != null || r.ryB != null) yy = ca >= 0 ? ca * (r.ryT ?? r.ry) : ca * (r.ryB ?? r.ry);
      if (opts.flatBottom && ca < 0) yy *= opts.flatBottom;
      pos.push(Math.sin(a) * r.rx, (r.cy || 0) + yy, r.z);
      uv.push(j / segs, r.v == null ? i / (n - 1) : r.v);
    }
  }
  if (opts.capFront) {
    const r0 = rings[0];
    const c = pos.length / 3;
    pos.push(0, r0.cy || 0, r0.z);
    uv.push(0.5, r0.v == null ? 0 : r0.v);
    for (let j = 0; j < segs; j++) {
      const j2 = (j + 1) % segs;
      idx.push(c, j2, j);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const stride = segs + 1;
      const a = i * stride + j, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Match the normals across the duplicated UV seam.
  const normals = g.attributes.normal;
  for (let i = 0; i < n; i++) {
    const a = i * (segs + 1), b = a + segs;
    const v = new THREE.Vector3().fromBufferAttribute(normals, a)
      .add(new THREE.Vector3().fromBufferAttribute(normals, b)).normalize();
    normals.setXYZ(a, v.x, v.y, v.z); normals.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

/** 에어포일 반두께 분포 (0..1) */
function foil(c) {
  if (c <= 0.0001 || c >= 0.9999) return 0;
  return (0.2969*Math.sqrt(c)-0.126*c-0.3516*c*c+0.2843*c**3-0.1036*c**4)/0.10003;
}

const CF = Array.from({length: 33}, (_, i) => (1 - Math.cos(Math.PI*i/32))/2);

/** 단면 목록(sections) → 날개/미익 표면. sections:[{x,y,leZ,chord,thick,v}] */
function airfoilSurface(sections) {
  const nS = sections.length, nC = CF.length;
  const pos = [], uv = [], idx = [];
  const put = (s, c, sign) => {
    const yt = foil(c) * s.thick * 0.5;
    pos.push(s.x, s.y + sign * yt + s.thick * 0.10 * Math.sin(Math.PI*c), s.leZ - c * s.chord);
    uv.push(c, s.v == null ? 0 : s.v);
  };
  for (let i = 0; i < nS; i++) for (let k = 0; k < nC; k++) put(sections[i], CF[k], 1);
  for (let i = 0; i < nS; i++) for (let k = 0; k < nC; k++) put(sections[i], CF[k], -1);
  for (let i = 0; i < nS - 1; i++) {
    for (let k = 0; k < nC - 1; k++) {
      const a = i * nC + k, b = a + 1, c = a + nC, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const off = nS * nC;
  for (let i = 0; i < nS - 1; i++) {
    for (let k = 0; k < nC - 1; k++) {
      const a = off + i * nC + k, b = a + 1, c = a + nC, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (sections[nS-1].x < sections[0].x) for (let i=0;i<idx.length;i+=3) [idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 8개 꼭짓점으로 만드는 판(육면체) — 조종면·플랩 */
function slab(verts) {
  const idx = [
    0, 2, 1, 0, 3, 2,   // end A
    4, 5, 6, 4, 6, 7,   // end B
    0, 1, 5, 0, 5, 4,   // top
    3, 7, 6, 3, 6, 2,   // bottom
    0, 4, 7, 0, 7, 3,   // front
    1, 2, 6, 1, 6, 5    // back
  ];
  const pos = [];
  for (const v of verts) pos.push(v[0], v[1], v[2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* =========================================================
   동체
   ========================================================= */
function fuselageRings(spec, high) {
  const L = spec.length, R = spec.fuselageR, id = spec.id, sh = shapeOf(spec);
  const ns = (high ? ADVANCED[spec.id]?.nose : null) || sh.nose || { p: 0.7, lenK: 1, droop: 0, crown: 1, brow: 0 };
  const noseLen = spec.noseLen * (ns.lenK || 1);
  const tailLen = spec.tailLen;
  const midLen = L - noseLen - tailLen;
  const rings = [];
  const ryK = sh.ryK;

  /* 기수 — 레이돔 윤곽 f(t). 실제 여객기처럼 끝이 뾰족하지 않고
     끝에서 기울기가 무한대인 둥근 총알형으로 굵어진 뒤 원통으로 매끈하게 이어집니다.
     nose.p 가 작을수록 더 뭉툭(에어버스), 클수록 날렵(보잉)합니다. */
  const N = high ? 48 : 24;
  const prof = t => high ? Math.pow(Math.max(0, 1 - Math.pow(1-t, ns.round)), ns.p) : Math.pow(Math.sin(Math.PI * 0.5 * t), ns.p);
  for (let i = 0; i < N; i++) {
    // 끝 쪽에 링을 촘촘히 (t = (i/(N-1))^1.8)
    const t = Math.pow(i / (N - 1), 1.8);
    const f = Math.max(prof(t), 0.004);
    // 크라운(위)은 살짝 눌러 평평한 위쪽 라인을, 드룹은 코끝으로 흘러내리는 선을 만듭니다.
    const crownK = 1 - (1 - (ns.crown ?? 1)) * Math.pow(1 - t, 0.7);
    let brow = 0;
    if (ns.brow) {
      const gs = (c, w) => Math.exp(-Math.pow((t - c) / w, 2));
      brow = ns.brow * R * (gs(0.52, 0.075) - 0.55 * gs(0.70, 0.06));
    }
    const droop = (ns.droop || 0) * R * Math.pow(1 - t, 1.8);
    const z = L / 2 - t * noseLen;
    rings.push({
      z, rx: R * f,
      ry: R * f * ryK,
      ryT: R * f * ryK * crownK + brow,
      ryB: R * f * ryK,
      cy: -droop,
      v: (L / 2 - z) / L
    });
  }

  const M = high ? 22 : 10;
  for (let i = 1; i <= M; i++) {
    const t = i / M;
    const z = L / 2 - noseLen - t * midLen;
    const f = 1 - 0.008 * Math.sin(Math.PI * t);
    rings.push({ z, rx: R * f, ry: R * f * ryK, cy: 0, v: (L / 2 - z) / L });
  }
  const T = high ? 44 : 20;
  for (let i = 1; i <= T; i++) {
    const t = i / T;
    let f = Math.pow(Math.cos(t*Math.PI/2), sh.tailPow);
    f = Math.max(sh.tailMin, f);
    const dy = sh.tailRise * R * Math.pow(t, 1.55);
    const z = -L / 2 + tailLen * (1 - t);
    // 777 테일콘은 납작한 칼날 모양 — 끝으로 갈수록 위아래로 눌리고 폭은 남습니다.
    const flat = id === 'b777' ? 1 - 0.42 * Math.pow(t, 1.7) : 1;
    const wide = id === 'b777' ? 1 + 0.07 * Math.pow(t, 1.7) : 1;
    rings.push({
      z, rx: R * f * wide, ry: R * f * ryK * (id === 'b737' ? 0.94 : 1) * flat,
      cy: dy, v: (L / 2 - z) / L
    });
  }
  return rings;
}

/* =========================================================
   B747-8 · A380-800 전용 연속 스테이션 로프트
   — 하나의 연속 외피로 기수→혹(747)/2층 단면(A380)→꼬리를 만듭니다.
   ========================================================= */
const JUMBO = {
  b747: {
    // main lobe: width 6.50 m (R 3.25), hump top +1.45 R = 동체 높이 7.80 m
    cym: 0.70, RY: 1.0, n: 2.05,
    // 레이돔을 조금 더 둥근 달걀형으로 (ogive 뾰족함 완화)
    noseRound: 2.00, nosePow: 0.66, droop: 0.20,
    // 상부 2층 혹(upper lobe) — yc/ax/ay 는 R 배율. a0..a1 각도에서 매끈하게 주 동체와 합쳐집니다.
    // 앞 경사(x0→x1)는 완만한 S자, 꼭대기(x1→xm)는 길게, 꼬리 쪽 페이드(xm→xe)는 짧고 둥근 블렌드
    hump: { yc: 0.50, ax: 0.866, ay: 0.95, a0: 52 * D, a1: 64 * D, x0: 1.5, x1: 7.3, xm: 25.4, xe: 37.6 },
    tailPow: 1.55, tailRise: 0.34, tailFlat: 0.14,
    belly: { cx: 36.5, w: 8.5, k: 0.085, side: 0.02 },
    topNarrow: 0
  },
  a380: {
    // 전장 2층 타원(풀더블덱): 폭 7.14 m (R 3.57), 높이 8.41 m (RY 1.178)
    cym: 2.60, RY: 1.178, n: 2.35,
    noseRound: 2.02, nosePow: 0.66, droop: 0.24,
    hump: null,
    tailPow: 1.45, tailRise: 0.30, tailFlat: 0.10,
    belly: { cx: 34.0, w: 8.5, k: 0.11, side: 0.018 },
    topNarrow: 0.085
  }
};
const smoother = t => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const gaussK = (x, c, w) => Math.exp(-Math.pow((x - c) / w, 2));
const isJumboId = id => id === 'b747' || id === 'a380';

/** 스테이션(x = 기수 끝에서 잰 거리)별 스케일·중심·혹 강도 */
function jumboAt(spec, x) {
  const L = spec.length, R = spec.fuselageR, J = JUMBO[spec.id];
  const noseLen = spec.noseLen, tailLen = spec.tailLen, xTail = L - tailLen;
  let fm, cy, hs = 0, tf = 0;
  if (x < noseLen) {
    const t = clamp(x / noseLen, 0, 1);
    fm = Math.max(0.006, Math.pow(1 - Math.pow(1 - t, J.noseRound), J.nosePow));
    cy = J.cym - J.droop * R * Math.pow(1 - t, 2.2);
  } else if (x <= xTail) {
    fm = 1; cy = J.cym;
  } else {
    const t = clamp((x - xTail) / tailLen, 0, 1);
    fm = Math.max(0.082, Math.pow(Math.cos(t * Math.PI / 2), J.tailPow));
    cy = J.cym + J.tailRise * R * Math.pow(t, 1.55);
    tf = t;
  }
  if (J.hump) {
    const H = J.hump;
    if (x >= H.x1 && x <= H.xm) hs = 1;
    else if (x > H.x0 && x < H.x1) hs = smoother((x - H.x0) / (H.x1 - H.x0));
    else if (x > H.xm && x < H.xe) hs = smoother((H.xe - x) / (H.xe - H.xm));
  }
  return { fm, cy, hs, tf, R, J };
}

/** 단면 위의 한 점 (a: 0=정상단, +X(우현) 방향으로 회전) */
function jumboSection(spec, at, x, a) {
  const J = at.J, R = at.R, ca = Math.cos(a), sa = Math.sin(a);
  const aa = Math.min(a, Math.PI * 2 - a);
  const fm = at.fm;
  const bx = gaussK(x, J.belly.cx, J.belly.w);
  const rx = R * fm * (1 + J.belly.side * bx);
  const ryT = R * J.RY * fm;
  const ryB = R * J.RY * fm + J.belly.k * R * bx;
  const ax = Math.abs(sa), ay = Math.abs(ca);
  const ry = ca >= 0 ? ryT : ryB;
  const rMain = 1 / Math.pow(Math.pow(ax / rx, J.n) + Math.pow(ay / ry, J.n), 1 / J.n);
  let r = rMain;
  if (J.hump && at.hs > 0) {
    const rFull = R / Math.pow(ax > 1e-6 || ay > 1e-6 ? Math.pow(ax, J.n) + Math.pow(ay, J.n) : 1, 1 / J.n);
    const yc = J.hump.yc * R, ux = J.hump.ax * R, uy = J.hump.ay * R;
    const A = (sa * sa) / (ux * ux) + (ca * ca) / (uy * uy);
    const B = -2 * yc * ca / (uy * uy);
    const C = (yc * yc) / (uy * uy) - 1;
    const disc = Math.sqrt(Math.max(0, B * B - 4 * A * C));
    const rUp = (-B + disc) / (2 * A);
    const w = aa <= J.hump.a0 ? 1 : aa >= J.hump.a1 ? 0 : 1 - smoother((aa - J.hump.a0) / (J.hump.a1 - J.hump.a0));
    r = rMain + at.hs * w * (rUp - rFull);
  }
  let px = sa * r, py = ca * r;
  if (J.topNarrow && ca > 0) px *= 1 - J.topNarrow * Math.pow(ca, 2.0);
  if (at.tf) py *= 1 - J.tailFlat * at.tf * at.tf;
  return [px, at.cy + py];
}

/** 임의 단면 스테이션 목록 → 연속 로프트 지오메트리 */
function buildLoft(stations, segs, capCenter, endCenter) {
  const pos = [], uv = [], idx = [];
  const n = stations.length, stride = segs + 1;
  for (let i = 0; i < n; i++) {
    const s = stations[i];
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const p = s.pt(a);
      pos.push(p[0], p[1], s.z);
      uv.push(j / segs, s.v);
    }
  }
  if (capCenter) {
    const c = pos.length / 3;
    pos.push(capCenter[0], capCenter[1], stations[0].z);
    uv.push(0.25, stations[0].v);
    for (let j = 0; j < segs; j++) idx.push(c, j + 1, j);
  }
  if (endCenter) {
    const c = pos.length / 3, base = (n - 1) * stride;
    pos.push(endCenter[0], endCenter[1], stations[n - 1].z);
    uv.push(0.5, stations[n - 1].v);
    for (let j = 0; j < segs; j++) idx.push(c, base + j, base + j + 1);
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const normals = g.attributes.normal;
  for (let i = 0; i < n; i++) {
    const a = i * stride, b = a + segs;
    const v = new THREE.Vector3().fromBufferAttribute(normals, a)
      .add(new THREE.Vector3().fromBufferAttribute(normals, b)).normalize();
    normals.setXYZ(a, v.x, v.y, v.z); normals.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

function buildJumboFuselage(spec, high, material) {
  const L = spec.length, noseLen = spec.noseLen, tailLen = spec.tailLen, xTail = L - tailLen;
  const xs = [];
  const N = high ? 64 : 26;
  for (let i = 0; i < N; i++) xs.push(noseLen * Math.pow(i / (N - 1), 1.75));
  const M = high ? 48 : 20;
  for (let i = 1; i <= M; i++) xs.push(lerp(noseLen, xTail, i / M));
  const T = high ? 50 : 20;
  for (let i = 1; i <= T; i++) xs.push(xTail + tailLen * Math.pow(i / T, 1.18));
  const stations = xs.map(x => {
    const at = jumboAt(spec, x);
    return { z: L / 2 - x, v: x / L, cy: at.cy, pt: a => jumboSection(spec, at, x, a) };
  });
  const last = stations[stations.length - 1];
  const geo = buildLoft(stations, high ? 104 : 52, [0, stations[0].cy], [0, last.cy]);
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** 점보 동체 윗면/아랫면 높이 (로컬 y) — 안테나·돔·비콘 배치용 */
function jumboTopY(spec, x) { return jumboSection(spec, jumboAt(spec, x), x, 0)[1]; }
function jumboBellyY(spec, x) { return jumboSection(spec, jumboAt(spec, x), x, Math.PI)[1]; }

/* =========================================================
   주익 · 윙렛 · 조종면
   ========================================================= */
function wingPlanform(spec, high) {
  const half = spec.span / 2, id = spec.id, sh = shapeOf(spec);
  const adv = high ? ADVANCED[id] : null;
  const flex = adv?.flex ?? (id === 'b787' ? 2.3 : id === 'b777' ? 1.8 : id === 'a220' ? 1.15 : 1.0);
  const extraSweep = sh.winglet === 'raked' ? spec.span * (adv?.rake ?? .012) : 0;
  const n = high ? 28 : 12;
  const secs = [];
  // A380은 동체 폭이 넓어 날개 뿌리를 동체 안쪽(1.35 m)까지 넓힙니다.
  const x0 = id === 'a380' ? 1.35 : half * 0.055;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const x = lerp(x0, half, t);
    const chord = lerp(spec.wingChord, spec.wingTipChord, Math.pow(t, adv?.taper ?? .88));
    const leZ = chord / 2 - spec.wingSweep * Math.pow(t, 1.04) - extraSweep * Math.pow(t, 4) - 0.8;
    const y = spec.wingY + spec.dihedral*x + (high ? (flex-1)*1.1 : spec.dihedral*x*(flex-1))*Math.pow(t,3.4);
    const thick = Math.max(0.22, lerp(spec.wingChord * 0.135, spec.wingTipChord * 0.16, t));
    secs.push({ x, y, leZ, chord, thick, v: t });
  }
  return secs;
}

/** x(날개 중심선에서 잰 거리, m) 지점의 날개 단면 — A380 뿌리 연장에 대응 */
function planAtX(secs, x) {
  const ax = Math.abs(x), n = secs.length - 1;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(secs[i].x), b = Math.abs(secs[i + 1].x);
    if (ax >= a && ax <= b) {
      const u = (ax - a) / Math.max(1e-6, b - a);
      const A = secs[i], B = secs[i + 1];
      return {
        x: lerp(A.x, B.x, u), y: lerp(A.y, B.y, u), leZ: lerp(A.leZ, B.leZ, u),
        chord: lerp(A.chord, B.chord, u), thick: lerp(A.thick, B.thick, u), t: (i + u) / n
      };
    }
  }
  return secs[n];
}

/** t(0..1) 지점의 날개 단면 */
function planAt(secs, t) {
  const n = secs.length - 1;
  const f = clamp(t, 0, 1) * n;
  const i = Math.min(n - 1, Math.floor(f)), u = f - i;
  const a = secs[i], b = secs[i + 1];
  return {
    x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), leZ: lerp(a.leZ, b.leZ, u),
    chord: lerp(a.chord, b.chord, u), thick: lerp(a.thick, b.thick, u)
  };
}

// The fixed skin excludes the actual moving panel; no second surface underneath.
// Coordinates are shared at neutral. Each panel rotates about its swept hinge, not world X/Y.
function articulatedSkin(secs, definitions, parent, material, parts, vertical = false) {
  const transform = (s, c, sign) => {
    const y = s.y + sign * foil(c)*s.thick*.5 + s.thick*.10*Math.sin(Math.PI*c);
    return vertical ? new THREE.Vector3(-y,s.x,s.leZ-c*s.chord) : new THREE.Vector3(s.x,y,s.leZ-c*s.chord);
  };
  const fixed={pos:[],uv:[],idx:[]};
  const put=(buf,v,u,w)=>{const i=buf.pos.length/3;buf.pos.push(v.x,v.y,v.z);buf.uv.push(vertical?(u):u,vertical?1-w:w);return i;};
  const quad=(buf,a,b,c,d,flip=false)=>{if(flip)buf.idx.push(a,c,b,b,c,d);else buf.idx.push(a,b,c,b,d,c);};
  const reverse = secs[secs.length-1].x < secs[0].x;
  const ordered=arr=>[...new Set(arr)].sort((a,b)=>a-b);
  const ts=ordered([0,1,...definitions.flatMap(d=>[d.t0,d.t1]),...Array.from({length:parts.high?29:13},(_,i)=>i/(parts.high?28:12))]);
  const cs=ordered([0,1,...definitions.flatMap(d=>[d.c0,d.c1]),...Array.from({length:parts.high?35:17},(_,i)=>(1-Math.cos(Math.PI*i/(parts.high?34:16)))*.5)]);
  const slice=(grid,a,b)=>[a,...grid.filter(v=>v>a+1e-9&&v<b-1e-9),b];
  function skin(buf,t0,t1,c0,c1,sign,offset=null) {
    const tGrid=slice(ts,t0,t1),cGrid=slice(cs,c0,c1);
    const spans=tGrid.length-1,chords=cGrid.length-1;
    const start=buf.pos.length/3;
    for(let i=0;i<=spans;i++) {
      const t=tGrid[i], sec=planAt(secs,t);
      for(let j=0;j<=chords;j++) {
        const c=cGrid[j];
        const v=transform(sec,c,sign);if(offset)v.sub(offset);
        put(buf,v,vertical&&sign>0?1-c:c,t);
      }
    }
    for(let i=0;i<spans;i++)for(let j=0;j<chords;j++){
      const a=start+i*(chords+1)+j,b=a+1,c=a+chords+1,d=c+1;
      quad(buf,a,c,b,d,(sign<0)!==reverse);
    }
  }
  function mesh(buf,mat){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(buf.pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(buf.uv,2));geo.setIndex(buf.idx);geo.computeVertexNormals();const m=new THREE.Mesh(geo,mat);m.castShadow=true;m.receiveShadow=true;return m;}
  const cuts=[...new Set([0,1,...definitions.flatMap(d=>[d.t0,d.t1])])].sort((a,b)=>a-b);
  for(let i=0;i<cuts.length-1;i++)for(const sign of [1,-1]){
    const a=cuts[i],b=cuts[i+1],mid=(a+b)/2;
    const ds=definitions.filter(d=>mid>d.t0&&mid<d.t1&&(!d.top||sign===1)).sort((a,b)=>a.c0-b.c0);
    let c=0;for(const d of ds){if(d.c0>c)skin(fixed,a,b,c,d.c0,sign);c=d.c1;}if(c<1)skin(fixed,a,b,c,1,sign);
  }
  parent.add(mesh(fixed,material));
  for(const d of definitions){
    const a=planAt(secs,d.t0),b=planAt(secs,d.t1);
    const hinge=s=>d.top?transform(s,d.c0,1):transform(s,d.c0,1).add(transform(s,d.c0,-1)).multiplyScalar(.5);
    const A=hinge(a),B=hinge(b),axis=B.clone().sub(A).normalize();
    if(vertical ? axis.y<0 : axis.x<0)axis.negate();
    const pivot=new THREE.Group();pivot.position.copy(A);pivot.userData.hingeAxis=axis;
    const buf={pos:[],uv:[],idx:[]};
    skin(buf,d.t0,d.t1,d.c0,d.c1,1,A);
    if(!d.top)skin(buf,d.t0,d.t1,d.c0,d.c1,-1,A);
    // End caps and hinge face of trailing-edge panels; spoiler is a thin top skin.
    if(!d.top){
      for(const t of [d.t0,d.t1]){const sec=planAt(secs,t);const n=12;for(let j=0;j<n;j++){
        const c=lerp(d.c0,d.c1,j/n),e=lerp(d.c0,d.c1,(j+1)/n);
        const ids=[[c,1],[e,1],[c,-1],[e,-1]].map(([u,k])=>put(buf,transform(sec,u,k).sub(A),u,t));quad(buf,...ids);
      }}
      const n=12;for(let j=0;j<n;j++){const t=lerp(d.t0,d.t1,j/n),u=lerp(d.t0,d.t1,(j+1)/n);const ids=[[t,1],[u,1],[t,-1],[u,-1]].map(([v,k])=>put(buf,transform(planAt(secs,v),d.c0,k).sub(A),d.c0,v));quad(buf,...ids);}
    }
    pivot.add(mesh(buf,material));parent.add(pivot);parts.surfaces.push(pivot);parts[d.name]=pivot;
    if(d.top){ // recessed well beneath spoiler, never overlaps neutral top skin
      const well={pos:[],uv:[],idx:[]};skin(well,d.t0,d.t1,d.c0,d.c1,1);for(let i=1;i<well.pos.length;i+=3)well.pos[i]-=.055;
      const dark=paint('#65717a',.85,0);dark.side=THREE.DoubleSide;parent.add(mesh(well,dark));
    }
  }
}
function deflect(panel,angle){if(panel)panel.quaternion.setFromAxisAngle(panel.userData.hingeAxis,angle);}

function buildWing(spec, side, parts, g) {
  const sh = shapeOf(spec);
  const base = wingPlanform(spec, parts.high);
  const secs = base.map(s => ({ ...s, x: s.x * side }));
  const skinMat = paint({ map: parts.livery.wing });
  skinMat.side = THREE.DoubleSide;
  const suffix=side<0?'L':'R';
  // Spoilers sit ahead of the flap hinge. The two skins never overlap at neutral.
  articulatedSkin(secs,[
    {name:'flap'+suffix,t0:.13,t1:.59,c0:.72,c1:1},
    {name:'aileron'+suffix,t0:.65,t1:.96,c0:.76,c1:1},
    {name:'spoiler'+suffix,t0:.19,t1:.56,c0:.49,c1:.69,top:true}
  ],g,skinMat,parts);

  /* 윙렛 */
  const tip = base[base.length - 1];
  const wg = new THREE.Group();
  wg.position.set(side * tip.x, tip.y, 0);
  wg.scale.x = side;
  if (sh.winglet === 'blended' || sh.winglet === 'sharklet') {
    const H = sh.wingletH * (parts.high && spec.id==='a220' ? .77 : 1);
    const bend = sh.winglet === 'sharklet' ? 0.85 : 0.55;
    const wsec = [];
    const N = 5;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      wsec.push({
        x: t * H,
        y: -Math.pow(t, 1.7) * bend * (sh.winglet === 'sharklet' ? 1.4 : 0.9),
        leZ: tip.leZ - t * H * (parts.high && spec.id==='a220' ? .82 : .45),
        chord: tip.chord * (1 - 0.62 * Math.pow(t, 0.8)),
        thick: tip.thick * (1 - 0.45 * t),
        v: 0.9
      });
    }
    const m = new THREE.Mesh(airfoilSurface(wsec), paint({ map: parts.livery.wing }));
    m.material.side = THREE.DoubleSide;
    m.castShadow = true;
    const tipGrp = new THREE.Group();
    tipGrp.rotation.z = Math.PI / 2 - (parts.high && spec.id==='a220'? 34:sh.wingletCant) * D;
    tipGrp.add(m);
    // 윙렛 끝 색 밴드 (윙렛과 같은 기울기)
    const acc = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, tip.chord * 0.62), paint(spec.livery.accent));
    acc.position.set(H * 0.9, 0, tip.leZ - tip.chord * 0.36);
    tipGrp.add(acc);
    wg.add(tipGrp);
  } else if (sh.winglet === 'angular') {
    // 737: 높고 각진 블렌디드 윙렛
    const H = sh.wingletH;
    const w = tip.chord * 0.55;
    const verts = [
      [0, -0.02, tip.leZ], [0, -0.02, tip.leZ - tip.chord * 0.9], [0, 0.06, tip.leZ], [0, 0.06, tip.leZ - tip.chord * 0.9],
      [0.16, H, tip.leZ - H * 0.28], [0.16, H, tip.leZ - H * 0.28 - w], [0.02, H, tip.leZ - H * 0.28], [0.02, H, tip.leZ - H * 0.28 - w]
    ];
    const m = new THREE.Mesh(slab(verts), paint(spec.livery.body));
    m.material.side = THREE.DoubleSide;
    m.castShadow = true;
    wg.add(m);
    const acc = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.4, w * 0.96), paint(spec.livery.stripe));
    acc.position.set(0.08, H * 0.9, tip.leZ - H * 0.28 - w * 0.5);
    wg.add(acc);
  } else if (sh.winglet === 'fence') {
    // A380: 항공기 고유의 윙팁 펜스 — 위로 높고 아래로 짧은 매끈한 수직 판
    const H = sh.wingletH;
    const baseChord = tip.chord * 0.92;
    for (const dir of [1, -1]) {
      const hh = dir > 0 ? H : H * 0.34;
      const topChord = baseChord * (dir > 0 ? 0.52 : 0.42);
      const topFront = hh * (dir > 0 ? 0.62 : 0.45);
      const r0 = tip.leZ, r1 = tip.leZ - baseChord;
      const t0 = tip.leZ - topFront, t1 = t0 - topChord;
      const verts = [
        [-0.07, 0.02 * dir, r0], [-0.07, 0.02 * dir, r1], [0.07, 0.02 * dir, r0], [0.07, 0.02 * dir, r1],
        [0.10, dir * hh, t0], [0.10, dir * hh, t1], [0.16, dir * hh, t0], [0.16, dir * hh, t1]
      ];
      const m = new THREE.Mesh(slab(verts), paint(spec.livery.body));
      m.material.side = THREE.DoubleSide;
      m.castShadow = true;
      wg.add(m);
      const acc = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.17, topChord * 0.92), paint(spec.livery.stripe));
      acc.position.set(0.13, dir * hh * 0.93, t0 - topChord * 0.52);
      wg.add(acc);
    }
  }
  g.add(wg);
  parts.winglets.push(wg);

  /* 플랩 트랙 페어링 */
  for (const t of [0.16, 0.32, 0.46]) {
    const p = planAt(base, t);
    const fair = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.95, 5), paint('#cfd7dc'));
    fair.rotation.x = Math.PI / 2;
    fair.position.set(side * p.x, p.y - p.thick * 0.62, p.leZ - p.chord * 0.86);
    g.add(fair);
  }

  /* 항법등 (좌 적 / 우 녹) + 스트로브 */
  const nav = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 5), glowM(side > 0 ? '#ff3b30' : '#35ff6a'));
  nav.position.set(side * (tip.x - 0.25), tip.y + 0.08, tip.leZ - 0.1);
  g.add(nav);
  parts.navLights.push(nav);
  const strobe = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowTexture('#ffffff'), color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }));
  strobe.position.set(side * (tip.x - 0.2), tip.y + 0.15, tip.leZ - 0.1);
  strobe.scale.setScalar(sh.wingletH > 1 ? 3.4 : 2.6);
  g.add(strobe);
  parts.strobes.push(strobe);
}

/* =========================================================
   꼬리 (수직미익 · 도살핀 · 수평미익)
   ========================================================= */
function buildTail(spec, parts, g) {
  const sh = shapeOf(spec);
  const L = spec.length, R = spec.fuselageR;
  const finRootZ = -L / 2 + spec.tailLen * 0.60;
  const rootChord = spec.length * sh.fin.root;
  const tipChord = spec.length * sh.fin.tip;
  const H = spec.tailH * 0.84;
  const finRootY = R * 0.42;
  const secs = [];
  const N = 20;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const x = t * H;
    const chord = lerp(rootChord, tipChord, Math.pow(t, parts.high ? ({a220:.77,b737:1.1,a320:.82,b787:.72,b777:1.05,b747:1.0,a380:.95}[spec.id]||.9) : .9));
    const leZ = finRootZ + rootChord * 0.35 - chord * 0.35 - spec.length * sh.fin.sweep * Math.pow(t, 1.15) * 0.145;
    secs.push({ x, y: 0, leZ, chord, thick: lerp(0.5, 0.22, t), v: t });
  }
  const finMat = paint({ map: parts.livery.tail });
  finMat.side = THREE.DoubleSide;
  const fin = new THREE.Group();
  fin.position.set(0, finRootY, 0);
  articulatedSkin(secs,[{name:'rudder',t0:.12,t1:.94,c0:.70,c1:1}],fin,finMat,parts,true);
  g.add(fin);parts.fin=fin;

  // 수직미익 뿌리 페어링 — 꼬리콘 위에서 미익 앞쪽으로 이어지는 삼각 필렛
  {
    const zF = finRootZ + rootChord * 0.62;
    const zB = finRootZ - rootChord * 0.55;
    const y0 = finRootY;
    const hF = 0.16, hB = 0.42;
    const pos = [
      -0.22, y0, zF, 0.22, y0, zF, 0.2, y0, zB, -0.2, y0, zB,
      0, y0 + hF, zF - 0.1, 0, y0 + hB, zB
    ];
    const idx = [
      0, 4, 5, 1, 5, 4,        // sides (front/A peak)
      3, 5, 4, 2, 4, 5,
      0, 5, 3, 1, 2, 5,
      0, 3, 2, 0, 2, 1
    ];
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    fg.setIndex(idx);
    fg.computeVertexNormals();
    const fillet = new THREE.Mesh(fg, paint(spec.livery.body));
    fillet.material.side = THREE.DoubleSide;
    g.add(fillet);
  }

  // 도살 핀(737) — 수직미익 앞 뿌리의 삼각 연결부
  if (sh.fin.dorsal) {
    const zF = finRootZ + rootChord * 0.04;
    const zB = zF - rootChord * 1.15;
    const Hd = H * 0.42;
    const pos = [
      0.2, 0, zF, -0.2, 0, zF, -0.2, 0, zB, 0.2, 0, zB,
      0, Hd, zF - rootChord * 0.32
    ];
    const idx = [0, 4, 3, 1, 2, 4, 0, 1, 4, 3, 4, 2, 0, 3, 2, 0, 2, 1];
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    dg.setIndex(idx);
    dg.computeVertexNormals();
    const dorsal = new THREE.Mesh(dg, paint(spec.livery.body));
    dorsal.material.side = THREE.DoubleSide;
    dorsal.position.set(0, finRootY, 0);
    g.add(dorsal);
  }

  // 수평미익
  const hsChord = spec.wingChord * 0.52;
  const hsTip = spec.wingChord * 0.22;
  const hsHalf = spec.span * 0.175;
  const hsY = finRootY - R * 0.06;
  const hsZ = finRootZ + rootChord * 0.1;
  for (const side of [-1, 1]) {
    const hs = [];
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const chord = lerp(hsChord, hsTip, Math.pow(t, 0.9));
      hs.push({
        x: side * lerp(0.5, hsHalf, t), y: hsY + 0.18 * t,
        leZ: hsZ + hsChord * 0.5 - chord * 0.4 - spec.wingSweep * 0.35 * t,
        chord, thick: lerp(0.4, 0.16, t), v: t
      });
    }
    const tailMat=paint(spec.livery.body);tailMat.side=THREE.DoubleSide;
    articulatedSkin(hs,[{name:side<0?'elevatorL':'elevatorR',t0:.10,t1:.94,c0:.72,c1:1}],g,tailMat,parts);
  }

  /* 테일콘 끝 형상 (기체별) */
  const tipZ = -L / 2;
  if (sh.finTip === 'blade') {
    // 777: 납작한 칼날 모양 테일콘
    const blade = new THREE.Mesh(slab([
      [-0.12, 0, tipZ + 1.4], [-0.12, 0.55, tipZ + 1.4], [0.12, 0.55, tipZ + 1.4], [0.12, 0, tipZ + 1.4],
      [-0.04, 0.05, tipZ], [-0.04, 0.2, tipZ], [0.04, 0.2, tipZ], [0.04, 0.05, tipZ]
    ]), paint('#b9c2c9'));
    blade.material.side = THREE.DoubleSide;
    g.add(blade);
  }
  const apu = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.8, 8), paint('#39434b'));
  apu.rotation.x = Math.PI / 2;
  apu.position.set(0, spec.tailRiseY || R * 0.42, tipZ + 0.55);
  g.add(apu);
  // 꼬리 등화
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 5), glowM('#ffffff'));
  tail.position.set(0, R * 0.4, tipZ - 0.05);
  g.add(tail);
  parts.navLights.push(tail);
}

/* =========================================================
   점보(747-8 · A380) 꼬리 — 실제 높이의 수직미익 · 수평미익
   ========================================================= */
const JUMBO_TAIL = {
  b747: {
    H: 13.9, rootY: 1.365, RC: 9.3, TC: 3.4, S: 11.5, p: 1.02, th0: 0.62, th1: 0.26,
    hsHalf: 11.3, hsChord: 6.5, hsTip: 2.6, hsSweep: 7.3, hsY: 1.05, hsLE: -23.2, hsTh: 0.58,
    apuY: 1.80, apuR: 0.24, tipLightY: 2.36
  },
  a380: {
    H: 18.47, rootY: 1.50, RC: 12.6, TC: 4.6, S: 13.4, p: 1.02, th0: 0.72, th1: 0.30,
    hsHalf: 15.3, hsChord: 8.2, hsTip: 3.1, hsSweep: 10.4, hsY: 2.35, hsLE: -22.6, hsTh: 0.68,
    apuY: 3.64, apuR: 0.28, tipLightY: 4.28
  }
};

function buildJumboTail(spec, parts, g) {
  const L = spec.length;
  const j = JUMBO_TAIL[spec.id];
  // 수직미익: 끝단 후연이 꼬리 끝(꼬리콘)과 일치하도록 배치
  const Z = -L / 2 + 0.25 + j.S + j.TC;
  const secs = [];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const chord = lerp(j.RC, j.TC, Math.pow(t, j.p));
    const leZ = Z - j.S * Math.pow(t, 1.15);
    secs.push({ x: t * j.H, y: 0, leZ, chord, thick: lerp(j.th0, j.th1, t), v: t });
  }
  const finMat = paint({ map: parts.livery.tail });
  finMat.side = THREE.DoubleSide;
  const fin = new THREE.Group();
  fin.position.set(0, j.rootY, 0);
  articulatedSkin(secs, [{ name: 'rudder', t0: .12, t1: .96, c0: .72, c1: 1 }], fin, finMat, parts, true);
  g.add(fin); parts.fin = fin;

  // 수평미익
  for (const side of [-1, 1]) {
    const hs = [];
    const NH = 10;
    for (let i = 0; i <= NH; i++) {
      const t = i / NH;
      const chord = lerp(j.hsChord, j.hsTip, Math.pow(t, 0.92));
      hs.push({
        x: side * lerp(0.45, j.hsHalf, t), y: j.hsY + 0.24 * t,
        leZ: j.hsLE - j.hsSweep * Math.pow(t, 1.04),
        chord, thick: lerp(j.hsTh, 0.17, t), v: t
      });
    }
    const tailMat = paint(spec.livery.body); tailMat.side = THREE.DoubleSide;
    articulatedSkin(hs, [{ name: side < 0 ? 'elevatorL' : 'elevatorR', t0: .10, t1: .95, c0: .72, c1: 1 }], g, tailMat, parts);
  }

  // APU 배기 꼬리콘 + 꼬리 등화
  const apu = new THREE.Mesh(new THREE.CylinderGeometry(j.apuR * 0.68, j.apuR, 0.9, 16), paint('#39434b'));
  apu.rotation.x = Math.PI / 2;
  apu.position.set(0, j.apuY, -L / 2 + 0.34);
  g.add(apu);
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 5), glowM('#ffffff'));
  tail.position.set(0, j.tipLightY, -L / 2 + 0.1);
  g.add(tail);
  parts.navLights.push(tail);
}

/* =========================================================
   엔진
   ========================================================= */
function buildEngine(spec, side, parts, g, ex = spec.engineX, ez = -1.6) {
  const sh = shapeOf(spec);
  const len = spec.engineLen;
  const eg = new THREE.Group();
  const flat = sh.engine.flat;
  // 나셀은 날개 아랫면에 붙고 바닥은 지면에서 clearance 만큼 떨어지도록 크기를 맞춥니다.
  const wingYatX = spec.wingY + spec.dihedral * ex;
  const clearance = 0.32;
  const R = Math.min(spec.engineR, Math.max(0.65, (wingYatX + spec.gearH - clearance) / (1 + flat)));
  const centerY = wingYatX - R;
  eg.position.set(side * ex, centerY, ez);

  const prof = [
    [0.50, 0.84], [0.50, 0.985], [0.47, 1.02], [0.34, 1.02],
    [0.10, 1.0], [-0.12, 0.985], [-0.30, 0.96], [-0.42, 0.88], [-0.50, 0.72]
  ];
  const rings = prof.map(([fz, fr]) => ({ z: len * fz, rx: R * fr, ry: R * fr, cy: 0, v: 0.5 - fz }));
  const shell = new THREE.Mesh(buildSweep(rings, parts.high?64:32, { flatBottom: flat }), paint({ map: parts.livery.engine }));
  shell.material.side = THREE.DoubleSide;
  shell.castShadow = true;
  eg.add(shell);

  // 흡입구 안쪽 덕트
  const duct = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.86, R * 0.8, len * 0.5, parts.high?64:32, 1, true), metal('#1b242c', { side: THREE.DoubleSide }));
  duct.rotation.x = Math.PI / 2;
  duct.position.z = len * 0.28;
  eg.add(duct);

  // 팬 블레이드 + 스피너 (회전)
  const fan = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R * 0.84, parts.high?64:32), metal('#1a2229'));
  fan.add(disc);
  const bladePos = [], bladeIdx = [];
  for (let i=0;i<=12;i++) {
    const t=i/12, r=R*(0.19+0.63*t), sweep=0.48*t*t;
    for (const side of [-1,1]) {
      const a=sweep+side*(0.19-0.075*t);
      bladePos.push(r*Math.cos(a),r*Math.sin(a), R*(0.07+0.09*t+side*0.035));
    }
    if(i<12) { const j=2*i; bladeIdx.push(j,j+2,j+1,j+1,j+2,j+3); }
  }
  const bladeGeo=new THREE.BufferGeometry();
  bladeGeo.setAttribute('position',new THREE.Float32BufferAttribute(bladePos,3));
  bladeGeo.setIndex(bladeIdx); bladeGeo.computeVertexNormals();
  const bladeMat=metal('#82919d',{side:THREE.DoubleSide});
  // One draw call for all identical fan blades, without changing fan rotation.
  const blades=new THREE.InstancedMesh(bladeGeo,bladeMat,sh.engine.blades);
  const bladeTransform=new THREE.Object3D();
  for(let i=0;i<sh.engine.blades;i++) {
    bladeTransform.rotation.z=i/sh.engine.blades*Math.PI*2;
    bladeTransform.updateMatrix();blades.setMatrixAt(i,bladeTransform.matrix);
  }
  blades.instanceMatrix.needsUpdate=true;fan.add(blades);
  const spinner = new THREE.Mesh(new THREE.SphereGeometry(R*0.22,parts.high?32:16,parts.high?20:10), metal('#67737d'));
  spinner.scale.z=1.65; spinner.position.z=R*0.13; fan.add(spinner);
  fan.position.z = len * 0.44;
  eg.add(fan);
  eg.userData.fan = fan;

  // 흡입구 립(금속)
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R * 0.99 * (flat < 1 ? 0.99 : 1), R * 0.045, parts.high?16:8, parts.high?64:32), metal(sh.engine.lip));
  lip.position.z = len * 0.5;
  lip.scale.y = flat < 1 ? 0.9 : 1;
  eg.add(lip);

  // 배기 노즐
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.62, R * 0.5, len * 0.16, parts.high?48:24, 1, true), metal(sh.engine.exit, { side: THREE.DoubleSide }));
  noz.rotation.x = Math.PI / 2;
  noz.position.z = -len * 0.5 - len * 0.04;
  eg.add(noz);
  // 787 셰브런 톱니
  if (sh.engine.chevron) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(R * 0.075, len * 0.1, 3), metal('#8d99a1'));
      tooth.position.set(Math.cos(a) * R * 0.56, Math.sin(a) * R * 0.56, -len * 0.55);
      tooth.rotation.x = Math.PI / 2;
      tooth.rotation.z = a;
      eg.add(tooth);
    }
  }

  // 파일런 (날개로 이어지는 지지대)
  const pylon = new THREE.Mesh(slab([
    [-0.26, R * 0.82, len * 0.22], [-0.26, R * 1.06, -len * 0.06], [0.26, R * 1.06, -len * 0.06], [0.26, R * 0.82, len * 0.22],
    [-0.22, R * 0.82, -len * 0.36], [-0.22, R * 1.02, -len * 0.34], [0.22, R * 1.02, -len * 0.34], [0.22, R * 0.82, -len * 0.36]
  ]), paint(spec.livery.body));
  pylon.material.side = THREE.DoubleSide;
  pylon.castShadow = true;
  eg.add(pylon);

  // 역추진 장치 (슬리브 + 버킷)
  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(R * 1.03, R * 1.0, len * 0.26, parts.high?64:32, 1, true),
    metal('#98a4ac', { side: THREE.DoubleSide }));
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.z = len * 0.08;
  eg.add(sleeve);
  const buckets = [];
  for (const s of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(s * R * 0.62, -R * 0.18, -len * 0.22);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.3, R * 0.86, len * 0.42), paint({ map: parts.livery.engine }));
    panel.position.x = s * 0.16;
    hinge.add(panel);
    eg.add(hinge);
    buckets.push(hinge);
  }
  eg.userData.reverser = { buckets, sleeve, sleeveZ: sleeve.position.z };

  g.add(eg);
  parts.engines.push(eg);
  return eg;
}

/* =========================================================
   랜딩기어
   ========================================================= */
function addWheel(parent, x, y, z, radius, width, high = true) {
  const profile = [[0.50,-0.50],[0.83,-0.50],[0.96,-0.40],[1,-0.22],[1,0.22],[0.96,0.40],[0.83,0.50],[0.50,0.50],[0.50,-0.50]];
  const w = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r*radius,h*width)),high?40:20),paint('#202329',0.91,0));
  w.rotation.z=Math.PI/2; w.position.set(x,y,z); w.castShadow=true; parent.add(w);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(radius*0.51,radius*0.51,width*0.92,high?32:16),metal('#a7adb2'));
  hub.rotation.z=Math.PI/2; hub.position.set(x,y,z); parent.add(hub);
  if(!high)return w;
  const boltGeo=new THREE.CylinderGeometry(radius*0.042,radius*0.042,0.035,8);
  const boltMat=metal('#535d65');
  const bolts=new THREE.InstancedMesh(boltGeo,boltMat,16), transform=new THREE.Object3D();
  let index=0;
  for(const side of [-1,1]) for(let i=0;i<8;i++) {
    const a=i*Math.PI/4; transform.rotation.z=Math.PI/2;
    transform.position.set(x+side*width*0.48,y+radius*0.36*Math.cos(a),z+radius*0.36*Math.sin(a));
    transform.updateMatrix(); bolts.setMatrixAt(index++,transform.matrix);
  }
  parent.add(bolts);
  return w;
}

function buildGear(spec, parts, g) {
  const sh = shapeOf(spec), R = spec.fuselageR, gearH = spec.gearH;
  const J = isJumboId(spec.id) ? JUMBO[spec.id] : null;
  // 점보는 동체 배가 더 낮게 내려와 있어(배밑 여유 1.35·1.6 m) 기어 부착점도 배면·날개 아랫면에 맞춥니다.
  const bellyY0 = J ? (J.cym - R * J.RY + 0.26) : -R * 0.55;
  const wingSecs = J ? wingPlanform(spec, true) : null;
  const groundY = -gearH;
  const gr = sh.gear;
  const makeLeg = (x, z, wheels, bogie, radius, width, steer, attachY) => {
    const y0 = attachY == null ? bellyY0 : attachY;
    const grp = new THREE.Group();
    grp.position.set(x, y0, z);
    grp.userData.baseY = y0;
    grp.userData.gearH = gearH;
    grp.userData.retractAxis=steer?'x':'z';
    grp.userData.retractSign=steer?1:-Math.sign(x);
    grp.userData.baseX=x;grp.userData.baseZ=z;
    grp.userData.doors=[];
    radius = Math.min(radius, (y0-groundY)*.55);
    const axleY = groundY + radius - y0;
    grp.userData.contact = new THREE.Vector3(0,groundY-y0,z-z);
    // 스트럿
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, Math.max(0.6, axleY * -1), 8), metal('#c7ced2'));
    strut.position.y = axleY / 2;
    grp.add(strut);
    const oleo = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, Math.max(0.4, axleY * -0.6), 8), metal('#e8eef2'));
    oleo.position.y = axleY * 0.22;
    grp.add(oleo);
    // 보기 (바퀴 여러 축)
    const span = bogie > 1 ? (bogie - 1) * radius * 2.35 : 0;
    for (let i = 0; i < bogie; i++) {
      const zz = bogie > 1 ? -span / 2 + (span / (bogie - 1)) * i : 0;
      for (const s of [-1, 1]) addWheel(grp, s * width * 0.62, axleY, zz, radius, width, parts.high);
      if (bogie > 1) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(width * 1.6, 0.24, radius * 1.5), metal('#8f9aa2'));
        beam.position.set(0, axleY, zz);
        grp.add(beam);
      }
    }
    // Door leaves are attached to the bay, not to the moving strut.
    const doorBaseY = steer ? -R * 0.965 : y0 - 0.04;
    if(steer || spec.id!=='b737') {
      const doorLength=steer?Math.max(1.25,-axleY+.7):Math.max(1.4,span+2*radius+.18);
      const doorWidth=steer?.48:Math.max(.65,width*1.65);
      for(const sign of [-1,1]){
        const hinge=new THREE.Group();hinge.position.set(x+sign*doorWidth,doorBaseY,z-(steer?doorLength*.28:0));
        const door=new THREE.Mesh(new THREE.BoxGeometry(doorWidth,.065,doorLength),paint(spec.livery.body));
        door.position.x=-sign*doorWidth*.5;hinge.add(door);g.add(hinge);
        grp.userData.doors.push({hinge,sign});
      }
    }
    g.add(grp);
    parts.gearGroups.push(grp);
    return grp;
  };
  const noseZ = isJumboId(spec.id) ? spec.length / 2 - spec.noseLen * 0.82 - 0.8 : spec.length / 2 - spec.noseLen - 1.0;
  makeLeg(0, noseZ, 2, 1, gr.radius*.72, gr.width*.76, true);
  // 747-8·A380: 날개당 2개 대차(윙 기어 + 동체 기어) — 메인 대차 4개
  const mainLegs = gr.legs === 2 ? [
    { x: spec.gearX, z: spec.gearZ, wing: true },
    { x: spec.gearX * (gr.bodyX ?? 0.45), z: spec.gearZ + (gr.bodyDz ?? 1.4), wing: false }
  ] : [{ x: spec.gearX, z: spec.gearZ, wing: false }];
  for (const s of [-1, 1]) for (const leg of mainLegs) {
    let attachY;
    if (J) {
      if (leg.wing) {
        const px = planAtX(wingSecs, leg.x);
        attachY = px.y - px.thick * 0.5 * 0.86;
      } else attachY = bellyY0;
    }
    makeLeg(s * leg.x, leg.z, 2, gr.bogie, gr.radius, gr.width, false, attachY);
  }
}

/* =========================================================
   기체 조립
   ========================================================= */
export function buildAircraft(spec, options = {}) {
  const high=options.graphics!=='economy';
  const g = new THREE.Group();
  const L = spec.length, R = spec.fuselageR;
  const parts = {
    high, livery: createExteriorLivery(spec, {high}),
    gearGroups: [], engines: [], navLights: [], strobes: [], beacons: [], landingLights: [], taxiLights: [], hull: [], surfaces: [], winglets: []
  };

  /* 동체 */
  const bodyMat = paint({ map: parts.livery.body });
  bodyMat.side = THREE.DoubleSide;
  const jumbo = isJumboId(spec.id);
  const fuselage = jumbo
    ? buildJumboFuselage(spec, high, bodyMat)
    : new THREE.Mesh(buildSweep(fuselageRings(spec, high), high ? 96 : 48, { capFront: true }), bodyMat);
  fuselage.castShadow = true; fuselage.receiveShadow = true;
  g.add(fuselage);
  parts.hull.push(fuselage);
  parts.fuselage = fuselage;

  /* 날개-동체 페어링 (벨리 페어링) — 점보는 로프트 자체에 배 휘어짐이 들어가 별도 타원을 쓰지 않습니다. */
  if (!jumbo) {
    const fairing = new THREE.Mesh(new THREE.SphereGeometry(1, high?48:24, high?32:16), paint(spec.livery.body));
    fairing.scale.set(R * 1.12, R * 0.58, L * 0.19);
    fairing.position.set(0, -R * 0.55, -0.4);
    fairing.castShadow = true; fairing.receiveShadow = true;
    g.add(fairing);
    parts.hull.push(fairing);
  }

  /* 날개 */
  for (const side of [-1, 1]) buildWing(spec, side, parts, g);

  /* 꼬리 */
  if (jumbo) buildJumboTail(spec, parts, g); else buildTail(spec, parts, g);

  /* 엔진 — 2발 기체는 기존 그대로, 4발 기체(b747·a380)는 날개당 2발(안쪽·바깥쪽) */
  const engCount = spec.engines || 2;
  const wingSecs = wingPlanform(spec, high);
  if (engCount === 4) {
    const engZFor = ex => planAtX(wingSecs, ex).leZ - spec.engineLen * 0.40;
    for (const side of [-1, 1]) for (const ex of [spec.engineX, spec.engineOuterX]) buildEngine(spec, side, parts, g, ex, engZFor(ex));
  } else {
    for (const side of [-1, 1]) buildEngine(spec, side, parts, g);
  }

  /* 랜딩기어 */
  buildGear(spec, parts, g);

  /* 기수 랜딩등 · 안테나 · 피토관 */
  const noseZ = L / 2 - spec.noseLen * 0.55;
  const lampMat = glowM('#fff4cf');
  const taxi = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), lampMat);
  const lightX = spec.noseLen * 0.55 + 1.2;
  const noseLampY = jumbo ? jumboBellyY(spec, lightX + 0.25) - 0.02 : -R * 0.4;
  taxi.position.set(0, noseLampY, noseZ - 1.2);
  g.add(taxi);
  const landingLight = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowTexture('#fff2c0'), transparent: true, opacity: 0.75, depthWrite: false }));
  landingLight.position.set(0, noseLampY - 0.02, noseZ - 1.4);
  landingLight.scale.setScalar(3.2);
  g.add(landingLight);
  parts.landingLights.push(landingLight);
  parts.taxiLights.push(taxi);
  const midX = L * 0.5;
  for (const side of [-1,1]) {
    const light=new THREE.Sprite(new THREE.SpriteMaterial({map:TX.glowTexture('#fff5dd'),transparent:true,depthWrite:false}));
    if (jumbo) {
      const lp = planAtX(wingSecs, spec.engineX * 0.62);
      light.position.set(side*spec.engineX*.62, lp.y - lp.thick*0.4, lp.leZ + 0.4);
    } else {
      light.position.set(side*spec.engineX*.65,spec.wingY+.05,L*.08);
    }
    light.scale.setScalar(2.8); g.add(light); parts.landingLights.push(light);
    const beacon=new THREE.Sprite(new THREE.SpriteMaterial({map:TX.glowTexture('#ff2424'),transparent:true,depthWrite:false}));
    if (jumbo) beacon.position.set(0, side>0 ? jumboTopY(spec, midX)+0.06 : jumboBellyY(spec, midX)-0.06, 0);
    else beacon.position.set(0,side*(R+.08),0);
    beacon.scale.setScalar(2); g.add(beacon); parts.beacons.push(beacon);
  }
  for (const side of [-1, 1]) {
    const ant = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 1.0), metal('#cfd6db'));
    const antX = L * 0.58;
    const antY = jumbo ? jumboTopY(spec, antX) + 0.16 : R * 0.96;
    ant.position.set(side * (jumbo ? R * 0.16 : R * 0.25), antY, -L * 0.08);
    g.add(ant);
  }
  platforms(g, spec, parts);

  // Release aircraft-owned exterior resources using the existing disposal traversal.
  const exteriorMaterials = new Set();
  g.traverse(o => { if (o.material) exteriorMaterials.add(o.material); });
  fuselage.geometry.addEventListener('dispose', () => {
    parts.livery.dispose();
    for (const m of exteriorMaterials) m.dispose();
  });
  /* 조종실 */
  const cockpit = options.cockpit || buildCockpit(spec);
  g.add(cockpit.group);
  parts.cockpit = cockpit;

  g.userData.parts = parts;
  return { group: g, parts, cockpit, spec };
}

/** 기체별 바깥 장비(위성 안테나 돔 · APU · 페어링 라인) */
/** Future customization entry point: CanvasImageSource logos or text; no gameplay state. */
export function setAircraftLivery(aircraft, options = {}) {
  aircraft.parts.livery.update(options);
}

function platforms(g, spec, parts) {
  const R = spec.fuselageR, L = spec.length;
  if (isJumboId(spec.id)) {
    // 점보는 동체 윗면 높이가 스테이션마다 달라 로프트 표면에 맞춰 올립니다.
    const d1x = L * 0.16, d2x = L * 0.60;
    const d1 = new THREE.Mesh(new THREE.SphereGeometry(R * 0.17, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#eef2f5'));
    d1.position.set(0, jumboTopY(spec, d1x) - R * 0.04, L / 2 - d1x);
    g.add(d1); parts.hull.push(d1);
    const d2 = new THREE.Mesh(new THREE.SphereGeometry(R * 0.25, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#f4f7fa'));
    d2.position.set(0, jumboTopY(spec, d2x) - R * 0.04, L / 2 - d2x);
    g.add(d2); parts.hull.push(d2);
    return;
  }
  if (spec.id === 'b787' || spec.id === 'b777' || spec.id === 'b747' || spec.id === 'a380') {
    const radome = new THREE.Mesh(new THREE.SphereGeometry(R * 0.22, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e8edf1'));
    radome.position.set(0, R * 0.86, L * 0.1);
    g.add(radome);
    parts.hull.push(radome);
  }
  if (spec.id === 'b737' || spec.id === 'b777' || spec.id === 'b747' || spec.id === 'a380') {
    // 위성 안테나 돔
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R * 0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#f4f7fa'));
    dome.position.set(0, R * 0.9, -L * 0.12);
    g.add(dome);
    parts.hull.push(dome);
  }
  // 등록기호/항공사 마크는 동체 텍스처에 그려져 있습니다.
}

/* =========================================================
   조종실
   ========================================================= */
const COCKPIT = {
  a220: { maker: 'airbus', glare: '#5e6c78', panel: '#39434d', plate: '#48545f', displays: 'wide4', panes: 4, tray: true, hud: false, standBy: 'digital' },
  a320: { maker: 'airbus', glare: '#5c6a76', panel: '#3a4550', plate: '#46525d', displays: 'square6', panes: 6, tray: true, hud: false, standBy: 'digital' },
  b737: { maker: 'boeing', glare: '#4b4436', panel: '#3f3a2d', plate: '#4c4636', displays: 'dual3', panes: 6, tray: false, hud: false, standBy: 'analog', eyebrow: true },
  b787: { maker: 'boeing', glare: '#2c343b', panel: '#20272d', plate: '#2a3238', displays: 'wide5', panes: 4, tray: false, hud: true, standBy: 'digital' },
  b777: { maker: 'boeing', glare: '#4b4335', panel: '#443d2f', plate: '#4f4737', displays: 'dual3', panes: 6, tray: false, hud: false, standBy: 'analog' },
  b747: { maker: 'boeing', glare: '#4b4335', panel: '#443d2f', plate: '#4f4737', displays: 'dual3', panes: 6, tray: false, hud: false, standBy: 'analog' },
  a380: { maker: 'airbus', glare: '#5c6a76', panel: '#3a4550', plate: '#46525d', displays: 'wide4', panes: 6, tray: true, hud: false, standBy: 'digital' }
};

function displayLayout(kind) {
  // y 는 계기판 중심(y=-0.61) 기준 오프셋, w/h 는 미터
  switch (kind) {
    case 'wide4': return [
      { key: 'pfd', x: 0.72, y: 0.0, w: 0.40, h: 0.26 },
      { key: 'nd', x: 0.24, y: 0.0, w: 0.40, h: 0.26 },
      { key: 'eicas', x: -0.24, y: 0.0, w: 0.40, h: 0.26 },
      { key: 'map', x: -0.72, y: 0.0, w: 0.40, h: 0.26 }
    ];
    case 'wide5': return [
      { key: 'pfd', x: 0.88, y: 0.0, w: 0.30, h: 0.25 },
      { key: 'nd', x: 0.44, y: 0.0, w: 0.30, h: 0.25 },
      { key: 'eicas', x: 0, y: 0.0, w: 0.30, h: 0.25 },
      { key: 'map', x: -0.44, y: 0.0, w: 0.30, h: 0.25 },
      { key: 'pfd2', x: -0.88, y: 0.0, w: 0.30, h: 0.25 }
    ];
    case 'square6': return [
      { key: 'pfd', x: 0.90, y: 0.0, w: 0.26, h: 0.25 },
      { key: 'nd', x: 0.54, y: 0.0, w: 0.26, h: 0.25 },
      { key: 'eicas', x: 0.18, y: 0.0, w: 0.26, h: 0.25 },
      { key: 'map', x: -0.18, y: 0.0, w: 0.26, h: 0.25 },
      { key: 'pfd2', x: -0.54, y: 0.0, w: 0.26, h: 0.25 },
      { key: 'eicas2', x: -0.90, y: 0.0, w: 0.26, h: 0.25 }
    ];
    // 보잉 737/777 — 좌우 PFD·ND 2쌍 + 중앙 EICAS/ND 2단
    default: return [
      { key: 'pfd2', x: -0.86, y: 0.075, w: 0.28, h: 0.20 },
      { key: 'map', x: -0.55, y: 0.075, w: 0.28, h: 0.20 },
      { key: 'eicas', x: 0, y: 0.10, w: 0.34, h: 0.17 },
      { key: 'map', x: 0, y: -0.10, w: 0.34, h: 0.17 },
      { key: 'nd', x: 0.55, y: 0.075, w: 0.28, h: 0.20 },
      { key: 'pfd', x: 0.86, y: 0.075, w: 0.28, h: 0.20 }
    ];
  }
}

export function buildCockpit(spec) {
  const c = spec.cockpit;
  const v = COCKPIT[spec.id] || COCKPIT.a220;
  const airbus = v.maker === 'airbus';
  const g = new THREE.Group();
  const eyeY = c.eyeY;
  const eyeZ = spec.length * c.eyeZ;
  // 조종실 좌표: 눈(0,0,0) 기준 상대 위치 (dy, dz) 로 배치합니다.
  const P = (x, dy, dz) => new THREE.Vector3(x, eyeY + dy, eyeZ + dz);
  const put = (geo, material, x, dy, dz, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.copy(P(x, dy, dz));
    m.rotation.set(rx, ry, rz);
    g.add(m);
    return m;
  };
  const glareMat = lam(v.glare);
  const plate = mat(v.plate);
  const trim = mat('#171c22');
  const frameMat = mat(v.glare);
  const panelMat = mat({ map: TX.cockpitPanelTexture(spec, v) });
  const accentMat = glowM(airbus ? '#5fa8d8' : '#c9a25a');
  const bezelMat = mat('#11161b');

  /* ---------- 앞유리 창틀 ---------- */
  const zWin = 2.02;
  put(new THREE.BoxGeometry(2.56, 0.11, 0.2), frameMat, 0, 0.60, zWin);
  const paneCount = v.panes;
  if (paneCount <= 4) {
    put(new THREE.BoxGeometry(0.07, 0.92, 0.16), frameMat, 0, 0.22, zWin);
  } else {
    put(new THREE.BoxGeometry(0.1, 0.9, 0.16), frameMat, 0, 0.22, zWin);
    for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.07, 0.9, 0.16), frameMat, s * 0.62, 0.24, zWin, 0, 0, s * 0.04);
  }
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.1, 0.98, 0.18), frameMat, s * 1.24, 0.24, zWin - 0.02, 0, 0, s * 0.06);
  // 하단 창틀(실) — 글레어실드 앞전과 이어집니다
  put(new THREE.BoxGeometry(2.56, 0.07, 0.16), mat('#101519'), 0, -0.285, zWin - 0.06);
  const glassMat = new THREE.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false });
  put(new THREE.PlaneGeometry(2.5, 0.9), glassMat, 0, 0.13, zWin + 0.01);
  // 737 눈썹창
  if (v.eyebrow) {
    for (const x of [-0.5, 0.5]) put(new THREE.PlaneGeometry(0.26, 0.1), glowM('#22333f'), x, 0.72, zWin + 0.02);
    put(new THREE.BoxGeometry(2.2, 0.07, 0.14), frameMat, 0, 0.79, zWin - 0.01);
  }
  // 차양판
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.72, 0.03, 0.26), lam('#2b3138'), s * 0.5, 0.66, zWin - 0.22, 0.48, 0, s * 0.05);

  /* ---------- 글레어실드 ---------- */
  put(new THREE.BoxGeometry(2.5, 0.08, 0.44), glareMat, 0, -0.335, 1.62);
  put(new THREE.BoxGeometry(2.5, 0.13, 0.06), glareMat, 0, -0.285, 1.84);
  put(new THREE.BoxGeometry(2.5, 0.014, 0.04), accentMat, 0, -0.222, 1.852);
  // 글레어실드 뒤쪽(계기판 상단까지) 틈막이 — 여기로 지면이 비쳤습니다.
  put(new THREE.BoxGeometry(2.56, 0.26, 0.22), mat('#2b333b'), 0, -0.36, 1.90);
  put(new THREE.BoxGeometry(2.56, 0.06, 0.16), mat('#12171b'), 0, -0.46, 1.93);
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.22, 0.5, 0.3), mat('#232a31'), s * 1.3, -0.5, 1.9);

  /* ---------- 계기판 ---------- */
  const panelTilt = 0.22;
  put(new THREE.BoxGeometry(2.42, 0.56, 0.12), panelMat, 0, -0.70, 2.03, panelTilt);
  // 계기 스크린
  const screens = [];
  const layout = displayLayout(v.displays);
  const wide = v.displays === 'wide4' || v.displays === 'wide5';
  for (const d of layout) {
    const sw = wide ? 320 : 256, sh = wide ? 200 : 256;
    const sc = TX.makeScreen(sw, sh);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), new THREE.MeshBasicMaterial({ map: sc.texture, side: THREE.DoubleSide }));
    mesh.position.copy(P(d.x, -0.62 + d.y, 1.895));
    mesh.rotation.x = 0.2;
    mesh.userData.screen = sc;
    mesh.userData.key = d.key;
    g.add(mesh);
    screens.push(mesh);
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(d.w + 0.035, d.h + 0.035, 0.02), trim);
    bezel.position.copy(P(d.x, -0.62 + d.y, 1.912));
    bezel.rotation.x = 0.2;
    g.add(bezel);
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(d.w + 0.01, 0.008), accentMat);
    edge.position.copy(P(d.x, -0.62 + d.y + d.h / 2 + 0.012, 1.884));
    edge.rotation.x = 0.2;
    g.add(edge);
  }
  // 계기판 앞 노브·스위치 (3D)
  for (let i = 0; i < 10; i++) {
    const x = -0.99 + i * 0.22;
    put(new THREE.CylinderGeometry(0.026, 0.026, 0.045, 8), trim, x, -0.40, 1.885, Math.PI / 2);
    put(new THREE.CylinderGeometry(0.019, 0.019, 0.05, 8), lam(i % 3 === 0 ? '#d8b45a' : '#5c6a76'), x, -0.40, 1.885, Math.PI / 2);
  }
  // 스탠바이 계기 (보잉: 아날로그 3침 / 에어버스: 디지털)
  if (!airbus) {
    for (let i = 0; i < 3; i++) {
      const x = -0.16 + i * 0.16;
      put(new THREE.CylinderGeometry(0.062, 0.062, 0.03, 12), trim, x, -0.44, 1.945, Math.PI / 2);
      put(new THREE.CircleGeometry(0.05, 12), glowM('#0d1418'), x, -0.44, 1.93);
      put(new THREE.BoxGeometry(0.005, 0.036, 0.004), glowM('#f4f4ea'), x, -0.432, 1.925, 0, 0, -0.6 + i * 0.6);
    }
  }

  /* ---------- 조종 입력 ---------- */
  const flightControls = {};
  if (!airbus) {
    flightControls.columns = [];
    for (const side of [-1, 1]) {
      const column = new THREE.Group();
      column.position.copy(P(side * 0.77, -1.25, 0.99));
      const boot = put(new THREE.CylinderGeometry(0.10, 0.14, 0.10, 12), trim, side * 0.77, -1.20, 0.99);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.063, 0.70, 12), lam('#42474c'));
      stem.position.y = 0.35; column.add(stem);
      const yoke = new THREE.Group(); yoke.position.y = 0.72;
      const hub = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.13, 0.10), trim); yoke.add(hub);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.085), trim); bar.position.y = -0.04; yoke.add(bar);
      for (const hand of [-1, 1]) {
        const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 4, 10), trim);
        grip.position.set(hand * 0.20, 0.035, 0); grip.rotation.z = -hand * 0.19; yoke.add(grip);
        const button = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.018, 0.025), lam('#9e3330'));
        button.position.set(hand * 0.20, 0.135, -0.025); yoke.add(button);
      }
      column.add(yoke); g.add(column); flightControls.columns.push({column, yoke});
    }
  } else {
    for (const side of [-1, 1]) {
      /* 사이드 콘솔 */
      put(new THREE.BoxGeometry(0.34, 0.24, 1.25), plate, side * 1.12, -0.86, 0.70, 0, 0, side * 0.05);
      put(new THREE.BoxGeometry(0.36, 0.05, 1.3), lam('#8b96a0'), side * 1.12, -0.74, 0.70);
      /* 사이드스틱 — 조이스틱 입력에 맞춰 실제로 기울어집니다 */
      const stickPivot = new THREE.Group();
      stickPivot.position.copy(P(side * 1.12, -0.70, 0.77));
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.22), trim);
      base.position.y = 0.02;
      base.position.copy(P(side * 1.12, -0.72, 0.77)); g.add(base);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.04, 0.28, 8), lam('#c8d2d8'));
      shaft.position.y = 0.17;
      stickPivot.add(shaft);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.16, 0.1), lam('#20262c'));
      grip.position.y = 0.36;
      stickPivot.add(grip);
      const btn1 = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.028), glowM('#e0584a'));
      btn1.position.set(0, 0.43, 0.045);
      stickPivot.add(btn1);
      const btn2 = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.018, 0.028), glowM('#5ee08a'));
      btn2.position.set(0, 0.385, 0.05);
      stickPivot.add(btn2);
      g.add(stickPivot);
      flightControls['stick' + (side < 0 ? 'L' : 'R')] = stickPivot;

      /* 접이식 트레이테이블 (에어버스) */
      if (v.tray && false) { // stowed; keep the flight-control sweep clear
        const arm = new THREE.Group();
        arm.position.copy(P(side * 0.66, -0.70, 0.94));
        const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8), trim);
        hinge.rotation.z = Math.PI / 2;
        arm.add(hinge);
        const stem = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.2), lam('#4a5560'));
        stem.position.set(0, 0, 0.1);
        arm.add(stem);
        const table = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.035, 0.38), lam('#98a2ab'));
        table.position.set(-side * 0.08, 0.045, 0.24);
        table.rotation.x = -0.1;
        table.castShadow = true;
        arm.add(table);
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.01, 0.2), glowM('#1d2b36'));
        pad.position.set(-side * 0.08, 0.068, 0.24);
        pad.rotation.x = -0.1;
        arm.add(pad);
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.004, 0.14), glowM('#5fd8a8'));
        line.position.set(-side * 0.08, 0.075, 0.24);
        line.rotation.x = -0.1;
        arm.add(line);
        g.add(arm);
        flightControls['tray' + (side < 0 ? 'L' : 'R')] = arm;
      }
    }
  }

  /* ---------- center pedestal and thrust quadrant ---------- */
  put(new THREE.BoxGeometry(0.48, 0.53, 1.46), plate, 0, -1.02, 0.80);
  put(new THREE.BoxGeometry(0.48, 0.045, 1.46), trim, 0, -0.735, 0.80);
  put(new THREE.BoxGeometry(0.43, 0.09, 0.44), plate, 0, -0.68, 1.02);
  const throttleLevers = [];
  const reverseLevers = [];
  const engineCount = spec.engines || 2;
  const leverSpacing = engineCount === 4 ? 0.115 : 0.15;
  for (let i = 0; i < engineCount; i++) {
    const x = (i - (engineCount - 1) / 2) * leverSpacing;
    put(new THREE.BoxGeometry(engineCount === 4 ? 0.05 : 0.065, 0.008, 0.40), trim, x, -0.631, 1.02);
    const lever = new THREE.Group(); lever.position.copy(P(x, -0.65, 1.02));
    const arm = new THREE.Mesh(new THREE.BoxGeometry(engineCount === 4 ? 0.038 : 0.046, 0.24, 0.062), lam('#aab0b3')); arm.position.y = 0.12; lever.add(arm);
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(engineCount === 4 ? 0.040 : 0.052, engineCount === 4 ? 0.030 : 0.043, 4, 12), lam(spec.id === 'a320' ? '#24292e' : '#e4e2da'));
    grip.rotation.z = Math.PI / 2; grip.position.y = 0.255; lever.add(grip);
    const reverse = new THREE.Group(); reverse.position.set(0, 0.20, -0.055);
    const revArm = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.095, 0.025), lam('#b2b7ba')); revArm.position.y = 0.045; reverse.add(revArm);
    const revGrip = new THREE.Mesh(new THREE.BoxGeometry(engineCount === 4 ? 0.07 : 0.085, 0.031, 0.042), lam('#deded6')); revGrip.position.y = 0.10; reverse.add(revGrip);
    lever.add(reverse); reverseLevers.push(reverse); g.add(lever); throttleLevers.push(lever);
    const button = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.026, 0.028), trim);
    const sideSign = i < engineCount / 2 ? -1 : 1;
    button.position.set(sideSign * (engineCount === 4 ? 0.06 : 0.075), 0.255, 0); lever.add(button);
  }
  const makeLever = (x, y, z, length, color, wheel=false) => {
    const pivot = new THREE.Group(); pivot.position.copy(P(x,y,z));
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.025,length,0.035), lam('#b9c0c4')); arm.position.y=length/2; pivot.add(arm);
    const handle = new THREE.Mesh(wheel ? new THREE.CylinderGeometry(0.046,0.046,0.025,12) : new THREE.BoxGeometry(0.072,0.038,0.060), lam(color));
    handle.position.y=length; if(wheel) handle.rotation.z=Math.PI/2; pivot.add(handle); g.add(pivot); return pivot;
  };
  // +X is aircraft left (captain). Speedbrake left, flaps right.
  const spoilerLever = makeLever(0.19,-0.69,1.02,0.13,'#d8d8d0');
  const flapLever = makeLever(-0.19,-0.69,1.02,0.15,'#e7e5dc');
  const gearLever = makeLever(-0.39,-0.72,1.77,0.14,'#e7e5dc',true);
  for (const x of [-0.12,0.12]) {
    const fms = new THREE.Mesh(new THREE.PlaneGeometry(0.21,0.25), new THREE.MeshBasicMaterial({map:TX.keypadTexture(spec,v)}));
    fms.rotation.x=-Math.PI/2; fms.position.copy(P(x,-0.71,1.39)); g.add(fms);
  }
  for(let i=0;i<5;i++) for(const x of [-0.14,0.14]) put(new THREE.CylinderGeometry(0.019,0.019,0.025,8),lam('#9da6ab'),x,-0.71,0.24+i*0.09);

  /* ---------- 787 HUD ---------- */
  if (v.hud || c.hud) {
    const combiner = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.34), new THREE.MeshBasicMaterial({
      map: TX.hudGlassTexture(), transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false
    }));
    combiner.position.copy(P(0.77, 0.1, zWin - 0.42));
    combiner.rotation.x = -0.16;
    g.add(combiner);
    put(new THREE.BoxGeometry(0.16, 0.09, 0.2), trim, 0.77, -0.2, zWin - 0.56);
    for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.035, 0.34, 0.045), trim, 0.77 + s * 0.25, 0.09, zWin - 0.42);
    const gl = new THREE.PointLight(0x7dff9a, 0.3, 2.0, 2);
    gl.position.copy(P(0, 0.06, zWin - 0.34));
    g.add(gl);
  }

  /* ---------- 측면 창 · 벽 · 콘솔 (조종실 내부 껍데기) ---------- */
  const wallMat = mat('#2a3138');
  const linerMat = mat('#22282e');
  for (const side of [-1, 1]) {
    // 창 아래 벽 / 창 위 천장
    put(new THREE.BoxGeometry(0.07, 1.06, 2.05), wallMat, side * 1.36, -0.80, 1.02);
    put(new THREE.BoxGeometry(0.07, 0.42, 2.05), linerMat, side * 1.36, 0.58, 1.02);
    // 창 기둥 (앞·뒤)
    put(new THREE.BoxGeometry(0.09, 0.68, 0.16), wallMat, side * 1.36, 0.06, 1.98);
    put(new THREE.BoxGeometry(0.09, 0.68, 0.16), wallMat, side * 1.36, 0.06, 0.52);
    // 창틀 띠
    put(new THREE.BoxGeometry(0.07, 0.05, 1.5), frameMat, side * 1.34, 0.38, 1.25);
    put(new THREE.BoxGeometry(0.07, 0.05, 1.5), frameMat, side * 1.34, -0.27, 1.25);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.6), glassMat);
    glass.position.copy(P(side * 1.33, 0.06, 1.25));
    glass.rotation.y = -side * Math.PI / 2;
    g.add(glass);
    // 앞유리와 옆유리 사이 기둥 (A필러) — 두꺼운 사각 기둥으로 시야를 정리합니다
    put(new THREE.BoxGeometry(0.14, 0.98, 0.2), frameMat, side * 1.27, 0.2, 1.9, 0, 0, side * 0.08);
    // 창 아래 실내 마감 (측면 콘솔 위)
    put(new THREE.BoxGeometry(0.28, 0.1, 1.5), linerMat, side * 1.2, -0.24, 1.3);
  }

  /* ---------- 천장 · 오버헤드 ---------- */
  put(new THREE.BoxGeometry(2.56, 0.12, 0.5), mat('#22282e'), 0, 0.66, 1.78);
  put(new THREE.BoxGeometry(2.76, 0.1, 3.95), mat('#1c2228'), 0, 0.68, 0.10);
  put(new THREE.BoxGeometry(1.6, 0.09, 1.15), panelMat, 0, 0.62, 0.45, 0.1);
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 9; i++) {
      put(new THREE.BoxGeometry(0.085, 0.022, 0.065), glowM((i + r) % 4 === 0 ? '#e0b23c' : (i + r) % 5 === 0 ? '#5ee08a' : '#51606c'),
        -0.6 + i * 0.15, 0.665, 0.02 + (r - 1) * 0.3);
    }
  }
  const cabinLight = new THREE.PointLight(0xffeed6, 1.25, 10, 1.4);
  cabinLight.position.copy(P(0, 0.5, 1.0));
  g.add(cabinLight);
  const panelGlow = new THREE.PointLight(v.hud ? 0x8fe0ff : 0xa8d4ff, 0.75, 5.5, 1.8);
  panelGlow.position.copy(P(0, -0.4, 1.5));
  g.add(panelGlow);

  /* ---------- 바닥 · 좌석 ---------- */
  // 바닥판을 계기판 아래(페달 쪽)까지 넣어, 아래로 지면 풀밭이 비치지 않게 합니다.
  put(new THREE.BoxGeometry(2.76, 0.08, 3.95), mat('#1a1f24'), 0, -1.3, 0.10);
  // 계기판 아래 발치 벽(토박스) — 글레어실드 밑에서 바닥까지 막습니다.
  put(new THREE.BoxGeometry(2.9, 0.5, 0.14), mat('#191e23'), 0, -1.06, 1.99);
  put(new THREE.BoxGeometry(2.9, 0.05, 0.3), mat('#252c33'), 0, -0.83, 1.94);
  // Rear enclosure, side liners, door, seats and four pedals.
  const upholstery = mat('#475561');
  for(const side of [-1,1]) {
    const x = side * 0.77;
    put(new THREE.BoxGeometry(0.08,1.96,1.92),wallMat,side*1.36,-0.31,-0.96);
    put(new THREE.BoxGeometry(0.08,0.28,0.50),linerMat,side*1.35,0.04,0.26);
    put(new THREE.BoxGeometry(0.08,0.66,0.45),frameMat,side*1.35,0.06,0.25);
    put(new THREE.BoxGeometry(0.53,0.15,0.56),upholstery,x,-0.91,-0.17);
    put(new THREE.BoxGeometry(0.54,0.92,0.15),upholstery,x,-0.49,-0.50,0.10);
    put(new THREE.BoxGeometry(0.29,0.23,0.16),upholstery,x,0.04,-0.60);
    put(new THREE.BoxGeometry(0.42,0.25,0.37),trim,x,-1.13,-0.17);
    for(const hand of [-1,1]) {
      put(new THREE.BoxGeometry(0.09,0.08,0.39),trim,x+hand*0.31,-0.63,-0.21);
      put(new THREE.BoxGeometry(0.13,0.20,0.04),trim,x+hand*0.15,-1.11,1.73,0.35);
    }
  }
  put(new THREE.BoxGeometry(2.76,1.96,0.09),wallMat,0,-0.31,-1.85);
  put(new THREE.BoxGeometry(0.70,1.76,0.055),plate,0,-0.40,-1.78);
  put(new THREE.BoxGeometry(0.05,0.14,0.045),trim,0.24,-0.47,-1.73);
  for(const x of [-0.99,0.99]) {
    put(new THREE.BoxGeometry(0.48,1.10,0.26),plate,x,-0.72,-1.63);
    put(new THREE.BoxGeometry(0.43,0.025,0.27),trim,x,-0.15,-1.63);
  }
  // Solid upper and lower front trim close the non-window areas.
  put(new THREE.BoxGeometry(2.72,0.87,0.10),wallMat,0,-0.86,2.08);
  put(new THREE.BoxGeometry(2.72,0.10,0.10),frameMat,0,0.65,2.08);

  return { group: g, screens, throttleLevers, reverseLevers, flightControls, flapLever, gearLever, spoilerLever, eyeY, eyeZ, variant: v };
}


/* =========================================================
   토잉 카 · 다른 항공기
   ========================================================= */
export function buildTowCar() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 8.2), mat('#e8b23c'));
  body.position.y = 1.6; body.castShadow = true; g.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.7, 2.6), mat('#f0c65a'));
  cab.position.set(0, 3.2, 1.8); g.add(cab);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.0, 0.1), mat('#2b3f4d'));
  glass.position.set(0, 3.35, 3.05); g.add(glass);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.6, 0.5), mat('#3c4247'));
  bumper.position.set(0, 0.9, 4.1); g.add(bumper);
  for (const side of [-1, 1]) {
    for (const z of [-2.6, 0, 2.4]) addWheel(g, side * 2.1, 0.9, z, 0.9, 0.6);
  }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff9f1c' }));
  beacon.position.set(0, 4.3, 1.2); g.add(beacon);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 2.4), mat('#3c4247'));
  arm.position.set(0, 0.8, 5.3); g.add(arm);
  g.userData.beacon = beacon;
  return g;
}

export function buildTrafficAircraft(color = '#e7ecef') {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 30, 10), mat(color));
  body.rotation.x = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5, 10), mat(color));
  nose.rotation.x = Math.PI / 2; nose.position.z = 17.5; g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(34, 0.8, 5), mat(color));
  wing.position.set(0, 0.4, 0); g.add(wing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8, 6), mat('#d8624a'));
  fin.position.set(0, 4.5, -12); g.add(fin);
  return g;
}

/* =========================================================
   매 프레임 애니메이션
   ========================================================= */
export function updateAircraft(aircraft, state, controls, dt, time) {
  const p = aircraft.parts;
  const t = time || 0;
  const gear = state.gear ?? 0;
  for (const gg of p.gearGroups) {
    const d=gg.userData, f=clamp(gear,0,1);
    // Smooth fixed-length fold; doors lead the extension and close after retraction.
    const travel=clamp((f-.12)/.76,0,1), ease=travel*travel*(3-2*travel);
    gg.visible=f>.045;
    gg.rotation[d.retractAxis]=d.retractSign*(1-ease)*Math.PI*.5;
    // Existing simplified airframe has no physical wheel bay: tuck the folded assembly upward.
    gg.position.y=d.baseY+(1-ease)*.32;
    const open=clamp(f/.12,0,1);
    for(const {hinge,sign} of d.doors)hinge.rotation.z=sign*open*Math.PI*.48;
  }
  // 역추진 버킷/슬리브
  const revTarget = state.reverse ? 1 : 0;
  aircraft._rev = (aircraft._rev ?? 0) + (revTarget - (aircraft._rev ?? 0)) * Math.min(1, dt * 7);
  const rev = aircraft._rev;
  const n1 = state.n1 ?? 0.3;
  for (const eg of p.engines) {
    const r = eg.userData?.reverser;
    if (r) {
      r.buckets.forEach((h, i) => { h.rotation.z = (i ? -1 : 1) * rev * 1.15; });
      r.sleeve.position.z = r.sleeveZ - rev * 0.7;
    }
    const fan = eg.userData?.fan;
    if (fan) fan.rotation.z -= (2 + n1 * 42) * dt;
  }
  // 항법등 점멸 (스트로브)
  const blink = (t % 1.2) < 0.08;
  const ground = state.onGround ?? (state.y === 0);
  const runway = state.phase === 'takeoff' || state.phase === 'rollout';
  for (const s of p.strobes) s.visible = blink && (!ground || runway);
  for (const s of p.beacons) s.visible = (state.n1 ?? .3) > .055 && t % 1.1 < .16;
  for (const s of p.landingLights) s.visible = runway || (!ground && (state.y ?? 0) < 3048);
  for (const s of p.taxiLights) s.visible = ground && !runway && (state.V ?? 0) > .2;

  const flap=clamp((state.flaps??0)/3,0,1);
  const spoiler=clamp(state.spoiler??0,0,1);
  const bank=clamp(controls?.bank||0,-1,1),pitch=clamp(controls?.pitch||0,-1,1);
  deflect(p.flapL,-flap*.72);deflect(p.flapR,-flap*.72);
  deflect(p.spoilerL,spoiler*.90);deflect(p.spoilerR,spoiler*.90);
  deflect(p.aileronL,-bank*.42);deflect(p.aileronR,bank*.42);
  deflect(p.elevatorL,pitch*.40);deflect(p.elevatorR,pitch*.40);
  deflect(p.rudder,clamp(controls?.rudder||0,-1,1)*.40);

  // 동체는 기장 시점에서 숨깁니다 (계기판·창틀만 남김)
  for (const h of (p.hull || [])) h.visible = !state.cockpitVisible;

  const c = aircraft.cockpit;
  if (!c) return;
  c.group.visible = !!state.cockpitVisible;
  if (!state.cockpitVisible) return;
  const thr = state.thr ?? 0;
  c.throttleLevers.forEach((lever, i) => {
    lever.rotation.x = state.reverse ? -0.62 : -0.45 + clamp(thr,0,1)*0.95;
    if(c.reverseLevers?.[i]) c.reverseLevers[i].rotation.x = state.reverse ? -0.95 : 0.15;
  });
  if (c.flapLever) c.flapLever.rotation.x = -0.3 - flap * 0.5;
  if (c.gearLever) {
    c.gearLever.rotation.x = 0.2 - gear * 0.45;
    const gewheel = c.gearLever.children[1];
    if (gewheel) gewheel.rotation.z = gear * 2.2;
  }
  if (c.spoilerLever) c.spoilerLever.rotation.x = 0.1 + (state.spoiler ?? 0) * 0.55;
  // 보잉 요크: 앞뒤 당김/밀기 + 좌우 회전
  const fc = c.flightControls || {};
  for(const {column,yoke} of (fc.columns || [])) {
    column.rotation.x = -pitch * 0.19;
    yoke.rotation.z = -bank * 0.48;
  }
  // 에어버스 사이드스틱: 앞뒤·좌우로 실제로 기울어짐
  for (const key of ['stickL', 'stickR']) {
    if (fc[key]) {
      fc[key].rotation.x = pitch * 0.22;
      fc[key].rotation.z = bank * 0.20;
    }
  }
  c._screenT = (c._screenT ?? 0) + dt;
  if (state.screensDirty !== false && c._screenT > 0.07) {
    c._screenT = 0;
    for (const screen of c.screens) {
      const gg = screen.userData.screen.ctx;
      const key = screen.userData.key;
      const sw = screen.userData.screen.canvas.width, sh = screen.userData.screen.canvas.height;
      if (key.startsWith('pfd')) TX.drawPFD(gg, sw, sh, state);
      else if (key === 'nd' || key === 'map') TX.drawND(gg, sw, sh, state);
      else TX.drawEICAS(gg, sw, sh, { ...state, engineCount: aircraft.spec?.engines || 2 });
      screen.userData.screen.texture.needsUpdate = true;
    }
  }
}

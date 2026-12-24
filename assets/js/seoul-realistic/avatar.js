// 🧍 구체적 스킨 아바타 v2 — 실사람 비율(1.62~1.88m) 계층 관절 + GTA급 의상/팔/다리/하의 파츠 시스템
// 플레이어와 NPC가 동일한 아바타·의상 시스템을 공유한다. (wardrobe.js 카탈로그 + 공유 지오메트리/재질 캐시)
import * as T from '../landing/vendor/three.module.min.js';
import {
  SKIN_BY_ID, SKIN_TONES, HAIR_BY_ID, TOP_BY_ID, BOTTOM_BY_ID, SHOE_BY_ID, ACC_BY_ID,
  AVATAR_PRESET_DEFS, presetOutfit, randomOutfit, outfitSummary,
} from './wardrobe.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex = (n) => '#' + (n >>> 0 & 0xffffff).toString(16).padStart(6, '0');

export const AVATAR_PRESETS = AVATAR_PRESET_DEFS;

/* =====================================================================
   절차적 원단·패턴 텍스처 (15종) — 128px tile, 전 아바타 공유 캐시
   ===================================================================== */
const tileCache = new Map();
function tileTex(fabric) {
  if (tileCache.has(fabric)) return tileCache.get(fabric);
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  let s = 12345;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const weave = (base = '#ececec') => {
    x.fillStyle = base; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) {
      const v = rnd();
      x.fillStyle = v < 0.5 ? `rgba(255,255,255,${0.03 + rnd() * 0.05})` : `rgba(0,0,0,${0.03 + rnd() * 0.06})`;
      x.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1);
    }
  };
  if (fabric === 'denim') {
    weave('#e2e6ee');
    x.strokeStyle = 'rgba(30,40,70,0.20)'; x.lineWidth = 1;
    for (let i = -S; i < S * 2; i += 4) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + S, S); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,0.35)';
    for (let i = -S; i < S * 2; i += 4) { x.beginPath(); x.moveTo(i, S); x.lineTo(i + S, 0); x.stroke(); }
    x.strokeStyle = 'rgba(250,190,90,0.55)'; x.setLineDash([5, 3]); x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(6, 0); x.lineTo(6, S); x.moveTo(S - 6, 0); x.lineTo(S - 6, S); x.stroke(); x.setLineDash([]);
  } else if (fabric === 'check' || fabric === 'plaid') {
    weave(fabric === 'plaid' ? '#efefef' : '#f2f2f2');
    const bands = fabric === 'plaid' ? [[0, 26, 'rgba(20,24,40,0.42)'], [52, 12, 'rgba(180,40,40,0.38)'], [84, 20, 'rgba(20,24,40,0.35)']] : [[0, 32, 'rgba(20,24,30,0.42)'], [64, 32, 'rgba(255,255,255,0.5)']];
    for (const [o, w, col] of bands) {
      x.fillStyle = col; x.fillRect(0, o, S, w); x.fillRect(o, 0, w, S);
    }
    if (fabric === 'plaid') { x.fillStyle = 'rgba(230,200,80,0.35)'; x.fillRect(0, 44, S, 3); x.fillRect(44, 0, 3, S); }
  } else if (fabric === 'stripe') {
    weave('#f4f4f4');
    x.fillStyle = 'rgba(20,22,30,0.62)'; x.fillRect(0, 0, S, 22); x.fillRect(0, 64, S, 22);
  } else if (fabric === 'hawaiian') {
    x.fillStyle = '#17a39b'; x.fillRect(0, 0, S, S);
    x.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 8; i++) x.fillRect(0, i * 16, S, 8);
    const flowers = [[22, 24, '#ff6b8a', '#ffe27a'], [86, 18, '#ffb14a', '#fff2b0'], [54, 66, '#ff7aa8', '#ffe27a'], [110, 88, '#ff5c4d', '#fff2b0'], [16, 100, '#ffe27a', '#ff6b8a'], [78, 118, '#ffd23a', '#ff6b8a']];
    for (const [fx, fy, col, cc] of flowers) {
      for (let p = 0; p < 5; p++) { const a = p / 5 * TAU; x.fillStyle = col; x.beginPath(); x.ellipse(fx + Math.cos(a) * 8, fy + Math.sin(a) * 8, 6.5, 4, a, 0, TAU); x.fill(); }
      x.fillStyle = cc; x.beginPath(); x.arc(fx, fy, 3.6, 0, TAU); x.fill();
    }
    x.fillStyle = '#2e8b4a'; for (const [lx, ly] of [[44, 30], [98, 52], [36, 84], [100, 116]]) { x.beginPath(); x.ellipse(lx, ly, 12, 4, 0.7, 0, TAU); x.fill(); }
  } else if (fabric === 'leather') {
    weave('#e6e6e6');
    x.strokeStyle = 'rgba(0,0,0,0.22)'; x.lineWidth = 1;
    for (let i = 0; i < 26; i++) { x.beginPath(); x.moveTo(rnd() * S, rnd() * S); x.lineTo(rnd() * S, rnd() * S); x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(0, 30, S, 2); x.fillRect(0, 96, S, 2);
  } else if (fabric === 'knit') {
    weave('#ededed');
    x.strokeStyle = 'rgba(0,0,0,0.26)'; x.lineWidth = 2;
    for (let i = 0; i < S; i += 12) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 1.5;
    for (let i = 6; i < S; i += 12) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.stroke(); }
    x.strokeStyle = 'rgba(0,0,0,0.14)'; x.lineWidth = 1.5;
    for (let j = 8; j < S; j += 16) for (let i = 0; i < S; i += 12) { x.beginPath(); x.moveTo(i, j); x.lineTo(i + 6, j + 5); x.lineTo(i + 12, j); x.stroke(); }
  } else if (fabric === 'camo') {
    x.fillStyle = '#7d8a55'; x.fillRect(0, 0, S, S);
    const blobs = [['#4c5b34', 6], ['#3a4630', 5], ['#a59a6a', 4], ['#5d4428', 3]];
    for (const [col, n] of blobs) {
      x.fillStyle = col;
      for (let i = 0; i < n * 3; i++) {
        x.beginPath(); x.ellipse(rnd() * S, rnd() * S, 12 + rnd() * 16, 8 + rnd() * 10, rnd() * 3, 0, TAU); x.fill();
      }
    }
  } else if (fabric === 'sunset') {
    const g = x.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, '#2ec4b6'); g.addColorStop(0.45, '#f7a26b'); g.addColorStop(0.75, '#ff7aa2'); g.addColorStop(1, '#2ec4b6');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 10; i++) x.fillRect(0, 10 + i * 12, S, 4);
    for (let i = 0; i < 220; i++) { x.fillStyle = `rgba(255,255,255,${0.04 + rnd() * 0.08})`; x.fillRect(rnd() * S, rnd() * S, 2, 1); }
  } else if (fabric === 'suit') {
    weave('#e9e9e9');
    x.strokeStyle = 'rgba(0,0,0,0.16)'; x.lineWidth = 1;
    for (let i = -S; i < S * 2; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + S, S); x.stroke(); }
  } else if (fabric === 'polka') {
    weave('#f6f6f6');
    x.fillStyle = 'rgba(20,22,30,0.66)';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(16 + i * 32 + (j % 2) * 16, 16 + j * 32, 6.5, 0, TAU); x.fill(); }
  } else if (fabric === 'track') {
    weave('#f0f0f0');
    x.fillStyle = 'rgba(255,255,255,0.28)'; x.fillRect(0, 0, S, 6); x.fillRect(0, S - 6, S, 6);
    x.fillStyle = 'rgba(0,0,0,0.20)'; x.fillRect(0, 20, S, 8); x.fillRect(0, 100, S, 8);
  } else if (fabric === 'corduroy') {
    weave('#ebebeb');
    for (let i = 0; i < S; i += 6) {
      x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(i, 0, 2, S);
      x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(i + 2, 0, 2, S);
    }
  } else if (fabric === 'acid') {
    weave('#eaeaea');
    for (let i = 0; i < 40; i++) {
      const g = x.createRadialGradient(rnd() * S, rnd() * S, 1, rnd() * S, rnd() * S, 26);
      g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
      x.fillStyle = g; x.fillRect(0, 0, S, S);
    }
  } else {
    weave('#efefef');
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping;
  tileCache.set(fabric, t);
  return t;
}

/* =====================================================================
   재질 캐시 — 모든 아바타가 공유
   ===================================================================== */
const matCache = new Map();
const cachedMat = (key, make) => { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); };

function clothMat(fabric, colorHex) {
  const rough = fabric === 'leather' ? 0.28 : fabric === 'suit' ? 0.72 : fabric === 'denim' ? 0.86 : fabric === 'knit' ? 0.93 : fabric === 'sunset' ? 0.6 : 0.82;
  const metal = fabric === 'leather' ? 0.14 : 0.02;
  return cachedMat(`cl|${fabric}|${colorHex}`, () => new T.MeshStandardMaterial({ map: tileTex(fabric), color: colorHex, roughness: rough, metalness: metal }));
}
function skinMat(tone) {
  const s = SKIN_BY_ID[tone] || SKIN_TONES[2];
  return cachedMat(`sk|${tone}`, () => new T.MeshStandardMaterial({ color: s.color, roughness: 0.62, metalness: 0.0 }));
}
function lipMat(tone) {
  const s = SKIN_BY_ID[tone] || SKIN_TONES[2];
  return cachedMat(`lip|${tone}`, () => new T.MeshStandardMaterial({ color: s.lip, roughness: 0.6 }));
}
function hairMat(color) { return cachedMat(`hr|${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05 })); }
function detailMat(color) { return cachedMat(`dt|${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.05 })); }
function metalMat(color = 0xc9ccd0) { return cachedMat(`mt|${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.85 })); }
function shoeMat(style, color) {
  const leather = style === 'chelsea_boots' || style === 'dress_shoes';
  return cachedMat(`sh|${style}|${color}`, () => new T.MeshStandardMaterial({ color, roughness: leather ? 0.32 : 0.68, metalness: leather ? 0.12 : 0.03 }));
}
function soleMat(color) { return cachedMat(`so|${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.85 })); }
function lensMat(color, dark) {
  return cachedMat(`ln|${color}|${dark ? 1 : 0}`, () => new T.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.35, transparent: true, opacity: dark ? 0.9 : 0.34, depthWrite: false }));
}
function eyeWhiteMat() { return cachedMat('eyeW', () => new T.MeshStandardMaterial({ color: 0xf6f6f3, roughness: 0.32 })); }
function irisMat(color) { return cachedMat(`iris|${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.28 })); }
function pupilMat() { return cachedMat('pupil', () => new T.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.25 })); }
function screenMat() { return cachedMat('screen', () => new T.MeshBasicMaterial({ color: 0xbfe4ff, toneMapped: false })); }

/* =====================================================================
   지오메트리 캐시 (공유)
   ===================================================================== */
const geoCache = new Map();
function prim(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }
const SPH = () => prim('g_sph', () => new T.SphereGeometry(1, 16, 12));
const SPH_LO = () => prim('g_sphlo', () => new T.SphereGeometry(1, 10, 8));
function domePrim(key, r, phiFrac) { return prim(key, () => new T.SphereGeometry(r, 20, 12, 0, TAU, 0, Math.PI * phiFrac)); }
const CAP = (r, len) => prim(`cap_${r}_${len}`, () => new T.CapsuleGeometry(r, len, 4, 12));
const CYL = (rt, rb, h, seg = 14) => prim(`cyl_${rt}_${rb}_${h}_${seg}`, () => new T.CylinderGeometry(rt, rb, h, seg));
const BOX = (w, h, d) => prim(`box_${w}_${h}_${d}`, () => new T.BoxGeometry(w, h, d));
const CONE = (r, h, seg = 8) => prim(`cone_${r}_${h}_${seg}`, () => new T.ConeGeometry(r, h, seg));
const TOR = (r, tube, rs = 8, ts = 16, arc = TAU) => prim(`tor_${r}_${tube}_${rs}_${ts}_${arc}`, () => new T.TorusGeometry(r, tube, rs, ts, arc));

// 파츠 아이템 헬퍼 (단위 지오메트리를 이동·회전·스케일)
const S = (r, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => ({ geo: SPH(), x, y, z, sx: r * sx, sy: r * sy, sz: r * sz, rx, ry, rz });
const SL = (r, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => ({ geo: SPH_LO(), x, y, z, sx: r * sx, sy: r * sy, sz: r * sz, rx, ry, rz });
const C = (geo, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => ({ geo, x, y, z, sx, sy, sz, rx, ry, rz });
const B = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => ({ geo: BOX(w, h, d), x, y, z, rx, ry, rz });

function merged(key, items) {
  if (geoCache.has(key)) return geoCache.get(key);
  const pos = [], nor = [], uvs = [];
  for (const it of items) {
    const src = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
    const m = new T.Matrix4().compose(
      new T.Vector3(it.x || 0, it.y || 0, it.z || 0),
      new T.Quaternion().setFromEuler(new T.Euler(it.rx || 0, it.ry || 0, it.rz || 0)),
      new T.Vector3(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1),
    );
    src.applyMatrix4(m);
    const p = src.attributes.position, n = src.attributes.normal, u = src.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      if (u) uvs.push(u.getX(i), u.getY(i)); else uvs.push(0, 0);
    }
    src.dispose();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.computeBoundingSphere(); g.computeBoundingBox();
  geoCache.set(key, g);
  return g;
}

/* =====================================================================
   몸통·머리 기본 지오메트리
   ===================================================================== */
function headSkinGeo() {
  return merged('head_skin', [
    S(0.102, 0, 0.055, 0, 0.92, 1.08, 0.98),
    S(0.068, 0, -0.005, 0.022, 0.9, 0.82, 1.02),
    S(0.032, 0, -0.04, 0.078),
    S(0.034, -0.048, 0.008, 0.062, 1, 0.85, 0.8), S(0.034, 0.048, 0.008, 0.062, 1, 0.85, 0.8),
    S(0.026, -0.094, 0.032, 0, 0.42, 1.0, 0.72), S(0.026, 0.094, 0.032, 0, 0.42, 1.0, 0.72),
    C(CONE(0.021, 0.06, 8), 0, 0.018, 0.108, 1, 1, 1, Math.PI * 0.46, 0, 0),
    S(0.02, 0, 0.008, 0.122),
  ]);
}
const eyesWhiteGeo = () => merged('eyes_white', [
  S(0.019, -0.038, 0.052, 0.083, 1.18, 0.82, 0.6), S(0.019, 0.038, 0.052, 0.083, 1.18, 0.82, 0.6),
]);
const irisGeo = () => merged('iris', [
  S(0.0105, -0.038, 0.052, 0.096, 1, 1, 0.45), S(0.0105, 0.038, 0.052, 0.096, 1, 1, 0.45),
]);
const pupilGeo = () => merged('pupil', [
  S(0.005, -0.038, 0.052, 0.101), S(0.005, 0.038, 0.052, 0.101),
]);
const browsGeo = () => merged('brows', [
  B(0.052, 0.0075, 0.012, -0.038, 0.086, 0.091, 0, 0, 0.12), B(0.052, 0.0075, 0.012, 0.038, 0.086, 0.091, 0, 0, -0.12),
]);
const lipsGeo = () => merged('lips', [B(0.05, 0.008, 0.012, 0, -0.022, 0.098)]);
const neckGeo = () => merged('neck', [C(CYL(0.047, 0.052, 0.095, 12), 0, 0.04, 0)]);
const beardGeo = () => merged('beard', [
  S(0.052, 0, -0.028, 0.036, 1.12, 0.62, 0.86), S(0.02, 0, -0.045, 0.086, 1.2, 0.5, 0.5),
]);

/* ---------- 헤어 12종 ---------- */
const hairCache = new Map();
function hairGeo(style) {
  if (hairCache.has(style)) return hairCache.get(style);
  const capItems = [];
  const cap = (r = 0.108, x = 0, y = 0.062, z = -0.008, rx = -0.16, sx = 0.95, sy = 1.06, sz = 1.0) =>
    capItems.push(C(domePrim('hair_dome_' + r, r, 0.46), x, y - 0.01, z, sx, sy, sz, rx, 0, 0));
  const fringe = (n = 5, y = 0.128, z = 0.078, w = 0.036, h = 0.016, d = 0.03) => {
    for (let i = 0; i < n; i++) capItems.push(B(w, h, d, -0.07 + i * (0.14 / (n - 1)), y - Math.abs(i - (n - 1) / 2) * 0.006, z - Math.abs(i - (n - 1) / 2) * 0.012, 0.35, 0, (i - (n - 1) / 2) * 0.24));
  };
  let items = [];
  switch (style) {
    case 'side_part':
      cap(); items = [
        S(0.096, 0, 0.035, -0.04, 0.94, 1.0, 0.72),
        S(0.06, 0.025, 0.115, 0.055, 1.35, 0.42, 0.8, 0.2, 0, -0.22),
        B(0.11, 0.022, 0.04, 0.012, 0.122, 0.074, 0.3, 0, -0.1),
      ]; break;
    case 'buzz':
      cap(0.108, 0, 0.055, -0.008, -0.08, 0.96, 1.0, 0.99);
      items = [S(0.094, 0, 0.03, -0.035, 0.94, 0.9, 0.72)]; break;
    case 'curly':
      cap();
      items = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU, r1 = i < 8 ? 0.085 : 0.06;
        items.push(S(i % 3 === 0 ? 0.062 : 0.052, Math.cos(a) * r1, 0.115 + (i % 2) * 0.03 + (i < 8 ? 0.01 : -0.045), Math.sin(a) * (i < 8 ? 0.078 : 0.095) - 0.01, 1, 0.95, 1));
      }
      for (let i = 0; i < 4; i++) items.push(S(0.05, -0.07 + i * 0.047, 0.155, 0.035 - i * 0.025, 1.1, 0.7, 1));
      break;
    case 'bob':
      cap();
      items = [
        S(0.096, 0, 0.012, -0.035, 1.05, 1.28, 0.76),
        S(0.052, -0.086, -0.02, 0.0, 0.72, 1.65, 0.88), S(0.052, 0.086, -0.02, 0.0, 0.72, 1.65, 0.88),
      ];
      fringe(5, 0.124, 0.078, 0.04, 0.02, 0.03);
      break;
    case 'long_straight':
      cap();
      items = [
        C(CAP(0.092, 0.22), 0, -0.075, -0.056, 1.05, 1, 0.62),
        C(CAP(0.028, 0.17), -0.088, -0.035, 0.0, 1, 1, 1, 0, 0, 0.08), C(CAP(0.028, 0.17), 0.088, -0.035, 0.0, 1, 1, 1, 0, 0, -0.08),
      ];
      fringe(5, 0.124, 0.078, 0.04, 0.02, 0.03);
      break;
    case 'tied':
      cap();
      items = [
        S(0.048, 0, 0.088, -0.105, 1, 1.05, 1),
        C(CAP(0.034, 0.17), 0, -0.045, -0.128, 1, 1, 1, 0.32, 0, 0),
        C(TOR(0.034, 0.01, 6, 12), 0, 0.088, -0.105, 1, 1, 1, Math.PI / 2, 0, 0),
        S(0.094, 0, 0.04, -0.036, 0.94, 1.0, 0.72),
      ];
      fringe(4, 0.122, 0.08, 0.038, 0.017, 0.03);
      break;
    case 'bun':
      cap();
      items = [
        S(0.054, 0, 0.15, -0.05), S(0.04, 0, 0.135, -0.05, 1, 0.7, 1),
        S(0.094, 0, 0.04, -0.036, 0.94, 1.0, 0.72),
      ];
      fringe(4, 0.122, 0.08, 0.038, 0.016, 0.03);
      break;
    case 'twin_tails':
      cap();
      items = [
        C(CAP(0.034, 0.19), -0.115, -0.055, -0.02, 1, 1, 1, 0, 0, 0.2), C(CAP(0.034, 0.19), 0.115, -0.055, -0.02, 1, 1, 1, 0, 0, -0.2),
        S(0.036, -0.1, 0.062, -0.01), S(0.036, 0.1, 0.062, -0.01),
        S(0.094, 0, 0.04, -0.036, 0.94, 1.0, 0.72),
      ];
      break;
    case 'spiky':
      cap();
      items = [];
      for (let i = 0; i < 7; i++) {
        const a = -0.6 + i * 0.2;
        items.push(C(CONE(0.032, 0.1, 6), Math.sin(a) * 0.07, 0.17 + Math.cos(a * 1.6) * 0.02, -0.06 + i * 0.022, 1, 1, 1, -0.25 + i * 0.08, 0, -a * 0.35));
      }
      items.push(S(0.094, 0, 0.04, -0.036, 0.94, 1.0, 0.72));
      break;
    case 'mohawk':
      cap(0.104, 0, 0.055, -0.008, -0.1, 0.94, 1.0, 0.97);
      items = [];
      for (let i = 0; i < 6; i++) items.push(C(CONE(0.036, 0.11 + (i === 2 || i === 3 ? 0.03 : 0), 6), 0, 0.175, 0.075 - i * 0.036, 1, 1, 1, -0.55 + i * 0.2, 0, 0));
      break;
    case 'wavy_medium':
      cap();
      items = [
        S(0.088, 0, -0.02, -0.05, 1.06, 1.42, 0.72),
        S(0.045, -0.085, -0.095, 0.0, 0.85, 1.4, 0.85), S(0.045, 0.085, -0.095, 0.0, 0.85, 1.4, 0.85),
        S(0.05, -0.06, -0.16, -0.055, 1, 1, 0.9), S(0.05, 0.06, -0.16, -0.055, 1, 1, 0.9),
      ];
      fringe(5, 0.124, 0.078, 0.04, 0.02, 0.03);
      break;
    case 'short_crop':
    default:
      cap();
      items = [S(0.096, 0, 0.035, -0.04, 0.94, 1.0, 0.72)];
      fringe(5);
      break;
  }
  const g = merged('hair_' + style, [...capItems, ...items]);
  hairCache.set(style, g);
  return g;
}

/* ---------- 상의 지오메트리 (캐시) ---------- */
// 목·턱이 몸통에 파묻히지 않도록 가슴 캡슐은 어깨선 아래까지만, 어깨는 좌우 패드로 분리 구성
function torsoBase(r, len, yc, zk, rUp, yUp) {
  return [
    C(CAP(r, len), 0, yc, 0, 1.08, 1, zk),
    S(rUp * 0.8, -0.118, yUp, 0, 1.1, 0.58, 0.95),
    S(rUp * 0.8, 0.118, yUp, 0, 1.1, 0.58, 0.95),
    S(rUp * 0.58, -0.178, yUp - 0.018, 0, 1.0, 0.86, 0.95),
    S(rUp * 0.58, 0.178, yUp - 0.018, 0, 1.0, 0.86, 0.95),
  ];
}
function lapelItems(scale = 1) {
  return [
    B(0.06 * scale, 0.2 * scale, 0.022, -0.058, 0.265, 0.106, 0, 0, 0.26),
    B(0.06 * scale, 0.2 * scale, 0.022, 0.058, 0.265, 0.106, 0, 0, -0.26),
  ];
}
const TOPGEO = () => ({
  tee_main: () => merged('tee_main', torsoBase(0.146, 0.15, 0.115, 0.72, 0.098, 0.278)),
  oversized_main: () => merged('oversized_main', torsoBase(0.160, 0.19, 0.105, 0.78, 0.106, 0.272)),
  slim_main: () => merged('slim_main', torsoBase(0.140, 0.14, 0.12, 0.70, 0.094, 0.278)),
  vest_main: () => merged('vest_main', torsoBase(0.140, 0.13, 0.125, 0.72, 0.094, 0.278)),
  crop_main: () => merged('crop_main', torsoBase(0.142, 0.05, 0.19, 0.74, 0.096, 0.286)),
  blazer_main: () => merged('blazer_main', [...torsoBase(0.148, 0.15, 0.115, 0.72, 0.100, 0.276), ...lapelItems(1), B(0.15, 0.03, 0.03, 0, 0.352, 0.02)]),
  denim_main: () => merged('denim_main', [
    ...torsoBase(0.148, 0.15, 0.115, 0.72, 0.100, 0.276),
    B(0.03, 0.11, 0.02, -0.054, 0.345, 0.095, 0, 0, 0.3), B(0.03, 0.11, 0.02, 0.054, 0.345, 0.095, 0, 0, -0.3),
    B(0.068, 0.058, 0.015, -0.07, 0.225, 0.102), B(0.068, 0.058, 0.015, 0.07, 0.225, 0.102),
  ]),
  biker_main: () => merged('biker_main', [
    ...torsoBase(0.148, 0.15, 0.115, 0.72, 0.100, 0.276),
    B(0.072, 0.24, 0.022, -0.044, 0.235, 0.106, 0, 0, 0.12),
    B(0.048, 0.13, 0.02, 0.06, 0.27, 0.104, 0, 0, -0.2),
    B(0.03, 0.11, 0.02, 0.054, 0.345, 0.095, 0, 0, -0.3), B(0.03, 0.11, 0.02, -0.054, 0.345, 0.095, 0, 0, 0.3),
  ]),
  polo_main: () => merged('polo_main', [
    ...torsoBase(0.146, 0.15, 0.115, 0.72, 0.098, 0.278),
    B(0.03, 0.11, 0.02, -0.052, 0.345, 0.095, 0, 0, 0.34), B(0.03, 0.11, 0.02, 0.052, 0.345, 0.095, 0, 0, -0.34),
    B(0.03, 0.11, 0.014, 0, 0.295, 0.104),
  ]),
  trench_main: () => merged('trench_main', [...torsoBase(0.156, 0.17, 0.11, 0.78, 0.104, 0.274), ...lapelItems(1.1), C(CYL(0.164, 0.222, 0.46, 16), 0, -0.18, 0, 1, 1, 0.80)]),
  longcoat_main: () => merged('longcoat_main', [...torsoBase(0.156, 0.17, 0.11, 0.78, 0.104, 0.274), ...lapelItems(1.05), C(CYL(0.164, 0.228, 0.48, 16), 0, -0.19, 0, 1, 1, 0.80)]),
});
let topGeoApi = null;
const tg = () => (topGeoApi || (topGeoApi = TOPGEO()));

const DETAIL_GEO = () => ({
  collar_ring: () => merged('collar_ring', [C(TOR(0.060, 0.014, 8, 16), 0, 0.315, 0.008, 1, 1, 1, Math.PI / 2, 0, 0)]),
  shirtV: () => merged('shirtV', [C(CONE(0.08, 0.19, 3), 0, 0.255, 0.097, 1, 1, 0.25, Math.PI, Math.PI / 3, 0)]),
  tie: () => merged('tie', [B(0.035, 0.175, 0.012, 0, 0.23, 0.111), B(0.05, 0.045, 0.02, 0, 0.328, 0.108)]),
  bowtie: () => merged('bowtie', [
    B(0.06, 0.035, 0.02, -0.038, 0.325, 0.113, 0, 0, 0.3), B(0.06, 0.035, 0.02, 0.038, 0.325, 0.113, 0, 0, -0.3), B(0.025, 0.032, 0.025, 0, 0.325, 0.116),
  ]),
  zip: () => merged('zip', [B(0.016, 0.27, 0.012, 0, 0.19, 0.111), B(0.02, 0.05, 0.018, 0, 0.315, 0.117)]),
  pockets: () => merged('pockets', [
    B(0.085, 0.02, 0.016, -0.093, 0.055, 0.104, 0, 0, 0.15), B(0.085, 0.02, 0.016, 0.093, 0.055, 0.104, 0, 0, -0.15),
  ]),
  buttons3: () => merged('buttons3', [
    S(0.012, 0, 0.10, 0.112), S(0.012, 0, 0.185, 0.112), S(0.012, 0, 0.27, 0.110),
  ]),
  hem_band: () => merged('hem_band', [C(CYL(0.16, 0.155, 0.055, 18), 0, 0.02, 0, 1, 1, 0.74)]),
  hood: () => merged('hood', [
    C(TOR(0.112, 0.046, 10, 20, Math.PI), 0, 0.33, -0.085, 1, 1, 1, Math.PI / 2, 0, Math.PI),
    C(CYL(0.007, 0.007, 0.14, 5), -0.038, 0.27, 0.108, 1, 1, 1, 0, 0, 0.12), C(CYL(0.007, 0.007, 0.14, 5), 0.038, 0.27, 0.108, 1, 1, 1, 0, 0, -0.12),
  ]),
  kangaroo: () => merged('kangaroo', [B(0.21, 0.10, 0.03, 0, 0.075, 0.11)]),
  belt: () => merged('belt', [C(CYL(0.163, 0.163, 0.048, 18), 0, 0.045, 0, 1, 1, 0.78)]),
  buckle: () => merged('buckle', [B(0.05, 0.036, 0.016, 0, 0.045, 0.122)]),
  inner_strip: () => merged('inner_strip', [B(0.08, 0.27, 0.02, 0, 0.215, 0.104)]),
  inner_collar: () => merged('inner_collar', [
    B(0.03, 0.11, 0.02, -0.05, 0.33, 0.094, 0, 0, 0.3), B(0.03, 0.11, 0.02, 0.05, 0.33, 0.094, 0, 0, -0.3),
  ]),
  waist_skin: () => merged('waist_skin', [C(CAP(0.122, 0.09, 10), 0, 0.10, 0, 1.05, 1, 0.68)]),
  stripe_upper: () => prim('stripe_upper', () => new T.BoxGeometry(0.014, 0.26, 0.05)),
  stripe_fore: () => prim('stripe_fore', () => new T.BoxGeometry(0.014, 0.22, 0.042)),
});
let detailGeoApi = null;
const dg = () => (detailGeoApi || (detailGeoApi = DETAIL_GEO()));

/* ---------- 팔·다리·손 지오메트리 ---------- */
const ARM_GEO = {
  longUpper: () => merged('arm_long_upper', [C(CAP(0.054, 0.25), 0, -0.145, 0), S(0.052, 0, 0, 0, 1.05, 0.9, 1.0)]),
  longFore: () => merged('arm_long_fore', [C(CAP(0.048, 0.20), 0, -0.13, 0), S(0.052, 0, 0, 0)]),
  cuff: () => merged('cuff', [C(CYL(0.050, 0.048, 0.035, 12), 0, -0.245, 0)]),
  shortSleeve: () => merged('arm_short_sleeve', [C(CAP(0.058, 0.125), 0, -0.075, 0), S(0.053, 0, 0, 0, 1.05, 0.9, 1.0), C(CYL(0.059, 0.059, 0.022, 12), 0, -0.155, 0)]),
  upperSkin: () => merged('arm_upper_skin', [C(CAP(0.050, 0.25), 0, -0.145, 0)]),
  shoulderSkin: () => merged('arm_shoulder_skin', [S(0.058, 0, 0, 0)]),
  foreSkin: () => merged('arm_fore_skin', [C(CAP(0.043, 0.21), 0, -0.13, 0), S(0.047, 0, 0, 0)]),
  hand: () => merged('hand', [B(0.062, 0.075, 0.035, 0, -0.04, 0), B(0.058, 0.06, 0.028, 0, -0.10, 0.006, 0.12, 0, 0), C(CAP(0.011, 0.035), 0.032, -0.04, 0.018, 1, 1, 1, 0, 0, -0.55)]),
};
const LEG_GEO = {
  longThigh: () => merged('leg_long_thigh', [C(CAP(0.078, 0.36), 0, -0.21, 0)]),
  longShin: () => merged('leg_long_shin', [C(CAP(0.064, 0.34), 0, -0.215, 0), S(0.071, 0, 0, 0), C(CYL(0.066, 0.062, 0.05, 12), 0, -0.40, 0)]),
  thighSkin: () => merged('leg_thigh_skin', [C(CAP(0.062, 0.36), 0, -0.21, 0)]),
  shinSkin: () => merged('leg_shin_skin', [C(CAP(0.052, 0.34), 0, -0.215, 0), S(0.060, 0, 0, 0)]),
  shorts: () => merged('shorts', [C(CAP(0.084, 0.16), 0, -0.10, 0), C(CYL(0.087, 0.087, 0.03, 12), 0, -0.20, 0)]),
  cargoPocket: () => merged('cargo_pocket', [B(0.045, 0.12, 0.09, 0, 0, 0)]),
  skirtMini: () => merged('skirt_mini', [C(CYL(0.168, 0.235, 0.33, 20), 0, -0.065, 0, 1, 1, 0.82), C(CYL(0.236, 0.24, 0.03, 20), 0, -0.22, 0, 1, 1, 0.82)]),
  skirtLong: () => merged('skirt_long', [C(CYL(0.168, 0.29, 0.60, 22), 0, -0.20, 0, 1, 1, 0.85), C(CYL(0.292, 0.296, 0.035, 22), 0, -0.49, 0, 1, 1, 0.85)]),
};

/* ---------- 신발 지오메트리 (ankle 로컬: 발바닥 = y -0.11) ---------- */
const shoeGeoCache = new Map();
function shoeGeos(style) {
  if (shoeGeoCache.has(style)) return shoeGeoCache.get(style);
  const sneakerUpper = (shift = 0) => [
    B(0.10, 0.075, 0.22, 0, -0.037 + shift, 0.05),
    S(0.052, 0, -0.05 + shift, 0.155, 0.95, 0.7, 1.05),
    S(0.048, 0, -0.03 + shift, -0.05, 0.95, 0.95, 0.7),
    C(CYL(0.042, 0.045, 0.06, 10), 0, 0.015 + shift, -0.01),
  ];
  let main = [], sole = [], skin = null;
  if (style === 'hightop_sneakers') {
    main = [...sneakerUpper(), B(0.055, 0.02, 0.05, 0, 0.005, 0.075), C(CYL(0.046, 0.05, 0.14, 10), 0, 0.075, -0.005)];
    sole = [B(0.11, 0.035, 0.275, 0, -0.0925, 0.055)];
  } else if (style === 'running_shoes') {
    main = [...sneakerUpper(0.012), B(0.088, 0.03, 0.13, 0, 0.0, 0.085), S(0.04, 0, -0.028, 0.135, 1.05, 0.65, 1.1)];
    sole = [B(0.112, 0.046, 0.28, 0, -0.087, 0.055), S(0.05, 0, -0.075, 0.18, 1.05, 0.45, 0.8)];
  } else if (style === 'canvas_sneakers') {
    main = [...sneakerUpper(), B(0.052, 0.016, 0.045, 0, 0.004, 0.076)];
    sole = [B(0.108, 0.032, 0.27, 0, -0.094, 0.055)];
  } else if (style === 'slip_on') {
    main = [
      B(0.098, 0.07, 0.21, 0, -0.04, 0.05), S(0.05, 0, -0.052, 0.15, 0.95, 0.68, 1.02),
      S(0.046, 0, -0.034, -0.045, 0.95, 0.9, 0.72), C(CYL(0.04, 0.044, 0.045, 10), 0, 0.005, -0.01),
      B(0.085, 0.012, 0.05, 0, -0.002, 0.075),
    ];
    sole = [B(0.106, 0.034, 0.265, 0, -0.093, 0.055)];
  } else if (style === 'chelsea_boots') {
    main = [
      B(0.098, 0.09, 0.235, 0, -0.035, 0.05), S(0.052, 0, -0.05, 0.16, 0.95, 0.72, 1.05),
      S(0.048, 0, -0.03, -0.045, 0.95, 0.95, 0.72), C(CYL(0.05, 0.055, 0.15, 12), 0, 0.07, -0.005),
      B(0.012, 0.12, 0.008, 0.052, 0.06, 0.0), B(0.012, 0.12, 0.008, -0.052, 0.06, 0.0),
    ];
    sole = [B(0.102, 0.022, 0.27, 0, -0.099, 0.055), B(0.088, 0.028, 0.08, 0, -0.096, -0.05)];
  } else if (style === 'dress_shoes') {
    main = [
      B(0.095, 0.055, 0.22, 0, -0.05, 0.05), S(0.05, 0, -0.062, 0.15, 0.95, 0.62, 1.1),
      S(0.045, 0, -0.045, -0.045, 0.95, 0.8, 0.68), C(CYL(0.04, 0.043, 0.04, 10), 0, -0.015, -0.01),
      B(0.08, 0.012, 0.03, 0, 0.0, 0.075),
    ];
    sole = [B(0.10, 0.02, 0.26, 0, -0.10, 0.055), B(0.082, 0.03, 0.075, 0, -0.095, -0.045)];
  } else if (style === 'sandals') {
    main = [
      B(0.102, 0.018, 0.045, 0, -0.056, 0.115), B(0.10, 0.018, 0.04, 0, -0.058, 0.06),
      B(0.095, 0.018, 0.03, 0, -0.072, -0.03), B(0.02, 0.05, 0.02, 0.047, -0.075, -0.005), B(0.02, 0.05, 0.02, -0.047, -0.075, -0.005),
    ];
    sole = [B(0.105, 0.028, 0.26, 0, -0.096, 0.05)];
    skin = merged('foot_skin', [B(0.092, 0.05, 0.21, 0, -0.066, 0.05), S(0.04, 0, -0.07, 0.155, 1.05, 0.6, 0.9)]);
  } else {
    main = [...sneakerUpper()]; sole = [B(0.11, 0.035, 0.275, 0, -0.0925, 0.055)];
  }
  const out = { main: merged('shoe_' + style + '_main', main), sole: merged('shoe_' + style + '_sole', sole), skin };
  shoeGeoCache.set(style, out);
  return out;
}

/* ---------- 액세서리 지오메트리 ---------- */
const ACC_GEO = {
  wayfarerFrame: () => merged('acc_wf_frame', [
    B(0.055, 0.042, 0.008, -0.04, 0.052, 0.108), B(0.055, 0.042, 0.008, 0.04, 0.052, 0.108),
    B(0.024, 0.012, 0.008, 0, 0.06, 0.108),
    B(0.008, 0.01, 0.11, -0.099, 0.056, 0.055), B(0.008, 0.01, 0.11, 0.099, 0.056, 0.055),
  ]),
  wayfarerLens: () => merged('acc_wf_lens', [B(0.045, 0.03, 0.004, -0.04, 0.052, 0.1085), B(0.045, 0.03, 0.004, 0.04, 0.052, 0.1085)]),
  aviatorFrame: () => merged('acc_av_frame', [
    B(0.075, 0.006, 0.006, -0.04, 0.078, 0.108), B(0.075, 0.006, 0.006, 0.04, 0.078, 0.108),
    B(0.02, 0.008, 0.006, 0, 0.062, 0.108),
    B(0.006, 0.008, 0.11, -0.099, 0.06, 0.055), B(0.006, 0.008, 0.11, 0.099, 0.06, 0.055),
  ]),
  aviatorLens: () => merged('acc_av_lens', [S(0.03, -0.04, 0.052, 0.108, 1.0, 0.9, 0.12), S(0.03, 0.04, 0.052, 0.108, 1.0, 0.9, 0.12)]),
  roundFrame: () => merged('acc_rd_frame', [
    C(TOR(0.026, 0.005, 6, 14), -0.04, 0.052, 0.108), C(TOR(0.026, 0.005, 6, 14), 0.04, 0.052, 0.108),
    B(0.03, 0.007, 0.006, 0, 0.06, 0.108),
    B(0.006, 0.007, 0.11, -0.099, 0.056, 0.055), B(0.006, 0.007, 0.11, 0.099, 0.056, 0.055),
  ]),
  roundLens: () => merged('acc_rd_lens', [S(0.024, -0.04, 0.052, 0.108, 1, 1, 0.08), S(0.024, 0.04, 0.052, 0.108, 1, 1, 0.08)]),
  glassesFrame: () => merged('acc_gl_frame', [
    B(0.05, 0.006, 0.006, -0.04, 0.07, 0.108), B(0.05, 0.006, 0.006, 0.04, 0.07, 0.108),
    B(0.05, 0.006, 0.006, -0.04, 0.035, 0.108), B(0.05, 0.006, 0.006, 0.04, 0.035, 0.108),
    B(0.006, 0.04, 0.006, -0.066, 0.052, 0.108), B(0.006, 0.04, 0.006, 0.066, 0.052, 0.108),
    B(0.016, 0.006, 0.006, 0, 0.058, 0.108),
    B(0.005, 0.006, 0.11, -0.099, 0.056, 0.055), B(0.005, 0.006, 0.11, 0.099, 0.056, 0.055),
  ]),
  glassesLens: () => merged('acc_gl_lens', [B(0.044, 0.03, 0.003, -0.04, 0.052, 0.108), B(0.044, 0.03, 0.003, 0.04, 0.052, 0.108)]),
  cap: () => merged('acc_cap', [
    C(prim('hat_dome', () => new T.SphereGeometry(1, 18, 10, 0, TAU, 0, Math.PI * 0.5)), 0, 0.078, -0.004, 0.118, 0.108, 0.12),
    S(0.072, 0, 0.088, 0.152, 1.18, 0.16, 1.08),
    S(0.015, 0, 0.188, -0.004),
  ]),
  beanie: () => merged('acc_beanie', [
    C(prim('hat_dome', () => new T.SphereGeometry(1, 18, 10, 0, TAU, 0, Math.PI * 0.5)), 0, 0.062, -0.004, 0.118, 0.12, 0.12),
    C(CYL(0.112, 0.115, 0.06, 16), 0, 0.072, -0.004),
  ]),
  bucketHat: () => merged('acc_bucket', [
    C(CYL(0.095, 0.118, 0.10, 16), 0, 0.135, -0.004), C(CYL(0.12, 0.18, 0.02, 18), 0, 0.088, -0.004),
  ]),
  headphones: () => merged('acc_headphones', [
    C(TOR(0.112, 0.014, 8, 18, Math.PI), 0, 0.058, 0),
    S(0.046, -0.108, 0.032, 0, 0.62, 1.0, 1.0), S(0.046, 0.108, 0.032, 0, 0.62, 1.0, 1.0),
  ]),
  chain: () => merged('acc_chain', [
    C(TOR(0.078, 0.009, 6, 18), 0, 0.315, 0.055, 1, 1, 1, 1.22, 0, 0),
    B(0.024, 0.032, 0.008, 0, 0.245, 0.115),
  ]),
  scarf: () => merged('acc_scarf', [
    C(TOR(0.08, 0.032, 8, 18), 0, 0.315, 0.005, 1, 1, 1, Math.PI / 2, 0, 0),
    B(0.07, 0.22, 0.03, 0.06, 0.20, 0.108),
  ]),
  crossbodyStrap: () => merged('acc_cb_strap', [B(0.028, 0.58, 0.02, 0, 0.165, 0.115, 0, 0, 0.62), B(0.028, 0.58, 0.02, 0, 0.165, -0.10, 0, 0, -0.62)]),
  crossbodyBag: () => merged('acc_cb_bag', [B(0.09, 0.19, 0.25, -0.185, -0.055, 0.02), B(0.096, 0.07, 0.26, -0.185, 0.018, 0.02)]),
  backpack: () => merged('acc_backpack', [
    B(0.26, 0.33, 0.15, 0, 0.17, -0.195), B(0.19, 0.09, 0.05, 0, 0.28, -0.275),
    B(0.04, 0.29, 0.02, -0.10, 0.22, 0.106), B(0.04, 0.29, 0.02, 0.10, 0.22, 0.106),
  ]),
  watch: () => merged('acc_watch', [C(CYL(0.049, 0.049, 0.026, 12), 0, -0.245, 0), B(0.03, 0.034, 0.012, 0, -0.245, 0.05)]),
  phoneBody: () => merged('acc_phone_body', [B(0.07, 0.145, 0.012, 0, -0.085, 0.032, -0.3, 0, 0)]),
  phoneScreen: () => merged('acc_phone_screen', [B(0.06, 0.125, 0.004, 0, -0.082, 0.042, -0.3, 0, 0)]),
  shoppingBag: () => merged('acc_shopping_bag', [
    B(0.11, 0.26, 0.24, 0, -0.26, 0.0),
    C(TOR(0.045, 0.006, 5, 12, Math.PI), 0, -0.13, 0.0),
  ]),
};

/* ---------- 공유 그림자 ---------- */
let shadowGeoShared = null, shadowMatShared = null;
function shadowParts() {
  if (!shadowGeoShared) {
    shadowGeoShared = new T.CircleGeometry(0.46, 20);
    shadowMatShared = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false });
  }
  return { geo: shadowGeoShared, mat: shadowMatShared };
}

/* =====================================================================
   아바타 생성
   ===================================================================== */
export function createAvatar(opts = {}) {
  const root = new T.Group(); root.name = 'avatar';
  const model = new T.Group(); root.add(model);
  const sp = shadowParts();
  const shadow = new T.Mesh(sp.geo, sp.mat);
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.025; root.add(shadow);

  /* ---------- 골격 ---------- */
  const hips = new T.Group(); hips.position.y = 0.98; model.add(hips);
  const spine = new T.Group(); spine.position.y = 0.06; hips.add(spine);
  const chest = new T.Group(); chest.position.y = 0.24; spine.add(chest);
  const neck = new T.Group(); neck.position.y = 0.04; chest.add(neck);
  const head = new T.Group(); head.position.set(0, 0.085, 0.005); neck.add(head);
  const shoulderL = new T.Group(); shoulderL.position.set(-0.205, 0.105, 0); chest.add(shoulderL);
  const shoulderR = new T.Group(); shoulderR.position.set(0.205, 0.105, 0); chest.add(shoulderR);
  const elbowL = new T.Group(); elbowL.position.y = -0.29; shoulderL.add(elbowL);
  const elbowR = new T.Group(); elbowR.position.y = -0.29; shoulderR.add(elbowR);
  const wristL = new T.Group(); wristL.position.y = -0.26; elbowL.add(wristL);
  const wristR = new T.Group(); wristR.position.y = -0.26; elbowR.add(wristR);
  const hipL = new T.Group(); hipL.position.set(-0.092, -0.02, 0); hips.add(hipL);
  const hipR = new T.Group(); hipR.position.set(0.092, -0.02, 0); hips.add(hipR);
  const kneeL = new T.Group(); kneeL.position.y = -0.42; hipL.add(kneeL);
  const kneeR = new T.Group(); kneeR.position.y = -0.42; hipR.add(kneeR);
  const ankleL = new T.Group(); ankleL.position.y = -0.43; kneeL.add(ankleL);
  const ankleR = new T.Group(); ankleR.position.y = -0.43; kneeR.add(ankleR);

  const anchors = {
    hips: new T.Group(), spine: new T.Group(), chest: new T.Group(), head: new T.Group(), neck: new T.Group(),
    shoulderL: new T.Group(), shoulderR: new T.Group(), elbowL: new T.Group(), elbowR: new T.Group(),
    wristL: new T.Group(), wristR: new T.Group(),
    hipL: new T.Group(), hipR: new T.Group(), kneeL: new T.Group(), kneeR: new T.Group(), ankleL: new T.Group(), ankleR: new T.Group(),
  };
  hips.add(anchors.hips); spine.add(anchors.spine); chest.add(anchors.chest); head.add(anchors.head); neck.add(anchors.neck);
  shoulderL.add(anchors.shoulderL); shoulderR.add(anchors.shoulderR);
  elbowL.add(anchors.elbowL); elbowR.add(anchors.elbowR); wristL.add(anchors.wristL); wristR.add(anchors.wristR);
  hipL.add(anchors.hipL); hipR.add(anchors.hipR); kneeL.add(anchors.kneeL); kneeR.add(anchors.kneeR);
  ankleL.add(anchors.ankleL); ankleR.add(anchors.ankleR);

  const detailNodes = [];
  let swingK = 1;
  let lastDesc = null;

  function clearAnchors() {
    for (const k in anchors) {
      const a = anchors[k];
      while (a.children.length) a.remove(a.children[0]);
    }
    detailNodes.length = 0;
  }
  function add(anchor, geo, mat, o = {}) {
    const m = new T.Mesh(geo, mat);
    if (o.x !== undefined) m.position.set(o.x, o.y || 0, o.z || 0);
    if (o.rx || o.ry || o.rz) m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    if (o.sx !== undefined || o.sy !== undefined || o.sz !== undefined) m.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    anchor.add(m);
    if (o.detail) detailNodes.push(m);
    return m;
  }

  /* ---------- 의상 적용 ---------- */
  function applyOutfit(desc) {
    lastDesc = desc;
    clearAnchors();
    const f = desc.frame === 'f';
    const heightK = clamp((desc.height || 1.75) / 1.75, 0.88, 1.13);
    const buildW = desc.build === 'slim' ? 0.9 : desc.build === 'sturdy' ? 1.1 : 1.0;
    const frameW = (f ? 0.9 : 1.0) * buildW;
    model.scale.set(frameW, heightK, frameW);
    hips.scale.set(f ? 0.97 : 1, 1, f ? 0.98 : 1);
    chest.scale.set(f ? 0.93 : 1, 1, f ? 0.97 : 1);
    shoulderL.position.x = -0.205 * (f ? 0.9 : 1);
    shoulderR.position.x = 0.205 * (f ? 0.9 : 1);
    hipL.position.x = -0.092 * (f ? 0.97 : 1);
    hipR.position.x = 0.092 * (f ? 0.97 : 1);

    const skin = SKIN_BY_ID[desc.skin] || SKIN_TONES[2];
    const mSkin = skinMat(skin.id), mLip = lipMat(skin.id), mHair = hairMat(desc.hair.color);
    const topDef = TOP_BY_ID[desc.top.id] || TOP_BY_ID.tee;
    const bottomDef = BOTTOM_BY_ID[desc.bottom.id] || BOTTOM_BY_ID.slim_jeans;
    const shoeDef = SHOE_BY_ID[desc.shoes.id] || SHOE_BY_ID.canvas_sneakers;
    const G = tg(), D = dg();

    const mTop = clothMat(desc.top.fabric, desc.top.color);
    const mAccent = clothMat('solid', desc.top.accent ?? 0xffffff);
    const mInner = desc.top.inner != null ? clothMat('solid', desc.top.inner) : clothMat('solid', 0xf2f0ea);
    const mTie = clothMat('solid', desc.top.tieColor ?? 0x1c1d22);
    const mZip = metalMat(0xc9ccd0);
    const mDark = detailMat(0x15171b);

    // 상의 소매 정보 (니트 조끼 등 이너 소매 레이어)
    let armSleeve = desc.top.sleeve, mSleeve = mTop, armExtras = topDef.detail || {};
    if (topDef.innerSleeve) { armSleeve = topDef.innerSleeve; mSleeve = mInner; armExtras = {}; }

    /* ===== 몸통 ===== */
    const topId = topDef.id;
    let mainKey = 'tee_main';
    if (topId === 'suit_blazer' || topId === 'tuxedo' || topId === 'school_uniform') mainKey = 'blazer_main';
    else if (topId === 'oversized_hood') mainKey = 'oversized_main';
    else if (topId === 'denim_jacket') mainKey = 'denim_main';
    else if (topId === 'leather_biker') mainKey = 'biker_main';
    else if (topId === 'polo') mainKey = 'polo_main';
    else if (topId === 'trench_coat') mainKey = 'trench_main';
    else if (topId === 'long_coat') mainKey = 'longcoat_main';
    else if (topId === 'crop_top') mainKey = 'crop_main';
    else if (topId === 'tank_top' || topId === 'knit_vest') mainKey = 'vest_main';
    else if (topId === 'knit_sweater') mainKey = 'oversized_main';
    add(anchors.spine, G[mainKey](), mTop);

    // 이너 V/셔츠/타이
    if (desc.top.inner != null && (topDef.detail?.lapel || topDef.detail?.innerV || topId === 'knit_vest')) {
      if (topId === 'cardigan' || topId === 'knit_vest') add(anchors.spine, D.inner_strip(), mInner);
      else add(anchors.spine, D.shirtV(), mInner);
      if (topId === 'knit_vest') add(anchors.spine, D.inner_collar(), mInner, { detail: true });
    }
    if (desc.top.tie) {
      if (topDef.bowtie) add(anchors.spine, D.bowtie(), mTie);
      else add(anchors.spine, D.tie(), mTie);
    }
    // 디테일
    if (topDef.detail?.hood) add(anchors.spine, D.hood(), mTop);
    if (topDef.detail?.kangaroo) add(anchors.spine, D.kangaroo(), mTop, { detail: true });
    if (topDef.detail?.hem) add(anchors.spine, D.hem_band(), topId === 'knit_sweater' || topId === 'cardigan' ? mTop : mAccent, { detail: topId !== 'oversized_hood' });
    if (topDef.detail?.zip) add(anchors.spine, D.zip(), mZip, { detail: true });
    if (topDef.detail?.pockets) add(anchors.spine, D.pockets(), mZip, { detail: true });
    if (topDef.detail?.buttons) add(anchors.spine, D.buttons3(), mZip, { detail: true });
    if (topDef.detail?.collar && (topId === 'tee' || topId === 'striped_tee' || topId === 'polo' || topId === 'hawaiian_shirt' || topId === 'knit_sweater')) {
      add(anchors.spine, D.collar_ring(), topId === 'tee' || topId === 'striped_tee' ? mAccent : mTop, { detail: true });
    }
    if (topDef.detail?.belt) add(anchors.spine, D.belt(), mAccent, { detail: true });
    if (topDef.detail?.buckle) add(anchors.spine, D.buckle(), mZip, { detail: true });
    if (topId === 'crop_top') add(anchors.spine, D.waist_skin(), mSkin, { detail: true });

    /* ===== 목·머리 ===== */
    add(anchors.chest, neckGeo(), mSkin);
    add(anchors.head, headSkinGeo(), mSkin);
    add(anchors.head, eyesWhiteGeo(), eyeWhiteMat());
    const irisColor = desc.eye || [0x3a2a1e, 0x2a1c14, 0x4a5a6a, 0x3a5a3a][(desc.hair.color + desc.skin.length) % 4];
    add(anchors.head, irisGeo(), irisMat(irisColor), { detail: true });
    add(anchors.head, pupilGeo(), pupilMat(), { detail: true });
    add(anchors.head, browsGeo(), mHair, { detail: true });
    add(anchors.head, lipsGeo(), mLip, { detail: true });
    if (desc.beard) add(anchors.head, beardGeo(), mHair, { detail: true });
    add(anchors.head, hairGeo(desc.hair.style), mHair);

    /* ===== 액세서리: 머리/얼굴 ===== */
    const accBySlot = {};
    for (const a of desc.accessories || []) accBySlot[a.slot] = a;
    const faceAcc = accBySlot.face;
    if (faceAcc) {
      if (faceAcc.id === 'sunglasses_wayfarer') {
        add(anchors.head, ACC_GEO.wayfarerFrame(), detailMat(faceAcc.color), { detail: true });
        add(anchors.head, ACC_GEO.wayfarerLens(), lensMat(0x101418, true), { detail: true });
      } else if (faceAcc.id === 'sunglasses_aviator') {
        add(anchors.head, ACC_GEO.aviatorFrame(), metalMat(faceAcc.color), { detail: true });
        add(anchors.head, ACC_GEO.aviatorLens(), lensMat(faceAcc.lens || 0x1c2a2a, true), { detail: true });
      } else if (faceAcc.id === 'sunglasses_round') {
        add(anchors.head, ACC_GEO.roundFrame(), detailMat(faceAcc.color), { detail: true });
        add(anchors.head, ACC_GEO.roundLens(), lensMat(faceAcc.lens || 0x2a1c3a, true), { detail: true });
      } else if (faceAcc.id === 'glasses') {
        add(anchors.head, ACC_GEO.glassesFrame(), detailMat(faceAcc.color), { detail: true });
        add(anchors.head, ACC_GEO.glassesLens(), lensMat(0xcfe8ff, false), { detail: true });
      }
    }
    const headAcc = accBySlot.head;
    if (headAcc) {
      if (headAcc.id === 'baseball_cap') add(anchors.head, ACC_GEO.cap(), clothMat('solid', headAcc.color), { detail: true });
      else if (headAcc.id === 'beanie') add(anchors.head, ACC_GEO.beanie(), clothMat('knit', headAcc.color), { detail: true });
      else if (headAcc.id === 'bucket_hat') add(anchors.head, ACC_GEO.bucketHat(), clothMat('solid', headAcc.color), { detail: true });
      else if (headAcc.id === 'headphones') add(anchors.head, ACC_GEO.headphones(), detailMat(headAcc.color), { detail: true });
    }

    /* ===== 액세서리: 목/몸통 ===== */
    if (accBySlot.neck) {
      const a = accBySlot.neck;
      if (a.id === 'chain_necklace') add(anchors.spine, ACC_GEO.chain(), metalMat(a.color), { detail: true });
      else if (a.id === 'scarf') add(anchors.spine, ACC_GEO.scarf(), clothMat('knit', a.color), { detail: true });
    }
    if (accBySlot.torso) {
      const a = accBySlot.torso;
      if (a.id === 'crossbody_bag') {
        add(anchors.spine, ACC_GEO.crossbodyStrap(), detailMat(0x15171b), { detail: true });
        add(anchors.spine, ACC_GEO.crossbodyBag(), clothMat('leather', a.color), { detail: true });
      } else if (a.id === 'backpack') {
        add(anchors.spine, ACC_GEO.backpack(), clothMat('solid', a.color), { detail: true });
      }
    }

    /* ===== 팔 ===== */
    function buildArm(side, shA, elA, wrA) {
      if (armSleeve === 'long') {
        add(shA, ARM_GEO.longUpper(), mSleeve);
        add(elA, ARM_GEO.longFore(), mSleeve);
        add(elA, ARM_GEO.cuff(), armExtras.stripeSleeve ? mAccent : mDark, { detail: true });
      } else if (armSleeve === 'short') {
        add(shA, ARM_GEO.upperSkin(), mSkin);
        add(shA, ARM_GEO.shortSleeve(), mSleeve);
        add(elA, ARM_GEO.foreSkin(), mSkin);
      } else {
        add(shA, ARM_GEO.shoulderSkin(), mSkin);
        add(shA, ARM_GEO.upperSkin(), mSkin);
        add(elA, ARM_GEO.foreSkin(), mSkin);
      }
      if (armExtras.stripeSleeve) {
        add(shA, D.stripe_upper(), mAccent, { x: side * 0.057, y: -0.145, z: 0, detail: true });
        add(elA, D.stripe_fore(), mAccent, { x: side * 0.049, y: -0.13, z: 0, detail: true });
      }
      const hand = add(wrA, ARM_GEO.hand(), mSkin);
      hand.scale.x = side;
    }
    buildArm(-1, anchors.shoulderL, anchors.elbowL, anchors.wristL);
    buildArm(1, anchors.shoulderR, anchors.elbowR, anchors.wristR);
    if (accBySlot.wrist) add(anchors.elbowR, ACC_GEO.watch(), metalMat(accBySlot.wrist.color), { detail: true });

    /* ===== 골반·하의 ===== */
    add(anchors.hips, merged('pelvis', [S(0.165, 0, 0.015, 0, 1, 0.72, 0.70)]), clothMat(bottomDef.kind === 'skirt' ? 'solid' : desc.bottom.fabric, desc.bottom.color));
    add(anchors.hips, merged('pelvis_belt', [C(CYL(0.158, 0.162, 0.045, 18), 0, 0.085, 0)]), detailMat(0x15171b), { detail: true });
    add(anchors.hips, merged('pelvis_buckle', [B(0.05, 0.035, 0.015, 0, 0.085, 0.118)]), mZip, { detail: true });
    if (bottomDef.kind === 'skirt') {
      add(anchors.hips, bottomDef.len === 'long' ? LEG_GEO.skirtLong() : LEG_GEO.skirtMini(), clothMat(desc.bottom.fabric, desc.bottom.color));
    }
    const mBottom = clothMat(desc.bottom.fabric, desc.bottom.color);
    const mBottomAccent = clothMat('solid', bottomDef.accent ?? 0xffffff);

    function buildLeg(side, hpA, knA, anA) {
      if (bottomDef.kind === 'pants') {
        add(hpA, LEG_GEO.longThigh(), mBottom);
        add(knA, LEG_GEO.longShin(), mBottom);
        if (bottomDef.detail?.cargo) add(hpA, LEG_GEO.cargoPocket(), mBottom, { x: side * 0.088, y: -0.20, z: 0.01, detail: true });
        if (bottomDef.detail?.stripe) {
          add(hpA, D.stripe_fore(), mBottomAccent, { x: side * 0.08, y: -0.21, z: 0, detail: true });
          add(knA, D.stripe_fore(), mBottomAccent, { x: side * 0.065, y: -0.215, z: 0, detail: true });
        }
      } else if (bottomDef.kind === 'shorts') {
        add(hpA, LEG_GEO.thighSkin(), mSkin);
        add(hpA, LEG_GEO.shorts(), mBottom);
        add(knA, LEG_GEO.shinSkin(), mSkin);
      } else {
        add(hpA, LEG_GEO.thighSkin(), mSkin);
        add(knA, LEG_GEO.shinSkin(), mSkin);
      }
      // 신발
      const sg = shoeGeos(shoeDef.id);
      add(anA, sg.main, shoeMat(shoeDef.id, desc.shoes.color));
      add(anA, sg.sole, soleMat(desc.shoes.sole));
      if (sg.skin) add(anA, sg.skin, mSkin);
    }
    buildLeg(-1, anchors.hipL, anchors.kneeL, anchors.ankleL);
    buildLeg(1, anchors.hipR, anchors.kneeR, anchors.ankleR);

    /* ===== 액세서리: 손 ===== */
    if (accBySlot.hand) {
      const a = accBySlot.hand;
      if (a.id === 'smartphone') {
        add(anchors.wristR, ACC_GEO.phoneBody(), detailMat(a.color), { detail: true });
        add(anchors.wristR, ACC_GEO.phoneScreen(), screenMat(), { detail: true });
      } else if (a.id === 'shopping_bag') {
        add(anchors.wristR, ACC_GEO.shoppingBag(), clothMat('solid', a.color), { detail: true });
      }
    }

    // 보폭 계수 (치마·긴 코트는 다리 스윙을 줄여 클리핑 방지)
    if (bottomDef.kind === 'skirt') swingK = bottomDef.len === 'long' ? 0.34 : 0.72;
    else if (bottomDef.kind === 'shorts') swingK = 0.9;
    else swingK = 1;
    if (topDef.detail?.tail === 'long') swingK = Math.min(swingK, 0.78);
    return desc;
  }

  function setPreset(id) {
    current = id;
    const d = presetOutfit(id);
    applyOutfit(d);
    return AVATAR_PRESETS.find((x) => x.id === id) || AVATAR_PRESETS[0];
  }
  function setOutfit(desc) {
    applyOutfit(desc);
    current = desc.preset || 'custom';
    return desc;
  }
  function setLOD(level) {
    if (level <= 0) { root.visible = false; return; }
    root.visible = true;
    const show = level >= 2;
    for (let i = 0; i < detailNodes.length; i++) detailNodes[i].visible = show;
  }

  /* ---------- 애니메이션 ---------- */
  let t = 0, lean = 0, prevYaw = 0;
  let current = 'vice';

  function update(dt, m = {}) {
    t += dt;
    const moving = !!m.moving, running = !!m.running, onGround = m.onGround !== false;
    const speedK = clamp((m.speed || 0) / 11, 0, 1.3);
    const phase = m.phase || 0;
    const airborne = !onGround;
    let thighAmp = 0, armAmp = 0, kneeAmp = 0, bob = 0;

    if (airborne) {
      const up = clamp((m.vy || 0) / 12, -1, 1);
      hipL.rotation.x = -0.42 - up * 0.12; hipR.rotation.x = -0.12 + up * 0.2;
      kneeL.rotation.x = 0.9; kneeR.rotation.x = 0.45;
      shoulderL.rotation.x = -0.7 - up * 0.3; shoulderR.rotation.x = -0.7 - up * 0.3;
      shoulderL.rotation.z = -0.45; shoulderR.rotation.z = 0.45;
      elbowL.rotation.x = -0.55; elbowR.rotation.x = -0.55;
      hipL.rotation.z = 0; hipR.rotation.z = 0;
      hips.position.y = 0.98;
      spine.rotation.x = 0.08; spine.rotation.z = 0; spine.rotation.y = 0;
      head.rotation.x = -0.06; head.rotation.y = 0; head.rotation.z = 0;
    } else if (moving) {
      const run = running || speedK > 0.75;
      thighAmp = (run ? 0.95 : 0.55) * swingK;
      kneeAmp = (run ? 1.45 : 0.75) * Math.min(1, swingK + 0.1);
      armAmp = run ? 0.95 : 0.48;
      bob = (run ? 0.055 : 0.03) * Math.min(1, swingK + 0.2);
      const sp = Math.sin(phase), cp = Math.cos(phase);
      hipL.rotation.x = -sp * thighAmp;
      hipR.rotation.x = sp * thighAmp;
      kneeL.rotation.x = Math.max(0, Math.sin(phase + 1.0)) * kneeAmp + (run ? 0.12 : 0.04);
      kneeR.rotation.x = Math.max(0, Math.sin(phase + Math.PI + 1.0)) * kneeAmp + (run ? 0.12 : 0.04);
      kneeL.rotation.y = 0; kneeR.rotation.y = 0;
      ankleL.rotation.x = Math.sin(phase + 0.5) * 0.22 - 0.05;
      ankleR.rotation.x = -Math.sin(phase + 0.5) * 0.22 - 0.05;
      hipL.rotation.z = 0; hipR.rotation.z = 0;
      shoulderL.rotation.x = sp * armAmp;
      shoulderR.rotation.x = -sp * armAmp;
      shoulderL.rotation.z = -0.10 - (run ? 0.06 : 0);
      shoulderR.rotation.z = 0.10 + (run ? 0.06 : 0);
      elbowL.rotation.x = -(run ? 0.9 : 0.35) - Math.max(0, sp) * (run ? 0.5 : 0.15);
      elbowR.rotation.x = -(run ? 0.9 : 0.35) - Math.max(0, -sp) * (run ? 0.5 : 0.15);
      elbowL.rotation.z = 0; elbowR.rotation.z = 0;
      hips.position.y = 0.98 + Math.abs(Math.sin(phase)) * bob - 0.01;
      hips.rotation.y = sp * (run ? 0.12 : 0.07);
      hips.rotation.z = cp * 0.035;
      spine.rotation.x = run ? 0.16 : 0.045;
      spine.rotation.y = -sp * (run ? 0.12 : 0.06);
      spine.rotation.z = 0;
      chest.rotation.y = sp * 0.05;
      head.rotation.x = run ? -0.1 : -0.02;
      head.rotation.y = -sp * 0.04;
      head.rotation.z = 0;
    } else {
      const br = Math.sin(t * 1.7) * 0.5 + 0.5;
      const sway = Math.sin(t * 0.7) * 0.5 + 0.5;
      hipL.rotation.x = 0.02; hipR.rotation.x = -0.03;
      hipL.rotation.z = 0.02; hipR.rotation.z = -0.02;
      kneeL.rotation.x = 0.06 + Math.sin(t * 0.8) * 0.012; kneeR.rotation.x = 0.08;
      ankleL.rotation.x = 0; ankleR.rotation.x = 0;
      shoulderL.rotation.x = 0.06 + Math.sin(t * 1.1) * 0.025;
      shoulderR.rotation.x = -0.02 + Math.sin(t * 1.1 + 0.7) * 0.025;
      shoulderL.rotation.z = -0.16 - br * 0.012;
      shoulderR.rotation.z = 0.16 + br * 0.012;
      shoulderL.rotation.y = 0; shoulderR.rotation.y = 0;
      elbowL.rotation.x = -0.24 - Math.sin(t * 1.4) * 0.03;
      elbowR.rotation.x = -0.2 - Math.sin(t * 1.4 + 0.5) * 0.03;
      elbowL.rotation.z = 0; elbowR.rotation.z = 0;
      hips.position.y = 0.98 + Math.sin(t * 1.7) * 0.006;
      hips.rotation.y = Math.sin(t * 0.55) * 0.05;
      hips.rotation.z = (sway - 0.5) * 0.025;
      spine.rotation.x = 0.02 + Math.sin(t * 1.7) * 0.012;
      spine.rotation.y = 0; spine.rotation.z = 0;
      chest.rotation.y = Math.sin(t * 0.8 + 1.0) * 0.03;
      head.rotation.x = Math.sin(t * 0.9) * 0.03 - 0.02;
      head.rotation.y = Math.sin(t * 0.45) * 0.22;
      head.rotation.z = Math.sin(t * 0.6) * 0.03;

      // NPC 대기 자세: 스마트폰 / 수다 / 주변 둘러보기
      if (m.phone) {
        shoulderR.rotation.x = -0.95 + Math.sin(t * 1.2) * 0.035;
        shoulderR.rotation.z = 0.14;
        elbowR.rotation.x = -1.52 + Math.sin(t * 1.5) * 0.03;
        head.rotation.x = 0.34 + Math.sin(t * 1.1) * 0.025;
        head.rotation.y = Math.sin(t * 0.4) * 0.07;
        shoulderL.rotation.x = 0.04; elbowL.rotation.x = -0.32;
      } else if (m.chat) {
        const g = Math.sin(t * 2.3);
        shoulderR.rotation.x = -0.34 + g * 0.16;
        shoulderR.rotation.z = 0.2;
        elbowR.rotation.x = -0.95 + Math.sin(t * 2.3 + 0.5) * 0.32;
        shoulderL.rotation.x = 0.05 + Math.sin(t * 1.7) * 0.05;
        elbowL.rotation.x = -0.35 + Math.sin(t * 1.9 + 1.1) * 0.12;
        head.rotation.x = Math.sin(t * 2.7) * 0.045;
        head.rotation.y = Math.sin(t * 1.3) * 0.12;
      } else if (m.lookAround) {
        head.rotation.y = Math.sin(t * 0.55) * 0.55;
        head.rotation.x = Math.sin(t * 0.7 + 0.4) * 0.05 - 0.02;
        spine.rotation.y = Math.sin(t * 0.55) * 0.1;
      }
    }
    // 가까운 플레이어 응시 (머리만 살짝)
    if (m.headLook !== undefined && m.headLook !== null && !m.phone) {
      head.rotation.y += clamp(m.headLook, -0.8, 0.8) * (moving ? 0.7 : 1);
    }
    // 방향 전환 기울기
    const yaw = m.facingYaw ?? prevYaw;
    const dy = ((yaw - prevYaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
    prevYaw = yaw;
    const targetLean = clamp(-dy / Math.max(dt, 0.001) * 0.06, -0.22, 0.22) * (moving ? 1 : 0.4);
    lean += (targetLean - lean) * Math.min(1, dt * 8);
    model.rotation.z = lean;
    shadow.material.opacity = airborne ? 0.2 : 0.34;
  }

  if (!opts.deferOutfit) setPreset(opts.preset || 'vice');

  return {
    group: root, model, shadow, setPreset, setOutfit, setLOD, update,
    get preset() { return current; },
    get outfit() { return lastDesc; },
    presets: AVATAR_PRESETS,
    parts: { hips, spine, chest, head, neck, shoulderL, shoulderR, elbowL, elbowR, wristL, wristR, hipL, hipR, kneeL, kneeR, ankleL, ankleR },
  };
}

export { randomOutfit, presetOutfit, outfitSummary };

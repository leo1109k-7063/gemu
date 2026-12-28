// 🔫 GTA5 총기 50종 절차적 3D 빌더 — 실루엣·부품 구성(리시버/총열/소염기/핸드가드/개머리판/탄창/조준기/방아쇠/볼트·슬라이드·펌프)
// 재질: 무광 폴리머 · 블루드/브러시드 스틸 · 우드 · 고무 · 황동/크롬 · 스코프 렌즈 · 에너지 코일 발광
// buildWeapon(weaponId) -> { group, parts: { slide, bolt, pump, mag, cylinder, barrelCluster, rocket, trigger, muzzlePoint, ejectPoint, gripLeft, gripRight, ... }, meta }
import * as T from '../landing/vendor/three.module.min.js';
import { WEAPON_BY_ID, WEAPONS, WEAPON_CATEGORIES, CATEGORY_BY_ID } from './weapons-catalog.js?v=20261228human4fix1';

const TAU = Math.PI * 2;

/* =====================================================================
   절차적 텍스처 (우드 결 · 레일 · 그립 체커링)
   ===================================================================== */
const texCache = new Map();
function canvasTex(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  draw(x, w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping;
  texCache.set(key, t);
  return t;
}
function woodTexture(dark) {
  return canvasTex('wood' + (dark ? 'D' : 'L'), 128, 128, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, 0);
    if (dark) { g.addColorStop(0, '#3a2112'); g.addColorStop(.5, '#56321b'); g.addColorStop(1, '#3d2314'); }
    else { g.addColorStop(0, '#6d411f'); g.addColorStop(.5, '#8a5529'); g.addColorStop(1, '#70431f'); }
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    let s = dark ? 771 : 313;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 26; i++) {
      const y0 = rnd() * h;
      x.strokeStyle = rnd() < 0.5 ? 'rgba(25,12,5,0.35)' : 'rgba(210,150,90,0.22)';
      x.lineWidth = 0.8 + rnd() * 1.6;
      x.beginPath();
      for (let k = 0; k <= w; k += 8) {
        const yy = y0 + Math.sin(k * 0.06 + i) * 4 + (rnd() - 0.5) * 2;
        if (k === 0) x.moveTo(k, yy); else x.lineTo(k, yy);
      }
      x.stroke();
    }
  });
}
function railTexture() {
  return canvasTex('rail', 64, 16, (x, w, h) => {
    x.fillStyle = '#111317'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 8) { x.fillStyle = '#2c3037'; x.fillRect(i, 0, 3, h); }
  });
}
function gripTexture() {
  return canvasTex('grip', 64, 64, (x, w, h) => {
    x.fillStyle = '#1c1e23'; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(255,255,255,0.07)';
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const ox = (j % 2) * 4; x.beginPath(); x.arc(4 + i * 8 + ox, 4 + j * 8, 1.6, 0, TAU); x.fill();
    }
  });
}

/* =====================================================================
   재질
   ===================================================================== */
const matCache = new Map();
export function M(name) {
  if (matCache.has(name)) return matCache.get(name);
  let m;
  const std = (o) => new T.MeshStandardMaterial(o);
  switch (name) {
    case 'steel': m = std({ color: 0x3a404b, roughness: 0.36, metalness: 0.88 }); break;
    case 'steelDk': m = std({ color: 0x23272e, roughness: 0.44, metalness: 0.82 }); break;
    case 'steelLt': m = std({ color: 0x9aa3ad, roughness: 0.28, metalness: 0.92 }); break;
    case 'chrome': m = std({ color: 0xdfe4ea, roughness: 0.08, metalness: 1.0 }); break;
    case 'polymer': m = std({ color: 0x262930, roughness: 0.72, metalness: 0.1, map: gripTexture() }); break;
    case 'polymer2': m = std({ color: 0x32363e, roughness: 0.68, metalness: 0.12, map: gripTexture() }); break;
    case 'polyOD': m = std({ color: 0x3c4734, roughness: 0.74, metalness: 0.08, map: gripTexture() }); break;
    case 'polyTan': m = std({ color: 0x9a8760, roughness: 0.72, metalness: 0.08, map: gripTexture() }); break;
    case 'polyBrown': m = std({ color: 0x3f2e20, roughness: 0.74, metalness: 0.08 }); break;
    case 'polyRed': m = std({ color: 0xb3341e, roughness: 0.55, metalness: 0.12 }); break;
    case 'wood': m = std({ map: woodTexture(false), roughness: 0.5, metalness: 0.02 }); break;
    case 'woodDk': m = std({ map: woodTexture(true), roughness: 0.5, metalness: 0.02 }); break;
    case 'rubber': m = std({ color: 0x17181b, roughness: 0.96, metalness: 0.0 }); break;
    case 'brass': m = std({ color: 0xc9a13b, roughness: 0.32, metalness: 0.9 }); break;
    case 'copper': m = std({ color: 0xb87333, roughness: 0.34, metalness: 0.9 }); break;
    case 'gold': m = std({ color: 0xd4b04a, roughness: 0.22, metalness: 0.95 }); break;
    case 'lens': m = std({ color: 0x63b9ea, roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.62, emissive: 0x1d4b6e, emissiveIntensity: 0.5 }); break;
    case 'lensRed': m = std({ color: 0xff6a55, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.7, emissive: 0xa33020, emissiveIntensity: 0.7 }); break;
    case 'glowB': m = std({ color: 0x8be4ff, roughness: 0.25, metalness: 0.2, emissive: 0x2fc1ff, emissiveIntensity: 2.4 }); break;
    case 'glowG': m = std({ color: 0x9cffb8, roughness: 0.25, metalness: 0.2, emissive: 0x2dff70, emissiveIntensity: 2.4 }); break;
    case 'glowR': m = std({ color: 0xffa090, roughness: 0.25, metalness: 0.2, emissive: 0xff3b24, emissiveIntensity: 2.2 }); break;
    case 'glowO': m = std({ color: 0xffc27a, roughness: 0.25, metalness: 0.2, emissive: 0xff7a1a, emissiveIntensity: 2.4 }); break;
    case 'glowY': m = std({ color: 0xffe78a, roughness: 0.25, metalness: 0.2, emissive: 0xffc21a, emissiveIntensity: 2.2 }); break;
    case 'black': m = std({ color: 0x0c0d10, roughness: 0.85, metalness: 0.1 }); break;
    case 'redAccent': m = std({ color: 0xa8261c, roughness: 0.5, metalness: 0.2 }); break;
    case 'yellowAccent': m = std({ color: 0xe2b21f, roughness: 0.45, metalness: 0.2 }); break;
    case 'greenAccent': m = std({ color: 0x456b38, roughness: 0.6, metalness: 0.15 }); break;
    case 'rail': m = std({ map: railTexture(), roughness: 0.5, metalness: 0.7 }); break;
    case 'glassDark': m = std({ color: 0x0c1216, roughness: 0.1, metalness: 0.4 }); break;
    default: m = std({ color: 0x26292e, roughness: 0.6, metalness: 0.3 });
  }
  matCache.set(name, m);
  return m;
}

/* =====================================================================
   지오메트리 헬퍼 (총기 로컬 좌표: 총열 +Z, 위 +Y, 오른쪽 +X, 원점 = 그립/방아쇠 위치)
   ===================================================================== */
const _mat = (m) => (typeof m === 'string' ? M(m) : m);
function mk(parent, geo, m) { const o = new T.Mesh(geo, _mat(m)); parent.add(o); return o; }
function box(p, m, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = mk(p, new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o;
}
function cylZ(p, m, rF, rB, len, x = 0, y = 0, z = 0, seg = 14) {
  const g = new T.CylinderGeometry(rF, rB, len, seg); g.rotateX(Math.PI / 2);
  const o = mk(p, g, m); o.position.set(x, y, z); return o;
}
function cylX(p, m, rF, rB, len, x = 0, y = 0, z = 0, seg = 12) {
  const g = new T.CylinderGeometry(rF, rB, len, seg); g.rotateZ(-Math.PI / 2);
  const o = mk(p, g, m); o.position.set(x, y, z); return o;
}
function cylY(p, m, rT, rB, len, x = 0, y = 0, z = 0, seg = 12) {
  const o = mk(p, new T.CylinderGeometry(rT, rB, len, seg), m); o.position.set(x, y, z); return o;
}
function sph(p, m, r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 12, rings = 8) {
  const o = mk(p, new T.SphereGeometry(r, seg, rings), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o;
}
function coneZ(p, m, r, len, x = 0, y = 0, z = 0, seg = 14) {
  const g = new T.ConeGeometry(r, len, seg); g.rotateX(Math.PI / 2);
  const o = mk(p, g, m); o.position.set(x, y, z); return o;
}
function torusZ(p, m, r, tube, x = 0, y = 0, z = 0, seg = 18) {
  const o = mk(p, new T.TorusGeometry(r, tube, 8, seg), m); o.position.set(x, y, z); return o;
}
function torusX(p, m, r, tube, x = 0, y = 0, z = 0, seg = 16) {
  const o = mk(p, new T.TorusGeometry(r, tube, 8, seg), m); o.position.set(x, y, z); o.rotation.y = Math.PI / 2; return o;
}
function grp(p, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = new T.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, rz); p.add(g); return g;
}

/* =====================================================================
   공용 부품
   ===================================================================== */
function mkRoot() {
  const group = new T.Group(); group.name = 'weapon';
  const parts = {
    slide: null, bolt: null, pump: null, mag: null, cylinder: null, barrelCluster: null,
    rocket: null, trigger: null, muzzlePoint: new T.Object3D(), ejectPoint: new T.Object3D(),
    gripLeft: new T.Object3D(), gripRight: new T.Object3D(), breakAction: null, cell: null, ramrod: null,
    flashAnchor: new T.Object3D(),
  };
  group.add(parts.muzzlePoint, parts.ejectPoint, parts.gripLeft, parts.gripRight, parts.flashAnchor);
  return { group, parts };
}

// 권총형 손잡이 (origin = 윗면 중앙, 아래로 -len, 뒤로 기움)
function grip(p, mat, o = {}) {
  const { x = 0, y = 0, z = 0, len = 0.115, rake = 0.24, w = 0.03, d = 0.048, base = 'steelDk', panel = null } = o;
  const g = grp(p, x, y, z, rake, 0, 0);
  box(g, mat, w, len, d, 0, -len / 2, 0);
  box(g, mat, w * 1.02, len * 0.8, d * 0.34, 0, -len * 0.48, -d * 0.42);        // 백스트랩
  box(g, mat, w * 0.98, 0.006, d * 0.42, 0, -len * 0.25, d * 0.32);              // 손가락 걸이
  box(g, mat, w * 0.98, 0.006, d * 0.42, 0, -len * 0.42, d * 0.31);
  box(g, base, w * 1.08, 0.007, d * 1.08, 0, -len - 0.002, 0);                   // 바닥 플레이트
  if (panel) {
    box(g, panel, w * 1.05, len * 0.62, d * 0.4, 0, -len * 0.5, -0.002);
  }
  return g;
}

function triggerGuard(p, mat, o = {}) {
  const { x = 0, y = 0.0, z = 0.0, len = 0.075, h = 0.048, blade = true } = o;
  box(p, mat, 0.011, 0.006, len, x, y - h, z + len / 2);
  box(p, mat, 0.011, h, 0.006, x, y - h / 2, z + len, -0.22, 0, 0);
  let tg = null;
  if (blade) {
    tg = grp(p, x, y - 0.004, z + len * 0.36);
    box(tg, 'steelDk', 0.006, 0.03, 0.007, 0, -0.014, 0, 0.32, 0, 0);
  }
  return tg;
}

function picatinny(p, z0, len, y, w = 0.021) {
  box(p, 'rail', w, 0.007, len, 0, y + 0.0035, z0 + len / 2);
  return y + 0.007;
}

function addScope(p, o = {}) {
  const { z = 0.05, y = 0.088, len = 0.3, r = 0.021, bell = 1.32, body = 'steelDk', mounts = null } = o;
  const g = grp(p, 0, y, 0);
  cylZ(g, body, r, r, len, 0, 0, z + len / 2, 16);
  // 대물 렌즈
  cylZ(g, body, r * bell, r, len * 0.18, 0, 0, z + len + len * 0.08, 16);
  cylZ(g, 'lens', r * bell * 0.86, r * bell * 0.86, 0.004, 0, 0, z + len + len * 0.172, 16);
  torusZ(g, body, r * bell * 0.9, 0.003, 0, 0, z + len + len * 0.172, 18);
  // 접안부
  cylZ(g, body, r * 1.16, r, len * 0.13, 0, 0, z - len * 0.05, 16);
  cylZ(g, 'lens', r * 0.92, r * 0.92, 0.004, 0, 0, z - len * 0.118, 16);
  torusZ(g, body, r * 1.05, 0.003, 0, 0, z - len * 0.118, 18);
  // 조정 다이얼
  cylY(g, body, r * 0.42, r * 0.42, 0.016, 0, r + 0.006, z + len * 0.48, 10);
  cylX(g, body, r * 0.42, r * 0.42, 0.016, r + 0.006, 0, z + len * 0.48, 10);
  // 마운트 링
  const ms = mounts || [z + len * 0.22, z + len * 0.74];
  for (const mz of ms) {
    torusZ(g, 'steelDk', r * 1.08, 0.004, 0, 0, mz, 18);
    box(g, 'steelDk', 0.016, 0.03, 0.022, 0, -r - 0.008, mz);
  }
  return g;
}

function addRedDot(p, o = {}) {
  const { z = 0.05, y = 0.05, body = 'steelDk' } = o;
  const g = grp(p, 0, y, 0);
  box(g, body, 0.03, 0.012, 0.055, 0, 0, z);
  box(g, body, 0.004, 0.028, 0.04, -0.017, 0.018, z);
  box(g, body, 0.004, 0.028, 0.04, 0.017, 0.018, z);
  box(g, body, 0.038, 0.004, 0.04, 0, 0.032, z);
  box(g, 'lens', 0.028, 0.024, 0.003, 0, 0.018, z + 0.02);
  sph(g, 'glowR', 0.0022, 0, 0.018, z + 0.012, 1, 1, 1, 8, 6);
  return g;
}

function addIronSights(p, o = {}) {
  const { frontZ = 0.4, rearZ = 0.0, y = 0.039, h = 0.016, ears = true } = o;
  box(p, 'steelDk', 0.004, h, 0.008, 0, y + h / 2, frontZ);
  if (ears) { box(p, 'steelDk', 0.003, h * 1.1, 0.008, -0.008, y + h * 0.55, frontZ); box(p, 'steelDk', 0.003, h * 1.1, 0.008, 0.008, y + h * 0.55, frontZ); }
  box(p, 'steelDk', 0.022, h * 0.72, 0.01, 0, y + h * 0.36, rearZ);
  box(p, 'black', 0.007, h * 0.45, 0.012, 0, y + h * 0.72, rearZ);
}

// 탄창 (박스형·곡형)
function makeBoxMag(o = {}) {
  const { w = 0.024, d = 0.05, len = 0.12, mat = 'steelDk', curve = 0, rounds = 0, base = 'steelDk', ribs = true } = o;
  const g = new T.Group();
  if (curve === 0) {
    box(g, mat, w, len, d, 0, -len / 2, 0);
  } else {
    const segs = 3, sl = len / segs;
    for (let i = 0; i < segs; i++) {
      const a = -curve * (i / (segs - 1));
      const zoff = i === 0 ? 0 : (curve * sl * 0.5) * (i + 0.3);
      box(g, mat, w, sl + 0.008, d, 0, -sl * (i + 0.5) + 0.004 * i, zoff, a, 0, 0);
    }
  }
  box(g, base, w * 1.1, 0.008, d * 1.08, 0, -len - 0.002, curve ? curve * len * 0.5 : 0);
  if (ribs) for (let i = 1; i <= 2; i++) box(g, base, w * 1.04, 0.005, d * 0.94, 0, -len * (i / 3), curve ? curve * (len * i / 3) * 0.5 : 0);
  if (rounds) {
    // 탄약 끝단 (황동) 살짝 보이게
    box(g, 'brass', w * 0.62, 0.01, d * 0.86, 0, 0.002, 0);
  }
  return g;
}

// 드럼 탄창
function makeDrumMag(r = 0.075, thick = 0.05, mat = 'steelDk', axis = 'z') {
  const g = new T.Group();
  if (axis === 'z') {
    cylZ(g, mat, r, r, thick, 0, 0, 0, 24);
    cylZ(g, 'steelLt', r * 0.32, r * 0.32, thick + 0.008, 0, 0, 0, 16);
    torusZ(g, 'steelLt', r * 0.86, 0.004, 0, 0, thick / 2, 26);
  } else {
    cylX(g, mat, r, r, thick, 0, 0, 0, 24);
    cylX(g, 'steelLt', r * 0.32, r * 0.32, thick + 0.008, 0, 0, 0, 16);
    torusX(g, 'steelLt', r * 0.86, 0.004, thick / 2, 0, 0, 26);
  }
  return g;
}

function addBipod(p, o = {}) {
  const { x = 0, y = -0.01, z = 0.5, len = 0.2, spread = 0.09, mat = 'steelDk', folded = false } = o;
  const g = grp(p, x, y, z);
  box(g, mat, 0.03, 0.02, 0.03, 0, 0, 0);
  for (const s of [-1, 1]) {
    if (folded) {
      cylZ(g, mat, 0.005, 0.005, len, s * 0.012, -0.012, -len / 2 + 0.02, 8);
    } else {
      const leg = cylY(g, mat, 0.005, 0.004, len, s * spread * 0.5, -len / 2 * 0.88, 0.02, 8);
      leg.rotation.z = s * 0.36; leg.rotation.x = -0.12;
      box(g, 'rubber', 0.016, 0.008, 0.022, s * spread, -len * 0.88, 0.04);
    }
  }
  return g;
}

function addCarryHandle(p, o = {}) {
  const { z = 0.12, y = 0.07, len = 0.12, mat = 'steelDk' } = o;
  const g = grp(p, 0, y, z);
  box(g, mat, 0.016, 0.012, len, 0, 0, 0);
  box(g, mat, 0.012, 0.03, 0.014, 0, -0.018, -len / 2 + 0.02);
  box(g, mat, 0.012, 0.03, 0.014, 0, -0.018, len / 2 - 0.02);
  return g;
}

/* =====================================================================
   권총 빌더 (Pistol 계열 · 리볼버 · 플레어 건 · 스턴 건 · 마크스맨)
   ===================================================================== */
function buildPistol(o = {}) {
  const { group, parts } = mkRoot();
  const slideMat = o.slideMat || 'steelDk';
  const frameMat = o.frameMat || 'polymer';
  const slideLen = o.slideLen ?? 0.2;
  const slideW = o.slideW ?? 0.031;
  const slideH = o.slideH ?? 0.032;
  const boreY = 0.04;
  const slideZ = 0.07; // 슬라이드 중심 z
  const frontZ = slideZ + slideLen / 2;
  const muzzleTip = o.muzzleTip ?? 0.012;

  // ---- 슬라이드 (왕복 이동 부품) ----
  const slide = grp(group, 0, boreY, slideZ);
  parts.slide = slide;
  box(slide, slideMat, slideW, slideH, slideLen, 0, 0, 0);
  box(slide, slideMat, slideW * 0.84, slideH * 0.34, slideLen * 0.98, 0, slideH * 0.42, 0);
  if (o.serrations !== false) for (let i = 0; i < 5; i++) {
    box(slide, 'black', slideW * 1.02, slideH * 0.66, 0.004, 0, -slideH * 0.04, -slideLen / 2 + 0.014 + i * 0.009);
  }
  // 배출구 (오른쪽)
  box(slide, 'black', slideW * 0.5, slideH * 0.3, 0.042, slideW * 0.3, slideH * 0.26, 0.015);
  // 가늠쇠 / 가늠자
  box(slide, 'steelDk', 0.004, 0.008, 0.008, 0, slideH / 2 + 0.004, slideLen / 2 - 0.016);
  box(slide, 'steelDk', 0.02, 0.007, 0.01, 0, slideH / 2 + 0.0035, -slideLen / 2 + 0.02);
  box(slide, 'black', 0.006, 0.004, 0.011, 0, slideH / 2 + 0.006, -slideLen / 2 + 0.02);
  // 슬라이드 전면 총열 구멍
  cylZ(slide, 'black', 0.009, 0.009, 0.004, 0, 0, slideLen / 2 + 0.001, 12);
  // 총열 (크롬/스틸)
  cylZ(slide, o.barrelMat || 'steelLt', o.barrelR ?? 0.0072, o.barrelR ?? 0.0072, muzzleTip + 0.004, 0, 0, slideLen / 2 + muzzleTip / 2, 12);
  cylZ(slide, 'black', (o.barrelR ?? 0.0072) * 0.6, (o.barrelR ?? 0.0072) * 0.6, 0.002, 0, 0, slideLen / 2 + muzzleTip + 0.001, 10);
  if (o.portVents) for (let i = 0; i < 3; i++) box(slide, 'black', slideW * 0.42, 0.004, 0.012, 0, slideH * 0.52, slideLen / 2 - 0.03 - i * 0.022);
  if (o.selector) { box(slide, 'redAccent', 0.004, 0.006, 0.012, slideW / 2 + 0.001, 0.004, -slideLen * 0.28); }

  // ---- 프레임 ----
  const frameZ0 = -0.035, frameLen = frontZ - frameZ0 - 0.01;
  box(group, frameMat, 0.028, 0.026, frameLen, 0, 0.013, frameZ0 + frameLen / 2);
  box(group, frameMat, 0.026, 0.014, 0.062, 0, 0.004, frontZ - 0.045);         // 더스트 커버
  if (o.rail) box(group, 'rail', 0.02, 0.006, 0.05, 0, -0.006, frontZ - 0.045);
  // 트리거 가드 + 방아쇠
  parts.trigger = triggerGuard(group, frameMat, { y: 0.003, z: 0.008, len: 0.075, h: 0.05 });
  // 슬라이드 스톱 / 분해 레버
  box(group, 'steelLt', 0.003, 0.005, 0.034, 0.016, 0.026, 0.02);
  box(group, 'steelLt', 0.003, 0.008, 0.012, -0.016, 0.02, 0.03);
  // 탄창 멈추개
  box(group, 'steelDk', 0.004, 0.008, 0.008, 0.0155, 0.0, -0.002);
  // 해머
  if (o.hammer !== false) box(group, 'steelDk', 0.008, 0.016, 0.01, 0, 0.03, -0.041, -0.35, 0, 0);
  // 권총 손잡이
  const gLen = o.gripLen ?? 0.115;
  grip(group, frameMat, { x: 0, y: 0.004, z: -0.008, len: gLen, rake: o.rake ?? 0.24, w: 0.029, d: 0.047, panel: o.gripPanel });
  if (o.gripWrap) box(group, o.gripWrap, 0.031, gLen * 0.6, 0.03, 0, -gLen * 0.32, -0.024, 0.24, 0, 0);

  // ---- 탄창 (그립 안) ----
  const mag = grp(group, 0, 0.004, -0.008, o.rake ?? 0.24, 0, 0);
  parts.mag = mag;
  box(mag, o.magMat || 'steelDk', 0.021, gLen + (o.magExt || 0) * 0.5, 0.036, 0, -(gLen + (o.magExt || 0)) / 2 + 0.004, 0);
  box(mag, 'steelLt', 0.025, 0.008, 0.042, 0, -gLen - (o.magExt || 0) + 0.008, 0);
  if (o.magExt) { box(mag, o.magMat || 'steelDk', 0.021, o.magExt, 0.036, 0, -gLen - o.magExt / 2, 0); box(mag, 'steelLt', 0.025, 0.008, 0.042, 0, -gLen - o.magExt + 0.004, 0); }
  box(mag, 'brass', 0.018, 0.012, 0.03, 0, 0.002, 0);

  // ---- 조준기 옵션 ----
  if (o.scope) addScope(group, { z: 0.02, y: 0.088, len: 0.17, r: 0.0145, bell: 1.35, mounts: [0.06, 0.15] });
  if (o.redDot) addRedDot(group, { z: 0.06, y: 0.048 });

  parts.muzzlePoint.position.set(0, boreY, frontZ + muzzleTip);
  parts.ejectPoint.position.set(slideW / 2 + 0.01, boreY + 0.01, slideZ + 0.02);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.03, -0.012);
  parts.gripLeft.position.set(0, -0.12, -0.02);

  group.userData.anim = {
    slideTravel: o.slideTravel ?? Math.min(0.045, slideLen * 0.24),
    magDrop: gLen + (o.magExt || 0) + 0.04,
    magRot: -(o.rake ?? 0.24),
    pose: 'pistol',
    muzzleZ: frontZ + muzzleTip,
  };
  return { group, parts };
}

function buildRevolver(o = {}) {
  const { group, parts } = mkRoot();
  const mat = o.mat || 'steel';
  const boreY = 0.022;
  const cylR = o.cylR ?? 0.036, cylLen = o.cylLen ?? 0.062, cylPos = o.cylZ ?? 0.05;
  // 프레임
  box(group, mat, 0.026, 0.034, 0.1, 0, 0.012, 0.02);                 // 중앙 프레임
  box(group, mat, 0.024, 0.014, 0.2, 0, boreY + cylR * 0.62, 0.1);      // 상부 스트랩
  cylZ(group, 'black', 0.011, 0.011, 0.002, 0, boreY, 0.0, 12);
  // 총열 (+ 언더 러그 + 이젝터 로드)
  const bLen = o.barrelLen ?? 0.14, bStart = cylPos + cylLen / 2 + 0.005;
  box(group, mat, 0.022, 0.034, bLen, 0, boreY + 0.004, bStart + bLen / 2); // 슈라우드
  cylZ(group, mat, 0.0105, 0.0105, bLen + 0.01, 0, boreY, bStart + bLen / 2, 14);
  cylZ(group, 'black', 0.006, 0.006, 0.004, 0, boreY, bStart + bLen + 0.006, 10);
  box(group, mat, 0.014, 0.014, bLen * 0.86, 0, boreY - 0.018, bStart + bLen * 0.45); // 언더 러그
  cylZ(group, 'steelLt', 0.004, 0.004, bLen * 0.8, 0, boreY - 0.028, bStart + bLen * 0.42, 8); // 이젝터 로드
  if (o.ribs) for (let i = 0; i < 5; i++) box(group, 'black', 0.023, 0.003, 0.006, 0, boreY + 0.021, bStart + 0.03 + i * 0.026);
  // 가늠쇠·가늠자
  box(group, mat, 0.004, 0.012, 0.01, 0, boreY + cylR * 0.62 + 0.014, bStart + bLen - 0.015);
  box(group, mat, 0.016, 0.01, 0.014, 0, boreY + cylR * 0.62 + 0.014, -0.04);
  box(group, 'black', 0.006, 0.005, 0.015, 0, boreY + cylR * 0.62 + 0.018, -0.04);
  // 해머
  box(group, mat, 0.01, 0.026, 0.012, 0, 0.028, -0.06, -0.5, 0, 0);
  box(group, mat, 0.016, 0.008, 0.01, 0, 0.042, -0.068, -0.2, 0, 0);
  // 방아쇠 가드 / 방아쇠
  parts.trigger = triggerGuard(group, mat, { y: 0.0, z: 0.0, len: 0.075, h: 0.05 });
  // 그립 (우드/고무)
  const gMat = o.gripMat || 'wood';
  const gl = o.gripLen ?? 0.115;
  grip(group, gMat, { x: 0, y: 0.002, z: -0.045, len: gl, rake: o.rake ?? 0.42, w: 0.03, d: 0.044, base: 'brass' });
  // 실린더 (회전·스윙 부품)
  const cyl = grp(group, 0, boreY, cylPos);
  parts.cylinder = cyl;
  cylZ(cyl, mat, cylR, cylR, cylLen, 0, 0, 0, 20);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    cylZ(cyl, 'black', 0.0058, 0.0058, cylLen + 0.002, Math.cos(a) * cylR * 0.62, Math.sin(a) * cylR * 0.62, 0, 10);
  }
  cylZ(cyl, 'brass', 0.007, 0.007, 0.004, 0, 0, 0, 10);
  group.userData.anim = { cylinderR: cylR, cylinderLen: cylLen, pose: 'pistol', muzzleZ: bStart + bLen + 0.008 };
  parts.muzzlePoint.position.set(0, boreY, bStart + bLen + 0.008);
  parts.ejectPoint.position.set(-0.03, boreY, cylPos);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.03, -0.05);
  parts.gripLeft.position.set(0, -0.12, -0.05);
  return { group, parts };
}

function buildStunGun() {
  const { group, parts } = mkRoot();
  // 테이저 본체 — 권총과 다른 전자식 외형
  const body = grp(group, 0, 0.035, 0.03);
  box(body, 'polymer2', 0.034, 0.038, 0.16, 0, 0, 0);
  box(body, 'polyOD', 0.03, 0.012, 0.14, 0, 0.024, 0);
  box(body, 'yellowAccent', 0.036, 0.008, 0.03, 0, 0.018, 0.045);
  // LED 표시창
  box(body, 'black', 0.008, 0.014, 0.05, 0.0175, 0.008, 0.01);
  box(body, 'glowG', 0.002, 0.01, 0.03, 0.019, 0.008, 0.01);
  // 전극 (앞쪽)
  for (const s of [-1, 1]) {
    cylZ(group, 'steelLt', 0.0028, 0.0028, 0.05, s * 0.009, 0.045, 0.135, 8);
    sph(group, 'brass', 0.004, s * 0.009, 0.045, 0.16, 1, 1, 1, 8, 6);
  }
  // 전기 코일 (발광)
  for (let i = 0; i < 3; i++) torusZ(group, 'glowB', 0.012, 0.0022, 0, 0.045, 0.085 + i * 0.012, 12);
  // 조준 노치
  box(group, 'yellowAccent', 0.02, 0.006, 0.008, 0, 0.07, 0.05);
  // 그립 + 셀
  grip(group, 'polymer2', { x: 0, y: 0.02, z: -0.02, len: 0.115, rake: 0.22, w: 0.03, d: 0.044, base: 'yellowAccent' });
  parts.trigger = triggerGuard(group, 'polymer2', { y: 0.02, z: 0.008, len: 0.07, h: 0.042 });
  const cell = grp(group, 0, 0.005, -0.02, 0.22, 0, 0);
  parts.cell = cell;
  box(cell, 'glowY', 0.022, 0.11, 0.032, 0, -0.07, 0);
  box(cell, 'black', 0.024, 0.01, 0.034, 0, -0.128, 0);
  group.userData.anim = { pose: 'pistol', muzzleZ: 0.16, slideTravel: 0, magDrop: 0.13 };
  parts.muzzlePoint.position.set(0, 0.045, 0.165);
  parts.ejectPoint.position.set(0.02, 0.05, 0.06);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.03);
  parts.gripLeft.position.set(0, -0.1, -0.03);
  return { group, parts };
}

function buildFlareGun() {
  const { group, parts } = mkRoot();
  // 짧고 넓은 총열 (브레이크 개방)
  const brk = grp(group, 0, 0.035, 0.05);
  parts.breakAction = brk;
  cylZ(brk, 'polyRed', 0.022, 0.022, 0.16, 0, 0, 0.08, 16);
  cylZ(brk, 'black', 0.017, 0.017, 0.01, 0, 0, 0.157, 14);
  torusZ(brk, 'steelDk', 0.021, 0.003, 0, 0, 0.02, 16);
  torusZ(brk, 'steelDk', 0.02, 0.003, 0, 0, 0.15, 16);
  box(brk, 'steelDk', 0.012, 0.006, 0.03, 0, 0.024, 0.03);
  // 힌지·해머·방아쇠
  box(group, 'steelDk', 0.03, 0.022, 0.03, 0, 0.018, 0.045);
  cylX(group, 'steelDk', 0.007, 0.007, 0.05, 0, 0.026, 0.045, 10);
  box(group, 'steelDk', 0.01, 0.026, 0.012, 0, 0.035, -0.01, -0.4, 0, 0);
  parts.trigger = triggerGuard(group, 'polyRed', { y: 0.005, z: 0.0, len: 0.07, h: 0.046 });
  grip(group, 'polyRed', { x: 0, y: 0.004, z: -0.02, len: 0.11, rake: 0.3, w: 0.031, d: 0.044, base: 'steelDk' });
  group.userData.anim = { pose: 'pistol', muzzleZ: 0.21, magDrop: 0.1 };
  parts.muzzlePoint.position.set(0, 0.035, 0.215);
  parts.ejectPoint.position.set(0, 0.045, 0.09);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.02);
  parts.gripLeft.position.set(0, -0.1, -0.02);
  return { group, parts };
}

function buildMarksmanPistol() {
  const { group, parts } = mkRoot();
  // 브레이크액션 장총열 단발 권총
  const brk = grp(group, 0, 0.048, 0.06);
  parts.breakAction = brk;
  // 총열 (중형)
  cylZ(brk, 'steel', 0.0125, 0.0125, 0.34, 0, 0, 0.17, 16);
  cylZ(brk, 'steelLt', 0.0145, 0.0145, 0.05, 0, 0, 0.33, 16);  // 총구 무게추
  cylZ(brk, 'black', 0.007, 0.007, 0.004, 0, 0, 0.356, 10);
  // 우드 포렌드
  box(brk, 'wood', 0.032, 0.026, 0.16, 0, -0.022, 0.16);
  box(brk, 'wood', 0.036, 0.02, 0.05, 0, -0.02, 0.09);
  // 해머·브레이크 레버
  box(group, 'steel', 0.014, 0.03, 0.03, 0, 0.03, 0.05);
  box(group, 'steelDk', 0.01, 0.03, 0.014, 0, 0.04, -0.01, -0.4, 0, 0);
  box(group, 'steelLt', 0.006, 0.012, 0.03, 0.018, 0.036, 0.04);
  parts.trigger = triggerGuard(group, 'steel', { y: 0.006, z: 0.0, len: 0.07, h: 0.046 });
  // 우드 타겟 그립
  grip(group, 'wood', { x: 0, y: 0.006, z: -0.02, len: 0.12, rake: 0.2, w: 0.03, d: 0.044, base: 'steelDk' });
  // 소형 스코프
  addScope(group, { z: 0.02, y: 0.085, len: 0.2, r: 0.014, bell: 1.3, mounts: [0.07, 0.19] });
  group.userData.anim = { pose: 'pistol', muzzleZ: 0.42, magDrop: 0.1 };
  parts.muzzlePoint.position.set(0, 0.048, 0.425);
  parts.ejectPoint.position.set(0.02, 0.055, 0.09);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.02);
  parts.gripLeft.position.set(0, -0.02, 0.16);
  return { group, parts };
}

/* =====================================================================
   기관단총 빌더
   ===================================================================== */
function buildMicroSMG() {
  const { group, parts } = mkRoot();
  // Uzi 계열 — 사각 리시버 + 그립 내부 탄창
  box(group, 'steelDk', 0.046, 0.06, 0.24, 0, 0.03, 0.04);           // 리시버
  box(group, 'steel', 0.048, 0.012, 0.2, 0, 0.062, 0.04);            // 상부 커버
  box(group, 'steelDk', 0.036, 0.014, 0.06, 0, 0.072, 0.12);         // 상단 블록
  // 총열 + 너트
  cylZ(group, 'steelDk', 0.013, 0.013, 0.1, 0, 0.036, 0.21, 14);
  cylZ(group, 'steelLt', 0.016, 0.016, 0.016, 0, 0.036, 0.175, 14);
  cylZ(group, 'black', 0.008, 0.008, 0.004, 0, 0.036, 0.262, 10);
  // 노리쇠 손잡이 (볼트) — 오른쪽 위
  const bolt = grp(group, 0, 0.07, 0.06);
  parts.bolt = bolt;
  box(bolt, 'steelLt', 0.01, 0.012, 0.016, 0.026, 0, 0);
  box(bolt, 'steelLt', 0.018, 0.01, 0.01, 0.03, -0.002, 0);
  // 가늠쇠·가늠자
  box(group, 'steelDk', 0.005, 0.02, 0.01, 0, 0.086, 0.225);
  box(group, 'steelDk', 0.004, 0.02, 0.01, -0.01, 0.086, 0.225);
  box(group, 'steelDk', 0.004, 0.02, 0.01, 0.01, 0.086, 0.225);
  box(group, 'steelDk', 0.022, 0.016, 0.014, 0, 0.078, -0.06);
  // 접이식 와이어 개머리판
  for (const s of [-1, 1]) box(group, 'steelLt', 0.005, 0.005, 0.18, s * 0.018, 0.03, -0.16, 0.08, 0, 0);
  box(group, 'steelLt', 0.044, 0.014, 0.01, 0, 0.02, -0.25);
  box(group, 'steelLt', 0.02, 0.05, 0.012, 0, 0.048, -0.25);
  // 방아쇠 가드 + 그립
  parts.trigger = triggerGuard(group, 'steelDk', { y: 0.01, z: 0.0, len: 0.06, h: 0.045 });
  grip(group, 'polymer', { x: 0, y: 0.005, z: -0.02, len: 0.115, rake: 0.16, w: 0.034, d: 0.048, base: 'steelDk' });
  // 그립 내부 탄창
  const mag = grp(group, 0, 0.005, -0.02, 0.16, 0, 0);
  parts.mag = mag;
  box(mag, 'steelDk', 0.024, 0.24, 0.036, 0, -0.12, 0);
  box(mag, 'steelLt', 0.028, 0.008, 0.042, 0, -0.24, 0);
  group.userData.anim = { pose: 'pistol', muzzleZ: 0.266, slideTravel: 0, boltTravel: 0.05, magDrop: 0.25 };
  parts.muzzlePoint.position.set(0, 0.036, 0.268);
  parts.ejectPoint.position.set(0.03, 0.06, 0.05);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.02);
  parts.gripLeft.position.set(0, -0.01, 0.14);
  return { group, parts };
}

function buildMP5() {
  const { group, parts } = mkRoot();
  // SMG — MP5 계열
  box(group, 'steelDk', 0.042, 0.056, 0.28, 0, 0.026, 0.04);          // 리시버
  cylZ(group, 'steel', 0.02, 0.02, 0.26, 0, 0.04, 0.05, 14);          // 상부 둥근 커버
  box(group, 'steelDk', 0.03, 0.01, 0.2, 0, 0.062, 0.04);
  // 핸드가드 (폴리머)
  box(group, 'polymer', 0.04, 0.042, 0.19, 0, 0.014, 0.275);
  if (true) for (let i = 0; i < 4; i++) box(group, 'black', 0.042, 0.006, 0.012, 0, 0.0, 0.21 + i * 0.035);
  // 총열 + 소염기
  cylZ(group, 'steelDk', 0.011, 0.011, 0.14, 0, 0.034, 0.42, 14);
  cylZ(group, 'steel', 0.014, 0.012, 0.03, 0, 0.034, 0.5, 14);
  cylZ(group, 'black', 0.007, 0.007, 0.004, 0, 0.034, 0.516, 10);
  // 전방 가늠쇠 링
  torusZ(group, 'steelDk', 0.016, 0.0035, 0, 0.054, 0.47, 16);
  box(group, 'steelDk', 0.004, 0.018, 0.008, 0, 0.046, 0.47);
  // 후방 조준기 드럼
  cylX(group, 'steelDk', 0.012, 0.012, 0.032, 0, 0.082, -0.02, 12);
  // 장전 손잡이 (볼트) — 왼쪽 앞
  const bolt = grp(group, -0.03, 0.05, 0.16);
  parts.bolt = bolt;
  box(bolt, 'steelDk', 0.012, 0.012, 0.04, -0.005, 0, 0);
  cylX(bolt, 'black', 0.006, 0.006, 0.024, -0.016, 0, 0, 8);
  // 곡형 탄창
  const mag = makeBoxMag({ w: 0.024, d: 0.05, len: 0.16, mat: 'steelDk', curve: 0.22, rounds: 0.01 });
  mag.position.set(0, -0.005, 0.115);
  group.add(mag); parts.mag = mag;
  box(group, 'steelDk', 0.03, 0.04, 0.06, 0, -0.005, 0.115);         // 매그웰
  // 그립 + 방아쇠
  parts.trigger = triggerGuard(group, 'polymer', { y: 0.0, z: -0.01, len: 0.07, h: 0.05 });
  grip(group, 'polymer', { x: 0, y: -0.002, z: -0.045, len: 0.115, rake: 0.28, w: 0.032, d: 0.046, base: 'steelDk' });
  // 신축식 개머리판
  cylZ(group, 'steelDk', 0.014, 0.014, 0.12, 0, 0.03, -0.12, 12);
  box(group, 'polymer', 0.038, 0.06, 0.11, 0, 0.022, -0.2);
  box(group, 'rubber', 0.04, 0.07, 0.014, 0, 0.02, -0.258);
  group.userData.anim = { pose: 'long', muzzleZ: 0.52, slideTravel: 0, boltTravel: 0.06, magDrop: 0.19 };
  parts.muzzlePoint.position.set(0, 0.034, 0.522);
  parts.ejectPoint.position.set(0.024, 0.045, 0.06);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.03, -0.045);
  parts.gripLeft.position.set(0, -0.005, 0.28);
  return { group, parts };
}

function buildP90() {
  const { group, parts } = mkRoot();
  // 어설트 SMG — P90 (불펍 + 상부 수평 탄창)
  // 바디 셸 (둥근 사각)
  box(group, 'polymer2', 0.05, 0.062, 0.4, 0, 0.022, 0.04);
  box(group, 'polymer2', 0.044, 0.028, 0.36, 0, 0.06, 0.04);
  box(group, 'polymer', 0.052, 0.03, 0.09, 0, 0.02, -0.17);          // 후면 버트
  // 그립 구멍 (썸홀) — 프레임 형태
  box(group, 'polymer2', 0.05, 0.012, 0.16, 0, -0.028, 0.1);
  box(group, 'polymer2', 0.05, 0.06, 0.03, 0, 0.02, 0.02);
  // 상부 수평 탄창 (반투명 스모크)
  box(group, 'polymer', 0.036, 0.03, 0.16, 0, 0.088, 0.03);
  box(group, 'black', 0.03, 0.008, 0.15, 0, 0.102, 0.03);
  // 총열 + 대형 소염기
  cylZ(group, 'steelDk', 0.013, 0.013, 0.1, 0, 0.03, 0.28, 14);
  box(group, 'steelDk', 0.036, 0.034, 0.035, 0, 0.034, 0.325);
  cylZ(group, 'black', 0.008, 0.008, 0.004, 0, 0.034, 0.345, 10);
  // 내장 레드닷
  addRedDot(group, { z: 0.07, y: 0.1 });
  box(group, 'polymer2', 0.02, 0.01, 0.12, 0, 0.102, 0.0);
  // 방아쇠 + 가드
  parts.trigger = triggerGuard(group, 'polymer', { y: -0.022, z: 0.075, len: 0.055, h: 0.045, blade: true });
  // 탄창 (상부 → 교체 애니메이션용)
  const mag = grp(group, 0, 0.09, 0.03);
  parts.mag = mag;
  box(mag, 'polymer', 0.034, 0.026, 0.15, 0, 0, 0);
  box(mag, 'brass', 0.02, 0.008, 0.1, 0, -0.012, 0);
  // 볼트
  const bolt = grp(group, -0.028, 0.03, 0.12);
  parts.bolt = bolt;
  box(bolt, 'steelDk', 0.01, 0.01, 0.03, 0, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: 0.348, slideTravel: 0, boltTravel: 0.04, magDrop: 0.1, magTop: true };
  parts.muzzlePoint.position.set(0, 0.034, 0.35);
  parts.ejectPoint.position.set(0, -0.02, 0.12);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.03, 0.07);
  parts.gripLeft.position.set(0, -0.02, 0.17);
  return { group, parts };
}

function buildMP7() {
  const { group, parts } = mkRoot();
  // 컴뱃 PDW — MP7 계열
  box(group, 'polymer2', 0.04, 0.06, 0.24, 0, 0.03, 0.05);
  box(group, 'polymer', 0.036, 0.02, 0.2, 0, 0.062, 0.05);
  box(group, 'rail', 0.02, 0.008, 0.24, 0, 0.074, 0.05);
  // 총열
  cylZ(group, 'steelDk', 0.01, 0.01, 0.08, 0, 0.036, 0.21, 12);
  cylZ(group, 'steel', 0.013, 0.011, 0.02, 0, 0.036, 0.255, 12);
  // 전방 접이식 그립 (펼침)
  box(group, 'polymer', 0.02, 0.07, 0.025, 0, -0.045, 0.2, 0.25, 0, 0);
  box(group, 'polymer', 0.022, 0.022, 0.02, 0, -0.085, 0.212, 0.25, 0, 0);
  // 레드닷
  addRedDot(group, { z: 0.07, y: 0.08 });
  // 신축식 개머리판
  for (const s of [-1, 1]) cylZ(group, 'steelLt', 0.006, 0.006, 0.16, s * 0.015, 0.034, -0.14, 8);
  box(group, 'polymer', 0.042, 0.065, 0.04, 0, 0.026, -0.225);
  box(group, 'rubber', 0.044, 0.075, 0.014, 0, 0.024, -0.252);
  // 그립 + 탄창 (그립 내)
  parts.trigger = triggerGuard(group, 'polymer', { y: 0.0, z: -0.005, len: 0.065, h: 0.046 });
  grip(group, 'polymer', { x: 0, y: 0.0, z: -0.02, len: 0.1, rake: 0.24, w: 0.032, d: 0.046, base: 'polymer2' });
  const mag = grp(group, 0, 0.0, -0.02, 0.24, 0, 0);
  parts.mag = mag;
  box(mag, 'steelDk', 0.022, 0.2, 0.036, 0, -0.1, 0);
  box(mag, 'steelLt', 0.026, 0.008, 0.04, 0, -0.2, 0);
  // 볼트 손잡이
  const bolt = grp(group, -0.025, 0.05, 0.08);
  parts.bolt = bolt;
  box(bolt, 'steelDk', 0.01, 0.01, 0.035, 0, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: 0.268, boltTravel: 0.035, magDrop: 0.22 };
  parts.muzzlePoint.position.set(0, 0.036, 0.27);
  parts.ejectPoint.position.set(0.022, 0.045, 0.08);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.02);
  parts.gripLeft.position.set(0, -0.05, 0.2);
  return { group, parts };
}

function buildMachinePistol() {
  // 머신 피스톨 — 자동 권총 (Glock 18C 계열) : 권총 + 연장 탄창 + 보상기
  const built = buildPistol({
    slideLen: 0.2, slideMat: 'steelDk', frameMat: 'polymer', slideTravel: 0.04, magExt: 0.09,
    portVents: true, selector: true, rail: true, hammer: false, railMat: 'rail',
  });
  return built;
}

function buildMiniSMG() {
  const { group, parts } = mkRoot();
  // 미니 SMG — Škorpion 계열
  box(group, 'steelDk', 0.042, 0.05, 0.2, 0, 0.03, 0.02);
  box(group, 'steel', 0.044, 0.01, 0.18, 0, 0.058, 0.02);
  // 총열 + 보상기
  cylZ(group, 'steelDk', 0.011, 0.011, 0.07, 0, 0.038, 0.155, 12);
  cylZ(group, 'steel', 0.013, 0.011, 0.016, 0, 0.038, 0.193, 12);
  cylZ(group, 'black', 0.006, 0.006, 0.004, 0, 0.038, 0.203, 8);
  // 긴 탄창 (방아쇠 앞, 살짝 기움)
  const mag = makeBoxMag({ w: 0.022, d: 0.042, len: 0.16, mat: 'steelDk', curve: 0.1 });
  mag.position.set(0, -0.005, 0.085); mag.rotation.x = 0.08;
  group.add(mag); parts.mag = mag;
  box(group, 'steelDk', 0.03, 0.03, 0.05, 0, -0.01, 0.085);
  // 접이식 와이어 개머리판
  for (const s of [-1, 1]) box(group, 'steelLt', 0.004, 0.004, 0.17, s * 0.016, 0.042, -0.155, 0.06, 0, 0);
  box(group, 'steelLt', 0.036, 0.06, 0.01, 0, 0.028, -0.24);
  // 방아쇠·그립
  parts.trigger = triggerGuard(group, 'steelDk', { y: 0.005, z: -0.01, len: 0.06, h: 0.044 });
  grip(group, 'woodDk', { x: 0, y: 0.0, z: -0.04, len: 0.1, rake: 0.22, w: 0.032, d: 0.044, base: 'steelDk' });
  // 가늠쇠
  box(group, 'steelDk', 0.004, 0.016, 0.008, 0, 0.074, 0.185);
  box(group, 'steelDk', 0.02, 0.012, 0.012, 0, 0.07, -0.06);
  // 노리쇠 손잡이
  const bolt = grp(group, 0.026, 0.05, 0.06);
  parts.bolt = bolt;
  box(bolt, 'steelLt', 0.01, 0.01, 0.014, 0, 0, 0);
  group.userData.anim = { pose: 'pistol', muzzleZ: 0.205, boltTravel: 0.04, magDrop: 0.19 };
  parts.muzzlePoint.position.set(0, 0.038, 0.207);
  parts.ejectPoint.position.set(0.022, 0.05, 0.05);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.04);
  parts.gripLeft.position.set(0, -0.03, 0.085);
  return { group, parts };
}

function buildTacticalSMG() {
  const { group, parts } = mkRoot();
  // 택티컬 SMG — MP5K/MP9 현대식 전술 SMG
  box(group, 'polymer2', 0.042, 0.062, 0.24, 0, 0.03, 0.05);
  box(group, 'polymer', 0.036, 0.02, 0.2, 0, 0.068, 0.05);
  box(group, 'rail', 0.022, 0.008, 0.28, 0, 0.082, 0.06);
  // 총열 + 소염기
  cylZ(group, 'steelDk', 0.011, 0.011, 0.12, 0, 0.036, 0.22, 12);
  cylZ(group, 'steel', 0.015, 0.013, 0.045, 0, 0.036, 0.3, 12);
  for (let i = 0; i < 2; i++) box(group, 'black', 0.032, 0.006, 0.008, 0, 0.036, 0.29 + i * 0.014);
  // 전방 수직 그립
  box(group, 'polymer', 0.024, 0.08, 0.028, 0, -0.04, 0.21, 0.12, 0, 0);
  box(group, 'rubber', 0.026, 0.01, 0.03, 0, -0.08, 0.214);
  // 레드닷
  addRedDot(group, { z: 0.07, y: 0.088 });
  // 레이저 모듈
  box(group, 'steelDk', 0.02, 0.018, 0.04, 0.024, 0.04, 0.24);
  box(group, 'glowR', 0.004, 0.006, 0.004, 0.024, 0.04, 0.262);
  // 텔레스코픽 스톡 (2단 레일)
  for (const s of [-1, 1]) cylZ(group, 'steelLt', 0.007, 0.007, 0.18, s * 0.015, 0.034, -0.13, 8);
  box(group, 'polymer', 0.044, 0.068, 0.05, 0, 0.026, -0.235);
  box(group, 'rubber', 0.046, 0.078, 0.014, 0, 0.024, -0.267);
  // 그립 + 탄창
  parts.trigger = triggerGuard(group, 'polymer', { y: 0.0, z: 0.0, len: 0.065, h: 0.046 });
  grip(group, 'polymer', { x: 0, y: 0.0, z: -0.02, len: 0.105, rake: 0.24, w: 0.032, d: 0.046, base: 'polymer2' });
  const mag = grp(group, 0, 0.0, -0.02, 0.24, 0, 0);
  parts.mag = mag;
  box(mag, 'polymer2', 0.022, 0.24, 0.036, 0, -0.12, 0);
  box(mag, 'steelLt', 0.026, 0.008, 0.04, 0, -0.24, 0);
  const bolt = grp(group, -0.025, 0.052, 0.1);
  parts.bolt = bolt;
  box(bolt, 'steelDk', 0.01, 0.01, 0.035, 0, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: 0.325, boltTravel: 0.04, magDrop: 0.26 };
  parts.muzzlePoint.position.set(0, 0.036, 0.327);
  parts.ejectPoint.position.set(0.022, 0.045, 0.09);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.02);
  parts.gripLeft.position.set(0, -0.05, 0.21);
  return { group, parts };
}

/* =====================================================================
   샷건 빌더
   ===================================================================== */
function addShotgunBarrel(p, o = {}) {
  const { y = 0.03, r = 0.0115, z0 = 0.05, len = 0.5, tube = true, tubeLen = 0.4, tubeY = -0.01, mat = 'steel' } = o;
  cylZ(p, mat, r, r, len, 0, y, z0 + len / 2, 14);
  cylZ(p, 'black', r * 0.66, r * 0.66, 0.004, 0, y, z0 + len + 0.001, 10);
  // 총구
  torusZ(p, mat, r * 0.9, r * 0.16, 0, y, z0 + len - 0.002, 12);
  if (tube) {
    cylZ(p, 'steelDk', r * 0.86, r * 0.86, tubeLen, 0, tubeY, z0 + 0.02 + tubeLen / 2, 12);
    cylZ(p, 'steelLt', r * 0.92, r * 0.92, 0.016, 0, tubeY, z0 + 0.02 + tubeLen, 12);
  }
  // 가늠쇠 (비드)
  sph(p, 'brass', 0.0036, 0, y + r + 0.004, z0 + len - 0.02, 1, 1, 1, 8, 6);
  return z0 + len;
}

function buildPumpShotgun(o = {}) {
  const { group, parts } = mkRoot();
  const wood = o.wood !== false;
  const stockMat = wood ? 'wood' : 'polymer';
  const foreMat = wood ? 'wood' : 'polymer2';
  const steelMat = o.steel || 'steel';
  // 리시버
  box(group, steelMat, 0.044, 0.062, 0.24, 0, 0.022, 0.03);
  box(group, steelMat, 0.04, 0.02, 0.2, 0, 0.06, 0.03);
  // 총열 + 튜브 탄창
  const mz = addShotgunBarrel(group, { y: 0.036, z0: 0.06, len: o.barrelLen ?? 0.5, tube: true, tubeLen: (o.barrelLen ?? 0.5) - 0.07, tubeY: 0.0, mat: steelMat });
  // 액션 바
  box(group, 'steelLt', 0.006, 0.01, 0.2, -0.022, 0.016, 0.25); box(group, 'steelLt', 0.006, 0.01, 0.2, 0.022, 0.016, 0.25);
  // 펌프 포렌드 (왕복 부품)
  const pump = grp(group, 0, 0.018, 0.28);
  parts.pump = pump;
  box(pump, foreMat, 0.044, 0.046, 0.13, 0, 0, 0);
  for (let i = 0; i < 5; i++) box(pump, 'black', 0.046, 0.048, 0.006, 0, 0, -0.045 + i * 0.022);
  // 개머리판
  const st = grp(group, 0, 0.02, -0.09);
  box(st, stockMat, 0.04, 0.075, 0.1, 0, 0.0, -0.05, -0.08, 0, 0);
  box(st, stockMat, 0.038, 0.095, 0.2, 0, -0.035, -0.18, 0.14, 0, 0);
  box(st, 'rubber', 0.042, 0.11, 0.016, 0, -0.055, -0.29, 0.14, 0, 0);
  // 방아쇠 가드 + 그립 (스트레이트 스톡)
  parts.trigger = triggerGuard(group, steelMat, { y: 0.0, z: -0.05, len: 0.075, h: 0.044 });
  box(group, stockMat, 0.034, 0.06, 0.05, 0, 0.0, -0.075, 0.45, 0, 0);
  // 노리쇠 (볼트)
  const bolt = grp(group, 0.026, 0.04, 0.06);
  parts.bolt = bolt;
  box(bolt, 'steelLt', 0.008, 0.012, 0.01, 0, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: mz + 0.002, pumpTravel: 0.09, boltTravel: 0.04, magDrop: 0 };
  parts.muzzlePoint.position.set(0, 0.036, mz + 0.002);
  parts.ejectPoint.position.set(0.026, 0.05, 0.05);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.0, -0.075);
  parts.gripLeft.position.set(0, 0.018, 0.28);
  return { group, parts };
}

function buildBreakShotgun(o = {}) {
  const { group, parts } = mkRoot();
  const { gLen = 0.115, barrels = 2, bLen = 0.4, bR = 0.011, stock = true, z0 = 0.06, wood = true, y = 0.035 } = o;
  // 브레이크액션 총열 그룹 (힌지 축 = 그룹 원점)
  const brk = grp(group, 0, y, z0);
  parts.breakAction = brk;
  const offs = barrels === 2 ? [-bR * 1.06, bR * 1.06] : [0];
  for (const ox of offs) {
    cylZ(brk, 'steel', bR, bR, bLen, ox, 0, bLen / 2 + 0.01, 14);
    cylZ(brk, 'black', bR * 0.72, bR * 0.72, 0.004, ox, 0, bLen + 0.012, 10);
    if (barrels === 2) torusZ(brk, 'steelLt', bR * 0.95, 0.002, ox, 0, bLen - 0.004, 12);
  }
  if (barrels === 2) box(brk, 'steelDk', bR * 0.5, bR * 2.1, 0.05, 0, 0, 0.03); // 결합 리브
  // 포렌드
  box(brk, wood ? 'wood' : 'polymer2', barrels === 2 ? bR * 5.2 : 0.038, 0.032, 0.18, 0, -0.026, 0.06 + 0.09);
  // 리시버/힌지
  box(group, 'steel', 0.042, 0.056, 0.1, 0, y - 0.006, z0 - 0.03);
  cylX(group, 'steelLt', 0.008, 0.008, 0.05, 0, y - 0.02, z0 - 0.005, 10);
  box(group, 'steelDk', 0.03, 0.02, 0.03, 0, y - 0.036, z0 + 0.005);       // 포렌드 래치
  // 해머
  box(group, 'steelDk', 0.012, 0.026, 0.014, 0, y + 0.02, z0 - 0.075, -0.45, 0, 0);
  // 방아쇠 가드
  parts.trigger = triggerGuard(group, 'steel', { y: y - 0.04, z: z0 - 0.12, len: 0.06, h: 0.04 });
  // 그립/개머리판
  if (stock) {
    grip(group, wood ? 'wood' : 'polymer', { x: 0, y: y - 0.035, z: z0 - 0.06, len: gLen, rake: o.rake ?? 0.42, w: 0.036, d: 0.048, base: 'steelDk' });
    box(group, wood ? 'wood' : 'polymer', 0.038, 0.08, 0.16, 0, y - 0.065, z0 - 0.2, 0.16, 0, 0);
    box(group, 'rubber', 0.04, 0.095, 0.016, 0, y - 0.085, z0 - 0.288, 0.16, 0, 0);
  } else {
    grip(group, wood ? 'wood' : 'polymer', { x: 0, y: y - 0.035, z: z0 - 0.05, len: gLen, rake: 0.5, w: 0.034, d: 0.044, base: 'steelDk' });
  }
  const mz = z0 + bLen + 0.014;
  group.userData.anim = { pose: 'long', muzzleZ: mz, breakAngle: 0.62, magDrop: 0 };
  parts.muzzlePoint.position.set(0, y, mz);
  parts.ejectPoint.position.set(0, y + 0.01, z0 + 0.02);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.06, z0 - 0.06);
  parts.gripLeft.position.set(0, y - 0.01, z0 + 0.16);
  return { group, parts };
}

function buildAssaultShotgun() {
  const { group, parts } = mkRoot();
  // AA-12 계열 자동 샷건
  box(group, 'steelDk', 0.058, 0.084, 0.34, 0, 0.026, 0.04);
  box(group, 'polymer2', 0.06, 0.02, 0.3, 0, 0.072, 0.04);
  // 총열 + 열 차폐막
  cylZ(group, 'steel', 0.016, 0.016, 0.22, 0, 0.042, 0.3, 16);
  for (let i = 0; i < 4; i++) torusZ(group, 'steelDk', 0.021, 0.004, 0, 0.042, 0.24 + i * 0.045, 14);
  cylZ(group, 'steel', 0.02, 0.018, 0.03, 0, 0.042, 0.42, 16);
  cylZ(group, 'black', 0.012, 0.012, 0.004, 0, 0.042, 0.436, 12);
  // 가늠쇠/레일
  box(group, 'steelDk', 0.004, 0.02, 0.01, 0, 0.086, 0.4);
  box(group, 'steelDk', 0.022, 0.018, 0.016, 0, 0.086, -0.06);
  addCarryHandle(group, { z: 0.07, y: 0.105, len: 0.1 });
  // 드럼 탄창 (아래)
  const mag = makeDrumMag(0.068, 0.05, 'steelDk', 'x');
  mag.position.set(0, -0.085, 0.07); group.add(mag); parts.mag = mag;
  box(group, 'steelDk', 0.034, 0.04, 0.07, 0, -0.03, 0.07);
  // 그립 + 스톡
  parts.trigger = triggerGuard(group, 'polymer', { y: 0.0, z: -0.02, len: 0.07, h: 0.048 });
  grip(group, 'polymer', { x: 0, y: 0.0, z: -0.06, len: 0.11, rake: 0.28, w: 0.032, d: 0.046, base: 'steelDk' });
  box(group, 'polymer', 0.044, 0.075, 0.12, 0, 0.03, -0.19, 0.06, 0, 0);
  box(group, 'rubber', 0.046, 0.095, 0.018, 0, 0.025, -0.26);
  const bolt = grp(group, 0.034, 0.05, 0.08); parts.bolt = bolt;
  box(bolt, 'steelLt', 0.008, 0.012, 0.014, 0, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: 0.44, boltTravel: 0.04, magDrop: 0.16 };
  parts.muzzlePoint.position.set(0, 0.042, 0.44);
  parts.ejectPoint.position.set(0.03, 0.055, 0.08);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.06);
  parts.gripLeft.position.set(0, -0.05, 0.25);
  return { group, parts };
}

function buildBullpupShotgun() {
  const { group, parts } = mkRoot();
  // KSG 계열 불펍 펌프 샷건
  box(group, 'polymer2', 0.05, 0.07, 0.44, 0, 0.03, 0.04);
  box(group, 'polymer', 0.052, 0.03, 0.1, 0, 0.02, -0.2);
  // 총열 (위) + 2열 튜브 (아래 양옆)
  cylZ(group, 'steel', 0.0125, 0.0125, 0.34, 0, 0.05, 0.3, 14);
  cylZ(group, 'black', 0.008, 0.008, 0.004, 0, 0.05, 0.472, 10);
  for (const s of [-1, 1]) { cylZ(group, 'steelDk', 0.011, 0.011, 0.3, s * 0.014, 0.022, 0.28, 12); cylZ(group, 'steelLt', 0.012, 0.012, 0.014, s * 0.014, 0.022, 0.432, 12); }
  // 펌프 (왕복)
  const pump = grp(group, 0, 0.024, 0.24);
  parts.pump = pump;
  box(pump, 'polymer', 0.05, 0.046, 0.1, 0, 0, 0);
  for (let i = 0; i < 4; i++) box(pump, 'black', 0.052, 0.048, 0.006, 0, 0, -0.035 + i * 0.022);
  // 탑 레일 + 조준기
  box(group, 'rail', 0.022, 0.008, 0.26, 0, 0.074, 0.16);
  box(group, 'steelDk', 0.006, 0.02, 0.01, 0, 0.09, 0.42);
  box(group, 'steelDk', 0.024, 0.014, 0.014, 0, 0.084, -0.02);
  // 하단 장전구
  box(group, 'black', 0.03, 0.014, 0.06, 0, -0.006, -0.12);
  // 그립 + 방아쇠
  parts.trigger = triggerGuard(group, 'polymer', { y: 0.0, z: 0.0, len: 0.065, h: 0.046 });
  grip(group, 'polymer', { x: 0, y: 0.0, z: -0.02, len: 0.105, rake: 0.24, w: 0.032, d: 0.046, base: 'polymer2' });
  box(group, 'polymer2', 0.044, 0.09, 0.05, 0, 0.005, 0.03);   // 방아쇠 앞 본체 연결
  const bolt = grp(group, 0, 0.06, 0.05); parts.bolt = bolt;
  box(bolt, 'steelLt', 0.012, 0.008, 0.012, 0, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: 0.476, pumpTravel: 0.09, boltTravel: 0.04, magDrop: 0 };
  parts.muzzlePoint.position.set(0, 0.05, 0.478);
  parts.ejectPoint.position.set(0.028, 0.04, -0.08);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.02);
  parts.gripLeft.position.set(0, 0.024, 0.24);
  return { group, parts };
}

function buildHeavyShotgun() {
  const { group, parts } = mkRoot();
  // 대형 반자동 샷건 (Auto-5 / Saiga 계열 + 박스 탄창 + 소염기)
  box(group, 'steel', 0.05, 0.08, 0.3, 0, 0.03, 0.04);
  box(group, 'polymer2', 0.048, 0.024, 0.28, 0, 0.076, 0.04);
  // 총열 + 대형 소염기
  cylZ(group, 'steel', 0.015, 0.015, 0.42, 0, 0.044, 0.35, 16);
  box(group, 'steelDk', 0.05, 0.04, 0.06, 0, 0.044, 0.56);
  for (let i = 0; i < 3; i++) box(group, 'black', 0.052, 0.01, 0.012, 0, 0.044, 0.535 + i * 0.018);
  // 핸드가드 + 레일
  box(group, 'polymer', 0.044, 0.044, 0.16, 0, 0.02, 0.25);
  for (let i = 0; i < 3; i++) box(group, 'black', 0.046, 0.006, 0.012, 0, 0.004, 0.2 + i * 0.04);
  box(group, 'rail', 0.02, 0.008, 0.12, 0, 0.088, 0.26);
  // 박스 탄창 (앞)
  const mag = makeBoxMag({ w: 0.034, d: 0.07, len: 0.14, mat: 'steelDk' });
  mag.position.set(0, -0.01, 0.115); group.add(mag); parts.mag = mag;
  // 가늠쇠/가늠자
  box(group, 'steelDk', 0.006, 0.022, 0.01, 0, 0.098, 0.5);
  box(group, 'steelDk', 0.022, 0.016, 0.014, 0, 0.096, -0.05);
  // 그립 + 스톡
  parts.trigger = triggerGuard(group, 'polymer', { y: 0.0, z: -0.04, len: 0.07, h: 0.048 });
  grip(group, 'polymer', { x: 0, y: 0.0, z: -0.05, len: 0.11, rake: 0.28, w: 0.032, d: 0.046, base: 'steelDk' });
  box(group, 'polymer', 0.046, 0.08, 0.13, 0, 0.03, -0.19, 0.06, 0, 0);
  box(group, 'rubber', 0.048, 0.1, 0.018, 0, 0.024, -0.265);
  const bolt = grp(group, 0.03, 0.05, 0.06); parts.bolt = bolt;
  box(bolt, 'steelLt', 0.008, 0.012, 0.014, 0, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: 0.592, boltTravel: 0.04, magDrop: 0.17 };
  parts.muzzlePoint.position.set(0, 0.044, 0.594);
  parts.ejectPoint.position.set(0.028, 0.056, 0.06);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.05);
  parts.gripLeft.position.set(0, 0.02, 0.25);
  return { group, parts };
}

function buildMusket() {
  const { group, parts } = mkRoot();
  const y = 0.04;
  // 긴 우드 스톡 (전체 길이)
  box(group, 'wood', 0.042, 0.07, 0.34, 0, y - 0.03, -0.2, 0.14, 0, 0);
  box(group, 'wood', 0.04, 0.09, 0.08, 0, y - 0.06, -0.38, 0.14, 0, 0);
  box(group, 'steelDk', 0.044, 0.1, 0.012, 0, y - 0.064, -0.425, 0.14, 0, 0);
  box(group, 'wood', 0.04, 0.058, 0.62, 0, y - 0.014, 0.29, 0.02, 0, 0);
  // 총열
  cylZ(group, 'steel', 0.011, 0.0125, 0.98, 0, y + 0.02, 0.55, 16);
  cylZ(group, 'black', 0.008, 0.008, 0.004, 0, y + 0.02, 1.042, 10);
  // 총열 고정 밴드
  for (const z of [0.2, 0.44, 0.66]) torusZ(group, 'brass', 0.016, 0.0035, 0, y + 0.008, z, 16);
  // 프론트/리어 사이트
  box(group, 'brass', 0.005, 0.012, 0.014, 0, y + 0.04, 0.98);
  // 플린트락 (오른쪽)
  box(group, 'brass', 0.014, 0.04, 0.11, 0.026, y + 0.01, 0.04);
  box(group, 'steelDk', 0.012, 0.05, 0.016, 0.036, y + 0.045, 0.085, -0.5, 0, 0);
  sph(group, 'steelDk', 0.014, 0.036, y + 0.07, 0.07, 1, 1, 1, 8, 6);
  box(group, 'steelLt', 0.006, 0.03, 0.06, 0.036, y - 0.01, 0.05, 0.2, 0, 0);
  // 방아쇠 가드
  parts.trigger = triggerGuard(group, 'brass', { y: y - 0.025, z: -0.045, len: 0.065, h: 0.04 });
  // 꼬질대 (전장식 장전 시 왕복)
  const ram = grp(group, 0, y - 0.008, 0.3);
  parts.ramrod = ram;
  cylZ(ram, 'steelLt', 0.0036, 0.0036, 0.86, 0, 0, 0.34, 8);
  sph(ram, 'brass', 0.006, 0, 0, -0.09, 1, 1, 1, 8, 6);
  group.userData.anim = { pose: 'long', muzzleZ: 1.045, ramrodZ0: 0.3, magDrop: 0 };
  parts.muzzlePoint.position.set(0, y + 0.02, 1.048);
  parts.ejectPoint.position.set(0.03, y + 0.04, 0.05);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.05, -0.08);
  parts.gripLeft.position.set(0, y, 0.34);
  return { group, parts };
}

function buildSweeperShotgun() {
  const { group, parts } = mkRoot();
  // Saiga-12 드럼 자동 샷건
  box(group, 'steelDk', 0.044, 0.062, 0.28, 0, 0.03, 0.03);
  box(group, 'steel', 0.042, 0.022, 0.24, 0, 0.066, 0.04);
  // 우드/폴리머 핸드가드
  box(group, 'polymer2', 0.044, 0.048, 0.16, 0, 0.02, 0.24);
  for (let i = 0; i < 4; i++) box(group, 'black', 0.046, 0.008, 0.02, 0, 0.03, 0.19 + i * 0.032);
  // 총열 + 소염기
  cylZ(group, 'steel', 0.0135, 0.0135, 0.2, 0, 0.042, 0.36, 16);
  box(group, 'steelDk', 0.04, 0.036, 0.06, 0, 0.042, 0.48);
  for (let i = 0; i < 2; i++) box(group, 'black', 0.042, 0.01, 0.012, 0, 0.042, 0.465 + i * 0.02);
  // 드럼 탄창 (총열 아래 원형)
  const mag = makeDrumMag(0.078, 0.05, 'steelDk', 'z');
  mag.position.set(0, -0.085, 0.09); group.add(mag); parts.mag = mag;
  box(group, 'steelDk', 0.034, 0.035, 0.06, 0, -0.012, 0.09);
  // 가늠쇠/가늠자
  box(group, 'steelDk', 0.005, 0.02, 0.01, 0, 0.086, 0.44);
  box(group, 'steelDk', 0.022, 0.016, 0.014, 0, 0.084, -0.04);
  // 그립 + 우드 개머리판
  parts.trigger = triggerGuard(group, 'steelDk', { y: 0.0, z: -0.03, len: 0.07, h: 0.048 });
  grip(group, 'polymer', { x: 0, y: 0.0, z: -0.04, len: 0.11, rake: 0.24, w: 0.032, d: 0.046, base: 'steelDk' });
  box(group, 'wood', 0.04, 0.075, 0.16, 0, 0.03, -0.18, 0.06, 0, 0);
  box(group, 'rubber', 0.042, 0.095, 0.016, 0, 0.024, -0.264);
  const bolt = grp(group, 0.024, 0.052, 0.12); parts.bolt = bolt;
  box(bolt, 'steelLt', 0.01, 0.01, 0.014, 0, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: 0.512, boltTravel: 0.045, magDrop: 0.19 };
  parts.muzzlePoint.position.set(0, 0.042, 0.514);
  parts.ejectPoint.position.set(0.026, 0.05, 0.07);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.04);
  parts.gripLeft.position.set(0, 0.0, 0.26);
  return { group, parts };
}

/* =====================================================================
   돌격소총 빌더
   ===================================================================== */
function buildAK(o = {}) {
  const { group, parts } = mkRoot();
  const { barrelLen = 0.4, wood = true, stockWood = true, compact = false } = o;
  const fur = wood ? 'wood' : 'polymer2';
  const stockMat = stockWood ? (wood ? 'wood' : 'polymer') : 'polymer';
  const y = 0.03;
  // 리시버
  box(group, 'steelDk', 0.042, 0.058, 0.28, 0, y, 0.02);
  box(group, 'steel', 0.038, 0.022, 0.26, 0, y + 0.04, 0.02);       // 먼지 덮개
  for (let i = 0; i < 3; i++) box(group, 'steelLt', 0.04, 0.004, 0.01, 0, y + 0.05, -0.06 + i * 0.05);
  // 총열 + 가스 튜브
  const zB0 = 0.16;
  cylZ(group, 'steel', 0.0092, 0.0092, barrelLen, 0, y + 0.012, zB0 + barrelLen / 2, 14);
  cylZ(group, 'steelDk', 0.0075, 0.0075, barrelLen * 0.72, 0, y + 0.04, zB0 + barrelLen * 0.36, 12); // 가스 튜브
  // 가스 블록
  box(group, 'steelDk', 0.02, 0.038, 0.032, 0, y + 0.028, zB0 + barrelLen * 0.72);
  // 핸드가드
  box(group, fur, 0.044, 0.042, 0.17, 0, y - 0.006, zB0 + 0.085);
  box(group, fur, 0.036, 0.024, 0.13, 0, y + 0.042, zB0 + 0.07);
  if (compact) box(group, fur, 0.046, 0.012, 0.14, 0, y - 0.028, zB0 + 0.08);
  // 소염기
  const mz = zB0 + barrelLen;
  cylZ(group, 'steelDk', 0.0125, 0.011, 0.05, 0, y + 0.012, mz + 0.02, 12);
  cylZ(group, 'steelLt', 0.014, 0.014, 0.012, 0, y + 0.012, mz - 0.02, 12);
  box(group, 'black', 0.022, 0.006, 0.008, 0, y + 0.012, mz + 0.03);
  cylZ(group, 'black', 0.006, 0.006, 0.004, 0, y + 0.012, mz + 0.047, 8);
  // 가늠쇠 (기둥형)
  box(group, 'steelDk', 0.005, 0.03, 0.008, 0, y + 0.042, mz - 0.06);
  box(group, 'steelDk', 0.018, 0.006, 0.012, 0, y + 0.027, mz - 0.06);
  // 가늠자
  box(group, 'steelDk', 0.026, 0.012, 0.03, 0, y + 0.058, zB0 - 0.01);
  // 노리쇠 손잡이 (볼트) — 오른쪽
  const bolt = grp(group, 0.024, y + 0.03, 0.12);
  parts.bolt = bolt;
  box(bolt, 'steelLt', 0.01, 0.008, 0.02, 0, 0, 0);
  cylX(bolt, 'steelLt', 0.006, 0.006, 0.028, 0.014, 0.004, 0, 8);
  // 곡형 탄창
  const mag = makeBoxMag({ w: 0.025, d: 0.052, len: 0.18, mat: o.magMat || 'steelDk', curve: 0.5, ribs: true });
  mag.position.set(0, y - 0.02, 0.105); group.add(mag); parts.mag = mag;
  // 방아쇠 가드 + 그립
  parts.trigger = triggerGuard(group, 'steelDk', { y: y - 0.02, z: 0.0, len: 0.07, h: 0.046 });
  grip(group, o.gripMat || 'woodDk', { x: 0, y: y - 0.024, z: -0.03, len: 0.105, rake: 0.24, w: 0.032, d: 0.044, base: 'steelDk' });
  // 개머리판
  box(group, stockMat, 0.04, 0.07, 0.16, 0, y - 0.01, -0.19, 0.14, 0, 0);
  box(group, stockMat, 0.038, 0.085, 0.2, 0, y - 0.04, -0.31, 0.14, 0, 0);
  box(group, 'steelDk', 0.042, 0.095, 0.014, 0, y - 0.06, -0.41, 0.14, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: mz + 0.05, boltTravel: 0.07, magDrop: 0.2 };
  parts.muzzlePoint.position.set(0, y + 0.012, mz + 0.05);
  parts.ejectPoint.position.set(0.028, y + 0.04, 0.07);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.05, -0.03);
  parts.gripLeft.position.set(0, y - 0.006, zB0 + 0.085);
  return { group, parts };
}

function buildAR(o = {}) {
  const { group, parts } = mkRoot();
  const {
    body = 'polymer2', stock = 'telescopic', stockMat = 'polymer', barrelLen = 0.34, handguardLen = 0.22,
    magMat = 'steelDk', caliber = '556', carryHandle = false, frontGrip = false, suppressor = false,
    redDot = false, scope = false, handguard = 'polymer', muzzle = 'flash', stockFixed = false,
  } = o;
  const y = 0.032;
  const bodyMat = body;
  // 상부 리시버
  box(group, bodyMat, 0.034, 0.046, 0.24, 0, y + 0.022, 0.055);
  box(group, 'rail', 0.021, 0.007, 0.24, 0, y + 0.048, 0.055);
  box(group, 'black', 0.03, 0.012, 0.05, 0.004, y + 0.022, 0.09);        // 배출구
  // 하부 리시버 + 매그웰
  box(group, bodyMat, 0.032, 0.038, 0.15, 0, y - 0.016, 0.015);
  box(group, bodyMat, 0.036, 0.056, 0.065, 0, y - 0.05, 0.06, 0.12, 0, 0);
  // 버퍼 튜브
  cylZ(group, 'steelDk', 0.0145, 0.0145, 0.14, 0, y + 0.03, -0.09, 12);
  // 개머리판
  if (stock === 'telescopic') {
    box(group, stockMat, 0.04, 0.062, 0.13, 0, y + 0.022, -0.185);
    box(group, stockMat, 0.038, 0.1, 0.03, 0, y + 0.002, -0.255);
    box(group, 'rubber', 0.042, 0.11, 0.014, 0, y, -0.272);
  } else if (stock === 'fixed') {
    box(group, stockMat, 0.04, 0.075, 0.14, 0, y + 0.018, -0.17);
    box(group, stockMat, 0.038, 0.1, 0.1, 0, y - 0.02, -0.25);
    box(group, 'rubber', 0.042, 0.11, 0.014, 0, y - 0.02, -0.3);
  } else { // folding / skeleton
    for (const s of [-1, 1]) box(group, 'steelDk', 0.006, 0.012, 0.16, s * 0.018, y + 0.03, -0.17);
    box(group, 'steelDk', 0.036, 0.08, 0.014, 0, y + 0.01, -0.25);
    box(group, 'rubber', 0.038, 0.09, 0.012, 0, y + 0.01, -0.26);
  }
  // 핸드가드 + 배럴
  const hgZ0 = 0.175, hgZ1 = hgZ0 + handguardLen;
  if (handguard === 'quad') {
    box(group, 'steelDk', 0.04, 0.04, handguardLen, 0, y + 0.024, hgZ0 + handguardLen / 2);
    box(group, 'rail', 0.022, 0.007, handguardLen, 0, y + 0.047, hgZ0 + handguardLen / 2);
    box(group, 'rail', 0.022, 0.007, handguardLen, 0, y + 0.001, hgZ0 + handguardLen / 2);
  } else {
    cylZ(group, handguard === 'olive' ? 'polyOD' : handguard === 'tan' ? 'polyTan' : 'polymer', 0.027, 0.027, handguardLen, 0, y + 0.024, hgZ0 + handguardLen / 2, 10);
    box(group, 'rail', 0.021, 0.007, handguardLen, 0, y + 0.05, hgZ0 + handguardLen / 2);
    for (let i = 0; i < Math.floor(handguardLen / 0.05); i++) torusZ(group, 'black', 0.0275, 0.0035, 0, y + 0.024, hgZ0 + 0.04 + i * 0.05, 12);
  }
  const bz0 = hgZ1 - 0.02;
  cylZ(group, 'steelDk', 0.0085, 0.0085, barrelLen, 0, y + 0.028, bz0 + barrelLen / 2, 14);
  // 가스 블록
  box(group, 'steelDk', 0.02, 0.03, 0.022, 0, y + 0.036, bz0 + 0.02);
  // 총구 장치
  const mz = bz0 + barrelLen;
  if (suppressor) {
    cylZ(group, 'steelDk', 0.02, 0.02, 0.16, 0, y + 0.028, mz + 0.07, 18);
    torusZ(group, 'steelLt', 0.02, 0.002, 0, y + 0.028, mz + 0.15, 18);
    cylZ(group, 'black', 0.01, 0.01, 0.004, 0, y + 0.028, mz + 0.152, 10);
  } else if (muzzle === 'brake') {
    box(group, 'steelDk', 0.03, 0.026, 0.055, 0, y + 0.028, mz + 0.022);
    for (let i = 0; i < 2; i++) box(group, 'black', 0.032, 0.008, 0.01, 0, y + 0.028, mz + 0.01 + i * 0.018);
  } else {
    cylZ(group, 'steelDk', 0.012, 0.01, 0.05, 0, y + 0.028, mz + 0.02, 12);
    for (let i = 0; i < 3; i++) box(group, 'black', 0.014, 0.006, 0.01, 0, y + 0.028, mz + 0.012 + i * 0.013);
  }
  const muzzleZ = mz + (suppressor ? 0.154 : 0.048);
  // 전방 가늠쇠 / 레드닷 / 스코프
  if (!carryHandle && !redDot && !scope) {
    box(group, 'steelDk', 0.006, 0.024, 0.01, 0, y + 0.064, hgZ1 - 0.03);
    box(group, 'steelDk', 0.022, 0.014, 0.012, 0, y + 0.056, 0.02 - 0.04);
  }
  if (carryHandle) {
    // 일체형 캐리핸들 + 후방 가늠자
    box(group, 'steelDk', 0.02, 0.022, 0.18, 0, y + 0.07, 0.04);
    box(group, 'steelDk', 0.02, 0.03, 0.02, 0, y + 0.056, -0.04);
    box(group, 'steelDk', 0.02, 0.03, 0.02, 0, y + 0.056, 0.12);
    cylX(group, 'steelDk', 0.012, 0.012, 0.03, 0, y + 0.086, -0.02, 10);
    box(group, 'steelDk', 0.007, 0.024, 0.01, 0.004, y + 0.07, hgZ1 - 0.03);
  }
  if (redDot) addRedDot(group, { z: 0.06, y: y + 0.055 });
  if (scope) addScope(group, { z: 0.0, y: y + 0.085, len: 0.24, r: 0.019, bell: 1.25, mounts: [0.05, 0.17] });
  if (frontGrip) {
    box(group, 'polymer', 0.024, 0.08, 0.028, 0, y - 0.02, hgZ0 + 0.09, 0.1, 0, 0);
    box(group, 'rubber', 0.026, 0.01, 0.03, 0, y - 0.06, hgZ0 + 0.094);
  }
  // 탄창 (5.56 직선 / 7.62 곡형)
  const mag = caliber === '762'
    ? makeBoxMag({ w: 0.026, d: 0.058, len: 0.2, mat: magMat, curve: 0.34 })
    : makeBoxMag({ w: 0.023, d: 0.055, len: 0.15, mat: magMat, curve: 0.08 });
  mag.position.set(0, y - 0.02, 0.062); mag.rotation.x = 0.12; group.add(mag); parts.mag = mag;
  // 방아쇠 / 그립
  parts.trigger = triggerGuard(group, bodyMat, { y: y - 0.03, z: -0.02, len: 0.065, h: 0.046 });
  grip(group, o.gripMat || 'polymer', { x: 0, y: y - 0.035, z: -0.055, len: 0.105, rake: 0.3, w: 0.032, d: 0.044, base: 'steelDk' });
  // 볼트 / 장전 손잡이
  const bolt = grp(group, 0, y + 0.045, 0.02);
  parts.bolt = bolt;
  box(bolt, 'steelLt', 0.014, 0.01, 0.03, 0, 0, 0);
  box(bolt, 'steelLt', 0.012, 0.012, 0.014, 0.02, 0, -0.01);
  group.userData.anim = { pose: 'long', muzzleZ, boltTravel: 0.055, magDrop: 0.2 };
  parts.muzzlePoint.position.set(0, y + 0.028, muzzleZ);
  parts.ejectPoint.position.set(0.026, y + 0.036, 0.085);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.06, -0.055);
  parts.gripLeft.position.set(0, y + 0.02, hgZ0 + handguardLen * 0.5);
  return { group, parts };
}

function buildBullpupRifle() {
  const { group, parts } = mkRoot();
  // QBZ-95 계열 불펍
  const mat = 'polyOD';
  // 바디 셸 (불펍: 탄창이 그립 뒤)
  box(group, mat, 0.05, 0.075, 0.46, 0, 0.036, 0.06);
  box(group, 'polymer2', 0.044, 0.03, 0.42, 0, 0.086, 0.06);
  box(group, 'polymer2', 0.052, 0.04, 0.04, 0, 0.03, -0.17);            // 버트
  // 그립 앞 손잡이 구멍
  box(group, mat, 0.046, 0.09, 0.05, 0, 0.0, 0.03);
  // 캐리핸들 + 조준기
  box(group, 'steelDk', 0.024, 0.035, 0.2, 0, 0.118, 0.04);
  box(group, 'steelDk', 0.02, 0.022, 0.02, 0, 0.094, -0.05);
  box(group, 'steelDk', 0.02, 0.022, 0.02, 0, 0.094, 0.13);
  box(group, 'black', 0.008, 0.018, 0.014, 0, 0.142, -0.02);
  // 총열 + 가스 블록 + 소염기
  cylZ(group, 'steelDk', 0.0095, 0.0095, 0.32, 0, 0.042, 0.42, 14);
  box(group, 'steelDk', 0.018, 0.05, 0.03, 0, 0.046, 0.44);
  cylZ(group, 'steelDk', 0.013, 0.011, 0.06, 0, 0.042, 0.59, 12);
  cylZ(group, 'black', 0.006, 0.006, 0.004, 0, 0.042, 0.622, 8);
  // 탄창 (그립 뒤)
  const mag = makeBoxMag({ w: 0.026, d: 0.055, len: 0.16, mat: 'steelDk', curve: 0.28 });
  mag.position.set(0, 0.006, -0.075); group.add(mag); parts.mag = mag;
  // 방아쇠 + 그립
  parts.trigger = triggerGuard(group, mat, { y: 0.0, z: 0.03, len: 0.06, h: 0.05 });
  grip(group, 'polymer', { x: 0, y: 0.002, z: 0.03, len: 0.1, rake: 0.24, w: 0.032, d: 0.044, base: 'steelDk' });
  // 볼트 / 장전 손잡이
  const bolt = grp(group, 0.03, 0.05, 0.06); parts.bolt = bolt;
  box(bolt, 'steelLt', 0.01, 0.012, 0.03, 0, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: 0.625, boltTravel: 0.055, magDrop: 0.18 };
  parts.muzzlePoint.position.set(0, 0.042, 0.627);
  parts.ejectPoint.position.set(0.03, 0.04, -0.02);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, 0.03);
  parts.gripLeft.position.set(0, 0.02, 0.3);
  return { group, parts };
}

function buildMilitaryRifle() {
  const { group, parts } = mkRoot();
  // G3/CETME 계열
  box(group, 'steelDk', 0.044, 0.064, 0.32, 0, 0.032, 0.05);
  box(group, 'steel', 0.04, 0.022, 0.3, 0, 0.07, 0.05);
  // 핸드가드 (올리브)
  box(group, 'polyOD', 0.044, 0.05, 0.22, 0, 0.022, 0.3);
  for (let i = 0; i < 4; i++) box(group, 'black', 0.046, 0.008, 0.014, 0, 0.006, 0.22 + i * 0.045);
  // 총열 + 가스 튜브 + 소염기
  cylZ(group, 'steelDk', 0.0095, 0.0095, 0.36, 0, 0.038, 0.52, 14);
  cylZ(group, 'steelDk', 0.007, 0.007, 0.28, 0, 0.058, 0.48, 12);
  cylZ(group, 'steelDk', 0.013, 0.011, 0.065, 0, 0.038, 0.73, 12);
  for (let i = 0; i < 2; i++) box(group, 'black', 0.016, 0.006, 0.01, 0, 0.038, 0.715 + i * 0.02);
  // 장전 손잡이 튜브 (왼쪽 위) + 손잡이
  cylZ(group, 'steelDk', 0.011, 0.011, 0.12, -0.024, 0.062, 0.21, 10);
  const bolt = grp(group, -0.034, 0.062, 0.24); parts.bolt = bolt;
  box(bolt, 'steelLt', 0.016, 0.012, 0.02, 0, 0, 0);
  // 드럼식 후방 조준기
  cylX(group, 'steelDk', 0.014, 0.014, 0.026, 0, 0.092, 0.02, 10);
  // 전방 가늠쇠 (후드)
  torusZ(group, 'steelDk', 0.014, 0.003, 0, 0.058, 0.66, 14);
  box(group, 'steelDk', 0.004, 0.02, 0.008, 0, 0.054, 0.66);
  // 탄창
  const mag = makeBoxMag({ w: 0.026, d: 0.058, len: 0.19, mat: 'steelDk', curve: 0.28 });
  mag.position.set(0, 0.0, 0.12); group.add(mag); parts.mag = mag;
  // 그립 + 개머리판
  parts.trigger = triggerGuard(group, 'steelDk', { y: 0.0, z: -0.02, len: 0.07, h: 0.048 });
  grip(group, 'polyOD', { x: 0, y: 0.0, z: -0.04, len: 0.105, rake: 0.28, w: 0.032, d: 0.044, base: 'steelDk' });
  box(group, 'polyOD', 0.042, 0.075, 0.16, 0, 0.03, -0.17, 0.06, 0, 0);
  box(group, 'polyOD', 0.04, 0.09, 0.11, 0, 0.0, -0.28, 0.06, 0, 0);
  box(group, 'rubber', 0.042, 0.1, 0.016, 0, -0.005, -0.337, 0.06, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: 0.765, boltTravel: 0.07, magDrop: 0.21 };
  parts.muzzlePoint.position.set(0, 0.038, 0.766);
  parts.ejectPoint.position.set(0.026, 0.05, 0.05);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, -0.02, -0.04);
  parts.gripLeft.position.set(0, 0.0, 0.3);
  return { group, parts };
}

/* =====================================================================
   기관총 빌더
   ===================================================================== */
function buildMG(o = {}) {
  const { group, parts } = mkRoot();
  const { barrelLen = 0.42, mat = 'steelDk', magType = 'box', heatShield = true, carry = true, stockMat = 'polymer' } = o;
  const y = 0.03;
  // 리시버
  box(group, mat, 0.058, 0.075, 0.36, 0, y + 0.01, 0.03);
  box(group, 'steel', 0.05, 0.022, 0.32, 0, y + 0.058, 0.03);
  // 총열 + 열 차폐막
  const bz0 = 0.2;
  cylZ(group, 'steel', 0.0115, 0.0115, barrelLen, 0, y + 0.02, bz0 + barrelLen / 2, 14);
  if (heatShield) {
    cylZ(group, mat, 0.023, 0.023, barrelLen * 0.62, 0, y + 0.02, bz0 + barrelLen * 0.31, 12);
    for (let i = 0; i < 5; i++) box(group, 'black', 0.048, 0.01, 0.03, 0, y + 0.02, bz0 + 0.05 + i * 0.045);
  }
  // 가스 실린더 (아래)
  cylZ(group, mat, 0.01, 0.01, barrelLen * 0.55, 0, y - 0.006, bz0 + barrelLen * 0.3, 10);
  // 소염기
  const mz = bz0 + barrelLen;
  cylZ(group, mat, 0.016, 0.012, 0.07, 0, y + 0.02, mz + 0.03, 12);
  for (let i = 0; i < 3; i++) box(group, 'black', 0.034, 0.008, 0.01, 0, y + 0.02, mz + 0.01 + i * 0.02);
  cylZ(group, 'black', 0.007, 0.007, 0.004, 0, y + 0.02, mz + 0.066, 10);
  // 가늠쇠
  box(group, mat, 0.005, 0.035, 0.01, 0, y + 0.045, mz - 0.08);
  box(group, mat, 0.02, 0.006, 0.012, 0, y + 0.03, mz - 0.08);
  // 가늠자
  box(group, mat, 0.024, 0.03, 0.016, 0, y + 0.076, 0.02);
  // 운반 손잡이
  if (carry) addCarryHandle(group, { z: 0.1, y: y + 0.095, len: 0.1, mat });
  // 양각대
  addBipod(group, { y: y - 0.02, z: bz0 + barrelLen * 0.86, len: 0.19, spread: 0.1, mat });
  // 탄약 박스 (아래)
  const mag = grp(group, 0, y - 0.04, 0.1);
  parts.mag = mag;
  if (magType === 'drum') {
    cylX(mag, 'polyOD', 0.06, 0.06, 0.05, 0, -0.06, 0, 20);
  } else {
    box(mag, 'polyOD', 0.055, 0.11, 0.14, 0, -0.065, 0);
    box(mag, 'steelDk', 0.058, 0.012, 0.144, 0, -0.118, 0);
    // 탄띠 (황동)
    for (let i = 0; i < 4; i++) { box(mag, 'brass', 0.012, 0.032, 0.01, -0.012 + i * 0.008, -0.02, -0.02 - i * 0.018, 0.4, 0, 0); }
  }
  // 그립 + 개머리판
  parts.trigger = triggerGuard(group, mat, { y: y - 0.02, z: -0.04, len: 0.07, h: 0.05 });
  grip(group, 'polymer', { x: 0, y: y - 0.02, z: -0.06, len: 0.105, rake: 0.28, w: 0.032, d: 0.046, base: 'steelDk' });
  box(group, stockMat, 0.044, 0.08, 0.17, 0, y + 0.012, -0.2, 0.04, 0, 0);
  box(group, 'rubber', 0.046, 0.1, 0.016, 0, y + 0.008, -0.285);
  // 급탄 커버 / 볼트
  const bolt = grp(group, 0.03, y + 0.02, 0.1); parts.bolt = bolt;
  box(bolt, 'steelLt', 0.01, 0.012, 0.04, 0, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: mz + 0.07, boltTravel: 0.05, magDrop: 0.22 };
  parts.muzzlePoint.position.set(0, y + 0.02, mz + 0.072);
  parts.ejectPoint.position.set(0.03, y + 0.04, 0.08);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.05, -0.06);
  parts.gripLeft.position.set(0, y - 0.02, bz0 + barrelLen * 0.3);
  return { group, parts };
}

function buildGusenberg() {
  const { group, parts } = mkRoot();
  const y = 0.03;
  // 톰슨 M1928 계열
  box(group, 'steelDk', 0.046, 0.056, 0.3, 0, y + 0.01, 0.06);
  box(group, 'steel', 0.04, 0.014, 0.28, 0, y + 0.044, 0.06);
  // 총열 + 냉각 핀
  cylZ(group, 'steel', 0.0115, 0.0115, 0.28, 0, y + 0.022, 0.35, 14);
  for (let i = 0; i < 7; i++) torusZ(group, 'steelDk', 0.0145, 0.003, 0, y + 0.022, 0.24 + i * 0.028, 14);
  // 컷츠 컴펜세이터 (총구)
  cylZ(group, 'steelDk', 0.016, 0.013, 0.06, 0, y + 0.022, 0.52, 14);
  for (let i = 0; i < 3; i++) box(group, 'black', 0.034, 0.007, 0.01, 0, y + 0.022, 0.505 + i * 0.016);
  cylZ(group, 'black', 0.008, 0.008, 0.004, 0, y + 0.022, 0.552, 10);
  // 가늠쇠/가늠자
  box(group, 'steelDk', 0.004, 0.022, 0.01, 0, y + 0.05, 0.47);
  box(group, 'steelDk', 0.022, 0.018, 0.016, 0, y + 0.048, -0.03);
  // 우드 수직 전방 그립
  box(group, 'wood', 0.03, 0.085, 0.036, 0, y - 0.055, 0.25, 0.16, 0, 0);
  box(group, 'steelDk', 0.034, 0.016, 0.04, 0, y - 0.012, 0.25);
  // 드럼 탄창
  const mag = grp(group, 0, y - 0.03, 0.09, 0, 0, 0);
  parts.mag = mag;
  box(mag, 'steelDk', 0.03, 0.03, 0.05, 0, 0, 0);
  const drum = makeDrumMag(0.078, 0.052, 'steelDk', 'z');
  drum.position.set(0, -0.075, 0.0); mag.add(drum);
  // 노리쇠 손잡이 (위)
  const bolt = grp(group, 0, y + 0.056, 0.1); parts.bolt = bolt;
  box(bolt, 'steelLt', 0.018, 0.014, 0.03, 0, 0, 0);
  // 그립 + 우드 스톡
  parts.trigger = triggerGuard(group, 'steelDk', { y: y - 0.01, z: -0.02, len: 0.07, h: 0.048 });
  grip(group, 'woodDk', { x: 0, y: y - 0.01, z: -0.04, len: 0.105, rake: 0.26, w: 0.032, d: 0.044, base: 'steelDk' });
  box(group, 'wood', 0.04, 0.075, 0.17, 0, y + 0.02, -0.19, 0.08, 0, 0);
  box(group, 'wood', 0.042, 0.085, 0.14, 0, y - 0.015, -0.31, 0.08, 0, 0);
  box(group, 'steelDk', 0.044, 0.095, 0.014, 0, y - 0.03, -0.385, 0.08, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: 0.556, boltTravel: 0.06, magDrop: 0.2 };
  parts.muzzlePoint.position.set(0, y + 0.022, 0.558);
  parts.ejectPoint.position.set(0.03, y + 0.035, 0.06);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.04, -0.04);
  parts.gripLeft.position.set(0, y - 0.04, 0.25);
  return { group, parts };
}

function buildHellbringer() {
  const { group, parts } = mkRoot();
  const y = 0.03;
  // 언홀리 헬브링거 — 외계 에너지 기관총 (검은 금속 + 초록 발광 코일)
  box(group, 'steelDk', 0.06, 0.075, 0.32, 0, y + 0.01, 0.05);
  sph(group, 'steelDk', 0.045, 0, y + 0.03, 0.16, 1.1, 0.9, 1.4, 14, 10);
  // 상부 척추 (외계 골격)
  for (let i = 0; i < 4; i++) {
    sph(group, 'steel', 0.02, 0, y + 0.068, 0.0 + i * 0.062, 0.8, 0.8, 1.3, 10, 8);
    torusZ(group, 'glowG', 0.011, 0.0035, 0, y + 0.082, 0.02 + i * 0.062, 14);
  }
  // 코일 총열 (초록 발광)
  cylZ(group, 'steelDk', 0.016, 0.02, 0.26, 0, y + 0.02, 0.42, 14);
  for (let i = 0; i < 6; i++) torusZ(group, 'glowG', 0.024, 0.005, 0, y + 0.02, 0.32 + i * 0.04, 16);
  cylZ(group, 'glowG', 0.012, 0.012, 0.28, 0, y + 0.02, 0.42, 12);
  // 총구 발사구 (3갈래)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    coneZ(group, 'steelDk', 0.011, 0.08, Math.cos(a) * 0.02, y + 0.02 + Math.sin(a) * 0.02, 0.58, 8);
    sph(group, 'glowG', 0.008, Math.cos(a) * 0.02, y + 0.02 + Math.sin(a) * 0.02, 0.615, 1, 1, 1, 8, 6);
  }
  // 에너지 셀 (측면/상단, 교체 부품)
  const cell = grp(group, 0.036, y + 0.02, 0.08);
  parts.cell = cell;
  box(cell, 'steelDk', 0.03, 0.05, 0.13, 0, 0, 0);
  box(cell, 'glowG', 0.006, 0.032, 0.11, -0.016, 0, 0);
  box(cell, 'steelLt', 0.032, 0.012, 0.02, 0, 0, -0.06);
  // 그립 + 개머리판
  parts.trigger = triggerGuard(group, 'steelDk', { y: y - 0.02, z: -0.05, len: 0.07, h: 0.05 });
  grip(group, 'polymer', { x: 0, y: y - 0.02, z: -0.07, len: 0.105, rake: 0.28, w: 0.034, d: 0.048, base: 'steelDk' });
  box(group, 'steelDk', 0.05, 0.07, 0.14, 0, y + 0.01, -0.18, 0.06, 0, 0);
  sph(group, 'steelDk', 0.04, 0, y + 0.005, -0.25, 0.6, 1.1, 0.5, 10, 8);
  box(group, 'glowG', 0.02, 0.008, 0.06, 0, y - 0.022, -0.17);
  // 볼트 (회전 코일)
  const bolt = grp(group, 0.03, y + 0.04, 0.12); parts.bolt = bolt;
  box(bolt, 'steelLt', 0.008, 0.012, 0.04, 0, 0, 0);
  group.userData.anim = { pose: 'long', muzzleZ: 0.64, boltTravel: 0.04, magDrop: 0.16 };
  parts.muzzlePoint.position.set(0, y + 0.02, 0.635);
  parts.ejectPoint.position.set(0.03, y + 0.04, 0.1);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.05, -0.07);
  parts.gripLeft.position.set(0, y + 0.0, 0.32);
  return { group, parts };
}

/* =====================================================================
   저격소총 빌더
   ===================================================================== */
function buildSniper(o = {}) {
  const { group, parts } = mkRoot();
  const { stockMat = 'polyOD', barrelLen = 0.66, heavy = false, bullpup = false, semi = false } = o;
  const y = 0.03;
  if (bullpup) {
    // 프리시전 라이플 (DSR 계열 불펍)
    box(group, 'steelDk', 0.048, 0.07, 0.46, 0, y + 0.01, 0.04);
    for (let i = 0; i < 3; i++) box(group, 'black', 0.05, 0.03, 0.04, 0, y + 0.01, -0.08 + i * 0.07);
    box(group, 'polyOD', 0.044, 0.06, 0.12, 0, y + 0.05, -0.12);      // 셰크 레스트
    box(group, 'rubber', 0.048, 0.09, 0.016, 0, y + 0.0, -0.2);
    // 총열 + 3구 소염기
    cylZ(group, 'steelDk', 0.012, 0.012, barrelLen, 0, y + 0.03, 0.3 + barrelLen / 2, 16);
    box(group, 'steel', 0.04, 0.036, 0.09, 0, y + 0.03, 0.3 + barrelLen + 0.04);
    for (let i = 0; i < 3; i++) box(group, 'black', 0.042, 0.008, 0.012, 0, y + 0.03, 0.3 + barrelLen + 0.015 + i * 0.022);
    // 불펍 탄창 (그립 뒤)
    const mag = makeBoxMag({ w: 0.026, d: 0.06, len: 0.13, mat: 'steelDk' });
    mag.position.set(0, y - 0.03, -0.08); group.add(mag); parts.mag = mag;
    // 그립 + 방아쇠
    parts.trigger = triggerGuard(group, 'steelDk', { y: y - 0.02, z: 0.0, len: 0.065, h: 0.046 });
    grip(group, 'polymer', { x: 0, y: y - 0.02, z: 0.0, len: 0.105, rake: 0.24, w: 0.032, d: 0.044, base: 'steelDk' });
    // 스코프
    addScope(group, { z: 0.0, y: y + 0.086, len: 0.3, r: 0.022, bell: 1.35, mounts: [0.06, 0.19] });
    // 볼트
    const bolt = grp(group, 0.03, y + 0.035, 0.12); parts.bolt = bolt;
    box(bolt, 'steelLt', 0.01, 0.01, 0.03, 0, 0, 0); cylX(bolt, 'steelLt', 0.006, 0.006, 0.03, 0.02, 0, 0, 8);
    // 양각대
    addBipod(group, { y: y - 0.02, z: 0.42, len: 0.17, spread: 0.08 });
    const mz = 0.3 + barrelLen + 0.086;
    group.userData.anim = { pose: 'long', muzzleZ: mz, boltTravel: 0.07, magDrop: 0.16 };
    parts.muzzlePoint.position.set(0, y + 0.03, mz);
    parts.ejectPoint.position.set(0.03, y + 0.04, -0.02);
    parts.flashAnchor.position.copy(parts.muzzlePoint.position);
    parts.gripRight.position.set(0, y - 0.05, 0.0);
    parts.gripLeft.position.set(0, y, 0.28);
    return { group, parts };
  }
  // 일반 볼트액션/반자동 저격소총
  // 스톡 (엉덩이~리시버)
  box(group, stockMat, 0.042, 0.075, 0.24, 0, y - 0.005, -0.2, 0.06, 0, 0);
  box(group, stockMat, 0.044, 0.095, 0.14, 0, y - 0.042, -0.32, 0.06, 0, 0);
  box(group, 'rubber', 0.046, 0.11, 0.018, 0, y - 0.048, -0.39, 0.06, 0, 0);
  if (!heavy) box(group, stockMat, 0.036, 0.045, 0.16, 0, y + 0.03, -0.25);   // 셰크 레스트
  // 리시버
  box(group, heavy ? 'steelDk' : stockMat, 0.042, 0.062, 0.26, 0, y + 0.008, 0.01);
  if (heavy) box(group, 'steelDk', 0.05, 0.03, 0.3, 0, y + 0.046, 0.03);
  // 총열
  const bz0 = 0.13;
  const br = heavy ? 0.016 : 0.0115;
  cylZ(group, 'steelDk', br, br, barrelLen, 0, y + 0.03, bz0 + barrelLen / 2, 16);
  for (let i = 0; i < Math.floor(barrelLen / 0.2); i++) torusZ(group, 'steel', br * 1.15, 0.0025, 0, y + 0.03, bz0 + 0.1 + i * 0.2, 14);
  const mz = bz0 + barrelLen;
  if (heavy) {
    // 대형 총구 제동기 (배럴 브레이크)
    box(group, 'steelDk', 0.06, 0.05, 0.14, 0, y + 0.03, mz + 0.06);
    for (let i = 0; i < 3; i++) box(group, 'black', 0.062, 0.014, 0.018, 0, y + 0.03, mz + 0.02 + i * 0.035);
    cylZ(group, 'black', 0.012, 0.012, 0.004, 0, y + 0.03, mz + 0.132, 12);
  } else {
    cylZ(group, 'steelDk', 0.015, 0.012, 0.06, 0, y + 0.03, mz + 0.025, 14);
    for (let i = 0; i < 2; i++) box(group, 'black', 0.032, 0.006, 0.012, 0, y + 0.03, mz + 0.016 + i * 0.02);
    cylZ(group, 'black', 0.008, 0.008, 0.004, 0, y + 0.03, mz + 0.056, 10);
  }
  // 탄창 (박스)
  const mag = makeBoxMag({ w: 0.026, d: 0.06, len: heavy ? 0.12 : 0.09, mat: 'steelDk' });
  mag.position.set(0, y - 0.02, 0.06); group.add(mag); parts.mag = mag;
  // 방아쇠 / 그립
  parts.trigger = triggerGuard(group, 'steelDk', { y: y - 0.02, z: -0.06, len: 0.065, h: 0.046 });
  grip(group, stockMat, { x: 0, y: y - 0.03, z: -0.1, len: 0.1, rake: 0.4, w: 0.034, d: 0.044, base: 'steelDk' });
  // 볼트 (핸들 포함)
  const bolt = grp(group, 0.028, y + 0.03, 0.03); parts.bolt = bolt;
  box(bolt, 'steelLt', 0.012, 0.014, 0.06, 0, 0, 0);
  cylX(bolt, 'steelLt', 0.006, 0.006, 0.045, 0.024, -0.004, 0.01, 8);
  sph(bolt, 'steelLt', 0.01, 0.046, -0.004, 0.01, 1, 1, 1, 10, 8);
  if (semi) { // 반자동 노리쇠 손잡이
    box(bolt, 'steelLt', 0.01, 0.01, 0.02, 0.02, 0.01, -0.02);
  }
  // 대형 스코프
  addScope(group, { z: -0.02, y: y + 0.105, len: heavy ? 0.36 : 0.32, r: heavy ? 0.025 : 0.022, bell: 1.38, mounts: [0.06, 0.22] });
  // 가늠쇠 (백업)
  box(group, 'steelDk', 0.005, 0.02, 0.01, 0, y + 0.05, mz - 0.1);
  // 양각대
  if (heavy) addBipod(group, { y: y - 0.015, z: bz0 + barrelLen * 0.8, len: 0.24, spread: 0.12 });
  else if (o.bipod) addBipod(group, { y: y - 0.01, z: bz0 + barrelLen * 0.82, len: 0.17, spread: 0.09, folded: true });
  const muzzleZ = heavy ? mz + 0.135 : mz + 0.06;
  group.userData.anim = { pose: 'long', muzzleZ, boltTravel: 0.08, magDrop: 0.16 };
  parts.muzzlePoint.position.set(0, y + 0.03, muzzleZ);
  parts.ejectPoint.position.set(0.03, y + 0.04, 0.05);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.06, -0.1);
  parts.gripLeft.position.set(0, y + 0.0, 0.32);
  return { group, parts };
}

function buildMarksmanRifle() {
  // Mk14 EBR 계열 — 반자동 지정사수소총
  const ar = buildAR({
    body: 'steelDk', stock: 'fixed', stockMat: 'polyOD', barrelLen: 0.46, handguardLen: 0.26,
    caliber: '762', magMat: 'steelDk', handguard: 'quad', muzzle: 'brake', scope: false, stockFixed: true,
  });
  const { group, parts } = ar;
  // 전술 스톡 + 셰크 레스트 + 스코프 덧붙임
  box(group, 'polyOD', 0.036, 0.03, 0.14, 0, 0.115, -0.19);
  box(group, 'steelDk', 0.01, 0.05, 0.01, 0, 0.085, -0.13);
  box(group, 'steelDk', 0.01, 0.05, 0.01, 0, 0.085, -0.25);
  addScope(group, { z: 0.0, y: 0.12, len: 0.26, r: 0.02, bell: 1.3, mounts: [0.06, 0.18] });
  group.userData.anim = { pose: 'long', muzzleZ: group.userData.anim.muzzleZ, boltTravel: 0.055, magDrop: 0.21 };
  return ar;
}

/* =====================================================================
   중화기 빌더
   ===================================================================== */
function buildRPG() {
  const { group, parts } = mkRoot();
  const y = 0.05;
  // 발사관 (뒤로 벌어진 원뿔)
  cylZ(group, 'steelDk', 0.03, 0.036, 0.72, 0, y, 0.22, 18);
  cylZ(group, 'steelDk', 0.036, 0.052, 0.16, 0, y, -0.24, 18);       // 후방 확대구
  cylZ(group, 'black', 0.045, 0.045, 0.004, 0, y, -0.322, 14);
  // 우드 열 차폐막
  cylZ(group, 'wood', 0.044, 0.044, 0.14, 0, y, 0.2, 16);
  cylZ(group, 'wood', 0.044, 0.044, 0.14, 0, y, 0.38, 16);
  for (const z of [0.13, 0.27, 0.45]) torusZ(group, 'steelLt', 0.036, 0.004, 0, y, z, 16);
  // 탄두 (장전 부품)
  const rocket = grp(group, 0, y, 0.58);
  parts.rocket = rocket;
  cylZ(rocket, 'steel', 0.022, 0.028, 0.06, 0, 0, 0.0, 14);          // 연결부
  sph(rocket, 'polyOD', 0.052, 0, 0, 0.1, 1, 1, 1.5, 16, 12);       // 탄두 몸체
  coneZ(rocket, 'steelLt', 0.04, 0.09, 0, 0, 0.2, 16);               // 신관 콘
  cylZ(rocket, 'brass', 0.012, 0.012, 0.02, 0, 0, 0.25, 10);
  // 총구 (탄두가 나가는 앞쪽)
  cylZ(group, 'steelDk', 0.036, 0.03, 0.03, 0, y, 0.575, 18);
  // 방아쇠 그립
  parts.trigger = triggerGuard(group, 'steelDk', { y: y - 0.035, z: 0.0, len: 0.065, h: 0.046 });
  grip(group, 'wood', { x: 0, y: y - 0.04, z: -0.01, len: 0.1, rake: 0.24, w: 0.032, d: 0.044, base: 'steelDk' });
  // 전방 그립 (손 보조)
  box(group, 'wood', 0.028, 0.07, 0.032, 0, y - 0.07, 0.31, 0.08, 0, 0);
  // 기계식 조준기
  box(group, 'steelDk', 0.004, 0.05, 0.01, 0, y + 0.065, 0.26);
  torusZ(group, 'steelDk', 0.016, 0.003, 0, y + 0.068, 0.26, 14);
  box(group, 'steelDk', 0.03, 0.02, 0.02, 0, y + 0.058, 0.06);
  // 소형 광학 조준기 (왼쪽)
  cylX(group, 'steelDk', 0.018, 0.018, 0.09, -0.055, y + 0.04, 0.16, 12);
  cylX(group, 'lens', 0.015, 0.015, 0.004, -0.1, y + 0.04, 0.16, 12);
  box(group, 'steelDk', 0.03, 0.01, 0.02, -0.04, y + 0.04, 0.16);
  group.userData.anim = { pose: 'shoulder', muzzleZ: 0.6, magDrop: 0, rocketZ: 0.58 };
  parts.muzzlePoint.position.set(0, y, 0.6);
  parts.ejectPoint.position.set(0, y, -0.32);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.06, -0.01);
  parts.gripLeft.position.set(0, y - 0.05, 0.31);
  return { group, parts };
}

function buildGrenadeLauncher() {
  const { group, parts } = mkRoot();
  const y = 0.045;
  // MGL 계열 — 회전식 6연발 실린더
  box(group, 'steelDk', 0.052, 0.07, 0.18, 0, y, 0.1);
  // 실린더 (스윙 아웃 부품)
  const cyl = grp(group, 0, y, 0.09);
  parts.cylinder = cyl;
  cylZ(cyl, 'steelDk', 0.022, 0.022, 0.17, 0, 0, 0, 14);              // 중앙 축
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    cylZ(cyl, 'steel', 0.018, 0.018, 0.16, Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0, 12);
    cylZ(cyl, 'black', 0.013, 0.013, 0.004, Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0.082, 10);
    cylZ(cyl, 'brass', 0.012, 0.012, 0.004, Math.cos(a) * 0.042, Math.sin(a) * 0.042, -0.082, 10);
  }
  // 총열 (앞)
  cylZ(group, 'steel', 0.02, 0.02, 0.18, 0, y, 0.27, 16);
  cylZ(group, 'steelDk', 0.024, 0.02, 0.03, 0, y, 0.37, 16);
  cylZ(group, 'black', 0.016, 0.016, 0.004, 0, y, 0.388, 12);
  // 상단 레일 + 조준기
  box(group, 'steelDk', 0.026, 0.015, 0.2, 0, y + 0.048, 0.16);
  box(group, 'steelDk', 0.004, 0.03, 0.01, 0, y + 0.07, 0.34);
  box(group, 'steelDk', 0.03, 0.024, 0.02, 0, y + 0.068, 0.02);
  // 프레임/스톡 (스켈레톤)
  box(group, 'steelDk', 0.04, 0.05, 0.08, 0, y - 0.008, -0.02);
  for (const s of [-1, 1]) box(group, 'steelDk', 0.008, 0.01, 0.2, s * 0.02, y + 0.02, -0.12, 0.12, 0, 0);
  box(group, 'rubber', 0.04, 0.085, 0.02, 0, y - 0.03, -0.225, 0.12, 0, 0);
  box(group, 'steelDk', 0.01, 0.08, 0.01, 0, y - 0.02, -0.19, 0.12, 0, 0);
  // 그립 + 방아쇠
  parts.trigger = triggerGuard(group, 'steelDk', { y: y - 0.03, z: -0.045, len: 0.065, h: 0.046 });
  grip(group, 'polymer', { x: 0, y: y - 0.035, z: -0.055, len: 0.105, rake: 0.28, w: 0.032, d: 0.044, base: 'steelDk' });
  group.userData.anim = { pose: 'long', muzzleZ: 0.39, magDrop: 0, cylinderR: 0.06, cylZ: 0.09 };
  parts.muzzlePoint.position.set(0, y, 0.39);
  parts.ejectPoint.position.set(0, y - 0.02, 0.02);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.06, -0.055);
  parts.gripLeft.position.set(0, y - 0.02, 0.25);
  return { group, parts };
}

function buildMinigun() {
  const { group, parts } = mkRoot();
  const y = 0.02;
  // M134 계열 — 6총열 회전 클러스터
  const cluster = grp(group, 0, y, 0.34);
  parts.barrelCluster = cluster;
  cylZ(cluster, 'steelLt', 0.012, 0.012, 0.5, 0, 0, 0.25, 8);          // 중심축
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const px = Math.cos(a) * 0.03, py = Math.sin(a) * 0.03;
    cylZ(cluster, 'steel', 0.0098, 0.0098, 0.52, px, py, 0.26, 10);
    cylZ(cluster, 'black', 0.006, 0.006, 0.004, px, py, 0.522, 8);
  }
  cylZ(cluster, 'steelDk', 0.05, 0.05, 0.03, 0, 0, 0.42, 16);          // 전방 클램프
  cylZ(cluster, 'steelDk', 0.055, 0.055, 0.04, 0, 0, 0.03, 16);        // 후방 클램프
  // 하우징 (모터·기어박스)
  cylZ(group, 'steelDk', 0.056, 0.056, 0.26, 0, y, 0.1, 18);
  box(group, 'steelDk', 0.07, 0.1, 0.18, 0, y - 0.005, -0.08);
  box(group, 'steel', 0.062, 0.07, 0.1, 0, y, 0.27);
  // 탄약 박스 (아래)
  const mag = grp(group, 0, y - 0.08, 0.0);
  parts.mag = mag;
  box(mag, 'polyOD', 0.15, 0.15, 0.2, 0, 0, 0);
  box(mag, 'steelDk', 0.155, 0.014, 0.205, 0, 0.07, 0);
  box(mag, 'steelDk', 0.155, 0.014, 0.205, 0, -0.07, 0);
  for (let i = 0; i < 5; i++) box(mag, 'brass', 0.02, 0.03, 0.016, -0.06 + i * 0.03, 0.085, 0.04, 0.3, 0, 0);
  // 후방 그립 (양손 잡이)
  box(group, 'steelDk', 0.03, 0.11, 0.04, 0, y - 0.09, -0.13, 0.1, 0, 0);
  box(group, 'rubber', 0.034, 0.012, 0.044, 0, y - 0.145, -0.12, 0.1, 0, 0);
  box(group, 'steelDk', 0.03, 0.09, 0.04, 0, y + 0.075, -0.13, -0.3, 0, 0);
  parts.trigger = grp(group, 0, y - 0.04, -0.1);
  box(parts.trigger, 'steelLt', 0.008, 0.03, 0.01, 0, 0, 0, 0.3, 0, 0);
  // 상단 운반 손잡이
  box(group, 'steelDk', 0.03, 0.02, 0.12, 0, y + 0.1, 0.08);
  box(group, 'steelDk', 0.02, 0.05, 0.02, 0, y + 0.085, 0.02);
  box(group, 'steelDk', 0.02, 0.05, 0.02, 0, y + 0.085, 0.14);
  group.userData.anim = { pose: 'minigun', muzzleZ: 0.87, magDrop: 0.2 };
  parts.muzzlePoint.position.set(0, y, 0.865);
  parts.ejectPoint.position.set(0.03, y - 0.03, 0.05);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.1, -0.13);
  parts.gripLeft.position.set(0, y + 0.06, -0.13);
  return { group, parts };
}

function buildFireworkLauncher() {
  const { group, parts } = mkRoot();
  const y = 0.04;
  // 축하용 폭죽 발사관 (빨강 + 금장 띠)
  cylZ(group, 'polyRed', 0.03, 0.03, 0.46, 0, y, 0.16, 18);
  torusZ(group, 'gold', 0.031, 0.005, 0, y, 0.02, 18);
  torusZ(group, 'gold', 0.031, 0.005, 0, y, 0.2, 18);
  torusZ(group, 'gold', 0.031, 0.005, 0, y, 0.37, 18);
  cylZ(group, 'steelDk', 0.033, 0.033, 0.025, 0, y, 0.385, 18);
  cylZ(group, 'black', 0.026, 0.026, 0.004, 0, y, 0.391, 14);
  // 손잡이 + 방아쇠 + 받침
  parts.trigger = triggerGuard(group, 'steelDk', { y: y - 0.035, z: 0.0, len: 0.065, h: 0.044 });
  grip(group, 'polymer', { x: 0, y: y - 0.04, z: -0.02, len: 0.1, rake: 0.24, w: 0.032, d: 0.042, base: 'gold' });
  box(group, 'polyRed', 0.03, 0.06, 0.03, 0, y - 0.04, 0.14, 0.1, 0, 0);
  // 탑 조준기
  box(group, 'gold', 0.004, 0.024, 0.01, 0, y + 0.04, 0.34);
  // 폭죽 로켓 (장전 부품)
  const rocket = grp(group, 0, y, 0.39);
  parts.rocket = rocket;
  coneZ(rocket, 'polyRed', 0.014, 0.05, 0, 0, 0.025, 10);
  cylZ(rocket, 'gold', 0.01, 0.01, 0.04, 0, 0, 0.0, 10);
  group.userData.anim = { pose: 'shoulder', muzzleZ: 0.395, magDrop: 0.1, rocketZ: 0.39 };
  parts.muzzlePoint.position.set(0, y, 0.395);
  parts.ejectPoint.position.set(0, y, 0.1);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.06, -0.02);
  parts.gripLeft.position.set(0, y - 0.05, 0.14);
  return { group, parts };
}

function buildHomingLauncher() {
  const { group, parts } = mkRoot();
  const y = 0.05;
  // 지대공 유도 발사기 — 긴 올리브 발사관
  cylZ(group, 'polyOD', 0.042, 0.042, 0.86, 0, y, 0.3, 20);
  cylZ(group, 'steelDk', 0.048, 0.042, 0.05, 0, y, 0.75, 20);
  cylZ(group, 'black', 0.036, 0.036, 0.004, 0, y, 0.777, 14);
  // 후방 배기구
  cylZ(group, 'steelDk', 0.05, 0.055, 0.08, 0, y, -0.17, 20);
  cylZ(group, 'black', 0.042, 0.042, 0.004, 0, y, -0.212, 14);
  // 금장/흰 띠
  for (const z of [0.02, 0.5]) torusZ(group, 'steelLt', 0.043, 0.004, 0, y, z, 20);
  // 조준경 유닛 (오른쪽 위)
  box(group, 'steelDk', 0.04, 0.05, 0.14, 0.03, y + 0.06, 0.12);
  box(group, 'lens', 0.03, 0.036, 0.004, 0.03, y + 0.06, 0.192);
  box(group, 'steelDk', 0.02, 0.03, 0.02, 0.02, y + 0.045, 0.12);
  // 정면 조준기 + 안테나
  box(group, 'steelDk', 0.03, 0.06, 0.03, 0, y + 0.06, 0.62);
  cylY(group, 'steelLt', 0.003, 0.003, 0.14, -0.03, y + 0.1, 0.5, 6);
  // 그립 + 방아쇠
  parts.trigger = triggerGuard(group, 'steelDk', { y: y - 0.04, z: 0.0, len: 0.065, h: 0.046 });
  grip(group, 'polymer2', { x: 0, y: y - 0.04, z: 0.0, len: 0.1, rake: 0.24, w: 0.032, d: 0.044, base: 'steelDk' });
  box(group, 'polyOD', 0.03, 0.07, 0.03, 0, y - 0.07, 0.28, 0.08, 0, 0);
  // 탄두 (앞)
  const rocket = grp(group, 0, y, 0.78);
  parts.rocket = rocket;
  sph(rocket, 'steelLt', 0.034, 0, 0, 0.03, 1, 1, 1.3, 14, 10);
  coneZ(rocket, 'glowB', 0.026, 0.05, 0, 0, 0.075, 14);
  group.userData.anim = { pose: 'shoulder', muzzleZ: 0.79, magDrop: 0, rocketZ: 0.78 };
  parts.muzzlePoint.position.set(0, y, 0.79);
  parts.ejectPoint.position.set(0, y, -0.21);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.06, 0.0);
  parts.gripLeft.position.set(0, y - 0.06, 0.28);
  return { group, parts };
}

function buildRailgun() {
  const { group, parts } = mkRoot();
  const y = 0.035;
  // 레일건 — 평행 레일 2개 + 발광 코일 + 축전 셀
  box(group, 'steelDk', 0.062, 0.085, 0.34, 0, y, 0.04);
  box(group, 'steel', 0.05, 0.026, 0.3, 0, y + 0.05, 0.04);
  // 레일 (위아래 평행 2개)
  for (const s of [-1, 1]) {
    box(group, 'steelLt', 0.012, 0.02, 0.5, 0, y + s * 0.02, 0.44);
    box(group, 'glowB', 0.004, 0.006, 0.48, s * 0.004, y + s * 0.009, 0.44);
  }
  // 발광 코일 (4개)
  for (let i = 0; i < 4; i++) {
    torusZ(group, 'glowB', 0.034, 0.006, 0, y, 0.28 + i * 0.075, 18);
    box(group, 'steelDk', 0.07, 0.06, 0.016, 0, y, 0.28 + i * 0.075);
  }
  // 총구 발사 포크
  for (const s of [-1, 1]) box(group, 'steelDk', 0.014, 0.04, 0.07, s * 0.026, y, 0.71);
  sph(group, 'glowB', 0.016, 0, y, 0.72, 1, 1, 1.5, 12, 10);
  // 축전 셀 (상단, 교체 부품)
  const cell = grp(group, 0, y + 0.085, 0.05);
  parts.cell = cell;
  box(cell, 'steelDk', 0.036, 0.04, 0.14, 0, 0, 0);
  box(cell, 'glowB', 0.004, 0.026, 0.12, 0.019, 0, 0);
  box(cell, 'glowB', 0.004, 0.026, 0.12, -0.019, 0, 0);
  cylZ(cell, 'glowB', 0.012, 0.012, 0.02, 0, 0, 0.08, 12);
  // 스콥/디스플레이
  box(group, 'steelDk', 0.026, 0.03, 0.1, 0, y + 0.1, 0.2);
  box(group, 'glowB', 0.02, 0.004, 0.06, 0, y + 0.117, 0.2);
  box(group, 'steelDk', 0.016, 0.03, 0.016, 0, y + 0.085, 0.17);
  // 그립 + 개머리판
  parts.trigger = triggerGuard(group, 'steelDk', { y: y - 0.03, z: -0.05, len: 0.07, h: 0.05 });
  grip(group, 'polymer', { x: 0, y: y - 0.03, z: -0.07, len: 0.105, rake: 0.26, w: 0.034, d: 0.048, base: 'steelDk' });
  for (const s of [-1, 1]) box(group, 'steelDk', 0.01, 0.016, 0.2, s * 0.022, y + 0.02, -0.17);
  box(group, 'steelDk', 0.05, 0.09, 0.03, 0, y + 0.02, -0.26);
  box(group, 'rubber', 0.052, 0.1, 0.014, 0, y + 0.02, -0.28);
  box(group, 'glowB', 0.012, 0.012, 0.16, 0, y - 0.012, -0.16);
  group.userData.anim = { pose: 'long', muzzleZ: 0.75, slideTravel: 0, magDrop: 0.12 };
  parts.muzzlePoint.position.set(0, y, 0.75);
  parts.ejectPoint.position.set(0.03, y, 0.08);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.06, -0.07);
  parts.gripLeft.position.set(0, y - 0.01, 0.33);
  return { group, parts };
}

function buildCompactGL() {
  const { group, parts } = mkRoot();
  const y = 0.04;
  // China Lake 계열 펌프식 단발 유탄 발사기
  box(group, 'steelDk', 0.05, 0.06, 0.24, 0, y, 0.03);
  box(group, 'polyOD', 0.046, 0.03, 0.2, 0, y + 0.04, 0.02);
  // 총열 (앞뒤로 펌프식) + 큰 구경
  cylZ(group, 'steel', 0.02, 0.02, 0.26, 0, y + 0.012, 0.28, 16);
  cylZ(group, 'steelDk', 0.024, 0.02, 0.024, 0, y + 0.012, 0.41, 16);
  cylZ(group, 'black', 0.017, 0.017, 0.004, 0, y + 0.012, 0.423, 12);
  // 펌프 포렌드
  const pump = grp(group, 0, y - 0.005, 0.24);
  parts.pump = pump;
  box(pump, 'polyOD', 0.048, 0.044, 0.12, 0, 0, 0);
  for (let i = 0; i < 3; i++) box(pump, 'black', 0.05, 0.046, 0.008, 0, 0, -0.035 + i * 0.03);
  // 가늠쇠/가늠자 + 레일
  box(group, 'rail', 0.02, 0.008, 0.16, 0, y + 0.06, 0.02);
  box(group, 'steelDk', 0.004, 0.03, 0.01, 0, y + 0.045, 0.36);
  box(group, 'steelDk', 0.026, 0.022, 0.018, 0, y + 0.056, -0.04);
  // 그립 + 스톡
  parts.trigger = triggerGuard(group, 'steelDk', { y: y - 0.02, z: -0.03, len: 0.07, h: 0.05 });
  grip(group, 'polymer', { x: 0, y: y - 0.03, z: -0.04, len: 0.105, rake: 0.26, w: 0.032, d: 0.046, base: 'steelDk' });
  box(group, 'polyOD', 0.042, 0.075, 0.15, 0, y + 0.005, -0.17, 0.05, 0, 0);
  box(group, 'rubber', 0.044, 0.095, 0.016, 0, y - 0.002, -0.252);
  group.userData.anim = { pose: 'long', muzzleZ: 0.425, pumpTravel: 0.075, magDrop: 0 };
  parts.muzzlePoint.position.set(0, y + 0.012, 0.426);
  parts.ejectPoint.position.set(0, y + 0.02, 0.05);
  parts.flashAnchor.position.copy(parts.muzzlePoint.position);
  parts.gripRight.position.set(0, y - 0.06, -0.04);
  parts.gripLeft.position.set(0, y - 0.02, 0.25);
  return { group, parts };
}

function buildPistol50() {
  return buildPistol({
    slideLen: 0.25, slideW: 0.04, slideH: 0.042, muzzleTip: 0.016, slideMat: 'chrome', frameMat: 'polymer2',
    barrelMat: 'chrome', barrelR: 0.009, gripLen: 0.12, rake: 0.2, magMat: 'chrome', slideTravel: 0.05,
    portVents: true,
  });
}
function buildVintagePistol() {
  return buildPistol({
    slideLen: 0.2, slideMat: 'steel', frameMat: 'steel', barrelMat: 'steelLt', barrelR: 0.006,
    gripLen: 0.12, rake: 0.58, gripPanel: 'wood', hammer: true, magMat: 'steelDk', serrations: false,
  });
}
function buildHeavyPistol() {
  return buildPistol({
    slideLen: 0.215, slideW: 0.032, slideH: 0.034, slideMat: 'steel', frameMat: 'steel',
    gripLen: 0.115, rake: 0.2, gripPanel: 'wood', hammer: true, magMat: 'steelDk', slideTravel: 0.042,
  });
}
function buildSnsPistol() {
  return buildPistol({
    slideLen: 0.115, slideW: 0.028, slideH: 0.03, muzzleTip: 0.006, slideMat: 'steelLt', frameMat: 'polymer2',
    gripLen: 0.085, rake: 0.2, hammer: true, magMat: 'steelDk', slideTravel: 0.03, serrations: false,
  });
}
function buildCombatPistol() {
  return buildPistol({
    slideLen: 0.21, slideW: 0.033, slideH: 0.034, slideMat: 'steelDk', frameMat: 'polyTan',
    gripLen: 0.115, rake: 0.22, hammer: false, magMat: 'steelDk', rail: true, slideTravel: 0.04,
  });
}
function buildAPPistol() {
  return buildPistol({
    slideLen: 0.25, slideW: 0.034, slideH: 0.036, muzzleTip: 0.02, slideMat: 'steelDk', frameMat: 'polymer',
    gripLen: 0.115, rake: 0.22, hammer: false, magMat: 'steelDk', magExt: 0.09, rail: true,
    portVents: true, selector: true, slideTravel: 0.045,
  });
}
function buildHeavyRevolver() {
  return buildRevolver({ mat: 'steelLt', cylR: 0.04, cylLen: 0.07, barrelLen: 0.19, gripMat: 'rubber', gripLen: 0.115, ribs: true, rake: 0.36 });
}
function buildDoubleActionRevolver() {
  return buildRevolver({ mat: 'steel', cylR: 0.034, cylLen: 0.058, barrelLen: 0.16, gripMat: 'wood', gripLen: 0.125, rake: 0.46, ribs: false });
}

/* =====================================================================
   빌더 레지스트리
   ===================================================================== */
const BUILDERS = {
  'pistol': () => buildPistol({}),
  'combat-pistol': buildCombatPistol,
  'ap-pistol': buildAPPistol,
  'pistol-50': buildPistol50,
  'sns-pistol': buildSnsPistol,
  'heavy-pistol': buildHeavyPistol,
  'vintage-pistol': buildVintagePistol,
  'marksman-pistol': buildMarksmanPistol,
  'stun-gun': buildStunGun,
  'heavy-revolver': buildHeavyRevolver,
  'double-action-revolver': buildDoubleActionRevolver,
  'flare-gun': buildFlareGun,

  'micro-smg': buildMicroSMG,
  'smg': buildMP5,
  'assault-smg': buildP90,
  'combat-pdw': buildMP7,
  'machine-pistol': buildMachinePistol,
  'mini-smg': buildMiniSMG,
  'tactical-smg': buildTacticalSMG,

  'pump-shotgun': () => buildPumpShotgun({ wood: true }),
  'sawed-off-shotgun': () => buildBreakShotgun({ gLen: 0.095, barrels: 2, bLen: 0.24, bR: 0.0115, stock: false, wood: true, z0: 0.05, rake: 0.5 }),
  'assault-shotgun': buildAssaultShotgun,
  'bullpup-shotgun': buildBullpupShotgun,
  'heavy-shotgun': buildHeavyShotgun,
  'musket': buildMusket,
  'double-barrel-shotgun': () => buildBreakShotgun({ gLen: 0.11, barrels: 2, bLen: 0.62, bR: 0.011, stock: true, wood: true, z0: 0.06, rake: 0.4 }),
  'sweeper-shotgun': buildSweeperShotgun,

  'assault-rifle': () => buildAK({ barrelLen: 0.42, wood: true, stockWood: true }),
  'carbine-rifle': () => buildAR({ stock: 'telescopic', handguard: 'polymer', barrelLen: 0.32, handguardLen: 0.22 }),
  'advanced-rifle': () => buildAR({ body: 'polyTan', stock: 'folding', handguard: 'tan', barrelLen: 0.34, handguardLen: 0.23 }),
  'special-carbine': () => buildAR({ body: 'polymer2', stock: 'folding', handguard: 'polymer', barrelLen: 0.3, handguardLen: 0.2, carryHandle: true }),
  'bullpup-rifle': buildBullpupRifle,
  'compact-rifle': () => buildAK({ barrelLen: 0.26, wood: true, stockWood: false, compact: true }),
  'military-rifle': buildMilitaryRifle,
  'heavy-rifle': () => buildAR({ body: 'polyTan', stock: 'telescopic', stockMat: 'polyTan', handguard: 'tan', barrelLen: 0.36, handguardLen: 0.24, caliber: '762', magMat: 'steelDk', muzzle: 'brake', redDot: true }),

  'mg': () => buildMG({ barrelLen: 0.42, mat: 'steelDk', magType: 'box', heatShield: true, carry: true, stockMat: 'polymer' }),
  'combat-mg': () => buildMG({ barrelLen: 0.38, mat: 'steelDk', magType: 'box', heatShield: true, carry: true, stockMat: 'polymer2' }),
  'gusenberg-sweeper': buildGusenberg,
  'unholy-hellbringer': buildHellbringer,

  'sniper-rifle': () => buildSniper({ stockMat: 'polyOD', barrelLen: 0.66 }),
  'heavy-sniper': () => buildSniper({ stockMat: 'polymer2', barrelLen: 0.72, heavy: true, semi: false }),
  'marksman-rifle': buildMarksmanRifle,
  'precision-rifle': () => buildSniper({ stockMat: 'polymer2', barrelLen: 0.62, bullpup: true }),

  'rpg': buildRPG,
  'grenade-launcher': buildGrenadeLauncher,
  'minigun': buildMinigun,
  'firework-launcher': buildFireworkLauncher,
  'homing-launcher': buildHomingLauncher,
  'railgun': buildRailgun,
  'compact-grenade-launcher': buildCompactGL,
};

export const BUILDABLE_IDS = Object.keys(BUILDERS);

export function defaultHoldPose(weapon) {
  if (!weapon) return 'none';
  if (weapon.holdPose) return weapon.holdPose;
  if (weapon.cat === 'pistol') return 'pistol';
  return 'long';
}

export function buildWeapon(weaponId) {
  const def = WEAPON_BY_ID[weaponId];
  if (!def) throw new Error('unknown weapon: ' + weaponId);
  const builder = BUILDERS[weaponId];
  if (!builder) throw new Error('no builder for weapon: ' + weaponId);
  const built = builder();
  const { group, parts } = built;
  group.name = 'weapon-' + weaponId;
  group.userData.weaponId = weaponId;
  const anim = { pose: defaultHoldPose(def), muzzleZ: parts.muzzlePoint.position.z, slideTravel: 0, boltTravel: 0, pumpTravel: 0, magDrop: 0.15, ...(group.userData.anim || {}) };
  group.userData.anim = anim;
  // 각 가동 부품의 초기 위치 저장 (애니메이션 복원용)
  for (const k of ['slide', 'bolt', 'pump', 'mag', 'cylinder', 'barrelCluster', 'rocket', 'breakAction', 'cell', 'ramrod', 'trigger']) {
    const o = parts[k];
    if (o) o.userData.home = { x: o.position.x, y: o.position.y, z: o.position.z, rx: o.rotation.x, ry: o.rotation.y, rz: o.rotation.z };
  }
  const meta = {
    ...def, anim,
    muzzleLocal: parts.muzzlePoint.position.toArray(),
    ejectLocal: parts.ejectPoint.position.toArray(),
  };
  return { group, parts, meta };
}

// 무기 지오메트리 해제 (재질·텍스처는 공유 캐시라 유지)
export function disposeWeapon(built) {
  if (!built?.group) return;
  built.group.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
}

// 무기 외형 치수(미터) — 쇼룸 카메라 프레이밍용
export function weaponSize(built) {
  const box3 = new T.Box3().setFromObject(built.group);
  const size = new T.Vector3(); box3.getSize(size);
  const center = new T.Vector3(); box3.getCenter(center);
  return { size, center, min: box3.min, max: box3.max };
}

export { WEAPONS, WEAPON_BY_ID, WEAPON_CATEGORIES, CATEGORY_BY_ID };

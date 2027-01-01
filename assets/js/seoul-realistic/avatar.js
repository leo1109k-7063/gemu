// 🧍 구체적 스킨 아바타 v5 — 통합형 얼굴, 절차적 PBR 의복 및 IK 보행
// 플레이어와 NPC가 동일한 아바타·의상 시스템을 공유한다. (wardrobe.js 카탈로그 + 공유 지오메트리/재질 캐시)
import * as T from '../landing/vendor/three.module.min.js';
import { torsoSurface, neckSurface, skirtSurface, armSurface, legSurface,
  makeFlex, handSurface, fingerSurface, shoeSurface, reducedSurface, pantsPanel, makePantsFlex,
  jacketPanel, jacketLapel, tailoredNeck, tailoredHem, tailoredPocket, zipperBand, zipperTeeth,
  tailorSeam, tailoredTie, tieKnot, crossbodyStrap, backpackStrap } from './human-geometry.js?v=20261228human4fix3';
import { identity, realisticHead, faceMaps, bodyMaps, realisticEar, earBack, scalpHair, hairStrands, hairMaps, longHair, tiedHair } from './human-face-v4.js?v=20261231face5';
import {
  SKIN_BY_ID, SKIN_TONES, HAIR_BY_ID, TOP_BY_ID, BOTTOM_BY_ID, SHOE_BY_ID, ACC_BY_ID,
  AVATAR_PRESET_DEFS, presetOutfit, randomOutfit, outfitSummary,
} from './wardrobe.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix=(a,b,t)=>a+(b-a)*t;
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

const fabricMicroCache=new Map();
function microFabric(fabric){
  if(fabricMicroCache.has(fabric))return fabricMicroCache.get(fabric);
  const W=192,H=192, arr=new Uint8Array(W*H*4);
  const leather=fabric==='leather',knit=fabric==='knit',denim=fabric==='denim'||fabric==='suit',rib=fabric==='corduroy';
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    let n=((Math.imul(x+71,374761393)^Math.imul(y+89,668265263))>>>0);n=Math.imul(n^(n>>>13),1274126177);const rand=((n^(n>>>16))>>>0)/4294967295;
    const weave=leather?Math.sin(x*.7+Math.sin(y*.9))*Math.cos(y*.92+Math.sin(x*.4)):
      knit?.75*Math.sin(x*Math.PI/5)*Math.cos(y*Math.PI/3):rib?Math.cos(x*TAU/8):denim?.65*Math.sin((x+y)*TAU/5)+.20*Math.cos((x-y)*TAU/3):Math.sin(x*TAU/3)*Math.cos(y*TAU/3);
    let val=Math.round(128+weave*27+(rand-.5)*32);const i=(y*W+x)*4;arr[i]=arr[i+1]=arr[i+2]=val;arr[i+3]=255;
  }
  const t=new T.DataTexture(arr,W,H,T.RGBAFormat);t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true;
  fabricMicroCache.set(fabric,t);return t;
}
function clothMat(fabric,colorHex) {
  const leather=fabric==='leather', rough=leather?.43:fabric==='knit'?.91:fabric==='suit'?.77:.83;
  const fabricColor=new T.Color(colorHex);
  return cachedMat('cl4|'+fabric+'|'+colorHex,()=>new T.MeshPhysicalMaterial({map:tileTex(fabric),color:fabricColor,vertexColors:true,
    roughness:rough,metalness:0,bumpMap:microFabric(fabric),bumpScale:leather?.00050:fabric==='knit'?.0012:.00072,
    sheen:leather?0:.16,sheenColor:new T.Color(0x767474),sheenRoughness:.85,specularIntensity:leather?.50:.30}));
}
function skinMat(tone) {
  const s=SKIN_BY_ID[tone]||SKIN_TONES[2], tex=bodyMaps();
  return cachedMat('sk4|'+tone,()=>new T.MeshPhysicalMaterial({color:s.color,map:tex.map,roughness:.64,bumpMap:tex.bump,bumpScale:.00022,metalness:0,ior:1.43,specularIntensity:.38}));
}
function faceMat(tone,variant,beard=false,closed=false) {
  const s=SKIN_BY_ID[tone]||SKIN_TONES[2];
  return cachedMat('face5|'+tone+'|'+variant+'|'+beard+'|'+closed,()=>{
    const tex=faceMaps(variant,beard,s.color,s.lip,closed);
    // Absolute skin colour in the atlas; no metallic shine or noisy pore bump.
    return new T.MeshStandardMaterial({color:0xffffff,map:tex.map,roughness:.86,metalness:0});
  });
}
function earMat(tone){
  const s=SKIN_BY_ID[tone]||SKIN_TONES[2];
  return cachedMat('ear5|'+tone,()=>new T.MeshStandardMaterial({color:s.color,vertexColors:true,roughness:.84,metalness:0,side:T.DoubleSide}));
}
function hairMat(color) {return cachedMat('hr4|'+color,()=>new T.MeshPhysicalMaterial({color,vertexColors:true,roughness:.71,metalness:0,specularIntensity:.24,anisotropy:.20,side:T.DoubleSide}));}
function hairShellMat(color) {const maps=hairMaps();return cachedMat('hs4|'+color,()=>new T.MeshPhysicalMaterial({color,vertexColors:true,map:maps.map,bumpMap:maps.bump,bumpScale:.00043,roughness:.67,metalness:0,specularIntensity:.30,anisotropy:.22,side:T.DoubleSide}));}
const lodMaterialCache=new WeakMap();
function lodMaterial(mat,tier){
  if(tier>=3||!mat.isMeshPhysicalMaterial)return mat;
  let info=lodMaterialCache.get(mat);if(!info){info={};lodMaterialCache.set(mat,info);}
  if(info[tier])return info[tier];
  const m=new T.MeshStandardMaterial({color:mat.color,map:mat.map,roughness:mat.roughness,metalness:mat.metalness,
    vertexColors:mat.vertexColors,side:mat.side,transparent:mat.transparent,opacity:mat.opacity,depthWrite:mat.depthWrite,
    roughnessMap:tier===2?mat.roughnessMap:null,bumpMap:tier===2?mat.bumpMap:null,bumpScale:mat.bumpScale*.7});
  info[tier]=m;return m;
}
function detailMat(color) { return cachedMat(`dt|${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.05 })); }
function metalMat(color = 0xc9ccd0) { return cachedMat(`mt|${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.85 })); }
function shoeMat(style, color) {
  const leather = style === 'chelsea_boots' || style === 'dress_shoes';
  return cachedMat(`sh|${style}|${color}`, () => new T.MeshStandardMaterial({ color,vertexColors:true,roughness:leather?.47:.74,metalness:0,bumpMap:microFabric(leather?'leather':'solid'),bumpScale:.00040 }));
}
function soleMat(color) { return cachedMat(`so|${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.85,vertexColors:true })); }
function lensMat(color, dark) {
  return cachedMat(`ln|${color}|${dark ? 1 : 0}`, () => new T.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.35, transparent: true, opacity: dark ? 0.9 : 0.34, depthWrite: false }));
}
function eyeWhiteMat() { return cachedMat('eyeW', () => new T.MeshStandardMaterial({ color: 0xe4dfd8, roughness: 0.4, side:T.DoubleSide })); }
function irisMat(color) { return cachedMat(`iris|${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.34, side:T.DoubleSide })); }
function pupilMat() { return cachedMat('pupil', () => new T.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.3, side:T.DoubleSide })); }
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
  const pos = [], nor = [], uvs = [], cols = [];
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
      cols.push(1, 1, 1);
    }
    src.dispose();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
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
  const style=len<.08?'crop':r>=.155?'oversized':r<=.14?'vest':'tee';
  return [C(torsoSurface(style),0,0,0)];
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
      B(0.106, 0.014, 0.042, 0, -0.012, 0.118, -0.08, 0, 0), B(0.102, 0.014, 0.036, 0, 0.014, 0.060),
      B(0.094, 0.014, 0.032, 0, 0.011, -0.046), B(0.014, 0.085, 0.016, 0.048, -0.02, -0.008), B(0.014, 0.085, 0.016, -0.048, -0.02, -0.008),
    ];
    sole = [B(0.108, 0.026, 0.27, 0, -0.095, 0.05)];
    skin = null;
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
    C(TOR(0.025,0.003,8,24),-.04,.052,.108,1.10,.80,1), C(TOR(0.025,0.003,8,24),.04,.052,.108,1.10,.80,1),
    B(0.024, 0.012, 0.008, 0, 0.06, 0.108),
    B(0.008, 0.01, 0.11, -0.099, 0.056, 0.055), B(0.008, 0.01, 0.11, 0.099, 0.056, 0.055),
  ]),
  wayfarerLens: () => merged('acc_wf_lens', [S(.025,-.04,.052,.1085,1.04,.76,.10),S(.025,.04,.052,.1085,1.04,.76,.10)]),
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
  headphones: () => merged('acc_headphones4', [
    C(TOR(0.122, 0.012, 8, 18, Math.PI), 0, 0.062, 0),
    S(0.044, -0.101, 0.030, 0, 0.52, 1.0, 1.0), S(0.044, 0.101, 0.030, 0, 0.52, 1.0, 1.0),
    B(0.012, 0.05, 0.02, -0.101, 0.062, 0), B(0.012, 0.05, 0.02, 0.101, 0.062, 0),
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
  crossbodyBag: () => merged('acc_cb_bag4', [B(0.078, 0.19, 0.21, -0.19, -0.06, 0.02, 0, 0, 0.05), B(0.084, 0.065, 0.22, -0.186, 0.015, 0.02, 0, 0, 0.05)]),
  backpack: () => merged('acc_backpack', [
    B(0.26, 0.33, 0.15, 0, 0.17, -0.195), B(0.19, 0.09, 0.05, 0, 0.28, -0.275),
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
   무기 파지용 2본 IK (가슴 로컬 좌표: 어깨→팔꿈치 0.29m, 팔꿈치→손바닥 0.34m)
   ===================================================================== */
const _ikD = new T.Vector3(), _ikP = new T.Vector3(), _ikU = new T.Vector3(), _ikL = new T.Vector3();
const _ikW = new T.Vector3(), _ikY = new T.Vector3(), _ikX = new T.Vector3();
const _ikM = new T.Matrix4(), _ikQ = new T.Quaternion(), _ikQ2 = new T.Quaternion(), _ikE = new T.Euler();
const _ikT = new T.Vector3();
function solveArmIK(shoulder, elbow, wrist, target, pole, k) {
  if (k <= 0.001) return;
  const S = shoulder.position, L1 = 0.29, L2 = 0.34;
  _ikD.copy(target).sub(S);
  let L = _ikD.length();
  if (L < 1e-4) return;
  _ikD.multiplyScalar(1 / L);
  L = clamp(L, 0.07, L1 + L2 - 0.008);
  _ikT.copy(S).addScaledVector(_ikD, L);
  const cosA = clamp((L1 * L1 + L * L - L2 * L2) / (2 * L1 * L), -1, 1);
  const A = Math.acos(cosA);
  _ikP.copy(pole); _ikP.addScaledVector(_ikD, -_ikP.dot(_ikD));
  if (_ikP.lengthSq() < 1e-6) _ikP.set(1, -1, 0).addScaledVector(_ikD, -_ikD.x);
  _ikP.normalize();
  _ikU.copy(_ikD).multiplyScalar(Math.cos(A)).addScaledVector(_ikP, Math.sin(A)).normalize();
  _ikL.copy(_ikT).sub(S).addScaledVector(_ikU, -L1).normalize();
  const cb = clamp(_ikU.dot(_ikL), -1, 1);
  const b = Math.acos(cb);
  _ikW.copy(_ikL).addScaledVector(_ikU, -cb);
  if (_ikW.lengthSq() < 1e-6) _ikW.set(0, 0, 1);
  _ikW.normalize();
  _ikY.copy(_ikU).multiplyScalar(-1);
  _ikX.crossVectors(_ikY, _ikW).normalize();
  _ikM.makeBasis(_ikX, _ikY, _ikW);
  _ikQ.setFromRotationMatrix(_ikM);
  shoulder.quaternion.slerp(_ikQ, k);
  _ikQ2.setFromEuler(_ikE.set(-b, 0, 0));
  elbow.quaternion.slerp(_ikQ2, k);
  _ikQ2.identity();
  wrist.quaternion.slerp(_ikQ2, k);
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
  const neck = new T.Group(); neck.position.y = 0.14; chest.add(neck);
  const head = new T.Group(); head.position.set(0, 0.100, 0.005); neck.add(head);
  const shoulderL = new T.Group(); shoulderL.position.set(-0.187, 0.087, 0); chest.add(shoulderL);
  const shoulderR = new T.Group(); shoulderR.position.set(0.187, 0.087, 0); chest.add(shoulderR);
  const elbowL = new T.Group(); elbowL.position.y = -0.29; shoulderL.add(elbowL);
  const elbowR = new T.Group(); elbowR.position.y = -0.29; shoulderR.add(elbowR);
  const wristL = new T.Group(); wristL.position.y = -0.26; elbowL.add(wristL);
  const wristR = new T.Group(); wristR.position.y = -0.26; elbowR.add(wristR);
  const weaponMount = new T.Group(); weaponMount.name = 'weaponMount'; chest.add(weaponMount);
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

  const detailNodes = [], flexNodes = [], fingers = [];
  let faceNode=null, faceClosed=false;
  let lod=3;
  let swingK = 1;
  let lastDesc = null;

  function clearAnchors() {
    for (const k in anchors) {
      const a = anchors[k];
      while (a.children.length) { const child=a.children[0]; child.traverse(n=>{ if(n.isSkinnedMesh) n.skeleton?.dispose(); }); a.remove(child); }
    }
    detailNodes.length = 0; flexNodes.length = 0; fingers.length = 0; faceNode=null; faceClosed=false;
  }
  function add(anchor, geo, mat, o = {}) {
    const m = new T.Mesh(geo, mat);
    if (o.x !== undefined || o.y !== undefined || o.z !== undefined) m.position.set(o.x || 0, o.y || 0, o.z || 0);
    if (o.rx || o.ry || o.rz) m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    if (o.sx !== undefined || o.sy !== undefined || o.sz !== undefined) m.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    m.userData.highMaterial=mat;
    if(geo.userData.grid&&!geo.morphAttributes?.position?.length){m.userData.highGeometry=geo;}
    anchor.add(m);
    if (o.detail) detailNodes.push(m);
    return m;
  }
  function flex(anchor, geometry, material, joint, follow) {
    const f=makeFlex(geometry,material,joint);
    f.mesh.userData.highMaterial=material;f.mesh.userData.highGeometry=geometry;
    anchor.add(f.mesh); flexNodes.push({bone:f.bone,follow});
    return f.mesh;
  }

  /* ---------- 의상 적용 ---------- */
  function applyOutfit(desc) {
    lastDesc = desc;
    clearAnchors();
    const f = desc.frame === 'f';
    const heightK = clamp((desc.height || 1.75) / 1.705, 0.9, 1.15);
    const buildW = desc.build === 'slim' ? 0.9 : desc.build === 'sturdy' ? 1.1 : 1.0;
    const frameW = (f ? 0.9 : 1.0) * buildW;
    model.scale.set(frameW, heightK, frameW);
    // Preserve head breadth across body builds (no exaggerated squash).
    head.scale.set((f?.975:1)/frameW,0.955,(f?.975:1)/frameW);
    neck.scale.set(1,1,1);
    hips.scale.set(f ? 0.97 : 1, 1, f ? 0.98 : 1);
    chest.scale.set(1, 1, 1);
    shoulderL.position.x = -0.181;
    shoulderR.position.x = 0.181;
    hipL.position.x = -0.092;
    hipR.position.x = 0.092;

    const skin = SKIN_BY_ID[desc.skin] || SKIN_TONES[2];
    const mSkin = skinMat(skin.id), mHair = hairMat(desc.hair.color);
    const topDef = TOP_BY_ID[desc.top.id] || TOP_BY_ID.tee;
    const bottomDef = BOTTOM_BY_ID[desc.bottom.id] || BOTTOM_BY_ID.slim_jeans;
    const shoeDef = SHOE_BY_ID[desc.shoes.id] || SHOE_BY_ID.canvas_sneakers;
    const D = dg();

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
    const coreStyle=mainKey==='crop_main'?'crop':mainKey==='vest_main'?'vest':mainKey==='oversized_main'?'oversized':mainKey==='trench_main'||mainKey==='longcoat_main'?'coat':mainKey==='blazer_main'?'blazer':['vice_jacket','bomber','denim_jacket','leather_biker','track_jacket'].includes(topId)?'jacket':'tee';
    const frame=f?'f':'m';
    add(anchors.spine,torsoSurface(coreStyle,frame),mTop);
    const seamColor=new T.Color(desc.top.color).multiplyScalar(.54);
    const seamMat=cachedMat('seam4|'+desc.top.color,()=>new T.MeshStandardMaterial({color:seamColor,roughness:.93,side:T.DoubleSide}));
    const topDetails=topDef.detail||{};
    if(coreStyle!=='vest')for(const side of [-1,1])add(anchors.spine,tailorSeam(coreStyle,frame,'shoulder',side),seamMat,{detail:true});
    if(['jacket','blazer','coat'].includes(coreStyle)){
      for(const side of [-1,1])add(anchors.spine,tailorSeam(coreStyle,frame,'front',side),seamMat,{detail:true});
    }
    if(desc.top.inner!=null && (topDetails.lapel||topDetails.innerV||topId==='knit_vest'))
      add(anchors.spine,jacketPanel(coreStyle,frame,'inner'),mInner);
    if(topDetails.lapel) for(const side of [-1,1]){
      const m=cachedMat('lapel4|'+desc.top.color+'|'+desc.top.fabric,()=>new T.MeshStandardMaterial({map:tileTex(desc.top.fabric),color:new T.Color(desc.top.color).multiplyScalar(.82),roughness:.74,side:T.DoubleSide}));
      add(anchors.spine,jacketLapel(coreStyle,frame,side),m,{detail:true});
    }
    if(desc.top.tie){
      if(topDef.bowtie)add(anchors.spine,D.bowtie(),mTie,{detail:true});
      else{add(anchors.spine,tailoredTie(coreStyle,frame),mTie,{detail:true});add(anchors.spine,tieKnot(coreStyle,frame),mTie,{detail:true});}
    }
    if(topDetails.tail==='long')add(anchors.hips,skirtSurface(true,false),mTop);
    // 디테일
    if(topDef.detail?.hood){
      const hood=merged('folded_hood_real',[S(.105,0,.321,-.090,1.08,.55,.73),C(TOR(.078,.022,8,26,Math.PI),0,.361,-.078,1,1,1,Math.PI/2,0,Math.PI)]);
      add(anchors.spine,hood,mTop);
      add(anchors.spine,merged('hood_drawstrings_real',[C(CYL(.0025,.0025,.125,8),-.038,.297,.107,1,1,1,0,0,.09),C(CYL(.0025,.0025,.115,8),.038,.303,.107,1,1,1,0,0,-.09)]),mDark,{detail:true});
    }
    if (topDef.detail?.kangaroo) add(anchors.spine, D.kangaroo(), mTop, { sy:.82,sz:.36,z:.003,detail: true });
    if(topDef.detail?.hem) add(anchors.spine,tailoredHem(coreStyle,frame),mTop,{detail:true});
    if(topDetails.zip){
      add(anchors.spine,zipperBand(coreStyle,frame),seamMat,{detail:true});
      add(anchors.spine,zipperTeeth(coreStyle,frame),mZip,{detail:true});
    }
    if(topDetails.pockets)for(const side of [-1,1])add(anchors.spine,tailoredPocket(coreStyle,frame,side,topId==='denim_jacket'),seamMat,{detail:true});
    if (topDef.detail?.buttons) add(anchors.spine, D.buttons3(), mZip, { sx:.60,sy:1,sz:.50,z:.007,detail: true });
    if(topDetails.collar||['tee','striped_tee','polo','knit_sweater','track_jacket','vice_jacket'].includes(topId))add(anchors.spine,tailoredNeck(coreStyle,frame,topId==='polo'?'polo':topId==='oversized_hood'?'hood':'round'),mTop,{detail:true});
    if (topDef.detail?.belt) add(anchors.spine, D.belt(), mAccent, { detail: true });
    if (topDef.detail?.buckle) add(anchors.spine, D.buckle(), mZip, { detail: true });
    if (topId === 'crop_top') add(anchors.spine, D.waist_skin(), mSkin, { detail: true });

    /* ===== 목·머리 ===== */
    add(anchors.chest, neckSurface(), mSkin);
    const variant=identity(desc);
    // The whole visible face, including eyes, brows, nose openings and lips, is on
    // one continuous surface. Only the ears and hair have their own geometry.
    const face=add(anchors.head,realisticHead(variant),faceMat(skin.id,variant,!!desc.beard));
    face.name='human-face-integrated-v5';
    face.userData.faceVariant=variant;face.userData.highFace=face.geometry;
    face.userData.closedMaterial=()=>faceMat(skin.id,variant,!!desc.beard,true);
    faceNode=face;
    for(const side of [-1,1]){
      add(anchors.head,earBack(variant,side),mSkin);
      add(anchors.head,realisticEar(variant,side),earMat(skin.id),{detail:true});
    }
    const hat=(desc.accessories||[]).find(a=>a.slot==='head');
    const covered=hat&&['baseball_cap','beanie','bucket_hat'].includes(hat.id);
    const style=desc.hair.style;
    const scalp=covered?'buzz':style;
    add(anchors.head,scalpHair(scalp,variant),hairShellMat(desc.hair.color));
    if(['curly','spiky','mohawk'].includes(scalp))add(anchors.head,hairStrands(scalp,variant),mHair,{detail:true});
    if(['bob','long_straight','wavy_medium'].includes(style))add(anchors.head,longHair(style,variant),hairShellMat(desc.hair.color));
    if(['bun','tied','twin_tails'].includes(style))for(const g of tiedHair(style,variant))add(anchors.head,g,hairShellMat(desc.hair.color));
    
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
        add(anchors.spine, crossbodyStrap(coreStyle,frame,false), detailMat(0x15171b), { detail: true });
        add(anchors.spine, crossbodyStrap(coreStyle,frame,true), detailMat(0x15171b), { detail: true });
        add(anchors.spine, ACC_GEO.crossbodyBag(), clothMat('leather', a.color), { detail: true });
      } else if (a.id === 'backpack') {
        add(anchors.spine, ACC_GEO.backpack(), clothMat('solid', a.color), { detail: true });
        const mStrap = clothMat('solid', a.color);
        add(anchors.spine, backpackStrap(coreStyle, frame, -1), mStrap, { detail: true });
        add(anchors.spine, backpackStrap(coreStyle, frame, 1), mStrap, { detail: true });
      }
    }

    /* ===== 팔 ===== */
    function buildArm(side, shA, elA, wrA) {
      const follow=side<0?elbowL:elbowR;
      flex(shA,armSurface(armSleeve==='long'?'long':'skin',side),armSleeve==='long'?mSleeve:mSkin,.29,follow);
      if(armSleeve==='short')add(shA,armSurface('short',side),mSleeve);
      if(armSleeve==='long')add(elA,ARM_GEO.cuff(),mSleeve,{sx:.71,sz:.72,detail:true});
      if (armExtras.stripeSleeve) {
        add(shA, D.stripe_upper(), mAccent, { x: side * 0.057, y: -0.145, z: 0, sx:.55,sz:.62,detail: true });
        add(elA, D.stripe_fore(), mAccent, { x: side * 0.043, y: -0.13, z: 0, sx:.55,sz:.62, detail: true });
      }
      // Continuous tapered palm and individually shaped, slightly relaxed fingers.
      add(wrA,handSurface(),mSkin,{sx:.88,sz:.9});
      for(let i=0;i<4;i++){
        const x=side*(-.023+i*.015),len=[.049,.058,.060,.050][i],r=[.0071,.0075,.008,.0076][i];
        const digit=add(wrA,fingerSurface(len,r),mSkin,{x,y:-.083+Math.abs(i-1.5)*.002,z:.004,rx:-.18-i*.042,rz:side*(i-1.5)*.028,detail:true});
        fingers.push({mesh:digit,base:digit.rotation.x,side,thumb:false});
      }
      const thumb=add(wrA,fingerSurface(.045,.010),mSkin,{x:side*-.028,y:-.037,z:.011,rx:-.34,rz:-side*.52,detail:true});
      fingers.push({mesh:thumb,base:thumb.rotation.x,side,thumb:true});
    }
    buildArm(-1, anchors.shoulderL, anchors.elbowL, anchors.wristL);
    buildArm(1, anchors.shoulderR, anchors.elbowR, anchors.wristR);
    if (accBySlot.wrist) add(anchors.elbowR, ACC_GEO.watch(), metalMat(accBySlot.wrist.color), { detail: true });

    /* ===== 골반·하의 ===== */
    if(bottomDef.kind==='pants' && topId==='crop_top' && ['slacks','chinos'].includes(bottomDef.id)){
      add(anchors.hips, merged('real_belt', [C(CYL(.151,.154,.026,28),0,.079,0,1,1,.69)]),mDark,{detail:true});
      add(anchors.hips, merged('real_buckle', [B(.037,.023,.007,0,.079,.107)]),mZip,{detail:true});
    }
    if (bottomDef.kind === 'skirt') {
      add(anchors.hips, skirtSurface(bottomDef.len==='long',bottomDef.pleat), clothMat(desc.bottom.fabric, desc.bottom.color));
    }
    const mBottom = clothMat(desc.bottom.fabric, desc.bottom.color);
    const mBottomAccent = clothMat('solid', bottomDef.accent ?? 0xffffff);

    function buildLeg(side, hpA, knA, anA) {
      const knee=side<0?kneeL:kneeR;
      const pants=bottomDef.kind==='pants';
      if(!pants)flex(hpA,legSurface('skin'),mSkin,.42,knee);
      if(pants||bottomDef.kind==='shorts'){
        const geometry=pantsPanel(side,bottomDef.id,!pants),f=makePantsFlex(geometry,mBottom,side);
        f.mesh.userData.highMaterial=mBottom;f.mesh.userData.highGeometry=geometry;
        anchors.hips.add(f.mesh);flexNodes.push({bone:f.hip,follow:side<0?hipL:hipR},{bone:f.knee,follow:knee});
      }
      if (pants) {
        if (bottomDef.detail?.cargo) add(hpA, LEG_GEO.cargoPocket(), mBottom, { x: side * 0.086, y: -0.20, z: 0.01, sx:.68,sy:.87,sz:.8,detail: true });
        if (bottomDef.detail?.stripe) {
          add(hpA, D.stripe_fore(), mBottomAccent, { x: side * 0.081, y: -0.21, z: 0, sx:.45,sz:.58,detail: true });
          add(knA, D.stripe_fore(), mBottomAccent, { x: side * 0.055, y: -0.215, z: 0,sx:.45,sz:.52, detail: true });
        }
      }
      const style=shoeDef.id;
      if(style==='sandals'){
        const sg=shoeGeos(style);
        add(anA,shoeSurface(style,false,side),mSkin);
        add(anA,sg.main,shoeMat(style,desc.shoes.color));
      }else{
        add(anA,shoeSurface(style,false,side),shoeMat(style,desc.shoes.color));
        if(['hightop_sneakers','running_shoes','canvas_sneakers','dress_shoes'].includes(style)){
          const laces=[];
          for(let i=0;i<4;i++)laces.push(B(.054-i*.004,.003,.006,0,.017-i*.006,.038+i*.014,0,0,(i%2?.08:-.08)));
          add(anA,merged('laces-real',laces),detailMat(desc.shoes.accent??0xd5d2ce),{detail:true});
        }
      }
      add(anA,shoeSurface(style,true,side),soleMat(desc.shoes.sole));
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
    if(lod<3)setLOD(lod);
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
    lod=level;
    const show=level>=2;
    for(const n of detailNodes)n.visible=show;
    faceClosed=false;
    model.traverse(n=>{
      const d=n.userData;
      if(d.highFace) n.geometry=level>=3?d.highFace:level===2?(d.medGeometry||=reducedSurface(d.highFace,2)):(d.lowFace||=realisticHead(d.faceVariant,true));
      else if(d.highGeometry) n.geometry=level>=3?d.highGeometry:level===2?(d.medGeometry||=reducedSurface(d.highGeometry,2)):(d.lowGeometry||=reducedSurface(d.highGeometry,3));
      if(d.highMaterial)n.material=lodMaterial(d.highMaterial,level);
    });
  }

  /* ---------- 애니메이션 ---------- */
  let t = 0, lean = 0, prevYaw = 0, holdK = 0, wasGround=true, landing=0;
  // 팔꿈치 힌트(pole vector): 오른팔은 아래·약간 바깥, 왼팔은 아래·왼쪽
  const poleR = new T.Vector3(0.5, -1, -0.22), poleL = new T.Vector3(-0.62, -1, 0.05);
  const holdTargetR = new T.Vector3(), holdTargetL = new T.Vector3();
  const _ikEpos = new T.Vector3(), _ikBdir = new T.Vector3(), _ikWrist = new T.Vector3(), _ikNl = new T.Vector3(), _ikQie = new T.Quaternion();
  // 그립 지점으로 IK를 풀고, 손목은 0.075m 뒤로 물려 손바닥 중심이 그립에 오게 한 뒤
  // 손바닥(+Z)이 무기 쪽 방향(palmN)을 향하도록 손목을 비틀어 준다.
  function aimArm(sh, el, wr, target, pole, palmN) {
    const k = holdK;
    solveArmIK(sh, el, wr, target, pole, k);
    _ikEpos.set(0, -0.29, 0).applyQuaternion(sh.quaternion).add(sh.position);
    _ikBdir.copy(target).sub(_ikEpos);
    if (_ikBdir.lengthSq() < 1e-6) return;
    _ikBdir.normalize();
    _ikWrist.copy(target).addScaledVector(_ikBdir, -0.075);
    solveArmIK(sh, el, wr, _ikWrist, pole, k);
    if (palmN) {
      _ikQie.copy(sh.quaternion).multiply(el.quaternion).invert();
      _ikNl.set(palmN[0], palmN[1], palmN[2]).applyQuaternion(_ikQie);
      const a = Math.atan2(_ikNl.x, _ikNl.z);
      _ikQ2.setFromEuler(_ikE.set(0, a, 0));
      wr.quaternion.slerp(_ikQ2, k);
    }
  }
  const joints=[hips,spine,chest,head,shoulderL,shoulderR,elbowL,elbowR,wristL,wristR,hipL,hipR,kneeL,kneeR,ankleL,ankleR];
  const previous=new Float32Array(joints.length*3);
  
  let current = 'vice';

  function update(dt, m = {}) {
    t += dt;
    const oldY=hips.position.y;
    for(let i=0;i<joints.length;i++){const r=joints[i].rotation;previous[i*3]=r.x;previous[i*3+1]=r.y;previous[i*3+2]=r.z;}

    const moving = !!m.moving, running = !!m.running, onGround = m.onGround !== false;
    const speedK = clamp((m.speed || 0) / 11, 0, 1.3);
    const phase = m.phase || 0;
    const airborne = !onGround;
    if (onGround && !wasGround && !m.swim) landing=.20;
    wasGround=onGround; landing=Math.max(0,landing-dt);
    // Reset transient axes (seated, IK and previous movement must not leak into the next pose).
    for (const j of joints) j.rotation.set(0,0,0);
    let armAmp = 0, bob = 0;

    if (m.swim) {
      const w=m.moving?Math.sin(phase):Math.sin(t*2)*.35;
      model.rotation.x=m.moving?Math.PI*.35:.12;
      hips.position.y=.96; spine.rotation.x=-.16; head.rotation.x=-.35;
      shoulderL.rotation.set(-1.1+w*.95,0,-.33); shoulderR.rotation.set(-1.1-w*.95,0,.33);
      elbowL.rotation.x=-.45;elbowR.rotation.x=-.45;
      hipL.rotation.x=w*.28; hipR.rotation.x=-w*.28;
      kneeL.rotation.x=.28; kneeR.rotation.x=.28;
    } else if (airborne) {
      const up = clamp((m.vy || 0) / 12, -1, 1);
      hipL.rotation.x = -0.42 - up * 0.12; hipR.rotation.x = -0.12 + up * 0.2;
      kneeL.rotation.x = 0.9; kneeR.rotation.x = 0.45;
      shoulderL.rotation.x = -0.7 - up * 0.3; shoulderR.rotation.x = -0.7 - up * 0.3;
      shoulderL.rotation.z = -0.45; shoulderR.rotation.z = 0.45;
      elbowL.rotation.x = -0.55; elbowR.rotation.x = -0.55;
      hipL.rotation.z = 0; hipR.rotation.z = 0;
      hips.rotation.y=0;hips.rotation.z=0;ankleL.rotation.x=-.15;ankleR.rotation.x=-.10;
      hips.position.y = 0.98;
      spine.rotation.x = 0.08; spine.rotation.z = 0; spine.rotation.y = 0;
      chest.rotation.y = 0;
      head.rotation.x = -0.06; head.rotation.y = 0; head.rotation.z = 0;
    } else if (moving) {
      const run = running || speedK > 0.75;
      const cycle=((phase/TAU)%1+1)%1,sp=Math.sin(phase),cp=Math.cos(phase);
      const stride=(run?clamp((m.speed||4.8)*.085+.08,.30,.57):.30)*swingK,stance=run?.47:.62;
      const standY=run?.916:.952;
      bob=run?.028:.012;
      hips.position.y=standY+bob*(.35+.65*Math.abs(Math.cos(phase)));
      const foot=(offset,hip,knee,ankle)=>{
        const q=(cycle+offset)%1;
        let z,lift=0,pitch=0;
        if(q<stance){
          const u=q/stance;z=mix(stride,-stride,u);
          pitch=-.18*Math.exp(-((u/.18)**2))+.29*Math.exp(-(((u-1)/.18)**2));
        }else{
          const u=(q-stance)/(1-stance);z=mix(-stride,stride,u*u*(3-2*u));
          lift=(run?.21:.095)*Math.sin(u*Math.PI)**1.25;
          pitch=.30*(1-u)-.18*u;
        }
        const down=hips.position.y-.02-.110-lift-.08*Math.abs(Math.sin(pitch));
        const L1=.42,L2=.43,maxD=L1+L2-.0007,dist=Math.min(maxD,Math.hypot(down,z));
        const a=Math.atan2(-z,down),k=Math.acos(clamp((dist*dist-L1*L1-L2*L2)/(2*L1*L2),-1,1));
        hip.rotation.x=a-Math.atan2(L2*Math.sin(k),L1+L2*Math.cos(k));
        knee.rotation.x=k;ankle.rotation.x=pitch-hip.rotation.x-k;
        hip.rotation.z=(hip===hipL?-.015:.015)+.012*cp;knee.rotation.y=0;
      };
      foot(0,hipL,kneeL,ankleL);foot(.5,hipR,kneeR,ankleR);
      armAmp=run?.60:.34;
      shoulderL.rotation.x = sp * armAmp;
      shoulderR.rotation.x = -sp * armAmp;
      shoulderL.rotation.z = -0.10 - (run ? 0.06 : 0);
      shoulderR.rotation.z = 0.10 + (run ? 0.06 : 0);
      elbowL.rotation.x = -(run ? 0.9 : 0.35) - Math.max(0, sp) * (run ? 0.5 : 0.15);
      elbowR.rotation.x = -(run ? 0.9 : 0.35) - Math.max(0, -sp) * (run ? 0.5 : 0.15);
      elbowL.rotation.z = 0; elbowR.rotation.z = 0;

      hips.rotation.y = sp * (run ? 0.12 : 0.07);
      hips.rotation.z = cp * 0.035;
      spine.rotation.x = run ? 0.15 : 0.045;
      spine.rotation.y = -sp * (run ? 0.12 : 0.06);
      spine.rotation.z = 0;
      chest.rotation.y = sp * 0.05;
      wristL.rotation.x=-.08-.1*Math.max(0,sp);wristR.rotation.x=-.08-.1*Math.max(0,-sp);
      head.rotation.x = run ? -0.1 : -0.02;
      head.rotation.y = -sp * 0.04;
      head.rotation.z = 0;
    } else {
      const br = Math.sin(t * 1.7) * 0.5 + 0.5;
      wristL.rotation.z=.035;wristR.rotation.z=-.035;wristL.rotation.x=0;wristR.rotation.x=0;
      const sway = Math.sin(t * 0.7) * 0.5 + 0.5;
      hipL.rotation.x = 0.02; hipR.rotation.x = -0.03;
      hipL.rotation.z = -0.025; hipR.rotation.z = 0.025;
      kneeL.rotation.x = 0.06 + Math.sin(t * 0.8) * 0.012; kneeR.rotation.x = 0.08;
      ankleL.rotation.x = 0; ankleR.rotation.x = 0;
      shoulderL.rotation.x = 0.06 + Math.sin(t * 1.1) * 0.025;
      shoulderR.rotation.x = -0.02 + Math.sin(t * 1.1 + 0.7) * 0.025;
      shoulderL.rotation.z = -0.095 - br * 0.010;
      shoulderR.rotation.z = 0.095 + br * 0.010;
      shoulderL.rotation.y = 0; shoulderR.rotation.y = 0;
      elbowL.rotation.x = -0.13 - Math.sin(t * 1.4) * 0.025;
      elbowR.rotation.x = -0.12 - Math.sin(t * 1.4 + 0.5) * 0.025;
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
    const hold = m.hold;
    holdK += ((hold && hold.active !== false ? 1 : 0) - holdK) * Math.min(1, dt * 12);
    // 무기 장착 중 상체 조준 자세: 왼어깨 전진·흉곽 비틀림, 머리는 정면 유지
    if (holdK > 0.001 && hold && hold.active !== false) {
      spine.rotation.y += 0.05 * holdK;
      chest.rotation.y += 0.13 * holdK;
      chest.rotation.x = 0.02 * holdK;
      head.rotation.y -= 0.16 * holdK;
      shoulderL.position.z = 0.05 * holdK;
      shoulderL.position.x = -0.181 + 0.02 * holdK;
      shoulderR.position.z = -0.02 * holdK;
    } else {
      chest.rotation.x = 0;
      shoulderL.position.z = 0; shoulderL.position.x = -0.181; shoulderR.position.z = 0;
    }
    // ---------- ✊ 맨손 주먹질 (busan6): 왼/오른팔 교대 펀치 스윙 — 어깨 전진·상체 비틀림·리치 후 복귀 ----------
    // m.punch = { active: true, side: +1(오른손) | -1(왼손), t: 0..1 }
    if (m.punch && m.punch.active) {
      const pp = clamp(m.punch.t || 0, 0, 1);
      const side = m.punch.side >= 0 ? 1 : -1;
      // 빠른 뻗기(0~0.34) → 짧은 유지(0.34~0.46) → 완만 복귀(0.46~1)
      let e;
      if (pp < 0.34) e = Math.pow(Math.sin((pp / 0.34) * Math.PI / 2), 1.2);
      else if (pp < 0.46) e = 1;
      else e = Math.cos(((pp - 0.46) / 0.54) * Math.PI / 2);
      // 0~0.16 되감기(팔을 뒤로 살짝 당김) — 임팩트 전 반동
      const wind = pp < 0.16 ? Math.sin((pp / 0.16) * Math.PI) : 0;
      const sh = side > 0 ? shoulderR : shoulderL;
      const el = side > 0 ? elbowR : elbowL;
      const wr = side > 0 ? wristR : wristL;
      const osh = side > 0 ? shoulderL : shoulderR;
      const oel = side > 0 ? elbowL : elbowR;
      // 어깨: 앞으로 수평 뻗기 (음수 rotation.x = 앞쪽 +Z) — 어깨를 앞으로 내밀고 팔꿈치는 살짝 바깥
      sh.rotation.x = sh.rotation.x * (1 - e) + (-1.46 + 0.30 * wind) * e;
      sh.rotation.z = sh.rotation.z * (1 - e) + (side > 0 ? 0.17 : -0.17) * e;
      sh.rotation.y = sh.rotation.y * (1 - e) + (-0.12 * side) * e;
      sh.position.z = 0.13 * e - 0.04 * wind * e; // 어깨를 앞으로 내밀기
      // 팔꿈치: 뻗을 때 살짝 굽힘(자연스러운 잽), 되감기 때 깊이 굽힘
      el.rotation.x = el.rotation.x * (1 - e) + (-0.30 - 0.80 * wind) * e;
      el.rotation.z = 0;
      // 손목: 전완과 일직선 + 손등이 앞을 향하도록 60° 회전(주먹 정면성)
      wr.rotation.x = wr.rotation.x * (1 - e) + (-0.10) * e;
      wr.rotation.y = wr.rotation.y * (1 - e) + (-1.05 * side) * e;
      // 상체 비틀림·전방 리치 + 머리는 정면 유지(반대 보정)
      spine.rotation.y += -0.16 * side * e;
      chest.rotation.y += -0.34 * side * e;
      spine.rotation.x += 0.10 * e;
      head.rotation.y += 0.22 * side * e;
      // 반대팔은 가드 자세로 살짝 올려 방어
      const guard = e * 0.55;
      osh.rotation.x = osh.rotation.x * (1 - guard) + (-0.55) * guard;
      oel.rotation.x = oel.rotation.x * (1 - guard) + (-1.12) * guard;
    }
    // Smooth state transitions, forearm/knee skinning follows the exact same articulated pose.
    if(landing>0 && onGround && !m.swim){
      const k=Math.sin(landing/.20*Math.PI)*.55;
      hips.position.y-=k*.18; hipL.rotation.x-=k*.40; hipR.rotation.x-=k*.40;
      kneeL.rotation.x+=k*.85;kneeR.rotation.x+=k*.85;spine.rotation.x+=k*.22;
    }
    const alpha=1-Math.exp(-Math.max(0,dt)*(moving?23:12));
    for(let i=0;i<joints.length;i++){
      const r=joints[i].rotation,j=i*3;
      r.set(previous[j]+(r.x-previous[j])*alpha,previous[j+1]+(r.y-previous[j+1])*alpha,previous[j+2]+(r.z-previous[j+2])*alpha);
    }
    hips.position.y=oldY+(hips.position.y-oldY)*alpha;
    if(onGround){
      // Keep the lower shoe at ground level to counter the lift caused by knee bends.
      // Uses the same joint hierarchy, not animation-dependent root teleportation.
      const footY=(hip,knee,ankle)=>{
        const h=hip.rotation.x,k=h+knee.rotation.x,p=k+ankle.rotation.x;
        const base=-.02-.42*Math.cos(h)-.43*Math.cos(k);
        return base-.11*Math.cos(p)-Math.max(.19*Math.sin(p),-.08*Math.sin(p));
      };
      const y=-Math.min(footY(hipL,kneeL,ankleL),footY(hipR,kneeR,ankleR));
      const correction=clamp(y-hips.position.y,-.060,.045);
      hips.position.y+=correction*(moving?.91:.90);
    }
    // ---------- 무기 파지 IK (양손이 무기 그립을 정확히 잡도록) ----------
    if (holdK > 0.004 && hold && hold.right && hold.left) {
      holdTargetR.set(hold.right[0], hold.right[1], hold.right[2]);
      holdTargetL.set(hold.left[0], hold.left[1], hold.left[2]);
      aimArm(shoulderR, elbowR, wristR, holdTargetR, poleR, hold.rightN);
      aimArm(shoulderL, elbowL, wristL, holdTargetL, poleL, hold.leftN);
    }
    for(const f of flexNodes)f.bone.rotation.copy(f.follow.rotation);
    const blinkCycle=3.4+(((lastDesc?.hair?.color||0)%17)/16)*2.2;
    const blinkTime=(t+((lastDesc?.hair?.color||0)%11)*.31)%blinkCycle;
    const bt=blinkTime-(blinkCycle-.18),blink=bt<0?0:Math.sin(Math.PI*clamp(bt/.18,0,1))**1.35;
    if(lod>=2){
      // Shared cached open/closed textures, switched only when the brief blink
      // changes state. No overlapping eyelid mesh or independent pupil movement.
      const closed=blink>.43;
      if(faceNode && !faceNode.userData._wOrig && closed!==faceClosed){
        faceNode.material=closed?faceNode.userData.closedMaterial():faceNode.userData.highMaterial;
        faceClosed=closed;
      }
      const held=(lastDesc?.accessories||[]).some(a=>a.slot==='hand');
      const armedHold = holdK > 0.5;
      const punchSide = m.punch && m.punch.active ? (m.punch.side >= 0 ? 1 : -1) : 0;
      for(const f of fingers){
        const grip = f.side>0 && (held||m.phone) ? (f.thumb?.11:.61)
          : (punchSide && f.side === punchSide) ? (f.thumb ? .78 : 1.42)
          : f.side>0 && armedHold ? (f.thumb?.30:.85)
          : f.side<0 && armedHold ? (f.thumb?.26:.80)
          : moving&&running ? (f.thumb?.05:.28) : .035;
        f.mesh.rotation.x=f.base-grip+.025*Math.sin(t*1.2);
      }
    }
    // ---------- 피격 사망·기절·비틀거림 포즈 (GTA 스타일) ----------
    const deadRaw = clamp(m.deadT || 0, 0, 1);
    if (deadRaw > 0) {
      const de = deadRaw * deadRaw * (3 - 2 * deadRaw);
      if (m.deadKind === 'stun' || m.stun) {
        const jitter = Math.sin(t * 55) * 0.05 * (1 - deadRaw * 0.4);
        hips.position.y = Math.max(0.5, hips.position.y - 0.46 * de);
        kneeL.rotation.x = 0.06 + 1.75 * de; kneeR.rotation.x = 0.08 + 1.55 * de;
        hipL.rotation.x = -0.95 * de; hipR.rotation.x = -0.72 * de;
        spine.rotation.x = 0.45 * de + jitter; head.rotation.x = 0.35 * de;
        shoulderL.rotation.x = 0.1 + jitter; shoulderR.rotation.x = 0.1 - jitter;
        shoulderL.rotation.z = -0.3 * de; shoulderR.rotation.z = 0.3 * de;
        elbowL.rotation.x = -0.25; elbowR.rotation.x = -0.25;
        model.position.x = Math.sin(t * 46) * 0.022 * de; model.position.z = Math.cos(t * 39) * 0.016 * de;
      } else {
        // 관절 기반 쓰러짐: 발뒤꿈치를 축으로 상체가 뒤로 넘어가고, 등·골반이 지면에 닿도록
        // 모델을 0.112m 올린 뒤 다리·팔·머리를 관절별로 굽혀 몸을 평평하게 눕힌다.
        const bnc = deadRaw > 0.62 ? Math.sin(Math.min(1, (deadRaw - 0.62) / 0.38) * Math.PI) * 0.032 : 0;
        model.rotation.x = -Math.PI * 0.5 * de;
        model.position.y = 0.112 * de + bnc;
        model.position.z = -0.10 * de;
        model.position.x = 0;
        hips.position.y = mix(hips.position.y, 0.978, de);
        hips.rotation.y = mix(hips.rotation.y, 0.06, de);
        hips.rotation.z = mix(hips.rotation.z, 0.03, de);
        spine.rotation.x = mix(spine.rotation.x, -0.03, de);
        spine.rotation.y = mix(spine.rotation.y, 0.04, de);
        spine.rotation.z = mix(spine.rotation.z, 0.02, de);
        chest.rotation.y = mix(chest.rotation.y, -0.05, de);
        head.rotation.x = mix(head.rotation.x, -0.12, de);
        head.rotation.y = mix(head.rotation.y, 0.12, de);
        head.rotation.z = mix(head.rotation.z, 0.22, de);
        // 왼다리: 무릎 세우고 발바닥을 바닥에
        hipL.rotation.x = mix(hipL.rotation.x, -0.35, de); hipL.rotation.y = mix(hipL.rotation.y, -0.12, de); hipL.rotation.z = mix(hipL.rotation.z, -0.17, de);
        kneeL.rotation.x = mix(kneeL.rotation.x, 0.70, de);
        ankleL.rotation.x = mix(ankleL.rotation.x, 1.22, de);
        // 오른다리: 펴져서 바닥에 누움
        hipR.rotation.x = mix(hipR.rotation.x, -0.06, de); hipR.rotation.y = mix(hipR.rotation.y, 0.08, de); hipR.rotation.z = mix(hipR.rotation.z, 0.10, de);
        kneeR.rotation.x = mix(kneeR.rotation.x, 0.10, de);
        ankleR.rotation.x = mix(ankleR.rotation.x, 1.22, de);
        // 팔: 양옆으로 벌어져 바닥에 (약간 비대칭)
        shoulderL.rotation.x = mix(shoulderL.rotation.x, 0.30, de); shoulderL.rotation.y = mix(shoulderL.rotation.y, 0, de); shoulderL.rotation.z = mix(shoulderL.rotation.z, -1.02, de);
        shoulderR.rotation.x = mix(shoulderR.rotation.x, 0.22, de); shoulderR.rotation.y = mix(shoulderR.rotation.y, 0, de); shoulderR.rotation.z = mix(shoulderR.rotation.z, 0.95, de);
        elbowL.rotation.x = mix(elbowL.rotation.x, -0.30, de); elbowR.rotation.x = mix(elbowR.rotation.x, -0.22, de);
        wristL.rotation.x = mix(wristL.rotation.x, -0.10, de); wristR.rotation.x = mix(wristR.rotation.x, -0.10, de);
      }
    } else {
      model.rotation.x = m.swim?(m.moving?Math.PI*.35:.12):0; model.position.x = 0; model.position.y = 0; model.position.z = 0;
    }
    if (m.hurt > 0 && deadRaw <= 0 && holdK < 0.5) {
      const h = clamp(m.hurt, 0, 1);
      spine.rotation.x -= 0.28 * h; head.rotation.x -= 0.2 * h;
      spine.rotation.z += Math.sin(t * 30) * 0.08 * h;
      shoulderL.rotation.z -= 0.32 * h; shoulderR.rotation.z += 0.32 * h;
    }
    // 방향 전환 기울기
    const yaw = m.facingYaw ?? prevYaw;
    const dy = ((yaw - prevYaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
    prevYaw = yaw;
    const targetLean = clamp(-dy / Math.max(dt, 0.001) * 0.06, -0.22, 0.22) * (moving ? 1 : 0.4);
    lean += (targetLean - lean) * Math.min(1, dt * 8);
    model.rotation.z = lean;
    shadow.visible=!m.swim; shadow.scale.setScalar(airborne ? .86 : 1);
    for(const f of flexNodes)f.bone.rotation.copy(f.follow.rotation);
  }

  // Shared car boarding pose: real player rig, not a replacement showroom mannequin.
  // The timeline is already eased; apply directly to retain door/seat synchronization.
  const wheelL=new T.Vector3(), wheelR=new T.Vector3();
  function boardPose(dt, p) {
    t+=dt; holdK=0; lean=0; model.rotation.set(0,0,0); model.position.set(0,0,0);
    weaponMount.visible=false;
    for(const j of joints)j.rotation.set(0,0,0);
    const sit=clamp(p.sit||0,0,1), duck=clamp(p.duck||0,0,1),reach=clamp(p.reach||0,0,1),step=clamp(p.step||0,0,1);
    hips.position.y=mix(.98,.59,sit);
    spine.rotation.x=.035+.48*duck+(p.roofDuck||0)*sit;
    head.rotation.x=-.16*duck; chest.rotation.y=-.10*reach;
    const down=clamp(p.legDown??.38,.10,.72),forward=clamp(p.legForward??.42,.16,.62);
    const d=Math.min(.848,Math.hypot(down,forward));
    const k=Math.acos(clamp((d*d-.42*.42-.43*.43)/(2*.42*.43),-1,1));
    const h=Math.atan2(-forward,down)-Math.atan2(.43*Math.sin(k),.42+.43*Math.cos(k));
    hipL.rotation.set(mix(-.06-step*.7,h,sit),0,-.03); hipR.rotation.set(mix(-.02-step*.28,h,sit),0,.03);
    kneeL.rotation.x=mix(.08+step*.98,k,sit);kneeR.rotation.x=mix(.08+step*.44,k,sit);
    ankleL.rotation.x=-hipL.rotation.x-kneeL.rotation.x;ankleR.rotation.x=-hipR.rotation.x-kneeR.rotation.x;
    shoulderL.rotation.set(mix(-.05-reach*.95,-.79,sit),0,-.10);
    shoulderR.rotation.set(mix(-.04-reach*.26,-.79,sit),0,.10);
    elbowL.rotation.x=mix(-.16-reach*.35,-.89,sit);elbowR.rotation.x=mix(-.14,-.89,sit);
    if(p.wheelL && p.wheelR && sit>.94 && duck<.35){
      root.updateMatrixWorld(true);
      wheelL.copy(p.wheelL);wheelR.copy(p.wheelR);chest.worldToLocal(wheelL);chest.worldToLocal(wheelR);
      solveArmIK(shoulderL,elbowL,wristL,wheelL,poleL,1);
      solveArmIK(shoulderR,elbowR,wristR,wheelR,poleR,1);
    }
    for(const f of flexNodes)f.bone.rotation.copy(f.follow.rotation);
    for(const f of fingers) f.mesh.rotation.x=f.base-(sit>.9?.55:.1);
    shadow.visible=sit<.25; 
  }
  function endBoardPose(){weaponMount.visible=true;shadow.visible=true;wasGround=true;landing=0;prevYaw=root.rotation.y;lean=0;}
  function releaseOutfit(){clearAnchors();root.visible=false;lastDesc=null;}
  if (!opts.deferOutfit) setPreset(opts.preset || 'vice');

  return {
    group: root, model, shadow, weaponMount, setPreset, setOutfit, setLOD, update, boardPose, endBoardPose, releaseOutfit,
    get preset() { return current; },
    get outfit() { return lastDesc; },
    presets: AVATAR_PRESETS,
    parts: { hips, spine, chest, head, neck, shoulderL, shoulderR, elbowL, elbowR, wristL, wristR, hipL, hipR, kneeL, kneeR, ankleL, ankleR },
  };
}

export { randomOutfit, presetOutfit, outfitSummary };

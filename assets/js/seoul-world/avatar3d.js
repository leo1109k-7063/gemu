// 로블록스(R6/R15) 스타일 블록 아바타 — 상점 168종 전수 3D 매핑
// 2D SVG 파츠(avatar-parts.js)를 캔버스 텍스처(얼굴·몸통·날개·배경)로 굽고,
// 모자·머리·소품·펫·오라는 3D 지오메트리로 얹어 어떤 조합도 100% 반영한다.
import * as T from '../landing/vendor/three.module.min.js';
import { PARTS, SLOTS, DEFAULTS } from '../avatar-parts.js?v=71fix2';

/* =====================================================================
 * 1. 168종 디스크립터 테이블 (slot → id → 3D 표현 방식)
 * ===================================================================== */
export const SKIN_DESCRIPTORS = {
  face: {
    face_round: { kind: 'texture', shape: 'round' },
    face_slim: { kind: 'texture', shape: 'slim' },
    face_square: { kind: 'texture', shape: 'square' },
  },
  eyes: {
    eyes_star_hetero_71: { kind: 'texture' }, eyes_dev: { kind: 'texture' },
    eyes_round: { kind: 'texture' }, eyes_smile: { kind: 'texture' }, eyes_sleepy: { kind: 'texture' },
    eyes_sparkle: { kind: 'texture' }, eyes_dot: { kind: 'texture' }, eyes_wink: { kind: 'texture' },
    eyes_heart: { kind: 'texture' }, eyes_star: { kind: 'texture' }, eyes_cyber: { kind: 'texture' },
    eyes_fire: { kind: 'texture' }, eyes_galaxy: { kind: 'texture' }, eyes_pulse: { kind: 'texture' },
    eyes_swirl: { kind: 'texture' }, eyes_laser: { kind: 'texture' }, eyes_pixel: { kind: 'texture' },
  },
  mouth: {
    mouth_matdongsan: { kind: 'texture' }, mouth_smile: { kind: 'texture' }, mouth_grin: { kind: 'texture' },
    mouth_flat: { kind: 'texture' }, mouth_tongue: { kind: 'texture' }, mouth_o: { kind: 'texture' },
    mouth_cat: { kind: 'texture' }, mouth_smirk: { kind: 'texture' }, mouth_teeth: { kind: 'texture' },
    mouth_bubble: { kind: 'texture' }, mouth_meat: { kind: 'texture' }, mouth_beam: { kind: 'texture' },
    mouth_fang: { kind: 'texture' }, mouth_whistle: { kind: 'texture' }, mouth_sing: { kind: 'texture' },
  },
  hair: {
    hair_mohawk_71: { style: 'mohawk', color: '#303139' },
    hair_queue: { style: 'queue', color: '#252328' },
    hair_pineapple: { style: 'pineapple', color: '#d6a72b' },
    hair_heihachi: { style: 'heihachi', color: '#b8bdc3' },
    hair_bald_new: { style: 'bald', color: '#f3efe8' },
    hair_short: { style: 'short', color: '#2b2b33' },
    hair_curly: { style: 'curly', color: '#3a2f2a' },
    hair_bob: { style: 'bob', color: '#3b2f2a' },
    hair_tied: { style: 'tied', color: '#2f2a33' },
    hair_spiky: { style: 'spiky', color: '#3a3a44' },
    hair_long: { style: 'long', color: '#2d2620' },
    hair_einstein: { style: 'einstein', color: '#eceef2' },
    hair_buzz: { style: 'buzz', color: '#33343a' },
    hair_side: { style: 'side', color: '#2e2a26' },
    hair_bun: { style: 'bun', color: '#2b2622' },
    hair_twin: { style: 'twin', color: '#3a2d26' },
    hair_flame: { style: 'flame', color: '#ff6a1a' },
    hair_zero_g: { style: 'zero_g', color: '#7fd0ff' },
    hair_neon: { style: 'neon', color: '#38f0c8' },
    hair_cloud: { style: 'cloud', color: '#f4e6f6' },
    hair_volt: { style: 'volt', color: '#ffe23d' },
    hair_comet: { style: 'comet', color: '#8fa8ff' },
    hair_starclips: { style: 'starclips', color: '#31313a' },
  },
  hat: {
    hat_air_captain_71: { style: 'captain', color: '#20242e', color2: '#d4af53' },
    hat_rail_driver_71: { style: 'railcap', color: '#26344f', color2: '#d4af53' },
    hat_wide_brim: { style: 'widebrim', color: '#c9b184', color2: '#6b4a2f' },
    hat_military_beret: { style: 'beret', color: '#3f4a32' },
    hat_none: { style: 'none' },
    acc_cap: { style: 'cap', color: '#2457e6' },
    acc_hat_chick: { style: 'chick', color: '#ffd84a', color2: '#ff9c2e' },
    acc_hat_frog: { style: 'frog', color: '#5cbf4a', color2: '#2e7a2e' },
    acc_hat_cat: { style: 'cat', color: '#8d8f99', color2: '#ffb3c7' },
    acc_hat_bear: { style: 'bear', color: '#9c6b42', color2: '#e0bf99' },
    acc_hat_rabbit: { style: 'rabbit', color: '#f2f2f5', color2: '#ffb3c7' },
    acc_hat_dino: { style: 'dino', color: '#57b36b', color2: '#2f7a46' },
    acc_halo: { style: 'halo', color: '#ffd94a' },
    acc_crown: { style: 'crown', color: '#f6c62e', color2: '#e04f5f' },
    hat_astro: { style: 'astro', color: '#dfe9f5', color2: '#22313f' },
    hat_wizard: { style: 'wizard', color: '#5a3fa8', color2: '#ffd94a' },
    hat_alchem: { style: 'alchem', color: '#2d2740', color2: '#d19a00' },
    hat_beret: { style: 'schoolberet', color: '#2c3a63', color2: '#e8c25e' },
    hat_saturn: { style: 'saturn', color: '#d8b27a', color2: '#e9d8a6' },
  },
  outfit: {
    outfit_durumagi_71: { body: '#dce9e6', sleeve: '#dce9e6', pants: '#5d707a' },
    outfit_air_captain_71: { body: '#242832', sleeve: '#242832', pants: '#1b1d25' },
    outfit_rail_driver_71: { body: '#26344f', sleeve: '#26344f', pants: '#1d2538' },
    outfit_patient: { body: '#eef4f6', sleeve: '#eef4f6', pants: '#9fd0d8' },
    outfit_military: { body: '#5b6b3f', sleeve: '#5b6b3f', pants: '#3e4a2c' },
    outfit_dev: { body: '#111318', sleeve: '#111318', pants: '#0b0c10', hood: true },
    outfit_tee: { body: '#e8e8ee', sleeve: '#c9ccd8', pants: '#33415f' },
    outfit_hood: { body: '#e8e8ee', sleeve: '#5a5f6e', pants: '#2e374d' },
    outfit_labcoat: { body: '#f2f4f8', sleeve: '#e3e5ec', pants: '#37476b', coat: true },
    outfit_space: { body: '#f2f4f8', sleeve: '#e3e5ec', pants: '#aab4c4', pack: true },
    outfit_stripe: { body: '#f0f0f4', sleeve: '#e3e5ec', pants: '#3b4c6e' },
    outfit_jersey: { body: '#f0f0f4', sleeve: '#5a5f6e', pants: '#2f3a52' },
    outfit_vest: { body: '#d8d2c2', sleeve: '#e3e5ec', pants: '#34425f' },
    outfit_shirt: { body: '#eef0f5', sleeve: '#e3e5ec', pants: '#2c3a55' },
    outfit_tux: { body: '#1c1e26', sleeve: '#5a5f6e', pants: '#15161c' },
    outfit_core: { body: '#2b6f8a', sleeve: '#2b6f8a', pants: '#1c3f52', glow: '#57f0ff' },
    outfit_wizard: { body: '#4a3290', sleeve: '#4a3290', pants: '#33235f' },
    outfit_gamer: { body: '#232433', sleeve: '#232433', pants: '#181924' },
    outfit_chem: { body: '#f1f3f7', sleeve: '#f1f3f7', pants: '#3a4a68' },
    outfit_champ: { body: '#f6d15a', sleeve: '#f6d15a', pants: '#7a5c14' },
    outfit_school: { body: '#f2f3f7', sleeve: '#e3e5ec', pants: '#2c3a5a' },
    outfit_hero: { body: '#c0392b', sleeve: '#c0392b', pants: '#1f2b4a' },
  },
  acc: {
    acc_sergeant_patch_71: { geom: 'patch' },
    acc_mascon_key_71: { geom: 'key' },
    acc_captain_epaulet_71: { geom: 'epaulet' },
    acc_m40: { geom: 'gun' },
    acc_korean_bow: { geom: 'bow' },
    acc_tablet_alpha: { geom: 'tablet' },
    acc_tester_alpha: { geom: 'goggles' },
    acc_dev: { geom: 'mouse' },
    acc_none: { geom: 'none' },
    acc_glasses: { geom: 'glasses' },
    acc_headphones: { geom: 'headphones' },
    acc_goggles: { geom: 'goggles' },
    acc_atom: { geom: 'orbitAtom' },
    acc_bandaid: { geom: 'none' },
    acc_pencil: { geom: 'pencil' },
    acc_bow: { geom: 'ribbon' },
    acc_scarf: { geom: 'scarf' },
    acc_beaker: { geom: 'beaker' },
    acc_magnifier: { geom: 'magnifier' },
    acc_holo: { geom: 'holo' },
    acc_cyber_shades: { geom: 'shades' },
    acc_tesla: { geom: 'tesla' },
    acc_wings: { geom: 'wings' },
    acc_flask: { geom: 'flask' },
    acc_telescope: { geom: 'telescope' },
    acc_crystal: { geom: 'crystal' },
  },
  pet: {
    pet_lizard_71: { style: 'lizard' },
    pet_hamster_new: { style: 'hamster' },
    pet_bug_alpha: { style: 'bug' },
    pet_dev: { style: 'devpet' },
    pet_none: { style: 'none' },
    pet_drone: { style: 'drone' },
    pet_slime: { style: 'slime' },
    pet_star: { style: 'star' },
    pet_atom: { style: 'atom' },
    pet_dragon: { style: 'dragon' },
    pet_ufo: { style: 'ufo' },
  },
  aura: {
    aura_money_rain_71: { style: 'money_rain' },
    aura_vibration: { style: 'vibration' },
    aura_glitch_alpha: { style: 'glitch' },
    aura_dev: { style: 'dev' },
    aura_none: { style: 'none' },
    aura_thunder: { style: 'thunder' },
    aura_orbit: { style: 'orbit' },
    aura_fire: { style: 'fire' },
    aura_music: { style: 'music' },
    aura_starlight: { style: 'starlight' },
    aura_rainbow: { style: 'rainbow' },
  },
  bg: {
    bg_stock_chart_71: { kind: 'svg' }, bg_windows_error_71: { kind: 'svg' },
    bg_indunggi: { kind: 'svg' }, bg_taegeuk: { kind: 'svg' },
    bg_404_alpha: { kind: 'svg' }, bg_dev: { kind: 'svg' },
    bg_circle: { kind: 'svg' }, bg_stars: { kind: 'svg' },
    bg_elements: { kind: 'svg' }, bg_dots: { kind: 'svg' },
    bg_check: { kind: 'svg' }, bg_hex: { kind: 'svg' },
    bg_planet: { kind: 'svg' }, bg_dna: { kind: 'svg' },
    bg_galaxy: { kind: 'svg' }, bg_blackhole: { kind: 'svg' },
    bg_meteor: { kind: 'svg' }, bg_circuit: { kind: 'svg' },
    bg_bubbles: { kind: 'svg' }, bg_sunburst: { kind: 'svg' },
    bg_chalkboard: { kind: 'svg' },
  },
};

export function getDescriptor(slot, id) {
  return SKIN_DESCRIPTORS[slot]?.[id] || null;
}

// 상점 168종 전수 매핑 검사
export function verifyCoverage(parts = PARTS) {
  let total = 0;
  const missing = [];
  for (const slot of SLOTS) {
    for (const id of Object.keys(parts[slot] || {})) {
      total++;
      if (!SKIN_DESCRIPTORS[slot]?.[id]) missing.push(`${slot}:${id}`);
    }
  }
  const mapped = total - missing.length;
  return { total, mapped, missing, ok: missing.length === 0 };
}

/* =====================================================================
 * 2. 2D SVG → 캔버스 텍스처
 * ===================================================================== */
const KIT = {
  id: 'sw3d', sw: 2.4, cell: 3, detail: true,
  ink: '#15171C', paper: '#ffffff', accent: '#2457E6', gold: '#D19A00',
  sky: '#6EA8FF', goldL: '#FFE07D', mint: '#0F8A5F', mintL: '#6FE3C8',
  violet: '#6D4FD8', violetL: '#B79CFF', coral: '#C2410C', coralL: '#FF7A45',
  L: '#e3e5ec', M: '#b9bcc8', D: '#575c69',
};

function callPart(part, fnName) {
  try {
    const fn = part && part[fnName];
    return typeof fn === 'function' ? fn(KIT) : '';
  } catch (err) {
    console.warn('[seoul-world] 파츠 SVG 그리기 실패', fnName, err);
    return '';
  }
}

function normalizeAvatar(avatar) {
  const out = {};
  for (const slot of SLOTS) {
    const id = avatar?.[slot];
    out[slot] = PARTS[slot]?.[id] ? id : DEFAULTS[slot];
  }
  return out;
}

const HEAD_SKIN = '#f3efe8';
const SVG_OPEN = (viewBox, w, h, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${w}" height="${h}" ${extra}>`;

function headSvg(av, side) {
  const face = PARTS.face[av.face], hair = PARTS.hair[av.hair], eyes = PARTS.eyes[av.eyes];
  const mouth = PARTS.mouth[av.mouth], hat = PARTS.hat[av.hat], acc = PARTS.acc[av.acc];
  const hood = av.outfit === 'outfit_dev';
  let s = SVG_OPEN('22 8 76 76', 256, 256);
  const ears = [];
  if (hair.ears !== false && face.ears) {
    for (const [x, y] of face.ears) {
      ears.push(`<ellipse cx="${x}" cy="${y}" rx="4.6" ry="6" fill="${HEAD_SKIN}" stroke="${KIT.ink}" stroke-width="2.4"/>`);
    }
  }
  if (side === 'front') {
    s += ears.join('');
    s += `<path d="${face.d}" fill="${HEAD_SKIN}" stroke="${KIT.ink}" stroke-width="2.6"/>`;
    s += `<path d="${face.d}" fill="none" stroke="#c9c3b8" stroke-width="1" opacity="0.5"/>`;
    s += callPart(eyes, 'draw');
    s += callPart(mouth, 'draw');
    if (!hood) {
      s += callPart(hair, 'front');
      if (acc && acc.layer !== 'body' && av.acc !== 'acc_none') s += callPart(acc, 'draw');
      s += callPart(hat, 'draw');
    } else {
      s += `<path d="M35 78 Q20 60 29 35 Q39 10 60 10 Q81 10 91 35 Q100 60 85 78 L76 84 Q91 57 77 36 Q60 22 43 36 Q29 57 44 84Z" fill="#111318" stroke="#08090b" stroke-width="2"/>`;
    }
  } else {
    s += ears.join('');
    s += `<path d="${face.d}" fill="${HEAD_SKIN}" stroke="${KIT.ink}" stroke-width="2.6"/>`;
    if (!hood) {
      s += callPart(hair, 'back');
    } else {
      s += `<path d="M33 79 Q18 58 28 32 Q39 8 60 8 Q81 8 92 32 Q102 58 87 79 Z" fill="#111318" stroke="#08090b" stroke-width="2"/>`;
    }
  }
  return s + '</svg>';
}

function torsoSvg(av) {
  const outfit = PARTS.outfit[av.outfit], acc = PARTS.acc[av.acc];
  let s = SVG_OPEN('10 80 100 48', 256, 128, 'preserveAspectRatio="none"');
  s += callPart(outfit, 'draw');
  if (acc && acc.layer === 'body' && av.acc !== 'acc_none') s += callPart(acc, 'draw');
  return s + '</svg>';
}

function behindSvg(av) {
  const outfit = PARTS.outfit[av.outfit];
  if (!outfit?.behind) return null;
  let s = SVG_OPEN('0 52 120 76', 256, 162, 'preserveAspectRatio="none"');
  s += callPart(outfit, 'behind');
  return s + '</svg>';
}

function bgSvg(av) {
  const bg = PARTS.bg[av.bg];
  let s = SVG_OPEN('0 0 120 120', 256, 256);
  s += callPart(bg, 'draw');
  return s + '</svg>';
}

function svgToTexture(svg, w, h, fill = null) {
  return new Promise((resolve) => {
    if (!svg) { resolve(null); return; }
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d');
      if (fill) { x.fillStyle = fill; x.fillRect(0, 0, w, h); }
      try { x.drawImage(img, 0, 0, w, h); } catch (err) { console.warn('[seoul-world] SVG 텍스처 실패', err); }
      const tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4;
      resolve(tex);
    };
    img.onerror = () => { console.warn('[seoul-world] SVG 텍스처 로드 실패', svg.slice(0, 160)); resolve(null); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

/* =====================================================================
 * 3. 3D 지오메트리 헬퍼
 * ===================================================================== */
const GEO = {
  box: new T.BoxGeometry(1, 1, 1),
  sphere: new T.SphereGeometry(0.5, 12, 10),
  cone: new T.ConeGeometry(0.5, 1, 8),
  cyl: new T.CylinderGeometry(0.5, 0.5, 1, 10),
  torus: new T.TorusGeometry(0.5, 0.06, 8, 24),
  octa: new T.OctahedronGeometry(0.5, 0),
  circle: new T.CircleGeometry(0.5, 16),
};
const bowGeo = new T.TorusGeometry(0.5, 0.05, 6, 16, Math.PI * 1.1);

const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + '|' + (opts.emissive ?? '') + '|' + (opts.ei ?? '') + '|' + (opts.opacity ?? '') + '|' + (opts.flat ? 1 : 0) + '|' + (opts.basic ? 1 : 0);
  let m = matCache.get(key);
  if (!m) {
    if (opts.basic) {
      m = new T.MeshBasicMaterial({ color, transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1 });
    } else {
      m = new T.MeshLambertMaterial({
        color, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 0.45,
        transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1, flatShading: !!opts.flat,
      });
    }
    matCache.set(key, m);
  }
  return m;
}

function piece(geo, color, sx, sy, sz, x, y, z, opts = {}) {
  const mesh = new T.Mesh(typeof geo === 'string' ? GEO[geo] : geo, mat(color, opts));
  mesh.scale.set(sx, sy, sz);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  return mesh;
}

/* =====================================================================
 * 4. 머리카락·모자·소품·펫·오라 빌더
 * ===================================================================== */
function buildHair(d) {
  const g = new T.Group();
  const c = d.color;
  const add = (geo, col, sx, sy, sz, x, y, z, o) => { const m = piece(geo, col, sx, sy, sz, x, y, z, o); g.add(m); return m; };
  switch (d.style) {
    case 'short':
      add('box', c, 0.84, 0.22, 0.84, 0, 0.79, 0);
      add('box', c, 0.8, 0.16, 0.12, 0, 0.68, 0.37);
      break;
    case 'spiky':
      add('box', c, 0.84, 0.2, 0.84, 0, 0.78, 0);
      for (let i = 0; i < 6; i++) {
        const x = (i % 3 - 1) * 0.26, z = (Math.floor(i / 3) - 0.5) * 0.34;
        add('cone', c, 0.24, 0.42, 0.24, x, 1.0, z, { rz: -x * 0.9, rx: z * 0.9 });
      }
      break;
    case 'mohawk':
      add('box', c, 0.8, 0.1, 0.82, 0, 0.77, 0);
      for (let i = 0; i < 5; i++) add('box', c, 0.16, 0.36, 0.2, 0, 0.99, -0.28 + i * 0.14);
      break;
    case 'queue':
      add('box', c, 0.84, 0.18, 0.84, 0, 0.77, 0);
      add('sphere', c, 0.2, 0.2, 0.2, 0, 0.55, -0.5, { ry: 1 });
      add('sphere', c, 0.18, 0.18, 0.18, 0, 0.38, -0.56);
      add('sphere', c, 0.16, 0.2, 0.16, 0, 0.22, -0.59);
      add('sphere', c, 0.14, 0.22, 0.14, 0, 0.06, -0.59);
      break;
    case 'pineapple':
      add('sphere', c, 0.56, 0.5, 0.56, 0, 0.93, 0, { flat: true });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add('cone', '#38934a', 0.14, 0.36, 0.14, Math.cos(a) * 0.18, 1.22, Math.sin(a) * 0.18, { rz: -Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5 });
      }
      break;
    case 'heihachi':
      add('box', c, 0.84, 0.14, 0.84, 0, 0.77, 0);
      add('cone', c, 0.32, 0.62, 0.32, -0.58, 0.98, 0, { rz: 1.0 });
      add('cone', c, 0.32, 0.62, 0.32, 0.58, 0.98, 0, { rz: -1.0 });
      add('sphere', c, 0.3, 0.25, 0.3, -0.32, 0.88, 0);
      add('sphere', c, 0.3, 0.25, 0.3, 0.32, 0.88, 0);
      break;
    case 'bald':
      break;
    case 'curly': {
      add('box', c, 0.82, 0.2, 0.8, 0, 0.76, 0);
      const pts = [[-0.34, 0.88, 0.12], [0, 0.94, 0.2], [0.34, 0.88, 0.12], [-0.38, 0.72, 0.25], [0.38, 0.72, 0.25], [-0.28, 0.98, -0.12], [0.28, 0.98, -0.12], [0, 0.9, -0.32], [0.38, 0.55, 0.1], [-0.38, 0.55, 0.1]];
      for (const [x, y, z] of pts) add('sphere', c, 0.3, 0.3, 0.3, x, y, z);
      break;
    }
    case 'bob':
      add('box', c, 0.88, 0.24, 0.86, 0, 0.78, 0);
      add('box', c, 0.14, 0.52, 0.78, -0.42, 0.5, 0);
      add('box', c, 0.14, 0.52, 0.78, 0.42, 0.5, 0);
      add('box', c, 0.82, 0.58, 0.14, 0, 0.44, -0.43);
      break;
    case 'tied':
      add('box', c, 0.86, 0.24, 0.86, 0, 0.78, 0);
      add('sphere', c, 0.22, 0.26, 0.22, 0.2, 0.66, -0.5);
      add('sphere', c, 0.18, 0.36, 0.18, 0.26, 0.42, -0.6, { rz: 0.25 });
      break;
    case 'long':
      add('box', c, 0.88, 0.24, 0.86, 0, 0.78, 0);
      add('box', c, 0.86, 0.95, 0.14, 0, 0.26, -0.43);
      add('box', c, 0.13, 0.68, 0.74, -0.43, 0.42, 0);
      add('box', c, 0.13, 0.68, 0.74, 0.43, 0.42, 0);
      add('box', c, 0.82, 0.14, 0.1, 0, 0.68, 0.38);
      break;
    case 'einstein': {
      add('box', c, 0.84, 0.12, 0.84, 0, 0.75, 0);
      const pts = [[-0.38, 0.9, 0.1], [0.38, 0.9, 0.1], [0, 0.98, 0.12], [-0.3, 0.95, -0.2], [0.3, 0.95, -0.2], [0, 0.88, -0.38], [-0.44, 0.66, 0.2], [0.44, 0.66, 0.2], [0, 1.1, -0.08]];
      for (const [x, y, z] of pts) add('sphere', c, 0.36, 0.36, 0.36, x, y, z);
      break;
    }
    case 'buzz':
      add('box', c, 0.85, 0.08, 0.85, 0, 0.765, 0);
      break;
    case 'side':
      add('box', c, 0.84, 0.22, 0.84, 0, 0.79, 0);
      add('box', c, 0.42, 0.15, 0.52, 0.1, 0.68, 0.24, { rz: -0.12 });
      add('box', c, 0.32, 0.13, 0.14, -0.14, 0.69, 0.37);
      break;
    case 'bun':
      add('box', c, 0.84, 0.22, 0.84, 0, 0.78, 0);
      add('sphere', c, 0.28, 0.28, 0.28, 0, 1.0, -0.14);
      add('box', c, 0.78, 0.12, 0.1, 0, 0.68, 0.37);
      break;
    case 'twin':
      add('box', c, 0.84, 0.22, 0.84, 0, 0.78, 0);
      add('sphere', c, 0.3, 0.3, 0.3, -0.52, 0.8, -0.08);
      add('sphere', c, 0.3, 0.3, 0.3, 0.52, 0.8, -0.08);
      add('box', c, 0.78, 0.12, 0.1, 0, 0.68, 0.37);
      break;
    case 'flame':
      add('box', '#2b2b33', 0.84, 0.18, 0.84, 0, 0.77, 0);
      [[-0.24, 0.45, '#ff9d2e'], [0, 0.66, '#ffd23d'], [0.24, 0.5, '#ff7a1a'], [0, 0.4, '#ffb347']].forEach(([x, h, col], i) =>
        add('cone', col, 0.3, h, 0.3, x, 0.85 + h / 2, (i % 2 ? 0.1 : -0.1), { rz: -x * 0.6, emissive: 0xff5a00, ei: 0.7 }));
      break;
    case 'zero_g':
      add('box', c, 0.82, 0.1, 0.82, 0, 0.77, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        add('octa', c, 0.18, 0.18, 0.18, Math.cos(a) * 0.68, 0.55 + (i % 3) * 0.22, Math.sin(a) * 0.62, { emissive: 0x3aa0ff, ei: 0.5 });
      }
      break;
    case 'neon':
      add('box', '#1e2230', 0.85, 0.22, 0.85, 0, 0.79, 0);
      add('box', c, 0.56, 0.08, 0.12, 0, 0.83, 0.37, { emissive: 0x1fd6b0, ei: 0.9 });
      add('box', c, 0.1, 0.3, 0.8, 0, 0.82, -0.06, { emissive: 0x1fd6b0, ei: 0.6 });
      break;
    case 'cloud':
      add('box', c, 0.84, 0.18, 0.84, 0, 0.77, 0);
      [[-0.32, 0.92, 0.12], [0.32, 0.92, 0.12], [0, 1.02, 0], [-0.3, 0.96, -0.2], [0.3, 0.96, -0.2], [0, 0.9, -0.34]].forEach(([x, y, z]) =>
        add('sphere', c, 0.34, 0.32, 0.34, x, y, z));
      break;
    case 'volt':
      add('box', '#23252e', 0.84, 0.22, 0.84, 0, 0.78, 0);
      add('box', c, 0.1, 0.42, 0.1, -0.16, 1.02, 0, { rz: 0.5, emissive: 0xc9a600, ei: 0.9 });
      add('box', c, 0.1, 0.34, 0.1, 0.02, 1.1, 0, { rz: -0.5, emissive: 0xc9a600, ei: 0.9 });
      add('box', c, 0.1, 0.36, 0.1, 0.2, 1.0, 0, { rz: 0.55, emissive: 0xc9a600, ei: 0.9 });
      break;
    case 'comet':
      add('box', c, 0.84, 0.2, 0.84, 0, 0.78, 0);
      add('cone', c, 0.5, 1.05, 0.5, 0, 0.62, -0.78, { rx: -1.25, emissive: 0x3d6bff, ei: 0.7 });
      add('sphere', c, 0.2, 0.2, 0.2, 0, 0.9, -0.42, { emissive: 0x8fb0ff, ei: 0.8 });
      break;
    case 'starclips':
      add('box', c, 0.84, 0.22, 0.84, 0, 0.78, 0);
      [[-0.26, 0.93, 0.22], [0.22, 0.96, 0.18], [0.06, 0.92, -0.24], [-0.24, 0.92, -0.18]].forEach(([x, y, z]) =>
        add('octa', '#ffd94a', 0.15, 0.15, 0.15, x, y, z, { emissive: 0xc9a600, ei: 0.7 }));
      add('box', c, 0.78, 0.12, 0.1, 0, 0.68, 0.37);
      break;
    default:
      add('box', c, 0.84, 0.2, 0.84, 0, 0.78, 0);
  }
  // 머리 옆·뒤를 감싸는 기본 머리카락 기하 (평평한 모자처럼 보이지 않게)
  if (['short', 'spiky', 'buzz', 'side', 'neon', 'volt', 'starclips', 'heihachi', 'queue'].includes(d.style)) {
    add('box', c, 0.84, 0.27, 0.12, 0, 0.665, -0.38);
    add('box', c, 0.1, 0.27, 0.7, -0.4, 0.665, 0);
    add('box', c, 0.1, 0.27, 0.7, 0.4, 0.665, 0);
  }
  return g;
}

function buildHat(d) {
  const g = new T.Group();
  const c = d.color, c2 = d.color2 || '#ffffff';
  const add = (geo, col, sx, sy, sz, x, y, z, o) => { const m = piece(geo, col, sx, sy, sz, x, y, z, o); g.add(m); return m; };
  switch (d.style) {
    case 'none': break;
    case 'captain':
      add('cyl', c, 0.9, 0.34, 0.9, 0, 0.96, 0);
      add('cyl', c2, 0.91, 0.09, 0.91, 0, 0.83, 0);
      add('box', '#111318', 0.72, 0.06, 0.42, 0, 0.79, 0.45);
      add('box', c2, 0.2, 0.1, 0.06, 0, 0.98, 0.46);
      break;
    case 'railcap':
      add('cyl', c, 0.86, 0.28, 0.86, 0, 0.93, 0);
      add('cyl', c2, 0.87, 0.06, 0.87, 0, 0.83, 0);
      add('box', '#15171c', 0.66, 0.05, 0.36, 0, 0.8, 0.42);
      break;
    case 'widebrim':
      add('cyl', c, 1.6, 0.06, 1.6, 0, 0.82, 0);
      add('cyl', c, 0.76, 0.34, 0.76, 0, 0.96, 0);
      add('cyl', c2, 0.78, 0.08, 0.78, 0, 0.85, 0);
      break;
    case 'beret':
      add('sphere', c, 0.9, 0.36, 0.9, 0.06, 0.96, 0, { rz: -0.18 });
      add('sphere', c, 0.1, 0.1, 0.1, 0.1, 1.1, 0);
      break;
    case 'cap':
      add('sphere', c, 0.84, 0.56, 0.84, 0, 0.85, 0);
      add('box', c, 0.62, 0.06, 0.36, 0, 0.82, 0.5, { rx: 0.1 });
      add('sphere', '#ffffff', 0.14, 0.14, 0.05, 0, 0.96, 0.4);
      break;
    case 'chick':
      add('sphere', c, 0.86, 0.6, 0.86, 0, 0.86, 0);
      add('cone', c2, 0.16, 0.2, 0.16, 0, 0.84, 0.46, { rx: 1.3 });
      add('sphere', '#15171c', 0.07, 0.07, 0.05, -0.16, 0.94, 0.4);
      add('sphere', '#15171c', 0.07, 0.07, 0.05, 0.16, 0.94, 0.4);
      add('cone', c, 0.12, 0.22, 0.12, 0, 1.2, 0);
      break;
    case 'frog':
      add('sphere', c, 0.9, 0.58, 0.86, 0, 0.86, 0);
      add('sphere', '#ffffff', 0.2, 0.2, 0.2, -0.2, 1.08, 0.18);
      add('sphere', '#ffffff', 0.2, 0.2, 0.2, 0.2, 1.08, 0.18);
      add('sphere', '#15171c', 0.09, 0.09, 0.09, -0.2, 1.1, 0.27);
      add('sphere', '#15171c', 0.09, 0.09, 0.09, 0.2, 1.1, 0.27);
      add('box', c2, 0.4, 0.05, 0.05, 0, 0.82, 0.42);
      break;
    case 'cat':
      add('sphere', c, 0.86, 0.56, 0.86, 0, 0.86, 0);
      add('cone', c, 0.26, 0.3, 0.2, -0.27, 1.1, 0, { rz: 0.15 });
      add('cone', c, 0.26, 0.3, 0.2, 0.27, 1.1, 0, { rz: -0.15 });
      add('cone', c2, 0.14, 0.18, 0.08, -0.27, 1.1, 0.07, { rz: 0.15 });
      add('cone', c2, 0.14, 0.18, 0.08, 0.27, 1.1, 0.07, { rz: -0.15 });
      add('sphere', c2, 0.07, 0.05, 0.05, 0, 0.92, 0.43);
      break;
    case 'bear':
      add('sphere', c, 0.88, 0.58, 0.88, 0, 0.86, 0);
      add('sphere', c, 0.26, 0.26, 0.26, -0.29, 1.07, 0);
      add('sphere', c, 0.26, 0.26, 0.26, 0.29, 1.07, 0);
      add('sphere', c2, 0.22, 0.16, 0.14, 0, 0.88, 0.43);
      add('sphere', '#2a1d14', 0.08, 0.06, 0.06, 0, 0.9, 0.5);
      add('sphere', '#15171c', 0.06, 0.06, 0.05, -0.16, 0.99, 0.4);
      add('sphere', '#15171c', 0.06, 0.06, 0.05, 0.16, 0.99, 0.4);
      break;
    case 'rabbit':
      add('sphere', c, 0.86, 0.56, 0.86, 0, 0.86, 0);
      add('box', c, 0.15, 0.6, 0.12, -0.18, 1.28, -0.02, { rz: 0.16 });
      add('box', c, 0.15, 0.6, 0.12, 0.18, 1.28, -0.02, { rz: -0.16 });
      add('box', c2, 0.07, 0.42, 0.05, -0.18, 1.28, 0.045, { rz: 0.16 });
      add('box', c2, 0.07, 0.42, 0.05, 0.18, 1.28, 0.045, { rz: -0.16 });
      add('sphere', c2, 0.07, 0.05, 0.05, 0, 0.92, 0.43);
      break;
    case 'dino':
      add('sphere', c, 0.88, 0.58, 0.88, 0, 0.86, 0);
      for (let i = 0; i < 5; i++) add('cone', c2, 0.16, 0.22, 0.16, 0, 1.12 - Math.abs(i - 2) * 0.02, 0.24 - i * 0.13);
      add('sphere', '#15171c', 0.06, 0.06, 0.05, -0.15, 0.92, 0.43);
      add('sphere', '#15171c', 0.06, 0.06, 0.05, 0.15, 0.92, 0.43);
      break;
    case 'halo': {
      const tor = add('torus', c, 0.86, 0.86, 0.86, 0, 1.14, 0, { rx: Math.PI / 2, emissive: 0xb88600, ei: 0.9 });
      g.userData.bob = tor;
      break;
    }
    case 'crown':
      add('cyl', c, 0.72, 0.24, 0.72, 0, 0.94, 0);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add('cone', c, 0.18, 0.26, 0.18, Math.cos(a) * 0.27, 1.14, Math.sin(a) * 0.27, { emissive: 0x8a6200, ei: 0.5 });
      }
      add('octa', c2, 0.12, 0.12, 0.08, 0, 0.97, 0.36);
      add('octa', '#3aa0ff', 0.1, 0.1, 0.08, -0.26, 0.97, 0.16);
      add('octa', '#38f0c8', 0.1, 0.1, 0.08, 0.26, 0.97, 0.16);
      break;
    case 'astro':
      add('sphere', c, 1.16, 1.14, 1.16, 0, 0.44, 0, { opacity: 0.32 });
      add('box', c2, 0.62, 0.28, 0.1, 0, 0.52, 0.42, { opacity: 0.9 });
      add('cyl', '#9aa6b5', 0.8, 0.1, 0.8, 0, 0.06, 0);
      break;
    case 'wizard':
      add('cone', c, 0.86, 0.78, 0.86, 0, 1.16, 0, { rz: 0.08 });
      add('cyl', c, 1.3, 0.07, 1.3, 0, 0.82, 0);
      add('cyl', c2, 0.62, 0.06, 0.62, 0, 0.87, 0);
      add('octa', c2, 0.12, 0.12, 0.12, 0.04, 1.56, 0, { emissive: 0xc9a600, ei: 0.8 });
      break;
    case 'alchem':
      add('box', c, 0.6, 0.34, 0.54, 0, 0.98, 0);
      add('cyl', c, 1.0, 0.05, 0.9, 0, 0.82, 0);
      add('torus', c2, 0.34, 0.34, 0.34, 0, 0.98, 0.28, { rx: 0, emissive: 0x8a6200, ei: 0.5 });
      add('box', c2, 0.62, 0.06, 0.06, 0, 0.98, 0.28);
      break;
    case 'schoolberet':
      add('sphere', c, 0.86, 0.3, 0.86, 0.04, 0.89, 0, { rz: -0.12 });
      add('box', c2, 0.12, 0.08, 0.05, 0, 0.88, 0.42);
      break;
    case 'saturn':
      add('sphere', c, 0.68, 0.62, 0.68, 0, 1.04, 0);
      add('torus', c2, 1.55, 1.55, 0.35, 0, 1.02, 0, { rx: Math.PI / 2, rz: 0.35 });
      break;
  }
  return g;
}

function buildPet(style, registerDyn) {
  const g = new T.Group();
  const add = (geo, col, sx, sy, sz, x, y, z, o) => { const m = piece(geo, col, sx, sy, sz, x, y, z, o); g.add(m); return m; };
  switch (style) {
    case 'none': return null;
    case 'hamster':
      add('sphere', '#dca96d', 0.6, 0.52, 0.56, 0, 0.38, 0);
      add('sphere', '#fff0cf', 0.36, 0.26, 0.3, 0, 0.34, 0.2);
      add('sphere', '#c58e56', 0.16, 0.16, 0.16, -0.2, 0.64, -0.02);
      add('sphere', '#c58e56', 0.16, 0.16, 0.16, 0.2, 0.64, -0.02);
      add('sphere', '#202529', 0.07, 0.07, 0.05, -0.12, 0.46, 0.27);
      add('sphere', '#202529', 0.07, 0.07, 0.05, 0.12, 0.46, 0.27);
      add('sphere', '#f0a3a3', 0.06, 0.05, 0.05, 0, 0.4, 0.3);
      break;
    case 'lizard':
      add('sphere', '#62cdb0', 0.32, 0.24, 0.68, 0, 0.24, 0);
      add('sphere', '#62cdb0', 0.32, 0.28, 0.3, 0, 0.34, 0.42);
      add('cone', '#62cdb0', 0.28, 0.9, 0.28, 0, 0.2, -0.68, { rx: -1.35 });
      [[-0.16, 0.12, 0.26], [0.16, 0.12, 0.26], [-0.16, 0.12, -0.26], [0.16, 0.12, -0.26]].forEach(([x, y, z]) =>
        add('box', '#4fb89d', 0.08, 0.14, 0.16, x, y, z));
      add('sphere', '#202529', 0.07, 0.07, 0.05, -0.12, 0.42, 0.54);
      add('sphere', '#202529', 0.07, 0.07, 0.05, 0.12, 0.42, 0.54);
      add('box', '#f5db8b', 0.18, 0.05, 0.16, 0, 0.25, 0.42);
      break;
    case 'bug':
      add('sphere', '#2a2130', 0.52, 0.36, 0.62, 0, 0.44, 0);
      add('sphere', '#8d3a5e', 0.4, 0.24, 0.46, 0, 0.55, -0.06);
      add('sphere', '#ff4d6d', 0.1, 0.1, 0.06, -0.14, 0.5, 0.28, { emissive: 0xff2244, ei: 0.9 });
      add('sphere', '#ff4d6d', 0.1, 0.1, 0.06, 0.14, 0.5, 0.28, { emissive: 0xff2244, ei: 0.9 });
      for (const s of [-1, 1]) {
        add('box', '#2a2130', 0.05, 0.05, 0.36, s * 0.28, 0.3, 0.14, { ry: s * 0.4 });
        add('box', '#2a2130', 0.05, 0.05, 0.36, s * 0.28, 0.3, -0.14, { ry: -s * 0.4 });
        add('cyl', '#2a2130', 0.03, 0.3, 0.03, s * 0.1, 0.68, 0.2, { rz: s * 0.35 });
      }
      break;
    case 'devpet':
      add('sphere', '#171922', 0.5, 0.5, 0.5, 0, 0.46, 0);
      add('cone', '#3a3f52', 0.12, 0.22, 0.12, -0.17, 0.76, 0);
      add('cone', '#3a3f52', 0.12, 0.22, 0.12, 0.17, 0.76, 0);
      add('sphere', '#ff3355', 0.09, 0.07, 0.05, -0.11, 0.5, 0.23, { emissive: 0xff1133, ei: 1 });
      add('sphere', '#ff3355', 0.09, 0.07, 0.05, 0.11, 0.5, 0.23, { emissive: 0xff1133, ei: 1 });
      break;
    case 'drone': {
      add('box', '#5a6472', 0.34, 0.14, 0.34, 0, 0.5, 0);
      add('box', '#2b303a', 0.14, 0.1, 0.14, 0, 0.4, 0);
      const rotors = [];
      for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]]) {
        add('box', '#39404c', 0.16, 0.05, 0.16, x * 0.6, 0.52, z * 0.6);
        const r = add('cyl', '#9fd0ff', 0.34, 0.03, 0.34, x, 0.58, z, { opacity: 0.75 });
        rotors.push(r);
      }
      registerDyn({ obj: g, type: 'drone', rotors });
      break;
    }
    case 'slime':
      add('sphere', '#6fe3c8', 0.62, 0.46, 0.62, 0, 0.28, 0, { opacity: 0.85, emissive: 0x1a8f75, ei: 0.35 });
      add('sphere', '#202529', 0.08, 0.08, 0.05, -0.14, 0.36, 0.28);
      add('sphere', '#202529', 0.08, 0.08, 0.05, 0.14, 0.36, 0.28);
      registerDyn({ obj: g, type: 'bounce' });
      break;
    case 'star': {
      const star = add('octa', '#ffd94a', 0.46, 0.62, 0.3, 0, 0.5, 0, { emissive: 0xc99a00, ei: 0.8 });
      add('sphere', '#15171c', 0.06, 0.06, 0.05, -0.09, 0.52, 0.16);
      add('sphere', '#15171c', 0.06, 0.06, 0.05, 0.09, 0.52, 0.16);
      registerDyn({ obj: star, type: 'spin', speed: 1.6 });
      break;
    }
    case 'atom': {
      add('sphere', '#6fe3c8', 0.2, 0.2, 0.2, 0, 0.5, 0, { emissive: 0x1a8f75, ei: 0.9 });
      const rings = [];
      for (let i = 0; i < 3; i++) {
        const r = add('torus', '#6ea8ff', 0.8, 0.8, 0.8, 0, 0.5, 0, { rx: i * 1.05, rz: i * 0.7, emissive: 0x2a5fd6, ei: 0.6 });
        rings.push(r);
      }
      registerDyn({ obj: g, type: 'atom', rings });
      break;
    }
    case 'dragon':
      add('sphere', '#3f9a55', 0.34, 0.32, 0.72, 0, 0.42, 0);
      add('sphere', '#3f9a55', 0.3, 0.28, 0.3, 0, 0.55, 0.4);
      add('cone', '#3f9a55', 0.26, 0.8, 0.26, 0, 0.34, -0.64, { rx: -1.4 });
      add('cone', '#5fc579', 0.55, 0.5, 0.1, -0.4, 0.6, -0.05, { rz: 0.9, ry: 0.3 });
      add('cone', '#5fc579', 0.55, 0.5, 0.1, 0.4, 0.6, -0.05, { rz: -0.9, ry: -0.3 });
      add('cone', '#ffd94a', 0.1, 0.2, 0.1, -0.12, 0.74, 0.38);
      add('cone', '#ffd94a', 0.1, 0.2, 0.1, 0.12, 0.74, 0.38);
      add('sphere', '#15171c', 0.07, 0.07, 0.05, -0.1, 0.58, 0.54);
      add('sphere', '#15171c', 0.07, 0.07, 0.05, 0.1, 0.58, 0.54);
      registerDyn({ obj: g, type: 'hover', amp: 0.08, speed: 2.4 });
      break;
    case 'ufo': {
      add('cyl', '#8b95a8', 0.9, 0.14, 0.9, 0, 0.42, 0);
      add('sphere', '#9fe3ff', 0.42, 0.34, 0.42, 0, 0.54, 0, { opacity: 0.72, emissive: 0x3a8fc9, ei: 0.5 });
      add('torus', '#8df58d', 0.82, 0.82, 0.3, 0, 0.36, 0, { rx: Math.PI / 2, emissive: 0x2fbf6f, ei: 0.9 });
      registerDyn({ obj: g, type: 'spin', speed: 0.9 });
      break;
    }
  }
  return g;
}

function buildAura(style, registerDyn) {
  if (style === 'none') return null;
  const g = new T.Group();
  const N = 72;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const data = [];
  const palette = {
    money_rain: ['#7ddc8f', '#c8f0a0', '#4bb56a', '#e8f7c0'],
    vibration: ['#dfe8f5', '#9fb4cc', '#ffffff'],
    glitch: ['#ff4d6d', '#38f0c8', '#6ea8ff', '#ffffff'],
    dev: ['#ff3355', '#ffbe3d', '#9b1f33', '#ff7a8a'],
    thunder: ['#fff8a8', '#ffe23d', '#9fd0ff', '#ffffff'],
    fire: ['#ff7a1a', '#ffd24a', '#e03a12', '#ffae2e'],
    music: ['#6fe3c8', '#6ea8ff', '#b79cff', '#ffffff'],
    starlight: ['#fff2a8', '#ffe07d', '#ffffff', '#bfe0ff'],
    rainbow: ['#ff4d4d', '#ff9a3d', '#ffe23d', '#57d96b', '#4da8ff', '#5a5aff', '#b76bff'],
  }[style] || ['#ffffff'];
  const tmpC = new T.Color();
  for (let i = 0; i < N; i++) {
    data.push({
      a: Math.random() * Math.PI * 2, r: 0.7 + Math.random() * 1.4,
      y: Math.random() * 2.6, vy: 0.5 + Math.random(), sp: 0.4 + Math.random() * 1.2,
      seed: Math.random() * 100, phase: Math.random() * Math.PI * 2,
    });
    tmpC.set(palette[Math.floor(Math.random() * palette.length)]);
    col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  const dot = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(16, 16, 1, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    return new T.CanvasTexture(c);
  })();
  const pmat = new T.PointsMaterial({
    size: style === 'money_rain' ? 0.42 : style === 'rainbow' ? 0.3 : 0.32,
    map: dot, vertexColors: true, transparent: true, opacity: 0.95,
    depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true,
  });
  if (style === 'money_rain' || style === 'fire' || style === 'dev') pmat.blending = T.NormalBlending;
  const points = new T.Points(geo, pmat);
  points.frustumCulled = false;
  g.add(points);

  const extra = [];
  if (style === 'orbit') {
    for (let i = 0; i < 3; i++) {
      const ring = piece('torus', ['#6fe3c8', '#ffd94a', '#b79cff'][i], 1.9, 1.9, 0.5, 0, 1.3, 0, { rx: i * 1.05, rz: i * 0.75, emissive: [0x1a8f75, 0xc9a600, 0x6d4fd8][i], ei: 0.8, basic: true });
      g.add(ring); extra.push(ring);
    }
  }
  if (style === 'music') {
    for (let i = 0; i < 3; i++) {
      const ring = piece('torus', '#6fe3c8', 1.0, 1.0, 0.3, 0, 1.2, 0, { rx: Math.PI / 2, emissive: 0x1a8f75, ei: 0.7, basic: true });
      ring.material = mat('#6fe3c8', { basic: true, opacity: 0.8 });
      ring.material.transparent = true;
      g.add(ring); extra.push(ring);
    }
  }
  registerDyn({
    obj: g, type: 'aura', style, points, geo, pos, data, N, extra,
    update(dt, t) {
      const d = data;
      if (style === 'money_rain') {
        for (let i = 0; i < N; i++) {
          const p = d[i];
          p.y -= dt * (1.6 + p.sp);
          if (p.y < 0) { p.y = 5.5 + Math.random() * 2; p.a = Math.random() * 6.28; p.r = 0.8 + Math.random() * 2.2; }
          pos[i * 3] = Math.cos(p.a) * p.r; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = Math.sin(p.a) * p.r;
        }
      } else if (style === 'vibration') {
        for (let i = 0; i < N; i++) {
          const p = d[i];
          p.a += dt * 0.8;
          pos[i * 3] = Math.cos(p.a * 1.0 + i) * p.r * 0.85 + Math.sin(t * 40 + p.seed) * 0.06;
          pos[i * 3 + 1] = 0.5 + (i % 8) * 0.28 + Math.cos(t * 35 + p.seed) * 0.05;
          pos[i * 3 + 2] = Math.sin(p.a * 1.0 + i) * p.r * 0.85 + Math.cos(t * 44 + p.seed) * 0.06;
        }
      } else if (style === 'glitch') {
        for (let i = 0; i < N; i++) {
          const p = d[i];
          const step = Math.floor(t * 9 + p.seed);
          const n1 = Math.sin(step * 12.9898 + i * 78.233) * 43758.5453; const fx = n1 - Math.floor(n1);
          const n2 = Math.sin(step * 39.346 + i * 11.135) * 24634.6345; const fy = n2 - Math.floor(n2);
          const n3 = Math.sin(step * 73.156 + i * 52.235) * 54321.1234; const fz = n3 - Math.floor(n3);
          pos[i * 3] = (fx - 0.5) * 2.4; pos[i * 3 + 1] = 0.3 + fy * 2.2; pos[i * 3 + 2] = (fz - 0.5) * 2.4;
        }
      } else if (style === 'dev') {
        for (let i = 0; i < N; i++) {
          const p = d[i];
          p.a += dt * 1.4 * p.sp; p.y += dt * 1.1;
          if (p.y > 2.8) p.y = 0.1;
          pos[i * 3] = Math.cos(p.a) * (0.8 + p.r * 0.3); pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = Math.sin(p.a) * (0.8 + p.r * 0.3);
        }
      } else if (style === 'thunder') {
        for (let i = 0; i < N; i++) {
          const p = d[i];
          const flick = Math.sin(t * 21 + p.seed * 7) > 0.15;
          const a = p.a + Math.floor(t * 4 + p.seed) * 0.7;
          pos[i * 3] = Math.cos(a) * p.r * (flick ? 1 : 0.5);
          pos[i * 3 + 1] = 0.4 + ((i * 7) % 20) * 0.11 + (flick ? 0.15 : 0);
          pos[i * 3 + 2] = Math.sin(a) * p.r * (flick ? 1 : 0.5);
        }
      } else if (style === 'fire') {
        for (let i = 0; i < N; i++) {
          const p = d[i];
          p.y += dt * (1.5 + p.sp * 1.6); p.a += dt * 0.9;
          if (p.y > 2.7) p.y = 0.05;
          const rr = p.r * 0.35 * (1 - p.y / 3.4);
          pos[i * 3] = Math.cos(p.a) * rr; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = Math.sin(p.a) * rr;
        }
      } else if (style === 'music') {
        for (let i = 0; i < N; i++) {
          const p = d[i];
          p.y += dt * (0.5 + p.sp * 0.45); p.a += dt * 0.5;
          if (p.y > 2.8) p.y = 0.05;
          const rr = 0.55 + Math.sin(p.y * 3 + t * 1.5 + p.seed) * 0.35;
          pos[i * 3] = Math.cos(p.a) * rr; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = Math.sin(p.a) * rr;
        }
        extra.forEach((ring, i) => {
          const k = ((t * 0.45 + i / 3) % 1);
          ring.scale.setScalar(0.6 + k * 2.6);
          if (ring.material) ring.material.opacity = 0.55 * (1 - k);
          ring.position.y = 0.6 + k * 1.4;
        });
      } else if (style === 'starlight') {
        for (let i = 0; i < N; i++) {
          const p = d[i];
          p.a += dt * 0.8 * p.sp;
          pos[i * 3] = Math.cos(p.a) * p.r; pos[i * 3 + 1] = 0.5 + ((i * 13) % 22) * 0.085 + Math.sin(t * 2 + p.seed) * 0.08;
          pos[i * 3 + 2] = Math.sin(p.a) * p.r;
        }
      } else if (style === 'rainbow') {
        for (let i = 0; i < N; i++) {
          const p = d[i];
          p.a += dt * 0.6;
          const ringR = 1.25 + Math.sin(p.a + t * 0.8 + p.seed) * 0.1;
          pos[i * 3] = Math.cos(p.a) * ringR; pos[i * 3 + 1] = 1.3 + Math.sin(p.a + p.seed) * 0.3 + (i % 5) * 0.1; pos[i * 3 + 2] = Math.sin(p.a) * ringR;
        }
      } else if (style === 'orbit') {
        for (let i = 0; i < N; i++) {
          const p = d[i];
          p.a += dt * 1.2;
          pos[i * 3] = Math.cos(p.a) * p.r * 0.9; pos[i * 3 + 1] = 1.2 + Math.sin(p.a * 2 + p.seed) * 0.4; pos[i * 3 + 2] = Math.sin(p.a) * p.r * 0.9;
        }
        extra.forEach((ring, i) => { ring.rotation.y += dt * (0.6 + i * 0.3); });
      }
      geo.attributes.position.needsUpdate = true;
    },
  });
  return g;
}

/* =====================================================================
 * 5. 아바타 리그
 * ===================================================================== */
export function createRig() {
  const group = new T.Group();
  group.name = 'robloxAvatar';
  const character = new T.Group();
  group.add(character);

  // 그림자 (간단한 원형 블롭)
  const shadow = new T.Mesh(GEO.circle, new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.9, 1.9, 1);
  shadow.position.y = 0.04;
  group.add(shadow);

  // 몸통 재질 (아바타에 따라 색·텍스처 갱신)
  const skinMat = new T.MeshLambertMaterial({ color: HEAD_SKIN });
  const headFrontMat = new T.MeshLambertMaterial({ color: HEAD_SKIN });
  const headBackMat = new T.MeshLambertMaterial({ color: HEAD_SKIN });
  const torsoBodyMat = new T.MeshLambertMaterial({ color: 0xffffff });
  const torsoFrontMat = new T.MeshLambertMaterial({ color: 0xffffff });
  const sleeveMat = new T.MeshLambertMaterial({ color: 0xcccccc });
  const pantsMat = new T.MeshLambertMaterial({ color: 0x33415f });
  const shoeMat = new T.MeshLambertMaterial({ color: 0x22252c });
  const cloakMat = new T.MeshLambertMaterial({ color: 0xffffff, transparent: true, alphaTest: 0.05, side: T.DoubleSide });
  const bgMat = new T.SpriteMaterial({ transparent: true, depthWrite: false, opacity: 0.92 });

  // 다리
  const hipY = 0.86;
  const makeLeg = (side) => {
    const pivot = new T.Group();
    pivot.position.set(side * 0.23, hipY, 0);
    const leg = new T.Mesh(GEO.box, pantsMat);
    leg.scale.set(0.4, 0.8, 0.44); leg.position.y = -0.4;
    pivot.add(leg);
    const shoe = new T.Mesh(GEO.box, shoeMat);
    shoe.scale.set(0.43, 0.16, 0.54); shoe.position.set(0, -0.78, 0.06);
    pivot.add(shoe);
    character.add(pivot);
    return pivot;
  };
  const legL = makeLeg(-1), legR = makeLeg(1);

  // 몸통 + 팔 + 머리
  const torsoGroup = new T.Group();
  torsoGroup.position.set(0, hipY, 0);
  character.add(torsoGroup);

  const torso = new T.Mesh(GEO.box, [torsoBodyMat, torsoBodyMat, torsoBodyMat, torsoBodyMat, torsoFrontMat, torsoBodyMat]);
  torso.scale.set(0.88, 0.92, 0.48);
  torso.position.y = 0.46;
  torsoGroup.add(torso);

  const makeArm = (side) => {
    const pivot = new T.Group();
    pivot.position.set(side * 0.56, 0.8, 0);
    pivot.rotation.z = side * 0.07;
    const arm = new T.Mesh(GEO.box, sleeveMat);
    arm.scale.set(0.34, 0.86, 0.38); arm.position.y = -0.4;
    pivot.add(arm);
    torsoGroup.add(pivot);
    return pivot;
  };
  const armL = makeArm(-1), armR = makeArm(1);
  const handL = new T.Group(); handL.position.set(0, -0.84, 0); armL.add(handL);
  const handR = new T.Group(); handR.position.set(0, -0.84, 0); armR.add(handR);

  const cloakMesh = new T.Mesh(new T.PlaneGeometry(1.7, 1.05), cloakMat);
  cloakMesh.position.set(0, 0.42, -0.27);
  cloakMesh.visible = false;
  torsoGroup.add(cloakMesh);

  const extraGroup = new T.Group();
  torsoGroup.add(extraGroup);

  const neck = new T.Group();
  neck.position.set(0, 0.92, 0);
  torsoGroup.add(neck);

  const head = new T.Mesh(GEO.box, [skinMat, skinMat, skinMat, skinMat, headFrontMat, headBackMat]);
  head.scale.set(0.78, 0.78, 0.78);
  head.position.y = 0.40;
  neck.add(head);

  const hairGroup = new T.Group(); neck.add(hairGroup);
  const hatGroup = new T.Group(); neck.add(hatGroup);
  const accHeadGroup = new T.Group(); neck.add(accHeadGroup);
  const accTorsoGroup = new T.Group(); torsoGroup.add(accTorsoGroup);
  const accBackGroup = new T.Group(); accBackGroup.position.set(0, 0.5, -0.32); torsoGroup.add(accBackGroup);
  const petGroup = new T.Group(); petGroup.position.set(1.15, 0, -0.25); group.add(petGroup);
  const auraGroup = new T.Group(); group.add(auraGroup);

  // 배경 원형 배지 (카메라 반대쪽에 떠서 캐릭터 뒤를 장식)
  const bgSprite = new T.Sprite(bgMat);
  bgSprite.scale.set(3.6, 3.6, 1);
  bgSprite.renderOrder = -1;
  group.add(bgSprite);

  let avatar = normalizeAvatar({});
  let buildToken = 0;
  const dynamics = [];
  const dynamicObjects = [];
  const ownedTextures = [];
  let bgTexture = null;

  function registerDyn(d) { dynamicObjects.push(d); }

  function clearGroup(g) {
    while (g.children.length) {
      const c = g.children.pop();
      c.traverse?.((o) => { if (o.isPoints) { o.geometry?.dispose?.(); } });
    }
  }

  /* ---------- 소품 3D 부착 ---------- */
  function buildAcc(geom) {
    const add = (parent, geo, color, sx, sy, sz, x, y, z, opts) => {
      const m = piece(geo, color, sx, sy, sz, x, y, z, opts); parent.add(m); return m;
    };
    switch (geom) {
      case 'patch': add(accTorsoGroup, 'box', '#414c39', 0.2, 0.2, 0.06, 0.3, 0.42, 0.25); break;
      case 'key':
        add(accTorsoGroup, 'box', '#353d48', 0.24, 0.14, 0.06, 0.24, 0.56, 0.25);
        add(accTorsoGroup, 'box', '#b8c2cb', 0.06, 0.24, 0.05, 0.28, 0.4, 0.26);
        add(accTorsoGroup, 'box', '#b8c2cb', 0.12, 0.05, 0.05, 0.31, 0.33, 0.26);
        break;
      case 'epaulet':
        add(accTorsoGroup, 'box', '#eac363', 0.3, 0.07, 0.26, -0.5, 0.82, 0, { emissive: 0x7a5c00, ei: 0.5 });
        add(accTorsoGroup, 'box', '#eac363', 0.3, 0.07, 0.26, 0.5, 0.82, 0, { emissive: 0x7a5c00, ei: 0.5 });
        break;
      case 'gun':
        add(handR, 'box', '#42464b', 0.11, 0.13, 0.82, 0, -0.04, 0.3);
        add(handR, 'box', '#727b64', 0.14, 0.22, 0.3, 0, -0.02, -0.06);
        add(handR, 'box', '#34383c', 0.09, 0.2, 0.12, 0, -0.22, -0.04);
        break;
      case 'bow': {
        const bow = add(handR, bowGeo, '#8a5a34', 0.7, 0.7, 0.7, 0, -0.02, 0.12, { ry: Math.PI / 2, rz: 0.4, rx: 0.2 });
        add(handR, 'box', '#e8e2cf', 0.02, 0.68, 0.02, 0, 0.02, 0.12, { rx: 0.2 });
        break;
      }
      case 'tablet':
        add(handL, 'box', '#282b32', 0.4, 0.04, 0.56, 0, 0.02, 0.16);
        add(handL, 'box', '#9fd8ff', 0.34, 0.02, 0.48, 0, 0.045, 0.16, { emissive: 0x2a7fd0, ei: 0.9 });
        break;
      case 'mouse':
        add(handR, 'box', '#2a2d35', 0.18, 0.12, 0.26, 0, -0.02, 0.12);
        add(handR, 'box', '#6a7282', 0.04, 0.03, 0.12, 0, 0.045, 0.12);
        break;
      case 'goggles':
        add(accHeadGroup, 'box', '#2a1f3d', 0.66, 0.16, 0.08, 0, 0.43, 0.42, { opacity: 0.95 });
        add(accHeadGroup, 'box', '#a855f7', 0.5, 0.11, 0.04, 0, 0.43, 0.46, { emissive: 0x6a2fc0, ei: 0.7, opacity: 0.85 });
        add(accHeadGroup, 'box', '#2a1f3d', 0.86, 0.05, 0.04, 0, 0.43, 0.39);
        break;
      case 'glasses':
        add(accHeadGroup, 'box', '#15171c', 0.58, 0.045, 0.05, 0, 0.48, 0.42);
        add(accHeadGroup, 'box', '#9fd0ff', 0.2, 0.13, 0.04, -0.15, 0.42, 0.43, { opacity: 0.55 });
        add(accHeadGroup, 'box', '#9fd0ff', 0.2, 0.13, 0.04, 0.15, 0.42, 0.43, { opacity: 0.55 });
        break;
      case 'shades':
        add(accHeadGroup, 'box', '#15171c', 0.68, 0.17, 0.08, 0, 0.42, 0.42, { opacity: 0.92 });
        add(accHeadGroup, 'box', '#38f0c8', 0.22, 0.1, 0.035, -0.16, 0.42, 0.47, { emissive: 0x1a9a80, ei: 0.6 });
        add(accHeadGroup, 'box', '#ffd94a', 0.22, 0.1, 0.035, 0.16, 0.42, 0.47, { emissive: 0x9a7a00, ei: 0.6 });
        break;
      case 'headphones':
        add(accHeadGroup, 'torus', '#2c303a', 0.95, 0.95, 0.7, 0, 0.76, 0, { rx: Math.PI / 2 });
        add(accHeadGroup, 'cyl', '#3c4250', 0.18, 0.16, 0.2, -0.45, 0.42, 0, { rz: Math.PI / 2 });
        add(accHeadGroup, 'cyl', '#3c4250', 0.18, 0.16, 0.2, 0.45, 0.42, 0, { rz: Math.PI / 2 });
        break;
      case 'pencil':
        add(accHeadGroup, 'cyl', '#f2c94c', 0.06, 0.62, 0.06, 0.43, 0.58, -0.02, { rx: 0.5, rz: 0.2 });
        add(accHeadGroup, 'cone', '#e8b4a0', 0.07, 0.12, 0.07, 0.43, 0.84, 0.12, { rx: 0.5, rz: 0.2 });
        break;
      case 'orbitAtom':
        for (let i = 0; i < 3; i++) {
          const ring = add(accTorsoGroup, 'torus', ['#6fe3c8', '#6ea8ff', '#ffd94a'][i], 1.0, 1.0, 0.5, 0, 0.5, 0,
            { rx: i * 1.05, rz: i * 0.7, emissive: [0x1a8f75, 0x2a5fd6, 0x8a6200][i], ei: 0.8, basic: true });
          dynamicObjects.push({ parent: ring, type: 'spin', speed: 1.2 + i * 0.4, axis: 'y' });
        }
        add(accTorsoGroup, 'sphere', '#ffd94a', 0.16, 0.16, 0.16, 0, 0.5, 0, { emissive: 0xc9a600, ei: 0.9 });
        break;
      case 'holo': {
        add(accHeadGroup, 'box', '#6ea8ff', 0.34, 0.22, 0.04, -0.34, 0.48, 0.36, { opacity: 0.5, emissive: 0x2a6fd6, ei: 0.7 });
        const ring = add(accHeadGroup, 'torus', '#6fe3c8', 0.42, 0.26, 0.25, -0.34, 0.48, 0.37, { emissive: 0x1a9a80, ei: 0.8, basic: true });
        dynamicObjects.push({ parent: ring, type: 'spin', speed: 2.0, axis: 'z' });
        break;
      }
      case 'ribbon':
        add(accHeadGroup, 'box', '#e88aa8', 0.28, 0.16, 0.08, -0.26, 0.74, 0.22);
        add(accHeadGroup, 'sphere', '#d4557c', 0.1, 0.1, 0.1, -0.26, 0.74, 0.28);
        break;
      case 'scarf':
        add(accTorsoGroup, 'box', '#8c4a5e', 0.74, 0.16, 0.58, 0, 0.9, 0);
        add(accTorsoGroup, 'box', '#8c4a5e', 0.16, 0.4, 0.08, 0.24, 0.62, 0.26);
        break;
      case 'beaker':
        add(handR, 'cyl', '#dff6ff', 0.18, 0.36, 0.18, 0, -0.06, 0.1, { opacity: 0.55 });
        add(handR, 'cyl', '#4fc9e8', 0.13, 0.16, 0.13, 0, -0.14, 0.1, { opacity: 0.85, emissive: 0x1a7f9a, ei: 0.4 });
        break;
      case 'magnifier':
        add(handR, 'torus', '#c9b184', 0.42, 0.42, 0.4, 0, 0.02, 0.14, { ry: Math.PI / 2 });
        add(handR, 'cyl', '#5c4630', 0.05, 0.3, 0.05, 0, -0.22, 0.02, { rx: 0.6 });
        break;
      case 'tesla': {
        add(handR, 'cyl', '#6a7282', 0.06, 0.58, 0.06, 0, 0.02, 0.2, { rx: Math.PI / 2 });
        const tip = add(handR, 'sphere', '#ffe23d', 0.16, 0.16, 0.16, 0, 0.02, 0.5, { emissive: 0xd6b000, ei: 0.95 });
        dynamicObjects.push({ parent: tip, type: 'pulse', base: 0.14, amp: 0.05, speed: 9 });
        break;
      }
      case 'wings':
        for (const s of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            add(accBackGroup, 'box', '#f4f7fc', 0.65 - i * 0.08, 0.16, 0.06,
              s * (0.42 + i * 0.12), 0.25 - i * 0.16, -0.04 - i * 0.03, { rz: s * (0.45 + i * 0.22), ry: s * -0.15, emissive: 0xbfd8ff, ei: 0.3 });
          }
        }
        break;
      case 'flask':
        add(handR, 'cone', '#c9f2ff', 0.26, 0.36, 0.26, 0, -0.1, 0.12, { opacity: 0.7 });
        add(handR, 'cyl', '#dff6ff', 0.08, 0.16, 0.08, 0, 0.13, 0.12, { opacity: 0.7 });
        break;
      case 'telescope':
        add(handR, 'cyl', '#b8c2cb', 0.1, 0.72, 0.1, 0, 0.04, 0.28, { rx: Math.PI / 2 });
        add(handR, 'cyl', '#d4af53', 0.13, 0.08, 0.13, 0, 0.04, 0.5, { rx: Math.PI / 2 });
        break;
      case 'crystal': {
        const cr = add(handR, 'octa', '#b79cff', 0.24, 0.3, 0.24, 0, 0.02, 0.2, { emissive: 0x5a3fd0, ei: 0.85 });
        dynamicObjects.push({ parent: cr, type: 'spin', speed: 1.8, axis: 'y' });
        break;
      }
    }
  }

  /* ---------- 장착 적용 ---------- */
  function applyOutfit(desc) {
    torsoBodyMat.color.set(desc.body);
    torsoFrontMat.color.set(0xffffff);
    sleeveMat.color.set(desc.sleeve);
    pantsMat.color.set(desc.pants);
    clearGroup(extraGroup);
    if (desc.pack) {
      extraGroup.add(piece('box', '#dfe4ee', 0.62, 0.6, 0.24, 0, 0.45, -0.36));
      extraGroup.add(piece('box', '#3a8fd0', 0.4, 0.14, 0.04, 0, 0.5, -0.49, { emissive: 0x1a5f9a, ei: 0.5 }));
    }
    if (desc.coat) {
      extraGroup.add(piece('box', desc.body, 0.92, 0.28, 0.52, 0, 0.0, 0));
    }
    if (desc.glow) {
      extraGroup.add(piece('box', desc.glow, 0.06, 0.5, 0.5, -0.45, 0.45, 0, { emissive: 0x1a9ab5, ei: 0.9 }));
      extraGroup.add(piece('box', desc.glow, 0.06, 0.5, 0.5, 0.45, 0.45, 0, { emissive: 0x1a9ab5, ei: 0.9 }));
      extraGroup.add(piece('box', desc.glow, 0.5, 0.07, 0.5, 0, 0.5, 0.26, { emissive: 0x1a9ab5, ei: 0.7 }));
    }
    if (desc.hood) {
      extraGroup.add(piece('box', desc.body, 0.9, 0.16, 0.88, 0, 1.66, -0.02));
      extraGroup.add(piece('box', desc.body, 0.14, 0.84, 0.86, -0.46, 1.3, -0.02));
      extraGroup.add(piece('box', desc.body, 0.14, 0.84, 0.86, 0.46, 1.3, -0.02));
      extraGroup.add(piece('box', desc.body, 0.86, 0.84, 0.14, 0, 1.3, -0.46));
    }
    if (avatar.outfit === 'outfit_hero') {
      extraGroup.add(piece('octa', '#f6d15a', 0.26, 0.26, 0.08, 0, 0.56, 0.25, { emissive: 0x9a7a00, ei: 0.6 }));
    }
    if (avatar.outfit === 'outfit_champ') {
      extraGroup.add(piece('box', '#f6d15a', 0.5, 0.1, 0.1, 0, 0.8, 0.22, { emissive: 0x8a6200, ei: 0.5 }));
    }
  }

  async function setAvatar(next, opts = {}) {
    const av = normalizeAvatar(next);
    avatar = av;
    const token = ++buildToken;

    const swapMap = (material, tex, color = 0xffffff) => {
      if (!tex) return;
      const old = material.map;
      material.map = tex;
      material.color.set(color);
      material.needsUpdate = true;
      if (old && old !== tex) old.dispose?.();
    };

    // 배경(어떤 bg든 SVG 그대로 동그란 배지로)
    svgToTexture(bgSvg(av), 256, 256).then((tex) => {
      if (token !== buildToken) { tex?.dispose?.(); return; }
      if (tex) { bgTexture = tex; swapMap(bgMat, tex); }
    });

    // 몸통·팔·다리 색
    const od = SKIN_DESCRIPTORS.outfit[av.outfit] || {};
    applyOutfit(od);

    // 얼굴 텍스처 (앞/뒤)
    const headBackTexP = svgToTexture(headSvg(av, 'back'), 256, 256, HEAD_SKIN);
    const headFrontTexP = svgToTexture(headSvg(av, 'front'), 256, 256, HEAD_SKIN);
    Promise.all([headFrontTexP, headBackTexP]).then(([ft, bt]) => {
      if (token !== buildToken) { ft?.dispose?.(); bt?.dispose?.(); return; }
      swapMap(headFrontMat, ft); swapMap(headBackMat, bt);
    });

    // 몸통 텍스처
    svgToTexture(torsoSvg(av), 256, 128, od.body || '#e8e8ee').then((tex) => {
      if (token !== buildToken) { tex?.dispose?.(); return; }
      swapMap(torsoFrontMat, tex);
    });

    // 망토/뒤판 (outfit.behind)
    const behSvg = behindSvg(av);
    if (behSvg) {
      cloakMesh.visible = true;
      svgToTexture(behSvg, 256, 162).then((tex) => {
        if (token !== buildToken) { tex?.dispose?.(); return; }
        swapMap(cloakMat, tex);
      });
    } else {
      cloakMesh.visible = false;
    }

    // 머리카락·모자·소품·펫·오라 (동기 지오메트리)
    clearGroup(hairGroup); clearGroup(hatGroup); clearGroup(accHeadGroup);
    clearGroup(accTorsoGroup); clearGroup(accBackGroup); clearGroup(handL); clearGroup(handR);
    clearGroup(petGroup); clearGroup(auraGroup);
    dynamicObjects.length = 0;

    const hairD = SKIN_DESCRIPTORS.hair[av.hair];
    if (hairD && !od.hood) hairGroup.add(buildHair(hairD));
    const hatD = SKIN_DESCRIPTORS.hat[av.hat];
    if (hatD && !od.hood) {
      const h = buildHat(hatD);
      hatGroup.add(h);
      if (h.userData.bob) dynamicObjects.push({ parent: h.userData.bob, type: 'bob', baseY: h.userData.bob.position.y, amp: 0.08, speed: 2.2 });
    }
    const accD = SKIN_DESCRIPTORS.acc[av.acc];
    if (accD) buildAcc(accD.geom);

    const petD = SKIN_DESCRIPTORS.pet[av.pet];
    if (petD && petD.style !== 'none') {
      const pet = buildPet(petD.style, registerDyn);
      if (pet) petGroup.add(pet);
    }
    const auraD = SKIN_DESCRIPTORS.aura[av.aura];
    if (auraD && auraD.style !== 'none') {
      const aura = buildAura(auraD.style, registerDyn);
      if (aura) auraGroup.add(aura);
    } else registerDyn({ obj: null, type: 'none' });

    dynamicObjects.push(...dynamics.splice(0));
    if (opts.onChange) opts.onChange(av);
    return av;
  }

  /* ---------- 애니메이션 ---------- */
  const pose = { legL: 0, legR: 0, armL: 0, armR: 0, lean: 0 };
  let t0 = performance.now();

  function update(dt, st, camera) {
    const t = (performance.now() - t0) / 1000;
    const k = 1 - Math.exp(-dt * 14);

    // 수영·점프 자세 목표값
    let tLegL, tLegR, tArmL, tArmR, lean = 0;
    let bobY = 0, bodyY = 0;
    if (st.swim) {
      const sw = Math.sin(st.phase || 0);
      tLegL = sw * 0.55; tLegR = -sw * 0.55;
      tArmL = -0.8 + sw * 0.9; tArmR = -0.8 - sw * 0.9;
      lean = 0.95; bobY = Math.sin(t * 3.1) * 0.05;
      bodyY = 0.12;
    } else if (!st.onGround) {
      tLegL = 0.35; tLegR = -0.3; tArmL = -2.0; tArmR = -2.0; lean = -0.08; bobY = 0;
    } else if (st.moving) {
      const sw = Math.sin(st.phase || 0);
      const amp = st.running ? 1.05 : 0.72;
      tLegL = sw * amp; tLegR = -sw * amp;
      tArmL = -sw * amp * 0.95; tArmR = sw * amp * 0.95;
      bobY = Math.abs(Math.sin(st.phase || 0)) * (st.running ? 0.07 : 0.035);
    } else {
      // 대기: 숨쉬기
      tLegL = 0; tLegR = 0;
      tArmL = Math.sin(t * 1.8) * 0.05; tArmR = -Math.sin(t * 1.8) * 0.05;
      const breath = 1 + Math.sin(t * 2.1) * 0.018;
      torsoGroup.scale.set(1, breath, 1);
      bodyY = Math.sin(t * 2.1) * 0.015;
      head.rotation.x = Math.sin(t * 1.3) * 0.025;
    }
    if (st.moving || st.swim || !st.onGround) {
      torsoGroup.scale.y += (1 - torsoGroup.scale.y) * k;
      head.rotation.x += (0 - head.rotation.x) * k;
    }

    pose.legL += (tLegL - pose.legL) * k;
    pose.legR += (tLegR - pose.legR) * k;
    pose.armL += (tArmL - pose.armL) * k;
    pose.armR += (tArmR - pose.armR) * k;
    pose.lean += (lean - pose.lean) * k;

    legL.rotation.x = pose.legL;
    legR.rotation.x = pose.legR;
    armL.rotation.x = pose.armL;
    armR.rotation.x = pose.armR;
    character.rotation.x = pose.lean;
    character.position.y = bobY + bodyY;

    // 그림자는 지면에 고정 (수영 중엔 흐리게)
    shadow.position.y = 0.04 - (st.swim ? 0.5 : 0);
    shadow.material.opacity = st.swim ? 0.12 : 0.28;

    // 배경 배지: 카메라 반대쪽(캐릭터 뒤)에 띄운다
    if (camera && bgMat.map) {
      const dx = group.position.x - camera.position.x;
      const dz = group.position.z - camera.position.z;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len, uz = dz / len;
      const yaw = group.rotation.y;
      const lx = ux * Math.cos(yaw) - uz * Math.sin(yaw);
      const lz = ux * Math.sin(yaw) + uz * Math.cos(yaw);
      bgSprite.position.set(lx * 0.62, 1.3, lz * 0.62);
    }

    // 펫 따라오기 (제자리 통통 + 살짝 궤도) — 앞·뒤 어느 각도에서도 잘 보이게 옆쪽에
    petGroup.position.set(1.15 + Math.sin(t * 0.7) * 0.18, 0.05 + Math.sin(t * 2.3) * 0.06, -0.25 + Math.cos(t * 0.6) * 0.2);
    petGroup.rotation.y = Math.sin(t * 0.8) * 0.35;

    // 동적 오브젝트(펫 회전자·오라·코어 등)
    for (const d of dynamicObjects) {
      if (!d) continue;
      if (d.type === 'aura') { d.update(dt, t); continue; }
      if (d.type === 'drone') {
        for (const r of d.rotors || []) r.rotation.y += dt * 24;
        d.obj.position.y = Math.sin(t * 3) * 0.06;
        continue;
      }
      if (d.type === 'atom') {
        d.rings.forEach((r, i) => { r.rotation.y += dt * (1.2 + i * 0.4); r.rotation.x += dt * 0.5; });
        continue;
      }
      if (d.type === 'bounce') { d.obj.scale.y = 1 + Math.sin(t * 5) * 0.12; d.obj.scale.x = 1 - Math.sin(t * 5) * 0.06; continue; }
      if (d.type === 'hover') { d.obj.position.y = Math.sin(t * (d.speed || 2)) * (d.amp || 0.08); continue; }
      const obj = d.parent || d.obj;
      if (!obj) continue;
      if (d.type === 'spin') {
        if (d.axis === 'x') obj.rotation.x += dt * d.speed;
        else if (d.axis === 'z') obj.rotation.z += dt * d.speed;
        else obj.rotation.y += dt * d.speed;
      } else if (d.type === 'bob') {
        obj.position.y = d.baseY + Math.sin(t * d.speed) * d.amp;
      } else if (d.type === 'pulse') {
        const sc = d.base + Math.sin(t * d.speed) * d.amp;
        obj.scale.set(sc * 2, sc * 2, sc * 2);
      }
    }
  }

  function dispose() {
    for (const m of [headFrontMat, headBackMat, torsoFrontMat, cloakMat, bgMat]) {
      m.map?.dispose?.();
      m.dispose?.();
    }
  }

  return {
    group, character, body: { legL, legR, armL, armR, torsoGroup, neck, head },
    setAvatar, update, dispose,
    getAvatar() { return { ...avatar }; },
    verifyCoverage: () => verifyCoverage(PARTS),
    get avatarDescriptor() { return avatar; },
    groups: { hairGroup, hatGroup, accHeadGroup, accTorsoGroup, accBackGroup, handL, handR, petGroup, auraGroup, extraGroup, cloakMesh, bgSprite },
  };
}

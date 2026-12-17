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
    acc_bandaid: { geom: 'bandaid' },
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
 * 1.5. 얼굴형 3종 둥근 3D 머리 — 둥근 정도(곡률·코너 반경·비율)가 뚜렷이 다른 3가지
 *   round  : 가장 동글동글한 넓은 타원체(코너 반경 최대)
 *   slim   : 가로가 좁고 턱이 갸름한 세로 계란형(아래로 갈수록 좁아지는 taper)
 *   square : 모서리가 둥글려진 로블록스풍 사각둥근형
 * ===================================================================== */
export const HEAD_CY = 0.40;
export const HEAD_SHAPES = {
  round:  { w: 0.88, h: 0.80, d: 0.86, r: 0.385, taper: 0.00, label: '둥근' },
  slim:   { w: 0.66, h: 0.90, d: 0.74, r: 0.280, taper: 0.30, label: '갸름한' },
  square: { w: 0.84, h: 0.80, d: 0.80, r: 0.140, taper: 0.00, label: '둥근 모서리 네모' },
};

function shapeDims(s) {
  const a = s.w / 2, b = s.h / 2, c = s.d / 2;
  const r = Math.max(0.001, Math.min(s.r, a, b, c) * 0.998);
  return { a, b, c, r, A: a - r, B: b - r, C: c - r };
}

const headGeoCache = new Map();
const headShellCache = new Map();
const rboxCache = new Map();

function taperAt(taper, b, y) {
  if (!taper) return { f: 1, fp: 0 };
  const t = Math.max(0, Math.min(1, (y / b + 1) / 2));
  const sm = t * t * (3 - 2 * t);
  return { f: (1 - taper) + taper * sm, fp: taper * 6 * t * (1 - t) / (2 * b) };
}

// 둥근 머리 지오메트리 (BoxGeometry 6면 그룹 유지 → 앞면 headFrontMat, 뒷면 headBackMat 그대로 사용)
export function buildHeadGeometry(shapeKey, seg = 20) {
  const key = shapeKey + '|' + seg;
  const hit = headGeoCache.get(key);
  if (hit) return hit;
  const s = HEAD_SHAPES[shapeKey] || HEAD_SHAPES.round;
  const { b, r, A, B, C } = shapeDims(s);
  const g = new T.BoxGeometry(1, 1, 1, seg, seg, seg);
  const pos = g.attributes.position, norm = g.attributes.normal, uv = g.attributes.uv;
  const count = pos.count;
  const qx = new Float32Array(count), qy = new Float32Array(count), qz = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    qx[i] = pos.getX(i) * s.w; qy[i] = pos.getY(i) * s.h; qz[i] = pos.getZ(i) * s.d;
  }
  const taper = s.taper || 0;
  for (let i = 0; i < count; i++) {
    const px0 = qx[i], py0 = qy[i], pz0 = qz[i];
    const ix = Math.max(-A, Math.min(A, px0));
    const iy = Math.max(-B, Math.min(B, py0));
    const iz = Math.max(-C, Math.min(C, pz0));
    const dx = px0 - ix, dy = py0 - iy, dz = pz0 - iz;
    const dl = Math.hypot(dx, dy, dz) || 1;
    const nx0 = dx / dl, ny0 = dy / dl, nz0 = dz / dl;
    let px = ix + nx0 * r, py = iy + ny0 * r, pz = iz + nz0 * r;
    let nx = nx0, ny = ny0, nz = nz0;
    if (taper > 0) {
      const { f, fp } = taperAt(taper, b, py);
      px *= f; pz *= f;
      const mx = nx0 / f, mz = nz0 / f;
      const my = ny0 - (fp / f) * ((ix + nx0 * r) * nx0 + (iz + nz0 * r) * nz0);
      const ml = Math.hypot(mx, my, mz) || 1;
      nx = mx / ml; ny = my / ml; nz = mz / ml;
    }
    pos.setXYZ(i, px, py, pz);
    norm.setXYZ(i, nx, ny, nz);
  }
  // 앞(+z)·뒤(-z) 면 UV를 평면 투영으로: 얼굴/뒷머리 SVG가 얼굴형 가로·세로 비율을 그대로 따라간다
  const perFace = (seg + 1) * (seg + 1);
  for (let i = 0; i < count; i++) {
    const face = Math.floor(i / perFace);
    // Three.js BoxGeometry 관례(윗변 v=1)와 동일하게: 위→v=1, 아래→v=0
    if (face === 4) uv.setXY(i, qx[i] / s.w + 0.5, 0.5 + qy[i] / s.h);
    else if (face === 5) uv.setXY(i, 0.5 - qx[i] / s.w, 0.5 + qy[i] / s.h);
  }
  g.userData.orig = { qx, qy, qz }; // 셸 영역 판정용 원래 큐브 좌표(둥글리기 전)
  g.computeBoundingSphere();
  headGeoCache.set(key, g);
  return g;
}

// 둥근 모서리 박스 (의상 소매·밑단·신발 등 3D 의상 레이어 공용)
function roundedBoxGeometry(w, h, d, r = 0.04, seg = 3) {
  const rr0 = Math.max(0.006, Math.min(r, w / 2, h / 2, d / 2));
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${rr0.toFixed(3)}|${seg}`;
  const hit = rboxCache.get(key);
  if (hit) return hit;
  const g = new T.BoxGeometry(w, h, d, seg, seg, seg);
  const pos = g.attributes.position, nor = g.attributes.normal;
  const a = w / 2, b = h / 2, c = d / 2;
  const A = a - rr0, B = b - rr0, C = c - rr0;
  for (let i = 0; i < pos.count; i++) {
    const px0 = pos.getX(i), py0 = pos.getY(i), pz0 = pos.getZ(i);
    const ix = Math.max(-A, Math.min(A, px0));
    const iy = Math.max(-B, Math.min(B, py0));
    const iz = Math.max(-C, Math.min(C, pz0));
    const dx = px0 - ix, dy = py0 - iy, dz = pz0 - iz;
    const dl = Math.hypot(dx, dy, dz) || 1;
    pos.setXYZ(i, ix + dx / dl * rr0, iy + dy / dl * rr0, iz + dz / dl * rr0);
    nor.setXYZ(i, dx / dl, dy / dl, dz / dl);
  }
  g.computeBoundingSphere();
  rboxCache.set(key, g);
  return g;
}

function makeFit(shapeKey) {
  const key = HEAD_SHAPES[shapeKey] ? shapeKey : 'round';
  const s = HEAD_SHAPES[key];
  return {
    shape: key, ...s, cy: HEAD_CY,
    sx: s.w / 0.78, sy: s.h / 0.78, sz: s.d / 0.78,
    top: HEAD_CY + s.h / 2, bottom: HEAD_CY - s.h / 2,
    side: s.w / 2, front: s.d / 2, back: -s.d / 2,
  };
}

// 앞(+z) 표면의 z — x, yRel(머리 중심 기준 상대 y)
function headFrontZ(fit, x, yRel) {
  const { b, r, A, B, C } = shapeDims(fit);
  let x0 = x, f = 1;
  if (fit.taper) {
    const t = Math.max(0, Math.min(1, (yRel / b + 1) / 2));
    const sm = t * t * (3 - 2 * t);
    f = (1 - fit.taper) + fit.taper * sm;
    x0 = x / f;
  }
  const dx = Math.max(0, Math.abs(x0) - A);
  const dy = Math.max(0, Math.abs(yRel) - B);
  const rem = r * r - dx * dx - dy * dy;
  if (rem <= 0) return 0;
  return (C + Math.sqrt(Math.max(0, rem))) * f;
}

// 꼭대기(+y) 표면의 yRel(머리 중심 기준) — x, z 위치의 윗면 높이
function headTopY(fit, x, z) {
  const { r, A, B, C } = shapeDims(fit);
  const dx = Math.max(0, Math.abs(x) - A);
  const dz = Math.max(0, Math.abs(z) - C);
  const rem = r * r - dx * dx - dz * dz;
  if (rem <= 0) return 0;
  return B + Math.sqrt(Math.max(0, rem));
}

// 옆(+x) 표면의 x — yRel, z 위치의 옆면
function headSideX(fit, yRel, z) {
  const { b, r, A, B, C } = shapeDims(fit);
  const dy = Math.max(0, Math.abs(yRel) - B);
  const dz = Math.max(0, Math.abs(z) - C);
  const rem = r * r - dy * dy - dz * dz;
  if (rem <= 0) return 0;
  const f = fit.taper ? taperAt(fit.taper, b, yRel).f : 1;
  return (A + Math.sqrt(Math.max(0, rem))) * f;
}

// 방향(중심에서 바깥으로) → 둥근 머리 표면 위 점(법선 포함). offset 만큼 표면 바깥으로 띄운다
function headSurface(fit, dx, dy, dz, offset = 0) {
  const len = Math.hypot(dx, dy, dz) || 1;
  dx /= len; dy /= len; dz /= len;
  const { b, r, A, B, C } = shapeDims(fit);
  let lo = 0, hi = Math.max(fit.w, fit.h, fit.d) * 1.2;
  for (let k = 0; k < 28; k++) {
    const mid = (lo + hi) / 2;
    const px = dx * mid, py = dy * mid, pz = dz * mid;
    const qx = Math.max(Math.abs(px) - A, 0), qy = Math.max(Math.abs(py) - B, 0), qz = Math.max(Math.abs(pz) - C, 0);
    const outside = Math.hypot(qx, qy, qz);
    const inside = Math.min(Math.max(Math.abs(px) - A, Math.abs(py) - B, Math.abs(pz) - C), 0);
    if (outside + inside - r < 0) lo = mid; else hi = mid;
  }
  const t = (lo + hi) / 2;
  const p0x = dx * t, p0y = dy * t, p0z = dz * t;
  const ix = Math.max(-A, Math.min(A, p0x)), iy = Math.max(-B, Math.min(B, p0y)), iz = Math.max(-C, Math.min(C, p0z));
  let nx = p0x - ix, ny = p0y - iy, nz = p0z - iz;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  let px = p0x, py = p0y, pz = p0z, mx = nx, my = ny, mz = nz;
  if (fit.taper) {
    const { f, fp } = taperAt(fit.taper, b, p0y);
    px *= f; pz *= f;
    mx = nx / f; mz = nz / f;
    my = ny - (fp / f) * (p0x * nx + p0z * nz);
    const ml = Math.hypot(mx, my, mz) || 1;
    mx /= ml; my /= ml; mz /= ml;
  }
  return {
    x: px + mx * offset, y: HEAD_CY + py + my * offset, z: pz + mz * offset,
    yRel: py, nx: mx, ny: my, nz: mz,
  };
}

// 머리 표면을 감싸는 껍질(머리카락 캡·모자 챙·후드·고글 밴드)
//  예전에는 영역 밖 삼각형을 잘라내 경계가 격자 눈금대로 계단처럼 각졌다.
//  지금은 삼각형을 모두 두고 꼭짓점마다 두께만 연속적으로 바꾸다:
//   · 영역 판정(0/1)을 표면 위 방향(접선)으로 여러 번 샘플링해 부드러운 값으로 만든다
//     (큐브 면·모서리에서도 값이 이어지도록 메시 이웃이 아니라 '방향'으로 샘플링한다)
//   · 영역 안은 제 두께, 경계는 둥글게 엷어지며, 영역 밖은 머리 표면 안쪽으로 숨는다
function headShellGeometry(shapeKey, thick, regionKey, keep, seg = 46) {
  const cacheKey = `${shapeKey}|${thick}|${regionKey}|${seg}`;
  const hit = headShellCache.get(cacheKey);
  if (hit) return hit;
  const base = buildHeadGeometry(shapeKey, seg);
  const s = HEAD_SHAPES[shapeKey] || HEAD_SHAPES.round;
  const bp = base.attributes.position, bn = base.attributes.normal, buv = base.attributes.uv;
  const count = bp.count;
  const idx = base.index.array;
  const orig = base.userData.orig;
  const a = s.w / 2, b = s.h / 2, c = s.d / 2;

  // 방향 → 큐브 좌표(부드러운 p=6 노름: 모서리에서도 샘플 위치가 튀지 않아 경계가 매끈하다)
  const dirCube = (x, y, z) => {
    const m = Math.pow(Math.pow(Math.abs(x), 6) + Math.pow(Math.abs(y), 6) + Math.pow(Math.abs(z), 6), 1 / 6) || 1;
    return [x / m, y / m, z / m];
  };
  const RINGS = [[0.08, 1.0], [0.19, 0.72], [0.33, 0.5]];
  const smoothstep = (t) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
  let field = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = orig.qx[i] / a, v = orig.qy[i] / b, w = orig.qz[i] / c;
    const len = Math.hypot(u, v, w) || 1;
    const nx = u / len, ny = v / len, nz = w / len;
    // 접선 기저(방향 벡터 기준)
    let t1x = -ny, t1y = nx, t1z = 0;
    if (Math.hypot(t1x, t1y, t1z) < 1e-4) { t1x = 1; t1y = 0; t1z = 0; }
    const l1 = Math.hypot(t1x, t1y, t1z); t1x /= l1; t1y /= l1; t1z /= l1;
    const t2x = ny * t1z - nz * t1y, t2y = nz * t1x - nx * t1z, t2z = nx * t1y - ny * t1x;
    let sum = 0, wsum = 0;
    for (const [rad, wt] of RINGS) {
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const ca = Math.cos(ang) * rad, sa = Math.sin(ang) * rad;
        const qx = nx + t1x * ca + t2x * sa, qy = ny + t1y * ca + t2y * sa, qz = nz + t1z * ca + t2z * sa;
        const cc = dirCube(qx, qy, qz);
        sum += (keep(cc[0], cc[1], cc[2]) ? 1 : 0) * wt; wsum += wt;
      }
    }
    sum += (keep(u, v, w) ? 1 : 0) * 2.4; wsum += 2.4;
    field[i] = sum / wsum;
  }
  // 격자 이웃 평균을 몇 번 더 돌려 경계선의 계단 모서리를 둥굴게 다듬는다
  //  (방향 샘플링만으로는 격자 눈금이 남아, 머리카락 경계가 마이크로 계단처럼 보인다)
  {
    const nb = new Int32Array(count * 6);
    const deg = new Uint8Array(count);
    const link = (i, j) => { const d = deg[i]; if (d < 6) { nb[i * 6 + d] = j; deg[i] = d + 1; } };
    for (let t = 0; t < idx.length; t += 3) {
      const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
      link(i0, i1); link(i0, i2); link(i1, i0); link(i1, i2); link(i2, i0); link(i2, i1);
    }
    let f = field;
    for (let pass = 0; pass < 5; pass++) {
      const next = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        let acc = f[i] * 1.4, n = 1.4;
        for (let k = 0; k < deg[i]; k++) { acc += f[nb[i * 6 + k]]; n += 1; }
        next[i] = acc / n;
      }
      f = next;
    }
    field = f;
  }
  const SINK = Math.min(0.012, Math.max(0.006, thick * 0.45));
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    const nx = bn.getX(i), ny = bn.getY(i), nz = bn.getZ(i);
    const f = smoothstep((field[i] - 0.36) / 0.40);
    const th = thick * f - SINK * (1 - f);
    pos[i * 3] = x + nx * th; pos[i * 3 + 1] = y + ny * th; pos[i * 3 + 2] = z + nz * th;
    nor[i * 3] = nx; nor[i * 3 + 1] = ny; nor[i * 3 + 2] = nz;
    uv[i * 2] = buv.getX(i); uv[i * 2 + 1] = buv.getY(i);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setIndex(new T.BufferAttribute(idx.slice(), 1));
  g.computeBoundingSphere();
  headShellCache.set(cacheKey, g);
  return g;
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

/* 얼굴 텍스처 — 2D 얼굴 윤곽선·귀·앞머리 그림을 없애고 눈(eyes)·입(mouth)만 굽는다.
 * 3D 둥근 머리의 앞면 UV는 머리 정면 전체를 덮으므로, 120×120 부품 좌표계에서
 * 얼굴 폭(35~85)에 맞춘 56×58 크롭을 쓴다 → 눈(50·70, y55)이 머리 폭의 33% 간격,
 * 눈 높이 50%, 입 71%에 놓여 이마·볼·턱 여백이 고르다.
 * (예전 76 크롭은 눈·입이 얼굴 가운데에 작게 몰려 보였다) */
const FACE_VIEW = { x: 32, y: 26, w: 56, h: 58 };
// 눈·입 미세 위치(부품 좌표 단위) — 3D 머리 앞면에서 이마·볼·턱 여백이 고르게 보이도록
const FACE_TUNE = { eyeDy: 2, mouthDy: -3 };
function faceSvg(av) {
  const eyes = PARTS.eyes[av.eyes], mouth = PARTS.mouth[av.mouth];
  let s = SVG_OPEN(`${FACE_VIEW.x} ${FACE_VIEW.y} ${FACE_VIEW.w} ${FACE_VIEW.h}`, 336, 348, 'preserveAspectRatio="none"');
  s += `<g transform="translate(0 ${FACE_TUNE.eyeDy})">${callPart(eyes, 'draw')}</g>`;
  s += `<g transform="translate(0 ${FACE_TUNE.mouthDy})">${callPart(mouth, 'draw')}</g>`;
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
  cyl24: new T.CylinderGeometry(0.5, 0.5, 1, 24),
  torus: new T.TorusGeometry(0.5, 0.06, 8, 24),
  octa: new T.OctahedronGeometry(0.5, 0),
  circle: new T.CircleGeometry(0.5, 16),
};
const bowGeo = new T.TorusGeometry(0.5, 0.05, 6, 16, Math.PI * 1.1);

const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + '|' + (opts.emissive ?? '') + '|' + (opts.ei ?? '') + '|' + (opts.opacity ?? '') + '|' + (opts.flat ? 1 : 0) + '|' + (opts.basic ? 1 : 0) + '|' + (opts.ds ? 1 : 0);
  let m = matCache.get(key);
  if (!m) {
    if (opts.basic) {
      m = new T.MeshBasicMaterial({ color, transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1, side: opts.ds ? T.DoubleSide : T.FrontSide });
    } else {
      m = new T.MeshLambertMaterial({
        color, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 0.45,
        transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1, flatShading: !!opts.flat,
        side: opts.ds ? T.DoubleSide : T.FrontSide,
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
function buildHair(d, fit) {
  const g = new T.Group();
  const c = d.color;
  const sx = fit.sx, sy = fit.sy, sz = fit.sz;
  const HC = HEAD_CY;
  const up = new T.Vector3(0, 1, 0);
  const shell = (thick, key, keep, col = c, opts = {}) => {
    const geo = headShellGeometry(fit.shape, thick, key, keep);
    const m = new T.Mesh(geo, mat(col, { ds: true, ...opts }));
    m.position.y = HC; // 셸 지오메트리는 머리 중심(0) 기준 → 목 원점(0)에서 머리 높이로 올림
    g.add(m); return m;
  };
  const put = (geo, col, w, h, dp, x, y, z, o = {}) => {
    const m = piece(geo, col, w, h, dp, x, y, z, o); g.add(m); return m;
  };
  // 기존 0.78 큐브 머리 기준 좌표 → 얼굴형 비율에 맞춰 머리 중심 기준으로 변환
  const sc = (geo, col, w, h, dp, x, y, z, o = {}) =>
    put(geo, col, w * sx, h * sy, dp * sz, x * sx, HC + (y - HC) * sy, z * sz, o);
  // 머리 표면 위 방향(dir)에 덩어리 얹기
  const on = (geo, col, w, h, dp, dir, off = 0.05, o = {}) => {
    const p = headSurface(fit, dir[0], dir[1], dir[2], off);
    const m = piece(geo, col, w, h, dp, p.x, p.y, p.z, o);
    if (o.orient) {
      m.quaternion.setFromUnitVectors(up, new T.Vector3(p.nx, p.ny, p.nz).normalize());
      if (o.tilt) m.rotateZ(o.tilt);
    }
    g.add(m); return m;
  };
  // 머리카락 기본 영역 — ‘방향’(방위각 az·높이 el)으로 정의해 큐브 모서리에서도 경계가 이어진다.
  //  이마선은 정면에서 가장 높고 관자놀이로 갈수록 낮아지며, 뒤로 갈수록 뒷목까지 내려온다.
  //  cu: 가르마 좌우 오프셋(rad, +면 오른쪽으로 치우침)
  const hairLine = (u, v, w, cu = 0) => {
    const len = Math.hypot(u, v, w) || 1;
    const el = v / len;
    const az = Math.abs(Math.atan2(u, w) - cu);
    const edge = 0.47 - 0.99 * (1 - Math.cos(Math.min(Math.PI, az))) / 2;
    return el > edge;
  };
  const capShort = (thick, key, col = c, opts = {}) =>
    shell(thick, key, (u, v, w) => hairLine(u, v, w, opts.part || 0), col, opts);
  // 이마 위 볼록한 앞머리 망울(캡 안쪽에만 얹어 경계 틈이 안 생긴다)
  const fringe = (thick, key, col = c, opts = {}) =>
    shell(thick, key, (u, v, w) => w > 0.52 && v > 0.58 - 0.16 * u * u, col, opts);

  switch (d.style) {
    case 'short':
      capShort(0.022, 'short');
      fringe(0.034, 'short-fringe');
      break;
    case 'buzz':
      shell(0.008, 'buzz', (u, v, w) => v > 0.44 || (w < 0.05 && v > 0.02) || (Math.abs(u) > 0.72 && w < 0.4 && v > 0.04));
      break;
    case 'spiky': {
      capShort(0.02, 'spiky');
      const dirs = [[0, 1, 0.38], [0, 1, -0.08], [-0.55, 1, 0.08], [0.55, 1, 0.08], [-0.38, 1, -0.52], [0.38, 1, -0.52], [0, 1, -0.56]];
      for (const dr of dirs) on('cone', c, 0.26, 0.42, 0.26, dr, 0.09, { orient: true });
      break;
    }
    case 'mohawk': {
      shell(0.03, 'mohawk', (u, v, w) => Math.abs(u) < 0.26 && v > 0.20);
      for (const wDir of [0.66, 0.34, 0.0, -0.34, -0.66]) {
        on('cone', c, 0.18, 0.42, 0.22, [0, 1, wDir], 0.05, { orient: true });
      }
      break;
    }
    case 'queue': {
      capShort(0.02, 'queue');
      const b0 = headSurface(fit, 0, 0.05, -1, 0.05);
      put('sphere', c, 0.22, 0.24, 0.22, b0.x, b0.y, b0.z);
      put('sphere', c, 0.19, 0.22, 0.19, b0.x, b0.y - 0.18, b0.z - 0.07);
      put('sphere', c, 0.17, 0.24, 0.17, b0.x, b0.y - 0.38, b0.z - 0.11);
      put('sphere', c, 0.15, 0.24, 0.15, b0.x, b0.y - 0.58, b0.z - 0.12);
      break;
    }
    case 'pineapple': {
      shell(0.032, 'pineapple', (u, v, w) => v > 0.26);
      on('sphere', c, 0.58, 0.5, 0.58, [0, 1, 0], 0.12, { flat: true });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const p = headSurface(fit, Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35, 0.30);
        const m = piece('cone', '#38934a', 0.14, 0.36, 0.14, p.x, p.y + 0.14, p.z);
        m.rotation.z = -Math.cos(a) * 0.5; m.rotation.x = Math.sin(a) * 0.5;
        g.add(m);
      }
      break;
    }
    case 'heihachi': {
      shell(0.026, 'heihachi', (u, v, w) => v > 0.34 || (Math.abs(u) > 0.70 && v > -0.05 && w < 0.30));
      const L = headSurface(fit, -1, 0.75, 0, 0.10), R = headSurface(fit, 1, 0.75, 0, 0.10);
      const wl = piece('cone', c, 0.34, 0.72, 0.34, L.x - 0.08, L.y + 0.10, L.z); wl.rotation.z = 1.05; g.add(wl);
      const wr = piece('cone', c, 0.34, 0.72, 0.34, R.x + 0.08, R.y + 0.10, R.z); wr.rotation.z = -1.05; g.add(wr);
      on('sphere', c, 0.26, 0.22, 0.26, [-0.55, 1, 0], 0.05);
      on('sphere', c, 0.26, 0.22, 0.26, [0.55, 1, 0], 0.05);
      break;
    }
    case 'bald':
      break;
    case 'curly': {
      capShort(0.02, 'curly');
      const dirs = [[0.5, 0.95, 0.2], [-0.5, 0.95, 0.2], [0, 1, 0.35], [-0.4, 0.95, -0.45], [0.4, 0.95, -0.45], [0, 1, -0.3],
        [0.9, 0.55, 0.3], [-0.9, 0.55, 0.3], [0.95, 0.5, -0.25], [-0.95, 0.5, -0.25], [0, 0.6, -0.9], [0.6, 0.5, -0.7], [-0.6, 0.5, -0.7],
        [0.35, 0.95, 0.45], [-0.35, 0.95, 0.45]];
      for (const dr of dirs) on('sphere', c, 0.30, 0.30, 0.30, dr, 0.06);
      break;
    }
    case 'bob': {
      shell(0.03, 'bob-main', (u, v, w) => v > 0.42 || (w < 0.40 && v > -0.66));
      shell(0.036, 'bob-bang', (u, v, w) => w > 0.32 && v > 0.34);
      break;
    }
    case 'tied': {
      capShort(0.022, 'tied');
      const b = headSurface(fit, 0.25, 0.15, -1, 0.06);
      put('sphere', c, 0.22, 0.24, 0.22, b.x, b.y, b.z);
      put('sphere', c, 0.18, 0.36, 0.18, b.x + 0.04, b.y - 0.24, b.z - 0.10, { rz: 0.25 });
      break;
    }
    case 'long': {
      shell(0.03, 'long-main', (u, v, w) => v > 0.42 || (w < 0.46 && v > -0.98));
      fringe(0.035, 'long-fringe');
      const backZ = -fit.d / 2;
      put(roundedBoxGeometry(0.80 * sx, 0.66, 0.20, 0.05, 3), c, 1, 1, 1, 0, fit.bottom - 0.22, backZ + 0.04);
      put(roundedBoxGeometry(0.14, 0.46, 0.34 * sz, 0.045, 3), c, 1, 1, 1, -(fit.w / 2 - 0.01), fit.bottom + 0.16, -fit.d * 0.20);
      put(roundedBoxGeometry(0.14, 0.46, 0.34 * sz, 0.045, 3), c, 1, 1, 1, (fit.w / 2 - 0.01), fit.bottom + 0.16, -fit.d * 0.20);
      break;
    }
    case 'einstein': {
      shell(0.018, 'einstein', (u, v, w) => v > 0.46 || (Math.abs(u) > 0.72 && w < 0.3 && v > 0.1));
      const dirs = [[0.5, 1, 0.25], [-0.5, 1, 0.25], [0, 1, 0.1], [0.35, 1, -0.4], [-0.35, 1, -0.4], [0, 1, -0.45],
        [0.95, 0.5, 0.15], [-0.95, 0.5, 0.15], [0.6, 0.65, -0.6], [-0.6, 0.65, -0.6], [0, 0.95, 0.5]];
      for (const dr of dirs) on('sphere', c, 0.36, 0.36, 0.36, dr, 0.06);
      break;
    }
    case 'side': {
      capShort(0.022, 'side');
      shell(0.036, 'side-fringe', (u, v, w) => w > 0.25 && v > 0.34 && u > -0.45);
      shell(0.026, 'side-fringe2', (u, v, w) => w > 0.25 && v > 0.46 && u <= -0.45);
      break;
    }
    case 'bun': {
      capShort(0.022, 'bun');
      fringe(0.032, 'bun-fringe');
      on('sphere', c, 0.30, 0.30, 0.30, [0, 0.9, -0.55], 0.10);
      break;
    }
    case 'twin': {
      capShort(0.022, 'twin');
      fringe(0.032, 'twin-fringe');
      on('sphere', c, 0.30, 0.30, 0.30, [-0.95, 0.5, -0.15], 0.08);
      on('sphere', c, 0.30, 0.30, 0.30, [0.95, 0.5, -0.15], 0.08);
      break;
    }
    case 'flame': {
      capShort(0.02, 'flame', '#2b2b33');
      const fl = [[-0.35, 0.42, '#ff9d2e'], [0, 0.62, '#ffd23d'], [0.35, 0.46, '#ff7a1a'], [0.05, 0.40, '#ffb347']];
      fl.forEach(([u, h, col], i) => {
        const p = headSurface(fit, u, 1, (i % 2 ? 0.15 : -0.15), 0.02);
        const m = piece('cone', col, 0.3, h, 0.3, p.x, p.y + h * 0.42, p.z, { emissive: 0xff5a00, ei: 0.7 });
        m.rotation.z = -p.x * 0.9; g.add(m);
      });
      break;
    }
    case 'zero_g': {
      shell(0.012, 'zero_g', (u, v, w) => v > 0.44 || (w < 0.05 && v > 0.04));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const rr = Math.max(fit.w, fit.d) * 0.78 + 0.06;
        put('octa', c, 0.18, 0.18, 0.18, Math.cos(a) * rr, HC - 0.16 + (i % 3) * 0.26, Math.sin(a) * rr * 0.9, { emissive: 0x3aa0ff, ei: 0.5 });
      }
      break;
    }
    case 'neon': {
      shell(0.024, 'neon-base', (u, v, w) => v > 0.42 || (w < 0.06 && v > 0.0) || (Math.abs(u) > 0.72 && w < 0.4 && v > 0.05), '#1e2230');
      shell(0.04, 'neon-top', (u, v, w) => Math.abs(u) < 0.3 && v > 0.52, c, { emissive: 0x1fd6b0, ei: 0.85 });
      shell(0.045, 'neon-front', (u, v, w) => w > 0.35 && v > 0.36 && v <= 0.52 && Math.abs(u) < 0.6, c, { emissive: 0x1fd6b0, ei: 0.7 });
      break;
    }
    case 'cloud': {
      capShort(0.02, 'cloud');
      const dirs = [[-0.45, 1, 0.18], [0.45, 1, 0.18], [0, 1, 0.05], [-0.4, 0.95, -0.4], [0.4, 0.95, -0.4], [0, 0.9, -0.45], [0, 1, -0.1]];
      for (const dr of dirs) on('sphere', c, 0.36, 0.32, 0.36, dr, 0.08);
      break;
    }
    case 'volt': {
      capShort(0.022, 'volt', '#23252e');
      const p = headSurface(fit, 0, 1, 0, 0.08);
      put('box', c, 0.1, 0.42, 0.1, p.x - 0.14, p.y + 0.10, p.z, { rz: 0.5, emissive: 0xc9a600, ei: 0.9 });
      put('box', c, 0.1, 0.34, 0.1, p.x + 0.02, p.y + 0.16, p.z, { rz: -0.5, emissive: 0xc9a600, ei: 0.9 });
      put('box', c, 0.1, 0.36, 0.1, p.x + 0.16, p.y + 0.08, p.z, { rz: 0.55, emissive: 0xc9a600, ei: 0.9 });
      break;
    }
    case 'comet': {
      capShort(0.022, 'comet');
      const p = headSurface(fit, 0, 0.35, -1, 0.08);
      const tail = piece('cone', c, 0.5, 1.0, 0.5, p.x, p.y - 0.20, p.z - 0.30, { rx: -1.35, emissive: 0x3d6bff, ei: 0.7 });
      g.add(tail);
      put('sphere', c, 0.2, 0.2, 0.2, p.x, p.y, p.z, { emissive: 0x8fb0ff, ei: 0.8 });
      break;
    }
    case 'starclips': {
      capShort(0.022, 'starclips');
      fringe(0.032, 'starclips-fringe');
      for (const dr of [[-0.55, 1, 0.35], [0.5, 1, 0.3], [0.2, 1, -0.5], [-0.45, 0.95, -0.4]]) {
        on('octa', '#ffd94a', 0.16, 0.16, 0.16, dr, 0.08, { emissive: 0xc9a600, ei: 0.7 });
      }
      break;
    }
    default:
      capShort(0.022, 'default');
  }
  return g;
}

function buildHat(d, fit) {
  const g = new T.Group();
  const c = d.color, c2 = d.color2 || '#ffffff';
  const sx = fit.sx, sz = fit.sz;
  const HC = HEAD_CY;
  const b = fit.h / 2;
  const up = new T.Vector3(0, 1, 0);
  const top = fit.top;
  const shell = (thick, key, keep, col = c, opts = {}) => {
    const geo = headShellGeometry(fit.shape, thick, key, keep);
    const m = new T.Mesh(geo, mat(col, { ds: true, ...opts }));
    m.position.y = HC; // 셸 지오메트리는 머리 중심(0) 기준 → 목 원점(0)에서 머리 높이로 올림
    g.add(m); return m;
  };
  const put = (geo, col, w, h, dp, x, y, z, o = {}) => { const m = piece(geo, col, w, h, dp, x, y, z, o); g.add(m); return m; };
  const on = (geo, col, w, h, dp, dir, off = 0.05, o = {}) => {
    const p = headSurface(fit, dir[0], dir[1], dir[2], off);
    const m = piece(geo, col, w, h, dp, p.x, p.y, p.z, o);
    if (o.orient) m.quaternion.setFromUnitVectors(up, new T.Vector3(p.nx, p.ny, p.nz).normalize());
    g.add(m); return m;
  };
  const fz = (x, v) => headFrontZ(fit, x, v * b);
  // 동물 모자 등 머리를 덮는 돔: 이마 위~뒤통수를 머리 곡면에 밀착
  const dome = (thick = 0.036, col = c, opts = {}, key = 'dome') =>
    shell(thick, key, (u, v, w) => v > 0.30 || (w < 0.12 && v > -0.20), col, opts);

  switch (d.style) {
    case 'none': break;
    case 'captain': {
      shell(0.05, 'captain-crown', (u, v, w) => v > 0.36, c);
      shell(0.06, 'captain-band', (u, v, w) => v > 0.30 && v <= 0.46, c2);
      put(roundedBoxGeometry(fit.w * 0.98, 0.10, fit.d * 0.98, 0.05, 3), c, 1, 1, 1, 0, top + 0.045, 0);
      const vz = fz(0, 0.30);
      put(roundedBoxGeometry(fit.w * 0.80, 0.035, 0.34, 0.02, 2), '#111318', 1, 1, 1, 0, HC + 0.30 * b, vz + 0.14, { rx: 0.16 });
      put(roundedBoxGeometry(0.15, 0.10, 0.05, 0.02, 2), c2, 1, 1, 1, 0, HC + 0.40 * b, fz(0, 0.40) + 0.095);
      break;
    }
    case 'railcap': {
      shell(0.04, 'railcap-crown', (u, v, w) => v > 0.36, c);
      shell(0.05, 'railcap-band', (u, v, w) => v > 0.30 && v <= 0.46, c2);
      put(roundedBoxGeometry(fit.w * 0.90, 0.07, fit.d * 0.90, 0.04, 2), c, 1, 1, 1, 0, top + 0.03, 0);
      put(roundedBoxGeometry(fit.w * 0.72, 0.03, 0.30, 0.02, 2), '#15171c', 1, 1, 1, 0, HC + 0.30 * b, fz(0, 0.30) + 0.12, { rx: 0.15 });
      break;
    }
    case 'widebrim': {
      shell(0.042, 'widebrim-dome', (u, v, w) => v > 0.20, c);
      shell(0.056, 'widebrim-band', (u, v, w) => v > 0.22 && v <= 0.38, c2);
      put(GEO.cyl24, c, fit.w * 2.05, 0.055, fit.d * 2.05, 0, HC + 0.21 * b, 0);
      break;
    }
    case 'beret': {
      shell(0.042, 'beret-shell', (u, v, w) => v > 0.32, c);
      put('sphere', c, fit.w * 0.96, 0.26, fit.d * 0.96, 0.03, top + 0.015, 0, { rz: -0.18 });
      put('sphere', c, 0.09, 0.09, 0.09, 0.06, top + 0.15, 0);
      break;
    }
    case 'cap': {
      shell(0.036, 'cap-dome', (u, v, w) => v > 0.30, c);
      put(roundedBoxGeometry(fit.w * 0.74, 0.03, 0.32, 0.02, 2), c, 1, 1, 1, 0, HC + 0.26 * b, fz(0, 0.26) + 0.13, { rx: 0.15 });
      put('sphere', '#ffffff', 0.13, 0.13, 0.05, 0, HC + 0.46 * b, fz(0, 0.46) + 0.06);
      break;
    }
    case 'chick': {
      dome(0.036, c, {}, 'hat-chick');
      on('cone', c2, 0.16, 0.20, 0.16, [0, 0.20, 1], 0.02, { orient: true });
      on('sphere', '#15171c', 0.07, 0.07, 0.05, [-0.32, 0.42, 1], 0.03);
      on('sphere', '#15171c', 0.07, 0.07, 0.05, [0.32, 0.42, 1], 0.03);
      on('cone', c, 0.13, 0.24, 0.13, [0, 1, 0], 0.05);
      break;
    }
    case 'frog': {
      dome(0.036, c, {}, 'hat-frog');
      on('sphere', '#ffffff', 0.22, 0.22, 0.22, [-0.38, 0.72, 0.55], 0.03);
      on('sphere', '#ffffff', 0.22, 0.22, 0.22, [0.38, 0.72, 0.55], 0.03);
      on('sphere', '#15171c', 0.10, 0.10, 0.10, [-0.36, 0.78, 0.66], 0.12);
      on('sphere', '#15171c', 0.10, 0.10, 0.10, [0.36, 0.78, 0.66], 0.12);
      on('box', c2, fit.w * 0.42, 0.045, 0.045, [0, 0.06, 1], 0.03);
      break;
    }
    case 'cat': {
      dome(0.036, c, {}, 'hat-cat');
      on('cone', c, 0.28, 0.32, 0.20, [-0.55, 0.92, -0.05], 0.05);
      on('cone', c, 0.28, 0.32, 0.20, [0.55, 0.92, -0.05], 0.05);
      on('cone', c2, 0.14, 0.18, 0.08, [-0.55, 0.95, 0.02], 0.11);
      on('cone', c2, 0.14, 0.18, 0.08, [0.55, 0.95, 0.02], 0.11);
      on('sphere', c2, 0.075, 0.055, 0.05, [0, 0.10, 1], 0.03);
      break;
    }
    case 'bear': {
      dome(0.036, c, {}, 'hat-bear');
      on('sphere', c, 0.26, 0.26, 0.26, [-0.62, 0.80, 0], 0.07);
      on('sphere', c, 0.26, 0.26, 0.26, [0.62, 0.80, 0], 0.07);
      on('sphere', c2, 0.24, 0.16, 0.12, [0, 0.02, 1], 0.02);
      on('sphere', '#2a1d14', 0.09, 0.06, 0.06, [0, 0.10, 1], 0.09);
      on('sphere', '#15171c', 0.065, 0.065, 0.05, [-0.34, 0.44, 1], 0.03);
      on('sphere', '#15171c', 0.065, 0.065, 0.05, [0.34, 0.44, 1], 0.03);
      break;
    }
    case 'rabbit': {
      dome(0.036, c, {}, 'hat-rabbit');
      on(roundedBoxGeometry(0.15, 0.62, 0.12, 0.055, 3), c, 1, 1, 1, [-0.30, 1.15, -0.05], 0.10, { rz: 0.16 });
      on(roundedBoxGeometry(0.15, 0.62, 0.12, 0.055, 3), c, 1, 1, 1, [0.30, 1.15, -0.05], 0.10, { rz: -0.16 });
      on(roundedBoxGeometry(0.07, 0.44, 0.05, 0.02, 2), c2, 1, 1, 1, [-0.30, 1.15, 0.04], 0.155, { rz: 0.16 });
      on(roundedBoxGeometry(0.07, 0.44, 0.05, 0.02, 2), c2, 1, 1, 1, [0.30, 1.15, 0.04], 0.155, { rz: -0.16 });
      on('sphere', c2, 0.075, 0.055, 0.05, [0, 0.10, 1], 0.03);
      break;
    }
    case 'dino': {
      dome(0.036, c, {}, 'hat-dino');
      for (let i = 0; i < 5; i++) {
        on('cone', c2, 0.16, 0.22, 0.16, [0, 1, 0.62 - i * 0.33], 0.04);
      }
      on('sphere', '#15171c', 0.06, 0.06, 0.05, [-0.32, 0.42, 1], 0.03);
      on('sphere', '#15171c', 0.06, 0.06, 0.05, [0.32, 0.42, 1], 0.03);
      break;
    }
    case 'halo': {
      const tor = put('torus', c, fit.w * 1.18, fit.w * 1.18, fit.w * 1.18, 0, top + 0.28, 0, { rx: Math.PI / 2, emissive: 0xb88600, ei: 0.9 });
      g.userData.bob = tor;
      break;
    }
    case 'crown': {
      shell(0.045, 'crown-band', (u, v, w) => v > 0.52 && v <= 0.84, c, { emissive: 0x8a6200, ei: 0.35 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const p = headSurface(fit, Math.sin(a) * 0.80, 0.95, Math.cos(a) * 0.80, 0.055);
        put('cone', c, 0.17, 0.26, 0.17, p.x, p.y + 0.07, p.z, { emissive: 0x8a6200, ei: 0.5 });
      }
      const yj = HC + 0.68 * b;
      put('octa', c2, 0.11, 0.11, 0.08, 0, yj, fz(0, 0.68) + 0.075);
      put('octa', '#3aa0ff', 0.10, 0.10, 0.08, -0.24 * sx, yj, fz(-0.24 * sx, 0.68) + 0.075);
      put('octa', '#38f0c8', 0.10, 0.10, 0.08, 0.24 * sx, yj, fz(0.24 * sx, 0.68) + 0.075);
      break;
    }
    case 'astro': {
      const R = Math.max(fit.w, fit.h, fit.d) * 0.66;
      put('sphere', c, R * 2.12, R * 2.05, R * 2.12, 0, HC + 0.02, 0, { opacity: 0.30 });
      put(roundedBoxGeometry(fit.w * 0.72, 0.30, 0.14, 0.06, 3), c2, 1, 1, 1, 0, HC + 0.08, R * 0.86, { opacity: 0.92 });
      put(GEO.cyl24, '#9aa6b5', fit.w * 1.10, 0.10, fit.d * 1.10, 0, fit.bottom - 0.05, 0);
      break;
    }
    case 'wizard': {
      shell(0.04, 'wizard-base', (u, v, w) => v > 0.30, c);
      put(GEO.cyl24, c, fit.w * 1.80, 0.06, fit.d * 1.80, 0, HC + 0.30 * b, 0);
      put('cone', c, fit.w * 0.96, 0.84, fit.d * 0.96, 0, top + 0.26, 0, { rz: 0.07 });
      put(GEO.cyl24, c2, fit.w * 0.86, 0.075, fit.d * 0.86, 0, HC + 0.62 * b, 0);
      put('octa', c2, 0.13, 0.13, 0.13, 0.05, top + 0.72, 0, { emissive: 0xc9a600, ei: 0.8 });
      break;
    }
    case 'alchem': {
      shell(0.036, 'alchem-base', (u, v, w) => v > 0.32, c);
      put(GEO.cyl24, c, fit.w * 1.28, 0.055, fit.d * 1.28, 0, HC + 0.30 * b, 0);
      put(roundedBoxGeometry(fit.w * 0.64, 0.32, fit.d * 0.64, 0.05, 3), c, 1, 1, 1, 0, top + 0.10, 0);
      put('torus', c2, 0.34, 0.34, 0.34, 0, top + 0.10, fz(0, 0.9) + 0.08, { emissive: 0x8a6200, ei: 0.5 });
      put('box', c2, 0.56, 0.055, 0.05, 0, top + 0.10, fz(0, 0.9) + 0.265);
      break;
    }
    case 'schoolberet': {
      shell(0.04, 'schoolberet', (u, v, w) => v > 0.32, c);
      put('sphere', c, fit.w * 0.92, 0.20, fit.d * 0.92, 0.03, top + 0.02, 0, { rz: -0.12 });
      put('box', c2, 0.12, 0.08, 0.05, 0, HC + 0.34 * b, fz(0, 0.34) + 0.09);
      break;
    }
    case 'saturn': {
      shell(0.024, 'saturn-base', (u, v, w) => v > 0.52, c);
      put('sphere', c, fit.w * 0.72, 0.56, fit.d * 0.72, 0, top + 0.10, 0);
      put('torus', c2, fit.w * 1.62, fit.w * 1.62, 0.42, 0, top + 0.10, 0, { rx: Math.PI / 2, rz: 0.35 });
      break;
    }
    default:
      dome(0.036, c, {}, 'hat-default');
  }
  return g;
}

/* ---------- 소품·펫·오라 공용 지오메트리 ---------- */
const GEO2 = {
  capsule: new T.CapsuleGeometry(0.5, 0.6, 4, 10),
  capsuleSm: new T.CapsuleGeometry(0.5, 0.25, 3, 8),
  ring: new T.TorusGeometry(0.5, 0.08, 6, 18),
  disc: new T.CircleGeometry(0.5, 20),
  sphereLo: new T.SphereGeometry(0.5, 10, 8),
  cylinder6: new T.CylinderGeometry(0.5, 0.5, 1, 6),
  cylinder24: new T.CylinderGeometry(0.5, 0.5, 1, 24),
  cone4: new T.ConeGeometry(0.5, 1, 4),
};

function latheGeo(points, seg = 18) {
  return new T.LatheGeometry(points.map((p) => new T.Vector2(p[0], p[1])), seg);
}

function starGeo(points = 5, outer = 0.5, inner = 0.22, depth = 0.22) {
  const sh = new T.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
  }
  sh.closePath();
  const g = new T.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 3 });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return g;
}

/* =====================================================================
 * 4-1. 펫 — 귀·꼬리·눈·날개·발·악세사리가 달린 입체 펫 + 부유 애니메이션
 * ===================================================================== */
function buildPet(style, registerDyn) {
  if (style === 'none') return null;
  const g = new T.Group();
  // add(geo, color, sx, sy, sz, x, y, z, opts)
  const add = (geo, col, sx, sy, sz, x, y, z, o = {}) => {
    const m = piece(geo, col, sx, sy, sz, x, y, z, o);
    g.add(m);
    return m;
  };
  const eyes = (cx, cy, cz, gap, size, col = '#20242a', glow = null) => {
    const L = add('sphere', col, size, size * 1.1, size * 0.7, cx - gap, cy, cz, glow ? { emissive: glow, ei: 0.9 } : {});
    const R = add('sphere', col, size, size * 1.1, size * 0.7, cx + gap, cy, cz, glow ? { emissive: glow, ei: 0.9 } : {});
    if (!glow) {
      add('sphere', '#ffffff', size * 0.34, size * 0.34, size * 0.3, cx - gap + size * 0.24, cy + size * 0.32, cz + size * 0.26, { basic: true });
      add('sphere', '#ffffff', size * 0.34, size * 0.34, size * 0.3, cx + gap + size * 0.24, cy + size * 0.32, cz + size * 0.26, { basic: true });
    }
    return [L, R];
  };
  const legs = (y, xs, zs, col, size = 0.11) => {
    for (const x of xs) for (const z of zs) add('capsule', col, size, size * 1.5, size, x, y, z);
  };
  const tail = (col, x, y, z, len, curve = 0.5, thick = 0.1) => {
    const t = add('capsule', col, thick, len, thick, x, y, z, { rx: curve });
    return t;
  };

  switch (style) {
    case 'hamster': {
      const body = add('sphere', '#dca96d', 0.62, 0.54, 0.58, 0, 0.4, 0);
      add('sphere', '#fff1d2', 0.4, 0.3, 0.34, 0, 0.33, 0.2);                          // 배
      const head = add('sphere', '#e3b075', 0.5, 0.44, 0.46, 0, 0.62, 0.1);
      for (const s of [-1, 1]) add('sphere', '#c98f56', 0.17, 0.17, 0.09, s * 0.19, 0.83, 0.04);   // 귀
      for (const s of [-1, 1]) add('sphere', '#f0bfa0', 0.09, 0.09, 0.05, s * 0.19, 0.83, 0.09);   // 귀 안쪽
      add('sphere', '#d19a63', 0.3, 0.24, 0.2, 0, 0.53, 0.28);                          // 볼주머니
      eyes(0, 0.66, 0.31, 0.11, 0.075);
      add('sphere', '#e88a96', 0.07, 0.05, 0.05, 0, 0.58, 0.34);                        // 코
      add('sphere', '#ffd2c2', 0.05, 0.04, 0.04, 0, 0.55, 0.36);
      legs(0.13, [-0.17, 0.17], [0.16, -0.1], '#c98f56', 0.09);
      tail('#c98f56', 0, 0.34, -0.28, 0.1, 0.9, 0.06);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          g.position.y = 0.28 + Math.sin(t * 2.2) * 0.035;
          body.scale.set(0.62, 0.54 + Math.sin(t * 2.2) * 0.01, 0.58);
          head.rotation.z = Math.sin(t * 1.4) * 0.09;
        },
      });
      break;
    }
    case 'lizard': {
      add('sphere', '#63cfa8', 0.34, 0.26, 0.58, 0, 0.26, -0.02);
      add('sphere', '#63cfa8', 0.3, 0.26, 0.3, 0, 0.32, 0.34);
      add('cone', '#63cfa8', 0.16, 0.22, 0, 0.3, 0.5, { rx: -0.2 });        // 주둥이
      // 등 가시
      for (let i = 0; i < 4; i++) add('cone', '#3fa985', 0.1, 0.16, 0.09, 0, 0.46 - i * 0.02, 0.12 - i * 0.16, { rx: -0.3 });
      // 꼬리 (말린 형태)
      let tx = 0, tz = -0.34;
      for (let i = 0; i < 5; i++) {
        const k = i / 4;
        add('capsule', '#5cc4a0', 0.13 - k * 0.07, 0.2, 0.13 - k * 0.07, Math.sin(k * 2.2) * 0.16, 0.3 + k * 0.04, tz - k * 0.2, { rx: 1.0 + k * 0.4 });
      }
      legs(0.15, [-0.2, 0.2], [0.2, -0.16], '#4fb593', 0.08);
      eyes(0, 0.36, 0.45, 0.11, 0.07);
      add('box', '#f6e08f', 0.22, 0.05, 0.18, 0, 0.24, 0.36);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          g.position.y = 0.2 + Math.sin(t * 1.8) * 0.025;
          g.rotation.y = Math.sin(t * 0.7) * 0.5;
        },
      });
      break;
    }
    case 'bug': {
      const shell = add('sphere', '#2b2132', 0.54, 0.36, 0.66, 0, 0.42, -0.04);
      add('sphere', '#a8335f', 0.44, 0.26, 0.5, 0, 0.6, -0.08);            // 딱지날개
      add('box', '#15111a', 0.04, 0.02, 0.46, 0, 0.72, -0.08);             // 날개 틈
      const head = add('sphere', '#20182a', 0.26, 0.22, 0.22, 0, 0.42, 0.3);
      eyes(0, 0.46, 0.38, 0.1, 0.075, '#ff4d6d', 0xff2244);
      for (const s of [-1, 1]) {
        add('cyl', '#20182a', 0.03, 0.34, 0.03, s * 0.08, 0.62, 0.34, { rx: -0.7, rz: s * 0.25 });   // 더듬이
        add('sphere', '#ff8fa8', 0.05, 0.05, 0.05, s * 0.14, 0.78, 0.44);
      }
      const legBits = [];
      for (const s of [-1, 1]) {
        for (const z of [0.16, 0.0, -0.16]) {
          const l = add('box', '#20182a', 0.05, 0.05, 0.4, s * 0.3, 0.3, z, { ry: s * 0.35, rz: s * 0.2 });
          legBits.push(l);
        }
      }
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          g.position.y = 0.34 + Math.sin(t * 3) * 0.02;
          shell.rotation.x = Math.sin(t * 2) * 0.05;
        },
      });
      break;
    }
    case 'devpet': {
      add('sphere', '#171a24', 0.5, 0.5, 0.5, 0, 0.44, 0);
      add('sphere', '#232838', 0.42, 0.3, 0.42, 0, 0.66, 0.02);
      for (const s of [-1, 1]) {
        add('cone', '#3a4154', 0.13, 0.24, 0.12, s * 0.18, 0.82, 0, { rz: s * -0.2 });
        add('sphere', '#5a6280', 0.05, 0.05, 0.05, s * 0.19, 0.9, 0);
      }
      eyes(0, 0.5, 0.24, 0.11, 0.07, '#ff3355', 0xff1133);
      add('box', '#2b3242', 0.2, 0.05, 0.06, 0, 0.4, 0.25);                // 입
      for (let i = 0; i < 3; i++) add('box', '#ff3355', 0.04, 0.04, 0.04, -0.06 + i * 0.06, 0.4, 0.28, { emissive: 0xff1133, ei: 0.9 });
      tail('#232838', 0, 0.36, -0.26, 0.16, 1.1, 0.06);
      legs(0.1, [-0.16, 0.16], [0.12, -0.1], '#232838', 0.08);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          g.position.y = 0.34 + Math.sin(t * 2.6) * 0.04;
          g.rotation.y = Math.sin(t * 0.9) * 0.3;
        },
      });
      break;
    }
    case 'drone': {
      const body = add('box', '#4d5665', 0.36, 0.16, 0.36, 0, 0.5, 0);
      add('box', '#2b3140', 0.2, 0.1, 0.2, 0, 0.4, 0);
      add('sphere', '#8fe6ff', 0.1, 0.07, 0.1, 0, 0.36, 0.16, { emissive: 0x2a8fd0, ei: 0.9 });
      const rotors = [];
      for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]]) {
        add('box', '#39404c', 0.3, 0.04, 0.06, x * 0.55, 0.5, z * 0.55, { ry: Math.atan2(z, x) });
        add('cyl', '#2b3140', 0.06, 0.06, 0.08, x, 0.53, z);
        add('disc', '#9fd0ff', 0.34, 0.34, 0.34, x, 0.57, z, { rx: Math.PI / 2, opacity: 0.35, basic: true, ds: true });
        const r = add('box', '#cfeaff', 0.3, 0.012, 0.05, x, 0.575, z, { basic: true });
        rotors.push(r);
        add('sphere', '#ff5a4a', 0.04, 0.04, 0.04, x * 1.35, 0.46, z * 1.35, { emissive: 0xff2211, ei: 0.9 });
      }
      // 착륙 스키드
      for (const s of [-1, 1]) add('box', '#39404c', 0.05, 0.16, 0.34, s * 0.14, 0.34, 0);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          g.position.y = 0.62 + Math.sin(t * 3.1) * 0.05;
          body.rotation.z = Math.sin(t * 1.2) * 0.06;
          for (const r of rotors) r.rotation.y += dt * 26;
        },
      });
      break;
    }
    case 'slime': {
      const blob = add('sphere', '#6fe3c8', 0.66, 0.5, 0.66, 0, 0.3, 0, { opacity: 0.86, emissive: 0x1a8f75, ei: 0.3 });
      add('sphere', '#b6fbe9', 0.3, 0.2, 0.3, -0.1, 0.42, 0.14, { opacity: 0.5 });
      eyes(0, 0.38, 0.3, 0.14, 0.09);
      add('sphere', '#1d8f79', 0.1, 0.05, 0.05, 0, 0.27, 0.33);
      for (let i = 0; i < 3; i++) add('sphere', '#8ff0d8', 0.05, 0.05, 0.05, -0.3 + i * 0.3, 0.5 + i * 0.03, -0.1 + i * 0.1, { opacity: 0.7 });
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          const sq = 1 + Math.sin(t * 5) * 0.12;
          blob.scale.set(0.66 / sq, 0.5 * sq, 0.66 / sq);
          g.position.y = 0.06 + Math.abs(Math.sin(t * 5)) * 0.06;
        },
      });
      break;
    }
    case 'star': {
      const star = new T.Mesh(starGeo(5, 0.5, 0.22, 0.24), mat('#ffd94a', { emissive: 0xc99a00, ei: 0.7 }));
      star.position.set(0, 0.56, 0);
      star.scale.setScalar(0.92);
      g.add(star);
      eyes(0, 0.58, 0.14, 0.1, 0.065);
      add('sphere', '#ffe9a0', 0.05, 0.05, 0.05, 0, 0.5, 0.16);
      const sparkles = [];
      for (let i = 0; i < 4; i++) {
        const s = add('octa', '#fff6c8', 0.09, 0.09, 0.09, 0, 0.6, 0, { emissive: 0xfff0a0, ei: 0.9, basic: true });
        sparkles.push(s);
      }
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          star.rotation.y += dt * 1.1;
          g.position.y = 0.14 + Math.sin(t * 2) * 0.05;
          sparkles.forEach((s, i) => {
            const a = t * 1.6 + i * Math.PI / 2;
            s.position.set(Math.cos(a) * 0.42, 0.56 + Math.sin(a * 2 + i) * 0.22, Math.sin(a) * 0.42);
            s.rotation.y += dt * 3;
          });
        },
      });
      break;
    }
    case 'atom': {
      const nucleus = add('sphere', '#6fe3c8', 0.18, 0.18, 0.18, 0, 0.52, 0, { emissive: 0x1a8f75, ei: 0.9 });
      const rings = [], electrons = [];
      for (let i = 0; i < 3; i++) {
        const r = add('torus', ['#6ea8ff', '#ffd94a', '#b79cff'][i], 0.66, 0.66, 0.5, 0, 0.52, 0,
          { rx: i * 1.05, rz: i * 0.7, emissive: [0x2a5fd6, 0x8a6200, 0x4a2fa0][i], ei: 0.7, basic: true });
        rings.push(r);
        for (let k = 0; k < 2; k++) {
          const e = add('sphere', '#ffffff', 0.07, 0.07, 0.07, 0, 0.52, 0, { emissive: 0xcfe8ff, ei: 0.9, basic: true });
          electrons.push({ m: e, ring: i, phase: k * Math.PI });
        }
      }
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          g.position.y = 0.12 + Math.sin(t * 1.8) * 0.05;
          rings.forEach((r, i) => { r.rotation.y += dt * (0.9 + i * 0.4); });
          electrons.forEach((e) => {
            const a = t * 2 + e.phase + e.ring;
            const tilt = e.ring * 1.05;
            e.m.position.set(Math.cos(a) * 0.33, 0.52 + Math.sin(a) * Math.sin(tilt) * 0.2, Math.sin(a) * 0.33);
          });
        },
      });
      break;
    }
    case 'dragon': {
      add('sphere', '#3f9a55', 0.36, 0.32, 0.66, 0, 0.42, -0.02);
      add('sphere', '#4bb063', 0.3, 0.28, 0.3, 0, 0.56, 0.36);
      add('sphere', '#7fd08f', 0.2, 0.14, 0.22, 0, 0.5, 0.52);                 // 주둥이
      for (const s of [-1, 1]) {
        add('cone', '#f2d98a', 0.06, 0.2, 0.06, s * 0.13, 0.76, 0.3, { rx: -0.4, rz: s * 0.3 });   // 뿔
        // 날개 (몸통에 붙은 막 형태)
        add('cone', '#2f7a46', 0.2, 0.34, 0.08, s * 0.22, 0.6, -0.02, { rz: s * 0.45, ry: s * -0.2 });
        add('cone', '#5fc579', 0.17, 0.28, 0.07, s * 0.26, 0.52, -0.16, { rz: s * 0.55, ry: s * 0.25 });
        add('box', '#3f9a55', 0.16, 0.1, 0.14, s * 0.2, 0.5, -0.06, { rz: s * 0.4 });
        add('capsule', '#3f9a55', 0.1, 0.18, 0.1, s * 0.2, 0.16, 0.16);        // 앞발
        add('capsule', '#3f9a55', 0.11, 0.2, 0.11, s * 0.2, 0.15, -0.2);       // 뒷발
      }
      eyes(0, 0.62, 0.5, 0.1, 0.06, '#20242a');
      // 등판 · 꼬리
      for (let i = 0; i < 4; i++) add('cone', '#7fd08f', 0.06, 0.12, 0.05, 0, 0.58 - i * 0.02, 0.1 - i * 0.14, { rx: -0.2 });
      let tz = -0.34;
      for (let i = 0; i < 4; i++) {
        const k = i / 3;
        add('capsule', '#3f9a55', 0.14 - k * 0.08, 0.2, 0.14 - k * 0.08, Math.sin(k * 2.4) * 0.14, 0.3 + k * 0.06, tz - k * 0.18, { rx: 1.1 + k * 0.3 });
        add('cone', '#5fc579', 0.05, 0.1, 0.04, Math.sin(k * 2.4) * 0.14, 0.38 + k * 0.06, tz - k * 0.18);
      }
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          g.position.y = 0.2 + Math.sin(t * 2.4) * 0.05;
          g.rotation.y = Math.sin(t * 0.8) * 0.35;
        },
      });
      break;
    }
    case 'ufo': {
      // 접시 몸체 (라테) + 유리 돔 + 회전 링 + 빔
      const hull = new T.Mesh(latheGeo([[0.0, 0.06], [0.34, 0.02], [0.46, 0.1], [0.3, 0.2], [0.0, 0.22]], 20), mat('#93a0b5', { flat: false }));
      hull.position.y = 0.4;
      g.add(hull);
      add('sphere', '#9fe3ff', 0.24, 0.2, 0.24, 0, 0.56, 0, { opacity: 0.7, emissive: 0x3a8fc9, ei: 0.5 });
      add('sphere', '#7fd46e', 0.1, 0.1, 0.1, 0, 0.5, 0.02, { emissive: 0x2fa02f, ei: 0.8 });
      const ring = add('torus', '#8df58d', 0.44, 0.44, 0.2, 0, 0.44, 0, { rx: Math.PI / 2, emissive: 0x2fbf6f, ei: 0.9, basic: true });
      const lights = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const l = add('sphere', ['#ff6b6b', '#ffd94a', '#6bffa8'][i % 3], 0.06, 0.06, 0.06, Math.cos(a) * 0.42, 0.42, Math.sin(a) * 0.42, { emissive: 0xff8a3d, ei: 0.9, basic: true });
        lights.push(l);
      }
      const beam = add('cone', '#9ff0ff', 0.34, 0.5, 0.34, 0, 0.16, 0, { opacity: 0.28, basic: true, ds: true });
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          g.position.y = 0.5 + Math.sin(t * 1.6) * 0.06;
          ring.rotation.z += dt * 1.2;
          lights.forEach((l, i) => { l.material = mat(i % 2 ? '#fff3b0' : '#8dffb0', { emissive: 0xffe08a, ei: 0.9, basic: true }); });
          beam.scale.set(1 + Math.sin(t * 4) * 0.08, 1, 1 + Math.sin(t * 4) * 0.08);
        },
      });
      break;
    }
  }
  return g;
}

/* =====================================================================
 * 4-2. 오라 — 몸을 감싸는 3D 회전 링 · 상승 파티클 · 에너지 웨이브
 *   (밝은 하늘 배경에서도 보이도록 가산 혼합 대신 일반 혼합 + 진한 색을 쓴다)
 * ===================================================================== */
function buildAura(style, registerDyn) {
  if (style === 'none') return null;
  const g = new T.Group();
  g.position.y = 0.0;
  const BODY_Y = 1.05;              // 오라 중심(허리~가슴)

  const ringMesh = (r, tube, color, o = {}) => {
    const m = new T.Mesh(new T.TorusGeometry(r, tube, 8, o.ring || 30, o.arc || Math.PI * 2),
      mat(color, { basic: true, opacity: o.opacity ?? 0.9, ds: true, emissive: o.emissive || 0x000000, ei: o.ei ?? 0.6 }));
    m.material.transparent = true;
    if (o.rx) m.rotation.x = o.rx;
    if (o.rz) m.rotation.z = o.rz;
    if (o.ry) m.rotation.y = o.ry;
    g.add(m);
    return m;
  };
  const moteBurst = (count, colors, size, o = {}) => {
    const geo = new T.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const tmp = new T.Color();
    const data = [];
    for (let i = 0; i < count; i++) {
      data.push({
        a: Math.random() * Math.PI * 2, r: 0.45 + Math.random() * 0.75,
        y: Math.random() * 2.2, sp: 0.3 + Math.random() * 1.0,
        seed: Math.random() * 10,
      });
      tmp.set(colors[Math.floor(Math.random() * colors.length)]);
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    const dot = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const x = c.getContext('2d');
      const gr = x.createRadialGradient(16, 16, 1, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.4, 'rgba(255,255,255,0.85)');
      gr.addColorStop(0.75, 'rgba(255,255,255,0.25)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
      return new T.CanvasTexture(c);
    })();
    const pm = new T.PointsMaterial({
      size, map: dot, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, blending: o.blending ?? T.NormalBlending, sizeAttenuation: true,
    });
    const pts = new T.Points(geo, pm);
    pts.frustumCulled = false;
    g.add(pts);
    return { pts, geo, pos, data, count };
  };
  const orb = (r, color, o = {}) => {
    const m = piece('sphere', color, r, r, r, 0, 0, 0, { emissive: o.emissive || 0x000000, ei: o.ei ?? 0.7, basic: true });
    m.material = mat(color, { basic: true, ds: true, opacity: o.opacity });
    if (o.opacity !== undefined) m.material.transparent = true;
    g.add(m);
    return m;
  };

  switch (style) {
    case 'fire': {
      const burst = moteBurst(70, ['#ff7a1a', '#ffd24a', '#e03a12', '#ffae2e'], 0.46);
      ringMesh(0.72, 0.07, '#ff9a3d', { rx: Math.PI / 2, opacity: 0.9 });
      const tongues = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const c = piece('cone', ['#ff8a1a', '#ffc247', '#ff5a12'][i % 3], 0.2, 0.6, 0.2, Math.cos(a) * 0.55, 0.3, Math.sin(a) * 0.55,
          { emissive: 0xff6a00, ei: 0.8, basic: false });
        g.add(c);
        tongues.push({ m: c, a });
      }
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          for (let i = 0; i < burst.count; i++) {
            const p = burst.data[i];
            p.y += dt * (1.1 + p.sp * 1.3);
            p.a += dt * 0.9;
            if (p.y > 2.6) { p.y = 0.05; p.a = Math.random() * 6.28; p.r = 0.2 + Math.random() * 0.5; }
            const rr = p.r * (1 - p.y / 3.4);
            burst.pos[i * 3] = Math.cos(p.a) * rr;
            burst.pos[i * 3 + 1] = p.y;
            burst.pos[i * 3 + 2] = Math.sin(p.a) * rr;
          }
          burst.geo.attributes.position.needsUpdate = true;
          tongues.forEach((o, i) => {
            const k = 0.8 + Math.sin(t * 6 + i) * 0.28;
            o.m.scale.set(0.2 * k, 0.5 + Math.sin(t * 5 + i) * 0.16, 0.2 * k);
            o.m.position.y = 0.3 + Math.sin(t * 5 + i) * 0.06;
          });
        },
      });
      break;
    }
    case 'thunder': {
      ringMesh(0.95, 0.05, '#f2e86a', { rx: Math.PI / 2, opacity: 0.75, ry: 0.2 });
      ringMesh(0.8, 0.04, '#7fb6e8', { rx: Math.PI / 2, opacity: 0.6 });
      const bolts = [];
      for (let b = 0; b < 6; b++) {
        const seg = new T.Group();
        let px = 0, pz = 0;
        const dir = (Math.random() > 0.5 ? 1 : -1);
        for (let i = 0; i < 6; i++) {
          const m = piece('box', i % 2 ? '#ffe23d' : '#ffffff', 0.09, 0.34, 0.09, px, i * 0.32, pz,
            { emissive: 0xfff08a, ei: 0.9, basic: true, rz: dir * (i % 2 ? 0.35 : -0.35) });
          seg.add(m);
          px += dir * (i % 2 ? 0.18 : -0.06) + (Math.random() - 0.5) * 0.1;
          pz += (Math.random() - 0.5) * 0.14;
        }
        g.add(seg);
        bolts.push({ g: seg, phase: Math.random() * 6 });
      }
      const burst = moteBurst(44, ['#fff8a8', '#ffe23d', '#9fd0ff', '#ffffff'], 0.4);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          bolts.forEach((b, i) => {
            b.g.visible = Math.sin(t * 9 + b.phase) > -0.35;
            b.g.rotation.y = t * 0.9 + i * 1.4;
            b.g.position.set(Math.cos(t * 1.1 + i * 1.7) * 0.6, 0.3 + Math.abs(Math.sin(t * 2 + i)) * 0.4, Math.sin(t * 1.1 + i * 1.7) * 0.6);
            const k = 0.9 + Math.sin(t * 13 + i) * 0.12;
            b.g.scale.set(k, k, k);
          });
          for (let i = 0; i < burst.count; i++) {
            const p = burst.data[i];
            const flick = Math.sin(t * 18 + p.seed * 5) > 0.15;
            p.a += dt * 1.2;
            burst.pos[i * 3] = Math.cos(p.a + i) * p.r * (flick ? 1 : 0.72);
            burst.pos[i * 3 + 1] = 0.4 + (i % 9) * 0.24 + (flick ? 0.1 : 0);
            burst.pos[i * 3 + 2] = Math.sin(p.a + i) * p.r * (flick ? 1 : 0.72);
          }
          burst.geo.attributes.position.needsUpdate = true;
        },
      });
      break;
    }
    case 'starlight': {
      ringMesh(0.85, 0.045, '#ffe07d', { rx: 1.2, opacity: 0.8 });
      ringMesh(1.0, 0.04, '#9fd0ff', { rx: 0.7, rz: 0.5, opacity: 0.7 });
      const stars = [];
      for (let i = 0; i < 8; i++) {
        const m = new T.Mesh(starGeo(5, 0.5, 0.2, 0.2), mat('#fff6c8', { emissive: 0xffe07d, ei: 0.85, basic: true }));
        m.scale.setScalar(0.16 + Math.random() * 0.1);
        g.add(m);
        stars.push({ m, a: Math.random() * 6.28, r: 0.55 + Math.random() * 0.35, sp: 0.3 + Math.random() * 0.6, y: 0.7 + Math.random() * 1.5 });
      }
      const burst = moteBurst(50, ['#fff2a8', '#ffe07d', '#ffffff', '#bfe0ff'], 0.36);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          stars.forEach((s, i) => {
            s.a += dt * s.sp;
            s.m.position.set(Math.cos(s.a) * s.r, s.y + Math.sin(t * 1.6 + i) * 0.12, Math.sin(s.a) * s.r);
            s.m.rotation.y += dt * 2;
            s.m.rotation.z = Math.sin(t * 1.4 + i) * 0.3;
          });
          for (let i = 0; i < burst.count; i++) {
            const p = burst.data[i];
            p.a += dt * 0.7 * p.sp;
            burst.pos[i * 3] = Math.cos(p.a) * p.r;
            burst.pos[i * 3 + 1] = 0.5 + ((i * 13) % 22) * 0.085 + Math.sin(t * 2 + p.seed) * 0.08;
            burst.pos[i * 3 + 2] = Math.sin(p.a) * p.r;
          }
          burst.geo.attributes.position.needsUpdate = true;
        },
      });
      break;
    }
    case 'rainbow': {
      const cols = ['#ff4d4d', '#ff9a3d', '#ffe23d', '#57d96b', '#4da8ff', '#5a5aff', '#b76bff'];
      const arcs = cols.map((c, i) => {
        const m = new T.Mesh(new T.TorusGeometry(1.25 + i * 0.085, 0.05, 8, 44, Math.PI), mat(c, { basic: true, ds: true }));
        m.material.transparent = true;
        m.position.y = 0.55;
        g.add(m);
        return m;
      });
      const burst = moteBurst(40, cols, 0.36);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          arcs.forEach((a, i) => {
            a.rotation.y = t * 0.4 + i * 0.02;
            a.rotation.z = Math.sin(t * 0.6) * 0.1;
            a.position.y = 0.55 + Math.sin(t * 2 + i * 0.15) * 0.04;
          });
          for (let i = 0; i < burst.count; i++) {
            const p = burst.data[i];
            p.a += dt * 0.5;
            const rr = 1.2 + Math.sin(p.a + t * 0.8 + p.seed) * 0.1;
            burst.pos[i * 3] = Math.cos(p.a) * rr;
            burst.pos[i * 3 + 1] = 1.0 + Math.sin(p.a + p.seed) * 0.3 + (i % 5) * 0.09;
            burst.pos[i * 3 + 2] = Math.sin(p.a) * rr;
          }
          burst.geo.attributes.position.needsUpdate = true;
        },
      });
      break;
    }
    case 'orbit': {
      const cols = ['#3fd6b4', '#e8c23a', '#a486ff'];
      const rings = [];
      for (let i = 0; i < 3; i++) {
        const r = ringMesh(1.0 - i * 0.14, 0.05, cols[i], { rx: i * 1.0, rz: i * 0.6, opacity: 0.9, emissive: 0x2a6f8a, ei: 0.4 });
        r.position.y = BODY_Y;
        rings.push(r);
      }
      const core = orb(0.12, '#ffffff', { emissive: 0x8ff0ff, ei: 0.9 });
      core.position.y = BODY_Y;
      const orbs = [];
      for (let i = 0; i < 6; i++) {
        const o = orb(0.08, cols[i % 3], { emissive: 0x3a5fd8, ei: 0.8 });
        orbs.push({ m: o, a: (i / 6) * Math.PI * 2, r: 0.95 - (i % 3) * 0.12, y: BODY_Y + (i % 3 - 1) * 0.22, sp: 0.6 + (i % 3) * 0.2 });
      }
      const burst = moteBurst(36, cols, 0.32, { blending: T.AdditiveBlending });
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          rings.forEach((r, i) => { r.rotation.y += dt * (0.5 + i * 0.35); r.rotation.x += dt * 0.1 * (i % 2 ? -1 : 1); });
          orbs.forEach((o) => {
            o.a += dt * o.sp;
            o.m.position.set(Math.cos(o.a) * o.r, o.y + Math.sin(o.a * 2) * 0.07, Math.sin(o.a) * o.r);
          });
          for (let i = 0; i < burst.count; i++) {
            const p = burst.data[i];
            p.a += dt * 0.8;
            burst.pos[i * 3] = Math.cos(p.a) * p.r;
            burst.pos[i * 3 + 1] = 0.5 + ((i * 7) % 18) * 0.1;
            burst.pos[i * 3 + 2] = Math.sin(p.a) * p.r;
          }
          burst.geo.attributes.position.needsUpdate = true;
        },
      });
      break;
    }
    case 'music': {
      const rings = [];
      for (let i = 0; i < 3; i++) {
        const r = new T.Mesh(new T.TorusGeometry(0.5, 0.035, 6, 32), mat('#2fb8a0', { basic: true, opacity: 0.8, ds: true }));
        r.material.transparent = true;
        r.rotation.x = Math.PI / 2;
        g.add(r);
        rings.push({ m: r, phase: i / 3 });
      }
      const notes = [];
      const noteCols = ['#2fb8a0', '#3a7fd8', '#8a6bd8'];
      for (let i = 0; i < 6; i++) {
        const n = new T.Group();
        const head = piece('sphere', noteCols[i % 3], 0.22, 0.16, 0.12, 0, 0, 0, { emissive: 0x1a6f60, ei: 0.5 });
        head.rotation.z = -0.45;
        n.add(head);
        n.add(piece('box', '#20242a', 0.035, 0.42, 0.035, 0.12, 0.22, 0));
        n.add(piece('box', '#20242a', 0.14, 0.16, 0.035, 0.19, 0.4, 0, { rz: 0.6 }));
        g.add(n);
        notes.push({ g: n, a: Math.random() * 6.28, y: Math.random(), sp: 0.4 + Math.random() * 0.4, r: 0.55 + Math.random() * 0.3 });
      }
      const burst = moteBurst(34, ['#2fb8a0', '#3a7fd8', '#8a6bd8', '#ffffff'], 0.3);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          rings.forEach((o) => {
            const k = (t * 0.45 + o.phase) % 1;
            o.m.scale.setScalar(0.6 + k * 2.6);
            o.m.material.opacity = 0.7 * (1 - k);
            o.m.position.y = 0.4 + k * 1.7;
          });
          notes.forEach((o, i) => {
            o.y += dt * (0.4 + o.sp * 0.3);
            if (o.y > 1.15) { o.y = 0; o.a = Math.random() * 6.28; o.r = 0.5 + Math.random() * 0.3; }
            o.a += dt * 0.8;
            o.g.position.set(Math.cos(o.a) * o.r, 0.45 + o.y * 1.9, Math.sin(o.a) * o.r);
            o.g.rotation.y += dt * 1.4;
            o.g.rotation.z = Math.sin(t * 1.5 + i) * 0.22;
          });
          for (let i = 0; i < burst.count; i++) {
            const p = burst.data[i];
            p.a += dt * 0.5;
            burst.pos[i * 3] = Math.cos(p.a) * p.r * 0.85;
            burst.pos[i * 3 + 1] = 0.35 + ((i * 11) % 16) * 0.105;
            burst.pos[i * 3 + 2] = Math.sin(p.a) * p.r * 0.85;
          }
          burst.geo.attributes.position.needsUpdate = true;
        },
      });
      break;
    }
    case 'money_rain': {
      const coins = [];
      const coinGeo = new T.CylinderGeometry(0.13, 0.13, 0.03, 16);
      for (let i = 0; i < 26; i++) {
        const c = new T.Mesh(coinGeo, mat(i % 3 ? '#e8b93a' : '#ffdf8a', { emissive: 0x9a6f00, ei: 0.5 }));
        c.geometry = coinGeo;
        g.add(c);
        coins.push({ m: c, a: Math.random() * 6.28, r: 0.45 + Math.random() * 0.8, y: Math.random() * 3, sp: 0.6 + Math.random() * 1.0, tilt: Math.random() * 3 });
      }
      const bills = [];
      for (let i = 0; i < 10; i++) {
        const b = piece('box', i % 2 ? '#3fae5a' : '#8fd88a', 0.22, 0.008, 0.13, 0, 0, 0, { ds: true });
        g.add(b);
        bills.push({ m: b, a: Math.random() * 6.28, r: 0.55 + Math.random() * 0.7, y: Math.random() * 3, sp: 0.4 + Math.random() * 0.7 });
      }
      const burst = moteBurst(28, ['#7ddc8f', '#c8f0a0', '#4bb56a', '#e8f7c0'], 0.3);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          coins.forEach((c, i) => {
            c.y -= dt * (0.9 + c.sp);
            if (c.y < 0) { c.y = 3.2 + Math.random() * 1.2; c.a = Math.random() * 6.28; c.r = 0.4 + Math.random() * 0.8; }
            c.m.position.set(Math.cos(c.a) * c.r, c.y, Math.sin(c.a) * c.r);
            c.m.rotation.x = c.tilt + t * 3;
            c.m.rotation.z = t * 1.4 + i;
          });
          bills.forEach((b) => {
            b.y -= dt * (0.6 + b.sp);
            if (b.y < 0) { b.y = 3.4 + Math.random(); b.a = Math.random() * 6.28; }
            b.m.position.set(Math.cos(b.a) * b.r, b.y, Math.sin(b.a) * b.r);
            b.m.rotation.set(t * 1.6 + b.a, t * 1.1, b.a);
          });
          for (let i = 0; i < burst.count; i++) {
            const p = burst.data[i];
            p.y -= dt * (0.8 + p.sp * 0.6);
            if (p.y < 0) { p.y = 2.6; p.a = Math.random() * 6.28; }
            burst.pos[i * 3] = Math.cos(p.a) * p.r * 0.85;
            burst.pos[i * 3 + 1] = p.y;
            burst.pos[i * 3 + 2] = Math.sin(p.a) * p.r * 0.85;
          }
          burst.geo.attributes.position.needsUpdate = true;
        },
      });
      break;
    }
    case 'vibration': {
      const rings = [];
      for (let i = 0; i < 4; i++) {
        const r = ringMesh(0.55 + i * 0.2, 0.028 + i * 0.006, i % 2 ? '#eef4fb' : '#8fa6bd', { rx: Math.PI / 2, opacity: 0.75 - i * 0.1 });
        r.position.y = 0.1;
        rings.push({ m: r, phase: i * 0.7 });
      }
      const shards = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const s = piece('box', i % 3 ? '#e9f2ff' : '#7f96ad', 0.03, 0.3, 0.03, Math.cos(a) * 0.55, 0.4 + (i % 5) * 0.35, Math.sin(a) * 0.55, { basic: true, ds: true });
        g.add(s);
        shards.push({ m: s, a, y: 0.4 + (i % 5) * 0.35, r: 0.5 + (i % 3) * 0.1 });
      }
      const burst = moteBurst(34, ['#ffffff', '#c9d8ea', '#6f8ba8'], 0.3);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          rings.forEach((o) => {
            const k = 1 + Math.sin(t * 18 + o.phase) * 0.05;
            o.m.scale.set(k, k, 1);
          });
          shards.forEach((o, i) => {
            o.m.position.set(Math.cos(o.a) * o.r + Math.sin(t * 40 + i) * 0.03, o.y + Math.cos(t * 33 + i) * 0.04, Math.sin(o.a) * o.r);
            o.m.material = mat(i % 3 ? '#eef6ff' : '#7f96ad', { basic: true, ds: true, opacity: 0.5 + Math.abs(Math.sin(t * 12 + i)) * 0.5 });
            o.m.material.transparent = true;
          });
          for (let i = 0; i < burst.count; i++) {
            const p = burst.data[i];
            p.a += dt * 0.9;
            burst.pos[i * 3] = Math.cos(p.a + i) * p.r * 0.95 + Math.sin(t * 44 + p.seed) * 0.04;
            burst.pos[i * 3 + 1] = 0.35 + (i % 8) * 0.25;
            burst.pos[i * 3 + 2] = Math.sin(p.a + i) * p.r * 0.95 + Math.cos(t * 38 + p.seed) * 0.04;
          }
          burst.geo.attributes.position.needsUpdate = true;
        },
      });
      break;
    }
    case 'glitch': {
      const cols = ['#ff3d63', '#22d6b0', '#4d8cff', '#ffffff'];
      const panels = [];
      for (let i = 0; i < 16; i++) {
        const p = piece('box', cols[i % 4], 0.22, 0.05, 0.03, 0, 0, 0, { basic: true, ds: true });
        g.add(p);
        panels.push({ m: p, y: 0.25 + Math.random() * 1.9, seed: Math.random() * 10 });
      }
      const shell = piece('box', '#22d6b0', 0.62, 0.9, 0.5, 0, BODY_Y, 0, { basic: true, opacity: 0.14, ds: true });
      shell.material.transparent = true;
      g.add(shell);
      const burst = moteBurst(38, cols, 0.3);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          panels.forEach((o, i) => {
            const step = Math.floor(t * 8 + o.seed);
            const n1 = Math.sin(step * 12.9898 + i * 78.233) * 43758.5453;
            const fx = n1 - Math.floor(n1);
            const n2 = Math.sin(step * 39.346 + i * 11.135) * 24634.6345;
            const fy = n2 - Math.floor(n2);
            o.m.position.set((fx - 0.5) * 0.9, o.y + (fy - 0.5) * 0.12, (i % 2 ? 1 : -1) * (0.3 + fx * 0.22));
            o.m.material = mat(cols[(i + step) % 4], { basic: true, ds: true, opacity: fx > 0.15 ? 0.95 : 0.2 });
            o.m.material.transparent = true;
            o.m.scale.x = 0.16 + fy * 0.3;
          });
          shell.scale.y = 1 + Math.sin(t * 12) * 0.04;
          shell.material.opacity = 0.1 + Math.abs(Math.sin(t * 6)) * 0.1;
          for (let i = 0; i < burst.count; i++) {
            const p = burst.data[i];
            const step = Math.floor(t * 9 + p.seed);
            const n1 = Math.sin(step * 12.9898 + i * 78.233) * 43758.5453;
            const fx = n1 - Math.floor(n1);
            const n2 = Math.sin(step * 39.346 + i * 11.135) * 24634.6345;
            const fy = n2 - Math.floor(n2);
            burst.pos[i * 3] = (fx - 0.5) * 1.5;
            burst.pos[i * 3 + 1] = 0.2 + fy * 2.1;
            burst.pos[i * 3 + 2] = (Math.sin(step * 73.156 + i * 52.235) - Math.floor(Math.sin(step * 73.156 + i * 52.235)) - 0.5) * 1.5;
          }
          burst.geo.attributes.position.needsUpdate = true;
        },
      });
      break;
    }
    case 'dev': {
      const cols = ['#e8394f', '#e8a83a', '#8c2233', '#f26b7a'];
      const bars = [];
      for (let i = 0; i < 22; i++) {
        const b = piece('box', cols[i % 4], 0.035, 0.26 + Math.random() * 0.3, 0.035, 0, 0, 0, { basic: true });
        g.add(b);
        bars.push({ m: b, a: (i / 22) * Math.PI * 2, y: Math.random() * 2.4, r: 0.5 + (i % 4) * 0.12, sp: 0.5 + Math.random() * 0.8 });
      }
      ringMesh(0.62, 0.04, '#e8394f', { rx: Math.PI / 2, opacity: 0.85 });
      const panel = piece('box', '#1a1016', 0.5, 0.3, 0.02, 0.55, 1.5, 0.1, { basic: true, ds: true });
      g.add(panel);
      const cursor = piece('box', '#e8a83a', 0.04, 0.14, 0.024, 0.45, 1.46, 0.12, { basic: true, ds: true });
      g.add(cursor);
      const burst = moteBurst(32, cols, 0.3);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          bars.forEach((o, i) => {
            o.y += dt * o.sp;
            if (o.y > 2.5) { o.y = 0; o.r = 0.45 + Math.random() * 0.3; }
            o.m.position.set(Math.cos(o.a + t * 0.3) * o.r, o.y, Math.sin(o.a + t * 0.3) * o.r);
            o.m.scale.y = 0.24 + Math.abs(Math.sin(t * 3 + i)) * 0.34;
          });
          cursor.position.x = 0.4 + Math.abs(Math.sin(t * 3)) * 0.22;
          panel.visible = Math.sin(t * 2) > -0.5;
          for (let i = 0; i < burst.count; i++) {
            const p = burst.data[i];
            p.y += dt * (0.6 + p.sp * 0.5);
            if (p.y > 2.4) p.y = 0.05;
            burst.pos[i * 3] = Math.cos(p.a + t * 0.5) * p.r;
            burst.pos[i * 3 + 1] = p.y;
            burst.pos[i * 3 + 2] = Math.sin(p.a + t * 0.5) * p.r;
          }
          burst.geo.attributes.position.needsUpdate = true;
        },
      });
      break;
    }
    default: {
      ringMesh(0.7, 0.04, '#ffffff', { rx: Math.PI / 2, opacity: 0.7 });
      const burst = moteBurst(24, ['#ffffff'], 0.3);
      registerDyn({
        obj: g, type: 'custom',
        update(dt, t) {
          for (let i = 0; i < burst.count; i++) {
            const p = burst.data[i];
            p.a += dt * 0.7;
            burst.pos[i * 3] = Math.cos(p.a) * p.r;
            burst.pos[i * 3 + 1] = 0.4 + Math.sin(t * 2 + p.seed) * 0.1 + (i % 8) * 0.2;
            burst.pos[i * 3 + 2] = Math.sin(p.a) * p.r;
          }
          burst.geo.attributes.position.needsUpdate = true;
        },
      });
    }
  }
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
  const garmentMat = new T.MeshLambertMaterial({ color: 0xffffff });
  const pantsMat = new T.MeshLambertMaterial({ color: 0x33415f });
  const cloakMat = new T.MeshLambertMaterial({ color: 0xffffff, transparent: true, alphaTest: 0.05, side: T.DoubleSide });
  const bgMat = new T.SpriteMaterial({ transparent: true, depthWrite: false, opacity: 0.92 });

  // 다리(피부/이너 레이어) + 옷 레이어 그룹
  const hipY = 0.86;
  const makeLeg = (side) => {
    const pivot = new T.Group();
    pivot.position.set(side * 0.23, hipY, 0);
    const leg = new T.Mesh(GEO.box, pantsMat);
    leg.scale.set(0.38, 0.74, 0.42); leg.position.y = -0.37;
    pivot.add(leg);
    character.add(pivot);
    return pivot;
  };
  const legL = makeLeg(-1), legR = makeLeg(1);
  const legClothL = new T.Group(); legL.add(legClothL);
  const legClothR = new T.Group(); legR.add(legClothR);

  // 몸통 + 팔 + 머리
  const torsoGroup = new T.Group();
  torsoGroup.position.set(0, hipY, 0);
  character.add(torsoGroup);

  // 이너(피부) 몸통 — 옷 본체 안쪽
  const torso = new T.Mesh(GEO.box, torsoBodyMat);
  torso.scale.set(0.84, 0.86, 0.42);
  torso.position.y = 0.45;
  torsoGroup.add(torso);

  // 실제로 걸친 옷 본체(두께 있는 라운드 박스) — 앞면도 2D 그림 없이 옷 색 그대로,
  //  앞면의 깃·단추·포켓·프릴 등은 전부 3D 파츠(outfitGroup)로만 얹는다.
  const garment = new T.Mesh(roundedBoxGeometry(0.94, 0.90, 0.56, 0.055, 4), garmentMat);
  garment.position.y = 0.45;
  torsoGroup.add(garment);

  const outfitGroup = new T.Group();
  torsoGroup.add(outfitGroup);

  const makeArm = (side) => {
    const pivot = new T.Group();
    pivot.position.set(side * 0.56, 0.8, 0);
    pivot.rotation.z = side * 0.07;
    const arm = new T.Mesh(GEO.box, skinMat); // 살색 팔(민소매·반팔에서 드러남)
    arm.scale.set(0.34, 0.86, 0.38); arm.position.y = -0.4;
    pivot.add(arm);
    const hand = new T.Mesh(GEO.box, skinMat);
    hand.scale.set(0.32, 0.14, 0.36); hand.position.y = -0.87;
    pivot.add(hand);
    torsoGroup.add(pivot);
    return pivot;
  };
  const armL = makeArm(-1), armR = makeArm(1);
  const sleeveL = new T.Group(); armL.add(sleeveL);
  const sleeveR = new T.Group(); armR.add(sleeveR);
  const handL = new T.Group(); handL.position.set(0, -0.84, 0); armL.add(handL);
  const handR = new T.Group(); handR.position.set(0, -0.84, 0); armR.add(handR);

  const cloakMesh = new T.Mesh(new T.PlaneGeometry(1.7, 1.05), cloakMat);
  cloakMesh.position.set(0, 0.42, -0.29);
  cloakMesh.visible = false;
  torsoGroup.add(cloakMesh);

  const extraGroup = new T.Group();
  torsoGroup.add(extraGroup);

  const neck = new T.Group();
  neck.position.set(0, 0.92, 0);
  torsoGroup.add(neck);

  const neckMesh = new T.Mesh(new T.CylinderGeometry(0.15, 0.17, 0.22, 12), skinMat);
  neck.add(neckMesh);

  // 3D 귀 (얼굴 텍스처에서 2D 귀 그림을 뺐으므로 머리 양열에 작은 입체 귀를 단다)
  const earGeo = new T.SphereGeometry(0.5, 12, 10);
  const earL = new T.Mesh(earGeo, skinMat), earR = new T.Mesh(earGeo, skinMat);
  neck.add(earL); neck.add(earR);

  const head = new T.Mesh(buildHeadGeometry('round'), [skinMat, skinMat, skinMat, skinMat, headFrontMat, headBackMat]);
  head.position.y = HEAD_CY;
  neck.add(head);

  const hairGroup = new T.Group(); neck.add(hairGroup);
  const hatGroup = new T.Group(); neck.add(hatGroup);
  const accHeadGroup = new T.Group(); neck.add(accHeadGroup);
  const accTorsoGroup = new T.Group(); torsoGroup.add(accTorsoGroup);
  const accBackGroup = new T.Group(); accBackGroup.position.set(0, 0.5, -0.30); torsoGroup.add(accBackGroup);
  const petGroup = new T.Group(); petGroup.position.set(1.15, 0, -0.25); group.add(petGroup);
  const auraGroup = new T.Group(); group.add(auraGroup);

  // 배경 원형 배지: 요청("배경은 일단 빼고")으로 3D 씬에서는 표시하지 않는다 (bg 데이터·저장값 호환은 유지)
  const bgSprite = new T.Sprite(bgMat);
  bgSprite.scale.set(3.6, 3.6, 1);
  bgSprite.renderOrder = -1;
  bgSprite.visible = false;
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
  function buildAcc(geom, fit) {
    const add = (parent, geo, color, sx, sy, sz, x, y, z, opts) => {
      const m = piece(geo, color, sx, sy, sz, x, y, z, opts); parent.add(m); return m;
    };
    const rbx = (parent, color, w, h, d, x, y, z, r = 0.03, opts = {}) =>
      add(parent, roundedBoxGeometry(w, h, d, r, opts.seg ?? 2), color, 1, 1, 1, x, y, z, opts);
    const mesh = (parent, geo, color, x, y, z, opts = {}) => {
      const m = new T.Mesh(geo, mat(color, opts));
      m.position.set(x, y, z);
      if (opts.rx) m.rotation.x = opts.rx;
      if (opts.ry) m.rotation.y = opts.ry;
      if (opts.rz) m.rotation.z = opts.rz;
      parent.add(m);
      return m;
    };
    const HC = HEAD_CY, hb = fit ? fit.h / 2 : 0.4, sx = fit ? fit.sx : 1;
    const fz = (x, v) => (fit ? headFrontZ(fit, x, v * hb) : 0.43);
    const surf = (dx, dy, dz, off = 0.04) => (fit ? headSurface(fit, dx, dy, dz, off) : { x: 0, y: HC, z: 0.43, nx: 0, ny: 0, nz: 1 });
    const band = (key, thick, keep, color, opts = {}) => {
      if (!fit) return;
      const geo = headShellGeometry(fit.shape, thick, key, keep);
      const m = new T.Mesh(geo, mat(color, { ds: true, ...opts }));
      m.position.y = HC;
      accHeadGroup.add(m);
      return m;
    };
    const ring = (parent, r, tube, color, x, y, z, o = {}) => {
      const m = new T.Mesh(new T.TorusGeometry(r, tube, o.seg || 8, o.ring || 22, o.arc || Math.PI * 2), mat(color, { emissive: o.emissive || 0x000000, ei: o.ei ?? 0.5, opacity: o.opacity, basic: o.basic }));
      if (o.opacity !== undefined) m.material.transparent = true;
      m.position.set(x, y, z);
      if (o.rx) m.rotation.x = o.rx;
      if (o.ry) m.rotation.y = o.ry;
      if (o.rz) m.rotation.z = o.rz;
      parent.add(m);
      return m;
    };
    // 손에 드는 소품은 손목에서 조금 앞으로 들고, 살짝 세워 크게 보이게 한다
    const handItem = (parent, scale = 1.3, rx = -0.28, ry = 0, dy = 0.06, dz = 0.06) => {
      const g0 = new T.Group();
      g0.position.set(0, dy, dz);
      g0.rotation.set(rx, ry, 0);
      g0.scale.setScalar(scale);
      parent.add(g0);
      return g0;
    };
    const lathe = (parent, pts, color, x, y, z, seg = 18, opts = {}) => {
      const m = new T.Mesh(latheGeo(pts, seg), mat(color, opts));
      m.position.set(x, y, z);
      if (opts.rx) m.rotation.x = opts.rx;
      if (opts.rz) m.rotation.z = opts.rz;
      parent.add(m);
      return m;
    };

    switch (geom) {
      /* ---------- 어깨 견장·가슴 패치·목걸이 열쇠 ---------- */
      case 'patch': {   // 부사관 계급장 (가슴)
        const p = rbx(accTorsoGroup, '#2f3a2c', 0.24, 0.22, 0.04, 0.3, 0.5, 0.31, 0.03);
        rbx(accTorsoGroup, '#c9a227', 0.22, 0.18, 0.03, 0.3, 0.5, 0.325, 0.02);
        rbx(accTorsoGroup, '#2f3a2c', 0.18, 0.14, 0.02, 0.3, 0.5, 0.34, 0.02);
        for (let i = 0; i < 3; i++) {
          rbx(accTorsoGroup, '#e8c86a', 0.14, 0.026, 0.02, 0.3, 0.455 + i * 0.045, 0.352, 0.008);
        }
        add(accTorsoGroup, 'octa', '#ffd94a', 0.05, 0.05, 0.02, 0.3, 0.565, 0.352, { emissive: 0x8a6200, ei: 0.6 });
        break;
      }
      case 'epaulet': {  // 기장 어깨 견장
        for (const sgn of [-1, 1]) {
          rbx(accTorsoGroup, '#1b1f28', 0.34, 0.055, 0.3, sgn * 0.42, 0.905, 0.02, 0.03);
          rbx(accTorsoGroup, '#d8b148', 0.31, 0.03, 0.27, sgn * 0.42, 0.935, 0.02, 0.02, { emissive: 0x6b4d10, ei: 0.5 });
          for (let i = 0; i < 4; i++) rbx(accTorsoGroup, '#1b1f28', 0.26, 0.012, 0.022, sgn * 0.42, 0.945, -0.09 + i * 0.06, 0.005);
          add(accTorsoGroup, 'sphere', '#f2d265', 0.05, 0.035, 0.05, sgn * 0.42, 0.955, 0.145, { emissive: 0x8a6200, ei: 0.6 });
        }
        break;
      }
      case 'key': {      // 마스콘 키 (목걸이)
        // 목걸이 줄
        for (let i = 0; i < 4; i++) ring(accTorsoGroup, 0.035, 0.009, '#d8d2c2', 0.18 - i * 0.012, 0.86 - i * 0.045, 0.3 + i * 0.004, { rx: Math.PI / 2, ry: 0.3 });
        // 키 머리 (고리 + 원판)
        ring(accTorsoGroup, 0.06, 0.016, '#b9bfc7', 0.14, 0.66, 0.31, { rx: Math.PI / 2 });
        add(accTorsoGroup, 'cyl24', '#8f959d', 0.06, 0.02, 0.06, 0.14, 0.655, 0.31, { rx: Math.PI / 2 });
        // 키 몸통 + 이빨
        rbx(accTorsoGroup, '#9aa3ad', 0.05, 0.2, 0.04, 0.14, 0.55, 0.31, 0.012);
        rbx(accTorsoGroup, '#9aa3ad', 0.1, 0.035, 0.04, 0.175, 0.47, 0.31, 0.01);
        rbx(accTorsoGroup, '#9aa3ad', 0.06, 0.035, 0.04, 0.155, 0.505, 0.31, 0.01);
        ring(accTorsoGroup, 0.045, 0.012, '#c9a227', 0.14, 0.69, 0.31, { rx: Math.PI / 2 });
        break;
      }
      /* ---------- 손에 드는 물건 ---------- */
      case 'gun': {      // M40 소총
        const g0 = handItem(handR, 1.2, -0.9, -0.35, 0.12, 0.08);
        rbx(g0, '#4a3a2a', 0.11, 0.14, 0.5, 0, -0.02, -0.12, 0.02);              // 개머리판
        rbx(g0, '#3a3f45', 0.1, 0.12, 0.62, 0, 0.0, 0.26, 0.015);                // 약실
        add(g0, 'cyl24', '#2b2f35', 0.028, 0.72, 0.028, 0, 0.045, 0.72, { rx: Math.PI / 2 });
        add(g0, 'cyl24', '#22262b', 0.036, 0.1, 0.036, 0, 0.045, 1.06, { rx: Math.PI / 2 });
        add(g0, 'box', '#3a3f45', 0.05, 0.16, 0.12, 0, -0.09, 0.2);                // 탄창
        add(g0, 'box', '#2b2f35', 0.04, 0.07, 0.08, 0, -0.14, 0.02, { rx: 0.3 });  // 권총손잡이
        add(g0, 'cyl24', '#1f2328', 0.032, 0.3, 0.032, 0, 0.12, 0.3, { rx: Math.PI / 2 });  // 조준경
        for (const z of [0.18, 0.42]) add(g0, 'cyl24', '#4a5058', 0.045, 0.04, 0.045, 0, 0.12, z, { rx: Math.PI / 2 });
        add(g0, 'box', '#6b6f66', 0.02, 0.02, 0.4, 0, 0.1, 0.1);                  // 총열 덮개
        add(g0, 'box', '#3a3f45', 0.06, 0.05, 0.1, 0, 0.09, -0.02);                // 노리쇠
        break;
      }
      case 'bow': {      // 국궁
        const g0 = handItem(handR, 1.3, -0.12, 0.2, 0.1, 0.08);
        const limb = new T.TorusGeometry(0.5, 0.022, 6, 20, Math.PI * 0.62);
        mesh(g0, limb, '#7a4a25', 0, -0.02, 0.06, { ry: Math.PI / 2, rz: -1.1, rx: 0.2 });
        mesh(g0, limb, '#7a4a25', 0, 0.34, 0.06, { ry: Math.PI / 2, rz: 1.1, rx: 0.2 });
        rbx(g0, '#3b2a1c', 0.07, 0.12, 0.07, 0, 0.16, 0.06, 0.02);                // 손잡이
        add(g0, 'box', '#efe7d2', 0.008, 0.86, 0.008, 0, 0.16, 0.02);             // 시위
        add(g0, 'cyl24', '#c9b184', 0.012, 0.7, 0.012, 0, 0.16, 0.1, { rx: Math.PI / 2 });  // 화살대
        add(g0, 'cone', '#8d949c', 0.03, 0.1, 0, 0.16, 0.46, { rx: -Math.PI / 2 });          // 촉
        for (const sgn of [-1, 1]) add(g0, 'box', '#e8e2cf', 0.02, 0.01, 0.09, sgn * 0.02, 0.16, -0.2, { rz: sgn * 0.3 });
        break;
      }
      case 'tablet': {   // 알파 태블릿
        const g0 = handItem(handL, 1.5, 1.5, 0.18, 0.2, 0.1);
        rbx(g0, '#23262e', 0.42, 0.05, 0.58, 0, 0.02, 0.18, 0.02);
        rbx(g0, '#1a1d23', 0.46, 0.03, 0.62, 0, -0.02, 0.18, 0.03);
        const scr = rbx(g0, '#8fd8ff', 0.36, 0.02, 0.52, 0, 0.055, 0.18, 0.01, { emissive: 0x2a7fd0, ei: 0.9 });
        for (let i = 0; i < 4; i++) rbx(g0, '#ffffff', 0.24 - i * 0.03, 0.005, 0.03, -0.04, 0.068, 0.02 + i * 0.09, 0.002, { emissive: 0x9fdcff, ei: 0.7 });
        add(g0, 'sphere', '#5a6470', 0.02, 0.012, 0.02, 0, 0.062, -0.06);
        add(g0, 'cyl24', '#c9a227', 0.012, 0.2, 0.012, 0.15, 0.03, 0.42, { rx: Math.PI / 2 });  // 펜
        break;
      }
      case 'mouse': {    // 개발자 마우스
        const g0 = handItem(handR, 2.1, -0.75, -0.3, 0.1, 0.08);
        rbx(g0, '#23262e', 0.2, 0.11, 0.28, 0, 0.0, 0.12, 0.05);
        add(g0, 'sphere', '#2b303a', 0.16, 0.06, 0.2, 0, 0.055, 0.1);
        rbx(g0, '#3a4150', 0.09, 0.03, 0.14, -0.05, 0.075, 0.16, 0.02);
        rbx(g0, '#3a4150', 0.09, 0.03, 0.14, 0.05, 0.075, 0.16, 0.02);
        add(g0, 'cyl24', '#6fe3c8', 0.03, 0.04, 0.03, 0, 0.085, 0.08, { rx: Math.PI / 2, emissive: 0x1a9a80, ei: 0.8 });
        add(g0, 'box', '#2b303a', 0.02, 0.02, 0.3, 0, 0.03, -0.14, { rx: 0.2 });   // 케이블
        break;
      }
      case 'beaker': {   // 비커
        const g0 = handItem(handR, 1.4, -0.15, -0.2, 0.1, 0.08);
        lathe(g0, [[0.0, 0.0], [0.13, 0.0], [0.15, 0.02], [0.15, 0.34], [0.13, 0.36]], '#dff6ff', 0, -0.14, 0.12, 18, { opacity: 0.45 });
        lathe(g0, [[0.0, 0.0], [0.125, 0.0], [0.13, 0.02], [0.13, 0.18], [0.0, 0.18]], '#4fc9e8', 0, -0.13, 0.12, 18, { opacity: 0.85, emissive: 0x1a7f9a, ei: 0.4 });
        ring(g0, 0.15, 0.012, '#cfeaff', 0, 0.22, 0.12, { rx: Math.PI / 2, opacity: 0.7 });
        for (let i = 0; i < 3; i++) add(g0, 'box', '#ffffff', 0.05, 0.008, 0.004, 0.11, 0.02 + i * 0.06, 0.26, { opacity: 0.8 });
        for (let i = 0; i < 3; i++) add(g0, 'sphere', '#dff6ff', 0.02, 0.02, 0.02, -0.04 + i * 0.04, 0.0 + i * 0.03, 0.12, { opacity: 0.7, basic: true });
        break;
      }
      case 'magnifier': {  // 확대경
        const g0 = handItem(handR, 1.55, -0.35, -0.55, 0.1, 0.08);
        ring(g0, 0.15, 0.026, '#c9a227', 0, 0.06, 0.16, { ry: Math.PI / 2, emissive: 0x6b4d10, ei: 0.4 });
        add(g0, 'circle', '#bfe4f6', 0.26, 0.26, 0.26, 0, 0.06, 0.16, { ry: Math.PI / 2, opacity: 0.35, ds: true });
        add(g0, 'cyl24', '#6b4a2f', 0.035, 0.34, 0.035, 0, -0.2, 0.16, { rz: 0.5 });
        add(g0, 'cyl24', '#c9a227', 0.045, 0.04, 0.045, 0, -0.055, 0.16, { rz: 0.5 });
        break;
      }
      case 'flask': {   // 삼각 플라스크
        const g0 = handItem(handR, 1.45, -0.15, -0.2, 0.1, 0.08);
        lathe(g0, [[0.0, 0.0], [0.17, 0.0], [0.02, 0.3]], '#c9f2ff', 0, -0.12, 0.12, 16, { opacity: 0.5 });
        lathe(g0, [[0.0, 0.0], [0.11, 0.0], [0.03, 0.16]], '#6fe3c8', 0, -0.1, 0.12, 16, { opacity: 0.85, emissive: 0x1a9a80, ei: 0.4 });
        add(g0, 'cyl24', '#dff6ff', 0.045, 0.1, 0.045, 0, 0.21, 0.12, { opacity: 0.6 });
        add(g0, 'cyl24', '#c9b184', 0.05, 0.05, 0.05, 0, 0.27, 0.12);
        break;
      }
      case 'telescope': {  // 망원경
        const g0 = handItem(handR, 1.3, -1.05, -0.2, 0.1, 0.08);
        add(g0, 'cyl24', '#c9ccd2', 0.05, 0.34, 0.05, 0, 0.02, 0.2, { rx: Math.PI / 2 });
        add(g0, 'cyl24', '#e8ebf0', 0.06, 0.2, 0.06, 0, 0.02, 0.44, { rx: Math.PI / 2 });
        add(g0, 'cyl24', '#d4af53', 0.065, 0.05, 0.065, 0, 0.02, 0.54, { rx: Math.PI / 2 });
        ring(g0, 0.065, 0.012, '#8d949c', 0, 0.02, 0.06, { rx: Math.PI / 2 });
        add(g0, 'cyl24', '#2b303a', 0.035, 0.08, 0.035, 0, 0.02, 0.02, { rx: Math.PI / 2 });
        add(g0, 'box', '#3a3f45', 0.02, 0.12, 0.02, 0, -0.08, 0.2);
        break;
      }
      case 'tesla': {    // 테슬라 코일
        const g0 = handItem(handR, 1.4, -0.2, -0.3, 0.08, 0.08);
        add(g0, 'cyl24', '#3a3f45', 0.04, 0.2, 0.04, 0, 0.0, 0.12, { rx: Math.PI / 2 });
        for (let i = 0; i < 5; i++) ring(g0, 0.055 - i * 0.004, 0.011, '#c9a227', 0, 0.02, 0.12 + i * 0.06, { rx: Math.PI / 2 });
        add(g0, 'cyl24', '#8d949c', 0.02, 0.16, 0.02, 0, 0.02, 0.42, { rx: Math.PI / 2 });
        const tip = add(g0, 'sphere', '#ffe23d', 0.085, 0.085, 0.085, 0, 0.02, 0.52, { emissive: 0xd6b000, ei: 0.95 });
        dynamicObjects.push({ parent: tip, type: 'pulse', base: 0.05, amp: 0.02, speed: 9 });
        add(g0, 'box', '#8fe6ff', 0.01, 0.06, 0.01, 0.05, 0.1, 0.5, { rz: 0.5, basic: true, emissive: 0x6fd8ff, ei: 0.9 });
        break;
      }
      case 'crystal': {  // 마법 수정
        const g0 = handItem(handR, 1.4, -0.2, -0.3, 0.12, 0.08);
        const cr = add(g0, 'octa', '#b79cff', 0.2, 0.3, 0.2, 0, 0.06, 0.2, { emissive: 0x5a3fd0, ei: 0.8 });
        add(g0, 'octa', '#e0d6ff', 0.08, 0.12, 0.08, 0, 0.06, 0.2, { emissive: 0x9a86ff, ei: 0.9 });
        dynamicObjects.push({ parent: cr, type: 'spin', speed: 1.6, axis: 'y' });
        const shards = [];
        for (let i = 0; i < 3; i++) {
          const sh = add(g0, 'octa', '#d9ccff', 0.05, 0.08, 0.05, 0, 0.06, 0.2, { emissive: 0x7a5fd8, ei: 0.9, basic: true });
          shards.push(sh);
        }
        dynamicObjects.push({
          parent: g0, type: 'custom',
          update(dt, t) {
            shards.forEach((sh, i) => {
              const a = t * 2 + i * 2.1;
              sh.position.set(Math.cos(a) * 0.2, 0.06 + Math.sin(a * 1.5) * 0.08, 0.2 + Math.sin(a) * 0.2);
              sh.rotation.y += dt * 3;
            });
          },
        });
        break;
      }
      case 'wings': {    // 천사 날개
        for (const sgn of [-1, 1]) {
          const root = new T.Group();
          root.position.set(sgn * 0.19, 0.56, -0.27);
          root.rotation.z = sgn * 0.16;
          root.scale.setScalar(1.12);
          accTorsoGroup.add(root);
          rbx(root, '#e8eefc', 0.1, 0.34, 0.1, 0, 0.06, 0, 0.04);                   // 날개 뿌리
          for (let row = 0; row < 3; row++) {
            const len = 0.62 - row * 0.1;
            const feathers = 4;
            for (let k = 0; k < feathers; k++) {
              const t = k / (feathers - 1);
              const fl = len * (0.7 + t * 0.4);
              const m = new T.Mesh(GEO2.capsule, mat(row % 2 ? '#ffffff' : '#e2ebff', { emissive: 0x9fc4ff, ei: 0.22 }));
              m.scale.set(0.11 - row * 0.012, fl, 0.055);
              m.position.set(sgn * (0.1 + t * 0.34 + row * 0.06), 0.16 + row * 0.14 - t * thr(t) * 0.22, -0.02 + row * 0.05);
              m.rotation.z = sgn * (0.5 + t * 0.55);
              m.rotation.x = -0.15;
              root.add(m);
            }
          }
          for (let k = 0; k < 3; k++) {
            const m = new T.Mesh(GEO2.capsule, mat('#cfe0ff', { emissive: 0x7fb0ff, ei: 0.2 }));
            m.scale.set(0.09, 0.5 - k * 0.08, 0.05);
            m.position.set(sgn * (0.34 + k * 0.12), 0.02 - k * 0.1, 0.02);
            m.rotation.z = sgn * (1.1 + k * 0.3);
            root.add(m);
          }
        }
        function thr(t) { return t * t; }
        break;
      }
      case 'holo': {     // 홀로그램 바이저
        const hx = -0.34 * sx;
        const hy = HC - 0.02 * hb;
        const hz = fz(hx, -0.02) + 0.05;
        rbx(accHeadGroup, '#2b303a', 0.07, 0.12, 0.12, fit.side * 0.92, hy + 0.02, -0.02, 0.02);   // 관자놀이 암
        add(accHeadGroup, 'cyl24', '#3a4150', 0.03, 0.26, 0.03, fit.side * 0.9, hy + 0.04, hz - 0.02, { rx: Math.PI / 2, rz: 0.3 });
        rbx(accHeadGroup, '#2b303a', 0.1, 0.09, 0.09, hx - 0.05, hy, hz, 0.02);          // 이미터
        add(accHeadGroup, 'sphere', '#6fe3c8', 0.025, 0.025, 0.025, hx - 0.03, hy, hz + 0.05, { emissive: 0x1a9a80, ei: 1 });
        const panel = rbx(accHeadGroup, '#6ea8ff', 0.3, 0.2, 0.008, hx + 0.12, hy + 0.03, hz + 0.16, 0.01,
          { opacity: 0.42, emissive: 0x2a6fd6, ei: 0.8, ds: true });
        const ringM = ring(accHeadGroup, 0.1, 0.012, '#6fe3c8', hx + 0.12, hy + 0.03, hz + 0.18, { emissive: 0x1a9a80, ei: 0.9, basic: true, opacity: 0.9 });
        dynamicObjects.push({ parent: ringM, type: 'spin', speed: 2.0, axis: 'z' });
        const lines = [];
        for (let i = 0; i < 4; i++) lines.push(rbx(accHeadGroup, '#dff6ff', 0.2 - i * 0.03, 0.006, 0.004, hx + 0.1, hy + 0.09 - i * 0.04, hz + 0.175, 0.002, { emissive: 0x9fdcff, ei: 0.9, ds: true }));
        dynamicObjects.push({
          parent: accHeadGroup, type: 'custom',
          update(dt, t) {
            panel.position.y = hy + 0.03 + Math.sin(t * 2) * 0.01;
            ringM.rotation.y += dt * 0.8;
            lines.forEach((l, i) => { l.material = mat('#dff6ff', { emissive: 0x9fdcff, ei: 0.5 + Math.abs(Math.sin(t * 3 + i)) * 0.5, ds: true }); });
          },
        });
        break;
      }
      /* ---------- 머리에 쓰는 안경류 ---------- */
      case 'goggles': {  // 테스터 고글
        band('acc-goggles-band', 0.045, (u, v, w) => v > -0.32 && v <= 0.1, '#2a1f3d');
        const gy = HC - 0.03 * hb;
        rbx(accHeadGroup, '#241a33', fit.w * 0.72, 0.2, 0.1, 0, gy, fz(0, -0.03) + 0.09, 0.04);
        for (const sgn of [-1, 1]) {
          const lx = sgn * 0.19 * sx;
          const lz = fz(lx, -0.06) + 0.115;
          ring(accHeadGroup, 0.1, 0.018, '#3b2b52', lx, gy, lz, { emissive: 0x1a1030, ei: 0.3 });
          add(accHeadGroup, 'circle', '#a855f7', 0.2, 0.2, 0.2, lx, gy, lz + 0.005, { opacity: 0.5, ds: true, emissive: 0x6a2fc0, ei: 0.5 });
          rbx(accHeadGroup, '#4a3468', 0.05, 0.12, 0.05, sgn * (fit.side + 0.01), gy, -0.02, 0.015);   // 옆 버클
        }
        rbx(accHeadGroup, '#241a33', 0.1, 0.05, 0.06, 0, gy, fz(0, -0.03) + 0.11, 0.02);
        break;
      }
      case 'glasses': {  // 둥근 안경
        const gy = -0.04 * hb;
        for (const sgn of [-1, 1]) {
          const lx = sgn * 0.16 * sx;
          const lz = fz(lx, -0.2) + 0.05;
          ring(accHeadGroup, 0.095, 0.014, '#1b1e24', lx, HC + gy, lz, { seg: 6, ring: 20 });
          add(accHeadGroup, 'circle', '#cfe4ff', 0.19, 0.19, 0.19, lx, HC + gy, lz + 0.002, { opacity: 0.26, ds: true });
          rbx(accHeadGroup, '#1b1e24', 0.035, 0.03, fit.d * 0.9, sgn * (fit.side - 0.01), HC + gy, -0.03, 0.012);
          rbx(accHeadGroup, '#1b1e24', 0.03, 0.03, 0.05, sgn * 0.03, HC + gy - 0.03, fz(0.03, -0.2) + 0.03, 0.01);  // 코받침
        }
        rbx(accHeadGroup, '#1b1e24', 0.075, 0.016, 0.02, 0, HC + gy + 0.03, fz(0, -0.2) + 0.05, 0.006);
        break;
      }
      case 'shades': {   // 사이버 선글라스
        const gy = -0.05 * hb;
        rbx(accHeadGroup, '#12141a', fit.w * 0.74, 0.19, 0.06, 0, HC + gy, fz(0, -0.05) + 0.065, 0.05);
        const frontZ = fz(0, -0.05) + 0.1;
        for (const sgn of [-1, 1]) {
          const lx = sgn * 0.17 * sx;
          const lz = frontZ;
          rbx(accHeadGroup, sgn < 0 ? '#38f0c8' : '#ffd94a', 0.24, 0.12, 0.02, lx, HC + gy, lz, 0.02,
            { emissive: sgn < 0 ? 0x1a9a80 : 0x9a7a00, ei: 0.65, opacity: 0.92 });
          rbx(accHeadGroup, '#0d0f14', 0.02, 0.02, 0.02, lx - 0.08, HC + gy + 0.05, lz + 0.02, 0.005);   // 반사 점
          rbx(accHeadGroup, '#12141a', 0.04, 0.035, fit.d * 0.85, sgn * (fit.side - 0.005), HC + gy, -0.02, 0.015);
        }
        rbx(accHeadGroup, '#12141a', 0.09, 0.05, 0.05, 0, HC + gy + 0.01, fz(0, -0.18) + 0.075, 0.02);
        break;
      }
      case 'headphones': { // 헤드폰 (밴드·쿠션·이어컵·마이크)
        const bandGeo = new T.TorusGeometry(0.5, 0.07, 8, 30, Math.PI);
        const b = mesh(accHeadGroup, bandGeo, '#2c303a', 0, HC + 0.02, 0);
        b.scale.set(fit.w + 0.14, fit.h + 0.12, 1);
        for (const sgn of [-1, 1]) {
          const cx = sgn * (fit.side + 0.075);
          add(accHeadGroup, 'cyl24', '#3c4250', 0.175, 0.55, 0.2, cx, HC + 0.02, 0, { rz: Math.PI / 2 });
          ring(accHeadGroup, 0.16, 0.045, '#1e222a', cx - sgn * 0.04, HC + 0.02, 0, { ry: Math.PI / 2, ring: 20 });   // 쿠션
          ring(accHeadGroup, 0.1, 0.02, '#6fe3c8', cx + sgn * 0.09, HC + 0.02, 0, { ry: Math.PI / 2, emissive: 0x1a9a80, ei: 0.8, basic: true });
          rbx(accHeadGroup, '#565f70', 0.05, 0.06, 0.05, cx, HC + 0.2, 0.02, 0.01);
        }
        // 마이크 붐 (왼쪽 이어컵 → 입 앞)
        const cupX = -(fit.side + 0.075);
        add(accHeadGroup, 'cyl24', '#2c303a', 0.016, 0.3, 0.016, cupX + 0.02, HC - 0.09, 0.09, { rx: 0.75, rz: 0.25 });
        add(accHeadGroup, 'cyl24', '#2c303a', 0.014, 0.22, 0.014, cupX + 0.06, HC - 0.19, 0.22, { rx: 1.25, rz: 0.1 });
        add(accHeadGroup, 'sphere', '#3c4250', 0.038, 0.038, 0.038, cupX + 0.1, HC - 0.24, 0.3);
        break;
      }
      case 'bandaid': {  // 얼굴 반창고
        const p = surf(0.46, -0.12, 1, 0.015);
        add(accHeadGroup, roundedBoxGeometry(0.22, 0.075, 0.03, 0.024, 2), '#f8f6f1', 1, 1, 1, p.x, p.y, p.z, { rz: 0.62, ry: -0.38 });
        add(accHeadGroup, roundedBoxGeometry(0.085, 0.058, 0.034, 0.02, 2), '#eadcc9', 1, 1, 1, p.x, p.y, p.z + 0.004, { rz: 0.62, ry: -0.38 });
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 2; j++) {
            add(accHeadGroup, 'box', '#d8cbb6', 0.008, 0.008, 0.006, p.x - 0.06 + j * 0.12 + i * 0.01, p.y + 0.004 + j * 0.012, p.z + 0.014, { rz: 0.62 });
          }
        }
        break;
      }
      case 'pencil': {   // 귀 뒤에 꽂은 연필
        const px = fit.side - 0.02, py = HC - 0.06, pz = -0.1;
        const rx0 = 0.15, rz0 = 0.34;
        add(accHeadGroup, 'cyl', '#f2c94c', 0.042, 0.6, 0.042, px, py, pz, { rx: rx0, rz: rz0 });
        add(accHeadGroup, 'cyl', '#c9c2b0', 0.05, 0.055, 0.05, px + 0.1, py + 0.26, pz - 0.04, { rx: rx0, rz: rz0 });
        add(accHeadGroup, 'cyl', '#e88aa8', 0.046, 0.05, 0.046, px + 0.11, py + 0.3, pz - 0.05, { rx: rx0, rz: rz0 });
        add(accHeadGroup, 'cone', '#e8b4a0', 0.045, 0.1, px - 0.11, py - 0.33, pz + 0.05, 8, { rx: rx0, rz: rz0 });
        add(accHeadGroup, 'cone', '#3a3f45', 0.018, 0.03, px - 0.13, py - 0.38, pz + 0.06, 6, { rx: rx0, rz: rz0 });
        break;
      }
      case 'ribbon': {   // 옆머리 나비 리본
        const p = surf(-0.62, 0.72, 0.2, 0.03);
        const bow = new T.Group();
        bow.position.set(p.x, p.y + 0.03, p.z);
        bow.rotation.set(0.15, -0.55, 0.2);
        bow.scale.setScalar(1.5);
        accHeadGroup.add(bow);
        for (const sgn of [-1, 1]) {
          // 리본 고리 (납작한 구를 비틀어 나비날개 모양)
          const wing = add(bow, 'sphere', '#ff7fa6', 0.19, 0.12, 0.07, sgn * 0.13, 0.03, 0, { rz: sgn * 0.36, ds: true });
          add(bow, 'sphere', '#ffd0de', 0.09, 0.06, 0.04, sgn * 0.13, 0.03, 0.045, { rz: sgn * 0.36, ds: true });
          add(bow, 'box', '#ffe3ec', 0.14, 0.018, 0.018, sgn * 0.13, 0.075, 0.03, { rz: sgn * 0.36 });
          // 리본 꼬리
          add(bow, 'box', '#ff7fa6', 0.06, 0.2, 0.02, sgn * 0.05, -0.15, 0.01, { rz: sgn * 0.28, ds: true });
        }
        add(bow, 'sphere', '#d4406e', 0.055, 0.055, 0.05, 0, 0, 0.03);
        break;
      }
      case 'scarf': {    // 목도리
        ring(accTorsoGroup, 0.34, 0.075, '#8c4a5e', 0, 0.9, 0, { rx: Math.PI / 2, ring: 20 });
        ring(accTorsoGroup, 0.33, 0.06, '#a35c70', 0, 0.86, 0, { rx: Math.PI / 2, ring: 20 });
        rbx(accTorsoGroup, '#8c4a5e', 0.16, 0.46, 0.09, 0.22, 0.68, 0.31, 0.03, { rz: 0.06 });
        for (let i = 0; i < 4; i++) rbx(accTorsoGroup, '#e0b8c4', 0.02, 0.07, 0.02, 0.16 + i * 0.04, 0.45, 0.31, 0.005);
        rbx(accTorsoGroup, '#8c4a5e', 0.13, 0.3, 0.08, 0.3, 0.5, 0.29, 0.03, { rz: -0.12 });
        break;
      }
      /* ---------- 몸 주위를 도는 소품 ---------- */
      case 'orbitAtom':
        for (let i = 0; i < 3; i++) {
          const r = add(accTorsoGroup, 'torus', ['#6fe3c8', '#6ea8ff', '#ffd94a'][i], 1.06, 1.06, 0.55, 0, 0.48, 0,
            { rx: i * 1.05, rz: i * 0.7, emissive: [0x1a8f75, 0x2a5fd6, 0x8a6200][i], ei: 0.75, basic: true });
          dynamicObjects.push({ parent: r, type: 'spin', speed: 1.1 + i * 0.4, axis: 'y' });
        }
        add(accTorsoGroup, 'sphere', '#ffd94a', 0.13, 0.13, 0.13, 0, 0.48, 0, { emissive: 0xc9a600, ei: 0.9 });
        for (let i = 0; i < 3; i++) {
          const e = add(accTorsoGroup, 'sphere', '#ffffff', 0.045, 0.045, 0.045, 0, 0.48, 0, { emissive: 0xcfe8ff, ei: 1, basic: true });
          dynamicObjects.push({
            parent: accTorsoGroup, type: 'custom',
            update(dt, t) {
              const a = t * 1.8 + i * 2.1;
              e.position.set(Math.cos(a) * 0.55, 0.48 + Math.sin(a * 2 + i) * 0.18, Math.sin(a) * 0.55);
            },
          });
        }
        break;
    }
  }

  /* ---------- 장착 적용: 피부/이너 위에 실제 옷을 걸친 3D 의상 레이어 ---------- */
  function applyOutfit(id, desc, fit) {
    const body = desc.body, sleeveC = desc.sleeve, pantsC = desc.pants;
    garmentMat.color.set(body);
    torsoBodyMat.color.set(body);
    pantsMat.color.set(pantsC);
    clearGroup(outfitGroup);
    clearGroup(sleeveL); clearGroup(sleeveR);
    clearGroup(legClothL); clearGroup(legClothR);
    clearGroup(extraGroup);

    const T_ = outfitGroup;
    const add = (parent, geo, col, sxv, syv, szv, x, y, z, opts = {}) => {
      const m = piece(typeof geo === 'string' ? GEO[geo] : geo, col, sxv, syv, szv, x, y, z, opts);
      parent.add(m); return m;
    };
    const rbox = (parent, col, w, h, d, x, y, z, r = 0.03, opts = {}) =>
      add(parent, roundedBoxGeometry(w, h, d, r, opts.seg ?? 3), col, 1, 1, 1, x, y, z, opts);
    const cyl = (parent, col, w, h, d, x, y, z, opts = {}) => add(parent, GEO.cyl24, col, w, h, d, x, y, z, opts);
    const sph = (parent, col, w, h, d, x, y, z, opts = {}) => add(parent, 'sphere', col, w, h, d, x, y, z, opts);
    const tor = (parent, col, w, h, d, x, y, z, opts = {}) => add(parent, 'torus', col, w, h, d, x, y, z, opts);

    const zb = 0.285; // 옷 본체 앞면(z=0.28) 바로 앞

    const buildSleeve = (grp, type, color, opts = {}) => {
      rbox(grp, color, 0.40, 0.16, 0.44, 0, -0.02, 0, 0.06);
      if (type === 'none') return;
      const len = type === 'short' ? 0.32 : 0.76;
      const cy = -0.04 - len / 2;
      rbox(grp, color, 0.375, len, 0.415, 0, cy, 0, 0.045);
      rbox(grp, opts.cuff || color, 0.40, 0.055, 0.44, 0, cy - len / 2 + 0.02, 0, 0.02, { seg: 2 });
    };
    const buildPants = (grp, side, color, opts = {}) => {
      rbox(grp, color, 0.44, 0.72, 0.48, 0, -0.37, 0, 0.05);
      rbox(grp, opts.cuff || color, 0.46, 0.06, 0.50, 0, -0.70, 0, 0.02, { seg: 2 });
      if (opts.sideStripe) rbox(grp, opts.sideStripe, 0.025, 0.66, 0.10, side * 0.225, -0.38, 0, 0.01, { seg: 1 });
      if (opts.cargo) {
        rbox(grp, opts.cargo, 0.05, 0.17, 0.20, side * 0.225, -0.30, 0.03, 0.015, { seg: 2 });
        rbox(grp, opts.cargo, 0.06, 0.04, 0.21, side * 0.228, -0.22, 0.03, 0.01, { seg: 1 });
      }
      if (opts.knee) rbox(grp, opts.knee, 0.30, 0.10, 0.06, 0, -0.36, 0.235, 0.02, opts.kneeOpts || {});
    };
    const buildShoe = (grp, opts = {}) => {
      const bodyC = opts.body || '#262a33', soleC = opts.sole || '#e8e8ee', toeC = opts.toe || bodyC;
      const tall = opts.tall || 0;
      rbox(grp, soleC, 0.46, 0.06, 0.64, 0, -0.83, 0.07, 0.025);                 // 밑창
      rbox(grp, bodyC, 0.44, 0.16, 0.54, 0, -0.72, 0.04, 0.05);                  // 갑피
      rbox(grp, toeC, 0.42, 0.125, 0.24, 0, -0.735, 0.285, 0.055);               // 앞코
      rbox(grp, opts.collar || bodyC, 0.455, 0.06, 0.50, 0, -0.625, 0.01, 0.03, { seg: 2 }); // 발목 링
      if (tall > 0) {
        rbox(grp, bodyC, 0.445, tall, 0.48, 0, -0.60 + tall / 2, 0, 0.045);
        rbox(grp, opts.cuff || bodyC, 0.46, 0.05, 0.50, 0, -0.60 + tall, 0, 0.02, { seg: 2 });
        if (opts.laces) for (let i = 0; i < 3; i++)
          rbox(grp, opts.laces, 0.16, 0.028, 0.03, 0, -0.54 + i * 0.055, 0.245, 0.01, { seg: 1 });
      }
      if (opts.laceSneaker) for (let i = 0; i < 2; i++)
        rbox(grp, '#c9ccd8', 0.14, 0.025, 0.03, 0, -0.685 + i * 0.05, 0.185, 0.01, { seg: 1 });
      if (opts.glow) rbox(grp, opts.glow, 0.475, 0.035, 0.655, 0, -0.845, 0.07, 0.02, { emissive: opts.glowE ?? 0x1a9ab5, ei: 0.7, seg: 2 });
    };

    const buttons = (xs, ys, col, z = zb + 0.02, w = 0.05, opts = {}) => {
      for (const x of xs) for (const y of ys) add(T_, 'cyl', col, w, 0.03, w, x, y, z, { rx: Math.PI / 2, ...opts });
    };
    const pocket = (x, y, w, h, col, z = zb + 0.012) => rbox(T_, col, w, h, 0.04, x, y, z, 0.02, { seg: 2 });
    const lapels = (col, z = zb + 0.025, spread = 0.42, opts = {}) => {
      for (const s of [-1, 1]) rbox(T_, col, 0.17, 0.30, 0.055, s * 0.145, 0.735, z, 0.025, { rz: s * spread, ...opts });
    };
    const collarRing = (col, y = 0.905, big = 0.42, opts = {}) => tor(T_, col, big, big * 0.9, big, 0, y, 0.01, { rx: Math.PI / 2, ...opts });
    const collarV = (col, z = zb + 0.015) => {
      for (const s of [-1, 1]) rbox(T_, col, 0.06, 0.30, 0.045, s * 0.095, 0.78, z, 0.02, { rz: s * 0.52, seg: 2 });
    };
    const shirtCollar = (col, z = zb + 0.02) => {
      for (const s of [-1, 1]) rbox(T_, col, 0.16, 0.075, 0.05, s * 0.115, 0.865, z, 0.02, { rz: s * -0.32, seg: 2 });
      collarRing(col, 0.90, 0.40);
    };
    const tie = (col, z = zb + 0.035) => {
      rbox(T_, col, 0.075, 0.075, 0.05, 0, 0.815, z, 0.02, { seg: 2 });
      rbox(T_, col, 0.085, 0.30, 0.045, 0, 0.63, z - 0.005, 0.02, { seg: 2 });
    };
    const belt = (col, y = 0.09, buckle = '#f6c62e', z = 0.305, opts = {}) => {
      rbox(T_, col, 0.965, 0.085, 0.585, 0, y, 0, 0.03, opts);
      rbox(T_, buckle, 0.11, 0.10, 0.045, 0, y, z, 0.02, { seg: 2 });
    };
    const hem = (col, y = 0.03, h = 0.075, w = 0.965, d = 0.585) => rbox(T_, col, w, h, d, 0, y, 0, 0.03);
    const skirt = (col, topY = 0.06, len = 0.56, flare = 1.16, opts = {}) => {
      const gap = opts.gap || 0;
      const geo = new T.CylinderGeometry(0.5, 0.5 * flare, len, 18, 1, true, gap ? gap / 2 : 0, Math.PI * 2 - gap);
      const m = new T.Mesh(geo, mat(col, { ds: true, ...(opts.mat || {}) }));
      m.scale.set(opts.rad ?? 1.02, 1, opts.depth ?? 0.62);
      m.position.set(0, topY - len / 2, 0);
      T_.add(m); return m;
    };
    const hoodBack = (key, col, keep, thick = 0.07, opts = {}) => {
      const geo = headShellGeometry(fit.shape, thick, key, keep);
      const m = new T.Mesh(geo, mat(col, { ds: true, ...opts }));
      m.position.y = 0.92 + HEAD_CY;
      extraGroup.add(m); return m;
    };
    const sleeveBoth = (type, color, opts = {}) => {
      buildSleeve(sleeveL, type, color, opts);
      buildSleeve(sleeveR, type, color, opts);
    };
    const legs = (opts = {}) => {
      buildPants(legClothL, -1, opts.pants || pantsC, opts);
      buildPants(legClothR, 1, opts.pants || pantsC, opts);
      buildShoe(legClothL, opts.shoe || {});
      buildShoe(legClothR, opts.shoe || {});
    };
    // 등 뒤로 늘어지는 3D 망토(원통 캡질 조각) — 2D 챕면 그림 대신 입체로
    const capeBack = (col, opts = {}) => {
      const len = opts.len ?? 1.02, topR = opts.topR ?? 0.42, flare = opts.flare ?? 1.26;
      const geo = new T.CylinderGeometry(topR, topR * flare, len, 24, 4, true, Math.PI * 0.58, Math.PI * 0.84);
      const m = new T.Mesh(geo, mat(col, { ds: true, ...(opts.mat || {}) }));
      m.scale.set(opts.xScale ?? 1.12, 1, opts.zScale ?? 0.66);
      m.position.set(0, (opts.topY ?? 0.94) - len / 2, opts.z ?? -0.09);
      extraGroup.add(m);
      if (opts.trim) {
        const tg = new T.CylinderGeometry(topR * flare * 1.005, topR * flare * 1.005, 0.06, 24, 1, true, Math.PI * 0.58, Math.PI * 0.84);
        const t = new T.Mesh(tg, mat(opts.trim, { ds: true }));
        t.scale.set(opts.xScale ?? 1.12, 1, opts.zScale ?? 0.66);
        t.position.set(0, (opts.topY ?? 0.94) - len - 0.015, opts.z ?? -0.09);
        extraGroup.add(t);
      }
      return m;
    };
    // 몸통 가로 줄무늬: 2D 그림 대신 원단 밴드(네 면을 감싼다)
    const torsoStripe = (col, ys, h = 0.045) => {
      for (const yy of ys) rbox(T_, col, 0.948, h, 0.568, 0, yy, 0, 0.012, { seg: 2 });
    };

    switch (id) {
      case 'outfit_durumagi_71': {
        sleeveBoth('long', body, { cuff: '#bfd6d2' });
        legs({ cuff: '#4b5c66', shoe: { body: '#ece7da', sole: '#8a7a5c', toe: '#f4efe4', collar: '#fffdf7' } });
        rbox(sleeveL, '#c9ddd9', 0.42, 0.10, 0.46, 0, -0.74, 0, 0.03, { seg: 2 });
        rbox(sleeveR, '#c9ddd9', 0.42, 0.10, 0.46, 0, -0.74, 0, 0.03, { seg: 2 });
        hem(body, 0.045, 0.09, 0.98, 0.60);
        skirt(body, 0.07, 0.62, 1.14);
        collarRing('#fffdf7', 0.905, 0.40);
        collarV('#fffdf7');
        rbox(T_, '#4e7e87', 0.10, 0.075, 0.05, 0.09, 0.66, zb + 0.03, 0.025, { seg: 2 });      // 고름 매듭
        rbox(T_, '#4e7e87', 0.055, 0.26, 0.035, 0.135, 0.545, zb + 0.025, 0.015, { rz: 0.10, seg: 2 });
        rbox(T_, '#4e7e87', 0.055, 0.22, 0.035, 0.055, 0.555, zb + 0.025, 0.015, { rz: -0.16, seg: 2 });
        break;
      }
      case 'outfit_air_captain_71': {
        sleeveBoth('long', body, { cuff: '#d4af53' });
        for (const g of [sleeveL, sleeveR]) for (const yy of [-0.64, -0.70])
          rbox(g, '#d4af53', 0.40, 0.045, 0.44, 0, yy, 0, 0.015, { seg: 2, emissive: 0x7a5c00, ei: 0.3 });
        legs({ shoe: { body: '#111318', sole: '#0b0c10', toe: '#1c2028', collar: '#15171c' } });
        hem('#1f232c', 0.035, 0.085, 0.97, 0.59);
        rbox(T_, '#e9f0fa', 0.30, 0.24, 0.035, 0, 0.78, zb - 0.005, 0.02, { seg: 2 });       // 흰 셔츠 V
        lapels(body, zb + 0.025, 0.42);
        tie('#20242c', zb + 0.04);
        buttons([-0.09, 0.09], [0.66, 0.55], '#d8b65a', zb + 0.02, 0.045);
        for (const s of [-1, 1]) rbox(T_, '#d4af53', 0.18, 0.05, 0.34, s * 0.40, 0.906, 0, 0.025, { emissive: 0x7a5c00, ei: 0.35, seg: 2 });
        break;
      }
      case 'outfit_rail_driver_71': {
        sleeveBoth('long', body, { cuff: '#b58d40' });
        for (const g of [sleeveL, sleeveR]) for (const yy of [-0.65, -0.71])
          rbox(g, '#b58d40', 0.40, 0.04, 0.44, 0, yy, 0, 0.015, { seg: 2, emissive: 0x6b4f1a, ei: 0.3 });
        legs({ shoe: { body: '#111318', sole: '#0b0c10', toe: '#1c2028', collar: '#15171c' } });
        hem('#1c283f', 0.035, 0.085, 0.97, 0.59);
        rbox(T_, '#e9f0fa', 0.30, 0.24, 0.035, 0, 0.78, zb - 0.005, 0.02, { seg: 2 });
        lapels(body, zb + 0.025, 0.42);
        tie('#365b79', zb + 0.04);
        buttons([-0.09, 0.09], [0.66, 0.55], '#d8b65a', zb + 0.02, 0.045);
        for (const s of [-1, 1]) rbox(T_, '#b58d40', 0.18, 0.05, 0.34, s * 0.40, 0.906, 0, 0.025, { emissive: 0x6b4f1a, ei: 0.35, seg: 2 });
        rbox(T_, '#65bfaf', 0.20, 0.05, 0.035, 0.24, 0.60, zb + 0.02, 0.015, { emissive: 0x1a8a7a, ei: 0.4, seg: 2 }); // 흉장
        rbox(T_, '#e7c16a', 0.20, 0.035, 0.03, 0.24, 0.56, zb + 0.02, 0.012, { seg: 1 });
        break;
      }
      case 'outfit_patient': {
        sleeveBoth('long', body, { cuff: '#cfe2ee' });
        legs({ cuff: '#8fc2cf', shoe: { body: '#dfe9f0', sole: '#b8ccd6', toe: '#e9f2f8', collar: '#eef4f6' } });
        skirt(body, 0.06, 0.34, 1.12);
        hem(body, 0.04, 0.08, 0.97, 0.59);
        collarV('#9fd0d8');
        buttons([0], [0.70, 0.58, 0.46], '#9fd0d8', zb + 0.02, 0.04);
        pocket(-0.24, 0.36, 0.18, 0.14, '#d4e9f4');
        for (const [x, y] of [[0.25, 0.52], [-0.14, 0.44], [0.12, 0.30], [0.28, 0.34]])
          rbox(T_, '#83b8cb', 0.08, 0.06, 0.02, x, y, zb + 0.034, 0.01, { seg: 1 });
        break;
      }
      case 'outfit_military': {
        sleeveBoth('long', body, { cuff: '#3e4a2c' });
        legs({ cargo: '#48562f', cuff: '#3e4a2c', shoe: { body: '#2f2a22', sole: '#15130f', toe: '#3a342a', collar: '#241f19', tall: 0.20, laces: '#8a8064' } });
        hem('#4c5a34', 0.035, 0.085, 0.97, 0.59);
        lapels('#4a5632', zb + 0.025, 0.40);
        rbox(T_, '#67744a', 0.26, 0.10, 0.035, 0, 0.865, zb, 0.02, { seg: 2 });
        pocket(-0.22, 0.60, 0.19, 0.15, '#5d6a40');
        pocket(0.22, 0.60, 0.19, 0.15, '#5d6a40');
        for (const s of [-1, 1]) rbox(T_, '#4a5632', 0.20, 0.05, 0.04, s * 0.22, 0.665, zb + 0.02, 0.015, { seg: 2 });
        belt('#2f3524', 0.09, '#b9a56a');
        buttons([0], [0.78, 0.66, 0.54, 0.42], '#3a4428', zb + 0.02, 0.04);
        break;
      }
      case 'outfit_dev': {
        sleeveBoth('long', body, { cuff: '#0a0b0e' });
        legs({ shoe: { body: '#15171d', sole: '#2a2d35', toe: '#1d2028', collar: '#101116', laceSneaker: true } });
        hem('#0c0e12', 0.035, 0.09, 0.97, 0.59);
        rbox(T_, '#1a1d26', 0.44, 0.17, 0.05, 0, 0.27, zb + 0.025, 0.03);                    // 캥거루 포켓
        rbox(T_, '#0a0b0e', 0.38, 0.035, 0.03, 0, 0.335, zb + 0.05, 0.01, { seg: 1 });
        for (const s of [-1, 1]) rbox(T_, '#8b93a3', 0.03, 0.20, 0.03, s * 0.08, 0.80, zb + 0.02, 0.01, { rz: s * 0.06, seg: 1 }); // 후드 끈
        // 얼굴만 앞으로 열린 3D 후드: 정면 타원(az<1.0·el -0.85~0.34)만 비우고 나머지를 덮는다
        hoodBack('hood-dev', '#15171d', (u, v, w) => {
          const len = Math.hypot(u, v, w) || 1;
          const az = Math.abs(Math.atan2(u, w));
          const el = v / len;
          return !(az < 1.02 && el < 0.34 && el > -0.86);
        }, 0.052);
        break;
      }
      case 'outfit_tee': {
        sleeveBoth('short', sleeveC, { cuff: '#d7dae4' });
        legs({ shoe: { body: '#f2f3f7', sole: '#33415f', toe: '#ffffff', collar: '#e3e5ec', laceSneaker: true } });
        hem('#dfe1e9', 0.035, 0.075, 0.965, 0.585);
        collarRing('#f4f4f7', 0.905, 0.42);
        collarRing('#d7dae4', 0.885, 0.44);
        pocket(0.245, 0.545, 0.15, 0.13, '#dcdde5');   // 가슴 포켓(3D)
        break;
      }
      case 'outfit_hood': {
        sleeveBoth('long', sleeveC, { cuff: '#434753' });
        legs({ shoe: { body: '#3a3f4d', sole: '#e6e7ec', toe: '#4a4f5e', collar: '#2f3340', laceSneaker: true } });
        hem('#4a4f5c', 0.035, 0.085, 0.97, 0.59);
        rbox(T_, '#6b7080', 0.44, 0.17, 0.05, 0, 0.27, zb + 0.025, 0.03);
        rbox(T_, '#434753', 0.38, 0.035, 0.03, 0, 0.335, zb + 0.05, 0.01, { seg: 1 });
        for (const s of [-1, 1]) rbox(T_, '#f0f1f5', 0.03, 0.20, 0.03, s * 0.08, 0.80, zb + 0.02, 0.01, { rz: s * 0.06, seg: 1 });
        hoodBack('hood-hood', '#5a5f6e', (u, v, w) => w < -0.08 && v > -0.62, 0.07);
        break;
      }
      case 'outfit_labcoat': {
        sleeveBoth('long', body, { cuff: '#d8dbe4' });
        legs({ shoe: { body: '#2b3142', sole: '#e8e8ee', toe: '#363d52', collar: '#232838', laceSneaker: true } });
        hem(body, 0.035, 0.085, 0.97, 0.59);
        skirt(body, 0.09, 0.66, 1.12, { gap: 0.9 });
        rbox(T_, '#b9bcc8', 0.16, 0.42, 0.035, 0, 0.66, zb - 0.004, 0.02, { seg: 2 });      // 안쪽 셔츠
        tie('#37476b', zb + 0.008);
        lapels(body, zb + 0.03, 0.38);
        buttons([-0.19, 0.19], [0.58, 0.46, 0.34], '#c7cad4', zb + 0.015, 0.04);
        pocket(-0.27, 0.30, 0.18, 0.15, '#e6e8ef');
        pocket(0.27, 0.30, 0.18, 0.15, '#e6e8ef');
        rbox(T_, '#2457e6', 0.025, 0.11, 0.02, -0.24, 0.36, zb + 0.04, 0.008, { seg: 1 });   // 포켓 펜
        pocket(0.28, 0.56, 0.15, 0.12, '#e6e8ef');
        collarV('#b9bcc8');
        break;
      }
      case 'outfit_space': {
        sleeveBoth('long', body, { cuff: '#9aa6b5' });
        for (const g of [sleeveL, sleeveR]) for (const yy of [-0.33, -0.60])
          rbox(g, '#9aa6b5', 0.41, 0.055, 0.45, 0, yy, 0, 0.02, { seg: 2 });
        legs({ knee: '#dfe4ee', cuff: '#9aa6b5', shoe: { body: '#eef2f8', sole: '#5b6b82', toe: '#dfe4ee', collar: '#9aa6b5', tall: 0.16, cuff: '#3a8fd0' } });
        hem('#dfe4ee', 0.04, 0.09, 0.975, 0.60);
        belt('#9aa6b5', 0.12, '#57f0ff');
        rbox(T_, '#eef2f8', 0.32, 0.20, 0.05, 0, 0.60, zb + 0.03, 0.03);                   // 가슴 컨트롤 패널
        rbox(T_, '#c0392b', 0.075, 0.075, 0.03, -0.09, 0.63, zb + 0.062, 0.015, { emissive: 0x7a1a12, ei: 0.4, seg: 2 });
        rbox(T_, '#2457e6', 0.075, 0.075, 0.03, 0.0, 0.63, zb + 0.062, 0.015, { emissive: 0x12307a, ei: 0.4, seg: 2 });
        rbox(T_, '#2f8a5f', 0.11, 0.05, 0.03, 0.09, 0.635, zb + 0.062, 0.015, { emissive: 0x145a38, ei: 0.4, seg: 2 });
        rbox(T_, '#1c2b3a', 0.22, 0.055, 0.03, 0, 0.555, zb + 0.062, 0.015, { seg: 2 });
        for (const s of [-1, 1]) rbox(T_, '#eef2f8', 0.20, 0.12, 0.46, s * 0.42, 0.875, 0, 0.05, { rz: s * -0.10 });
        collarRing('#9aa6b5', 0.905, 0.46);
        collarRing('#dfe4ee', 0.875, 0.50);
        rbox(extraGroup, '#dfe4ee', 0.62, 0.60, 0.26, 0, 0.45, -0.40, 0.07);               // 백팩
        rbox(extraGroup, '#3a8fd0', 0.40, 0.14, 0.05, 0, 0.50, -0.545, 0.02, { emissive: 0x1a5f9a, ei: 0.5, seg: 2 });
        break;
      }
      case 'outfit_stripe': {
        sleeveBoth('short', body, { cuff: '#c9ccd8' });
        for (const g of [sleeveL, sleeveR]) for (const yy of [-0.14, -0.22, -0.30])
          rbox(g, '#575c69', 0.385, 0.045, 0.425, 0, yy, 0, 0.01, { seg: 1 });
        legs({ shoe: { body: '#f2f3f7', sole: '#33415f', toe: '#ffffff', collar: '#e3e5ec', laceSneaker: true } });
        hem('#d9dbe4', 0.035, 0.075, 0.965, 0.585);
        collarRing('#f4f4f7', 0.905, 0.42);
        torsoStripe('#575c69', [0.72, 0.56, 0.40, 0.24, 0.09], 0.05);
        break;
      }
      case 'outfit_jersey': {
        sleeveBoth('long', sleeveC, { cuff: '#2e374d' });
        for (const [g, s] of [[sleeveL, -1], [sleeveR, 1]])
          rbox(g, '#ffffff', 0.03, 0.70, 0.10, s * 0.19, -0.42, 0, 0.01, { seg: 1 });
        legs({ sideStripe: '#ffffff', shoe: { body: '#2f3a52', sole: '#ffffff', toe: '#3b4a66', collar: '#1f2a3c', laceSneaker: true } });
        hem('#1f2a3c', 0.035, 0.085, 0.97, 0.59);
        rbox(T_, '#dfe3ea', 0.035, 0.62, 0.03, 0, 0.55, zb + 0.015, 0.01, { seg: 1 });
        collarRing('#dfe3ea', 0.905, 0.44);
        collarRing('#5a5f6e', 0.93, 0.40);
        break;
      }
      case 'outfit_vest': {
        sleeveBoth('long', '#e3e5ec', { cuff: '#c9ccd8' });
        legs({ shoe: { body: '#6b4a2f', sole: '#2f261e', toe: '#7a5636', collar: '#5c3f28' } });
        hem('#b8b1a0', 0.045, 0.085, 0.97, 0.59);
        // 니트 조끼 레이어: 뒤판 + 앞 좌우 패널(가운데 셔츠 노출) + V넥 단 + 단추
        rbox(T_, '#c9c2b0', 0.96, 0.72, 0.035, 0, 0.44, -0.29, 0.02, { seg: 2 });
        for (const s of [-1, 1]) rbox(T_, '#c9c2b0', 0.24, 0.70, 0.05, s * 0.33, 0.44, zb + 0.02, 0.02, { seg: 2 });
        for (const s of [-1, 1]) rbox(T_, '#a79f8b', 0.055, 0.34, 0.045, s * 0.115, 0.73, zb + 0.03, 0.02, { rz: s * 0.42, seg: 2 });
        buttons([0], [0.70, 0.58, 0.46, 0.34], '#8a806a', zb + 0.02, 0.04);
        shirtCollar('#ffffff');
        break;
      }
      case 'outfit_shirt': {
        sleeveBoth('long', '#e3e5ec', { cuff: '#f4f4f7' });
        legs({ shoe: { body: '#22242b', sole: '#101116', toe: '#2c2f38', collar: '#1b1d23' } });
        hem('#e6e8ee', 0.035, 0.075, 0.965, 0.585);
        shirtCollar('#ffffff');
        rbox(T_, '#ffffff', 0.20, 0.24, 0.035, 0, 0.78, zb + 0.005, 0.02, { seg: 2 });
        tie('#2c3d63', zb + 0.035);
        buttons([0], [0.66, 0.54, 0.42, 0.30], '#c9ccd8', zb + 0.02, 0.04);
        pocket(0.24, 0.60, 0.15, 0.12, '#e6e8ee');
        break;
      }
      case 'outfit_tux': {
        sleeveBoth('long', body, { cuff: '#101116' });
        legs({ pants: '#15161c', sideStripe: '#3a3d4a', shoe: { body: '#111318', sole: '#0a0b0e', toe: '#2a2d38', collar: '#15171c' } });
        hem('#111318', 0.035, 0.085, 0.97, 0.59);
        rbox(T_, '#f7f7fa', 0.26, 0.26, 0.035, 0, 0.78, zb, 0.02, { seg: 2 });
        lapels('#2b2e3a', zb + 0.03, 0.40, { emissive: 0x101118, ei: 0.25 });
        for (const s of [-1, 1]) rbox(T_, '#111318', 0.15, 0.10, 0.045, s * 0.085, 0.815, zb + 0.055, 0.025, { rz: s * 0.28, seg: 2 });
        rbox(T_, '#2457e6', 0.055, 0.06, 0.05, 0, 0.815, zb + 0.06, 0.02, { seg: 2 });
        buttons([-0.08, 0.08], [0.62], '#2457e6', zb + 0.02, 0.045);
        buttons([0], [0.56, 0.46], '#111318', zb + 0.02, 0.04);
        break;
      }
      case 'outfit_core': {
        sleeveBoth('long', body, { cuff: desc.glow || '#57f0ff' });
        for (const g of [sleeveL, sleeveR])
          rbox(g, desc.glow || '#57f0ff', 0.40, 0.05, 0.44, 0, -0.42, 0, 0.015, { seg: 2, emissive: 0x1a9ab5, ei: 0.85 });
        legs({ knee: desc.glow || '#57f0ff', cuff: '#1a3f52', shoe: { body: '#17364a', sole: '#57f0ff', toe: '#1c3f52', collar: '#1a9ab5', glow: '#57f0ff' } });
        hem('#1f556b', 0.035, 0.085, 0.97, 0.59);
        belt('#1f556b', 0.10, desc.glow || '#57f0ff', 0.305, { buckle: { emissive: 0x1a9ab5, ei: 0.85 } });
        tor(T_, desc.glow || '#57f0ff', 0.34, 0.34, 0.30, 0, 0.60, zb + 0.03, { emissive: 0x1a9ab5, ei: 0.95 }); // 가슴 코어 링
        sph(T_, '#d8fbff', 0.14, 0.14, 0.06, 0, 0.60, zb + 0.05, { emissive: 0x57f0ff, ei: 0.95 });
        for (const s of [-1, 1]) rbox(T_, '#1c4c63', 0.22, 0.10, 0.46, s * 0.42, 0.885, 0, 0.05, { rz: s * -0.08, emissive: 0x0d2f40, ei: 0.4 });
        for (const s of [-1, 1]) rbox(T_, desc.glow || '#57f0ff', 0.03, 0.58, 0.10, s * 0.465, 0.50, 0, 0.012, { emissive: 0x1a9ab5, ei: 0.85, seg: 1 });
        collarRing(desc.glow || '#57f0ff', 0.905, 0.44, { emissive: 0x1a9ab5, ei: 0.85 });
        break;
      }
      case 'outfit_wizard': {
        sleeveBoth('long', body, { cuff: '#6d4fd8' });
        for (const g of [sleeveL, sleeveR]) rbox(g, '#5b40a8', 0.43, 0.16, 0.47, 0, -0.70, 0, 0.04, { seg: 2 });
        legs({ shoe: { body: '#2a1d4a', sole: '#c9a227', toe: '#33235f', collar: '#4a3290' } });
        skirt('#4a3290', 0.08, 0.64, 1.16);
        skirt('#ffd94a', -0.50, 0.10, 1.02, { rad: 1.20, depth: 0.73 });
        belt('#c9a227', 0.10, '#ffd94a');
        add(T_, 'octa', '#ffd94a', 0.22, 0.22, 0.08, 0, 0.62, zb + 0.03, { emissive: 0xc9a600, ei: 0.6 });
        collarV('#6d4fd8');
        collarRing('#c9a227', 0.905, 0.42);
        capeBack('#4a3290', { len: 0.98, topY: 0.90, flare: 1.30, trim: '#c9a227', mat: { emissive: 0x1c1440, ei: 0.25 } });
        break;
      }
      case 'outfit_gamer': {
        sleeveBoth('long', body, { cuff: '#1a9a80' });
        for (const [g, s] of [[sleeveL, -1], [sleeveR, 1]])
          rbox(g, '#6fe3c8', 0.03, 0.62, 0.08, s * 0.19, -0.40, 0, 0.01, { emissive: 0x1a9a80, ei: 0.85, seg: 1 });
        legs({ sideStripe: '#6fe3c8', shoe: { body: '#15161f', sole: '#6fe3c8', toe: '#1e2030', collar: '#232433', glow: '#6fe3c8', glowE: 0x1a9a80 } });
        hem('#1a1b29', 0.035, 0.085, 0.97, 0.59);
        rbox(T_, '#2c2e45', 0.42, 0.16, 0.05, 0, 0.27, zb + 0.025, 0.03);
        for (const s of [-1, 1]) rbox(T_, '#6fe3c8', 0.028, 0.19, 0.03, s * 0.08, 0.80, zb + 0.02, 0.01, { emissive: 0x1a9a80, ei: 0.8, seg: 1 });
        for (const s of [-1, 1]) rbox(T_, '#6fe3c8', 0.03, 0.50, 0.09, s * 0.465, 0.48, 0, 0.01, { emissive: 0x1a9a80, ei: 0.85, seg: 1 });
        rbox(extraGroup, '#2c2e45', 0.60, 0.18, 0.16, 0, 0.88, -0.30, 0.06);
        hoodBack('hood-gamer', '#2c2e45', (u, v, w) => w < -0.02 && v > -0.66 && v < 0.86, 0.06);
        collarRing('#6fe3c8', 0.905, 0.42, { emissive: 0x1a9a80, ei: 0.8 });
        break;
      }
      case 'outfit_chem': {
        sleeveBoth('long', body, { cuff: '#d8dbe4' });
        legs({ shoe: { body: '#2b3345', sole: '#e8e8ee', toe: '#343d52', collar: '#232838', laceSneaker: true } });
        skirt(body, 0.09, 0.62, 1.10, { gap: 1.0 });
        hem('#e3e6ee', 0.035, 0.085, 0.97, 0.59);
        rbox(T_, '#b9bcc8', 0.64, 0.66, 0.05, 0, 0.42, zb + 0.03, 0.03);                    // 앞치마
        rbox(T_, '#575c69', 0.60, 0.03, 0.035, 0, 0.60, zb + 0.06, 0.012, { seg: 1 });      // 주머니 입구
        for (const [x, col, em] of [[-0.10, '#c2410c', 0x7a2606], [0, '#0f8a5f', 0x0a4d35], [0.10, '#6d4fd8', 0x3d2a8a]])
          rbox(T_, col, 0.055, 0.13, 0.04, x, 0.55, zb + 0.07, 0.015, { emissive: em, ei: 0.4, seg: 2 });
        rbox(T_, '#575c69', 0.66, 0.05, 0.045, 0, 0.74, zb + 0.055, 0.015, { seg: 1 });    // 앞치마 허리끈
        collarV('#b9bcc8');
        pocket(-0.27, 0.30, 0.18, 0.15, '#d7d9e2');
        pocket(0.27, 0.30, 0.18, 0.15, '#d7d9e2');
        break;
      }
      case 'outfit_champ': {
        sleeveBoth('long', body, { cuff: '#c9a227' });
        legs({ shoe: { body: '#6b4a2f', sole: '#2f261e', toe: '#f6d15a', collar: '#7a5c14', tall: 0.14, cuff: '#c9a227' } });
        hem('#c9a227', 0.035, 0.085, 0.97, 0.59);
        belt('#7a5c14', 0.10, '#ffd94a');
        for (const s of [-1, 1]) rbox(T_, '#f6c62e', 0.24, 0.12, 0.48, s * 0.42, 0.885, 0, 0.055, { rz: s * -0.10, emissive: 0x8a6200, ei: 0.4 });
        add(T_, 'cyl', '#ffd94a', 0.28, 0.05, 0.28, 0, 0.62, zb + 0.035, { rx: Math.PI / 2, emissive: 0x8a6200, ei: 0.5 });
        add(T_, 'octa', '#fff2a8', 0.16, 0.16, 0.06, 0, 0.62, zb + 0.075, { emissive: 0xc9a600, ei: 0.7 });
        collarRing('#f6d15a', 0.905, 0.44, { emissive: 0x8a6200, ei: 0.35 });
        capeBack('#b8342b', { len: 1.08, topY: 0.92, flare: 1.34, trim: '#f6c62e', xScale: 1.18 });
        break;
      }
      case 'outfit_school': {
        sleeveBoth('long', '#e3e5ec', { cuff: '#2c3a63' });
        legs({ shoe: { body: '#2a2119', sole: '#15110d', toe: '#3a2e22', collar: '#231b14' } });
        hem('#243258', 0.035, 0.085, 0.97, 0.59);
        rbox(T_, '#f7f7fa', 0.24, 0.26, 0.035, 0, 0.78, zb, 0.02, { seg: 2 });
        for (const s of [-1, 1]) rbox(T_, '#2c3a63', 0.22, 0.64, 0.05, s * 0.33, 0.44, zb + 0.02, 0.025, { seg: 2 });
        lapels('#2c3a63', zb + 0.035, 0.36);
        for (const s of [-1, 1]) rbox(T_, '#c0392b', 0.13, 0.09, 0.045, s * 0.075, 0.815, zb + 0.06, 0.02, { rz: s * 0.3, seg: 2 });
        rbox(T_, '#f6c62e', 0.05, 0.055, 0.05, 0, 0.815, zb + 0.065, 0.02, { seg: 2 });
        buttons([-0.30, 0.30], [0.50, 0.38], '#f6c62e', zb + 0.05, 0.045);
        shirtCollar('#ffffff');
        break;
      }
      case 'outfit_hero': {
        sleeveBoth('long', body, { cuff: '#f6c62e' });
        legs({ cuff: '#f6c62e', shoe: { body: '#c0392b', sole: '#f6c62e', toe: '#a52f24', collar: '#c0392b', tall: 0.14, cuff: '#f6c62e' } });
        hem('#f6c62e', 0.035, 0.07, 0.97, 0.59);
        belt('#f6c62e', 0.10, '#fff2a8');
        add(T_, 'cyl', '#1f2b4a', 0.20, 0.04, 0.20, 0, 0.62, zb + 0.02, { rx: Math.PI / 2 });
        add(T_, 'octa', '#ffd94a', 0.26, 0.26, 0.08, 0, 0.62, zb + 0.04, { emissive: 0xc9a600, ei: 0.6 });
        for (const s of [-1, 1]) rbox(T_, '#a52f24', 0.22, 0.10, 0.46, s * 0.42, 0.885, 0, 0.05, { rz: s * -0.08 });
        for (const g of [sleeveL, sleeveR]) rbox(g, '#f6c62e', 0.38, 0.10, 0.42, 0, -0.78, 0, 0.03, { seg: 2 });
        collarRing('#f6c62e', 0.905, 0.44);
        break;
      }
      default: {
        hem(body, 0.035, 0.08, 0.965, 0.585);
        collarRing(sleeveC, 0.905, 0.42);
      }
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

    // 배경(2D 원형 배지)은 3D 씬에서 제거 — 텍스처도 만들지 않고 스프라이트를 숨긴다.
    // SKIN_DESCRIPTORS.bg 데이터와 아바타 bg 값은 그대로 유지(저장값 로드·168종 매핑 호환).
    bgSprite.visible = false;

    // 얼굴형(둥근 정도 3종)에 맞는 3D 머리 지오메트리로 교체
    const faceShape = SKIN_DESCRIPTORS.face[av.face]?.shape || 'round';
    const fit = makeFit(faceShape);
    const headGeo = buildHeadGeometry(fit.shape);
    head.geometry = headGeo;
    head.scale.set(1, 1, 1);
    head.position.y = HEAD_CY;

    // 3D 귀: 머리 옆면에 밀착. 머리카락이 옆머리를 덮으므로(대머리만 예외) 귀는 대머리에서만 보인다
    const headAccStyle = SKIN_DESCRIPTORS.acc[av.acc]?.geom;
    const hatStyle = SKIN_DESCRIPTORS.hat[av.hat]?.style;
    const hairStyle = SKIN_DESCRIPTORS.hair[av.hair]?.style;
    const showEars = hairStyle === 'bald'
      && !SKIN_DESCRIPTORS.outfit[av.outfit]?.hood
      && hatStyle !== 'astro' && headAccStyle !== 'headphones';
    const earSide = headSideX(fit, -0.06, -0.02);
    for (const [m, s] of [[earL, -1], [earR, 1]]) {
      m.visible = showEars;
      m.position.set(s * (earSide - 0.022), HEAD_CY - 0.055, -0.015);
      m.scale.set(0.085, 0.145, 0.115);
    }

    // 옷 본체·소매·바지·신발·의상별 디테일 (3D 의상 레이어)
    const od = SKIN_DESCRIPTORS.outfit[av.outfit] || {};
    applyOutfit(av.outfit, od, fit);

    // 얼굴 텍스처 — 눈·입만. 뒤통수는 단색 피부(2D 그림 없음)
    svgToTexture(faceSvg(av), 336, 348, HEAD_SKIN).then((ft) => {
      if (token !== buildToken) { ft?.dispose?.(); return; }
      swapMap(headFrontMat, ft);
    });
    if (headBackMat.map) { headBackMat.map.dispose(); headBackMat.map = null; headBackMat.needsUpdate = true; }

    // 망토·후드는 3D 지오메트리로만 만든다(2D 뒤판 평면 없음)
    cloakMesh.visible = false;

    // 머리카락·모자·소품·펫·오라 (동기 지오메트리)
    clearGroup(hairGroup); clearGroup(hatGroup); clearGroup(accHeadGroup);
    clearGroup(accTorsoGroup); clearGroup(accBackGroup); clearGroup(handL); clearGroup(handR);
    clearGroup(petGroup); clearGroup(auraGroup);
    dynamicObjects.length = 0;

    const hairD = SKIN_DESCRIPTORS.hair[av.hair];
    if (hairD && !od.hood) hairGroup.add(buildHair(hairD, fit));
    const hatD = SKIN_DESCRIPTORS.hat[av.hat];
    if (hatD && !od.hood) {
      const h = buildHat(hatD, fit);
      hatGroup.add(h);
      if (h.userData.bob) dynamicObjects.push({ parent: h.userData.bob, type: 'bob', baseY: h.userData.bob.position.y, amp: 0.08, speed: 2.2 });
    }
    const accD = SKIN_DESCRIPTORS.acc[av.acc];
    if (accD) buildAcc(accD.geom, fit);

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

    // 펫 따라오기 (제자리 통통 + 살짝 궤도) — 앞·뒤 어느 각도에서도 잘 보이게 옆쪽에
    petGroup.position.set(1.15 + Math.sin(t * 0.7) * 0.18, 0.05 + Math.sin(t * 2.3) * 0.06, -0.25 + Math.cos(t * 0.6) * 0.2);
    petGroup.rotation.y = Math.sin(t * 0.8) * 0.35;

    // 동적 오브젝트(펫 회전자·오라·코어 등)
    for (const d of dynamicObjects) {
      if (!d) continue;
      if (d.type === 'aura') { d.update(dt, t); continue; }
      if (d.type === 'custom') { d.update(dt, t); continue; }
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
    for (const m of [headFrontMat, headBackMat, cloakMat, bgMat]) {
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
    groups: { hairGroup, hatGroup, accHeadGroup, accTorsoGroup, accBackGroup, handL, handR, petGroup, auraGroup, extraGroup, cloakMesh, bgSprite, outfitGroup, sleeveL, sleeveR, legClothL, legClothR, garment, torso },
    get headFit() { return makeFit(SKIN_DESCRIPTORS.face[avatar.face]?.shape || 'round'); },
  };
}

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
      add(parent, roundedBoxGeometry(w, h, d, r, 2), color, 1, 1, 1, x, y, z, opts);
    const HC = HEAD_CY, hb = fit ? fit.h / 2 : 0.4, sx = fit ? fit.sx : 1;
    const fz = (x, v) => fit ? headFrontZ(fit, x, v * hb) : 0.43;
    const surf = (dx, dy, dz, off = 0.04) => fit ? headSurface(fit, dx, dy, dz, off) : { x: 0, y: HC, z: 0.43, nx: 0, ny: 0, nz: 1 };
    const band = (key, thick, keep, color, opts = {}) => {
      if (!fit) return;
      const geo = headShellGeometry(fit.shape, thick, key, keep);
      const m = new T.Mesh(geo, mat(color, { ds: true, ...opts }));
      m.position.y = HC;
      accHeadGroup.add(m);
    };
    switch (geom) {
      case 'patch': rbx(accTorsoGroup, '#414c39', 0.2, 0.2, 0.05, 0.30, 0.44, 0.30); break;
      case 'bandaid': {
        const p = surf(0.46, -0.12, 1, 0.015);
        add(accHeadGroup, roundedBoxGeometry(0.21, 0.07, 0.028, 0.022, 2), '#f8f6f1', 1, 1, 1, p.x, p.y, p.z, { rz: 0.66, ry: -0.42 });
        add(accHeadGroup, roundedBoxGeometry(0.08, 0.055, 0.032, 0.018, 2), '#e7d8c6', 1, 1, 1, p.x, p.y, p.z + 0.004, { rz: 0.66, ry: -0.42 });
        break;
      }
      case 'key':
        rbx(accTorsoGroup, '#353d48', 0.24, 0.14, 0.055, 0.24, 0.56, 0.30);
        rbx(accTorsoGroup, '#b8c2cb', 0.06, 0.24, 0.05, 0.28, 0.40, 0.305);
        rbx(accTorsoGroup, '#b8c2cb', 0.12, 0.05, 0.05, 0.31, 0.33, 0.305);
        break;
      case 'epaulet':
        rbx(accTorsoGroup, '#eac363', 0.30, 0.06, 0.28, -0.41, 0.905, 0, 0.025, { emissive: 0x7a5c00, ei: 0.5 });
        rbx(accTorsoGroup, '#eac363', 0.30, 0.06, 0.28, 0.41, 0.905, 0, 0.025, { emissive: 0x7a5c00, ei: 0.5 });
        break;
      case 'gun':
        add(handR, 'box', '#42464b', 0.11, 0.13, 0.82, 0, -0.04, 0.3);
        add(handR, 'box', '#727b64', 0.14, 0.22, 0.3, 0, -0.02, -0.06);
        add(handR, 'box', '#34383c', 0.09, 0.2, 0.12, 0, -0.22, -0.04);
        break;
      case 'bow': {
        add(handR, bowGeo, '#8a5a34', 0.7, 0.7, 0.7, 0, -0.02, 0.12, { ry: Math.PI / 2, rz: 0.4, rx: 0.2 });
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
        band('acc-goggles-band', 0.045, (u, v, w) => v > -0.30 && v <= 0.08, '#2a1f3d');
        rbx(accHeadGroup, '#2a1f3d', fit.w * 0.66, 0.17, 0.09, 0, HC - 0.05 * hb, fz(0, -0.05) + 0.085);
        rbx(accHeadGroup, '#a855f7', fit.w * 0.52, 0.11, 0.04, 0, HC - 0.05 * hb, fz(0, -0.05) + 0.135, 0.02, { emissive: 0x6a2fc0, ei: 0.4, opacity: 0.45, ds: true });
        break;
      case 'glasses': {
        const gy = -0.05 * hb;
        rbx(accHeadGroup, '#15171c', fit.w * 0.60, 0.045, 0.045, 0, HC + gy + 0.04, fz(0, -0.10) + 0.05);
        for (const s of [-1, 1]) {
          const lx = s * 0.16 * sx;
          rbx(accHeadGroup, '#15171c', 0.22, 0.16, 0.025, lx, HC + gy, fz(lx, -0.22) + 0.038, 0.03);
          rbx(accHeadGroup, '#cfe4ff', 0.185, 0.125, 0.03, lx, HC + gy, fz(lx, -0.22) + 0.052, 0.02, { opacity: 0.28, ds: true });
          rbx(accHeadGroup, '#15171c', 0.03, 0.035, fit.d * 0.86, s * (fit.side - 0.005), HC + gy, -0.04);
        }
        break;
      }
      case 'shades': {
        const gy = -0.06 * hb;
        for (const s of [-1, 1]) {
          const lx = s * 0.155 * sx;
          rbx(accHeadGroup, '#15171c', 0.26, 0.16, 0.055, lx, HC + gy, fz(lx, -0.22) + 0.045, 0.02, { opacity: 0.95 });
          rbx(accHeadGroup, s < 0 ? '#38f0c8' : '#ffd94a', 0.22, 0.10, 0.035, lx, HC + gy, fz(lx, -0.22) + 0.08, 0.01,
            { emissive: s < 0 ? 0x1a9a80 : 0x9a7a00, ei: 0.6 });
        }
        rbx(accHeadGroup, '#15171c', 0.10, 0.045, 0.05, 0, HC + gy + 0.01, fz(0, -0.22) + 0.05);
        break;
      }
      case 'headphones': {
        add(accHeadGroup, new T.TorusGeometry(0.5, 0.085, 8, 30, Math.PI), '#2c303a', fit.w + 0.12, fit.h + 0.10, 1, 0, HC + 0.02, 0);
        for (const s of [-1, 1]) {
          add(accHeadGroup, 'cyl', '#3c4250', 0.20, 0.16, 0.24, s * (fit.side + 0.065), HC + 0.02, 0, { rz: Math.PI / 2 });
          add(accHeadGroup, 'cyl', '#22262e', 0.13, 0.05, 0.16, s * (fit.side + 0.015), HC + 0.02, 0, { rz: Math.PI / 2 });
        }
        break;
      }
      case 'pencil':
        add(accHeadGroup, 'cyl', '#f2c94c', 0.06, 0.62, 0.06, fit.side + 0.03, HC + 0.20, -0.02, { rx: 0.5, rz: 0.2 });
        add(accHeadGroup, 'cone', '#e8b4a0', 0.07, 0.12, 0.07, fit.side + 0.03, HC + 0.46, 0.12, { rx: 0.5, rz: 0.2 });
        break;
      case 'orbitAtom':
        for (let i = 0; i < 3; i++) {
          const ring = add(accTorsoGroup, 'torus', ['#6fe3c8', '#6ea8ff', '#ffd94a'][i], 1.04, 1.04, 0.52, 0, 0.48, 0,
            { rx: i * 1.05, rz: i * 0.7, emissive: [0x1a8f75, 0x2a5fd6, 0x8a6200][i], ei: 0.8, basic: true });
          dynamicObjects.push({ parent: ring, type: 'spin', speed: 1.2 + i * 0.4, axis: 'y' });
        }
        add(accTorsoGroup, 'sphere', '#ffd94a', 0.16, 0.16, 0.16, 0, 0.48, 0, { emissive: 0xc9a600, ei: 0.9 });
        break;
      case 'holo': {
        const hx = -0.34 * sx;
        rbx(accHeadGroup, '#6ea8ff', 0.34, 0.22, 0.04, hx, HC - 0.08 * hb, fz(hx, -0.08) + 0.10, 0.015, { opacity: 0.5, emissive: 0x2a6fd6, ei: 0.7 });
        const ring = add(accHeadGroup, 'torus', '#6fe3c8', 0.42, 0.26, 0.25, hx, HC - 0.08 * hb, fz(hx, -0.08) + 0.115, { emissive: 0x1a9a80, ei: 0.8, basic: true });
        dynamicObjects.push({ parent: ring, type: 'spin', speed: 2.0, axis: 'z' });
        break;
      }
      case 'ribbon': {
        const p = surf(-0.55, 0.85, 0.30, 0.03);
        rbx(accHeadGroup, '#e88aa8', 0.28, 0.16, 0.08, p.x, p.y, p.z + 0.03);
        add(accHeadGroup, 'sphere', '#d4557c', 0.1, 0.1, 0.1, p.x, p.y, p.z + 0.08);
        break;
      }
      case 'scarf':
        rbx(accTorsoGroup, '#8c4a5e', 0.74, 0.16, 0.62, 0, 0.89, 0, 0.05);
        rbx(accTorsoGroup, '#8c4a5e', 0.16, 0.40, 0.08, 0.24, 0.64, 0.30);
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

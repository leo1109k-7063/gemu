// 🧍 구체적 스킨 아바타 — GTA식 실사람 비율(≈1.77m) · 연속 곡면 실루엣(로프트·변형 구체) · 계층 관절 애니메이션
import * as T from '../landing/vendor/three.module.min.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ==================== 절차적 텍스처 (천·피부·머리카락) ==================== */
const texCache = new Map();
function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
function canvasOf(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function makeTex(c, srgb = true) {
  const t = new T.CanvasTexture(c);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// 천 텍스처 (프리셋별 컬러/그라데이션 map) — 요철·거칠기는 공용 텍스처를 공유해 GPU 메모리 절약
let _fabricBump = null, _fabricRough = null;
function fabricBumpTex() {
  if (_fabricBump) return _fabricBump;
  const S = 256, c = canvasOf(S, S), x = c.getContext('2d'), r = rng(5);
  x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 3) { x.fillStyle = 'rgba(40,40,40,0.35)'; x.fillRect(0, y, S, 1); }
  for (let i = 0; i < S; i += 3) { x.fillStyle = 'rgba(220,220,220,0.28)'; x.fillRect(i, 0, 1, S); }
  for (let i = 0; i < 2600; i++) { const g = 90 + Math.floor(r() * 80); x.fillStyle = `rgba(${g},${g},${g},0.35)`; x.fillRect(r() * S, r() * S, 2, 2); }
  _fabricBump = makeTex(c, false); _fabricBump.repeat.set(2, 2); return _fabricBump;
}
function fabricRoughTex() {
  if (_fabricRough) return _fabricRough;
  const S = 128, c = canvasOf(S, S), x = c.getContext('2d'), r = rng(9);
  x.fillStyle = '#d2d2d2'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 2000; i++) { const g = Math.floor(168 + r() * 72); x.fillStyle = `rgba(${g},${g},${g},0.35)`; x.fillRect(r() * S, r() * S, 3, 3); }
  _fabricRough = makeTex(c, false); _fabricRough.repeat.set(2, 2); return _fabricRough;
}

let _knitTex = null;
function sharedKnitTex() {
  if (_knitTex) return _knitTex;
  const S = 256, c = canvasOf(S, S), x = c.getContext('2d');
  x.fillStyle = '#e2e2e2'; x.fillRect(0, 0, S, S);
  const n = 44, w = S / n;
  for (let i = 0; i < n; i++) {
    const gx = i * w;
    const g = x.createLinearGradient(gx, 0, gx + w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(0.35, 'rgba(255,255,255,0.30)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(0,0,0,0.42)');
    x.fillStyle = g; x.fillRect(gx, 0, w, S);
  }
  for (let y = 0; y < S; y += 6) { x.fillStyle = 'rgba(0,0,0,0.13)'; x.fillRect(0, y, S, 2); }
  _knitTex = makeTex(c); texCache.set('knit-shared', _knitTex); return _knitTex;
}

function fabricSet(key, spec = {}) {
  if (texCache.has(key)) return texCache.get(key);
  const S = spec.size || 512;
  const c = canvasOf(S, S), x = c.getContext('2d');
  const k = S / 512; // 512 기준 좌표를 해상도에 맞춰 축소
  const r = rng(spec.seed || 7);
  // 1) 바탕색 / 세로 그라데이션 (캔버스 위 = 메시 위쪽)
  if (spec.stops) {
    const g = x.createLinearGradient(0, S, 0, 0);
    for (const [t, col] of spec.stops) g.addColorStop(t, col);
    x.fillStyle = g; x.fillRect(0, 0, S, S);
  } else {
    x.fillStyle = spec.base || '#2b2f36'; x.fillRect(0, 0, S, S);
  }

  if (spec.knit) {
    // 세로 골지 (시보리·니트)
    const n = spec.knitCols || 40, w = S / n;
    for (let i = 0; i < n; i++) {
      const gx = i * w;
      const g = x.createLinearGradient(gx, 0, gx + w, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.34)'); g.addColorStop(0.35, 'rgba(255,255,255,0.12)');
      g.addColorStop(0.65, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0.34)');
      x.fillStyle = g; x.fillRect(gx, 0, w, S);
    }
    for (let y = 0; y < S; y += 6) { x.fillStyle = 'rgba(0,0,0,0.10)'; x.fillRect(0, y, S, 2); }
  } else if (spec.herringbone) {
    // 헤링본 (정장)
    const step = 16 * k;
    for (let i = 0; i < S / step; i++) for (let j = 0; j < S / step; j++) {
      const px = i * step, py = j * step, dir = (i + j) % 2 ? 1 : -1;
      x.strokeStyle = dir > 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.10)'; x.lineWidth = Math.max(1, 2 * k);
      x.beginPath();
      if (dir > 0) { x.moveTo(px, py + step); x.lineTo(px + step, py); } else { x.moveTo(px, py); x.lineTo(px + step, py + step); }
      x.stroke();
    }
  } else if (spec.denim) {
    // 데님 대각 트윌
    for (let kk = -S; kk < S * 2; kk += 4 * k) {
      x.strokeStyle = 'rgba(255,255,255,0.045)'; x.lineWidth = 1; x.beginPath(); x.moveTo(kk, 0); x.lineTo(kk + S, S); x.stroke();
    }
    for (let i = 0; i < 9000 * k * k; i++) { const v = r(); x.fillStyle = v < 0.5 ? `rgba(255,255,255,${0.02 + r() * 0.06})` : `rgba(0,0,0,${0.02 + r() * 0.07})`; x.fillRect(r() * S, r() * S, 1 + r() * 3, 1); }
  } else {
    // 평직 + 노이즈
    const weave = spec.weave ?? 1;
    for (let y = 0; y < S; y += 3) { x.fillStyle = `rgba(0,0,0,${0.05 * weave})`; x.fillRect(0, y, S, 1); }
    for (let i = 0; i < S; i += 3) { x.fillStyle = `rgba(255,255,255,${0.03 * weave})`; x.fillRect(i, 0, 1, S); }
    const n = Math.floor(13000 * weave * k * k);
    for (let i = 0; i < n; i++) {
      const v = r();
      x.fillStyle = v < 0.5 ? `rgba(255,255,255,${0.02 + r() * 0.05})` : `rgba(0,0,0,${0.02 + r() * 0.06})`;
      x.fillRect(r() * S, r() * S, 1 + r() * 2, 1);
    }
  }
  // 2) 옷 주름 음영
  const folds = spec.folds ?? 9;
  if (!spec.knit) {
    for (let i = 0; i < folds; i++) {
      const px = r() * S, w = (14 + r() * 34) * k, a = 0.04 + r() * 0.055;
      const g = x.createLinearGradient(px - w, 0, px + w, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(px - w, 0, w * 2, S);
      const g2 = x.createLinearGradient(px - w - 10 * k, 0, px + w - 10 * k, 0);
      g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(0.5, `rgba(255,255,255,${a * 0.6})`); g2.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g2; x.fillRect(px - w - 10 * k, 0, w * 2, S);
    }
  }
  const set = { map: makeTex(c) };
  texCache.set(key, set);
  return set;
}

// 머리카락 결 (그레이스케일 스트랜드 — 재질 color 와 곱해짐)
function hairSet(key) {
  if (texCache.has(key)) return texCache.get(key);
  const S = 256;
  const c = canvasOf(S, S), x = c.getContext('2d');
  const bc = canvasOf(S, S), bx = bc.getContext('2d');
  const r = rng(91);
  x.fillStyle = '#c4c4c4'; x.fillRect(0, 0, S, S);
  bx.fillStyle = '#808080'; bx.fillRect(0, 0, S, S);
  for (let i = 0; i < 620; i++) {
    const px = r() * S, lw = 0.6 + r() * 1.5, a = 0.18 + r() * 0.42, light = r() < 0.5;
    const amp = 1.5 + r() * 4, ph = r() * 6.28, fq = 1 + Math.floor(r() * 2);
    x.strokeStyle = light ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; x.lineWidth = lw;
    bx.strokeStyle = light ? `rgba(230,230,230,${a})` : `rgba(40,40,40,${a})`; bx.lineWidth = lw;
    x.beginPath(); bx.beginPath();
    for (let y = 0; y <= S; y += 8) {
      const xx = px + Math.sin(y / S * TAU * fq + ph) * amp;
      if (y === 0) { x.moveTo(xx, y); bx.moveTo(xx, y); } else { x.lineTo(xx, y); bx.lineTo(xx, y); }
    }
    x.stroke(); bx.stroke();
  }
  const set = { map: makeTex(c), bump: makeTex(bc, false) };
  texCache.set(key, set);
  return set;
}

// 피부 미세 요철
function skinBumpTex() {
  if (texCache.has('skin-bump')) return texCache.get('skin-bump');
  const S = 128, c = canvasOf(S, S), x = c.getContext('2d'), r = rng(33);
  x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) { const g = 110 + Math.floor(r() * 40); x.fillStyle = `rgba(${g},${g},${g},0.5)`; x.fillRect(r() * S, r() * S, 2, 2); }
  const t = makeTex(c, false); texCache.set('skin-bump', t); return t;
}

/* ==================== 곡면 헬퍼 ==================== */
// 팔다리용 원뿔형 둥근 캡 로프트 (위 = 관절 y=0, 아래 = -L)
function limbGeo(L, rTop, rBot, bulge = 0, bulgeT = 0.35, radial = 18) {
  const pts = [], capN = 5, bodyN = 7;
  for (let i = 0; i <= capN; i++) { const a = (i / capN) * Math.PI / 2; pts.push(new T.Vector2(Math.max(0.0001, Math.sin(a) * rBot), -L + rBot - Math.cos(a) * rBot)); }
  for (let i = 1; i <= bodyN; i++) {
    const t = i / bodyN; // 0 아래 → 1 위
    const y = (-L + rBot) + ((-rTop) - (-L + rBot)) * t;
    const b = bulge ? Math.exp(-Math.pow((t - (1 - bulgeT)) / 0.30, 2)) * bulge : 0;
    pts.push(new T.Vector2(Math.max(0.0001, rBot + (rTop - rBot) * t + b), y));
  }
  for (let i = 1; i <= capN; i++) { const a = (i / capN) * Math.PI / 2; pts.push(new T.Vector2(Math.max(0.0001, Math.cos(a) * rTop), -rTop + Math.sin(a) * rTop)); }
  const g = new T.LatheGeometry(pts, radial, Math.PI, TAU); // 이음새를 뒤쪽(-z)으로
  g.computeVertexNormals();
  return g;
}

// 타원 단면을 쌓아 만든 몸통 로프트 (뒤 중앙 이음새, UV v=0 아래 → 1 위)
function loftGeo(secs, radial = 32) {
  const n = secs.length, pos = [], uv = [], idx = [];
  const y0 = secs[0].y, y1 = secs[n - 1].y;
  for (let j = 0; j < n; j++) {
    const s = secs[j];
    for (let i = 0; i <= radial; i++) {
      const a = -Math.PI / 2 + (i / radial) * TAU;
      pos.push((s.x || 0) + Math.cos(a) * s.rx, s.y, (s.z || 0) + Math.sin(a) * s.rz);
      uv.push(i / radial, (s.y - y0) / (y1 - y0));
    }
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < radial; i++) {
    const a = j * (radial + 1) + i, b = (j + 1) * (radial + 1) + i, c = a + 1, d = b + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // 뒤 이음새 법선 평균
  const na = g.attributes.normal;
  for (let j = 0; j < n; j++) {
    const a = j * (radial + 1), b = a + radial;
    const nx = na.getX(a) + na.getX(b), ny = na.getY(a) + na.getY(b), nz = na.getZ(a) + na.getZ(b);
    const l = Math.hypot(nx, ny, nz) || 1;
    na.setXYZ(a, nx / l, ny / l, nz / l); na.setXYZ(b, nx / l, ny / l, nz / l);
  }
  na.needsUpdate = true;
  return g;
}

// 몸통 앞면 곡면 위의 z 계산
function torsoZ(secs, x, y) {
  let a = secs[0], b = secs[secs.length - 1];
  for (let i = 0; i < secs.length - 1; i++) if (y >= secs[i].y && y <= secs[i + 1].y) { a = secs[i]; b = secs[i + 1]; break; }
  const t = clamp((y - a.y) / Math.max(1e-5, b.y - a.y), 0, 1);
  const rx = a.rx + (b.rx - a.rx) * t, rz = a.rz + (b.rz - a.rz) * t, z0 = (a.z || 0) + ((b.z || 0) - (a.z || 0)) * t;
  return z0 + rz * Math.sqrt(Math.max(0.0004, 1 - Math.pow(x / rx, 2)));
}
// 몸통 앞면을 따라가는 얇은 옷 조각(지퍼·셔츠V·라펠·주머니·타이)
function frontStrip(secs, ys, xFn, off, cols = 4) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j < ys.length; j++) {
    const y = ys[j], [xl, xr] = xFn(y);
    for (let i = 0; i <= cols; i++) {
      const x = xl + (xr - xl) * (i / cols);
      pos.push(x, y, torsoZ(secs, x, y) + off);
      uv.push(i / cols, j / Math.max(1, ys.length - 1));
    }
  }
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = (j + 1) * (cols + 1) + i, c = a + 1, d = b + 1;
    idx.push(a, c, b, b, c, d); // 앞면(+z) 향함
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const linspace = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * (i / n));

/* ==================== 아바타 생성 ==================== */
export const AVATAR_PRESETS = [
  { id: 'vice', name: '바이스 선셋 자켓', desc: 'GTA6 마이애미 감성 · 파스텔 선셋 그라데이션 자켓', style: 'm' },
  { id: 'hood', name: '서울 스트리트 후드', desc: '차콜 오버사이즈 후드 · 네온 포인트', style: 'm' },
  { id: 'suit', name: '비즈니스 수트', desc: '네이비 정장 · 흰 셔츠 · 다크 타이', style: 'm' },
  { id: 'casual', name: '강남 스트릿 캐주얼', desc: '크림 봄버 자켓 · 와이드 팬츠 (여성 스타일)', style: 'f' },
];

const SKIN = { m: 0xd6a384, f: 0xe2b596 };

// 몸통 단면 (spine 로컬 y: 0 = 월드 1.05m)
const TORSO = [
  { y: -0.070, rx: 0.120, rz: 0.086, z: 0.003 },
  { y: -0.045, rx: 0.156, rz: 0.107, z: 0.003 },
  { y: -0.005, rx: 0.160, rz: 0.109, z: 0.004 },
  { y: 0.045, rx: 0.150, rz: 0.103, z: 0.004 },
  { y: 0.100, rx: 0.143, rz: 0.097, z: 0.004 },
  { y: 0.170, rx: 0.151, rz: 0.104, z: 0.008 },
  { y: 0.250, rx: 0.168, rz: 0.116, z: 0.012 },
  { y: 0.325, rx: 0.186, rz: 0.120, z: 0.010 },
  { y: 0.375, rx: 0.198, rz: 0.112, z: 0.002 },
  { y: 0.408, rx: 0.200, rz: 0.104, z: -0.002 },
  { y: 0.438, rx: 0.166, rz: 0.090, z: -0.004 },
  { y: 0.462, rx: 0.108, rz: 0.080, z: -0.005 },
  { y: 0.478, rx: 0.066, rz: 0.064, z: -0.006 },
  { y: 0.490, rx: 0.056, rz: 0.056, z: -0.006 },
];

export function createAvatar() {
  const root = new T.Group(); root.name = 'avatar';
  const model = new T.Group(); root.add(model);
  // 그림자 블롭
  const shadow = new T.Mesh(new T.CircleGeometry(0.44, 24), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.025; root.add(shadow);

  /* ---------- 재질 ---------- */
  const skinBump = skinBumpTex();
  const hs = hairSet('hair');
  const mats = {
    skin: new T.MeshStandardMaterial({ color: SKIN.m, roughness: 0.58, metalness: 0.0, bumpMap: skinBump, bumpScale: 0.0012 }),
    skinDark: new T.MeshStandardMaterial({ color: 0xb98461, roughness: 0.62, metalness: 0.0 }),
    hair: new T.MeshStandardMaterial({ color: 0x4a2f20, roughness: 0.46, metalness: 0.06, map: hs.map, bumpMap: hs.bump, bumpScale: 0.006 }),
    jacket: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.02 }),
    jacketDark: new T.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.80, metalness: 0.02, side: T.DoubleSide }),
    sleeveTop: new T.MeshStandardMaterial({ color: 0x3fc0b6, roughness: 0.76, metalness: 0.02 }),
    trim: new T.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.86, metalness: 0.01 }),
    lapel: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.03, side: T.DoubleSide }),
    shirt: new T.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.80, side: T.DoubleSide }),
    tie: new T.MeshStandardMaterial({ color: 0x4a1f2e, roughness: 0.52, metalness: 0.04, side: T.DoubleSide }),
    pants: new T.MeshStandardMaterial({ color: 0x23262c, roughness: 0.86 }),
    shoe: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0.04 }),
    sole: new T.MeshStandardMaterial({ color: 0xf0f0ea, roughness: 0.68 }),
    detail: new T.MeshStandardMaterial({ color: 0x15171b, roughness: 0.58 }),
    accent: new T.MeshStandardMaterial({ color: 0xff7aa2, roughness: 0.45, emissive: 0x000000, emissiveIntensity: 0 }),
    metal: new T.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.32, metalness: 0.85 }),
    eyeWhite: new T.MeshStandardMaterial({ color: 0xf6f5f1, roughness: 0.28 }),
    iris: new T.MeshStandardMaterial({ color: 0x3a2718, roughness: 0.22 }),
    pupil: new T.MeshStandardMaterial({ color: 0x0c0a09, roughness: 0.2 }),
    lip: new T.MeshStandardMaterial({ color: 0xb0605a, roughness: 0.55 }),
    lipDark: new T.MeshStandardMaterial({ color: 0x7c403c, roughness: 0.6 }),
    // 소매 전용 재질 — 팔꿈치를 넘어 그라데이션이 이어지도록 상·하완이 텍스처의 위/아래 절반을 나눠 쓴다
    armUpper: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76, metalness: 0.02, side: T.DoubleSide }),
    armLower: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76, metalness: 0.02, side: T.DoubleSide }),
    delt: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76, metalness: 0.02 }),
  };

  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const S = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1, ws = 20, hs2 = 16) => {
    const m = new T.Mesh(new T.SphereGeometry(r, ws, hs2), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m;
  };

  /* ---------- 골격 계층 ---------- */
  const hips = new T.Group(); hips.position.y = 0.98; model.add(hips);
  // 골반 (팬츠)
  const pelvis = add(hips, new T.SphereGeometry(1, 24, 18), mats.pants, 0, 0.012, 0);
  pelvis.scale.set(0.162, 0.118, 0.112);
  const pelvisLow = add(hips, new T.SphereGeometry(1, 18, 14), mats.pants, 0, -0.032, 0);
  pelvisLow.scale.set(0.124, 0.062, 0.094);
  // 허리 밴드 (벨트 대신 바지 허리선)
  const belt = new T.Mesh(new T.CylinderGeometry(0.155, 0.158, 0.040, 24, 1, true), mats.pants);
  belt.position.y = 0.070; belt.scale.z = 0.68; hips.add(belt);
  const buckle = add(hips, new T.BoxGeometry(0.036, 0.030, 0.012), mats.metal, 0, 0.070, 0.108);

  const spine = new T.Group(); spine.position.y = 0.070; hips.add(spine); // 월드 1.05
  // 몸통 (재킷·상의) — 연속 로프트
  const torso = new T.Mesh(loftGeo(TORSO, 36), mats.jacket); spine.add(torso);

  // 가슴 옷 디테일 부품
  const clothParts = {};
  const mkStrip = (key, ys, xFn, off, mat, cols = 4) => { const m = new T.Mesh(frontStrip(TORSO, ys, xFn, off, cols), mat); m.visible = false; spine.add(m); clothParts[key] = m; return m; };
  // 지퍼 (자켓)
  mkStrip('zipper', linspace(0.000, 0.385, 10), () => [-0.007, 0.007], 0.0045, mats.metal, 1);
  const zipperPull = add(spine, new T.BoxGeometry(0.016, 0.040, 0.010), mats.metal, 0, 0.392, torsoZ(TORSO, 0, 0.392) + 0.012); zipperPull.visible = false;
  // 포켓 플랩
  const pocketYs = linspace(0.040, 0.100, 3);
  mkStrip('pocketL', pocketYs, () => [-0.118, -0.055], 0.004, mats.jacketDark, 2);
  mkStrip('pocketR', pocketYs, () => [0.055, 0.118], 0.004, mats.jacketDark, 2);
  // 셔츠 V + 타이 + 라펠 + 칼라 (수트)
  const shirtV = mkStrip('shirtV', linspace(0.030, 0.392, 8), (y) => { const h = 0.008 + 0.056 * clamp((y - 0.03) / 0.36, 0, 1); return [-h, h]; }, 0.005, mats.shirt, 4);
  const tie = mkStrip('tie', linspace(0.060, 0.372, 6), (y) => { const h = 0.006 + 0.014 * clamp((y - 0.06) / 0.31, 0, 1); return [-h, h]; }, 0.011, mats.tie, 1);
  const tieKnot = add(spine, new T.BoxGeometry(0.040, 0.038, 0.020), mats.tie, 0, 0.384, torsoZ(TORSO, 0, 0.384) + 0.014); tieKnot.visible = false;
  const lapelYs = linspace(0.150, 0.405, 6);
  const lapelL = mkStrip('lapelL', lapelYs, (y) => { const w = 0.008 + 0.064 * clamp((y - 0.15) / 0.255, 0, 1); return [-0.012 - w, -0.010]; }, 0.009, mats.lapel, 2);
  const lapelR = mkStrip('lapelR', lapelYs, (y) => { const w = 0.008 + 0.064 * clamp((y - 0.15) / 0.255, 0, 1); return [0.010, 0.012 + w]; }, 0.009, mats.lapel, 2);
  const collarL = add(spine, new T.BoxGeometry(0.024, 0.046, 0.008), mats.shirt, -0.032, 0.388, torsoZ(TORSO, -0.032, 0.388) + 0.011); collarL.rotation.set(0, 0.35, 0.46); collarL.visible = false;
  const collarR = add(spine, new T.BoxGeometry(0.024, 0.046, 0.008), mats.shirt, 0.032, 0.388, torsoZ(TORSO, 0.032, 0.388) + 0.011); collarR.rotation.set(0, -0.35, -0.46); collarR.visible = false;
  const btnGeo = new T.SphereGeometry(0.009, 10, 8);
  const btn1 = add(spine, btnGeo, mats.metal, 0, 0.105, torsoZ(TORSO, 0, 0.105) + 0.010); btn1.visible = false;
  const btn2 = add(spine, btnGeo, mats.metal, 0, 0.020, torsoZ(TORSO, 0, 0.020) + 0.012); btn2.visible = false;
  // 후드 (뒤 고리 + 넥롤 + 캥거루 포켓 + 끈)
  const hoodRoll = new T.Mesh(new T.TorusGeometry(0.070, 0.028, 10, 22, Math.PI * 1.25), mats.jacket);
  hoodRoll.geometry.rotateX(Math.PI / 2); hoodRoll.geometry.rotateY(Math.PI);
  hoodRoll.position.set(0, 0.430, -0.008); hoodRoll.visible = false; spine.add(hoodRoll);
  const hoodSecs = [
    { y: 0.305, rx: 0.022, rz: 0.014, z: -0.112 },
    { y: 0.335, rx: 0.058, rz: 0.028, z: -0.114 },
    { y: 0.375, rx: 0.092, rz: 0.038, z: -0.112 },
    { y: 0.415, rx: 0.104, rz: 0.042, z: -0.100 },
    { y: 0.440, rx: 0.092, rz: 0.040, z: -0.082 },
  ];
  const hoodPouch = new T.Mesh(loftGeo(hoodSecs, 22), mats.jacketDark); hoodPouch.visible = false; spine.add(hoodPouch);
  const hoodPouch2 = S(1, mats.jacket, 0, 0.405, -0.086, 0.088, 0.052, 0.030, 20, 12); hoodPouch2.visible = false; spine.add(hoodPouch2);
  const kangaroo = mkStrip('kangaroo', linspace(0.020, 0.165, 5), (y) => { const h = 0.104 - (y - 0.02) * 0.30; return [-h, h]; }, 0.005, mats.jacketDark, 6);
  const cordL = add(spine, new T.CylinderGeometry(0.006, 0.006, 0.150, 6), mats.shirt, -0.030, 0.335, torsoZ(TORSO, -0.030, 0.335) + 0.010); cordL.rotation.z = 0.06; cordL.visible = false;
  const cordR = add(spine, new T.CylinderGeometry(0.006, 0.006, 0.150, 6), mats.shirt, 0.030, 0.335, torsoZ(TORSO, 0.030, 0.335) + 0.010); cordR.rotation.z = -0.06; cordR.visible = false;
  // 스탠드 칼라 (자켓·봄버) — 목 둘레 밴드
  const collarSecs = [
    { y: 0.392, rx: 0.102, rz: 0.090, z: -0.002 },
    { y: 0.424, rx: 0.082, rz: 0.080, z: -0.004 },
    { y: 0.450, rx: 0.070, rz: 0.068, z: -0.005 },
    { y: 0.462, rx: 0.066, rz: 0.064, z: -0.005 },
  ];
  const collar = new T.Mesh(loftGeo(collarSecs, 24), mats.trim); collar.visible = false; spine.add(collar);
  // 밑단 시보리 밴드
  const hemSecs = [
    { y: -0.080, rx: 0.126, rz: 0.090, z: 0.003 },
    { y: -0.045, rx: 0.164, rz: 0.113, z: 0.003 },
    { y: -0.010, rx: 0.168, rz: 0.116, z: 0.004 },
    { y: 0.008, rx: 0.164, rz: 0.114, z: 0.004 },
  ];
  const hemBand = new T.Mesh(loftGeo(hemSecs, 28), mats.trim); hemBand.visible = false; spine.add(hemBand);
  // 속 상의 (봄버 안쪽)
  const innerTop = mkStrip('innerTop', linspace(0.355, 0.470, 4), (y) => { const h = 0.004 + 0.032 * clamp((y - 0.355) / 0.115, 0, 1); return [-h, h]; }, 0.004, mats.shirt, 3);

  /* ---------- 목 · 머리 ---------- */
  const chest = new T.Group(); chest.position.y = 0.300; spine.add(chest); // 월드 1.35
  // 목 (아래 넓은 승모근 → 위 가는 목)
  const neckGeo = limbGeo(0.160, 0.048, 0.066, 0.004, 0.4, 18);
  const neck = add(chest, neckGeo, mats.skin, 0, 0.245, -0.004); // 위 0.245(1.595) → 아래 0.095(1.445)
  neck.scale.set(1, 1, 1.03);

  const head = new T.Group(); head.position.set(0, 0.238, 0.008); chest.add(head); // 피벗 월드 1.588
  const SK = new T.Group(); SK.position.set(0, 0.062, 0.004); head.add(SK); // 두상 중심 월드 1.650

  // 두상 (변형 구체: 하관 테이퍼·광대·뒤통수·턱)
  const HD = { rx: 0.074, ry: 0.107, rz: 0.094 };
  const skullGeo = new T.SphereGeometry(1, 40, 30);
  {
    const p = skullGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (y < 0) {
        const t = -y;
        x *= 1 - 0.30 * Math.pow(t, 1.5) - 0.10 * Math.pow(t, 4);
        z *= 1 - 0.10 * Math.pow(t, 1.4);
      } else {
        x *= 1 - 0.05 * y * y; z *= 1 - 0.06 * y * y;
      }
      if (y < -0.02 && y > -0.62 && z > 0) {
        const c = Math.sin(clamp((-y - 0.02) / 0.6, 0, 1) * Math.PI);
        x *= 1 + 0.07 * c * Math.min(1, z * 3);
        z *= 1 + 0.04 * c;
      }
      if (z < -0.1) z *= 1 + 0.075 * (-z);
      if (z > 0.55) z = 0.55 + (z - 0.55) * 0.94;
      if (y < -0.5 && z > 0) z += 0.10 * (-y - 0.5) * z;
      p.setXYZ(i, x * HD.rx, y * HD.ry, z * HD.rz);
    }
    skullGeo.computeVertexNormals();
  }
  const skull = new T.Mesh(skullGeo, mats.skin); SK.add(skull);
  // 턱·볼·광대 보조 볼륨 (이음새 없이 곡면 보강)
  SK.add(S(0.038, mats.skin, 0, -0.060, 0.030, 1.10, 0.86, 1.00, 20, 14));   // 하관 (은은하게)
  // (턱끝은 하관 볼륨과 스컬 변형이 만든다)
  for (const s of [-1, 1]) {
    SK.add(S(0.020, mats.skin, s * 0.036, -0.024, 0.052, 1.0, 0.95, 0.78, 16, 12)); // 볼·광대 (은은하게)
    // 귀
    const ear = S(0.017, mats.skin, s * 0.0735, -0.004, -0.006, 0.32, 1.18, 0.80, 14, 10);
    ear.rotation.y = s * 0.16; ear.rotation.z = -s * 0.06; SK.add(ear);
    const earIn = S(0.0085, mats.skinDark, s * 0.0755, -0.004, -0.002, 0.32, 0.98, 0.62, 10, 8);
    earIn.rotation.y = s * 0.16; SK.add(earIn);
  }
  // 눈썹 융기
  for (const s of [-1, 1]) SK.add(S(0.024, mats.skin, s * 0.028, 0.036, 0.076, 1.15, 0.50, 0.52, 14, 10));
  // 코 (콧대 + 콧방울 + 콧등)
  const noseBridge = new T.Mesh(new T.CapsuleGeometry(0.0090, 0.038, 4, 10), mats.skin);
  noseBridge.position.set(0, 0.012, 0.090); noseBridge.rotation.x = -0.40; SK.add(noseBridge);
  SK.add(S(0.0125, mats.skin, 0, -0.015, 0.103, 1.05, 0.92, 1.05, 14, 10)); // 코끝
  for (const s of [-1, 1]) SK.add(S(0.0095, mats.skin, s * 0.0115, -0.018, 0.095, 1.0, 0.92, 1.0, 12, 8));
  SK.add(S(0.016, mats.skin, 0, -0.030, 0.083, 1.30, 0.50, 0.50, 12, 8)); // 인중 부위

  // 눈 (흰자·홍채·동공·윗꺼풀·눈썹)
  for (const s of [-1, 1]) {
    SK.add(S(0.0150, mats.eyeWhite, s * 0.029, 0.010, 0.0740, 1.26, 0.74, 0.60, 16, 10));
    SK.add(S(0.0078, mats.iris, s * 0.029, 0.010, 0.0812, 1.0, 1.0, 0.46, 14, 10));
    SK.add(S(0.0036, mats.pupil, s * 0.029, 0.010, 0.0846, 1.0, 1.0, 0.5, 10, 8));
    // 윗꺼풀 (눈을 살짝 덮음)
    SK.add(S(0.0158, mats.skin, s * 0.029, 0.0178, 0.0735, 1.28, 0.52, 0.62, 14, 10));
    // 아랫꺼풀
    SK.add(S(0.0140, mats.skin, s * 0.029, 0.0022, 0.0740, 1.22, 0.32, 0.54, 12, 8));
    // 눈썹 (두 갈래로 꺽인 자연스러운 눈썹)
    const b1 = add(SK, new T.BoxGeometry(0.026, 0.0046, 0.008), mats.hair, s * 0.019, 0.0305, 0.0820); b1.rotation.set(0, -s * 0.28, -s * 0.04);
    const b2 = add(SK, new T.BoxGeometry(0.020, 0.0042, 0.008), mats.hair, s * 0.042, 0.0292, 0.0772); b2.rotation.set(0, -s * 0.50, -s * 0.04);
  }
  // 입술 (윗입술·아랫입술·입술 사이)
  SK.add(S(0.0078, mats.lip, 0, -0.0435, 0.0755, 1.95, 0.52, 0.62, 14, 8));
  SK.add(S(0.0082, mats.lip, 0, -0.0505, 0.0735, 1.65, 0.60, 0.62, 14, 8));
  SK.add(S(0.0052, mats.lipDark, 0, -0.0472, 0.0778, 2.30, 0.20, 0.42, 10, 6));
  SK.add(S(0.014, mats.skin, 0, -0.032, 0.078, 1.40, 0.50, 0.50, 12, 8));

  /* ---------- 머리카락 ---------- */
  const hairShort = new T.Group(); SK.add(hairShort);
  const hairLong = new T.Group(); SK.add(hairLong);
  const hairMat = mats.hair;

  // ① 짧은 머리 (남성 3종) — 뒤통수·정수리·옆머리·앞머리 레이어 볼륨
  {
    hairShort.add(S(1, hairMat, 0, 0.022, -0.028, 0.080, 0.098, 0.090, 28, 20)); // 뒤통수 베이스
    hairShort.add(S(1, hairMat, 0, -0.048, -0.048, 0.064, 0.054, 0.050, 20, 14)); // 목덜미 (뒤통수와 이어짐)
    hairShort.add(S(1, hairMat, 0, 0.086, -0.012, 0.076, 0.042, 0.084, 24, 16)); // 정수리 탑
    for (const s of [-1, 1]) {
      hairShort.add(S(1, hairMat, s * 0.066, 0.020, -0.020, 0.024, 0.052, 0.062, 18, 12)); // 측두·옆머리
      hairShort.add(S(1, hairMat, s * 0.070, -0.018, 0.018, 0.010, 0.024, 0.016, 12, 8)); // 구레나룻
    }
    // 앞머리·가르마 스웹 (납작하게 붙는 잠금들 — 이마 라인을 자연스럽게)
    for (let k = 0; k < 7; k++) {
      const f = k - 3, jit = ((k * 37) % 5) / 5 - 0.5;
      const lock = new T.Mesh(new T.CapsuleGeometry(0.0105, 0.040 + jit * 0.010, 4, 8), hairMat);
      lock.position.set(f * 0.0195, 0.087 - Math.abs(f) * 0.0035 + jit * 0.003, 0.045 - Math.abs(f) * 0.0068);
      lock.rotation.set(0.72 + Math.abs(f) * 0.04, 0, -f * 0.24 + 0.10 + jit * 0.1);
      lock.scale.set(1.42, 1, 0.52);
      hairShort.add(lock);
    }
    // 정수리 볼륨 잠금 (뒤로 넘기는 머리 — 낮게 깔아 캡과 융합)
    for (let k = 0; k < 3; k++) {
      const f = k - 1;
      const lock = new T.Mesh(new T.CapsuleGeometry(0.014, 0.058, 4, 8), hairMat);
      lock.position.set(f * 0.030, 0.098 - Math.abs(f) * 0.003, -0.020 - Math.abs(f) * 0.003);
      lock.rotation.set(1.28, 0, -f * 0.14);
      lock.scale.set(1.36, 1, 0.52);
      hairShort.add(lock);
    }
  }

  // ② 긴 머리 (여성 캐주얼) — 어깨~등까지 흐르는 롱헤어
  {
    hairLong.add(S(1, hairMat, 0, 0.022, -0.028, 0.082, 0.099, 0.092, 28, 20)); // 뒤통수
    hairLong.add(S(1, hairMat, 0, 0.087, -0.012, 0.077, 0.043, 0.085, 24, 16)); // 정수리
    for (const s of [-1, 1]) hairLong.add(S(1, hairMat, s * 0.067, 0.020, -0.018, 0.024, 0.052, 0.062, 18, 12));
    // 뒤로 흐르는 롱헤어 로프트 (SK 로컬: 0.07 → -0.54, 등 뒤로 흐름)
    const longSecs = [
      { y: -0.540, rx: 0.036, rz: 0.018, z: -0.128 },
      { y: -0.510, rx: 0.086, rz: 0.030, z: -0.126 },
      { y: -0.420, rx: 0.112, rz: 0.038, z: -0.122 },
      { y: -0.290, rx: 0.118, rz: 0.042, z: -0.116 },
      { y: -0.160, rx: 0.112, rz: 0.048, z: -0.100 },
      { y: -0.050, rx: 0.100, rz: 0.052, z: -0.072 },
      { y: 0.020, rx: 0.090, rz: 0.060, z: -0.046 },
      { y: 0.070, rx: 0.064, rz: 0.052, z: -0.022 },
    ];
    hairLong.add(new T.Mesh(loftGeo(longSecs, 24), hairMat));
    // 옆머리 (턱선까지 자연스럽게 감싸는 잠금)
    for (const s of [-1, 1]) {
      const side1 = new T.Mesh(new T.CapsuleGeometry(0.021, 0.075, 5, 10), hairMat);
      side1.position.set(s * 0.072, -0.065, 0.012); side1.rotation.set(0.05, 0, -s * 0.05); side1.scale.set(0.90, 1, 1.15); hairLong.add(side1);
      const side2 = new T.Mesh(new T.CapsuleGeometry(0.015, 0.070, 5, 10), hairMat);
      side2.position.set(s * 0.077, -0.020, 0.010); side2.rotation.set(0.04, 0, -s * 0.04); side2.scale.set(0.85, 1, 1.05); hairLong.add(side2);
    }
    // 시스루 앞머리
    for (let k = 0; k < 7; k++) {
      const f = k - 3, jit = ((k * 41) % 5) / 5 - 0.5;
      const lock = new T.Mesh(new T.CapsuleGeometry(0.0100, 0.042 + jit * 0.010, 4, 8), hairMat);
      lock.position.set(f * 0.019, 0.085 - Math.abs(f) * 0.0035 + jit * 0.003, 0.047 - Math.abs(f) * 0.0068);
      lock.rotation.set(0.72, 0, -f * 0.22 + 0.14 + jit * 0.1);
      lock.scale.set(1.42, 1, 0.52);
      hairLong.add(lock);
    }
  }

  /* ---------- 팔 ---------- */
  function makeArm(side) {
    const shoulder = new T.Group();
    shoulder.position.set(side * 0.180, 0.085, 0.0); chest.add(shoulder); // 월드 y 1.435
    // 어깨 델토이드 (몸통 안쪽으로 깊이 겹쳐 이어짐)
    const delt = S(1, mats.delt, side * -0.032, -0.028, 0.0, 0.060, 0.056, 0.064, 22, 16); shoulder.add(delt);
    // 위팔 (어깨→팔꿈치 0.28) — 팔꿈치 반지름을 아래팔과 같게 해 단차 제거
    const upperArm = new T.Mesh(limbGeo(0.28, 0.062, 0.050, 0.003, 0.45, 16), mats.armUpper);
    upperArm.position.set(side * -0.010, 0.004, 0); shoulder.add(upperArm);
    const elbow = new T.Group(); elbow.position.set(side * -0.008, -0.280, 0); shoulder.add(elbow);
    // 아래팔 (팔꿈치→손목 0.25) — 팔꿈치 겹침 캡으로 각진 틈 제거
    const forearm = new T.Mesh(limbGeo(0.252, 0.050, 0.035, 0.004, 0.30, 16), mats.armLower);
    forearm.position.y = 0; elbow.add(forearm);
    // 소매 커프스 (시보리/소매 끝)
    const cuff = new T.Mesh(new T.CylinderGeometry(0.0365, 0.0385, 0.048, 16, 1, true), mats.trim);
    cuff.position.y = -0.235; elbow.add(cuff);
    const wrist = new T.Group(); wrist.position.y = -0.255; elbow.add(wrist);
    // 손 (둥근 손등 + 손가락 4 + 엄지)
    wrist.add(S(1, mats.skin, 0, -0.045, 0, 0.022, 0.052, 0.046, 16, 12));             // 손바닥·손등
    wrist.add(S(1, mats.skin, 0, -0.008, 0, 0.021, 0.022, 0.036, 12, 8));               // 손목 관절
    const fz = [0.031, 0.011, -0.010, -0.029], fl = [0.058, 0.068, 0.063, 0.050];
    for (let k = 0; k < 4; k++) {
      const fg = new T.Mesh(new T.CapsuleGeometry(0.0082, fl[k], 4, 8), mats.skin);
      fg.position.set(side * -0.002, -0.088 - fl[k] * 0.5, fz[k]);
      fg.rotation.z = -side * 0.10; fg.rotation.x = 0.06 + k * 0.02;
      wrist.add(fg);
    }
    const thumb = new T.Mesh(new T.CapsuleGeometry(0.0100, 0.036, 4, 8), mats.skin);
    thumb.position.set(side * -0.006, -0.050, 0.046); thumb.rotation.set(-0.75, 0, -side * 0.35); wrist.add(thumb);
    return { shoulder, elbow, wrist, cuff, delt };
  }
  const armL = makeArm(-1), armR = makeArm(1);

  /* ---------- 다리 ---------- */
  function makeLeg(side) {
    const hip = new T.Group(); hip.position.set(side * 0.084, -0.040, 0); hips.add(hip); // 월드 0.94
    // 허벅지 (0.42)
    const thigh = new T.Mesh(limbGeo(0.450, 0.094, 0.072, 0.002, 0.52, 18), mats.pants);
    thigh.position.set(0, 0.020, 0); hip.add(thigh);
    const knee = new T.Group(); knee.position.y = -0.42; hip.add(knee); // 월드 0.52
    // 정강이 (0.41) — 무릎 겹침 캡을 허벅지보다 살짝 크게 해 틈·각짐 제거 (밑단까지 완만한 일자 통)
    const shin = new T.Mesh(limbGeo(0.41, 0.076, 0.050, 0.004, 0.30, 18), mats.pants);
    shin.position.y = 0; knee.add(shin);
    // 바지 밑단 (발목 덮는 자연스러운 통)
    const pantCuff = new T.Mesh(new T.CylinderGeometry(0.061, 0.064, 0.062, 18, 1, true), mats.pants);
    pantCuff.position.y = -0.382; knee.add(pantCuff);
    const ankle = new T.Group(); ankle.position.y = -0.41; knee.add(ankle); // 월드 0.11
    // ----- 신발 (밑창·중창·갑피·토캡·힐카운터·설포·끈·액센트) -----
    const shoe = new T.Group(); shoe.scale.set(1.08, 1.06, 1.08); ankle.add(shoe);
    const soleGeo = new T.CapsuleGeometry(0.046, 0.150, 4, 12); soleGeo.rotateX(Math.PI / 2); soleGeo.scale(1.08, 0.36, 1.02);
    const sole = add(shoe, soleGeo, mats.sole, 0, -0.092, 0.050);
    const midGeo = new T.CapsuleGeometry(0.0445, 0.150, 4, 12); midGeo.rotateX(Math.PI / 2); midGeo.scale(1.09, 0.22, 1.02);
    const midsole = add(shoe, midGeo, mats.accent, 0, -0.073, 0.050);
    const upGeo = new T.CapsuleGeometry(0.043, 0.122, 4, 14); upGeo.rotateX(Math.PI / 2); upGeo.scale(1.0, 0.94, 1.0);
    const upper = add(shoe, upGeo, mats.shoe, 0, -0.045, 0.046);
    shoe.add(S(0.044, mats.shoe, 0, -0.056, 0.146, 1.0, 0.66, 0.92, 14, 10)); // 토캡
    shoe.add(S(0.042, mats.shoe, 0, -0.038, -0.052, 0.96, 0.80, 0.62, 12, 8)); // 힐카운터
    const collarRing = new T.Mesh(new T.TorusGeometry(0.040, 0.0125, 7, 16), mats.trim);
    collarRing.geometry.rotateX(Math.PI / 2); collarRing.position.set(0, 0.006, -0.022); shoe.add(collarRing);
    const tongue = add(shoe, new T.BoxGeometry(0.048, 0.030, 0.048), mats.detail, 0, 0.006, 0.028); tongue.rotation.x = -0.35;
    const laces = new T.Group(); shoe.add(laces);
    for (let k = 0; k < 3; k++) {
      const lace = add(laces, new T.BoxGeometry(0.054, 0.007, 0.010), mats.shirt, 0, -0.006 - k * 0.011, 0.034 + k * 0.024);
      lace.rotation.x = 0.55;
    }
    // 액센트 스트라이프 (양 옆)
    const accL = add(shoe, new T.BoxGeometry(0.006, 0.020, 0.095), mats.accent, -0.043, -0.050, 0.048);
    const accR = add(shoe, new T.BoxGeometry(0.006, 0.020, 0.095), mats.accent, 0.043, -0.050, 0.048);
    return { hip, knee, ankle, shoe, thigh, shin, pantCuff, laces, tongue, midsole, accL, accR, collarRing, upper, sole };
  }
  const legL = makeLeg(-1), legR = makeLeg(1);

  /* ---------- 프리셋 적용 ---------- */
  let current = 'vice';
  const show = (m, v) => { if (m) m.visible = v; };

  // 소매용 분할 텍스처 (원본 Source 공유 — GPU 추가 메모리 거의 없음)
  function armMap(tex, kind) {
    if (!tex) return null;
    const k = '_arm_' + kind;
    if (!tex[k]) {
      const t = tex.clone(); t.needsUpdate = true;
      if (kind === 'up') { t.repeat.set(1, 0.40); t.offset.set(0, 0.42); }       // 위팔 = 그라데이션 상단
      else if (kind === 'lo') { t.repeat.set(1, 0.44); t.offset.set(0, 0.02); } // 아래팔 = 하단
      else { t.repeat.set(1, 0.16); t.offset.set(0, 0.68); }                     // 델토이드 = 어깨 부근 구간
      tex[k] = t;
    }
    return tex[k];
  }
  function applyArms(base) {
    for (const [m, kind] of [[mats.armUpper, 'up'], [mats.armLower, 'lo'], [mats.delt, 'delt']]) {
      m.color.setHex(0xffffff); m.roughness = base.roughness; m.metalness = base.metalness;
      m.bumpMap = fabricBumpTex(); m.bumpScale = 0.010; m.roughnessMap = fabricRoughTex();
      m.map = base.map ? armMap(base.map, kind) : null;
      m.needsUpdate = true;
    }
  }

  function applyCloth(set, mat, rough = 0.8, metal = 0.02) {
    mat.map = set.map; mat.bumpMap = fabricBumpTex(); mat.bumpScale = 0.010; mat.roughnessMap = fabricRoughTex(); mat.roughness = rough; mat.metalness = metal;
    mat.needsUpdate = true;
  }

  function setPreset(id) {
    const p = AVATAR_PRESETS.find((x) => x.id === id) || AVATAR_PRESETS[0];
    current = p.id;
    const female = p.style === 'f';
    // 체형
    model.scale.set(female ? 0.95 : 1, female ? 0.962 : 1, female ? 0.955 : 1);
    chest.scale.set(female ? 0.90 : 1, 1, female ? 0.94 : 1);
    hairShort.visible = !female; hairLong.visible = female;
    // 어깨 폭
    armL.shoulder.position.x = -0.180 * (female ? 0.88 : 1);
    armR.shoulder.position.x = 0.180 * (female ? 0.88 : 1);
    // 피부톤
    mats.skin.color.setHex(female ? SKIN.f : SKIN.m);
    mats.skinDark.color.setHex(female ? 0xc9977a : 0xb98461);

    // 공통 초기화
    for (const m of Object.values(clothParts)) m.visible = false;
    for (const m of [zipperPull, tieKnot, collarL, collarR, btn1, btn2, hoodRoll, hoodPouch, hoodPouch2, cordL, cordR, collar, hemBand]) m.visible = false;
    armL.cuff.visible = armR.cuff.visible = true;
    for (const L of [legL, legR]) { L.laces.visible = true; L.tongue.visible = true; L.pantCuff.visible = true; L.thigh.scale.set(1, 1, 1); L.shin.scale.set(1, 1, 1); }
    mats.detail.color.setHex(0x15171b); mats.accent.emissiveIntensity = 0;
    mats.trim.map = sharedKnitTex(); mats.trim.bumpMap = fabricBumpTex(); mats.trim.bumpScale = 0.008; mats.trim.roughnessMap = fabricRoughTex();
    mats.trim.color.setHex(0x2c3138); mats.trim.needsUpdate = true;
    mats.jacketDark.map = null; mats.jacketDark.color.setHex(0xdddddd);
    mats.lapel.map = null; mats.lapel.color.setHex(0xdddddd);
    mats.shirt.color.setHex(0xf2f0ea); mats.shirt.map = null;
    mats.shoe.roughness = 0.52; mats.shoe.metalness = 0.04;

    if (id === 'vice') {
      // ① 바이스 선셋 자켓 — 마이애미 선셋 그라데이션(위 청록 → 가운데 주황 → 아래 핑크)
      const j = fabricSet('vice-jacket', { stops: [[0, '#ff6f9c'], [0.30, '#ff9d6e'], [0.58, '#ffbe6b'], [0.80, '#3fc9b8'], [1, '#1f8fb0']], weave: 1.1, folds: 10, seed: 11 });
      applyCloth(j, mats.jacket, 0.76, 0.02);
      applyArms(mats.jacket);
      mats.jacket.color.setHex(0xffffff);
      mats.jacket.emissive = new T.Color(0xff88aa); mats.jacket.emissiveIntensity = 0.05;
      mats.trim.color.setHex(0x1d8a97);
      mats.jacketDark.map = j.map; mats.jacketDark.color.setHex(0xc4c4c4); mats.jacketDark.needsUpdate = true;
      applyCloth(fabricSet('vice-pants', { base: '#f0ece2', denim: true, seed: 14 }), mats.pants, 0.82, 0.01);
      mats.pants.color.setHex(0xffffff);
      mats.shoe.color.setHex(0xf4f3ef); mats.sole.color.setHex(0xfbfbf8); mats.accent.color.setHex(0xff7aa2);
      mats.shoe.map = null; mats.shoe.needsUpdate = true;
      mats.hair.color.setHex(0x6a4430);
      mats.detail.color.setHex(0xf4f1ea); mats.shirt.color.setHex(0xf6f4ef);
      show(clothParts.zipper, true); show(zipperPull, true); show(clothParts.pocketL, true); show(clothParts.pocketR, true);
      show(collar, true); show(hemBand, true);
    } else if (id === 'hood') {
      // ② 서울 스트리트 후드 — 차콜 플리스 + 네온 포인트
      applyCloth(fabricSet('hood-jacket', { base: '#3a414c', weave: 1.4, folds: 12, seed: 21 }), mats.jacket, 0.86, 0.01);
      applyArms(mats.jacket);
      mats.jacket.color.setHex(0xffffff); mats.jacket.emissiveIntensity = 0;
      mats.trim.color.setHex(0x282d36);
      mats.jacketDark.map = fabricSet('hood-jacket', {}).map; mats.jacketDark.color.setHex(0xd0d0d0); mats.jacketDark.needsUpdate = true;
      applyCloth(fabricSet('hood-pants', { base: '#4b515c', denim: true, seed: 24 }), mats.pants, 0.86, 0.01); mats.pants.color.setHex(0xffffff);
      mats.shoe.color.setHex(0x1e2126); mats.sole.color.setHex(0xf1f1ec); mats.accent.color.setHex(0x30e0a8);
      mats.accent.emissive.setHex(0x30e0a8); mats.accent.emissiveIntensity = 0.55;
      mats.hair.color.setHex(0x26282e);
      mats.detail.color.setHex(0x1a1d22); mats.shirt.color.setHex(0x30e0a8);
      show(hoodRoll, true); show(hoodPouch, true); show(hoodPouch2, true); show(clothParts.kangaroo, true);
      show(cordL, true); show(cordR, true); show(hemBand, true);
    } else if (id === 'suit') {
      // ③ 비즈니스 수트 — 네이비 헤링본 + 흰 셔츠 + 다크 타이
      applyCloth(fabricSet('suit-jacket', { base: '#1c2b48', herringbone: true, folds: 6, seed: 31 }), mats.jacket, 0.64, 0.04);
      applyArms(mats.jacket);
      mats.jacket.color.setHex(0xffffff); mats.jacket.emissiveIntensity = 0;
      const suitJ = fabricSet('suit-jacket', {});
      mats.lapel.map = suitJ.map; mats.lapel.color.setHex(0xd4d4d4); mats.lapel.needsUpdate = true;
      mats.jacketDark.map = suitJ.map; mats.jacketDark.color.setHex(0xc8c8c8); mats.jacketDark.needsUpdate = true;
      applyCloth(fabricSet('suit-pants', { base: '#182238', herringbone: true, seed: 34 }), mats.pants, 0.68, 0.03); mats.pants.color.setHex(0xffffff);
      mats.shoe.color.setHex(0x14151a); mats.sole.color.setHex(0x0b0b0d); mats.accent.color.setHex(0x0b0b0d);
      mats.shoe.roughness = 0.32; mats.shoe.metalness = 0.10;
      mats.hair.color.setHex(0x332620);
      mats.detail.color.setHex(0x1d1f26); mats.shirt.color.setHex(0xf7f6f2);
      mats.tie.color.setHex(0x4a1f2e);
      show(clothParts.shirtV, true); show(clothParts.tie, true); show(tieKnot, true);
      show(clothParts.lapelL, true); show(clothParts.lapelR, true); show(collarL, true); show(collarR, true);
      show(btn1, true); show(btn2, true);
      for (const L of [legL, legR]) { L.laces.visible = false; L.tongue.visible = false; }
    } else {
      // ④ 강남 스트릿 캐주얼 (여성) — 크림 봄버 + 와이드 팬츠 + 롱헤어
      applyCloth(fabricSet('casual-jacket', { base: '#efe6d2', weave: 0.8, folds: 9, seed: 41 }), mats.jacket, 0.52, 0.05);
      applyArms(mats.jacket);
      mats.jacket.color.setHex(0xffffff); mats.jacket.emissiveIntensity = 0;
      mats.trim.color.setHex(0xd6c9ae);
      mats.jacketDark.map = fabricSet('casual-jacket', {}).map; mats.jacketDark.color.setHex(0xdcdcdc); mats.jacketDark.needsUpdate = true;
      applyCloth(fabricSet('casual-pants', { base: '#1e2026', denim: true, seed: 44 }), mats.pants, 0.84, 0.01); mats.pants.color.setHex(0xffffff);
      mats.shoe.color.setHex(0xf4f2ec); mats.sole.color.setHex(0xfcfcfa); mats.accent.color.setHex(0xc9b08a);
      mats.hair.color.setHex(0x50321f);
      mats.detail.color.setHex(0x2b2d33); mats.shirt.color.setHex(0x1a1c20);
      show(clothParts.pocketL, true); show(clothParts.pocketR, true);
      show(collar, true); show(hemBand, true); show(clothParts.innerTop, true);
      // 와이드 팬츠: 허벅지·정강이·밑단을 통 넓게
      for (const L of [legL, legR]) { L.thigh.scale.set(1.13, 1, 1.12); L.shin.scale.set(1.16, 1, 1.14); L.pantCuff.scale.set(1.12, 1, 1.10); }
    }
    mats.sleeveTop.color.setHex(id === 'vice' ? 0x3fc4b8 : id === 'hood' ? 0x3a414c : id === 'suit' ? 0x1c2b48 : 0xefe6d2);
    mats.sleeveTop.roughness = id === 'suit' ? 0.64 : id === 'casual' ? 0.52 : 0.78;
    mats.sleeveTop.bumpMap = null; mats.sleeveTop.needsUpdate = true;
    mats.jacket.needsUpdate = true; mats.pants.needsUpdate = true; mats.shoe.needsUpdate = true;
    mats.skin.needsUpdate = true; mats.hair.needsUpdate = true;
    return p;
  }

  /* ---------- 애니메이션 ---------- */
  let t = 0, lean = 0, prevYaw = 0;

  function update(dt, m) {
    t += dt;
    const moving = !!m.moving, running = !!m.running, onGround = m.onGround !== false;
    const speedK = clamp((m.speed || 0) / 11, 0, 1.3);
    const phase = m.phase || 0;
    const airborne = !onGround;
    let thighAmp = 0, armAmp = 0, kneeAmp = 0, bob = 0;

    if (airborne) {
      const up = clamp((m.vy || 0) / 12, -1, 1);
      legL.hip.rotation.x = -0.42 - up * 0.12; legR.hip.rotation.x = -0.12 + up * 0.2;
      legL.knee.rotation.x = 0.9; legR.knee.rotation.x = 0.45;
      legL.hip.rotation.z = 0; legR.hip.rotation.z = 0;
      armL.shoulder.rotation.x = -0.7 - up * 0.3; armR.shoulder.rotation.x = -0.7 - up * 0.3;
      armL.shoulder.rotation.z = -0.45; armR.shoulder.rotation.z = 0.45;
      armL.elbow.rotation.x = -0.55; armR.elbow.rotation.x = -0.55;
      hips.position.y = 0.98;
      spine.rotation.x = 0.08; spine.rotation.z = 0; spine.rotation.y = 0;
      chest.rotation.y = 0; hips.rotation.y = 0; hips.rotation.z = 0;
      head.rotation.x = -0.06; head.rotation.y = 0; head.rotation.z = 0;
    } else if (moving) {
      const run = running || speedK > 0.75;
      thighAmp = run ? 0.95 : 0.55;
      kneeAmp = run ? 1.45 : 0.75;
      armAmp = run ? 0.95 : 0.48;
      bob = run ? 0.055 : 0.03;
      const sp = Math.sin(phase), cp = Math.cos(phase);
      legL.hip.rotation.x = -sp * thighAmp; legL.hip.rotation.z = 0;
      legR.hip.rotation.x = sp * thighAmp; legR.hip.rotation.z = 0;
      legL.knee.rotation.x = Math.max(0, Math.sin(phase + 1.0)) * kneeAmp + (run ? 0.12 : 0.04);
      legR.knee.rotation.x = Math.max(0, Math.sin(phase + Math.PI + 1.0)) * kneeAmp + (run ? 0.12 : 0.04);
      legL.ankle.rotation.x = Math.sin(phase + 0.5) * 0.22 - 0.05;
      legR.ankle.rotation.x = -Math.sin(phase + 0.5) * 0.22 - 0.05;
      armL.shoulder.rotation.x = sp * armAmp; armR.shoulder.rotation.x = -sp * armAmp;
      armL.shoulder.rotation.z = -0.075 - (run ? 0.05 : 0); armR.shoulder.rotation.z = 0.075 + (run ? 0.05 : 0);
      armL.elbow.rotation.x = -(run ? 0.9 : 0.35) - Math.max(0, sp) * (run ? 0.5 : 0.15);
      armR.elbow.rotation.x = -(run ? 0.9 : 0.35) - Math.max(0, -sp) * (run ? 0.5 : 0.15);
      hips.position.y = 0.98 + Math.abs(Math.sin(phase)) * bob - 0.01;
      hips.rotation.y = sp * (run ? 0.12 : 0.07); hips.rotation.z = cp * 0.035;
      spine.rotation.x = run ? 0.16 : 0.045; spine.rotation.y = -sp * (run ? 0.12 : 0.06); spine.rotation.z = 0;
      chest.rotation.y = sp * 0.05;
      head.rotation.x = run ? -0.1 : -0.02; head.rotation.y = -sp * 0.03; head.rotation.z = 0;
    } else {
      const br = Math.sin(t * 1.7) * 0.5 + 0.5, sway = Math.sin(t * 0.7) * 0.5 + 0.5;
      legL.hip.rotation.x = 0.02; legR.hip.rotation.x = -0.03;
      legL.hip.rotation.z = 0.015; legR.hip.rotation.z = -0.015;
      legL.knee.rotation.x = 0.06 + Math.sin(t * 0.8) * 0.012; legR.knee.rotation.x = 0.08;
      legL.ankle.rotation.x = 0; legR.ankle.rotation.x = 0;
      armL.shoulder.rotation.x = 0.06 + Math.sin(t * 1.1) * 0.025; armR.shoulder.rotation.x = -0.02 + Math.sin(t * 1.1 + 0.7) * 0.025;
      armL.shoulder.rotation.z = -0.075 - br * 0.010; armR.shoulder.rotation.z = 0.075 + br * 0.010;
      armL.elbow.rotation.x = -0.24 - Math.sin(t * 1.4) * 0.03; armR.elbow.rotation.x = -0.2 - Math.sin(t * 1.4 + 0.5) * 0.03;
      hips.position.y = 0.98 + Math.sin(t * 1.7) * 0.006;
      hips.rotation.y = Math.sin(t * 0.55) * 0.04; hips.rotation.z = (sway - 0.5) * 0.022;
      spine.rotation.x = 0.02 + Math.sin(t * 1.7) * 0.012; spine.rotation.y = 0; spine.rotation.z = 0;
      chest.rotation.y = Math.sin(t * 0.8 + 1.0) * 0.03;
      head.rotation.x = Math.sin(t * 0.9) * 0.03 - 0.02;
      head.rotation.y = Math.sin(t * 0.45) * 0.20; head.rotation.z = Math.sin(t * 0.6) * 0.025;
    }
    // 방향 전환 기울기
    const yaw = m.facingYaw ?? prevYaw;
    const dy = ((yaw - prevYaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
    prevYaw = yaw;
    const targetLean = clamp(-dy / Math.max(dt, 0.001) * 0.06, -0.20, 0.20) * (moving ? 1 : 0.4);
    lean += (targetLean - lean) * Math.min(1, dt * 8);
    model.rotation.z = lean;
    shadow.material.opacity = airborne ? 0.2 : 0.32;
  }

  setPreset('vice');
  return {
    group: root, model, setPreset, update,
    get preset() { return current; },
    presets: AVATAR_PRESETS,
    mats,
    parts: { hips, spine, chest, head, armL, armR, legL, legR },
  };
}

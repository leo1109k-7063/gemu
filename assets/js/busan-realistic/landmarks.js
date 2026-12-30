// 🏙️ 부산 랜드마크 10종 고유 3D 모델 (실제 사진·로드뷰 대조 기반)
// ① 광안대교(roads.js 복층 현수교) ② 엘시티 3동 ③ 마린시티(두산위브더제니스+해운대 아이파크)
// ④ 영화의전당(빅루프+더블콘) ⑤ 누리마루 APEC하우스 ⑥ 부산타워 ⑦ 부산항대교(roads.js 사장교)
// ⑧ 부산역(아치형 유리 역사) ⑨ 황령산 송신탑 ⑩ 감천문화마을 계단식 주택군 + 부산항 크레인
import * as T from '../landing/vendor/three.module.min.js';
import { landmarks, terrainHeight, hash2, clamp, WATER_Y } from './map.js?v=20261230busan1';
import { glowTexture, roofTexture } from '../seoul-realistic/textures.js?v=20261224npc1';

const PI = Math.PI;
const deg = (d) => d * PI / 180;

function M(color, o = {}) {
  return new T.MeshStandardMaterial({
    color, roughness: o.rough ?? 0.82, metalness: o.metal ?? 0.05,
    emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 0,
    transparent: !!o.transparent, opacity: o.opacity ?? 1,
    side: o.side ?? T.FrontSide, map: o.map ?? null,
  });
}
function bx(parent, sx, sy, sz, x, y, z, m, ry = 0) {
  const mesh = new T.Mesh(new T.BoxGeometry(sx, sy, sz), m);
  mesh.position.set(x, y, z); mesh.rotation.y = ry; parent.add(mesh); return mesh;
}
function cy(parent, rt, rb, h, x, y, z, m, seg = 18, open = false) {
  const mesh = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg, 1, open), m);
  mesh.position.set(x, y, z); parent.add(mesh); return mesh;
}
function quad(parent, w, h, x, y, z, m, ry = 0, rx = 0) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), m);
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, 0); parent.add(mesh); return mesh;
}

// 커튼월 유리 타워 텍스처 (하늘색/청록 계열 + 야간 창문 점등)
function glassTowerTex(seed = 1, tone = 'blue') {
  const W = 256, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const e = document.createElement('canvas'); e.width = W; e.height = H;
  const ex = e.getContext('2d');
  const pal = tone === 'teal' ? ['#9fc6d8', '#5f93ad', '#3f6e89', '#274c66'] : ['#b9d3e8', '#6f9dc4', '#3f6d99', '#24476b'];
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, pal[0]); g.addColorStop(0.35, pal[1]); g.addColorStop(0.7, pal[2]); g.addColorStop(1, pal[3]);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  for (let i = 0; i < W; i += 10) { x.fillStyle = i % 20 === 0 ? 'rgba(235,244,252,0.28)' : 'rgba(14,30,46,0.34)'; x.fillRect(i, 0, 2.4, H); }
  for (let y = 0; y < H; y += 12) { x.fillStyle = 'rgba(10,22,36,0.5)'; x.fillRect(0, y, W, 2); }
  for (let y = 0; y < H; y += 12) {
    if (hash2(y, seed, 7) < 0.45) {
      const st = Math.floor(hash2(y, seed, 13) * 20), span = 2 + Math.floor(hash2(y, seed, 17) * 8);
      ex.fillStyle = hash2(y, seed, 19) < 0.7 ? '#ffe6b0' : '#bfe4ff';
      ex.globalAlpha = 0.35 + hash2(y, seed, 23) * 0.4;
      for (let b = st * 10; b < Math.min(W, (st + span) * 10); b += 10) ex.fillRect(b + 1.5, y + 2, 7, 8);
      ex.globalAlpha = 1;
    }
  }
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.wrapS = map.wrapT = T.RepeatWrapping; map.anisotropy = 4;
  const emissive = new T.CanvasTexture(e); emissive.colorSpace = T.SRGBColorSpace; emissive.wrapS = emissive.wrapT = T.RepeatWrapping;
  return { map, emissive };
}
function glassMat(tex, _repU = 1, _repV = 1, tint = 0xffffff) {
  const map = tex.map.clone(); map.needsUpdate = true; map.wrapS = map.wrapT = T.RepeatWrapping;
  const em = tex.emissive.clone(); em.needsUpdate = true; em.wrapS = em.wrapT = T.RepeatWrapping;
  return new T.MeshStandardMaterial({ map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 0.0, color: tint, roughness: 0.22, metalness: 0.42 });
}

// 둥근 모서리 사각형 Shape
function roundedRectShape(w, d, r) {
  const s = new T.Shape();
  const hw = w / 2, hd = d / 2, rr = Math.min(r, hw, hd);
  s.moveTo(-hw + rr, -hd);
  s.lineTo(hw - rr, -hd); s.quadraticCurveTo(hw, -hd, hw, -hd + rr);
  s.lineTo(hw, hd - rr); s.quadraticCurveTo(hw, hd, hw - rr, hd);
  s.lineTo(-hw + rr, hd); s.quadraticCurveTo(-hw, hd, -hw, hd - rr);
  s.lineTo(-hw, -hd + rr); s.quadraticCurveTo(-hw, -hd, -hw + rr, -hd);
  return s;
}
// ExtrudeGeometry 2D shape → 수직 타워 (shape xy → world xz, extrude depth → +Y)
function extrudeTower(shape, height, mat, taperTop = 1) {
  const g1 = new T.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 6 });
  g1.rotateX(-PI / 2); // (x,y,z) → (x, z, −y): 압출 깊이 → +Y, shape y → world −Z
  const pos = g1.attributes.position;
  const uv = g1.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (taperTop !== 1) {
      const t = clamp(y / height, 0, 1);
      const k = 1 - (1 - taperTop) * t;
      x *= k; z *= k;
      pos.setX(i, x); pos.setZ(i, z);
    }
    if (uv) uv.setXY(i, (x + z) / 48, y / 120);
  }
  g1.computeVertexNormals();
  const mesh = new T.Mesh(g1, mat); mesh.frustumCulled = false;
  return mesh;
}

export function buildLandmarks(scene) {
  const group = new T.Group(); group.name = 'busan-landmarks';
  scene.add(group);
  const nightMats = [];
  const nm = (m, base = 1) => { nightMats.push({ mat: m, base }); return m; };
  const obstacles = [];
  const addObs = (x0, x1, z0, z1, top = 0) => obstacles.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), top });
  const addObsC = (x, z, hw, hd, top = 0) => addObs(x - hw, x + hw, z - hd, z + hd, top);
  const obstacleAt = (px, pz, margin = 0) => {
    for (const o of obstacles) if (px > o.x0 - margin && px < o.x1 + margin && pz > o.z0 - margin && pz < o.z1 + margin) return o;
    return null;
  };
  const views = {};
  const glowTex = glowTexture('rgba(255,224,170,0.95)', 'rgba(255,150,70,0)');
  const glowCool = glowTexture('rgba(180,220,255,0.95)', 'rgba(60,120,255,0)');
  const glows = [];
  function addGlow(x, y, z, sx, sy, cool = false, op = 0.5) {
    const sp = new T.Sprite(new T.SpriteMaterial({ map: cool ? glowCool : glowTex, color: cool ? 0x9fd0ff : 0xffc890, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: T.AdditiveBlending, toneMapped: false }));
    sp.position.set(x, y, z); sp.scale.set(sx, sy, 1); group.add(sp); glows.push({ sp, op });
  }
  const lmOf = (id) => landmarks.find((l) => l.id === id);

  const texBlue = glassTowerTex(11, 'blue');
  const texTeal = glassTowerTex(23, 'teal');
  const white = M(0xeef0ee, { rough: 0.55 });
  const concrete = M(0xc9c7bd, { rough: 0.9 });
  const concreteDark = M(0x4c4f55, { rough: 0.85 });
  const steel = M(0x9aa2a8, { rough: 0.4, metal: 0.7 });
  const dark = M(0x22262b, { rough: 0.8 });
  const glassDark = M(0x1d3a52, { rough: 0.15, metal: 0.55 });
  const beaconM = nm(M(0x3a0a08, { emissive: 0xff2a20, ei: 1.8, rough: 0.5 }), 1);

  /* ==================== ② 엘시티 (LCT) — 101층 411m + 주거타워 2동 ==================== */
  function buildLCT() {
    const L = lmOf('lct'); const x = L.x, z = L.z;
    const y0 = terrainHeight(x, z);
    const g = new T.Group(); g.name = 'lct'; g.position.set(x, y0, z); group.add(g);
    const glass = nm(glassMat(texBlue, 3, 14), 1.15);
    const glass2 = nm(glassMat(texTeal, 3, 13, 0xeaf2fa), 1.05);
    const podiumM = M(0x9fb0bc, { rough: 0.38, metal: 0.35 });
    // 포디움(쇼핑몰·주차장 기단) — 해운대해변로 쪽으로 길게
    bx(g, 92, 20, 58, -2, 10, 6, podiumM);
    bx(g, 88, 3.2, 54, -2, 21.6, 6, concrete);
    // 포디움 유리 띠
    bx(g, 93, 4.2, 59, -2, 11, 6, nm(glassMat(texTeal, 5, 2), 0.9));
    // 3개 타워: 랜드마크(411m·101층), 주거 A(339m·85층), 주거 B(333m·83층)
    const towers = [
      { dx: -22, dz: -4, w: 36, d: 30, h: 411, glass, r: 7 },
      { dx: 22, dz: -16, w: 27, d: 24, h: 339, glass: glass2, r: 6 },
      { dx: 22, dz: 16, w: 27, d: 24, h: 333, glass: glass2, r: 6 },
    ];
    for (const t of towers) {
      // 2단 테이퍼(아래 1/3, 위 2/3): 실제 LCT의 유려한 상승 실루엣
      const sh = roundedRectShape(t.w, t.d, t.r);
      const low = extrudeTower(sh, t.h * 0.62, t.glass, 0.93);
      low.position.set(t.dx, 21, t.dz); g.add(low);
      const sh2 = roundedRectShape(t.w * 0.93, t.d * 0.93, t.r);
      const up = extrudeTower(sh2, t.h * 0.38, t.glass, 0.8);
      up.position.set(t.dx, 21 + t.h * 0.62, t.dz); g.add(up);
      // 수직 흰색 핀(모서리 4개) & 상단 크라운
      for (const [fx, fz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        bx(g, 1.4, t.h * 0.94, 1.4, t.dx + fx * t.w * 0.44, 21 + t.h * 0.47, t.dz + fz * t.d * 0.44, white, 0);
      }
      bx(g, t.w * 0.72, 3.2, t.d * 0.72, t.dx, 21 + t.h + 1.4, t.dz, concreteDark);
      bx(g, 1.2, 10, 1.2, t.dx, 21 + t.h + 7, t.dz, steel);
      const bc = new T.Mesh(new T.BoxGeometry(1.1, 1.1, 1.1), beaconM); bc.position.set(t.dx, 21 + t.h + 12.5, t.dz); g.add(bc);
      addObsC(x + t.dx, z + t.dz, t.w * 0.44, t.d * 0.44, y0 + 21 + t.h);
      addGlow(x + t.dx, y0 + 21 + t.h * 0.72, z + t.dz, 70, 170, true, 0.35);
    }
    addObsC(x - 2, z + 6, 46, 29, y0 + 22);
    views.lct = { pos: [x + 250, y0 + 210, z + 420], target: [x - 6, y0 + 170, z], fov: 60 };
  }

  /* ==================== ③ 마린시티 — 두산위브더제니스 3동 + 해운대 아이파크 3동 + 파크하얏트 ==================== */
  function buildMarine() {
    const g = new T.Group(); g.name = 'marine-city'; group.add(g);
    // 두산위브더제니스 (실제 OSM 좌표·높이: 273m / 293m / 206m)
    const doosan = [
      { x: 1216, z: -880, h: 273, w: 30, d: 26, ry: 0.25 },
      { x: 1202, z: -843, h: 293, w: 30, d: 26, ry: 0.25 },
      { x: 1212, z: -810, h: 206, w: 28, d: 24, ry: 0.25 },
      { x: 1231, z: -870, h: 46, w: 40, d: 24, ry: 0.2 }, // 오피스동
    ];
    const dGlass = nm(glassMat(texBlue, 3, 14, 0xdce8f2), 1.1);
    for (const t of doosan) {
      const y0 = terrainHeight(t.x, t.z);
      const sh = roundedRectShape(t.w, t.d, 4.5);
      const body = extrudeTower(sh, t.h, dGlass, 0.9);
      body.position.set(t.x, y0 - 0.5, t.z); body.rotation.y = t.ry; g.add(body);
      // 꼭대기 크라운 (두산위브 상징적인 아치형 캡)
      const cap = bx(g, t.w * 0.62, 4.5, t.d * 0.55, t.x, y0 + t.h + 1.6, t.z, white, t.ry);
      void cap;
      bx(g, 1.4, 9, 1.4, t.x, y0 + t.h + 8, t.z, steel, 0);
      const bc = new T.Mesh(new T.BoxGeometry(1.1, 1.1, 1.1), beaconM); bc.position.set(t.x, y0 + t.h + 13.5, t.z); g.add(bc);
      addObsC(t.x, t.z, t.w * 0.46, t.d * 0.46, y0 + t.h);
      if (t.h > 100) addGlow(t.x, y0 + t.h * 0.7, t.z, 60, 150, true, 0.32);
    }
    // 해운대 아이파크 (300m / 284m / 268m) — 곡선 S자형 유리 타워
    const ipark = [
      { x: 1321, z: -876, h: 300, w: 34, d: 22, ry: -0.35 },
      { x: 1287, z: -888, h: 284, w: 34, d: 22, ry: -0.35 },
      { x: 1301, z: -842, h: 268, w: 34, d: 22, ry: -0.35 },
    ];
    const iGlass = nm(glassMat(texTeal, 3, 14, 0xe6f2f6), 1.1);
    for (const t of ipark) {
      const y0 = terrainHeight(t.x, t.z);
      // 곡면(원호 밴드) 평면을 가진 타워: Shape 곡선
      const shape = new T.Shape();
      const n = 14, A0 = deg(-58), A1 = deg(58), R = t.w * 0.72, chord = t.d * 0.6;
      for (let i = 0; i <= n; i++) {
        const a = A0 + (A1 - A0) * (i / n);
        const px = Math.cos(a) * R, pz = Math.sin(a) * R;
        if (i === 0) shape.moveTo(px, pz); else shape.lineTo(px, pz);
      }
      for (let i = n; i >= 0; i--) {
        const a = A0 + (A1 - A0) * (i / n);
        const px = Math.cos(a) * R * 0.62 - chord * 0.45, pz = Math.sin(a) * R * 0.86;
        shape.lineTo(px, pz);
      }
      shape.closePath();
      const body = extrudeTower(shape, t.h, iGlass, 0.9);
      body.position.set(t.x, y0 - 0.5, t.z); body.rotation.y = t.ry - 0.6; g.add(body);
      // 흰색 수평 밴드(아이파크 특징: 층별 흰 테두리)
      for (let k = 1; k <= 5; k++) {
        bx(g, t.w * 0.56, 1.2, t.d * 0.44, t.x, y0 + t.h * (k / 6), t.z, white, t.ry - 0.6);
      }
      bx(g, t.w * 0.4, 3.6, t.d * 0.36, t.x, y0 + t.h + 1.8, t.z, concrete, t.ry - 0.6);
      const bc = new T.Mesh(new T.BoxGeometry(1.1, 1.1, 1.1), beaconM); bc.position.set(t.x, y0 + t.h + 5.5, t.z); g.add(bc);
      addObsC(t.x, t.z, t.w * 0.42, t.d * 0.55, y0 + t.h);
      addGlow(t.x, y0 + t.h * 0.7, t.z, 62, 150, true, 0.32);
    }
    // 파크 하얏트 부산 (170m)
    {
      const t = { x: 1194, z: -862, h: 170, w: 30, d: 24 }; const y0 = terrainHeight(t.x, t.z);
      const body = extrudeTower(roundedRectShape(t.w, t.d, 3), t.h, nm(glassMat(texTeal, 3, 12, 0xe2e8ea), 0.9), 0.95);
      body.position.set(t.x, y0 - 0.5, t.z); g.add(body);
      addObsC(t.x, t.z, t.w * 0.46, t.d * 0.46, y0 + t.h);
    }
    views.marine = { pos: [1105, 150, -590], target: [1262, 120, -866], fov: 64 };
  }

  /* ==================== ④ 영화의전당 — 비대칭 캔틸레버 빅루프 + 더블콘 ==================== */
  function buildCinema() {
    const L = lmOf('centum'); const x = L.x, z = L.z; // 영화의전당
    const cx = 740, cz = -1449;
    const y0 = terrainHeight(cx, cz);
    const g = new T.Group(); g.name = 'cinema-center'; g.position.set(cx, y0, cz); group.add(g);
    void x; void z;
    const roofM = M(0x6b7076, { rough: 0.55, metal: 0.35 });
    const roofDark = M(0x30343a, { rough: 0.75, metal: 0.2 });
    const wallM = M(0x4a4d52, { rough: 0.8 });
    const ledCanvas = document.createElement('canvas'); ledCanvas.width = 256; ledCanvas.height = 128;
    {
      const q = ledCanvas.getContext('2d');
      q.fillStyle = '#0d1016'; q.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 900; i++) {
        const px = hash2(i, 1, 3) * 256, py = hash2(i, 2, 3) * 128;
        q.fillStyle = ['#ff5fa8', '#5fd8ff', '#ffd66b', '#8d7dff', '#5fffb2'][i % 5];
        q.globalAlpha = 0.35 + hash2(i, 3, 3) * 0.5;
        q.fillRect(px, py, 3 + hash2(i, 4, 3) * 7, 3);
      }
      q.globalAlpha = 1;
    }
    const ledTex = new T.CanvasTexture(ledCanvas); ledTex.colorSpace = T.SRGBColorSpace;
    const ledMat = nm(new T.MeshBasicMaterial({ map: ledTex, toneMapped: false, side: T.DoubleSide }), 1);
    // Big Roof: 거대한 비대칭 캔틸레버 지붕 (약 128m × 54m, 한쪽으로 길게 뻗음)
    {
      // 지붕 상판(살짝 기울어짐) — box 대신 얇은 판
      const roof = bx(g, 132, 3.0, 56, 6, 31.0, 4, roofM);
      roof.rotation.z = deg(-2.2);
      // 지붕 밑 LED 천장 (관객 광장을 덮는 면)
      const led = quad(g, 124, 48, 6, 29.3, 4, ledMat, 0, deg(90));
      led.rotation.z = 0;
      led.rotation.x = deg(90);
      led.position.y = 29.2;
      // 지붕 앞쪽 페시아(어두운 띠)
      bx(g, 132, 2.2, 1.6, 6, 29.2, 32, roofDark);
      bx(g, 132, 2.2, 1.6, 6, 30.0, -24, roofDark);
      bx(g, 1.6, 2.4, 56, 72, 30.4, 4, roofDark);
      bx(g, 1.6, 3.2, 56, -60, 29.6, 4, roofDark);
      // 지붕 지지 코어(무대 타워) — 영화의전당 상징: 지붕이 코어에서 캔틸레버로 뻗음
      bx(g, 34, 28, 34, -34, 14, 2, wallM);
      bx(g, 24, 28, 28, 6, 14, 12, wallM);
      bx(g, 24, 26, 22, 34, 13, -6, wallM);
      // 유리 로비
      bx(g, 30, 16, 4, -14, 8, 24, glassDark);
      bx(g, 4, 16, 30, -30, 8, 6, glassDark);
      // 기둥(앞쪽 캔틸레버 받침)
      for (const px of [44, 62, 18]) cy(g, 0.7, 0.8, 28, px, 14, 24, steel, 10);
      // 지붕 위 야간 조명 스트립
      bx(g, 126, 0.5, 0.8, 6, 32.7, 31, nm(M(0x2a2a22, { emissive: 0xffd27a, ei: 0.3, rough: 0.4 }), 1.6));
    }
    // 더블콘 (기울어진 두 개의 원뿔) + 스몰루프
    const coneM = nm(M(0x5a5f66, { rough: 0.5, metal: 0.3 }), 0.25);
    for (const [ox, oz, h, tilt, tz] of [[-44, 22, 27, deg(24), -0.3], [-34, 30, 22, deg(30), 0.2]]) {
      const cone = cy(g, 1.2, 9.5, h, ox, h / 2, oz, coneM, 20);
      cone.rotation.z = tilt; cone.rotation.x = tz;
      const ring = cy(g, 6.4, 7.2, 2.2, ox, h * 0.6, oz, glassDark, 20); ring.rotation.z = tilt; ring.rotation.x = tz;
    }
    bx(g, 34, 1.6, 22, 44, 18, 26, roofDark);
    for (const px of [32, 56]) cy(g, 0.5, 0.6, 18, px, 9, 26, steel, 8);
    // 광장 바닥
    const plaza = new T.Mesh(new T.CircleGeometry(74, 40), M(0xbdb9ae, { rough: 0.92 }));
    plaza.rotation.x = -PI / 2; plaza.position.set(8, 0.16, 8); plaza.scale.set(1.25, 0.86, 1); g.add(plaza);
    addObsC(cx - 10, cz, 74, 34, y0 + 33);
    addGlow(cx, y0 + 24, cz + 30, 170, 70, true, 0.4);
    views.centum = { pos: [cx - 110, y0 + 104, cz + 170], target: [cx + 8, y0 + 12, cz], fov: 62 };
  }

  /* ==================== 벡스코 (센텀시티) ==================== */
  function buildBEXCO() {
    const g = new T.Group(); g.name = 'bexco'; group.add(g);
    const hallM = M(0xd6d8d6, { rough: 0.6, metal: 0.2 });
    const glassM = nm(glassMat(texTeal, 6, 2, 0xdfe8ec), 0.8);
    // 제1전시장 (실제 OSM footprint 중심 1021,-1356, 큰 직사각형)
    const x = 1021, z = -1356, y0 = terrainHeight(x, z);
    bx(g, 128, 22, 86, x, y0 + 11, z, hallM, 0.08);
    bx(g, 130, 5.5, 88, x, y0 + 17, z, glassM, 0.08);
    // 물결 지붕 (제1전시장 특유의 곡면 지붕)
    for (let k = 0; k < 4; k++) {
      bx(g, 128, 1.6, 20, x, y0 + 23.5 + (k % 2) * 1.6, z - 33 + k * 22, M(0xe9ebea, { rough: 0.5, metal: 0.25 }), 0.08);
    }
    addObsC(x, z, 66, 46, y0 + 24);
    // 제2전시장 (중심 948,-1297? OSM: 35.16566,129.13511 → 993,-1226)
    const x2 = 993, z2 = -1226, y2 = terrainHeight(x2, z2);
    bx(g, 96, 18, 72, x2, y2 + 9, z2, hallM, -0.12);
    bx(g, 98, 4.5, 74, x2, y2 + 14, z2, glassM, -0.12);
    addObsC(x2, z2, 50, 38, y2 + 18);
    // 오디토리움·컨벤션홀
    bx(g, 46, 26, 40, 1040, y2 + 13, -1300, hallM, 0.1);
    // 신세계 센텀시티 (중심 826,-1351, 97m 높이 쇼핑몰)
    const sx = 826, sz = -1351, sy = terrainHeight(sx, sz);
    bx(g, 92, 62, 70, sx, sy + 31, sz, M(0xc9ccd0, { rough: 0.5, metal: 0.2 }), 0.15);
    bx(g, 94, 22, 72, sx, sy + 26, sz, glassM, 0.15);
    bx(g, 70, 6, 54, sx, sy + 65, sz, M(0xdfe2e4, { rough: 0.5 }), 0.15);
    addObsC(sx, sz, 48, 38, sy + 68);
  }

  /* ==================== ⑤ 누리마루 APEC하우스 (동백섬) ==================== */
  function buildNurimaru() {
    const L = lmOf('dongbaek'); const x = L.x, z = L.z;
    const y0 = terrainHeight(x, z);
    const g = new T.Group(); g.name = 'nurimaru'; g.position.set(x, y0, z); group.add(g);
    const stoneM = M(0xcfcabc, { rough: 0.9 });
    const roofM = M(0x4d5966, { rough: 0.7, metal: 0.25 });
    const roofEdge = M(0x8c3b2e, { rough: 0.7 });
    const mullion = M(0xe4e2d8, { rough: 0.6 });
    // 기단 (원형 석조 플랫폼)
    cy(g, 24, 25, 2.2, 0, 1.1, 0, stoneM, 40);
    cy(g, 17, 18, 2.6, 0, 3.4, 0, stoneM, 36);
    // 유리 원통관 (지름 ~30m, 높이 9m) — 수직 창살
    cy(g, 15, 15, 8.5, 0, 8.8, 0, nm(M(0x3b6f8f, { rough: 0.14, metal: 0.55, emissive: 0x16324a, ei: 0.25 }), 1.05), 40, true);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * PI * 2;
      cy(g, 0.22, 0.22, 8.5, Math.cos(a) * 15.05, 8.8, Math.sin(a) * 15.05, mullion, 6);
    }
    // 3단 원형 지붕 (한국 전통 팔작지붕을 원형으로 재해석한 누리마루 상징)
    cy(g, 8.5, 19.5, 2.4, 0, 14.4, 0, roofM, 40);      // 아래 처마
    cy(g, 6.0, 18.0, 0.7, 0, 13.1, 0, roofEdge, 40);   // 처마 단청 띠(붉은색)
    cy(g, 5.2, 13.4, 2.2, 0, 16.6, 0, roofM, 36);      // 중단
    cy(g, 2.6, 7.6, 1.8, 0, 18.6, 0, roofM, 32);       // 상단
    cy(g, 0.5, 1.2, 1.6, 0, 20.2, 0, roofEdge, 12);    // 정상 장식
    // 주변 산책로·난간
    const rail = M(0xd8d6cc, { rough: 0.7 });
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * PI * 2;
      cy(g, 0.09, 0.09, 1.0, Math.cos(a) * 23.2, 2.7, Math.sin(a) * 23.2, rail, 5);
    }
    cy(g, 23.3, 23.3, 0.12, 0, 3.15, 0, rail, 40, true);
    addObsC(x, z, 20, 20, y0 + 21);
    addGlow(x, y0 + 13, z, 60, 30, false, 0.35);
    views.dongbaek = { pos: [x + 58, y0 + 26, z + 60], target: [x, y0 + 9, z], fov: 60 };
  }

  /* ==================== ⑥ 부산타워 (용두산공원) ==================== */
  function buildBusanTower() {
    const L = lmOf('busantower'); const x = L.x, z = L.z;
    const y0 = terrainHeight(x, z);
    const g = new T.Group(); g.name = 'busan-tower'; g.position.set(x, y0, z); group.add(g);
    const whiteM = M(0xf0efe9, { rough: 0.55 });
    const podGlass = nm(M(0x2f5f86, { rough: 0.15, metal: 0.55, emissive: 0xffc870, ei: 0.35 }), 1.3);
    const redM = M(0xc23a30, { rough: 0.6 });
    // 원형 광장(용두산공원 정상)
    cy(g, 26, 27, 0.8, 0, 0.2, 0, M(0xc5c1b5, { rough: 0.92 }), 40);
    // 기둥 (아래가 넓은 백색 원통)
    cy(g, 2.4, 3.6, 68, 0, 34, 0, whiteM, 24);
    // 전망대 포드 (약 78m 높이, 2단 실린더 + 유리 띠)
    cy(g, 8.2, 6.4, 2.4, 0, 69.5, 0, whiteM, 28);
    cy(g, 8.4, 8.4, 5.6, 0, 73.4, 0, podGlass, 32, true);
    cy(g, 8.8, 8.4, 1.2, 0, 76.8, 0, whiteM, 32);
    cy(g, 5.4, 8.0, 2.0, 0, 78.4, 0, whiteM, 28);
    cy(g, 2.2, 4.4, 2.6, 0, 80.6, 0, redM, 20);
    // 안테나 첨탑
    cy(g, 0.25, 0.6, 26, 0, 94.5, 0, whiteM, 10);
    const bc = new T.Mesh(new T.BoxGeometry(0.8, 0.8, 0.8), beaconM); bc.position.set(0, 108, 0); g.add(bc);
    // 전망대 난간
    cy(g, 8.6, 8.6, 0.9, 0, 77.0, 0, M(0xd8dde2, { rough: 0.5, metal: 0.5 }), 32, true);
    addObsC(x, z, 4, 4, y0 + 80);
    addGlow(x, y0 + 75, z, 34, 26, false, 0.5);
    views.busantower = { pos: [x + 90, y0 + 96, z + 96], target: [x, y0 + 62, z], fov: 64 };
  }

  /* ==================== ⑧ 부산역 — 아치형 유리 역사 ==================== */
  function buildBusanStation() {
    const L = lmOf('busanstation'); const x = L.x, z = L.z;
    const y0 = terrainHeight(x, z);
    const g = new T.Group(); g.name = 'busan-station'; g.position.set(x, y0, z); group.add(g);
    const wallM = M(0xd9d6cc, { rough: 0.8 });
    const glassM = nm(glassMat(texTeal, 5, 2, 0xe2edf2), 0.95);
    const ribM = M(0xeef0ee, { rough: 0.4, metal: 0.5 });
    // 역 광장
    bx(g, 130, 0.3, 60, 0, 0.1, 26, M(0xc2bfb4, { rough: 0.92 }));
    // 본 역사: 아치형 배럴 볼트 유리 지붕 (반원통, 축은 동서(x) 방향)
    const R = 22, len = 110;
    const arch = new T.Mesh(new T.CylinderGeometry(R, R, len, 28, 1, true, 0, PI), glassM);
    arch.rotation.z = PI / 2; // 원통 축을 x축으로
    arch.rotation.y = 0; arch.position.set(0, 14, 0); g.add(arch);
    const arch2 = new T.Mesh(new T.CylinderGeometry(R + 0.35, R + 0.35, len, 28, 1, true, 0, PI), glassM);
    arch2.material = glassM; arch2.rotation.z = PI / 2; arch2.position.set(0, 14, 0);
    (arch2.material).side = T.DoubleSide; g.add(arch2);
    // 아치 리브(흰색 강철 아치 6개)
    for (let k = 0; k <= 6; k++) {
      const ax = -len / 2 + (len / 6) * k;
      const rib = new T.Mesh(new T.TorusGeometry(R + 0.5, 0.55, 8, 28, PI), ribM);
      rib.rotation.y = PI / 2; rib.position.set(ax, 14, 0); g.add(rib);
    }
    // 역사 하부(석조 + 유리 파사드)
    bx(g, len, 14, 34, 0, 7, 0, wallM);
    bx(g, len - 8, 11, 3, 0, 7, 17.6, glassM);
    bx(g, len - 8, 11, 3, 0, 7, -17.6, glassM);
    bx(g, len + 2, 1.2, 36, 0, 14.4, 0, ribM);
    // 중앙 출입구 캐노피
    bx(g, 40, 1.0, 12, 0, 8.2, 22, ribM);
    for (const px of [-18, -6, 6, 18]) cy(g, 0.35, 0.4, 8, px, 4, 27, steel, 8);
    // '부산역' 표지 (남쪽 정면)
    const signC = document.createElement('canvas'); signC.width = 512; signC.height = 128;
    { const q = signC.getContext('2d'); q.fillStyle = '#123a5c'; q.fillRect(0, 0, 512, 128);
      q.fillStyle = '#ffffff'; q.font = 'bold 82px "Noto Sans KR", "Malgun Gothic", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
      q.fillText('부산역  BUSAN', 256, 68); }
    const signT = new T.CanvasTexture(signC); signT.colorSpace = T.SRGBColorSpace;
    const signM = nm(new T.MeshBasicMaterial({ map: signT, toneMapped: false }), 1);
    quad(g, 36, 9, 0, 19.5, 22.5, signM, 0);
    addObsC(x, z, 58, 20, y0 + 36);
    addGlow(x, y0 + 22, z + 26, 130, 55, false, 0.45);
    views.busanstation = { pos: [x + 34, y0 + 44, z + 78], target: [x, y0 + 16, z], fov: 64 };
  }

  /* ==================== ⑨ 황령산 송신탑 (2기 마스트) ==================== */
  function buildHwangnyeong() {
    const g = new T.Group(); g.name = 'hwangnyeong-masts'; group.add(g);
    const mastM = M(0xd9483b, { rough: 0.55, metal: 0.25 });
    const mastW = M(0xf0efe8, { rough: 0.55, metal: 0.2 });
    const masts = [[-580, -917, 96], [-556, -951, 86], [-598, -890, 48]];
    for (const [mx, mz, H] of masts) {
      const y0 = terrainHeight(mx, mz);
      const legs = 4, baseR = H * 0.085, topR = H * 0.02;
      const pts = (y) => { const t = y / H, r = baseR + (topR - baseR) * t; return [[-r, -r], [r, -r], [r, r], [-r, r]]; };
      // 4개 다리 (분절)
      const seg = 12;
      for (let s = 0; s < seg; s++) {
        const y1 = H * s / seg, y2 = H * (s + 1) / seg;
        const p1 = pts(y1), p2 = pts(y2);
        const bandM = (s % 3 === 0) ? mastM : mastW;
        for (let c = 0; c < 4; c++) {
          const a = p1[c], b2 = p2[c];
          const mesh = new T.Mesh(new T.CylinderGeometry(0.24, 0.24, Math.hypot(b2[0] - a[0], y2 - y1, b2[1] - a[1]), 5), bandM);
          mesh.position.set(mx + (a[0] + b2[0]) / 2, y0 + (y1 + y2) / 2, mz + (a[1] + b2[1]) / 2);
          mesh.lookAt(mx + b2[0], y0 + y2, mz + b2[1]); mesh.rotateX(PI / 2);
          g.add(mesh);
        }
        // 대각 브레이싱(4면)
        for (let c = 0; c < 4; c++) {
          const c2 = (c + 1) % 4;
          const a = p1[c], b2 = p2[c2];
          const len = Math.hypot(b2[0] - a[0], y2 - y1, b2[1] - a[1]);
          const mesh = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, len, 4), bandM);
          mesh.position.set(mx + (a[0] + b2[0]) / 2, y0 + (y1 + y2) / 2, mz + (a[1] + b2[1]) / 2);
          mesh.lookAt(mx + b2[0], y0 + y2, mz + b2[1]); mesh.rotateX(PI / 2);
          g.add(mesh);
        }
      }
      // 안테나 기둥 + 항공장애등
      cy(g, 0.25, 0.5, 18, mx, y0 + H + 9, mz, mastW, 6);
      cy(g, 0.1, 0.2, 8, mx + 2, y0 + H * 0.72, mz + 1, mastW, 6);
      const bc = new T.Mesh(new T.BoxGeometry(1.2, 1.2, 1.2), beaconM); bc.position.set(mx, y0 + H + 18, mz); g.add(bc);
      addObsC(mx, mz, 5, 5, y0 + H);
    }
    views.hwangnyeong = { pos: [-420, terrainHeight(-500, -800) + 60, -770], target: [-575, terrainHeight(-580, -917) + 60, -917], fov: 62 };
  }

  /* ==================== ⑩ 감천문화마을 — 계단식 색채 주택군 ==================== */
  function buildGamcheon() {
    const L = lmOf('gamcheon'); const cx = L.x, cz = L.z;
    const g = new T.Group(); g.name = 'gamcheon-village'; group.add(g);
    // 재사용 달동네 패밀리와 어울리는 계단식 테라스 주택군 (골목·계단·벽화)
    const palette = ['#4fa8d8', '#39bfa0', '#f2915c', '#f2c94c', '#e36b7c', '#8f7bd8', '#58c0e8', '#f5e15c', '#62c47c', '#f09ab0', '#f7f3e8', '#d9e8f5'];
    const wallMats = palette.map((c) => new T.MeshStandardMaterial({ color: c, roughness: 0.88 }));
    const roofM = M(0x5b6168, { rough: 0.85 });
    const winM = M(0x24384c, { rough: 0.2, metal: 0.35, emissive: 0xffd693, ei: 0.0 });
    nm(winM, 0.55);
    const tankM = M(0xe3b93a, { rough: 0.55, metal: 0.25 });
    const stepM = M(0xb9b4a6, { rough: 0.92 });
    // 언덕을 따라 올라가는 계단식 배치: 7개 열(row), 각 열마다 집 4~8채
    for (let row = 0; row < 8; row++) {
      const zBase = cz + 74 - row * 17;
      const nHouse = 5 + ((row * 3) % 3);
      for (let h = 0; h < nHouse; h++) {
        const hx = cx - 66 + h * 21 + (hash2(row, h, 3) - 0.5) * 6 + (row % 2) * 6;
        const hz = zBase + (hash2(row, h, 5) - 0.5) * 6;
        const gy = terrainHeight(hx, hz);
        const hh = 4.6 + hash2(row, h, 7) * 5.2;
        const w = 8.2 + hash2(row, h, 9) * 4.2, d = 7.4 + hash2(row, h, 11) * 3.2;
        const yaw = (hash2(row, h, 13) - 0.5) * 0.35 + (row % 2 ? 0.08 : -0.05);
        const mat = wallMats[Math.floor(hash2(row, h, 15) * wallMats.length)];
        bx(g, w, hh, d, hx, gy + hh / 2, hz, mat, yaw);
        bx(g, w + 0.6, 0.5, d + 0.6, hx, gy + hh + 0.2, hz, roofM, yaw);
        // 창문 2~4개 (앞면)
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const cols = 2 + (h % 2);
        for (let wI = 0; wI < cols; wI++) {
          const ox = (-w / 2 + (w / (cols + 1)) * (wI + 1));
          const wy = gy + hh * 0.55;
          const wx2 = hx + ox * c + (d / 2 + 0.08) * s, wz2 = hz - ox * s + (d / 2 + 0.08) * c;
          const win = new T.Mesh(new T.BoxGeometry(1.5, 1.4, 0.12), winM);
          win.position.set(wx2, wy, wz2); win.rotation.y = yaw; g.add(win);
        }
        // 문 (1층)
        const dx2 = hx + (w * 0.22) * c + (d / 2 + 0.08) * s, dz2 = hz - (w * 0.22) * s + (d / 2 + 0.08) * c;
        bx(g, 1.3, 2.3, 0.12, dx2, gy + 1.2, dz2, M(0x4a3a2e, { rough: 0.8 }), yaw);
        // 옥상 물탱크
        if (hash2(row, h, 17) < 0.7) cy(g, 0.7, 0.7, 1.3, hx + w * 0.22, gy + hh + 1.1, hz - d * 0.15, tankM, 10);
        addObsC(hx, hz, w / 2 + 0.3, d / 2 + 0.3, gy + hh + 1);
      }
      // 계단 골목 (열과 열 사이): 좁은 계단 3칸 디딤돌만 배치
      const stepZ = zBase - 8.5;
      for (const sx of [cx - 30, cx + 2, cx + 30]) {
        for (let k = 0; k < 3; k++) {
          const sy = terrainHeight(sx, stepZ + k * 1.6);
          bx(g, 2.6, 0.35, 1.5, sx, sy + 0.2, stepZ + k * 1.6, stepM, 0);
        }
      }
    }
    // 마을 입구 아치 간판 (감천문화마을)
    const signC = document.createElement('canvas'); signC.width = 512; signC.height = 128;
    { const q = signC.getContext('2d'); q.fillStyle = '#1f6f9c'; q.fillRect(0, 0, 512, 128);
      q.fillStyle = '#ffe36e'; q.font = 'bold 64px "Noto Sans KR", "Malgun Gothic", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
      q.fillText('감천문화마을', 256, 68); }
    const sT = new T.CanvasTexture(signC); sT.colorSpace = T.SRGBColorSpace;
    const sg = new T.Group(); sg.position.set(cx + 84, terrainHeight(cx + 84, cz - 12), cz - 12); g.add(sg);
    cy(sg, 0.35, 0.4, 7.5, -13, 3.75, 0, steel, 8); cy(sg, 0.35, 0.4, 7.5, 13, 3.75, 0, steel, 8);
    bx(sg, 28, 4.6, 0.8, 0, 8.2, 0, M(0x2c4a66, { rough: 0.6 }), 0);
    quad(sg, 24, 4.0, 0, 8.2, 0.45, nm(new T.MeshBasicMaterial({ map: sT, toneMapped: false }), 1), 0);
    addGlow(cx, terrainHeight(cx, cz) + 16, cz, 120, 55, false, 0.32);
    views.gamcheon = { pos: [cx + 118, terrainHeight(cx + 118, cz + 60) + 56, cz + 118], target: [cx, terrainHeight(cx, cz) + 10, cz + 28], fov: 62 };
  }

  /* ==================== 부산항 컨테이너 크레인 · 컨테이너 야드 ==================== */
  function buildPortCranes() {
    const g = new T.Group(); g.name = 'busan-port'; group.add(g);
    const craneM = M(0xc9433a, { rough: 0.55, metal: 0.3 });
    const craneW = M(0xe8e9e6, { rough: 0.55, metal: 0.2 });
    const contColors = [0xc8433a, 0x2f7fc4, 0x3aa26a, 0xe2a23a, 0xd9d9d4, 0x7a52b3, 0x2a9fa8];
    const contMats = contColors.map((c) => M(c, { rough: 0.7, metal: 0.15 }));
    // 부산항 신항·북항 느낌: 부산항대교 서쪽 항만 부두 (water 쪽으로 뻗은 부두 위)
    const spots = [[-1220, 1180], [-1120, 1150], [-1010, 1120], [-900, 1094], [-1430, 1215]];
    for (const [px, pz] of spots) {
      const y0 = 1.2;
      addObsC(px, pz, 10, 10, y0 + 60);
      // STS 크레인 프레임: 다리 4개 + 상부 거더 + 붐(바다로 뻗음)
      for (const [ox, oz] of [[-7, -5], [7, -5], [-7, 5], [7, 5]]) bx(g, 1.1, 38, 1.1, px + ox, y0 + 19, pz + oz, craneM);
      bx(g, 17, 2.2, 12, px, y0 + 38, pz, craneM);
      // 아치형 상부 프레임
      bx(g, 1.4, 14, 1.4, px - 6.5, y0 + 46, pz, craneW);
      bx(g, 1.4, 14, 1.4, px + 6.5, y0 + 46, pz, craneW);
      bx(g, 14.4, 1.4, 1.4, px, y0 + 53, pz, craneW);
      // 붐 (바다 방향 = 남쪽 +z)
      bx(g, 3.2, 1.6, 46, px, y0 + 51, pz + 17, craneW);
      bx(g, 0.9, 9, 0.9, px, y0 + 46, pz + 39, craneW);
      // 케이블
      for (const dz of [12, 24, 36]) {
        const cable = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 12, 4), steel);
        cable.position.set(px, y0 + 46, pz + dz); cable.rotation.x = deg(50); g.add(cable);
      }
      // 트롤리 + 스프레더
      bx(g, 2.6, 1.4, 2.6, px, y0 + 49.6, pz + 22, craneM);
      bx(g, 2.0, 0.6, 2.4, px, y0 + 44.6, pz + 22, craneW);
      // 크레인 상단 경광등
      const bc = new T.Mesh(new T.BoxGeometry(0.8, 0.8, 0.8), beaconM); bc.position.set(px, y0 + 55, pz); g.add(bc);
      addGlow(px, y0 + 52, pz, 34, 24, false, 0.35);
    }
    // 컨테이너 더미 (부두 뒤편)
    for (let i = 0; i < 90; i++) {
      const cxp = -1480 + hash2(i, 1, 9) * 640, czp = 1200 + hash2(i, 2, 9) * 130;
      if (terrainHeight(cxp, czp) < 0.6) continue;
      const stack = 1 + Math.floor(hash2(i, 3, 9) * 3);
      for (let s = 0; s < stack; s++) {
        bx(g, 12, 2.6, 2.5, cxp, terrainHeight(cxp, czp) + 1.4 + s * 2.7, czp, contMats[Math.floor(hash2(i, s + 4, 9) * contMats.length)], hash2(i, 5, 9) * 0.3);
      }
    }
    views.busanport = { pos: [-760, 78, 980], target: [-900, 26, 1140], fov: 66 };
  }

  buildLCT(); buildMarine(); buildCinema(); buildBEXCO(); buildNurimaru(); buildBusanTower();
  buildBusanStation(); buildHwangnyeong(); buildGamcheon(); buildPortCranes();

  // 기본 뷰(빠른 이동 시 자유 카메라가 아닌 경우) — 랜드마크별 원경 뷰
  const defView = (id, dx, dy, dz) => {
    if (views[id]) return;
    const L = lmOf(id); if (!L) return;
    const y0 = terrainHeight(L.x, L.z);
    views[id] = { pos: [L.x + dx, y0 + dy, L.z + dz], target: [L.x, y0 + Math.min(30, dy * 0.45), L.z], fov: 62 };
  };
  defView('haeundae', -60, 22, 96);
  defView('gwangan', -60, 22, 95);
  defView('igidae', -70, 30, -70);
  defView('nampo', 60, 34, 70);
  defView('busanstation', 70, 38, 90);

  {
    const L = lmOf('gwanganbridge');
    if (L) views.gwanganbridge = { pos: [L.x + 130, 96, L.z + 340], target: [L.x, 22, L.z], fov: 60 };
    const P = lmOf('busanport');
    if (P) views.busanport = { pos: [-780, 96, 950], target: [-870, 26, 1100], fov: 62 };
  }
  function setNight(k) {
    const kk = Math.pow(Math.max(0, k), 1.7);
    for (const { mat, base } of nightMats) mat.emissiveIntensity = base * kk;
    for (const gl of glows) gl.sp.material.opacity = gl.op * kk;
  }
  setNight(0.1);

  return { group, views, nightMats, setNight, obstacles, obstacleAt };
}

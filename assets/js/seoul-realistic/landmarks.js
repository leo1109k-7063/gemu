// 🏛️ 서울 대표 랜드마크 — 다층 조합 고디테일 3D (롯데월드타워·N서울타워·광화문·경복궁·63·국회·DDP·시청·COEX)
import * as T from '../landing/vendor/three.module.min.js';
import { landmarks, terrainHeight, geo, clamp } from './map.js?v=20261224npc1';
import {
  towerCurtainTextures, waveGlassTexture, aluminumPanelTexture, roofTexture,
  glowTexture, neonSignTexture,
} from './textures.js?v=20261224npc1';

const PI = Math.PI;

function M(color, opt = {}) {
  return new T.MeshStandardMaterial({
    color, roughness: opt.rough ?? 0.75, metalness: opt.metal ?? 0.05,
    map: opt.map || null, emissive: opt.emissive ?? 0x000000, emissiveIntensity: opt.ei ?? 0,
    emissiveMap: opt.emissiveMap || null, side: opt.side ?? T.FrontSide,
    transparent: opt.transparent || false, opacity: opt.opacity ?? 1,
  });
}
function box(g, w, h, d, x, y, z, mat, ry = 0) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); if (ry) m.rotation.y = ry;
  g.add(m); return m;
}
function cyl(g, rTop, rBot, h, x, y, z, mat, seg = 16, ry = 0) {
  const m = new T.Mesh(new T.CylinderGeometry(rTop, rBot, h, seg), mat);
  m.position.set(x, y, z); if (ry) m.rotation.y = ry;
  g.add(m); return m;
}
function sphere(g, r, x, y, z, mat, ws = 24, hs = 16) {
  const m = new T.Mesh(new T.SphereGeometry(r, ws, hs), mat);
  m.position.set(x, y, z); g.add(m); return m;
}
function cone(g, r, h, x, y, z, mat, seg = 16, ry = 0) {
  const m = new T.Mesh(new T.ConeGeometry(r, h, seg), mat);
  m.position.set(x, y, z); if (ry) m.rotation.y = ry;
  g.add(m); return m;
}
function tube(g, pts, r, mat, closed = false, seg = 24) {
  const curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)));
  const m = new T.Mesh(new T.TubeGeometry(curve, seg, r, 6, closed), mat);
  g.add(m); return m;
}
function cloneTex(t, rx, ry) {
  const c = t.clone(); c.wrapS = T.RepeatWrapping; c.wrapT = T.RepeatWrapping;
  c.repeat.set(rx, ry); c.needsUpdate = true; return c;
}

// 한국식 곡면 기와지붕 (처마 들림 · 팔작/우진각 근사)
function curvedRoof(w, d, h, opts = {}) {
  const K = opts.rows ?? 6, Mg = opts.cols ?? 12;
  const ridgeRatio = opts.ridgeRatio ?? 0.55, ridgeDepth = opts.ridgeDepth ?? 0.06;
  const lift = opts.cornerLift ?? 1.2, curvePow = opts.curve ?? 1.55;
  const pos = [], uv = [], idx = [];
  const level = (t) => ({
    wx: w * (1 - (1 - ridgeRatio) * t),
    wz: d * (1 - (1 - ridgeDepth) * t),
    y: h * Math.pow(t, curvePow),
  });
  const faces = ['front', 'back', 'right', 'left'];
  for (const face of faces) {
    const base = pos.length / 3;
    const isFB = face === 'front' || face === 'back';
    for (let j = 0; j <= K; j++) {
      const t = j / K, L = level(t);
      for (let i = 0; i <= Mg; i++) {
        const u = -1 + 2 * i / Mg;
        let x, z;
        if (face === 'front') { x = u * L.wx / 2; z = L.wz / 2; }
        else if (face === 'back') { x = u * L.wx / 2; z = -L.wz / 2; }
        else if (face === 'right') { x = L.wx / 2; z = u * L.wz / 2; }
        else { x = -L.wx / 2; z = -u * L.wz / 2; }
        const corner = Math.pow(Math.abs(u), 3.2);
        const y = L.y + lift * corner * Math.pow(1 - t, 2.3) + (opts.ridgeLift || 0) * t;
        pos.push(x, y, z);
        uv.push(i / Mg * 3, t * 1.5);
      }
    }
    for (let j = 0; j < K; j++) for (let i = 0; i < Mg; i++) {
      const a = base + j * (Mg + 1) + i, b = a + 1, c = a + Mg + 1, dd = c + 1;
      if (isFB) idx.push(a, b, c, b, dd, c); else idx.push(a, c, b, b, c, dd);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
function addRoof(group, w, d, h, x, y, z, mat, opts = {}) {
  const m = new T.Mesh(curvedRoof(w, d, h, opts), mat);
  m.position.set(x, y, z);
  group.add(m);
  // 용마루 + 취두 장식
  const rr = opts.ridgeRatio ?? 0.55, rd = opts.ridgeDepth ?? 0.06;
  const ridgeLen = w * rr, ridgeDepth = d * rd + 0.6;
  box(group, ridgeLen + 0.8, Math.max(0.5, h * 0.09), Math.max(0.7, ridgeDepth), x, y + h + 0.15, z, opts.ridgeMat || mat);
  if (opts.ornaments !== false) {
    for (const s of [-1, 1]) {
      box(group, 0.9, 1.5, 0.9, x + s * ridgeLen / 2, y + h + 0.8, z, opts.ridgeMat || mat);
    }
  }
  return m;
}

export function buildLandmarks(scene) {
  const group = new T.Group();
  group.name = 'landmarks';
  scene.add(group);
  // Solid ground props (flowerbeds, benches, tree trunks, lamp poles, statue plinths) as
  // world-space AABBs so fallen NPCs can be kept clear of them.
  const obstacles = [];
  const addObstacle = (x0, x1, z0, z1, top = 0) => obstacles.push({
    x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), top,
  });
  const obstacleAt = (px, pz, margin = 0) => {
    for (const o of obstacles) if (px > o.x0 - margin && px < o.x1 + margin && pz > o.z0 - margin && pz < o.z1 + margin) return o;
    return null;
  };
  const nightMats = [];
  const nm = (mat, base = 1) => { nightMats.push({ mat, base }); return mat; };
  const views = {};

  // 공용 재질
  const tileTex = roofTexture();
  const mats = {
    granite: M(0xbdb9ae, { rough: 0.9 }),
    graniteDark: M(0x918e86, { rough: 0.9 }),
    stoneLight: M(0xd6d1c3, { rough: 0.88 }),
    woodRed: M(0x8e3b2b, { rough: 0.72 }),
    woodDark: M(0x5a3323, { rough: 0.8 }),
    woodBrown: M(0x7a4a2c, { rough: 0.8 }),
    dancheong: M(0x2d7d6a, { rough: 0.7 }),
    dancheongBlue: M(0x2b5d8c, { rough: 0.7 }),
    tile: M(0x757e89, { rough: 0.82, map: tileTex, side: T.DoubleSide }),
    tileDark: M(0x626a75, { rough: 0.82, map: tileTex, side: T.DoubleSide }),
    gold: M(0xd8a93d, { rough: 0.28, metal: 0.85 }),
    bronze: M(0x5f5037, { rough: 0.55, metal: 0.6 }),
    copper: M(0x6f8f7c, { rough: 0.55, metal: 0.45 }),
    copperDark: M(0x52705f, { rough: 0.55, metal: 0.45 }),
    concrete: M(0xb8b5ac, { rough: 0.9 }),
    concreteWhite: M(0xe3e0d6, { rough: 0.85 }),
    dark: M(0x1b1e22, { rough: 0.9 }),
    steel: M(0x8d959c, { rough: 0.4, metal: 0.75 }),
    glassDark: M(0x1e3648, { rough: 0.15, metal: 0.6 }),
    neonPink: nm(M(0x101018, { emissive: 0xff4fa3, ei: 0.5, rough: 0.4 })),
    neonCyan: nm(M(0x101018, { emissive: 0x4fd8ff, ei: 0.5, rough: 0.4 })),
    neonWarm: nm(M(0x2a2318, { emissive: 0xffc76a, ei: 0.45, rough: 0.4 })),
    beacon: nm(M(0x3a0a08, { emissive: 0xff2a20, ei: 1.8, rough: 0.5 })),
    white: M(0xf1eee4, { rough: 0.7 }),
    grass: M(0x55764a, { rough: 0.95 }),
    water: M(0x3f7fa8, { rough: 0.15, metal: 0.25 }),
    lamp: nm(M(0xfff3d2, { emissive: 0xffe0a0, ei: 0.45, rough: 0.4 })),
  };

  const B = {}; // 지점별 생성기
  function loc(id) {
    const lm = landmarks.find((l) => l.id === id);
    const y0 = terrainHeight(lm.x, lm.z);
    return { lm, x: lm.x, z: lm.z, y0 };
  }

  /* ==================== 1. 롯데월드타워 (잠실) ==================== */
  function buildLotte() {
    const { x, z, y0 } = loc('lotte');
    const g = new T.Group(); g.name = 'lotte-tower';
    g.position.set(x, y0, z);
    const ct = towerCurtainTextures('lotte');
    const glass = new T.MeshStandardMaterial({
      map: cloneTex(ct.map, 5, 7), emissiveMap: cloneTex(ct.emissive, 5, 7),
      emissive: 0xffffff, emissiveIntensity: 0.25, color: 0xffffff, roughness: 0.24, metalness: 0.32,
    });
    nm(glass, 1.15);
    const H = 470;
    // 타워: 오목한 테이퍼드 유리 커튼월 (Lathe)
    const pts = [];
    const N = 40;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = 22.5 * Math.pow(1 - t, 0.62) + 5.2 + (t > 0.93 ? -1.8 * (t - 0.93) / 0.07 : 0);
      pts.push(new T.Vector2(Math.max(1.2, r), t * H));
    }
    const tower = new T.Mesh(new T.LatheGeometry(pts, 40), glass);
    g.add(tower);
    // 수직으로 흐르는 금속 핀 (테이퍼드를 따라 기울며 상단까지)
    const finAngle = (k) => (k / 6) * PI * 2 + 0.25;
    for (let k = 0; k < 6; k++) {
      const a = finAngle(k);
      const p0 = new T.Vector3(Math.cos(a) * 22.6, 4, Math.sin(a) * 22.6);
      const p1 = new T.Vector3(Math.cos(a) * 9.2, H * 0.9, Math.sin(a) * 9.2);
      const dir = p1.clone().sub(p0); const len = dir.length();
      const fin = new T.Mesh(new T.BoxGeometry(0.42, len, 0.9), mats.steel);
      fin.position.copy(p0).add(p1).multiplyScalar(0.5);
      fin.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
      g.add(fin);
    }
    // 수직 대각 컷아웃(상단 랜턴) + 트윈 첨탑
    const crownMat = M(0xbfe6fa, { rough: 0.18, metal: 0.55, transparent: true, opacity: 0.82, emissive: 0x66c8ff, ei: 0.3 });
    nm(crownMat, 1.4);
    cyl(g, 4.2, 5.2, 24, 0, H + 8, 0, crownMat, 24);
    cone(g, 3.2, 14, 0, H + 27, 0, crownMat, 20);
    for (const s of [-1, 1]) {
      cyl(g, 0.45, 1.0, 26, s * 3.2, H + 46, 0, mats.steel, 8);
      cone(g, 0.8, 5, s * 3.2, H + 61, 0, mats.steel, 8);
      sphere(g, 0.85, s * 3.2, H + 64, 0, mats.beacon, 10, 8);
    }
    sphere(g, 1.0, 0, H + 70, 0, mats.beacon, 10, 8);
    // LED 밴드 (야간)
    for (const t of [0.35, 0.52, 0.68, 0.82, 0.93]) {
      const r = 22.5 * Math.pow(1 - t, 0.62) + 5.4;
      const ring = new T.Mesh(new T.TorusGeometry(r, 0.34, 6, 56), t % 0.2 < 0.17 ? mats.neonCyan : mats.neonPink);
      ring.rotation.x = PI / 2; ring.position.y = t * H;
      g.add(ring);
    }
    // 포디움(롯데월드몰) — 유리 쇼핑몰 저층
    const mallGlass = new T.MeshStandardMaterial({
      map: cloneTex(towerCurtainTextures('landmark').map, 4, 1.2), emissiveMap: cloneTex(towerCurtainTextures('landmark').emissive, 4, 1.2),
      emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.25, metalness: 0.5, color: 0xcfe0ec,
    });
    nm(mallGlass, 0.9);
    box(g, 150, 26, 96, 20, 13, 38, mallGlass);
    box(g, 150, 2.2, 96, 20, 27, 38, mats.concreteWhite);
    // 포디움 곡선 유리 전면
    const cylFront = new T.Mesh(new T.CylinderGeometry(44, 44, 26, 28, 1, false, -PI / 2, PI), mallGlass);
    cylFront.position.set(16, 13, 56); g.add(cylFront);
    // 옥상 정원
    for (let i = 0; i < 6; i++) {
      const gp = new T.Mesh(new T.CircleGeometry(6 + (i % 3) * 2, 12), mats.grass);
      gp.rotation.x = -PI / 2; gp.position.set(-30 + i * 16, 28.2, 20 + (i % 2) * 30); g.add(gp);
    }
    // 입구 캐노피 + 기둥
    box(g, 40, 1.2, 14, 6, 11, 86, mats.white);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) cyl(g, 0.35, 0.35, 11, 6 + s * 6 + (k - 1.5) * 8 * s * 0 + (k - 1.5) * 8, 5.5, 90, mats.steel, 8);
    // 광장 분수
    const pool = new T.Mesh(new T.CircleGeometry(14, 24), mats.water); pool.rotation.x = -PI / 2; pool.position.set(-60, 0.4, 80); g.add(pool);
    const rim = new T.Mesh(new T.TorusGeometry(14.2, 0.5, 8, 28), mats.granite); rim.rotation.x = PI / 2; rim.position.set(-60, 0.5, 80); g.add(rim);
    box(g, 44, 30, 40, 122, 15, 20, M(0xc7d6e2, { rough: 0.35, metal: 0.4, map: cloneTex(towerCurtainTextures('landmark').map, 2, 1.5) }));
    group.add(g);
    views.lotte = { pos: [x + 330, y0 + 140, z + 520], target: [x, y0 + 228, z - 20], fov: 58 };
  }

  /* ==================== 2. N서울타워 (남산) ==================== */
  function buildNamsan() {
    const { x, z } = loc('namsan');
    const y0 = terrainHeight(x, z);
    const g = new T.Group(); g.name = 'nseoultower';
    g.position.set(x, y0, z);
    // 기단 테라스
    cyl(g, 34, 38, 4, 0, -1.2, 0, mats.granite, 32);
    cyl(g, 20, 24, 12, 0, 6, 0, mats.concreteWhite, 24);
    // 콘크리트 기둥(샤프트)
    const shaftMat = M(0xc8c4ba, { rough: 0.85 });
    const sp = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      sp.push(new T.Vector2(9.5 - t * 3.2 + Math.pow(t, 3) * 1.0, 12 + t * 150));
    }
    const shaft = new T.Mesh(new T.LatheGeometry(sp, 24), shaftMat); g.add(shaft);
    // 경사 지지 리브
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * PI * 2;
      box(g, 1.0, 30, 1.2, Math.cos(a) * 10.5, 26, Math.sin(a) * 10.5, mats.concreteWhite, -a);
    }
    // 전망대 포드 (다층 원반)
    const podGlass = new T.MeshStandardMaterial({ map: cloneTex(towerCurtainTextures('landmark').map, 6, 0.8), emissiveMap: cloneTex(towerCurtainTextures('landmark').emissive, 6, 0.8), emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.15, metalness: 0.55, color: 0xd5e6f2 });
    nm(podGlass, 1.3);
    const podProfile = [
      [8.0, 158], [14, 160], [21, 164], [24, 168], [24, 172], [21, 175], [17, 178], [18, 181], [17, 184], [13, 187], [9, 189],
    ];
    const pod = new T.Mesh(new T.LatheGeometry(podProfile.map(([r, y]) => new T.Vector2(r, y)), 32), podGlass); g.add(pod);
    // 원반 사이 구조 링 (흰색 금속)
    for (const [r, y] of [[24.3, 168], [24.3, 172], [18.4, 182], [13.4, 188]]) {
      const ring = new T.Mesh(new T.TorusGeometry(r, 0.6, 8, 36), mats.white);
      ring.rotation.x = PI / 2; ring.position.y = y; g.add(ring);
    }
    // 디지털 LED 링 (야간)
    for (const [r, y, m] of [[25.2, 165.5, mats.neonCyan], [25.2, 174.5, mats.neonPink], [19.2, 179.5, mats.neonCyan], [14.2, 186.5, mats.neonWarm]]) {
      const ring = new T.Mesh(new T.TorusGeometry(r, 0.42, 6, 40), m);
      ring.rotation.x = PI / 2; ring.position.y = y; g.add(ring);
    }
    // 하부 경사 지지대
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * PI * 2 + 0.3;
      const strut = new T.Mesh(new T.CylinderGeometry(0.6, 0.9, 14, 6), mats.white);
      strut.position.set(Math.cos(a) * 13.5, 153, Math.sin(a) * 13.5);
      strut.rotation.z = Math.cos(a) * 0.55; strut.rotation.x = -Math.sin(a) * 0.55;
      g.add(strut);
    }
    // 송신탑 · 안테나 (적/백 세그먼트 + 항공장애등)
    let ay = 189; let seg = 0;
    while (ay < 256) {
      const h = 7 - Math.min(3, seg * 0.25);
      const r = 2.8 - seg * 0.18;
      cyl(g, Math.max(0.4, r * 0.85), Math.max(0.5, r), h, 0, ay + h / 2, 0, seg % 2 === 0 ? M(0xc9302c, { rough: 0.6 }) : mats.white, 10);
      if (seg % 2 === 0) sphere(g, 0.75, 0, ay + h, 0, mats.beacon, 8, 6);
      ay += h; seg++;
    }
    sphere(g, 1.2, 0, ay + 1, 0, mats.beacon, 10, 8);
    // 팔각정 (남산 팔각정) — 타워 서쪽
    const pg = new T.Group(); pg.position.set(-52, terrainHeight(x - 52, z + 26) - y0, 26); g.add(pg);
    cyl(pg, 10, 11, 1.5, 0, 0.75, 0, mats.granite, 8, PI / 8);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * PI * 2 + PI / 8;
      cyl(pg, 0.32, 0.36, 5.0, Math.cos(a) * 6.4, 4.0, Math.sin(a) * 6.4, mats.woodRed, 8);
    }
    const ceil = new T.Mesh(new T.CylinderGeometry(8.4, 8.4, 0.5, 8), mats.dancheong); ceil.position.y = 6.2; ceil.rotation.y = PI / 8; pg.add(ceil);
    const roof1 = new T.Mesh(curvedRoof(21, 21, 3.4, { ridgeRatio: 0.06, ridgeDepth: 0.06, cornerLift: 1.2, cols: 8, rows: 4 }), mats.tile);
    roof1.position.y = 6.3; roof1.rotation.y = PI / 8; pg.add(roof1);
    const roof2 = new T.Mesh(curvedRoof(13, 13, 2.6, { ridgeRatio: 0.04, ridgeDepth: 0.04, cornerLift: 0.8, cols: 8, rows: 4 }), mats.tile);
    roof2.position.y = 9.6; roof2.rotation.y = PI / 8; pg.add(roof2);
    cyl(pg, 0.25, 0.45, 1.6, 0, 12.6, 0, mats.gold, 8);
    sphere(pg, 0.55, 0, 13.5, 0, mats.gold, 10, 8);
    // 전망대 데크 난간
    const rail = new T.Mesh(new T.TorusGeometry(34, 0.45, 6, 48), mats.steel); rail.rotation.x = PI / 2; rail.position.y = 2.4; g.add(rail);
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * PI * 2;
      cyl(g, 0.16, 0.16, 2.2, Math.cos(a) * 34, 1.2, Math.sin(a) * 34, mats.steel, 6);
    }
    group.add(g);
    views.namsan = { pos: [x + 190, y0 + 110, z + 260], target: [x, y0 + 150, z], fov: 58 };
  }

  /* ==================== 3. 광화문 · 경복궁 · 근정전 · 광장 ==================== */
  function buildGwanghwamun() {
    const { x, z } = loc('gwanghwamun');
    const y0 = terrainHeight(x, z);
    const g = new T.Group(); g.name = 'gwanghwamun'; g.position.set(x, y0, z);
    // 석축 기단 (성벽)
    box(g, 58, 8.8, 15, 0, 4.4, 0, mats.granite);
    box(g, 60, 1.0, 17, 0, 9.0, 0, mats.graniteDark);
    // 성벽 가로 줄눈
    for (let k = 1; k < 5; k++) box(g, 58.2, 0.12, 15.2, 0, k * 1.8, 0, mats.graniteDark);
    // 성벽 여장(담장)
    for (const s of [-1, 1]) {
      box(g, 22, 1.1, 1.1, s * 17, 10.2, 7.1, mats.granite);
      box(g, 22, 1.1, 1.1, s * 17, 10.2, -7.1, mats.granite);
    }
    // 홍예문 3개 (가운데가 큼) + 아치 테두리
    const opening = (ox, w, h) => {
      for (const face of [1, -1]) {
        const zf = face * 7.56;
        const shape = new T.Shape();
        shape.moveTo(-w / 2, 0);
        shape.lineTo(-w / 2, h - w / 2);
        shape.absarc(0, h - w / 2, w / 2, PI, 0, true);
        shape.lineTo(w / 2, 0); shape.closePath();
        const m = new T.Mesh(new T.ShapeGeometry(shape, 16), mats.dark);
        m.position.set(ox, 0.15, zf); if (face === -1) m.rotation.y = PI;
        if (face === 1) g.add(m); else g.add(m);
      }
      for (const face of [1, -1]) {
        const ring = new T.Mesh(new T.TorusGeometry(w / 2 + 0.35, 0.42, 8, 20, PI), mats.graniteDark);
        ring.position.set(ox, h - w / 2, face * 7.6);
        g.add(ring);
      }
    };
    opening(0, 8.6, 7.4); opening(-16, 6.2, 6.2); opening(16, 6.2, 6.2);
    // 해태 조각상 (좌우)
    for (const s of [-1, 1]) {
      const hg = new T.Group(); hg.position.set(s * 24, 0.2, 10.2); g.add(hg);
      box(hg, 3.4, 1.4, 3.4, 0, 0.7, 0, mats.graniteDark);
      const bodyM = new T.Mesh(new T.SphereGeometry(1, 14, 10), mats.graniteDark); bodyM.scale.set(1.25, 1.55, 1.7); bodyM.position.set(0, 2.7, -0.2); hg.add(bodyM);
      sphere(hg, 0.95, 0, 4.2, 0.85, mats.graniteDark, 14, 10);
      box(hg, 0.9, 0.55, 1.0, 0, 3.8, 1.5, mats.graniteDark);
      for (const es of [-1, 1]) { cone(hg, 0.28, 0.7, es * 0.55, 5.0, 0.7, mats.graniteDark, 6); }
      for (const ss of [-1, 1]) box(hg, 0.55, 1.2, 0.6, ss * 1.0, 2.4, 0.9, mats.graniteDark);
    }
    // 문루(2층 누각)
    const colY = 9.5;
    for (let k = 0; k < 6; k++) {
      const cx = -20 + k * 8;
      for (const zz of [-5.2, 5.2]) cyl(g, 0.42, 0.46, 4.6, cx, colY + 2.3, zz, mats.woodRed, 10);
    }
    box(g, 46, 0.5, 11.4, 0, colY + 4.6, 0, mats.woodDark);
    // 문루 벽판·창살
    for (let k = 0; k < 5; k++) {
      const px = -16 + k * 8;
      box(g, 6.4, 3.2, 0.25, px, colY + 2.2, -5.2, k % 2 === 0 ? mats.dancheong : mats.woodBrown);
      box(g, 6.4, 3.2, 0.25, px, colY + 2.2, 5.2, k % 2 === 0 ? mats.dancheong : mats.woodBrown);
    }
    // 단청 도리·평방 (청록·파랑·붉은 띠)
    box(g, 48, 0.55, 12.4, 0, colY + 4.95, 0, mats.dancheong);
    box(g, 48.6, 0.35, 13.2, 0, colY + 5.35, 0, mats.dancheongBlue);
    box(g, 49.2, 0.3, 13.8, 0, colY + 5.65, 0, M(0xa8372b, { rough: 0.7 }));
    // 공포(브래킷) 장식
    for (let k = 0; k < 24; k++) {
      const bx = -23 + k * 2;
      for (const zz of [-6.6, 6.6]) box(g, 0.7, 0.55, 1.0, bx, colY + 5.95, zz, mats.dancheongBlue);
    }
    // 1층 지붕
    addRoof(g, 64, 20, 4.3, 0, colY + 6.2, 0, mats.tile, { ridgeRatio: 0.58, ridgeDepth: 0.1, cornerLift: 1.5 });
    // 2층 누각
    const y2 = colY + 9.4;
    box(g, 40, 0.5, 8.4, 0, y2, 0, mats.woodDark);
    for (let k = 0; k < 5; k++) {
      const cx = -16 + k * 8;
      for (const zz of [-3.6, 3.6]) cyl(g, 0.34, 0.38, 3.3, cx, y2 + 1.65, zz, mats.woodRed, 10);
    }
    box(g, 41, 0.5, 9.4, 0, y2 + 3.3, 0, mats.dancheong);
    box(g, 42, 0.3, 10.0, 0, y2 + 3.65, 0, mats.dancheongBlue);
    for (let k = 0; k < 18; k++) for (const zz of [-4.8, 4.8]) box(g, 0.6, 0.5, 0.8, -20 + k * 2.4, y2 + 3.95, zz, mats.dancheongBlue);
    addRoof(g, 54, 15.5, 5.4, 0, y2 + 4.2, 0, mats.tileDark, { ridgeRatio: 0.5, ridgeDepth: 0.08, cornerLift: 1.9 });
    // 궁장(경복궁 담장) — 좌우로 뻗음
    for (const s of [-1, 1]) {
      box(g, 150, 4.6, 2.2, s * 104, 2.3, 0, M(0x9b6a55, { rough: 0.9 }));
      box(g, 152, 1.5, 3.2, s * 104, 5.2, 0, mats.tileDark);
      box(g, 150, 1.0, 2.5, s * 104, 0.5, 0, mats.granite);
    }
    group.add(g);

    // ---- 경복궁 내부: 근정문·근정전 (북쪽) ----
    const px = x, pz = z - 150;
    const py = terrainHeight(px, pz);
    const p = new T.Group(); p.name = 'gyeongbokgung'; p.position.set(px, py, pz);
    // 흥례문 (문루) — 간단히
    const hg = new T.Group(); hg.position.set(0, 0, 40); p.add(hg);
    box(hg, 30, 6, 10, 0, 3, 0, mats.granite);
    for (let k = 0; k < 5; k++) for (const zz of [-3.2, 3.2]) cyl(hg, 0.32, 0.36, 4, -10 + k * 5, 8, zz, mats.woodRed, 8);
    box(hg, 31, 0.5, 8, 0, 10.2, 0, mats.dancheong);
    addRoof(hg, 38, 15, 4.2, 0, 10.5, 0, mats.tileDark, { ridgeRatio: 0.5, cornerLift: 1.3 });
    // 근정전 월대 (2단 석조 기단 + 난간 + 계단)
    const base1 = 64, dep1 = 48, h1 = 2.6;
    box(p, base1, h1, dep1, 0, h1 / 2, 0, mats.stoneLight);
    box(p, base1 - 12, h1, dep1 - 10, 0, h1 + h1 / 2, 0, mats.stoneLight);
    const topY = h1 * 2;
    // 월대 난간 (기둥 + 가로대)
    for (let k = 0; k < 22; k++) {
      for (const zz of [-dep1 / 2 + 0.5, dep1 / 2 - 0.5]) {
        cyl(p, 0.18, 0.22, 1.1, -base1 / 2 + 1.5 + k * 2.9, h1 + 0.55, zz, mats.stoneLight, 6);
      }
    }
    for (const zz of [-dep1 / 2 + 0.5, dep1 / 2 - 0.5]) box(p, base1 - 2, 0.22, 0.3, 0, h1 + 0.95, zz, mats.stoneLight);
    for (let k = 0; k < 16; k++) {
      for (const xx of [-base1 / 2 + 0.5, base1 / 2 - 0.5]) cyl(p, 0.18, 0.22, 1.1, xx, h1 + 0.55, -dep1 / 2 + 2 + k * 2.9, mats.stoneLight, 6);
    }
    // 앞 계단 (3개 출입구)
    for (const sx of [-14, 0, 14]) {
      for (let st = 0; st < 7; st++) {
        box(p, sx === 0 ? 11 : 7, 0.4, 1.2, sx, topY - 0.2 - st * 0.72, dep1 / 2 + 0.6 + st * 1.1, mats.graniteDark);
      }
    }
    // 근정전 본체 — 화강암 기둥 16개 + 목조 전각 + 2층 팔작지붕
    const hallY = topY + 0.4;
    const hallW = 34, hallD = 19;
    for (let k = 0; k < 6; k++) {
      for (const zz of [-hallD / 2, 0, hallD / 2]) {
        if (zz === 0 && k % 2 === 1) continue;
        cyl(p, 0.62, 0.7, 8.2, -hallW / 2 + k * (hallW / 5), hallY + 4.1, zz, mats.woodRed, 12);
      }
    }
    for (let k = 0; k < 4; k++) {
      for (const xx of [-hallW / 2, hallW / 2]) cyl(p, 0.62, 0.7, 8.2, xx, hallY + 4.1, -hallD / 2 + 3.2 + k * 4.2, mats.woodRed, 12);
    }
    // 벽체 — 문살/판문
    box(p, hallW - 1.2, 6.6, 0.4, 0, hallY + 3.3, hallD / 2 - 0.1, mats.dancheong);
    box(p, hallW - 1.2, 6.6, 0.4, 0, hallY + 3.3, -hallD / 2 + 0.1, mats.dancheong);
    box(p, 0.4, 6.6, hallD - 1.2, hallW / 2 - 0.2, hallY + 3.3, 0, mats.dancheong);
    box(p, 0.4, 6.6, hallD - 1.2, -hallW / 2 + 0.2, hallY + 3.3, 0, mats.dancheong);
    // 문 살 창 격자 (앞면)
    for (let k = 0; k < 5; k++) {
      const dx = -hallW / 2 + 3.4 + k * ((hallW - 6.8) / 4);
      box(p, 4.4, 2.4, 0.14, dx, hallY + 2.6, hallD / 2 + 0.12, mats.woodBrown);
      for (let j = 0; j < 5; j++) box(p, 0.1, 2.3, 0.05, dx - 1.8 + j * 0.9, hallY + 2.6, hallD / 2 + 0.22, mats.woodDark);
    }
    // 단청 도리·공포
    box(p, hallW + 2.5, 0.65, hallD + 2.5, 0, hallY + 8.4, 0, mats.dancheong);
    box(p, hallW + 3.2, 0.4, hallD + 3.2, 0, hallY + 8.9, 0, mats.dancheongBlue);
    box(p, hallW + 3.8, 0.34, hallD + 3.8, 0, hallY + 9.3, 0, M(0xa8372b, { rough: 0.7 }));
    for (let k = 0; k < 20; k++) for (const zz of [-hallD / 2 - 1.9, hallD / 2 + 1.9]) box(p, 0.7, 0.55, 1.1, -hallW / 2 - 1 + k * ((hallW + 2) / 19), hallY + 9.65, zz, mats.dancheongBlue);
    // 하층 지붕 (부연)
    addRoof(p, hallW + 20, hallD + 18, 3.6, 0, hallY + 9.9, 0, mats.tileDark, { ridgeRatio: 0.72, ridgeDepth: 0.55, cornerLift: 1.8, ornaments: false });
    // 상층 지붕 (팔작지붕)
    addRoof(p, hallW + 12, hallD + 9, 7.2, 0, hallY + 12.6, 0, mats.tileDark, { ridgeRatio: 0.52, ridgeDepth: 0.07, cornerLift: 2.3 });
    // 용마루 취두(큰 장식)
    box(p, 2.2, 2.4, 1.0, (hallW + 12) * 0.26, hallY + 12.6 + 7.2 + 1.3, 0, mats.tileDark);
    box(p, 2.2, 2.4, 1.0, -(hallW + 12) * 0.26, hallY + 12.6 + 7.2 + 1.3, 0, mats.tileDark);
    // 행각(회랑) — 좌우·뒤 담장
    for (const sx of [-1, 1]) {
      box(p, 5, 4.2, 70, sx * 40, 2.1, 10, mats.woodRed);
      box(p, 6.4, 0.5, 72, sx * 40, 4.5, 10, mats.dancheong);
      addRoof(p, 7.6, 74, 2.2, sx * 40, 4.8, 10, mats.tileDark, { ridgeRatio: 0.5, ridgeDepth: 0.15, cornerLift: 0.7, ornaments: false });
    }
    // 앞마당 흙바닥
    const yard = new T.Mesh(new T.PlaneGeometry(86, 150), M(0xcbbfa5, { rough: 0.95 }));
    yard.rotation.x = -PI / 2; yard.position.set(0, 0.08, 20); p.add(yard);
    group.add(p);

    // ---- 광화문광장 (남쪽 · 세종대로 동측/서측 차도 사이 18.7m 폭) ----
    const plazaZ = z + 142; // between gate and city hall
    const pl = new T.Group(); pl.name = 'gwanghwamun-plaza';
    pl.position.set(x, terrainHeight(x, plazaZ), plazaZ);
    const pg = new T.Mesh(new T.PlaneGeometry(18.4, 258), M(0xc3bfb4, { rough: 0.92 }));
    pg.rotation.x = -PI / 2; pg.position.y = 0.1; pl.add(pg);
    // 잔디 정원 · 꽃화단 · 중앙 석판 산책로
    const flowerPink = M(0xe8618c, { rough: 0.7 }), flowerYellow = M(0xf2c84a, { rough: 0.7 }), flowerWhite = M(0xf5f0e4, { rough: 0.7 });
    for (const s of [-1, 1]) {
      const gr = new T.Mesh(new T.PlaneGeometry(3.3, 244), mats.grass);
      gr.rotation.x = -PI / 2; gr.position.set(s * 6.75, 0.14, 0); pl.add(gr);
      // 잔디 경계석
      const gl = new T.Mesh(new T.BoxGeometry(0.14, 0.12, 244), mats.granite);
      gl.position.set(s * 5.06, 0.16, 0); pl.add(gl);
      const gr2 = new T.Mesh(new T.BoxGeometry(0.14, 0.12, 244), mats.granite);
      gr2.position.set(s * 8.44, 0.16, 0); pl.add(gr2);
    }
    const walk = new T.Mesh(new T.PlaneGeometry(2.6, 264), M(0xa9a59a, { rough: 0.9 }));
    walk.rotation.x = -PI / 2; walk.position.set(0, 0.13, 0); pl.add(walk);
    for (const s of [-1, 1]) { // 산책로 경계 화강암 띠
      const wb = new T.Mesh(new T.BoxGeometry(0.16, 0.11, 264), mats.granite);
      wb.position.set(s * 1.38, 0.135, 0); pl.add(wb);
    }
    // ---- 광장 디테일 인스턴스 헬퍼 ----
    const hr = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    const dm = new T.Object3D(), dcol = new T.Color();
    function inst(geo, mat, list, useColor) {
      if (!list.length) return null;
      const im = new T.InstancedMesh(geo, mat, list.length);
      list.forEach((o, i) => {
        dm.position.set(o.x, o.y, o.z); dm.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
        dm.scale.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1);
        dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
        if (useColor) im.setColorAt(i, dcol.setHex(o.color));
      });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.frustumCulled = false; pl.add(im); return im;
    }
    const unitBox = new T.BoxGeometry(1, 1, 1);
    // ① 산책로 석판 줄눈 (가로 줄눈)
    const joints = [];
    for (let k = 0; k < 44; k++) joints.push({ x: 0, y: 0.136, z: -127 + k * 6.0, sx: 2.6, sy: 0.012, sz: 0.055 });
    inst(unitBox, M(0x8b877c, { rough: 0.94 }), joints);

    // ② 꽃화단 — 화강암 경계석 + 흙 + 관목 + 꽃 (InstancedMesh 4회 드로우)
    const bedCurb = [], bedSoil = [], bedShrub = [], bedFlower = [];
    const bedZs = []; for (let k = 0; k < 26; k++) bedZs.push(-118 + k * 9.2);
    const shrubCols = [0x3c6b38, 0x4b7d41, 0x578a49, 0x35603a, 0x4f7a3c];
    const fcols = [0xe8618c, 0xf2c84a, 0xf7f2e6, 0xb678d8, 0xff8a5c, 0xf06a5a];
    bedZs.forEach((bz, k) => {
      for (const s of [-1, 1]) {
        const cx = s * 4.48, L = 4.1, Wd = 1.18, h = 0.30, y0 = 0.14;
        // 경계석 4변
        addObstacle(x + cx - Wd / 2, x + cx + Wd / 2, plazaZ + bz - L / 2, plazaZ + bz + L / 2, 0.62);
        bedCurb.push({ x: cx - Wd / 2 + 0.055, y: y0 + h / 2, z: bz, sx: 0.11, sy: h, sz: L });
        bedCurb.push({ x: cx + Wd / 2 - 0.055, y: y0 + h / 2, z: bz, sx: 0.11, sy: h, sz: L });
        bedCurb.push({ x: cx, y: y0 + h / 2, z: bz - L / 2 + 0.055, sx: Wd - 0.22, sy: h, sz: 0.11 });
        bedCurb.push({ x: cx, y: y0 + h / 2, z: bz + L / 2 - 0.055, sx: Wd - 0.22, sy: h, sz: 0.11 });
        // 흙
        bedSoil.push({ x: cx, y: y0 + 0.11, z: bz, sx: Wd - 0.22, sy: 0.22, sz: L - 0.22 });
        // 관목 4개
        for (let i = 0; i < 4; i++) {
          const zz = bz - L / 2 + 0.65 + i * (L - 1.3) / 3;
          const xx = cx + (hr(k * 13 + i + s * 7) - 0.5) * 0.34;
          bedShrub.push({ x: xx, y: y0 + 0.31, z: zz, sx: 0.27 + hr(k + i * 3 + s) * 0.10, sy: 0.22 + hr(k * 2 + i) * 0.08, sz: 0.34 + hr(i * 5 + k + s) * 0.10, ry: hr(k * 3 + i) * 6.28, color: shrubCols[(i + k + (s > 0 ? 1 : 0)) % shrubCols.length] });
        }
        // 꽃 16송이
        for (let i = 0; i < 16; i++) {
          const zz = bz - L / 2 + 0.35 + hr(k * 31 + i * 7 + s * 3) * (L - 0.7);
          const xx = cx + (hr(k * 17 + i * 3 + s * 11) - 0.5) * (Wd - 0.42);
          bedFlower.push({ x: xx, y: y0 + 0.42 + hr(i * 3 + k + s) * 0.18, z: zz, s: 0.055 + hr(k + i * 5) * 0.032, color: fcols[(i + k + (s > 0 ? 1 : 0)) % fcols.length] });
        }
      }
    });
    inst(unitBox, M(0xc9c5b9, { rough: 0.86 }), bedCurb);
    inst(unitBox, M(0x4a382a, { rough: 0.96 }), bedSoil);
    inst(new T.SphereGeometry(1, 10, 7), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), bedShrub, true);
    inst(new T.IcosahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, emissive: 0x1a0a10, emissiveIntensity: 0.25 }), bedFlower, true);

    // ③ 벤치 — 나무 슬랫 6 + 금속 프레임 4 (인스턴스)
    const benchWood = [], benchMetal = [];
    for (let k = 0; k < 10; k++) {
      const bz = -112 + k * 25;
      for (const s of [-1, 1]) {
        const cx = s * 3.12, y0 = 0.14;
        addObstacle(x + cx - 0.34, x + cx + 0.34, plazaZ + bz - 0.84, plazaZ + bz + 0.84, 0.85);
        // 좌판 슬랫 4 (zx=깊이, z=길이 1.55)
        for (let i = 0; i < 4; i++) benchWood.push({ x: cx + (-0.19 + i * 0.125), y: y0 + 0.42, z: bz, sx: 0.10, sy: 0.038, sz: 1.55 });
        // 등받이 슬랫 2
        benchWood.push({ x: cx + s * 0.275, y: y0 + 0.64, z: bz, sx: 0.045, sy: 0.105, sz: 1.55, rz: -s * 0.16 });
        benchWood.push({ x: cx + s * 0.315, y: y0 + 0.79, z: bz, sx: 0.045, sy: 0.105, sz: 1.55, rz: -s * 0.16 });
        // 금속 다리·등받이 기둥 (z=±0.62)
        for (const zz of [bz - 0.62, bz + 0.62]) {
          benchMetal.push({ x: cx + s * 0.02, y: y0 + 0.20, z: zz, sx: 0.50, sy: 0.40, sz: 0.055 });
          benchMetal.push({ x: cx + s * 0.29, y: y0 + 0.60, z: zz, sx: 0.05, sy: 0.52, sz: 0.05, rz: -s * 0.16 });
        }
      }
    }
    inst(unitBox, M(0x8a5a34, { rough: 0.78 }), benchWood);
    inst(unitBox, mats.steel, benchMetal);

    // ④ 광장 가로등 — 기둥 + 발광 랜턴 + 상부 캡
    const lampPoles = [], lampHeads = [], lampCaps = [];
    for (let k = 0; k < 10; k++) {
      const lz = -122 + k * 27;
      for (const s of [-1, 1]) {
        const lx = s * 8.72, y0 = 0.14;
        addObstacle(x + lx - 0.14, x + lx + 0.14, plazaZ + lz - 0.14, plazaZ + lz + 0.14, 0.5);
        lampPoles.push({ x: lx, y: y0 + 2.15, z: lz, sx: 1, sy: 1, sz: 1 });
        lampHeads.push({ x: lx, y: y0 + 4.50, z: lz, sx: 1, sy: 1, sz: 1 });
        lampCaps.push({ x: lx, y: y0 + 4.78, z: lz, sx: 1, sy: 1, sz: 1 });
      }
    }
    const plazaPoleGeo = new T.CylinderGeometry(0.055, 0.085, 4.3, 8); plazaPoleGeo.translate(0, 0, 0);
    inst(plazaPoleGeo, mats.dark, lampPoles);
    const plazaLampMat = nm(M(0xfff4d8, { emissive: 0xffe0a0, ei: 0.45, rough: 0.4 }), 1.7);
    inst(new T.SphereGeometry(0.23, 12, 9), plazaLampMat, lampHeads);
    const capGeo = new T.ConeGeometry(0.30, 0.22, 10);
    inst(capGeo, mats.dark, lampCaps);
    // 랜턴 받침 링
    const rings = []; lampPoles.forEach((p) => rings.push({ x: p.x, y: p.y + 2.14, z: p.z, sx: 1, sy: 1, sz: 1 }));
    inst(new T.CylinderGeometry(0.10, 0.13, 0.08, 8), mats.dark, rings);

    // ⑤ 광장 가로수 — 잔디밭 소형 정원수 (줄기 + 잎 2단)
    const treeTrunks = [], treeFoliage = [];
    for (let k = 0; k < 16; k++) {
      const tz = -119 + k * 15.9;
      for (const s of [-1, 1]) {
        const tx = s * 6.75 + (hr(k * 7 + s) - 0.5) * 0.5, y0 = 0.14;
        const sc = 0.82 + hr(k * 3 + s * 5) * 0.35;
        addObstacle(x + tx - 0.24, x + tx + 0.24, plazaZ + tz - 0.24, plazaZ + tz + 0.24, 0.4);
        treeTrunks.push({ x: tx, y: y0 + 1.05 * sc, z: tz, sx: sc, sy: sc, sz: sc });
        treeFoliage.push({ x: tx, y: y0 + 2.45 * sc, z: tz, sx: 1.15 * sc, sy: 1.05 * sc, sz: 1.15 * sc, ry: hr(k + s) * 6.28, color: shrubCols[(k + (s > 0 ? 1 : 0)) % shrubCols.length] });
        treeFoliage.push({ x: tx + 0.2 * sc, y: y0 + 3.05 * sc, z: tz - 0.1 * sc, sx: 0.78 * sc, sy: 0.80 * sc, sz: 0.78 * sc, ry: hr(k * 2 + s) * 6.28, color: shrubCols[(k + 2 + (s > 0 ? 1 : 0)) % shrubCols.length] });
        treeFoliage.push({ x: tx - 0.25 * sc, y: y0 + 2.15 * sc, z: tz + 0.22 * sc, sx: 0.70 * sc, sy: 0.66 * sc, sz: 0.72 * sc, ry: hr(k * 5 + s) * 6.28, color: shrubCols[(k + 3) % shrubCols.length] });
      }
    }
    const trunkGeo = new T.CylinderGeometry(0.075, 0.12, 2.1, 7);
    inst(trunkGeo, M(0x5b4331, { rough: 0.92 }), treeTrunks);
    inst(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), treeFoliage, true);
    // 세종대왕 동상 (남쪽 끝?) — 광장 중앙 북쪽(광화문 가까이)
    addObstacle(x - 3.2, x + 3.2, plazaZ - 22.3, plazaZ - 17.7, 2.6);
    const sej = new T.Group(); sej.position.set(0, 0.15, -20); pl.add(sej);
    box(sej, 6.2, 2.4, 4.4, 0, 1.2, 0, mats.granite);
    box(sej, 5.2, 0.5, 3.6, 0, 2.65, 0, mats.graniteDark);
    // 좌상: 옥좌 + 임금
    box(sej, 3.4, 1.5, 2.2, 0, 3.6, -0.5, mats.bronze);
    box(sej, 3.6, 2.6, 0.7, 0, 4.2, -1.35, mats.bronze);
    const robe = new T.Mesh(new T.CylinderGeometry(0.9, 1.95, 3.0, 14), mats.bronze); robe.position.set(0, 5.1, -0.1); sej.add(robe);
    // 소매·무릎 옷자락
    for (const s of [-1, 1]) { const knee = new T.Mesh(new T.SphereGeometry(0.62, 12, 8), mats.bronze); knee.scale.set(1.25, 0.55, 1.4); knee.position.set(s * 1.15, 3.95, 0.65); sej.add(knee); }
    sphere(sej, 0.88, 0, 6.6, -0.1, mats.bronze, 14, 10); // 어깨
    sphere(sej, 0.6, 0, 7.55, -0.05, mats.bronze, 14, 10); // 머리
    cyl(sej, 0.74, 0.78, 0.28, 0, 7.98, -0.05, mats.gold, 12); // 익선관
    box(sej, 0.95, 0.34, 0.8, 0, 8.16, -0.15, mats.gold);
    // 펼친 책과 손
    box(sej, 2.1, 0.2, 1.3, 0, 5.15, 1.1, mats.bronze);
    for (const s of [-1, 1]) { const arm = new T.Mesh(new T.CylinderGeometry(0.3, 0.38, 1.8, 8), mats.bronze); arm.position.set(s * 1.2, 5.55, 0.5); arm.rotation.x = 0.9; arm.rotation.z = s * 0.25; sej.add(arm); }
    // 이순신 장군 동상
    const yi = new T.Group(); yi.position.set(0, 0.15, 78); pl.add(yi);
    box(yi, 4.0, 3.0, 4.0, 0, 1.5, 0, mats.granite);
    box(yi, 3.2, 0.5, 3.2, 0, 3.25, 0, mats.graniteDark);
    const yb = new T.Mesh(new T.CylinderGeometry(1.15, 1.5, 4.4, 14), mats.bronze); yb.position.set(0, 5.75, 0); yi.add(yb);
    sphere(yi, 1.25, 0, 8.0, 0, mats.bronze, 14, 10); // 갑옷 상체
    for (const s of [-1, 1]) { const arm = new T.Mesh(new T.CylinderGeometry(0.32, 0.4, 2.4, 8), mats.bronze); arm.position.set(s * 1.4, 7.6, 0.2); arm.rotation.z = s * 0.35; yi.add(arm); }
    sphere(yi, 0.72, 0, 9.4, 0.05, mats.bronze, 14, 10);
    cyl(yi, 1.05, 1.0, 0.55, 0, 9.9, 0.05, mats.bronze, 14); // 투구
    cone(yi, 0.35, 0.7, 0, 10.6, 0.05, mats.gold, 8);
    // 장검 (세로로 꽂은 검)
    box(yi, 0.22, 6.2, 0.12, 1.95, 5.0, 0.6, mats.gold);
    box(yi, 0.9, 0.16, 0.2, 1.95, 8.0, 0.6, mats.gold);
    group.add(pl);
    views.gwanghwamun = { pos: [x + 72, y0 + 34, z + 152], target: [x - 2, y0 + 20, z - 20], fov: 58 };
    views.geunjeongjeon = { pos: [px + 52, py + 30, pz + 86], target: [px, py + 22, pz], fov: 58 };
  }

  /* ==================== 4. 63빌딩 (여의도) ==================== */
  function build63() {
    const { x, z, y0 } = loc('b63');
    const g = new T.Group(); g.name = 'building-63'; g.position.set(x, y0, z);
    const ct = towerCurtainTextures('b63');
    const glass = new T.MeshStandardMaterial({
      map: cloneTex(ct.map, 3, 8), emissiveMap: cloneTex(ct.emissive, 3, 8), emissive: 0xffffff,
      emissiveIntensity: 0.15, color: 0xffe7a8, roughness: 0.14, metalness: 0.82,
    });
    nm(glass, 1.15);
    // 사다리꼴 황금 유리 프리즘 (밑변 넓고 위로 살짝 좁아지는 경사 외피 + 모서리 면)
    const levels = [];
    const H = 225;
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      levels.push({ y: t * H, w: 44 - t * 8, d: 30 - t * 5 });
    }
    const pos = [], uv = [], idx = [];
    const ring = (y, w, d) => [[-w / 2, y, d / 2], [w / 2, y, d / 2], [w / 2, y, -d / 2], [-w / 2, y, -d / 2]];
    for (let i = 0; i < levels.length - 1; i++) {
      const a = ring(levels[i].y, levels[i].w, levels[i].d), b = ring(levels[i + 1].y, levels[i + 1].w, levels[i + 1].d);
      for (let s = 0; s < 4; s++) {
        const s2 = (s + 1) % 4;
        const base = pos.length / 3;
        const u0 = s / 4, u1 = (s + 1) / 4, v0 = levels[i].y / H, v1 = levels[i + 1].y / H;
        pos.push(...a[s], ...a[s2], ...b[s2], ...b[s]);
        uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    g.add(new T.Mesh(geo, glass));
    // 모서리 금속 필라스터
    for (const s of [-1, 1]) for (const zz of [-1, 1]) {
      const pil = new T.Mesh(new T.CylinderGeometry(0.85, 1.2, H, 8), mats.gold);
      pil.position.set(s * 19.5, H / 2, zz * 13.5); g.add(pil);
    }
    // 상부 설비층 + 첨탑
    box(g, 34, 10, 24, 0, H + 5, 0, mats.concreteWhite);
    box(g, 26, 6, 18, 0, H + 13, 0, mats.concrete);
    cyl(g, 1.6, 2.6, 16, 0, H + 24, 0, mats.steel, 10);
    sphere(g, 0.9, 0, H + 33, 0, mats.beacon, 8, 6);
    // LED 외피 모서리 스트립
    for (const s of [-1, 1]) for (const zz of [-1, 1]) {
      box(g, 0.5, H * 0.94, 0.5, s * 20.8, H * 0.47, zz * 14.4, mats.neonWarm);
    }
    // 63스퀘어 포디움 + 수변 광장
    box(g, 78, 17, 52, -8, 8.5, 14, new T.MeshStandardMaterial({ map: cloneTex(towerCurtainTextures('landmark').map, 3, 1), emissiveMap: cloneTex(towerCurtainTextures('landmark').emissive, 3, 1), emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.4, color: 0xd8d2c0 }));
    box(g, 80, 1.2, 54, -8, 17.4, 14, mats.concreteWhite);
    // 수변 분수
    const pool = new T.Mesh(new T.CircleGeometry(11, 24), mats.water); pool.rotation.x = -PI / 2; pool.position.set(52, 0.35, 44); g.add(pool);
    const rim = new T.Mesh(new T.TorusGeometry(11.2, 0.45, 8, 26), mats.granite); rim.rotation.x = PI / 2; rim.position.set(52, 0.45, 44); g.add(rim);
    group.add(g);
    views.b63 = { pos: [x + 118, y0 + 86, z + 148], target: [x, y0 + 116, z], fov: 58 };
  }

  /* ==================== 5. 국회의사당 (여의도) ==================== */
  function buildAssembly() {
    const { x, z, y0 } = loc('assembly');
    const g = new T.Group(); g.name = 'national-assembly'; g.position.set(x, y0, z);
    const facade = new T.MeshStandardMaterial({ map: cloneTex(towerCurtainTextures('landmark').map, 5, 1.6), emissiveMap: cloneTex(towerCurtainTextures('landmark').emissive, 5, 1.6), emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.6, metalness: 0.2, color: 0xc9c6bb });
    nm(facade, 0.8);
    // 기단 · 계단
    box(g, 104, 3.2, 52, 0, 1.6, 0, mats.granite);
    for (let st = 0; st < 5; st++) box(g, 40, 0.55, 1.6, 0, 2.8 - st * 0.55, 28 + st * 1.4, mats.graniteDark);
    const by = 3.2;
    // 본체 (후면) — 돌 벽 + 창
    box(g, 78, 16.5, 26, 0, by + 8.25, -6, facade);
    // 전면 화강암 열주 24개
    for (let k = 0; k < 24; k++) {
      const cx = -36.1 + k * (72.2 / 23);
      cyl(g, 1.15, 1.28, 15.5, cx, by + 7.75, 14, mats.concreteWhite, 14);
      cyl(g, 1.5, 1.5, 0.65, cx, by + 0.33, 14, mats.granite, 14);
      cyl(g, 1.55, 1.3, 0.7, cx, by + 15.3, 14, mats.concreteWhite, 14);
    }
    // 측면 열주
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
      cyl(g, 1.15, 1.28, 15.5, s * 37, by + 7.75, 8 - k * 7, mats.concreteWhite, 14);
    }
    // 엔타블러처(상인방) + 지붕
    box(g, 82, 3.4, 32, 0, by + 17.3, 0, mats.concreteWhite);
    box(g, 84, 1.0, 34, 0, by + 19.4, 0, mats.granite);
    // 중앙 현관(청동 문)
    for (let k = 0; k < 6; k++) box(g, 3.2, 11.5, 0.5, -10 + k * 4, by + 6, 7.3, M(0x7a6a48, { rough: 0.45, metal: 0.6 }));
    // 좌우 날개동
    for (const s of [-1, 1]) {
      box(g, 30, 13, 34, s * 58, by + 6.5, -10, facade);
      box(g, 31, 1.2, 35, s * 58, by + 13.4, -10, mats.concreteWhite);
      for (let k = 0; k < 5; k++) box(g, 1.4, 12.5, 1.2, s * 44.5 + s * k * 6.6, by + 6.4, 7.2, mats.concreteWhite);
    }
    // 청동빛 돔 (24개 리브)
    const domeR = 20;
    const domeY = by + 19.8;
    const domeMat = mats.copper;
    const dome = new T.Mesh(new T.SphereGeometry(domeR, 32, 16, 0, PI * 2, 0, PI / 2), domeMat);
    dome.position.set(0, domeY, 0); dome.scale.y = 0.78; g.add(dome);
    cyl(g, domeR + 0.4, domeR + 1.4, 2.6, 0, domeY - 0.6, 0, mats.concreteWhite, 32);
    // 돔 리브 24개 (경선 튜브)
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * PI * 2;
      const pts = [];
      for (let j = 0; j <= 10; j++) {
        const th = (j / 10) * PI / 2;
        pts.push([Math.cos(a) * Math.cos(th) * (domeR + 0.25), domeY + Math.sin(th) * domeR * 0.78 + 0.12, Math.sin(a) * Math.cos(th) * (domeR + 0.25)]);
      }
      const curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)));
      g.add(new T.Mesh(new T.TubeGeometry(curve, 16, 0.34, 5, false), mats.copperDark));
    }
    // 돔 정상 채광창 + 국기 게양대
    cyl(g, 3.6, 4.6, 2.8, 0, domeY + domeR * 0.78 + 1.2, 0, mats.concreteWhite, 16);
    const lantern = new T.Mesh(new T.SphereGeometry(3.2, 16, 10, 0, PI * 2, 0, PI / 2), mats.copper); lantern.position.y = domeY + domeR * 0.78 + 2.6; lantern.scale.y = 0.8; g.add(lantern);
    cyl(g, 0.16, 0.2, 12, 0, domeY + domeR * 0.78 + 10.5, 0, mats.steel, 8);
    box(g, 4.4, 2.8, 0.12, 2.2, domeY + domeR * 0.78 + 14.4, 0, M(0xf2f2f2, { rough: 0.8 }));
    // 앞마당 잔디광장
    const lawn = new T.Mesh(new T.PlaneGeometry(130, 90), mats.grass);
    lawn.rotation.x = -PI / 2; lawn.position.set(0, 0.16, 76); g.add(lawn);
    const walk = new T.Mesh(new T.PlaneGeometry(24, 90), M(0xc8c4b8, { rough: 0.9 }));
    walk.rotation.x = -PI / 2; walk.position.set(0, 0.2, 76); g.add(walk);
    // 분수
    const fp = new T.Mesh(new T.CircleGeometry(9, 24), mats.water); fp.rotation.x = -PI / 2; fp.position.set(0, 0.25, 74); g.add(fp);
    const fpr = new T.Mesh(new T.TorusGeometry(9.2, 0.4, 8, 24), mats.granite); fpr.rotation.x = PI / 2; fpr.position.set(0, 0.35, 74); g.add(fpr);
    group.add(g);
    views.assembly = { pos: [x + 112, y0 + 42, z + 128], target: [x, y0 + 24, z], fov: 58 };
  }

  /* ==================== 6. DDP 동대문디자인플라자 ==================== */
  function buildDDP() {
    const { x, z, y0 } = loc('ddp');
    const g = new T.Group(); g.name = 'ddp'; g.position.set(x, y0, z);
    const alTex = cloneTex(aluminumPanelTexture(), 4, 2);
    const alu = new T.MeshStandardMaterial({ map: alTex, color: 0xffffff, roughness: 0.42, metalness: 0.32, emissive: 0x9adfff, emissiveIntensity: 0.08 });
    nm(alu, 0.55);
    const alu2 = new T.MeshStandardMaterial({ map: cloneTex(aluminumPanelTexture(), 3, 2), color: 0xf2f4f6, roughness: 0.46, metalness: 0.26, emissive: 0x9adfff, emissiveIntensity: 0.06, side: T.DoubleSide });
    nm(alu2, 0.5);
    // 유선형 곡면 볼륨 (구형·타원체 조합)
    const blob = (sc, pos, rot, mat = alu) => {
      const m = new T.Mesh(new T.SphereGeometry(1, 36, 22), mat);
      m.scale.set(...sc); m.position.set(...pos); m.rotation.set(...rot);
      g.add(m); return m;
    };
    blob([66, 14, 42], [0, 3, 0], [0, 0.22, 0], alu);            // 메인 쉘
    blob([44, 12, 26], [44, 4, 16], [0.05, 1.05, 0.1], alu2);     // 동측 튜브
    blob([34, 11, 22], [-46, 5, -6], [0.1, -0.55, -0.08], alu2);  // 서측 볼륨
    blob([30, 11, 14], [6, 6, -20], [0.28, 0.45, 0.18], alu);     // 기울어진 셸
    // 연결 터널 튜브 (토러스 아치)
    const tor = new T.Mesh(new T.TorusGeometry(24, 7.5, 14, 30, PI * 1.1), alu2);
    tor.position.set(22, 2, -2); tor.rotation.set(PI / 2, 0, 0.4); tor.scale.set(1, 1.15, 1); g.add(tor);
    // 야간 패널 점등 띠 (곡면을 감싸는 얇은 발광 스트립)
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * PI * 2 + 0.3;
      const r = 50 + (k % 2) * 8;
      const pts = [];
      for (let j = 0; j <= 8; j++) {
        const t = j / 8;
        const ang = t * PI;
        pts.push([Math.cos(a) * 12 + Math.cos(ang) * 26, 4 + Math.sin(ang) * 13, Math.sin(a) * 9 + Math.sin(ang * 2) * 8]);
      }
      tube(g, pts, 0.22, k % 2 ? mats.neonCyan : mats.neonPink, false, 22);
    }
    // 주변 광장 (타원형 은회색 광장) + 잔디 둔덕
    const plaza = new T.Mesh(new T.CircleGeometry(86, 48), M(0xbfc1be, { rough: 0.9 }));
    plaza.rotation.x = -PI / 2; plaza.position.y = 0.14; plaza.scale.set(1.15, 0.82, 1); g.add(plaza);
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * PI * 2 + 0.7;
      const mound = blob([16, 2.8, 10], [Math.cos(a) * 68, 0.3, Math.sin(a) * 48], [0, -a, 0], mats.grass);
    }
    group.add(g);
    views.ddp = { pos: [x + 95, y0 + 44, z + 108], target: [x, y0 + 7, z], fov: 58 };
  }

  /* ==================== 7. 서울시청 (신청사 + 구청사 + 서울광장) ==================== */
  function buildCityHall() {
    const { x, z, y0 } = loc('cityhall');
    const g = new T.Group(); g.name = 'seoul-cityhall'; g.position.set(x, y0, z);
    // --- 신청사: 파도처럼 휘어 오버행하는 유리 커튼월 ---
    const glassTex = cloneTex(waveGlassTexture(), 5, 2);
    const glass = new T.MeshStandardMaterial({ map: glassTex, emissiveMap: cloneTex(waveGlassTexture(), 5, 2), emissive: 0x9fd4ff, emissiveIntensity: 0.15, roughness: 0.14, metalness: 0.55, color: 0xdcecf7, side: T.DoubleSide });
    nm(glass, 1.0);
    const W = 68, H = 36, D = 36;
    const NU = 30, NT = 14;
    const frontZ = (u, t) => (10 * Math.pow(t, 1.85) + 3.0 * Math.sin(u * PI * 2.1 + 0.2) * t - 5.5 * Math.sin(u * PI) * Math.sin(t * PI) * 0);
    const pos = [], uv = [], idx = [];
    // 전면 곡면
    const base = 0;
    for (let j = 0; j <= NT; j++) for (let i = 0; i <= NU; i++) {
      const u = i / NU, t = j / NT;
      pos.push(-W / 2 + u * W, t * H, 14 + frontZ(u, t) - (t * t) * 4 * Math.sin(u * PI));
      uv.push(u * 2, t);
    }
    for (let j = 0; j < NT; j++) for (let i = 0; i < NU; i++) {
      const a = base + j * (NU + 1) + i, b = a + 1, c = a + NU + 1, dd = c + 1;
      idx.push(a, b, c, b, dd, c);
    }
    // 측면 (u=0 & u=1 곡면을 뒤 Z=-D/2까지 닫는 곡면)
    for (const side of [0, 1]) {
      const b2 = pos.length / 3;
      for (let j = 0; j <= NT; j++) for (let i = 0; i <= 6; i++) {
        const t = j / NT, q = i / 6;
        const xx = side === 0 ? -W / 2 : W / 2;
        const zf = 14 + frontZ(side, t) - (t * t) * 4 * Math.sin(side * PI);
        const z = zf + (-D / 2 - zf) * q;
        pos.push(xx, t * H * (1 - 0.04 * q), z); uv.push(q * 1.2, t);
      }
      for (let j = 0; j < NT; j++) for (let i = 0; i < 6; i++) {
        const a = b2 + j * 7 + i, b = a + 1, c = a + 7, dd = c + 1;
        if (side === 0) idx.push(a, c, b, b, c, dd); else idx.push(a, b, c, b, dd, c);
      }
    }
    // 지붕 (전면 상단을 뒤쪽까지 덮는 곡면)
    const b3 = pos.length / 3;
    for (let i = 0; i <= NU; i++) for (let q = 0; q <= 6; q++) {
      const u = i / NU, qq = q / 6;
      const zf = 14 + frontZ(u, 1) - 4 * Math.sin(u * PI);
      const z = zf + (-D / 2 - zf) * qq;
      pos.push(-W / 2 + u * W, H * (1 - 0.04 * qq) + Math.sin(u * PI) * 1.5, z);
      uv.push(u * 2, qq);
    }
    for (let i = 0; i < NU; i++) for (let q = 0; q < 6; q++) {
      const a = b3 + i * 7 + q, b = a + 1, c = a + 7, dd = c + 1;
      idx.push(a, b, c, b, dd, c);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const shell = new T.Mesh(geo, glass); g.add(shell);
    // 지붕 위 잔디 정원
    const roofG = new T.Mesh(new T.PlaneGeometry(56, 24), mats.grass);
    roofG.rotation.x = -PI / 2; roofG.position.set(0, H + 1.4, -10); g.add(roofG);
    // 유리 앞으로 휘는 흰색 수평 띠(층별 슬래브)
    for (let k = 1; k < 8; k++) {
      const t = k / 8;
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        pts.push([-W / 2 + u * W, t * H + 0.1, 14 + frontZ(u, t) - (t * t) * 4 * Math.sin(u * PI) + 0.35]);
      }
      tube(g, pts, 0.18, mats.white, false, 24);
    }
    // --- 구청사 (석조 역사 건물 + 시계탑 돔) ---
    const old = new T.Group(); old.position.set(-48, 0, 20); g.add(old);
    const stone = new T.MeshStandardMaterial({ map: cloneTex(waveGlassTexture(), 0.2, 0.2), color: 0xd2cabb, roughness: 0.85 });
    const oldTex = M(0xcfc6b6, { rough: 0.86 });
    box(old, 52, 17, 24, 0, 8.5, 0, oldTex);
    box(old, 54, 1.4, 26, 0, 17.6, 0, mats.granite);
    // 아치 창문열
    for (let f = 0; f < 2; f++) for (let k = 0; k < 9; k++) {
      box(old, 3.0, 4.2, 0.3, -22 + k * 5.5, 4.2 + f * 6.8, 12.15, mats.woodDark);
      box(old, 3.4, 0.5, 0.4, -22 + k * 5.5, 6.4 + f * 6.8, 12.2, mats.granite);
    }
    // 중앙 시계탑
    const tw = new T.Group(); tw.position.set(0, 17.8, 6); old.add(tw);
    box(tw, 11, 14, 11, 0, 7, 0, oldTex);
    box(tw, 12, 1.0, 12, 0, 14.2, 0, mats.granite);
    // 시계판 (4면)
    const clockTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const cx = c.getContext('2d');
      cx.fillStyle = '#f6f2e4'; cx.beginPath(); cx.arc(128, 128, 122, 0, PI * 2); cx.fill();
      cx.strokeStyle = '#333'; cx.lineWidth = 10; cx.stroke();
      cx.fillStyle = '#222'; cx.font = 'bold 28px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      for (let i = 1; i <= 12; i++) { const a = i / 12 * PI * 2; cx.fillText(String(i), 128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96); }
      cx.strokeStyle = '#1b1b1b'; cx.lineCap = 'round';
      cx.lineWidth = 12; cx.beginPath(); cx.moveTo(128, 128); cx.lineTo(128 + 52, 128 - 30); cx.stroke();
      cx.lineWidth = 8; cx.beginPath(); cx.moveTo(128, 128); cx.lineTo(128 - 20, 128 - 86); cx.stroke();
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
    })();
    const clockMat = new T.MeshStandardMaterial({ map: clockTex, roughness: 0.5, emissive: 0xfff0c8, emissiveMap: clockTex, emissiveIntensity: 0.1 });
    nm(clockMat, 0.35);
    for (const [dx, dz, ry] of [[0, 5.56, 0], [0, -5.56, PI], [5.56, 0, PI / 2], [-5.56, 0, -PI / 2]]) {
      const cl = new T.Mesh(new T.CircleGeometry(3.5, 24), clockMat);
      cl.position.set(dx, 9.5, dz); cl.rotation.y = ry; tw.add(cl);
    }
    // 돔 지붕 (청동) + 작은 첨탑
    const od = new T.Mesh(new T.SphereGeometry(6.6, 20, 12, 0, PI * 2, 0, PI / 2), mats.copper);
    od.position.set(0, 14.7, 0); od.scale.y = 0.85; tw.add(od);
    cyl(tw, 0.3, 0.5, 3.5, 0, 21.9, 0, mats.steel, 8);
    box(tw, 2.6, 1.5, 0.08, 1.1, 23.3, 0, M(0x2457c8, { rough: 0.7 }));
    // --- 서울광장 (앞마당 잔디 타원 + 분수) ---
    const plaza = new T.Mesh(new T.CircleGeometry(44, 40), mats.grass);
    plaza.rotation.x = -PI / 2; plaza.position.set(8, 0.15, 58); plaza.scale.set(1.55, 0.85, 1); g.add(plaza);
    const rim = new T.Mesh(new T.RingGeometry(43, 45, 48), M(0xbcb9b0, { rough: 0.9 }));
    rim.rotation.x = -PI / 2; rim.position.set(8, 0.13, 58); rim.scale.set(1.55, 0.85, 1); g.add(rim);
    const pool = new T.Mesh(new T.CircleGeometry(7, 24), mats.water);
    pool.rotation.x = -PI / 2; pool.position.set(8, 0.24, 58); g.add(pool);
    // 분수 물줄기
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * PI * 2;
      cyl(g, 0.08, 0.14, 4.5 + (k % 3), 8 + Math.cos(a) * 3.2, 2.4, 58 + Math.sin(a) * 3.2, new T.MeshBasicMaterial({ color: 0xcdeeff, transparent: true, opacity: 0.6 }), 5);
    }
    group.add(g);
    views.cityhall = { pos: [x + 62, y0 + 28, z + 118], target: [x + 2, y0 + 17, z + 8], fov: 58 };
  }

  /* ==================== 8. COEX · 무역센터 (삼성동) ==================== */
  function buildCoex() {
    const { x, z, y0 } = loc('coex');
    const g = new T.Group(); g.name = 'coex-trade-tower'; g.position.set(x, y0, z);
    const ct = towerCurtainTextures('landmark');
    const glassA = new T.MeshStandardMaterial({ map: cloneTex(ct.map, 4, 8), emissiveMap: cloneTex(ct.emissive, 4, 8), emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.18, metalness: 0.55, color: 0xc9e0f2 });
    const glassB = new T.MeshStandardMaterial({ map: cloneTex(ct.map, 4, 7), emissiveMap: cloneTex(ct.emissive, 4, 7), emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.2, metalness: 0.5, color: 0xbcd8e8 });
    nm(glassA, 0.95); nm(glassB, 0.95);
    // 무역센터 타워 (54층 · 228m)
    const tower = (ox, oz, H, w, d, mat, crownMat) => {
      const t = new T.Group(); t.position.set(ox, 0, oz); g.add(t);
      box(t, w, H, d, 0, H / 2, 0, mat);
      // 코너 수직 은색 핀
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(t, 2.0, H, 2.0, sx * (w / 2 - 0.4), H / 2, sz * (d / 2 - 0.4), mats.steel);
      // 상단 크라운 (계단식) + 첨탑
      box(t, w * 0.86, 6, d * 0.86, 0, H + 3, 0, crownMat || mats.steel);
      box(t, w * 0.6, 5, d * 0.6, 0, H + 8.5, 0, mats.concreteWhite);
      cyl(t, 0.8, 1.8, 18, 0, H + 20, 0, mats.steel, 8);
      sphere(t, 0.75, 0, H + 29.5, 0, mats.beacon, 8, 6);
      // 야간 LED 밴드
      box(t, w + 0.3, 0.6, d + 0.3, 0, H - 4, 0, mats.neonCyan);
      box(t, w + 0.2, 0.4, d + 0.2, 0, H * 0.62, 0, mats.neonPink);
      return t;
    };
    tower(0, 0, 224, 44, 30, glassA);
    tower(-78, -18, 168, 34, 26, glassB);
    tower(74, -6, 118, 28, 22, glassB);
    // 코엑스 컨벤션 — 긴 유리 아치 볼트 홀
    const hallW = 142, hallD = 54, hallH = 16;
    const conv = new T.Group(); conv.position.set(34, 0, 64); g.add(conv);
    box(conv, hallW, hallH, hallD, 0, hallH / 2, 0, new T.MeshStandardMaterial({ map: cloneTex(ct.map, 8, 1.4), emissiveMap: cloneTex(ct.emissive, 8, 1.4), emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.25, metalness: 0.4, color: 0xbcd4e2, side: T.DoubleSide }));
    // 아치 유리 지붕
    const arch = new T.Mesh(new T.CylinderGeometry(hallD / 2, hallD / 2, hallW, 24, 1, true, 0, PI), new T.MeshStandardMaterial({ map: cloneTex(ct.map, 8, 1), emissiveMap: cloneTex(ct.emissive, 8, 1), emissive: 0xffffff, emissiveIntensity: 0.18, roughness: 0.15, metalness: 0.45, color: 0xa9d2ea, side: T.DoubleSide }));
    arch.rotation.z = PI / 2; arch.rotation.y = PI / 2; arch.scale.set(1, 1, 0.7); arch.position.set(0, hallH, 0); conv.add(arch);
    for (let k = -2; k <= 2; k++) {
      const rib = new T.Mesh(new T.TorusGeometry(hallD / 2, 0.3, 5, 20, PI), mats.steel);
      rib.rotation.y = PI / 2; rib.position.set(k * 28, hallH, 0); rib.scale.set(1, 0.7, 1); conv.add(rib);
    }
    // 미디어 파사드 (동쪽 끝 대형 LED)
    const mf = (() => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const cx = c.getContext('2d');
      const grd = cx.createLinearGradient(0, 0, 512, 256);
      grd.addColorStop(0, '#0b1d4a'); grd.addColorStop(0.45, '#1e63c8'); grd.addColorStop(1, '#7a2fd0');
      cx.fillStyle = grd; cx.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 70; i++) {
        cx.fillStyle = `rgba(${80 + Math.floor(Math.random() * 160)},${120 + Math.floor(Math.random() * 120)},255,${0.15 + Math.random() * 0.35})`;
        cx.fillRect(Math.random() * 512, Math.random() * 256, 20 + Math.random() * 80, 6 + Math.random() * 30);
      }
      cx.fillStyle = '#e8f4ff'; cx.font = 'bold 84px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.shadowColor = '#68c8ff'; cx.shadowBlur = 24; cx.fillText('COEX', 256, 128);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
    })();
    const mediaMat = new T.MeshStandardMaterial({ map: mf, emissiveMap: mf, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.4, side: T.DoubleSide });
    nm(mediaMat, 1.6);
    const media = new T.Mesh(new T.PlaneGeometry(42, 21), mediaMat);
    media.position.set(34 + hallW / 2 + 0.4, hallH + 9, 66); media.rotation.y = Math.PI / 2; g.add(media);
    // 스타필드 도서관 아트리움 + 코엑스아티움
    box(g, 30, 22, 22, -92, 11, 52, glassB);
    box(g, 34, 16, 24, 122, 8, 36, glassA);
    // 광장 · 분수 · 조형물
    const plaza = new T.Mesh(new T.CircleGeometry(120, 48), M(0xc4c2bb, { rough: 0.9 }));
    plaza.rotation.x = -PI / 2; plaza.position.set(0, 0.14, 44); plaza.scale.set(1.35, 0.62, 1); g.add(plaza);
    const fp = new T.Mesh(new T.CircleGeometry(10, 24), mats.water); fp.rotation.x = -PI / 2; fp.position.set(0, 0.22, 44); g.add(fp);
    // 트라이던트 조형물 (삼성역 앞 붉은 조형물 느낌)
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * PI * 2;
      const st = new T.Mesh(new T.CylinderGeometry(0.45, 0.7, 14, 8), mats.redSteel || M(0xc93a2e, { rough: 0.5, metal: 0.4 }));
      st.position.set(40 + Math.cos(a) * 3.4, 7, 30 + Math.sin(a) * 3.4); st.rotation.z = Math.cos(a) * 0.22; st.rotation.x = Math.sin(a) * 0.22; g.add(st);
    }
    box(g, 14, 1.4, 14, 40, 0.9, 30, mats.granite);
    group.add(g);
    views.coex = { pos: [x + 150, y0 + 78, z + 165], target: [x - 10, y0 + 95, z - 5], fov: 72 };
  }

  buildLotte(); buildNamsan(); buildGwanghwamun(); build63(); buildAssembly(); buildDDP(); buildCityHall(); buildCoex();

  // 야간 웅장한 조명 효과: 주요 재질 은은한 플러드라이트 발광 + 지상 글로우
  for (const [m, col, b] of [
    [mats.granite, 0xffb070, 0.1], [mats.stoneLight, 0xffc080, 0.12], [mats.woodRed, 0xff9a60, 0.16],
    [mats.dancheong, 0x7fd0b0, 0.12], [mats.dancheongBlue, 0x6fa8ff, 0.1], [mats.tile, 0x9ab0d0, 0.1],
    [mats.tileDark, 0x8aa0c0, 0.1], [mats.white, 0xffd8a8, 0.1], [mats.concrete, 0xffc890, 0.1],
    [mats.concreteWhite, 0xffd8a8, 0.12], [mats.gold, 0xffc860, 0.16], [mats.copper, 0x8fd0b0, 0.12],
  ]) { m.emissive.setHex(col); nightMats.push({ mat: m, base: b }); }
  const glowTex = glowTexture('rgba(255,224,170,0.95)', 'rgba(255,150,70,0)');
  const glows = [];
  function addGlow(x, y, z, sx, sy) {
    const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffc890, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: T.AdditiveBlending, toneMapped: false }));
    sp.position.set(x, y, z); sp.scale.set(sx, sy, 1); group.add(sp); glows.push(sp);
  }
  const lg = (id) => loc(id);
  { const l = lg('lotte'); addGlow(l.x + 20, l.y0 + 26, l.z + 96, 240, 96); addGlow(l.x, l.y0 + 190, l.z, 220, 140); }
  { const l = lg('namsan'); addGlow(l.x, terrainHeight(l.x, l.z) + 160, l.z, 150, 110); addGlow(l.x, terrainHeight(l.x, l.z) + 16, l.z + 30, 110, 60); }
  { const l = lg('gwanghwamun'); addGlow(l.x, l.y0 + 15, l.z + 34, 150, 70); addGlow(l.x, terrainHeight(l.x, l.z - 150) + 22, l.z - 150, 150, 80); }
  { const l = lg('b63'); addGlow(l.x, l.y0 + 30, l.z + 70, 170, 90); }
  { const l = lg('assembly'); addGlow(l.x, l.y0 + 24, l.z + 34, 190, 90); }
  { const l = lg('ddp'); addGlow(l.x, l.y0 + 15, l.z + 6, 230, 90); }
  { const l = lg('cityhall'); addGlow(l.x + 6, l.y0 + 18, l.z + 40, 170, 90); }
  { const l = lg('coex'); addGlow(l.x, l.y0 + 30, l.z + 70, 230, 100); }

  function setNight(k) {
    const kk = Math.pow(Math.max(0, k), 1.7);
    for (const { mat, base } of nightMats) {
      mat.emissiveIntensity = base * kk;
    }
    for (const sp of glows) sp.material.opacity = 0.5 * kk;
  }
  // 자연광(낮)에선 발광 재질을 거의 꺼 둠
  setNight(0.1);

  return { group, views, nightMats, setNight, obstacles, obstacleAt };
}

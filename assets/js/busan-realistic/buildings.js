// 🏢 부산 일반 건물 — 재사용 디자인 패밀리 12종 + OSM 실제 footprint(위치·크기·각도·높이) 배치
// 랜드마크급(광안대교·LCT·마린시티·영화의전당 등)은 landmarks.js에서 고유 모델로 만들고,
// 빌라·달동네 주택·동네 상가·오피스텔·아파트·호텔·학교·창고 등은 이 모듈의 패밀리 프로토타입을 재사용한다.
import * as T from '../landing/vendor/three.module.min.js';
import { buildings as BUILDINGS, hash2, clamp } from './map.js?v=20261231busan8';
import { resolveBuildingPlacements, makeFootprintTester } from './layout.js?v=20261231busan8';

/* ================= 절차적 파사드 텍스처 (패밀리별 1장 = 4베이 × 4층 타일) ================= */
function canvas2d(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return { c, x: c.getContext('2d') };
}
function texFromCanvas(c, repeat = true) {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
  t.anisotropy = 2;
  return t;
}

// 패밀리별 파사드 타일 묘사 (밝은 벽면 + 창문 + 발코니/난간 등)
const FACADE_DEFS = {
  villa:       { base: '#e8e3d8', win: '#26364a', frame: '#cfc9bc', cols: 2, rows: 4, winW: 0.42, winH: 0.42, balcony: 0.22, shop: false },
  daldongne:   { base: '#efe9dc', win: '#1f2d3c', frame: '#d8d0c0', cols: 2, rows: 3, winW: 0.44, winH: 0.36, balcony: 0, shop: false },
  sangga:      { base: '#ded8cc', win: '#23364c', frame: '#b9b2a4', cols: 3, rows: 4, winW: 0.56, winH: 0.5, balcony: 0, shop: true },
  beachCafe:   { base: '#e6e1d6', win: '#2a4a66', frame: '#c9c2b2', cols: 3, rows: 4, winW: 0.66, winH: 0.62, balcony: 0.1, shop: true, glass: true },
  officetel:   { base: '#cfd4d8', win: '#2b4763', frame: '#9fa8ae', cols: 4, rows: 4, winW: 0.62, winH: 0.58, balcony: 0.06, shop: true },
  apartment:   { base: '#e2ded4', win: '#29405a', frame: '#bdb6a8', cols: 4, rows: 4, winW: 0.52, winH: 0.44, balcony: 0.3, shop: false },
  apartmentTower: { base: '#d6d9dc', win: '#2b4868', frame: '#a9b0b6', cols: 4, rows: 4, winW: 0.66, winH: 0.58, balcony: 0.12, shop: false, glass: true },
  officeGlass: { base: '#8fa4b6', win: '#33587a', frame: '#c8d2da', cols: 4, rows: 4, winW: 0.84, winH: 0.72, balcony: 0, shop: true, glass: true },
  hotel:       { base: '#dfd8ca', win: '#28425c', frame: '#bdb4a2', cols: 4, rows: 4, winW: 0.56, winH: 0.5, balcony: 0.34, shop: true },
  mall:        { base: '#c9ccd0', win: '#31536f', frame: '#9aa1a8', cols: 3, rows: 3, winW: 0.78, winH: 0.66, balcony: 0, shop: true, glass: true },
  school:      { base: '#e7dcc6', win: '#2d4a63', frame: '#c7bca6', cols: 3, rows: 4, winW: 0.6, winH: 0.42, balcony: 0, shop: false },
  warehouse:   { base: '#b9bdbf', win: '#33495c', frame: '#8f9699', cols: 2, rows: 4, winW: 0.36, winH: 0.26, balcony: 0, shop: false, metal: true },
};

function paintFacade(def, seed) {
  const S = 256, cell = S / 4;
  const { c, x } = canvas2d(S, S);
  const { c: ec, x: ex } = canvas2d(S, S);
  const K = S / 512; x.scale(K, K); ex.scale(K, K);
  // 벽
  x.fillStyle = def.base; x.fillRect(0, 0, 512, 512);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, 512, 512);
  // 미세 벽 타일 줄눈
  x.strokeStyle = 'rgba(0,0,0,0.06)'; x.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * cell); x.lineTo(512, i * cell); x.stroke(); }
  if (def.metal) {
    x.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 32; i++) x.fillRect(i * 16, 0, 6, 512);
  }
  const rng = (i) => hash2(i, seed, 77);
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      const bx = col * cell, by = r * cell;
      // 창문 (베이 폭의 def.cols 분할)
      const perCols = Math.min(4, Math.max(1, def.cols));
      if (col >= perCols) continue;
      const cw = cell / perCols;
      const ww = cw * def.winW, wh = cell * def.winH;
      const wx = bx + (col % perCols) * cw + (cw - ww) / 2;
      const wy = by + (cell - wh) * 0.42 - wh * 0.1;
      // 프레임
      x.fillStyle = def.frame; x.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      // 유리
      const grd = x.createLinearGradient(wx, wy, wx + ww, wy + wh);
      grd.addColorStop(0, def.glass ? '#5b86a8' : def.win);
      grd.addColorStop(0.5, def.glass ? '#8fb6d2' : '#3a5068');
      grd.addColorStop(1, def.win);
      x.fillStyle = grd; x.fillRect(wx, wy, ww, wh);
      // 창살
      x.strokeStyle = 'rgba(220,225,230,0.55)'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(wx + ww / 2, wy); x.lineTo(wx + ww / 2, wy + wh); x.stroke();
      if (rng(r * 16 + col * 3) > 0.45) { x.beginPath(); x.moveTo(wx, wy + wh * 0.5); x.lineTo(wx + ww, wy + wh * 0.5); x.stroke(); }
      // 발코니 난간
      if (def.balcony > 0) {
        const bh = cell * def.balcony;
        x.fillStyle = 'rgba(245,245,240,0.9)'; x.fillRect(bx + 2, by + cell - bh, cell - 4, 4);
        x.fillStyle = 'rgba(90,110,125,0.55)'; x.fillRect(bx + 2, by + cell - bh + 4, cell - 4, bh - 4);
        x.strokeStyle = 'rgba(235,238,240,0.75)'; x.lineWidth = 1.5;
        for (let k = 0; k < 8; k++) { const lx = bx + 4 + k * (cell - 8) / 7; x.beginPath(); x.moveTo(lx, by + cell - bh + 4); x.lineTo(lx, by + cell); x.stroke(); }
      }
      // 야간 점등 창문 (약 42% 무작위로 따뜻한 불빛)
      if (hash2(r * 31 + col, seed, 91) < 0.42) {
        const warm = hash2(r + col * 7, seed, 13) > 0.3 ? '#ffd98c' : '#cfe6ff';
        ex.fillStyle = warm; ex.fillRect(wx, wy, ww, wh);
        ex.fillStyle = 'rgba(0,0,0,0.35)'; ex.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      }
    }
  }
  // 상가 지상층(shop): 1층은 밝은 쇼윈도 + 어닝 줄
  if (def.shop) {
    x.fillStyle = '#3d4b58'; x.fillRect(0, 512 - cell, 512, cell);
    x.fillStyle = '#9fc3da'; x.fillRect(8, 512 - cell + 26, 512 - 16, cell - 40);
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, 512 - cell, 512, 10);
    ex.fillStyle = '#ffe2a8'; ex.fillRect(8, 512 - cell + 26, 512 - 16, cell - 40);
  }
  return { map: texFromCanvas(c), emissive: texFromCanvas(ec) };
}

/* ================= 간판 아틀라스 (한국어 상호/빌라명) ================= */
const SIGN_NAMES = [
  '행복빌라', '즐거운빌라', '즐거운상가', '부산식당', '광안카페', '24시 편의점', '노래방', '미용실',
  '김밥분식', '호프·치킨', '바다약국', '부동산', '크린세탁', 'PC방', '바다횟집', '해운대호텔',
  '민박·게스트', '커피&베이커리', '수산시장', '해변마트', '부산어묵', '돼지국밥', '달동네슈퍼', '영도횟집',
];
const SIGN_BG = ['#e94f3d', '#f2b233', '#2f8fd8', '#2aa876', '#7d4bd6', '#e05a9c', '#1f2c3a', '#d9722b'];
const NAME_PLATE_NAMES = ['행복빌라', '즐거운빌라', '한바다빌라', '해운빌라', '광안빌라', '동백빌라', '바다빌라', '온우빌라', '푸른빌라', '새부산빌라'];
function paintSignAtlas() {
  const cols = 4, rows = 6, cw = 256, ch = 64;
  const { c, x } = canvas2d(cols * cw, rows * ch);
  x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < SIGN_NAMES.length; i++) {
    const cx = (i % cols) * cw, cy = Math.floor(i / cols) * ch;
    x.fillStyle = SIGN_BG[i % SIGN_BG.length]; x.fillRect(cx + 2, cy + 2, cw - 4, ch - 4);
    x.strokeStyle = 'rgba(255,255,255,0.75)'; x.lineWidth = 3; x.strokeRect(cx + 6, cy + 6, cw - 12, ch - 12);
    x.fillStyle = (i % 8 === 6) ? '#ffe066' : '#ffffff';
    x.font = 'bold 36px "Noto Sans KR", "Malgun Gothic", sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(SIGN_NAMES[i], cx + cw / 2, cy + ch / 2 + 2);
  }
  return { tex: texFromCanvas(c, false), cols, rows };
}
function paintNamePlates() {
  const cols = 2, rows = 5, cw = 256, ch = 64;
  const { c, x } = canvas2d(cols * cw, rows * ch);
  x.fillStyle = '#e9e6df'; x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < NAME_PLATE_NAMES.length; i++) {
    const cx = (i % cols) * cw, cy = Math.floor(i / cols) * ch;
    x.fillStyle = ['#2f5d8a', '#7a3b2e', '#2f6b4f', '#444c56'][i % 4]; x.fillRect(cx + 3, cy + 3, cw - 6, ch - 6);
    x.fillStyle = '#f4f0e6'; x.font = 'bold 34px "Noto Sans KR", "Malgun Gothic", sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(NAME_PLATE_NAMES[i], cx + cw / 2, cy + ch / 2 + 2);
  }
  return { tex: texFromCanvas(c, false), cols, rows };
}

/* ================= 패밀리별 외벽 색 팔레트 ================= */
const PALETTES = {
  villa: ['#f0e7da', '#e8ddd0', '#efe2e4', '#dde6e2', '#f3ead8', '#e6ded4', '#dfe4ea'],
  daldongne: ['#4fa8d8', '#39bfa0', '#f2915c', '#f2c94c', '#e36b7c', '#8f7bd8', '#58c0e8', '#f5e15c', '#62c47c', '#f09ab0'],
  sangga: ['#e2dbcd', '#d8d0c2', '#cfd6dc', '#e6d6c2', '#d9dde1'],
  beachCafe: ['#f0ece2', '#e6eef2', '#f2e7da', '#e2ebe6'],
  officetel: ['#d5dbe0', '#c9d2d8', '#dfe4e8', '#cfd6dc', '#e4e0d8'],
  apartment: ['#eee9df', '#e6e1d6', '#dfe6ea', '#f2ede2', '#e9dfd2'],
  apartmentTower: ['#d8e0e8', '#cfdbe4', '#e2e8ee', '#d2dce6', '#e6e9ee'],
  officeGlass: ['#a8bfd0', '#9db8cc', '#b6c8d6', '#8fa9bf'],
  hotel: ['#efe6d6', '#e6dcc8', '#f2e9dc', '#dfe6e8'],
  mall: ['#d6dadd', '#e3e5e8', '#c8d0d8'],
  school: ['#f0e2c8', '#e8dcc4', '#f4ecd8'],
  warehouse: ['#b8bfc2', '#aab3b8', '#c8ccce', '#9fa8ad'],
};

/* ================= 메시 빌더 ================= */
class WallBuf {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.v = 0; }
  quad(p0, p1, p2, p3, n, uv, col) {
    const b = this.v;
    this.p.push(...p0, ...p1, ...p2, ...p3);
    for (let k = 0; k < 4; k++) this.n.push(n[0], n[1], n[2]);
    this.uv.push(...uv);
    for (let k = 0; k < 4; k++) this.c.push(col[0], col[1], col[2]);
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    this.v += 4;
  }
  build(mat, name) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeBoundingSphere();
    const m = new T.Mesh(g, mat); m.name = name; m.frustumCulled = false;
    return m;
  }
}

function hexToRgb(hex) {
  const c = new T.Color(hex);
  return [c.r, c.g, c.b];
}

/* ================= 건물 시스템 (busan8: 900m 타일 스트리밍 + 2단 LOD) ================= */
export function buildBuildings(scene, opts = {}) {
  const group = new T.Group(); group.name = 'busan-buildings';
  scene.add(group);

  const famNames = Object.keys(FACADE_DEFS);
  const facades = {}, mats = {}, bufs = {};
  famNames.forEach((fname, fi) => {
    const pair = paintFacade(FACADE_DEFS[fname], 100 + fi * 7);
    facades[fname] = pair;
    const def = FACADE_DEFS[fname];
    const isGlass = !!def.glass;
    mats[fname] = new T.MeshStandardMaterial({
      map: pair.map, emissiveMap: pair.emissive, emissive: 0xffffff, emissiveIntensity: 0.0,
      roughness: isGlass ? 0.30 : (def.metal ? 0.55 : 0.86),
      metalness: isGlass ? 0.42 : (def.metal ? 0.35 : 0.04),
      vertexColors: true,
    });
    bufs[fname] = true;
  });
  const signAtlas = paintSignAtlas();
  const plateAtlas = paintNamePlates();
  const plateMat = new T.MeshBasicMaterial({ map: plateAtlas.tex, vertexColors: true, toneMapped: false, side: T.DoubleSide });
  const roofMat = new T.MeshStandardMaterial({ roughness: 0.9, metalness: 0.05, vertexColors: true });

  /* ---------- 배치 확정 (전체 25,101채 충돌 박스는 공간 해시로 유지) ---------- */
  const resolved = resolveBuildingPlacements(BUILDINGS);
  const PLACED = resolved.placed;
  const TILE = 900;
  const tileKey = (b) => Math.floor(b.x / TILE) + ',' + Math.floor(b.z / TILE);
  const tiles = new Map(); // key -> { cx, cz, list:[{b, bi}] }
  for (let bi = 0; bi < PLACED.length; bi++) {
    const b = PLACED[bi], k = tileKey(b);
    let t = tiles.get(k); if (!t) { t = { cx: Math.floor(b.x / TILE), cz: Math.floor(b.z / TILE), list: [] }; tiles.set(k, t); }
    t.list.push({ b, bi });
  }
  const buildingBoxes = new Array(PLACED.length);
  const familyCounts = {};
  for (let bi = 0; bi < PLACED.length; bi++) {
    const b = PLACED[bi];
    const fname = bufs[b.family] ? b.family : 'villa';
    buildingBoxes[bi] = {
      x: b.x, z: b.z, baseY: b.baseY, w: b.w, h: b.height, d: b.d, yaw: -b.yaw,
      cy: b.baseY + b.height / 2, top: b.topY, family: fname, zone: b.zone, index: b.index, scale: b.scale, moved: !!b.moved,
    };
    familyCounts[fname] = (familyCounts[fname] || 0) + 1;
  }

  /* ---------- 공간 해시 (충돌·총기 판정) ---------- */
  const bCell = 120;
  const bHash = new Map();
  for (let i = 0; i < buildingBoxes.length; i++) {
    const b = buildingBoxes[i];
    const r = Math.hypot(b.w, b.d) * 0.5 + 1;
    for (let gx = Math.floor((b.x - r) / bCell); gx <= Math.floor((b.x + r) / bCell); gx++) {
      for (let gz = Math.floor((b.z - r) / bCell); gz <= Math.floor((b.z + r) / bCell); gz++) {
        const k = gx + ',' + gz;
        let a = bHash.get(k); if (!a) bHash.set(k, a = []); a.push(i);
      }
    }
  }
  function buildingsNear(x, z) { return bHash.get(Math.floor(x / bCell) + ',' + Math.floor(z / bCell)) || []; }
  const insideBuilding = makeFootprintTester(buildingBoxes);

  /* ---------- 타일 지오메트리 빌더 (LOD0 = 파사드 텍스처 상세 / LOD2 = 단일 평면 박스 병합) ---------- */
  function buildTile(key, lod) {
    const t = tiles.get(key); if (!t) return null;
    const g = new T.Group(); g.name = 'bld-tile-' + key + '-L' + lod;
    if (lod === 0) {
      const bmap = {}; for (const f of famNames) bmap[f] = new WallBuf();
      const roof = new WallBuf(), plate = new WallBuf();
      for (const { b, bi } of t.list) {
        const fname = bufs[b.family] ? b.family : 'villa';
        const B = bmap[fname];
        const baseY = b.baseY, h = b.height, w = b.w, d = b.d;
        const yaw = -b.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
        const pt = (x, y, z) => [b.x + x * c + z * s, baseY + y, b.z - x * s + z * c];
        const pal = PALETTES[fname] || PALETTES.villa;
        const baseCol = hexToRgb(pal[Math.floor(hash2(bi, 3, 11) * pal.length)]);
        const shade = 0.82 + hash2(bi, 5, 13) * 0.24;
        const col = [baseCol[0] * shade, baseCol[1] * shade, baseCol[2] * shade];
        const bayW = fname === 'apartment' ? 4.2 : fname === 'officeGlass' || fname === 'apartmentTower' ? 3.8 : fname === 'daldongne' ? 3.0 : 3.4;
        const floorH = 3.2, uW = w / (bayW * 4), uD = d / (bayW * 4), vH = h / (floorH * 4), hw = w / 2, hd = d / 2;
        const faces = [
          { a: [-hw, 0, hd], b2: [hw, 0, hd], fw: w, n: [0, 0, 1], u: uW },
          { a: [hw, 0, hd], b2: [hw, 0, -hd], fw: d, n: [1, 0, 0], u: uD },
          { a: [hw, 0, -hd], b2: [-hw, 0, -hd], fw: w, n: [0, 0, -1], u: uW },
          { a: [-hw, 0, -hd], b2: [-hw, 0, hd], fw: d, n: [-1, 0, 0], u: uD },
        ];
        for (const f of faces) {
          const A = pt(f.a[0], 0, f.a[2]), Bp = pt(f.b2[0], 0, f.b2[2]);
          const A2 = pt(f.a[0], h, f.a[2]), B2 = pt(f.b2[0], h, f.b2[2]);
          const nr = [f.n[0] * c + f.n[2] * s, 0, -f.n[0] * s + f.n[2] * c];
          B.quad(A, Bp, B2, A2, nr, [0, 0, f.u, 0, f.u, vH, 0, vH], col);
        }
        const rf = [col[0] * 0.52, col[1] * 0.52, col[2] * 0.54];
        const r0 = pt(-hw, h, hd), r1 = pt(hw, h, hd), r2 = pt(hw, h, -hd), r3 = pt(-hw, h, -hd);
        roof.quad(r0, r1, r2, r3, [0, 1, 0], [0, 0, w / 6, 0, w / 6, d / 6, 0, d / 6], rf);
        const ph = fname === 'warehouse' ? 0.5 : 0.85;
        for (const f of faces) {
          const a = f.a, b2 = f.b2, dx = b2[0] - a[0], dz = b2[2] - a[2], l = Math.hypot(dx, dz) || 1;
          const A0 = pt(a[0], h, a[2]), B0 = pt(b2[0], h, b2[2]);
          const A1 = pt(a[0], h + ph, a[2]), B1 = pt(b2[0], h + ph, b2[2]);
          const nr = [f.n[0] * c + f.n[2] * s, 0, -f.n[0] * s + f.n[2] * c];
          B.quad(A0, B0, B1, A1, nr, [0, vH, l / bayW, vH, l / bayW, vH + 0.1, 0, vH + 0.1], [col[0] * 0.9, col[1] * 0.9, col[2] * 0.9]);
        }
        if (fname === 'villa' || fname === 'daldongne' || fname === 'sangga' || fname === 'beachCafe' || fname === 'officetel') {
          if (w > 7 && d > 6 && hash2(bi, 21, 3) < 0.6) {
            const bw = Math.min(3.4, w * 0.3), bd = Math.min(3.0, d * 0.3), bh = 2.4;
            const ox = (hash2(bi, 22, 3) - 0.5) * (w - bw - 1), oz = (hash2(bi, 23, 3) - 0.5) * (d - bd - 1);
            pushBox(roof, b.x + ox * c + oz * s, baseY + h + bh / 2, b.z - ox * s + oz * c, bw, bh, bd, yaw, [col[0] * 0.8, col[1] * 0.8, col[2] * 0.82]);
          }
          if (hash2(bi, 25, 7) < 0.8) {
            const tx = (hash2(bi, 26, 7) - 0.5) * Math.max(1, w - 3), tz = (hash2(bi, 27, 7) - 0.5) * Math.max(1, d - 3);
            pushBox(roof, b.x + tx * c + tz * s, baseY + h + 0.95, b.z - tx * s + tz * c, 1.9, 1.9, 1.9, yaw, [0.72, 0.56, 0.10]);
          }
        } else if (fname === 'apartment' || fname === 'apartmentTower' || fname === 'hotel' || fname === 'officetel' || fname === 'officeGlass' || fname === 'mall') {
          const mw = Math.min(w * 0.42, 16), md = Math.min(d * 0.42, 12), mh = Math.min(8, 2.4 + h * 0.025);
          pushBox(roof, b.x, baseY + h + mh / 2, b.z, mw, mh, md, yaw, [col[0] * 0.72, col[1] * 0.72, col[2] * 0.74]);
        }
        if ((fname === 'villa' || fname === 'daldongne' || fname === 'apartment') && w > 5) {
          const ci = Math.floor(hash2(bi, 41, 9) * plateAtlas.cols * plateAtlas.rows) % (plateAtlas.cols * plateAtlas.rows);
          const pw = Math.min(w * 0.56, 6.2), phh = Math.min(1.15, pw * 0.28);
          const cIdx = ci % plateAtlas.cols, rIdx = Math.floor(ci / plateAtlas.cols);
          const u0 = cIdx / plateAtlas.cols, u1 = (cIdx + 1) / plateAtlas.cols, v1 = 1 - rIdx / plateAtlas.rows, v0 = 1 - (rIdx + 1) / plateAtlas.rows;
          const py = baseY + Math.max(3.6, Math.min(h - 1.6, 6.4));
          const a = pt(-pw / 2, 0, hd + 0.16), b2 = pt(pw / 2, 0, hd + 0.16);
          plate.quad([a[0], py, a[2]], [b2[0], py, b2[2]], [b2[0], py + phh, b2[2]], [a[0], py + phh, a[2]], [s, 0, c],
            [u0, v0, u1, v0, u1, v1, u0, v1], [1, 1, 1]);
        }
      }
      for (const f of famNames) if (bmap[f].v) { const m = bmap[f].build(mats[f], 'b-' + f); m.frustumCulled = true; g.add(m); }
      if (roof.v) { const m = roof.build(roofMat, 'roofs'); m.frustumCulled = true; g.add(m); }
      if (plate.v) { const m = plate.build(plateMat, 'plates'); m.frustumCulled = true; g.add(m); }
    } else {
      // LOD2 — 원거리: 단일 머티리얼(정점 색) 박스 병합 (건물당 10삼각형)
      const B = new WallBuf();
      for (const { b, bi } of t.list) {
        const fname = bufs[b.family] ? b.family : 'villa';
        const baseY = b.baseY, h = b.height, w = b.w, d = b.d;
        const yaw = -b.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
        const pt = (x, y, z) => [b.x + x * c + z * s, baseY + y, b.z - x * s + z * c];
        const pal = PALETTES[fname] || PALETTES.villa;
        const baseCol = hexToRgb(pal[Math.floor(hash2(bi, 3, 11) * pal.length)]);
        const shade = 0.82 + hash2(bi, 5, 13) * 0.24;
        const col = [baseCol[0] * shade, baseCol[1] * shade, baseCol[2] * shade];
        const hw = w / 2, hd = d / 2;
        const faces = [
          { a: [-hw, 0, hd], b2: [hw, 0, hd], n: [0, 0, 1] }, { a: [hw, 0, hd], b2: [hw, 0, -hd], n: [1, 0, 0] },
          { a: [hw, 0, -hd], b2: [-hw, 0, -hd], n: [0, 0, -1] }, { a: [-hw, 0, -hd], b2: [-hw, 0, hd], n: [-1, 0, 0] },
        ];
        for (const f of faces) {
          const A = pt(f.a[0], 0, f.a[2]), Bp = pt(f.b2[0], 0, f.b2[2]);
          const A2 = pt(f.a[0], h, f.a[2]), B2 = pt(f.b2[0], h, f.b2[2]);
          const nr = [f.n[0] * c + f.n[2] * s, 0, -f.n[0] * s + f.n[2] * c];
          B.quad(A, Bp, B2, A2, nr, [0, 0, 1, 0, 1, 1, 0, 1], col);
        }
        const rf = [col[0] * 0.52, col[1] * 0.52, col[2] * 0.54];
        const r0 = pt(-hw, h, hd), r1 = pt(hw, h, hd), r2 = pt(hw, h, -hd), r3 = pt(-hw, h, -hd);
        B.quad(r0, r1, r2, r3, [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], rf);
      }
      if (B.v) { const m = B.build(roofMat, 'lod'); m.frustumCulled = true; g.add(m); }
    }
    group.add(g);
    return g;
  }

  /* ---------- 타일 스트리밍 (근거리 상세 / 원거리 박스 / 밖은 폐기) ---------- */
  const active = new Map(); // key -> { lod, group, last }
  const cfg = { detail: 550, radius: 1800 };
  const tDist = (t, px, pz) => Math.hypot(Math.max(0, Math.abs(px - (t.cx * TILE + TILE / 2)) - TILE / 2), Math.max(0, Math.abs(pz - (t.cz * TILE + TILE / 2)) - TILE / 2));
  const bStats = { built: 0, disposed: 0 };
  let frame = 0;
  function disposeRec(rec) { group.remove(rec.group); rec.group.traverse(m => m.geometry?.dispose()); bStats.disposed++; }
  function targetLodFor(d) { return d <= cfg.detail ? 0 : (d <= cfg.radius ? 2 : -1); }
  function update(px, pz, force = false) {
    frame++;
    if (!force && !Number.isFinite(px)) return;
    const need = [];
    for (const [k, t] of tiles) {
      const d = tDist(t, px, pz);
      const target = targetLodFor(d);
      const cur = active.get(k);
      if (target < 0) continue;
      if (!cur || cur.lod !== target) need.push({ k, d, target });
    }
    need.sort((a, b) => a.d - b.d);
    const lim = force ? need.length : 2;
    for (const q of need.slice(0, lim)) {
      const cur = active.get(q.k);
      if (cur) { disposeRec(cur); active.delete(q.k); }
      const g = buildTile(q.k, q.target);
      if (g) { active.set(q.k, { lod: q.target, group: g, last: frame }); bStats.built++; }
    }
    for (const [k, rec] of active) {
      if (rec.last === frame) continue;
      const t = tiles.get(k);
      if (tDist(t, px, pz) > cfg.radius + 700) { disposeRec(rec); active.delete(k); }
    }
  }
  function prewarm(px, pz) {
    const need = [];
    for (const [k, t] of tiles) {
      const d = tDist(t, px, pz);
      const target = targetLodFor(d);
      if (target < 0) continue;
      const cur = active.get(k); if (cur && cur.lod === target) continue;
      need.push({ k, d, target });
    }
    need.sort((a, b) => a.d - b.d);
    for (const q of need) {
      const cur = active.get(q.k); if (cur) { disposeRec(cur); active.delete(q.k); }
      const g = buildTile(q.k, q.target);
      if (g) { active.set(q.k, { lod: q.target, group: g, last: frame }); bStats.built++; }
    }
  }

  function setNight(k) {
    const kk = Math.pow(Math.max(0, k), 2.0);
    for (const fname of famNames) {
      mats[fname].emissiveIntensity = 0.03 + kk * 0.95;
      mats[fname].color.setScalar(1 - 0.34 * k);
    }
  }
  setNight(0.1);

  return {
    group, boxes: buildingBoxes, buildingsNear, insideBuilding, setNight, familyCounts,
    skipped: resolved.skipped, resolveStats: resolved.stats,
    update, prewarm, setRenderConfig(c) { if (c.buildingDetail !== undefined) cfg.detail = c.buildingDetail; if (c.buildingRadius !== undefined) cfg.radius = c.buildingRadius; },
    getRenderStats: () => ({ tilesActive: active.size, tilesLOD0: [...active.values()].filter(r => r.lod === 0).length, tilesBuilt: bStats.built, tilesDisposed: bStats.disposed, buildingsInTiles: [...active.keys()].reduce((s, k) => s + (tiles.get(k)?.list.length || 0), 0) }),
    stats: { buildings: buildingBoxes.length, families: familyCounts, resolve: resolved.stats },
  };
}

/* 로컬 박스 → 버퍼(법선 6면) */
function pushBox(buf, cx, cy, cz, w, h, d, yaw, col) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pt = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const P = [
    pt(-hw, -hh, hd), pt(hw, -hh, hd), pt(hw, hh, hd), pt(-hw, hh, hd),
    pt(-hw, -hh, -hd), pt(hw, -hh, -hd), pt(hw, hh, -hd), pt(-hw, hh, -hd),
  ];
  const quads = [
    [0, 1, 2, 3, [0, 0, 1]], [5, 4, 7, 6, [0, 0, -1]], [4, 0, 3, 7, [-1, 0, 0]],
    [1, 5, 6, 2, [1, 0, 0]], [3, 2, 6, 7, [0, 1, 0]],
  ];
  for (const [a, b2, c2, d2, n] of quads) {
    const nr = [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c];
    buf.quad(P[a], P[b2], P[c2], P[d2], nr, [0, 0, 1, 0, 1, 1, 0, 1], col);
  }
}

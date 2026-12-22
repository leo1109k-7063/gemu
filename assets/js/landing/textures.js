/* =========================================================
   landing/textures.js
   레트로 픽셀 텍스처 공장 (캔버스 → THREE.CanvasTexture, NearestFilter)
   - 활주로/잔디/터미널/관제탑/격납고/기체/조종실 계기판을 전부 픽셀 텍스처로 만듭니다.
   - 모든 텍스처는 한 번 만들면 캐시해서 다시 씁니다.
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';

const cache = new Map();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function makeTexture(key, w, h, draw, opts = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = canvas(w, h);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = opts.mip === false ? THREE.NearestFilter : THREE.NearestMipmapNearestFilter;
  t.generateMipmaps = opts.mip !== false;
  t.colorSpace = THREE.SRGBColorSpace;
  // 기체 도장처럼 v=0 을 캔버스 위쪽(기수)으로 쓰고 싶은 텍스처는 flipY=false 로 만듭니다.
  if (opts.flipY === false) t.flipY = false;
  if (opts.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  cache.set(key, t);
  return t;
}

export function pixelText(g, text, x, y, size, color, align = 'center', font = 'monospace') {
  g.save();
  g.font = `bold ${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, x, y);
  g.restore();
}

/* ---------- 지형 ---------- */
export function grassTexture(theme = 'coastal') {
  const palettes = {
    coastal: ['#5f8f49', '#6da054', '#557f40', '#7cad5e', '#4d7739'],
    city: ['#628f4d', '#6f9d57', '#577f43', '#7baa60', '#4f763c'],
    island: ['#5f9f50', '#6eaf5d', '#548d46', '#7cbd6a', '#4a8040'],
    bay: ['#5d8d4d', '#6a9b58', '#527e44', '#76a862', '#4a753d'],
    country: ['#6c9950', '#79a65c', '#5f8a46', '#86b368', '#567d40'],
    tropical: ['#478f4c', '#539f57', '#3f7f44', '#61ac64', '#3a723e'],
    snow: ['#d5e1e8', '#e4edf2', '#c6d5dd', '#eef5f8', '#bccbd4'],
  };
  const p = palettes[theme] || palettes.coastal;
  return makeTexture(`grass-${theme}`, 128, 128, (g, w, h) => {
    const r = rng(theme.length * 991 + 17);
    g.fillStyle = p[0]; g.fillRect(0, 0, w, h);
    // 잔디 결 (2px 노이즈)
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      const v = r();
      if (v < 0.62) { g.fillStyle = p[1 + Math.floor(r() * 4)]; g.fillRect(x, y, 2, 2); }
    }
    // 잔디 깎은 줄무늬 (아주 옅게)
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,255,220,.022)' : 'rgba(0,40,0,.024)';
      g.fillRect(0, i * 16, w, 8);
    }
    // 작은 꽃/흙
    for (let i = 0; i < 40; i++) {
      const x = Math.floor(r() * w), y = Math.floor(r() * h);
      g.fillStyle = r() < 0.72 ? '#b7d98a' : (r() < 0.6 ? '#e7d86a' : '#6b5136');
      g.fillRect(x, y, 2, 2);
    }
    // 흙길 얼룩
    for (let i = 0; i < 5; i++) {
      g.fillStyle = 'rgba(110,88,58,.16)';
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 10 + r() * 14, 3 + r() * 4);
    }
  }, { repeat: [180, 180], mip: true });
}

export function asphaltTexture() {
  return makeTexture('asphalt', 64, 64, (g, w, h) => {
    const r = rng(77);
    g.fillStyle = '#4a4f55'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      const v = 58 + Math.floor(r() * 28);
      g.fillStyle = `rgb(${v},${v + 2},${v + 4})`; g.fillRect(x, y, 2, 2);
    }
    g.strokeStyle = '#33373b'; g.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      g.beginPath(); g.moveTo(r() * w, r() * h);
      g.lineTo(r() * w, r() * h); g.stroke();
    }
  }, { repeat: [30, 30] });
}

export function fieldTexture(kind = 0) {
  const palettes = [
    ['#7d9a4a', '#8fa955', '#6d8a3f', '#a3b862'],
    ['#b6a34e', '#c7b45c', '#a59043', '#d6c46e'],
    ['#6f8f46', '#7fa052', '#5f7f3c', '#8fae5e'],
    ['#8a9d55', '#9caf63', '#788b48', '#aebf72'],
  ];
  const p = palettes[kind % palettes.length];
  return makeTexture(`field-${kind}`, 128, 128, (g, w, h) => {
    const r = rng(300 + kind * 17);
    g.fillStyle = p[0]; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      g.fillStyle = y % 12 ? p[1] : p[2];
      g.fillRect(0, y, w, 2);
    }
    for (let i = 0; i < 120; i++) {
      g.fillStyle = r() < 0.5 ? p[3] : p[2];
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 3, 2);
    }
    // 이랑
    g.fillStyle = 'rgba(80,60,30,.18)';
    for (let x = 6; x < w; x += 18) g.fillRect(x, 0, 2, h);
  }, { repeat: [2, 2], mip: true });
}

export function concreteTexture() {
  return makeTexture('concrete', 64, 64, (g, w, h) => {
    const r = rng(919);
    g.fillStyle = '#a7abac'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) {
      const v = 150 + Math.floor(r() * 28);
      g.fillStyle = `rgb(${v},${v + 1},${v})`; g.fillRect(x, y, 3, 3);
    }
    g.strokeStyle = 'rgba(70,74,76,.45)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }, { repeat: [10, 10], mip: true });
}

export function waterTexture(theme = 'bay') {
  return makeTexture(`water-${theme}`, 64, 64, (g, w, h) => {
    const r = rng(118);
    const base = theme === 'tropical' ? '#3d9fbe' : theme === 'coastal' ? '#5d94b8' : '#4f86a8';
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      g.fillStyle = r() < 0.5 ? '#8ec6d9' : '#2f6f92';
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 3 + Math.floor(r() * 5), 1);
    }
  }, { repeat: [60, 60] });
}

/* 실제 지형 마스크(terrain.js)를 그대로 칠한 바다·강 평면 텍스처.
   물이 아닌 칸은 투명해서 아래 잔디 지면이 비칩니다. 해안선에는 모래띠를 두릅니다.
   텍스처 한 장이 26km 상자를 덮고, 바깥은 ClampToEdge 로 가장자리 색이 이어집니다. */
export function terrainWaterTexture(theme, terrain) {
  const GRID = terrain.grid;
  const HALF = terrain.half;
  const SIZE = 1024;                 // 캔버스 해상도
  const SPAN = HALF * 2 * 2.31;      // 캔버스가 덮는 범위(≈60km) — 상자 밖은 가장자리 색으로 이어 붙입니다
  const key = `water-mask-${terrain.id}-${SPAN.toFixed(0)}`;
  return makeTexture(key, SIZE, SIZE, (g, w, h) => {
    const boxPx = w * (HALF * 2) / SPAN;
    const ox = (w - boxPx) / 2, oy = (h - boxPx) / 2;
    const cell = boxPx / GRID;
    const base = theme === 'tropical' ? '#3d9fbe' : theme === 'coastal' ? '#5d94b8'
      : theme === 'island' ? '#3f9fbe' : theme === 'city' ? '#5b8cae' : '#4a86a8';
    const shallow = theme === 'tropical' ? '#6fc2d6' : '#77b3c9';
    const deep = theme === 'tropical' ? '#337f9c' : '#3b7494';
    const sand = '#dcd2a4';
    const at = (c, r) => (c < 0 || r < 0 || c >= GRID || r >= GRID) ? 0 : terrain.water[r * GRID + c];
    const r0 = rng(7331);

    /* 1) 256×256 칸 그림을 먼저 만들고 (해안선 계단을 부드럽게 늘리기 위해)
       2) 확대해 그립니다. 칸 하나가 100m 라 그대로 그리면 계단이 큽니다. */
    const cellCanvas = document.createElement('canvas');
    cellCanvas.width = GRID; cellCanvas.height = GRID;
    const cg = cellCanvas.getContext('2d');
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const wet = at(c, r);
        if (!wet) {
          const nearSea = at(c - 1, r) || at(c + 1, r) || at(c, r - 1) || at(c, r + 1);
          if (nearSea) { cg.fillStyle = sand; cg.fillRect(c, r, 1, 1); }
          continue;
        }
        const nearLand = !at(c - 1, r) || !at(c + 1, r) || !at(c, r - 1) || !at(c, r + 1);
        cg.fillStyle = nearLand ? shallow : base;
        cg.fillRect(c, r, 1, 1);
        const v = r0();
        if (v < 0.05) { cg.globalAlpha = 0.25; cg.fillStyle = deep; cg.fillRect(c, r, 1, 1); cg.globalAlpha = 1; }
        else if (v > 0.96) { cg.globalAlpha = 0.10; cg.fillStyle = '#ffffff'; cg.fillRect(c, r, 1, 1); cg.globalAlpha = 1; }
      }
    }
    g.imageSmoothingEnabled = true;
    g.drawImage(cellCanvas, ox, oy, boxPx, boxPx);
    g.imageSmoothingEnabled = false;

    // 상자 밖 — 가장자리 값을 몇 칸 평균해 이어 붙입니다(멀리서 줄무늬가 지지 않게).
    const edge = (c, r, dir) => {
      let wet = 0, n = 0;
      for (let k = -6; k <= 6; k++) {
        if (dir === 'lr') wet += at(c, Math.min(GRID - 1, Math.max(0, r + k)));
        else wet += at(Math.min(GRID - 1, Math.max(0, c + k)), r);
        n++;
      }
      return wet / n > 0.5;
    };
    const fillSea = (x, y, w2, h2, wet) => {
      if (!wet) return;
      g.fillStyle = base;
      g.fillRect(x, y, w2, h2);
    };
    for (let r = 0; r < GRID; r++) {
      fillSea(0, oy + r * cell, ox, cell + 0.5, edge(0, r, 'lr'));
      fillSea(ox + boxPx, oy + r * cell, w - ox - boxPx, cell + 0.5, edge(GRID - 1, r, 'lr'));
    }
    for (let c = 0; c < GRID; c++) {
      fillSea(ox + c * cell, 0, cell + 0.5, oy, edge(c, 0, 'tb'));
      fillSea(ox + c * cell, oy + boxPx, cell + 0.5, h - oy - boxPx, edge(c, GRID - 1, 'tb'));
    }
    fillSea(0, 0, ox, oy, edge(0, 0, 'lr'));
    fillSea(ox + boxPx, 0, w - ox - boxPx, oy, edge(GRID - 1, 0, 'lr'));
    fillSea(0, oy + boxPx, ox, h - oy - boxPx, edge(0, GRID - 1, 'lr'));
    fillSea(ox + boxPx, oy + boxPx, w - ox - boxPx, h - oy - boxPx, edge(GRID - 1, GRID - 1, 'lr'));
  }, { mip: true, flipY: false });
}

export function sandTexture() {
  return makeTexture('sand', 64, 64, (g, w, h) => {
    const r = rng(33);
    g.fillStyle = '#dfc98f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = r() < 0.5 ? '#efdcac' : '#cbb377';
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 1);
    }
  }, { repeat: [20, 20] });
}

/* ---------- 활주로 ---------- */
export function runwayTexture(runway) {
  const key = `rwy-${runway.designator.join('-')}-${runway.length}-${runway.width}`;
  return makeTexture(key, 256, 2048, (g, w, h) => {
    const r = rng(runway.length + 3);
    // 아스팔트
    g.fillStyle = '#3b4046'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
      const v = 50 + Math.floor(r() * 24);
      g.fillStyle = `rgb(${v},${v + 2},${v + 5})`; g.fillRect(x, y, 4, 4);
    }
    // 타이어 자국
    g.fillStyle = 'rgba(25,27,30,.20)';
    g.fillRect(w * 0.38, h * 0.12, 10, h * 0.7);
    g.fillRect(w * 0.58, h * 0.12, 10, h * 0.7);
    const white = '#f7f7ee';
    const edge = Math.max(4, w * 0.035);
    g.fillStyle = white;
    g.fillRect(edge, 0, 4, h); g.fillRect(w - edge - 4, 0, 4, h);
    // 센터라인 (30m dash / 20m gap 비율)
    const dash = h / (runway.length / 50);
    for (let y = h * 0.03; y < h * 0.97; y += dash * 2) g.fillRect(w / 2 - 2, y, 4, dash * 1.1);
    // 문턱 피아노 키
    const pianoY = h * 0.965;
    for (let i = 0; i < 8; i++) {
      const bw = w * 0.07;
      g.fillRect(w * 0.5 + (i - 3.5) * bw * 1.25 - bw / 2, pianoY - h * 0.02, bw, h * 0.035);
    }
    // 접지대 표시 (양쪽)
    for (const side of [0.16, 0.84]) {
      g.fillRect(w * 0.31, h * side, w * 0.08, h * 0.018);
      g.fillRect(w * 0.61, h * side, w * 0.08, h * 0.018);
      for (let k = 0; k < 3; k++) {
        g.fillRect(w * 0.36, h * side + (k - 1) * h * 0.026, w * 0.045, h * 0.012);
        g.fillRect(w * 0.59, h * side + (k - 1) * h * 0.026, w * 0.045, h * 0.012);
      }
    }
    // 활주로 번호
    const [a, b] = runway.designator;
    g.save();
    g.translate(w * 0.5, h * 0.905); g.rotate(Math.PI);
    pixelText(g, a, 0, 0, Math.round(w * 0.34), white);
    g.restore();
    g.save();
    g.translate(w * 0.5, h * 0.095);
    pixelText(g, b, 0, 0, Math.round(w * 0.34), white);
    g.restore();
  }, { mip: true });
}

export function taxiwayTexture() {
  return makeTexture('taxiway', 64, 64, (g, w, h) => {
    const r = rng(511);
    g.fillStyle = '#4c5157'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 320; i++) {
      const v = 64 + Math.floor(r() * 24);
      g.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 2);
    }
    g.fillStyle = '#e8c53f'; g.fillRect(w / 2 - 2, 0, 4, h);
  }, { repeat: [1, 12] });
}

export function roadTexture() {
  return makeTexture('road', 64, 64, (g, w, h) => {
    g.fillStyle = '#3d4147'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillRect(4, 0, 2, h * 0.45);
    g.fillRect(w - 6, 0, 2, h * 0.45);
  }, { repeat: [3, 20] });
}

/* ---------- 건물 ---------- */
export function terminalWallTexture(theme = 'coastal', tone = 0) {
  const palettes = {
    coastal: ['#d9d2c0', '#b9c3c9', '#8fa3ad', '#e9e4d4'],
    city: ['#c9c3b4', '#aeb6bd', '#88949c', '#ded8c9'],
    island: ['#e2d3b4', '#c8b28c', '#9d8a6b', '#f0e2c5'],
    bay: ['#d7dde2', '#b4c2cb', '#8497a4', '#e9eef2'],
    country: ['#d8cfb9', '#b8ad94', '#8c816c', '#e8dfc9'],
    tropical: ['#e6e3d5', '#c6cbb9', '#93a78f', '#f3f0e3'],
  };
  const p = palettes[theme] || palettes.coastal;
  return makeTexture(`terminal-${theme}-${tone}`, 256, 128, (g, w, h) => {
    const r = rng(70 + tone * 13);
    g.fillStyle = p[0]; g.fillRect(0, 0, w, h);
    // 큰 창문 4줄 + 프레임
    const floors = 4, floorH = 26;
    for (let fy = 0; fy < floors; fy++) {
      const y = 6 + fy * floorH;
      // 바닥 띠
      g.fillStyle = p[2]; g.fillRect(0, y + 19, w, 5);
      for (let fx = 0; fx < 16; fx++) {
        const x = 4 + fx * 16;
        const lit = r() < 0.22;
        g.fillStyle = lit ? '#ffe7a3' : (r() < 0.4 ? '#6f97aa' : '#45697c');
        g.fillRect(x, y, 12, 17);
        g.fillStyle = 'rgba(255,255,255,.42)'; g.fillRect(x + 1, y + 1, 3, 15);
        g.fillStyle = 'rgba(20,40,50,.5)'; g.fillRect(x + 6, y + 1, 1, 15);
        g.fillStyle = p[3]; g.fillRect(x - 1, y - 1, 14, 2);
        g.fillRect(x - 1, y + 17, 14, 2);
      }
    }
    // 하단 유리 로비
    g.fillStyle = '#2f4f60'; g.fillRect(0, h - 18, w, 18);
    for (let x = 0; x < w; x += 10) {
      g.fillStyle = '#84b4c4'; g.fillRect(x + 1, h - 16, 3, 14);
      g.fillStyle = '#d7ecef'; g.fillRect(x + 1, h - 16, 1, 8);
    }
    // 수직 기둥
    g.fillStyle = p[1];
    for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 3, h);
    // 옥상 띠
    g.fillStyle = '#7f8b8e'; g.fillRect(0, 0, w, 5);
  }, { repeat: [1, 1] });
}

export function terminalRoofTexture(theme = 'coastal') {
  return makeTexture(`roof-${theme}`, 64, 64, (g, w, h) => {
    g.fillStyle = '#9aa3a8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7d878d';
    for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 2, h);
    g.fillStyle = 'rgba(255,255,255,.18)';
    for (let x = 2; x < w; x += 8) g.fillRect(x, 0, 1, h);
  }, { repeat: [8, 8] });
}

/* 터미널 커튼월 파사드 — NearestFilter 격자 유리 + 반사 하이라이트 */
export function terminalGlassTexture(theme = 'coastal', tone = 0) {
  const tints = {
    coastal: ['#4d7f95', '#356073', '#7fb6c7'],
    city: ['#4a6f86', '#345367', '#7ba3b6'],
    island: ['#55868c', '#38646c', '#8cc0bf'],
    bay: ['#547f9c', '#39607a', '#8fbcd4'],
    country: ['#5b7d86', '#3f5c66', '#8fb4b6'],
    tropical: ['#4f8b81', '#356a63', '#86c4b4'],
  };
  const p = tints[theme] || tints.coastal;
  return makeTexture(`glass-${theme}-${tone}`, 128, 64, (g, w, h) => {
    const r = rng(91 + tone * 17);
    g.fillStyle = p[1]; g.fillRect(0, 0, w, h);
    const cw = 8, chh = 8;
    for (let y = 0; y < h; y += chh) {
      for (let x = 0; x < w; x += cw) {
        const v = r();
        g.fillStyle = v < 0.16 ? '#ffe0a0' : (v < 0.5 ? p[0] : (v < 0.82 ? p[1] : p[2]));
        g.fillRect(x + 1, y + 1, cw - 2, chh - 2);
        g.fillStyle = 'rgba(255,255,255,.34)';
        g.fillRect(x + 1, y + 1, 2, chh - 3);
        g.fillStyle = 'rgba(8,26,38,.42)';
        g.fillRect(x + cw - 3, y + 1, 1, chh - 2);
      }
    }
    // 굵은 수직/수평 멀리언
    g.fillStyle = '#c9d5da';
    for (let x = 0; x < w; x += cw * 3) g.fillRect(x, 0, 2, h);
    for (let y = 0; y < h; y += chh * 3) g.fillRect(0, y, w, 2);
    // 반사 대각선
    g.fillStyle = 'rgba(255,255,255,.10)';
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.moveTo(10 + k * 44, h); g.lineTo(24 + k * 44, h); g.lineTo(48 + k * 44, 0); g.lineTo(34 + k * 44, 0);
      g.closePath(); g.fill();
    }
  }, { repeat: [1, 1] });
}

/* 활주로 타이어 스키드 마크 (검은 마찰 자국) */
export function skidTexture() {
  return makeTexture('skid', 32, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const r = rng(404);
    for (let i = 0; i < 46; i++) {
      const x = 4 + r() * (w - 8), y = r() * h;
      const len = 3 + r() * 12;
      g.fillStyle = `rgba(18,18,20,${0.18 + r() * 0.5})`;
      g.fillRect(Math.round(x), Math.round(y), 1 + Math.round(r() * 2), len);
    }
    // 트레드 홈
    g.fillStyle = 'rgba(8,8,10,.55)';
    for (let x = 2; x < w; x += 4) g.fillRect(x, 0, 1, h);
  }, { mip: false });
}

export function towerTexture() {
  return makeTexture('tower', 64, 128, (g, w, h) => {
    g.fillStyle = '#cfd5d6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#aeb8bb';
    for (let y = 8; y < h; y += 16) g.fillRect(0, y, w, 2);
    // 유리창
    for (let y = 12; y < h - 30; y += 16) {
      g.fillStyle = '#3f6274'; g.fillRect(6, y, w - 12, 8);
      g.fillStyle = '#7fa7b8'; g.fillRect(7, y + 1, 6, 5);
    }
    g.fillStyle = '#e8b23c'; g.fillRect(0, h - 26, w, 5);
    g.fillStyle = '#2f3f49'; g.fillRect(0, h - 21, w, 21);
  }, { repeat: [1, 1] });
}

export function hangarTexture(tone = 0) {
  return makeTexture(`hangar-${tone}`, 64, 64, (g, w, h) => {
    const base = tone ? '#8b9a93' : '#a9b2ae';
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) {
      g.fillStyle = x % 12 ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.16)';
      g.fillRect(x, 0, 2, h);
    }
    g.fillStyle = '#6d7a75'; g.fillRect(0, h - 10, w, 4);
  }, { repeat: [4, 2] });
}

export function brickTexture() {
  return makeTexture('brick', 64, 64, (g, w, h) => {
    g.fillStyle = '#a45b43'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c07a5e';
    for (let y = 0; y < h; y += 8) {
      for (let x = (y / 8) % 2 ? 4 : 0; x < w; x += 16) g.fillRect(x, y + 1, 14, 6);
    }
    g.globalAlpha = 0.16; g.fillStyle = '#000';
    for (let y = 0; y < h; y += 8) g.fillRect(0, y + 7, w, 1);
    g.globalAlpha = 1;
  }, { repeat: [3, 2] });
}

export function signTexture(text, bg = '#173b5e', fg = '#ffffff') {
  return makeTexture(`sign-${text}-${bg}-${fg}`, 256, 64, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
    pixelText(g, text, w / 2, h / 2 + 1, 26, fg);
  });
}

/** 게이트 번호 표지 (제트브리지 위 간판) */
export function gateSignTexture(number, terminal = '') {
  const key = `gatesign-${number}-${terminal}`;
  return makeTexture(key, 128, 64, (g, w, h) => {
    g.fillStyle = '#0e2c48'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd447'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8);
    pixelText(g, String(number), w / 2, h / 2 + 1, 34, '#ffffff');
    if (terminal) pixelText(g, terminal, w - 8, 14, 9, '#9fd8ff', 'right');
  });
}

/** 유도로 방향 표지 (노란 바탕 · 검은 글자, 실제 ICAO 스타일) */
export function taxiSignTexture(letter, kind = 'dir') {
  const bg = kind === 'hold' ? '#c9342e' : '#f2c235';
  const fg = kind === 'hold' ? '#ffffff' : '#161616';
  return makeTexture(`taxisign-${letter}-${kind}`, 64, 64, (g, w, h) => {
    g.fillStyle = '#101010'; g.fillRect(0, 0, w, h);
    g.fillStyle = bg; g.fillRect(4, 4, w - 8, h - 8);
    g.strokeStyle = '#101010'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
    pixelText(g, letter, w / 2, h / 2 + 1, 34, fg);
    // 가장자리 화살표
    g.fillStyle = fg;
    g.fillRect(6, h / 2 - 1, 6, 2); g.fillRect(w - 12, h / 2 - 1, 6, 2);
  });
}

/** 활주로 잔여거리 표지판 (검은 바탕 · 흰 숫자) */
export function distanceSignTexture(meters) {
  const key = `distsign-${meters}`;
  return makeTexture(key, 64, 96, (g, w, h) => {
    g.fillStyle = '#111417'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e8e8e0'; g.lineWidth = 2; g.strokeRect(3, 3, w - 6, h - 6);
    const s = String(meters);
    pixelText(g, s[0] || '0', w / 2, h * 0.3, 30, '#f4f4ec');
    pixelText(g, s.slice(1) || '', w / 2, h * 0.66, 30, '#f4f4ec');
    pixelText(g, 'm', w / 2, h * 0.9, 11, '#9aa3a8');
  });
}

/** 기체 꼬리날개 도장 (기체별 픽셀 로고) */
export function tailTexture(spec) {
  const key = `tail-${spec.id}`;
  return makeTexture(key, 128, 128, (g, w, h) => {
    const { stripe, accent } = spec.livery;
    g.fillStyle = stripe; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.10)';
    for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 1);
    g.imageSmoothingEnabled = false;
    const id = spec.id;
    if (id === 'a220') {
      // 청록 스우시
      for (let i = 0; i < 26; i++) {
        g.fillStyle = i % 3 ? accent : '#d7f6ff';
        g.fillRect(8 + i * 4, 92 - i * 2.4, 6, 10 + i * 1.2);
      }
      pixelText(g, 'A220', 64, 26, 17, '#f4fbff');
    } else if (id === 'b737') {
      g.fillStyle = '#c9323b';
      g.beginPath(); g.moveTo(0, 96); g.lineTo(128, 34); g.lineTo(128, 58); g.lineTo(0, 120); g.fill();
      g.fillStyle = '#f4f7fb';
      g.beginPath(); g.moveTo(0, 108); g.lineTo(128, 46); g.lineTo(128, 52); g.lineTo(0, 114); g.fill();
      pixelText(g, '737', 64, 26, 20, '#ffffff');
    } else if (id === 'a320') {
      for (let i = 0; i < 3; i++) {
        g.strokeStyle = [accent, '#e8fbff', '#1b3a6b'][i];
        g.lineWidth = 5; g.beginPath(); g.arc(64, 118, 40 + i * 9, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
      }
      pixelText(g, 'A320', 64, 24, 18, '#f4fbff');
    } else if (id === 'b787') {
      g.fillStyle = '#eaf6ff';
      for (let i = 0; i < 5; i++) g.fillRect(24 - i * 3, 40 + i * 9, 80 + i * 6, 4);
      g.fillStyle = accent;
      for (let i = 0; i < 5; i++) g.fillRect(28 - i * 3, 44 + i * 9, 70 + i * 5, 2);
      pixelText(g, '787', 64, 22, 20, '#0e4d92');
    } else {
      g.strokeStyle = '#e8cf8a'; g.lineWidth = 4;
      g.beginPath(); g.arc(64, 76, 34, 0, 7); g.stroke();
      g.beginPath(); g.arc(64, 76, 22, 0.4, 5.9); g.stroke();
      pixelText(g, '777', 64, 24, 19, '#f8f9f7');
    }
    // 등록기호
    pixelText(g, spec.id === 'b787' ? 'HL8087' : spec.id === 'b777' ? 'HL7773' : 'HL' + (2000 + (spec.seats || 0)), 64, 122, 9, 'rgba(255,255,255,.8)');
  });
}

/** 787 스타일 HUD 컴바이너 유리 */
export function hudGlassTexture() {
  return makeTexture('hudglass', 128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(24,58,42,.20)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(125,255,154,.92)'; g.lineWidth = 2;
    // 수평 리더
    g.beginPath(); g.moveTo(10, 64); g.lineTo(42, 64); g.moveTo(86, 64); g.lineTo(118, 64); g.stroke();
    g.beginPath(); g.moveTo(64, 54); g.lineTo(64, 62); g.stroke();
    // 비행경로 기호
    g.beginPath(); g.arc(64, 64, 6, 0, 7); g.stroke();
    // 속도 테이프
    g.strokeStyle = 'rgba(125,255,154,.65)'; g.lineWidth = 1;
    for (let y = 20; y < 108; y += 8) { g.beginPath(); g.moveTo(6, y); g.lineTo(14, y); g.stroke(); }
    for (let y = 20; y < 108; y += 8) { g.beginPath(); g.moveTo(w - 14, y); g.lineTo(w - 6, y); g.stroke(); }
    g.fillStyle = 'rgba(125,255,154,.9)';
    g.fillRect(58, 96, 12, 2);
  });
}

/** 타이어 연기 스프라이트 */
export function smokeTexture() {
  return makeTexture('tire-smoke', 64, 64, (g, w, h) => {
    const r = rng(4242);
    for (let i = 0; i < 46; i++) {
      const x = w / 2 + (r() - 0.5) * 52, y = h / 2 + (r() - 0.5) * 46;
      const rad = 5 + r() * 13;
      g.fillStyle = `rgba(236,236,230,${0.22 + r() * 0.28})`;
      for (let yy = -rad; yy <= rad; yy += 2) for (let xx = -rad; xx <= rad; xx += 2) {
        if (xx * xx + yy * yy < rad * rad) g.fillRect(Math.round(x + xx), Math.round(y + yy), 2, 2);
      }
    }
  });
}

/** 아프론 유도선 · 정지바 (게이트 정렬용) */
export function leadInTexture() {
  return makeTexture('leadin', 128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#ffd447';
    g.fillRect(w / 2 - 4, 0, 8, h);
    // 정지바
    g.fillRect(w * 0.2, h - 16, w * 0.6, 6);
    g.fillRect(w * 0.2, h - 40, w * 0.6, 4);
    // 항공기 정면 정렬 마커
    g.fillRect(w / 2 - 22, h - 90, 8, 52);
    g.fillRect(w / 2 + 14, h - 90, 8, 52);
  });
}

/* ---------- 기체 ---------- */
export function fuselageTexture(spec) {
  const key = `fus-${spec.id}`;
  return makeTexture(key, 64, 512, (g, w, h) => {
    const { body, stripe, accent } = spec.livery;
    g.fillStyle = body; g.fillRect(0, 0, w, h);
    // 창문 줄 (원통 UV: x=둘레, y=길이)
    for (const u of [0.20, 0.80]) {
      for (let y = 42; y < h - 40; y += 14) {
        g.fillStyle = '#253746'; g.fillRect(u * w - 2, y, 4, 6);
        g.fillStyle = '#9fd2e8'; g.fillRect(u * w - 2, y + 1, 4, 2);
      }
    }
    // 스트라이프
    g.fillStyle = stripe; g.fillRect(w * 0.07, 26, 5, h - 52);
    g.fillRect(w * 0.91, 26, 5, h - 52);
    g.fillStyle = accent; g.fillRect(w * 0.10, 30, 2, h - 60);
    g.fillRect(w * 0.88, 30, 2, h - 60);
    // 도어
    g.fillStyle = '#cfd9df';
    for (const y of [70, 250, 430]) {
      g.fillRect(w * 0.16, y, 7, 12); g.fillRect(w * 0.77, y, 7, 12);
    }
    // 기수 쪽 조종실 창
    g.fillStyle = '#1d2c38'; g.fillRect(w * 0.14, 14, 8, 16); g.fillRect(w * 0.73, 14, 8, 16);
  }, { repeat: [1, 1], mip: true });
}

export function engineTexture(spec) {
  return makeTexture(`eng-${spec.id}`, 64, 64, (g, w, h) => {
    g.fillStyle = spec.livery.body; g.fillRect(0, 0, w, h);
    g.fillStyle = spec.livery.stripe; g.fillRect(0, 26, w, 8);
    g.fillStyle = '#2f3a43'; g.fillRect(0, 50, w, 10);
    g.fillStyle = '#9aa7ae'; g.fillRect(0, 0, w, 3);
  }, { repeat: [3, 1] });
}

export function cockpitPanelTexture(spec, cfg = {}) {
  const key = `panel2-${spec.id}`;
  const base = cfg.panel || spec.cockpit.panelColor || '#2b3038';
  const plate = cfg.plate || '#2f3740';
  const accent = cfg.accent || spec.livery.accent;
  const airbus = cfg.maker === 'airbus';
  return makeTexture(key, 256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // 패널 판(tray) 이음새 — 계기 하나하나가 끼워진 느낌
    g.fillStyle = 'rgba(255,255,255,.055)';
    for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 1);
    g.fillStyle = 'rgba(0,0,0,.34)';
    for (let y = 15; y < h; y += 16) g.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, 0, 1, h); }
    // 나사
    g.fillStyle = 'rgba(200,210,220,.35)';
    for (let y = 8; y < h; y += 32) for (let x = 8; x < w; x += 32) g.fillRect(x, y, 1, 1);
    // 상단 버튼 열 (FCP/AFDS)
    const topY = airbus ? 10 : 12;
    for (let i = 0; i < 22; i++) {
      const x = 6 + i * 11;
      const c = (i % 7 === 0) ? '#3c4753' : (i % 5 === 0 ? '#26303a' : '#39434e');
      g.fillStyle = c; g.fillRect(x, topY, 8, 6);
      g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(x, topY, 8, 1);
      if (i % 6 === 3) { g.fillStyle = accent; g.fillRect(x + 3, topY + 2, 2, 2); }
    }
    // 노브/계기 단추 줄
    for (let i = 0; i < 14; i++) {
      const x = 10 + i * 17;
      g.fillStyle = '#1d232a'; g.fillRect(x - 3, 30, 7, 7);
      g.fillStyle = i % 3 ? '#8d99a4' : '#d8b45a'; g.fillRect(x - 2, 31, 5, 5);
    }
    // 라벨 문자 (작게)
    g.font = 'bold 6px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(226,236,244,.55)';
    for (let i = 0; i < 14; i++) g.fillText(airbus ? ['ALT', 'HDG', 'SPD', 'V/S', 'AP1', 'AP2', 'A/THR', 'LOC', 'APP', 'EXP', 'BARO', 'FD', 'ILS', 'TFC'][i] : ['HDG', 'ALT', 'SPD', 'V/S', 'CMD', 'CWS', 'A/T', 'LOC', 'APP', 'MCP', 'BARO', 'F/D', 'ILS', 'TFC'][i], 10 + i * 17, 41);
    // 하단 판금 줄
    g.fillStyle = '#20262c'; g.fillRect(0, h - 34, w, 34);
    g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(0, h - 34, w, 1);
  }, { mip: true, flipY: false });
}

/* =========================================================
   기체 도장 — 동체 전체를 한 장의 픽셀 텍스처로
   u = 둘레(0=위), v = 기수(0) → 꼬리(1)
   ========================================================= */
const LIVERY_SPEC = {
  a220: { panes: 4, doors: [0.16, 0.60, 0.84], windows: [0.19, 0.79], titles: 'GEMU AIR', reg: 'HL2203' },
  b737: { panes: 6, doors: [0.15, 0.57, 0.82], windows: [0.19, 0.79], titles: 'GEMU AIR', reg: 'HL7378', eyebrow: true },
  a320: { panes: 6, doors: [0.14, 0.56, 0.83], windows: [0.19, 0.79], titles: 'GEMU AIR', reg: 'HL3201' },
  b787: { panes: 4, doors: [0.12, 0.34, 0.62, 0.86], windows: [0.20, 0.80], titles: 'GEMU AIR', reg: 'HL8087' },
  b777: { panes: 6, doors: [0.11, 0.30, 0.52, 0.72, 0.88], windows: [0.20, 0.80], titles: 'GEMU 777', reg: 'HL7773' }
};

export function fuselageLivery(spec) {
  const key = `livery-${spec.id}`;
  const LV = LIVERY_SPEC[spec.id] || LIVERY_SPEC.a220;
  const W = 256, H = 1024;
  return makeTexture(key, W, H, (g, w, h) => {
    const L = spec.length, R = spec.fuselageR, CIRC = 2 * Math.PI * R;
    const { body, stripe, accent } = spec.livery;
    const pxU = w / CIRC;          // m → 둘레 픽셀
    const pyV = h / L;             // m → 길이 픽셀
    const vAt = m => m * pyV;
    g.fillStyle = body; g.fillRect(0, 0, w, h);
    // 동체 판금 이음새
    g.fillStyle = 'rgba(60,74,86,.075)';
    for (let m = 2; m < L; m += 2.3) g.fillRect(0, vAt(m), w, 1);
    for (let i = 0; i < 16; i++) g.fillRect(i * 16 + 3, 0, 1, h);
    // 배(하단) 패널 — 살짝만 다른 톤
    const belly = spec.livery.belly || ((spec.id === 'b787' || spec.id === 'b777') ? '#dfe5ea' : '#e7ebee');
    g.fillStyle = belly; g.fillRect(w * 0.315, 0, w * 0.37, h);
    g.fillStyle = 'rgba(120,134,146,.35)';
    g.fillRect(w * 0.315, 0, 1, h); g.fillRect(w * 0.684, 0, 1, h);
    // 카고 도어 표시 (배 쪽) — 얇은 이음새만
    g.fillStyle = 'rgba(120,132,140,.28)';
    for (const d of LV.doors) {
      g.fillRect(w * 0.44, vAt(d * L) + 10, w * 0.12, 1);
      g.fillRect(w * 0.44, vAt(d * L) + Math.round(2.2 * pyV), w * 0.12, 1);
      g.fillRect(w * 0.44, vAt(d * L) + 10, 1, Math.round(2.2 * pyV));
      g.fillRect(w * 0.56, vAt(d * L) + 10, 1, Math.round(2.2 * pyV));
    }
    // 윈도 라인 + 치트라인 (좌우 양쪽)
    const bandH = Math.max(2, Math.round(0.20 * pxU));
    for (const side of [-1, 1]) {
      const uWin = (side < 0 ? 0.205 : 0.795) * w;      // 창문 띠 — 옆면 살짝 위
      const uStr = (side < 0 ? 0.252 : 0.748) * w;      // 치트라인 — 옆면 정중앙
      const winW = Math.max(2, Math.round(0.26 * pxU));
      const winH = Math.max(3, Math.round(0.36 * pyV));
      const pitch = Math.max(6, 0.53 * pyV);
      const start = vAt(spec.noseLen + 1.4);
      const end = vAt(L - spec.tailLen - 1.0);
      for (let y = start; y < end; y += pitch) {
        const mPos = y / pyV;
        const inDoor = LV.doors.some(d => Math.abs(mPos - d * L) < 0.95);
        if (inDoor) continue;
        g.fillStyle = '#2c3f4e'; g.fillRect(uWin - winW / 2, y, winW, winH);
        g.fillStyle = 'rgba(168,214,238,.75)'; g.fillRect(uWin - winW / 2, y + 1, winW, 1);
        g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(uWin - winW / 2, y, winW, 1);
      }
      // 치트라인 (스트라이프 2 줄 + 액센트 핀)
      const top = vAt(spec.noseLen * 0.62);
      const bot = h - vAt(spec.tailLen * 0.5);
      g.fillStyle = stripe; g.fillRect(uStr - bandH * 1.25, top, bandH * 2.5, bot - top);
      g.fillStyle = accent; g.fillRect(uStr - bandH * 1.25, top, Math.max(1, bandH * 0.55), bot - top);
      g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(uStr + bandH * 0.75, top, Math.max(1, bandH * 0.35), bot - top);
      // 도어 (테두리·창·손잡이)
      const doorW = Math.max(6, 1.07 * pxU);
      const doorH = Math.max(8, 1.9 * pyV);
      for (const d of LV.doors) {
        const y = vAt(d * L) - doorH / 2;
        g.fillStyle = 'rgba(255,255,255,.55)';
        g.fillRect(uStr - doorW / 2, y, doorW, 1);
        g.fillRect(uStr - doorW / 2, y + doorH, doorW, 1);
        g.fillRect(uStr - doorW / 2, y, 1, doorH);
        g.fillRect(uStr + doorW / 2 - 1, y, 1, doorH);
        g.fillStyle = '#1d2b36';
        g.fillRect(uWin - winW / 2, y + doorH * 0.16, winW, winH);
        g.fillStyle = 'rgba(40,48,54,.65)';
        g.fillRect(uStr + doorW * 0.28, y + doorH * 0.44, Math.max(1, Math.round(0.05 * pxU)), Math.max(2, Math.round(0.5 * pyV)));
      }
    }
    // 조종실 앞유리 (기수 위쪽) — 기체별 분할 수
    const glzTop = vAt(spec.noseLen * 0.34);
    const glzBot = vAt(spec.noseLen * 0.76);
    const spread = 0.128;
    const panes = LV.panes;
    const drawPane = (ua, ub) => {
      for (const off of [0, w, -w]) {
        const x0 = ua * w + off, x1 = ub * w + off;
        if (x1 < -8 || x0 > w + 8) continue;
        const y0 = glzTop, y1 = glzBot;
        const dy = y1 - y0;
        g.beginPath();
        g.moveTo(x0 + (x1 - x0) * 0.16, y0);
        g.lineTo(x1 - (x1 - x0) * 0.16, y0);
        g.lineTo(x1, y1 - dy * 0.12);
        g.lineTo(x1 - (x1 - x0) * 0.08, y1);
        g.lineTo(x0 + (x1 - x0) * 0.08, y1);
        g.lineTo(x0, y1 - dy * 0.12);
        g.closePath();
        g.fillStyle = '#18252f'; g.fill();
        g.strokeStyle = '#0a1015'; g.lineWidth = 1; g.stroke();
        g.fillStyle = 'rgba(150,205,235,.30)';
        g.fillRect(x0 + (x1 - x0) * 0.14, y0 + 2, Math.max(1, (x1 - x0) * 0.22), Math.max(2, dy * 0.45));
      }
    };
    for (let i = 0; i < panes; i++) {
      const ua = -spread + (2 * spread) * i / panes;
      const ub = -spread + (2 * spread) * (i + 1) / panes;
      drawPane(ua + 0.003, ub - 0.003);
    }
    // 737 눈썹창
    if (LV.eyebrow) {
      g.fillStyle = '#1a2731';
      for (const u of [-0.045, 0.045]) g.fillRect(u * w + (u < 0 ? w : 0), vAt(spec.noseLen * 0.26), Math.max(3, 0.02 * w), Math.max(2, 0.14 * pyV));
    }
    // 항공사 타이틀 (길이 방향으로 읽히도록 90° 회전)
    const titleSize = Math.max(7, Math.round(0.55 * pyV));
    // 동체 UV 는 밖에서 볼 때 u 축이 뒤집혀 있어, 글자를 캔버스에서 뒤집어 그립니다.
    const sideText = (text, u, vm, size, color) => {
      g.save(); g.translate(u * w, vAt(vm)); g.rotate(-Math.PI / 2); g.scale(-1, 1);
      pixelText(g, text, 0, 0, size, color, 'center');
      g.restore();
    };
    sideText(LV.titles, 0.205, L * 0.235, titleSize, stripe);
    sideText(LV.titles, 0.795, L * 0.235, titleSize, stripe);
    // 등록기호
    sideText(LV.reg, 0.212, L * 0.93, Math.max(5, Math.round(0.3 * pyV)), 'rgba(40,52,62,.85)');
    sideText(LV.reg, 0.788, L * 0.93, Math.max(5, Math.round(0.3 * pyV)), 'rgba(40,52,62,.85)');
    // 안티콜리전 비콘 자리 표시
    g.fillStyle = '#c8323a';
    g.fillRect(w * 0.5 - 2, vAt(L * 0.52), 4, 4);
  }, { mip: true, flipY: false });
}

/** 주익 표면 (u=코드, v=스팬) — 판금·리브·워크웨이 */
export function wingSkin(spec) {
  const key = `wingskin-${spec.id}`;
  const { stripe } = spec.livery;
  return makeTexture(key, 256, 256, (g, w, h) => {
    g.fillStyle = '#dbe2e8'; g.fillRect(0, 0, w, h);
    // 판금 이음새 (스팬 방향)
    g.fillStyle = 'rgba(96,110,122,.42)';
    for (let y = 0; y < h; y += 11) g.fillRect(0, y, w, 1);
    // 스파 라인
    g.fillStyle = 'rgba(70,84,96,.45)';
    g.fillRect(w * 0.36, 0, 1, h); g.fillRect(w * 0.68, 0, 1, h);
    // 앞전 / 뒤전
    g.fillStyle = 'rgba(150,164,176,.65)'; g.fillRect(0, 0, w * 0.045, h);
    g.fillStyle = 'rgba(60,72,84,.25)'; g.fillRect(w * 0.965, 0, w * 0.035, h);
    // 워크웨이 (루트 근처)
    g.fillStyle = 'rgba(45,54,62,.45)';
    for (let y = 6; y < h * 0.26; y += 8) g.fillRect(w * 0.1, y, w * 0.42, 2);
    g.fillStyle = 'rgba(45,54,62,.7)';
    g.fillRect(w * 0.1, 4, w * 0.42, 1); g.fillRect(w * 0.1, h * 0.26, w * 0.42, 1);
    // 액센트 팁 밴드
    g.fillStyle = stripe; g.fillRect(0, h * 0.94, w, h * 0.06);
  }, { mip: true, flipY: false });
}

/** FMS 키패드 / 라디오 판 */
export function keypadTexture(spec, cfg = {}) {
  const key = `keypad-${spec.id}`;
  return makeTexture(key, 128, 128, (g, w, h) => {
    g.fillStyle = '#1c2228'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#101418'; g.fillRect(3, 3, w - 6, 26);
    g.font = 'bold 9px monospace'; g.fillStyle = '#7fd8e8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('GEMU FMS', w / 2, 11);
    g.fillStyle = '#8fd8a8'; g.fillText('1 2 3 . 4 5 6', w / 2, 22);
    for (let ry = 0; ry < 4; ry++) for (let cx = 0; cx < 6; cx++) {
      const x = 5 + cx * 20, y = 34 + ry * 20;
      g.fillStyle = '#2a333c'; g.fillRect(x, y, 17, 16);
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x, y, 17, 1);
    }
  }, { flipY: false });
}

/* ---------- 하늘/구름/불빛 ---------- */
export function cloudTexture() {
  return makeTexture('cloud', 96, 64, (g, w, h) => {
    const r = rng(909);
    g.clearRect(0, 0, w, h);
    const blobs = 30;
    for (let i = 0; i < blobs; i++) {
      const x = w / 2 + (r() - 0.5) * 62, y = h / 2 + (r() - 0.5) * 26;
      const rad = 4 + r() * 9;
      g.fillStyle = `rgba(255,255,255,${0.10 + r() * 0.14})`;
      for (let yy = -rad; yy <= rad; yy += 3) {
        for (let xx = -rad; xx <= rad; xx += 3) {
          if (xx * xx + yy * yy < rad * rad) g.fillRect(Math.round(x + xx), Math.round(y + yy), 3, 3);
        }
      }
    }
    g.fillStyle = 'rgba(210,228,240,.10)';
    for (let i = 0; i < 24; i++) g.fillRect(r() * w, h * 0.62 + r() * 12, 8, 3);
  });
}

export function glowTexture(color = '#fff6c8') {
  return makeTexture(`glow-${color}`, 32, 32, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

export function windsockTexture() {
  return makeTexture('windsock', 32, 32, (g, w, h) => {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? '#f2f2ee' : '#e2472f';
      g.fillRect(i * 8, 0, 8, h);
    }
  });
}

/* ---------- 조종실 계기 화면 (매 프레임 갱신) ---------- */
export function makeScreen(w = 256, h = 256) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  // 비행기 안에서 뒤쪽 면을 보므로 캔버스를 미리 좌우 반전해 글자가 바로 보이게 합니다.
  g.setTransform(-1, 0, 0, 1, w, 0);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return { canvas: c, ctx: g, texture: t };
}

export function drawPFD(g, w, h, s) {
  g.fillStyle = '#0d2130'; g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, r = h * 0.42;
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
  const pitch = (s.th || 0) * 180 / Math.PI;
  const px = pitch * (h / 70);
  g.fillStyle = '#2f71b5'; g.fillRect(0, 0, w, cy + px);
  g.fillStyle = '#7a5630'; g.fillRect(0, cy + px, w, h);
  g.strokeStyle = '#f4f6f8'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, cy + px); g.lineTo(w, cy + px); g.stroke();
  g.lineWidth = 1;
  for (let a = -30; a <= 30; a += 5) {
    if (!a) continue;
    const y = cy + (pitch - a) * (h / 70);
    const len = a % 10 ? 12 : 24;
    g.beginPath(); g.moveTo(cx - len, y); g.lineTo(cx + len, y); g.stroke();
  }
  g.restore();
  g.strokeStyle = '#c9d5dd'; g.lineWidth = 3;
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
  // bank
  g.save(); g.translate(cx, cy); g.rotate(-(s.ph || 0));
  g.strokeStyle = '#ffcf40'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(-r + 4, 0); g.lineTo(-r + 20, 0); g.lineTo(-r + 20, 8); g.stroke();
  g.beginPath(); g.moveTo(r - 4, 0); g.lineTo(r - 20, 0); g.lineTo(r - 20, 8); g.stroke();
  g.restore();
  g.fillStyle = '#ffcf40'; g.fillRect(cx - 3, cy - 2, 6, 5);
  // speed / altitude tape
  g.fillStyle = 'rgba(4,12,18,.88)';
  g.fillRect(0, h * 0.22, 38, h * 0.56); g.fillRect(w - 38, h * 0.22, 38, h * 0.56);
  const kt = Math.round((s.V || 0) * 1.944);
  const alt = Math.round((s.y || 0) * 3.281 / 10) * 10;
  pixelText(g, String(kt), 19, h / 2, 20, '#7dff9a');
  pixelText(g, String(alt), w - 19, h / 2, 18, '#7dff9a');
  pixelText(g, 'SPD', 19, h * 0.2, 9, '#8fb4d8');
  pixelText(g, 'ALT', w - 19, h * 0.2, 9, '#8fb4d8');
  // heading
  g.fillStyle = '#08131b'; g.fillRect(cx - 52, h - 30, 104, 22);
  // 화면 기준 오른쪽 선회 = HDG 증가 (input.js 의 좌우 부호와 같은 규칙)
  const hdg = ((((s.magHdg || 0) - (s.psi || 0) * 180 / Math.PI) % 360) + 360) % 360;
  pixelText(g, String(Math.round(hdg)).padStart(3, '0') + '°', cx, h - 19, 15, '#f2f6f8');
  // flight director
  g.strokeStyle = '#ff6ad5'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(cx - 34, cy); g.lineTo(cx - 10, cy); g.moveTo(cx + 10, cy); g.lineTo(cx + 34, cy); g.stroke();
}

/* ---------- 항법 지도(경로 레이더 #route-nd · 계기판 ND 공용) ----------
   좌표 규약: 활주로 로컬 x(+)는 3D 화면에서 왼쪽, z(+)는 활주로 진행 방향(화면 위).
   physics.js 의 이동식 (x += V·sin(psi), z += V·cos(psi)) 과
   main.js 의 기체 회전 (rotation.y = heading + psi) 기준입니다.
   → 화면 x = cx − (x − s.x)/scale, 화면 y = cy − (z − s.z)/scale
   → 기수(psi > 0 = 좌선회)는 화면 왼쪽을 향하도록 rotate(−psi)
   활주로는 항상 화면 위쪽(+z)이 활주로 끝 방향(활주로 기준 상방)입니다. */
export function drawNavMap(g, w, h, s, r, opt = {}) {
  const cx = opt.cx ?? w / 2, cy = opt.cy ?? h / 2;
  const radius = opt.radius ?? Math.min(w, h) * 0.425;
  const fontPx = opt.fontPx ?? Math.max(9, Math.round(radius / 7.5));
  const route = Array.isArray(s?.route) ? s.route : [];
  const idx = Math.max(0, Math.min(route.length, s?.routeIndex || 0));
  const len = r?.length || 0;
  const sx = s?.x || 0, sz = s?.z || 0;

  if (opt.rings) {
    g.strokeStyle = opt.ringsColor || '#354a60'; g.lineWidth = 1;
    for (const rad of opt.rings) { g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.stroke(); }
  }

  // 남은 경유점 · 활주로 문턱 · 활주로 끝이 모두 반경 안에 들어오는 배율
  let far = opt.minRange ?? 2500;
  for (const q of route.slice(idx)) far = Math.max(far, Math.hypot(q.x - sx, q.z - sz));
  if (len) far = Math.max(far, Math.hypot(sx, sz), Math.hypot(sx, sz - len));
  const scale = far / radius;
  const xy = (x, z) => [cx - (x - sx) / scale, cy - (z - sz) / scale];

  // 활주로: 문턱 (0,0) → 끝 (0,len)
  if (len) {
    const a = xy(0, 0), b = xy(0, len);
    g.strokeStyle = opt.runwayColor || '#ffffff';
    g.lineWidth = opt.runwayW ?? 3;
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    const hw = Math.max(3, (r.width || 45) / scale / 2);
    g.lineWidth = Math.max(1, (opt.runwayW ?? 3) - 1.5);
    g.beginPath(); g.moveTo(a[0] - hw, a[1]); g.lineTo(a[0] + hw, a[1]); g.stroke();
    g.strokeStyle = opt.runwayCenterColor || '#ffcf40';
    g.lineWidth = 1; g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    g.setLineDash([]);
  }

  // 항법 경로: 현재 위치 → 남은 경유점 → 활주로 문턱
  if (opt.route !== false) {
    g.strokeStyle = opt.routeColor || '#d963f5';
    g.lineWidth = opt.routeW ?? 1.5;
    g.beginPath(); g.moveTo(cx, cy);
    for (const q of route.slice(idx)) g.lineTo(...xy(q.x, q.z));
    if (len) g.lineTo(...xy(0, 0));
    g.stroke();
  }

  // 경유점: 지난 점은 어둡게, 남은 점은 밝게(다음 목표에는 고리)
  if (opt.waypoints !== false && route.length) {
    g.font = `${fontPx}px sans-serif`;
    g.textBaseline = 'alphabetic';
    const placed = [];
    const fits = rect => rect.x >= 1 && rect.y >= 1 && rect.x + rect.w <= w - 1 && rect.y + rect.h <= h - 1 &&
      !placed.some(p => rect.x < p.x + p.w && rect.x + rect.w > p.x && rect.y < p.y + p.h && rect.y + rect.h > p.y);
    const placeLabel = (q, i, done) => {
      const [x, y] = xy(q.x, q.z);
      const half = Math.max(2, Math.round(fontPx * 0.26));
      const tw = g.measureText(q.name).width, th = fontPx;
      // 라벨 자리: 오른쪽 → 왼쪽 → 위 → 아래 → 대각선 순으로 겹치지 않는 곳
      const cands = [
        { align: 'left', tx: x + half + 2, ty: y + 3 },
        { align: 'right', tx: x - half - 2, ty: y + 3 },
        { align: 'center', tx: x, ty: y - half - 2 },
        { align: 'center', tx: x, ty: y + half + th + 1 },
        { align: 'left', tx: x + half + 2, ty: y - half - 1 },
        { align: 'right', tx: x - half - 2, ty: y - half - 1 },
        { align: 'left', tx: x + half + 2, ty: y + half + th },
        { align: 'right', tx: x - half - 2, ty: y + half + th },
      ];
      let pick = null, rect = null;
      for (const c of cands) {
        const rx = c.align === 'left' ? c.tx : c.align === 'right' ? c.tx - tw : c.tx - tw / 2;
        const r = { x: rx, y: c.ty - th * 0.85, w: tw, h: th };
        if (fits(r)) { pick = c; rect = r; break; }
      }
      if (!pick) { // 자리가 없으면 캔버스 안으로 보정한 기본 자리
        const rx = x + half + 2 + tw <= w - 1 ? x + half + 2 : Math.max(1, Math.min(w - 1 - tw, x - half - 2 - tw));
        const ty = Math.max(fontPx, Math.min(h - 2, y + 3));
        pick = { align: 'left', tx: rx, ty };
        rect = { x: rx, y: ty - th * 0.85, w: tw, h: th };
      }
      placed.push(rect);
      return { color: done ? (opt.doneColor || '#546b80') : (opt.wpColor || '#e87dff'), half, label: pick };
    };
    const places = new Array(route.length);
    // 남은 경유점(특히 다음 목표)이 먼저 좋은 자리를 잡고, 지난 경유점은 나중에 배치합니다.
    route.forEach((q, i) => { if (i >= idx) places[i] = placeLabel(q, i, false); });
    route.forEach((q, i) => { if (i < idx && opt.completed !== false) places[i] = placeLabel(q, i, true); });
    route.forEach((q, i) => {
      const pl = places[i]; if (!pl) return;
      const [x, y] = xy(q.x, q.z);
      g.fillStyle = pl.color; g.fillRect(x - pl.half, y - pl.half, pl.half * 2, pl.half * 2);
      if (i === idx && opt.nextRing !== false) {
        g.strokeStyle = pl.color; g.lineWidth = 1;
        g.beginPath(); g.arc(x, y, pl.half + 3, 0, 7); g.stroke();
      }
      g.textAlign = pl.label.align; g.fillStyle = pl.color;
      g.fillText(q.name, pl.label.tx, pl.label.ty);
    });
    g.textAlign = 'left';
  }

  // 기수 화살표: psi > 0(좌선회)이면 화면 왼쪽을 가리키도록 −psi 회전
  if (opt.aircraft !== false) {
    const a = opt.aircraftSize ?? Math.max(8, Math.round(fontPx * 0.95));
    g.save(); g.translate(cx, cy); g.rotate(-(s?.psi || 0));
    g.fillStyle = opt.aircraftColor || '#ffffff';
    g.beginPath();
    g.moveTo(0, -a); g.lineTo(a * 0.66, a * 0.66); g.lineTo(0, a * 0.3); g.lineTo(-a * 0.66, a * 0.66);
    g.closePath(); g.fill();
    g.restore();
  }
  return { cx, cy, scale, xy };
}

export function drawND(g, w, h, s) {
  g.fillStyle = '#0a2030'; g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h * 0.62;
  const radius = Math.min(w * 0.34, h * 0.5);
  const fontPx = Math.max(9, Math.round(radius / 8));
  const r = s.runway || null;
  // 활주로·경로·경유점·기수 화살표는 경로 레이더(#route-nd)와 같은 함수로 그려
  // 3D 시야의 좌/우·진행 방향과 항상 같게 유지합니다.
  drawNavMap(g, w, h, s, r, {
    cx, cy, radius,
    rings: [radius / 3, radius * 2 / 3, radius], ringsColor: '#2e586b',
    fontPx, route: true, waypoints: true,
    routeColor: '#d963f5', wpColor: '#e87dff', doneColor: '#4f6478',
    runwayColor: '#d8e6ee', runwayCenterColor: '#ffcf40',
    routeW: Math.max(1.5, fontPx / 7), runwayW: Math.max(3, Math.round(fontPx / 3)),
    aircraftColor: '#f2f6f8', aircraftSize: Math.max(9, Math.round(fontPx * 0.95))
  });
  // 글라이드/로컬라이저 — 활주로가 오른쪽(x>0)이면 표시도 오른쪽(그쪽으로 붙으라는 표시)
  const dz = Math.max(1, -s.z || 1);
  const gs = Math.max(-2, Math.min(2, (Math.atan2(s.y || 0, dz) * 180 / Math.PI - 3) / 0.7));
  const loc = Math.max(-2, Math.min(2, (s.x || 0) / Math.max(300, dz) * 12));
  g.strokeStyle = '#9fb6c4'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(w - 50, h * 0.18); g.lineTo(w - 50, h * 0.82); g.stroke();
  g.beginPath(); g.moveTo(w * 0.2, h - 42); g.lineTo(w * 0.8, h - 42); g.stroke();
  g.fillStyle = '#ff6ad5';
  g.beginPath(); g.moveTo(w - 50 + loc * 12, h * 0.5 + gs * 22); g.lineTo(w - 43 + loc * 12, h * 0.5 + gs * 22 + 7); g.lineTo(w - 57 + loc * 12, h * 0.5 + gs * 22 + 7); g.fill();
  pixelText(g, 'GS', w - 50, h * 0.14, 9, '#9fb6c4');
  pixelText(g, 'LOC', w * 0.5, h - 28, 9, '#9fb6c4');
  pixelText(g, String(Math.round((s.V || 0) * 1.944)) + 'KT', cx, h * 0.12, 11, '#7dff9a');
  pixelText(g, 'WIND ' + Math.round(s.windKt || 0) + 'KT', cx, h * 0.06, 9, '#9fb6c4');
  // HDG(화면 오른쪽 선회 = 증가, hud.js·drawPFD 와 같은 규칙)와 다음 경유점
  const hdg = ((((s.magHdg || 0) - (s.psi || 0) * 180 / Math.PI) % 360) + 360) % 360;
  const hdgText = String(Math.round(hdg) % 360 || 360).padStart(3, '0');
  pixelText(g, 'HDG ' + hdgText + '°', 8, h * 0.06, fontPx, '#f2f6f8', 'left');
  const p = s.route?.[s.routeIndex];
  if (p) {
    pixelText(g, p.name, 8, h * 0.14, fontPx, '#e87dff', 'left');
    pixelText(g, (Math.hypot(p.x - (s.x || 0), p.z - (s.z || 0)) / 1852).toFixed(1) + 'NM', 8, h * 0.21, Math.max(8, fontPx - 1), '#9fb6c4', 'left');
  } else if (r?.designator) {
    pixelText(g, 'RWY ' + r.designator, 8, h * 0.14, fontPx, '#e87dff', 'left');
  }
}

export function drawEICAS(g, w, h, s) {
  g.fillStyle = '#10202c'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#16242e'; g.fillRect(0, 0, w, 28);
  pixelText(g, 'ENGINE', w / 2, 15, 13, '#9fd8e8');
  const n1 = Math.round((s.n1 || 0) * 100);
  const count = Math.max(1, s.engineCount || 2);
  const bw = count >= 4 ? 34 : 44;
  for (let i = 0; i < count; i++) {
    // 2발 기체는 기존 그대로(0.3·0.7w), 4발 기체(b747·a380)는 4개 N1 게이지를 고르게 표시
    const x = count >= 4 ? w * (0.125 + i * 0.25) : w * (0.3 + i * 0.4);
    const v = Math.max(0, n1 - (s.engineOut && i === 0 ? 78 : 0));
    g.fillStyle = '#10202a'; g.fillRect(x - bw / 2, 44, bw, 100);
    g.fillStyle = v > 92 ? '#ffcf40' : '#5ee08a';
    g.fillRect(x - bw / 2 + 4, 140 - v, bw - 8, v);
    g.strokeStyle = '#4d7a8e'; g.lineWidth = 2; g.strokeRect(x - bw / 2, 44, bw, 100);
    pixelText(g, String(Math.round(v)), x, 164, count >= 4 ? 14 : 16, '#dff3f8');
    pixelText(g, 'ENG ' + (i + 1), x, 186, count >= 4 ? 8 : 10, '#8fb4d8');
  }
  const rows = [
    ['GEAR', s.gear > 0.9 ? 'DOWN' : s.gear < 0.1 ? 'UP' : 'MOVE', s.gear > 0.9 ? '#5ee08a' : '#ffcf40'],
    ['FLAPS', ['0', '10', '20', '30'][Math.round(s.flaps || 0)] + '°', '#8fd8ff'],
    ['SPOILER', s.spoiler > 0.5 ? 'UP' : 'DN', s.spoiler > 0.5 ? '#ffcf40' : '#8fa8b8'],
    ['BRAKE', s.brakeFail ? 'FAIL' : s.brake ? 'ON' : 'OFF', s.brakeFail ? '#ff5b5b' : s.brake ? '#ffcf40' : '#8fa8b8'],
    ['REV', s.reverse ? 'ON' : 'OFF', s.reverse ? '#ffcf40' : '#8fa8b8'],
  ];
  rows.forEach(([label, val, color], i) => {
    const y = 208 + i * 20;
    if (y > h - 8) return;
    pixelText(g, label, 12, y, 11, '#8fb4d8', 'left');
    pixelText(g, val, w - 12, y, 12, color, 'right');
  });
}

export function drawMap(g, w, h, airport, runway, s) {
  g.fillStyle = '#0b1a12'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2f6b46'; g.lineWidth = 1;
  for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.fillStyle = '#2f6b46'; g.fillRect(w * 0.2, h * 0.2, w * 0.6, h * 0.6);
  pixelText(g, airport.id, w / 2, 14, 14, '#8fe0a8');
}

/* ---------- 그림자용 ---------- */
export function shadowTexture() {
  return makeTexture('shadow', 64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,.55)');
    gr.addColorStop(0.5, 'rgba(0,0,0,.28)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

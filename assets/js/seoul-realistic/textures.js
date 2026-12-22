// 🎨 절차적 고해상도 텍스처 (아스팔트·노면·건물 창문·물결·표지·구름)
import * as T from '../landing/vendor/three.module.min.js';

const cache = new Map();
const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
};
function canvasTex(c, { srgb = true, repeat = true, aniso = 4 } = {}) {
  const t = new T.CanvasTexture(c);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  if (repeat) { t.wrapS = T.RepeatWrapping; t.wrapT = T.RepeatWrapping; }
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}
// 캔버스 패턴도 캐시 키로 공유
function cached(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

function rand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* ---------- 아스팔트 ---------- */
export function asphaltTextures() {
  return cached('asphalt', () => {
    const S = 512, c = mk(S, S), x = c.getContext('2d');
    const r = rand(9271);
    x.fillStyle = '#33373c'; x.fillRect(0, 0, S, S);
    // 굵은 자갈 그레인
    for (let i = 0; i < 28000; i++) {
      const px = r() * S, py = r() * S, v = 40 + Math.floor(r() * 70);
      const a = 0.18 + r() * 0.35;
      x.fillStyle = `rgba(${v},${v + 2},${v + 4},${a})`;
      const sz = r() < 0.86 ? 1 + r() * 1.3 : 2 + r() * 2.2;
      x.fillRect(px, py, sz, sz);
    }
    // 은은한 패치 얼룩(아스팔트 보수 자국)
    for (let i = 0; i < 14; i++) {
      const px = r() * S, py = r() * S, rad = 30 + r() * 70;
      const g = x.createRadialGradient(px, py, 0, px, py, rad);
      const dark = r() < 0.5;
      g.addColorStop(0, dark ? 'rgba(20,22,25,0.16)' : 'rgba(120,124,128,0.10)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    // 균열
    x.strokeStyle = 'rgba(12,13,15,0.55)'; x.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      let px = r() * S, py = r() * S;
      x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 14; k++) {
        px += (r() - 0.5) * 26; py += (r() - 0.3) * 22;
        x.lineTo(px, py);
      }
      x.stroke();
    }
    // 타이어 마모 자국(세로 방향 은은한 띠)
    for (let i = 0; i < 3; i++) {
      const px = (0.16 + i * 0.32) * S;
      const g = x.createLinearGradient(px - 22, 0, px + 22, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(15,16,18,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(px - 24, 0, 48, S);
    }
    const map = canvasTex(c, { aniso: 8 });

    // 거칠기(roughness) 맵 — 미세 입자
    const rc = mk(256, 256), rx = rc.getContext('2d');
    const rr = rand(5512);
    rx.fillStyle = '#d0d0d0'; rx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) {
      const v = 165 + Math.floor(rr() * 90);
      rx.fillStyle = `rgba(${v},${v},${v},0.6)`;
      rx.fillRect(rr() * 256, rr() * 256, 2, 2);
    }
    const rough = canvasTex(rc, { srgb: false });
    return { map, rough };
  });
}

/* ---------- 보도블록 ---------- */
export function sidewalkTextures() {
  return cached('sidewalk', () => {
    const S = 256, c = mk(S, S), x = c.getContext('2d');
    const r = rand(3311);
    x.fillStyle = '#8b8d8c'; x.fillRect(0, 0, S, S);
    const bw = 32, bh = 16;
    for (let row = 0; row < S / bh; row++) {
      for (let col = -1; col < S / bw + 1; col++) {
        const ox = (row % 2) * bw / 2;
        const v = 132 + Math.floor(r() * 26);
        x.fillStyle = `rgb(${v - 4},${v - 2},${v})`;
        x.fillRect(col * bw + ox + 1, row * bh + 1, bw - 2, bh - 2);
      }
    }
    x.strokeStyle = 'rgba(50,52,55,0.35)'; x.lineWidth = 1;
    for (let row = 0; row <= S / bh; row++) { x.beginPath(); x.moveTo(0, row * bh); x.lineTo(S, row * bh); x.stroke(); }
    for (let i = 0; i < 1600; i++) {
      const v = 100 + Math.floor(r() * 90);
      x.fillStyle = `rgba(${v},${v},${v},0.25)`;
      x.fillRect(r() * S, r() * S, 2, 2);
    }
    return { map: canvasTex(c) };
  });
}

/* ---------- 물결 노멀맵 + 색 ---------- */
export function waterTextures() {
  return cached('water', () => {
    const S = 256;
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S * Math.PI * 2, v = y / S * Math.PI * 2;
      h[y * S + x] =
        Math.sin(u * 3 + Math.sin(v * 2) * 1.4) * 0.5 +
        Math.sin(v * 5 + u * 2) * 0.3 +
        Math.sin((u + v) * 7) * 0.15 +
        Math.cos(u * 9 - v * 4) * 0.08;
    }
    const nc = mk(S, S), nx = nc.getContext('2d');
    const img = nx.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const hl = h[y * S + ((x - 1 + S) % S)], hr = h[y * S + ((x + 1) % S)];
      const hu = h[((y - 1 + S) % S) * S + x], hd = h[((y + 1) % S) * S + x];
      const dx = (hr - hl) * 1.6, dy = (hd - hu) * 1.6;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * S + x) * 4;
      img.data[i] = Math.floor(((-dx / l) * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.floor(((-dy / l) * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.floor((1 / l * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
    nx.putImageData(img, 0, 0);
    const normalMap = canvasTex(nc, { srgb: false, aniso: 4 });

    // 잔물결 하이라이트 색상(반투명 레이어용)
    const cc = mk(256, 256), cx = cc.getContext('2d');
    cx.fillStyle = 'rgba(255,255,255,0)'; cx.fillRect(0, 0, 256, 256);
    const rr = rand(4411);
    for (let i = 0; i < 280; i++) {
      const px = rr() * 256, py = rr() * 256, w = 10 + rr() * 34;
      cx.fillStyle = `rgba(255,255,255,${0.05 + rr() * 0.12})`;
      cx.beginPath(); cx.ellipse(px, py, w, 1.2 + rr() * 1.8, 0, 0, Math.PI * 2); cx.fill();
    }
    const glitter = canvasTex(cc);
    return { normalMap, glitter };
  });
}

/* ---------- 건물 외벽 (bay 4m × floor 3.6m = 1 타일) ---------- */
function facadeStyle(name, opts) {
  return cached('facade:' + name, () => {
    const S = 128, W = 256;
    const c = mk(W, W), x = c.getContext('2d');
    const e = mk(W, W), ex = e.getContext('2d');
    const r = rand(opts.seed || 7);
    ex.fillStyle = '#000'; ex.fillRect(0, 0, W, W);
    const lit = opts.lit ?? 0.34;
    const warm = opts.warm || '#ffd9a0';

    // 야간에 켜진 실내 창 — 부드러운 그라데이션 + 블라인드 + 커튼 + 멀리언 (과노출 방지)
    const litWindow = (ox, oy, w, h, cols = 1, rows = 2) => {
      const cool = r() < 0.22; // 사무실 형광등(차가운 흰빛) 섞기
      const top = cool ? '#e6f0ff' : warm, bot = cool ? '#7f93b8' : '#7d5229';
      const g = ex.createLinearGradient(0, oy, 0, oy + h);
      g.addColorStop(0, top); g.addColorStop(0.55, top); g.addColorStop(1, bot);
      ex.globalAlpha = 0.40 + r() * 0.24; ex.fillStyle = g; ex.fillRect(ox, oy, w, h); ex.globalAlpha = 1;
      if (r() < 0.6) { // 블라인드 줄무늬
        const n = 3 + Math.floor(r() * 4);
        ex.fillStyle = 'rgba(25,14,6,0.32)';
        for (let i = 0; i < n; i++) ex.fillRect(ox, oy + 2 + i * ((h - 4) / n), w, 2);
      }
      if (r() < 0.45) { // 커튼
        const cw = w * (0.12 + r() * 0.18);
        ex.fillStyle = 'rgba(18,10,5,0.48)';
        ex.fillRect(ox, oy, cw, h); if (r() < 0.6) ex.fillRect(ox + w - cw, oy, cw, h);
      }
      ex.fillStyle = 'rgba(0,0,0,0.9)';
      for (let i = 1; i < cols; i++) ex.fillRect(ox + (w * i / cols) - 1, oy, 2, h);
      for (let j = 1; j < rows; j++) ex.fillRect(ox, oy + (h * j / rows) - 1, w, 2);
    };

    const paintTile = (ox, oy) => {
      if (opts.kind === 'glass') {
        // 커튼월 유리 (bay 4m × floor 3.6m = 2×2 페인)
        const g = x.createLinearGradient(ox, oy, ox + S, oy + S);
        g.addColorStop(0, opts.glass[0]); g.addColorStop(0.55, opts.glass[1]); g.addColorStop(1, opts.glass[2]);
        x.fillStyle = g; x.fillRect(ox, oy, S, S);
        x.fillStyle = 'rgba(255,255,255,0.08)';
        x.beginPath(); x.moveTo(ox, oy + S * 0.15); x.lineTo(ox + S * 0.6, oy); x.lineTo(ox + S, oy); x.lineTo(ox + S, oy + S * 0.2); x.lineTo(ox, oy + S * 0.9); x.closePath(); x.fill();
        // 스팬드럴(층간 띠) + 수직 멀리언
        x.fillStyle = opts.frame || 'rgba(30,42,55,0.85)';
        x.fillRect(ox, oy, S, 7); x.fillRect(ox, oy, 5, S); x.fillRect(ox + S - 5, oy, 5, S);
        x.fillStyle = 'rgba(20,30,42,0.35)'; x.fillRect(ox, oy + S / 2 - 1, S, 2);
        if (opts.fins) { x.fillStyle = 'rgba(220,235,250,0.20)'; for (let i = 0; i < 4; i++) x.fillRect(ox + 10 + i * 30, oy + 7, 2, S - 7); }
        // 페인별 조명 (층별로 밝은 층/어두운 층을 섞어 사무실 층 단위 점등처럼)
        const floorLit = r() < 0.55 ? lit : lit * 0.22;
        for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) {
          const wx = ox + 7 + px * ((S - 14) / 2), wy = oy + 9 + py * ((S - 14) / 2);
          const ww = (S - 14) / 2 - 2, wh = (S - 14) / 2 - 2;
          if (r() < floorLit) litWindow(wx, wy, ww, wh, 1, 2);
          else { ex.fillStyle = 'rgba(30,58,96,0.10)'; ex.fillRect(wx, wy, ww, wh); }
        }
        ex.fillStyle = 'rgba(0,0,0,0.85)';
        ex.fillRect(ox, oy + S / 2 - 1, S, 2); ex.fillRect(ox + S / 2 - 1, oy, 2, S);
      } else if (opts.kind === 'concrete' || opts.kind === 'brick' || opts.kind === 'apartment') {
        if (opts.kind === 'concrete') {
          x.fillStyle = opts.wall || '#b9b3a6'; x.fillRect(ox, oy, S, S);
          for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(${r() < 0.5 ? 30 : 255},${r() < 0.5 ? 30 : 255},${r() < 0.5 ? 30 : 255},0.03)`; x.fillRect(ox + r() * S, oy + r() * S, 8 + r() * 30, 6 + r() * 26); }
          x.fillStyle = 'rgba(50,46,40,0.35)'; x.fillRect(ox, oy + S - 3, S, 3);
        } else if (opts.kind === 'brick') {
          x.fillStyle = opts.wall || '#8a4f3f'; x.fillRect(ox, oy, S, S);
          x.strokeStyle = 'rgba(40,22,18,0.35)'; x.lineWidth = 1;
          for (let row = 0; row < S / 10; row++) {
            x.beginPath(); x.moveTo(ox, oy + row * 10 + 0.5); x.lineTo(ox + S, oy + row * 10 + 0.5); x.stroke();
            const offb = (row % 2) * 13;
            for (let col = 0; col < S / 26 + 1; col++) { x.beginPath(); x.moveTo(ox + col * 26 + offb, oy + row * 10); x.lineTo(ox + col * 26 + offb, oy + row * 10 + 10); x.stroke(); }
          }
        } else {
          x.fillStyle = opts.wall || '#d8cfbe'; x.fillRect(ox, oy, S, S);
          x.fillStyle = 'rgba(120,110,95,0.25)'; x.fillRect(ox, oy + S - 10, S, 10);
          x.fillStyle = 'rgba(120,110,95,0.16)'; x.fillRect(ox + S * 0.48, oy, 3, S);
        }
        // 창 1~2개
        const wy0 = opts.kind === 'apartment' ? 22 : 22, wh = opts.kind === 'apartment' ? 56 : 58;
        const panes = opts.kind === 'apartment' ? [[24, wy0, S - 48, wh, 2]] : [[16, wy0, 42, wh, 1], [70, wy0, 42, wh, 1]];
        for (const [px, py, pw, ph, pc] of panes) {
          x.fillStyle = opts.frame || '#5e5a52'; x.fillRect(ox + px - 3, oy + py - 3, pw + 6, ph + 6);
          const gg = x.createLinearGradient(0, oy + py, 0, oy + py + ph);
          gg.addColorStop(0, '#5f7d97'); gg.addColorStop(0.5, '#31465a'); gg.addColorStop(1, '#22303e');
          x.fillStyle = gg; x.fillRect(ox + px, oy + py, pw, ph);
          x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(ox + px, oy + py, pw * 0.34, ph);
          x.fillStyle = opts.frame || '#5e5a52'; x.fillRect(ox + px + pw / 2 - 1, oy + py, 2, ph); x.fillRect(ox + px, oy + py + ph * 0.42, pw, 2);
          if (opts.kind === 'apartment') { x.fillStyle = 'rgba(240,240,240,0.35)'; x.fillRect(ox + px, oy + py + ph - 6, pw, 4); }
          if (r() < lit) litWindow(ox + px, oy + py, pw, ph, pc, 2);
          else { ex.fillStyle = 'rgba(40,72,112,0.10)'; ex.fillRect(ox + px, oy + py, pw, ph); }
        }
      } else if (opts.kind === 'gold') {
        const g = x.createLinearGradient(ox, oy, ox + S, oy + S);
        g.addColorStop(0, '#e8c268'); g.addColorStop(0.4, '#b98a2e'); g.addColorStop(0.7, '#f4d78a'); g.addColorStop(1, '#a4761e');
        x.fillStyle = g; x.fillRect(ox, oy, S, S);
        x.fillStyle = 'rgba(70,48,10,0.55)'; x.fillRect(ox, oy, S, 5); x.fillRect(ox, oy, 4, S); x.fillRect(ox + S - 4, oy, 4, S);
        x.fillStyle = 'rgba(255,245,200,0.18)'; x.fillRect(ox + 8, oy + 6, 26, S - 12);
        if (r() < lit) litWindow(ox + 6, oy + 6, S - 12, S - 12, 2, 2);
      }
    };
    for (const [ox, oy] of [[0, 0], [S, 0], [0, S], [S, S]]) paintTile(ox, oy);
    return {
      map: canvasTex(c, { aniso: 4 }),
      emissive: canvasTex(e, { aniso: 2 }),
    };
  });
}

export function facadeTextures() {
  return {
    glassBlue: facadeStyle('glassBlue', { kind: 'glass', seed: 11, glass: ['#3e6f9c', '#27496c', '#182f4b'], frame: 'rgba(18,30,45,0.85)', fins: true, lit: 0.30 }),
    glassTeal: facadeStyle('glassTeal', { kind: 'glass', seed: 23, glass: ['#3f8d96', '#235a66', '#12343e'], frame: 'rgba(16,38,44,0.85)', fins: true, lit: 0.26 }),
    glassDark: facadeStyle('glassDark', { kind: 'glass', seed: 37, glass: ['#39465a', '#202a3a', '#101824'], frame: 'rgba(10,14,22,0.9)', lit: 0.34, warm: '#ffe6b8' }),
    concrete: facadeStyle('concrete', { kind: 'concrete', seed: 41, wall: '#b7b0a2', frame: '#5f5a50', lit: 0.20 }),
    concreteDark: facadeStyle('concreteDark', { kind: 'concrete', seed: 43, wall: '#8d8c88', frame: '#3f4247', lit: 0.22, warm: '#ffd58c' }),
    brick: facadeStyle('brick', { kind: 'brick', seed: 53, wall: '#8d5343', lit: 0.18 }),
    brickDark: facadeStyle('brickDark', { kind: 'brick', seed: 59, wall: '#6b4a40', lit: 0.20 }),
    apartment: facadeStyle('apartment', { kind: 'apartment', seed: 61, wall: '#d6cdbb', lit: 0.22 }),
    apartmentWarm: facadeStyle('apartmentWarm', { kind: 'apartment', seed: 67, wall: '#c8b8a0', lit: 0.24 }),
    gold: facadeStyle('gold', { kind: 'gold', seed: 71, lit: 0.18 }),
  };
}

/* ---------- 63빌딩·롯데타워 전용 커튼월 ---------- */
export function towerCurtainTextures(kind = 'lotte') {
  return cached('tower:' + kind, () => {
    const W = 256, H = 512;
    const c = mk(W, H), x = c.getContext('2d');
    const e = mk(W, H), ex = e.getContext('2d');
    const r = rand(kind === 'lotte' ? 811 : 977);
    ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
    if (kind === 'lotte') {
      const g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#7fa6c9'); g.addColorStop(0.3, '#456a8d'); g.addColorStop(0.6, '#6d94b6'); g.addColorStop(1, '#2b4560');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      // 수직 루버(금속 핀) 촘촘히
      for (let i = 0; i < W; i += 8) {
        x.fillStyle = i % 16 === 0 ? 'rgba(225,238,250,0.26)' : 'rgba(15,28,44,0.32)';
        x.fillRect(i, 0, 2, H);
      }
      // 층별 수평선
      for (let y = 0; y < H; y += 10) {
        x.fillStyle = 'rgba(12,22,36,0.42)'; x.fillRect(0, y, W, 1.6);
      }
      // 야간: 일부 층 LED + 층별로 이어지는 창문 점등
      for (let y = 0; y < H; y += 10) {
        const band = r();
        if (r() < 0.42) {
          const start = Math.floor(r() * (W / 8)), span = 3 + Math.floor(r() * 16);
          ex.fillStyle = r() < 0.7 ? '#ffe7b0' : '#bfe4ff'; ex.globalAlpha = 0.35 + r() * 0.35;
          for (let bx = start * 8; bx < Math.min(W, (start + span) * 8); bx += 8) ex.fillRect(bx + 1, y + 1, 6, 8);
          ex.globalAlpha = 1;
        }
        if (band < 0.07) {
          ex.fillStyle = r() < 0.5 ? '#7fd6ff' : '#ff9ad5'; ex.globalAlpha = 0.75;
          ex.fillRect(0, y, W, 2.5);
        }
        ex.globalAlpha = 1;
      }
    } else if (kind === 'b63') {
      const g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#f4d98a'); g.addColorStop(0.35, '#c99a3b'); g.addColorStop(0.6, '#f7e3a2'); g.addColorStop(1, '#9b7124');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 10) { x.fillStyle = 'rgba(88,60,14,0.55)'; x.fillRect(0, y, W, 2); }
      for (let i = 0; i < W; i += 16) { x.fillStyle = 'rgba(255,248,220,0.22)'; x.fillRect(i, 0, 3, H); }
      for (let y = 0; y < H; y += 10) for (let bx = 0; bx < W; bx += 16) {
        if (r() < 0.25) { ex.fillStyle = '#ffe7a8'; ex.globalAlpha = 0.25 + r() * 0.3; ex.fillRect(bx + 2, y + 2, 12, 7); }
      }
      ex.globalAlpha = 1;
    } else {
      // generic landmark glass (coex, cityhall) — 잔잔한 커튼월 그리드
      const g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#8fb9d6'); g.addColorStop(0.5, '#4a7898'); g.addColorStop(1, '#27465e');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 12) { x.fillStyle = 'rgba(14,28,42,0.62)'; x.fillRect(0, y, W, 3); }
      for (let i = 0; i < W; i += 16) { x.fillStyle = 'rgba(220,236,250,0.22)'; x.fillRect(i, 0, 2, H); }
      for (let y = 0; y < H; y += 12) for (let bx = 0; bx < W; bx += 16) {
        if (r() < 0.2) { ex.fillStyle = r() < 0.7 ? '#ffe2a6' : '#c8ecff'; ex.globalAlpha = 0.22 + r() * 0.22; ex.fillRect(bx + 2, y + 3, 12, 8); }
      }
      ex.globalAlpha = 1;
    }
    return { map: canvasTex(c, { aniso: 8 }), emissive: canvasTex(e, { aniso: 2 }) };
  });
}

/* ---------- 노면 화살표 ---------- */
export function arrowTexture(type = 'straight') {
  return cached('arrow:' + type, () => {
    const W = 128, H = 256, c = mk(W, H), x = c.getContext('2d');
    x.clearRect(0, 0, W, H);
    x.strokeStyle = '#f4f4ef'; x.fillStyle = '#f4f4ef';
    x.lineWidth = 20; x.lineCap = 'butt'; x.lineJoin = 'round';
    if (type === 'straight') {
      x.beginPath(); x.moveTo(W / 2, H - 16); x.lineTo(W / 2, 76); x.stroke();
      x.beginPath(); x.moveTo(W / 2, 12); x.lineTo(W / 2 + 38, 96); x.lineTo(W / 2 - 38, 96); x.closePath(); x.fill();
    } else {
      const dir = type === 'left' ? -1 : 1;
      x.beginPath(); x.moveTo(W / 2, H - 16); x.lineTo(W / 2, 108);
      x.quadraticCurveTo(W / 2, 72, W / 2 + dir * 36, 72); x.stroke();
      x.beginPath();
      x.moveTo(W / 2 + dir * 52, 72);
      x.lineTo(W / 2 + dir * 14, 40);
      x.lineTo(W / 2 + dir * 14, 104);
      x.closePath(); x.fill();
    }
    return canvasTex(c, { repeat: false, aniso: 4 });
  });
}

/* ---------- 속도제한 표지 · 노면 숫자 ---------- */
export function speedSignTexture(speed) {
  return cached('speed:' + speed, () => {
    const S = 256, c = mk(S, S), x = c.getContext('2d');
    x.clearRect(0, 0, S, S);
    x.beginPath(); x.arc(S / 2, S / 2, 116, 0, Math.PI * 2); x.fillStyle = '#f7f7f2'; x.fill();
    x.lineWidth = 26; x.strokeStyle = '#d8262c'; x.stroke();
    x.fillStyle = '#16181c'; x.font = 'bold 116px "Noto Sans KR", Arial, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(speed), S / 2, S / 2 + 8);
    return canvasTex(c, { repeat: false, aniso: 4 });
  });
}
export function roadNumberTexture(speed) {
  return cached('roadnum:' + speed, () => {
    const W = 128, H = 256, c = mk(W, H), x = c.getContext('2d');
    x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(245,245,238,0.92)';
    x.font = 'bold 122px "Noto Sans KR", Arial, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    // 도로면에선 진행 방향으로 읽히게 세로 압축 글자
    x.save(); x.translate(W / 2, H / 2); x.scale(0.78, 1.7); x.fillText(String(speed), 0, 0); x.restore();
    return canvasTex(c, { repeat: false, aniso: 4 });
  });
}

/* ---------- 신호등 (3구) ---------- */
export function trafficLightTexture(lit = 'green') {
  return cached('traffic:' + lit, () => {
    const W = 128, H = 48, c = mk(W, H), x = c.getContext('2d');
    x.fillStyle = '#14171b'; x.fillRect(0, 0, W, H);
    const cols = [['red', '#ff3b30', '#3a1412'], ['yellow', '#ffcc33', '#3a3012'], ['green', '#37e06b', '#123a1e']];
    cols.forEach(([k, on, off], i) => {
      x.beginPath(); x.arc(22 + i * 42, H / 2, 14, 0, Math.PI * 2);
      x.fillStyle = k === lit ? on : off; x.fill();
      if (k === lit) { x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.arc(18 + i * 42, H / 2 - 4, 4, 0, Math.PI * 2); x.fill(); }
    });
    return canvasTex(c, { repeat: false });
  });
}

/* ---------- 구름 · 태양 글로우 ---------- */
export function cloudTexture(seed = 1) {
  return cached('cloud:' + seed, () => {
    const S = 256, c = mk(S, S), x = c.getContext('2d');
    const r = rand(seed * 7919 + 13);
    x.clearRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) {
      const rad = 18 + r() * 40;
      const px = rad + 8 + r() * Math.max(1, S - 2 * rad - 16);
      const py = rad + 26 + r() * Math.max(1, S - 2 * rad - 48);
      const g = x.createRadialGradient(px, py - rad * 0.25, 2, px, py, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.85)');
      g.addColorStop(0.55, 'rgba(250,250,255,0.4)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2); x.fill();
    }
    return canvasTex(c, { repeat: false });
  });
}
export function glowTexture(inner = 'rgba(255,244,200,1)', outer = 'rgba(255,170,80,0)') {
  return cached('glow:' + inner, () => {
    const S = 128, c = mk(S, S), x = c.getContext('2d');
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, inner); g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.55)')); g.addColorStop(1, outer);
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    return canvasTex(c, { repeat: false });
  });
}

/* ---------- 잔디 · 흙 ---------- */
export function grassTexture() {
  return cached('grass', () => {
    const S = 256, c = mk(S, S), x = c.getContext('2d');
    const r = rand(7319);
    x.fillStyle = '#5f7d4c'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 14000; i++) {
      const g = 90 + Math.floor(r() * 70);
      x.fillStyle = `rgba(${g - 40},${g},${g - 58},0.5)`;
      x.fillRect(r() * S, r() * S, 1.5, 2 + r() * 2);
    }
    return canvasTex(c);
  });
}

/* ---------- 유리 커튼월(시청 파도·DDP 패널) ---------- */
export function waveGlassTexture() {
  return cached('waveglass', () => {
    const W = 256, H = 256, c = mk(W, H), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#cfe7f4'); g.addColorStop(0.35, '#7fb1d2'); g.addColorStop(0.7, '#42799e'); g.addColorStop(1, '#284f6b');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < W; i += 16) { x.fillStyle = 'rgba(18,36,52,0.45)'; x.fillRect(i, 0, 2, H); }
    for (let y = 0; y < H; y += 14) { x.fillStyle = 'rgba(200,228,246,0.25)'; x.fillRect(0, y, W, 1.6); }
    // 물결 하이라이트
    x.strokeStyle = 'rgba(255,255,255,0.16)'; x.lineWidth = 12;
    x.beginPath(); x.moveTo(0, 70); x.bezierCurveTo(70, 20, 170, 120, W, 60); x.stroke();
    return canvasTex(c, { aniso: 4 });
  });
}
export function aluminumPanelTexture() {
  return cached('aluminum', () => {
    const S = 256, c = mk(S, S), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#eef1f3'); g.addColorStop(0.4, '#b9c0c7'); g.addColorStop(0.7, '#dfe4e8'); g.addColorStop(1, '#9aa3ab');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.strokeStyle = 'rgba(70,80,90,0.5)'; x.lineWidth = 1.5;
    for (let i = 0; i <= S; i += 32) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.stroke();
      x.beginPath(); x.moveTo(0, i); x.lineTo(S, i); x.stroke();
    }
    return canvasTex(c, { aniso: 4 });
  });
}
export function roofTexture() {
  return cached('roof', () => {
    const S = 128, c = mk(S, S), x = c.getContext('2d');
    const r = rand(2201);
    x.fillStyle = '#4b4d50'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 1600; i++) {
      const v = 55 + Math.floor(r() * 45);
      x.fillStyle = `rgba(${v},${v},${v},0.4)`;
      x.fillRect(r() * S, r() * S, 2 + r() * 4, 1 + r() * 3);
    }
    x.strokeStyle = 'rgba(20,20,22,0.4)'; x.strokeRect(2, 2, S - 4, S - 4);
    return canvasTex(c);
  });
}

/* ---------- 언리얼 블룸 대용: 부드러운 저해상 텍스처(네온 간판) ---------- */
export function neonSignTexture(kind = 0) {
  return cached('neon:' + kind, () => {
    const W = 256, H = 64, c = mk(W, H), x = c.getContext('2d');
    const palettes = [
      ['#ff5fa2', '#ffd36e', 'SEOUL NIGHT'],
      ['#5fe3ff', '#c28bff', 'GANGNAM 21'],
      ['#ff9d4d', '#ffe65c', 'HONGDAE'],
      ['#7dffb2', '#5fc8ff', 'JAMSIL'],
      ['#ff6b6b', '#ffb36b', '여의도 FINANCE'],
    ];
    const [a, b, text] = palettes[kind % palettes.length];
    x.fillStyle = 'rgba(8,10,18,0.88)'; x.fillRect(0, 0, W, H);
    const g = x.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, a); g.addColorStop(1, b);
    x.font = 'bold 30px "Noto Sans KR", Arial, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = a; x.shadowBlur = 18;
    x.fillStyle = g; x.fillText(text, W / 2, H / 2 + 2);
    x.shadowBlur = 0;
    x.strokeStyle = a; x.lineWidth = 3; x.strokeRect(4, 4, W - 8, H - 8);
    return canvasTex(c, { repeat: false });
  });
}

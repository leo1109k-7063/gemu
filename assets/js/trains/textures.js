/* =========================================================
   gemu 철도 3D 쇼케이스 — 캔버스 텍스처 공장
   · 열차 측면(창문·출입문 개구부·로고)  · 출입문 잎
   · 전면부(전면 유리·마스크·행선 LED·전조등 하우징)  · 운전실 계기판
   · 승강장 역명판·점자블록·자갈도상·하늘·광고판·건물
   ========================================================= */
import { getDoorCenters, getLiveryBands, colorAt } from './data.js?v=20261223trains2';

export const KFONT = '"Noto Sans CJK KR","Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif';

function rrPath(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function mk(w, h) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(2, Math.round(w)); cv.height = Math.max(2, Math.round(h));
  return { cv, c: cv.getContext('2d'), w: cv.width, h: cv.height };
}

/* ---------- 공통 유리 ---------- */
function glassPx(c, x0, y0, x1, y1, r, frame = 4, frameColor = '#12161b') {
  const w = x1 - x0, h = y1 - y0;
  if (w <= 2 || h <= 2) return;
  c.save();
  rrPath(c, x0, y0, w, h, r); c.clip();
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#3a5068'); g.addColorStop(0.42, '#111c28'); g.addColorStop(1, '#26384c');
  c.fillStyle = g; c.fillRect(x0, y0, w, h);
  c.globalAlpha = 0.10; c.fillStyle = '#e4f3ff';
  c.beginPath(); c.moveTo(x0 + w * 0.10, y0); c.lineTo(x0 + w * 0.28, y0); c.lineTo(x0 + w * 0.06, y1); c.lineTo(x0 - w * 0.04, y1); c.fill();
  c.beginPath(); c.moveTo(x0 + w * 0.60, y0); c.lineTo(x0 + w * 0.69, y0); c.lineTo(x0 + w * 0.47, y1); c.lineTo(x0 + w * 0.38, y1); c.fill();
  c.restore();
  if (frame > 0) {
    c.strokeStyle = frameColor; c.lineWidth = frame;
    rrPath(c, x0 + frame / 2, y0 + frame / 2, w - frame, h - frame, Math.max(0, r - frame / 2)); c.stroke();
  }
}

/* =========================================================
   측면 창문 사각형 계산 (캔버스 텍스처와 3D 창틀 프레임이 함께 쓴다)
   반환: [{x0, x1, y0, y1}] — 차량 로컬 x(m), 레일 위 y(m)
   ========================================================= */
export function getSideWindows(cfg, spec, doorCenters) {
  const dw = spec.doorW;
  const noseLen = spec.nose !== 'none' ? (cfg.nose.len || 1.5) : 0;
  const sideEnd = spec.len / 2 - (spec.nose !== 'none' ? noseLen : 0.02);
  const blocked = doorCenters.map((d) => [d - dw / 2 - 0.3, d + dw / 2 + 0.3]);
  if (spec.nose !== 'none') blocked.push([spec.len / 2 - noseLen - 0.35, spec.len / 2]);
  blocked.sort((a, b) => a[0] - b[0]);
  const gaps = [];
  let cur = -spec.len / 2 + 0.3;
  for (const [b0, b1] of blocked) {
    if (b0 - cur > 0.9) gaps.push([cur, Math.min(b0, sideEnd)]);
    cur = Math.max(cur, b1);
  }
  if (Math.min(spec.len / 2 - 0.3, sideEnd) - cur > 0.9) gaps.push([cur, Math.min(spec.len / 2 - 0.3, sideEnd)]);
  const win = cfg.window;
  const rects = [];
  const drawRow = (y0m, y1m, perMeter = 2.5, minGap = 1.6) => {
    for (const [g0, g1] of gaps) {
      const gw = g1 - g0;
      if (gw < minGap) continue;
      const n = Math.max(1, Math.round(gw / perMeter));
      const slot = gw / n;
      for (let i = 0; i < n; i++) {
        const cx = g0 + slot * (i + 0.5);
        const ww = Math.max(0.55, slot - 0.62);
        rects.push({ x0: cx - ww / 2, x1: cx + ww / 2, y0: y0m, y1: y1m });
      }
    }
  };
  if (win.style === 'metro' || win.style === 'stream') {
    drawRow(win.y0, win.y1, win.style === 'metro' ? 2.1 : 2.55, 1.5);
  } else if (win.style === 'double') {
    drawRow(win.doubleLower[0], win.doubleLower[1], 2.5, 1.5);
    drawRow(win.doubleUpper[0], win.doubleUpper[1], 2.5, 1.5);
  }
  return rects;
}

/* =========================================================
   측면 스트립 텍스처 (투명 배경 — 차체 색은 3D 버텍스 컬러)
   커버 범위: 차량 x ∈ [-len/2, len/2], y ∈ [yb, yt]
   ========================================================= */
export function makeSideTexture(cfg, spec, doorCenters) {
  const yb = spec.double ? 0.4 : 0.7;
  const yt = spec.double ? 4.2 : 3.24;
  const pxm = 2048 / spec.len;
  const W = 2048, H = Math.round((yt - yb) * pxm);
  const { cv, c } = mk(W, H);
  const X = (x) => (x + spec.len / 2) * pxm;
  const Y = (y) => (yt - y) * pxm;
  const M = pxm;
  const livery = spec.double ? cfg.livery : cfg.livery;
  const dw = spec.doorW, dh = spec.doorH, dy0 = spec.doorY0;
  const noseLen = spec.nose !== 'none' ? (cfg.nose.len || 1.5) : 0;
  const sideEnd = spec.len / 2 - (spec.nose !== 'none' ? noseLen : 0.02);

  /* 1) 출입문 개구부(문이 열리면 보이는 실내) */
  for (const d of doorCenters) {
    const x0 = X(d - dw / 2), x1 = X(d + dw / 2), y0 = Y(dy0 + dh), y1 = Y(dy0);
    const w = x1 - x0, h = y1 - y0;
    c.save();
    rrPath(c, x0, y0, w, h, 3 * M / 20); c.clip();
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#fff0c8'); g.addColorStop(0.16, '#d9c59c'); g.addColorStop(0.42, '#6d6a66');
    g.addColorStop(0.72, '#3c3a3c'); g.addColorStop(1, '#1a1919');
    c.fillStyle = g; c.fillRect(x0, y0, w, h);
    // 천장등
    c.fillStyle = '#fff6d8'; c.globalAlpha = 0.9;
    c.fillRect(x0 + w * 0.18, y0 + h * 0.035, w * 0.64, Math.max(2, h * 0.03));
    c.globalAlpha = 1;
    // 좌석 실루엣
    const seat = cfg.lightSeats || '#2d3f86';
    c.fillStyle = seat;
    c.fillRect(x0 + w * 0.04, y0 + h * 0.52, w * 0.34, h * 0.26);
    c.fillRect(x0 + w * 0.62, y0 + h * 0.52, w * 0.34, h * 0.26);
    c.fillStyle = 'rgba(255,255,255,0.13)';
    c.fillRect(x0 + w * 0.04, y0 + h * 0.52, w * 0.34, h * 0.05);
    c.fillRect(x0 + w * 0.62, y0 + h * 0.52, w * 0.34, h * 0.05);
    // 손잡이 기둥
    c.strokeStyle = '#c9cdd2'; c.lineWidth = Math.max(2, M * 0.028);
    c.beginPath(); c.moveTo(x0 + w * 0.5, y0 + h * 0.08); c.lineTo(x0 + w * 0.5, y1); c.stroke();
    // 문틀
    c.restore();
    c.strokeStyle = '#15191e'; c.lineWidth = Math.max(2, M * 0.035);
    rrPath(c, x0, y0, w, h, 3 * M / 20); c.stroke();
  }

  /* 2) 창문 — 출입문·운전실을 피한 구간별로 배치 (3D 창틀과 같은 사각형 목록) */
  const win = cfg.window;
  const winRects = getSideWindows(cfg, spec, doorCenters);
  for (const r of winRects) {
    const wx0 = X(r.x0), wx1 = X(r.x1), wy0 = Y(r.y1), wy1 = Y(r.y0);
    glassPx(c, wx0, wy0, wx1, wy1, spec.double ? 3 : 5, Math.max(2, M * 0.045));
    // 유리 하단 하이라이트 라인 (금속 창틀 반사)
    c.globalAlpha = 0.28; c.fillStyle = '#dfeaf5';
    c.fillRect(wx0 + 2, wy1 - Math.max(2, M * 0.03), wx1 - wx0 - 4, Math.max(1.5, M * 0.018));
    c.globalAlpha = 1;
  }
  const gaps = [];
  const blocked = doorCenters.map((d) => [d - dw / 2 - 0.3, d + dw / 2 + 0.3]);
  if (spec.nose !== 'none') blocked.push([spec.len / 2 - noseLen - 0.35, spec.len / 2]);
  blocked.sort((a, b) => a[0] - b[0]);
  let cur = -spec.len / 2 + 0.3;
  for (const [b0, b1] of blocked) {
    if (b0 - cur > 0.9) gaps.push([cur, Math.min(b0, sideEnd)]);
    cur = Math.max(cur, b1);
  }
  if (Math.min(spec.len / 2 - 0.3, sideEnd) - cur > 0.9) gaps.push([cur, Math.min(spec.len / 2 - 0.3, sideEnd)]);
  /* 스트림(고속·ITX) 차량은 창 주변에 얇은 검정 띠를 더해 통유리 느낌을 준다 */
  if (win.style === 'stream') {
    const sy0 = Y(win.y1 + 0.06), sy1 = Y(win.y0 - 0.06);
    c.globalAlpha = 0.55; c.fillStyle = '#12171d';
    for (const [g0, g1] of gaps) c.fillRect(X(g0 + 0.12), sy0, (g1 - g0 - 0.24) * M, Math.max(2, M * 0.035));
    c.globalAlpha = 1;
  }
  /* 더블데크 차량의 층 구분 띠 */
  if (spec.double) {
    c.fillStyle = 'rgba(20,26,34,0.55)';
    c.fillRect(X(-spec.len / 2 + 0.15), Y(2.42), (spec.len - 0.3) * M, M * 0.06);
  }

  /* 3) 측면 로고·차호 */
  const ty = spec.double ? (cfg.sideTextDoubleY ?? 2.3) : (cfg.sideTextY ?? 2.85);
  const tx = X(0), tyPx = Y(ty);
  c.font = `800 ${Math.round(M * 0.24)}px ${KFONT}`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = cfg.sideTextColor || '#222';
  c.fillText(cfg.sideText || '', tx, tyPx);
  // 작은 차호 표기
  c.font = `700 ${Math.round(M * 0.15)}px ${KFONT}`;
  c.fillStyle = 'rgba(30,36,44,0.72)';
  c.fillText(cfg.number || '', X(spec.len / 2 - 1.35), Y(spec.double ? 2.3 : 1.18));
  // CI 점 마크
  c.beginPath(); c.arc(tx - c.measureText(cfg.sideText || '').width / 2 - M * 0.28, tyPx, M * 0.12, 0, Math.PI * 2);
  c.fillStyle = cfg.sideTextColor || '#222'; c.globalAlpha = 0.85; c.fill(); c.globalAlpha = 1;

  return { cv, yb, yt, pxm };
}

/* =========================================================
   출입문 잎 텍스처 (한쪽 문짝)
   ========================================================= */
export function makeDoorLeafTexture(cfg, spec, doorW, doorH, doorY0) {
  const pxm = 340;
  const lw = doorW / 2;
  const W = Math.round(lw * pxm), H = Math.round(doorH * pxm);
  const { cv, c } = mk(W, H);
  const livery = cfg.livery;
  // 차체 띠 색을 그대로 이어받는다
  const step = 0.01;
  for (let y = doorY0; y < doorY0 + doorH; y += step) {
    const col = colorAt(y + step / 2, livery);
    c.fillStyle = col;
    c.fillRect(0, H - (y - doorY0 + step) * pxm, W, step * pxm + 1);
  }
  // 문짝 세로 음영·이음선
  const g = c.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.22)'); g.addColorStop(0.12, 'rgba(255,255,255,0.10)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.03)'); g.addColorStop(0.9, 'rgba(0,0,0,0.12)');
  g.addColorStop(1, 'rgba(0,0,0,0.28)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(10,12,15,0.85)'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, W - 3, H - 3);
  // 문 창문
  const isLoco = doorW < 0.8;
  const wx = W * 0.16, ww = W * 0.68;
  const wy = H * 0.12, wh = isLoco ? H * 0.3 : H * 0.42;
  glassPx(c, wx, wy, wx + ww, wy + wh, 8, 4, '#101418');
  // 손잡이 홈
  c.fillStyle = 'rgba(20,24,28,0.55)';
  c.fillRect(W * 0.46, H * 0.62, W * 0.08, H * 0.14);
  return cv;
}

/* =========================================================
   전면부 텍스처 — 평면 투영(z,y) 좌표계
   ========================================================= */
function makeFrontPainter(cfg) {
  const zb = cfg.body.w * 1.14;
  const y0 = 0.52, y1 = cfg.body.cy + cfg.body.h + 0.3;
  const W = 1024, H = Math.round(1024 * (y1 - y0) / (zb * 2));
  const { cv, c } = mk(W, H);
  const sx = W / (zb * 2), sy = H / (y1 - y0);
  const X = (z) => (z + zb) * sx, Y = (y) => (y1 - y) * sy;
  const meta = {};
  const P = {
    c, cv, W, H, zb, y0, y1, sx, sy, meta, X, Y, cfg,
    rect(z0, a, z1, b, fill) {
      c.fillStyle = fill; c.fillRect(X(z0), Y(b), (z1 - z0) * sx, (b - a) * sy);
    },
    rr(z0, a, z1, b, r, fill, stroke, lw) {
      const x = X(z0), y = Y(b), w = (z1 - z0) * sx, h = (b - a) * sy, rad = r * sx;
      rrPath(c, x, y, w, h, rad);
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.stroke(); }
    },
    poly(pts, fill, stroke, lw) {
      c.beginPath();
      pts.forEach(([z, y], i) => { const px = X(z), py = Y(y); i ? c.lineTo(px, py) : c.moveTo(px, py); });
      c.closePath();
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.stroke(); }
    },
    vline(z, a, b, wm, color, alpha = 1) {
      c.globalAlpha = alpha; c.fillStyle = color;
      c.fillRect(X(z) - (wm * sx) / 2, Y(b), wm * sx, (b - a) * sy);
      c.globalAlpha = 1;
    },
    hline(y, z0, z1, wm, color, alpha = 1) {
      c.globalAlpha = alpha; c.fillStyle = color;
      c.fillRect(X(z0), Y(y) - (wm * sy) / 2, (z1 - z0) * sx, wm * sy);
      c.globalAlpha = 1;
    },
    text(str, z, y, size, color, weight = 800, alpha = 1, spacing = 0) {
      c.save();
      c.font = `${weight} ${Math.round(size * sy)}px ${KFONT}`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = color; c.globalAlpha = alpha;
      const px = X(z), py = Y(y);
      if (spacing) {
        let tw = 0; const widths = [...String(str)].map((ch) => { const w = c.measureText(ch).width; tw += w + spacing * sy; return w + spacing * sy; });
        let cx = px - tw / 2;
        [...String(str)].forEach((ch, i) => { c.fillText(ch, cx + widths[i] / 2, py); cx += widths[i]; });
      } else c.fillText(String(str), px, py);
      c.restore();
    },
    glass(z0, a, z1, b, r, frame = 0.05, panes = 1, topCol = '#3a5068') {
      // 테두리
      this.rr(z0 - frame, a - frame, z1 + frame, b + frame, r + frame, '#0f1318');
      const x0 = X(z0), yy0 = Y(b), w = (z1 - z0) * sx, h = (b - a) * sy;
      c.save();
      rrPath(c, x0, yy0, w, h, r * sx); c.clip();
      const g = c.createLinearGradient(0, yy0, 0, yy0 + h);
      g.addColorStop(0, topCol); g.addColorStop(0.45, '#0f1924'); g.addColorStop(1, '#243546');
      c.fillStyle = g; c.fillRect(x0, yy0, w, h);
      c.globalAlpha = 0.12; c.fillStyle = '#e6f4ff';
      c.beginPath(); c.moveTo(x0 + w * 0.12, yy0); c.lineTo(x0 + w * 0.3, yy0); c.lineTo(x0 + w * 0.08, yy0 + h); c.lineTo(x0 - w * 0.03, yy0 + h); c.fill();
      c.beginPath(); c.moveTo(x0 + w * 0.66, yy0); c.lineTo(x0 + w * 0.75, yy0); c.lineTo(x0 + w * 0.52, yy0 + h); c.lineTo(x0 + w * 0.43, yy0 + h); c.fill();
      c.restore();
      if (panes === 2) {
        c.fillStyle = '#0f1318'; c.fillRect(X(0) - 0.035 * sx, yy0, 0.07 * sx, h);
      }
    },
    led(text, { y, w, h, color = '#ffb020', z = 0 }) {
      const z0 = z - w / 2, z1 = z + w / 2;
      this.rr(z0 - 0.05, y - h / 2 - 0.05, z1 + 0.05, y + h / 2 + 0.05, 0.05, '#0a0c0f', '#2a2f36', 3);
      this.rr(z0, y - h / 2, z1, y + h / 2, 0.035, '#1b1408');
      meta.led = { text, z, y, w, h, color, mapY: y };
    },
    lamp(l) {
      const shape = l.shape || 'rect';
      if (shape === 'round') {
        const r = l.w / 2;
        const x = X(l.z), yy = Y(l.y);
        c.beginPath(); c.arc(x, yy, (r + 0.045) * sx, 0, Math.PI * 2); c.fillStyle = '#0d1014'; c.fill();
        c.beginPath(); c.arc(x, yy, r * sx, 0, Math.PI * 2); c.fillStyle = '#2c343d'; c.fill();
        c.strokeStyle = '#9aa4ad'; c.lineWidth = 3; c.stroke();
      } else if (shape === 'eye') {
        // 뱀눈이 — 안쪽이 처진 듯한 날카로운 사각 눈매
        const zL = l.z - l.w / 2, zR = l.z + l.w / 2;
        const s = Math.sign(l.z) || 1;
        const yIn = l.y - 0.03, yOut = l.y + 0.06;
        this.poly([[zL, yIn + 0.05], [zR, yOut + 0.05], [zR, yOut - l.h], [zL, yIn - l.h + 0.02]], '#0c0f13');
        this.poly([[zL + 0.03 * s, yIn + 0.02], [zR - 0.03 * s, yOut], [zR - 0.03 * s, yOut - l.h + 0.03], [zL + 0.03 * s, yIn - l.h + 0.05]], '#26313c');
      } else {
        this.rr(l.z - l.w / 2 - 0.04, l.y - l.h / 2 - 0.04, l.z + l.w / 2 + 0.04, l.y + l.h / 2 + 0.04, 0.04, '#0d1014');
        this.rr(l.z - l.w / 2, l.y - l.h / 2, l.z + l.w / 2, l.y + l.h / 2, 0.025, '#2b343d', '#98a2ab', 2);
      }
    },
    stripes() {
      const liv = getLiveryBands(cfg, cfg._spec || { double: false });
      const pts = new Set([y0, y1, liv.roofY]);
      for (const b of liv.bands) { pts.add(b.y0); pts.add(b.y1); }
      const arr = [...pts].filter((v) => v >= y0 && v <= y1).sort((a, b) => a - b);
      for (let i = 0; i < arr.length - 1; i++) {
        const a = arr[i], b = arr[i + 1];
        if (b - a < 0.001) continue;
        this.rect(-zb, a, zb, b, colorAt((a + b) / 2, liv));
      }
    },
  };
  return P;
}

/* ------------------------ 전면 스타일 17종 ------------------------ */
const FRONT_STYLES = {
  chojeohang(P) {
    const { cfg } = P;
    P.stripes();
    P.rect(-1.5, 0.52, 1.5, 1.02, '#2b3139');           // 배장기
    P.glass(-1.1, 2.46, 1.1, 3.24, 0.08, 0.055, 2);
    // 관통문(중앙 비상문)
    P.rr(-0.62, 0.98, 0.62, 2.34, 0.03, null, 'rgba(25,30,36,0.5)', 3);
    P.vline(0, 1.0, 2.32, 0.022, '#2a2f36', 0.6);
    // 롤지 행선판
    P.rr(-0.72, 3.30, 0.72, 3.55, 0.035, '#f2efe4', '#1a1e22', 4);
    P.text(cfg.dest, 0, 3.425, 0.19, '#141414', 800);
    cfg.front.lamps.forEach((l) => P.lamp(l));
    P.rr(-0.3, 1.14, 0.3, 1.40, 0.03, '#1a2026');
    P.text(cfg.number, 0, 1.27, 0.16, '#f2f2f2', 700);
  },
  jungjeohang(P) {
    const { cfg } = P;
    P.stripes();
    P.rect(-1.5, 0.52, 1.5, 1.04, '#2b3139');
    P.glass(-1.06, 2.46, 1.06, 3.26, 0.07, 0.06, 2);
    P.led(cfg.dest, { y: 3.42, w: 1.16, h: 0.20 });
    cfg.front.lamps.forEach((l) => P.lamp(l));
    P.rr(-0.3, 1.20, 0.3, 1.46, 0.03, '#1a2026');
    P.text(cfg.number, 0, 1.33, 0.16, '#f2f2f2', 700);
  },
  sinjeohang(P) {
    const { cfg } = P;
    P.stripes();
    P.rect(-1.5, 0.52, 1.5, 1.06, '#1c3a30');
    P.glass(-1.0, 2.40, 1.0, 3.24, 0.14, 0.06, 2);
    P.led(cfg.dest, { y: 3.42, w: 1.1, h: 0.2 });
    cfg.front.lamps.forEach((l) => P.lamp(l));
    P.rr(-0.3, 1.22, 0.3, 1.46, 0.03, '#17211e');
    P.text(cfg.number, 0, 1.34, 0.15, '#f2f2f2', 700);
  },
  napjak(P) {
    const { cfg } = P;
    P.stripes();
    P.rect(-1.5, 0.52, 1.5, 1.02, '#2a3038');
    P.glass(-1.05, 2.42, 1.05, 3.22, 0.05, 0.06, 2);
    P.led(cfg.dest, { y: 3.42, w: 1.32, h: 0.22 });
    cfg.front.lamps.forEach((l) => {
      P.lamp(l);
      // 2구 램프
      for (const dx of [-0.09, 0.09]) {
        const x = P.X(l.z + dx), yy = P.Y(l.y);
        P.c.beginPath(); P.c.arc(x, yy, 0.055 * P.sx, 0, Math.PI * 2); P.c.fillStyle = '#3b4753'; P.c.fill();
      }
    });
    P.rr(-0.32, 1.16, 0.32, 1.42, 0.03, '#1a2026');
    P.text(cfg.number, 0, 1.29, 0.15, '#f2f2f2', 700);
  },
  donggeuli(P) {
    const { cfg } = P;
    P.stripes();
    // 아래쪽 남색 범퍼 밴드 위에 램프
    P.rr(-1.32, 1.34, 1.32, 2.0, 0.1, 'rgba(14,20,30,0.82)');
    P.glass(-0.98, 2.34, 0.98, 3.36, 0.26, 0.07, 2);
    P.led(cfg.dest, { y: 3.54, w: 1.02, h: 0.2 });
    cfg.front.lamps.forEach((l) => P.lamp(l));
    P.rr(-0.3, 1.52, 0.3, 1.78, 0.03, 'rgba(20,26,34,0.9)');
    P.text(cfg.number, 0, 1.65, 0.15, '#eef2f6', 700);
  },
  baemnuni(P) {
    const { cfg } = P;
    P.stripes();
    P.rect(-1.5, 0.52, 1.5, 1.04, '#22272e');
    // 블랙 마스크
    P.rr(-1.38, 1.4, 1.38, 2.22, 0.1, '#0d1015');
    P.glass(-1.0, 2.2, 1.0, 3.24, 0.14, 0.07, 2);
    P.led(cfg.dest, { y: 3.44, w: 1.5, h: 0.3 });
    cfg.front.lamps.forEach((l) => P.lamp(l));
    P.text(cfg.number, 0, 1.82, 0.16, '#dfe6ee', 700);
  },
  judungi(P) {
    const { cfg } = P;
    P.stripes();
    P.rr(-1.4, 0.52, 1.4, 1.24, 0.14, '#262c33');      // 돌출 범퍼
    P.rr(-1.16, 2.02, 1.16, 3.3, 0.18, '#0e1116');     // 블랙 마스크
    P.glass(-1.0, 2.14, 1.0, 3.18, 0.13, 0.0, 2, '#31475e');
    P.led(cfg.dest, { y: 3.44, w: 1.12, h: 0.22 });
    cfg.front.lamps.forEach((l) => { P.lamp(l); P.rr(l.z - l.w / 2 + 0.03, l.y - l.h / 2 + 0.025, l.z + l.w / 2 - 0.03, l.y + l.h / 2 - 0.025, 0.02, '#e8f4ff'); });
    P.text(cfg.number, 0, 1.46, 0.14, '#e8eef4', 700);
  },
  cube(P) {
    const { cfg } = P;
    P.stripes();
    P.rr(-1.4, 0.52, 1.4, 1.22, 0.1, '#262c33');
    // 각진 사다리꼴 앞유리
    P.poly([[-1.02, 2.40], [1.02, 2.40], [0.94, 3.24], [-0.94, 3.24]], '#0f1318');
    P.glass(-0.93, 2.46, 0.93, 3.18, 0.04, 0.0, 2, '#31475e');
    P.led(cfg.dest, { y: 3.36, w: 1.2, h: 0.2 });
    cfg.front.lamps.forEach((l) => { P.lamp(l); P.rr(l.z - l.w / 2 + 0.03, l.y - l.h / 2 + 0.03, l.z + l.w / 2 - 0.03, l.y + l.h / 2 - 0.03, 0.02, '#eaf4ff'); });
    P.text(cfg.number, 0, 1.4, 0.14, '#e8eef4', 700);
  },
  'seoul-round'(P) {
    const { cfg } = P;
    P.stripes();
    P.rr(-1.4, 0.52, 1.4, 1.06, 0.12, '#2a3038');
    P.glass(-1.0, 2.38, 1.0, 3.42, 0.24, 0.07, 2);
    P.led(cfg.dest, { y: 3.62, w: 1.06, h: 0.2 });
    cfg.front.lamps.forEach((l) => P.lamp(l));
    P.rr(-0.3, 1.2, 0.3, 1.44, 0.03, '#1a2026');
    P.text(cfg.number, 0, 1.32, 0.15, '#f2f2f2', 700);
  },
  ktx1(P) {
    const { cfg } = P;
    P.stripes();
    // 검은 마스크 + 이어진 앞유리
    P.poly([[-1.05, 2.4], [1.05, 2.4], [0.72, 3.38], [-0.72, 3.38]], '#0e1217');
    P.glass(-0.82, 2.5, 0.82, 3.26, 0.14, 0.0, 2, '#1b2b3d');
    P.led(cfg.dest, { y: 3.46, w: 0.82, h: 0.15 });
    P.rr(-1.08, 1.32, 1.08, 1.86, 0.1, '#12161b');
    cfg.front.lamps.forEach((l) => P.lamp(l));
    P.text('KTX', 0, 1.62, 0.24, '#e8eef4', 800, 0.95, 0.05);
    P.text(cfg.number, 0, 1.16, 0.13, '#e8eef4', 700, 0.9);
  },
  sancheon(P) {
    const { cfg } = P;
    P.stripes();
    P.rr(-1.2, 2.08, 1.2, 3.38, 0.32, '#0d1116');
    P.glass(-0.98, 2.22, 0.98, 3.26, 0.28, 0.0, 2, '#1a2c40');
    P.led(cfg.dest, { y: 3.46, w: 0.96, h: 0.17 });
    cfg.front.lamps.forEach((l) => { P.lamp(l); P.rr(l.z - l.w / 2 + 0.02, l.y - l.h / 2 + 0.02, l.z + l.w / 2 - 0.02, l.y + l.h / 2 - 0.02, 0.02, '#e9f6ff'); });
    P.text('KTX-산천', 0, 1.42, 0.17, '#1a86a6', 800);
    P.text(cfg.number, 0, 1.18, 0.13, '#3a4550', 700);
  },
  srt(P) {
    const { cfg } = P;
    P.stripes();
    P.rr(-1.2, 2.08, 1.2, 3.38, 0.32, '#0d1116');
    P.glass(-0.98, 2.22, 0.98, 3.26, 0.28, 0.0, 2, '#1a2c40');
    P.led(cfg.dest, { y: 3.46, w: 0.96, h: 0.17 });
    cfg.front.lamps.forEach((l) => { P.lamp(l); P.rr(l.z - l.w / 2 + 0.02, l.y - l.h / 2 + 0.02, l.z + l.w / 2 - 0.02, l.y + l.h / 2 - 0.02, 0.02, '#e9f6ff'); });
    P.text('SRT', 0, 1.42, 0.22, '#7a1f36', 900, 1, 0.04);
    P.rr(-0.3, 1.06, 0.3, 1.26, 0.03, 'rgba(122,31,54,0.15)');
  },
  'itx-saemaeul'(P) {
    const { cfg } = P;
    P.stripes();
    // V자 블랙 마스크
    P.poly([[-1.24, 2.34], [0, 2.06], [1.24, 2.34], [0.9, 3.34], [-0.9, 3.34]], '#0d1014');
    P.glass(-0.78, 2.48, 0.78, 3.22, 0.08, 0.0, 2, '#1b2b3d');
    // 빨간 V 포인트
    P.hline(2.02, -1.28, -0.12, 0.045, '#c9212b'); P.hline(2.02, 0.12, 1.28, 0.045, '#c9212b');
    P.vline(0, 1.94, 2.06, 0.05, '#c9212b');
    P.led(cfg.dest, { y: 3.46, w: 0.9, h: 0.17 });
    cfg.front.lamps.forEach((l) => { P.lamp(l); P.rr(l.z - l.w / 2 + 0.02, l.y - l.h / 2 + 0.02, l.z + l.w / 2 - 0.02, l.y + l.h / 2 - 0.02, 0.02, '#eaf4ff'); });
    P.text('ITX 새마을', 0, 1.5, 0.16, '#c9212b', 800);
    P.text(cfg.number, 0, 1.2, 0.13, '#dfe5eb', 700);
  },
  'itx-cheongchun'(P) {
    const { cfg } = P;
    P.stripes();
    P.rr(-1.16, 2.14, 1.16, 3.36, 0.26, '#0e1620');
    P.glass(-0.96, 2.28, 0.96, 3.26, 0.22, 0.0, 2, '#1c2e42');
    P.led(cfg.dest, { y: 3.46, w: 0.94, h: 0.17 });
    cfg.front.lamps.forEach((l) => P.lamp(l));
    P.text('ITX 청춘', 0, 1.46, 0.17, '#1f5fb0', 800);
    P.text(cfg.number, 0, 1.2, 0.13, '#3a4550', 700);
  },
  'itx-maeum'(P) {
    const { cfg } = P;
    P.stripes();
    P.rr(-1.22, 2.0, 1.22, 3.36, 0.3, '#0e1116');
    P.glass(-1.0, 2.14, 1.0, 3.24, 0.24, 0.0, 2, '#1a2c40');
    // 빨간 포인트 라인
    P.poly([[-1.34, 1.94], [-0.62, 1.62], [-0.56, 1.7], [-1.26, 2.04]], '#c8202b');
    P.poly([[1.34, 1.94], [0.62, 1.62], [0.56, 1.7], [1.26, 2.04]], '#c8202b');
    P.led(cfg.dest, { y: 3.44, w: 1.0, h: 0.17 });
    cfg.front.lamps.forEach((l) => { P.lamp(l); P.rr(l.z - l.w / 2 + 0.02, l.y - l.h / 2 + 0.02, l.z + l.w / 2 - 0.02, l.y + l.h / 2 - 0.02, 0.02, '#eaf4ff'); });
    P.text('ITX 마음', 0, 1.44, 0.17, '#c8202b', 800);
    P.text(cfg.number, 0, 1.18, 0.13, '#3a4550', 700);
  },
};
FRONT_STYLES['seoul-cho'] = FRONT_STYLES.chojeohang;
FRONT_STYLES['seoul-gaej'] = FRONT_STYLES['seoul-round'];
FRONT_STYLES['seoul-vvvf'] = FRONT_STYLES['seoul-round'];

export function makeFrontTexture(cfg, spec) {
  cfg._spec = spec;
  const P = makeFrontPainter(cfg);
  const painter = FRONT_STYLES[cfg.front.style] || FRONT_STYLES.chojeohang;
  painter(P);
  delete cfg._spec;
  return { cv: P.cv, box: { zb: P.zb, y0: P.y0, y1: P.y1 }, meta: P.meta, W: P.W, H: P.H };
}

/* ---------- 행선 LED 발광 오버레이 ---------- */
export function makeLedTexture(text, color = '#ffb020', bg = '#0a0705') {
  const { cv, c, w, h } = mk(512, 128);
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  // 도트 매트릭스 느낌
  c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle';
  let size = 78;
  c.font = `800 ${size}px ${KFONT}`;
  while (c.measureText(text).width > w - 34 && size > 26) { size -= 4; c.font = `800 ${size}px ${KFONT}`; }
  c.shadowColor = color; c.shadowBlur = bg === '#0a0705' ? 10 : 0;
  c.fillText(text, w / 2, h / 2 + 4);
  c.shadowBlur = 0;
  // 도트 스캔라인
  c.globalAlpha = bg === '#0a0705' ? 0.22 : 0.12; c.fillStyle = '#000';
  for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1.5);
  c.globalAlpha = 1;
  return cv;
}

/* =========================================================
   운전실 계기판
   ========================================================= */
export function makeInstrumentTexture(cfg) {
  const W = 1024, H = 320;
  const { cv, c } = mk(W, H);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1b2129'); g.addColorStop(0.5, '#141920'); g.addColorStop(1, '#0d1116');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#0a0d11'; c.fillRect(0, 0, W, 26);
  c.fillStyle = '#2a323c'; c.fillRect(0, 26, W, 3);

  // 1) 왼쪽 — 속도계
  const gx = 132, gy = 172, gr = 92;
  c.beginPath(); c.arc(gx, gy, gr + 10, 0, Math.PI * 2); c.fillStyle = '#0a0e13'; c.fill();
  c.strokeStyle = '#3b4754'; c.lineWidth = 4; c.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    c.strokeStyle = i >= 8 ? '#e05050' : '#dfe8f2'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(gx + Math.cos(a) * (gr - 12), gy + Math.sin(a) * (gr - 12)); c.lineTo(gx + Math.cos(a) * gr, gy + Math.sin(a) * gr); c.stroke();
    c.fillStyle = '#cfd8e2'; c.font = `700 13px ${KFONT}`; c.textAlign = 'center';
    c.fillText(String(i * 20), gx + Math.cos(a) * (gr - 26), gy + Math.sin(a) * (gr - 26) + 5);
  }
  const na = Math.PI * 0.75 + 0.08 * Math.PI * 1.5;
  c.strokeStyle = '#ff5a4a'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + Math.cos(na) * (gr - 18), gy + Math.sin(na) * (gr - 18)); c.stroke();
  c.beginPath(); c.arc(gx, gy, 8, 0, Math.PI * 2); c.fillStyle = '#dfe8f2'; c.fill();
  c.fillStyle = '#9fd0ff'; c.font = `800 22px ${KFONT}`; c.textAlign = 'center';
  c.fillText('0', gx, gy + 48);
  c.fillStyle = '#8b98a8'; c.font = `700 12px ${KFONT}`;
  c.fillText('km/h', gx, gy + 66);
  c.fillStyle = '#cfd8e2'; c.font = `700 15px ${KFONT}`; c.textAlign = 'left';
  c.fillText('운전 정보', 20, 52);

  // 2) 가운데 — 행선·노선 안내
  const mx = 512, my = 168;
  c.fillStyle = '#071019'; rrPath(c, mx - 200, my - 112, 400, 224, 12); c.fill();
  c.strokeStyle = '#2c3b4c'; c.lineWidth = 4; c.stroke();
  c.fillStyle = '#0c1a28'; rrPath(c, mx - 192, my - 104, 384, 208, 9); c.fill();
  c.fillStyle = '#7fd4ff'; c.font = `800 18px ${KFONT}`; c.textAlign = 'left';
  c.fillText('행선 안내', mx - 174, my - 72);
  c.fillStyle = '#ffffff'; c.font = `900 50px ${KFONT}`;
  c.fillText(cfg.dest, mx - 174, my - 16);
  c.fillStyle = '#9fb7cc'; c.font = `700 17px ${KFONT}`;
  c.fillText((cfg.destEn || cfg.dest) + ' 방면', mx - 174, my + 16);
  c.strokeStyle = '#2f7dff'; c.lineWidth = 5; c.beginPath(); c.moveTo(mx - 172, my + 62); c.lineTo(mx + 172, my + 62); c.stroke();
  for (let i = 0; i < 7; i++) {
    const px = mx - 172 + i * 57.3;
    c.beginPath(); c.arc(px, my + 62, i === 0 ? 9 : 5, 0, Math.PI * 2);
    c.fillStyle = i === 0 ? '#ffd24a' : '#dbe7f2'; c.fill();
  }
  c.fillStyle = '#cfe0ef'; c.font = `700 14px ${KFONT}`; c.textAlign = 'left';
  c.fillText('현재역', mx - 174, my + 88);
  c.textAlign = 'right'; c.fillText('다음역', mx + 174, my + 88);

  // 3) 오른쪽 — 차량 상태 (TCMS)
  const rx = 822, ry = 168;
  c.fillStyle = '#071019'; rrPath(c, rx - 170, ry - 112, 340, 224, 12); c.fill();
  c.strokeStyle = '#2c3b4c'; c.lineWidth = 4; c.stroke();
  c.fillStyle = '#7fd4ff'; c.font = `800 18px ${KFONT}`; c.textAlign = 'left';
  c.fillText('차량 상태', rx - 150, ry - 76);
  const rows = [['전조등', '점등'], ['출입문', '닫힘'], ['팬터그래프', cfg.panto.type === 'none' ? '없음(디젤)' : '상승'], ['추진', (cfg.badge || '').includes('VVVF') ? 'VVVF 정상' : '정상']];
  rows.forEach(([k, v], i) => {
    const yy = ry - 46 + i * 36;
    c.fillStyle = '#b7c6d6'; c.font = `700 17px ${KFONT}`; c.textAlign = 'left'; c.fillText(k, rx - 150, yy);
    c.fillStyle = i === 2 && cfg.panto.type === 'none' ? '#7a8898' : '#6fe08e'; c.font = `800 17px ${KFONT}`; c.textAlign = 'right'; c.fillText(v, rx + 150, yy);
  });

  // 하단 스위치 열
  const labels = ['비상정지', '경음기', '와이퍼', '실내등', '제동'];
  labels.forEach((lb, i) => {
    const bx0 = 60 + i * 112;
    c.fillStyle = i === 0 ? '#a5202a' : '#28313b'; rrPath(c, bx0, 262, 100, 42, 7); c.fill();
    c.strokeStyle = '#48545f'; c.lineWidth = 2; c.stroke();
    c.fillStyle = i === 0 ? '#ffd7d7' : '#cbd6e2'; c.font = `700 15px ${KFONT}`; c.textAlign = 'center';
    c.fillText(lb, bx0 + 50, 288);
  });
  for (let i = 0; i < 12; i++) {
    c.beginPath(); c.arc(700 + (i % 6) * 24, 274 + Math.floor(i / 6) * 24, 5.5, 0, Math.PI * 2);
    c.fillStyle = i % 3 === 0 ? '#6fe08e' : i % 3 === 1 ? '#ffb020' : '#334150'; c.fill();
  }
  return cv;
}

/* ---------- 객실 안내 LCD ---------- */
export function makeInteriorScreenTexture(dest = '서울역') {
  const { cv, c, w, h } = mk(512, 128);
  c.fillStyle = '#08131f'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#1c2d3f'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
  c.fillStyle = '#7fd4ff'; c.font = `800 26px ${KFONT}`; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillText('다음 역', 24, 36);
  c.fillStyle = '#ffffff'; c.font = `900 48px ${KFONT}`;
  c.fillText(dest, 24, 86);
  c.fillStyle = '#ffd24a'; c.font = `800 30px ${KFONT}`; c.textAlign = 'right';
  c.fillText('1호선', w - 24, 46);
  c.fillStyle = '#9fb7cc'; c.font = `700 22px ${KFONT}`;
  c.fillText('This stop is ' + dest, w - 24, 88);
  return cv;
}

/* =========================================================
   승강장·환경 텍스처
   ========================================================= */
export function makeStationSignTexture(name = '서울역', en = 'Seoul Station') {
  const { cv, c, w, h } = mk(1024, 220);
  c.fillStyle = '#0d1b2e'; rrPath(c, 0, 0, w, h, 18); c.fill();
  c.strokeStyle = '#e9eef4'; c.lineWidth = 6; rrPath(c, 8, 8, w - 16, h - 16, 14); c.stroke();
  // 1호선 둥근 마크
  c.beginPath(); c.arc(112, h / 2, 66, 0, Math.PI * 2); c.fillStyle = '#0052a4'; c.fill();
  c.strokeStyle = '#ffffff'; c.lineWidth = 6; c.stroke();
  c.fillStyle = '#ffffff'; c.font = `900 84px ${KFONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('1', 112, h / 2 + 4);
  c.textAlign = 'left';
  c.font = `900 92px ${KFONT}`; c.fillText(name, 220, h / 2 - 20);
  c.font = `700 40px ${KFONT}`; c.fillStyle = '#b9c8d8'; c.fillText(en, 224, h / 2 + 58);
  // 방향 화살표
  c.fillStyle = '#ffd24a'; c.font = `900 54px ${KFONT}`; c.textAlign = 'right';
  c.fillText('◀', 800, h / 2 + 4); c.fillText('▶', 980, h / 2 + 4);
  return cv;
}

export function makeStationPillarTexture(name = '서울역') {
  const { cv, c, w, h } = mk(128, 512);
  c.fillStyle = '#0f2a4d'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#ffd24a'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8);
  c.fillStyle = '#ffffff'; c.font = `900 84px ${KFONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  [...name].forEach((ch, i) => c.fillText(ch, w / 2, 110 + i * 112));
  return cv;
}

export function makeTactileTexture() {
  const { cv, c, w, h } = mk(64, 64);
  c.fillStyle = '#e8b418'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#f8cf3a';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    c.beginPath(); c.arc(8 + i * 16, 8 + j * 16, 4.5, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = 'rgba(120,84,0,0.28)';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    c.beginPath(); c.arc(8 + i * 16 + 1, 8 + j * 16 + 1.5, 4.5, 0.4, 2.6); c.fill();
  }
  return cv;
}

export function makeBallastTexture() {
  const { cv, c, w, h } = mk(256, 256);
  c.fillStyle = '#5e5a53'; c.fillRect(0, 0, w, h);
  let seed = 1337;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * w, y = rnd() * h, r = 1.2 + rnd() * 2.8;
    const l = 40 + Math.floor(rnd() * 90);
    c.fillStyle = `rgb(${l + 16},${l + 12},${l + 4})`;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = 0.2; c.fillStyle = '#1c1a17';
  for (let i = 0; i < 300; i++) c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 4, 1 + rnd() * 2);
  c.globalAlpha = 1;
  return cv;
}

export function makePlatformTileTexture() {
  const { cv, c, w, h } = mk(256, 256);
  c.fillStyle = '#a9adb0'; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(80,84,88,0.55)'; c.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, h); c.stroke();
    c.beginPath(); c.moveTo(0, i * 64); c.lineTo(w, i * 64); c.stroke();
  }
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  c.globalAlpha = 0.10;
  for (let i = 0; i < 120; i++) { c.fillStyle = rnd() > 0.5 ? '#fff' : '#000'; c.fillRect(rnd() * w, rnd() * h, 5 + rnd() * 16, 3 + rnd() * 8); }
  c.globalAlpha = 1;
  return cv;
}

export function makeAdTexture(title, sub, c1, c2) {
  const { cv, c, w, h } = mk(384, 512);
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(255,255,255,0.12)';
  c.beginPath(); c.arc(310, 100, 120, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(0, 380); c.quadraticCurveTo(190, 300, 384, 380); c.lineTo(384, 512); c.lineTo(0, 512); c.closePath(); c.fill();
  c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `900 54px ${KFONT}`;
  title.split(' ').forEach((line, i) => c.fillText(line, w / 2, 220 + i * 62));
  c.font = `700 26px ${KFONT}`; c.fillStyle = 'rgba(255,255,255,0.86)';
  sub.split('\n').forEach((line, i) => c.fillText(line, w / 2, 380 + i * 34));
  return cv;
}

/* 현대식 커튼월 유리 빌딩 — 세로 머리틀·가로 스팬드럴·하늘 반사 그라데이션 */
export function makeBuildingTextures(base = '#3c4a5a', win = '#ffd88a') {
  const W = 512, H = 512;
  const { cv, c } = mk(W, H);
  const { cv: ev, c: ec } = mk(W, H);
  let seed = 99; const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  // 1) 바탕 — 어두운 커튼월 유리
  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#8ea8c4'); bg.addColorStop(0.45, '#5b7694'); bg.addColorStop(0.55, '#40607f'); bg.addColorStop(1, '#2c4258');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  ec.fillStyle = '#000'; ec.fillRect(0, 0, W, H);
  const cols = 8, rows = 14;
  const cw = W / cols, ch = H / rows;
  // 2) 유리 패널 — 파란 하늘 반사 + 살짝씩 다른 톤
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const x = k * cw, y = r * ch;
      const t = rnd();
      const g = c.createLinearGradient(x, y, x + cw * 0.4, y + ch);
      const hi = t > 0.72 ? 1 : 0;
      g.addColorStop(0, hi ? '#a8c8e6' : '#47678a');
      g.addColorStop(0.5, hi ? '#7a9cbc' : '#38587a');
      g.addColorStop(1, hi ? '#5c7d9e' : '#2a4664');
      c.fillStyle = g;
      c.fillRect(x + 2.5, y + 2.5, cw - 5, ch - 5);
      // 가벼운 대각선 반사
      if (t > 0.55) {
        c.globalAlpha = 0.14; c.fillStyle = '#eaf5ff';
        c.beginPath(); c.moveTo(x + cw * 0.1, y + 2.5); c.lineTo(x + cw * 0.34, y + 2.5); c.lineTo(x + cw * 0.12, y + ch - 2.5); c.lineTo(x - cw * 0.1, y + ch - 2.5); c.closePath(); c.fill();
        c.globalAlpha = 1;
      }
      // 밤 조명 — 층별로 2~3칸 이어진 구간만 켜지도록 (점박이 소음 방지)
      const run = ((r * 31 + k * 7 + Math.floor(k / 2) * 13) % 11);
      if (run < 3 && (k % 4 !== 3)) {
        ec.fillStyle = run < 2 ? win : '#cfe4ff';
        ec.globalAlpha = 0.38 + 0.22 * (run % 2);
        ec.fillRect(x + 3, y + 3, cw - 6, ch - 6);
        ec.globalAlpha = 1;
      }
    }
  }
  // 3) 가로 스팬드럴 밴드(층 구분) — 옅은 회색 메탈
  for (let r = 0; r <= rows; r++) {
    const y = r * ch;
    c.fillStyle = 'rgba(186,202,218,0.8)'; c.fillRect(0, y - 2.5, W, 5.0);
    c.fillStyle = 'rgba(20,32,46,0.28)'; c.fillRect(0, y + 2.5, W, 2.0);
  }
  // 4) 세로 머리틀 — 금속
  for (let k = 0; k <= cols; k++) {
    const x = k * cw;
    c.fillStyle = 'rgba(196,210,226,0.75)'; c.fillRect(x - 2.2, 0, 4.4, H);
    c.fillStyle = 'rgba(16,26,38,0.32)'; c.fillRect(x + 2.2, 0, 2.0, H);
  }
  // 5) 옥상 파라펫 음영 + 빌딩별 색조
  c.fillStyle = 'rgba(12,18,26,0.5)'; c.fillRect(0, 0, W, 8);
  c.globalAlpha = 0.16; c.fillStyle = base; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
  return { map: cv, emissiveMap: ev };
}

/* 환경맵(PMREM)용 등장방형 하늘·지면·태양 — 클리어코트 반사에 쓴다 */
export function makeEnvTexture() {
  const W = 1024, H = 512;
  const { cv, c } = mk(W, H);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#3f74b8'); g.addColorStop(0.30, '#8fbce6'); g.addColorStop(0.47, '#e8f1f8');
  g.addColorStop(0.52, '#a9b0ac'); g.addColorStop(0.62, '#5f6a63'); g.addColorStop(1, '#33403c');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // 태양 — 오른쪽 앞 위쪽
  const sx = W * 0.62, sy = H * 0.20;
  const sg = c.createRadialGradient(sx, sy, 4, sx, sy, 150);
  sg.addColorStop(0, 'rgba(255,252,240,1)'); sg.addColorStop(0.12, 'rgba(255,246,220,0.95)');
  sg.addColorStop(0.4, 'rgba(255,236,200,0.35)'); sg.addColorStop(1, 'rgba(255,236,200,0)');
  c.fillStyle = sg; c.fillRect(0, 0, W, H * 0.5);
  // 밝은 구름 띠(반사 하이라이트)
  c.globalAlpha = 0.5; c.fillStyle = '#ffffff';
  for (const [cx, cy, rw, rh] of [[W * 0.2, H * 0.3, 140, 16], [W * 0.5, H * 0.26, 200, 20], [W * 0.85, H * 0.34, 150, 14], [W * 0.35, H * 0.4, 180, 12]]) {
    c.beginPath(); c.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = 1;
  // 지평선 근처 건물 실루엣 띠
  c.fillStyle = 'rgba(60,80,105,0.55)';
  for (let x = 0; x < W; x += 26) { const hh = 10 + ((x * 37) % 30); c.fillRect(x, H * 0.5 - hh, 20, hh); }
  return cv;
}

export function makeGlowTexture() {
  const { cv, c, w, h } = mk(128, 128);
  const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  return cv;
}

/* ---------- 하늘 (시간대별 그라데이션 + 구름/별) ---------- */
export function makeSkyTexture(mode = 'day') {
  const { cv, c, w, h } = mk(64, 512);
  const g = c.createLinearGradient(0, 0, 0, h);
  if (mode === 'day') {
    g.addColorStop(0, '#2f6fb5'); g.addColorStop(0.42, '#7fb2df'); g.addColorStop(0.7, '#cfe4f3'); g.addColorStop(1, '#e8f0f4');
  } else if (mode === 'sunset') {
    g.addColorStop(0, '#2c2a63'); g.addColorStop(0.36, '#a34c74'); g.addColorStop(0.58, '#f08b55'); g.addColorStop(0.72, '#ffc77d'); g.addColorStop(1, '#ffe3b3');
  } else {
    g.addColorStop(0, '#030712'); g.addColorStop(0.5, '#0a1630'); g.addColorStop(0.82, '#14264a'); g.addColorStop(1, '#21365a');
  }
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  return cv;
}

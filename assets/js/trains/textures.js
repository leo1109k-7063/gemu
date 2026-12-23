/* =========================================================
   gemu 철도 3D 쇼케이스 — 캔버스 텍스처 공장
   · 열차 측면(창문·출입문 개구부·로고)  · 출입문 잎
   · 전면부(전면 유리·마스크·행선 LED·전조등 하우징)  · 운전실 계기판
   · 승강장 역명판·점자블록·자갈도상·하늘·광고판·건물
   ========================================================= */
import { getDoorCenters, getLiveryBands, colorAt } from './data.js?v=20261223trains4';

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
/* 텍스처용 캔버스 재사용 풀 — 차종을 17번 연속 전환해도 큰 캔버스(전면·측면·문·계기판)가
   쓰레기로 쌓이지 않게 고정 슬롯을 돌려쓴다. (이전 열차 텍스처는 loadTrain이 먼저 dispose)
   buildTrain 시작에서 resetTexturePools()로 슬롯 커서를 되돌린다. */
const FRONT_POOL = [];
const SIDE_POOL = [];
const DOOR_POOL = [];
let INSTRUMENT_CV = null, INTERIOR_CV = null;
let _sideSlot = 0, _doorSlot = 0;
function poolCanvas(pool, i, w, h) {
  let cv = pool[i];
  if (!cv) { cv = document.createElement('canvas'); pool[i] = cv; }
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  return cv;
}
export function resetTexturePools() { _sideSlot = 0; _doorSlot = 0; }
function takeSideCanvas(w, h) { return poolCanvas(SIDE_POOL, _sideSlot++, w, h); }
function takeDoorCanvas(w, h) { return poolCanvas(DOOR_POOL, _doorSlot++, w, h); }

/* ---------- 공통 유리 ---------- */
function glassPx(c, x0, y0, x1, y1, r, frame = 4, frameColor = '#12161b') {
  const w = x1 - x0, h = y1 - y0;
  if (w <= 2 || h <= 2) return;
  c.save();
  rrPath(c, x0, y0, w, h, r); c.clip();
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#3a5068'); g.addColorStop(0.42, '#111c28'); g.addColorStop(1, '#26384c');
  c.fillStyle = g; c.fillRect(x0, y0, w, h);
  // 하늘 반사 띠 (유리 위쪽이 유난히 밝게) — 측면 창문 깊이감
  const sky = c.createLinearGradient(0, y0, 0, y0 + h * 0.46);
  sky.addColorStop(0, 'rgba(196,226,248,0.44)'); sky.addColorStop(0.32, 'rgba(150,190,222,0.16)'); sky.addColorStop(1, 'rgba(150,190,222,0)');
  c.fillStyle = sky; c.fillRect(x0, y0, w, h * 0.46);
  // 유리 상단 하이라이트 선 + 하단 어두운 실루엣
  c.globalAlpha = 0.5; c.fillStyle = '#dcecfb'; c.fillRect(x0 + 2, y0 + Math.max(1, h * 0.012), w - 4, Math.max(1.1, h * 0.022));
  c.globalAlpha = 0.35; c.fillStyle = '#050a10'; c.fillRect(x0 + 2, y1 - Math.max(1.5, h * 0.05), w - 4, Math.max(1.5, h * 0.05));
  c.globalAlpha = 0.16; c.fillStyle = '#e4f3ff';
  c.beginPath(); c.moveTo(x0 + w * 0.10, y0); c.lineTo(x0 + w * 0.28, y0); c.lineTo(x0 + w * 0.06, y1); c.lineTo(x0 - w * 0.04, y1); c.fill();
  c.beginPath(); c.moveTo(x0 + w * 0.60, y0); c.lineTo(x0 + w * 0.69, y0); c.lineTo(x0 + w * 0.47, y1); c.lineTo(x0 + w * 0.38, y1); c.fill();
  c.beginPath(); c.moveTo(x0 + w * 0.86, y0); c.lineTo(x0 + w * 0.90, y0); c.lineTo(x0 + w * 0.70, y1); c.lineTo(x0 + w * 0.66, y1); c.fill();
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
    if (spec.double && win.doubleLower && win.doubleUpper) {
      // 2층 객차 — 아래층·위층 두 줄 창문 배열
      drawRow(win.doubleLower[0], win.doubleLower[1], 2.5, 1.5);
      drawRow(win.doubleUpper[0], win.doubleUpper[1], 2.5, 1.5);
    } else {
      drawRow(win.y0, win.y1, win.style === 'metro' ? 2.1 : 2.55, 1.5);
    }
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
  const cv = takeSideCanvas(W, H);
  const c = cv.getContext('2d');
  c.clearRect(0, 0, W, H);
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
  /* 스트림(고속·ITX) 차량은 창 주변에 얇은 검정 띠를 더해 통유리 느낌을 준다 (2층 객차 제외) */
  if (win.style === 'stream' && !(spec.double && win.doubleLower)) {
    const sy0 = Y(win.y1 + 0.06), sy1 = Y(win.y0 - 0.06);
    c.globalAlpha = 0.55; c.fillStyle = '#12171d';
    for (const [g0, g1] of gaps) c.fillRect(X(g0 + 0.12), sy0, (g1 - g0 - 0.24) * M, Math.max(2, M * 0.035));
    c.globalAlpha = 1;
  }
  /* 더블데크 차량의 층 구분 띠 + 위층/아래층 창 주변 검정 트림 */
  if (spec.double) {
    c.fillStyle = 'rgba(20,26,34,0.55)';
    c.fillRect(X(-spec.len / 2 + 0.15), Y(2.42), (spec.len - 0.3) * M, M * 0.06);
    if (win.doubleLower && win.doubleUpper) {
      c.globalAlpha = 0.5; c.fillStyle = '#12171d';
      for (const [r0, r1] of [win.doubleLower, win.doubleUpper]) {
        for (const [g0, g1] of gaps) {
          c.fillRect(X(g0 + 0.12), Y(r1 + 0.07), (g1 - g0 - 0.24) * M, M * 0.045);
          c.fillRect(X(g0 + 0.12), Y(r0 - 0.07), (g1 - g0 - 0.24) * M, M * 0.045);
        }
      }
      c.globalAlpha = 1;
    }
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
  const cv = takeDoorCanvas(W, H);
  const c = cv.getContext('2d');
  c.clearRect(0, 0, W, H);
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
   전면부 텍스처 — 평면 정투영(z,y) 좌표계 (v3)
   · 차체 바탕 + 실물 도색(띠·아치·마스크)·앞유리·전조등·행선 LED·번호를
     "앞에서 본 2D 화면(z,y)" 으로 그려 노즈 곡면과 평면 캡에 정투영한다.
   · base(본체) / glass(반사 유리) / emit(행선 LED) / head(전조등 점등)
     4장의 캔버스를 같은 좌표계로 만든다.
   · X(z) = (zb − z)·sx  → 정면(+X)에서 볼 때 +z 가 화면 왼쪽, 글자가 바르게 읽힌다.
   ========================================================= */
function makeFrontPainter(cfg) {
  const w = cfg.body.w, roofY = cfg.body.cy + cfg.body.h, floorY = cfg.body.cy - cfg.body.h;
  const zb = w * 1.14, y0 = 0.52, y1 = roofY + 0.30;
  const W = 1024, H = Math.max(64, Math.round(W * (y1 - y0) / (zb * 2)));
  for (let k = 0; k < 4; k++) {
    const cv = poolCanvas(FRONT_POOL, k, W, H);
    cv.getContext('2d').clearRect(0, 0, W, H);
  }
  const base = { cv: FRONT_POOL[0], c: FRONT_POOL[0].getContext('2d'), w: W, h: H };
  const glass = { cv: FRONT_POOL[1], c: FRONT_POOL[1].getContext('2d'), w: W, h: H };
  const emit = { cv: FRONT_POOL[2], c: FRONT_POOL[2].getContext('2d'), w: W, h: H };
  const head = { cv: FRONT_POOL[3], c: FRONT_POOL[3].getContext('2d'), w: W, h: H };
  const sx = W / (zb * 2), sy = H / (y1 - y0);
  const X = (z) => (zb - z) * sx;
  const Y = (y) => (y1 - y) * sy;
  const meta = {};
  const c = base.c, gc = glass.c, ec = emit.c, hc = head.c;

  const rrp = (ctx, z0, a, z1, b, r) => {
    const x = Math.min(X(z0), X(z1)), yy = Math.min(Y(a), Y(b));
    const ww = Math.abs(X(z1) - X(z0)), hh = Math.abs(Y(b) - Y(a));
    rrPath(ctx, x, yy, ww, hh, Math.max(0, r * sx));
  };
  const fillR = (ctx, z0, a, z1, b, fill) => {
    ctx.fillStyle = fill;
    ctx.fillRect(Math.min(X(z0), X(z1)), Math.min(Y(a), Y(b)), Math.abs(X(z1) - X(z0)), Math.abs(Y(b) - Y(a)));
  };
  const circle = (ctx, cx, cy, r, fill) => { ctx.beginPath(); ctx.arc(cx, cy, Math.max(0.5, r), 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };

  const P = { cfg, c, gc, ec, hc, baseCv: base.cv, glassCv: glass.cv, emitCv: emit.cv, headCv: head.cv, X, Y, sx, sy, W, H, zb, y0, y1, w, roofY, floorY, meta };
  P.liv = () => getLiveryBands(cfg, { double: false });
  P.circle = circle;

  P.rect = (z0, a, z1, b, fill) => fillR(c, z0, a, z1, b, fill);
  P.rr = (z0, a, z1, b, r, fill, stroke, lw) => {
    rrp(c, z0, a, z1, b, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.stroke(); }
  };
  P.poly = (pts, fill) => {
    c.beginPath();
    pts.forEach(([z, y], i) => (i ? c.lineTo(X(z), Y(y)) : c.moveTo(X(z), Y(y))));
    c.closePath(); c.fillStyle = fill; c.fill();
  };
  P.shape = (fn, fill) => { c.beginPath(); fn(c); c.fillStyle = fill; c.fill(); };
  P.vline = (z, a, b, wm, color, alpha = 1) => { c.globalAlpha = alpha; c.fillStyle = color; c.fillRect(X(z) - (wm * sx) / 2, Y(b), wm * sx, (b - a) * sy); c.globalAlpha = 1; };
  P.hline = (y, z0, z1, wm, color, alpha = 1) => { c.globalAlpha = alpha; c.fillStyle = color; c.fillRect(Math.min(X(z0), X(z1)), Y(y) - (wm * sy) / 2, Math.abs(X(z1) - X(z0)), wm * sy); c.globalAlpha = 1; };
  P.text = (str, z, y, size, color, weight = 800, alpha = 1, spacing = 0, align = 'center') => {
    c.save();
    c.font = `${weight} ${Math.max(4, Math.round(size * sy))}px ${KFONT}`;
    c.textAlign = align; c.textBaseline = 'middle';
    c.fillStyle = color; c.globalAlpha = alpha;
    const px = X(z), py = Y(y);
    if (spacing) {
      const chars = [...String(str)];
      const widths = chars.map((ch) => c.measureText(ch).width + spacing * sy);
      const tw = widths.reduce((a, b) => a + b, 0) - spacing * sy;
      let cx = px - tw / 2;
      chars.forEach((ch, i) => { c.fillText(ch, cx + (widths[i] - spacing * sy) / 2, py); cx += widths[i]; });
    } else c.fillText(String(str), px, py);
    c.restore();
  };

  /* 바탕: 차체 기본색 + 도색 띠 + 지붕 + 하부 스커트 (측면 도색과 같은 y 기준) */
  P.bg = () => {
    const liv = P.liv();
    c.fillStyle = liv.base; c.fillRect(0, 0, W, H);
    for (const b of liv.bands) fillR(c, -zb, b.y0, zb, b.y1, b.c);
    fillR(c, -zb, liv.roofY, zb, y1 + 1, liv.roof);
    fillR(c, -zb, y0, zb, floorY, liv.skirt || '#23282c');
  };
  /* 앞면 중앙을 바탕색으로 다시 칠하고 지정한 하단 띠만 직선으로 그린다 */
  P.frontBase = (zface, bandIdx = [0]) => {
    const liv = P.liv();
    fillR(c, -zface, floorY, zface, roofY - 0.02, liv.base);
    bandIdx.forEach((i) => { const b = liv.bands[i]; if (b) fillR(c, -zface, b.y0, zface, b.y1, b.c); });
  };
  /* |z|>zmin 인 좌우 모서리에만 띠를 그린다 (노즈 숄더로 이어지는 상단 띠) */
  P.cornerBand = (y0b, y1b, color, zmin, zout = 1.6) => {
    fillR(c, zmin, y0b, zout, y1b, color); fillR(c, -zout, y0b, -zmin, y1b, color);
  };
  /* 곡선 아치 띠: 중심선 y(z) = yC + (yS − yC)·(|z|/zs)^pow, 두께 thick */
  P.arch = (zs, yC, yS, thick, color, pow = 2.4, armsTopY = null) => {
    const N = 48;
    const yAt = (z) => yC + (yS - yC) * Math.pow(Math.min(1, Math.abs(z) / zs), pow);
    c.beginPath();
    for (let i = 0; i <= N; i++) { const z = -zs + (2 * zs) * i / N; const y = yAt(z) + thick / 2; i ? c.lineTo(X(z), Y(y)) : c.moveTo(X(z), Y(y)); }
    for (let i = N; i >= 0; i--) { const z = -zs + (2 * zs) * i / N; const y = yAt(z) - thick / 2; c.lineTo(X(z), Y(y)); }
    c.closePath(); c.fillStyle = color; c.fill();
    if (armsTopY != null) {
      fillR(c, zs - thick, yS - thick / 2, zs, armsTopY, color);
      fillR(c, -zs, yS - thick / 2, -zs + thick, armsTopY, color);
    }
  };

  /* 납작한 패널 이음선·해치·유리·점등을 그리는 도우미 (v4) */
  P.seamH = (y, z0, z1, wm = 0.020, color = 'rgba(44,50,58,0.5)', alpha = 1) => {
    c.globalAlpha = alpha; c.fillStyle = color;
    c.fillRect(Math.min(X(z0), X(z1)), Y(y) - Math.max(1, (wm * sy) / 2), Math.abs(X(z1) - X(z0)), Math.max(1.5, wm * sy));
    c.globalAlpha = 1;
  };
  /* 커플러 해치 — 평탄한 판 + 또렷한 이중 분할선 · 중앙 분할 · 경첩 · 볼트 */
  P.hatch = (z0, y0, z1, y1, r, o = {}) => {
    const fill = o.fill || '#98a0a7';
    const seam = o.seam || 'rgba(52,58,66,0.9)';
    const lw = o.lw || Math.max(2, 0.014 * sx);
    rrp(c, z0, y0, z1, y1, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (o.shade !== false) {
      c.save(); rrp(c, z0, y0, z1, y1, r); c.clip();
      const sh = c.createLinearGradient(0, Y(y1), 0, Y(y0));
      sh.addColorStop(0, 'rgba(255,255,255,0.15)'); sh.addColorStop(0.20, 'rgba(255,255,255,0.02)');
      sh.addColorStop(0.80, 'rgba(0,0,0,0.02)'); sh.addColorStop(1, 'rgba(0,0,0,0.20)');
      c.fillStyle = sh; c.fillRect(Math.min(X(z0), X(z1)) - 2, Math.min(Y(y0), Y(y1)) - 2, Math.abs(X(z1) - X(z0)) + 4, Math.abs(Y(y1) - Y(y0)) + 4);
      c.restore();
    }
    if (seam) {
      c.strokeStyle = seam; c.lineWidth = lw;
      rrp(c, z0 + 0.012, y0 + 0.012, z1 - 0.012, y1 - 0.012, Math.max(0.008, r - 0.012)); c.stroke();
      const inner = o.inner === null ? null : (o.inner || 'rgba(128,136,144,0.6)');
      if (inner) { c.strokeStyle = inner; c.lineWidth = Math.max(1.3, lw * 0.55); rrp(c, z0 + 0.042, y0 + 0.042, z1 - 0.042, y1 - 0.042, Math.max(0.008, r - 0.042)); c.stroke(); }
    }
    if (o.split) {
      c.fillStyle = seam;
      c.fillRect(X((z0 + z1) / 2) - Math.max(1.2, 0.010 * sx), Y(y1 - 0.02), Math.max(2.4, 0.020 * sx), Math.abs(Y(y1 - 0.02) - Y(y0 + 0.02)));
    }
    if (o.hinge) {
      c.fillStyle = o.hingeColor || 'rgba(58,64,72,0.85)';
      for (const f of [0.24, 0.76]) {
        const zz = z0 + (z1 - z0) * f;
        c.fillRect(X(zz) - 0.034 * sx, Y(y1 - 0.035) - 1, 0.068 * sx, Math.max(2.5, 0.032 * sy));
      }
    }
    if (o.bolts) {
      c.fillStyle = o.boltColor || 'rgba(68,74,82,0.8)';
      for (const bz of [z0 + 0.07, z1 - 0.07]) for (const by of [y0 + 0.07, y1 - 0.12]) {
        c.beginPath(); c.arc(X(bz), Y(by), Math.max(1.1, 0.013 * sx), 0, Math.PI * 2); c.fill();
      }
    }
  };
  /* 슬림 LED 헤드램프 (점등 오버레이 포함) — 일자 막대 형태 */
  P.ledBar = (zc, yc, w2, h2, o = {}) => {
    const col = o.color || '#eef3f8';
    rrp(c, zc - w2 / 2 - 0.035, yc - h2 / 2 - 0.03, zc + w2 / 2 + 0.035, yc + h2 / 2 + 0.03, 0.03); c.fillStyle = '#0b0e12'; c.fill();
    rrp(c, zc - w2 / 2 - 0.012, yc - h2 / 2 - 0.012, zc + w2 / 2 + 0.012, yc + h2 / 2 + 0.012, 0.02); c.fillStyle = '#9aa4ae'; c.fill();
    const lg = c.createLinearGradient(0, Y(yc + h2 / 2), 0, Y(yc - h2 / 2));
    lg.addColorStop(0, '#cfd9e2'); lg.addColorStop(0.5, '#5d6a78'); lg.addColorStop(1, '#222c36');
    rrp(c, zc - w2 / 2 + 0.008, yc - h2 / 2 + 0.006, zc + w2 / 2 - 0.008, yc + h2 / 2 - 0.006, 0.014); c.fillStyle = lg; c.fill();
    rrp(hc, zc - w2 / 2, yc - h2 / 2, zc + w2 / 2, yc + h2 / 2, 0.016);
    const hg = hc.createLinearGradient(0, Y(yc + h2 / 2), 0, Y(yc - h2 / 2));
    if (o.tail) { hg.addColorStop(0, '#ffb096'); hg.addColorStop(1, '#e0341e'); }
    else { hg.addColorStop(0, col); hg.addColorStop(1, '#ffd070'); }
    hc.fillStyle = hg; hc.fill();
  };
  /* 작은 표시등 (후미·측면등) */
  P.marker = (zc, yc, r, color, glowColor) => {
    circle(c, X(zc), Y(yc), (r + 0.03) * sx, '#0b0e12');
    circle(c, X(zc), Y(yc), r * sx, color);
    if (glowColor) { hc.beginPath(); hc.arc(X(zc), Y(yc), r * 0.85 * sx, 0, Math.PI * 2); hc.fillStyle = glowColor; hc.fill(); }
  };

  /* 앞유리 (base + glass 반사 오버레이) */
  P.glass = (z0, a, z1, b, r, o = {}) => {
    const frame = o.frame ?? 0.055;
    if (frame > 0) { rrp(c, z0 - frame, a - frame, z1 + frame, b + frame, r + frame); c.fillStyle = o.frameColor || '#0c1015'; c.fill(); }
    const gy0 = Math.min(Y(a), Y(b)), gh = Math.abs(Y(b) - Y(a));
    const gx0 = Math.min(X(z0), X(z1)), gw = Math.abs(X(z1) - X(z0));
    const top = o.top || '#3a546e';
    const streak = (ctx, alpha) => {
      ctx.globalAlpha = alpha; ctx.fillStyle = '#e6f4ff';
      ctx.beginPath(); ctx.moveTo(gx0 + gw * 0.10, gy0); ctx.lineTo(gx0 + gw * 0.27, gy0); ctx.lineTo(gx0 + gw * 0.07, gy0 + gh); ctx.lineTo(gx0 - gw * 0.04, gy0 + gh); ctx.fill();
      ctx.beginPath(); ctx.moveTo(gx0 + gw * 0.64, gy0); ctx.lineTo(gx0 + gw * 0.72, gy0); ctx.lineTo(gx0 + gw * 0.50, gy0 + gh); ctx.lineTo(gx0 + gw * 0.42, gy0 + gh); ctx.fill();
      ctx.globalAlpha = 1;
    };
    // base
    c.save(); rrp(c, z0, a, z1, b, r); c.clip();
    const g = c.createLinearGradient(0, gy0, 0, gy0 + gh);
    g.addColorStop(0, top); g.addColorStop(0.42, '#0f1b27'); g.addColorStop(1, '#22344a');
    c.fillStyle = g; c.fillRect(gx0, gy0, gw, gh);
    streak(c, 0.13);
    if (o.panes === 2) { c.fillStyle = o.frameColor || '#0c1015'; c.fillRect(X(0) - 0.035 * sx, gy0, 0.07 * sx, gh); }
    c.restore();
    // glass 오버레이 (불투명 유리)
    gc.save(); rrp(gc, z0, a, z1, b, r); gc.clip();
    const g2 = gc.createLinearGradient(0, gy0, 0, gy0 + gh);
    g2.addColorStop(0, top); g2.addColorStop(0.42, '#101c29'); g2.addColorStop(1, '#243649');
    gc.fillStyle = g2; gc.fillRect(gx0, gy0, gw, gh);
    streak(gc, 0.18);
    if (o.panes === 2) { gc.fillStyle = '#0c1015'; gc.fillRect(X(0) - 0.035 * sx, gy0, 0.07 * sx, gh); }
    gc.restore();
  };

  /* 전조등/후미등 — base 하우징·렌즈 + head 점등 오버레이 (곡면에 밀착) */
  P.lamp = (l) => {
    const shape = l.shape || 'rect';
    const zc = l.z, yc = l.y;
    const dark = l.tail ? '#3a1010' : '#262f3a';
    if (shape === 'round' || shape === 'eye') {
      const r = l.w / 2;
      circle(c, X(zc), Y(yc), (r + 0.050) * sx, '#0b0e12');
      if (l.ring) circle(c, X(zc), Y(yc), (r + 0.030) * sx, l.ring);
      circle(c, X(zc), Y(yc), r * sx, '#cfd4d9');
      circle(c, X(zc), Y(yc), (r - 0.016) * sx, dark);
      // 렌즈 내부 반사
      const lr = Math.max(1, r * sx);
      const lg = c.createLinearGradient(X(zc) - lr, Y(yc) - lr, X(zc) + lr, Y(yc) + lr);
      lg.addColorStop(0, l.tail ? '#7a2a22' : '#55697d'); lg.addColorStop(1, l.tail ? '#40120e' : '#1a232d');
      c.beginPath(); c.arc(X(zc), Y(yc), (r - 0.018) * sx, 0, Math.PI * 2); c.fillStyle = lg; c.fill();
      // 렌즈 유리 반사 하이라이트 + 크롬 내부 링
      c.strokeStyle = 'rgba(236,244,252,0.5)'; c.lineWidth = Math.max(1.2, 0.012 * sx);
      c.beginPath(); c.arc(X(zc), Y(yc), (r - 0.035) * sx, Math.PI * 1.05, Math.PI * 1.75); c.stroke();
      c.beginPath(); c.arc(X(zc), Y(yc), (r - 0.035) * sx, Math.PI * 0.05, Math.PI * 0.75); c.stroke();
      c.beginPath(); c.ellipse(X(zc) - r * 0.26 * sx, Y(yc + r * 0.30), r * 0.32 * sx, r * 0.15 * sy, -0.5, 0, Math.PI * 2);
      c.fillStyle = l.tail ? 'rgba(255,190,170,0.35)' : 'rgba(232,244,255,0.45)'; c.fill();
      // 점등 오버레이
      const hx = X(zc), hy = Y(yc), hr = Math.max(1, (r - 0.008) * sx);
      const gr = hc.createRadialGradient(hx, hy, hr * 0.1, hx, hy, hr);
      if (l.tail) { gr.addColorStop(0, '#ffe0d4'); gr.addColorStop(0.35, '#ff5a3c'); gr.addColorStop(1, '#c81c10'); }
      else { gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.4, '#fff0b8'); gr.addColorStop(1, '#ffc860'); }
      hc.beginPath(); hc.arc(hx, hy, hr, 0, Math.PI * 2); hc.fillStyle = gr; hc.fill();
    } else {
      const w2 = l.w, h2 = l.h;
      rrp(c, zc - w2 / 2 - 0.045, yc - h2 / 2 - 0.04, zc + w2 / 2 + 0.045, yc + h2 / 2 + 0.04, 0.045); c.fillStyle = '#0b0e12'; c.fill();
      rrp(c, zc - w2 / 2, yc - h2 / 2, zc + w2 / 2, yc + h2 / 2, 0.022); c.fillStyle = '#c9ced3'; c.fill();
      rrp(c, zc - w2 / 2 + 0.016, yc - h2 / 2 + 0.014, zc + w2 / 2 - 0.016, yc + h2 / 2 - 0.014, 0.018);
      const lg = c.createLinearGradient(0, Y(yc + h2 / 2), 0, Y(yc - h2 / 2));
      lg.addColorStop(0, '#4a5a6a'); lg.addColorStop(1, '#1e2832'); c.fillStyle = lg; c.fill();
      // 유리 표면 반사 막대 (대각선 고광)
      c.save(); c.globalAlpha = 0.30; c.fillStyle = '#d8e8f6';
      c.beginPath();
      c.moveTo(X(zc - w2 * 0.30), Y(yc + h2 / 2 - 0.012)); c.lineTo(X(zc - w2 * 0.14), Y(yc + h2 / 2 - 0.012));
      c.lineTo(X(zc - w2 * 0.26), Y(yc - h2 / 2 + 0.012)); c.lineTo(X(zc - w2 * 0.42), Y(yc - h2 / 2 + 0.012));
      c.closePath(); c.fill(); c.restore();
      // 내부 반사판(2점) — 좌우 대칭
      for (const sd of [-1, 1]) { c.beginPath(); c.arc(X(zc + sd * w2 * 0.16), Y(yc), h2 * 0.28 * sy, 0, Math.PI * 2); c.fillStyle = 'rgba(120,140,160,0.5)'; c.fill(); }
      rrp(hc, zc - w2 / 2 + 0.014, yc - h2 / 2 + 0.012, zc + w2 / 2 - 0.014, yc + h2 / 2 - 0.012, 0.018);
      const hg = hc.createLinearGradient(0, Y(yc + h2 / 2), 0, Y(yc - h2 / 2));
      if (l.tail) { hg.addColorStop(0, '#ffae90'); hg.addColorStop(1, '#e0321c'); }
      else { hg.addColorStop(0, '#fffef0'); hg.addColorStop(1, '#ffd070'); }
      hc.fillStyle = hg; hc.fill();
    }
  };

  /* 행선 LED — base 패널 + emit 발광 오버레이 */
  const drawLed = (ctx, str, z, y, w2, h2, color, glow) => {
    ctx.save();
    let px = Math.round(h2 * sy * 0.72);
    ctx.font = `800 ${px}px ${KFONT}`;
    while (ctx.measureText(str).width > w2 * sx * 0.92 && px > 8) { px -= 2; ctx.font = `800 ${px}px ${KFONT}`; }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 9; }
    ctx.fillStyle = color;
    ctx.fillText(str, X(z), Y(y) + 1);
    ctx.restore();
  };
  P.led = (str, { y, h, w: w2 = 0.86, z = 0, color = '#ffb020' }) => {
    rrp(c, z - w2 / 2 - 0.04, y - h / 2 - 0.035, z + w2 / 2 + 0.04, y + h / 2 + 0.035, 0.03);
    c.fillStyle = '#07080a'; c.fill();
    drawLed(c, str, z, y, w2, h, '#6b4a14', false);
    rrp(ec, z - w2 / 2 - 0.02, y - h / 2 - 0.02, z + w2 / 2 + 0.02, y + h / 2 + 0.02, 0.02);
    ec.fillStyle = 'rgba(8,8,10,0.94)'; ec.fill();
    drawLed(ec, str, z, y, w2, h, color, true);
    meta.led = { text: str, z, y, w: w2, h };
  };
  return P;
}

/* ------------------------ 전면 스타일 17종 (v4 정밀판) ------------------------ */
const FRONT_STYLES = {
  /* ===== 1호선 평면 전면 ===== */
  chojeohang(P) {
    const { cfg } = P;
    P.bg();
    P.frontBase(1.26, [0, 1]);                       // 상아색 + 직선 청색 하단 띠 + 은색 몰딩
    const liv = P.liv();
    const top = liv.bands[liv.bands.length - 1];
    if (top) P.cornerBand(top.y0, top.y1, top.c, 1.10, 1.5);   // 상단 띠는 앞면 모서리에서 숄더로만
    // 관통문 (중앙 비상문) — 또렷한 문틀·이음선·손잡이 홈
    P.rr(-0.42, 0.90, 0.42, 3.30, 0.03, 'rgba(255,255,250,0.16)', 'rgba(30,36,44,0.62)', 3.5);
    P.vline(-0.42, 0.90, 3.30, 0.032, 'rgba(24,30,38,0.62)');
    P.vline(0.42, 0.90, 3.30, 0.032, 'rgba(24,30,38,0.62)');
    P.rr(-0.042, 1.60, 0.042, 1.84, 0.02, '#d6cfb9', 'rgba(96,92,78,0.55)', 2);
    P.vline(0, 1.63, 1.81, 0.014, 'rgba(60,56,46,0.35)');
    // 좌우 운전창 + 관통문 창
    P.glass(-1.18, 2.46, -0.52, 3.24, 0.09, { frame: 0.07 });
    P.glass(0.52, 2.46, 1.18, 3.24, 0.09, { frame: 0.07 });
    P.glass(-0.33, 2.44, 0.33, 3.20, 0.07, { frame: 0.06 });
    // 가로 은색 몰딩 라인 + 판넬 이음선
    P.hline(2.36, -1.22, 1.22, 0.045, '#b9bdb6', 0.95);
    P.seamH(2.18, -1.24, 1.24, 0.016, 'rgba(84,84,74,0.35)');
    P.seamH(1.66, -1.24, 1.24, 0.016, 'rgba(84,84,74,0.35)');
    // 롤지 행선판
    P.rr(-0.68, 3.32, 0.68, 3.58, 0.04, '#efeadd', '#191d22', 4);
    P.text(cfg.dest, 0, 3.45, 0.19, '#171717', 800);
    // 편성번호 + KORAIL 레터링
    P.rr(-0.27, 1.14, 0.27, 1.40, 0.03, '#171b20');
    P.text(cfg.number, 0, 1.27, 0.165, '#f2f2f2', 700);
    P.text('KORAIL', 0.80, 1.27, 0.090, 'rgba(232,238,246,0.82)', 800, 1, 0.012);
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
  },
  'seoul-cho'(P) { FRONT_STYLES.chojeohang(P); },

  jungjeohang(P) {
    const { cfg } = P;
    P.bg();
    P.frontBase(1.26, [0]);
    P.cornerBand(2.80, 3.12, '#c8202a', 1.10, 1.5);
    P.glass(-1.06, 2.46, 1.06, 3.26, 0.07, { frame: 0.06, panes: 2 });
    P.led(cfg.dest, { y: 3.44, w: 1.08, h: 0.18 });
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
    P.seamH(2.22, -1.24, 1.24, 0.016, 'rgba(80,84,88,0.32)');
    P.seamH(1.64, -1.24, 1.24, 0.016, 'rgba(80,84,88,0.32)');
    P.rr(-0.30, 1.16, 0.30, 1.44, 0.03, '#171b20');
    P.text(cfg.number, 0, 1.30, 0.16, '#f2f2f2', 700);
    P.text('KORAIL', 0.80, 1.30, 0.090, 'rgba(232,238,246,0.82)', 800, 1, 0.012);
  },
  sinjeohang(P) {
    const { cfg } = P;
    P.bg();
    const liv = P.liv();
    P.frontBase(1.24, [0, 1]);
    const top = liv.bands[liv.bands.length - 1];
    if (top) P.cornerBand(top.y0, top.y1, top.c, 1.06, 1.5);
    P.rect(-1.3, 0.82, 1.3, 1.06, '#1c3a30');
    P.glass(-1.00, 2.42, 1.00, 3.24, 0.14, { frame: 0.06, panes: 2 });
    P.led(cfg.dest, { y: 3.44, w: 1.06, h: 0.18 });
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
    P.seamH(2.20, -1.22, 1.22, 0.016, 'rgba(70,84,78,0.4)');
    P.rr(-0.30, 1.20, 0.30, 1.46, 0.03, '#17211e');
    P.text(cfg.number, 0, 1.33, 0.15, '#f2f2f2', 700);
    P.text('KORAIL', 0.80, 1.33, 0.085, 'rgba(20,64,44,0.75)', 800, 1, 0.012);
  },
  napjak(P) {
    const { cfg } = P;
    P.bg();
    P.frontBase(1.24, [0]);
    P.cornerBand(2.80, 3.12, '#c8202a', 1.08, 1.5);
    P.rect(-1.3, 0.82, 1.3, 1.02, '#2a3038');
    P.glass(-1.05, 2.44, 1.05, 3.22, 0.05, { frame: 0.06, panes: 2 });
    P.led(cfg.dest, { y: 3.42, w: 1.24, h: 0.20 });
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
    P.seamH(2.22, -1.22, 1.22, 0.016, 'rgba(80,84,88,0.32)');
    P.seamH(1.60, -1.22, 1.22, 0.016, 'rgba(80,84,88,0.32)');
    P.rr(-0.32, 1.14, 0.32, 1.42, 0.03, '#171b20');
    P.text(cfg.number, 0, 1.28, 0.15, '#f2f2f2', 700);
    P.text('KORAIL', 0.80, 1.28, 0.090, 'rgba(232,238,246,0.82)', 800, 1, 0.012);
  },
  cube(P) {
    const { cfg } = P;
    const { X, Y } = P;
    P.bg();
    P.frontBase(1.32, []);                       // 은백색 바탕 — 파랑은 창 주변 대각 마스크로만
    P.rect(-1.32, P.roofY - 0.10, 1.32, P.y1, '#123b8e');   // 지붕 파랑 헬멧 띠
    // 각진 LED 전면 마스크: 위가 넓고 아래로 좁아지는 사다리꼴 유리 패널
    P.poly([[-1.06, 2.26], [1.06, 2.26], [0.97, 3.26], [-0.97, 3.26]], '#0d1116');
    P.glass(-0.95, 2.34, 0.95, 3.16, 0.035, { frame: 0, panes: 2, top: '#31475e' });
    P.led(cfg.dest, { y: 3.335, w: 1.12, h: 0.15 });
    // 비대칭 파랑 'C' 스우시 — 화면 오른쪽(z<0) 위 모서리에서 아래로 휘어 내려온다
    P.shape((cc) => {
      cc.moveTo(X(-1.34), Y(P.roofY + 0.01));
      cc.lineTo(X(-1.34), Y(1.08));
      cc.quadraticCurveTo(X(-1.20), Y(1.34), X(-1.04), Y(1.40));
      cc.lineTo(X(-1.04), Y(2.28));
      cc.lineTo(X(-1.12), Y(3.28));
      cc.lineTo(X(-0.86), Y(P.roofY + 0.01));
      cc.closePath();
    }, '#123b8e');
    // 반대쪽(화면 왼쪽) 얇은 파랑 코너 띠
    P.shape((cc) => {
      cc.moveTo(X(1.34), Y(P.roofY + 0.01));
      cc.lineTo(X(1.34), Y(2.26));
      cc.lineTo(X(1.16), Y(2.26));
      cc.lineTo(X(1.10), Y(3.28));
      cc.lineTo(X(0.86), Y(P.roofY + 0.01));
      cc.closePath();
    }, '#123b8e');
    // 각진 LED 라이트바 (일자형) + 수직 LED 주간등
    (cfg.front.lamps || []).forEach((l) => P.ledBar(l.z, l.y, l.w, l.h));
    for (const sd of [-1, 1]) P.rr(sd * 1.06 - 0.032, 1.50, sd * 1.06 + 0.032, 1.86, 0.02, '#bfe0ff');
    // 하부 스커트 + 적색 코너 표시등 + 번호
    P.rect(-1.3, 0.80, 1.3, 1.00, '#22272d');
    P.rr(-0.30, 1.14, 0.30, 1.40, 0.03, '#151a20');
    P.text(cfg.number, 0, 1.27, 0.145, '#eef3f8', 700);
    P.text('KORAIL', -0.86, 1.28, 0.085, 'rgba(236,242,248,0.9)', 800, 1, 0.012);
    for (const sd of [-1, 1]) P.marker(sd * 1.16, 1.08, 0.045, '#c8202a', '#ff4a34');
  },

  /* ===== 1호선 둥근 전면 (동글이·서울) ===== */
  donggeuli(P) {
    const { cfg } = P;
    P.bg();
    P.frontBase(1.26, [0]);
    P.cornerBand(2.80, 3.12, '#c8202a', 1.08, 1.5);
    P.rr(-1.08, 2.24, 1.08, 3.52, 0.30, '#0e1116');
    P.glass(-0.95, 2.40, 0.95, 3.22, 0.22, { frame: 0.02, panes: 2, top: '#33475c' });
    P.led(cfg.dest, { y: 3.37, w: 0.94, h: 0.16 });
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
    P.seamH(1.98, -1.0, 1.0, 0.016, 'rgba(40,46,54,0.28)');
    P.rr(-0.30, 1.24, 0.30, 1.48, 0.03, 'rgba(20,26,34,0.9)');
    P.text(cfg.number, 0, 1.36, 0.15, '#eef2f6', 700);
    P.text('KORAIL', 0.74, 1.42, 0.085, 'rgba(200,32,42,0.85)', 800, 1, 0.012);
  },
  'seoul-round'(P) { FRONT_STYLES._seoulRound(P); },
  'seoul-gaej'(P) { FRONT_STYLES._seoulRound(P); },
  'seoul-vvvf'(P) { FRONT_STYLES._seoulRound(P); },
  _seoulRound(P) {
    const { cfg } = P;
    P.bg();
    P.frontBase(1.26, [0]);
    const liv = P.liv();
    const top = liv.bands[liv.bands.length - 1];
    if (top) P.cornerBand(top.y0, top.y1, top.c, 1.08, 1.5);
    P.rr(-1.08, 2.20, 1.08, 3.48, 0.28, '#11151a');
    P.glass(-0.96, 2.34, 0.96, 3.22, 0.22, { frame: 0.02, panes: 2, top: '#33475c' });
    P.led(cfg.dest, { y: 3.36, w: 0.94, h: 0.16 });
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
    P.seamH(1.96, -1.0, 1.0, 0.016, 'rgba(40,46,54,0.28)');
    P.rr(-0.30, 1.20, 0.30, 1.44, 0.03, '#171b20');
    P.text(cfg.number, 0, 1.32, 0.15, '#f2f2f2', 700);
    P.text('SEOUL METRO', 0.74, 1.38, 0.072, cfg.sideTextColor || '#1a3f8f', 800, 0.95, 0.01);
  },

  /* ===== 311000 뱀눈이 ===== */
  baemnuni(P) {
    const { cfg, X, Y } = P;
    P.bg();
    P.frontBase(1.30, []);                               // 앞면은 은회색 바탕, 띠는 아치형으로 다시 그린다
    const blue = '#1e4fa3', red = '#cf2b45';
    // 파란 아치 + 양옆 수직 팔 (마스크를 감싼다)
    P.arch(1.20, 1.92, 2.56, 0.25, blue, 2.6, P.roofY - 0.02);
    // 빨간 아치 (파란 띠 바로 아래)
    P.arch(1.20, 1.72, 2.36, 0.16, red, 2.6);
    // 검은 마스크 (상단 + 앞유리)
    P.shape((cc) => {
      cc.moveTo(X(1.06), Y(3.26));
      cc.lineTo(X(-1.06), Y(3.26));
      cc.quadraticCurveTo(X(-1.17), Y(3.26), X(-1.17), Y(3.12));
      cc.lineTo(X(-1.17), Y(2.50));
      cc.bezierCurveTo(X(-1.10), Y(2.16), X(-0.66), Y(2.03), X(0), Y(2.03));
      cc.bezierCurveTo(X(0.66), Y(2.03), X(1.10), Y(2.16), X(1.17), Y(2.50));
      cc.lineTo(X(1.17), Y(3.12));
      cc.quadraticCurveTo(X(1.17), Y(3.26), X(1.06), Y(3.26));
      cc.closePath();
    }, '#0d1015');
    // 앞유리 + 행선 LED (마스크 안)
    P.glass(-0.96, 2.16, 0.96, 3.00, 0.15, { frame: 0.03, panes: 2, top: '#2c4055', frameColor: '#080a0e' });
    P.led(cfg.dest, { y: 3.145, w: 1.06, h: 0.145 });
    // 전조등 (뱀눈 클러스터)
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
    // 로고·번호
    P.text('KORAIL', 0, 1.46, 0.16, '#1f54a0', 800, 1, 0.012);
    P.text(cfg.number, 0, 1.29, 0.135, '#1f54a0', 800);
    // 하부 연결기 수납구 + 통풍구
    P.hatch(-0.38, 0.905, 0.38, 1.145, 0.04, { fill: '#171c22', seam: 'rgba(10,12,15,0.9)', inner: 'rgba(86,94,104,0.5)', split: false, shade: false });
    P.rr(-0.82, 0.98, -0.56, 1.10, 0.02, '#4a5058'); P.rr(0.56, 0.98, 0.82, 1.10, 0.02, '#4a5058');
  },

  /* ===== 311000 주둥이 — 돌출형 평면 전면 (파란 프레임 + 검은 마스크 + 사각 쌍등) ===== */
  judungi(P) {
    const { cfg } = P;
    P.bg();
    P.frontBase(1.42, []);                       // 은회색 바탕
    // 파란 전면 프레임 (둥근 네모 테두리)
    P.rr(-1.26, 0.94, 1.26, P.roofY - 0.02, 0.30, '#1b5fd0');
    P.rr(-1.07, 1.14, 1.07, 3.28, 0.22, P.liv().base);
    // 검은 마스크(앞유리 + 행선 LED)
    P.rr(-1.00, 2.12, 1.00, 3.30, 0.18, '#0e1116');
    P.glass(-0.93, 2.30, 0.93, 3.14, 0.10, { frame: 0.02, panes: 2, top: '#2e4358', frameColor: '#090c10' });
    P.led(cfg.dest, { y: 3.235, w: 0.86, h: 0.12 });
    // 마스크 아래 빨간 얇은 라인
    P.rect(-1.04, 2.02, 1.04, 2.075, '#c8202a');
    // 사각 쌍등 (좌우 각 2구)
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
    // KORAIL 레터링 + 번호판
    P.text('KORAIL', 0, 1.49, 0.115, '#16367a', 900, 1, 0.012);
    P.rr(-0.36, 1.24, 0.36, 1.42, 0.025, '#161b21');
    P.text(cfg.number, 0, 1.33, 0.12, '#ffffff', 700);
    // 하부 그릴 2개 + 연결기 수납구
    for (const sd of [-1, 1]) {
      P.rr(sd * 0.44 - 0.20, 1.06, sd * 0.44 + 0.20, 1.19, 0.025, '#2a3038');
      for (let k = 0; k < 4; k++) P.vline(sd * 0.44 - 0.15 + k * 0.10, 1.075, 1.175, 0.018, '#4d5661');
    }
    P.rr(-0.42, 0.86, 0.42, 1.02, 0.03, '#252b31');
    P.marker(0, 0.79, 0.07, '#2f353c', null);
  },

  /* ===== 고속철 ===== */
  ktx1(P) {
    const { cfg } = P;
    const blue = '#3d5dc0';
    P.bg();
    P.rect(-1.5, 0.5, 1.5, 0.86, '#3f454c');             // 하부 스커트
    // 노즈 앞면: 푸른 초승달 마스크 밴드 (앞유리 아래, 가운데가 낮고 양옆이 높다)
    P.arch(1.26, 2.50, 2.96, 0.40, blue, 1.9);
    // 하단 파란 핀스트라이프
    P.arch(1.26, 0.99, 1.16, 0.075, blue, 1.9);
    // 앞유리 (2분할)
    P.rr(-0.86, 2.86, 0.86, 3.50, 0.12, '#0c1015');
    P.glass(-0.80, 2.92, 0.80, 3.44, 0.09, { frame: 0, panes: 2, top: '#2a3a4c' });
    // 운전실 측면 창 (앞면 모서리)
    P.glass(-1.32, 2.72, -1.10, 3.30, 0.07, { frame: 0.04, top: '#22303f' });
    P.glass(1.10, 2.72, 1.32, 3.30, 0.07, { frame: 0.04, top: '#22303f' });
    // 전조등 (물방울형) + 중앙 그릴
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
    P.poly([[-0.24, 2.36], [0.24, 2.36], [0.19, 1.92], [-0.19, 1.92]], '#343b43');
    for (let i = -2; i <= 2; i++) P.vline(i * 0.075, 1.96, 2.32, 0.018, '#b7bdc4', 0.85);
    // 커플러 해치 — 납작한 판 + 또렷한 이중 분할선 (중앙 분할선은 아래쪽만)
    P.hatch(-0.56, 0.88, 0.56, 1.84, 0.30, { fill: '#c7ccd1', seam: 'rgba(56,62,70,0.85)', split: false, hinge: false });
    P.vline(0, 0.95, 1.28, 0.020, 'rgba(56,62,70,0.75)');
    P.text('KTX', 0, 1.65, 0.17, '#2f4fb5', 800, 1, 0.03);
    P.text(cfg.number, 0, 1.44, 0.115, '#3d434b', 700);
    P.seamH(2.62, -1.16, 1.16, 0.016, 'rgba(90,96,104,0.30)');
  },

  sancheon(P) {
    const { cfg, X, Y, sx } = P;
    const blue = '#2a55b0', cyan = '#27a9c8', lip = '#7c838a';
    P.bg();
    // 하부 스커트 (진회색)
    P.rect(-1.6, 0.45, 1.6, 1.04, lip);
    // 파랑 헬멧 (지붕 위까지 덮어 노즈 상판 중앙도 파랗게 흐른다)
    P.shape((cc) => {
      cc.moveTo(X(1.40), Y(P.y1));
      cc.lineTo(X(-1.40), Y(P.y1));
      cc.lineTo(X(-1.40), Y(2.34));
      cc.bezierCurveTo(X(-1.34), Y(1.66), X(-0.60), Y(1.18), X(0), Y(1.10));
      cc.bezierCurveTo(X(0.60), Y(1.18), X(1.34), Y(1.66), X(1.40), Y(2.34));
      cc.closePath();
    }, blue);
    // 가운데 흰 V(물방울) — 청록 이중 테두리
    const vPath = (cc, hw, tip, top) => {
      cc.moveTo(X(hw * 0.93), Y(top));
      cc.lineTo(X(-hw * 0.93), Y(top));
      cc.bezierCurveTo(X(-hw * 1.06), Y(2.85), X(-hw * 1.06), Y(2.42), X(-hw * 0.93), Y(2.12));
      cc.bezierCurveTo(X(-hw * 0.76), Y(1.86), X(-hw * 0.40), Y(tip + 0.14), X(0), Y(tip));
      cc.bezierCurveTo(X(hw * 0.40), Y(tip + 0.14), X(hw * 0.76), Y(1.86), X(hw * 0.93), Y(2.12));
      cc.bezierCurveTo(X(hw * 1.06), Y(2.42), X(hw * 1.06), Y(2.85), X(hw * 0.93), Y(top));
      cc.closePath();
    };
    P.shape((cc) => vPath(cc, 0.99, 1.50, 3.30), cyan);
    P.shape((cc) => vPath(cc, 0.94, 1.58, 3.30), P.liv().base);
    // V 내부 도트 매트릭스 (실물 반사 도트)
    P.c.save(); P.c.beginPath(); vPath(P.c, 0.92, 1.62, 3.22); P.c.clip();
    for (let yy = 1.72; yy < 3.16; yy += 0.075) {
      for (let zz = -0.92; zz < 0.93; zz += 0.075) {
        P.c.beginPath(); P.c.arc(X(zz + ((Math.round(yy / 0.075) % 2) ? 0.037 : 0)), Y(yy), 0.012 * sx, 0, Math.PI * 2);
        P.c.fillStyle = 'rgba(70,120,150,0.22)'; P.c.fill();
      }
    }
    P.c.restore();
    // 회색 노즈 팁 판넬 — 끝단까지 평평하게 (둥근 돔 금지)
    P.shape((cc) => {
      cc.moveTo(X(0.44), Y(1.40));
      cc.lineTo(X(-0.44), Y(1.40));
      cc.bezierCurveTo(X(-0.42), Y(1.05), X(-0.34), Y(0.86), X(-0.26), Y(0.80));
      cc.lineTo(X(0.26), Y(0.80));
      cc.bezierCurveTo(X(0.34), Y(0.86), X(0.42), Y(1.05), X(0.44), Y(1.40));
      cc.closePath();
    }, '#8f979e');
    // 커플러 해치 — 납작한 판·이중 분할선·중앙 분할·경첩·볼트
    P.hatch(-0.29, 0.86, 0.29, 1.34, 0.10, { fill: '#969ea5', seam: 'rgba(48,54,62,0.92)', lw: Math.max(2.5, 0.020 * sx), split: true, hinge: true, bolts: true });
    // 앞유리 (검은 마스크 없이 곧바로 유리)
    P.rr(-0.90, 2.38, 0.90, 3.34, 0.16, '#0c1015');
    P.glass(-0.85, 2.43, 0.85, 3.28, 0.13, { frame: 0, panes: 1, top: '#2e4a66' });
    P.led(cfg.dest, { y: 3.17, w: 0.74, h: 0.12, color: '#ffb020' });
    // 전조등 (노즈 옆면 경계에 매끈하게 통합)
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
    // 경적 그릴 (점선 삼각)
    for (let r = 0; r < 3; r++) for (let k = 0; k <= r; k++) {
      const zz = 0.36 + k * 0.075 - r * 0.037;
      P.circle(P.c, X(zz), Y(2.02 - r * 0.06), 0.011 * sx, 'rgba(60,74,92,0.45)');
      P.circle(P.c, X(-zz), Y(2.02 - r * 0.06), 0.011 * sx, 'rgba(60,74,92,0.45)');
    }
    P.text(cfg.number, 0, 1.62, 0.09, '#5d656e', 700);
  },

  srt(P) {
    const { cfg, X, Y, sx } = P;
    const wine = '#4a2a44';
    P.bg();
    P.rect(-1.6, 0.45, 1.6, 1.04, '#7c838a');           // 회색 하부
    // 와인색 헬멧: 지붕·앞유리 위 + 양옆을 크게 감싸 내려오는 곡선
    P.shape((cc) => {
      cc.moveTo(X(1.40), Y(P.y1));
      cc.lineTo(X(-1.40), Y(P.y1));
      cc.lineTo(X(-1.40), Y(1.86));
      cc.bezierCurveTo(X(-1.34), Y(2.34), X(-0.84), Y(2.42), X(-0.44), Y(2.42));
      cc.lineTo(X(0.44), Y(2.42));
      cc.bezierCurveTo(X(0.84), Y(2.42), X(1.34), Y(2.34), X(1.40), Y(1.86));
      cc.closePath();
    }, wine);
    // 얇은 와인 핀스트라이프 (앞유리 아래 곡선)
    P.arch(1.26, 1.78, 2.00, 0.055, wine, 2.0);
    // 앞유리
    P.rr(-0.90, 2.42, 0.90, 3.34, 0.16, '#0c1015');
    P.glass(-0.85, 2.47, 0.85, 3.28, 0.13, { frame: 0, panes: 1, top: '#2e4a66' });
    P.led(cfg.dest, { y: 3.17, w: 0.74, h: 0.12, color: '#ffb020' });
    // SRT 로고
    P.text('SRT', 0, 1.96, 0.26, wine, 900, 1, 0.035);
    // 크림색 팁 판넬 (약간 밝은 크림)
    P.shape((cc) => {
      cc.moveTo(X(0.44), Y(1.36));
      cc.lineTo(X(-0.44), Y(1.36));
      cc.bezierCurveTo(X(-0.42), Y(1.02), X(-0.34), Y(0.84), X(-0.26), Y(0.78));
      cc.lineTo(X(0.26), Y(0.78));
      cc.bezierCurveTo(X(0.34), Y(0.84), X(0.42), Y(1.02), X(0.44), Y(1.36));
      cc.closePath();
    }, '#e6e0d2');
    // 커플러 해치 — 크림 판넬에 또렷한 이음선
    P.hatch(-0.29, 0.86, 0.29, 1.32, 0.10, { fill: '#e9e4d8', seam: 'rgba(96,86,80,0.8)', inner: 'rgba(150,140,128,0.55)', split: true, hinge: true, bolts: true });
    // 전조등
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
    for (let r = 0; r < 3; r++) for (let k = 0; k <= r; k++) {
      const zz = 0.36 + k * 0.075 - r * 0.037;
      P.circle(P.c, X(zz), Y(2.02 - r * 0.06), 0.011 * sx, 'rgba(90,70,84,0.4)');
      P.circle(P.c, X(-zz), Y(2.02 - r * 0.06), 0.011 * sx, 'rgba(90,70,84,0.4)');
    }
    P.text(cfg.number, 0, 1.58, 0.095, '#7a7378', 700);
  },

  /* ===== ITX ===== */
  'itx-saemaeul'(P) {
    const { cfg, X, Y } = P;
    const red = '#c9212b', dark = '#23262b';
    P.bg();
    P.frontBase(1.34, []);
    P.rect(-1.34, 0.50, 1.34, 2.06, red);                 // 레드 범퍼·하부
    P.rect(-1.34, 0.50, 1.34, 0.84, '#33373c');            // 하부 리ップ
    // 다크 마스크 — 지붕부터 앞유리·등 아래까지 넓게 (실물 검정 마스크)
    P.shape((cc) => {
      cc.moveTo(X(1.30), Y(P.y1));
      cc.lineTo(X(-1.30), Y(P.y1));
      cc.lineTo(X(-1.28), Y(2.56));
      cc.quadraticCurveTo(X(-1.24), Y(2.06), X(-0.94), Y(2.02));
      cc.lineTo(X(0.94), Y(2.02));
      cc.quadraticCurveTo(X(1.24), Y(2.06), X(1.28), Y(2.56));
      cc.closePath();
    }, dark);
    // 앞유리 (2분할) + 행선 LED
    P.glass(-0.86, 2.64, 0.86, 3.32, 0.10, { frame: 0.04, panes: 2, top: '#1c2b3d', frameColor: '#0a0d11' });
    P.led(cfg.dest, { y: 3.44, w: 0.80, h: 0.14 });
    // 슬림 LED 전조등 (마스크 하단 양 모서리)
    for (const sd of [-1, 1]) P.ledBar(sd * 0.90, 2.10, 0.30, 0.055, { color: '#f2f6fa' });
    // 작은 적색 표시등 (하단 양쪽)
    for (const sd of [-1, 1]) P.marker(sd * 1.06, 0.94, 0.040, '#b81c22', '#ff3a2c');
    // 커플러 해치 — 레드 판넬에 납작한 이음선 (은은하게)
    P.hatch(-0.22, 0.95, 0.22, 1.25, 0.06, { fill: '#c9232c', seam: 'rgba(92,20,24,0.35)', inner: null, split: true, hinge: false, shade: false });
    // 로고·번호
    P.text('itx 새마을', 0, 1.78, 0.135, '#ffffff', 800);
    P.text(cfg.number, 0, 1.58, 0.105, '#ffffff', 700);
  },
  'itx-cheongchun'(P) {
    const { cfg, X, Y, sx } = P;
    const green = '#4fbf3f', dark = '#101418';
    P.bg();
    P.frontBase(1.34, []);
    // 하부 은색 범퍼 + 어두운 리ップ
    P.rect(-1.6, 0.45, 1.6, 1.46, '#7f858b');
    P.rect(-1.6, 0.45, 1.6, 0.80, '#5b6168');
    // 흰 앞면 판넬
    P.shape((cc) => rrPath(cc, X(1.34), Y(P.roofY + 0.01), 2.68 * sx, (Y(1.46) - Y(P.roofY + 0.01)), 0.42 * sx), '#e8eaec');
    // 초록 스우시 (마스크 바깥 나뭇잎 패널) — 양옆
    for (const sd of [1, -1]) {
      P.shape((cc) => {
        cc.moveTo(X(sd * 1.40), Y(P.roofY + 0.01));
        cc.lineTo(X(sd * 1.40), Y(1.62));
        cc.quadraticCurveTo(X(sd * 1.34), Y(1.42), X(sd * 1.20), Y(1.46));
        cc.quadraticCurveTo(X(sd * 1.06), Y(1.52), X(sd * 1.06), Y(2.10));
        cc.lineTo(X(sd * 1.06), Y(P.roofY + 0.01));
        cc.closePath();
      }, green);
    }
    // 검은 마스크 (상단 + 앞유리 + 양옆 램프 포드)
    P.rr(-1.12, P.roofY - 0.20, 1.12, 3.60, 0.30, dark);
    P.rect(-1.12, 2.34, 1.12, 3.60, dark);
    P.rr(-1.10, 2.18, 1.10, 3.62, 0.30, dark);
    P.rr(0.84, 1.52, 1.14, 2.60, 0.18, dark); P.rr(-1.14, 1.52, -0.84, 2.60, 0.18, dark);
    // 앞유리 + 행선 LED
    P.glass(-0.84, 2.46, 0.84, 3.20, 0.11, { frame: 0.02, panes: 2, top: '#2c4055', frameColor: '#0a0d11' });
    P.led(cfg.dest, { y: 3.36, w: 0.86, h: 0.15 });
    // 조명 클러스터 (램프 포드 안)
    (cfg.front.lamps || []).forEach((l) => P.lamp(l));
    // 로고·번호
    P.text('itx', 0.26, 2.02, 0.22, '#3fae36', 900);
    P.text('청춘', -0.22, 2.02, 0.20, '#2b5fb8', 800);
    P.text(cfg.number, 0, 1.76, 0.125, '#3a4550', 700);
    // 연결기 수납구 — 평평한 은색 커버 + 어두운 개구부 + 커플러
    P.hatch(-0.46, 0.88, 0.46, 1.40, 0.08, { fill: '#9aa0a5', seam: 'rgba(40,46,54,0.8)', split: false, hinge: true });
    P.rr(-0.20, 0.96, 0.20, 1.26, 0.05, '#15191d');
    P.marker(0, 1.10, 0.075, '#41474e', null);
    P.marker(-0.28, 1.02, 0.035, '#2f353c', null); P.marker(0.28, 1.02, 0.035, '#2f353c', null);
  },
  'itx-maeum'(P) {
    const { cfg, X, Y } = P;
    const red = '#c9212b', grey = '#3c4045';
    P.bg();
    P.frontBase(1.34, []);
    P.rect(-1.34, 0.50, 1.34, 2.10, red);                 // 레드 어깨·범퍼
    // 다크그레이 중앙 마스크 — 지붕·앞유리·노즈 중앙 기둥까지 한 덩어리
    P.shape((cc) => {
      cc.moveTo(X(1.28), Y(P.y1));
      cc.lineTo(X(-1.28), Y(P.y1));
      cc.lineTo(X(-1.26), Y(2.74));
      cc.quadraticCurveTo(X(-1.22), Y(2.28), X(-0.90), Y(2.24));
      cc.lineTo(X(-0.66), Y(2.22));
      cc.bezierCurveTo(X(-0.62), Y(1.70), X(-0.60), Y(1.30), X(-0.66), Y(0.88));
      cc.lineTo(X(-0.66), Y(0.72));
      cc.lineTo(X(0.66), Y(0.72));
      cc.lineTo(X(0.66), Y(0.88));
      cc.bezierCurveTo(X(0.60), Y(1.30), X(0.62), Y(1.70), X(0.66), Y(2.22));
      cc.lineTo(X(0.90), Y(2.24));
      cc.quadraticCurveTo(X(1.22), Y(2.28), X(1.26), Y(2.74));
      cc.closePath();
    }, grey);
    // 하부 리ップ
    P.rect(-1.34, 0.50, 1.34, 0.72, '#2f3236');
    // 앞유리 + 행선 LED
    P.rr(-0.90, 2.50, 0.90, 3.32, 0.16, '#0e1116');
    P.glass(-0.86, 2.55, 0.86, 3.26, 0.13, { frame: 0, panes: 2, top: '#22364c' });
    P.led(cfg.dest, { y: 3.42, w: 0.74, h: 0.12 });
    // 슬림 경사 LED 전조등 (레드 어깨 안쪽, 마스크 경계)
    for (const sd of [-1, 1]) P.ledBar(sd * 0.96, 2.22, 0.30, 0.06, { color: '#f2f6fa' });
    // 로고·번호 (중앙 회색 기둥)
    P.text('itx 마음', 0, 1.94, 0.14, '#e6e9ec', 800);
    P.text(cfg.number, 0, 1.70, 0.105, '#cfd4d9', 700);
    // 커플러 해치
    P.hatch(-0.36, 0.86, 0.36, 1.38, 0.10, { fill: '#43474d', seam: 'rgba(14,16,20,0.9)', split: true, hinge: true, shade: false });
  },
};
FRONT_STYLES['seoul-cho'] = FRONT_STYLES.chojeohang;

export function makeFrontTexture(cfg, spec) {
  cfg._spec = spec;
  const P = makeFrontPainter(cfg);
  const painter = FRONT_STYLES[cfg.front.style] || FRONT_STYLES.chojeohang;
  painter(P);
  delete cfg._spec;
  return {
    cv: P.baseCv, cvGlass: P.glassCv, cvEmit: P.emitCv, cvHead: P.headCv,
    box: { zb: P.zb, y0: P.y0, y1: P.y1 }, meta: P.meta, W: P.W, H: P.H,
  };
}

/* =========================================================
   운전실 계기판
   ========================================================= */
export function makeInstrumentTexture(cfg) {
  const W = 1024, H = 320;
  if (!INSTRUMENT_CV) INSTRUMENT_CV = document.createElement('canvas');
  if (INSTRUMENT_CV.width !== W || INSTRUMENT_CV.height !== H) { INSTRUMENT_CV.width = W; INSTRUMENT_CV.height = H; }
  const cv = INSTRUMENT_CV;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, W, H);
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
  const W = 512, H = 128;
  if (!INTERIOR_CV) INTERIOR_CV = document.createElement('canvas');
  if (INTERIOR_CV.width !== W || INTERIOR_CV.height !== H) { INTERIOR_CV.width = W; INTERIOR_CV.height = H; }
  const cv = INTERIOR_CV;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, W, H);
  const w = W, h = H;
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

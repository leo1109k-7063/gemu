/* =========================================================
   gemu 철도 3D 쇼케이스 — 캔버스 텍스처 공장
   · 열차 측면(창문·출입문 개구부·로고)  · 출입문 잎
   · 전면부(전면 유리·마스크·행선 LED·전조등 하우징)  · 운전실 계기판
   · 승강장 역명판·점자블록·자갈도상·하늘·광고판·건물
   ========================================================= */
import { getDoorCenters, getLiveryBands, colorAt } from './data.js?v=20261223trains6';
import { getKit } from './front3d.js?v=20261223trains5';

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
export function resetTexturePools() { _sideSlot = 0; _doorSlot = 0; _ledSlot = 0; }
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
  if(spec.nose!=='none'&&(spec.carType==='loco'||cfg.cat==='highspeed')){
    const x1=sideEnd-.10,x0=x1-1.02;
    return [{x0,x1,y0:2.36,y1:3.05,cab:true}];
  }
  const drawRow = (y0m, y1m, perMeter = 2.5, minGap = 1.6) => {
    for (const [g0, g1] of gaps) {
      const gw = g1 - g0;
      if (gw < minGap) continue;
      const n = Math.max(1, Math.round(gw / perMeter));
      const slot = gw / n;
      for (let i = 0; i < n; i++) {
        const cx = g0 + slot * (i + 0.5);
        const ww = Math.max(0.52,slot-(cfg.cat==='line1'?.42:.29));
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
      drawRow(win.y0,win.y1,win.style==='metro'?(/^k1000|^s1000-cho/.test(cfg.id)?1.72:2.35):1.72,1.25);
    }
  } else if (win.style === 'double') {
    drawRow(win.doubleLower[0], win.doubleLower[1], 2.5, 1.5);
    drawRow(win.doubleUpper[0], win.doubleUpper[1], 2.5, 1.5);
  }
  if(spec.nose!=='none'&&cfg.cat==='line1'){
    const x1=sideEnd-.08,x0=x1-.65;
    if(!doorCenters.some(d=>Math.abs(d-(x0+x1)/2)<dw/2+.4))rects.push({x0,x1,y0:2.28,y1:3.08,cab:true});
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

  // Stainless body seams on early commuters; later aluminium stock stays smooth.
  if(/^k1000|^s1000-cho|^k3110-flat/.test(cfg.id)){
    for(const y of [1.13,1.22,1.31,2.96,3.05]){
      c.fillStyle='rgba(24,30,36,.18)';c.fillRect(X(-spec.len/2+.14),Y(y),X(sideEnd)-X(-spec.len/2+.14),Math.max(1,M*.012));
      c.fillStyle='rgba(255,255,255,.23)';c.fillRect(X(-spec.len/2+.14),Y(y)+1,X(sideEnd)-X(-spec.len/2+.14),1);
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
   전면부 '순수 도색' 캔버스 — 평면 정투영(z,y) 좌표계 (v5)
   · 2D 캔버스는 오직 도색(바탕색·띠·마스크·스우시·로고·번호·글자·판넬 이음선)만 담당한다.
   · 가짜 입체 연출(그라디언트 전조등·베젤·그릴·그림자 해치·유리 반사·관통문 테두리)은
     전부 제거하고, 실제 형상은 front3d.js 의 Mesh/Extrude/Lathe 부품이 만든다.
   · X(z) = (zb − z)·sx  → 정면(+X)에서 볼 때 +z 가 화면 왼쪽, 글자가 바르게 읽힌다.
   ========================================================= */
function makeFrontPainter(cfg) {
  const w = cfg.body.w, roofY = cfg.body.cy + cfg.body.h, floorY = cfg.body.cy - cfg.body.h;
  const zb = w * 1.14, y0 = 0.52, y1 = roofY + 0.30;
  const W = 1024, H = Math.max(64, Math.round(W * (y1 - y0) / (zb * 2)));
  const cv = poolCanvas(FRONT_POOL, 0, W, H);
  const c = cv.getContext('2d');
  c.clearRect(0, 0, W, H);
  const sx = W / (zb * 2), sy = H / (y1 - y0);
  const X = (z) => (zb - z) * sx;
  const Y = (y) => (y1 - y) * sy;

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

  const P = { cfg, c, baseCv: cv, X, Y, sx, sy, W, H, zb, y0, y1, w, roofY, floorY };
  P.liv = () => getLiveryBands(cfg, { double: false });
  P.circle = circle;
  P.rect = (z0, a, z1, b, fill) => fillR(c, z0, a, z1, b, fill);
  P.rr = (z0, a, z1, b, r, fill) => { rrp(c, z0, a, z1, b, r); if (fill) { c.fillStyle = fill; c.fill(); } };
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
  P.frontBase = (zface, bandIdx = [0]) => {
    const liv = P.liv();
    fillR(c, -zface, floorY, zface, roofY - 0.02, liv.base);
    bandIdx.forEach((i) => { const b = liv.bands[i]; if (b) fillR(c, -zface, b.y0, zface, b.y1, b.c); });
  };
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
  /* 판넬 이음선 (도장 선 — 단차·그림자 아님) */
  P.seamH = (y, z0, z1, wm = 0.020, color = 'rgba(44,50,58,0.5)', alpha = 1) => {
    c.globalAlpha = alpha; c.fillStyle = color;
    c.fillRect(Math.min(X(z0), X(z1)), Y(y) - Math.max(1, (wm * sy) / 2), Math.abs(X(z1) - X(z0)), Math.max(1.5, wm * sy));
    c.globalAlpha = 1;
  };
  /* 해치/커버 도장면 — 평면 색칠 + 경계 도장선만. (실제 단차·간극·경첩·볼트는 3D 부품이 담당) */
  P.paintPanel = (z0, y0b, z1, y1b, r, fill, stroke = 'rgba(52,58,66,0.9)', lw = 0.016) => {
    if (fill) { rrp(c, z0, y0b, z1, y1b, r); c.fillStyle = fill; c.fill(); }
    if (stroke) {
      c.strokeStyle = stroke; c.lineWidth = Math.max(2, lw * sx);
      rrp(c, z0 + 0.004, y0b + 0.004, z1 - 0.004, y1b - 0.004, Math.max(0.008, r - 0.004)); c.stroke();
    }
  };
  return P;
}

/* ------------------------ 전면 도색 17종 (v5 — 순수 도색만) ------------------------ */
const FRONT_STYLES = {
  /* ===== 1호선 평면 전면 ===== */
  chojeohang(P) {
    const { cfg } = P;
    P.bg();
    P.frontBase(1.26, [0, 1]);                       // 상아색 + 직선 청색 하단 띠 + 은색 몰딩
    const liv = P.liv();
    const top = liv.bands[liv.bands.length - 1];
    if (top) P.cornerBand(top.y0, top.y1, top.c, 1.10, 1.5);   // 상단 띠는 앞면 모서리에서 숄더로만
    // 가로 은색 몰딩 라인 + 판넬 이음선
    P.hline(2.36, -1.22, 1.22, 0.045, '#b9bdb6', 0.95);
    P.seamH(2.18, -1.24, 1.24, 0.016, 'rgba(84,84,74,0.35)');
    P.seamH(1.66, -1.24, 1.24, 0.016, 'rgba(84,84,74,0.35)');
    // 편성번호 + KORAIL 레터링
    P.rr(-0.27, 1.14, 0.27, 1.40, 0.03, '#171b20');
    P.text(cfg.number, 0, 1.27, 0.165, '#f2f2f2', 700);
    P.text('KORAIL', 0.80, 1.27, 0.090, 'rgba(232,238,246,0.82)', 800, 1, 0.012);
  },
  'seoul-cho'(P) { FRONT_STYLES.chojeohang(P); },

  jungjeohang(P) {
    const { cfg } = P;
    P.bg();
    P.frontBase(1.26, [0]);
    P.cornerBand(2.80, 3.12, '#c8202a', 1.10, 1.5);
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
    // 각진 LED 전면 마스크: 위가 넓고 아래로 좁아지는 사다리꼴
    P.poly([[-1.06, 2.26], [1.06, 2.26], [0.97, 3.26], [-0.97, 3.26]], '#0d1116');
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
    // 하부 스커트 + 번호·로고
    P.rect(-1.3, 0.80, 1.3, 1.00, '#22272d');
    P.rr(-0.30, 1.14, 0.30, 1.40, 0.03, '#151a20');
    P.text(cfg.number, 0, 1.27, 0.145, '#eef3f8', 700);
    P.text('KORAIL', -0.86, 1.28, 0.085, 'rgba(236,242,248,0.9)', 800, 1, 0.012);
  },

  /* ===== 1호선 둥근 전면 (동글이·서울) ===== */
  donggeuli(P) {
    const { cfg } = P;
    P.bg();
    P.frontBase(1.26, [0]);
    P.cornerBand(2.80, 3.12, '#c8202a', 1.08, 1.5);
    P.rr(-1.08, 2.24, 1.08, 3.52, 0.30, '#0e1116');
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
    P.seamH(1.96, -1.0, 1.0, 0.016, 'rgba(40,46,54,0.28)');
    P.rr(-0.30, 1.20, 0.30, 1.44, 0.03, '#171b20');
    P.text(cfg.number, 0, 1.32, 0.15, '#f2f2f2', 700);
    P.text('SEOUL METRO', 0.74, 1.38, 0.072, cfg.sideTextColor || '#1a3f8f', 800, 0.95, 0.01);
  },

  /* ===== 311000 뱀눈이 — 아치 도색 + 검은 마스크 ===== */
  baemnuni(P) {
    const { cfg, X, Y } = P;
    P.bg();
    P.frontBase(1.30, []);
    const blue = '#1e4fa3', red = '#cf2b45';
    P.arch(1.20, 1.92, 2.56, 0.25, blue, 2.6, P.roofY - 0.02);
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
    P.text('KORAIL', 0, 1.46, 0.16, '#1f54a0', 800, 1, 0.012);
    P.text(cfg.number, 0, 1.29, 0.135, '#1f54a0', 800);
  },

  /* ===== 311000 주둥이 — 파란 프레임 + 검은 마스크 ===== */
  judungi(P) {
    const { cfg } = P;
    P.bg();
    P.frontBase(1.42, []);                       // 은회색 바탕
    P.rr(-1.26, 0.94, 1.26, P.roofY - 0.02, 0.30, '#1b5fd0');   // 파란 전면 프레임
    P.rr(-1.07, 1.14, 1.07, 3.28, 0.22, P.liv().base);
    P.rr(-1.00, 2.12, 1.00, 3.30, 0.18, '#0e1116');             // 검은 마스크
    P.rect(-1.04, 2.02, 1.04, 2.075, '#c8202a');                 // 마스크 아래 빨간 라인
    P.text('KORAIL', 0, 1.49, 0.115, '#16367a', 900, 1, 0.012);
    P.rr(-0.36, 1.24, 0.36, 1.42, 0.025, '#161b21');
    P.text(cfg.number, 0, 1.33, 0.12, '#ffffff', 700);
  },

  /* ===== 고속철 ===== */
  ktx1(P) {
    const { cfg } = P;
    const blue = '#3d5dc0';
    P.bg();
    P.rect(-1.5, 0.5, 1.5, 0.86, '#3f454c');
    P.arch(1.26, 2.50, 2.96, 0.40, blue, 1.9);
    P.arch(1.26, 0.99, 1.16, 0.075, blue, 1.9);
    P.rr(-0.86, 2.86, 0.86, 3.50, 0.12, '#0c1015');     // 앞유리 둘레 검은 마스크 도장
    P.rr(-1.32, 2.72, -1.10, 3.30, 0.07, '#111821');    // 운전실 측면창 둘레(3D 유리가 위에 얹힘)
    P.rr(1.10, 2.72, 1.32, 3.30, 0.07, '#111821');
    // 커플러 해치 도장면 (단차·간극·경첩·볼트는 3D 부품)
    P.paintPanel(-0.56, 0.88, 0.56, 1.84, 0.30, '#c7ccd1', 'rgba(56,62,70,0.85)', 0.016);
    P.text('KTX', 0, 1.65, 0.17, '#2f4fb5', 800, 1, 0.03);
    P.text(cfg.number, 0, 1.44, 0.115, '#3d434b', 700);
    P.seamH(2.62, -1.16, 1.16, 0.016, 'rgba(90,96,104,0.30)');
  },

  sancheon(P) {
    const { cfg, X, Y, sx } = P;
    const blue = '#2a55b0', cyan = '#27a9c8', lip = '#7c838a';
    P.bg();
    P.rect(-1.6, 0.45, 1.6, 1.04, lip);
    // 파랑 헬멧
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
    // V 내부 도트 매트릭스 (도장 무늬)
    P.c.save(); P.c.beginPath(); vPath(P.c, 0.92, 1.62, 3.22); P.c.clip();
    for (let yy = 1.72; yy < 3.16; yy += 0.075) {
      for (let zz = -0.92; zz < 0.93; zz += 0.075) {
        P.c.beginPath(); P.c.arc(X(zz + ((Math.round(yy / 0.075) % 2) ? 0.037 : 0)), Y(yy), 0.012 * sx, 0, Math.PI * 2);
        P.c.fillStyle = 'rgba(70,120,150,0.22)'; P.c.fill();
      }
    }
    P.c.restore();
    // 회색 노즈 팁 판넬
    P.shape((cc) => {
      cc.moveTo(X(0.44), Y(1.40));
      cc.lineTo(X(-0.44), Y(1.40));
      cc.bezierCurveTo(X(-0.42), Y(1.05), X(-0.34), Y(0.86), X(-0.26), Y(0.80));
      cc.lineTo(X(0.26), Y(0.80));
      cc.bezierCurveTo(X(0.34), Y(0.86), X(0.42), Y(1.05), X(0.44), Y(1.40));
      cc.closePath();
    }, '#8f979e');
    // 커플러 해치 도장면 (3D 분리 쉘·간극·경첩·볼트가 위에 올라간다)
    P.paintPanel(-0.29, 0.86, 0.29, 1.34, 0.10, '#969ea5', 'rgba(48,54,62,0.92)', 0.020);
    // 검은 앞유리 둘레 도장
    P.rr(-0.90, 2.38, 0.90, 3.34, 0.16, '#0c1015');
    // 경적 그릴 (도장 점 무늬)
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
    P.rect(-1.6, 0.45, 1.6, 1.04, '#7c838a');
    P.shape((cc) => {
      cc.moveTo(X(1.40), Y(P.y1));
      cc.lineTo(X(-1.40), Y(P.y1));
      cc.lineTo(X(-1.40), Y(1.86));
      cc.bezierCurveTo(X(-1.34), Y(2.34), X(-0.84), Y(2.42), X(-0.44), Y(2.42));
      cc.lineTo(X(0.44), Y(2.42));
      cc.bezierCurveTo(X(0.84), Y(2.42), X(1.34), Y(2.34), X(1.40), Y(1.86));
      cc.closePath();
    }, wine);
    P.arch(1.26, 1.78, 2.00, 0.055, wine, 2.0);
    P.rr(-0.90, 2.42, 0.90, 3.34, 0.16, '#0c1015');
    P.text('SRT', 0, 1.96, 0.26, wine, 900, 1, 0.035);
    P.shape((cc) => {
      cc.moveTo(X(0.44), Y(1.36));
      cc.lineTo(X(-0.44), Y(1.36));
      cc.bezierCurveTo(X(-0.42), Y(1.02), X(-0.34), Y(0.84), X(-0.26), Y(0.78));
      cc.lineTo(X(0.26), Y(0.78));
      cc.bezierCurveTo(X(0.34), Y(0.84), X(0.42), Y(1.02), X(0.44), Y(1.36));
      cc.closePath();
    }, '#e6e0d2');
    P.paintPanel(-0.29, 0.86, 0.29, 1.32, 0.10, '#e9e4d8', 'rgba(96,86,80,0.8)', 0.020);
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
    P.rect(-1.34, 0.50, 1.34, 2.06, red);
    P.rect(-1.34, 0.50, 1.34, 0.84, '#33373c');
    // 다크 마스크 — 지붕부터 앞유리·등 아래까지
    P.shape((cc) => {
      cc.moveTo(X(1.30), Y(P.y1));
      cc.lineTo(X(-1.30), Y(P.y1));
      cc.lineTo(X(-1.28), Y(2.56));
      cc.quadraticCurveTo(X(-1.24), Y(2.06), X(-0.94), Y(2.02));
      cc.lineTo(X(0.94), Y(2.02));
      cc.quadraticCurveTo(X(1.24), Y(2.06), X(1.28), Y(2.56));
      cc.closePath();
    }, dark);
    // 커플러 해치 도장면
    P.paintPanel(-0.22, 0.95, 0.22, 1.25, 0.06, '#c9232c', 'rgba(92,20,24,0.5)', 0.014);
    P.text('itx 새마을', 0, 1.78, 0.135, '#ffffff', 800);
    P.text(cfg.number, 0, 1.58, 0.105, '#ffffff', 700);
  },
  'itx-cheongchun'(P) {
    const { cfg, X, Y } = P;
    const green = '#4fbf3f', dark = '#101418';
    P.bg();
    P.frontBase(1.34, []);
    P.rect(-1.6, 0.45, 1.6, 1.46, '#7f858b');
    P.rect(-1.6, 0.45, 1.6, 0.80, '#5b6168');
    // 흰 앞면 판넬
    P.shape((cc) => rrPath(cc, X(1.34), Y(P.roofY + 0.01), 2.68 * P.sx, (Y(1.46) - Y(P.roofY + 0.01)), 0.42 * P.sx), '#e8eaec');
    // 초록 스우시 (양옆)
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
    P.text('itx', 0.26, 2.02, 0.22, '#3fae36', 900);
    P.text('청춘', -0.22, 2.02, 0.20, '#2b5fb8', 800);
    P.text(cfg.number, 0, 1.76, 0.125, '#3a4550', 700);
  },
  'itx-maeum'(P) {
    const { cfg, X, Y } = P;
    const red = '#c9212b', grey = '#3c4045';
    P.bg();
    P.frontBase(1.34, []);
    P.rect(-1.34, 0.50, 1.34, 2.10, red);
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
    P.rect(-1.34, 0.50, 1.34, 0.72, '#2f3236');
    // 커플러 해치 도장면
    P.paintPanel(-0.36, 0.86, 0.36, 1.38, 0.10, '#43474d', 'rgba(14,16,20,0.65)', 0.016);
    P.text('itx 마음', 0, 1.94, 0.14, '#e6e9ec', 800);
    P.text(cfg.number, 0, 1.70, 0.105, '#cfd4d9', 700);
  },
};
FRONT_STYLES['seoul-cho'] = FRONT_STYLES.chojeohang;

export function makeFrontTexture(cfg, spec) {
  const P = makeFrontPainter(cfg);
  const painter = FRONT_STYLES[cfg.front.style] || FRONT_STYLES.chojeohang;
  painter(P);
  return { cv: P.baseCv, box: { zb: P.zb, y0: P.y0, y1: P.y1 }, W: P.W, H: P.H };
}

/* 행선 표시창(행선 LED / 롤지) 캔버스 — 표시 내용(글자)만 그린다 */
const LED_POOL = [];
let _ledSlot = 0;
export function makeFrontLedTexture(cfg) {
  const kit = getKit(cfg.front.style);
  const mode = (kit.led && kit.led.mode) || 'led';
  const W = 512, H = 96;
  const cv = poolCanvas(LED_POOL, _ledSlot++, W, H);
  const c = cv.getContext('2d');
  c.clearRect(0, 0, W, H);
  const text = String(cfg.dest || '');
  if (mode === 'roll') {
    c.fillStyle = '#eee9db'; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#23282e'; c.lineWidth = 6; c.strokeRect(3, 3, W - 6, H - 6);
    c.fillStyle = '#15171a';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    let px = 64;
    c.font = `800 ${px}px ${KFONT}`;
    while (c.measureText(text).width > W * 0.82 && px > 20) { px -= 4; c.font = `800 ${px}px ${KFONT}`; }
    c.fillText(text, W / 2, H / 2 + 3);
  } else {
    c.fillStyle = '#08090b'; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(60,66,74,0.9)'; c.lineWidth = 4; c.strokeRect(2, 2, W - 4, H - 4);
    c.fillStyle = '#ffb020';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    let px = 62;
    c.font = `800 ${px}px ${KFONT}`;
    c.shadowColor = '#ffb020'; c.shadowBlur = 10;
    while (c.measureText(text).width > W * 0.84 && px > 20) { px -= 4; c.font = `800 ${px}px ${KFONT}`; }
    c.fillText(text, W / 2, H / 2 + 3);
    c.shadowBlur = 0;
  }
  return cv;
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

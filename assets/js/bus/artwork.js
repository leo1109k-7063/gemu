import * as T from '../landing/vendor/three.module.min.js';

/* ==========================================================================
   실물 사진 기반 전면부 페인팅 · 곡면 패널 (2026-12-23 v3)
   · 전면을 '정면에서 본 2D(x,y) 캔버스'로 그려 곡면 캡 UV(직교 투영)에 그대로 매핑
   · 캔버스 좌표는 미터 단위(x:-hw..hw, y:yb..yt) → 사진 비율 그대로
   ========================================================================== */
const KFONT='"Noto Sans KR","Noto Sans CJK KR",system-ui,sans-serif';
const hex=n=>'#'+n.toString(16).padStart(6,'0');

function makePainter(hw, yb, yt, W = 1024){
  const H = Math.round(W * (yt - yb) / (2 * hw));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const a = c.getContext('2d');
  const ce = document.createElement('canvas'); ce.width = W; ce.height = H;
  const em = ce.getContext('2d');
  em.fillStyle = '#000'; em.fillRect(0, 0, W, H);
  const M = W / (2 * hw);
  const X = x => (x + hw) * M, Y = y => (yt - y) * M, S = m => m * M;
  const rr = (ctx, x0, x1, y0, y1, fill, r = 0, stroke = null, lw = 0) => {
    ctx.beginPath(); ctx.roundRect(X(x0), Y(y1), S(x1 - x0), S(y1 - y0), Math.max(0, S(r)));
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = S(lw); ctx.stroke(); }
  };
  const rect = (x0, x1, y0, y1, fill, r = 0, stroke = null, lw = 0) => rr(a, x0, x1, y0, y1, fill, r, stroke, lw);
  const erect = (x0, x1, y0, y1, col = '#ffffff', r = 0, blur = 14) => {
    em.save(); em.fillStyle = col; em.shadowColor = col; em.shadowBlur = blur;
    em.beginPath(); em.roundRect(X(x0), Y(y1), S(x1 - x0), S(y1 - y0), Math.max(0, S(r))); em.fill(); em.restore();
  };
  const ell = (cx, cy, rx, ry, fill, stroke = null, lw = 0, ctx = a) => {
    ctx.beginPath(); ctx.ellipse(X(cx), Y(cy), S(rx), S(ry), 0, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = S(lw); ctx.stroke(); }
  };
  const eell = (cx, cy, rx, ry, col = '#ffffff', blur = 12) => {
    em.save(); em.fillStyle = col; em.shadowColor = col; em.shadowBlur = blur;
    em.beginPath(); em.ellipse(X(cx), Y(cy), S(rx), S(ry), 0, 0, Math.PI * 2); em.fill(); em.restore();
  };
  const poly = (pts, fill, stroke = null, lw = 0, ctx = a) => {
    ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = S(lw); ctx.stroke(); }
  };
  const epoly = (pts, col = '#ffffff', blur = 12) => {
    em.save(); em.fillStyle = col; em.shadowColor = col; em.shadowBlur = blur;
    em.beginPath(); pts.forEach(([x, y], i) => i ? em.lineTo(X(x), Y(y)) : em.moveTo(X(x), Y(y))); em.closePath(); em.fill(); em.restore();
  };
  const vgrad = (y0, y1, c0, c1) => { const g = a.createLinearGradient(0, Y(y1), 0, Y(y0)); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; };
  const hgrad = (x0, x1, c0, c1) => { const g = a.createLinearGradient(X(x0), 0, X(x1), 0); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; };
  const line = (x0, y0, x1, y1, col, lw) => { a.beginPath(); a.moveTo(X(x0), Y(y0)); a.lineTo(X(x1), Y(y1)); a.strokeStyle = col; a.lineWidth = S(lw); a.stroke(); };
  const text = (str, x, y, size, col, { weight = 900, align = 'center', italic = false, spacing = 0, ctx = a, maxW = null } = {}) => {
    ctx.save(); ctx.fillStyle = col; ctx.font = `${italic ? 'italic ' : ''}${weight} ${S(size)}px ${KFONT}`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (spacing) { try { ctx.letterSpacing = S(spacing) + 'px'; } catch (e) { } }
    if (maxW) ctx.fillText(str, X(x), Y(y), S(maxW)); else ctx.fillText(str, X(x), Y(y));
    ctx.restore();
  };
  return { c, ce, a, em, W, H, M, X, Y, S, rect, erect, ell, eell, poly, epoly, vgrad, hgrad, line, text, rr };
}

/* 곡면 전면 캡 지오메트리: x→[−hw,hw], 종단 y는 하부 차체·루프 단면의 실루엣을 그대로 따라간다 */
export function frontCapGeo({ hw, yb, yt, yBot, yTop, zAt, nx = 64, ny = 56, hole = null }){
  const pos = [], uv = [], idx = [];
  const inside = (x, y) => {
    if (!hole) return false;
    const dx = Math.abs(x - hole.cx) - (hole.hw - hole.shrink), dy = Math.abs(y - hole.cy) - (hole.hh - hole.shrink);
    if (dx <= 0 && dy <= 0) return true;
    if (dx > 0 && dy > 0) return false;
    const qx = Math.max(dx, 0.0001), qy = Math.max(dy, 0.0001); const d = Math.hypot(Math.max(0, Math.abs(x - hole.cx) - (hole.hw - hole.r)), Math.max(0, Math.abs(y - hole.cy) - (hole.hh - hole.r)));
    return d <= hole.r - hole.shrink;
  };
  const P = (i, j) => {
    const x = -hw + 2 * hw * i / nx, lo = yBot(x), hi = yTop(x), y = lo + (hi - lo) * j / ny;
    return [x, y, zAt(x, y)];
  };
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const [x, y, z] = P(i, j); pos.push(x, y, z); uv.push((x + hw) / (2 * hw), (y - yb) / (yt - yb));
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = -hw + 2 * hw * (i + .5) / nx, lo = yBot(x), hi = yTop(x), y = lo + (hi - lo) * (j + .5) / ny;
    if (inside(x, y)) continue;
    const q = j * (nx + 1) + i, b = q + 1, c = q + nx + 1, d = c + 1; idx.push(q, b, c, b, d, c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/* 곡면 위 임의 사각 패치 (램프·행선판·와이퍼 등) — uv 0..1 */
export function capPatch({ x0, x1, y0, y1, zAt, nx = 12, ny = 6, lift = 0 }){
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const fx = i / nx, fy = j / ny, x = x0 + (x1 - x0) * fx, y = y0 + (y1 - y0) * fy;
    pos.push(x, y, zAt(x, y) + lift); uv.push(fx, fy);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i, b = q + 1, c = q + nx + 1, d = c + 1; idx.push(q, b, c, b, d, c); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
/* 둥근 사각 유리(앞유리) — 테두리가 둥근 사각형인 곡면 패치 */
export function roundedGlassGeo({ cx, cy, hw, hh, r, zAt, lift = -0.008, nu = 26, nv = 22 }){
  const pos = [], uv = [], idx = [];
  const pt = (u, v) => {
    let x = u * hw, y = v * hh;
    const ix = Math.abs(x) - (hw - r), iy = Math.abs(y) - (hh - r);
    if (ix > 0 && iy > 0) { const d = Math.hypot(ix, iy); if (d > r) { const k = r / d; x = Math.sign(x) * ((hw - r) + ix * k); y = Math.sign(y) * ((hh - r) + iy * k); } }
    return [cx + x, cy + y];
  };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const [x, y] = pt(i / nu * 2 - 1, j / nv * 2 - 1);
    pos.push(x, y, zAt(x, y) + lift); uv.push(i / nu, j / nv);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i, b = q + 1, c = q + nu + 1, d = c + 1; idx.push(q, b, c, b, d, c); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

/* ==========================================================================
   버스 4종 전면부 사양 (실물 사진 비율)
   ========================================================================== */
export function busFrontSpec(bt){
  const hw = bt.width / 2, H = bt.height, bottom = bt.id === 'express' ? .40 : bt.id === 'mini' ? .34 : .30;
  const FY = bt.floor, winY = FY + Math.min(1.72, (H - FY) * .60), winH = Math.min(.95, (H - FY) * .30);
  const sill = winY - winH / 2, wtop = winY + winH / 2;
  const S = { hw, H, bottom, sill, wtop, pB: bt.id === 'express' ? 8.0 : bt.id === 'mini' ? 8.0 : bt.id === 'low' ? 10.0 : 9.0 };
  if (bt.id === 'low') Object.assign(S, { dC: .24, lean: .10, planP: 3.4, pRoof: 4.0,
    hole: { cx: 0, hw: 1.07, cy: 2.30, hh: .72, r: .17, shrink: .022 },
    glassTint: 0x0f1a22, glassOp: .30, visor: 'black', dest: { x0: -.82, x1: .82, y0: 2.74, y1: 2.98, behind: true } });
  else if (bt.id === 'mid') Object.assign(S, { dC: .20, lean: .07, planP: 3.6, pRoof: 4.0,
    hole: { cx: 0, hw: 1.05, cy: 2.125, hh: .485, r: .13, shrink: .022 },
    glassTint: 0x101b24, glassOp: .30, visor: 'roof', dest: { x0: -.88, x1: .88, y0: 2.64, y1: 2.97, behind: false } });
  else if (bt.id === 'mini') Object.assign(S, { dC: .26, lean: .11, planP: 3.0, pRoof: 3.6,
    hole: { cx: 0, hw: .97, cy: 2.04, hh: .50, r: .18, shrink: .022 },
    glassTint: 0x101b24, glassOp: .28, visor: 'roof', dest: { x0: -.62, x1: .62, y0: 2.58, y1: 2.80, behind: false } });
  else Object.assign(S, { dC: .22, lean: .20, planP: 3.8, pRoof: 4.0,
    hole: { cx: 0, hw: 1.13, cy: 2.41, hh: .61, r: .16, shrink: .022 },
    glassTint: 0x0c141b, glassOp: .38, visor: 'black', dest: { x0: -.74, x1: .74, y0: 2.80, y1: 3.00, behind: true } });
  return S;
}

/* 3D 엠블럼·램프 위치(미터) — 차종별 실차 배치 */
export const BUS_FRONT_KEY = {
  low:     { emblem: { y: 1.465, rx: .080, ry: .060 }, plate: { y: .50 }, drl: { x0: .42, x1: 1.02, y: 1.45, h: .030 }, lamp: { x: .86, y: .80, r: .105 } },
  mid:     { emblem: { y: 1.315, rx: .105, ry: .078 }, plate: { y: .505 }, lamp: { x: .84, y: 1.14 } },
  mini:    { emblem: { y: 1.31, rx: .115, ry: .088 }, plate: { y: .50 }, lamp: { x: .78, y: 1.13 } },
  express: { emblem: { y: 1.10, rx: .090, ry: .070 }, plate: { y: .60 }, lamp: { x: .90, y: 1.14 } },
};

export function busFrontArt(bt, route){
  const S = busFrontSpec(bt), { hw, H, bottom } = S;
  const p = makePainter(hw, bottom, H, 1024);
  const { a, em, rect, erect, ell, eell, poly, epoly, vgrad, hgrad, text, line, rr } = p;
  const type = bt.id;
  const bodyC = type === 'express' ? 0x242c40 : route.color;
  const bodyHex = hex(bodyC);
  const lighten = (hexv, k) => { const n = parseInt(hexv.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; const f = v => Math.min(255, Math.round(v + (255 - v) * k)); return `rgb(${f(r)},${f(g)},${f(b)})`; };
  const darken = (hexv, k) => { const n = parseInt(hexv.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; const f = v => Math.round(v * (1 - k)); return `rgb(${f(r)},${f(g)},${f(b)})`; };

  /* ---- 공통: 차체 도색 베이스 ---- */
  a.fillStyle = vgrad(bottom, H, lighten(bodyHex, .10), darken(bodyHex, .10)); a.fillRect(0, 0, p.W, p.H);
  // 상단 하늘 반사 하이라이트
  let g0 = a.createLinearGradient(0, p.Y(H), 0, p.Y(bottom)); g0.addColorStop(0, 'rgba(255,255,255,.16)'); g0.addColorStop(.35, 'rgba(255,255,255,.03)'); g0.addColorStop(.75, 'rgba(0,0,0,.02)'); g0.addColorStop(1, 'rgba(0,0,0,.22)');
  a.fillStyle = g0; a.fillRect(0, 0, p.W, p.H);

  const glossGrad = (y0, y1) => { const g = a.createLinearGradient(0, p.Y(y1), 0, p.Y(y0)); g.addColorStop(0, '#1a2027'); g.addColorStop(.18, '#0a0d12'); g.addColorStop(.62, '#05070a'); g.addColorStop(1, '#11161c'); return g; };
  const gasket = (h) => { a.beginPath(); a.roundRect(p.X(-h.hw), p.Y(h.cy + h.hh), p.S(2 * h.hw), p.S(2 * h.hh), p.S(h.r)); a.strokeStyle = '#04060a'; a.lineWidth = p.S(.075); a.stroke(); a.strokeStyle = 'rgba(255,255,255,.10)'; a.lineWidth = p.S(.012); a.stroke(); };

  if (type === 'low'){
    /* 현대 일렉시티 — 블랙 하이그로시 헬멧 + 얇은 LED DRL 스트립 + 하단 코너 프로젝터 램프 */
    // 하단 립
    rect(-hw, hw, bottom, .395, '#0a0e12', .02);
    rect(-hw, hw, .395, .415, 'rgba(190,200,208,.35)');
    // 하단 중앙 인테이크
    rect(-.42, .42, .425, .535, '#0a0e12', .035);
    for (let i = 0; i < 2; i++) rect(-.38, .38, .452 + i * .035, .462 + i * .035, 'rgba(120,134,146,.45)', .004);
    // 헤드램프 클러스터 (하단 코너) — 검은 하우징 + 프로젝터 + 앰버 지시등
    for (const s of [-1, 1]){
      const lx0 = s > 0 ? .68 : -1.16, lx1 = s > 0 ? 1.16 : -.68;
      rr(a, lx0, lx1, .52, 1.00, glossGrad(.52, 1.00), .13, 'rgba(120,140,160,.35)', .012);
      // 프로젝터
      ell(s * .88, .82, .098, .098, '#0d141b', '#9fb6c8', .012);
      ell(s * .88, .82, .078, .078, hgrad(s * .88 - .078, s * .88 + .078, '#dfeefb', '#ffffff'));
      ell(s * .88, .82, .080, .080, null, 'rgba(255,255,255,.75)', .010);
      eell(s * .88, .82, .076, .076, '#fff6e0', 16);
      // 앰버 방향지시등
      ell(s * .86, .615, .062, .050, '#f0a01c', '#7a4c08', .012);
      ell(s * .86, .615, .045, .035, '#ffd66e');
      eell(s * .86, .615, .045, .035, '#ffab22', 10);
      // LED 스트립(작은 점)
      for (let i = 0; i < 5; i++){ const px = s * (.70 + i * .10); ell(px, .985, .011, .009, 'rgba(230,240,248,.75)'); }
    }
    // 얇은 블랙 벨트 스트립(전폭)
    a.beginPath(); a.roundRect(p.X(-hw + .02), p.Y(1.56), p.S(2 * hw - .04), p.S(.185), p.S(.07)); a.fillStyle = glossGrad(1.36, 1.56); a.fill();
    rect(-hw + .04, hw - .04, 1.527, 1.545, 'rgba(255,255,255,.14)');
    // DRL — 좌우 슬림 화이트 바 + 점선 확장
    for (const s of [-1, 1]){
      const x0 = s > 0 ? .42 : -1.02, x1 = s > 0 ? 1.02 : -.42;
      rect(x0, x1, 1.447, 1.480, '#f4fbff', .016);
      erect(x0, x1, 1.447, 1.480, '#e8f6ff', .016, 16);
      for (let i = 0; i < 6; i++){ const px = s * (1.06 - i * .035); ell(px, 1.464, .012, .011, '#eef8ff'); eell(px, 1.464, .010, .009, '#dff2ff', 6); }
    }
    // ELEC CITY 레터링(엠블럼 왼쪽)
    text('ELEC CITY', -.30, 1.512, .085, '#c9d4dc', { weight: 800, italic: true, spacing: .012 });
    // 블랙 마스크 (앞유리 둘레 + 루프 앞 헬멧)
    a.beginPath(); a.roundRect(p.X(-hw + .015), p.Y(H), p.S(2 * hw - .03), p.S(H - 1.50), p.S(.20)); a.fillStyle = glossGrad(1.50, H); a.fill();
    // 마스크 하늘 반사
    let mg = a.createLinearGradient(0, p.Y(H), 0, p.Y(1.8)); mg.addColorStop(0, 'rgba(120,150,180,.20)'); mg.addColorStop(.35, 'rgba(255,255,255,.05)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
    a.fillStyle = mg; a.beginPath(); a.roundRect(p.X(-hw + .015), p.Y(H), p.S(2 * hw - .03), p.S(H - 1.50), p.S(.20)); a.fill();
    // 유리 둘레 고무 몰딩
    gasket(S.hole);
    // 상단 코너 앰버 마커
    for (const s of [-1, 1]){ rect(s * 1.06 - .07, s * 1.06 + .07, 2.99, 3.035, '#ffb02a', .018); erect(s * 1.06 - .07, s * 1.06 + .07, 2.99, 3.035, '#ff9a18', .018, 10); }
    // 엠블럼
    ell(0, 1.465, .082, .062, '#0c1218', '#c8d2da', .016);
    ell(0, 1.465, .050, .036, null, '#aeb9c2', .010);
  }
  else if (type === 'mid'){
    /* 현대 뉴 슈퍼 에어로시티 — 크롬 윙 가니쉬 + 각진 클리어 램프 + 다크 그레이 범퍼 */
    // 다크 그레이 범퍼 (하단)
    a.beginPath(); a.roundRect(p.X(-hw), p.Y(.74), p.S(2 * hw), p.S(.74 - bottom), p.S(.06)); a.fillStyle = vgrad(bottom, .74, '#3a4148', '#22272d'); a.fill();
    rect(-hw, hw, bottom, .385, '#0d1115', .03);
    rect(-hw + .02, hw - .02, .735, .752, 'rgba(210,218,224,.30)');
    // 범퍼 중앙 번호판 자리
    rect(-.28, .28, .43, .60, '#e9ebe6', .03);
    text('서울74사 5511', 0, .515, .085, '#1a1e22', { weight: 800, maxW: .5 });
    // 하단 슬롯 인테이크
    rect(-.54, .54, .335, .405, '#0c1014', .03);
    // 안개등
    for (const s of [-1, 1]){ rect(s * .84 - .085, s * .84 + .085, .55, .63, '#e9f1f6', .035, '#1a2026', .012); erect(s * .84 - .06, s * .84 + .06, .565, .615, '#fff2d0', .025, 8); }
    // 헤드램프 (코너까지 올라가는 세로 사다리꼴 클리어 램프)
    for (const s of [-1, 1]){
      const P = [[s * .585, .86], [s * .61, 1.20], [s * .90, 1.46], [s * 1.14, 1.40], [s * 1.17, .98], [s * .96, .84]];
      poly(P, vgrad(.84, 1.46, '#f4f9fc', '#a9c0d1'), '#5c6f7e', .018);
      // 리플렉터 2구
      ell(s * .80, 1.10, .105, .115, '#dbe8f2', '#8aa1b2', .012);
      ell(s * .80, 1.10, .062, .068, '#ffffff'); ell(s * .80, 1.10, .032, .034, '#b9c9d4');
      ell(s * .985, 1.20, .085, .100, '#dbe8f2', '#8aa1b2', .012);
      ell(s * .985, 1.20, .050, .058, '#ffffff'); ell(s * .985, 1.20, .025, .028, '#b9c9d4');
      // 앰버 방향지시등(바깥 상단)
      poly([[s * .92, 1.44], [s * 1.13, 1.40], [s * 1.145, 1.24], [s * 1.02, 1.27]], '#f2a51e', '#9a6408', .012);
      epoly([[s * .78, 1.03], [s * .82, 1.17], [s * .79, 1.17], [s * .75, 1.03]], '#fff4d6', 10);
      eell(s * .80, 1.10, .045, .05, '#fff6e0', 12); eell(s * .985, 1.20, .038, .044, '#fff6e0', 12);
      epoly([[s * .92, 1.44], [s * 1.13, 1.40], [s * 1.145, 1.24], [s * 1.02, 1.27]], '#ffab22', 8);
    }
    // 크롬 윙 가니쉬 + 엠블럼
    poly([[-.64, 1.30], [-.28, 1.345], [.28, 1.345], [.64, 1.30], [.64, 1.365], [.28, 1.40], [-.28, 1.40], [-.64, 1.365]], vgrad(1.30, 1.40, '#f2f6f9', '#9aa7b2'), '#58646e', .010);
    rect(-.60, .60, 1.343, 1.352, 'rgba(255,255,255,.65)', .004);
    ell(0, 1.33, .108, .080, '#0b1016', '#cfd8df', .018);
    ell(0, 1.33, .068, .048, null, '#aab6bf', .010);
    // 앞유리 고무 몰딩
    gasket(S.hole);
    // 상단 헤더 행선판 하우징(검정)
    rect(-.96, .96, 2.61, 3.00, '#080b0f', .08, '#2a323a', .014);
    // 상단 마커
    for (const s of [-1, 1]){ rect(s * 1.02 - .075, s * 1.02 + .075, 2.66, 2.70, '#ffb02a', .015); erect(s * 1.02 - .075, s * 1.02 + .075, 2.66, 2.70, '#ff9a18', .015, 8); }
  }
  else if (type === 'mini'){
    /* 현대 카운티 — 짧은 노즈, 큰 둥근 앞유리, 가로 그릴 바 + 대형 램프 */
    // 하단 립
    rect(-hw, hw, bottom, .40, '#0d1115', .03);
    // 범퍼 하단 중앙 번호판
    rect(-.27, .27, .415, .585, '#e9ebe6', .03);
    text('서울74사 3021', 0, .50, .082, '#1a1e22', { weight: 800, maxW: .48 });
    // 안개등
    for (const s of [-1, 1]){ rect(s * .70 - .075, s * .70 + .075, .44, .52, '#e9f1f6', .03, '#1a2026', .012); erect(s * .70 - .05, s * .70 + .05, .455, .505, '#fff2d0', .02, 8); }
    // 노즈 패널 하이라이트
    let ng = a.createLinearGradient(0, p.Y(1.5), 0, p.Y(.45)); ng.addColorStop(0, 'rgba(255,255,255,.20)'); ng.addColorStop(.35, 'rgba(255,255,255,.05)'); ng.addColorStop(1, 'rgba(0,0,0,.10)');
    a.fillStyle = ng; a.beginPath(); a.roundRect(p.X(-hw + .03), p.Y(1.50), p.S(2 * hw - .06), p.S(1.05), p.S(.14)); a.fill();
    // 가로 그릴 바 (블랙 슬림 + 크롬 라인)
    rect(-.56, .56, .975, 1.115, '#0c1116', .035);
    rect(-.52, .52, 1.052, 1.082, vgrad(1.052, 1.082, '#f4f7f9', '#9aa6b0'), .010);
    for (let i = 0; i < 3; i++){ rect(-.48 + i * .34, -.44 + i * .34, 1.03, 1.06, '#d8443c', .008); }
    // 대형 헤드램프 (좌우 코너)
    for (const s of [-1, 1]){
      const x0 = s > 0 ? .58 : -1.00, x1 = s > 0 ? 1.00 : -.58;
      rr(a, x0, x1, .915, 1.325, vgrad(.915, 1.325, '#f6fafc', '#b2c6d4'), .075, '#5f7280', .018);
      ell(s * .75, 1.10, .088, .105, '#dce9f3', '#8aa1b2', .012);
      ell(s * .75, 1.10, .058, .070, '#ffffff'); ell(s * .75, 1.10, .028, .034, '#b9c9d4');
      ell(s * .92, 1.16, .060, .085, '#dce9f3', '#8aa1b2', .012); ell(s * .92, 1.16, .034, .050, '#ffffff');
      // 앰버 코너
      poly([[s * .90, 1.315], [s * .995, 1.31], [s * 1.0, 1.02], [s * .93, 1.02]], '#f2a51e', '#9a6408', .012);
      eell(s * .75, 1.10, .045, .055, '#fff6e0', 12); eell(s * .92, 1.16, .03, .042, '#fff6e0', 10);
      epoly([[s * .90, 1.315], [s * .995, 1.31], [s * 1.0, 1.02], [s * .93, 1.02]], '#ffab22', 8);
    }
    // 엠블럼 (그릴 위 큰 타원)
    ell(0, 1.31, .122, .094, '#0b1016', '#cfd8df', .020);
    ell(0, 1.31, .078, .058, null, '#aab6bf', .012);
    // 마을버스 초록·노랑 공식 도색 — 앞유리 아래 옐로 밴드
    rect(-hw, hw, 1.425, 1.487, '#f2c230', .012);
    rect(-hw, hw, 1.487, 1.500, 'rgba(255,255,255,.55)');
    // 앞유리 몰딩 (둥근 사각)
    gasket(S.hole);
    // 상단 마커
    for (const s of [-1, 1]){ rect(s * .86 - .065, s * .86 + .065, 2.60, 2.635, '#ffb02a', .014); erect(s * .86 - .065, s * .86 + .065, 2.60, 2.635, '#ff9a18', .014, 7); }
  }
  else {
    /* 현대 유니버스 — 검은 마스크(UNIVERSE 레터링) + 블랙 그릴 + 세로형 램프 */
    rect(-hw, hw, bottom, .465, '#07090d', .02);
    rect(-hw, hw, .455, .475, 'rgba(196,204,212,.35)');
    // 하단 인테이크
    rect(-.54, .54, .475, .565, '#0a0d11', .03);
    // 범퍼 번호판
    rect(-.28, .28, .555, .72, '#e9ebe6', .03);
    text('서울74사 9001', 0, .638, .085, '#1a1e22', { weight: 800, maxW: .5 });
    // 그릴 (검은 가로 슬랫 + 크롬 테두리)
    poly([[-.60, .86], [.60, .86], [.66, 1.30], [-.66, 1.30]], '#0a0d11', '#cfd7dd', .022);
    for (let i = 0; i < 3; i++){ const yy = .93 + i * .115; rect(-.585 + i * .015, .585 - i * .015, yy, yy + .028, vgrad(yy, yy + .028, '#5a636c', '#242a30'), .008); }
    rect(-.62, .62, 1.268, 1.285, 'rgba(255,255,255,.5)', .006);
    // 그릴 위 엠블럼
    ell(0, 1.10, .092, .072, '#0b1016', '#cfd8df', .018);
    ell(0, 1.10, .058, .044, null, '#aab6bf', .010);
    // 헤드램프 (그릴 좌우 세로 스위프 클리어)
    for (const s of [-1, 1]){
      const P = [[s * .69, .87], [s * .70, 1.24], [s * .92, 1.47], [s * 1.18, 1.43], [s * 1.20, 1.00], [s * 1.02, .84]];
      poly(P, vgrad(.84, 1.47, '#f4f9fc', '#a9c0d1'), '#5c6f7e', .018);
      ell(s * .88, 1.09, .098, .108, '#dbe8f2', '#8aa1b2', .012);
      ell(s * .88, 1.09, .058, .064, '#ffffff'); ell(s * .88, 1.09, .030, .032, '#b9c9d4');
      ell(s * 1.05, 1.20, .080, .095, '#dbe8f2', '#8aa1b2', .012);
      ell(s * 1.05, 1.20, .048, .056, '#ffffff'); ell(s * 1.05, 1.20, .024, .026, '#b9c9d4');
      poly([[s * .95, 1.46], [s * 1.17, 1.43], [s * 1.185, 1.28], [s * 1.05, 1.32]], '#f2a51e', '#9a6408', .012);
      eell(s * .88, 1.09, .045, .050, '#fff6e0', 12); eell(s * 1.05, 1.20, .036, .042, '#fff6e0', 12);
      epoly([[s * .95, 1.46], [s * 1.17, 1.43], [s * 1.185, 1.28], [s * 1.05, 1.32]], '#ffab22', 8);
    }
    // 안개등 (범퍼 좌우)
    for (const s of [-1, 1]){ rect(s * .76 - .10, s * .76 + .10, .50, .565, '#e9f1f6', .025, '#1a2026', .012); erect(s * .76 - .07, s * .76 + .07, .512, .552, '#fff2d0', .02, 8); }
    // 차체색 범퍼 상단 라인(크롬)
    rect(-hw + .03, hw - .03, 1.44, 1.472, 'rgba(214,222,228,.65)', .008);
    // 블랙 마스크 (앞유리 둘레 + 루프 스포일러까지)
    a.beginPath(); a.roundRect(p.X(-hw + .015), p.Y(H), p.S(2 * hw - .03), p.S(H - 1.50), p.S(.18)); a.fillStyle = glossGrad(1.50, H); a.fill();
    let mg = a.createLinearGradient(0, p.Y(H), 0, p.Y(1.9)); mg.addColorStop(0, 'rgba(110,140,175,.22)'); mg.addColorStop(.35, 'rgba(255,255,255,.05)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
    a.fillStyle = mg; a.beginPath(); a.roundRect(p.X(-hw + .015), p.Y(H), p.S(2 * hw - .03), p.S(H - 1.50), p.S(.18)); a.fill();
    // UNIVERSE 레터링
    text('UNIVERSE', 0, 3.22, .21, '#e8eef2', { weight: 800, italic: true, spacing: .055 });
    gasket(S.hole);
    // 상단 코너 앰버 마커
    for (const s of [-1, 1]){ rect(s * 1.04 - .085, s * 1.04 + .085, 3.33, 3.375, '#ffb02a', .018); erect(s * 1.04 - .085, s * 1.04 + .085, 3.33, 3.375, '#ff9a18', .018, 10); }
    // 하단 블랙 마스크 경계선
    rect(-hw + .03, hw - .03, 1.492, 1.506, 'rgba(0,0,0,.55)');
  }

  const map = new T.CanvasTexture(p.c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  const emi = new T.CanvasTexture(p.ce); emi.colorSpace = T.SRGBColorSpace; emi.anisotropy = 8;
  return { map, emi };
}

/* ==========================================================================
   NPC 승용차 전면부 페인팅 — 캔버스 정면(x,y) 투영. carSpec은 traffic.js MODELS에서 파생
   ========================================================================== */
export function carFrontArt(kind, colorHex, dims){
  const { hw, yBot, yTop, L, style } = dims;
  const Hm = yTop - yBot;
  const p = makePainter(hw, yBot, yTop, 512);
  const { a, rect, erect, ell, eell, poly, epoly, vgrad, hgrad, text } = p;
  const Y = t => yBot + t * Hm;
  const lighten = (k) => { const r = (colorHex >> 16) & 255, g = (colorHex >> 8) & 255, b = colorHex & 255; const f = v => Math.min(255, Math.round(v + (255 - v) * k)); return `rgb(${f(r)},${f(g)},${f(b)})`; };
  const darken = (k) => { const r = (colorHex >> 16) & 255, g = (colorHex >> 8) & 255, b = colorHex & 255; const f = v => Math.round(v * (1 - k)); return `rgb(${f(r)},${f(g)},${f(b)})`; };
  a.fillStyle = vgrad(yBot, yTop, lighten(.14), darken(.10)); a.fillRect(0, 0, p.W, p.H);
  const cladded = style === 'suv' || style === 'carnival' || style === 'truck';
  // 범퍼 하단 밴드
  rect(-hw, hw, yBot, Y(cladded ? .13 : .085), cladded ? '#22262b' : vgrad(yBot, Y(.09), darken(.32), darken(.18)), .015);
  // 번호판
  rect(-.235, .235, Y(.13), Y(.31), '#e9ebe6', .02, '#3a4046', .006);
  text(kind === 'taxi' ? '서울74사 5192' : style === 'van' ? '서울74사 4827' : style === 'suv' ? '서울74사 7315' : style === 'grandeur' ? '서울74사 2001' : '서울74사 3388', 0, Y(.215), Hm * .085, '#1a1e22', { weight: 800, maxW: .42 });

  const lamp = (s, x0, x1, y0, y1, sweep = 0) => {
    const P = [[s * x0, y0], [s * x1, y0 + sweep], [s * x1, y1 + sweep], [s * x0, y1 - sweep * .35]];
    poly(P, vgrad(y0, y1 + sweep, '#fbfdff', '#b6cbd9'), '#6a7d8c', .008);
    ell(s * (x0 + (x1 - x0) * .40), (y0 + y1) / 2 + sweep * .5, (x1 - x0) * .22, (y1 - y0) * .32, '#e6f1f8', '#8ea3b3', .006);
    ell(s * (x0 + (x1 - x0) * .74), (y0 + y1) / 2 + sweep * .65, (x1 - x0) * .14, (y1 - y0) * .26, '#f8fdff');
    epoly(P, '#fff4d8', 6);
  };
  const emblemAt = (cy, rx, ry) => { ell(0, cy, rx, ry, '#0c1117', '#c9d2d9', .007); ell(0, cy, rx * .62, ry * .60, null, '#aeb8c0', .004); };
  const fog = (s, x) => { rect(s * x - .05, s * x + .05, Y(.16), Y(.27), '#eaf2f7', .015, '#1a2026', .006); erect(s * x - .035, s * x + .035, Y(.18), Y(.25), '#fff2d4', .01, 6); };

  if (style === 'sonata' || style === 'taxi'){
    // 쏘나타 DN8 — 넓은 블랙 그릴 + 날렵한 램프
    rect(-.50, .50, Y(.36), Y(.82), '#0b0e12', .035);
    for (let i = 0; i < 3; i++) rect(-.45, .45, Y(.44 + i * .12), Y(.49 + i * .12), 'rgba(150,162,172,.55)', .005);
    lamp(1, .46, .87, Y(.56), Y(.84), Hm * .10); lamp(-1, .46, .87, Y(.56), Y(.84), Hm * .10);
    rect(-.54, .54, Y(.84), Y(.90), 'rgba(10,14,18,.88)', .008);
    rect(-.42, .42, Y(.30), Y(.38), '#0c1014', .02);
    fog(1, .72); fog(-1, .72);
    emblemAt(Y(.95), .055, Hm * .085);
  } else if (style === 'grandeur'){
    // 그랜저 GN7 — 대형 파라메트릭 그릴 + 세로 크롬 슬랫
    poly([[-.54, Y(.34)], [.54, Y(.34)], [.59, Y(.92)], [-.59, Y(.92)]], '#0a0e12', '#c6d0d8', .010);
    for (let i = 0; i < 8; i++){ const xx = -.49 + i * .14; rect(xx - .014, xx + .014, Y(.38), Y(.88), vgrad(Y(.38), Y(.88), '#c9d3db', '#6e7a84'), .005); }
    lamp(1, .55, .88, Y(.60), Y(.86), Hm * .08); lamp(-1, .55, .88, Y(.60), Y(.86), Hm * .08);
    rect(-.46, .46, Y(.28), Y(.37), '#0c1014', .02);
    fog(1, .74); fog(-1, .74);
    emblemAt(Y(.70), .058, Hm * .095);
  } else if (style === 'suv'){
    // 쏘렌토/싼타페 — 큰 그릴 + T자 램프 + 스키드 플레이트
    rect(-.53, .53, Y(.34), Y(.88), '#0b0e12', .04);
    for (let i = 0; i < 4; i++) rect(-.48, .48, Y(.42 + i * .11), Y(.47 + i * .11), 'rgba(150,162,172,.5)', .005);
    lamp(1, .48, .88, Y(.62), Y(.88), Hm * .07); lamp(-1, .48, .88, Y(.62), Y(.88), Hm * .07);
    rect(-.44, .44, Y(.30), Y(.38), '#0c1014', .02);
    rect(-.40, .40, Y(.02), Y(.10), '#b9c1c8', .02);
    fog(1, .75); fog(-1, .75);
    emblemAt(Y(.60), .06, Hm * .07);
  } else if (style === 'carnival'){
    // 카니발 — 대형 크롬 그릴 + 슬림 램프
    rect(-.56, .56, Y(.34), Y(.88), '#0b0e12', .035);
    for (let i = 0; i < 5; i++) rect(-.52, .52, Y(.40 + i * .095), Y(.445 + i * .095), vgrad(Y(.40 + i * .095), Y(.445 + i * .095), '#dfe6ec', '#8c98a2'), .004);
    lamp(1, .55, .89, Y(.66), Y(.88), Hm * .07); lamp(-1, .55, .89, Y(.66), Y(.88), Hm * .07);
    rect(-.44, .44, Y(.29), Y(.38), '#0c1014', .02);
    fog(1, .76); fog(-1, .76);
    emblemAt(Y(.62), .058, Hm * .066);
  } else if (style === 'van'){
    // 스타리아 — 전폭 얇은 LED 띠 + 대형 다크 그릴
    rect(-.88, .88, Y(.80), Y(.90), '#0a0e12', .02);
    for (let i = 0; i < 9; i++){ const xx = -.80 + i * .20; ell(xx, Y(.85), .034, Hm * .028, '#e9f5ff'); eell(xx, Y(.85), .028, Hm * .022, '#dff2ff', 6); }
    rect(-.60, .60, Y(.30), Y(.66), '#0b0e12', .05);
    for (let i = 0; i < 4; i++) rect(-.55, .55, Y(.36 + i * .075), Y(.40 + i * .075), 'rgba(150,162,172,.45)', .005);
    lamp(1, .64, .89, Y(.46), Y(.70), Hm * .05); lamp(-1, .64, .89, Y(.46), Y(.70), Hm * .05);
    rect(-.46, .46, Y(.26), Y(.34), '#0c1014', .02);
    fog(1, .74); fog(-1, .74);
    emblemAt(Y(.50), .055, Hm * .05);
  } else { // truck 포터 II
    rect(-.52, .52, Y(.44), Y(.80), '#0b0e12', .025);
    for (let i = 0; i < 2; i++) rect(-.47, .47, Y(.52 + i * .12), Y(.58 + i * .12), 'rgba(150,162,172,.5)', .005);
    lamp(1, .52, .86, Y(.46), Y(.76), Hm * .05); lamp(-1, .52, .86, Y(.46), Y(.76), Hm * .05);
    rect(-.82, .82, yBot, Y(.10), '#8d959c', .015);
    emblemAt(Y(.88), .055, Hm * .06);
    for (const s of [-1, 1]){ ell(s * .72, Y(.05), .05, Hm * .035, '#eef5fa'); eell(s * .72, Y(.05), .036, Hm * .025, '#fff2cc', 6); }
  }
  const map = new T.CanvasTexture(p.c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const emi = new T.CanvasTexture(p.ce); emi.colorSpace = T.SRGBColorSpace; emi.anisotropy = 4;
  return { map, emi };
}

/* 유리 앞면 전용 하늘 반사 오버레이 (밖에서만 보임 — 실내에서는 뒷면 컬링) */
let _reflCache = new Map();
export function glassReflectionTex(tint = 0x8fb4d0, strength = 1){
  const key = tint + '|' + strength; if (_reflCache.has(key)) return _reflCache.get(key);
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const a = c.getContext('2d');
  const g = a.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, 'rgba(204,228,244,' + Math.min(1, .86 * strength) + ')');
  g.addColorStop(.20, 'rgba(150,188,215,' + Math.min(1, .58 * strength) + ')');
  g.addColorStop(.52, 'rgba(48,70,90,' + Math.min(1, .42 * strength) + ')');
  g.addColorStop(1, 'rgba(16,28,40,' + Math.min(1, .60 * strength) + ')');
  a.fillStyle = g; a.fillRect(0, 0, 512, 512);
  // 사선 하늘 반사 스트릭
  a.save(); a.globalCompositeOperation = 'lighter';
  for (const [x0, w, al] of [[40, 120, .28], [200, 70, .20], [330, 150, .16]]) {
    const lg = a.createLinearGradient(x0, 0, x0 + w, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, 'rgba(235,245,255,' + al + ')'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    a.fillStyle = lg; a.beginPath(); a.moveTo(x0 + 90, 0); a.lineTo(x0 + 90 + w, 0); a.lineTo(x0 + w - 60, 512); a.lineTo(x0 - 60, 512); a.closePath(); a.fill();
  }
  a.restore();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  _reflCache.set(key, t); return t;
}

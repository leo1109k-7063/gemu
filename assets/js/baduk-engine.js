// =========================================================
// 바둑(Go) 규칙 · 형세 · 계가 · 승률 · AI 엔진 (2026-12-28)
//  - 브라우저(ES module)와 Node 단위 테스트에서 그대로 사용
//  - 룰 5종: 한국(korean) · 일본(japanese) · 중국(chinese) · 응씨(ing) · 학생(student)
//  - AI 10단계: 1~3단계는 플레이어 흑 고정 + 접바둑(미리 깔린 흑돌), AI(백) 선수
// =========================================================

export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

export const RULE_IDS = ['korean', 'japanese', 'chinese', 'ing', 'student'];

export const RULES = {
  korean: {
    id: 'korean',
    name: '한국',
    short: '한국 룰',
    scoring: 'territory',
    komi: 6.5,
    suicide: false,
    tie: 'none',
    desc: '집 계산(영토+따낸 상대 돌). 덤 6.5집 · 자살수 금지 · 패(Ko) 금지.'
  },
  japanese: {
    id: 'japanese',
    name: '일본',
    short: '일본 룰',
    scoring: 'territory',
    komi: 6.5,
    suicide: false,
    tie: 'none',
    desc: '집 계산(영토+사석). 종국 시 사석 합의·제거 후 계가하는 일본식 계가 · 덤 6.5집 · 자살수·패 금지.'
  },
  chinese: {
    id: 'chinese',
    name: '중국',
    short: '중국 룰',
    scoring: 'area',
    komi: 7.5,
    suicide: false,
    tie: 'none',
    desc: '면적(수) 계산(살아있는 돌+집). 덤 7.5집 · 자살수 금지 · 동형 반복(Ko) 금지.'
  },
  ing: {
    id: 'ing',
    name: '응씨',
    short: '응씨 룰',
    scoring: 'area',
    komi: 8,
    suicide: true,
    tie: 'black',
    desc: '면적(수) 계산(돌+집). 덤 8점 · 동점이면 흑 승(응씨 룰) · 자살수 허용 · 패(Ko) 금지.'
  },
  student: {
    id: 'student',
    name: '학생',
    short: '학생 룰',
    scoring: 'territory',
    komi: 0,
    suicide: false,
    tie: 'white',
    desc: '집 계산 · 덤 0집(덤 없음). 동점(무승부)이면 백 승리 · 자살수·패 금지.'
  }
};

export function getRule(ruleId) {
  return RULES[ruleId] || RULES.korean;
}

export function pointUnit(ruleId) {
  return getRule(ruleId).id === 'ing' ? '점' : '집';
}

export function komiText(ruleId) {
  const r = getRule(ruleId);
  return `${r.komi}${r.id === 'ing' ? '점' : '집'}`;
}

export function ruleBadge(ruleId) {
  const r = getRule(ruleId);
  const tie = r.tie === 'white' ? ' · 동점 시 백 승' : r.tie === 'black' ? ' · 동점 시 흑 승' : '';
  return `${r.name} 룰 · ${r.scoring === 'area' ? '면적' : '집'} 계산 · 덤 ${komiText(r.id)}${tie}${r.suicide ? ' · 자살수 허용' : ''}`;
}

/* ---------- 판 크기 · 화점(星) · 좌표 ---------- */

export const BOARD_SIZES = [9, 13, 19];

export function starPoints(size) {
  const pts = [];
  if (size === 9) {
    const c = [2, 6];
    for (const r of c) for (const col of c) pts.push([r, col]);
    pts.push([4, 4]);
  } else if (size === 13) {
    const c = [3, 6, 9];
    for (const r of c) for (const col of c) pts.push([r, col]);
  } else if (size === 19) {
    const c = [3, 9, 15];
    for (const r of c) for (const col of c) pts.push([r, col]);
  }
  return pts;
}

// 접바둑(1~3단계) 화점 순서 — 앞에서부터 필요한 개수만 흑돌로 깔는다
const HANDICAP_ORDER = {
  9: [[2, 2], [6, 6], [2, 6], [6, 2]],
  13: [[3, 3], [9, 9], [3, 9], [9, 3], [6, 6], [3, 6], [9, 6], [6, 3], [6, 9]],
  19: [[3, 3], [15, 15], [3, 15], [15, 3], [3, 9], [15, 9], [9, 3], [9, 15], [9, 9]]
};

export const HANDICAP_COUNTS = {
  1: { 9: 4, 13: 6, 19: 9 },
  2: { 9: 3, 13: 4, 19: 6 },
  3: { 9: 2, 13: 3, 19: 4 }
};

export function isHandicapLevel(level) {
  const lv = Number(level);
  return lv >= 1 && lv <= 3;
}

export function fixedPlayerColor(level) {
  return isHandicapLevel(level) ? BLACK : null;
}

export function handicapCount(level, size) {
  const lv = Number(level);
  return HANDICAP_COUNTS[lv]?.[Number(size)] || 0;
}

export function handicapIndices(level, size) {
  const n = Number(size);
  const count = handicapCount(level, n);
  if (!count || !HANDICAP_ORDER[n]) return [];
  return HANDICAP_ORDER[n].slice(0, count).map(([r, c]) => r * n + c);
}

const COL_LETTERS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ'; // 바둑 좌표는 I 를 건너뛴다

export function indexToCoord(size, index) {
  if (index < 0) return '패스';
  const r = Math.floor(index / size), c = index % size;
  return `${COL_LETTERS[c] || '?'}${size - r}`;
}

/* ---------- AI 10단계 ---------- */

export const AI_LEVELS = [
  { level: 1, name: '1단계 입문', tag: '접바둑 · 흑 고정', rand: 1.45, evalMix: 0.22, tactical: 0.25, topK: 8, depth: 1, replyWidth: 0, replyCands: 0, followWidth: 0, candLimit: 30, timeMs: 180 },
  { level: 2, name: '2단계 초급', tag: '접바둑 · 흑 고정', rand: 1.15, evalMix: 0.36, tactical: 0.4, topK: 10, depth: 1, replyWidth: 0, replyCands: 0, followWidth: 0, candLimit: 38, timeMs: 220 },
  { level: 3, name: '3단계 중급', tag: '접바둑 · 흑 고정', rand: 0.85, evalMix: 0.52, tactical: 0.58, topK: 12, depth: 1, replyWidth: 0, replyCands: 0, followWidth: 0, candLimit: 46, timeMs: 260 },
  { level: 4, name: '4단계', tag: '호선 · 약간 쉬움', rand: 0.85, evalMix: 0.62, tactical: 0.62, topK: 12, depth: 1, replyWidth: 0, replyCands: 0, followWidth: 0, candLimit: 50, timeMs: 300 },
  { level: 5, name: '5단계', tag: '호선 · 보통', rand: 0.64, evalMix: 0.76, tactical: 0.82, topK: 14, depth: 1, replyWidth: 0, replyCands: 0, followWidth: 0, candLimit: 60, timeMs: 360 },
  { level: 6, name: '6단계', tag: '호선 · 2수 탐색', rand: 0.26, evalMix: 0.94, tactical: 0.98, topK: 16, depth: 2, replyWidth: 3, replyCands: 20, followWidth: 0, candLimit: 76, timeMs: 520 },
  { level: 7, name: '7단계', tag: '호선 · 2수 탐색', rand: 0.18, evalMix: 0.95, tactical: 1.0, topK: 16, depth: 2, replyWidth: 3, replyCands: 22, followWidth: 0, candLimit: 84, timeMs: 620 },
  { level: 8, name: '8단계', tag: '호선 · 3수 탐색', rand: 0.1, evalMix: 0.98, tactical: 1.0, topK: 18, depth: 3, replyWidth: 3, replyCands: 22, followWidth: 2, candLimit: 94, timeMs: 820 },
  { level: 9, name: '9단계', tag: '호선 · 3수 탐색', rand: 0.04, evalMix: 1.0, tactical: 1.0, topK: 20, depth: 3, replyWidth: 4, replyCands: 24, followWidth: 3, candLimit: 106, timeMs: 1050 },
  { level: 10, name: '10단계 고수', tag: '호선 · 최대 탐색', rand: 0, evalMix: 1.0, tactical: 1.0, topK: 22, depth: 3, replyWidth: 4, replyCands: 26, followWidth: 3, candLimit: 122, timeMs: 1350 }
];

export function aiLevelInfo(level) {
  const lv = Math.min(10, Math.max(1, Math.round(Number(level) || 1)));
  return AI_LEVELS[lv - 1];
}

/* ---------- 내부 캐시 ---------- */

const NB_CACHE = new Map();
function nbTable(size) {
  let t = NB_CACHE.get(size);
  if (t) return t;
  t = new Array(size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const a = [];
      if (r > 0) a.push((r - 1) * size + c);
      if (r < size - 1) a.push((r + 1) * size + c);
      if (c > 0) a.push(r * size + c - 1);
      if (c < size - 1) a.push(r * size + c + 1);
      t[r * size + c] = a;
    }
  }
  NB_CACHE.set(size, t);
  return t;
}

export function neighborsOf(size, pos) {
  return nbTable(size)[pos] || [];
}

const KERNEL_CACHE = new Map();
function sigmaFor(size) {
  return size === 9 ? 1.15 : size === 13 ? 1.2 : 1.25;
}
function influenceKernel(size) {
  let k = KERNEL_CACHE.get(size);
  if (k) return k;
  const sigma = sigmaFor(size);
  const R = Math.ceil(sigma * 2.6);
  const w = [];
  for (let dr = -R; dr <= R; dr++) {
    for (let dc = -R; dc <= R; dc++) {
      const d2 = dr * dr + dc * dc;
      if (d2 <= R * R) w.push({ dr, dc, weight: Math.exp(-d2 / (2 * sigma * sigma)) });
    }
  }
  k = { R, w };
  KERNEL_CACHE.set(size, k);
  return k;
}

function applyKernel(arr, size, pos, sign) {
  const { w } = influenceKernel(size);
  const r = Math.floor(pos / size), c = pos % size;
  for (let i = 0; i < w.length; i++) {
    const o = w[i];
    const rr = r + o.dr, cc = c + o.dc;
    if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
    arr[rr * size + cc] += sign * o.weight;
  }
}

function computeInfluenceRaw(board, size) {
  const raw = new Float32Array(size * size);
  const { w } = influenceKernel(size);
  for (let i = 0; i < size * size; i++) {
    const v = board[i];
    if (!v) continue;
    const sign = v === BLACK ? 1 : -1;
    const r = Math.floor(i / size), c = i % size;
    for (let k = 0; k < w.length; k++) {
      const o = w[k];
      const rr = r + o.dr, cc = c + o.dc;
      if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
      raw[rr * size + cc] += sign * o.weight;
    }
  }
  // 보드 끝은 무게가 떨어지도록 약하게 정규화 (안쪽은 그대로)
  return raw;
}

function rawApply(baseRaw, size, sim, color) {
  const out = baseRaw.slice();
  const sign = color === BLACK ? 1 : -1;
  applyKernel(out, size, sim.pos, sign);
  for (let i = 0; i < sim.capturedPositions.length; i++) applyKernel(out, size, sim.capturedPositions[i], sign);
  for (let i = 0; i < sim.selfCapturedPositions.length; i++) applyKernel(out, size, sim.selfCapturedPositions[i], -sign);
  return out;
}

function ownershipAt(raw) {
  const a = Math.abs(raw);
  if (a <= 0.34) return 0;
  const mag = Math.min(1, (a - 0.34) / 0.85);
  return raw > 0 ? mag : -mag;
}

/* ---------- 상태 ---------- */

export function boardKey(board) {
  let s = '';
  for (let i = 0; i < board.length; i++) s += board[i];
  return s;
}

export function initState({ size = 13, rule = 'korean', handicap = [] } = {}) {
  const n = Number(size);
  if (!BOARD_SIZES.includes(n)) throw new Error('지원하지 않는 판 크기: ' + size);
  const r = getRule(rule);
  const board = new Uint8Array(n * n);
  const hc = [];
  for (const p of handicap || []) {
    const i = Number(p);
    if (Number.isInteger(i) && i >= 0 && i < n * n && board[i] === EMPTY) { board[i] = BLACK; hc.push(i); }
  }
  return {
    size: n,
    ruleId: r.id,
    komi: r.komi,
    board,
    turn: hc.length ? WHITE : BLACK, // 접바둑은 백(AI) 선수
    captures: { 1: 0, 2: 0 },
    passes: 0,
    lastMove: -1,
    ko: -1,
    prevBoardKey: null,
    moveCount: 0,
    moves: [],
    handicap: hc,
    status: 'playing',
    dead: [],
    result: null
  };
}

export function cloneState(state) {
  return {
    size: state.size,
    ruleId: state.ruleId,
    komi: state.komi,
    board: state.board.slice(),
    turn: state.turn,
    captures: { 1: Number(state.captures?.[1] || 0), 2: Number(state.captures?.[2] || 0) },
    passes: state.passes || 0,
    lastMove: state.lastMove ?? -1,
    ko: state.ko ?? -1,
    prevBoardKey: state.prevBoardKey ?? null,
    moveCount: state.moveCount || 0,
    moves: (state.moves || []).map(m => ({ ...m })),
    handicap: (state.handicap || []).slice(),
    status: state.status || 'playing',
    dead: (state.dead || []).slice(),
    result: state.result ? JSON.parse(JSON.stringify(state.result)) : null
  };
}

export function countStones(board) {
  let b = 0, w = 0;
  for (let i = 0; i < board.length; i++) { if (board[i] === BLACK) b++; else if (board[i] === WHITE) w++; }
  return { black: b, white: w, total: b + w };
}

/* ---------- 그룹 · 활로 ---------- */

export function getGroup(board, size, pos) {
  const color = board[pos];
  if (!color) return { color: 0, stones: [], liberties: [] };
  const nb = nbTable(size);
  const seen = new Uint8Array(size * size);
  const stack = [pos];
  seen[pos] = 1;
  const stones = [];
  const libSet = new Set();
  while (stack.length) {
    const cur = stack.pop();
    stones.push(cur);
    const adj = nb[cur];
    for (let k = 0; k < adj.length; k++) {
      const q = adj[k];
      if (board[q] === EMPTY) libSet.add(q);
      else if (board[q] === color && !seen[q]) { seen[q] = 1; stack.push(q); }
    }
  }
  return { color, stones, liberties: Array.from(libSet) };
}

export function libertiesAt(board, size, pos) {
  const g = getGroup(board, size, pos);
  return g.liberties.length;
}

/* ---------- 착수 시뮬레이션(순수) ---------- */

export function simulateMove(state, pos) {
  if (state.status && state.status !== 'playing') return { ok: false, reason: 'not_playing' };
  const n = state.size;
  const board = state.board;
  if (!Number.isInteger(pos) || pos < 0 || pos >= n * n) return { ok: false, reason: 'out_of_bounds' };
  if (board[pos] !== EMPTY) return { ok: false, reason: 'occupied' };
  if (state.ko === pos) return { ok: false, reason: 'ko' };
  const rule = getRule(state.ruleId);
  const color = state.turn;
  const opp = 3 - color;
  const b2 = board.slice();
  b2[pos] = color;
  const nb = nbTable(n);
  const capturedPositions = [];
  const adj = nb[pos];
  for (let k = 0; k < adj.length; k++) {
    const q = adj[k];
    if (b2[q] === opp) {
      const g = getGroup(b2, n, q);
      if (g.liberties.length === 0) {
        for (let s = 0; s < g.stones.length; s++) {
          const sp = g.stones[s];
          if (b2[sp] === opp) { b2[sp] = EMPTY; capturedPositions.push(sp); }
        }
      }
    }
  }
  let selfCapturedPositions = [];
  let own = getGroup(b2, n, pos);
  if (own.stones.length && own.liberties.length === 0) {
    if (capturedPositions.length > 0) return { ok: false, reason: 'suicide' };
    if (!rule.suicide) return { ok: false, reason: 'suicide' };
    selfCapturedPositions = own.stones.slice();
    for (let s = 0; s < selfCapturedPositions.length; s++) b2[selfCapturedPositions[s]] = EMPTY;
    own = { color: 0, stones: [], liberties: [] };
  }
  const key = boardKey(b2);
  if (state.prevBoardKey && key === state.prevBoardKey) return { ok: false, reason: 'ko' };
  let ko = -1;
  if (capturedPositions.length === 1 && selfCapturedPositions.length === 0) {
    const grp = getGroup(b2, n, pos);
    if (grp.stones.length === 1 && grp.liberties.length === 1 && grp.liberties[0] === capturedPositions[0]) {
      ko = capturedPositions[0];
    }
  }
  return {
    ok: true,
    color, opp,
    board: b2,
    captured: capturedPositions.length,
    capturedPositions,
    selfCaptured: selfCapturedPositions.length,
    selfCapturedPositions,
    ko,
    key
  };
}

export function applyMove(state, pos) {
  const sim = simulateMove(state, pos);
  if (!sim.ok) return sim;
  const next = cloneState(state);
  next.prevBoardKey = boardKey(state.board);
  next.board = sim.board;
  next.captures[sim.color] += sim.captured;
  if (sim.selfCaptured > 0) next.captures[sim.opp] += sim.selfCaptured;
  next.ko = sim.ko;
  next.lastMove = pos;
  next.passes = 0;
  next.moveCount = (state.moveCount || 0) + 1;
  next.moves.push({ color: sim.color, pos, captured: sim.captured, selfCaptured: sim.selfCaptured, pass: false });
  next.turn = sim.opp;
  next.status = 'playing';
  next.dead = [];
  return { ok: true, state: next, captured: sim.captured, ko: sim.ko, color: sim.color };
}

export function applyPass(state) {
  if (state.status && state.status !== 'playing') return { ok: false, reason: 'not_playing' };
  const next = cloneState(state);
  next.prevBoardKey = boardKey(state.board);
  next.passes = (state.passes || 0) + 1;
  next.lastMove = -1;
  next.ko = -1;
  next.moveCount = (state.moveCount || 0) + 1;
  next.moves.push({ color: state.turn, pos: -1, captured: 0, selfCaptured: 0, pass: true });
  next.turn = 3 - state.turn;
  if (next.passes >= 2) {
    next.status = 'scoring';
    next.dead = [];
  }
  return { ok: true, state: next, scoring: next.status === 'scoring' };
}

export function enterScoring(state) {
  if (state.status !== 'playing') return cloneState(state);
  const next = cloneState(state);
  next.status = 'scoring';
  next.dead = [];
  return next;
}

export function exitScoring(state) {
  const next = cloneState(state);
  next.status = 'playing';
  next.dead = [];
  next.passes = 0;
  return next;
}

export function resign(state, color) {
  const next = cloneState(state);
  const opp = 3 - color;
  next.status = 'finished';
  next.dead = [];
  next.result = {
    reason: 'resign',
    winnerColor: opp,
    winner: opp === BLACK ? 'black' : 'white',
    resignedBy: color === BLACK ? 'black' : 'white',
    ruleId: state.ruleId
  };
  return next;
}

export function toggleDeadGroup(state, pos) {
  if (state.status !== 'scoring') return state;
  const color = state.board[pos];
  if (!color) return state;
  const g = getGroup(state.board, state.size, pos);
  const set = new Set(state.dead || []);
  const allDead = g.stones.every(s => set.has(s));
  for (const s of g.stones) { if (allDead) set.delete(s); else set.add(s); }
  const next = cloneState(state);
  next.dead = Array.from(set).sort((a, b) => a - b);
  return next;
}

/* ---------- 종국 계가 (룰별 정확 계산) ---------- */

function round2(v) {
  return Math.round(v * 100) / 100;
}

export function computeScore(state, deadList) {
  const n = state.size;
  const rule = getRule(state.ruleId);
  const komi = Number(state.komi ?? rule.komi);
  const dead = new Set();
  for (const i of deadList || state.dead || []) {
    const p = Number(i);
    if (Number.isInteger(p) && p >= 0 && p < n * n && state.board[p] !== EMPTY) dead.add(p);
  }
  const arr = state.board.slice();
  let deadBlack = 0, deadWhite = 0;
  for (const i of dead) {
    if (arr[i] === BLACK) deadBlack++; else if (arr[i] === WHITE) deadWhite++;
    arr[i] = EMPTY;
  }
  const nb = nbTable(n);
  const visited = new Uint8Array(n * n);
  const owner = new Int8Array(n * n);
  let blackTerritory = 0, whiteTerritory = 0, neutral = 0;
  for (let i = 0; i < n * n; i++) {
    if (arr[i] !== EMPTY || visited[i]) continue;
    const region = [];
    const stack = [i];
    visited[i] = 1;
    let touchB = false, touchW = false;
    while (stack.length) {
      const cur = stack.pop();
      region.push(cur);
      const adj = nb[cur];
      for (let k = 0; k < adj.length; k++) {
        const q = adj[k];
        const v = arr[q];
        if (v === EMPTY) {
          if (!visited[q]) { visited[q] = 1; stack.push(q); }
        } else if (v === BLACK) touchB = true;
        else if (v === WHITE) touchW = true;
      }
    }
    let own = 0;
    if (touchB && !touchW) own = BLACK;
    else if (touchW && !touchB) own = WHITE;
    for (let k = 0; k < region.length; k++) owner[region[k]] = own;
    if (own === BLACK) blackTerritory += region.length;
    else if (own === WHITE) whiteTerritory += region.length;
    else neutral += region.length;
  }
  let liveBlack = 0, liveWhite = 0;
  for (let i = 0; i < n * n; i++) {
    if (arr[i] === BLACK) liveBlack++;
    else if (arr[i] === WHITE) liveWhite++;
  }
  const capturedByBlack = Number(state.captures?.[1] || 0);
  const capturedByWhite = Number(state.captures?.[2] || 0);
  let blackTotal, whiteTotal;
  if (rule.scoring === 'area') {
    blackTotal = liveBlack + blackTerritory;
    whiteTotal = liveWhite + whiteTerritory + komi;
  } else {
    // 집 계산: 영토 + 따낸 상대 돌 + 죽은 상대 돌(+ 백은 덤)
    blackTotal = blackTerritory + capturedByBlack + deadWhite;
    whiteTotal = whiteTerritory + capturedByWhite + deadBlack + komi;
  }
  const diff = round2(blackTotal - whiteTotal);
  let winnerColor = 0;
  if (diff > 1e-9) winnerColor = BLACK;
  else if (diff < -1e-9) winnerColor = WHITE;
  else winnerColor = rule.tie === 'white' ? WHITE : rule.tie === 'black' ? BLACK : 0;
  const tieApplied = Math.abs(diff) < 1e-9 && (rule.tie === 'white' || rule.tie === 'black');
  return {
    ruleId: rule.id,
    ruleName: rule.name,
    scoring: rule.scoring,
    unit: pointUnit(rule.id),
    komi,
    blackTerritory,
    whiteTerritory,
    neutral,
    capturedByBlack,
    capturedByWhite,
    deadBlack,
    deadWhite,
    liveBlack,
    liveWhite,
    blackTotal: round2(blackTotal),
    whiteTotal: round2(whiteTotal),
    diff,
    winnerColor,
    winner: winnerColor === BLACK ? 'black' : winnerColor === WHITE ? 'white' : 'draw',
    tieApplied,
    tieRule: rule.tie,
    owner,
    dead: Array.from(dead).sort((a, b) => a - b)
  };
}

export function finishByScore(state) {
  const score = computeScore(state, state.dead);
  const next = cloneState(state);
  next.status = 'finished';
  next.result = {
    reason: 'score',
    winnerColor: score.winnerColor,
    winner: score.winner,
    black: score.blackTotal,
    white: score.whiteTotal,
    diff: score.diff,
    komi: score.komi,
    ruleId: score.ruleId,
    scoring: score.scoring,
    tieApplied: score.tieApplied,
    breakdown: {
      blackTerritory: score.blackTerritory,
      whiteTerritory: score.whiteTerritory,
      neutral: score.neutral,
      capturedByBlack: score.capturedByBlack,
      capturedByWhite: score.capturedByWhite,
      deadBlack: score.deadBlack,
      deadWhite: score.deadWhite,
      liveBlack: score.liveBlack,
      liveWhite: score.liveWhite
    }
  };
  return { state: next, score };
}

/* ---------- 형세판단 (영향력 기반 추정) ---------- */

export function estimatePosition(state) {
  const n = state.size;
  const rule = getRule(state.ruleId);
  const komi = Number(state.komi ?? rule.komi);
  const board = state.board;
  const raw = computeInfluenceRaw(board, n);
  let blackTerritory = 0, whiteTerritory = 0;
  let blackStones = 0, whiteStones = 0;
  const owner = new Int8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const v = board[i];
    if (v === BLACK) blackStones++;
    else if (v === WHITE) whiteStones++;
    else {
      const own = ownershipAt(raw[i]);
      if (own > 0) blackTerritory += own; else whiteTerritory += -own;
      owner[i] = raw[i] > 0.32 ? BLACK : raw[i] < -0.32 ? WHITE : 0;
    }
  }
  const capturedByBlack = Number(state.captures?.[1] || 0);
  const capturedByWhite = Number(state.captures?.[2] || 0);
  let blackTotal, whiteTotal;
  if (rule.scoring === 'area') {
    blackTotal = blackStones + blackTerritory;
    whiteTotal = whiteStones + whiteTerritory + komi;
  } else {
    blackTotal = blackTerritory + capturedByBlack;
    whiteTotal = whiteTerritory + capturedByWhite + komi;
  }
  const diff = round2(blackTotal - whiteTotal);
  return {
    ruleId: rule.id,
    scoring: rule.scoring,
    unit: pointUnit(rule.id),
    komi,
    blackTerritory: round2(blackTerritory),
    whiteTerritory: round2(whiteTerritory),
    blackStones,
    whiteStones,
    capturedByBlack,
    capturedByWhite,
    blackTotal: round2(blackTotal),
    whiteTotal: round2(whiteTotal),
    diff,
    owner,
    raw
  };
}

export function winProbability(state, estimate) {
  const est = estimate || estimatePosition(state);
  const komi = est.komi || 0;
  const n = state.size;
  const stones = countStones(state.board).total;
  // 초반에는 판이 아직 덜 정해졌으므로 덤을 서서히 반영한다(진행도 0→1).
  // 진행도가 1이 되면 종국 계가와 같은 룰 공식(est.diff) 그대로 승률에 반영.
  const fill = stones / (n * n);
  const progress = Math.min(1, fill / 0.22);
  const nonKomi = est.diff + komi;
  const eff = nonKomi - komi * progress;
  const baseTemp = n === 9 ? 2.5 : n === 13 ? 4.2 : 5.8;
  const temp = baseTemp * (1 + 0.8 * (1 - progress));
  let pBlack = 1 / (1 + Math.exp(-eff / temp));
  if (!Number.isFinite(pBlack)) pBlack = eff > 0 ? 0.99 : 0.01;
  pBlack = Math.max(0.01, Math.min(0.99, pBlack));
  const lead = round2(eff);
  return {
    pBlack,
    pWhite: 1 - pBlack,
    diff: est.diff,
    effectiveDiff: lead,
    leader: lead > 0.001 ? 'black' : lead < -0.001 ? 'white' : 'even',
    margin: Math.abs(lead),
    estimate: est
  };
}

export function evaluateMoveQuality(prevWinBlack, newWinBlack, color) {
  const before = color === BLACK ? prevWinBlack : 1 - prevWinBlack;
  const after = color === BLACK ? newWinBlack : 1 - newWinBlack;
  const swing = after - before;
  let label = '보통', cls = 'normal';
  if (swing <= -0.15) { label = '대악수'; cls = 'blunder'; }
  else if (swing <= -0.06) { label = '실수'; cls = 'mistake'; }
  else if (swing >= 0.03) { label = '호수'; cls = 'good'; }
  return { label, cls, swing, deltaPct: swing * 100 };
}

export function formatLead(win, ruleId) {
  if (!win) return '';
  const unit = pointUnit(ruleId);
  const m = win.margin;
  if (win.leader === 'even' || m < 0.05) return `균형 0.0${unit}`;
  const side = win.leader === 'black' ? '흑' : '백';
  return `${side} +${m.toFixed(1)}${unit}`;
}

/* ---------- 죽은 돌 자동 추정 (계가 보조) ---------- */

export function suggestDeadStones(state) {
  const n = state.size;
  if (state.status !== 'scoring' && state.status !== 'finished') return [];
  const est = estimatePosition(cloneState({ ...state, status: 'playing' }));
  const raw = est.raw;
  const seen = new Uint8Array(n * n);
  const dead = [];
  for (let i = 0; i < n * n; i++) {
    if (state.board[i] === EMPTY || seen[i]) continue;
    const g = getGroup(state.board, n, i);
    for (const s of g.stones) seen[s] = 1;
    const colorSign = state.board[i] === BLACK ? 1 : -1;
    let sum = 0;
    for (const s of g.stones) sum += raw[s] * colorSign;
    const avg = sum / g.stones.length; // 음수 = 상대 영향력이 훨씬 강함
    if (avg <= -0.82 && g.liberties.length <= 2) dead.push(...g.stones);
  }
  return dead.sort((a, b) => a - b);
}

/* ---------- AI (10단계 · 영향력 평가 + 미니맥스) ---------- */

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stateSeed(state) {
  let h = 2166136261;
  const b = state.board;
  for (let i = 0; i < b.length; i++) { if (b[i]) { h ^= (i + 1) * (b[i] === BLACK ? 3 : 5); h = Math.imul(h, 16777619); } }
  h ^= (state.turn || 0) * 7919;
  h ^= (state.ko ?? -1) * 104729;
  h ^= (state.moveCount || 0) * 1299709;
  return h >>> 0;
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

function nowFn() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

const DIRS4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIRS8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

function isOwnEye(board, n, pos, color) {
  const r = Math.floor(pos / n), c = pos % n;
  let orthOwn = 0, orthTotal = 0;
  for (const [dr, dc] of DIRS4) {
    const rr = r + dr, cc = c + dc;
    if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
    orthTotal++;
    if (board[rr * n + cc] === color) orthOwn++;
    else return false;
  }
  if (orthOwn < 2 || orthOwn !== orthTotal) return false;
  let diagOwn = 0, diagTotal = 0;
  for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const rr = r + dr, cc = c + dc;
    if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
    diagTotal++;
    if (board[rr * n + cc] === color) diagOwn++;
  }
  return diagOwn >= Math.ceil(diagTotal * 0.75);
}

// 후보 수 생성: 활로/따내기 급소(사활) + 돌 주변(거리 1) + 거리 2
function generateLegalMoves(state, limit, rng) {
  const n = state.size;
  const board = state.board;
  const total = n * n;
  let stoneCount = 0;
  for (let i = 0; i < total; i++) if (board[i] !== EMPTY) stoneCount++;
  const out = [];
  if (stoneCount === 0) {
    const seen = new Uint8Array(total);
    const cands = [];
    const add = p => { if (p >= 0 && p < total && !seen[p] && board[p] === EMPTY) { seen[p] = 1; cands.push(p); } };
    for (const [r, c] of starPoints(n)) add(r * n + c);
    const mid = Math.floor((n - 1) / 2);
    add(mid * n + mid);
    if (n === 9) { add(2 * n + 4); add(4 * n + 2); add(2 * n + 2); add(6 * n + 6); }
    shuffle(cands, rng);
    for (let i = 0; i < Math.min(limit, cands.length); i++) {
      const sim = simulateMove(state, cands[i]);
      if (sim.ok) out.push({ pos: cands[i], sim });
    }
    return out;
  }
  const d1 = new Uint8Array(total);
  const d2 = new Uint8Array(total);
  const pri = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (board[i] === EMPTY) continue;
    const r = Math.floor(i / n), c = i % n;
    for (const [dr, dc] of DIRS8) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
      const j = rr * n + cc;
      if (board[j] !== EMPTY) continue;
      if (dr === 0 || dc === 0) d1[j] = 1;
      else if (!d1[j]) d2[j] = 1;
    }
  }
  // 급소(따내기·구하기): 활로가 1개뿐인 그룹의 그 활로
  const seenG = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (board[i] === EMPTY || seenG[i]) continue;
    const g = getGroup(board, n, i);
    for (const s of g.stones) seenG[s] = 1;
    if (g.liberties.length === 1) pri[g.liberties[0]] = 1;
  }
  const pList = [], l1 = [], l2 = [];
  for (let i = 0; i < total; i++) {
    if (board[i] !== EMPTY) continue;
    if (pri[i]) pList.push(i);
    else if (d1[i]) l1.push(i);
    else if (d2[i]) l2.push(i);
  }
  shuffle(pList, rng); shuffle(l1, rng); shuffle(l2, rng);
  const ordered = pList.concat(l1, l2);
  const cap = Math.min(limit, ordered.length);
  for (let i = 0; i < cap; i++) {
    const pos = ordered[i];
    const sim = simulateMove(state, pos);
    if (sim.ok) out.push({ pos, sim });
  }
  return out;
}

function evalBoard(raw, board, n, color) {
  let terr = 0;
  let sb = 0, sw = 0;
  for (let i = 0; i < n * n; i++) {
    const v = board[i];
    if (v === BLACK) sb++;
    else if (v === WHITE) sw++;
    else terr += ownershipAt(raw[i]);
  }
  const fromBlack = terr + 0.25 * (sb - sw);
  return color === BLACK ? fromBlack : -fromBlack;
}

// 국소 전술 점수(모두 '점' 단위): 따내기 · 구하기 · 자살수/자충수 · 눈 막기 · 변·초반
function tacticalScore(sim, state, pos, n) {
  const color = sim.color;
  const opp = sim.opp;
  let t = 0;
  // 따낸 돌
  if (sim.captured > 0) t += sim.captured * (n === 9 ? 3.0 : n === 13 ? 2.3 : 1.8);
  // 새로 만든 내 그룹의 활로
  if (sim.selfCaptured === 0) {
    const g = getGroup(sim.board, n, pos);
    const libs = g.liberties.length;
    if (libs === 1 && sim.captured === 0) t -= g.stones.length * (n === 9 ? 2.0 : 1.4) + 0.4; // 자충수
    if (libs === 2 && g.stones.length >= 3) t += 0.25;
    // 인접한 내 그룹이 단수였는데 이 수로 살아남으면 가점
    const adj = nbTable(n)[pos];
    const checked = new Set();
    for (const q of adj) {
      if (state.board[q] !== color) continue;
      if (checked.has(q)) continue;
      const bg = getGroup(state.board, n, q);
      for (const s of bg.stones) checked.add(s);
      if (bg.liberties.length === 1 && bg.liberties[0] === pos && libs >= 2) {
        t += bg.stones.length * (n === 9 ? 2.4 : 1.7);
      }
    }
    // 상대 그룹 단수 위협
    for (const q of adj) {
      if (sim.board[q] !== opp) continue;
      const og = getGroup(sim.board, n, q);
      if (og.liberties.length === 1) t += Math.min(og.stones.length, 4) * 0.45;
    }
  }
  // 초반 변(1선) 배제 + 화점/3~4선 선호
  const r = Math.floor(pos / n), c = pos % n;
  const edge = Math.min(r, c, n - 1 - r, n - 1 - c);
  const mc = state.moveCount || 0;
  if (mc < n * n * 0.18) {
    if (edge === 0) t -= 1.0;
    else if (edge === 1) t -= 0.25;
    else if (edge === 2 || edge === 3) t += 0.35;
  } else if (edge === 0 && sim.captured === 0) {
    t -= 0.12;
  }
  // 화점 보너스(초반)
  if (mc < 6) {
    for (const [sr, sc] of starPoints(n)) {
      if (sr === r && sc === c) { t += 0.5; break; }
    }
  }
  return t;
}

function deepSearch(state0, cand, aiColor, cfg, rng, ctx) {
  const n = state0.size;
  const opp = 3 - aiColor;
  const oppState = {
    size: n, ruleId: state0.ruleId, board: cand.sim.board, turn: opp,
    ko: cand.sim.ko, prevBoardKey: boardKey(state0.board), status: 'playing',
    moveCount: (state0.moveCount || 0) + 1
  };
  const oppMoves = generateLegalMoves(oppState, cfg.replyCands, rng);
  if (oppMoves.length === 0) return evalBoard(cand.raw2, cand.sim.board, n, aiColor);
  const replies = [];
  for (const oc of oppMoves) {
    const oraw = rawApply(cand.raw2, n, oc.sim, opp);
    const oppVal = evalBoard(oraw, oc.sim.board, n, opp) + cfg.tactical * tacticalScore(oc.sim, oppState, oc.pos, n);
    const aiVal = evalBoard(oraw, oc.sim.board, n, aiColor);
    replies.push({ oc, oraw, oppVal, aiVal });
    ctx.nodes++;
    if ((ctx.nodes & 15) === 0 && nowFn() > ctx.deadline) break;
  }
  replies.sort((a, b) => b.oppVal - a.oppVal);
  const width = Math.min(cfg.replyWidth || 1, replies.length);
  let worst = Infinity;
  for (let i = 0; i < width; i++) {
    const rep = replies[i];
    let lineVal = rep.aiVal;
    if (cfg.depth >= 3 && cfg.followWidth > 0 && nowFn() <= ctx.deadline) {
      const myState = {
        size: n, ruleId: state0.ruleId, board: rep.oc.sim.board, turn: aiColor,
        ko: rep.oc.sim.ko, prevBoardKey: boardKey(oppState.board), status: 'playing',
        moveCount: (state0.moveCount || 0) + 2
      };
      const myMoves = generateLegalMoves(myState, cfg.followWidth + 2, rng);
      let bestFollow = lineVal;
      for (let k = 0; k < Math.min(myMoves.length, cfg.followWidth + 2); k++) {
        const mc = myMoves[k];
        const mraw = rawApply(rep.oraw, n, mc.sim, aiColor);
        const mv = evalBoard(mraw, mc.sim.board, n, aiColor);
        if (mv > bestFollow) bestFollow = mv;
        ctx.nodes++;
        if ((ctx.nodes & 15) === 0 && nowFn() > ctx.deadline) break;
      }
      lineVal = bestFollow;
    }
    if (lineVal < worst) worst = lineVal;
    if (nowFn() > ctx.deadline) break;
  }
  return Number.isFinite(worst) ? worst : replies[0].aiVal;
}

export function chooseAIMove(state, level = 4, options = {}) {
  const cfg = aiLevelInfo(level);
  const n = state.size;
  const aiColor = state.turn;
  const seed = options.seed != null ? options.seed : stateSeed(state);
  const rng = mulberry32(seed);
  const start = nowFn();
  const deadline = start + (options.timeLimitMs != null ? options.timeLimitMs : cfg.timeMs);
  const ctx = { start, deadline, nodes: 0 };
  const baseRaw = computeInfluenceRaw(state.board, n);
  const passEval = evalBoard(baseRaw, state.board, n, aiColor) * cfg.evalMix;
  const moveCap = Math.min(cfg.candLimit, n * n);
  const cands = generateLegalMoves(state, moveCap, rng);
  const scored = [];
  for (const c of cands) {
    const raw2 = rawApply(baseRaw, n, c.sim, aiColor);
    const posVal = evalBoard(raw2, c.sim.board, n, aiColor);
    const tact = tacticalScore(c.sim, state, c.pos, n);
    const eye = isOwnEye(state.board, n, c.pos, aiColor);
    const baseVal = cfg.evalMix * posVal + cfg.tactical * tact;
    scored.push({ pos: c.pos, sim: c.sim, raw2, posVal, tact, eye, baseVal });
    ctx.nodes++;
    if ((ctx.nodes & 15) === 0 && nowFn() > deadline) break;
  }
  let usable = scored.filter(x => !x.eye);
  const allEye = usable.length === 0;
  if (allEye) usable = scored;
  for (const x of usable) {
    const noise = (rng() * 2 - 1) * cfg.rand * 2.2;
    x.value = x.baseVal + noise;
  }
  usable.sort((a, b) => b.value - a.value);
  const poolSize = Math.min(usable.length, cfg.topK || usable.length);
  let pool = usable.slice(0, poolSize);
  if (cfg.depth >= 2) {
    for (const x of pool) {
      if (nowFn() > deadline) { x.searchVal = x.baseVal; continue; }
      const deep = deepSearch(state, x, aiColor, cfg, rng, ctx);
      // 1수 평가(즉시 이득·전술)와 상대 최선 응수 후 평가를 절반씩 섞는다
      x.searchVal = cfg.evalMix * (0.5 * x.posVal + 0.5 * deep) + 0.42 * (cfg.tactical * x.tact) + (rng() * 2 - 1) * cfg.rand * 1.1;
    }
    pool.sort((a, b) => b.searchVal - a.searchVal);
  }
  const best = pool[0] || null;
  const stones = countStones(state.board).total;
  const boardFill = stones / (n * n);
  const bestVal = best ? (cfg.depth >= 2 ? best.searchVal : best.baseVal) : -Infinity;
  const gain = best ? bestVal - passEval : -Infinity;
  let shouldPass = false;
  if (!best) shouldPass = true;
  else if (allEye && boardFill > 0.15) shouldPass = true;
  else if (boardFill >= 0.5 && gain < 0.25 && (state.passes >= 1 || boardFill >= 0.7)) shouldPass = true;
  else if (state.passes >= 1 && boardFill >= 0.4 && gain < 0.25) shouldPass = true;
  else if (best && cfg.level >= 6 && boardFill >= 0.45 && gain < 0 && state.passes >= 1) shouldPass = true;
  const elapsed = Math.round(nowFn() - start);
  const stats = { nodes: ctx.nodes, candidates: cands.length, elapsed, level: cfg.level };
  if (shouldPass) return { pos: -1, pass: true, value: passEval, stats };
  return { pos: best.pos, pass: false, value: bestVal, stats };
}

/* ---------- 온라인 재대국용: 수순 재생 ---------- */

export function replayMoves(size, ruleId, moves, handicap = []) {
  let st = initState({ size, rule: ruleId, handicap });
  const snaps = [cloneState(st)];
  for (const m of moves || []) {
    let r;
    if (m.pass) r = applyPass(st);
    else r = applyMove(st, m.pos);
    if (r.ok) { st = r.state; snaps.push(cloneState(st)); }
  }
  return { state: st, snapshots: snaps };
}

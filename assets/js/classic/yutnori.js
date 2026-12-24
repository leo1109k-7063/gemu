// 윷놀이 — 윷판(외곽 16 + 대각선 5), 빽도/도/개/걸/윷/모, 잡기·업기·지름길, AI 대전 + 로컬 2인
import { showResult, newMatchId, toast, mountRewardNote } from '../classic-rewards.js?v=20261224balance1';

const P1 = 1;
const P2 = 2;
const START = -1;   // 아직 출발 전
const DONE = -2;    // 완주

/** 판 위 21개 지점의 좌표 (0~4 격자, y는 아래에서 위) */
export const NODES = {
  0: [0, 0], 1: [1, 0], 2: [2, 0], 3: [3, 0], 4: [4, 0],
  5: [4, 1], 6: [4, 2], 7: [4, 3],
  8: [4, 4], 9: [3, 4], 10: [2, 4], 11: [1, 4], 12: [0, 4],
  13: [0, 3], 14: [0, 2], 15: [0, 1],
  16: [2, 2],
  17: [1, 1], 18: [3, 3], 19: [3, 1], 20: [1, 3]
};

const MAIN = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 'F'];
export const ROUTES = {
  main: MAIN,
  A: [0, 17, 16, 18, 8, 9, 10, 11, 12, 13, 14, 15, 'F'],
  B: [4, 19, 16, 20, 12, 13, 14, 15, 'F'],
  C: [8, 18, 16, 17, 'F'],
  D: [12, 20, 16, 19, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 'F']
};
const CORNER_DIAG = { 0: 'A', 4: 'B', 8: 'C' };

export const THROW_LABEL = { '-1': '빽도', 1: '도', 2: '개', 3: '걸', 4: '윷', 5: '모' };

/* ---------------- 순수 게임 규칙 ---------------- */

/** 윷가락 4개 던지기. 등(0)의 개수로 결과를 정합니다. */
export function throwSticks(rnd = Math.random) {
  const sticks = Array.from({ length: 4 }, () => (rnd() < 0.5 ? 0 : 1)); // 0 = 등, 1 = 배
  const backs = sticks.filter(v => v === 0).length;
  let steps;
  let label;
  if (backs === 0) { steps = 5; label = '모'; }
  else if (backs === 4) { steps = 4; label = '윷'; }
  else if (backs === 3) { steps = 3; label = '걸'; }
  else if (backs === 2) { steps = 2; label = '개'; }
  else { // 1개만 등 → 도, 그 하나가 표시된 가락이면 빽도
    const marked = sticks.indexOf(0);
    if (marked === 0 && rnd() < 0.45) { steps = -1; label = '빽도'; }
    else { steps = 1; label = '도'; }
  }
  return { steps, label, sticks, extra: steps >= 4 };
}

export function routeFor(pos, steps, current) {
  if (pos === START || pos === DONE) return 'main';
  if (CORNER_DIAG[pos] && (steps === 4 || steps === 5)) return CORNER_DIAG[pos];
  if (current && ROUTES[current] && ROUTES[current].includes(pos)) return current;
  return 'main';
}

/** 말(묶음)을 steps 만큼 이동 */
export function advance(piece, steps) {
  if (piece.pos === DONE) return { pos: DONE, route: piece.route, finished: true };
  if (steps > 0 && piece.pos === START) {
    return { pos: MAIN[Math.min(steps - 1, 15)], route: 'main', finished: false };
  }
  if (steps < 0 && (piece.pos === START || piece.pos === 0)) {
    return { pos: piece.pos, route: piece.route, finished: false, stuck: true };
  }
  const route = routeFor(piece.pos, steps, piece.route);
  const seq = ROUTES[route];
  let idx = seq.indexOf(piece.pos);
  if (idx < 0) idx = 0;
  const target = idx + steps;
  if (target >= seq.length - 1) return { pos: DONE, route, finished: true };
  return { pos: seq[Math.max(0, target)], route, finished: false };
}

export function canMove(piece, steps) {
  if (piece.pos === DONE) return false;
  if (steps > 0) return true;
  return piece.pos !== START && piece.pos !== 0;
}

export function createState() {
  const pieces = [];
  for (let i = 0; i < 4; i++) pieces.push({ id: `p1-${i}`, owner: P1, pos: START, route: 'main', count: 1 });
  for (let i = 0; i < 4; i++) pieces.push({ id: `p2-${i}`, owner: P2, pos: START, route: 'main', count: 1 });
  return { pieces, turn: P1, finished: { 1: 0, 2: 0 }, over: null };
}

/** 이동 결과 미리보기 (상태를 바꾸지 않음) */
export function preview(state, piece, steps) {
  const res = advance(piece, steps);
  let capture = 0;
  let stack = 0;
  if (!res.finished && res.pos >= 0) {
    for (const other of state.pieces) {
      if (other === piece || other.pos !== res.pos) continue;
      if (other.owner === piece.owner) stack += other.count;
      else capture += other.count;
    }
  }
  return { ...res, capture, stack, steps };
}

/** 실제 이동. 결과를 반환합니다. */
export function applyMove(state, pieceId, steps) {
  const piece = state.pieces.find(p => p.id === pieceId);
  if (!piece) return { ok: false, reason: 'no-piece' };
  if (piece.owner !== state.turn) return { ok: false, reason: 'turn' };
  if (!canMove(piece, steps)) return { ok: false, reason: 'cannot' };

  const res = advance(piece, steps);
  piece.pos = res.pos;
  piece.route = res.route;

  if (res.finished) {
    state.finished[piece.owner] += piece.count;
    state.pieces = state.pieces.filter(p => p !== piece);
    if (state.finished[piece.owner] >= 4) state.over = { winner: piece.owner };
    return { ok: true, finished: true, capture: 0, extra: steps >= 4 };
  }

  let capture = 0;
  const foes = state.pieces.filter(p => p !== piece && p.pos === res.pos && p.owner !== piece.owner);
  const friends = state.pieces.filter(p => p !== piece && p.pos === res.pos && p.owner === piece.owner);
  for (const foe of foes) {
    capture += foe.count;
    foe.pos = START;
    foe.route = 'main';
  }
  for (const friend of friends) {
    piece.count += friend.count;
    state.pieces = state.pieces.filter(p => p !== friend);
  }
  return { ok: true, finished: false, capture, extra: steps >= 4 || capture > 0, pos: res.pos };
}

export function movablePieces(state, steps) {
  return state.pieces.filter(p => p.owner === state.turn && canMove(p, steps));
}

export function aiPickPiece(state, steps) {
  const options = movablePieces(state, steps);
  if (!options.length) return null;
  let best = options[0];
  let bestScore = -Infinity;
  for (const piece of options) {
    const pv = preview(state, piece, steps);
    let score = 0;
    if (pv.finished) score += 120 + piece.count * 12;
    if (pv.capture) score += 70 + pv.capture * 16;
    if (pv.stack) score += 10 * pv.stack;
    if (pv.pos >= 0) score += pv.pos * 0.35;
    score += Math.random() * 4;
    if (score > bestScore) { bestScore = score; best = piece; }
  }
  return best;
}

/* ---------------- 화면 ---------------- */

const ui = {
  state: null, pending: null, throwing: false, busy: false,
  mode: 'ai', level: 'medium', matchId: '', lastResult: null
};
const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));
const isHuman = () => ui.mode === 'local' || ui.state.turn === P1;
const playerName = p => (ui.mode === 'local' ? (p === P1 ? '파랑' : '주황') : (p === P1 ? '나' : 'AI'));

function newGame() {
  ui.state = createState();
  ui.pending = null;
  ui.throwing = false;
  ui.busy = false;
  ui.matchId = newMatchId();
  ui.lastResult = null;
  render();
  setStatus('윷을 던져 말을 움직이세요. 파랑(나)부터 시작합니다.');
  sticksReset();
}

function setStatus(text) {
  const el = $('cg-status');
  if (el) el.textContent = text;
}

function sticksReset() {
  document.querySelectorAll('.cg-stick').forEach(stick => {
    stick.classList.remove('flat', 'edge');
  });
}

function setSticks(sticks) {
  const els = document.querySelectorAll('.cg-stick');
  sticks.forEach((v, i) => {
    const el = els[i];
    if (!el) return;
    el.classList.toggle('flat', v === 1);
    el.classList.toggle('edge', v === 0);
  });
}

function render() {
  if (!$('board')) return;
  const board = $('board');
  board.innerHTML = '';

  // 판 길
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'cg-yut-svg');
  svg.setAttribute('aria-hidden', 'true');
  const line = (a, b) => {
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    const [ax, ay] = NODES[a];
    const [bx, by] = NODES[b];
    l.setAttribute('x1', 6 + ax * 22);
    l.setAttribute('y1', 94 - ay * 22);
    l.setAttribute('x2', 6 + bx * 22);
    l.setAttribute('y2', 94 - by * 22);
    l.setAttribute('stroke', '#c9d7ea');
    l.setAttribute('stroke-width', '1.6');
    l.setAttribute('stroke-linecap', 'round');
    svg.append(l);
  };
  for (let i = 0; i < 15; i++) line(i, i + 1);
  line(15, 0);
  line(0, 17); line(17, 16); line(16, 18); line(18, 8);
  line(4, 19); line(19, 16); line(16, 20); line(20, 12);
  board.append(svg);

  // 지점
  for (const [id, [x, y]] of Object.entries(NODES)) {
    const node = document.createElement('div');
    node.className = 'cg-yut-node';
    node.style.left = `${6 + x * 22}%`;
    node.style.top = `${94 - y * 22}%`;
    node.textContent = id === '0' ? '출' : id === '16' ? '방' : '';
    node.dataset.node = id;
    node.setAttribute('aria-hidden', 'true');
    if (id === '0') node.classList.add('start-node');
    board.append(node);
  }

  // 말 (출발 전 말은 판 아래쪽에 모아 둡니다)
  const layer = document.createElement('div');
  layer.className = 'cg-yut-tokens';
  const byNode = {};
  for (const piece of ui.state.pieces) {
    if (piece.pos < 0) continue;
    byNode[piece.pos] ||= [];
    byNode[piece.pos].push(piece);
  }
  const makeToken = (piece, left, top) => {
    const token = document.createElement('button');
    token.type = 'button';
    token.className = `cg-yut-token p${piece.owner}`;
    token.textContent = piece.count > 1 ? `×${piece.count}` : '';
    token.style.left = left;
    token.style.top = top;
    token.dataset.id = piece.id;
    const canPick = !!ui.pending && piece.owner === ui.state.turn && isHuman() && canMove(piece, ui.pending.steps);
    token.disabled = !canPick;
    if (canPick) token.classList.add('selectable');
    token.setAttribute('aria-label', `${playerName(piece.owner)} 말 ${piece.count}개${piece.pos === START ? ' (출발 전)' : ''}`);
    token.title = `${playerName(piece.owner)} 말 ${piece.count}개`;
    if (canPick) token.addEventListener('click', () => choosePiece(piece.id));
    layer.append(token);
  };
  for (const [pos, list] of Object.entries(byNode)) {
    const [x, y] = NODES[pos] || [0, 0];
    list.forEach((piece, i) => makeToken(
      piece,
      `calc(${6 + x * 22}% + ${i * 12}px)`,
      `calc(${94 - y * 22}% - ${i * 12}px)`
    ));
  }
  const waiting = ui.state.pieces.filter(piece => piece.pos === START);
  waiting.forEach((piece, i) => makeToken(piece, `calc(${4 + i * 11}%)`, '100%'));
  board.append(layer);

  // 완주 표시
  $('p1-done').textContent = `${ui.state.finished[P1]} / 4`;
  $('p2-done').textContent = `${ui.state.finished[P2]} / 4`;
  $('turn-label').textContent = `${playerName(ui.state.turn)} 차례`;
  $('throw').disabled = ui.throwing || ui.busy || !!ui.state.over || !isHuman() || !!ui.pending;
}

function choosePiece(id) {
  if (!ui.pending || !isHuman()) return;
  doMove(id);
}

function doMove(pieceId) {
  const steps = ui.pending.steps;
  const mover = ui.state.turn;
  const res = applyMove(ui.state, pieceId, steps);
  if (!res.ok) {
    toast('그 말은 지금 움직일 수 없어요.', 'err');
    render();
    return;
  }
  ui.pending = null;
  render();
  if (res.capture) toast(`상대 말 ${res.capture}개를 잡았어요!`, 'ok');
  if (res.finished) toast('말이 완주했어요! 🎉');
  setStatus(`${THROW_LABEL[steps] || steps}${res.capture ? ' · 잡기 성공' : ''}${res.finished ? ' · 완주' : ''}`);

  if (ui.state.over) {
    finish(ui.state.over.winner);
    return;
  }
  if (res.extra) {
    setStatus(`${playerName(mover)} 한 번 더! 윷을 던지세요.`);
    ui.pending = null;
    render();
    if (ui.state.turn === P2 && ui.mode === 'ai') scheduleAiThrow(700);
    return;
  }
  ui.state.turn = mover === P1 ? P2 : P1;
  ui.pending = null;
  render();
  if (ui.state.turn === P2 && ui.mode === 'ai') {
    setStatus('AI가 윷을 던집니다…');
    scheduleAiThrow(700);
  } else {
    setStatus(`${playerName(ui.state.turn)} 차례예요. 윷을 던지세요.`);
  }
}

function throwYut() {
  if (ui.throwing || ui.busy || ui.pending || ui.state.over || !isHuman()) return;
  ui.throwing = true;
  render();
  sticksReset();
  setStatus('윷을 던지는 중…');
  setTimeout(() => {
    const result = throwSticks();
    setSticks(result.sticks);
    ui.throwing = false;
    ui.lastResult = result;
    render();
    setStatus(`${result.label}! ${result.extra ? '한 번 더 던질 수 있어요. ' : ''}움직일 말을 고르세요.`);
    prepareMove(result);
  }, 520);
}

function prepareMove(result) {
  const options = movablePieces(ui.state, result.steps);
  if (!options.length) {
    setStatus(`${result.label}이(가) 나왔지만 움직일 말이 없어요. 차례를 넘깁니다.`);
    toast('움직일 말이 없어 차례를 넘겼어요.');
    setTimeout(() => passTurn(), 900);
    return;
  }
  ui.pending = { steps: result.steps, label: result.label, extra: result.extra };
  render();
  if (options.length === 1) {
    setTimeout(() => doMove(options[0].id), 420);
    return;
  }
  if (ui.mode === 'ai' && ui.state.turn === P2) {
    const pick = aiPickPiece(ui.state, result.steps) || options[0];
    setTimeout(() => doMove(pick.id), 620);
    return;
  }
  setStatus(`${result.label}! 움직일 말을 고르세요. (${options.length}개 중 선택)`);
}

function passTurn() {
  ui.pending = null;
  ui.state.turn = ui.state.turn === P1 ? P2 : P1;
  render();
  if (ui.state.turn === P2 && ui.mode === 'ai') {
    setStatus('AI가 윷을 던집니다…');
    scheduleAiThrow(600);
  } else {
    setStatus(`${playerName(ui.state.turn)} 차례예요. 윷을 던지세요.`);
  }
}

function scheduleAiThrow(delay = 600) {
  ui.busy = true;
  render();
  setTimeout(() => {
    ui.busy = false;
    if (ui.state.over) return;
    const result = throwSticks();
    setSticks(result.sticks);
    ui.lastResult = result;
    render();
    setStatus(`AI: ${result.label}!`);
    prepareMove(result);
  }, delay);
}

function finish(winner) {
  render();
  const mode = ui.mode === 'local' ? 'local' : `ai_${ui.level}`;
  let outcome;
  let title;
  if (ui.mode === 'local') {
    outcome = 'win';
    title = `${playerName(winner)} 승리!`;
  } else {
    outcome = winner === P1 ? 'win' : 'lose';
    title = winner === P1 ? '윷놀이 승리! 🎉' : '아쉬워요, 패배';
  }
  setStatus(title);
  showResult({
    title,
    sub: `파랑 ${ui.state.finished[P1]} / 4 · 주황 ${ui.state.finished[P2]} / 4 완주`,
    icon: outcome === 'win' ? '🎋' : '😢',
    game: 'yutnori',
    mode,
    outcome,
    matchId: ui.matchId,
    restartLabel: '새 판',
    onRestart: newGame
  });
}

function init() {
  if (!$('board')) return;
  $('new-game').addEventListener('click', newGame);
  $('throw').addEventListener('click', throwYut);
  document.querySelectorAll('[data-level]').forEach(btn => btn.addEventListener('click', () => {
    ui.level = btn.dataset.level;
    ui.mode = 'ai';
    document.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', 'false'));
    newGame();
    mountRewardNote('reward-note', 'yutnori', `ai_${ui.level}`);
  }));
  document.querySelectorAll('[data-mode]').forEach(btn => btn.addEventListener('click', () => {
    ui.mode = btn.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    newGame();
  }));
  mountRewardNote('reward-note', 'yutnori', 'ai_medium');
  newGame();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

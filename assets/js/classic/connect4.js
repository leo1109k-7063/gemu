// 사목 (Connect Four) — 7×6, 중력 낙하, AI 3단계 + 로컬 2인
import { showResult, newMatchId, toast, mountRewardNote } from '../classic-rewards.js?v=20261224balance1';
import { isConnect4Developer, CONNECT4_DEV_ONLY_MESSAGE } from './connect4-access.js?v=20261221devlock1';

const ROWS = 6;
const COLS = 7;
const P1 = 1;
const P2 = 2;

/* ---------------- 순수 게임 규칙 ---------------- */

export function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

/** 열에 떨어뜨리기. 가득 찼으면 null */
export function drop(board, col, player) {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r][col] === 0) {
      const nb = board.map(row => row.slice());
      nb[r][col] = player;
      return { board: nb, row: r };
    }
  }
  return null;
}

export function isFull(board) {
  return board[0].every(v => v !== 0);
}

const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

/** 마지막 수가 만든 4개 연결을 찾습니다. 없으면 null */
export function findWin(board, player) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (board[r][c] !== player) continue;
      for (const [dr, dc] of DIRS) {
        const cells = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || board[rr][cc] !== player) break;
          cells.push([rr, cc]);
        }
        if (cells.length === 4) return cells;
      }
    }
  }
  return null;
}

export function legalColumns(board) {
  const cols = [];
  for (let c = 0; c < COLS; c++) if (board[0][c] === 0) cols.push(c);
  return cols;
}

function scoreWindow(cells, player) {
  const opp = 3 - player;
  let mine = 0;
  let theirs = 0;
  for (const v of cells) {
    if (v === player) mine++;
    else if (v === opp) theirs++;
  }
  if (mine && theirs) return 0;
  if (mine === 3) return 60;
  if (mine === 2) return 8;
  if (mine === 1) return 1;
  if (theirs === 3) return -80;
  if (theirs === 2) return -8;
  if (theirs === 1) return -1;
  return 0;
}

export function evaluate(board, player) {
  let score = 0;
  // 가운데 열 선호
  for (let r = 0; r < ROWS; r++) {
    if (board[r][3] === player) score += 6;
    else if (board[r][3] === 3 - player) score -= 6;
  }
  // 가로
  for (let r = 0; r < ROWS; r++) for (let c = 0; c <= COLS - 4; c++) {
    score += scoreWindow([board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]], player);
  }
  // 세로
  for (let c = 0; c < COLS; c++) for (let r = 0; r <= ROWS - 4; r++) {
    score += scoreWindow([board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]], player);
  }
  // 대각선 ↘
  for (let r = 0; r <= ROWS - 4; r++) for (let c = 0; c <= COLS - 4; c++) {
    score += scoreWindow([board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]], player);
  }
  // 대각선 ↗
  for (let r = 3; r < ROWS; r++) for (let c = 0; c <= COLS - 4; c++) {
    score += scoreWindow([board[r][c], board[r - 1][c + 1], board[r - 2][c + 2], board[r - 3][c + 3]], player);
  }
  return score;
}

function negamax(board, player, depth, alpha, beta) {
  if (findWin(board, player)) return 100000 + depth * 100;
  if (findWin(board, 3 - player)) return -100000 - depth * 100;
  if (isFull(board)) return 0;
  if (depth <= 0) return evaluate(board, player);
  const cols = legalColumns(board).sort((a, b) => Math.abs(3 - a) - Math.abs(3 - b));
  let best = -Infinity;
  for (const c of cols) {
    const next = drop(board, c, player);
    if (!next) continue;
    const value = -negamax(next.board, 3 - player, depth - 1, -beta, -alpha);
    if (value > best) best = value;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function aiColumn(board, player, level = 'medium') {
  const cols = legalColumns(board);
  if (!cols.length) return null;
  // 이길 수 있으면 바로 이김
  for (const c of cols) {
    const next = drop(board, c, player);
    if (next && findWin(next.board, player)) return c;
  }
  // 상대가 이길 자리를 막음 (쉬움은 50% 확률로 놓침)
  for (const c of cols) {
    const next = drop(board, c, 3 - player);
    if (next && findWin(next.board, 3 - player)) {
      if (level !== 'easy' || Math.random() < 0.6) return c;
    }
  }
  if (level === 'easy') return cols[Math.floor(Math.random() * cols.length)];
  const depth = level === 'hard' ? 6 : 4;
  const ordered = cols.slice().sort((a, b) => Math.abs(3 - a) - Math.abs(3 - b));
  let best = -Infinity;
  let pick = ordered[0];
  for (const c of ordered) {
    const next = drop(board, c, player);
    if (!next) continue;
    const value = -negamax(next.board, 3 - player, depth - 1, -Infinity, Infinity);
    if (value > best) { best = value; pick = c; }
  }
  return pick;
}

/* ---------------- 화면 ---------------- */

const ui = { board: null, turn: P1, level: 'medium', mode: 'ai', matchId: '', busy: false, over: false };
let accessAllowed = false;
const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));
const humanTurn = () => ui.mode === 'local' || ui.turn === P1;

function setStatus(text) {
  const el = $('cg-status');
  if (el) el.textContent = text;
}

function newGame() {
  if (!accessAllowed) return;
  ui.board = createBoard();
  ui.turn = P1;
  ui.over = false;
  ui.busy = false;
  ui.matchId = newMatchId();
  render();
  setStatus('빨강(나)부터 시작합니다. 열을 눌러 떨어뜨리세요.');
}

function render(lastMove = null) {
  if (!$('board')) return;
  const boardEl = $('board');
  boardEl.innerHTML = '';
  const cols = ui.over || !humanTurn() ? [] : legalColumns(ui.board);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'c4-cell';
    const v = ui.board[r][c];
    if (v) {
      const disc = document.createElement('span');
      disc.className = `cg-disc ${v === P1 ? 'c4-p1' : 'c4-p2'}`;
      if (lastMove && lastMove.row === r && lastMove.col === c) disc.classList.add('c4-drop');
      cell.append(disc);
    }
    cell.disabled = !cols.includes(c);
    cell.setAttribute('aria-label', `${r + 1}행 ${c + 1}열 ${v ? (v === P1 ? '빨강' : '노랑') : '빈 칸'}`);
    cell.addEventListener('click', () => playColumn(c));
    boardEl.append(cell);
  }
  $('red-count').textContent = String(ui.board.flat().filter(v => v === P1).length);
  $('yellow-count').textContent = String(ui.board.flat().filter(v => v === P2).length);
}

function playColumn(col) {
  if (ui.over || ui.busy || !humanTurn()) return;
  const res = drop(ui.board, col, ui.turn);
  if (!res) {
    toast('이 열은 가득 찼어요.', 'err');
    return;
  }
  ui.board = res.board;
  const win = findWin(ui.board, ui.turn);
  const mover = ui.turn;
  render({ row: res.row, col });
  if (win) { finish(mover); return; }
  if (isFull(ui.board)) { finish(0); return; }
  ui.turn = 3 - mover;
  setStatus(`${ui.mode === 'local' ? (ui.turn === P1 ? '빨강' : '노랑') : 'AI'} 차례예요.`);
  if (ui.mode === 'ai' && ui.turn === P2) scheduleAi();
  else render();
}

function scheduleAi() {
  ui.busy = true;
  render();
  setTimeout(() => {
    const col = aiColumn(ui.board, P2, ui.level);
    ui.busy = false;
    if (col == null) { finish(0); return; }
    const res = drop(ui.board, col, P2);
    ui.board = res.board;
    const win = findWin(ui.board, P2);
    render({ row: res.row, col });
    if (win) { finish(P2); return; }
    if (isFull(ui.board)) { finish(0); return; }
    ui.turn = P1;
    setStatus('내 차례예요. 열을 눌러 떨어뜨리세요.');
    render();
  }, 420);
}

function finish(winner) {
  ui.over = true;
  render();
  const mode = ui.mode === 'local' ? 'local' : `ai_${ui.level}`;
  let outcome;
  let title;
  if (!winner) {
    outcome = 'draw';
    title = '무승부!';
  } else if (ui.mode === 'local') {
    outcome = 'win';
    title = `${winner === P1 ? '빨강' : '노랑'} 승리!`;
  } else {
    outcome = winner === P1 ? 'win' : 'lose';
    title = winner === P1 ? '사목 승리! 🎉' : '아쉬워요, 패배';
  }
  setStatus(title);
  const filled = ui.board.flat().filter(Boolean).length;
  showResult({
    title,
    sub: `${filled}개의 돌을 놓았어요.`,
    icon: outcome === 'win' ? '🔴' : outcome === 'draw' ? '🤝' : '🟡',
    game: 'connect4',
    mode,
    outcome,
    matchId: ui.matchId,
    restartLabel: '새 게임',
    onRestart: newGame
  });
}

/* 85: 사목 임시 개발자 전용 잠금 — 게임 보드·플레이·보상 요청을 모두 막습니다. */
function showDeveloperOnlyGate() {
  accessAllowed = false;
  const gate = $('connect4-gate');
  if (gate) {
    const message = $('connect4-gate-message');
    if (message) message.textContent = CONNECT4_DEV_ONLY_MESSAGE;
    gate.classList.remove('hidden');
  }
  const layout = $('connect4-layout');
  if (layout) layout.classList.add('hidden');
  const board = $('board');
  if (board) board.innerHTML = '';
  const newBtn = $('new-game');
  if (newBtn) {
    newBtn.disabled = true;
    newBtn.setAttribute('aria-disabled', 'true');
  }
  document.querySelectorAll('[data-level], [data-mode]').forEach(btn => { btn.disabled = true; });
  const rewardNote = $('reward-note');
  if (rewardNote) rewardNote.textContent = '';
  setStatus(CONNECT4_DEV_ONLY_MESSAGE);
}

async function init() {
  if (!$('board')) return;
  let allowed = false;
  try {
    allowed = await isConnect4Developer();
  } catch {
    allowed = false;
  }
  if (!allowed) {
    showDeveloperOnlyGate();
    return;
  }
  accessAllowed = true;
  const gate = $('connect4-gate');
  if (gate) gate.classList.add('hidden');
  const layout = $('connect4-layout');
  if (layout) layout.classList.remove('hidden');
  $('new-game').addEventListener('click', newGame);
  document.querySelectorAll('[data-level]').forEach(btn => btn.addEventListener('click', () => {
    ui.level = btn.dataset.level;
    ui.mode = 'ai';
    document.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', 'false'));
    newGame();
  }));
  document.querySelectorAll('[data-mode]').forEach(btn => btn.addEventListener('click', () => {
    ui.mode = btn.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    newGame();
  }));
  mountRewardNote('reward-note', 'connect4', 'ai_medium');
  newGame();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

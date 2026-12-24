// 오델로(리버시) — 8×8, 유효 위치 표시, AI 3단계 + 로컬 2인
import { showResult, newMatchId, toast, mountRewardNote } from '../classic-rewards.js?v=20261224balance1';

const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const N = 8;
const P1 = 1; // 흑
const P2 = 2; // 백

/* ---------------- 순수 게임 규칙 ---------------- */

export function initialBoard() {
  const b = Array.from({ length: N }, () => Array(N).fill(0));
  b[3][3] = P2; b[4][4] = P2;
  b[3][4] = P1; b[4][3] = P1;
  return b;
}

export function flipsFor(board, player, r, c) {
  if (r < 0 || r >= N || c < 0 || c >= N || board[r][c] !== 0) return [];
  const opp = 3 - player;
  const out = [];
  for (const [dr, dc] of DIRS) {
    let rr = r + dr;
    let cc = c + dc;
    const line = [];
    while (rr >= 0 && rr < N && cc >= 0 && cc < N && board[rr][cc] === opp) {
      line.push([rr, cc]);
      rr += dr;
      cc += dc;
    }
    if (line.length && rr >= 0 && rr < N && cc >= 0 && cc < N && board[rr][cc] === player) out.push(...line);
  }
  return out;
}

export function legalMoves(board, player) {
  const moves = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (flipsFor(board, player, r, c).length) moves.push([r, c]);
  return moves;
}

export function applyMove(board, player, r, c) {
  const nb = board.map(row => row.slice());
  const flips = flipsFor(board, player, r, c);
  nb[r][c] = player;
  for (const [rr, cc] of flips) nb[rr][cc] = player;
  return nb;
}

export function countDiscs(board) {
  let black = 0;
  let white = 0;
  for (const row of board) for (const v of row) {
    if (v === P1) black++;
    else if (v === P2) white++;
  }
  return { black, white };
}

const WEIGHTS = [
  [120, -20, 20, 5, 5, 20, -20, 120],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [120, -20, 20, 5, 5, 20, -20, 120]
];

export function evaluate(board, player) {
  const opp = 3 - player;
  let score = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (board[r][c] === player) score += WEIGHTS[r][c];
    else if (board[r][c] === opp) score -= WEIGHTS[r][c];
  }
  score += 4 * (legalMoves(board, player).length - legalMoves(board, opp).length);
  return score;
}

function negamax(board, player, depth, alpha, beta) {
  const moves = legalMoves(board, player);
  if (!moves.length) {
    if (!legalMoves(board, 3 - player).length) {
      const { black, white } = countDiscs(board);
      const diff = player === P1 ? black - white : white - black;
      return diff * 1000;
    }
    return -negamax(board, 3 - player, depth, -beta, -alpha);
  }
  if (depth <= 0) return evaluate(board, player);
  let best = -Infinity;
  for (const [r, c] of moves) {
    const value = -negamax(applyMove(board, player, r, c), 3 - player, depth - 1, -beta, -alpha);
    if (value > best) best = value;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function aiChooseMove(board, player, level = 'medium') {
  const moves = legalMoves(board, player);
  if (!moves.length) return null;
  if (level === 'easy') return moves[Math.floor(Math.random() * moves.length)];
  const depth = level === 'hard' ? 4 : 2;
  let best = -Infinity;
  let pick = moves[0];
  for (const [r, c] of moves) {
    const value = -negamax(applyMove(board, player, r, c), 3 - player, depth - 1, -Infinity, Infinity);
    if (value > best) { best = value; pick = [r, c]; }
  }
  return pick;
}

/* ---------------- 화면 ---------------- */

const ui = {
  board: null, turn: P1, level: 'medium', mode: 'ai',
  matchId: '', busy: false, over: false, passed: false, myColor: P1
};
const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));
/** 지금 사람이 둘 차례인지 (로컬 2인은 항상 사람 차례) */
const humanTurn = () => ui.mode === 'local' || ui.turn === ui.myColor;

function setStatus(text) {
  const el = $('cg-status');
  if (el) el.textContent = text;
}

function newGame() {
  ui.board = initialBoard();
  ui.turn = P1;
  ui.over = false;
  ui.busy = false;
  ui.passed = false;
  ui.matchId = newMatchId();
  render();
  updateStatus();
  maybePass();
}

function render() {
  if (!$('board')) return;
  const boardEl = $('board');
  boardEl.innerHTML = '';
  const legal = ui.over ? [] : legalMoves(ui.board, ui.turn);
  const legalKeys = new Set(legal.map(([r, c]) => `${r},${c}`));
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cg-cell ot-cell';
    cell.dataset.r = String(r);
    cell.dataset.c = String(c);
    const v = ui.board[r][c];
    if (v) {
      const disc = document.createElement('span');
      disc.className = `cg-disc ${v === P1 ? 'p1' : 'p2'}`;
      cell.append(disc);
    } else if (legalKeys.has(`${r},${c}`) && humanTurn()) {
      const dot = document.createElement('span');
      dot.className = 'cg-disc legal';
      cell.append(dot);
    }
    const canPlay = !ui.over && legalKeys.has(`${r},${c}`) && humanTurn();
    cell.disabled = !canPlay;
    cell.setAttribute('aria-label', `${String.fromCharCode(65 + r)}${c + 1} ${v ? (v === P1 ? '흑' : '백') : '빈 칸'}${canPlay ? ' 놓을 수 있음' : ''}`);
    cell.addEventListener('click', () => play(r, c));
    boardEl.append(cell);
  }
  const { black, white } = countDiscs(ui.board);
  $('black-count').textContent = String(black);
  $('white-count').textContent = String(white);
  updateStatus();
}

function updateStatus() {
  if (ui.over) return;
  const { black, white } = countDiscs(ui.board);
  const legal = legalMoves(ui.board, ui.turn);
  const who = ui.mode === 'local' ? (ui.turn === P1 ? '흑' : '백') : (ui.turn === ui.myColor ? '나' : 'AI');
  setStatus(`${who} 차례 · 흑 ${black} : 백 ${white} · 둘 수 있는 곳 ${legal.length}개`);
}

function play(r, c) {
  if (ui.over || ui.busy) return;
  if (!humanTurn()) return;
  if (!flipsFor(ui.board, ui.turn, r, c).length) {
    toast('여기에는 놓을 수 없어요.', 'err');
    return;
  }
  const mover = ui.turn;
  ui.board = applyMove(ui.board, mover, r, c);
  ui.turn = 3 - mover;
  render();
  if (checkEnd()) return;
  maybePass();
}

function maybePass() {
  if (ui.over) return;
  if (legalMoves(ui.board, ui.turn).length) {
    if (ui.mode === 'ai' && ui.turn !== ui.myColor) scheduleAi();
    else render();
    return;
  }
  // 둘 곳이 없으면 자동 패스
  const other = 3 - ui.turn;
  if (!legalMoves(ui.board, other).length) {
    finish();
    return;
  }
  ui.turn = other;
  const who = ui.mode === 'local' ? (ui.turn === P1 ? '흑' : '백') : (ui.turn === ui.myColor ? '나' : 'AI');
  setStatus(`${who}는 둘 곳이 없어 차례를 넘겼어요.`);
  render();
  if (ui.mode === 'ai' && ui.turn !== ui.myColor) scheduleAi();
}

function scheduleAi() {
  if (ui.over) return;
  ui.busy = true;
  render();
  setTimeout(() => {
    const move = aiChooseMove(ui.board, ui.turn, ui.level);
    ui.busy = false;
    if (!move) { maybePass(); return; }
    ui.board = applyMove(ui.board, ui.turn, move[0], move[1]);
    ui.turn = 3 - ui.turn;
    render();
    if (checkEnd()) return;
    maybePass();
  }, 460);
}

function checkEnd() {
  if (legalMoves(ui.board, P1).length || legalMoves(ui.board, P2).length) return false;
  finish();
  return true;
}

function finish() {
  ui.over = true;
  render();
  const { black, white } = countDiscs(ui.board);
  const mode = ui.mode === 'local' ? 'local' : `ai_${ui.level}`;
  let outcome;
  let title;
  if (ui.mode === 'local') {
    outcome = black === white ? 'draw' : 'win';
    title = black === white ? '무승부!' : `${black > white ? '흑' : '백'} 승리!`;
  } else {
    const mine = ui.myColor === P1 ? black : white;
    const theirs = ui.myColor === P1 ? white : black;
    outcome = mine === theirs ? 'draw' : mine > theirs ? 'win' : 'lose';
    title = outcome === 'win' ? '오델로 승리! 🎉' : outcome === 'draw' ? '무승부' : '아쉬워요, 패배';
  }
  setStatus(`대국 종료 · 흑 ${black} : 백 ${white}`);
  showResult({
    title,
    sub: `흑 ${black} : 백 ${white}`,
    icon: outcome === 'win' ? '⚫' : outcome === 'draw' ? '🤝' : '⚪',
    game: 'othello',
    mode,
    outcome,
    matchId: ui.matchId,
    restartLabel: '새 대국',
    onRestart: newGame
  });
}

function init() {
  if (!$('board')) return;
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
  mountRewardNote('reward-note', 'othello', 'ai_medium');
  newGame();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

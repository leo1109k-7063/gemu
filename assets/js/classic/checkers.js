// 체커 — 8×8, 연속 점프와 킹 승급, AI 3단계 + 로컬 2인
import { showResult, newMatchId, toast, mountRewardNote } from '../classic-rewards.js?v=20261224balance1';

const P1 = 1; // 아래쪽 검은 말(나)
const P2 = 2; // 위쪽 흰 말(AI)
const DIRS4 = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const inb = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const isDark = (r, c) => (r + c) % 2 === 1;

/* ---------------- 순수 게임 규칙 ---------------- */

export function initialBoard() {
  const b = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (!isDark(r, c)) continue;
    if (r <= 2) b[r][c] = { p: P2, king: false };
    else if (r >= 5) b[r][c] = { p: P1, king: false };
  }
  return b;
}

function forwardDirs(p) {
  return p === P1 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
}

export function pieceMoves(board, r, c) {
  const pc = board[r]?.[c];
  if (!pc) return [];
  const dirs = pc.king ? DIRS4 : forwardDirs(pc.p);
  const moves = [];
  for (const [dr, dc] of dirs) {
    const r1 = r + dr; const c1 = c + dc;
    if (!inb(r1, c1)) continue;
    if (!board[r1][c1]) {
      moves.push({ from: [r, c], to: [r1, c1], capture: null });
    } else if (board[r1][c1].p !== pc.p) {
      const r2 = r + dr * 2; const c2 = c + dc * 2;
      if (inb(r2, c2) && !board[r2][c2]) moves.push({ from: [r, c], to: [r2, c2], capture: [r1, c1] });
    }
  }
  return moves;
}

/** 그 진영의 이번 차례 합법 수 (잡을 수 있으면 잡기만) */
export function allMoves(board, player) {
  const caps = [];
  const normal = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (board[r][c]?.p !== player) continue;
    for (const m of pieceMoves(board, r, c)) (m.capture ? caps : normal).push(m);
  }
  return caps.length ? caps : normal;
}

export function applyMove(board, move) {
  const nb = board.map(row => row.slice());
  const piece = { ...nb[move.from[0]][move.from[1]] };
  nb[move.from[0]][move.from[1]] = null;
  nb[move.to[0]][move.to[1]] = piece;
  if (move.capture) nb[move.capture[0]][move.capture[1]] = null;
  let promoted = false;
  const lastRow = piece.p === P1 ? 0 : 7;
  if (!piece.king && move.to[0] === lastRow) {
    piece.king = true;
    promoted = true;
  }
  return { board: nb, promoted, piece };
}

/** 한 차례에 가능한 모든 수 순서(연속 점프 포함) */
export function expandTurns(board, player) {
  const turns = [];
  const rec = (b, move, path) => {
    const res = applyMove(b, move);
    const nextPath = [...path, move];
    if (move.capture && !res.promoted) {
      const more = pieceMoves(res.board, move.to[0], move.to[1]).filter(m => m.capture);
      if (more.length) {
        for (const m of more) rec(res.board, m, nextPath);
        return;
      }
    }
    turns.push({ board: res.board, moves: nextPath, captured: nextPath.filter(m => m.capture).length, promoted: res.promoted });
  };
  for (const m of allMoves(board, player)) rec(board, m, []);
  return turns;
}

export function countPieces(board) {
  let p1 = 0;
  let p2 = 0;
  let k1 = 0;
  let k2 = 0;
  for (const row of board) for (const pc of row) {
    if (!pc) continue;
    if (pc.p === P1) { p1++; if (pc.king) k1++; }
    else { p2++; if (pc.king) k2++; }
  }
  return { p1, p2, k1, k2 };
}

export function evaluate(board, player) {
  const { p1, p2, k1, k2 } = countPieces(board);
  let score = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const pc = board[r][c];
    if (!pc) continue;
    const val = (pc.king ? 175 : 100) + (pc.p === P1 ? (7 - r) * 4 : r * 4);
    score += pc.p === player ? val : -val;
  }
  score += player === P1 ? (p1 - p2) * 3 : (p2 - p1) * 3;
  score += player === P1 ? (k1 - k2) * 20 : (k2 - k1) * 20;
  return score;
}

function negamax(board, player, depth, alpha, beta) {
  const turns = expandTurns(board, player);
  if (!turns.length) return -99999 - depth;
  if (depth <= 0) return evaluate(board, player);
  let best = -Infinity;
  for (const t of turns) {
    const value = -negamax(t.board, 3 - player, depth - 1, -beta, -alpha);
    if (value > best) best = value;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function aiChooseTurn(board, player, level = 'medium') {
  const turns = expandTurns(board, player);
  if (!turns.length) return null;
  if (level === 'easy') return turns[Math.floor(Math.random() * turns.length)];
  const depth = level === 'hard' ? 4 : 2;
  let best = -Infinity;
  let pick = turns[0];
  for (const t of turns) {
    const value = -negamax(t.board, 3 - player, depth - 1, -Infinity, Infinity);
    if (value > best) { best = value; pick = t; }
  }
  return pick;
}

/* ---------------- 화면 ---------------- */

const ui = { board: null, turn: P1, level: 'medium', mode: 'ai', matchId: '', busy: false, over: false, selected: null, chain: null };
const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));
const humanTurn = () => ui.mode === 'local' || ui.turn === P1;

function setStatus(text) {
  const el = $('cg-status');
  if (el) el.textContent = text;
}

function newGame() {
  ui.board = initialBoard();
  ui.turn = P1;
  ui.over = false;
  ui.busy = false;
  ui.selected = null;
  ui.chain = null;
  ui.matchId = newMatchId();
  render();
  setStatus('검은 말(나)부터 시작합니다. 말을 눌러 이동하세요.');
}

function movesForSelection() {
  if (!ui.selected) return [];
  const [r, c] = ui.selected;
  const all = allMoves(ui.board, ui.turn);
  return all.filter(m => m.from[0] === r && m.from[1] === c);
}

function render() {
  if (!$('board')) return;
  const boardEl = $('board');
  boardEl.innerHTML = '';
  const moves = ui.mode === 'local' || ui.turn === P1 ? movesForSelection() : [];
  const destKeys = new Set(moves.map(m => `${m.to[0]},${m.to[1]}`));
  const movable = new Set();
  if (!ui.over && humanTurn()) {
    for (const m of allMoves(ui.board, ui.turn)) movable.add(`${m.from[0]},${m.from[1]}`);
  }
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = `ck-cell${isDark(r, c) ? ' dark' : ''}`;
    const pc = ui.board[r][c];
    if (pc) {
      const piece = document.createElement('span');
      piece.className = `ck-piece ${pc.p === P1 ? 'p1' : 'p2'}${pc.king ? ' king' : ''}`;
      if (ui.selected && ui.selected[0] === r && ui.selected[1] === c) piece.classList.add('sel');
      if (movable.has(`${r},${c}`)) piece.classList.add('movable');
      cell.append(piece);
    } else if (destKeys.has(`${r},${c}`)) {
      const dot = document.createElement('span');
      dot.className = 'ck-dest';
      cell.append(dot);
    }
    cell.disabled = !isDark(r, c) || ui.over || !humanTurn();
    cell.setAttribute('aria-label', `${r + 1}행 ${c + 1}열${pc ? (pc.p === P1 ? ' 검은 말' : ' 흰 말') + (pc.king ? ' 킹' : '') : ' 빈 칸'}`);
    cell.addEventListener('click', () => onCell(r, c));
    boardEl.append(cell);
  }
  const { p1, p2 } = countPieces(ui.board);
  $('my-count').textContent = String(ui.mode === 'local' ? p1 : p1);
  $('ai-count').textContent = String(p2);
  $('my-label').textContent = ui.mode === 'local' ? '검은 말' : '내 말';
  $('ai-label').textContent = ui.mode === 'local' ? '흰 말' : 'AI 말';
}

function onCell(r, c) {
  if (ui.over || ui.busy || !humanTurn()) return;
  const pc = ui.board[r][c];
  if (pc && pc.p === ui.turn) {
    if (ui.chain && !(ui.chain[0] === r && ui.chain[1] === c)) {
      toast('연속 점프 중에는 같은 말로 계속 뛰어야 해요.', 'err');
      return;
    }
    const hasMove = allMoves(ui.board, ui.turn).some(m => m.from[0] === r && m.from[1] === c);
    if (!hasMove) {
      toast('이 말은 지금 움직일 수 없어요. 잡을 수 있는 말이 있으면 먼저 잡아야 해요.', 'err');
    }
    ui.selected = [r, c];
    render();
    return;
  }
  if (!ui.selected) return;
  const move = movesForSelection().find(m => m.to[0] === r && m.to[1] === c);
  if (!move) return;
  applyUserMove(move);
}

function applyUserMove(move) {
  const res = applyMove(ui.board, move);
  ui.board = res.board;
  ui.selected = null;
  if (move.capture && !res.promoted) {
    const more = pieceMoves(ui.board, move.to[0], move.to[1]).filter(m => m.capture);
    if (more.length) {
      ui.chain = move.to;
      ui.selected = move.to;
      render();
      setStatus('연속 점프! 같은 말로 한 번 더 뛰세요.');
      return;
    }
  }
  ui.chain = null;
  endTurn();
}

function endTurn() {
  const next = 3 - ui.turn;
  ui.turn = next;
  if (checkOver()) return;
  render();
  if (ui.mode === 'ai' && ui.turn === P2) {
    setStatus('AI가 생각 중이에요…');
    scheduleAi();
  } else {
    setStatus(ui.mode === 'local' ? `${ui.turn === P1 ? '검은' : '흰'} 말 차례예요.` : '내 차례예요.');
  }
}

function checkOver() {
  const mine = expandTurns(ui.board, P1).length;
  const theirs = expandTurns(ui.board, P2).length;
  const { p1, p2 } = countPieces(ui.board);
  if (!mine && !theirs) { finish(0); return true; }
  if (ui.turn === P1 && !mine) { finish(P2); return true; }
  if (ui.turn === P2 && !theirs) { finish(P1); return true; }
  if (!p1) { finish(P2); return true; }
  if (!p2) { finish(P1); return true; }
  return false;
}

function scheduleAi() {
  ui.busy = true;
  render();
  setTimeout(() => {
    const turn = aiChooseTurn(ui.board, P2, ui.level);
    ui.busy = false;
    if (!turn) { finish(P1); return; }
    ui.board = turn.board;
    ui.turn = P1;
    if (checkOver()) return;
    render();
    setStatus('내 차례예요.');
  }, 520);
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
    title = `${winner === P1 ? '검은' : '흰'} 말 승리!`;
  } else {
    outcome = winner === P1 ? 'win' : 'lose';
    title = winner === P1 ? '체커 승리! 🎉' : '아쉬워요, 패배';
  }
  setStatus(title);
  const { p1, p2 } = countPieces(ui.board);
  showResult({
    title,
    sub: `검은 말 ${p1} : 흰 말 ${p2}`,
    icon: outcome === 'win' ? '⚫' : outcome === 'draw' ? '🤝' : '⚪',
    game: 'checkers',
    mode,
    outcome,
    matchId: ui.matchId,
    restartLabel: '새 게임',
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
  mountRewardNote('reward-note', 'checkers', 'ai_medium');
  newGame();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

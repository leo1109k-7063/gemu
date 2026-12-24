// 배틀쉽 — 10×10, 함대 자동/수동 배치, AI와 교대 포격, 침몰 판정
import { showResult, newMatchId, toast, mountRewardNote } from '../classic-rewards.js?v=20261224balance1';
import { isDevRevealEnabled, setDevRevealBadge } from '../dev-reveal.js?v=65';

const SIZE = 10;
export const SHIPS = [
  { name: '항공모함', size: 5 },
  { name: '전함', size: 4 },
  { name: '순양함', size: 3 },
  { name: '잠수함', size: 3 },
  { name: '구축함', size: 2 }
];
const key = (r, c) => `${r},${c}`;
const inb = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

/* ---------------- 순수 게임 규칙 ---------------- */

export function emptyGrid() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
}

/** 배를 놓을 수 있는지 (grid 는 배 번호를 담습니다) */
export function canPlace(grid, size, r, c, horizontal) {
  for (let i = 0; i < size; i++) {
    const rr = horizontal ? r : r + i;
    const cc = horizontal ? c + i : c;
    if (!inb(rr, cc) || grid[rr][cc] !== null) return false;
  }
  return true;
}

export function placeOnGrid(grid, index, size, r, c, horizontal) {
  for (let i = 0; i < size; i++) {
    const rr = horizontal ? r : r + i;
    const cc = horizontal ? c + i : c;
    grid[rr][cc] = index;
  }
  return grid;
}

export function randomFleet(rnd = Math.random) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const grid = emptyGrid();
    let ok = true;
    for (let i = 0; i < SHIPS.length; i++) {
      let placed = false;
      for (let t = 0; t < 300 && !placed; t++) {
        const horizontal = rnd() < 0.5;
        const r = Math.floor(rnd() * SIZE);
        const c = Math.floor(rnd() * SIZE);
        if (canPlace(grid, SHIPS[i].size, r, c, horizontal)) {
          placeOnGrid(grid, i, SHIPS[i].size, r, c, horizontal);
          placed = true;
        }
      }
      if (!placed) { ok = false; break; }
    }
    if (ok) return grid;
  }
  return emptyGrid();
}

/** grid 위에서 배 i가 모두 맞았는지 */
export function shipCells(grid, index) {
  const cells = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c] === index) cells.push([r, c]);
  return cells;
}

export function fireAt(grid, shots, r, c) {
  if (shots[r][c] !== null) return { result: 'already' };
  const shipIndex = grid[r][c];
  if (shipIndex === null) {
    shots[r][c] = 'miss';
    return { result: 'miss' };
  }
  shots[r][c] = 'hit';
  const cells = shipCells(grid, shipIndex);
  const sunk = cells.every(([rr, cc]) => shots[rr][cc] === 'hit');
  if (sunk) for (const [rr, cc] of cells) shots[rr][cc] = 'sunk';
  return { result: sunk ? 'sunk' : 'hit', shipIndex };
}

export function fleetSunk(grid, shots) {
  for (let i = 0; i < SHIPS.length; i++) {
    const cells = shipCells(grid, i);
    if (!cells.every(([r, c]) => shots[r][c] === 'hit' || shots[r][c] === 'sunk')) return false;
  }
  return true;
}

export function createAI() {
  return { shots: emptyGrid(), queue: [], hits: [] };
}

/** 맞은 칸을 중심으로 다음에 노릴 칸을 정합니다. */
export function aiRegisterHit(ai, r, c, sunk) {
  if (sunk) {
    ai.queue = [];
    ai.hits = [];
    return;
  }
  ai.hits.push([r, c]);
  const alignedRows = ai.hits.filter(([rr]) => rr === r);
  const alignedCols = ai.hits.filter(([, cc]) => cc === c);
  const push = (rr, cc) => {
    if (inb(rr, cc) && ai.shots[rr][cc] === null) ai.queue.push([rr, cc]);
  };
  if (alignedRows.length >= 2) {
    const cols = alignedRows.map(h => h[1]);
    ai.queue = [];
    push(r, Math.min(...cols) - 1);
    push(r, Math.max(...cols) + 1);
    return;
  }
  if (alignedCols.length >= 2) {
    const rows = alignedCols.map(h => h[0]);
    ai.queue = [];
    push(Math.min(...rows) - 1, c);
    push(Math.max(...rows) + 1, c);
    return;
  }
  for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) push(r + dr, c + dc);
}

/** AI 포격 위치 선택 — 맞은 칸 주변을 우선 탐색하고, 없으면 체커판 모양으로 훑습니다. */
export function aiPick(ai, difficulty = 'medium') {
  if (difficulty !== 'easy') {
    while (ai.queue.length) {
      const [r, c] = ai.queue.shift();
      if (inb(r, c) && ai.shots[r][c] === null) return [r, c];
    }
  }
  const even = [];
  const rest = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    if (ai.shots[r][c] !== null) continue;
    if ((r + c) % 2 === 0) even.push([r, c]);
    else rest.push([r, c]);
  }
  const pool = difficulty === 'hard' ? (even.length ? even : rest) : even.concat(rest);
  if (!pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/* ---------------- 화면 ---------------- */

const ui = {
  phase: 'place', turn: 'player', matchId: '', busy: false,
  myGrid: null, myShots: null, aiGrid: null, ai: null,
  placing: 0, horizontal: true, level: 'medium', over: false
};
const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));

function newGame() {
  ui.phase = 'place';
  ui.turn = 'player';
  ui.busy = false;
  ui.over = false;
  ui.myGrid = emptyGrid();
  ui.myShots = emptyGrid();
  ui.aiGrid = randomFleet();
  ui.ai = createAI();
  ui.placing = 0;
  ui.horizontal = true;
  ui.matchId = newMatchId();
  render();
  setStatus('함대를 배치하세요. 배를 고른 뒤 판을 누르면 놓입니다. 자동 배치도 쓸 수 있어요.');
}

function setStatus(text) {
  const el = $('cg-status');
  if (el) el.textContent = text;
}

function render() {
  if (!$('my-board')) return;
  // 개발자 계정 + 설정 ON 일 때만 적 함선 위치를 점선으로 보여 줍니다.
  // 명중·침몰 판정과 게임 규칙은 그대로입니다.
  const revealEnemyShips = isDevRevealEnabled('battleship');
  renderBoard($('my-board'), ui.myGrid, ui.ai.shots, { own: true });
  renderBoard($('enemy-board'), ui.aiGrid, ui.myShots, { own: false, revealShips: revealEnemyShips });
  setDevRevealBadge(revealEnemyShips);
  renderShipList();
  updateStats();
  $('start-battle').disabled = ui.phase !== 'place' || ui.myGrid.flat().filter(v => v !== null).length < SHIPS.reduce((n, s) => n + s.size, 0);
  $('rotate').disabled = ui.phase !== 'place';
  $('auto-place').disabled = ui.phase !== 'place';
}

function renderBoard(boardEl, grid, shots, { own, revealShips = false }) {
  boardEl.innerHTML = '';
  boardEl.classList.toggle('bs-grid', true);
  if (!own) boardEl.classList.add('bs-enemy');
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'bs-cell';
    const shot = shots?.[r]?.[c];
    let devRevealed = false;
    if (own) {
      if (grid[r][c] !== null) cell.classList.add('ship');
      if (shot === 'hit') cell.classList.add('hit');
      if (shot === 'sunk') { cell.classList.add('hit', 'sunk'); }
      if (shot === 'miss') cell.classList.add('miss');
    } else {
      if (shot === 'hit') cell.classList.add('hit');
      else if (shot === 'sunk') cell.classList.add('hit', 'sunk');
      else if (shot === 'miss') cell.classList.add('miss');
      else if (grid[r][c] !== null) {
        if (fleetSunk(ui.aiGrid, ui.myShots)) cell.classList.add('ship');
        else if (revealShips) {
          // 아직 맞히지 않은 적 함선 — 개발자 디버그 표시
          cell.classList.add('dev-ship');
          cell.dataset.devReveal = 'battleship';
          devRevealed = true;
        }
      }
    }
    cell.setAttribute('aria-label', `${String.fromCharCode(65 + r)}${c + 1}${shot === 'hit' || shot === 'sunk' ? ' 명중' : shot === 'miss' ? ' 빗나감' : ''}${devRevealed ? ' 적 함선(개발자 공개)' : ''}`);
    cell.addEventListener('click', () => onCell(r, c, own));
    boardEl.append(cell);
  }
}

function renderShipList() {
  const list = $('ship-list');
  if (!list) return;
  list.innerHTML = '';
  const placedByIndex = SHIPS.map((ship, i) => shipCells(ui.myGrid, i).length === ship.size);
  SHIPS.forEach((ship, i) => {
    const li = document.createElement('li');
    li.className = 'bs-ship' + (ui.placing === i ? ' active' : '') + (placedByIndex[i] ? ' placed' : '');
    li.innerHTML = `<span>${ship.name}</span><span class="bs-ship-size">${'■'.repeat(ship.size)}</span>`;
    if (placedByIndex[i]) li.insertAdjacentHTML('beforeend', '<span class="bs-ship-ok">배치 완료</span>');
    li.addEventListener('click', () => {
      if (ui.phase !== 'place') return;
      ui.placing = i;
      render();
    });
    list.append(li);
  });
}

function isShipSunk(grid, shots, index, size) {
  const cells = shipCells(grid, index);
  if (cells.length !== size) return false;
  return cells.every(([r, c]) => shots[r][c] === 'hit' || shots[r][c] === 'sunk');
}

function updateStats() {
  const mySunk = SHIPS.filter((ship, i) => isShipSunk(ui.myGrid, ui.ai.shots, i, ship.size)).length;
  const enemySunk = SHIPS.filter((ship, i) => isShipSunk(ui.aiGrid, ui.myShots, i, ship.size)).length;
  $('enemy-sunk').textContent = `${enemySunk} / ${SHIPS.length}`;
  $('my-sunk').textContent = `${mySunk} / ${SHIPS.length}`;
  $('shot-count').textContent = String(ui.myShots.flat().filter(v => v !== null).length);
}

function onCell(r, c, own) {
  if (ui.phase === 'place' && own) {
    tryPlace(r, c);
    return;
  }
  if (ui.phase !== 'battle' || ui.turn !== 'player' || ui.busy || own) return;
  shoot(r, c);
}

function tryPlace(r, c) {
  const index = ui.placing;
  const ship = SHIPS[index];
  if (!ship) return;
  const existing = shipCells(ui.myGrid, index);
  if (existing.length) {
    toast('이미 배치한 배예요. 다른 배를 고르세요.', 'err');
    return;
  }
  if (!canPlace(ui.myGrid, ship.size, r, c, ui.horizontal)) {
    toast('여기에는 놓을 수 없어요. 자리를 바꿔 보세요.', 'err');
    return;
  }
  placeOnGrid(ui.myGrid, index, ship.size, r, c, ui.horizontal);
  const next = SHIPS.findIndex((s, i) => i > index && shipCells(ui.myGrid, i).length !== s.size);
  ui.placing = next >= 0 ? next : index;
  render();
  if (ui.myGrid.flat().filter(v => v !== null).length === 17) {
    setStatus('배치 완료! 전투 시작을 누르세요.');
  }
}

function autoPlace() {
  ui.myGrid = randomFleet();
  render();
  setStatus('함대를 자동으로 배치했어요. 마음에 들지 않으면 다시 눌러 보세요.');
}

function startBattle() {
  if (ui.phase !== 'place') return;
  ui.phase = 'battle';
  ui.turn = 'player';
  render();
  setStatus('전투 시작! 적 함대를 포격하세요.');
}

function shoot(r, c) {
  if (ui.myShots[r][c] !== null) {
    toast('이미 포격한 칸이에요.', 'err');
    return;
  }
  const res = fireAt(ui.aiGrid, ui.myShots, r, c);
  render();
  if (res.result === 'sunk') toast(`침몰! ${SHIPS[res.shipIndex].name}을(를) 격침했어요.`);
  if (fleetSunk(ui.aiGrid, ui.myShots)) {
    finish('win');
    return;
  }
  ui.turn = 'ai';
  ui.busy = true;
  setStatus('AI가 포격할 위치를 고르는 중이에요…');
  setTimeout(() => aiTurn(), 620);
}

function aiTurn() {
  const pick = aiPick(ui.ai, ui.level);
  ui.busy = false;
  if (!pick) { ui.turn = 'player'; render(); return; }
  const [r, c] = pick;
  const res = fireAt(ui.myGrid, ui.ai.shots, r, c);
  if (res.result === 'hit' || res.result === 'sunk') aiRegisterHit(ui.ai, r, c, res.result === 'sunk');
  render();
  if (res.result === 'sunk') toast(`내 ${SHIPS[res.shipIndex].name}이(가) 침몰했어요!`, 'err');
  else if (res.result === 'hit') toast('AI가 맞혔어요!', 'err');
  if (fleetSunk(ui.myGrid, ui.ai.shots)) {
    finish('lose');
    return;
  }
  ui.turn = 'player';
  setStatus('내 차례예요. 적 함대를 포격하세요.');
  render();
}

function finish(outcome) {
  ui.over = true;
  ui.phase = 'over';
  render();
  const shots = ui.myShots.flat().filter(v => v !== null).length;
  setStatus(outcome === 'win' ? '적 함대를 모두 격침했어요!' : '내 함대가 모두 침몰했어요.');
  showResult({
    title: outcome === 'win' ? '배틀쉽 승리! 🎉' : '아쉬워요, 패배',
    sub: `${shots}번의 포격 · ${SHIPS.length}척 중 ${outcome === 'win' ? SHIPS.length : 0}척 격침`,
    icon: outcome === 'win' ? '🚢' : '💥',
    game: 'battleship',
    mode: ui.level === 'easy' ? 'ai_easy' : ui.level === 'hard' ? 'ai_hard' : 'ai_medium',
    outcome,
    matchId: ui.matchId,
    restartLabel: '새 게임',
    onRestart: newGame
  });
}

function init() {
  if (!$('my-board')) return;
  $('new-game').addEventListener('click', newGame);
  $('auto-place').addEventListener('click', autoPlace);
  $('rotate').addEventListener('click', () => {
    ui.horizontal = !ui.horizontal;
    $('rotate').textContent = ui.horizontal ? '↔ 지금: 가로 배치' : '↕ 지금: 세로 배치';
    toast(ui.horizontal ? '가로 방향으로 놓습니다.' : '세로 방향으로 놓습니다.');
  });
  $('start-battle').addEventListener('click', startBattle);
  document.querySelectorAll('[data-level]').forEach(btn => btn.addEventListener('click', () => {
    ui.level = btn.dataset.level;
    document.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    newGame();
  }));
  mountRewardNote('reward-note', 'battleship', 'ai_medium');
  newGame();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

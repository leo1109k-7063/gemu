import { LEVELS, Minefield } from './minesweeper-engine.js?v=20261231c4';

const $ = id => document.getElementById(id);
const board = $('mine-board'), viewport = $('mine-scroll');
const recordKey = 'gemu-minesweeper-times-v1';
let game, buttons = [], matchId, focusIndex = 0, clickMode = 'open';
let startedAt = null, finishedAt = null, timer = null;
let best = {};
try {
  const saved = JSON.parse(localStorage.getItem(recordKey) || '{}');
  for (const level of Object.keys(LEVELS)) {
    if (Number.isSafeInteger(saved?.[level]) && saved[level] >= 0) best[level] = saved[level];
  }
} catch {}
const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const timeNow = () => Math.floor(((finishedAt ?? performance.now()) - (startedAt ?? performance.now())) / 1000);
function displayTime() { $('elapsed').textContent = formatTime(startedAt === null ? 0 : Math.max(0, timeNow())); }
function stopTimer() { if (timer !== null) clearInterval(timer); timer = null; }
function startTimer() { startedAt = performance.now(); timer = setInterval(displayTime, 250); }
function records() {
  const list = $('best-times');
  list.replaceChildren();
  for (const [level, info] of Object.entries(LEVELS)) {
    const row = document.createElement('div'), label = document.createElement('dt'), val = document.createElement('dd');
    label.textContent = info.label; val.textContent = best[level] === undefined ? '—' : formatTime(best[level]);
    row.append(label, val); list.append(row);
  }
}
function updateMode(mode) {
  clickMode = mode;
  $('open-mode').setAttribute('aria-pressed', String(mode === 'open'));
  $('flag-mode').setAttribute('aria-pressed', String(mode === 'flag'));
}
function focusCell(i, focus = true) {
  if (!game.valid(i)) return;
  buttons[focusIndex]?.setAttribute('tabindex', '-1');
  focusIndex = i;
  buttons[i].tabIndex = 0;
  if (focus) {
    buttons[i].focus({ preventScroll: true });
    // Only scroll the game viewport, not the whole document.
    const a = buttons[i].getBoundingClientRect(), b = viewport.getBoundingClientRect();
    if (a.left < b.left) viewport.scrollLeft -= b.left - a.left + 8;
    if (a.right > b.right) viewport.scrollLeft += a.right - b.right + 8;
    if (a.top < b.top) viewport.scrollTop -= b.top - a.top + 8;
    if (a.bottom > b.bottom) viewport.scrollTop += a.bottom - b.bottom + 8;
  }
}
function render() {
  const ended = !game.active();
  for (let i = 0; i < game.cells.length; i++) {
    const c = game.cells[i], button = buttons[i];
    let label = '닫힌 칸', text = '', classes = ['mine-cell'];
    button.removeAttribute('data-count');
    if (game.state === 'lost' && i === game.hit) {
      classes.push('is-mine', 'is-hit'); text = '✹'; label = '밟은 지뢰';
    } else if (game.state === 'lost' && c.flag && !c.mine) {
      classes.push('is-wrong'); text = '✕'; label = '잘못 표시한 깃발';
    } else if (c.flag) {
      classes.push('is-flagged'); text = '🚩'; label = '깃발';
    } else if (game.state === 'lost' && c.mine) {
      classes.push('is-mine'); text = '●'; label = '지뢰';
    } else if (c.open) {
      classes.push('is-open'); text = c.count ? String(c.count) : '';
      button.dataset.count = String(c.count);
      label = c.count ? `주변 지뢰 ${c.count}개` : '열린 빈 칸';
    }
    if (button.className !== classes.join(' ')) button.className = classes.join(' ');
    if (button.textContent !== text) button.textContent = text;
    const accessible = `${Math.floor(i / game.cols) + 1}행 ${i % game.cols + 1}열, ${label}`;
    if (button.getAttribute('aria-label') !== accessible) button.setAttribute('aria-label', accessible);
    button.setAttribute('aria-disabled', String(ended));
  }
  $('mine-left').textContent = game.mines - game.flagCount;
  $('progress').textContent = `${game.openCount}/${game.cells.length - game.mines}`;
}
function setFit(on) {
  $('fit-board').checked = on;
  board.classList.toggle('is-fit', on);
  viewport.scrollLeft = 0;
}
function reset(level, confirmAbandon = true) {
  if (confirmAbandon && game?.state === 'playing' && !window.confirm('진행 중인 게임을 포기하고 새 게임을 시작할까요?')) return;
  stopTimer();
  startedAt = null; finishedAt = null;
  game = new Minefield(level);
  matchId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
  focusIndex = 0;
  updateMode('open');
  board.style.setProperty('--cols', game.cols);
  board.dataset.level = level;
  board.setAttribute('aria-label', `${game.label} 지뢰찾기 ${game.rows}행 ${game.cols}열`);
  const fragment = document.createDocumentFragment();
  buttons = game.cells.map((_, i) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'mine-cell'; button.dataset.i = i;
    button.tabIndex = i === 0 ? 0 : -1;
    fragment.append(button); return button;
  });
  board.replaceChildren(fragment);
  for (const button of document.querySelectorAll('[data-level].mine-level')) button.setAttribute('aria-pressed', String(button.dataset.level === level));
  setFit(level === 'easy' && window.innerWidth <= 480);
  $('mine-status').textContent = '첫 번째 칸을 열어 보세요. 첫 클릭 주변은 안전합니다.';
  $('mine-result').hidden = true;
  $('reward-result').textContent = '';
  $('reward-note').textContent = `${game.label} 승리: 코인 ${game.reward} · XP ${game.reward} / 패배: XP 1`;
  displayTime(); render();
}
async function finish(round, id) {
  finishedAt = performance.now(); stopTimer(); displayTime();
  const won = round.state === 'won';
  const seconds = Math.max(0, timeNow());
  let record = false;
  if (won && (best[round.level] === undefined || seconds < best[round.level])) {
    best[round.level] = seconds; record = true;
    try { localStorage.setItem(recordKey, JSON.stringify(best)); } catch {}
    records();
  }
  $('mine-status').textContent = won ? '모든 안전한 칸을 열었습니다!' : '지뢰를 밟았습니다. 지뢰 위치와 잘못된 깃발을 확인하세요.';
  $('mine-result').dataset.outcome = round.state;
  $('mine-result').hidden = false;
  $('result-title').textContent = `${won ? '🎉 승리' : '게임 종료'} · ${formatTime(seconds)}${record ? ' · 새 최고 기록!' : ''}`;
  $('reward-result').textContent = '보상 확인 중…';
  try {
    // Load the shared reward code only when needed. Its network checks must not block play.
    const { claimClassicReward } = await import('../classic-rewards.js?v=20261231c4');
    const result = await claimClassicReward({ game: 'minesweeper', mode: round.mode, outcome: won ? 'win' : 'lose', matchId: id });
    if (matchId !== id) return;
    $('reward-result').textContent = !result.loggedIn ? '로그인하면 보상을 받을 수 있어요.' :
      result.ok ? (result.duplicate ? '이미 보상을 받은 판입니다.' : `🪙 +${result.granted_coins || 0} 코인 · ⭐ +${result.granted_xp || 0} XP 지급!`) :
      `보상 지급 실패: ${result.message || '관리자에게 SQL 적용 여부를 확인해 주세요.'}`;
  } catch {
    if (matchId === id) $('reward-result').textContent = '보상 시스템에 연결하지 못했습니다. 게임 기록은 유지됩니다.';
  }
}
function act(i, mode = clickMode) {
  if (!game.active() || !game.valid(i)) return;
  const before = game.state;
  const changed = mode === 'flag' ? game.toggleFlag(i) : game.reveal(i);
  if (!changed) return;
  if (before === 'ready' && game.state !== 'ready') startTimer();
  render();
  if (!game.active()) { void finish(game, matchId); return; }
  $('mine-status').textContent = game.state === 'ready'
    ? '깃발을 표시했습니다. 안전한 첫 칸을 열어 보세요.'
    : '숫자를 보고 주변의 지뢰 위치를 찾아보세요.';
}
function indexFrom(target) {
  const el = target.closest?.('.mine-cell');
  return el && board.contains(el) ? Number(el.dataset.i) : -1;
}
board.addEventListener('click', e => {
  const i = indexFrom(e.target);
  if (!game.valid(i)) return;
  focusCell(i, false); act(i);
});
board.addEventListener('contextmenu', e => {
  const i = indexFrom(e.target);
  if (!game.valid(i)) return;
  e.preventDefault(); focusCell(i, false); act(i, 'flag');
});
board.addEventListener('focusin', e => {
  const i = indexFrom(e.target);
  if (game.valid(i)) focusCell(i, false);
});
board.addEventListener('keydown', e => {
  const i = indexFrom(e.target);
  if (!game.valid(i)) return;
  let next = i;
  switch (e.key) {
    case 'ArrowLeft': if (i % game.cols > 0) next--; break;
    case 'ArrowRight': if (i % game.cols < game.cols - 1) next++; break;
    case 'ArrowUp': if (i >= game.cols) next -= game.cols; break;
    case 'ArrowDown': if (i + game.cols < game.cells.length) next += game.cols; break;
    case 'f': case 'F': e.preventDefault(); if (!e.repeat) act(i, 'flag'); return;
    default: return; // native button Enter and Space trigger click
  }
  e.preventDefault(); focusCell(next);
});
document.querySelectorAll('.mine-level').forEach(btn => btn.addEventListener('click', () => {
  if (btn.dataset.level !== game.level) reset(btn.dataset.level);
}));
$('new-game').addEventListener('click', () => reset(game.level));
$('play-again').addEventListener('click', () => { reset(game.level, false); focusCell(0); });
$('open-mode').addEventListener('click', () => updateMode('open'));
$('flag-mode').addEventListener('click', () => updateMode('flag'));
$('fit-board').addEventListener('change', e => setFit(e.target.checked));
records(); reset('easy', false);

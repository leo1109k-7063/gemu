// 유럽식 룰렛(0~36) — 휠이 실제 순서로 돌고, 빨강·검정·홀·짝·대·소·0·단일 번호에 겁니다.
import * as C from '../casino-api.js?v=20261229testblock1';
import * as Bias from '../casino-bias.js?v=20261217casino1';
import { openBet, showContract, showSettle, pushNote } from '../pages/casino-bet.js?v=20261229testblock1';

const GAME = 'roulette';
const $ = id => document.getElementById(id);
export const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const SLICE = 360 / WHEEL_ORDER.length;
const BET_LABEL = { red: '빨강', black: '검정', odd: '홀', even: '짝', low: '1~18', high: '19~36', zero: '0', number: '단일 번호' };
const DEFAULT_ODDS = [40, 20, 40];

const state = { stake: 0, ticket: null, odds: null, bet: null, busy: false, chips: null, history: [], spins: 0, rotation: 0 };

const wait = ms => new Promise(r => setTimeout(r, ms));

function setStatus(text, tone = '') {
  const el = $('cg-status');
  if (!el) return;
  el.textContent = text;
  el.dataset.tone = tone;
}

export function matches(number, bet) {
  if (!bet) return false;
  switch (bet.type) {
    case 'red': return RED.has(number);
    case 'black': return number !== 0 && !RED.has(number);
    case 'odd': return number !== 0 && number % 2 === 1;
    case 'even': return number !== 0 && number % 2 === 0;
    case 'low': return number >= 1 && number <= 18;
    case 'high': return number >= 19 && number <= 36;
    case 'zero': return number === 0;
    case 'number': return number === bet.number;
    default: return false;
  }
}

/** 설정 확률(target)에 맞는 결과 번호를 고릅니다. */
export function pickNumber(bet, target, rnd = Math.random) {
  const hit = WHEEL_ORDER.filter(n => matches(n, bet));
  const miss = WHEEL_ORDER.filter(n => !matches(n, bet));
  const pool = target === 'win' ? hit : miss;
  if (!pool.length) return WHEEL_ORDER[Math.floor(rnd() * WHEEL_ORDER.length)];
  return pool[Math.floor(rnd() * pool.length)];
}

function paintWheel() {
  const wheel = $('wheel');
  if (!wheel) return;
  const stops = WHEEL_ORDER.map((n, i) => {
    const color = n === 0 ? '#22c55e' : RED.has(n) ? '#8f1d2c' : '#141a16';
    return `${color} ${i * SLICE}deg ${(i + 1) * SLICE}deg`;
  });
  wheel.style.background = `conic-gradient(from ${-SLICE / 2}deg, ${stops.join(',')})`;
  const labels = $('wheel-labels');
  if (!labels) return;
  labels.replaceChildren();
  WHEEL_ORDER.forEach((n, i) => {
    const span = document.createElement('span');
    span.className = 'casino-wheel-label';
    span.textContent = String(n);
    span.dataset.angle = String(-SLICE / 2 + (i + 0.5) * SLICE);
    labels.append(span);
  });
  placeLabels();
}

function placeLabels() {
  const wheel = $('wheel');
  const labels = $('wheel-labels');
  if (!wheel || !labels) return;
  const r = Math.max(40, wheel.clientWidth / 2 - 18);
  labels.querySelectorAll('.casino-wheel-label').forEach(span => {
    const angle = Number(span.dataset.angle);
    span.style.transform = `rotate(${angle}deg) translateY(${-r}px) rotate(${-angle}deg)`;
  });
}

function paintBoard() {
  const board = $('number-board');
  if (!board) return;
  board.replaceChildren();
  [0, ...Array.from({ length: 36 }, (_, i) => i + 1)].forEach(n => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `casino-board-cell ${n === 0 ? 'green' : RED.has(n) ? 'red' : 'black'}`;
    b.dataset.bet = 'number';
    b.dataset.number = String(n);
    b.setAttribute('aria-pressed', 'false');
    b.textContent = String(n);
    board.append(b);
  });
}

function syncPanel() {
  if (state.stake) showContract(GAME, { stake: state.stake, odds: state.odds || DEFAULT_ODDS });
  else showContract(GAME, null);
}

function render() {
  $('stake-info').textContent = state.stake ? `${C.num(state.stake)}칩` : '0 · 일반 플레이';
  $('chips').textContent = state.chips == null ? '—' : C.num(state.chips);
  $('spins').textContent = C.num(state.spins);
  $('bet-info').textContent = state.bet ? `${BET_LABEL[state.bet.type]}${state.bet.type === 'number' ? ` ${state.bet.number}` : ''}` : '아직 없음';
  $('spin').disabled = state.busy || !state.bet;
  $('spin').textContent = state.busy ? '휠이 도는 중…' : state.stake ? `${C.num(state.stake)}칩 내고 돌리기` : '일반 플레이로 돌리기';
  $('rebet').disabled = state.busy;
  document.querySelectorAll('[data-bet]').forEach(b => {
    const type = b.dataset.bet;
    const num = b.dataset.number ? Number(b.dataset.number) : null;
    const on = Number.isInteger(num)
      ? state.bet?.type === 'number' && state.bet.number === num
      : state.bet?.type === type;
    b.setAttribute('aria-pressed', String(!!on));
    b.disabled = state.busy;
  });
  const strip = $('history-strip');
  strip.replaceChildren();
  for (const h of state.history.slice(-12)) {
    const s = document.createElement('span');
    s.dataset.r = h === 0 ? 'T' : RED.has(h) ? 'B' : 'P';
    s.textContent = String(h);
    strip.append(s);
  }
}

async function animateTo(number) {
  const wheel = $('wheel');
  const index = WHEEL_ORDER.indexOf(number);
  const center = -SLICE / 2 + (index + 0.5) * SLICE;
  const jitter = (Math.random() - 0.5) * SLICE * 0.5;
  const targetAngle = -(center + jitter);
  const current = state.rotation;
  const delta = ((targetAngle - current) % 360 + 360) % 360;
  state.rotation = current + 360 * 4 + delta;
  wheel.style.transform = `rotate(${state.rotation}deg)`;
  await wait(3700);
  wheel.style.transition = 'none';
  state.rotation = ((state.rotation % 360) + 360) % 360;
  wheel.style.transform = `rotate(${state.rotation}deg)`;
  requestAnimationFrame(() => { wheel.style.transition = ''; });
}

async function newTicket() {
  let cfg = await C.config();
  try {
    return (await C.start(GAME, state.stake, cfg.revision, C.requestId())).ticket;
  } catch (e) {
    if (e.message !== 'CASINO_CONFIG_CHANGED') throw e;
    cfg = await C.config();
    return (await C.start(GAME, state.stake, cfg.revision, C.requestId())).ticket;
  }
}

async function spin() {
  if (state.busy || !state.bet) return;
  state.busy = true;
  render();
  setStatus('휠이 도는 중…');

  let ticket = null;
  if (state.stake) {
    try {
      ticket = state.ticket || await newTicket();
      state.ticket = null;
    } catch (e) {
      setStatus(C.errorText(e), 'err');
      state.busy = false;
      render();
      return;
    }
  }

  const target = ticket ? Bias.normalizeTarget(ticket.target) : null;
  const win = pickNumber(state.bet, target);
  const result = matches(win, state.bet) ? 'win' : 'lose';

  await animateTo(win);
  state.spins += 1;
  state.history.push(win);
  const color = win === 0 ? '그린(0)' : RED.has(win) ? '빨강' : '검정';
  $('wheel-number').textContent = `${win} · ${color}`;
  $('result').textContent = result === 'win'
    ? `축하해요! ${win}(${color}) · ${BET_LABEL[state.bet.type]} 적중`
    : `아쉬워요. 나온 번호는 ${win}(${color})`;
  $('result').dataset.tone = result === 'win' ? 'win' : 'lose';

  if (ticket) {
    try {
      const r = await C.settle(ticket.id, GAME, result);
      state.chips = r.chips;
      showSettle(r.ticket);
      setStatus(`칩 정산 완료 · ${C.resultText(r.ticket)}`);
    } catch (e) {
      setStatus(C.errorText(e), 'err');
    }
  } else {
    setStatus(`${result === 'win' ? '적중!' : '빗나갔어요'} · 일반 플레이(칩 정산 없음)`);
  }
  state.busy = false;
  render();
}

async function beginBetting() {
  state.busy = true;
  render();
  setStatus('참가비를 고르는 중…');
  const res = await openBet({
    game: GAME,
    title: '유럽식 룰렛',
    note: '돌릴 때마다 참가비를 냅니다. 0을 고르면 칩 없이 계속 돌릴 수 있어요.'
  });
  state.busy = false;
  state.stake = res.stake || 0;
  state.chips = res.chips ?? state.chips;
  state.ticket = res.ticket || null;
  if (res.ticket) C.adoptTicket(GAME, res.ticket);
  else C.releaseTicket();
  syncPanel();
  render();
  setStatus(state.stake ? `${C.num(state.stake)}칩 참가비로 진행합니다. 참가할 곳을 고르고 「돌리기」를 누르세요.` : '일반 플레이 · 참가할 곳을 고르고 「돌리기」를 누르세요.');
}

async function init() {
  if (!$('wheel')) return;
  paintWheel();
  paintBoard();
  window.addEventListener('resize', () => placeLabels());
  document.querySelectorAll('[data-bet]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (state.busy) return;
      const num = btn.dataset.number;
      state.bet = Number.isInteger(Number(num)) && num !== undefined && num !== ''
        ? { type: 'number', number: Number(num) }
        : { type: btn.dataset.bet };
      render();
      setStatus(`${BET_LABEL[state.bet.type]}${state.bet.type === 'number' ? ` ${state.bet.number}` : ''} 선택 완료. 「돌리기」를 누르세요.`);
    });
  });
  $('spin').addEventListener('click', spin);
  $('rebet').addEventListener('click', () => { if (!state.busy) beginBetting(); });
  $('rules-note').textContent = pushNote(GAME);
  try { const cfg = await C.config(); state.odds = cfg?.odds?.[GAME] || null; } catch {}
  render();
  beginBetting();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

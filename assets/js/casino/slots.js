// 슬롯머신 — 3릴 한 줄 페이라인. 같은 그림 3개면 승리(2배), 왼쪽 두 개만 같으면 원금(1배).
// 설정 확률(target)에 맞춰 릴 결과를 만든 뒤, 실제 결과를 서버에 정산합니다.
import * as C from '../casino-api.js?v=20261229testblock1';
import * as Bias from '../casino-bias.js?v=20261217casino1';
import { openBet, showContract, showSettle, pushNote } from '../pages/casino-bet.js?v=20261229testblock1';

const GAME = 'slots';
const $ = id => document.getElementById(id);
export const SYMBOLS = ['7️⃣', '💰', '🔔', '🍒', '⭐', '🍋'];
const WEIGHTS = [6, 10, 14, 25, 20, 25];
const DEFAULT_ODDS = [40, 20, 40];

const state = { stake: 0, ticket: null, odds: null, busy: false, chips: null, history: [], spins: 0 };

const wait = ms => new Promise(r => setTimeout(r, ms));

function setStatus(text, tone = '') {
  const el = $('cg-status');
  if (!el) return;
  el.textContent = text;
  el.dataset.tone = tone;
}

function weightedPick(rnd = Math.random) {
  const total = WEIGHTS.reduce((s, w) => s + w, 0);
  let r = rnd() * total;
  for (let i = 0; i < SYMBOLS.length; i++) {
    r -= WEIGHTS[i];
    if (r < 0) return SYMBOLS[i];
  }
  return SYMBOLS[SYMBOLS.length - 1];
}

/** 결과 종류에 맞는 릴 3칸을 만듭니다. */
export function buildRoll(target, rnd = Math.random) {
  const pick = () => weightedPick(rnd);
  if (target === 'win') {
    const s = pick();
    return [s, s, s];
  }
  if (target === 'push') {
    const a = pick();
    let b = pick();
    while (b === a) b = pick();
    return [a, a, b];
  }
  let a = pick();
  let b = pick();
  while (b === a) b = pick();
  return [a, b, pick()];
}

export function judgeRoll(roll) {
  if (roll[0] === roll[1] && roll[1] === roll[2]) return 'win';
  if (roll[0] === roll[1]) return 'push';
  return 'lose';
}

function randomTarget() {
  const r = Math.random() * 100;
  if (r < DEFAULT_ODDS[0]) return 'win';
  if (r < DEFAULT_ODDS[0] + DEFAULT_ODDS[1]) return 'push';
  return 'lose';
}

function syncPanel() {
  if (state.stake) {
    showContract(GAME, { stake: state.stake, odds: state.odds || DEFAULT_ODDS });
  } else {
    showContract(GAME, null);
  }
}

function render() {
  $('stake-info').textContent = state.stake ? `${C.num(state.stake)}칩` : '0 · 일반 플레이';
  $('chips').textContent = state.chips == null ? '—' : C.num(state.chips);
  $('spin').disabled = state.busy;
  $('spin').textContent = state.busy ? '돌리는 중…' : state.stake ? `${C.num(state.stake)}칩 내고 돌리기` : '일반 플레이로 돌리기';
  $('rebet').disabled = state.busy;
  $('spins').textContent = C.num(state.spins);
  const strip = $('history-strip');
  strip.replaceChildren();
  for (const h of state.history.slice(-12)) {
    const s = document.createElement('span');
    s.dataset.r = h;
    s.textContent = { win: '승', push: '무', lose: '패' }[h];
    strip.append(s);
  }
}

function jackpot(symbol) {
  if (symbol !== SYMBOLS[0]) return;
  const el = document.createElement('div');
  el.className = 'casino-jackpot';
  el.textContent = '777 JACKPOT!';
  document.body.append(el);
  setTimeout(() => el.remove(), 1700);
}

async function animate(final) {
  const reels = [...document.querySelectorAll('.casino-reel')];
  const timers = reels.map((r, i) => {
    r.classList.add('spinning');
    return setInterval(() => {
      r.querySelector('.casino-reel-symbol').textContent = weightedPick();
    }, 70);
  });
  for (let i = 0; i < reels.length; i++) {
    await wait(430 + i * 290);
    clearInterval(timers[i]);
    reels[i].classList.remove('spinning');
    reels[i].querySelector('.casino-reel-symbol').textContent = final[i];
    reels[i].classList.add('pop');
    setTimeout(() => reels[i].classList.remove('pop'), 500);
  }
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
  if (state.busy) return;
  state.busy = true;
  render();
  setStatus('릴이 돌아갑니다…');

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

  const target = ticket ? Bias.normalizeTarget(ticket.target) : randomTarget();
  const roll = buildRoll(target);
  const result = judgeRoll(roll);

  await animate(roll);
  state.spins += 1;
  state.history.push(result);
  jackpot(roll[0]);

  const label = { win: '승리! 같은 그림 3개', push: '왼쪽 두 개 일치 · 원금 회수', lose: '아쉬워요 · 다음 판' }[result];
  $('result').textContent = `${label} · ${roll.join(' ')}`;
  $('result').dataset.tone = result === 'win' ? 'win' : result === 'push' ? 'push' : 'lose';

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
    setStatus(`${label} · 일반 플레이(칩 정산 없음)`);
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
    title: '슬롯머신',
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
  setStatus(state.stake ? `${C.num(state.stake)}칩 참가비로 돌립니다. 「돌리기」를 누르세요.` : '일반 플레이 · 「돌리기」를 누르세요.');
}

async function init() {
  if (!$('spin')) return;
  $('spin').addEventListener('click', spin);
  $('rebet').addEventListener('click', () => { if (!state.busy) beginBetting(); });
  $('sample-note').textContent = pushNote(GAME);
  try {
    const cfg = await C.config();
    state.odds = cfg?.odds?.[GAME] || null;
  } catch {}
  render();
  beginBetting();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

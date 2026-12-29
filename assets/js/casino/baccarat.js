// 바카라 — 실제 바카라 드로우 룰(내추럴 8·9, 플레이어 0~5, 뱅커 세 번째 카드 규칙)로 승패를 가립니다.
// 칩 정산은 서버 계약(gemu_casino_settle)을 그대로 쓰며 2배 / 원금 / 0칩입니다.
import * as C from '../casino-api.js?v=20261229testblock1';
import * as Bias from '../casino-bias.js?v=20261217casino1';
import { makeShoe, baccaratTotal, cardEl } from './cards.js?v=20261217casino1';
import { openBet, showContract, showSettle, pushNote } from '../pages/casino-bet.js?v=20261229testblock1';

const GAME = 'baccarat';
const $ = id => document.getElementById(id);
const SIDE_LABEL = { player: '플레이어', banker: '뱅커', tie: '타이' };

const state = {
  side: null, busy: false, dealt: false,
  stake: 0, ticket: null, target: null, rnd: Math.random,
  player: [], banker: [], history: [], chips: null, result: null
};

function setStatus(text, tone = '') {
  const el = $('cg-status');
  if (!el) return;
  el.textContent = text;
  el.dataset.tone = tone;
}

/* ---------------- 규칙(순수 함수) ---------------- */

/** 뱅커 세 번째 카드 규칙 */
export function bankerDraws(bt, third) {
  if (third == null) return bt <= 5;
  if (bt <= 2) return true;
  if (bt === 3) return third !== 8;
  if (bt === 4) return third >= 2 && third <= 7;
  if (bt === 5) return third >= 4 && third <= 7;
  if (bt === 6) return third === 6 || third === 7;
  return false;
}

/** 슈에서 한 판을 나눕니다. */
export function playHand(shoe) {
  const player = [shoe.pop(), shoe.pop()];
  const banker = [shoe.pop(), shoe.pop()];
  let pt = baccaratTotal(player);
  let bt = baccaratTotal(banker);
  const natural = pt >= 8 || bt >= 8;
  if (!natural) {
    if (pt <= 5) { player.push(shoe.pop()); pt = baccaratTotal(player); }
    const third = player.length === 3 ? (player[2].r >= 10 ? 0 : player[2].r) : null;
    if (bankerDraws(bt, third)) { banker.push(shoe.pop()); bt = baccaratTotal(banker); }
  }
  return { player, banker, pt, bt };
}

/** 내가 건 곳 기준 결과 */
export function judge({ pt, bt }, side) {
  if (side === 'tie') return pt === bt ? 'win' : 'lose';
  if (pt === bt) return 'push';
  const mine = side === 'player' ? pt : bt;
  const theirs = side === 'player' ? bt : pt;
  return mine > theirs ? 'win' : 'lose';
}

/** 설정 확률(target)에 맞는 판이 나올 때까지 슈를 새로 섞습니다(참조 플레이 기준, 최대 40회). */
export function aimRound(target, side, rnd) {
  let last = null;
  const tries = target ? 40 : 1;
  for (let i = 0; i < tries; i++) {
    const shoe = makeShoe(6, rnd);
    const round = playHand(shoe);
    const result = judge(round, side);
    last = { ...round, result };
    if (!target || result === target) return last;
  }
  return last;
}

/* ---------------- 화면 ---------------- */

function renderCards() {
  const pEl = $('player-cards');
  const bEl = $('banker-cards');
  pEl.replaceChildren();
  bEl.replaceChildren();
  state.player.forEach((c, i) => pEl.append(cardEl(c, { delay: 120 * i })));
  state.banker.forEach((c, i) => bEl.append(cardEl(c, { delay: 120 * i + 60 })));
  $('player-total').textContent = state.player.length ? String(baccaratTotal(state.player)) : '-';
  $('banker-total').textContent = state.banker.length ? String(baccaratTotal(state.banker)) : '-';
}

function render() {
  renderCards();
  $('stake-info').textContent = state.stake ? `${C.num(state.stake)}칩` : '0 · 일반 플레이';
  $('chips').textContent = state.chips == null ? '—' : C.num(state.chips);
  document.querySelectorAll('[data-side]').forEach(b => {
    b.disabled = state.busy || state.dealt;
    b.setAttribute('aria-pressed', String(b.dataset.side === state.side));
  });
  $('deal').disabled = state.busy || state.dealt || !state.side;
  $('rebet').hidden = !state.dealt;
  const strip = $('history-strip');
  strip.replaceChildren();
  for (const h of state.history.slice(-12)) {
    const s = document.createElement('span');
    s.dataset.r = h;
    s.textContent = { P: 'P', B: 'B', T: 'T' }[h] || h;
    strip.append(s);
  }
}

function prepareRound() {
  state.dealt = false;
  state.side = null;
  state.player = [];
  state.banker = [];
  state.result = null;
  $('result').textContent = '';
  $('result').dataset.tone = '';
  render();
  if (state.stake) {
    setStatus(`참가비 ${C.num(state.stake)}칩 · 플레이어·뱅커·타이 중 한 곳을 고르고 「딜」을 누르세요.`);
  } else {
    setStatus('일반 플레이 · 플레이어·뱅커·타이 중 한 곳을 골라 보세요.');
  }
}

function showResult(result, detail) {
  const label = { win: '승리!', push: '무승부 · 원금 회수', lose: '패배' }[result];
  const tone = result === 'win' ? 'win' : result === 'push' ? 'push' : 'lose';
  $('result').textContent = `${label} · ${detail}`;
  $('result').dataset.tone = tone;
}

async function deal() {
  if (state.busy || state.dealt || !state.side) return;
  state.busy = true;
  state.dealt = true;
  render();
  setStatus('카드를 나누는 중…');

  const round = aimRound(state.target, state.side, state.rnd);
  state.player = round.player;
  state.banker = round.banker;
  render();

  setTimeout(async () => {
    const detail = `플레이어 ${round.pt} · 뱅커 ${round.bt}`;

    // 타이에 걸었을 때는 P/B/T 표시, 나머지는 이긴 쪽을 표시합니다.
    state.history.push(round.pt === round.bt ? 'T' : round.pt > round.bt ? 'P' : 'B');
    showResult(round.result, detail);
    state.busy = false;
    render();

    if (state.ticket) {
      try {
        const r = await C.settle(state.ticket.id, GAME, round.result);
        state.chips = r.chips;
        showSettle(r.ticket);
        setStatus(`칩 정산 완료 · ${C.resultText(r.ticket)}`);
      } catch (e) {
        setStatus(C.errorText(e), 'err');
      }
      render();
    } else {
      setStatus('일반 플레이 · 칩 정산 없음. 「다시 참가」로 참가비를 낼 수 있어요.');
    }
  }, 520);
}

async function beginBetting() {
  state.busy = true;
  state.dealt = false;
  render();
  setStatus('참가비를 고르는 중…');
  const res = await openBet({
    game: GAME,
    title: '바카라',
    note: '한 판마다 참가비를 냅니다. 플레이어·뱅커·타이 중 한 곳을 고릅니다.'
  });
  state.busy = false;
  state.stake = res.stake || 0;
  state.ticket = res.ticket || null;
  state.chips = res.chips ?? state.chips;
  if (res.ticket) {
    state.target = Bias.normalizeTarget(res.ticket.target);
    state.rnd = Bias.makeRng(res.ticket.seed ?? 1);
    showContract(GAME, res.ticket);
  } else {
    state.target = null;
    state.rnd = Math.random;
    C.releaseTicket();
    showContract(GAME, null);
  }
  prepareRound();
}

function init() {
  if (!$('player-cards')) return;
  document.querySelectorAll('[data-side]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (state.busy || state.dealt) return;
      state.side = btn.dataset.side;
      render();
      setStatus(`${SIDE_LABEL[state.side]} 선택 완료. 「딜 · 카드 받기」를 누르세요.`);
    });
  });
  $('deal').addEventListener('click', deal);
  $('rebet').addEventListener('click', () => {
    if (state.busy) return;
    beginBetting();
  });
  $('rules-note').textContent = pushNote(GAME);
  render();
  beginBetting();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

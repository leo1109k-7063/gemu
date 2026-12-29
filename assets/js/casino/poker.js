// 카지노 포커 — 5장을 받아 원하는 카드를 바꾼 뒤(최대 3장) 딜러 패와 족보를 비교합니다.
// 딜러는 카드를 바꾸지 않고, 족보가 높은 쪽이 이깁니다. 같은 족보·같은 숫자면 무승부(원금).
import * as C from '../casino-api.js?v=20261229testblock1';
import * as Bias from '../casino-bias.js?v=20261217casino1';
import { makeShoe, cardEl, pokerHand, compareHands, HAND_NAMES } from './cards.js?v=20261217casino1';
import { openBet, showContract, showSettle } from '../pages/casino-bet.js?v=20261229testblock1';

const GAME = 'poker';
const $ = id => document.getElementById(id);
const MAX_DRAW = 3;

const state = {
  player: [], dealer: [], holds: [], rest: [],
  phase: 'idle', busy: false, stake: 0, ticket: null, target: null, rnd: Math.random,
  chips: null, history: []
};

function setStatus(text, tone = '') {
  const el = $('cg-status');
  if (!el) return;
  el.textContent = text;
  el.dataset.tone = tone;
}

/* ---------------- 족보 도우미 ---------------- */

/** 참조 플레이 — 쌍·트리플·4플러시·4스트레이트를 남기는 단순 전략 */
export function referenceHold(cards) {
  const hand = pokerHand(cards);
  const ranks = cards.map(c => c.r);
  const counts = new Map();
  for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
  const groups = [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  if (hand.rank >= 3 && groups.length) {
    const want = groups[0][0];
    return cards.map((c, i) => (c.r === want ? i : -1)).filter(i => i >= 0);
  }
  if (hand.rank === 2) return cards.map((c, i) => i);
  if (hand.rank === 1) {
    const want = groups[0][0];
    return cards.map((c, i) => (c.r === want ? i : -1)).filter(i => i >= 0);
  }
  // 4장 같은 무늬(플러시 노림)
  const suits = new Map();
  cards.forEach((c, i) => { const a = suits.get(c.s) || []; a.push(i); suits.set(c.s, a); });
  for (const idx of suits.values()) if (idx.length === 4) return idx;
  // 4연속(스트레이트 노림)
  const uniq = [...new Set(ranks)].sort((a, b) => b - a);
  for (let i = 0; i + 4 <= uniq.length; i++) {
    if (uniq[i] - uniq[i + 3] === 3) {
      const set = uniq.slice(i, i + 4);
      return cards.map((c, idx) => (set.includes(c.r) ? idx : -1)).filter(x => x >= 0);
    }
  }
  // 높은 카드 두 장
  return cards.map((c, i) => ({ i, r: c.r })).sort((a, b) => b.r - a.r).slice(0, 2).map(o => o.i);
}

/** 설정 확률(target)에 맞는 판이 나오도록 참조 플레이 기준으로 패를 고릅니다(최대 60회). */
export function aimDeal(target, rnd) {
  let last = null;
  const tries = target ? 60 : 1;
  for (let i = 0; i < tries; i++) {
    const shoe = makeShoe(4, rnd);
    const player = [];
    const dealer = [];
    for (let k = 0; k < 5; k++) { player.push(shoe.pop()); dealer.push(shoe.pop()); }
    const rest = shoe;
    const hold = referenceHold(player);
    const final = hold.map(i => player[i]);
    const drawCount = 5 - final.length;
    for (let k = 1; k <= drawCount; k++) final.push(rest[rest.length - k]);
    const pr = pokerHand(final);
    const dr = pokerHand(dealer);
    const cmp = compareHands(pr, dr);
    const result = cmp > 0 ? 'win' : cmp === 0 ? 'push' : 'lose';
    last = { player, dealer, rest, result };
    if (!target || result === target) return last;
  }
  return last;
}

/* ---------------- 화면 ---------------- */

function cardButton(card, index, { hidden = false, interactive = false, delay = null } = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'casino-card-slot';
  btn.dataset.i = String(index);
  btn.append(cardEl(card, { hidden, delay }));
  const tag = document.createElement('small');
  btn.append(tag);
  if (interactive) {
    const held = state.holds[index];
    btn.setAttribute('aria-pressed', String(held));
    btn.classList.toggle('casino-minus', !held);
    tag.textContent = held ? '보관' : '교체';
    btn.addEventListener('click', () => {
      if (state.busy || state.phase !== 'hold') return;
      const heldCount = state.holds.filter(Boolean).length;
      if (!state.holds[index] && heldCount >= 5 - MAX_DRAW) return;
      state.holds[index] = !state.holds[index];
      render();
    });
  } else {
    tag.textContent = '';
    btn.disabled = true;
    btn.style.cursor = 'default';
  }
  return btn;
}

function render() {
  const pEl = $('player-cards');
  const dEl = $('dealer-cards');
  pEl.replaceChildren();
  dEl.replaceChildren();
  const showDealer = state.phase === 'done';
  state.player.forEach((c, i) => pEl.append(cardButton(c, i, { interactive: state.phase === 'hold', delay: 90 * i })));
  state.dealer.forEach((c, i) => dEl.append(cardButton(c, i, { hidden: !showDealer, delay: showDealer ? 90 * i : null })));

  $('player-rank').textContent = !state.player.length ? '—'
    : state.phase === 'done' ? pokerHand(state.player).name
    : `현재 ${pokerHand(state.player).name}`;
  $('dealer-rank').textContent = showDealer ? pokerHand(state.dealer).name : '카드 5장';
  $('stake-info').textContent = state.stake ? `${C.num(state.stake)}칩` : '0 · 일반 플레이';
  $('chips').textContent = state.chips == null ? '—' : C.num(state.chips);
  const discards = state.holds.filter(h => !h).length;
  $('draw').disabled = state.busy || state.phase !== 'hold' || discards > MAX_DRAW;
  $('draw').textContent = state.phase === 'hold' ? `카드 ${discards}장 교체하고 승부` : '카드 받기';
  $('rebet').hidden = state.phase !== 'done';
  const strip = $('history-strip');
  strip.replaceChildren();
  for (const h of state.history.slice(-12)) {
    const s = document.createElement('span');
    s.dataset.r = h;
    s.textContent = { win: '승', push: '무', lose: '패' }[h];
    strip.append(s);
  }
}

function prepareRound() {
  state.phase = 'idle';
  state.player = [];
  state.dealer = [];
  state.holds = [];
  $('result').textContent = '';
  $('result').dataset.tone = '';
  render();
}

function dealCards() {
  const { player, dealer, rest } = aimDeal(state.target, state.rnd);
  state.player = player;
  state.dealer = dealer;
  state.rest = rest;
  state.holds = player.map(() => true);
  state.phase = 'hold';
  render();
  setStatus('카드를 봤습니다. 바꿀 카드를 눌러 「교체」로 표시하고 승부를 누르세요. (최대 3장)');
}

async function drawAndShow() {
  if (state.busy || state.phase !== 'hold') return;
  const discards = state.player.map((_, i) => i).filter(i => !state.holds[i]);
  if (discards.length > MAX_DRAW) return;
  state.busy = true;
  render();
  setStatus('카드를 교체하는 중…');
  const next = state.player.slice();
  for (const i of discards) next[i] = state.rest.pop();
  state.player = next;
  await new Promise(r => setTimeout(r, 260));
  state.phase = 'done';
  const pr = pokerHand(state.player);
  const dr = pokerHand(state.dealer);
  const cmp = compareHands(pr, dr);
  const result = cmp > 0 ? 'win' : cmp === 0 ? 'push' : 'lose';
  state.history.push(result);
  state.busy = false;
  render();
  const tone = result === 'win' ? 'win' : result === 'push' ? 'push' : 'lose';
  const line = { win: '승리! 내 족보가 더 높습니다.', push: '무승부 · 원금 회수', lose: '패배 · 딜러 족보가 더 높습니다.' }[result];
  $('result').textContent = `${line} (${pr.name} vs ${dr.name})`;
  $('result').dataset.tone = tone;
  setStatus(`내 ${pr.name} · 딜러 ${dr.name}`, tone === 'lose' ? 'err' : 'ok');

  if (state.ticket) {
    try {
      const r = await C.settle(state.ticket.id, GAME, result);
      state.chips = r.chips;
      showSettle(r.ticket);
      setStatus(`칩 정산 완료 · ${C.resultText(r.ticket)}`);
    } catch (e) {
      setStatus(C.errorText(e), 'err');
    }
    render();
  }
}

async function beginBetting() {
  state.busy = true;
  state.phase = 'idle';
  render();
  setStatus('참가비를 고르는 중…');
  const res = await openBet({
    game: GAME,
    title: '카지노 포커',
    note: '5장을 받아 최대 3장을 바꾼 뒤 딜러 패와 족보를 겁니다. 한 판마다 참가비를 냅니다.'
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
  dealCards();
}

function init() {
  if (!$('player-cards')) return;
  $('draw').addEventListener('click', drawAndShow);
  $('rebet').addEventListener('click', () => { if (!state.busy) beginBetting(); });
  render();
  beginBetting();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

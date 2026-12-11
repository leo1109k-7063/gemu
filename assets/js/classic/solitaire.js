// 클론다이크 솔리테어 — 1장 / 3장 뽑기, 되돌리기, 자동 기초 올리기
import { showResult, newMatchId, toast, mountRewardNote } from '../classic-rewards.js?v=70';
import * as Bias from '../casino-bias.js?v=70';
import * as Casino from '../casino-api.js?v=70';

const SUITS = ['S', 'H', 'D', 'C'];
const SUIT_CHAR = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANK_CHAR = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
const isRed = s => s === 'H' || s === 'D';
const rankChar = r => RANK_CHAR[r] || String(r);

/* ---------------- 순수 게임 규칙 ---------------- */

export function makeDeck() {
  const deck = [];
  for (const s of SUITS) for (let r = 1; r <= 13; r++) deck.push({ r, s, up: false });
  return deck;
}

export function shuffle(cards, rnd = Math.random) {
  const a = cards.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function deal(drawCount = 1, deck = makeDeck(), rnd = Math.random) {
  const d = shuffle(deck, rnd);
  const tableau = [[], [], [], [], [], [], []];
  let k = 0;
  for (let col = 0; col < 7; col++) {
    for (let i = 0; i <= col; i++) {
      const card = d[k++];
      card.up = i === col;
      tableau[col].push(card);
    }
  }
  return {
    stock: d.slice(k),
    waste: [],
    foundations: { S: [], H: [], D: [], C: [] },
    tableau,
    drawCount,
    moves: 0,
    won: false
  };
}

/** 카드가 탁자 열에 놓일 수 있는지 (target 이 null 이면 빈 열) */
export function canDropTableau(card, target) {
  if (!target) return card.r === 13;
  return target.up && target.r === card.r + 1 && isRed(target.s) !== isRed(card.s);
}

/** 카드가 기초 더미에 놓일 수 있는지 */
export function canPlaceFoundation(card, top) {
  if (!top) return card.r === 1;
  return top.s === card.s && top.r === card.r - 1;
}

/** cards 가 모두 앞면이고 내림차순·색 교대인지 */
export function isRun(cards) {
  for (let i = 0; i < cards.length; i++) {
    if (!cards[i].up) return false;
    if (i > 0) {
      const prev = cards[i - 1];
      const cur = cards[i];
      if (cur.r !== prev.r - 1 || isRed(cur.s) === isRed(prev.s)) return false;
    }
  }
  return cards.length > 0;
}

export function isWon(state) {
  return SUITS.every(s => state.foundations[s].length === 13);
}

/* ---------------- 화면 ---------------- */

const state = { drawCount: 1, undo: [], matchId: '', contract: null, contractError: '' };
let sel = null; // { zone:'tableau'|'waste'|'foundation', index, cardIndex }

const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));
let game = null;
let STEP = 26;

function snapshot() {
  state.undo.push(JSON.stringify({
    stock: game.stock, waste: game.waste, foundations: game.foundations,
    tableau: game.tableau, drawCount: game.drawCount, moves: game.moves
  }));
  if (state.undo.length > 300) state.undo.shift();
}

function restore(raw) {
  const s = JSON.parse(raw);
  game.stock = s.stock;
  game.waste = s.waste;
  game.foundations = s.foundations;
  game.tableau = s.tableau;
  game.drawCount = s.drawCount;
  game.moves = s.moves;
  game.won = false;
  sel = null;
}

function newGame(drawCount = state.drawCount) {
  state.drawCount = drawCount;
  state.undo = [];
  state.matchId = newMatchId();
  if (state.contract?.target) {
    // 칩 계약: 설정 확률에 맞는 난이도의 판을 배분합니다(승리 성향=풀리는 덱, 패배 성향=막히는 덱).
    const rnd = state.contract.rnd;
    game = Bias.pickDeal(r => deal(drawCount, undefined, r), state.contract.target, Bias.solScore, rnd, 30);
  } else {
    game = deal(drawCount);
  }
  sel = null;
  render();
  if (state.contract?.target) {
    setStatus(`칩 계약 · ${Casino.oddsTextFor('solitaire', state.contract.ticket.odds)} · ${drawCount}장 뽑기 · 실제 클리어/포기 결과로 칩을 정산합니다.`);
  } else {
    setStatus(`새 게임을 시작했어요. ${drawCount}장 뽑기 모드입니다.`);
  }
}

async function loadContract() {
  state.contractError = '';
  setStatus('칩 계약을 확인하는 중…');
  try {
    const t = await Casino.contract('solitaire');
    if (!t) { newGame(); return; }
    if (t.settled_at) {
      state.contractError = '이미 정산한 게임입니다. 카지노 센터에서 새 게임을 시작하세요.';
      setStatus(state.contractError);
      return;
    }
    state.contract = { target: Bias.normalizeTarget(t.target), rnd: Bias.makeRng(t.seed ?? 1), ticket: t };
    newGame();
  } catch (e) {
    state.contractError = Casino.errorText(e) + ' 「새 게임」을 누르면 다시 확인합니다.';
    setStatus(state.contractError);
  }
}

function setStatus(text) {
  const el = $('cg-status');
  if (el) el.textContent = text;
}

function cardFace(card, { selected = false } = {}) {
  const el = document.createElement('div');
  el.className = `cg-card-face ${isRed(card.s) ? 'red' : 'black'}${selected ? ' sel' : ''}${card.up ? ' up' : ''}`;
  const color = isRed(card.s) ? 'red' : 'black';
  el.dataset.color = color;
  el.innerHTML =
    `<span class="cg-card-rank">${rankChar(card.r)}</span>` +
    `<span class="cg-card-suit">${SUIT_CHAR[card.s]}</span>` +
    `<span class="cg-card-center">${SUIT_CHAR[card.s]}</span>`;
  return el;
}

function isSelected(zone, index, cardIndex) {
  return !!sel && sel.zone === zone && sel.index === index && sel.cardIndex === cardIndex;
}

function render() {
  if (!$('board')) return;
  const board = $('board');
  board.innerHTML = '';

  // 재고 더미
  const stockPile = document.createElement('div');
  stockPile.className = 'cg-pile';
  stockPile.dataset.zone = 'stock';
  stockPile.setAttribute('role', 'button');
  stockPile.setAttribute('tabindex', '0');
  stockPile.setAttribute('aria-label', `남은 카드 ${game.stock.length}장, 눌러서 뽑기`);
  if (game.stock.length) {
    const back = document.createElement('div');
    back.className = 'cg-card-back';
    stockPile.append(back);
  } else {
    const slot = document.createElement('div');
    slot.className = 'cg-pile-slot';
    slot.textContent = '↻';
    stockPile.append(slot);
  }
  board.append(stockPile);

  // 버린 카드 더미 (가장 위 3장까지 겹쳐 보여 줌)
  const wastePile = document.createElement('div');
  wastePile.className = 'cg-pile';
  wastePile.dataset.zone = 'waste';
  const shown = game.waste.slice(-3);
  if (!shown.length) {
    const slot = document.createElement('div');
    slot.className = 'cg-pile-slot';
    slot.textContent = '—';
    wastePile.append(slot);
  }
  shown.forEach((card, k) => {
    const idx = game.waste.length - shown.length + k;
    const el = cardFace(card, { selected: isSelected('waste', 0, idx) });
    el.style.left = `${k * 8}px`;
    el.dataset.zone = 'waste';
    el.dataset.index = '0';
    el.dataset.card = String(idx);
    wastePile.append(el);
  });
  board.append(wastePile);

  // 기초 더미 4개
  for (const s of SUITS) {
    const pile = document.createElement('div');
    pile.className = 'cg-pile';
    pile.dataset.zone = 'foundation';
    pile.dataset.suit = s;
    const pileCards = game.foundations[s];
    if (!pileCards.length) {
      const slot = document.createElement('div');
      slot.className = 'cg-pile-slot';
      slot.textContent = SUIT_CHAR[s];
      pile.append(slot);
    } else {
      const top = pileCards[pileCards.length - 1];
      const el = cardFace(top, { selected: isSelected('foundation', s, pileCards.length - 1) });
      el.dataset.zone = 'foundation';
      el.dataset.suit = s;
      el.dataset.card = String(pileCards.length - 1);
      pile.append(el);
    }
    board.append(pile);
  }

  // 탁자 7열
  const tableau = document.createElement('div');
  tableau.className = 'cg-tableau';
  for (let col = 0; col < 7; col++) {
    const colEl = document.createElement('div');
    colEl.className = 'cg-col';
    colEl.dataset.zone = 'tableau';
    colEl.dataset.index = String(col);
    const cards = game.tableau[col];
    let offset = 0;
    if (!cards.length) {
      const slot = document.createElement('div');
      slot.className = 'cg-pile-slot';
      slot.textContent = 'K';
      colEl.append(slot);
      colEl.style.height = 'calc(var(--ch, 90px))';
    }
    cards.forEach((card, i) => {
      const el = card.up
        ? cardFace(card, { selected: isSelected('tableau', col, i) })
        : Object.assign(document.createElement('div'), { className: 'cg-card-back' });
      el.style.top = `${offset}px`;
      el.dataset.zone = 'tableau';
      el.dataset.index = String(col);
      el.dataset.card = String(i);
      colEl.append(el);
      offset += card.up ? STEP : Math.round(STEP * 0.5);
    });
    if (cards.length) colEl.style.height = `calc(var(--ch, 90px) + ${offset - (cards[cards.length - 1].up ? STEP : Math.round(STEP * 0.5))}px)`;
    tableau.append(colEl);
  }
  board.append(tableau);

  $('move-count').textContent = String(game.moves);
  $('stock-count').textContent = String(game.stock.length);
  $('foundation-count').textContent = String(SUITS.reduce((n, s) => n + game.foundations[s].length, 0));
}

/* ---------------- 동작 ---------------- */

function selectFrom(zone, index, cardIndex) {
  if (zone === 'tableau') {
    const cards = game.tableau[index];
    const run = cards.slice(cardIndex);
    if (!isRun(run)) {
      toast('이어진 카드 묶음만 옮길 수 있어요.', 'err');
      return;
    }
    sel = { zone, index, cardIndex };
  } else if (zone === 'waste') {
    if (cardIndex !== game.waste.length - 1) return;
    sel = { zone, index, cardIndex };
  } else if (zone === 'foundation') {
    const pile = game.foundations[index];
    if (!pile.length) return;
    sel = { zone, index, cardIndex: pile.length - 1 };
  }
  render();
}

function selectedCards() {
  if (!sel) return [];
  if (sel.zone === 'tableau') return game.tableau[sel.index].slice(sel.cardIndex);
  if (sel.zone === 'waste') return [game.waste[game.waste.length - 1]];
  return [game.foundations[sel.index][game.foundations[sel.index].length - 1]];
}

function removeSelected() {
  if (sel.zone === 'tableau') {
    const moved = game.tableau[sel.index].splice(sel.cardIndex);
    const col = game.tableau[sel.index];
    if (col.length && !col[col.length - 1].up) col[col.length - 1].up = true;
    return moved;
  }
  if (sel.zone === 'waste') return [game.waste.pop()];
  return [game.foundations[sel.index].pop()];
}

function tryMoveToTableau(col) {
  if (!sel) return false;
  const cards = selectedCards();
  if (!cards.length) return false;
  const targetCol = game.tableau[col];
  const target = targetCol.length ? targetCol[targetCol.length - 1] : null;
  if (!canDropTableau(cards[0], target)) return false;
  snapshot();
  const moved = removeSelected();
  targetCol.push(...moved);
  sel = null;
  game.moves++;
  render();
  checkWin();
  return true;
}

function tryMoveToFoundation(suit) {
  if (!sel) return false;
  const cards = selectedCards();
  if (cards.length !== 1) {
    toast('기초에는 한 장씩만 올릴 수 있어요.', 'err');
    return false;
  }
  const target = game.foundations[suit] || [];
  if (!canPlaceFoundation(cards[0], target[target.length - 1] || null)) return false;
  snapshot();
  const moved = removeSelected();
  (game.foundations[suit] ||= []).push(moved[0]);
  sel = null;
  game.moves++;
  render();
  checkWin();
  return true;
}

function autoToFoundation(col, cardIndex) {
  const cards = game.tableau[col];
  const card = cards[cardIndex];
  if (!card || !card.up || cardIndex !== cards.length - 1) return false;
  const pile = game.foundations[card.s];
  if (!canPlaceFoundation(card, pile[pile.length - 1] || null)) return false;
  snapshot();
  pile.push(cards.pop());
  if (cards.length && !cards[cards.length - 1].up) cards[cards.length - 1].up = true;
  game.moves++;
  sel = null;
  render();
  checkWin();
  return true;
}

function drawFromStock() {
  if (!game.stock.length) {
    if (!game.waste.length) return;
    snapshot();
    game.stock = game.waste.reverse().map(c => ({ ...c, up: false }));
    game.waste = [];
    game.moves++;
    sel = null;
    render();
    setStatus('버린 카드를 다시 재고로 옮겼어요.');
    return;
  }
  snapshot();
  const n = Math.min(game.drawCount, game.stock.length);
  for (let i = 0; i < n; i++) {
    const card = game.stock.pop();
    card.up = true;
    game.waste.push(card);
  }
  game.moves++;
  sel = null;
  render();
}

function checkWin() {
  if (!isWon(game)) return false;
  game.won = true;
  setStatus('축하합니다! 모든 카드를 정리했어요.');
  showResult({
    title: '클리어! 🎉',
    sub: `${state.drawCount}장 뽑기 · ${game.moves}번의 이동`,
    icon: '🃏',
    game: 'solitaire',
    mode: state.drawCount === 3 ? 'solo_hard' : 'solo',
    outcome: 'win',
    matchId: state.matchId,
    restartLabel: '새 게임',
    onRestart: () => newGame()
  });
  return true;
}

function handleUndo() {
  const raw = state.undo.pop();
  if (!raw) {
    toast('되돌릴 동작이 없어요.', 'err');
    return;
  }
  restore(raw);
  render();
  setStatus('한 수 되돌렸어요.');
}

function handleClick(event) {
  const cardEl = event.target.closest('[data-zone]');
  if (!cardEl) return;
  const zone = cardEl.dataset.zone;

  if (zone === 'stock') {
    drawFromStock();
    return;
  }

  if (zone === 'waste') {
    if (!game.waste.length) return;
    const idx = Number(cardEl.dataset.card ?? game.waste.length - 1);
    if (sel && sel.zone === 'waste') { sel = null; render(); return; }
    selectFrom('waste', 0, idx);
    return;
  }

  if (zone === 'foundation') {
    const suit = cardEl.dataset.suit;
    if (sel && sel.zone !== 'foundation') {
      if (tryMoveToFoundation(suit)) return;
    }
    const pile = game.foundations[suit];
    if (!pile.length) {
      if (sel) tryMoveToFoundation(suit);
      return;
    }
    if (sel && sel.zone === 'foundation' && sel.index === suit) { sel = null; render(); return; }
    selectFrom('foundation', suit, pile.length - 1);
    return;
  }

  if (zone === 'tableau') {
    const col = Number(cardEl.dataset.index);
    const cards = game.tableau[col];
    if (!cards.length) {
      if (sel && tryMoveToTableau(col)) return;
      return;
    }
    const cardIndex = Number(cardEl.dataset.card ?? cards.length - 1);
    const card = cards[cardIndex];
    if (!card.up) {
      if (sel && cardIndex === cards.length - 1) tryMoveToTableau(col);
      return;
    }
    if (sel) {
      if (sel.zone === 'tableau' && sel.index === col) { sel = null; render(); return; }
      if (tryMoveToTableau(col)) return;
      sel = null;
    }
    selectFrom('tableau', col, cardIndex);
  }
}

function handleDoubleClick(event) {
  const cardEl = event.target.closest('[data-zone="tableau"]');
  if (!cardEl) return;
  const col = Number(cardEl.dataset.index);
  const cardIndex = Number(cardEl.dataset.card ?? -1);
  if (autoToFoundation(col, cardIndex)) return;
}

function sendSelectionToFoundation() {
  if (!sel) {
    toast('먼저 카드를 골라 주세요.', 'err');
    return;
  }
  const cards = selectedCards();
  if (cards.length !== 1) {
    toast('한 장만 골라 주세요.', 'err');
    return;
  }
  if (!tryMoveToFoundation(cards[0].s)) toast('지금은 기초에 올릴 수 없어요.', 'err');
}

function autoCollect() {
  let moved = false;
  for (let col = 0; col < 7; col++) {
    const cards = game.tableau[col];
    const top = cards[cards.length - 1];
    if (!top?.up) continue;
    const pile = game.foundations[top.s];
    if (canPlaceFoundation(top, pile[pile.length - 1] || null)) {
      pile.push(cards.pop());
      moved = true;
      game.moves++;
    }
  }
  if (game.waste.length) {
    const top = game.waste[game.waste.length - 1];
    const pile = game.foundations[top.s];
    if (canPlaceFoundation(top, pile[pile.length - 1] || null)) {
      pile.push(game.waste.pop());
      moved = true;
      game.moves++;
    }
  }
  if (!moved) {
    toast('지금 올릴 수 있는 카드가 없어요.');
    return;
  }
  sel = null;
  render();
  checkWin();
}

function init() {
  if (!$('board')) return;
  STEP = window.innerWidth < 640 ? 17 : 26;
  $('board').addEventListener('click', handleClick);
  $('board').addEventListener('dblclick', handleDoubleClick);
  $('board').addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleClick(event);
    }
  });
  $('new-game').addEventListener('click', () => {
    if (state.contractError) { loadContract(); return; }
    if (Casino.ticketId()) { toast('칩 계약 판은 한 번뿐입니다. 포기하려면 게임 위 계약 패널에서 「포기하고 칩 정산」을 누르세요.', 'err'); return; }
    newGame();
  });
  $('undo').addEventListener('click', handleUndo);
  $('to-foundation').addEventListener('click', sendSelectionToFoundation);
  $('auto-collect').addEventListener('click', autoCollect);
  document.querySelectorAll('[data-draw]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (Casino.ticketId()) { toast('칩 계약 판에서는 뽑기 방식을 바꿀 수 없습니다.', 'err'); return; }
      const n = Number(btn.dataset.draw);
      document.querySelectorAll('[data-draw]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      newGame(n);
    });
  });
  mountRewardNote('reward-note', 'solitaire', 'solo');
  if (Casino.ticketId()) { loadContract(); return; }
  newGame(1);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

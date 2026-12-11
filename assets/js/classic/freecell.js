// 프리셀 — 프리셀 4칸 + 기초 4칸 + 8열, 연속 이동 지원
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
  for (const s of SUITS) for (let r = 1; r <= 13; r++) deck.push({ r, s, up: true });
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

export function dealFreecell(rnd = Math.random) {
  const deck = shuffle(makeDeck(), rnd);
  const columns = [[], [], [], [], [], [], [], []];
  deck.forEach((card, i) => columns[i % 8].push(card));
  return {
    free: [null, null, null, null],
    columns,
    foundations: { S: [], H: [], D: [], C: [] },
    moves: 0,
    won: false
  };
}

export function isRun(cards) {
  if (!cards.length) return false;
  for (let i = 1; i < cards.length; i++) {
    const prev = cards[i - 1];
    const cur = cards[i];
    if (cur.r !== prev.r - 1 || isRed(cur.s) === isRed(prev.s)) return false;
  }
  return true;
}

export function canDropColumn(card, target) {
  if (!target) return true;
  return target.r === card.r + 1 && isRed(target.s) !== isRed(card.s);
}

export function canPlaceFoundation(card, top) {
  if (!top) return card.r === 1;
  return top.s === card.s && top.r === card.r - 1;
}

/** 한 번에 옮길 수 있는 카드 수 (프리셀 규칙) */
export function capacity(state, targetCol = -1) {
  const freeCells = state.free.filter(c => !c).length;
  let emptyCols = state.columns.filter(col => col.length === 0).length;
  if (targetCol >= 0 && state.columns[targetCol].length === 0) emptyCols -= 1;
  return (freeCells + 1) * Math.pow(2, Math.max(0, emptyCols));
}

export function isWon(state) {
  return SUITS.every(s => state.foundations[s].length === 13);
}

/* ---------------- 화면 ---------------- */

const state = { undo: [], matchId: '', contract: null, contractError: '' };
let game = null;
let sel = null;
let STEP = 24;
const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));

function snapshot() {
  state.undo.push(JSON.stringify({ free: game.free, columns: game.columns, foundations: game.foundations, moves: game.moves }));
  if (state.undo.length > 300) state.undo.shift();
}

function restore(raw) {
  const s = JSON.parse(raw);
  game.free = s.free;
  game.columns = s.columns;
  game.foundations = s.foundations;
  game.moves = s.moves;
  game.won = false;
  sel = null;
}

function newGame() {
  state.undo = [];
  state.matchId = newMatchId();
  if (state.contract?.target) {
    const rnd = state.contract.rnd;
    game = Bias.pickDeal(r => dealFreecell(r), state.contract.target, Bias.fcScore, rnd, 30);
  } else {
    game = dealFreecell();
  }
  sel = null;
  render();
  if (state.contract?.target) {
    setStatus(`칩 계약 · ${Casino.oddsTextFor('freecell', state.contract.ticket.odds)} · 실제 클리어/포기 결과로 칩을 정산합니다.`);
  } else {
    setStatus('카드는 모두 앞면이에요. 빈 칸을 활용해 A부터 쌓아 보세요.');
  }
}

async function loadContract() {
  state.contractError = '';
  setStatus('칩 계약을 확인하는 중…');
  try {
    const t = await Casino.contract('freecell');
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

function cardFace(card, selected) {
  const el = document.createElement('div');
  el.className = `cg-card-face ${isRed(card.s) ? 'red' : 'black'} up${selected ? ' sel' : ''}`;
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

  // 프리셀 4칸
  game.free.forEach((card, i) => {
    const pile = document.createElement('div');
    pile.className = 'cg-pile';
    pile.dataset.zone = 'free';
    pile.dataset.index = String(i);
    pile.setAttribute('role', 'button');
    pile.setAttribute('tabindex', '0');
    pile.setAttribute('aria-label', card ? `프리셀 ${i + 1}: ${rankChar(card.r)}${SUIT_CHAR[card.s]}` : `빈 프리셀 ${i + 1}`);
    if (card) {
      pile.append(cardFace(card, isSelected('free', i, 0)));
    } else {
      const slot = document.createElement('div');
      slot.className = 'cg-pile-slot';
      slot.textContent = '＋';
      pile.append(slot);
    }
    board.append(pile);
  });

  // 기초 4칸
  for (const s of SUITS) {
    const pile = document.createElement('div');
    pile.className = 'cg-pile';
    pile.dataset.zone = 'foundation';
    pile.dataset.suit = s;
    const cards = game.foundations[s];
    if (!cards.length) {
      const slot = document.createElement('div');
      slot.className = 'cg-pile-slot';
      slot.textContent = SUIT_CHAR[s];
      pile.append(slot);
    } else {
      const el = cardFace(cards[cards.length - 1], isSelected('foundation', s, cards.length - 1));
      el.dataset.zone = 'foundation';
      el.dataset.suit = s;
      pile.append(el);
    }
    board.append(pile);
  }

  // 8열
  const row = document.createElement('div');
  row.className = 'cg-tableau';
  game.columns.forEach((cards, col) => {
    const colEl = document.createElement('div');
    colEl.className = 'cg-col';
    colEl.dataset.zone = 'column';
    colEl.dataset.index = String(col);
    let offset = 0;
    if (!cards.length) {
      const slot = document.createElement('div');
      slot.className = 'cg-pile-slot';
      slot.textContent = '—';
      colEl.append(slot);
      colEl.style.height = 'calc(var(--ch, 90px))';
    }
    cards.forEach((card, i) => {
      const el = cardFace(card, isSelected('column', col, i));
      el.style.top = `${offset}px`;
      el.dataset.zone = 'column';
      el.dataset.index = String(col);
      el.dataset.card = String(i);
      colEl.append(el);
      offset += STEP;
    });
    if (cards.length) colEl.style.height = `calc(var(--ch, 90px) + ${Math.max(0, offset - STEP)}px)`;
    row.append(colEl);
  });
  board.append(row);

  $('move-count').textContent = String(game.moves);
  $('free-count').textContent = String(game.free.filter(Boolean).length);
  $('foundation-count').textContent = String(SUITS.reduce((n, s) => n + game.foundations[s].length, 0));
}

/* ---------------- 동작 ---------------- */

function selectedCards() {
  if (!sel) return [];
  if (sel.zone === 'column') return game.columns[sel.index].slice(sel.cardIndex);
  if (sel.zone === 'free') return game.free[sel.index] ? [game.free[sel.index]] : [];
  const pile = game.foundations[sel.index] || [];
  return pile.length ? [pile[pile.length - 1]] : [];
}

function removeSelected() {
  if (sel.zone === 'column') return game.columns[sel.index].splice(sel.cardIndex);
  if (sel.zone === 'free') {
    const card = game.free[sel.index];
    game.free[sel.index] = null;
    return [card];
  }
  return [game.foundations[sel.index].pop()];
}

function select(zone, index, cardIndex) {
  const cards = zone === 'column' ? game.columns[index].slice(cardIndex) : null;
  if (cards && !isRun(cards)) {
    toast('이어진 카드 묶음만 옮길 수 있어요.', 'err');
    return;
  }
  sel = { zone, index, cardIndex };
  render();
}

function tryMoveToColumn(col) {
  if (!sel) return false;
  const cards = selectedCards();
  if (!cards.length) return false;
  const targetCol = game.columns[col];
  const target = targetCol.length ? targetCol[targetCol.length - 1] : null;
  if (!canDropColumn(cards[0], target)) return false;
  const cap = capacity(game, col);
  if (cards.length > cap) {
    toast(`지금은 ${cards.length}장을 한 번에 옮길 수 없어요. (최대 ${cap}장)`, 'err');
    return false;
  }
  snapshot();
  const moved = removeSelected();
  targetCol.push(...moved);
  sel = null;
  game.moves++;
  render();
  checkWin();
  return true;
}

function tryMoveToFreeCell(index) {
  if (!sel) return false;
  const cards = selectedCards();
  if (cards.length !== 1) {
    toast('프리셀에는 한 장만 놓을 수 있어요.', 'err');
    return false;
  }
  if (game.free[index]) return false;
  snapshot();
  const moved = removeSelected();
  game.free[index] = moved[0];
  sel = null;
  game.moves++;
  render();
  return true;
}

function tryMoveToFoundation(suit) {
  if (!sel) return false;
  const cards = selectedCards();
  if (cards.length !== 1) {
    toast('기초에는 한 장씩만 올릴 수 있어요.', 'err');
    return false;
  }
  const pile = game.foundations[suit] || [];
  if (!canPlaceFoundation(cards[0], pile[pile.length - 1] || null)) return false;
  snapshot();
  const moved = removeSelected();
  (game.foundations[suit] ||= []).push(moved[0]);
  sel = null;
  game.moves++;
  render();
  checkWin();
  return true;
}

function autoToFoundation(zone, index, cardIndex) {
  let card;
  if (zone === 'column') card = game.columns[index][cardIndex];
  else if (zone === 'free') card = game.free[index];
  if (!card) return false;
  const pile = game.foundations[card.s];
  if (!canPlaceFoundation(card, pile[pile.length - 1] || null)) return false;
  snapshot();
  if (zone === 'column') game.columns[index].splice(cardIndex, 1);
  else game.free[index] = null;
  pile.push(card);
  sel = null;
  game.moves++;
  render();
  checkWin();
  return true;
}

function checkWin() {
  if (!isWon(game)) return false;
  game.won = true;
  setStatus('완성! 모든 카드를 기초에 쌓았어요.');
  showResult({
    title: '프리셀 클리어! 🎉',
    sub: `${game.moves}번의 이동으로 끝냈어요.`,
    icon: '🃏',
    game: 'freecell',
    mode: 'solo',
    outcome: 'win',
    matchId: state.matchId,
    restartLabel: '새 게임',
    onRestart: newGame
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
  const el = event.target.closest('[data-zone]');
  if (!el) return;
  const zone = el.dataset.zone;

  if (zone === 'free') {
    const index = Number(el.dataset.index);
    if (!game.free[index]) {
      if (sel) tryMoveToFreeCell(index);
      return;
    }
    if (sel && sel.zone === 'free' && sel.index === index) { sel = null; render(); return; }
    if (sel && sel.zone !== 'free') {
      if (tryMoveToFreeCell(index)) return;
      sel = null;
    }
    select('free', index, 0);
    return;
  }

  if (zone === 'foundation') {
    const suit = el.dataset.suit;
    if (sel && sel.zone !== 'foundation') {
      if (tryMoveToFoundation(suit)) return;
    }
    if (sel && sel.zone === 'foundation' && sel.index === suit) { sel = null; render(); return; }
    if (game.foundations[suit].length) select('foundation', suit, game.foundations[suit].length - 1);
    return;
  }

  const col = Number(el.dataset.index);
  const cards = game.columns[col];
  if (!cards.length) {
    if (sel && tryMoveToColumn(col)) return;
    if (sel && sel.zone === 'free') tryMoveToColumn(col);
    return;
  }
  const cardIndex = Number(el.dataset.card ?? cards.length - 1);
  if (sel) {
    if (sel.zone === 'column' && sel.index === col) { sel = null; render(); return; }
    if (tryMoveToColumn(col)) return;
    sel = null;
  }
  select('column', col, cardIndex);
}

function handleDoubleClick(event) {
  const el = event.target.closest('[data-zone]');
  if (!el) return;
  const zone = el.dataset.zone;
  if (zone === 'column') autoToFoundation('column', Number(el.dataset.index), Number(el.dataset.card ?? -1));
  if (zone === 'free') autoToFoundation('free', Number(el.dataset.index), 0);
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

function init() {
  if (!$('board')) return;
  STEP = window.innerWidth < 640 ? 16 : 24;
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
  mountRewardNote('reward-note', 'freecell', 'solo');
  if (Casino.ticketId()) { loadContract(); return; }
  newGame();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

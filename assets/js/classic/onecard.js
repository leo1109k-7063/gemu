// 원카드 — AI 대전, 공격 카드(2·A·조커) · J 점프 · Q 방향전환 · 7 무늬 변경 · 원카드 선언
import { showResult, newMatchId, toast, mountRewardNote } from '../classic-rewards.js?v=70';
import { isDevRevealEnabled, setDevRevealBadge } from '../dev-reveal.js?v=65';
import * as Bias from '../casino-bias.js?v=70';
import * as Casino from '../casino-api.js?v=70';

const COLORS = ['red', 'yellow', 'green', 'blue'];
const COLOR_LABEL = { red: '빨강', yellow: '노랑', green: '초록', blue: '파랑' };

/* ---------------- 순수 게임 규칙 ---------------- */

export function buildDeck() {
  const deck = [];
  let id = 0;
  for (const color of COLORS) {
    const push = (kind, label, value) => deck.push({ id: `c${id++}`, color, kind, label, value });
    for (const n of [1, 3, 4, 5, 6, 8, 9]) push('num', String(n), n);
    push('attack2', '2', 2);
    push('attack3', 'A', 11);
    push('skip', 'J', 12);
    push('reverse', 'Q', 13);
    push('wild', '7', 7);
  }
  for (let i = 0; i < 4; i++) deck.push({ id: `j${i}`, color: 'black', kind: 'joker', label: '★', value: 100 });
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

export function isPlayable(card, top, currentColor) {
  if (!top) return true;
  if (card.kind === 'joker' || card.kind === 'wild') return true;
  if (card.color === currentColor) return true;
  return card.value === top.value && card.kind !== 'joker';
}

export function drawCards(state, player, count) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (!state.deck.length) {
      if (state.discard.length <= 1) break;
      const top = state.discard.pop();
      state.deck = shuffle(state.discard);
      state.discard = [top];
    }
    const card = state.deck.pop();
    if (!card) break;
    state.hands[player].push(card);
    drawn.push(card);
  }
  if (state.hands[player].length > 1) state.declared[player] = true;
  return drawn;
}

export function createGame(rnd = Math.random) {
  const deck = shuffle(buildDeck(), rnd);
  const hands = [[], []];
  for (let i = 0; i < 5; i++) {
    hands[0].push(deck.pop());
    hands[1].push(deck.pop());
  }
  // 처음 버리는 카드는 숫자 카드로 고정합니다.
  let startIndex = deck.findIndex(c => c.kind === 'num');
  if (startIndex < 0) startIndex = deck.length - 1;
  const [first] = deck.splice(startIndex, 1);
  return {
    deck,
    discard: [first],
    hands,
    turn: 0,
    currentColor: first.color,
    declared: [true, true],
    over: null,
    log: []
  };
}

export function topCard(state) {
  return state.discard[state.discard.length - 1];
}

/**
 * 카드 내기
 * @returns {{ok:boolean, reason?:string, penalty?:boolean, draw?:number, skip?:boolean}}
 */
export function playCard(state, player, cardId, chosenColor = null) {
  if (state.over) return { ok: false, reason: 'over' };
  if (state.turn !== player) return { ok: false, reason: 'turn' };
  const hand = state.hands[player];
  const idx = hand.findIndex(c => c.id === cardId);
  if (idx < 0) return { ok: false, reason: 'no-card' };
  const card = hand[idx];
  if (!isPlayable(card, topCard(state), state.currentColor)) return { ok: false, reason: 'not-playable' };
  if ((card.kind === 'wild' || card.kind === 'joker') && !COLORS.includes(chosenColor)) {
    return { ok: false, reason: 'need-color' };
  }

  hand.splice(idx, 1);
  state.discard.push(card);
  state.currentColor = card.kind === 'wild' || card.kind === 'joker' ? chosenColor : card.color;

  const other = 1 - player;
  let draw = 0;
  let skip = false;
  if (card.kind === 'attack2') draw = 2;
  else if (card.kind === 'attack3') draw = 3;
  else if (card.kind === 'joker') draw = 4;
  else if (card.kind === 'skip') skip = true;
  else if (card.kind === 'reverse') skip = true; // 2인 대전에서는 한 번 더 내는 효과

  if (draw > 0) drawCards(state, other, draw);

  // 원카드 선언 확인
  if (hand.length === 0) {
    if (state.declared[player] === false) {
      drawCards(state, player, 2);
      state.declared[player] = true;
      state.turn = other;
      return { ok: true, penalty: true, card, draw: 2 };
    }
    state.over = { winner: player };
    return { ok: true, card, win: true, draw, skip };
  }

  if (hand.length === 1) state.declared[player] = false;
  state.turn = skip || draw > 0 ? player : other;
  return { ok: true, card, draw, skip };
}

/** 손에 낼 수 있는 카드 목록 */
export function playableCards(state, player) {
  const top = topCard(state);
  return state.hands[player].filter(c => isPlayable(c, top, state.currentColor));
}

/** AI가 고른 색 (손에 가장 많은 색) */
export function bestColor(hand) {
  const count = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const c of hand) if (count[c.color] != null) count[c.color] += 1;
  return Object.keys(count).sort((a, b) => count[b] - count[a])[0] || 'red';
}

export function aiChoose(state, difficulty = 'medium') {
  const hand = state.hands[1];
  const options = playableCards(state, 1);
  if (!options.length) return { type: 'draw' };
  const oppCount = state.hands[0].length;
  const attacks = options.filter(c => ['attack2', 'attack3', 'joker'].includes(c.kind));
  const normal = options.filter(c => c.kind === 'num');
  const wilds = options.filter(c => c.kind === 'wild' || c.kind === 'joker');

  if (difficulty === 'easy') {
    const pool = normal.length ? normal : options;
    const card = pool[Math.floor(Math.random() * pool.length)];
    return { type: 'play', cardId: card.id, color: bestColor(hand) };
  }
  if (difficulty === 'hard') {
    if (oppCount <= 2 && attacks.length) {
      const card = attacks.sort((a, b) => (b.kind === 'joker' ? 4 : b.kind === 'attack3' ? 3 : 2) - (a.kind === 'joker' ? 4 : a.kind === 'attack3' ? 3 : 2))[0];
      return { type: 'play', cardId: card.id, color: bestColor(hand) };
    }
    if (normal.length) {
      const card = normal[Math.floor(Math.random() * normal.length)];
      return { type: 'play', cardId: card.id, color: bestColor(hand) };
    }
    const safe = options.filter(c => !wilds.includes(c));
    const card = (safe.length ? safe : options)[0];
    return { type: 'play', cardId: card.id, color: bestColor(hand) };
  }
  // 보통: 공격 카드를 조금 아끼고 무작위로 냅니다.
  const pool = oppCount <= 2 && attacks.length ? attacks : (options.filter(c => c.kind !== 'joker').length ? options.filter(c => c.kind !== 'joker') : options);
  const card = pool[Math.floor(Math.random() * pool.length)];
  return { type: 'play', cardId: card.id, color: bestColor(hand) };
}

/* ---------------- 화면 ---------------- */

const state = { difficulty: 'medium', matchId: '', busy: false, pendingWild: null, contract: null, contractError: '', needContract: false };
let game = null;
const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));

function colorOf(card) {
  if (card.kind === 'wild' || card.kind === 'joker') return 'wild';
  return card.color;
}

function cardClass(card, { playable = false, small = false } = {}) {
  return `oc-card oc-${card.kind} oc-c-${colorOf(card)}${playable ? ' playable' : ''}${small ? ' small' : ''}`;
}

function cardMarkup(card) {
  return `<span class="oc-label">${card.label}</span><span class="oc-kind">${kindLabel(card.kind)}</span>`;
}

function cardEl(card, { playable = false, small = false } = {}) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = cardClass(card, { playable, small });
  el.dataset.cardId = card.id;
  el.setAttribute('aria-label', `${COLOR_LABEL[card.color] || '조커'} ${card.label}`);
  el.innerHTML = cardMarkup(card);
  return el;
}

/**
 * 개발자 디버그용 — AI 손패를 앞면으로 보여 주는 카드.
 * 실제 게임 상태나 규칙에는 영향을 주지 않고, 누를 수도 없습니다.
 */
function devCardEl(card) {
  const el = document.createElement('span');
  el.className = cardClass(card, { small: true }) + ' oc-dev-card';
  el.dataset.devReveal = 'onecard';
  el.setAttribute('aria-label', `개발자 공개: ${COLOR_LABEL[card.color] || '조커'} ${card.label}`);
  el.innerHTML = cardMarkup(card);
  return el;
}

function kindLabel(kind) {
  return ({
    num: '',
    attack2: '+2',
    attack3: '+3',
    skip: '점프',
    reverse: '방향',
    wild: '색 변경',
    joker: '+4'
  })[kind] || '';
}

function setStatus(text) {
  const el = $('cg-status');
  if (el) el.textContent = text;
}

function render() {
  if (!$('hand')) return;
  const top = topCard(game);
  const me = game.hands[0];
  const aiHand = game.hands[1];

  const topEl = $('discard');
  topEl.innerHTML = '';
  if (top) topEl.append(cardEl(top));

  $('current-color').textContent = COLOR_LABEL[game.currentColor] || '-';
  $('current-color').className = `oc-color-tag oc-bg-${game.currentColor}`;
  $('deck-count').textContent = String(game.deck.length);
  $('ai-count').textContent = String(aiHand.length);
  $('my-count').textContent = String(me.length);

  // 개발자 계정 + 설정 ON 일 때만 AI 손패를 앞면으로 보여 줍니다.
  const revealAiHand = isDevRevealEnabled('onecard');
  const aiRow = $('ai-hand');
  aiRow.innerHTML = '';
  if (revealAiHand) {
    aiRow.setAttribute('aria-label', 'AI 손패 (개발자 디버그: 공개됨)');
    aiHand.forEach(card => aiRow.append(devCardEl(card)));
  } else {
    aiRow.setAttribute('aria-label', 'AI 손패');
    aiHand.forEach(() => {
      const back = document.createElement('span');
      back.className = 'oc-card-back';
      aiRow.append(back);
    });
  }
  setDevRevealBadge(revealAiHand);

  const handEl = $('hand');
  handEl.innerHTML = '';
  const playable = new Set(playableCards(game, 0).map(c => c.id));
  me.forEach(card => {
    const el = cardEl(card, { playable: game.turn === 0 && playable.has(card.id) && !game.over });
    el.addEventListener('click', () => onPickCard(card, playable.has(card.id)));
    handEl.append(el);
  });

  const declareBtn = $('declare');
  declareBtn.disabled = !(game.hands[0].length === 1 && game.declared[0] === false && !game.over);
  declareBtn.classList.toggle('oc-shake', !declareBtn.disabled);

  const drawBtn = $('draw');
  drawBtn.disabled = game.turn !== 0 || !!game.over || state.busy;
}

function onPickCard(card, ok) {
  if (!game || state.busy || game.over) return;
  if (game.turn !== 0) {
    toast('상대 차례예요.', 'err');
    return;
  }
  if (!ok) {
    toast('지금 낼 수 없는 카드예요.', 'err');
    return;
  }
  if (card.kind === 'wild' || card.kind === 'joker') {
    state.pendingWild = card;
    openColorPicker();
    return;
  }
  doPlay(0, card.id, null);
}

function doPlay(player, cardId, color) {
  const result = playCard(game, player, cardId, color);
  if (!result.ok) {
    if (result.reason === 'need-color') openColorPicker();
    else toast('낼 수 없는 카드예요.', 'err');
    return;
  }
  render();
  if (result.penalty) {
    toast(player === 0 ? '원카드 선언을 잊어서 카드 2장을 받았어요!' : 'AI가 원카드 선언을 놓쳤어요!', player === 0 ? 'err' : 'ok');
  }
  if (result.draw > 0) {
    const who = player === 0 ? '상대' : '내가';
    toast(`${who} ${result.draw}장을 받았어요.`, player === 0 ? 'ok' : 'err');
  }
  if (game.over) {
    finish(game.over.winner === 0 ? 'win' : 'lose');
    return;
  }
  if (game.turn === 1) scheduleAi();
  else setStatus('내 차례예요. 낼 카드를 고르세요.');
}

function aiLevel() {
  // 칩 계약 판에서는 설정 확률에 맞춘 세기(유리한 판=쉬움, 불리한 판=어려움)를 씁니다.
  return state.contract?.target ? Bias.ocAiLevel(state.contract.target) : state.difficulty;
}

function scheduleAi() {
  // AI도 한 장이 남으면 '원카드'를 선언합니다. 난이도가 높을수록 잘 선언해요.
  if (game.hands[1].length === 1 && game.declared[1] === false && !game.over) {
    const chance = { easy: 0.5, medium: 0.8, hard: 1 }[aiLevel()] ?? 0.8;
    if (Math.random() < chance) {
      game.declared[1] = true;
      toast('AI: 원카드! 🃏');
    }
  }
  setStatus('AI가 생각 중이에요…');
  state.busy = true;
  render();
  setTimeout(() => {
    const choice = aiChoose(game, aiLevel());
    state.busy = false;
    if (choice.type === 'draw') {
      const drawn = drawCards(game, 1, 1);
      const canPlay = drawn.length && isPlayable(drawn[0], topCard(game), game.currentColor);
      if (canPlay) {
        const again = aiChoose(game, aiLevel());
        if (again.type === 'play') { doPlay(1, again.cardId, again.color); return; }
      }
      game.turn = 0;
      render();
      setStatus('AI가 카드를 뽑았어요. 내 차례예요.');
      return;
    }
    doPlay(1, choice.cardId, choice.color);
  }, 780);
}

function finish(outcome) {
  const label = outcome === 'win' ? '승리!' : '패배';
  setStatus(outcome === 'win' ? '승리했어요! 손의 카드를 모두 냈습니다.' : 'AI가 먼저 카드를 다 냈어요.');
  showResult({
    title: outcome === 'win' ? '원카드 승리! 🎉' : '아쉬워요, 패배',
    sub: `${MODE_TEXT[state.difficulty]} 대전`,
    icon: outcome === 'win' ? '🃏' : '😢',
    game: 'onecard',
    mode: `ai_${state.difficulty}`,
    outcome,
    matchId: state.matchId,
    restartLabel: '새 게임',
    onRestart: newGame
  });
}

const MODE_TEXT = { easy: '쉬움', medium: '보통', hard: '어려움' };

function openColorPicker() {
  const picker = $('color-picker');
  picker.hidden = false;
  picker.querySelectorAll('button').forEach(btn => {
    btn.onclick = () => {
      picker.hidden = true;
      const card = state.pendingWild;
      state.pendingWild = null;
      if (card) doPlay(0, card.id, btn.dataset.color);
    };
  });
}

function newGame() {
  const rnd = state.contract?.rnd || Math.random;
  game = createGame(rnd);
  if (state.contract?.target) Bias.ocShape(game, state.contract.target, rnd);
  state.busy = false;
  state.pendingWild = null;
  state.matchId = newMatchId();
  $('color-picker').hidden = true;
  render();
  if (state.contract?.target) {
    setStatus(`칩 계약 · ${Casino.oddsTextFor('onecard', state.contract.ticket.odds)} · 실제 승패로 칩을 정산합니다. 내 차례예요.`);
  } else {
    setStatus('내 차례예요. 낼 카드를 고르세요.');
  }
  mountRewardNote('reward-note', 'onecard', `ai_${aiLevel()}`);
}

async function loadContract() {
  state.contractError = '';
  state.needContract = true;
  setStatus('칩 계약을 확인하는 중…');
  try {
    const t = await Casino.contract('onecard');
    if (!t) { state.needContract = false; newGame(); return; }
    if (t.settled_at) {
      state.contractError = '이미 정산한 게임입니다. 카지노 센터에서 새 게임을 시작하세요.';
      setStatus(state.contractError);
      return;
    }
    state.contract = { target: Bias.normalizeTarget(t.target), rnd: Bias.makeRng(t.seed ?? 1), ticket: t };
    state.needContract = false;
    newGame();
  } catch (e) {
    state.contractError = Casino.errorText(e) + ' 「새 게임」을 누르면 다시 확인합니다.';
    setStatus(state.contractError);
  }
}

function handleDraw() {
  if (!game || state.busy || game.over || game.turn !== 0) return;
  const before = game.hands[0].length;
  const drawn = drawCards(game, 0, 1);
  if (!drawn.length) {
    toast('남은 카드가 없어요.', 'err');
    return;
  }
  const card = drawn[0];
  if (isPlayable(card, topCard(game), game.currentColor)) {
    render();
    setStatus(`「${card.label}」 카드를 뽑았어요. 바로 낼 수 있어요!`);
  } else {
    game.turn = 1;
    render();
    setStatus('쓸 수 있는 카드가 없어 한 장 받고 차례를 넘겼어요.');
    scheduleAi();
  }
  if (game.hands[0].length === before + 1 && game.hands[0].length === 1) game.declared[0] = false;
}

function handleDeclare() {
  if (!game || game.hands[0].length !== 1) return;
  game.declared[0] = true;
  render();
  toast('원카드! 🎉');
}

function init() {
  if (!$('hand')) return;
  $('new-game').addEventListener('click', () => {
    if (state.contractError) { loadContract(); return; }
    if (Casino.ticketId()) { toast('칩 계약은 한 판으로 끝납니다. 카지노 센터에서 새로 시작하세요.', 'err'); return; }
    newGame();
  });
  $('draw').addEventListener('click', handleDraw);
  $('declare').addEventListener('click', handleDeclare);
  document.querySelectorAll('[data-level]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.difficulty = btn.dataset.level;
      document.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      newGame();
    });
  });
  if (Casino.ticketId()) {
    // 칩 계약 판에서는 설정 확률이 AI 세기를 정하므로 난이도 버튼을 잠급니다.
    document.querySelectorAll('[data-level]').forEach(b => {
      b.disabled = true;
      b.title = '칩 계약 판에서는 설정 확률에 따라 AI 세기가 정해집니다.';
    });
    loadContract();
    return;
  }
  newGame();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

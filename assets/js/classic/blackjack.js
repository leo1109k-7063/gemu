// 블랙잭 21 — AI 딜러 대전, 히트 · 스탠드 · 더블다운, 5라운드 매치
import { showResult, newMatchId, toast, mountRewardNote } from '../classic-rewards.js?v=20261229testblock1';
import { isDevRevealEnabled, setDevRevealBadge } from '../dev-reveal.js?v=112';
import * as Bias from '../casino-bias.js?v=20261229bj2';
import * as Casino from '../casino-api.js?v=20261229testblock1';
import { openBet, showContract, showSettle } from '../pages/casino-bet.js?v=20261229testblock1';

const SUITS = ['S', 'H', 'D', 'C'];
const SUIT_CHAR = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANK_CHAR = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
const isRed = s => s === 'H' || s === 'D';
const rankChar = r => RANK_CHAR[r] || String(r);

export const START_CHIPS = 300;
export const GOAL_CHIPS = 500;
export const BET = 50;
export const MAX_ROUNDS = 5;

/* ---------------- 순수 게임 규칙 ---------------- */

export function makeShoe(rnd = Math.random) {
  const cards = [];
  for (let d = 0; d < 2; d++) {
    for (const s of SUITS) for (let r = 1; r <= 13; r++) cards.push({ r, s });
  }
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function handValue(cards) {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.r === 1) { aces++; total += 11; }
    else total += Math.min(10, card.r);
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return total;
}

export function isBlackjack(cards) {
  return cards.length === 2 && handValue(cards) === 21;
}

/**
 * 한 라운드 결과 계산
 * @returns {{result:'win'|'lose'|'push'|'blackjack', payout:number, player:number, dealer:number}}
 */
export function settleRound(playerCards, dealerCards, bet) {
  const player = handValue(playerCards);
  const dealer = handValue(dealerCards);
  const playerBJ = isBlackjack(playerCards);
  const dealerBJ = isBlackjack(dealerCards);
  // 나와 딜러가 둘 다 버스트(21 초과)면 무승부로 판돈을 돌려받습니다.
  if (player > 21 && dealer > 21) return { result: 'push', payout: bet, player, dealer };
  if (player > 21) return { result: 'lose', payout: 0, player, dealer };
  if (dealerBJ && !playerBJ) return { result: 'lose', payout: 0, player, dealer };
  if (playerBJ && dealerBJ) return { result: 'push', payout: bet, player, dealer };
  if (playerBJ) return { result: 'blackjack', payout: Math.floor(bet * 2.5), player, dealer };
  if (dealer > 21 || player > dealer) return { result: 'win', payout: bet * 2, player, dealer };
  if (player === dealer) return { result: 'push', payout: bet, player, dealer };
  return { result: 'lose', payout: 0, player, dealer };
}

export function createGame(rnd = Math.random) {
  return {
    chips: START_CHIPS,
    bet: BET,
    rounds: 0,
    shoe: makeShoe(rnd),
    player: [],
    dealer: [],
    phase: 'ready',
    history: [],
    over: false,
    outcome: null
  };
}

/* ---------------- 화면 ---------------- */

let game = null;
const ui = { matchId: '', busy: false, contract: null, contractError: '', round: null, needContract: false };
const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));

function cardEl(card, { hidden = false } = {}) {
  if (hidden) {
    const back = document.createElement('div');
    back.className = 'cg-card-face back';
    back.style.position = 'relative';
    back.innerHTML = '<span class="cg-card-back" style="position:absolute;inset:0;border-radius:8px"></span>';
    return back;
  }
  const el = document.createElement('div');
  el.className = `cg-card-face ${isRed(card.s) ? 'red' : 'black'} up`;
  el.style.position = 'relative';
  el.innerHTML =
    `<span class="cg-card-rank">${rankChar(card.r)}</span>` +
    `<span class="cg-card-suit">${SUIT_CHAR[card.s]}</span>` +
    `<span class="cg-card-center">${SUIT_CHAR[card.s]}</span>`;
  return el;
}

function draw() {
  if (game.shoe.length < 15) game.shoe = makeShoe();
  return game.shoe.pop();
}

function setStatus(text, tone = '') {
  const el = $('cg-status');
  if (!el) return;
  el.textContent = text;
  el.dataset.tone = tone;
}

function render() {
  if (!$('dealer-cards')) return;
  // 개발자 계정 + 설정 ON 일 때만 딜러 홀카드를 앞면으로 보여 줍니다.
  // 승패·딜러 스탠드 규칙은 그대로이고 표시만 바뀝니다.
  const revealHoleCard = isDevRevealEnabled('blackjack');
  const holeHiddenByRules = game.phase === 'player' && game.dealer.length >= 2;

  const dealerEl = $('dealer-cards');
  dealerEl.innerHTML = '';
  game.dealer.forEach((card, i) => {
    const hiddenByRules = i === 1 && game.phase === 'player';
    const el = cardEl(card, { hidden: hiddenByRules && !revealHoleCard });
    if (hiddenByRules && revealHoleCard) el.classList.add('dev-revealed');
    dealerEl.append(el);
  });

  const playerEl = $('player-cards');
  playerEl.innerHTML = '';
  game.player.forEach(card => playerEl.append(cardEl(card)));

  const dealerShown = game.phase === 'player'
    ? (revealHoleCard ? handValue(game.dealer) : handValue(game.dealer.slice(0, 1)))
    : handValue(game.dealer);
  const dealerTotalEl = $('dealer-total');
  dealerTotalEl.textContent = game.dealer.length ? String(dealerShown) : '-';
  dealerTotalEl.classList.toggle('dev-revealed-total', revealHoleCard && holeHiddenByRules);
  dealerTotalEl.title = revealHoleCard && holeHiddenByRules ? '개발자 디버그: 숨은 카드까지 포함한 합계' : '';
  setDevRevealBadge(revealHoleCard && holeHiddenByRules);
  $('player-total').textContent = game.player.length ? String(handValue(game.player)) : '-';
  $('chips').textContent = String(game.chips);
  $('bet-amount').textContent = String(game.bet);
  $('round-count').textContent = `${game.rounds} / ${MAX_ROUNDS}`;

  $('hit').disabled = game.phase !== 'player' || ui.busy;
  $('stand').disabled = game.phase !== 'player' || ui.busy;
  $('double').disabled = game.phase !== 'player' || ui.busy || game.chips < game.bet || game.player.length !== 2;
  $('deal').disabled = game.phase === 'player' || game.over || ui.busy || ui.needContract;
  $('deal').textContent = game.rounds === 0 ? '라운드 시작' : '다음 라운드';
}

function startRound() {
  if (game.over || game.phase === 'player' || ui.busy) return;
  if (game.rounds >= MAX_ROUNDS) {
    finishMatch();
    return;
  }
  if (game.chips < BET) {
    setStatus('칩이 부족해 더 플레이할 수 없어요.', 'err');
    finishMatch();
    return;
  }
  const net = game.chips - START_CHIPS;
  game.chips -= BET;
  game.bet = BET;
  game.rounds += 1;
  if (ui.contract?.target) {
    // 카지노 계약: 이번 라운드 성향(승/무/패)에 맞춰 딜러 패를 그 확률 근처로 배분합니다.
    const rnd = ui.contract.rnd;
    ui.round = Bias.bjRoundTarget(ui.contract.target, net, MAX_ROUNDS - game.rounds + 1, rnd);
    Bias.bjOpen(game.shoe, ui.round, rnd);
  }
  game.player = [draw(), draw()];
  game.dealer = [draw(), draw()];
  game.phase = 'player';
  render();

  if (isBlackjack(game.player) || isBlackjack(game.dealer)) {
    resolve();
    return;
  }
  setStatus(`${game.rounds}라운드 · 히트 또는 스탠드를 고르세요.`);
}

function hit() {
  if (game.phase !== 'player' || ui.busy) return;
  game.player.push(draw());
  render();
  const total = handValue(game.player);
  if (total > 21) {
    // 딜러도 버스트하면 무승부이므로, 버스트로 바로 끝내지 않고 딜러 차례를 진행합니다.
    setStatus('버스트! 21을 넘었어요. 딜러 결과를 기다립니다…', 'err');
    resolve();
    return;
  }
  if (total === 21) {
    setStatus('21! 스탠드합니다.');
    resolve();
    return;
  }
  setStatus(`${total}입니다. 더 받을까요?`);
}

function stand() {
  if (game.phase !== 'player' || ui.busy) return;
  resolve();
}

function doubleDown() {
  if (game.phase !== 'player' || ui.busy) return;
  if (game.chips < game.bet) {
    toast('더블다운할 칩이 부족해요.', 'err');
    return;
  }
  game.chips -= game.bet;
  game.bet *= 2;
  game.player.push(draw());
  render();
  if (handValue(game.player) > 21) setStatus('더블다운! 버스트! 21을 넘었어요. 딜러 결과를 기다립니다…', 'err');
  else setStatus('더블다운! 카드 한 장을 더 받고 스탠드합니다.');
  resolve();
}

function resolve() {
  game.phase = 'dealer';
  ui.busy = true;
  render();
  setTimeout(() => {
    const playDealer = () => {
      const dealerTotal = handValue(game.dealer);
      if (dealerTotal < 17) {
        let card = null;
        if (ui.contract?.target && ui.round) card = Bias.bjDealerCard(game.shoe, ui.round, game.dealer, ui.contract.rnd, game.player);
        game.dealer.push(card || draw());
        render();
        setTimeout(playDealer, 620);
        return;
      }
      const settle = settleRound(game.player, game.dealer, game.bet);
      game.chips += settle.payout;
      game.history.push(settle);
      game.phase = 'ready';
      ui.busy = false;
      render();
      const text = {
        win: `승리! ${game.bet}칩을 땄어요.`,
        blackjack: `블랙잭! ${settle.payout}칩을 받았어요.`,
        lose: '패배… 이번 판은 딜러가 이겼어요.',
        push: '비겼어요. 참가비를 돌려받았어요.'
      }[settle.result];
      setStatus(`${text} (내 ${settle.player} · 딜러 ${settle.dealer})`, settle.result === 'lose' ? 'err' : 'ok');
      if (game.chips >= GOAL_CHIPS) {
        finishMatch(true);
      } else if (game.rounds >= MAX_ROUNDS || game.chips < BET) {
        setTimeout(() => finishMatch(false), 700);
      }
    };
    playDealer();
  }, 500);
}

function finishMatch(goal = false) {
  if (game.over) return;
  game.over = true;
  const win = goal || game.chips > START_CHIPS;
  const drawMatch = !goal && game.chips === START_CHIPS;
  game.outcome = goal ? 'win' : drawMatch ? 'draw' : win ? 'win' : 'lose';
  render();
  if (game.outcome === 'win') {
    setStatus(`목표 달성! ${game.chips}칩으로 마쳤어요.`);
  } else if (game.outcome === 'draw') {
    setStatus('칩이 그대로예요. 무승부로 마쳤습니다.');
  } else {
    setStatus(`아쉬워요. ${game.chips}칩으로 마쳤습니다.`);
  }
  showResult({
    title: game.outcome === 'win' ? '블랙잭 승리! 🎉' : game.outcome === 'draw' ? '무승부' : '아쉬운 패배',
    sub: `5라운드 결과 · ${game.chips}칩 (시작 ${START_CHIPS}칩 · 목표 ${GOAL_CHIPS}칩)`,
    icon: game.outcome === 'win' ? '🃏' : game.outcome === 'draw' ? '🤝' : '😢',
    game: 'blackjack',
    mode: 'ai_medium',
    outcome: game.outcome,
    matchId: ui.matchId,
    restartLabel: '새 매치',
    onRestart: () => (ui.contract?.ticket ? startFlow() : newMatch())
  });
}

function newMatch() {
  game = createGame();
  ui.matchId = newMatchId();
  ui.busy = false;
  ui.round = null;
  render();
  if (ui.contract?.target) {
    setStatus(`칩 계약 · ${Casino.oddsTextFor('blackjack', ui.contract.ticket.odds)} · 실제 승패로 칩을 정산합니다. 5라운드 안에 ${GOAL_CHIPS}칩을 모아 보세요.`);
  } else {
    setStatus(`새 매치를 시작해요. ${START_CHIPS}칩을 가지고 5라운드 안에 ${GOAL_CHIPS}칩을 모아 보세요.`);
  }
  mountRewardNote('reward-note', 'blackjack', 'ai_medium');
}

function adoptContract(ticket) {
  ui.contract = { target: Bias.normalizeTarget(ticket.target), rnd: Bias.makeRng(ticket.seed ?? 1), ticket };
  ui.contractError = '';
  ui.needContract = false;
  Casino.adoptTicket('blackjack', ticket);
  showContract('blackjack', ticket);
  newMatch();
  setStatus(`칩 계약 · ${Casino.oddsTextFor('blackjack', ticket.odds)} · 5라운드 안에 ${GOAL_CHIPS}칩을 모으면 이익으로 정산합니다.`, 'ok');
}

/** 게임 안 참가 창 → 0이면 일반 플레이, 1칩 이상이면 칩 계약으로 시작합니다. */
async function startFlow() {
  ui.needContract = true;
  render();
  setStatus('참가비를 고르는 중…');
  const res = await openBet({
    game: 'blackjack',
    title: '블랙잭 21',
    note: '한 판(최대 5라운드)에 한 번 참가비를 냅니다. 0을 고르면 칩 없이 일반 플레이입니다.'
  });
  ui.needContract = false;
  if (res.ticket) { adoptContract(res.ticket); return; }
  Casino.releaseTicket();
  ui.contract = null;
  showContract('blackjack', null);
  newMatch();
}

async function loadContract() {
  ui.contractError = '';
  ui.needContract = true;
  setStatus('칩 계약을 확인하는 중…');
  render();
  try {
    const t = await Casino.contract('blackjack');
    if (!t) { ui.needContract = false; newMatch(); return; }
    if (t.settled_at) {
      ui.contractError = '이미 정산한 게임입니다. 그린 센터에서 새 게임을 시작하세요.';
      setStatus(ui.contractError, 'err');
      render();
      return;
    }
    ui.contract = { target: Bias.normalizeTarget(t.target), rnd: Bias.makeRng(t.seed ?? 1), ticket: t };
    ui.needContract = false;
    newMatch();
  } catch (e) {
    ui.contractError = Casino.errorText(e) + ' 「새 게임」을 누르면 다시 확인합니다.';
    setStatus(ui.contractError, 'err');
    render();
  }
}

function init() {
  if (!$('dealer-cards')) return;
  $('deal').addEventListener('click', startRound);
  $('hit').addEventListener('click', hit);
  $('stand').addEventListener('click', stand);
  $('double').addEventListener('click', doubleDown);
  $('new-game').addEventListener('click', () => {
    if (ui.contractError) { loadContract(); return; }
    if (Casino.ticketId()) { toast('칩 계약은 한 판으로 끝납니다. 그린 센터에서 새로 시작하세요.', 'err'); return; }
    if (ui.contract?.ticket && !game.over) { toast('칩 계약은 한 판으로 끝납니다. 이번 판을 마친 뒤 「다시 참가」로 새 참가비를 낼 수 있어요.', 'err'); return; }
    if (ui.contract?.ticket) { startFlow(); return; }
    newMatch();
  });
  window.addEventListener('casino-settled', event => {
    if (event.detail?.id) showSettle(event.detail);
  });
  if (Casino.ticketId()) { game = createGame(); ui.needContract = true; render(); loadContract(); return; }
  game = createGame();
  ui.needContract = true;
  render();
  startFlow();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

// 카지노 테이블 — 설정된 승/무/패 확률을 실제 딜러 패·게임 난이도에 반영하는 순수 모듈
// 서버(gemu_casino_start)가 티켓마다 target('win'|'push'|'lose')과 seed를 발급하고,
// 각 게임은 이 모듈로 그 판의 딜러/패/덱을 구성합니다. 승패 판정과 칩 정산은 실제 게임 결과를 따릅니다.
// DOM·외부 모듈 의존이 없어 node에서 그대로 시뮬레이션할 수 있습니다.

/* ---------------- 공용 ---------------- */

/** mulberry32 — 같은 seed면 같은 덱이 나오는 결정적 난수 */
export function makeRng(seed) {
  let a = (Number(seed) >>> 0) || 0x9e3779b9;
  return function rnd() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleInPlace(cards, rnd = Math.random) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function normalizeTarget(target) {
  if (target === 'win' || target === 'lose' || target === 'push') return target;
  if (target === 'draw') return 'push';
  return null;
}

/** 무승부(원금 회수)가 실제로 나올 수 있는 게임인지 */
export const PUSH_GAMES = { blackjack: true, baccarat: true, poker: true, slots: false, roulette: false, onecard: false, solitaire: false, freecell: false };
export const hasPush = game => PUSH_GAMES[game] === true;

/* ---------------- 블랙잭 ---------------- */

const BJ_VALUE = r => (r === 1 ? 11 : Math.min(10, r));

export function bjTotal(cards) {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.r === 1) { aces++; total += 11; }
    else total += Math.min(10, card.r);
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return total;
}

/* ---------- 패 조합의 좋고 나쁨(라운드 승률) 계산 ---------- */

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

let STD_SHOE = null;
function stdShoe() {
  if (STD_SHOE) return STD_SHOE;
  const out = [];
  for (let d = 0; d < 2; d++) for (const s of ['S', 'H', 'D', 'C']) for (let r = 1; r <= 13; r++) out.push({ r, s });
  return (STD_SHOE = out);
}

// 같은 합계라도 소프트/하드에 따라 결과 분포가 달라지므로 서명별로 캐시합니다.
const DIST_CACHE = new Map();

/** 손패에서 17 이상이 될 때까지 받는 플레이(참조 정책)의 최종 합계 분포 */
function finalDist(cards) {
  const sign = cards.map(c => c.r).sort((a, b) => a - b).join(',') + '|' + bjTotal(cards);
  const hit = DIST_CACHE.get(sign);
  if (hit) return hit;
  const shoe = stdShoe();
  const N = 600;
  const counts = new Array(23).fill(0); // 22 = 버스트
  const base = cards.slice();
  for (let i = 0; i < N; i++) {
    const hand = base.slice();
    let guard = 0;
    while (bjTotal(hand) < 17 && guard++ < 12) hand.push(shoe[(Math.random() * shoe.length) | 0]);
    const t = bjTotal(hand);
    counts[t > 21 ? 22 : t]++;
  }
  const dist = counts.map(c => c / N);
  DIST_CACHE.set(sign, dist);
  return dist;
}

/** 이 오프닝(내 패·딜러 패)에서 "참조 플레이"로 이길 확률 */
export function bjWinProb(p, d) {
  const pd = finalDist(p);
  const dd = finalDist(d);
  const pBust = pd[22], dBust = dd[22];
  let win = 0;
  let push = 0;
  for (let i = 0; i <= 21; i++) {
    if (!pd[i]) continue;
    for (let j = 0; j <= 21; j++) {
      if (!dd[j]) continue;
      const w = pd[i] * dd[j];
      if (i > j) win += w;
      else if (i === j) push += w;
    }
  }
  win += (1 - pBust) * dBust; // 딜러가 버스트하면 내가 살아 있는 한 승리
  return clamp(win, 0, 1);
}

/**
 * 이번 라운드에 노릴 결과와 그 세기.
 * center 는 "참조 플레이로 이길 확률"의 목표값이며, 딜러 패를 그 확률 근처로 배분합니다.
 * (0.5 = 완전 무작위, 0.8 = 내가 유리한 흐름, 0.2 = 딜러가 유리한 흐름)
 */
export function bjRoundTarget(target, net, roundsLeft, rnd = Math.random) {
  const last = roundsLeft <= 1;
  if (target === 'win') {
    if (net > 0) return { outcome: last ? 'win' : 'neutral', center: last ? 0.70 : 0.56 };
    if (net < 0) return { outcome: 'win', center: last ? 0.64 : 0.56 };
    return { outcome: 'win', center: rnd() < 0.7 ? 0.56 : 0.52 };
  }
  if (target === 'lose') {
    if (net > 0) return { outcome: 'lose', center: last ? 0.18 : 0.24 };
    if (net < 0) return { outcome: last ? 'lose' : 'neutral', center: last ? 0.2 : 0.44 };
    return { outcome: last ? 'lose' : 'neutral', center: last ? 0.2 : 0.3 };
  }
  // push(무승부): 최종 순손익 0을 노립니다.
  if (net > 0) return { outcome: 'lose', center: last ? 0.22 : 0.3 };
  if (net < 0) return { outcome: 'win', center: last ? 0.64 : 0.56 };
  if (last) return { outcome: 'push', center: 0.5 };
  return rnd() < 0.45 ? { outcome: 'push', center: 0.5 } : { outcome: rnd() < 0.5 ? 'win' : 'lose', center: 0.5 };
}

function pickIndices(shoe, count, rnd) {
  const idx = [];
  const n = shoe.length;
  if (n < count) return null;
  while (idx.length < count) {
    const k = Math.floor(rnd() * n);
    if (!idx.includes(k)) idx.push(k);
  }
  return idx;
}

/**
 * 오프닝 4장을 목표 결과에 맞게 뽑아 덱 맨 위에 놓습니다.
 * 실제 배분 순서는 내 카드 2장 → 딜러 업카드 → 딜러 홀카드이며, draw()는 덱 끝에서 꺼냅니다.
 * @returns {boolean} 목표에 맞는 4장을 찾았는지
 */
export function bjOpen(shoe, plan, rnd = Math.random) {
  const want = typeof plan === 'string' ? normalizeTarget(plan) : normalizeTarget(plan?.outcome);
  const center = typeof plan === 'object' && plan ? (plan.center ?? 0.5) : want === 'win' ? 0.78 : want === 'lose' ? 0.24 : 0.5;
  if (!want || shoe.length < 12) return false;
  // 목표 결과에 얼마나 맞는지 = 가중치. 극단(무조건 승/무조건 패)은 피해 자연스러운 패 흐름을 남깁니다.
  const weight = (p, d) => {
    const pt = bjTotal(p);
    const dt = bjTotal(d);
    if (pt > 21 || dt > 21) return 0;
    if (want === 'push') {
      if (dt < 17) return 0.04; // 딜러가 더 받아야 하면 무승부 기대는 낮게
      if (pt === dt) return 0.7;
      return Math.abs(pt - dt) === 1 ? 0.26 : 0.02;
    }
    const pw = bjWinProb(p, d);
    // 가우시안 가중치: center 근처의 패 조합을 선호하되 양쪽 모두 가능성을 남깁니다.
    const z = (pw - center) / 0.12;
    return Math.exp(-z * z);
  };
  for (let attempt = 0; attempt < 240; attempt++) {
    const idx = pickIndices(shoe, 4, rnd);
    if (!idx) return false;
    const p = [shoe[idx[0]], shoe[idx[1]]];
    const d = [shoe[idx[2]], shoe[idx[3]]];
    if (rnd() >= weight(p, d)) continue;
    if (bjTotal(p) > 21 || bjTotal(d) > 21) continue;
    // 덱에서 빼고, draw()가 꺼내는 순서(내 카드 → 딜러)대로 다시 올립니다.
    const taken = idx.map(k => shoe[k]);
    for (const k of [...idx].sort((a, b) => b - a)) shoe.splice(k, 1);
    shoe.push(taken[3], taken[2], taken[1], taken[0]);
    return true;
  }
  return false;
}

/**
 * 딜러가 17 미만일 때 뽑을 카드를 목표에 맞게 고릅니다(불리/유리 히트 카드 보정).
 * @returns {object|null} 덱에서 꺼낸 카드
 */
export function bjDealerCard(shoe, plan, dealerCards, rnd = Math.random) {
  const want = typeof plan === 'string' ? normalizeTarget(plan) : normalizeTarget(plan?.outcome);
  const total = bjTotal(dealerCards);
  if (!want || !shoe.length || want === 'push' || want === 'neutral') return null;
  const wantBust = want === 'win';
  const wantStand = want === 'lose';
  const limit = 21 - total; // 이 값을 넘는 카드가 나오면 버스트
  const test = card => {
    const v = BJ_VALUE(card.r);
    if (wantBust) return v > limit;
    if (wantStand) return v <= limit && total + v >= 17;
    return false;
  };
  // 흐름을 살짝만 기울입니다(55%). 나머지는 자연스러운 드로우.
  if (rnd() < 0.55) {
    const pool = [];
    for (let i = 0; i < shoe.length; i++) if (test(shoe[i])) pool.push(i);
    if (pool.length) {
      const k = pool[Math.floor(rnd() * pool.length)];
      return shoe.splice(k, 1)[0];
    }
  }
  return shoe.splice(Math.floor(rnd() * shoe.length), 1)[0];
}

/* ---------------- 원카드 ---------------- */

const OC_ATTACK = new Set(['attack2', 'attack3', 'joker']);
const OC_WILD = new Set(['wild', 'joker']);

function ocPlayableNow(card, color) {
  return OC_WILD.has(card.kind) || card.color === color;
}

/**
 * 첫 패를 목표 결과에 맞게 다시 배치합니다.
 * 승리 목표 → 내 패는 지금 낼 수 있는 카드 위주(+공격 카드), AI는 낼 카드가 거의 없는 패.
 * @returns {boolean} 재배치했는지
 */
export function ocShape(game, target, rnd = Math.random) {
  const want = normalizeTarget(target);
  if (!want || want === 'push') return false;
  if (!game?.hands || !game.discard?.length) return false;
  const color = game.currentColor;
  const all = [...game.hands[0], ...game.hands[1], ...game.deck];
  if (all.length < 12) return false;

  const playerWant = want === 'win' ? 4 + (rnd() < 0.6 ? 1 : 0) : Math.floor(rnd() * 2); // 4~5장 / 0~1장
  const aiWant = want === 'win' ? Math.floor(rnd() * 2) : 4 + (rnd() < 0.6 ? 1 : 0);
  const playerAttack = want === 'win' ? 1 + (rnd() < 0.5 ? 1 : 0) : 0;
  const aiAttack = want === 'lose' ? 1 + (rnd() < 0.5 ? 1 : 0) : 0;

  const pool = all.slice();
  const take = (pred, used) => {
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      if (used.has(c.id)) continue;
      if (pred(c)) { used.add(c.id); return c; }
    }
    return null;
  };
  const used = new Set();
  const build = (count, attackTarget, playable, attackAllowed, avoid) => {
    const hand = [];
    for (let i = 0; i < attackTarget; i++) {
      const c = take(x => OC_ATTACK.has(x.kind) && !used.has(x.id), used);
      if (c) hand.push(c);
    }
    while (hand.length < count) {
      const c = attackAllowed
        ? take(x => playable === ocPlayableNow(x, color), used)
        : take(x => playable === ocPlayableNow(x, color) && !OC_ATTACK.has(x.kind), used);
      if (!c) break;
      hand.push(c);
    }
    // 조건을 못 채우면 남은 카드로 메웁니다.
    while (hand.length < count) {
      const c = take(() => true, used);
      if (!c) break;
      hand.push(c);
    }
    return hand;
  };

  const playerHand = build(5, playerAttack, want === 'win', true);
  const aiHand = build(5, aiAttack, want === 'lose', want === 'lose');
  if (playerHand.length !== 5 || aiHand.length !== 5) return false;

  game.hands = [playerHand, aiHand];
  // 남은 카드로 덱을 다시 채웁니다(맨 위 = pop 쪽).
  game.deck = pool.filter(c => !used.has(c.id));
  shuffleInPlace(game.deck, rnd);
  game.declared = [true, true];
  return true;
}

/** 목표에 맞춘 AI 세기 — 이기게 해 줄 땐 쉬움, 지게 할 땐 어려움 */
export function ocAiLevel(target) {
  const want = normalizeTarget(target);
  if (want === 'win') return 'easy';
  if (want === 'lose') return 'hard';
  return 'medium';
}

/* ---------------- 솔리테어 / 프리셀 ---------------- */

const RED = s => s === 'H' || s === 'D';
const RANK = r => (r === 1 ? 14 : r);

/** 클론다이크 배치의 "풀리기 쉬움" 점수 (높을수록 쉬움) */
export function solScore(deal) {
  let score = 0;
  const tops = deal.tableau.map(col => col[col.length - 1]).filter(Boolean);
  // A가 바로 올라갈 수 있는지
  score += tops.filter(c => c.r === 1).length * 12;
  // A 위에 깔린 뒤집힌 카드 수(많을수록 막힘)
  for (const col of deal.tableau) {
    const aceAt = col.findIndex(c => c.r === 1);
    if (aceAt >= 0) score -= (col.length - 1 - aceAt) * 3 + (col[aceAt].up ? 0 : 6);
  }
  // 바로 옮길 수 있는 짝
  for (const a of tops) {
    for (const b of tops) {
      if (a === b) continue;
      if (b.up && RANK(b.r) === RANK(a.r) + 1 && RED(a.s) !== RED(b.s)) { score += 3; break; }
    }
  }
  // 열 맨 아래가 K면 빈 열을 만들기 쉽습니다.
  score += deal.tableau.filter(col => col.length && col[col.length - 1].r === 13).length * 2;
  // 낮은 카드가 앞면으로 많이 드러날수록 쉽습니다.
  score += tops.filter(c => c.r <= 4).length * 4;
  return score;
}

/** 프리셀 배치의 "풀리기 쉬움" 점수 (높을수록 쉬움) */
export function fcScore(deal) {
  let score = 0;
  const tops = deal.columns.map(col => col[col.length - 1]).filter(Boolean);
  score += tops.filter(c => c.r === 1).length * 12;
  for (const col of deal.columns) {
    const aceAt = col.findIndex(c => c.r === 1);
    if (aceAt >= 0) score -= (col.length - 1 - aceAt) * 4;
  }
  for (const a of tops) {
    for (const b of tops) {
      if (a === b) continue;
      if (RANK(a.r) + 1 === RANK(b.r) && RED(a.s) !== RED(b.s)) { score += 3; break; }
    }
  }
  score += tops.filter(c => c.r <= 4).length * 3;
  // 열이 비어 있으면 정리하기 쉽습니다.
  score += deal.columns.filter(col => col.length === 0).length * 5;
  return score;
}

/**
 * 여러 번 배분해 목표에 맞는 난이도의 판을 고릅니다.
 * @param {() => object} makeDeal 후보 배치 생성기
 * @param {string} target win|push|lose
 * @param {(deal:object)=>number} scoreFn
 */
export function pickDeal(makeDeal, target, scoreFn, rnd = Math.random, tries = 40) {
  const want = normalizeTarget(target);
  const scored = [];
  for (let i = 0; i < tries; i++) {
    const deal = makeDeal(rnd);
    scored.push({ deal, s: scoreFn(deal) });
  }
  if (!scored.length) return null;
  // 극단 하나만 고르면 매 판이 똑같아 보이므로, 상위/하위 1/4 안에서 무작위로 고릅니다.
  scored.sort((a, b) => a.s - b.s);
  const n = scored.length;
  const band = Math.max(1, Math.round(n / 4));
  let lo = 0;
  if (want === 'win') lo = n - band;
  else if (want === 'lose') lo = 0;
  else lo = Math.floor((n - band) / 2);
  const pickFrom = scored.slice(lo, lo + band);
  return pickFrom[Math.floor(rnd() * pickFrom.length)].deal;
}

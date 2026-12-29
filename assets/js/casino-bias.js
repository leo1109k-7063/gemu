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

const BJ_CARD = r => ({ r });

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

const bjIsNatural = cards => cards.length === 2 && bjTotal(cards) === 21;
const bjUpValue = r => (r === 1 ? 11 : Math.min(10, r));

/* ---------- 5라운드 매치 목표(win/push/lose) 기준 라운드 성향 선택 ---------- */

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// 통제된 라운드가 목표한 승/무/패로 끝날 확률(보수적 가정). 실제 적중률이 이보다 높아도 손해가 없습니다.
const BJ_ROUND_Q = 0.96;
// 편향 없는 공정 라운드(neutral)의 승/무/패 분포 — 몬테카를로 실측 근사치(두 정책 평균)
const BJ_FAIR = { win: 0.42, push: 0.15, lose: 0.43 };
// 공정 라운드에서 플레이어만 내추럴 블랙잭(2.5배, 순 +75칩)이 나올 확률 — 푸시 목표에서는 25칩 어긋남
const BJ_NATURAL_JUMP = 0.046;
// 공정 라운드에서 더블다운(베팅 2배, 승 +100·패 -100칩)이 섞일 확률 — 기본 전략 이용자 일부
const BJ_DOUBLE_JUMP = 0.035;

const BJ_V_CACHE = new Map();

function bjTargetHit(net, target) {
  if (target === 'win') return net > 0;
  if (target === 'lose') return net < 0;
  return net === 0;
}

/** 지금 상태(순손익 net, 남은 라운드 roundsLeft)에서 매치 목표를 맞출 최고 확률 */
function bjMatchChance(net, roundsLeft, target) {
  if (net >= 200) return target === 'win' ? 1 : 0;      // 500칩 조기 달성 → 매치 승리 종료
  if (net < -250) return target === 'lose' ? 1 : 0;      // 칩 50 미만 → 더 못 해서 매치 종료
  if (roundsLeft <= 0) return bjTargetHit(net, target) ? 1 : 0;
  const key = `${target}|${net}|${roundsLeft}`;
  const hit = BJ_V_CACHE.get(key);
  if (hit !== undefined) return hit;
  const vW = bjMatchChance(net + 50, roundsLeft - 1, target);
  const vP = bjMatchChance(net, roundsLeft - 1, target);
  const vL = bjMatchChance(net - 50, roundsLeft - 1, target);
  const q = BJ_ROUND_Q;
  const eW = q * vW + (1 - q) * 0.5 * (vP + vL);
  const eL = q * vL + (1 - q) * 0.5 * (vW + vP);
  const eP = q * vP + (1 - q) * 0.5 * (vW + vL);
  const v = Math.max(eW, eL, eP, bjNeutralChance(net, roundsLeft, target, vW, vP, vL));
  BJ_V_CACHE.set(key, v);
  return v;
}

/** 편향 없는 공정 라운드(neutral)의 기대 목표 달성 확률 — 내추럴(+75)·더블다운(±100) 변동까지 반영 */
function bjNeutralChance(n, r, T, vW, vP, vL) {
  const base = BJ_FAIR.win * vW + BJ_FAIR.push * vP + BJ_FAIR.lose * vL;
  const pNat = T === 'push' ? 0.0 : BJ_NATURAL_JUMP; // 푸시 목표의 공정 라운드는 단독 내추럴을 다시 배분
  const keep = 1 - pNat - BJ_DOUBLE_JUMP;
  let e = keep * base;
  if (pNat > 0) e += pNat * bjMatchChance(n + 75, r - 1, T);
  const dbl = BJ_DOUBLE_JUMP * (BJ_FAIR.win * bjMatchChance(n + 100, r - 1, T) + BJ_FAIR.lose * bjMatchChance(n - 100, r - 1, T) + BJ_FAIR.push * vP);
  return e + dbl;
}

/**
 * 이번 라운드에 노릴 결과와 세기.
 * win/lose/push 는 목표한 쪽으로 기울이는 라운드, neutral 은 아무 편향도 없는 공정 라운드입니다.
 * 5라운드 합산 목표(target)는 그대로 지키면서, 여유가 있는 초·중반에는 공정/역방향 라운드를 섞어
 * 엎치락뒤치락하는 시소게임을 만듭니다.
 */
export function bjRoundTarget(target, net, roundsLeft, rnd = Math.random) {
  const T = normalizeTarget(target);
  if (!T) return { outcome: 'neutral' };
  const n = Number.isFinite(Number(net)) ? Number(net) : 0;
  const r = clamp(Math.round(Number(roundsLeft) || 1), 1, 5);
  const vW = bjMatchChance(n + 50, r - 1, T);
  const vP = bjMatchChance(n, r - 1, T);
  const vL = bjMatchChance(n - 50, r - 1, T);
  const q = BJ_ROUND_Q;
  const E = {
    win: q * vW + (1 - q) * 0.5 * (vP + vL),
    lose: q * vL + (1 - q) * 0.5 * (vW + vP),
    push: q * vP + (1 - q) * 0.5 * (vW + vL),
    neutral: bjNeutralChance(n, r, T, vW, vP, vL)
  };
  const maxE = Math.max(E.win, E.lose, E.push, E.neutral);
  if (!(maxE > 0)) {
    // 목표 도달 자체가 불가능한 상태(예: 푸시 목표인데 내추럴로 25칩 어긋남) — 손익을 0 쪽으로 되돌리되
    // 승/패가 반반이 되도록 번갈아 노려 환수율 왜곡을 막습니다.
    if (T === 'push') return { outcome: n > 0 ? 'lose' : n < 0 ? 'win' : 'push', target: T, roundsLeft: r };
    return { outcome: 'neutral', target: T, roundsLeft: r };
  }
  // 최선과 큰 차이가 없는 선택지를 모두 후보로 두고 가중 무작위로 고릅니다(패턴 노출 방지).
  const margin = 0.06;
  const opposite = T === 'win' ? 'lose' : T === 'lose' ? 'win' : null;
  const pool = [];
  let total = 0;
  for (const k of ['win', 'lose', 'push', 'neutral']) {
    if (E[k] < maxE - margin) continue;
    let w = 0.35 + (E[k] - (maxE - margin));
    if (k === 'neutral') w *= 1.45;
    if (k === opposite && r >= 3) w *= 1.25;
    pool.push([k, w]);
    total += w;
  }
  let x = rnd() * total;
  let outcome = pool[0][0];
  for (const [k, w] of pool) { x -= w; if (x < 0) { outcome = k; break; } }
  return { outcome, target: T, roundsLeft: r };
}

/* ---------- 카드 조합 테이블 ---------- */

const BJ_PAIRS_BY_TOTAL = new Map(); // 합계 -> [[r1,r2], ...]
const BJ_HARD_STIFF = [];            // A 없이 12~16 (히트가 필요한 손)
const BJ_DEALER_HIT = new Map();     // 최종 합계 D(17~21) -> [[r1,r2,e]] (딜러가 한 장 더 받아 D)
const BJ_DEALER_BUST = [];           // [[r1,r2,e]] (딜러 한 장 더 받아 버스트)
const BJ_DEALER_STAND = new Map();   // D(17~21) -> [[r1,r2]] (오프닝 2장으로 이미 D에 서는 패)

(function initBjTables() {
  for (let a = 1; a <= 13; a++) {
    for (let b = a; b <= 13; b++) {
      const pair = [BJ_CARD(a), BJ_CARD(b)];
      const t = bjTotal(pair);
      if (!BJ_PAIRS_BY_TOTAL.has(t)) BJ_PAIRS_BY_TOTAL.set(t, []);
      BJ_PAIRS_BY_TOTAL.get(t).push([a, b]);
      if (a !== 1 && b !== 1 && t >= 12 && t <= 16) BJ_HARD_STIFF.push([a, b]);
      if (t >= 17 && t <= 21) {
        if (!BJ_DEALER_STAND.has(t)) BJ_DEALER_STAND.set(t, []);
        BJ_DEALER_STAND.get(t).push([a, b]);
      }
      if (t <= 16) {
        for (let e = 1; e <= 13; e++) {
          const tt = bjTotal([BJ_CARD(a), BJ_CARD(b), BJ_CARD(e)]);
          if (tt > 21) BJ_DEALER_BUST.push([a, b, e]);
          else if (tt >= 17) {
            if (!BJ_DEALER_HIT.has(tt)) BJ_DEALER_HIT.set(tt, []);
            BJ_DEALER_HIT.get(tt).push([a, b, e]);
          }
        }
      }
    }
  }
})();

function bjRankCounts(shoe) {
  const cnt = new Array(14).fill(0);
  for (const c of shoe) cnt[c.r]++;
  return cnt;
}
const bjWays2 = (cnt, a, b) => (a === b ? cnt[a] * (cnt[a] - 1) : cnt[a] * cnt[b]);

function bjPickWeighted(list, weightOf, rnd) {
  let total = 0;
  const ws = new Array(list.length);
  for (let i = 0; i < list.length; i++) {
    const w = weightOf(list[i]);
    ws[i] = w > 0 ? w : 0;
    total += ws[i];
  }
  if (total <= 0) return null;
  let x = rnd() * total;
  for (let i = 0; i < list.length; i++) { x -= ws[i]; if (x < 0) return list[i]; }
  return list[list.length - 1];
}

const bjPick = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];

/* ---------- 라운드 연출 선택 ---------- */

function bjPickWeightedKey(weights, rnd) {
  let total = 0;
  for (const k in weights) total += weights[k];
  let x = rnd() * total;
  for (const k in weights) { x -= weights[k]; if (x < 0) return k; }
  return Object.keys(weights)[0];
}

function bjChooseFlavor(want, rnd, target) {
  // 푸시(본전) 목표 매치에서는 50칩 한 칸 단위가 정확해야 합니다:
  //  · 승리는 내추럴(+75칩) 없이 2배(+50칩)만, 패배는 3장 21 무승부(0칩)로 새지 않는 연출만 씁니다.
  const pushTarget = target === 'push';
  if (want === 'lose') {
    return bjPickWeightedKey(pushTarget ? {
      close: 0.46, gap: 0.19, twentyone: 0.03, natural: 0.02, hit: 0.30
    } : {
      close: 0.40,     // 1~2점 차 아슬아슬 패배 (딜러 p+1/p+2) — 약 60%
      gap: 0.18,       // 3점 이상 자연 차이 — 약 20%
      twentyone: 0.03, // 딜러가 뽑아서 21
      natural: 0.02,   // 딜러 내추럴 블랙잭
      hit: 0.15,       // 플레이어 히트 → 17~20 → 딜러 +1~2
      chase: 0.22      // 플레이어 히트(자연 드로우) → 버스트 또는 17~20 승부
    }, rnd);
  }
  if (want === 'win') {
    return bjPickWeightedKey(pushTarget ? {
      close: 0.45, gap: 0.11, bust: 0.15, hit: 0.20, hit21: 0.09
    } : {
      close: 0.38,     // 딜러 p-1/p-2로 아슬아슬하게 꺾기
      gap: 0.10,       // 3점 차 승리
      bust: 0.14,      // 딜러 버스트
      natural: 0.13,   // 플레이어 내추럴 블랙잭
      hit: 0.17,       // 플레이어 히트 → 17~20 → 딜러 p-1~2/버스트
      hit21: 0.08      // 플레이어 히트 → 3장 21 → 딜러 19~20/버스트
    }, rnd);
  }
  // push
  return bjPickWeightedKey({
    tie: 0.69,         // 정확히 같은 점수
    bothNatural: 0.06, // 양쪽 내추럴 21:21
    tie21: 0.13,       // 플레이어 3장 21 · 딜러 21
    bothBust: 0.12     // 플레이어 히트(자연 드로우) → 버스트면 딜러도 버스트(무승부), 살아나면 동점
  }, rnd);
}

function bjBuildSpec(want, flavor, rnd) {
  const standP = weights => bjPickWeightedKey(weights, rnd) | 0;
  const P_W = { 17: 0.34, 18: 0.36, 19: 0.20, 20: 0.10 };

  if (want === 'lose') {
    // 1~2점 차 아슬아슬 패배일 때 딜러 21은 P=20(→21)일 때만: P=19는 21 대신 20으로 마무리
    if (flavor === 'close') {
      const P = standP(P_W);
      const D = P >= 20 ? 21 : P === 19 ? 20 : (rnd() < 0.5 ? P + 1 : P + 2);
      return { player: { total: P }, dealer: { final: D } };
    }
    if (flavor === 'gap') {
      if (rnd() < 0.7) return { player: { total: 17 }, dealer: { final: 20 } };
      return { player: { total: 18 }, dealer: { final: 21 } };
    }
    if (flavor === 'twentyone') {
      return { player: { total: rnd() < 0.6 ? 19 : 18 }, dealer: { final: 21 } };
    }
    if (flavor === 'natural') {
      return { player: { total: bjPick([17, 18, 19], rnd) }, dealer: { natural: true } };
    }
    if (flavor === 'hit') {
      const P = standP(P_W);
      const D = P >= 20 ? 21 : P === 19 ? 20 : (rnd() < 0.5 ? P + 1 : P + 2);
      return { player: { stiffHit: P }, dealer: { final: D }, upHigh: true };
    }
    // chase: 플레이어 stiff 오프닝, 다음 카드는 자연 드로우
    return { player: { stiff: true }, dealer: { close: true }, upHigh: true };
  }

  if (want === 'win') {
    if (flavor === 'close') {
      const P = standP({ 18: 0.35, 19: 0.35, 20: 0.3 });
      const D = Math.max(17, P - (rnd() < 0.5 ? 1 : 2));
      return { player: { total: P }, dealer: { final: D } };
    }
    if (flavor === 'gap') {
      return { player: { total: 20 }, dealer: { final: 17 } };
    }
    if (flavor === 'bust') {
      return { player: { total: standP({ 17: 0.25, 18: 0.25, 19: 0.25, 20: 0.25 }) }, dealer: { bust: true } };
    }
    if (flavor === 'natural') {
      const r = rnd();
      const dealer = r < 0.5 ? { final: 20 } : r < 0.7 ? { final: 19 } : { bust: true };
      return { player: { natural: true }, dealer };
    }
    if (flavor === 'hit21') {
      const r = rnd();
      const dealer = r < 0.6 ? { final: 20 } : r < 0.85 ? { final: 19 } : { bust: true };
      return { player: { stiffHit: 21 }, dealer, upHigh: true };
    }
    // hit
    const P = standP({ 18: 0.34, 19: 0.34, 20: 0.32 });
    const r = rnd();
    const dealer = r < 0.5 ? { final: Math.max(17, P - 1) } : r < 0.82 ? { final: Math.max(17, P - 2) } : { bust: true };
    return { player: { stiffHit: P }, dealer, upHigh: true };
  }

  // push
  if (flavor === 'tie') {
    const P = standP({ 17: 0.2, 18: 0.3, 19: 0.3, 20: 0.2 });
    return { player: { total: P }, dealer: { final: P } };
  }
  if (flavor === 'bothNatural') {
    return { player: { natural: true }, dealer: { natural: true } };
  }
  if (flavor === 'tie21') {
    return { player: { stiffHit: 21 }, dealer: { final: 21 }, upHigh: true };
  }
  // bothBust: 플레이어 stiff 오프닝, 자연 드로우 → 버스트면 딜러도 버스트, 살아나면 동점
  return { player: { stiff: true }, dealer: { close: true }, upHigh: true };
}

/* ---------- 오프닝 배치 ---------- */

function bjPlayerCands(spec, cnt) {
  const out = [];
  if (spec.natural) {
    for (const t of [10, 11, 12, 13]) out.push({ pa: [1, t], hit: null });
    return out;
  }
  if (spec.total != null) {
    for (const pa of (BJ_PAIRS_BY_TOTAL.get(spec.total) || [])) out.push({ pa, hit: null });
    return out;
  }
  if (spec.stiffHit != null) {
    for (const pa of BJ_HARD_STIFF) {
      for (let e = 1; e <= 13; e++) {
        if (bjTotal([BJ_CARD(pa[0]), BJ_CARD(pa[1]), BJ_CARD(e)]) === spec.stiffHit) out.push({ pa, hit: e });
      }
    }
    return out;
  }
  // stiff (히트 후 자연 드로우)
  for (const pa of BJ_HARD_STIFF) out.push({ pa, hit: null });
  return out;
}

function bjDealerCands(spec, cnt) {
  if (spec.natural) {
    return (BJ_DEALER_STAND.get(21) || [])
      .filter(([a, b]) => (a === 1 || b === 1))
      .map(([a, b]) => ({ c: [a, b, null] }));
  }
  if (spec.final != null) {
    return (BJ_DEALER_HIT.get(spec.final) || []).map(c => ({ c }));
  }
  if (spec.bust) return BJ_DEALER_BUST.map(c => ({ c }));
  return null; // close 등은 딜러 턴에서 플레이어 합계를 보고 동적으로 정합니다.
}

function bjRedrawLoneNatural(shoe, rnd) {
  for (let t = 0; t < 8; t++) {
    const n = shoe.length;
    const p1 = shoe[n - 1], p2 = shoe[n - 2], up = shoe[n - 3], hole = shoe[n - 4];
    if (bjTotal([p1, p2]) !== 21) return;
    if (bjTotal([up, hole]) === 21) return; // 양쪽 내추럴은 그대로 무승부
    const k = Math.floor(rnd() * (n - 4));
    const slot = rnd() < 0.5 ? n - 1 : n - 2;
    const tmp = shoe[slot]; shoe[slot] = shoe[k]; shoe[k] = tmp;
  }
}

/**
 * 오프닝 4장(내 카드 2장 → 딜러 업카드 → 딜러 홀카드)을 목표 연출에 맞게 덱 맨 위에 놓습니다.
 * 필요하면 플레이어 히트 카드 1장을 그 바로 아래(5번째로 뽑히는 자리)에 심습니다.
 * @returns {boolean} 목표에 맞는 카드를 찾았는지
 */
export function bjOpen(shoe, plan, rnd = Math.random) {
  const rawWant = typeof plan === 'string' ? plan : plan?.outcome;
  const want = normalizeTarget(rawWant);
  const p = (typeof plan === 'object' && plan) ? plan : {};
  if (!want) {
    // 공정 라운드: 카드를 손대지 않습니다. 단 푸시(본전) 목표 매치에서 플레이어 혼자 내추럴 블랙잭
    // (2.5배 → 순 +75칩)을 받으면 50칩 격자가 깨져 무승부가 불가능해지므로, 그 한 경우만
    // 카드 한 장을 덱 깊은 곳의 카드와 다시 바꿔 줍니다(양쪽 내추럴 21:21은 그대로 무승부).
    if (rawWant === 'neutral' && p.target === 'push' && shoe && shoe.length > 30) bjRedrawLoneNatural(shoe, rnd);
    return false;
  }
  if (!shoe || shoe.length < 24) return false;

  for (let attemptFlavor = 0; attemptFlavor < 6; attemptFlavor++) {
    const flavor = bjChooseFlavor(want, rnd, p.target);
    const spec = bjBuildSpec(want, flavor, rnd);
    if (bjPlaceOpening(shoe, spec, want, flavor, p, rnd)) return true;
  }
  p.outcome = 'neutral';
  p.flavor = null;
  return false;
}

function bjPlaceOpening(shoe, spec, want, flavor, plan, rnd) {
  const cnt0 = bjRankCounts(shoe);
  const playerSpec = spec.player;
  const dealerSpec = spec.dealer;

  // 딜러 후보가 정적으로 정해지지 않는 연출(close/bust)은 플레이어 최종 합계 P로 딜러 목표를 정합니다.
  // 딜러 최종 합계가 플레이어의 실제 카드에 따라 달라지는 연출(close)만 동적 배치,
  // 나머지(bust·natural·final)는 오프닝 시점에 필요한 카드가 덱에 있는지 확인하고 고정합니다.
  const dynamicDealer = dealerSpec.close ? true : null;

  for (let attempt = 0; attempt < 40; attempt++) {
    const cnt = cnt0.slice();
    // ---- 플레이어 오프닝(+ 심을 히트 카드) ----
    const pCands = bjPlayerCands(playerSpec, cnt);
    const pc = bjPickWeighted(pCands, c => {
      const base = bjWays2(cnt, c.pa[0], c.pa[1]);
      if (base <= 0) return 0;
      if (c.hit == null) return base;
      const left = cnt[c.hit] - (c.hit === c.pa[0] ? 1 : 0) - (c.hit === c.pa[1] ? 1 : 0);
      return left > 0 ? base * left : 0;
    }, rnd);
    if (!pc) continue;
    cnt[pc.pa[0]]--; cnt[pc.pa[1]]--;
    if (pc.hit != null) cnt[pc.hit]--;

    // ---- 딜러 오프닝(고정 목표가 있을 때만; 없으면 아래에서 아무 카드나 2장 배치) ----
    let dc = null;
    if (!dynamicDealer) {
      const dCands = bjDealerCands(dealerSpec, cnt);
      if (!dCands || !dCands.length) continue;
      dc = bjPickWeighted(dCands, d => {
        const [a, b, e] = d.c;
        let w = bjWays2(cnt, a, b);
        if (w <= 0) return 0;
        if (e != null) {
          const left = cnt[e] - (e === a ? 1 : 0) - (e === b ? 1 : 0);
          if (left <= 0) return 0;
          w *= left;
        }
        if (spec.upHigh && bjUpValue(a) < 7 && bjUpValue(b) < 7) return 0;
        return w;
      }, rnd);
      if (!dc) continue;
    } else {
      // 동적 연출: 업카드가 필요하면 높은 카드가 업이 되도록 아무 2장을 뽑습니다.
      const dCands = [];
      for (let a = 1; a <= 13; a++) for (let b = a; b <= 13; b++) {
        if (a === b ? cnt[a] < 2 : (cnt[a] < 1 || cnt[b] < 1)) continue;
        // 동적 연출은 A 없는 하드 12~16만: 17~21 어느 목표로도, 버스트로도 한 장에 닿습니다.
        if (a === 1 || b === 1) continue;
        const d0 = a + b <= 10 ? a + b : (a >= 10 && b >= 10 ? 20 : Math.min(10, a) + Math.min(10, b));
        if (d0 < 12 || d0 > 16) continue;
        if (spec.upHigh && bjUpValue(a) < 7 && bjUpValue(b) < 7) continue;
        dCands.push({ c: [a, b] });
      }
      dc = bjPickWeighted(dCands, d => bjWays2(cnt, d.c[0], d.c[1]), rnd);
      if (!dc) continue;
    }
    cnt[dc.c[0]]--; cnt[dc.c[1]]--;

    // ---- 실제 카드 인덱스 선택 ----
    const used = new Set();
    const takeRank = rank => {
      const pool = [];
      for (let i = 0; i < shoe.length; i++) if (!used.has(i) && shoe[i].r === rank) pool.push(i);
      if (!pool.length) return -1;
      const i = pool[Math.floor(rnd() * pool.length)];
      used.add(i);
      return i;
    };
    const pIdx = [takeRank(pc.pa[0]), takeRank(pc.pa[1])];
    const dIdx = [takeRank(dc.c[0]), takeRank(dc.c[1])];
    const hitIdx = pc.hit != null ? takeRank(pc.hit) : -1;
    if (pIdx.includes(-1) || dIdx.includes(-1) || (pc.hit != null && hitIdx === -1)) continue;

    // 위(업) 카드: upHigh면 값 7 이상인 쪽, 아니면 무작위
    let upIdx = dIdx[0], holeIdx = dIdx[1];
    const high0 = bjUpValue(shoe[dIdx[0]].r) >= 7;
    const high1 = bjUpValue(shoe[dIdx[1]].r) >= 7;
    if (spec.upHigh) {
      if (!high0 && high1) { upIdx = dIdx[1]; holeIdx = dIdx[0]; }
    } else if (rnd() < 0.5) { upIdx = dIdx[1]; holeIdx = dIdx[0]; }
    // 내 카드 순서도 무작위
    let first = pIdx[0], second = pIdx[1];
    if (rnd() < 0.5) { first = pIdx[1]; second = pIdx[0]; }

    const cardsToMove = [first, second, upIdx, holeIdx];
    if (hitIdx >= 0) cardsToMove.push(hitIdx);
    const taken = cardsToMove.map(i => shoe[i]);
    const sorted = [...cardsToMove].sort((x, y) => y - x);
    for (const i of sorted) shoe.splice(i, 1);
    // pop 순서: 내 카드1 → 내 카드2 → 딜러 업 → 딜러 홀 → (심은 히트 카드)
    if (hitIdx >= 0) shoe.push(taken[4]);
    shoe.push(taken[3], taken[2], taken[1], taken[0]);

    plan.flavor = flavor;
    plan.playerPlan = playerSpec;
    plan.dealerPlan = dealerSpec;
    plan.outcome = want;
    return true;
  }
  return false;
}

/* ---------- 딜러 드로우 보정 ---------- */

function bjFindDealerCard(shoe, dealerCards, target, rnd) {
  const pool = [];
  for (let i = 0; i < shoe.length; i++) {
    const t = bjTotal([...dealerCards, shoe[i]]);
    if (target === 'bust' ? t > 21 : t === target) pool.push(i);
  }
  if (pool.length) return pool[Math.floor(rnd() * pool.length)];
  // 원하는 카드가 덱에 없으면: 17~21에서 끝나는 카드 중 목표에 가장 가까운 것 → 없으면 아무 카드
  let best = [], bestDist = Infinity;
  for (let i = 0; i < shoe.length; i++) {
    const t = bjTotal([...dealerCards, shoe[i]]);
    if (t < 17 || t > 21) continue;
    const dist = target === 'bust' ? t : Math.abs(t - target);
    if (dist < bestDist) { bestDist = dist; best = [i]; }
    else if (dist === bestDist) best.push(i);
  }
  if (best.length) return best[Math.floor(rnd() * best.length)];
  return -1;
}

/**
 * 딜러가 17 미만일 때 뽑을 카드를 목표에 맞게 고릅니다.
 * 플레이어의 지금 합계(playerCards, 없으면 plan.playerTotal)를 보고 1~2점 차·동점·버스트를 만듭니다.
 * @returns {object|null} 덱에서 꺼낸 카드 (null이면 호출한 쪽이 자연 드로우)
 */
export function bjDealerCard(shoe, plan, dealerCards, rnd = Math.random, playerCards = null) {
  const want = typeof plan === 'string' ? normalizeTarget(plan) : normalizeTarget(plan?.outcome);
  if (!want || !shoe || !shoe.length) return null;
  const p = (typeof plan === 'object' && plan) ? plan : {};
  const pv = playerCards ? bjTotal(playerCards) : Number(p.playerTotal);
  if (!Number.isFinite(pv)) return null;
  const dt = bjTotal(dealerCards);
  if (dt >= 17) return null;

  const flavor = p.flavor || 'close';
  const playerBJ = playerCards ? bjIsNatural(playerCards) : false;
  // 오프닝에서 계획한 딜러 최종 합계(고정 연출) — 플레이어가 계획대로 됐으면 그대로 씁니다.
  const dp = p.dealerPlan || {};
  const plannedD = dp.final != null ? dp.final : dp.bust ? 'bust' : dp.natural ? 21 : null;
  const planP = p.playerPlan ? (p.playerPlan.total != null ? p.playerPlan.total : p.playerPlan.stiffHit != null ? p.playerPlan.stiffHit : null) : null;
  const onScript = plannedD != null && planP != null && pv === planP;
  let target;

  if (want === 'lose') {
    if (pv > 21) target = 17 + Math.floor(rnd() * 4);       // 플레이어 버스트 → 딜러는 17~20으로 조용히 마무리
    else if (pv >= 21) target = 21;                          // 21은 딜러도 21이어야 막음(무승부)
    else if (onScript) target = plannedD;
    else if (flavor === 'gap') target = clamp(pv + 3, 17, 21);
    else if (flavor === 'twentyone' || flavor === 'natural') target = 21;
    else target = pv >= 20 ? 21 : pv === 19 ? 20 : clamp(pv + (rnd() < 0.5 ? 1 : 2), 17, 21);
  } else if (want === 'win') {
    if (pv > 21) target = 'bust';                            // 둘 다 버스트 무승부라도 노림
    else if (playerBJ) target = plannedD || 20;
    else if (onScript) target = plannedD;
    else if (flavor === 'bust') target = 'bust';
    else if (flavor === 'gap') target = pv >= 20 ? 17 : clamp(pv - 3, 17, 21);
    else if (pv <= 17) target = 'bust';
    else target = clamp(pv - (rnd() < 0.5 ? 1 : 2), 17, 21);
  } else { // push
    if (pv > 21) target = 'bust';                            // 쌍방 버스트 → 무승부
    else if (flavor === 'tie21' || flavor === 'bothNatural') target = 21;
    else if (onScript) target = plannedD;
    else if (pv >= 17 && pv <= 21) target = pv;
    else target = 17;                                        // 17 미만에 선 플레이어와는 무승부 불가
  }

  const idx = bjFindDealerCard(shoe, dealerCards, target, rnd);
  if (idx >= 0) return shoe.splice(idx, 1)[0];
  return shoe.splice(Math.floor(rnd() * shoe.length), 1)[0];
}

/* 이 오프닝(내 패·딜러 패)에서 "참조 플레이"로 이길 확률 — 다른 화면/도구 호환용 */
const BJ_DIST_CACHE = new Map();
function bjFinalDist(cards) {
  const sign = cards.map(c => c.r).sort((a, b) => a - b).join(',') + '|' + bjTotal(cards);
  const hit = BJ_DIST_CACHE.get(sign);
  if (hit) return hit;
  const counts = new Array(23).fill(0);
  const base = cards.slice();
  const SAMPLE = 600;
  for (let i = 0; i < SAMPLE; i++) {
    const hand = base.slice();
    let guard = 0;
    while (bjTotal(hand) < 17 && guard++ < 12) hand.push({ r: 1 + Math.floor(Math.random() * 13) });
    const t = bjTotal(hand);
    counts[t > 21 ? 22 : t] += 1;
  }
  const dist = counts.map(c => c / SAMPLE);
  BJ_DIST_CACHE.set(sign, dist);
  return dist;
}

export function bjWinProb(p, d) {
  const pd = bjFinalDist(p);
  const dd = bjFinalDist(d);
  const pBust = pd[22], dBust = dd[22];
  let win = 0;
  for (let i = 0; i <= 21; i++) {
    if (!pd[i]) continue;
    for (let j = 0; j <= 21; j++) {
      if (!dd[j]) continue;
      if (i > j) win += pd[i] * dd[j];
    }
  }
  win += (1 - pBust) * dBust;
  return clamp(win, 0, 1);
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

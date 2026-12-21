// 🏇 파리뮤추얼(Pari-mutuel) 풀 배당·마권 로직
// - 사전 모의 경주(Monte Carlo) + 누적 전적(지난 성적) + 레이팅을 결합해 인기·초기 풀을 형성
// - 한국마사회 공제율을 참고하되 테스트용 환급률: 단승·연승 85%, 복승·쌍승·삼복승 80%

import { HORSE_BY_ID, JOCKEY_BY_ID } from './horses.js';
import {
  createRaceState, stepRace, mulberry32, randn, clamp, placeCountFor, summarizeRecord,
} from './engine.js';

export const BET_TYPES = [
  { key: 'win', label: '단승', picks: 1, desc: '1착 말 1두를 맞힙니다.' },
  { key: 'place', label: '연승', picks: 1, desc: '출주 8두 이상은 1~3착, 5~7두는 1~2착 안에 드는 말 1두를 맞힙니다.' },
  { key: 'quinella', label: '복승', picks: 2, desc: '1·2착 말 2두를 순서와 관계없이 맞힙니다.' },
  { key: 'exacta', label: '쌍승', picks: 2, desc: '1착 말과 2착 말을 순서까지 맞힙니다.' },
  { key: 'trio', label: '삼복승', picks: 3, desc: '1~3착 말 3두를 순서와 관계없이 맞힙니다.' },
];
export const BET_LABELS = Object.fromEntries(BET_TYPES.map((b) => [b.key, b.label]));
export const BET_BY_KEY = Object.fromEntries(BET_TYPES.map((b) => [b.key, b]));
export const PAYOUT_RATE = { win: 0.85, place: 0.85, quinella: 0.80, exacta: 0.80, trio: 0.80 };
export const BASE_POOL = { win: 180000, place: 120000, quinella: 220000, exacta: 300000, trio: 420000 };
export const MIN_STAKE = 100;
export const STAKE_STEP = 100;

export function normalizePicks(betType, picks) {
  if (betType === 'exacta') return [picks[0], picks[1]];
  if (betType === 'quinella' || betType === 'trio') return picks.slice().sort();
  return [picks[0]];
}
export function comboKey(betType, picks) {
  const p = normalizePicks(betType, picks);
  if (betType === 'exacta') return `${p[0]}>${p[1]}`;
  return p.join('|');
}

export function enumerateCombos(betType, horseIds) {
  const ids = horseIds.slice();
  const keys = [];
  if (betType === 'win' || betType === 'place') {
    for (const id of ids) keys.push(id);
  } else if (betType === 'quinella') {
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) keys.push([ids[i], ids[j]].sort().join('|'));
  } else if (betType === 'exacta') {
    for (let i = 0; i < ids.length; i++) for (let j = 0; j < ids.length; j++) if (i !== j) keys.push(`${ids[i]}>${ids[j]}`);
  } else if (betType === 'trio') {
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) for (let k = j + 1; k < ids.length; k++) {
      keys.push([ids[i], ids[j], ids[k]].sort().join('|'));
    }
  }
  return keys;
}

export function computeOdds(market) {
  const { pools, placeCount } = market;
  const out = {};
  for (const bt of ['win', 'quinella', 'exacta', 'trio']) {
    const pool = pools[bt];
    const rate = PAYOUT_RATE[bt];
    const map = {};
    for (const [key, amt] of Object.entries(pool.entries)) {
      const raw = amt > 0 ? (pool.total * rate) / amt : 0;
      map[key] = Number.isFinite(raw) ? Math.max(1.0, raw) : 0;
    }
    out[bt] = map;
  }
  const p = pools.place;
  const pmap = {};
  for (const [id, amt] of Object.entries(p.entries)) {
    const raw = amt > 0 ? ((p.total * PAYOUT_RATE.place) / placeCount) / amt : 0;
    pmap[id] = Number.isFinite(raw) ? Math.max(1.0, raw) : 0;
  }
  out.place = pmap;
  return out;
}

function distributePool(total, keys, weights) {
  // weights: Map key -> 양수 가중치. 정수 금액으로 나누고 합이 total과 정확히 같게 보정.
  let wSum = 0;
  for (const k of keys) wSum += Math.max(0, weights.get(k) || 0);
  if (!(wSum > 0)) {
    const each = Math.floor(total / keys.length);
    const entries = {};
    keys.forEach((k) => { entries[k] = each; });
    entries[keys[0]] += total - each * keys.length;
    return entries;
  }
  const entries = {};
  let used = 0;
  const frac = [];
  for (const k of keys) {
    const w = Math.max(0, weights.get(k) || 0);
    const exact = (total * w) / wSum;
    const base = Math.max(1, Math.floor(exact));
    entries[k] = base;
    used += base;
    frac.push([k, exact - Math.floor(exact)]);
  }
  let diff = total - used;
  if (diff >= 0) {
    frac.sort((a, b) => b[1] - a[1]);
    for (let i = 0; i < diff; i++) entries[frac[i % frac.length][0]] += 1;
  } else {
    // 최소 1 보장 때문에 초과한 경우 큰 금액부터 깎는다.
    const order = keys.slice().sort((a, b) => entries[b] - entries[a]);
    let i = 0;
    while (diff < 0) {
      const k = order[i % order.length];
      if (entries[k] > 1) { entries[k] -= 1; diff++; }
      i++;
      if (i > order.length * total) break;
    }
  }
  return entries;
}

function normalizeMap(obj, ids, floorEach = 0) {
  let sum = 0;
  for (const id of ids) sum += Math.max(floorEach, obj[id] || 0);
  const out = {};
  for (const id of ids) out[id] = sum > 0 ? Math.max(floorEach, obj[id] || 0) / sum : 1 / ids.length;
  return out;
}

// 경주 하나의 배당 시장 생성: (a) 실제 엔진 Monte Carlo (b) 누적 전적 (c) 레이팅 사전확률 결합
export function buildBettingMarket(setup, records = {}, rng = Math.random, {
  mcRuns = 50, dt = 0.11, plDraws = 3000, seed = null,
} = {}) {
  const localRng = seed != null ? mulberry32(seed) : rng;
  const horseIds = setup.runners.map((r) => r.horseId);
  const N = horseIds.length;
  const placeCount = placeCountFor(N);

  // (a) 사전 모의 경주: 실제 주행 엔진을 mcRuns회 돌려 입상 확률 측정
  const mcWinCount = Object.fromEntries(horseIds.map((id) => [id, 0]));
  const mcPlaceCount = Object.fromEntries(horseIds.map((id) => [id, 0]));
  let mcDnfTotal = 0;
  let mcFinishedRuns = 0;
  for (let k = 0; k < mcRuns; k++) {
    const state = createRaceState(setup, localRng, { records });
    let guard = 0;
    while (!state.finished && guard < 20000) {
      stepRace(state, dt);
      guard++;
    }
    const res = state.result;
    if (!res) continue;
    mcFinishedRuns++;
    mcDnfTotal += res.dnf.length;
    for (const o of res.order) {
      if (o.finishRank === 1) mcWinCount[o.horseId]++;
      if (o.finishRank <= placeCount) mcPlaceCount[o.horseId]++;
    }
  }
  const mcDenom = mcFinishedRuns + N * 0.5;
  const mcWinProb = {};
  const mcPlaceProb = {};
  for (const id of horseIds) {
    mcWinProb[id] = (mcWinCount[id] + 0.5) / mcDenom;
    mcPlaceProb[id] = (mcPlaceCount[id] + 0.5) / mcDenom;
  }
  // 합을 1로 정규화
  const normWin = normalizeMap(mcWinProb, horseIds);
  const normPlace = normalizeMap(mcPlaceProb, horseIds);

  // (b) 누적 전적(지난 성적) 기반 확률
  const recRaw = {};
  const recDetail = {};
  for (const r of setup.runners) {
    const sum = summarizeRecord(records[r.horseId], setup.distance, setup.going);
    let strength;
    if (!sum.starts) {
      strength = 0.4;
    } else {
      const distRate = sum.distStarts ? sum.distPlaces / sum.distStarts : sum.showRate;
      const goingRate = sum.goingStarts ? sum.goingPlaces / sum.goingStarts : sum.showRate;
      strength = 0.34 * sum.winRate + 0.34 * sum.placeRate + 0.20 * sum.formScore + 0.06 * distRate + 0.06 * goingRate;
    }
    recRaw[r.horseId] = clamp(strength, 0.01, 1);
    recDetail[r.horseId] = sum;
  }
  const recordProb = normalizeMap(recRaw, horseIds);

  // (c) 레이팅 사전확률
  const maxRating = Math.max(...setup.runners.map((r) => r.rating));
  const ratingRaw = {};
  for (const r of setup.runners) ratingRaw[r.horseId] = Math.exp((r.rating - maxRating) * 0.11);
  const ratingPrior = normalizeMap(ratingRaw, horseIds);

  // (d) 최종 시장 확률: MC 58% + 누적 전적 27% + 레이팅 15%
  const finalRaw = {};
  for (const id of horseIds) {
    finalRaw[id] = 0.58 * normWin[id] + 0.27 * recordProb[id] + 0.15 * ratingPrior[id];
  }
  const finalStrength = normalizeMap(finalRaw, horseIds);

  // 관객 군중 노이즈(작게) + 인기순위
  const crowdStrength = {};
  for (const id of horseIds) {
    crowdStrength[id] = Math.max(0.0005, finalStrength[id] * (1 + clamp(randn(localRng) * 0.04, -0.12, 0.12)));
  }
  const crowdNorm = normalizeMap(crowdStrength, horseIds);
  const popularity = horseIds
    .map((id) => ({ horseId: id, strength: crowdNorm[id], winProb: normWin[id] }))
    .sort((a, b) => b.strength - a.strength)
    .map((x, i) => ({ ...x, rank: i + 1 }));

  // (e) Plackett-Luce 표본으로 모든 승식 조합의 확률 분포 형성
  const rawCounts = {
    win: {}, place: {}, quinella: {}, exacta: {}, trio: {},
  };
  const inc = (map, key) => { map[key] = (map[key] || 0) + 1; };
  for (let d = 0; d < plDraws; d++) {
    const remaining = horseIds.slice();
    const picked = [];
    const upto = Math.min(3, remaining.length);
    for (let k = 0; k < upto; k++) {
      let total = 0;
      for (const id of remaining) total += crowdNorm[id];
      let r = localRng() * total;
      let chosen = remaining[remaining.length - 1];
      for (let idx = 0; idx < remaining.length; idx++) {
        r -= crowdNorm[remaining[idx]];
        if (r <= 0) { chosen = remaining[idx]; break; }
      }
      picked.push(chosen);
      remaining.splice(remaining.indexOf(chosen), 1);
    }
    inc(rawCounts.win, picked[0]);
    for (let k = 0; k < Math.min(placeCount, picked.length); k++) inc(rawCounts.place, picked[k]);
    if (picked.length >= 2) {
      inc(rawCounts.quinella, [picked[0], picked[1]].sort().join('|'));
      inc(rawCounts.exacta, `${picked[0]}>${picked[1]}`);
    }
    if (picked.length >= 3) inc(rawCounts.trio, picked.slice(0, 3).sort().join('|'));
  }

  const comboCounts = {
    win: rawCounts.win, place: rawCounts.place, quinella: rawCounts.quinella,
    exacta: rawCounts.exacta, trio: rawCounts.trio,
  };
  const comboProb = {};
  const pools = {};
  for (const bt of ['win', 'place', 'quinella', 'exacta', 'trio']) {
    const keys = enumerateCombos(bt, horseIds);
    const smooth = bt === 'win' || bt === 'place' ? 0.5 : 0.35;
    let sumW = 0;
    for (const key of keys) sumW += (comboCounts[bt][key] || 0) + smooth;
    const probMap = {};
    for (const key of keys) probMap[key] = ((comboCounts[bt][key] || 0) + smooth) / sumW;
    comboProb[bt] = probMap;
    const total = BASE_POOL[bt];
    const entries = distributePool(total, keys, new Map(keys.map((k) => [k, probMap[k]])));
    pools[bt] = bt === 'place' ? { total, entries, placeCount } : { total, entries };
  }

  return {
    setup,
    horseIds,
    fieldSize: N,
    placeCount,
    pools,
    popularity,
    probabilities: {
      finalStrength,
      crowdStrength: crowdNorm,
      mcWinProb: normWin,
      mcPlaceProb: normPlace,
      recordProb,
      ratingPrior,
      recordDetail: Object.fromEntries(horseIds.map((id) => [id, {
        starts: recDetail[id].starts, wins: recDetail[id].wins, seconds: recDetail[id].seconds,
        thirds: recDetail[id].thirds, falls: recDetail[id].falls,
        winRate: recDetail[id].winRate, placeRate: recDetail[id].placeRate, showRate: recDetail[id].showRate,
        formScore: recDetail[id].formScore, recent: recDetail[id].recent,
      }])),
    },
    mcStats: {
      runs: mcFinishedRuns,
      dnfAverage: mcFinishedRuns ? mcDnfTotal / mcFinishedRuns : 0,
    },
    config: {
      payoutRate: PAYOUT_RATE,
      basePools: BASE_POOL,
      mcRuns,
      plDraws,
      minStake: MIN_STAKE,
      stakeStep: STAKE_STEP,
    },
  };
}

// ─────────────────────────── 마권 구매/취소/정산 ───────────────────────────
// funds가 유한한 숫자면(casino·기존 검증) 잔액 부족을 검사한다.
// null/Infinity(일반 플레이 무료 마권)면 잔액 검사 없이 금액·단위만 검증한다.
export function validateTicketInput(market, { betType, picks, amount }, funds = null) {
  const def = BET_BY_KEY[betType];
  if (!def) throw new Error('지원하지 않는 승식입니다.');
  if (!Array.isArray(picks) || picks.length !== def.picks) {
    throw new Error(`${def.label}은(는) ${def.picks}두를 선택해야 합니다.`);
  }
  const idSet = new Set(market.horseIds);
  for (const id of picks) {
    if (!idSet.has(id)) throw new Error('이 경주에 출주하지 않은 말입니다.');
  }
  if (new Set(picks).size !== picks.length) throw new Error('같은 말을 중복 선택할 수 없습니다.');
  const amt = Number(amount);
  if (!Number.isInteger(amt) || amt < MIN_STAKE || amt % STAKE_STEP !== 0) {
    throw new Error(`금액은 ${STAKE_STEP} 단위, 최소 ${MIN_STAKE} 이상이어야 합니다.`);
  }
  if (typeof funds === 'number' && Number.isFinite(funds) && amt > funds) throw new Error('보유 잔액이 부족합니다.');
  const normalized = normalizePicks(betType, picks);
  return { betType, picks: normalized, key: comboKey(betType, normalized), amount: amt };
}

// options.free=true 또는 ledger.free=true("일반 플레이")면 잔액 차감 없이 마권만 발급한다.
export function addTicket(ledger, market, input, { free = false } = {}) {
  const isFree = free || ledger?.free === true;
  const valid = validateTicketInput(market, input, isFree ? null : ledger.funds);
  if (!isFree) ledger.funds -= valid.amount;
  market.pools[valid.betType].entries[valid.key] += valid.amount;
  const oddsMap = computeOdds(market)[valid.betType];
  const ticket = {
    id: ++ledger.seq,
    betType: valid.betType,
    picks: valid.picks,
    key: valid.key,
    amount: valid.amount,
    oddsAtPurchase: Number((oddsMap[valid.key] || 0).toFixed(2)),
    free: isFree,
  };
  ledger.tickets.push(ticket);
  return ticket;
}

export function cancelTicket(ledger, market, ticketId) {
  const idx = ledger.tickets.findIndex((t) => t.id === ticketId);
  if (idx < 0) throw new Error('마권을 찾을 수 없습니다.');
  const [ticket] = ledger.tickets.splice(idx, 1);
  market.pools[ticket.betType].entries[ticket.key] = Math.max(0, market.pools[ticket.betType].entries[ticket.key] - ticket.amount);
  // 무료 마권은 잔액을 돌려주지 않는다(애초에 차감하지 않았음).
  if (!(ledger?.free === true || ticket.free === true)) ledger.funds += ticket.amount;
  return ticket;
}

export function cancelAllTickets(ledger, market) {
  let refund = 0;
  for (const ticket of ledger.tickets.slice()) {
    cancelTicket(ledger, market, ticket.id);
    refund += ticket.amount;
  }
  return refund;
}

export function settleTickets(market, tickets, result) {
  const finishers = result.order.map((o) => o.horseId);
  const placeCount = market.placeCount;
  const first = finishers[0] ?? null;
  const second = finishers[1] ?? null;
  const third = finishers[2] ?? null;
  const placeWinners = finishers.slice(0, placeCount);
  const winning = {
    win: first ? new Set([first]) : new Set(),
    place: new Set(placeWinners),
    quinella: first && second ? new Set([comboKey('quinella', [first, second])]) : new Set(),
    exacta: first && second ? new Set([comboKey('exacta', [first, second])]) : new Set(),
    trio: first && second && third ? new Set([comboKey('trio', [first, second, third])]) : new Set(),
  };
  const odds = computeOdds(market);
  let totalStake = 0;
  let totalPayout = 0;
  let totalRefund = 0;
  const requiredFinishers = { win: 1, place: 1, quinella: 2, exacta: 2, trio: 3 };

  const settled = tickets.map((t) => {
    totalStake += t.amount;
    const need = requiredFinishers[t.betType];
    if (finishers.length < need || (t.betType === 'place' && placeWinners.length < placeCount)) {
      totalRefund += t.amount;
      return { ...t, won: false, refunded: true, payout: t.amount, profit: 0, finalOdds: 1, statusText: '환불(완주마 부족)' };
    }
    const hit = winning[t.betType].has(t.key);
    const finalOdds = odds[t.betType][t.key] || 0;
    if (!hit) {
      return { ...t, won: false, refunded: false, payout: 0, profit: -t.amount, finalOdds: Number(finalOdds.toFixed(2)), statusText: '낙첨' };
    }
    const payout = Math.max(t.amount, Math.floor(t.amount * finalOdds));
    totalPayout += payout;
    return { ...t, won: true, refunded: false, payout, profit: payout - t.amount, finalOdds: Number(finalOdds.toFixed(2)), statusText: '적중' };
  });
  totalPayout += totalRefund;
  return { tickets: settled, totalStake, totalPayout, totalRefund, net: totalPayout - totalStake };
}

// 이론상 승식별 총환급액(모든 적중 마권 합계) — 검증용
export function theoreticalPoolPayout(market, result) {
  const finishers = result.order.map((o) => o.horseId);
  const placeCount = market.placeCount;
  const out = {};
  for (const bt of ['win', 'place', 'quinella', 'exacta', 'trio']) {
    const pool = market.pools[bt];
    const rate = PAYOUT_RATE[bt];
    const totalPayoutPool = pool.total * rate;
    if (bt === 'win') out[bt] = { keys: finishers.slice(0, 1), totalPayoutPool };
    else if (bt === 'place') out[bt] = { keys: finishers.slice(0, placeCount), totalPayoutPool, perHorsePayoutPool: totalPayoutPool / placeCount };
    else if (bt === 'quinella') out[bt] = { keys: finishers.length >= 2 ? [comboKey('quinella', [finishers[0], finishers[1]])] : [], totalPayoutPool };
    else if (bt === 'exacta') out[bt] = { keys: finishers.length >= 2 ? [comboKey('exacta', [finishers[0], finishers[1]])] : [], totalPayoutPool };
    else out[bt] = { keys: finishers.length >= 3 ? [comboKey('trio', [finishers[0], finishers[1], finishers[2]])] : [], totalPayoutPool };
  }
  return out;
}

export function ticketText(ticket) {
  const picks = ticket.picks.map((id) => {
    const h = HORSE_BY_ID[id];
    return h ? h.name : id;
  });
  const label = BET_LABELS[ticket.betType] || ticket.betType;
  if (ticket.betType === 'exacta') return `${label} ${picks[0]} → ${picks[1]}`;
  return `${label} ${picks.join(' · ')}`;
}

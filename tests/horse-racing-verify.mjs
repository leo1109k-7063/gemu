// 🏇 경마 시뮬레이터 검증 스크립트
// 실행: node tests/horse-racing-verify.mjs [출력.json]
// - 50마리 데이터 무결성 / 실제 편성 규칙 / 500회 모의 경주 / 파리뮤추얼 배당·정산 수학 / 일반 플레이 무료 마권 검증

import fs from 'node:fs';
import {
  HORSES, HORSE_BY_ID, JOCKEYS, COATS, MANE_COLORS, BLAZES, SOCKS, BUILD_TYPES,
  STYLES, TRACK_PREFS, SILK_PATTERNS, GRADES, gradeOf, DIST_BANDS,
} from '../assets/js/horse-racing/horses.js';
import {
  RACE_TYPES, COOLDOWN_RACES, mulberry32, ensureRecords, runPreseason,
  createRaceSetup, simulateRaceFull, applyResultToRecords, isAvailable, canRunDistance,
  distanceAptitudeFactor, goingAptitudeFactor, placeCountFor, summarizeRecord,
} from '../assets/js/horse-racing/engine.js';
import {
  BET_TYPES, BET_LABELS, BET_BY_KEY, PAYOUT_RATE, MIN_STAKE, STAKE_STEP,
  buildBettingMarket, computeOdds, addTicket, cancelTicket, settleTickets,
  comboKey, enumerateCombos, ticketText, theoreticalPoolPayout, validateTicketInput,
} from '../assets/js/horse-racing/betting.js';

const OUT = process.argv[2] || '/workspace/work/horse-racing-verify.json';
const checks = [];
let failed = 0;
function check(name, cond, detail = '') {
  const pass = !!cond;
  checks.push({ name, pass, detail: pass ? '' : String(detail) });
  if (!pass) { failed++; console.error('FAIL:', name, detail); }
}
const close = (a, b, eps = 1e-6) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= eps;
const clone = (o) => JSON.parse(JSON.stringify(o));
const isFiniteNum = (v) => typeof v === 'number' && Number.isFinite(v);

const report = { generatedAt: new Date().toISOString(), checks: [], data: {}, preseason: {}, simulation: {}, pariMutuel: {} };

// ───────────────────────── 1. 말 50마리·기수 데이터 검증 ─────────────────────────
{
  const ids = new Set(HORSES.map((h) => h.id));
  const names = new Set(HORSES.map((h) => h.name));
  check('말 정확히 50마리', HORSES.length === 50, `count=${HORSES.length}`);
  check('말 id 50개 고유', ids.size === 50, `unique=${ids.size}`);
  check('말 한글명 50개 고유', names.size === 50, `unique=${names.size}`);
  const required = ['id', 'name', 'engName', 'country', 'era', 'coat', 'mane', 'blaze', 'socks', 'build', 'rating', 'stats', 'style', 'bestDist', 'trackPref', 'silk', 'bio'];
  let missing = 0;
  for (const h of HORSES) {
    for (const k of required) if (h[k] === undefined || h[k] === null || h[k] === '') { missing++; console.error('missing', h.id, k); }
    for (const s of ['speed', 'stamina', 'guts', 'start', 'power']) {
      if (!Number.isInteger(h.stats[s]) || h.stats[s] < 65 || h.stats[s] > 99) { missing++; console.error('stat', h.id, s, h.stats[s]); }
    }
    if (!(h.rating >= 35 && h.rating <= 130)) { missing++; console.error('rating', h.id, h.rating); }
    if (!STYLES.includes(h.style)) { missing++; console.error('style', h.id, h.style); }
    if (!TRACK_PREFS.includes(h.trackPref)) { missing++; console.error('trackPref', h.id, h.trackPref); }
    if (!COATS[h.coat]) { missing++; console.error('coat', h.id, h.coat); }
    if (!MANE_COLORS[h.mane]) { missing++; console.error('mane', h.id, h.mane); }
    if (!BLAZES.includes(h.blaze)) { missing++; console.error('blaze', h.id, h.blaze); }
    if (!SOCKS.includes(h.socks)) { missing++; console.error('socks', h.id, h.socks); }
    if (!BUILD_TYPES[h.build?.label] || !(h.build.length > 0.8 && h.build.length < 1.2)) { missing++; console.error('build', h.id, h.build); }
    if (!SILK_PATTERNS.includes(h.silk.pattern) || !/^#[0-9a-f]{6}$/i.test(h.silk.main) || !/^#[0-9a-f]{6}$/i.test(h.silk.sub)) { missing++; console.error('silk', h.id, h.silk); }
    const band = DIST_BANDS[h.bestDist.label];
    if (!band || band.min !== h.bestDist.min || band.max !== h.bestDist.max) { missing++; console.error('bestDist', h.id, h.bestDist); }
    if (!h.bio || h.bio.length < 8) { missing++; console.error('bio', h.id); }
  }
  check('50마리 필수 속성·스탯(65~99)·각질·적성·외형 누락 없음', missing === 0, `missing=${missing}`);
  const korean = HORSES.filter((h) => h.country === '한국');
  check('한국 명마 15두 포함', korean.length === 15, `korean=${korean.length}`);
  check('세계 명마 35두 포함', HORSES.length - korean.length === 35);
  const coats = new Set(HORSES.map((h) => h.coat));
  const manes = new Set(HORSES.map((h) => h.mane));
  const blazes = new Set(HORSES.map((h) => h.blaze));
  const socks = new Set(HORSES.map((h) => h.socks));
  const builds = new Set(HORSES.map((h) => h.build.label));
  const patterns = new Set(HORSES.map((h) => h.silk.pattern));
  check('모색 다양성(≥5종)', coats.size >= 5, [...coats].join(','));
  check('갈기·꼬리 색 다양성(≥5종)', manes.size >= 5, [...manes].join(','));
  check('이마 무늬 4종 모두 사용', blazes.size === 4, [...blazes].join(','));
  check('다리 흰무늬 4종 모두 사용', socks.size === 4, [...socks].join(','));
  check('체격 비율 유형 다양성(≥5종)', builds.size >= 5, [...builds].join(','));
  check('승복 패턴 6종 모두 사용', patterns.size === 6, [...patterns].join(','));
  const jids = new Set(JOCKEYS.map((j) => j.id));
  const jbad = JOCKEYS.filter((j) => !(j.skill >= 50 && j.skill <= 100) || !(j.calm >= 50 && j.calm <= 100) || !(j.fallRisk >= 0.4 && j.fallRisk <= 1.5) || !j.note);
  check('기수 풀 14명·기량/침착성/낙마 리스크 유효', JOCKEYS.length === 14 && jids.size === 14 && jbad.length === 0, jbad.length);
  const gradeCounts = {};
  for (const h of HORSES) { const g = gradeOf(h.rating).label; gradeCounts[g] = (gradeCounts[g] || 0) + 1; }
  check('등급 분포(5등급~1등급·오픈 모두 존재)', ['5등급', '4등급', '3등급', '2등급', '1등급', '오픈'].every((g) => gradeCounts[g] > 0), JSON.stringify(gradeCounts));
  report.data = {
    total: HORSES.length, korean: korean.length, world: HORSES.length - korean.length,
    ratingRange: [Math.min(...HORSES.map((h) => h.rating)), Math.max(...HORSES.map((h) => h.rating))],
    gradeCounts, coats: [...coats], manes: [...manes], blazes: [...blazes], socks: [...socks], builds: [...builds], patterns: [...patterns],
    jockeys: JOCKEYS.length,
  };
}

// ───────────────────────── 2. 프리시즌 50경주 ─────────────────────────
const records = ensureRecords({});
const preTime0 = Date.now();
const pre = runPreseason({ count: 50, seed: 20261221, records, startRaceIndex: 1 });
const preMs = Date.now() - preTime0;
{
  const starts = HORSES.map((h) => records[h.id].starts);
  const zero = HORSES.filter((h) => records[h.id].starts === 0).map((h) => h.name);
  const recentMissingFields = [];
  for (const h of HORSES) {
    const r = records[h.id];
    for (const e of r.recent) {
      for (const k of ['raceIndex', 'distance', 'going', 'weight', 'finish', 'timeText', 'marginLabel', 'note']) {
        if (e[k] === undefined) recentMissingFields.push(`${h.id}:${k}`);
      }
    }
  }
  check('프리시즌: 50마리 전원 출주 기록 보유', zero.length === 0, zero.join(','));
  check('프리시즌: 50마리 모두 최근 5전 이상 기록', Math.min(...starts) >= 5, `minStarts=${Math.min(...starts)}`);
  check('프리시즌: 최근 경주 상세 필드 완비', recentMissingFields.length === 0, recentMissingFields.slice(0, 5).join(','));
  check('프리시즌: 50경주 기록 로그', pre.logs.length === 50 && pre.nextRaceIndex === 51, `${pre.logs.length}/${pre.nextRaceIndex}`);
  const totalStarts = starts.reduce((a, b) => a + b, 0);
  report.preseason = {
    count: 50, ms: preMs, nextRaceIndex: pre.nextRaceIndex,
    startsMin: Math.min(...starts), startsMax: Math.max(...starts), startsAvg: Number((totalStarts / 50).toFixed(2)),
    sample: HORSES.slice(0, 5).map((h) => ({ name: h.name, record: summarizeRecord(records[h.id], 1600, '양호') })),
  };
  check('프리시즌: 평균 출주 6회 이상', totalStarts / 50 >= 6, (totalStarts / 50).toFixed(2));
  const distCount = {};
  for (const l of pre.logs) distCount[l.distance] = (distCount[l.distance] || 0) + 1;
  report.preseason.distances = distCount;
}

// ───────────────────────── 3. 500회 편성·경주 시뮬레이션 검증 ─────────────────────────
{
  const rec = clone(records);
  const rng = mulberry32(20261222);
  const N_RACES = 500;
  let raceIndex = pre.nextRaceIndex;
  const simStats = {
    races: N_RACES,
    fieldDist: {}, typeDist: {}, distanceDist: {}, goingDist: {},
    fieldMin: 99, fieldMax: 0,
    gateErrors: 0, ratingErrors: 0, cooldownViolations: 0, distanceEligibilityErrors: 0,
    weightErrors: 0, weightMonotonicErrors: 0, explanationErrors: 0, placeRuleErrors: 0, nanErrors: 0,
    dnfRaces: 0, fallRunners: 0, photoFinishes: 0,
    eventCounts: { slowStart: 0, rocketStart: 0, overpace: 0, slip: 0, bump: 0, spurt: 0, fall: 0 },
    margins: [],
    statQuartilePercentile: [[], [], [], []],
    topStatWins: 0,
    winnerDistApt: 0, fieldDistAptSum: 0, fieldDistAptCount: 0,
    winnerGoingApt: 0, fieldGoingAptSum: 0, fieldGoingAptCount: 0,
    runnerEntries: 0,
  };
  const t0 = Date.now();
  for (let i = 0; i < N_RACES; i++) {
    const setup = createRaceSetup({ records: rec, raceIndex, rng });
    const N = setup.fieldSize;
    simStats.runnerEntries += N;
    simStats.fieldDist[N] = (simStats.fieldDist[N] || 0) + 1;
    simStats.typeDist[setup.typeLabel] = (simStats.typeDist[setup.typeLabel] || 0) + 1;
    simStats.distanceDist[setup.distance] = (simStats.distanceDist[setup.distance] || 0) + 1;
    simStats.goingDist[setup.going] = (simStats.goingDist[setup.going] || 0) + 1;
    simStats.fieldMin = Math.min(simStats.fieldMin, N);
    simStats.fieldMax = Math.max(simStats.fieldMax, N);

    const typeDef = RACE_TYPES[setup.type];
    if (!(N >= typeDef.fieldMin && N <= typeDef.fieldMax)) simStats.fieldRuleError = (simStats.fieldRuleError || 0) + 1;
    // 게이트 1..N 추첨
    const gates = setup.runners.map((r) => r.gate).sort((a, b) => a - b);
    if (gates.some((g, idx) => g !== idx + 1)) simStats.gateErrors++;
    const horseIds = setup.runners.map((r) => r.horseId);
    if (new Set(horseIds).size !== N) simStats.gateErrors++;
    // 조건(등급/레이팅) 부합 + 쿨다운 + 거리 적성
    for (const r of setup.runners) {
      const h = HORSE_BY_ID[r.horseId];
      if (!(r.rating >= setup.ratingMin && r.rating <= setup.ratingMax)) simStats.ratingErrors++;
      if (!isAvailable(rec[r.horseId], raceIndex)) simStats.cooldownViolations++;
      if (!canRunDistance(h, setup.distance)) simStats.distanceEligibilityErrors++;
      if (!(r.weight >= 51 && r.weight <= 60 && Math.round(r.weight * 2) === r.weight * 2)) simStats.weightErrors++;
    }
    // 부담중량: 같은 경주에서 레이팅 높은 말이 더 무겁거나 같아야 함
    const sortedByRating = setup.runners.slice().sort((a, b) => a.rating - b.rating);
    for (let k = 1; k < sortedByRating.length; k++) {
      if (sortedByRating[k].weight < sortedByRating[k - 1].weight - 1e-9) simStats.weightMonotonicErrors++;
    }
    if (!setup.selectionExplanation.includes(`${setup.distance}m`) || !setup.selectionExplanation.includes(`${N}두 출주`)) simStats.explanationErrors++;
    if (placeCountFor(N) !== (N >= 8 ? 3 : 2)) simStats.placeRuleErrors++;

    const res = simulateRaceFull(setup, rng, { records: rec, dt: 0.07 });
    const placeCount = placeCountFor(N);
    if (res.order.length + res.dnf.length !== N) simStats.nanErrors++;
    if (res.topPlaces.length !== Math.min(placeCount, res.order.length)) simStats.placeRuleErrors++;
    for (const o of res.order) {
      if (!isFiniteNum(o.finishTime) || !isFiniteNum(o.gapMeters) || o.gapMeters < 0) simStats.nanErrors++;
      if (o.finishRank === 1) simStats.winnerDistApt += distanceAptitudeFactor(HORSE_BY_ID[o.horseId], setup.distance);
      if (o.finishRank === 1) simStats.winnerGoingApt += goingAptitudeFactor(HORSE_BY_ID[o.horseId], setup.going);
    }
    if (res.order[1]) simStats.margins.push(res.order[1].gapMeters);
    if (res.dnf.length) simStats.dnfRaces++;
    simStats.fallRunners += res.dnf.length;
    if (res.photoFinish) simStats.photoFinishes++;
    // 이벤트 집계
    for (const o of res.order) for (const ev of o.events) if (ev !== 'finish' && simStats.eventCounts[ev] !== undefined) simStats.eventCounts[ev]++;
    for (const d of res.dnf) {
      for (const ev of d.events) if (ev !== 'finish' && simStats.eventCounts[ev] !== undefined) simStats.eventCounts[ev]++;
      simStats.eventCounts.fall = Math.max(simStats.eventCounts.fall, 0);
    }
    // 스탯·적성 영향
    const posMap = new Map(res.order.map((o) => [o.horseId, o.finishRank]));
    const list = setup.runners.map((r) => {
      const h = HORSE_BY_ID[r.horseId];
      const stat = h.stats.speed * 0.32 + h.stats.stamina * 0.24 + h.stats.guts * 0.20 + h.stats.start * 0.12 + h.stats.power * 0.12;
      return { id: r.horseId, rating: r.rating, stat, pos: posMap.get(r.horseId) ?? N };
    }).sort((a, b) => a.stat - b.stat);
    list.forEach((x, idx) => {
      const q = Math.min(3, Math.floor((idx * 4) / N));
      simStats.statQuartilePercentile[q].push((N - x.pos + 1) / N);
    });
    if (list[list.length - 1].pos === 1) simStats.topStatWins++;
    for (const r of setup.runners) {
      const h = HORSE_BY_ID[r.horseId];
      simStats.fieldDistAptSum += distanceAptitudeFactor(h, setup.distance);
      simStats.fieldDistAptCount++;
      simStats.fieldGoingAptSum += goingAptitudeFactor(h, setup.going);
      simStats.fieldGoingAptCount++;
    }
    applyResultToRecords(rec, res, raceIndex);
    raceIndex++;
  }
  const simMs = Date.now() - t0;
  simStats.ms = simMs;
  simStats.margins.sort((a, b) => a - b);
  const marginStats = {
    median: Number(simStats.margins[Math.floor(N_RACES * 0.5)]?.toFixed(2)),
    p75: Number(simStats.margins[Math.floor(N_RACES * 0.75)]?.toFixed(2)),
    p90: Number(simStats.margins[Math.floor(N_RACES * 0.90)]?.toFixed(2)),
    max: Number(simStats.margins[N_RACES - 1]?.toFixed(2)),
    over2_4m: simStats.margins.filter((m) => m > 2.4).length,
  };
  const quartiles = simStats.statQuartilePercentile.map((a) => Number((a.reduce((s, x) => s + x, 0) / a.length).toFixed(3)));
  const simOut = {
    races: N_RACES, ms: simMs, fieldMin: simStats.fieldMin, fieldMax: simStats.fieldMax,
    fieldDist: simStats.fieldDist, typeDist: simStats.typeDist, distanceDist: simStats.distanceDist, goingDist: simStats.goingDist,
    formationErrors: {
      gateErrors: simStats.gateErrors, ratingErrors: simStats.ratingErrors, cooldownViolations: simStats.cooldownViolations,
      distanceEligibilityErrors: simStats.distanceEligibilityErrors, weightErrors: simStats.weightErrors,
      weightMonotonicErrors: simStats.weightMonotonicErrors, explanationErrors: simStats.explanationErrors,
      placeRuleErrors: simStats.placeRuleErrors, fieldRuleError: simStats.fieldRuleError || 0, nanErrors: simStats.nanErrors,
    },
    dnfRaces: simStats.dnfRaces, dnfRacePct: Number(((simStats.dnfRaces / N_RACES) * 100).toFixed(1)),
    fallRunners: simStats.fallRunners, photoFinishes: simStats.photoFinishes,
    eventCounts: simStats.eventCounts,
    eventsPerRace: Object.fromEntries(Object.entries(simStats.eventCounts).map(([k, v]) => [k, Number((v / N_RACES).toFixed(2))])),
    margins: marginStats,
    statQuartilePercentile: quartiles,
    topStatWinPct: Number(((simStats.topStatWins / N_RACES) * 100).toFixed(1)),
    winnerDistAptAvg: Number((simStats.winnerDistApt / N_RACES).toFixed(4)),
    fieldDistAptAvg: Number((simStats.fieldDistAptSum / simStats.fieldDistAptCount).toFixed(4)),
    winnerGoingAptAvg: Number((simStats.winnerGoingApt / N_RACES).toFixed(4)),
    fieldGoingAptAvg: Number((simStats.fieldGoingAptSum / simStats.fieldGoingAptCount).toFixed(4)),
  };
  report.simulation = simOut;

  check('편성: 출주 두수 7~14 가변', simStats.fieldMin === 7 && simStats.fieldMax === 14, `${simStats.fieldMin}~${simStats.fieldMax}`);
  check('편성: 일반 8~12 / 오픈 10~14 / 소수 정예 7~9 범위 준수', !simStats.fieldRuleError, simStats.fieldRuleError);
  check('편성: 거리별(1000~2400) 경주 편성', Object.keys(simStats.distanceDist).length >= 6, JSON.stringify(simStats.distanceDist));
  check('편성: 게이트 1~N 추첨 오류 0', simStats.gateErrors === 0, simStats.gateErrors);
  check('편성: 등급/레이팅 조건 위반 0', simStats.ratingErrors === 0, simStats.ratingErrors);
  check('편성: 연속 출주 제한(쿨다운) 위반 0', simStats.cooldownViolations === 0, simStats.cooldownViolations);
  check('편성: 거리 적성 출주 자격 위반 0', simStats.distanceEligibilityErrors === 0, simStats.distanceEligibilityErrors);
  check('편성: 부담중량 51~60kg·0.5kg 단위', simStats.weightErrors === 0, simStats.weightErrors);
  check('편성: 레이팅 높은 말일수록 부담중량 무겁거나 같음', simStats.weightMonotonicErrors === 0, simStats.weightMonotonicErrors);
  check('편성: 선발 사유 설명 문자열 포함', simStats.explanationErrors === 0, simStats.explanationErrors);
  check('연승식 적중 기준: 8두 이상 1~3착 / 7두 1~2착', simStats.placeRuleErrors === 0, simStats.placeRuleErrors);
  check('시뮬레이션: NaN/누락 러너 0', simStats.nanErrors === 0, simStats.nanErrors);
  const writes = simStats.eventCounts;
  check('이벤트: 늦발 발생', writes.slowStart > 0, writes.slowStart);
  check('이벤트: 로켓 스타트 발생', writes.rocketStart > 0, writes.rocketStart);
  check('이벤트: 흥분/오버페이스 발생', writes.overpace > 0, writes.overpace);
  check('이벤트: 주로 미끄러짐 발생', writes.slip > 0, writes.slip);
  check('이벤트: 진로 방해/마체 접촉 발생', writes.bump > 0, writes.bump);
  check('이벤트: 라스트 스퍼트/외곽 폭발 발생', writes.spurt > 0, writes.spurt);
  check('이벤트: 기수 낙마(DNF) 발생', simStats.fallRunners > 0 && simStats.dnfRaces > 0, simStats.fallRunners);
  const dnfPct = (simStats.dnfRaces / N_RACES) * 100;
  check('이벤트: 낙마 발생 경주 비율 적정(0.5%~8%)', dnfPct >= 0.5 && dnfPct <= 8, dnfPct.toFixed(1) + '%');
  check('스탯 반영: 상위 스탯 분위가 하위보다 상위 착순', quartiles[3] > quartiles[0] + 0.1, quartiles.join('/'));
  check('스탯 반영: 최고 스탯마 승률 > 12%', simOut.topStatWinPct > 12, simOut.topStatWinPct + '%');
  check('적성 반영: 우승마 거리 적성 > 전체 평균', simOut.winnerDistAptAvg > simOut.fieldDistAptAvg, `${simOut.winnerDistAptAvg} vs ${simOut.fieldDistAptAvg}`);
  check('적성 반영: 우승마 주로 적성 > 전체 평균', simOut.winnerGoingAptAvg > simOut.fieldGoingAptAvg, `${simOut.winnerGoingAptAvg} vs ${simOut.fieldGoingAptAvg}`);
  check('경주 기록: 2착과 마신 차 중앙값 자연스러움(<8m)', simOut.margins.median < 8, simOut.margins.median);
}

// ───────────────────────── 4. 파리뮤추얼 시장·마권·정산 수학 검증 ─────────────────────────
{
  const rec = clone(records);
  const rngSetup = mulberry32(31337);
  let raceIndex = pre.nextRaceIndex;
  const failBeforePm = failed;
  const pm = {
    markets: 0, ms: 0, checks: 0, favoriteWins: 0, favoriteRaces: 0,
    minOdds: Infinity, maxOdds: 0, placeCounts: {}, ticketsBought: 0, ticketsCancelled: 0, ticketsSettled: 0,
    totalStaked: 0, totalReturned: 0,
  };
  const t0 = Date.now();
  let bigMarketMs = 0;

  function validateMarket(market, setup, idx) {
    const N = market.fieldSize;
    const ids = market.horseIds;
    pm.checks++;
    if (!(market.placeCount === (N >= 8 ? 3 : 2))) { failed++; console.error('placeCount', idx, N, market.placeCount); }
    // 확률 합 1
    for (const key of ['finalStrength', 'crowdStrength', 'mcWinProb', 'mcPlaceProb', 'recordProb', 'ratingPrior']) {
      const vals = Object.values(market.probabilities[key]);
      const sum = vals.reduce((s, v) => s + v, 0);
      if (!vals.every(isFiniteNum) || !close(sum, 1, 1e-6)) { failed++; console.error('prob sum', idx, key, sum); }
    }
    // 인기 순위
    if (market.popularity.length !== N || market.popularity.some((p, i) => p.rank !== i + 1)) { failed++; console.error('popularity', idx); }
    // 풀 금액 합 == 총액, 조합 수 정확, 모든 항목 양수 정수
    const expectedCounts = {
      win: N, place: N,
      quinella: (N * (N - 1)) / 2, exacta: N * (N - 1), trio: (N * (N - 1) * (N - 2)) / 6,
    };
    for (const bt of ['win', 'place', 'quinella', 'exacta', 'trio']) {
      const pool = market.pools[bt];
      const keys = enumerateCombos(bt, ids);
      const entryKeys = Object.keys(pool.entries);
      if (entryKeys.length !== expectedCounts[bt] || keys.length !== expectedCounts[bt]) { failed++; console.error('entries count', idx, bt, entryKeys.length, expectedCounts[bt]); }
      if (!keys.every((k) => Number.isInteger(pool.entries[k]) && pool.entries[k] > 0)) { failed++; console.error('entries positive', idx, bt); }
      const sum = entryKeys.reduce((s, k) => s + pool.entries[k], 0);
      if (sum !== pool.total) { failed++; console.error('pool sum', idx, bt, sum, pool.total); }
      if (!keys.every((k) => pool.entries[k] !== undefined)) { failed++; console.error('missing key', idx, bt); }
    }
    // 배당 공식
    const odds = computeOdds(market);
    for (const bt of ['win', 'place', 'quinella', 'exacta', 'trio']) {
      const pool = market.pools[bt];
      const rate = PAYOUT_RATE[bt];
      for (const key of Object.keys(pool.entries)) {
        const amt = pool.entries[key];
        const raw = bt === 'place'
          ? ((pool.total * rate) / market.placeCount) / amt
          : (pool.total * rate) / amt;
        const expected = Math.max(1.0, raw);
        const o = odds[bt][key];
        if (!isFiniteNum(o) || o <= 0 || !close(o, expected, 1e-9)) { failed++; console.error('odds formula', idx, bt, key, o, expected, raw); }
        if (o < pm.minOdds) pm.minOdds = o;
        if (o > pm.maxOdds) pm.maxOdds = o;
      }
    }
  }

  for (let i = 0; i < 40; i++) {
    const setup = createRaceSetup({ records: rec, raceIndex, rng: rngSetup });
    const useBig = i === 0;
    const m0 = Date.now();
    const market = buildBettingMarket(setup, rec, mulberry32(1000 + i), {
      mcRuns: useBig ? 50 : 10, dt: useBig ? 0.11 : 0.12, plDraws: useBig ? 2500 : 900,
    });
    if (useBig) bigMarketMs = Date.now() - m0;
    validateMarket(market, setup, i);
    pm.markets++;
    const N = setup.fieldSize;
    pm.placeCounts[N] = (pm.placeCounts[N] || 0) + (market.placeCount === (N >= 8 ? 3 : 2) ? 1 : 0);
    const ids = setup.runners.map((r) => r.horseId);
    const pop = market.popularity.map((p) => p.horseId);
    const ledger = { funds: 100000, tickets: [], seq: 0 };
    const picksByType = {
      win: [pop[0]],
      place: [pop[1 % pop.length]],
      quinella: [pop[0], pop[1]],
      exacta: [pop[1], pop[0]],
      trio: [pop[0], pop[1], pop[2]],
    };
    const beforeOdds = computeOdds(market);
    for (const bt of ['win', 'place', 'quinella', 'exacta', 'trio']) {
      const key = comboKey(bt, picksByType[bt]);
      const beforeEntry = market.pools[bt].entries[key];
      const t = addTicket(ledger, market, { betType: bt, picks: picksByType[bt], amount: 1000 });
      pm.ticketsBought++;
      if (!(t.id > 0) || t.key !== key || t.amount !== 1000 || !isFiniteNum(t.oddsAtPurchase)) { failed++; console.error('ticket', i, bt, t); }
      if (market.pools[bt].entries[key] !== beforeEntry + 1000) { failed++; console.error('pool after buy', i, bt); }
      const afterOdds = computeOdds(market);
      const raw = bt === 'place'
        ? ((market.pools[bt].total * PAYOUT_RATE[bt]) / market.placeCount) / market.pools[bt].entries[key]
        : (market.pools[bt].total * PAYOUT_RATE[bt]) / market.pools[bt].entries[key];
      if (!close(afterOdds[bt][key], Math.max(1.0, raw), 1e-9)) { failed++; console.error('odds after buy', i, bt); }
      if (!isFiniteNum(beforeOdds[bt][key])) { failed++; console.error('before odds NaN', i, bt); }
    }
    if (ledger.funds !== 100000 - 5000) { failed++; console.error('funds after buys', i, ledger.funds); }
    // 잘못된 입력 거부
    let rejects = 0;
    for (const bad of [
      { betType: 'quinella', picks: [pop[0], pop[0]], amount: 1000 },
      { betType: 'win', picks: [pop[0]], amount: 150 },
      { betType: 'win', picks: [pop[0]], amount: 200000 },
      { betType: 'exacta', picks: [pop[0]], amount: 1000 },
      { betType: 'win', picks: ['not-a-horse'], amount: 1000 },
    ]) {
      try { addTicket(ledger, market, bad); } catch { rejects++; }
    }
    if (rejects !== 5) { failed++; console.error('rejects', i, rejects); }
    // 취소·재구매
    const tPlace = ledger.tickets.find((t) => t.betType === 'place');
    const entryBeforeCancel = market.pools.place.entries[tPlace.key];
    const fundsBeforeCancel = ledger.funds;
    cancelTicket(ledger, market, tPlace.id);
    pm.ticketsCancelled++;
    if (ledger.funds !== fundsBeforeCancel + 1000 || market.pools.place.entries[tPlace.key] !== entryBeforeCancel - 1000) { failed++; console.error('cancel', i); }
    addTicket(ledger, market, { betType: 'place', picks: picksByType.place, amount: 1000 });
    pm.ticketsBought++;
    // 실제 경주 (시장 MC와 다른 시드)
    const res = simulateRaceFull(setup, mulberry32(50000 + i), { records: rec, dt: 0.08 });
    const finalOdds = computeOdds(market);
    const settlement = settleTickets(market, ledger.tickets, res);
    pm.ticketsSettled += settlement.tickets.length;
    pm.totalStaked += settlement.totalStake;
    pm.totalReturned += settlement.totalPayout;
    if (settlement.tickets.length !== 5 || settlement.totalStake !== 5000) { failed++; console.error('settlement count', i); }
    let sumPayout = 0;
    for (const st of settlement.tickets) {
      if (!isFiniteNum(st.payout) || !isFiniteNum(st.finalOdds) || !isFiniteNum(st.profit)) { failed++; console.error('settled NaN', i, st); }
      sumPayout += st.payout;
      const key = comboKey(st.betType, st.picks);
      const raw = st.betType === 'place'
        ? ((market.pools.place.total * PAYOUT_RATE.place) / market.placeCount) / market.pools.place.entries[key]
        : (market.pools[st.betType].total * PAYOUT_RATE[st.betType]) / market.pools[st.betType].entries[key];
      const expectedOdds = Math.max(1.0, raw);
      if (!close(st.finalOdds, Number(expectedOdds.toFixed(2)), 0.006) && !close(st.finalOdds, expectedOdds, 1e-9)) { failed++; console.error('final odds', i, st.betType, st.finalOdds, expectedOdds); }
      let shouldWin = false;
      if (st.betType === 'win') shouldWin = st.picks[0] === res.order[0]?.horseId;
      else if (st.betType === 'place') shouldWin = res.topPlaces.includes(st.picks[0]);
      else if (st.betType === 'quinella') shouldWin = res.order.length >= 2 && key === comboKey('quinella', [res.order[0].horseId, res.order[1].horseId]);
      else if (st.betType === 'exacta') shouldWin = res.order.length >= 2 && key === comboKey('exacta', [res.order[0].horseId, res.order[1].horseId]);
      else if (st.betType === 'trio') shouldWin = res.order.length >= 3 && key === comboKey('trio', [res.order[0].horseId, res.order[1].horseId, res.order[2].horseId]);
      if (st.refunded) {
        if (st.payout !== st.amount) { failed++; console.error('refund', i, st); }
      } else if (shouldWin) {
        const expPay = Math.max(st.amount, Math.floor(st.amount * finalOdds[st.betType][key]));
        if (!st.won || st.payout !== expPay) { failed++; console.error('win payout', i, st.betType, st.payout, expPay); }
      } else {
        if (st.won || st.payout !== 0 || st.profit !== -st.amount) { failed++; console.error('lose', i, st.betType, st); }
      }
      if (!ticketText(st)) { failed++; console.error('ticketText empty'); }
    }
    if (sumPayout !== settlement.totalPayout) { failed++; console.error('sum payout', i, sumPayout, settlement.totalPayout); }
    // 이론상 환급 총액(승식별)과 풀 구성 검산
    const theo = theoreticalPoolPayout(market, res);
    for (const bt of ['win', 'place', 'quinella', 'exacta', 'trio']) {
      const pool = market.pools[bt];
      const rate = PAYOUT_RATE[bt];
      if (!close(theo[bt].totalPayoutPool, pool.total * rate, 1e-6)) { failed++; console.error('theo pool', i, bt); }
      // 적중 조합의 원시 배당 합 = 환급 총액
      let rawPayoutSum = 0;
      for (const key of theo[bt].keys) {
        const amt = pool.entries[key] || 0;
        if (amt > 0) {
          const rawOdd = bt === 'place' ? ((pool.total * rate) / market.placeCount) / amt : (pool.total * rate) / amt;
          rawPayoutSum += amt * rawOdd;
        }
      }
      if (theo[bt].keys.length && !close(rawPayoutSum, pool.total * rate, 1e-3)) { failed++; console.error('raw payout sum', i, bt, rawPayoutSum, pool.total * rate); }
    }
    // 낙마 시나리오: 한 마리를 DNF로 제외한 합성 결과로 정산 검증
    const dnfHorse = setup.runners[setup.runners.length - 1].horseId;
    const synthOrder = res.order.filter((o) => o.horseId !== dnfHorse).map((o, idx) => ({ ...o, finishRank: idx + 1 }));
    const synthRes = { ...res, order: synthOrder, dnf: [...res.dnf, { horseId: dnfHorse, gate: 99, name: HORSE_BY_ID[dnfHorse].name, note: '기수 낙마 · DNF' }], topPlaces: synthOrder.slice(0, market.placeCount).map((o) => o.horseId) };
    const synthTickets = [{ id: 9001, betType: 'win', picks: [dnfHorse], key: dnfHorse, amount: 500, oddsAtPurchase: 2 }];
    const synthSettle = settleTickets(market, synthTickets, synthRes);
    if (!(synthSettle.tickets[0].won === false && synthSettle.tickets[0].payout === 0 && synthSettle.tickets[0].statusText === '낙첨')) { failed++; console.error('dnf synth', i, synthSettle.tickets[0]); }
    // 인기마 우승률 참고
    pm.favoriteRaces++;
    if (res.order[0]?.horseId === pop[0]) pm.favoriteWins++;
    applyResultToRecords(rec, res, raceIndex);
    raceIndex++;
  }
  pm.ms = Date.now() - t0;
  pm.bigMarketMs = bigMarketMs;
  pm.favoriteWinPct = Number(((pm.favoriteWins / pm.favoriteRaces) * 100).toFixed(1));
  pm.minOdds = Number(pm.minOdds.toFixed(2));
  pm.maxOdds = Number(pm.maxOdds.toFixed(2));
  report.pariMutuel = pm;
  check('파리뮤추얼: 40개 시장 배당 공식·풀 합계·정산 오류 0', failed === failBeforePm, `errors=${failed - failBeforePm}`);
  check('파리뮤추얼: 연승 배당 최소 1.0배 보장', pm.minOdds >= 1.0, pm.minOdds);
  check('파리뮤추얼: 마권 5승식 구매·취소·정산 완료', pm.ticketsSettled === 200, pm.ticketsSettled);
  check('파리뮤추얼: 최대 배당 유한값', Number.isFinite(pm.maxOdds) && pm.maxOdds > 0, pm.maxOdds);
  check('파리뮤추얼: 인기마(시장 1순위) 우승률 20% 이상', pm.favoriteWinPct >= 20, pm.favoriteWinPct + '%');
  // 경주 편성 시장 중 7두(연승 1~2착) 케이스 존재 확인
  const hasSeven = pm.placeCounts['7'] > 0;
  check('파리뮤추얼: 7두 경주 연승 2착 기준 검증 케이스 존재', hasSeven || Object.keys(pm.placeCounts).some((n) => Number(n) < 8), JSON.stringify(pm.placeCounts));
}

// ───────────────────────── 5. 일반 플레이(무료 마권 모의 배팅) 검증 ─────────────────────────
{
  const rec = clone(records);
  const setup = createRaceSetup({ records: rec, raceIndex: pre.nextRaceIndex, rng: mulberry32(4242) });
  const market = buildBettingMarket(setup, rec, mulberry32(4243), { mcRuns: 10, dt: 0.12, plDraws: 800 });
  const ids = market.horseIds;
  const fm = { freeTickets: 0, cancelled: 0, settled: 0, mockPayout: 0, net: 0 };

  // 5-1. 무료 마권: 잔액(funds) 없이 풀에만 반영, 잔액 차감 없음
  const free = { free: true, tickets: [], seq: 0 };
  const beforeEntry = market.pools.win.entries[ids[0]];
  const t1 = addTicket(free, market, { betType: 'win', picks: [ids[0]], amount: 1000 });
  fm.freeTickets++;
  check('일반 플레이: 무료 마권 1,000 모의 발급·free 표식', t1.id === 1 && t1.amount === 1000 && t1.free === true && free.tickets.length === 1, JSON.stringify(t1));
  check('일반 플레이: 잔액 필드 생성/차감 없음', !('funds' in free), JSON.stringify(Object.keys(free)));
  check('일반 플레이: 마권 금액이 모의 풀에 반영', market.pools.win.entries[ids[0]] === beforeEntry + 1000, market.pools.win.entries[ids[0]]);
  check('일반 플레이: 구매 배당 유한값', isFiniteNum(t1.oddsAtPurchase) && t1.oddsAtPurchase >= 1, t1.oddsAtPurchase);

  // 5-2. 프리셋 금액(5,000 / 10,000 / 50,000 모의)과 승식 변환
  for (const amount of [5000, 10000, 50000]) {
    const t = addTicket(free, market, { betType: 'place', picks: [ids[1]], amount });
    fm.freeTickets++;
    if (t.amount !== amount || t.free !== true) { failed++; console.error('free preset', amount, t); }
  }
  check('일반 플레이: 프리셋 5,000·10,000·50,000 모의 무료 발급', free.tickets.length === 4, free.tickets.length);
  check('일반 플레이: 여러 마권 구매 후에도 잔액 필드 없음', !('funds' in free), JSON.stringify(Object.keys(free)));

  // 5-3. 잘못된 금액·픽은 무료 마권에서도 거부
  let freeRejects = 0;
  for (const bad of [
    { betType: 'win', picks: [ids[0]], amount: 150 },
    { betType: 'win', picks: [ids[0]], amount: 0 },
    { betType: 'quinella', picks: [ids[0], ids[0]], amount: 1000 },
    { betType: 'win', picks: ['not-a-horse'], amount: 1000 },
  ]) {
    try { addTicket(free, market, bad); } catch { freeRejects++; }
  }
  check('일반 플레이: 잘못된 금액(150/0)·중복픽·미출주마 거부', freeRejects === 4, freeRejects);
  check('일반 플레이: 거부된 마권은 풀·목록에 미반영', free.tickets.length === 4, free.tickets.length);

  // 5-4. 취소: 풀에서만 제거되고 잔액은 만들지 않음
  const target = free.tickets.find((t) => t.amount === 5000);
  const entryBeforeCancel = market.pools.place.entries[target.key];
  cancelTicket(free, market, target.id);
  fm.cancelled++;
  check('일반 플레이: 무료 마권 취소 시 풀 원복·잔액 없음',
    market.pools.place.entries[target.key] === entryBeforeCancel - 5000 && !('funds' in free) && free.tickets.length === 3,
    `${market.pools.place.entries[target.key]} / ${entryBeforeCancel}`);

  // 5-5. 5,000 모의 승식 마권 되돌려 재발급 → 경주 후 모의 정산
  addTicket(free, market, { betType: 'place', picks: [ids[1]], amount: 5000 });
  fm.freeTickets++;
  const res = simulateRaceFull(setup, mulberry32(77777), { records: rec, dt: 0.08 });
  const settled = settleTickets(market, free.tickets, res);
  fm.settled = settled.tickets.length;
  fm.mockPayout = settled.totalPayout;
  fm.net = settled.net;
  const finalOdds = computeOdds(market);
  let payoutOk = true;
  for (const st of settled.tickets) {
    if (!isFiniteNum(st.payout) || !isFiniteNum(st.profit)) { payoutOk = false; console.error('free settle NaN', st); }
    if (st.profit !== st.payout - st.amount) { payoutOk = false; console.error('free settle profit', st); }
    if (!st.won && !st.refunded && st.payout !== 0) { payoutOk = false; console.error('free lost payout', st); }
    if (st.won) {
      const exp = Math.max(st.amount, Math.floor(st.amount * finalOdds[st.betType][st.key]));
      if (st.payout !== exp) { payoutOk = false; console.error('free win payout', st.payout, exp); }
    }
  }
  check('일반 플레이: 경주 후 모의 환급 = floor(모의 배팅액 × 확정 배당)', payoutOk, JSON.stringify(settled.tickets));
  check('일반 플레이: 모의 정산 합계·순수익 계산', settled.totalPayout === settled.tickets.reduce((s, x) => s + x.payout, 0) && settled.net === settled.totalPayout - settled.totalStake,
    `stake=${settled.totalStake}, payout=${settled.totalPayout}, net=${settled.net}`);
  check('일반 플레이: 정산 후에도 잔액 필드 없음(실제 재화 미지급)', !('funds' in free), JSON.stringify(Object.keys(free)));

  // 5-6. 기존 잔액 차감 경로(카지노/검증용)는 그대로 유지, options.free는 잔액을 건드리지 않음
  const paid = { funds: 1000, tickets: [], seq: 0 };
  const pt = addTicket(paid, market, { betType: 'win', picks: [ids[0]], amount: 1000 });
  check('잔액 차감 경로: 유한 잔액이면 차감·free=false', paid.funds === 0 && pt.free === false, paid.funds);
  let lowRejected = 0;
  try { addTicket(paid, market, { betType: 'win', picks: [ids[0]], amount: 1000 }); } catch { lowRejected++; }
  check('잔액 차감 경로: 잔액 부족이면 거부', lowRejected === 1, lowRejected);
  const mixed = { funds: 1000, tickets: [], seq: 0 };
  addTicket(mixed, market, { betType: 'win', picks: [ids[0]], amount: 50000 }, { free: true });
  check('options.free: ledger.free 없이도 잔액 미차감', mixed.funds === 1000, mixed.funds);

  report.freePlay = fm;
  check('일반 플레이: 무료 마권 구매·취소·정산 검증 완료', freeRejects === 4 && payoutOk && fm.freeTickets === 5, JSON.stringify(fm));
}

report.checks = checks;
report.failed = failed;
try {
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log('report written:', OUT);
} catch (e) {
  console.log('report write failed:', e.message);
}

console.log('\n=== SUMMARY ===');
console.log(`checks: ${checks.length}, failed: ${failed}`);
console.log('data:', JSON.stringify(report.data));
console.log('preseason:', JSON.stringify({ ...report.preseason, sample: undefined }));
console.log('simulation:', JSON.stringify({
  races: report.simulation.races, ms: report.simulation.ms, fieldMin: report.simulation.fieldMin, fieldMax: report.simulation.fieldMax,
  fieldDist: report.simulation.fieldDist, formationErrors: report.simulation.formationErrors,
  dnfRacePct: report.simulation.dnfRacePct, eventsPerRace: report.simulation.eventsPerRace,
  margins: report.simulation.margins, statQuartilePercentile: report.simulation.statQuartilePercentile,
  topStatWinPct: report.simulation.topStatWinPct, winnerDistAptAvg: report.simulation.winnerDistAptAvg,
  fieldDistAptAvg: report.simulation.fieldDistAptAvg, winnerGoingAptAvg: report.simulation.winnerGoingAptAvg,
  fieldGoingAptAvg: report.simulation.fieldGoingAptAvg,
}));
console.log('pariMutuel:', JSON.stringify(report.pariMutuel));
console.log('freePlay:', JSON.stringify(report.freePlay));
if (failed > 0) {
  console.error('\nFAILED CHECKS:');
  for (const c of checks.filter((x) => !x.pass)) console.error(' -', c.name, c.detail);
  process.exit(1);
}

// 🏇 경마 시뮬레이터 엔진 — 실제 경마장 편성 규칙 + 프레임 단위 주행/이벤트 시뮬레이션
// DOM에 의존하지 않는 순수 모듈이라 Node 검증 스크립트에서도 그대로 실행된다.

import {
  HORSES, HORSE_BY_ID, JOCKEYS, JOCKEY_BY_ID, GRADES, gradeOf,
} from './horses.js';

export const DISTANCES = [1000, 1200, 1400, 1600, 1800, 2000, 2400];
export const GOINGS = ['양호', '다습', '불량'];
export const CONDITIONS = ['최상', '좋음', '보통', '부진'];

export const RACE_TYPES = {
  general: { key: 'general', label: '일반경주', fieldMin: 8, fieldMax: 12 },
  open: { key: 'open', label: '대상·오픈', fieldMin: 10, fieldMax: 14 },
  elite: { key: 'elite', label: '소수 정예', fieldMin: 7, fieldMax: 9 },
};

// 직전 경주에 출전한 말은 다음 한 경주를 쉬어야 한다 (연속 출주 제한)
export const COOLDOWN_RACES = 1;

// ─────────────────────────── 난수/공통 유틸 ───────────────────────────
export function mulberry32(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function stringSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function randn(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function roundHalf(v) { return Math.round(v * 2) / 2; }
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function pickWeighted(items, weights, rng) {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function placeCountFor(fieldSize) {
  // 실제 한국마사회 연승식 규칙: 출전마 5~7두는 1~2착, 8두 이상은 1~3착
  return fieldSize >= 8 ? 3 : 2;
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

// ─────────────────────────── 적성·기록 유틸 ───────────────────────────
export function canRunDistance(horse, distance) {
  // 적정 거리에서 한 단계(200m)는 물론 인접 구간(최대 400m)까지 출주 등록 가능
  return distance >= horse.bestDist.min - 400 && distance <= horse.bestDist.max + 400;
}
export function distanceAptitudeFactor(horse, distance) {
  const { min, max } = horse.bestDist;
  if (distance >= min && distance <= max) return 1.006;
  const diff = distance < min ? min - distance : distance - max;
  if (diff <= 200) return 1.000;
  if (diff <= 400) return 0.992;
  return 0.97;
}
export function goingAptitudeFactor(horse, going) {
  if (horse.trackPref === '만능') return 1.001;
  if (horse.trackPref === going) return 1.006;
  if (going === '양호') return 0.998;
  return 0.997 + clamp((horse.stats.power - 70) * 0.0003, -0.002, 0.004);
}

const CONDITION_FACTOR = { '최상': 1.004, '좋음': 1.0015, '보통': 1.0, '부진': 0.995 };

export function emptyRecord() {
  return { starts: 0, wins: 0, seconds: 0, thirds: 0, falls: 0, recent: [], lastRaceIndex: null };
}
export function ensureRecords(records) {
  for (const h of HORSES) {
    if (!records[h.id]) records[h.id] = emptyRecord();
    else {
      const r = records[h.id];
      r.starts ??= 0; r.wins ??= 0; r.seconds ??= 0; r.thirds ??= 0; r.falls ??= 0;
      if (!Array.isArray(r.recent)) r.recent = [];
      if (r.lastRaceIndex === undefined) r.lastRaceIndex = null;
    }
  }
  return records;
}
function formValue(finish) {
  if (finish === 1) return 1.0;
  if (finish === 2) return 0.82;
  if (finish === 3) return 0.68;
  if (finish === 4) return 0.52;
  if (finish === 5) return 0.40;
  if (finish === 'DNF') return 0.05;
  if (typeof finish === 'number') return 0.28;
  return 0.3;
}
function isPlaced(finish) { return typeof finish === 'number' && finish <= 3; }

export function summarizeRecord(record, distance = null, going = null) {
  if (!record || !record.starts) {
    return {
      starts: 0, wins: 0, seconds: 0, thirds: 0, falls: 0,
      winRate: 0, placeRate: 0, showRate: 0, formScore: 0.45,
      recent: [], distStarts: 0, distPlaces: 0, goingStarts: 0, goingPlaces: 0,
    };
  }
  const wins = record.wins || 0, seconds = record.seconds || 0, thirds = record.thirds || 0;
  const recent = (record.recent || []).slice(0, 5);
  const weights = [1, 0.85, 0.7, 0.55, 0.4];
  let formSum = 0, wSum = 0;
  recent.forEach((e, i) => {
    const w = weights[i] ?? 0.3;
    formSum += formValue(e.finish) * w;
    wSum += w;
  });
  const formScore = wSum ? formSum / wSum : 0.45;
  let distStarts = 0, distPlaces = 0, goingStarts = 0, goingPlaces = 0;
  for (const e of record.recent || []) {
    if (distance != null && Math.abs(e.distance - distance) <= 200) {
      distStarts++;
      if (isPlaced(e.finish)) distPlaces++;
    }
    if (going != null && e.going === going) {
      goingStarts++;
      if (isPlaced(e.finish)) goingPlaces++;
    }
  }
  return {
    starts: record.starts, wins, seconds, thirds, falls: record.falls || 0,
    winRate: wins / record.starts,
    placeRate: (wins + seconds) / record.starts,
    showRate: (wins + seconds + thirds) / record.starts,
    formScore, recent,
    distStarts, distPlaces, goingStarts, goingPlaces,
  };
}

// ─────────────────────────── 경주 편성 (실제 경마장 규칙) ───────────────────────────
const DIST_WEIGHTS = [[1000, 1.2], [1200, 1.8], [1400, 1.9], [1600, 1.9], [1800, 1.5], [2000, 1.3], [2400, 0.9]];
const GRADE_ORDER = ['g5', 'g4', 'g3', 'g2', 'g1'];
const GOING_WEIGHTS = [['양호', 0.55], ['다습', 0.25], ['불량', 0.20]];
const WEATHER_BY_GOING = {
  '양호': ['맑음', '흐림'],
  '다습': ['흐림', '비'],
  '불량': ['비', '소나기'],
};
const CONDITION_WEIGHTS = { '최상': 0.12, '좋음': 0.33, '보통': 0.40, '부진': 0.15 };

export function isAvailable(record, raceIndex) {
  if (!record || record.lastRaceIndex == null) return true;
  return raceIndex - record.lastRaceIndex > COOLDOWN_RACES;
}

function buildCondition(rng, raceTypeKey, overrides = {}) {
  const type = RACE_TYPES[raceTypeKey];
  let gradeKey;
  let ratingMin, ratingMax;
  if (raceTypeKey === 'open') {
    gradeKey = 'open';
    ratingMin = 110;
    ratingMax = 130;
  } else {
    gradeKey = overrides.gradeKey || pickWeighted(GRADE_ORDER, [1.1, 1.05, 1.05, 1.05, 1.0], rng);
    ratingMin = GRADES[gradeKey].min;
    ratingMax = GRADES[gradeKey].max;
  }
  const distance = overrides.distance || pickWeighted(DIST_WEIGHTS.map((x) => x[0]), DIST_WEIGHTS.map((x) => x[1]), rng);
  const going = pickWeighted(GOING_WEIGHTS.map((x) => x[0]), GOING_WEIGHTS.map((x) => x[1]), rng);
  const weather = WEATHER_BY_GOING[going][Math.floor(rng() * WEATHER_BY_GOING[going].length)];
  let weightRule;
  if (raceTypeKey === 'open') weightRule = rng() < 0.7 ? '별정' : '핸디캡';
  else if (raceTypeKey === 'elite') weightRule = rng() < 0.5 ? '별정' : '핸디캡';
  else weightRule = rng() < 0.8 ? '핸디캡' : '별정';
  const targetField = type.fieldMin + Math.floor(rng() * (type.fieldMax - type.fieldMin + 1));
  return { type, typeKey: raceTypeKey, gradeKey, gradeLabel: GRADES[gradeKey].label, ratingMin, ratingMax, distance, going, weather, weightRule, targetField };
}

function widenRange(gradeKey, steps) {
  const idx = GRADE_ORDER.indexOf(gradeKey);
  if (idx < 0) return null;
  const lo = Math.max(0, idx - steps);
  const hi = Math.min(GRADE_ORDER.length - 1, idx + steps);
  return {
    ratingMin: GRADES[GRADE_ORDER[lo]].min,
    ratingMax: GRADES[GRADE_ORDER[hi]].max,
    loLabel: GRADES[GRADE_ORDER[lo]].label,
    hiLabel: GRADES[GRADE_ORDER[hi]].label,
  };
}

function makeWeight(rating, topRating, rule, gradeKey) {
  const maxW = GRADES[gradeKey].maxWeight;
  let raw;
  if (rule === '핸디캡') raw = maxW - (topRating - rating) * 0.5; // 레이팅 1점 = 0.5kg
  else raw = maxW - Math.floor((topRating - rating) / 5) * 1.0; // 별정: 5점 구간마다 1kg
  return roundHalf(clamp(raw, 51, maxW));
}

function pickCondition(record, rng) {
  const sum = summarizeRecord(record);
  const weights = [];
  for (const c of CONDITIONS) {
    let w = CONDITION_WEIGHTS[c];
    if (sum.starts > 0) {
      if (sum.formScore >= 0.66) {
        if (c === '최상') w += 0.06;
        if (c === '좋음') w += 0.05;
        if (c === '부진') w -= 0.05;
      } else if (sum.formScore <= 0.38) {
        if (c === '부진') w += 0.08;
        if (c === '최상') w -= 0.05;
      }
    }
    weights.push(Math.max(0.02, w));
  }
  return pickWeighted(CONDITIONS, weights, rng);
}

export function createRaceSetup({ records = {}, raceIndex = 1, rng = Math.random, raceTypeKey = null, focusIds = null } = {}) {
  ensureRecords(records);
  const typeWeights = { general: 0.60, open: 0.18, elite: 0.22 };
  const keys = ['general', 'open', 'elite'];
  let setup = null;

  for (let attempt = 0; attempt < 180 && !setup; attempt++) {
    let tk = raceTypeKey || pickWeighted(keys, keys.map((k) => typeWeights[k]), rng);
    const override = {};
    let focusHorseId = null;

    // 프리시즌 등에서 지정한 말이 출주하도록 거리/등급 조건을 그 말에 맞춰 편성
    if (Array.isArray(focusIds) && focusIds.length && rng() < 0.9) {
      const availFocus = focusIds.filter((id) => HORSE_BY_ID[id] && isAvailable(records[id], raceIndex));
      if (availFocus.length) {
        const fid = availFocus[Math.floor(rng() * availFocus.length)];
        const fh = HORSE_BY_ID[fid];
        if (fh.rating >= 120) tk = 'open';
        else if (tk === 'open') tk = 'general';
        const dists = DISTANCES.filter((d) => canRunDistance(fh, d));
        if (dists.length) {
          override.distance = pickWeighted(dists, dists.map((d) => (DIST_WEIGHTS.find((x) => x[0] === d)?.[1]) || 1), rng);
          if (tk !== 'open') {
            const fg = gradeOf(fh.rating);
            override.gradeKey = fg.key === 'open' ? 'g1' : fg.key;
          }
          focusHorseId = fid;
        }
      }
    }

    const cond = buildCondition(rng, tk, override);
    const isEligible = (min, max) => HORSES.filter((h) => (
      h.rating >= min && h.rating <= max &&
      canRunDistance(h, cond.distance) &&
      isAvailable(records[h.id], raceIndex)
    ));
    let eligible = isEligible(cond.ratingMin, cond.ratingMax);
    let gradeLabel = cond.gradeLabel;
    let ratingMin = cond.ratingMin;
    let ratingMax = cond.ratingMax;

    // 출주 등록 두수가 정원 최소보다 적으면 인접 등급까지 레이팅 범위를 넓혀 '혼합' 경주로 편성
    if (eligible.length < cond.type.fieldMin && tk !== 'open') {
      for (let steps = 1; steps <= 4 && eligible.length < cond.type.fieldMin; steps++) {
        const widened = widenRange(cond.gradeKey, steps);
        if (!widened) break;
        const next = isEligible(widened.ratingMin, widened.ratingMax);
        if (next.length > eligible.length) {
          eligible = next;
          ratingMin = widened.ratingMin;
          ratingMax = widened.ratingMax;
          gradeLabel = `혼합(${cond.gradeLabel})`;
        }
      }
    }
    if (eligible.length < cond.type.fieldMin) continue;

    const capacity = Math.min(cond.type.fieldMax, cond.targetField);
    let registered = eligible;
    let selectedByPriority = false;
    if (eligible.length > capacity) {
      selectedByPriority = true;
      registered = eligible
        .map((h) => {
          const sum = summarizeRecord(records[h.id], cond.distance, cond.going);
          let score = h.rating + sum.formScore * 10 + rng() * 6;
          if (h.id === focusHorseId) score += 1000;
          return { h, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, capacity)
        .map((x) => x.h);
    }
    const fieldSize = registered.length;
    if (fieldSize < cond.type.fieldMin || fieldSize > cond.type.fieldMax) continue;
    if (focusHorseId && !registered.some((h) => h.id === focusHorseId)) continue;

    const gateOrder = shuffle(registered, rng);
    const topRating = Math.max(...gateOrder.map((h) => h.rating));
    const jockeyPool = shuffle(JOCKEYS, rng);
    const runners = gateOrder.map((h, i) => ({
      horseId: h.id,
      gate: i + 1,
      weight: makeWeight(h.rating, topRating, cond.weightRule, cond.gradeKey),
      rating: h.rating,
      gradeLabel: gradeOf(h.rating).label,
      condition: pickCondition(records[h.id], rng),
      jockeyId: jockeyPool[i % jockeyPool.length].id,
    }));

    const rangeText = tk === 'open' ? '레이팅 110 이상' : `레이팅 ${ratingMin}~${ratingMax}`;
    const explanation = [
      `${cond.type.label} · ${gradeLabel} (${rangeText})`,
      `${cond.distance}m · ${cond.weightRule}`,
      `주로 ${cond.going} · 날씨 ${cond.weather}`,
      `출주 등록 ${eligible.length}두 → ${fieldSize}두 출주${selectedByPriority ? ' (레이팅·최근 성적 우선순위로 선발)' : ' (등록마 전원 출주)'}`,
      '직접 경주 거리 적성(또는 인접 거리)과 직전 경주 휴식(1경주) 조건을 통과한 말만 등록',
    ].join(' · ');

    setup = {
      id: `R${raceIndex}`,
      raceIndex,
      type: tk,
      typeLabel: cond.type.label,
      gradeKey: cond.gradeKey,
      gradeLabel,
      ratingMin,
      ratingMax,
      distance: cond.distance,
      going: cond.going,
      weather: cond.weather,
      weightRule: cond.weightRule,
      fieldSize,
      registeredCount: eligible.length,
      capacityTarget: capacity,
      selectedByPriority,
      selectionExplanation: explanation,
      runners,
    };
  }

  if (setup) return setup;

  // 비상 폴백: 쿨다운을 무시하고 조건을 느슨하게 한 번 더 편성
  for (let attempt = 0; attempt < 80 && !setup; attempt++) {
    const tk = raceTypeKey || pickWeighted(keys, keys.map((k) => typeWeights[k]), rng);
    const cond = buildCondition(rng, tk);
    let eligible = HORSES.filter((h) => canRunDistance(h, cond.distance));
    if (eligible.length < 7) continue;
    const fieldSize = Math.min(eligible.length, Math.max(7, Math.min(14, cond.targetField)));
    const gateOrder = shuffle(eligible, rng).slice(0, fieldSize);
    const topRating = Math.max(...gateOrder.map((h) => h.rating));
    const jockeyPool = shuffle(JOCKEYS, rng);
    setup = {
      id: `R${raceIndex}`, raceIndex, type: tk, typeLabel: cond.type.label,
      gradeKey: cond.gradeKey, gradeLabel: `${cond.gradeLabel} · 조건 완화`,
      ratingMin: 35, ratingMax: 130,
      distance: cond.distance, going: cond.going, weather: cond.weather,
      weightRule: cond.weightRule, fieldSize,
      registeredCount: eligible.length, capacityTarget: fieldSize,
      selectedByPriority: true,
      selectionExplanation: `${cond.type.label} · 조건 완화 편성 · ${cond.distance}m · ${cond.weightRule} · 주로 ${cond.going} · ${fieldSize}두 출주`,
      runners: gateOrder.map((h, i) => ({
        horseId: h.id, gate: i + 1,
        weight: makeWeight(h.rating, topRating, cond.weightRule, cond.gradeKey),
        rating: h.rating, gradeLabel: gradeOf(h.rating).label,
        condition: pickCondition(records[h.id], rng),
        jockeyId: jockeyPool[i % jockeyPool.length].id,
      })),
    };
  }
  if (!setup) throw new Error('경주 편성에 실패했습니다. 출주 가능한 말이 부족합니다.');
  return setup;
}

// ─────────────────────────── 프레임 단위 경주 시뮬레이션 ───────────────────────────
// 각질은 구간별 페이스 형태만 다르게 하고, 전체 거리 평균 속도는 거의 같도록 맞춘다.
const STYLE_CFG = {
  '도주': { early: 1.020, mid: 0.994, late: 0.988, drain: 1.15 },
  '선행': { early: 1.010, mid: 0.996, late: 0.992, drain: 1.07 },
  '선입': { early: 0.998, mid: 1.001, late: 1.006, drain: 1.00 },
  '추입': { early: 0.988, mid: 1.002, late: 1.014, drain: 0.94 },
};
const SPURT_STYLE_BONUS = { '추입': 0.18, '선입': 0.12, '선행': 0.06, '도주': 0.03 };
const EVENT_LABELS = {
  slowStart: '늦발', rocketStart: '로켓 스타트', overpace: '흥분/오버페이스',
  bump: '진로 방해', slip: '주로 미끄러짐', spurt: '라스트 스퍼트', fall: '기수 낙마',
};
export function eventLabel(type) { return EVENT_LABELS[type] || type; }

function lerp(a, b, t) { return a + (b - a) * clamp(t, 0, 1); }
function styleFactor(style, p, guts) {
  const c = STYLE_CFG[style] || STYLE_CFG['선입'];
  if (p < 0.28) return c.early;
  if (p < 0.40) return lerp(c.early, c.mid, (p - 0.28) / 0.12);
  if (p < 0.68) return c.mid;
  if (p < 0.78) return lerp(c.mid, c.late, (p - 0.68) / 0.10);
  return c.late + (guts - 80) * 0.0006;
}

function emitEvent(state, runner, type, text, severity = 'info') {
  const ev = { t: Number(state.t.toFixed(2)), type, horseId: runner.horseId, gate: runner.gate, name: runner.name, text, severity };
  state.events.push(ev);
  if (!runner.eventTypes.includes(type)) runner.eventTypes.push(type);
  return ev;
}

function marginText(m) {
  if (m < 0.08) return '사진판정(코차)';
  if (m < 0.30) return '코차';
  if (m < 0.75) return '목차';
  if (m < 1.4) return '반마신';
  return `${(m / 2.4).toFixed(1)}마신`;
}

export function createRaceState(setup, rng = Math.random, { records = {} } = {}) {
  const D = setup.distance;
  const state = {
    setup, t: 0, rng, finished: false, result: null, events: [],
    runners: [], finishCount: 0, winnerCrossed: false, finishOrder: [],
  };
  const runners = setup.runners.map((r) => {
    const horse = HORSE_BY_ID[r.horseId];
    if (!horse) throw new Error(`알 수 없는 말: ${r.horseId}`);
    const jockey = JOCKEY_BY_ID[r.jockeyId] || JOCKEYS[0];
    const recSum = summarizeRecord(records[r.horseId], D, setup.going);
    const statAvg = horse.stats.speed * 0.32 + horse.stats.stamina * 0.24 + horse.stats.guts * 0.20
      + horse.stats.start * 0.12 + horse.stats.power * 0.12;
    const statCore = 15.9 + (statAvg - 80) * 0.019;
    const apt = distanceAptitudeFactor(horse, D);
    const goingApt = goingAptitudeFactor(horse, setup.going);
    const condF = CONDITION_FACTOR[r.condition] ?? 1.0;
    const weightF = 1 - (r.weight - 54) * 0.0005;
    const formF = 0.9985 + clamp(recSum.formScore, 0, 1) * 0.003;
    const jockeyF = 1 + (jockey.skill - 80) * 0.0002;
    const daySpread = clamp(randn(rng) * 0.0015, -0.004, 0.004);
    const baseSpeed = statCore * apt * goingApt * condF * weightF * formF * jockeyF * (1 + daySpread);
    const staminaMax = 52 + horse.stats.stamina * 0.98;

    // 출발 이벤트 사전 추첨
    const pSlow = clamp(0.015 + (85 - horse.stats.start) / 420 + (80 - jockey.calm) / 600 - (jockey.skill - 80) / 900, 0.004, 0.22);
    let startEvent = null;
    if (rng() < pSlow) startEvent = 'slowStart';
    else {
      const pRocket = clamp((horse.stats.start - 82) / 320 + (jockey.skill - 78) / 500 + (jockey.calm - 80) / 800, 0.005, 0.25);
      if (rng() < pRocket) startEvent = 'rocketStart';
    }
    // 흥분/오버페이스 사전 추첨 (초반에 발동)
    const overBase = { '도주': 0.11, '선행': 0.075, '선입': 0.035, '추입': 0.020 }[horse.style] ?? 0.04;
    const pOver = clamp(overBase * (1 + (82 - jockey.calm) / 80), 0.005, 0.35);
    const overpaceAt = rng() < pOver ? 1.5 + rng() * 6.5 : null;

    return {
      horseId: horse.id, horse, name: horse.name, jockey, jockeyId: jockey.id,
      gate: r.gate, lane: r.gate, weight: r.weight, rating: r.rating,
      gradeLabel: r.gradeLabel, condition: r.condition,
      dist: 0, vel: 0, laneOffset: (rng() - 0.5) * 0.24,
      baseSpeed, accel: 5.6 + (horse.stats.start - 70) * 0.045,
      stamina: staminaMax, staminaMax,
      noise: 0, daySpread,
      effects: [], eventTypes: [],
      finished: false, finishTime: null, finishRank: null,
      dnf: false, dnfTime: null, dnfAt: null, fallVel: 0,
      gaitPhase: r.gate * 1.7,
      startEvent, startTriggered: false,
      overpaceAt, overpaceDone: false,
      spurtRolled: false,
      slipCooldown: 0, bumpCooldown: 0,
      lastFinishEventAt: -99,
      phase: 'gate',
      position: 0,
    };
  });
  state.runners = runners;
  return state;
}

export function stepRace(state, rawDt) {
  if (state.finished) return state.result;
  const dt = clamp(rawDt, 0.001, 0.2);
  const rng = state.rng;
  const setup = state.setup;
  const D = setup.distance;
  const t1 = state.t + dt;

  for (const r of state.runners) {
    if (r.dnf || r.finished) continue;

    // 1) 시작 직후 이벤트
    if (!r.startTriggered && state.t >= 0.02) {
      r.startTriggered = true;
      if (r.startEvent === 'slowStart') {
        r.effects.push({ type: 'slowStart', until: t1 + 4.2, speedMult: 0.95, drainMult: 1.0 });
        emitEvent(state, r, 'slowStart', `늦발! ${r.gate}번 ${r.name}, 게이트에서 출발이 지체됩니다.`, 'warn');
      } else if (r.startEvent === 'rocketStart') {
        r.effects.push({ type: 'rocketStart', until: t1 + 5.0, speedMult: 1.025, drainMult: 1.05 });
        emitEvent(state, r, 'rocketStart', `로켓 스타트! ${r.gate}번 ${r.name}, 초반부터 빠르게 치고 나옵니다.`, 'accent');
      }
    }
    if (r.overpaceAt != null && !r.overpaceDone && state.t >= r.overpaceAt) {
      r.overpaceDone = true;
      r.effects.push({ type: 'overpace', until: t1 + 8.0, speedMult: 1.015, drainMult: 2.1 });
      emitEvent(state, r, 'overpace', `흥분·오버페이스! ${r.gate}번 ${r.name}, 초반에 힘을 너무 씁니다.`, 'warn');
    }

    const p = r.dist / D;

    // 2) 최종 직선 스퍼트 판정
    if (!r.spurtRolled && p >= 0.72) {
      r.spurtRolled = true;
      const staminaRatio = r.stamina / r.staminaMax;
      let pSpurt = 0.06 + (r.horse.stats.guts - 75) * 0.005
        + (SPURT_STYLE_BONUS[r.horse.style] ?? 0.05)
        + (r.jockey.skill - 80) * 0.0015 + (r.jockey.calm - 80) * 0.0005;
      if (staminaRatio < 0.25) pSpurt *= 0.55;
      pSpurt = clamp(pSpurt, 0.02, 0.65);
      if (rng() < pSpurt) {
        r.effects.push({ type: 'spurt', until: t1 + 5.0, speedMult: 1.025, drainMult: 1.12 });
        const text = r.horse.style === '추입'
          ? `외곽 폭발! ${r.gate}번 ${r.name}, 바깥쪽에서 폭발적인 추입이 시작됩니다!`
          : `라스트 스퍼트! ${r.gate}번 ${r.name}, 최종 직선에서 가속합니다!`;
        emitEvent(state, r, 'spurt', text, 'accent');
      }
    }

    // 3) 주로 미끄러짐 (다습/불량)
    if (setup.going !== '양호' && p >= 0.25 && p <= 0.93 && state.t >= r.slipCooldown) {
      const baseRate = setup.going === '불량' ? 0.0025 : 0.0015;
      const powerMod = 1 + clamp((80 - r.horse.stats.power) / 35, -0.25, 0.95);
      const prefMod = r.horse.trackPref === setup.going ? 0.4 : 1.15;
      if (rng() < baseRate * powerMod * prefMod * dt) {
        r.effects.push({ type: 'slip', until: t1 + 2.3, speedMult: 0.945, drainMult: 1.05 });
        r.slipCooldown = t1 + 9;
        emitEvent(state, r, 'slip', `주로 미끄러짐! ${r.gate}번 ${r.name}, ${setup.going} 주로에서 발이 미끄러집니다.`, 'warn');
      }
    }

    // 4) 속도 계산
    r.noise = clamp(r.noise * 0.995 + randn(rng) * 0.0014 * Math.sqrt(dt), -0.010, 0.010);
    r.effects = r.effects.filter((e) => e.until > state.t);
    let speedMult = 1, drainMult = 1;
    for (const e of r.effects) {
      speedMult *= e.speedMult;
      drainMult *= e.drainMult;
    }
    let target = r.baseSpeed * styleFactor(r.horse.style, p, r.horse.stats.guts) * (1 + r.noise + r.daySpread * 0.4) * speedMult;
    if (state.t < 3.0) target *= 1 + (r.horse.stats.start - 80) * 0.0012;
    const sr = r.stamina / r.staminaMax;
    if (sr < 0.18) target *= 0.965 + (Math.max(0, sr) / 0.18) * 0.035;
    if (r.stamina <= 0) target *= 0.955;
    target = Math.max(6, target);

    if (r.vel < target) r.vel = Math.min(target, r.vel + r.accel * dt);
    else r.vel = Math.max(target, r.vel - 9.0 * dt);

    r.dist += r.vel * dt;
    r.gaitPhase += r.vel * 0.86 * dt;

    // 5) 스태미나 소모
    const effort = Math.pow(Math.max(0.6, r.vel / 16.3), 3);
    let drain = 0.88 * effort * (STYLE_CFG[r.horse.style]?.drain ?? 1.0) * drainMult;
    if (p > 0.70) drain *= 1.15;
    if (r.condition === '부진') drain *= 1.08;
    else if (r.condition === '최상') drain *= 0.95;
    drain *= 1 + (r.weight - 54) * 0.005;
    r.stamina = Math.max(0, r.stamina - drain * dt);

    // 6) 기수 낙마 (DNF)
    if (state.t > 3.0 && p >= 0.12 && p <= 0.90) {
      const goRisk = setup.going === '불량' ? 1.8 : setup.going === '다습' ? 1.25 : 1.0;
      const hazard = 0.000030 * r.jockey.fallRisk * goRisk
        * (1 + clamp((78 - r.jockey.calm) / 260, -0.2, 0.5));
      if (rng() < hazard * dt) {
        r.dnf = true;
        r.dnfTime = t1;
        r.dnfAt = Math.min(D, r.dist);
        r.fallVel = r.vel;
        r.dist = r.dnfAt;
        r.vel = 0;
        emitEvent(state, r, 'fall', `기수 낙마! ${r.gate}번 ${r.name} 기수가 경주로에 떨어졌습니다! (실격·DNF)`, 'danger');
      }
    }
  }

  // 7) 진로 방해 / 마체 접촉 (추월 시도 중 근접한 경우)
  if (state.t > 4.0) {
    const active = state.runners.filter((r) => !r.finished && !r.dnf && r.dist > D * 0.05 && r.dist < D * 0.96);
    for (let i = 0; i < active.length; i++) {
      const r = active[i];
      if (state.t < r.bumpCooldown) continue;
      for (let j = 0; j < active.length; j++) {
        if (i === j) continue;
        const o = active[j];
        if (Math.abs(r.gate - o.gate) > 1) continue;
        const gap = o.dist - r.dist;
        if (gap <= 0.15 || gap > 1.8) continue;
        if (r.vel <= o.vel + 0.5) continue;
        if (rng() < 0.6 * dt) {
          r.effects.push({ type: 'bump', until: state.t + 1.3, speedMult: 0.95, drainMult: 1.02 });
          r.bumpCooldown = state.t + 6;
          emitEvent(state, r, 'bump', `진로 방해! ${r.gate}번 ${r.name}, ${o.gate}번 ${o.name} 뒤에서 마체가 부딪히며 속도가 떨어집니다.`, 'warn');
          break;
        }
      }
    }
  }

  // 8) 결승선 통과 판정
  for (const r of state.runners) {
    if (r.finished || r.dnf) continue;
    if (r.dist >= D) {
      const over = r.dist - D;
      const ft = t1 - over / Math.max(0.1, r.vel);
      r.finished = true;
      r.finishTime = ft;
      r.dist = D;
      state.finishOrder.push(r);
      state.finishCount++;
      if (state.finishCount <= 3) {
        emitEvent(state, r, 'finish', `${r.gate}번 ${r.name}, 결승선 ${state.finishCount}번째로 통과! (${formatTime(ft)})`, 'finish');
      }
    }
  }

  state.t = t1;

  // 9) 종료 판정
  const alive = state.runners.some((r) => !r.finished && !r.dnf);
  const maxTime = D / 9 + 90;
  if (!alive) {
    state.finished = true;
    state.result = finalizeRace(state, rng);
    return state.result;
  }
  if (state.t > maxTime) {
    // 안전장치: 제한 시간을 넘긴 말은 현재 속도로 결승선까지 걸린 시간을 추정해 완주 처리
    for (const r of state.runners) {
      if (!r.finished && !r.dnf) {
        const remain = Math.max(0, D - r.dist);
        r.finished = true;
        r.finishTime = state.t + remain / Math.max(8, r.vel);
        r.dist = D;
        state.finishOrder.push(r);
      }
    }
    state.finished = true;
    state.result = finalizeRace(state, rng);
    return state.result;
  }
  return null;
}

function finalizeRace(state, rng) {
  const finishers = state.runners.filter((r) => r.finished).sort((a, b) => a.finishTime - b.finishTime);
  finishers.forEach((r, i) => { r.finishRank = i + 1; });
  const dnfRunners = state.runners.filter((r) => r.dnf).sort((a, b) => (b.dnfAt ?? 0) - (a.dnfAt ?? 0));
  const placeCount = placeCountFor(state.runners.length);
  const order = finishers.map((r, i) => {
    let gapMeters = 0;
    let marginLabel = '우승';
    if (i > 0) {
      const prev = finishers[i - 1];
      gapMeters = Math.max(0, (r.finishTime - prev.finishTime) * ((r.vel + prev.vel) / 2 || 15.5));
      marginLabel = marginText(gapMeters);
    }
    return {
      runnerId: r.horseId, horseId: r.horseId, gate: r.gate, name: r.name,
      jockeyId: r.jockeyId, finishRank: i + 1,
      finishTime: r.finishTime, timeText: formatTime(r.finishTime),
      gapMeters: Number(gapMeters.toFixed(3)), marginLabel,
      weight: r.weight, rating: r.rating, condition: r.condition,
      style: r.horse.style, events: [...r.eventTypes],
    };
  });
  let photoFinish = false;
  if (order.length >= 2 && order[1].gapMeters < 0.12) {
    photoFinish = true;
    order[1].marginLabel = order[1].gapMeters < 0.06 ? '사진판정 코차' : '사진판정 목차';
  }
  const dnf = dnfRunners.map((r) => ({
    horseId: r.horseId, gate: r.gate, name: r.name, jockeyId: r.jockeyId,
    dnfAt: Number((r.dnfAt ?? 0).toFixed(1)), dnfTime: r.dnfTime,
    timeText: formatTime(r.dnfTime), note: '기수 낙마 · DNF', weight: r.weight, rating: r.rating,
    condition: r.condition, style: r.horse.style, events: [...r.eventTypes],
  }));
  const topPlaces = finishers.slice(0, placeCount).map((r) => r.horseId);
  return {
    finished: true,
    raceId: state.setup.id,
    setup: state.setup,
    order, dnf, topPlaces, placeCount,
    winnerId: order[0]?.horseId ?? null,
    secondId: order[1]?.horseId ?? null,
    thirdId: order[2]?.horseId ?? null,
    photoFinish,
    duration: state.t,
    events: state.events,
  };
}

export function simulateRaceFull(setup, rng = Math.random, { records = {}, dt = 0.08, maxSteps = 20000 } = {}) {
  const state = createRaceState(setup, rng, { records });
  let steps = 0;
  while (!state.finished && steps < maxSteps) {
    stepRace(state, dt);
    steps++;
  }
  if (!state.finished) {
    // 비정상 종료 방지
    for (const r of state.runners) {
      if (!r.finished && !r.dnf) {
        r.finished = true;
        r.finishTime = state.t + Math.max(0, setup.distance - r.dist) / Math.max(8, r.vel);
        r.dist = setup.distance;
      }
    }
    state.finished = true;
    state.result = finalizeRace(state, rng);
  }
  return state.result;
}

// ─────────────────────────── 기록 반영/프리시즌 ───────────────────────────
export function applyResultToRecords(records, result, raceIndex) {
  ensureRecords(records);
  const setup = result.setup;
  const orderMap = new Map(result.order.map((o) => [o.horseId, o]));
  const dnfMap = new Map(result.dnf.map((d) => [d.horseId, d]));
  for (const r of setup.runners) {
    const rec = records[r.horseId];
    rec.starts++;
    const o = orderMap.get(r.horseId);
    const d = dnfMap.get(r.horseId);
    let finish, timeText, marginLabel, note;
    if (o) {
      finish = o.finishRank;
      if (finish === 1) rec.wins++;
      else if (finish === 2) rec.seconds++;
      else if (finish === 3) rec.thirds++;
      timeText = o.timeText;
      marginLabel = o.marginLabel;
      note = (o.events || []).filter((t) => t !== 'finish').map(eventLabel).join(' · ');
    } else {
      finish = 'DNF';
      rec.falls++;
      timeText = null;
      marginLabel = '낙마';
      note = d ? '기수 낙마로 경주 중지(DNF)' : '경주 중지(DNF)';
    }
    const detail = {
      raceIndex, raceId: result.raceId,
      typeLabel: setup.typeLabel, gradeLabel: setup.gradeLabel,
      distance: setup.distance, going: setup.going, weather: setup.weather,
      weight: r.weight, gate: r.gate, fieldSize: setup.fieldSize,
      condition: r.condition, finish, timeText, marginLabel, note,
      jockeyId: r.jockeyId,
    };
    rec.recent.unshift(detail);
    if (rec.recent.length > 10) rec.recent.length = 10;
    rec.lastRaceIndex = raceIndex;
  }
  return records;
}

// 프리시즌: 50마리를 대상으로 실제 엔진 경주를 여러 번 미리 돌려 초기 전적을 축적
export function runPreseason({ count = 50, seed = 20261221, records = {}, startRaceIndex = 1, dt = 0.10 } = {}) {
  ensureRecords(records);
  const rng = mulberry32(seed);
  let raceIndex = startRaceIndex;
  const logs = [];
  for (let i = 0; i < count; i++) {
    // 아직 출전이 적은 말이 우선적으로 조건에 맞도록 초점 말 목록 전달
    const under = HORSES.filter((h) => (records[h.id]?.starts || 0) < 8)
      .sort((a, b) => (records[a.id]?.starts || 0) - (records[b.id]?.starts || 0));
    const availUnder = under.filter((h) => isAvailable(records[h.id], raceIndex));
    const focusIds = availUnder.length ? availUnder.slice(0, 2).map((h) => h.id) : null;
    const setup = createRaceSetup({ records, raceIndex, rng, focusIds });
    const result = simulateRaceFull(setup, rng, { records, dt });
    applyResultToRecords(records, result, raceIndex);
    logs.push({
      raceIndex, type: setup.typeLabel, grade: setup.gradeLabel, distance: setup.distance,
      going: setup.going, fieldSize: setup.fieldSize,
      winner: result.order[0]?.name || '—', time: result.order[0]?.timeText || '—',
      dnf: result.dnf.length,
    });
    raceIndex++;
  }
  return { records, nextRaceIndex: raceIndex, logs };
}

// 간단한 요약 통계 (UI·검증용)
export function summarizeField(setup) {
  return setup.runners.map((r) => {
    const h = HORSE_BY_ID[r.horseId];
    const j = JOCKEY_BY_ID[r.jockeyId];
    return {
      gate: r.gate, horseId: r.horseId, name: h.name, engName: h.engName,
      rating: r.rating, gradeLabel: r.gradeLabel, weight: r.weight,
      condition: r.condition, style: h.style, jockey: j?.name ?? '—',
    };
  });
}

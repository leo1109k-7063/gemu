// 🏇 경마 데이터 저장 (localStorage) — 운영 은행/코인 DB와 완전히 분리
// 일반 플레이는 잔액 개념이 없는 무료 마권 모의 배팅이므로 자금(funds)을 저장하지 않는다.
import { HORSES } from './horses.js';
import { ensureRecords, runPreseason } from './engine.js';

export const STORAGE_KEY = 'gemu-horse-racing-v1';
export const PRESEASON_RACES = 50;
export const PRESEASON_SEED = 20261221;

export function freshData() {
  return {
    version: 1,
    records: ensureRecords({}),
    raceCounter: 1,
    ticketsSeq: 0,
    preseasonDone: false,
    preseasonLog: [],
    history: [],
    openRace: null,
    createdAt: Date.now(),
  };
}

export function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshData();
    const d = JSON.parse(raw);
    if (!d || d.version !== 1) return freshData();
    d.records = ensureRecords(d.records || {});
    // 예전 모드에서 저장된 모의 자금 필드는 더 이상 사용하지 않는다.
    if ('funds' in d) delete d.funds;
    d.history = Array.isArray(d.history) ? d.history : [];
    d.preseasonLog = Array.isArray(d.preseasonLog) ? d.preseasonLog : [];
    d.raceCounter = Number.isFinite(d.raceCounter) ? d.raceCounter : 1;
    d.ticketsSeq = Number.isFinite(d.ticketsSeq) ? d.ticketsSeq : 0;
    if (d.openRace === undefined) d.openRace = null;
    return d;
  } catch {
    return freshData();
  }
}

export function saveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function resetData() {
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
  return freshData();
}

// 프리시즌: 36개 경주를 미리 돌려 모든 말에게 실제 엔진 기반 지난 성적을 부여
export function initPreseasonIfNeeded(data, { count = PRESEASON_RACES, seed = PRESEASON_SEED } = {}) {
  const allHaveRecord = HORSES.every((h) => data.records?.[h.id]?.starts > 0);
  if (data.preseasonDone && allHaveRecord) return data;
  const res = runPreseason({ count, seed, records: {}, startRaceIndex: 1, dt: 0.10 });
  data.records = res.records;
  data.raceCounter = res.nextRaceIndex;
  data.preseasonDone = true;
  data.preseasonLog = res.logs;
  return data;
}

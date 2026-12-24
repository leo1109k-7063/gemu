/* =========================================================
   landing/data.js — 기체 7종 · 난이도 · 보상 · 공항 테마
   ========================================================= */
export const AIRCRAFT = [
  {
    id: 'a220', name: 'A220-300', maker: 'Airbus', price: 0, isDefault: true, seats: 130,
    length: 38.7, span: 35.1, fuselageR: 1.85, noseLen: 5.2, tailLen: 8.4, tailH: 6.3,
    wingY: -0.65, wingChord: 6.4, wingTipChord: 1.7, wingSweep: 7.4, dihedral: 0.12,
    engineR: 1.42, engineLen: 4.2, engineX: 5.1, engineY: -1.5, gearH: 2.5, gearX: 3.1, gearZ: -1.4,
    livery: { body: '#f4f7fb', stripe: '#155e9e', accent: '#1cb4c4' }, kFactor: 1.0,
    cockpit: { type: 'sidestick', screens: 3, window: 'airbus', eyeY: 1.62, eyeZ: 0.34, panelColor: '#414b57', hud: false },
    perf: { vref: 125, vr: 136, v1: 124, flapLanding: 3, flapTakeoff: 1 }
  },
  {
    id: 'b737', name: 'B737-800', maker: 'Boeing', price: 50, isDefault: false, seats: 189,
    length: 39.5, span: 35.9, fuselageR: 1.9, noseLen: 5.0, tailLen: 8.8, tailH: 7.2,
    wingY: -0.6, wingChord: 6.6, wingTipChord: 1.8, wingSweep: 7.8, dihedral: 0.10, winglet: true,
    engineR: 1.35, engineLen: 3.6, engineX: 4.9, engineY: -1.55, gearH: 2.4, gearX: 3.0, gearZ: -1.2,
    livery: { body: '#f7f8f6', stripe: '#12457e', accent: '#c9323b' }, kFactor: 0.97,
    cockpit: { type: 'yoke', screens: 4, window: 'boeing', eyeY: 1.58, eyeZ: 0.345, panelColor: '#4a5360', hud: false },
    perf: { vref: 130, vr: 141, v1: 128, flapLanding: 3, flapTakeoff: 1 }
  },
  {
    id: 'a320', name: 'A320neo', maker: 'Airbus', price: 60, isDefault: false, seats: 180,
    length: 37.6, span: 35.8, fuselageR: 1.9, noseLen: 5.1, tailLen: 8.2, tailH: 6.6,
    wingY: -0.6, wingChord: 6.5, wingTipChord: 1.6, wingSweep: 7.6, dihedral: 0.11, winglet: true,
    engineR: 1.55, engineLen: 4.0, engineX: 5.0, engineY: -1.5, gearH: 2.5, gearX: 3.05, gearZ: -1.3,
    livery: { body: '#f6f8fa', stripe: '#1b3a6b', accent: '#20b7b0' }, kFactor: 0.96,
    cockpit: { type: 'sidestick', screens: 4, window: 'airbus', eyeY: 1.6, eyeZ: 0.34, panelColor: '#434d59', hud: false },
    perf: { vref: 128, vr: 139, v1: 126, flapLanding: 3, flapTakeoff: 1 }
  },
  {
    id: 'b787', name: 'B787-9', maker: 'Boeing', price: 95, isDefault: false, seats: 290,
    length: 56.7, span: 60.1, fuselageR: 2.85, noseLen: 7.2, tailLen: 12.6, tailH: 9.4,
    wingY: -0.9, wingChord: 10.2, wingTipChord: 2.4, wingSweep: 13.5, dihedral: 0.10, raked: true,
    engineR: 2.1, engineLen: 6.2, engineX: 8.2, engineY: -2.2, gearH: 3.4, gearX: 4.4, gearZ: -2.2,
    livery: { body: '#f7f9fc', stripe: '#0e4d92', accent: '#6ec6ff' }, kFactor: 0.88,
    cockpit: { type: 'sidestick', screens: 4, window: 'boeing', eyeY: 2.0, eyeZ: 0.36, panelColor: '#46515f', hud: true },
    perf: { vref: 141, vr: 152, v1: 140, flapLanding: 3, flapTakeoff: 1 }
  },
  {
    id: 'b777', name: 'B777-300ER', maker: 'Boeing', price: 145, isDefault: false, seats: 368,
    length: 73.9, span: 64.8, fuselageR: 3.05, noseLen: 8.2, tailLen: 15.0, tailH: 10.2,
    wingY: -1.0, wingChord: 11.6, wingTipChord: 2.8, wingSweep: 14.4, dihedral: 0.09, raked: true,
    engineR: 2.45, engineLen: 7.0, engineX: 8.8, engineY: -2.4, gearH: 3.7, gearX: 4.6, gearZ: -2.4,
    livery: { body: '#f8f9f7', stripe: '#123a70', accent: '#d8b45a' }, kFactor: 0.82,
    cockpit: { type: 'yoke', screens: 6, window: 'boeing', eyeY: 2.1, eyeZ: 0.36, panelColor: '#4a5563', hud: false },
    perf: { vref: 146, vr: 158, v1: 146, flapLanding: 3, flapTakeoff: 1 }
  },
  {
    id: 'b747', name: 'B747-8 Intercontinental', maker: 'Boeing', price: 215, isDefault: false, seats: 467,
    length: 76.3, span: 68.4, fuselageR: 3.25, noseLen: 10.2, tailLen: 15.8, tailH: 10.6,
    wingY: -1.05, wingChord: 12.2, wingTipChord: 2.6, wingSweep: 15.2, dihedral: 0.085, raked: true,
    engines: 4, engineR: 1.62, engineLen: 5.2, engineX: 11.2, engineOuterX: 20.0, engineY: -2.45,
    gearH: 3.9, gearX: 5.2, gearZ: -2.6,
    livery: { body: '#f8f9f7', stripe: '#0f3a66', accent: '#c9a25a' }, kFactor: 0.77,
    handling: { roll: 0.78, pitch: 0.90, thrust: 1.08, brake: 0.90 },
    cockpit: { type: 'yoke', screens: 6, window: 'boeing', eyeY: 2.25, eyeZ: 0.36, panelColor: '#4a5563', hud: false },
    perf: { vref: 152, vr: 165, v1: 152, flapLanding: 3, flapTakeoff: 1 }
  },
  {
    id: 'a380', name: 'A380-800', maker: 'Airbus', price: 260, isDefault: false, seats: 555,
    length: 72.7, span: 79.8, fuselageR: 3.57, noseLen: 9.4, tailLen: 15.0, tailH: 11.2,
    wingY: -0.25, wingChord: 12.8, wingTipChord: 2.4, wingSweep: 15.6, dihedral: 0.10, raked: false,
    engines: 4, engineR: 1.78, engineLen: 5.8, engineX: 12.0, engineOuterX: 21.5, engineY: -2.6,
    gearH: 4.0, gearX: 5.4, gearZ: -2.9,
    livery: { body: '#f6f8fa', stripe: '#123f73', accent: '#5fb6e8' }, kFactor: 0.80,
    handling: { roll: 0.70, pitch: 0.84, rollResponse: 0.72, thrust: 1.12, brake: 0.82 },
    cockpit: { type: 'sidestick', screens: 4, window: 'airbus', eyeY: 2.45, eyeZ: 0.35, panelColor: '#434d59', hud: false },
    perf: { vref: 140, vr: 152, v1: 139, flapLanding: 3, flapTakeoff: 1 }
  }
];

export const AIRCRAFT_BY_ID = Object.fromEntries(AIRCRAFT.map(a => [a.id, a]));

export const DIFFICULTIES = [
  { id: 0, key: 'easy', name: '초급', desc: '이벤트 가끔 · 바람 약함', chance: 0.25, wind: 0.65, coin: 6, xp: 2, color: '#5ee08a' },
  { id: 1, key: 'normal', name: '중급', desc: '이벤트 절반 · 실제 날씨', chance: 0.5, wind: 1.0, coin: 10, xp: 4, color: '#ffcf40' },
  { id: 2, key: 'hard', name: '고급', desc: '이벤트 거의 항상 · 강풍', chance: 0.85, wind: 1.3, coin: 16, xp: 6, color: '#ff6b6b' }
];

export const AIRPORT_STYLE = {
  ICN: { theme: 'coastal', ground: '#6f9d55', sea: '#5d94b8', city: '#c9c2b4', accent: '#2f6f92', distant: 'city', sun: '#fff3cf', skyTop: '#76b6e8', skyBottom: '#dff0fb', haze: '#cfe4f2' },
  GMP: { theme: 'city', ground: '#759f5a', sea: '#5d8fb0', city: '#b9b3a5', accent: '#5b6b78', distant: 'city', sun: '#fff0c2', skyTop: '#7fbbe4', skyBottom: '#e8f3fa', haze: '#d8e7f0' },
  CJU: { theme: 'island', ground: '#78b05b', sea: '#3f9fbe', city: '#d8c8a8', accent: '#b07d4e', distant: 'volcano', sun: '#ffe9a8', skyTop: '#6bc4ea', skyBottom: '#e6f7fb', haze: '#d9f2f6' },
  PUS: { theme: 'coastal', ground: '#6b9b58', sea: '#548cab', city: '#c1b9a8', accent: '#7a6a54', distant: 'mountain', sun: '#ffeec6', skyTop: '#7dbbe0', skyBottom: '#e5f1f8', haze: '#d5e5ee' },
  HND: { theme: 'bay', ground: '#6f9c5c', sea: '#4f8bab', city: '#b9c1c4', accent: '#2e657f', distant: 'city', sun: '#fff0cc', skyTop: '#78b6dd', skyBottom: '#e3f1f8', haze: '#d4e8f1' },
  NRT: { theme: 'country', ground: '#7aa95a', sea: '#5c8fa8', city: '#b6af9d', accent: '#6b7a55', distant: 'field', sun: '#fff2cd', skyTop: '#84bfe5', skyBottom: '#edf6fb', haze: '#dcecf3' },
  KIX: { theme: 'bay', ground: '#6e9d60', sea: '#4a86a8', city: '#b8c0c0', accent: '#356f88', distant: 'city', sun: '#ffe9b8', skyTop: '#7cbbe0', skyBottom: '#e7f2f8', haze: '#d6e7f0' },
  HKG: { theme: 'bay', ground: '#6c9a60', sea: '#4b8a9e', city: '#b8b6ac', accent: '#3e6d74', distant: 'mountain', sun: '#ffe6b0', skyTop: '#8fc2d8', skyBottom: '#e7f0ef', haze: '#d8e6e6' },
  SIN: { theme: 'tropical', ground: '#4f9e54', sea: '#3d9fbe', city: '#c6cbb9', accent: '#2f7f6a', distant: 'city', sun: '#fff1b8', skyTop: '#6fc8e8', skyBottom: '#e8f8f4', haze: '#d8f0ea' },
  JFK: { theme: 'city', ground: '#709c5a', sea: '#587f9c', city: '#b4afa5', accent: '#5b6672', distant: 'city', sun: '#ffe9c0', skyTop: '#7fb3da', skyBottom: '#e6eef5', haze: '#d7e3ec' }
};

export function airportStyle(id) {
  return AIRPORT_STYLE[id] || AIRPORT_STYLE.ICN;
}

/** 활주로의 양쪽 끝(착륙 방향) 목록 */
export function runwayEnds(airport) {
  const ends = [];
  for (const r of airport.runways) {
    for (let i = 0; i < 2; i++) {
      const designator = r.designator[i] || r.designator[0];
      if (!designator) continue;
      const num = parseInt(designator.replace(/[^0-9]/g, ''), 10) || 0;
      ends.push({
        runway: r,
        index: i,
        designator,
        reciprocal: r.designator[1 - i] || '',
        heading: r.hdg[i],
        displayHeading: (num * 10) % 360,
        length: r.length,
        width: r.width,
        center: r.center,
        ils: r.ils
      });
    }
  }
  return ends;
}

/** 바람을 맞이하는(정풍) 활주로 끝을 고릅니다. */
export function pickRunway(airport, windFromDeg) {
  const ends = runwayEnds(airport);
  let best = ends[0], bestScore = -Infinity;
  for (const e of ends) {
    const d = (windFromDeg - e.heading) * Math.PI / 180;
    const score = Math.cos(d);
    if (score > bestScore) { bestScore = score; best = e; }
  }
  return best;
}

export function haversine(a, b) {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLon = (b.lon - a.lon) * toR;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function seedRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** 난이도별 코인·XP (Supabase 51번 SQL과 같은 규칙) */
export function rewardFor(difficulty, score, landed) {
  const d = DIFFICULTIES[difficulty] || DIFFICULTIES[1];
  if (!landed) return { coins: 0, xp: 2 };
  if (score < 50) return { coins: 0, xp: d.xp };
  let coins = d.coin;
  if (score >= 95) coins += 5; else if (score >= 80) coins += 2;
  let xp = d.xp + (score >= 90 ? 1 : 0);
  return { coins, xp: Math.min(7, xp) };
}

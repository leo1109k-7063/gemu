// 🚗 차량 주행 물리 헬퍼 — 쇼룸 R7 physics-specs.js(getVehiclePhysics)의 SI 물리 수치를 서울 맵 주행 엔진에 직접 연결한다.
//    - R7 제공: maxSpeedMps, accel0To100S/accel0To50S, massKg, brakeDecelMps2, brakeForceN, minTurningRadiusM,
//      wheelbaseM, drive, forwardGears, frontDriveFraction, frontBrakeFraction, dragCoefficient, frontalAreaM2, rollingResistanceCoefficient, peakPowerW
//    - R7에 없는 횡방향 그립·드리프트 성향·조향 입력 속도만 차종 분류 기반 튜닝값(문서화)으로 보완.
//    - ID 미일치(null) 시에만 specs.js 문자열 + data.js 치수 기반 안전 fallback 사용.
import { SPECS } from '../vehicles/specs.js?v=20261230cars7';
import { CARS, VEHICLE_MAP } from '../vehicles/data.js?v=20261229cars6';
import { getVehiclePhysics, getVehiclePhysicsProfile, PHYSICS_STATUS } from '../vehicles/physics-specs.js?v=20261230cars7';

export { PHYSICS_STATUS };

const AIR_RHO = 1.225, G = 9.81;

/* ---------- R7 외 보완: 횡방향 튜닝값 (차종 분류 기반) ---------- */
const CAT_GRIP_RATE = { super: 13.5, sport: 12.5, muscle: 9.5, suv: 10.5, sedan: 11.5 }; // 측면 속도 감쇠 1/s
const CAT_GRIP_MAX = { super: 1.06, sport: 1.03, muscle: 0.95, suv: 0.90, sedan: 0.97 }; // 코너링 한계 g
const CAT_STEER_RATE = { super: 4.2, sport: 4.0, muscle: 3.6, suv: 3.2, sedan: 3.8 }; // 조향 입력 추종 1/s
const DRIVE_GRIPK = { AWD: 1.12, '4WD': 1.06, RWD: 1.0, FWD: 1.0 };
const DRIVE_ACCEL_CAP_G = { AWD: 1.05, '4WD': 0.95, RWD: 0.88, FWD: 0.68 }; // 출발 가속 트랙션 한계 (g)

/* ---------- fallback (R7 ID 미일치 시) — specs.js 문자열 파싱 ---------- */
export function parsePowerPS(powerStr) {
  const m = /([\d,\.]+)\s*(PS|hp|kW)/i.exec(String(powerStr || ''));
  if (!m) return null;
  const num = parseFloat(m[1].replace(/,/g, ''));
  if (!isFinite(num) || num <= 0) return null;
  const unit = m[2].toLowerCase();
  return Math.round(unit === 'kw' ? num * 1.36 : num);
}
export function parseDrive(raw) {
  const s = String(raw || '').toUpperCase();
  if (/4WD/.test(s)) return '4WD';
  if (/AWD/.test(s)) return 'AWD';
  if (/RWD/.test(s)) return 'RWD';
  if (/FWD/.test(s)) return 'FWD';
  return 'RWD';
}
export function parseGearCount(raw) {
  const m = /(\d+)\s*단/.exec(String(raw || ''));
  return m ? Math.max(1, parseInt(m[1], 10)) : 6;
}

/* ---------- 가속 모델: a(v) = min(aGrip, P/(m·max(v, 3.5))) ---------- */
function integrateTime(powerW, massKg, aGrip, targetMs) {
  let v = 0, t = 0;
  const dt = 0.01;
  while (v < targetMs && t < 60) {
    const a = Math.min(aGrip, powerW / (massKg * Math.max(v, 3.5)));
    v += a * dt; t += dt;
  }
  return t;
}
function solveAGrip(powerW, massKg, targetTime, targetMs, aCap) {
  // 목표 가속 시간을 내는 출발 가속 한계 aGrip을 이분 탐색 (물리 트랙션 상한 이내)
  let lo = 1.0, hi = aCap;
  if (integrateTime(powerW, massKg, hi, targetMs) > targetTime) return hi; // 최대 트랙션으로도 부족 → 상한 사용
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (integrateTime(powerW, massKg, mid, targetMs) > targetTime) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

function buildFromR7(def, spec, r7) {
  const cat = def.cat || 'sedan';
  const drive = ['AWD', '4WD', 'RWD', 'FWD'].includes(r7.drive) ? r7.drive : parseDrive(spec?.drive);
  const massKg = r7.massKg;
  const powerW = r7.peakPowerW || (r7.powerKw ? r7.powerKw * 1000 : parsePowerPS(spec?.power) * 735.5 || 250000);
  const vmaxMs = r7.maxSpeedMps;
  const wheelbase = r7.wheelbaseM;
  const maxSteer = Math.atan(wheelbase / r7.minTurningRadiusM);
  const CdA = r7.dragCoefficient * r7.frontalAreaM2;
  const dragK = (0.5 * AIR_RHO * CdA) / massKg; // 감속도 = dragK · v²
  const rollDecel = r7.rollingResistanceCoefficient * G;
  const aCap = (DRIVE_ACCEL_CAP_G[drive] ?? 0.85) * G;
  const t100Target = r7.accel0To100S;
  const t50Target = r7.accel0To50S;
  const use50 = t100Target === null && t50Target !== null;
  let aGrip, t100;
  if (t100Target !== null) {
    aGrip = solveAGrip(powerW, massKg, t100Target, 100 / 3.6, aCap);
    t100 = +integrateTime(powerW, massKg, aGrip, 100 / 3.6).toFixed(1);
  } else if (t50Target !== null) {
    aGrip = solveAGrip(powerW, massKg, t50Target, 50 / 3.6, aCap);
    t100 = +integrateTime(powerW, massKg, aGrip, 100 / 3.6).toFixed(1);
  } else {
    // 가속 목표 없음(최고속 <100 등): 동력·트랙션만으로 산출
    aGrip = Math.min(aCap, powerW / (massKg * 6));
    t100 = +integrateTime(powerW, massKg, aGrip, 100 / 3.6).toFixed(1);
  }
  const gripK = DRIVE_GRIPK[drive] ?? 1;
  const powerPS = Math.round(powerW / 735.5);
  return {
    id: def.id, name: def.name, cat, kind: spec?.kind || '', seats: spec?.seats || '',
    engine: spec?.engine || '', powerText: spec?.power || `${Math.round(r7.powerKw)} kW`, driveText: spec?.drive || drive,
    gearText: spec?.gear || `${r7.forwardGears}단`,
    powerPS, powerKw: r7.powerKw, drive, gears: Math.max(1, r7.forwardGears | 0),
    massKg, CdA: +CdA.toFixed(2), eff: 1.0,
    powerW, aGrip, dragK, rollDecel,
    vmaxMs, vmaxKmh: Math.round(r7.topSpeedKph), vmaxLimited: false,
    aTop: powerW / (massKg * vmaxMs),
    t100, t100Target, t50Target,
    brakeMs2: +r7.brakeDecelMps2.toFixed(2), brakeForceN: r7.brakeForceN,
    brakeRefKph: r7.brakeReferenceSpeedKph, brakeDistM: r7.brakeDistanceM,
    wheelbase, track: +(def.W * 0.86).toFixed(2), radius: def.r,
    minTurningRadiusM: r7.minTurningRadiusM,
    maxSteer, steerRate: CAT_STEER_RATE[cat] ?? 3.8,
    gripLatRate: (CAT_GRIP_RATE[cat] ?? 11) * gripK,
    gripLatMax: (CAT_GRIP_MAX[cat] ?? 0.97) * gripK * G,
    frontDriveFraction: r7.frontDriveFraction, frontBrakeFraction: r7.frontBrakeFraction,
    dragCoefficient: r7.dragCoefficient, frontalAreaM2: r7.frontalAreaM2, rollingResistanceCoefficient: r7.rollingResistanceCoefficient,
    drift: cat === 'muscle' ? 0.42 : cat === 'super' || cat === 'sport' ? 0.3 : 0.34,
    source: { core: 'physics-specs.js(R7)', lateral: '차종 분류 튜닝값', trim: r7.trim || '' },
    r7: true,
  };
}

function buildFallback(def, spec) {
  // R7 프로필이 없는 예외 ID용 안전 기본값 (specs.js 문자열 + data.js 치수)
  const cat = def.cat || 'sedan';
  const parsed = parsePowerPS(spec?.power);
  const powerPS = parsed === null ? 250 : parsed;
  const powerW = powerPS * 735.5;
  const drive = parseDrive(spec?.drive);
  const massKg = Math.round(({ super: 1450, sport: 1560, muscle: 1750, suv: 1900, sedan: 1450 }[cat] || 1500) * Math.pow(def.L / 4.7, 1.2) * (def.W / 1.9));
  const vmaxMs = Math.min(105, Math.cbrt((2 * powerW * 0.62) / (AIR_RHO * 0.82 * def.W * def.H * 0.33)));
  const aGrip = (DRIVE_ACCEL_CAP_G[drive] ?? 0.85) * G * 0.85;
  const CdA = 0.82 * def.W * def.H * 0.33;
  const gripK = DRIVE_GRIPK[drive] ?? 1;
  return {
    id: def.id, name: def.name, cat, kind: spec?.kind || '', seats: spec?.seats || '', engine: spec?.engine || '',
    powerText: spec?.power || `${powerPS} PS`, driveText: spec?.drive || drive, gearText: spec?.gear || '6단',
    powerPS, powerKw: +(powerW / 1000).toFixed(1), drive, gears: parseGearCount(spec?.gear),
    massKg, CdA: +CdA.toFixed(2), eff: 0.72,
    powerW, aGrip, dragK: (0.5 * AIR_RHO * CdA) / massKg, rollDecel: 0.012 * G,
    vmaxMs, vmaxKmh: Math.round(vmaxMs * 3.6), vmaxLimited: true,
    aTop: (powerW * 0.72) / (massKg * vmaxMs), t100: +integrateTime(powerW * 0.72, massKg, aGrip, 100 / 3.6).toFixed(1), t100Target: null, t50Target: null,
    brakeMs2: 9.8, brakeForceN: Math.round(massKg * 9.8), brakeRefKph: 100, brakeDistM: 39.4,
    wheelbase: def.WB, track: +(def.W * 0.86).toFixed(2), radius: def.r, minTurningRadiusM: 5.7,
    maxSteer: Math.atan(def.WB / 5.7), steerRate: CAT_STEER_RATE[cat] ?? 3.8,
    gripLatRate: (CAT_GRIP_RATE[cat] ?? 11) * gripK, gripLatMax: (CAT_GRIP_MAX[cat] ?? 0.97) * gripK * G,
    frontDriveFraction: drive === 'FWD' ? 1 : drive === 'RWD' ? 0 : 0.5, frontBrakeFraction: 0.65,
    dragCoefficient: 0.33, frontalAreaM2: +(0.82 * def.W * def.H).toFixed(2), rollingResistanceCoefficient: 0.012,
    drift: 0.34, source: { core: 'fallback(specs.js 문자열)', lateral: '차종 분류 튜닝값', trim: '' }, r7: false,
  };
}

export const PHYSICS_TABLE = {};
export const MISSING_SPECS = []; // R7 프로필이 없어 fallback을 쓴 차량 (정상 0건)
export const R7_MATCH = { matched: 0, total: CARS.length, fallback: [], withTarget: 0 };

for (const def of CARS) {
  const spec = SPECS[def.id] || null;
  const r7 = getVehiclePhysics(def.id);
  const ph = r7 ? buildFromR7(def, spec, r7) : buildFallback(def, spec);
  PHYSICS_TABLE[def.id] = ph;
  if (r7) { R7_MATCH.matched++; if (ph.t100Target !== null || ph.t50Target !== null) R7_MATCH.withTarget++; }
  else {
    R7_MATCH.fallback.push(def.id);
    MISSING_SPECS.push({ id: def.id, name: def.name, missing: ['physics-specs.js 프로필 없음 → fallback 사용'], physics: { vmaxKmh: ph.vmaxKmh, t100: ph.t100, massKg: ph.massKg } });
  }
}

export function getPhysics(id) { return PHYSICS_TABLE[id] || null; }

export function formatSpecLine(id) {
  const p = PHYSICS_TABLE[id]; const spec = SPECS[id] || {};
  if (!p) return '';
  const accel = p.t100Target !== null ? `0-100 ${p.t100Target}초` : (p.t50Target !== null ? `0-50 ${p.t50Target}초` : `0-100 ${p.t100}초(추정)`);
  return `${spec.power || p.powerText} · ${spec.drive || p.driveText} · ${spec.gear || p.gearText} · 최고 ${p.vmaxKmh} km/h · ${accel} · ${p.massKg} kg · 회전반경 ${p.minTurningRadiusM} m`;
}

export function specCard(id) {
  const def = VEHICLE_MAP[id]; const spec = SPECS[id] || {}; const p = PHYSICS_TABLE[id];
  const profile = getVehiclePhysicsProfile(id);
  if (!def || !p) return null;
  const evStatus = (k) => profile ? (profile.evidence[k]?.status || null) : null;
  return {
    id, name: def.name, en: def.en, cat: def.cat, era: def.era, color: def.color,
    kind: spec.kind || def.era, seats: spec.seats || '-', engine: spec.engine || '-', power: spec.power || p.powerText,
    drive: spec.drive || p.driveText, gear: spec.gear || p.gearText, note: spec.note || '',
    vmaxKmh: p.vmaxKmh, t100: p.t100Target !== null ? p.t100Target : (p.t50Target !== null ? null : p.t100),
    t100Target: p.t100Target, t50Target: p.t50Target, t100Calc: p.t100,
    massKg: p.massKg, brake: p.brakeMs2, brakeForceN: p.brakeForceN, brakeDist: p.brakeDistM, brakeRefKph: p.brakeRefKph,
    steering: +(p.maxSteer * 57.3).toFixed(1), minTurningRadiusM: p.minTurningRadiusM, wheelbaseM: p.wheelbase,
    powerKw: p.powerKw, forwardGears: p.gears, dragCd: p.dragCoefficient, frontalArea: p.frontalAreaM2,
    crr: p.rollingResistanceCoefficient, frontDriveFraction: p.frontDriveFraction, frontBrakeFraction: p.frontBrakeFraction,
    trim: profile?.trim || '', sources: profile?.sources?.length || 0, evidenceStatus: evStatus('massKg'),
    r7: p.r7, powerMissing: !p.r7,
  };
}

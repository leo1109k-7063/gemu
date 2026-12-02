/* =========================================================
   landing/layout.js — 활주로 로컬 좌표 ↔ 공항 월드 좌표, 게이트/유도로 경로
   공항 데이터: x=동, z=북 (m). 활주로 끝 heading은 진방위.
   ========================================================= */
const D = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function makeFrame(runwayEnd) {
  const h = runwayEnd.heading * D;
  const dir = { x: Math.sin(h), z: Math.cos(h) };
  const right = { x: Math.cos(h), z: -Math.sin(h) };
  const center = runwayEnd.center;
  const threshold = {
    x: center[0] - dir.x * (runwayEnd.length / 2),
    z: center[1] - dir.z * (runwayEnd.length / 2)
  };
  return {
    runwayEnd, dir, right, threshold,
    toWorld(x, z) {
      return {
        x: threshold.x + dir.x * z + right.x * x,
        z: threshold.z + dir.z * z + right.z * x
      };
    },
    toLocal(wx, wz) {
      const dx = wx - threshold.x, dz = wz - threshold.z;
      return { x: dx * right.x + dz * right.z, z: dx * dir.x + dz * dir.z };
    }
  };
}

export function terminalNormal(t) {
  const a = t.angle * D;
  // 긴 축(angle)에 수직인 방향
  return { x: Math.cos(a), z: -Math.sin(a) };
}

/** 활주로에 가장 가까운 여객터미널의 탑승구 지점 */
export function pickGate(airport, runwayEnd) {
  if (!airport.terminals?.length) return null;
  const rc = { x: runwayEnd.center[0], z: runwayEnd.center[1] };
  let best = null, bestD = Infinity;
  const list = airport.terminals.filter(t => !/화물|cargo|Cargo|貨物/.test(t.name));
  for (const t of (list.length ? list : airport.terminals)) {
    const d = Math.hypot(t.x - rc.x, t.z - rc.z);
    const size = Math.max(t.length, t.depth);
    const score = d - Math.min(size, 900) * 0.35;
    if (score < bestD) { bestD = score; best = t; }
  }
  const n = terminalNormal(best);
  const toRun = { x: rc.x - best.x, z: rc.z - best.z };
  const sign = (n.x * toRun.x + n.z * toRun.z) >= 0 ? 1 : -1;
  const offset = Math.min(best.depth, 260) / 2 + 55;
  const gate = {
    terminal: best.name,
    x: best.x + n.x * sign * offset,
    z: best.z + n.z * sign * offset,
    number: 10 + Math.abs(Math.round(best.length / 97)) % 30,
    terminalData: best
  };
  gate.name = `${best.name} 게이트 ${gate.number}`;
  return gate;
}

/** 공항별 유도로 이름·분기점 계획 — 월드 표지판과 토잉 경로가 같은 값을 씁니다. */
export function taxiwayPlan(runwayEnd, airport) {
  const tw = airport?.taxiways || {};
  const letters = Array.isArray(tw.connectors) && tw.connectors.length ? tw.connectors : ['C', 'D', 'E'];
  const connectors = [];
  let i = 0;
  for (let z = 210; z < runwayEnd.length - 60; z += 460) {
    connectors.push({ letter: letters[i++ % letters.length], index: connectors.length, z });
  }
  return {
    right: tw.right || 'A', left: tw.left || 'B', apron: tw.apron || 'G',
    connectors, names: connectors.map(c => c.letter)
  };
}

export function taxiwayLetter(plan, side) { return side > 0 ? plan.right : plan.left; }

/** 활주로를 빠져나갈 연결로 — 착륙 후 정지점 뒤쪽 첫 분기점 */
export function exitConnector(plan, stopZ, runwayLength) {
  const limit = runwayLength - 70;
  return plan.connectors.find(c => c.z >= stopZ + 140 && c.z <= limit)
    || plan.connectors[plan.connectors.length - 1]
    || { letter: 'C', z: clamp(stopZ + 180, 240, limit) };
}

/** 착륙 후 게이트까지 유도로·주기장 유도선을 따르는 경로 (활주로 로컬 좌표) */
export function buildTaxiPath(frame, state, gate, airport) {
  const gl = gate ? frame.toLocal(gate.x, gate.z) : { x: 60, z: 1100 };
  const side = gl.x >= 0 ? 1 : -1;
  const half = frame.runwayEnd.width / 2;
  const offset = half + 48;
  const stopZ = state.stoppedAt?.z ?? state.z ?? 500;
  const plan = taxiwayPlan(frame.runwayEnd, airport);
  // 실제로 그려진 연결로 중 정지점 뒤 첫 분기점에서 빠져나갑니다 (표지판과 일치).
  const exit = exitConnector(plan, stopZ, frame.runwayEnd.length);
  const exitZ = exit.z;
  const gz = clamp(gl.z, 120, frame.runwayEnd.length + 900);
  const parallel = taxiwayLetter(plan, side);
  const path = [];
  path.push({ x: state.x, z: stopZ });
  path.push({ x: side * offset, z: exitZ });
  if (Math.abs(gz - exitZ) > 25) path.push({ x: side * offset, z: gz });
  // 마지막 진입은 게이트 정면으로 긴 직선 (게이트 정렬 연출)
  const lead = Math.max(50, Math.min(160, Math.abs(gl.x - side * offset) * 0.45));
  path.push({ x: gl.x - side * lead, z: gz });
  path.push({ x: gl.x, z: gz });
  return { path, gateLocal: gl, side, parallel, connector: exit.letter, plan };
}

/** 푸시백 후 이륙 활주로 시작점까지 (활주로 로컬) */
export function buildPushPath(frame, gate) {
  const gl = gate ? frame.toLocal(gate.x, gate.z) : { x: 60, z: 1100 };
  const side = Math.sign(gl.x) || 1;
  const offset = frame.runwayEnd.width / 2 + 48;
  const z = clamp(gl.z, 200, frame.runwayEnd.length - 100);
  return [
    { x: gl.x, z: gl.z },
    { x: side * offset, z: z },
    { x: side * offset, z: 130 },
    { x: 0, z: 90 }
  ];
}

/** 택시 안내 이름 — 공항 데이터의 유도로 문자와 일치합니다. */
export function taxiName(frame, gate, side, airport, connector) {
  const plan = taxiwayPlan(frame.runwayEnd, airport);
  const letter = taxiwayLetter(plan, side);
  const conn = connector || exitConnector(plan, 300, frame.runwayEnd.length).letter;
  return `유도로 ${letter} → 연결로 ${conn} → ${gate ? gate.terminal : '아프론'}`;
}

/** 월드 좌표를 장면 안에 배치할 때 쓰는 경계 */
export function sceneBounds(airport) {
  const xs = [], zs = [];
  for (const r of airport.runways) {
    xs.push(r.center[0] - r.length / 2, r.center[0] + r.length / 2);
    zs.push(r.center[1] - r.length / 2, r.center[1] + r.length / 2);
  }
  for (const t of airport.terminals || []) {
    xs.push(t.x - t.length, t.x + t.length);
    zs.push(t.z - t.length, t.z + t.length);
  }
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

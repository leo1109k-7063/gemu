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

/** 터미널 정면에서 바깥(활주로 쪽)을 향하는 단위 벡터 — 게이트 진입 정렬용 */
export function gateOutward(gate) {
  if (!gate) return { x: 1, z: 0 };
  if (gate.outward) return gate.outward;
  const t = gate.terminalData;
  if (!t) return { x: 1, z: 0 };
  const n = terminalNormal(t);
  const sign = (n.x * (gate.x - t.x) + n.z * (gate.z - t.z)) >= 0 ? 1 : -1;
  return { x: n.x * sign, z: n.z * sign };
}

/** 착륙 후 게이트까지 유도로·주기장 유도선을 따르는 경로 (활주로 로컬 좌표) */
export function buildTaxiPath(frame, state, gate, airport, obstacles = null, pad = 24) {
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
  // 마지막 진입은 터미널 정면(법선) 방향에서 곧장 — 건물 모서리를 스치지 않습니다.
  const ow = gateOutward(gate);
  const leadD = 150;
  const leadWorld = gate ? { x: gate.x + ow.x * leadD, z: gate.z + ow.z * leadD } : null;
  if (leadWorld) {
    const lp = frame.toLocal(leadWorld.x, leadWorld.z);
    if (Math.abs(lp.z - gz) > 25) path.push({ x: side * offset, z: clamp(lp.z, 120, frame.runwayEnd.length + 900) });
    path.push(lp);
  }
  path.push({ x: gl.x, z: gz });
  const routed = routeAroundBoxes(frame, path, obstacles?.boxes, { pad });
  return { path: routed, gateLocal: gl, side, parallel, connector: exit.letter, plan };
}

/** 푸시백 후 이륙 활주로 시작점까지 (활주로 로컬) */
export function buildPushPath(frame, gate, obstacles = null, pad = 24) {
  const gl = gate ? frame.toLocal(gate.x, gate.z) : { x: 60, z: 1100 };
  const side = Math.sign(gl.x) || 1;
  const offset = frame.runwayEnd.width / 2 + 48;
  const z = clamp(gl.z, 200, frame.runwayEnd.length - 100);
  const ow = gateOutward(gate);
  const lp = gate ? frame.toLocal(gate.x + ow.x * 150, gate.z + ow.z * 150) : null;
  const out = [{ x: gl.x, z: gl.z }];
  if (lp) out.push(lp);
  out.push({ x: side * offset, z: z }, { x: side * offset, z: 130 }, { x: 0, z: 90 });
  return routeAroundBoxes(frame, out, obstacles?.boxes, { pad });
}

/* ---------------- 건물을 피해 가는 유도로 경로 ---------------- */

/** 월드 상자를 활주로 로컬 좌표 상자로 */
function localBox(frame, b) {
  const c = frame.toLocal(b.x, b.z);
  return {
    x: c.x, z: c.z, w: b.w, d: b.d,
    angle: (b.angle || 0) - frame.runwayEnd.heading * D,
    y0: b.y0 ?? 0, y1: b.y1 ?? b.h ?? 0, id: b.id
  };
}

/** 상자 안(반폭)에 점이 있는지 */
function inBox(b, x, z, pad = 0) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const dx = x - b.x, dz = z - b.z;
  const u = dx * c - dz * s;
  const v = dx * s + dz * c;
  return Math.abs(u) <= b.w / 2 + pad && Math.abs(v) <= b.d / 2 + pad;
}

/** 선분이 상자(패딩 포함)를 지나가는지 — Liang-Barsky */
function segHitsBox(b, x1, z1, x2, z2, pad = 0) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const toLocal = (x, z) => {
    const dx = x - b.x, dz = z - b.z;
    return { u: dx * c - dz * s, v: dx * s + dz * c };
  };
  const a = toLocal(x1, z1), e = toLocal(x2, z2);
  const hw = b.w / 2 + pad, hd = b.d / 2 + pad;
  let t0 = 0, t1 = 1;
  const du = e.u - a.u, dv = e.v - a.v;
  const clip = (p, q) => {
    if (Math.abs(p) < 1e-9) return q >= 0;
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
    return true;
  };
  if (!clip(-du, a.u + hw)) return false;
  if (!clip(du, hw - a.u)) return false;
  if (!clip(-dv, a.v + hd)) return false;
  if (!clip(dv, hd - a.v)) return false;
  return t1 > t0 + 1e-6;
}

function boxCorners(b, pad) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2 + pad, hd = b.d / 2 + pad;
  const out = [];
  for (const [u, v] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) {
    out.push({ x: b.x + u * c + v * s, z: b.z - u * s + v * c });
  }
  return out;
}

function clearSeg(boxes, a, b, pad) {
  for (const box of boxes) if (segHitsBox(box, a.x, a.z, b.x, b.z, pad)) return false;
  return true;
}

/**
 * 지상 이동 경로를 건물(상자) 바깥으로 돌립니다. (활주로 로컬 좌표)
 * obstacles.js 의 건물 상자와 같은 데이터를 그대로 받습니다.
 */
export function routeAroundBoxes(frame, path, boxes, opts = {}) {
  if (!boxes || !boxes.length || !path || path.length < 2) return path;
  const pad = opts.pad ?? 24;                 // 기체 반폭 + 여유
  const ground = boxes
    .filter(b => (b.y0 ?? 0) < 4 && (b.y1 ?? b.h ?? 0) > 2)
    .map(b => localBox(frame, b));
  if (!ground.length) return path;

  const minX = Math.min(...path.map(p => p.x)) - 400, maxX = Math.max(...path.map(p => p.x)) + 400;
  const minZ = Math.min(...path.map(p => p.z)) - 400, maxZ = Math.max(...path.map(p => p.z)) + 400;
  const near = ground.filter(b => b.x + b.w > minX && b.x - b.w < maxX && b.z + b.d > minZ && b.z - b.d < maxZ);
  if (!near.length) return path;

  const out = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const from = out[out.length - 1];
    const to = path[i];
    if (clearSeg(near, from, to, pad)) { out.push(to); continue; }
    // 가시성 그래프: 시작·끝 + 막는 상자의 네 모서리
    const blocking = near.filter(b => segHitsBox(b, from.x, from.z, to.x, to.z, pad));
    const nodes = [from, to];
    for (const b of blocking) for (const c of boxCorners(b, pad + 1.5)) {
      if (near.some(o => inBox(o, c.x, c.z, pad - 2))) continue;
      nodes.push(c);
    }
    const N = nodes.length;
    const dist = new Array(N).fill(Infinity), prev = new Array(N).fill(-1), done = new Array(N).fill(false);
    dist[0] = 0;
    for (let k = 0; k < N; k++) {
      let u = -1, best = Infinity;
      for (let j = 0; j < N; j++) if (!done[j] && dist[j] < best) { best = dist[j]; u = j; }
      if (u < 0) break;
      if (u === 1) break;
      done[u] = true;
      for (let v = 0; v < N; v++) {
        if (done[v] || v === u) continue;
        if (!clearSeg(near, nodes[u], nodes[v], pad - 0.5)) continue;
        const d = dist[u] + Math.hypot(nodes[v].x - nodes[u].x, nodes[v].z - nodes[u].z);
        if (d < dist[v]) { dist[v] = d; prev[v] = u; }
      }
    }
    if (!isFinite(dist[1])) { out.push(to); continue; }  // 우회 불가 → 원래 직선
    const chain = [];
    for (let j = 1; j !== -1; j = prev[j]) chain.push(nodes[j]);
    chain.reverse();
    for (const p of chain) out.push({ x: p.x, z: p.z });
  }
  const clean = [];
  const seen = new Set();
  for (const p of out) {
    const k = `${Math.round(p.x)},${Math.round(p.z)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    clean.push(p);
  }
  return clean;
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

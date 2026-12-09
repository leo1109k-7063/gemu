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


export function terminalBasis(t) {
  const a = t.angle * D;
  return {
    along: { x: Math.sin(a), z: Math.cos(a) },
    normal: { x: Math.cos(a), z: -Math.sin(a) }
  };
}

export function gateMeta(gate, runwayRef = null) {
  if (!gate || !gate.terminalData) return null;
  const t = gate.terminalData;
  const basis = terminalBasis(t);
  const rc = runwayRef?.center
    ? { x: runwayRef.center[0], z: runwayRef.center[1] }
    : gate.runwayCenter || { x: gate.x + basis.normal.x * 300, z: gate.z + basis.normal.z * 300 };
  const towardRunway = { x: rc.x - t.x, z: rc.z - t.z };
  const airsideSign = (basis.normal.x * towardRunway.x + basis.normal.z * towardRunway.z) >= 0 ? 1 : -1;
  const outward = { x: basis.normal.x * airsideSign, z: basis.normal.z * airsideSign };
  const apronGap = Math.max(92, Math.min(170, (t.depth || 180) * 0.55 + 36));
  const spineGap = apronGap + Math.max(44, Math.min(86, (t.depth || 180) * 0.34));
  const lead = { x: gate.x + outward.x * apronGap, z: gate.z + outward.z * apronGap };
  const spine = { x: gate.x + outward.x * spineGap, z: gate.z + outward.z * spineGap };
  const landside = { x: -outward.x, z: -outward.z };
  return { terminal: t, basis, outward, landside, airsideSign, lead, spine, apronGap, spineGap };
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
  const base = terminalBasis(best);
  const toRun = { x: rc.x - best.x, z: rc.z - best.z };
  const sign = (base.normal.x * toRun.x + base.normal.z * toRun.z) >= 0 ? 1 : -1;
  const offset = Math.min(best.depth, 260) / 2 + 58;

  // 터미널 중심이 아니라 실제 게이트처럼 길이 방향 후보점 중 하나를 고릅니다.
  const proj = base.along.x * toRun.x + base.along.z * toRun.z;
  const halfL = Math.max(40, best.length / 2 - 72);
  const candidates = [];
  const pitch = Math.max(46, Math.min(78, Math.round(best.length / 7)));
  for (let u = -halfL; u <= halfL + 1e-6; u += pitch) candidates.push(u);
  if (!candidates.length) candidates.push(0);
  let bestU = candidates[0], bestUS = Infinity;
  for (const u of candidates) {
    const s = Math.abs(u - proj * 0.72) + Math.abs(u) * 0.06;
    if (s < bestUS) { bestUS = s; bestU = u; }
  }
  const standX = best.x + base.along.x * bestU + base.normal.x * sign * offset;
  const standZ = best.z + base.along.z * bestU + base.normal.z * sign * offset;
  const gateNoBase = 10 + Math.abs(Math.round(best.length / 92)) % 30;
  const gateIndex = Math.max(0, Math.round((bestU + halfL) / Math.max(1, pitch)));
  const gate = {
    terminal: best.name,
    x: standX,
    z: standZ,
    number: gateNoBase + gateIndex * 2,
    terminalData: best,
    gateOffset: bestU,
    runwayCenter: rc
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
  const meta = gateMeta(gate, frame.runwayEnd);
  const side = gl.x >= 0 ? 1 : -1;
  const half = frame.runwayEnd.width / 2;
  const offset = half + 48;
  const stopZ = state.stoppedAt?.z ?? state.z ?? 500;
  const plan = taxiwayPlan(frame.runwayEnd, airport);
  const exit = exitConnector(plan, stopZ, frame.runwayEnd.length);
  const exitZ = exit.z;
  const gz = clamp(gl.z, 120, frame.runwayEnd.length + 900);
  const parallel = taxiwayLetter(plan, side);
  const path = [];
  path.push({ x: state.x, z: stopZ });
  path.push({ x: 0, z: exitZ });
  path.push({ x: side * offset, z: exitZ });

  if (meta) {
    const spine = frame.toLocal(meta.spine.x, meta.spine.z);
    const lead = frame.toLocal(meta.lead.x, meta.lead.z);
    const taxiZ = clamp(spine.z, 120, frame.runwayEnd.length + 900);
    if (Math.abs(taxiZ - exitZ) > 22) path.push({ x: side * offset, z: taxiZ });
    path.push({ x: spine.x, z: taxiZ });
    if (Math.abs(spine.z - taxiZ) > 18) path.push(spine);
    if (Math.hypot(lead.x - spine.x, lead.z - spine.z) > 12) path.push(lead);
    path.push({ x: gl.x, z: gl.z });
  } else {
    if (Math.abs(gz - exitZ) > 25) path.push({ x: side * offset, z: gz });
    path.push({ x: gl.x, z: gl.z });
  }
  const routed = routeAroundBoxes(frame, path, obstacles?.boxes, { pad });
  return { path: routed, gateLocal: gl, side, parallel, connector: exit.letter, plan };
}


/** 푸시백 후 이륙 활주로 시작점까지 (활주로 로컬) */
export function buildPushPath(frame, gate, obstacles = null, pad = 24) {
  const gl = gate ? frame.toLocal(gate.x, gate.z) : { x: 60, z: 1100 };
  const meta = gateMeta(gate, frame.runwayEnd);
  const side = Math.sign(gl.x) || 1;
  const offset = frame.runwayEnd.width / 2 + 48;
  const out = [{ x: gl.x, z: gl.z }];

  if (meta) {
    const lead = frame.toLocal(meta.lead.x, meta.lead.z);
    const spine = frame.toLocal(meta.spine.x, meta.spine.z);
    const taxiZ = clamp(spine.z, 200, frame.runwayEnd.length - 100);
    if (Math.hypot(lead.x - gl.x, lead.z - gl.z) > 10) out.push(lead);
    if (Math.hypot(spine.x - lead.x, spine.z - lead.z) > 10) out.push(spine);
    out.push({ x: side * offset, z: taxiZ }, { x: side * offset, z: 130 }, { x: 0, z: 90 });
  } else {
    const z = clamp(gl.z, 200, frame.runwayEnd.length - 100);
    out.push({ x: side * offset, z: z }, { x: side * offset, z: 130 }, { x: 0, z: 90 });
  }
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

// 🌊 부산 도로망 — OSM 실측 27,099 도로 · 표면 타일 스트리밍 · 마킹/교량 청크 스트리밍 · 신호등 1,474개 · 가로등 인스턴싱 (busan8 최적화)
import * as T from '../landing/vendor/three.module.min.js';
import {
  roads as ROAD_DEFS, junctions, buildings, LANE_W, terrainHeight, roadTerrainHeight, isWater,
  DECK_Y, DECK_Y_LOWER, WATER_Y, WORLD_HALF, clamp, hash2,
} from './map.js?v=20261231busan8';
import { sampleRoadRibbon, makeFootprintTester, landmarkZones } from './layout.js?v=20261231busan8';
import { buildTraffic } from './vehicles.js?v=20261231busan8';
import {
  asphaltTextures, sidewalkTextures, arrowTexture, speedSignTexture, roadNumberTexture,
  trafficLightTexture,
} from '../seoul-realistic/textures.js?v=20261224npc1';
import { SURFACE_INDEX, loadSurfaceTile } from './realdata.js?v=20261231busan8';

const UP = [0, 1, 0];

class MeshBuilder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; this.v = 0; }
  quad(p0, p1, p2, p3, uvs) {
    const base = this.v;
    this.p.push(...p0, ...p1, ...p2, ...p3);
    for (let k = 0; k < 4; k++) this.n.push(...UP);
    if (uvs) this.uv.push(...uvs[0], ...uvs[1], ...uvs[2], ...uvs[3]);
    else this.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    this.v += 4;
  }
  quadN(p0, p1, p2, p3, normal, uvs) {
    const base = this.v;
    this.p.push(...p0, ...p1, ...p2, ...p3);
    for (let k = 0; k < 4; k++) this.n.push(...normal);
    if (uvs) this.uv.push(...uvs[0], ...uvs[1], ...uvs[2], ...uvs[3]);
    else this.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    this.v += 4;
  }
  box(cx, cy, cz, sx, sy, sz, rotY = 0) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const c = Math.cos(rotY), s = Math.sin(rotY);
    const pt = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];
    const P = [pt(-hx, -hy, -hz), pt(hx, -hy, -hz), pt(hx, hy, -hz), pt(-hx, hy, -hz),
      pt(-hx, -hy, hz), pt(hx, -hy, hz), pt(hx, hy, hz), pt(-hx, hy, hz)];
    const faces = [[0, 3, 2, 1, [0, 0, -1]], [4, 5, 6, 7, [0, 0, 1]], [0, 1, 5, 4, [0, -1, 0]],
      [3, 7, 6, 2, [0, 1, 0]], [1, 2, 6, 5, [1, 0, 0]], [0, 4, 7, 3, [-1, 0, 0]]];
    for (const [a, b, cc, d, nn] of faces) {
      const n = [nn[0] * c + nn[2] * s, nn[1], -nn[0] * s + nn[2] * c];
      this.quadN(P[a], P[b], P[cc], P[d], n);
    }
  }
  cylinder(x, y0, y1, z, r0, r1, seg = 8) {
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const nx = (c0 + c1) / 2, nz = (s0 + s1) / 2, nl = Math.hypot(nx, nz) || 1;
      const p0 = [x + c0 * r0, y0, z + s0 * r0], p1 = [x + c0 * r1, y1, z + s0 * r1];
      const p2 = [x + c1 * r1, y1, z + s1 * r1], p3 = [x + c1 * r0, y0, z + s1 * r0];
      this.quadN(p0, p1, p2, p3, [nx / nl, 0, nz / nl]);
    }
  }
  build(mat, name = '') {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    const m = new T.Mesh(g, mat);
    m.name = name;
    m.frustumCulled = false;
    return m;
  }
  get empty() { return this.v === 0; }
}

export function sampleAtDist(samples, d) {
  const n = samples.length;
  if (d <= 0) return { ...samples[0], dist: 0 };
  if (d >= samples[n - 1].dist) return { ...samples[n - 1], dist: samples[n - 1].dist };
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (samples[mid].dist <= d) lo = mid; else hi = mid; }
  const a = samples[lo], b = samples[lo + 1];
  const t = (d - a.dist) / Math.max(1e-6, b.dist - a.dist);
  const tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t;
  const l = Math.hypot(tx, tz) || 1;
  const ntx = tx / l, ntz = tz / l;
  return {
    x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t,
    tx: ntx, tz: ntz, nx: -ntz, nz: ntx, dist: d, ground: a.ground,
  };
}

const Y_OFF = .12, groundY = (x, z) => terrainHeight(x, z) + Y_OFF;
const separated = d => d.layer !== 0;
const CELL = 48;
function gridKey(x, z) { return Math.floor(x / CELL) + ',' + Math.floor(z / CELL); }
function put(grid, o, x0, z0, x1, z1) {
  for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
    const k = x + ',' + z; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(o);
  }
}
function projection(x, z, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz; if (l < .00001) return null;
  const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l, 0, 1), xx = a.x + dx * t, zz = a.z + dz * t;
  return { d: Math.hypot(x - xx, z - zz), x: xx, z: zz, y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t, dist: a.dist + (b.dist - a.dist) * t, tx: dx / Math.sqrt(l), tz: dz / Math.sqrt(l) };
}

export function buildRoads(scene, opts = {}) {
  const group = new T.Group(); group.name = 'busan-real-road-network'; scene.add(group);
  const low = !!opts.low;
  const { map: asphaltMap, rough: asphaltRough } = asphaltTextures();
  const { map: sidewalkMap } = sidewalkTextures();
  const mat = {
    asphalt: new T.MeshStandardMaterial({ map: asphaltMap, roughnessMap: asphaltRough, roughness: .95, color: 0xd3d4d3, side: T.DoubleSide }),
    sidewalk: new T.MeshStandardMaterial({ map: sidewalkMap, roughness: .95, color: 0xc1c2bf, side: T.DoubleSide }),
    white: new T.MeshBasicMaterial({ color: 0xf1f0e7, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    yellow: new T.MeshBasicMaterial({ color: 0xf5c630, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    concrete: new T.MeshStandardMaterial({ color: 0x8f928f, roughness: .93, side: T.DoubleSide }),
    steel: new T.MeshStandardMaterial({ color: 0x545a60, roughness: .55, metalness: .35, side: T.DoubleSide }),
    lamp: new T.MeshStandardMaterial({ color: 0xfff3ce, emissive: 0xffdfad, emissiveIntensity: .1 }),
    red: new T.MeshBasicMaterial({ map: trafficLightTexture('red'), toneMapped: false }),
    yellowSignal: new T.MeshBasicMaterial({ map: trafficLightTexture('yellow'), toneMapped: false }),
    green: new T.MeshBasicMaterial({ map: trafficLightTexture('green'), toneMapped: false }),
  };
  const infos = ROAD_DEFS.map(def => sampleRoadRibbon(def));
  // Elevation shared at exact OSM segment endpoints. Ground roads follow DEM; grade-separated
  // ways get a separate continuous deck profile, preserving OSM bridge/tunnel/layer distinctions.
  const coordKey = p => p.x.toFixed(2) + ',' + p.z.toFixed(2);
  const endGround = new Set(), endDeck = new Map();
  for (const i of infos) if (!separated(i.def)) { endGround.add(coordKey(i.samples[0])); endGround.add(coordKey(i.samples.at(-1))); }
  function nominal(i, p) {
    const d = i.def, th = terrainHeight(p.x, p.z);
    if (d.layer < 0) return th - 6.5 * Math.abs(d.layer);
    const named = /광안대교|광안대로|부산항대교|남항대교/.test(d.name);
    // Height of engineering structures is not included in ordinary OSM layer tags.
    return named ? Math.max(th + 2, /부산항대교/.test(d.name) ? 32 : /광안/.test(d.name) ? 22 + Math.max(0, d.layer - 1) * 8 : 18) : Math.max(th + 5.8 * d.layer, 3.5);
  }
  for (const i of infos) if (separated(i.def)) for (const p of [i.samples[0], i.samples.at(-1)]) {
    const k = coordKey(p) + '|' + i.def.layer, y = endGround.has(coordKey(p)) ? groundY(p.x, p.z) : nominal(i, p);
    if (!endDeck.has(k)) endDeck.set(k, y);
  }
  const groundGrid = new Map(), deckGrid = new Map(), fixtureGrid = new Map();
  for (const i of infos) {
    const d = i.def, s = i.samples;
    if (!separated(d)) { for (const p of s) { p.y = groundY(p.x, p.z); p.ground = true; } }
    else {
      const y0 = endDeck.get(coordKey(s[0]) + '|' + d.layer), y1 = endDeck.get(coordKey(s.at(-1)) + '|' + d.layer);
      for (const p of s) {
        const u = p.dist / Math.max(.01, i.length), base = y0 + (y1 - y0) * u, target = nominal(i, p);
        let lift = Math.min(1, p.dist / 35, (i.length - p.dist) / 35); lift = lift * lift * (3 - 2 * lift);
        p.y = base + (target - base) * lift; p.ground = false;
      }
    }
    i.cuts = d.cuts || []; i.signals = [];
    // OSM-style physical width can differ from number of lanes.
    i.width = d.width; i.hw = d.width / 2; i.sw = d.sidewalk || 0; i.medianW = 0;
    const grid = separated(d) ? deckGrid : groundGrid, pad = i.hw + i.sw + 5;
    for (let k = 1; k < s.length; k++) { const a = s[k - 1], b = s[k]; put(grid, { info: i, a, b }, Math.min(a.x, b.x) - pad, Math.min(a.z, b.z) - pad, Math.max(a.x, b.x) + pad, Math.max(a.z, b.z) + pad); }
  }
  function near(x, z, pad = 0, except = null, grid = groundGrid) {
    const hits = new Map();
    for (const q of grid.get(gridKey(x, z)) || []) {
      if (q.info === except) continue; const p = projection(x, z, q.a, q.b); if (!p || p.d > q.info.hw + pad || p.d >= (hits.get(q.info)?.d ?? Infinity)) continue;
      hits.set(q.info, { ...p, info: q.info });
    } return [...hits.values()];
  }
  const cut = (i, d, pad = 0) => i.cuts.some(([a, b]) => d >= a - pad && d <= b + pad);
  const phase = (a, t) => { const v = ((t + a.group.id * 5.13) % 70 + 70) % 70, q = (v - (a.axis ? 35 : 0) + 70) % 70; return q < 27 ? 'green' : q < 31 ? 'yellow' : 'red'; };
  const groups = junctions.map((j, id) => ({ ...j, id, active: j.signal, approaches: [] }));
  for (const i of infos) for (const r of i.def.signals || []) {
    const [d, dir, axis, id] = r, g = groups[id]; if (!g?.active) continue; const a = { group: g, dir, d, axis, info: i }; i.signals.push(a); g.approaches.push(a);
  }
  const junctionIndex = { groups, near, cut, phase };
  const occupiedBuilding = makeFootprintTester(buildings.map(b => ({ ...b, yaw: -b.yaw })));

  /* ================= 표면 타일 (SURFACE_TILES) — on-demand fetch + DEM 30m 삼각형 클리핑 ================= */
  function makeTileMesh(ox, oz, a, material, dy, exact) {
    if (!a || !a.length) return null;
    const pos = [], uv = [], idx = [], vm = new Map();
    const vertex = (x, z) => { const k = Math.round(x * 1000) + ',' + Math.round(z * 1000); let i = vm.get(k); if (i !== undefined) return i; i = pos.length / 3; vm.set(k, i); pos.push(x, groundY(x, z) + dy, z); uv.push(x / 8, z / 8); return i; };
    function fan(p) { if (p.length < 3) return; const v = p.map(q => vertex(q[0], q[1])); for (let i = 1; i + 1 < v.length; i++) idx.push(v[0], v[i], v[i + 1]); }
    function clip(poly, test) { const out = []; if (!poly.length) return out; let a = poly.at(-1), av = test(a); for (const b of poly) { const bv = test(b); if ((av >= -1e-7) !== (bv >= -1e-7)) { const f = av / (av - bv); out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } if (bv >= -1e-7) out.push(b); a = b; av = bv; } return out; }
    const H = 10500, S = 30;
    for (let k = 0; k < a.length; k += 6) {
      const p = [[ox + a[k] / 100, oz + a[k + 1] / 100], [ox + a[k + 2] / 100, oz + a[k + 3] / 100], [ox + a[k + 4] / 100, oz + a[k + 5] / 100]];
      if (!exact) { fan(p); continue; }
      const x0 = Math.floor((Math.min(...p.map(q => q[0])) + H) / S), x1 = Math.floor((Math.max(...p.map(q => q[0])) + H) / S);
      const z0 = Math.floor((Math.min(...p.map(q => q[1])) + H) / S), z1 = Math.floor((Math.max(...p.map(q => q[1])) + H) / S);
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const x = gx * S - H, z = gz * S - H;
        let q = clip(p, v => v[0] - x); q = clip(q, v => x + S - v[0]); q = clip(q, v => v[1] - z); q = clip(q, v => z + S - v[1]);
        if (q.length < 3) continue; fan(clip(q, v => x + z + S - v[0] - v[1])); fan(clip(q, v => v[0] + v[1] - x - z - S));
      }
    }
    if (!idx.length) return null;
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
    return new T.Mesh(geo, material);
  }
  const TILE_H = 300;
  const tileDist = (t, x, z) => { const dx = Math.max(0, Math.abs(t.x - x) - TILE_H), dz = Math.max(0, Math.abs(t.z - z) - TILE_H); return Math.hypot(dx, dz); };
  const tiles = SURFACE_INDEX.map(t => ({ data: t, x: t[0] + 300, z: t[1] + 300, g: null, exact: false, last: 0, pending: false, wantExact: false }));
  let frame = 0;
  function disposeTile(t) {
    if (t.g) { group.remove(t.g); t.g.traverse(m => m.geometry?.dispose()); t.g = null; }
    t.exact = false;
  }
  async function loadTile(t, exact) {
    if (t.pending) { if (exact) t.wantExact = true; return; }
    t.pending = true; t.wantExact = false;
    try {
      const { asphalt, sidewalk } = await loadSurfaceTile(t.data[0], t.data[1]);
      const wantExact = exact || t.wantExact;
      const g = new T.Group(); g.name = 'surface-tile-' + t.data[0] + ',' + t.data[1];
      for (const [data, m, y] of [[asphalt, mat.asphalt, 0], [sidewalk, mat.sidewalk, .035]]) { const mesh = makeTileMesh(t.data[0], t.data[1], data, m, y, wantExact); if (mesh) g.add(mesh); }
      if (t.g) { group.remove(t.g); t.g.traverse(m => m.geometry?.dispose()); }
      group.add(g); t.g = g; t.exact = wantExact; t.last = frame;
      surfaceTileStats.loaded++;
    } catch (e) { console.warn('[busan] surface tile', t.data[0], t.data[1], e); }
    finally { t.pending = false; }
  }
  const surfaceTileStats = { loaded: 0, disposed: 0 };
  // 렌더 프리셋 (가볍게/보통/높음) 연동 반경
  const cfg = { roadRadius: 1800, markingRadius: 900 };
  function streamTiles(x, z, y = 0, initial = false) {
    frame++;
    const radius = clamp(cfg.roadRadius + Math.max(0, y - terrainHeight(x, z)) * 2.4, 600, 10500), wanted = [];
    for (const t of tiles) {
      const d = tileDist(t, x, z), exact = d < radius + 400;
      if (t.g) { t.g.visible = d < radius + 600; if (t.g.visible) t.last = frame; }
      if (d < radius + 400 && (!t.g || (exact && !t.exact)) && !t.pending) wanted.push({ t, d, exact });
      if (t.g && frame - t.last > 6 && d > radius + 1200) { disposeTile(t); surfaceTileStats.disposed++; }
    }
    wanted.sort((a, b) => a.d - b.d);
    const qs = wanted.slice(0, initial ? 12 : low ? 1 : 3);
    const ps = [];
    for (const q of qs) ps.push(loadTile(q.t, q.exact));
    return ps;
  }

  /* ================= 마킹·교량 구조물 600m 청크 — 플레이어 반경만 생성/폐기 ================= */
  const MARK_CELL = 600;
  const chunkKey = (x, z) => Math.floor(x / MARK_CELL) + ',' + Math.floor(z / MARK_CELL);
  const markChunks = new Map(); // key -> { group, last }
  const markStats = { built: 0, disposed: 0 };
  const point = (p, o, dy) => { const x = p.x + p.nx * o, z = p.z + p.nz * o; return [x, (p.ground ? groundY(x, z) : p.y) + dy, z]; };
  function strip(B, a, b, o1, o2, dy) { B.quad(point(a, o1, dy), point(a, o2, dy), point(b, o2, dy), point(b, o1, dy), [[o1 / 6, a.dist / 6], [o2 / 6, a.dist / 6], [o2 / 6, b.dist / 6], [o1 / 6, b.dist / 6]]); }
  function wall(B, a, b, o, y0, y1) { B.quadN(point(a, o, y0), point(a, o, y1), point(b, o, y1), point(b, o, y0), [a.nx, 0, a.nz]); }
  const zones = landmarkZones();
  function zoneBlocked(x, z, m) { return zones.some(q => q.kind === 'box' ? Math.abs(x - q.x) < q.w / 2 + m && Math.abs(z - q.z) < q.d / 2 + m : Math.hypot(x - q.x, z - q.z) < q.r + m); }
  function fixtureClear(x, z, margin = 1, except = null) { return !near(x, z, .5, except).length && !occupiedBuilding(x, z, margin) && !zoneBlocked(x, z, margin) && !(fixtureGrid.get(gridKey(x, z)) || []).some(q => Math.hypot(q.x - x, q.z - z) < margin + q.r); }
  function addFixture(x, z, y, r) { const q = { x, z, y, r }; put(fixtureGrid, q, x - r - 3, z - r - 3, x + r + 3, z + r + 3); }

  // 신호등: 설치 위치·정지선·횡단보도 데이터만 부팅 시 계산, 그래픽은 인스턴싱/청크 스트리밍
  const signalMarksByChunk = new Map();
  const signalSpots = [];
  for (const info of infos) for (const a of info.signals) {
    const d = info.def; if (d.walkOnly || d.kind === 'alley') continue; const s = info.samples, p = sampleAtDist(s, a.d), hw = info.hw, dir = a.dir;
    let p0 = null, side = dir;
    for (const dd of [0, -dir * 2, -dir * 4, dir * 2, -dir * 7]) for (const off2 of [.45, 1.0, 1.6]) {
      if (p0) continue; const q = sampleAtDist(s, clamp(a.d + dd, 0, info.length)), off = side * (hw + off2), x = q.x + q.nx * off, z = q.z + q.nz * off;
      if (fixtureClear(x, z, .5, info) && !near(x, z, 0).length) p0 = { x, z, y: groundY(x, z), q };
    }
    if (!p0) { a.noHead = true; continue; }
    const { x, z, y, q } = p0; addFixture(x, z, y, .45);
    const reach = Math.min(hw + 1, 8), hx = x - q.nx * side * reach, hz = z - q.nz * side * reach, len = Math.hypot(hx - x, hz - z);
    signalSpots.push({ x, y, z, hx, hz, len, tx: q.tx, tz: q.tz, dir, approach: a });
    const key = chunkKey(p.x, p.z); let arr = signalMarksByChunk.get(key); if (!arr) signalMarksByChunk.set(key, arr = []); arr.push({ info, a });
  }
  for (const i of infos) i.signals = i.signals.filter(a => !a.noHead);

  // 가로등 위치 (전역 InstancedMesh 2드로우콜)
  const lampSpots = [];
  for (const info of infos) {
    const d = info.def; if (d.layer !== 0 || d.walkOnly || d.kind === 'alley' || d.width < 5.5) continue;
    for (let dist = 25; dist < info.length - 10; dist += 75) {
      if (cut(info, dist, 7) || info.sw < .8) continue; const p = sampleAtDist(info.samples, dist), off = info.hw + Math.min(info.sw - .15, .65), x = p.x + p.nx * off, z = p.z + p.nz * off;
      if (!fixtureClear(x, z, 1.2)) continue; addFixture(x, z, groundY(x, z), .5); lampSpots.push({ x, z, y: groundY(x, z), nx: p.nx, nz: p.nz });
    }
  }

  function buildMarkChunk(key) {
    const [cx, cz] = key.split(',').map(Number);
    const x0 = cx * MARK_CELL, x1 = x0 + MARK_CELL, z0 = cz * MARK_CELL, z1 = z0 + MARK_CELL;
    const c = { asphalt: new MeshBuilder(), sidewalk: new MeshBuilder(), white: new MeshBuilder(), yellow: new MeshBuilder(), concrete: new MeshBuilder(), steel: new MeshBuilder() };
    // 이 청크 영역의 후보 도로 수집 (48m 충돌 그리드 재사용)
    const cand = new Set();
    const gx0 = Math.floor((x0 - 1) / CELL), gx1 = Math.floor((x1 + 1) / CELL), gz0 = Math.floor((z0 - 1) / CELL), gz1 = Math.floor((z1 + 1) / CELL);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      for (const grid of [groundGrid, deckGrid]) { const arr = grid.get(gx + ',' + gz); if (arr) for (const q of arr) cand.add(q.info); }
    }
    for (const info of cand) {
      const d = info.def, s = info.samples, hw = info.hw, sw = info.sw;
      const isGrade = separated(d), paint = !d.walkOnly && d.kind !== 'alley' && (d.kind !== 'street' || d.width >= 5.5), laneW = d.laneW || 3.2;
      for (let k = 1; k < s.length; k++) {
        const a = s[k - 1], b = s[k], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
        if (mx < x0 || mx >= x1 || mz < z0 || mz >= z1) continue;
        const mid = (a.dist + b.dist) / 2;
        if (isGrade) {
          strip(c.asphalt, a, b, -hw, hw, 0); if (sw > 0) for (const side of [-1, 1]) strip(c.sidewalk, a, b, Math.min(side * hw, side * (hw + sw)), Math.max(side * hw, side * (hw + sw)), .12);
          if (d.layer > 0) for (const side of [-1, 1]) { wall(c.concrete, a, b, side * (hw + sw), -1.1, .65); strip(c.concrete, a, b, side * (hw + sw) - .12, side * (hw + sw) + .12, .65); }
          if (d.layer < 0) { for (const side of [-1, 1]) wall(c.concrete, a, b, side * (hw + sw), -.4, 5.1); strip(c.concrete, a, b, -hw - sw, hw + sw, 5.1); }
        }
        if (!paint || cut(info, mid, 1)) continue;
        if (!d.oneway && d.lanes > 1) strip(c.yellow, a, b, -.075, .075, .035);
        // On real one-way carriageways, center divider is white, not yellow.
        if (d.lanes > 1 && Math.floor(a.dist / 4) % 2 === 0) {
          if (d.oneway) { for (let l = 1; l < d.lanes; l++) { const o = -hw + l * laneW; strip(c.white, a, b, o - .07, o + .07, .035); } }
          else for (let l = 1; l < d.lanes / 2; l++) for (const side of [-1, 1]) { const o = side * l * laneW; strip(c.white, a, b, o - .07, o + .07, .035); }
        }
        if (d.kind === 'arterial' || d.kind === 'expressway' || d.kind === 'bridge') for (const side of [-1, 1]) { const o = side * (hw - .18); strip(c.white, a, b, o - .075, o + .075, .035); }
      }
      // 교량 교각 — 실제 교량 형상 따라, 아래 도로에는 넣지 않음
      if (d.layer > 0) for (let dist = 30; dist < info.length - 10; dist += 80) {
        const p = sampleAtDist(s, dist); if (p.x < x0 || p.x >= x1 || p.z < z0 || p.z >= z1) continue;
        if (p.y - terrainHeight(p.x, p.z) < 3.5 || near(p.x, p.z, 2).length || zoneBlocked(p.x, p.z, 2) || occupiedBuilding(p.x, p.z, 2)) continue;
        c.concrete.cylinder(p.x, terrainHeight(p.x, p.z) - .5, p.y - .8, p.z, .9, .75, 8);
      }
    }
    // 신호 정지선·횡단보도(흰 표시)
    for (const { info, a } of signalMarksByChunk.get(key) || []) {
      const d = info.def, s = info.samples, hw = info.hw, dir = a.dir;
      const pa = sampleAtDist(s, a.d - .22), pb = sampleAtDist(s, a.d + .22);
      const lo = d.oneway ? -hw + .15 : dir > 0 ? 0 : -hw + .15, hi = d.oneway ? hw - .15 : dir > 0 ? hw - .15 : 0;
      strip(c.white, pa, pb, lo, hi, .055);
      const cw = a.d + dir * 3; if (cw > 2 && cw < info.length - 2) {
        const ca = sampleAtDist(s, cw - 1.6), cb = sampleAtDist(s, cw + 1.6);
        for (let o = -hw + .35; o < hw - .35; o += 1.0) strip(c.white, ca, cb, o, Math.min(o + .48, hw - .3), .055);
      }
    }
    const g = new T.Group(); g.name = 'mark-chunk-' + key;
    for (const k of Object.keys(c)) if (!c[k].empty) g.add(c[k].build(mat[k], k));
    if (g.children.length) group.add(g); else { g.clear(); }
    return g;
  }
  function updateMarkingChunks(x, z) {
    const R = cfg.markingRadius;
    const cx0 = Math.floor((x - R) / MARK_CELL), cx1 = Math.floor((x + R) / MARK_CELL), cz0 = Math.floor((z - R) / MARK_CELL), cz1 = Math.floor((z + R) / MARK_CELL);
    const need = [];
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const key = cx + ',' + cz, kx = cx * MARK_CELL + 300, kz = cz * MARK_CELL + 300;
      const dist = Math.hypot(Math.max(0, Math.abs(kx - x) - 300), Math.max(0, Math.abs(kz - z) - 300));
      if (dist > R + 420) continue;
      const rec = markChunks.get(key);
      if (rec) rec.last = frame; else need.push({ key, dist });
    }
    need.sort((a, b) => a.dist - b.dist);
    for (const q of need.slice(0, 2)) {
      const g = buildMarkChunk(q.key);
      markChunks.set(q.key, { group: g, last: frame });
      markStats.built++;
    }
    // 반경 밖 청크 폐기 (지오메트리 dispose)
    for (const [key, rec] of markChunks) {
      if (frame - rec.last > 4) {
        group.remove(rec.group); rec.group.traverse(m => m.geometry?.dispose());
        markChunks.delete(key); markStats.disposed++;
      }
    }
  }

  // 가로등 (전역 InstancedMesh)
  const lampGeo = new T.CylinderGeometry(.095, .15, 7, 6); lampGeo.translate(0, 3.5, 0);
  const lampPole = new T.InstancedMesh(lampGeo, mat.steel, Math.max(1, lampSpots.length));
  const lampHead = new T.InstancedMesh(new T.BoxGeometry(.8, .22, .45), mat.lamp, Math.max(1, lampSpots.length));
  lampPole.count = lampHead.count = lampSpots.length;
  {
    const dm = new T.Object3D();
    lampSpots.forEach((q, i) => { dm.position.set(q.x, q.y, q.z); dm.updateMatrix(); lampPole.setMatrixAt(i, dm.matrix); dm.position.set(q.x - q.nx * .65, q.y + 6.9, q.z - q.nz * .65); dm.updateMatrix(); lampHead.setMatrixAt(i, dm.matrix); });
    lampPole.instanceMatrix.needsUpdate = true; lampHead.instanceMatrix.needsUpdate = true;
    group.add(lampPole, lampHead);
  }
  // 신호등 기둥·암 (InstancedMesh 2드로우콜) + 표시등 상태별 배치
  const nSig = signalSpots.length;
  if (nSig) {
    const poleG = new T.CylinderGeometry(.13, .10, 6.2, 8); poleG.translate(0, 3.1, 0);
    const poleI = new T.InstancedMesh(poleG, mat.steel, nSig);
    const armI = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat.steel, nSig);
    const dm = new T.Object3D();
    signalSpots.forEach((q, i) => {
      dm.position.set(q.x, q.y, q.z); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); poleI.setMatrixAt(i, dm.matrix);
      dm.position.set((q.x + q.hx) / 2, q.y + 6.05, (q.z + q.hz) / 2); dm.rotation.set(0, Math.atan2(q.hx - q.x, q.hz - q.z), 0); dm.scale.set(.14, .14, Math.max(.01, q.len)); dm.updateMatrix(); armI.setMatrixAt(i, dm.matrix);
    });
    poleI.instanceMatrix.needsUpdate = true; armI.instanceMatrix.needsUpdate = true;
    group.add(poleI, armI);
  }
  const states = ['red', 'yellow', 'green'], headGeo = new T.PlaneGeometry(1.45, .43), headBatches = {};
  for (const state of states) {
    const m = new T.InstancedMesh(headGeo, state === 'yellow' ? mat.yellowSignal : mat[state], Math.max(1, nSig));
    m.count = 0; m.frustumCulled = false; group.add(m); headBatches[state] = m;
  }
  // 표시등 매트릭스 미리 계산 (x,y,z,rotY)
  {
    const dm = new T.Object3D();
    for (const h of signalSpots) {
      dm.position.set(h.hx - h.tx * h.dir * .16, h.y + 5.96, h.hz - h.tz * h.dir * .16);
      dm.rotation.set(0, Math.atan2(-h.tx * h.dir, -h.tz * h.dir), 0); dm.updateMatrix();
      h.matrix = dm.matrix.clone();
    }
  }
  let lastPhaseSlot = -1;
  function updateHeads(clock) {
    const slot = Math.floor(clock * 8); if (slot === lastPhaseSlot) return; lastPhaseSlot = slot;
    const n = { red: 0, yellow: 0, green: 0 };
    for (const h of signalSpots) { const p = phase(h.approach, clock); headBatches[p].setMatrixAt(n[p]++, h.matrix); }
    for (const state of states) { const m = headBatches[state]; m.count = n[state]; m.instanceMatrix.needsUpdate = true; }
  }
  updateHeads(0);

  const traffic = buildTraffic(group, infos, { ...opts, signalPhase: phase, count: opts.vehicleCount });
  let clock = 0;
  // Actual terrain under bridge or tunnel must not teleport the player between levels.
  function bridgeHeightAt(x, z, refY) {
    const a = near(x, z, .4, null, deckGrid); if (!a.length) return null;
    if (refY === undefined || refY === null) return Math.max(...a.map(h => h.y));
    a.sort((h, k) => Math.abs(h.y - refY) - Math.abs(k.y - refY)); return Math.abs(a[0].y - refY) < 3.4 ? a[0].y : null;
  }
  let lastFocus = null, lastMarkAt = -10;
  function update(dt, focus) {
    clock += dt; updateHeads(clock);
    if (focus) {
      streamTiles(focus.x, focus.z, focus.y || 0);
      // 마킹 청크 갱신은 이동이 있거나 0.25초마다
      if (!lastFocus || Math.hypot(focus.x - lastFocus.x, focus.z - lastFocus.z) > 60 || clock - lastMarkAt > 0.25) { lastFocus = { x: focus.x, z: focus.z }; lastMarkAt = clock; updateMarkingChunks(focus.x, focus.z); }
    }
    traffic.update(dt, focus);
  }
  function setNight(k) { mat.lamp.emissiveIntensity = .1 + k * 2.8; traffic.setNight?.(k); }
  // 스폰(해운대)에서 초기 표면 타일 선로딩 시작
  const initialPromises = streamTiles(1760 * 3.04, -927 * 2.773, 0, true);
  const ready = Promise.all(initialPromises).then(() => { updateMarkingChunks(1760 * 3.04, -927 * 2.773); });
  return {
    group, roadInfos: infos, bridgeInfos: infos.filter(i => separated(i.def)), junctionIndex, signalHeads: signalSpots, traffic, bridgeHeightAt, update, setNight,
    lampCount: lampSpots.length, signCount: signalSpots.length, fixtureBlocked: (x, z, pad = 1) => (fixtureGrid.get(gridKey(x, z)) || []).some(q => Math.hypot(x - q.x, z - q.z) < pad + q.r),
    isCarriageway: (x, z, pad = 0) => near(x, z, pad).some(h => !h.info.def.walkOnly),
    surfaceHeight: (x, z) => near(x, z, 0).length ? groundY(x, z) : null,
    streamTiles, tiles, ready,
    setRenderConfig(c) { if (c.roadRadius) cfg.roadRadius = c.roadRadius; if (c.markingRadius) cfg.markingRadius = c.markingRadius; },
    getRenderStats: () => ({ surfaceTilesLoaded: tiles.filter(t => t.g).length, surfaceTilesTotal: tiles.length, surfaceTileLoads: surfaceTileStats.loaded, surfaceTileDisposed: surfaceTileStats.disposed, markChunks: markChunks.size, markChunkBuilds: markStats.built, markChunkDisposed: markStats.disposed }),
  };
}

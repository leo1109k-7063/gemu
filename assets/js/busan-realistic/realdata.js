// 🗜️ 부산 실측 맵 컴팩트 바이너리 로더 (busan8 최적화)
// 원본 31.5MB JS(actual-roads 14.4MB · actual-surfaces 11.8MB · actual-buildings 3.3MB · terrain-data 2.0MB)를
// 좌표 양자화 바이너리 + 타일별 지연 로딩으로 변환한 데이터를 읽는다.
//  - 부팅 시: terrain(0.48MB gz) · roads(2.04MB gz) · buildings(0.52MB gz) · 표면 타일 인덱스(18KB)만 병렬 fetch
//  - 표면 타일(807개 · 총 8.8MB)은 플레이어 반경에 들어올 때 하나씩 on-demand fetch (buildRoads.streamTiles)
//  - DecompressionStream(gzip) 미지원 브라우저는 비압축 .bin 폴백
export const DATA_VER = '20261231busan8';
const BASE = new URL('../../data/busan/', import.meta.url);
const q = '?v=' + DATA_VER;

async function inflateIfGzip(ab) {
  const u8 = new Uint8Array(ab);
  if (u8.length > 1 && u8[0] === 0x1f && u8[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
    try {
      const stream = new Blob([ab]).stream().pipeThrough(new DecompressionStream('gzip'));
      return await new Response(stream).arrayBuffer();
    } catch { /* fall through to raw */ }
  }
  return ab;
}

async function fetchBoot(name) {
  // .bin.gz 먼저 시도 (GitHub Pages 정적 호스팅 호환) → 실패/미지원 시 .bin 폴백
  try {
    const r = await fetch(new URL(name + '.bin.gz' + q, BASE));
    if (r.ok) {
      const ab = await r.arrayBuffer();
      return await inflateIfGzip(ab);
    }
  } catch { /* ignore */ }
  const r2 = await fetch(new URL(name + '.bin' + q, BASE));
  if (!r2.ok) throw new Error('busan data ' + name + ' HTTP ' + r2.status);
  return await r2.arrayBuffer();
}

class Reader {
  constructor(ab) { this.ab = ab; this.dv = new DataView(ab); this.off = 0; this.td = new TextDecoder(); }
  u8() { const v = this.dv.getUint8(this.off); this.off += 1; return v; }
  i8() { const v = this.dv.getInt8(this.off); this.off += 1; return v; }
  u16() { const v = this.dv.getUint16(this.off, true); this.off += 2; return v; }
  u32() { const v = this.dv.getUint32(this.off, true); this.off += 4; return v; }
  f32() { const v = this.dv.getFloat32(this.off, true); this.off += 4; return v; }
  str() { const n = this.u16(); const s = this.td.decode(new Uint8Array(this.ab, this.off, n)); this.off += n; return s; }
  magic(m) { const s = this.td.decode(new Uint8Array(this.ab, this.off, 4)); this.off += 4; if (s !== m) throw new Error('busan data magic ' + s + ' != ' + m); }
  align(n) { const r = this.off % n; if (r) this.off += n - r; }
}

function parseTerrain(ab) {
  const r = new Reader(ab); r.magic('BTR1');
  const n = r.u32(); const half = r.f32(), step = r.f32(), scale = r.f32(); r.u32();
  r.align(4);
  const height = new Int16Array(ab, r.off, n * n); r.off += n * n * 2;
  const water = new Uint8Array(ab, r.off, n * n);
  return { n, half, step, scale, height, water };
}

function parseRoads(ab) {
  const r = new Reader(ab); r.magic('BRD1');
  const roadCount = r.u32(), junctionCount = r.u32(), nameCount = r.u32(), pointCount = r.u32(), cutCount = r.u32(), signalCount = r.u32();
  const readTable = () => { const n = r.u16(); const a = new Array(n); for (let i = 0; i < n; i++) a[i] = r.str(); return a; };
  const kinds = readTable(), highways = readTable(), surfaces = readTable();
  r.u32(); // names table count (already read in header)
  const names = new Array(nameCount); for (let i = 0; i < nameCount; i++) names[i] = r.str();
  const ptOff = r.off; r.off += pointCount * 2 * 4;
  const cutOff = r.off; r.off += cutCount * 2 * 4;
  const sigOff = r.off; r.off += signalCount * 8;
  const jOff = r.off; r.off += junctionCount * 10;
  const recOff = r.off;
  return { ab, roadCount, junctionCount, pointCount, cutCount, signalCount, kinds, highways, surfaces, names, ptOff, cutOff, sigOff, jOff, recOff };
}

function materializeRoads(d) {
  const { ab, roadCount, junctionCount, names, kinds, highways, surfaces, ptOff, cutOff, sigOff, jOff, recOff } = d;
  const pv = new DataView(ab, ptOff);
  const cv = new DataView(ab, cutOff);
  const sv = new DataView(ab, sigOff);
  const jv = new DataView(ab, jOff);
  const rv = new DataView(ab, recOff);
  const f = (dv, o) => dv.getFloat32(o, true);
  const roads = new Array(roadCount);
  let o = 0;
  for (let i = 0; i < roadCount; i++) {
    const osmId = rv.getUint32(o, true); o += 4;
    const nameIdx = rv.getUint16(o, true); o += 2;
    const kindIdx = rv.getUint8(o); const highwayIdx = rv.getUint8(o + 1); const lanes = rv.getUint8(o + 2); const layer = rv.getInt8(o + 3);
    const speed = rv.getUint8(o + 4); const surfaceIdx = rv.getUint8(o + 5); const flags = rv.getUint8(o + 6); const sigCount = rv.getUint8(o + 7); o += 8;
    const laneW = rv.getUint16(o, true) / 100; const sidewalk = rv.getUint16(o + 2, true) / 100; const width = rv.getUint16(o + 4, true) / 100; o += 6;
    const p0 = rv.getUint32(o, true); const c0 = rv.getUint32(o + 4, true); o += 8;
    const pn = rv.getUint16(o, true); const cn = rv.getUint16(o + 2, true); o += 4;
    const s0 = rv.getUint32(o, true); const length = f(rv, o + 4); o += 8;
    const points = new Array(pn);
    for (let k = 0; k < pn; k++) { const b = (p0 + k) * 8; points[k] = [f(pv, b), f(pv, b + 4)]; }
    const cuts = new Array(cn);
    for (let k = 0; k < cn; k++) { const b = (c0 + k) * 8; cuts[k] = [f(cv, b), f(cv, b + 4)]; }
    const rec = {
      id: 'osm-' + osmId, osmId, name: names[nameIdx], kind: kinds[kindIdx], highway: highways[highwayIdx],
      lanes, laneW, sidewalk, width,
      median: !!(flags & 1), oneway: !!(flags & 2), walkOnly: !!(flags & 4), bridge: !!(flags & 8), tunnel: !!(flags & 16),
      layer, speed, points, length, surface: surfaces[surfaceIdx], cuts,
    };
    if (sigCount) {
      const sig = new Array(sigCount);
      for (let k = 0; k < sigCount; k++) { const b = (s0 + k) * 8; sig[k] = [f(sv, b), sv.getInt8(b + 4), sv.getUint8(b + 5), sv.getUint16(b + 6, true)]; }
      rec.signals = sig;
    }
    roads[i] = rec;
  }
  const junctions = new Array(junctionCount);
  for (let i = 0; i < junctionCount; i++) {
    const b = i * 10;
    const jf = jv.getUint8(b + 9);
    junctions[i] = { x: f(jv, b), z: f(jv, b + 4), layer: jv.getInt8(b + 8), signal: !!(jf & 1), official: !!(jf & 2) };
  }
  return { roads, junctions };
}

function parseBuildings(ab) {
  const r = new Reader(ab); r.magic('BBL1');
  const count = r.u32();
  const readTable = () => { const n = r.u16(); const a = new Array(n); for (let i = 0; i < n; i++) a[i] = r.str(); return a; };
  const fams = readTable(), zones = readTable();
  const bv = new DataView(ab, r.off);
  const out = new Array(count);
  let o = 0;
  const f = (off) => bv.getFloat32(off, true);
  for (let i = 0; i < count; i++) {
    out[i] = {
      x: f(o), z: f(o + 4), w: f(o + 8), d: f(o + 12), yaw: f(o + 16), h: f(o + 20),
      osmId: bv.getUint32(o + 24, true), family: fams[bv.getUint8(o + 28)], zone: zones[bv.getUint8(o + 29)], real: true,
    };
    o += 30;
  }
  return out;
}

// ---- 부팅 데이터 3종 + 표면 타일 인덱스 병렬 로드 (top-level await) ----
const [tAb, rAb, bAb, sIdxRes] = await Promise.all([
  fetchBoot('terrain'), fetchBoot('roads'), fetchBoot('buildings'),
  fetch(new URL('surfaces/index.json' + q, BASE)).then((r) => { if (!r.ok) throw new Error('surface index HTTP ' + r.status); return r.json(); }),
]);
export const TERRAIN = parseTerrain(tAb);
const _m = materializeRoads(parseRoads(rAb));
export const ROADS = _m.roads;
export const JUNCTIONS = _m.junctions;
export const BUILDINGS = parseBuildings(bAb);
export const SURFACE_INDEX = sIdxRes.tiles; // [[ox,oz,asphBytes,sideBytes], ...]
export const SURFACE_TILE_SIZE = 600;

// 표면 타일 1개를 on-demand fetch → Uint16Array 2개(아스팔트/보도 삼각형 좌표 cm)
export async function loadSurfaceTile(ox, oz) {
  const url = new URL('surfaces/s_' + ox + '_' + oz + '.bin' + q, BASE);
  const r = await fetch(url);
  if (!r.ok) throw new Error('surface tile ' + ox + ',' + oz + ' HTTP ' + r.status);
  const ab = await r.arrayBuffer();
  const dv = new DataView(ab);
  const aLen = dv.getUint32(0, true), sLen = dv.getUint32(4, true);
  const asphalt = new Uint16Array(ab, 8, aLen >> 1);
  const sidewalk = new Uint16Array(ab, 8 + aLen, sLen >> 1);
  return { asphalt, sidewalk };
}

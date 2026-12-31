// 🌊 부산 도로망 — OSM 실제 도로(CatmullRom 연속 리본) · 한국 노면 표시 · 광안대교(복층 현수교)·부산항대교(사장교)
import * as T from '../landing/vendor/three.module.min.js';
import {
  roads as ROAD_DEFS, LANE_W, terrainHeight, roadTerrainHeight, isWater,
  DECK_Y, DECK_Y_LOWER, WATER_Y, WORLD_HALF, clamp, hash2,
} from './map.js?v=20261231busan3';
import { sampleRoadRibbon, landmarkZones, obb, circleDepth } from './layout.js?v=20261231busan3';
import { buildTraffic } from './vehicles.js?v=20261231busan3';
import {
  asphaltTextures, sidewalkTextures, arrowTexture, speedSignTexture, roadNumberTexture,
  trafficLightTexture,
} from '../seoul-realistic/textures.js?v=20261224npc1';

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
  // 법선을 지정하는 임의 쿼드 (교량 벽면·아치 등)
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

// 도로 레이어 높이 간격 — 겹치는 리본끼리 z-fighting 방지용 단차(assignRoadLayers가 도로별 레이어 배정)
import { ASPHALT_TRIANGLES, SIDEWALK_TRIANGLES } from './topology-data.js?v=20261231busan3';
import { buildJunctionIndex } from './junctions.js?v=20261231busan3';
const ROAD_Y_BASE = 0.16;
const groundY=(x,z)=>Math.max(roadTerrainHeight(x,z),WATER_Y+0.25)+ROAD_Y_BASE;
const elevated=i=>i.def.kind==='bridge'||i.def.kind==='expressway';
// Union triangulation: one surface per level, not overlapping asphalt strips.
function unionMesh(builder, triangles, dy) {
  const vertices=new Map(),heightCache=new Map();
  const h=p=>{const k=p[0].toFixed(3)+','+p[1].toFixed(3);let y=heightCache.get(k);if(y===undefined){y=groundY(...p)+dy;heightCache.set(k,y);}return y;};
  const index=p=>{const key=p[0].toFixed(3)+','+p[1].toFixed(3);let i=vertices.get(key);if(i!==undefined)return i;
    i=builder.v++;vertices.set(key,i);builder.p.push(p[0],h(p),p[1]);builder.n.push(0,1,0);builder.uv.push(p[0]/8,p[1]/8);return i;};
  function emit(a,b,c,depth=0) {
    const p=[a,b,c], l=[Math.hypot(a[0]-b[0],a[1]-b[1]),Math.hypot(b[0]-c[0],b[1]-c[1]),Math.hypot(c[0]-a[0],c[1]-a[1])];
    const i=l.indexOf(Math.max(...l));const ys=p.map(h),limit=Math.max(...ys)-Math.min(...ys)>1?9:19;
    if(l[i]>limit&&depth<12){const u=p[i],v=p[(i+1)%3],w=p[(i+2)%3],m=[(u[0]+v[0])/2,(u[1]+v[1])/2];emit(u,m,w,depth+1);emit(m,v,w,depth+1);return;}
    const q=p.map(index);builder.i.push(...q);
  }
  for(const t of triangles) if(t.length===3)emit(...t);
}

function sampleRoad(def) {
  // 중심선 표본화(x,z,접선·법선·거리)는 layout.sampleRoadRibbon이 단일 원본 — 건물 배치 겹침 검사와 동일 곡선을 쓴다
  const rib = sampleRoadRibbon(def);
  const yOff = ROAD_Y_BASE;
  // 해안·하천 단차: 지면이 수면 아래로 내려가는 구간은 최소 수면+0.25m 둑길로 유지(노면이 물에 잠겨 사라지지 않게)
  const samples = rib.samples.map((p) => {
    const th = terrainHeight(p.x, p.z);
    const y = def.kind==='bridge'||def.kind==='expressway'?Math.max(th,WATER_Y+.25)+yOff:groundY(p.x,p.z);
    return { ...p, y, ground: def.kind!=='bridge' && def.kind!=='expressway' };
  });
  let dist = rib.length;
  // 교량: 양 끝 램프에서 deckY 까지 부드럽게 상승(상판 높이)
  if (def.kind === 'expressway') {
    // Compressed elevated expressway grade; ramps taper at ends.
    for(const p of samples){const t=Math.min(1,p.dist/55,(rib.length-p.dist)/55);p.y=groundY(p.x,p.z)+7.5*t*t*(3-2*t);}
  }
  if (def.kind === 'bridge') {
    const deckY = def.deckY ?? DECK_Y;
    const total = dist || 1;
    const t0 = 0.11, t1 = 0.89;
    for (const p of samples) {
      const t = p.dist / total;
      let lift = 0;
      if (t > t0 && t < t1) lift = 1;
      else if (t <= t0) lift = t / t0;
      else lift = (1 - t) / (1 - t1);
      lift = lift * lift * (3 - 2 * lift);
      const base = Math.max(terrainHeight(p.x, p.z), WATER_Y + 0.25);
      p.y = base + (Math.max(deckY, base + 0.5) - base) * lift + ROAD_Y_BASE;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < samples.length - 1; i++) {
        samples[i].y = (samples[i - 1].y + samples[i].y * 2 + samples[i + 1].y) / 4;
      }
    }
  }
  return { def, samples, length: dist, hw: rib.hw, width: rib.width, medianW: rib.medianW, sw: rib.sw };
}

/* ---------- 리본 빌더 ---------- */
function stripPoint(p,o,off){
 const x=p.x+p.nx*o,z=p.z+p.nz*o;
 return [x,(p.ground?groundY(x,z):p.y)+off,z];
}
function surfaceRibbon(builder, s, o1, o2, yOff, uvScale = 8, widthPxHint = 1) {
  const n = s.length;
  for (let i = 0; i < n - 1; i++) {
    const a = s[i], b = s[i + 1];
    const p0 = stripPoint(a,o1,yOff);
    const p1 = stripPoint(a,o2,yOff);
    const p2 = stripPoint(b,o2,yOff);
    const p3 = stripPoint(b,o1,yOff);
    const u0 = o1 / uvScale, u1 = o2 / uvScale, v0 = a.dist / uvScale, v1 = b.dist / uvScale;
    builder.quad(p0, p1, p2, p3, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  }
}

function lineRibbon(builder, s, oCenter, width, yOff) {
  const o1 = oCenter - width / 2, o2 = oCenter + width / 2;
  surfaceRibbon(builder, s, o1, o2, yOff, 8);
}

function dashedLine(builder, sInfo, oCenter, width, yOff, dash = 3.5, gap = 4.5) {
  const total = sInfo.length;
  const o1 = oCenter - width / 2, o2 = oCenter + width / 2;
  for (let d = 2; d < total - 2; d += dash + gap) {
    const dEnd = Math.min(total - 1, d + dash);
    const steps = Math.max(1, Math.ceil((dEnd - d) / 2.2));
    for (let k = 0; k < steps; k++) {
      const da = d + (dEnd - d) * (k / steps), db = d + (dEnd - d) * ((k + 1) / steps);
      const a = sampleAtDist(sInfo.samples, da), b = sampleAtDist(sInfo.samples, db);
      const p0 = stripPoint(a,o1,yOff);
      const p1 = stripPoint(a,o2,yOff);
      const p2 = stripPoint(b,o2,yOff);
      const p3 = stripPoint(b,o1,yOff);
      builder.quad(p0, p1, p2, p3);
    }
  }
}

// 수직 벽 리본(교량 측면 거더·파사드)
function wallRibbon(builder, s, o, yTopOff, yBotOff, flip = 1) {
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i], b = s[i + 1];
    const p0 = stripPoint(a,o,yBotOff);
    const p1 = stripPoint(a,o,yTopOff);
    const p2 = stripPoint(b,o,yTopOff);
    const p3 = stripPoint(b,o,yBotOff);
    builder.quadN(p0, p1, p2, p3, [a.nx * flip, 0, a.nz * flip]);
  }
}

/* ============================================================ */
export function buildRoads(scene, opts = {}) {
  const low = !!opts.low;
  const group = new T.Group();
  group.name = 'roads';
  scene.add(group);

  const { map: asphaltMap, rough: asphaltRough } = asphaltTextures();
  const { map: sidewalkMap } = sidewalkTextures();
  const fnDayCols = [0xdff2ff, 0xe6f6ff, 0xd4efff, 0xeaf8ff, 0xd9f3ff, 0xe2f5ff, 0xcdeaff, 0xe8f7ff].map((c) => new T.Color(c));
  const fnNightCols = [0xff4f8b, 0xff8a3d, 0xffd84a, 0x4fe08a, 0x35c8ff, 0x4b6bff, 0xa45cff, 0xff5fc8].map((c) => new T.Color(c));
  const mats = {
    asphalt: new T.MeshStandardMaterial({ map: asphaltMap, roughnessMap: asphaltRough, roughness: 0.95, metalness: 0.03, color: 0xd7dadc, side: T.DoubleSide }),
    sidewalk: new T.MeshStandardMaterial({ map: sidewalkMap, roughness: 0.95, color: 0xd0d2d0, side: T.DoubleSide }),
    curb: new T.MeshStandardMaterial({ color: 0xa9aaa6, roughness: 0.9, side: T.DoubleSide }),
    median: new T.MeshStandardMaterial({ color: 0x8e8f8b, roughness: 0.92, side: T.DoubleSide }),
    concrete: new T.MeshStandardMaterial({ color: 0x9b9b96, roughness: 0.9, side: T.DoubleSide }),
    concreteLight: new T.MeshStandardMaterial({ color: 0xc3c1b8, roughness: 0.88, side: T.DoubleSide }),
    steel: new T.MeshStandardMaterial({ color: 0x545a61, roughness: 0.5, metalness: 0.65, side: T.DoubleSide }),
    redSteel: new T.MeshStandardMaterial({ color: 0xc93a2e, roughness: 0.5, metalness: 0.45, side: T.DoubleSide }),
    archSteel: new T.MeshStandardMaterial({ color: 0x8f979e, roughness: 0.45, metalness: 0.7, side: T.DoubleSide }),
    white: new T.MeshLambertMaterial({ color: 0xf1f1e9, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    yellow: new T.MeshLambertMaterial({ color: 0xf3c520, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    blue: new T.MeshLambertMaterial({ color: 0x2d7fe3, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    lamp: new T.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xffd98a, emissiveIntensity: 0.15, roughness: 0.4 }),
    signalGreen: new T.MeshBasicMaterial({ map: trafficLightTexture('green'), side: T.DoubleSide, toneMapped: false }),
    signalRed: new T.MeshBasicMaterial({ map: trafficLightTexture('red'), side: T.DoubleSide, toneMapped: false }),
    fountain: new T.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false }),
    // 반포대교 무지개분수 — 낮엔 물보라, 밤엔 8색 무지개 조명
    fn: [0xdff2ff, 0xe6f6ff, 0xd4efff, 0xeaf8ff, 0xd9f3ff, 0xe2f5ff, 0xcdeaff, 0xe8f7ff].map((c) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false })),
    flame: new T.MeshStandardMaterial({ color: 0xffa640, emissive: 0xff7a1a, emissiveIntensity: 0.8, roughness: 0.4 }),
    beacon: new T.MeshStandardMaterial({ color: 0x3a0a08, emissive: 0xff2a20, emissiveIntensity: 0.3, roughness: 0.5 }),
  };

  const B = {
    asphalt: new MeshBuilder(), sidewalk: new MeshBuilder(), curb: new MeshBuilder(), median: new MeshBuilder(),
    concrete: new MeshBuilder(), concreteLight: new MeshBuilder(), steel: new MeshBuilder(), redSteel: new MeshBuilder(),
    archSteel: new MeshBuilder(), white: new MeshBuilder(), yellow: new MeshBuilder(), blue: new MeshBuilder(),
    signalGreen: new MeshBuilder(), signalRed: new MeshBuilder(), fountain: new MeshBuilder(), flame: new MeshBuilder(), beacon: new MeshBuilder(),
    fn: Array.from({ length: 8 }, () => new MeshBuilder()), lamp: new MeshBuilder(),
    signs: { 50: new MeshBuilder(), 60: new MeshBuilder(), 70: new MeshBuilder(), 80: new MeshBuilder() },
    numbers: { 50: new MeshBuilder(), 60: new MeshBuilder(), 70: new MeshBuilder(), 80: new MeshBuilder() },
    arrows: { straight: new MeshBuilder(), left: new MeshBuilder(), right: new MeshBuilder() },
  };

  const roadInfos = ROAD_DEFS.map(sampleRoad);
  const bridgeInfos = roadInfos.filter(elevated);
  const junctionIndex=buildJunctionIndex(roadInfos,sampleAtDist);
  const signalHeads=[],signalPoleSites=[];
  const solidFootprints=landmarkZones().filter(z=>z.solid&&!z.virtual);
  function facilityClear(x,z,margin=.8){
    for(const q of solidFootprints){
      if(q.kind==='circle'&&Math.hypot(x-q.x,z-q.z)<q.r+margin)return false;
      if(q.kind==='box'&&circleDepth(x,z,margin,obb(q.x,q.z,q.w,q.d,q.yaw))>0)return false;
    }return true;
  }
  const signalMaterials=Object.fromEntries(['red','yellow','green'].map(k=>[k,new T.MeshBasicMaterial({map:trafficLightTexture(k),side:T.FrontSide,toneMapped:false})]));
  const clear=(info,d,pad=0)=>elevated(info)||!junctionIndex.cut(info,d,pad);
  function clearRuns(info) {
    const out=[];let run=[];
    for(let k=0;k<info.samples.length;k++){
      const p=info.samples[k];
      if(clear(info,p.dist,1.1)){run.push(p);}else{if(run.length>1)out.push(run);run=[];}
    }if(run.length>1)out.push(run);return out;
  }
  unionMesh(B.asphalt, ASPHALT_TRIANGLES,0);
  unionMesh(B.sidewalk, SIDEWALK_TRIANGLES,.15);
  const lampSpots = [];
  const signPosts = [];

  for (const info of roadInfos) {
    const def=info.def;
    const s = info.samples, hw = info.hw, sw = info.sw, mw = info.medianW / 2;
    const yBase = 0;
    const laneW=def.laneW||LANE_W;
    const runs=clearRuns(info);

    // 1) 아스팔트 노면 리본
    if(elevated(info))surfaceRibbon(B.asphalt, s, -hw, hw, 0, 8);
    if(def.kind==='alley')continue;
    if(!elevated(info))for(let d=12;d<info.length-8;d+=24){
      const p=sampleAtDist(s,d);
      if(isWater(p.x,p.z)&&p.y>WATER_Y+2){
        B.concrete.cylinder(p.x,terrainHeight(p.x,p.z)-.4,p.y-.35,p.z,.65,.65,8);
      }
    }

    for(const rs of runs){
    // 2) 중앙분리대 또는 중앙 복선
    if (def.median) {
      // 볼록한 콘크리트 분리대
      surfaceRibbon(B.median, rs, -mw + 0.12, mw - 0.12, 0.24, 8);
      wallRibbon(B.curb, rs, -mw + 0.12, 0.24, 0, -1);
      wallRibbon(B.curb, rs, mw - 0.12, 0.24, 0, 1);
      lineRibbon(B.yellow, rs, -mw - 0.22, 0.15, 0.03);
      lineRibbon(B.yellow, rs, mw + 0.22, 0.15, 0.03);
    } else {
      // 노란 복선 중앙선
      if(def.lanes>2){lineRibbon(B.yellow, rs, -0.17, 0.14, 0.03);lineRibbon(B.yellow, rs, 0.17, 0.14, 0.03);}else lineRibbon(B.yellow,rs,0,.14,.03);
    }

    // 3) 차로 점선 · 파란 버스전용차로 · 가장자리 흰색 실선
    const halfLanes = def.lanes / 2;
    const innerEdge = def.median ? mw : 0;
    for (const side of [-1, 1]) {
      for (let k = 1; k < halfLanes; k++) {
        const off = side * (innerEdge + k * laneW);
        const isBusBoundary = def.busLane && k === halfLanes - 1; // 커브사이드(맨 오른쪽) 버스차로 경계
        if (isBusBoundary) lineRibbon(B.blue, rs, off, 0.30, 0.035);
        else dashedLine(B.white,{samples:rs.map(p=>({...p,dist:p.dist-rs[0].dist})),length:rs[rs.length-1].dist-rs[0].dist},off,.16,.03,3.5,4.5);
      }
      lineRibbon(B.white, rs, side * (hw - 0.26), 0.18, 0.03);
    }

    }
    // 4) 보도 · 연석 (고속도로는 좁은 방호벽만)
    if (sw > 0 && elevated(info)) {
      for (const side of [-1, 1]) {
        const oIn = side * hw, oCurb = side * (hw + 0.4), oOut = side * (hw + sw);
        surfaceRibbon(B.curb, s, Math.min(oIn, oCurb), Math.max(oIn, oCurb), 0.18, 8);
        wallRibbon(B.curb, s, oCurb, 0.18, 0, side > 0 ? 1 : -1);
        surfaceRibbon(B.sidewalk, s, Math.min(oCurb, oOut), Math.max(oCurb, oOut), 0.17, 4);
      }
    } else if (def.kind === 'expressway') {
      // 고속도로 가장자리 낮은 방호벽
      wallRibbon(B.concrete, s, hw + 0.15, 0.9, 0, 1);
      wallRibbon(B.concrete, s, -(hw + 0.15), 0.9, 0, -1);
      surfaceRibbon(B.concrete, s, hw, hw + 0.3, 0.9, 4);
      surfaceRibbon(B.concrete, s, -(hw + 0.3), -hw, 0.9, 4);
    }

    // 5) 가로등 배치 위치 (보도 또는 교량)
    const lampStep = low ? (def.kind === 'expressway' ? 66 : 76) : (def.kind === 'expressway' ? 52 : 58);
    for (let d = 14; d < info.length - 6; d += lampStep) {
      if(!clear(info,d,10))continue;
      const sd = sampleAtDist(s, d);
      const side = Math.round((d / lampStep) % 2) === 0 ? 1 : -1;
      const off = side * (hw + Math.max(1.5, Math.min(sw, 3.5)));
      if(!elevated(info)&&junctionIndex.near(sd.x+sd.nx*off,sd.z+sd.nz*off,.8,info).length)continue;
      if(!facilityClear(sd.x+sd.nx*off,sd.z+sd.nz*off))continue;
      if(lampSpots.some(p=>Math.hypot(p.x-sd.x-sd.nx*off,p.z-sd.z-sd.nz*off)<7&&Math.abs(p.y-sd.y)<3))continue;
      lampSpots.push({ x: sd.x + sd.nx * off, y: sd.y, z: sd.z + sd.nz * off, side, tx: sd.tx, tz: sd.tz, nx: sd.nx, nz: sd.nz, hw, sw });
    }

    // 6) 속도제한 표지 + 노면 숫자 (일반 도로)
    if (def.kind !== 'expressway' && def.lanes>=4) {
      const speed = [50, 60, 70, 80].reduce((a, b) => Math.abs(b - def.speed) < Math.abs(a - def.speed) ? b : a, 50);
      for (let d = 60; d < info.length - 30; d += 290) {
        if(!clear(info,d,10))continue;
        const sd = sampleAtDist(s, d);
        const side = Math.round(d / 290) % 2 === 0 ? 1 : -1;
        const off = side * (hw + Math.max(1.2, Math.min(sw, 4) - 0.8));
        const bx = sd.x + sd.nx * off, bz = sd.z + sd.nz * off;
        if(!elevated(info)&&junctionIndex.near(bx,bz,1,info).length)continue;
        if(!facilityClear(bx,bz))continue;
        if(signPosts.some(p=>Math.hypot(p.x-bx,p.z-bz)<6&&Math.abs(p.y-sd.y)<3))continue;
        signPosts.push({ x: bx, y: sd.y, z: bz, tx: sd.tx, tz: sd.tz, nx: sd.nx, nz: sd.nz, speed });
      }
      // 노면 숫자 표기
      for (let d = 100; d < info.length - 20; d += 260) {
        if(!clear(info,d,10))continue;
        const sd = sampleAtDist(s, d);
        const side = Math.round(d / 260) % 2 === 0 ? 1 : -1;
        const laneCenter = side * ((def.median?mw:0) + (def.lanes/2 - 1) * laneW + laneW / 2);
        addRoadDecal(B.numbers[speed], sd, laneCenter, 2.1, 4.6, sd.y + 0.06);
      }
    }

    // 7) 교량 구조물
    if (def.kind === 'bridge') buildBridgeExtras(def, info, B, mats, group);
    if(def.kind==='expressway'){
      wallRibbon(B.concrete,s,-hw,-.05,-.9,-1);wallRibbon(B.concrete,s,hw,-.05,-.9,1);
      for(let d=45;d<info.length-30;d+=65){const p=sampleAtDist(s,d);
        if(junctionIndex.near(p.x,p.z,2).length)continue;
        const base=terrainHeight(p.x,p.z);if(p.y-base>3)B.concrete.cylinder(p.x,base-.3,p.y-.9,p.z,.95,.8,8);
      }
    }
  }

  // ---------- 교차로: 횡단보도 · 정지선 · 화살표 · 신호등 ----------
  for(const info of roadInfos) {
    for(const a of info.signals||[]){
      const dir=a.dir, stop=a.d;
      const cross=stop+dir*3.5;
      // Mark only the actual approach, facing incoming traffic.
      crosswalkAt(B.white,info,cross,3.6);
      stopLineAt(B.white,info,stop,dir,info.medianW/2);
      const arrowD=stop-dir*9;
      if(arrowD>3&&arrowD<info.length-3&&clear(info,arrowD,2)){
        const sd=sampleAtDist(info.samples,arrowD),laneW=info.def.laneW||LANE_W;
        for(let l=0;l<info.def.lanes/2;l++)addRoadDecal(B.arrows.straight,sd,dir*(info.medianW/2+(l+.5)*laneW),1.8,4.8,sd.y+.065,dir);
      }
      // Opposite-side signal head where the receiving leg exists; near-side fallback for T-junctions.
      const far=a.farD;
      addTrafficLight(B,info,far>4&&far<info.length-4?far:stop-dir*1.5,dir,a);
    }
  }

  function crosswalkAt(builder, info, sc, len) {
    const s = info.samples, hw = info.hw;
    const a = sampleAtDist(s, sc - len / 2), b = sampleAtDist(s, sc + len / 2);
    const y = (a.y + b.y) / 2 + 0.045;
    const barW = 0.55, gap = 0.6, step = barW + gap;
    for (let o = -(hw - 0.9); o <= hw - 0.9; o += step) {
      const o1 = o - barW / 2, o2 = o + barW / 2;
      const p0 = stripPoint(a,o1,.045);
      const p1 = stripPoint(a,o2,.045);
      const p2 = stripPoint(b,o2,.045);
      const p3 = stripPoint(b,o1,.045);
      builder.quad(p0, p1, p2, p3);
    }
  }
  function stopLineAt(builder, info, d, dir, innerEdge) {
    const s = info.samples, hw = info.hw;
    const a = sampleAtDist(s, d - 0.25), b = sampleAtDist(s, d + 0.25);
    const side = dir === 1 ? 1 : -1;
    const o1 = side * innerEdge, o2 = side * (hw - 0.3);
    const lo = Math.min(o1, o2), hi = Math.max(o1, o2);
    const y = a.y + 0.034;
    builder.quad(
      stripPoint(a,lo,.047), stripPoint(a,hi,.047),
      stripPoint(b,hi,.047), stripPoint(b,lo,.047),
    );
  }
  function addTrafficLight(B, info, d, dir, approach) {
    if (d < 4 || d > info.length - 4) return;
    const sd = sampleAtDist(info.samples, d);
    const hw = info.hw, sw = Math.max(1.5, info.sw);
    const side = dir === 1 ? 1 : -1;
    const off = side * (hw + Math.min(sw, 3) - 0.4);
    let bx = sd.x + sd.nx * off, bz = sd.z + sd.nz * off, by = (elevated(info)?sd.y:groundY(sd.x+sd.nx*off,sd.z+sd.nz*off)) + 0.17;
    if(!facilityClear(bx,bz)||(!elevated(info)&&junctionIndex.near(bx,bz,.2,info).length)){
      const alternative=sampleAtDist(info.samples,clamp(d-dir*3,0,info.length));
      if(!facilityClear(alternative.x+alternative.nx*off,alternative.z+alternative.nz*off)||junctionIndex.near(alternative.x+alternative.nx*off,alternative.z+alternative.nz*off,.2,info).length){info.signals=info.signals.filter(a=>a!==approach);return;}
      bx=alternative.x+alternative.nx*off;bz=alternative.z+alternative.nz*off;by=groundY(bx,bz)+.17;
    }
    signalPoleSites.push({x:bx,z:bz,y:by});
    // 신호등 기둥 + 가로 암
    B.steel.cylinder(bx, by, by + 6.4, bz, 0.14, 0.11, 6);
    const armLen = Math.min(hw * 0.7, 9);
    const armEndX = bx - sd.nx * side * armLen, armEndZ = bz - sd.nz * side * armLen;
    addStrut(B.steel, [bx, by + 6.1, bz], [armEndX, by + 6.1, armEndZ], 0.09);
    // 신호등 헤드 사각 박스
    const hx = bx - sd.nx * side * (armLen * 0.82), hz = bz - sd.nz * side * (armLen * 0.82);
    B.steel.box(hx, by + 5.9, hz, 1.55, 0.55, 0.3, Math.atan2(sd.tx, sd.tz));
    // Korean horizontal R-Y-G head, only toward the entering approach.
    const mesh=new T.Mesh(new T.PlaneGeometry(1.4,.45),signalMaterials.red);
    mesh.position.set(hx-sd.tx*dir*.17,by+5.9,hz-sd.tz*dir*.17);
    mesh.rotation.y=Math.atan2(-sd.tx*dir,-sd.tz*dir);
    group.add(mesh);signalHeads.push({mesh,approach});

  }
  // 신호 헤드가 양축 모두 갖춰진 교차로만 유효 — 시설물 충돌로 한쪽 축 헤드가 빠진 그룹은
  // 교차로 전체 신호를 해제한다(한 축만 신호를 받고 반대 축은 무신호로 진입하는 모순 방지).
  {
    const axesByGroup = new Map();
    for (const h of signalHeads) {
      const g = h.approach.group;
      if (!axesByGroup.has(g)) axesByGroup.set(g, new Set());
      axesByGroup.get(g).add(h.approach.axis);
    }
    for (const g of junctionIndex.groups) {
      if (!g.active) continue;
      const axes = axesByGroup.get(g);
      if (axes && axes.size === 2) continue;
      for (let i = signalHeads.length - 1; i >= 0; i--) {
        const h = signalHeads[i];
        if (h.approach.group !== g) continue;
        group.remove(h.mesh);
        h.approach.info.signals = h.approach.info.signals.filter((x) => x !== h.approach);
        signalHeads.splice(i, 1);
      }
      g.active = false;
    }
  }

  // 노면 데칼(평면 쿼드에 UV 0..1)
  function addRoadDecal(builder, sd, off, w, len, y, dir = 1) {
    const cx = sd.x + sd.nx * off, cz = sd.z + sd.nz * off;
    const fx = sd.tx * dir, fz = sd.tz * dir;
    const lx = sd.nx * dir, lz = sd.nz * dir;
    const hw = w / 2, hl = len / 2;
    const p0 = [cx - lx * hw - fx * hl, y, cz - lz * hw - fz * hl];
    const p1 = [cx + lx * hw - fx * hl, y, cz + lz * hw - fz * hl];
    const p2 = [cx + lx * hw + fx * hl, y, cz + lz * hw + fz * hl];
    const p3 = [cx - lx * hw + fx * hl, y, cz - lz * hw + fz * hl];
    // 사선(斜) 방향에 관계없이 위에서 보면 반시계가 되도록
    if(sd.ground)for(const p of [p0,p1,p2,p3])p[1]=groundY(p[0],p[2])+.055;
    const crossY = (p1[0] - p0[0]) * (p2[2] - p0[2]) - (p1[2] - p0[2]) * (p2[0] - p0[0]);
    if (crossY >= 0) builder.quad(p0, p1, p2, p3, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    else builder.quad(p0, p3, p2, p1, [[0, 1], [0, 0], [1, 0], [1, 1]]);
  }

  // Prevent poles occupying the same sidewalk position.
  const collides=(a,b,d)=>Math.hypot(a.x-b.x,a.z-b.z)<d&&Math.abs(a.y-b.y)<3;
  for(let i=signPosts.length-1;i>=0;i--)if(signalPoleSites.some(p=>collides(p,signPosts[i],2)))signPosts.splice(i,1);
  for(let i=lampSpots.length-1;i>=0;i--)if(signalPoleSites.some(p=>collides(p,lampSpots[i],2.5))||signPosts.some(p=>collides(p,lampSpots[i],1.8)))lampSpots.splice(i,1);
  // ---------- 속도제한 표지판 (기둥 + 양면 원형 표지) ----------
  for (const p of signPosts) {
    B.steel.cylinder(p.x, p.y, p.y + 3.3, p.z, 0.07, 0.06, 5);
    const sb = B.signs[p.speed];
    const size = 1.25, yy = p.y + 3.3 + 0.55;
    for (const face of [1, -1]) {
      const fx = p.x + p.tx * 0.04 * face, fz = p.z + p.tz * 0.04 * face;
      const rx = p.nx * size / 2, rz = p.nz * size / 2;
      const p0 = [fx - rx, yy - size / 2, fz - rz], p1 = [fx + rx, yy - size / 2, fz + rz];
      const p2 = [fx + rx, yy + size / 2, fz + rz], p3 = [fx - rx, yy + size / 2, fz - rz];
      if (face === 1) sb.quadN(p0, p1, p2, p3, [p.tx, 0, p.tz], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      else sb.quadN(p1, p0, p3, p2, [-p.tx, 0, -p.tz], [[1, 0], [0, 0], [0, 1], [1, 1]]);
    }
  }

  // ---------- 가로등 (InstancedMesh: 기둥·암 / 발광 헤드) ----------
  const poleGeo = new T.CylinderGeometry(0.11, 0.16, 9.2, 6);
  poleGeo.translate(0, 4.6, 0);
  const armGeo = new T.BoxGeometry(0.12, 0.12, 2.6);
  armGeo.translate(0, 9.1, 1.15);
  const mergedPole = mergeGeoms([poleGeo, armGeo]);
  const poleMat = mats.steel;
  const lamps = new T.InstancedMesh(mergedPole, poleMat, lampSpots.length);
  const headGeo = new T.BoxGeometry(0.55, 0.18, 0.95);
  headGeo.translate(0, 8.95, 2.15);
  const heads = new T.InstancedMesh(headGeo, mats.lamp, lampSpots.length);
  const dummy = new T.Object3D();
  lampSpots.forEach((p, i) => {
    // arm 이 도로 쪽을 향하도록: side=+1이면 도로 중심은 -n 방향
    dummy.position.set(p.x, p.y, p.z);
    const yaw = Math.atan2(-p.nx * p.side, -p.nz * p.side);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lamps.setMatrixAt(i, dummy.matrix);
    heads.setMatrixAt(i, dummy.matrix);
  });
  lamps.frustumCulled = false; heads.frustumCulled = false;
  group.add(lamps, heads);

  // ---------- 메시 생성 ----------
  const add = (builder, mat, name) => { if (!builder.empty) group.add(builder.build(mat, name)); };
  add(B.asphalt, mats.asphalt, 'asphalt');
  add(B.sidewalk, mats.sidewalk, 'sidewalk');
  add(B.curb, mats.curb, 'curb');
  add(B.median, mats.median, 'median');
  add(B.concrete, mats.concrete, 'concrete');
  add(B.concreteLight, mats.concreteLight, 'concreteLight');
  add(B.steel, mats.steel, 'steel');
  add(B.redSteel, mats.redSteel, 'redSteel');
  add(B.archSteel, mats.archSteel, 'archSteel');
  add(B.white, mats.white, 'white');
  add(B.yellow, mats.yellow, 'yellow');
  add(B.blue, mats.blue, 'blue');
  add(B.signalGreen, mats.signalGreen, 'signalGreen');
  add(B.signalRed, mats.signalRed, 'signalRed');
  add(B.fountain, mats.fountain, 'fountain');
  for (let i = 0; i < 8; i++) add(B.fn[i], mats.fn[i], 'fountain-rainbow' + i);
  add(B.lamp, mats.lamp, 'bridgeLamps');
  add(B.flame, mats.flame, 'flame');
  add(B.beacon, mats.beacon, 'beacon');
  for (const lv of [50, 60, 70, 80]) {
    add(B.signs[lv], new T.MeshStandardMaterial({ map: speedSignTexture(lv), roughness: 0.6, metalness: 0.1, side: T.DoubleSide }), 'speedSign' + lv);
    const nm = new T.MeshBasicMaterial({ map: roadNumberTexture(lv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, toneMapped: false });
    add(B.numbers[lv], nm, 'roadNumber' + lv);
  }
  for (const t of ['straight', 'left', 'right']) {
    const am = new T.MeshBasicMaterial({ map: arrowTexture(t), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, toneMapped: false });
    add(B.arrows[t], am, 'arrow-' + t);
  }

  // ---------- 차량 트래픽 (간선도로 위 GTA식 흐름) ----------
  const traffic = buildTraffic(group, roadInfos, { low, mobile: !!opts.mobile, count: opts.vehicleCount, signalPhase:junctionIndex.phase });

  // ---------- 브리지 높이 조회 (복층 교량: 기준 높이 refY 에 가장 가까운 층 선택) ----------
  function bridgeHeightAt(x, z, refY) {
    const cands = [];
    for (const info of bridgeInfos) {
      const reach = info.hw + info.sw + 1.0;
      if (Math.abs(x) > WORLD_HALF || Math.abs(z) > WORLD_HALF) continue;
      const s = info.samples;
      let found = null, bd = reach * reach;
      for(let i=1;i<s.length;i++){
        const a=s[i-1],b=s[i],dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz;
        if(l<.001)continue;
        const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/l,0,1);
        const d2=(x-a.x-dx*t)**2+(z-a.z-dz*t)**2;
        if(d2<bd){bd=d2;found={y:a.y+(b.y-a.y)*t};}
      }
      if (found) cands.push(found.y);
    }
    if (!cands.length) return null;
    if (refY === undefined || refY === null) return Math.max(...cands);
    let best = null, bd = 1e9;
    for (const y of cands) { const d = Math.abs(y - refY); if (d < bd) { bd = d; best = y; } }
    // 기준 높이에서 7.5m 넘게 떨어진 층이면 교량 위가 아님(아래 통과/수영 등)
    if (bd > 3.0) return null;
    return best;
  }

  let signalClock=0;
  function update(dt, focusPos) {
    signalClock+=dt;
    for(const h of signalHeads)h.mesh.material=signalMaterials[junctionIndex.phase(h.approach,signalClock)];
    traffic.update(dt, focusPos);
  }
  function setNight(k) {
    // k: 0(낮) ~ 1(밤)
    const kk = Math.pow(Math.max(0, k), 1.8);
    mats.lamp.emissiveIntensity = 0.08 + kk * 3.0;
    mats.lamp.color.setHex(k > 0.3 ? 0xfff3cf : 0xfff6de);
    mats.fountain.opacity = 0.35 + kk * 0.35;
    mats.flame.emissiveIntensity = 0.2 + kk * 2.0;
    mats.beacon.emissiveIntensity = 0.4 + kk * 3.2;
    // 반포대교 무지개분수: 낮 = 흰 물보라 / 밤 = 무지개 조명
    mats.fn.forEach((m, i) => {
      m.color.copy(fnDayCols[i]).lerp(fnNightCols[i], kk);
      m.opacity = 0.52 + kk * 0.30;
    });
    if (traffic.setNight) traffic.setNight(k);
  }

  return {
    group, roadInfos, bridgeInfos, mats, lampCount: lampSpots.length, signCount: signPosts.length,
    traffic, bridgeHeightAt, update, setNight, junctionIndex, signalHeads,
    fixtureBlocked:(x,z,pad=1.2)=>[...lampSpots,...signPosts,...signalPoleSites].some(p=>Math.hypot(p.x-x,p.z-z)<pad),
    isCarriageway:(x,z,pad=0)=>junctionIndex.near(x,z,pad).length>0,
    surfaceHeight:(x,z)=>junctionIndex.near(x,z,0).length?groundY(x,z):null,
  };
}

/* ---------- 교량 부가 구조물 ---------- */
function buildBridgeExtras(def, info, B, mats, group) {
  const s = info.samples, hw = info.hw, sw = info.sw;
  const g0 = group;
  // 상판 거더(측면 페시아) + 하부
  for (const side of [-1, 1]) {
    wallRibbon(B.concrete, s, side * (hw + 0.42), 0.24, -1.7, side);
    wallRibbon(B.concrete, s, side * (hw + 0.42), -1.7, -1.25, 0);
  }
  // 하부 슬래브 (아래에서 볼 때)
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i], b = s[i + 1];
    const y0 = -1.25;
    const p0 = [a.x - a.nx * hw, a.y + y0, a.z - a.nz * hw];
    const p1 = [a.x + a.nx * hw, a.y + y0, a.z + a.nz * hw];
    const p2 = [b.x + b.nx * hw, b.y + y0, b.z + b.nz * hw];
    const p3 = [b.x - b.nx * hw, b.y + y0, b.z - b.nz * hw];
    B.concrete.quadN(p0, p1, p2, p3, [0, -1, 0]);
  }
  // 교각 (물속 구간) — 광안대교 하층은 상층 타입에서 함께 시공
  const pierStep = def.bridgeType === 'gwangan' || def.bridgeType === 'hangbu' ? 9 : 5;
  const pierDeck = def.deckY ?? DECK_Y;
  if (!(def.bridgeType === 'gwangan' && def.bridgeDeck === 'upper')) {
    for (let i = 4; i < s.length - 3; i += pierStep) {
      const p = s[i];
      if (!isWater(p.x, p.z)) continue;
      for (const side of [-1, 1]) {
        const px = p.x + p.nx * side * hw * 0.52, pz = p.z + p.nz * side * hw * 0.52;
        B.concrete.cylinder(px, WATER_Y - 4, p.y - 1.25, pz, 2.1, 1.7, 10);
      }
      const yaw = Math.atan2(p.nx, p.nz);
      B.concrete.box(p.x, p.y - 1.7, p.z, hw * 2.05, 1.15, 2.2, yaw);
    }
  }
  // 난간 (기둥 + 상단 레일)
  for (const side of [-1, 1]) {
    const off = side * (hw + Math.max(0.55, sw - 0.35));
    surfaceRibbon(B.steel, s, off - 0.13, off + 0.13, 1.05, 4);
    wallRibbon(B.steel, s, off, 1.12, 0.18, side);
    for (let i = 0; i < s.length; i += 2) {
      const p = s[i];
      B.steel.box(p.x + p.nx * off, p.y + 0.62, p.z + p.nz * off, 0.16, 1.0, 0.16, Math.atan2(p.tx, p.tz));
    }
  }
  // 교각/교명 표지석 대신 교량 양끝 표지 기둥
  // 교량 전용 가로등은 공통 가로등에 포함됨

  // ---- 교량별 특징 ----
  const span = s[s.length - 1].dist;
  if (def.bridgeType === 'banpo') {
    // 잠수교: 낮은 복층 하판 + 무지개분수
    const low = s.map((p) => ({ ...p, y: WATER_Y + 1.4 }));
    surfaceRibbon(B.asphalt, low, -7, 7, 0, 8);
    for (const side of [-1, 1]) {
      wallRibbon(B.concrete, low, side * 7.1, 0.15, -0.75, side);
      for (let i = 4; i < low.length; i += 10) {
        if (!isWater(low[i].x, low[i].z)) continue;
        B.concrete.cylinder(low[i].x + low[i].nx * side * 4, WATER_Y - 3, WATER_Y + 0.6, low[i].z + low[i].nz * side * 4, 0.8, 0.8, 6);
      }
    }
    lineRibbon(B.yellow, low, -0.3, 0.15, 0.03); lineRibbon(B.yellow, low, 0.3, 0.15, 0.03);
    lineRibbon(B.white, low, -6.4, 0.16, 0.03); lineRibbon(B.white, low, 6.4, 0.16, 0.03);
    // 무지개분수: 상부 반포대교 양옆 노즐에서 비스듬히 뻗어 한강으로 떨어지는 촘촘한 포물선 물줄기
    // (실제 반포대교 달빛무지개분수처럼 노즐을 촘촘히 배치 — 낮엔 흰 물보라, 밤엔 8색 무지개 조명)
    const jetStep = 2; // 표본 간격(~5m) × 2 ≈ 10m
    for (let i = 2; i < s.length - 2; i += jetStep) {
      const p = s[i];
      if (!isWater(p.x, p.z)) continue;
      for (const side of [-1, 1]) {
        const ex = p.x + p.nx * side * (hw + 0.55), ez = p.z + p.nz * side * (hw + 0.55), ey = p.y + 0.12;
        // 포물선 비행: y(t) = y0 + vy t − 4.9 t² , 수평거리 = vx t (물면 WATER_Y 에 착수)
        const Tf = 2.15 + ((i * 3) % 5) * 0.10;
        const vy = (WATER_Y - ey + 4.9 * Tf * Tf) / Tf;
        const reach = 16.5 + ((i * 7) % 9) * 1.0; // 16.5~24.5m
        const vx = reach / Tf;
        const N = 9;
        const builder = B.fn[(i + (side > 0 ? 3 : 0)) % 8];
        let prev = null;
        for (let k = 0; k <= N; k++) {
          const t = (k / N) * Tf;
          const cur = [ex + p.nx * side * vx * t, ey + vy * t - 4.9 * t * t, ez + p.nz * side * vx * t];
          if (prev) addStrut(builder, prev, cur, k <= 1 ? 0.13 : 0.085);
          prev = cur;
        }
        // 노즐 피팅 (교량 측면 페이시아 고정)
        B.concreteLight.box(ex - p.nx * side * 0.15, ey - 0.22, ez - p.nz * side * 0.15, 0.55, 0.42, 0.55, Math.atan2(p.nx, p.nz));
      }
    }
    // 반포대교 조명주 — 난간 안쪽 클래식 램프 포스트 (발광 헤드)
    for (const side of [-1, 1]) {
      const off = side * (hw + Math.max(0.55, sw - 0.35));
      for (let i = 4; i < s.length - 2; i += 8) {
        const p = s[i];
        if (!isWater(p.x, p.z)) continue;
        const lx = p.x + p.nx * off, lz = p.z + p.nz * off;
        B.steel.cylinder(lx, p.y, p.y + 4.3, lz, 0.06, 0.09, 6);
        B.steel.box(lx, p.y + 4.32, lz, 0.32, 0.08, 0.32, 0);
        B.lamp.box(lx, p.y + 4.10, lz, 0.24, 0.30, 0.24, 0);
      }
    }
  } else if (def.bridgeType === 'redarch' || def.bridgeType === 'arch') {
    // 아치교 (서강대교 붉은 아치 · 성수대교 아치)
    const b = def.bridgeType === 'redarch' ? B.redSteel : B.archSteel;
    const bmat = def.bridgeType === 'redarch' ? mats.redSteel : mats.archSteel;
    const rise = def.bridgeType === 'redarch' ? 34 : 22;
    for (const side of [-1, 1]) {
      const off = side * (hw + 1.1);
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const p = sampleAtDist(s, t * span);
        const arch = Math.sin(t * Math.PI);
        pts.push(new T.Vector3(p.x + p.nx * off, p.y + 0.5 + arch * rise, p.z + p.nz * off));
      }
      const curve = new T.CatmullRomCurve3(pts);
      const tube = new T.TubeGeometry(curve, 36, def.bridgeType === 'redarch' ? 1.5 : 1.1, 6, false);
      const mesh = new T.Mesh(tube, bmat);
      mesh.frustumCulled = false;
      group.add(mesh);
      // 늘어뜨린 케이블/행어
      for (let i = 2; i <= 22; i += 2) {
        const t = i / 24;
        const p = sampleAtDist(s, t * span);
        const arch = Math.sin(t * Math.PI);
        const top = [p.x + p.nx * off, p.y + 0.5 + arch * rise, p.z + p.nz * off];
        const bot = [p.x + p.nx * off, p.y + 1.1, p.z + p.nz * off];
        addStrut(b, top, bot, 0.14);
      }
      // 아치 사이 크로스 브레이싱
      if (side === 1) {
        for (let i = 3; i <= 21; i += 3) {
          const t = i / 24, p = sampleAtDist(s, t * span), arch = Math.sin(t * Math.PI);
          const y = p.y + 0.5 + arch * rise;
          addStrut(b, [p.x + p.nx * (hw + 1.1), y, p.z + p.nz * (hw + 1.1)], [p.x - p.nx * (hw + 1.1), y, p.z - p.nz * (hw + 1.1)], 0.22);
        }
      }
    }
  } else if (def.bridgeType === 'truss') {
    // 동호대교: 강철 트러스 아치 + 수직재
    const rise = 15;
    for (const side of [-1, 1]) {
      const off = side * (hw + 1.0);
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20, p = sampleAtDist(s, t * span), arch = Math.sin(t * Math.PI);
        pts.push(new T.Vector3(p.x + p.nx * off, p.y + 1.1 + arch * rise, p.z + p.nz * off));
      }
      const tube = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 30, 0.75, 5, false);
      const mesh = new T.Mesh(tube, mats.archSteel); mesh.frustumCulled = false; group.add(mesh);
      for (let i = 1; i < 20; i++) {
        const t = i / 20, p = sampleAtDist(s, t * span), arch = Math.sin(t * Math.PI);
        const top = [p.x + p.nx * off, p.y + 1.1 + arch * rise, p.z + p.nz * off];
        addStrut(B.archSteel, top, [p.x + p.nx * off, p.y + 1.15, p.z + p.nz * off], 0.09);
        if (i % 2 === 0) {
          const t2 = (i + 1) / 20, p2 = sampleAtDist(s, t2 * span), arch2 = Math.sin(t2 * Math.PI);
          addStrut(B.archSteel, top, [p2.x + p2.nx * off, p2.y + 1.1 + arch2 * rise, p2.z + p2.nz * off], 0.09);
        }
      }
    }
  } else if (def.bridgeType === 'cable') {
    // 올림픽대교: 사장교 + 성화탑 콘크리트 주탑 · 케이블
    const mid = sampleAtDist(s, span * 0.5);
    const yaw = Math.atan2(mid.nx, mid.nz);
    const towerH = 62;
    for (const side of [-1, 1]) {
      const px = mid.x + mid.nx * side * (hw + 3.2), pz = mid.z + mid.nz * side * (hw + 3.2);
      B.concrete.box(px, mid.y + towerH / 2 - 2, pz, 3.2, towerH, 3.6, yaw);
      // 성화 모양 정상부
      B.flame.cylinder(px, mid.y + towerH - 2, mid.y + towerH + 4, pz, 1.4, 0.2, 8);
    }
    // 상단 크로스 빔
    B.concrete.box(mid.x, mid.y + towerH - 8, mid.z, (hw + 3.2) * 2, 2.2, 2.4, yaw + Math.PI / 2);
    B.concrete.box(mid.x, mid.y + 8, mid.z, (hw + 3.2) * 2, 1.6, 2.0, yaw + Math.PI / 2);
    // 케이블 (주탑 양옆으로 부채꼴)
    for (const side of [-1, 1]) {
      const tx = mid.x + mid.nx * side * (hw + 3.2), tz = mid.z + mid.nz * side * (hw + 3.2);
      const ty = mid.y + towerH - 4;
      for (let k = 1; k <= 9; k++) {
        for (const dir of [-1, 1]) {
          const d = span * 0.5 + dir * k * 12;
          if (d < 4 || d > span - 4) continue;
          const p = sampleAtDist(s, d);
          const edge = d * 0 + (dir === 1 ? 1 : -1);
          // 케이블을 도로 양쪽 가장자리로 분산
          for (const laneSide of [-1, 1]) {
            const bx = p.x + p.nx * laneSide * (hw - 0.6), bz = p.z + p.nz * laneSide * (hw - 0.6);
            addStrut(B.archSteel, [tx, ty - k * 0.8, tz], [bx, p.y + 0.7, bz], 0.11);
          }
        }
      }
    }
  } else if (def.bridgeType === 'gwangan') {
    // ===== 광안대교: 복층 현수교 (주탑 2기 · 다이아몬드 케이블 · 2층 도로) =====
    const whiteMat = new T.MeshStandardMaterial({ color: 0xe9eef2, roughness: 0.42, metalness: 0.12 });
    const cables = new T.Group(); cables.name = 'gwangan-cables-' + def.id; group.add(cables);
    if (def.bridgeDeck !== 'lower') {
      const up = s;
      const midY = DECK_Y;
      const towerD = [0.30, 0.70];
      const towerH = 104;
      for (const tt of towerD) {
        const tp = sampleAtDist(up, span * tt);
        const yaw = Math.atan2(tp.nx, tp.nz);
        const topY = Math.max(midY, tp.y) + towerH;
        for (const side of [-1, 1]) {
          const px = tp.x + tp.nx * side * (hw + 2.6), pz = tp.z + tp.nz * side * (hw + 2.6);
          // 주탑 다리(약간 기울어 정상에서 좁아지는 형태)
          const legH = topY - (WATER_Y - 3);
          const leg = new T.Mesh(new T.BoxGeometry(3.4, legH, 4.6), whiteMat);
          leg.position.set(px, WATER_Y - 3 + legH / 2, pz);
          leg.rotation.order = 'YXZ'; leg.rotation.y = yaw; leg.rotation.x = 0;
          leg.frustumCulled = false;
          g0.add(leg);
          // 수면 위 주탑 방호대(원형 난간)
          const base = new T.Mesh(new T.CylinderGeometry(9.5, 10.5, 2.2, 18), mats.concreteLight);
          base.position.set(px, WATER_Y + 0.6, pz); g0.add(base);
        }
        // 가로보 (상단·중간)
        const beam1 = new T.Mesh(new T.BoxGeometry((hw + 2.6) * 2 + 3.4, 4.4, 4.2), whiteMat);
        beam1.position.set(tp.x, topY - 4.5, tp.z); beam1.rotation.y = yaw; g0.add(beam1);
        const beam2 = new T.Mesh(new T.BoxGeometry((hw + 2.6) * 2 + 2.8, 2.6, 3.2), whiteMat);
        beam2.position.set(tp.x, midY + 22, tp.z); beam2.rotation.y = yaw; g0.add(beam2);
        // 주탑 정상 앵커 블록 + 항공장애등
        B.beacon.box(tp.x, topY + 1.6, tp.z, 1.0, 1.0, 1.0, 0);
      }
      // 케이블: 주탑 정상 → 상판(양쪽 2줄), 메인 스팬은 포물선, 측경간은 직선 팬
      const anchorD = [0.03, 0.97];
      for (const side of [-1, 1]) {
        for (let k = 0; k <= 22; k++) {
          const t = k / 22;
          const d = span * (anchorD[0] + (anchorD[1] - anchorD[0]) * t);
          const p = sampleAtDist(up, d);
          // 이 지점을 덮는 주탑(가까운 쪽) 기준
          let bestT = towerD[0], bd = 1e9;
          for (const tt of towerD) { const dd = Math.abs(t - tt); if (dd < bd) { bd = dd; bestT = tt; } }
          const tp = sampleAtDist(up, span * bestT);
          const topY = Math.max(midY, tp.y) + towerH - 5;
          const isMain = (t > towerD[0] && t < towerD[1]);
          let cy = topY;
          if (isMain) {
            const u = (t - towerD[0]) / (towerD[1] - towerD[0]);
            const sag = 1 - Math.pow(2 * u - 1, 2);
            cy = (midY + 1.5) + (topY - (midY + 1.5)) * sag * 0.22 + (topY - (midY + 1.5)) * (0.0);
          }
          const tx = tp.x + tp.nx * side * (hw + 0.9), tz = tp.z + tp.nz * side * (hw + 0.9);
          const bx = p.x + p.nx * side * (hw + 0.9), bz = p.z + p.nz * side * (hw + 0.9);
          addStrutTo(cables, [tx, topY, tz], [bx, (isMain ? midY + 1.2 : p.y + 1.2), bz], 0.16, 0xdfe6ec);
          if (isMain && k % 2 === 0) addStrutTo(cables, [bx, (midY + 1.2), bz], [bx, p.y + 1.2 + 0.0, bz], 0.08, 0xdfe6ec);
        }
      }
      // 야간 경관조명 스트립(상판 양쪽 가장자리) — 낮엔 흰 띠, 밤엔 8색 조명
      for (let i = 0; i < up.length - 1; i++) {
        const a = up[i], b2 = up[i + 1];
        for (const side of [-1, 1]) {
          const o = side * (hw + 0.42);
          const builder = B.fn[(Math.floor(a.dist / 90) + (side > 0 ? 0 : 3)) % 8];
          const o1 = o - 0.24, o2 = o + 0.24;
          const p0 = [a.x + a.nx * o1, a.y + 1.2, a.z + a.nz * o1], p1 = [a.x + a.nx * o2, a.y + 1.2, a.z + a.nz * o2];
          const p2 = [b2.x + b2.nx * o2, b2.y + 1.2, b2.z + b2.nz * o2], p3 = [b2.x + b2.nx * o1, b2.y + 1.2, b2.z + b2.nz * o1];
          builder.quad(p0, p1, p2, p3);
        }
      }
      // 케이블 메시(연결선) 한 줄씩 추가 — 다이아몬드 패턴의 상부 주케이블
      for (const side of [-1, 1]) {
        for (let k = 0; k < 24; k++) {
          const tA = anchorD[0] + (towerD[0] - anchorD[0]) * (k / 24), tB = anchorD[0] + (towerD[0] - anchorD[0]) * ((k + 1) / 24);
          void tA; void tB;
        }
      }
    }
  } else if (def.bridgeType === 'hangbu') {
    // ===== 부산항대교: 사장교 (H형 주탑 2기 · 부채꼴 케이블) =====
    const whiteMat = new T.MeshStandardMaterial({ color: 0xeef2f4, roughness: 0.45, metalness: 0.15 });
    const cables = new T.Group(); cables.name = 'hangbu-cables'; group.add(cables);
    const midY = def.deckY ?? DECK_Y;
    const towerTs = [0.30, 0.70];
    const towerH = 112;
    for (const tt of towerTs) {
      const tp = sampleAtDist(s, span * tt);
      const yaw = Math.atan2(tp.nx, tp.nz);
      const topY = midY + towerH;
      for (const side of [-1, 1]) {
        const px = tp.x + tp.nx * side * (hw + 2.4), pz = tp.z + tp.nz * side * (hw + 2.4);
        const legH = topY - (WATER_Y - 3);
        const leg = new T.Mesh(new T.BoxGeometry(3.2, legH, 4.2), whiteMat);
        leg.position.set(px, WATER_Y - 3 + legH / 2, pz); leg.rotation.y = yaw; g0.add(leg);
        const base = new T.Mesh(new T.CylinderGeometry(8.5, 9.5, 2.0, 16), mats.concreteLight);
        base.position.set(px, WATER_Y + 0.5, pz); g0.add(base);
      }
      const beam1 = new T.Mesh(new T.BoxGeometry((hw + 2.4) * 2 + 3.2, 4.2, 3.8), whiteMat);
      beam1.position.set(tp.x, topY - 4.0, tp.z); beam1.rotation.y = yaw; g0.add(beam1);
      const beam2 = new T.Mesh(new T.BoxGeometry((hw + 2.4) * 2 + 2.4, 2.4, 3.0), whiteMat);
      beam2.position.set(tp.x, midY + 26, tp.z); beam2.rotation.y = yaw; g0.add(beam2);
      B.beacon.box(tp.x, topY + 1.4, tp.z, 0.9, 0.9, 0.9, 0);
      for (const side of [-1, 1]) {
        for (const dir of [-1, 1]) {
          for (let k = 1; k <= 12; k++) {
            const d = span * tt + dir * (30 + k * (span * 0.17 / 12));
            if (d < 12 || d > span - 12) continue;
            const p = sampleAtDist(s, d);
            const tx = tp.x + tp.nx * side * (hw + 0.8), tz = tp.z + tp.nz * side * (hw + 0.8);
            const bx = p.x + p.nx * side * (hw + 0.8), bz = p.z + p.nz * side * (hw + 0.8);
            addStrutTo(cables, [tx, topY - 5 - k * 1.2, tz], [bx, midY + 1.2, bz], 0.14, 0xe6ecf0);
          }
        }
      }
    }
  }
  // 교량 이름 표지석(양 끝) 제외 — 미니맵/텔레포트 라벨로 안내
}

function addStrut(builder, a, b, r) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const dl = [dx / len, dy / len, dz / len];
  // 수평 직교 축 (수직이면 X축 사용)
  let ux = -dz, uz = dx;
  let ul = Math.hypot(ux, uz);
  if (ul < 1e-5) { ux = 1; uz = 0; ul = 1; }
  ux /= ul; uz /= ul;
  // 두 번째 수직 축 = dir × u
  let vx = dl[1] * uz - dl[2] * 0, vy = dl[2] * ux - dl[0] * uz, vz = dl[0] * 0 - dl[1] * ux;
  const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
  const axes = [[ux, 0, uz], [vx, vy, vz]];
  for (const [ax, ay, az] of axes) {
    const p0 = [a[0] - ax * r, a[1] - ay * r, a[2] - az * r], p1 = [a[0] + ax * r, a[1] + ay * r, a[2] + az * r];
    const p2 = [b[0] + ax * r, b[1] + ay * r, b[2] + az * r], p3 = [b[0] - ax * r, b[1] - ay * r, b[2] - az * r];
    builder.quadN(p0, p1, p2, p3, [0, 1, 0]);
    builder.quadN(p3, p2, p1, p0, [0, 1, 0]);
  }
}

function addStrutTo(parent, a, b, r, color = 0xdfe6ec) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const geo = new T.CylinderGeometry(r, r, len, 5);
  const mesh = new T.Mesh(geo, addStrutTo._mat || (addStrutTo._mat = new T.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.55 })));
  mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx / len, dy / len, dz / len));
  mesh.frustumCulled = false;
  parent.add(mesh);
}

function mergeGeoms(geoms) {
  const pos = [], norm = [];
  for (const g of geoms) {
    const ng = g.index ? g.toNonIndexed() : g;
    pos.push(...ng.attributes.position.array);
    norm.push(...ng.attributes.normal.array);
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
  return out;
}

// 🌆 구체적 스킨 탐험 월드 — 지형·한강·스카이·태양·구름·건물 스카이라인·수목·시간대
import * as T from '../landing/vendor/three.module.min.js';
import {
  WORLD_HALF, WORLD_SIZE, WATER_Y, terrainHeight, riverRel, riverHalfWidth, riverSamples, saetSamples,
  SAET_HALF, parks, parkAt, palaceArea, plazaGwang, plazaCity, districts, landmarks, landmarks as LANDMARKS,
  roadSampleLift, clamp, smoothstep, hash2, DECK_Y, EYE_HEIGHT,
} from './map.js?v=20261224npc1';
import {
  facadeTextures, waterTextures, cloudTexture, glowTexture, grassTexture, roofTexture,
  sidewalkTextures,
} from './textures.js?v=20261224npc1';
import { buildRoads } from './roads.js?v=20270101traffic2';
import { buildLandmarks } from './landmarks.js?v=20261228human4fix3';

export const TIME_PRESETS = {
  golden: {
    label: '황금시간대', sunDir: [-0.66, 0.27, 0.38], sunColor: '#ffd9a0', sunGlow: '#ffa860',
    skyTop: '#1f6ad6', skyHorizon: '#ffbb70', skyBottom: '#b8744e',
    fog: '#f0bf8a', fogDensity: 0.00020, hemiSky: '#c2d8ff', hemiGround: '#a07e58', hemiInt: 0.92,
    dirColor: '#ffd09a', dirInt: 2.75, exposure: 1.12, nightK: 0.34, starOp: 0, cloudColor: '#ffe0c2', cloudOp: 0.8,
    waterColor: '#4f86b8', waterEmissive: '#3a4c66', waterRough: 0.15, glitter: 0.60, sunSize: 170, moonOp: 0,
  },
  noon: {
    label: '정오', sunDir: [-0.28, 0.86, 0.34], sunColor: '#ffffff', sunGlow: '#cfe8ff',
    skyTop: '#2a6ed0', skyHorizon: '#cfe8ff', skyBottom: '#a8cbe8',
    fog: '#cde3f6', fogDensity: 0.00016, hemiSky: '#dcebff', hemiGround: '#8a877a', hemiInt: 1.05,
    dirColor: '#fffdf5', dirInt: 2.85, exposure: 1.0, nightK: 0.02, starOp: 0, cloudColor: '#ffffff', cloudOp: 0.72,
    waterColor: '#3f86c8', waterEmissive: '#1e3a58', waterRough: 0.13, glitter: 0.5, sunSize: 140, moonOp: 0,
  },
  sunset: {
    label: '석양', sunDir: [-0.86, 0.11, 0.30], sunColor: '#ff9a52', sunGlow: '#ff5c2a',
    skyTop: '#2c3390', skyHorizon: '#ff8d4d', skyBottom: '#7d3f58',
    fog: '#dd8668', fogDensity: 0.00027, hemiSky: '#9898ff', hemiGround: '#7a4a32', hemiInt: 0.76,
    dirColor: '#ff9c56', dirInt: 2.3, exposure: 1.05, nightK: 0.66, starOp: 0.12, cloudColor: '#ffae82', cloudOp: 0.85,
    waterColor: '#6c5d98', waterEmissive: '#3a2c52', waterRough: 0.15, glitter: 0.75, sunSize: 220, moonOp: 0,
  },
  night: {
    label: '밤', sunDir: [0.42, 0.52, -0.42], sunColor: '#bfd0ff', sunGlow: '#5f7ccf',
    skyTop: '#040a24', skyHorizon: '#182a5e', skyBottom: '#0a1228',
    fog: '#0d1730', fogDensity: 0.00026, hemiSky: '#44598e', hemiGround: '#1e2636', hemiInt: 0.72,
    dirColor: '#a8bcff', dirInt: 0.9, exposure: 1.22, nightK: 1.0, starOp: 0.95, cloudColor: '#33406a', cloudOp: 0.45,
    waterColor: '#12284e', waterEmissive: '#0a1a3c', waterRough: 0.1, glitter: 0.35, sunSize: 70, moonOp: 0.95,
  },
};

function polyHash(points, cell) {
  const map = new Map();
  for (const [x, z, reach] of points) {
    const key = Math.floor(x / cell) + ',' + Math.floor(z / cell);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push([x, z, reach]);
  }
  return { map, cell };
}
function hashMinDist(h, x, z) {
  const cx = Math.floor(x / h.cell), cz = Math.floor(z / h.cell);
  let best = 1e9;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const list = h.map.get((cx + dx) + ',' + (cz + dz));
    if (!list) continue;
    for (const [px, pz, reach] of list) {
      const d = Math.hypot(x - px, z - pz) - reach;
      if (d < best) best = d;
    }
  }
  return best;
}

export function createWorld(scene, renderer, opts = {}) {
  const low = !!opts.low;
  const group = new T.Group(); group.name = 'world';
  scene.add(group);

  /* ================= 도로 · 랜드마크 ================= */
  const roads = buildRoads(group, { low, mobile: !!opts.mobile, vehicleCount: opts.vehicleCount });
  const landmarksApi = buildLandmarks(group);
  const landmarkViews = landmarksApi.views;

  /* ================= 지형 ================= */
  const terrainSize = WORLD_SIZE * 1.1;
  const SEG = low ? 130 : 170;
  const tGeo = new T.PlaneGeometry(terrainSize, terrainSize, SEG, SEG);
  tGeo.rotateX(-Math.PI / 2);
  const tp = tGeo.attributes.position;
  const colors = new Float32Array(tp.count * 3);
  const cTmp = new T.Color();
  const C = {
    urban: new T.Color('#727766'), urban2: new T.Color('#7c7d78'), park: new T.Color('#4d7444'),
    forest: new T.Color('#3f5f3b'), mountain: new T.Color('#4e6b46'), rock: new T.Color('#8a8579'),
    bed: new T.Color('#39443f'), sand: new T.Color('#c8bba0'), plaza: new T.Color('#b8b4a8'),
    bank: new T.Color('#587c49'), city: new T.Color('#70727a'),
  };
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i);
    const y = terrainHeight(x, z);
    tp.setY(i, y);
    const rel = riverRel(x, z);
    let col;
    const pk = parkAt(x, z);
    if (rel < 6) col = C.bed.clone();
    else if (rel < 26) col = C.bed.clone().lerp(C.bank, smoothstep(0, 26, rel));
    else if (rel < 130) col = C.bank.clone().lerp(C.park, 0.4);
    else if (pk) col = C.park.clone();
    else if (x > palaceArea.x - palaceArea.hw && x < palaceArea.x + palaceArea.hw && z > palaceArea.z - palaceArea.hd && z < palaceArea.z + palaceArea.hd) col = C.sand.clone();
    else if (y > 55) col = C.mountain.clone().lerp(C.rock, clamp((y - 55) / 220, 0, 0.75));
    else if (y > 16) col = C.forest.clone().lerp(C.mountain, clamp((y - 16) / 60, 0, 1));
    else {
      const n = hash2(Math.round(x / 90), Math.round(z / 90), 5);
      col = C.urban.clone().lerp(C.urban2, n * 0.7);
      if (Math.abs(x) < 900 && Math.abs(z - 40) < 750) col.lerp(C.city, 0.45);
      if (rel < 160) col.lerp(C.bank, 0.55);
    }
    // 미세 음영
    const sh = 0.92 + hash2(Math.round(x / 30), Math.round(z / 30), 9) * 0.12;
    colors[i * 3] = col.r * sh; colors[i * 3 + 1] = col.g * sh; colors[i * 3 + 2] = col.b * sh;
  }
  tGeo.setAttribute('color', new T.BufferAttribute(colors, 3));
  tGeo.computeVertexNormals();
  const terrainMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.0 });
  const terrain = new T.Mesh(tGeo, terrainMat);
  terrain.name = 'terrain'; terrain.frustumCulled = false;
  group.add(terrain);

  /* ================= 한강 · 샛강 · 석촌호수 물 ================= */
  const wTex = waterTextures();
  const waterNormal = wTex.normalMap.clone(); waterNormal.wrapS = waterNormal.wrapT = T.RepeatWrapping; waterNormal.repeat.set(6, 46); waterNormal.needsUpdate = true;
  const waterMat = new T.MeshStandardMaterial({
    color: 0x5d84a8, roughness: 0.16, metalness: 0.35, normalMap: waterNormal,
    normalScale: new T.Vector2(0.55, 0.55), emissive: 0x3a4c66, emissiveIntensity: 0.35, transparent: true, opacity: 0.94,
  });
  const glitterTex = wTex.glitter.clone(); glitterTex.wrapS = glitterTex.wrapT = T.RepeatWrapping; glitterTex.repeat.set(5, 60); glitterTex.needsUpdate = true;
  const glitterMat = new T.MeshBasicMaterial({ map: glitterTex, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  const waterGroup = new T.Group(); waterGroup.name = 'water'; group.add(waterGroup);

  function waterRibbon(samples, halfFn, y, mat, uvV = 50, uvU = 6) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i], hw = halfFn(s.x);
      pos.push(s.x - s.nx * hw, y, s.z - s.nz * hw, s.x + s.nx * hw, y, s.z + s.nz * hw);
      uv.push(0, s.dist / uvV, (hw * 2) / uvU, s.dist / uvV);
      if (i < samples.length - 1) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, mat); m.frustumCulled = false;
    return m;
  }
  const riverWater = waterRibbon(riverSamples, (x) => riverHalfWidth(x) + 10, WATER_Y, waterMat, 60, 60);
  const riverGlitter = waterRibbon(riverSamples, (x) => riverHalfWidth(x) + 10, WATER_Y + 0.05, glitterMat, 40, 40);
  const saetWater = waterRibbon(saetSamples, () => SAET_HALF + 12, WATER_Y, waterMat, 30, 30);
  waterGroup.add(riverWater, saetWater, riverGlitter);
  // 석촌호수
  for (const p of parks) {
    if (!p.lake) continue;
    const lake = new T.Mesh(new T.CircleGeometry(1, 44), waterMat);
    lake.rotation.x = -Math.PI / 2; lake.scale.set(p.rx * 0.62, p.rz * 0.62, 1);
    lake.position.set(p.x, WATER_Y + 0.02, p.z); waterGroup.add(lake);
  }

  /* ================= 한강공원 잔디 · 산책로 ================= */
  const grass = grassTexture();
  const grassMat = new T.MeshStandardMaterial({ map: grass, color: 0xb9c9a6, roughness: 0.95 });
  {
    const pos = [], uv = [], idx = [];
    let v = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < riverSamples.length - 1; i++) {
        const a = riverSamples[i], b = riverSamples[i + 1];
        const offA = side * (riverHalfWidth(a.x) + 26), offB = side * (riverHalfWidth(a.x) + 112);
        const ax = a.x + a.nx * offA, az = a.z + a.nz * offA, ax2 = a.x + a.nx * offB, az2 = a.z + a.nz * offB;
        const bx = b.x + b.nx * offA, bz = b.z + b.nz * offA, bx2 = b.x + b.nx * offB, bz2 = b.z + b.nz * offB;
        if (Math.abs(ax) > 3900 || Math.abs(az) > 3900) continue;
        const p0 = [ax, terrainHeight(ax, az) + 0.16, az], p1 = [ax2, terrainHeight(ax2, az2) + 0.14, az2];
        const p2 = [bx2, terrainHeight(bx2, bz2) + 0.14, bz2], p3 = [bx, terrainHeight(bx, bz) + 0.16, bz];
        if (side === 1) {
          pos.push(...p0, ...p1, ...p2, ...p3);
          uv.push(0, a.dist / 18, 4, a.dist / 18, 4, b.dist / 18, 0, b.dist / 18);
          idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
        } else {
          pos.push(...p1, ...p0, ...p3, ...p2);
          uv.push(0, a.dist / 18, 4, a.dist / 18, 4, b.dist / 18, 0, b.dist / 18);
          idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
        }
        v += 4;
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, grassMat); m.frustumCulled = false; m.name = 'hangang-park';
    group.add(m);
    // 강변 산책로 (밝은 흙길)
    const pos2 = [], uv2 = [], idx2 = []; let v2 = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < riverSamples.length - 1; i++) {
        const a = riverSamples[i], b = riverSamples[i + 1];
        const cA = side * (riverHalfWidth(a.x) + 66), cB = side * (riverHalfWidth(a.x) + 72);
        const ax = a.x + a.nx * cA, az = a.z + a.nz * cA, ax2 = a.x + a.nx * cB, az2 = a.z + a.nz * cB;
        const bx = b.x + b.nx * cA, bz = b.z + b.nz * cA, bx2 = b.x + b.nx * cB, bz2 = b.z + b.nz * cB;
        if (Math.abs(ax) > 3900 || Math.abs(az) > 3900) continue;
        const p0 = [ax, terrainHeight(ax, az) + 0.2, az], p1 = [ax2, terrainHeight(ax2, az2) + 0.2, az2];
        const p2 = [bx2, terrainHeight(bx2, bz2) + 0.2, bz2], p3 = [bx, terrainHeight(bx, bz) + 0.2, bz];
        if (side === 1) { pos2.push(...p0, ...p1, ...p2, ...p3); uv2.push(0, a.dist / 10, 1, a.dist / 10, 1, b.dist / 10, 0, b.dist / 10); idx2.push(v2, v2 + 1, v2 + 2, v2, v2 + 2, v2 + 3); }
        else { pos2.push(...p1, ...p0, ...p3, ...p2); uv2.push(0, a.dist / 10, 1, a.dist / 10, 1, b.dist / 10, 0, b.dist / 10); idx2.push(v2, v2 + 1, v2 + 2, v2, v2 + 2, v2 + 3); }
        v2 += 4;
      }
    }
    const g2 = new T.BufferGeometry();
    g2.setAttribute('position', new T.Float32BufferAttribute(pos2, 3));
    g2.setAttribute('uv', new T.Float32BufferAttribute(uv2, 2));
    g2.setIndex(idx2); g2.computeVertexNormals();
    const m2 = new T.Mesh(g2, new T.MeshStandardMaterial({ color: 0xd3c3a2, roughness: 0.95 })); m2.frustumCulled = false;
    group.add(m2);
  }

  /* ================= 평지 공원 잔디 덮개 ================= */
  for (const p of parks) {
    if (p.riverPark || p.lake) continue;
    if (p.id === 'namsanpark') continue; // 산 위는 지형 색으로 처리
    const disc = new T.Mesh(new T.CircleGeometry(1, 36), new T.MeshStandardMaterial({ map: grass.clone(), color: 0xb4c49e, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    disc.material.map.repeat.set(14, 14); disc.material.map.needsUpdate = true;
    disc.rotation.x = -Math.PI / 2; disc.scale.set(p.rx * 0.96, p.rz * 0.96, 1);
    disc.position.set(p.x, terrainHeight(p.x, p.z) + 0.13, p.z);
    group.add(disc);
  }
  {
    // 석촌호수 주변 공원
    const p = parks.find((q) => q.id === 'seokchon');
    const ring = new T.Mesh(new T.RingGeometry(0.6, 0.98, 40), new T.MeshStandardMaterial({ map: grass.clone(), color: 0xb4c49e, roughness: 0.95 }));
    ring.material.map.repeat.set(10, 10);
    ring.rotation.x = -Math.PI / 2; ring.scale.set(p.rx, p.rz, 1); ring.position.set(p.x, WATER_Y + 0.04, p.z); group.add(ring);
  }
  {
    // 경복궁·광장 권역 바닥 정비
    const pk = new T.Mesh(new T.PlaneGeometry(520, 600), new T.MeshStandardMaterial({ color: 0xc6b99e, roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    pk.rotation.x = -Math.PI / 2; pk.position.set(palaceArea.x, terrainHeight(palaceArea.x, palaceArea.z) + 0.12, palaceArea.z - 20); group.add(pk);
  }

  /* ================= 스카이라인 건물 (구역별 병합 Instanced 느낌 메시) ================= */
  const fTex = facadeTextures();
  const bStyleNames = Object.keys(fTex);
  const bMats = {}, bBuilders = {}, bCounts = {};
  for (const n of bStyleNames) {
    const t = fTex[n];
    bMats[n] = new T.MeshStandardMaterial({
      map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 0.05,
      roughness: (n === 'gold' || n.startsWith('glass')) ? 0.26 : 0.86,
      metalness: n.startsWith('glass') || n === 'gold' ? 0.55 : 0.04,
      vertexColors: true,
    });
    bBuilders[n] = { p: [], n: [], uv: [], c: [], i: [], v: 0 };
    bCounts[n] = 0;
  }
  const roofBuilder = { p: [], n: [], uv: [], c: [], i: [], v: 0 };

  // 도로 샘플 해시 (건물 배치 제외 판정)
  const roadPts = [];
  for (const info of roads.roadInfos) {
    const reach = info.hw + info.sw + 2.5;
    for (let i = 0; i < info.samples.length; i += 2) {
      const s = info.samples[i];
      roadPts.push([s.x, s.z, reach]);
    }
  }
  const roadHash = polyHash(roadPts, 96);

  const lmExclude = {
    lotte: 105, namsan: 250, gwanghwamun: 215, b63: 62, assembly: 130, ddp: 95, cityhall: 142, coex: 235,
  };

  function pushBuilding(style, cx, baseY, cz, w, h, d, yaw, tint) {
    const B = bBuilders[style];
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const hw = w / 2, hd = d / 2;
    const pt = (x, y, z) => [cx + x * c + z * s, baseY + y, cz - x * s + z * c];
    // 4 면: [+z, +x, -z, -x] 각 면 UV (u: 폭/4m, v: 높이/3.6m)
    const faces = [
      [pt(-hw, 0, hd), pt(hw, 0, hd), w, [0, 0, 1]],
      [pt(hw, 0, hd), pt(hw, 0, -hd), d, [1, 0, 0]],
      [pt(hw, 0, -hd), pt(-hw, 0, -hd), w, [0, 0, -1]],
      [pt(-hw, 0, -hd), pt(-hw, 0, hd), d, [-1, 0, 0]],
    ];
    const uRep = 4.2 * 2, vRep = 3.6 * 2;
    for (const [a, b, fw, nn] of faces) {
      const base = B.v;
      // 법선 회전
      const nr = [nn[0] * c + nn[2] * s, 0, -nn[0] * s + nn[2] * c];
      const q = [[a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], baseY + h, b[2]], [a[0], baseY + h, a[2]]];
      B.p.push(...q[0], ...q[1], ...q[2], ...q[3]);
      for (let k = 0; k < 4; k++) B.n.push(...nr);
      B.uv.push(0, 0, fw / uRep, 0, fw / uRep, h / vRep, 0, h / vRep);
      for (let k = 0; k < 4; k++) B.c.push(tint[0], tint[1], tint[2]);
      B.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
      B.v += 4;
    }
    // 지붕
    const rb = roofBuilder;
    const r0 = pt(-hw, h, hd), r1 = pt(hw, h, hd), r2 = pt(hw, h, -hd), r3 = pt(-hw, h, -hd);
    const base = rb.v;
    rb.p.push(...r0, ...r1, ...r2, ...r3);
    for (let k = 0; k < 4; k++) rb.n.push(0, 1, 0);
    rb.uv.push(0, 0, w / 6, 0, w / 6, d / 6, 0, d / 6);
    for (let k = 0; k < 4; k++) rb.c.push(tint[0] * 0.8, tint[1] * 0.8, tint[2] * 0.8);
    rb.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    rb.v += 4;
    // 고층 빌딩 옥탑 구조물
    if (h > 55) {
      const mh = 3 + (h % 5), mw = w * 0.32, md = d * 0.32;
      const rr = roofBuilder;
      const o = pt(-mw / 2, h + mh / 2, md / 2), o2 = pt(mw / 2, h + mh / 2, -md / 2);
      const b0 = rr.v;
      const bx0 = o[0], by0 = o[1], bz0 = o[2], bx1 = o2[0], by1 = o2[1], bz1 = o2[2];
      const bP = [[bx0, by0 - mh / 2, bz0], [bx1, by0 - mh / 2, bz0], [bx1, by0 + mh / 2, bz0], [bx0, by0 + mh / 2, bz0],
        [bx0, by1 - mh / 2, bz1], [bx1, by1 - mh / 2, bz1], [bx1, by1 + mh / 2, bz1], [bx0, by1 + mh / 2, bz1]];
      for (const [a, b, cc, dd, nx, ny, nz] of [[0, 3, 2, 1, 0, 0, -1], [4, 5, 6, 7, 0, 0, 1], [3, 7, 6, 2, 0, 1, 0], [1, 2, 6, 5, 1, 0, 0], [0, 4, 7, 3, -1, 0, 0]]) {
        rr.p.push(...bP[a], ...bP[b], ...bP[cc], ...bP[dd]);
        for (let k = 0; k < 4; k++) rr.n.push(nx, ny, nz);
        rr.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        for (let k = 0; k < 4; k++) rr.c.push(tint[0] * 0.65, tint[1] * 0.65, tint[2] * 0.65);
        rr.i.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
        rr.v += 4;
      }
    }
    bCounts[style]++;
  }

  function districtAt(x, z) {
    let best = null, bestQ = 1e9;
    for (const d of districts) {
      const q = ((x - d.x) / d.rx) ** 2 + ((z - d.z) / d.rz) ** 2;
      if (q < 1 && q < bestQ) { bestQ = q; best = d; }
    }
    return best;
  }
  function excludedForBuilding(x, z) {
    if (Math.abs(x) > 3350 || z < -2400 || z > 3350) return true;
    if (terrainHeight(x, z) > 24) return true;
    if (riverRel(x, z) < 135) return true;
    const pk = parkAt(x, z);
    if (pk && pk.q < 1.06) return true;
    if (x > palaceArea.x - palaceArea.hw && x < palaceArea.x + palaceArea.hw && z > palaceArea.z - palaceArea.hd && z < palaceArea.z + palaceArea.hd) return true;
    if (Math.abs(x - plazaGwang.x) < 34 && Math.abs(z - plazaGwang.z) < plazaGwang.hd + 12) return true;
    if (Math.hypot(x - plazaCity.x, z - plazaCity.z) < plazaCity.r + 12) return true;
    for (const l of LANDMARKS) {
      const ex = lmExclude[l.id];
      if (ex && Math.hypot(x - l.x, z - l.z) < ex) return true;
    }
    return false;
  }

  let buildingTotal = 0;
  const MAXB = low ? 3000 : 3600;
  const STEP = 50;
  const candidates = [];
  for (let gx = -58; gx <= 58; gx++) {
    for (let gz = -42; gz <= 58; gz++) {
      const cellX = gx * STEP, cellZ = gz * STEP;
      const h1 = hash2(gx, gz, 101), h2 = hash2(gx, gz, 107), h3 = hash2(gx, gz, 113);
      const x = cellX + (h1 - 0.5) * STEP * 0.72, z = cellZ + (h2 - 0.5) * STEP * 0.72;
      const d = districtAt(x, z);
      if (!d) {
        // 외곽 저밀도
        if (h3 > 0.06) continue;
      } else if (h3 > d.density * 0.92) continue;
      if (excludedForBuilding(x, z)) continue;
      // 크기·높이
      const h4 = hash2(gx, gz, 127), h5 = hash2(gx, gz, 131), h6 = hash2(gx, gz, 137), h7 = hash2(gx, gz, 149);
      const dd = d || { hMin: 8, hMax: 24, style: 'brick', density: 0.2 };
      let h = dd.hMin + (dd.hMax - dd.hMin) * Math.pow(h4, 1.9);
      if (h4 > 0.975) h *= 1.28;
      h = Math.max(7, Math.round(h / 3.6) * 3.6);
      let w = 15 + h5 * 19, dp = 15 + h6 * 17;
      if (h > 70) { w = 24 + h5 * 16; dp = 24 + h6 * 14; }
      else if (dd.style === 'brick' || h < 20) { w = 11 + h5 * 12; dp = 11 + h6 * 12; }
      // 건물 발자국 절반 대각선만큼 도로에서 더 멀리 (도로·보도 침범 금지)
      if (hashMinDist(roadHash, x, z) < Math.hypot(w, dp) * 0.5 + 3.5) continue;
      // 스타일
      let style;
      const st = dd.style;
      if (st === 'glass') style = h > 55 ? ['glassBlue', 'glassTeal', 'glassDark'][Math.floor(h7 * 3)] : (h7 > 0.5 ? 'concreteDark' : 'glassTeal');
      else if (st === 'apartment') style = h7 > 0.5 ? 'apartment' : 'apartmentWarm';
      else if (st === 'brick') style = h > 26 ? (h7 > 0.5 ? 'concrete' : 'concreteDark') : (h7 > 0.45 ? 'brick' : 'brickDark');
      else { // mixed
        if (h > 66) style = ['glassBlue', 'glassTeal', 'glassDark'][Math.floor(h7 * 3)];
        else if (h > 28) style = h7 > 0.6 ? 'glassTeal' : (h7 > 0.3 ? 'concreteDark' : 'concrete');
        else style = h7 > 0.55 ? 'brick' : (h7 > 0.25 ? 'concrete' : 'concreteDark');
      }
      if (style === 'gold') style = 'glassBlue';
      const yaw = (h6 < 0.5 ? 0 : Math.PI / 2) + (h5 - 0.5) * 0.22;
      const tint = 0.82 + h7 * 0.18;
      candidates.push({ style, x, z, w, h, dp, yaw, tint: [tint, tint * (0.97 + h5 * 0.05), tint * (0.95 + h6 * 0.08)], key: hash2(gx, gz, 211) });
    }
  }
  // 권역별로 고르게 퍼지도록 셔플 후 상한까지 선택
  candidates.sort((a, b) => a.key - b.key);
  const chosen = candidates.slice(0, MAXB);
  const buildingBoxes = []; // 총기 피격 판정용 건물 OBB 목록 (x,z,baseY,w,h,d,yaw)
  for (const c of chosen) {
    const baseY = terrainHeight(c.x, c.z) - 0.6;
    pushBuilding(c.style, c.x, baseY, c.z, c.w, c.h, c.dp, c.yaw, c.tint);
    buildingBoxes.push({ x: c.x, z: c.z, baseY, w: c.w, h: c.h, d: c.dp, yaw: c.yaw, cy: baseY + c.h / 2 });
    buildingTotal++;
  }
  // 공간 해시 (판정 시 주변 후보만 검사)
  const bHash = new Map();
  const bCell = 120;
  for (let i = 0; i < buildingBoxes.length; i++) {
    const b = buildingBoxes[i];
    const r = Math.hypot(b.w, b.d) * 0.5 + 1;
    for (let gx = Math.floor((b.x - r) / bCell); gx <= Math.floor((b.x + r) / bCell); gx++) {
      for (let gz = Math.floor((b.z - r) / bCell); gz <= Math.floor((b.z + r) / bCell); gz++) {
        const k = gx + ',' + gz;
        if (!bHash.has(k)) bHash.set(k, []);
        bHash.get(k).push(i);
      }
    }
  }
  function buildingsNear(x, z) {
    return bHash.get(Math.floor(x / bCell) + ',' + Math.floor(z / bCell)) || [];
  }
  const buildingMeshes = [];
  for (const n of bStyleNames) {
    const B = bBuilders[n];
    if (!B.v) continue;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(B.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(B.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(B.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(B.c, 3));
    g.setIndex(B.i); g.computeBoundingSphere();
    const mesh = new T.Mesh(g, bMats[n]); mesh.name = 'buildings-' + n; mesh.frustumCulled = false;
    group.add(mesh); buildingMeshes.push(mesh);
  }
  if (roofBuilder.v) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(roofBuilder.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(roofBuilder.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(roofBuilder.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(roofBuilder.c, 3));
    g.setIndex(roofBuilder.i); g.computeBoundingSphere();
    const roofMat = new T.MeshStandardMaterial({ map: roofTexture(), roughness: 0.9, metalness: 0.05, vertexColors: true });
    const mesh = new T.Mesh(g, roofMat); mesh.name = 'building-roofs'; mesh.frustumCulled = false;
    group.add(mesh);
  }

  /* ================= 수목 (InstancedMesh) ================= */
  const treeSpots = [];
  function addTree(x, z, scale = 1) {
    if (Math.abs(x) > 3600 || Math.abs(z) > 3600) return;
    const y = terrainHeight(x, z);
    if (y < WATER_Y + 0.25) return;
    for (const l of LANDMARKS) {
      if (lmExclude[l.id] && Math.hypot(x - l.x, z - l.z) < 34) return;
    }
    treeSpots.push([x, y, z, scale]);
  }
  // 한강공원 가로수
  for (let i = 0; i < riverSamples.length; i += 2) {
    const s = riverSamples[i], hw = riverHalfWidth(s.x);
    for (const side of [-1, 1]) for (const off of [46, 88, 104]) {
      if (hash2(i, side * off, 53) > 0.62) continue;
      const jx = (hash2(i, off, 57) - 0.5) * 22, jz = (hash2(i, off, 59) - 0.5) * 22;
      addTree(s.x + s.nx * side * (hw + off) + jx, s.z + s.nz * side * (hw + off) + jz, 0.9 + hash2(i, off, 61) * 0.6);
    }
  }
  // 공원 수목
  for (const p of parks) {
    if (p.riverPark) continue;
    const area = Math.PI * p.rx * p.rz;
    const n = Math.min(150, Math.max(14, Math.round(area / 1900)));
    for (let k = 0; k < n; k++) {
      const a = hash2(k, p.x, 71) * Math.PI * 2, r = Math.sqrt(hash2(k, p.z, 73)) * 0.86;
      const x = p.x + Math.cos(a) * r * p.rx, z = p.z + Math.sin(a) * r * p.rz;
      if (p.lake && ((x - p.x) / (p.rx * 0.72)) ** 2 + ((z - p.z) / (p.rz * 0.72)) ** 2 < 1) continue;
      if (p.id === 'namsanpark' && Math.hypot(x - 245, z - 483) < 70) continue;
      addTree(x, z, 1.0 + hash2(k, p.x, 79) * 0.9);
    }
  }
  // 간선도로 가로수
  for (const info of roads.roadInfos) {
    if (info.def.kind !== 'arterial' || !info.sw) continue;
    for (let i = 4; i < info.samples.length; i += 5) {
      const s = info.samples[i];
      for (const side of [-1, 1]) {
        if (hash2(i, side, 83) > 0.55) continue;
        const off = side * (info.hw + info.sw * 0.72);
        addTree(s.x + s.nx * off, s.z + s.nz * off, 0.85 + hash2(i, side, 89) * 0.4);
      }
    }
  }
  // 산 언저리 숲
  for (let k = 0; k < 340; k++) {
    const a = k * 2.399, rad = 500 + (k % 60) * 38;
    const x = Math.cos(a) * rad + 150, z = Math.sin(a) * rad + 450;
    if (terrainHeight(x, z) > 22) addTree(x, z, 0.9 + hash2(k, 91, 3) * 0.7);
  }

  const treeCount = Math.min(treeSpots.length, low ? 680 : 1100);
  const trunkGeo = new T.CylinderGeometry(0.2, 0.32, 3.6, 5); trunkGeo.translate(0, 1.8, 0);
  const foliageGeo = new T.IcosahedronGeometry(2.5, 1); foliageGeo.scale(1, 1.05, 1); foliageGeo.translate(0, 5.2, 0);
  const trunkMat = new T.MeshStandardMaterial({ color: 0x5a4230, roughness: 0.9 });
  const foliageMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
  const trunks = new T.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const foliages = new T.InstancedMesh(foliageGeo, foliageMat, treeCount);
  trunks.frustumCulled = false; foliages.frustumCulled = false;
  const dummy = new T.Object3D(), col = new T.Color();
  const greens = [0x3e6a36, 0x4f7a3c, 0x355f34, 0x5a8442, 0x446f3d];
  for (let i = 0; i < treeCount; i++) {
    const [x, y, z, sc] = treeSpots[i];
    dummy.position.set(x, y, z); dummy.rotation.set(0, hash2(i, 3, 7) * 6.28, 0); dummy.scale.set(sc, sc * (0.9 + hash2(i, 5, 7) * 0.35), sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    foliages.setMatrixAt(i, dummy.matrix);
    foliages.setColorAt(i, col.setHex(greens[i % greens.length]));
  }
  trunks.instanceMatrix.needsUpdate = true; foliages.instanceMatrix.needsUpdate = true;
  if (foliages.instanceColor) foliages.instanceColor.needsUpdate = true;
  const treeGroup = new T.Group(); treeGroup.add(trunks, foliages); group.add(treeGroup);

  /* ================= 하늘 · 태양 · 달 · 구름 · 별 ================= */
  const skyGeo = new T.SphereGeometry(11000, 32, 18);
  const skyUniforms = {
    uTop: { value: new T.Color('#3d78c2') }, uHorizon: { value: new T.Color('#ffd3a1') }, uBottom: { value: new T.Color('#c78a62') },
    uSunDir: { value: new T.Vector3(-0.68, 0.26, 0.36).normalize() },
    uSunColor: { value: new T.Color('#ffe2b0') },
  };
  const skyMat = new T.ShaderMaterial({
    uniforms: skyUniforms, side: T.BackSide, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom; uniform vec3 uSunDir; uniform vec3 uSunColor;
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.15, 1.0);
        float k = smoothstep(0.0, 0.42, d.y);
        vec3 col = mix(uHorizon, uTop, k);
        if (h < 0.0) col = mix(uHorizon, uBottom, clamp(-h * 5.0, 0.0, 1.0));
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(sd, 420.0) * 1.5 + pow(sd, 16.0) * 0.38 + pow(sd, 3.0) * 0.06);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new T.Mesh(skyGeo, skyMat); sky.name = 'sky'; sky.frustumCulled = false; scene.add(sky);

  // 태양/달 스프라이트
  const sunSpr = new T.Sprite(new T.SpriteMaterial({ map: glowTexture('rgba(255,246,214,1)', 'rgba(255,170,80,0)'), color: 0xffffff, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
  sunSpr.scale.setScalar(1600); scene.add(sunSpr);
  const moonSpr = new T.Sprite(new T.SpriteMaterial({ map: glowTexture('rgba(225,235,255,1)', 'rgba(120,150,255,0)'), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  moonSpr.scale.setScalar(520); scene.add(moonSpr);

  // 구름
  const cloudGroup = new T.Group(); scene.add(cloudGroup);
  const cloudSprites = [];
  const cloudSeeds = low ? [1, 3, 5, 7, 9, 11] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  for (let i = 0; i < cloudSeeds.length; i++) {
    const sp = new T.Sprite(new T.SpriteMaterial({ map: cloudTexture(cloudSeeds[i]), transparent: true, opacity: 0.7, depthWrite: false, fog: false, color: 0xffffff }));
    const a = (i / cloudSeeds.length) * Math.PI * 2 + i * 0.37;
    const rad = 1400 + (i % 4) * 700;
    sp.position.set(Math.cos(a) * rad, 850 + (i % 3) * 240, Math.sin(a) * rad);
    const sc = 900 + (i % 4) * 320;
    sp.scale.set(sc, sc * 0.38, 1);
    sp.userData = { a, rad, speed: 0.0022 + (i % 3) * 0.0008, baseY: sp.position.y, drift: i * 0.7 };
    cloudGroup.add(sp); cloudSprites.push(sp);
  }

  // 별
  const starPos = [];
  for (let i = 0; i < 900; i++) {
    const a = hash2(i, 1, 17) * Math.PI * 2, el = Math.asin(0.08 + hash2(i, 2, 19) * 0.9), r = 10000;
    starPos.push(Math.cos(a) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(a) * Math.cos(el) * r);
  }
  const starGeo = new T.BufferGeometry();
  starGeo.setAttribute('position', new T.Float32BufferAttribute(starPos, 3));
  const starMat = new T.PointsMaterial({ color: 0xdfe8ff, size: 2.0, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
  const stars = new T.Points(starGeo, starMat); stars.frustumCulled = false; scene.add(stars);

  /* ================= 조명 ================= */
  const hemi = new T.HemisphereLight(0xc4dcff, 0x8f7657, 0.95); scene.add(hemi);
  const sunLight = new T.DirectionalLight(0xffd6a2, 2.35); scene.add(sunLight);
  scene.add(sunLight.target);
  const fillLight = new T.DirectionalLight(0x8fb4ff, 0.18); fillLight.position.set(0.4, 0.4, -0.6); scene.add(fillLight);
  const fog = new T.FogExp2(0xecc39c, 0.00026); scene.fog = fog;

  /* ================= 시간대 ================= */
  let currentTime = 'golden';
  function setTimeOfDay(name) {
    const p = TIME_PRESETS[name] || TIME_PRESETS.golden;
    currentTime = name in TIME_PRESETS ? name : 'golden';
    const dir = new T.Vector3(...p.sunDir).normalize();
    skyUniforms.uTop.value.set(p.skyTop); skyUniforms.uHorizon.value.set(p.skyHorizon); skyUniforms.uBottom.value.set(p.skyBottom);
    skyUniforms.uSunDir.value.copy(dir); skyUniforms.uSunColor.value.set(p.sunColor);
    fog.color.set(p.fog); fog.density = p.fogDensity;
    hemi.color.set(p.hemiSky); hemi.groundColor.set(p.hemiGround); hemi.intensity = p.hemiInt;
    sunLight.color.set(p.dirColor); sunLight.intensity = p.dirInt;
    sunLight.position.copy(dir).multiplyScalar(2600);
    sunLight.target.position.set(0, 0, 0);
    fillLight.intensity = 0.12 + p.nightK * 0.25;
    renderer.toneMappingExposure = p.exposure;
    renderer.toneMapping = T.ACESFilmicToneMapping;

    sunSpr.position.copy(dir).multiplyScalar(8200);
    sunSpr.material.color.set(p.sunColor); sunSpr.scale.setScalar(p.sunSize * 8);
    sunSpr.material.opacity = 0.92;
    if (currentTime === 'night') sunSpr.material.opacity = 0.35;
    moonSpr.position.set(-dir.x * 8200, dir.y * 8200, -dir.z * 8200);
    moonSpr.material.opacity = p.moonOp;

    // 물
    waterMat.color.set(p.waterColor); waterMat.emissive.set(p.waterEmissive); waterMat.roughness = p.waterRough;
    waterMat.emissiveIntensity = 0.15 + p.nightK * 0.55;
    glitterMat.opacity = p.glitter;
    // 구름
    for (const sp of cloudSprites) { sp.material.color.set(p.cloudColor); sp.material.opacity = p.cloudOp; }
    starMat.opacity = p.starOp;
    // 발광 재질
    for (const n of bStyleNames) {
      bMats[n].emissiveIntensity = 0.02 + Math.pow(p.nightK, 2.2) * 0.68;
      bMats[n].color.setScalar(1 - 0.62 * p.nightK);
    }
    roads.setNight(p.nightK);
    landmarksApi.setNight(p.nightK);
    return p;
  }

  /* ================= 지면 조회 ================= */
  function groundInfo(x, z) {
    const bh = roads.bridgeHeightAt(x, z);
    const th = terrainHeight(x, z);
    if (bh !== null && bh > th - 0.3) return { y: bh, bridge: true, water: false };
    if (th < WATER_Y - 0.12) return { y: WATER_Y, bridge: false, water: true };
    return { y: th, bridge: false, water: false };
  }
  function heightAt(x, z) { return groundInfo(x, z).y; }

  /* ================= 업데이트 ================= */
  let elapsed = 0;
  function update(dt, camera) {
    elapsed += dt;
    // 물결 흐름
    waterNormal.offset.x = elapsed * 0.016;
    waterNormal.offset.y = elapsed * 0.021;
    glitterTex.offset.x = -elapsed * 0.012;
    glitterTex.offset.y = elapsed * 0.018;
    // 구름 천천히 표류
    for (const sp of cloudSprites) {
      const u = sp.userData;
      u.a += u.speed * dt;
      sp.position.x = Math.cos(u.a) * u.rad;
      sp.position.z = Math.sin(u.a) * u.rad;
      sp.position.y = u.baseY + Math.sin(elapsed * 0.05 + u.drift) * 20;
    }
    if (camera) {
      sky.position.set(camera.position.x, 0, camera.position.z);
      // 하늘 돔은 카메라를 따라가되 태양 방향은 월드 고정으로 보이게 충분히 큼
      cloudGroup.position.set(camera.position.x * 0.35, 0, camera.position.z * 0.35);
      stars.position.set(camera.position.x, 0, camera.position.z);
    }
    roads.update(dt, camera ? camera.position : null);
  }

  function setQuality(level, rendererObj) {
    const r = rendererObj || renderer;
    if (!r) return;
    const dpr = window.devicePixelRatio || 1;
    if (level === 'high') r.setPixelRatio(Math.min(dpr, 1.75));
    else r.setPixelRatio(Math.min(dpr, 1.0));
    treeGroup.visible = true;
    riverGlitter.visible = level === 'high';
  }

  function dispose() {}

  setTimeOfDay('golden');

  return {
    group, scene, terrain, waterMat, roads, landmarks: landmarksApi, landmarkViews,
    obstacleAt: (x, z, margin = 0) => landmarksApi.obstacleAt(x, z, margin),
    setTimeOfDay, get time() { return currentTime; }, TIME_PRESETS, groundInfo, heightAt,
    update, setQuality, dispose,
    buildings: buildingBoxes, buildingsNear,
    stats: {
      buildings: buildingTotal, candidates: candidates.length, trees: treeCount, roads: roads.roadInfos.length,
      lamps: roads.lampCount, signs: roads.signCount, cars: roads.traffic.count,
      carTypes: roads.traffic.getStats ? roads.traffic.getStats().types : null,
      riverSamples: riverSamples.length, terrainVerts: tp.count,
    },
  };
}

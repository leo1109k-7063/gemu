// 🌊 부산 3D 오픈월드 월드 — 실제 해안선 지형 · 바다 · 백사장 · OSM 도로 · 건물 패밀리 · 랜드마크 10종 · 하늘/시간대
import * as T from '../landing/vendor/three.module.min.js';
import {
  WORLD_HALF, WORLD_SIZE, WATER_Y, terrainHeight, isWater, inLand, inRiver, beaches, beachAt, parks, parkAt,
  mountains, districts, landmarks, landPoly, islands, riverPolys, pointInPoly, roads, clamp, smoothstep, hash2,
} from './map.js?v=20261231busan8';
import {
  waterTextures, cloudTexture, glowTexture, grassTexture,
} from '../seoul-realistic/textures.js?v=20261224npc1';
import { buildRoads } from './roads.js?v=20270101traffic2';
import { buildBuildings } from './buildings.js?v=20261231busan8';
import { buildLandmarks } from './landmarks.js?v=20261231busan8';

export const TIME_PRESETS = {
  golden: {
    label: '황금시간대', sunDir: [0.62, 0.25, 0.44], sunColor: '#ffd9a0', sunGlow: '#ffa860',
    skyTop: '#1f62c8', skyHorizon: '#ffb46e', skyBottom: '#a86a48',
    fog: '#efc08f', fogDensity: 0.00019, hemiSky: '#c2d8ff', hemiGround: '#9a7d5c', hemiInt: 0.94,
    dirColor: '#ffd09a', dirInt: 2.7, exposure: 1.12, nightK: 0.34, starOp: 0, cloudColor: '#ffe0c2', cloudOp: 0.82,
    waterColor: '#4f88bd', waterEmissive: '#3a4c66', waterRough: 0.14, glitter: 0.62, sunSize: 170, moonOp: 0,
  },
  noon: {
    label: '정오', sunDir: [0.26, 0.86, 0.42], sunColor: '#ffffff', sunGlow: '#cfe8ff',
    skyTop: '#2a6ed0', skyHorizon: '#cfe8ff', skyBottom: '#a8cbe8',
    fog: '#cde3f6', fogDensity: 0.00015, hemiSky: '#dcebff', hemiGround: '#8a877a', hemiInt: 1.05,
    dirColor: '#fffdf5', dirInt: 2.85, exposure: 1.0, nightK: 0.02, starOp: 0, cloudColor: '#ffffff', cloudOp: 0.72,
    waterColor: '#3488cf', waterEmissive: '#1e3a58', waterRough: 0.12, glitter: 0.55, sunSize: 140, moonOp: 0,
  },
  sunset: {
    label: '석양', sunDir: [0.86, 0.11, 0.36], sunColor: '#ff9a52', sunGlow: '#ff5c2a',
    skyTop: '#2c3390', skyHorizon: '#ff8d4d', skyBottom: '#7d3f58',
    fog: '#dd8668', fogDensity: 0.00026, hemiSky: '#9898ff', hemiGround: '#7a4a32', hemiInt: 0.78,
    dirColor: '#ff9c56', dirInt: 2.3, exposure: 1.05, nightK: 0.66, starOp: 0.12, cloudColor: '#ffae82', cloudOp: 0.85,
    waterColor: '#6c5d98', waterEmissive: '#3a2c52', waterRough: 0.14, glitter: 0.78, sunSize: 220, moonOp: 0,
  },
  night: {
    label: '밤', sunDir: [-0.42, 0.55, -0.42], sunColor: '#bfd0ff', sunGlow: '#5f7ccf',
    skyTop: '#040a24', skyHorizon: '#182a5e', skyBottom: '#0a1228',
    fog: '#0d1730', fogDensity: 0.00025, hemiSky: '#44598e', hemiGround: '#1e2636', hemiInt: 0.72,
    dirColor: '#a8bcff', dirInt: 0.9, exposure: 1.22, nightK: 1.0, starOp: 0.95, cloudColor: '#33406a', cloudOp: 0.45,
    waterColor: '#12284e', waterEmissive: '#0a1a3c', waterRough: 0.1, glitter: 0.38, sunSize: 70, moonOp: 0.95,
  },
};

export function createWorld(scene, renderer, opts = {}) {
  const low = !!opts.low;
  const group = new T.Group(); group.name = 'world';
  scene.add(group);

  /* ================= 도로 · 건물 · 랜드마크 ================= */
  const roadsApi = buildRoads(group, { low, mobile: !!opts.mobile, vehicleCount: opts.vehicleCount });
  const bldApi = buildBuildings(group, { low });
  const landmarksApi = buildLandmarks(group);
  const landmarkViews = landmarksApi.views;

  /* ================= 지형 (해저·육지·백사장·하천 단일 메시) ================= */
  const terrainSize = WORLD_SIZE;
  const SEG = 700; // same DEM grid and diagonal as road surfaces
  const tGeo = new T.PlaneGeometry(terrainSize, terrainSize, SEG, SEG);
  tGeo.rotateX(-Math.PI / 2);
  const tp = tGeo.attributes.position;
  const colors = new Float32Array(tp.count * 3);
  // ★ busan8: 491,401 정점 색상 계산에서 Color.clone() 50만 회 할당 제거 — 숫자 상수로 직접 보간
  const hex = (h) => { const c = new T.Color(h); return [c.r, c.g, c.b]; };
  const P = { sea: hex('#22384a'), seaShallow: hex('#3a6276'), sand: hex('#e0cfa4'), sand2: hex('#d2bd92'),
    urban: hex('#8a897f'), urban2: hex('#9a978c'), city: hex('#8f8e88'), park: hex('#4f7a46'),
    forest: hex('#3d6039'), mountain: hex('#4a6a44'), rock: hex('#7d7b70'), river: hex('#35586b'), port: hex('#7d8079') };
  const mix = (A, B, t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i);
    const y = terrainHeight(x, z);
    tp.setY(i, y);
    let col;
    if (inRiver(x, z)) col = P.river;
    else if (!inLand(x, z)) col = mix(P.seaShallow, P.sea, clamp(Math.max(0, -y - 4.0) / 2.5, 0, 1));
    else if (beachAt(x, z)) col = mix(P.sand, P.sand2, hash2(Math.round(x / 12), Math.round(z / 12), 3));
    // ★ busan8: 실제 부산 도심은 해발 10~80m 구릉이 대부분 — 고도만으로 녹지를 칠하면 도시가 초원이 된다.
    //   도심(urban)을 기본으로 하고, 산지 고도(140m+·260m+)에서만 숲·바위로 전환(감천 119m 등 구릉 주거지 포함).
    else if (y > 260) col = mix(P.mountain, P.rock, clamp((y - 260) / 200, 0, 0.7));
    else if (y > 140) col = mix(P.forest, P.mountain, clamp((y - 140) / 160, 0, 1));
    else {
      const n0 = hash2(Math.round(x / 80), Math.round(z / 80), 5);
      col = mix(P.urban, P.urban2, n0 * 0.8);
      if (parkAt(x, z)) col = P.park;
      if (x > -1600 && x < -700 && z > 1000 && z < 1300) col = P.port;
      if (Math.abs(x - 900) < 600 && Math.abs(z + 1450) < 420) col = mix(col, P.city, 0.5);
    }
    const sh = 0.93 + hash2(Math.round(x / 26), Math.round(z / 26), 9) * 0.12;
    colors[i * 3] = col[0] * sh; colors[i * 3 + 1] = col[1] * sh; colors[i * 3 + 2] = col[2] * sh;
  }
  tGeo.setAttribute('color', new T.BufferAttribute(colors, 3));
  tGeo.computeVertexNormals();
  const terrainMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.0 });
  const terrain = new T.Mesh(tGeo, terrainMat);
  terrain.name = 'terrain'; terrain.frustumCulled = false;
  group.add(terrain);

  /* ================= 바다 · 수영강 물 (단일 대형 수면 — 지형이 육지/하천을 결정) ================= */
  const wTex = waterTextures();
  const waterNormal = wTex.normalMap.clone(); waterNormal.wrapS = waterNormal.wrapT = T.RepeatWrapping; waterNormal.repeat.set(36, 36); waterNormal.needsUpdate = true;
  const waterMat = new T.MeshStandardMaterial({
    color: 0x4f88bd, roughness: 0.14, metalness: 0.3, normalMap: waterNormal,
    normalScale: new T.Vector2(0.5, 0.5), emissive: 0x3a4c66, emissiveIntensity: 0.3, transparent: true, opacity: 0.94,
  });
  const waterGeo = new T.PlaneGeometry(WORLD_SIZE + 400, WORLD_SIZE + 400, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const water = new T.Mesh(waterGeo, waterMat);
  water.position.y = WATER_Y; water.name = 'sea'; water.frustumCulled = false;
  group.add(water);
  const glitterTex = wTex.glitter.clone(); glitterTex.wrapS = glitterTex.wrapT = T.RepeatWrapping; glitterTex.repeat.set(30, 30); glitterTex.needsUpdate = true;
  const glitterMat = new T.MeshBasicMaterial({ map: glitterTex, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  const glitter = new T.Mesh(waterGeo, glitterMat);
  glitter.position.y = WATER_Y + 0.06; glitter.frustumCulled = false; group.add(glitter);

  /* ================= 수목 (InstancedMesh) ================= */
  const treeSpots = [];
  function addTree(x, z, scale = 1) {
    if (treeSpots.length>=3000||Math.abs(x)>WORLD_HALF-10||Math.abs(z)>WORLD_HALF-10)return;
    if (!inLand(x, z)) return;
    const y = terrainHeight(x, z);
    if (y < WATER_Y + 0.3) return;
    if (bldApi.insideBuilding(x, z, 1.2)||landmarksApi.obstacleAt(x,z,2)||roadsApi.junctionIndex.near(x,z,2.8).length||roadsApi.fixtureBlocked(x,z,2.2)) return;
    if(treeSpots.some(t=>Math.hypot(t[0]-x,t[2]-z)<4))return; // 건물 풋프린트·랜덤 도심 수목이 건물을 뚫지 않게
    treeSpots.push([x, y, z, scale]);
  }
  // 간선도로 가로수
  for (const info of roadsApi.roadInfos) {
    if (info.def.kind !== 'arterial' || !info.sw) continue;
    for (let i = 3; i < info.samples.length; i += 4) {
      const s = info.samples[i];
      for (const side of [-1, 1]) {
        if (hash2(i, side, 83) > 0.5) continue;
        const off = side * (info.hw + info.sw * 0.62);
        addTree(s.x + s.nx * off, s.z + s.nz * off, 0.8 + hash2(i, side, 89) * 0.4);
      }
    }
  }
  // 해변 뒤편 소나무숲 (해운대·광안리)
  for (const b of beaches) {
    for (let k = 0; k < 130; k++) {
      const x = b.cx + (hash2(k, 1, 61) - 0.5) * 2.4 * b.rx, z = b.cz + (hash2(k, 2, 61) - 0.5) * 2.4 * b.rz;
      if (beachAt(x, z)) continue;
      if (Math.hypot(x - b.cx, z - b.cz) > Math.max(b.rx, b.rz) * 1.25) continue;
      addTree(x, z, 0.8 + hash2(k, 3, 61) * 0.7);
    }
  }
  // 공원 수목
  for (const p of parks) {
    const n = Math.min(120, Math.max(12, Math.round((p.rx * p.rz) / 260)));
    for (let k = 0; k < n; k++) {
      const a = hash2(k, p.x | 0, 71) * Math.PI * 2, r = Math.sqrt(hash2(k, p.z | 0, 73)) * 0.82;
      const x = p.x + Math.cos(a) * r * p.rx, z = p.z + Math.sin(a) * r * p.rz;
      if (!pointInPoly(x, z, p.pts)) continue;
      addTree(x, z, 0.9 + hash2(k, p.x, 79) * 0.8);
    }
  }
  // 산지 숲 (황령산·금련산·장산·승학산 등)
  for (const m of mountains) {
    if (m.h < 30) continue;
    const n = Math.min(260, Math.round(m.r * 0.42));
    for (let k = 0; k < n; k++) {
      const a = hash2(k, m.x | 0, 91) * Math.PI * 2, r = Math.sqrt(hash2(k, m.z | 0, 93)) * m.r * 0.9;
      const x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r;
      addTree(x, z, 0.95 + hash2(k, m.x + m.z, 97) * 0.9);
    }
  }
  // 도심 외곽 녹지(스프링클)
  for (let k = 0; k < 900; k++) {
    const x = (hash2(k, 1, 101) - 0.5) * (WORLD_SIZE-200), z = (hash2(k, 2, 101) - 0.5) * (WORLD_SIZE-200);
    if (hash2(k, 3, 101) > 0.35) continue;
    const y = terrainHeight(x, z);
    if (y < 8 || y > 130) continue;
    addTree(x, z, 0.8 + hash2(k, 4, 101) * 0.8);
  }

  const treeCount = Math.min(treeSpots.length, low ? 900 : 1500);
  const trunkGeo = new T.CylinderGeometry(0.22, 0.34, 3.8, 5); trunkGeo.translate(0, 1.9, 0);
  const foliageGeo = new T.IcosahedronGeometry(2.6, 1); foliageGeo.scale(1, 1.02, 1); foliageGeo.translate(0, 5.4, 0);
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
    trunks.setMatrixAt(i, dummy.matrix); foliages.setMatrixAt(i, dummy.matrix);
    foliages.setColorAt(i, col.setHex(greens[i % greens.length]));
  }
  trunks.instanceMatrix.needsUpdate = true; foliages.instanceMatrix.needsUpdate = true;
  if (foliages.instanceColor) foliages.instanceColor.needsUpdate = true;
  const treeGroup = new T.Group(); treeGroup.add(trunks, foliages); group.add(treeGroup);

  /* ================= 하늘 · 태양 · 달 · 구름 · 별 ================= */
  const skyGeo = new T.SphereGeometry(11000, 32, 18);
  const skyUniforms = {
    uTop: { value: new T.Color('#3d78c2') }, uHorizon: { value: new T.Color('#ffd3a1') }, uBottom: { value: new T.Color('#c78a62') },
    uSunDir: { value: new T.Vector3(0.62, 0.25, 0.44).normalize() },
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
  const sunSpr = new T.Sprite(new T.SpriteMaterial({ map: glowTexture('rgba(255,246,214,1)', 'rgba(255,170,80,0)'), color: 0xffffff, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
  sunSpr.scale.setScalar(1600); scene.add(sunSpr);
  const moonSpr = new T.Sprite(new T.SpriteMaterial({ map: glowTexture('rgba(225,235,255,1)', 'rgba(120,150,255,0)'), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  moonSpr.scale.setScalar(520); scene.add(moonSpr);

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
  const fog = new T.FogExp2(0xecc39c, 0.00024); scene.fog = fog;
  let fogScale = 1.0;
  const applyFog = () => { const p = TIME_PRESETS[currentTime] || TIME_PRESETS.golden; fog.density = p.fogDensity * fogScale; };

  /* ================= 시간대 ================= */
  let currentTime = 'golden';
  function setTimeOfDay(name) {
    const p = TIME_PRESETS[name] || TIME_PRESETS.golden;
    currentTime = name in TIME_PRESETS ? name : 'golden';
    const dir = new T.Vector3(...p.sunDir).normalize();
    skyUniforms.uTop.value.set(p.skyTop); skyUniforms.uHorizon.value.set(p.skyHorizon); skyUniforms.uBottom.value.set(p.skyBottom);
    skyUniforms.uSunDir.value.copy(dir); skyUniforms.uSunColor.value.set(p.sunColor);
    fog.color.set(p.fog); fog.density = p.fogDensity * fogScale;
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
    waterMat.color.set(p.waterColor); waterMat.emissive.set(p.waterEmissive); waterMat.roughness = p.waterRough;
    waterMat.emissiveIntensity = 0.15 + p.nightK * 0.55;
    glitterMat.opacity = p.glitter;
    for (const sp of cloudSprites) { sp.material.color.set(p.cloudColor); sp.material.opacity = p.cloudOp; }
    starMat.opacity = p.starOp;
    bldApi.setNight(p.nightK);
    roadsApi.setNight(p.nightK);
    landmarksApi.setNight(p.nightK);
    return p;
  }

  /* ================= 지면 조회 (복층 교량: refY 기준 가장 가까운 층) ================= */
  let refY = 0;
  function setRefY(y) { if (Number.isFinite(y)) refY = y; }
  function groundInfo(x, z, refYArg) {
    const targetY = refYArg === undefined ? refY : refYArg;
    const bh = roadsApi.bridgeHeightAt(x, z, targetY);
    const th = terrainHeight(x, z);
    const roadY=roadsApi.surfaceHeight(x,z);
    if (bh !== null) return { y: bh, bridge: true, water: false };
    if(roadY!==null)return {y:roadY,bridge:false,water:false};
    if (isWater(x,z) && th < WATER_Y + 1) return { y: WATER_Y, bridge: false, water: true };
    return { y: th, bridge: false, water: false };
  }
  function heightAt(x, z) { return groundInfo(x, z).y; }

  /* ================= 업데이트 ================= */
  let elapsed = 0;
  function update(dt, camera) {
    elapsed += dt;
    waterNormal.offset.x = elapsed * 0.012;
    waterNormal.offset.y = elapsed * 0.016;
    glitterTex.offset.x = -elapsed * 0.010;
    glitterTex.offset.y = elapsed * 0.014;
    for (const sp of cloudSprites) {
      const u = sp.userData;
      u.a += u.speed * dt;
      sp.position.x = Math.cos(u.a) * u.rad;
      sp.position.z = Math.sin(u.a) * u.rad;
      sp.position.y = u.baseY + Math.sin(elapsed * 0.05 + u.drift) * 20;
    }
    if (camera) {
      sky.position.set(camera.position.x, 0, camera.position.z);
      cloudGroup.position.set(camera.position.x * 0.35, 0, camera.position.z * 0.35);
      stars.position.set(camera.position.x, 0, camera.position.z);
    }
    roadsApi.update(dt, camera ? camera.position : null);
    if (camera) bldApi.update(camera.position.x, camera.position.z);
  }

  /* ================= 그래픽/렌더 거리 프리셋 (가볍게 · 보통 · 높음) ================= */
  const RENDER_PRESETS = {
    light:  { label: '가볍게', pixelCap: 1.25, roadRadius: 1300, markingRadius: 520, buildingDetail: 300, buildingRadius: 1500, fogScale: 1.9, far: 16000 },
    normal: { label: '보통',   pixelCap: 1.5,  roadRadius: 1800, markingRadius: 900, buildingDetail: 560, buildingRadius: 2200, fogScale: 1.15, far: 16000 },
    high:   { label: '높음',   pixelCap: 1.75, roadRadius: 2600, markingRadius: 1300, buildingDetail: 850, buildingRadius: 3000, fogScale: 0.85, far: 16000 },
  };
  let currentPreset = 'normal';
  function setRenderPreset(level, rendererObj) {
    const r = rendererObj || renderer;
    const key = RENDER_PRESETS[level] ? level : 'normal';
    currentPreset = key;
    const p = RENDER_PRESETS[key];
    const dpr = window.devicePixelRatio || 1;
    if (r) { try { r.setPixelRatio(Math.min(dpr, p.pixelCap)); } catch {} }
    roadsApi.setRenderConfig({ roadRadius: p.roadRadius, markingRadius: p.markingRadius });
    bldApi.setRenderConfig({ buildingDetail: p.buildingDetail, buildingRadius: p.buildingRadius });
    fogScale = p.fogScale; applyFog();
    treeGroup.visible = true;
    glitter.visible = key !== 'light';
    return p;
  }
  function setRenderDistance(r) {
    r = clamp(Number(r) || 1800, 500, 4200);
    const p = RENDER_PRESETS[currentPreset] || RENDER_PRESETS.normal;
    const k = r / p.roadRadius;
    roadsApi.setRenderConfig({ roadRadius: r, markingRadius: Math.min(1400, Math.max(300, r * 0.5)) });
    bldApi.setRenderConfig({ buildingDetail: clamp(p.buildingDetail * k, 200, 900), buildingRadius: clamp(r * 1.2, 600, 4200) });
    return r;
  }
  function setQuality(level, rendererObj) { return setRenderPreset(level === 'high' ? 'high' : level === 'light' ? 'light' : 'normal', rendererObj); }

  setTimeOfDay('golden');

  return {
    group, scene, terrain, waterMat, roads: roadsApi, landmarks: landmarksApi, landmarkViews,
    worldHalf: WORLD_HALF, waterY: WATER_Y,
    obstacleAt: (x, z, margin = 0) => landmarksApi.obstacleAt(x, z, margin)||roadsApi.fixtureBlocked(x,z,margin),
    landmarkObstacles: landmarksApi.obstacles,
    setTimeOfDay, get time() { return currentTime; }, TIME_PRESETS, groundInfo, heightAt,
    setRefY, getRefY: () => refY,
    update, setQuality, setRenderPreset, setRenderDistance, RENDER_PRESETS, getRenderPreset: () => currentPreset,
    prewarmBuildings: (x, z) => bldApi.prewarm(x, z),
    getRenderStats: () => ({ preset: currentPreset, roads: roadsApi.getRenderStats(), buildings: bldApi.getRenderStats() }),
    buildings: bldApi.boxes, buildingsNear: bldApi.buildingsNear, insideBuilding: bldApi.insideBuilding,
    buildingSkipped: bldApi.skipped, resolveStats: bldApi.resolveStats,
    stats: {
      buildings: bldApi.boxes.length, buildingFamilies: bldApi.familyCounts, trees: treeCount,
      roads: roadsApi.roadInfos.length, lamps: roadsApi.lampCount, signs: roadsApi.signCount,
      cars: roadsApi.traffic.count, carTypes: roadsApi.traffic.getStats ? roadsApi.traffic.getStats().types : null,
      terrainVerts: tp.count, landmarks: landmarks.length, buildingResolve: bldApi.resolveStats,
    },
  };
}

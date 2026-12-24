/* =========================================================
   landing/world.js — 공항 3D 월드 (픽셀 텍스처 · 실제 배치)
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import * as TX from './textures.js?v=20261223jumbo3';
import { airportStyle } from './data.js?v=20261224balance1';
import { makeFrame, pickGate, terminalNormal, terminalBasis, gateMeta, taxiwayPlan, taxiwayLetter, gateTaxiPoints } from './layout.js?v=20261211flight2';
import { buildObstacles, peakHeight, terrainHeightAt } from './obstacles.js?v=20261211scenery3';
import { getTerrain } from './terrain.js?v=20261204r1';
import { addPublicScenery, sceneryProfile } from './scenery-r16.js?v=20261211scenery3';
import { TERRAIN_BOX_HALF } from './terrain-data.js?v=20261204r1';

const D = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (() => { let s = 1234567; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();

function lambert(opts) { return new THREE.MeshLambertMaterial(opts); }

export class World {
  constructor(scene, renderer, airport, runwayEnd, optimization = false) {
    this.optimization = optimization; this.sceneryChunks = []; this.sceneryTick = 0;
    this.scene = scene;
    this.renderer = renderer;
    this.airport = airport;
    this.runwayEnd = runwayEnd;
    this.style = airportStyle(airport.id);
    this.frame = makeFrame(runwayEnd);
    this.gate = pickGate(airport, runwayEnd);
    // 지형·건물 충돌 형상 — physics.js 가 같은 데이터로 충돌을 판정합니다.
    this.obstacles = buildObstacles(airport, runwayEnd);
    this.group = new THREE.Group();
    this.group.name = 'airport-world';
    this.papi = [];
    this.radars = [];
    this.clouds = [];
    this.traffic = null;
    this.gateMarker = null;
    this.windsock = null;
    this.edgeLights = [];
    this.extras = [];
    this.smoke = [];
    this.staticAircraft = [];
    this.signs = [];
    this.skidMarks = [];
    this.skidGroup = null;
    this.support = null;
    this.build();
    scene.add(this.group);
  }

  addSceneryChunk(x,z,radius,create) {
    const c={x,z,radius,create,object:null}; this.sceneryChunks.push(c);
    if(!this.optimization){c.object=create();this.group.add(c.object);}
  }
  setOptimization(enabled){this.optimization=!!enabled;this.sceneryTick=0;if(!enabled)this.updateScenery(null);}
  updateScenery(camera){
    for(const c of this.sceneryChunks){
      const distance=camera?Math.hypot(camera.position.x-c.x,camera.position.z-c.z)-c.radius:0;
      const show=!this.optimization||distance< (c.object?7200:6000);
      if(show&&!c.object){c.object=c.create();this.group.add(c.object);}
      else if(!show&&c.object){this.group.remove(c.object);c.object.traverse(o=>{if(o.geometry)o.geometry.dispose();});c.object=null;}
    }
  }
  color(hex) { return new THREE.Color(hex); }

  texGround() {
    const t = TX.grassTexture(this.style.theme).clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(700, 700);
    return t;
  }

  dispose() {
    for (const o of this.extras) this.scene.remove(o);
    this.scene.remove(this.group);
    this.scene.fog = null;
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.extras = [];
  }

  build() {
    const { scene, style } = this;
    scene.background = new THREE.Color(style.skyBottom);
    // 먼 지형이 회색 벽처럼 뭉개지지 않도록 안개를 조금 멀리 두고 옅게 잡습니다.
    scene.fog = new THREE.Fog(new THREE.Color(style.haze), 6000, 36000);

    /* 하늘 — 캔버스 그라데이션 텍스처.
       예전 ShaderMaterial 은 색 공간 변환 없이 선형 값을 그대로 써서 지평선 부근이
       회색·노란색 띠로 뭉개졌습니다(기장 시점에서 앞유리를 가로막는 면처럼 보임). */
    const skyGeo = new THREE.SphereGeometry(26000, 48, 32);
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 8; skyCanvas.height = 1024;
    {
      const sc = skyCanvas.getContext('2d');
      const grad = sc.createLinearGradient(0, 0, 0, 1024);
      // v(텍스처 세로) 1 = 천정, 0.5 = 지평선. 지평선 바로 위만 옅은 연무로 두고
      // 5~10도만 올라가도 파란 하늘이 보이게 색 구간을 좁혔습니다.
      grad.addColorStop(0.000, style.skyTop);
      grad.addColorStop(0.440, style.skyTop);
      grad.addColorStop(0.478, style.skyBottom);
      grad.addColorStop(0.497, style.haze);
      grad.addColorStop(1.000, style.haze);
      sc.fillStyle = grad;
      sc.fillRect(0, 0, 8, 1024);
    }
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    skyTex.wrapS = skyTex.wrapT = THREE.ClampToEdgeWrapping;
    // 밉맵이 없는 단색 세로 그라데이션 텍스처 — 밉맵을 만들면 가로 줄무늬가 생깁니다.
    skyTex.generateMipmaps = false;
    skyTex.minFilter = THREE.LinearFilter;
    skyTex.magFilter = THREE.LinearFilter;
    skyTex.needsUpdate = true;
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false
    });
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(this.sky);
    this.extras.push(this.sky);

    /* 햇빛 */
    const hemi = new THREE.HemisphereLight(0xfff4dd, 0x5d6b54, 0.95);
    scene.add(hemi);
    this.extras.push(hemi);
    const sun = new THREE.DirectionalLight(0xfff1cf, 1.55);
    const rc = this.runwayEnd.center;
    sun.position.set(rc[0] - 1800, 2600, rc[1] + 2200);
    sun.target.position.set(rc[0], 0, rc[1]);
    sun.castShadow = true;
    const s = 2600;
    sun.shadow.camera.left = -s; sun.shadow.camera.right = s;
    sun.shadow.camera.top = s; sun.shadow.camera.bottom = -s;
    sun.shadow.camera.near = 200; sun.shadow.camera.far = 8000;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    scene.add(sun); scene.add(sun.target);
    this.extras.push(sun, sun.target);
    this.sun = sun;
    // 태양 스프라이트
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: TX.glowTexture('#fff0bb'), color: 0xffffff, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.62, fog: false
    }));
    sunSprite.position.copy(sun.position).multiplyScalar(2.6);
    sunSprite.scale.set(760, 760, 1);
    scene.add(sunSprite);
    this.extras.push(sunSprite);

    /* 땅/바다/섬 — 실제 지형(terrain.js)을 그대로 그립니다.
       바다·강은 26km 상자 마스크를 칠한 평면으로 덮고(투명한 칸은 잔디가 비침),
       상자 바깥은 ClampToEdge 로 가장자리 색이 이어져 지평선까지 물/땅이 계속됩니다. */
    this.terrain = getTerrain(this.airport);
    const ground = new THREE.Mesh(new THREE.BoxGeometry(72000, 3, 72000), lambert({ map: this.texGround() }));
    ground.position.set(0, -1.5, 0);
    ground.receiveShadow = true;
    this.group.add(ground);

    const BOX = TERRAIN_BOX_HALF * 2;          // 26 km — 마스크가 덮는 범위
    const SPAN = BOX * 2.31;                   // 물 평면이 그리는 범위 (textures.js 와 같은 값)
    const wTex = TX.terrainWaterTexture(style.theme, this.terrain);
    wTex.wrapS = wTex.wrapT = THREE.ClampToEdgeWrapping;
    wTex.repeat.set(1, 1);
    wTex.offset.set(0, 0);
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(SPAN, SPAN),
      new THREE.MeshLambertMaterial({ map: wTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, 0.09, 0);
    water.renderOrder = 1;
    this.group.add(water);
    this.waterMesh = water;

    this.buildFields();
    this.buildRoads();
    this.buildRunways();
    this.buildTerminals();
    this.buildTower();
    this.buildHangars();
    this.buildApronProps();
    this.buildFacilities();
    this.buildSignage();
    this.buildStaticTraffic();
    this.buildApproachLights();
    this.buildPapi();
    this.buildWindsock();
    this.buildDistantScenery();
    addPublicScenery(this);
    this.buildClouds();
    this.buildTraffic();
  }

  buildFields() {
    const rc = this.runwayEnd.center;
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        if (Math.abs(i) < 2 && Math.abs(j) < 2) continue;
        const w = 1250 + rand() * 650, d = 1050 + rand() * 800;
        const x = rc[0] + i * 1750 + (rand() - 0.5) * 350;
        const z = rc[1] + j * 1650 + (rand() - 0.5) * 350;
        if (this.airport.terminals.some(t => Math.hypot(t.x - x, t.z - z) < 950)) continue;
        if (this.terrain && this.terrain.isFacility(x, z)) continue;
        if (this.terrain.hills.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+Math.hypot(w,d)/2)) continue;
        if (this.terrain && (this.terrain.isWater(x, z) || this.terrain.isWater(x - w / 2, z - d / 2) ||
            this.terrain.isWater(x + w / 2, z - d / 2) || this.terrain.isWater(x - w / 2, z + d / 2) ||
            this.terrain.isWater(x + w / 2, z + d / 2))) continue;
        const kind = Math.abs(i * 7 + j * 3) % 4;
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), lambert({ map: TX.fieldTexture(kind) }));
        m.position.set(x, 0.05, z);
        m.receiveShadow = true;
        this.group.add(m);
        // 밭 경계 흙길
        const edge = new THREE.Mesh(new THREE.BoxGeometry(w + 40, 0.12, 34), lambert({ color: '#8b7a55' }));
        edge.position.set(x, 0.15, z - d / 2 - 18); this.group.add(edge);
      }
    }
  }

  buildRoads() {
    if (!this.airport.terminals?.length) return;
    const rc = { x: this.runwayEnd.center[0], z: this.runwayEnd.center[1] };
    const roadMat = lambert({ map: TX.roadTexture() });
    const serviceMat = lambert({ color: '#7f868b' });

    const addRoad = (a, b, width = 24, material = roadMat) => {
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 10) return;
      const road = new THREE.Mesh(new THREE.BoxGeometry(width, 0.36, len), material);
      road.position.set((a.x + b.x) / 2, 0.19, (a.z + b.z) / 2);
      road.rotation.y = Math.atan2(dx, dz);
      road.receiveShadow = true;
      this.group.add(road);
    };
    const addParking = (center, width, depth, angle = 0) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, depth), lambert({ map: TX.concreteTexture() }));
      p.position.set(center.x, 0.11, center.z);
      p.rotation.y = angle;
      p.receiveShadow = true;
      this.group.add(p);
      const stripeN = Math.max(4, Math.round(Math.max(width, depth) / 32));
      for (let i = 0; i < stripeN; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, Math.min(width, depth) * 0.72), new THREE.MeshBasicMaterial({ color: '#e7ecef' }));
        s.position.set(center.x + (i - (stripeN - 1) / 2) * 7.8 * Math.cos(angle), 0.21, center.z - (i - (stripeN - 1) / 2) * 7.8 * Math.sin(angle));
        s.rotation.y = angle + Math.PI / 2;
        this.group.add(s);
      }
    };
    const addLamp = (pos) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 18, 5), lambert({ color: '#6f7a80' }));
      pole.position.set(pos.x, 9, pos.z);
      this.group.add(pole);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(5, 1, 2), new THREE.MeshBasicMaterial({ color: '#ffe6a8' }));
      lamp.position.set(pos.x - 2, 18, pos.z);
      this.group.add(lamp);
    };

    const frontage = [];
    for (const t of this.airport.terminals) {
      const basis = terminalBasis(t);
      const toRun = { x: rc.x - t.x, z: rc.z - t.z };
      const airsideSign = (basis.normal.x * toRun.x + basis.normal.z * toRun.z) >= 0 ? 1 : -1;
      const landside = { x: -basis.normal.x * airsideSign, z: -basis.normal.z * airsideSign };
      const along = basis.along;
      const roadOffset = t.depth / 2 + 185;
      const road2Offset = t.depth / 2 + 320;
      const halfLen = t.length / 2 + 220;
      const center1 = { x: t.x + landside.x * roadOffset, z: t.z + landside.z * roadOffset };
      const center2 = { x: t.x + landside.x * road2Offset, z: t.z + landside.z * road2Offset };
      const p1a = { x: center1.x - along.x * halfLen, z: center1.z - along.z * halfLen };
      const p1b = { x: center1.x + along.x * halfLen, z: center1.z + along.z * halfLen };
      const p2a = { x: center2.x - along.x * (halfLen * 0.95), z: center2.z - along.z * (halfLen * 0.95) };
      const p2b = { x: center2.x + along.x * (halfLen * 0.95), z: center2.z + along.z * (halfLen * 0.95) };
      addRoad(p1a, p1b, 28, roadMat);
      addRoad(p2a, p2b, 18, serviceMat);
      frontage.push({ a: p1a, b: p1b, center: center1, along, t });

      // 터미널 접근 연결도로
      for (const u of [-0.36, 0, 0.36]) {
        const from = { x: t.x + along.x * (halfLen * u), z: t.z + along.z * (halfLen * u) };
        const mid = { x: from.x + landside.x * (roadOffset - 26), z: from.z + landside.z * (roadOffset - 26) };
        const to = { x: from.x + landside.x * road2Offset, z: from.z + landside.z * road2Offset };
        addRoad(from, mid, 14, serviceMat);
        addRoad(mid, to, 12, serviceMat);
      }

      // 주차장/버스 구역
      addParking({ x: t.x + landside.x * (road2Offset + 90), z: t.z + landside.z * (road2Offset + 90) }, Math.max(120, t.depth + 70), Math.min(220, t.length * 0.48), t.angle * D);
      addParking({ x: t.x + landside.x * (roadOffset + 68), z: t.z + landside.z * (roadOffset + 68) }, Math.max(70, t.depth + 20), Math.min(170, t.length * 0.28), t.angle * D);

      for (const u of [-0.42, -0.18, 0.1, 0.38]) {
        addLamp({ x: center1.x + along.x * halfLen * u, z: center1.z + along.z * halfLen * u });
      }
    }
    // 서로 다른 터미널 frontage 도로를 연결
    for (let i = 1; i < frontage.length; i++) {
      addRoad(frontage[i - 1].center, frontage[i].center, 22, roadMat);
    }
  }

  buildRunways() {
    const seen = new Set();
    for (const r of this.airport.runways) {
      const key = `${r.center[0]}-${r.center[1]}-${r.length}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const active = r === this.runwayEnd.runway;
      const g = new THREE.Group();
      // 활주로·어깨를 주변 밭/지면보다 0.4m 높입니다.
      // 같은 높이에 겹친 넓은 평면들이 멀리서 z-파이팅을 일으켜, 기장 시점 앞유리에
      // 회색·노란색 큰 얼룩(가림면처럼 보임)이 생기는 것을 막습니다.
      g.position.set(r.center[0], 0.4, r.center[1]);
      g.rotation.y = r.hdg[0] * D;
      // 어깨
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(r.width + 22, 0.18, r.length + 120), lambert({ color: '#8d9398' }));
      shoulder.position.y = 0.06; shoulder.receiveShadow = true;
      g.add(shoulder);
      const geom = new THREE.BoxGeometry(r.width, 0.22, r.length);
      const map = TX.runwayTexture(r);
      const top = lambert({ map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const side = lambert({ color: active ? '#565c62' : '#4c5156' });
      const mesh = new THREE.Mesh(geom, [side, side, top, side, side, side]);
      mesh.position.y = 0.2;
      mesh.receiveShadow = true;
      g.add(mesh);
      // 활주로 등 — 인스턴스 개수를 먼저 세어 버퍼를 넘지 않게 만듭니다.
      // (예전에는 count 를 floor 로 계산해 두고 루프는 더 많이 채운 뒤 inst.count=n 으로
      //  버퍼 크기를 넘겨 읽었고, 그 쓰레기 행렬이 화면을 덮는 거대한 회색·노란 면으로
      //  그려져 기장 시점 앞유리를 가렸습니다.)
      const lightGeo = new THREE.BoxGeometry(2.2, 0.6, 2.2);
      const lightMat = lambert({ color: active ? '#fff4c0' : '#b9c3cc', emissive: active ? '#5a5230' : '#20262a' });
      const edgeSpots = [];
      for (let z = 0; z < r.length; z += 60) {
        for (const sideX of [-1, 1]) edgeSpots.push([sideX * (r.width / 2 + 3), 0.8, -r.length / 2 + z]);
      }
      const inst = new THREE.InstancedMesh(lightGeo, lightMat, edgeSpots.length);
      const m4 = new THREE.Matrix4();
      edgeSpots.forEach(([x, y, z], i) => { m4.makeTranslation(x, y, z); inst.setMatrixAt(i, m4); });
      inst.instanceMatrix.needsUpdate = true;
      inst.count = edgeSpots.length;
      inst.frustumCulled = false;
      g.add(inst);
      // 문턱 등 (초록/빨강) — 인스턴싱
      const thGeo = new THREE.BoxGeometry(2, 0.8, 2);
      const ths = new THREE.InstancedMesh(thGeo, lambert({ color: '#5eff8a', emissive: '#1d5c2c' }), 11);
      const ends = new THREE.InstancedMesh(thGeo, lambert({ color: '#ff5e5e', emissive: '#5c1d1d' }), 11);
      const tm = new THREE.Matrix4();
      let ti2 = 0;
      for (let i = -10; i <= 10; i += 2) {
        tm.makeTranslation(i * (r.width / 22), 0.8, -r.length / 2 + 2); ths.setMatrixAt(ti2, tm);
        tm.makeTranslation(i * (r.width / 22), 0.8, r.length / 2 - 2); ends.setMatrixAt(ti2, tm);
        ti2++;
      }
      ths.instanceMatrix.needsUpdate = true;
      ends.instanceMatrix.needsUpdate = true;
      g.add(ths, ends);
      // 활주로 번호 표지 (3D 텍스트 대신 표지판)
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), new THREE.MeshBasicMaterial({ map: TX.signTexture(r.designator[0], '#2f3438', '#f2f2e8'), transparent: true }));
      sign.position.set(0, 0.35, -r.length / 2 + 45);
      sign.rotation.x = -Math.PI / 2;
      sign.rotation.z = Math.PI;
      g.add(sign);
      this.group.add(g);
      if (active) this.activeRunwayGroup = g;
    }
    this.buildTaxiways();
  }

  buildTaxiways() {
    const r = this.runwayEnd.runway;
    const f = this.frame;
    const half = r.width / 2;
    const hd = this.runwayEnd.heading * D;
    const mat = lambert({ map: TX.taxiwayTexture() });
    const yellow = new THREE.MeshBasicMaterial({ color: '#f2c235' });
    const blueLights = [];
    const plan = taxiwayPlan(r, this.airport);
    this.taxiPlan = plan;
    // 모든 유도로를 활주로 로컬 좌표계 그룹에 넣습니다 (x=오른쪽, z=진행방향)
    const taxi = new THREE.Group();
    taxi.position.set(f.threshold.x, 0, f.threshold.z);
    taxi.rotation.y = hd;
    this.taxiGroup = taxi;
    this.group.add(taxi);

    for (const side of [-1, 1]) {
      const laneX = side * (half + 48);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(24, 0.15, r.length + 260), mat);
      slab.position.set(laneX, 0.12, r.length / 2);
      slab.receiveShadow = true;
      taxi.add(slab);
      // 노란 유도선
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.03, r.length + 250), yellow);
      line.position.set(laneX, 0.215, r.length / 2);
      taxi.add(line);
      // 유도로 연결로 (활주로 ↔ 평행 유도로) — 공항 데이터의 분기점 목록과 같은 위치
      for (const cn of plan.connectors) {
        const z = cn.z;
        const c = new THREE.Mesh(new THREE.BoxGeometry(half + 48 - half + 8, 0.14, 26), mat);
        c.position.set(side * (half + 30), 0.13, z);
        taxi.add(c);
        const cl = new THREE.Mesh(new THREE.BoxGeometry(56, 0.03, 0.7), yellow);
        cl.position.set(side * (half + 30), 0.22, z);
        taxi.add(cl);
        // 분기점 이름 표지 (연결로 문자)
        const label = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6),
          new THREE.MeshBasicMaterial({ map: TX.taxiSignTexture(cn.letter, 'dir'), transparent: true, side: THREE.DoubleSide }));
        label.position.set(side * (half + 74), 2.4, z + 15);
        label.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        taxi.add(label);
        this.signs.push(label);
        // 유도로 가장자리 파란 등
        for (const s2 of [-1, 1]) {
          blueLights.push([laneX + s2 * 13, z - 10], [laneX + s2 * 13, z + 10]);
        }
      }
      // 평행 유도로 가장자리 파란 등
      for (let z = 40; z < r.length + 200; z += 64) {
        for (const s2 of [-1, 1]) blueLights.push([laneX + s2 * 13, z]);
      }
    }
    if (blueLights.length) {
      const geo = new THREE.BoxGeometry(1.2, 0.5, 1.2);
      const inst = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#3f8bff' }), blueLights.length);
      const m4 = new THREE.Matrix4();
      blueLights.forEach(([x, z], i) => { m4.makeTranslation(x, 0.55, z); inst.setMatrixAt(i, m4); });
      taxi.add(inst);
      this.taxiLights = inst;
    }

    // 게이트로 이어지는 유도로 + 아프론 + 유도선
    if (this.gate) {
      const gl = f.toLocal(this.gate.x, this.gate.z);
      const side = Math.sign(gl.x) || 1;
      const laneX = side * (half + 48);
      const meta = gateMeta(this.gate, this.runwayEnd);
      const lead = meta ? f.toLocal(meta.lead.x, meta.lead.z) : { x: gl.x + side * 40, z: gl.z };
      const spine = meta ? f.toLocal(meta.spine.x, meta.spine.z) : { x: gl.x + side * 84, z: gl.z };
      const taxiZ = clamp(spine.z, 150, r.length + 900);
      const pts = gateTaxiPoints(f, this.gate);
      const addStrip = (a, b, width, material, y = 0.13) => {
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 2) return;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(width, 0.15, len), material);
        seg.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2);
        seg.rotation.y = Math.atan2(dx, dz);
        seg.receiveShadow = true;
        taxi.add(seg);
      };
      const addLine = (a, b, width = 0.7, y = 0.22) => {
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 2) return;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(width, 0.03, len), yellow);
        seg.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2);
        seg.rotation.y = Math.atan2(dx, dz);
        taxi.add(seg);
      };

      // 터미널 전면 아프론 패드
      const apronW = Math.max(260, Math.abs(spine.x - gl.x) + 180);
      const apronD = Math.max(220, Math.abs(spine.z - gl.z) + 180);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(apronW, 0.16, apronD), lambert({ map: TX.concreteTexture() }));
      apron.position.set((spine.x + gl.x) / 2, 0.14, (spine.z + gl.z) / 2);
      apron.receiveShadow = true;
      taxi.add(apron);

      // 실제 경로와 일치하는 지상 유도선
      for (let i = 0; i < pts.length - 1; i++) {
        addStrip(pts[i], pts[i + 1], i === 0 ? 24 : (i === 1 ? 20 : 16), mat);
        addLine(pts[i], pts[i + 1]);
      }

      // 게이트 표시 링
      const mark = new THREE.Mesh(new THREE.RingGeometry(10, 14, 16), new THREE.MeshBasicMaterial({ color: '#ffd447', side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
      mark.rotation.x = -Math.PI / 2;
      mark.position.set(gl.x, 0.26, gl.z);
      taxi.add(mark);
      this.gateMarker = mark;
      // 게이트 번호 간판 (기둥)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 7, 5), lambert({ color: '#c9d2d6' }));
      pole.position.set(gl.x + side * 24, 3.5, gl.z);
      taxi.add(pole);
      const num = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 3.6), new THREE.MeshBasicMaterial({ map: TX.gateSignTexture(this.gate.number, this.gate.terminal), transparent: true, side: THREE.DoubleSide }));
      num.position.set(gl.x + side * 24, 7.4, gl.z);
      num.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      taxi.add(num);
      // 바닥에 그린 GATE 번호
      const paint = new THREE.Mesh(new THREE.PlaneGeometry(30, 8), new THREE.MeshBasicMaterial({ map: TX.signTexture('GATE ' + this.gate.number, '#8d9499', '#ffd447'), transparent: true, opacity: 0.85 }));
      paint.rotation.x = -Math.PI / 2;
      paint.position.set(gl.x, 0.24, gl.z + 26);
      taxi.add(paint);
      this.gateLocal = gl;
      this.gateSide = side;
      // 유도 요원 (마셜) — 토잉/푸시백 때만 보입니다.
      const marshal = new THREE.Group();
      marshal.position.set(gl.x + side * 26, 0, gl.z + 14);
      const bodyM = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.6), lambert({ color: '#ff9f1c' }));
      bodyM.position.y = 0.9; marshal.add(bodyM);
      const headM = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), lambert({ color: '#c9946a' }));
      headM.position.y = 1.9; marshal.add(headM);
      const wands = [];
      for (const s of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(s * 0.5, 1.35, 0);
        const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 6), new THREE.MeshBasicMaterial({ color: '#ff3b30' }));
        wand.position.y = 0.55; arm.add(wand);
        marshal.add(arm);
        wands.push(arm);
      }
      marshal.visible = false;
      this.marshal = { group: marshal, wands };
      taxi.add(marshal);
      this.buildGateSupport();
    }
  }

  buildTerminals() {
    for (const t of this.airport.terminals) {
      const g = new THREE.Group();
      g.position.set(t.x, 0, t.z);
      g.rotation.y = t.angle * D;
      const h = t.height || 22;
      const tone = Math.abs(Math.round(t.x)) % 3;
      const wall = TX.terminalWallTexture(this.style.theme, tone);
      const glassTex = TX.terminalGlassTexture(this.style.theme, tone);
      const glassTexSide = glassTex.clone(); glassTexSide.needsUpdate = true;
      glassTexSide.wrapS = glassTexSide.wrapT = THREE.RepeatWrapping;
      glassTexSide.repeat.set(Math.max(2, Math.round(t.length / 56)), 3);
      glassTexSide.magFilter = THREE.NearestFilter;
      const roof = TX.terminalRoofTexture(this.style.theme);
      const wallMat = lambert({ map: wall });
      const roofMat = lambert({ map: roof });
      const glassMat = lambert({ map: glassTexSide });
      const box = new THREE.Mesh(new THREE.BoxGeometry(t.depth, h, t.length), [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat]);
      box.position.y = h / 2;
      box.castShadow = true; box.receiveShadow = true;
      g.add(box);
      // 커튼월 유리 파사드 (픽셀 격자 텍스처) — 창문 띠를 건물 앞뒤로 살짝 돌출
      const glassBand = new THREE.Mesh(new THREE.BoxGeometry(t.depth + 1.6, h * 0.42, t.length + 1.6),
        [glassMat, glassMat, roofMat, roofMat, glassMat, glassMat]);
      glassBand.position.y = h * 0.62;
      g.add(glassBand);
      // 캐노피 (출입구 위 얇은 지붕)
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(t.depth + 20, 0.9, t.length * 0.9), lambert({ color: '#cfd8da' }));
      canopy.position.y = h * 0.42;
      g.add(canopy);
      // 곡면(배럴) 지붕 — 큰 터미널만
      if (h >= 26 && sceneryProfile(this.airport.id).roof !== "flat") {
        const roofR = t.depth * 0.42, roofH = Math.min(12, roofR * 0.3);
        // 반원통 지붕 — 양 끝을 막아 옆에서도 검은 테두리만 보이지 않게 합니다.
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(roofR, roofR, t.length * 0.94, 14, 1, false, Math.PI / 2, Math.PI),
          new THREE.MeshLambertMaterial({ map: roof, color: '#e6ecee', side: THREE.DoubleSide }));
        barrel.rotation.x = Math.PI / 2;
        barrel.scale.y = roofH / roofR;
        barrel.position.y = h - 1;
        g.add(barrel);
        const crown = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, t.length * 0.94), lambert({ color: '#dde4e6' }));
        crown.position.y = h - 1 + roofH;
        g.add(crown);
      }
      // Airport-specific visual accents; illustrative, not surveyed geometry.
      const styles={ICN:["#c9dce1",8],GMP:["#a8b8c2",5],CJU:["#aabdb8",6],PUS:["#b3d0d3",7],HND:["#b4c5d5",9],NRT:["#c7c9bc",6],KIX:["#d4d8db",12],HKG:["#dce7e9",10],SIN:["#a8c5b5",8],JFK:["#a7b7c7",7]};
      const [accent,bays]=styles[this.airport.id]||["#bdc7cd",6];
      const trim=lambert({color:accent});
      for(let i=0;i<bays;i++){
        const z=(i+.5-bays/2)*t.length/bays;
        const rib=new THREE.Mesh(new THREE.BoxGeometry(t.depth+2,.8,Math.min(3,t.length/bays*.1)),trim);
        rib.position.set(0,h+.4,z);g.add(rib);
        for(const side of [-1,1]){
          const mullion=new THREE.Mesh(new THREE.BoxGeometry(1,h*.40,1.5),trim);
          mullion.position.set(side*(t.depth/2+1),h*.62,z);g.add(mullion);
        }
      }
      // 지붕 설비
      for (let i = 0; i < Math.min(10, Math.floor(t.length / 90)); i++) {
        const ac = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 14), lambert({ color: '#9aa3a8' }));
        ac.position.set((rand() - 0.5) * t.depth * 0.5, h + 2, (rand() - 0.5) * t.length * 0.85);
        ac.castShadow = true;
        g.add(ac);
      }
      // 간판
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(160, t.length * 0.6), 14), new THREE.MeshBasicMaterial({ map: TX.signTexture(t.name, '#14304a', '#ffe9a8'), transparent: true }));
      sign.position.set(0, h + 10, 0);
      sign.rotation.y = 0;
      g.add(sign);
      // 탑승교
      if (t.name.includes('터미널') || t.name.includes('콘코스')) {
        const n = Math.min(8, Math.max(2, Math.floor(t.length / 180)));
        const baseNo = 10 + (Math.abs(Math.round(t.x + t.z)) % 40);
        for (let i = 0; i < n; i++) {
          const z = (i - (n - 1) / 2) * (t.length / n);
          // 게이트마다 탑승교 각도를 조금씩 달리해 실제 주기장처럼 보이게 합니다.
          const swing = ((i % 3) - 1) * (9 + (i % 2) * 4) * D;
          const arm = new THREE.Group();
          arm.position.set(t.depth / 2 + 4, 8, z);
          arm.rotation.y = swing;
          g.add(arm);
          const bridge = new THREE.Mesh(new THREE.BoxGeometry(24, 4, 8), lambert({ map: glassTexSide }));
          bridge.position.set(13, 0, 0);
          arm.add(bridge);
          const bridge2 = new THREE.Mesh(new THREE.BoxGeometry(15, 3.6, 7), lambert({ color: '#c9d2d6' }));
          bridge2.position.set(31, -0.1, 0);
          arm.add(bridge2);
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 8, 6), lambert({ color: '#7d878c' }));
          leg.position.set(26, -4, 0);
          arm.add(leg);
          // 제트브리지 로툰다 + 게이트 번호 간판
          const rot = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 5.2, 8), lambert({ color: '#b9c5cb' }));
          rot.position.set(t.depth / 2 + 4, 8, z);
          g.add(rot);
          const cab = new THREE.Mesh(new THREE.BoxGeometry(5, 4, 6), lambert({ color: '#aab7bd' }));
          cab.position.set(38, -0.2, 0);
          arm.add(cab);
          const door = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3), new THREE.MeshBasicMaterial({ color: '#26333d', side: THREE.DoubleSide }));
          door.position.set(40.6, -0.2, 0);
          door.rotation.y = Math.PI / 2;
          arm.add(door);
          const no = baseNo + i * 2;
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshBasicMaterial({ map: TX.gateSignTexture(no, ''), transparent: true, side: THREE.DoubleSide }));
          sign.position.set(t.depth / 2 + 4.4, 16, z);
          sign.rotation.y = Math.PI / 2;
          g.add(sign);
          this.signs.push(sign);
          // 게이트 대기 표시 (아프론 바닥)
          const standNo = new THREE.Mesh(new THREE.PlaneGeometry(18, 6), new THREE.MeshBasicMaterial({ map: TX.signTexture(String(no), '#8d9499', '#ffd447'), transparent: true, opacity: 0.9 }));
          standNo.rotation.x = -Math.PI / 2;
          standNo.position.set(t.depth / 2 + 62, 0.24, z);
          g.add(standNo);
        }
      }
      // 콘크리트 아프론
      const apron = new THREE.Mesh(new THREE.BoxGeometry(t.depth + 260, 0.18, t.length + 160), lambert({ map: TX.concreteTexture() }));
      apron.position.set(0, 0.1, 0);
      apron.receiveShadow = true;
      g.add(apron);
      // 파사드 간판 (활주로 쪽)
      for (const side of [-1, 1]) {
        const facade = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(220, t.length * 0.7), 16), new THREE.MeshBasicMaterial({ map: TX.signTexture(t.name, '#173b5e', '#ffe9a8'), transparent: true }));
        facade.position.set(side * (t.depth / 2 + 0.6), h * 0.72, 0);
        facade.rotation.y = side * Math.PI / 2;
        g.add(facade);
      }
      // 지붕 난간
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(t.depth + 4, 2, t.length + 4), lambert({ color: '#b9c1c2' }));
      parapet.position.y = h + 1;
      g.add(parapet);
      this.group.add(g);
    }
    // 탑승동(콘코스) 연결 스카이브리지 — obstacles.js 의 상자와 같은 위치·크기
    const bridge = this.obstacles.boxes.find(b => b.kind === 'skybridge');
    if (bridge) {
      const y = bridge.y1 - 4.3;
      const len = bridge.d;
      const sg = new THREE.Group();
      sg.position.set(bridge.x, y, bridge.z);
      sg.rotation.y = bridge.angle;
      const glass = TX.terminalGlassTexture(this.style.theme, 1).clone();
      glass.needsUpdate = true; glass.wrapS = glass.wrapT = THREE.RepeatWrapping;
      glass.repeat.set(Math.max(2, Math.round(len / 40)), 2);
      const tube = new THREE.Mesh(new THREE.BoxGeometry(bridge.w, 7, len), lambert({ map: glass }));
      sg.add(tube);
      const top = new THREE.Mesh(new THREE.BoxGeometry(bridge.w + 1.4, 0.8, len), lambert({ color: '#d5dee0' }));
      top.position.y = 3.9; sg.add(top);
      for (const k of [-0.28, 0.28]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, y, 6), lambert({ color: '#98a4a8' }));
        pier.position.set(0, -y / 2, len * k);
        sg.add(pier);
      }
      this.group.add(sg);
      this.skybridge = sg;
    }
  }

  buildTower() {
    if (!this.airport.tower) return;
    const [x, z] = this.airport.tower;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const sides=({ICN:12,GMP:8,CJU:10,PUS:6,HND:12,NRT:8,KIX:10,HKG:12,SIN:16,JFK:8})[this.airport.id]||8;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(13, 16, 18, sides), lambert({ color: '#c4c9c8' }));
    base.position.y = 9; base.castShadow = true; g.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(7, 9, 42, sides), lambert({ map: TX.towerTexture() }));
    shaft.position.y = 38; shaft.castShadow = true; g.add(shaft);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(11, 9, 12, sides), lambert({ map: TX.towerTexture() }));
    cab.position.y = 64; g.add(cab);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 1.5, sides), lambert({ color: '#6b7478' }));
    roof.position.y = 70.5; g.add(roof);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 18, 5), lambert({ color: '#d5d9d9' }));
    antenna.position.y = 80; g.add(antenna);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.3, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff4b4b' }));
    beacon.position.y = 89; g.add(beacon);
    this.beacon = beacon;
    const radar = new THREE.Mesh(new THREE.BoxGeometry(18, 1.2, 4), lambert({ color: '#e8ecec' }));
    radar.position.y = 72; g.add(radar);
    this.radars.push(radar);
    this.group.add(g);
  }

  buildHangars() {
    const list = this.obstacles.boxes.filter(b => b.kind === 'hangar');
    list.forEach((h, i) => {
      const g = new THREE.Group();
      g.position.set(h.x, 0, h.z);
      g.rotation.y = h.angle;
      const bodyH = h.bodyH || h.y1;
      const body = new THREE.Mesh(new THREE.BoxGeometry(h.w, bodyH, h.d), lambert({ map: TX.hangarTexture(i) }));
      body.position.y = bodyH / 2; body.castShadow = true; g.add(body);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(h.w / 2, h.w / 2, h.d, 12, 1, false, 0, Math.PI), lambert({ color: '#8c9994' }));
      roof.rotation.z = Math.PI / 2;
      roof.position.y = bodyH; g.add(roof);
      const door = new THREE.Mesh(new THREE.BoxGeometry(60, 22, 2), lambert({ color: '#5b666b' }));
      door.position.set(0, 11, h.d / 2 + 1); g.add(door);
      this.group.add(g);
    });
  }

  buildApronProps() {
    const t = this.airport.terminals[0];
    if (!t) return;
    // 연료 탱크 — 장애물 목록과 같은 자리에 그립니다.
    for (const tankDef of this.obstacles.boxes.filter(b => b.kind === 'tank')) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 20, 12), lambert({ color: '#d7dcda' }));
      tank.position.set(tankDef.x, 10, tankDef.z);
      tank.castShadow = true;
      this.group.add(tank);
    }
    // 지상 지원 차량
    const colors = ['#e5b93f', '#dfe3e2', '#c94a3d', '#4a7db0'];
    for (let i = 0; i < 14; i++) {
      const v = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 14), lambert({ color: colors[i % colors.length] }));
      body.position.y = 2.4; v.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(7, 2.8, 5), lambert({ color: '#f2f4f2' }));
      cab.position.set(0, 4.4, 3); v.add(cab);
      const wheelGeo = new THREE.CylinderGeometry(1.2, 1.2, 1, 8);
      for (const [wx, wz] of [[-3.5, -4], [3.5, -4], [-3.5, 4], [3.5, 4]]) {
        const w = new THREE.Mesh(wheelGeo, lambert({ color: '#24292c' }));
        w.rotation.z = Math.PI / 2; w.position.set(wx, 1.2, wz); v.add(w);
      }
      const ang = (t.angle + 90 + (rand() - 0.5) * 60) * D;
      v.position.set(t.x + Math.cos(ang) * (t.depth / 2 + 120 + rand() * 220), 0, t.z + Math.sin(ang) * (t.depth / 2 + 120 + rand() * 220));
      v.rotation.y = rand() * 6.28;
      this.group.add(v);
    }
  }

  /* ---------------- 공항 시설 밀도: 화물청사 · 소방서 · ILS · 레이더 ---------------- */
  buildFacilities() {
    const f = this.frame, ap = this.airport, r = this.runwayEnd.runway;
    if (!ap.terminals.length) return;
    const hd = this.runwayEnd.heading * D;
    // 화물청사 — obstacles.js 가 정한 자리(충돌 상자)에 그대로 그립니다.
    const cargoDefs = this.obstacles.boxes.filter(b => b.kind === 'cargo');
    cargoDefs.forEach((def, i) => {
      const g = new THREE.Group();
      g.position.set(def.x, 0, def.z);
      g.rotation.y = def.angle;
      const body = new THREE.Mesh(new THREE.BoxGeometry(def.w, def.y1, def.d), lambert({ map: TX.hangarTexture(i) }));
      body.position.y = def.y1 / 2; body.castShadow = true; g.add(body);
      for (let d = 0; d < 3; d++) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(3, 14, 42), lambert({ color: '#4f5a60' }));
        door.position.set(61, 7, (d - 1) * 58);
        g.add(door);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(1, 1.2, 42), lambert({ color: '#e8b23c' }));
        stripe.position.set(62.5, 14.6, (d - 1) * 58);
        g.add(stripe);
      }
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(84, 10), new THREE.MeshBasicMaterial({ map: TX.signTexture(ap.city + ' 화물청사', '#12222e', '#ffd447'), transparent: true }));
      sign.position.set(61.5, 17, 0);
      sign.rotation.y = Math.PI / 2;
      g.add(sign);
      this.signs.push(sign);
      // ULD 컨테이너 야적장
      for (let c = 0; c < 9; c++) {
        const col = ['#c9d2d6', '#3f7fa8', '#e8b23c'][c % 3];
        const box = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 4), lambert({ color: col }));
        box.position.set(70 + (c % 3) * 8, 1.6, -50 + Math.floor(c / 3) * 9);
        g.add(box);
      }
      this.group.add(g);
    });
    // 소방서 (관제탑 옆) — 충돌 상자와 같은 위치
    for (const def of this.obstacles.boxes.filter(b => b.kind === 'fire')) {
      const g = new THREE.Group();
      g.position.set(def.x, 0, def.z);
      g.rotation.y = def.angle;
      const body = new THREE.Mesh(new THREE.BoxGeometry(def.w, def.y1, def.d), new THREE.MeshLambertMaterial({ map: TX.brickTexture() }));
      body.position.y = def.y1 / 2; body.castShadow = true; g.add(body);
      for (let d = 0; d < 3; d++) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(12, 9, 2), lambert({ color: '#b83a2f' }));
        door.position.set((d - 1) * 18, 4.6, 17.2);
        g.add(door);
      }
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(40, 6), new THREE.MeshBasicMaterial({ map: TX.signTexture('FIRE ' + ap.city, '#b83a2f', '#ffffff'), transparent: true }));
      sign.position.set(0, 10.6, 17.4);
      g.add(sign);
      this.signs.push(sign);
      // 소방차 2대
      for (let i = 0; i < 2; i++) {
        const truck = new THREE.Group();
        const b = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 14), lambert({ color: '#c9322b' }));
        b.position.y = 2.2; truck.add(b);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.6, 4), lambert({ color: '#f0f0ea' }));
        cab.position.set(0, 4.6, 4.4); truck.add(cab);
        truck.position.set(-14 + i * 14, 0, 24);
        g.add(truck);
      }
      this.group.add(g);
    }
    // 제빙 패드 (게이트 아프론 옆)
    if (this.gateLocal) {
      const g = new THREE.Group();
      const gl = this.gateLocal, side = this.gateSide || 1;
      const wx = f.toWorld(gl.x + side * 120, gl.z - 150);
      g.position.set(wx.x, 0, wx.z);
      g.rotation.y = hd;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(150, 0.16, 110), new THREE.MeshLambertMaterial({ map: TX.concreteTexture() }));
      pad.position.y = 0.14; pad.receiveShadow = true; g.add(pad);
      const ring = new THREE.Mesh(new THREE.RingGeometry(22, 24, 20), new THREE.MeshBasicMaterial({ color: '#ffd447' }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.24; g.add(ring);
      for (let i = 0; i < 2; i++) {
        const t = new THREE.Group();
        const b = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 12), lambert({ color: '#e8e4d4' }));
        b.position.y = 2.2; t.add(b);
        const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 12, 6), lambert({ color: '#8fa3ad' }));
        boom.position.set(0, 7, 3); boom.rotation.z = 0.5; t.add(boom);
        t.position.set(-40 + i * 80, 0, 30);
        g.add(t);
      }
      this.group.add(g);
    }
    // ILS 로컬라이저 (활주로 끝 바깥)
    const loc = new THREE.Group();
    const lp = f.toWorld(0, r.length + 190);
    loc.position.set(lp.x, 0, lp.z);
    loc.rotation.y = hd;
    for (let i = -4; i <= 4; i++) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.2, 4), lambert({ color: '#d8dcda' }));
      mast.position.set(i * 3.4, 2.1, 0);
      loc.add(mast);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.25, 0.35), lambert({ color: '#f0f0ea' }));
      bar.position.set(i * 3.4, 4.1, 0);
      loc.add(bar);
    }
    const shelter = new THREE.Mesh(new THREE.BoxGeometry(6, 3.4, 5), lambert({ color: '#e2e4dc' }));
    shelter.position.set(0, 1.7, 14);
    loc.add(shelter);
    this.group.add(loc);
    this.localizer = loc;
    // 글라이드슬로프 안테나 (문턱 옆 300m)
    const gs = new THREE.Group();
    const gp = f.toWorld(-(r.width / 2 + 62), 300);
    gs.position.set(gp.x, 0, gp.z);
    gs.rotation.y = hd;
    const gsBase = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 5), lambert({ color: '#e2e4dc' }));
    gsBase.position.y = 2; gs.add(gsBase);
    for (let i = 0; i < 2; i++) {
      const ant = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, 0.6), lambert({ color: '#f4f4ec' }));
      ant.position.set(0, 4.4 + i * 1.4, -1);
      gs.add(ant);
    }
    this.group.add(gs);
    // 레이더 (회전)
    if (ap.tower) {
      const rg = new THREE.Group();
      rg.position.set(ap.tower[0] - 46, 0, ap.tower[1] - 40);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 6, 8), lambert({ color: '#c4c9c8' }));
      base.position.y = 3; rg.add(base);
      const dish = new THREE.Mesh(new THREE.BoxGeometry(16, 3, 1.2), lambert({ color: '#e8ecec' }));
      dish.position.y = 8; rg.add(dish);
      this.radars.push(dish);
      this.group.add(rg);
    }
  }

  /* ---------------- 표지판: 활주로 잔여거리 · 유도로 문자 · 홀딩 ---------------- */
  buildSignage() {
    const f = this.frame, r = this.runwayEnd.runway;
    const hd = this.runwayEnd.heading * D;
    const g = new THREE.Group();
    g.position.set(f.threshold.x, 0, f.threshold.z);
    g.rotation.y = hd;
    const board = (tex, x, z, size, y = 2.6) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, y, 4), lambert({ color: '#9aa3a7' }));
      pole.position.set(x, y / 2, z);
      g.add(pole);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
      p.position.set(x, y + size[1] / 2 - 0.4, z);
      g.add(p);
      this.signs.push(p);
      return p;
    };
    // 활주로 잔여거리 표지판 (오른쪽)
    for (const m of [1000, 600, 300]) {
      if (r.length - m < 150) continue;
      board(TX.distanceSignTexture(m), r.width / 2 + 16, r.length - m, [3.2, 4.6], 2.2);
    }
    // 유도로 문자 표지 — 공항 데이터의 평행 유도로/분기점 이름과 일치
    const plan = this.taxiPlan || taxiwayPlan(r, this.airport);
    for (const side of [-1, 1]) {
      const letter = taxiwayLetter(plan, side);
      for (let z = 240; z < r.length - 150; z += 230) {
        board(TX.taxiSignTexture(letter), side * (r.width / 2 + 78), z, [3.4, 3.4], 1.9);
      }
      // 분기점 표지 (연결로 이름 + 합류 방향)
      for (const cn of plan.connectors) {
        board(TX.taxiSignTexture(cn.letter), side * (r.width / 2 + 60), cn.z + 22, [3.4, 3.4], 1.9);
      }
      // 홀딩 포지션 표지
      board(TX.taxiSignTexture(this.runwayEnd.designator, 'hold'), side * (r.width / 2 + 78), 96, [3.6, 3.6], 1.9);
    }
    // 활주로 지정 표지 (문턱 옆)
    board(TX.signTexture('RWY ' + this.runwayEnd.designator, '#111417', '#ffd447'), -(r.width / 2 + 20), 40, [9, 3.6], 2.4);
    this.group.add(g);
    this.signGroup = g;
  }

  /* ---------------- 주기장 정적 항공기 + 지상 지원 장비 ---------------- */
  buildStaticTraffic() {
    const mkPlane = (livery, scale = 1) => {
      const p = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 32, 10), lambert({ color: livery.body }));
      body.rotation.x = Math.PI / 2; p.add(body);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(2.3, 6, 10), lambert({ color: livery.body }));
      nose.rotation.x = Math.PI / 2; nose.position.z = 19; p.add(nose);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(30, 0.7, 5), lambert({ color: livery.body }));
      wing.position.set(0, -0.6, 0.5); p.add(wing);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8, 7), lambert({ map: TX.tailTexture({ id: 'static', livery }) }));
      fin.position.set(0, 4.2, -13.5); p.add(fin);
      for (const s of [-1, 1]) {
        const eng = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.3, 4, 10), lambert({ color: '#c9d2d6' }));
        eng.rotation.x = Math.PI / 2; eng.position.set(s * 7, -1.2, 1); p.add(eng);
      }
      p.scale.setScalar(scale);
      return p;
    };
    const liveries = [
      { body: '#f4f7fb', stripe: '#1b6aa5', accent: '#1cb4c4' },
      { body: '#f7f8f6', stripe: '#c9323b', accent: '#123a70' },
      { body: '#eef2f5', stripe: '#2f7f6a', accent: '#d8b45a' },
    ];
    const rc = this.runwayEnd.center;
    for (let ti = 0; ti < Math.min(3, this.airport.terminals.length); ti++) {
      const t = this.airport.terminals[ti];
      const n = terminalNormal(t);
      const toRun = { x: rc[0] - t.x, z: rc[1] - t.z };
      const sign = (n.x * toRun.x + n.z * toRun.z) >= 0 ? 1 : -1;
      const ldx = Math.sin(t.angle * D), ldz = Math.cos(t.angle * D);
      for (let i = 0; i < 2; i++) {
        const off = (i ? 1 : -1) * Math.min(t.length * 0.28, 210);
        const p = mkPlane(liveries[(ti + i) % 3]);
        p.position.set(t.x + n.x * sign * (t.depth / 2 + 88) + ldx * off, 0, t.z + n.z * sign * (t.depth / 2 + 88) + ldz * off);
        p.rotation.y = t.angle * D + (sign > 0 ? 0 : Math.PI) + Math.PI / 2;
        p.traverse(o => { if (o.isMesh) o.castShadow = true; });
        this.group.add(p);
        this.staticAircraft.push(p);
        // 지상 지원 차량: 급유 트럭 + 수하물 트레인
        const fuel = new THREE.Group();
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 7, 10), lambert({ color: '#dfe3e2' }));
        tank.rotation.x = Math.PI / 2; tank.position.y = 2.4; fuel.add(tank);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 2.4), lambert({ color: '#e8b23c' }));
        cab.position.set(0, 2.4, 5); fuel.add(cab);
        fuel.position.set(p.position.x - n.x * sign * 20 + ldx * 8, 0, p.position.z - n.z * sign * 20 + ldz * 8);
        fuel.rotation.y = t.angle * D;
        this.group.add(fuel);
        for (let c = 0; c < 3; c++) {
          const cart = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 3.4), lambert({ color: '#4a7db0' }));
          cart.position.set(p.position.x + ldx * (24 + c * 4) - n.x * sign * 12, 1.1, p.position.z + ldz * (24 + c * 4) - n.z * sign * 12);
          cart.rotation.y = t.angle * D;
          this.group.add(cart);
        }
      }
    }
  }

  /** 착지 충격 시 타이어 연기 파티클 */
  spawnTireSmoke(worldX, worldZ, strength = 1) {
    const tex = TX.smokeTexture();
    const n = Math.max(6, Math.round(6 + strength * 12));
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.75 + Math.random() * 0.2, depthWrite: false, fog: false });
      const s = new THREE.Sprite(mat);
      s.position.set(worldX + (Math.random() - 0.5) * 6, 0.7 + Math.random() * 1.2, worldZ + (Math.random() - 0.5) * 6);
      const sz = 4.5 + Math.random() * 5;
      s.scale.set(sz, sz, 1);
      s.userData = {
        vx: (Math.random() - 0.5) * 8, vy: 1.2 + Math.random() * 3.2, vz: (Math.random() - 0.5) * 8,
        life: 0, ttl: 1.2 + Math.random() * 1.1, grow: 4 + Math.random() * 6
      };
      this.group.add(s);
      this.smoke.push(s);
    }
    this.smokeT = Math.max(this.smokeT || 0, 0.45 + strength * 0.4);
  }

  /* 착지·롤아웃 타이어 스키드 마크 누적 (활주로에 남아 다음에도 유지) */
  addSkidMark(worldX, worldZ, headingDeg = 0, strength = 1, length = 14) {
    if (!this.skidGroup) {
      this.skidGroup = new THREE.Group();
      this.skidGroup.name = 'skid-marks';
      this.group.add(this.skidGroup);
    }
    // 강도별로 재질을 세 단계만 만들어 드로우콜을 아낍니다.
    this._skidMats = this._skidMats || [0.24, 0.42, 0.62].map(o => new THREE.MeshBasicMaterial({
      map: TX.skidTexture(), transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide
    }));
    const tier = strength > 0.66 ? 2 : (strength > 0.33 ? 1 : 0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5 + strength * 1.4, length), this._skidMats[tier]);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -headingDeg * D;
    m.position.set(worldX, 0.325, worldZ);
    this.skidGroup.add(m);
    this.skidMarks.push(m);
    // 활주로 위 자국이 무한히 쌓이지 않도록 오래된 것부터 정리
    while (this.skidMarks.length > 220) {
      const old = this.skidMarks.shift();
      old.parent?.remove(old); old.geometry.dispose();
    }
  }

  /* 게이트 정지 후 지상 지원 장비 연결 (GPU·수하물·계류삭·콘·탑승교 캐빈) */
  buildGateSupport() {
    if (!this.gateLocal || this.support) return;
    const gl = this.gateLocal, side = this.gateSide || 1;
    const g = new THREE.Group();
    g.position.set(gl.x, 0, gl.z);
    const yellow = lambert({ color: '#e8b23c' });
    const steel = lambert({ color: '#aeb9bd' });
    // GPU (지상 전원 장치) — 기수 왼편, 케이블이 기수로 이어짐
    const gpu = new THREE.Group();
    gpu.position.set(-side * 20, 0, 26);
    const gpuBox = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.2, 3.2), yellow);
    gpuBox.position.y = 1.5; gpu.add(gpuBox);
    const gpuCab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 2.2), steel);
    gpuCab.position.set(0, 2.9, -0.4); gpu.add(gpuCab);
    for (const s of [-1, 1]) for (const z of [-1.1, 1.1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 8), lambert({ color: '#2b3034' }));
      w.rotation.z = Math.PI / 2; w.position.set(s * 2.7, 0.55, z); gpu.add(w);
    }
    g.add(gpu);
    // GPU 케이블 (GPU → 기수)
    const a = new THREE.Vector3(-side * 20, 2.4, 26), b = new THREE.Vector3(0, 1.6, 22);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, a.distanceTo(b), 5), lambert({ color: '#22282c' }));
    cable.position.copy(a.clone().add(b).multiplyScalar(0.5));
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    g.add(cable);
    // 수하물 적재기 + 카트 3량 (동체 뒤쪽)
    const loader = new THREE.Group();
    loader.position.set(side * 16, 0, -22);
    loader.rotation.y = side * 0.5;
    const lift = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.4, 9), steel);
    lift.position.y = 2.2; lift.rotation.x = -0.28; loader.add(lift);
    const lbody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.8, 3), lambert({ color: '#4a7db0' }));
    lbody.position.set(0, 1, 4.4); loader.add(lbody);
    g.add(loader);
    for (let i = 0; i < 3; i++) {
      const cart = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.7, 3.4), lambert({ color: i % 2 ? '#4a7db0' : '#5c8fbe' }));
      cart.position.set(side * (20 + i * 3.6), 1.05, -30 - i * 1.2);
      cart.rotation.y = side * 0.5;
      g.add(cart);
    }
    // 정렬 콘 4개
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.3, 6), new THREE.MeshLambertMaterial({ color: '#ff7a1a' }));
      cone.position.set(Math.cos(ang) * 17, 0.65, Math.sin(ang) * 17);
      g.add(cone);
    }
    // 바퀴 고임목
    for (const s of [-1, 1]) {
      const chock = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.9), new THREE.MeshLambertMaterial({ color: '#2f3a3f' }));
      chock.position.set(s * 6.5, 0.3, 5);
      g.add(chock);
    }
    // 탑승교 캐빈 — 터미널 쪽에서 기체 도어로 접근
    const cab = new THREE.Group();
    cab.position.set(side * 34, 6.2, -2);
    const cabBox = new THREE.Mesh(new THREE.BoxGeometry(5, 3.6, 6), lambert({ color: '#aab7bd' }));
    cab.add(cabBox);
    const cabDoor = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.8), new THREE.MeshBasicMaterial({ color: '#26333d', side: THREE.DoubleSide }));
    cabDoor.position.set(-side * 2.55, 0, 0); cabDoor.rotation.y = -side * Math.PI / 2;
    cab.add(cabDoor);
    g.add(cab);
    g.visible = false;
    this.taxiGroup?.add(g);
    this.support = { group: g, cab, t: 0, from: cab.position.clone(), to: new THREE.Vector3(side * 10.5, 3.5, 0) };
    this.supportShown = false;
  }

  showGateSupport() {
    if (!this.support) this.buildGateSupport();
    if (!this.support) return;
    this.supportShown = true;
    this.support.group.visible = true;
    this.support.t = 0;
    this.support.cab.position.copy(this.support.from);
  }

  buildApproachLights() {
    const f = this.frame;
    const g = new THREE.Group();
    const barMat = new THREE.MeshBasicMaterial({ color: '#fff2c4' });
    const zs = [];
    for (let z = -1200; z < -60; z += 40) zs.push(z);
    const poleGeo = new THREE.CylinderGeometry(0.4, 0.6, 4, 4);
    const barGeo = new THREE.BoxGeometry(1.2, 0.5, 1.2);
    const poles = new THREE.InstancedMesh(poleGeo, lambert({ color: '#7d878c' }), zs.length);
    const bars = new THREE.InstancedMesh(barGeo, barMat, zs.length * 5);
    const m4 = new THREE.Matrix4();
    let bi = 0;
    zs.forEach((z, i) => {
      const world = f.toWorld(0, z);
      m4.makeTranslation(world.x, 2, world.z); poles.setMatrixAt(i, m4);
      for (let k = -2; k <= 2; k++) {
        const w2 = f.toWorld(k * 5, z);
        m4.makeTranslation(w2.x, 4, w2.z); bars.setMatrixAt(bi++, m4);
      }
    });
    g.add(poles, bars);
    poles.instanceMatrix.needsUpdate = true;
    bars.instanceMatrix.needsUpdate = true;
    this.group.add(g);
    this.approachLights = g;
    // 시퀀스 플래시 (움직이는 흰 점)
    this.rabbit = [];
    for (let i = 0; i < 2; i++) {
      const r = new THREE.Mesh(new THREE.SphereGeometry(2.2, 6, 5), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      this.group.add(r); this.rabbit.push(r);
    }
    this.rabbitT = 0;
  }

  buildPapi() {
    const f = this.frame;
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const world = f.toWorld(-(this.runwayEnd.width / 2 + 26), 290 - i * 9);
      const box = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.4, 4.2), new THREE.MeshBasicMaterial({ color: '#ff4b4b' }));
      box.position.set(world.x, 1.2, world.z);
      box.rotation.y = f.runwayEnd.heading * D;
      g.add(box);
      this.papi.push(box);
    }
    this.group.add(g);
  }

  buildWindsock() {
    const f = this.frame;
    const world = f.toWorld(this.runwayEnd.width / 2 + 30, -20);
    const g = new THREE.Group();
    g.position.set(world.x, 0, world.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 15, 5), lambert({ color: '#cfd5d4' }));
    pole.position.y = 7.5; g.add(pole);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.4, 9, 8, 1, true), new THREE.MeshLambertMaterial({ map: TX.windsockTexture(), side: THREE.DoubleSide }));
    sock.position.set(0, 14, 4.5); sock.rotation.x = Math.PI / 2;
    g.add(sock);
    this.windsock = sock;
    this.group.add(g);
  }

  buildDistantScenery() {
    const rc = this.runwayEnd.center;
    // 도시 건물 — obstacles.js 가 만든 자리·높이 그대로 (충돌 상자와 일치)
    this.obstacles.city.forEach((b,i)=>this.addSceneryChunk(b.x,b.z,Math.max(b.w,b.d),()=>{
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(b.w,b.y1,b.d),lambert({map:TX.terminalWallTexture('city',i%3)}));
      mesh.position.set(b.x,b.y1/2,b.z);return mesh;
    }));
    // 산(지형 봉우리) — 물리 판정과 똑같은 원뿔
    const hillTex = TX.grassTexture(this.style.theme).clone();
    hillTex.needsUpdate = true;
    hillTex.wrapS = hillTex.wrapT = THREE.RepeatWrapping;
    hillTex.repeat.set(10, 4);
    const hillMat = lambert({ map: hillTex });
    for (const p of this.obstacles.peaks) {
      this.addSceneryChunk(p.x,p.z,p.radius,()=>{
        const geo = new THREE.PlaneGeometry(p.radius*2,p.radius*2,64,64);
        geo.rotateX(-Math.PI/2);
        const pos=geo.attributes.position, colors=[];
        for(let i=0;i<pos.count;i++){
          const x=pos.getX(i),z=pos.getZ(i),h=peakHeight(p,p.x+x,p.z+z);
          pos.setY(i,h);
          const col=new THREE.Color(p.snow && h>p.height*.78?'#dce5e8':h>p.height*.62?'#64705c':'#53794c');
          colors.push(col.r,col.g,col.b);
        }
        geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
        const hill=new THREE.Mesh(geo,lambert({map:hillTex,vertexColors:true}));
        hill.position.set(p.x,0,p.z);return hill;
      });
    }
    // 나무 (인스턴싱으로 픽셀 숲)
    const treeCount = 380;
    const trunkGeo = new THREE.CylinderGeometry(1.0, 1.5, 7, 5);
    const leafGeo = new THREE.ConeGeometry(7, 15, 6);
    const leaf2Geo = new THREE.ConeGeometry(5.2, 12, 6);
    const trunkMat = lambert({ color: '#6b4c32' });
    const leafMat = lambert({ color: '#3f7a3b' });
    const leaf2Mat = lambert({ color: '#4f8e46' });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, treeCount);
    const leaves2 = new THREE.InstancedMesh(leaf2Geo, leaf2Mat, treeCount);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    let ti = 0;
    for (let i = 0; i < treeCount * 3 && ti < treeCount; i++) {
      const ang = rand() * Math.PI * 2, dist = 1200 + rand() * 5200;
      const x = rc[0] + Math.cos(ang) * dist, z = rc[1] + Math.sin(ang) * dist;
      if (Math.hypot(x - rc[0], z - rc[1]) < 1000) continue;
      if (this.airport.runways.some(r => Math.hypot(x - r.center[0], z - r.center[1]) < r.length * 0.55 + 80)) continue;
      if (this.terrain && this.terrain.isWater(x, z)) continue;
      if (this.terrain && this.terrain.isFacility(x, z)) continue;
      const groundY=terrainHeightAt(this.obstacles,x,z);
      const s0 = 0.7 + rand() * 0.8;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28);
      m4.compose(new THREE.Vector3(x, groundY+3.5 * s0, z), q, sc.set(s0, s0, s0));
      trunks.setMatrixAt(ti, m4);
      m4.compose(new THREE.Vector3(x, groundY+11 * s0, z), q, sc.set(s0, s0, s0));
      leaves.setMatrixAt(ti, m4);
      m4.compose(new THREE.Vector3(x, groundY+17 * s0, z), q, sc.set(s0, s0, s0));
      leaves2.setMatrixAt(ti, m4);
      ti++;
    }
    trunks.count = leaves.count = leaves2.count = ti;
    this.group.add(trunks, leaves, leaves2);
    // 공항 울타리 — 예전의 12km×4m 세로 벽은 멀리서 가느다란 면을 비스듬히 볼 때
    // 화면 전체를 회색 막처럼 덮어(기장 시점 앞유리 가림) 바닥에 낮게 깔린 경계선으로 대신합니다.
    // 물 위(바다·강)에는 깔지 않고 육지 구간만 이어 그립니다.
    const fenceMat = new THREE.MeshLambertMaterial({ color: '#9aa3a7' });
    for (const off of [-1, 1]) {
      const x = rc[0] + off * 2400;
      for (let seg = -6; seg < 6; seg++) {
        const z = rc[1] + seg * 1000 + 500;
        if (this.terrain && this.terrain.isWater(x, z)) continue;
        const f = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 1000), fenceMat);
        f.position.set(x, 0.12, z);
        this.group.add(f);
      }
    }
  }

  buildClouds() {
    const rc = this.runwayEnd.center;
    const tex = TX.cloudTexture();
    // 구름이 접근 경로의 하늘을 회색·노란 담요처럼 덮지 않도록 수와 진하기를 줄이고
    // 높이 올렸습니다. 기장 시점에서 앞유리 너머로 파란 하늘과 활주로가 보여야 합니다.
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.16 + rand() * 0.14, depthWrite: false, fog: false }));
      const ang = rand() * Math.PI * 2, dist = 5200 + rand() * 9000;
      m.position.set(rc[0] + Math.cos(ang) * dist, 1600 + rand() * 1300, rc[1] + Math.sin(ang) * dist);
      m.scale.set(360 + rand() * 360, 130 + rand() * 120, 1);
      this.group.add(m);
      this.clouds.push(m);
    }
  }

  buildTraffic() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 26, 8), lambert({ color: '#e8ecef' }));
    body.rotation.x = Math.PI / 2; g.add(body);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(30, 0.8, 4), lambert({ color: '#d9dee2' }));
    wing.position.y = 1; g.add(wing);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1, 7, 5), lambert({ color: '#315b8a' }));
    tail.position.set(0, 4, -10); g.add(tail);
    g.visible = false;
    this.traffic = g;
    this.group.add(g);
  }

  setTraffic(traffic) {
    if (!this.traffic) return;
    if (!traffic) { this.traffic.visible = false; return; }
    const w = this.frame.toWorld(traffic.x || 0, traffic.z || 900);
    this.traffic.position.set(w.x, 4.5, w.z);
    this.traffic.rotation.y = this.runwayEnd.heading * D;
    this.traffic.visible = true;
  }

  update(dt, time, state, camera) {
    this.sceneryTick -= dt; if(this.sceneryTick<=0){this.updateScenery(camera);this.sceneryTick=.5;}
    if (this.sky && camera) this.sky.position.copy(camera.position);
    // PAPI
    if (state) {
      let angle = 9;
      if (state.z < -30) angle = Math.atan2(state.y, -state.z) / D;
      else if (state.y < 30) angle = 3;
      const thresholds = [2.55, 2.82, 3.09, 3.36];
      this.papi.forEach((light, i) => {
        light.material.color.set(angle > thresholds[i] ? '#f4f4ec' : '#ff3b30');
      });
      this.setTraffic(state.traffic || null);
      if (this.windsock && state.wind) {
        this.windsock.rotation.z = Math.sin(time * 1.3) * 0.08;
        this.windsock.rotation.y = (state.wind.from || 0) * D;
      }
      if (this.gateMarker) {
        this.gateMarker.material.opacity = 0.55 + Math.sin(time * 3) * 0.3;
        this.gateMarker.rotation.z = time * 0.4;
      }
      if (this.marshal) {
        const stopping = this.supportShown && this.support && this.support.t < 3.2;
        const on = state.phase === 'tow' || state.phase === 'push' || stopping;
        this.marshal.group.visible = on;
        if (on) {
          // 정지 후에는 양팔을 머리 위로 모아 '정지' 신호를 보냅니다.
          const stop = state.phase !== 'tow' && state.phase !== 'push';
          this.marshal.wands[0].rotation.z = stop ? 2.2 + Math.sin(time * 5) * 0.12 : 0.6 + Math.sin(time * 7) * 0.5;
          this.marshal.wands[1].rotation.z = stop ? -2.2 - Math.sin(time * 5 + 1.2) * 0.12 : -0.6 - Math.sin(time * 7 + 1.6) * 0.5;
        }
      }
      // 탑승교 캐빈이 기체 도어로 다가오는 연출
      if (this.support && this.support.group.visible) {
        const s = this.support;
        s.t += dt;
        const k = Math.min(1, s.t / 2.6);
        const e = 1 - Math.pow(1 - k, 3);
        s.cab.position.lerpVectors(s.from, s.to, e);
      }
      if (this.beacon) this.beacon.visible = Math.sin(time * 3) > 0;
    }
    for (const r of this.radars) r.rotation.y += dt * 1.4;
    for (const c of this.clouds) c.position.x += dt * 2.5;
    // 타이어 연기 파티클
    if (this.smoke && this.smoke.length) {
      for (const sp of this.smoke) {
        const u = sp.userData;
        u.life += dt;
        if (u.life > u.ttl) { this.group.remove(sp); sp.material.dispose(); continue; }
        sp.position.x += u.vx * dt;
        sp.position.y += u.vy * dt;
        sp.position.z += u.vz * dt;
        u.vy -= 1.1 * dt;
        u.vx *= Math.max(0, 1 - 0.9 * dt);
        u.vz *= Math.max(0, 1 - 0.9 * dt);
        const k = u.life / u.ttl;
        sp.material.opacity = Math.max(0, 0.8 * (1 - k));
        const sz = 3 + u.grow * k;
        sp.scale.set(sz, sz, 1);
      }
      this.smoke = this.smoke.filter(sp => sp.parent === this.group);
    }
    if (this.rabbit) {
      this.rabbitT += dt * 3.2;
      const f = this.frame;
      this.rabbit.forEach((r, i) => {
        const z = -1200 + ((this.rabbitT * 30 + i * 160) % 1100);
        const w = f.toWorld(0, z);
        r.position.set(w.x, 5, w.z);
        r.visible = Math.sin(time * 6 + i * 2) > -0.4;
      });
    }
  }
}

/* =========================================================
   landing/world.js — 공항 3D 월드 (픽셀 텍스처 · 실제 배치)
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import * as TX from './textures.js';
import { airportStyle } from './data.js';
import { makeFrame, pickGate } from './layout.js';

const D = Math.PI / 180;
const rand = (() => { let s = 1234567; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();

function lambert(opts) { return new THREE.MeshLambertMaterial(opts); }

export class World {
  constructor(scene, renderer, airport, runwayEnd) {
    this.scene = scene;
    this.renderer = renderer;
    this.airport = airport;
    this.runwayEnd = runwayEnd;
    this.style = airportStyle(airport.id);
    this.frame = makeFrame(runwayEnd);
    this.gate = pickGate(airport, runwayEnd);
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
    this.build();
    scene.add(this.group);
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
    scene.fog = new THREE.Fog(new THREE.Color(style.haze), 3200, 19000);

    /* 하늘 */
    const skyGeo = new THREE.SphereGeometry(26000, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        top: { value: new THREE.Color(style.skyTop) },
        bottom: { value: new THREE.Color(style.skyBottom) }
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
        void main(){ float h = clamp(normalize(vP).y * 0.9 + 0.18, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.75)), 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false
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
      blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9, fog: false
    }));
    sunSprite.position.copy(sun.position).multiplyScalar(2.6);
    sunSprite.scale.set(1100, 1100, 1);
    scene.add(sunSprite);
    this.extras.push(sunSprite);

    /* 땅/바다/섬 */
    const waterTex = () => {
      const t = TX.waterTexture(style.theme).clone(); t.needsUpdate = true;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(520, 520); return t;
    };
    const isWaterTheme = ['bay', 'island', 'tropical'].includes(style.theme);
    if (isWaterTheme) {
      const water = new THREE.Mesh(new THREE.BoxGeometry(80000, 1.2, 80000), lambert({ map: waterTex() }));
      water.position.set(rc[0], -2.4, rc[1]);
      this.group.add(water);
      let w, d, cx, cz;
      if (style.theme === 'island') {
        const radius = 8000;
        this.waterRadius = radius;
        const beach = new THREE.Mesh(new THREE.CircleGeometry(radius + 650, 64), lambert({ map: (() => {
          const t = TX.sandTexture().clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(50, 50); return t;
        })() }));
        beach.rotation.x = -Math.PI / 2;
        beach.position.set(rc[0], 0.03, rc[1]);
        this.group.add(beach);
        const island = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), lambert({ map: this.texGround() }));
        island.rotation.x = -Math.PI / 2;
        island.position.set(rc[0], 0.06, rc[1]);
        island.receiveShadow = true;
        this.group.add(island);
      } else {
        // 매립지: 실제 공항 시설 경계를 감싸는 직사각형 섬
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const r of this.airport.runways) {
          minX = Math.min(minX, r.center[0] - r.length / 2);
          maxX = Math.max(maxX, r.center[0] + r.length / 2);
          minZ = Math.min(minZ, r.center[1] - r.length / 2);
          maxZ = Math.max(maxZ, r.center[1] + r.length / 2);
        }
        for (const t of this.airport.terminals) {
          minX = Math.min(minX, t.x - t.length / 2);
          maxX = Math.max(maxX, t.x + t.length / 2);
          minZ = Math.min(minZ, t.z - t.length / 2);
          maxZ = Math.max(maxZ, t.z + t.length / 2);
        }
        w = maxX - minX + 900; d = maxZ - minZ + 900;
        cx = (minX + maxX) / 2; cz = (minZ + maxZ) / 2;
        this.waterRadius = Math.max(w, d) / 2 + 300;
        const sandTex = TX.sandTexture().clone(); sandTex.needsUpdate = true;
        sandTex.wrapS = sandTex.wrapT = THREE.RepeatWrapping; sandTex.repeat.set(Math.round(w / 180), Math.round(d / 180));
        const beach = new THREE.Mesh(new THREE.BoxGeometry(w + 500, 0.18, d + 500), lambert({ map: sandTex }));
        beach.position.set(cx, 0.02, cz);
        this.group.add(beach);
        const gt = this.texGround().clone(); gt.needsUpdate = true;
        gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(Math.round(w / 180), Math.round(d / 180));
        const island = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), lambert({ map: gt }));
        island.position.set(cx, 0.07, cz);
        island.receiveShadow = true;
        this.group.add(island);
      }
    } else if (style.theme === 'coastal') {
      // 해안선: 활주로 서쪽 끝보다 1.6km 바깥부터 바다
      let minX = Infinity;
      for (const r of this.airport.runways) minX = Math.min(minX, r.center[0] - r.length / 2);
      const coastX = minX - 1600;
      const land = new THREE.Mesh(new THREE.BoxGeometry(36000, 3, 60000), lambert({ map: this.texGround() }));
      land.position.set(coastX + 18000, -1.5, rc[1]);
      land.receiveShadow = true;
      this.group.add(land);
      const water = new THREE.Mesh(new THREE.BoxGeometry(50000, 1.4, 70000), lambert({ map: waterTex() }));
      water.position.set(coastX - 25000, -1.4, rc[1]);
      this.group.add(water);
      const beach = new THREE.Mesh(new THREE.BoxGeometry(900, 1.2, 70000), lambert({ map: (() => {
        const t = TX.sandTexture().clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 420); return t;
      })() }));
      beach.position.set(coastX + 100, 0.15, rc[1]);
      this.group.add(beach);
    } else {
      const ground = new THREE.Mesh(new THREE.BoxGeometry(60000, 3, 60000), lambert({ map: this.texGround() }));
      ground.position.set(rc[0], -1.5, rc[1]);
      ground.receiveShadow = true;
      this.group.add(ground);
    }

    this.buildFields();
    this.buildRoads();
    this.buildRunways();
    this.buildTerminals();
    this.buildTower();
    this.buildHangars();
    this.buildApronProps();
    this.buildApproachLights();
    this.buildPapi();
    this.buildWindsock();
    this.buildDistantScenery();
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
        if (this.waterRadius && Math.hypot(x - rc[0], z - rc[1]) > this.waterRadius - 250) continue;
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
    const t = this.airport.terminals[0];
    if (!t) return;
    const road = new THREE.Mesh(new THREE.BoxGeometry(46, 0.4, 9000), lambert({ map: TX.roadTexture() }));
    road.position.set(t.x + t.depth / 2 + 180, 0.2, t.z - 3500);
    road.rotation.y = (t.angle + 90) * D;
    road.receiveShadow = true;
    this.group.add(road);
    for (let i = -4; i <= 4; i++) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 18, 5), lambert({ color: '#6f7a80' }));
      pole.position.set(t.x + t.depth / 2 + 210, 9, t.z - 3500 + i * 900);
      this.group.add(pole);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(5, 1, 2), new THREE.MeshBasicMaterial({ color: '#ffe6a8' }));
      lamp.position.set(pole.position.x - 2, 18, pole.position.z);
      this.group.add(lamp);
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
      g.position.set(r.center[0], 0, r.center[1]);
      g.rotation.y = r.hdg[0] * D;
      // 어깨
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(r.width + 22, 0.18, r.length + 120), lambert({ color: '#8d9398' }));
      shoulder.position.y = 0.06; shoulder.receiveShadow = true;
      g.add(shoulder);
      const geom = new THREE.BoxGeometry(r.width, 0.22, r.length);
      const map = TX.runwayTexture(r);
      const top = lambert({ map });
      const side = lambert({ color: active ? '#565c62' : '#4c5156' });
      const mesh = new THREE.Mesh(geom, [side, side, top, side, side, side]);
      mesh.position.y = 0.2;
      mesh.receiveShadow = true;
      g.add(mesh);
      // 활주로 등
      const lightGeo = new THREE.BoxGeometry(2.2, 0.6, 2.2);
      const lightMat = new THREE.MeshBasicMaterial({ color: active ? '#fff4c0' : '#b9c3cc' });
      const count = Math.floor(r.length / 60) * 2;
      const inst = new THREE.InstancedMesh(lightGeo, lightMat, count);
      const m4 = new THREE.Matrix4();
      let n = 0;
      for (let z = 0; z < r.length; z += 60) {
        for (const sideX of [-1, 1]) {
          m4.makeTranslation(sideX * (r.width / 2 + 3), 0.8, -r.length / 2 + z);
          inst.setMatrixAt(n++, m4);
        }
      }
      inst.count = n;
      g.add(inst);
      // 문턱 등 (초록/빨강) — 인스턴싱
      const thGeo = new THREE.BoxGeometry(2, 0.8, 2);
      const ths = new THREE.InstancedMesh(thGeo, new THREE.MeshBasicMaterial({ color: '#5eff8a' }), 11);
      const ends = new THREE.InstancedMesh(thGeo, new THREE.MeshBasicMaterial({ color: '#ff5e5e' }), 11);
      const tm = new THREE.Matrix4();
      let ti2 = 0;
      for (let i = -10; i <= 10; i += 2) {
        tm.makeTranslation(i * (r.width / 22), 0.8, -r.length / 2 + 2); ths.setMatrixAt(ti2, tm);
        tm.makeTranslation(i * (r.width / 22), 0.8, r.length / 2 - 2); ends.setMatrixAt(ti2, tm);
        ti2++;
      }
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
    const half = r.width / 2;
    const mat = lambert({ map: TX.taxiwayTexture() });
    for (const side of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(24, 0.15, r.length + 250), mat);
      t.position.set(r.center[0] + (r.center[0] ? 0 : 0) + side * (half + 48) * Math.cos(r.hdg[0] * D), 0.12,
        r.center[1] - side * (half + 48) * Math.sin(r.hdg[0] * D));
      t.rotation.y = r.hdg[0] * D;
      t.receiveShadow = true;
      this.group.add(t);
      for (let z = 120; z < r.length; z += 460) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(48, 0.14, 24), mat);
        const lx = side * (half + 24), lz = -r.length / 2 + z;
        c.position.set(
          r.center[0] + Math.sin(r.hdg[0] * D) * lz + Math.cos(r.hdg[0] * D) * lx,
          0.12,
          r.center[1] + Math.cos(r.hdg[0] * D) * lz - Math.sin(r.hdg[0] * D) * lx
        );
        c.rotation.y = r.hdg[0] * D;
        this.group.add(c);
      }
    }
    // 게이트로 이어지는 유도로
    if (this.gate) {
      const f = this.frame;
      const gl = f.toLocal(this.gate.x, this.gate.z);
      const side = Math.sign(gl.x) || 1;
      const g = new THREE.Mesh(new THREE.BoxGeometry(30, 0.15, Math.abs(gl.z) + 100), mat);
      const wp = f.toWorld(side * (half + 48), Math.max(0, gl.z) / 2);
      g.position.set(wp.x, 0.14, wp.z);
      g.rotation.y = Math.atan2(f.toWorld(side * (half + 48), 1).x - f.toWorld(side * (half + 48), 0).x,
        f.toWorld(side * (half + 48), 1).z - f.toWorld(side * (half + 48), 0).z);
      this.group.add(g);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(420, 0.16, 320), lambert({ color: '#8d9499' }));
      const gw = f.toWorld(gl.x, gl.z);
      apron.position.set(gw.x, 0.13, gw.z);
      apron.receiveShadow = true;
      this.group.add(apron);
      // 게이트 표시
      const mark = new THREE.Mesh(new THREE.RingGeometry(10, 14, 16), new THREE.MeshBasicMaterial({ color: '#ffd447', side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
      mark.rotation.x = -Math.PI / 2;
      mark.position.set(gw.x, 0.26, gw.z);
      this.group.add(mark);
      this.gateMarker = mark;
      const num = new THREE.Mesh(new THREE.PlaneGeometry(20, 7), new THREE.MeshBasicMaterial({ map: TX.signTexture('GATE ' + this.gate.number, '#173b5e', '#ffffff'), transparent: true }));
      num.position.set(gw.x, 10, gw.z);
      num.rotation.y = Math.atan2(this.gate.x - gw.x, this.gate.z - gw.z);
      this.group.add(num);
    }
  }

  buildTerminals() {
    for (const t of this.airport.terminals) {
      const g = new THREE.Group();
      g.position.set(t.x, 0, t.z);
      g.rotation.y = t.angle * D;
      const h = t.height || 22;
      const wall = TX.terminalWallTexture(this.style.theme, Math.abs(Math.round(t.x)) % 3);
      const roof = TX.terminalRoofTexture(this.style.theme);
      const wallMat = lambert({ map: wall });
      const roofMat = lambert({ map: roof });
      const glassMat = lambert({ color: '#496c7d' });
      const box = new THREE.Mesh(new THREE.BoxGeometry(t.depth, h, t.length), [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat]);
      box.position.y = h / 2;
      box.castShadow = true; box.receiveShadow = true;
      g.add(box);
      // 유리 커튼월 띠
      const strip = new THREE.Mesh(new THREE.BoxGeometry(t.depth + 2, 5, t.length + 2), glassMat);
      strip.position.y = h * 0.32;
      g.add(strip);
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
        for (let i = 0; i < n; i++) {
          const z = (i - (n - 1) / 2) * (t.length / n);
          const bridge = new THREE.Mesh(new THREE.BoxGeometry(36, 4, 8), lambert({ color: '#c9d2d6' }));
          bridge.position.set(t.depth / 2 + 18, 8, z);
          g.add(bridge);
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 8, 6), lambert({ color: '#7d878c' }));
          leg.position.set(t.depth / 2 + 34, 4, z);
          g.add(leg);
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
  }

  buildTower() {
    if (!this.airport.tower) return;
    const [x, z] = this.airport.tower;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(13, 16, 18, 8), lambert({ color: '#c4c9c8' }));
    base.position.y = 9; base.castShadow = true; g.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(7, 9, 42, 8), lambert({ map: TX.towerTexture() }));
    shaft.position.y = 38; shaft.castShadow = true; g.add(shaft);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(11, 9, 12, 8), lambert({ map: TX.towerTexture() }));
    cab.position.y = 64; g.add(cab);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 1.5, 8), lambert({ color: '#6b7478' }));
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
    const t = this.airport.terminals[0];
    if (!t) return;
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const x = t.x + (i ? -1 : 1) * (t.depth / 2 + 170);
      const z = t.z + (i ? 1 : -1) * (t.length / 2 + 150);
      g.position.set(x, 0, z);
      g.rotation.y = (t.angle + (i ? 90 : 0)) * D;
      const body = new THREE.Mesh(new THREE.BoxGeometry(110, 28, 90), lambert({ map: TX.hangarTexture(i) }));
      body.position.y = 14; body.castShadow = true; g.add(body);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(55, 55, 90, 12, 1, false, 0, Math.PI), lambert({ color: '#8c9994' }));
      roof.rotation.z = Math.PI / 2;
      roof.position.y = 28; g.add(roof);
      const door = new THREE.Mesh(new THREE.BoxGeometry(60, 22, 2), lambert({ color: '#5b666b' }));
      door.position.set(0, 11, 46); g.add(door);
      this.group.add(g);
    }
  }

  buildApronProps() {
    const t = this.airport.terminals[0];
    if (!t) return;
    // 연료 탱크
    for (let i = 0; i < 3; i++) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 20, 12), lambert({ color: '#d7dcda' }));
      tank.position.set(t.x + t.depth / 2 + 260 + i * 45, 10, t.z - 500);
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
    const { theme } = this.style;
    if (theme === 'city' || theme === 'coastal' || theme === 'tropical') {
      for (let i = 0; i < 55; i++) {
        const ang = rand() * Math.PI * 2;
        const dist = 2600 + rand() * 4200;
        const x = rc[0] + Math.cos(ang) * dist, z = rc[1] + Math.sin(ang) * dist;
        const h = 30 + rand() * 150;
        const w = 40 + rand() * 60;
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * (0.7 + rand() * 0.6)), lambert({ map: TX.terminalWallTexture('city', i % 3) }));
        b.position.set(x, h / 2, z);
        this.group.add(b);
        if (h > 120) {
          const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 18, 4), lambert({ color: '#8a949a' }));
          ant.position.set(x, h + 9, z); this.group.add(ant);
        }
      }
    }
    if (theme === 'island') {
      const volcano = new THREE.Mesh(new THREE.ConeGeometry(2300, 1600, 24), lambert({ color: '#5d7a48' }));
      volcano.position.set(rc[0] + 6500, 780, rc[1] - 5200);
      this.group.add(volcano);
      const snow = new THREE.Mesh(new THREE.ConeGeometry(460, 320, 16), lambert({ color: '#dde6e3' }));
      snow.position.set(rc[0] + 6500, 1460, rc[1] - 5200);
      this.group.add(snow);
    }
    if (theme === 'country' || theme === 'coastal') {
      for (let i = 0; i < 20; i++) {
        const ang = rand() * Math.PI * 2, dist = 4500 + rand() * 4500;
        const x = rc[0] + Math.cos(ang) * dist, z = rc[1] + Math.sin(ang) * dist;
        const hill = new THREE.Mesh(new THREE.ConeGeometry(700 + rand() * 700, 260 + rand() * 420, 10), lambert({ color: '#5f8249' }));
        hill.position.set(x, 120, z); this.group.add(hill);
      }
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
      if (this.waterRadius && Math.hypot(x - rc[0], z - rc[1]) > this.waterRadius - 120) continue;
      const s0 = 0.7 + rand() * 0.8;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28);
      m4.compose(new THREE.Vector3(x, 3.5 * s0, z), q, sc.set(s0, s0, s0));
      trunks.setMatrixAt(ti, m4);
      m4.compose(new THREE.Vector3(x, 11 * s0, z), q, sc.set(s0, s0, s0));
      leaves.setMatrixAt(ti, m4);
      m4.compose(new THREE.Vector3(x, 17 * s0, z), q, sc.set(s0, s0, s0));
      leaves2.setMatrixAt(ti, m4);
      ti++;
    }
    trunks.count = leaves.count = leaves2.count = ti;
    this.group.add(trunks, leaves, leaves2);
    // 공항 울타리
    const fenceMat = new THREE.MeshBasicMaterial({ color: '#9aa3a7', transparent: true, opacity: 0.45 });
    for (const off of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 12000), fenceMat);
      f.position.set(rc[0] + off * 2400, 2, rc[1]);
      this.group.add(f);
    }
  }

  buildClouds() {
    const rc = this.runwayEnd.center;
    const tex = TX.cloudTexture();
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.38 + rand() * 0.22, depthWrite: false, fog: false }));
      const ang = rand() * Math.PI * 2, dist = 3800 + rand() * 8000;
      m.position.set(rc[0] + Math.cos(ang) * dist, 1100 + rand() * 1100, rc[1] + Math.sin(ang) * dist);
      m.scale.set(420 + rand() * 420, 160 + rand() * 150, 1);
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
      if (this.beacon) this.beacon.visible = Math.sin(time * 3) > 0;
    }
    for (const r of this.radars) r.rotation.y += dt * 1.4;
    for (const c of this.clouds) c.position.x += dt * 2.5;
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

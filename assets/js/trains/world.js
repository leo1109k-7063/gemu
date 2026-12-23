/* =========================================================
   gemu 철도 3D 쇼케이스 — 지상역 승강장·선로·전차선·하늘 환경 (배치 최적화판)
   · 자갈 도상·침목(인스턴스)·레일 2복선  · 전차선 가선주/전선(사행)
   · 승강장·점자블록·스크린도어·캐노피·역명판·광고판  · 도심 스카이라인·산
   · 낮/석양/밤 시간대 전환 (하늘·안개·조명·발광)
   ========================================================= */
import * as T from '../landing/vendor/three.module.min.js';
import * as TX from './textures.js?v=20261223trains4';
import { BoxBatch, CylBatch, mergeTransformed } from './batch.js?v=20261223trains4';

const STATION = { name: '서울역', en: 'Seoul Station' };
const CONTACT_Y = 5.16;
const TRACK2_Z = 4.6;

const PRESETS = {
  day: {
    sky: 'day', fog: 0xcfe2f1, fogNear: 110, fogFar: 760,
    hemiSky: 0xe6f2ff, hemiGround: 0x8a8f84, hemiInt: 1.25,
    sun: 0xfff4e0, sunInt: 2.4, sunPos: [80, 120, 60], exposure: 1.02,
    night: false, star: 0,
  },
  sunset: {
    sky: 'sunset', fog: 0xe9a878, fogNear: 80, fogFar: 600,
    hemiSky: 0xffc998, hemiGround: 0x6f5f58, hemiInt: 0.95,
    sun: 0xff9448, sunInt: 2.2, sunPos: [-130, 26, -44], exposure: 1.08,
    night: false, star: 0.25,
  },
  night: {
    sky: 'night', fog: 0x0d1a30, fogNear: 75, fogFar: 600,
    hemiSky: 0x35569c, hemiGround: 0x121822, hemiInt: 0.78,
    sun: 0xb4c8ff, sunInt: 0.8, sunPos: [60, 100, -60], exposure: 1.14,
    night: true, star: 1,
  },
};

const V3 = (x, y, z) => new T.Vector3(x, y, z);
const UP = new T.Vector3(0, 1, 0);
const lam = (o) => new T.MeshLambertMaterial(typeof o === 'string' ? { color: o } : (typeof o === 'number' ? { color: o } : o));

export function createWorld(scene, renderer) {
  const root = new T.Group();
  scene.add(root);
  const P = { scroll: 0, time: 'day', mode: PRESETS.day, isNight: false, envMap: null };
  const batchMat = lam({ color: 0xffffff });

  /* ===================== 환경맵 (PMREM 반사) ===================== */
  try {
    const envTex = new T.CanvasTexture(TX.makeEnvTexture());
    envTex.mapping = T.EquirectangularReflectionMapping;
    envTex.colorSpace = T.SRGBColorSpace;
    const pmrem = new T.PMREMGenerator(renderer);
    const envRT = pmrem.fromEquirectangular(envTex);
    scene.environment = envRT.texture;
    P.envMap = envRT.texture;
    envTex.dispose(); pmrem.dispose();
  } catch (e) { /* 환경맵 실패해도 기본 조명으로 계속 */ }

  /* ===================== 하늘·별·태양 ===================== */
  const skyTex = new T.CanvasTexture(TX.makeSkyTexture('day'));
  skyTex.colorSpace = T.SRGBColorSpace;
  const sky = new T.Mesh(new T.SphereGeometry(620, 28, 16), new T.MeshBasicMaterial({ map: skyTex, side: T.BackSide, fog: false, depthWrite: false }));
  scene.add(sky);

  const starGeo = new T.BufferGeometry();
  {
    const arr = [];
    let s = 1234567;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 460; i++) {
      const th = rnd() * Math.PI * 2, ph = rnd() * Math.PI * 0.42 + 0.06, r = 580;
      arr.push(Math.cos(th) * Math.cos(ph) * r, Math.sin(ph) * r, Math.sin(th) * Math.cos(ph) * r);
    }
    starGeo.setAttribute('position', new T.Float32BufferAttribute(arr, 3));
  }
  const starMat = new T.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const stars = new T.Points(starGeo, starMat);
  scene.add(stars);

  const glowTex = new T.CanvasTexture(TX.makeGlowTexture());
  const sunOrb = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xfff6da, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, fog: false, depthWrite: false }));
  sunOrb.scale.set(120, 120, 1);
  scene.add(sunOrb);
  const moonOrb = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xdbe8ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, fog: false, depthWrite: false }));
  moonOrb.scale.set(56, 56, 1);
  moonOrb.position.set(-180, 190, -420);
  scene.add(moonOrb);

  /* ===================== 조명 ===================== */
  scene.fog = new T.Fog(0xcfe2f1, 110, 760);
  const hemi = new T.HemisphereLight(0xe6f2ff, 0x6f7f66, 1.25);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff4e0, 2.4);
  sun.position.set(80, 120, 60);
  scene.add(sun);
  const fill = new T.DirectionalLight(0xbfd4ff, 0.35);
  fill.position.set(-60, 40, -80);
  scene.add(fill);

  /* ===================== 지면·도상·레일 ===================== */
  const ground = new T.Mesh(new T.PlaneGeometry(1600, 1400), lam(0x3c4938));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.64;
  root.add(ground);
  const yard = new T.Mesh(new T.PlaneGeometry(1000, 7), lam(0x4b4f52));
  yard.rotation.x = -Math.PI / 2; yard.position.set(0, -0.6, 11.5); root.add(yard);

  const ballastTex = new T.CanvasTexture(TX.makeBallastTexture());
  ballastTex.wrapS = ballastTex.wrapT = T.RepeatWrapping;
  ballastTex.repeat.set(220, 3.2); ballastTex.colorSpace = T.SRGBColorSpace; ballastTex.anisotropy = 4;
  const ballast = new T.Mesh(new T.BoxGeometry(1000, 0.3, 13), lam({ map: ballastTex }));
  ballast.position.set(0, -0.44, 1.3); root.add(ballast);

  const railMat = new T.MeshPhongMaterial({ color: 0x8b9299, shininess: 70, specular: 0x8899a6 });
  const railTopMat = new T.MeshPhongMaterial({ color: 0xc3cad1, shininess: 120, specular: 0xffffff });
  const frontHideObjs = [];     // 전면 클로즈업 시 화면을 가로지르는 얇은 원경 요소(가선·레일 상면) 숨김
  for (const cz of [0, TRACK2_Z]) {
    for (const sz of [-0.7175, 0.7175]) {
      const r = new T.Mesh(new T.BoxGeometry(1000, 0.16, 0.075), railMat);
      r.position.set(0, -0.08, cz + sz); root.add(r);
      const top = new T.Mesh(new T.BoxGeometry(1000, 0.025, 0.072), railTopMat);
      top.position.set(0, 0.002, cz + sz); root.add(top); frontHideObjs.push(top);
    }
  }

  /* 침목 — 120m 타일 5장 (인스턴스) */
  const sleeperGeo = new T.BoxGeometry(0.26, 0.15, 2.6);
  const sleeperMat = lam(0x8e8c85);
  const sleeperTiles = [];
  const TILE_S = 120, SLEEPER_STEP = 0.6, PER_TILE = Math.round(TILE_S / SLEEPER_STEP);
  for (let ti = -2; ti <= 2; ti++) {
    const inst = new T.InstancedMesh(sleeperGeo, sleeperMat, PER_TILE * 2);
    const m4 = new T.Matrix4();
    let k = 0;
    for (let i = 0; i < PER_TILE; i++) for (const cz of [0, TRACK2_Z]) {
      m4.makeTranslation(-TILE_S / 2 + i * SLEEPER_STEP, -0.225, cz);
      inst.setMatrixAt(k++, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    const g = new T.Group(); g.add(inst);
    g.userData.baseX = ti * TILE_S;
    root.add(g); sleeperTiles.push(g);
  }

  /* ===================== 전차선 ===================== */
  const wireMat = lam(0x3a3f45);
  const wireObjs = frontHideObjs; // (같은 목록) 전차선·레일 상면
  for (const cz of [0, TRACK2_Z]) {
    const cw = new T.Mesh(new T.BoxGeometry(1000, 0.028, 0.028), wireMat);
    cw.position.set(0, CONTACT_Y, cz); root.add(cw); wireObjs.push(cw);
  }
  const PERIOD_M = 45;
  const mastTiles = [];
  const sagCurve = (cz) => {
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, x = -PERIOD_M / 2 + t * PERIOD_M;
      pts.push(V3(x, 6.25 - 0.62 * 4 * t * (1 - t), cz));
    }
    return new T.CatmullRomCurve3(pts);
  };
  const messGeo1 = new T.TubeGeometry(sagCurve(0), 18, 0.014, 4, false);
  const messGeo2 = new T.TubeGeometry(sagCurve(TRACK2_Z), 18, 0.014, 4, false);
  const sigGreen = new T.MeshBasicMaterial({ color: 0x39e07a, toneMapped: false });
  const sigRed = new T.MeshBasicMaterial({ color: 0x3a1512, toneMapped: false });
  for (let ti = -2; ti <= 2; ti++) {
    const bx = new BoxBatch(), cy = new CylBatch(), dr = new BoxBatch();
    const mx = -PERIOD_M / 2;
    // H형 강 기둥 + 기초
    bx.add(mx, 3.85, 2.3, 0.3, 8.9, 0.28, 0x6e757c);
    bx.add(mx, -0.36, 2.3, 0.6, 0.5, 0.6, 0x8b8d8a);
    for (const [cz, dir] of [[0, -1], [TRACK2_Z, 1]]) {
      bx.bar(V3(mx, 6.95, 2.3), V3(mx, 5.3, cz + dir * 0.1), 0.07, 0x6e757c);
      bx.bar(V3(mx, 6.2, 2.3), V3(mx, 5.75, cz + dir * 0.35), 0.055, 0x6e757c);
      bx.bar(V3(mx, 5.3, cz + dir * 0.1), V3(mx, CONTACT_Y + 0.02, cz), 0.035, 0x6e757c);
      bx.add(mx, 6.65, cz + dir * -0.22, 0.17, 0.3, 0.17, 0xe3e6e8);
      bx.add(mx, 5.35, cz + dir * 0.08, 0.15, 0.24, 0.15, 0xe3e6e8);
      bx.add(mx, 5.34, cz, 0.06, 0.4, 0.06, 0x6e757c);
    }
    for (let i = 1; i < 10; i++) {
      const t = i / 10, x = -PERIOD_M / 2 + t * PERIOD_M;
      const my = 6.25 - 0.62 * 4 * t * (1 - t);
      for (const cz of [0, TRACK2_Z]) dr.add(x, (my + CONTACT_Y) / 2, cz, 0.018, Math.max(0.05, my - CONTACT_Y), 0.018, 0x3a3f45);
    }
    // 선로변 신호기
    cy.add(mx + 15, 2.0, 2.95, 0.08, 4.6, 0x6e757c);
    bx.add(mx + 15, 4.3, 2.95, 0.3, 0.95, 0.42, 0x1c2024);
    const g = new T.Group();
    g.add(bx.build(batchMat));
    g.add(cy.build(batchMat));
    const mm1 = new T.Mesh(messGeo1, wireMat); g.add(mm1); wireObjs.push(mm1);
    const mm2 = new T.Mesh(messGeo2, wireMat); g.add(mm2); wireObjs.push(mm2);
    const drm = dr.build(batchMat); if (drm) { g.add(drm); wireObjs.push(drm); }
    const lampOn = new T.Mesh(new T.PlaneGeometry(0.2, 0.2), sigGreen);
    lampOn.position.set(mx + 15, 4.55, 2.73); lampOn.rotation.y = Math.PI; g.add(lampOn);
    const lampOff = new T.Mesh(new T.PlaneGeometry(0.2, 0.2), sigRed);
    lampOff.position.set(mx + 15, 4.28, 2.73); lampOff.rotation.y = Math.PI; g.add(lampOff);
    g.userData.baseX = ti * PERIOD_M;
    root.add(g); mastTiles.push(g);
  }

  /* ===================== 승강장 (60m 타일) ===================== */
  const PLAT_Z = -6.65;
  const PLAT_EDGE = -2.35;
  const platTex = new T.CanvasTexture(TX.makePlatformTileTexture());
  platTex.wrapS = platTex.wrapT = T.RepeatWrapping; platTex.repeat.set(24, 3.4); platTex.colorSpace = T.SRGBColorSpace; platTex.anisotropy = 4;
  const tactileTex = new T.CanvasTexture(TX.makeTactileTexture());
  tactileTex.wrapS = tactileTex.wrapT = T.RepeatWrapping; tactileTex.repeat.set(150, 1); tactileTex.colorSpace = T.SRGBColorSpace;
  const signTex = new T.CanvasTexture(TX.makeStationSignTexture(STATION.name, STATION.en));
  signTex.colorSpace = T.SRGBColorSpace;
  const pillarTex = new T.CanvasTexture(TX.makeStationPillarTexture(STATION.name));
  pillarTex.colorSpace = T.SRGBColorSpace;
  const adCanvases = [
    TX.makeAdTexture('GEMU', '테스터 센터\n철도 3D 쇼케이스', '#1c3d7a', '#0d1a33'),
    TX.makeAdTexture('1호선', '서울역 → 광운대\n급행 운행', '#0f5b8a', '#0a2740'),
    TX.makeAdTexture('철도 3D', '역대 전 열차를\n한눈에', '#7a1f36', '#2a0d18'),
  ];
  const adTexs = adCanvases.map((cv) => { const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t; });
  const platMat = lam({ map: platTex });
  const tactileMat = lam({ map: tactileTex });
  const glassMat = new T.MeshLambertMaterial({ color: 0xa9d4ea, transparent: true, opacity: 0.22, depthWrite: false });
  const basicLine = new T.MeshBasicMaterial({ color: 0x0052a4 });
  const basicWhite = new T.MeshBasicMaterial({ color: 0xf3f7ff });
  const basicEdge = new T.MeshBasicMaterial({ color: 0xf2f2f2 });
  const signMat = new T.MeshBasicMaterial({ map: signTex, side: T.DoubleSide });
  const pillarMat = new T.MeshBasicMaterial({ map: pillarTex });
  const adMats = adTexs.map((t) => new T.MeshBasicMaterial({ map: t, toneMapped: false }));

  const platTiles = [];
  const TILE_P = 60;
  for (let ti = -2; ti <= 1; ti++) {
    const g = new T.Group();
    const bx = new BoxBatch();
    // 슬래브
    bx.add(0, 0.56, PLAT_Z, TILE_P, 1.08, 8.7, 0x9ea2a4);
    // 스크린도어
    const psdZ = PLAT_EDGE - 0.72;
    bx.add(0, 3.38, psdZ, TILE_P, 0.46, 0.18, 0x444c56);
    const glassParts = [];
    const nBay = 25, bayW = TILE_P / nBay;
    for (let i = 0; i <= nBay; i++) {
      const px = -TILE_P / 2 + i * bayW;
      bx.add(px, 2.14, psdZ, 0.11, 2.14, 0.14, 0x444c56);
      if (i < nBay) {
        const cxm = px + bayW / 2;
        bx.add(cxm, 2.18, psdZ, 0.04, 1.96, 0.045, 0x444c56);
        bx.add(cxm, 2.5, psdZ, bayW * 0.7, 0.05, 0.05, 0x444c56);
        glassParts.push({ geo: new T.BoxGeometry(bayW - 0.11, 1.96, 0.03), matrix: new T.Matrix4().makeTranslation(cxm, 2.18, psdZ), color: 0xffffff });
      }
    }
    // 캐노피 기둥·지붕
    for (let i = 0; i < 5; i++) {
      const px = -TILE_P / 2 + 6 + i * 12;
      bx.add(px, 3.35, PLAT_Z - 0.9, 0.36, 4.5, 0.36, 0xbfc4c8);
      bx.bar(V3(px, 5.5, PLAT_Z - 0.9), V3(px, 6.0, PLAT_Z + 1.6), 0.16, 0xbfc4c8);
      bx.bar(V3(px, 5.5, PLAT_Z - 0.9), V3(px, 6.0, PLAT_Z - 3.4), 0.16, 0xbfc4c8);
    }
    bx.add(0, 6.08, PLAT_Z - 0.9, TILE_P, 0.16, 9.6, 0xd3d7da);
    bx.add(0, 5.98, PLAT_Z - 0.9, TILE_P, 0.05, 9.0, 0xb7bcc2);
    // 벤치
    for (const bx0 of [-9, 9]) {
      bx.add(bx0, 1.56, PLAT_Z - 2.6, 2.4, 0.1, 0.55, 0x54606e);
      bx.add(bx0, 1.86, PLAT_Z - 2.9, 2.4, 0.5, 0.08, 0x54606e);
    }
    // 광고 프레임
    for (let i = 0; i < 3; i++) bx.add(-TILE_P / 2 + 10 + i * 20, 2.3, -11.3, 1.56, 2.06, 0.12, 0x444c56);
    g.add(bx.build(batchMat));
    // 유리(병합)
    const glass = new T.Mesh(mergeTransformed(glassParts), glassMat);
    glass.renderOrder = 2;
    g.add(glass);
    // 승강장 상판·점자블록·안전선
    const top = new T.Mesh(new T.PlaneGeometry(TILE_P, 8.7), platMat);
    top.rotation.x = -Math.PI / 2; top.position.set(0, 1.103, PLAT_Z); g.add(top);
    const tactile = new T.Mesh(new T.PlaneGeometry(TILE_P, 0.4), tactileMat);
    tactile.rotation.x = -Math.PI / 2; tactile.position.set(0, 1.107, PLAT_EDGE - 0.38); g.add(tactile);
    const edgeLine = new T.Mesh(new T.PlaneGeometry(TILE_P, 0.1), basicEdge);
    edgeLine.rotation.x = -Math.PI / 2; edgeLine.position.set(0, 1.106, PLAT_EDGE - 0.08); g.add(edgeLine);
    const stripe = new T.Mesh(new T.PlaneGeometry(TILE_P, 0.07), basicLine);
    stripe.position.set(0, 3.24, psdZ + 0.1); g.add(stripe);
    // 캐노피 조명 (병합·기본재질)
    const lampParts = [];
    for (let i = 0; i < 10; i++) {
      const lx = -TILE_P / 2 + 3 + i * 6;
      lampParts.push({ geo: new T.BoxGeometry(2.4, 0.08, 0.26), matrix: new T.Matrix4().makeTranslation(lx, 5.93, PLAT_Z - 0.6), color: 0xffffff });
    }
    g.add(new T.Mesh(mergeTransformed(lampParts), basicWhite));
    // 행잉 역명판
    for (const sx of [-16, 14]) {
      const board = new T.Mesh(new T.PlaneGeometry(4.5, 0.97), signMat);
      board.position.set(sx, 4.62, PLAT_Z - 0.4); g.add(board);
      for (const hx of [-1.6, 1.6]) {
        const rod = new T.Mesh(new T.BoxGeometry(0.04, 0.5, 0.04), lam(0x444c56));
        rod.position.set(sx + hx, 5.35, PLAT_Z - 0.4); g.add(rod);
      }
    }
    // 기둥 역명 스트립
    for (let i = 0; i < 5; i++) {
      const px = -TILE_P / 2 + 6 + i * 12;
      const pSign = new T.Mesh(new T.PlaneGeometry(0.42, 1.7), pillarMat);
      pSign.position.set(px, 3.4, PLAT_Z - 0.7); g.add(pSign);
    }
    // 광고 라이트박스
    for (let i = 0; i < 3; i++) {
      const ax = -TILE_P / 2 + 10 + i * 20;
      const ad = new T.Mesh(new T.PlaneGeometry(1.44, 1.94), adMats[(i + (ti + 4)) % adMats.length]);
      ad.position.set(ax, 2.3, -11.23); g.add(ad);
    }
    g.userData.baseX = ti * TILE_P;
    root.add(g); platTiles.push(g);
  }
  // 승강장 뒤쪽 벽
  const backWall = new T.Mesh(new T.BoxGeometry(1000, 4.4, 0.5), lam(0x5c6670));
  backWall.position.set(0, 2.3, -11.95); root.add(backWall);
  const wallStrip = new T.Mesh(new T.BoxGeometry(1000, 0.55, 0.06), lam(0x0d2a55));
  wallStrip.position.set(0, 3.9, -11.68); root.add(wallStrip);

  /* ===================== 울타리·수목·도심 스카이라인 ===================== */
  const fenceMat = lam(0x4c5359);
  for (const fy of [0.95, 1.45]) {
    const rail = new T.Mesh(new T.BoxGeometry(1000, 0.05, 0.045), fenceMat);
    rail.position.set(0, fy, 15.2); root.add(rail);
  }
  {
    const inst = new T.InstancedMesh(new T.BoxGeometry(0.07, 2.0, 0.07), fenceMat, 340);
    const m4 = new T.Matrix4();
    for (let i = 0; i < 340; i++) { m4.makeTranslation(-510 + i * 3, 0.7, 15.2); inst.setMatrixAt(i, m4); }
    inst.instanceMatrix.needsUpdate = true; root.add(inst);
  }
  // 수목 — 인스턴스 3콜
  let sSeed = 4242;
  const rnd = () => { sSeed = (sSeed * 1664525 + 1013904223) >>> 0; return sSeed / 4294967296; };
  {
    const coneGeo = new T.ConeGeometry(2.1, 5.2, 7);
    const trunkGeo = new T.CylinderGeometry(0.18, 0.24, 2.2, 6);
    const cones = new T.InstancedMesh(coneGeo, lam({ color: 0xffffff }), 34);
    const trunks = new T.InstancedMesh(trunkGeo, lam(0x4a3b2c), 34);
    const m4 = new T.Matrix4(); const col = new T.Color();
    for (let i = 0; i < 34; i++) {
      // 시야 중앙(|x|<72)은 비워 두고 좌우 끝에만 수목을 둔다
      const side = i < 17 ? -1 : 1, k = i % 17;
      const x = side * (78 + k * 5.2 + rnd() * 3), z = 19 + rnd() * 5, h = 0.75 + rnd() * 0.55;
      m4.compose(V3(x, 2.2 * h + 1.4, z), new T.Quaternion(), V3(h, h, h));
      cones.setMatrixAt(i, m4); cones.setColorAt(i, col.set(rnd() > 0.5 ? 0x35563c : 0x42603f));
      m4.compose(V3(x, 0.5 * h, z), new T.Quaternion(), V3(h, h, h));
      trunks.setMatrixAt(i, m4);
    }
    cones.instanceMatrix.needsUpdate = true; if (cones.instanceColor) cones.instanceColor.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    root.add(cones, trunks);
  }
  // 도심 스카이라인 — 현대식 커튼월 유리 빌딩 (환경맵 반사 + 밤 창문 발광)
  const buildingMats = [];
  const bSpecs = [['#3f5a78', 2, 1.5], ['#35526e', 2, 1.9], ['#47627f', 2.5, 1.5], ['#2f4a66', 2, 1.7]];
  for (const [baseCol, rx, ry] of bSpecs) {
    const bt = TX.makeBuildingTextures(baseCol, '#ffd88a');
    const t = new T.CanvasTexture(bt.map); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
    const te = new T.CanvasTexture(bt.emissiveMap); te.colorSpace = T.SRGBColorSpace; te.wrapS = te.wrapT = T.RepeatWrapping; te.repeat.set(rx, ry);
    buildingMats.push(new T.MeshStandardMaterial({
      map: t, emissiveMap: te, emissive: new T.Color('#ffffff'), emissiveIntensity: 0.02,
      roughness: 0.22, metalness: 0.55, envMapIntensity: 0.9,
    }));
  }
  const roofBatch = new BoxBatch();
  let bIdx = 0;
  const addBuilding = (x, z, w, d, h) => {
    const mat = buildingMats[bIdx++ % buildingMats.length];
    const b = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    b.position.set(x, h / 2 - 0.6, z); root.add(b);
    roofBatch.add(x + w * 0.1, h + 0.0, z, w * 0.3, 1.2, d * 0.3, 0x5d6670);
  };
  const skyline = [
    [-190, -128, 30, 26, 44], [-146, -150, 34, 28, 62], [-100, -132, 26, 24, 36], [-52, -158, 38, 30, 72],
    [-4, -134, 28, 26, 40], [44, -152, 34, 28, 58], [92, -130, 26, 24, 34], [140, -156, 36, 30, 66],
    [190, -132, 30, 26, 46], [-262, -158, 34, 28, 54], [262, -156, 34, 28, 50], [26, -182, 32, 28, 88], [-120, -184, 30, 26, 80],
  ];
  skyline.forEach(([x, z, w, d, h]) => addBuilding(x, z, w, d, h));
  const lowline = [
    [-190, 104, 26, 18, 14], [-140, 112, 22, 16, 10], [-92, 100, 24, 18, 15], [-44, 110, 22, 16, 11],
    [4, 102, 26, 18, 17], [52, 112, 22, 16, 11], [100, 100, 24, 18, 14], [148, 110, 22, 16, 15],
    [196, 104, 24, 16, 12],
  ];
  lowline.forEach(([x, z, w, d, h]) => addBuilding(x, z, w, d, h));
  const roofMesh = roofBatch.build(batchMat);
  if (roofMesh) root.add(roofMesh);
  // 먼 산 능선 — 인스턴스 1콜
  {
    const hills = [[-420, -280, 180, 70], [-150, -340, 220, 95], [140, -310, 200, 80], [430, -260, 170, 62], [0, 440, 300, 70], [-320, 400, 220, 60], [330, 410, 200, 55]];
    const inst = new T.InstancedMesh(new T.ConeGeometry(1, 1, 7), lam({ color: 0xffffff }), hills.length);
    const m4 = new T.Matrix4(), col = new T.Color();
    hills.forEach(([x, z, r, h], i) => {
      m4.compose(V3(x, h / 2 - 8, z), new T.Quaternion(), V3(r, h, r));
      inst.setMatrixAt(i, m4); inst.setColorAt(i, col.set(i % 2 ? 0x465f50 : 0x3a5446));
    });
    inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
  }

  /* ===================== 시간대 ===================== */
  let skyMode = 'day';
  P.setTime = (mode) => {
    const pre = PRESETS[mode] || PRESETS.day;
    P.time = mode; P.mode = pre; P.isNight = pre.night;
    if (skyMode !== pre.sky) {
      skyMode = pre.sky;
      const nt = new T.CanvasTexture(TX.makeSkyTexture(skyMode)); nt.colorSpace = T.SRGBColorSpace;
      sky.material.map.dispose(); sky.material.map = nt; sky.material.needsUpdate = true;
    }
    scene.fog.color.setHex(pre.fog); scene.fog.near = pre.fogNear; scene.fog.far = pre.fogFar;
    hemi.color.setHex(pre.hemiSky); hemi.groundColor.setHex(pre.hemiGround); hemi.intensity = pre.hemiInt;
    sun.color.setHex(pre.sun); sun.intensity = pre.sunInt;
    sun.position.set(...pre.sunPos);
    fill.intensity = pre.night ? 0.22 : 0.35;
    renderer.toneMappingExposure = pre.exposure;
    starMat.opacity = pre.star;
    stars.visible = pre.star > 0.02;
    sunOrb.position.set(pre.sunPos[0] * 1.6, Math.max(20, pre.sunPos[1] * 1.35), pre.sunPos[2] * 1.6);
    sunOrb.material.color.setHex(mode === 'sunset' ? 0xffb06a : 0xfff6da);
    sunOrb.material.opacity = mode === 'night' ? 0 : 0.95;
    moonOrb.material.opacity = mode === 'night' ? 0.9 : 0;
    for (const m of buildingMats) m.emissiveIntensity = pre.night ? 0.42 : 0.02;
    basicWhite.color.set(pre.night ? 0xffffff : 0xc9d1da);
  };

  /* ===================== 스크롤 ===================== */
  const wrap = (tiles, period, scroll) => {
    const off = ((scroll % period) + period) % period;
    for (const t of tiles) t.position.x = t.userData.baseX - off;
  };
  P.update = (dt, speed) => {
    if (speed > 0) {
      P.scroll += speed * dt;
    } else if (P.scroll !== 0) {
      // 정차하면 타일 위상을 제자리로 부드럽게 되돌려 승강장 기둥·가선주가 전면 카메라 시야를 막지 않게 한다
      P.scroll -= Math.sign(P.scroll) * Math.min(Math.abs(P.scroll), dt * 90);
      if (Math.abs(P.scroll) < 0.02) P.scroll = 0;
    }
    wrap(sleeperTiles, TILE_S, P.scroll);
    wrap(mastTiles, PERIOD_M, P.scroll);
    wrap(platTiles, TILE_P, P.scroll);
    ballastTex.offset.x = (P.scroll / 4.5) % 1;
  };
  P.root = root; P.sky = sky; P.sun = sun; P.scroll = 0;
  P.setWireVisible = (v) => { for (const o of frontHideObjs) o.visible = !!v; };
  P.resetScroll = () => {
    P.scroll = 0;
    wrap(sleeperTiles, TILE_S, 0); wrap(mastTiles, PERIOD_M, 0); wrap(platTiles, TILE_P, 0);
    ballastTex.offset.x = 0;
  };
  return P;
}

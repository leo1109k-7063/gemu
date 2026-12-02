/* =========================================================
   landing/aircraft.js — 기체 5종 외부 3D 모델 + 조종실 + 토잉카
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import * as TX from './textures.js';

const D = Math.PI / 180;

function mat(colorOrOpts) {
  return new THREE.MeshLambertMaterial(typeof colorOrOpts === 'string' ? { color: colorOrOpts } : colorOrOpts);
}

/** 위·아래가 있는 테이퍼 날개 (x=스팬, z=코드, y=두께) */
function wingGeometry(rootChord, tipChord, halfSpan, thickness, sweep, dihedral, side = 1) {
  const x0 = 0, x1 = side * halfSpan;
  const y0 = 0, y1 = dihedral;
  const zR0 = rootChord / 2, zR1 = -rootChord / 2;
  const zT0 = tipChord / 2 - sweep, zT1 = -tipChord / 2 - sweep;
  const t = thickness / 2;
  const v = [
    // root top/bottom
    [x0, y0 + t, zR0], [x0, y0 + t, zR1], [x0, y0 - t, zR0], [x0, y0 - t, zR1],
    // tip top/bottom
    [x1, y1 + t, zT0], [x1, y1 + t, zT1], [x1, y1 - t, zT0], [x1, y1 - t, zT1],
  ];
  const idx = [
    0, 4, 5, 0, 5, 1, // top
    2, 3, 7, 2, 7, 6, // bottom
    0, 2, 6, 0, 6, 4, // leading
    1, 5, 7, 1, 7, 3, // trailing
    0, 1, 3, 0, 3, 2, // root
    4, 6, 7, 4, 7, 5, // tip
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function finGeometry(rootChord, tipChord, height, thickness, sweep) {
  const t = thickness / 2;
  const v = [
    [0, 0, rootChord / 2], [0, 0, -rootChord / 2], [0, height, tipChord / 2 - sweep], [0, height, -tipChord / 2 - sweep],
    [t, 0, rootChord / 2], [t, 0, -rootChord / 2], [t, height, tipChord / 2 - sweep], [t, height, -tipChord / 2 - sweep],
    [-t, 0, rootChord / 2], [-t, 0, -rootChord / 2], [-t, height, tipChord / 2 - sweep], [-t, height, -tipChord / 2 - sweep],
  ];
  const idx = [
    0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 2, 6, 0, 6, 4,
    1, 5, 7, 1, 7, 3, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function addWheel(parent, x, y, z, radius = 0.75, width = 0.55) {
  const w = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 10), mat('#22262a'));
  w.rotation.z = Math.PI / 2;
  w.position.set(x, y, z);
  w.castShadow = true;
  parent.add(w);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, width + 0.04, 8), mat('#b9c0c4'));
  hub.rotation.z = Math.PI / 2; hub.position.set(x, y, z);
  parent.add(hub);
  return w;
}

export function buildAircraft(spec) {
  const g = new THREE.Group();
  const L = spec.length, R = spec.fuselageR;
  const bodyMat = mat({ map: TX.fuselageTexture(spec) });
  const plain = mat(spec.livery.body);
  const dark = mat('#1d2833');
  const parts = { gearGroups: [], wheels: [], engines: [], navLights: [], hull: [] };

  /* 동체 */
  const midLen = L - spec.noseLen - spec.tailLen;
  const mid = new THREE.Mesh(new THREE.CylinderGeometry(R, R, midLen, 16, 1, false), bodyMat);
  mid.rotation.x = Math.PI / 2;
  mid.position.z = (spec.tailLen - spec.noseLen) / 2;
  mid.castShadow = true; mid.receiveShadow = true;
  g.add(mid);
  parts.hull.push(mid);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(R, spec.noseLen, 16), plain);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = L / 2 - spec.noseLen / 2;
  nose.castShadow = true;
  g.add(nose);
  parts.hull.push(nose);
  const tailCone = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.16, spec.tailLen, 16), plain);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.z = -L / 2 + spec.tailLen / 2;
  tailCone.castShadow = true;
  g.add(tailCone);
  parts.hull.push(tailCone);

  /* 조종실 창 */
  for (const side of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 1.3), dark);
    win.position.set(side * (R * 0.72), R * 0.55, L / 2 - spec.noseLen * 0.42);
    win.rotation.y = side * 0.35;
    g.add(win);
  }
  const noseWin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.1), dark);
  noseWin.position.set(0, R * 0.92, L / 2 - spec.noseLen * 0.35);
  noseWin.rotation.x = -0.3;
  g.add(noseWin);
  parts.hull.push(noseWin);

  /* 주날개 */
  const wingY = spec.wingY;
  const half = spec.span / 2;
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(wingGeometry(spec.wingChord, spec.wingTipChord, half, 0.55, spec.wingSweep, spec.dihedral * half, side), plain);
    w.position.set(0, wingY, -0.8);
    w.castShadow = true; w.receiveShadow = true;
    g.add(w);
    // 날개 스트라이프
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(half * 0.94, 0.08, 0.7), mat(spec.livery.stripe));
    stripe.position.set(side * half * 0.48, wingY + 0.3 + spec.dihedral * half * 0.5, -0.8 - spec.wingSweep * 0.45);
    g.add(stripe);
    if (spec.winglet) {
      const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 2.2), mat(spec.livery.stripe));
      winglet.position.set(side * half * 0.98, wingY + spec.dihedral * half + 0.8, -0.8 - spec.wingSweep + 0.4);
      winglet.rotation.x = -0.12;
      g.add(winglet);
    }
  }

  /* 동체 치트라인 (옆면 스트라이프) */
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, L * 0.72), mat(spec.livery.stripe));
    line.position.set(side * (R + 0.01), 0.15, 0.5);
    g.add(line);
    const accent = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, L * 0.72), mat(spec.livery.accent));
    accent.position.set(side * (R + 0.02), -0.12, 0.5);
    g.add(accent);
  }

  /* 엔진 */
  for (const side of [-1, 1]) {
    const eg = new THREE.Group();
    const nac = new THREE.Mesh(new THREE.CylinderGeometry(spec.engineR, spec.engineR * 0.92, spec.engineLen, 12), mat({ map: TX.engineTexture(spec) }));
    nac.rotation.x = Math.PI / 2;
    nac.castShadow = true;
    eg.add(nac);
    const intake = new THREE.Mesh(new THREE.CircleGeometry(spec.engineR * 0.85, 12), mat('#18232b'));
    intake.position.z = spec.engineLen / 2 + 0.02;
    eg.add(intake);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(spec.engineR * 0.45, 10), mat('#9aa7ad'));
    fan.position.z = spec.engineLen / 2 + 0.03;
    eg.add(fan);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, spec.engineLen * 0.7), plain);
    pylon.position.set(0, spec.engineR * 0.9, -0.4);
    eg.add(pylon);
    eg.position.set(side * spec.engineX, spec.engineY, -1.6);
    g.add(eg);
    parts.engines.push(eg);
  }

  /* 꼬리 */
  const fin = new THREE.Mesh(finGeometry(spec.length * 0.13, spec.length * 0.06, spec.tailH, 0.55, spec.length * 0.09), mat(spec.livery.stripe));
  fin.position.set(0, R * 0.6, -L / 2 + spec.tailLen * 0.55);
  fin.castShadow = true;
  g.add(fin);
  const hstab = new THREE.Mesh(wingGeometry(spec.wingChord * 0.55, spec.wingChord * 0.25, spec.span * 0.17, 0.3, spec.wingSweep * 0.4, 0.06 * spec.span * 0.17, 1), plain);
  hstab.position.set(0, R * 0.55, -L / 2 + spec.tailLen * 0.75);
  hstab.castShadow = true;
  g.add(hstab);
  const hstab2 = new THREE.Mesh(wingGeometry(spec.wingChord * 0.55, spec.wingChord * 0.25, spec.span * 0.17, 0.3, spec.wingSweep * 0.4, 0.06 * spec.span * 0.17, -1), plain);
  hstab2.position.copy(hstab.position);
  g.add(hstab2);

  /* 조종면: 플랩·에일러론·스포일러 */
  const flapChord = spec.wingChord * 0.24;
  const addSurface = (side, xOff, zOff, width, chord, y, matColor) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, y, zOff);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(width, 0.14, chord), mat(matColor || spec.livery.body));
    panel.position.z = -chord / 2;
    panel.castShadow = true;
    pivot.add(panel);
    pivot.userData.side = side;
    g.add(pivot);
    return pivot;
  };
  parts.flapL = addSurface(-1, -half * 0.30, -0.8 - spec.wingChord * 0.5, half * 0.34, flapChord, wingY, spec.livery.body);
  parts.flapR = addSurface(1, half * 0.30, -0.8 - spec.wingChord * 0.5, half * 0.34, flapChord, wingY, spec.livery.body);
  parts.aileronL = addSurface(-1, -half * 0.78, -0.8 - spec.wingSweep * 0.35 - spec.wingChord * 0.42, half * 0.20, flapChord * 0.9, wingY + spec.dihedral * half * 0.75, spec.livery.body);
  parts.aileronR = addSurface(1, half * 0.78, -0.8 - spec.wingSweep * 0.35 - spec.wingChord * 0.42, half * 0.20, flapChord * 0.9, wingY + spec.dihedral * half * 0.75, spec.livery.body);
  parts.spoilerL = addSurface(-1, -half * 0.42, -0.8 - spec.wingChord * 0.18, half * 0.26, flapChord * 0.55, wingY + 0.16, '#c7ced2');
  parts.spoilerR = addSurface(1, half * 0.42, -0.8 - spec.wingChord * 0.18, half * 0.26, flapChord * 0.55, wingY + 0.16, '#c7ced2');
  parts.elevatorL = addSurface(-1, -spec.span * 0.09, -L / 2 + spec.tailLen * 0.75 - spec.wingChord * 0.14, spec.span * 0.14, spec.wingChord * 0.16, R * 0.55, spec.livery.body);
  parts.elevatorR = addSurface(1, spec.span * 0.09, -L / 2 + spec.tailLen * 0.75 - spec.wingChord * 0.14, spec.span * 0.14, spec.wingChord * 0.16, R * 0.55, spec.livery.body);
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.12, spec.tailH * 0.72, spec.length * 0.05), mat(spec.livery.stripe));
  rudder.position.set(0, R * 0.6 + spec.tailH * 0.36, -L / 2 + spec.tailLen * 0.55 - spec.length * 0.065);
  g.add(rudder);
  parts.rudder = rudder;

  /* 랜딩기어 */
  const gearH = spec.gearH;
  const makeGear = (x, z, radius) => {
    const grp = new THREE.Group();
    grp.position.set(x, -R * 0.55, z);
    grp.userData.baseY = -R * 0.55;
    grp.userData.gearH = gearH;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.3, gearH - R * 0.55, 6), mat('#c4cbcf'));
    strut.position.y = -(gearH - R * 0.55) / 2;
    grp.add(strut);
    addWheel(grp, 0, -(gearH - R * 0.55), 0, radius, 0.5);
    g.add(grp);
    parts.gearGroups.push(grp);
    return grp;
  };
  makeGear(0, L / 2 - spec.noseLen - 1.6, 0.62);
  makeGear(-spec.gearX, spec.gearZ, 0.86);
  makeGear(spec.gearX, spec.gearZ, 0.86);

  /* 항공사 표시 */
  const name = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.8), new THREE.MeshBasicMaterial({ map: TX.signTexture('GEMU AIR', '#ffffff', spec.livery.stripe), transparent: true }));
  name.position.set(R + 0.02, 0.35, 1.5);
  name.rotation.y = -Math.PI / 2;
  g.add(name);

  /* 등화 */
  const red = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 5), new THREE.MeshBasicMaterial({ color: '#ff3b30' }));
  red.position.set(-half + 0.5, wingY + 0.4, -0.8 - spec.wingSweep);
  g.add(red);
  const green = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 5), new THREE.MeshBasicMaterial({ color: '#35ff6a' }));
  green.position.set(half - 0.5, wingY + 0.4, -0.8 - spec.wingSweep);
  g.add(green);
  const white = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 5), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  white.position.set(0, R * 0.4, -L / 2 - 0.4);
  g.add(white);
  parts.navLights.push(red, green, white);

  /* 조종실 */
  const cockpit = buildCockpit(spec);
  g.add(cockpit.group);
  parts.cockpit = cockpit;

  g.userData.parts = parts;
  return { group: g, parts, cockpit, spec };
}

/* ---------------- 조종실 ---------------- */
export function buildCockpit(spec) {
  const c = spec.cockpit;
  const g = new THREE.Group();
  const eyeZ = spec.length * c.eyeZ;
  const eyeY = c.eyeY;
  g.position.set(0, 0, 0);
  const dashboard = new THREE.Group();
  const panelMat = mat({ map: TX.cockpitPanelTexture(spec) });
  const trim = mat('#20242a');
  const light = mat('#3b424b');

  // 글레어실드 + 대시보드
  const glare = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.08, 0.5), trim);
  glare.position.set(0, eyeY - 0.12, eyeZ + 1.5); g.add(glare);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.55, 0.5), panelMat);
  dash.position.set(0, eyeY - 0.65, eyeZ + 1.85); dash.castShadow = true; g.add(dash);
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 1.6), panelMat);
  pedestal.position.set(0, eyeY - 0.98, eyeZ + 0.55); g.add(pedestal);

  // 스크린
  const screenDefs = [];
  const n = c.screens;
  if (n <= 3) {
    screenDefs.push({ key: 'pfd', x: 0.52 }, { key: 'nd', x: 0 }, { key: 'eicas', x: -0.52 });
  } else if (n === 4) {
    screenDefs.push({ key: 'pfd', x: 0.9, y: 0.14 }, { key: 'nd', x: 0.3, y: 0.14 }, { key: 'eicas', x: -0.3, y: -0.12 }, { key: 'map', x: -0.9, y: -0.12 });
  } else {
    screenDefs.push({ key: 'pfd', x: 0.95, y: 0.2 }, { key: 'nd', x: 0.32, y: 0.2 }, { key: 'eicas', x: -0.32, y: 0.2 }, { key: 'map', x: -0.95, y: 0.2 },
      { key: 'pfd2', x: 0.95, y: -0.22 }, { key: 'eicas2', x: 0, y: -0.22 });
  }
  const screens = [];
  for (const d of screenDefs) {
    const sc = TX.makeScreen(256, 256);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.3), new THREE.MeshBasicMaterial({ map: sc.texture, side: THREE.DoubleSide }));
    mesh.position.set(d.x, eyeY - 0.34 + (d.y || 0), eyeZ + 1.45);
    mesh.userData.screen = sc;
    mesh.userData.key = d.key;
    g.add(mesh);
    screens.push(mesh);
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.05), trim);
    bezel.position.copy(mesh.position); bezel.position.z += 0.035;
    g.add(bezel);
  }

  // 요크 / 사이드스틱
  const flightControls = {};
  if (c.type === 'yoke') {
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.65, 6), light);
    column.position.set(0, eyeY - 0.72, eyeZ + 1.02); column.rotation.x = 0.25; g.add(column);
    const yoke = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 6, 12), trim);
    yoke.add(ring);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.07, 0.07), light);
    yoke.add(bar);
    yoke.position.set(0, eyeY - 0.45, eyeZ + 1.12);
    yoke.rotation.x = -1.1;
    g.add(yoke);
    flightControls.yoke = yoke;
  } else {
    for (const side of [-1, 1]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.2), trim);
      base.position.set(side * 0.62, eyeY - 0.68, eyeZ + 1.12); g.add(base);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.3, 6), light);
      stick.position.set(side * 0.62, eyeY - 0.52, eyeZ + 1.1); stick.rotation.x = 0.15; g.add(stick);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.17, 0.11), trim);
      grip.position.set(side * 0.62, eyeY - 0.36, eyeZ + 1.08); g.add(grip);
      flightControls['stick' + (side < 0 ? 'L' : 'R')] = stick;
    }
  }

  // 스로틀 레버
  const throttleLevers = [];
  const quad = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.45), trim);
  quad.position.set(-0.92, eyeY - 0.9, eyeZ + 1.12); g.add(quad);
  for (const side of [-1, 1]) {
    const lever = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.26, 0.09), light);
    arm.position.y = 0.13; lever.add(arm);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.14), mat(side < 0 ? '#d8b45a' : '#8fb4d8'));
    knob.position.y = 0.26; lever.add(knob);
    lever.position.set(-0.92 + side * 0.11, eyeY - 0.84, eyeZ + 1.06);
    lever.rotation.x = -0.5;
    g.add(lever);
    throttleLevers.push(lever);
    // 스로틀 게이트
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.5), trim);
    gate.position.set(-0.92 + side * 0.11, eyeY - 0.76, eyeZ + 1.08); g.add(gate);
  }
  // 플랩/기어 레버
  const flapLever = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.08), mat('#d8b45a'));
  flapLever.position.set(-1.02, eyeY - 0.86, eyeZ + 1.22); flapLever.rotation.x = -0.3; g.add(flapLever);
  const gearLever = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.08), mat('#b9c0c4'));
  gearLever.position.set(1.02, eyeY - 0.86, eyeZ + 1.22); gearLever.rotation.x = 0.2; g.add(gearLever);

  // 창틀
  const frameMat = mat('#2b3540');
  const z0 = eyeZ + 1.98;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.22), frameMat);
  topBar.position.set(0, eyeY + 0.64, z0); g.add(topBar);
  // 하단 창틀은 글레어실드가 대신합니다.
  const centerPost = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.16), frameMat);
  centerPost.position.set(0, eyeY + 0.3, z0); g.add(centerPost);
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 0.2), frameMat);
    pillar.position.set(side * 1.38, eyeY + 0.25, z0); g.add(pillar);
    // 측면 창틀
    const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 2.2), frameMat);
    sideBar.position.set(side * 1.42, eyeY + 0.64, eyeZ + 0.8); g.add(sideBar);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.42, 0.18), frameMat);
    lower.position.set(side * 1.35, eyeY - 0.35, eyeZ + 1.4); g.add(lower);
    // 옆벽: 아래 패널과 위 천장만 남겨 측면 창을 만듭니다.
    const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 1.8), mat('#2b323a'));
    lowerWall.position.set(side * 2.0, eyeY - 0.62, eyeZ + 0.2); g.add(lowerWall);
    const upperWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 1.8), mat('#252b32'));
    upperWall.position.set(side * 2.0, eyeY + 0.8, eyeZ + 0.2); g.add(upperWall);
    // 창문 유리
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false }));
    glass.position.set(side * 1.48, eyeY + 0.22, eyeZ + 0.9);
    glass.rotation.y = -side * Math.PI / 2;
    g.add(glass);
  }
  // 앞 유리
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.9), new THREE.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false }));
  frontGlass.position.set(0, eyeY + 0.25, z0 + 0.01);
  g.add(frontGlass);

  // 천장/오버헤드
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 2.4), mat('#20262d'));
  roof.position.set(0, eyeY + 0.8, eyeZ + 0.5); g.add(roof);
  for (let i = 0; i < 12; i++) {
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.1), new THREE.MeshBasicMaterial({ color: i % 3 ? '#51606c' : '#e0b23c' }));
    btn.position.set(-0.9 + (i % 6) * 0.36, eyeY + 0.69, eyeZ + (i < 6 ? -0.1 : 0.35));
    g.add(btn);
  }
  // 조종석 조명 (내부가 너무 어둡지 않게)
  const cabinLight = new THREE.PointLight(0xffe9c8, 0.75, 9, 1.6);
  cabinLight.position.set(0, eyeY + 0.55, eyeZ + 1.1);
  g.add(cabinLight);
  const panelGlow = new THREE.PointLight(0x7fc8ff, 0.35, 5, 2);
  panelGlow.position.set(0, eyeY - 0.4, eyeZ + 1.2);
  g.add(panelGlow);
  // 조종석 바닥
  const floor = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.1, 3.4), mat('#1b2025'));
  floor.position.set(0, eyeY - 1.28, eyeZ + 0.4); g.add(floor);

  // 좌석 등받이
  for (const side of [-1, 1]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.0, 0.18), mat('#3b4a58'));
    seat.position.set(side * 0.55, eyeY - 0.55, eyeZ - 0.75); seat.rotation.x = 0.12; g.add(seat);
  }
  // HUD
  if (c.hud) {
    const hud = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    hud.position.set(0, eyeY + 0.18, z0 - 0.35);
    g.add(hud);
  }

  return { group: g, screens, throttleLevers, flightControls, flapLever, gearLever, eyeY, eyeZ };
}

/* ---------------- 토잉 카 ---------------- */
export function buildTowCar() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 8.2), mat('#e8b23c'));
  body.position.y = 1.6; body.castShadow = true; g.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.7, 2.6), mat('#f0c65a'));
  cab.position.set(0, 3.2, 1.8); g.add(cab);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.0, 0.1), mat('#2b3f4d'));
  glass.position.set(0, 3.35, 3.05); g.add(glass);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.6, 0.5), mat('#3c4247'));
  bumper.position.set(0, 0.9, 4.1); g.add(bumper);
  for (const side of [-1, 1]) {
    for (const z of [-2.6, 0, 2.4]) {
      addWheel(g, side * 2.1, 0.9, z, 0.9, 0.6);
    }
  }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff9f1c' }));
  beacon.position.set(0, 4.3, 1.2); g.add(beacon);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 2.4), mat('#3c4247'));
  arm.position.set(0, 0.8, 5.3); g.add(arm);
  g.userData.beacon = beacon;
  return g;
}

/* ---------------- 매 프레임 애니메이션 ---------------- */
export function updateAircraft(aircraft, state, controls, dt, time) {
  const p = aircraft.parts;
  const gear = state.gear ?? 0;
  for (const gg of p.gearGroups) {
    gg.visible = gear > 0.03;
    gg.scale.y = Math.max(0.14, gear);
    gg.position.y = (gg.userData.baseY ?? 0) + (1 - gear) * ((gg.userData.gearH ?? 2.5) - 0.3);
  }
  const flap = (state.flaps ?? 0) / 3;
  if (p.flapL) p.flapL.rotation.x = flap * 0.62;
  if (p.flapR) p.flapR.rotation.x = flap * 0.62;
  if (p.spoilerL) p.spoilerL.rotation.x = (state.spoiler ?? 0) * -0.85;
  if (p.spoilerR) p.spoilerR.rotation.x = (state.spoiler ?? 0) * -0.85;
  const bank = controls?.bank || 0;
  if (p.aileronL) p.aileronL.rotation.x = bank * 0.35;
  if (p.aileronR) p.aileronR.rotation.x = -bank * 0.35;
  const pitch = controls?.pitch || 0;
  if (p.elevatorL) p.elevatorL.rotation.x = -pitch * 0.35;
  if (p.elevatorR) p.elevatorR.rotation.x = -pitch * 0.35;
  if (p.rudder) p.rudder.rotation.y = (controls?.rudder || 0) * 0.35;
  // 조종실
  for (const h of (p.hull || [])) h.visible = !state.cockpitVisible;
  const c = aircraft.cockpit;
  if (c) {
    c.group.visible = !!state.cockpitVisible;
    const thr = state.thr ?? 0;
    c.throttleLevers.forEach((lever, i) => { lever.rotation.x = -0.65 + thr * 1.15 + (i ? 0.03 : 0); });
    if (c.flapLever) c.flapLever.rotation.x = -0.3 - flap * 0.35;
    if (c.gearLever) c.gearLever.rotation.x = 0.2 - gear * 0.4;
    if (c.flightControls?.yoke) { c.flightControls.yoke.rotation.x = -1.1 + pitch * 0.18; c.flightControls.yoke.rotation.z = bank * 0.35; }
    if (c.flightControls?.stickL) { c.flightControls.stickL.rotation.x = 0.15 + pitch * 0.25; c.flightControls.stickL.rotation.z = bank * 0.3; }
    if (c.flightControls?.stickR) { c.flightControls.stickR.rotation.x = 0.15 + pitch * 0.25; c.flightControls.stickR.rotation.z = bank * 0.3; }
    c._screenT = (c._screenT ?? 0) + dt;
    if (state.screensDirty !== false && c._screenT > 0.07) {
      c._screenT = 0;
      for (const screen of c.screens) {
        const g = screen.userData.screen.ctx;
        const key = screen.userData.key;
        if (key.startsWith('pfd')) TX.drawPFD(g, 256, 256, state);
        else if (key === 'nd' || key === 'map') TX.drawND(g, 256, 256, state);
        else TX.drawEICAS(g, 256, 256, { ...state, engineCount: 2 });
        screen.userData.screen.texture.needsUpdate = true;
      }
    }
  }
}

export function buildTrafficAircraft(color = '#e7ecef') {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 30, 10), mat(color));
  body.rotation.x = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5, 10), mat(color));
  nose.rotation.x = Math.PI / 2; nose.position.z = 17.5; g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(34, 0.8, 5), mat(color));
  wing.position.set(0, 0.4, 0); g.add(wing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8, 6), mat('#d8624a'));
  fin.position.set(0, 4.5, -12); g.add(fin);
  return g;
}

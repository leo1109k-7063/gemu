/* =========================================================
   landing/aircraft.js — 기체 5종 외부 3D 모델 + 조종실 + 토잉카
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import * as TX from './textures.js?v=20261202r11';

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
      // 윙렛 액센트
      const tipPaint = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 2.2), mat(spec.livery.accent));
      tipPaint.position.set(side * half * 0.985, wingY + spec.dihedral * half + 1.35, -0.8 - spec.wingSweep + 0.4);
      g.add(tipPaint);
    } else if (spec.raked) {
      // 787/777 레이크드 윙팁 (위로 살짝 젖혀진 날개 끝)
      const tip = new THREE.Mesh(wingGeometry(spec.wingTipChord, spec.wingTipChord * 0.45, half * 0.2, 0.3, spec.wingSweep * 0.6, spec.dihedral * half * 0.5, side), plain);
      tip.position.set(side * half * 0.8, wingY + spec.dihedral * half * 0.8, -0.8 - spec.wingSweep * 0.75);
      tip.rotation.z = side * -0.12;
      g.add(tip);
      const tipStripe = new THREE.Mesh(new THREE.BoxGeometry(half * 0.2, 0.06, 0.5), mat(spec.livery.stripe));
      tipStripe.position.set(side * half * 0.9, wingY + spec.dihedral * half + 0.35, -0.8 - spec.wingSweep * 0.9);
      g.add(tipStripe);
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
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(spec.engineR * 0.55, spec.engineR * 0.4, 1.2, 10), mat('#3c464e'));
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.z = -spec.engineLen / 2 - 0.5;
    eg.add(exhaust);
    /* 역추진 장치 — 트랜슬레이트 슬리브가 앞으로 나오고 버킷이 바깥으로 열립니다. */
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.engineR * 1.04, spec.engineR * 1.0, spec.engineLen * 0.3, 12, 1, true),
      new THREE.MeshLambertMaterial({ color: '#8e9aa0', side: THREE.DoubleSide }));
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.z = spec.engineLen * 0.12;
    eg.add(sleeve);
    const buckets = [];
    for (const s of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(s * spec.engineR * 0.58, -spec.engineR * 0.2, -spec.engineLen * 0.2);
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, spec.engineR * 0.9, spec.engineLen * 0.58),
        mat({ map: TX.engineTexture(spec) }));
      panel.position.x = s * 0.18;
      hinge.add(panel);
      eg.add(hinge);
      buckets.push(hinge);
    }
    eg.userData.reverser = { buckets, sleeve, sleeveZ: sleeve.position.z };
    if (spec.raked) {
      // 787/777 엔진 셰브런 (톱니 배기)
      for (let ch = 0; ch < 8; ch++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 3), mat('#2f3a43'));
        const a = (ch / 8) * Math.PI * 2;
        tooth.position.set(Math.cos(a) * spec.engineR * 0.52, Math.sin(a) * spec.engineR * 0.52, -spec.engineLen / 2 - 1.0);
        tooth.rotation.x = -Math.PI / 2;
        eg.add(tooth);
      }
    }
    eg.position.set(side * spec.engineX, spec.engineY, -1.6);
    g.add(eg);
    parts.engines.push(eg);
  }

  /* 꼬리 */
  const fin = new THREE.Mesh(finGeometry(spec.length * 0.13, spec.length * 0.06, spec.tailH, 0.55, spec.length * 0.09), mat(spec.livery.stripe));
  fin.position.set(0, R * 0.6, -L / 2 + spec.tailLen * 0.55);
  fin.castShadow = true;
  g.add(fin);
  // 꼬리날개 픽셀 로고 (양면)
  const tailTex = TX.tailTexture(spec);
  for (const s of [-1, 1]) {
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(spec.length * 0.12, spec.tailH * 0.82),
      new THREE.MeshBasicMaterial({ map: tailTex, transparent: true, side: THREE.DoubleSide }));
    logo.position.set(s * 0.29, R * 0.6 + spec.tailH * 0.46, -L / 2 + spec.tailLen * 0.55 - spec.length * 0.03);
    logo.rotation.y = s * Math.PI / 2;
    g.add(logo);
  }
  // APU 배기구 + 등록기호
  const apu = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 0.9, 8), mat('#3a444c'));
  apu.rotation.x = Math.PI / 2;
  apu.position.set(0, R * 0.25, -L / 2 - 0.15);
  g.add(apu);
  const reg = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.2), new THREE.MeshBasicMaterial({ map: TX.signTexture('HL' + (2000 + (spec.seats || 0)), spec.livery.body, spec.livery.stripe), transparent: true }));
  reg.position.set(-(R + 0.02), -R * 0.25, -L / 2 + spec.tailLen * 0.9);
  reg.rotation.y = -Math.PI / 2;
  g.add(reg);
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
  // 대형 기체(787·777) 6륜 보기
  if (L > 50) {
    for (const s of [-1, 1]) {
      const bogie = parts.gearGroups.find(gg => Math.sign(gg.position.x) === s);
      if (bogie) {
        addWheel(bogie, 0, -(gearH - R * 0.55), -1.6, 0.8, 0.5);
        addWheel(bogie, 0, -(gearH - R * 0.55), 1.6, 0.8, 0.5);
      }
    }
  }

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
const COCKPIT_VARIANT = {
  a220: { window: 'airbus', eyebrow: false, hud: false, accent: '#4b5f72', standby: 'digital', rows: 2 },
  b737: { window: 'boeing', eyebrow: true, hud: false, accent: '#6b6f5a', standby: 'analog', rows: 3 },
  a320: { window: 'airbus', eyebrow: false, hud: false, accent: '#4a5e70', standby: 'digital', rows: 2 },
  b787: { window: 'dreamliner', eyebrow: false, hud: true, accent: '#4fb4e0', standby: 'digital', rows: 3 },
  b777: { window: 'boeing', eyebrow: false, hud: false, accent: '#7a6c4f', standby: 'analog', rows: 3 }
};

function screenLayout(n) {
  if (n <= 3) {
    return [
      { key: 'pfd', x: 0.60, y: 0.0, w: 0.42, h: 0.34 },
      { key: 'nd', x: 0.0, y: 0.0, w: 0.42, h: 0.34 },
      { key: 'eicas', x: -0.60, y: 0.0, w: 0.42, h: 0.34 }
    ];
  }
  if (n === 4) {
    return [
      { key: 'pfd', x: 0.72, y: 0.12, w: 0.31, h: 0.27 },
      { key: 'nd', x: 0.24, y: 0.12, w: 0.31, h: 0.27 },
      { key: 'eicas', x: -0.24, y: 0.12, w: 0.31, h: 0.27 },
      { key: 'map', x: -0.72, y: 0.12, w: 0.31, h: 0.27 }
    ];
  }
  return [
    { key: 'pfd', x: 0.72, y: 0.2, w: 0.29, h: 0.24 },
    { key: 'nd', x: 0.24, y: 0.2, w: 0.29, h: 0.24 },
    { key: 'eicas', x: -0.24, y: 0.2, w: 0.29, h: 0.24 },
    { key: 'map', x: -0.72, y: 0.2, w: 0.29, h: 0.24 },
    { key: 'pfd2', x: 0.56, y: -0.16, w: 0.28, h: 0.21 },
    { key: 'eicas2', x: -0.56, y: -0.16, w: 0.28, h: 0.21 }
  ];
}

export function buildCockpit(spec) {
  const c = spec.cockpit;
  const v = COCKPIT_VARIANT[spec.id] || COCKPIT_VARIANT.a220;
  const g = new THREE.Group();
  const eyeZ = spec.length * c.eyeZ;
  const eyeY = c.eyeY;
  const z0 = eyeZ + 1.98;
  const panelMat = mat({ map: TX.cockpitPanelTexture(spec) });
  const trim = mat('#1d2228');
  const light = mat('#39424b');
  const frameMat = mat(v.window === 'dreamliner' ? '#1b242c' : v.window === 'boeing' ? '#242a30' : '#2b3540');
  const accentMat = new THREE.MeshBasicMaterial({ color: v.accent });

  /* 글레어실드 + 대시보드 (전방 시야를 가리지 않게 낮게) */
  const glare = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.09, v.window === 'dreamliner' ? 0.66 : 0.52), trim);
  glare.position.set(0, eyeY - 0.4, eyeZ + 1.5);
  g.add(glare);
  const glareLip = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.04, 0.08), new THREE.MeshBasicMaterial({ color: v.accent, transparent: true, opacity: 0.55 }));
  glareLip.position.set(0, eyeY - 0.445, eyeZ + 1.79);
  g.add(glareLip);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.5, 0.5), panelMat);
  dash.position.set(0, eyeY - 0.82, eyeZ + 1.85);
  dash.castShadow = true;
  g.add(dash);
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.52, 1.7), panelMat);
  pedestal.position.set(0, eyeY - 1.0, eyeZ + 0.55);
  g.add(pedestal);

  /* 계기 스크린 */
  const screens = [];
  const layout = screenLayout(c.screens);
  for (const d of layout) {
    const sc = TX.makeScreen(256, 256);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), new THREE.MeshBasicMaterial({ map: sc.texture, side: THREE.DoubleSide }));
    mesh.position.set(d.x, eyeY - 0.45 + d.y, eyeZ + 1.48);
    mesh.userData.screen = sc;
    mesh.userData.key = d.key;
    g.add(mesh);
    screens.push(mesh);
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(d.w + 0.07, d.h + 0.07, 0.05), trim);
    bezel.position.copy(mesh.position);
    bezel.position.z += 0.04;
    g.add(bezel);
    // 화면 테두리 액센트 (기체별 색)
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(d.w + 0.03, 0.012), new THREE.MeshBasicMaterial({ color: v.accent }));
    edge.position.set(d.x, eyeY - 0.45 + d.y + d.h / 2 + 0.02, eyeZ + 1.455);
    g.add(edge);
  }
  // 스탠바이 계기 (보잉: 아날로그 3침 / 에어버스: 디지털)
  for (let i = 0; i < 3; i++) {
    const x = 0.06 + i * 0.17;
    if (v.standby === 'analog') {
      const bez = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 12), trim);
      bez.rotation.x = Math.PI / 2;
      bez.position.set(x, eyeY - 0.66, eyeZ + 1.5);
      g.add(bez);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.06, 12), new THREE.MeshBasicMaterial({ color: '#0d1418' }));
      face.position.set(x, eyeY - 0.66, eyeZ + 1.485);
      g.add(face);
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.045, 0.005), new THREE.MeshBasicMaterial({ color: '#f4f4ea' }));
      needle.position.set(x, eyeY - 0.64, eyeZ + 1.48);
      needle.rotation.z = -0.6 + i * 0.6;
      g.add(needle);
    } else {
      const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.09), new THREE.MeshBasicMaterial({ color: '#10282e' }));
      sm.position.set(x, eyeY - 0.66, eyeZ + 1.49);
      g.add(sm);
    }
  }

  /* 조종 입력: 요크(보잉) vs 사이드스틱(에어버스) */
  const flightControls = {};
  if (c.type === 'yoke') {
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 7), light);
    column.position.set(0, eyeY - 0.74, eyeZ + 1.02);
    column.rotation.x = 0.22;
    g.add(column);
    const yoke = new THREE.Group();
    const hub = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.12), trim);
    yoke.add(hub);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.04, 6, 10, Math.PI * 1.1), light);
      horn.rotation.z = s > 0 ? 0 : Math.PI;
      horn.position.set(s * 0.16, 0.03, 0);
      yoke.add(horn);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.17, 0.12), trim);
      grip.position.set(s * 0.33, 0.02, 0);
      yoke.add(grip);
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.03), new THREE.MeshBasicMaterial({ color: '#d8b45a' }));
      btn.position.set(s * 0.33, 0.1, 0.06);
      yoke.add(btn);
    }
    yoke.position.set(0, eyeY - 0.45, eyeZ + 1.14);
    yoke.rotation.x = -1.12;
    g.add(yoke);
    flightControls.yoke = yoke;
  } else {
    for (const side of [-1, 1]) {
      // 사이드 콘솔 선반
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.72), light);
      shelf.position.set(side * 1.42, eyeY - 0.72, eyeZ + 0.86);
      g.add(shelf);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.24), trim);
      base.position.set(side * 1.36, eyeY - 0.66, eyeZ + 1.06);
      g.add(base);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.32, 7), light);
      stick.position.set(side * 1.36, eyeY - 0.5, eyeZ + 1.04);
      stick.rotation.x = 0.12;
      g.add(stick);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.1), trim);
      grip.position.set(side * 1.36, eyeY - 0.33, eyeZ + 1.02);
      g.add(grip);
      const trig = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: '#e0584a' }));
      trig.position.set(side * 1.36, eyeY - 0.26, eyeZ + 1.0);
      g.add(trig);
      flightControls['stick' + (side < 0 ? 'L' : 'R')] = stick;
    }
  }

  /* 스로틀 쿼드런트 (3D 레버 · 게이트 눈금) */
  const throttleLevers = [];
  const quadBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.6), trim);
  quadBase.position.set(-0.92, eyeY - 0.9, eyeZ + 1.1);
  g.add(quadBase);
  const gatePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.16), new THREE.MeshBasicMaterial({ map: TX.signTexture('TOGA', '#151a1f', '#cfd8dd'), transparent: true }));
  gatePlate.rotation.x = -Math.PI / 2;
  gatePlate.position.set(-0.92, eyeY - 0.855, eyeZ + 1.06);
  g.add(gatePlate);
  for (let i = 0; i < 2; i++) {
    const lever = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.3, 0.09), light);
    arm.position.y = 0.15;
    lever.add(arm);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.19), mat(i ? '#8fb4d8' : '#d8b45a'));
    knob.position.y = 0.31;
    lever.add(knob);
    const indent = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.02, 0.05), new THREE.MeshBasicMaterial({ color: '#0f1418' }));
    indent.position.set(0, 0.36, 0);
    lever.add(indent);
    lever.position.set(-0.98 + i * 0.14, eyeY - 0.86, eyeZ + 1.1);
    lever.rotation.x = -0.9;
    g.add(lever);
    throttleLevers.push(lever);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.45), new THREE.MeshBasicMaterial({ color: '#12171c' }));
    slot.position.set(-0.98 + i * 0.14, eyeY - 0.79, eyeZ + 1.1);
    g.add(slot);
  }
  // 플랩 / 스피드브레이크 / 기어 레버
  const flapLever = new THREE.Group();
  const flArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.07), mat('#d8b45a'));
  flArm.position.y = 0.1; flapLever.add(flArm);
  const flGate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.24), trim);
  flGate.position.y = 0.02; flapLever.add(flGate);
  flapLever.position.set(-1.18, eyeY - 0.88, eyeZ + 1.24);
  flapLever.rotation.x = -0.3;
  g.add(flapLever);
  const gearLever = new THREE.Group();
  const glArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.07), mat('#b9c0c4'));
  glArm.position.y = 0.1; gearLever.add(glArm);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.022, 6, 10), trim);
  wheel.position.y = 0.21; gearLever.add(wheel);
  gearLever.position.set(1.18, eyeY - 0.88, eyeZ + 1.24);
  gearLever.rotation.x = 0.2;
  g.add(gearLever);
  const spoilerLever = new THREE.Group();
  const spArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.07), mat('#c47b4a'));
  spArm.position.y = 0.08; spoilerLever.add(spArm);
  spoilerLever.position.set(-0.62, eyeY - 0.88, eyeZ + 1.3);
  spoilerLever.rotation.x = 0.1;
  g.add(spoilerLever);

  /* 조종석 창틀 (기체별 형태) */
  const glassMat = new THREE.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false });
  if (v.window === 'boeing') {
    // 보잉: 가운데 기둥 하나 + 양쪽 사이드 포스트 (전방 시야 확보)
    const centerPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.86, 0.16), frameMat);
    centerPost.position.set(0, eyeY + 0.25, z0);
    g.add(centerPost);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.92, 0.18), frameMat);
      post.position.set(side * 1.34, eyeY + 0.28, z0);
      post.rotation.z = side * 0.06;
      g.add(post);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 0.24), frameMat);
    topBar.position.set(0, eyeY + 0.66, z0);
    g.add(topBar);
    if (v.eyebrow) {
      for (const x of [-0.62, 0.62]) {
        const eye = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.13), new THREE.MeshBasicMaterial({ color: '#243a4a', transparent: true, opacity: 0.85 }));
        eye.position.set(x, eyeY + 0.78, z0 + 0.06);
        g.add(eye);
      }
      const brow = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.16), frameMat);
      brow.position.set(0, eyeY + 0.87, z0);
      g.add(brow);
    }
  } else if (v.window === 'dreamliner') {
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 0.2), frameMat);
    topBar.position.set(0, eyeY + 0.72, z0);
    g.add(topBar);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.14), frameMat);
      post.position.set(side * 1.2, eyeY + 0.26, z0);
      post.rotation.z = side * 0.12;
      g.add(post);
    }
    const tint = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.1), new THREE.MeshBasicMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false }));
    tint.position.set(0, eyeY + 0.2, z0 + 0.005);
    g.add(tint);
  } else {
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.13, 0.22), frameMat);
    topBar.position.set(0, eyeY + 0.62, z0);
    g.add(topBar);
    const centerPost = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.8, 0.14), frameMat);
    centerPost.position.set(0, eyeY + 0.24, z0);
    g.add(centerPost);
  }
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(v.window === 'dreamliner' ? 3.0 : 2.6, v.window === 'boeing' ? 0.98 : 0.9), glassMat);
  frontGlass.position.set(0, eyeY + 0.24, z0 + 0.01);
  g.add(frontGlass);

  /* 측면 창 + 벽 */
  for (const side of [-1, 1]) {
    const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 2.2), frameMat);
    sideBar.position.set(side * 1.42, eyeY + 0.62, eyeZ + 0.8);
    g.add(sideBar);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 0.16), frameMat);
    lower.position.set(side * 1.35, eyeY - 0.34, eyeZ + 1.4);
    g.add(lower);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.85, 0.18), frameMat);
    pillar.position.set(side * 1.4, eyeY + 0.22, z0);
    g.add(pillar);
    const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 1.8), mat('#2b323a'));
    lowerWall.position.set(side * 2.0, eyeY - 0.62, eyeZ + 0.2);
    g.add(lowerWall);
    const upperWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 1.8), mat('#232930'));
    upperWall.position.set(side * 2.0, eyeY + 0.8, eyeZ + 0.2);
    g.add(upperWall);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), glassMat);
    glass.position.set(side * 1.48, eyeY + 0.2, eyeZ + 0.9);
    glass.rotation.y = -side * Math.PI / 2;
    g.add(glass);
    // 창틀 액센트 (787 파란 글로우)
    if (v.window === 'dreamliner') {
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 1.5), new THREE.MeshBasicMaterial({ color: v.accent }));
      glow.position.set(side * 1.43, eyeY + 0.58, eyeZ + 0.9);
      g.add(glow);
    }
  }

  /* 오버헤드 패널 */
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 2.4), mat('#1c2228'));
  roof.position.set(0, eyeY + 0.82, eyeZ + 0.5);
  g.add(roof);
  const ohp = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 1.5), panelMat);
  ohp.position.set(0, eyeY + 0.74, eyeZ + 0.22);
  ohp.rotation.x = 0.12;
  g.add(ohp);
  for (let r = 0; r < v.rows; r++) {
    for (let i = 0; i < 10; i++) {
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.07), new THREE.MeshBasicMaterial({ color: (i + r) % 4 === 0 ? '#e0b23c' : (i + r) % 5 === 0 ? '#5ee08a' : '#51606c' }));
      btn.position.set(-0.72 + i * 0.16, eyeY + 0.79, eyeZ + (r - 1) * 0.3);
      g.add(btn);
    }
  }
  // 오버헤드 조명
  const cabinLight = new THREE.PointLight(0xffe9c8, 0.8, 10, 1.5);
  cabinLight.position.set(0, eyeY + 0.5, eyeZ + 1.1);
  g.add(cabinLight);
  const panelGlow = new THREE.PointLight(v.window === 'dreamliner' ? 0x7fd8ff : 0x9ec8ff, 0.4, 5.5, 2);
  panelGlow.position.set(0, eyeY - 0.4, eyeZ + 1.25);
  g.add(panelGlow);

  /* 센터 페데스탈: FMS · 라디오 */
  for (let i = 0; i < 2; i++) {
    const fms = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.18), new THREE.MeshBasicMaterial({ color: '#0d2430' }));
    fms.rotation.x = -Math.PI / 2;
    fms.position.set(-0.24 + i * 0.48, eyeY - 0.735, eyeZ + 0.42);
    g.add(fms);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.012), new THREE.MeshBasicMaterial({ color: '#7fd8e8' }));
    line.rotation.x = -Math.PI / 2;
    line.position.set(-0.24 + i * 0.48, eyeY - 0.73, eyeZ + 0.38);
    g.add(line);
  }
  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.28), trim);
  radio.position.set(0, eyeY - 0.73, eyeZ + 0.08);
  g.add(radio);

  /* 787 HUD 컴바이너 유리 */
  if (v.hud || c.hud) {
    const combiner = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.42), new THREE.MeshBasicMaterial({ map: TX.hudGlassTexture(), transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }));
    combiner.position.set(0.56, eyeY + 0.22, z0 - 0.36);
    combiner.rotation.x = -0.12;
    g.add(combiner);
    const proj = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.22), trim);
    proj.position.set(0.56, eyeY - 0.14, z0 - 0.52);
    g.add(proj);
    const hGlow = new THREE.PointLight(0x7dff9a, 0.25, 2.2, 2);
    hGlow.position.set(0.56, eyeY + 0.18, z0 - 0.3);
    g.add(hGlow);
  }

  /* 바닥 · 좌석 */
  const floor = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.1, 3.4), mat('#1a1f24'));
  floor.position.set(0, eyeY - 1.28, eyeZ + 0.4);
  g.add(floor);
  for (const side of [-1, 1]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.0, 0.18), mat(side < 0 ? '#3b4a58' : '#41505e'));
    seat.position.set(side * 0.55, eyeY - 0.55, eyeZ - 0.75);
    seat.rotation.x = 0.12;
    g.add(seat);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.1), mat('#2b3540'));
    head.position.set(side * 0.55, eyeY - 0.08, eyeZ - 0.8);
    g.add(head);
  }

  return { group: g, screens, throttleLevers, flightControls, flapLever, gearLever, spoilerLever, eyeY, eyeZ, variant: v };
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
  // 역추진 버킷/슬리브 (외부 시점에서 착륙 후 펼쳐집니다)
  const revTarget = state.reverse ? 1 : 0;
  aircraft._rev = (aircraft._rev ?? 0) + (revTarget - (aircraft._rev ?? 0)) * Math.min(1, dt * 7);
  const rev = aircraft._rev;
  for (const eg of p.engines) {
    const r = eg.userData?.reverser;
    if (!r) continue;
    r.buckets.forEach((h, i) => { h.rotation.z = (i ? -1 : 1) * rev * 1.15; });
    r.sleeve.position.z = r.sleeveZ - rev * 0.7;
  }
  const flap = (state.flaps ?? 0) / 3;
  if (p.flapL) { p.flapL.rotation.x = flap * 0.78; p.flapL.position.z = -0.8 - (p.flapBaseChord || 0); }
  if (p.flapR) p.flapR.rotation.x = flap * 0.78;
  // 플랩 트랙 페어링 (플랩이 내려간 만큼 뒤로 보이는 판)
  if (p.flapL) p.flapL.children[0].scale.z = 1 + flap * 0.12;
  if (p.flapR) p.flapR.children[0].scale.z = 1 + flap * 0.12;
  if (p.spoilerL) p.spoilerL.rotation.x = (state.spoiler ?? 0) * -1.05;
  if (p.spoilerR) p.spoilerR.rotation.x = (state.spoiler ?? 0) * -1.05;
  const bank = controls?.bank || 0;
  if (p.aileronL) p.aileronL.rotation.x = bank * 0.5;
  if (p.aileronR) p.aileronR.rotation.x = -bank * 0.5;
  const pitch = controls?.pitch || 0;
  if (p.elevatorL) p.elevatorL.rotation.x = -pitch * 0.45;
  if (p.elevatorR) p.elevatorR.rotation.x = -pitch * 0.45;
  if (p.rudder) p.rudder.rotation.y = (controls?.rudder || 0) * 0.5;
  // 조종실
  for (const h of (p.hull || [])) h.visible = !state.cockpitVisible;
  const c = aircraft.cockpit;
  if (c) {
    c.group.visible = !!state.cockpitVisible;
    const thr = state.thr ?? 0;
    c.throttleLevers.forEach((lever, i) => {
      // 유휴(-0.9 rad) → TOGA(+0.5 rad) 사이를 크게 움직입니다.
      lever.rotation.x = -0.9 + thr * 1.4 + (i ? 0.025 : 0);
      const knob = lever.children[1];
      if (knob) knob.scale.setScalar(1 + Math.max(0, thr - 0.85) * 1.6);
    });
    if (c.flapLever) c.flapLever.rotation.x = -0.3 - flap * 0.5;
    if (c.gearLever) {
      c.gearLever.rotation.x = 0.2 - gear * 0.45;
      const wheel = c.gearLever.children[1];
      if (wheel) wheel.rotation.z = gear * 2.2;
    }
    if (c.spoilerLever) c.spoilerLever.rotation.x = 0.1 + (state.spoiler ?? 0) * 0.55;
    if (c.flightControls?.yoke) { c.flightControls.yoke.rotation.x = -1.12 + pitch * 0.24; c.flightControls.yoke.rotation.z = bank * 0.5; }
    if (c.flightControls?.stickL) { c.flightControls.stickL.rotation.x = 0.15 + pitch * 0.3; c.flightControls.stickL.rotation.z = bank * 0.4; }
    if (c.flightControls?.stickR) { c.flightControls.stickR.rotation.x = 0.15 + pitch * 0.3; c.flightControls.stickR.rotation.z = bank * 0.4; }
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

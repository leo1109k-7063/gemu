// 🔥 총기 발사·장전 모션 + 이펙트 풀(섬광/연기/탄피/트레이서/폭발/스파크/전기아크/폭죽/유혈/혈흔·탄흔 데칼) + Web Audio 절차적 합성
// createWeaponEffects(scene) · WeaponSfx · createWeaponSystem({ scene, camera, mount, effects, sfx, onFire, ... })
import * as T from '../landing/vendor/three.module.min.js';
import { WEAPON_BY_ID, FIRE_MODE_LABEL, RELOAD_MODE_LABEL } from './weapons-catalog.js?v=20261228human4fix3';
import { buildWeapon, disposeWeapon, defaultHoldPose } from './weapons.js?v=20261228human4fix3';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeIn = (t) => Math.pow(clamp(t, 0, 1), 3);

/* =====================================================================
   이펙트 텍스처 (캔버스 절차 생성)
   ===================================================================== */
function fxTex(key, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
}
function makeFxTextures() {
  const soft = fxTex('soft', 64, 64, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  const smoke = fxTex('smoke', 128, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    let s = 91; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 14; i++) {
      const bx = w / 2 + (rnd() - 0.5) * w * 0.38, by = h / 2 + (rnd() - 0.5) * h * 0.38, r = w * (0.16 + rnd() * 0.2);
      const g = x.createRadialGradient(bx, by, 0, bx, by, r);
      g.addColorStop(0, 'rgba(210,214,220,0.42)'); g.addColorStop(1, 'rgba(210,214,220,0)');
      x.fillStyle = g; x.beginPath(); x.arc(bx, by, r, 0, TAU); x.fill();
    }
  });
  const star = fxTex('star', 128, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.translate(w / 2, h / 2);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    g.addColorStop(0, 'rgba(255,250,230,1)'); g.addColorStop(0.22, 'rgba(255,220,140,0.92)'); g.addColorStop(0.55, 'rgba(255,150,50,0.42)'); g.addColorStop(1, 'rgba(255,110,20,0)');
    x.fillStyle = g;
    for (let i = 0; i < 7; i++) {
      x.save(); x.rotate((i / 7) * TAU + 0.3);
      x.beginPath(); x.moveTo(0, -w * 0.5); x.lineTo(w * 0.07, 0); x.lineTo(0, w * 0.14); x.lineTo(-w * 0.07, 0); x.closePath(); x.fill();
      x.restore();
    }
    x.beginPath(); x.arc(0, 0, w * 0.22, 0, TAU); x.fill();
  });
  const fire = fxTex('fire', 128, 128, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.3, 'rgba(255,190,80,0.95)'); g.addColorStop(0.62, 'rgba(255,95,25,0.62)'); g.addColorStop(1, 'rgba(90,20,5,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  const ring = fxTex('ring', 128, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,220,170,0.95)'; x.lineWidth = 8;
    x.beginPath(); x.arc(w / 2, h / 2, w / 2 - 8, 0, TAU); x.stroke();
  });
  const bloodDot = fxTex('bloodDot', 64, 64, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(190,14,14,1)'); g.addColorStop(0.55, 'rgba(140,8,8,0.92)'); g.addColorStop(1, 'rgba(90,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  const bloodDecal = fxTex('bloodDecal', 128, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    let s = 407; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 26; i++) {
      const a = rnd() * TAU, r = Math.pow(rnd(), 1.7) * w * 0.42;
      const bx = w / 2 + Math.cos(a) * r, by = h / 2 + Math.sin(a) * r, rr = w * (0.05 + rnd() * 0.16) * (1 - r / (w * 0.55));
      const g = x.createRadialGradient(bx, by, 0, bx, by, Math.max(1, rr));
      g.addColorStop(0, `rgba(${120 + (rnd() * 50 | 0)},8,8,${0.72 + rnd() * 0.2})`); g.addColorStop(1, 'rgba(80,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(bx, by, Math.max(1, rr), 0, TAU); x.fill();
    }
    for (let i = 0; i < 10; i++) { // 튄 방울
      const a = rnd() * TAU, r = w * (0.36 + rnd() * 0.12);
      x.fillStyle = 'rgba(130,6,6,0.8)'; x.beginPath(); x.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 1.5 + rnd() * 3.5, 0, TAU); x.fill();
    }
  });
  const hole = fxTex('hole', 64, 64, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    const g = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(6,6,8,0.98)'); g.addColorStop(0.42, 'rgba(18,18,22,0.9)'); g.addColorStop(0.62, 'rgba(120,115,105,0.5)'); g.addColorStop(1, 'rgba(60,58,54,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(20,20,22,0.75)'; x.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; x.beginPath(); x.moveTo(w / 2, h / 2); x.lineTo(w / 2 + Math.cos(a) * w * 0.4, h / 2 + Math.sin(a) * h * 0.4); x.stroke(); }
  });
  const spark = fxTex('spark', 32, 32, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,230,160,0.9)'); g.addColorStop(1, 'rgba(255,150,40,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  return { soft, smoke, star, fire, ring, bloodDot, bloodDecal, hole, spark };
}

/* =====================================================================
   이펙트 시스템 (풀 기반 · 개수 제한으로 프레임 드롭 방지)
   ===================================================================== */
export function createWeaponEffects(scene, opts = {}) {
  const lowFx = !!opts.low;
  const group = new T.Group(); group.name = 'weapon-fx'; scene.add(group);
  const tex = makeFxTextures();
  const tmpV = new T.Vector3(), tmpQ = new T.Quaternion(), UP = new T.Vector3(0, 1, 0);

  /* ---------- 총구 섬광 (무기별로 부착) ---------- */
  function createMuzzleFlash(parent, pos, color = 0xffc47a) {
    const g = new T.Group(); g.position.copy(pos); g.userData.fx = true; parent.add(g);
    const mat = new T.MeshBasicMaterial({ map: tex.star, color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: T.DoubleSide });
    const plane = new T.PlaneGeometry(0.3, 0.3);
    const a = new T.Mesh(plane, mat), b = new T.Mesh(plane, mat);
    b.rotation.y = Math.PI / 2; a.rotation.z = Math.PI / 4; b.rotation.z = Math.PI / 4;
    g.add(a, b);
    const core = new T.Sprite(new T.SpriteMaterial({ map: tex.fire, color: 0xffe0a8, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    core.scale.set(0.3, 0.3, 1);
    g.add(core);
    const light = new T.PointLight(color, 0, 14, 2); g.add(light);
    let t = 0, dur = 0.07, peak = 1;
    g.visible = false;
    return {
      group: g,
      flash(scale = 1, life = 0.07, col = null) {
        t = life; dur = life; peak = scale; g.visible = true;
        if (col !== null) { mat.color.setHex(col); core.material.color.setHex(col); light.color.setHex(col); }
        g.rotation.z = Math.random() * TAU;
        core.material.rotation = Math.random() * TAU;
      },
      update(dt) {
        if (!g.visible) return;
        t -= dt;
        if (t <= 0) { g.visible = false; light.intensity = 0; mat.opacity = 0; core.material.opacity = 0; return; }
        const k = t / dur;
        mat.opacity = k; core.material.opacity = k * 0.95;
        const s = peak * (0.55 + (1 - k) * 0.75);
        g.scale.setScalar(s);
        light.intensity = k * 2.6 * Math.min(2.2, peak);
      },
    };
  }

  /* ---------- 스파크 (Points 풀) ---------- */
  const sparkMax = lowFx ? 90 : 200;
  const sparkGeo = new T.BufferGeometry();
  const sparkPos = new Float32Array(sparkMax * 3), sparkCol = new Float32Array(sparkMax * 3);
  sparkGeo.setAttribute('position', new T.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new T.BufferAttribute(sparkCol, 3));
  for (let i = 0; i < sparkMax; i++) sparkPos[i * 3 + 1] = -9999;
  const sparkMat = new T.PointsMaterial({ size: 0.055, map: tex.spark, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, sizeAttenuation: true });
  const sparkPts = new T.Points(sparkGeo, sparkMat); sparkPts.frustumCulled = false; group.add(sparkPts);
  const sparks = []; let sparkIdx = 0;
  for (let i = 0; i < sparkMax; i++) sparks.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, r: 1, g: 0.8, b: 0.4, grav: 9, size: 1 });

  function spawnSpark(x, y, z, vx, vy, vz, life, col = [1, 0.8, 0.4], grav = 9) {
    const s = sparks[sparkIdx]; sparkIdx = (sparkIdx + 1) % sparkMax;
    s.on = true; s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy; s.vz = vz; s.life = life; s.max = life; s.r = col[0]; s.g = col[1]; s.b = col[2]; s.grav = grav;
  }

  /* ---------- 유혈 파티클 (Points 풀) ---------- */
  const bloodMax = lowFx ? 110 : 240;
  const bloodGeo = new T.BufferGeometry();
  const bloodPos = new Float32Array(bloodMax * 3), bloodCol = new Float32Array(bloodMax * 3);
  bloodGeo.setAttribute('position', new T.BufferAttribute(bloodPos, 3));
  bloodGeo.setAttribute('color', new T.BufferAttribute(bloodCol, 3));
  for (let i = 0; i < bloodMax; i++) bloodPos[i * 3 + 1] = -9999;
  const bloodMat = new T.PointsMaterial({ size: 0.085, map: tex.bloodDot, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, alphaTest: 0.02 });
  const bloodPts = new T.Points(bloodGeo, bloodMat); bloodPts.frustumCulled = false; group.add(bloodPts);
  const bloods = []; let bloodIdx = 0;
  for (let i = 0; i < bloodMax; i++) bloods.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, r: 0.7, g: 0.04, b: 0.04 });

  function spawnBloodParticle(x, y, z, vx, vy, vz, life) {
    const p = bloods[bloodIdx]; bloodIdx = (bloodIdx + 1) % bloodMax;
    p.on = true; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.max = life;
    const k = 0.65 + Math.random() * 0.5; p.r = 0.72 * k; p.g = 0.03 * k; p.b = 0.03 * k;
  }

  /* ---------- 연기 (Sprite 풀) ---------- */
  const smokeMax = lowFx ? 12 : 26;
  const smokes = [];
  for (let i = 0; i < smokeMax; i++) {
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex.smoke, transparent: true, depthWrite: false, opacity: 0, color: 0xbfc4cc }));
    sp.visible = false; group.add(sp);
    smokes.push({ sp, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s0: 0.2, s1: 0.8, op: 0.5, rot: 0 });
  }
  function spawnSmoke(x, y, z, vx, vy, vz, life, s0 = 0.18, s1 = 0.9, op = 0.45, color = 0xbfc4cc) {
    const p = smokes.find((q) => !q.on) || smokes[0];
    p.on = true; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.max = life; p.s0 = s0; p.s1 = s1; p.op = op; p.rot = Math.random() * TAU;
    p.sp.material.color.setHex(color); p.sp.visible = true;
  }

  /* ---------- 혈무(피 안개) · 폭발 연기 Sprite ---------- */
  const mistMax = 10;
  const mists = [];
  for (let i = 0; i < mistMax; i++) {
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex.bloodDot, transparent: true, depthWrite: false, opacity: 0, color: 0xa00c0c }));
    sp.visible = false; group.add(sp);
    mists.push({ sp, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s0: 0.2, s1: 0.8, op: 0.8 });
  }
  function spawnMist(x, y, z, vx, vy, vz, life, s0, s1, op, color = 0xa00c0c, map = null) {
    const p = mists.find((q) => !q.on) || mists[0];
    p.on = true; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.max = life; p.s0 = s0; p.s1 = s1; p.op = op;
    p.sp.material.map = map || tex.bloodDot; p.sp.material.color.setHex(color); p.sp.material.needsUpdate = true; p.sp.visible = true;
  }

  /* ---------- 탄피 (Mesh 풀) ---------- */
  const casingMax = 20;
  const casingGeoBrass = new T.CylinderGeometry(0.005, 0.005, 0.022, 8);
  const casingGeoShell = new T.CylinderGeometry(0.0095, 0.0095, 0.055, 10);
  const casingMatBrass = new T.MeshStandardMaterial({ color: 0xc79a3a, roughness: 0.3, metalness: 0.92 });
  const casingMatShellR = new T.MeshStandardMaterial({ color: 0xb5301e, roughness: 0.5, metalness: 0.15 });
  const casingMatShellDk = new T.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.55, metalness: 0.3 });
  const casings = [];
  for (let i = 0; i < casingMax; i++) {
    const m = new T.Mesh(casingGeoBrass, casingMatBrass); m.visible = false; group.add(m);
    casings.push({ m, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0, life: 0, groundY: 0, bounced: false });
  }
  function spawnCasing(x, y, z, vx, vy, vz, groundY, kind = 'brass') {
    const c = casings.find((q) => !q.on) || casings[0];
    c.on = true; c.x = x; c.y = y; c.z = z; c.vx = vx; c.vy = vy; c.vz = vz; c.life = 1.8; c.groundY = groundY; c.bounced = false;
    c.ax = (Math.random() - 0.5) * 22; c.ay = (Math.random() - 0.5) * 22; c.az = (Math.random() - 0.5) * 22;
    c.m.geometry = kind === 'shell' ? casingGeoShell : casingGeoBrass;
    c.m.material = kind === 'shell' ? (Math.random() < 0.5 ? casingMatShellR : casingMatShellDk) : casingMatBrass;
    c.m.visible = true; c.m.position.set(x, y, z);
  }

  /* ---------- 트레이서 · 빔 (실린더 풀) ---------- */
  const tracerMax = 20;
  const tracerGeo = new T.CylinderGeometry(1, 1, 1, 6, 1, true);
  const tracers = [];
  for (let i = 0; i < tracerMax; i++) {
    const mat = new T.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide });
    const m = new T.Mesh(tracerGeo, mat); m.visible = false; m.frustumCulled = false; group.add(m);
    tracers.push({ m, on: false, life: 0, max: 1, op: 1 });
  }
  function spawnTracer(from, to, o = {}) {
    const { color = 0xffd27a, width = 0.012, life = 0.08, opacity = 0.9 } = o;
    const p = tracers.find((q) => !q.on) || tracers[0];
    tmpV.subVectors(to, from); const len = tmpV.length();
    if (len < 0.05) return;
    p.m.position.copy(from).addScaledVector(tmpV, 0.5);
    tmpQ.setFromUnitVectors(UP, tmpV.clone().normalize()); p.m.quaternion.copy(tmpQ);
    p.m.scale.set(width, len, width);
    p.m.material.color.setHex(color); p.m.material.opacity = opacity; p.op = opacity;
    p.on = true; p.life = life; p.max = life; p.m.visible = true;
  }

  /* ---------- 전기 아크 (Line 풀) ---------- */
  const arcMax = 8;
  const arcs = [];
  for (let i = 0; i < arcMax; i++) {
    const N = 14;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3));
    const mat = new T.LineBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    const line = new T.Line(geo, mat); line.visible = false; line.frustumCulled = false; group.add(line);
    arcs.push({ line, geo, mat, on: false, life: 0, max: 1 });
  }
  function spawnArc(from, to, o = {}) {
    const { color = 0x8fe6ff, life = 0.14, jitter = 0.16, opacity = 1 } = o;
    const p = arcs.find((q) => !q.on) || arcs[0];
    const N = 14, arr = p.geo.attributes.position.array;
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), k = (i === 0 || i === N - 1) ? 0 : 1;
      arr[i * 3] = from.x + dx * t + (Math.random() - 0.5) * jitter * k * Math.min(1, len * 0.3);
      arr[i * 3 + 1] = from.y + dy * t + (Math.random() - 0.5) * jitter * k * Math.min(1, len * 0.3);
      arr[i * 3 + 2] = from.z + dz * t + (Math.random() - 0.5) * jitter * k * Math.min(1, len * 0.3);
    }
    p.geo.attributes.position.needsUpdate = true;
    p.mat.color.setHex(color); p.mat.opacity = opacity; p.on = true; p.life = life; p.max = life; p.line.visible = true;
  }

  /* ---------- 폭발 (그룹 풀) ---------- */
  const expMax = 3;
  const explosions = [];
  for (let i = 0; i < expMax; i++) {
    const g = new T.Group(); g.visible = false; group.add(g);
    const fire = new T.Sprite(new T.SpriteMaterial({ map: tex.fire, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, color: 0xffb060 }));
    const smoke = new T.Sprite(new T.SpriteMaterial({ map: tex.smoke, transparent: true, opacity: 0, depthWrite: false, color: 0x4a4640 }));
    const ring = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: tex.ring, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    const light = new T.PointLight(0xff9a4a, 0, 40, 2);
    g.add(fire, smoke, ring, light);
    explosions.push({ g, fire, smoke, ring, light, on: false, t: 0, dur: 0.85, radius: 6 });
  }
  function spawnExplosion(pos, radius = 6) {
    const e = explosions.find((q) => !q.on) || explosions[0];
    e.on = true; e.t = 0; e.dur = 0.85; e.radius = radius; e.g.visible = true;
    e.g.position.copy(pos);
    e.ring.position.set(0, 0.08 - pos.y * 0 + 0.02, 0);
    e.fire.material.rotation = Math.random() * TAU;
    e.smoke.material.rotation = Math.random() * TAU;
  }

  /* ---------- 혈흔 · 탄흔 데칼 (Plane 풀, 개수 제한 + 페이드) ---------- */
  const decalMax = lowFx ? 24 : 44;
  const decals = [];
  const decalGeo = new T.PlaneGeometry(1, 1);
  for (let i = 0; i < decalMax; i++) {
    const mat = new T.MeshBasicMaterial({ map: tex.bloodDecal, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const m = new T.Mesh(decalGeo, mat); m.rotation.x = -Math.PI / 2; m.visible = false; group.add(m);
    decals.push({ m, on: false, life: 0, max: 20, op: 0.9 });
  }
  let decalCursor = 0;
  function spawnBloodDecal(x, y, z, scale = 1.0, groundY = null) {
    const d = decals[decalCursor]; decalCursor = (decalCursor + 1) % decalMax;
    d.on = true; d.life = 20; d.max = 20; d.op = 0.86;
    d.m.position.set(x, (groundY !== null ? groundY : y) + 0.02, z);
    d.m.rotation.z = Math.random() * TAU;
    d.m.scale.setScalar(scale * (0.75 + Math.random() * 0.6));
    d.m.material.opacity = d.op; d.m.visible = true;
  }
  const holeMax = lowFx ? 24 : 48;
  const holes = [];
  for (let i = 0; i < holeMax; i++) {
    const mat = new T.MeshBasicMaterial({ map: tex.hole, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const m = new T.Mesh(decalGeo, mat); m.visible = false; group.add(m);
    holes.push({ m, on: false, life: 0, max: 16, op: 0.95 });
  }
  let holeCursor = 0;
  function spawnBulletHole(pos, normal, size = 0.09) {
    const h = holes[holeCursor]; holeCursor = (holeCursor + 1) % holeMax;
    h.on = true; h.life = 16; h.max = 16; h.op = 0.95;
    h.m.position.copy(pos).addScaledVector(normal, 0.012);
    tmpQ.setFromUnitVectors(new T.Vector3(0, 0, 1), normal); h.m.quaternion.copy(tmpQ);
    h.m.rotateZ(Math.random() * TAU);
    h.m.scale.setScalar(size * (0.8 + Math.random() * 0.5));
    h.m.material.opacity = h.op; h.m.visible = true;
  }

  /* ---------- 고수준 이펙트 헬퍼 ---------- */
  function spawnDust(pos, normal, scale = 1) {
    for (let i = 0; i < 4; i++) {
      spawnSmoke(pos.x + (Math.random() - 0.5) * 0.15, pos.y + 0.05, pos.z + (Math.random() - 0.5) * 0.15,
        normal.x * 0.6 + (Math.random() - 0.5) * 0.7, 0.5 + Math.random() * 0.7, normal.z * 0.6 + (Math.random() - 0.5) * 0.7,
        0.55 + Math.random() * 0.35, 0.12 * scale, 0.55 * scale, 0.4, 0xb8b2a4);
    }
    for (let i = 0; i < 3; i++) spawnSpark(pos.x, pos.y + 0.03, pos.z, (Math.random() - 0.5) * 2.2, 1 + Math.random() * 2.2, (Math.random() - 0.5) * 2.2, 0.22, [0.7, 0.62, 0.5], 9);
  }
  function spawnSparks(pos, normal, n = 10, color = [1, 0.82, 0.42]) {
    for (let i = 0; i < n; i++) {
      const sp = 2 + Math.random() * 5;
      spawnSpark(pos.x, pos.y, pos.z, normal.x * sp * 0.6 + (Math.random() - 0.5) * sp, normal.y * sp * 0.5 + Math.random() * sp * 0.8, normal.z * sp * 0.6 + (Math.random() - 0.5) * sp, 0.18 + Math.random() * 0.3, color, 10);
    }
    spawnSmoke(pos.x, pos.y, pos.z, normal.x * 0.4, 0.4, normal.z * 0.4, 0.4, 0.08, 0.35, 0.3, 0x9a9a9a);
  }
  function spawnBlood(pos, dir, amount = 10, scale = 1) {
    // 분무 혈흔 파티클
    for (let i = 0; i < amount; i++) {
      const sp = 1.2 + Math.random() * 3.2;
      const rx = (Math.random() - 0.5), ry = (Math.random() - 0.3), rz = (Math.random() - 0.5);
      spawnBloodParticle(pos.x, pos.y, pos.z,
        (dir.x * 0.9 + rx) * sp, (dir.y * 0.4 + 0.5 + ry * 0.6) * sp * 0.8, (dir.z * 0.9 + rz) * sp,
        0.45 + Math.random() * 0.45);
    }
    spawnMist(pos.x, pos.y, pos.z, dir.x * 0.9, 0.35, dir.z * 0.9, 0.32, 0.16 * scale, 0.7 * scale, 0.82, 0xa50c0c);
  }
  function spawnFireworkBurst(pos, radius = 4.5) {
    const cols = [[1, 0.3, 0.35], [1, 0.75, 0.25], [0.35, 0.85, 1], [0.55, 1, 0.5], [0.95, 0.45, 1], [1, 1, 0.8]];
    for (let i = 0; i < 80; i++) {
      const c = cols[i % cols.length];
      const a = Math.random() * TAU, e = (Math.random() - 0.25) * 1.8, sp = 2.5 + Math.random() * radius * 1.4;
      spawnSpark(pos.x, pos.y, pos.z, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 1.6, Math.sin(a) * Math.cos(e) * sp, 0.7 + Math.random() * 0.7, c, 3.2);
    }
    spawnMist(pos.x, pos.y, pos.z, 0, 0.3, 0, 0.5, 0.6, radius * 1.2, 0.5, 0xffd28a, tex.fire);
  }

  function update(dt) {
    // 스파크
    let dirty = false;
    for (let i = 0; i < sparkMax; i++) {
      const s = sparks[i];
      if (!s.on) continue;
      s.life -= dt; dirty = true;
      if (s.life <= 0) { s.on = false; sparkPos[i * 3 + 1] = -9999; sparkCol[i * 3] = sparkCol[i * 3 + 1] = sparkCol[i * 3 + 2] = 0; continue; }
      s.vy -= s.grav * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const k = clamp(s.life / s.max, 0, 1);
      sparkPos[i * 3] = s.x; sparkPos[i * 3 + 1] = s.y; sparkPos[i * 3 + 2] = s.z;
      sparkCol[i * 3] = s.r * k; sparkCol[i * 3 + 1] = s.g * k; sparkCol[i * 3 + 2] = s.b * k;
    }
    if (dirty) { sparkGeo.attributes.position.needsUpdate = true; sparkGeo.attributes.color.needsUpdate = true; }
    // 유혈
    dirty = false;
    for (let i = 0; i < bloodMax; i++) {
      const s = bloods[i];
      if (!s.on) continue;
      s.life -= dt; dirty = true;
      if (s.life <= 0) { s.on = false; bloodPos[i * 3 + 1] = -9999; continue; }
      s.vy -= 9.8 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const k = clamp(s.life / s.max, 0, 1);
      bloodPos[i * 3] = s.x; bloodPos[i * 3 + 1] = s.y; bloodPos[i * 3 + 2] = s.z;
      bloodCol[i * 3] = s.r * k; bloodCol[i * 3 + 1] = s.g * k; bloodCol[i * 3 + 2] = s.b * k;
    }
    if (dirty) { bloodGeo.attributes.position.needsUpdate = true; bloodGeo.attributes.color.needsUpdate = true; }
    // 연기
    for (const s of smokes) {
      if (!s.on) continue;
      s.life -= dt;
      if (s.life <= 0) { s.on = false; s.sp.visible = false; continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.vy += 0.25 * dt; s.vx *= (1 - dt * 1.5); s.vz *= (1 - dt * 1.5);
      const k = 1 - s.life / s.max;
      s.sp.position.set(s.x, s.y, s.z);
      const sc = lerp(s.s0, s.s1, Math.pow(k, 0.7)); s.sp.scale.set(sc, sc, 1);
      s.sp.material.opacity = s.op * (1 - k) * Math.min(1, k * 8);
      s.sp.material.rotation = s.rot + k * 0.8;
    }
    // 혈무
    for (const p of mists) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; p.sp.visible = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= (1 - dt * 2.5); p.vz *= (1 - dt * 2.5);
      const k = 1 - p.life / p.max;
      p.sp.position.set(p.x, p.y, p.z);
      const sc = lerp(p.s0, p.s1, Math.pow(k, 0.6)); p.sp.scale.set(sc, sc, 1);
      p.sp.material.opacity = p.op * (1 - k);
    }
    // 탄피
    for (const c of casings) {
      if (!c.on) continue;
      c.life -= dt;
      if (c.life <= 0) { c.on = false; c.m.visible = false; continue; }
      c.vy -= 16 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      if (c.y < c.groundY + 0.02) {
        c.y = c.groundY + 0.02;
        if (!c.bounced) { c.vy = Math.abs(c.vy) * 0.32; c.vx *= 0.5; c.vz *= 0.5; c.bounced = true; }
        else { c.vy = 0; c.vx = 0; c.vz = 0; c.ax = c.ay = c.az = 0; }
      }
      c.m.position.set(c.x, c.y, c.z);
      c.m.rotation.x += c.ax * dt; c.m.rotation.y += c.ay * dt; c.m.rotation.z += c.az * dt;
      if (c.life < 0.4) c.m.scale.setScalar(clamp(c.life / 0.4, 0, 1));
      else c.m.scale.setScalar(1);
    }
    // 트레이서
    for (const p of tracers) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; p.m.visible = false; continue; }
      p.m.material.opacity = p.op * clamp(p.life / p.max, 0, 1);
    }
    // 전기 아크
    for (const p of arcs) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; p.line.visible = false; continue; }
      p.mat.opacity = clamp(p.life / p.max, 0, 1);
    }
    // 폭발
    for (const e of explosions) {
      if (!e.on) continue;
      e.t += dt;
      const k = clamp(e.t / e.dur, 0, 1);
      if (k >= 1) { e.on = false; e.g.visible = false; continue; }
      const R = e.radius;
      const fireK = Math.min(1, k / 0.5);
      e.fire.scale.setScalar(R * (0.7 + fireK * 1.3));
      e.fire.material.opacity = (1 - fireK) * 0.95;
      e.smoke.position.set(0, k * R * 0.45, 0);
      e.smoke.scale.setScalar(R * (0.9 + k * 1.5));
      e.smoke.material.opacity = Math.min(1, k * 5) * (1 - k) * 0.72;
      e.ring.scale.setScalar(R * (0.5 + Math.pow(k, 0.6) * 2.4));
      e.ring.material.opacity = (1 - k) * 0.8;
      e.light.intensity = (1 - k) * 14;
    }
    // 데칼 페이드
    for (const d of decals) {
      if (!d.on) continue;
      d.life -= dt;
      if (d.life <= 0) { d.on = false; d.m.visible = false; continue; }
      d.m.material.opacity = d.op * clamp(d.life / 4, 0, 1) * Math.min(1, (d.max - d.life) * 6 + 0.4);
    }
    for (const h of holes) {
      if (!h.on) continue;
      h.life -= dt;
      if (h.life <= 0) { h.on = false; h.m.visible = false; continue; }
      h.m.material.opacity = h.op * clamp(h.life / 3, 0, 1);
    }
  }

  function stats() {
    return {
      sparks: sparks.filter((s) => s.on).length, blood: bloods.filter((s) => s.on).length,
      smokes: smokes.filter((s) => s.on).length, casings: casings.filter((s) => s.on).length,
      tracers: tracers.filter((s) => s.on).length, decals: decals.filter((s) => s.on).length,
      holes: holes.filter((s) => s.on).length, explosions: explosions.filter((s) => s.on).length,
      pools: { sparkMax, bloodMax, smokeMax, casingMax, tracerMax, decalMax, holeMax, expMax },
    };
  }
  function clearDecals() {
    for (const d of decals) { d.on = false; d.m.visible = false; }
    for (const h of holes) { h.on = false; h.m.visible = false; }
  }

  return {
    group, tex, createMuzzleFlash,
    spawnSpark, spawnBloodParticle, spawnSmoke, spawnMist, spawnCasing, spawnTracer, spawnArc, spawnExplosion,
    spawnBloodDecal, spawnBulletHole, spawnDust, spawnSparks, spawnBlood, spawnFireworkBurst,
    update, stats, clearDecals,
  };
}

/* =====================================================================
   Web Audio 절차적 합성 사운드
   ===================================================================== */
export class WeaponSfx {
  constructor() { this.ctx = null; this.master = null; this.muted = false; this.volume = 0.5; this.noiseBuf = null; this.lastShotAt = 0; }
  ensure() {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch { return null; }
  }
  setMuted(v) { this.muted = !!v; if (this.master) this.master.gain.value = this.muted ? 0 : this.volume; return this.muted; }
  setVolume(v) { this.volume = clamp(v, 0, 1); if (this.master && !this.muted) this.master.gain.value = this.volume; }
  _noise(dur) {
    const ctx = this.ctx;
    if (!this.noiseBuf || this.noiseBuf.duration < dur) {
      const len = Math.max(1, Math.ceil(ctx.sampleRate * Math.max(dur, 1.2)));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    return src;
  }
  _tone(f0, f1, dur, gain, type = 'sine', when = 0) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  _burst(type, f0, f1, dur, gain, q = 1, when = 0) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime + when;
    const src = this._noise(dur + 0.05);
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(30, f0), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + Math.min(0.008, dur * 0.15));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.05);
  }
  shot(def) {
    const ctx = this.ensure(); if (!ctx || this.muted) return;
    const cat = def.cat;
    const w = def.recoil;
    if (def.stun) {
      this._burst('highpass', 4200, 2600, 0.22, 0.3, 2); this._burst('bandpass', 2400, 900, 0.2, 0.22, 4);
      this._tone(1600, 420, 0.2, 0.1, 'sawtooth');
      return;
    }
    if (def.beam) { // 레일건
      this._tone(2400, 180, 0.34, 0.26, 'sawtooth'); this._tone(120, 60, 0.5, 0.3, 'sine');
      this._burst('highpass', 5200, 900, 0.3, 0.34, 2); this._burst('lowpass', 1600, 140, 0.45, 0.4, 1);
      return;
    }
    if (def.fireMode === 'rocket') {
      this._burst('bandpass', 260, 1900, 0.55, 0.42, 1.4); this._burst('lowpass', 900, 90, 0.65, 0.42, 1);
      this._tone(130, 45, 0.35, 0.3, 'sine'); return;
    }
    if (def.firework) { this._tone(780, 2300, 0.4, 0.14, 'triangle'); this._burst('bandpass', 1400, 500, 0.3, 0.3, 2); return; }
    switch (cat) {
      case 'pistol':
        this._burst('bandpass', 1700, 900, 0.09 + w * 0.05, 0.42 + w * 0.2, 1.2);
        this._tone(190, 60, 0.09 + w * 0.04, 0.3 + w * 0.15, 'triangle');
        this._burst('highpass', 3600, 1800, 0.05, 0.22, 1);
        break;
      case 'smg':
        this._burst('bandpass', 2000, 1000, 0.075, 0.36, 1.3);
        this._tone(170, 70, 0.065, 0.24, 'triangle');
        break;
      case 'shotgun':
        this._burst('lowpass', 1500, 240, 0.28 + w * 0.12, 0.72 + w * 0.25, 1);
        this._burst('bandpass', 2600, 700, 0.1, 0.4, 1.2);
        this._tone(115, 36, 0.22, 0.5, 'sine');
        break;
      case 'rifle':
        this._burst('bandpass', 2100, 1000, 0.11, 0.5, 1.1);
        this._burst('highpass', 4200, 2000, 0.06, 0.32, 1);
        this._tone(150, 52, 0.12, 0.36, 'triangle');
        break;
      case 'mg':
        this._burst('bandpass', 1500, 650, 0.11, 0.5, 1.1);
        this._tone(120, 42, 0.13, 0.42, 'sine');
        this._burst('highpass', 3600, 1600, 0.05, 0.26, 1);
        break;
      case 'sniper':
        this._burst('highpass', 3800, 1400, 0.09, 0.6, 1);
        this._burst('lowpass', 2200, 180, 0.55, 0.58, 1);
        this._tone(105, 32, 0.45, 0.5, 'sine');
        this._burst('bandpass', 900, 300, 0.5, 0.16, 0.8, 0.08); // 산림 에코
        break;
      case 'heavy':
      default:
        this._burst('lowpass', 1300, 200, 0.25, 0.65, 1);
        this._tone(110, 38, 0.22, 0.46, 'sine');
    }
  }
  reloadPhase(kind, phase) {
    const ctx = this.ensure(); if (!ctx || this.muted) return;
    const click = (f = 2600, d = 0.03, g = 0.24) => { this._burst('highpass', f, f * 0.45, d, g, 1.5); this._tone(420, 160, d, g * 0.5, 'triangle'); };
    const thunk = (g = 0.34) => { this._tone(190, 82, 0.07, g, 'triangle'); this._burst('lowpass', 900, 200, 0.06, g * 0.7, 1); };
    switch (phase) {
      case 'magOut': click(2800, 0.04); break;
      case 'magIn': thunk(); break;
      case 'rack': click(3200, 0.035); click(2400, 0.04); break;
      case 'shell': this._tone(600, 250, 0.05, 0.16, 'triangle'); this._burst('bandpass', 1900, 900, 0.04, 0.16, 2); break;
      case 'open': thunk(0.26); this._burst('bandpass', 1300, 700, 0.09, 0.24, 2); break;
      case 'close': thunk(0.4); click(2200, 0.03, 0.2); break;
      case 'swing': this._burst('bandpass', 1600, 900, 0.08, 0.2, 2); break;
      case 'ratchet': for (let i = 0; i < 4; i++) click(3000 + i * 80, 0.02, 0.14); break;
      case 'rocketOut': this._burst('bandpass', 700, 400, 0.14, 0.16, 1.5); click(2200, 0.04, 0.18); break;
      case 'rocketIn': this._burst('lowpass', 500, 900, 0.22, 0.24, 1); thunk(0.3); break;
      case 'ram': this._burst('bandpass', 900, 500, 0.3, 0.2, 1.4); break;
      case 'cellOut': click(2200, 0.04, 0.2); this._tone(900, 500, 0.09, 0.12, 'square'); break;
      case 'cellIn': click(2600, 0.04, 0.22); this._tone(700, 1500, 0.14, 0.14, 'square'); break;
      case 'charge': this._tone(400, 1400, 0.22, 0.14, 'sine'); break;
      case 'empty': click(2000, 0.03, 0.22); break;
      case 'equip': click(2400, 0.05, 0.16); thunk(0.16); break;
      default: click();
    }
  }
  hitMarker(kill = false, head = false) {
    const ctx = this.ensure(); if (!ctx || this.muted) return;
    if (kill) { this._tone(1500, 900, 0.07, 0.16, 'square'); this._tone(900, 1400, 0.09, 0.12, 'square', 0.05); }
    else this._tone(head ? 1700 : 1250, 1000, 0.05, 0.12, 'square');
  }
  hitFlesh() { const ctx = this.ensure(); if (!ctx || this.muted) return; this._burst('lowpass', 700, 160, 0.08, 0.3, 1); }
  hitMetal() { const ctx = this.ensure(); if (!ctx || this.muted) return; this._tone(2500, 1700, 0.09, 0.14, 'triangle'); this._burst('bandpass', 3200, 1400, 0.07, 0.18, 2); }
  explosion() {
    const ctx = this.ensure(); if (!ctx || this.muted) return;
    this._burst('lowpass', 900, 40, 0.9, 0.8, 1); this._tone(70, 24, 0.7, 0.6, 'sine'); this._burst('highpass', 2400, 500, 0.25, 0.35, 1);
  }
  zap() { const ctx = this.ensure(); if (!ctx || this.muted) return; this._burst('highpass', 5200, 2400, 0.24, 0.26, 2); this._tone(1700, 380, 0.24, 0.12, 'sawtooth'); }
  /* ---- 맨손 주먹질 사운드 (busan6) ---- */
  punchWhoosh() { const ctx = this.ensure(); if (!ctx || this.muted) return; this._burst('bandpass', 1500, 520, 0.11, 0.16, 1.6); }
  punchHit() { const ctx = this.ensure(); if (!ctx || this.muted) return; this._tone(165, 58, 0.12, 0.42, 'sine'); this._burst('lowpass', 950, 150, 0.11, 0.48, 1); this._burst('bandpass', 1900, 750, 0.05, 0.16, 2); }
  punchWall() { const ctx = this.ensure(); if (!ctx || this.muted) return; this._tone(215, 110, 0.07, 0.24, 'triangle'); this._burst('lowpass', 720, 220, 0.08, 0.28, 1.4); }
}

/* =====================================================================
   포즈별 마운트 변환 (아바타 가슴 로컬 좌표)
   ===================================================================== */
export const POSE_MOUNT = {
  pistol: { pos: [0.14, 0.085, 0.39], rot: [0.0, 0.02, 0.0] },
  // long 포즈의 z는 무기 개머리판(rearZ)이 오른어깨 앞에 닿도록 장착 시 동적으로 계산된다.
  long: { pos: [0.10, 0.065, 0.455], rot: [0.0, -0.13, 0.0] },
  shoulder: { pos: [0.135, 0.105, 0.18], rot: [0.0, 0.035, 0.0] },
  minigun: { pos: [0.115, -0.14, 0.32], rot: [0.02, 0.05, 0.0] },
};

const RELOAD_DURATION = { mag: 2.15, tube: 0.42, break: 1.95, revolver: 2.45, rocket: 1.75, muzzle: 2.65, cell: 2.0 };

/* =====================================================================
   무기 시스템 (상태 · 발사 · 장전 모션 · 부품 애니메이션)
   ===================================================================== */
export function createWeaponSystem(ctx = {}) {
  const {
    camera, effects, sfx, onFire, onEvent, autoReload = true, world = null, groundAt = null,
  } = ctx;
  let mount = ctx.mount || null;
  const clock = { t: 0 };
  let equippedId = null, def = null, built = null, pose = 'none';
  let rearZ = -0.30; // 현재 무기의 뒤쪽 끝(개머리판) 로컬 z — 개머리판이 어깨 앞에 오도록 마운트 z 계산
  let ammo = 0, reserve = 0;
  let cooldown = 0, triggerDown = false, triggerEdge = false, burstLeft = 0;
  let reload = null;
  let slideKick = 0, boltCycle = 0, boltPending = 0, pumpCycle = 0, pumpPending = 0, trigKick = 0;
  let recoilCur = 0, spinVel = 0, spinAngle = 0, revStep = 0;
  let equipK = 0, muzzleFlash = null, pendingReload = 0, autoReloadTimer = 0;
  let lastShotAt = -10;

  const tmpV = new T.Vector3(), tmpV2 = new T.Vector3(), tmpQ = new T.Quaternion(), tmpQ2 = new T.Quaternion();
  const fwd = new T.Vector3();

  function homeOf(part) { return part?.userData?.home || null; }

  function equip(weaponId, opts2 = {}) {
    if (weaponId === equippedId && built) return def;
    if (built) {
      if (built.group.parent) built.group.parent.remove(built.group);
      disposeWeapon(built);
    }
    equippedId = weaponId || null; built = null; def = null; pose = 'none';
    reload = null; cooldown = 0; triggerDown = false; triggerEdge = false; burstLeft = 0; recoilCur = 0; slideKick = 0; boltCycle = 0; pumpCycle = 0; revStep = 0; spinAngle = 0; spinVel = 0; equipK = opts2.instant ? 1 : 0;
    if (!weaponId || weaponId === 'fist') { equippedId = null; onEvent?.('equip', null); return null; }
    def = WEAPON_BY_ID[weaponId];
    built = buildWeapon(weaponId);
    try { rearZ = new T.Box3().setFromObject(built.group).min.z; } catch { rearZ = -0.30; }
    pose = defaultHoldPose(def);
    if (mount) mount.add(built.group);
    ammo = opts2.ammo ?? def.ammo;
    reserve = opts2.reserve ?? def.ammo * 10;
    muzzleFlash = effects ? effects.createMuzzleFlash(built.group, built.parts.muzzlePoint.position, flashColor()) : null;
    applyMount(0);
    sfx?.reloadPhase('equip', 'equip');
    onEvent?.('equip', def);
    return def;
  }

  function flashColor() {
    if (!def) return 0xffc47a;
    if (def.id === 'railgun') return 0x6fdcff;
    if (def.id === 'unholy-hellbringer') return 0x6dff9a;
    if (def.stun) return 0x8fe6ff;
    if (def.firework || def.id === 'flare-gun') return 0xff8a5a;
    if (def.cat === 'shotgun') return 0xffb562;
    return 0xffc47a;
  }
  function currentlyArmed() { return !!def; }

  function setTrigger(v) {
    if (v && !triggerDown) triggerEdge = true;
    triggerDown = !!v;
    if (!v) { burstLeft = 0; triggerEdge = false; }
  }

  function startReload() {
    if (!def || reload) return false;
    const cap = def.ammo;
    if (ammo >= cap || reserve <= 0) return false;
    const kind = def.reload;
    let toLoad = Math.min(cap - ammo, reserve);
    if (kind === 'rocket' || kind === 'muzzle') toLoad = Math.min(1, toLoad);
    if (toLoad <= 0) return false;
    let dur;
    if (kind === 'tube') dur = 0.55 + toLoad * 0.42 + 0.35;
    else dur = RELOAD_DURATION[kind] || 2.2;
    dur *= clamp(0.85 + def.weight * 0.03, 0.85, 1.25);
    reload = { kind, t: 0, dur, toLoad, prevT: 0, phaseDone: new Set(), shells: toLoad };
    sfx?.reloadPhase(kind, kind === 'mag' ? 'magOut' : kind === 'break' ? 'open' : kind === 'revolver' ? 'swing' : kind === 'rocket' ? 'rocketOut' : kind === 'muzzle' ? 'ram' : 'cellOut');
    onEvent?.('reloadStart', { def, kind, dur, toLoad });
    return true;
  }
  function cancelReload() { reload = null; }

  function fireOnce() {
    if (!def || !built) return false;
    if (reload) return false;
    if (equipK < 0.6) return false;
    if (ammo <= 0) {
      sfx?.reloadPhase('reload', 'empty');
      if (autoReload && reserve > 0) startReload();
      return false;
    }
    ammo--;
    cooldown = Math.max(0.03, 60 / def.rpm);
    lastShotAt = clock.t;
    trigKick = 1;
    if (built.parts.slide) slideKick = 1;
    if (def.fireMode === 'bolt') { boltPending = 0.08; }
    if (def.fireMode === 'pump') { pumpPending = 0.22; }
    if (built.parts.barrelCluster) spinVel = Math.max(spinVel, 34);
    if (built.parts.cylinder) revStep = (revStep + 1) % 6;
    recoilCur = Math.min(1.4, 0.25 + def.recoil * 0.95);
    // 이펙트
    built.group.updateMatrixWorld(true);
    const origin = new T.Vector3(); built.parts.muzzlePoint.getWorldPosition(origin);
    built.parts.muzzlePoint.getWorldQuaternion(tmpQ); fwd.set(0, 0, 1).applyQuaternion(tmpQ).normalize();
    const mm = typeof mount?.getWorldScale === 'function' ? (() => { const s = new T.Vector3(); mount.getWorldScale(s); return s.x; })() : 1;
    if (muzzleFlash) {
      const fscale = def.beam ? 1.6 : def.fireMode === 'rocket' ? 1.9 : def.cat === 'shotgun' ? 1.45 : 0.72 + def.recoil * 0.72;
      muzzleFlash.flash(fscale, def.beam ? 0.16 : 0.07, flashColor());
    }
    sfx?.shot(def);
    // 총구 연기
    if (!def.beam) {
      const n = def.fireMode === 'rocket' ? 7 : def.cat === 'shotgun' ? 4 : 2;
      for (let i = 0; i < n; i++) {
        effects?.spawnSmoke(origin.x + (Math.random() - 0.5) * 0.06, origin.y + 0.02, origin.z + (Math.random() - 0.5) * 0.06,
          fwd.x * (def.fireMode === 'rocket' ? 2.4 : 0.9) + (Math.random() - 0.5) * 0.5, 0.25 + Math.random() * 0.35, fwd.z * (def.fireMode === 'rocket' ? 2.4 : 0.9) + (Math.random() - 0.5) * 0.5,
          0.5 + Math.random() * 0.5, 0.1, 0.55 + def.recoil * 0.5, 0.3, def.beam ? 0xcfe8ff : 0xb9bec6);
      }
    }
    if (def.fireMode === 'rocket') {
      // 후방 분사 연기
      for (let i = 0; i < 5; i++) {
        tmpV.copy(origin).addScaledVector(fwd, -0.5 - Math.random() * 0.4);
        effects?.spawnSmoke(tmpV.x, tmpV.y, tmpV.z, -fwd.x * (1.5 + Math.random()), 0.2 + Math.random() * 0.4, -fwd.z * (1.5 + Math.random()), 0.6 + Math.random() * 0.4, 0.18, 0.8, 0.42, 0xb4b0a8);
      }
    }
    // 탄피 배출
    if (def.cat !== 'shotgun' && def.fireMode !== 'rocket' && !def.stun && !def.beam && built.parts.ejectPoint && def.id !== 'unholy-hellbringer' && def.id !== 'musket' && def.id !== 'railgun') {
      built.parts.ejectPoint.getWorldPosition(tmpV);
      built.parts.ejectPoint.getWorldQuaternion(tmpQ);
      const right = new T.Vector3(1, 0, 0).applyQuaternion(tmpQ);
      const up = new T.Vector3(0, 1, 0).applyQuaternion(tmpQ);
      const back = new T.Vector3(0, 0, -1).applyQuaternion(tmpQ);
      const gy = groundAt ? groundAt(tmpV.x, tmpV.z) : -0.5;
      effects?.spawnCasing(tmpV.x, tmpV.y, tmpV.z,
        right.x * (1.1 + Math.random() * 0.6) + back.x * 0.4 + up.x * 0.8, 1.2 + Math.random() * 0.7, right.z * (1.1 + Math.random() * 0.6) + back.z * 0.4 + up.z * 0.8,
        gy, 'brass');
    }
    if (def.cat === 'shotgun' && def.fireMode !== 'pump' && def.id !== 'musket') {
      built.parts.ejectPoint.getWorldPosition(tmpV);
      const gy = groundAt ? groundAt(tmpV.x, tmpV.z) : -0.5;
      effects?.spawnCasing(tmpV.x, tmpV.y, tmpV.z, 1.4, 1.3, 0.3, gy, 'shell');
    }
    // 판정 콜백
    let res = null;
    try { res = onFire?.({ def, built, origin: origin.clone(), dir: fwd.clone(), pellets: def.pelletCount || 1 }); } catch (e) { console.warn('[weapons] onFire', e); }
    // 트레이서 / 빔
    if (res && res.points && !def.fireMode?.includes('rocket')) {
      for (let i = 0; i < res.points.length; i++) {
        const pt = res.points[i];
        if (!pt) continue;
        if (def.beam) {
          effects?.spawnTracer(origin, pt, { color: 0x66d9ff, width: 0.085, life: 0.32, opacity: 0.95 });
          effects?.spawnTracer(origin, pt, { color: 0xffffff, width: 0.03, life: 0.26, opacity: 1 });
          for (let k = 1; k <= 3; k++) {
            tmpV.lerpVectors(origin, pt, k / 4);
            effects?.spawnArc(tmpV, pt, { color: 0x8fe6ff, life: 0.22 + k * 0.03, jitter: 0.5 });
          }
        } else if (def.id === 'unholy-hellbringer') {
          effects?.spawnTracer(origin, pt, { color: 0x59ff8f, width: 0.03, life: 0.1, opacity: 0.9 });
        } else if (def.stun) {
          effects?.spawnArc(origin, pt, { color: 0x9fe8ff, life: 0.18, jitter: 0.28 });
          effects?.spawnTracer(origin, pt, { color: 0x9fe8ff, width: 0.012, life: 0.12, opacity: 0.9 });
        } else if (def.firework || def.id === 'flare-gun') {
          effects?.spawnTracer(origin, pt, { color: 0xff8a3a, width: 0.03, life: 0.35, opacity: 0.95 });
        } else {
          const isPellet = def.pelletCount > 1;
          if (isPellet && i > 4) continue;
          effects?.spawnTracer(origin, pt, { color: 0xffd27a, width: isPellet ? 0.008 : 0.014, life: 0.08, opacity: isPellet ? 0.55 : 0.85 });
        }
      }
    } else if (!res && !def.fireMode?.includes('rocket')) {
      // 판정 콜백이 없을 때 기본 트레이서
      tmpV2.copy(origin).addScaledVector(fwd, 60);
      effects?.spawnTracer(origin, tmpV2, { color: 0xffd27a, width: 0.012, life: 0.08 });
    }
    // 탄약 소진 시 자동 장전 예약
    if (ammo === 0 && autoReload && reserve > 0 && def.ammo > 1) autoReloadTimer = Math.max(0.18, cooldown + 0.1);
    onEvent?.('shot', { def, ammo, reserve, origin, dir: fwd.clone() });
    return true;
  }

  /* ---------- 부품 애니메이션 ---------- */
  function resetParts() {
    if (!built) return;
    const P = built.parts;
    for (const k of ['slide', 'bolt', 'pump', 'mag', 'cylinder', 'barrelCluster', 'rocket', 'breakAction', 'cell', 'ramrod', 'trigger']) {
      const o = P[k]; const h = o && homeOf(o);
      if (!h) continue;
      o.position.set(h.x, h.y, h.z); o.rotation.set(h.rx, h.ry, h.rz); o.visible = true; o.scale.setScalar(1);
    }
  }

  function animateParts(dt) {
    if (!built) return;
    const P = built.parts; const anim = built.group.userData.anim || {};
    resetParts();
    // 슬라이드
    if (P.slide && slideKick > 0) {
      const k = Math.pow(clamp(slideKick, 0, 1), 0.7);
      P.slide.position.z -= (anim.slideTravel || 0.04) * k;
    }
    // 볼트 (발사 후 사이클 / 장전 랙)
    if (P.bolt && boltCycle > 0) {
      const k = Math.sin(clamp(boltCycle, 0, 1) * Math.PI);
      P.bolt.position.z -= (anim.boltTravel || 0.05) * k;
    }
    // 펌프
    if (P.pump && pumpCycle > 0) {
      const k = Math.sin(clamp(pumpCycle, 0, 1) * Math.PI);
      P.pump.position.z -= (anim.pumpTravel || 0.09) * k;
    }
    // 트리거
    if (P.trigger) P.trigger.rotation.x = P.trigger.rotation.x + 0.32 * trigKick;
    // 미니건 총열 회전
    if (P.barrelCluster) {
      spinAngle += spinVel * dt;
      P.barrelCluster.rotation.z = spinAngle;
    }
    // 리볼버 실린더 회전
    if (P.cylinder && anim.cylinderR) {
      P.cylinder.rotation.z = P.cylinder.rotation.z + revStep * (Math.PI / 3); // 스윙 아웃 시에도 유지
    }
    // 로켓 표시 (발사 후 / 장전 중)
    if (P.rocket && def) {
      const show = ammo > 0 || (reload && reload.kind === 'rocket' && reload.t > 0.55 && reload.t < 0.86);
      P.rocket.visible = show && !(reload && reload.kind === 'rocket' && reload.t >= 0.86);
    }
    // ----- 장전 모션 -----
    if (reload) {
      const t = clamp(reload.t, 0, 1), kind = reload.kind;
      if (kind === 'mag' && P.mag) {
        const magDrop = anim.magDrop || 0.16;
        if (t < 0.24) {
          const k = easeIn(t / 0.24);
          P.mag.position.y -= magDrop * k; P.mag.position.z -= magDrop * 0.25 * k;
          P.mag.rotation.x += anim.magRot ? anim.magRot * 0.35 * k : 0.1 * k;
        } else if (t < 0.44) {
          P.mag.visible = false;
        } else if (t < 0.72) {
          const k = 1 - easeOut((t - 0.44) / 0.28);
          P.mag.position.y -= magDrop * k; P.mag.position.z -= magDrop * 0.25 * k;
        } else if (t < 0.8) {
          const k = Math.sin(((t - 0.72) / 0.08) * Math.PI) * 0.012;
          P.mag.position.y -= k;
        }
        if (t >= 0.82 && t < 0.99) {
          const k = Math.sin(((t - 0.82) / 0.17) * Math.PI);
          if (P.slide) P.slide.position.z -= (anim.slideTravel || 0.04) * 1.15 * k;
          else if (P.bolt) P.bolt.position.z -= (anim.boltTravel || 0.05) * 1.1 * k;
        }
      } else if (kind === 'break' && P.breakAction) {
        const ang = anim.breakAngle || 0.6;
        let open = 0;
        if (t < 0.2) open = easeOut(t / 0.2);
        else if (t < 0.72) open = 1;
        else if (t < 0.86) open = 1 - easeOut((t - 0.72) / 0.14);
        P.breakAction.rotation.x += ang * open;
      } else if (kind === 'revolver' && P.cylinder) {
        let out = 0;
        if (t < 0.2) out = easeOut(t / 0.2);
        else if (t < 0.78) out = 1;
        else if (t < 0.93) out = 1 - easeOut((t - 0.78) / 0.15);
        P.cylinder.position.x -= 0.045 * out;
        P.cylinder.position.z -= 0.02 * out;
        P.cylinder.rotation.y -= 1.15 * out;
        if (out > 0.9 && t > 0.2 && t < 0.8) P.cylinder.rotation.z += (t - 0.2) * 12;
      } else if (kind === 'rocket' && P.rocket) {
        if (t < 0.24) { const k = easeIn(t / 0.24); P.rocket.position.z += 0.25 * k; P.rocket.visible = t < 0.2; }
        else if (t < 0.5) { P.rocket.visible = false; }
        else if (t < 0.84) { const k = 1 - easeOut((t - 0.5) / 0.34); P.rocket.visible = true; P.rocket.position.z += 0.28 * k; }
        else { P.rocket.visible = true; }
      } else if (kind === 'muzzle' && P.ramrod) {
        const rz = anim.ramrodZ0 ?? 0.3;
        if (t < 0.14) { const k = easeOut(t / 0.14); P.ramrod.position.z = rz + 0.14 * k; }
        else if (t < 0.7) { const k = easeOut((t - 0.14) / 0.56); P.ramrod.position.z = rz + 0.14 - 0.62 * k; }
        else if (t < 0.86) { const k = easeOut((t - 0.7) / 0.16); P.ramrod.position.z = rz - 0.48 + 0.62 * k; }
        else { P.ramrod.position.z = rz + 0.14; }
      } else if (kind === 'cell' && P.cell) {
        if (t < 0.24) { const k = easeOut(t / 0.24); P.cell.position.x += 0.07 * k; P.cell.position.y -= 0.03 * k; P.cell.visible = t < 0.2; }
        else if (t < 0.44) { P.cell.visible = false; }
        else if (t < 0.76) { const k = 1 - easeOut((t - 0.44) / 0.32); P.cell.visible = true; P.cell.position.x += 0.07 * k; P.cell.position.y -= 0.03 * k; }
      } else if (kind === 'tube' && P.pump) {
        if (t > 0.92) { const k = Math.sin(((t - 0.92) / 0.08) * Math.PI); P.pump.position.z -= (anim.pumpTravel || 0.09) * k; }
      }
    }
  }

  /* ---------- 마운트 변환 ---------- */
  let reloadTilt = { x: 0, y: 0, z: 0 };
  function applyMount(dt) {
    if (!mount) return;
    const m = POSE_MOUNT[pose] || POSE_MOUNT.long;
    let x = m.pos[0], y = m.pos[1], z = m.pos[2];
    let rx = m.rot[0], ry = m.rot[1], rz = m.rot[2];
    // 어깨 견착: 개머리판 끝이 오른어깨 앞(z≈0.045)에 놓이도록 무기 길이에 맞춰 z를 잡는다.
    if (pose === 'long') z = clamp(0.045 - rearZ, 0.245, 0.56);
    const k = def?.recoil ?? 0.3;
    // 장착 상승
    const eq = 1 - equipK;
    y -= eq * 0.35; rx += eq * 0.75;
    // 반동
    z -= recoilCur * (0.018 + k * 0.05);
    rx -= recoilCur * (0.06 + k * 0.2);
    y += recoilCur * (0.004 + k * 0.012);
    // 장전 틸트
    if (reload) {
      const t = clamp(reload.t, 0, 1);
      const inK = Math.min(1, t / 0.12) * Math.min(1, (1 - t) / 0.1);
      const kind = reload.kind;
      if (kind === 'mag') { rx -= 0.22 * inK; ry += 0.2 * inK; y -= 0.06 * inK; rz += 0.16 * inK; }
      else if (kind === 'tube') { rx -= 0.1 * inK; ry += 0.12 * inK; y -= 0.04 * inK; rz += 0.12 * inK; }
      else if (kind === 'break') { rx -= 0.12 * inK; y -= 0.02 * inK; }
      else if (kind === 'revolver') { y -= 0.05 * inK; rz += 0.14 * inK; ry += 0.1 * inK; }
      else if (kind === 'rocket') { rx -= 0.2 * inK; y -= 0.02 * inK; }
      else if (kind === 'muzzle') { rx -= 0.55 * inK; y += 0.03 * inK; ry += 0.15 * inK; }
      else if (kind === 'cell') { rx -= 0.14 * inK; ry += 0.16 * inK; y -= 0.05 * inK; rz += 0.12 * inK; }
    }
    // 호흡 흔들림
    x += Math.sin(clock.t * 1.25) * 0.0022; y += Math.sin(clock.t * 1.7) * 0.003;
    mount.position.set(x, y, z); mount.rotation.set(rx, ry, rz);
  }

  /* ---------- 업데이트 ---------- */
  function update(dt) {
    clock.t += dt;
    if (muzzleFlash) muzzleFlash.update(dt);
    if (!def || !built) { if (reload) reload = null; return; }

    equipK = Math.min(1, equipK + dt * 4.5);
    cooldown = Math.max(0, cooldown - dt);
    recoilCur = Math.max(0, recoilCur - dt * (3.2 + def.recoil * 2.2));
    slideKick = Math.max(0, slideKick - dt * 11);
    trigKick = Math.max(0, trigKick - dt * 9);
    if (boltPending > 0) { boltPending -= dt; if (boltPending <= 0) { boltCycle = 1; boltPending = 0; sfx?.reloadPhase('bolt', 'rack'); } }
    if (boltCycle > 0) boltCycle = Math.max(0, boltCycle - dt * 2.0);
    if (pumpPending > 0) { pumpPending -= dt; if (pumpPending <= 0) { pumpCycle = 1; pumpPending = 0; sfx?.reloadPhase('pump', 'rack'); } }
    if (pumpCycle > 0) pumpCycle = Math.max(0, pumpCycle - dt * 2.8);
    spinVel = Math.max(0, spinVel - dt * (spinVel > 8 ? 6 : 22));

    // 장전 진행
    if (reload) {
      reload.t += dt / reload.dur;
      const t = clamp(reload.t, 0, 1), pt = reload.prevT, kind = reload.kind;
      const crossed = (p) => pt < p && t >= p;
      const mark = (name, fn) => { if (!reload.phaseDone.has(name)) { reload.phaseDone.add(name); fn(); } };
      if (kind === 'mag') {
        if (crossed(0.24)) mark('out', () => sfx?.reloadPhase('mag', 'magOut'));
        if (crossed(0.6)) mark('in', () => sfx?.reloadPhase('mag', 'magIn'));
        if (crossed(0.84)) mark('rack', () => sfx?.reloadPhase('mag', 'rack'));
      } else if (kind === 'tube') {
        // 탄피/셸 순차 삽입
        const shellPhase = 0.58 / reload.toLoad;
        for (let i = 0; i < reload.toLoad; i++) {
          const at = 0.12 + shellPhase * (i + 0.5);
          if (crossed(at)) mark('shell' + i, () => sfx?.reloadPhase('tube', 'shell'));
        }
        if (crossed(0.93)) mark('rack', () => sfx?.reloadPhase('tube', 'rack'));
      } else if (kind === 'break') {
        if (crossed(0.08)) mark('open', () => sfx?.reloadPhase('break', 'open'));
        if (crossed(0.28)) mark('eject', () => {
          built.parts.ejectPoint.getWorldPosition(tmpV);
          const gy = groundAt ? groundAt(tmpV.x, tmpV.z) : tmpV.y - 1;
          for (let i = 0; i < (def.cat === 'shotgun' ? 2 : 1); i++) effects?.spawnCasing(tmpV.x + i * 0.03, tmpV.y + 0.1, tmpV.z, (Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 0.5, -0.6 - Math.random() * 0.5, gy, 'shell');
          sfx?.reloadPhase('break', 'shell');
        });
        if (crossed(0.55)) mark('load', () => sfx?.reloadPhase('break', 'magIn'));
        if (crossed(0.8)) mark('close', () => sfx?.reloadPhase('break', 'close'));
      } else if (kind === 'revolver') {
        if (crossed(0.05)) mark('swing', () => sfx?.reloadPhase('revolver', 'swing'));
        if (crossed(0.3)) mark('eject', () => {
          built.parts.ejectPoint.getWorldPosition(tmpV);
          const gy = groundAt ? groundAt(tmpV.x, tmpV.z) : tmpV.y - 1;
          for (let i = 0; i < Math.min(6, reload.toLoad + 2); i++) effects?.spawnCasing(tmpV.x + (Math.random() - 0.5) * 0.05, tmpV.y + 0.05, tmpV.z, (Math.random() - 0.5) * 0.9, 1 + Math.random() * 0.5, -0.4 - Math.random() * 0.5, gy, 'brass');
        });
        if (crossed(0.42)) mark('ratchet', () => sfx?.reloadPhase('revolver', 'ratchet'));
        if (crossed(0.86)) mark('close', () => sfx?.reloadPhase('break', 'close'));
      } else if (kind === 'rocket') {
        if (crossed(0.1)) mark('out', () => sfx?.reloadPhase('rocket', 'rocketOut'));
        if (crossed(0.62)) mark('in', () => sfx?.reloadPhase('rocket', 'rocketIn'));
        if (crossed(0.86)) mark('seat', () => sfx?.reloadPhase('break', 'close'));
      } else if (kind === 'muzzle') {
        if (crossed(0.14)) mark('out', () => sfx?.reloadPhase('muzzle', 'ram'));
        if (crossed(0.42)) mark('push', () => sfx?.reloadPhase('muzzle', 'ram'));
        if (crossed(0.8)) mark('back', () => sfx?.reloadPhase('muzzle', 'ratchet'));
        if (crossed(0.95)) mark('cock', () => sfx?.reloadPhase('break', 'close'));
      } else if (kind === 'cell') {
        if (crossed(0.08)) mark('out', () => sfx?.reloadPhase('cell', 'cellOut'));
        if (crossed(0.5)) mark('in', () => sfx?.reloadPhase('cell', 'cellIn'));
        if (crossed(0.8)) mark('charge', () => sfx?.reloadPhase('cell', 'charge'));
      }
      reload.prevT = t;
      if (reload.t >= 1) {
        ammo = Math.min(def.ammo, ammo + reload.toLoad);
        reserve = Math.max(0, reserve - reload.toLoad);
        onEvent?.('reloadEnd', { def, ammo, reserve });
        reload = null;
      }
    }

    // 발사 처리
    if (triggerDown && !reload && cooldown <= 0 && equipK >= 0.6) {
      const mode = def.fireMode;
      if (mode === 'auto') {
        fireOnce();
      } else if (mode === 'burst') {
        if (triggerEdge) { burstLeft = def.burstCount || 3; triggerEdge = false; }
        if (burstLeft > 0) { if (fireOnce()) burstLeft--; }
      } else {
        if (triggerEdge) { triggerEdge = false; fireOnce(); }
      }
    }
    if (autoReloadTimer > 0) {
      autoReloadTimer -= dt;
      if (autoReloadTimer <= 0 && ammo === 0 && !reload && reserve > 0) startReload();
    }

    animateParts(dt);
    applyMount(dt);
  }

  const _holdM = new T.Matrix4(), _holdQ = new T.Quaternion(), _holdR = new T.Vector3(), _holdL = new T.Vector3(), _holdA = new T.Vector3(), ONE = new T.Vector3(1, 1, 1);
  const _holdRN = new T.Vector3(), _holdLN = new T.Vector3();
  function getHold() {
    if (!def) return null;
    const right = [0.11, -0.02, 0.26], left = [0.05, -0.02, 0.36];
    const rightN = [-1, 0, 0.15], leftN = [0.15, 1, 0.1];
    if (built && mount) {
      _holdQ.setFromEuler(mount.rotation);
      _holdM.compose(mount.position, _holdQ, ONE);
      const gr = built.parts.gripRight, gl = built.parts.gripLeft;
      // 팜 중심이 그립을 감싸도록 손바닥 두께만큼 바깥으로 치우친 목표점
      if (gr) {
        const px = pose === 'pistol' ? 0.018 : 0.020, py = pose === 'pistol' ? 0 : 0.004;
        _holdR.set(gr.position.x + px, gr.position.y + py, gr.position.z + 0.004).applyMatrix4(_holdM);
        right[0] = _holdR.x; right[1] = _holdR.y; right[2] = _holdR.z;
      }
      if (gl) {
        _holdL.copy(gl.position);
        let offY = pose === 'pistol' ? 0 : 0.020;
        if (reload) {
          const t = clamp(reload.t, 0, 1), kind = reload.kind;
          const env = clamp(Math.min(t / 0.14, (1 - t) / 0.12), 0, 1);
          const anim = built.group.userData.anim || {};
          const P = built.parts;
          let ax = 0, ay = -0.14, az = 0.04;
          if (kind === 'mag') { const h = P.mag?.userData?.home; if (h) { ax = h.x; ay = h.y - 0.1; az = h.z; } }
          else if (kind === 'break') { ay = 0.02; az = 0.14; }
          else if (kind === 'revolver') { const h = P.cylinder?.userData?.home; if (h) { ax = h.x - 0.05; ay = h.y; az = h.z; } }
          else if (kind === 'rocket') { const h = P.rocket?.userData?.home; if (h) { ax = h.x; ay = h.y + 0.07; az = h.z + 0.06; } }
          else if (kind === 'muzzle') { ay = 0.09; az = (anim.muzzleZ || 0.6) - 0.22; }
          else if (kind === 'cell') { const h = P.cell?.userData?.home; if (h) { ax = h.x + 0.02; ay = h.y; az = h.z; } }
          else if (kind === 'tube') { ay = -0.09; az = 0.07; }
          _holdA.set(ax, ay, az);
          _holdL.lerp(_holdA, env);
          offY *= (1 - env);
        }
        _holdL.y -= offY;
        _holdL.applyMatrix4(_holdM); left[0] = _holdL.x; left[1] = _holdL.y; left[2] = _holdL.z;
      }
      // 손바닥(+Z)이 향할 방향 (무기 로컬 기준으로 정해 마운트 회전 적용)
      if (pose === 'pistol') { _holdRN.set(-0.95, 0.05, 0.25); _holdLN.set(0.9, 0.1, 0.1); }
      else if (pose === 'shoulder') { _holdRN.set(-0.8, -0.4, 0.4); _holdLN.set(-0.2, 0.9, 0.3); }
      else if (pose === 'minigun') { _holdRN.set(-0.9, 0.1, 0.3); _holdLN.set(0.2, 0.9, 0.2); }
      else { _holdRN.set(-0.9, 0.0, 0.35); _holdLN.set(0.15, 0.95, 0.15); }
      _holdRN.applyQuaternion(_holdQ).normalize(); _holdLN.applyQuaternion(_holdQ).normalize();
      rightN[0] = _holdRN.x; rightN[1] = _holdRN.y; rightN[2] = _holdRN.z;
      leftN[0] = _holdLN.x; leftN[1] = _holdLN.y; leftN[2] = _holdLN.z;
    }
    return {
      pose,
      active: true,
      recoil: recoilCur,
      reload: reload ? { kind: reload.kind, t: clamp(reload.t, 0, 1) } : null,
      equip: equipK,
      right, left, rightN, leftN,
    };
  }
  function getState() {
    return {
      id: equippedId, name: def?.name || '맨손', en: def?.en || 'Unarmed', cat: def?.cat || null,
      ammo, reserve, capacity: def?.ammo || 0,
      reloading: reload ? { kind: reload.kind, t: reload.t, dur: reload.dur } : null,
      fireMode: def?.fireMode || null, reloadMode: def?.reload || null,
      fireModeLabel: def ? FIRE_MODE_LABEL[def.fireMode] : '', reloadLabel: def ? RELOAD_MODE_LABEL[def.reload] : '',
      recoil: +recoilCur.toFixed(2), spin: +spinVel.toFixed(1), cooldown: +cooldown.toFixed(2),
    };
  }
  function isReloading() { return !!reload; }
  function addAmmo(n = 1) { if (!def) return; reserve += n * def.ammo; }
  function resetAmmo() { if (!def) return; ammo = def.ammo; reserve = def.ammo * 10; }
  // 마운트 교체 (쇼룸: 단독 표시 ↔ 아바타 가슴 weaponMount)
  function setMount(m) {
    if (built && built.group.parent) built.group.parent.remove(built.group);
    mount = m || null;
    if (built && mount) { mount.add(built.group); applyMount(0); }
  }
  // 검증·쇼룸용 탄약 직접 설정
  function setAmmo(a, r) {
    if (!def) return;
    ammo = clamp(a | 0, 0, def.ammo);
    if (r !== undefined) reserve = Math.max(0, r | 0);
  }
  function dispose() {
    if (built) { if (built.group.parent) built.group.parent.remove(built.group); disposeWeapon(built); }
    built = null; def = null; equippedId = null;
  }

  return {
    equip, update, setTrigger, startReload, cancelReload, getHold, getState, isReloading,
    addAmmo, resetAmmo, dispose, fireOnce, currentlyArmed, setMount, setAmmo,
    get def() { return def; }, get built() { return built; }, get ammo() { return ammo; }, get reserve() { return reserve; },
    get pose() { return pose; }, get reloadInfo() { return reload; },
    get muzzleWorld() { if (!built) return null; const v = new T.Vector3(); built.parts.muzzlePoint.getWorldPosition(v); return v; },
    get clock() { return clock; },
    _debug: { POSE_MOUNT, RELOAD_DURATION },
  };
}

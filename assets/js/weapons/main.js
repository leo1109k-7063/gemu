// 🔫 총기 도감 & 모션 쇼룸 — GTA5 총기 50종 360° 회전·줌 · 발사(단발/연사)·장전 모션 재생 · 슬로우모션 · 사운드 · 파지 아바타 · 더미 타깃
import * as T from '../landing/vendor/three.module.min.js';
import { testerStatus, testerError } from '../tester-api.js?v=63';
import { WEAPONS, WEAPON_BY_ID, WEAPON_CATEGORIES, CATEGORY_BY_ID, FIRE_MODE_LABEL, RELOAD_MODE_LABEL } from '../seoul-realistic/weapons-catalog.js?v=20261228v4weapons1';
import { createWeaponEffects, createWeaponSystem, WeaponSfx } from '../seoul-realistic/weapons-motion.js?v=20261228v4weapons1';
import { createAvatar } from '../seoul-realistic/avatar.js?v=20261228v4weapons1';
import { presetOutfit } from '../seoul-realistic/wardrobe.js?v=20261224npc1';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nextTick = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

window.__WEAPON_SHOWROOM_ERRORS__ = [];
window.addEventListener('error', (e) => window.__WEAPON_SHOWROOM_ERRORS__.push(String(e.message || e.error || e)));
window.addEventListener('unhandledrejection', (e) => window.__WEAPON_SHOWROOM_ERRORS__.push(String(e.reason?.message || e.reason || e)));

let renderer, scene, camera, stage, ground, key, fill, env;
let spinGroup, standMount, rig = null, dummy, dummyCore;
let effects, sfx, system;
let selected = WEAPONS[0], filter = 'all', serial = 0;
let az = 0.95, el = 0.18, dist = 1.2, target = new T.Vector3(), camPreset = 'orbit';
let auto = false, slow = false, preview = false, targetOn = true;
let firingUntil = 0, nextShotAt = 0, pulseRelease = 0, testDown = false;
let dummyKick = 0, prev = 0, ready = false, paused = false;
let baseSize = new T.Vector3(0.6, 0.2, 0.2), baseCenter = new T.Vector3();
let resizeObs = null;

const pointer = new Map(); let pinch = 0;

function pressed(id, v) { const e = $(id); if (e) e.setAttribute('aria-pressed', String(v)); }

/* ==================== 목록 ==================== */
function visible() {
  const q = ($('search').value || '').trim().toLowerCase();
  return WEAPONS.filter((d) => (filter === 'all' || d.cat === filter) && (!q || [d.name, d.en, d.id, d.cat, CATEGORY_BY_ID[d.cat]?.ko || ''].some((s) => String(s).toLowerCase().includes(q))));
}
function renderFilters() {
  const f = $('filters'); f.replaceChildren();
  const all = document.createElement('button'); all.type = 'button'; all.textContent = '전체'; all.dataset.cat = 'all'; all.setAttribute('aria-pressed', 'true');
  all.onclick = () => { filter = 'all'; syncFilterBtns(); renderList(); };
  f.append(all);
  for (const c of WEAPON_CATEGORIES) if (c.id !== 'fist') {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.cat = c.id; b.textContent = `${c.icon} ${c.ko}`;
    b.onclick = () => { filter = c.id; syncFilterBtns(); renderList(); };
    f.append(b);
  }
}
function syncFilterBtns() { for (const b of $('filters').children) b.setAttribute('aria-pressed', String(b.dataset.cat === filter)); }
function renderList() {
  const list = $('weaponList'); list.replaceChildren();
  const items = visible(); $('quantity').textContent = items.length + ' / ' + WEAPONS.length;
  if (!items.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = '검색 결과가 없습니다.'; list.append(p); }
  let lastCat = null;
  for (const d of items) {
    if (d.cat !== lastCat) {
      lastCat = d.cat;
      const h = document.createElement('div'); h.className = 'cat-head';
      h.textContent = `${CATEGORY_BY_ID[d.cat]?.icon || ''} ${CATEGORY_BY_ID[d.cat]?.ko || d.cat}`;
      h.style.cssText = 'font-size:11px;color:#8fa3b8;font-weight:700;padding:6px 8px 3px';
      list.append(h);
    }
    const b = document.createElement('button'); b.type = 'button'; b.className = 'vehicle-item'; b.dataset.id = d.id; b.setAttribute('aria-pressed', String(d === selected));
    const sw = document.createElement('i'); sw.className = 'swatch'; sw.style.background = d.color;
    const text = document.createElement('span'); text.className = 'item-name';
    const nm = document.createElement('b'); nm.textContent = d.name;
    const sm = document.createElement('small'); sm.textContent = `${d.en} · 탄 ${d.ammo} · ${FIRE_MODE_LABEL[d.fireMode]}`;
    text.append(nm, sm); b.append(sw, text);
    b.onclick = () => choose(d);
    list.append(b);
  }
}

/* ==================== 안내 정보 ==================== */
function updateInfo(d) {
  $('category').textContent = `${CATEGORY_BY_ID[d.cat]?.ko || d.cat} · ${CATEGORY_BY_ID[d.cat]?.en || ''}`;
  $('name').textContent = d.name; $('english').textContent = d.en;
  $('specAmmo').textContent = d.ammo + '발'; $('specRpm').textContent = d.rpm + ' rpm';
  $('specFire').textContent = FIRE_MODE_LABEL[d.fireMode] || d.fireMode;
  $('specReload').textContent = RELOAD_MODE_LABEL[d.reload] || d.reload;
  $('specRecoil').textContent = d.recoil.toFixed(2); $('specWeight').textContent = d.weight + ' kg';
  const s = d.specs || {};
  $('specCaliber').textContent = s.caliber || '—'; $('specAction').textContent = s.action || '—';
  $('specBarrel').textContent = s.barrel || '—'; $('specVelocity').textContent = s.velocity || '—';
  $('specOrigin').textContent = s.origin || '—'; $('specNote').textContent = s.note || '';
}

/* ==================== 씬 구성 ==================== */
function initScene() {
  renderer = new T.WebGLRenderer({ canvas: $('scene'), antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMappingExposure = 1.12;
  scene = new T.Scene(); scene.background = new T.Color(0xc7ced6);
  camera = new T.PerspectiveCamera(38, 1, 0.02, 80);

  // 스튜디오 환경맵 (소프트박스)
  const room = new T.Scene(); room.background = new T.Color(0x7d8794);
  const panelMat = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide });
  for (const [x, y, z, w, h, rx, ry] of [[0, 6, 0, 8, 8, Math.PI / 2, 0], [-6, 2, 4, 6, 4, 0, Math.PI / 2], [5, 2, -2, 7, 3, 0, -Math.PI / 2], [0, 3, -6, 7, 3, 0, 0]]) {
    const o = new T.Mesh(new T.PlaneGeometry(w, h), panelMat); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); room.add(o);
  }
  const pmrem = new T.PMREMGenerator(renderer); env = pmrem.fromScene(room, 0.04); scene.environment = env.texture; pmrem.dispose();
  room.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); panelMat.dispose();

  ground = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.86, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002; ground.receiveShadow = true; scene.add(ground);
  const grid = new T.GridHelper(24, 48, 0x77828f, 0x8d98a5); grid.position.y = 0.001; grid.material.opacity = 0.25; grid.material.transparent = true; scene.add(grid);

  scene.add(new T.HemisphereLight(0xffffff, 0x8a97a8, 1.7)); scene.environmentIntensity = 1.15;
  key = new T.DirectionalLight(0xfff6e6, 4.1); key.position.set(3, 5, 4); key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.1, far: 20 });
  key.shadow.normalBias = 0.02; key.shadow.bias = -0.0002; scene.add(key);
  fill = new T.DirectionalLight(0xcddfff, 2.2); fill.position.set(-4, 3, -3); scene.add(fill);
  const rim = new T.DirectionalLight(0xffd9b0, 1.1); rim.position.set(0, 2, 5); scene.add(rim);

  spinGroup = new T.Group(); spinGroup.position.y = 0.45; scene.add(spinGroup);
  standMount = new T.Group(); spinGroup.add(standMount);

  // 더미 타깃 (마네킹 — 과녁판 + 인체형)
  dummy = new T.Group(); dummy.position.set(0.11, 0, 1.95); scene.add(dummy);
  const mBase = new T.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.7, metalness: 0.4 });
  const mBody = new T.MeshStandardMaterial({ color: 0xb9b3a4, roughness: 0.82 });
  const mRingR = new T.MeshStandardMaterial({ color: 0xc73a2e, roughness: 0.6 });
  const mRingW = new T.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.7 });
  const mHead = new T.MeshStandardMaterial({ color: 0x9a9384, roughness: 0.8 });
  const base = new T.Mesh(new T.CylinderGeometry(0.24, 0.28, 0.05, 20), mBase); base.position.y = 0.025; base.receiveShadow = true; dummy.add(base);
  const pole = new T.Mesh(new T.CylinderGeometry(0.03, 0.035, 0.72, 12), mBase); pole.position.y = 0.4; dummy.add(pole);
  const torso = new T.Mesh(new T.CapsuleGeometry(0.19, 0.34, 6, 16), mBody); torso.position.y = 1.08; torso.castShadow = true; dummy.add(torso);
  const shoulders = new T.Mesh(new T.BoxGeometry(0.5, 0.1, 0.16), mBody); shoulders.position.y = 1.3; shoulders.castShadow = true; dummy.add(shoulders);
  const armL = new T.Mesh(new T.CapsuleGeometry(0.055, 0.34, 4, 10), mBody); armL.position.set(-0.29, 1.06, 0); armL.rotation.z = 0.12; dummy.add(armL);
  const armR = new T.Mesh(new T.CapsuleGeometry(0.055, 0.34, 4, 10), mBody); armR.position.set(0.29, 1.06, 0); armR.rotation.z = -0.12; dummy.add(armR);
  const neck = new T.Mesh(new T.CylinderGeometry(0.05, 0.06, 0.08, 12), mHead); neck.position.y = 1.44; dummy.add(neck);
  const head = new T.Mesh(new T.SphereGeometry(0.155, 20, 14), mHead); head.position.y = 1.58; head.castShadow = true; dummy.add(head);
  // 과녁 링 (가슴)
  for (const [r, mat, z] of [[0.14, mRingR, 0.191], [0.095, mRingW, 0.196], [0.05, mRingR, 0.201]]) {
    const c = new T.Mesh(new T.CircleGeometry(r, 24), mat); c.position.set(0, 1.12, z); dummy.add(c);
  }
  dummyCore = { head, torso, shoulders, armL, armR, neck };
  dummy.traverse((o) => { if (o.isMesh) o.castShadow = true; });
}

/* ==================== 카메라 ==================== */
function boxOf(obj) {
  obj.updateWorldMatrix(true, true);
  const b = new T.Box3(); const tmp = new T.Box3();
  obj.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    let p = o.parent; while (p) { if (p.userData && p.userData.fx) return; p = p.parent; }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    b.union(tmp);
  });
  const size = new T.Vector3(), center = new T.Vector3();
  b.getSize(size); b.getCenter(center); return { size, center };
}
function frameCurrent() {
  if (!system?.built) return;
  if (preview && rig) {
    const b = boxOf(rig.group);
    target.set(b.center.x, Math.min(1.35, b.center.y + 0.05), b.center.z + 0.08);
    baseSize.set(1.75, 1.80, 1.0);
    dist = 3.05;
  } else {
    const b = boxOf(system.built.group);
    baseSize.copy(b.size); baseCenter.copy(b.center);
    target.copy(b.center);
    window.__WEAPON_FRAME_BOX__ = { center: b.center.toArray(), size: b.size.toArray(), target: target.toArray(), at: performance.now() };
    const fit = Math.max(b.size.z, b.size.y * 1.3, b.size.x * 1.6, 0.18);
    dist = fit * 1.28 + 0.1;
  }
  applyPresetAngles();
}
function applyPresetAngles() {
  switch (camPreset) {
    case 'right': az = Math.PI / 2; el = 0.05; break;
    case 'left': az = -Math.PI / 2; el = 0.05; break;
    case 'front': az = 0; el = 0.1; break;
    case 'rear': az = Math.PI; el = 0.1; break;
    case 'top': az = 0.0; el = 1.45; break;
    case 'orbit':
    default: az = preview ? 0.55 : 0.95; el = 0.18; break;
  }
}
function viewCamera() {
  const t = target;
  const d = dist;
  camera.position.set(t.x + Math.sin(az) * Math.cos(el) * d, t.y + Math.sin(el) * d, t.z + Math.cos(az) * Math.cos(el) * d);
  camera.lookAt(t);
}
function resize() {
  const r = stage.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return;
  renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
}
function zoom(k) {
  const min = preview ? 0.7 : 0.14, max = preview ? 8 : 9;
  dist = clamp(dist * k, min, max);
}

/* ==================== 발사 판정 (쇼룸 더미 타깃) ==================== */
function raySphere(o, d, c, r) {
  const ox = c.x - o.x, oy = c.y - o.y, oz = c.z - o.z;
  const t = ox * d.x + oy * d.y + oz * d.z; if (t < 0) return -1;
  const d2 = ox * ox + oy * oy + oz * oz - t * t; if (d2 > r * r) return -1;
  const th = Math.sqrt(r * r - d2); const t0 = t - th; return t0 > 0 ? t0 : t + th;
}
function showroomFire({ def, built, origin, dir, pellets }) {
  const points = [];
  const n = def.pelletCount > 1 ? def.pelletCount : 1;
  const spread = def.pelletCount > 1 ? 0.036 : (def.fireMode === 'auto' ? 0.008 : 0.002);
  const right = new T.Vector3().crossVectors(dir, new T.Vector3(0, 1, 0)).normalize();
  const upv = new T.Vector3().crossVectors(right, dir).normalize();
  const showDummy = targetOn && !preview && dummy.visible;
  let hitDummy = false, hitHead = false;
  // 더미 타깃이 보이면 몸통 중앙을 향해 조준 (포즈·회전과 무관하게 사격 테스트 검증)
  const aim = dir.clone();
  if (showDummy) {
    const ax = dummy.position.x - origin.x, ay = 1.14 - origin.y, az2 = dummy.position.z - origin.z;
    const al = Math.hypot(ax, ay, az2) || 1; aim.set(ax / al, ay / al, az2 / al);
  }
  for (let i = 0; i < n; i++) {
    const d = aim.clone();
    if (spread > 0) d.addScaledVector(right, (Math.random() - 0.5) * 2 * spread).addScaledVector(upv, (Math.random() - 0.5) * 2 * spread).normalize();
    let bestT = def.range || 120, kind = null, hitPos = null, part = 'body';
    if (showDummy) {
      const dz = dummy.position.z;
      const spheres = [
        [new T.Vector3(dummy.position.x, 1.58, dz), 0.17, 'head'],
        [new T.Vector3(dummy.position.x, 1.12, dz), 0.26, 'body'],
        [new T.Vector3(dummy.position.x, 0.72, dz), 0.17, 'body'],
      ];
      for (const [c, r, p] of spheres) {
        const tt = raySphere(origin, d, c, r);
        if (tt > 0.05 && tt < bestT) { bestT = tt; kind = 'dummy'; part = p; hitPos = origin.clone().addScaledVector(d, tt); }
      }
    }
    // 지면
    if (d.y < -1e-4) {
      const tg = -origin.y / d.y;
      if (tg > 0.05 && tg < bestT) { bestT = tg; kind = 'ground'; hitPos = origin.clone().addScaledVector(d, tg); }
    }
    if (kind === 'dummy') {
      hitDummy = true; if (part === 'head') hitHead = true;
      points.push(hitPos);
      effects.spawnDust(hitPos, d.clone().multiplyScalar(-1), 0.6);
      effects.spawnSparks(hitPos, new T.Vector3(-d.x * 0.7, 0.5, -d.z * 0.7), 6, [1, 0.9, 0.65]);
      dummyKick = Math.min(1.4, dummyKick + 0.35 + def.recoil * 0.4);
    } else if (kind === 'ground') {
      points.push(hitPos);
      effects.spawnDust(hitPos, new T.Vector3(0, 1, 0), 0.8);
      effects.spawnBulletHole(hitPos, new T.Vector3(0, 1, 0), 0.06);
    } else {
      points.push(origin.clone().addScaledVector(d, Math.min(bestT, 40)));
    }
  }
  if (hitDummy) {
    const hm = $('hitMarkerShow');
    if (hm) { hm.className = 'show' + (hitHead ? '' : ''); clearTimeout(showroomFire._t); showroomFire._t = setTimeout(() => { hm.className = ''; }, 220); }
    window.__WEAPON_LAST_HIT__ = { weapon: def.id, head: hitHead, at: Date.now() };
  } else window.__WEAPON_LAST_HIT__ = { weapon: def.id, head: false, miss: true, at: Date.now() };
  return { points };
}

/* ==================== 총기 선택 ==================== */
async function choose(w) {
  if (!w) return;
  const token = ++serial;
  selected = w; $('loading').hidden = false; $('loading').textContent = `${w.name} 모델 생성 중…`;
  renderList(); updateInfo(w);
  await nextTick();
  if (token !== serial) return;
  try {
    resetFireTest();
    system.equip(w.id, { instant: true });
    spinGroup.rotation.y = 0;
    camPreset = 'orbit'; syncCamButtons();
    frameCurrent();
  } catch (e) {
    console.error('[weapons-showroom]', e);
    $('loading').textContent = '모델을 만들지 못했습니다: ' + (e?.message || e);
    return;
  }
  $('loading').hidden = true;
  syncMeta();
  window.__WEAPON_SHOWROOM_STATE__ = { id: w.id, name: w.name };
}
function syncMeta() {
  const d = selected;
  document.body.classList.toggle('night', false);
}
function syncCamButtons() { for (const b of document.querySelectorAll('[data-cam]')) b.setAttribute('aria-pressed', String(b.dataset.cam === camPreset)); }

/* ==================== 발사 · 장전 테스트 ==================== */
function resetFireTest() {
  firingUntil = 0; nextShotAt = 0; pulseRelease = 0;
  if (testDown) { testDown = false; system?.setTrigger(false); }
}
function startFireTest(ms = 850) {
  if (!system.def) return false;
  sfx.ensure();
  auto = false; pressed('auto', false);
  if (!preview) spinGroup.rotation.y = 0;
  // 더미 타깃 사격 뷰: 총기와 타깃이 한 화면에 들어오는 구도
  if (targetOn && !preview) {
    camPreset = 'fire'; syncCamButtons();
    az = 1.38; el = 0.1; target.set(0.11, 0.92, 1.14); dist = Math.max(2.55, dist);
  }
  firingUntil = performance.now() + ms; nextShotAt = 0;
  window.__WEAPON_FIRING__ = true;
  return true;
}
function startReloadTest() {
  if (!system.def) return false;
  sfx.ensure();
  resetFireTest();
  const cap = system.def.ammo;
  if (system.getState().ammo >= cap) system.setAmmo(Math.max(0, cap - 1));
  const ok = system.startReload();
  window.__WEAPON_RELOADING__ = !!ok;
  return ok;
}
function updateFireTest(now) {
  if (firingUntil > 0 && now < firingUntil) {
    const def = system.def; if (!def) { resetFireTest(); return; }
    const mode = def.fireMode;
    if (mode === 'auto' || mode === 'burst') {
      if (!testDown) { system.setTrigger(true); testDown = true; }
    } else {
      if (now >= nextShotAt) {
        system.setTrigger(true); testDown = true;
        nextShotAt = now + Math.max(55, 60000 / (def.rpm || 300));
        pulseRelease = now + 26;
        window.__WEAPON_FIRING__ = true;
      }
    }
  } else if (firingUntil > 0) {
    resetFireTest(); window.__WEAPON_FIRING__ = false;
  }
  if (pulseRelease > 0 && now >= pulseRelease) { pulseRelease = 0; if (testDown) { system.setTrigger(false); testDown = false; } }
}

/* ==================== 파지 아바타 · 타깃 · 설정 ==================== */
function setPreview(on) {
  preview = !!on;
  if (preview && !rig) {
    rig = createAvatar({ deferOutfit: true });
    rig.setOutfit(presetOutfit('vice'));
    rig.setLOD(3);
    rig.group.position.set(-0.45, 0, 0);
    rig.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(rig.group);
  }
  if (rig) rig.group.visible = preview;
  if (dummy) dummy.visible = targetOn && !preview;
  $('dummyBadge').style.display = (targetOn && !preview) ? '' : 'none';
  system.setMount(preview ? rig.weaponMount : standMount);
  spinGroup.rotation.y = 0;
  resetFireTest();
  camPreset = 'orbit'; syncCamButtons();
  frameCurrent();
  pressed('previewAvatar', preview);
}
function setTarget(on) {
  targetOn = !!on;
  if (dummy) dummy.visible = targetOn && !preview;
  $('dummyBadge').style.display = (targetOn && !preview) ? '' : 'none';
  pressed('target', targetOn);
}
function setSlow(on) {
  slow = !!on; document.body.classList.toggle('slow', slow); pressed('slow', slow);
}
function setAuto(on) {
  auto = !!on; if (auto) { resetFireTest(); } pressed('auto', auto);
}

/* ==================== 입력 ==================== */
function bind() {
  $('search').addEventListener('input', renderList);
  document.querySelectorAll('[data-cam]').forEach((b) => { b.onclick = () => { camPreset = b.dataset.cam; syncCamButtons(); applyPresetAngles(); }; });
  $('fireSemi').onclick = () => { startFireTest(40); };
  $('fireAuto').onclick = () => { startFireTest(1100); };
  $('reloadBtn').onclick = () => { startReloadTest(); };
  $('slow').onclick = () => setSlow(!slow);
  $('sound').onclick = () => { sfx.ensure(); const muted = sfx.setMuted(!sfx.muted); pressed('sound', !muted); $('sound').textContent = muted ? '🔇 사운드 OFF' : '🔊 사운드 ON'; };
  $('previewAvatar').onclick = () => setPreview(!preview);
  $('target').onclick = () => setTarget(!targetOn);
  $('auto').onclick = () => setAuto(!auto);
  $('zoomIn').onclick = () => zoom(0.83); $('zoomOut').onclick = () => zoom(1.22);
  $('full').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch {} };

  const c = $('scene');
  c.addEventListener('pointerdown', (e) => { pointer.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { c.setPointerCapture(e.pointerId); } catch {} pinch = 0; });
  c.addEventListener('pointermove', (e) => {
    if (!pointer.has(e.pointerId)) return;
    const old = pointer.get(e.pointerId); pointer.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointer.size === 2) {
      const a = [...pointer.values()]; const v = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      if (pinch > 0 && v > 0) zoom(pinch / v); pinch = v; return;
    }
    auto = false; pressed('auto', false);
    az -= (e.clientX - old.x) * 0.0075; el = clamp(el + (e.clientY - old.y) * 0.006, -0.35, 1.52);
  });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(k, (e) => { pointer.delete(e.pointerId); pinch = 0; });
  c.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement?.tagName)) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const a = visible(); if (!a.length) return; e.preventDefault();
      let i = a.indexOf(selected); choose(a[(i + (e.key === 'ArrowRight' ? 1 : -1) + a.length) % a.length]);
    } else if (e.key.toLowerCase() === 'r') startReloadTest();
    else if (e.key.toLowerCase() === 'f') startFireTest(40);
    else if (e.key.toLowerCase() === 's') { setSlow(!slow); pressed('slow', slow); }
    else if (e.key === ' ') { e.preventDefault(); startFireTest(1100); }
  });
}

/* ==================== 시작 ==================== */
function start() {
  $('gate').hidden = true; $('showroom').hidden = false;
  stage = $('stage');
  try {
    initScene();
    sfx = new WeaponSfx();
    effects = createWeaponEffects(scene, {});
    system = createWeaponSystem({ scene, camera, mount: standMount, effects, sfx, onFire: showroomFire, autoReload: true, groundAt: () => 0 });
    resize(); new ResizeObserver(resize).observe(stage);
    renderFilters(); renderList(); updateInfo(selected); bind();
    choose(selected);
    window.requestAnimationFrame(frame);
  } catch (e) {
    console.error(e);
    $('showroom').hidden = true; $('gate').hidden = false;
    $('gateStatus').textContent = '3D 그래픽을 시작하지 못했습니다. WebGL 지원 브라우저에서 열어 주세요.';
  }
}

function frame(t) {
  let rawDt = Math.min(0.05, Math.max(0.001, (t - (prev || t)) / 1000)); prev = t;
  if (paused) rawDt = 0;
  const dt = rawDt * (slow ? 0.25 : 1);
  if (!paused) updateFireTest(performance.now());
  if (system) system.update(dt);
  if (rig && preview) rig.update(dt, { hold: system.getHold(), moving: false, running: false, onGround: true, vy: 0, speed: 0, phase: t * 0.001, facingYaw: 0 });
  effects?.update(dt);
  if (auto && !preview) spinGroup.rotation.y += rawDt * 0.62;
  dummyKick = Math.max(0, dummyKick - rawDt * 5.5);
  if (dummy) { dummy.rotation.x = -dummyKick * 0.24; }
  viewCamera();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ==================== 디버그 API (검증·검수용) ==================== */
window.__weaponShowroom = {
  ready: false,
  choose: (id) => choose(WEAPON_BY_ID[id]),
  setSlow, setAuto, setPreview, setTarget, setPaused: (v) => { paused = !!v; },
  startFireTest, startReloadTest, resetFireTest,
  setCamera: (preset, azv, elv, dz) => { camPreset = preset || camPreset; applyPresetAngles(); if (azv !== undefined) az = azv; if (elv !== undefined) el = elv; if (dz !== undefined) dist = dz; syncCamButtons(); },
  getState: () => ({
    weapon: system?.getState(), selected: selected?.id, cam: { az: +az.toFixed(2), el: +el.toFixed(2), dist: +dist.toFixed(2), preset: camPreset },
    slow, auto, preview, targetOn, effects: effects?.stats(), errors: window.__WEAPON_SHOWROOM_ERRORS__.slice(),
  }),
  get system() { return system; }, get effects() { return effects; }, get sfx() { return sfx; }, get scene() { return scene; }, get camera() { return camera; },
  get dummy() { return dummy; }, get rig() { return rig; },
};

(async () => {
  try {
    const role = await testerStatus();
    if (role?.allowed === true) { start(); window.__weaponShowroom.ready = true; }
    else $('gateStatus').textContent = 'Tester 또는 Developer 권한이 있는 계정만 이용할 수 있습니다.';
  } catch (e) { $('gateStatus').textContent = testerError(e); }
})();

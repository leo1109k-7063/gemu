// 🧍 NPC · 인물 에셋 테스트 쇼룸 — 인물 V4(눈꺼풀 모프·8개 두개골·IK 보행·LOD3/2/1) · 의상 전체 카탈로그 · 동작/전투/무기 파지 미리보기
import * as T from '../landing/vendor/three.module.min.js';
import { testerStatus, testerError } from '../tester-api.js?v=63';
import { createAvatar, AVATAR_PRESETS } from '../seoul-realistic/avatar.js?v=20261228human4fix3';
import {
  SKIN_TONES, HAIR_COLORS, TOPS, BOTTOMS, SHOES, HAIRS, ACCESSORIES, ACC_BY_ID,
  TOP_BY_ID, BOTTOM_BY_ID, SHOE_BY_ID, HAIR_BY_ID,
  presetOutfit, randomOutfit, outfitSummary, mulberry32,
} from '../seoul-realistic/wardrobe.js?v=20261224npc1';
import { WEAPONS, WEAPON_CATEGORIES, CATEGORY_BY_ID } from '../seoul-realistic/weapons-catalog.js?v=20261228human4fix3';
import { createWeaponEffects, createWeaponSystem, WeaponSfx } from '../seoul-realistic/weapons-motion.js?v=20261228human4fix3';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;

window.__NPC_SHOWROOM_ERRORS__ = [];
window.addEventListener('error', (e) => window.__NPC_SHOWROOM_ERRORS__.push(String(e.message || e.error || e)));
window.addEventListener('unhandledrejection', (e) => window.__NPC_SHOWROOM_ERRORS__.push(String(e.reason?.message || e.reason || e)));

let renderer, scene, camera, stage, ground, key, fill, hemi, rim;
let rig, effects, sfx, weaponSystem;
let outfit = presetOutfit('vice');
let lod = 3, motion = 'idle', wireOn = false, autoRot = false, lightName = 'day', camPreset = 'full';
let phase = 0, hurt = 0, deadT = 0, deadKind = null, motionT = 0, nextHitAt = 0, nextArcAt = 0;
let az = 0.5, el = 0.12, dist = 3.6, target = new T.Vector3(0, 0.95, 0);
let prev = 0, ready = false, statsDirty = true;
const pointer = new Map(); let pinch = 0;
const wireMat = new T.MeshBasicMaterial({ color: 0x7fd6ff, wireframe: true });
const tmpV = new T.Vector3();

/* ==================== 목록 채우기 ==================== */
function opt(sel, value, label) { const o = document.createElement('option'); o.value = value; o.textContent = label; sel.append(o); }
function buildControls() {
  const pg = $('presets'); pg.replaceChildren();
  for (const p of AVATAR_PRESETS) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.preset = p.id; b.textContent = p.name;
    b.title = p.desc; b.onclick = () => setPreset(p.id); pg.append(b);
  }
  const rnd = document.createElement('button'); rnd.type = 'button'; rnd.className = 'random'; rnd.id = 'btnRandomOutfit'; rnd.textContent = '🎲 랜덤 코디';
  rnd.onclick = () => randomize(); pg.append(rnd);

  const sSkin = $('selSkin'); for (const s of SKIN_TONES) opt(sSkin, s.id, s.name);
  const sHair = $('selHair'); for (const h of HAIRS) opt(sHair, h.id, h.name);
  const sHC = $('selHairColor'); for (const c of HAIR_COLORS) opt(sHC, String(c), '#' + c.toString(16).padStart(6, '0'));
  const sTop = $('selTop'); for (const t of TOPS) opt(sTop, t.id, t.name);
  const sBot = $('selBottom'); for (const b of BOTTOMS) opt(sBot, b.id, b.name);
  const sSho = $('selShoes'); for (const s of SHOES) opt(sSho, s.id, s.name);
  sSkin.onchange = () => partChange('skin', sSkin.value);
  sHair.onchange = () => partChange('hair', sHair.value);
  sHC.onchange = () => partChange('hairColor', +sHC.value);
  $('selFrame').onchange = () => partChange('frame', $('selFrame').value);
  sTop.onchange = () => partChange('top', sTop.value);
  sBot.onchange = () => partChange('bottom', sBot.value);
  sSho.onchange = () => partChange('shoes', sSho.value);

  const al = $('accList'); al.replaceChildren();
  for (const a of ACCESSORIES) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.acc = a.id; b.textContent = a.name; b.setAttribute('aria-pressed', 'false');
    b.onclick = () => toggleAccessory(a.id); al.append(b);
  }

  document.querySelectorAll('#lodRow button').forEach((b) => { b.onclick = () => setLOD(+b.dataset.lod); });
  document.querySelectorAll('[data-cam]').forEach((b) => { b.onclick = () => setCam(b.dataset.cam); });
  document.querySelectorAll('[data-motion]').forEach((b) => { b.onclick = () => setMotion(b.dataset.motion); });
  $('wire').onclick = () => setWire(!wireOn);
  $('auto').onclick = () => { autoRot = !autoRot; $('auto').setAttribute('aria-pressed', String(autoRot)); };
  $('lightDay').onclick = () => setLight('day');
  $('lightEve').onclick = () => setLight('eve');
  $('lightNight').onclick = () => setLight('night');
  $('zoomIn').onclick = () => zoom(0.83); $('zoomOut').onclick = () => zoom(1.22);
  $('full').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch {} };

  // 무기 파지 선택
  const ws = $('weaponSel'); ws.replaceChildren(); opt(ws, '', '없음 (맨손)');
  for (const c of WEAPON_CATEGORIES) {
    if (c.id === 'fist') continue;
    const og = document.createElement('optgroup'); og.label = `${c.icon} ${c.ko}`;
    for (const w of WEAPONS.filter((x) => x.cat === c.id)) { const o = document.createElement('option'); o.value = w.id; o.textContent = `${w.name} (${w.en})`; og.append(o); }
    ws.append(og);
  }
  ws.onchange = () => { weaponSystem.equip(ws.value || null); };

  // 캔버스 드래그 회전
  const c = $('scene');
  c.addEventListener('pointerdown', (e) => { pointer.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { c.setPointerCapture(e.pointerId); } catch {} pinch = 0; });
  c.addEventListener('pointermove', (e) => {
    if (!pointer.has(e.pointerId)) return;
    const old = pointer.get(e.pointerId); pointer.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointer.size === 2) {
      const a = [...pointer.values()]; const v = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      if (pinch > 0 && v > 0) zoom(pinch / v); pinch = v; return;
    }
    autoRot = false; $('auto').setAttribute('aria-pressed', 'false');
    az -= (e.clientX - old.x) * 0.0075; el = clamp(el + (e.clientY - old.y) * 0.006, -0.3, 1.45);
  });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(k, (e) => { pointer.delete(e.pointerId); pinch = 0; });
  c.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(document.activeElement?.tagName)) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const i = AVATAR_PRESETS.findIndex((p) => p.id === outfit.preset); const n = AVATAR_PRESETS.length;
      setPreset(AVATAR_PRESETS[((i < 0 ? 0 : i) + (e.key === 'ArrowRight' ? 1 : -1) + n) % n].id);
    } else if (e.key.toLowerCase() === 'r') randomize();
  });
}

/* ==================== 외형 조작 ==================== */
function cloneOutfit(o) {
  return { ...o, hair: { ...o.hair }, top: { ...o.top }, bottom: { ...o.bottom }, shoes: { ...o.shoes }, accessories: o.accessories.map((a) => ({ ...a })) };
}
function partChange(part, value) {
  const o = cloneOutfit(outfit);
  delete o.preset;
  if (part === 'skin') o.skin = value;
  else if (part === 'hair') { const d = HAIR_BY_ID[value]; o.hair.style = d.id; o.hair.name = d.name; }
  else if (part === 'hairColor') o.hair.color = value;
  else if (part === 'frame') { o.frame = value; o.height = value === 'f' ? Math.min(o.height, 1.72) : Math.max(o.height, 1.72); }
  else if (part === 'top') {
    const d = TOP_BY_ID[value]; const fab = d.fabrics[0]; const col = (fab === 'sunset' || fab === 'hawaiian') ? 0xffffff : d.colors[0];
    o.top = { id: d.id, name: d.name, sleeve: d.sleeve, color: col, fabric: fab, accent: d.accent ?? 0xffffff, inner: d.inner ? d.inner[0] : null, tie: !!d.tie, tieColor: 0x2a1f2a };
  } else if (part === 'bottom') {
    const d = BOTTOM_BY_ID[value]; const fab = d.fabrics[0];
    o.bottom = { id: d.id, name: d.name, len: d.len, kind: d.kind, color: fab === 'camo' ? 0xffffff : d.colors[0], fabric: fab };
  } else if (part === 'shoes') {
    const d = SHOE_BY_ID[value];
    o.shoes = { id: d.id, name: d.name, color: d.colors[0], sole: d.sole[0], accent: d.accent[0] };
  }
  outfit = o; applyOutfit();
}
function toggleAccessory(id) {
  const def = ACC_BY_ID[id]; if (!def) return;
  const o = cloneOutfit(outfit); delete o.preset;
  const has = o.accessories.findIndex((a) => a.id === id);
  if (has >= 0) o.accessories.splice(has, 1);
  else {
    const sameSlot = o.accessories.findIndex((a) => a.slot === def.slot);
    if (sameSlot >= 0) o.accessories.splice(sameSlot, 1);
    o.accessories.push({ id: def.id, name: def.name, slot: def.slot, color: def.colors[0], lens: def.lens });
  }
  outfit = o; applyOutfit();
}
function setPreset(id) {
  outfit = presetOutfit(id); motion = 'idle'; resetMotionState(); applyOutfit();
}
function randomize() {
  const rng = mulberry32((Date.now() & 0x7fffffff) ^ (Math.random() * 1e9 | 0));
  outfit = randomOutfit(rng); delete outfit.preset; motion = 'idle'; resetMotionState(); applyOutfit();
}
function applyOutfit() {
  rig.setOutfit(outfit);
  rig.setLOD(lod);
  $('weaponSel').value = '';
  weaponSystem.equip(null);
  applyWire();
  syncControls(); updateInfo(); statsDirty = true;
}
function syncControls() {
  for (const b of $('presets').children) if (b.dataset.preset) b.setAttribute('aria-pressed', String(b.dataset.preset === outfit.preset));
  $('selSkin').value = outfit.skin; $('selHair').value = outfit.hair.style; $('selHairColor').value = String(outfit.hair.color);
  $('selFrame').value = outfit.frame; $('selTop').value = outfit.top.id; $('selBottom').value = outfit.bottom.id; $('selShoes').value = outfit.shoes.id;
  for (const b of $('accList').children) b.setAttribute('aria-pressed', String(outfit.accessories.some((a) => a.id === b.dataset.acc)));
  for (const b of $('lodRow').children) b.setAttribute('aria-pressed', String(+b.dataset.lod === lod));
  for (const b of document.querySelectorAll('[data-motion]')) b.setAttribute('aria-pressed', String(b.dataset.motion === motion));
}
function updateInfo() {
  $('outfitTitle').textContent = outfit.top.name + ' · ' + outfit.bottom.name;
  $('outfitDesc').textContent = outfitSummary(outfit);
  $('infoBody').textContent = `${outfit.height}m · ${outfit.build === 'slim' ? '슬림' : outfit.build === 'sturdy' ? '건장' : '보통'} · ${outfit.frame === 'f' ? '여성' : '남성'} 프레임`;
  $('infoSkin').textContent = (SKIN_TONES.find((s) => s.id === outfit.skin)?.name || outfit.skin);
  $('infoHair').textContent = `${outfit.hair.name} (#${(outfit.hair.color >>> 0).toString(16).padStart(6, '0')})`;
  $('infoAcc').textContent = outfit.accessories.length ? outfit.accessories.map((a) => a.name).join(', ') : '없음';
  $('infoOutfit').textContent = `${outfit.top.name}(${outfit.top.fabric}) · ${outfit.bottom.name}(${outfit.bottom.fabric}) · ${outfit.shoes.name}`;
}

/* ==================== LOD · 와이어 · 조명 ==================== */
function setLOD(n) {
  lod = n; rig.setLOD(lod); applyWire(); syncControls(); statsDirty = true;
  $('lodLabel').textContent = 'LOD' + lod;
}
function isVisible(o) { let p = o; while (p) { if (p.visible === false) return false; p = p.parent; } return true; }
function applyWire() {
  rig.group.traverse((o) => {
    if (!o.isMesh) return;
    if (wireOn) { if (!o.userData._wOrig) o.userData._wOrig = o.material; o.material = wireMat; }
    else if (o.userData._wOrig) { o.material = o.userData._wOrig; o.userData._wOrig = null; }
  });
}
function setWire(v) { wireOn = !!v; $('wire').setAttribute('aria-pressed', String(wireOn)); applyWire(); }
const LIGHTS = {
  day: { bg: 0xc7ced6, ground: 0x9aa4b0, hemi: 1.6, hemSky: 0xffffff, hemGnd: 0x788799, key: 3.4, keyCol: 0xfff6e6, fill: 1.9, fillCol: 0xcddfff, rim: 1.1, exp: 1.08, night: false },
  eve: { bg: 0xc79a7c, ground: 0x8a7a70, hemi: 1.15, hemSky: 0xffd9b8, hemGnd: 0x5a4a58, key: 3.0, keyCol: 0xffb070, fill: 1.1, fillCol: 0x8899cc, rim: 1.6, exp: 1.03, night: false },
  night: { bg: 0x121a26, ground: 0x2c3644, hemi: 0.55, hemSky: 0x8098d0, hemGnd: 0x202838, key: 1.7, keyCol: 0x9fb4ff, fill: 0.75, fillCol: 0x4f63a0, rim: 0.9, exp: 0.96, night: true },
};
function setLight(name) {
  lightName = name; const L = LIGHTS[name] || LIGHTS.day;
  scene.background = new T.Color(L.bg); ground.material.color = new T.Color(L.ground);
  hemi.intensity = L.hemi; hemi.color = new T.Color(L.hemSky); hemi.groundColor = new T.Color(L.hemGnd);
  key.intensity = L.key; key.color = new T.Color(L.keyCol);
  fill.intensity = L.fill; fill.color = new T.Color(L.fillCol);
  rim.intensity = L.rim;
  renderer.toneMappingExposure = L.exp;
  document.body.classList.toggle('theme-night', !!L.night);
  for (const id of ['lightDay', 'lightEve', 'lightNight']) $(id).setAttribute('aria-pressed', String(id === 'light' + name[0].toUpperCase() + name.slice(1)));
}

/* ==================== 동작 테스트 ==================== */
function resetMotionState() { phase = 0; hurt = 0; deadT = 0; deadKind = null; motionT = 0; nextHitAt = 0; nextArcAt = 0; statsDirty = true; }
function setMotion(name) {
  motion = name; resetMotionState(); syncControls();
  $('animBadge').textContent = { idle: '대기', walk: '걷기', run: '달리기', jump: '점프', phone: '전화', hit: '💥 피격(혈흔·넉백)', dead: '☠️ 사망(쓰러짐)', stun: '⚡ 기절(스턴건)' }[name] || name;
  if (name === 'hit') { nextHitAt = 0; }
  if (name === 'dead') { spawnHitFx(true); hurt = 0.8; }
  if (name === 'stun') { sfx.zap(); }
}
function spawnHitFx(kill = false) {
  effects.spawnBlood(tmpV.set(0, 1.28, 0.05), new T.Vector3(0, 0.45, 1), kill ? 18 : 12, kill ? 1.4 : 1.1);
  effects.spawnBloodDecal(0.05, 0, 0.65 + Math.random() * 0.3, kill ? 1.5 : 0.95, 0);
  sfx.hitFlesh(); sfx.hitMarker(kill, false);
}
function zoom(k) { dist = clamp(dist * k, 0.22, 9); }

/* ==================== 카메라 ==================== */
function setCam(p) {
  camPreset = p; syncCam();
  if (p === 'full') { target.set(0, 0.95, 0); dist = 3.55; az = 0.35; el = 0.1; }
  else if (p === 'face') { target.set(0, 1.6, 0.03); dist = 0.5; az = 0; el = 0.02; }
  else if (p === 'faceSide') { target.set(0, 1.6, 0.03); dist = 0.5; az = Math.PI / 2; el = 0.02; }
  else if (p === 'upper') { target.set(0, 1.36, 0.02); dist = 1.3; az = 0.22; el = 0.05; }
  else if (p === 'back') { target.set(0, 1.05, 0); dist = 2.5; az = Math.PI; el = 0.12; }
  else if (p === 'shoes') { target.set(0, 0.13, 0.06); dist = 0.95; az = 0.45; el = 0.22; }
}
function syncCam() { for (const b of document.querySelectorAll('[data-cam]')) b.setAttribute('aria-pressed', String(b.dataset.cam === camPreset)); }
function viewCamera() {
  camera.position.set(target.x + Math.sin(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, target.z + Math.cos(az) * Math.cos(el) * dist);
  camera.lookAt(target);
}
function resize() {
  const r = stage.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return;
  renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
}

/* ==================== 통계 ==================== */
function computeStats() {
  let tris = 0, verts = 0, meshes = 0;
  rig.group.traverse((o) => {
    if (!o.isMesh || !isVisible(o)) return;
    meshes++;
    const g = o.geometry; const p = g.attributes.position; if (!p) return;
    verts += p.count; tris += (g.index ? g.index.count : p.count) / 3;
  });
  return { tris: Math.round(tris), verts, meshes };
}
function updateStats() {
  const s = computeStats();
  $('triCount').textContent = s.tris.toLocaleString('ko-KR'); $('vtxCount').textContent = s.verts.toLocaleString('ko-KR'); $('meshCount').textContent = s.meshes;
  $('triOverlay').textContent = s.tris.toLocaleString('ko-KR'); $('vtxOverlay').textContent = s.verts.toLocaleString('ko-KR');
  window.__NPC_LAST_STATS__ = { ...s, lod };
}

/* ==================== 씬 ==================== */
function initScene() {
  renderer = new T.WebGLRenderer({ canvas: $('scene'), antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMappingExposure = 1.08;
  scene = new T.Scene(); scene.background = new T.Color(0xc7ced6);
  camera = new T.PerspectiveCamera(40, 1, 0.03, 80);

  const room = new T.Scene(); room.background = new T.Color(0x7d8794);
  const panelMat = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide });
  for (const [x, y, z, w, h, rx, ry] of [[0, 6, 0, 8, 8, Math.PI / 2, 0], [-6, 2, 4, 6, 4, 0, Math.PI / 2], [5, 2, -2, 7, 3, 0, -Math.PI / 2], [0, 3, -6, 7, 3, 0, 0]]) {
    const o = new T.Mesh(new T.PlaneGeometry(w, h), panelMat); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); room.add(o);
  }
  const pmrem = new T.PMREMGenerator(renderer); const env = pmrem.fromScene(room, 0.04); scene.environment = env.texture; pmrem.dispose();
  room.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); panelMat.dispose();

  ground = new T.Mesh(new T.CircleGeometry(9, 48), new T.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.88, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0; ground.receiveShadow = true; scene.add(ground);
  const ring = new T.Mesh(new T.RingGeometry(0.32, 0.36, 48), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.005; scene.add(ring);

  hemi = new T.HemisphereLight(0xffffff, 0x788799, 1.6); scene.add(hemi);
  key = new T.DirectionalLight(0xfff6e6, 3.4); key.position.set(2.4, 4.2, 3.2); key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536); Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.6, bottom: -0.6, near: 0.1, far: 16 });
  key.shadow.normalBias = 0.022; key.shadow.bias = -0.0002; scene.add(key);
  fill = new T.DirectionalLight(0xcddfff, 1.9); fill.position.set(-3.5, 2.6, -2.6); scene.add(fill);
  rim = new T.DirectionalLight(0xffd9b0, 1.1); rim.position.set(0.5, 2.4, -4); scene.add(rim);
}

/* ==================== 프레임 루프 ==================== */
function frame(t) {
  const dt = Math.min(0.05, Math.max(0.001, (t - (prev || t)) / 1000)); prev = t;
  motionT += dt;
  // 동작별 상태 진행
  if (motion === 'hit') {
    hurt = Math.max(0, hurt - dt * 1.6);
    if (t * 1000 >= nextHitAt) {
      nextHitAt = t * 1000 + 1400; hurt = 1;
      spawnHitFx(false);
      // 넉백 미는 느낌: 아바타 위치 미세 이동
      rig.group.position.z = 0; rig.group.rotation.x = 0;
    }
  } else if (motion === 'dead') {
    if (deadT < 1) deadT = Math.min(1, deadT + dt / 0.5);
    deadKind = 'shot'; hurt = Math.max(0, hurt - dt * 1.8);
  } else if (motion === 'stun') {
    if (deadT < 1) deadT = Math.min(1, deadT + dt / 0.32);
    deadKind = 'stun';
    if (t * 1000 >= nextArcAt) {
      nextArcAt = t * 1000 + 130;
      for (let k = 0; k < 2; k++) {
        const a = Math.random() * TAU, r = 0.28 + Math.random() * 0.12;
        effects.spawnArc(tmpV.set(Math.cos(a) * r, 0.55 + Math.random() * 0.6, Math.sin(a) * r), new T.Vector3(-Math.cos(a) * r, 0.55 + Math.random() * 0.6, -Math.sin(a) * r), { color: 0x8fe6ff, life: 0.15, jitter: 0.24 });
      }
      effects.spawnSparks(new T.Vector3(0, 1.0, 0), new T.Vector3(0, 0.6, 0), 5, [0.6, 0.85, 1]);
    }
  } else {
    hurt = 0; deadT = 0; deadKind = null;
  }
  phase += dt * (motion === 'run' ? 12.2 : motion === 'walk' ? 8.6 : motion === 'idle' ? 0.5 : 0.5);

  if (weaponSystem) weaponSystem.update(dt);
  const m = {
    phase, moving: motion === 'walk' || motion === 'run', running: motion === 'run',
    onGround: motion !== 'jump', vy: motion === 'jump' ? 5 : 0,
    speed: motion === 'run' ? 11 : motion === 'walk' ? 1.5 : 0, facingYaw: 0,
    phone: motion === 'phone', deadT, deadKind, stun: motion === 'stun', hurt: motion === 'hit' ? hurt : 0,
    hold: weaponSystem ? weaponSystem.getHold() : null,
  };
  rig.update(dt, m);
  effects.update(dt);
  if (autoRot) az += dt * 0.45;
  if (statsDirty) { statsDirty = false; updateStats(); }
  viewCamera();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ==================== 시작 ==================== */
function start() {
  $('gate').hidden = true; $('showroom').hidden = false; stage = $('stage');
  try {
    initScene();
    sfx = new WeaponSfx(); sfx.setMuted(true);
    effects = createWeaponEffects(scene, {});
    rig = createAvatar({ deferOutfit: true });
    rig.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(rig.group);
    sfx.setMuted(false); sfx.setVolume(0.35);
    weaponSystem = createWeaponSystem({ scene, camera, mount: rig.weaponMount, effects, sfx, autoReload: false, onFire: () => null });
    rig.setOutfit(outfit); rig.setLOD(lod);
    buildControls(); setLight('day'); setCam('full'); setMotion('idle'); syncControls(); updateInfo(); updateStats();
    resize(); new ResizeObserver(resize).observe(stage);
    prev = performance.now();
    requestAnimationFrame(frame);
    window.__npcShowroom.ready = true;
  } catch (e) {
    console.error(e);
    $('showroom').hidden = true; $('gate').hidden = false;
    $('gateStatus').textContent = '3D 그래픽을 시작하지 못했습니다. WebGL 지원 브라우저에서 열어 주세요.';
  }
}

window.__npcShowroom = {
  ready: false,
  setPreset, randomize, partChange, toggleAccessory, setLOD, setMotion, setCam, setLight, setWire,
  equipWeapon: (id) => { $('weaponSel').value = id || ''; weaponSystem.equip(id || null); },
  setOutfit: (o) => { outfit = o; applyOutfit(); },
  setCamera: (azv, elv, dz, ty) => { if (azv !== undefined) az = azv; if (elv !== undefined) el = elv; if (dz !== undefined) dist = dz; if (ty !== undefined) target.set(0, ty, 0.02); },
  getState: () => ({
    outfit: { preset: outfit.preset || null, skin: outfit.skin, hair: outfit.hair.style, hairColor: outfit.hair.color, top: outfit.top.id, bottom: outfit.bottom.id, shoes: outfit.shoes.id, accessories: outfit.accessories.map((a) => a.id), height: outfit.height, frame: outfit.frame, build: outfit.build },
    lod, motion, wire: wireOn, autoRot, light: lightName, cam: { preset: camPreset, az: +az.toFixed(2), el: +el.toFixed(2), dist: +dist.toFixed(2) },
    stats: window.__NPC_LAST_STATS__ || computeStats(), weapon: weaponSystem?.getState(),
    errors: window.__NPC_SHOWROOM_ERRORS__.slice(),
  }),
  get rig() { return rig; }, get scene() { return scene; }, get camera() { return camera; }, get effects() { return effects; }, get sfx() { return sfx; }, get weaponSystem() { return weaponSystem; },
};

(async () => {
  try {
    const role = await testerStatus();
    if (role?.allowed === true) start();
    else $('gateStatus').textContent = 'Tester 또는 Developer 권한이 있는 계정만 이용할 수 있습니다.';
  } catch (e) { $('gateStatus').textContent = testerError(e); }
})();

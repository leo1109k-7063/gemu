// 🌊 부산 3D 오픈월드 — 진입점 (게이트 · 부팅 · UI · 미니맵 · 전체지도 · 시간대 · 외형 · 차량 · 총기/스코프)
// 서울 맵(seoul-realistic)의 검증된 아바타·무기·차량·스코프 모듈을 그대로 재사용하고, 지리·랜드마크·건물은 부산 전용으로 새로 구축했다.
import * as T from '../landing/vendor/three.module.min.js';
import { testerStatus, testerError } from '../tester-api.js?v=63';
import { getSession, getBankToken } from '../game-api.js?v=20261208bank1';
import { createBusanNet, BUSAN_CHANNEL, BUSAN_WORLD_ID } from './multi.js?v=20261231busan8';
import { createBusanPeerRenderer } from './multi-peers.js?v=20270101motion1';
import {
  landmarks, landmarkById, districts, beaches, parks, bridges, WORLD_HALF, inLand, isWater, beachAt, parkAt, clamp, EYE_HEIGHT, waterClass,
} from './map.js?v=20261231busan8';
import { createWorld, TIME_PRESETS } from './world.js?v=20270101traffic2';
import { createAvatar, AVATAR_PRESETS } from '../seoul-realistic/avatar.js?v=20270101motion1';
import { createControls } from '../seoul-realistic/controls.js?v=20270101traffic2';
import { createNPCs } from './npcs.js?v=20270101motion1';
import { randomOutfit, outfitSummary, catalogStats, presetOutfit } from '../seoul-realistic/wardrobe.js?v=20261224npc1';
import { WEAPONS, WEAPON_BY_ID, WEAPON_CATEGORIES, CATEGORY_BY_ID, weaponsByCategory, weaponCategoryStats, FIRE_MODE_LABEL, RELOAD_MODE_LABEL } from '../seoul-realistic/weapons-catalog.js?v=20261228human4fix3';
import { createWeaponEffects, createWeaponSystem, WeaponSfx } from '../seoul-realistic/weapons-motion.js?v=20261231busan8';
import { createCombat } from '../seoul-realistic/combat.js?v=20261230gta1';
import { createDriveSystem } from '../seoul-realistic/drive.js?v=20270101traffic2';
import { createFistSystem } from './fist.js?v=20261231busan8';
import { createScopeSystem } from '../seoul-realistic/scope.js?v=20261230gta1';
import { getPhysics, formatSpecLine, specCard, MISSING_SPECS, PHYSICS_TABLE, R7_MATCH } from '../seoul-realistic/vehicle-physics.js?v=20261230gta1';
import { CATS as VEH_CATS } from '../vehicles/data.js?v=20261229cars6';

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const MAP_SPAN = WORLD_HALF;

window.__BUSAN_REAL_ERRORS__ = []; window.__SEOUL_REAL_ERRORS__ = window.__BUSAN_REAL_ERRORS__;
window.addEventListener('error', (e) => {
  window.__BUSAN_REAL_ERRORS__.push(String(e.message || e.error || e));
  const t = $('loadText');
  if (t && !window.__busanRealistic?.ready) t.textContent = '오류: ' + (e.message || e.error);
});
window.addEventListener('unhandledrejection', (e) => {
  window.__BUSAN_REAL_ERRORS__.push(String(e.reason?.message || e.reason || e));
});

function toast(msg, ms = 1800) {
  const t = $('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

/* ==================== 권한 게이트 (멀티플레이 전용 · 로그인 + Tester/Developer + 실시간 서버 연결 필수) ==================== */
async function checkGate() {
  if (checkGate._busy) return;
  checkGate._busy = true;
  const gate = $('gate'), status = $('gateStatus'), retry = $('gateRetry');
  if (retry) retry.hidden = true;
  gate.hidden = false; gate.classList.remove('hide');
  const setState = (state, text) => { gate.dataset.state = state; status.textContent = text; };
  try {
    setState('checking', '권한 확인 중…');
    const session = getSession();
    const token = getBankToken();
    if (!session || !session.id || !token) {
      setState('login', '로그인이 필요합니다. 홈에서 로그인한 뒤 다시 시도해 주세요. (부산 3D 오픈월드는 멀티플레이 전용입니다)');
      checkGate._busy = false;
      return;
    }
    let role;
    try {
      role = await testerStatus();
    } catch (e) {
      setState('error', testerError(e));
      if (retry) retry.hidden = false;
      checkGate._busy = false;
      return;
    }
    if (!(role && role.allowed === true)) {
      setState('denied', 'Tester 또는 Developer 권한이 있는 계정만 이용할 수 있습니다. (부산 3D 오픈월드는 멀티플레이 전용입니다)');
      checkGate._busy = false;
      return;
    }
    setState('connecting', '실시간 멀티 서버에 연결하는 중…');
    const net = createBusanNet({ role });
    try {
      await net.connect();
    } catch (e) {
      try { net.disconnect(); } catch (_) {}
      setState('error', '실시간 멀티 서버에 연결하지 못했습니다. 부산 3D 오픈월드는 멀티플레이 전용이라 서버에 연결되어야 시작할 수 있어요. 잠시 후 다시 시도해 주세요.');
      if (retry) retry.hidden = false;
      checkGate._busy = false;
      return;
    }
    window.__BUSAN_NET__ = net;
    window.__BUSAN_NET_ROLE__ = role;
    gate.classList.add('hide'); gate.hidden = true;
    checkGate._busy = false;
    start(net);
  } catch (e) {
    setState('error', testerError(e));
    if (retry) retry.hidden = false;
    checkGate._busy = false;
  }
}
$('gateRetry')?.addEventListener('click', () => checkGate());

/* ==================== 미니맵 베이스 페인팅 ==================== */
// ★ busan8: 27,099개 도로를 매 부팅마다 캔버스로 스트로크하던 비용 제거 — 도로·랜드마크 레이어는
//   오프라인 렌더 PNG(minimap-roads.png)를 1회 로드해 합성하고, DEM 수마스크·해안선·해변·공원만 벡터로 그린다.
function paintMapBase(world) {
  const S = 1200;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const k = S / (MAP_SPAN * 2);
  const mx = (wx) => (wx + MAP_SPAN) * k, mz = (wz) => (wz + MAP_SPAN) * k;
  // 바다 배경
  x.fillStyle = '#28618f'; x.fillRect(0, 0, S, S);
  // DEM 수마스크 (육지=녹지 / 바다=파랑)
  try {
    const im = x.getImageData(0, 0, S, S);
    for (let j = 0; j < S; j += 2) for (let i = 0; i < S; i += 2) {
      const wet = waterClass((i / S - .5) * 2 * MAP_SPAN, (j / S - .5) * 2 * MAP_SPAN) !== 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const a = ((j + dy) * S + i + dx) * 4;
        im.data[a] = wet ? 40 : 63; im.data[a + 1] = wet ? 97 : 106; im.data[a + 2] = wet ? 143 : 80; im.data[a + 3] = 255;
      }
    }
    x.putImageData(im, 0, 0);
  } catch (e) { /* ignore */ }
  const drawPoly = (pts, fill) => {
    x.beginPath();
    pts.forEach(([wx, wz], i) => { if (i === 0) x.moveTo(mx(wx), mz(wz)); else x.lineTo(mx(wx), mz(wz)); });
    x.closePath(); x.fillStyle = fill; x.fill();
  };
  const { landPoly, islands, riverPolys } = world._mapRefs || {};
  if (landPoly) {
    drawPoly(landPoly, '#3f6a50');
    for (const is of islands || []) drawPoly(is, '#3f6a50');
    for (const rp of riverPolys || []) drawPoly(rp, '#3a7ab0');
  }
  for (const b of beaches) drawPoly(b.pts, '#f0dca0');
  for (const p of parks) drawPoly(p.pts, '#4d8560');
  for (const d of districts) {
    const g = x.createRadialGradient(mx(d.x), mz(d.z), 10, mx(d.x), mz(d.z), Math.max(d.rx, d.rz) * k);
    g.addColorStop(0, 'rgba(120,150,180,0.16)'); g.addColorStop(1, 'rgba(120,150,180,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(mx(d.x), mz(d.z), d.rx * k, d.rz * k, 0, 0, Math.PI * 2); x.fill();
  }
  const finishDots = () => {
    for (const l of landmarks) {
      const lx = mx(l.x), lz = mz(l.z);
      x.beginPath(); x.arc(lx, lz, 7, 0, Math.PI * 2); x.fillStyle = '#20140c'; x.fill();
      x.beginPath(); x.arc(lx, lz, 4.4, 0, Math.PI * 2); x.fillStyle = '#ff9a5c'; x.fill();
    }
    return c;
  };
  return new Promise((resolve) => {
    let done = false; const fin = () => { if (done) return; done = true; resolve(finishDots()); };
    try {
      const img = new Image();
      img.onload = () => { try { x.drawImage(img, 0, 0, S, S); } catch (e) {} fin(); };
      img.onerror = fin;
      img.src = '../assets/data/busan/minimap-roads.png?v=20261231busan8';
      if (img.decode) img.decode().then(() => { try { x.drawImage(img, 0, 0, S, S); } catch (e) {} fin(); }).catch(() => {});
    } catch (e) { fin(); }
  });
}

/* ==================== 부팅 ==================== */
async function start(net = null) {
  const loadText = $('loadText'), loadBar = $('loadBar');
  const setLoading = (text, frac) => { if (loadText) loadText.textContent = text; if (loadBar) loadBar.style.width = `${Math.round(frac * 100)}%`; };
  try {
    setLoading('부산 7km 해안선과 도로망을 준비하는 중…', 0.08);
    await nextFrame();

    const canvas = $('scene');
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: !matchMedia('(pointer: coarse)').matches && window.innerWidth>900, powerPreference: 'high-performance' });
    } catch (err) {
      loadText.textContent = '이 브라우저에서는 WebGL 3D를 켤 수 없습니다: ' + err.message;
      throw err;
    }
    let rendererName = '';
    try {
      const gl = renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) rendererName = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    } catch {}
    const softwareGL = /swiftshader|llvmpipe|software/i.test(rendererName);
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(softwareGL ? 0.9 : Math.min(dpr, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    window.__SEOUL_CONTEXT_LOST__ = false;
    // 컨텍스트 손실/복구 대비: 잃은 시점에 텍스처 캐시를 비워 새 컨텍스트에 다시 올리게 한다
    const resetTexturesForContext = (dispose) => {
      try {
        const seen = new Set(), seenT = new Set();
        let nMat = 0, nTex = 0;
        scene.traverse((o) => {
          const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : null;
          if (!ms) return;
          for (const m of ms) {
            if (seen.has(m)) continue; seen.add(m); nMat++;
            for (const key of ['map', 'emissiveMap', 'bumpMap', 'roughnessMap', 'normalMap', 'alphaMap']) {
              const t = m[key];
              if (t && t.isTexture && !seenT.has(t)) { seenT.add(t); nTex++; if (dispose) { try { t.dispose(); } catch {} } t.needsUpdate = true; }
            }
            m.needsUpdate = true;
          }
        });
        window.__SEOUL_RESTORE_FIX__ = { nMat, nTex, dispose };
      } catch (err) { window.__SEOUL_RESTORE_FIX__ = { error: String(err) }; }
    };
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); window.__SEOUL_CONTEXT_LOST__ = true; resetTexturesForContext(true); toast('그래픽 컨텍스트 재설정 중…'); });
    canvas.addEventListener('webglcontextrestored', () => { window.__SEOUL_CONTEXT_LOST__ = false; resetTexturesForContext(false); toast('3D 화면이 복구되었습니다'); });

    const scene = new T.Scene();
    // ---- 멀티(다른 플레이어 3D) 렌더러: 게이트에서 연결한 실시간 네트워크로만 동작 ----
    const peerNet = net;
    const peerRenderer = peerNet ? createBusanPeerRenderer({ scene }) : null;
    if (peerNet && peerRenderer) peerNet.onEvent = (name, payload, peer) => { try { peerRenderer.onEvent(name, payload, peer); } catch (e) { console.warn('[busan-multi] event', e); } };
    let punchSeq = 0;
    const camera = new T.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.12, 16000);
    camera.rotation.order = 'YXZ';

    const isTouchEarly = typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
    const mobileLike = window.innerWidth <= 900 || isTouchEarly;
    const vehicleCount = mobileLike ? 36 : 84;
    const world = createWorld(scene, renderer, { low: softwareGL, mobile: mobileLike, vehicleCount });
    {
      const lmMod = await import('./map.js?v=20261231busan8');
      world._mapRefs = { landPoly: lmMod.landPoly, islands: lmMod.islands, riverPolys: lmMod.riverPolys };
    }
    // 캐릭터/근거리 가시성 보조광 (밤·석양에 아바타가 검게 죽지 않게)
    const charLight = new T.PointLight(0xcfe0ff, 0.0, 26, 1.6);
    camera.add(charLight); scene.add(camera);
    setLoading('리얼 아바타와 렌더 루프를 준비하는 중…', 0.7);
    await nextFrame();

    const rig = createAvatar();
    scene.add(rig.group);
    const isTouch = isTouchEarly;
    document.body.classList.toggle('touch', isTouch);
    if (window.innerWidth <= 900) document.body.classList.add('narrow');
    if (window.innerWidth <= 900) $('quick').classList.add('collapsed');
    const controls = createControls({ camera, dom: canvas, map: { landmarkById }, world, rig, isTouch });

    // 첫 스폰: 해운대 해수욕장 백사장 → 동쪽 엘시티(LCT) 뷰
    controls.travelToLandmark('haeundae');
    controls.cam.targetDist = 6.4; controls.cam.dist = 6.4; controls.cam.pitch = 0.14;
    // ★ busan8: 초기 표면 타일(비동기 fetch) 완료 + 근거리 건물 타일 프리웜 후 첫 프레임
    try { await world.roads.ready; } catch (e) { console.warn('[busan8] roads.ready', e); }
    try { world.prewarmBuildings?.(controls.player.x, controls.player.z); } catch (e) { console.warn('[busan8] prewarm', e); }

    // ---- 총기 시스템: 이펙트 풀 · Web Audio · 무기 소유/모션(아바타 가슴 weaponMount 부착) ----
    const sfx = new WeaponSfx();
    const effects = createWeaponEffects(scene, { low: softwareGL });
    let combat = null;
    let scope = null, drive = null;
    const weapons = createWeaponSystem({
      scene, camera, mount: rig.weaponMount, effects, sfx,
      groundAt: (x, z) => world.heightAt(x, z),
      autoReload: true,
      onFire: (info) => {
        const res = combat ? combat.fireShot({ ...info, scoped: scope ? scope.isScoped() : false }) : null;
        try { peerNet?.sendEvent('fire', { weaponId: info.def?.id || '', dx: +(info.dir?.x || 0).toFixed(2), dy: +(info.dir?.y || 0).toFixed(2), dz: +(info.dir?.z || 0).toFixed(2) }); } catch (_) {}
        return res;
      },
      onEvent: (type) => {
        updateWeaponHud(false);
        if (type === 'shot') scope?.onShot();
        else if (type === 'reloadStart' || type === 'equip') scope?.exit();
      },
    });
    controls.setArmedProvider(() => weapons.currentlyArmed());

    setLoading('부산 유동인구와 실차 교통을 준비하는 중…', 0.8);
    await nextFrame();
    const npcs = createNPCs(scene, { world, mobile: mobileLike, count: mobileLike ? 32 : 72, start: { x: controls.player.x, z: controls.player.z } });
    if (world.roads.traffic.recenter) world.roads.traffic.recenter(controls.player.x, controls.player.z);
    combat = createCombat({ scene, camera, world, npcs, effects, sfx, controls, onHitMarker: flashHitMarker, extraVehicles: () => (drive ? drive.getTargets() : []) });

    // ---- 저격 스코프 · 차량 소환/주행 시스템 ----
    scope = createScopeSystem({
      camera, controls, rig, weapons, toast,
      onEvent: (t, d) => { if (t === 'scope') $('btnScopeM')?.classList.toggle('on', !!d?.on); },
    });
    drive = createDriveSystem({ scene, camera, world, controls, rig, weapons, npcs, toast, onEvent: handleDriveEvent, manualGear: true, ignitionRequired: true });
    // ✊ 맨손 주먹질 시스템 (busan6) — 무기 미장착 시 좌클릭·J·모바일 '주먹' 버튼
    const fist = createFistSystem({ camera, controls, rig, npcs, effects, sfx, world, weapons, drive, onHit: (info) => flashHitMarker(info), onPunch: (info) => { punchSeq = info.seq || (punchSeq + 1); try { peerNet?.sendEvent('punch', { seq: punchSeq, side: info.side }); } catch (_) {} } });
    controls.setWheelInterceptor((e) => {
      if (scope.isScoped()) { scope.cycleZoom(e.deltaY > 0 ? 1 : -1); return true; }
      return false;
    });
    window.addEventListener('blur',()=>drive.releaseInputs());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)drive.releaseInputs();});
    controls.setActionGuard((code) => {
      if (drive.isDriving()) return ['KeyF', 'KeyE', 'KeyP', 'KeyR', 'Space', 'KeyC', 'ShiftLeft', 'ShiftRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code);
      if (code === 'KeyF' && drive.nearCar()) return true;
      return false;
    });
    const isDriveGear = (g, man) => man ? (/^[1-9]$/.test(String(g)) || g === 'R') : (g === 'D' || g === 'R');
    function handleDriveEvent(type, data) {
      if (type === 'bump') {
        const msg = data.kind === 'wall' ? '💥 건물·구조물 충돌! 속도 주의' : data.kind === 'traffic' ? '🚗 차량 접촉! 감속하세요' : data.kind === 'ped' ? '🚶 보행자 접촉!' : '⚠️ 충돌!';
        toast(msg, 1100);
      } else if (type === 'summon') {
        toast(`🚗 ${data.name} 소환${data.onRoad ? ' · ' + (data.roadName || '도로') : ''} · ${data.physics.powerText} · ${data.physics.driveText} · ${data.physics.gearText} · 최고 ${data.physics.vmaxKmh} km/h`, 2400);
        updateGarageCount();
      } else if (type === 'enter') {
        document.body.classList.add('driving');
        $('driveHud')?.classList.remove('hidden');
        $('driveCockpit')?.classList.remove('hidden');
        $('quick')?.classList.add('hidden');
        const dm = $('btnDriveM'); if (dm) { dm.classList.remove('hidden'); dm.textContent = '하차'; }
        $('btnHandM')?.classList.add('hidden');
        $('garagePanel')?.classList.add('hidden');
        $('weaponPanel')?.classList.add('hidden');
        resetCockpitInputs();
        syncWeaponButtons();
        updateDriveHud();
        const gearTxt = data.shifter === 'manual' ? '클러치(C/Shift) + 기어 1~6/R' : '기어 D/R';
        toast(`🚗 ${data.name} ${data.taken?'탈취 완료':'탑승'} — ${data.ignition?'':'START(시동) → '}${gearTxt} → 액셀 · F 하차`, 2600);
        if (!drive.getState().ignition) showDriveMsg('🔑 시동을 켜 주세요 (START / E)', 2600, 'ignOff');
      } else if (type === 'exit') {
        document.body.classList.remove('driving');
        document.body.classList.remove('drive-manual');
        $('driveHud')?.classList.add('hidden');
        $('driveCockpit')?.classList.add('hidden');
        $('btnDriveM')?.classList.add('hidden');
        $('btnHandM')?.classList.add('hidden');
        $('quick')?.classList.remove('hidden');
        resetCockpitInputs();
        syncWeaponButtons();
        showDriveMsg('');
        toast(`🚪 ${data.name} 하차`, 1200);
      } else if (type === 'ignition') {
        updateDriveHud();
        playIgnitionSound(!!data.on);
        if (data.on) showDriveMsg(drive.getState().manualTrans ? '🔑 시동 ON — 클러치(C/Shift) 밟고 1단 또는 R에 넣으세요' : '🔑 시동 ON — 기어를 D 또는 R에 넣고 출발하세요', 2200, 'ignOn');
        else showDriveMsg('⏻ 시동 OFF', 1200, 'ignOff');
      } else if (type === 'ignitionBlocked') {
        toast(drive.getState().manualTrans ? '🛑 주행 중에는 시동을 끌 수 없어요 — 정지(브레이크·사이드브레이크) 후 끄세요' : '🛑 주행 중에는 시동을 끌 수 없어요 — 정지(P/브레이크) 후 끄세요', 1700);
      } else if (type === 'needIgnition') {
        showDriveMsg('🔑 시동을 켜 주세요 (START / E)', 1400, 'needIgn');
        toast('🔑 시동을 켜 주세요', 1200);
      } else if (type === 'needGear') {
        const txt = data?.shifter === 'manual' ? '⚙️ 클러치를 밟고 1단 또는 R에 넣어 주세요' : '⚙️ 기어를 D 또는 R에 넣어 주세요';
        showDriveMsg(txt, 1400, 'needGear');
        toast(txt, 1200);
      } else if (type === 'shiftHint') {
        showDriveMsg(`⬆ ${data.to}단으로 올리세요`, 900, 'shift');
      } else if (type === 'clutchNeeded') {
        // ★ busan6: 클러치 미입력 변속 거부 — 짧은 토스트 + H-패턴 살짝 흔들림 피드백
        const msg = '🦶 클러치를 밟고 변속하세요';
        showDriveMsg(msg + ' (C / Shift · 클러치 페달)', 1300, 'clutch');
        toast(msg, 1200);
        const gh = $('gearH');
        if (gh) { gh.classList.remove('deny'); void gh.offsetWidth; gh.classList.add('deny'); setTimeout(() => gh.classList.remove('deny'), 300); }
        const gl = $('gearLever');
        if (gl) { gl.classList.remove('deny'); void gl.offsetWidth; gl.classList.add('deny'); setTimeout(() => gl.classList.remove('deny'), 300); }
      } else if (type === 'gear' || type === 'gearBlocked') {
        updateDriveHud();
        if (type === 'gearBlocked') toast(`⚙️ ${data.gear} 기어는 정지 후 변속하세요 (${data.speedKmh} km/h)`, 1500);
        else if (driveMsgKind === 'ignOn' && isDriveGear(data.gear, drive.getState().manualTrans)) showDriveMsg('');
      } else if (type === 'sideBrake') {
        updateDriveHud();
        toast(data.on ? 'Ⓟ 사이드브레이크 체결' : 'Ⓟ 사이드브레이크 해제', 1100);
      } else if (type === 'signal') {
        updateDriveHud();
      }
    }

    // 그래픽/렌더 거리 프리셋 (가볍게[모바일 기본] · 보통[데스크톱 기본] · 높음) + localStorage 저장 (busan8)
    const GFX_KEY = 'busan-gfx-preset', GFX_RADIUS_KEY = 'busan-gfx-radius';
    let quality = (() => { try { const sv = localStorage.getItem(GFX_KEY); if (sv && world.RENDER_PRESETS[sv]) return sv; } catch {} return mobileLike ? 'light' : 'normal'; })();
    let gfxRadius = (() => { try { const v = +localStorage.getItem(GFX_RADIUS_KEY); return Number.isFinite(v) && v >= 500 && v <= 4200 ? v : 0; } catch { return 0; } })();
    const qBtn = $('btnQuality');
    const applyQuality = () => {
      world.setRenderPreset(quality, renderer);
      if(mobileLike)renderer.setPixelRatio(Math.min(renderer.getPixelRatio(),quality==='high'?1.25:1));
      const p = world.RENDER_PRESETS[quality] || world.RENDER_PRESETS.normal;
      const r = gfxRadius || p.roadRadius;
      world.setRenderDistance(r);
      rig.setLOD(quality === 'high' ? 3 : quality === 'light' ? 1 : 2);
      if (qBtn) qBtn.textContent = '🎚️ ' + p.label;
      document.querySelectorAll('#gfxPresets .gfx-btn').forEach((b) => b.classList.toggle('on', b.dataset.gfx === quality));
      const rg = $('gfxRange'); if (rg) rg.value = String(r);
      const rv = $('gfxRangeVal'); if (rv) rv.textContent = Math.round(r) + 'm';
    };
    // UI 연결
    buildUI();
    buildWeaponUI();
    buildGarageUI();
    buildScopeUI();
    buildDriveCockpit();
    updateGarageCount();

    controls.attachMobile({
      joyEl: $('joy'), knobEl: $('joyKnob'), jumpEl: $('btnJump'), runEl: $('btnRun'),
      sprintEl: $('btnSprintM'), flyEl: $('btnFlyM'),
    });
    applyQuality();

    setLoading('부산 해안 도시를 짓는 중…', 0.9);
    await nextFrame();

    /* ---------- UI 구현 ---------- */
    function buildUI() {
      // 빠른 이동
      const ql = $('quickList');
      ql.replaceChildren();
      for (const l of landmarks) {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.lm = l.id;
        b.innerHTML = `<b>${l.name}</b><small>${l.desc}</small>`;
        b.addEventListener('click', () => travel(l.id));
        ql.append(b);
      }
      $('quickToggle').addEventListener('click', () => $('quick').classList.toggle('collapsed'));

      // 시간대
      $('timeSel').addEventListener('change', (e) => setTime(e.target.value));
      // 외형 — 랜덤 코디(🎲) + 기존 프리셋 4종
      const al = $('avatarList');
      const cs = catalogStats();
      const rbtn = document.createElement('button'); rbtn.type = 'button'; rbtn.className = 'av-card random'; rbtn.id = 'btnRandomOutfit'; rbtn.dataset.preset = '__random';
      rbtn.innerHTML = `<b>🎲 랜덤 코디</b><small>GTA급 의상 풀 랜덤 조합 · 상의 ${cs.tops} · 하의 ${cs.bottoms} · 신발 ${cs.shoes} · 헤어 ${cs.hair} · 소품 ${cs.accessories}종</small>`;
      rbtn.addEventListener('click', () => setRandomAvatar());
      al.append(rbtn);
      for (const p of AVATAR_PRESETS) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'av-card'; b.dataset.preset = p.id;
        b.innerHTML = `<b>${p.name}</b><small>${p.desc}</small>`;
        b.addEventListener('click', () => setAvatar(p.id));
        al.append(b);
      }
      $('btnAvatar').addEventListener('click', () => { $('avatarPanel').classList.toggle('hidden'); $('quick').classList.add('collapsed'); $('weaponPanel')?.classList.add('hidden'); });
      $('avatarClose').addEventListener('click', () => $('avatarPanel').classList.add('hidden'));
      // 질주 · 비행 · 시점고정 · 품질
      $('btnSprint').addEventListener('click', () => controls.setSprint(!controls.state.sprint));
      $('btnFly').addEventListener('click', () => controls.setFly(!controls.state.fly));
      $('btnLock').addEventListener('click', () => controls.togglePointerLock());
      qBtn?.addEventListener('click', () => { $('gfxPanel')?.classList.toggle('hidden'); $('avatarPanel')?.classList.add('hidden'); $('weaponPanel')?.classList.add('hidden'); $('garagePanel')?.classList.add('hidden'); });
      $('gfxClose')?.addEventListener('click', () => $('gfxPanel')?.classList.add('hidden'));
      document.querySelectorAll('#gfxPresets .gfx-btn').forEach((b) => b.addEventListener('click', () => {
        quality = b.dataset.gfx; gfxRadius = 0;
        try { localStorage.setItem(GFX_KEY, quality); localStorage.removeItem(GFX_RADIUS_KEY); } catch {}
        applyQuality(); toast('그래픽: ' + (world.RENDER_PRESETS[quality]?.label || quality));
      }));
      $('gfxRange')?.addEventListener('input', (e) => {
        gfxRadius = Math.max(500, Math.min(4200, +e.target.value || 1800));
        try { localStorage.setItem(GFX_RADIUS_KEY, String(gfxRadius)); } catch {}
        applyQuality();
      });
      if (softwareGL) applyQuality();

      // 전체 지도
      $('btnMap').addEventListener('click', openBigMap);
      $('bigmapClose').addEventListener('click', () => $('bigmap').classList.add('hidden'));
      $('bigmap').addEventListener('click', (e) => { if (e.target === $('bigmap')) $('bigmap').classList.add('hidden'); });
      window.addEventListener('keydown', (e) => {
        const tag = e.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (e.code === 'KeyM') { if ($('bigmap').classList.contains('hidden')) openBigMap(); else $('bigmap').classList.add('hidden'); }
        if (e.code === 'Escape') {
          if (scope.isScoped()) { scope.exit(); return; }
          $('bigmap').classList.add('hidden'); $('avatarPanel').classList.add('hidden'); $('weaponPanel')?.classList.add('hidden'); $('garagePanel')?.classList.add('hidden');
          return;
        }
        // ---- 차량 주행 중: F 하차 · E 시동 · P 사이드브레이크, 나머지 무기·스킬 키는 양보 ----
        if (drive.isDriving()) {
          if (e.code === 'KeyF' && !e.repeat) { e.preventDefault(); drive.exit(); return; }
          if (e.code === 'KeyE' && !e.repeat) { e.preventDefault(); sfx.ensure?.(); drive.toggleIgnition(); return; }
          if (e.code === 'KeyP' && !e.repeat) { e.preventDefault(); drive.toggleSideBrake(); return; }
          if (['Space', 'KeyQ', 'KeyR', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
          return;
        }
        // ---- 차량 근처: F = 탑승 (무기 발사보다 우선) ----
        if (e.code === 'KeyF' && !e.repeat && drive.nearCar()) { e.preventDefault(); scope.exit(); sfx.ensure(); drive.enter(); return; }
        if (e.code === 'KeyG' && !e.repeat) { e.preventDefault(); toggleGaragePanel(); return; }
        // ---- 총기 입력 (무기 장착 중 R=장전 · F/좌클릭=발사, 맨손이면 기존 R=질주 · F=비행 유지) ----
        // ---------- ✊ 맨손 주먹질: J 키 (좌클릭은 캔버스 핸들러) — 무기 장착 중에는 무기 입력 우선 ----------
        if (e.code === 'KeyJ' && !e.repeat) { e.preventDefault(); if (!weapons.currentlyArmed()) { sfx.ensure(); fist.punch(); } return; }
        if (e.code === 'Tab') { e.preventDefault(); toggleWeaponPanel(); return; }
        if (e.code === 'KeyR' && weapons.currentlyArmed()) { e.preventDefault(); if (!e.repeat) { sfx.ensure(); weapons.startReload(); } return; }
        if (e.code === 'KeyF' && weapons.currentlyArmed()) { e.preventDefault(); if (!e.repeat) { sfx.ensure(); weapons.setTrigger(true); } return; }
        if (e.code === 'KeyQ' && !e.repeat) { cycleWeapon(-1); return; }
        if (e.code === 'KeyE' && !e.repeat) { cycleWeapon(1); return; }
        if (e.code === 'Digit0' && !e.repeat) { equipWeapon(null); return; }
        if (/^Digit[1-7]$/.test(e.code) && !e.repeat) { const c = WEAPON_CATEGORIES[+e.code.slice(5)]; if (c) selectCategory(c.id, true); }
      });
      window.addEventListener('keyup', (e) => { if (e.code === 'KeyF') weapons.setTrigger(false); });
    }

    /* ---------- 무기 UI (GTA식 무기 패널 · 탄약 HUD · 크로스헤어 · 히트마커) ---------- */
    // buildWeaponUI()가 선언문보다 먼저 호출되므로 var로 호이스팅 (TDZ 방지)
    var weaponCat = 'pistol';
    var weaponHudCache = {};
    var lastCatWeapon = {};

    function flashHitMarker(info = {}) {
      const hm = $('hitMarker'); const ch = $('crosshair');
      if (hm) {
        hm.textContent = '✕';
        hm.className = 'show' + (info.kill ? ' kill' : info.head ? ' head' : info.stun ? ' stun' : '');
        clearTimeout(flashHitMarker._t);
        flashHitMarker._t = setTimeout(() => { hm.className = ''; }, 340);
      }
      if (ch) { ch.classList.remove('pulse'); void ch.offsetWidth; ch.classList.add('pulse'); }
      window.__SEOUL_LAST_HIT__ = { ...info, at: Date.now() };
    }

    function toggleWeaponPanel(force) {
      const p = $('weaponPanel'); if (!p) return;
      const open = force !== undefined ? !!force : p.classList.contains('hidden');
      p.classList.toggle('hidden', !open);
      if (open) { $('avatarPanel').classList.add('hidden'); $('quick').classList.add('collapsed'); $('garagePanel')?.classList.add('hidden'); }
      $('btnWeapon')?.classList.toggle('on', open);
    }

    function renderWeaponList() {
      const list = $('weaponList'); if (!list) return;
      list.replaceChildren();
      const curId = weapons.getState().id;
      if (weaponCat === 'fist') {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'w-card' + (!curId ? ' on' : ''); b.dataset.id = 'fist';
        b.innerHTML = `<b>✊ 맨손 <em>Unarmed</em></b><small>무기 해제 · 기본 이동/질주/비행 (R 질주 · F 비행)</small>`;
        b.addEventListener('click', () => equipWeapon(null));
        list.append(b);
      } else {
        for (const w of weaponsByCategory(weaponCat)) {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'w-card' + (curId === w.id ? ' on' : ''); b.dataset.id = w.id;
          b.innerHTML = `<b>${w.name} <em>${w.en}</em></b><small>탄 ${w.ammo} · ${FIRE_MODE_LABEL[w.fireMode]} · ${RELOAD_MODE_LABEL[w.reload]} · 데미지 ${w.damage}</small>`;
          b.addEventListener('click', () => equipWeapon(w.id));
          list.append(b);
        }
      }
      document.querySelectorAll('#weaponTabs button').forEach((b) => b.classList.toggle('on', b.dataset.cat === weaponCat));
    }

    function selectCategory(cat, equip) {
      weaponCat = cat;
      renderWeaponList();
      if (equip) {
        if (cat === 'fist') equipWeapon(null);
        else { const id = lastCatWeapon[cat] || weaponsByCategory(cat)[0]?.id; if (id) equipWeapon(id); }
      }
    }

    function equipWeapon(id) {
      try { sfx.ensure(); } catch {}
      const d = weapons.equip(id || null);
      if (d) { lastCatWeapon[d.cat] = d.id; weaponCat = d.cat; }
      renderWeaponList();
      updateWeaponHud(true);
      if (d) toast(`🔫 ${d.name} · ${FIRE_MODE_LABEL[d.fireMode]} · ${RELOAD_MODE_LABEL[d.reload]}`, 1600);
      else toast('✊ 맨손', 1100);
      return d;
    }

    function cycleWeapon(dir) {
      const cur = weapons.getState().id;
      let idx = WEAPONS.findIndex((w) => w.id === cur);
      if (idx < 0) idx = dir > 0 ? -1 : 0;
      const next = WEAPONS[(idx + dir + WEAPONS.length) % WEAPONS.length];
      if (next) equipWeapon(next.id);
    }

    function updateWeaponHud(force) {
      const s = weapons.getState();
      syncWeaponButtons(s);
      const hud = $('weaponHud'); if (!hud) return;
      hud.classList.toggle('hidden', !s.id);
      const ch = $('crosshair'); if (ch) ch.classList.toggle('hidden', !s.id);
      if (!s.id) return;
      const set = (id, val) => { if (force || weaponHudCache[id] !== val) { weaponHudCache[id] = val; const el = $(id); if (el) el.textContent = val; } };
      set('whName', s.name);
      set('whEn', s.en);
      set('whCat', CATEGORY_BY_ID[s.cat]?.ko || s.cat || '');
      set('whAmmo', String(s.ammo));
      set('whReserve', '/ ' + s.reserve);
      set('whMode', s.fireModeLabel + ' · ' + s.reloadLabel);
      const bar = $('whReloadFill'), barWrap = $('whReloadBar');
      const rl = s.reloading;
      if (barWrap) barWrap.classList.toggle('on', !!rl);
      if (bar && rl) bar.style.width = Math.round(Math.min(1, rl.t) * 100) + '%';
      else if (bar) bar.style.width = '0%';
      hud.classList.toggle('empty', s.ammo === 0 && !rl);
    }

    function buildWeaponUI() {
      const tabs = $('weaponTabs');
      if (!tabs) return;
      tabs.replaceChildren();
      for (const c of WEAPON_CATEGORIES) {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.cat = c.id; b.title = c.en;
        b.innerHTML = `${c.icon} ${c.ko}`;
        b.addEventListener('click', () => selectCategory(c.id, false));
        tabs.append(b);
      }
      renderWeaponList();
      $('btnWeapon')?.addEventListener('click', () => toggleWeaponPanel());
      $('weaponClose')?.addEventListener('click', () => toggleWeaponPanel(false));
      // 모바일 조작 버튼
      const bf = $('btnFireM'), br = $('btnReloadM'), bw = $('btnWeaponM');
      if (bf) {
        bf.addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.ensure(); if (weapons.currentlyArmed()) weapons.setTrigger(true); else fist.punch(); });
        for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) bf.addEventListener(ev, () => weapons.setTrigger(false));
      }
      if (br) br.addEventListener('click', () => { sfx.ensure(); weapons.startReload(); });
      if (bw) bw.addEventListener('click', () => toggleWeaponPanel());
      // 좌클릭 발사 (캔버스) — 드래그 시점 회전은 기존 controls 가 그대로 처리
      // ※ 주행 중에는 발사하지 않고, 스코프 조준 중 터치 드래그는 조준(시점 회전)만 하도록 터치 발사는 발사 버튼으로 일원화
      const cv = $('scene');
      cv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        if (drive.isDriving()) return;
        if (weapons.currentlyArmed()) {
          if (scope.isScoped() && e.pointerType === 'touch') return;
          sfx.ensure(); weapons.setTrigger(true);
        } else if (e.pointerType === 'mouse') {
          sfx.ensure(); fist.punch();
        }
      });
      for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => weapons.setTrigger(false));
      const hint = $('hint');
      if (hint) hint.innerHTML = '드래그: 시점 | WASD: 이동 · Shift: 달리기 · Space: 점프 | <b>Tab</b> 무기 · <b>1~7</b> 카테고리 · <b>R</b> 장전 · <b>F</b>/좌클릭 발사 · <b>우클릭</b> 스코프 · <b>Q/E</b> 교체 · <b>J</b>/좌클릭 맨손 주먹 | <b>G</b> 차고 · <b>F</b> 탑승/하차 · <b>0</b> 맨손 | M 지도 · P 시점고정';
      updateWeaponHud(true);
    }

    /* ---------- 🔭 스코프 UI ---------- */
    function buildScopeUI() {
      $('scopeZoomBtn')?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); scope.cycleZoom(1); });
      const bs = $('btnScopeM');
      if (bs) bs.addEventListener('click', (e) => { e.preventDefault(); scope.toggle(); });
      const cv = $('scene');
      cv.addEventListener('pointerdown', (e) => {
        if (e.button === 2 && !drive.isDriving() && weapons.currentlyArmed() && scope.canScope()) { e.preventDefault(); scope.toggle(); }
      });
    }

    /* ---------- 🚗 운전 교실 스타일 콕핏 UI (핸들·페달·기어·시동·방향지시등·사이드브레이크) ---------- */
    const cockpitInput = { wheelPointerId: null, wheelStartAngle: 0, wheelStartSteer: 0, pedalPointer: { accel: null, brake: null } };
    // 3D 운전교실식 1:1 누적 핸들: 바깥 림은 각도 누적(반 바퀴 이상도 안 튐), 중심부(반지름 28% 이내)는 수평 dx 로 부드럽게 회전
    const WHEEL = {
      LOCK_DEG: 270,          // 좌우 풀락 ±270° (드래그 각도 = 시각 회전각 1:1)
      CENTER_FRAC: 0.28,      // 중심부 엄지 보호 반경 비율
      CENTER_GAIN: 1.6,       // 중심부 dx(px) → 회전각 변환 완만도 (rad = dx / (r * gain))
      CENTER_MAX_STEP: 24,    // 중심부 1회 이벤트 최대 회전(°): 급발진 방지
      CENTER_MIN_R: 0.08,     // 림 드래그 중 중심 특이점 진입 시 각도 갱신 무시 반경 비율
      AUTO_CENTER_RATE: 6.5,  // 손 뗀 뒤 0° 복원 지수 감쇠율(1/s) → 0.1s 52% · 0.3s 14% · 0.8s 0.6%
      FOLLOW_RATE: 16,        // 키보드/물리 조향각과 핸들 시각 동기화 평활률(1/s)
    };
    const wheelState = { accumDeg: 0, displayDeg: 0, mode: 'follow', centerMode: false, ptrStartX: 0, ptrStartAccum: 0, lastAngle: 0, reanchor: false };
    const _clampWheel = (d) => Math.max(-WHEEL.LOCK_DEG, Math.min(WHEEL.LOCK_DEG, d));
    const gearInput = { pointerId: null, preview: null, layout: null, pointerAt: 0, moved: false };
    let driveMsgTimer = 0, driveMsgKind = '';
    let ignitionAudioCtx = null;
    function showDriveMsg(text, ms = 1500, kind = '') {
      const el = $('driveMsg'); if (!el) return;
      clearTimeout(driveMsgTimer);
      if (!text) { el.classList.remove('show'); el.textContent = ''; driveMsgKind = ''; return; }
      el.textContent = text; el.classList.add('show'); driveMsgKind = kind;
      if (ms > 0) driveMsgTimer = setTimeout(() => { el.classList.remove('show'); driveMsgKind = ''; }, ms);
    }
    function playIgnitionSound(on) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ignitionAudioCtx = ignitionAudioCtx || new AC();
        if (ignitionAudioCtx.state === 'suspended') ignitionAudioCtx.resume();
        const o = ignitionAudioCtx.createOscillator(), g = ignitionAudioCtx.createGain();
        const t = ignitionAudioCtx.currentTime;
        o.type = 'sawtooth';
        if (on) { o.frequency.setValueAtTime(85, t); o.frequency.linearRampToValueAtTime(210, t + 0.22); o.frequency.linearRampToValueAtTime(140, t + 0.55); }
        else { o.frequency.setValueAtTime(150, t); o.frequency.linearRampToValueAtTime(48, t + 0.35); }
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + (on ? 0.62 : 0.45));
        o.connect(g); g.connect(ignitionAudioCtx.destination); o.start(t); o.stop(t + (on ? 0.66 : 0.5));
      } catch {}
    }
    function releasePedal(key) {
      cockpitInput.pedalPointer[key] = null;
      $(key === 'accel' ? 'pedalAccel' : key === 'brake' ? 'pedalBrake' : 'pedalClutch')?.classList.remove('down');
      drive?.setPedals?.({ [key]: false });
    }
    function resetCockpitInputs() {
      cockpitInput.wheelPointerId = null;
      wheelState.accumDeg = 0; wheelState.displayDeg = 0; wheelState.mode = 'follow'; wheelState.centerMode = false;
      const wsp = $('driveWheelSpin'); if (wsp) wsp.style.transform = 'rotate(0.0deg)';
      const wEl = $('driveWheel'); if (wEl) wEl.setAttribute('aria-valuenow', '0');
      cockpitInput.pedalPointer.accel = null; cockpitInput.pedalPointer.brake = null; cockpitInput.pedalPointer.clutch = null;
      $('pedalAccel')?.classList.remove('down'); $('pedalBrake')?.classList.remove('down'); $('pedalClutch')?.classList.remove('down');
      $('driveWheel')?.classList.remove('drag');
      gearInput.pointerId = null; gearInput.preview = null;
      $('gearLever')?.classList.remove('drag'); $('gearH')?.classList.remove('drag', 'deny');
      document.querySelectorAll('.gh-knob.preview, .gh-mark.preview, .gl-knob.dragging').forEach((k) => k.classList.remove('preview', 'dragging'));
      try { drive?.releaseInputs?.(); } catch {}
    }
    /* ---------- 🚦 좌상단 기어 UI: 자동 레버(세로 슬롯) · 수동 H패턴 · 전자식 버튼 ---------- */
    const GEAR_AUTO_SEQ = ['P', 'R', 'N', 'D'];
    const GEAR_AUTO_TOP = { P: 13, R: 37.6, N: 62.3, D: 87 };
    function manualGateLayout(n) {
      n = Math.max(3, Math.min(6, n || 5));
      const odd = n % 2 === 1;
      const cols = odd ? (n + 1) / 2 : n / 2 + 1;
      const offset = odd ? 0 : 1;
      const slots = [];
      for (let g = 1; g <= n; g++) slots.push({ g: String(g), col: Math.floor((g - 1) / 2) + offset, row: g % 2 === 1 ? 'top' : 'bottom' });
      slots.push(odd ? { g: 'R', col: cols - 1, row: 'bottom' } : { g: 'R', col: 0, row: 'top' });
      const padX = cols >= 4 ? 14 : (cols === 3 ? 20 : 28), topY = 24, botY = 76;
      const pos = { N: { x: 50, y: 50 } };
      for (const s of slots) pos[s.g] = { x: cols > 1 ? padX + (s.col / (cols - 1)) * (100 - padX * 2) : 50, y: s.row === 'top' ? topY : botY, col: s.col, row: s.row };
      return { n, cols, slots, pos };
    }
    function buildManualGate(n) {
      const host = $('gearH'); if (!host) return;
      const L = manualGateLayout(n);
      gearInput.layout = L;
      host.replaceChildren();
      const colXs = new Map();
      for (const s of L.slots) if (!colXs.has(s.col)) colXs.set(s.col, L.pos[s.g].x);
      [...colXs.keys()].sort((a, b) => a - b).forEach((c) => { const sp = document.createElement('span'); sp.className = 'gh-col'; sp.setAttribute('aria-hidden', 'true'); sp.style.left = colXs.get(c) + '%'; host.append(sp); });
      const rail = document.createElement('span'); rail.className = 'gh-rail'; rail.setAttribute('aria-hidden', 'true'); host.append(rail);
      for (const s of L.slots) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'gh-mark gear-pick'; b.dataset.gear = s.g;
        b.textContent = s.g; b.setAttribute('aria-label', s.g === 'R' ? 'R 후진 기어' : `${s.g}단 기어`);
        b.style.left = L.pos[s.g].x + '%'; b.style.top = L.pos[s.g].y + '%';
        b.addEventListener('click', () => { if (drive.isDriving()) { drive.setGear(s.g); updateDriveHud(); } });
        host.append(b);
      }
      const knob = document.createElement('div'); knob.className = 'gh-knob'; knob.id = 'gearHKnob'; knob.setAttribute('aria-hidden', 'true'); knob.textContent = 'N'; host.append(knob);
      const note = document.createElement('span'); note.className = 'gh-note'; note.setAttribute('aria-hidden', 'true'); note.textContent = 'H · 클러치 C/Shift'; host.append(note);
      host.dataset.count = String(L.n);
    }
    function buildGearButtons() {
      const host = $('gearButtons'); if (!host) return;
      host.replaceChildren();
      for (const g of GEAR_AUTO_SEQ) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'gb-btn gear-pick'; b.dataset.gear = g; b.textContent = g; b.setAttribute('aria-label', `${g} 기어`);
        b.addEventListener('click', () => { if (drive.isDriving()) { drive.setGear(g); updateDriveHud(); } });
        host.append(b);
      }
    }
    function gearHPreviewTo(gear) {
      const knob = $('gearHKnob'), L = gearInput.layout; if (!knob || !L) return;
      const p = L.pos[gear] || L.pos.N;
      knob.classList.add('preview');
      knob.textContent = gear;
      knob.style.left = p.x + '%'; knob.style.top = p.y + '%';
      gearInput.preview = gear;
    }
    function clearGearPreview() {
      gearInput.preview = null;
      document.querySelectorAll('#gearH .gh-knob.preview, #gearH .gh-mark.preview, #gearLever .gl-knob.dragging').forEach((k) => k.classList.remove('preview', 'dragging'));
    }
    function buildDriveCockpit() {
      const wheel = $('driveWheel');
      if (!wheel) return;
      const wheelGeom = (e) => {
        const r = wheel.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const rad = Math.max(1, Math.min(r.width, r.height) / 2);
        const dx = e.clientX - cx, dy = e.clientY - cy;
        return { cx, cy, rad, dx, dy, dist: Math.hypot(dx, dy) };
      };
      const applyWheelVisual = () => {
        const spin = $('driveWheelSpin');
        if (spin) spin.style.transform = `rotate(${wheelState.displayDeg.toFixed(1)}deg)`;
        wheel.setAttribute('aria-valuenow', String(Math.round(_clampWheel(-wheelState.accumDeg / WHEEL.LOCK_DEG) * 100)));
      };
      // 반시계(-deg) = 좌조향(steer > 0), 시계(+deg) = 우조향(steer < 0)
      const pushWheelSteer = (active) => drive.setSteerInput(_clampWheel(-wheelState.accumDeg / WHEEL.LOCK_DEG), active);
      wheel.addEventListener('pointerdown', (e) => {
        if (!drive.isDriving()) return;
        e.preventDefault();
        try { wheel.setPointerCapture(e.pointerId); } catch {}
        const g = wheelGeom(e);
        cockpitInput.wheelPointerId = e.pointerId;
        cockpitInput.wheelStartSteer = drive.getState().steer || 0;
        wheelState.mode = 'drag';
        wheelState.accumDeg = wheelState.displayDeg; // 복원 중이던 각도에서 이어 잡기
        wheelState.centerMode = g.dist < g.rad * WHEEL.CENTER_FRAC;
        wheelState.ptrStartX = e.clientX;
        wheelState.ptrStartAccum = wheelState.accumDeg;
        wheelState.lastAngle = Math.atan2(g.dy, g.dx);
        wheelState.reanchor = false;
        wheel.classList.add('drag');
        applyWheelVisual();
        pushWheelSteer(true);
      });
      wheel.addEventListener('pointermove', (e) => {
        if (cockpitInput.wheelPointerId !== e.pointerId) return;
        e.preventDefault();
        const g = wheelGeom(e);
        if (wheelState.centerMode) {
          // 중심부 엄지 보호: atan2 대신 수평 드래그(dx)를 완만한 회전각으로 변환 + 1회 최대 24° 제한
          const dx = e.clientX - wheelState.ptrStartX;
          const target = _clampWheel(wheelState.ptrStartAccum + (dx / (g.rad * WHEEL.CENTER_GAIN)) * (180 / Math.PI));
          const prev = wheelState.accumDeg;
          wheelState.accumDeg = _clampWheel(Math.max(prev - WHEEL.CENTER_MAX_STEP, Math.min(prev + WHEEL.CENTER_MAX_STEP, target)));
        } else {
          // 바깥 림: 직전 프레임 대비 delta 각도를 -π..+π 로 wrap해 누적 → 반 바퀴 이상 회전해도 반대편으로 튀지 않음
          if (g.dist < g.rad * WHEEL.CENTER_MIN_R) { wheelState.reanchor = true; return; } // 중심 특이점 보호(각도 갱신 무시 + 다음 바깥점에서 기준 재설정)
          const ang = Math.atan2(g.dy, g.dx);
          if (wheelState.reanchor) { wheelState.reanchor = false; wheelState.lastAngle = ang; return; }
          let d = ang - wheelState.lastAngle;
          while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
          wheelState.lastAngle = ang;
          wheelState.accumDeg = _clampWheel(wheelState.accumDeg + d * (180 / Math.PI));
        }
        wheelState.displayDeg = wheelState.accumDeg; // 드래그 중 1:1 즉시 추종
        applyWheelVisual();
        pushWheelSteer(true);
      });
      const endWheel = (e) => {
        if (cockpitInput.wheelPointerId === null) return;
        if (e && e.pointerId !== undefined && e.pointerId !== cockpitInput.wheelPointerId) return;
        cockpitInput.wheelPointerId = null;
        wheel.classList.remove('drag');
        wheelState.mode = 'release'; // animate 에서 지수 감쇠로 매끈히 0° 복원
        drive.setSteerInput(0, false); // 손을 떼면 부드럽게 중앙 복원
      };
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) wheel.addEventListener(ev, endWheel);
      window.addEventListener('blur', () => { if (cockpitInput.wheelPointerId !== null) endWheel(); });
      const bindPedal = (id, key) => {
        const el = $(id); if (!el) return;
        el.addEventListener('pointerdown', (e) => {
          if (!drive.isDriving()) return;
          e.preventDefault();
          try { el.setPointerCapture(e.pointerId); } catch {}
          cockpitInput.pedalPointer[key] = e.pointerId;
          el.classList.add('down');
          drive.setPedals({ [key]: true });
        });
        const up = (e) => {
          if (cockpitInput.pedalPointer[key] !== null && (!e || e.pointerId === undefined || e.pointerId === cockpitInput.pedalPointer[key])) releasePedal(key);
        };
        for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, up);
      };
      bindPedal('pedalAccel', 'accel'); bindPedal('pedalBrake', 'brake'); bindPedal('pedalClutch', 'clutch');
      // 창 밖에서 손을 뗀 경우에도 입력 고착 방지 (포인터 id 별 추적 → 멀티터치 중 다른 손가락에 영향 없음)
      const globalRelease = (e) => {
        if (!drive.isDriving()) return;
        if (cockpitInput.wheelPointerId !== null && e.pointerId === cockpitInput.wheelPointerId) endWheel(e);
        for (const key of ['accel', 'brake', 'clutch']) if (cockpitInput.pedalPointer[key] !== null && e.pointerId === cockpitInput.pedalPointer[key]) releasePedal(key);
      };
      window.addEventListener('pointerup', globalRelease);
      window.addEventListener('pointercancel', globalRelease);
      // ---- 기어 UI 바인딩: 자동 레버 드래그 · 수동 H패턴 게이트 드래그 · 버튼식 클릭 ----
      const lever = $('gearLever');
      if (lever) {
        const autoPreview = (clientY) => {
          const r = lever.getBoundingClientRect(); if (!r.height) return;
          const pct = Math.max(0, Math.min(100, ((clientY - r.top) / r.height) * 100));
          let best = 'P', bd = 1e9;
          for (const g of GEAR_AUTO_SEQ) { const d = Math.abs(GEAR_AUTO_TOP[g] - pct); if (d < bd) { bd = d; best = g; } }
          const knob = $('gearLeverKnob'); if (knob) { knob.classList.add('dragging'); knob.style.top = GEAR_AUTO_TOP[best] + '%'; }
          document.querySelectorAll('#gearLever .gl-mark').forEach((b) => b.classList.toggle('on', b.dataset.gear === best));
          gearInput.preview = best;
        };
        lever.addEventListener('pointerdown', (e) => {
          if (!drive.isDriving() || drive.getState().shifterType !== 'auto') return;
          if (e.target?.closest?.('button.gl-mark')) return; // 라벨 클릭은 click 핸들러가 처리
          e.preventDefault();
          try { lever.setPointerCapture(e.pointerId); } catch {}
          gearInput.pointerId = e.pointerId; lever.classList.add('drag');
          autoPreview(e.clientY);
        });
        lever.addEventListener('pointermove', (e) => { if (gearInput.pointerId !== e.pointerId) return; e.preventDefault(); autoPreview(e.clientY); });
        const endLever = (e) => {
          if (gearInput.pointerId === null) return;
          if (e && e.pointerId !== undefined && e.pointerId !== gearInput.pointerId) return;
          gearInput.pointerId = null; lever.classList.remove('drag');
          if (gearInput.preview) drive.setGear(gearInput.preview);
          clearGearPreview(); updateDriveHud();
        };
        for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) lever.addEventListener(ev, endLever);
        lever.querySelectorAll('.gl-mark').forEach((b) => b.addEventListener('click', () => { if (drive.isDriving() && drive.getState().shifterType === 'auto') { drive.setGear(b.dataset.gear); updateDriveHud(); } }));
      }
      const gearHost = $('gearH');
      if (gearHost) {
        /* ★ busan6: 수동 H-패턴 변속 불량 근본 수정
           - 기존: 단수 라벨(button.gh-mark)이나 노브(그 위 40px)에서 시작한 드래그는 pointerdown 핸드러가
             `button.gh-mark`를 보고 즉시 return → "탭"만 가능하고 "드래그"가 아예 먹히지 않았다(손가락이 조금만 미끄지면 tap 도 취소).
           - 이제: 어디서든(노브·라벨·빈 칸) pointerdown 으로 포인터 캡처해 드래그를 시작하고,
             관대한 H-게이트(중립 레일 밴드 + 가장 가까운 열/단수 스냅)로 노브가 손가락을 부드럽게 따라간다.
             손을 뗄 때(pointerup·pointercancel·lostpointercapture 모두) 미리보기 단수로 변속 시도. */
        const gateAt = (e) => {
          const L = gearInput.layout; if (!L) return null;
          const r = gearHost.getBoundingClientRect(); if (!r.width || !r.height) return null;
          const lx = e.clientX - r.left, ly = e.clientY - r.top;
          let xp = (lx / r.width) * 100, yp = (ly / r.height) * 100;
          xp = Math.max(-15, Math.min(115, xp)); yp = Math.max(-20, Math.min(120, yp));
          const slots = L.slots;
          const minX = Math.min(...slots.map((s) => L.pos[s.g].x)), maxX = Math.max(...slots.map((s) => L.pos[s.g].x));
          const topY = L.pos[slots.find((s) => s.row === 'top').g].y, botY = L.pos[slots.find((s) => s.row === 'bottom').g].y;
          const railBand = r.height * 0.145; // 중립 레일 밴드(높이의 14.5%) — 안에 있으면 언제나 N
          const snapR = Math.max(30, Math.min(r.width, r.height) * 0.30);
          // 1) 중립 레일 밴드: N — 노브는 좌우 열 사이를 따라가고 y는 중앙 고정
          if (Math.abs(ly - r.height * 0.5) <= railBand) {
            return { gear: 'N', kx: Math.max(minX, Math.min(maxX, xp)), ky: 50 };
          }
          // 2) 슬롯 근접 스냅: 손가락이 단수 라벨 근처(반지름 30% 이내)면 그 단수로 정확히 스냅
          let near = null, nd = 1e9;
          for (const s of slots) {
            const d = Math.hypot(lx - (L.pos[s.g].x / 100) * r.width, ly - (L.pos[s.g].y / 100) * r.height);
            if (d < nd) { nd = d; near = s.g; }
          }
          if (nd <= snapR) return { gear: near, kx: L.pos[near].x, ky: L.pos[near].y };
          // 3) 행(상단/하단): 가장 가까운 수직 열로 관대하게 스냅, y는 손가락을 부드럽게 따라 행 범위 안에서 제한
          const row = ly < r.height * 0.5 ? 'top' : 'bottom';
          let best = null, bd = 1e9;
          for (const s of slots) if (s.row === row) { const d = Math.abs(L.pos[s.g].x - xp); if (d < bd) { bd = d; best = s.g; } }
          const ky = row === 'top' ? Math.max(topY - 8, Math.min(50 - 4, yp)) : Math.min(botY + 8, Math.max(50 + 4, yp));
          return { gear: best, kx: L.pos[best].x, ky };
        };
        const previewGate = (res) => {
          if (!res) return;
          const knob = $('gearHKnob'); if (!knob) return;
          knob.classList.add('preview');
          knob.textContent = res.gear;
          knob.style.left = res.kx + '%'; knob.style.top = res.ky + '%';
          gearInput.preview = res.gear;
          document.querySelectorAll('#gearH .gh-mark').forEach((b) => b.classList.toggle('preview', b.dataset.gear === res.gear));
        };
        gearHost.addEventListener('pointerdown', (e) => {
          if (!drive.isDriving() || drive.getState().shifterType !== 'manual') return;
          e.preventDefault();
          try { gearHost.setPointerCapture(e.pointerId); } catch {}
          gearInput.pointerId = e.pointerId; gearInput.pointerAt = performance.now(); gearInput.moved = false;
          gearHost.classList.add('drag');
          previewGate(gateAt(e));
        });
        gearHost.addEventListener('pointermove', (e) => {
          if (gearInput.pointerId !== e.pointerId) return;
          e.preventDefault();
          gearInput.moved = true;
          previewGate(gateAt(e));
        });
        const endH = (e) => {
          if (gearInput.pointerId === null) return;
          if (e && e.pointerId !== undefined && e.pointerId !== gearInput.pointerId) return;
          gearInput.pointerId = null; gearInput.pointerAt = performance.now(); gearHost.classList.remove('drag');
          const g = gearInput.preview;
          if (g) { sfx.ensure?.(); drive.setGear(g); }
          clearGearPreview(); updateDriveHud();
        };
        for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) gearHost.addEventListener(ev, endH);
        // 라벨 직접 탭(키보드 Enter/Space 포함) — 바로 위 포인터 처리와 중복 실행 방지 (이벤트 위임: 게이트는 층수 변경 시 재생성됨)
        gearHost.addEventListener('click', (e) => {
          const b = e.target?.closest?.('.gh-mark'); if (!b) return;
          if (!drive.isDriving() || drive.getState().shifterType !== 'manual') return;
          if (performance.now() - (gearInput.pointerAt || 0) < 800) return;
          sfx.ensure?.(); drive.setGear(b.dataset.gear); clearGearPreview(); updateDriveHud();
        });
      }
      $('btnIgnition')?.addEventListener('click', () => { if (drive.isDriving()) { sfx.ensure?.(); drive.toggleIgnition(); updateDriveHud(); } });
      $('btnSideBrake')?.addEventListener('click', () => { if (drive.isDriving()) { drive.toggleSideBrake(); updateDriveHud(); } });
      $('btnSigLeft')?.addEventListener('click', () => { if (drive.isDriving()) { drive.toggleSignal('left'); updateDriveHud(); } });
      $('btnSigRight')?.addEventListener('click', () => { if (drive.isDriving()) { drive.toggleSignal('right'); updateDriveHud(); } });
      $('btnSigHazard')?.addEventListener('click', () => { if (drive.isDriving()) { drive.toggleSignal('hazard'); updateDriveHud(); } });
      $('btnExitDrive')?.addEventListener('click', () => { if (drive.isDriving()) drive.exit(); });
      // 탭 전환·창 포커스 상실 시 페달·핸들 자동 해제
      window.addEventListener('blur', () => { if (drive?.isDriving()) { resetCockpitInputs(); } });
      document.addEventListener('visibilitychange', () => { if (document.hidden && drive?.isDriving()) resetCockpitInputs(); });
    }

    /* ---------- 🔫 무기 기능별 모바일 버튼 노출 (발사·조준·장전) ---------- */
    function weaponCapabilities(s) {
      const armed = !!(s && s.id && s.id !== 'fist');
      // 기능 지원 여부: 발사=장착 무기, 주먹=맨손 근접 공격, 조준=스코프 지원(저격), 장전=탄창·재장전 방식 존재
      const canFire = armed && !!s.fireMode;
      const canPunch = !armed;
      const canScope = armed && !!scope?.canScope?.();
      const canReload = armed && !!s.reloadMode && s.reloadMode !== 'none' && (s.capacity || 0) > 0;
      return { armed, fist: !armed, fire: canFire, punch: canPunch, scope: canScope, reload: canReload, driving: !!(drive && drive.isDriving()) };
    }
    function syncWeaponButtons(state) {
      const s = state || weapons.getState();
      const c = weaponCapabilities(s);
      // 맨손일 때는 '주먹' 버튼만 노출(조준·장전은 숨김), 총기 장착 시는 발사·조준·장전(기존 그대로), 운전 중에는 전부 숨김
      const vis = { fire: (c.fire || c.punch) && !c.driving, scope: c.scope && !c.driving, reload: c.reload && !c.driving };
      const setHidden = (id, show) => { const el = $(id); if (el && el.classList.contains('hidden') === !!show) el.classList.toggle('hidden', !show); };
      setHidden('btnFireM', vis.fire); setHidden('btnScopeM', vis.scope); setHidden('btnReloadM', vis.reload);
      const bf = $('btnFireM');
      if (bf) {
        const mode = c.punch ? 'fist' : 'gun';
        if (bf.dataset.mode !== mode) { bf.dataset.mode = mode; bf.textContent = c.punch ? '주먹' : '발사'; }
        bf.classList.toggle('punch', !!c.punch);
        bf.setAttribute('aria-label', c.punch ? '맨손 주먹 공격' : '발사');
      }
      return { ...c, visible: vis };
    }

    /* ---------- 🚗 차고(차량 소환) UI ---------- */
    var garageCat = 'all', garageSel = null;
    function updateGarageCount() {
      const gc = $('garageCount'); if (!gc) return;
      const st = drive.getState();
      gc.textContent = `${st.count} / ${drive.MAX_CARS}`;
    }
    function toggleGaragePanel(force) {
      const p = $('garagePanel'); if (!p) return;
      const open = force !== undefined ? !!force : p.classList.contains('hidden');
      p.classList.toggle('hidden', !open);
      $('btnGarage')?.classList.toggle('on', open);
      if (open) {
        $('avatarPanel')?.classList.add('hidden'); $('weaponPanel')?.classList.add('hidden'); $('quick')?.classList.add('collapsed');
        updateGarageCount(); renderGarageList(); renderGarageSpec();
      }
    }
    function garageItems() {
      const q = ($('garageSearch')?.value || '').trim().toLowerCase();
      return drive.carList().filter((c) => (garageCat === 'all' || c.cat === garageCat) && (!q || [c.name, c.en, c.id, c.era, c.cat].some((s) => String(s || '').toLowerCase().includes(q))));
    }
    function renderGarageSpec() {
      const box = $('garageSpec'); const btn = $('garageSummon'); if (!box) return;
      if (!garageSel) { box.textContent = '차량을 고르면 제원과 주행 물리가 표시됩니다.'; if (btn) btn.disabled = true; return; }
      const s = specCard(garageSel);
      if (!s) { box.textContent = '제원 정보를 찾을 수 없습니다.'; if (btn) btn.disabled = true; return; }
      const accelTxt = s.t100Target !== null ? `0-100 <em>${s.t100Target}초</em>` : (s.t50Target !== null ? `0-50 <em>${s.t50Target}초</em>` : `0-100 <em>${s.t100}초(추정)</em>`);
      box.innerHTML = `<b>${s.name} <em>${s.en}</em></b>${s.kind} · ${s.seats}인승<br>엔진 ${s.engine}<br>출력 <em>${s.power}</em> · 구동 <em>${s.drive}</em> · 변속기 <em>${s.gear}</em><br>주행 물리(R7): 최고 <em>${s.vmaxKmh} km/h</em> · ${accelTxt} · 중량 <em>${s.massKg} kg</em> · 회전반경 <em>${s.minTurningRadiusM} m</em><br>제동 ${s.brake} m/s² (${s.brakeRefKph}–0 ${s.brakeDist} m) · 축거 ${s.wheelbaseM} m · Cd ${s.dragCd} · 전면적 ${s.frontalArea} m²${s.trim ? `<br>기준 트림: ${s.trim}` : ''}${!s.r7 ? '<br>※ R7 물리 프로필 미일치 — 기본 fallback 사용' : ''}${s.note ? `<br>${s.note}` : ''}`;
      if (btn) btn.disabled = false;
    }
    function renderGarageList() {
      const list = $('garageList'); if (!list) return;
      list.replaceChildren();
      const items = garageItems();
      if (!items.length) { const p = document.createElement('p'); p.className = 'panel-note'; p.textContent = '검색 결과가 없습니다.'; list.append(p); }
      for (const c of items) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'g-card' + (garageSel === c.id ? ' on' : ''); b.dataset.id = c.id;
        const sw = document.createElement('i'); sw.className = 'sw'; sw.style.background = c.color;
        const sp = document.createElement('span');
        const acc = c.t100Target !== null ? `0-100 ${c.t100Target}초` : (c.t50Target !== null ? `0-50 ${c.t50Target}초` : `0-100 ${c.t100}초(추정)`);
        sp.innerHTML = `<b>${c.name}</b><small>${c.en} · 최고 ${c.vmaxKmh} km/h · ${acc} · ${c.driveText} · ${c.gearText}</small>`;
        b.append(sw, sp);
        b.addEventListener('click', () => { garageSel = c.id; renderGarageList(); renderGarageSpec(); });
        b.addEventListener('dblclick', () => { garageSel = c.id; summonSelected(); });
        list.append(b);
      }
      document.querySelectorAll('#garageCats button').forEach((b) => b.classList.toggle('on', b.dataset.cat === garageCat));
    }
    function summonSelected() {
      if (!garageSel) return false;
      const inst = drive.summon(garageSel);
      if (inst) { toggleGaragePanel(false); updateGarageCount(); }
      return !!inst;
    }
    function buildGarageUI() {
      const cats = $('garageCats'); if (!cats) return;
      cats.replaceChildren();
      for (const [id, label] of VEH_CATS) {
        if (id === 'bus') continue; // 버스는 대형 모델이라 차고 소환 대상에서 제외(쇼룸에서 계속 제공)
        const b = document.createElement('button'); b.type = 'button'; b.dataset.cat = id; b.textContent = label;
        b.addEventListener('click', () => { garageCat = id; renderGarageList(); });
        cats.append(b);
      }
      $('garageSearch')?.addEventListener('input', renderGarageList);
      $('garageClose')?.addEventListener('click', () => toggleGaragePanel(false));
      $('garageSummon')?.addEventListener('click', summonSelected);
      $('btnGarage')?.addEventListener('click', () => toggleGaragePanel());
      $('btnGarageM')?.addEventListener('click', () => toggleGaragePanel());
      $('ctxAction')?.addEventListener('click', () => { if (drive.isDriving()) drive.exit(); else { sfx.ensure(); drive.enter(); } });
      $('btnDriveM')?.addEventListener('click', () => { if (drive.isDriving()) drive.exit(); else drive.enter(); });
      const hm = $('btnHandM');
      if (hm) {
        hm.addEventListener('pointerdown', (e) => { e.preventDefault(); drive.setHandbrake(true); hm.classList.add('on'); });
        for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) hm.addEventListener(ev, () => { drive.setHandbrake(false); hm.classList.remove('on'); });
      }
      renderGarageList(); renderGarageSpec();
    }

    /* ---------- 🚗 차량 HUD ---------- */
    var driveHudCache = {};
    function updateDriveHud() {
      const hud = $('driveHud'); if (!hud) return;
      const st = drive.getState();
      if (st.driving) {
        hud.classList.remove('hidden');
        const set = (id, val) => { if (driveHudCache[id] !== val) { driveHudCache[id] = val; const el = $(id); if (el) el.textContent = val; } };
        set('dhName', st.name); set('dhSpeed', String(st.speedKmh)); set('dhGear', st.gear);
        set('dhIgn', st.ignition ? 'ON' : 'OFF');
        const ign = $('dhIgn'); if (ign) ign.classList.toggle('on', !!st.ignition);
        if (driveHudCache.spec !== st.carId) { driveHudCache.spec = st.carId; const el = $('dhSpec'); if (el) el.textContent = formatSpecLine(st.carId); }
        const bar = $('dhRpm');
        if (bar) {
          const maxV = Math.max(1, st.physics.vmaxMs);
          const gearRef = st.manualTrans ? (st.gear === 'R' ? Math.min(12, maxV * 0.22) : (st.gearLimits?.[st.gear] || maxV)) : maxV;
          const speedPct = Math.min(100, (Math.abs(st.vF) / Math.max(1, gearRef)) * 100);
          const idle = st.ignition ? 7 + Math.sin(performance.now() / 90) * 1.2 : 0;
          // ★ busan6: 클러치 밟은 채 액셀 → 차는 안 나가지만 RPM 게이지가 차오른다
          const revPct = st.ignition && st.clutch ? (st.engineRev || 0) * 58 : 0;
          bar.style.width = Math.max(idle, speedPct, revPct).toFixed(1) + '%';
        }
        hud.classList.toggle('rev', st.gear === 'R');
        hud.classList.toggle('engine-off', !st.ignition);
        // 수동변속기 차량에서만 클러치 페달 표시 (자동·버튼식에서는 숨김)
        $('pedalClutch')?.classList.toggle('hidden', !st.manualTrans);
        // 시동 ON 안내는 D/R(수동 1~6/R) 선택 또는 출발 즉시 사라짐
        if (driveMsgKind === 'ignOn' && (st.speedKmh >= 1 || isDriveGear(st.gear, st.manualTrans))) showDriveMsg('');
        // 방향지시등 HUD 점멸 (버튼 + 내부 화살표)
        const sig = st.signal || 'off';
        $('dhSigL')?.classList.toggle('on', sig === 'left' || sig === 'hazard');
        $('dhSigR')?.classList.toggle('on', sig === 'right' || sig === 'hazard');
        $('dhSigH')?.classList.toggle('on', sig === 'hazard');
        // 기어 UI 동기화 (자동 레버 / 수동 H패턴 / 전자식 버튼)
        const shifter = st.shifterType || 'auto';
        if (document.body.classList.contains('drive-manual') !== !!st.manualTrans) document.body.classList.toggle('drive-manual', !!st.manualTrans);
        if (driveHudCache.shifter !== shifter) {
          driveHudCache.shifter = shifter;
          $('gearLever')?.classList.toggle('hidden', shifter !== 'auto');
          $('gearH')?.classList.toggle('hidden', shifter !== 'manual');
          $('gearButtons')?.classList.toggle('hidden', shifter !== 'buttons');
          clearGearPreview();
        }
        if (shifter === 'manual') {
          if ($('gearH')?.dataset.count !== String(st.gearCount)) buildManualGate(st.gearCount);
          const L = gearInput.layout, knob = $('gearHKnob');
          if (L && knob && gearInput.preview === null) { const p = L.pos[st.gear] || L.pos.N; knob.textContent = st.gear; knob.style.left = p.x + '%'; knob.style.top = p.y + '%'; }
          document.querySelectorAll('#gearH .gh-mark').forEach((b) => b.classList.toggle('on', b.dataset.gear === st.gear));
        } else if (shifter === 'buttons') {
          if (!$('gearButtons')?.childElementCount) buildGearButtons();
          document.querySelectorAll('#gearButtons .gb-btn').forEach((b) => b.classList.toggle('on', b.dataset.gear === st.gear));
        } else {
          const knob = $('gearLeverKnob');
          if (knob && gearInput.preview === null) knob.style.top = (GEAR_AUTO_TOP[st.gear] ?? 13) + '%';
          document.querySelectorAll('#gearLever .gl-mark').forEach((b) => b.classList.toggle('on', b.dataset.gear === st.gear));
        }
        $('btnSigLeft')?.classList.toggle('on', sig === 'left' || sig === 'hazard');
        $('btnSigRight')?.classList.toggle('on', sig === 'right' || sig === 'hazard');
        $('btnSigHazard')?.classList.toggle('on', sig === 'hazard');
        $('btnSideBrake')?.classList.toggle('on', !!st.sideBrake);
        const bi = $('btnIgnition'), bl = $('ignBtnLabel'), isEl = $('ignState');
        if (bi) bi.classList.toggle('on', !!st.ignition);
        if (bl) { const v = st.ignition ? 'STOP' : 'START'; if (bl.textContent !== v) bl.textContent = v; }
        if (isEl) { const v = st.ignition ? 'ON' : 'OFF'; if (isEl.textContent !== v) isEl.textContent = v; isEl.classList.toggle('on', !!st.ignition); }
        // 스티어링 휠 회전 = 누적 드래그각(1:1) · 손 뗀 뒤 0° 복원 · 키보드 조향과 동기 (stepWheelVisual 에서 갱신)
        const spin = $('driveWheelSpin');
        if (spin) spin.style.transform = `rotate(${wheelState.displayDeg.toFixed(1)}deg)`;
        const wheelEl = $('driveWheel');
        if (wheelEl) wheelEl.setAttribute('aria-valuenow', String(Math.round(_clampWheel(-wheelState.accumDeg / WHEEL.LOCK_DEG) * 100)));
        if (driveHudCache.ign !== st.ignition) { driveHudCache.ign = st.ignition; }
      }
      const ctx = $('ctxAction');
      if (ctx) {
        let cText = '', cShow = false, cDrive = false;
        if(st.transition){cShow=true;cText=st.transition==='enter'?(st.taking?'탈취 중…':'탑승 중…'):'하차 중…';}
        else if (st.driving) { cShow = true; cDrive = true; cText = '🚪 하차 (F)'; }
        else if (st.nearCar) { cShow = true; cText = `🚗 ${st.nearCar.name} ${st.nearCar.occupied?'탈취':'탑승'} (F)`; }
        if (driveHudCache.ctx !== cText) { driveHudCache.ctx = cText; ctx.textContent = cText; }
        if (driveHudCache.ctxShow !== cShow) { driveHudCache.ctxShow = cShow; ctx.classList.toggle('hidden', !cShow); }
        if (driveHudCache.ctxDrive !== cDrive) { driveHudCache.ctxDrive = cDrive; ctx.classList.toggle('driving', cDrive); }
      }
      const dm = $('btnDriveM');
      if (dm) { const show = st.driving || !!st.nearCar || !!st.transition; dm.classList.toggle('hidden', !show); dm.disabled=!!st.transition; const label=st.transition?(st.transition==='enter'?(st.taking?'탈취 중':'탑승 중'):'하차 중'):(st.driving?'하차':st.nearCar?.occupied?'탈취':'탑승'); if(dm.textContent!==label)dm.textContent=label; }
    }

    let baseMap = null, bigMapBase = null, baseMapPromise = null;
    function ensureBaseMap() {
      if (baseMap) return Promise.resolve(baseMap);
      if (!baseMapPromise) baseMapPromise = paintMapBase(world).then((c) => { baseMap = c; return c; });
      return baseMapPromise;
    }
    function setTime(name) {
      const p = world.setTimeOfDay(name);
      charLight.intensity = 0.15 + p.nightK * 1.9;
      $('timeSel').value = world.time;
      const tb = $('timeBadge'); tb.textContent = p.label;
      tb.className = 'badge ' + (world.time === 'golden' ? 'gold' : world.time === 'night' ? 'night' : '');
      toast('시간대: ' + p.label);
      if (baseMap) { /* 미니맵 색은 동일 */ }
      if (!$('bigmap').classList.contains('hidden')) drawBigMap();
    }
    function setAvatar(id) {
      const p = rig.setPreset(id);
      document.querySelectorAll('.av-card').forEach((c) => c.classList.toggle('on', c.dataset.preset === id));
      toast('외형: ' + p.name);
      try { localStorage.setItem('busan-realistic-preset', id); localStorage.removeItem('busan-realistic-outfit'); } catch {}
    }
    function setRandomAvatar(outfit) {
      const o = outfit || randomOutfit(Math.random);
      rig.setOutfit(o);
      document.querySelectorAll('.av-card').forEach((c) => c.classList.toggle('on', c.dataset.preset === '__random'));
      toast('🎲 랜덤 코디: ' + outfitSummary(o), 2600);
      try { localStorage.setItem('busan-realistic-outfit', JSON.stringify(o)); localStorage.setItem('busan-realistic-preset', '__random'); } catch {}
      return o;
    }
    try {
      const savedOutfit = localStorage.getItem('busan-realistic-outfit');
      const saved = localStorage.getItem('busan-realistic-preset');
      let restored = false;
      if (saved === '__random' && savedOutfit) {
        const o = JSON.parse(savedOutfit);
        if (o && o.top && o.bottom && o.shoes && o.hair) {
          rig.setOutfit(o);
          document.querySelectorAll('.av-card').forEach((c) => c.classList.toggle('on', c.dataset.preset === '__random'));
          restored = true;
        }
      }
      if (!restored) {
        if (saved && AVATAR_PRESETS.some((p) => p.id === saved)) setAvatar(saved);
        else setAvatar('vice');
      }
    } catch { setAvatar('vice'); }

    function travel(id) {
      const lm = landmarkById(id);
      if (!lm) return false;
      if (drive.isDriving()) drive.exit(true);
      scope.exit();
      let ok = false;
      if (lm.deckY !== undefined) {
        // 복층 교량 위(광안대교 상층·하층, 부산항대교)로 이동
        const deck = world.roads.bridgeHeightAt(lm.x, lm.z) ?? lm.deckY;
        world.setRefY(deck);
        controls.placeAt(lm.x + (lm.spawn?.[0] || 0), lm.z + (lm.spawn?.[1] || 0), deck, lm.yaw || 0);
        controls.cam.yaw = lm.camYaw ?? Math.PI; controls.cam.pitch = lm.camPitch ?? 0.2;
        controls.cam.targetDist = lm.camDist ?? 16; controls.cam.dist = controls.cam.targetDist;
        ok = true;
      } else {
        world.setRefY(lm.spawn?.[2] ?? 0);
        ok = controls.travelToLandmark(id);
        world.setRefY(controls.player.y);
      }
      if (ok) {
        controls.cam.targetDist = lm.deckY !== undefined ? (lm.camDist ?? 16) : 6.2; controls.cam.dist = controls.cam.targetDist; controls.cam.pitch = lm.deckY !== undefined ? (lm.camPitch ?? 0.2) : 0.19;
        freeCam = null;
        if (world.roads.traffic.recenter) world.roads.traffic.recenter(controls.player.x, controls.player.z);
        toast('이동: ' + lm.name);
        $('quick').classList.add('collapsed');
      }
      return ok;
    }
    function openBigMap() {
      ensureBaseMap();
      $('bigmap').classList.remove('hidden');
      drawBigMap();
      const bl = $('bigmapList');
      if (!bl.childElementCount) {
        for (const l of landmarks) {
          const b = document.createElement('button'); b.type = 'button'; b.textContent = '📍 ' + l.name;
          b.addEventListener('click', () => { travel(l.id); $('bigmap').classList.add('hidden'); });
          bl.append(b);
        }
      }
    }
    function drawBigMap() {
      const cv = $('bigmapCanvas'), cx = cv.getContext('2d');
      if (!baseMap) { ensureBaseMap(); return; }
      cx.clearRect(0, 0, cv.width, cv.height);
      cx.drawImage(baseMap, 0, 0, cv.width, cv.height);
      const k = cv.width / (MAP_SPAN * 2);
      const mx = (wx) => (wx + MAP_SPAN) * k, mz = (wz) => (wz + MAP_SPAN) * k;
      cx.font = 'bold 15px "Noto Sans KR", sans-serif';
      cx.textAlign = 'center'; cx.textBaseline = 'middle';
      for (const l of landmarks) {
        const lx = mx(l.x), lz = mz(l.z);
        cx.beginPath(); cx.arc(lx, lz, 7, 0, Math.PI * 2); cx.fillStyle = '#2a130a'; cx.fill();
        cx.beginPath(); cx.arc(lx, lz, 4.5, 0, Math.PI * 2); cx.fillStyle = '#ffb066'; cx.fill();
        cx.lineWidth = 4; cx.strokeStyle = 'rgba(8,12,18,0.85)'; cx.strokeText(l.name, lx, lz - 15);
        cx.fillStyle = '#fff2e2'; cx.fillText(l.name, lx, lz - 15);
      }
      // 현재 위치
      const p = controls.player;
      const px = mx(p.x), pz = mz(p.z);
      cx.save(); cx.translate(px, pz);
      const dx = Math.sin(p.facingYaw - controls.cam.yaw), dy = Math.cos(p.facingYaw - controls.cam.yaw);
      cx.rotate(Math.atan2(-dx, dy) + Math.PI);
      cx.beginPath(); cx.moveTo(0, -11); cx.lineTo(8, 8); cx.lineTo(0, 4); cx.lineTo(-8, 8); cx.closePath();
      cx.fillStyle = '#ffffff'; cx.strokeStyle = '#0a1018'; cx.lineWidth = 2.5; cx.fill(); cx.stroke();
      cx.restore();
      // 한강 라벨
      cx.font = 'italic bold 20px "Noto Sans KR", sans-serif';
      cx.fillStyle = 'rgba(200,230,255,0.8)'; cx.strokeStyle = 'rgba(8,16,28,0.7)'; cx.lineWidth = 4;
      cx.strokeText('부산 앞바다', mx(520), mz(-140)); cx.fillText('부산 앞바다', mx(520), mz(-140));
    }
    $('bigmapCanvas').addEventListener('click', (e) => {
      const cv = $('bigmapCanvas'), r = cv.getBoundingClientRect();
      const wx = ((e.clientX - r.left) / r.width - 0.5) * MAP_SPAN * 2;
      const wz = ((e.clientY - r.top) / r.height - 0.5) * MAP_SPAN * 2;
      let near = null, nd = 1e9;
      for (const l of landmarks) { const d = Math.hypot(l.x - wx, l.z - wz); if (d < nd) { nd = d; near = l; } }
      if (near && nd < 260) { travel(near.id); }
      else { if(drive.isDriving())drive.exit(true); freeCam = null; controls.placeAt(wx, wz); toast('이동: ' + Math.round(wx) + ', ' + Math.round(wz)); }
      $('bigmap').classList.add('hidden');
    });

    /* ---------- 미니맵 ---------- */
    const mmCv = $('minimap'), mmCtx = mmCv.getContext('2d');
    const MM = mmCv.width;
    const RADAR_RANGE = 240; // 미니맵 반경(m)
    function drawMinimap() {
      if (!baseMap) { ensureBaseMap(); return; }
      const p = controls.player, yaw = controls.cam.yaw;
      const kBase = baseMap.width / (MAP_SPAN * 2); // base px per meter
      const viewMeters = RADAR_RANGE * 2.05;
      const srcMeters = viewMeters;
      const sx = (p.x + MAP_SPAN) * kBase - srcMeters * kBase / 2;
      const sy = (p.z + MAP_SPAN) * kBase - srcMeters * kBase / 2;
      const sw = srcMeters * kBase;
      mmCtx.clearRect(0, 0, MM, MM);
      mmCtx.save();
      // 둥근 사각 클립
      const r = 34;
      mmCtx.beginPath();
      mmCtx.moveTo(r, 0); mmCtx.arcTo(MM, 0, MM, MM, r); mmCtx.arcTo(MM, MM, 0, MM, r);
      mmCtx.arcTo(0, MM, 0, 0, r); mmCtx.arcTo(0, 0, MM, 0, r); mmCtx.closePath(); mmCtx.clip();
      mmCtx.fillStyle = '#131c26'; mmCtx.fillRect(0, 0, MM, MM);
      mmCtx.translate(MM / 2, MM / 2);
      mmCtx.rotate(yaw);
      mmCtx.imageSmoothingEnabled = true;
      mmCtx.drawImage(baseMap, sx, sy, sw, sw, -MM / 2, -MM / 2, MM, MM);
      // 랜드마크 아이콘
      const scale = MM / srcMeters; // px per m
      mmCtx.font = 'bold 22px sans-serif'; mmCtx.textAlign = 'center'; mmCtx.textBaseline = 'middle';
      for (const l of landmarks) {
        const dx = (l.x - p.x) * scale, dz = (l.z - p.z) * scale;
        if (Math.hypot(dx, dz) > MM / 2 - 16) continue;
        mmCtx.beginPath(); mmCtx.arc(dx, dz, 9, 0, Math.PI * 2); mmCtx.fillStyle = '#20120a'; mmCtx.fill();
        mmCtx.beginPath(); mmCtx.arc(dx, dz, 5.5, 0, Math.PI * 2); mmCtx.fillStyle = '#ffb066'; mmCtx.fill();
      }
      mmCtx.restore();

      // 시야 콘
      mmCtx.save(); mmCtx.translate(MM / 2, MM / 2);
      const cone = mmCtx.createLinearGradient(0, 0, 0, -MM * 0.46);
      cone.addColorStop(0, 'rgba(150,215,255,0.30)'); cone.addColorStop(1, 'rgba(150,215,255,0)');
      mmCtx.fillStyle = cone;
      mmCtx.beginPath(); mmCtx.moveTo(0, 0); mmCtx.lineTo(-MM * 0.23, -MM * 0.46); mmCtx.lineTo(MM * 0.23, -MM * 0.46); mmCtx.closePath(); mmCtx.fill();
      // 플레이어 화살표 (바라보는 방향)
      const f = p.facingYaw - yaw;
      const ang = Math.PI - f;
      mmCtx.rotate(ang);
      mmCtx.beginPath(); mmCtx.moveTo(0, -17); mmCtx.lineTo(12, 13); mmCtx.lineTo(0, 6); mmCtx.lineTo(-12, 13); mmCtx.closePath();
      mmCtx.fillStyle = '#ffffff'; mmCtx.strokeStyle = '#0b121b'; mmCtx.lineWidth = 4; mmCtx.fill(); mmCtx.stroke();
      mmCtx.restore();
    }
    function drawBigMapPlayer() { if (!$('bigmap').classList.contains('hidden')) drawBigMap(); }

    /* ---------- 상태 ---------- */
    let freeCam = null;
    function setFreeCam(pos, target, fov = 58) {
      if (drive?.isDriving()) drive.exit(true);
      scope?.exit();
      freeCam = { pos: pos.slice(), target: target.slice(), fov };
      camera.position.set(...pos); camera.lookAt(...target);
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    }
    function clearFreeCam() { freeCam = null; }
    function focusNpc(index, front = 2.0, sideOff = 0.35, height = 1.05) {
      const n = npcs.npcs[index];
      if (!n) return null;
      const yaw = n.yaw + sideOff;
      const cx = n.x + Math.sin(yaw) * front, cz = n.z + Math.cos(yaw) * front;
      const cy = Math.max(n.y + height + 0.08, world.heightAt(cx, cz) + 0.85);
      setFreeCam([cx, cy, cz], [n.x, n.y + height, n.z], 46);
      return { ...npcs.getPedestrians()[index] };
    }
    function viewLandmark(id) {
      const v = world.landmarkViews[id];
      if (!v) return false;
      setFreeCam(v.pos, v.target, v.fov || 58);
      return true;
    }

    /* ---------- 렌더 루프 ---------- */
    let last = performance.now();
    let fpsAcc = 0, fpsCount = 0, fpsVal = 0, frameCount = 0, uiAcc = 0;
    const resize = () => {
      const w = window.innerWidth, h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
      document.body.classList.toggle('narrow', w <= 900);
    };
    window.addEventListener('resize', resize);

    const modeBadge = $('modeBadge'), areaName = $('areaName'), coordsEl = $('coords');
    function updateHud() {
      const s = controls.getState();
      const p = controls.player;
      // 구역 이름
      let area = null;
      for (const l of landmarks) if (Math.hypot(l.x - p.x, l.z - p.z) < 330) { area = l.name; break; }
      if (!area && !inLand(p.x, p.z)) area = '부산 앞바다';
      if (!area) {
        const pk = parkAt(p.x, p.z); if (pk) area = pk.park.name;
      }
      if (!area) {
        let bd = null, bq = 9;
        for (const d of districts) { const q = ((p.x - d.x) / d.rx) ** 2 + ((p.z - d.z) / d.rz) ** 2; if (q < 1 && q < bq) { bq = q; bd = d; } }
        area = bd ? bd.name : '부산';
      }
      areaName.textContent = '부산 · ' + area;
      coordsEl.textContent = `x ${Math.round(p.x)} · z ${Math.round(p.z)} · 고도 ${Math.round(p.y)}m · ${(fpsVal || 0).toFixed(0)} fps`;
      let label = '걷기 1.8m/s', cls = '';
      if (drive.isTransitioning()) {label=drive.getState().transition==='enter'?'탑승 중':'하차 중';cls='sprint';}
      else if (drive.isDriving()) { label = '🚗 주행 ' + drive.getState().speedKmh + ' km/h'; cls = 'sprint'; }
      else if (controls.state.fly) { label = '🕊️ 비행 40m/s'; cls = 'fly'; }
      else if (p.swim) { label = '수영'; cls = ''; }
      else if (controls.state.sprint) { label = '⚡ 질주 7.2m/s'; cls = 'sprint'; }
      else if (p.running) { label = '달리기 4.8m/s'; cls = ''; }
      modeBadge.textContent = label;
      modeBadge.className = 'badge ' + cls;
    }

    // 핸들 시각 상태: 드래그 중 1:1 · 손 뗀 뒤 부드러운 0° 복원 · 키보드(A/D·←/→) 조향각과 매끈 동기화
    function stepWheelVisual(dt) {
      if (!drive?.isDriving?.()) return;
      if (cockpitInput.wheelPointerId !== null) return; // 드래그 중엔 pointermove 가 accumDeg=displayDeg 1:1 처리
      if (wheelState.mode === 'release') {
        wheelState.displayDeg += (0 - wheelState.displayDeg) * (1 - Math.exp(-dt * WHEEL.AUTO_CENTER_RATE));
        if (Math.abs(wheelState.displayDeg) < 0.05) { wheelState.displayDeg = 0; wheelState.mode = 'follow'; }
        wheelState.accumDeg = wheelState.displayDeg;
        return;
      }
      const K = controls.keys || new Set();
      const keySteer = (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) - (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0);
      if (keySteer !== 0) wheelState.mode = 'follow';
      const st = drive.getState();
      const target = _clampWheel(-(st.steer || 0) * WHEEL.LOCK_DEG);
      wheelState.displayDeg += (target - wheelState.displayDeg) * (1 - Math.exp(-dt * WHEEL.FOLLOW_RATE));
      if (Math.abs(target - wheelState.displayDeg) < 0.05) wheelState.displayDeg = target;
      wheelState.accumDeg = wheelState.displayDeg;
    }

    /* ---------- 멀티 상태 샘플 (아바타 + 차량 + 단발 액션) ---------- */
    let _lookRef = null, _lookCache = null;
    function currentLook() {
      const o = rig.outfit || null;
      if (o !== _lookRef) { _lookRef = o; _lookCache = o ? { p: rig.preset, o } : { p: rig.preset }; }
      return _lookCache;
    }
    function sampleNetState() {
      const p = controls.player;
      const w = weapons.getState();
      const act = drive.isTransitioning()?null:drive.active;
      let moveMode = 'walk';
      if (act) moveMode = 'drive';
      else if (controls.state.fly) moveMode = 'fly';
      else if (p.swim) moveMode = 'swim';
      else if (controls.state.sprint) moveMode = 'sprint';
      else if (p.running) moveMode = 'run';
      return {
        x: p.x, y: p.y, z: p.z, yaw: p.facingYaw, speed: p.speed || 0, moveMode,
        onGround: !!p.onGround, swim: !!p.swim, punchSeq, weaponId: w.id || '',
        inCar: !!act, carId: act ? act.def.id : '', carColor: act ? act.def.color : '',
        carX: act ? act.x : 0, carY: act ? act.y : 0, carZ: act ? act.z : 0, carYaw: act ? act.heading : 0,
        steer: act ? act.steer : 0, carSpeed: act ? act.vF : 0, signal: act ? (act.signal || 'off') : 'off',
        hazard: !!act && act.signal === 'hazard', brake: act ? !!(act.braking || act.sideBrake || act.handbrake) : false,
        lights: act ? !!act.lights : false,
        look: currentLook(),
      };
    }

    let overlayAt=0;
    function animate(now) {
      if(document.hidden||window.__SEOUL_CONTEXT_LOST__){last=now;requestAnimationFrame(animate);return;}
      const rawDt = Math.max(0.001, (now - last) / 1000);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      fpsAcc += dt; fpsCount++;
      if (fpsAcc >= 0.5) { fpsVal = fpsCount / fpsAcc; fpsAcc = 0; fpsCount = 0; controls.state.fps = fpsVal; }
      const p = controls.player;
      // 복층 교량(광안대교) — 현재 기준 높이(플레이어/탑승 차량) 기준으로 가까운 층을 지면으로 선택
      world.setRefY(drive.isDriving() ? (drive.active?.y ?? p.y) : p.y);
      fist.update(dt);
      if (freeCam) {
        scope.exit();
        camera.position.set(freeCam.pos[0], freeCam.pos[1], freeCam.pos[2]);
        camera.lookAt(freeCam.target[0], freeCam.target[1], freeCam.target[2]);
        if (Math.abs(camera.fov - freeCam.fov) > 0.01) { camera.fov = freeCam.fov; camera.updateProjectionMatrix(); }
        weapons.update(dt);
        drive.update(dt);
        rig.update(dt, { phase: 0, moving: false, running: false, onGround: true, vy: 0, speed: 0, facingYaw: p.facingYaw, hold: weapons.getHold(), punch: fist.getPose() });
      } else if (drive.isDriving()) {
        // 차량 주행: controls.update(보행 물리·카메라) 대신 drive 가 물리·3인칭 추적 카메라를 담당
        drive.update(dt);
        weapons.update(dt);
        if(!drive.isDriving()) rig.update(dt, { phase: 0, moving: false, running: false, onGround: true, vy: 0, speed: 0, facingYaw: p.facingYaw, hold: weapons.getHold() });
      } else {
        controls.update(dt);
        // 무기 장착 중·주먹질 중 정지 상태에서는 카메라(조준점) 방향으로 몸을 돌린다 (GTA식 조준)
        if ((weapons.currentlyArmed() || fist.isPunching()) && !p.moving && !p.swim && !controls.state.fly) {
          const ta = controls.cam.yaw + Math.PI;
          let da = ((ta - p.facingYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
          p.facingYaw += da * Math.min(1, dt * 10);
          rig.group.rotation.y = p.facingYaw;
        }
        scope.update(dt);
        weapons.update(dt);
        rig.update(dt, {
          phase: p.phase, moving: p.moving, running: p.running, onGround: p.onGround,
          vy: p.vy, speed: p.speed, facingYaw: p.facingYaw, swim: p.swim,
          hold: weapons.getHold(),
          punch: fist.getPose(),
        });
        drive.update(dt);
        if (scope.isScoped()) scope.applyCamera();
      }
      combat.update(dt);
      effects.update(dt);
      npcs.update(dt, controls.player);
      world.update(dt, camera);
      stepWheelVisual(Math.min(0.5, rawDt));
      if(now-overlayAt>66){overlayAt=now;drawMinimap();updateWeaponHud(false);updateDriveHud();}
      // ---- 멀티 동기화: 내 상태 송신(~12Hz 스로틀) + 다른 플레이어 3D 보간/렌더 ----
      if (peerNet && peerRenderer) {
        try {
          peerNet.sendState(sampleNetState());
          peerNet.tick();
          peerRenderer.update(dt, peerNet.peers);
        } catch (e) { if (!animate._netWarned) { animate._netWarned = true; console.warn('[busan-multi] tick', e); } }
      }
      uiAcc += dt;
      if (uiAcc > 0.12) { uiAcc = 0; updateHud(); drawBigMapPlayer(); }
      renderer.render(scene, camera);
      frameCount++;
      if (window.__busanRealistic) window.__busanRealistic.frames = frameCount;
      requestAnimationFrame(animate);
    }

    window.__busanRealistic = {
      ready: false, frames: 0, world, controls, rig, camera, scene, renderer, state: controls.state,
      softwareGL, rendererName, landmarks, setTimeOfDay: setTime, setAvatarPreset: setAvatar,
      npcs, setRandomAvatar, randomOutfit, outfitSummary, presetOutfit, wardrobeCatalog: catalogStats(),
      getPedestrians: () => npcs.getPedestrians(), npcStats: () => npcs.getStats(),
      getWheelState: () => ({ accumDeg: +wheelState.accumDeg.toFixed(2), displayDeg: +wheelState.displayDeg.toFixed(2), mode: wheelState.mode, centerMode: wheelState.centerMode, lockDeg: WHEEL.LOCK_DEG, dragging: cockpitInput.wheelPointerId !== null }),
      focusNpc, viewLandmark, setFreeCam, clearFreeCam, travel,
      fist, getFistState: () => fist.getState(), punch: () => fist.punch(),
      weapons, effects, sfx, combat, equipWeapon, selectCategory, cycleWeapon, flashHitMarker, toggleWeaponPanel,
      drive, scope, getPhysics, PHYSICS_TABLE, MISSING_SPECS, R7_MATCH, specCard, formatSpecLine,
      multi: peerNet ? { net: peerNet, peers: peerRenderer, channel: BUSAN_CHANNEL, worldId: BUSAN_WORLD_ID, sampleState: sampleNetState } : null,
      get vehicleSpecs() { return drive.carList().map((c) => specCard(c.id)); },
      summonVehicle: (id) => { const inst = drive.summon(id); return inst ? { id: inst.def.id, serial: inst.serial, x: +inst.x.toFixed(1), z: +inst.z.toFixed(1), count: drive.cars.length } : null; }, enterVehicle: () => drive.enter(), exitVehicle: () => drive.exit(), toggleGaragePanel,
      toggleScope: () => scope.toggle(), getScopeState: () => scope.getState(), getDriveState: () => drive.getState(),
      getMemoryStats:()=>({geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,drawCalls:renderer.info.render.calls,pixelRatio:renderer.getPixelRatio(),npcMaterialized:npcs.getStats().materialized}),
      getWeaponState: () => weapons.getState(),
      getCombatStats: () => (combat ? combat.getStats() : null),
      getEffectStats: () => effects.stats(),
      weaponCatalog: { total: WEAPONS.length, categories: weaponCategoryStats(), ids: WEAPONS.map((w) => w.id) },
      weaponButtons: () => syncWeaponButtons(),
      weaponCapabilitiesFor: (st) => weaponCapabilities(st),
      setQuality: (q) => { quality = q; gfxRadius = 0; applyQuality(); },
      setGfxPreset: (q) => { quality = q; gfxRadius = 0; applyQuality(); },
      getGfxPreset: () => quality,
      setRenderDistance: (r) => { gfxRadius = r; applyQuality(); },
      getRenderStats: () => ({ preset: quality, radius: gfxRadius, world: world.getRenderStats(), render: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }, heap: (performance.memory ? { usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(1) } : null) }),
      getState: () => ({ ...controls.getState(), time: world.time, preset: rig.preset, fps: fpsVal, freeCam: !!freeCam, stats: world.stats, npcStats: npcs.getStats(), carStats: world.roads.traffic.getStats ? world.roads.traffic.getStats() : null }),
      errors: window.__BUSAN_REAL_ERRORS__,
      setView: (x,z,yaw,pitch=.2,dist=8,yOverride)=>{if(drive.isDriving())drive.exit(true);return controls.setView(x,z,yaw,pitch,dist,yOverride);},
      placeAt: (x, z, y, yaw) => {if(drive.isDriving())drive.exit(true);return controls.placeAt(x,z,y,yaw);},
      setRefY: (y) => world.setRefY(y),
      debug: { paintMapBase, world, npcs },
    };

    // 첫 프레임 (미니맵 베이스 준비 포함)
    try { await ensureBaseMap(); } catch (e) {}
    setTime('golden');
    renderer.render(scene, camera);
    await nextFrame(); await nextFrame();
    drawMinimap(); updateHud();
    setLoading('완료!', 1);
    $('loading').classList.add('hide');
    setTimeout(() => $('loading').hidden = true, 600);
    window.__busanRealistic.ready = true;
    window.__busanRealistic.bootedAt = Date.now();
    document.documentElement.dataset.busanRealisticReady = '1';
    last = performance.now();
    requestAnimationFrame(animate);
  } catch (err) {
    console.error('[busan-realistic] 부팅 실패', err);
    window.__BUSAN_REAL_ERRORS__.push(String(err?.message || err));
    if (loadText) loadText.textContent = '불러오기 실패: ' + (err?.message || err);
  }
}

checkGate();

// 🏙️ 서울 맵 3D 로블록스 스타일 탐험 — 테스트 기능 진입점
import * as T from '../landing/vendor/three.module.min.js';
import { PARTS, SLOTS, DEFAULTS } from '../avatar-parts.js?v=71fix2';
import { normalize } from '../avatar.js?v=71fix2';
import { loadSeoulMap } from './mapdata.js?v=20261217seoul16';
import { createWorld } from './world.js?v=20261217seoul19';
import { createControls } from './controls.js?v=20261217seoul16';
import { createRig, verifyCoverage, getDescriptor, SKIN_DESCRIPTORS } from './avatar3d.js?v=20261217seoul16';
import { loadPlayerAvatar } from './session.js?v=20261217seoul16';
import { initUI } from './ui.js?v=20261217seoul16';

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

window.__SEOUL_ERRORS__ = [];
window.addEventListener('error', (e) => {
  window.__SEOUL_ERRORS__.push(String(e.message || e.error || e));
  const t = $('loadText');
  if (t && !window.__SEOUL_WORLD__?.ready) t.textContent = '오류: ' + (e.message || e.error);
});
window.addEventListener('unhandledrejection', (e) => {
  window.__SEOUL_ERRORS__.push(String(e.reason?.message || e.reason || e));
});

const state = {
  avatarInfo: { source: 'guest', name: '' },
  currentAvatar: { ...DEFAULTS },
  fps: 0,
  errors: window.__SEOUL_ERRORS__,
};

async function boot() {
  const ui0 = {
    setLoading: (text, frac) => {
      const t = $('loadText'), b = $('loadBar');
      if (t) t.textContent = text;
      if (b) b.style.width = `${Math.round(frac * 100)}%`;
    },
  };
  ui0.setLoading('서울 500×500 타일 맵 불러오는 중…', 0.08);
  await nextFrame();

  const map = await loadSeoulMap();
  ui0.setLoading('3D 월드와 서울 지형을 준비하는 중…', 0.28);
  await nextFrame();

  const canvas = $('scene');
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    $('loadText').textContent = '이 브라우저에서는 WebGL 3D를 켤 수 없습니다: ' + err.message;
    throw err;
  }
  // 소프트웨어 렌더러(SwiftShader 등)는 해상도·시야 반경을 줄여 안정적으로 돌린다
  let rendererName = '';
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) rendererName = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
  } catch {}
  const softwareGL = /swiftshader|llvmpipe|software/i.test(rendererName);
  renderer.setPixelRatio(softwareGL ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  // GPU 컨텍스트 유실 대비 (복구 시 Three.js가 상태를 다시 올림)
  window.__SEOUL_CONTEXT_LOST__ = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    window.__SEOUL_CONTEXT_LOST__ = true;
    try { ui?.toast('그래픽 컨텍스트가 재설정되었습니다…'); } catch {}
  });
  canvas.addEventListener('webglcontextrestored', () => {
    window.__SEOUL_CONTEXT_LOST__ = false;
    try { ui?.toast('3D 화면이 복구되었습니다'); } catch {}
  });

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.1, 1100);

  const world = createWorld(scene, map);
  if (softwareGL) world.setRenderRadius(2);
  const rig = createRig();
  scene.add(rig.group);

  const isTouch = typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
  document.body.classList.toggle('touch', isTouch);
  if (window.innerWidth <= 980) document.body.classList.add('narrow');
  window.addEventListener('resize', () => document.body.classList.toggle('narrow', window.innerWidth <= 980));
  const controls = createControls({ camera, dom: canvas, map, world, rig, isTouch });
  controls.travelToLandmark('cityhall');
  controls.cam.yaw = Math.PI;
  controls.cam.pitch = 0.3;
  controls.cam.targetDist = 9;
  controls.cam.dist = 9;

  // 168종 매핑 전수 검사
  const coverage = verifyCoverage(PARTS);
  window.__SEOUL_COVERAGE__ = coverage;
  console.log(`[seoul-world] 3D 스킨 매핑 검사: ${coverage.mapped}/${coverage.total}, 미매핑 ${coverage.missing.length}건`, coverage.missing);

  ui0.setLoading('서울 도심 청크를 짓는 중…', 0.5);
  await nextFrame();
  world.warmup(controls.player.x, controls.player.z);

  // ----- UI -----
  let rigReadyResolve;
  const rigReady = new Promise((r) => { rigReadyResolve = r; });

  function randomAvatar() {
    const out = {};
    for (const slot of SLOTS) {
      const ids = Object.keys(PARTS[slot]);
      let pool = ids;
      if (['pet', 'aura', 'acc', 'hat'].includes(slot)) {
        const nonNone = ids.filter((id) => !id.endsWith('_none'));
        if (nonNone.length && Math.random() < 0.82) pool = nonNone;
      }
      out[slot] = pool[Math.floor(Math.random() * pool.length)];
    }
    return out;
  }

  let ui;
  async function applyAvatar(av, info) {
    const norm = normalize(av);
    state.currentAvatar = norm;
    if (info) state.avatarInfo = info;
    await rig.setAvatar(norm);
    if (ui) ui.setAvatar(norm, state.avatarInfo);
    rigReadyResolve?.(norm);
  }

  ui = initUI({
    map,
    controls,
    onEquip: (slot, id) => {
      // 테스트용 갈아입히기: 서버 저장 없이 즉시 3D 반영
      const next = { ...state.currentAvatar, [slot]: id };
      applyAvatar(next, state.avatarInfo);
    },
    onResetAvatar: () => applyAvatar({ ...DEFAULTS }, state.avatarInfo),
    onRandomAvatar: () => applyAvatar(randomAvatar(), state.avatarInfo),
  });

  controls.attachMobile({
    joyEl: $('joy'), knobEl: $('joyKnob'), jumpEl: $('btnJump'), runEl: $('btnRun'),
  });

  ui0.setLoading('기본 아바타와 로그인 정보를 불러오는 중…', 0.8);
  await nextFrame();

  // 1) 기본 아바타 즉시 적용
  await applyAvatar({ ...DEFAULTS }, { source: 'guest', name: '' });

  // 2) 로그인 계정의 장착 아바타가 있으면 자동 적용
  loadPlayerAvatar().then((sess) => {
    if (sess?.avatar) {
      const merged = normalize(sess.avatar);
      applyAvatar(merged, { source: sess.source, name: sess.name });
      ui.toast(`👤 ${sess.name || '로그인 계정'}의 아바타를 불러왔습니다`);
    } else {
      ui.setAvatar(state.currentAvatar, state.avatarInfo);
    }
  }).catch((err) => {
    console.warn('[seoul-world] 세션 아바타 로드 건너뜀', err);
    ui.setAvatar(state.currentAvatar, state.avatarInfo);
  });

  // ----- 렌더 루프 -----
  let last = performance.now();
  let fpsAcc = 0, fpsCount = 0, fpsVal = 0;
  let frameCount = 0;
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  function animate(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    fpsAcc += dt; fpsCount++;
    if (fpsAcc >= 0.5) { fpsVal = fpsCount / fpsAcc; fpsAcc = 0; fpsCount = 0; }
    controls.update(dt);
    const p = controls.player, cs = controls.state;
    rig.update(dt, {
      phase: p.phase, moving: p.moving, running: p.running, onGround: p.onGround, swim: p.swim, vy: p.vy, speed: p.speed,
    }, camera);
    world.update(dt, p, camera);
    const st = controls.getState();
    st.facingYaw = p.facingYaw;
    ui.update(st, fpsVal);
    state.fps = fpsVal;
    renderer.render(scene, camera);
    frameCount++;
    if (window.__SEOUL_WORLD__) window.__SEOUL_WORLD__.frames = frameCount;
    requestAnimationFrame(animate);
  }

  window.__SEOUL_WORLD__ = {
    ready: false, frames: 0, map, world, rig, controls, renderer, scene, camera, state, ui,
    coverage, softwareGL, rendererName,
    normalize,
    applyAvatar: (av, info) => applyAvatar(av, info),
    randomAvatar,
    equip: (slot, id) => applyAvatar({ ...state.currentAvatar, [slot]: id }, state.avatarInfo),
    travel: (id) => { const ok = controls.travelToLandmark(id); if (ok) ui.toast('이동: ' + id); return ok; },
    getState: () => ({ ...controls.getState(), facingYaw: controls.player.facingYaw, fps: fpsVal }),
    setShiftLock: (v) => controls.setShiftLock(v),
    errors: window.__SEOUL_ERRORS__,
    debug: { SKIN_DESCRIPTORS, getDescriptor, PARTS },
  };

  // 첫 프레임 렌더 후 로딩 숨김
  renderer.render(scene, camera);
  window.__SEOUL_WORLD__.warmupAt = Date.now();
  await nextFrame();
  await nextFrame();
  ui0.setLoading('완료!', 1);
  ui.setAvatar(state.currentAvatar, state.avatarInfo);
  ui.hideLoading();
  window.__SEOUL_WORLD__.ready = true;
  window.__SEOUL_WORLD__.bootedAt = Date.now();
  document.documentElement.dataset.seoulWorldReady = '1';
  last = performance.now();
  requestAnimationFrame(animate);
}

boot().catch((err) => {
  console.error('[seoul-world] 부팅 실패', err);
  window.__SEOUL_ERRORS__.push(String(err.message || err));
  const t = $('loadText');
  if (t) t.textContent = '불러오기 실패: ' + (err.message || err);
});

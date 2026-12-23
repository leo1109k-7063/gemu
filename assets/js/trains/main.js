/* =========================================================
   🚄 gemu 철도 3D 쇼케이스 — 진입점
   권한 게이트(Tester/Developer) · 렌더러 · 카메라 프리셋 · UI · 주행/출입문/조명/시간대
   ========================================================= */
import * as T from '../landing/vendor/three.module.min.js';
import { testerStatus, testerError } from '../tester-api.js?v=63';
import { TRAINS, TRAIN_MAP, CATS } from './data.js?v=20261223trains11';
import { buildTrain, disposeObject } from './model.js?v=20261223trains11';
import { createWorld } from './world.js?v=20261223trains11';

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const RUN_SPEED = 18;          // 18 m/s ≈ 65 km/h
const CAT_ICON = { line1: '🚇', highspeed: '🚅', itx: '🚆' };

window.__GEMU_TRAINS_ERRORS__ = [];
window.addEventListener('error', (e) => {
  window.__GEMU_TRAINS_ERRORS__.push(String(e.message || e.error || e));
  const t = $('loadText');
  if (t && !S.ready) t.textContent = '오류: ' + (e.message || e.error);
});
window.addEventListener('unhandledrejection', (e) => {
  window.__GEMU_TRAINS_ERRORS__.push(String(e.reason?.message || e.reason || e));
});

const S = {
  ready: false, train: null, trainId: null,
  scene: null, camera: null, renderer: null, world: null,
  cam: 'orbit', orbit: { theta: 0.82, phi: 0.2, zoom: 1 },
  camPos: new T.Vector3(), camTgt: new T.Vector3(), camFov: 45, camInit: false,
  running: false, speed: 0, doorTarget: 0, doorOpen: 0,
  headlights: false, interior: false, time: 'day',
  filter: 'all', view: null, interiorView: null, cabView: null,
  timeSec: 0, lastHud: 0,
};

function toast(msg, ms = 1700) {
  const t = $('trToast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

/* ==================== 권한 게이트 ==================== */
async function checkGate() {
  const gate = $('gate'), status = $('gateStatus');
  try {
    const role = await testerStatus();
    if (role && role.allowed === true) {
      gate.classList.add('hide');
      gate.hidden = true;
      start();
    } else {
      status.textContent = 'Tester 또는 Developer 권한이 있는 계정만 이용할 수 있습니다.';
      gate.dataset.state = 'denied';
    }
  } catch (e) {
    status.textContent = testerError(e);
    gate.dataset.state = 'error';
  }
}

/* ==================== 열차 선택기 UI ==================== */
function renderFilters() {
  const box = $('catFilter');
  box.replaceChildren();
  for (const c of CATS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${c.icon} ${c.label}`;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(S.filter === c.id));
    b.onclick = () => { S.filter = c.id; renderFilters(); renderTrainList(); };
    box.append(b);
  }
}
function filtered() {
  return TRAINS.filter((t) => S.filter === 'all' || t.cat === S.filter);
}
function renderTrainList() {
  const list = $('trainList');
  list.replaceChildren();
  for (const t of filtered()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'train-item';
    b.setAttribute('role', 'option');
    b.dataset.id = t.id;
    b.setAttribute('aria-selected', String(S.trainId === t.id));
    const nm = document.createElement('span'); nm.className = 'ti-name'; nm.textContent = `🚄 ${t.sel}`;
    const meta = document.createElement('span'); meta.className = 'ti-meta'; meta.textContent = `${t.year} · ${t.speed}`;
    const ico = document.createElement('span'); ico.className = 'ti-ico'; ico.textContent = CAT_ICON[t.cat] || '🚆';
    b.append(nm, ico, meta);
    b.onclick = () => selectTrain(t.id);
    list.append(b);
  }
}

function updateSpecCard(cfg) {
  $('specBadge').textContent = cfg.badge;
  $('specNumber').textContent = cfg.number ? `#${cfg.number}` : '';
  $('specName').textContent = cfg.name;
  $('specEra').textContent = cfg.year;
  $('specSpeed').textContent = cfg.speed;
  $('specMaker').textContent = cfg.maker;
  $('specFormation').textContent = cfg.formation;
  $('specDest').textContent = cfg.dest;
  $('specFeatures').textContent = cfg.features;
  for (const el of [$('specName'), $('specMaker'), $('specFormation'), $('specFeatures')]) {
    el.style.whiteSpace = ''; el.title = el.textContent;
  }
}

/* ==================== 카메라 프리셋 ==================== */
function orbitRadius() {
  const total = S.train ? S.train.total : 80;
  return (0.52 * total + 10) * S.orbit.zoom;
}
function presetView(name) {
  const tr = S.train;
  const total = tr ? tr.total : 80;
  const fovV = (S.camera.fov * Math.PI) / 180;
  if (name === 'front') {
    // 승강장(–z) 쪽에서 열차 정면 3/4 — 카메라·시선 경로가 승강장 기둥/가선주(z≥−2.35)와 무관한 z=−2.0 평면에 머문다
    const fx = total / 2;
    return { pos: new T.Vector3(fx + 5.6, 2.42, -2.0), target: new T.Vector3(fx - 1.5, 1.86, 0.05), fov: 40 };
  }
  if (name === 'side') {
    const halfH = Math.tan(fovV / 2) * Math.max(0.5, S.camera.aspect);
    const dist = (total / 2 + 5) / halfH + 3;
    return { pos: new T.Vector3(0, 5.4, dist), target: new T.Vector3(0, 2.0, 0), fov: 45 };
  }
  if (name === 'angle34') {
    // 약 40° 빗각 클로즈업 — 실제 3D 단차·베젤·해치 돌출을 비스듬히 증명하는 검수용 카메라
    const fx = total / 2;
    return { pos: new T.Vector3(fx + 2.56, 2.9, -2.12), target: new T.Vector3(fx - 0.35, 2.05, 0.0), fov: 48 };
  }
  if (name === 'closeup') {
    // 전면 초근접 클로즈업
    const fx = total / 2;
    return { pos: new T.Vector3(fx + 4.05, 2.32, -0.45), target: new T.Vector3(fx - 0.2, 2.12, 0.0), fov: 45 };
  }
  if (name === 'free' && S.freeCam) {
    return { pos: S.freeCam.pos.clone(), target: S.freeCam.target.clone(), fov: S.freeCam.fov || 40 };
  }
  if (name === 'cab' && S.cabView) {
    return { pos: S.cabView.eye.clone(), target: S.cabView.look.clone(), fov: 62 };
  }
  if (name === 'interior' && S.interiorView) {
    return { pos: S.interiorView.eye.clone(), target: S.interiorView.look.clone(), fov: 68 };
  }
  const r = orbitRadius();
  const th = S.orbit.theta, ph = S.orbit.phi;
  return {
    pos: new T.Vector3(Math.cos(ph) * Math.sin(th) * r, 2.1 + Math.sin(ph) * r, Math.cos(ph) * Math.cos(th) * r),
    target: new T.Vector3(total * 0.06, 2.15, 0), fov: 45,
  };
}
function markCamera() {
  for (const b of document.querySelectorAll('#camPresets .cam-btn')) {
    b.setAttribute('aria-pressed', String(b.dataset.cam === S.cam));
  }
}
function setCamera(name) {
  if (!['orbit', 'front', 'side', 'cab', 'interior', 'angle34', 'closeup', 'free'].includes(name)) return;
  if (name === 'cab' && !S.cabView) { toast('이 열차에는 운전실이 없습니다'); return; }
  if (name === 'interior' && !S.interiorView) { toast('객실 내부를 찾을 수 없습니다'); return; }
  S.cam = name;
  document.body.classList.toggle('cinema', name === 'cab' || name === 'interior');
  markCamera();
}

/* ==================== 시간대·액션 ==================== */
const TIME_LABEL = { day: '낮', sunset: '석양', night: '밤' };
function setTime(mode) {
  if (!TIME_LABEL[mode]) return;
  S.time = mode;
  document.body.dataset.time = mode;
  $('hudTime').textContent = TIME_LABEL[mode];
  for (const b of document.querySelectorAll('#timeSeg button')) b.setAttribute('aria-pressed', String(b.dataset.time === mode));
  if (S.world) S.world.setTime(mode);
  if (S.train) S.train.setNight(mode === 'night');
}
function updateActions() {
  const run = $('btnRun');
  run.setAttribute('aria-pressed', String(S.running));
  run.textContent = S.running ? '⏸ 주행 정지' : '▶ 주행 테스트';
  $('btnDoors').setAttribute('aria-pressed', String(S.doorTarget === 1));
  $('btnDoors').textContent = S.doorTarget === 1 ? '🚪 출입문 닫기' : '🚪 출입문 열기';
  $('btnHead').setAttribute('aria-pressed', String(S.headlights));
  $('btnInterior').setAttribute('aria-pressed', String(S.interior));
}
function setRunning(b) { S.running = !!b; updateActions(); toast(S.running ? '주행 테스트 시작 — 팬터그래프가 전차선에 접촉합니다' : '정차 — 팬터그래프 접촉 해제'); }
function setDoors(b) {
  if (S.running && b) { toast('주행 중에는 출입문을 열 수 없습니다'); return; }
  S.doorTarget = b ? 1 : 0; updateActions();
}
function setHeadlights(b) { S.headlights = !!b; if (S.train) S.train.setHeads(S.headlights); updateActions(); }
function setInterior(b) { S.interior = !!b; if (S.train) S.train.setInterior(S.interior); updateActions(); }

/* ==================== 열차 적재 ==================== */
function loadTrain(id) {
  const cfg = TRAIN_MAP[id] || TRAINS[0];
  if (S.train) {
    S.scene.remove(S.train.root);
    disposeObject(S.train.root);
    if (S.renderer && S.renderer.renderLists) S.renderer.renderLists.dispose();
    S.train = null;
  }
  const info = buildTrain(cfg, {clay: new URLSearchParams(location.search).get("clay") === "1"});
  S.scene.add(info.root);
  S.train = info;
  S.trainId = cfg.id;
  S.train.setDoorOpen(S.doorOpen);
  S.train.setInterior(S.interior);
  S.train.setHeads(S.headlights);
  S.train.setNight(S.time === 'night');
  // 운전실·객실 카메라 좌표 (월드)
  info.root.updateMatrixWorld(true);
  S.cabView = null; S.interiorView = null;
  if (info.parts.cabLocal) {
    const cg = info.cars[0]?.group || info.root;
    const eye = info.parts.cabLocal.eye.clone(), look = info.parts.cabLocal.look.clone();
    cg.localToWorld(eye); cg.localToWorld(look);
    S.cabView = { eye, look };
  }
  if (info.parts.interiorLocal) {
    const idx = info.parts.interiorCarIndex ?? 1;
    const cg = info.cars[idx]?.group || info.root;
    const eye = info.parts.interiorLocal.eye.clone(), look = info.parts.interiorLocal.look.clone();
    cg.localToWorld(eye); cg.localToWorld(look);
    S.interiorView = { eye, look };
  }
  S.orbit.zoom = 1;
  if (S.cam === 'cab' && !S.cabView) S.cam = 'orbit';
  if (S.cam === 'interior' && !S.interiorView) S.cam = 'orbit';
  document.body.classList.toggle('cinema', S.cam === 'cab' || S.cam === 'interior');
  updateSpecCard(cfg);
  renderTrainList();
  markCamera();
}
function selectTrain(id) {
  if (!TRAIN_MAP[id]) return false;
  loadTrain(id);
  return true;
}

/* ==================== 초기화 ==================== */
async function start() {
  const loadText = $('loadText'), loadBar = $('loadBar');
  const setLoading = (text, frac) => { if (loadText) loadText.textContent = text; if (loadBar) loadBar.style.width = `${Math.round(frac * 100)}%`; };
  try {
    setLoading('3D 렌더러를 준비하는 중…', 0.08);
    await nextFrame();
    const canvas = $('scene');
    // 소프트웨어 GL(SwiftShader)이면 안티앨리어싱·해상도를 낮춰 부드럽게 돌린다
    let softwareGL = false, rendererName = '';
    try {
      const tc = document.createElement('canvas');
      const tgl = tc.getContext('webgl2') || tc.getContext('webgl');
      if (tgl) {
        const ext = tgl.getExtension('WEBGL_debug_renderer_info');
        if (ext) rendererName = String(tgl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
        softwareGL = /swiftshader|llvmpipe|software/i.test(rendererName);
        const lose = tgl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      }
    } catch {}
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: !softwareGL, powerPreference: 'high-performance' });
    } catch (err) {
      loadText.textContent = '이 브라우저에서는 WebGL 3D를 켤 수 없습니다: ' + err.message;
      throw err;
    }
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(softwareGL ? 0.62 : Math.min(dpr, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    S.renderer = renderer; S.softwareGL = softwareGL;

    const scene = new T.Scene();
    S.scene = scene;
    const camera = new T.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.06, 1800);
    S.camera = camera;

    setLoading('서울역 승강장과 전차선을 짓는 중…', 0.3);
    await nextFrame();
    S.world = createWorld(scene, renderer);
    S.world.setTime(S.time);

    setLoading('열차 3D 모델을 조립하는 중…', 0.62);
    await nextFrame();
    renderFilters();
    renderTrainList();
    setTime('day');
    updateActions();
    loadTrain('k3110-round');
    setLoading('완성!', 0.98);
    await nextFrame();

    // UI 바인딩
    for (const b of document.querySelectorAll('#camPresets .cam-btn')) b.onclick = () => setCamera(b.dataset.cam);
    $('btnRun').onclick = () => setRunning(!S.running);
    $('btnDoors').onclick = () => setDoors(S.doorTarget !== 1);
    $('btnHead').onclick = () => setHeadlights(!S.headlights);
    $('btnInterior').onclick = () => setInterior(!S.interior);
    for (const b of document.querySelectorAll('#timeSeg button')) b.onclick = () => setTime(b.dataset.time);
    $('specToggle').onclick = () => $('specCard').classList.toggle('collapsed');
    // 스펙 카드는 기본 접힌 슬림 카드(열차를 가리지 않게) — 토글로 펼친다
    $('specCard').classList.add('collapsed');
    $('specCard').querySelector('h1').style.paddingRight = '34px';

    // 포인터 드래그(궤도 회전)·휠(줌)
    let dragging = false, lastX = 0, lastY = 0;
    canvas.addEventListener('pointerdown', (e) => {
      if (S.cam !== 'orbit') return;
      dragging = true; lastX = e.clientX; lastY = e.clientY;
      canvas.classList.add('dragging');
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      S.orbit.theta = clamp(S.orbit.theta - dx * 0.0052, -1.38, 1.45);
      S.orbit.phi = clamp(S.orbit.phi + dy * 0.0042, 0.03, 1.25);
    });
    const endDrag = (e) => {
      dragging = false; canvas.classList.remove('dragging');
      try { canvas.releasePointerCapture?.(e.pointerId); } catch {}
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('wheel', (e) => {
      if (S.cam !== 'orbit') return;
      e.preventDefault();
      S.orbit.zoom = clamp(S.orbit.zoom * (1 + e.deltaY * 0.0011), 0.38, 3.4);
    }, { passive: false });

    // 키보드
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (k === 'r') setRunning(!S.running);
      else if (k === 'd') setDoors(S.doorTarget !== 1);
      else if (k === 'h') setHeadlights(!S.headlights);
      else if (k === 'l') setInterior(!S.interior);
      else if (k === 't') { const seq = ['day', 'sunset', 'night']; setTime(seq[(seq.indexOf(S.time) + 1) % 3]); toast(`${TIME_LABEL[S.time]} 시간대`); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const list = filtered();
        const i = Math.max(0, list.findIndex((t) => t.id === S.trainId));
        const ni = (i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length;
        selectTrain(list[ni].id);
      } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
        setCamera(['orbit', 'front', 'side', 'cab', 'interior'][Number(e.key) - 1]);
      }
    });
    window.addEventListener('resize', () => {
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); window.__GEMU_TRAINS_ERRORS__.push('webglcontextlost'); });

    //루프
    let last = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.25, Math.max(0.001, (now - last) / 1000)); last = now;
      S.timeSec += dt;
      // 속도·문
      const targetSpeed = S.running ? RUN_SPEED : 0;
      S.speed += (targetSpeed - S.speed) * Math.min(1, dt * (S.running ? 1.15 : 2.1));
      if (S.speed < 0.004) S.speed = 0;
      S.doorOpen += (S.doorTarget - S.doorOpen) * Math.min(1, dt * 3.4);
      if (Math.abs(S.doorOpen - S.doorTarget) < 0.002) S.doorOpen = S.doorTarget;
      const tr = S.train;
      if (tr) {
        tr.setDoorOpen(S.doorOpen);
        tr.update(dt, S.timeSec, S.speed);
      }
      if (S.world) { S.world.update(dt, S.speed); if (S.world.setWireVisible) S.world.setWireVisible(!['front', 'angle34', 'closeup', 'free'].includes(S.cam)); }
      // 카메라
      const want = presetView(S.cam);
      if (!S.camInit) { S.camPos.copy(want.pos); S.camTgt.copy(want.target); S.camFov = want.fov; S.camInit = true; }
      const k = 1 - Math.exp(-dt * (S.cam === 'orbit' ? 9 : 6));
      S.camPos.lerp(want.pos, k); S.camTgt.lerp(want.target, k); S.camFov += (want.fov - S.camFov) * k;
      camera.position.copy(S.camPos); camera.lookAt(S.camTgt);
      if (Math.abs(camera.fov - S.camFov) > 0.01) { camera.fov = S.camFov; camera.updateProjectionMatrix(); }
      // HUD
      if (now - S.lastHud > 140) {
        S.lastHud = now;
        const hs = $('hudState');
        if (S.speed > 0.5) {
          hs.textContent = `주행 ${Math.round(S.speed * 3.6)} km/h`;
          hs.classList.add('run');
        } else {
          hs.textContent = S.doorTarget ? '출입문 열림' : '정차 중';
          hs.classList.remove('run');
        }
      }
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    };
    installHook();
    S.ready = true;
    $('loading').classList.add('hide');
    setTimeout(() => { $('loading').hidden = true; }, 420);
    requestAnimationFrame(frame);
  } catch (err) {
    window.__GEMU_TRAINS_ERRORS__.push('start: ' + (err?.message || err));
    if (loadText) loadText.textContent = '오류: ' + (err?.message || err);
  }
}

/* ==================== 테스트 훅 ==================== */
function getState() {
  const tr = S.train;
  let bounds = null;
  if (tr) {
    try {
      tr.root.updateMatrixWorld(true);
      const b = new T.Box3().setFromObject(tr.root);
      bounds = { min: b.min.toArray(), max: b.max.toArray() };
    } catch (e) { bounds = { error: String(e) }; }
  }
  const cam = S.camera;
  return {
    ready: S.ready, trainId: S.trainId, name: tr?.cfg.name, cat: tr?.cfg.cat,
    total: tr ? +tr.total.toFixed(2) : 0, cars: tr?.cars.length || 0,
    speed: +S.speed.toFixed(3), running: S.running,
    doorOpen: +S.doorOpen.toFixed(3), doorTarget: S.doorTarget,
    headlights: S.headlights, interior: S.interior, time: S.time, isNight: !!(S.world && S.world.isNight),
    cam: S.cam,
    camPos: cam ? cam.position.toArray().map((v) => +v.toFixed(3)) : null,
    camFov: cam ? +cam.fov.toFixed(2) : 0,
    wheels: tr ? tr.parts.wheels.reduce((n, w) => n + w.positions.length, 0) : 0, doors: tr ? tr.parts.doors.reduce((n, d) => n + d.count, 0) : 0,
    wheelInst: !!tr?.parts.wheels.length, boxCount: tr?.boxCount || 0, cylCount: tr?.cylCount || 0,
    pantos: tr?.parts.pantos.length || 0, lamps: tr ? 2 : 0,
    wipers: tr?.parts.wipers.length || 0, sideMats: tr?.cars.length || 0,
    wheelAngle: tr ? +tr.wheelAngle.toFixed(4) : 0,
    pantoScale: tr ? +(tr.parts.pantos.length ? tr.state.raise : 0).toFixed(4) : 0,
    scroll: S.world ? +S.world.scroll.toFixed(3) : 0,
    hasCab: !!S.cabView, hasInterior: !!S.interiorView,
    bounds,
    errors: window.__GEMU_TRAINS_ERRORS__.slice(-6),
  };
}

function installHook() {
  window.__gemuTrains = {
  get ready() { return S.ready; },
  get trainId() { return S.trainId; },
  trains: TRAINS.map((t) => ({ id: t.id, name: t.name, cat: t.cat })),
  selectTrain, setCamera, setTime, setRunning, setDoors, setHeadlights, setInterior,
  setFreeCam(pos, target, fov) { S.freeCam = { pos: new T.Vector3(...pos), target: new T.Vector3(...target), fov: fov || 40 }; },
  getState,
  get scene() { return S.scene; },
  get world() { return S.world; },
  get renderer() { return S.renderer; },
  get camera() { return S.camera; },
  get train() { return S.train; },
};
}

checkGate();

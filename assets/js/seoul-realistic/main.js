// 🌆 구체적 스킨 탐험 — 진입점 (게이트 · 부팅 · UI · 미니맵 · 전체지도 · 시간대 · 외형)
import * as T from '../landing/vendor/three.module.min.js';
import { testerStatus, testerError } from '../tester-api.js?v=63';
import {
  landmarks, landmarkById, districts, riverSamples, riverHalfWidth, saetSamples, SAET_HALF, parks,
  WORLD_HALF, riverRel, parkAt, clamp, EYE_HEIGHT,
} from './map.js?v=20261224npc1';
import { createWorld, TIME_PRESETS } from './world.js?v=20261224npc1';
import { createAvatar, AVATAR_PRESETS } from './avatar.js?v=20261228human3';
import { createControls } from './controls.js?v=20261224npc1';
import { createNPCs } from './npcs.js?v=20261228human3';
import { randomOutfit, outfitSummary, catalogStats, presetOutfit } from './wardrobe.js?v=20261224npc1';

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const MAP_SPAN = 3600;

window.__SEOUL_REAL_ERRORS__ = [];
window.addEventListener('error', (e) => {
  window.__SEOUL_REAL_ERRORS__.push(String(e.message || e.error || e));
  const t = $('loadText');
  if (t && !window.__seoulRealistic?.ready) t.textContent = '오류: ' + (e.message || e.error);
});
window.addEventListener('unhandledrejection', (e) => {
  window.__SEOUL_REAL_ERRORS__.push(String(e.reason?.message || e.reason || e));
});

function toast(msg, ms = 1800) {
  const t = $('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

/* ==================== 권한 게이트 ==================== */
async function checkGate() {
  const gate = $('gate'), status = $('gateStatus');
  try {
    const role = await testerStatus();
    if (role && role.allowed === true) {
      gate.classList.add('hide'); gate.hidden = true;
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

/* ==================== 미니맵 베이스 페인팅 ==================== */
function paintMapBase(world) {
  const S = 1200;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const k = S / (MAP_SPAN * 2);
  const mx = (wx) => (wx + MAP_SPAN) * k, mz = (wz) => (wz + MAP_SPAN) * k;
  x.fillStyle = '#16222d'; x.fillRect(0, 0, S, S);
  // 구역 은은한 구분
  for (const d of districts) {
    const g = x.createRadialGradient(mx(d.x), mz(d.z), 10, mx(d.x), mz(d.z), Math.max(d.rx, d.rz) * k);
    g.addColorStop(0, 'rgba(60,82,104,0.33)'); g.addColorStop(1, 'rgba(60,82,104,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(mx(d.x), mz(d.z), d.rx * k, d.rz * k, 0, 0, Math.PI * 2); x.fill();
  }
  // 공원
  for (const p of parks) {
    x.fillStyle = p.lake ? '#255a78' : '#2c5a42';
    x.beginPath(); x.ellipse(mx(p.x), mz(p.z), p.rx * k, p.rz * k, 0, 0, Math.PI * 2); x.fill();
  }
  // 한강 · 샛강
  const strokePoly = (samples, wFn, color) => {
    x.strokeStyle = color; x.lineCap = 'round'; x.lineJoin = 'round';
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i], b = samples[i + 1];
      x.lineWidth = Math.max(1.5, wFn(a.x) * 2 * k);
      x.beginPath(); x.moveTo(mx(a.x), mz(a.z)); x.lineTo(mx(b.x), mz(b.z)); x.stroke();
    }
  };
  strokePoly(riverSamples, (v) => riverHalfWidth(v) + 10, '#2c6ea6');
  strokePoly(riverSamples, (v) => (riverHalfWidth(v) + 10) * 0.55, '#3d8cc8');
  strokePoly(saetSamples, () => SAET_HALF + 10, '#2c6ea6');
  // 호수
  for (const p of parks) if (p.lake) {
    x.fillStyle = '#3d8cc8'; x.beginPath(); x.ellipse(mx(p.x), mz(p.z), p.rx * 0.62 * k, p.rz * 0.62 * k, 0, 0, Math.PI * 2); x.fill();
  }
  // 도로
  const infos = world.roads.roadInfos;
  const drawRoad = (info, color, extra = 0) => {
    const w = Math.max(1.3, info.width * k + extra);
    x.strokeStyle = color; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round';
    const s = info.samples; x.beginPath();
    x.moveTo(mx(s[0].x), mz(s[0].z));
    for (let i = 2; i < s.length; i += 2) x.lineTo(mx(s[i].x), mz(s[i].z));
    x.lineTo(mx(s[s.length - 1].x), mz(s[s.length - 1].z)); x.stroke();
  };
  for (const info of infos) drawRoad(info, '#0c141c', 2.4);
  for (const info of infos) {
    const kind = info.def.kind;
    drawRoad(info, kind === 'expressway' ? '#eec56b' : kind === 'bridge' ? '#cfe0ef' : kind === 'street' ? '#9eb1c5' : '#dde6f0');
  }
  // 랜드마크 점
  for (const l of landmarks) {
    const lx = mx(l.x), lz = mz(l.z);
    x.beginPath(); x.arc(lx, lz, 7, 0, Math.PI * 2); x.fillStyle = '#20140c'; x.fill();
    x.beginPath(); x.arc(lx, lz, 4.4, 0, Math.PI * 2); x.fillStyle = '#ff9a5c'; x.fill();
  }
  return c;
}
// (샛강 샘플은 map.js 에서 직접 import)

/* ==================== 부팅 ==================== */
async function start() {
  const loadText = $('loadText'), loadBar = $('loadBar');
  const setLoading = (text, frac) => { if (loadText) loadText.textContent = text; if (loadBar) loadBar.style.width = `${Math.round(frac * 100)}%`; };
  try {
    setLoading('서울 7km 지형과 도로망을 준비하는 중…', 0.08);
    await nextFrame();

    const canvas = $('scene');
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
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
    const camera = new T.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.12, 16000);
    camera.rotation.order = 'YXZ';

    const isTouchEarly = typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
    const mobileLike = window.innerWidth <= 900 || isTouchEarly;
    const vehicleCount = mobileLike ? 60 : 108;
    const world = createWorld(scene, renderer, { low: softwareGL, mobile: mobileLike, vehicleCount });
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

    // 첫 스폰: 광화문광장(세종대로) 남쪽 → 광화문·북악산 뷰
    controls.travelToLandmark('gwanghwamun');
    controls.cam.targetDist = 5.4; controls.cam.dist = 5.4; controls.cam.pitch = 0.16;

    setLoading('서울 유동인구와 실차 교통을 준비하는 중…', 0.8);
    await nextFrame();
    const npcs = createNPCs(scene, { world, mobile: mobileLike, count: mobileLike ? 48 : 96, start: { x: controls.player.x, z: controls.player.z } });
    if (world.roads.traffic.recenter) world.roads.traffic.recenter(controls.player.x, controls.player.z);

    // UI 연결
    buildUI();

    controls.attachMobile({
      joyEl: $('joy'), knobEl: $('joyKnob'), jumpEl: $('btnJump'), runEl: $('btnRun'),
      sprintEl: $('btnSprintM'), flyEl: $('btnFlyM'),
    });

    setLoading('서울 도심을 짓는 중…', 0.9);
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
      $('btnAvatar').addEventListener('click', () => { $('avatarPanel').classList.toggle('hidden'); $('quick').classList.add('collapsed'); });
      $('avatarClose').addEventListener('click', () => $('avatarPanel').classList.add('hidden'));
      // 질주 · 비행 · 시점고정 · 품질
      $('btnSprint').addEventListener('click', () => controls.setSprint(!controls.state.sprint));
      $('btnFly').addEventListener('click', () => controls.setFly(!controls.state.fly));
      $('btnLock').addEventListener('click', () => controls.togglePointerLock());
      let quality = softwareGL ? 'normal' : 'high';
      const qBtn = $('btnQuality');
      const applyQuality = () => {
        world.setQuality(quality, renderer);
        qBtn.textContent = quality === 'high' ? '🎚️ 높음' : '🎚️ 보통';
      };
      qBtn.addEventListener('click', () => { quality = quality === 'high' ? 'normal' : 'high'; applyQuality(); toast('그래픽 품질: ' + (quality === 'high' ? '높음' : '보통')); });
      if (softwareGL) applyQuality();

      // 전체 지도
      $('btnMap').addEventListener('click', openBigMap);
      $('bigmapClose').addEventListener('click', () => $('bigmap').classList.add('hidden'));
      $('bigmap').addEventListener('click', (e) => { if (e.target === $('bigmap')) $('bigmap').classList.add('hidden'); });
      window.addEventListener('keydown', (e) => {
        const tag = e.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (e.code === 'KeyM') { if ($('bigmap').classList.contains('hidden')) openBigMap(); else $('bigmap').classList.add('hidden'); }
        if (e.code === 'Escape') { $('bigmap').classList.add('hidden'); $('avatarPanel').classList.add('hidden'); }
      });
    }

    let baseMap = null, bigMapBase = null;
    function ensureBaseMap() {
      if (!baseMap) baseMap = paintMapBase(world);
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
      try { localStorage.setItem('seoul-realistic-preset', id); localStorage.removeItem('seoul-realistic-outfit'); } catch {}
    }
    function setRandomAvatar(outfit) {
      const o = outfit || randomOutfit(Math.random);
      rig.setOutfit(o);
      document.querySelectorAll('.av-card').forEach((c) => c.classList.toggle('on', c.dataset.preset === '__random'));
      toast('🎲 랜덤 코디: ' + outfitSummary(o), 2600);
      try { localStorage.setItem('seoul-realistic-outfit', JSON.stringify(o)); localStorage.setItem('seoul-realistic-preset', '__random'); } catch {}
      return o;
    }
    try {
      const savedOutfit = localStorage.getItem('seoul-realistic-outfit');
      const saved = localStorage.getItem('seoul-realistic-preset');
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
      const ok = controls.travelToLandmark(id);
      if (ok) {
        controls.cam.targetDist = 6.2; controls.cam.dist = 6.2; controls.cam.pitch = 0.19;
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
      ensureBaseMap();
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
      cx.strokeText('한 강', mx(700), mz(1560)); cx.fillText('한 강', mx(700), mz(1560));
    }
    $('bigmapCanvas').addEventListener('click', (e) => {
      const cv = $('bigmapCanvas'), r = cv.getBoundingClientRect();
      const wx = ((e.clientX - r.left) / r.width - 0.5) * MAP_SPAN * 2;
      const wz = ((e.clientY - r.top) / r.height - 0.5) * MAP_SPAN * 2;
      let near = null, nd = 1e9;
      for (const l of landmarks) { const d = Math.hypot(l.x - wx, l.z - wz); if (d < nd) { nd = d; near = l; } }
      if (near && nd < 260) { travel(near.id); }
      else { freeCam = null; controls.placeAt(wx, wz); toast('이동: ' + Math.round(wx) + ', ' + Math.round(wz)); }
      $('bigmap').classList.add('hidden');
    });

    /* ---------- 미니맵 ---------- */
    const mmCv = $('minimap'), mmCtx = mmCv.getContext('2d');
    const MM = mmCv.width;
    const RADAR_RANGE = 240; // 미니맵 반경(m)
    function drawMinimap() {
      ensureBaseMap();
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
      if (!area && riverRel(p.x, p.z) < 45) area = '한강';
      if (!area) {
        const pk = parkAt(p.x, p.z); if (pk) area = pk.park.name;
      }
      if (!area) {
        let bd = null, bq = 9;
        for (const d of districts) { const q = ((p.x - d.x) / d.rx) ** 2 + ((p.z - d.z) / d.rz) ** 2; if (q < 1 && q < bq) { bq = q; bd = d; } }
        area = bd ? bd.name : '서울 외곽';
      }
      areaName.textContent = '서울 · ' + area;
      coordsEl.textContent = `x ${Math.round(p.x)} · z ${Math.round(p.z)} · 고도 ${Math.round(p.y)}m · ${(fpsVal || 0).toFixed(0)} fps`;
      let label = '걷기 5m/s', cls = '';
      if (controls.state.fly) { label = '🕊️ 비행 40m/s'; cls = 'fly'; }
      else if (p.swim) { label = '수영'; cls = ''; }
      else if (controls.state.sprint) { label = '⚡ 질주 40m/s'; cls = 'sprint'; }
      else if (p.running) { label = '달리기 11m/s'; cls = ''; }
      modeBadge.textContent = label;
      modeBadge.className = 'badge ' + cls;
    }

    function animate(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      fpsAcc += dt; fpsCount++;
      if (fpsAcc >= 0.5) { fpsVal = fpsCount / fpsAcc; fpsAcc = 0; fpsCount = 0; controls.state.fps = fpsVal; }
      const p = controls.player;
      if (freeCam) {
        camera.position.set(freeCam.pos[0], freeCam.pos[1], freeCam.pos[2]);
        camera.lookAt(freeCam.target[0], freeCam.target[1], freeCam.target[2]);
        if (Math.abs(camera.fov - freeCam.fov) > 0.01) { camera.fov = freeCam.fov; camera.updateProjectionMatrix(); }
        rig.update(dt, { phase: 0, moving: false, running: false, onGround: true, vy: 0, speed: 0, facingYaw: p.facingYaw });
      } else {
        controls.update(dt);
        rig.update(dt, {
          phase: p.phase, moving: p.moving, running: p.running, onGround: p.onGround,
          vy: p.vy, speed: controls.state.sprint ? 20 : p.speed, facingYaw: p.facingYaw, swim: p.swim,
        });
      }
      npcs.update(dt, controls.player);
      world.update(dt, camera);
      drawMinimap();
      uiAcc += dt;
      if (uiAcc > 0.12) { uiAcc = 0; updateHud(); drawBigMapPlayer(); }
      renderer.render(scene, camera);
      frameCount++;
      if (window.__seoulRealistic) window.__seoulRealistic.frames = frameCount;
      requestAnimationFrame(animate);
    }

    window.__seoulRealistic = {
      ready: false, frames: 0, world, controls, rig, camera, scene, renderer, state: controls.state,
      softwareGL, rendererName, landmarks, setTimeOfDay: setTime, setAvatarPreset: setAvatar,
      npcs, setRandomAvatar, randomOutfit, outfitSummary, presetOutfit, wardrobeCatalog: catalogStats(),
      getPedestrians: () => npcs.getPedestrians(), npcStats: () => npcs.getStats(),
      focusNpc, viewLandmark, setFreeCam, clearFreeCam,
      setQuality: (q) => { quality = q; applyQuality(); },
      getState: () => ({ ...controls.getState(), time: world.time, preset: rig.preset, fps: fpsVal, freeCam: !!freeCam, stats: world.stats, npcStats: npcs.getStats(), carStats: world.roads.traffic.getStats ? world.roads.traffic.getStats() : null }),
      errors: window.__SEOUL_REAL_ERRORS__,
      debug: { paintMapBase, world, npcs },
    };

    // 첫 프레임
    setTime('golden');
    renderer.render(scene, camera);
    await nextFrame(); await nextFrame();
    drawMinimap(); updateHud();
    setLoading('완료!', 1);
    $('loading').classList.add('hide');
    setTimeout(() => $('loading').hidden = true, 600);
    window.__seoulRealistic.ready = true;
    window.__seoulRealistic.bootedAt = Date.now();
    document.documentElement.dataset.seoulRealisticReady = '1';
    last = performance.now();
    requestAnimationFrame(animate);
  } catch (err) {
    console.error('[seoul-realistic] 부팅 실패', err);
    window.__SEOUL_REAL_ERRORS__.push(String(err?.message || err));
    if (loadText) loadText.textContent = '불러오기 실패: ' + (err?.message || err);
  }
}

checkGate();

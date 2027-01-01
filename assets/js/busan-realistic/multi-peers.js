// 🌐 부산 3D 오픈월드 — 다른 플레이어 3D 렌더링 (멀티 peer)
// ------------------------------------------------------------------
// · 도보/질주/비행/수영 아바타: avatar.js 의 실제 3D 아바타 + 머리 위 닉네임 스프라이트 (위치·방향 보간)
// · 운전 중 peer: vehicles/model.js 의 실제 차량 모델 (깜빡이·브레이크등·바퀴/위치 보간)
// · 단발 액션: 주먹 스윙 포즈(lastPunch) · 총구 섬광/사운드 · 말풍선(chat)
// · 렌더 수 가드: 동시에 렌더하는 peer 를 MAX_RENDER_PEERS 로 제한 (배지 인원수에는 모두 포함)
import * as T from '../landing/vendor/three.module.min.js';
import { createAvatar, AVATAR_PRESETS } from '../seoul-realistic/avatar.js?v=20270101motion1';
import { makeCar } from '../vehicles/model.js?v=20270101motion1';
import { VEHICLE_MAP } from '../vehicles/data.js?v=20261229cars6';

const TAU = Math.PI * 2;
const wrapAngle = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const MAX_RENDER_PEERS = 10;
const PUNCH_DUR = 0.36;

function makeLabelSprite(text, opts = {}) {
  const W = 320, H = 72;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  let font = opts.font || 30;
  const family = '"Noto Sans KR","Malgun Gothic",system-ui,sans-serif';
  x.font = `700 ${font}px ${family}`;
  let tw = x.measureText(text).width;
  const maxW = 286;
  if (tw > maxW) { font = Math.max(15, Math.floor(font * maxW / tw)); x.font = `700 ${font}px ${family}`; tw = x.measureText(text).width; }
  const padX = opts.padX ?? 16, h = opts.h ?? 44;
  const w = Math.min(W - 8, tw + padX * 2), rx = (W - w) / 2, ry = (H - h) / 2, rr = h / 2;
  x.beginPath();
  x.moveTo(rx + rr, ry); x.arcTo(rx + w, ry, rx + w, ry + h, rr); x.arcTo(rx + w, ry + h, rx, ry + h, rr);
  x.arcTo(rx, ry + h, rx, ry, rr); x.arcTo(rx, ry, rx + w, ry, rr); x.closePath();
  x.fillStyle = opts.bg || 'rgba(8,14,24,0.74)'; x.fill();
  x.lineWidth = 2.5; x.strokeStyle = opts.border || 'rgba(160,205,255,0.6)'; x.stroke();
  x.fillStyle = opts.color || '#eef6ff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, W / 2, H / 2 + 1);
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.needsUpdate = true;
  const mat = new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new T.Sprite(mat);
  sp.scale.set(2.2, 2.2 * (H / W), 1);
  sp.renderOrder = 1000;
  return sp;
}

function makeFlashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.35, 'rgba(255,205,110,0.85)');
  g.addColorStop(0.7, 'rgba(255,140,60,0.32)'); g.addColorStop(1, 'rgba(255,120,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

export function createBusanPeerRenderer({ scene }) {
  const views = new Map();
  const evCounts = { punch: 0, fire: 0, chat: 0 };
  let flashTex = null, flashMat = null;
  const flashPool = []; // {sprite, until, active}
  let audioCtx = null;

  function nextFlash() {
    if (!flashTex) {
      flashTex = makeFlashTexture();
      flashMat = new T.SpriteMaterial({ map: flashTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false });
    }
    let slot = flashPool.find((f) => !f.active);
    if (!slot) {
      if (flashPool.length >= 6) slot = flashPool[0];
      else { const sp = new T.Sprite(flashMat); sp.renderOrder = 1001; sp.visible = false; scene.add(sp); slot = { sprite: sp, until: 0, active: false }; flashPool.push(slot); }
    }
    return slot;
  }

  function playShotSfx(volume = 0.045) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const dur = 0.09, sr = audioCtx.sampleRate, buf = audioCtx.createBuffer(1, Math.floor(sr * dur), sr), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.2);
      const src = audioCtx.createBufferSource(); src.buffer = buf;
      const g = audioCtx.createGain(); g.gain.value = volume;
      const f = audioCtx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
      src.connect(f); f.connect(g); g.connect(audioCtx.destination); src.start();
    } catch (_) {}
  }

  function disposeCar(v) {
    if (v.car) {
      try { scene.remove(v.car.g); } catch (_) {}
      try {
        const geos = new Set(), mats = new Set();
        v.car.g.traverse((o) => { if (o.isMesh) { if (o.geometry) geos.add(o.geometry); for (const m of [].concat(o.material)) if (m) mats.add(m); } });
        geos.forEach(g=>g.dispose()); const textures=new Set();mats.forEach(m=>{for(const v of Object.values(m))if(v?.isTexture)textures.add(v);m.dispose()});textures.forEach(t=>t.dispose());
      } catch (_) {}
    }
    try { v.brakeMat?.dispose(); } catch (_) {}
    v.car = null; v.carId = ''; v.carDef = null; v.brakeGroup = null; v.brakeMat = null; v.brakeVisible = false; v.wheelAngle = 0;
  }

  function disposeView(v) {
    if (v.sprite) { try { scene.remove(v.sprite); v.sprite.material.map?.dispose(); v.sprite.material.dispose(); } catch (_) {} v.sprite = null; }
    if (v.bubble) { try { scene.remove(v.bubble); v.bubble.material.map?.dispose(); v.bubble.material.dispose(); } catch (_) {} v.bubble = null; }
    if (v.avatar) { try { v.avatar.releaseOutfit?.(); scene.remove(v.avatar.group); } catch (_) {} v.avatar = null; }
    disposeCar(v);
    views.delete(v.id);
  }

  function newView(id) {
    return {
      id, avatar: null, avatarVisible: false, car: null, carId: '', carDef: null,
      sprite: null, spriteText: '', bubble: null, bubbleText: '',
      brakeGroup: null, brakeMat: null, brakeVisible: false,
      lookKey: '', lookApplied: '', kind: 'none', visible: true, phase: 0, wheelAngle: 0,
    };
  }

  function ensureLabel(v, text) {
    if (v.sprite && v.spriteText === text) return v.sprite;
    if (v.sprite) { try { scene.remove(v.sprite); v.sprite.material.map?.dispose(); v.sprite.material.dispose(); } catch (_) {} }
    const sp = makeLabelSprite(text);
    scene.add(sp); v.sprite = sp; v.spriteText = text;
    return sp;
  }

  function ensureAvatar(peer, v) {
    if (v.avatar) return v.avatar;
    const av = createAvatar({ deferOutfit: true });
    try { av.setLOD(2); } catch (_) {}
    scene.add(av.group);
    v.avatar = av; v.lookKey = '';
    return av;
  }

  function applyLook(peer, v, force) {
    const av = v.avatar; if (!av) return;
    const look = peer.look;
    const key = look ? JSON.stringify(look) : '';
    if (!force && key === v.lookKey) return;
    v.lookKey = key;
    try {
      if (look && look.o && look.o.top && look.o.bottom && look.o.shoes && look.o.hair) {
        av.setOutfit(look.o); v.lookApplied = 'outfit';
      } else {
        const id = look && look.p && AVATAR_PRESETS.some((p) => p.id === look.p) ? look.p : 'vice';
        av.setPreset(id); v.lookApplied = 'preset:' + id;
      }
    } catch (e) {
      try { av.setPreset('vice'); v.lookApplied = 'preset:vice'; } catch (_) {}
    }
    try { av.setLOD(2); } catch (_) {}
  }

  function ensureCar(peer, v) {
    const def = VEHICLE_MAP[peer.carId];
    if (!def || def.busId) return null;
    if (v.car && v.carId === peer.carId) return v.car;
    disposeCar(v);
    const model = makeCar(def);
    model.g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    scene.add(model.g);
    v.car = model; v.carId = peer.carId; v.carDef = def; v.wheelAngle = 0;
    try {
      const bm = new T.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.92, toneMapped: false, depthWrite: false });
      const bg = new T.Group();
      for (const sx of [-1, 1]) {
        const lamp = new T.Mesh(new T.BoxGeometry(Math.max(0.16, def.W * 0.16), Math.max(0.06, def.H * 0.05), 0.05), bm);
        lamp.position.set(sx * def.W * 0.33, def.H * 0.6, -def.L / 2 - 0.02);
        bg.add(lamp);
      }
      bg.visible = false;
      model.g.add(bg);
      v.brakeGroup = bg; v.brakeMat = bm;
    } catch (_) {}
    return model;
  }

  function showBubble(peer, text) {
    text = String(text || '').trim(); if (!text) return;
    const v = views.get(peer.id); if (!v) return;
    if (v.bubble) { try { scene.remove(v.bubble); v.bubble.material.map?.dispose(); v.bubble.material.dispose(); } catch (_) {} v.bubble = null; }
    const short = text.length > 40 ? text.slice(0, 40) + '…' : text;
    const sp = makeLabelSprite(short, { font: 27, bg: 'rgba(255,252,240,0.94)', border: 'rgba(30,40,60,0.55)', color: '#161c26', padX: 18, h: 46 });
    sp.renderOrder = 1001;
    scene.add(sp);
    v.bubble = sp; v.bubbleText = text; v.bubbleUntil = performance.now() + 4000;
  }

  function onEvent(name, payload, peer) {
    if (!peer) return;
    try {
      if (evCounts[name] !== undefined) evCounts[name]++;
      if (name === 'fire') {
        const v = views.get(peer.id); if (!v) return;
        const inCar = !!peer.inCar && !!VEHICLE_MAP[peer.carId];
        const yaw = inCar ? peer.rcarYaw : peer.ryaw;
        const bx = inCar ? peer.rcarX : peer.rx, by = inCar ? peer.rcarY : peer.ry, bz = inCar ? peer.rcarZ : peer.rz;
        const h = inCar ? (VEHICLE_MAP[peer.carId].H || 1.4) * 0.62 : 1.42;
        const fwd = inCar ? 0.35 : 0.72;
        const dx = payload && Number.isFinite(payload.dx) ? payload.dx : 0;
        const dz = payload && Number.isFinite(payload.dz) ? payload.dz : 0;
        const lx = dx || Math.sin(yaw), lz = dz || Math.cos(yaw);
        const slot = nextFlash();
        slot.sprite.position.set(bx + lx * fwd, by + h, bz + lz * fwd);
        slot.sprite.scale.setScalar(inCar ? 0.9 : 0.72);
        slot.sprite.visible = true; slot.active = true; slot.until = performance.now() + 90;
        playShotSfx();
      } else if (name === 'chat') {
        showBubble(peer, payload?.text);
      }
    } catch (e) { console.warn('[busan-multi] peer event', e); }
  }

  function updatePeer(peer, dt, now) {
    let v = views.get(peer.id);
    if (!v) {
      if (views.size >= MAX_RENDER_PEERS) return; // 렌더 수 가드 (배지 인원수에는 포함)
      v = newView(peer.id); views.set(peer.id, v);
    }
    const k = 1 - Math.exp(-dt * 12);
    const kFast = 1 - Math.exp(-dt * 16);
    // ---- 위치·방향 보간 (순간이동은 스냅) ----
    const dxa = peer.x - peer.rx, dza = peer.z - peer.rz;
    if (Math.hypot(dxa, dza) > 60) { peer.rx = peer.x; peer.ry = peer.y; peer.rz = peer.z; peer.ryaw = peer.yaw; }
    else {
      peer.rx += dxa * k; peer.ry += (peer.y - peer.ry) * k; peer.rz += dza * k;
      peer.ryaw += wrapAngle((peer.yaw || 0) - peer.ryaw) * k;
    }
    const dxc = peer.carX - peer.rcarX, dzc = peer.carZ - peer.rcarZ;
    if (Math.hypot(dxc, dzc) > 60) { peer.rcarX = peer.carX; peer.rcarY = peer.carY; peer.rcarZ = peer.carZ; peer.rcarYaw = peer.carYaw; }
    else {
      peer.rcarX += dxc * kFast; peer.rcarY += (peer.carY - peer.rcarY) * kFast; peer.rcarZ += dzc * kFast;
      peer.rcarYaw += wrapAngle((peer.carYaw || 0) - peer.rcarYaw) * kFast;
    }

    const carDef = peer.inCar ? VEHICLE_MAP[peer.carId] : null;
    const inCar = !!(peer.inCar && carDef);

    if (inCar) {
      // ---- 운전 중: 실제 차량 모델 ----
      v.kind = 'car';
      if (v.avatar) { v.avatar.group.visible = false; v.avatarVisible = false; }
      const car = ensureCar(peer, v);
      if (car) {
        car.g.visible = true;
        car.g.position.set(peer.rcarX, peer.rcarY, peer.rcarZ);
        car.g.rotation.order = 'YXZ';
        car.g.rotation.set(0, peer.rcarYaw, 0);
        try {
          car.update(dt, { rolling: false, steer: peer.steer || 0, doorAmount: 0, doorAmounts: [0, 0, 0, 0], lights: !!peer.lights, signal: peer.signal || 'off', time: now / 1000 });
        } catch (_) {}
        const r = Math.max(0.2, carDef.r || 0.34);
        v.wheelAngle -= ((peer.carSpeed || 0) / r) * dt;
        const spdK = 1 - 0.45 * Math.min(1, Math.abs(peer.carSpeed || 0) / 83);
        for (const w of (car.wheels || [])) {
          if (w.isFront) w.steer.rotation.y = (peer.steer || 0) * 0.5 * spdK;
          w.spin.rotation.x = v.wheelAngle;
        }
        v.brakeVisible = !!peer.brake;
        if (v.brakeGroup) v.brakeGroup.visible = v.brakeVisible;
      }
    } else {
      // ---- 도보·질주·비행·수영: 실제 3D 아바타 ----
      v.kind = 'avatar';
      if (v.car) v.car.g.visible = false;
      if (v.brakeGroup) v.brakeGroup.visible = false;
      v.brakeVisible = false;
      const av = ensureAvatar(peer, v);
      applyLook(peer, v, false);
      const mm = peer.moveMode || 'walk';
      const moving = (peer.speed || 0) > 0.25 || mm === 'run' || mm === 'sprint' || mm === 'swim';
      const running = mm === 'run' || mm === 'sprint' || (peer.speed || 0) > 8.5;
      if (moving) v.phase += dt * (mm === 'sprint' ? 18 : running ? 12.2 : 8.6) * (peer.swim ? 0.65 : 1);
      else v.phase += dt * 0.5;
      let punch = null;
      if (peer.lastPunch) {
        const t = (now - peer.lastPunch.at) / 1000 / PUNCH_DUR;
        if (t >= 0 && t < 1) punch = { active: true, side: peer.lastPunch.side, t };
      }
      av.group.visible = true;
      av.group.position.set(peer.rx, peer.ry, peer.rz);
      av.group.rotation.y = peer.ryaw;
      av.update(dt, {
        phase: v.phase, moving, running, onGround: !!peer.onGround && mm !== 'fly', vy: 0,
        speed: peer.speed || 0, facingYaw: peer.ryaw, swim: !!peer.swim, hold: null, punch,
      });
      v.avatarVisible = true;
    }

    // ---- 머리 위 닉네임 ----
    const label = ensureLabel(v, (peer.dev ? '★ ' : '') + (peer.nickname || '탐험가'));
    const px = inCar ? peer.rcarX : peer.rx, py = inCar ? peer.rcarY : peer.ry, pz = inCar ? peer.rcarZ : peer.rz;
    const topY = inCar ? (carDef.H || 1.45) + 0.82 : 2.14;
    label.position.set(px, py + topY, pz);
    label.visible = true;
    if (v.bubble) {
      if (now > v.bubbleUntil) { v.bubble.visible = false; }
      else { v.bubble.visible = true; v.bubble.position.set(px, py + topY + 0.52, pz); }
    }
  }

  function update(dt, peers) {
    const now = performance.now();
    // 끊긴 peer 정리
    for (const [id, v] of [...views]) if (!peers.has(id)) disposeView(v);
    for (const peer of peers.values()) {
      try { updatePeer(peer, dt, now); } catch (e) { console.warn('[busan-multi] peer update', e); }
    }
    // 총구 섬광 만료
    for (const f of flashPool) {
      if (f.active && now > f.until) { f.active = false; f.sprite.visible = false; }
    }
  }

  function disposeAll() {
    for (const v of [...views.values()]) disposeView(v);
    for (const f of flashPool) { try { scene.remove(f.sprite); } catch (_) {} f.active = false; }
    flashPool.length = 0;
    try { flashMat?.dispose(); flashTex?.dispose(); } catch (_) {}
    flashMat = null; flashTex = null;
  }

  function snapshot() {
    const out = [];
    for (const [id, v] of views) {
      const fw = v.car && v.car.wheels ? (v.car.wheels.find((w) => w.isFront) || v.car.wheels[0]) : null;
      out.push({
        id, kind: v.kind, label: v.spriteText, labelVisible: !!(v.sprite && v.sprite.visible),
        avatar: !!v.avatar, avatarVisible: !!(v.avatar && v.avatar.group.visible),
        avatarPos: v.avatar ? [+v.avatar.group.position.x.toFixed(2), +v.avatar.group.position.y.toFixed(2), +v.avatar.group.position.z.toFixed(2)] : null,
        avatarYaw: v.avatar ? +v.avatar.group.rotation.y.toFixed(3) : null,
        avatarLook: v.lookApplied || '',
        car: !!v.car, carVisible: !!(v.car && v.car.g.visible), carId: v.carId || '',
        carPos: v.car ? [+v.car.g.position.x.toFixed(2), +v.car.g.position.y.toFixed(2), +v.car.g.position.z.toFixed(2)] : null,
        carYaw: v.car ? +v.car.g.rotation.y.toFixed(3) : null,
        brake: !!v.brakeVisible, wheelAngle: +(v.wheelAngle || 0).toFixed(3),
        wheelSteer: fw ? +fw.steer.rotation.y.toFixed(3) : null,
        bubble: !!(v.bubble && v.bubble.visible), bubbleText: v.bubbleText || '',
      });
    }
    return out;
  }

  function stats() {
    let avatars = 0, cars = 0;
    for (const v of views.values()) { if (v.avatarVisible) avatars++; if (v.car && v.car.g.visible) cars++; }
    return { views: views.size, avatars, cars, flashesActive: flashPool.filter((f) => f.active).length, maxRenderPeers: MAX_RENDER_PEERS, evCounts: { ...evCounts } };
  }

  return { update, onEvent, disposeAll, snapshot, stats, getView: (id) => views.get(id) };
}

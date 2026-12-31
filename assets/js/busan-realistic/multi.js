// 🌐 부산 3D 오픈월드 — 멀티 서버 브리지 (IsleWorks와 같은 단일 공유 월드 'main' · 방/채널 선택 없음 · DB 쓰기 0)
// ------------------------------------------------------------------
// · 모든 접속자가 같은 부산(busan:world:main:v1)에 입장한다. 방/채널 선택은 없다.
// · 위치·아바타·차량 상태는 Supabase Realtime Broadcast + Presence (DB 쓰기 0건, SQL 불필요)
// · 상태는 최대 ~12Hz 스로틀 + 변화가 없으면 전송하지 않는다. 9초 넘게 소식이 없는 peer 는 자동 제거.
// · 단발 액션(punch · fire · chat)은 즉시 broadcast 한다.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { getSession, getBankToken } from '../game-api.js?v=20261208bank1';

export const BUSAN_WORLD_ID = 'main';
export const BUSAN_CHANNEL = 'busan:world:main:v1';

const PEER_TTL = 9000;         // 9초 미수신 peer 자동 제거
const SEND_INTERVAL = 83;      // ~12Hz 상태 스로틀
const PING_INTERVAL = 2500;    // 자리 고정 상태에서도 2.5초마다 생존 신호
const MAX_PEERS = 32;          // 비정상 폭주 대비 상한
const STATE_FIELDS = ['x', 'y', 'z', 'yaw', 'speed', 'moveMode', 'onGround', 'swim', 'punchSeq', 'weaponId',
  'inCar', 'carId', 'carColor', 'carX', 'carY', 'carZ', 'carYaw', 'steer', 'carSpeed', 'signal', 'hazard', 'brake', 'lights'];
const NUM_FIELDS = new Set(['x', 'y', 'z', 'yaw', 'speed', 'carX', 'carY', 'carZ', 'carYaw', 'steer', 'carSpeed']);

const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
let libAttempts = 0; // 모듈 단위: 재시도 시 supabase-js 모듈 캐시 우회용

function buildPayload(s) {
  const p = {
    id: '', nickname: '', dev: 0,
    x: r2(s.x), y: r2(s.y), z: r2(s.z), yaw: r2(s.yaw), speed: r2(s.speed),
    moveMode: s.moveMode || 'walk', onGround: s.onGround ? 1 : 0, swim: s.swim ? 1 : 0,
    punchSeq: s.punchSeq | 0, weaponId: s.weaponId || '',
    inCar: s.inCar ? 1 : 0, carId: s.carId || '', carColor: s.carColor || '',
    carX: r2(s.carX), carY: r2(s.carY), carZ: r2(s.carZ), carYaw: r2(s.carYaw),
    steer: r2(s.steer), carSpeed: r2(s.carSpeed),
    signal: s.signal || 'off', hazard: s.hazard ? 1 : 0, brake: s.brake ? 1 : 0, lights: s.lights ? 1 : 0,
  };
  return p;
}

export function createBusanNet({ role } = {}) {
  const session = getSession();
  const token = getBankToken();
  const me = {
    id: (session && session.id) || (token ? 'guest-' + token.slice(0, 12) : ''),
    nickname: (session && session.nickname) || '탐험가',
    isDeveloper: !!(role && role.is_developer === true),
  };

  const peers = new Map();
  let sb = null, channel = null, subscribed = false, wasSubscribed = false;
  let pingTimer = 0, badgeTimer = 0;
  let stateLast = 0, stateLastKey = '', lookLastKey = '', lastLook = null, lastState = null, lastPayload = null;
  let lastPrune = 0;
  const stats = { sent: 0, sentEvents: 0, received: 0, receivedEvents: 0, lookSent: 0 };

  /* ---------- 배지 ---------- */
  function prune(now) {
    let changed = false;
    for (const [id, p] of peers) {
      if (now - p.seen > PEER_TTL) { peers.delete(id); changed = true; }
    }
    return changed;
  }

  function updateBadge() {
    const el = document.getElementById('netBadge');
    if (!el) return;
    const now = performance.now();
    prune(now);
    const count = peers.size + 1;
    if (subscribed) {
      const text = `● 멀티 연결됨 · ${count}명`;
      if (el.textContent !== text) el.textContent = text;
      el.classList.add('on'); el.classList.remove('off');
    } else {
      const text = '● 멀티 연결 끊김 — 재연결 중…';
      if (el.textContent !== text) el.textContent = text;
      el.classList.add('off'); el.classList.remove('on');
    }
    el.dataset.count = String(count);
    el.dataset.state = subscribed ? 'on' : 'off';
  }

  /* ---------- 상태 보간용 peer 저장 ---------- */
  function newPeer(p, now) {
    return {
      id: p.id, nickname: p.nickname || '탐험가', dev: !!p.dev,
      x: p.x, y: p.y, z: p.z, yaw: p.yaw || 0, speed: 0, moveMode: 'walk',
      onGround: 1, swim: 0, punchSeq: 0, weaponId: '',
      inCar: 0, carId: '', carColor: '', carX: 0, carY: 0, carZ: 0, carYaw: 0,
      steer: 0, carSpeed: 0, signal: 'off', hazard: 0, brake: 0, lights: 0,
      look: null,
      // 보간(렌더)용 현재값 — 새 peer 는 즉시 목표 위치에 놓는다
      rx: p.x, ry: p.y, rz: p.z, ryaw: p.yaw || 0,
      rcarX: p.inCar ? r2(p.carX) : p.x, rcarY: p.inCar ? r2(p.carY) : p.y, rcarZ: p.inCar ? r2(p.carZ) : p.z, rcarYaw: p.carYaw || 0,
      seen: now, firstSeen: now, events: 0, punches: 0, fires: 0, chats: 0,
      lastPunch: null, lastFire: null, lastChat: null,
    };
  }

  function handleState(p) {
    if (!p || !p.id || p.id === me.id) return;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) return;
    const now = performance.now();
    stats.received++;
    let peer = peers.get(p.id);
    if (!peer) {
      if (peers.size >= MAX_PEERS) {
        let oldest = null;
        for (const q of peers.values()) if (!oldest || q.seen < oldest.seen) oldest = q;
        if (oldest) peers.delete(oldest.id);
      }
      peer = newPeer(p, now);
      peers.set(p.id, peer);
    }
    peer.nickname = p.nickname || peer.nickname;
    peer.dev = !!p.dev;
    for (const f of STATE_FIELDS) {
      if (p[f] === undefined) continue;
      if (f === 'inCar' || f === 'onGround' || f === 'swim' || f === 'hazard' || f === 'brake' || f === 'lights') peer[f] = p[f] ? 1 : 0;
      else if (f === 'punchSeq') peer[f] = p[f] | 0;
      else peer[f] = p[f];
    }
    // 처음 운전 상태로 들어오면 차 위치도 즉시 스냅
    if (peer.inCar && !peer._wasInCar) { peer.rcarX = peer.carX; peer.rcarY = peer.carY; peer.rcarZ = peer.carZ; peer.rcarYaw = peer.carYaw; }
    if (peer.inCar && peer.carX === 0 && peer.carZ === 0) { peer.carX = peer.x; peer.carY = peer.y; peer.carZ = peer.z; peer.carYaw = peer.yaw; peer.rcarX = peer.carX; peer.rcarY = peer.carY; peer.rcarZ = peer.carZ; peer.rcarYaw = peer.carYaw; }
    peer._wasInCar = peer.inCar;
    if (p.look) peer.look = p.look;
    peer.seen = now;
    updateBadge();
  }

  function handleEvent(name, payload) {
    if (!payload || !payload.from || payload.from === me.id) return;
    const peer = peers.get(payload.from);
    if (!peer) return; // 아직 상태를 못 받은 peer 의 단발 이벤트는 버린다
    const now = performance.now();
    peer.seen = now;
    stats.receivedEvents++;
    peer.events++;
    if (name === 'punch') {
      peer.punches++;
      peer.punchSeq = payload.seq || (peer.punchSeq + 1);
      peer.lastPunch = { side: payload.side === -1 ? -1 : 1, seq: peer.punchSeq, at: now };
    } else if (name === 'fire') {
      peer.fires++;
      peer.lastFire = { weaponId: payload.weaponId || payload.wid || '', dx: +payload.dx || 0, dy: +payload.dy || 0, dz: +payload.dz || 0, at: now };
    } else if (name === 'chat') {
      peer.chats++;
      peer.lastChat = { text: String(payload.text || '').slice(0, 120), at: now };
    }
    if (api.onEvent) { try { api.onEvent(name, payload, peer); } catch (_) {} }
  }

  function handlePresence() {
    const alive = new Set();
    try {
      const st = channel?.presenceState?.() || {};
      for (const arr of Object.values(st)) for (const p of arr) if (p && p.id && p.id !== me.id) alive.add(p.id);
    } catch (_) {}
    for (const id of [...peers.keys()]) if (!alive.has(id)) peers.delete(id);
    updateBadge();
  }

  /* ---------- 발신 ---------- */
  function sendState(s) {
    if (!s) return false;
    lastState = s;
    const now = performance.now();
    const p = buildPayload(s);
    const look = s.look || null;
    const lookKey = look ? JSON.stringify(look) : '';
    const key = JSON.stringify([p.x, p.y, p.z, p.yaw, p.speed, p.moveMode, p.onGround, p.swim, p.punchSeq, p.weaponId,
      p.inCar, p.carId, p.carX, p.carY, p.carZ, p.carYaw, p.steer, p.carSpeed, p.signal, p.hazard, p.brake, p.lights]);
    const lookChanged = lookKey !== lookLastKey;
    if (key === stateLastKey && !lookChanged) return false;
    if (now - stateLast < SEND_INTERVAL) return false;
    p.id = me.id; p.nickname = me.nickname; p.dev = me.isDeveloper ? 1 : 0;
    if (look && lookChanged) { p.look = look; lastLook = look; }
    stateLast = now; stateLastKey = key;
    if (lookChanged) { lookLastKey = lookKey; }
    lastPayload = p;
    if (!channel || !subscribed) return false;
    try { channel.send({ type: 'broadcast', event: 'state', payload: p }); stats.sent++; return true; } catch (_) { return false; }
  }

  function sendPing() {
    if (!channel || !subscribed) return false;
    const base = lastPayload || (lastState ? buildPayload(lastState) : null);
    if (!base) return false; // 아직 내 상태를 한 번도 보내지 않았으면 더미 좌표를 보내지 않는다
    const p = { ...base, id: me.id, nickname: me.nickname, dev: me.isDeveloper ? 1 : 0, ping: 1 };
    if (lastLook) p.look = lastLook;
    try { channel.send({ type: 'broadcast', event: 'ping', payload: p }); stats.sent++; return true; } catch (_) { return false; }
  }

  function sendEvent(name, data = {}) {
    if (!channel || !subscribed) return false;
    const payload = { ...data, from: me.id };
    try { channel.send({ type: 'broadcast', event: name, payload }); stats.sentEvents++; return true; } catch (_) { return false; }
  }

  function sendBye() {
    if (!channel) return;
    try { channel.send({ type: 'broadcast', event: 'bye', payload: { from: me.id } }); } catch (_) {}
    try { channel.untrack?.(); } catch (_) {}
  }

  /* ---------- 연결 ---------- */
  async function connect() {
    if (!me.id) throw new Error('BUSAN_AUTH_REQUIRED');
    let mod;
    try {
      // 재시도 시에는 다른 쿼리로 모듈 캐시를 우회한다(CDN 일시 장애 후 다시 시도 대비)
      libAttempts++;
      const libUrl = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm' + (libAttempts > 1 ? '?r=' + libAttempts : '');
      mod = await import(libUrl);
    } catch (_) {
      throw new Error('BUSAN_REALTIME_LIB');
    }
    sb = mod.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { realtime: { params: { eventsPerSecond: 30 } } });
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) { settled = true; reject(new Error('BUSAN_REALTIME_TIMEOUT')); }
      }, 9000);
      channel = sb.channel(BUSAN_CHANNEL, { config: { broadcast: { self: false }, presence: { key: me.id } } });
      channel.on('broadcast', { event: 'state' }, (msg) => handleState(msg?.payload));
      channel.on('broadcast', { event: 'ping' }, (msg) => handleState(msg?.payload));
      channel.on('broadcast', { event: 'punch' }, (msg) => handleEvent('punch', msg?.payload));
      channel.on('broadcast', { event: 'fire' }, (msg) => handleEvent('fire', msg?.payload));
      channel.on('broadcast', { event: 'chat' }, (msg) => handleEvent('chat', msg?.payload));
      channel.on('broadcast', { event: 'bye' }, (msg) => { const id = msg?.payload?.from || msg?.payload?.id; if (id && id !== me.id) { peers.delete(id); updateBadge(); } });
      channel.on('presence', { event: 'sync' }, () => handlePresence());
      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          updateBadge();
          clearInterval(badgeTimer); badgeTimer = setInterval(updateBadge, 1000);
          try { await channel.track({ id: me.id, nickname: me.nickname, dev: me.isDeveloper ? 1 : 0 }); } catch (_) {}
          clearInterval(pingTimer); pingTimer = setInterval(sendPing, PING_INTERVAL);
          if (wasSubscribed) { stateLastKey = ''; lookLastKey = ''; }
          sendPing();
          wasSubscribed = true;
          if (!settled) { settled = true; clearTimeout(timer); resolve(); }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          subscribed = false;
          updateBadge();
          if (!settled) { settled = true; clearTimeout(timer); reject(new Error('BUSAN_REALTIME_' + status)); }
        }
      });
    });
  }

  function disconnect() {
    clearInterval(pingTimer); pingTimer = 0;
    clearInterval(badgeTimer); badgeTimer = 0;
    sendBye();
    try { if (channel && sb) sb.removeChannel(channel); } catch (_) {}
    subscribed = false;
    updateBadge();
  }

  function tick() {
    const now = performance.now();
    if (now - lastPrune < 400) return;
    lastPrune = now;
    if (prune(now)) updateBadge();
  }

  try {
    window.addEventListener('pagehide', () => sendBye());
    document.addEventListener('visibilitychange', () => { if (document.hidden) sendBye(); else { try { channel?.track?.({ id: me.id, nickname: me.nickname, dev: me.isDeveloper ? 1 : 0 }); } catch (_) {} sendPing(); } });
  } catch (_) {}

  const api = {
    worldId: BUSAN_WORLD_ID, channelName: BUSAN_CHANNEL,
    userId: me.id, nickname: me.nickname, isDeveloper: me.isDeveloper, me,
    peers, stats, onEvent: null,
    connect, disconnect, sendState, sendEvent, sendPing, updateBadge, tick,
    get connected() { return subscribed; },
    get peerCount() { return peers.size + 1; },
  };
  return api;
}

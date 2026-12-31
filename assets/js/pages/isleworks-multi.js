// 🏝️ IsleWorks — 멀티 서버 브리지 (단일 공유 월드 'main' · 방/채널 선택 없음)
// ------------------------------------------------------------------
// · 모든 접속자가 같은 섬(world_id='main')·같은 블록 변경분(edits)을 공유한다.
// · 위치/방향/닉네임은 Supabase Realtime Broadcast + Presence (DB 쓰기 0)
// · 블록 변경분은 Realtime Broadcast 로 즉시 전파하고, DB 저장은 2.2초 디바운스 + 48개 배치.
// · 아이템·생존 상태 저장은 3.5초 디바운스 + 수동 저장 + pagehide/visibilitychange flush.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { getBankToken, getSession } from '../game-api.js';

export const ISLE_WORLD_ID = 'main';
const RPC_BASE = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/`;

async function rpc(name, body, keepalive = false) {
  const res = await fetch(RPC_BASE + name, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || data?.details || data?.hint || `HTTP ${res.status}`);
  if (data && data.ok === false) throw new Error(data.message || '요청 실패');
  return data;
}

/** 서버에서 월드('main') 변경분 + 내 세이브 + Developer 여부를 받아온다. */
export async function isleJoinWorld() {
  const token = getBankToken();
  if (!token) throw new Error('BANK_AUTH_REQUIRED');
  return rpc('gemu_isle_join_world', { p_token: token, p_world: ISLE_WORLD_ID });
}

export function createIsleNet({ join }) {
  const token = getBankToken();
  const session = getSession();
  const me = {
    id: join.user_id,
    nickname: join.nickname || session?.nickname || '탐험가',
    isDeveloper: join.is_developer === true,
  };
  const peers = new Map();
  const editQueue = new Map(), broadcastQueue = new Map();
  let editBroadcastTimer = 0, editSaveTimer = 0, editSaving = false;
  let saveTimer = 0, saving = false, saveQueued = false, lastKey = '', lastPayload = null;
  let sb = null, channel = null, subscribed = false, wasSubscribed = false;
  let moveLast = 0, moveLastKey = '', lastP = null, pingTimer = 0;
  let lastSaveResult = null;

  /* ---------- 배지 ---------- */
  function updateBadge() {
    const el = document.getElementById('netBadge');
    if (!el) return;
    const now = performance.now();
    for (const [id, p] of peers) if (now - p.seen > 9000) peers.delete(id);
    if (subscribed) {
      el.textContent = `● 멀티 연결됨 · ${peers.size + 1}명`;
      el.classList.add('on'); el.classList.remove('off');
    } else {
      el.textContent = '● 멀티 연결 끊김 — 재연결 중…';
      el.classList.add('off'); el.classList.remove('on');
    }
  }

  /* ---------- 상태 저장 (계정) ---------- */
  // 자주 바뀌는 시간/날씨/작물 예약은 비교에서 빼서, 변화가 없으면 DB에 쓰지 않는다.
  function stateKey(state) {
    const f = state.frontier || {};
    const rest = { ...f };
    delete rest.clock; delete rest.playSeconds; delete rest.weather; delete rest.farm;
    return JSON.stringify({ p: state.player, fly: state.fly, sel: state.selected, f: rest });
  }

  async function flushSave(opts = {}) {
    clearTimeout(saveTimer); saveTimer = 0;
    if (!lastPayload) return { ok: true, skipped: true };
    const payload = lastPayload;
    const key = stateKey(payload);
    if (!opts.force && key === lastKey) return { ok: true, skipped: true };
    if (saving) {
      saveQueued = true;
      if (!opts.force) return { ok: true, queued: true };
    }
    saving = true;
    try {
      const res = await rpc('gemu_isle_save_player', { p_token: token, p_state: payload, p_world: ISLE_WORLD_ID }, !!opts.keepalive);
      if (stateKey(payload) === key) lastKey = key;
      lastSaveResult = { ok: true, res };
      return { ok: true, res };
    } catch (err) {
      lastSaveResult = { ok: false, error: String(err?.message || err) };
      return lastSaveResult;
    } finally {
      saving = false;
      if (saveQueued) { saveQueued = false; setTimeout(() => { if (lastPayload) flushSave({}); }, 60); }
    }
  }

  /** 게임이 호출: 수동(manual)이면 즉시, 아니면 3.5초 디바운스. */
  function save(state, opts = {}) {
    lastPayload = state;
    if (opts.manual) return flushSave({ force: true });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { flushSave({}); }, 3500);
    return undefined;
  }

  /** 페이지 이탈/숨김 시 즉시 전송 (keepalive 로 요청이 끊겨도 전달 시도). */
  function flushNow(state, opts = {}) {
    if (state) lastPayload = state;
    return flushSave({ keepalive: !!opts.keepalive, force: !!opts.force });
  }

  /* ---------- 블록 변경분(delta) ---------- */
  function queueEdit(k, t) {
    editQueue.set(k, t);
    broadcastQueue.set(k,t);
    if (!editBroadcastTimer) editBroadcastTimer = setTimeout(flushBroadcast, 110);
    if (!editSaveTimer) editSaveTimer = setTimeout(flushEditDb, 2200);
  }

  function flushBroadcast() {
    editBroadcastTimer = 0;
    if (!broadcastQueue.size || !channel || !subscribed) return;
    const e = [];
    for (const [k, t] of broadcastQueue) { e.push([k, t]); broadcastQueue.delete(k); if (e.length >= 200) break; }
    if(broadcastQueue.size)editBroadcastTimer=setTimeout(flushBroadcast,110);
    try { channel.send({ type: 'broadcast', event: 'edits', payload: { from: me.id, e } }); } catch (_) {}
  }

  // 페이지 이탈/숨김 시 남은 변경분도 keepalive 로 즉시 전송 시도.
  function flushEditsKeepalive() {
    if (!editQueue.size) return;
    const limit = me.isDeveloper ? 512 : 64;
    const batch = [...editQueue.entries()].slice(0, limit).map(([k, t]) => [k, t]);
    for (const [k] of batch) editQueue.delete(k);
    try { rpc('gemu_isle_apply_edits_v2', { p_token: token, p_world: ISLE_WORLD_ID, p_edits: batch }, true).catch(() => {}); } catch (_) {}
  }

  async function flushEditDb() {
    editSaveTimer = 0;
    if (!editQueue.size) return;
    if (editSaving) { editSaveTimer = setTimeout(flushEditDb, 1200); return; }
    const limit = me.isDeveloper ? 96 : 48;
    const batch = [...editQueue.entries()].slice(0, limit).map(([k, t]) => [k, t]);
    for (const [k] of batch) editQueue.delete(k);
    editSaving = true;
    try {
      await rpc('gemu_isle_apply_edits_v2', { p_token: token, p_world: ISLE_WORLD_ID, p_edits: batch });
    } catch (_) {
      // 실패한 변경분은 다음 차례에 다시 시도한다.
      for (const [k, t] of batch) if (!editQueue.has(k)) editQueue.set(k, t);
    } finally {
      editSaving = false;
      if (editQueue.size) editSaveTimer = setTimeout(flushEditDb, 1200);
    }
  }

  /* ---------- Realtime (위치·변경분) ---------- */
  function handleMove(p) {
    if (!p || !p.id || p.id === me.id) return;
    if (![p.x, p.y, p.z].every(Number.isFinite)) return;
    let peer = peers.get(p.id);
    if (!peer) {
      peer = { id: p.id, nickname: p.nickname || '탐험가', isDeveloper: !!p.dev, mode: p.m || 'survival', fly: !!p.f,
        x: p.x, y: p.y, z: p.z, yaw: p.yaw || 0, tx: p.x, ty: p.y, tz: p.z, tyaw: p.yaw || 0, seen: performance.now() };
      peers.set(p.id, peer);
      updateBadge();
    } else {
      peer.nickname = p.nickname || peer.nickname; peer.isDeveloper = !!p.dev;
      peer.tx = p.x; peer.ty = p.y; peer.tz = p.z; peer.tyaw = p.yaw || 0;
      peer.mode = p.m || 'survival'; peer.fly = !!p.f; peer.seen = performance.now();
    }
  }

  function handleEdits(payload) {
    if (!payload || payload.from === me.id || !Array.isArray(payload.e)) return;
    if (api.onRemoteEdits) api.onRemoteEdits(payload.e);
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

  function sendMove(s) {
    if (!s) return;
    const p = {
      id: me.id, nickname: me.nickname, dev: me.isDeveloper ? 1 : 0,
      x: Math.round(s.x * 100) / 100, y: Math.round(s.y * 100) / 100, z: Math.round(s.z * 100) / 100,
      yaw: Math.round((s.yaw || 0) * 100) / 100, m: s.mode === 'creative' ? 'creative' : 'survival', f: s.fly ? 1 : 0,
    };
    lastP = p;
    const now = performance.now();
    if (now - moveLast < 150) return;
    if (!channel || !subscribed) return;
    const key = `${p.x},${p.y},${p.z},${p.yaw},${p.m},${p.f}`;
    if (key === moveLastKey) return;
    moveLastKey = key; moveLast = now;
    try { channel.send({ type: 'broadcast', event: 'move', payload: p }); } catch (_) {}
  }

  // 자리 고정(움직임 없음) 상태에서도 2.5초마다 생존 신호(ping)를 보내 접속자 목록을 유지한다.
  function sendPing() {
    if (!channel || !subscribed || !lastP) return;
    try { channel.send({ type: 'broadcast', event: 'ping', payload: lastP }); } catch (_) {}
  }

  function sendBye() {
    if (!channel) return;
    try { channel.send({ type: 'broadcast', event: 'bye', payload: { id: me.id } }); } catch (_) {}
    try { channel.untrack(); } catch (_) {}
  }

  async function resync() {
    try {
      const j = await isleJoinWorld();
      const list = Object.entries(j.edits || {}).map(([k, t]) => [Number(k), Number(t)]);
      if (api.onRemoteEdits) api.onRemoteEdits(list);
    } catch (_) {}
  }

  async function connect() {
    let mod;
    try {
      mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
    } catch (_) {
      throw new Error('ISLE_REALTIME_LIB');
    }
    sb = mod.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { realtime: { params: { eventsPerSecond: 20 } } });
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) { settled = true; reject(new Error('ISLE_REALTIME_TIMEOUT')); }
      }, 9000);
      channel = sb.channel(`isle:world:${ISLE_WORLD_ID}:v2`, {
        config: { broadcast: { self: false }, presence: { key: me.id } },
      });
      channel.on('broadcast', { event: 'move' }, (msg) => handleMove(msg?.payload));
      channel.on('broadcast', { event: 'ping' }, (msg) => handleMove(msg?.payload));
      channel.on('broadcast', { event: 'bye' }, (msg) => { const id = msg?.payload?.id; if (id && id !== me.id && peers.delete(id)) updateBadge(); });
      channel.on('broadcast', { event: 'edits' }, (msg) => handleEdits(msg?.payload));
      channel.on('presence', { event: 'sync' }, () => handlePresence());
      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          updateBadge();
          try { await channel.track({ id: me.id, nickname: me.nickname, dev: me.isDeveloper ? 1 : 0 }); } catch (_) {}
          clearInterval(pingTimer);
          pingTimer = setInterval(sendPing, 2500);
          if (wasSubscribed) { broadcastQueue.clear(); resync(); sendMove(lastP || undefined); }
          sendPing();
          wasSubscribed = true;
          if (!settled) { settled = true; clearTimeout(timer); resolve(); }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          subscribed = false;
          updateBadge();
          if (!settled) { settled = true; clearTimeout(timer); reject(new Error('ISLE_REALTIME_' + status)); }
        }
      });
    });
  }

  function disconnect() {
    clearInterval(pingTimer); pingTimer = 0;
    clearTimeout(saveTimer); clearTimeout(editBroadcastTimer); clearTimeout(editSaveTimer);
    try { if (channel && sb) sb.removeChannel(channel); } catch (_) {}
    subscribed = false;
  }

  try {
    window.addEventListener('pagehide', () => { sendBye(); flushEditsKeepalive(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { sendBye(); flushEditsKeepalive(); } else { sendPing(); } });
  } catch (_) {}

  const api = {
    worldId: ISLE_WORLD_ID,
    world: join.world || { id: ISLE_WORLD_ID, seed: 20261229 },
    join,
    userId: me.id,
    nickname: me.nickname,
    isDeveloper: me.isDeveloper,
    peers,
    onRemoteEdits: null,
    save, flushNow, queueEdit, sendMove, connect, disconnect, updateBadge, flushEditsKeepalive,
    get connected() { return subscribed; },
    get lastSaveResult() { return lastSaveResult; },
    get pendingEdits() { return editQueue.size; },
  };
  return api;
}

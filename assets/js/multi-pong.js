// 퐁(PONG) 1:1 멀티플레이 (실시간 · 103 SQL)
//  - Supabase Realtime Broadcast 'gemu-pong-{room_id}'
//      호스트: 공·패들·점수 상태 30Hz 송신(권위 시뮬레이션)
//      게스트: 패들 y 30Hz 송신
//  - 7점 선승 → gemu_mcl_pong_finish 기록(중복 방지) & 재경기(gemu_mcl_pong_rematch)
//  - 키보드(W/S/↑/↓) · 모바일 터치 드래그 · UP/DOWN 버튼 · 연결 불안정 폴백 안내
import {
  mclApi, mclErrorText, mclToast, mclEsc, mclAvatar, openRoomChannel,
  setModeSwitchButtons, MclLobby
} from './multi-classic.js?v=20261223mcl1';

const W = 480, H = 360;
const PW = 10, PH = 60, BS = 8;
const INIT_SPEED = 4.5, MAX_SPEED = 12, SPEED_STEP = 0.35;
const TARGET = 7;
const LEFT_X = 15, RIGHT_X = W - 25;
const SEND_MS = 33; // ~30Hz
const POLL_MS = 1400;

const $ = id => document.getElementById(id);

const st = {
  lobby: null, room: null, roomId: '', role: 'host', meId: '', hostId: '', guestId: '',
  channel: null, pollTimer: null, pollBusy: false, busy: false, mode: 'single',
  loopId: null, running: false, playing: false, lastTs: 0, round: 1,
  finishedShown: false, finishSent: false, finishBusy: false, finishError: false, recorded: false,
  lastStateAt: 0, lastGuestAt: 0, lastSendAt: 0, lastPaddleSendAt: 0, lastConnText: '',
  input: { up: false, down: false }, dragging: false, localY: H / 2 - PH / 2
};
const g = {
  hs: 0, gs: 0, leftY: H / 2 - PH / 2, rightY: H / 2 - PH / 2,
  bx: W / 2, by: H / 2, bvx: 0, bvy: 0, speed: INIT_SPEED, rally: 0
};
let ctx = null;

const clampY = y => Math.max(0, Math.min(H - PH, y));

function sfx(type) {
  try { if (typeof window.playSound === 'function') window.playSound(type); } catch {}
}

/* ---------- 방 상태 반영 ---------- */
function setMode(mode) {
  st.mode = mode;
  const single = $('pong-single-mode');
  const multi = $('pong-multi-mode');
  setModeSwitchButtons([$('mcl-pong-mode-single'), $('mcl-pong-mode-multi')], mode);
  if (single) single.hidden = mode !== 'single';
  if (multi) multi.hidden = mode !== 'multi';
  document.body.classList.toggle('mcl-pong-multi', mode === 'multi');
  try { window.gemuPongSetActive?.(mode === 'single'); } catch {}
  if (mode === 'multi') {
    try { window.closeHelpModal?.(); window.closeGameOverModal?.(); } catch {}
    if (!st.lobby) setupLobby();
    if (st.roomId) { st.lobby?.setVisible(false); pollNow(); }
    else st.lobby?.setVisible(true);
  } else {
    if (st.roomId) leaveRoom({ silent: true });
    stopPlaying();
    st.lobby?.setVisible(false);
  }
}

function setupLobby() {
  const root = $('mcl-pong-lobby-root');
  if (!root) return;
  st.lobby = new MclLobby({ game: 'pong', root, onEnterRoom: enterRoom });
}

function setRoomCode(room) {
  const el = $('mcl-pong-code');
  if (el) el.textContent = room.code;
}

function updateNames(room) {
  const host = room.players.find(p => p.is_host) || room.players[0];
  const guest = room.players.find(p => !p.is_host && !p.is_me) || room.players[1];
  const hName = host ? `${host.nickname}${host.is_me ? ' (나)' : ''}` : '호스트';
  const gName = guest ? `${guest.nickname}${guest.is_me ? ' (나)' : ''}` : '게스트';
  $('mcl-pong-hname').textContent = hName;
  $('mcl-pong-gname').textContent = gName;
  $('mcl-pong-round').textContent = `${st.round}차 · 먼저 ${TARGET}점`;
}

function renderWaiting(room) {
  const box = $('mcl-pong-wait-players');
  box.innerHTML = room.players.map(p => `
    <div class="mcl-player${p.is_me ? ' is-me' : ''}">
      <span class="mcl-avatar">${mclAvatar(p.avatar, 40, p.nickname)}</span>
      <div class="mcl-player-meta">
        <div class="mcl-player-name">${mclEsc(p.nickname)} ${p.is_me ? '<span class="mcl-badge mcl-badge-me">나</span>' : ''} ${p.is_host ? '<span class="mcl-badge">방장</span>' : ''}</div>
        <div class="mcl-player-sub">${p.is_host ? '호스트 · 왼쪽(초록)' : '게스트 · 오른쪽(핑크)'}</div>
      </div>
    </div>`).join('');
  $('mcl-pong-wait-hint').textContent = room.is_host
    ? `친구에게 방 코드 ${room.code}를 알려 주세요. 들어오면 바로 경기가 시작돼요.`
    : '방장의 방에 입장했어요. 곧 경기가 시작돼요.';
}

function syncRoom(room) {
  if (!room || room.id !== st.roomId) return;
  st.room = room;
  st.hostId = room.players[0]?.id || st.hostId;
  st.guestId = room.players[1]?.id || st.guestId;
  st.meId = room.you?.id || st.meId;
  setRoomCode(room);
  updateNames(room);
  if (room.status === 'waiting') {
    stopPlaying();
    st.finishedShown = false;
    $('mcl-pong-waiting').hidden = false;
    $('mcl-pong-game').hidden = true;
    renderWaiting(room);
    $('mcl-pong-status').textContent = '상대가 입장하면 자동으로 시작돼요.';
  } else if (room.status === 'playing') {
    $('mcl-pong-waiting').hidden = true;
    $('mcl-pong-game').hidden = false;
    const pr = room.public_state?.pong || {};
    const round = Number(pr.round || 1);
    if (!st.playing || st.round !== round) {
      startMultiGame(room);
    }
    $('mcl-pong-status').textContent = st.role === 'host'
      ? '7점 선승 · 왼쪽 초록 패들(나)을 조종하세요. 키보드 W/S·↑/↓ 또는 드래그!'
      : '7점 선승 · 오른쪽 핑크 패들(나)을 조종하세요. 키보드 W/S·↑/↓ 또는 드래그!';
  } else if (room.status === 'finished') {
    $('mcl-pong-waiting').hidden = true;
    $('mcl-pong-game').hidden = false;
    const pr = room.public_state?.pong || {};
    if (!st.finishedShown) {
      stopPlaying();
      g.hs = Number(pr.host_score ?? g.hs);
      g.gs = Number(pr.guest_score ?? g.gs);
      st.recorded = true;
      updateScoreHud();
      showResultBanner(pr.winner_id, room);
    }
    $('mcl-pong-status').textContent = '경기 종료';
  }
}

/* ---------- 게임 시작 ---------- */
function startMultiGame(room) {
  const pr = room.public_state?.pong || {};
  st.playing = true;
  st.finishedShown = false;
  st.finishSent = false;
  st.finishBusy = false;
  st.finishError = false;
  st.recorded = false;
  st.round = Number(pr.round || 1);
  g.hs = Number(pr.host_score || 0);
  g.gs = Number(pr.guest_score || 0);
  g.leftY = H / 2 - PH / 2;
  g.rightY = H / 2 - PH / 2;
  st.localY = g.rightY;
  g.rally = 0;
  g.speed = INIT_SPEED;
  resetBall(Math.random() > 0.5);
  st.lastTs = 0;
  st.lastSendAt = 0;
  st.lastPaddleSendAt = 0;
  st.lastStateAt = performance.now();
  st.lastGuestAt = performance.now();
  st.lastConnText = '';
  $('mcl-pong-banner').hidden = true;
  $('mcl-pong-waiting').hidden = true;
  $('mcl-pong-game').hidden = false;
  updateNames(room);
  updateScoreHud();
  updateConnText('● 실시간 연결됨');
  startLoop();
  if (st.role === 'host') sendHostState(performance.now());
}

function resetBall(dirToRight) {
  g.bx = W / 2;
  g.by = H / 2;
  g.speed = INIT_SPEED;
  const angle = (Math.random() * 0.6 - 0.3);
  g.bvx = (dirToRight ? 1 : -1) * g.speed * Math.cos(angle);
  g.bvy = g.speed * Math.sin(angle);
  g.rally = 0;
}

/* ---------- 루프 ---------- */
function startLoop() {
  if (st.running) return;
  st.running = true;
  st.lastTs = 0;
  st.loopId = requestAnimationFrame(tick);
}
function stopPlaying() {
  st.playing = false;
  st.running = false;
  if (st.loopId) cancelAnimationFrame(st.loopId);
  st.loopId = null;
}
function tick(ts) {
  if (!st.playing) { st.running = false; return; }
  const dt = st.lastTs ? Math.min(48, ts - st.lastTs) : 16.667;
  st.lastTs = ts;
  const k = dt / 16.667;
  if (st.role === 'host') hostStep(k, ts);
  else guestStep(k, ts);
  render();
  if (!st.playing) { st.running = false; return; }
  st.loopId = requestAnimationFrame(tick);
}

function hostStep(k, ts) {
  // 왼쪽 패들(호스트) 입력
  if (st.input.up) g.leftY -= 6.5 * k;
  if (st.input.down) g.leftY += 6.5 * k;
  g.leftY = clampY(g.leftY);

  g.bx += g.bvx * k;
  g.by += g.bvy * k;

  if (g.by <= BS || g.by >= H - BS) {
    g.by = Math.max(BS, Math.min(H - BS, g.by));
    g.bvy *= -1;
    sfx('wall');
  }
  // 왼쪽 패들(호스트)
  if (g.bvx < 0 && g.bx - BS <= LEFT_X + PW && g.bx + BS >= LEFT_X &&
      g.by >= g.leftY && g.by <= g.leftY + PH) {
    g.bx = LEFT_X + PW + BS;
    g.speed = Math.min(MAX_SPEED, g.speed + SPEED_STEP);
    const hitPos = (g.by - (g.leftY + PH / 2)) / (PH / 2);
    const angle = hitPos * (Math.PI / 3);
    g.bvx = g.speed * Math.cos(angle);
    g.bvy = g.speed * Math.sin(angle);
    g.rally++;
    sfx('hit');
  }
  // 오른쪽 패들(게스트)
  if (g.bvx > 0 && g.bx + BS >= RIGHT_X && g.bx - BS <= RIGHT_X + PW &&
      g.by >= g.rightY && g.by <= g.rightY + PH) {
    g.bx = RIGHT_X - BS;
    g.speed = Math.min(MAX_SPEED, g.speed + SPEED_STEP);
    const hitPos = (g.by - (g.rightY + PH / 2)) / (PH / 2);
    const angle = hitPos * (Math.PI / 3);
    g.bvx = -g.speed * Math.cos(angle);
    g.bvy = g.speed * Math.sin(angle);
    g.rally++;
    sfx('hit');
  }
  // 득점
  if (g.bx < 0) {
    g.gs++;
    sfx('score');
    updateScoreHud();
    if (g.gs >= TARGET) { hostFinish(); return; }
    resetBall(true);
  } else if (g.bx > W) {
    g.hs++;
    sfx('score');
    updateScoreHud();
    if (g.hs >= TARGET) { hostFinish(); return; }
    resetBall(false);
  }

  updateConn(ts);
  if (ts - st.lastSendAt >= SEND_MS) {
    st.lastSendAt = ts;
    sendHostState(ts);
  }
}

function guestStep(k, ts) {
  if (st.input.up) st.localY -= 6.5 * k;
  if (st.input.down) st.localY += 6.5 * k;
  st.localY = clampY(st.localY);
  g.rightY = st.localY;

  updateConn(ts);
  if (ts - st.lastPaddleSendAt >= SEND_MS) {
    st.lastPaddleSendAt = ts;
    sendGame('paddle', { y: Math.round(st.localY * 10) / 10 });
  }
}

function sendHostState(ts) {
  sendGame('state', {
    bx: Math.round(g.bx * 10) / 10, by: Math.round(g.by * 10) / 10,
    bvx: g.bvx, bvy: g.bvy,
    l: Math.round(g.leftY * 10) / 10, r: Math.round(g.rightY * 10) / 10,
    hs: g.hs, gs: g.gs, rally: g.rally
  });
}

function sendGame(event, payload = {}) {
  try { st.channel?.send?.(event, payload); } catch {}
}

/* ---------- 네트워크 수신 ---------- */
function onHostState(payload) {
  if (st.role !== 'guest' || !st.playing) return;
  st.lastStateAt = performance.now();
  g.bx = Number(payload.bx) || 0;
  g.by = Number(payload.by) || 0;
  g.bvx = Number(payload.bvx) || 0;
  g.bvy = Number(payload.bvy) || 0;
  g.leftY = clampY(Number(payload.l) || 0);
  g.hs = Number(payload.hs) || 0;
  g.gs = Number(payload.gs) || 0;
  g.rally = Number(payload.rally) || 0;
  updateScoreHud();
  if (!st.finishedShown && (g.hs >= TARGET || g.gs >= TARGET)) {
    // 호스트가 곧 종료 RPC를 기록 — 상태를 확인한다
    pollNow();
  }
}

function onGuestPaddle(payload) {
  if (st.role !== 'host') return;
  g.rightY = clampY(Number(payload.y) || 0);
  st.lastGuestAt = performance.now();
}

function onFinishEvent(payload) {
  if (st.role !== 'guest' || st.finishedShown) return;
  g.hs = Number(payload.hs) || g.hs;
  g.gs = Number(payload.gs) || g.gs;
  st.recorded = true;
  if (st.room) { st.room.status = 'finished'; }
  stopPlaying();
  updateScoreHud();
  showResultBanner(payload.winner_id, st.room);
  $('mcl-pong-status').textContent = '경기 종료';
}

function onRematchEvent() {
  if (st.role === 'guest') pollNow();
}

/* ---------- 종료 기록 ---------- */
function hostFinish() {
  stopPlaying();
  updateScoreHud();
  const winnerId = g.hs > g.gs ? st.hostId : st.guestId;
  st.finishedShown = true;
  showResultBanner(winnerId, st.room);
  hostReportFinish();
}

async function hostReportFinish() {
  if (st.role !== 'host' || !st.roomId) return;
  if (st.finishSent) return;
  st.finishSent = true;
  st.finishBusy = true;
  st.finishError = false;
  const winnerId = g.hs > g.gs ? st.hostId : st.guestId;
  updateBannerButtons();
  try {
    const room = await mclApi.pongFinish(st.roomId, g.hs, g.gs, winnerId);
    if (!st.roomId) return;
    st.finishBusy = false;
    st.recorded = true;
    if (room && room.id) st.room = room;
    sendGame('finish', { hs: g.hs, gs: g.gs, winner_id: winnerId });
    sendGame('refresh', {});
    updateBannerButtons();
  } catch (e) {
    st.finishBusy = false;
    st.finishError = true;
    st.finishSent = false;
    mclToast(mclErrorText(e), 'err');
    updateBannerButtons();
  }
}

function showResultBanner(winnerId, room) {
  st.finishedShown = true;
  const banner = $('mcl-pong-banner');
  if (!banner) return;
  banner.hidden = false;
  const meId = room?.you?.id || st.meId;
  const won = winnerId === meId;
  $('mcl-pong-banner-title').textContent = won ? '🏆 승리!' : '😢 패배';
  $('mcl-pong-banner-sub').textContent = `${g.hs} - ${g.gs}${won ? ' · 7점 선승 달성!' : ' · 상대가 7점을 먼저 달성했어요'}`;
  updateBannerButtons();
}

function updateBannerButtons() {
  const retry = $('mcl-pong-retry');
  const rematch = $('mcl-pong-rematch');
  const note = $('mcl-pong-banner-note');
  if (!retry || !rematch || !note) return;
  if (st.role === 'host') {
    retry.hidden = !st.finishError;
    rematch.hidden = st.finishError || st.finishBusy || !st.recorded;
    rematch.disabled = st.busy || st.finishBusy;
    note.textContent = st.finishError
      ? '결과 저장에 실패했어요. 다시 시도해 주세요.'
      : (st.finishBusy ? '결과를 저장하는 중…' : '재경기를 누르면 점수가 초기화돼요.');
  } else {
    retry.hidden = true;
    rematch.hidden = true;
    note.textContent = '방장이 재경기를 시작할 수 있어요.';
  }
}

async function doRematch() {
  if (st.busy || !st.roomId || st.role !== 'host') return;
  st.busy = true;
  updateBannerButtons();
  try {
    const room = await mclApi.pongRematch(st.roomId);
    if (!st.roomId) return;
    st.busy = false;
    st.room = room;
    startMultiGame(room);
    sendGame('rematch', { round: st.round });
    sendGame('refresh', {});
  } catch (e) {
    st.busy = false;
    mclToast(mclErrorText(e), 'err');
  } finally {
    st.busy = false;
    updateBannerButtons();
  }
}

/* ---------- 렌더 ---------- */
function render() {
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = '#222738';
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(W / 2, 0);
  ctx.lineTo(W / 2, H);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#00ff66';
  ctx.shadowColor = '#00ff66';
  ctx.shadowBlur = 10;
  ctx.fillRect(LEFT_X, g.leftY, PW, PH);
  ctx.fillStyle = '#ff0055';
  ctx.shadowColor = '#ff0055';
  ctx.fillRect(RIGHT_X, g.rightY, PW, PH);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#00f0ff';
  ctx.shadowBlur = 12;
  ctx.fillRect(g.bx - BS / 2, g.by - BS / 2, BS, BS);
  ctx.shadowBlur = 0;

  if (st.playing) updateScoreHud();
}

function updateScoreHud() {
  const hs = $('mcl-pong-hs'), gs = $('mcl-pong-gs'), rl = $('mcl-pong-rally');
  if (hs) hs.textContent = String(g.hs);
  if (gs) gs.textContent = String(g.gs);
  if (rl) rl.textContent = `랠리 ${g.rally}`;
}

function updateConn(now) {
  if (!st.playing) return;
  let text;
  if (st.role === 'host') {
    text = now - st.lastGuestAt > 3000 ? '⚠ 상대 연결이 불안정해요…' : '● 실시간 연결됨';
  } else {
    const gap = now - st.lastStateAt;
    text = gap > 2800 ? '⚠ 연결이 불안정해요… 다시 연결 중' : (gap > 900 ? '● 연결 유지 중' : '● 실시간 연결됨');
  }
  updateConnText(text);
}
function updateConnText(text) {
  if (st.lastConnText === text) return;
  st.lastConnText = text;
  const el = $('mcl-pong-conn');
  if (el) { el.textContent = text; el.dataset.warn = String(text.startsWith('⚠')); }
}

/* ---------- 입력 ---------- */
function applyPointerY(clientY) {
  const canvas = $('mcl-pong-canvas');
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.height) return;
  const y = (clientY - rect.top) * (H / rect.height);
  const target = clampY(y - PH / 2);
  if (st.role === 'host') { g.leftY = target; st.localY = target; }
  else { st.localY = target; g.rightY = target; }
}

function bindInputs() {
  window.addEventListener('keydown', e => {
    if (st.mode !== 'multi' || !st.playing) return;
    if (e.code === 'KeyW' || e.code === 'ArrowUp') { st.input.up = true; if (e.code.startsWith('Arrow')) e.preventDefault(); }
    if (e.code === 'KeyS' || e.code === 'ArrowDown') { st.input.down = true; if (e.code.startsWith('Arrow')) e.preventDefault(); }
  });
  window.addEventListener('keyup', e => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') st.input.up = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') st.input.down = false;
  });

  const bindHold = (id, dir) => {
    const btn = $(id);
    if (!btn) return;
    const on = e => { e.preventDefault(); st.input[dir] = true; };
    const off = () => { st.input[dir] = false; };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
    btn.addEventListener('pointerleave', off);
    btn.addEventListener('contextmenu', e => e.preventDefault());
    btn.addEventListener('touchstart', on, { passive: false });
    btn.addEventListener('touchend', off);
    btn.addEventListener('touchcancel', off);
  };
  bindHold('mcl-pong-up', 'up');
  bindHold('mcl-pong-down', 'down');

  const canvas = $('mcl-pong-canvas');
  if (canvas) {
    canvas.addEventListener('pointerdown', e => {
      if (st.mode !== 'multi' || !st.playing) return;
      st.dragging = true;
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      applyPointerY(e.clientY);
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', e => {
      if (!st.dragging) return;
      applyPointerY(e.clientY);
      e.preventDefault();
    });
    const endDrag = () => { st.dragging = false; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', endDrag);
    canvas.addEventListener('touchstart', e => {
      if (st.mode !== 'multi' || !st.playing || !e.touches[0]) return;
      st.dragging = true;
      applyPointerY(e.touches[0].clientY);
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', e => {
      if (!st.dragging || !e.touches[0]) return;
      applyPointerY(e.touches[0].clientY);
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', endDrag);
    canvas.addEventListener('touchcancel', endDrag);
  }
}

/* ---------- 방 입장 / 나가기 ---------- */
function enterRoom(room) {
  st.room = room;
  st.roomId = room.id;
  st.role = room.is_host ? 'host' : 'guest';
  st.meId = room.you?.id || '';
  st.hostId = room.players[0]?.id || '';
  st.guestId = room.players[1]?.id || '';
  st.busy = false;
  st.playing = false;
  st.running = false;
  st.finishedShown = false;
  st.finishSent = false;
  st.finishError = false;
  st.recorded = false;
  st.round = 1;
  $('mcl-pong-lobby-root').hidden = true;
  $('mcl-pong-room').hidden = false;
  $('mcl-pong-banner').hidden = true;

  try { st.channel?.close?.(); } catch {}
  st.channel = null;
  const rid = room.id;
  openRoomChannel(rid, 'gemu-pong-', {
    state: onHostState,
    paddle: onGuestPaddle,
    finish: onFinishEvent,
    rematch: onRematchEvent,
    refresh: () => pollNow()
  }).then(ch => { if (st.roomId === rid) st.channel = ch; })
    .catch(() => {});

  syncRoom(room);
  if (st.pollTimer) clearInterval(st.pollTimer);
  st.pollTimer = setInterval(() => { if (!document.hidden && st.roomId) pollNow(); }, POLL_MS);
  pollNow();
}

async function pollNow() {
  if (!st.roomId || st.pollBusy) return;
  const rid = st.roomId;
  st.pollBusy = true;
  try {
    const room = await mclApi.state(rid);
    if (st.roomId === rid) syncRoom(room);
  } catch (e) {
    const code = e?.code || e?.message;
    if (st.roomId === rid && (code === 'MCL_NOT_IN_ROOM' || code === 'MCL_ROOM_NOT_FOUND')) {
      cleanupRoom();
      showLobby();
      mclToast('방이 닫혔어요.', 'err');
    }
  } finally {
    st.pollBusy = false;
  }
}

function cleanupRoom() {
  stopPlaying();
  if (st.pollTimer) { clearInterval(st.pollTimer); st.pollTimer = null; }
  st.pollBusy = false;
  try { st.channel?.close?.(); } catch {}
  st.channel = null;
  st.room = null;
  st.roomId = '';
  st.busy = false;
  st.finishedShown = false;
  st.input.up = false;
  st.input.down = false;
  const roomEl = $('mcl-pong-room');
  if (roomEl) roomEl.hidden = true;
}

function showLobby() {
  const lobbyRoot = $('mcl-pong-lobby-root');
  if (lobbyRoot) lobbyRoot.hidden = false;
  st.lobby?.setVisible(true);
}

async function leaveRoom({ silent = false } = {}) {
  const rid = st.roomId;
  if (!rid) return;
  cleanupRoom();
  if (!silent) {
    try { await mclApi.leaveRoom(rid); } catch {}
    showLobby();
    mclToast('방에서 나왔어요.');
  } else {
    mclApi.leaveRoom(rid).catch(() => {});
  }
}

/* ---------- 초기화 ---------- */
function init() {
  const canvas = $('mcl-pong-canvas');
  if (!canvas || !$('mcl-pong-room')) return;
  ctx = canvas.getContext('2d');
  bindInputs();

  $('mcl-pong-mode-single')?.addEventListener('click', () => setMode('single'));
  $('mcl-pong-mode-multi')?.addEventListener('click', () => setMode('multi'));
  $('mcl-pong-leave')?.addEventListener('click', () => leaveRoom());
  $('mcl-pong-banner-leave')?.addEventListener('click', () => leaveRoom());
  $('mcl-pong-copy')?.addEventListener('click', async () => {
    const code = st.room?.code || '';
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      mclToast(`방 코드를 복사했어요: ${code}`);
    } catch {
      mclToast(`방 코드: ${code}`);
    }
  });
  $('mcl-pong-rematch')?.addEventListener('click', doRematch);
  $('mcl-pong-retry')?.addEventListener('click', () => {
    if (st.role === 'host' && st.finishError) {
      st.finishError = false;
      hostReportFinish();
    }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && st.roomId) pollNow(); });
  setMode('single');
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (window.__MCL_TEST_REALTIME__) window.__MCL_PONG_TEST__ = { g, st };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

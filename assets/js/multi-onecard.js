// 원카드 멀티플레이 (실시간 대전 · 103 SQL)
//  - 1~1.2초 폴링 + Supabase Realtime Broadcast('gemu-mcl-{room_id}' refresh) 이중 갱신
//  - 타인은 아바타·닉네임·손패 장수만 표시(타인 손패·덱은 서버에서도 비노출)
//  - 7 문양 선택 팝업 · 원카드! 버튼 · 승패 배너 & 재경기
import {
  mclApi, mclErrorText, mclToast, mclEsc, mclAvatar, openRoomChannel,
  setModeSwitchButtons, MclLobby, isLoggedIn
} from './multi-classic.js?v=20261223mcl1';

const COLORS = ['red', 'yellow', 'green', 'blue'];
const COLOR_LABEL = { red: '빨강', yellow: '노랑', green: '초록', blue: '파랑' };
const KIND_LABEL = { num: '', attack2: '+2', attack3: '+3', skip: '점프', reverse: '방향', wild: '색 변경', joker: '+4' };
const POLL_MS = 1100;

const $ = id => document.getElementById(id);

const st = {
  lobby: null, room: null, roomId: '', channel: null,
  pollTimer: null, pollBusy: false, busy: false, pendingWild: null,
  mode: 'single', lastCode: ''
};

/* ---------- 규칙 표시용(서버와 동일 규칙) ---------- */
function colorClass(card) {
  return (card.kind === 'wild' || card.kind === 'joker') ? 'wild' : card.color;
}
function isPlayableNow(card, top, currentColor, pending) {
  if (pending > 0) return ['attack2', 'attack3', 'joker'].includes(card.kind);
  if (!top) return true;
  if (card.kind === 'joker' || card.kind === 'wild') return true;
  if (card.color === currentColor) return true;
  return card.value === top.value && card.kind !== 'joker';
}

/* ---------- 카드 DOM ---------- */
function makeCardEl(card, { playable = false, tag = 'div' } = {}) {
  const el = document.createElement(tag);
  if (tag === 'button') el.type = 'button';
  el.className = `oc-card oc-${card.kind} oc-c-${colorClass(card)}${playable ? ' playable' : ''}`;
  el.dataset.cardId = card.id;
  const colorName = card.color === 'black' ? '조커' : (COLOR_LABEL[card.color] || '');
  el.setAttribute('aria-label', `${colorName} ${card.label}`);
  el.innerHTML = `<span class="oc-label">${mclEsc(card.label)}</span><span class="oc-kind">${KIND_LABEL[card.kind] || ''}</span>`;
  return el;
}

/* ---------- 렌더 ---------- */
function render(room) {
  if (!room) return;
  setRoomHead(room);
  if (room.status === 'waiting') {
    $('mcl-oc-waiting').hidden = false;
    $('mcl-oc-game').hidden = true;
    renderWaiting(room);
  } else {
    $('mcl-oc-waiting').hidden = true;
    $('mcl-oc-game').hidden = false;
    renderOpponents(room);
    renderCenter(room);
    renderHand(room);
    renderBanner(room);
    renderLog(room);
  }
  renderStatus(room);
  updateButtons(room);
}

function setRoomHead(room) {
  if (st.lastCode !== room.code) {
    st.lastCode = room.code;
    $('mcl-oc-code').textContent = room.code;
  }
}

function playerAvatar(p, size = 38) {
  return `<span class="mcl-avatar">${mclAvatar(p.avatar, size, p.nickname)}</span>`;
}

function renderWaiting(room) {
  const box = $('mcl-oc-wait-players');
  box.innerHTML = room.players.map(p => `
    <div class="mcl-player${p.is_me ? ' is-me' : ''}">
      ${playerAvatar(p, 40)}
      <div class="mcl-player-meta">
        <div class="mcl-player-name">${mclEsc(p.nickname)} ${p.is_me ? '<span class="mcl-badge mcl-badge-me">나</span>' : ''} ${p.is_host ? '<span class="mcl-badge">방장</span>' : ''}</div>
        <div class="mcl-player-sub">${p.ready ? '준비 완료' : '대기 중'}</div>
      </div>
    </div>`).join('');
  const host = Boolean(room.is_host);
  const n = room.players.length;
  const hint = $('mcl-oc-wait-hint');
  const start = $('mcl-oc-start');
  if (host) {
    hint.textContent = n < 2
      ? `친구에게 방 코드 ${room.code}를 알려 주세요. 2명 이상 모이면 시작할 수 있어요.`
      : `모두 모였어요! (${n}/${room.max_players}명) 게임 시작을 눌러 주세요.`;
    start.hidden = false;
    start.disabled = n < 2 || st.busy;
    start.textContent = `게임 시작 (${n}/${room.max_players}명)`;
  } else {
    hint.textContent = `방장(${mclEsc(room.players.find(p => p.is_host)?.nickname || '')})이 시작하기를 기다리는 중이에요.`;
    start.hidden = true;
  }
}

function renderOpponents(room) {
  const ps = room.public_state || {};
  const turn = ps.turn;
  const declared = ps.declared || {};
  const others = room.players.filter(p => !p.is_me);
  const box = $('mcl-oc-opponents');
  if (!others.length) { box.innerHTML = ''; return; }
  box.innerHTML = others.map(p => {
    const isTurn = room.status === 'playing' && turn === p.seat && !p.left;
    const backs = Math.min(Math.max(p.hand_count || 0, 0), 8);
    const backHtml = Array.from({ length: backs }, () => '<span class="mcl-mini-back"></span>').join('');
    const extra = (p.hand_count || 0) > 8 ? `<span class="mcl-more">+${p.hand_count - 8}</span>` : '';
    const oneCard = p.hand_count === 1 && declared[p.id] === true;
    return `
      <div class="mcl-opp-card${isTurn ? ' is-turn' : ''}${p.left ? ' is-left' : ''}">
        <div class="mcl-opp-top">
          ${playerAvatar(p, 40)}
          <div class="mcl-opp-meta">
            <div class="mcl-opp-name">${mclEsc(p.nickname)} ${p.is_host ? '<span class="mcl-badge">방장</span>' : ''} ${isTurn ? '<span class="mcl-badge mcl-badge-turn">차례</span>' : ''} ${p.left ? '<span class="mcl-badge mcl-badge-muted">나감</span>' : ''}</div>
            <div class="mcl-opp-sub">카드 <b>${p.hand_count || 0}</b>장 · <b>${p.score || 0}</b>승</div>
          </div>
        </div>
        <div class="mcl-opp-bottom">
          <div class="mcl-hand-backs" aria-label="상대 손패 ${p.hand_count || 0}장">${backHtml}${extra || (p.hand_count === 0 ? '<span class="mcl-muted">카드 없음</span>' : '')}</div>
          ${oneCard ? '<span class="mcl-badge mcl-badge-warn">원카드!</span>' : ''}
        </div>
      </div>`;
  }).join('');
}

function renderCenter(room) {
  const ps = room.public_state || {};
  const top = ps.top_card;
  const discard = $('mcl-oc-discard');
  discard.innerHTML = '';
  if (top) discard.append(makeCardEl(top));
  const colorEl = $('mcl-oc-color');
  colorEl.textContent = COLOR_LABEL[ps.current_color] || '-';
  colorEl.className = `oc-color-tag oc-bg-${ps.current_color || 'red'}`;
  $('mcl-oc-deck').textContent = String(room.deck_count ?? ps.deck_count ?? 0);
  const pending = ps.pending_draw || 0;
  const pendingEl = $('mcl-oc-pending');
  pendingEl.hidden = pending <= 0;
  pendingEl.textContent = pending > 0 ? `공격 +${pending}` : '';
  $('mcl-oc-dir').textContent = (ps.direction || 1) < 0 ? '↺ 역방향' : '↻ 시계방향';
}

function renderHand(room) {
  const ps = room.public_state || {};
  const hand = Array.isArray(room.hand) ? room.hand : [];
  $('mcl-oc-mycount').textContent = String(hand.length);
  const box = $('mcl-oc-hand');
  box.innerHTML = '';
  const myTurn = room.status === 'playing' && ps.turn === room.you.seat;
  const pending = ps.pending_draw || 0;
  hand.forEach(card => {
    const playable = myTurn && isPlayableNow(card, ps.top_card, ps.current_color, pending);
    const el = makeCardEl(card, { playable, tag: 'button' });
    el.addEventListener('click', () => onCardPick(card, playable));
    box.append(el);
  });
}

function renderBanner(room) {
  const banner = $('mcl-oc-banner');
  if (room.status !== 'finished') { banner.hidden = true; return; }
  banner.hidden = false;
  const ps = room.public_state || {};
  const winner = room.players.find(p => p.id === ps.winner_id);
  const won = winner && winner.id === room.you.id;
  const title = winner
    ? (won ? '🏆 승리했어요!' : `😢 ${winner.nickname}님이 승리했어요`)
    : '판이 끝났어요';
  $('mcl-oc-banner-title').textContent = title;
  const scoreLine = room.players.map(p => `${p.nickname} ${p.score || 0}승`).join(' · ');
  $('mcl-oc-banner-sub').textContent = `${(ps.round || 1)}차 판 결과 · ${scoreLine}`;
  const rematch = $('mcl-oc-rematch');
  rematch.hidden = !room.is_host;
  rematch.disabled = st.busy;
  $('mcl-oc-banner-note').textContent = room.is_host ? '다음 판을 시작하면 점수(승수)가 이어져요.' : '방장이 다음 판을 시작할 수 있어요.';
}

function renderLog(room) {
  const ps = room.public_state || {};
  const log = Array.isArray(ps.log) ? ps.log.slice(-3) : [];
  const box = $('mcl-oc-log');
  box.innerHTML = log.map(line => `<li>${mclEsc(line)}</li>`).join('');
}

function renderStatus(room) {
  const el = $('mcl-oc-status');
  const ps = room.public_state || {};
  if (room.status === 'waiting') {
    el.textContent = room.is_host
      ? `친구가 방 코드 ${room.code}로 들어오면 게임 시작을 눌러 주세요.`
      : '방장이 시작하기를 기다리는 중이에요.';
    return;
  }
  if (room.status === 'finished') {
    const winner = room.players.find(p => p.id === ps.winner_id);
    el.textContent = winner
      ? (winner.id === room.you.id ? '승리했어요! 손의 카드를 모두 냈습니다.' : `${winner.nickname}님이 먼저 카드를 다 냈어요.`)
      : '판이 끝났어요.';
    return;
  }
  const myTurn = ps.turn === room.you.seat;
  const pending = ps.pending_draw || 0;
  const cur = room.players.find(p => p.seat === ps.turn);
  if (myTurn) {
    if (pending > 0) el.textContent = `공격 ${pending}장! 공격 카드(2·A·★)로 막거나 [공격 받기]로 받으세요.`;
    else if (ps.drawn_by === room.you.id) el.textContent = '뽑은 카드를 낼 수 있어요! 낼 카드를 고르거나 [차례 넘기기]를 누르세요.';
    else el.textContent = '내 차례예요. 낼 카드를 고르세요.';
  } else {
    el.textContent = `${cur ? cur.nickname : '상대'} 차례${pending > 0 ? ` · 공격 +${pending}` : ''}`;
  }
}

function updateButtons(room) {
  if (!room) return;
  const ps = room.public_state || {};
  const hand = Array.isArray(room.hand) ? room.hand : [];
  const myTurn = room.status === 'playing' && ps.turn === room.you.seat;
  const pending = ps.pending_draw || 0;
  const draw = $('mcl-oc-draw');
  draw.disabled = !myTurn || st.busy;
  draw.textContent = pending > 0
    ? `공격 ${pending}장 받기`
    : (ps.drawn_by === room.you.id ? '차례 넘기기' : '카드 한 장 받기');
  const declare = $('mcl-oc-declare');
  const canDeclare = room.status === 'playing' && hand.length === 1 && !(ps.declared || {})[room.you.id] && !st.busy;
  declare.disabled = !canDeclare;
  declare.classList.toggle('oc-shake', canDeclare);
  if (room.status === 'finished') {
    const rematch = $('mcl-oc-rematch');
    if (!rematch.hidden) rematch.disabled = st.busy;
  }
  const start = $('mcl-oc-start');
  if (room.status === 'waiting') {
    start.disabled = room.players.length < 2 || st.busy;
  }
}

/* ---------- 동작 ---------- */
function onCardPick(card, playable) {
  const room = st.room;
  if (!room || room.status !== 'playing' || st.busy) return;
  const ps = room.public_state || {};
  if (ps.turn !== room.you.seat) { mclToast('상대 차례예요.', 'err'); return; }
  const pending = ps.pending_draw || 0;
  if (!playable) {
    if (pending > 0 && !['attack2', 'attack3', 'joker'].includes(card.kind)) {
      mclToast('공격을 막으려면 공격 카드(2·A·★)를 내야 해요.', 'err');
    } else {
      mclToast('지금 낼 수 없는 카드예요.', 'err');
    }
    return;
  }
  if (card.kind === 'wild' || card.kind === 'joker') {
    st.pendingWild = card;
    openColorPicker();
    return;
  }
  doAction('play', { card_id: card.id });
}

function openColorPicker() {
  const picker = $('mcl-color-picker');
  if (!picker) return;
  picker.hidden = false;
  picker.querySelectorAll('button[data-color]').forEach(btn => {
    btn.onclick = () => {
      picker.hidden = true;
      const card = st.pendingWild;
      st.pendingWild = null;
      if (card) doAction('play', { card_id: card.id, color: btn.dataset.color });
    };
  });
}
function closeColorPicker() {
  const picker = $('mcl-color-picker');
  if (picker) picker.hidden = true;
  st.pendingWild = null;
}

async function doAction(action, payload = {}) {
  const room = st.room;
  if (!room || !st.roomId || st.busy) return;
  st.busy = true;
  updateButtons(room);
  try {
    const next = await mclApi.onecardAction(st.roomId, action, payload);
    if (!st.roomId) return;
    applyRoom(next);
    sendRefresh();
  } catch (e) {
    mclToast(mclErrorText(e), 'err');
    if (st.roomId) pollNow();
  } finally {
    st.busy = false;
    if (st.room) updateButtons(st.room);
  }
}

function applyRoom(room) {
  if (!room || !room.id) return;
  if (room.id !== st.roomId) return;
  st.room = room;
  render(room);
}

function sendRefresh() {
  try { st.channel?.send?.('refresh', {}); } catch {}
}

async function pollNow() {
  if (!st.roomId || st.pollBusy) return;
  const rid = st.roomId;
  st.pollBusy = true;
  try {
    const room = await mclApi.state(rid);
    if (st.roomId === rid) applyRoom(room);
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

function startPolling() {
  if (st.pollTimer) clearInterval(st.pollTimer);
  st.pollTimer = setInterval(() => { if (!document.hidden) pollNow(); }, POLL_MS);
}

/* ---------- 방 입장 / 나가기 ---------- */
function enterRoom(room) {
  st.room = room;
  st.roomId = room.id;
  st.busy = false;
  st.pendingWild = null;
  st.lastCode = '';
  closeColorPicker();
  $('mcl-oc-lobby-root').hidden = true;
  $('mcl-oc-room').hidden = false;
  applyRoom(room);

  try { st.channel?.close?.(); } catch {}
  st.channel = null;
  const rid = room.id;
  openRoomChannel(rid, 'gemu-mcl-', { refresh: () => { pollNow(); } })
    .then(ch => { if (st.roomId === rid) st.channel = ch; })
    .catch(() => {});
  startPolling();
  pollNow();
}

function cleanupRoom() {
  if (st.pollTimer) { clearInterval(st.pollTimer); st.pollTimer = null; }
  st.pollBusy = false;
  try { st.channel?.close?.(); } catch {}
  st.channel = null;
  st.room = null;
  st.roomId = '';
  st.busy = false;
  st.lastCode = '';
  closeColorPicker();
  const roomEl = $('mcl-oc-room');
  if (roomEl) roomEl.hidden = true;
  const gameEl = $('mcl-oc-game');
  if (gameEl) gameEl.hidden = true;
  const waitEl = $('mcl-oc-waiting');
  if (waitEl) waitEl.hidden = true;
}

function showLobby() {
  const lobbyRoot = $('mcl-oc-lobby-root');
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

/* ---------- 모드 전환 ---------- */
function setMode(mode) {
  st.mode = mode;
  const single = $('oc-single-mode');
  const multi = $('oc-multi-mode');
  setModeSwitchButtons([$('mcl-mode-single'), $('mcl-mode-multi')], mode);
  if (single) single.hidden = mode !== 'single';
  if (multi) multi.hidden = mode !== 'multi';
  document.body.classList.toggle('mcl-mode-multi', mode === 'multi');
  if (mode === 'multi') {
    if (!st.lobby) setupLobby();
    if (st.roomId) { st.lobby?.setVisible(false); pollNow(); }
    else st.lobby?.setVisible(true);
  } else {
    if (st.roomId) leaveRoom({ silent: true });
    closeColorPicker();
    st.lobby?.setVisible(false);
  }
}

function setupLobby() {
  const root = $('mcl-oc-lobby-root');
  if (!root) return;
  st.lobby = new MclLobby({ game: 'onecard', root, onEnterRoom: enterRoom });
}

/* ---------- 초기화 ---------- */
function init() {
  if (!$('mcl-oc-room')) return;
  $('mcl-mode-single')?.addEventListener('click', () => setMode('single'));
  $('mcl-mode-multi')?.addEventListener('click', () => setMode('multi'));
  $('mcl-oc-leave')?.addEventListener('click', () => leaveRoom());
  $('mcl-oc-banner-leave')?.addEventListener('click', () => leaveRoom());
  $('mcl-oc-copy')?.addEventListener('click', async () => {
    const code = st.room?.code || '';
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      mclToast(`방 코드를 복사했어요: ${code}`);
    } catch {
      mclToast(`방 코드: ${code}`);
    }
  });
  $('mcl-oc-start')?.addEventListener('click', () => doAction('start'));
  $('mcl-oc-draw')?.addEventListener('click', () => doAction('draw'));
  $('mcl-oc-declare')?.addEventListener('click', () => doAction('call_onecard'));
  $('mcl-oc-rematch')?.addEventListener('click', () => doAction('next_round'));
  const picker = $('mcl-color-picker');
  picker?.addEventListener('click', e => { if (e.target === picker) closeColorPicker(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && st.roomId) pollNow(); });
  // 로그인 여부와 무관하게 로비는 멀티 탭을 처음 열 때 만든다(로그인 안내 포함).
  setMode('single');
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

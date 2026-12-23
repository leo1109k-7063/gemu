// 🃏 멀티 카지노 (블랙잭 · 포커 실시간 대전) — 로비 · 방 코드 · 빠른 매칭 · 폴링(1.3s) 테이블 UI
//  · 게임 규칙·카드 배분·칩 정산은 전부 서버(Supabase RPC gemu_mc_*)가 처리합니다.
//  · gemu_mc_state 응답의 public(공개 상태) + me.hand(내 홀카드)만 그립니다. 상대 홀카드는 뒷면.
//  · 카드 앞/뒷면은 기존 .cg-card-face / .cg-card-back 클래스를 그대로 써서 card-skins.css 스킨이 자동 적용됩니다.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { getSession, getBankToken } from './game-api.js?v=20261222pledge1';
import { unlock } from './casino-api.js?v=20261223green1';
import { avatarSVG } from './avatar.js?v=71fix2';

const GAME = /poker/i.test(location.pathname) ? 'poker' : 'blackjack';
const GAME_TITLE = GAME === 'poker' ? '카지노 포커' : '블랙잭 21';
const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANK = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
const PHASE_KR = { waiting: '대기 중', betting: '참가비 중', playing: '게임 중', dealer: '딜러 차례', preflop: '프리플롭', flop: '플롭', turn: '턴', river: '리버', result: '결과' };
const BJ_STATUS = { waiting_bet: '참가비 대기', bet: '참가비 완료', playing: '진행 중', stand: '스탠드', bust: '버스트', blackjack: '블랙잭' };

const S = { view: 'lobby', room: null, state: null, sig: '', polling: false, busy: false, timer: null, listTimer: null, maxPlayers: 4, betDraft: '', raiseDraft: '', lobbySig: '', rooms: [], maxStake: 1500 };
let root, msgEl;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));

/* ---------------- 오류 문구 ---------------- */
const ERR = {
  BANK_AUTH_REQUIRED: '계정 인증이 필요합니다. 비밀번호를 한 번 입력해 주세요.',
  CASINO_NO_CHIPS: '칩이 부족합니다.',
  CASINO_LIMIT: '칩 보유 한도에 도달했습니다.',
  MC_BAD_GAME: '지원하지 않는 게임입니다.', MC_BAD_PLAYERS: '인원은 2~4명만 고를 수 있어요.', MC_BAD_BET: '참가비 범위를 확인해 주세요.',
  MC_ALREADY_PLAYING: '이미 다른 방에서 게임 중이에요. 그 방을 마치거나 나간 뒤 다시 시도해 주세요.',
  MC_ROOM_NOT_FOUND: '방을 찾을 수 없어요. 방 코드를 확인해 주세요.', MC_ROOM_FULL: '방이 가득 찼어요.', MC_ROOM_NOT_WAITING: '이미 게임이 시작된 방이에요.',
  MC_BAD_CODE: '6자리 방 코드를 입력해 주세요.', MC_NOT_IN_ROOM: '이 방에 참여하고 있지 않아요.',
  MC_HOST_ONLY: '방장만 할 수 있어요.', MC_NEED_PLAYERS: '2명 이상 모여야 시작할 수 있어요.', MC_NOT_ALL_READY: '다른 참가자가 모두 준비하면 시작할 수 있어요.',
  MC_BAD_PHASE: '지금은 할 수 없는 동작이에요.', MC_NOT_YOUR_TURN: '아직 내 차례가 아니에요.', MC_ALREADY_BET: '이미 참가비했어요.',
  MC_CANNOT_DOUBLE: '첫 두 장일 때만 더블다운할 수 있어요.', MC_CANNOT_CHECK: '콜할 금액이 있어 체크할 수 없어요.',
  MC_BAD_ACTION: '알 수 없는 동작이에요.', MC_BAD_AMOUNT: '금액을 확인해 주세요.', MC_BAD_RAISE: '레이즈 금액을 확인해 주세요.',
};
function errText(e) {
  const m = String(e?.message || e || '');
  if (m.startsWith('GAMBLING_PLEDGE_BLOCKED')) return '도박 근절 서명 후 2시간 동안 카지노 이용이 제한됩니다. 남은 시간이 지나면 다시 이용할 수 있어요.';
  if (m.startsWith('CASINO_BANNED')) { const r = m.replace(/^CASINO_BANNED:?\s*/, '').trim(); return `카지노 배팅이 금지된 계정이에요. 사유: ${r || '부적절한 코인·XP 획득'}`; }
  if (m.startsWith('BANK_AUTH_REQUIRED')) return ERR.BANK_AUTH_REQUIRED;
  if (m.startsWith('MC_BET_LIMIT') || m.startsWith('MC_MIN_RAISE') || m.startsWith('MC_BLIND_SHORT')) return m.replace(/^[A-Z_]+:\s*/, '');
  if (m.startsWith('CASINO_NO_CHIPS')) return ERR.CASINO_NO_CHIPS;
  if (m.startsWith('CASINO_LIMIT')) return ERR.CASINO_LIMIT;
  return ERR[m] || (/PGRST202|Could not find the function/i.test(m) ? '멀티 카지노 SQL(102번)을 먼저 적용해 주세요.' : (m || '처리하지 못했습니다.'));
}

/* ---------------- RPC ---------------- */
async function rpc(name, body = {}) {
  const token = getBankToken();
  if (!token) throw new Error('BANK_AUTH_REQUIRED');
  const url = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${name}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: token, ...body }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.ok === false) throw new Error(data?.message || `HTTP ${res.status}`);
  return data;
}

/* ---------------- 공용 UI 조각 ---------------- */
function msg(text, kind = '') { if (!msgEl) return; msgEl.textContent = text || ''; msgEl.dataset.kind = kind || ''; }

function cardFace(card, { hidden = false, small = false } = {}) {
  const cls = 'mc-card' + (small ? ' mc-card-sm' : '');
  if (hidden || !card || !card.s) {
    return `<span class="${cls} mc-card-hid"><span class="cg-card-face back"><span class="cg-card-back"></span></span></span>`;
  }
  const red = card.s === 'H' || card.s === 'D';
  return `<span class="${cls}"><span class="cg-card-face ${red ? 'red' : 'black'} up">`
    + `<span class="cg-card-rank">${esc(RANK[card.r] || card.r)}</span>`
    + `<span class="cg-card-suit">${SUIT[card.s] || ''}</span>`
    + `<span class="cg-card-center">${SUIT[card.s] || ''}</span></span></span>`;
}
const emptySlot = small => `<span class="mc-card-empty${small ? ' mc-card-sm' : ''}"></span>`;
const avatarHTML = (avatar, size = 44) => {
  try { return avatarSVG(avatar || {}, size, { label: '참가자 아바타', live: false }); } catch { return ''; }
};

/* ---------------- 셸 / 모드 탭 ---------------- */
function markTabs() {
  const multi = $('mc-tab-multi'), single = $('mc-tab-single');
  if (multi) multi.setAttribute('aria-current', 'page');
  if (single) single.removeAttribute('aria-current');
}

function renderShell() {
  root.innerHTML = `<div class="mc-msg" id="mc-msg" role="status" aria-live="polite"></div><div id="mc-view"></div>`;
  msgEl = $('mc-msg');
}

function authed() { return !!(getSession()?.id && getBankToken()); }

/* ---------------- 로비 ---------------- */
function lobbyHTML() {
  const s = getSession();
  if (!s?.id) {
    return `<section class="mc-panel mc-auth">
      <h2 class="mc-list-head">🃏 ${esc(GAME_TITLE)} 멀티 대전</h2>
      <p class="mc-hint">멀티 대전은 아케이드 계정 로그인이 필요해요. 홈에서 로그인한 뒤 다시 들어와 주세요.</p>
      <a class="mc-btn mc-btn-primary" href="index.html">← 홈에서 로그인</a>
    </section>`;
  }
  if (!getBankToken()) {
    return `<section class="mc-panel mc-auth">
      <h2 class="mc-list-head">🔐 계정 인증</h2>
      <p class="mc-hint">${esc(s.nickname || '내 계정')} · 칩을 걸고 멀티 대전을 하려면 계정 비밀번호로 한 번 인증해 주세요.</p>
      <form id="mc-auth-form" style="display:grid;gap:8px">
        <input id="mc-auth-pw" type="password" maxlength="8" autocomplete="current-password" placeholder="계정 비밀번호" required>
        <button class="mc-btn mc-btn-primary" data-act="auth-submit" type="submit">인증하고 로비 열기</button>
      </form>
    </section>`;
  }
  const rooms = S.rooms || [];
  const rows = rooms.length ? rooms.map(r => `
    <div class="mc-room-row">
      <span class="mc-room-code">${esc(r.code)}</span>
      <span class="mc-badge">${r.game === 'poker' ? '♠ 포커' : '🃏 블랙잭'}</span>
      <span class="mc-room-meta">
        <span>방장 ${esc(r.host_nickname || '—')}</span>
        <span>${Number(r.player_count)} / ${Number(r.max_players)}명</span>
        <span>${Number(r.min_bet).toLocaleString('ko-KR')}~${Number(r.max_bet).toLocaleString('ko-KR')}칩</span>
      </span>
      <button class="mc-btn mc-btn-primary" data-act="join-code" data-code="${esc(r.code)}">참가</button>
    </div>`).join('') : `<div class="mc-empty">아직 열린 대기방이 없어요. 방을 만들거나 빠른 매칭을 눌러 보세요.</div>`;

  return `<section class="mc-panel">
    <div class="mc-bar">
      <div class="mc-me"><span>${esc(s.nickname || '내 계정')}</span><span>보유 칩 <b>${Number(s.chips ?? 0).toLocaleString('ko-KR')}</b></span><span>최대 참가비 <b>${Number(S.maxStake || 0).toLocaleString('ko-KR')}</b>칩</span></div>
      <a class="mc-btn mc-btn-ghost" href="index.html">← 홈</a>
    </div>
    <div class="mc-actions">
      <label class="mc-field">인원
        <select id="mc-max-players" aria-label="방 최대 인원">
          ${[2, 3, 4].map(n => `<option value="${n}" ${S.maxPlayers === n ? 'selected' : ''}>${n}명</option>`).join('')}
        </select>
      </label>
      <button class="mc-btn mc-btn-primary" data-act="create">방 만들기</button>
      <button class="mc-btn mc-btn-ok" data-act="quick">빠른 매칭</button>
      <form class="mc-join-form" id="mc-join-form">
        <input class="mc-input" id="mc-code" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="방 코드 6자리" aria-label="방 코드">
        <button class="mc-btn" type="submit">코드 참가</button>
      </form>
    </div>
    <div class="mc-list-head"><span>대기방 목록</span><button class="mc-btn mc-btn-ghost" data-act="refresh">새로고침</button></div>
    <div class="mc-rooms" id="mc-rooms">${rows}</div>
  </section>`;
}

function renderLobby() {
  S.view = 'lobby';
  stopRoomPolling();
  startLobbyPolling();
  $('mc-view').innerHTML = lobbyHTML();
  const sel = $('mc-max-players');
  if (sel) sel.addEventListener('change', () => { S.maxPlayers = Number(sel.value) || 4; });
}

async function refreshLobby() {
  if (!authed()) return;
  try {
    const res = await rpc('gemu_mc_list_rooms', { p_game: GAME });
    S.maxStake = Number(res.max_stake) || 1500;
    S.rooms = Array.isArray(res.rooms) ? res.rooms : [];
    const sig = JSON.stringify(S.rooms) + '|' + S.maxStake;
    if (S.view === 'lobby' && sig !== S.lobbySig) { S.lobbySig = sig; const roomsEl = $('mc-rooms'); if (roomsEl) { const tmp = document.createElement('div'); tmp.innerHTML = lobbyHTML(); const fresh = tmp.querySelector('#mc-rooms'); if (fresh) roomsEl.innerHTML = fresh.innerHTML; const meBar = tmp.querySelector('.mc-me'); if (meBar) { const cur = document.querySelector('.mc-me'); if (cur) cur.innerHTML = meBar.innerHTML; } } }
  } catch (e) { if (e.message === 'BANK_AUTH_REQUIRED') renderLobby(); }
}
function startLobbyPolling() { stopLobbyPolling(); if (authed()) { S.listTimer = setInterval(refreshLobby, 2500); refreshLobby(); } }
function stopLobbyPolling() { if (S.listTimer) { clearInterval(S.listTimer); S.listTimer = null; } }

/* ---------------- 방 ---------------- */
function enterRoom(st) {
  S.room = st.room.id; S.state = st; S.sig = JSON.stringify(st); S.view = 'room';
  stopLobbyPolling();
  renderRoom();
  startRoomPolling();
  msg('');
}
function backToLobby(text, kind = '') { S.room = null; S.state = null; S.sig = ''; S.betDraft = ''; S.raiseDraft = ''; renderLobby(); if (text) msg(text, kind); }

function startRoomPolling() { stopRoomPolling(); S.timer = setInterval(pollState, 1300); }
function stopRoomPolling() { if (S.timer) { clearInterval(S.timer); S.timer = null; } }

async function pollState() {
  if (!S.room || S.polling || S.busy) return;
  S.polling = true;
  try {
    const st = await rpc('gemu_mc_state', { p_room_id: S.room });
    const sig = JSON.stringify(st);
    if (sig !== S.sig) { S.state = st; S.sig = sig; if (S.view === 'room') renderRoom(); }
  } catch (e) {
    const m = String(e.message || '');
    if (m.includes('MC_ROOM_NOT_FOUND') || m.includes('MC_NOT_IN_ROOM')) backToLobby('방이 닫혔거나 나가게 되었어요.', 'err');
  } finally { S.polling = false; }
}

function applyState(st) { S.state = st; S.sig = JSON.stringify(st); renderRoom(); }

function renderRoom() {
  const st = S.state; if (!st) return;
  const room = st.room || {}, pub = st.public || {}, me = st.me || {};
  const players = Array.isArray(st.players) ? st.players.slice().sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0)) : [];
  const nickOf = id => (players.find(p => p.id === id) || {}).nickname || '참가자';
  const effMax = Math.min(Number(room.max_bet) || 0, Number(st.config?.max_stake) || Number(room.max_bet) || 0);
  const myTurn = pub.turn === me.id;
  const phase = pub.phase || (room.status === 'waiting' ? 'waiting' : '');
  const gp = pub.players || {};

  /* 헤더 */
  const head = `<div class="mc-room-head">
    <div class="mc-room-title">
      <span class="mc-room-code" id="mc-room-code">${esc(room.code || '')}</span>
      <span class="mc-badge">${room.game === 'poker' ? '♠ 포커' : '🃏 블랙잭'}</span>
      <span class="mc-badge">${esc(PHASE_KR[phase] || phase || '')}${Number(pub.round) > 0 ? ` · ${Number(pub.round)}라운드` : ''}</span>
      <span>내 칩 <b>${Number(me.chips ?? 0).toLocaleString('ko-KR')}</b></span>
      <span>참가비 <b>${Number(room.min_bet || 0).toLocaleString('ko-KR')}~${effMax.toLocaleString('ko-KR')}</b>칩</span>
    </div>
    <div class="mc-room-btns">
      <button class="mc-btn mc-btn-ghost" data-act="poll" type="button">새로고침</button>
      <button class="mc-btn mc-btn-warn" data-act="leave" type="button">나가기</button>
    </div>
  </div>`;

  /* 결과 배너 */
  let banner = '';
  if (phase === 'result') banner = buildBanner(st, players, nickOf, effMax);

  /* 테이블 */
  let center = '', seats = '';
  if (phase === 'waiting') {
    center = `<div class="mc-center"><div>${esc(GAME_TITLE)} 대기방 · 방 코드 <b>${esc(room.code || '')}</b><br><span style="font-weight:700;font-size:.78rem;color:#cfe2d6">친구에게 이 코드를 알려 주거나, 로비 대기방 목록에서 참가하세요.</span></div></div>`;
    seats = players.map(p => {
      const isMe = p.id === me.id;
      const tags = [];
      if (p.id === room.host_id) tags.push('<span class="mc-tag is-host">방장</span>');
      if (isMe) tags.push('<span class="mc-tag">나</span>');
      tags.push(p.ready ? '<span class="mc-tag is-ready">준비</span>' : '<span class="mc-tag">대기</span>');
      return `<div class="mc-seat${isMe ? ' is-me' : ''}" data-seat="${Number(p.seat)}" data-pid="${esc(p.id)}">
        <div class="mc-seat-top">
          <span class="mc-av">${avatarHTML(p.avatar, 44)}</span>
          <span class="mc-who"><b>${esc(p.nickname || '참가자')}</b><small>Lv. ${Number(p.level || 1)} · ${Number(p.chips ?? 0).toLocaleString('ko-KR')}칩</small></span>
        </div>
        <div class="mc-tags">${tags.join('')}</div>
      </div>`;
    }).join('');
  } else if (room.game === 'blackjack') {
    const dealerCards = (phase === 'result' && Array.isArray(pub.dealer)) ? pub.dealer : (pub.dealer_up ? [pub.dealer_up] : []);
    const holeHidden = phase !== 'result' && pub.dealer_up;
    center = `<div class="mc-center">
      <div class="mc-dealer-label">🤖 딜러 ${pub.dealer_total != null && phase === 'result' ? `<span class="mc-tag">${Number(pub.dealer_total)}</span>` : (pub.dealer_up ? `<span class="mc-tag">${Number(pub.dealer_up.r === 1 ? 11 : Math.min(10, pub.dealer_up.r))} + ?</span>` : '')}</div>
      <div class="mc-center-cards">${dealerCards.map(c => cardFace(c)).join('')}${holeHidden ? cardFace(null, { hidden: true }) : ''}${!dealerCards.length && !holeHidden ? '<span class="mc-hint" style="color:#cfe2d6">카드 배분 전</span>' : ''}</div>
    </div>`;
    seats = players.map(p => {
      const info = gp[p.id] || {};
      const isMe = p.id === me.id;
      const hist = (isMe && Array.isArray(me.hand)) ? me.hand : null;
      const cards = Array.isArray(info.cards) && info.cards.length ? info.cards : (hist || []);
      const stt = info.status || '';
      const turnNow = pub.turn === p.id && phase === 'playing';
      const tags = [];
      if (p.id === room.host_id) tags.push('<span class="mc-tag is-host">방장</span>');
      if (isMe) tags.push('<span class="mc-tag">나</span>');
      if (phase === 'waiting' && p.ready) tags.push('<span class="mc-tag is-ready">준비</span>');
      if (turnNow) tags.push('<span class="mc-tag is-turn">차례</span>');
      if (stt === 'bust') tags.push('<span class="mc-tag is-bust">버스트</span>');
      else if (stt === 'blackjack') tags.push('<span class="mc-tag is-bj">블랙잭</span>');
      else if (stt === 'stand') tags.push('<span class="mc-tag is-stand">스탠드</span>');
      else if (stt === 'bet') tags.push('<span class="mc-tag">참가비 완료</span>');
      else if (stt === 'waiting_bet') tags.push('<span class="mc-tag">참가비 대기</span>');
      const r = (info.result || '');
      const rText = r ? ({ win: '승리', blackjack: '블랙잭 승리', push: '무승부', lose: '패배' }[r] || r) + (info.payout ? ` · ${Number(info.payout)}칩` : '') : '';
      return `<div class="mc-seat${isMe ? ' is-me' : ''}${turnNow ? (isMe ? ' is-me-turn' : ' is-turn') : ''}${p.left ? ' is-left' : ''}" data-seat="${Number(p.seat)}" data-pid="${esc(p.id)}">
        <div class="mc-seat-top">
          <span class="mc-av">${avatarHTML(p.avatar, 44)}</span>
          <span class="mc-who"><b>${esc(p.nickname || '참가자')}</b><small>Lv. ${Number(p.level || 1)} · ${Number(p.chips ?? 0).toLocaleString('ko-KR')}칩</small></span>
        </div>
        <div class="mc-tags">${tags.join('')}</div>
        <div class="mc-seat-cards">${cards.map(c => cardFace(c)).join('')}</div>
        <div class="mc-seat-foot">${Number(info.bet || 0) > 0 ? `<span>참가비 ${Number(info.bet).toLocaleString('ko-KR')}칩</span>` : ''}${info.total != null && cards.length ? `<span class="mc-dim">합계 ${Number(info.total)}</span>` : ''}${rText ? `<span class="mc-seat-result">${esc(rText)}</span>` : ''}</div>
      </div>`;
    }).join('');
  } else { /* poker */
    const board = Array.isArray(pub.board) ? pub.board : [];
    const boardSlots = [0, 1, 2, 3, 4].map(i => (board[i] ? cardFace(board[i]) : emptySlot())).join('');
    center = `<div class="mc-center">
      <div class="mc-dealer-label">♠ 텍사스 홀덤 · 블라인드 ${Number(pub.sb || 0)} / ${Number(pub.bb || 0)}칩</div>
      <span class="mc-pot">상금 ${Number(pub.pot || 0).toLocaleString('ko-KR')}칩</span>
      <div class="mc-board-label">커뮤니티 카드 (${board.length}/5)</div>
      <div class="mc-board">${boardSlots}</div>
    </div>`;
    const reveal = pub.reveal || {};
    seats = players.map(p => {
      const info = gp[p.id] || {};
      const isMe = p.id === me.id;
      let cardsHTML = '';
      if (isMe) {
        const hand = Array.isArray(me.hand) ? me.hand : [];
        cardsHTML = hand.map(c => cardFace(c)).join('');
      } else if (Array.isArray(reveal[p.id]) && reveal[p.id].length) {
        cardsHTML = reveal[p.id].map(c => cardFace(c)).join('');
      } else if (!info.folded && (phase === 'preflop' || phase === 'flop' || phase === 'turn' || phase === 'river') && p.left !== true) {
        cardsHTML = cardFace(null, { hidden: true }) + cardFace(null, { hidden: true });
      }
      const turnNow = pub.turn === p.id && ['preflop', 'flop', 'turn', 'river'].includes(phase);
      const tags = [];
      if (p.id === room.host_id) tags.push('<span class="mc-tag is-host">방장</span>');
      if (isMe) tags.push('<span class="mc-tag">나</span>');
      if (Number(p.seat) === Number(pub.dealer_seat) && phase !== 'waiting') tags.push('<span class="mc-tag">딜러</span>');
      if (phase === 'waiting' && p.ready) tags.push('<span class="mc-tag is-ready">준비</span>');
      if (turnNow) tags.push('<span class="mc-tag is-turn">차례</span>');
      if (info.folded || p.left) tags.push('<span class="mc-tag is-fold">폴드</span>');
      if (info.all_in) tags.push('<span class="mc-tag is-allin">올인</span>');
      const res = phase === 'result' && Array.isArray(pub.results) ? pub.results.find(x => x.player_id === p.id) : null;
      const resText = res ? (res.fold_win ? `폴드 승 · ${Number(res.payout || 0)}칩` : `${res.hand_name || ''}${res.payout ? ` · ${Number(res.payout)}칩` : ''}`) : '';
      return `<div class="mc-seat${isMe ? ' is-me' : ''}${turnNow ? (isMe ? ' is-me-turn' : ' is-turn') : ''}${(info.folded || p.left) ? ' is-left' : ''}" data-seat="${Number(p.seat)}" data-pid="${esc(p.id)}">
        <div class="mc-seat-top">
          <span class="mc-av">${avatarHTML(p.avatar, 44)}</span>
          <span class="mc-who"><b>${esc(p.nickname || '참가자')}</b><small>Lv. ${Number(p.level || 1)} · ${Number(p.chips ?? 0).toLocaleString('ko-KR')}칩</small></span>
        </div>
        <div class="mc-tags">${tags.join('')}</div>
        <div class="mc-seat-cards">${cardsHTML}</div>
        <div class="mc-seat-foot">${Number(info.bet || 0) > 0 ? `<span>참가비 ${Number(info.bet).toLocaleString('ko-KR')}칩</span>` : ''}${resText ? `<span class="mc-seat-result">${esc(resText)}</span>` : ''}</div>
      </div>`;
    }).join('');
  }

  const logArr = Array.isArray(pub.log) ? pub.log.slice(-8) : [];
  const log = logArr.length ? `<div class="mc-log" aria-label="게임 로그">${logArr.map(l => `<span><span class="mc-log-t">${esc(l.t || '')}</span>${esc(l.text || '')}</span>`).join('')}</div>` : '';

  const actionbar = buildActionbar(st, players, effMax, phase, myTurn);

  $('mc-view').innerHTML = `${head}${banner}<div class="mc-table">${center}<div class="mc-seats" id="mc-seats">${seats}</div>${log}</div>${actionbar}`;
}

function buildBanner(st, players, nickOf, effMax) {
  const pub = st.public || {}, me = st.me || {};
  const isHost = !!me.is_host;
  if (st.room.game === 'blackjack') {
    const results = Array.isArray(pub.results) ? pub.results : [];
    const mine = results.find(r => r.player_id === me.id);
    const tone = !mine ? '' : (mine.result === 'lose' ? 'lose' : mine.result === 'push' ? 'push' : 'win');
    const title = !mine ? '라운드 종료' : ({ win: '승리! 🎉', blackjack: '블랙잭! 🃏', push: '무승부 🤝', lose: '패배…' }[mine.result] || '라운드 종료');
    const rows = results.map(r => {
      const t = { win: '승리', blackjack: '블랙잭(2.5배)', push: '무승부(원금)', lose: '패배' }[r.result] || r.result;
      return `<li><b>${esc(nickOf(r.player_id))}</b> — ${r.player_total} vs 딜러 ${r.dealer_total} · ${t}${Number(r.payout) > 0 ? ` · +${Number(r.payout).toLocaleString('ko-KR')}칩` : ''}</li>`;
    }).join('');
    return `<div class="mc-banner" data-tone="${tone}" id="mc-banner"><div>${esc(title)}${mine ? ` · 딜러 ${Number(pub.dealer_total)} · 내 ${Number(mine.player_total)} (참가비 ${Number(mine.bet).toLocaleString('ko-KR')}칩)` : ''}</div><ul>${rows}</ul>${nextRoundRow(isHost)}</div>`;
  }
  const results = Array.isArray(pub.results) ? pub.results : [];
  const mine = results.find(r => r.player_id === me.id);
  const winners = results.filter(r => Number(r.payout || 0) > 0);
  const foldWin = results.some(r => r.fold_win);
  const tone = !mine ? '' : (Number(mine.payout || 0) > 0 ? 'win' : 'lose');
  let title;
  if (foldWin) { const w = results.find(r => r.fold_win); title = `${nickOf(w.player_id)}님이 폴드 승으로 ${Number(w.payout || 0).toLocaleString('ko-KR')}칩 상금을 가져갔어요`; }
  else if (winners.length) title = `쇼다운! ${winners.map(w => `${nickOf(w.player_id)} · ${w.hand_name || ''} +${Number(w.payout).toLocaleString('ko-KR')}칩`).join(' / ')}`;
  else title = '핸드 종료';
  const rows = results.map(r => `<li><b>${esc(nickOf(r.player_id))}</b> — ${esc(r.hand_name || (r.fold_win ? '폴드 승' : '—'))}${Number(r.payout) > 0 ? ` · +${Number(r.payout).toLocaleString('ko-KR')}칩` : ''}</li>`).join('');
  return `<div class="mc-banner" data-tone="${tone}" id="mc-banner"><div>${esc(title)}</div>${rows ? `<ul>${rows}</ul>` : ''}${nextRoundRow(isHost)}</div>`;
}
function nextRoundRow(isHost) {
  return `<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center">${isHost ? '<button class="mc-btn mc-btn-primary" data-act="next" type="button">다음 라운드</button>' : '<span class="mc-hint">방장이 다음 라운드를 시작합니다.</span>'}</div>`;
}

function buildActionbar(st, players, effMax, phase, myTurn) {
  const room = st.room || {}, pub = st.public || {}, me = st.me || {};
  const gp = pub.players || {};
  const myInfo = gp[me.id] || {};

  if (phase === 'waiting') {
    const others = players.filter(p => p.id !== me.id);
    const allReady = others.length > 0 && others.every(p => p.ready);
    if (me.is_host) {
      return `<div class="mc-actionbar">
        <button class="mc-btn mc-btn-primary" data-act="start" type="button" ${(players.length < 2 || !allReady) ? 'disabled' : ''}>게임 시작</button>
        <p class="mc-hint">${players.length < 2 ? '친구가 들어오기를 기다리는 중… (2명 이상)' : (allReady ? '모두 준비됐어요. 시작해 보세요!' : '다른 참가자가 모두 준비하면 시작할 수 있어요.')}</p>
      </div>`;
    }
    return `<div class="mc-actionbar">
      <button class="mc-btn ${me.ready ? 'mc-btn-ok' : 'mc-btn-primary'}" data-act="ready" type="button">${me.ready ? '준비 취소' : '준비 완료'}</button>
      <p class="mc-hint">${me.ready ? '준비 완료! 방장이 시작하기를 기다리는 중…' : '준비를 누르면 방장이 게임을 시작할 수 있어요.'}</p>
    </div>`;
  }

  if (st.room.game === 'blackjack') {
    if (phase === 'betting') {
      if (Number(myInfo.bet || 0) > 0) {
        return `<div class="mc-actionbar"><p class="mc-hint">참가비 ${Number(myInfo.bet).toLocaleString('ko-KR')}칩 완료 · 다른 참가자의 참가비을 기다리는 중…</p></div>`;
      }
      const minB = Number(room.min_bet) || 1;
      const cap = Math.min(effMax, Number(me.chips) || 0);
      const cand = [...new Set([minB, 50, 100, 200, 500, 1000, cap].filter(v => v >= minB && v <= cap))].sort((a, b) => a - b);
      return `<div class="mc-actionbar">
        <input class="mc-input mc-bet-input" id="mc-bet-input" type="number" inputmode="numeric" min="${minB}" max="${cap}" step="1" value="${esc(S.betDraft)}" placeholder="참가비 금액" aria-label="참가비 금액">
        <div class="mc-quick">${cand.map(v => `<button type="button" data-act="bet-quick" data-amount="${v}">${Number(v).toLocaleString('ko-KR')}</button>`).join('')}</div>
        <button class="mc-btn mc-btn-primary" data-act="bet" type="button">참가비</button>
        <p class="mc-hint">${minB.toLocaleString('ko-KR')}~${cap.toLocaleString('ko-KR')}칩 (보유 ${Number(me.chips || 0).toLocaleString('ko-KR')}칩)</p>
      </div>`;
    }
    if (phase === 'playing') {
      if (!myTurn) return `<div class="mc-actionbar"><p class="mc-hint">${esc((players.find(p => p.id === pub.turn) || {}).nickname || '다른 참가자')}님 차례를 기다리는 중…</p></div>`;
      const hand = Array.isArray(me.hand) ? me.hand : [];
      const bet = Number(myInfo.bet || 0);
      const canDouble = hand.length === 2 && Number(me.chips) >= bet && bet * 2 <= effMax;
      return `<div class="mc-actionbar">
        <button class="mc-btn mc-btn-primary" data-act="hit" type="button">히트</button>
        <button class="mc-btn" data-act="stand" type="button">스탠드</button>
        <button class="mc-btn" data-act="double" type="button" ${canDouble ? '' : 'disabled'}>더블다운</button>
        <p class="mc-hint">내 차례 · 합계 ${Number(myInfo.total || 0)} · 참가비 ${bet.toLocaleString('ko-KR')}칩</p>
      </div>`;
    }
    if (phase === 'result') return `<div class="mc-actionbar"><p class="mc-hint">${me.is_host ? '「다음 라운드」를 눌러 계속하세요.' : '방장이 다음 라운드를 시작하기를 기다리는 중…'}</p></div>`;
    return '';
  }

  /* 포커 */
  if (['preflop', 'flop', 'turn', 'river'].includes(phase)) {
    if (!myTurn) return `<div class="mc-actionbar"><p class="mc-hint">${esc((players.find(p => p.id === pub.turn) || {}).nickname || '다른 참가자')}님 차례를 기다리는 중…</p></div>`;
    const cur = Number(pub.current_bet || 0);
    const mine = Number(myInfo.bet || 0);
    const toCall = Math.max(0, cur - mine);
    const minRaise = Number(pub.min_raise || pub.bb || 1);
    const minTarget = cur + minRaise;
    const maxTarget = Math.min(effMax, mine + (Number(me.chips) || 0));
    return `<div class="mc-actionbar">
      <button class="mc-btn" data-act="check" type="button" ${toCall > 0 ? 'disabled' : ''}>체크</button>
      <button class="mc-btn mc-btn-primary" data-act="call" type="button" ${toCall > 0 ? '' : 'disabled'}>${toCall > 0 ? `콜 +${toCall.toLocaleString('ko-KR')}` : '콜'}</button>
      <button class="mc-btn mc-btn-warn" data-act="fold" type="button">폴드</button>
      <input class="mc-input" id="mc-raise-input" type="number" inputmode="numeric" min="${minTarget}" max="${maxTarget}" step="1" value="${esc(S.raiseDraft)}" placeholder="레이즈 목표 ${minTarget}" aria-label="레이즈 목표 금액">
      <button class="mc-btn" data-act="raise" type="button" ${minTarget > maxTarget ? 'disabled' : ''}>레이즈</button>
      <p class="mc-hint">내 차례 · ${toCall > 0 ? `콜 ${toCall.toLocaleString('ko-KR')}칩` : '체크 가능'} · 레이즈 ${minTarget.toLocaleString('ko-KR')}~${maxTarget.toLocaleString('ko-KR')}칩</p>
    </div>`;
  }
  if (phase === 'result') return `<div class="mc-actionbar"><p class="mc-hint">${me.is_host ? '「다음 라운드」를 눌러 계속하세요.' : '방장이 다음 라운드를 시작하기기를 기다리는 중…'}</p></div>`;
  return '';
}

/* ---------------- 동작 ---------------- */
async function doAct(act, btn) {
  if (S.busy) return;
  if (act === 'bet-quick') { S.betDraft = String(btn.dataset.amount || ''); const inp = $('mc-bet-input'); if (inp) inp.value = S.betDraft; return; }
  if (act === 'auth-submit') act = 'auth';
  S.busy = true;
  try {
    if (act === 'auth') {
      const pw = $('mc-auth-pw')?.value || '';
      await unlock(pw);
      msg('인증되었습니다.', 'ok');
      S.lobbySig = '';
      renderLobby();
    } else if (act === 'create') {
      const res = await rpc('gemu_mc_create_room', { p_game: GAME, p_max_players: Number(S.maxPlayers) || 4 });
      enterRoom(res);
    } else if (act === 'quick') {
      const res = await rpc('gemu_mc_quick_match', { p_game: GAME });
      enterRoom(res);
    } else if (act === 'join' || act === 'join-code') {
      const code = act === 'join-code' ? String(btn.dataset.code || '').toUpperCase() : (($('mc-code')?.value || '').trim().toUpperCase());
      if (code.length !== 6) { msg('6자리 방 코드를 입력해 주세요.', 'err'); return; }
      const res = await rpc('gemu_mc_join_room', { p_code: code });
      enterRoom(res);
    } else if (act === 'refresh') {
      S.lobbySig = ''; await refreshLobby();
    } else if (act === 'leave') {
      try { await rpc('gemu_mc_leave_room', { p_room_id: S.room }); } catch (e) { if (!String(e.message || '').includes('MC_NOT_IN_ROOM')) throw e; }
      backToLobby('방에서 나왔어요.', 'ok');
    } else if (act === 'poll') {
      await pollState();
    } else if (['start', 'ready', 'next', 'hit', 'stand', 'double', 'check', 'call', 'fold'].includes(act)) {
      const actionName = act === 'next' ? 'next_round' : act;
      const res = await rpc('gemu_mc_action', { p_room_id: S.room, p_action: actionName, p_payload: {} });
      if (res.room_closed) { backToLobby('방이 정리되었어요.', 'ok'); return; }
      applyState(res);
    } else if (act === 'bet') {
      const v = Number($('mc-bet-input')?.value);
      if (!Number.isInteger(v)) { msg('참가비 금액은 정수로 입력해 주세요.', 'err'); return; }
      const res = await rpc('gemu_mc_action', { p_room_id: S.room, p_action: 'bet', p_payload: { amount: v } });
      S.betDraft = ''; applyState(res);
    } else if (act === 'raise') {
      const v = Number($('mc-raise-input')?.value);
      if (!Number.isInteger(v)) { msg('레이즈 금액을 정수로 입력해 주세요.', 'err'); return; }
      const res = await rpc('gemu_mc_action', { p_room_id: S.room, p_action: 'raise', p_payload: { amount: v } });
      S.raiseDraft = ''; applyState(res);
    }
  } catch (e) {
    msg(errText(e), 'err');
    if (String(e.message || '') === 'BANK_AUTH_REQUIRED') renderLobby();
  } finally { S.busy = false; }
}

function init() {
  document.querySelectorAll('.cg-intro, .cg-layout, #new-game, #rebet').forEach(el => { if (el) el.style.display = 'none'; });
  markTabs();
  const head = document.querySelector('.cg-head');
  if (!head) return;
  root = document.createElement('div');
  root.id = 'mc-app'; root.className = 'mc-app';
  head.after(root);
  renderShell();
  root.addEventListener('click', e => {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    doAct(btn.dataset.act, btn);
  });
  root.addEventListener('input', e => {
    if (e.target.id === 'mc-bet-input') S.betDraft = e.target.value;
    if (e.target.id === 'mc-raise-input') S.raiseDraft = e.target.value;
  });
  root.addEventListener('submit', e => {
    if (e.target.id === 'mc-join-form') { e.preventDefault(); doAct('join'); }
    else if (e.target.id === 'mc-auth-form') { e.preventDefault(); doAct('auth'); }
  });
  renderLobby();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

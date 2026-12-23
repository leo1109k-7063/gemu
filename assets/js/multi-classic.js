// 원카드 · 퐁 멀티플레이 공용 모듈 (103 SQL · game_multi_classic_rooms)
//  - 은행 세션 토큰(getBankToken)으로 RPC 호출
//  - Supabase Realtime Broadcast: 방 새로고침(gemu-mcl-{room_id}) / 퐁 게임(gemu-pong-{room_id})
//  - 공용 로비 UI(방 만들기 · 방 코드 참가 · 빠른 매칭 · 대기방 목록)
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { getSession, getBankToken } from './game-api.js';
import { avatarSVG } from './avatar.js?v=71fix2';

const RPC_BASE = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/`;

/* ---------- 오류 코드 → 안내 문구 ---------- */
const ERR_TEXT = {
  BANK_AUTH_REQUIRED: '멀티플레이는 게임 계정 로그인이 필요해요. 홈에서 로그인한 뒤 다시 열어 주세요.',
  MCL_BAD_GAME: '게임 종류가 올바르지 않아요.',
  MCL_BAD_MAX: '최대 인원은 2~6명이에요.',
  MCL_BAD_CODE: '방 코드는 영문·숫자 6자리예요.',
  MCL_ROOM_NOT_FOUND: '방을 찾을 수 없어요. 코드를 확인해 주세요.',
  MCL_ROOM_CLOSED: '이미 시작했거나 닫힌 방이에요.',
  MCL_ROOM_FULL: '방이 가득 찼어요.',
  MCL_NOT_IN_ROOM: '이 방에 참가하지 않았어요.',
  MCL_HOST_ONLY: '방장만 할 수 있어요.',
  MCL_NOT_FINISHED: '아직 판이 끝나지 않았어요.',
  MCL_ALREADY_PLAYING: '이미 진행 중인 판이에요.',
  MCL_USE_NEXT_ROUND: '끝난 판에서 재경기를 시작해 주세요.',
  MCL_NEED_PLAYERS: '2명 이상 모여야 시작할 수 있어요.',
  MCL_NOT_PLAYING: '지금은 진행 중인 판이 없어요.',
  MCL_NOT_YOUR_TURN: '내 차례가 아니에요.',
  MCL_NO_SUCH_CARD: '손에 없는 카드예요.',
  MCL_NOT_PLAYABLE: '지금 낼 수 없는 카드예요.',
  MCL_MUST_DEFEND: '공격을 막으려면 공격 카드(2·A·★)를 내야 해요.',
  MCL_NEED_COLOR: '바꿀 색을 먼저 골라 주세요.',
  MCL_NOT_ONE_CARD: '손에 한 장 남았을 때만 원카드를 외칠 수 있어요.',
  MCL_BAD_WINNER: '승자 정보가 올바르지 않아요.',
  MCL_BAD_SCORE: '점수 정보가 올바르지 않아요.',
  MCL_WRONG_GAME: '게임 종류가 맞지 않아요.',
  MCL_BAD_ACTION: '잘못된 요청이에요.',
  MCL_DECK_EMPTY: '뽑을 카드가 없어요.'
};
export function mclErrorText(e) {
  const code = (e && (e.code || e.message)) || '';
  return ERR_TEXT[code] || code || '요청에 실패했어요.';
}

/* ---------- 공통 유틸 ---------- */
export function mclEsc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function mclAvatar(avatar, size = 38, name = '캐릭터') {
  try { return avatarSVG(avatar || {}, size, { label: name || '캐릭터' }); }
  catch { return ''; }
}
export function isLoggedIn() {
  return Boolean(getBankToken() && getSession()?.nickname);
}
export function myNickname() {
  return getSession()?.nickname || '';
}

/* ---------- 토스트 ---------- */
let toastTimer = null;
export function mclToast(message, kind = 'ok') {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('mcl-toast-global');
  if (!el) {
    el = document.createElement('div');
    el.id = 'mcl-toast-global';
    el.className = 'mcl-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
  }
  el.dataset.kind = kind;
  el.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el?.remove(); }, 3600);
}

/* ---------- RPC ---------- */
export async function mclRpc(name, body = {}) {
  let response;
  try {
    response = await fetch(RPC_BASE + name, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error('서버에 연결하지 못했어요.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const code = data?.message || data?.details || data?.hint || `HTTP ${response.status}`;
    const err = new Error(code);
    err.code = code;
    throw err;
  }
  if (data?.ok === false) {
    const code = data.message || data.code || '요청에 실패했어요.';
    const err = new Error(code);
    err.code = code;
    throw err;
  }
  return data;
}

export const mclApi = {
  listRooms: game => mclRpc('gemu_mcl_list_rooms', { p_token: getBankToken(), p_game: game }),
  createRoom: (game, maxPlayers) => mclRpc('gemu_mcl_create_room', {
    p_token: getBankToken(), p_game: game, ...(maxPlayers ? { p_max_players: maxPlayers } : {})
  }),
  joinRoom: code => mclRpc('gemu_mcl_join_room', { p_token: getBankToken(), p_code: code }),
  quickMatch: game => mclRpc('gemu_mcl_quick_match', { p_token: getBankToken(), p_game: game }),
  leaveRoom: roomId => mclRpc('gemu_mcl_leave_room', { p_token: getBankToken(), p_room_id: roomId }),
  state: roomId => mclRpc('gemu_mcl_state', { p_token: getBankToken(), p_room_id: roomId }),
  onecardAction: (roomId, action, payload = {}) => mclRpc('gemu_mcl_onecard_action', {
    p_token: getBankToken(), p_room_id: roomId, p_action: action, p_payload: payload
  }),
  pongFinish: (roomId, hostScore, guestScore, winnerId) => mclRpc('gemu_mcl_pong_finish', {
    p_token: getBankToken(), p_room_id: roomId, p_host_score: hostScore, p_guest_score: guestScore, p_winner_id: winnerId
  }),
  pongRematch: roomId => mclRpc('gemu_mcl_pong_rematch', { p_token: getBankToken(), p_room_id: roomId })
};

/* ---------- Realtime Broadcast 래퍼 ----------
   테스트에서는 window.__MCL_TEST_REALTIME__(roomId, events, prefix) 로 대체할 수 있습니다. */
let sbPromise = null;
async function getSb() {
  if (!sbPromise) {
    sbPromise = import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm')
      .then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_ANON_KEY))
      .catch(err => { sbPromise = null; throw err; });
  }
  return sbPromise;
}
export async function openRoomChannel(roomId, prefix, events = {}) {
  const hook = (typeof window !== 'undefined' && window.__MCL_TEST_REALTIME__) || null;
  if (hook) {
    const ch = hook(roomId, events, prefix);
    return {
      send(event, payload = {}) { try { ch?.send?.(event, payload); } catch {} },
      close() { try { ch?.close?.(); } catch {} }
    };
  }
  let sb;
  try { sb = await getSb(); } catch { return { send() {}, close() {} }; }
  const ch = sb.channel(prefix + roomId);
  for (const [ev, fn] of Object.entries(events || {})) {
    ch.on('broadcast', { event: ev }, msg => {
      try { fn((msg && msg.payload) || {}); } catch (err) { console.error('[multi-classic] realtime handler', err); }
    });
  }
  ch.subscribe();
  return {
    send(event, payload = {}) {
      try { return ch.send({ type: 'broadcast', event, payload }).catch(() => {}); }
      catch { return Promise.resolve(); }
    },
    close() { try { sb.removeChannel(ch); } catch {} }
  };
}

/* ---------- 모드 전환 (싱글 | 멀티) ---------- */
export function setModeSwitchButtons(buttons, mode) {
  buttons.forEach(btn => {
    if (!btn) return;
    const active = btn.dataset.mode === mode;
    btn.setAttribute('aria-pressed', String(active));
    btn.classList.toggle('is-active', active);
  });
}

/* ---------- 공용 로비 ---------- */
export class MclLobby {
  constructor({ game, root, onEnterRoom }) {
    this.game = game;
    this.root = root;
    this.onEnterRoom = onEnterRoom;
    this.rooms = [];
    this.busy = false;
    this.visible = true;
    this.timer = null;
    this.listSeq = 0;
    this.statusText = '';
    this.onRootClick = this.onRootClick.bind(this);
    this.onRootSubmit = this.onRootSubmit.bind(this);
    this.onRootChange = this.onRootChange.bind(this);
    this.selectedMax = 4;
    root.addEventListener('click', this.onRootClick);
    root.addEventListener('submit', this.onRootSubmit);
    root.addEventListener('change', this.onRootChange);
    this.render();
    this.refreshList(true);
    this.timer = setInterval(() => {
      if (this.visible && !this.busy && !document.hidden) this.refreshList(true);
    }, 4000);
  }

  destroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.root.removeEventListener('click', this.onRootClick);
    this.root.removeEventListener('submit', this.onRootSubmit);
    this.root.removeEventListener('change', this.onRootChange);
  }

  setVisible(v) {
    this.visible = Boolean(v);
    if (this.visible) { this.render(); this.refreshList(true); }
  }

  setStatus(text) {
    this.statusText = text || '';
    const el = document.getElementById('mcl-lobby-status');
    if (el) el.textContent = this.statusText;
  }

  render() {
    if (!this.root) return;
    if (!isLoggedIn()) {
      this.root.innerHTML = `
        <div class="mcl-panel">
          <div class="mcl-lobby-head">
            <div><p class="mcl-eyebrow">실시간 멀티</p><h2>${this.game === 'onecard' ? '원카드' : '퐁'} 멀티 로비</h2></div>
          </div>
          <p class="mcl-login-note">멀티플레이는 게임 계정 로그인이 필요해요.</p>
          <p class="mcl-hint">홈 화면에서 로그인한 뒤 다시 들어와 주세요.</p>
          <a class="mcl-btn mcl-btn-primary" href="index.html">← 홈에서 로그인</a>
        </div>`;
      return;
    }
    const isCard = this.game === 'onecard';
    this.root.innerHTML = `
      <div class="mcl-panel">
        <div class="mcl-lobby-head">
          <div>
            <p class="mcl-eyebrow">실시간 멀티 · 방 코드로 친구와 대전</p>
            <h2>${isCard ? '🃏 원카드 멀티 로비' : '🏓 퐁 멀티 로비'}</h2>
          </div>
          <span class="mcl-me">${mclEsc(myNickname())} 님</span>
        </div>
        <div class="mcl-lobby-grid">
          <div class="mcl-lobby-actions">
            <div class="mcl-action-block">
              <h3>방 만들기</h3>
              ${isCard
                ? `<label class="mcl-field"><span>최대 인원</span>
                     <select id="mcl-max-players" class="mcl-select" aria-label="최대 인원">
                       <option value="2"${this.selectedMax === 2 ? ' selected' : ''}>2명</option>
                       <option value="3"${this.selectedMax === 3 ? ' selected' : ''}>3명</option>
                       <option value="4"${this.selectedMax === 4 ? ' selected' : ''}>4명</option>
                       <option value="5"${this.selectedMax === 5 ? ' selected' : ''}>5명</option>
                       <option value="6"${this.selectedMax === 6 ? ' selected' : ''}>6명</option>
                     </select></label>`
                : `<p class="mcl-hint">퐁은 1:1 (2명) 고정이에요. 먼저 7점을 얻으면 승리!</p>`}
              <button type="button" class="mcl-btn mcl-btn-primary" data-act="create">방 만들기</button>
            </div>
            <div class="mcl-action-block">
              <h3>방 코드로 참가</h3>
              <form class="mcl-join-form" id="mcl-join-form" autocomplete="off">
                <input class="mcl-input mcl-code-input" id="mcl-code-input" name="code" maxlength="6"
                       placeholder="6자리 코드" aria-label="방 코드" autocapitalize="characters" spellcheck="false">
                <button type="submit" class="mcl-btn mcl-btn-primary" data-act="join">참가</button>
              </form>
            </div>
            <div class="mcl-action-block mcl-action-quick">
              <h3>빠른 매칭</h3>
              <p class="mcl-hint">대기 중인 방에 바로 들어가요. 없으면 새 방을 만들어 드려요.</p>
              <button type="button" class="mcl-btn" data-act="quick">빠른 매칭</button>
            </div>
          </div>
          <div class="mcl-room-list-block">
            <div class="mcl-list-head">
              <h3>대기방 목록</h3>
              <button type="button" class="mcl-btn mcl-btn-sm mcl-btn-ghost" data-act="refresh">새로고침</button>
            </div>
            <div id="mcl-room-list" class="mcl-room-list"><p class="mcl-empty">불러오는 중…</p></div>
          </div>
        </div>
        <p class="mcl-status" id="mcl-lobby-status" role="status" aria-live="polite">${mclEsc(this.statusText)}</p>
      </div>`;
    this.renderRooms();
  }

  renderRooms() {
    const box = document.getElementById('mcl-room-list');
    if (!box) return;
    if (!this.rooms.length) {
      box.innerHTML = '<p class="mcl-empty">대기 중인 방이 없어요. 첫 방을 만들어 보세요!</p>';
      return;
    }
    box.innerHTML = this.rooms.map(r => `
      <div class="mcl-room-item">
        <div class="mcl-room-info">
          <b class="mcl-room-code">${mclEsc(r.code)}</b>
          <span class="mcl-room-meta">${mclEsc(r.host_nickname)} · ${r.players_count}/${r.max_players}명</span>
        </div>
        <button type="button" class="mcl-btn mcl-btn-sm mcl-btn-primary" data-act="join-code" data-code="${mclEsc(r.code)}">참가</button>
      </div>`).join('');
  }

  async refreshList(silent = false) {
    if (!isLoggedIn()) return;
    const seq = ++this.listSeq;
    try {
      const res = await mclApi.listRooms(this.game);
      if (seq !== this.listSeq) return;
      this.rooms = Array.isArray(res?.rooms) ? res.rooms : [];
      this.renderRooms();
    } catch (e) {
      if (!silent) this.setStatus(mclErrorText(e));
    }
  }

  async run(action, fn) {
    if (this.busy) return;
    this.busy = true;
    this.setStatus(action);
    const root = this.root;
    root.classList.add('is-busy');
    try {
      const room = await fn();
      this.busy = false;
      root.classList.remove('is-busy');
      this.setStatus('');
      if (room && room.id) this.onEnterRoom(room);
    } catch (e) {
      this.busy = false;
      root.classList.remove('is-busy');
      const msg = mclErrorText(e);
      this.setStatus(msg);
      mclToast(msg, 'err');
      if (e && (e.code || e.message) === 'MCL_ROOM_NOT_FOUND') this.refreshList(true);
    }
  }

  async joinByCode(codeRaw) {
    const code = String(codeRaw || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      mclToast('방 코드는 영문·숫자 6자리예요.', 'err');
      document.getElementById('mcl-code-input')?.focus();
      return;
    }
    await this.run('방에 참가하는 중…', () => mclApi.joinRoom(code));
  }

  onRootChange(e) {
    if (e.target?.id === 'mcl-max-players') {
      const v = parseInt(e.target.value, 10);
      if (v >= 2 && v <= 6) this.selectedMax = v;
    }
  }

  onRootSubmit(e) {
    if (e.target?.id === 'mcl-join-form') {
      e.preventDefault();
      this.joinByCode(e.target.querySelector('input')?.value);
    }
  }

  onRootClick(e) {
    const btn = e.target?.closest?.('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'create') {
      const max = this.game === 'onecard' ? (parseInt(document.getElementById('mcl-max-players')?.value, 10) || 4) : 2;
      this.run('방을 만드는 중…', () => mclApi.createRoom(this.game, max));
    } else if (act === 'join') {
      e.preventDefault();
      this.joinByCode(document.getElementById('mcl-code-input')?.value);
    } else if (act === 'join-code') {
      this.joinByCode(btn.dataset.code);
    } else if (act === 'quick') {
      this.run('빠른 매칭 중…', () => mclApi.quickMatch(this.game));
    } else if (act === 'refresh') {
      this.refreshList(false);
    }
  }
}

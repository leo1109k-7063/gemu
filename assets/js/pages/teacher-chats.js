// 교사 전용 채팅 관전실 (98 · 100번 SQL)
//  · gemu_teacher_chat_rooms              : game_letters의 모든 1:1 채팅방 목록(닉네임·메시지 본문 검색)
//  · gemu_teacher_chat_messages           : 두 사용자 사이 대화 전체(오래된 순) — 순수 읽기 전용, read_at 미변경
//  · gemu_teacher_global_chat_messages    : 🌐 전체 채팅방(모든 유저 참여) 실시간 읽기 전용 관전
//  · 발신자 프로필: 랭킹과 같은 avatarSVG 아바타(장착 아이템·배경·오라 포함) + 닉네임·Lv.
//  · kind === 'emoticon' 메시지는 chat-emoticons.js 의 renderEmoticonBubble(meta) 로 렌더
//  · kind === 'transfer'(전체 채팅방 선착순 1명 송금 봉투 · 101번 SQL): 발신자·금액·메모·대기 중/수령자·0.01초 수령 시각을 읽기 전용 카드로 표시
//  · 학생 채팅(notifications.js)과 같은 말풍선 UI로 관전. 입력창·전송·송금 버튼은 없다.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { avatarSVG } from '../avatar.js?v=71fix2';
import { renderEmoticonBubble } from '../chat-emoticons.js?v=20261223gchat1';

const base = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/`;
const $ = id => document.getElementById(id);

const TEACHER_CODE_KEY = 'gemu_teacher_code';
const POLL_MS = 4500;

const state = {
  code: '',
  rooms: [],
  total: 0,
  hasMore: false,
  query: '',
  room: null,
  messages: [],
  msgTotal: 0,
  msgSig: '',
  globalActive: false,
  globalMessages: [],
  globalTotal: 0,
  globalSig: '',
  globalBusy: false,
  auto: true,
  flat: false,
  roomsBusy: false,
  msgBusy: false,
  timer: null,
  searchTimer: null,
  bound: false
};

async function rpc(name, body = {}) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || SUPABASE_URL.includes('YOUR_')) {
    throw new Error('assets/js/config.js의 Supabase 설정을 확인해 주세요.');
  }
  let response;
  try {
    response = await fetch(base + name, {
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
    throw new Error(data?.message || data?.details || data?.hint || '요청에 실패했어요.');
  }
  if (data?.ok === false) {
    throw new Error(data.message || '요청에 실패했어요.');
  }
  return data;
}

const getRooms = (code, query = '', limit = 200) =>
  rpc('gemu_teacher_chat_rooms', { p_code: code, p_query: query || '', p_limit: limit });
const getMessages = (code, aId, bId, limit = 300) =>
  rpc('gemu_teacher_chat_messages', { p_code: code, p_a_id: aId, p_b_id: bId, p_limit: limit });
const getGlobalMessages = (code, limit = 200) =>
  rpc('gemu_teacher_global_chat_messages', { p_code: code, p_limit: limit });

/* ---------- 랭킹과 같은 프로필 아바타 ---------- */
function profileTitle(profile, fallbackName = '') {
  if (!profile) return fallbackName || '';
  const parts = [profile.nickname || fallbackName || ''];
  if (profile.level != null) parts.push(`Lv. ${profile.level}`);
  if (profile.account_number) parts.push(`계정 #${String(profile.account_number).padStart(3, '0')}`);
  if (profile.is_developer) parts.push('Developer');
  if (profile.is_teacher) parts.push('Teacher');
  if (profile.is_tester) parts.push('Tester');
  return parts.filter(Boolean).join(' · ');
}

function hasAvatarData(profile) {
  return !!(profile && profile.avatar && typeof profile.avatar === 'object');
}

function buildTeacherAvatar(profile, nickname) {
  const el = document.createElement('div');
  el.className = 'msg-avatar';
  if (hasAvatarData(profile)) {
    el.classList.add('has-avatar');
    el.innerHTML = avatarSVG(profile.avatar, 40, { label: '계정 아바타', live: false });
    el.title = profileTitle(profile, nickname);
  } else {
    el.textContent = String(nickname || profile?.nickname || '?').slice(0, 1);
  }
  return el;
}

/* ---------- 표시 도우미 ---------- */
function fmtNum(n) {
  return Number(n || 0).toLocaleString('ko-KR');
}

function fmtSilver(silver) {
  const n = Math.max(0, Math.trunc(Number(silver || 0)));
  const c = Math.floor(n / 1000);
  const s = n % 1000;
  if (c && s) return `${fmtNum(c)}코인 ${fmtNum(s)}실버`;
  if (c) return `${fmtNum(c)}코인`;
  return `${fmtNum(s)}실버`;
}

function kstParts(value, opts) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    ...opts
  }).formatToParts(d);
  const get = type => parts.find(p => p.type === type)?.value || '';
  return { get, d };
}

// 한국 시각(Asia/Seoul) YYYY-MM-DD HH:MM:SS.SS (0.01초 단위 — 기존 교사 기록 기준)
function fmtTime(value) {
  const p = kstParts(value, {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  });
  if (!p) return '—';
  const centis = String(p.d.getUTCMilliseconds()).padStart(3, '0').slice(0, 2);
  return `${p.get('year')}-${p.get('month')}-${p.get('day')} ${p.get('hour')}:${p.get('minute')}:${p.get('second')}.${centis}`;
}

// 말풍선 옆 시각 — HH:MM:SS.SS (날짜는 위 날짜 구분선에 표시)
function fmtClockCentis(value) {
  const p = kstParts(value, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  if (!p) return '';
  const centis = String(p.d.getUTCMilliseconds()).padStart(3, '0').slice(0, 2);
  return `${p.get('hour')}:${p.get('minute')}:${p.get('second')}.${centis}`;
}

// 채팅방 카드 시각 — MM.DD HH:MM:SS.SS
function fmtListTime(value) {
  const p = kstParts(value, {
    month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  });
  if (!p) return '';
  const centis = String(p.d.getUTCMilliseconds()).padStart(3, '0').slice(0, 2);
  return `${p.get('month')}.${p.get('day')} ${p.get('hour')}:${p.get('minute')}:${p.get('second')}.${centis}`;
}

function kstDayKey(value) {
  const p = kstParts(value, { year: 'numeric', month: '2-digit', day: '2-digit' });
  return p ? `${p.get('year')}-${p.get('month')}-${p.get('day')}` : '';
}

function kstDayLabel(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short'
  }).formatToParts(d);
  const get = type => (parts.find(p => p.type === type)?.value || '').replace(/[월일]/g, '');
  return `${get('year')}년 ${get('month')}월 ${get('day')}일 (${get('weekday')})`;
}

function setGateStatus(text, ok = false) {
  const el = $('tchatGateStatus');
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('ok', !!ok && !!text);
}

/* ---------- 인증 (교사 센터와 같은 세션 키: gemu_teacher_code) ---------- */
function readStoredCode() {
  try { return sessionStorage.getItem(TEACHER_CODE_KEY) || ''; } catch { return ''; }
}
function storeCode(code) {
  try { sessionStorage.setItem(TEACHER_CODE_KEY, code); } catch { /* 저장 못 하면 현재 세션에서만 사용 */ }
}
function clearStoredCode() {
  try { sessionStorage.removeItem(TEACHER_CODE_KEY); } catch { /* 무시 */ }
}

function showGate(message = '') {
  clearTimer();
  state.code = '';
  $('tchatApp').hidden = true;
  $('tchatGate').hidden = false;
  setGateStatus(message);
}

function showApp() {
  $('tchatGate').hidden = true;
  $('tchatApp').hidden = false;
}

/* ---------- 채팅방 목록 ---------- */
function pairPreview(room) {
  const meta = room.last_meta || {};
  if (room.last_kind === 'transfer') {
    const sil = meta.amount_silver != null
      ? Number(meta.amount_silver)
      : Math.round(Number(meta.amount || 0) * 1000);
    return `💸 ${fmtSilver(sil)} 송금${meta.memo ? ' · ' + meta.memo : ''}`;
  }
  if (room.last_kind === 'system') return `⚙️ ${room.last_body || ''}`;
  return room.last_body || '';
}

function roomKey(room) {
  return `${room.a_id}|${room.b_id}`;
}

function activeKey() {
  return state.room ? `${state.room.a_id}|${state.room.b_id}` : '';
}

function renderRooms() {
  const list = $('tchatRooms');
  if (!list) return;
  list.replaceChildren();
  $('tchatGlobalCard')?.classList.toggle('active', !!state.globalActive);
  const gCount = $('tchatGlobalCount');
  if (gCount) {
    if (state.globalTotal > 0) {
      gCount.textContent = state.globalTotal > 999 ? '999+' : String(state.globalTotal);
      gCount.hidden = false;
    } else {
      gCount.hidden = true;
    }
  }
  const summary = $('tchatSummary');
  const transferSum = state.rooms.reduce((acc, r) => acc + Number(r.transfer_count || 0), 0);
  if (summary) {
    summary.textContent = state.total
      ? `채팅방 ${fmtNum(state.total)}개 · 송금 ${fmtNum(transferSum)}건` +
        (state.hasMore ? ` (최신 ${fmtNum(state.rooms.length)}개 표시)` : '')
      : '채팅방 0개';
  }
  if (!state.rooms.length) {
    const empty = document.createElement('div');
    empty.className = 'tchat-rooms-empty';
    empty.textContent = state.query
      ? `“${state.query}”에 맞는 채팅방이 없어요.\n닉네임이나 메시지 내용을 다시 확인해 주세요.`
      : '아직 생성된 1:1 채팅방이 없어요.';
    empty.style.whiteSpace = 'pre-wrap';
    list.append(empty);
    return;
  }
  const act = activeKey();
  for (const room of state.rooms) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tchat-room-card' + (!state.globalActive && roomKey(room) === act ? ' active' : '');
    btn.dataset.aId = room.a_id;
    btn.dataset.bId = room.b_id;
    btn.setAttribute('role', 'listitem');

    const top = document.createElement('div');
    top.className = 'tchat-card-top';
    const pair = document.createElement('span');
    pair.className = 'tchat-card-pair';
    const pa = document.createElement('span');
    pa.className = 'pair-a';
    pa.textContent = room.a_nickname || '';
    const arrow = document.createElement('span');
    arrow.className = 'pair-arrow';
    arrow.textContent = '↔';
    const pb = document.createElement('span');
    pb.className = 'pair-b';
    pb.textContent = room.b_nickname || '';
    pair.append(pa, arrow, pb);
    top.append(pair);
    if (Number(room.unread_count || 0) > 0) {
      const unread = document.createElement('span');
      unread.className = 'tchat-unread';
      unread.textContent = `안읽음 ${Number(room.unread_count) > 99 ? '99+' : fmtNum(room.unread_count)}`;
      top.append(unread);
    }

    const preview = document.createElement('div');
    preview.className = 'tchat-card-preview' + (room.last_kind === 'transfer' ? ' transfer' : '');
    const senderName = room.last_sender_id === room.a_id ? room.a_nickname : room.b_nickname;
    preview.textContent = `${senderName || ''}: ${pairPreview(room)}`;

    const foot = document.createElement('div');
    foot.className = 'tchat-card-foot';
    const cTransfer = document.createElement('span');
    cTransfer.className = 'tchat-chip transfer';
    cTransfer.textContent = `송금 ${fmtNum(room.transfer_count)}건`;
    const cCount = document.createElement('span');
    cCount.className = 'tchat-chip count';
    cCount.textContent = `총 ${fmtNum(room.msg_count)}개`;
    const time = document.createElement('span');
    time.className = 'tchat-card-time';
    time.textContent = fmtListTime(room.last_at);
    foot.append(cTransfer, cCount, time);

    btn.append(top, preview, foot);
    btn.addEventListener('click', () => openRoom(room));
    list.append(btn);
  }
}

async function loadRooms({ silent = false } = {}) {
  if (!state.code || state.roomsBusy) return false;
  state.roomsBusy = true;
  try {
    const res = await getRooms(state.code, state.query, 200);
    state.rooms = Array.isArray(res.rooms) ? res.rooms : [];
    state.total = Number(res.total || state.rooms.length);
    state.hasMore = !!res.has_more;
    renderRooms();
    // 열린 방의 참여자 닉네임이 바뀌었으면 머리글 갱신
    if (state.room) {
      const cur = state.rooms.find(r => roomKey(r) === activeKey());
      if (cur) {
        state.room.a_nickname = cur.a_nickname;
        state.room.b_nickname = cur.b_nickname;
        state.room.msg_count = cur.msg_count;
        state.room.transfer_count = cur.transfer_count;
        state.room.unread_count = cur.unread_count;
        renderRoomHead();
      }
    }
    return true;
  } catch (e) {
    if (!silent) {
      const msg = e?.message || '채팅방 목록을 불러오지 못했어요.';
      if (msg.includes('교사 코드')) {
        clearStoredCode();
        showGate(msg);
      } else {
        const summary = $('tchatSummary');
        if (summary) summary.textContent = msg;
      }
    }
    return false;
  } finally {
    state.roomsBusy = false;
  }
}

/* ---------- 관전 화면 ---------- */
function renderRoomHead() {
  if (state.globalActive) {
    const gtitle = $('tchatRoomTitle');
    if (gtitle) gtitle.textContent = '🌐 전체 채팅방 (전체 참여)';
    const gmeta = $('tchatRoomMeta');
    if (gmeta) {
      const parts = [`총 메시지 ${fmtNum(state.globalTotal)}개`];
      if (state.globalMessages.length) {
        const last = state.globalMessages[state.globalMessages.length - 1];
        parts.push(`마지막 메시지 ${fmtTime(last.created_at)}`);
      }
      parts.push('모든 발신자 왼쪽 · 랭킹 동일 프로필 아바타 표시 · 읽기 전용 관전');
      gmeta.textContent = parts.join(' · ');
    }
    return;
  }
  const room = state.room;
  if (!room) return;
  const title = $('tchatRoomTitle');
  if (title) {
    title.replaceChildren();
    const pa = document.createElement('span');
    pa.className = 'pair-a';
    pa.textContent = room.a_nickname || '';
    const arrow = document.createElement('span');
    arrow.className = 'pair-arrow';
    arrow.textContent = '↔';
    const pb = document.createElement('span');
    pb.className = 'pair-b';
    pb.textContent = room.b_nickname || '';
    title.append(pa, arrow, pb);
  }
  const meta = $('tchatRoomMeta');
  if (meta) {
    const parts = [
      `총 메시지 ${fmtNum(room.msg_count ?? state.msgTotal)}개`,
      `송금 ${fmtNum(room.transfer_count ?? 0)}건`,
      `안 읽음 ${fmtNum(room.unread_count ?? 0)}건`
    ];
    if (state.messages.length) {
      const last = state.messages[state.messages.length - 1];
      parts.push(`마지막 메시지 ${fmtTime(last.created_at)}`);
    }
    meta.textContent = `${parts.join(' · ')} · ${room.a_nickname || 'A'} 는 왼쪽, ${room.b_nickname || 'B'} 는 오른쪽 말풍선`;
  }
}

function buildTransferBubble(m, side) {
  const meta = m.meta || {};
  const amtSilver = meta.amount_silver != null
    ? Number(meta.amount_silver)
    : Math.round(Number(meta.amount || 0) * 1000);
  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble transfer';
  const tag = document.createElement('span');
  tag.className = 'transfer-tag';
  tag.textContent = `💸 ${m.sender_nickname || ''} → ${m.receiver_nickname || ''} 송금`;
  const amt = document.createElement('span');
  amt.className = 'transfer-amount';
  amt.textContent = fmtSilver(amtSilver);
  const memo = document.createElement('span');
  memo.className = 'transfer-memo' + (meta.memo ? '' : ' empty');
  memo.textContent = meta.memo || '';
  bubble.append(tag, amt, memo);
  bubble.dataset.side = side;
  return bubble;
}

/* ---------- 💸 전체 채팅방 선착순 1명 송금 봉투 — 교사 관전실 읽기 전용 카드 ---------- */
function luckySilverOf(m) {
  const t = m.transfer || {};
  const meta = m.meta || {};
  if (t.amount_silver != null) return Number(t.amount_silver);
  if (meta.amount_silver != null) return Number(meta.amount_silver);
  return Math.round(Number(t.amount ?? meta.amount ?? 0) * 1000);
}

function buildLuckyReadOnlyBubble(m, side) {
  const meta = m.meta || {};
  const t = m.transfer || {};
  const amtSilver = luckySilverOf(m);
  const memoText = t.memo ?? meta.memo ?? '';
  const claimedBy = t.claimed_by || meta.claimed_by || null;
  const claimedNick = t.claimed_nickname || meta.claimed_nickname || '';
  const claimedAt = t.claimed_at || meta.claimed_at || null;

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble lucky-card ' + (claimedBy ? 'claimed' : 'waiting');
  bubble.dataset.messageId = String(m.id);
  bubble.dataset.side = side;

  const tag = document.createElement('span');
  tag.className = 'lucky-tag';
  tag.textContent = `💸 ${m.sender_nickname || ''} → 전체 선착순 송금 봉투`;
  const amt = document.createElement('span');
  amt.className = 'lucky-amount';
  amt.textContent = fmtSilver(amtSilver);
  const memo = document.createElement('span');
  memo.className = 'lucky-memo' + (memoText ? '' : ' empty');
  memo.textContent = memoText;
  const status = document.createElement('span');
  status.className = 'lucky-status ' + (claimedBy ? 'claimed' : 'waiting');
  status.textContent = claimedBy
    ? `✅ ${claimedNick || '누군가'}님 수령 완료`
    : '⏳ 대기 중 (아직 아무도 받지 않았어요)';
  bubble.append(tag, amt, memo, status);
  if (claimedBy) {
    const at = document.createElement('span');
    at.className = 'lucky-time';
    at.textContent = `수령 시각 ${fmtTime(claimedAt)}`;
    bubble.append(at);
  }
  const ro = document.createElement('span');
  ro.className = 'lucky-readonly';
  ro.textContent = '👁️ 관전 전용 · 클릭 수령 없음';
  bubble.append(ro);
  return bubble;
}

function renderMessages({ stick = false } = {}) {
  const box = $('tchatMessages');
  if (!box) return;
  const isGlobal = !!state.globalActive;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  const prevTop = box.scrollTop;
  box.replaceChildren();
  const msgs = isGlobal ? state.globalMessages : state.messages;
  if (!msgs.length) {
    const empty = document.createElement('div');
    empty.className = 'tchat-msgs-empty';
    empty.textContent = isGlobal ? '전체 채팅방에는 아직 메시지가 없어요.' : '이 채팅방에는 아직 메시지가 없어요.';
    box.append(empty);
    return;
  }
  const frag = document.createDocumentFragment();
  let prevDay = '';
  let prevMsg = null;
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const day = kstDayKey(m.created_at);
    if (day && day !== prevDay) {
      const divider = document.createElement('div');
      divider.className = 'msg-date-divider';
      const span = document.createElement('span');
      span.textContent = kstDayLabel(m.created_at);
      divider.append(span);
      frag.append(divider);
      prevDay = day;
      prevMsg = null;
    }

    if (m.kind === 'system') {
      const sys = document.createElement('div');
      sys.className = 'msg-system';
      sys.dataset.id = String(m.id);
      const badge = document.createElement('span');
      badge.className = 'msg-system-badge';
      badge.textContent = `⚙️ ${m.body || ''}`;
      const time = document.createElement('span');
      time.className = 'msg-system-time';
      time.textContent = fmtTime(m.created_at);
      sys.append(badge, time);
      frag.append(sys);
      prevMsg = null;
      continue;
    }

    const side = isGlobal ? 'a' : (m.sender_id === state.room?.a_id ? 'a' : 'b');
    const next = msgs[i + 1];
    const gapFrom = (a, b) => !a || !b || a.sender_id !== b.sender_id || a.kind === 'system' || b.kind === 'system' ||
      Math.abs(new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) > 5 * 60 * 1000 ||
      kstDayKey(a.created_at) !== kstDayKey(b.created_at);
    const groupStart = gapFrom(prevMsg, m);
    const groupEnd = gapFrom(m, next) || next?.kind === 'system';

    const profile = m.sender_profile || (side === 'a' ? state.room?.a_profile : state.room?.b_profile) || null;
    const senderName = m.sender_nickname || profile?.nickname || (side === 'a' ? state.room?.a_nickname : state.room?.b_nickname) || '';

    const row = document.createElement('div');
    row.className = `msg-row side-${side}` + (groupStart ? ' group-start' : '') + (groupEnd ? ' group-end' : '');
    row.dataset.id = String(m.id);
    row.dataset.side = side;

    // 관전 화면에서도 발신자 프로필 아바타(랭킹과 동일) — 연속 발신자는 자리만 유지
    const av = buildTeacherAvatar(profile, senderName);
    if (!groupStart) av.classList.add('spacer');
    row.append(av);

    const content = document.createElement('div');
    content.className = 'msg-content';

    if (groupStart) {
      const sender = document.createElement('div');
      sender.className = 'msg-sender';
      sender.textContent = isGlobal ? senderName : `${senderName}${side === 'a' ? ' (A)' : ' (B)'}`;
      if (profile?.level != null) {
        const lv = document.createElement('span');
        lv.className = 'msg-sender-lv';
        lv.textContent = `Lv. ${profile.level}`;
        sender.append(lv);
      }
      content.append(sender);
    }

    const wrap = document.createElement('div');
    wrap.className = 'msg-bubble-wrap';
    let bubble;
    if (m.kind === 'transfer') {
      bubble = isGlobal ? buildLuckyReadOnlyBubble(m, side) : buildTransferBubble(m, side);
    } else if (m.kind === 'emoticon') {
      bubble = renderEmoticonBubble(m.meta || {});
      bubble.dataset.side = side;
    } else {
      bubble = document.createElement('div');
      bubble.className = 'msg-bubble';
      bubble.textContent = m.body || '';
      bubble.dataset.side = side;
    }
    wrap.append(bubble);

    if (!isGlobal) {
      if (groupEnd || !m.read_at) {
        const meta = document.createElement('div');
        meta.className = 'msg-meta';
        if (groupEnd) {
          const time = document.createElement('span');
          time.className = 'msg-time';
          time.textContent = fmtClockCentis(m.created_at);
          time.title = fmtTime(m.created_at);
          meta.append(time);
        }
        if (m.read_at) {
          const read = document.createElement('span');
          read.className = 'msg-read read';
          read.textContent = '읽음';
          read.title = `읽은 시각: ${fmtTime(m.read_at)}`;
          meta.append(read);
        } else {
          const unread = document.createElement('span');
          unread.className = 'msg-read unread';
          unread.textContent = '안읽음';
          unread.title = '받는 사람이 아직 읽지 않았어요';
          meta.append(unread);
        }
        wrap.append(meta);
      }
    } else if (groupEnd) {
      const meta = document.createElement('div');
      meta.className = 'msg-meta';
      const time = document.createElement('span');
      time.className = 'msg-time';
      time.textContent = fmtClockCentis(m.created_at);
      time.title = fmtTime(m.created_at);
      meta.append(time);
      wrap.append(meta);
    }
    content.append(wrap);
    row.append(content);
    frag.append(row);
    prevMsg = m;
  }
  box.append(frag);
  if (stick || nearBottom) box.scrollTop = box.scrollHeight;
  else box.scrollTop = prevTop;
}

function kindLabel(kind) {
  if (kind === 'transfer') return '송금';
  if (kind === 'system') return '시스템';
  if (kind === 'emoticon') return '이모티콘';
  return '편지';
}

function renderFlat() {
  const body = $('tchatFlatBody');
  if (!body) return;
  body.replaceChildren();
  const isGlobal = !!state.globalActive;
  const msgs = isGlobal ? state.globalMessages : state.messages;
  if (!msgs.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.textContent = '메시지가 없어요.';
    td.style.textAlign = 'center';
    td.style.color = '#64748b';
    tr.append(td);
    body.append(tr);
    return;
  }
  for (const m of msgs) {
    const tr = document.createElement('tr');
    tr.className = `kind-${m.kind || 'letter'}`;
    const tdId = document.createElement('td');
    tdId.className = 'num';
    tdId.textContent = String(m.id);
    const tdTime = document.createElement('td');
    tdTime.className = 'time';
    tdTime.textContent = fmtTime(m.created_at);
    const tdWho = document.createElement('td');
    tdWho.textContent = `${m.sender_nickname || ''} → ${isGlobal ? '전체' : (m.receiver_nickname || '')}`;
    const tdKind = document.createElement('td');
    const kind = document.createElement('span');
    kind.className = `tchat-flat-kind ${m.kind || ''}`;
    kind.textContent = (isGlobal && m.kind === 'transfer') ? '선착순 송금' : kindLabel(m.kind);
    tdKind.append(kind);
    const tdBody = document.createElement('td');
    if (m.kind === 'transfer') {
      const meta = m.meta || {};
      const t = m.transfer || null;
      const sil = luckySilverOf(m);
      let line = `💸 ${fmtSilver(sil)}${meta.memo ? ' · ' + meta.memo : ''}`;
      if (t) {
        line += t.claimed_by
          ? ` · 수령자: ${t.claimed_nickname || '누군가'} (${fmtTime(t.claimed_at)})`
          : ' · 대기 중 (미수령)';
      }
      tdBody.textContent = line;
    } else if (m.kind === 'emoticon') {
      const meta = m.meta || {};
      tdBody.textContent = `🖼 ${meta.label || meta.alt || m.body || '이모티콘'}`;
    } else {
      tdBody.textContent = m.body || '';
    }
    const tdRead = document.createElement('td');
    if (isGlobal) {
      tdRead.textContent = '—';
    } else {
      const read = document.createElement('span');
      read.className = 'tchat-flat-read ' + (m.read_at ? 'read' : 'unread');
      read.textContent = m.read_at ? `읽음 (${fmtTime(m.read_at)})` : '안읽음';
      tdRead.append(read);
    }
    tr.append(tdId, tdTime, tdWho, tdKind, tdBody, tdRead);
    body.append(tr);
  }
}

function applyFlatView() {
  const flatBox = $('tchatFlat');
  const msgBox = $('tchatMessages');
  const btn = $('tchatFlatToggle');
  if (flatBox) flatBox.hidden = !state.flat;
  if (msgBox) msgBox.hidden = state.flat;
  if (btn) {
    btn.setAttribute('aria-pressed', String(state.flat));
    btn.textContent = state.flat ? '💬 말풍선 보기' : '📋 전체 로그 보기';
  }
  if (state.flat) renderFlat();
}

function openRoom(room) {
  if (!room) return;
  state.globalActive = false;
  state.room = {
    a_id: room.a_id,
    b_id: room.b_id,
    a_nickname: room.a_nickname || '',
    b_nickname: room.b_nickname || '',
    a_profile: room.a_profile || null,
    b_profile: room.b_profile || null,
    msg_count: room.msg_count,
    transfer_count: room.transfer_count,
    unread_count: room.unread_count
  };
  state.messages = [];
  state.msgSig = '';
  state.msgTotal = room.msg_count || 0;
  $('tchatEmpty').hidden = true;
  $('tchatRoom').hidden = false;
  $('tchatLayout').classList.add('room-open');
  applyFlatView();
  renderRoomHead();
  renderRooms();
  $('tchatMessages').replaceChildren();
  refreshMessages(true, false);
}

// 🌐 전체 채팅방 — 모든 유저 참여 · 실시간 읽기 전용 관전(0.01초 시각 · 전체 로그 보기 지원)
function openGlobalView() {
  if (!state.code) return;
  state.room = null;
  state.globalActive = true;
  state.globalMessages = [];
  state.globalSig = '';
  state.msgSig = '';
  $('tchatEmpty').hidden = true;
  $('tchatRoom').hidden = false;
  $('tchatLayout').classList.add('room-open');
  applyFlatView();
  renderRoomHead();
  renderRooms();
  $('tchatMessages').replaceChildren();
  refreshGlobalMessages(true, false);
}

function closeRoom() {
  state.room = null;
  state.globalActive = false;
  state.messages = [];
  state.msgSig = '';
  $('tchatLayout').classList.remove('room-open');
  $('tchatRoom').hidden = true;
  $('tchatEmpty').hidden = false;
  renderRooms();
}

async function refreshMessages(stickBottom = false, silent = true) {
  if (state.globalActive) return refreshGlobalMessages(stickBottom, silent);
  const room = state.room;
  if (!room || !state.code || state.msgBusy) return;
  const key = `${room.a_id}|${room.b_id}`;
  state.msgBusy = true;
  try {
    const res = await getMessages(state.code, room.a_id, room.b_id, 300);
    if (!state.room || `${state.room.a_id}|${state.room.b_id}` !== key) return;
    if (res.a_nickname) room.a_nickname = res.a_nickname;
    if (res.b_nickname) room.b_nickname = res.b_nickname;
    if (res.a_profile) room.a_profile = res.a_profile;
    if (res.b_profile) room.b_profile = res.b_profile;
    const msgs = Array.isArray(res.messages) ? res.messages : [];
    state.msgTotal = Number(res.total ?? msgs.length);
    const profileSig = JSON.stringify([room.a_profile?.avatar || {}, room.b_profile?.avatar || {}]);
    const sig = msgs.map(m => `${m.id}:${m.read_at || ''}`).join(',') + '|' + profileSig;
    if (sig !== state.msgSig || stickBottom) {
      state.msgSig = sig;
      state.messages = msgs;
      renderRoomHead();
      renderMessages({ stick: stickBottom });
      if (state.flat) renderFlat();
    }
  } catch (e) {
    if (!silent) {
      const msg = e?.message || '대화를 불러오지 못했어요.';
      if (msg.includes('교사 코드')) {
        clearStoredCode();
        showGate(msg);
      } else {
        const meta = $('tchatRoomMeta');
        if (meta) meta.textContent = msg;
      }
    }
  } finally {
    state.msgBusy = false;
  }
}

// 🌐 전체 채팅방 관전 (읽기 전용 · 발신자 프로필 포함 · 4.5초 자동 새로고침)
async function refreshGlobalMessages(stickBottom = false, silent = true) {
  if (!state.globalActive || !state.code || state.globalBusy) return;
  state.globalBusy = true;
  try {
    const res = await getGlobalMessages(state.code, 200);
    if (!state.globalActive) return;
    const msgs = Array.isArray(res.messages) ? res.messages : [];
    state.globalTotal = Number(res.total ?? msgs.length);
    const sig = msgs.map(m => `${m.id}:${m.kind}:${m.sender_id}:${(m.body || '').length}:${m.sender_profile?.nickname || ''}:${m.sender_profile?.level ?? ''}:${m.transfer?.claimed_by || ''}:${m.transfer?.claimed_at || ''}:${m.transfer?.claimed_nickname || ''}`).join(',');
    if (sig !== state.globalSig || stickBottom) {
      state.globalSig = sig;
      state.globalMessages = msgs;
      renderRoomHead();
      renderMessages({ stick: stickBottom });
      renderRooms();
      if (state.flat) renderFlat();
    }
  } catch (e) {
    if (!silent) {
      const msg = e?.message || '전체 채팅을 불러오지 못했어요.';
      if (msg.includes('교사 코드')) {
        clearStoredCode();
        showGate(msg);
      } else {
        const meta = $('tchatRoomMeta');
        if (meta) meta.textContent = msg;
      }
    }
  } finally {
    state.globalBusy = false;
  }
}

/* ---------- 자동 새로고침 ---------- */
function updateAutoButton() {
  const btn = $('tchatAutoToggle');
  if (!btn) return;
  btn.classList.toggle('on', state.auto);
  btn.setAttribute('aria-pressed', String(state.auto));
  btn.textContent = state.auto ? '🔄 자동 새로고침 ON' : '⏸ 자동 새로고침 OFF';
}

function clearTimer() {
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

function startTimer() {
  clearTimer();
  state.timer = setInterval(() => {
    if (document.hidden || !state.auto || !state.code) return;
    loadRooms({ silent: true });
    if (state.globalActive) refreshGlobalMessages(false, true);
    else if (state.room) refreshMessages(false, true);
  }, POLL_MS);
}

async function refreshAll({ manual = false } = {}) {
  if (!state.code) return;
  await loadRooms({ silent: !manual });
  if (state.globalActive) await refreshGlobalMessages(manual, !manual);
  else if (state.room) await refreshMessages(manual, !manual);
}

/* ---------- 이벤트 연결 ---------- */
function bindEvents() {
  if (state.bound) return;
  state.bound = true;

  $('tchatGateForm')?.addEventListener('submit', async ev => {
    ev.preventDefault();
    const code = ($('tchatCode').value || '').trim();
    if (!code) {
      setGateStatus('교사 코드를 입력해 주세요.');
      $('tchatCode').focus();
      return;
    }
    const btn = $('tchatGateBtn');
    if (btn) btn.disabled = true;
    setGateStatus('확인 중…', true);
    try {
      const res = await getRooms(code, '', 1);
      state.code = code;
      storeCode(code);
      $('tchatCode').value = '';
      setGateStatus('');
      await enterApp();
      if (res) { /* 확인용 호출 성공 */ }
    } catch (e) {
      setGateStatus(e?.message || '교사 코드를 확인하지 못했어요.');
      $('tchatCode').focus();
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  let searchTimer = null;
  $('tchatSearch')?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = ($('tchatSearch').value || '').trim();
      loadRooms({ silent: false });
    }, 250);
  });
  $('tchatSearch')?.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      clearTimeout(searchTimer);
      state.query = ($('tchatSearch').value || '').trim();
      loadRooms({ silent: false });
    }
  });

  $('tchatGlobalCard')?.addEventListener('click', openGlobalView);
  $('tchatRoomBack')?.addEventListener('click', closeRoom);
  $('tchatRefreshBtn')?.addEventListener('click', () => refreshAll({ manual: true }));
  $('tchatAutoToggle')?.addEventListener('click', () => {
    state.auto = !state.auto;
    updateAutoButton();
  });
  $('tchatFlatToggle')?.addEventListener('click', () => {
    state.flat = !state.flat;
    applyFlatView();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.code && state.auto) refreshAll({ manual: false });
  });
  window.addEventListener('pagehide', clearTimer);
}

async function enterApp() {
  showApp();
  bindEvents();
  updateAutoButton();
  // 게이트 확인용으로 받아 둔 응답은 목록(200개)과 다르므로 전체 목록을 다시 불러온다.
  await loadRooms({ silent: false });
  startTimer();
}

async function init() {
  bindEvents();
  const saved = readStoredCode();
  if (!saved) {
    showGate('');
    return;
  }
  state.code = saved;
  setGateStatus('저장된 교사 코드로 확인 중…', true);
  try {
    const res = await getRooms(saved, '', 200);
    state.rooms = Array.isArray(res.rooms) ? res.rooms : [];
    state.total = Number(res.total || state.rooms.length);
    state.hasMore = !!res.has_more;
    state.code = saved;
    setGateStatus('');
    showApp();
    updateAutoButton();
    renderRooms();
    startTimer();
  } catch (e) {
    // 저장된 코드가 더 이상 맞지 않으면 지우고 게이트를 보여 준다.
    const msg = e?.message || '';
    clearStoredCode();
    state.code = '';
    showGate(msg && !msg.includes('교사 코드') ? msg : '저장된 교사 코드가 만료되었어요. 다시 입력해 주세요.');
  }
}

init();

// 알림함 · 1:1 편지(채팅) · 대화창 바로 송금 (96번 SQL)
//  · 🔔 알림 탭: 페널티(환수·복구·정지·금지·해제) · 송금 수신/발신 · 도박 근절 서명 완료
//  · 💬 채팅 · 편지 탭: 🌐 전체 채팅방(모든 유저 참여 · 3.5초 폴링 · 선착순 1명 송금 봉투) + 1:1 대화 목록 + 대화 창(Enter 전송 / Shift+Enter 줄바꿈)
//  · 💸 전체 채팅방 선착순 송금 봉투(101번 SQL): 보낸 송금 메시지를 먼저 클릭한 1명이 수령 — 미수령 타인 카드에 '선착순 받기' 버튼, 발신자는 '⏳ 선착순 대기 중...', 수령 완료 카드
//  · 카톡식 프로필: 상대방 말풍선 왼쪽에 랭킹과 같은 원형 아바타·닉네임(연속 발신자는 묶어서 표시), 내 말풍선은 오른쪽·프로필 생략
//  · 이모티콘: kind === 'emoticon' 메시지는 chat-emoticons.js 의 renderEmoticonBubble(meta) 로 자동 렌더 (카탈로그는 비어 있음)
//  · 개발자가 편지 기능을 끄면(letters_enabled=false) 채팅 탭·새 편지·전체 채팅·입력/전송/송금 버튼을 숨기고 알림 탭만 보여 줍니다.
import {
  getSession, getBankToken, getInboxBadge, getNotifications, markNotificationsRead,
  searchLetterRecipients, getLetterThreads, getLetterMessages, sendLetter, sendLetterTransfer,
  getBankState
} from '../game-api.js?v=20261222notif1';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { avatarSVG } from '../avatar.js?v=71fix2';
import { renderEmoticonBubble } from '../chat-emoticons.js?v=20261223gchat1';
import { coinToSilver, silverToCoin, money } from '../acx-api.js?v=20261222notif1';
import { initGeminiChat, showGeminiChat } from './gemini-chat.js?v=20261231gemini5';

const $ = id => document.getElementById(id);
const POLL_MS = 3500;
const RPC_BASE = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/`;

// 100번 SQL 의 전체 채팅 RPC (game-api.js 를 건드리지 않기 위해 이 파일에서 직접 호출)
async function rpcRaw(name, body = {}) {
  let response;
  try {
    response = await fetch(RPC_BASE + name, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch { throw new Error('서버에 연결하지 못했어요.'); }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || data?.details || data?.hint || '요청에 실패했어요.');
  if (data?.ok === false) {
    const err = new Error(data.message || data?.code || '요청에 실패했어요.');
    err.code = data.code || data.message || '';
    err.data = data;
    throw err;
  }
  return data;
}
const getGlobalChatMessages = (limit = 100) =>
  rpcRaw('gemu_global_chat_messages', { p_token: getBankToken(), p_limit: limit });
const sendGlobalChat = body =>
  rpcRaw('gemu_global_chat_send', { p_token: getBankToken(), p_body: body });
// 101번 SQL: 전체 채팅 선착순 송금 봉투 보내기 / 받기
const sendGlobalLuckyTransfer = (amount, memo, idemKey) =>
  rpcRaw('gemu_global_chat_send_transfer', {
    p_token: getBankToken(), p_amount: amount, p_memo: memo || '', p_idem_key: idemKey
  });
const claimGlobalLuckyTransfer = messageId =>
  rpcRaw('gemu_global_chat_claim_transfer', { p_token: getBankToken(), p_message_id: messageId });

const state = {
  tab: 'alerts',
  lettersEnabled: true,
  unreadNotifications: 0,
  unreadLetters: 0,
  alerts: [],
  threads: [],
  mode: 'dm',
  peer: null,
  peerProfile: null,
  myProfile: null,
  myNickname: '',
  messages: [],
  msgSig: '',
  msgBusy: false,
  globalMessages: [],
  globalSig: '',
  globalBusy: false,
  globalTotal: 0,
  sendBusy: false,
  transferBusy: false,
  pendingTransfer: null,
  globalTransferBusy: false,
  pendingGlobalTransfer: null,
  claimBusyId: null,
  toastTimer: null,
  alertsBusy: false,
  threadsBusy: false,
  searchSeq: 0,
  pollTimer: null,
  pollTick: 0,
  bound: false
};

const PENALTY_INFO = {
  coin_reclaim: { icon: '🪙', title: '코인·실버가 환수됐어요' },
  xp_reclaim: { icon: '⭐', title: 'XP가 환수됐어요' },
  account_freeze: { icon: '🚫', title: '계좌가 정지됐어요' },
  account_unfreeze: { icon: '✅', title: '계좌 정지가 해제됐어요' },
  casino_ban: { icon: '🎰', title: '그린 센터 참가가 금지됐어요' },
  casino_unban: { icon: '✅', title: '그린 센터 참가 금지가 해제됐어요' },
  coin_restore: { icon: '💚', title: '몰수된 코인이 복구됐어요' }
};

const LETTER_ERRORS = {
  LETTER_BAD_BODY: '메시지는 1~1000자로 입력해 주세요.',
  LETTER_BAD_RECIPIENT: '받는 사람을 찾을 수 없어요.',
  LETTER_SELF: '자기 자신에게는 보낼 수 없어요.',
  LETTERS_DISABLED: '채팅·편지 기능이 꺼져 있어 메시지를 보낼 수 없어요.',
  BANK_AUTH_REQUIRED: '로그인이 만료되었어요. 홈에서 다시 로그인해 주세요.',
  LETTER_BAD_PEER: '대화 상대를 찾을 수 없어요.',
  EMOTICON_NOT_AVAILABLE: '지금은 보낼 수 있는 이모티콘이 없어요.',
  EMOTICON_BAD_SCOPE: '이모티콘을 보낼 곳이 올바르지 않아요.'
};

const TRANSFER_ERRORS = {
  LETTERS_DISABLED: '채팅·편지 기능이 꺼져 있어 지금은 송금할 수 없어요.',
  BANK_NO_BALANCE: '통장 잔고가 부족해요.',
  BANK_NO_CASH: '보유 현금이 부족해요.',
  BANK_BAD_AMOUNT: '금액은 0.001코인(1실버) 이상, 소수점 셋째 자리까지 입력해 주세요.',
  BANK_BAD_RECIPIENT: '받는 사람을 다시 확인해 주세요.',
  BANK_AUTH_REQUIRED: '은행 인증이 필요해요. 은행 페이지에서 비밀번호를 한 번 확인해 주세요.',
  BANK_CASH_LIMIT: '보유 한도를 넘을 수 없어요.',
  BANK_REQUEST_MISMATCH: '이미 처리된 거래와 내용이 달라요.',
  LETTER_BAD_AMOUNT: '금액은 0.001코인(1실버) 이상, 소수점 셋째 자리까지 입력해 주세요.',
  LETTER_BAD_RECIPIENT: '받는 사람을 찾을 수 없어요.',
  LETTER_BAD_REQUEST: '요청이 올바르지 않아요. 다시 시도해 주세요.'
};

const LUCKY_CLAIM_ERRORS = {
  SELF_CLAIM_NOT_ALLOWED: '내가 보낸 봉투는 내가 받을 수 없어요.',
  TRANSFER_NOT_FOUND: '봉투를 찾을 수 없어요. 이미 사라졌어요.',
  LETTERS_DISABLED: '채팅·편지 기능이 꺼져 있어 지금은 받을 수 없어요.'
};

function hasAuth() {
  return !!(getSession()?.id && getBankToken());
}

/* ---------- 입력 방식: PC=Enter 전송, 모바일(터치 기기)=Enter 줄바꿈 · ➤ 버튼 전송 ---------- */
function isMobileInput() {
  try {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
  } catch { /* matchMedia 미지원 무시 */ }
  if (Number(navigator.maxTouchPoints || 0) > 0 && window.innerWidth <= 900) return true;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

function applyInputMode() {
  const mobile = isMobileInput();
  const input = $('chatInput');
  const sendBtn = $('chatSendBtn');
  if (input) {
    input.placeholder = mobile ? '메시지 입력' : '메시지 입력 (Enter 전송 · Shift+Enter 줄바꿈)';
    input.setAttribute('enterkeyhint', mobile ? 'enter' : 'send');
    input.setAttribute('inputmode', 'text');
  }
  if (sendBtn) {
    sendBtn.textContent = mobile ? '➤' : '전송';
    sendBtn.setAttribute('aria-label', '전송');
    sendBtn.title = mobile ? '눌러서 전송' : '전송 (Enter)';
  }
  document.body?.classList?.toggle('chat-mobile-input', mobile);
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

function pad2(n) { return String(n).padStart(2, '0'); }

// 한국 시각(Asia/Seoul) YYYY-MM-DD HH:MM:SS.SS (0.01초 단위)
function fmtTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(d);
  const get = type => parts.find(p => p.type === type)?.value || '';
  const centis = String(d.getUTCMilliseconds()).padStart(3, '0').slice(0, 2);
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}.${centis}`;
}

function fmtClock(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(d);
  const get = type => parts.find(p => p.type === type)?.value || '';
  return `${get('hour')}:${get('minute')}`;
}

function fmtThreadTime(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(d);
  const get = type => parts.find(p => p.type === type)?.value || '';
  return `${get('month')}.${get('day')} ${get('hour')}:${get('minute')}`;
}

function chatErrorText(e) {
  const m = e?.message || '';
  return LETTER_ERRORS[m] || m || '요청에 실패했어요.';
}

function transferErrorText(e) {
  const m = e?.message || '';
  if (m.startsWith('ACCOUNT_FROZEN')) {
    const reason = m.replace(/^ACCOUNT_FROZEN:?\s*/, '').trim();
    return `계좌가 정지된 계정이에요.${reason ? ' 사유: ' + reason : ''} — 입금·출금·송금·대출이 제한됩니다.`;
  }
  return TRANSFER_ERRORS[m] || m || '송금하지 못했어요.';
}

function setStatus(el, text, error = false) {
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('error', !!error && !!text);
}

function setChatStatus(text, error = false) {
  setStatus($('chatStatus'), text, error);
}

/* ---------- 편지 기능 켜짐/꺼짐 ---------- */
function applyLettersEnabled(enabled) {
  const on = enabled !== false;
  state.lettersEnabled = on;
  const tabChat = $('tabChat');
  const newBtn = $('newChatBtn');
  const composer = $('chatComposer');
  const transferBtn = $('chatTransferBtn');
  const transferPanel = $('chatTransferPanel');
  const globalCard = $('globalChatCard');
  if (tabChat) tabChat.hidden = !on;
  if (newBtn) newBtn.hidden = !on;
  if (composer) composer.hidden = !on;
  if (globalCard) globalCard.hidden = !on;
  // 전체 채팅방에서도 💸 송금 버튼을 노출한다(전체 채팅 = 선착순 1명 송금 봉투).
  if (transferBtn) transferBtn.hidden = !on;
  if (!on && transferPanel) transferPanel.hidden = true;
  if (!on) {
    const newBox = $('newChatBox');
    if (newBox) newBox.hidden = true;
    state.peer = null;
    state.peerProfile = null;
    state.mode = 'dm';
    closeGeminiView();
    $('panelChat')?.classList.remove('conv-open');
  }
  if (!on && state.tab === 'chat') setTab('alerts', { silent: true });
}

/* ---------- 탭 ---------- */
function setTab(tab, { silent = false } = {}) {
  if (tab === 'chat' && !state.lettersEnabled) tab = 'alerts';
  state.tab = tab;
  const isAlerts = tab === 'alerts';
  const tabAlerts = $('tabAlerts');
  const tabChat = $('tabChat');
  if (tabAlerts) {
    tabAlerts.classList.toggle('active', isAlerts);
    tabAlerts.setAttribute('aria-selected', String(isAlerts));
  }
  if (tabChat) {
    tabChat.classList.toggle('active', !isAlerts);
    tabChat.setAttribute('aria-selected', String(!isAlerts));
  }
  const panelAlerts = $('panelAlerts');
  const panelChat = $('panelChat');
  if (panelAlerts) panelAlerts.hidden = !isAlerts;
  if (panelChat) panelChat.hidden = isAlerts;
  if (!isAlerts) {
    refreshThreads(true);
    if (state.mode === 'global') refreshGlobal(false, true);
    else if (state.peer) refreshMessages(false, true);
  }
  if (!silent) {
    try {
      const u = new URL(location.href);
      u.searchParams.set('tab', tab);
      history.replaceState(null, '', u);
    } catch { /* 주소 표시줄을 바꿀 수 없으면 그냥 둡니다. */ }
  }
}

/* ---------- 배지 ---------- */
function setBadge(el, n) {
  if (!el) return;
  if (n > 0) {
    el.textContent = n > 99 ? '99+' : String(n);
    el.hidden = false;
  } else {
    el.hidden = true;
    el.textContent = '';
  }
}

function renderBadges() {
  setBadge($('tabAlertCount'), state.unreadNotifications);
  setBadge($('tabChatCount'), state.lettersEnabled ? state.unreadLetters : 0);
}

/* ---------- 알림 탭 ---------- */
function alertInfo(item) {
  if (item.type === 'penalty') {
    const info = PENALTY_INFO[item.action] || { icon: '⚠️', title: '페널티 안내' };
    let desc;
    if (item.action === 'coin_reclaim') desc = `환수량: ${fmtSilver(item.amount_silver)} · 사유: ${item.reason || '—'}`;
    else if (item.action === 'coin_restore') desc = `복구량: ${fmtSilver(item.amount_silver)} · 사유: ${item.reason || '—'}`;
    else if (item.action === 'xp_reclaim') desc = `환수량: ${fmtNum(item.amount_xp)} XP · 사유: ${item.reason || '—'}`;
    else desc = `사유: ${item.reason || '—'}`;
    return { cls: 'penalty', icon: info.icon, title: info.title, desc, appeal: true };
  }
  if (item.type === 'transfer_in') {
    return { cls: 'transfer_in', icon: '💸', title: '송금을 받았어요', desc: `${item.counterparty || '상대'}님에게서 ${fmtSilver(item.amount_silver)}` };
  }
  if (item.type === 'transfer_out') {
    return { cls: 'transfer_out', icon: '↗️', title: '송금을 보냈어요', desc: `${item.counterparty || '상대'}님에게 ${fmtSilver(item.amount_silver)}` };
  }
  if (item.type === 'pledge') {
    return { cls: 'pledge', icon: '🛡️', title: '도박 근절 서명을 완료했어요', desc: '보상 50코인 지급 · 서명 후 2시간 동안 그린 센터 이용이 제한돼요.' };
  }
  return { cls: '', icon: '🔔', title: '알림', desc: item.reason || '' };
}

function renderAlerts() {
  const list = $('alertList');
  if (!list) return;
  list.replaceChildren();
  if (!state.alerts.length) {
    const empty = document.createElement('div');
    empty.className = 'alert-empty';
    empty.textContent = '아직 알림이 없어요.';
    list.append(empty);
  }
  for (const item of state.alerts) {
    const info = alertInfo(item);
    const card = document.createElement('div');
    card.className = `alert-card ${info.cls}${item.is_read ? '' : ' unread'}`;
    card.dataset.key = item.key;

    const icon = document.createElement('span');
    icon.className = 'alert-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = info.icon;

    const main = document.createElement('div');
    main.className = 'alert-main';
    const title = document.createElement('strong');
    title.className = 'alert-title';
    title.textContent = info.title;
    const desc = document.createElement('span');
    desc.className = 'alert-desc';
    desc.textContent = info.desc;
    const time = document.createElement('span');
    time.className = 'alert-time';
    time.textContent = fmtTime(item.created_at);
    main.append(title, desc, time);

    if (info.appeal) {
      const actions = document.createElement('div');
      actions.className = 'alert-actions';
      const link = document.createElement('a');
      link.className = 'alert-appeal';
      link.href = 'suggestions.html?category=' + encodeURIComponent('페널티 정정');
      link.textContent = '이의 제기 (건의사항)';
      actions.append(link);
      main.append(actions);
    }

    const dot = document.createElement('span');
    dot.className = 'alert-dot';
    dot.setAttribute('aria-hidden', 'true');

    card.append(icon, main, dot);

    if (!item.is_read) {
      card.classList.add('clickable');
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      card.setAttribute('aria-label', `${info.title} — 눌러서 읽음 처리`);
      const activate = ev => {
        if (ev.target?.closest?.('a')) return;
        markOneRead(item.key);
      };
      card.addEventListener('click', activate);
      card.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); activate(ev); }
      });
    }
    list.append(card);
  }
  const summary = $('alertSummary');
  if (summary) {
    summary.textContent = state.alerts.length
      ? `알림 ${fmtNum(state.alerts.length)}건 · 안 읽음 ${fmtNum(state.unreadNotifications)}건`
      : '';
  }
}

async function loadAlerts({ silent = false } = {}) {
  if (state.alertsBusy || !hasAuth()) return;
  state.alertsBusy = true;
  try {
    const res = await getNotifications(80);
    state.alerts = Array.isArray(res.items) ? res.items : [];
    state.unreadNotifications = Number(res.unread_notifications || 0);
    state.unreadLetters = Number(res.unread_letters || 0);
    if (typeof res.letters_enabled === 'boolean') applyLettersEnabled(res.letters_enabled);
    renderAlerts();
    renderBadges();
  } catch (e) {
    if (!silent && $('alertSummary')) $('alertSummary').textContent = chatErrorText(e);
  } finally {
    state.alertsBusy = false;
  }
}

async function markOneRead(key) {
  const item = state.alerts.find(a => a.key === key);
  if (!item || item.is_read) return;
  try {
    const res = await markNotificationsRead([key]);
    item.is_read = true;
    state.unreadNotifications = Number(res.unread_notifications ?? Math.max(0, state.unreadNotifications - 1));
    if (res.unread_letters != null) state.unreadLetters = Number(res.unread_letters);
    renderAlerts();
    renderBadges();
  } catch { /* 읽음 표시 실패는 조용히 넘깁니다. */ }
}

async function markAllRead() {
  if (!hasAuth()) return;
  const btn = $('alertsReadAll');
  if (btn) btn.disabled = true;
  try {
    const res = await markNotificationsRead(null);
    state.alerts.forEach(a => { a.is_read = true; });
    state.unreadNotifications = Number(res.unread_notifications || 0);
    if (res.unread_letters != null) state.unreadLetters = Number(res.unread_letters);
    renderAlerts();
    renderBadges();
  } catch (e) {
    if ($('alertSummary')) $('alertSummary').textContent = chatErrorText(e);
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- 대화 목록 ---------- */
function threadPreview(t) {
  const meta = t.last_meta || {};
  if (t.last_kind === 'transfer') {
    const sil = meta.amount_silver != null ? Number(meta.amount_silver) : Math.round(Number(meta.amount || 0) * 1000);
    return `💸 ${fmtSilver(sil)} 송금${meta.memo ? ' · ' + meta.memo : ''}`;
  }
  if (t.last_kind === 'emoticon') return `🖼 ${meta.label || meta.alt || t.last_body || '이모티콘'}`;
  return t.last_body || '';
}

/* ---------- 카톡식 프로필 아바타 (랭킹과 같은 avatarSVG · 장착 아이템·배경·오라 포함) ---------- */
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

// span.thread-avatar 같은 기존 원형 틀을 랭킹과 같은 아바타로 채운다. 아바타 정보가 없으면 첫 글자.
function fillAvatar(el, profile, nickname) {
  if (!el) return;
  el.replaceChildren();
  if (hasAvatarData(profile)) {
    el.classList.add('has-avatar');
    el.innerHTML = avatarSVG(profile.avatar, 38, { label: '계정 아바타', live: false });
    el.title = profileTitle(profile, nickname);
  } else {
    el.classList.remove('has-avatar');
    el.textContent = String(nickname || profile?.nickname || '?').slice(0, 1);
  }
}

// 말풍선 왼쪽 원형 아바타 요소
function buildAvatarEl(profile, nickname) {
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

function renderThreads() {
  const list = $('threadList');
  if (!list) return;
  $('globalChatCard')?.classList.toggle('active', state.mode === 'global' && !state.peer);
  list.replaceChildren();
  if (!state.threads.length) {
    const empty = document.createElement('div');
    empty.className = 'thread-empty';
    empty.textContent = '아직 대화가 없어요.\n＋ 새 편지로 대화를 시작해 보세요.';
    list.append(empty);
    return;
  }
  for (const t of state.threads) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'thread-item' + (state.mode !== 'global' && state.peer && state.peer.id === t.peer_id ? ' active' : '');
    btn.dataset.peerId = t.peer_id;

    const avatar = document.createElement('span');
    avatar.className = 'thread-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    fillAvatar(avatar, t.peer_profile || null, t.peer_nickname);

    const body = document.createElement('div');
    body.className = 'thread-body';
    const top = document.createElement('div');
    top.className = 'thread-top';
    const name = document.createElement('span');
    name.className = 'thread-name';
    name.textContent = t.peer_nickname || '';
    const time = document.createElement('span');
    time.className = 'thread-time';
    time.textContent = fmtThreadTime(t.last_at);
    top.append(name, time);
    const preview = document.createElement('div');
    preview.className = 'thread-preview' + (t.last_kind === 'transfer' ? ' transfer' : '');
    preview.textContent = (t.last_from_me ? '나: ' : '') + threadPreview(t);
    body.append(top, preview);

    btn.append(avatar, body);
    if (Number(t.unread || 0) > 0) {
      const unread = document.createElement('span');
      unread.className = 'thread-unread';
      unread.textContent = Number(t.unread) > 99 ? '99+' : String(t.unread);
      btn.append(unread);
    }
    btn.addEventListener('click', () => openPeer(t.peer_id, t.peer_nickname));
    list.append(btn);
  }
}

async function refreshThreads(silent = false) {
  if (state.threadsBusy || !hasAuth()) return;
  state.threadsBusy = true;
  try {
    const res = await getLetterThreads();
    state.threads = Array.isArray(res.threads) ? res.threads : [];
    if (typeof res.letters_enabled === 'boolean') applyLettersEnabled(res.letters_enabled);
    state.unreadLetters = Number(res.unread_letters || 0);
    renderThreads();
    renderBadges();
  } catch (e) {
    if (!silent) setChatStatus(chatErrorText(e), true);
  } finally {
    state.threadsBusy = false;
  }
}

/* ---------- ✨ 다루 AI 챗봇 (notifications.html 고정 카드 · gemini-chat.js 모듈) ---------- */
function closeGeminiView() {
  const conv = $('geminiConv');
  if (conv) conv.hidden = true;
  $('geminiChatCard')?.classList.remove('active');
  if (state.mode === 'gemini') state.mode = 'dm';
}

function openGemini() {
  state.mode = 'gemini';
  state.peer = null;
  state.peerProfile = null;
  state.messages = [];
  state.msgSig = '';
  $('newChatBox') && ($('newChatBox').hidden = true);
  $('chatTransferPanel') && ($('chatTransferPanel').hidden = true);
  $('chatEmpty').hidden = true;
  $('chatConv').hidden = true;
  $('geminiConv').hidden = false;
  $('panelChat').classList.add('conv-open');
  $('globalChatCard')?.classList.remove('active');
  $('geminiChatCard')?.classList.add('active');
  setChatStatus('');
  renderThreads();
  showGeminiChat();
}

/* ---------- 대화 창 ---------- */
function openPeer(peerId, nickname) {
  if (!state.lettersEnabled || !peerId) return;
  closeGeminiView();
  state.mode = 'dm';
  state.peer = { id: peerId, nickname: nickname || '' };
  const known = state.threads.find(t => t.peer_id === peerId);
  state.peerProfile = known?.peer_profile || null;
  state.messages = [];
  state.msgSig = '';
  state.pendingTransfer = null;
  $('newChatBox') && ($('newChatBox').hidden = true);
  $('chatEmpty').hidden = true;
  $('chatConv').hidden = false;
  $('panelChat').classList.add('conv-open');
  $('chatPeerName').textContent = nickname || '';
  $('chatPeerSub').textContent = '1:1 대화';
  $('chatMessages').replaceChildren();
  $('chatTransferPanel').hidden = true;
  const transferBtn = $('chatTransferBtn');
  if (transferBtn) transferBtn.hidden = !state.lettersEnabled;
  setChatStatus('');
  renderThreads();
  refreshMessages(true, false);
  setTimeout(() => $('chatInput')?.focus(), 30);
}

// 🌐 전체 채팅방 — 모든 유저 참여 · 실시간 · 💸 선착순 1명 송금 봉투
function openGlobal() {
  if (!state.lettersEnabled) return;
  closeGeminiView();
  state.mode = 'global';
  state.peer = null;
  state.peerProfile = null;
  state.globalSig = '';
  if (!state.globalMessages.length) $('chatMessages').replaceChildren();
  $('newChatBox') && ($('newChatBox').hidden = true);
  $('chatEmpty').hidden = true;
  $('chatConv').hidden = false;
  $('panelChat').classList.add('conv-open');
  $('chatPeerName').textContent = '🌐 전체 채팅방';
  $('chatPeerSub').textContent = '전체 참여 · 실시간';
  $('chatTransferPanel').hidden = true;
  const transferBtn = $('chatTransferBtn');
  if (transferBtn) transferBtn.hidden = !state.lettersEnabled;
  setChatStatus('');
  renderThreads();
  refreshGlobal(true, false);
  setTimeout(() => $('chatInput')?.focus(), 30);
}

function closePeer() {
  closeGeminiView();
  state.peer = null;
  state.peerProfile = null;
  state.mode = 'dm';
  state.messages = [];
  state.msgSig = '';
  $('panelChat').classList.remove('conv-open');
  $('chatConv').hidden = true;
  $('chatEmpty').hidden = false;
  $('chatTransferPanel').hidden = true;
  const transferBtn = $('chatTransferBtn');
  if (transferBtn) transferBtn.hidden = !state.lettersEnabled;
  renderThreads();
}

function buildTransferBubble(m) {
  const meta = m.meta || {};
  const amtSilver = meta.amount_silver != null ? Number(meta.amount_silver) : Math.round(Number(meta.amount || 0) * 1000);
  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble transfer';
  const tag = document.createElement('span');
  tag.className = 'transfer-tag';
  tag.textContent = m.is_mine ? '💸 보낸 송금' : '💸 받은 송금';
  const amt = document.createElement('span');
  amt.className = 'transfer-amount';
  amt.textContent = fmtSilver(amtSilver);
  const memo = document.createElement('span');
  memo.className = 'transfer-memo' + (meta.memo ? '' : ' empty');
  memo.textContent = meta.memo || '';
  bubble.append(tag, amt, memo);
  return bubble;
}

/* ---------- 💸 전체 채팅방 선착순 1명 송금 봉투 카드 (101번 SQL) ---------- */
function luckySilverOf(m) {
  const t = m.transfer || {};
  const meta = m.meta || {};
  if (t.amount_silver != null) return Number(t.amount_silver);
  if (meta.amount_silver != null) return Number(meta.amount_silver);
  return Math.round(Number(t.amount ?? meta.amount ?? 0) * 1000);
}

function buildLuckyBubble(m) {
  const meta = m.meta || {};
  const t = m.transfer || {};
  const amtSilver = luckySilverOf(m);
  const memoText = t.memo ?? meta.memo ?? '';
  const claimedBy = t.claimed_by || meta.claimed_by || null;
  const claimedNickname = t.claimed_nickname || meta.claimed_nickname || '';
  const claimedAt = t.claimed_at || meta.claimed_at || null;
  const mine = !!m.is_mine;

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble lucky-card' + (claimedBy ? ' claimed' : mine ? ' pending-mine' : ' unclaimed');
  bubble.dataset.messageId = String(m.id);

  const tag = document.createElement('span');
  tag.className = 'lucky-tag';
  tag.textContent = '💸 선착순 송금 봉투';
  const amt = document.createElement('span');
  amt.className = 'lucky-amount';
  amt.textContent = fmtSilver(amtSilver);
  const memo = document.createElement('span');
  memo.className = 'lucky-memo' + (memoText ? '' : ' empty');
  memo.textContent = memoText;
  bubble.append(tag, amt, memo);

  if (claimedBy) {
    const done = document.createElement('span');
    done.className = 'lucky-status claimed';
    done.textContent = `✅ ${claimedNickname || '누군가'}님이 받아 갔어요!`;
    const at = document.createElement('span');
    at.className = 'lucky-time';
    at.textContent = `수령 시각 ${fmtTime(claimedAt)}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lucky-claim-btn done';
    btn.textContent = '수령 완료';
    btn.disabled = true;
    bubble.append(done, at, btn);
  } else if (mine) {
    const wait = document.createElement('span');
    wait.className = 'lucky-status waiting';
    wait.textContent = '⏳ 선착순 대기 중...';
    bubble.append(wait);
  } else {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lucky-claim-btn';
    btn.textContent = '🎁 선착순 받기';
    btn.dataset.claimId = String(m.id);
    btn.disabled = state.claimBusyId != null && String(state.claimBusyId) === String(m.id);
    btn.addEventListener('click', () => claimLuckyEnvelope(m.id));
    const hint = document.createElement('span');
    hint.className = 'lucky-hint';
    hint.textContent = '먼저 클릭한 1명이 받아 가요!';
    bubble.append(btn, hint);
  }
  return bubble;
}

async function claimLuckyEnvelope(messageId) {
  if (state.claimBusyId != null || !hasAuth() || !state.lettersEnabled) return;
  state.claimBusyId = messageId;
  setChatStatus('');
  const applyLocalMessage = msg => {
    if (!msg || state.mode !== 'global') return;
    const idx = state.globalMessages.findIndex(x => String(x.id) === String(msg.id));
    if (idx >= 0) state.globalMessages[idx] = msg;
    else state.globalMessages = [...state.globalMessages, msg];
    state.globalSig = '';
    renderMessages();
  };
  try {
    const res = await claimGlobalLuckyTransfer(messageId);
    applyLocalMessage(res?.message);
    const amtText = fmtSilver(Number(res?.amount_silver ?? 0));
    const nick = res?.claimed_nickname || state.myNickname || '나';
    showToast(`🎉 ${nick}님이 선착순 봉투 ${amtText}을 받았어요!`, 4500, 'ok');
    setChatStatus(`🎉 선착순 봉투 ${amtText}을 받았어요! 통장에 바로 입금됐어요.`);
    await refreshGlobal(true, true);
    await loadAlerts({ silent: true });
  } catch (e) {
    const code = e?.code || e?.message || '';
    if (code === 'ALREADY_CLAIMED') {
      const who = e?.data?.claimed_nickname || '';
      const whoText = who ? `${who}님이` : '다른 사람이';
      // 카드 즉시 갱신 — 이미 누가 받았으면 그 수령자·시각으로 바로 바꿔 보여준다.
      if (e?.data?.transfer && state.mode === 'global') {
        const target = state.globalMessages.find(x => String(x.id) === String(messageId));
        if (target) {
          target.transfer = e.data.transfer;
          target.meta = {
            ...(target.meta || {}),
            claimed_by: e.data.claimed_by || e.data.transfer.claimed_by,
            claimed_nickname: e.data.claimed_nickname || e.data.transfer.claimed_nickname,
            claimed_at: e.data.claimed_at || e.data.transfer.claimed_at,
            claimed: true
          };
          state.globalSig = '';
          renderMessages();
        }
      }
      showToast(`😢 아쉽게도 ${whoText} 먼저 받아 갔어요!`, 4500, 'warn');
      setChatStatus(`아쉽게도 ${whoText} 먼저 받아 갔어요!`, true);
      await refreshGlobal(true, true);
    } else if (code === 'LETTERS_DISABLED') {
      await applyLettersEnabled(false);
      setChatStatus(chatErrorText(e), true);
    } else {
      const msg = LUCKY_CLAIM_ERRORS[code] || transferErrorText(e);
      showToast('⚠️ ' + msg, 4000, 'warn');
      setChatStatus(msg, true);
      await refreshGlobal(true, true);
    }
  } finally {
    state.claimBusyId = null;
  }
}

/* ---------- 토스트 ---------- */
function showToast(text, ms = 3800, kind = 'ok') {
  const toast = $('chatToast');
  if (!toast) { setChatStatus(text); return; }
  toast.textContent = text;
  toast.className = 'chat-toast ' + kind;
  toast.hidden = false;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => { toast.hidden = true; }, ms);
}

function groupGap(a, b) {
  return !a || !b || a.kind === 'system' || b.kind === 'system' || a.sender_id !== b.sender_id ||
    Math.abs(new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) > 5 * 60 * 1000;
}

function buildSenderLine(profile, nickname) {
  const line = document.createElement('div');
  line.className = 'msg-sender';
  const name = document.createElement('span');
  name.className = 'msg-sender-name';
  name.textContent = nickname || profile?.nickname || '';
  line.append(name);
  if (profile?.level != null) {
    const lv = document.createElement('span');
    lv.className = 'msg-sender-lv';
    lv.textContent = `Lv. ${profile.level}`;
    line.append(lv);
  }
  return line;
}

function renderMessages({ stick = false } = {}) {
  const box = $('chatMessages');
  if (!box) return;
  const global = state.mode === 'global';
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  box.replaceChildren();
  const msgs = global ? state.globalMessages : state.messages;
  if (!msgs.length) {
    const empty = document.createElement('div');
    empty.className = 'chat-msgs-empty';
    empty.textContent = global
      ? '🌐 전체 채팅방에 첫 메시지를 남겨 보세요.\n모든 플레이어가 함께 보는 실시간 채팅방이에요.'
      : (state.peer?.nickname || '상대') + '님과의 첫 대화를 시작해 보세요.\nEnter로 바로 전송돼요.';
    box.append(empty);
    return;
  }
  const frag = document.createDocumentFragment();
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const prev = msgs[i - 1];
    const next = msgs[i + 1];
    const mine = !!m.is_mine;
    const groupStart = groupGap(prev, m);
    const groupEnd = groupGap(m, next);

    if (m.kind === 'system') {
      const sys = document.createElement('div');
      sys.className = 'msg-system';
      sys.dataset.id = String(m.id);
      const badge = document.createElement('span');
      badge.className = 'msg-system-badge';
      badge.textContent = `⚙️ ${m.body || ''}`;
      const stime = document.createElement('span');
      stime.className = 'msg-system-time';
      stime.textContent = fmtClock(m.created_at);
      sys.append(badge, stime);
      frag.append(sys);
      continue;
    }

    const profile = m.sender_profile || (mine ? state.myProfile : state.peerProfile) || null;
    const senderName = mine ? '' : (m.sender_nickname || profile?.nickname || state.peer?.nickname || '');

    const row = document.createElement('div');
    row.className = 'msg-row ' + (mine ? 'mine' : 'other') + (groupStart ? ' group-start' : '') + (groupEnd ? ' group-end' : '');
    row.dataset.id = String(m.id);
    if (m.sender_id) row.dataset.senderId = String(m.sender_id);

    // 카톡식: 상대 말풍선 왼쪽에 원형 프로필(랭킹과 동일) · 연속 발신자는 빈 자리만 유지하고 아바타·닉네임은 묶어서 한 번만
    if (!mine) {
      const av = buildAvatarEl(profile, senderName);
      if (!groupStart) av.classList.add('spacer');
      row.append(av);
    }

    const content = document.createElement('div');
    content.className = 'msg-content';
    if (!mine && groupStart) content.append(buildSenderLine(profile, senderName));

    const wrap = document.createElement('div');
    wrap.className = 'msg-bubble-wrap';
    let bubble;
    if (m.kind === 'transfer') {
      bubble = global ? buildLuckyBubble(m) : buildTransferBubble(m);
    } else if (m.kind === 'emoticon') {
      bubble = renderEmoticonBubble(m.meta || {});
    } else {
      bubble = document.createElement('div');
      bubble.className = 'msg-bubble';
      bubble.textContent = m.body || '';
    }
    wrap.append(bubble);

    if (!global) {
      if (groupEnd || (mine && !m.read_at)) {
        const meta = document.createElement('div');
        meta.className = 'msg-meta';
        if (groupEnd) {
          const time = document.createElement('span');
          time.className = 'msg-time';
          time.textContent = fmtClock(m.created_at);
          meta.append(time);
        }
        if (mine && (!m.read_at || groupEnd)) {
          const read = document.createElement('span');
          if (m.read_at) {
            read.className = 'msg-read read';
            read.textContent = '읽음';
          } else {
            read.className = 'msg-read unread';
            read.textContent = '1';
            read.title = '상대가 아직 읽지 않았어요';
          }
          meta.append(read);
        }
        wrap.append(meta);
      }
    } else if (groupEnd) {
      const meta = document.createElement('div');
      meta.className = 'msg-meta';
      const time = document.createElement('span');
      time.className = 'msg-time';
      time.textContent = fmtClock(m.created_at);
      meta.append(time);
      wrap.append(meta);
    }
    content.append(wrap);
    row.append(content);
    frag.append(row);
  }
  box.append(frag);
  if (stick || nearBottom) box.scrollTop = box.scrollHeight;
}


async function refreshMessages(stickBottom = false, silent = true) {
  if (!state.peer || state.mode !== 'dm' || !hasAuth() || state.msgBusy) return;
  const peerId = state.peer.id;
  state.msgBusy = true;
  try {
    const res = await getLetterMessages(peerId, 100);
    if (!state.peer || state.peer.id !== peerId || state.mode !== 'dm') return;
    if (res.peer_nickname) {
      state.peer.nickname = res.peer_nickname;
      $('chatPeerName').textContent = res.peer_nickname;
    }
    if (res.peer_profile) state.peerProfile = res.peer_profile;
    if (res.my_profile) state.myProfile = res.my_profile;
    if (res.my_nickname) state.myNickname = res.my_nickname;
    if (res.unread_letters != null) state.unreadLetters = Number(res.unread_letters);
    const msgs = Array.isArray(res.messages) ? res.messages : [];
    const profileSig = JSON.stringify(state.peerProfile?.avatar || {});
    const sig = msgs.map(m => `${m.id}:${m.read_at || ''}`).join(',') + '|' + profileSig;
    if (sig !== state.msgSig || stickBottom) {
      state.msgSig = sig;
      state.messages = msgs;
      renderMessages({ stick: stickBottom });
      renderBadges();
    }
    if (Number(res.newly_read || 0) > 0) {
      // 내가 이 대화를 읽으면서 상대 스레드의 안 읽은 수가 0이 됨
      let changed = false;
      for (const t of state.threads) {
        if (t.peer_id === peerId && Number(t.unread || 0) > 0) { t.unread = 0; changed = true; }
      }
      if (changed) renderThreads();
    }
  } catch (e) {
    if (!silent) setChatStatus(chatErrorText(e), true);
  } finally {
    state.msgBusy = false;
  }
}

// 🌐 전체 채팅방 메시지 (최근 100개 · 오래된 순 · 3.5초 폴링)
async function refreshGlobal(stickBottom = false, silent = true) {
  if (state.mode !== 'global' || !hasAuth() || state.globalBusy) return;
  state.globalBusy = true;
  try {
    const res = await getGlobalChatMessages(100);
    if (state.mode !== 'global') return;
    if (res.my_profile) state.myProfile = res.my_profile;
    if (res.my_nickname) state.myNickname = res.my_nickname;
    const msgs = Array.isArray(res.messages) ? res.messages : [];
    state.globalTotal = Number(res.total ?? msgs.length);
    const countEl = $('globalChatCount');
    if (countEl && state.globalTotal > 0) {
      countEl.textContent = state.globalTotal > 999 ? '999+' : String(state.globalTotal);
      countEl.hidden = false;
    }
    const sig = msgs.map(m => `${m.id}:${m.kind}:${m.sender_id}:${(m.body || '').length}:${m.sender_profile?.level ?? ''}:${m.sender_profile?.nickname || ''}:${m.transfer?.claimed_by || ''}:${m.transfer?.claimed_at || ''}:${m.transfer?.claimed_nickname || ''}`).join(',');
    if (sig !== state.globalSig || stickBottom) {
      state.globalSig = sig;
      state.globalMessages = msgs;
      renderMessages({ stick: stickBottom });
    }
  } catch (e) {
    const msg = e?.message || '';
    if (msg === 'LETTERS_DISABLED') {
      state.lettersEnabled = false;
      applyLettersEnabled(false);
      setChatStatus(chatErrorText(e), true);
      return;
    }
    if (!silent) setChatStatus(chatErrorText(e), true);
  } finally {
    state.globalBusy = false;
  }
}

function autosizeInput() {
  const t = $('chatInput');
  if (!t) return;
  t.style.height = 'auto';
  t.style.height = Math.min(t.scrollHeight || 42, 120) + 'px';
}

async function submitMessage() {
  if (state.sendBusy || !state.lettersEnabled) return;
  if (state.mode !== 'global' && !state.peer) return;
  const input = $('chatInput');
  const body = (input?.value || '').trim();
  if (!body) return;
  const isGlobal = state.mode === 'global';
  state.sendBusy = true;
  const btn = $('chatSendBtn');
  if (btn) btn.disabled = true;
  setChatStatus('');
  try {
    if (isGlobal) {
      const res = await sendGlobalChat(body);
      input.value = '';
      input.style.height = '';
      if (res?.message && state.mode === 'global') {
        // 서버가 돌려준 메시지를 먼저 붙여 바로 보이게 하고, 폴링으로 다시 맞춰요.
        state.globalMessages = [...state.globalMessages, res.message];
        state.globalSig = '';
        state.globalTotal = Math.max(state.globalTotal + 1, state.globalMessages.length);
        renderMessages({ stick: true });
      }
      await refreshGlobal(true, true);
      const gbox = $('chatMessages');
      if (gbox) gbox.scrollTop = gbox.scrollHeight;
    } else {
      await sendLetter(state.peer.nickname, body);
      input.value = '';
      input.style.height = '';
      await refreshMessages(false, true);
      // 방금 보낸 메시지는 항상 맨 아래로
      const box = $('chatMessages');
      if (box) box.scrollTop = box.scrollHeight;
      await refreshThreads(true);
    }
  } catch (e) {
    const msg = e?.message || '';
    if (msg === 'LETTERS_DISABLED') await applyLettersEnabled(false);
    setChatStatus(chatErrorText(e), true);
  } finally {
    state.sendBusy = false;
    if (btn) btn.disabled = false;
    input?.focus();
  }
}

/* ---------- 새 편지: 닉네임 검색 ---------- */
async function runRecipientSearch() {
  const input = $('newChatSearch');
  const box = $('newChatResults');
  if (!input || !box) return;
  const q = input.value.trim();
  const seq = ++state.searchSeq;
  try {
    const res = await searchLetterRecipients(q);
    if (seq !== state.searchSeq) return;
    const results = Array.isArray(res.results) ? res.results : [];
    box.replaceChildren();
    if (!results.length) {
      const hint = document.createElement('p');
      hint.className = 'new-chat-hint';
      hint.textContent = '검색된 플레이어가 없어요.';
      box.append(hint);
      return;
    }
    for (const r of results) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'new-chat-result';
      btn.textContent = r.nickname;
      btn.dataset.peerId = r.id;
      btn.addEventListener('click', () => {
        $('newChatBox').hidden = true;
        input.value = '';
        box.replaceChildren();
        openPeer(r.id, r.nickname);
      });
      box.append(btn);
    }
  } catch (e) {
    if (seq !== state.searchSeq) return;
    box.replaceChildren();
    const hint = document.createElement('p');
    hint.className = 'new-chat-hint';
    hint.textContent = chatErrorText(e);
    box.append(hint);
  }
}

/* ---------- 대화창 송금 ---------- */
async function openTransferPanel() {
  if (!state.peer || !state.lettersEnabled) return;
  closeGlobalTransferModal();
  const panel = $('chatTransferPanel');
  panel.hidden = false;
  setStatus($('transferStatus'), '');
  const bal = $('transferBalance');
  bal.textContent = '통장 잔고를 불러오는 중…';
  $('transferAmount').focus();
  try {
    const snap = await getBankState();
    bal.textContent = `보낼 수 있는 금액(통장 잔고): ${fmtSilver(Math.round(Number(snap.balance || 0) * 1000))}`;
  } catch (e) {
    const msg = e?.message || '';
    bal.textContent = msg === 'BANK_AUTH_REQUIRED'
      ? '은행 인증이 필요해요. 은행 페이지에서 비밀번호를 한 번 확인해 주세요.'
      : '잔고를 불러오지 못했어요. ' + transferErrorText(e);
  }
}

function closeTransferPanel() {
  const panel = $('chatTransferPanel');
  if (panel) panel.hidden = true;
  setStatus($('transferStatus'), '');
  state.pendingTransfer = null;
}

async function submitTransfer() {
  if (state.transferBusy || !state.peer) return;
  const statusEl = $('transferStatus');
  const raw = ($('transferAmount').value || '').trim();
  const memo = ($('transferMemo').value || '').trim();
  let silver;
  try {
    silver = coinToSilver(raw);
  } catch {
    setStatus(statusEl, TRANSFER_ERRORS.LETTER_BAD_AMOUNT, true);
    $('transferAmount').focus();
    return;
  }
  if (silver < 1n) {
    setStatus(statusEl, TRANSFER_ERRORS.LETTER_BAD_AMOUNT, true);
    $('transferAmount').focus();
    return;
  }
  if (silver > 2147483647999n) {
    setStatus(statusEl, TRANSFER_ERRORS.LETTER_BAD_AMOUNT, true);
    return;
  }
  const amountStr = silverToCoin(silver);
  // 같은 내용으로 응답 유실 후 재시도할 때는 같은 요청 키를 다시 쓴다(중복 송금 방지).
  const key = JSON.stringify([state.peer.id, amountStr, memo]);
  if (!state.pendingTransfer || state.pendingTransfer.key !== key) {
    if (!confirm(`${state.peer.nickname}님에게 ${money(silver)}을 송금할까요?\n은행 통장 잔고에서 빠져나갑니다.`)) return;
    state.pendingTransfer = { key, id: crypto.randomUUID() };
  }
  state.transferBusy = true;
  const btn = $('transferSubmit');
  if (btn) btn.disabled = true;
  setStatus(statusEl, '송금 처리 중…');
  try {
    await sendLetterTransfer(state.peer.id, amountStr, memo, state.pendingTransfer.id);
    state.pendingTransfer = null;
    $('transferAmount').value = '';
    $('transferMemo').value = '';
    $('chatTransferPanel').hidden = true;
    setStatus(statusEl, '');
    setChatStatus('송금을 완료했어요.');
    await refreshMessages(false, true);
    const box = $('chatMessages');
    if (box) box.scrollTop = box.scrollHeight;
    await refreshThreads(true);
    await loadAlerts({ silent: true });
  } catch (e) {
    const msg = e?.message || '';
    if (msg === 'LETTERS_DISABLED') await applyLettersEnabled(false);
    if (TRANSFER_ERRORS[msg]) state.pendingTransfer = null;
    setStatus(statusEl, transferErrorText(e), true);
  } finally {
    state.transferBusy = false;
    if (btn) btn.disabled = false;
  }
}

/* ---------- 🌐 전체 채팅방: 선착순 1명 송금 봉투 모달 (101번 SQL) ---------- */
async function openGlobalTransferModal() {
  if (!state.lettersEnabled || state.mode !== 'global') return;
  closeTransferPanel();
  const modal = $('globalTransferModal');
  if (!modal) return;
  modal.hidden = false;
  setStatus($('gtmStatus'), '');
  const bal = $('gtmBalance');
  if (bal) bal.textContent = '통장 잔고를 불러오는 중…';
  $('gtmAmount')?.focus();
  try {
    const snap = await getBankState();
    if (bal) bal.textContent = `보낼 수 있는 금액(통장 잔고): ${fmtSilver(Math.round(Number(snap.balance || 0) * 1000))}`;
  } catch (e) {
    const msg = e?.message || '';
    if (bal) {
      bal.textContent = msg === 'BANK_AUTH_REQUIRED'
        ? '은행 인증이 필요해요. 은행 페이지에서 비밀번호를 한 번 확인해 주세요.'
        : '잔고를 불러오지 못했어요. ' + transferErrorText(e);
    }
  }
}

function closeGlobalTransferModal() {
  const modal = $('globalTransferModal');
  if (modal) modal.hidden = true;
  setStatus($('gtmStatus'), '');
}

async function submitGlobalTransfer() {
  if (state.globalTransferBusy || state.mode !== 'global') return;
  const statusEl = $('gtmStatus');
  const raw = ($('gtmAmount')?.value || '').trim();
  const memo = ($('gtmMemo')?.value || '').trim();
  let silver;
  try {
    silver = coinToSilver(raw);
  } catch {
    setStatus(statusEl, TRANSFER_ERRORS.LETTER_BAD_AMOUNT, true);
    $('gtmAmount')?.focus();
    return;
  }
  if (silver < 1n) {
    setStatus(statusEl, TRANSFER_ERRORS.LETTER_BAD_AMOUNT, true);
    $('gtmAmount')?.focus();
    return;
  }
  if (silver > 2147483647999n) {
    setStatus(statusEl, TRANSFER_ERRORS.LETTER_BAD_AMOUNT, true);
    return;
  }
  const amountStr = silverToCoin(silver);
  // 응답 유실 후 재시도 때 같은 요청 키를 다시 써서 중복 봉투 발행을 막는다.
  const key = JSON.stringify([amountStr, memo]);
  if (!state.pendingGlobalTransfer || state.pendingGlobalTransfer.key !== key) {
    if (!confirm(`선착순 1명에게 ${money(silver)}을 보내는 봉투를 보낼까요?\n먼저 클릭한 1명이 받아 가요!`)) return;
    state.pendingGlobalTransfer = { key, id: crypto.randomUUID() };
  }
  state.globalTransferBusy = true;
  const btn = $('gtmSubmit');
  if (btn) btn.disabled = true;
  setStatus(statusEl, '선착순 봉투 보내는 중…');
  try {
    const res = await sendGlobalLuckyTransfer(amountStr, memo, state.pendingGlobalTransfer.id);
    state.pendingGlobalTransfer = null;
    if ($('gtmAmount')) $('gtmAmount').value = '';
    if ($('gtmMemo')) $('gtmMemo').value = '';
    closeGlobalTransferModal();
    if (res?.message && state.mode === 'global') {
      const exists = state.globalMessages.some(x => String(x.id) === String(res.message.id));
      if (!exists) {
        state.globalMessages = [...state.globalMessages, res.message];
        state.globalTotal = Math.max(state.globalTotal + 1, state.globalMessages.length);
      }
      state.globalSig = '';
      renderMessages({ stick: true });
    }
    setChatStatus('선착순 송금 봉투를 보냈어요. 먼저 클릭한 1명이 받아 가요!');
    showToast('💸 선착순 송금 봉투를 보냈어요!', 3800, 'ok');
    await refreshGlobal(true, true);
    const gbox = $('chatMessages');
    if (gbox) gbox.scrollTop = gbox.scrollHeight;
    await loadAlerts({ silent: true });
  } catch (e) {
    const msg = e?.message || '';
    if (msg === 'LETTERS_DISABLED') await applyLettersEnabled(false);
    if (TRANSFER_ERRORS[msg] || msg === 'LETTERS_DISABLED') state.pendingGlobalTransfer = null;
    setStatus(statusEl, transferErrorText(e), true);
  } finally {
    state.globalTransferBusy = false;
    if (btn) btn.disabled = false;
  }
}

/* ---------- 폴링 (3.5초 · 화면 숨김 시 중지) ---------- */
async function pollOnce(fromVisible = false) {
  if (!hasAuth()) return;
  if (document.hidden && !fromVisible) return;
  state.pollTick++;
  if (state.tab === 'chat' && state.lettersEnabled) {
    await refreshThreads(true);
    if (state.mode === 'global') await refreshGlobal(false, true);
    else if (state.peer) await refreshMessages(false, true);
  } else if (state.tab === 'alerts') {
    await loadAlerts({ silent: true });
    if (!state.lettersEnabled && state.pollTick % 4 === 0) await refreshThreads(true);
  }
}

function startPolling() {
  stopPolling();
  state.pollTimer = setInterval(() => { pollOnce().catch(() => {}); }, POLL_MS);
}

function stopPolling() {
  if (state.pollTimer) clearInterval(state.pollTimer);
  state.pollTimer = null;
}

function onVisibilityChange() {
  if (!document.hidden) {
    if (state.tab === 'chat' && state.lettersEnabled) {
      refreshThreads(true);
      if (state.mode === 'global') refreshGlobal(false, true);
      else if (state.peer) refreshMessages(false, true);
    } else {
      loadAlerts({ silent: true });
    }
    refreshBadgeHeader();
  }
}

async function refreshBadgeHeader() {
  if (!hasAuth()) return;
  try {
    const b = await getInboxBadge();
    if (typeof b.letters_enabled === 'boolean') applyLettersEnabled(b.letters_enabled);
    state.unreadNotifications = Number(b.unread_notifications || 0);
    state.unreadLetters = Number(b.unread_letters || 0);
    renderBadges();
  } catch { /* 조용히 넘김 */ }
}

/* ---------- 이벤트 연결 ---------- */
function bindEvents() {
  if (state.bound) return;
  state.bound = true;

  $('tabAlerts')?.addEventListener('click', () => setTab('alerts'));
  $('tabChat')?.addEventListener('click', () => { if (state.lettersEnabled) setTab('chat'); });
  $('alertsRefresh')?.addEventListener('click', () => loadAlerts({ silent: false }));
  $('alertsReadAll')?.addEventListener('click', markAllRead);

  $('newChatBtn')?.addEventListener('click', () => {
    const box = $('newChatBox');
    box.hidden = !box.hidden;
    if (!box.hidden) {
      $('newChatSearch').focus();
      runRecipientSearch();
    }
  });
  let searchTimer = null;
  $('newChatSearch')?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runRecipientSearch, 250);
  });
  $('newChatSearch')?.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      clearTimeout(searchTimer);
      runRecipientSearch();
    }
  });

  $('globalChatCard')?.addEventListener('click', openGlobal);
  $('geminiChatCard')?.addEventListener('click', openGemini);
  $('geminiBack')?.addEventListener('click', closePeer);

  $('chatBack')?.addEventListener('click', closePeer);
  $('chatRefresh')?.addEventListener('click', () => {
    if (state.mode === 'global') refreshGlobal(true, false);
    else if (state.peer) refreshMessages(true, false);
    refreshThreads(true);
  });

  $('chatComposer')?.addEventListener('submit', ev => {
    ev.preventDefault();
    submitMessage();
  });
  $('chatInput')?.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing || ev.keyCode === 229) return;
    // 모바일(터치 기기)에서는 Enter가 보내지 않고 기본 줄바꿈만 하도록 그대로 둔다. 전송은 ➤ 버튼으로만.
    if (isMobileInput()) return;
    ev.preventDefault();
    submitMessage();
  });
  $('chatInput')?.addEventListener('input', autosizeInput);
  window.addEventListener('resize', () => {
    applyInputMode();
    autosizeInput();
  });

  $('chatTransferBtn')?.addEventListener('click', () => {
    if (state.mode === 'global') { openGlobalTransferModal(); return; }
    const panel = $('chatTransferPanel');
    if (panel.hidden) openTransferPanel(); else closeTransferPanel();
  });
  $('gtmClose')?.addEventListener('click', closeGlobalTransferModal);
  $('gtmCancel')?.addEventListener('click', closeGlobalTransferModal);
  $('gtmSubmit')?.addEventListener('click', submitGlobalTransfer);
  $('globalTransferModal')?.addEventListener('click', ev => {
    if (ev.target === $('globalTransferModal')) closeGlobalTransferModal();
  });
  $('gtmAmount')?.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') { ev.preventDefault(); submitGlobalTransfer(); }
  });
  $('gtmMemo')?.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') { ev.preventDefault(); submitGlobalTransfer(); }
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') closeGlobalTransferModal();
  });
  $('transferClose')?.addEventListener('click', closeTransferPanel);
  $('transferCancel')?.addEventListener('click', closeTransferPanel);
  $('transferSubmit')?.addEventListener('click', submitTransfer);
  $('transferAmount')?.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') { ev.preventDefault(); submitTransfer(); }
  });
  $('transferMemo')?.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') { ev.preventDefault(); submitTransfer(); }
  });

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pageshow', () => { if (hasAuth()) onVisibilityChange(); });
  window.addEventListener('pagehide', stopPolling);
}

async function init() {
  if (!hasAuth()) {
    $('loginNotice').hidden = false;
    $('notifApp').hidden = true;
    return;
  }
  $('loginNotice').hidden = true;
  $('notifApp').hidden = false;
  applyInputMode();
  bindEvents();
  initGeminiChat({ getBankToken, isMobileInput });
  await loadAlerts();
  await refreshThreads(true);
  const wanted = new URLSearchParams(location.search).get('tab');
  if (wanted === 'chat' && state.lettersEnabled) setTab('chat');
  else setTab('alerts');
  startPolling();
}

init();

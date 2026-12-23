// 홈 화면 페널티 안내 팝업 (84번 SQL · gemu_my_penalty_status)
//  · 로그인한 계정에 활성 페널티(계좌 정지 / 그린 센터 참가 금지)나 최근 코인·XP 환수 이력이 있으면
//    주식 홍보 팝업보다 먼저 중앙 모달로 안내합니다.
//  · [확인]을 누르면 지금 보인 항목을 localStorage(gemu-penalty-ack-v1)에 기록해 다시 뜨지 않게 합니다.
//    새 페널티(새 환수 기록 · 새 정지/금지 시각)가 추가되면 다시 표시됩니다.
//  · [건의사항 바로가기] → suggestions.html?category=페널티 정정 (카테고리 자동 선택)
import { getSession, getBankToken } from '../game-api.js?v=20261222notif1';
import { getMyPenaltyStatus } from '../game-api.js?v=20261222notif1';
import { getInboxBadge } from '../game-api.js?v=20261222notif1';

const ACK_KEY = 'gemu-penalty-ack-v1';
const $ = id => document.getElementById(id);
const root = document.documentElement;
let currentItems = [];
let checking = false;

function fmtNum(n) {
  return Number(n || 0).toLocaleString('ko-KR');
}

function fmtTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function fmtSilver(silver) {
  const n = Math.max(0, Math.trunc(Number(silver || 0)));
  const c = Math.floor(n / 1000);
  const s = n % 1000;
  if (c && s) return `${fmtNum(c)}코인 ${fmtNum(s)}실버`;
  if (c) return `${fmtNum(c)}코인`;
  return `${fmtNum(s)}실버`;
}

function loadAck() {
  try {
    const a = JSON.parse(localStorage.getItem(ACK_KEY) || 'null');
    return {
      seenLogIds: Array.isArray(a?.seenLogIds) ? a.seenLogIds.map(String) : [],
      dismissed: a?.dismissed && typeof a.dismissed === 'object' ? a.dismissed : {}
    };
  } catch {
    return { seenLogIds: [], dismissed: {} };
  }
}

function saveAck(ack) {
  try {
    ack.seenLogIds = [...new Set(ack.seenLogIds.map(String))].slice(-200);
    localStorage.setItem(ACK_KEY, JSON.stringify(ack));
  } catch { /* 저장할 수 없으면 다음 방문에 다시 안내됩니다. */ }
}

function buildItems(status) {
  const ack = loadAck();
  const seen = new Set(ack.seenLogIds.map(String));
  const profileId = getSession()?.id || 'me';
  const items = [];

  if (status.account_frozen) {
    const key = `status:${profileId}:account_freeze:${status.account_frozen_at || '1'}`;
    if (!ack.dismissed[key]) {
      items.push({
        ackType: 'dismissed', ackId: key,
        sentence: '해당 계정의 계좌(주식 포함)가 정지됐어요.',
        amount: '', reason: status.account_frozen_reason || '', at: status.account_frozen_at
      });
    }
  }

  if (status.casino_banned) {
    const key = `status:${profileId}:casino_ban:${status.casino_banned_at || '1'}`;
    if (!ack.dismissed[key]) {
      items.push({
        ackType: 'dismissed', ackId: key,
        sentence: '해당 계정의 그린 센터 참가가 금지됐어요.',
        amount: '', reason: status.casino_banned_reason || '', at: status.casino_banned_at
      });
    }
  }

  for (const log of status.logs || []) {
    const id = String(log.id);
    if (seen.has(id)) continue;
    if (log.action === 'coin_reclaim') {
      items.push({
        ackType: 'log', ackId: id,
        sentence: '해당 계정의 코인·실버가 환수됐어요.',
        amount: fmtSilver(log.amount_silver), reason: log.reason || '', at: log.created_at
      });
    } else if (log.action === 'xp_reclaim') {
      items.push({
        ackType: 'log', ackId: id,
        sentence: '해당 계정의 XP가 환수됐어요.',
        amount: `${fmtNum(log.amount_xp)} XP`, reason: log.reason || '', at: log.created_at
      });
    }
  }
  return items;
}

function acknowledge() {
  if (!currentItems.length) return;
  const ack = loadAck();
  for (const item of currentItems) {
    if (item.ackType === 'log') ack.seenLogIds.push(String(item.ackId));
    else ack.dismissed[item.ackId] = Date.now();
  }
  saveAck(ack);
}

function notifyStockPromo() {
  window.dispatchEvent(new CustomEvent('gemu-penalty-check-done', { detail: { shown: false } }));
}

function closeNotice() {
  const modal = $('penalty-notice');
  if (!modal || modal.hidden) return;
  acknowledge();
  modal.hidden = true;
  currentItems = [];
  root.dataset.penaltyNotice = 'closed';
  notifyStockPromo();
}

function showNotice(items) {
  const modal = $('penalty-notice');
  const list = $('penalty-notice-list');
  if (!modal || !list) return;
  currentItems = items;
  list.replaceChildren();
  for (const item of items) {
    const li = document.createElement('li');
    li.className = 'penalty-notice-item';
    const strong = document.createElement('strong');
    strong.textContent = item.sentence;
    const meta = document.createElement('small');
    const parts = [];
    if (item.amount) parts.push(`환수량: ${item.amount}`);
    if (item.reason) parts.push(`사유: ${item.reason}`);
    if (item.at) parts.push(fmtTime(item.at));
    meta.textContent = parts.join(' · ');
    li.append(strong, meta);
    list.append(li);
  }
  const go = $('penalty-notice-go');
  if (go) go.href = 'suggestions.html?category=' + encodeURIComponent('페널티 정정');
  root.dataset.penaltyNotice = 'open';
  modal.hidden = false;
}

function miss() {
  root.dataset.penaltyNotice = 'closed';
  notifyStockPromo();
}

async function check() {
  if (checking) return;
  if (!getSession()?.id || !getBankToken()) {
    root.dataset.penaltyNotice = 'closed';
    return;
  }
  checking = true;
  root.dataset.penaltyNotice = 'checking';
  try {
    const status = await getMyPenaltyStatus();
    const items = buildItems(status || {});
    if (items.length) showNotice(items);
    else miss();
  } catch {
    // 은행 인증 만료·SQL 미적용 등은 조용히 넘깁니다.
    miss();
  } finally {
    checking = false;
  }
}

function attach() {
  $('penalty-notice-confirm')?.addEventListener('click', closeNotice);
  $('penalty-notice-go')?.addEventListener('click', () => acknowledge());
  $('penalty-notice-more')?.addEventListener('click', () => acknowledge());
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && $('penalty-notice') && !$('penalty-notice').hidden) {
      closeNotice();
    }
  });
  window.addEventListener('gemu-session-ready', () => {
    if (getSession()?.id && getBankToken()) {
      check();
      refreshBadge();
    }
  });
}

// 홈 우상단 원형 알림 버튼 배지 (96번 SQL · gemu_inbox_badge)
//  · 편지(채팅) 기능이 꺼져 있으면 서버가 알림 수만 합계에 넣어 줍니다.
async function refreshBadge() {
  const badge = $('homeNotifBadge');
  if (!badge) return;
  if (!getSession()?.id || !getBankToken()) {
    badge.hidden = true;
    return;
  }
  try {
    const result = await getInboxBadge();
    const count = Number(result?.total || 0);
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.hidden = count <= 0;
  } catch {
    badge.hidden = true;
  }
}

(function boot() {
  if (!document.getElementById('penalty-notice')) return;
  const logged = !!(getSession()?.id && getBankToken());
  root.dataset.penaltyNotice = logged ? 'checking' : 'closed';
  attach();
  if (logged) {
    check();
    refreshBadge();
  } else {
    refreshBadge();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshBadge(); });
  window.addEventListener('pageshow', () => refreshBadge());
  window.addEventListener('storage', event => {
    if (!event.key || event.key === 'arcade-profile' || event.key === 'gemu-bank-auth-v1') refreshBadge();
  });
  setInterval(() => { if (!document.hidden) refreshBadge(); }, 30000);
})();

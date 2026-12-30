// 아케이드 계정 랭킹: Supabase 서버 정렬/주간 집계, 기존 아바타 렌더러 사용.
// 2026-12-30 '주식왕'(ACX 주간·월간 수익률) 탭 추가 — 기존 주간/전체 XP 랭킹 동작은 그대로 유지.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { getSession, getBankToken } from '../game-api.js?v=20261208bank1';
import { initUI, esc } from '../ui.js';
import { avatarSVG } from '../avatar.js?v=71fix2';

initUI({ measure: false });
const $ = id => document.getElementById(id);
const RING = { 1: 'var(--gold)', 2: 'var(--silver)', 3: 'var(--bronze)' };
let view = 'xp', scope = 'weekly', stockPeriod = 'weekly', page = 1, pages = 1, request = 0, activeController;
const number = v => { try { return BigInt(v).toLocaleString('ko-KR'); } catch { return '—'; } };
const account = v => v == null ? '—' : String(v).padStart(3, '0');
const meta = r => `<span class="rank-meta">계정 #${esc(account(r.account_number))}${r.is_developer ? ' · <span class="rank-role">Developer</span>' : ''}${r.is_tester ? ' · <span class="rank-role">Tester</span>' : ''}${r.is_teacher ? ' · <span class="rank-role">Teacher</span>' : ''}</span>`;
const name = r => `${esc(r.nickname || '닉네임 미정')}${r.me ? ' <span class="me-chip">나</span>' : ''}`;
const level = r => `<span class="rank-level">Lv. ${number(r.level)}</span>`;
const xp = r => `<span class="rank-score">${number(r.xp)} <small>XP</small></span>${scope === 'weekly' ? `<span class="rank-total-xp">누적 ${number(r.total_xp)} XP</span>` : ''}`;
const coins = r => `<span class="rank-coins">${number(r.coins)} <small>코인</small></span>`;
const avatar = (r, size) => avatarSVG(r.avatar, size, { label: '계정 아바타', live: false });
// 주식왕 표시 도우미 (수익률 %, 실버→코인·실버 표기)
const pct = v => { const n = Number(v) || 0; return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`; };
const retCls = v => Number(v) > 0 ? 'sk-pos' : Number(v) < 0 ? 'sk-neg' : 'sk-flat';
const silver = v => {
  try {
    const n = BigInt(Math.round(Number(v) || 0)), a = n < 0n ? -n : n, c = a / 1000n, s = a % 1000n, sign = n < 0n ? '−' : '';
    if (c && s) return `${sign}${c.toLocaleString('ko-KR')}코인 ${s.toLocaleString('ko-KR')}실버`;
    if (c) return `${sign}${c.toLocaleString('ko-KR')}코인`;
    return `${sign}${s.toLocaleString('ko-KR')}실버`;
  } catch { return '—'; }
};
const signedSilver = v => `${Number(v) > 0 ? '+' : ''}${silver(v)}`;

function podiumSlot(r) {
  if (!r) return '<div class="pod empty" aria-hidden="true"></div>';
  return `<div class="pod${r.me ? ' is-mine' : ''}" data-rank="${r.rank}" style="--ring:${RING[r.rank]}">
    <div class="pod-top"><span class="pod-av">${avatar(r,r.rank === 1 ? 92 : 76)}</span>
    <span class="pod-name">${name(r)}</span>${level(r)}${xp(r)}${coins(r)}${meta(r)}</div>
    <div class="pod-block"><span>${number(r.rank)}위</span></div></div>`;
}
function rowHtml(r) {
  return `<li class="rank-row${r.me ? ' is-mine' : ''}" value="${Number(r.rank)}">
    <span class="rr-rank num">${number(r.rank)}</span>${avatar(r,48)}
    <span class="rr-who"><span class="rr-name">${name(r)}</span>${level(r)}${meta(r)}</span>
    <span class="row-stats row-xp">${xp(r)}</span><span class="row-stats row-coins">${coins(r)}</span></li>`;
}
function skPodiumSlot(r) {
  if (!r) return '<div class="pod empty" aria-hidden="true"></div>';
  return `<div class="pod sk-pod${r.me ? ' is-mine' : ''}" data-rank="${r.rank}" style="--ring:${RING[r.rank]}">
    <div class="pod-top"><span class="pod-av">${avatar(r,r.rank === 1 ? 92 : 76)}</span>
    <span class="pod-name">${name(r)}</span>
    <span class="sk-return ${retCls(r.return_pct)}">${pct(r.return_pct)}</span>
    <span class="sk-sub">수익금 <b>${signedSilver(r.profit)}</b></span>
    <span class="sk-sub">평가자산 <b>${silver(r.assets)}</b></span>
    ${meta(r)}</div>
    <div class="pod-block"><span>${number(r.rank)}위</span></div></div>`;
}
function skRowHtml(r) {
  return `<li class="rank-row sk-row${r.me ? ' is-mine' : ''}" value="${Number(r.rank)}">
    <span class="rr-rank num">${number(r.rank)}</span>${avatar(r,48)}
    <span class="rr-who"><span class="rr-name">${name(r)}</span>${meta(r)}</span>
    <span class="sk-stats">
      <span class="sk-stat"><small>수익률</small><strong class="sk-return ${retCls(r.return_pct)}">${pct(r.return_pct)}</strong></span>
      <span class="sk-stat"><small>수익금</small><strong>${signedSilver(r.profit)}</strong></span>
      <span class="sk-stat"><small>평가자산</small><strong>${silver(r.assets)}</strong></span>
    </span></li>`;
}
function showStatus(text, login = false) {
  $('rank-status').textContent = text; $('rank-status').hidden = !text; $('login-link').hidden = !login;
}
function clearResults() {
  $('podium').replaceChildren(); $('rows').replaceChildren();
  $('podium').hidden = $('rows').hidden = $('pager').hidden = true;
  $('my-rank').textContent = $('total-count').textContent = '—';
  $('period').textContent = ''; $('first-week').hidden = true;
}
const kstDate = new Intl.DateTimeFormat('ko-KR', { timeZone:'Asia/Seoul', year:'numeric', month:'numeric', day:'numeric' });
const dateLabel = s => kstDate.format(new Date(`${s}T00:00:00+09:00`));
function syncTabs() {
  $('weekly').setAttribute('aria-pressed', String(view === 'xp' && scope === 'weekly'));
  $('all').setAttribute('aria-pressed', String(view === 'xp' && scope === 'all'));
  $('stock-king').setAttribute('aria-pressed', String(view === 'stock'));
  $('stock-period').hidden = view !== 'stock';
  $('sk-weekly').setAttribute('aria-pressed', String(stockPeriod === 'weekly'));
  $('sk-monthly').setAttribute('aria-pressed', String(stockPeriod === 'monthly'));
  $('count-label').textContent = view === 'stock' ? '참여 계정' : '전체 계정';
  if (view === 'stock') {
    const when = stockPeriod === 'weekly' ? '이번 주(월요일 00:00~)' : '이번 달(1일 00:00~)';
    $('criteria').textContent = `${when} 주식 수익률 순 · (현재 평가자산 + 매도대금 + 배당 − 기간 시작 평가자산 − 매수금액) ÷ (기간 시작 평가자산 + 매수금액) × 100 · 한국 시간`;
  } else {
    $('criteria').textContent = scope === 'weekly' ? '이번 주 XP 순증가량 → 현재 보유 코인 · 월요일 00:00 갱신 (한국 시간)' : '누적 XP → 현재 보유 코인 · 모두 같으면 계정 번호순';
  }
}
function render(data) {
  page = Number(data.page); pages = Number(data.pages);
  $('my-rank').textContent = data.my_rank == null ? '—' : `${number(data.my_rank)}위`;
  $('total-count').textContent = `${number(data.count)}명`;
  $('period').textContent = scope === 'weekly' ? `${dateLabel(data.week_start)} ~ ${dateLabel(data.week_end)}` : '가입 이후 누적 XP 기준';
  const start = new Date(data.started_at), week = new Date(`${data.week_start}T00:00:00+09:00`);
  $('first-week').hidden = scope !== 'weekly' || !(start > week);
  if (!$('first-week').hidden) $('first-week').textContent = `첫 주는 ${kstDate.format(start)} 랭킹 도입 시점 이후의 XP만 집계합니다.`;
  const rows = Array.isArray(data.rows) ? data.rows : [];
  const top = page === 1 ? rows.slice(0,3) : [];
  const rest = page === 1 ? rows.slice(3) : rows;
  $('podium').innerHTML = top.length ? podiumSlot(top[1]) + podiumSlot(top[0]) + podiumSlot(top[2]) : '';
  $('podium').hidden = !top.length;
  $('rows').innerHTML = rest.map(rowHtml).join(''); $('rows').hidden = !rest.length;
  $('pager').hidden = pages <= 1; $('page-label').textContent = `${page} / ${pages} 페이지`;
  $('prev').disabled = page <= 1; $('next').disabled = page >= pages;
  showStatus(rows.length ? '' : '표시할 계정이 없습니다.');
}
function renderStock(data) {
  page = Number(data.page); pages = Number(data.pages);
  $('my-rank').textContent = data.my_rank == null ? '—' : `${number(data.my_rank)}위`;
  $('total-count').textContent = `${number(data.count)}명`;
  $('period').textContent = `${dateLabel(data.period_start)} 00:00 ~ 현재 (한국 시간)`;
  $('first-week').hidden = true;
  const rows = Array.isArray(data.rows) ? data.rows : [];
  const top = page === 1 ? rows.slice(0,3) : [];
  const rest = page === 1 ? rows.slice(3) : rows;
  $('podium').innerHTML = top.length ? skPodiumSlot(top[1]) + skPodiumSlot(top[0]) + skPodiumSlot(top[2]) : '';
  $('podium').hidden = !top.length;
  $('rows').innerHTML = rest.map(skRowHtml).join(''); $('rows').hidden = !rest.length;
  $('pager').hidden = pages <= 1; $('page-label').textContent = `${page} / ${pages} 페이지`;
  $('prev').disabled = page <= 1; $('next').disabled = page >= pages;
  showStatus(rows.length ? '' : '이 기간에 주식 보유·거래가 있는 계정이 없습니다.');
}
async function load() {
  const id = ++request;
  activeController?.abort();
  activeController = new AbortController();
  clearResults();
  syncTabs();
  const token = getBankToken();
  if (!getSession()?.id || !token) { $('refresh').disabled = false; showStatus('랭킹을 보려면 로그인해 주세요.', true); return; }
  showStatus('랭킹을 불러오는 중…'); $('refresh').disabled = true;
  const stock = view === 'stock';
  const rpc = stock ? 'get_arcade_stock_king_rank_20261230' : 'get_arcade_rank_20261209';
  const body = stock ? { p_token: token, p_period: stockPeriod, p_page: page } : { p_token: token, p_scope: scope, p_page: page };
  try {
    const response = await fetch(`${SUPABASE_URL.replace(/\/$/,'')}/rest/v1/rpc/${rpc}`, {
      method: 'POST', signal: activeController.signal,
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => null);
    if (id !== request) return;
    if (!response.ok || !data?.ok) throw new Error(data?.message || data?.code || 'RANK_LOAD_FAILED');
    if (stock) renderStock(data); else render(data);
  } catch (e) {
    if (id !== request || e.name === 'AbortError') return;
    const msg = String(e.message || '');
    if (stock && /get_arcade_stock_king_rank_20261230|PGRST202/i.test(msg)) showStatus('주식왕 랭킹 DB 패치(113번 SQL)를 먼저 적용해 주세요.');
    else if (!stock && /get_arcade_rank_20261209/i.test(msg)) showStatus('랭킹 DB 패치(57번 SQL)를 먼저 적용해 주세요.');
    else if (/AUTH_REQUIRED|SESSION|BANK_AUTH/i.test(msg)) showStatus('로그인 세션이 만료되었습니다. 홈에서 다시 로그인해 주세요.', true);
    else if (/RANK_BAD_PERIOD/.test(msg)) showStatus('주식왕 랭킹 기간 값이 올바르지 않습니다.');
    else showStatus('랭킹을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.');
    console.error('랭킹 조회 오류:', e);
  } finally { if (id === request) $('refresh').disabled = false; }
}
$('weekly').addEventListener('click', () => { if (view !== 'xp' || scope !== 'weekly') { view = 'xp'; scope = 'weekly'; page = 1; load(); } });
$('all').addEventListener('click', () => { if (view !== 'xp' || scope !== 'all') { view = 'xp'; scope = 'all'; page = 1; load(); } });
$('stock-king').addEventListener('click', () => { if (view !== 'stock') { view = 'stock'; page = 1; load(); } });
$('sk-weekly').addEventListener('click', () => { if (stockPeriod !== 'weekly') { stockPeriod = 'weekly'; page = 1; load(); } });
$('sk-monthly').addEventListener('click', () => { if (stockPeriod !== 'monthly') { stockPeriod = 'monthly'; page = 1; load(); } });
$('refresh').addEventListener('click',load);
$('prev').addEventListener('click',() => { if(page>1){page--;load();} });
$('next').addEventListener('click',() => { if(page<pages){page++;load();} });
load();

// 아케이드 계정 랭킹: Supabase 서버 정렬/주간 집계, 기존 아바타 렌더러 사용.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { getSession, getBankToken } from '../game-api.js?v=20261208bank1';
import { initUI, esc } from '../ui.js';
import { avatarSVG } from '../avatar.js?v=71fix2';

initUI({ measure: false });
const $ = id => document.getElementById(id);
const RING = { 1: 'var(--gold)', 2: 'var(--silver)', 3: 'var(--bronze)' };
let scope = 'weekly', page = 1, pages = 1, request = 0, activeController;
const number = v => { try { return BigInt(v).toLocaleString('ko-KR'); } catch { return '—'; } };
const account = v => v == null ? '—' : String(v).padStart(3, '0');
const meta = r => `<span class="rank-meta">계정 #${esc(account(r.account_number))}${r.is_developer ? ' · <span class="rank-role">Developer</span>' : ''}${r.is_tester ? ' · <span class="rank-role">Tester</span>' : ''}${r.is_teacher ? ' · <span class="rank-role">Teacher</span>' : ''}</span>`;
const name = r => `${esc(r.nickname || '닉네임 미정')}${r.me ? ' <span class="me-chip">나</span>' : ''}`;
const level = r => `<span class="rank-level">Lv. ${number(r.level)}</span>`;
const xp = r => `<span class="rank-score">${number(r.xp)} <small>XP</small></span>${scope === 'weekly' ? `<span class="rank-total-xp">누적 ${number(r.total_xp)} XP</span>` : ''}`;
const coins = r => `<span class="rank-coins">${number(r.coins)} <small>코인</small></span>`;
const avatar = (r, size) => avatarSVG(r.avatar, size, { label: '계정 아바타', live: false });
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
async function load() {
  const id = ++request;
  activeController?.abort();
  activeController = new AbortController();
  clearResults();
  $('weekly').setAttribute('aria-pressed', String(scope === 'weekly'));
  $('all').setAttribute('aria-pressed', String(scope === 'all'));
  $('criteria').textContent = scope === 'weekly' ? '이번 주 XP 순증가량 → 현재 보유 코인 · 월요일 00:00 갱신 (한국 시간)' : '누적 XP → 현재 보유 코인 · 모두 같으면 계정 번호순';
  const token = getBankToken();
  if (!getSession()?.id || !token) { $('refresh').disabled = false; showStatus('랭킹을 보려면 로그인해 주세요.', true); return; }
  showStatus('랭킹을 불러오는 중…'); $('refresh').disabled = true;
  try {
    const response = await fetch(`${SUPABASE_URL.replace(/\/$/,'')}/rest/v1/rpc/get_arcade_rank_20261209`, {
      method: 'POST', signal: activeController.signal,
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: token, p_scope: scope, p_page: page })
    });
    const data = await response.json().catch(() => null);
    if (id !== request) return;
    if (!response.ok || !data?.ok) throw new Error(data?.message || data?.code || 'RANK_LOAD_FAILED');
    render(data);
  } catch (e) {
    if (id !== request || e.name === 'AbortError') return;
    const msg = String(e.message || '');
    if (/AUTH_REQUIRED|TOKEN|SESSION/i.test(msg)) showStatus('로그인 세션이 만료되었습니다. 홈에서 다시 로그인해 주세요.', true);
    else if (/get_arcade_rank_20261209|PGRST202/i.test(msg)) showStatus('랭킹 DB 패치(57번 SQL)를 먼저 적용해 주세요.');
    else showStatus('랭킹을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.');
    console.error('랭킹 조회 오류:', e);
  } finally { if (id === request) $('refresh').disabled = false; }
}
for (const key of ['weekly','all']) $(key).addEventListener('click', () => { if (scope !== key) { scope = key; page = 1; load(); } });
$('refresh').addEventListener('click',load);
$('prev').addEventListener('click',() => { if(page>1){page--;load();} });
$('next').addEventListener('click',() => { if(page<pages){page++;load();} });
load();

// 92번 SQL: 개발자 팝업 광고 관리 페이지 (developer/popup-ads.html)
//  · 개발자(game_profiles.is_developer)만 접근 — 아니면 #denied, 서버 RPC도 POPUP_AD_DEV_ONLY 로 거부.
//  · 등록/수정·활성 토글·삭제·숨김 초기화(bump_hide_ver)·일반/테스터 이상 미리보기.
//  · 광고 문구는 textContent 로만 그리고, URL 은 dynamic-promos.js 의 safeAdUrl 로 한 번 더 검사한다.
import {
  getSession, clearSession, getBankToken, saveBankToken, loginAccount, saveSession,
  devListPopupAds, devSavePopupAd, devTogglePopupAd, devDeletePopupAd
} from '../game-api.js?v=20261222popupads1';
import {
  openAdPreview, closeAdPreview, POPUP_THEMES, safeAdUrl
} from './dynamic-promos.js?v=20261222popupads1';

// 개발자 센터(developer-center.js)와 같은 기준: authVersion 2 + is_developer === true
function isDeveloperAccount(profile) {
  return Boolean(profile && profile.authVersion === 2 && profile.is_developer === true);
}

const $ = id => document.getElementById(id);
const PAGE_LABELS = { home: '홈', casino: '카지노', stock: '증권', bank: '은행' };
const THEME_LABELS = { blue: '파랑', gray: '회색', dark: '다크', green: '초록', amber: '노랑', red: '빨강' };
const HIDE_LABELS = { none: '닫기만', day: '하루 안 보기', always: '다시 보지 않기' };
const MEDIA_LABELS = { none: '없음', image: '이미지', video: '영상' };
const PAGES = ['home', 'casino', 'stock', 'bank'];
const PAGE_INPUT = { home: 'pageHome', casino: 'pageCasino', stock: 'pageStock', bank: 'pageBank' };

const denied = $('denied');
const content = $('content');
const bankUnlock = $('bankUnlock');
const workspace = $('workspace');
const logoutBtn = $('logout');
const listEl = $('adList');
const listEmpty = $('listEmpty');
const statusEl = $('status');
const formStatus = $('formStatus');
const unlockStatus = $('unlockStatus');

let ads = [];
let listPrivileged = false;
let busy = false;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function setStatus(text) { if (statusEl) statusEl.textContent = text || ''; }
function showFormStatus(text, isError) {
  if (!formStatus) return;
  formStatus.textContent = text || '';
  formStatus.dataset.error = isError ? '1' : '0';
}

function errText(e) {
  const m = String(e?.message || '');
  if (m.includes('BANK_AUTH_REQUIRED')) return '은행 인증이 필요합니다. 계정 비밀번호로 다시 인증해 주세요.';
  if (m.includes('POPUP_AD_DEV_ONLY')) return '개발자 권한이 없습니다.';
  if (m.includes('POPUP_AD_BAD_URL')) return 'URL은 https://, http:// 또는 assets/…, ./…, /… 형식만 사용할 수 있습니다. (javascript: 등 불가)';
  if (m.includes('POPUP_AD_BAD_PAGES')) return '노출 페이지를 홈·카지노·증권·은행 중 하나 이상 선택해 주세요.';
  if (m.includes('POPUP_AD_TITLE_REQUIRED')) return '제목을 입력해 주세요.';
  if (m.includes('POPUP_AD_BAD_PERIOD')) return '게시 종료 시각은 시작 시각보다 늦어야 합니다.';
  if (m.includes('POPUP_AD_MEDIA_URL_REQUIRED')) return '이미지·영상 미디어를 선택하면 미디어 URL이 필요합니다.';
  if (m.includes('POPUP_AD_NOT_FOUND')) return '이미 삭제된 광고입니다. 목록을 새로고침했습니다.';
  if (m.includes('POPUP_AD_BAD_')) return '입력값을 확인해 주세요.';
  return '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

function showUnlock(message) {
  workspace.hidden = true;
  bankUnlock.hidden = false;
  unlockStatus.textContent = message || '';
}

function handleError(e, where) {
  const m = String(e?.message || '');
  if (m.includes('BANK_AUTH_REQUIRED')) {
    saveBankToken(null, null);
    showUnlock('은행 인증이 필요합니다. 계정 비밀번호로 다시 인증해 주세요.');
    return;
  }
  if (m.includes('POPUP_AD_DEV_ONLY')) {
    content.hidden = true;
    denied.hidden = false;
    return;
  }
  if (m.includes('POPUP_AD_NOT_FOUND')) loadList({ silent: true });
  const text = errText(e);
  if (where === 'form') showFormStatus(text, true);
  else setStatus(text);
}

/* ---------- 날짜: 한국 시간(KST) 입력 ↔ ISO ---------- */
function kstInputToIso(v) {
  const s = String(v || '').trim();
  if (!s) return null;
  const d = new Date(s.length === 16 ? `${s}:00+09:00` : `${s}+09:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function isoToKstInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = {};
  for (const part of new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false
  }).formatToParts(d)) p[part.type] = part.value;
  const hour = p.hour === '24' ? '00' : p.hour;
  return `${p.year}-${p.month}-${p.day}T${hour}:${p.minute}`;
}

function fmtKst(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleString('ko-KR', {
      timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    });
  } catch { return String(iso); }
}

function periodText(ad) {
  if (!ad.start_at && !ad.end_at) return '상시';
  const s = ad.start_at ? fmtKst(ad.start_at) : '지금부터';
  const e = ad.end_at ? fmtKst(ad.end_at) : '종료 없음';
  return `${s} ~ ${e}`;
}

/* ---------- 목록 렌더 ---------- */
function buildAdCard(ad) {
  const card = el('article', 'pa-ad');
  card.dataset.id = ad.id;

  const head = el('div', 'pa-ad-head');
  const titleWrap = el('div', 'pa-ad-title-wrap');
  titleWrap.append(
    el('h3', 'pa-ad-title', ad.title),
    el('span', `pa-theme-badge pa-theme-${ad.theme || 'blue'}`, THEME_LABELS[ad.theme] || ad.theme || '파랑')
  );
  const toggle = el('label', 'pa-toggle');
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = ad.active === true;
  cb.setAttribute('aria-label', `${ad.title} 활성 상태`);
  const toggleText = el('span', '', ad.active === true ? '활성' : '비활성');
  cb.addEventListener('change', () => toggleActive(ad, cb, toggleText));
  toggle.append(cb, toggleText);
  head.append(titleWrap, toggle);

  const pages = Array.isArray(ad.pages) ? ad.pages.map(p => PAGE_LABELS[p] || p).join(', ') : '';
  const meta1 = el('p', 'pa-ad-meta', `노출 페이지: ${pages || '—'} · 우선순위 ${ad.priority} · 테마 ${THEME_LABELS[ad.theme] || ad.theme || 'blue'}`);
  const meta2 = el('p', 'pa-ad-meta', `기간: ${periodText(ad)} · 닫기 모드: ${HIDE_LABELS[ad.hide_mode] || ad.hide_mode || '하루 안 보기'} · 미디어: ${MEDIA_LABELS[ad.media_type] || ad.media_type || '없음'}`);
  const darkText = ad.is_dark_pattern === true
    ? `사용 · 시청 ${Number(ad.watch_seconds) || 0}초 · 테스터 이상 예외 ${ad.skip_for_privileged === false ? '꺼짐' : '켜짐'}${ad.trap_url ? ' · 함정 URL 있음' : ''}`
    : '사용 안 함';
  const meta3 = el('p', 'pa-ad-meta', `다크 패턴: ${darkText} · 숨김 키 v${Number(ad.hide_key_ver) || 1}`);

  const actions = el('div', 'pa-ad-actions');
  const editBtn = el('button', 'btn btn-line', '수정');
  editBtn.type = 'button';
  editBtn.addEventListener('click', () => {
    fillForm(ad);
    $('formCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    try { $('title').focus({ preventScroll: true }); } catch { /* noop */ }
  });
  const previewBtn = el('button', 'btn btn-line', '미리보기');
  previewBtn.type = 'button';
  previewBtn.addEventListener('click', () => {
    try { openAdPreview(ad, { privileged: false }); } catch { setStatus('미리보기를 열지 못했습니다.'); }
  });
  const resetHideBtn = el('button', 'btn btn-line', '숨김 초기화');
  resetHideBtn.type = 'button';
  resetHideBtn.addEventListener('click', () => resetHide(ad));
  const delBtn = el('button', 'btn btn-line pa-danger', '삭제');
  delBtn.type = 'button';
  delBtn.addEventListener('click', () => deleteAd(ad));
  actions.append(editBtn, previewBtn, resetHideBtn, delBtn);

  card.append(head, meta1, meta2, meta3, actions);
  return card;
}

function renderList() {
  listEl.replaceChildren();
  listEmpty.hidden = ads.length > 0;
  for (const ad of ads) listEl.append(buildAdCard(ad));
}

/* ---------- RPC 동작 ---------- */
async function loadList(opts = {}) {
  try {
    const res = await devListPopupAds();
    ads = Array.isArray(res.ads) ? res.ads : [];
    listPrivileged = res.is_tester_or_above === true;
    renderList();
    bankUnlock.hidden = true;
    workspace.hidden = false;
    if (!opts.silent) setStatus(`팝업 광고 ${ads.length}건을 불러왔습니다.`);
  } catch (e) {
    handleError(e, 'global');
  }
}

function adToPayload(ad) {
  return {
    id: ad.id,
    title: ad.title,
    badge: ad.badge || '',
    subtitle: ad.subtitle || '',
    bullets: Array.isArray(ad.bullets) ? ad.bullets : [],
    theme: ad.theme || 'blue',
    media_type: ad.media_type || 'none',
    media_url: ad.media_url || '',
    cta_label: ad.cta_label || '',
    cta_url: ad.cta_url || '',
    pages: Array.isArray(ad.pages) ? ad.pages : ['home'],
    priority: Number.isFinite(Number(ad.priority)) ? Number(ad.priority) : 15,
    hide_mode: ad.hide_mode || 'day',
    active: ad.active !== false,
    start_at: ad.start_at || null,
    end_at: ad.end_at || null,
    is_dark_pattern: ad.is_dark_pattern === true,
    trap_url: ad.trap_url || '',
    watch_seconds: Number(ad.watch_seconds) || 0,
    skip_for_privileged: ad.skip_for_privileged !== false
  };
}

async function toggleActive(ad, cb, toggleText) {
  if (busy) { cb.checked = !cb.checked; return; }
  busy = true;
  cb.disabled = true;
  const next = cb.checked;
  try {
    const res = await devTogglePopupAd(ad.id, next);
    if (res?.ad) Object.assign(ad, res.ad);
    if (toggleText) toggleText.textContent = ad.active === true ? '활성' : '비활성';
    setStatus(`‘${ad.title}’을(를) ${ad.active === true ? '활성' : '비활성'}로 바꿨습니다.`);
  } catch (e) {
    cb.checked = !next;
    handleError(e, 'global');
  } finally {
    cb.disabled = false;
    busy = false;
  }
}

async function resetHide(ad) {
  if (busy) return;
  busy = true;
  try {
    const payload = adToPayload(ad);
    payload.bump_hide_ver = true;
    const res = await devSavePopupAd(payload);
    if (res?.ad) {
      Object.assign(ad, res.ad);
      renderList();
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.startsWith(`gemu-ad-hide-${ad.id}-`)) localStorage.removeItem(k);
        }
      } catch { /* noop */ }
      setStatus(`‘${ad.title}’ 숨김 기록을 초기화했습니다. (숨김 키 v${ad.hide_key_ver})`);
    }
  } catch (e) {
    handleError(e, 'global');
  } finally {
    busy = false;
  }
}

async function deleteAd(ad) {
  if (busy) return;
  if (!confirm(`‘${ad.title}’ 팝업 광고를 삭제할까요? 되돌릴 수 없습니다.`)) return;
  busy = true;
  try {
    await devDeletePopupAd(ad.id);
    ads = ads.filter(x => x.id !== ad.id);
    renderList();
    if ($('adId').value === ad.id) resetForm();
    setStatus(`‘${ad.title}’ 광고를 삭제했습니다.`);
  } catch (e) {
    handleError(e, 'global');
  } finally {
    busy = false;
  }
}

/* ---------- 폼 ---------- */
function resetForm() {
  $('adId').value = '';
  $('title').value = '';
  $('badge').value = '';
  $('subtitle').value = '';
  $('bullets').value = '';
  $('theme').value = 'blue';
  $('priority').value = '15';
  $('mediaType').value = 'none';
  $('mediaUrl').value = '';
  $('ctaLabel').value = '';
  $('ctaUrl').value = '';
  for (const p of PAGES) $(PAGE_INPUT[p]).checked = p === 'home';
  $('hideMode').value = 'day';
  $('active').checked = true;
  $('startAt').value = '';
  $('endAt').value = '';
  $('isDarkPattern').checked = false;
  $('trapUrl').value = '';
  $('watchSeconds').value = '0';
  $('skipForPrivileged').checked = true;
  $('formTitle').textContent = '새 광고 등록';
  $('saveBtn').textContent = '광고 저장';
  showFormStatus('', false);
}

function fillForm(ad) {
  $('adId').value = ad.id || '';
  $('title').value = ad.title || '';
  $('badge').value = ad.badge || '';
  $('subtitle').value = ad.subtitle || '';
  $('bullets').value = Array.isArray(ad.bullets) ? ad.bullets.join('\n') : '';
  $('theme').value = POPUP_THEMES.includes(ad.theme) ? ad.theme : 'blue';
  $('priority').value = Number.isFinite(Number(ad.priority)) ? Number(ad.priority) : 15;
  $('mediaType').value = ['none', 'image', 'video'].includes(ad.media_type) ? ad.media_type : 'none';
  $('mediaUrl').value = ad.media_url || '';
  $('ctaLabel').value = ad.cta_label || '';
  $('ctaUrl').value = ad.cta_url || '';
  const pages = Array.isArray(ad.pages) ? ad.pages : ['home'];
  for (const p of PAGES) $(PAGE_INPUT[p]).checked = pages.includes(p);
  $('hideMode').value = ['none', 'day', 'always'].includes(ad.hide_mode) ? ad.hide_mode : 'day';
  $('active').checked = ad.active !== false;
  $('startAt').value = isoToKstInput(ad.start_at);
  $('endAt').value = isoToKstInput(ad.end_at);
  $('isDarkPattern').checked = ad.is_dark_pattern === true;
  $('trapUrl').value = ad.trap_url || '';
  $('watchSeconds').value = Number.isFinite(Number(ad.watch_seconds)) ? Number(ad.watch_seconds) : 0;
  $('skipForPrivileged').checked = ad.skip_for_privileged !== false;
  $('formTitle').textContent = '광고 수정';
  $('saveBtn').textContent = '수정 저장';
  showFormStatus('', false);
}

function numOr(raw, fallback) {
  if (raw === '' || raw === null || raw === undefined) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : NaN;
}

function collectPayload() {
  const pages = PAGES.filter(p => $(PAGE_INPUT[p]).checked);
  const id = $('adId').value.trim();
  const bullets = $('bullets').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 12);
  const payload = {
    title: $('title').value.trim(),
    badge: $('badge').value.trim(),
    subtitle: $('subtitle').value.trim(),
    bullets,
    theme: $('theme').value,
    media_type: $('mediaType').value,
    media_url: $('mediaUrl').value.trim(),
    cta_label: $('ctaLabel').value.trim(),
    cta_url: $('ctaUrl').value.trim(),
    pages,
    priority: numOr($('priority').value, 15),
    hide_mode: $('hideMode').value,
    active: $('active').checked,
    start_at: kstInputToIso($('startAt').value),
    end_at: kstInputToIso($('endAt').value),
    is_dark_pattern: $('isDarkPattern').checked,
    trap_url: $('trapUrl').value.trim(),
    watch_seconds: numOr($('watchSeconds').value, 0),
    skip_for_privileged: $('skipForPrivileged').checked
  };
  if (id) payload.id = id;
  return payload;
}

function clientValidate(p) {
  if (!p.title) return '제목을 입력해 주세요.';
  if (p.title.length > 120) return '제목은 120자 이하로 입력해 주세요.';
  if (p.badge.length > 80) return '배지는 80자 이하로 입력해 주세요.';
  if (p.subtitle.length > 300) return '부제는 300자 이하로 입력해 주세요.';
  if (!Number.isInteger(p.priority) || p.priority < -1000 || p.priority > 1000) return '우선순위는 -1000~1000 사이 정수여야 합니다.';
  if (!p.pages || p.pages.length === 0) return '노출 페이지를 하나 이상 선택해 주세요.';
  if (!Number.isInteger(p.watch_seconds) || p.watch_seconds < 0 || p.watch_seconds > 600) return '시청 시간은 0~600초 사이 정수여야 합니다.';
  if (p.start_at && p.end_at && new Date(p.end_at) <= new Date(p.start_at)) return '게시 종료 시각은 시작 시각보다 늦어야 합니다.';
  if (p.media_url && !safeAdUrl(p.media_url)) return '미디어 URL은 https://, http:// 또는 assets/…, ./…, /… 형식만 사용할 수 있습니다.';
  if (p.media_type !== 'none' && !safeAdUrl(p.media_url)) return '이미지·영상 미디어를 선택하면 미디어 URL이 필요합니다.';
  if (p.cta_url && !safeAdUrl(p.cta_url)) return 'CTA 버튼 링크는 https://, http:// 또는 assets/…, ./…, /… 형식만 사용할 수 있습니다.';
  if (p.trap_url && !safeAdUrl(p.trap_url)) return '함정 URL은 https://, http:// 또는 assets/…, ./…, /… 형식만 사용할 수 있습니다.';
  return '';
}

function setFormBusy(on) {
  for (const b of $('adForm').querySelectorAll('button[type="submit"], #previewNormal, #previewPrivileged, #resetBtn')) {
    b.disabled = !!on;
  }
}

function previewAs(privileged) {
  if (busy) return;
  const payload = collectPayload();
  const problem = clientValidate(payload);
  if (problem) { showFormStatus(problem, true); return; }
  showFormStatus(privileged
    ? '테스터 이상 화면으로 미리보기 중… (미리보기에서는 함정 링크로 이동하지 않습니다)'
    : '일반 사용자 화면으로 미리보기 중… (미리보기에서는 함정 링크로 이동하지 않습니다)', false);
  try {
    openAdPreview(payload, { privileged });
  } catch {
    showFormStatus('미리보기를 열지 못했습니다.', true);
  }
}

/* ---------- 이벤트 ---------- */
$('adForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (busy) return;
  const payload = collectPayload();
  const problem = clientValidate(payload);
  if (problem) { showFormStatus(problem, true); return; }
  busy = true;
  setFormBusy(true);
  showFormStatus('저장 중…', false);
  try {
    const res = await devSavePopupAd(payload);
    const saved = res.ad;
    await loadList({ silent: true });
    fillForm(saved);
    showFormStatus(res.created ? '새 팝업 광고를 등록했습니다.' : '수정 내용을 저장했습니다.', false);
    setStatus(res.created ? `‘${saved.title}’ 등록 완료` : `‘${saved.title}’ 수정 완료`);
  } catch (err) {
    handleError(err, 'form');
  } finally {
    busy = false;
    setFormBusy(false);
  }
});

$('previewNormal').addEventListener('click', () => previewAs(false));
$('previewPrivileged').addEventListener('click', () => previewAs(true));
$('resetBtn').addEventListener('click', () => {
  closeAdPreview();
  resetForm();
  $('title').focus();
});
$('newAd').addEventListener('click', () => {
  closeAdPreview();
  resetForm();
  $('formCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  try { $('title').focus({ preventScroll: true }); } catch { /* noop */ }
});
$('reload').addEventListener('click', () => { if (!busy) loadList(); });

$('unlockForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (busy) return;
  const profile = getSession();
  if (!isDeveloperAccount(profile)) { content.hidden = true; denied.hidden = false; return; }
  const pw = $('unlockPassword').value;
  $('unlockPassword').value = '';
  busy = true;
  unlockStatus.textContent = '인증 중…';
  try {
    const r = await loginAccount(profile.nickname, pw);
    if (r.profile?.id !== profile.id || r.profile?.is_developer !== true) throw new Error('POPUP_AD_DEV_ONLY');
    saveSession({ ...profile, ...r.profile, authVersion: 2 });
    saveBankToken(profile.id, r.bank_token);
    unlockStatus.textContent = '';
    await loadList();
  } catch (err) {
    unlockStatus.textContent = errText(err);
  } finally {
    busy = false;
  }
});

logoutBtn?.addEventListener('click', () => {
  closeAdPreview();
  clearSession();
  location.replace('../index.html');
});

/* ---------- 시작 ---------- */
function init() {
  const profile = getSession();
  if (!isDeveloperAccount(profile)) {
    denied.hidden = false;
    content.hidden = true;
    if (logoutBtn) logoutBtn.hidden = true;
    return;
  }
  denied.hidden = true;
  content.hidden = false;
  if (logoutBtn) logoutBtn.hidden = false;
  if (!getBankToken()) {
    showUnlock('팝업 광고를 관리하려면 계정 비밀번호로 다시 인증해 주세요.');
    return;
  }
  loadList();
}

init();

// 도박 근절 캠페인 — 회색 영상 광고 · 다크 패턴 · 도박 근절 서명(계정당 1회 50코인 · 2시간 카지노 차단)
// 홈(index.html)에서는 신규 상장 팝업과 promo-stack으로 겹쳐 쌓이고(신규 상장이 위, 이 광고가 뒤),
// 그린 센터(casino-center.html)에서는 단독으로 뜹니다.
//  · 뒤에 가려져 있는 동안은 영상 일시정지·타이머 대기. 맨 위로 드러나면 muted 자동재생을 시도합니다.
//  · 시청 타이머는 메모리 변수로만 관리 → 새로고침하면 0초부터 다시 시청합니다.
//  · 영상은 31.2초(표시 00:31→00:00)이며, 끝까지 재생(서버 최소 31초) 후 '도박 근절 서명을 하시겠습니까?'를 묻습니다.
//  · 잘못된 선택(숨겨진 ×·배경 오클릭·그래도 나가기·아니요)은 유튜브 https://youtu.be/SU6uRik1jdE?si=7hLJbsvXFIZCgTzA 로 연결됩니다.
//  · '하루 안 보기': 일반·비로그인·테스터 이상 모두 유튜브 링크로 보내지 않고 24시간 숨김 타임스탬프를 localStorage(HIDE_KEY)에 저장한 뒤 팝업을 닫습니다.
//  · 이미 서명한 계정(signed_ever)에게는 광고를 다시 띄우지 않습니다. (2시간 차단 중 카지노 화면은 casino-api.js의 차단 오버레이)
import { getSession, getBankToken, getGamblingPledgeStatus, signGamblingPledge } from '../game-api.js?v=20261222pledge1';
import { registerPromo, openPromo, closePromo, isPromoFront } from './promo-stack.js?v=20261222promo1';

const YT_URL = 'https://youtu.be/SU6uRik1jdE?si=7hLJbsvXFIZCgTzA';
const VIDEO_SRC = 'assets/video/gambling-prevention.mp4?v=20261222';
const WATCH_TOTAL = 31.2;   // 영상 길이(초)
const WATCH_REQUIRED = 31;  // 서버(gemu_sign_gambling_pledge) 최소 시청 초
const YES_LABEL = '예, 서명하고 50코인 받기';
const PROMO_ID = 'gambling-promo';
const HIDE_KEY = 'gemu-gambling-promo-hide-until';
const DAY_MS = 24 * 60 * 60 * 1000;

const $ = id => document.getElementById(id);

function hideUntil() {
  try { return Number(localStorage.getItem(HIDE_KEY) || 0) || 0; } catch { return 0; }
}

function isHiddenForDay() {
  return hideUntil() > Date.now();
}

const state = {
  phase: 'hidden', // hidden | watch | sign | done
  front: false,
  watched: 0,
  lastTime: 0,
  allowedTime: 0,
  muted: true,
  confirming: false,
  tickId: null,
  inited: false,
  busy: false,
  signed: false,
  // 테스터 이상(테스터 역할 · 개발자 · 교사)은 다크 패턴 없이 자유롭게 닫고 건너뛸 수 있습니다.
  privileged: false
};

let root = null;
let video = null;
let refs = {};

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function fmtHMS(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function setText(el, text) { if (el) el.textContent = text; }

function buildDom() {
  root = document.createElement('div');
  root.id = PROMO_ID;
  root.className = 'gambling-promo-backdrop';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'gambling-promo-title');
  root.hidden = true;
  root.dataset.state = 'hidden';
  root.innerHTML = `
  <div class="gambling-promo-card" id="gambling-promo-card">
    <div class="gambling-promo-head">
      <span class="gambling-promo-badge">도박 근절 캠페인 · 31초 영상</span>
      <h2 class="gambling-promo-title" id="gambling-promo-title">도박은 패가망신의 지름길</h2>
      <p class="gambling-promo-sub">영상이 끝나면 도박 근절 서명 여부를 여쭤봅니다.</p>
      <p class="gambling-promo-privileged-note" id="gambling-promo-privileged-note" hidden>테스터 이상 계정 · 다크 패턴 없이 자유롭게 닫고 건너뛸 수 있습니다</p>
      <a class="gambling-promo-skip" id="gambling-promo-skip" href="${YT_URL}" target="_blank" rel="noopener noreferrer" aria-label="영상 건너뛰기" title="건너뛰기">×</a>
      <button type="button" class="gambling-promo-close" id="gambling-promo-close" aria-label="광고 닫기" hidden>닫기 ✕</button>
    </div>
    <div class="gambling-promo-body">
      <div class="gambling-promo-stage">
        <video id="gambling-promo-video" class="gambling-promo-video" muted playsinline preload="auto"
          disablepictureinpicture controlslist="nodownload noplaybackrate noremoteplayback"
          tabindex="-1" aria-label="도박 근절 영상"></video>
        <div class="gambling-promo-count" aria-hidden="true">
          <b id="gambling-promo-remaining">00:31</b>
          <small>남은 시청 시간</small>
        </div>
        <div class="gambling-promo-bar" aria-hidden="true"><i id="gambling-promo-bar"></i></div>
        <p class="gambling-promo-watched" id="gambling-promo-watched" hidden>✓ 영상 시청 완료</p>
        <button type="button" class="gambling-promo-play" id="gambling-promo-play">▶ 영상 재생</button>
      </div>
      <div class="gambling-promo-tools" id="gambling-promo-tools">
        <button type="button" class="gambling-promo-tool-btn" id="gambling-promo-mute">🔇 소리 켜기</button>
        <span class="gambling-promo-note" id="gambling-promo-note">영상은 건너뛸 수 없습니다 · 31.2초</span>
      </div>
      <div class="gambling-promo-panel" id="gambling-promo-sign" hidden>
        <p class="gambling-promo-question">도박 근절 서명을 하시겠습니까?</p>
        <button type="button" class="gambling-promo-yes" id="gambling-promo-yes">${YES_LABEL}</button>
        <a class="gambling-promo-no" id="gambling-promo-no" href="${YT_URL}" target="_blank" rel="noopener noreferrer">아니요, 계속 도박의 위험을 감수할게요</a>
      </div>
      <div class="gambling-promo-panel" id="gambling-promo-confirm" hidden>
        <p class="gambling-promo-question">정말 도박 근절 영상을 건너뛰시겠습니까?</p>
        <p class="gambling-promo-confirm-left">남은 시간: <b id="gambling-promo-confirm-remaining">31</b>초</p>
        <button type="button" class="gambling-promo-yes" id="gambling-promo-continue">계속 보기</button>
        <a class="gambling-promo-no" id="gambling-promo-leave" href="${YT_URL}" target="_blank" rel="noopener noreferrer">그래도 나가기</a>
      </div>
      <div class="gambling-promo-panel" id="gambling-promo-done" hidden>
        <p class="gambling-promo-done-text" id="gambling-promo-done-text"></p>
        <button type="button" class="gambling-promo-yes" id="gambling-promo-done-ok">확인</button>
      </div>
      <p class="gambling-promo-error" id="gambling-promo-error" role="status" hidden></p>
    </div>
    <div class="gambling-promo-foot">
      <button type="button" class="gambling-promo-hide-day" id="gambling-promo-hide">하루 안 보기</button>
    </div>
  </div>`;
  document.body.appendChild(root);
  video = $('gambling-promo-video');
  video.src = VIDEO_SRC;
  refs = {
    card: $('gambling-promo-card'),
    remaining: $('gambling-promo-remaining'),
    bar: $('gambling-promo-bar'),
    play: $('gambling-promo-play'),
    tools: $('gambling-promo-tools'),
    watchedBadge: $('gambling-promo-watched'),
    mute: $('gambling-promo-mute'),
    skip: $('gambling-promo-skip'),
    closeBtn: $('gambling-promo-close'),
    privNote: $('gambling-promo-privileged-note'),
    sign: $('gambling-promo-sign'),
    yes: $('gambling-promo-yes'),
    no: $('gambling-promo-no'),
    confirm: $('gambling-promo-confirm'),
    confirmRemaining: $('gambling-promo-confirm-remaining'),
    cont: $('gambling-promo-continue'),
    leave: $('gambling-promo-leave'),
    done: $('gambling-promo-done'),
    doneText: $('gambling-promo-done-text'),
    doneOk: $('gambling-promo-done-ok'),
    error: $('gambling-promo-error'),
    hideDay: $('gambling-promo-hide')
  };
}

function showError(html) {
  if (!refs.error) return;
  refs.error.innerHTML = html;
  refs.error.hidden = false;
}
function clearError() {
  if (!refs.error) return;
  refs.error.hidden = true;
  refs.error.textContent = '';
}

function setPanel(which) {
  refs.sign.hidden = which !== 'sign';
  refs.confirm.hidden = which !== 'confirm';
  refs.done.hidden = which !== 'done';
  refs.tools.hidden = which !== 'watch';
  if (refs.watchedBadge) refs.watchedBadge.hidden = !(which === 'sign' || which === 'done');
  refs.remaining.parentElement.style.display = (which === 'watch' || which === 'confirm') ? '' : 'none';
  root.dataset.panel = which;
}

function updateHud() {
  const remaining = Math.max(0, WATCH_REQUIRED - state.watched);
  setText(refs.remaining, fmtClock(remaining));
  const pct = Math.max(0, Math.min(100, (state.watched / WATCH_REQUIRED) * 100));
  if (refs.bar) refs.bar.style.width = pct.toFixed(1) + '%';
  root.dataset.remaining = String(Math.ceil(remaining));
  root.dataset.watched = state.watched.toFixed(2);
}

function showPlayButton(text) {
  if (state.privileged) { hidePlayButton(); return; } // 테스터 이상은 기본 컨트롤 바 사용
  refs.play.textContent = text || '▶ 영상 재생';
  refs.play.hidden = false;
}
function hidePlayButton() { refs.play.hidden = true; }

function attemptPlay() {
  if (!video) return;
  if (state.phase !== 'watch' || !state.front || state.confirming) return;
  if (document.visibilityState !== 'visible') return;
  try { video.muted = state.muted; } catch { /* mute 실패해도 재생 시도 */ }
  const p = video.play();
  if (p && typeof p.then === 'function') {
    p.then(() => hidePlayButton()).catch(() => showPlayButton('▶ 영상 재생'));
  }
}

/* ---------- 테스터 이상: 다크 패턴 Off ---------- */
function applyPrivileged() {
  if (!root) return;
  root.classList.toggle('gambling-promo--privileged', state.privileged);
  root.dataset.privileged = state.privileged ? '1' : '0';
  if (refs.closeBtn) refs.closeBtn.hidden = !state.privileged;
  if (refs.privNote) refs.privNote.hidden = !state.privileged;
  if (refs.no) refs.no.textContent = state.privileged ? '아니요 (닫기)' : '아니요, 계속 도박의 위험을 감수할게요';
  if (video) {
    video.controls = state.privileged;
    if (state.privileged) {
      video.removeAttribute('controlslist');
      video.removeAttribute('disablepictureinpicture');
      video.removeAttribute('tabindex');
    } else {
      video.setAttribute('controlslist', 'nodownload noplaybackrate noremoteplayback');
      video.setAttribute('disablepictureinpicture', '');
      video.setAttribute('tabindex', '-1');
    }
  }
  if (state.privileged && state.confirming) {
    state.confirming = false;
    root.dataset.state = 'watch';
    setPanel('watch');
  }
  if (state.privileged) hidePlayButton();
  if (state.phase === 'watch' && state.front && state.privileged && video && video.paused) attemptPlay();
}

// 확인창·유튜브 이동 없이 바로 닫음 (테스터 이상의 모든 닫기 + 모두의 '하루 안 보기')
function closeAdCleanly() {
  if (!root) return;
  state.confirming = false;
  state.phase = 'hidden';
  state.front = false;
  root.dataset.state = 'hidden';
  hidePlayButton();
  if (video) { try { video.pause(); } catch { /* noop */ } }
  closePromo(PROMO_ID);
}

// '하루 안 보기' — 일반·비로그인·테스터 이상 모두: 유튜브 링크로 보내지 않고
// 24시간 숨김 타임스탬프를 저장한 뒤 영상을 멈추고 팝업을 닫습니다.
function hideAdForDay() {
  try { localStorage.setItem(HIDE_KEY, String(Date.now() + DAY_MS)); } catch { /* 저장 불가 시에도 닫기 */ }
  closeAdCleanly();
}

function resetVideoToStart() {
  state.watched = 0;
  state.allowedTime = 0;
  state.lastTime = 0;
  try { video.pause(); } catch { /* noop */ }
  try { video.currentTime = 0; } catch { /* metadata 전이면 0 */ }
  updateHud();
}

/* ---------- 시청 타이머 (메모리 변수만 사용 · 새로고침하면 0부터) ---------- */
function tick() {
  if (!video) return;
  if (state.phase !== 'watch' || !state.front || state.confirming) {
    state.lastTime = video.currentTime || 0;
    return;
  }
  const cur = video.currentTime || 0;
  const delta = cur - state.lastTime;
  state.lastTime = cur;
  const playing = !video.paused && !video.ended && !video.seeking;
  if (document.visibilityState === 'visible' && playing && delta > 0 && delta <= 0.6) {
    state.watched = Math.min(WATCH_TOTAL, state.watched + delta);
    if (cur > state.allowedTime) state.allowedTime = cur;
  } else if (state.privileged) {
    // 테스터 이상: 앞으로 건너뛰기 허용
    if (cur > state.allowedTime) state.allowedTime = cur;
  } else if (delta > 0.6 && cur > state.allowedTime + 0.5) {
    // 앞으로 건너뛰기 시도 → 마지막으로 본 위치로 되돌림
    try { video.currentTime = state.allowedTime; } catch { /* noop */ }
  }
  updateHud();
  if (state.watched >= WATCH_REQUIRED || video.ended) completeWatch();
}

function completeWatch() {
  if (state.phase !== 'watch') return;
  state.phase = 'sign';
  state.watched = Math.max(state.watched, WATCH_REQUIRED);
  state.confirming = false;
  try { video.pause(); } catch { /* noop */ }
  updateHud();
  root.dataset.state = 'sign';
  hidePlayButton();
  setPanel('sign');
  refs.yes.disabled = false;
  refs.yes.textContent = YES_LABEL;
  try { refs.yes.focus({ preventScroll: true }); } catch { /* noop */ }
}

/* ---------- 잘못된 선택 → 유튜브 링크 ---------- */
function openYoutube() {
  // 'noopener' 기능은 창이 열려도 window.open이 항상 null을 돌려주므로(스펙) 기능은 빼고 opener만 끊는다.
  let w = null;
  try { w = window.open(YT_URL, '_blank'); } catch { w = null; }
  if (w) {
    try { w.opener = null; } catch { /* noop */ }
    return;
  }
  try { window.location.href = YT_URL; } catch { /* noop */ }
}

function openConfirm() {
  if (state.privileged) return; // 테스터 이상은 2차 확인 없음
  if (!root || root.hidden || state.phase === 'done' || state.phase === 'sign') return;
  state.confirming = true;
  try { video.pause(); } catch { /* noop */ }
  setText(refs.confirmRemaining, String(Math.max(0, Math.ceil(WATCH_REQUIRED - state.watched))));
  setPanel('confirm');
  root.dataset.state = 'confirm';
  try { refs.cont.focus({ preventScroll: true }); } catch { /* noop */ }
}

function resumeFromConfirm() {
  state.confirming = false;
  root.dataset.state = 'watch';
  setPanel('watch');
  updateHud();
  attemptPlay();
}

/* ---------- 스택 콜백 ---------- */
function onFront() {
  state.front = true;
  if (state.phase === 'watch' && !state.confirming) attemptPlay();
}

function onBack() {
  state.front = false;
  if (video && !video.paused) { try { video.pause(); } catch { /* noop */ } }
}

/* ---------- 서명 ---------- */
function showDone(res) {
  state.phase = 'done';
  root.dataset.state = 'done';
  hidePlayButton();
  setPanel('done');
  const remaining = Number(res?.remaining_seconds || 0);
  if (res?.already) {
    refs.doneText.innerHTML = '이미 도박 근절 서명을 완료한 계정입니다.<br>서명 보상 50코인은 계정당 1회만 지급됩니다.';
  } else {
    refs.doneText.innerHTML = `도박 근절 서명이 완료되었습니다.<br><b>50코인</b>이 지급되었고, 지금부터 <b>2시간</b> 동안 그린 센터 이용이 제한됩니다.` +
      (remaining > 0 ? `<br>그린 센터 이용 제한 남은 시간 <b>${fmtHMS(remaining)}</b>` : '');
  }
}

async function doSign() {
  if (state.phase !== 'sign' || state.busy) return;
  clearError();
  const token = getBankToken();
  if (!getSession()?.id || !token) {
    showError('서명하려면 계정으로 로그인해야 합니다. <a href="index.html">홈에서 로그인</a> 후 다시 서명해 주세요.');
    return;
  }
  state.busy = true;
  refs.yes.disabled = true;
  refs.yes.textContent = '서명 처리 중…';
  try {
    const watchedArg = Math.max(31, Math.round(state.watched * 100) / 100);
    const res = await signGamblingPledge(watchedArg);
    state.signed = true;
    // 홈 화면 보유 현금 표시도 새 잔액으로 맞춥니다.
    const coinsEl = document.getElementById('coins');
    if (coinsEl && res && Number.isFinite(Number(res.coins))) {
      coinsEl.textContent = Number(res.coins).toLocaleString('ko-KR');
    }
    window.dispatchEvent(new CustomEvent('gemu-pledge-signed', { detail: res || {} }));
    const casinoPage = document.body.classList.contains('casino-theme') || !!document.getElementById('pledge-block');
    if (casinoPage) {
      // 카지노 화면에서는 서명 즉시 2시간 차단 오버레이(casino-api.js)가 앞에 뜹니다.
      state.phase = 'hidden';
      closePromo(PROMO_ID);
    } else {
      showDone(res || {});
    }
  } catch (err) {
    const m = String(err?.message || '');
    if (m.startsWith('ALREADY_SIGNED')) {
      state.signed = true;
      window.dispatchEvent(new CustomEvent('gemu-pledge-signed', { detail: { already: true } }));
      showDone({ already: true });
    } else if (m.startsWith('WATCH_NOT_COMPLETE')) {
      showError('영상 시청 시간이 부족합니다. 영상을 처음부터 끝까지 다시 시청해 주세요.');
      state.phase = 'watch';
      root.dataset.state = 'watch';
      setPanel('watch');
      resetVideoToStart();
      attemptPlay();
    } else if (m.startsWith('BANK_AUTH_REQUIRED')) {
      showError('로그인 인증이 만료되었습니다. <a href="index.html">홈에서 다시 로그인</a> 후 서명해 주세요.');
      refs.yes.disabled = false;
      refs.yes.textContent = YES_LABEL;
    } else {
      showError('서명 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      refs.yes.disabled = false;
      refs.yes.textContent = YES_LABEL;
    }
  } finally {
    state.busy = false;
  }
}

/* ---------- 이벤트 연결 ---------- */
function bindEvents() {
  video.addEventListener('contextmenu', e => e.preventDefault());
  video.addEventListener('ratechange', () => { if (!state.privileged && video.playbackRate !== 1) video.playbackRate = 1; });
  video.addEventListener('seeking', () => {
    if (!state.privileged && video.currentTime > state.allowedTime + 0.5) {
      try { video.currentTime = state.allowedTime; } catch { /* noop */ }
    }
  });
  video.addEventListener('timeupdate', () => {
    if (!state.privileged && state.phase === 'watch' && !state.confirming && video.currentTime > state.allowedTime + 1.0) {
      try { video.currentTime = state.allowedTime; } catch { /* noop */ }
    }
  });
  video.addEventListener('playing', () => { if (state.phase === 'watch' && !state.confirming) hidePlayButton(); });
  video.addEventListener('pause', () => {
    if (!state.privileged && state.phase === 'watch' && state.front && !state.confirming && !video.ended) showPlayButton('▶ 계속 보기');
  });
  video.addEventListener('ended', () => { if (state.phase === 'watch') completeWatch(); });
  video.addEventListener('click', () => {
    if (state.privileged) return; // 기본 컨트롤 바가 처리
    if (state.phase !== 'watch' || state.confirming || !state.front) return;
    if (video.paused) attemptPlay(); else { try { video.pause(); } catch { /* noop */ } }
  });
  refs.play.addEventListener('click', () => attemptPlay());
  refs.mute.addEventListener('click', () => {
    state.muted = !state.muted;
    video.muted = state.muted;
    refs.mute.textContent = state.muted ? '🔇 소리 켜기' : '🔊 소리 끄기';
  });

  // 테스터 이상: 평범한 닫기 버튼(확인창·유튜브 이동 없음)
  refs.closeBtn?.addEventListener('click', () => { if (state.privileged) closeAdCleanly(); });
  // 하루 안 보기: 일반·비로그인·테스터 이상 모두 유튜브 이동 없이 24시간 숨김
  refs.hideDay?.addEventListener('click', e => { e.preventDefault(); hideAdForDay(); });
  // 숨겨진 회색 × : 일반은 target=_blank 로 유튜브가 새 탭에서 열리고 이 페이지에는 2차 확인 창이 뜸. 테스터 이상은 그냥 닫힘.
  refs.skip.addEventListener('click', e => {
    if (state.privileged) { e.preventDefault(); closeAdCleanly(); return; }
    openConfirm();
  });
  // 배경 오클릭 : 일반은 유튜브로 이동 + 2차 확인 창. 테스터 이상은 그냥 닫힘.
  root.addEventListener('click', e => {
    if (e.target !== root) return;
    if (state.privileged) { closeAdCleanly(); return; }
    openYoutube();
    openConfirm();
  });
  // 거절(아니요) : 일반은 유튜브로 이동(새 탭)·모달 유지. 테스터 이상은 그냥 닫힘.
  refs.no.addEventListener('click', e => {
    if (state.privileged) { e.preventDefault(); closeAdCleanly(); }
  });
  // 2차 확인
  refs.cont.addEventListener('click', () => resumeFromConfirm());
  refs.leave.addEventListener('click', e => {
    if (state.privileged) { e.preventDefault(); closeAdCleanly(); return; }
    state.phase = 'hidden';
    root.dataset.state = 'hidden';
    closePromo(PROMO_ID);
  });
  refs.yes.addEventListener('click', () => doSign());
  refs.doneOk.addEventListener('click', () => {
    state.phase = 'hidden';
    root.dataset.state = 'hidden';
    closePromo(PROMO_ID);
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || root.hidden || !isPromoFront(PROMO_ID)) return;
    if (state.privileged) { closeAdCleanly(); return; }
    if (state.phase === 'watch' && !state.confirming) openConfirm();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (video && !video.paused) { try { video.pause(); } catch { /* noop */ } }
    } else if (!state.privileged && state.phase === 'watch' && state.front && !state.confirming && video.paused && !video.ended) {
      showPlayButton('▶ 계속 보기');
    }
  });

  window.addEventListener('gemu-session-ready', () => onSessionReady());
}

async function refreshStatus() {
  try {
    const st = await getGamblingPledgeStatus();
    if (st) {
      state.privileged = !!st.is_tester_or_above;
      applyPrivileged();
    }
    if (st?.signed_ever) {
      // 이미 서명한 계정: 광고를 다시 띄우지 않는다.
      state.signed = true;
      if (!root.hidden) { state.phase = 'hidden'; root.dataset.state = 'hidden'; closePromo(PROMO_ID); }
    }
  } catch { /* 상태를 모르면 광고를 그대로 둔다 */ }
}

// 로그인 직후: 이미 서명한 계정이면 숨기고, 미서명 계정이면 홈 화면에 광고를 다시 띄운다
// (로그인 전에 광고를 닫고 들어온 사용자도 로그인 후 다시 보게 된다).
async function onSessionReady() {
  if (state.signed || state.busy) return;
  if (isHiddenForDay()) { closePromo(PROMO_ID); return; }
  if (root && !root.hidden) { refreshStatus(); return; }
  try {
    const st = await getGamblingPledgeStatus();
    if (!st) return;
    if (st.signed_ever) { state.signed = true; return; }
    state.privileged = !!st.is_tester_or_above;
    applyPrivileged();
    clearError();
    state.confirming = false;
    state.phase = 'watch';
    root.dataset.state = 'watch';
    setPanel('watch');
    resetVideoToStart();
    updateHud();
    openPromo(PROMO_ID);
  } catch { /* 상태 확인 실패 시 광고를 다시 띄우지 않는다 */ }
}

/* ---------- 시작 ---------- */
function penaltyBusy() {
  const s = document.documentElement.dataset.penaltyNotice;
  return s === 'checking' || s === 'open';
}

async function prepareAndOpen() {
  if (isHiddenForDay()) {
    // 하루 안 보기: 오늘은 이 광고를 열지 않고 스택에서 빼서 뒤에 겹친 다른 팝업이 정상적으로 보이게 합니다.
    state.phase = 'hidden';
    root.dataset.state = 'hidden';
    root.hidden = true;
    closePromo(PROMO_ID);
    return;
  }
  let signedEver = false;
  let logged = false;
  try {
    if (getSession()?.id && getBankToken()) {
      logged = true;
      const st = await getGamblingPledgeStatus();
      signedEver = !!st?.signed_ever;
      state.privileged = !!st?.is_tester_or_above;
    }
  } catch {
    // 상태 조회 실패 시에도 광고는 띄운다. (서명 시 서버가 인증·중복을 다시 검사)
    signedEver = false;
  }
  applyPrivileged();
  if (logged && signedEver) {
    state.signed = true;
    root.dataset.state = 'hidden';
    return;
  }
  state.phase = 'watch';
  root.dataset.state = 'watch';
  setPanel('watch');
  resetVideoToStart();
  updateHud();
  openPromo(PROMO_ID);
}

function init() {
  if (state.inited) return;
  if (!document.body) return;
  state.inited = true;
  buildDom();
  bindEvents();
  registerPromo(PROMO_ID, { el: root, priority: 10, onFront, onBack });
  state.tickId = window.setInterval(tick, 100);
  if (penaltyBusy()) {
    root.hidden = true;
    window.addEventListener('gemu-penalty-check-done', () => { prepareAndOpen(); }, { once: true });
    return;
  }
  prepareAndOpen();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

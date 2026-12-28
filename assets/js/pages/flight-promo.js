// 홈 화면 비행기 시뮬레이터 홍보 팝업 (#flight-promo) — landing.html "비행기 착륙시키기 3D"
//  · 인천(ICN) 착륙 클리어 영상의 하이라이트(FLARE → 30 → 20 → 10 → 터치다운)를 muted 자동재생합니다.
//  · promo-stack priority 26 — 체스 광고(priority 30) 뒤에 겹쳐 있다가, 체스를 닫으면 맨 위로 드러납니다.
//    (개발자 등록 동적 광고 기본 15 · 서울 맵 베타 25 보다 위)
//  · 다크 패턴 없음: 큰 [닫기] · [하루 안 보기] 버튼, Esc · 배경 클릭으로 닫힘.
//  · 하루 안 보기: 24시간 숨김 타임스탬프를 localStorage(HIDE_KEY)에 저장합니다.
import { registerPromo, openPromo, closePromo, isPromoFront } from './promo-stack.js?v=20261228promo2';

const PROMO_ID = 'flight-promo';
const HIDE_KEY = 'gemu-flight-promo-hide-until';
const DAY_MS = 24 * 60 * 60 * 1000;
const VIDEO_SRC = 'assets/video/flight-promo.mp4?v=20261228promo2';
const POSTER_SRC = 'assets/video/flight-promo-poster.jpg?v=20261228promo2';
const $ = id => document.getElementById(id);

let root = null;
let video = null;
const refs = {};
const state = { inited: false, front: false };

function hideUntil() {
  try { return Number(localStorage.getItem(HIDE_KEY) || 0) || 0; } catch { return 0; }
}
function isHiddenForDay() { return hideUntil() > Date.now(); }

function otherModalOpen() {
  return !!document.querySelector('dialog[open], .coin-dialog-backdrop:not([hidden])');
}
function penaltyBusy() {
  const s = document.documentElement.dataset.penaltyNotice;
  return s === 'checking' || s === 'open';
}

function buildDom() {
  root = document.createElement('div');
  root.id = PROMO_ID;
  root.className = 'flight-promo-backdrop';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'flight-promo-title');
  root.hidden = true;
  root.innerHTML = `
  <div class="flight-promo-card" id="flight-promo-card">
    <div class="flight-promo-head">
      <span class="flight-promo-badge">✈️ NEW · 3D 비행 시뮬레이터</span>
      <h2 class="flight-promo-title" id="flight-promo-title">비행기 착륙시키기 3D</h2>
      <p class="flight-promo-sub">인천(ICN) 활주로 클리어 영상 — 20 · 10 콜아웃부터 터치다운까지</p>
    </div>
    <div class="flight-promo-body">
      <div class="flight-promo-stage">
        <video id="flight-promo-video" class="flight-promo-video" src="${VIDEO_SRC}" poster="${POSTER_SRC}"
          muted autoplay loop playsinline preload="metadata" tabindex="-1" aria-label="비행기 착륙 시뮬레이터 영상"></video>
        <button type="button" class="flight-promo-play" id="flight-promo-play" aria-label="영상 재생">▶</button>
        <button type="button" class="flight-promo-toggle" id="flight-promo-toggle" aria-label="영상 일시정지">⏸</button>
      </div>
      <ul class="flight-promo-list">
        <li>🛬 공항 10곳 — 관제(ATC)가 지정한 활주로에 착륙</li>
        <li>🌤️ 실제 날씨·바람과 MINIMUMS · FLARE 콜아웃</li>
        <li>🚜 착륙 후 토잉카로 실제 터미널 게이트까지 이동</li>
      </ul>
      <p class="flight-promo-fleet">기체 7종: A220-300 · B737-800 · A320neo · B787-9 · B777-300ER · B747-8 Intercontinental · A380-800</p>
      <a class="flight-promo-cta" id="flight-promo-cta" href="landing.html">✈️ 비행기 시뮬레이터 타기</a>
    </div>
    <div class="flight-promo-footer">
      <button type="button" id="flight-promo-hide">하루 안 보기</button>
      <button type="button" id="flight-promo-close">닫기</button>
    </div>
  </div>`;
  document.body.appendChild(root);
  video = $('flight-promo-video');
  refs.toggle = $('flight-promo-toggle');
  refs.play = $('flight-promo-play');
  refs.cta = $('flight-promo-cta');
  refs.hide = $('flight-promo-hide');
  refs.close = $('flight-promo-close');
}

function setPausedUi(paused) {
  if (!root) return;
  root.classList.toggle('is-paused', paused);
  if (refs.toggle) {
    refs.toggle.textContent = paused ? '▶' : '⏸';
    refs.toggle.setAttribute('aria-label', paused ? '영상 재생' : '영상 일시정지');
  }
}

function attemptPlay() {
  if (!video || !state.front) return;
  try { video.muted = true; } catch { /* noop */ }
  const p = video.play();
  if (p && typeof p.then === 'function') p.catch(() => setPausedUi(true));
}

function toggleVideo() {
  if (!video) return;
  if (video.paused) attemptPlay();
  else { try { video.pause(); } catch { /* noop */ } }
}

function closeCleanly() {
  state.front = false;
  if (video) { try { video.pause(); } catch { /* noop */ } }
  closePromo(PROMO_ID);
}

function hideForDay() {
  try { localStorage.setItem(HIDE_KEY, String(Date.now() + DAY_MS)); } catch { /* 저장 불가 시에도 닫기 */ }
  closeCleanly();
}

function onFront() {
  state.front = true;
  if (isHiddenForDay()) return;
  if (video && video.paused) attemptPlay();
}
function onBack() {
  state.front = false;
  if (video && !video.paused) { try { video.pause(); } catch { /* noop */ } }
}

function bindEvents() {
  video.addEventListener('play', () => {
    // 홈에 겹쳐 있을 때 숨겨진 날·뒤(promo-back) 카드의 영상은 자동재생 속성으로도 재생되지 않게 즉시 멈춥니다.
    if (!state.front || root.hidden || isHiddenForDay()) {
      try { video.pause(); } catch { /* noop */ }
      return;
    }
    setPausedUi(false);
  });
  video.addEventListener('pause', () => { if (!video.ended) setPausedUi(true); });
  video.addEventListener('click', toggleVideo);
  refs.toggle.addEventListener('click', toggleVideo);
  refs.play.addEventListener('click', attemptPlay);
  refs.hide.addEventListener('click', hideForDay);
  refs.close.addEventListener('click', closeCleanly);
  root.addEventListener('click', e => {
    if (e.target === root && isPromoFront(PROMO_ID)) closeCleanly();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !root.hidden && isPromoFront(PROMO_ID)) closeCleanly();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (video && !video.paused) { try { video.pause(); } catch { /* noop */ } } }
  });
}

function tryShow() {
  if (!root || !root.hidden) return;
  if (isHiddenForDay() || otherModalOpen() || penaltyBusy()) { closePromo(PROMO_ID); return; }
  openPromo(PROMO_ID);
}

function init() {
  if (state.inited || !document.body) return;
  state.inited = true;
  buildDom();
  bindEvents();
  registerPromo(PROMO_ID, { el: root, priority: 26, onFront, onBack });
  if (isHiddenForDay()) {
    try { video.removeAttribute('autoplay'); video.pause(); } catch { /* noop */ }
    setPausedUi(true);
    return;
  }
  if (penaltyBusy()) {
    root.hidden = true;
    window.addEventListener('gemu-penalty-check-done', () => tryShow(), { once: true });
    return;
  }
  tryShow();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

// 홈 화면 체스 홍보 팝업 (#chess-promo) — 아케이드 chess.html 에서 직접 둔 대국 영상(체크·캐슬링·기물 잡기)
//  · promo-stack priority 30 — 맨 위(앞)에 놓입니다. 닫으면 뒤에 겹친 비행기 시뮬레이터 광고(priority 20)가 드러납니다.
//  · 다크 패턴 없음: 큰 [닫기] · [하루 안 보기] 버튼, Esc · 배경 클릭으로 닫힘.
//  · 영상: muted autoplay loop playsinline + 재생/일시정지 토글. 뒤(promo-back)로 가려지면 일시정지합니다.
//  · 하루 안 보기: 24시간 숨김 타임스탬프를 localStorage(HIDE_KEY)에 저장합니다.
import { registerPromo, openPromo, closePromo, isPromoFront } from './promo-stack.js?v=20261228promo2';

const PROMO_ID = 'chess-promo';
const HIDE_KEY = 'gemu-chess-promo-hide-until';
const DAY_MS = 24 * 60 * 60 * 1000;
const VIDEO_SRC = 'assets/video/chess-promo.mp4?v=20261228promo2';
const POSTER_SRC = 'assets/video/chess-promo-poster.jpg?v=20261228promo2';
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
  root.className = 'chess-promo-backdrop';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'chess-promo-title');
  root.hidden = true;
  root.innerHTML = `
  <div class="chess-promo-card" id="chess-promo-card">
    <div class="chess-promo-head">
      <span class="chess-promo-badge">♟️ NEW · 아케이드 체스</span>
      <h2 class="chess-promo-title" id="chess-promo-title">컴퓨터 AI와 직접 둔 체스 한 판</h2>
      <p class="chess-promo-sub">실제 플레이 영상 — 체크 · 캐슬링 · 기물 잡기까지</p>
    </div>
    <div class="chess-promo-body">
      <div class="chess-promo-stage">
        <video id="chess-promo-video" class="chess-promo-video" src="${VIDEO_SRC}" poster="${POSTER_SRC}"
          muted autoplay loop playsinline preload="metadata" tabindex="-1" aria-label="아케이드 체스 플레이 영상"></video>
        <button type="button" class="chess-promo-play" id="chess-promo-play" aria-label="영상 재생">▶</button>
        <button type="button" class="chess-promo-toggle" id="chess-promo-toggle" aria-label="영상 일시정지">⏸</button>
      </div>
      <ul class="chess-promo-list">
        <li>🤖 1~10단계 컴퓨터 AI와 대결하고 내 체스 HElo 쌓기</li>
        <li>🎨 스킨 6종 · 무르기 · 판 뒤집기 · 승급까지</li>
        <li>🌐 온라인 대전으로 친구와 실시간 대결</li>
      </ul>
      <a class="chess-promo-cta" id="chess-promo-cta" href="chess.html">♟️ 체스 두러 가기</a>
    </div>
    <div class="chess-promo-footer">
      <button type="button" id="chess-promo-hide">하루 안 보기</button>
      <button type="button" id="chess-promo-close">닫기</button>
    </div>
  </div>`;
  document.body.appendChild(root);
  video = $('chess-promo-video');
  refs.toggle = $('chess-promo-toggle');
  refs.play = $('chess-promo-play');
  refs.cta = $('chess-promo-cta');
  refs.hide = $('chess-promo-hide');
  refs.close = $('chess-promo-close');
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
  registerPromo(PROMO_ID, { el: root, priority: 30, onFront, onBack });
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

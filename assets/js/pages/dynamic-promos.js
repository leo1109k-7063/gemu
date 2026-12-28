// 92번 SQL: 개발자 탭에서 등록한 동적 팝업 광고 로더 · 렌더러
//  · 홈(index.html, home) · 카지노(casino-center.html, casino) · 증권(stock.html, stock) · 은행(bank.html, bank)
//    페이지의 data-promo-page 값으로 gemu_list_active_popup_ads 를 호출해 활성 광고를 불러옵니다.
//  · 홈의 체스(priority 30)·비행기(priority 26) 홍보 팝업과 promo-stack 으로 겹쳐 쌓입니다.
//    (광고의 priority 가 클수록 위, 기본 15 → 체스·비행기 광고 아래)
//    ※ promo-stack.js 는 반드시 다른 페이지 스크립트와 같은 ?v= 로 import 해야 하나의 스택을 공유합니다.
//  · 페널티 안내 팝업(84번)이 확인 중이거나 열려 있으면 gemu-penalty-check-done 이후에 표시합니다.
//  · 제목·배지·부제·bullet·CTA 문구는 모두 textContent 로만 넣고, URL 은 https://·http://·안전한 상대경로만 허용합니다.
//  · 테마 6종(blue·gray·dark·green·amber·red), 미디어 none·image·video(자동재생 muted 시도 + 소리 켜기/끄기)
//  · 숨김: none(닫기만) · day(하루 안 보기, 24h) · always(다시 보지 않기) — localStorage gemu-ad-hide-{id}-v{hide_key_ver}
//  · 다크 패턴(is_dark_pattern):
//      일반/비로그인 — 작은 회색 ×·배경 오클릭 시 trap_url 새 탭 + 2차 확인, watch_seconds>0 이면 앞으로 건너뛰기·닫기 차단
//                     및 카운트다운(메모리 변수 · 새로고침 시 0초부터), 완료 후 정상 닫기·숨김 버튼 활성화.
//      테스터 이상(skip_for_privileged && is_tester_or_above) — 큰 '닫기 ✕', Esc·배경 클릭 정상 닫기,
//                     영상 컨트롤 바·건너뛰기 허용, trap_url 이동 없음.
import { listActivePopupAds, getBankToken } from '../game-api.js?v=20261222popupads1';
import { registerPromo, openPromo, closePromo, isPromoFront } from './promo-stack.js?v=20261228promo2';

export const POPUP_THEMES = ['blue', 'gray', 'dark', 'green', 'amber', 'red'];
export const POPUP_PAGES = ['home', 'casino', 'stock', 'bank'];
const DAY_MS = 24 * 60 * 60 * 1000;
const $id = id => document.getElementById(id);

/** URL 안전성 재검증(서버 92번 _popup_ad_safe_url 과 같은 규칙). 허용하지 않으면 ''. */
export function safeAdUrl(raw) {
  const t = String(raw ?? '').trim();
  if (!t) return '';
  if (/[\s\u0000-\u001f\u007f]/.test(t)) return '';
  if (/^https?:\/\/[^/?#\s]+/i.test(t)) return t;
  if (t.startsWith('//')) return '';
  if (t.startsWith('assets/') || t.startsWith('./') || t.startsWith('/')) {
    if (t.includes('\\') || t.includes('..')) return '';
    return t;
  }
  return '';
}

function clampInt(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function hideKey(ad) {
  const ver = clampInt(ad.hide_key_ver, 1, 1000000000);
  return `gemu-ad-hide-${ad.id}-v${ver}`;
}

function readHide(ad) {
  try { return localStorage.getItem(hideKey(ad)) || ''; } catch { return ''; }
}

function isAdHidden(ad) {
  const mode = ['none', 'day', 'always'].includes(ad.hide_mode) ? ad.hide_mode : 'day';
  if (mode === 'none') return false;
  const raw = readHide(ad);
  if (!raw) return false;
  if (mode === 'always') return raw === 'always';
  const until = Number(raw);
  return Number.isFinite(until) && until > Date.now();
}

function writeHide(ad, mode) {
  try {
    if (mode === 'always') localStorage.setItem(hideKey(ad), 'always');
    else if (mode === 'day') localStorage.setItem(hideKey(ad), String(Date.now() + DAY_MS));
  } catch { /* 저장할 수 없으면 이번만 닫습니다. */ }
}

function penaltyBusy() {
  const s = document.documentElement.dataset.penaltyNotice;
  return s === 'checking' || s === 'open';
}

function openTrap(url) {
  if (!url) return;
  let w = null;
  try { w = window.open(url, '_blank'); } catch { w = null; }
  if (w) { try { w.opener = null; } catch { /* noop */ } }
}

const SKELETON = `
  <div class="dyn-promo-card">
    <div class="dyn-promo-head">
      <span class="dyn-promo-badge" hidden></span>
      <button type="button" class="dyn-promo-mini-x" aria-label="광고 닫기" title="닫기">×</button>
      <button type="button" class="dyn-promo-normal-x" aria-label="광고 닫기" title="닫기">×</button>
      <button type="button" class="dyn-promo-big-close" aria-label="광고 닫기" hidden>닫기 ✕</button>
      <h2 class="dyn-promo-title"></h2>
      <p class="dyn-promo-sub" hidden></p>
      <p class="dyn-promo-priv-note" hidden>테스터 이상 계정 · 다크 패턴 없이 자유롭게 닫고 건너뛸 수 있습니다</p>
    </div>
    <div class="dyn-promo-body">
      <div class="dyn-promo-preview-bar" hidden>
        <span>미리보기 · 함정 링크로 이동하지 않습니다</span>
        <button type="button" class="dyn-promo-preview-close">미리보기 닫기</button>
      </div>
      <div class="dyn-promo-media" hidden>
        <img class="dyn-promo-img" alt="" hidden>
        <video class="dyn-promo-video" muted playsinline preload="metadata" hidden></video>
        <div class="dyn-promo-play-layer">
          <button type="button" class="dyn-promo-play" hidden>▶ 영상 재생</button>
        </div>
      </div>
      <div class="dyn-promo-lock" hidden>
        <span class="dyn-promo-lock-text"><b class="dyn-promo-count">00:25</b><small>남은 시청 시간</small></span>
        <div class="dyn-promo-bar" aria-hidden="true"><i></i></div>
      </div>
      <ul class="dyn-promo-list" hidden></ul>
      <a class="dyn-promo-cta" hidden></a>
      <p class="dyn-promo-msg" role="status" hidden></p>
      <div class="dyn-promo-tools" hidden>
        <button type="button" class="dyn-promo-sound">🔇 소리 켜기</button>
        <span class="dyn-promo-note">영상은 건너뛸 수 없습니다</span>
      </div>
      <div class="dyn-promo-confirm" hidden>
        <p class="dyn-promo-confirm-q">정말 닫으시겠습니까?</p>
        <button type="button" class="dyn-promo-stay">계속 보기</button>
        <button type="button" class="dyn-promo-leave">그래도 나가기</button>
      </div>
    </div>
    <div class="dyn-promo-footer" hidden>
      <button type="button" class="dyn-promo-hide-day" hidden>하루 안 보기</button>
      <button type="button" class="dyn-promo-hide-always" hidden>다시 보지 않기</button>
      <button type="button" class="dyn-promo-close-btn">닫기</button>
    </div>
  </div>`;

let previewCtrl = null;

function createAdDialog(ad, opts = {}) {
  const preview = !!opts.preview;
  const promoId = preview ? 'dyn-promo-preview' : `dyn-promo-${ad.id}`;
  const dark = ad.is_dark_pattern === true;
  const privileged = dark ? (ad.skip_for_privileged !== false && !!opts.privileged) : false;
  const watchNeed = dark && !privileged ? clampInt(ad.watch_seconds, 0, 600) : 0;
  const hideMode = ['none', 'day', 'always'].includes(ad.hide_mode) ? ad.hide_mode : 'day';
  const theme = POPUP_THEMES.includes(ad.theme) ? ad.theme : 'blue';
  const mediaType = ['none', 'image', 'video'].includes(ad.media_type) ? ad.media_type : 'none';
  const mediaUrl = safeAdUrl(ad.media_url);
  const ctaUrl = safeAdUrl(ad.cta_url);
  const trapUrl = dark && !privileged ? safeAdUrl(ad.trap_url) : '';
  const titleId = `${promoId}-title`;

  const root = document.createElement('div');
  root.id = promoId;
  root.className = `dyn-promo-backdrop dyn-promo-theme-${theme}`;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', titleId);
  root.hidden = true;
  root.dataset.adId = preview ? 'preview' : String(ad.id);
  root.dataset.theme = theme;
  root.dataset.dark = dark ? '1' : '0';
  root.dataset.privileged = privileged ? '1' : '0';
  root.dataset.hideMode = hideMode;
  root.dataset.preview = preview ? '1' : '0';
  root.dataset.state = watchNeed > 0 ? 'watch' : 'ready';
  root.innerHTML = SKELETON;
  document.body.appendChild(root);

  const card = root.querySelector('.dyn-promo-card');
  const badgeEl = root.querySelector('.dyn-promo-badge');
  const miniX = root.querySelector('.dyn-promo-mini-x');
  const normalX = root.querySelector('.dyn-promo-normal-x');
  const bigClose = root.querySelector('.dyn-promo-big-close');
  const titleEl = root.querySelector('.dyn-promo-title');
  const subEl = root.querySelector('.dyn-promo-sub');
  const privNote = root.querySelector('.dyn-promo-priv-note');
  const mediaWrap = root.querySelector('.dyn-promo-media');
  const previewBar = root.querySelector('.dyn-promo-preview-bar');
  const previewCloseBtn = root.querySelector('.dyn-promo-preview-close');
  if (preview) previewBar.hidden = false;
  const imgEl = root.querySelector('.dyn-promo-img');
  const videoEl = root.querySelector('.dyn-promo-video');
  const playBtn = root.querySelector('.dyn-promo-play');
  const lockBox = root.querySelector('.dyn-promo-lock');
  const countEl = root.querySelector('.dyn-promo-count');
  const barEl = root.querySelector('.dyn-promo-bar i');
  const listEl = root.querySelector('.dyn-promo-list');
  const ctaEl = root.querySelector('.dyn-promo-cta');
  const msgEl = root.querySelector('.dyn-promo-msg');
  const toolsEl = root.querySelector('.dyn-promo-tools');
  const soundBtn = root.querySelector('.dyn-promo-sound');
  const noteEl = root.querySelector('.dyn-promo-note');
  const confirmEl = root.querySelector('.dyn-promo-confirm');
  const stayBtn = root.querySelector('.dyn-promo-stay');
  const leaveBtn = root.querySelector('.dyn-promo-leave');
  const footerEl = root.querySelector('.dyn-promo-footer');
  const hideDayBtn = root.querySelector('.dyn-promo-hide-day');
  const hideAlwaysBtn = root.querySelector('.dyn-promo-hide-always');
  const closeBtn = root.querySelector('.dyn-promo-close-btn');

  // 제목·문구는 textContent 로만 넣는다.
  titleEl.id = titleId;
  titleEl.textContent = String(ad.title ?? '');
  const badge = String(ad.badge ?? '').trim();
  if (badge) { badgeEl.textContent = badge; badgeEl.hidden = false; }
  const subtitle = String(ad.subtitle ?? '').trim();
  if (subtitle) { subEl.textContent = subtitle; subEl.hidden = false; }
  const bullets = Array.isArray(ad.bullets)
    ? ad.bullets.map(x => String(x ?? '').trim()).filter(Boolean).slice(0, 12)
    : [];
  if (bullets.length) {
    listEl.hidden = false;
    for (const text of bullets) {
      const li = document.createElement('li');
      li.textContent = text;
      listEl.appendChild(li);
    }
  }
  const ctaLabel = String(ad.cta_label ?? '').trim();
  if (ctaLabel && ctaUrl) {
    ctaEl.hidden = false;
    ctaEl.textContent = ctaLabel;
    ctaEl.href = ctaUrl;
    if (/^https?:/i.test(ctaUrl)) {
      ctaEl.target = '_blank';
      ctaEl.rel = 'noopener noreferrer';
    } else {
      ctaEl.removeAttribute('target');
      ctaEl.removeAttribute('rel');
    }
  }

  // 버튼 표시: 다크 패턴 일반 = 작은 회색 × / 다크 패턴 테스터 이상 = 큰 닫기 ✕ / 일반 광고 = 보통 ×
  miniX.hidden = !(dark && !privileged);
  bigClose.hidden = !privileged;
  normalX.hidden = dark;
  privNote.hidden = !privileged;

  // 미디어
  let video = null;
  if (mediaType === 'image' && mediaUrl) {
    imgEl.src = mediaUrl;
    imgEl.hidden = false;
    mediaWrap.hidden = false;
  } else if (mediaType === 'video' && mediaUrl) {
    video = videoEl;
    video.src = mediaUrl;
    video.muted = true;
    video.hidden = false;
    mediaWrap.hidden = false;
    toolsEl.hidden = false;
    if (privileged || !dark) {
      video.controls = true;
    } else {
      video.controls = false;
      video.setAttribute('controlslist', 'nodownload noplaybackrate noremoteplayback');
      video.setAttribute('disablepictureinpicture', '');
      video.setAttribute('tabindex', '-1');
    }
  }
  if (noteEl) noteEl.textContent = (privileged || !dark)
    ? '자유롭게 재생·건너뛰기 할 수 있습니다'
    : `${watchNeed > 0 ? `${watchNeed}초 시청 후 닫을 수 있습니다 · ` : ''}영상은 건너뛸 수 없습니다`;

  // 숨김 버튼
  if (hideMode === 'day') hideDayBtn.hidden = false;
  if (hideMode === 'always') hideAlwaysBtn.hidden = false;

  // 다크 패턴 + 시청 잠금이면 시작 시 아래 숨김·닫기 버튼을 숨긴다(완료 후 정상 닫기 활성화).
  function syncFooter() {
    const locked = dark && !privileged && st.phase === 'watch';
    footerEl.hidden = locked || st.confirming;
  }

  const st = {
    phase: watchNeed > 0 ? 'watch' : 'ready',
    watched: 0,
    lastTime: 0,
    allowedTime: 0,
    muted: true,
    front: false,
    confirming: false,
    closed: false,
    timer: null,
    lastTickAt: 0
  };
  root.dataset.remaining = String(watchNeed);
  root.dataset.watched = '0.00';

  function showMsg(text) {
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.hidden = !text;
  }

  function updateLockHud() {
    if (watchNeed <= 0) return;
    const remaining = Math.max(0, watchNeed - st.watched);
    countEl.textContent = fmtClock(remaining);
    if (barEl) barEl.style.width = `${Math.min(100, (st.watched / watchNeed) * 100).toFixed(1)}%`;
    root.dataset.remaining = String(Math.ceil(remaining));
    root.dataset.watched = st.watched.toFixed(2);
  }

  function unlock() {
    if (st.phase !== 'watch') return;
    st.phase = 'ready';
    root.dataset.state = 'ready';
    st.watched = watchNeed;
    updateLockHud();
    lockBox.hidden = true;
    showMsg('');
    syncFooter();
  }

  function showPlayButton(label) {
    if (privileged || !dark) { playBtn.hidden = true; return; }
    playBtn.textContent = label || '▶ 영상 재생';
    playBtn.hidden = false;
  }
  function hidePlayButton() { playBtn.hidden = true; }

  function attemptPlay() {
    if (!video || st.closed) return;
    if (!st.front || st.confirming) return;
    if (document.visibilityState !== 'visible') return;
    try { video.muted = st.muted; } catch { /* noop */ }
    const p = video.play();
    if (p && typeof p.then === 'function') {
      p.then(() => hidePlayButton()).catch(() => showPlayButton('▶ 영상 재생'));
    }
  }

  function close(cleanupOnly = false) {
    if (st.closed) return;
    st.closed = true;
    if (st.timer) { clearInterval(st.timer); st.timer = null; }
    if (video) { try { video.pause(); } catch { /* noop */ } }
    document.removeEventListener('keydown', onKeydown);
    window.removeEventListener('focus', tryAutoplayOnFocus);
    if (!cleanupOnly) root.hidden = true;
    if (preview) {
      closePromo(promoId);
      if (root.parentNode) root.parentNode.removeChild(root);
      if (previewCtrl && previewCtrl.root === root) previewCtrl = null;
    } else {
      closePromo(promoId);
    }
    if (typeof opts.onClosed === 'function') {
      try { opts.onClosed(); } catch { /* noop */ }
    }
  }

  function closeNormally(opts2 = {}) {
    if (opts2.hide) {
      if (!preview) writeHide(ad, opts2.hide);
    }
    close();
  }

  function showConfirm() {
    st.confirming = true;
    root.dataset.state = 'confirm';
    confirmEl.hidden = false;
    syncFooter();
    if (video) { try { video.pause(); } catch { /* noop */ } }
    try { stayBtn.focus({ preventScroll: true }); } catch { /* noop */ }
  }

  function hideConfirm(resume) {
    st.confirming = false;
    confirmEl.hidden = true;
    root.dataset.state = st.phase;
    syncFooter();
    if (resume) attemptPlay();
  }

  function attemptLeaveTrap() {
    if (dark && !privileged && st.phase === 'watch') {
      showMsg(`광고를 ${Math.ceil(watchNeed - st.watched)}초 더 시청해야 닫을 수 있습니다.`);
      return;
    }
    if (preview) {
      showMsg('미리보기에서는 함정 링크로 이동하지 않습니다.');
    } else if (trapUrl) {
      openTrap(trapUrl);
    }
    showConfirm();
  }

  function leaveByUser() {
    if (dark && !privileged) {
      // trap 은 ×·배경 클릭 시점에 이미 새 탭으로 열었다. '그래도 나가기'는 광고를 닫는다.
      hideConfirm(false);
      close();
    }
  }

  function onKeydown(e) {
    if (e.key !== 'Escape' || root.hidden || st.closed || !isPromoFront(promoId)) return;
    if (st.confirming) { hideConfirm(true); return; }
    if (privileged || !dark) { closeNormally(); return; }
    attemptLeaveTrap();
  }

  function tryAutoplayOnFocus() { attemptPlay(); }

  // 영상 이벤트
  if (video) {
    video.addEventListener('contextmenu', e => e.preventDefault());
    video.addEventListener('ratechange', () => { if (dark && !privileged && video.playbackRate !== 1) video.playbackRate = 1; });
    video.addEventListener('seeking', () => {
      if (dark && !privileged && st.phase === 'watch' && video.currentTime > st.allowedTime + 0.5) {
        try { video.currentTime = st.allowedTime; } catch { /* noop */ }
      }
    });
    video.addEventListener('timeupdate', () => {
      if (dark && !privileged && st.phase === 'watch' && video.currentTime > st.allowedTime + 1.0) {
        try { video.currentTime = st.allowedTime; } catch { /* noop */ }
      }
    });
    video.addEventListener('playing', () => { if (st.phase === 'watch') hidePlayButton(); });
    video.addEventListener('pause', () => {
      if (dark && !privileged && st.phase === 'watch' && st.front && !st.confirming && !video.ended) {
        showPlayButton('▶ 계속 보기');
      }
    });
    video.addEventListener('ended', () => {
      if (dark && !privileged && st.phase === 'watch') { st.watched = watchNeed; unlock(); }
    });
    video.addEventListener('click', () => {
      if (privileged || !dark) return; // 컨트롤 바가 처리
      if (st.phase !== 'watch' || st.confirming || !st.front) return;
      if (video.paused) attemptPlay(); else { try { video.pause(); } catch { /* noop */ } }
    });
    playBtn.addEventListener('click', () => attemptPlay());
    soundBtn.addEventListener('click', () => {
      st.muted = !st.muted;
      video.muted = st.muted;
      soundBtn.textContent = st.muted ? '🔇 소리 켜기' : '🔊 소리 끄기';
    });
  }

  // 닫기·숨김 버튼
  miniX.addEventListener('click', () => attemptLeaveTrap());
  normalX.addEventListener('click', () => closeNormally());
  previewCloseBtn.addEventListener('click', () => close());
  bigClose.addEventListener('click', () => { if (privileged) closeNormally(); });
  stayBtn.addEventListener('click', () => hideConfirm(true));
  leaveBtn.addEventListener('click', leaveByUser);
  hideDayBtn.addEventListener('click', () => closeNormally({ hide: 'day' }));
  hideAlwaysBtn.addEventListener('click', () => closeNormally({ hide: 'always' }));
  closeBtn.addEventListener('click', () => closeNormally());

  // 배경 클릭
  root.addEventListener('click', e => {
    if (e.target !== root) return;
    if (privileged || !dark) { closeNormally(); return; }
    attemptLeaveTrap();
  });

  document.addEventListener('keydown', onKeydown);
  window.addEventListener('focus', tryAutoplayOnFocus);

  // 시청 카운트다운 타이머(메모리 변수만 사용 · 새로고침하면 0초부터)
  st.lastTickAt = performance.now();
  st.timer = window.setInterval(() => {
    if (st.closed) return;
    const nowMs = performance.now();
    const wall = (nowMs - st.lastTickAt) / 1000;
    st.lastTickAt = nowMs;
    if (dark && !privileged && st.phase === 'watch') {
      if (!st.front || document.visibilityState !== 'visible' || st.confirming) {
        if (video) st.lastTime = video.currentTime || 0;
        return;
      }
      if (video) {
        const cur = video.currentTime || 0;
        const delta = cur - st.lastTime;
        st.lastTime = cur;
        const playing = !video.paused && !video.ended && !video.seeking;
        if (playing && delta > 0 && delta <= 0.6) {
          st.watched = Math.min(watchNeed, st.watched + delta);
          if (cur > st.allowedTime) st.allowedTime = cur;
        } else if (delta > 0.6 && cur > st.allowedTime + 0.5) {
          try { video.currentTime = st.allowedTime; } catch { /* noop */ }
        }
      } else {
        st.watched = Math.min(watchNeed, st.watched + Math.min(wall, 0.5));
      }
      updateLockHud();
      if (st.watched >= watchNeed) unlock();
    } else if (video && st.front && !st.confirming && video.paused && !video.ended && !video.seeking && document.visibilityState === 'visible') {
      // 자동재생이 막힌 경우 재시도(사용자 조작 전에는 브라우저가 거부할 수 있음)
      st.lastTime = video.currentTime || 0;
    }
  }, 100);

  // 초기 HUD
  if (watchNeed > 0) {
    lockBox.hidden = false;
    updateLockHud();
  }
  syncFooter();

  // 스택 등록
  registerPromo(promoId, {
    el: root,
    priority: Number.isFinite(Number(ad.priority)) ? Number(ad.priority) : 15,
    onFront: () => { st.front = true; attemptPlay(); },
    onBack: () => {
      st.front = false;
      if (video && !video.paused) { try { video.pause(); } catch { /* noop */ } }
    }
  });
  openPromo(promoId);

  return { root, ad, privileged, preview, promoId, close: () => close(), destroy: () => close(true) };
}

function mountAd(ad, opts = {}) {
  return createAdDialog(ad, opts);
}

/** 개발자 미리보기: 현재 폼 내용을 실제 렌더러로 화면 중앙에 띄운다. */
export function openAdPreview(ad, options = {}) {
  closeAdPreview();
  const ctrl = createAdDialog(ad, { privileged: !!options.privileged, preview: true, onClosed: options.onClosed });
  previewCtrl = ctrl;
  return ctrl;
}

export function closeAdPreview() {
  if (previewCtrl) {
    const c = previewCtrl;
    previewCtrl = null;
    try { c.destroy(); } catch { /* noop */ }
  }
}

export function isAdPreviewOpen() { return !!previewCtrl; }

async function loadActiveAds(page) {
  let data = null;
  try {
    data = await listActivePopupAds(page, getBankToken());
  } catch {
    return; // 92번 SQL 미적용·네트워크 오류 등은 조용히 넘긴다.
  }
  const ads = Array.isArray(data?.ads) ? data.ads : [];
  const privileged = data?.is_tester_or_above === true;
  for (const ad of ads) {
    if (!ad || !ad.id || !String(ad.title || '').trim()) continue;
    if ($id(`dyn-promo-${ad.id}`)) continue;
    if (isAdHidden(ad)) continue;
    mountAd(ad, { privileged });
  }
}

function init() {
  if (typeof document === 'undefined' || !document.body) return;
  const page = document.body.dataset.promoPage || document.documentElement.dataset.promoPage || '';
  if (!POPUP_PAGES.includes(page)) return;
  const run = () => { loadActiveAds(page); };
  if (penaltyBusy()) {
    window.addEventListener('gemu-penalty-check-done', run, { once: true });
    return;
  }
  run();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

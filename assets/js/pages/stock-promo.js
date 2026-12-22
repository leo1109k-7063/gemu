// 홈 화면 ACX 신규 상장(육망성전자 HSEX · 선경기술 SKTC) 홍보 팝업 (네이버 지도식 중앙 모달).
//  - [닫기]: 저장하지 않고 닫음 → 홈 화면에 올 때마다 다시 뜸.
//  - [하루 안 보기]: 24시간 뒤 만료 타임스탬프를 localStorage에 저장 → 24시간 동안은 뜨지 않음.
//  - 84번 페널티 안내 팝업(penalty-notice.js)이 먼저 열리면 그 팝업을 닫은 뒤에 표시합니다.
//  - 도박 근절 캠페인 팝업(gambling-promo.js)과는 promo-stack으로 겹쳐 쌓입니다(이 팝업이 위, 도박 근절이 뒤).
//    이 팝업을 닫으면 뒤에 겹쳐 있던 도박 근절 팝업이 앞으로 드러납니다.
//  - 이전 "ACX 정식 오픈" 팝업(gemu-stock-promo-hide-until)에서 하루 안 보기를 눌렀던 사용자에게도
//    이번 신규 상장 팝업이 새로 보이도록 숨김 키를 새 키로 분리했습니다.
import { registerPromo, openPromo, closePromo, isPromoFront } from './promo-stack.js?v=20261222promo1';

const HIDE_KEY = 'gemu-stock-promo-ipo-hsex-sktc-hide-until';
const DAY_MS = 24 * 60 * 60 * 1000;
const $ = id => document.getElementById(id);

function hideUntil() {
  try { return Number(localStorage.getItem(HIDE_KEY) || 0) || 0; } catch { return 0; }
}

function otherModalOpen() {
  return !!document.querySelector('dialog[open], .coin-dialog-backdrop:not([hidden])');
}

function penaltyNoticeBusy() {
  const state = document.documentElement.dataset.penaltyNotice;
  return state === 'checking' || state === 'open';
}

function closeStockPromo(hideForDay) {
  const modal = $('stock-promo');
  if (!modal) return;
  if (hideForDay) {
    try { localStorage.setItem(HIDE_KEY, String(Date.now() + DAY_MS)); } catch { /* 저장 불가 시에도 닫기 */ }
  }
  closePromo('stock-promo');
}

function tryShowPromo() {
  const modal = $('stock-promo');
  if (!modal || !modal.hidden) return;
  if (penaltyNoticeBusy() || hideUntil() > Date.now() || otherModalOpen()) { closePromo('stock-promo'); return; }
  openPromo('stock-promo');
}

function init() {
  const modal = $('stock-promo');
  if (!modal) return;
  registerPromo('stock-promo', { el: modal, priority: 20 });
  $('stock-promo-hide')?.addEventListener('click', () => closeStockPromo(true));
  $('stock-promo-close')?.addEventListener('click', () => closeStockPromo(false));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !modal.hidden && isPromoFront('stock-promo')) closeStockPromo(false);
  });
  if (penaltyNoticeBusy()) {
    modal.hidden = true;
    window.addEventListener('gemu-penalty-check-done', () => tryShowPromo(), { once: true });
    return;
  }
  tryShowPromo();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

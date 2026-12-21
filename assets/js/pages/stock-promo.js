// 홈 화면 ACX 신규 상장(육망성전자 HSEX · 선경기술 SKTC) 홍보 팝업 (네이버 지도식 중앙 모달).
//  - [닫기]: 저장하지 않고 닫음 → 홈 화면에 올 때마다 다시 뜸.
//  - [하루 안 보기]: 24시간 뒤 만료 타임스탬프를 localStorage에 저장 → 24시간 동안은 뜨지 않음.
//  - 84번 페널티 안내 팝업(penalty-notice.js)이 먼저 열리면 그 팝업을 닫은 뒤에 표시합니다.
//  - 이전 "ACX 정식 오픈" 팝업(gemu-stock-promo-hide-until)에서 하루 안 보기를 눌렀던 사용자에게도
//    이번 신규 상장 팝업이 새로 보이도록 숨김 키를 새 키로 분리했습니다.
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

function closePromo(hideForDay) {
  const modal = $('stock-promo');
  if (!modal) return;
  if (hideForDay) {
    try { localStorage.setItem(HIDE_KEY, String(Date.now() + DAY_MS)); } catch { /* 저장 불가 시에도 닫기 */ }
  }
  modal.hidden = true;
}

function tryShowPromo() {
  const modal = $('stock-promo');
  if (!modal || !modal.hidden) return;
  if (penaltyNoticeBusy() || hideUntil() > Date.now() || otherModalOpen()) { modal.hidden = true; return; }
  modal.hidden = false;
}

function init() {
  const modal = $('stock-promo');
  if (!modal) return;
  $('stock-promo-hide')?.addEventListener('click', () => closePromo(true));
  $('stock-promo-close')?.addEventListener('click', () => closePromo(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closePromo(false); });
  if (penaltyNoticeBusy()) {
    modal.hidden = true;
    window.addEventListener('gemu-penalty-check-done', () => tryShowPromo(), { once: true });
    return;
  }
  tryShowPromo();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

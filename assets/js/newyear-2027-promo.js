/* =========================================================
   2027 정미년(丁未年) 기념 페이지 이동 팝업 홍보 — 증권 탭(stock.html) 전용
   - stock.html 에서 딱 1줄만 불러 쓴다:
       <script src="assets/js/newyear-2027-promo.js?v=2027ny1"></script>
   - KST 기준 2027-01-01 00:00:00 ~ 23:59:59 하루 동안만 자동 표시한다.
     (2026-12-31, 2027-01-02 이후에는 아무것도 하지 않는다)
   - ?ny2027=preview 가 붙어 있으면 날짜와 무관하게 즉시 표시 (검증·미리보기용)
   - 한 세션에 한 번 닫으면 다시 뜨지 않는다:
       sessionStorage['gemu_ny2027_stock_closed'] = '2027-01-01'
   - DB/SQL/기존 스크립트 변경 없음. 스타일도 이 파일이 직접 주입한다.
   ========================================================= */
(function () {
  'use strict';
  if (window.__gemuNewyear2027Promo) return;
  window.__gemuNewyear2027Promo = true;

  var EVENT_DATE = '2027-01-01';
  var CLOSED_KEY = 'gemu_ny2027_stock_closed';
  var TARGET = 'newyear-2027.html';

  // 이벤트 페이지 자신에서는 절대 뜨지 않는다
  if (/newyear-2027\.html$/i.test(location.pathname || '')) return;

  var preview = false;
  try {
    preview = new URLSearchParams(location.search || '').get('ny2027') === 'preview';
  } catch (e) {}

  if (!preview) {
    // KST(UTC+9, 서머타임 없음) 기준 오늘 날짜
    var kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
    var y = kst.getUTCFullYear();
    var m = kst.getUTCMonth() + 1;
    var d = kst.getUTCDate();
    var date = y + '-' + (m < 10 ? '0' + m : m) + '-' + (d < 10 ? '0' + d : d);
    if (date !== EVENT_DATE) return;
  }

  // 한 세션에 한 번 닫았으면(미리보기 포함) 다시 띄우지 않는다
  try {
    if (sessionStorage.getItem(CLOSED_KEY) === EVENT_DATE) return;
  } catch (e) {}

  var STYLE_ID = 'gemu-ny2027-promo-style';
  var CSS = [
    '.ny27-overlay{position:fixed;inset:0;z-index:9500;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;background:rgba(8,4,10,.72);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);animation:ny27-fade .18s ease-out}',
    '.ny27-card{position:relative;box-sizing:border-box;width:min(92vw,360px);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow:auto;padding:20px 18px 18px;border-radius:18px;border:2px solid #e8b64c;background:linear-gradient(160deg,#2a0b10 0%,#16070a 58%,#260f0a 100%);box-shadow:0 0 0 1px rgba(232,182,76,.35),0 18px 50px rgba(0,0,0,.6),inset 0 0 34px rgba(190,32,40,.28);color:#fff7e6;text-align:center;font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif;animation:ny27-pop .24s cubic-bezier(.2,.9,.3,1.15)}',
    '.ny27-badge{display:inline-block;padding:4px 11px;border-radius:999px;border:1px solid #f3d27a;background:rgba(200,30,40,.92);color:#ffe9b0;font-size:12px;font-weight:700;letter-spacing:.02em;line-height:1.4}',
    '.ny27-title{margin:12px 0 8px;color:#ffd76a;font-size:clamp(19px,5.4vw,22px);font-weight:800;line-height:1.35;word-break:keep-all}',
    '.ny27-desc{margin:0 0 16px;color:#f4e6cf;font-size:14px;line-height:1.62;word-break:keep-all}',
    '.ny27-actions{display:flex;gap:8px;align-items:stretch}',
    '.ny27-go{flex:1;display:flex;align-items:center;justify-content:center;min-height:46px;padding:11px 10px;border-radius:12px;border:1px solid #ffd76a;background:linear-gradient(180deg,#e63946,#b81d2a);color:#fff;font-size:15px;font-weight:800;text-decoration:none;box-shadow:0 4px 14px rgba(184,29,42,.45)}',
    '.ny27-go:hover{filter:brightness(1.08)}',
    '.ny27-close{flex:0 0 auto;min-height:46px;padding:11px 16px;border-radius:12px;border:1px solid rgba(232,182,76,.6);background:rgba(255,255,255,.04);color:#e8c98a;font-size:14px;font-weight:700;cursor:pointer}',
    '.ny27-close:hover{background:rgba(232,182,76,.12)}',
    '.ny27-go:focus-visible,.ny27-close:focus-visible{outline:2px solid #ffe9b0;outline-offset:2px}',
    '@keyframes ny27-fade{from{opacity:0}to{opacity:1}}',
    '@keyframes ny27-pop{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}',
    '@media (prefers-reduced-motion:reduce){.ny27-overlay,.ny27-card{animation:none}}'
  ].join('\n');

  function render() {
    if (document.getElementById('ny27-overlay')) return;

    if (!document.getElementById(STYLE_ID)) {
      var style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      (document.head || document.documentElement).appendChild(style);
    }

    var overlay = document.createElement('div');
    overlay.id = 'ny27-overlay';
    overlay.className = 'ny27-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'ny27-title');
    overlay.setAttribute('aria-describedby', 'ny27-desc');

    var card = document.createElement('div');
    card.className = 'ny27-card';

    var badge = document.createElement('span');
    badge.className = 'ny27-badge';
    badge.textContent = '2027.01.01 · 하루 한정';

    var title = document.createElement('h2');
    title.id = 'ny27-title';
    title.className = 'ny27-title';
    title.textContent = '🎆 2027 丁未年 · 정미년 기념 선물!';

    var desc = document.createElement('p');
    desc.id = 'ny27-desc';
    desc.className = 'ny27-desc';
    desc.textContent = '오늘 하루 무료 지급! 복주머니 · 정미년 배경 · 붉은 양 슈트 · 2027 기념 펫 4종을 받아 가세요.';

    var actions = document.createElement('div');
    actions.className = 'ny27-actions';

    var go = document.createElement('a');
    go.className = 'ny27-go';
    go.href = TARGET;
    go.textContent = '받으러 가기';

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ny27-close';
    closeBtn.textContent = '닫기';

    actions.appendChild(go);
    actions.appendChild(closeBtn);
    card.appendChild(badge);
    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(actions);
    overlay.appendChild(card);

    function close() {
      try { sessionStorage.setItem(CLOSED_KEY, EVENT_DATE); } catch (e) {}
      document.removeEventListener('keydown', onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }

    function onKey(ev) {
      if (ev.key === 'Escape') close();
    }

    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', function (ev) {
      if (ev.target === overlay) close();
    });
    document.addEventListener('keydown', onKey);

    document.body.appendChild(overlay);
    try { go.focus(); } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', render);
  } else {
    render();
  }
})();

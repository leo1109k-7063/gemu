/* =========================================================
   2027 정미년(丁未年) 신정 기념 페이지 자동 이동 게이트
   - index.html 에서 딱 1줄만 불러 쓴다: <script src="assets/js/newyear-2027-gate.js?v=2027nyg2"></script>
   - 2027-01-01 00:00:00 ~ 23:59:59 (KST) 하루 동안은
     홈(index.html · /gemu/ 등)에 올 때마다 무조건 newyear-2027.html 로 이동한다.
     · 그 밖의 날짜(2026-12-31, 2027-01-02 …)에는 아무 일도 하지 않는다.
   - 방문 기록(localStorage/sessionStorage['gemu_ny2027_seen'])은 읽지도 쓰지도 않는다.
     (예전 기록이 남아 있어도 무시)
   - URL 처리:
     · ?ny2027=skip    → 이 요청 1번만 홈 진입을 허용하고, history.replaceState 로
                         쿼리스트링에서 ny2027=skip 을 지운다. 저장하지 않으므로
                         다음에 홈을 다시 열거나 새로고침하면 또 newyear-2027.html 로 이동한다.
     · ?ny2027=preview → 날짜와 무관하게 newyear-2027.html?ny2027=preview 로 이동 (테스트용)
   - 무한 리다이렉트 방지: newyear-2027.html 자체에는 이 스크립트를 넣지 않는다.
   ========================================================= */
(function () {
  'use strict';
  if (window.__gemuNewyear2027Gate) return;
  window.__gemuNewyear2027Gate = true;

  var EVENT_DATE = '2027-01-01';
  var TARGET = 'newyear-2027.html';

  // 이벤트 페이지 자신에서는 절대 동작하지 않는다 (리다이렉트 루프 방지)
  if (/newyear-2027\.html$/i.test(location.pathname || '')) return;

  var params = new URLSearchParams(location.search || '');
  var mode = params.get('ny2027');

  // 미리보기: 명시적으로 요청한 경우에만 날짜와 무관하게 이벤트 페이지를 연다
  if (mode === 'preview') {
    location.replace(TARGET + '?ny2027=preview');
    return;
  }

  // KST(UTC+9, 서머타임 없음) 기준 날짜 구하기 — new Date() 를 쓰므로 시계 모킹 테스트에도 그대로 반영된다
  var kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  var y = kst.getUTCFullYear();
  var m = kst.getUTCMonth() + 1;
  var d = kst.getUTCDate();
  var date = y + '-' + (m < 10 ? '0' + m : m) + '-' + (d < 10 ? '0' + d : d);

  // 오늘(2027-01-01 KST)이 아니면 아무 일도 하지 않는다
  if (date !== EVENT_DATE) return;

  // ?ny2027=skip → 이 요청 1번만 홈 진입 허용 + 주소창에서 ny2027=skip 제거 (저장 안 함)
  if (mode === 'skip') {
    try {
      params.delete('ny2027');
      var qs = params.toString();
      var cleaned = location.pathname + (qs ? '?' + qs : '') + (location.hash || '');
      if (window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(window.history.state, '', cleaned);
      }
    } catch (e) {}
    return;
  }

  // 그 외에는 그날 홈에 올 때마다 무조건 이동
  location.replace(TARGET);
})();

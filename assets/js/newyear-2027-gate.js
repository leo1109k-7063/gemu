/* =========================================================
   2027 정미년(丁未年) 신정 기념 페이지 자동 이동 게이트
   - index.html 에서 딱 1줄만 불러 쓴다: <script src="assets/js/newyear-2027-gate.js?v=2027ny1"></script>
   - 2027-01-01 00:00:00 ~ 23:59:59 (KST) 에만 동작한다.
     · 그 밖의 날짜(2026-12-31, 2027-01-02 …)에는 아무 일도 하지 않는다.
   - 그날 처음 온 브라우저/계정은 newyear-2027.html 로 1회 이동하고,
     이미 본 브라우저(localStorage/sessionStorage['gemu_ny2027_seen'] === '2027-01-01')는 홈에 머문다.
   - URL 처리:
     · ?ny2027=skip    → 오늘 하루 더 이상 이동하지 않는다 (sessionStorage + localStorage 에 오늘 날짜 기록 후 홈 유지)
     · ?ny2027=preview → 날짜·방문 기록과 무관하게 미리보기로 newyear-2027.html 을 연다 (기록을 남기지 않음 · 테스트용)
   - 무한 리다이렉트 방지: 이동 전에 seen 을 먼저 기록하고, newyear-2027.html 자체에는 이 스크립트를 넣지 않는다.
   ========================================================= */
(function () {
  'use strict';
  if (window.__gemuNewyear2027Gate) return;
  window.__gemuNewyear2027Gate = true;

  var EVENT_DATE = '2027-01-01';
  var KEY = 'gemu_ny2027_seen';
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

  function readSeen() {
    var v = null;
    try { v = localStorage.getItem(KEY); } catch (e) {}
    if (v === EVENT_DATE) return v;
    try { v = sessionStorage.getItem(KEY); } catch (e) {}
    return v;
  }

  function markSeen() {
    try { localStorage.setItem(KEY, EVENT_DATE); } catch (e) {}
    try { sessionStorage.setItem(KEY, EVENT_DATE); } catch (e) {}
  }

  // ?ny2027=skip → 오늘 하루 홈 유지 (다시 이동하지 않도록 오늘 날짜 기록)
  if (mode === 'skip') {
    markSeen();
    return;
  }

  // 그날 이미 본 브라우저/계정이면 홈 유지
  if (readSeen() === EVENT_DATE) return;

  // 처음 온 경우: 먼저 기록하고 1회만 이동
  markSeen();
  location.replace(TARGET);
})();

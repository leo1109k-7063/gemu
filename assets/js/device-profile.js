/* =========================================================
   기기 · 화면 비율 감지 공통 유틸 (2026-12-21 · 비율 우선 개정)
   ---------------------------------------------------------
   · 화면에 아무것도 그리지 않습니다. <html>의 data-* 속성과
     CSS 변수만 갱신해 responsive.css 가 기기 유형·비율별 규칙을 쓸 수 있게 합니다.
   · 핵심 기준은 "절대 크기"가 아니라 "화면 비율(width / height)"입니다.
     같은 비율이면 화면 크기가 달라도 같은 레이아웃 규칙이 적용됩니다.
       - data-ratio-class: tall(9:19.5~21 등 초세로) | portrait(9:16, 2:3, 3:4, 5:8 등)
                           | square(1:1, 10:7 등 준정방형) | landscape(4:3, 3:2, 16:10, 16:9)
                           | ultrawide(19.5:9, 21:9 가로)
       - data-ratio: 깔끔한 정수비로 떨어지면 그 비율 이름(예: 16:9, 6:13, 5:8, 13:6)
       - data-ratio-exact: true(정수비) | false(무한소수·비정형 비율 → 이 기기들만 절대 px 로 보완)
   · 절대 크기 예외(무한소수 비율 기기 + 최소 폭·극저높이 보호):
       iPhone Duo 접힘 382×580 / 594×368, 펼침 669×867 / 951×585,
       360px 초소형 폭, 368~402px 극저높이 하한.
   · data-device: phone-narrow(<=385) | phone | foldable-inner | tablet | desktop | desktop-wide
   · data-orientation: portrait | landscape
   · data-compact-height: true (높이 <= 500px) | false
   · data-foldable: dual (가로로 나뉜 두 화면) | none
   · data-foldable-guard: center (펼친 폴더블 가로 — 중앙 힌지 보호)
   · CSS 변수: --app-vw --app-vh --app-h --app-vmin --app-vmax --aspect
               --hinge-x/left/right
   ========================================================= */
(function () {
  'use strict';
  var root = document.documentElement;
  if (!root || root.dataset.deviceProfileReady === '1') return;
  root.dataset.deviceProfileReady = '1';

  var raf = 0;
  var probe = null;

  // 깔끔한(정수) 비율 목록 — 0.5% 허용 오차로 기기 비율을 판정한다.
  // (예: iPhone 18 Pro 402×874 는 6:13=9:19.5 로, 오차 0.33%)
  var CLEAN_RATIOS = [
    ['21:9', 21 / 9], ['19.5:9', 19.5 / 9],
    ['16:9', 16 / 9], ['16:10', 16 / 10], ['3:2', 3 / 2], ['4:3', 4 / 3], ['5:4', 5 / 4],
    ['10:7', 10 / 7], ['1:1', 1],
    ['9:21', 9 / 21], ['9:19.5', 9 / 19.5], ['9:16', 9 / 16], ['10:16', 10 / 16], ['2:3', 2 / 3],
    ['3:4', 3 / 4], ['4:5', 4 / 5], ['5:8', 5 / 8], ['7:10', 7 / 10]
  ];

  function num(value) {
    var n = parseFloat(value);
    return isFinite(n) ? n : 0;
  }

  function mq(query) {
    try { return !!(window.matchMedia && window.matchMedia(query).matches); } catch (e) { return false; }
  }

  function isCoarse() {
    if (mq('(pointer: coarse)')) return true;
    return (navigator.maxTouchPoints || 0) > 0 && !mq('(pointer: fine)');
  }

  function classifyRatio(width, height) {
    var r = width / height;
    var best = null, bestErr = Infinity;
    for (var i = 0; i < CLEAN_RATIOS.length; i++) {
      var err = Math.abs(CLEAN_RATIOS[i][1] - r) / r;
      if (err < bestErr) { bestErr = err; best = CLEAN_RATIOS[i][0]; }
    }
    // 1:1 은 5:4/4:5 와 겹치지 않게 더 엄격하게
    var exact = bestErr <= 0.005;
    if (best === '1:1' && bestErr > 0.004) exact = false;
    var ratioClass;
    if (r < 0.60) ratioClass = 'tall';                // 9:16 · 9:19.5 · 9:21 · 6:13 초세로·세로 폰
    else if (r < 0.86) ratioClass = 'portrait';       // 2:3 · 3:4 · 5:8 · 접힘/펼침 폴더블
    else if (r <= 1.16) ratioClass = 'square';        // 1:1 · 10:7 준정방형
    else if (r < 1.9) ratioClass = 'landscape';       // 4:3 · 3:2 · 16:10 · 16:9
    else ratioClass = 'ultrawide';                    // 19.5:9 · 21:9 가로
    return { ratio: exact ? best : null, exact: exact, ratioClass: ratioClass, value: r };
  }

  function measureHinge(width) {
    if (!mq('(horizontal-viewport-segments: 2)')) return null;
    if (!probe) {
      probe = document.createElement('div');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;contain:strict;';
      root.appendChild(probe);
    }
    probe.style.width = 'env(viewport-segment-width 0 0)';
    var leftWidth = num(getComputedStyle(probe).width);
    probe.style.width = '0px';
    probe.style.left = 'env(viewport-segment-left 1 0)';
    var hingeX = num(getComputedStyle(probe).left);
    probe.style.left = '0px';
    if (!(leftWidth > 0) || !(hingeX > 0)) return null;
    return { x: hingeX, left: leftWidth, right: Math.max(0, width - hingeX - leftWidth) };
  }

  function apply() {
    raf = 0;
    var width = window.innerWidth || root.clientWidth || 360;
    var height = window.innerHeight || root.clientHeight || 640;
    var shortSide = Math.min(width, height);
    var coarse = isCoarse();
    var ratio = classifyRatio(width, height);
    var device;

    // 기기 유형(절대 크기 기준은 "비율이 정수가 아닌 기기"와 최소 폭·극저높이 보호에만 사용)
    if (width <= 385) device = 'phone-narrow';              // 360px 초소형 폭 하한
    else if (width <= 600) device = 'phone';                // Duo 접힘·소형 폰
    else if (height <= 500) device = 'phone';               // 폰 가로(780×360, 874×402, 956×440)
    else if (shortSide < 700) device = 'foldable-inner';    // 펼친 폴더블(669×867, 951×585)
    else if (coarse && width <= 1480) device = 'tablet';
    else if (width >= 1920) device = 'desktop-wide';
    else device = 'desktop';

    root.dataset.device = device;
    root.dataset.deviceClass = device;
    root.dataset.orientation = width > height ? 'landscape' : 'portrait';
    root.dataset.compactHeight = height <= 500 ? 'true' : 'false';
    root.dataset.touch = coarse ? 'true' : 'false';
    root.dataset.ratioClass = ratio.ratioClass;
    root.dataset.ratio = ratio.ratio || 'custom';
    root.dataset.ratioExact = ratio.exact ? 'true' : 'false';

    var hinge = measureHinge(width);
    if (hinge) {
      root.dataset.foldable = 'dual';
      root.dataset.hinge = 'vertical';
      root.style.setProperty('--hinge-x', hinge.x + 'px');
      root.style.setProperty('--hinge-left', hinge.left + 'px');
      root.style.setProperty('--hinge-right', hinge.right + 'px');
    } else {
      root.dataset.foldable = 'none';
      delete root.dataset.hinge;
      root.style.removeProperty('--hinge-x');
      root.style.removeProperty('--hinge-left');
      root.style.removeProperty('--hinge-right');
    }

    // 접지 않고 펼친 폴더블(iPhone Duo 펼침 669×867 / 951×585) 가로: 중앙 힌지 보호
    if (device === 'foldable-inner' && width > height) root.dataset.foldableGuard = 'center';
    else delete root.dataset.foldableGuard;

    root.style.setProperty('--app-vw', (width / 100) + 'px');
    root.style.setProperty('--app-vh', (height / 100) + 'px');
    root.style.setProperty('--app-h', height + 'px');
    root.style.setProperty('--app-vmin', (shortSide / 100) + 'px');
    root.style.setProperty('--app-vmax', (Math.max(width, height) / 100) + 'px');
    root.style.setProperty('--aspect', String(Math.round(ratio.value * 10000) / 10000));
  }

  function schedule() {
    if (raf) return;
    raf = (window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); })(apply);
  }

  apply();

  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('orientationchange', schedule, { passive: true });
  window.addEventListener('pageshow', schedule);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', schedule, { passive: true });
  try {
    var twoScreen = window.matchMedia('(horizontal-viewport-segments: 2)');
    if (twoScreen.addEventListener) twoScreen.addEventListener('change', schedule);
    else if (twoScreen.addListener) twoScreen.addListener(schedule);
  } catch (e) {}
})();

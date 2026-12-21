/* =========================================================
   기기 · 화면 크기 감지 공통 유틸 (2026-12-21)
   ---------------------------------------------------------
   · 화면에 아무것도 그리지 않습니다. <html>의 data-* 속성과
     CSS 변수만 갱신해 responsive.css 가 기기 유형별 규칙을 쓸 수 있게 합니다.
   · data-device: phone-narrow(<=385) | phone | foldable-inner | tablet | desktop | desktop-wide
   · data-orientation: portrait | landscape
   · data-compact-height: true (높이 <= 500px) | false
   · data-foldable: dual (가로로 나뉜 두 화면) | none
   · data-foldable-guard: center (펼친 폴더블 가로 — 중앙 힌지 보호)
   · CSS 변수: --app-vw(1vw px) --app-vh(1vh px) --app-h, --hinge-x/left/right
   ========================================================= */
(function () {
  'use strict';
  var root = document.documentElement;
  if (!root || root.dataset.deviceProfileReady === '1') return;
  root.dataset.deviceProfileReady = '1';

  var raf = 0;
  var probe = null;

  function num(value) {
    var n = parseFloat(value);
    return isFinite(n) ? n : 0;
  }

  function mq(query) {
    try {
      return !!(window.matchMedia && window.matchMedia(query).matches);
    } catch (e) {
      return false;
    }
  }

  function isCoarse() {
    if (mq('(pointer: coarse)')) return true;
    return (navigator.maxTouchPoints || 0) > 0 && !mq('(pointer: fine)');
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
    return {
      x: hingeX,
      left: leftWidth,
      right: Math.max(0, width - hingeX - leftWidth)
    };
  }

  function apply() {
    raf = 0;
    var width = window.innerWidth || root.clientWidth || 360;
    var height = window.innerHeight || root.clientHeight || 640;
    var shortSide = Math.min(width, height);
    var coarse = isCoarse();
    var device;

    if (width <= 385) device = 'phone-narrow';
    else if (width <= 600) device = 'phone';
    else if (height <= 500) device = 'phone';            // 폰 가로(예: 780×360, 874×402, 956×440)
    else if (shortSide < 700) device = 'foldable-inner';  // 펼친 폴더블(669×867, 951×585)
    else if (coarse && width <= 1480) device = 'tablet';
    else if (width >= 1920) device = 'desktop-wide';
    else device = 'desktop';

    root.dataset.device = device;
    root.dataset.deviceClass = device;
    root.dataset.orientation = width > height ? 'landscape' : 'portrait';
    root.dataset.compactHeight = height <= 500 ? 'true' : 'false';
    root.dataset.touch = coarse ? 'true' : 'false';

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

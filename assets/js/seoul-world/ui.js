// HUD · 미니맵 · 빠른 이동 · 168종 스킨 갤러리(접기 가능)
import { avatarSVG } from '../avatar.js?v=71fix2';
import { PARTS, SLOTS, SLOT_NAMES, DEFAULTS } from '../avatar-parts.js?v=71fix2';

const $ = (id) => document.getElementById(id);

const MINI_PALETTE = {
  0: [109, 183, 88], 2: [47, 129, 185], 3: [86, 122, 74], 6: [80, 84, 92],
  8: [52, 55, 62], 81: [214, 168, 96], 82: [224, 130, 70], 51: [156, 107, 63],
};

export function initUI({ map, controls, onEquip, onResetAvatar, onRandomAvatar }) {
  let currentAvatar = { ...DEFAULTS };
  let activeSlot = 'outfit';
  let dresserOpen = false;
  let toastTimer = null;
  let mapBase = null;
  let lastMini = 0;
  let lastFps = 0;

  /* ---------- 미니맵 ---------- */
  const mini = $('minimap');
  const mctx = mini ? mini.getContext('2d') : null;
  function buildMapBase() {
    const c = document.createElement('canvas');
    c.width = map.size; c.height = map.size;
    const x = c.getContext('2d');
    const img = x.createImageData(map.size, map.size);
    for (let i = 0; i < map.grid.length; i++) {
      const col = MINI_PALETTE[map.grid[i]] || [109, 183, 88];
      img.data[i * 4] = col[0]; img.data[i * 4 + 1] = col[1]; img.data[i * 4 + 2] = col[2]; img.data[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    mapBase = c;
  }
  buildMapBase();

  function drawMini(st) {
    if (!mctx || !mapBase) return;
    const W = mini.width, H = mini.height;
    const sc = W / map.size;
    mctx.clearRect(0, 0, W, H);
    mctx.imageSmoothingEnabled = true;
    mctx.drawImage(mapBase, 0, 0, W, H);
    // 랜드마크 점
    for (const lm of map.landmarks) {
      mctx.beginPath();
      mctx.arc(lm.x * sc, lm.y * sc, lm.id === 'gwanghwamun' ? 3.2 : 2.5, 0, Math.PI * 2);
      mctx.fillStyle = '#ffd24a';
      mctx.fill();
      mctx.strokeStyle = 'rgba(20,24,36,0.9)';
      mctx.lineWidth = 1;
      mctx.stroke();
    }
    // 카메라 시야 부채꼴
    const px = (st.x / 4 + 250) * sc, py = (st.z / 4 + 250) * sc;
    const camDir = Math.atan2(-Math.cos(st.yaw), -Math.sin(st.yaw)); // map x→right, z→down
    mctx.beginPath();
    mctx.moveTo(px, py);
    mctx.arc(px, py, 22, camDir - 0.5, camDir + 0.5);
    mctx.closePath();
    mctx.fillStyle = 'rgba(255,255,255,0.22)';
    mctx.fill();
    // 플레이어 화살표
    const dir = Math.atan2(Math.cos(st.facingYaw), Math.sin(st.facingYaw));
    mctx.save();
    mctx.translate(px, py);
    mctx.rotate(dir);
    mctx.beginPath();
    mctx.moveTo(7, 0); mctx.lineTo(-4.5, 4.5); mctx.lineTo(-2, 0); mctx.lineTo(-4.5, -4.5);
    mctx.closePath();
    mctx.fillStyle = '#ff4d4d';
    mctx.fill();
    mctx.strokeStyle = '#ffffff';
    mctx.lineWidth = 1.4;
    mctx.stroke();
    mctx.restore();
  }

  /* ---------- 빠른 이동 ---------- */
  const quickList = $('quickList');
  if (quickList) {
    quickList.replaceChildren();
    for (const lm of map.landmarks) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'quick-btn';
      b.title = lm.desc || lm.name;
      b.dataset.lm = lm.id;
      b.textContent = lm.name;
      b.addEventListener('click', () => {
        controls.travelToLandmark(lm.id);
        toast(`📍 ${lm.name}으로 이동했습니다`);
      });
      quickList.append(b);
    }
  }

  /* ---------- 상단 버튼 ---------- */
  const btnLock = $('btnShiftLock');
  if (btnLock) btnLock.addEventListener('click', () => {
    const on = controls.toggleShiftLock();
    toast(on ? 'Shift Lock 켜짐 — 카메라 방향을 바라봅니다' : 'Shift Lock 꺼짐');
  });
  const btnCam = $('btnCamera');
  if (btnCam) btnCam.addEventListener('click', () => { controls.resetCamera(); toast('카메라 초기화'); });
  const btnDresser = $('btnDresser');
  if (btnDresser) btnDresser.addEventListener('click', () => setDresserOpen(!dresserOpen));
  const btnDresserClose = $('dresserClose');
  if (btnDresserClose) btnDresserClose.addEventListener('click', () => setDresserOpen(false));

  /* ---------- 스킨 갤러리 (168종) ---------- */
  // '배경(bg)'은 요청("배경은 일단 빼고")으로 탭에서 한시적으로 숨김 — PARTS/저장값 호환은 그대로 유지
  const HIDDEN_SLOTS = new Set(['bg']);
  const dresser = $('dresser');
  const tabsEl = $('dresserTabs');
  const itemsEl = $('dresserItems');
  const currentEl = $('dresserCurrent');

  function counted(slot) { return Object.keys(PARTS[slot] || {}).length; }

  function renderTabs() {
    if (!tabsEl) return;
    tabsEl.replaceChildren();
    for (const slot of SLOTS) {
      if (HIDDEN_SLOTS.has(slot)) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot-tab' + (slot === activeSlot ? ' on' : '');
      b.textContent = `${SLOT_NAMES[slot]} ${counted(slot)}`;
      b.addEventListener('click', () => { activeSlot = slot; renderTabs(); renderItems(); });
      tabsEl.append(b);
    }
  }

  function renderItems() {
    if (!itemsEl) return;
    itemsEl.replaceChildren();
    const ids = Object.keys(PARTS[activeSlot] || {});
    for (const id of ids) {
      const part = PARTS[activeSlot][id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skin-item' + (currentAvatar[activeSlot] === id ? ' on' : '');
      btn.dataset.id = id;
      btn.dataset.slot = activeSlot;
      btn.title = `${SLOT_NAMES[activeSlot]} · ${part.name}`;
      const look = { ...currentAvatar, [activeSlot]: id };
      try {
        btn.innerHTML = avatarSVG(look, 40, { label: part.name }) + `<span>${part.name}</span>`;
      } catch (err) {
        btn.textContent = part.name;
      }
      btn.addEventListener('click', () => {
        currentAvatar = { ...currentAvatar, [activeSlot]: id };
        onEquip(activeSlot, id);
        renderItems();
        renderCurrent();
      });
      itemsEl.append(btn);
    }
  }

  function renderCurrent() {
    if (!currentEl) return;
    const lines = SLOTS.filter((s) => !HIDDEN_SLOTS.has(s)).map((s) => `<b>${SLOT_NAMES[s]}</b> ${PARTS[s][currentAvatar[s]]?.name || currentAvatar[s]}`);
    currentEl.innerHTML = lines.join('<br>');
  }

  const btnReset = $('btnResetAvatar');
  if (btnReset) btnReset.addEventListener('click', () => {
    onResetAvatar();
    toast('기본 아바타로 되돌렸습니다');
  });
  const btnRandom = $('btnRandomAvatar');
  if (btnRandom) btnRandom.addEventListener('click', () => {
    onRandomAvatar();
    toast('168종 스킨 랜덤 장착!');
  });

  function setDresserOpen(open) {
    dresserOpen = !!open;
    if (dresser) dresser.classList.toggle('collapsed', !dresserOpen);
    if (btnDresser) btnDresser.classList.toggle('on', dresserOpen);
    if (dresserOpen) { renderTabs(); renderItems(); renderCurrent(); }
  }

  /* ---------- 토스트 ---------- */
  function toast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  /* ---------- HUD 갱신 ---------- */
  function nearestLandmark(tx, ty) {
    let best = null, bd = 1e9;
    for (const lm of map.landmarks) {
      const d = Math.hypot(lm.x - tx, lm.y - ty);
      if (d < bd) { bd = d; best = lm; }
    }
    return { lm: best, d: bd };
  }

  function update(st, fps = 0) {
    lastFps = fps;
    const now = performance.now();
    if (now - lastMini > 110) { drawMini(st); lastMini = now; }
    const areaEl = $('areaName'), coordEl = $('coords'), modeEl = $('modeBadge');
    if (areaEl) {
      const { lm, d } = nearestLandmark(st.tx, st.ty);
      areaEl.textContent = lm && d < 26 ? lm.name : '서울';
    }
    if (coordEl) coordEl.textContent = `타일 (${st.tx}, ${st.ty}) · ${fps ? fps.toFixed(0) + ' fps' : ''}`;
    if (modeEl) {
      const parts = [st.firstPerson ? '1인칭' : '3인칭'];
      if (st.swim) parts.push('수영');
      else if (!st.onGround) parts.push('점프');
      else if (st.running) parts.push('달리기');
      else if (st.moving) parts.push('걷기');
      else parts.push('대기');
      if (st.shiftLock) parts.push('Shift Lock');
      modeEl.textContent = parts.join(' · ');
    }
    if (btnLock) btnLock.classList.toggle('on', st.shiftLock);
    const cross = $('crosshair');
    if (cross) cross.hidden = !st.firstPerson;
  }

  function setAvatar(av, info) {
    currentAvatar = { ...DEFAULTS, ...av };
    const srcEl = $('avatarSource');
    if (srcEl) {
      if (info?.source && info.source !== 'guest') {
        srcEl.textContent = `로그인 아바타 불러옴 · ${info.name || ''} (${info.source === 'student' ? '수업 계정' : '게임 계정'})`;
        srcEl.className = 'avatar-src logged-in';
      } else {
        srcEl.textContent = '게스트 — 기본 아바타 (아래 스킨 갤러리에서 168종 체험)';
        srcEl.className = 'avatar-src guest';
      }
    }
    if (dresserOpen) { renderItems(); renderCurrent(); }
  }

  function refreshDresser() {
    currentAvatar = { ...currentAvatar };
    if (dresserOpen) { renderTabs(); renderItems(); renderCurrent(); }
  }

  function setLoading(text, frac = 0) {
    const t = $('loadText'), b = $('loadBar');
    if (t) t.textContent = text;
    if (b) b.style.width = `${Math.round(frac * 100)}%`;
  }
  function hideLoading() {
    const l = $('loading');
    if (l) { l.classList.add('hide'); setTimeout(() => { l.hidden = true; }, 450); }
  }

  if (dresser) {
    const openByDefault = window.innerWidth > 980;
    setDresserOpen(openByDefault);
  }

  return { update, setAvatar, toast, setLoading, hideLoading, setDresserOpen, refreshDresser, drawMini };
}

// 2027 정미년(丁未年) 신정 기념 페이지 — 4종 무료 아이템 쇼케이스 + 내 아바타 미리보기 + 폭죽 캔버스
// · 아이템 정의는 assets/js/event-2027-items.js 를 동적 import 해서 읽는다 (그 파일은 수정하지 않음).
// · 아바타는 실제 gemu 렌더러(assets/js/avatar.js + avatar-parts.js)를 그대로 쓴다.
// · 지급은 아직 SQL 연결 전이라 CLAIM_ENABLED = false — 아래 두 줄만 바꾸면 즉시 지급 완료로 이어진다.

import { getSession, getBankToken } from '../game-api.js?v=2027ny1';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { mountAvatar, bindReactions, normalize } from '../avatar.js?v=2027ny1';

/* =====================================================================
   지급 설정 (SQL 연결 후 여기만 켜면 됨)
   ---------------------------------------------------------------------
   1) CLAIM_ENABLED = true
   2) CLAIM_RPC 에 지급 SQL 이 만든 RPC 이름을 넣는다 (인자: p_token, p_profile_id)
   ===================================================================== */
const CLAIM_ENABLED = true;
const CLAIM_RPC = 'gemu_claim_newyear_2027';      // 120 SQL · (p_token text) → jsonb
const STATUS_RPC = 'gemu_newyear_2027_status';     // 120 SQL · (p_token text) → jsonb
/* ===================================================================== */

const ITEM_IDS = {
  acc: 'acc_bokjumeoni_2027',
  bg: 'bg_jeongmi_2027',
  outfit: 'outfit_red_sheep_2027',
  pet: 'pet_yeong_2027',
};
const SLOT_LABEL = { acc: '소품', bg: '배경', outfit: '의상', pet: '펫' };
const EVENT_DATE = '2027-01-01';
const PREVIEW = new URLSearchParams(location.search).get('ny2027') === 'preview';

const $ = (id) => document.getElementById(id);
const base = normalize({});
let comboLook = { ...base, ...ITEM_IDS };

/* ---------- 내 아바타(로그인 시) 불러오기 · 실패/비로그인은 기본 아바타 ---------- */
async function fetchMyAvatar() {
  const profile = getSession();
  const token = getBankToken();
  if (!profile || profile.authVersion !== 2 || !profile.id || !token) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_game_shop_roles_20261210`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_token: token, p_profile_id: profile.id }),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || !data.avatar) return null;
    return { avatar: data.avatar, nickname: profile.nickname || '' };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- 히어로: 4종 모두 착용한 아바타 ---------- */
function renderHero() {
  const host = $('ny-my-avatar');
  if (!host) return;
  mountAvatar(host, comboLook, 320, {
    label: '2027 정미년 아이템 4종을 착용한 아바타 미리보기',
    live: true,
  });
}

/* ---------- 4종 아이템 카드 ---------- */
function renderItems(mod) {
  const grid = $('ny-grid');
  if (!grid || !mod) return;
  const meta = mod.EVENT_2027_META;
  const bokIcon = mod.bokjumeoniIconSVG;
  const order = ['acc', 'bg', 'outfit', 'pet'];
  const bySlot = {};
  for (const it of meta.items) bySlot[it.slot] = it;

  grid.innerHTML = order.map((slot, i) => {
    const it = bySlot[slot];
    if (!it) return '';
    return `<article class="ny-card" data-item="${it.id}" data-slot="${slot}" style="--i:${i}">
      <div class="ny-card-vis${slot === 'acc' ? ' is-icon' : ''}" id="ny-vis-${slot}"></div>
      <div class="ny-card-top">
        <h3>${it.name}</h3>
        <span class="ny-kind">${SLOT_LABEL[slot] || slot}</span>
      </div>
      <p class="ny-card-desc">${it.desc}</p>
    </article>`;
  }).join('');

  order.forEach((slot, i) => {
    const host = $(`ny-vis-${slot}`);
    if (!host) return;
    if (slot === 'acc') {
      host.innerHTML = bokIcon(180);
      return;
    }
    if (slot === 'bg') {
      mountAvatar(host, { ...base, bg: ITEM_IDS.bg }, 200, { label: '정미년 배경을 착용한 아바타' });
      return;
    }
    if (slot === 'outfit') {
      mountAvatar(host, { ...base, outfit: ITEM_IDS.outfit }, 200, { label: '붉은 양 슈트를 입은 아바타' });
      return;
    }
    if (slot === 'pet') {
      mountAvatar(host, { ...base, pet: ITEM_IDS.pet }, 200, { label: '2027 기념 펫과 함께 있는 아바타', live: true });
    }
  });
}

/* ---------- 지급 버튼 ---------- */
function setStatus(text, kind = '') {
  const el = $('ny-status');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('is-error', kind === 'error');
  el.classList.toggle('is-ok', kind === 'ok');
}

async function claimItems() {
  if (!CLAIM_ENABLED) return;
  const btn = $('ny-claim');
  if (!btn || btn.disabled) return;

  const profile = getSession();
  const token = getBankToken();
  if (!profile || profile.authVersion !== 2 || !profile.id || !token) {
    setStatus('홈에서 로그인한 뒤 이 버튼을 눌러 주세요!', 'error');
    return;
  }

  btn.disabled = true;
  const prev = btn.textContent;
  btn.textContent = '🎁 받는 중…';
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${CLAIM_RPC}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_token: token }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.message || '지급 요청에 실패했어요.');
    // 지급 성공 (신규 지급 또는 이미 받음)
    btn.classList.add('is-done');
    if (data && data.already_claimed) {
      btn.textContent = '✅ 이미 받았어요';
      setStatus('이 계정은 이미 2027 정미년 아이템 4종을 받았어요. 상점 → 꾸미기에서 장착해 보세요.', 'ok');
    } else {
      btn.textContent = '✅ 지급 완료! 4종 아이템을 받았어요';
      setStatus('2027 정미년 아이템 4종이 내 보관함에 들어왔어요! 상점 → 꾸미기에서 장착해 보세요.', 'ok');
    }
  } catch (err) {
    const msg = String(err?.message || err || '');
    if (/ALREADY|이미/.test(msg)) {
      btn.classList.add('is-done');
      btn.textContent = '✅ 이미 받았어요';
      setStatus('이 계정은 이미 2027 정미년 아이템 4종을 받았어요.', 'ok');
    } else if (/NOT_EVENT_WINDOW/.test(msg)) {
      btn.disabled = false;
      btn.textContent = prev;
      setStatus('지급 시간이 아니에요 · 2027년 1월 1일(금) 00:00~23:59 (한국시간) 하루 동안만 받을 수 있어요.', 'error');
    } else {
      btn.disabled = false;
      btn.textContent = prev;
      setStatus('지급하지 못했어요: ' + msg, 'error');
    }
  }
}

function initClaim() {
  const btn = $('ny-claim');
  if (!btn) return;
  if (CLAIM_ENABLED) {
    btn.disabled = false;
    btn.removeAttribute('aria-disabled');
    btn.textContent = '🎁 4종 아이템 무료로 받기';
    setStatus('버튼을 누르면 4종 아이템이 바로 내 계정으로 들어와요.');
    btn.addEventListener('click', claimItems);
  } else {
    btn.disabled = true;
    btn.setAttribute('aria-disabled', 'true');
    btn.textContent = '🎁 지급 준비 중 (곧 오픈)';
    setStatus('아이템 지급 연결을 준비하고 있어요 · 곧 이 버튼으로 받을 수 있어요!');
  }
}

/* 로그인 상태면 서버에서 수령 여부/이벤트 창을 읽어 버튼 표시를 맞춘다 */
async function refreshClaimState() {
  if (!CLAIM_ENABLED) return;
  const btn = $('ny-claim');
  if (!btn) return;
  const profile = getSession();
  const token = getBankToken();
  if (!profile || profile.authVersion !== 2 || !profile.id || !token) return;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${STATUS_RPC}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: token }),
    });
    if (!res.ok) return;
    const st = await res.json().catch(() => null);
    if (!st || !st.ok) return;
    if (st.claimed) {
      btn.disabled = true;
      btn.classList.add('is-done');
      btn.textContent = '✅ 이미 받았어요';
      setStatus('이 계정은 이미 2027 정미년 아이템 4종을 받았어요. 상점 → 꾸미기에서 장착해 보세요.', 'ok');
    } else if (!st.in_window) {
      setStatus('지급 시간 전이에요 · 2027년 1월 1일(금) 00:00~23:59 (한국시간) 하루 동안만 받을 수 있어요.', '');
    }
  } catch { /* 상태 조회 실패 시 기본 버튼 유지 */ }
}

/* ---------- 은은한 폭죽 · 불꽃 파티클 (Canvas) ---------- */
function initFireworks() {
  const canvas = $('ny-fx');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const lite = document.documentElement.classList.contains('lite');
  let W = 0, H = 0, dpr = 1, raf = 0, last = 0, spawnTimer = 0.15;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', () => {
    resize();
    if (reduce || lite) drawStill();
  }, { passive: true });

  const stars = [];
  for (let i = 0; i < 64; i++) {
    stars.push({
      x: Math.random(), y: Math.random() * 0.62,
      r: 0.4 + Math.random() * 1.2,
      p: Math.random() * Math.PI * 2, sp: 0.5 + Math.random() * 1.4,
    });
  }

  const PALETTES = [
    ['#FFE9A8', '#F3C24E', '#FFB347'],
    ['#FF9AA0', '#FF4D5A', '#FFD1A6'],
    ['#FFF3BE', '#FFD37A', '#FF7A59'],
    ['#FFC0CC', '#FF6A8B', '#FFE0A8'],
  ];

  const rockets = [];
  const sparks = [];
  const rings = [];

  function drawStars(t) {
    for (const s of stars) {
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.001 * s.sp + s.p));
      ctx.globalAlpha = 0.5 * tw;
      ctx.fillStyle = '#FFF6DC';
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawStill() {
    ctx.clearRect(0, 0, W, H);
    drawStars(0);
  }

  function launch() {
    const pal = PALETTES[(Math.random() * PALETTES.length) | 0];
    const x0 = W * (0.10 + Math.random() * 0.80);
    const y0 = H * (0.88 + Math.random() * 0.06);
    const x1 = x0 + (Math.random() - 0.5) * W * 0.18;
    const y1 = H * (0.10 + Math.random() * 0.30);
    rockets.push({ x0, y0, x1, y1, x: x0, y: y0, t: 0, dur: 0.75 + Math.random() * 0.45, pal });
  }

  function explode(x, y, pal) {
    const n = 30 + ((Math.random() * 26) | 0);
    const speedBase = 42 + Math.random() * 46;
    for (let i = 0; i < n; i++) {
      if (sparks.length > 520) break;
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.24;
      const sp = speedBase * (0.55 + Math.random() * 0.75);
      const max = 0.85 + Math.random() * 0.85;
      sparks.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: max, max,
        color: pal[i % pal.length],
        size: 0.9 + Math.random() * 0.9,
      });
    }
    rings.push({ x, y, r: 6, life: 0.32, max: 0.32, color: pal[0] });
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0.008, (now - last) / 1000 || 0.016));
    last = now;

    ctx.clearRect(0, 0, W, H);
    drawStars(now);

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      if (rockets.length < 3) launch();
      spawnTimer = 1.05 + Math.random() * 1.15;
    }

    ctx.globalCompositeOperation = 'lighter';

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.t += dt;
      const p = Math.min(1, r.t / r.dur);
      const e = 1 - Math.pow(1 - p, 2.2);
      const px = r.x, py = r.y;
      r.x = r.x0 + (r.x1 - r.x0) * e;
      r.y = r.y0 + (r.y1 - r.y0) * e - Math.sin(p * Math.PI) * 10;

      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = r.pal[0];
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(r.x, r.y);
      ctx.stroke();

      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#FFF6DC';
      ctx.beginPath();
      ctx.arc(r.x, r.y, 1.5, 0, Math.PI * 2);
      ctx.fill();

      if (p >= 1) {
        explode(r.x, r.y, r.pal);
        rockets.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      const drag = Math.max(0, 1 - 1.6 * dt);
      s.vx *= drag;
      s.vy = s.vy * drag + 46 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const a = Math.pow(s.life / s.max, 1.5);
      ctx.globalAlpha = Math.min(1, a * 1.1);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.beginPath();
      ctx.moveTo(s.x - s.vx * 0.028, s.y - s.vy * 0.028);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const g = rings[i];
      g.life -= dt;
      if (g.life <= 0) { rings.splice(i, 1); continue; }
      const k = 1 - g.life / g.max;
      g.r = 6 + k * 46;
      ctx.globalAlpha = (1 - k) * 0.30;
      ctx.strokeStyle = g.color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  if (reduce || lite) { drawStill(); return; }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });
  start();
}

/* ---------- KST 시각에 맞춘 해 뜨고 지는 하늘 프리셋 (1분마다 전환) ---------- */
function kstHour() {
  const q = new URLSearchParams(location.search).get('ny2027_hour');
  if (q !== null && q !== '' && isFinite(Number(q))) {
    const v = Number(q);
    return ((v % 24) + 24) % 24;
  }
  const n = new Date();
  const k = new Date(n.getTime() + n.getTimezoneOffset() * 60000 + 9 * 3600000);
  return k.getHours() + k.getMinutes() / 60;
}
function skyStage(h) {
  if (h >= 19 || h < 5.5) return 'night';   // 19:00~05:30 밤
  if (h < 6.5) return 'dawn';                // 05:30~06:30 여명
  if (h < 8) return 'sunrise';               // 06:30~08:00 일출
  if (h < 17) return 'day';                  // 08:00~17:00 낮
  return 'sunset';                           // 17:00~19:00 노을
}
function applySky() {
  const h = kstHour();
  const stage = skyStage(h);
  document.body.dataset.sky = stage;
  document.documentElement.dataset.sky = stage;
  window.__NEWYEAR2027_SKY = { hour: h, stage };
  return stage;
}

/* ---------- 시작 ---------- */
async function main() {
  applySky();
  setInterval(applySky, 60000);
  // 미리보기 모드 표시
  if (PREVIEW) {
    const chip = $('ny-chip');
    if (chip) {
      chip.classList.add('is-preview');
      chip.textContent = '👀 미리보기 모드 · 2027.01.01 (금) 하루 한정';
    }
  }

  initClaim();
  await refreshClaimState();
  initFireworks();
  bindReactions(document);

  // 기본 아바타 + 4종 착용으로 먼저 그린다 (비로그인 시 이 모습 그대로)
  renderHero();

  // 아이템 모듈 동적 import
  let mod = null;
  try {
    mod = await import('../event-2027-items.js?v=2027ny1');
  } catch (err) {
    console.warn('2027 정미년 아이템 모듈을 불러오지 못했어요.', err);
    setStatus('아이템 미리보기를 불러오지 못했어요. 새로고침해 주세요.', 'error');
  }
  if (mod) renderItems(mod);

  // 로그인한 계정이면 내 아바타에 4종을 얹어 다시 그린다
  const mine = await fetchMyAvatar();
  if (mine) {
    const myParts = normalize(mine.avatar);
    comboLook = { ...myParts, bg: ITEM_IDS.bg, outfit: ITEM_IDS.outfit, acc: ITEM_IDS.acc, pet: ITEM_IDS.pet };
    renderHero();
    const who = $('ny-who');
    if (who) who.textContent = mine.nickname ? `내 아바타(${mine.nickname})` : '내 아바타';
  }

  // 검증용 표식
  const slotCount = mod ? Object.keys(mod.EVENT_2027_PARTS || {}).length : 0;
  window.__NEWYEAR2027_READY = {
    event: EVENT_DATE,
    claimEnabled: CLAIM_ENABLED,
    claimRpc: CLAIM_RPC,
    statusRpc: STATUS_RPC,
    sky: applySky(),
    preview: PREVIEW,
    items: mod ? mod.EVENT_2027_META.items.map((it) => it.id) : [],
    slots: slotCount,
    svgs: document.querySelectorAll('svg').length,
    cards: document.querySelectorAll('.ny-card').length,
    loggedInAvatar: !!mine,
  };
  document.documentElement.dataset.ready = '1';
}

main();

// 🏇 테스터 전용 경마 시뮬레이터 — 화면/캔버스/권한 게이트
import { testCenter } from '../test-center-api.js?v=65';
import {
  HORSES, HORSE_BY_ID, JOCKEYS, JOCKEY_BY_ID, COATS, MANE_COLORS, SILK_PATTERNS, gradeOf, GRADES,
} from './horses.js?v=20261221horse1';
import {
  mulberry32, createRaceSetup, createRaceState, stepRace, applyResultToRecords,
  summarizeRecord, placeCountFor, formatTime, eventLabel, roundHalf, clamp,
} from './engine.js?v=20261221horse1';
import {
  BET_TYPES, BET_LABELS, BET_BY_KEY, PAYOUT_RATE, MIN_STAKE, STAKE_STEP,
  buildBettingMarket, computeOdds, addTicket, cancelTicket, cancelAllTickets,
  settleTickets, normalizePicks, comboKey, ticketText,
} from './betting.js?v=20261221horse1';
import {
  loadData, saveData, initPreseasonIfNeeded, INITIAL_FUNDS,
} from './storage.js?v=20261221horse1';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('ko-KR');
const fmtOdds = (o) => (Number.isFinite(Number(o)) ? Number(o).toFixed(2) : '—');
const fmtPct = (r) => `${((Number(r) || 0) * 100).toFixed(1)}%`;

const GATE_ERRORS = {
  TESTER_ONLY: 'Tester 또는 Developer 권한이 있는 계정만 이용할 수 있습니다.',
  TESTER_DEV_ONLY: 'Developer 권한이 필요합니다.',
};

const S = {
  authed: false,
  data: null,
  setup: null,
  market: null,
  odds: null,
  ledger: { funds: 0, tickets: [], seq: 0 },
  race: null,
  running: false,
  finished: false,
  speed: 1,
  result: null,
  settlement: null,
  activeTab: 'race',
  betType: 'win',
  picks: [],
  stake: 1000,
  commentary: [],
  eventCursor: 0,
  lastFrame: 0,
  hudAt: 0,
  ctx: null,
  canvasW: 0,
  canvasH: 0,
  canvasScale: 1,
  modalHorseId: null,
  gateById: {},
  particles: [],
  dustAcc: {},
  fallBursts: {},
};

// ─────────────────────────── 권한 게이트 & 부팅 ───────────────────────────
async function boot() {
  try {
    await testCenter('list');
  } catch (err) {
    const code = String(err?.message || err);
    $('gateText').textContent = GATE_ERRORS[code] || code || '권한 확인에 실패했습니다.';
    $('gateText').classList.add('error');
    return;
  }
  S.authed = true;
  $('gateCard').hidden = true;
  $('app').hidden = false;
  S.data = loadData();
  $('statusLine').textContent = '프리시즌 경주 50회를 시뮬레이션해 50마리의 지난 성적을 준비하는 중…';
  await new Promise((r) => setTimeout(r, 20));
  const hadPreseason = S.data.preseasonDone;
  if (!hadPreseason) {
    initPreseasonIfNeeded(S.data);
    saveData(S.data);
  }
  bindGlobalEvents();
  restoreOrCreateRace();
  renderAll();
  exposeDebug();
  $('statusLine').textContent = hadPreseason
    ? '저장된 경마 데이터를 불러왔습니다.'
    : '프리시즌 50경주 완료 — 50마리의 지난 성적이 준비되었습니다.';
  setTimeout(() => {
    if ($('statusLine').textContent.includes('불러왔습니다') || $('statusLine').textContent.includes('완료 —')) {
      $('statusLine').textContent = '';
    }
  }, 4200);
  document.documentElement.dataset.horseRacingReady = '1';
}

function restoreOrCreateRace() {
  const open = S.data.openRace;
  if (open && open.setup && open.market) {
    S.setup = open.setup;
    S.market = open.market;
    S.ledger = {
      funds: S.data.funds,
      tickets: Array.isArray(open.tickets) ? open.tickets : [],
      seq: open.seq || S.data.ticketsSeq || 0,
    };
    S.odds = computeOdds(S.market);
    S.race = null; S.running = false; S.finished = false; S.result = null; S.settlement = null;
    S.betType = 'win'; S.picks = []; S.stake = 1000; S.commentary = [];
    refreshGateMap();
    resizeCanvas();
  } else {
    createNewRace(true);
  }
}

function refreshGateMap() {
  S.gateById = {};
  if (S.setup) for (const r of S.setup.runners) S.gateById[r.horseId] = r.gate;
}

function persistOpenRace() {
  if (!S.market || !S.setup || S.finished) return;
  S.data.funds = S.ledger.funds;
  S.data.ticketsSeq = S.ledger.seq;
  S.data.openRace = { setup: S.setup, market: S.market, tickets: S.ledger.tickets, seq: S.ledger.seq };
  saveData(S.data);
}

function createNewRace(silent = false) {
  if (S.running) return;
  if (!silent && S.ledger.tickets.length) {
    if (!confirm('구매한 마권을 모두 취소·환불하고 새 경주를 편성할까요?')) return;
    cancelAllTickets(S.ledger, S.market);
    S.data.funds = S.ledger.funds;
  }
  S.ledger = { funds: S.data.funds, tickets: [], seq: S.data.ticketsSeq || 0 };
  S.race = null; S.running = false; S.finished = false; S.result = null; S.settlement = null;
  S.betType = 'win'; S.picks = []; S.stake = 1000; S.commentary = []; S.eventCursor = 0;
  S.particles = []; S.dustAcc = {}; S.fallBursts = {};
  const seed = (Date.now() ^ Math.imul(S.data.raceCounter + 1, 2654435761) ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
  const rng = mulberry32(seed);
  S.setup = createRaceSetup({ records: S.data.records, raceIndex: S.data.raceCounter, rng });
  S.market = buildBettingMarket(S.setup, S.data.records, rng, { mcRuns: 50, dt: 0.12, plDraws: 2500 });
  S.odds = computeOdds(S.market);
  refreshGateMap();
  S.data.openRace = { setup: S.setup, market: S.market, tickets: [], seq: S.ledger.seq };
  saveData(S.data);
  resizeCanvas();
  renderAll();
}

// ─────────────────────────── 마권 동작 ───────────────────────────
function buyTicket() {
  if (!S.market || S.running || S.finished) return;
  try {
    const def = BET_BY_KEY[S.betType];
    if (S.picks.length !== def.picks) throw new Error(`${def.label}은(는) ${def.picks}두를 선택해야 합니다.`);
    const amount = Math.floor(Number(S.stake) / STAKE_STEP) * STAKE_STEP;
    const t = addTicket(S.ledger, S.market, { betType: S.betType, picks: S.picks, amount });
    S.odds = computeOdds(S.market);
    persistOpenRace();
    S.picks = [];
    setStatus(`마권 구매 완료 — ${ticketText(t)} · ${fmt(t.amount)} 실버 (구매 당시 배당 ${fmtOdds(t.oddsAtPurchase)}배)`);
    renderAll();
  } catch (e) {
    setStatus(e.message, true);
  }
}

function cancelTicketById(id) {
  if (S.running || S.finished) return;
  try {
    const t = cancelTicket(S.ledger, S.market, id);
    S.odds = computeOdds(S.market);
    persistOpenRace();
    setStatus(`마권 취소·환불 — ${ticketText(t)} · ${fmt(t.amount)} 실버`);
    renderAll();
  } catch (e) {
    setStatus(e.message, true);
  }
}

function editTicket(id) {
  if (S.running || S.finished) return;
  const t = S.ledger.tickets.find((x) => x.id === id);
  if (!t) return;
  const copy = { betType: t.betType, picks: t.picks.slice(), amount: t.amount };
  try {
    cancelTicket(S.ledger, S.market, id);
    S.odds = computeOdds(S.market);
    persistOpenRace();
    S.betType = copy.betType;
    S.picks = copy.picks;
    S.stake = copy.amount;
    setStatus('마권을 수정 모드로 불러왔습니다. 내용을 바꿔 다시 구매하세요.');
    renderAll();
  } catch (e) {
    setStatus(e.message, true);
  }
}

function setBetType(bt) {
  if (S.running || S.finished) return;
  if (!BET_BY_KEY[bt]) return;
  S.betType = bt;
  S.picks = [];
  renderBetPanel();
  updateTrackHud(true);
}

function pickHorse(horseId) {
  if (S.running || S.finished) return;
  const def = BET_BY_KEY[S.betType];
  if (S.picks.includes(horseId)) {
    S.picks = S.picks.filter((x) => x !== horseId);
  } else {
    S.picks.push(horseId);
    if (S.picks.length > def.picks) S.picks = S.picks.slice(S.picks.length - def.picks);
  }
  renderBetPanel();
}

function setStake(v) {
  S.stake = Math.max(0, Math.floor(Number(v) || 0));
  updateBetPreview();
}

function setSpeed(v) {
  S.speed = v === 2 ? 2 : 1;
  renderRaceControls();
}

// ─────────────────────────── 경주 시작/프레임 루프/정산 ───────────────────────────
function startRace() {
  if (S.running || S.finished || !S.market || !S.setup) return;
  const seed = (Date.now() ^ Math.imul(S.setup.raceIndex + 7, 2246822519) ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
  S.race = createRaceState(S.setup, mulberry32(seed), { records: S.data.records });
  S.running = true;
  S.finished = false;
  S.result = null;
  S.settlement = null;
  S.commentary = [{ t: 0, type: 'start', horseId: null, gate: null, name: '', text: `출발! 제${S.setup.raceIndex}경주 ${S.setup.distance}m ${S.setup.typeLabel} — ${S.setup.fieldSize}두가 게이트를 벗어났습니다.`, severity: 'finish' }];
  S.eventCursor = 0;
  S.particles = [];
  S.dustAcc = {};
  S.fallBursts = {};
  S.lastCommentaryT = 0;
  S.lastLeaderGate = null;
  S.lastFrame = performance.now();
  S.hudAt = 0;
  setStatus('경주가 시작되었습니다!');
  renderAll();
  requestAnimationFrame(tick);
}

function tick(now) {
  if (!S.running || !S.race) return;
  const dtReal = Math.min(0.05, Math.max(0.001, (now - S.lastFrame) / 1000));
  S.lastFrame = now;
  const simDt = dtReal * S.speed;
  let remain = simDt;
  while (remain > 0 && !S.race.finished) {
    const d = Math.min(0.1, remain);
    stepRace(S.race, d);
    remain -= d;
  }
  if (S.race.events.length > S.eventCursor) {
    const fresh = S.race.events.slice(S.eventCursor);
    S.eventCursor = S.race.events.length;
    for (const ev of fresh) {
      S.commentary.unshift(ev);
      if (S.commentary.length > 8) S.commentary.pop();
      if (ev.type === 'fall') {
        const fr = S.race.runners.find((x) => x.horseId === ev.horseId);
        if (fr) spawnFallBurst(fr);
      }
    }
    renderCommentary();
  }
  // 실시간 중계 자막: 큰 이벤트가 없어도 주기적으로 선두/차이를 안내
  if (!S.race.finished) {
    const ranked = rankLive();
    const leader = ranked.find((r) => !r.dnf);
    const dtSinceComment = S.race.t - (S.lastCommentaryT || 0);
    let leaderChanged = false;
    if (leader) {
      if (S.lastLeaderGate !== null && leader.gate !== S.lastLeaderGate && dtSinceComment >= 1.2) leaderChanged = true;
      S.lastLeaderGate = leader.gate;
    }
    if (leader && S.race.t > 0.5 && (dtSinceComment >= 2.8 || leaderChanged)) {
      S.lastCommentaryT = S.race.t;
      const second = ranked.find((r) => !r.dnf && r.gate !== leader.gate);
      const gap = second ? Math.max(0, leader.dist - second.dist) : 0;
      const p = leader.dist / S.setup.distance;
      const leaderName = `${leader.gate}번 ${leader.name}`;
      const secondName = second ? `${second.gate}번 ${second.name}` : '뒤따르는 말';
      let text;
      if (leaderChanged && S.race.t > 1.5) {
        text = `선두 교체! ${leaderName}가 ${secondName}를 제치고 앞으로 나섭니다.`;
      } else if (p < 0.28) {
        text = `초반 선두 다툼 — ${leaderName} 선두, ${secondName}가 ${gap.toFixed(1)}m 차로 추격합니다.`;
      } else if (p < 0.68) {
        text = `중반 승부 — ${leaderName} 선두, ${secondName}와 ${gap.toFixed(1)}m 차. 남은 거리 ${Math.ceil(S.setup.distance - leader.dist)}m.`;
      } else if (p < 0.9) {
        text = `최종 직선! ${leaderName} 선두, ${secondName}가 ${gap.toFixed(1)}m 차로 바짝 뒤쫓습니다.`;
      } else {
        text = `결승선이 코앞! ${leaderName}가 선두로 달리고 있습니다!`;
      }
      S.commentary.unshift({ t: Number(S.race.t.toFixed(2)), type: 'progress', horseId: leader.horseId, gate: leader.gate, name: leader.name, text, severity: leaderChanged ? 'accent' : 'info' });
      if (S.commentary.length > 8) S.commentary.pop();
      renderCommentary();
    }
  }
  updateParticles(simDt);
  drawTrack();
  if (now - S.hudAt > 90) {
    S.hudAt = now;
    updateTrackHud();
  }
  if (S.race.finished) {
    finishRace();
    return;
  }
  requestAnimationFrame(tick);
}

function finishRace() {
  if (!S.race || !S.race.result) return;
  S.running = false;
  S.finished = true;
  S.result = S.race.result;
  const settlement = settleTickets(S.market, S.ledger.tickets, S.result);
  S.settlement = settlement;
  S.ledger.funds += settlement.totalPayout;
  S.data.funds = S.ledger.funds;
  applyResultToRecords(S.data.records, S.result, S.setup.raceIndex);

  const hist = {
    date: Date.now(),
    raceIndex: S.setup.raceIndex,
    raceId: S.setup.id,
    typeLabel: S.setup.typeLabel,
    gradeLabel: S.setup.gradeLabel,
    distance: S.setup.distance,
    going: S.setup.going,
    weather: S.setup.weather,
    weightRule: S.setup.weightRule,
    fieldSize: S.setup.fieldSize,
    selectionExplanation: S.setup.selectionExplanation,
    photoFinish: S.result.photoFinish,
    duration: S.result.duration,
    top3: S.result.order.slice(0, 3).map((o) => ({
      gate: o.gate, name: o.name, horseId: o.horseId, timeText: o.timeText,
      marginLabel: o.marginLabel, events: o.events || [],
    })),
    dnf: S.result.dnf.map((d) => ({ gate: d.gate, name: d.name, note: d.note })),
    tickets: settlement.tickets.map((t) => ({
      id: t.id, betType: t.betType, picks: t.picks, text: ticketText(t),
      amount: t.amount, finalOdds: t.finalOdds, payout: t.payout, profit: t.profit,
      won: t.won, refunded: t.refunded, statusText: t.statusText,
    })),
    totalStake: settlement.totalStake,
    totalPayout: settlement.totalPayout,
    net: settlement.net,
  };
  S.data.history.unshift(hist);
  if (S.data.history.length > 40) S.data.history.length = 40;
  S.data.raceCounter = S.setup.raceIndex + 1;
  S.data.openRace = null;
  saveData(S.data);
  setStatus(`경주 종료 — 우승 ${S.result.order[0]?.gate}번 ${S.result.order[0]?.name}. 정산 완료.`);
  renderAll();
  setTimeout(() => {
    const rp = $('resultPanel');
    if (rp && !rp.hidden) rp.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, 60);
}

// ─────────────────────────── 렌더링: 헤더/탭 ───────────────────────────
function renderAll() {
  if (!S.data) return;
  renderHeader();
  renderTabs();
  $('racePanel').hidden = S.activeTab !== 'race';
  $('bookPanel').hidden = S.activeTab !== 'book';
  $('historyPanel').hidden = S.activeTab !== 'history';
  if (S.activeTab === 'race') {
    renderRaceHeader();
    renderRaceControls();
    renderBetPanel();
    renderTicketPanel();
    renderEntryPanel();
    renderResultPanel();
    renderCommentary();
    updateTrackHud(true);
    drawTrack();
  } else if (S.activeTab === 'book') {
    renderBookPanel();
  } else if (S.activeTab === 'history') {
    renderHistoryPanel();
  }
}

function renderHeader() {
  $('funds').textContent = fmt(S.ledger.funds);
  const refill = $('refillBtn');
  refill.disabled = S.ledger.funds >= MIN_STAKE;
  refill.textContent = S.ledger.funds >= MIN_STAKE ? '파산 시 무료 리필' : `파산 리필 +${fmt(INITIAL_FUNDS)}`;
}

function renderTabs() {
  const tabs = [['race', '🏁 출주표 · 마권'], ['book', '📚 말 도감 50'], ['history', '📜 경주 기록']];
  $('mainTabs').innerHTML = tabs.map(([k, label]) => (
    `<button type="button" class="tab-btn" data-tab="${k}" aria-pressed="${S.activeTab === k}">${label}</button>`
  )).join('');
  for (const b of $('mainTabs').querySelectorAll('[data-tab]')) {
    b.addEventListener('click', () => setTab(b.dataset.tab));
  }
}

function setTab(tab) {
  S.activeTab = tab;
  if (tab === 'race') {
    $('racePanel').hidden = false;
    resizeCanvas();
  }
  renderAll();
}

function setStatus(text, isError = false) {
  const el = $('statusLine');
  el.textContent = text || '';
  el.classList.toggle('error', !!isError);
  if (!isError && text) {
    clearTimeout(setStatus._t);
    setStatus._t = setTimeout(() => { if (el.textContent === text) el.textContent = ''; }, 5000);
  }
}

// ─────────────────────────── 렌더링: 경주 헤더/출주표 ───────────────────────────
function renderRaceHeader() {
  const setup = S.setup;
  if (!setup) return;
  const gradeCond = setup.type === 'open'
    ? '오픈 · 레이팅 110 이상'
    : `${setup.gradeLabel} · 레이팅 ${setup.ratingMin}~${setup.ratingMax}`;
  $('raceHeader').innerHTML = `
    <div class="race-head-top">
      <div>
        <h2>제${setup.raceIndex}경주 <span class="race-type-tag">${esc(setup.typeLabel)}</span></h2>
        <div class="chip-row">
          <span class="chip strong">${esc(gradeCond)}</span>
          <span class="chip">${setup.distance}m</span>
          <span class="chip">${esc(setup.weightRule)}</span>
          <span class="chip">${setup.fieldSize}두 출주</span>
          <span class="chip">주로 ${esc(setup.going)}</span>
          <span class="chip">날씨 ${esc(setup.weather)}</span>
        </div>
      </div>
      <button type="button" class="btn" id="newRaceBtn">🔄 새 경주 편성</button>
    </div>
    <div class="selection-box">
      <strong>왜 이 말들이 뽑혔나</strong>
      <p>${esc(setup.selectionExplanation)}</p>
      <p class="mini">출주 등록 ${setup.registeredCount}두 · 정원 ${setup.capacityTarget}두 · ${setup.selectedByPriority ? '레이팅·최근 성적 우선순위(추첨 가산)로 선발' : '등록마 전원 출주'} · 마번(게이트) 추첨 배정 · ${esc(setup.weightRule)} 부담중량 적용</p>
    </div>
    <p class="rate-note">승식별 환급률(테스트 기준, 한국마사회 공제율 참고 완화): 단승·연승 <b>85%</b> · 복승·쌍승·삼복승 <b>80%</b> · 연승식 기준: 이 경주 ${setup.fieldSize}두 출주 → <b>${S.market.placeCount}착까지 적중</b></p>
  `;
  $('newRaceBtn').addEventListener('click', () => createNewRace(false));
}

function silkSpan(silk, cls = '') {
  return `<span class="silk ${esc(silk.pattern)} ${cls}" style="--main:${esc(silk.main)};--sub:${esc(silk.sub)}" aria-hidden="true"></span>`;
}

// 개체 외형(모색·갈기·이마 무늬·흰 양말·체격 비율·안장포 번호·기수 승복)을 SVG로 그린 미니 아이콘
function horseLookSVG(horse, { gate = null, showJockey = false, cls = '' } = {}) {
  const coat = COATS[horse.coat] || '#6b3d22';
  const coatDark = shade(coat, -0.2);
  const mane = horse.mane || '#1b1310';
  const b = horse.build || { length: 1, height: 1, depth: 1 };
  const sx = 1 + (b.length - 1) * 0.7;
  const sy = 1 + (b.height - 1) * 0.7;
  const bodyRy = 5.8 * (b.depth || 1);
  const frontSock = horse.socks === '앞' || horse.socks === '앞뒤';
  const hindSock = horse.socks === '뒤' || horse.socks === '앞뒤';
  const silk = horse.silk;
  const pattern = (x, y, w, h) => {
    if (silk.pattern === 'stripes') return `<rect x="${x + w * 0.25}" y="${y}" width="${w * 0.2}" height="${h}" fill="${silk.sub}"/><rect x="${x + w * 0.65}" y="${y}" width="${w * 0.16}" height="${h}" fill="${silk.sub}"/>`;
    if (silk.pattern === 'hoops') return `<rect x="${x}" y="${y + h * 0.25}" width="${w}" height="${h * 0.2}" fill="${silk.sub}"/><rect x="${x}" y="${y + h * 0.65}" width="${w}" height="${h * 0.17}" fill="${silk.sub}"/>`;
    if (silk.pattern === 'sash') return `<path d="M${x} ${y + h} L${x + w} ${y} L${x + w} ${y + h * 0.35} L${x + w * 0.35} ${y + h} Z" fill="${silk.sub}"/>`;
    if (silk.pattern === 'check') return `<rect x="${x}" y="${y}" width="${w * 0.5}" height="${h * 0.5}" fill="${silk.sub}"/><rect x="${x + w * 0.5}" y="${y + h * 0.5}" width="${w * 0.5}" height="${h * 0.5}" fill="${silk.sub}"/>`;
    if (silk.pattern === 'stars') return `<circle cx="${x + w * 0.3}" cy="${y + h * 0.3}" r="${w * 0.1}" fill="${silk.sub}"/><circle cx="${x + w * 0.7}" cy="${y + h * 0.55}" r="${w * 0.09}" fill="${silk.sub}"/><circle cx="${x + w * 0.35}" cy="${y + h * 0.8}" r="${w * 0.08}" fill="${silk.sub}"/>`;
    return '';
  };
  let blazeSvg = '';
  if (horse.blaze === '별') blazeSvg = '<path d="M64 17.6 l1.5 1.5 -1.5 1.5 -1.5 -1.5 Z" fill="#f8f8f5"/>';
  else if (horse.blaze === '유성') blazeSvg = '<path d="M64 17.2 l1.6 1.6 -1.6 1.6 -1.6 -1.6 Z" fill="#f8f8f5"/><path d="M64.6 19.6 L66.2 22.6" stroke="#f8f8f5" stroke-width="1.2" stroke-linecap="round"/>';
  else if (horse.blaze === '유선') blazeSvg = '<path d="M62.8 17.4 L67.6 22.2" stroke="#f8f8f5" stroke-width="1.7" stroke-linecap="round"/>';
  const sock = (d, on) => on ? `<path d="${d}" stroke="#f3f3ee" stroke-width="3" stroke-linecap="round"/>` : '';
  const jockeySvg = showJockey ? `
    <g transform="translate(39 15) rotate(10)">
      <rect x="-4" y="-7.5" width="8.2" height="10.5" rx="3" fill="${silk.main}"/>
      ${pattern(-4, -7.5, 8.2, 10.5)}
      <path d="M2.5 -3.5 L10 1.5" stroke="${silk.sub}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M0 -2 L3 6" stroke="#f1f5f9" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M3 6 L5 10" stroke="#1f2937" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="0.6" cy="-10.5" r="3.6" fill="${silk.main}"/>
      <rect x="-2.2" y="-13.2" width="5.8" height="1.8" rx="0.8" fill="${silk.sub}"/>
      <path d="M-1 -7.5 L-7 -10.5" stroke="${silk.sub}" stroke-width="1.6" stroke-linecap="round"/>
    </g>` : '';
  const saddle = gate != null
    ? `<rect x="29" y="25" width="14" height="12.5" rx="2" fill="#fff" stroke="#111" stroke-width="1"/><text x="36" y="35.2" text-anchor="middle" font-size="10" font-weight="900" fill="#111" font-family="system-ui,sans-serif">${gate}</text>`
    : `<rect x="29" y="25" width="14" height="12.5" rx="2" fill="#fff" stroke="#111" stroke-width="1" opacity=".9"/>`;
  return `<svg class="horse-svg ${cls}" viewBox="0 0 76 52" aria-hidden="true" focusable="false">
    <ellipse cx="38" cy="48" rx="22" ry="3.4" fill="rgba(0,0,0,.28)"/>
    <g transform="translate(38 30) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(-38 -30)">
      <path d="M18.5 27 C10.5 25.5 8.5 34 10.5 43" fill="none" stroke="${mane}" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M23 32 L21.5 46" stroke="${coatDark}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M27 32 L27 46" stroke="${coat}" stroke-width="3" stroke-linecap="round"/>
      ${sock('M23 40 L21.9 46', hindSock)}${sock('M27 40 L27 46', hindSock)}
      <path d="M49 31 L51 46" stroke="${coat}" stroke-width="3" stroke-linecap="round"/>
      <path d="M53.5 30 L56.5 46" stroke="${coatDark}" stroke-width="3.2" stroke-linecap="round"/>
      ${sock('M49.7 40 L51 46', frontSock)}${sock('M55 40 L56.5 46', frontSock)}
      <ellipse cx="38" cy="30" rx="19" ry="${bodyRy.toFixed(2)}" fill="${coat}" stroke="${coatDark}" stroke-width="1"/>
      <path d="M46 27 L55 17.5 L61.5 18.5 L64 23.5 L58 29.5 L49 33 Z" fill="${coat}"/>
      <path d="M47 24.5 L56 16.5" stroke="${mane}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M54.5 19 L62 15.2 L69 17.2 L70.2 21.2 L65 25 L58 25.5 Z" fill="${coat}"/>
      <path d="M56 18 L58.2 13.8 L60.2 18.2 Z" fill="${coat}"/>
      <path d="M55.5 16.8 L61 15.2" stroke="${mane}" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="65.6" cy="20.2" r="1.05" fill="#111"/>
      ${blazeSvg}
      ${saddle}
      ${jockeySvg}
    </g>
  </svg>`;
}

function appearanceText(h) {
  const mane = MANE_COLORS[h.mane] || '갈색';
  return `모색 ${h.coat} · 갈기·꼬리 ${mane} · 이마 ${h.blaze} · 다리 흰 무늬 ${h.socks} · 체격 ${h.build?.label || '균형'}`;
}

function finishBadges(rec, max = 5) {
  const recent = (rec?.recent || []).slice(0, max);
  if (!recent.length) return '<span class="no-record">기록 없음</span>';
  return recent.map((e) => {
    const fin = e.finish === 'DNF' ? 'DNF' : String(e.finish);
    const cls = e.finish === 'DNF' ? 'dnf' : (e.finish <= 3 ? `f${e.finish}` : 'fother');
    const tip = `제${e.raceIndex}경주 · ${e.distance}m · ${e.going} · ${e.weight}kg · ${e.finish === 'DNF' ? 'DNF(낙마)' : e.finish + '위'}${e.timeText ? ' · ' + e.timeText : ''}${e.marginLabel ? ' · ' + e.marginLabel : ''}`;
    return `<span class="finish-badge ${cls}" title="${esc(tip)}">${fin}</span>`;
  }).join('');
}

function careerLine(rec) {
  const sum = summarizeRecord(rec);
  if (!sum.starts) return '<span class="no-record">0전</span>';
  return `${sum.starts}전 ${sum.wins}-${sum.seconds}-${sum.thirds} <span class="mini">(승률 ${fmtPct(sum.winRate)} · 복승률 ${fmtPct(sum.placeRate)} · 연대율 ${fmtPct(sum.showRate)})</span>`;
}

function jockeyName(id) { return JOCKEY_BY_ID[id]?.name || '—'; }

function renderEntryPanel() {
  const setup = S.setup;
  if (!setup) { $('entryPanel').innerHTML = ''; return; }
  const runners = setup.runners.slice().sort((a, b) => a.gate - b.gate);
  const rows = runners.map((r) => {
    const h = HORSE_BY_ID[r.horseId];
    const rec = S.data.records[r.horseId];
    const j = JOCKEY_BY_ID[r.jockeyId];
    const winOdds = S.odds?.win?.[r.horseId];
    const placeOdds = S.odds?.place?.[r.horseId];
    return `
      <tr data-horse-id="${esc(h.id)}" data-gate="${r.gate}">
        <td class="col-gate"><span class="gate-badge">${r.gate}</span></td>
        <td class="col-horse">
          <button type="button" class="horse-name-btn" data-horse-id="${esc(h.id)}" title="${esc(appearanceText(h))}">
            <span class="horse-icons">${silkSpan(h.silk)}${horseLookSVG(h, { gate: r.gate })}</span>
            <span class="h-name"><b>${esc(h.name)}</b><small>${esc(h.engName)} · ${esc(h.coat)}</small></span>
          </button>
        </td>
        <td>${r.rating} <span class="grade-tag">${esc(r.gradeLabel)}</span></td>
        <td>${r.weight}kg</td>
        <td><span class="jockey-name">${esc(j?.name || '—')}</span><small class="jockey-note">${esc(j?.note || '')}</small></td>
        <td><span class="cond-tag cond-${esc(r.condition)}">${esc(r.condition)}</span></td>
        <td>${esc(h.style)}<small class="cell-sub">${esc(h.bestDist.label)} ${h.bestDist.min}~${h.bestDist.max}m · ${esc(h.trackPref)}</small></td>
        <td class="col-record">${careerLine(rec)}</td>
        <td class="col-recent">${finishBadges(rec)}</td>
        <td class="col-odds"><b>${fmtOdds(winOdds)}</b></td>
        <td class="col-odds"><b>${fmtOdds(placeOdds)}</b></td>
      </tr>`;
  }).join('');
  $('entryPanel').innerHTML = `
    <div class="panel-title-row">
      <h3>📋 출주표 <small>${setup.fieldSize}두 · 말 이름을 누르면 상세 기록이 열립니다</small></h3>
      <span class="mini">단승·연승 배당은 마권 구매 시 실시간 변동</span>
    </div>
    <div class="table-scroll">
      <table class="entry-table">
        <thead>
          <tr>
            <th>마번</th><th>말 (승복)</th><th>레이팅/등급</th><th>부담중량</th><th>기수</th><th>컨디션</th>
            <th>각질 · 적성</th><th>통산 전적</th><th>최근 5전</th><th>단승</th><th>연승</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
  for (const b of $('entryPanel').querySelectorAll('.horse-name-btn')) {
    b.addEventListener('click', () => showHorse(b.dataset.horseId));
  }
}

// ─────────────────────────── 렌더링: 마권/배당 ───────────────────────────
function horseLabel(id) {
  const h = HORSE_BY_ID[id];
  if (!h) return id;
  const gate = S.gateById[id] ?? (S.setup?.runners.find((r) => r.horseId === id)?.gate);
  return `${gate ? gate + '번 ' : ''}${h.name}`;
}

function comboKeyToPicks(betType, key) {
  if (betType === 'exacta') return key.split('>');
  if (betType === 'quinella' || betType === 'trio') return key.split('|');
  return [key];
}

function comboKeyToText(betType, key) {
  const picks = comboKeyToPicks(betType, key);
  if (betType === 'exacta') return `${horseLabel(picks[0])} → ${horseLabel(picks[1])}`;
  return picks.map(horseLabel).join(' + ');
}

function renderBetPanel() {
  const setup = S.setup;
  if (!setup || !S.market) { $('betPanel').innerHTML = ''; return; }
  const def = BET_BY_KEY[S.betType];
  const locked = S.running || S.finished;
  const runners = setup.runners.slice().sort((a, b) => a.gate - b.gate);
  const pool = S.market.pools[S.betType];

  const typeButtons = BET_TYPES.map((b) => (
    `<button type="button" class="bet-type-btn" data-bet-type="${b.key}" aria-pressed="${S.betType === b.key}" ${locked ? 'disabled' : ''}>${b.label}</button>`
  )).join('');

  const picksInfo = S.picks.map((id, i) => {
    const gate = S.gateById[id];
    const h = HORSE_BY_ID[id];
    const orderLabel = def.picks > 1 ? `<span class="pick-order">${S.betType === 'exacta' ? (i === 0 ? '1착' : '2착') : i + 1}</span>` : '';
    return `<span class="pick-chip">${orderLabel}<span class="gate-badge tiny">${gate}</span>${esc(h.name)}<button type="button" class="chip-x" data-remove-pick="${esc(id)}" aria-label="선택 해제" ${locked ? 'disabled' : ''}>✕</button></span>`;
  }).join('');

  const pickButtons = runners.map((r) => {
    const h = HORSE_BY_ID[r.horseId];
    const selIdx = S.picks.indexOf(h.id);
    const selected = selIdx >= 0;
    const selOrder = selected && def.picks > 1 ? `<span class="sel-order">${selIdx + 1}</span>` : '';
    return `
      <button type="button" class="pick-btn ${selected ? 'selected' : ''}" data-pick-id="${esc(h.id)}" aria-pressed="${selected}" ${locked ? 'disabled' : ''}>
        <span class="gate-badge tiny">${r.gate}</span>
        ${silkSpan(h.silk, 'tiny')}
        <span class="pick-name">${esc(h.name)}</span>
        <span class="pick-odds">${fmtOdds(S.odds.win[h.id])}</span>
        ${selOrder}
      </button>`;
  }).join('');

  const maxStake = Math.max(0, Math.floor(S.ledger.funds / STAKE_STEP) * STAKE_STEP);
  const comboEntries = Object.entries(S.odds[S.betType] || {})
    .sort((a, b) => a[1] - b[1])
    .slice(0, 7);
  const combosHtml = comboEntries.map(([key, odds]) => (
    `<button type="button" class="combo-item" data-combo-key="${esc(key)}" ${locked ? 'disabled' : ''}>
      <span>${esc(comboKeyToText(S.betType, key))}</span><b>${fmtOdds(odds)}배</b>
    </button>`
  )).join('');
  const keyCount = Object.keys(pool.entries).length;

  $('betPanel').innerHTML = `
    <h3>🎫 마권 구매 <small>${esc(def.label)}</small></h3>
    <div class="bet-type-tabs" role="group" aria-label="승식 선택">${typeButtons}</div>
    <p class="bet-desc">${esc(def.desc)}${S.betType === 'place' ? ` <b>(이 경주 ${setup.fieldSize}두 → ${S.market.placeCount}착)</b>` : ''}</p>
    <div class="picked-row">
      <span class="picked-label">${def.picks > 1 ? `${def.picks}두 선택 (${S.betType === 'exacta' ? '1착 → 2착 순서' : '순서 무관'})` : '1두 선택'}</span>
      <div class="pick-chips">${picksInfo || '<span class="no-record">아직 선택 없음</span>'}</div>
    </div>
    <div class="pick-grid">${pickButtons}</div>
    <div class="stake-row">
      <label for="stakeInput">구매 금액 (실버)</label>
      <input id="stakeInput" type="number" min="${MIN_STAKE}" step="${STAKE_STEP}" inputmode="numeric" value="${Number(S.stake) || ''}" ${locked ? 'disabled' : ''}>
      <div class="quick-stakes">
        <button type="button" class="quick-btn" data-stake="1000" ${locked ? 'disabled' : ''}>1,000</button>
        <button type="button" class="quick-btn" data-stake="5000" ${locked ? 'disabled' : ''}>5,000</button>
        <button type="button" class="quick-btn" data-stake="10000" ${locked ? 'disabled' : ''}>10,000</button>
        <button type="button" class="quick-btn" data-stake="${maxStake}" ${locked ? 'disabled' : ''}>최대</button>
      </div>
    </div>
    <div id="betPreview" class="bet-preview"></div>
    <button type="button" id="buyBtn" class="btn btn-primary buy-btn"></button>
    <div class="pool-note">${esc(def.label)} 풀 <b>${fmt(pool.total)}</b> 실버 · ${keyCount}개 조합 · 환급률 <b>${Math.round(PAYOUT_RATE[S.betType] * 100)}%</b> · 최소 ${MIN_STAKE} 실버 / ${STAKE_STEP} 단위</div>
    <div class="combo-box">
      <div class="combo-title">${S.betType === 'win' || S.betType === 'place' ? '인기 배당 순' : '인기 조합 (배당 낮은 순)'}</div>
      <div class="combo-list">${combosHtml}</div>
    </div>
  `;

  for (const b of $('betPanel').querySelectorAll('[data-bet-type]')) b.addEventListener('click', () => setBetType(b.dataset.betType));
  for (const b of $('betPanel').querySelectorAll('[data-pick-id]')) b.addEventListener('click', () => pickHorse(b.dataset.pickId));
  for (const b of $('betPanel').querySelectorAll('[data-remove-pick]')) b.addEventListener('click', () => pickHorse(b.dataset.removePick));
  for (const b of $('betPanel').querySelectorAll('[data-stake]')) b.addEventListener('click', () => {
    if (locked) return;
    S.stake = Number(b.dataset.stake) || 0;
    const inp = $('stakeInput'); if (inp) inp.value = S.stake || '';
    updateBetPreview();
  });
  for (const b of $('betPanel').querySelectorAll('[data-combo-key]')) b.addEventListener('click', () => {
    if (locked) return;
    S.picks = comboKeyToPicks(S.betType, b.dataset.comboKey);
    renderBetPanel();
  });
  const stakeInput = $('stakeInput');
  if (stakeInput) {
    stakeInput.addEventListener('input', () => { S.stake = Number(stakeInput.value) || 0; updateBetPreview(); });
    stakeInput.addEventListener('change', () => { S.stake = Math.floor((Number(stakeInput.value) || 0) / STAKE_STEP) * STAKE_STEP; stakeInput.value = S.stake || ''; updateBetPreview(); });
  }
  $('buyBtn').addEventListener('click', buyTicket);
  updateBetPreview();
}

function updateBetPreview() {
  const el = $('betPreview');
  const buy = $('buyBtn');
  if (!el || !buy || !S.market) return;
  const def = BET_BY_KEY[S.betType];
  const locked = S.running || S.finished;
  const amount = Math.floor(Number(S.stake) / STAKE_STEP) * STAKE_STEP;
  const picksValid = S.picks.length === def.picks && new Set(S.picks).size === S.picks.length;
  let key = null, odds = null, potential = 0;
  if (picksValid) {
    key = comboKey(S.betType, S.picks);
    odds = S.odds?.[S.betType]?.[key];
    potential = odds && amount > 0 ? Math.floor(amount * odds) : 0;
  }
  if (picksValid && odds) {
    el.innerHTML = `선택: <b>${esc(comboKeyToText(S.betType, key))}</b> · 현재 배당 <b>${fmtOdds(odds)}배</b> · 예상 환급 <b>${fmt(potential)} 실버</b> <span class="mini">(풀 변동에 따라 바뀜)</span>`;
  } else {
    el.innerHTML = `<span class="mini">${esc(def.desc)} 선택을 완료하면 현재 배당과 예상 환급이 표시됩니다.</span>`;
  }
  if (locked) {
    buy.disabled = true;
    buy.textContent = S.running ? '경주 진행 중 · 구매 마감' : '경주 종료 · 새 경주를 편성하세요';
  } else {
    const disabled = !picksValid || amount < MIN_STAKE || amount > S.ledger.funds || amount % STAKE_STEP !== 0;
    buy.disabled = disabled;
    buy.textContent = `마권 구매 · ${fmt(amount)} 실버`;
  }
}

function renderTicketPanel() {
  if (!S.market) { $('ticketPanel').innerHTML = ''; return; }
  const locked = S.running || S.finished;
  const tickets = S.ledger.tickets;
  let totalStake = 0, totalPotential = 0;
  const rows = tickets.map((t) => {
    totalStake += t.amount;
    const curOdds = S.odds?.[t.betType]?.[t.key] ?? 0;
    const potential = Math.floor(t.amount * curOdds);
    totalPotential += potential;
    const def = BET_BY_KEY[t.betType];
    return `
      <div class="ticket-item" data-ticket-id="${t.id}">
        <div class="ticket-top">
          <span class="ticket-type">${esc(def?.label || t.betType)}</span>
          <span class="ticket-picks">${esc(t.picks.map(horseLabel).join(t.betType === 'exacta' ? ' → ' : ' + '))}</span>
          <b class="ticket-amount">${fmt(t.amount)} 실버</b>
        </div>
        <div class="ticket-meta">
          <span>구매 배당 ${fmtOdds(t.oddsAtPurchase)}배</span>
          <span>현재 배당 <b>${fmtOdds(curOdds)}배</b></span>
          <span>예상 환급 <b>${fmt(potential)} 실버</b></span>
          <span class="ticket-actions">
            <button type="button" class="tiny-btn" data-edit-ticket="${t.id}" ${locked ? 'disabled' : ''}>수정</button>
            <button type="button" class="tiny-btn danger" data-cancel-ticket="${t.id}" ${locked ? 'disabled' : ''}>취소</button>
          </span>
        </div>
      </div>`;
  }).join('');
  $('ticketPanel').innerHTML = `
    <h3>🧾 보유 마권 <small>${tickets.length}건</small></h3>
    <div class="ticket-list">${rows || '<p class="no-record">아직 구매한 마권이 없습니다. 마권 없이 관전만 할 수도 있습니다.</p>'}</div>
    <div class="ticket-summary">
      <span>총 투자 <b>${fmt(totalStake)}</b> 실버</span>
      <span>예상 환급 합계 <b>${fmt(totalPotential)}</b> 실버</span>
    </div>
    <p class="mini">경주 시작 전에는 취소·수정이 가능하며, 마권을 사면 풀과 배당이 즉시 변동합니다. 경주 중·종료 후에는 취소할 수 없습니다.</p>
  `;
  for (const b of $('ticketPanel').querySelectorAll('[data-cancel-ticket]')) b.addEventListener('click', () => cancelTicketById(Number(b.dataset.cancelTicket)));
  for (const b of $('ticketPanel').querySelectorAll('[data-edit-ticket]')) b.addEventListener('click', () => editTicket(Number(b.dataset.editTicket)));
}

// ─────────────────────────── 렌더링: 경주 컨트롤/결과/기록/도감 ───────────────────────────
function renderRaceControls() {
  if (!S.setup) { $('raceControls').innerHTML = ''; return; }
  const startLabel = S.finished ? '🏁 경주 종료' : S.running ? '🏇 경주 진행 중…' : (S.ledger.tickets.length ? '🏁 경주 시작' : '🏁 관전으로 경주 시작');
  $('raceControls').innerHTML = `
    <button type="button" id="startRaceBtn" class="btn btn-primary start-btn" ${S.running || S.finished ? 'disabled' : ''}>${startLabel}</button>
    <div class="speed-group" role="group" aria-label="배속 조절">
      <span class="mini">배속</span>
      <button type="button" class="speed-btn" data-speed="1" aria-pressed="${S.speed === 1}">1x</button>
      <button type="button" class="speed-btn" data-speed="2" aria-pressed="${S.speed === 2}">2x</button>
    </div>
    ${S.finished ? '<button type="button" class="btn" id="nextRaceBtn">🔄 새 경주 편성</button>' : ''}
  `;
  $('startRaceBtn').addEventListener('click', startRace);
  for (const b of $('raceControls').querySelectorAll('[data-speed]')) b.addEventListener('click', () => setSpeed(Number(b.dataset.speed)));
  const next = $('nextRaceBtn');
  if (next) next.addEventListener('click', () => createNewRace(false));
}

function renderCommentary() {
  const box = $('commentary');
  if (!box) return;
  const lines = S.commentary.length
    ? S.commentary.map((ev) => `<div class="comment-line ${esc(ev.severity || 'info')}"><span class="comment-time">${formatTime(ev.t)}</span><span>${esc(ev.text)}</span></div>`).join('')
    : `<div class="comment-line info"><span class="comment-time">—</span><span>${S.finished ? '경주가 종료되었습니다.' : '출발 게이트에서 대기 중입니다…'}</span></div>`;
  box.innerHTML = `<div class="commentary-title">📣 실시간 중계</div><div class="commentary-lines">${lines}</div>`;
}

function renderResultPanel() {
  const panel = $('resultPanel');
  if (!S.finished || !S.result || !S.settlement) {
    panel.hidden = true;
    panel.innerHTML = '';
    return;
  }
  panel.hidden = false;
  const res = S.result;
  const podium = res.order.slice(0, 3).map((o) => {
    const h = HORSE_BY_ID[o.horseId];
    const medal = o.finishRank === 1 ? '🥇' : o.finishRank === 2 ? '🥈' : '🥉';
    const evText = (o.events || []).filter((t) => t !== 'finish').map(eventLabel).join(' · ');
    return `
      <div class="podium-row rank-${o.finishRank}">
        <span class="medal">${medal}</span>
        <span class="gate-badge">${o.gate}</span>
        ${h ? silkSpan(h.silk) : ''}
        <span class="podium-name"><b>${esc(o.name)}</b><small>${o.finishRank === 1 ? '우승' : o.marginLabel} · ${o.timeText}${evText ? ' · ' + esc(evText) : ''}</small></span>
      </div>`;
  }).join('');
  const dnfHtml = res.dnf.length
    ? `<div class="dnf-box"><b>낙마 · 실격(DNF) ${res.dnf.length}두</b>${res.dnf.map((d) => '<div>' + d.gate + '번 ' + esc(d.name) + ' — ' + esc(d.note) + ' (' + d.timeText + ')</div>').join('')}</div>`
    : '';
  const t = S.settlement;
  const ticketRows = t.tickets.map((x) => {
    const cls = x.refunded ? 'refund' : x.won ? 'won' : 'lost';
    return `
      <tr class="${cls}">
        <td>${esc(ticketText(x))}</td>
        <td>${fmt(x.amount)}</td>
        <td>${fmtOdds(x.finalOdds)}배</td>
        <td><b>${esc(x.statusText)}</b></td>
        <td>${fmt(x.payout)}</td>
        <td class="${x.profit > 0 ? 'pos' : x.profit < 0 ? 'neg' : ''}">${x.profit > 0 ? '+' : ''}${fmt(x.profit)}</td>
      </tr>`;
  }).join('');
  const netCls = t.net > 0 ? 'pos' : t.net < 0 ? 'neg' : '';
  panel.innerHTML = `
    <div class="panel-title-row">
      <h3>🏆 경주 결과 · 제${S.setup.raceIndex}경주 <small>${esc(S.setup.gradeLabel)} · ${S.setup.distance}m · ${esc(S.setup.weightRule)} · ${S.setup.fieldSize}두</small></h3>
      ${res.photoFinish ? '<span class="photo-tag">📸 사진판정 — ' + esc(res.order[1]?.marginLabel || '코차') + '</span>' : ''}
    </div>
    <div class="podium">${podium}</div>
    ${dnfHtml}
    <div class="settle-box">
      <h4>💳 마권 정산 결과</h4>
      ${t.tickets.length ? `
        <div class="table-scroll"><table class="result-table">
          <thead><tr><th>마권</th><th>구매금</th><th>확정 배당</th><th>결과</th><th>환급금</th><th>손익</th></tr></thead>
          <tbody>${ticketRows}</tbody>
        </table></div>` : '<p class="no-record">구매한 마권이 없어 정산할 마권이 없습니다. (관전 기록은 히스토리에 저장됩니다.)</p>'}
      <div class="settle-summary">
        <span>총 투자 <b>${fmt(t.totalStake)}</b></span>
        <span>총 환급 <b>${fmt(t.totalPayout)}</b>${t.totalRefund ? ` <small>(환불 ${fmt(t.totalRefund)} 포함)</small>` : ''}</span>
        <span>손익 <b class="${netCls}">${t.net > 0 ? '+' : ''}${fmt(t.net)}</b> 실버</span>
        <span>보유 자금 <b>${fmt(S.ledger.funds)}</b> 실버</span>
      </div>
    </div>
    <div class="result-actions"><button type="button" class="btn btn-primary" id="resultNewRaceBtn">🔄 다음 경주 편성</button></div>
  `;
  $('resultNewRaceBtn').addEventListener('click', () => createNewRace(false));
}

function renderBookPanel() {
  const list = HORSES.slice().sort((a, b) => b.rating - a.rating);
  const cards = list.map((h) => {
    const rec = S.data.records[h.id];
    const sum = summarizeRecord(rec);
    const g = gradeOf(h.rating);
    const inRace = S.setup?.runners.find((r) => r.horseId === h.id);
    return `
      <article class="book-card" tabindex="0" role="button" data-book-horse="${esc(h.id)}" aria-label="${esc(h.name)} 상세 보기">
        <div class="book-top">
          ${silkSpan(h.silk)}
          ${horseLookSVG(h, { gate: inRace ? inRace.gate : null, cls: 'mini' })}
          <div class="book-name"><b>${esc(h.name)}</b><small>${esc(h.engName)}</small></div>
          <span class="rating-badge">R ${h.rating}<small>${esc(g.label)}</small></span>
        </div>
        <div class="book-tags">
          <span>${esc(h.country)} · ${esc(h.era)}</span>
          <span>${esc(h.style)}</span>
          <span>${esc(h.bestDist.label)} ${h.bestDist.min}~${h.bestDist.max}m</span>
          <span>주로 ${esc(h.trackPref)}</span>
        </div>
        <div class="book-stats">
          ${['speed', 'stamina', 'guts', 'start', 'power'].map((k) => (
            `<span class="stat-mini"><i>${({ speed: '스피드', stamina: '스태미나', guts: '근성', start: '스타트', power: '파워' })[k]}</i><b>${h.stats[k]}</b></span>`
          )).join('')}
        </div>
        <div class="book-record">${careerLine(rec)}</div>
        <div class="book-recent">${finishBadges(rec, 5)} ${inRace ? `<span class="in-race-tag">이번 경주 ${inRace.gate}번 · ${inRace.weight}kg</span>` : ''}</div>
      </article>`;
  }).join('');
  $('bookPanel').innerHTML = `
    <div class="panel-title-row">
      <h3>📚 역대 명마 50두 도감</h3>
      <span class="mini">레이팅·스탯은 테스트 시뮬레이터 밸런스용 수치 · 전적은 프리시즌 50경주 + 진행한 경주 누적</span>
    </div>
    <div class="book-grid">${cards}</div>
  `;
  for (const el of $('bookPanel').querySelectorAll('[data-book-horse]')) {
    el.addEventListener('click', () => showHorse(el.dataset.bookHorse));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showHorse(el.dataset.bookHorse); } });
  }
}

function renderHistoryPanel() {
  const hist = S.data.history || [];
  if (!hist.length) {
    $('historyPanel').innerHTML = '<div class="panel-title-row"><h3>📜 경주 기록</h3></div><p class="no-record">아직 진행한 경주가 없습니다. 경주를 완료하면 결과와 정산 내역이 여기에 저장됩니다.</p>';
    return;
  }
  const items = hist.map((r) => {
    const date = new Date(r.date).toLocaleString('ko-KR');
    const top = (r.top3 || []).map((o) => `<li><span class="gate-badge tiny">${o.gate}</span> <b>${esc(o.name)}</b> <small>${o.timeText || ''} ${o.marginLabel ? '· ' + esc(o.marginLabel) : ''}</small></li>`).join('');
    const tickets = (r.tickets || []).map((t) => (
      `<li class="${t.refunded ? 'refund' : t.won ? 'won' : 'lost'}">${esc(t.text)} · ${fmt(t.amount)} 실버 · ${esc(t.statusText)}${t.payout ? ' · 환급 ' + fmt(t.payout) : ''}</li>`
    )).join('');
    return `
      <article class="history-item">
        <div class="history-head">
          <b>제${r.raceIndex}경주</b>
          <span class="chip">${esc(r.gradeLabel)} · ${r.distance}m · ${esc(r.weightRule)} · ${r.fieldSize}두</span>
          <span class="chip">주로 ${esc(r.going)} · ${esc(r.weather)}</span>
          ${r.photoFinish ? '<span class="photo-tag">📸 사진판정</span>' : ''}
          <small>${esc(date)}</small>
        </div>
        <ol class="history-top">${top}</ol>
        ${(r.dnf && r.dnf.length) ? `<div class="history-dnf">낙마 DNF: ${r.dnf.map((d) => d.gate + '번 ' + esc(d.name)).join(', ')}</div>` : ''}
        ${tickets ? `<ul class="history-tickets">${tickets}</ul><div class="history-net">손익 <b class="${r.net > 0 ? 'pos' : r.net < 0 ? 'neg' : ''}">${r.net > 0 ? '+' : ''}${fmt(r.net)}</b> 실버</div>` : '<div class="mini">마권 구매 없음 (관전)</div>'}
      </article>`;
  }).join('');
  $('historyPanel').innerHTML = `<div class="panel-title-row"><h3>📜 경주 기록</h3><span class="mini">최근 ${hist.length}경주 · localStorage 저장</span></div><div class="history-list">${items}</div>`;
}

// ─────────────────────────── 말 상세 모달 ───────────────────────────
function showHorse(horseId) {
  const h = HORSE_BY_ID[horseId];
  if (!h) return;
  S.modalHorseId = horseId;
  const rec = S.data.records[horseId];
  const sum = summarizeRecord(rec);
  const g = gradeOf(h.rating);
  const inRace = S.setup?.runners.find((r) => r.horseId === horseId);
  const raceInfo = inRace ? `
    <div class="modal-race-now">
      <b>이번 제${S.setup.raceIndex}경주 출주 정보</b>
      <span>${inRace.gate}번 게이트 · ${inRace.weight}kg (${esc(S.setup.weightRule)}) · 컨디션 ${esc(inRace.condition)} · 기수 ${esc(jockeyName(inRace.jockeyId))}</span>
    </div>` : '';
  const recentRows = (rec?.recent || []).slice(0, 10).map((e) => {
    const fin = e.finish === 'DNF' ? 'DNF' : `${e.finish}위`;
    const cls = e.finish === 'DNF' ? 'dnf' : (e.finish <= 3 ? `f${e.finish}` : 'fother');
    return `
      <tr>
        <td>제${e.raceIndex}경주<small>${esc(e.gradeLabel || e.typeLabel || '')}</small></td>
        <td>${e.distance}m</td>
        <td>${esc(e.going)}</td>
        <td>${e.weight}kg</td>
        <td>${e.gate}번 / ${e.fieldSize}두</td>
        <td>${esc(e.condition || '—')}</td>
        <td><span class="finish-badge ${cls}">${fin}</span></td>
        <td>${e.timeText || '—'}</td>
        <td>${esc(e.marginLabel || '—')}</td>
        <td>${esc(e.note || '—')}</td>
      </tr>`;
  }).join('');
  $('modalTitle').textContent = `${h.name} (${h.engName})`;
  $('modalBody').innerHTML = `
    <div class="modal-horse-head">
      <div class="modal-look">
        ${horseLookSVG(h, { gate: inRace ? inRace.gate : null, showJockey: true, cls: 'large' })}
        ${silkSpan(h.silk, 'large')}
      </div>
      <div class="modal-meta">
        <div class="chip-row">
          <span class="chip strong">R ${h.rating} · ${esc(g.label)}</span>
          <span class="chip">${esc(h.country)}</span>
          <span class="chip">${esc(h.era)}</span>
          <span class="chip">모색 ${esc(h.coat)}</span>
          <span class="chip">이마 ${esc(h.blaze)}</span>
        </div>
        <p class="modal-bio">${esc(h.bio)}</p>
        <p class="look-line">${esc(appearanceText(h))}</p>
      </div>
    </div>
    <div class="modal-grid">
      <div class="modal-stats">
        <h4>능력치</h4>
        ${[['speed', '스피드'], ['stamina', '스태미나'], ['guts', '근성'], ['start', '스타트'], ['power', '파워']].map(([k, label]) => (
          `<div class="stat-row"><span>${label}</span><div class="stat-bar"><i style="width:${h.stats[k]}%"></i></div><b>${h.stats[k]}</b></div>`
        )).join('')}
        <div class="apt-row">
          <span>각질 <b>${esc(h.style)}</b></span>
          <span>적정거리 <b>${esc(h.bestDist.label)} ${h.bestDist.min}~${h.bestDist.max}m</b></span>
          <span>선호 주로 <b>${esc(h.trackPref)}</b></span>
        </div>
      </div>
      <div class="modal-record">
        <h4>통산 전적</h4>
        <p class="record-big">${sum.starts}전 <b>${sum.wins}</b>승 <b>${sum.seconds}</b>2착 <b>${sum.thirds}</b>3착 · 낙마 ${sum.falls}회</p>
        <p>승률 <b>${fmtPct(sum.winRate)}</b> · 복승률 <b>${fmtPct(sum.placeRate)}</b> · 연대율 <b>${fmtPct(sum.showRate)}</b></p>
        <div class="recent-line">최근 5전 ${finishBadges(rec, 5)}</div>
        <p class="mini">최근 5전 폼 점수 ${sum.formScore.toFixed(2)} · 거리 적합 최근 ${sum.distPlaces}/${sum.distStarts} · 주로 적합 최근 ${sum.goingPlaces}/${sum.goingStarts}</p>
      </div>
    </div>
    ${raceInfo}
    <h4>최근 경주 상세 기록</h4>
    <div class="table-scroll">
      <table class="detail-table">
        <thead><tr><th>경주</th><th>거리</th><th>주로</th><th>부담중량</th><th>게이트/두수</th><th>컨디션</th><th>착순</th><th>주파</th><th>차이</th><th>특이사항</th></tr></thead>
        <tbody>${recentRows || '<tr><td colspan="10">기록이 없습니다.</td></tr>'}</tbody>
      </table>
    </div>
  `;
  $('horseModal').hidden = false;
  $('modalClose').focus();
}

function closeModal() {
  $('horseModal').hidden = true;
  S.modalHorseId = null;
}

// ─────────────────────────── 캔버스 트랙 ───────────────────────────
function resizeCanvas() {
  const wrap = $('canvasWrap');
  const canvas = $('trackCanvas');
  if (!wrap || !canvas) return;
  const N = S.setup?.fieldSize || 8;
  const cssH = Math.round(clamp(130 + N * 30, 320, 620));
  wrap.style.height = `${cssH}px`;
  const cssW = Math.max(280, wrap.clientWidth || 720);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = '100%';
  canvas.style.height = `${cssH}px`;
  S.ctx = canvas.getContext('2d');
  S.canvasW = cssW;
  S.canvasH = cssH;
  S.canvasScale = dpr;
}

function shade(hex, amt) {
  try {
    const c = hex.replace('#', '');
    const n = parseInt(c.length === 3 ? c.split('').map((x) => x + x).join('') : c, 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(clamp(r + amt * 255, 0, 255));
    g = Math.round(clamp(g + amt * 255, 0, 255));
    b = Math.round(clamp(b + amt * 255, 0, 255));
    return `rgb(${r},${g},${b})`;
  } catch { return hex; }
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function activeEffect(r, type) {
  const t = S.race?.t ?? 0;
  return (r.effects || []).some((e) => e.type === type && e.until > t);
}

function spawnDust(r, going, count = 1) {
  const rnd = Math.random;
  for (let i = 0; i < count; i++) {
    const splash = going !== '양호';
    const isClod = going === '불량';
    const kind = isClod ? (rnd() < 0.55 ? 'clod' : 'dust') : (going === '다습' ? (rnd() < 0.35 ? 'splash' : 'dust') : 'dust');
    const life = kind === 'splash' ? 0.28 + rnd() * 0.32 : 0.36 + rnd() * 0.52;
    const rgb = kind === 'splash' ? '186,228,255' : kind === 'clod' ? '54,34,20' : (going === '양호' ? '205,170,124' : '142,108,78');
    S.particles.push({
      d: (r.dist || 0) - 0.25 - rnd() * 0.55,
      gate: r.gate,
      dy: 2.5 + rnd() * 4.5,
      vd: -(0.2 + rnd() * 0.8),
      vdy: -(kind === 'splash' ? 12 + rnd() * 26 : 4 + rnd() * 14),
      grav: kind === 'splash' ? 70 : isClod ? 28 : -3,
      size: kind === 'clod' ? 1.8 + rnd() * 2.4 : kind === 'splash' ? 1.0 + rnd() * 1.6 : 1.4 + rnd() * 2.4,
      life, maxLife: life, kind, rgb,
      alpha: kind === 'splash' ? 0.82 : isClod ? 0.72 : 0.52,
    });
  }
}

function spawnFallBurst(r) {
  const rnd = Math.random;
  for (let i = 0; i < 30; i++) {
    const life = 0.4 + rnd() * 0.6;
    const isClod = rnd() < 0.5;
    S.particles.push({
      d: (r.dnfAt || 0) + (rnd() - 0.5) * 2.2,
      gate: r.gate,
      dy: (rnd() - 0.5) * 12,
      vd: (rnd() - 0.5) * 2.4,
      vdy: -(10 + rnd() * 48),
      grav: 130,
      size: 1.8 + rnd() * 3.4,
      life, maxLife: life,
      kind: isClod ? 'clod' : 'dust',
      rgb: isClod ? '54,34,20' : '205,170,124',
      alpha: 0.72,
    });
  }
}

function updateParticles(dt) {
  if (!S.race || !S.setup) return;
  const going = S.setup.going;
  for (const r of S.race.runners) {
    if (r.dnf || r.finished) continue;
    const vel = r.vel || 0;
    if (vel < 4) continue;
    const baseRate = going === '불량' ? 16 : going === '다습' ? 13 : 10;
    const spurt = activeEffect(r, 'spurt');
    const rate = baseRate * (vel / 16) * (spurt ? 1.45 : 1);
    S.dustAcc[r.gate] = (S.dustAcc[r.gate] || 0) + rate * dt;
    while (S.dustAcc[r.gate] >= 1) {
      S.dustAcc[r.gate] -= 1;
      spawnDust(r, going, 1);
    }
  }
  // 낙마한 기수가 트랙에 떨어질 때 흙먼지 한 번 더
  for (const r of S.race.runners) {
    if (!r.dnf) continue;
    const age = S.race.t - (r.dnfTime ?? 0);
    const key = `land-${r.gate}`;
    if (age >= 0.55 && !S.fallBursts[key]) {
      S.fallBursts[key] = true;
      for (let i = 0; i < 8; i++) spawnDust({ gate: r.gate, dist: (r.dnfAt || 0) + 1.0 }, going, 1);
    }
  }
  const alive = [];
  for (const p of S.particles) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.d += p.vd * dt;
    p.dy += p.vdy * dt;
    p.vdy += p.grav * dt;
    if (p.kind === 'clod' && p.dy > 6) { p.dy = 6; p.vdy = 0; p.vd *= 0.9; }
    alive.push(p);
  }
  S.particles = alive.length > 340 ? alive.slice(-340) : alive;
}

function drawParticles(ctx, laneCenter, mapX, W) {
  if (!S.particles.length) return;
  for (const p of S.particles) {
    const x = mapX(p.d);
    if (x < -20 || x > W + 20) continue;
    const y = laneCenter(p.gate) + p.dy;
    const a = clamp(p.life / p.maxLife, 0, 1) * p.alpha;
    if (p.kind === 'splash') {
      ctx.fillStyle = `rgba(${p.rgb},${a.toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(x, y, p.size * 1.45, p.size * 0.72, -0.5, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'clod') {
      ctx.fillStyle = `rgba(${p.rgb},${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, p.size, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = `rgba(${p.rgb},${a.toFixed(3)})`;
      const rad = p.size * (1.45 - 0.55 * (p.life / p.maxLife));
      ctx.beginPath(); ctx.arc(x, y, Math.max(0.6, rad), 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawRunner(ctx, x, y, s, horse, r) {
  const raceT = S.race?.t ?? 0;
  const isDnf = !!r.dnf;
  const coat = COATS[horse.coat] || '#6b3d22';
  const coatDark = shade(coat, -0.24);
  const coatLight = shade(coat, 0.06);
  const mane = horse.mane || '#1b1310';
  const silk = horse.silk;
  const b = horse.build || { length: 1, height: 1, depth: 1 };
  const vel = r.vel || 0;
  const cadence = clamp(vel / 16, 0.25, 1.25);
  const basePhase = r.gaitPhase ?? ((r.dist || 0) * 0.86 + r.gate * 1.7);
  const extra = r.finished ? Math.max(0, (raceT - (r.finishTime || raceT)) * 3.5) : 0;
  let age = 0;
  let phase;
  if (isDnf) {
    age = Math.max(0, raceT - (r.dnfTime ?? raceT));
    const gaitDecay = (1 - Math.exp(-age * 1.7)) / 1.7;
    phase = (r.gaitPhase || 0) + (r.fallVel || 8) * 0.86 * gaitDecay;
  } else {
    phase = basePhase + extra;
  }
  const amp = isDnf ? Math.max(0.25, Math.exp(-age * 1.2)) : (0.55 + 0.45 * cadence);
  const isSpurt = !isDnf && activeEffect(r, 'spurt');
  const isBump = !isDnf && activeEffect(r, 'bump');
  const isSlip = !isDnf && activeEffect(r, 'slip');
  const bob = Math.sin(phase * 2) * (1.5 * amp) * s + (isDnf ? Math.sin(age * 6) * Math.max(0, 2.5 - age * 2) * s : 0);
  const rock = Math.sin(phase) * 0.05 * amp + (isBump ? Math.sin(phase * 6) * 0.08 : 0) + (isSlip ? Math.sin(phase * 3.2) * 0.05 : 0);
  const shakeX = isBump ? Math.sin(phase * 5.5) * 2.2 * s : 0;

  // 라스트 스퍼트 오라·바람선
  if (isSpurt) {
    ctx.save();
    const gx = x + shakeX, gy = y - 8 * s;
    const grad = ctx.createRadialGradient(gx, gy, 1, gx, gy, 30 * s);
    grad.addColorStop(0, 'rgba(255,236,150,.55)');
    grad.addColorStop(0.55, 'rgba(255,196,90,.22)');
    grad.addColorStop(1, 'rgba(255,196,90,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(gx, gy, 31 * s, 18 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.65)';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    for (let i = 0; i < 3; i++) {
      const ly = gy - 8 * s + i * 7 * s;
      const len = (14 + ((phase * 12 + i * 9) % 10)) * s;
      ctx.beginPath(); ctx.moveTo(gx - 20 * s, ly); ctx.lineTo(gx - 20 * s - len, ly); ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x + shakeX, y - bob * 0.55);
  ctx.rotate(rock);
  const sx = s * (b.length || 1);
  const sy = s * (b.height || 1);
  ctx.scale(sx, sy);

  // 그림자
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath(); ctx.ellipse(0, 10.5, 14.5, 3.0, 0, 0, Math.PI * 2); ctx.fill();

  // 4개 다리 — 프레임별 갤럽 사이클 (속도 비례)
  const frontSock = horse.socks === '앞' || horse.socks === '앞뒤';
  const hindSock = horse.socks === '뒤' || horse.socks === '앞뒤';
  const legs = [
    { x: -7.2, y: 1.0, off: 0.0, front: false, shade: -0.26 },
    { x: -5.2, y: 1.5, off: 0.65, front: false, shade: -0.14 },
    { x: 5.4, y: 0.4, off: 2.15, front: true, shade: -0.14 },
    { x: 7.6, y: 0.7, off: 2.85, front: true, shade: -0.26 },
  ];
  for (const leg of legs) {
    const la = phase + leg.off;
    const swing = Math.sin(la) * (3.8 * amp);
    const lift = Math.max(0, Math.cos(la)) * (3.6 * amp);
    const kneeX = leg.x + swing * 0.55;
    const kneeY = leg.y + 4.2 - lift * 0.55;
    const hoofX = leg.x + swing;
    const hoofY = leg.y + 8.6 - lift;
    ctx.strokeStyle = shade(coat, leg.shade);
    ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(leg.x, leg.y); ctx.lineTo(kneeX, kneeY); ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(kneeX, kneeY); ctx.lineTo(hoofX, hoofY); ctx.stroke();
    if ((leg.front && frontSock) || (!leg.front && hindSock)) {
      ctx.strokeStyle = '#f4f4ef';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(kneeX + (hoofX - kneeX) * 0.35, kneeY + (hoofY - kneeY) * 0.35);
      ctx.lineTo(hoofX, hoofY);
      ctx.stroke();
    }
    ctx.fillStyle = '#1f1712';
    ctx.beginPath(); ctx.ellipse(hoofX + 0.5, hoofY + 0.4, 1.0, 0.65, 0, 0, Math.PI * 2); ctx.fill();
  }

  // 꼬리 흔들림
  const tailSway = Math.sin(phase * 1.25) * 1.7 * amp;
  const tailSway2 = Math.sin(phase * 0.8 + 1.2) * 2.0 * amp;
  ctx.strokeStyle = mane; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-12.2, -4.2);
  ctx.quadraticCurveTo(-17.5 + tailSway * 0.3, -2.5 + tailSway2 * 0.4, -17.2 + tailSway, 2.6 + tailSway2);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-12.4, -5.0);
  ctx.quadraticCurveTo(-16.4, -3.8 + tailSway2 * 0.3, -17.8 + tailSway * 1.2, 0.8 + tailSway2 * 0.8);
  ctx.stroke();

  // 몸통 (체격 depth 반영)
  const depth = b.depth || 1;
  ctx.fillStyle = coat;
  ctx.beginPath(); ctx.ellipse(0, -3.0, 12.4, 5.4 * depth, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = coatLight;
  ctx.beginPath(); ctx.ellipse(-1.2, -4.8, 8.8, 2.2 * depth, -0.08, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = coatDark; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.ellipse(0, -3.0, 12.4, 5.4 * depth, 0, 0, Math.PI * 2); ctx.stroke();

  // 목·머리 (상하 리듬)
  const headBob = Math.sin(phase * 2 + 0.9) * 0.9 * amp;
  const headDip = isDnf ? Math.min(1.5, age * 1.2) : 0;
  ctx.save();
  ctx.translate(0, headBob + headDip);
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(7.4, -5.4); ctx.lineTo(14.2, -10.8); ctx.lineTo(19.3, -9.8);
  ctx.lineTo(19.4, -6.8); ctx.lineTo(13.4, -3.6); ctx.closePath(); ctx.fill();
  // 갈기
  ctx.strokeStyle = mane; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(7.0, -6.4); ctx.lineTo(13.8, -11.8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8.8, -7.6); ctx.lineTo(11.5, -9.6); ctx.stroke();
  // 머리
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(14.0, -11.0); ctx.lineTo(19.0, -11.4); ctx.lineTo(22.4, -9.6);
  ctx.lineTo(22.2, -7.6); ctx.lineTo(18.2, -5.6); ctx.lineTo(14.8, -6.4); ctx.closePath(); ctx.fill();
  // 귀
  ctx.beginPath(); ctx.moveTo(15.0, -11.0); ctx.lineTo(15.8, -13.8); ctx.lineTo(17.4, -10.9); ctx.closePath(); ctx.fill();
  // 앞갈기
  ctx.strokeStyle = mane; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(15.2, -11.6); ctx.lineTo(18.0, -10.6); ctx.stroke();
  // 이마 무늬(blaze)
  ctx.fillStyle = 'rgba(248,248,245,.92)';
  if (horse.blaze === '별') {
    ctx.beginPath(); ctx.moveTo(17.0, -10.4); ctx.lineTo(18.1, -9.3); ctx.lineTo(17.0, -8.2); ctx.lineTo(15.9, -9.3); ctx.closePath(); ctx.fill();
  } else if (horse.blaze === '유성') {
    ctx.beginPath(); ctx.moveTo(16.8, -10.8); ctx.lineTo(18.0, -9.6); ctx.lineTo(16.8, -8.4); ctx.lineTo(15.6, -9.6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(17.4, -8.0, 0.55, 1.4, 0.35, 0, Math.PI * 2); ctx.fill();
  } else if (horse.blaze === '유선') {
    ctx.beginPath(); ctx.moveTo(16.2, -10.9); ctx.quadraticCurveTo(18.2, -9.4, 20.4, -8.3);
    ctx.quadraticCurveTo(18.6, -8.0, 15.7, -9.7); ctx.closePath(); ctx.fill();
  }
  // 눈
  ctx.fillStyle = '#111';
  ctx.beginPath(); ctx.arc(19.4, -9.1, 0.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // 안장포(마번)
  ctx.fillStyle = '#f8fafc';
  roundRect(ctx, -4.6, -5.6, 8.0, 7.4, 1.3); ctx.fill();
  ctx.strokeStyle = '#111827'; ctx.lineWidth = 0.75; ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.font = `bold ${Math.max(7, 7.6)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(r.gate), -0.6, -1.7);

  // 기수 (낙마 시 빈 안장)
  if (!isDnf) {
    const jBob = Math.sin(phase * 2 + 0.7) * 1.25 * amp;
    ctx.save();
    ctx.translate(1.6, -10.8 + jBob);
    ctx.rotate(0.42 + Math.sin(phase) * 0.03 * amp);
    ctx.fillStyle = silk.main;
    roundRect(ctx, -3.0, -6.0, 6.2, 8.2, 2.2); ctx.fill();
    ctx.save(); roundRect(ctx, -3.0, -6.0, 6.2, 8.2, 2.2); ctx.clip();
    ctx.fillStyle = silk.sub;
    if (silk.pattern === 'stripes') { ctx.fillRect(-1.2, -6, 1.4, 8.2); ctx.fillRect(1.2, -6, 1.2, 8.2); }
    else if (silk.pattern === 'hoops') { ctx.fillRect(-3, -4.4, 6.2, 1.4); ctx.fillRect(-3, -1.4, 6.2, 1.3); }
    else if (silk.pattern === 'sash') { ctx.beginPath(); ctx.moveTo(-3, 2.4); ctx.lineTo(3.2, -6); ctx.lineTo(3.2, -3.2); ctx.lineTo(-3, 5); ctx.fill(); }
    else if (silk.pattern === 'check') { ctx.fillRect(-3, -6, 3.1, 3.1); ctx.fillRect(0.1, -2.9, 3.1, 3.1); }
    else if (silk.pattern === 'stars') { for (const [dx, dy] of [[-1.3, -4.4], [1.5, -3], [-0.4, -1.2]]) { ctx.beginPath(); ctx.arc(dx, dy, 0.85, 0, Math.PI * 2); ctx.fill(); } }
    ctx.restore();
    ctx.strokeStyle = shade(silk.main, -0.25); ctx.lineWidth = 0.55;
    roundRect(ctx, -3.0, -6.0, 6.2, 8.2, 2.2); ctx.stroke();
    // 바지·부츠
    ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(1.0, 1.8); ctx.lineTo(4.8, 4.6); ctx.stroke();
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(4.8, 4.6); ctx.lineTo(4.0, 7.2); ctx.stroke();
    // 팔·고삐
    ctx.strokeStyle = silk.sub; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(2.2, -3.4); ctx.lineTo(8.6, 0.2); ctx.stroke();
    // 채찍
    ctx.strokeStyle = '#2f1d12'; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(-1.2, -4.4); ctx.lineTo(-8.2, -9.2); ctx.stroke();
    // 헬멧
    ctx.fillStyle = silk.main;
    ctx.beginPath(); ctx.arc(0.6, -8.8, 2.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = silk.sub;
    ctx.fillRect(-1.4, -11.2, 3.6, 1.2);
    ctx.fillStyle = 'rgba(17,24,39,.8)';
    ctx.beginPath(); ctx.ellipse(2.0, -7.8, 1.5, 0.65, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else {
    // 빈 안장 등자
    ctx.strokeStyle = '#d6d3d1'; ctx.lineWidth = 0.9;
    const stir = Math.sin(age * 9) * 1.3;
    ctx.beginPath(); ctx.moveTo(-2.8, 1.8); ctx.lineTo(-3.2 + stir, 5.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2.4, 1.8); ctx.lineTo(2.8 - stir, 5.2); ctx.stroke();
  }

  ctx.restore();

  if (isDnf) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(220,38,38,.94)';
    roundRect(ctx, -18 * s, -27 * s, 36 * s, 11.5 * s, 4 * s); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.max(8, 8.4 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('낙마 DNF', 0, -21.2 * s);
    ctx.restore();
  }
}

function drawFallenJockey(ctx, xJ, y, s, horse, r, age) {
  const silk = horse.silk;
  const t = age;
  const ground = y + 2 * s;
  let jy, rot;
  if (t < 0.55) {
    jy = y - 15 * s - 78 * s * t + 230 * s * t * t;
    jy = Math.max(ground, jy);
    rot = t * 2.9;
  } else {
    const tb = t - 0.55;
    jy = ground - (tb < 0.22 ? Math.sin((tb / 0.22) * Math.PI) * 5 * s : 0);
    rot = 1.55 + Math.min(0.35, tb * 0.7);
  }
  ctx.save();
  ctx.translate(xJ, jy);
  ctx.rotate(rot);
  ctx.fillStyle = silk.main;
  roundRect(ctx, -5.2 * s, -3.6 * s, 10.4 * s, 7.2 * s, 2.8 * s); ctx.fill();
  ctx.fillStyle = silk.sub;
  if (silk.pattern === 'stripes') { ctx.fillRect(-2.4 * s, -3.6 * s, 1.8 * s, 7.2 * s); ctx.fillRect(1.2 * s, -3.6 * s, 1.6 * s, 7.2 * s); }
  else if (silk.pattern === 'hoops') { ctx.fillRect(-5.2 * s, -1.6 * s, 10.4 * s, 1.6 * s); }
  else if (silk.pattern === 'check') { ctx.fillRect(-5.2 * s, -3.6 * s, 5.2 * s, 3.6 * s); }
  ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 2.3 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(4.4 * s, -1.2 * s); ctx.lineTo(9.8 * s, 2.5 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3.8 * s, 1.6 * s); ctx.lineTo(8.6 * s, 5.4 * s); ctx.stroke();
  ctx.strokeStyle = silk.sub; ctx.lineWidth = 1.9 * s;
  ctx.beginPath(); ctx.moveTo(-4.2 * s, -1.5 * s); ctx.lineTo(-9.2 * s, 1.8 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4.0 * s, 1.5 * s); ctx.lineTo(-8.2 * s, 5.0 * s); ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.beginPath(); ctx.arc(9.8 * s, 2.5 * s, 1.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(8.6 * s, 5.4 * s, 1.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = silk.main;
  ctx.beginPath(); ctx.arc(6.4 * s, -2.6 * s, 3.1 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = silk.sub;
  ctx.fillRect(4.6 * s, -5.4 * s, 3.8 * s, 1.3 * s);
  ctx.restore();
}

function drawTrack() {
  const ctx = S.ctx;
  if (!ctx || !S.setup) return;
  const W = S.canvasW, H = S.canvasH, dpr = S.canvasScale;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // 하늘
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.42);
  sky.addColorStop(0, '#081829');
  sky.addColorStop(1, '#1b4266');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0a1727'; ctx.fillRect(0, H * 0.075, W, H * 0.105);
  ctx.fillStyle = 'rgba(255,220,120,.55)';
  for (let x = 6; x < W; x += 24) ctx.fillRect(x, H * 0.09, 9, 3);

  const trackTop = Math.round(H * 0.205);
  const trackBottom = H - 10;

  ctx.fillStyle = '#144a2d'; ctx.fillRect(0, trackTop - 12, W, 12);
  ctx.fillStyle = '#e8eef7'; ctx.fillRect(0, trackTop - 3, W, 3);

  const dirt = ctx.createLinearGradient(0, trackTop, 0, trackBottom);
  dirt.addColorStop(0, '#a17144'); dirt.addColorStop(0.5, '#8d5e36'); dirt.addColorStop(1, '#704628');
  ctx.fillStyle = dirt; ctx.fillRect(0, trackTop, W, trackBottom - trackTop);
  ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 1;
  for (let y = trackTop + 9; y < trackBottom; y += 13) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.fillStyle = '#0f3a23'; ctx.fillRect(0, trackBottom, W, H - trackBottom);
  ctx.fillStyle = '#e8eef7'; ctx.fillRect(0, trackBottom - 2, W, 2);

  const N = S.setup.fieldSize;
  const laneH = (trackBottom - trackTop - 8) / N;
  const laneCenter = (gate) => trackTop + 4 + (gate - 0.5) * laneH;
  ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.setLineDash([6, 7]); ctx.lineWidth = 1;
  for (let i = 1; i < N; i++) {
    const y = trackTop + 4 + i * laneH;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.setLineDash([]);

  const preview = S.setup.runners.map((r) => {
    const h = HORSE_BY_ID[r.horseId];
    return { ...r, horse: h, name: h.name, dist: 0, dnf: false, dnfAt: null, finished: false, finishTime: null, vel: 0 };
  });
  const runnersRaw = S.race ? S.race.runners : preview;
  const D = S.setup.distance;
  const leaderDist = Math.max(0, ...runnersRaw.filter((r) => !r.dnf).map((r) => r.dist || 0));
  const visibleMeters = 150;
  const camDist = Math.max(0, leaderDist - visibleMeters * 0.66);
  const x0 = 42, x1 = W - 16;
  const pxPerM = (x1 - x0) / visibleMeters;
  const mapX = (d) => x0 + (d - camDist) * pxPerM;

  // 출발선 / 게이트
  const sx = mapX(0);
  if (sx > -30 && sx < W + 30) {
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx, trackTop); ctx.lineTo(sx, trackBottom); ctx.stroke();
  }
  if (!S.race) {
    for (const r of preview) {
      const y = laneCenter(r.gate);
      ctx.fillStyle = 'rgba(0,0,0,.30)';
      ctx.fillRect(sx - 10, y - laneH * 0.42, 26, laneH * 0.84);
      ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1;
      ctx.strokeRect(sx - 10, y - laneH * 0.42, 26, laneH * 0.84);
    }
  }

  // 결승선
  const fx = mapX(D);
  if (fx > -24 && fx < W + 24) {
    const cell = 8;
    for (let y = trackTop, row = 0; y < trackBottom; y += cell, row++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (row + c) % 2 === 0 ? '#f8fafc' : '#111827';
        ctx.fillRect(fx + c * cell, y, cell, Math.min(cell, trackBottom - y));
      }
    }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('FINISH', fx + cell, trackTop - 6);
  }

  // 흙먼지/물보라 파티클
  if (S.race) drawParticles(ctx, laneCenter, mapX, W);

  // 말·기수
  const sorted = runnersRaw.slice().sort((a, b) => a.gate - b.gate);
  for (const r of sorted) {
    const horse = r.horse || HORSE_BY_ID[r.horseId];
    const age = r.dnf ? Math.max(0, (S.race?.t ?? 0) - (r.dnfTime ?? 0)) : 0;
    const coast = r.dnf ? Math.min(6.5, ((r.fallVel || 9) / 2.3) * (1 - Math.exp(-age * 1.4))) : 0;
    let displayDist;
    if (r.dnf) displayDist = (r.dnfAt || 0) + coast;
    else if (r.finished && S.race) displayDist = D + Math.min(34, Math.max(0, (S.race.t - (r.finishTime || 0)) * 4.5));
    else displayDist = r.dist || 0;
    const x = mapX(displayDist);
    if (x < -50 || x > W + 50) continue;
    const y = laneCenter(r.gate);
    const s = Math.max(0.82, Math.min(1.6, laneH / 21));
    drawRunner(ctx, x, y, s, horse, r);
  }

  // 낙마한 기수 (트랙에 떨어져 구르고 남는다)
  if (S.race) {
    for (const r of sorted) {
      if (!r.dnf) continue;
      const age = Math.max(0, S.race.t - (r.dnfTime ?? 0));
      const coast = Math.min(6.5, ((r.fallVel || 9) / 2.3) * (1 - Math.exp(-age * 1.4)));
      const jDist = (r.dnfAt || 0) + coast * 0.35 + Math.min(3.2, ((r.fallVel || 9) * 0.24) * (1 - Math.exp(-age * 1.9)));
      const xj = mapX(jDist);
      if (xj < -50 || xj > W + 50) continue;
      const y = laneCenter(r.gate);
      const s = Math.max(0.82, Math.min(1.6, laneH / 21));
      drawFallenJockey(ctx, xj, y, s, r.horse, r, age);
    }
  }
}

function rankLive() {
  if (!S.race) return [];
  return S.race.runners.slice().sort((a, b) => {
    if (a.dnf !== b.dnf) return a.dnf ? 1 : -1;
    if (a.dnf && b.dnf) return (b.dnfAt || 0) - (a.dnfAt || 0);
    if (a.finished && b.finished) return (a.finishRank || 99) - (b.finishRank || 99);
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.dist - a.dist;
  });
}

function updateTrackHud(force = false) {
  const overlay = $('trackOverlay');
  if (!overlay || !S.setup) return;
  if (S.activeTab !== 'race' && !force) return;
  let rankingHtml = '';
  let leftHtml = '';
  let leaderNow = null;
  if (S.race) {
    const ranked = rankLive();
    const leaderDist = Math.max(0, ...S.race.runners.filter((r) => !r.dnf).map((r) => r.dist || 0));
    const leader = ranked.find((r) => !r.dnf);
    leaderNow = leader;
    leftHtml = `
      <div class="hud-big">${Math.max(0, Math.ceil(S.setup.distance - leaderDist))}<span>m</span></div>
      <div class="hud-sub">남은 거리 · ⏱ ${formatTime(S.race.t)}</div>
      <div class="hud-sub">${leader ? `선두 ${leader.gate}번 ${esc(leader.name)}` : '출발 대기'}</div>`;
    rankingHtml = ranked.slice(0, 6).map((r, i) => {
      const h = HORSE_BY_ID[r.horseId];
      let gapText;
      if (r.dnf) gapText = '낙마 DNF';
      else if (r.finished) gapText = `${r.finishRank || (i + 1)}착 ${formatTime(r.finishTime)}`;
      else if (i === 0) gapText = '선두';
      else gapText = `+${Math.max(0, leaderDist - r.dist).toFixed(1)}m`;
      return `<div class="rank-row ${r.dnf ? 'dnf' : ''}">
        <span class="rank-no">${i + 1}</span>
        <span class="gate-dot">${r.gate}</span>
        <span class="rank-silk ${esc(h.silk.pattern)}" style="--main:${esc(h.silk.main)};--sub:${esc(h.silk.sub)}"></span>
        <span class="rank-name">${esc(r.name)}</span>
        <span class="rank-gap">${gapText}</span>
      </div>`;
    }).join('');
  } else {
    leftHtml = `
      <div class="hud-big">${S.setup.distance}<span>m</span></div>
      <div class="hud-sub">${S.setup.fieldSize}두 출주 · 주로 ${esc(S.setup.going)}</div>
      <div class="hud-sub">게이트 추첨 완료 · 출발 대기</div>`;
    rankingHtml = S.setup.runners.slice().sort((a, b) => a.gate - b.gate).slice(0, 6).map((r, i) => {
      const h = HORSE_BY_ID[r.horseId];
      return `<div class="rank-row waiting">
        <span class="rank-no">${r.gate}</span>
        <span class="rank-silk ${esc(h.silk.pattern)}" style="--main:${esc(h.silk.main)};--sub:${esc(h.silk.sub)}"></span>
        <span class="rank-name">${esc(h.name)}</span>
        <span class="rank-gap">${r.weight}kg</span>
      </div>`;
    }).join('');
  }
  const caption = S.commentary[0]?.text || (S.finished ? '경주가 종료되었습니다.' : (S.running && leaderNow ? `${leaderNow.gate}번 ${leaderNow.name} 선두로 달리는 중…` : '출발을 기다리고 있습니다…'));
  overlay.innerHTML = `
    <div class="track-hud-left">${leftHtml}</div>
    <div class="rank-board"><div class="rank-title">실시간 순위 ${S.setup.fieldSize > 6 ? '<small>상위 6두</small>' : ''}</div>${rankingHtml}</div>
    <div class="live-caption" id="liveCaption">${esc(caption)}</div>
  `;
}

// ─────────────────────────── 전역 이벤트/디버그 ───────────────────────────
function bindGlobalEvents() {
  window.addEventListener('resize', () => {
    if (S.activeTab === 'race') { resizeCanvas(); drawTrack(); }
  });
  $('refillBtn').addEventListener('click', () => {
    if (S.ledger.funds >= MIN_STAKE) return;
    S.ledger.funds += INITIAL_FUNDS;
    S.data.funds = S.ledger.funds;
    persistOpenRace();
    saveData(S.data);
    setStatus(`무료 리필 +${fmt(INITIAL_FUNDS)} 실버 지급 — 보유 ${fmt(S.ledger.funds)} 실버`);
    renderAll();
  });
  $('modalClose').addEventListener('click', closeModal);
  $('horseModal').addEventListener('click', (e) => {
    if (e.target.dataset && e.target.dataset.closeModal !== undefined) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('horseModal').hidden) closeModal();
  });
}

function exposeDebug() {
  window.__HORSE_RACING__ = {
    getState: () => ({
      horseCount: HORSES.length,
      startedCount: HORSES.filter((h) => (S.data.records[h.id]?.starts || 0) > 0).length,
      funds: S.ledger.funds,
      raceCounter: S.data.raceCounter,
      setup: S.setup,
      odds: S.odds,
      poolTotals: S.market ? Object.fromEntries(Object.entries(S.market.pools).map(([k, v]) => [k, v.total])) : null,
      placeCount: S.market?.placeCount,
      popularity: S.market?.popularity,
      mcStats: S.market?.mcStats,
      tickets: S.ledger.tickets,
      running: S.running,
      finished: S.finished,
      result: S.result,
      settlement: S.settlement,
      activeTab: S.activeTab,
      historyCount: S.data.history.length,
      commentary: S.commentary,
      modalHorseId: S.modalHorseId,
      speed: S.speed,
    }),
    getCompact: () => ({
      horseCount: HORSES.length,
      startedCount: HORSES.filter((h) => (S.data.records[h.id]?.starts || 0) > 0).length,
      funds: S.ledger.funds,
      raceCounter: S.data.raceCounter,
      fieldSize: S.setup?.fieldSize,
      gradeLabel: S.setup?.gradeLabel,
      distance: S.setup?.distance,
      weightRule: S.setup?.weightRule,
      going: S.setup?.going,
      selectionExplanation: S.setup?.selectionExplanation,
      ticketCount: S.ledger.tickets.length,
      running: S.running,
      finished: S.finished,
      winner: S.result?.order?.[0] ? { gate: S.result.order[0].gate, name: S.result.order[0].name, timeText: S.result.order[0].timeText } : null,
      dnf: S.result?.dnf?.map((d) => d.name) || [],
      settlement: S.settlement ? { totalStake: S.settlement.totalStake, totalPayout: S.settlement.totalPayout, net: S.settlement.net, tickets: S.settlement.tickets.map((t) => ({ text: ticketText(t), statusText: t.statusText, payout: t.payout, profit: t.profit })) } : null,
      historyCount: S.data.history.length,
      speed: S.speed,
    }),
    newRace: () => createNewRace(false),
    buy: buyTicket,
    setBetType,
    pickHorse,
    setStake: (v) => { S.stake = Number(v) || 0; renderBetPanel(); },
    start: startRace,
    setSpeed,
    setTab,
    showHorse,
    closeModal,
    // 테스트 전용: 진행 중인 경주에서 특정 게이트 말의 낙마(DNF) 연출을 강제로 발생시킨다.
    debugForceFall: (gate) => {
      if (!S.race || !S.running || S.race.finished) return false;
      const r = S.race.runners.find((x) => x.gate === Number(gate));
      if (!r || r.dnf || r.finished) return false;
      r.dnf = true;
      r.dnfTime = S.race.t;
      r.dnfAt = Math.min(S.setup.distance, r.dist || 0);
      r.fallVel = Math.max(6, r.vel || 10);
      r.dist = r.dnfAt;
      r.vel = 0;
      if (!r.eventTypes.includes('fall')) r.eventTypes.push('fall');
      S.race.events.push({ t: Number(S.race.t.toFixed(2)), type: 'fall', horseId: r.horseId, gate: r.gate, name: r.name, text: `기수 낙마! ${r.gate}번 ${r.name} 기수가 경주로에 떨어졌습니다! (실격·DNF)`, severity: 'danger' });
      return true;
    },
    getOdds: () => computeOdds(S.market),
    records: () => S.data.records,
    visuals: () => ({
      particles: S.particles.length,
      canvas: { w: S.canvasW, h: S.canvasH, scale: S.canvasScale },
      runners: S.race ? S.race.runners.map((r) => ({
        gate: r.gate, name: r.name, gaitPhase: r.gaitPhase, dnf: r.dnf,
        dnfTime: r.dnfTime, fallVel: r.fallVel,
        effects: (r.effects || []).map((e) => e.type), eventTypes: r.eventTypes,
        coat: r.horse.coat, mane: r.horse.mane, blaze: r.horse.blaze, socks: r.horse.socks, build: r.horse.build?.label,
      })) : [],
      appearance: HORSES.map((h) => ({ id: h.id, coat: h.coat, mane: h.mane, blaze: h.blaze, socks: h.socks, build: h.build?.label, silk: h.silk.pattern })),
    }),
  };
}

boot().catch((err) => {
  console.error('[horse-racing] boot failed', err);
  $('gateText').textContent = '시작 실패: ' + (err?.message || err);
  $('gateText').classList.add('error');
});

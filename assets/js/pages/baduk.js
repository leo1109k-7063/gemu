// =========================================================
// 바둑 페이지 (baduk.html) — 2026-12-28
//  · AI 대전(10단계 · 1~3단계 접바둑/흑 고정) · 로컬 2인 · 온라인 실시간 대전
//  · 룰 5종(한국/일본/중국/응씨/학생) · 형세판단 · 종국 계가 · 방송 HUD(승률/그래프/배지)
// =========================================================
import * as E from '../baduk-engine.js?v=20261228baduk1';
import { getSession, getBankToken, saveSession } from '../game-api.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const colorName = (c) => (c === E.BLACK ? '흑' : c === E.WHITE ? '백' : '?');
const PREF_KEY = 'gemu-baduk-prefs-v1';

const S = {
  mode: 'ai',
  ruleId: 'korean',
  size: 13,
  level: 1,
  colorPref: 'black',
  showCoords: false,
  hud: true,
  game: null,
  playerColor: E.BLACK,
  aiThinking: false,
  aiGen: 0,
  undoStack: [],
  winHistory: [],
  lastQuality: null,
  estimateOn: false,
  hoverPos: -1,
  // 2026-12-29: 19×19 오클릭 방지 — 확대/팬 보기 상태 + 착수 확인(가상 착수 → 확정)
  zoom: 1,
  panX: 0,
  panY: 0,
  previewPos: -1,
  confirmMode: false,
  resultOpen: false,
  rewardKey: null,
  matchId: null,
  kifuGid: null,
  scoringBusy: false,
  online: {
    room: null, rooms: [], sig: null, busy: false,
    listTimer: null, pollTimer: null, deadTimer: null,
    status: '', pollBusy: false, suppressPollUntil: 0
  }
};

/* ---------- 설정 ---------- */
function loadPrefs() {
  // 저장된 선택이 없으면 터치 기기(모바일)에서 착수 확인을 기본 ON
  S.confirmMode = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    if (E.RULE_IDS.includes(p.ruleId)) S.ruleId = p.ruleId;
    if ([9, 13, 19].includes(Number(p.size))) S.size = Number(p.size);
    if (Number(p.level) >= 1 && Number(p.level) <= 10) S.level = Number(p.level);
    if (['black', 'white', 'random'].includes(p.colorPref)) S.colorPref = p.colorPref;
    if (typeof p.showCoords === 'boolean') S.showCoords = p.showCoords;
    if (typeof p.hud === 'boolean') S.hud = p.hud;
    if (typeof p.confirmMode === 'boolean') S.confirmMode = p.confirmMode;
  } catch { /* ignore */ }
}
function savePrefs() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({
      ruleId: S.ruleId, size: S.size, level: S.level,
      colorPref: S.colorPref, showCoords: S.showCoords, hud: S.hud,
      confirmMode: S.confirmMode
    }));
  } catch { /* ignore */ }
}

/* ---------- 토스트 ---------- */
let toastTimer = null;
function toast(msg, kind = 'ok') {
  let el = document.getElementById('bd-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'bd-toast';
    el.className = 'cg-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.dataset.kind = kind;
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el?.remove(); }, 3400);
}
function toastForReason(reason) {
  if (reason === 'occupied') toast('이미 돌이 있는 자리예요.', 'err');
  else if (reason === 'ko') toast('패(Ko) — 바로 되따낼 수 없어요.', 'err');
  else if (reason === 'suicide') toast('자살수는 둘 수 없어요.', 'err');
  else if (reason === 'not_playing') toast('지금은 착수할 수 없어요.', 'err');
}

/* ---------- Supabase RPC ---------- */
const RPC_BASE = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/`;
async function sbRpc(name, body) {
  let resp;
  try {
    resp = await fetch(RPC_BASE + name, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
  } catch {
    const e = new Error('서버에 연결하지 못했어요.');
    e.code = 'NETWORK';
    throw e;
  }
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    const code = data?.message || data?.details || data?.hint || `HTTP ${resp.status}`;
    const e = new Error(code);
    e.code = code;
    e.status = resp.status;
    throw e;
  }
  if (data && data.ok === false && !('granted_coins' in data)) {
    const code = data.message || data.code || '요청에 실패했어요.';
    const e = new Error(code);
    e.code = code;
    throw e;
  }
  return data;
}

function isLoggedIn() {
  return Boolean(getBankToken() && getSession()?.nickname);
}
function newMatchId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}
function newGid() {
  return `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/* ---------- 로컬 저장(계정별 localStorage) — 게임 저장 · 내 기보 ---------- */
const SAVE_LIMIT = 5;
const KIFU_LIMIT = 50;
const lsJson = {
  get(key, dflt) { try { const raw = localStorage.getItem(key); return raw == null ? dflt : JSON.parse(raw); } catch { return dflt; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } },
  del(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } }
};
function dataOwner() {
  const nick = String(getSession()?.nickname || '').trim().toLowerCase();
  return nick ? `user:${nick}` : 'guest';
}
const savesKey = () => `gemu-baduk-saves-v1:${dataOwner()}`;
const kifuKey = () => `gemu-baduk-kifu-v1:${dataOwner()}`;
const pad2 = (n) => String(n).padStart(2, '0');
function fmtStamp(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function serializeGame(g) {
  return {
    size: g.size, ruleId: g.ruleId, komi: g.komi,
    board: Array.from(g.board), turn: g.turn,
    captures: { 1: Number(g.captures?.[1] || 0), 2: Number(g.captures?.[2] || 0) },
    passes: g.passes || 0, lastMove: g.lastMove ?? -1, ko: g.ko ?? -1,
    prevBoardKey: g.prevBoardKey || null, moveCount: g.moveCount || 0,
    moves: (g.moves || []).map(m => ({ color: m.color, pos: m.pos, captured: m.captured || 0, selfCaptured: m.selfCaptured || 0, pass: !!m.pass })),
    handicap: (g.handicap || []).slice(), status: g.status || 'playing',
    dead: (g.dead || []).slice(), result: g.result ? JSON.parse(JSON.stringify(g.result)) : null
  };
}
function deserializeGame(o) {
  if (!o || !Array.isArray(o.board)) return null;
  const n = Number(o.size);
  if (!E.BOARD_SIZES.includes(n) || o.board.length !== n * n) return null;
  const ruleId = E.RULE_IDS.includes(o.ruleId) ? o.ruleId : 'korean';
  const st = E.initState({ size: n, rule: ruleId, handicap: [] });
  st.board = Uint8Array.from(o.board.map(v => (v === E.BLACK || v === E.WHITE) ? v : 0));
  st.turn = o.turn === E.WHITE ? E.WHITE : E.BLACK;
  st.captures = { 1: Number(o.captures?.[1] || 0), 2: Number(o.captures?.[2] || 0) };
  st.passes = Number(o.passes || 0);
  st.lastMove = Number.isInteger(o.lastMove) ? o.lastMove : -1;
  st.ko = Number.isInteger(o.ko) ? o.ko : -1;
  st.prevBoardKey = typeof o.prevBoardKey === 'string' ? o.prevBoardKey : null;
  st.moveCount = Number(o.moveCount || 0);
  st.moves = Array.isArray(o.moves) ? o.moves.map(m => ({ color: m.color === E.WHITE ? E.WHITE : E.BLACK, pos: Number(m.pos), captured: Number(m.captured || 0), selfCaptured: Number(m.selfCaptured || 0), pass: !!m.pass })) : [];
  st.handicap = Array.isArray(o.handicap) ? o.handicap.map(Number).filter(i => i >= 0 && i < n * n) : [];
  st.status = ['playing', 'scoring', 'finished'].includes(o.status) ? o.status : 'playing';
  st.dead = Array.isArray(o.dead) ? o.dead.map(Number).filter(i => i >= 0 && i < n * n) : [];
  st.result = o.result || null;
  if (typeof o.komi === 'number') st.komi = o.komi;
  return st;
}
function rebuildUndoStack(rec) {
  const g = deserializeGame(rec.game);
  if (!g) return [];
  let st = E.initState({ size: g.size, rule: g.ruleId, handicap: g.handicap });
  const stack = [];
  const humanColor = rec.mode === 'ai' ? rec.playerColor : null;
  for (const m of g.moves) {
    const isHuman = rec.mode !== 'ai' || m.color === humanColor;
    if (isHuman) stack.push(E.cloneState(st));
    const r = m.pass ? E.applyPass(st) : E.applyMove(st, m.pos);
    if (!r.ok) break;
    st = r.state;
  }
  return stack;
}

function loadSaves() {
  const a = lsJson.get(savesKey(), []);
  return Array.isArray(a) ? a.filter(x => x && x.id && x.game) : [];
}
function persistSaves(list) { return lsJson.set(savesKey(), list.slice(0, SAVE_LIMIT)); }
function upsertSave(rec) {
  const list = loadSaves().filter(x => x.id !== rec.id);
  list.push(rec);
  list.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  return persistSaves(list);
}
function deleteSaveById(id) {
  if (!id) return;
  persistSaves(loadSaves().filter(x => x.id !== id));
}

function loadKifu() {
  const a = lsJson.get(kifuKey(), []);
  return Array.isArray(a) ? a.filter(x => x && x.id && Array.isArray(x.moves)) : [];
}
function persistKifu(list) { return lsJson.set(kifuKey(), list.slice(0, KIFU_LIMIT)); }
function upsertKifu(rec) {
  if (!rec) return false;
  const list = loadKifu().filter(x => x.id !== rec.id);
  list.push(rec);
  list.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  return persistKifu(list);
}

function saveModeLine(rec) {
  if (rec.mode === 'ai') return `🤖 AI ${rec.level}단계 · 내 돌 ${rec.playerColor === E.WHITE ? '백 ○' : '흑 ●'}`;
  if (rec.mode === 'local') return '👥 로컬 2인 대전';
  const p = rec.players || {};
  return `🌐 온라인 · 흑 ${p.black || '흑'} vs 백 ${p.white || '백'}`;
}
function saveSummary(rec) {
  const g = rec.game || {};
  const rule = E.getRule(rec.ruleId);
  const parts = [`${rec.size}×${rec.size}`, `${rule.name} 룰`];
  if (rec.mode === 'ai') parts.push(`AI ${rec.level}단계`);
  else if (rec.mode === 'local') parts.push('로컬 2인');
  if (g.handicap?.length) parts.push(`접바둑 ${g.handicap.length}점`);
  parts.push(`${g.moveCount || 0}수`);
  parts.push(fmtStamp(rec.savedAt));
  return parts.join(' · ');
}

function buildSaveRecord() {
  const g = S.game;
  if (!g || S.mode === 'online') return null;
  if (!S.kifuGid) S.kifuGid = newGid();
  return {
    v: 1, id: S.kifuGid, savedAt: new Date().toISOString(),
    mode: S.mode, size: g.size, ruleId: g.ruleId,
    level: S.mode === 'ai' ? S.level : null,
    colorPref: S.colorPref,
    playerColor: S.playerColor === E.WHITE ? E.WHITE : E.BLACK,
    matchId: S.matchId || null,
    game: serializeGame(g),
    winHistory: (S.winHistory || []).map(h => ({ move: Number(h.move) || 0, pBlack: Number(Number(h.pBlack).toFixed(4)) })),
    lastQuality: S.lastQuality || null
  };
}

function saveCurrentGame(manual = false) {
  if (S.mode === 'online' || !S.game) return false;
  if (S.game.status !== 'playing' && S.game.status !== 'scoring') return false;
  const rec = buildSaveRecord();
  if (!rec) return false;
  const ok = upsertSave(rec);
  refreshSaveUi();
  if (manual) toast(ok ? `💾 저장했어요 — ${saveSummary(rec)}` : '저장하지 못했어요 (저장 공간 부족).', ok ? 'ok' : 'err');
  return ok;
}
function syncSaveAfterChange() {
  if (S.mode === 'online' || !S.game) { refreshSaveUi(); return; }
  const g = S.game;
  const touched = !!g && (g.moves || []).some(m => S.mode !== 'ai' || m.color === S.playerColor);
  if ((g.status === 'playing' || g.status === 'scoring') && touched) saveCurrentGame(false);
  else refreshSaveUi();
}

function refreshSaveUi() {
  const resumeBtn = $('bd-resume-btn');
  if (!resumeBtn) return;
  const saves = loadSaves();
  const online = S.mode === 'online';
  const g = S.game;
  const curSaved = saves.find(x => x.id === S.kifuGid);
  const canSave = !online && !!g && (g.status === 'playing' || g.status === 'scoring');
  $('bd-save-btn').disabled = !canSave;
  resumeBtn.disabled = saves.length === 0;
  resumeBtn.textContent = saves.length > 1 ? `⏯ 이어하기 (${saves.length})` : '⏯ 이어하기';
  $('bd-save-delete-btn').disabled = !(curSaved || saves.length);
  const sumEl = $('bd-save-summary');
  if (!saves.length) {
    sumEl.classList.remove('is-on');
    sumEl.textContent = '저장된 판이 없어요. 진행 중에 💾 게임 저장을 누르면 언제든 이어서 둘 수 있어요.';
  } else {
    sumEl.classList.add('is-on');
    sumEl.innerHTML = `⏯ 마지막 저장: <b>${esc(saveSummary(saves[0]))}</b>${curSaved ? ' · 지금 판 저장됨' : ''}`;
  }
  const kifuSaveBtn = $('bd-kifu-save-btn');
  if (kifuSaveBtn) kifuSaveBtn.disabled = online || !g || !(g.moves?.length);
}

function resumeSave(save) {
  if (!save) return;
  const g = deserializeGame(save.game);
  if (!g) { toast('저장된 판을 불러오지 못했어요.', 'err'); return; }
  cancelAI();
  closeResult();
  S.resultOpen = false;
  if (S.mode === 'online' && S.online.room) leaveOnlineRoom(true);
  stopOnlineTimers();
  S.online.room = null;
  S.online.sig = null;
  S.mode = save.mode === 'local' ? 'local' : 'ai';
  S.ruleId = E.RULE_IDS.includes(save.ruleId) ? save.ruleId : g.ruleId;
  S.size = g.size;
  if (S.mode === 'ai' && Number(save.level) >= 1 && Number(save.level) <= 10) S.level = Number(save.level);
  if (['black', 'white', 'random'].includes(save.colorPref)) S.colorPref = save.colorPref;
  savePrefs();
  S.playerColor = S.mode === 'ai' ? (save.playerColor === E.WHITE ? E.WHITE : E.BLACK) : null;
  S.game = g;
  S.undoStack = rebuildUndoStack(save);
  if (Array.isArray(save.winHistory) && save.winHistory.length) {
    S.winHistory = save.winHistory.map(h => ({ move: Number(h.move) || 0, pBlack: Math.max(0, Math.min(1, Number(h.pBlack) || 0.5)) }));
  } else {
    pushInitialWin(g);
  }
  S.lastQuality = save.lastQuality || null;
  S.estimateOn = false;
  S.hoverPos = -1;
  S.previewPos = -1;
  S.rewardKey = null;
  S.matchId = save.matchId || null;
  S.kifuGid = save.id;
  S.aiThinking = false;
  resetZoom();
  updateModeTabs();
  updateAll();
  closeSaveModal();
  toast(`⏯ 저장한 판을 이어서 둡니다 — ${saveSummary(save)}`);
  if (S.game.status === 'playing' && S.mode === 'ai' && S.game.turn !== S.playerColor) scheduleAIMove();
}

function openSaveModal() {
  renderSaveList(loadSaves());
  $('bd-save-modal').hidden = false;
}
function closeSaveModal() { const m = $('bd-save-modal'); if (m) m.hidden = true; }
function renderSaveList(list) {
  const box = $('bd-save-list');
  if (!box) return;
  if (!list.length) { box.innerHTML = '<p class="bd-kifu-empty">저장된 판이 없어요.</p>'; return; }
  box.innerHTML = list.map(s => `<div class="bd-kifu-item">
      <div class="bd-kifu-item-main is-static">
        <b>${esc(saveModeLine(s))}</b>
        <span class="bd-kifu-meta">${esc(saveSummary(s))}</span>
      </div>
      <div class="bd-kifu-item-actions">
        <button type="button" class="bd-mini-btn is-primary" data-resume-id="${esc(s.id)}">⏯ 이어하기</button>
        <button type="button" class="bd-mini-btn is-danger" data-del-save="${esc(s.id)}">삭제</button>
      </div>
    </div>`).join('');
}
function onResumeClick() {
  const saves = loadSaves();
  if (!saves.length) { toast('저장된 판이 없어요.'); return; }
  if (saves.length === 1) resumeSave(saves[0]);
  else openSaveModal();
}
function onSaveDeleteClick() {
  const saves = loadSaves();
  if (!saves.length) return;
  const cur = saves.find(x => x.id === S.kifuGid);
  if (cur) {
    deleteSaveById(cur.id);
    refreshSaveUi();
    toast('이 판의 저장을 삭제했어요.');
  } else if (saves.length === 1) {
    deleteSaveById(saves[0].id);
    refreshSaveUi();
    closeSaveModal();
    toast('저장된 판을 삭제했어요.');
  } else {
    openSaveModal();
  }
}

/* ---------- 기보 기록 ---------- */
function kifuResultText(g, winnerColor, rule) {
  const r = g.result || {};
  const wName = winnerColor === E.BLACK ? '흑' : winnerColor === E.WHITE ? '백' : '무승부';
  if (r.reason === 'resign') return `${r.resignedBy === 'black' ? '흑' : '백'} 기권 · ${wName} 승`;
  if (r.reason === 'leave') return '상대 나감 · ' + (winnerColor ? `${wName} 승` : '무승부');
  if (!winnerColor) return '무승부';
  const diff = Number(r.diff) || 0;
  const unit = E.pointUnit(rule.id);
  let t = `${wName} ${Math.abs(diff).toFixed(1)}${unit} 승`;
  if (r.tieApplied) t += rule.tie === 'white' ? ' (동점 → 백 승)' : ' (동점 → 흑 승)';
  return t;
}
function buildKifuRecord() {
  const g = S.game;
  if (!g || !g.moves?.length) return null;
  const rule = E.getRule(g.ruleId);
  const finished = g.status === 'finished' && !!g.result;
  const room = S.mode === 'online' ? S.online.room : null;
  if (!S.kifuGid) S.kifuGid = newGid();
  let players;
  if (S.mode === 'ai') {
    players = {
      black: S.playerColor === E.BLACK ? '나' : `AI ${S.level}단계`,
      white: S.playerColor === E.WHITE ? '나' : `AI ${S.level}단계`
    };
  } else if (S.mode === 'local') {
    players = { black: '플레이어 1 (흑)', white: '플레이어 2 (백)' };
  } else {
    players = { black: room ? nickOf(room, 'black') : '흑', white: room ? nickOf(room, 'white') : '백' };
  }
  const rec = {
    v: 1, id: S.kifuGid, savedAt: new Date().toISOString(),
    mode: S.mode, size: g.size, ruleId: g.ruleId,
    level: S.mode === 'ai' ? S.level : null,
    playerColor: S.mode === 'ai' ? S.playerColor : (S.mode === 'online' ? S.playerColor : null),
    handicap: (g.handicap || []).slice(), komi: g.komi,
    players,
    status: finished ? 'finished' : (g.status === 'scoring' ? 'scoring' : 'playing'),
    moveCount: g.moves.length,
    moves: g.moves.map(m => ({ color: m.color, pos: Number(m.pos), pass: !!m.pass, captured: Number(m.captured || 0) })),
    result: null
  };
  if (finished) {
    const r = g.result;
    const winnerColor = r.winnerColor || (r.winner === 'black' ? E.BLACK : r.winner === 'white' ? E.WHITE : 0);
    rec.result = {
      winner: winnerColor === E.BLACK ? 'black' : winnerColor === E.WHITE ? 'white' : 'draw',
      winnerColor, reason: r.reason || 'score', resignedBy: r.resignedBy || null,
      tieApplied: !!r.tieApplied, black: r.black ?? null, white: r.white ?? null,
      diff: r.diff ?? null, unit: E.pointUnit(rule.id),
      text: kifuResultText(g, winnerColor, rule)
    };
  }
  return rec;
}
function saveKifuOnFinish() {
  const g = S.game;
  if (!g || g.status !== 'finished' || !g.moves?.length) {
    if (S.kifuGid) deleteSaveById(S.kifuGid);
    refreshSaveUi();
    return;
  }
  if (g.status === 'finished' && !S.kifuGid) S.kifuGid = newGid();
  const rec = buildKifuRecord();
  if (rec) {
    if (upsertKifu(rec)) deleteSaveById(rec.id);
  }
  refreshSaveUi();
}
function saveKifuManual() {
  if (S.mode === 'online') return;
  const rec = buildKifuRecord();
  if (!rec) { toast('저장할 수순이 없어요.', 'err'); return; }
  if (upsertKifu(rec)) toast(`📜 기보에 저장했어요 — ${kifuSummary(rec)}`);
  else toast('기보를 저장하지 못했어요 (저장 공간 부족).', 'err');
}
function kifuOutcome(rec) {
  if (rec.status !== 'finished' || !rec.result) return { cls: 'ing', label: rec.status === 'scoring' ? '🧮 계가 중' : '⏸ 진행 중' };
  const r = rec.result;
  if (r.winnerColor === 0) return { cls: 'draw', label: '🤝 무승부' };
  if (rec.mode === 'ai' || rec.mode === 'online') {
    const win = r.winnerColor === rec.playerColor;
    return win ? { cls: 'win', label: '🏆 승리' } : { cls: 'lose', label: '😢 패배' };
  }
  return { cls: r.winnerColor === E.BLACK ? 'black' : 'white', label: r.winnerColor === E.BLACK ? '흑 승' : '백 승' };
}
function kifuSummary(rec) {
  const rule = E.getRule(rec.ruleId);
  const out = kifuOutcome(rec);
  return `${rec.size}×${rec.size} · ${rule.name} 룰 · ${rec.moveCount}수 · ${out.label}`;
}

/* ---------- 기보 뷰어(복기) ---------- */
const KV = { rec: null, snaps: [], idx: 0, timer: null, numbers: true, open: false };
const kifuBg = { key: '', canvas: null };

function replayRecord(rec) {
  let st = E.initState({ size: rec.size, rule: rec.ruleId, handicap: rec.handicap || [] });
  const snaps = [E.cloneState(st)];
  for (const m of rec.moves || []) {
    let r;
    if (m.pass) r = E.applyPass(st);
    else r = E.applyMove(st, m.pos);
    if (!r.ok) break;
    st = r.state;
    snaps.push(E.cloneState(st));
  }
  return snaps;
}
function renderKifuList() {
  const list = loadKifu();
  const box = $('bd-kifu-list');
  $('bd-kifu-count').textContent = list.length ? `총 ${list.length}판 (최근 ${KIFU_LIMIT}판 보관)` : '';
  $('bd-kifu-clear-all').disabled = !list.length;
  if (!list.length) {
    box.innerHTML = '<p class="bd-kifu-empty">아직 저장된 기보가 없어요.<br>대국이 끝나면 자동으로 기보가 저장되고, 진행 중에도 📜 기보 저장으로 남길 수 있어요.</p>';
    return;
  }
  box.innerHTML = list.map(rec => {
    const out = kifuOutcome(rec);
    const rule = E.getRule(rec.ruleId);
    const han = rec.handicap?.length ? ` · 접바둑 ${rec.handicap.length}점` : '';
    const resTxt = rec.result?.text ? `<span class="bd-kifu-result">${esc(rec.result.text)}</span>` : '';
    return `<div class="bd-kifu-item">
      <button type="button" class="bd-kifu-item-main" data-kifu-open="${esc(rec.id)}">
        <span class="bd-kifu-badge ${out.cls}">${esc(out.label)}</span>
        <b>${esc(saveModeLine(rec))}</b>
        <span class="bd-kifu-meta">${esc(fmtStamp(rec.savedAt))} · ${rec.size}×${rec.size} · ${esc(rule.name)} 룰${han} · ${rec.moveCount}수</span>
        ${resTxt}
      </button>
      <div class="bd-kifu-item-actions">
        <button type="button" class="bd-mini-btn" data-kifu-open="${esc(rec.id)}">복기</button>
        <button type="button" class="bd-mini-btn" data-kifu-sgf="${esc(rec.id)}">SGF</button>
        <button type="button" class="bd-mini-btn is-danger" data-kifu-del="${esc(rec.id)}">삭제</button>
      </div>
    </div>`;
  }).join('');
}

function openKifuModal() {
  stopKvPlay();
  KV.rec = null;
  KV.snaps = [];
  KV.idx = 0;
  KV.open = true;
  renderKifuList();
  $('bd-kifu-list-view').hidden = false;
  $('bd-kifu-view').hidden = true;
  $('bd-kifu-modal').hidden = false;
}
function closeKifuModal() {
  stopKvPlay();
  $('bd-kifu-modal').hidden = true;
  KV.open = false;
  KV.rec = null;
}
function kifuInfoHTML(rec) {
  const out = kifuOutcome(rec);
  const rule = E.getRule(rec.ruleId);
  const han = rec.handicap?.length ? ` · 접바둑 ${rec.handicap.length}점` : '';
  return `<div class="bd-kifu-info-top"><span class="bd-kifu-badge ${out.cls}">${esc(out.label)}</span><b>${esc(saveModeLine(rec))}</b></div>
    <span class="bd-kifu-meta">${esc(fmtStamp(rec.savedAt))} · ${rec.size}×${rec.size} · ${esc(rule.name)} 룰${han} · 총 ${rec.moveCount}수</span>
    ${rec.result?.text ? `<span class="bd-kifu-result">${esc(rec.result.text)}</span>` : ''}`;
}
function openKifuViewer(id) {
  const rec = loadKifu().find(x => x.id === id);
  if (!rec) { toast('기보를 찾지 못했어요.', 'err'); renderKifuList(); return; }
  stopKvPlay();
  KV.rec = rec;
  KV.snaps = replayRecord(rec);
  KV.idx = 0;
  KV.numbers = $('bd-kv-numbers').checked;
  $('bd-kifu-list-view').hidden = true;
  $('bd-kifu-view').hidden = false;
  $('bd-kifu-info').innerHTML = kifuInfoHTML(rec);
  const slider = $('bd-kv-slider');
  slider.min = '0';
  slider.max = String(Math.max(0, KV.snaps.length - 1));
  slider.value = '0';
  renderKvMoves();
  updateKv();
}
function renderKvMoves() {
  const rec = KV.rec;
  const box = $('bd-kv-moves');
  if (!rec) { box.innerHTML = ''; return; }
  const n = rec.size;
  box.innerHTML = (rec.moves || []).map((m, i) => {
    const label = m.pass ? '패스' : E.indexToCoord(n, m.pos);
    return `<button type="button" class="bd-kv-mv ${m.color === E.BLACK ? 'black' : 'white'}" data-kv-jump="${i + 1}" title="${i + 1}수 ${colorName(m.color)} ${esc(label)}"><b>${i + 1}</b>${m.color === E.BLACK ? '●' : '○'} ${esc(label)}</button>`;
  }).join('');
}
function updateKv() {
  const rec = KV.rec;
  if (!rec) return;
  const N = KV.snaps.length - 1;
  KV.idx = Math.max(0, Math.min(N, KV.idx));
  const snap = KV.snaps[KV.idx];
  $('bd-kv-slider').value = String(KV.idx);
  $('bd-kv-counter').textContent = `${KV.idx} / ${N}수`;
  $('bd-kv-caps').textContent = `흑 사석 ${snap?.captures?.[E.BLACK] || 0} · 백 사석 ${snap?.captures?.[E.WHITE] || 0}`;
  const lastM = KV.idx > 0 ? rec.moves[KV.idx - 1] : null;
  $('bd-kv-lastmove').textContent = !lastM ? '시작 국면'
    : lastM.pass ? `${KV.idx}수 ${colorName(lastM.color)} 패스`
    : `${KV.idx}수 ${colorName(lastM.color)} ${E.indexToCoord(rec.size, lastM.pos)}${lastM.captured ? ` · ${lastM.captured}점 따냄` : ''}`;
  const box = $('bd-kv-moves');
  [...box.querySelectorAll('.bd-kv-mv')].forEach(b => {
    const on = Number(b.dataset.kvJump) === KV.idx;
    b.classList.toggle('is-current', on);
    if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  const cur = box.querySelector('.bd-kv-mv.is-current');
  if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  drawKifuBoard();
}
function kvGoto(i) { if (!KV.rec) return; KV.idx = i; updateKv(); }
function kvStep(d) { if (!KV.rec) return; KV.idx += d; updateKv(); }
function stopKvPlay() {
  if (KV.timer) { clearInterval(KV.timer); KV.timer = null; }
  const b = $('bd-kv-play');
  if (b) { b.textContent = '▶'; b.setAttribute('aria-pressed', 'false'); }
}
function toggleKvPlay() {
  if (!KV.rec) return;
  if (KV.timer) { stopKvPlay(); return; }
  const N = KV.snaps.length - 1;
  if (N <= 0) return;
  if (KV.idx >= N) KV.idx = 0;
  const b = $('bd-kv-play');
  b.textContent = '⏸';
  b.setAttribute('aria-pressed', 'true');
  updateKv();
  KV.timer = setInterval(() => {
    if (!KV.rec || KV.idx >= KV.snaps.length - 1) { stopKvPlay(); return; }
    KV.idx++;
    updateKv();
  }, 650);
}
function drawKifuBoard() {
  const canvasEl = $('bd-kifu-canvas');
  if (!canvasEl || !KV.rec) return;
  const rect = canvasEl.getBoundingClientRect();
  const cssW = Math.round(rect.width);
  if (cssW < 40) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const px = Math.round(cssW * dpr);
  if (canvasEl.width !== px || canvasEl.height !== px) { canvasEl.width = px; canvasEl.height = px; }
  const snap = KV.snaps[KV.idx];
  if (!snap) return;
  const n = snap.size;
  const showCoords = S.showCoords;
  const key = `${cssW}|${dpr}|${n}|${showCoords}`;
  if (!kifuBg.canvas || kifuBg.key !== key) {
    kifuBg.canvas = buildBoardBackground(cssW, dpr, n, showCoords);
    kifuBg.key = key;
  }
  const c = canvasEl.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvasEl.width, canvasEl.height);
  c.drawImage(kifuBg.canvas, 0, 0);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { margin, cell } = boardMetrics(cssW, n, showCoords);
  const pt = (i) => [margin + (i % n) * cell, margin + Math.floor(i / n) * cell];
  for (let i = 0; i < n * n; i++) {
    const v = snap.board[i];
    if (!v) continue;
    const [x, y] = pt(i);
    drawStone(c, x, y, cell * 0.47, v, 1);
  }
  if (KV.numbers) {
    const nums = new Map();
    for (let k = 0; k < KV.idx; k++) {
      const m = KV.rec.moves[k];
      if (!m || m.pass || m.pos < 0) continue;
      nums.set(m.pos, k + 1);
    }
    const fs = Math.max(9, cell * 0.42);
    c.font = `800 ${fs}px system-ui, -apple-system, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const [pos, num] of nums) {
      const v = snap.board[pos];
      if (!v) continue;
      const [x, y] = pt(pos);
      c.fillStyle = v === E.BLACK ? '#f8fafc' : '#0f172a';
      c.fillText(String(num), x, y + fs * 0.05);
    }
  }
  const lastM = KV.idx > 0 ? KV.rec.moves[KV.idx - 1] : null;
  if (lastM && !lastM.pass && lastM.pos >= 0 && snap.board[lastM.pos]) {
    const [x, y] = pt(lastM.pos);
    c.beginPath();
    c.arc(x, y, cell * 0.46, 0, Math.PI * 2);
    c.lineWidth = Math.max(2, cell * 0.085);
    c.strokeStyle = '#ef4444';
    c.stroke();
  }
}

/* ---------- SGF 내보내기 ---------- */
function buildSgf(rec) {
  const letters = 'abcdefghijklmnopqrs';
  const pt = (pos) => letters[pos % rec.size] + letters[Math.floor(pos / rec.size)];
  const escSgf = (s) => String(s ?? '').replace(/[\\\]]/g, c => '\\' + c);
  const ruleName = { korean: 'Korean', japanese: 'Japanese', chinese: 'Chinese', ing: 'Ing', student: 'Student' }[rec.ruleId] || 'Korean';
  const d = new Date(rec.savedAt);
  const date = Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  let s = `(;GM[1]FF[4]CA[UTF-8]AP[gemu:baduk]SZ[${rec.size}]KM[${rec.komi ?? E.getRule(rec.ruleId).komi}]RU[${ruleName}]`;
  if (rec.players) s += `PB[${escSgf(rec.players.black)}]PW[${escSgf(rec.players.white)}]`;
  if (date) s += `DT[${date}]`;
  if (rec.result) {
    let re = '0';
    if (rec.result.winnerColor === E.BLACK) re = 'B+' + (rec.result.reason === 'score' && rec.result.diff != null ? Math.abs(Number(rec.result.diff)).toFixed(1) : 'R');
    else if (rec.result.winnerColor === E.WHITE) re = 'W+' + (rec.result.reason === 'score' && rec.result.diff != null ? Math.abs(Number(rec.result.diff)).toFixed(1) : 'R');
    s += `RE[${re}]`;
  }
  if (rec.handicap?.length) s += 'AB' + rec.handicap.map(i => `[${pt(i)}]`).join('');
  for (const m of rec.moves || []) {
    s += `;${m.color === E.BLACK ? 'B' : 'W'}${m.pass ? '[]' : `[${pt(m.pos)}]`}`;
  }
  return s + ')';
}
function downloadSgf(rec) {
  if (!rec) return;
  try {
    const blob = new Blob([buildSgf(rec)], { type: 'application/x-go-sgf;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const d = new Date(rec.savedAt);
    const stamp = Number.isNaN(d.getTime()) ? 'game' : `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `gemu-baduk-${stamp}-${String(rec.id).slice(-6)}.sgf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('📜 SGF 파일을 내려받았어요.');
  } catch {
    toast('SGF를 내보내지 못했어요.', 'err');
  }
}

/* ---------- 보상 (108 SQL: gemu_baduk_claim_reward) ---------- */
async function claimBadukReward(mode, outcome, matchId) {
  const profile = getSession();
  const token = getBankToken();
  if (!profile?.nickname || !token) return { ok: false, loggedIn: false };
  try {
    const res = await sbRpc('gemu_baduk_claim_reward', {
      p_token: token, p_mode: mode, p_outcome: outcome, p_match_id: matchId
    });
    if (res?.ok) {
      const cur = getSession();
      if (cur) {
        cur.coins = Math.max(Number(cur.coins) || 0, Number(res.coins) || 0);
        cur.xp = Math.max(Number(cur.xp) || 0, Number(res.xp) || 0);
        saveSession(cur);
        window.dispatchEvent?.(new CustomEvent('gemu-xp-updated', { detail: res }));
      }
    }
    return { ...res, loggedIn: true };
  } catch (e) {
    const raw = String(e?.code || e?.message || e || '');
    if (/Could not find the function|PGRST202|schema cache|HTTP 404|does not exist/i.test(raw)) {
      return { ok: false, loggedIn: true, notReady: true };
    }
    return { ok: false, loggedIn: true, message: raw };
  }
}

/* ---------- AI Web Worker ---------- */
let aiWorker = null;
let aiWorkerFailed = false;
let aiReqId = 0;
const aiPending = new Map();

function getAIWorker() {
  if (aiWorker || aiWorkerFailed) return aiWorker;
  try {
    aiWorker = new Worker(new URL('../baduk-ai-worker.js?v=20261228baduk1', import.meta.url), { type: 'module' });
    aiWorker.onmessage = (ev) => {
      const d = ev.data || {};
      const cb = aiPending.get(d.id);
      if (!cb) return;
      aiPending.delete(d.id);
      cb(d.ok ? { pos: d.pos, pass: d.pass, stats: d.stats } : null);
    };
    aiWorker.onerror = () => {
      aiWorkerFailed = true;
      try { aiWorker?.terminate(); } catch { /* ignore */ }
      aiWorker = null;
      for (const [, cb] of aiPending) cb(null);
      aiPending.clear();
    };
  } catch {
    aiWorkerFailed = true;
    aiWorker = null;
  }
  return aiWorker;
}

function askAI(snapshot, level, seed, timeLimit) {
  return new Promise((resolve) => {
    const w = getAIWorker();
    if (!w) {
      setTimeout(() => {
        try { resolve(E.chooseAIMove(snapshot, level, { seed, timeLimitMs: timeLimit })); }
        catch { resolve(null); }
      }, 40);
      return;
    }
    const id = ++aiReqId;
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      aiPending.delete(id);
      clearTimeout(timer);
      resolve(res);
    };
    const timer = setTimeout(() => {
      // 워커 응답이 없으면 메인 스레드에서 짧게 계산해 폴백
      try { finish(E.chooseAIMove(snapshot, level, { seed, timeLimitMs: Math.min(timeLimit, 650) })); }
      catch { finish(null); }
    }, timeLimit + 2500);
    aiPending.set(id, finish);
    try {
      w.postMessage({ id, state: snapshot, level, seed, timeLimitMs: timeLimit });
    } catch {
      try { finish(E.chooseAIMove(snapshot, level, { seed, timeLimitMs: timeLimit })); }
      catch { finish(null); }
    }
  });
}

function cancelAI() {
  S.aiGen++;
  S.aiThinking = false;
}

function fallbackMove(state) {
  const n = state.size;
  for (let i = 0; i < n * n; i++) {
    if (state.board[i] !== E.EMPTY) continue;
    const r = E.applyMove(state, i);
    if (r.ok) return r;
  }
  return E.applyPass(state);
}

/* ---------- 캔버스 렌더러 ---------- */
const canvas = $('bd-canvas');
const ctx = canvas.getContext('2d');
const bgCache = { key: '', canvas: null };
let rafId = 0;

function roundRectPath(c, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

function boardMetrics(cssW, n, showCoords) {
  // 2026-12-29: 여백을 교차점 간격에 맞춰 최소화 — 가장자리 돌이 잘리지 않을 만큼만 남긴다.
  //  (예전 4.5% 고정은 19×19에서 판을 불필요하게 좁혔다.)
  let margin = (cssW / (2 * n)) * 1.04;
  if (showCoords) margin = Math.max(margin, cssW / (2 * n) + cssW * 0.022, cssW * 0.05);
  margin = Math.max(margin, 8);
  const cell = (cssW - margin * 2) / (n - 1);
  return { margin, cell };
}

function buildBoardBackground(cssW, dpr, n, showCoords) {
  const c = document.createElement('canvas');
  c.width = Math.round(cssW * dpr);
  c.height = Math.round(cssW * dpr);
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rad = Math.max(10, cssW * 0.032);
  g.save();
  roundRectPath(g, 0, 0, cssW, cssW, rad);
  g.clip();
  // 나무 바탕
  const grad = g.createLinearGradient(0, 0, cssW, cssW);
  grad.addColorStop(0, '#e2b56e');
  grad.addColorStop(0.45, '#d5a258');
  grad.addColorStop(1, '#bf8b42');
  g.fillStyle = grad;
  g.fillRect(0, 0, cssW, cssW);
  // 나뭇결
  let seed = 1234567 + n * 97;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const lines = Math.round(cssW * 0.16);
  for (let i = 0; i < lines; i++) {
    const y = rnd() * cssW;
    const amp = cssW * 0.012 * (rnd() * 0.8 + 0.2);
    const len = cssW * (0.35 + rnd() * 0.65);
    const x0 = rnd() * cssW * 0.4 - 30;
    g.beginPath();
    g.moveTo(x0, y);
    g.bezierCurveTo(x0 + len * 0.3, y + amp * (rnd() * 2 - 1), x0 + len * 0.6, y + amp * (rnd() * 2 - 1), x0 + len, y + amp * (rnd() * 2 - 1) * 0.4);
    g.strokeStyle = rnd() < 0.5
      ? `rgba(94,57,17,${(0.045 + rnd() * 0.08).toFixed(3)})`
      : `rgba(255,235,190,${(0.045 + rnd() * 0.08).toFixed(3)})`;
    g.lineWidth = 0.6 + rnd() * 1.4;
    g.stroke();
  }
  // 은은한 광택/비네트
  const vg = g.createRadialGradient(cssW / 2, cssW / 2, cssW * 0.25, cssW / 2, cssW / 2, cssW * 0.78);
  vg.addColorStop(0, 'rgba(255,255,255,0.10)');
  vg.addColorStop(0.7, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(60,35,8,0.20)');
  g.fillStyle = vg;
  g.fillRect(0, 0, cssW, cssW);
  g.restore();
  // 바깥 테두리
  g.lineWidth = Math.max(2, cssW * 0.013);
  g.strokeStyle = '#855520';
  roundRectPath(g, 1, 1, cssW - 2, cssW - 2, rad);
  g.stroke();
  // 격자
  const { margin, cell } = boardMetrics(cssW, n, showCoords);
  g.strokeStyle = 'rgba(56,32,6,.84)';
  g.lineWidth = Math.max(1, Math.min(2, cell * 0.045));
  for (let i = 0; i < n; i++) {
    const p = margin + i * cell;
    g.beginPath(); g.moveTo(margin, p); g.lineTo(cssW - margin, p); g.stroke();
    g.beginPath(); g.moveTo(p, margin); g.lineTo(p, cssW - margin); g.stroke();
  }
  g.lineWidth = Math.max(1.5, cell * 0.07);
  g.strokeStyle = 'rgba(56,32,6,.9)';
  g.strokeRect(margin, margin, cssW - margin * 2, cssW - margin * 2);
  // 화점(星)
  const sr = Math.max(2, cell * 0.1);
  g.fillStyle = 'rgba(48,28,6,.92)';
  for (const [r, cc] of E.starPoints(n)) {
    const x = margin + cc * cell, y = margin + r * cell;
    g.beginPath(); g.arc(x, y, sr, 0, Math.PI * 2); g.fill();
  }
  // 좌표
  if (showCoords) {
    const fs = Math.max(8, cell * 0.4);
    g.font = `700 ${fs}px system-ui, -apple-system, sans-serif`;
    g.fillStyle = 'rgba(66,40,10,.92)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const letters = 'ABCDEFGHJKLMNOPQRST';
    const off = margin * 0.46;
    for (let i = 0; i < n; i++) {
      const x = margin + i * cell;
      g.fillText(letters[i], x, cssW - off);
      g.fillText(letters[i], x, off);
      const y = margin + i * cell;
      g.fillText(String(n - i), off, y);
      g.fillText(String(n - i), cssW - off, y);
    }
  }
  return c;
}

function drawStone(c, x, y, r, color, alpha = 1) {
  c.save();
  c.globalAlpha = alpha;
  // 그림자
  c.beginPath();
  c.arc(x + r * 0.09, y + r * 0.15, r * 1.02, 0, Math.PI * 2);
  c.fillStyle = 'rgba(28,16,4,.34)';
  c.fill();
  const grad = c.createRadialGradient(x - r * 0.35, y - r * 0.38, r * 0.08, x, y, r);
  if (color === E.BLACK) {
    grad.addColorStop(0, '#6b7280');
    grad.addColorStop(0.36, '#2b313c');
    grad.addColorStop(1, '#070a10');
  } else {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.6, '#f3f5f8');
    grad.addColorStop(1, '#c2cbd8');
  }
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = grad;
  c.fill();
  c.lineWidth = Math.max(1, r * 0.07);
  c.strokeStyle = color === E.BLACK ? 'rgba(0,0,0,.65)' : 'rgba(118,130,148,.68)';
  c.stroke();
  c.beginPath();
  c.ellipse(x - r * 0.3, y - r * 0.35, r * 0.32, r * 0.2, -0.6, 0, Math.PI * 2);
  c.fillStyle = color === E.BLACK ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.88)';
  c.fill();
  c.restore();
}

function canPlaceNow() {
  const g = S.game;
  if (!g || g.status !== 'playing') return false;
  if (S.mode === 'ai') return !S.aiThinking && g.turn === S.playerColor;
  if (S.mode === 'local') return true;
  if (S.mode === 'online') return !S.online.busy && !!S.online.room && S.online.room.status === 'playing' && g.turn === S.playerColor;
  return false;
}

function drawBoard() {
  if (!ctx) return;
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.round(rect.width);
  if (cssW < 40) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const px = Math.round(cssW * dpr);
  if (canvas.width !== px || canvas.height !== px) {
    canvas.width = px;
    canvas.height = px;
  }
  const n = S.game ? S.game.size : S.size;
  const showCoords = S.showCoords;
  const z = S.zoom || 1;
  // 확대 중에도 배경이 또렷하도록 배경 해상도만 배율만큼 올린다(상한 6배, 0.25 단위로 양자화).
  const bgScale = Math.max(0.5, Math.min(6, Math.ceil(dpr * z * 4) / 4));
  const key = `${cssW}|${bgScale}|${n}|${showCoords}`;
  if (!bgCache.canvas || bgCache.key !== key) {
    bgCache.canvas = buildBoardBackground(cssW, bgScale, n, showCoords);
    bgCache.key = key;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // 보기 변환: 화면(CSS px) = 판 좌표 × zoom + pan
  ctx.save();
  ctx.translate(S.panX, S.panY);
  ctx.scale(z, z);
  ctx.drawImage(bgCache.canvas, 0, 0, cssW, cssW);
  const { margin, cell } = boardMetrics(cssW, n, showCoords);
  const pt = (idx) => [margin + (idx % n) * cell, margin + Math.floor(idx / n) * cell];
  const g = S.game;

  canvas.classList.toggle('is-disabled', !g || g.status === 'finished' || (S.mode === 'online' && !S.online.room));
  canvas.classList.toggle('is-scoring', !!g && g.status === 'scoring');
  canvas.classList.toggle('is-zoomed', z > 1.0001);

  if (!g) { ctx.restore(); return; }

  // 1) 영역 오버레이 (형세판단 / 종국 계가)
  let owner = null;
  if (g.status === 'scoring') {
    owner = E.computeScore(g, g.dead).owner;
  } else if (S.estimateOn && g.status === 'playing') {
    owner = E.estimatePosition(g).owner;
  }
  if (owner) {
    for (let i = 0; i < n * n; i++) {
      const own = owner[i];
      if (!own) continue;
      const isDead = g.status === 'scoring' && (g.dead || []).includes(i);
      if (g.board[i] !== E.EMPTY && !isDead) continue; // 형세판단은 빈 점만 표시
      const [x, y] = pt(i);
      const s = cell * (g.status === 'scoring' ? 0.58 : 0.46);
      ctx.save();
      roundRectPath(ctx, x - s / 2, y - s / 2, s, s, Math.min(3, s * 0.2));
      if (own === E.BLACK) {
        ctx.fillStyle = g.status === 'scoring' ? 'rgba(15,23,42,.72)' : 'rgba(15,23,42,.55)';
        ctx.fill();
      } else {
        ctx.fillStyle = g.status === 'scoring' ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.8)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,23,42,.5)';
        ctx.lineWidth = Math.max(1, cell * 0.055);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 2) 돌
  const deadSet = g.status === 'scoring' ? new Set(g.dead || []) : null;
  for (let i = 0; i < n * n; i++) {
    const v = g.board[i];
    if (!v) continue;
    const [x, y] = pt(i);
    const dim = deadSet && deadSet.has(i);
    drawStone(ctx, x, y, cell * 0.47, v, dim ? 0.48 : 1);
  }

  // 3) 최근 수 표시
  if (g.status === 'playing' && g.lastMove >= 0 && g.board[g.lastMove]) {
    const [x, y] = pt(g.lastMove);
    const isBlack = g.board[g.lastMove] === E.BLACK;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2.2, cell * 0.115), 0, Math.PI * 2);
    ctx.fillStyle = isBlack ? '#f8fafc' : '#0f172a';
    ctx.fill();
  }

  // 4) 죽은 돌 X 표시
  if (deadSet) {
    for (const i of deadSet) {
      if (g.board[i] === E.EMPTY) continue;
      const [x, y] = pt(i);
      const rr = cell * 0.31;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(220,38,38,.95)';
      ctx.lineWidth = Math.max(2, cell * 0.09);
      ctx.beginPath();
      ctx.moveTo(x - rr, y - rr); ctx.lineTo(x + rr, y + rr);
      ctx.moveTo(x + rr, y - rr); ctx.lineTo(x - rr, y + rr);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5) 호버 미리보기 (마우스 호버가 있을 때만 · 착수 확인 미리보기 중에는 숨김)
  if (canPlaceNow() && S.previewPos < 0 && S.hoverPos >= 0 && g.board[S.hoverPos] === E.EMPTY) {
    const sim = E.simulateMove(g, S.hoverPos);
    if (sim.ok) {
      const [x, y] = pt(S.hoverPos);
      const hc = S.mode === 'local' ? g.turn : S.playerColor;
      drawStone(ctx, x, y, cell * 0.47, hc, 0.45);
    }
  }

  // 6) 착수 확인(가상 착수) 미리보기 — 반통명 돌 + 십자선 + 고리
  if (S.previewPos >= 0 && g.status === 'playing' && g.board[S.previewPos] === E.EMPTY) {
    const sim = E.simulateMove(g, S.previewPos);
    if (sim.ok) {
      const [x, y] = pt(S.previewPos);
      const pc = S.mode === 'local' ? g.turn : S.playerColor;
      ctx.save();
      // 십자선 (판 끝까지) — 어느 교차점인지 한눈에 표시
      ctx.strokeStyle = 'rgba(37,99,235,.8)';
      ctx.lineWidth = Math.max(1, cell * 0.05);
      ctx.setLineDash([Math.max(3, cell * 0.22), Math.max(2, cell * 0.16)]);
      ctx.beginPath();
      ctx.moveTo(x, margin); ctx.lineTo(x, cssW - margin);
      ctx.moveTo(margin, y); ctx.lineTo(cssW - margin, y);
      ctx.stroke();
      ctx.setLineDash([]);
      // 강조 고리
      ctx.beginPath();
      ctx.arc(x, y, cell * 0.64, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(2, cell * 0.08);
      ctx.strokeStyle = '#2563eb';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, cell * 0.64, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1, cell * 0.035);
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.stroke();
      ctx.restore();
      // 반통명 미리보기 돌
      drawStone(ctx, x, y, cell * 0.47, pc, 0.62);
    }
  }

  ctx.restore();
}

function requestDraw() {
  if (rafId) return;
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    try { drawBoard(); } catch (err) { console.error('[baduk] draw error', err); }
  });
}

// 화면 좌표(클라이언트 px) → 판 기본 좌표(확대·팬 반영)
function clientToBase(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const cssW = rect.width;
  if (!cssW || !rect.height) return null;
  const x = (clientX - rect.left) * (cssW / rect.width);
  const y = (clientY - rect.top) * (cssW / rect.height);
  return { x: (x - S.panX) / S.zoom, y: (y - S.panY) / S.zoom, cssW };
}

function nearestIntersection(bx, by, cssW, n) {
  const { margin, cell } = boardMetrics(cssW, n, S.showCoords);
  const c = Math.round((bx - margin) / cell);
  const r = Math.round((by - margin) / cell);
  if (r < 0 || r >= n || c < 0 || c >= n) return { idx: -1 };
  const dx = bx - (margin + c * cell);
  const dy = by - (margin + r * cell);
  return { idx: r * n + c, r, c, dist: Math.hypot(dx, dy), cell, margin };
}

function canvasPointToIndex(ev) {
  const p = clientToBase(ev.clientX, ev.clientY);
  if (!p) return -1;
  const n = S.game ? S.game.size : S.size;
  const near = nearestIntersection(p.x, p.y, p.cssW, n);
  if (near.idx < 0) return -1;
  if (near.dist > near.cell * 0.74) return -1;
  return near.idx;
}

// 착수용 스냅: 가장 가까운 교차점이 돌이 있는 자리면 반경 안의 가장 가까운 빈 교차점으로 보정
function resolveTapIndex(clientX, clientY) {
  const p = clientToBase(clientX, clientY);
  if (!p) return -1;
  const g = S.game;
  const n = g ? g.size : S.size;
  const near = nearestIntersection(p.x, p.y, p.cssW, n);
  if (near.idx < 0) return -1;
  const radius = near.cell * 0.74;
  if (near.dist > radius) return -1;
  if (g && g.status === 'playing' && g.board[near.idx] !== E.EMPTY) {
    let best = -1, bestD = Infinity;
    const { margin, cell } = near;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const rr = near.r + dr, cc = near.c + dc;
        if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
        const ii = rr * n + cc;
        if (g.board[ii] !== E.EMPTY) continue;
        const d = Math.hypot(p.x - (margin + cc * cell), p.y - (margin + rr * cell));
        if (d <= radius * 0.96 && d < bestD) { bestD = d; best = ii; }
      }
    }
    if (best >= 0) return best;
  }
  return near.idx;
}

/* ---------- 스코어/HUD ---------- */
function pushInitialWin(g) {
  const w = E.winProbability(g);
  S.winHistory = [{ move: 0, pBlack: w.pBlack }];
}

function hudName(color) {
  if (S.mode === 'ai') {
    return color === S.playerColor ? `나 (${colorName(color)})` : `AI ${S.level}단계 (${colorName(color)})`;
  }
  if (S.mode === 'local') return color === E.BLACK ? '플레이어 1' : '플레이어 2';
  if (S.mode === 'online' && S.online.room) {
    const nick = nickOf(S.online.room, color === E.BLACK ? 'black' : 'white');
    const isMe = S.online.room.you?.color === (color === E.BLACK ? 'black' : 'white');
    return `${nick}${isMe ? ' (나)' : ''}`;
  }
  return colorName(color);
}

function drawWinGraph() {
  const svg = $('hud-graph');
  if (!svg) return;
  const rect = svg.getBoundingClientRect();
  const W = Math.max(180, Math.round(rect.width || 300));
  const H = Math.max(28, Math.round(rect.height || 60));
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const hist = S.winHistory.length ? S.winHistory : [{ move: 0, pBlack: 0.5 }];
  const n = hist.length;
  const padX = 7, padTop = 6, padBot = 6;
  const xOf = (i) => (n <= 1 ? W / 2 : padX + (i / (n - 1)) * (W - padX * 2));
  const yOf = (p) => padTop + (1 - Math.max(0.01, Math.min(0.99, p))) * (H - padTop - padBot);
  let d = '';
  hist.forEach((h, i) => {
    d += (i === 0 ? 'M' : 'L') + xOf(i).toFixed(1) + ' ' + yOf(h.pBlack).toFixed(1) + ' ';
  });
  const area = n > 1
    ? d + `L ${xOf(n - 1).toFixed(1)} ${H - padBot} L ${xOf(0).toFixed(1)} ${H - padBot} Z`
    : '';
  const lx = xOf(n - 1).toFixed(1);
  const ly = yOf(hist[n - 1].pBlack).toFixed(1);
  svg.innerHTML =
    `<line class="bd-graph-base" x1="0" y1="${(H / 2).toFixed(1)}" x2="${W}" y2="${(H / 2).toFixed(1)}"/>` +
    (area ? `<path class="bd-graph-area" d="${area}"/>` : '') +
    `<path class="bd-graph-line" d="${d}"/>` +
    `<circle class="bd-graph-dot" cx="${lx}" cy="${ly}" r="3.4"/>`;
}

function updateHud() {
  const hud = $('bd-hud');
  const toggle = $('hud-toggle');
  const show = S.hud && !!S.game;
  if (!show) {
    hud.hidden = true;
    toggle.setAttribute('aria-pressed', 'false');
    toggle.textContent = '📺 HUD 켜기';
    return;
  }
  hud.hidden = false;
  toggle.setAttribute('aria-pressed', 'true');
  toggle.textContent = '📺 HUD 끄기';
  const g = S.game;
  const rule = E.getRule(g.ruleId);
  const win = E.winProbability(g);
  const pB = win.pBlack;
  $('hud-black-pct').textContent = `흑 ${(pB * 100).toFixed(1)}%`;
  $('hud-white-pct').textContent = `백 ${((1 - pB) * 100).toFixed(1)}%`;
  $('hud-bar-black').style.width = `${(pB * 100).toFixed(2)}%`;
  $('hud-black-name').textContent = hudName(E.BLACK);
  $('hud-white-name').textContent = hudName(E.WHITE);
  $('hud-rule-chip').textContent = `${rule.name} 룰 · 덤 ${E.komiText(rule.id)}${rule.tie === 'white' ? ' · 동점 백 승' : rule.tie === 'black' ? ' · 동점 흑 승' : ''}`;
  $('hud-rule-foot').textContent = `${g.size}×${g.size}${g.handicap?.length ? ` · 접바둑 ${g.handicap.length}점` : ''}`;
  $('hud-lead').textContent = `예상 ${E.formatLead(win, rule.id)}`;
  const q = $('hud-quality');
  if (S.lastQuality) {
    q.hidden = false;
    q.className = `bd-quality-badge ${S.lastQuality.cls}`;
    const sign = S.lastQuality.swing >= 0 ? '+' : '';
    q.textContent = `${colorName(S.lastQuality.color)} 수 · ${S.lastQuality.label} ${sign}${(S.lastQuality.swing * 100).toFixed(1)}%p`;
  } else {
    q.hidden = true;
  }
  drawWinGraph();
}

function updateScoreSummary() {
  const el = $('bd-score-summary');
  const g = S.game;
  if (!g || g.status !== 'playing' || !S.estimateOn) {
    el.hidden = true;
    return;
  }
  const est = E.estimatePosition(g);
  const rule = E.getRule(g.ruleId);
  const unit = est.unit;
  const diff = est.diff;
  const lead = Math.abs(diff) < 0.05 ? '균형 0.0' + unit : `${diff > 0 ? '흑' : '백'} +${Math.abs(diff).toFixed(1)}${unit}`;
  el.hidden = false;
  el.innerHTML = `📊 <b>형세판단 (${esc(rule.name)} 룰 · ${rule.scoring === 'area' ? '면적' : '집'} 계산 · 덤 ${esc(E.komiText(rule.id))})</b><br>` +
    `예상 흑 <b class="black">${est.blackTotal.toFixed(1)}${unit}</b> / 예상 백 <b class="white">${est.whiteTotal.toFixed(1)}${unit}</b> · 차이 <b>${lead}</b> ` +
    `<span style="font-weight:600;color:#64748b">(영향력 기반 추정치)</span>`;
}

function renderScoringPanel() {
  const card = $('bd-scoring-card');
  const g = S.game;
  const isScoring = !!(g && g.status === 'scoring');
  card.hidden = !isScoring;
  if (!isScoring) return;
  const score = E.computeScore(g, g.dead);
  const rule = E.getRule(score.ruleId);
  const unit = score.unit;
  $('bd-scoring-rule').textContent = `— ${rule.name} 룰`;
  const tieNote = score.tieApplied
    ? (score.ruleId === 'student' ? ' · 동점(무승부) → 학생 룰: 백 승' : ' · 동점 → 응씨 룰: 흑 승')
    : '';
  let html = '';
  if (score.scoring === 'area') {
    html += `<div class="bd-bd-row black"><span>흑 ● 돌 ${score.liveBlack} + 집 ${score.blackTerritory}</span><span>${score.blackTotal}${unit}</span></div>`;
    html += `<div class="bd-bd-row white"><span>백 ○ 돌 ${score.liveWhite} + 집 ${score.whiteTerritory} + 덤 ${score.komi}</span><span>${score.whiteTotal}${unit}</span></div>`;
  } else {
    html += `<div class="bd-bd-row black"><span>흑 ● 집 ${score.blackTerritory} + 따낸 돌 ${score.capturedByBlack} + 죽은 백돌 ${score.deadWhite}</span><span>${score.blackTotal}${unit}</span></div>`;
    html += `<div class="bd-bd-row white"><span>백 ○ 집 ${score.whiteTerritory} + 따낸 돌 ${score.capturedByWhite} + 죽은 흑돌 ${score.deadBlack} + 덤 ${score.komi}</span><span>${score.whiteTotal}${unit}</span></div>`;
  }
  const diff = score.diff;
  const winnerTxt = score.winner === 'black' ? '흑 승' : score.winner === 'white' ? '백 승' : '무승부';
  const leadTxt = Math.abs(diff) < 0.001 ? '동점' : `${diff > 0 ? '흑' : '백'} +${Math.abs(diff).toFixed(1)}${unit}`;
  html += `<div class="bd-bd-row"><span>차이 ${leadTxt} → <b>${winnerTxt}</b>${tieNote}</span><span>${g.dead.length}사석 지정</span></div>`;
  if (score.neutral > 0) html += `<div class="bd-bd-note">중립(집 아님) ${score.neutral}점</div>`;
  html += `<div class="bd-bd-note">${esc(rule.desc)}</div>`;
  if (S.mode === 'online' && S.online.room) {
    const conf = S.online.room.state?.score_confirm || {};
    const mine = S.playerColor === E.BLACK ? '1' : '2';
    const other = S.playerColor === E.BLACK ? '2' : '1';
    const yes = (k) => Boolean(conf[k] ?? conf[Number(k)]);
    html += `<div class="bd-bd-note">내 계가 확인: ${yes(mine) ? '✅ 완료' : '⏳ 대기'} · 상대 확인: ${yes(other) ? '✅ 완료' : '⏳ 대기'}</div>`;
  }
  $('bd-breakdown').innerHTML = html;
  $('bd-score-confirm').textContent = S.mode === 'online' ? '✅ 계가 확인 보내기 (양쪽 확인 시 확정)' : '계가 확정';
  $('bd-auto-dead').hidden = false;
}

/* ---------- 상태 텍스트 ---------- */
function updateRewardNote() {
  const el = $('bd-reward-note');
  if (!el) return;
  const logged = isLoggedIn();
  const base = 'AI 1~3단계 6코인·6XP / 4~7단계 10·10 / 8~10단계 15·15 · 로컬 2·2 · 온라인 10·10';
  el.textContent = logged
    ? `🪙 승리 보상: ${base}`
    : `로그인하면 승리 시 코인·XP를 받을 수 있어요. (${base})`;
}

function updateStatus() {
  const g = S.game;
  const st = $('bd-status');
  const sub = $('bd-status-sub');
  const turnLine = $('bd-turn-line');
  const moveCount = $('bd-move-count');
  const captureLine = $('bd-capture-line');
  if (S.mode === 'online' && !S.online.room) {
    st.className = 'cg-status';
    st.textContent = isLoggedIn() ? '온라인 대전 로비' : '온라인 대전은 로그인이 필요해요';
    sub.textContent = isLoggedIn()
      ? '방을 만들거나, 방 코드로 참가하거나, 빠른 매칭을 눌러 주세요.'
      : '홈 화면에서 로그인한 뒤 다시 들어와 주세요.';
    turnLine.className = 'bd-turn-line';
    turnLine.textContent = '🌐 온라인 대전 대기 중';
    moveCount.textContent = '0수';
    captureLine.textContent = '흑 사석 0 · 백 사석 0';
    return;
  }
  if (S.mode === 'online' && S.online.room && S.online.room.status === 'waiting') {
    st.className = 'cg-status';
    st.textContent = '상대를 기다리는 중이에요…';
    sub.textContent = `방 코드 ${S.online.room.code} · ${E.ruleBadge(S.online.room.rule)} · ${S.online.room.board_size}×${S.online.room.board_size}`;
    turnLine.className = 'bd-turn-line';
    turnLine.textContent = `🔑 방 코드 ${S.online.room.code}를 알려 주세요`;
    moveCount.textContent = '0수';
    captureLine.textContent = '흑 사석 0 · 백 사석 0';
    return;
  }
  if (!g) {
    st.className = 'cg-status';
    st.textContent = '새 대국을 준비하고 있어요.';
    sub.textContent = '';
    return;
  }
  const turnName = g.turn === E.BLACK ? '흑 ●' : '백 ○';
  if (g.status === 'playing') {
    let main = '';
    let subline = '';
    let thinking = false;
    if (S.mode === 'ai') {
      thinking = S.aiThinking || g.turn !== S.playerColor;
      if (S.aiThinking) main = '🤔 AI가 수를 읽는 중…';
      else if (g.turn === S.playerColor) main = `${turnName} 차례 — 내가 둘 차례예요 (${S.level}단계)`;
      else main = `${turnName} 차례 — AI 차례`;
      subline = `${E.ruleBadge(g.ruleId)} · ${g.size}×${g.size}${g.handicap?.length ? ` · 접바둑 ${g.handicap.length}점` : ''}`;
    } else if (S.mode === 'local') {
      main = `${turnName} 차례입니다.`;
      subline = `${E.ruleBadge(g.ruleId)} · ${g.size}×${g.size} · 같은 기기에서 2인 대전`;
    } else {
      const myTurn = g.turn === S.playerColor;
      thinking = !myTurn;
      main = myTurn
        ? `내 차례 (${g.turn === E.BLACK ? '흑' : '백'}) — 바둑판을 눌러 착수`
        : `상대 차례 (${g.turn === E.BLACK ? '흑' : '백'})`;
      subline = S.online.room ? `${E.ruleBadge(S.online.room.rule)} · 방 코드 ${S.online.room.code}` : '';
    }
    if (g.passes === 1) subline += ' · 연속 패스 1/2';
    st.className = 'cg-status';
    st.textContent = main;
    sub.textContent = subline;
    turnLine.className = 'bd-turn-line' + (thinking ? ' is-thinking' : '');
    if (S.mode === 'ai') {
      turnLine.textContent = S.aiThinking ? '🤔 AI 생각 중…' : (g.turn === S.playerColor ? `${turnName} 내 차례` : `${turnName} AI 차례`);
    } else {
      turnLine.textContent = `${turnName} 차례`;
    }
  } else if (g.status === 'scoring') {
    st.className = 'cg-status';
    st.textContent = S.mode === 'online' ? '🧮 종국 계가 — 양쪽 확인을 기다리고 있어요' : '🧮 종국 계가 — 죽은 돌을 눌러 표시하세요';
    sub.textContent = `${E.ruleBadge(g.ruleId)} · 죽은 돌을 누르면 그 묶음 전체가 X 표시됩니다.`;
    turnLine.className = 'bd-turn-line';
    turnLine.textContent = '🧮 종국 계가 중';
  } else if (g.status === 'finished') {
    const r = g.result || {};
    const winTxt = r.winner === 'black' ? '흑 승' : r.winner === 'white' ? '백 승' : '대국 종료';
    st.className = 'cg-status';
    st.textContent = `🏁 대국 종료 — ${winTxt}${r.reason === 'resign' ? ' (기권)' : ''}`;
    sub.textContent = `${E.ruleBadge(g.ruleId)} · 새 대국을 누르면 다시 시작합니다.`;
    turnLine.className = 'bd-turn-line';
    turnLine.textContent = '🏁 대국 종료';
  }
  moveCount.textContent = `${g.moveCount}수`;
  const cb = g.captures?.[1] || 0, cw = g.captures?.[2] || 0;
  captureLine.textContent = `흑 사석 ${cb} · 백 사석 ${cw}${g.dead?.length ? ` · 죽은 돌 ${g.dead.length}` : ''}`;
}

/* ---------- 설정 UI ---------- */
let ruleButtons = [], sizeButtons = [], levelButtons = [], colorButtons = [];

function buildSettingControls() {
  $('bd-rule-buttons').innerHTML = E.RULE_IDS.map(id =>
    `<button type="button" data-rule="${id}" aria-pressed="false">${esc(E.getRule(id).name)}</button>`).join('');
  ruleButtons = [...$('bd-rule-buttons').querySelectorAll('button[data-rule]')];

  const lvHtml = [];
  for (let lv = 1; lv <= 10; lv++) {
    const info = E.aiLevelInfo(lv);
    const hc = E.isHandicapLevel(lv);
    lvHtml.push(`<button type="button" data-level="${lv}" class="${hc ? 'is-handicap' : ''}" aria-pressed="false">${lv}단계<small>${hc ? '접바둑' : '호선'}</small></button>`);
  }
  $('bd-level-buttons').innerHTML = lvHtml.join('');
  levelButtons = [...$('bd-level-buttons').querySelectorAll('button[data-level]')];

  sizeButtons = [...$('bd-size-buttons').querySelectorAll('button[data-size]')];
  colorButtons = [...$('bd-color-buttons').querySelectorAll('button[data-color]')];
}

function updateSettingsUI() {
  $('bd-head-rule-badge').textContent = E.ruleBadge(S.ruleId);
  ruleButtons.forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.rule === S.ruleId));
    b.disabled = S.mode === 'online';
  });
  $('bd-rule-desc').textContent = E.getRule(S.ruleId).desc;
  sizeButtons.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.size) === S.size)));
  levelButtons.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.level) === S.level)));
  const info = E.aiLevelInfo(S.level);
  $('bd-level-label').textContent = info.name;
  const isHc = E.isHandicapLevel(S.level);
  const note = $('bd-level-note');
  if (isHc) {
    const cnt = E.handicapCount(S.level, S.size);
    note.textContent = `1~3단계는 흑 고정 · 접바둑(미리 돌 배치) 적용 — ${S.size}×${S.size} 화점에 흑돌 ${cnt}개를 미리 깔고 AI(백)가 먼저 둡니다.`;
    note.classList.remove('is-even');
  } else {
    note.textContent = `${info.name}: 호선(미리 돌 없음) · ${info.tag} · 흑/백/랜덤 선택 가능`;
    note.classList.add('is-even');
  }
  colorButtons.forEach(b => {
    b.disabled = isHc;
    b.setAttribute('aria-pressed', String(isHc ? b.dataset.color === 'black' : b.dataset.color === S.colorPref));
  });
  $('bd-ai-settings').hidden = S.mode !== 'ai';
  $('bd-settings-card').hidden = S.mode === 'online' || !!(S.game && S.game.status === 'scoring');
  $('bd-tools-card').hidden = S.mode === 'online' && !S.online.room;
  $('bd-save-card').hidden = S.mode === 'online';
  $('bd-online-card').hidden = S.mode !== 'online';
}

function updateTools() {
  const g = S.game;
  const onlineLobby = S.mode === 'online' && !S.online.room;
  const playing = !!g && g.status === 'playing';
  const myTurn = playing && (
    S.mode === 'local' ||
    (S.mode === 'online'
      ? (!!S.online.room && S.online.room.status === 'playing' && g.turn === S.playerColor && !S.online.busy)
      : (g.turn === S.playerColor && !S.aiThinking))
  );
  const estBtn = $('bd-estimate-btn');
  estBtn.disabled = !g || g.status === 'finished' || onlineLobby;
  estBtn.setAttribute('aria-pressed', String(S.estimateOn));
  $('bd-score-btn').disabled = !playing || S.aiThinking || (S.mode === 'online' && (S.online.busy || !S.online.room || S.online.room.status !== 'playing'));
  $('bd-pass-btn').disabled = !myTurn;
  $('bd-undo-btn').disabled = S.mode === 'online' || !g || S.aiThinking || g.status !== 'playing' || S.undoStack.length === 0;
  $('bd-resign-btn').disabled = !g || g.status === 'finished' || onlineLobby || (S.mode === 'online' && S.online.busy);
}

function updateAll() {
  updateSettingsUI();
  updateStatus();
  updateHud();
  updateScoreSummary();
  updateTools();
  syncConfirmBar();
  renderScoringPanel();
  updateRewardNote();
  refreshSaveUi();
  requestDraw();
}

/* ---------- 게임 진행 (AI·로컬) ---------- */
function startNewGame() {
  if (S.mode === 'online') {
    if (S.online.room) leaveOnlineRoom(false);
    return;
  }
  cancelAI();
  closeResult();
  S.resultOpen = false;
  S.undoStack = [];
  S.lastQuality = null;
  S.estimateOn = false;
  S.hoverPos = -1;
  S.previewPos = -1;
  S.rewardKey = null;
  S.matchId = null;
  S.kifuGid = newGid();
  resetZoom();

  if (S.mode === 'ai') {
    const level = S.level;
    const hc = E.handicapIndices(level, S.size);
    let pColor;
    if (E.isHandicapLevel(level)) pColor = E.BLACK;
    else if (S.colorPref === 'white') pColor = E.WHITE;
    else if (S.colorPref === 'random') pColor = Math.random() < 0.5 ? E.BLACK : E.WHITE;
    else pColor = E.BLACK;
    S.playerColor = pColor;
    const g = E.initState({ size: S.size, rule: S.ruleId, handicap: hc });
    S.game = g;
    pushInitialWin(g);
    updateAll();
    if (g.turn !== pColor) scheduleAIMove();
  } else {
    S.playerColor = null;
    const g = E.initState({ size: S.size, rule: S.ruleId });
    S.game = g;
    pushInitialWin(g);
    updateAll();
  }
}

function afterMove(r, meta = {}) {
  const prevStatus = S.game?.status;
  S.game = r.state;
  const g = S.game;
  const win = E.winProbability(g);
  const prevP = S.winHistory.length ? S.winHistory[S.winHistory.length - 1].pBlack : win.pBlack;
  const lastMove = g.moves[g.moves.length - 1];
  if (lastMove) {
    S.lastQuality = { color: lastMove.color, ...E.evaluateMoveQuality(prevP, win.pBlack, lastMove.color) };
  }
  S.winHistory.push({ move: g.moveCount, pBlack: win.pBlack });
  S.hoverPos = -1;
  S.previewPos = -1;
  if (g.status === 'scoring') {
    if (prevStatus === 'playing') toast('두 번 연속 패스 — 종국 계가로 들어갑니다.');
    handleEnterScoringLocal();
  } else if (g.status === 'finished') {
    handleFinished();
  }
  syncSaveAfterChange();
  updateAll();
  if (S.mode === 'ai' && S.game.status === 'playing' && S.game.turn !== S.playerColor) {
    scheduleAIMove();
  }
}

async function scheduleAIMove() {
  if (S.aiThinking) return;
  const g = S.game;
  if (!g || g.status !== 'playing' || S.mode !== 'ai') return;
  const aiColor = 3 - S.playerColor;
  if (g.turn !== aiColor) return;
  S.aiThinking = true;
  updateAll();
  const gen = ++S.aiGen;
  const snapshot = E.cloneState(g);
  const level = S.level;
  const timeLimit = E.aiLevelInfo(level).timeMs;
  const seed = (Date.now() ^ Math.imul(g.moveCount + 1, 2654435761)) >>> 0;
  await new Promise(res => setTimeout(res, 120));
  if (gen !== S.aiGen) return;
  let res = await askAI(snapshot, level, seed, timeLimit);
  if (gen !== S.aiGen) return;
  if (!res || (!res.pass && !Number.isInteger(res.pos))) {
    try { res = E.chooseAIMove(snapshot, level, { seed, timeLimitMs: Math.min(timeLimit, 700) }); }
    catch { res = null; }
  }
  if (gen !== S.aiGen) return;
  S.aiThinking = false;
  if (!S.game || S.game.moveCount !== snapshot.moveCount) { updateAll(); return; }
  let r;
  if (res && res.pass) r = E.applyPass(S.game);
  else if (res && Number.isInteger(res.pos)) r = E.applyMove(S.game, res.pos);
  else r = fallbackMove(S.game);
  if (!r.ok) r = fallbackMove(S.game);
  if (!r.ok && S.game.status === 'playing') r = E.applyPass(S.game);
  if (!r.ok) { updateAll(); return; }
  afterMove(r, { isAI: true });
}

function humanPlace(pos) {
  const g = S.game;
  if (!g || g.status !== 'playing' || S.aiThinking) return;
  if (S.mode === 'ai' && g.turn !== S.playerColor) return;
  if (g.board[pos] !== E.EMPTY) return;
  const sim = E.simulateMove(g, pos);
  if (!sim.ok) { toastForReason(sim.reason); return; }
  S.undoStack.push({ state: E.cloneState(g), winLen: S.winHistory.length });
  const r = E.applyMove(g, pos);
  if (!r.ok) { S.undoStack.pop(); return; }
  afterMove(r, { isAI: false });
}

function humanPass() {
  const g = S.game;
  if (!g || g.status !== 'playing' || S.aiThinking) return;
  if (S.mode === 'ai' && g.turn !== S.playerColor) return;
  S.undoStack.push({ state: E.cloneState(g), winLen: S.winHistory.length });
  const r = E.applyPass(g);
  if (!r.ok) { S.undoStack.pop(); return; }
  afterMove(r, { isAI: false });
}

function undoMove() {
  if (S.mode === 'online') return;
  if (S.aiThinking || !S.game) return;
  if (S.game.status !== 'playing' && S.game.status !== 'scoring') return;
  if (!S.undoStack.length) { toast('무를 수 있는 수가 없어요.'); return; }
  const snap = S.undoStack.pop();
  S.game = snap.state;
  S.winHistory = S.winHistory.slice(0, snap.winLen);
  S.lastQuality = null;
  S.hoverPos = -1;
  S.previewPos = -1;
  if (S.game.status === 'scoring') S.game = E.exitScoring(S.game);
  syncSaveAfterChange();
  updateAll();
}

function humanResign() {
  if (S.mode === 'online') {
    const room = S.online.room;
    if (!room || room.status === 'finished' || room.status === 'waiting') return;
    if (!confirm('기권하시겠습니까? 상대의 승리로 처리됩니다.')) return;
    onlineAction('resign');
    return;
  }
  const g = S.game;
  if (!g || g.status === 'finished') return;
  const who = S.mode === 'ai' ? S.playerColor : g.turn;
  const label = S.mode === 'ai' ? '기권' : `${colorName(who)} 플레이어 기권`;
  if (!confirm(`${label}하시겠습니까?`)) return;
  cancelAI();
  S.game = E.resign(g, who);
  if (S.game.status === 'finished') handleFinished();
  updateAll();
}

function toggleEstimate() {
  if (!S.game || S.game.status === 'finished') return;
  S.estimateOn = !S.estimateOn;
  updateAll();
}

function handleEnterScoringLocal() {
  S.estimateOn = false;
  renderScoringPanel();
}

function enterScoringLocal() {
  const g = S.game;
  if (!g || g.status !== 'playing' || S.aiThinking) return;
  if (S.mode === 'ai' && g.turn !== S.playerColor) { toast('AI 차례예요.'); return; }
  S.game = E.enterScoring(g);
  S.hoverPos = -1;
  handleEnterScoringLocal();
  syncSaveAfterChange();
  updateAll();
}

function cancelScoringLocal() {
  const g = S.game;
  if (!g || g.status !== 'scoring') return;
  if (S.mode === 'online') { onlineAction('rescore'); return; }
  S.game = E.exitScoring(g);
  toast('계가를 취소하고 계속 둡니다.');
  syncSaveAfterChange();
  updateAll();
}

function autoDeadStones() {
  const g = S.game;
  if (!g || g.status !== 'scoring') return;
  if (S.mode === 'online') {
    const dead = E.suggestDeadStones(g);
    const next = E.cloneState(g);
    next.dead = dead;
    S.game = next;
    renderScoringPanel();
    requestDraw();
    clearTimeout(S.online.deadTimer);
    S.online.deadTimer = setTimeout(() => sendSetDead(dead), 120);
    return;
  }
  const next = E.cloneState(g);
  next.dead = E.suggestDeadStones(g);
  S.game = next;
  syncSaveAfterChange();
  renderScoringPanel();
  requestDraw();
}

function confirmScore() {
  const g = S.game;
  if (!g || g.status !== 'scoring') return;
  if (S.mode === 'online') { onlineAction('confirm_score'); return; }
  const fin = E.finishByScore(g);
  S.game = fin.state;
  S.lastScore = fin.score;
  handleFinished();
  updateAll();
}

function scoringClick(idx) {
  const g = S.game;
  if (!g || g.status !== 'scoring') return;
  if (g.board[idx] === E.EMPTY) return;
  if (S.mode === 'online') { onlineToggleDead(idx); return; }
  S.game = E.toggleDeadGroup(g, idx);
  syncSaveAfterChange();
  renderScoringPanel();
  requestDraw();
}

/* ---------- 결과 모달 · 보상 ---------- */
function closeResult() {
  const m = $('bd-result-modal');
  if (m) m.hidden = true;
  S.resultOpen = false;
}

function handleFinished() {
  const g = S.game;
  if (!g || g.status !== 'finished' || !g.result) return;
  saveKifuOnFinish();
  const r = g.result;
  const rule = E.getRule(g.ruleId || r.ruleId);
  const unit = E.pointUnit(rule.id);
  const winnerColor = r.winnerColor || (r.winner === 'black' ? E.BLACK : r.winner === 'white' ? E.WHITE : 0);
  let outcome = 'draw';
  let myWin = false;
  if (S.mode === 'ai') {
    myWin = winnerColor === S.playerColor;
    outcome = winnerColor === 0 ? 'draw' : (myWin ? 'win' : 'lose');
  } else if (S.mode === 'local') {
    outcome = 'win';
    myWin = winnerColor === E.BLACK;
  } else {
    myWin = winnerColor === S.playerColor;
    outcome = winnerColor === 0 ? 'draw' : (myWin ? 'win' : 'lose');
  }
  const icon = $('bd-result-icon'), title = $('bd-result-title'), sub = $('bd-result-sub');
  const sc = $('bd-result-score'), rl = $('bd-result-rule'), rew = $('bd-result-reward');
  icon.textContent = winnerColor === 0 ? '🤝' : (S.mode === 'local' ? (winnerColor === E.BLACK ? '⚫' : '⚪') : (myWin ? '🏆' : '😢'));
  if (S.mode === 'local') title.textContent = `${winnerColor === E.BLACK ? '흑' : '백'} 승리!`;
  else if (S.mode === 'online') title.textContent = winnerColor === 0 ? '무승부' : (myWin ? '승리! 🎉' : '패배…');
  else title.textContent = winnerColor === 0 ? '무승부' : (myWin ? '승리! 🎉' : '패배…');
  let subTxt = r.reason === 'resign' ? `${r.resignedBy === 'black' ? '흑' : '백'} 기권으로 종료` : r.reason === 'leave' ? '상대가 나가 기권 처리' : '종국 계가 결과';
  if (r.tieApplied) subTxt += rule.tie === 'white' ? ' · 동점(무승부) → 학생 룰에 따라 백 승' : ' · 동점 → 응씨 룰에 따라 흑 승';
  sub.textContent = subTxt;
  let lines = '';
  if (r.black != null && r.white != null) {
    const diffVal = Number(r.diff) || 0;
    lines += `<div><b>흑 ● ${Number(r.black).toFixed(1)}${unit}</b> &nbsp;vs&nbsp; <b>백 ○ ${Number(r.white).toFixed(1)}${unit}</b></div>`;
    lines += `<div>차이 ${diffVal > 0 ? '흑' : diffVal < 0 ? '백' : ''} +${Math.abs(diffVal).toFixed(1)}${unit}${r.tieApplied ? ' (동점)' : ''} · ${rule.scoring === 'area' ? '면적(돌+집) 계산' : '집(영토+사석) 계산'}</div>`;
    const bd = S.lastScore || r.breakdown;
    if (bd) {
      if (rule.scoring === 'area') {
        lines += `<div class="bd-result-rule">흑 돌 ${bd.liveBlack} + 집 ${bd.blackTerritory} / 백 돌 ${bd.liveWhite} + 집 ${bd.whiteTerritory} + 덤 ${r.komi}</div>`;
      } else {
        lines += `<div class="bd-result-rule">흑 집 ${bd.blackTerritory} + 따낸 돌 ${bd.capturedByBlack} + 죽은 백돌 ${bd.deadWhite} / 백 집 ${bd.whiteTerritory} + 따낸 돌 ${bd.capturedByWhite} + 죽은 흑돌 ${bd.deadBlack} + 덤 ${r.komi}</div>`;
      }
    }
  } else {
    lines += `<div>기권으로 종료 · ${r.resignedBy === 'black' ? '흑' : '백'} 기권 → ${r.winner === 'black' ? '흑' : '백'} 승</div>`;
  }
  sc.innerHTML = lines;
  rl.textContent = E.ruleBadge(rule.id) + (g.handicap?.length ? ` · 접바둑 ${g.handicap.length}점` : '');
  const modal = $('bd-result-modal');
  modal.hidden = false;
  S.resultOpen = true;

  const modeKey = S.mode === 'ai'
    ? (S.level <= 3 ? 'ai_easy' : S.level <= 7 ? 'ai_medium' : 'ai_hard')
    : S.mode;
  const key = `${S.mode === 'online' ? (S.online.room?.id || 'room') : S.mode}:${g.moveCount}:${r.reason}:${modeKey}:${r.winner}`;
  if (S.rewardKey === key) return;
  S.rewardKey = key;
  rew.textContent = '';
  if (!isLoggedIn()) {
    rew.textContent = '로그인하면 코인과 XP를 받을 수 있어요.';
    return;
  }
  rew.textContent = '🪙 보상 확인 중…';
  const matchId = S.matchId || (S.matchId = newMatchId());
  claimBadukReward(modeKey, outcome, matchId).then(res => {
    if (!rew.isConnected) return;
    if (res.notReady) rew.textContent = '보상 지급 기능이 준비 중이에요. (관리자: 108 SQL 운영 적용)';
    else if (res.loggedIn === false) rew.textContent = '로그인하면 코인과 XP를 받을 수 있어요.';
    else if (res.ok && res.duplicate) rew.textContent = '이미 보상을 받은 판이에요.';
    else if (res.ok) rew.textContent = `🪙 +${res.granted_coins || 0} 코인 · ⭐ +${res.granted_xp || 0} XP 지급!`;
    else rew.textContent = `보상 지급 실패: ${res.message || '준비 중'}`;
  });
}

/* ---------- 온라인 대전 ---------- */
const ERR_TEXT = {
  BDL_BAD_RULE: '룰이 올바르지 않아요.',
  BDL_BAD_SIZE: '판 크기가 올바르지 않아요.',
  BDL_ROOM_NOT_FOUND: '방을 찾을 수 없어요. 코드를 확인해 주세요.',
  BDL_ROOM_CLOSED: '이미 시작했거나 닫힌 방이에요.',
  BDL_ROOM_FULL: '방이 가득 찼어요.',
  BDL_NOT_IN_ROOM: '이 방에 참가하지 않았어요.',
  BDL_NOT_PLAYING: '지금은 진행 중인 대국이 없어요.',
  BDL_NOT_YOUR_TURN: '내 차례가 아니에요.',
  BDL_BAD_ACTION: '잘못된 요청이에요.',
  BDL_ILLEGAL_MOVE: '지금은 그 자리에 둘 수 없어요.',
  BDL_NOT_SCORING: '지금은 계가 단계가 아니에요.',
  BDL_BAD_DEAD: '죽은 돌 정보가 올바르지 않아요.',
  BDL_NEED_PLAYERS: '두 사람이 모여야 시작할 수 있어요.',
  BDL_NOT_FINISHED: '아직 대국이 끝나지 않았어요.',
  BDL_ALREADY_PLAYING: '이미 진행 중인 대국이에요.',
  BDL_BAD_SCORE: '계가 결과가 올바르지 않아요.',
  BDL_ROOM_CODE_FAILED: '방 코드를 만들지 못했어요. 다시 시도해 주세요.',
  BANK_AUTH_REQUIRED: '게임 계정 로그인이 필요해요. 홈에서 로그인한 뒤 다시 열어 주세요.'
};
const NOT_READY_MSG = '온라인 대전 서버가 아직 준비되지 않았어요. (관리자: 108_baduk_multi_and_rewards_I.sql 운영 적용 대기)';
function isMissingFn(e) {
  const s = String(e?.code || e?.message || '');
  return /Could not find the function|PGRST202|schema cache|HTTP 404|does not exist/i.test(s);
}
function onlineErrorText(e) {
  if (isMissingFn(e)) return NOT_READY_MSG;
  const code = e?.code || e?.message || '';
  if (ERR_TEXT[code]) return ERR_TEXT[code];
  if (/AUTH|BANK/i.test(code)) return '게임 계정 로그인이 필요해요. 홈에서 로그인한 뒤 다시 열어 주세요.';
  return code || '요청에 실패했어요.';
}

const BdlApi = {
  listRooms: () => sbRpc('gemu_bdl_list_rooms', { p_token: getBankToken() }),
  createRoom: (rule, size) => sbRpc('gemu_bdl_create_room', { p_token: getBankToken(), p_rule: rule, p_size: size }),
  joinRoom: code => sbRpc('gemu_bdl_join_room', { p_token: getBankToken(), p_code: code }),
  quickMatch: (rule, size) => sbRpc('gemu_bdl_quick_match', { p_token: getBankToken(), p_rule: rule, p_size: size }),
  state: roomId => sbRpc('gemu_bdl_state', { p_token: getBankToken(), p_room_id: roomId }),
  action: (roomId, action, payload = {}) => sbRpc('gemu_bdl_action', { p_token: getBankToken(), p_room_id: roomId, p_action: action, p_payload: payload }),
  leave: roomId => sbRpc('gemu_bdl_leave_room', { p_token: getBankToken(), p_room_id: roomId })
};

function nickOf(room, color) {
  const p = (room?.players || []).find(x => x.color === color);
  return p?.nickname || (color === 'black' ? '흑' : '백');
}

function setOnlineStatus(text) {
  S.online.status = text || '';
  const a = document.getElementById('bd-online-status');
  if (a) a.textContent = S.online.status;
  const b = document.getElementById('bd-online-room-status');
  if (b) b.textContent = S.online.status;
}

function renderRoomsList() {
  const box = document.getElementById('bd-online-rooms');
  if (!box) return;
  if (!S.online.rooms.length) {
    box.innerHTML = '<p class="bd-empty">대기 중인 방이 없어요. 첫 방을 만들어 보세요!</p>';
    return;
  }
  box.innerHTML = S.online.rooms.map(r => {
    const rule = E.getRule(r.rule);
    return `<div class="bd-room-item">
      <div>
        <b>${esc(r.code)}</b>
        <div class="bd-room-meta">${esc(rule.name)} 룰 · ${r.board_size}×${r.board_size} · ${esc(r.host_nickname || '호스트')} (${r.players_count}/${r.max_players})</div>
      </div>
      <button type="button" data-join-code="${esc(r.code)}">참가</button>
    </div>`;
  }).join('');
}

function renderOnlineLobby() {
  const card = $('bd-online-card');
  const lobbyEl = $('bd-online-lobby');
  const roomEl = $('bd-online-room');
  if (S.mode !== 'online') return;
  card.hidden = false;
  roomEl.hidden = true;
  lobbyEl.hidden = false;
  if (!isLoggedIn()) {
    lobbyEl.innerHTML = `
      <p class="cg-label">🌐 실시간 온라인 대전</p>
      <p class="bd-login-note">온라인 대전은 게임 계정 로그인이 필요해요.</p>
      <p class="cg-note" style="margin-top:0">홈 화면에서 로그인한 뒤 다시 들어와 주세요.</p>
      <a class="btn btn-line" href="index.html" style="width:100%;margin-top:8px">← 홈에서 로그인</a>`;
    return;
  }
  if (!lobbyEl.dataset.ready) {
    lobbyEl.innerHTML = `
      <p class="cg-label">🌐 실시간 온라인 대전 <span id="bd-online-me"></span></p>
      <div class="bd-online-grid">
        <div class="bd-online-block">
          <h3>방 만들기 (내가 흑 ●)</h3>
          <div class="bd-online-row">
            <select id="bd-online-rule" class="bd-select" aria-label="온라인 룰">
              ${E.RULE_IDS.map(id => `<option value="${id}">${esc(E.getRule(id).name)} 룰 · 덤 ${esc(E.komiText(id))}</option>`).join('')}
            </select>
            <select id="bd-online-size" class="bd-select" aria-label="온라인 판 크기">
              <option value="9">9×9 입문</option>
              <option value="13">13×13 중급</option>
              <option value="19">19×19 정식</option>
            </select>
          </div>
          <p class="bd-empty" id="bd-online-rule-desc" style="margin:4px 0 6px"></p>
          <button type="button" class="btn btn-primary" id="bd-online-create" style="width:100%;min-height:40px">방 만들기</button>
        </div>
        <div class="bd-online-block">
          <h3>방 코드로 참가</h3>
          <div class="bd-online-row">
            <input id="bd-online-code" class="bd-input bd-code-input" maxlength="6" placeholder="6자리 코드" aria-label="방 코드" autocapitalize="characters" autocomplete="off" spellcheck="false">
            <button type="button" class="btn btn-line" id="bd-online-join">참가</button>
          </div>
          <h3 style="margin-top:8px">빠른 매칭</h3>
          <p class="bd-empty" style="margin:0 0 6px">같은 룰·판 크기의 대기방에 바로 들어가요. 없으면 새 방을 만들어 드려요.</p>
          <button type="button" class="btn btn-line" id="bd-online-quick" style="width:100%;min-height:40px">빠른 매칭</button>
        </div>
        <div class="bd-online-block">
          <div class="bd-room-head"><h3 style="margin:0">대기방 목록</h3><button type="button" class="bd-chip-btn bd-hud-toggle" id="bd-online-refresh">새로고침</button></div>
          <div class="bd-room-list" id="bd-online-rooms"><p class="bd-empty">불러오는 중…</p></div>
        </div>
      </div>
      <p class="cg-note" id="bd-online-status" role="status" aria-live="polite"></p>`;
    lobbyEl.dataset.ready = '1';
  }
  const meEl = document.getElementById('bd-online-me');
  if (meEl) meEl.textContent = `${getSession()?.nickname || ''} 님`;
  const selRule = document.getElementById('bd-online-rule');
  const selSize = document.getElementById('bd-online-size');
  if (selRule && !selRule.dataset.touched) selRule.value = S.ruleId;
  if (selSize) selSize.value = String(S.size);
  updateOnlineRuleDesc();
  renderRoomsList();
  setOnlineStatus(S.online.status);
}

function updateOnlineRuleDesc() {
  const sel = document.getElementById('bd-online-rule');
  const el = document.getElementById('bd-online-rule-desc');
  if (!sel || !el) return;
  el.textContent = E.ruleBadge(sel.value);
}

function renderOnlineRoom() {
  const room = S.online.room;
  const card = $('bd-online-card'), lobbyEl = $('bd-online-lobby'), roomEl = $('bd-online-room');
  if (!room) return;
  card.hidden = false;
  lobbyEl.hidden = true;
  roomEl.hidden = false;
  const me = room.you || {};
  const bn = nickOf(room, 'black');
  const wn = nickOf(room, 'white');
  const playing = room.status === 'playing';
  const turn = room.state?.turn;
  roomEl.innerHTML = `
    <div class="bd-room-head">
      <div><p class="cg-label" style="margin:0">🌐 온라인 대전 방</p><span class="bd-room-code">${esc(room.code)}</span></div>
      <button type="button" class="bd-chip-btn bd-hud-toggle" id="bd-online-leave">방 나가기</button>
    </div>
    <p class="bd-empty" style="margin:6px 0 4px">${esc(E.ruleBadge(room.rule))} · ${room.board_size}×${room.board_size}</p>
    <div class="bd-room-players">
      <div class="bd-room-player${playing && turn === 1 ? ' is-turn' : ''}">
        <span class="bd-stone-dot black" aria-hidden="true" style="width:14px;height:14px"></span>
        <span>흑 ${esc(bn)}${me.color === 'black' ? ' (나)' : ''}</span>
        ${playing && turn === 1 ? '<span class="bd-muted">둘 차례</span>' : ''}
      </div>
      <div class="bd-room-player${playing && turn === 2 ? ' is-turn' : ''}">
        <span class="bd-stone-dot white" aria-hidden="true" style="width:14px;height:14px"></span>
        <span>백 ${esc(wn)}${me.color === 'white' ? ' (나)' : ''}</span>
        ${playing && turn === 2 ? '<span class="bd-muted">둘 차례</span>' : ''}
      </div>
    </div>
    ${room.status === 'waiting' ? `<p class="bd-login-note">상대를 기다리는 중이에요. 방 코드 <b>${esc(room.code)}</b>를 친구에게 알려 주세요!</p>` : ''}
    ${room.status === 'finished' ? `<button type="button" class="btn btn-primary" id="bd-online-rematch" style="width:100%;min-height:40px;margin-bottom:6px">↻ 다시 두기 (재대국 · 흑백 교대)</button>` : ''}
    ${room.status === 'scoring' ? `<p class="bd-empty" style="margin:4px 0">🧮 종국 계가 중 — 바둑판에서 죽은 돌을 누르고 <b>계가 확인</b>을 눌러 주세요.</p>` : ''}
    <p class="cg-note" id="bd-online-room-status" style="margin-top:4px">${esc(S.online.status || '')}</p>`;
}

function roomSig(v) {
  const rs = v.state || {};
  return [
    v.id, v.status, rs.moveCount, rs.turn, (rs.dead || []).join(','),
    rs.result ? JSON.stringify(rs.result) : '',
    rs.score_confirm ? JSON.stringify(rs.score_confirm) : '',
    (v.players || []).map(p => p.nickname).join('/')
  ].join('|');
}

function gameFromRoom(room) {
  const n = room.board_size;
  const rule = E.getRule(room.rule);
  const rs = room.state || {};
  const st = E.initState({ size: n, rule: rule.id });
  st.board = Uint8Array.from(Array.isArray(rs.board) ? rs.board : new Array(n * n).fill(0));
  st.turn = rs.turn === 2 ? 2 : 1;
  st.captures = { 1: Number(rs.captures?.[1] || rs.captures?.black || 0), 2: Number(rs.captures?.[2] || rs.captures?.white || 0) };
  st.passes = Number(rs.passes || 0);
  st.lastMove = rs.lastMove != null ? Number(rs.lastMove) : -1;
  st.ko = rs.ko != null ? Number(rs.ko) : -1;
  st.prevBoardKey = rs.prevBoardKey || null;
  st.moveCount = Number(rs.moveCount || 0);
  st.moves = Array.isArray(rs.moves) ? rs.moves.map(m => ({ ...m })) : [];
  st.handicap = [];
  st.status = room.status === 'finished' ? 'finished' : room.status === 'scoring' ? 'scoring' : room.status === 'playing' ? 'playing' : 'waiting';
  st.dead = Array.isArray(rs.dead) ? rs.dead.map(Number) : [];
  st.result = rs.result || null;
  st.komi = rule.komi;
  return st;
}

function buildWinHistoryFromRoom(room) {
  const rs = room.state || {};
  let st = E.initState({ size: room.board_size, rule: room.rule });
  const hist = [{ move: 0, pBlack: E.winProbability(st).pBlack }];
  for (const m of rs.moves || []) {
    const r = m.pass ? E.applyPass(st) : E.applyMove(st, Number(m.pos));
    if (!r.ok) break;
    st = r.state;
    hist.push({ move: st.moveCount, pBlack: E.winProbability(st).pBlack });
  }
  return hist;
}

function lastQualityFromHistory(hist, moves) {
  if (hist.length < 2 || !moves.length) return null;
  const prev = hist[hist.length - 2].pBlack;
  const cur = hist[hist.length - 1].pBlack;
  const last = moves[moves.length - 1];
  return { color: last.color === 2 ? E.WHITE : E.BLACK, ...E.evaluateMoveQuality(prev, cur, last.color === 2 ? E.WHITE : E.BLACK) };
}

function handleRoomUpdate(v) {
  if (!v || !v.id) return;
  const prev = S.online.room;
  const prevStatus = prev?.status;
  const prevId = prev?.id;
  const sig = roomSig(v);
  const changed = S.online.sig !== sig || prevId !== v.id;
  S.online.room = v;
  S.ruleId = v.rule;
  S.size = v.board_size;
  if (changed) {
    S.online.sig = sig;
    if (v.status === 'waiting') {
      S.game = null;
      S.winHistory = [];
      S.lastQuality = null;
      S.undoStack = [];
    } else {
      S.game = gameFromRoom(v);
      S.winHistory = buildWinHistoryFromRoom(v);
      S.lastQuality = lastQualityFromHistory(S.winHistory, v.state?.moves || []);
      S.playerColor = v.you?.color === 'white' ? E.WHITE : E.BLACK;
      S.undoStack = [];
      if (v.status === 'playing' && (prevStatus === 'finished' || prevStatus === 'scoring' || prevId !== v.id)) {
        closeResult();
        S.resultOpen = false;
        S.matchId = null;
        S.rewardKey = null;
        S.lastScore = null;
        S.estimateOn = false;
        S.kifuGid = null;
      }
      if (v.status === 'scoring') S.estimateOn = false;
      if (v.status === 'finished' && prevStatus !== 'finished') {
        S.estimateOn = false;
        handleFinished();
      }
    }
    renderOnlineRoom();
  } else {
    const el = document.getElementById('bd-online-room-status');
    if (el) el.textContent = S.online.status || '';
  }
  updateAll();
}

function stopOnlineTimers() {
  if (S.online.listTimer) clearInterval(S.online.listTimer);
  if (S.online.pollTimer) clearInterval(S.online.pollTimer);
  S.online.listTimer = null;
  S.online.pollTimer = null;
  clearTimeout(S.online.deadTimer);
}

async function refreshOnlineList(silent = true) {
  if (!isLoggedIn() || S.mode !== 'online' || S.online.room) return;
  try {
    const res = await BdlApi.listRooms();
    S.online.rooms = Array.isArray(res?.rooms) ? res.rooms : [];
    renderRoomsList();
  } catch (e) {
    const msg = onlineErrorText(e);
    if (!silent) setOnlineStatus(msg);
    if (isMissingFn(e)) {
      const box = document.getElementById('bd-online-rooms');
      if (box) box.innerHTML = `<p class="bd-empty">${esc(msg)}</p>`;
    }
  }
}

function startLobbyListTimer() {
  if (S.online.listTimer) clearInterval(S.online.listTimer);
  refreshOnlineList(true);
  S.online.listTimer = setInterval(() => {
    if (document.hidden || S.mode !== 'online' || S.online.room || S.online.busy) return;
    refreshOnlineList(true);
  }, 4000);
}

function startOnlinePolling() {
  if (S.online.pollTimer) clearInterval(S.online.pollTimer);
  S.online.pollTimer = setInterval(() => {
    if (document.hidden || S.online.busy || S.mode !== 'online' || !S.online.room) return;
    pollRoomOnce();
  }, 1200);
}

async function pollRoomOnce() {
  const room = S.online.room;
  if (!room || S.online.pollBusy || S.online.busy) return;
  if (Date.now() < S.online.suppressPollUntil) return;
  S.online.pollBusy = true;
  try {
    const v = await BdlApi.state(room.id);
    if (S.online.room && S.online.room.id === room.id && !S.online.busy) handleRoomUpdate(v);
  } catch (e) {
    if (isMissingFn(e)) setOnlineStatus(onlineErrorText(e));
  } finally {
    S.online.pollBusy = false;
  }
}

async function onlineRun(label, fn) {
  if (S.online.busy) return;
  if (!isLoggedIn()) {
    setOnlineStatus('게임 계정 로그인이 필요해요. 홈에서 로그인한 뒤 다시 열어 주세요.');
    toast('로그인이 필요해요.', 'err');
    return;
  }
  S.online.busy = true;
  setOnlineStatus(label);
  try {
    const room = await fn();
    S.online.busy = false;
    setOnlineStatus('');
    if (room && room.id) {
      if (S.online.listTimer) { clearInterval(S.online.listTimer); S.online.listTimer = null; }
      handleRoomUpdate(room);
      startOnlinePolling();
    }
  } catch (e) {
    S.online.busy = false;
    const msg = onlineErrorText(e);
    setOnlineStatus(msg);
    toast(msg, 'err');
    if (isMissingFn(e)) renderOnlineLobby();
  }
}

async function onlineCreate() {
  const rule = document.getElementById('bd-online-rule')?.value || S.ruleId;
  const size = Number(document.getElementById('bd-online-size')?.value || S.size);
  await onlineRun('방을 만드는 중…', () => BdlApi.createRoom(rule, size));
}

async function onlineJoin(codeRaw) {
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    toast('방 코드는 영문·숫자 6자리예요.', 'err');
    document.getElementById('bd-online-code')?.focus();
    return;
  }
  await onlineRun('방에 참가하는 중…', () => BdlApi.joinRoom(code));
}

async function onlineQuick() {
  const rule = document.getElementById('bd-online-rule')?.value || S.ruleId;
  const size = Number(document.getElementById('bd-online-size')?.value || S.size);
  await onlineRun('빠른 매칭 중…', () => BdlApi.quickMatch(rule, size));
}

async function leaveOnlineRoom(silent = false) {
  const room = S.online.room;
  if (!room) return;
  const playing = room.status === 'playing' || room.status === 'scoring';
  if (!silent && playing && !confirm('대국 중 나가면 기권 처리돼요. 나가시겠어요?')) return;
  S.online.room = null;
  S.online.sig = null;
  S.game = null;
  S.winHistory = [];
  S.lastQuality = null;
  S.online.rooms = [];
  closeResult();
  S.resultOpen = false;
  S.matchId = null;
  S.rewardKey = null;
  clearTimeout(S.online.deadTimer);
  try { if (isLoggedIn()) await BdlApi.leave(room.id); } catch { /* ignore */ }
  renderOnlineLobby();
  startLobbyListTimer();
  updateAll();
}

async function onlineAction(action, payload = {}) {
  const room = S.online.room;
  if (!room || S.online.busy) return;
  S.online.busy = true;
  updateTools();
  try {
    const v = await BdlApi.action(room.id, action, payload);
    S.online.busy = false;
    setOnlineStatus('');
    handleRoomUpdate(v);
  } catch (e) {
    S.online.busy = false;
    const msg = onlineErrorText(e);
    toast(msg, 'err');
    setOnlineStatus(msg);
    updateTools();
    if (['place', 'pass', 'score_request', 'confirm_score', 'rescore'].includes(action)) pollRoomOnce();
  }
}

async function onlinePlace(pos) {
  const room = S.online.room;
  if (!room || room.status !== 'playing' || !S.game || S.online.busy) return;
  if (S.game.turn !== S.playerColor) { toast('상대 차례예요.'); return; }
  const sim = E.simulateMove(S.game, pos);
  if (!sim.ok) { toastForReason(sim.reason); return; }
  await onlineAction('place', { pos });
}

function onlineToggleDead(pos) {
  const room = S.online.room;
  const g = S.game;
  if (!room || room.status !== 'scoring' || !g) return;
  if (g.board[pos] === E.EMPTY) return;
  const grp = E.getGroup(g.board, g.size, pos);
  const set = new Set(g.dead || []);
  const allDead = grp.stones.every(s => set.has(s));
  for (const s of grp.stones) { if (allDead) set.delete(s); else set.add(s); }
  const next = E.cloneState(g);
  next.dead = Array.from(set).sort((a, b) => a - b);
  S.game = next;
  renderScoringPanel();
  requestDraw();
  clearTimeout(S.online.deadTimer);
  const dead = next.dead;
  S.online.suppressPollUntil = Date.now() + 500;
  S.online.deadTimer = setTimeout(() => sendSetDead(dead), 160);
}

async function sendSetDead(dead) {
  const room = S.online.room;
  if (!room || room.status !== 'scoring') return;
  S.online.suppressPollUntil = Date.now() + 600;
  try {
    const v = await BdlApi.action(room.id, 'set_dead', { dead });
    if (S.online.room && S.online.room.id === v.id) {
      S.online.room = v;
      S.online.sig = roomSig(v);
      const conf = v.state?.score_confirm;
      if (conf) renderScoringPanel();
      updateStatus();
    }
  } catch (e) {
    toast(onlineErrorText(e), 'err');
  }
}

/* ---------- 캔버스 상호작용 ---------- */
function handleBoardClick(idx) {
  if (S.mode === 'online') {
    const room = S.online.room;
    if (!room) { toast('온라인 방에 참가하면 대국할 수 있어요.'); return; }
    if (S.game && S.game.status === 'scoring') { scoringClick(idx); return; }
    if (room.status !== 'playing' || !S.game) return;
    if (S.game.turn !== S.playerColor) { toast('상대 차례예요.'); return; }
    if (S.game.board[idx] !== E.EMPTY) return;
    onlinePlace(idx);
    return;
  }
  const g = S.game;
  if (!g) return;
  if (g.status === 'scoring') { scoringClick(idx); return; }
  if (g.status !== 'playing') return;
  if (S.aiThinking) return;
  if (S.mode === 'ai' && g.turn !== S.playerColor) { toast('AI 차례예요.'); return; }
  if (g.board[idx] !== E.EMPTY) return;
  humanPlace(idx);
}

/* ---------- 확대·축소(줌) · 드래그 이동(팸) · 착수 확인 · 터치 제어 ---------- */
const ZOOM_MIN = 1;
const ZOOM_MAX = 5;
const ZOOM_STEP = 1.5;
const TAP_MOVE_PX = 9;       // 이보다 적게 움직이면 탭(착수)으로 본다
const TAP_MAX_MS = 800;
const ptrs = new Map();      // pointerId → {x, y}
let dragState = null;        // { id, sx, sy, t, moved, panning }
let pinchState = null;       // { d0, z0, bx, by }

function canvasCssW() {
  const r = canvas.getBoundingClientRect();
  return r.width;
}

function clampPan(cssW) {
  const z = S.zoom;
  if (!(z > 1.0001)) { S.zoom = 1; S.panX = 0; S.panY = 0; return; }
  const minP = cssW * (1 - z);
  S.panX = Math.min(0, Math.max(minP, S.panX));
  S.panY = Math.min(0, Math.max(minP, S.panY));
}

function fmtZoom(z) {
  const r = Math.round(z * 10) / 10;
  return `${Number.isInteger(r) ? r.toFixed(0) : r.toFixed(1)}×`;
}

function applyZoom(newZoom, fx, fy) {
  const cssW = canvasCssW();
  if (!cssW) return;
  const z0 = S.zoom;
  const nz = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, newZoom));
  // 초점(fx, fy — 캔버스 CSS 좌표) 아래의 판 좌표가 그대로 머물도록 팬을 조정
  const bx = (fx - S.panX) / z0;
  const by = (fy - S.panY) / z0;
  S.zoom = nz;
  S.panX = fx - bx * nz;
  S.panY = fy - by * nz;
  clampPan(cssW);
  syncViewUi();
  requestDraw();
}

function zoomBy(factor, fx, fy) {
  const cssW = canvasCssW() || 1;
  applyZoom(S.zoom * factor, fx ?? cssW / 2, fy ?? cssW / 2);
}

function resetZoom() {
  S.zoom = 1; S.panX = 0; S.panY = 0;
  syncViewUi();
  requestDraw();
}

function syncViewUi() {
  const z = S.zoom || 1;
  const zoomed = z > 1.0001;
  canvas.classList.toggle('is-zoomed', zoomed);
  const lbl = $('bd-zoom-label');
  if (lbl) lbl.textContent = fmtZoom(z);
  const out = $('bd-zoom-out'), rst = $('bd-zoom-reset'), inn = $('bd-zoom-in');
  if (out) out.disabled = !zoomed;
  if (rst) rst.disabled = !zoomed && S.panX === 0 && S.panY === 0;
  if (inn) inn.disabled = z >= ZOOM_MAX - 0.001;
}

function coordLabel(idx, n) {
  const letters = 'ABCDEFGHJKLMNOPQRST';
  return `${letters[idx % n]}${n - Math.floor(idx / n)}`;
}

function cancelPreview() {
  if (S.previewPos === -1) return;
  S.previewPos = -1;
  syncConfirmBar();
  requestDraw();
}

function syncConfirmBar() {
  const bar = $('bd-confirm-bar');
  if (!bar) return;
  const g = S.game;
  let idx = S.previewPos;
  if (idx >= 0) {
    const ok = !!g && g.status === 'playing' && g.board[idx] === E.EMPTY && canPlaceNow() && E.simulateMove(g, idx).ok;
    if (!ok) idx = -1;
  }
  if (idx < 0) {
    S.previewPos = -1;
    if (!bar.hidden) bar.hidden = true;
    return;
  }
  const n = g.size;
  const pc = S.mode === 'local' ? g.turn : S.playerColor;
  const txt = $('bd-confirm-text');
  if (txt) {
    txt.innerHTML = `<span class="bd-confirm-stone ${pc === E.BLACK ? 'black' : 'white'}" aria-hidden="true"></span>`
      + ` <span><b>${esc(coordLabel(idx, n))}</b> · ${pc === E.BLACK ? '흑' : '백'} — 여기에 놓을까요?</span>`;
  }
  bar.hidden = false;
  const btn = $('bd-confirm-place');
  if (btn) {
    const occupied = g.board[idx] !== E.EMPTY;
    btn.disabled = occupied;
    btn.textContent = occupied ? '이미 돌이 있어요' : '여기에 놓기';
  }
}

function confirmPreviewPlace() {
  const idx = S.previewPos;
  if (idx < 0) return;
  const g = S.game;
  if (!g || g.status !== 'playing' || !canPlaceNow()) { syncConfirmBar(); return; }
  S.previewPos = -1;
  handleBoardClick(idx);
  syncConfirmBar();
  requestDraw();
}

// 탭(클릭) 한 번 처리 — 착수 확인 모드에서는 첫 탭=미리보기, 같은 자리 다시 탭=확정
function handleBoardTap(clientX, clientY) {
  const idx = resolveTapIndex(clientX, clientY);
  if (idx < 0) {
    if (S.previewPos >= 0) cancelPreview();
    return;
  }
  const g = S.game;
  if (!g) return;
  if (g.status === 'scoring') { scoringClick(idx); return; }
  if (g.status !== 'playing') return;
  if (!canPlaceNow() || !S.confirmMode) {
    if (!canPlaceNow()) { handleBoardClick(idx); return; }
    if (S.previewPos >= 0) { S.previewPos = -1; syncConfirmBar(); }
    handleBoardClick(idx);
    return;
  }
  if (S.previewPos === idx) { confirmPreviewPlace(); return; }
  if (g.board[idx] !== E.EMPTY) { toastForReason('occupied'); return; }
  const sim = E.simulateMove(g, idx);
  if (!sim.ok) { toastForReason(sim.reason); return; }
  S.previewPos = idx;
  S.hoverPos = -1;
  syncConfirmBar();
  requestDraw();
}

canvas.addEventListener('pointerdown', (ev) => {
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  try { canvas.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
  ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (ptrs.size === 1) {
    dragState = {
      id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, t: performance.now(),
      moved: false, panning: S.zoom > 1.0001, lx: ev.clientX, ly: ev.clientY
    };
  } else if (ptrs.size === 2) {
    // 두 손가락: 핀치 줌 준비 (이후 탭으로 처리되지 않게 dragState 해제)
    dragState = null;
    const [a, b] = [...ptrs.values()];
    const r = canvas.getBoundingClientRect();
    const mx = (a.x + b.x) / 2 - r.left;
    const my = (a.y + b.y) / 2 - r.top;
    pinchState = {
      d0: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      z0: S.zoom,
      bx: (mx - S.panX) / S.zoom,
      by: (my - S.panY) / S.zoom
    };
    S.hoverPos = -1;
  }
});

canvas.addEventListener('pointermove', (ev) => {
  if (!ptrs.has(ev.pointerId)) {
    // 마우스·펜 호버 미리보기
    if (ev.pointerType === 'touch') return;
    const idx = canvasPointToIndex(ev);
    const val = idx >= 0 && canPlaceNow() && S.previewPos < 0 && S.game && S.game.status === 'playing' && S.game.board[idx] === E.EMPTY ? idx : -1;
    if (val !== S.hoverPos) { S.hoverPos = val; requestDraw(); }
    return;
  }
  ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

  if (ptrs.size >= 2 && pinchState) {
    if (ev.cancelable) ev.preventDefault();
    const [a, b] = [...ptrs.values()];
    const r = canvas.getBoundingClientRect();
    const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    const nz = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, pinchState.z0 * dist / pinchState.d0));
    const mx = (a.x + b.x) / 2 - r.left;
    const my = (a.y + b.y) / 2 - r.top;
    S.zoom = nz;
    S.panX = mx - pinchState.bx * nz;
    S.panY = my - pinchState.by * nz;
    clampPan(r.width);
    syncViewUi();
    requestDraw();
    return;
  }
  if (dragState && dragState.id === ev.pointerId) {
    if (!dragState.moved && Math.hypot(ev.clientX - dragState.sx, ev.clientY - dragState.sy) > TAP_MOVE_PX) {
      dragState.moved = true;
      dragState.lx = dragState.sx;
      dragState.ly = dragState.sy;
    }
    if (dragState.moved && dragState.panning) {
      // 임계를 넘은 순간부터 시작점 기준으로 전체 이동량을 반영해 어긋나지 않게 한다.
      const pdx = ev.clientX - dragState.lx, pdy = ev.clientY - dragState.ly;
      dragState.lx = ev.clientX;
      dragState.ly = ev.clientY;
      S.panX += pdx; S.panY += pdy;
      clampPan(canvasCssW());
      requestDraw();
    }
  }
});

function endPointer(ev, cancelled) {
  if (!ptrs.has(ev.pointerId)) return;
  ptrs.delete(ev.pointerId);
  if (ptrs.size < 2) pinchState = null;
  if (dragState && dragState.id === ev.pointerId) {
    const d = dragState;
    dragState = null;
    if (!cancelled && !d.moved && performance.now() - d.t < TAP_MAX_MS) {
      handleBoardTap(ev.clientX, ev.clientY);
    }
  }
  if (ptrs.size === 0) { dragState = null; pinchState = null; }
}
canvas.addEventListener('pointerup', (ev) => endPointer(ev, false));
canvas.addEventListener('pointercancel', (ev) => endPointer(ev, true));
canvas.addEventListener('pointerleave', () => {
  if (S.hoverPos !== -1) { S.hoverPos = -1; requestDraw(); }
});
// 두 손가락 핀치에서 브라우저 페이지 확대/스크롤로 새지 않게
function touchmovePreventPinch() {
  canvas.addEventListener('touchmove', (ev) => {
    if (ev.touches && ev.touches.length >= 2 && ev.cancelable) ev.preventDefault();
  }, { passive: false });
}
touchmovePreventPinch();

/* ---------- 모드 전환 ---------- */
function updateModeTabs() {
  [...$('bd-mode-tabs').querySelectorAll('button[data-mode]')].forEach(btn => {
    btn.setAttribute('aria-selected', String(btn.dataset.mode === S.mode));
  });
}

function setMode(mode) {
  if (mode === S.mode) return;
  if (S.mode === 'online' && S.online.room) leaveOnlineRoom(true);
  cancelAI();
  S.mode = mode;
  updateModeTabs();
  if (mode === 'online') {
    S.game = null;
    S.previewPos = -1;
    S.winHistory = [];
    S.lastQuality = null;
    S.online.room = null;
    S.online.sig = null;
    S.online.status = '';
    renderOnlineLobby();
    startLobbyListTimer();
    startOnlinePolling();
    updateAll();
  } else {
    stopOnlineTimers();
    S.online.room = null;
    S.online.sig = null;
    startNewGame();
  }
}

/* ---------- 초기화 ---------- */
function ensureOnlineLobbyShell() {
  // 로그인 상태가 바뀌어도 내부 로비가 다시 그려지도록
  const lobby = $('bd-online-lobby');
  if (lobby) lobby.dataset.ready = '';
}

function init() {
  loadPrefs();
  buildSettingControls();
  $('bd-show-coords').checked = S.showCoords;
  $('bd-confirm-mode').checked = S.confirmMode;

  // 규칙/크기/난이도/색 버튼
  $('bd-rule-buttons').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-rule]');
    if (!b || S.mode === 'online') return;
    S.ruleId = b.dataset.rule;
    savePrefs();
    startNewGame();
  });
  $('bd-size-buttons').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-size]');
    if (!b) return;
    S.size = Number(b.dataset.size);
    savePrefs();
    if (S.mode === 'online') { const sel = document.getElementById('bd-online-size'); if (sel) sel.value = String(S.size); return; }
    startNewGame();
  });
  $('bd-level-buttons').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-level]');
    if (!b) return;
    S.level = Number(b.dataset.level);
    savePrefs();
    if (S.mode === 'ai') startNewGame();
    else updateAll();
  });
  $('bd-color-buttons').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-color]');
    if (!b || b.disabled) return;
    S.colorPref = b.dataset.color;
    savePrefs();
    if (S.mode === 'ai') startNewGame();
  });
  $('bd-show-coords').addEventListener('change', (ev) => {
    S.showCoords = ev.target.checked;
    savePrefs();
    bgCache.key = '';
    requestDraw();
  });

  // 모드 탭
  $('bd-mode-tabs').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-mode]');
    if (b) setMode(b.dataset.mode);
  });

  // 헤더 버튼
  $('bd-new-game').addEventListener('click', () => {
    if (S.mode === 'online') {
      if (S.online.room) leaveOnlineRoom(false);
      else { renderOnlineLobby(); refreshOnlineList(false); }
      return;
    }
    startNewGame();
  });
  $('hud-toggle').addEventListener('click', () => {
    S.hud = !S.hud;
    savePrefs();
    updateHud();
    requestDraw();
  });

  // 도구 버튼
  $('bd-estimate-btn').addEventListener('click', toggleEstimate);
  // 보기 도구 — 확대/축소/초기화 · 착수 확인
  $('bd-zoom-in').addEventListener('click', () => zoomBy(ZOOM_STEP));
  $('bd-zoom-out').addEventListener('click', () => zoomBy(1 / ZOOM_STEP));
  $('bd-zoom-reset').addEventListener('click', resetZoom);
  $('bd-confirm-mode').addEventListener('change', (ev) => {
    S.confirmMode = ev.target.checked;
    savePrefs();
    if (!S.confirmMode) cancelPreview();
    toast(S.confirmMode ? '착수 확인 켜짐 — 첫 탭은 미리보기, 같은 자리 다시 탭하면 놓여요.' : '착수 확인 꺼짐 — 탭하면 바로 놓여요.');
  });
  $('bd-confirm-place').addEventListener('click', confirmPreviewPlace);
  $('bd-confirm-cancel').addEventListener('click', cancelPreview);
  $('bd-score-btn').addEventListener('click', () => {
    if (S.mode === 'online') onlineAction('score_request');
    else enterScoringLocal();
  });
  $('bd-pass-btn').addEventListener('click', () => {
    if (S.mode === 'online') onlineAction('pass');
    else humanPass();
  });
  $('bd-undo-btn').addEventListener('click', undoMove);
  $('bd-resign-btn').addEventListener('click', humanResign);

  // 계가 패널
  $('bd-auto-dead').addEventListener('click', autoDeadStones);
  $('bd-score-confirm').addEventListener('click', confirmScore);
  $('bd-score-cancel').addEventListener('click', cancelScoringLocal);

  // 결과 모달
  $('bd-result-restart').addEventListener('click', () => {
    if (S.mode === 'online' && S.online.room && S.online.room.status === 'finished') {
      onlineAction('rematch');
      closeResult();
      S.resultOpen = false;
    } else {
      startNewGame();
    }
  });

  // 온라인 카드 위임
  $('bd-online-card').addEventListener('click', (ev) => {
    const t = ev.target;
    if (t.closest('#bd-online-create')) { onlineCreate(); return; }
    if (t.closest('#bd-online-join')) { onlineJoin(document.getElementById('bd-online-code')?.value); return; }
    if (t.closest('#bd-online-quick')) { onlineQuick(); return; }
    if (t.closest('#bd-online-refresh')) { refreshOnlineList(false); return; }
    if (t.closest('#bd-online-leave')) { leaveOnlineRoom(false); return; }
    if (t.closest('#bd-online-rematch')) { onlineAction('rematch'); return; }
    const jc = t.closest('[data-join-code]');
    if (jc) { onlineJoin(jc.dataset.joinCode); }
  });
  $('bd-online-card').addEventListener('change', (ev) => {
    if (ev.target?.id === 'bd-online-rule') {
      ev.target.dataset.touched = '1';
      updateOnlineRuleDesc();
    }
  });
  $('bd-online-card').addEventListener('keydown', (ev) => {
    if (ev.target?.id === 'bd-online-code' && ev.key === 'Enter') {
      ev.preventDefault();
      onlineJoin(ev.target.value);
    }
  });

  // 저장 · 기보 버튼
  $('bd-save-btn').addEventListener('click', () => saveCurrentGame(true));
  $('bd-resume-btn').addEventListener('click', onResumeClick);
  $('bd-save-delete-btn').addEventListener('click', onSaveDeleteClick);
  $('bd-kifu-save-btn').addEventListener('click', saveKifuManual);
  $('bd-kifu-btn').addEventListener('click', openKifuModal);
  $('bd-result-kifu').addEventListener('click', openKifuModal);
  $('bd-save-close').addEventListener('click', closeSaveModal);
  $('bd-save-modal').addEventListener('click', (ev) => { if (ev.target === $('bd-save-modal')) closeSaveModal(); });
  $('bd-save-list').addEventListener('click', (ev) => {
    const r = ev.target.closest('[data-resume-id]');
    if (r) { const s = loadSaves().find(x => x.id === r.dataset.resumeId); if (s) resumeSave(s); return; }
    const d = ev.target.closest('[data-del-save]');
    if (d) {
      deleteSaveById(d.dataset.delSave);
      const list = loadSaves();
      renderSaveList(list);
      refreshSaveUi();
      toast('저장된 판을 삭제했어요.');
      if (!list.length) closeSaveModal();
    }
  });
  $('bd-kifu-close').addEventListener('click', closeKifuModal);
  $('bd-kifu-modal').addEventListener('click', (ev) => { if (ev.target === $('bd-kifu-modal')) closeKifuModal(); });
  $('bd-kifu-list').addEventListener('click', (ev) => {
    const del = ev.target.closest('[data-kifu-del]');
    if (del) {
      persistKifu(loadKifu().filter(x => x.id !== del.dataset.kifuDel));
      renderKifuList();
      toast('기보를 삭제했어요.');
      return;
    }
    const sgf = ev.target.closest('[data-kifu-sgf]');
    if (sgf) { const rec = loadKifu().find(x => x.id === sgf.dataset.kifuSgf); if (rec) downloadSgf(rec); return; }
    const open = ev.target.closest('[data-kifu-open]');
    if (open) openKifuViewer(open.dataset.kifuOpen);
  });
  $('bd-kifu-clear-all').addEventListener('click', () => {
    if (!loadKifu().length) return;
    if (!confirm('저장된 기보를 모두 삭제할까요? 되돌릴 수 없어요.')) return;
    lsJson.del(kifuKey());
    renderKifuList();
    toast('기보를 모두 삭제했어요.');
  });
  $('bd-kv-first').addEventListener('click', () => { stopKvPlay(); kvGoto(0); });
  $('bd-kv-prev').addEventListener('click', () => { stopKvPlay(); kvStep(-1); });
  $('bd-kv-play').addEventListener('click', toggleKvPlay);
  $('bd-kv-next').addEventListener('click', () => { stopKvPlay(); kvStep(1); });
  $('bd-kv-last').addEventListener('click', () => { stopKvPlay(); kvGoto(KV.snaps.length - 1); });
  $('bd-kv-slider').addEventListener('input', (ev) => { stopKvPlay(); kvGoto(Number(ev.target.value)); });
  $('bd-kv-numbers').addEventListener('change', (ev) => { KV.numbers = ev.target.checked; drawKifuBoard(); });
  $('bd-kv-moves').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-kv-jump]');
    if (!b) return;
    stopKvPlay();
    kvGoto(Number(b.dataset.kvJump));
  });
  $('bd-kv-back').addEventListener('click', () => {
    stopKvPlay();
    KV.rec = null;
    renderKifuList();
    $('bd-kifu-view').hidden = true;
    $('bd-kifu-list-view').hidden = false;
  });
  $('bd-kv-sgf').addEventListener('click', () => { if (KV.rec) downloadSgf(KV.rec); });
  window.addEventListener('keydown', (ev) => {
    if ($('bd-kifu-modal').hidden) return;
    if (ev.key === 'Escape') { if (KV.rec) $('bd-kv-back').click(); else closeKifuModal(); return; }
    if (!KV.rec) return;
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); stopKvPlay(); kvStep(-1); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); stopKvPlay(); kvStep(1); }
    else if (ev.key === 'Home') { ev.preventDefault(); stopKvPlay(); kvGoto(0); }
    else if (ev.key === 'End') { ev.preventDefault(); stopKvPlay(); kvGoto(KV.snaps.length - 1); }
  });

  // 리사이즈
  if (window.ResizeObserver) {
    try { new ResizeObserver(() => { clampPan(canvasCssW()); requestDraw(); }).observe(canvas.parentElement); } catch { /* ignore */ }
  }
  window.addEventListener('resize', () => { clampPan(canvasCssW()); requestDraw(); if (!$('bd-kifu-modal').hidden) drawKifuBoard(); });

  // 탭/모드 초기화
  updateModeTabs();
  startNewGame();
  syncViewUi();
  syncConfirmBar();

  // 검증·디버그용 읽기 핸들 (화면 동작에는 영향 없음)
  window.__baduk__ = {
    state: S, engine: E,
    view: { zoomBy, resetZoom, applyZoom },
    geometry: {
      point: (idx) => {
        const r = canvas.getBoundingClientRect();
        const n = S.game ? S.game.size : S.size;
        const { margin, cell } = boardMetrics(r.width, n, S.showCoords);
        const bx = margin + (idx % n) * cell, by = margin + Math.floor(idx / n) * cell;
        return { x: r.left + S.panX + bx * S.zoom, y: r.top + S.panY + by * S.zoom, cell: cell * S.zoom, cssW: r.width };
      },
      metrics: () => {
        const r = canvas.getBoundingClientRect();
        const n = S.game ? S.game.size : S.size;
        const { margin, cell } = boardMetrics(r.width, n, S.showCoords);
        return { n, cssW: r.width, margin, cell, zoom: S.zoom, panX: S.panX, panY: S.panY };
      }
    }
  };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

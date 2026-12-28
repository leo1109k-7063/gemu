// =========================================================
// 체스 기보 저장 · 복기(내 기보) — 2026-12-29
//  · chess.html · chess-2.html 공용 모듈 (계정별 localStorage, 최대 50판)
//  · 종국 시 자동 저장 / 진행 중 수동 저장 / PGN·SAN 수순 / 복기 뷰어
// =========================================================

const KIFU_LIMIT = 50;
let E = null;
let showToast = () => {};
let modalReady = false;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = (n) => String(n).padStart(2, '0');

const REASON_TEXT = {
  checkmate: '체크메이트', stalemate: '스테일메이트', insufficient: '기물 부족',
  repetition: '같은 모양 3회 반복', fifty: '50수 규칙', resign: '기권',
  agreed: '무승부 합의', left: '상대가 나갔어요', timeout: '상대 연결이 끊겼어요'
};
const GLYPH = { 1: '♟', 2: '♞', 3: '♝', 4: '♜', 5: '♛', 6: '♚' };

/* ---------- 저장소 ---------- */
function owner() {
  try {
    const p = JSON.parse(localStorage.getItem('arcade-profile') || 'null');
    const n = String(p?.nickname || '').trim().toLowerCase();
    if (n) return `user:${n}`;
  } catch { /* ignore */ }
  return 'guest';
}
const keyOf = (o) => `gemu-chess-kifu-v1:${o}`;
function loadList() {
  try {
    const a = JSON.parse(localStorage.getItem(keyOf(owner())) || '[]');
    return Array.isArray(a) ? a.filter((x) => x && x.id && Array.isArray(x.moves)) : [];
  } catch { return []; }
}
function persist(list) {
  try { localStorage.setItem(keyOf(owner()), JSON.stringify(list.slice(0, KIFU_LIMIT))); return true; }
  catch { return false; }
}
function upsert(rec) {
  const list = loadList().filter((x) => x.id !== rec.id);
  list.push(rec);
  list.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  return persist(list);
}
function newId() {
  return `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
function fmtStamp(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/* ---------- 기록 만들기 ---------- */
function levelText(level) {
  const lv = Math.max(1, Math.min(10, Math.round(Number(level) / 100) || 1));
  return `${lv}단계(${Number(level) || lv * 100} HElo)`;
}
export function modeLine(rec) {
  if (rec.mode === 'ai') return `🤖 AI ${Math.round(Number(rec.level) / 100) || 1}단계 · 내 색 ${rec.myColor === 0 ? '백 ⬜' : '흑 ⬛'}`;
  if (rec.mode === 'local') return '👥 로컬 2인 대전';
  const p = rec.players || {};
  return `🌐 온라인 · 백 ${p.white || '백'} vs 흑 ${p.black || '흑'}`;
}
function outcome(rec) {
  if (rec.status !== 'finished' || !rec.result) return { cls: 'ing', label: '⏸ 진행 중' };
  const r = rec.result;
  if (r.winnerColor === null || r.winnerColor === undefined) return { cls: 'draw', label: '🤝 무승부' };
  if (rec.mode === 'local') return { cls: r.winnerColor === 0 ? 'white' : 'black', label: (r.winnerColor === 0 ? '백' : '흑') + ' 승' };
  return r.myOutcome === 'win' ? { cls: 'win', label: '🏆 승리' } : { cls: 'lose', label: '😢 패배' };
}
export function summary(rec) {
  const out = outcome(rec);
  const r = rec.result;
  return `${rec.moves.length}수 · ${out.label}${r?.reasonText ? ` (${r.reasonText})` : ''}`;
}

export function saveFromGame(G, meta = {}, { finished = false } = {}) {
  if (!E || !G || !Array.isArray(G.hist) || !G.hist.length) return null;
  if (!G.kifuGid) G.kifuGid = newId();
  const mode = meta.mode || G.mode || 'ai';
  const level = mode === 'ai' ? Number(meta.level ?? G.level) : null;
  const myColor = mode === 'local' ? null : Number(meta.myColor ?? G.myColor);
  const myName = String(meta.myName || (mode === 'online' ? G.online?.myName : '') || '나').slice(0, 24);
  let players;
  if (mode === 'ai') {
    const ai = `AI ${Math.max(1, Math.min(10, Math.round(level / 100) || 1))}단계`;
    players = myColor === 0 ? { white: myName, black: ai } : { white: ai, black: myName };
  } else if (mode === 'local') {
    players = { white: '플레이어 1', black: '플레이어 2' };
  } else {
    const opp = String(meta.oppName || G.online?.oppName || '상대').slice(0, 24);
    players = myColor === 0 ? { white: myName, black: opp } : { white: opp, black: myName };
  }
  const isFin = finished && G.result && Number.isInteger(G.result.winner);
  let result = null;
  if (isFin) {
    const w = G.result.winner;               // -1 무승부 · 0 백 승 · 1 흑 승
    const reason = G.result.reason || '';
    const reasonText = REASON_TEXT[reason] || reason;
    const winnerColor = w === -1 ? null : w;
    let head;
    if (w === -1) head = '무승부';
    else if (mode === 'local') head = `${w === 0 ? '백' : '흑'} 승리`;
    else head = w === myColor ? '승리' : '패배';
    const myOutcome = mode === 'local' || w === -1 ? (w === -1 ? 'draw' : null) : (w === myColor ? 'win' : 'lose');
    result = {
      winnerColor, winner: winnerColor === null ? 'draw' : (winnerColor === 0 ? 'white' : 'black'),
      reason, reasonText, head, myOutcome,
      text: reasonText ? `${head} — ${reasonText}` : head
    };
  }
  const rec = {
    v: 1, id: G.kifuGid, savedAt: new Date().toISOString(),
    mode, level, myColor, players,
    status: isFin ? 'finished' : 'playing',
    moveCount: G.hist.length,
    moves: G.hist.slice(),
    sans: (G.sans || []).slice(),
    initialFen: E.START_FEN,
    result
  };
  const ok = upsert(rec);
  if (!ok) return null;
  if (KV.open && !$('ck-list-view').hidden) renderList();
  return rec;
}

/* ---------- PGN ---------- */
export function toPgn(rec) {
  const d = new Date(rec.savedAt);
  const date = Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
  const res = rec.status !== 'finished' || !rec.result ? '*'
    : rec.result.winner === 'draw' ? '1/2-1/2' : rec.result.winner === 'white' ? '1-0' : '0-1';
  const ev = rec.mode === 'ai' ? `gemu 체스 · AI ${Math.round(Number(rec.level) / 100) || 1}단계`
    : rec.mode === 'local' ? 'gemu 체스 · 로컬 2인' : 'gemu 체스 · 온라인';
  const q = (s) => String(s ?? '').replace(/"/g, '\\"');
  const headers = [
    ['Event', ev], ['Site', 'gemu'], ['Date', date],
    ['White', rec.players?.white || '백'], ['Black', rec.players?.black || '흑'], ['Result', res]
  ];
  let body = '';
  const sans = rec.sans || [];
  for (let i = 0; i < sans.length; i += 2) {
    body += `${i / 2 + 1}. ${sans[i]}${sans[i + 1] ? ' ' + sans[i + 1] : ''} `;
  }
  body += res;
  const lines = [];
  let line = '';
  for (const tok of body.trim().split(/\s+/)) {
    if ((line + ' ' + tok).trim().length > 80) { lines.push(line.trim()); line = tok; }
    else line += ' ' + tok;
  }
  if (line.trim()) lines.push(line.trim());
  return headers.map(([k, v]) => `[${k} "${q(v)}"]`).join('\n') + '\n\n' + lines.join('\n') + '\n';
}

/* ---------- 복기 뷰어 ---------- */
const KV = { rec: null, states: [], idx: 0, timer: null, open: false };
const $ = (id) => document.getElementById(id);

function replay(rec) {
  const pos = new E.Position();
  pos.setFen(rec.initialFen || E.START_FEN);
  const snap = (last) => ({ board: pos.b.slice(), last: last || null, check: pos.inCheck() ? pos.king[pos.turn] : -1 });
  const states = [snap(null)];
  for (const uci of rec.moves || []) {
    let m = 0;
    try { m = pos.moveFromUci(uci); } catch { m = 0; }
    if (!m) break;
    const from = m & 127, to = (m >> 7) & 127;
    pos.make(m);
    states.push(snap([from, to]));
  }
  return states;
}

function boardSvg(state) {
  const S = 80;
  let s = `<svg viewBox="0 0 640 648" class="ck-svg" role="img" aria-label="체스 기보판">`;
  for (let r = 7; r >= 0; r--) {
    for (let f = 0; f < 8; f++) {
      const dark = ((r + f) & 1) === 0;
      s += `<rect x="${f * S}" y="${(7 - r) * S}" width="${S}" height="${S}" class="${dark ? 'ck-dk' : 'ck-lt'}"/>`;
    }
  }
  if (state.last) {
    for (const sq of state.last) {
      const f = sq & 7, r = sq >> 4;
      s += `<rect x="${f * S}" y="${(7 - r) * S}" width="${S}" height="${S}" class="ck-last"/>`;
    }
  }
  if (state.check >= 0) {
    const sq = state.check, f = sq & 7, r = sq >> 4;
    s += `<rect x="${f * S}" y="${(7 - r) * S}" width="${S}" height="${S}" class="ck-chk"/>`;
  }
  for (let f = 0; f < 8; f++) s += `<text x="${f * S + S / 2}" y="642" class="ck-coord">${'abcdefgh'[f]}</text>`;
  for (let r = 0; r < 8; r++) s += `<text x="10" y="${(7 - r) * S + 20}" class="ck-coord">${r + 1}</text>`;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = state.board[r * 16 + f];
      if (!p) continue;
      const t = p & 7, black = (p >> 3) ? 1 : 0;
      s += `<text x="${f * S + S / 2}" y="${(7 - r) * S + S / 2 + 3}" text-anchor="middle" dominant-baseline="central" class="ck-pc ${black ? 'b' : 'w'}">${GLYPH[t] || ''}</text>`;
    }
  }
  return s + '</svg>';
}

function infoHtml(rec) {
  const out = outcome(rec);
  const r = rec.result;
  return `<div class="ck-info-top"><span class="ck-badge ${out.cls}">${esc(out.label)}</span><b>${esc(modeLine(rec))}</b></div>
    <span class="ck-meta-line">${esc(fmtStamp(rec.savedAt))} · 총 ${rec.moves.length}수 · 백 ${esc(rec.players?.white || '백')} vs 흑 ${esc(rec.players?.black || '흑')}</span>
    ${r?.text ? `<span class="ck-result-line">${esc(r.text)}</span>` : ''}`;
}

function ensureModal() {
  if (modalReady) return;
  modalReady = true;
  const wrap = document.createElement('div');
  wrap.id = 'cx-kifu-modal';
  wrap.className = 'ck-backdrop';
  wrap.hidden = true;
  wrap.innerHTML = `
    <div class="ck-card" role="dialog" aria-modal="true" aria-labelledby="ck-title">
      <div class="ck-head">
        <h2 id="ck-title">📜 내 기보</h2>
        <button type="button" class="ck-x" id="ck-close">닫기</button>
      </div>
      <div id="ck-list-view">
        <div class="ck-toolbar">
          <span id="ck-count" class="ck-count"></span>
          <button type="button" class="ck-mini is-danger" id="ck-clear-all">전체 삭제</button>
        </div>
        <div id="ck-list" class="ck-list"></div>
      </div>
      <div id="ck-view" hidden>
        <div class="ck-info" id="ck-info"></div>
        <div class="ck-board-wrap" id="ck-board"></div>
        <div class="ck-nav">
          <button type="button" id="ck-first" aria-label="처음으로" title="처음">|&lt;</button>
          <button type="button" id="ck-prev" aria-label="이전 수" title="이전">&lt;</button>
          <button type="button" id="ck-play" aria-label="자동 재생" aria-pressed="false" title="자동 재생">▶</button>
          <button type="button" id="ck-next" aria-label="다음 수" title="다음">&gt;</button>
          <button type="button" id="ck-last" aria-label="끝으로" title="끝">&gt;|</button>
        </div>
        <div class="ck-meta">
          <span id="ck-counter">0 / 0수</span>
          <span id="ck-lastmove"></span>
        </div>
        <input type="range" id="ck-slider" class="ck-slider" min="0" max="0" value="0" aria-label="수순 슬라이더">
        <div class="ck-tools">
          <button type="button" class="ck-mini" id="ck-pgn-copy">PGN 복사</button>
          <button type="button" class="ck-mini" id="ck-pgn-dl">PGN 저장</button>
          <button type="button" class="ck-mini" id="ck-back">← 목록</button>
        </div>
        <div id="ck-moves" class="ck-moves" aria-label="수순 목록"></div>
      </div>
    </div>`;
  document.body.appendChild(wrap);

  $('ck-close').addEventListener('click', closeModal);
  wrap.addEventListener('click', (ev) => { if (ev.target === wrap) closeModal(); });
  $('ck-clear-all').addEventListener('click', () => {
    if (!loadList().length) return;
    if (!confirm('저장된 체스 기보를 모두 삭제할까요? 되돌릴 수 없어요.')) return;
    try { localStorage.removeItem(keyOf(owner())); } catch { /* ignore */ }
    renderList();
    showToast('체스 기보를 모두 삭제했어요.');
  });
  $('ck-list').addEventListener('click', (ev) => {
    const del = ev.target.closest('[data-ck-del]');
    if (del) {
      persist(loadList().filter((x) => x.id !== del.dataset.ckDel));
      renderList();
      showToast('기보를 삭제했어요.');
      return;
    }
    const pgn = ev.target.closest('[data-ck-pgn]');
    if (pgn) {
      const rec = loadList().find((x) => x.id === pgn.dataset.ckPgn);
      if (rec) copyPgn(rec);
      return;
    }
    const op = ev.target.closest('[data-ck-open]');
    if (op) openViewer(op.dataset.ckOpen);
  });
  $('ck-first').addEventListener('click', () => { stopPlay(); goto(0); });
  $('ck-prev').addEventListener('click', () => { stopPlay(); step(-1); });
  $('ck-play').addEventListener('click', togglePlay);
  $('ck-next').addEventListener('click', () => { stopPlay(); step(1); });
  $('ck-last').addEventListener('click', () => { stopPlay(); goto(KV.states.length - 1); });
  $('ck-slider').addEventListener('input', (ev) => { stopPlay(); goto(Number(ev.target.value)); });
  $('ck-back').addEventListener('click', backToList);
  $('ck-pgn-copy').addEventListener('click', () => { if (KV.rec) copyPgn(KV.rec); });
  $('ck-pgn-dl').addEventListener('click', () => { if (KV.rec) downloadPgn(KV.rec); });
  $('ck-moves').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-ck-ply]');
    if (!b) return;
    stopPlay();
    goto(Number(b.dataset.ckPly));
  });
  window.addEventListener('keydown', (ev) => {
    if (!KV.open) return;
    if (ev.key === 'Escape') { if (KV.rec) backToList(); else closeModal(); return; }
    if (!KV.rec) return;
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); stopPlay(); step(-1); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); stopPlay(); step(1); }
    else if (ev.key === 'Home') { ev.preventDefault(); stopPlay(); goto(0); }
    else if (ev.key === 'End') { ev.preventDefault(); stopPlay(); goto(KV.states.length - 1); }
  });
}

export function initChessKifu({ engine, toast } = {}) {
  E = engine;
  if (typeof toast === 'function') showToast = toast;
  ensureModal();
}

export function openChessKifu() {
  if (!modalReady) ensureModal();
  stopPlay();
  KV.rec = null;
  KV.states = [];
  KV.idx = 0;
  KV.open = true;
  renderList();
  $('ck-list-view').hidden = false;
  $('ck-view').hidden = true;
  $('cx-kifu-modal').hidden = false;
}
function closeModal() {
  stopPlay();
  const m = $('cx-kifu-modal');
  if (m) m.hidden = true;
  KV.open = false;
  KV.rec = null;
}
function backToList() {
  stopPlay();
  KV.rec = null;
  renderList();
  $('ck-view').hidden = true;
  $('ck-list-view').hidden = false;
}

function renderList() {
  const list = loadList();
  const box = $('ck-list');
  if (!box) return;
  $('ck-count').textContent = list.length ? `총 ${list.length}판 (최근 ${KIFU_LIMIT}판 보관)` : '';
  $('ck-clear-all').disabled = !list.length;
  if (!list.length) {
    box.innerHTML = '<p class="ck-empty">아직 저장된 기보가 없어요.<br>대국이 끝나면 자동으로 기보가 저장되고, 진행 중에도 📜 기보 저장으로 남길 수 있어요.</p>';
    return;
  }
  box.innerHTML = list.map((rec) => {
    const out = outcome(rec);
    const resTxt = rec.result?.text ? `<span class="ck-result-line">${esc(rec.result.text)}</span>` : '';
    return `<div class="ck-item">
      <button type="button" class="ck-item-main" data-ck-open="${esc(rec.id)}">
        <span class="ck-badge ${out.cls}">${esc(out.label)}</span>
        <b>${esc(modeLine(rec))}</b>
        <span class="ck-meta-line">${esc(fmtStamp(rec.savedAt))} · ${rec.moves.length}수 · 백 ${esc(rec.players?.white || '백')} vs 흑 ${esc(rec.players?.black || '흑')}</span>
        ${resTxt}
      </button>
      <div class="ck-item-actions">
        <button type="button" class="ck-mini" data-ck-open="${esc(rec.id)}">복기</button>
        <button type="button" class="ck-mini" data-ck-pgn="${esc(rec.id)}">PGN</button>
        <button type="button" class="ck-mini is-danger" data-ck-del="${esc(rec.id)}">삭제</button>
      </div>
    </div>`;
  }).join('');
}

function openViewer(id) {
  const rec = loadList().find((x) => x.id === id);
  if (!rec) { showToast('기보를 찾지 못했어요.'); renderList(); return; }
  stopPlay();
  KV.rec = rec;
  KV.states = replay(rec);
  KV.idx = 0;
  $('ck-list-view').hidden = true;
  $('ck-view').hidden = false;
  $('ck-info').innerHTML = infoHtml(rec);
  const slider = $('ck-slider');
  slider.min = '0';
  slider.max = String(Math.max(0, KV.states.length - 1));
  slider.value = '0';
  renderMoveTable();
  updateViewer();
}

function renderMoveTable() {
  const rec = KV.rec;
  const box = $('ck-moves');
  if (!rec) { box.innerHTML = ''; return; }
  const sans = rec.sans || [];
  let html = '';
  for (let i = 0; i < sans.length; i += 2) {
    html += `<div class="ck-mv-row"><span class="ck-mv-n">${i / 2 + 1}.</span>` +
      `<button type="button" class="ck-mv" data-ck-ply="${i + 1}">${esc(sans[i])}</button>` +
      (sans[i + 1] ? `<button type="button" class="ck-mv" data-ck-ply="${i + 2}">${esc(sans[i + 1])}</button>` : '<span class="ck-mv-ph"></span>') +
      '</div>';
  }
  box.innerHTML = html || '<p class="ck-empty">수순이 없어요.</p>';
  box.scrollTop = 0;
}

function updateViewer() {
  const rec = KV.rec;
  if (!rec) return;
  const N = KV.states.length - 1;
  KV.idx = Math.max(0, Math.min(N, KV.idx));
  const st = KV.states[KV.idx];
  $('ck-slider').value = String(KV.idx);
  $('ck-counter').textContent = `${KV.idx} / ${N}수`;
  const lastSan = KV.idx > 0 ? (rec.sans || [])[KV.idx - 1] : '';
  const moveNo = Math.ceil(KV.idx / 2);
  const colorTxt = KV.idx % 2 === 1 ? '백' : '흑';
  $('ck-lastmove').textContent = KV.idx === 0 ? '시작 국면' : `${KV.idx}수 ${colorTxt} ${lastSan}${st.check >= 0 ? ' · 체크!' : ''}`;
  $('ck-board').innerHTML = boardSvg(st);
  const btns = $('ck-moves').querySelectorAll('.ck-mv');
  btns.forEach((b) => {
    const on = Number(b.dataset.ckPly) === KV.idx;
    b.classList.toggle('is-current', on);
    if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  const cur = $('ck-moves').querySelector('.ck-mv.is-current');
  if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function goto(i) { if (!KV.rec) return; KV.idx = i; updateViewer(); }
function step(d) { if (!KV.rec) return; KV.idx += d; updateViewer(); }
function stopPlay() {
  if (KV.timer) { clearInterval(KV.timer); KV.timer = null; }
  const b = $('ck-play');
  if (b) { b.textContent = '▶'; b.setAttribute('aria-pressed', 'false'); }
}
function togglePlay() {
  if (!KV.rec) return;
  if (KV.timer) { stopPlay(); return; }
  const N = KV.states.length - 1;
  if (N <= 0) return;
  if (KV.idx >= N) KV.idx = 0;
  const b = $('ck-play');
  b.textContent = '⏸';
  b.setAttribute('aria-pressed', 'true');
  updateViewer();
  KV.timer = setInterval(() => {
    if (!KV.rec || KV.idx >= KV.states.length - 1) { stopPlay(); return; }
    KV.idx++;
    updateViewer();
  }, 650);
}

async function copyPgn(rec) {
  const text = toPgn(rec);
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; }
  catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch { ok = false; }
  }
  showToast(ok ? '📋 PGN을 클립보드에 복사했어요.' : 'PGN 복사에 실패했어요.');
}
function downloadPgn(rec) {
  try {
    const blob = new Blob([toPgn(rec)], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const d = new Date(rec.savedAt);
    const stamp = Number.isNaN(d.getTime()) ? 'game' : `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `gemu-chess-${stamp}-${String(rec.id).slice(-6)}.pgn`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('📜 PGN 파일을 내려받았어요.');
  } catch { showToast('PGN을 저장하지 못했어요.'); }
}

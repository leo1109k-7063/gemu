// ✨ 다루 AI 챗봇 — 알림·채팅 탭 고정 카드 + 대화 화면 (?v=20261231gemini4)
// · 대상: 로그인한 모든 회원(일반·교사·개발자·테스터) — 편지(letters_enabled) 설정과 무관하게 이 모듈 자체는 열려 있다.
// · 대화 내역(N04): 계정별 DB(새 Supabase daru_chat_messages, Edge Function action 'history'/'clear')가 원본.
//   - 열릴 때·계정이 바뀔 때 history API 로 최근 100개를 불러오고, 브라우저 localStorage(gemu-gemini-chat-v1)는
//     같은 로그인 토큰 지문(acct)일 때만 쓰는 빠른 캐시로만 둔다(다른 계정 캐시가 섞이지 않게).
//   - '대화 비우기'(휴지통)를 누르면 이 계정의 DB 기록도 함께 지운다.
// · 서버: 새 Supabase(@EW-PRANK) Edge Function `gemini-chat` (assets/js/gemini-config.js?v=20261231gemini4 의 GEMINI_CHAT_ENDPOINT)
//   - 주소가 비어 있으면 "다루 서버 연결 준비 중" 안내만 깔끔하게 표시(오류 없음).
//   - 인증: 본 서버 gemu_split_bridge_issue(scope 'gemini') 브리지 토큰을 먼저 시도하고, 안 되면 v1 은행 토큰(p_token)으로 폴백.
// · 모델 선택(서버 주도 · 전체 공개 대비): history 응답의 allowed_models / catalog_info 로만 UI 를 그린다.
//   - 일반 회원(allowed_models.length <= 1): 모델 버튼·패널·응답 모델 칩 전부 숨김(기존 화면 변화 0).
//   - 개발자(allowed_models.length >= 2): 헤더의 모델 버튼을 누르면 채팅 모델(A · 한도 배지·현재 선택 체크) +
//     기타 무료 모델(B · 접이식 참고) + 무료 미지원(C · 접이식) 패널이 열린다. 선택은 계정 지문별 localStorage 에 기억.
//   - 전송 시 선택 모델을 `model` 로 전달. 403 MODEL_FORBIDDEN 이면 기본 모델로 안전 리셋 + 안내 토스트 후 자동 재시도.
//   - 응답 버블 메타 줄에 실제 사용된 모델 칩(예: 헬륨, 수소, 3.8 Flash, 폴백 시 헬륨 → 3.5 Lite) 표시(개발자 화면만).
// · 첨부(유저 → 다루):
//   - 이미지(PNG/JPG/WEBP): 캔버스로 최대 1024px 리사이즈 + JPEG 압축 → base64 inline_data. 미리보기 썸네일 + 삭제 ✕.
//   - 텍스트/코드/CSV/JSON/MD/HTML/SQL/TXT: FileReader 로 읽어(≤200KB) 프롬프트에 [첨부 파일: 이름] 블록으로 첨부.
//   - PDF(≤2MB, 1개): base64 inline_data(application/pdf).
//   - 서버 기록에는 이미지 base64 원본을 저장하지 않고 첨부 메타(이름·종류·크기·작은 썸네일)만 남긴다.
// · 다운로드( 다루 → 유저): 응답의 전용 구분자 블록(<<<DARU_FILE:파일명>>> … <<<END_DARU_FILE>>>)을 파싱해
//   📎 파일명 · 크기 · 저장 카드로 변환(구분자·메타 문구는 화면에 절대 노출하지 않음). 예전 ```file: 블록도 하위 호환으로 지원.
//   · 본문에 구분자 없이 나온 생 <svg …>…</svg> · <!doctype html>…</html> · ```svg · ```html 도
//     자동으로 drawing.svg / page.html(다수면 -2, -3) 파일 카드로 추출하고 생 태그 텍스트는 본문에서 완전히 지운다.
//   .svg 는 인라인 미리보기 + SVG 저장 · PNG 저장 버튼.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { GEMINI_CHAT_ENDPOINT, GEMINI_CHAT_ANON_KEY, GEMINI_CHAT_BRIDGE_ENABLED } from '../gemini-config.js?v=20261231gemini4';

const $ = id => document.getElementById(id);
const STORAGE_KEY = 'gemu-gemini-chat-v1';
const MODEL_STORE_KEY = 'gemu-gemini-model-v1';
const RPC_BASE = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/`;

const MAX_HISTORY = 60;
const MAX_DB_HISTORY = 100;
const MAX_TURNS = 20;
const MAX_INPUT_CHARS = 8000;
const MAX_IMAGES = 3;
const MAX_PDFS = 1;
const MAX_ATTACHMENTS = 5;
const TEXT_MAX_BYTES = 200 * 1024;
const PDF_MAX_BYTES = 2 * 1024 * 1024;
const IMAGE_MAX_SIDE = 1024;
const THUMB_MAX_SIDE = 240;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const TEXT_EXT = ['txt', 'md', 'csv', 'json', 'html', 'htm', 'sql', 'js', 'mjs', 'ts', 'css', 'py', 'xml', 'yml', 'yaml', 'log', 'ini', 'toml', 'sh', 'bat'];
const MIME_BY_EXT = {
  csv: 'text/csv;charset=utf-8', txt: 'text/plain;charset=utf-8', md: 'text/markdown;charset=utf-8',
  json: 'application/json;charset=utf-8', html: 'text/html;charset=utf-8', htm: 'text/html;charset=utf-8',
  css: 'text/css;charset=utf-8', js: 'text/javascript;charset=utf-8', mjs: 'text/javascript;charset=utf-8',
  sql: 'application/sql;charset=utf-8', svg: 'image/svg+xml;charset=utf-8', xml: 'application/xml;charset=utf-8',
  py: 'text/x-python;charset=utf-8', yml: 'text/yaml;charset=utf-8', yaml: 'text/yaml;charset=utf-8'
};

const EDGE_ERRORS = {
  AUTH_REQUIRED: '로그인이 만료되었어요. 홈에서 다시 로그인해 주세요.',
  BRIDGE_TOKEN_INVALID: '인증에 실패했어요. 다시 시도해 주세요.',
  BRIDGE_TOKEN_EXPIRED: '인증이 만료되었어요. 다시 시도해 주세요.',
  BRIDGE_SCOPE_INVALID: '다루용 인증이 아니에요. 다시 시도해 주세요.',
  BRIDGE_SECRET_NOT_CONFIGURED: '다루 서버 연결 준비 중이에요. 잠시 후 다시 시도해 주세요.',
  MAIN_SERVER_NOT_CONFIGURED: '다루 서버 연결 준비 중이에요. 잠시 후 다시 시도해 주세요.',
  RATE_LIMITED: '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.',
  NOT_CONFIGURED: '다루 서버 연결 준비 중이에요. 잠시 후 다시 시도해 주세요.',
  UPSTREAM_FAILED: '다루가 대답을 만들지 못했어요. 잠시 후 다시 시도해 주세요.',
  UPSTREAM_AUTH_FAILED: '다루 서버 설정에 문제가 있어요. 잠시 후 다시 시도해 주세요.',
  UPSTREAM_BAD_REQUEST: '이 요청은 처리하지 못했어요. 첨부나 입력을 확인해 주세요.',
  INPUT_TOO_LONG: '메시지가 너무 길어요. 줄여서 다시 보내 주세요.',
  TOO_MANY_ATTACHMENTS: '첨부가 너무 많아요. 개수를 줄여 주세요.',
  ATTACHMENT_TOO_LARGE: '첨부 용량이 너무 커요. 줄여서 다시 보내 주세요.',
  BAD_ATTACHMENT: '첨부 형식이 올바르지 않아요.',
  PAYLOAD_TOO_LARGE: '첨부 용량이 너무 커요. 줄여서 다시 보내 주세요.',
  BAD_MODEL: '선택할 수 없는 모델이에요. 다른 모델을 골라 주세요.',
  MODEL_FORBIDDEN: '이 모델은 지금 계정에서 사용할 수 없어요. 기본 모델로 바꿨어요.',
  BAD_REQUEST: '보낼 내용을 확인해 주세요.'
};

const state = {
  bound: false,
  busy: false,
  messages: [],
  attachments: [],
  bridge: { token: '', exp: 0, blockedUntil: 0 },
  blobUrls: [],
  statusTimer: null,
  saveWarned: false,
  getBankToken: null,
  isMobile: null,
  acct: '',
  historyBusy: false,
  accountListener: false,
  models: [],
  modelShorts: {},
  defaultModel: '',
  catalogModels: [],
  catalogInfo: null,
  isDeveloper: false,
  selectedModel: '',
  modelPanelOpen: false
};

/* ---------- 공통 도우미 ---------- */
function uid() {
  try { return crypto.randomUUID(); } catch { return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
}

function fmtSize(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function byteLength(text) {
  try { return new Blob([String(text || '')]).size; } catch { return String(text || '').length; }
}

function pad2(n) { return String(n).padStart(2, '0'); }

function fmtClock(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
    const get = t => parts.find(p => p.type === t)?.value || '';
    return `${get('hour')}:${get('minute')}`;
  } catch {
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
}

function resolveEndpoint() {
  try { if (typeof window !== 'undefined' && window.__GEMU_GEMINI_ENDPOINT__) return String(window.__GEMU_GEMINI_ENDPOINT__); } catch { /* 무시 */ }
  return String(GEMINI_CHAT_ENDPOINT || '').trim();
}

function isConfigured() { return !!resolveEndpoint(); }

function isMobile() {
  if (typeof state.isMobile === 'function') {
    try { return !!state.isMobile(); } catch { /* 아래 기본 판정 */ }
  }
  try { if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true; } catch { /* 무시 */ }
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

function setStatus(text, error = false, autoClearMs = 0) {
  const el = $('geminiStatus');
  if (state.statusTimer) { clearTimeout(state.statusTimer); state.statusTimer = null; }
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('error', !!error && !!text);
  if (text && autoClearMs > 0) {
    state.statusTimer = setTimeout(() => {
      state.statusTimer = null;
      if (el.textContent === text) { el.textContent = ''; el.classList.remove('error'); }
    }, autoClearMs);
  }
}

/* ---------- 모델 선택 (서버 주도 카탈로그 · 개발자 전용 · 전체 공개 대비) ---------- */
function loadModelPref() {
  try {
    const raw = localStorage.getItem(MODEL_STORE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.acct !== state.acct || typeof parsed.model !== 'string') return '';
    return parsed.model;
  } catch { return ''; }
}

function saveModelPref() {
  try {
    localStorage.setItem(MODEL_STORE_KEY, JSON.stringify({ acct: state.acct, model: state.selectedModel || '' }));
  } catch { /* 저장 실패는 무시 */ }
}

function modelShort(id) {
  return (state.modelShorts && state.modelShorts[id]) || id || '';
}

function modelChipText(m) {
  if (!m || !m.model) return '';
  const actual = modelShort(m.model);
  if (m.fallback && m.requested_model && m.requested_model !== m.model) return `${modelShort(m.requested_model)} → ${actual}`;
  return actual;
}

let modelToastTimer = null;
function showModelToast(text) {
  if (!text) return;
  let el = document.getElementById('gmModelToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'gmModelToast';
    el.className = 'chat-toast ok gm-model-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
  }
  el.textContent = text;
  el.hidden = false;
  if (modelToastTimer) clearTimeout(modelToastTimer);
  modelToastTimer = setTimeout(() => { el.hidden = true; modelToastTimer = null; }, 2400);
}

function makeQuotaBadges(quota) {
  const wrap = document.createElement('span');
  wrap.className = 'gm-model-quota';
  for (const part of String(quota || '').split('/').map(s => s.trim()).filter(Boolean)) {
    const b = document.createElement('span');
    b.className = 'gm-quota-badge';
    b.textContent = part;
    wrap.append(b);
  }
  return wrap;
}

function applyModelMeta(data) {
  if (!data || typeof data !== 'object') return;
  const allowed = Array.isArray(data.allowed_models)
    ? data.allowed_models.filter(m => m && typeof m.id === 'string').map(m => ({
        id: m.id,
        label: String(m.label || m.short || m.id),
        short: String(m.short || m.label || m.id),
        desc: String(m.desc || ''),
        quota: String(m.quota || ''),
        group: String(m.group || 'chat'),
        note: String(m.note || '')
      }))
    : [];
  state.models = allowed;
  state.isDeveloper = !!data.is_developer;
  state.defaultModel = (typeof data.default_model === 'string' && allowed.some(m => m.id === data.default_model))
    ? data.default_model
    : (allowed[0]?.id || '');
  const merged = {};
  for (const m of allowed) merged[m.id] = m.short;
  if (data.model_shorts && typeof data.model_shorts === 'object') {
    for (const k of Object.keys(data.model_shorts)) merged[k] = String(data.model_shorts[k]);
  }
  state.modelShorts = merged;
  const info = (data.catalog_info && typeof data.catalog_info === 'object') ? data.catalog_info : null;
  state.catalogInfo = info;
  state.catalogModels = (info && Array.isArray(info.models)) ? info.models.filter(m => m && typeof m.id === 'string') : allowed;
  const pref = loadModelPref();
  if (pref && allowed.some(m => m.id === pref)) state.selectedModel = pref;
  else if (!allowed.some(m => m.id === state.selectedModel)) state.selectedModel = state.defaultModel;
  renderModelPicker();
  if (state.modelPanelOpen) renderModelPanel();
}

function renderModelPicker() {
  const btn = $('geminiModelBtn');
  const show = state.models.length >= 2;
  const head = btn ? btn.closest('.gemini-conv-head') : null;
  if (head) head.classList.toggle('gm-has-model', show);
  if (!btn) return;
  btn.hidden = !show;
  if (!show) { closeModelPanel(); return; }
  const cur = state.models.find(m => m.id === state.selectedModel) || state.models[0];
  if (cur && state.selectedModel !== cur.id) state.selectedModel = cur.id;
  const label = $('geminiModelBtnLabel');
  if (label && cur) label.textContent = cur.short || cur.label;
  btn.title = cur ? `${cur.label}${cur.desc ? ' · ' + cur.desc : ''}` : '모델 선택';
}

function ensureModelPanel() {
  const host = $('geminiConv');
  if (!host) return null;
  let panel = $('geminiModelPanel');
  if (panel) return panel;
  if (!$('geminiModelBackdrop')) {
    const backdrop = document.createElement('div');
    backdrop.id = 'geminiModelBackdrop';
    backdrop.className = 'gm-model-backdrop';
    backdrop.hidden = true;
    backdrop.addEventListener('click', closeModelPanel);
    host.append(backdrop);
  }
  panel = document.createElement('div');
  panel.id = 'geminiModelPanel';
  panel.className = 'gm-model-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  panel.setAttribute('aria-label', '다루 모델 선택');
  panel.hidden = true;
  host.append(panel);
  return panel;
}

function buildModelFold(titleText, hintText, items) {
  const det = document.createElement('details');
  det.className = 'gm-model-fold';
  const sum = document.createElement('summary');
  const st = document.createElement('span');
  st.className = 'gm-model-fold-title';
  st.textContent = titleText;
  const cnt = document.createElement('span');
  cnt.className = 'gm-model-fold-count';
  cnt.textContent = String(items.length);
  sum.append(st, cnt);
  det.append(sum);
  if (hintText) {
    const h = document.createElement('p');
    h.className = 'gm-model-fold-hint';
    h.textContent = hintText;
    det.append(h);
  }
  const ul = document.createElement('ul');
  ul.className = 'gm-model-list gm-model-list-ref';
  for (const m of items) {
    const li = document.createElement('li');
    li.className = 'gm-model-ref';
    li.dataset.modelId = m.id;
    li.dataset.group = m.group || '';
    const nm = document.createElement('strong');
    nm.className = 'gm-model-item-name';
    nm.textContent = m.label || m.id;
    li.append(nm);
    const idEl = document.createElement('span');
    idEl.className = 'gm-model-item-id';
    idEl.textContent = m.id;
    li.append(idEl);
    if (m.quota) li.append(makeQuotaBadges(m.quota));
    const dTxt = [m.desc, m.note].filter(Boolean).join(' · ');
    if (dTxt) {
      const d = document.createElement('span');
      d.className = 'gm-model-item-desc';
      d.textContent = dTxt;
      li.append(d);
    }
    ul.append(li);
  }
  det.append(ul);
  return det;
}

function renderModelPanel() {
  const panel = ensureModelPanel();
  if (!panel) return;
  panel.replaceChildren();

  const head = document.createElement('div');
  head.className = 'gm-model-panel-head';
  const title = document.createElement('strong');
  title.textContent = '모델 선택';
  const sub = document.createElement('span');
  sub.className = 'gm-model-panel-sub';
  sub.textContent = state.isDeveloper ? '개발자 전용 · 전체 카탈로그' : '전체 카탈로그';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'gm-model-close';
  close.setAttribute('aria-label', '모델 선택 닫기');
  close.textContent = '✕';
  close.addEventListener('click', closeModelPanel);
  head.append(title, sub, close);
  panel.append(head);

  const body = document.createElement('div');
  body.className = 'gm-model-panel-body';

  // A그룹 — 채팅 모델(탭해서 즉시 전환 · 한도 배지 · 현재 선택 체크)
  const chatSec = document.createElement('section');
  chatSec.className = 'gm-model-section';
  const h4 = document.createElement('h4');
  h4.textContent = '채팅 모델';
  chatSec.append(h4);
  const listChat = document.createElement('ul');
  listChat.className = 'gm-model-list gm-model-list-chat';
  for (const m of state.models) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    const current = m.id === state.selectedModel;
    b.className = 'gm-model-item' + (current ? ' current' : '');
    b.dataset.modelId = m.id;
    b.dataset.group = 'chat';
    b.setAttribute('aria-pressed', current ? 'true' : 'false');
    const top = document.createElement('span');
    top.className = 'gm-model-item-top';
    const nm = document.createElement('strong');
    nm.className = 'gm-model-item-name';
    nm.textContent = m.label;
    const check = document.createElement('span');
    check.className = 'gm-model-check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = current ? '✓' : '';
    top.append(nm, check);
    b.append(top);
    const idEl = document.createElement('span');
    idEl.className = 'gm-model-item-id';
    idEl.textContent = m.id;
    b.append(idEl);
    if (m.quota) b.append(makeQuotaBadges(m.quota));
    const dTxt = [m.desc, m.note].filter(Boolean).join(' · ');
    if (dTxt) {
      const d = document.createElement('span');
      d.className = 'gm-model-item-desc';
      d.textContent = dTxt;
      b.append(d);
    }
    b.addEventListener('click', () => selectModel(m.id));
    li.append(b);
    listChat.append(li);
  }
  chatSec.append(listChat);
  body.append(chatSec);

  // B그룹(기타 무료 모델 참고) · C그룹(무료 미지원) — 접이식 참고 리스트
  const info = state.catalogInfo;
  const others = (state.catalogModels || []).filter(m => m.group === 'other');
  const unavail = (state.catalogModels || []).filter(m => m.group === 'unavailable');
  body.append(buildModelFold('기타 무료 모델 (참고)', '채팅 선택 비활성 · 한도와 용도 참고용', others));
  const cFold = buildModelFold('무료 미지원', '무료 티어 limit 0 · 참고용', unavail);
  if (info && Array.isArray(info.feature_limits) && info.feature_limits.length) {
    const fl = document.createElement('p');
    fl.className = 'gm-model-footnote';
    fl.textContent = '기능 제한: ' + info.feature_limits.join(' · ');
    cFold.append(fl);
  }
  body.append(cFold);
  panel.append(body);

  const foot = document.createElement('div');
  foot.className = 'gm-model-panel-foot';
  foot.append('프로젝트 단위 합산 · PT 자정 초기화 · 실시간 한도: ');
  const link = document.createElement('a');
  link.href = (info && info.rate_limit_url) ? info.rate_limit_url : 'https://aistudio.google.com/rate-limit';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'aistudio.google.com/rate-limit';
  foot.append(link);
  panel.append(foot);
}

function openModelPanel() {
  if (state.models.length < 2) return;
  const panel = ensureModelPanel();
  if (!panel) return;
  renderModelPanel();
  panel.hidden = false;
  const bd = $('geminiModelBackdrop');
  if (bd) bd.hidden = false;
  state.modelPanelOpen = true;
  const btn = $('geminiModelBtn');
  if (btn) btn.setAttribute('aria-expanded', 'true');
  try { panel.querySelector('.gm-model-item.current')?.scrollIntoView({ block: 'nearest' }); } catch { /* 무시 */ }
}

function closeModelPanel() {
  const panel = $('geminiModelPanel');
  if (panel) panel.hidden = true;
  const bd = $('geminiModelBackdrop');
  if (bd) bd.hidden = true;
  state.modelPanelOpen = false;
  const btn = $('geminiModelBtn');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function selectModel(id) {
  const cur = state.models.find(m => m.id === id);
  if (!cur) return;
  state.selectedModel = id;
  saveModelPref();
  renderModelPicker();
  closeModelPanel();
  showModelToast(`모델: ${cur.label}`);
}

function resetModelToDefault() {
  const def = (state.defaultModel && state.models.some(m => m.id === state.defaultModel)) ? state.defaultModel : (state.models[0]?.id || '');
  state.selectedModel = def;
  saveModelPref();
  renderModelPicker();
  if (state.modelPanelOpen) renderModelPanel();
}

/* ---------- localStorage 대화 내역(같은 로그인 토큰 지문일 때만 쓰는 빠른 캐시 · 원본은 계정 DB) ---------- */
function tokenFingerprint() {
  let token = '';
  try { token = state.getBankToken ? (state.getBankToken() || '') : ''; } catch { token = ''; }
  if (!token) return 'anon';
  let h = 5381;
  for (let i = 0; i < token.length; i++) h = ((h * 33) ^ token.charCodeAt(i)) >>> 0;
  return 't' + h.toString(16);
}

function messageFromDb(row) {
  const role = row && row.role === 'model' ? 'model' : 'user';
  const atts = row && Array.isArray(row.attachments) ? row.attachments : [];
  const at = row && typeof row.created_at === 'string' ? row.created_at : new Date().toISOString();
  const id = 'db' + (row && row.id != null ? row.id : uid());
  if (role === 'model') {
    const files = atts.filter(a => a && a.kind === 'file' && typeof a.name === 'string' && typeof a.content === 'string');
    let text = String(row.text || '');
    for (const f of files) {
      const body = f.content.replace(/<<<END_DARU_FILE>>>/g, '');
      text += (text ? '\n\n' : '') + `<<<DARU_FILE:${f.name}>>>\n${body}\n<<<END_DARU_FILE>>>`;
    }
    return { id, role, text, at, model: '', requested_model: '', fallback: false, attachments: [] };
  }
  const list = atts
    .filter(a => a && typeof a.name === 'string' && (a.kind === 'image' || a.kind === 'text' || a.kind === 'pdf'))
    .map(a => ({
      kind: a.kind, name: a.name, mime: a.mime || '', size: Number(a.size) || 0,
      width: Number(a.width) || undefined, height: Number(a.height) || undefined,
      thumb: typeof a.thumb === 'string' && a.thumb.startsWith('data:image/') ? a.thumb : ''
    }));
  return { id, role, text: String(row.text || ''), at, model: '', requested_model: '', fallback: false, attachments: list };
}

function loadHistory() {
  state.messages = [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    // 계정 지문이 다르면(다른 계정·비로그인) 이전 계정 캐시를 절대 섞지 않는다.
    if (!parsed || parsed.acct !== state.acct) return;
    const list = Array.isArray(parsed?.messages) ? parsed.messages : [];
    state.messages = list
      .filter(m => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
      .map(m => ({
        id: String(m.id || uid()),
        role: m.role,
        text: m.text.slice(0, 60000),
        at: typeof m.at === 'string' ? m.at : new Date().toISOString(),
        model: typeof m.model === 'string' ? m.model : '',
        requested_model: typeof m.requested_model === 'string' ? m.requested_model : '',
        fallback: m.fallback === true,
        attachments: Array.isArray(m.attachments)
          ? m.attachments
            .filter(a => a && typeof a.name === 'string' && (a.kind === 'image' || a.kind === 'text' || a.kind === 'pdf'))
            .map(a => ({ ...a }))
          : []
      }));
  } catch { state.messages = []; }
}

function saveHistory() {
  try {
    const list = state.messages.slice(-MAX_HISTORY).map(m => ({
      id: m.id, role: m.role, text: m.text, at: m.at, model: m.model || '',
      requested_model: m.requested_model || '', fallback: m.fallback === true,
      attachments: (m.attachments || []).map(a => ({
        kind: a.kind, name: a.name, mime: a.mime, size: a.size,
        width: a.width, height: a.height, thumb: a.thumb || '', data: a.data || '', text: a.text || ''
      }))
    }));
    // 용량 절약: 최근 사용자 메시지 3개에만 원본 data/text 를 남기고 오래된 첨부는 메타·썸네일만 보관
    let keep = 3;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].role !== 'user') continue;
      if (keep-- > 0) continue;
      for (const a of list[i].attachments) { delete a.data; delete a.text; }
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 2, acct: state.acct, messages: list }));
    } catch {
      for (const m of list) for (const a of m.attachments) { delete a.data; delete a.text; delete a.thumb; }
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 2, acct: state.acct, messages: list })); }
      catch {
        if (!state.saveWarned) {
          state.saveWarned = true;
          setStatus('브라우저 저장 공간이 부족해 이번 대화는 저장되지 않을 수 있어요.', true);
        }
      }
    }
  } catch { /* 저장 실패는 조용히 무시 */ }
}

/* ---------- 첨부 처리 ---------- */
function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('READ_FAILED'));
    reader.readAsDataURL(file);
  });
}

function readAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('READ_FAILED'));
    reader.readAsText(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
    img.src = src;
  });
}

function drawToJpeg(img, maxSide, quality) {
  const w0 = img.naturalWidth || img.width;
  const h0 = img.naturalHeight || img.height;
  if (!w0 || !h0) throw new Error('IMAGE_DECODE_FAILED');
  const scale = Math.min(1, maxSide / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
  ctx.fillStyle = '#ffffff'; // 투명 PNG → JPEG 흰 배경
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return { dataUrl: canvas.toDataURL('image/jpeg', quality), width: w, height: h };
}

async function processImage(file) {
  const dataUrl = await readAsDataURL(file);
  const img = await loadImage(dataUrl);
  const full = drawToJpeg(img, IMAGE_MAX_SIDE, 0.82);
  const thumb = drawToJpeg(img, THUMB_MAX_SIDE, 0.7);
  return {
    kind: 'image',
    name: file.name || 'image.jpg',
    mime: 'image/jpeg',
    originalMime: file.type || '',
    size: file.size,
    width: full.width,
    height: full.height,
    originalWidth: img.naturalWidth || 0,
    originalHeight: img.naturalHeight || 0,
    data: full.dataUrl.split(',')[1] || '',
    thumb: thumb.dataUrl
  };
}

async function addFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  setStatus('');
  for (const file of files) {
    if (state.attachments.length >= MAX_ATTACHMENTS) {
      setStatus(`첨부는 한 번에 ${MAX_ATTACHMENTS}개까지 보낼 수 있어요.`, true);
      break;
    }
    const type = (file.type || '').toLowerCase();
    const ext = (String(file.name || '').split('.').pop() || '').toLowerCase();
    try {
      if (IMAGE_TYPES.includes(type) || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
        if (state.attachments.filter(a => a.kind === 'image').length >= MAX_IMAGES) {
          setStatus(`이미지는 한 번에 ${MAX_IMAGES}장까지 보낼 수 있어요.`, true);
          continue;
        }
        const att = await processImage(file);
        state.attachments.push({ ...att, id: uid() });
      } else if (type === 'application/pdf' || ext === 'pdf') {
        if (state.attachments.filter(a => a.kind === 'pdf').length >= MAX_PDFS) {
          setStatus('PDF는 한 번에 1개까지 보낼 수 있어요.', true);
          continue;
        }
        if (file.size > PDF_MAX_BYTES) {
          setStatus('PDF는 2MB 이하만 보낼 수 있어요.', true);
          continue;
        }
        const dataUrl = await readAsDataURL(file);
        state.attachments.push({ id: uid(), kind: 'pdf', name: file.name || 'document.pdf', mime: 'application/pdf', size: file.size, data: dataUrl.split(',')[1] || '' });
      } else if (type.startsWith('text/') || type === 'application/json' || TEXT_EXT.includes(ext)) {
        if (file.size > TEXT_MAX_BYTES) {
          setStatus('텍스트 파일은 200KB 이하만 보낼 수 있어요.', true);
          continue;
        }
        const text = await readAsText(file);
        state.attachments.push({ id: uid(), kind: 'text', name: file.name || 'file.txt', mime: 'text/plain', size: file.size, text: text.slice(0, TEXT_MAX_BYTES) });
      } else {
        setStatus('이 파일은 보낼 수 없어요. 이미지(PNG/JPG/WEBP) · PDF(2MB 이하) · 텍스트·코드(200KB 이하)만 돼요.', true);
      }
    } catch {
      setStatus('파일을 읽지 못했어요. 다른 파일로 다시 시도해 주세요.', true);
    }
  }
  renderAttachPreview();
  updateComposerState();
}

function renderAttachPreview() {
  const box = $('geminiAttachPreview');
  if (!box) return;
  box.replaceChildren();
  if (!state.attachments.length) { box.hidden = true; return; }
  box.hidden = false;
  for (const att of state.attachments) {
    const chip = document.createElement('div');
    chip.className = 'gm-preview-chip';
    chip.dataset.attachId = att.id;
    chip.dataset.kind = att.kind;

    if (att.kind === 'image' && att.thumb) {
      const img = document.createElement('img');
      img.className = 'gm-preview-thumb';
      img.src = att.thumb;
      img.alt = att.name;
      chip.append(img);
    } else {
      const icon = document.createElement('span');
      icon.className = 'gm-preview-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = att.kind === 'pdf' ? '📕' : '📄';
      chip.append(icon);
    }

    const meta = document.createElement('span');
    meta.className = 'gm-preview-meta';
    const name = document.createElement('span');
    name.className = 'gm-preview-name';
    name.textContent = att.name;
    const size = document.createElement('span');
    size.className = 'gm-preview-size';
    if (att.kind === 'image') size.textContent = `${att.width}×${att.height} · JPEG ${fmtSize(att.data.length * 3 / 4)}`;
    else if (att.kind === 'pdf') size.textContent = `PDF · ${fmtSize(att.size)}`;
    else size.textContent = `텍스트 · ${fmtSize(att.size)}`;
    meta.append(name, size);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'gm-preview-remove';
    remove.setAttribute('aria-label', `${att.name} 첨부 삭제`);
    remove.title = '첨부 삭제';
    remove.textContent = '✕';
    remove.addEventListener('click', () => {
      state.attachments = state.attachments.filter(x => x.id !== att.id);
      renderAttachPreview();
      updateComposerState();
    });
    chip.append(meta, remove);
    box.append(chip);
  }
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'gm-preview-clear';
  clear.textContent = '모두 삭제';
  clear.addEventListener('click', () => {
    state.attachments = [];
    renderAttachPreview();
    updateComposerState();
  });
  box.append(clear);
}

/* ---------- 답변 파싱: <<<DARU_FILE:이름>>> … <<<END_DARU_FILE>>> → 파일 카드 · 일반 코드 블록 · 생 SVG/HTML 자동 감지 ----------
   · 전용 구분자 블록은 화면 텍스트에서 완전히 제거하고 파일 카드로만 보여 준다.
   · 예전 ```file:이름…``` 블록도 하위 호환으로 같은 카드가 된다.
   · 우선순위: (1) 전용 구분자 (2) 생 <svg>…</svg> / <!doctype html>…</html> / <html>…</html> (미닫힘 <svg 는 끝까지)
                 (3) 파일명 없는 ```svg / ```html 펜스 → 자동 drawing.svg / page.html (다수면 -2, -3).
   · 모델이 실수로 남긴 "텍스트로 추출"·"구분자" 같은 메타 문구와 구분자 잔여물은 숨긴다. */
const META_LEAK_RE = /(텍스트로\s*(?:추출|변환)|코드\s?블록(?:을|으로)?\s*(?:파일로)?\s*(?:변환|바꾸|저장)|구분자(?:를|로)?\s*(?:쓰|사용|넣|분리|기준)|DARU_FILE|첨부\s*파일로\s*변환|파일\s*블록(?:으로|을)\s*(?:변환|바꾸|담))/i;
const RAW_ASSET_RE = /<svg\b[\s\S]*?(?:<\/svg\s*>|$)|<!doctype\s+html\b[\s\S]*?(?:<\/html\s*>|$)|<html\b[\s\S]*?(?:<\/html\s*>|$)/i;

function stripMetaLeak(text) {
  let t = String(text || '');
  // 남아 있는 구분자 토막 제거(짝이 없는 종료 표시·조각 등)
  t = t.replace(/<<<\s*(?:END_)?DARU_FILE[^>]*>>>/g, '');
  const kept = [];
  for (const line of t.split('\n')) {
    if (META_LEAK_RE.test(line)) continue;
    kept.push(line);
  }
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function nextAutoName(kind, used) {
  const base = kind === 'html' ? 'page' : 'drawing';
  let n = 1;
  let name = base + '.' + kind;
  while (used.has(name.toLowerCase())) { n++; name = base + '-' + n + '.' + kind; }
  used.add(name.toLowerCase());
  return name;
}

function extractRawAssets(segment, used) {
  const out = [];
  const re = new RegExp(RAW_ASSET_RE.source, 'gi');
  let last = 0;
  let m;
  while ((m = re.exec(segment))) {
    if (m[0].length === 0) { re.lastIndex++; continue; }
    if (m.index > last) {
      const visible = stripMetaLeak(segment.slice(last, m.index));
      if (visible) out.push({ type: 'text', content: visible });
    }
    const raw = m[0].trim();
    if (raw) {
      const isSvg = /^<svg\b/i.test(raw);
      out.push({ type: 'file', name: nextAutoName(isSvg ? 'svg' : 'html', used), content: raw.replace(/\r\n/g, '\n') });
    }
    last = re.lastIndex;
  }
  if (last < segment.length) {
    const visible = stripMetaLeak(segment.slice(last));
    if (visible) out.push({ type: 'text', content: visible });
  }
  return out;
}

function parseReply(text) {
  const src = String(text || '').replace(/\r\n/g, '\n');
  const used = new Set();
  const preRe = /<<<DARU_FILE:([^>\n`]+)>>>/g;
  let pm;
  while ((pm = preRe.exec(src))) used.add(pm[1].trim().toLowerCase());

  const blocks = [];
  // 1) 완성된 전용 구분자 블록  2) (닫힘이 빠진) 마지막 구분자 블록  3) 코드 펜스(뒤 닫힘 없으면 끝까지)
  const re = /<<<DARU_FILE:([^>\n`]+)>>>\n?([\s\S]*?)(?:<<<END_DARU_FILE>>>|$)|```([^\n`]*)\n([\s\S]*?)(?:```|$)/g;
  let last = 0;
  let m;
  while ((m = re.exec(src))) {
    if (m.index > last) blocks.push(...extractRawAssets(src.slice(last, m.index), used));
    if (m[1] != null) {
      blocks.push({ type: 'file', name: m[1].trim(), content: m[2].replace(/\r\n/g, '\n') });
    } else {
      const header = (m[3] || '').trim();
      const content = m[4].replace(/\r\n/g, '\n');
      if (/^file:/i.test(header)) blocks.push({ type: 'file', name: header.replace(/^file:/i, '').trim(), content });
      else if (/^(svg|xml\+svg)$/i.test(header)) blocks.push({ type: 'file', name: nextAutoName('svg', used), content });
      else if (/^(x?html?|html5)$/i.test(header)) blocks.push({ type: 'file', name: nextAutoName('html', used), content });
      else blocks.push({ type: 'code', lang: header, content });
    }
    last = re.lastIndex;
  }
  if (last < src.length) blocks.push(...extractRawAssets(src.slice(last), used));
  return blocks.filter(b => b.type !== 'text' || b.content);
}

function safeFileName(name) {
  let n = String(name || 'file').trim().replace(/\\/g, '/').split('/').pop() || 'file';
  n = n.replace(/[\u0000-\u001f<>:"|?*]/g, '').replace(/\.\.+/g, '.').trim();
  if (!n || n === '.' || n === '..') n = 'file';
  return n.slice(0, 120);
}

function mimeFor(name) {
  const ext = (String(name).split('.').pop() || '').toLowerCase();
  return MIME_BY_EXT[ext] || 'text/plain;charset=utf-8';
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch { /* 무시 */ } }, 2500);
}

function svgDimensions(svgContent) {
  const vb = /viewBox\s*=\s*["']\s*[-\d.eE]+\s+[-\d.eE]+\s+([\d.eE]+)\s+([\d.eE]+)\s*["']/i.exec(svgContent);
  if (vb) return { w: Math.max(1, parseFloat(vb[1]) || 512), h: Math.max(1, parseFloat(vb[2]) || 512) };
  return { w: 512, h: 512 };
}

function svgToPngBlob(svgContent) {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const fallback = svgDimensions(svgContent);
        const w0 = img.naturalWidth || fallback.w;
        const h0 = img.naturalHeight || fallback.h;
        const scale = Math.min(1, 2048 / Math.max(w0, h0));
        const w = Math.max(1, Math.round(w0 * scale));
        const h = Math.max(1, Math.round(h0 * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) { URL.revokeObjectURL(url); reject(new Error('CANVAS_UNAVAILABLE')); return; }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        canvas.toBlob(b => b ? resolve(b) : reject(new Error('PNG_FAILED')), 'image/png');
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('SVG_DECODE_FAILED')); };
    img.src = url;
  });
}

function buildFileCard(block) {
  const name = safeFileName(block.name);
  const content = block.content;
  const ext = (name.split('.').pop() || '').toLowerCase();
  const isSvg = ext === 'svg';

  const card = document.createElement('div');
  card.className = 'gm-file-card' + (isSvg ? ' svg' : '');
  card.dataset.file = name;

  const head = document.createElement('div');
  head.className = 'gm-file-head';
  const icon = document.createElement('span');
  icon.className = 'gm-file-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = isSvg ? '🖼' : '📎';
  const info = document.createElement('span');
  info.className = 'gm-file-info';
  const nameEl = document.createElement('strong');
  nameEl.className = 'gm-file-name';
  nameEl.textContent = name;
  nameEl.title = name;
  const sizeEl = document.createElement('span');
  sizeEl.className = 'gm-file-size';
  sizeEl.textContent = `📎 ${fmtSize(byteLength(content))}`;
  info.append(nameEl, sizeEl);
  head.append(icon, info);
  card.append(head);

  if (isSvg) {
    const svgBlob = new Blob([content], { type: 'image/svg+xml;charset=utf-8' });
    const previewUrl = URL.createObjectURL(svgBlob);
    state.blobUrls.push(previewUrl);
    const preview = document.createElement('div');
    preview.className = 'gm-svg-preview';
    preview.dataset.svgPreview = name;
    const img = document.createElement('img');
    img.src = previewUrl;
    img.alt = `${name} 미리보기`;
    img.loading = 'lazy';
    preview.append(img);
    card.append(preview);
  }

  const actions = document.createElement('div');
  actions.className = 'gm-file-actions';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'gm-file-btn';
  saveBtn.dataset.action = 'save';
  saveBtn.textContent = isSvg ? '💾 SVG 저장' : '💾 저장';
  saveBtn.setAttribute('aria-label', `${name} 저장`);
  saveBtn.addEventListener('click', () => {
    triggerDownload(new Blob([content], { type: mimeFor(name) }), name);
    setStatus(`📎 ${name} 저장을 시작했어요.`, false, 3000);
  });
  actions.append(saveBtn);

  if (isSvg) {
    const pngBtn = document.createElement('button');
    pngBtn.type = 'button';
    pngBtn.className = 'gm-file-btn secondary';
    pngBtn.dataset.action = 'png';
    pngBtn.textContent = '🖼 PNG 저장';
    pngBtn.setAttribute('aria-label', `${name} PNG로 저장`);
    pngBtn.addEventListener('click', async () => {
      try {
        const blob = await svgToPngBlob(content);
        triggerDownload(blob, name.replace(/\.svg$/i, '') + '.png');
        setStatus('🖼 PNG 저장을 시작했어요.', false, 3000);
      } catch {
        setStatus('SVG를 PNG로 바꾸지 못했어요. SVG 저장을 이용해 주세요.', true);
      }
    });
    actions.append(pngBtn);
  }
  card.append(actions);
  return card;
}

/* ---------- 렌더 ---------- */
function buildMessageRow(m) {
  const mine = m.role === 'user';
  const row = document.createElement('div');
  row.className = 'gm-row ' + (mine ? 'mine' : 'other');
  row.dataset.id = m.id;

  const content = document.createElement('div');
  content.className = 'gm-content';

  if (mine) {
    const bubble = document.createElement('div');
    bubble.className = 'gm-bubble';
    if (m.text) {
      const t = document.createElement('div');
      t.className = 'gm-text';
      t.textContent = m.text;
      bubble.append(t);
    }
    const atts = m.attachments || [];
    if (atts.length) {
      const list = document.createElement('div');
      list.className = 'gm-attach-list';
      for (const a of atts) {
        if (a.kind === 'image' && a.thumb) {
          const img = document.createElement('img');
          img.className = 'gm-attach-img';
          img.src = a.thumb;
          img.alt = a.name || '첨부 이미지';
          img.loading = 'lazy';
          list.append(img);
        } else {
          const chip = document.createElement('span');
          chip.className = 'gm-attach-chip';
          chip.textContent = `${a.kind === 'pdf' ? '📕' : '📄'} ${a.name} · ${fmtSize(a.size || 0)}`;
          list.append(chip);
        }
      }
      bubble.append(list);
      if (!m.text) bubble.classList.add('attachments-only');
    }
    content.append(bubble);
  } else {
    const av = document.createElement('div');
    av.className = 'gm-avatar';
    av.setAttribute('aria-hidden', 'true');
    av.textContent = '✨';
    row.append(av);

    const sender = document.createElement('div');
    sender.className = 'gm-sender';
    const name = document.createElement('span');
    name.textContent = '다루';
    const tag = document.createElement('span');
    tag.className = 'gm-model-tag';
    tag.textContent = 'AI';
    sender.append(name, tag);
    content.append(sender);

    const blocks = parseReply(m.text || '');
    if (!blocks.length) {
      const bubble = document.createElement('div');
      bubble.className = 'gm-bubble gm-assistant';
      const t = document.createElement('div');
      t.className = 'gm-text';
      t.textContent = m.text || '';
      bubble.append(t);
      content.append(bubble);
    } else if (blocks.every(b => b.type === 'file')) {
      // 파일 카드만 있는 답변은 말풍선 없이 카드만
      const wrap = document.createElement('div');
      wrap.className = 'gm-files-only';
      for (const b of blocks) wrap.append(buildFileCard(b));
      content.append(wrap);
    } else {
      const bubble = document.createElement('div');
      bubble.className = 'gm-bubble gm-assistant';
      for (const b of blocks) {
        if (b.type === 'text') {
          const t = document.createElement('div');
          t.className = 'gm-text';
          t.textContent = b.content.trim();
          bubble.append(t);
        } else if (b.type === 'code') {
          const pre = document.createElement('pre');
          pre.className = 'gm-code';
          const code = document.createElement('code');
          code.textContent = b.content;
          pre.append(code);
          bubble.append(pre);
        } else if (b.type === 'file') {
          bubble.append(buildFileCard(b));
        }
      }
      content.append(bubble);
    }
  }

  const time = document.createElement('div');
  time.className = 'gm-time';
  time.textContent = fmtClock(m.at);
  if (!mine && state.models.length >= 2) {
    const chipText = modelChipText(m);
    if (chipText) {
      const chip = document.createElement('span');
      chip.className = 'gm-model-chip';
      chip.dataset.modelChip = '';
      chip.textContent = chipText;
      chip.title = `요청 ${m.requested_model || m.model} · 응답 ${m.model}${m.fallback ? ' (폴백)' : ''}`;
      time.append(' ', chip);
    }
  }
  content.append(time);
  row.append(content);
  return row;
}

function render() {
  const box = $('geminiMessages');
  if (!box) return;
  for (const u of state.blobUrls) { try { URL.revokeObjectURL(u); } catch { /* 무시 */ } }
  state.blobUrls = [];

  box.replaceChildren();
  const frag = document.createDocumentFragment();

  const configured = isConfigured();
  if (!configured) {
    const notice = document.createElement('div');
    notice.className = 'gm-notice';
    notice.id = 'geminiNotReady';
    notice.setAttribute('role', 'status');
    notice.textContent = '다루 서버 연결 준비 중 — Edge Function을 배포하면 바로 사용할 수 있어요.';
    frag.append(notice);
  }

  if (!state.messages.length) {
    const welcome = document.createElement('div');
    welcome.className = 'gm-welcome';
    const icon = document.createElement('span');
    icon.className = 'gm-welcome-icon';
    icon.textContent = '✨';
    const title = document.createElement('strong');
    title.textContent = '다루';
    const desc = document.createElement('p');
    desc.textContent = '안녕하세요! 저는 gemu의 AI 도우미 다루예요. 공부, 코딩, 게임 팁은 물론 파일·이미지 만들기까지 도와드려요.';
    welcome.append(icon, title, desc);
    frag.append(welcome);
  } else {
    for (const m of state.messages) frag.append(buildMessageRow(m));
  }

  if (state.busy) {
    const row = document.createElement('div');
    row.className = 'gm-row other gm-typing-row';
    row.id = 'geminiTyping';
    const av = document.createElement('div');
    av.className = 'gm-avatar';
    av.setAttribute('aria-hidden', 'true');
    av.textContent = '✨';
    const content = document.createElement('div');
    content.className = 'gm-content';
    const sender = document.createElement('div');
    sender.className = 'gm-sender';
    sender.textContent = '다루';
    const bubble = document.createElement('div');
    bubble.className = 'gm-bubble gm-typing';
    bubble.textContent = '답하고 있어요';
    content.append(sender, bubble);
    row.append(av, content);
    frag.append(row);
  }

  box.append(frag);
  box.scrollTop = box.scrollHeight;
  updateComposerState();
}

function updateComposerState() {
  const configured = isConfigured();
  const input = $('geminiInput');
  const sendBtn = $('geminiSendBtn');
  const attachBtn = $('geminiAttachBtn');
  const clearBtn = $('geminiClear');
  const mobile = isMobile();
  if (input) {
    input.disabled = !configured || state.busy;
    input.placeholder = configured ? (mobile ? '다루에게 물어보기' : '다루에게 물어보기 (Enter 전송 · Shift+Enter 줄바꿈)') : '다루 서버 연결 준비 중';
  }
  if (sendBtn) {
    const hasContent = !!(( $('geminiInput')?.value || '').trim()) || state.attachments.length > 0;
    sendBtn.disabled = !configured || state.busy || !hasContent;
    sendBtn.textContent = mobile ? '➤' : '전송';
    sendBtn.setAttribute('aria-label', '전송');
    sendBtn.title = mobile ? '눌러서 전송' : '전송 (Enter)';
  }
  if (attachBtn) attachBtn.disabled = !configured || state.busy;
  if (clearBtn) clearBtn.disabled = state.busy || !state.messages.length;
}

/* ---------- 서버 요청 ---------- */
async function rpcMain(name, body) {
  const res = await fetch(RPC_BASE + name, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.ok === false) throw new Error(data?.message || 'RPC_FAILED');
  return data;
}

function isBridgeEnabled() {
  try { if (typeof window !== 'undefined' && window.__GEMU_GEMINI_BRIDGE__) return true; } catch { /* 무시 */ }
  return !!GEMINI_CHAT_BRIDGE_ENABLED;
}

async function getBridgeToken(bankToken) {
  if (!bankToken) return '';
  if (!isBridgeEnabled()) return ''; // 기본(v1): 브리지 발급을 시도하지 않고 p_token 을 바로 보낸다
  const now = Date.now();
  if (state.bridge.token && state.bridge.exp > now + 30000) return state.bridge.token;
  if (state.bridge.blockedUntil > now) return '';
  try {
    const res = await rpcMain('gemu_split_bridge_issue', { p_token: bankToken, p_scope: 'gemini' });
    if (res && typeof res.token === 'string' && /^gb1\./.test(res.token)) {
      const exp = res.expires_at ? Date.parse(res.expires_at) : now + 900000;
      state.bridge = { token: res.token, exp: Number.isFinite(exp) ? exp : now + 900000, blockedUntil: 0 };
      return res.token;
    }
    state.bridge.blockedUntil = now + 5 * 60 * 1000;
    return '';
  } catch {
    // 118 SQL 미적용(BRIDGE_BAD_SCOPE)·비밀 미설정 등 → v1 은행 토큰(p_token)으로 폴백
    state.bridge.blockedUntil = now + 5 * 60 * 1000;
    return '';
  }
}

function buildContents() {
  const contents = [];
  const msgs = state.messages.slice(-MAX_TURNS);
  for (const m of msgs) {
    if (m.role === 'user') {
      let text = m.text || '';
      const textFiles = (m.attachments || []).filter(a => a.kind === 'text' && a.text);
      if (textFiles.length) {
        const fence = '```';
        text += (text ? '\n\n' : '') + textFiles
          .map(a => `[첨부 파일: ${a.name}]\n${fence}\n${a.text}\n${fence}`)
          .join('\n\n');
      }
      const inlineFiles = (m.attachments || []).filter(a => (a.kind === 'image' || a.kind === 'pdf') && a.data);
      if (!text.trim() && !inlineFiles.length) continue;
      const parts = [{ text: (text.trim() || '첨부한 내용을 확인해 주세요.').slice(0, MAX_INPUT_CHARS) }];
      for (const a of inlineFiles) {
        parts.push({ inline_data: { mime_type: a.kind === 'pdf' ? 'application/pdf' : 'image/jpeg', data: a.data } });
      }
      contents.push({ role: 'user', parts });
    } else if (m.role === 'model' && (m.text || '').trim()) {
      contents.push({ role: 'model', parts: [{ text: m.text.slice(0, 12000) }] });
    }
  }
  while (contents.length && contents[0].role !== 'user') contents.shift();
  return contents;
}

async function askGemini(contents) {
  const payload = { contents, user_meta: latestUserMeta() };
  if (state.models.length >= 2 && state.selectedModel) payload.model = state.selectedModel;
  const data = await edgeRequest(payload);
  if (typeof data.reply !== 'string' || !data.reply.trim()) {
    const err = new Error('다루가 빈 답변을 보냈어요. 다시 시도해 주세요.');
    err.code = 'EMPTY_REPLY';
    throw err;
  }
  return data;
}

// Edge Function 공통 호출 — 인증 토큰(bridge 우선, 없으면 p_token)을 붙이고 JSON 응답을 돌려준다.
async function edgeRequest(payload) {
  const endpoint = resolveEndpoint();
  const headers = { 'Content-Type': 'application/json' };
  if (GEMINI_CHAT_ANON_KEY) {
    headers.apikey = GEMINI_CHAT_ANON_KEY;
    headers.Authorization = `Bearer ${GEMINI_CHAT_ANON_KEY}`;
  }
  const bankToken = state.getBankToken ? state.getBankToken() : '';
  const body = { ...payload };
  const bridge = await getBridgeToken(bankToken);
  if (bridge) body.bridge_token = bridge;
  else if (bankToken) body.p_token = bankToken;

  let res;
  try {
    res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
  } catch {
    const err = new Error('다루 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    err.code = 'NETWORK';
    throw err;
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.ok === false) {
    const code = data?.code || `HTTP_${res.status}`;
    const err = new Error(EDGE_ERRORS[code] || data?.message || '다루 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요.');
    err.code = code;
    throw err;
  }
  return data;
}

// 이번 전송의 첨부 메타(이미지 원본 base64 data 는 제외 — 작은 썸네일만)를 서버 기록용으로 보낸다.
function latestUserMeta() {
  const last = [...state.messages].reverse().find(m => m.role === 'user');
  if (!last) return { attachments: [] };
  return {
    attachments: (last.attachments || []).map(a => ({
      kind: a.kind, name: a.name, mime: a.mime, size: a.size,
      width: a.width, height: a.height,
      thumb: a.kind === 'image' && typeof a.thumb === 'string' && a.thumb.length <= 12000 ? a.thumb : ''
    }))
  };
}

// 계정별 DB 대화 기록 로드 — 성공하면 DB 를 원본으로 삼아 화면·캐시를 교체한다.
async function syncHistoryFromServer(opts = {}) {
  if (!isConfigured() || state.historyBusy) return;
  if (!(state.getBankToken && state.getBankToken())) return;
  const acct = tokenFingerprint();
  state.historyBusy = true;
  try {
    const data = await edgeRequest({ action: 'history', limit: MAX_DB_HISTORY });
    if (state.acct !== acct || state.busy) return; // 그새 계정이 바뀌었거나 전송 중
    // allowed_models · catalog_info 는 대화가 비어 있어도 항상 반영(개발자 모델 선택 UI).
    applyModelMeta(data);
    const rows = Array.isArray(data.messages) ? data.messages : [];
    if (!rows.length && !opts.force) return;
    state.messages = rows.map(messageFromDb);
    saveHistory();
    render();
  } catch { /* 기록 서버 미지원·오프라인 → 로컬 캐시 유지 */ }
  finally { state.historyBusy = false; }
}

// 로그인 계정(토큰)이 바뀌었는지 확인 — 바뀌었으면 이전 캐시를 비우고 그 계정의 DB 기록을 불러온다.
function checkAccountChange() {
  const acct = tokenFingerprint();
  if (acct === state.acct) return false;
  state.acct = acct;
  state.bridge = { token: '', exp: 0, blockedUntil: 0 };
  state.messages = [];
  state.attachments = [];
  // 계정이 바뀌면 모델 선택 UI 도 서버 응답을 새로 받을 때까지 안전하게 비운다.
  state.models = [];
  state.modelShorts = {};
  state.defaultModel = '';
  state.catalogModels = [];
  state.catalogInfo = null;
  state.isDeveloper = false;
  state.selectedModel = '';
  renderModelPicker();
  loadHistory();
  renderAttachPreview();
  render();
  syncHistoryFromServer({ force: true });
  return true;
}

async function submitGemini() {
  if (state.busy) return;
  if (!isConfigured()) {
    setStatus('다루 서버 연결 준비 중 — Edge Function을 배포하면 사용할 수 있어요.', true);
    return;
  }
  const input = $('geminiInput');
  const text = (input?.value || '').trim();
  if (!text && !state.attachments.length) return;
  if (text.length > MAX_INPUT_CHARS) {
    setStatus(`메시지는 ${MAX_INPUT_CHARS.toLocaleString()}자까지 보낼 수 있어요.`, true);
    return;
  }
  setStatus('');
  const attachments = state.attachments.map(a => ({ ...a }));
  state.messages.push({ id: uid(), role: 'user', text, at: new Date().toISOString(), attachments });
  state.messages = state.messages.slice(-MAX_HISTORY);
  state.attachments = [];
  if (input) { input.value = ''; input.style.height = ''; }
  renderAttachPreview();
  state.busy = true;
  saveHistory();
  render();
  try {
    const contents = buildContents();
    let data;
    try {
      data = await askGemini(contents);
    } catch (e) {
      if (e && e.code === 'MODEL_FORBIDDEN' && state.models.length >= 2) {
        // 서버가 이 계정에 안 열어 준 모델 → 기본 모델로 안전 리셋 + 안내 토스트 후 기본 모델로 한 번 더 시도
        resetModelToDefault();
        showModelToast('이 모델은 사용할 수 없어요. 기본 모델로 바꿨어요.');
        data = await askGemini(contents);
      } else {
        throw e;
      }
    }
    state.messages.push({
      id: uid(), role: 'model', text: data.reply, at: new Date().toISOString(),
      model: data.model || '', requested_model: data.requested_model || data.model || '', fallback: !!data.fallback,
      attachments: []
    });
    state.messages = state.messages.slice(-MAX_HISTORY);
    saveHistory();
  } catch (e) {
    setStatus(e?.message || '다루 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요.', true);
  } finally {
    state.busy = false;
    render();
    if (isConfigured()) $('geminiInput')?.focus();
  }
}

function autosizeGeminiInput() {
  const t = $('geminiInput');
  if (!t) return;
  t.style.height = 'auto';
  t.style.height = Math.min(t.scrollHeight || 42, 120) + 'px';
}

function applyGeminiInputMode() {
  autosizeGeminiInput();
  updateComposerState();
}

async function clearConversation() {
  if (state.busy) return;
  if (!state.messages.length) return;
  if (!confirm('다루와의 대화를 모두 지울까요? 이 계정에 저장된 대화 기록도 함께 지워요.')) return;
  state.messages = [];
  state.attachments = [];
  state.bridge = { token: '', exp: 0, blockedUntil: 0 };
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* 무시 */ }
  renderAttachPreview();
  render();
  if (!isConfigured()) { setStatus('다루 대화를 모두 지웠어요.', false, 3000); return; }
  try {
    await edgeRequest({ action: 'clear' });
    setStatus('다루 대화를 모두 지웠어요.', false, 3000);
  } catch {
    setStatus('대화 화면은 비웠지만 서버 기록을 지우지 못했어요. 잠시 후 다시 시도해 주세요.', true);
  }
}

/* ---------- 이벤트 ---------- */
function bindGeminiEvents() {
  $('geminiComposer')?.addEventListener('submit', ev => {
    ev.preventDefault();
    submitGemini();
  });
  $('geminiInput')?.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing || ev.keyCode === 229) return;
    // 모바일(터치 기기)에서는 Enter = 줄바꿈, 전송은 ➤ 버튼으로만
    if (isMobile()) return;
    ev.preventDefault();
    submitGemini();
  });
  $('geminiInput')?.addEventListener('input', () => {
    autosizeGeminiInput();
    updateComposerState();
  });
  $('geminiAttachBtn')?.addEventListener('click', () => {
    if (state.busy || !isConfigured()) return;
    $('geminiFileInput')?.click();
  });
  $('geminiFileInput')?.addEventListener('change', async ev => {
    const input = ev.target;
    const files = input?.files;
    if (files && files.length) await addFiles(files);
    if (input) input.value = '';
  });
  $('geminiClear')?.addEventListener('click', clearConversation);
  $('geminiModelBtn')?.addEventListener('click', ev => {
    ev.stopPropagation();
    if (state.modelPanelOpen) closeModelPanel();
    else openModelPanel();
  });
  document.addEventListener('click', ev => {
    if (!state.modelPanelOpen) return;
    const panel = $('geminiModelPanel');
    const btn = $('geminiModelBtn');
    if (panel && panel.contains(ev.target)) return;
    if (btn && btn.contains(ev.target)) return;
    closeModelPanel();
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && state.modelPanelOpen) closeModelPanel();
  });
  window.addEventListener('resize', () => { applyGeminiInputMode(); });
  if (!state.accountListener) {
    state.accountListener = true;
    // 다른 탭에서 로그인·로그아웃(계정 변경)이 일어나면 이전 계정 캐시가 섞이지 않게 다시 불러온다.
    window.addEventListener('storage', ev => {
      if (ev.key === 'arcade-profile' || ev.key === 'gemu-bank-auth-v1') checkAccountChange();
    });
  }
}

/* ---------- 공개 API ---------- */
export function initGeminiChat(opts = {}) {
  state.getBankToken = typeof opts.getBankToken === 'function' ? opts.getBankToken : null;
  state.isMobile = typeof opts.isMobileInput === 'function' ? opts.isMobileInput : null;
  if (!state.bound) {
    state.bound = true;
    bindGeminiEvents();
  }
  state.acct = tokenFingerprint();
  loadHistory();
  renderAttachPreview();
  renderModelPicker();
  render();
  syncHistoryFromServer();
}

export function showGeminiChat() {
  if (!checkAccountChange()) syncHistoryFromServer();
  applyGeminiInputMode();
  render();
  setTimeout(() => { if (isConfigured()) $('geminiInput')?.focus(); }, 30);
}

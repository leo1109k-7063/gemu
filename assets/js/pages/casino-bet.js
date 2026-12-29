// 게임 안 참가 창 — 카지노 게임 5종이 페이지를 열면 먼저 이 창을 띄웁니다.
//  · 0(일반 플레이)을 고르면 로그인·칩 없이 바로 게임이 시작됩니다.
//  · 1칩 이상을 고르면 계정 인증 후 칩 계약(ticket)을 만들어 페이지 안에서 이어서 플레이합니다.
import * as C from '../casino-api.js?v=20261229testblock1';
import { getSession, getBankToken } from '../game-api.js?v=20261208bank1';
import { isTesterDebugActive, refreshTesterDebug } from '../dev-reveal.js?v=112';
const DEBUG_BLOCK_TEXT = '🔒 디버그 모드에서는 카지노 베팅이 제한됩니다. 테스트 센터에서 디버그를 해제한 뒤 다시 이용해 주세요.';

const QUICK_BASE = [0, 5, 10, 25, 50, 100, 500, 1000, 1500, 3000, 5000, 10000, 25000, 50000, 100000];
const DEFAULT_MAX_STAKE = 1500;
const MAX_STAKE_LIMIT = 100000;
const LABEL = { 0: '0 · 일반 플레이' };
/** 개발자 설정 maxStake(1~100,000)에 맞춘 퀵 프리셋 — 0과 maxStake를 포함해 최대 10개 */
function quickValuesFor(limit) {
  const cap = Number.isInteger(limit) && limit >= 1 && limit <= MAX_STAKE_LIMIT ? limit : DEFAULT_MAX_STAKE;
  const cand = QUICK_BASE.filter(v => v > 0 && v < cap);
  let mid = cand;
  if (cand.length > 8) {
    const head = cand.slice(0, 5);
    const tail = cand.slice(5);
    const picks = [0, 1, 2].map(i => tail[Math.round(i * (tail.length - 1) / 2)]);
    mid = [...head, ...new Set(picks)];
  }
  return [...new Set([0, ...mid, cap])].sort((a, b) => a - b);
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

/** 게임 화면 위 계약 안내 패널(있으면 재사용) */
export function ticketPanel() {
  let box = document.querySelector('.casino-ticket-panel');
  if (!box) {
    box = el('section', 'casino-ticket-panel');
    box.setAttribute('aria-live', 'polite');
    const head = document.querySelector('.cg-head');
    if (head && head.parentNode) head.after(box);
    else document.body.prepend(box);
  }
  return box;
}

/** 계약 내용을 패널에 표시 */
export function showContract(game, ticket) {
  const box = ticketPanel();
  box.replaceChildren();
  box.dataset.stake = String(ticket?.stake ?? 0);
  if (!ticket || !ticket.stake) {
    box.dataset.free = 'true';
    box.append(el('p', null, '일반 플레이 · 참가비를 내지 않아 칩 정산이 없습니다.'));
    box.append(el('p', null, '다음 판부터는 「다시 참가」로 참가비를 낼 수 있어요.'));
    return box;
  }
  box.dataset.free = 'false';
  box.append(el('p', null, `참가비 ${C.num(ticket.stake)}칩 · ${C.oddsTextFor(game, ticket.odds)}`));
  box.append(el('p', null, pushNote(game)));
  return box;
}

export function pushNote(game) {
  return C.PUSH_GAMES[game] === false
    ? '승리하면 참가비의 2배, 지면 0칩으로 정산합니다(무승부 없음).'
    : '승리하면 참가비의 2배, 무승부면 원금, 지면 0칩으로 정산합니다.';
}

/** 정산 결과를 패널 아래에 덧붙입니다. */
export function showSettle(ticket) {
  const box = ticketPanel();
  box.querySelectorAll('p.settle-line').forEach(p => p.remove());
  box.append(el('p', 'settle-line', `정산 완료 · ${C.resultText(ticket)}`));
}

/**
 * 참가 창을 띄웁니다.
 * @param {{game:string,title:string,note?:string}} opts
 * @returns {Promise<{stake:number,ticket:object|null,chips:number|null}>}
 */
export function openBet({ game, title, note = '' }) {
  return new Promise(resolve => {
    const session = getSession();
    const loggedIn = !!session?.id;
    let chips = Number.isFinite(Number(session?.chips)) ? Number(session.chips) : null;
    let pending = null;
    let odds = null;
    let stake = 0;
    let maxStake = DEFAULT_MAX_STAKE;
    let busy = false;
    let opened = false;
    let debugBlocked = false;

    const wrap = el('div', 'casinob-wrap');
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'casinob-title');
    const card = el('section', 'casinob-card');
    wrap.append(card);

    card.append(el('p', 'casinob-kicker', 'GREEN TABLE · ENTRY'));
    const h2 = el('h2', null, `${title} · 참가비`);
    h2.id = 'casinob-title';
    card.append(h2);
    if (note) card.append(el('p', 'casinob-note', note));

    const balances = el('div', 'casinob-balance');
    const chipBox = el('div');
    chipBox.append(el('span', null, '보유 칩'));
    const chipVal = el('strong', null, loggedIn ? '—' : '로그인 전');
    chipBox.append(chipVal);
    const coinBox = el('div');
    coinBox.append(el('span', null, '보유 코인'));
    const coinVal = el('strong', null, loggedIn ? C.num(session.coins ?? 0) : '—');
    coinBox.append(coinVal);
    balances.append(chipBox, coinBox);
    card.append(balances);

    const oddsLine = el('p', 'casinob-odds', '칩 정산 확률 불러오는 중…');
    card.append(oddsLine);

    const debugNotice = el('p', 'casinob-debug-block', DEBUG_BLOCK_TEXT);
    debugNotice.hidden = true;
    debugNotice.setAttribute('role', 'alert');
    card.append(debugNotice);

    const quick = el('div', 'casinob-quick');
    let quickButtons = [];
    function buildQuick() {
      quick.replaceChildren();
      quickButtons = quickValuesFor(maxStake).map(v => {
        const b = el('button', 'casinob-chip', LABEL[v] ?? `${C.num(v)}칩`);
        b.type = 'button';
        b.dataset.stake = String(v);
        b.setAttribute('aria-pressed', String(v === stake));
        b.disabled = debugBlocked && v > 0;
        b.addEventListener('click', () => { if (debugBlocked && v > 0) return; stake = v; input.value = String(v); sync(); });
        quick.append(b);
        return b;
      });
    }
    buildQuick();
    card.append(quick);

    const field = el('label', 'casinob-field');
    const fieldLabel = document.createTextNode(`직접 입력 (0~${C.num(maxStake)}칩)`);
    field.append(fieldLabel);
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.max = String(maxStake);
    input.step = '1';
    input.value = '0';
    input.inputMode = 'numeric';
    input.addEventListener('input', () => {
      const n = Number(input.value);
      if (debugBlocked && n > 0) { input.value = '0'; stake = 0; sync(); return; }
      stake = Number.isInteger(n) && n >= 0 && n <= maxStake ? n : NaN;
      sync();
    });
    field.append(input);
    card.append(field);

    /** gemu_casino_config의 max_stake(개발자 설정, 기본 1,500칩)를 참가 창에 반영 */
    function applyConfig(cfg) {
      const m = Number(cfg?.max_stake);
      if (!Number.isInteger(m) || m < 1 || m > MAX_STAKE_LIMIT || m === maxStake) return;
      maxStake = m;
      buildQuick();
      input.max = String(maxStake);
      fieldLabel.nodeValue = `직접 입력 (0~${C.num(maxStake)}칩)`;
      if (Number.isInteger(stake) && stake > maxStake) stake = NaN;
      applyDebugBlock();
      sync();
    }

    const msg = el('p', 'casinob-msg');
    msg.setAttribute('role', 'status');
    msg.setAttribute('aria-live', 'polite');
    card.append(msg);

    const authForm = el('form', 'casinob-auth');
    authForm.hidden = true;
    const authLabel = el('label', null, '계정 비밀번호');
    const pw = document.createElement('input');
    pw.type = 'password';
    pw.maxLength = 8;
    pw.autocomplete = 'current-password';
    pw.required = true;
    authLabel.append(pw);
    authForm.append(authLabel);
    const authBtn = el('button', 'btn btn-primary', '인증하기');
    authBtn.type = 'submit';
    authForm.append(authBtn);
    card.append(authForm);

    const actions = el('div', 'casinob-actions');
    const startBtn = el('button', 'btn btn-primary', '게임 시작');
    startBtn.type = 'button';
    const centerLink = el('a', 'btn btn-line', '그린 센터');
    centerLink.href = 'casino-center.html';
    actions.append(startBtn, centerLink);
    card.append(actions);
    card.append(el('p', 'casinob-fine', '0을 고르면 로그인·인증 없이 바로 일반 플레이가 됩니다. 칩 정산은 승리 2배 · 무승부 원금 · 패배 0칩입니다.'));

    document.body.append(wrap);
    (quickButtons[0] || startBtn).focus?.();

    function say(text, kind = '') {
      msg.textContent = text;
      msg.dataset.kind = kind;
    }

    /** 테스터 디버그 모드: 1칩 이상 베팅(참가비) 선택을 막고 0(일반 플레이)만 허용 */
    function applyDebugBlock() {
      debugNotice.hidden = !debugBlocked;
      quickButtons.forEach(b => { const v = Number(b.dataset.stake); b.disabled = debugBlocked && v > 0; b.setAttribute('aria-disabled', String(debugBlocked && v > 0)); });
      if (debugBlocked) {
        input.max = '0';
        fieldLabel.nodeValue = '디버그 모드에서는 0(일반 플레이)만 선택할 수 있습니다';
        if (stake > 0 || !Number.isInteger(stake)) { stake = 0; input.value = '0'; }
      } else {
        input.max = String(maxStake);
        fieldLabel.nodeValue = `직접 입력 (0~${C.num(maxStake)}칩)`;
      }
    }

    function sync() {
      quickButtons.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.stake) === stake)));
      const needsAuth = stake > 0;
      authForm.hidden = !(needsAuth && loggedIn && !getBankToken());
      startBtn.disabled = busy || (!Number.isInteger(stake) || stake < 0 || stake > maxStake);
      startBtn.textContent = !Number.isInteger(stake) ? '게임 시작' : stake === 0 ? '일반 플레이 시작' : `${C.num(stake)}칩 참가비 내고 시작`;
      if (debugBlocked && stake > 0) { say(DEBUG_BLOCK_TEXT, 'err'); startBtn.disabled = true; return; }
      if (!Number.isInteger(stake)) { say(`0~${C.num(maxStake)} 사이 정수를 입력하세요.`, 'err'); return; }
      if (pending && stake > 0) { say(C.errorText({ message: 'CASINO_PENDING' }) + ' 그린 센터에서 정산을 끝낸 뒤 새로 참가할 수 있습니다.', 'err'); startBtn.disabled = true; return; }
      if (stake > 0 && !loggedIn) { say('참가비를 내려면 홈에서 아케이드 계정으로 로그인해 주세요. 지금은 0(일반 플레이)으로 바로 즐길 수 있습니다.', 'err'); return; }
      if (stake > 0 && chips != null && stake > chips) { say(`칩이 ${C.num(stake - chips)}칩 부족합니다. 칩은 그린 센터에서 코인으로 살 수 있어요.`, 'err'); return; }
      if (stake > 0 && !getBankToken()) { say('참가비를 내려면 계정 비밀번호로 한 번 인증하세요. 아래에서 바로 인증할 수 있습니다.', 'err'); return; }
      say(stake === 0 ? '참가비 없이 일반 플레이로 시작합니다.' : `${C.num(stake)}칩을 참가비로 내고 시작합니다.`, 'ok');
    }

    function close(result) {
      if (opened) return;
      opened = true;
      wrap.remove();
      resolve(result);
    }

    async function loadOdds() {
      if (odds) return;
      try {
        const cfg = await C.config();
        applyConfig(cfg);
        odds = cfg?.odds?.[game] || null;
        oddsLine.textContent = odds ? C.oddsTextFor(game, odds) : '';
      } catch { /* 확률을 못 읽어도 게임은 진행합니다. */ }
    }

    async function loadWallet() {
      if (loggedIn) { await refreshTesterDebug(); debugBlocked = isTesterDebugActive(); applyDebugBlock(); }
      if (!loggedIn) { await loadOdds(); sync(); return; }
      try {
        const s = await C.state();
        chips = Number(s.chips) || 0;
        chipVal.textContent = C.num(chips);
        coinVal.textContent = C.num(s.coins ?? 0);
        pending = s.pending || null;
        applyConfig(s.config);
        odds = s.config?.odds?.[game] || odds;
        oddsLine.textContent = odds ? C.oddsTextFor(game, odds) : '';
        if (pending) say(`정산하지 않은 게임(${C.games[pending.game] || C.OLD_GAMES[pending.game] || pending.game} · ${C.num(pending.stake)}칩)이 있습니다. 그린 센터에서 정산을 끝낸 뒤 새로 참가할 수 있습니다.`, 'err');
      } catch (e) {
        if (e.message === 'BANK_AUTH_REQUIRED') { chipVal.textContent = '인증 필요'; say('칩 지갑을 보려면 아래 비밀번호 인증이 필요합니다.', 'err'); }
        else say(C.errorText(e), 'err');
        await loadOdds();
      }
      sync();
    }

    authForm.addEventListener('submit', async e => {
      e.preventDefault();
      if (busy) return;
      busy = true; authBtn.disabled = true;
      try {
        await C.unlock(pw.value);
        pw.value = '';
        say('인증되었습니다.', 'ok');
        busy = false; authBtn.disabled = false;
        await loadWallet();
        if (stake > 0) startBtn.click();
      } catch (err) {
        say(C.errorText(err), 'err');
        busy = false; authBtn.disabled = false;
        sync();
      }
    });

    startBtn.addEventListener('click', async () => {
      if (busy) return;
      if (debugBlocked && stake > 0) { say(DEBUG_BLOCK_TEXT, 'err'); return; }
      if (!Number.isInteger(stake) || stake < 0 || stake > maxStake) { say(`0~${C.num(maxStake)} 사이 정수를 입력하세요.`, 'err'); return; }
      if (stake === 0) { close({ stake: 0, ticket: null, chips }); return; }
      if (!loggedIn) { say('참가비를 내려면 홈에서 로그인해 주세요.', 'err'); return; }
      if (!getBankToken()) { say('아래에서 계정 비밀번호를 인증하면 바로 시작할 수 있습니다.', 'err'); authForm.hidden = false; pw.focus?.(); return; }
      busy = true; startBtn.disabled = true; startBtn.textContent = '참가비 처리 중…';
      try {
        let cfg = await C.config();
        let r;
        try {
          r = await C.start(game, stake, cfg.revision, C.requestId());
        } catch (err) {
          if (err.message !== 'CASINO_CONFIG_CHANGED') throw err;
          cfg = await C.config();
          r = await C.start(game, stake, cfg.revision, C.requestId());
        }
        const ticket = r.ticket;
        C.adoptTicket(game, ticket);
        chips = Number(r.chips);
        close({ stake, ticket, chips });
      } catch (err) {
        say(C.errorText(err), 'err');
        busy = false;
        await loadWallet();
      }
    });

    sync();
    loadWallet();
  });
}

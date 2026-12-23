import {
  teacherGetAccounts,
  teacherGrantCoins,
  teacherGrantXp,
  teacherSaveSettings,
  getSettings,
  getAnnouncement,
  teacherSaveAnnouncement,
  developerSetAccount,
  teacherSetAccountRole,
  teacherFlagNickname,
  teacherCreateDeleteChallenge,
  teacherDeleteAccount,
  teacherReclaimCoins,
  teacherReclaimXp,
  teacherSetAccountFreeze,
  teacherSetCasinoBan,
  teacherGetLogs,
  teacherGetLetters
} from '../game-api.js';
import { initShopPrices } from './teacher-shop-prices.js?v=20261204t1';

const $ = id => document.getElementById(id);

let teacherCode = '';
let selectedGrantAccount = null;
let selectedXpAccount = null;

/* ---------- 페널티 · 기록 조회 (84번 SQL) ---------- */
let allAccounts = [];
let selectedPenaltyNickname = '';
let logKind = 'coin';
let logOffset = 0;
let logLimit = 50;
let logTotal = 0;
let logBusy = false;
let penaltyBusy = false;

/* ---------- 편지 · 대화 기록 (96번 SQL) ---------- */
let letterKind = '';
let letterBusy = false;

const PENALTY_ACTION_LABEL = {
  coin_reclaim: '코인 환수',
  xp_reclaim: 'XP 환수',
  account_freeze: '계좌 정지',
  account_unfreeze: '계좌 정지 해제',
  casino_ban: '그린 센터 참가 금지',
  casino_unban: '그린 센터 참가 금지 해제'
};

function fmtNum(n) {
  return Number(n || 0).toLocaleString('ko-KR');
}

// 한국 시각(Asia/Seoul) YYYY-MM-DD HH:MM:SS.SS (초 소수점 둘째 자리까지 · 원본 timestamptz의 밀리초 이하 절사)
function fmtTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(d);
  const get = type => parts.find(p => p.type === type)?.value || '';
  const centis = String(d.getUTCMilliseconds()).padStart(3, '0').slice(0, 2);
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}.${centis}`;
}

function fmtSilver(silver) {
  const n = Math.max(0, Math.trunc(Number(silver || 0)));
  const c = Math.floor(n / 1000);
  const s = n % 1000;
  if (c && s) return `${fmtNum(c)}코인 ${fmtNum(s)}실버`;
  if (c) return `${fmtNum(c)}코인`;
  return `${fmtNum(s)}실버`;
}

function findAccount(nickname) {
  return allAccounts.find(a => a.nickname === nickname) || null;
}

function refreshPenaltyUserSelect() {
  const select = $('penaltyUserSelect');
  if (!select) return;
  if (selectedPenaltyNickname && !findAccount(selectedPenaltyNickname)) {
    selectedPenaltyNickname = '';
  }
  select.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = '사용자를 선택하세요';
  select.append(placeholder);
  allAccounts.forEach(account => {
    const option = document.createElement('option');
    option.value = account.nickname;
    const flags = [
      account.account_frozen ? '계좌 정지' : '',
      account.casino_banned ? '그린 센터 참가 금지' : ''
    ].filter(Boolean).join(' · ');
    option.textContent = `${account.nickname} (순번 ${String(account.account_number || 0).padStart(3, '0')})${flags ? ' — ' + flags : ''}`;
    select.append(option);
  });
  select.value = selectedPenaltyNickname;
}

function renderPenaltyTarget() {
  const info = $('penaltyTargetInfo');
  if (!info) return;
  info.replaceChildren();
  const account = findAccount(selectedPenaltyNickname);
  if (!account) {
    info.textContent = '사용자를 선택하면 현재 상태가 표시됩니다.';
    return;
  }
  const lines = [
    `대상: ${account.nickname} (계정 순번 ${String(account.account_number || 0).padStart(3, '0')})`,
    `🪙 현금 ${fmtNum(account.coins)}코인${Number(account.silver || 0) ? ` + ${fmtNum(account.silver)}실버` : ''} · 🏦 은행 예금 ${Number(account.bank_balance || 0).toLocaleString('ko-KR', { maximumFractionDigits: 3 })}코인`,
    `⭐ XP ${fmtNum(account.xp)} · Lv.${fmtNum(account.level || 1)}`,
    account.account_frozen
      ? `🚫 계좌 정지됨 — 사유: ${account.account_frozen_reason || '—'} (${fmtTime(account.account_frozen_at)})`
      : '✅ 계좌 정상 (은행 · 주식 이용 가능)',
    account.casino_banned
      ? `🎰 그린 센터 참가 금지됨 — 사유: ${account.casino_banned_reason || '—'} (${fmtTime(account.casino_banned_at)})`
      : '✅ 그린 센터 참가 가능'
  ];
  lines.forEach(line => {
    const div = document.createElement('div');
    div.textContent = line;
    info.append(div);
  });
}

function selectPenaltyUser(nickname, syncLogFilter = true) {
  selectedPenaltyNickname = nickname || '';
  const select = $('penaltyUserSelect');
  if (select) select.value = selectedPenaltyNickname;
  if (syncLogFilter && $('logFilter')) {
    $('logFilter').value = selectedPenaltyNickname;
  }
  renderPenaltyTarget();
  if (teacherCode) {
    logOffset = 0;
    loadLogs();
  }
}

function requirePenaltyTarget() {
  const account = findAccount(selectedPenaltyNickname);
  if (!account) {
    show('penaltyStatus', '먼저 대상 사용자를 선택해 주세요.', true);
    return null;
  }
  return account;
}

function requirePenaltyReason() {
  const reason = ($('penaltyReason').value || '').trim();
  if (!reason) {
    show('penaltyStatus', '페널티 사유를 입력해 주세요.', true);
    $('penaltyReason').focus();
    return null;
  }
  if (reason.length > 200) {
    show('penaltyStatus', '사유는 200자 이내로 입력해 주세요.', true);
    return null;
  }
  return reason;
}

function parsePenaltyAmount(id, label) {
  const text = String($(id).value || '').trim();
  const amount = Number(text);
  if (!text || !Number.isInteger(amount) || amount < 1 || amount > 100000) {
    show('penaltyStatus', `${label}는 1~100000 사이 정수로 입력해 주세요.`, true);
    $(id).focus();
    return null;
  }
  return amount;
}

async function afterPenaltyChange() {
  await loadAccounts();
  renderPenaltyTarget();
  logOffset = 0;
  await loadLogs();
}

function setPenaltyStatus(text, error = false) {
  show('penaltyStatus', text, error);
}

async function runPenalty(task) {
  if (penaltyBusy) return;
  penaltyBusy = true;
  document.querySelectorAll('#penaltyCard button').forEach(b => b.disabled = true);
  setPenaltyStatus('처리 중…');
  try {
    await task();
  } catch (error) {
    setPenaltyStatus(error.message || '처리에 실패했어요.', true);
  } finally {
    penaltyBusy = false;
    document.querySelectorAll('#penaltyCard button').forEach(b => b.disabled = false);
  }
}

function renderLogRow(entry) {
  const row = document.createElement('div');
  row.className = 'log-row';
  const main = document.createElement('div');
  main.className = 'log-main';
  const title = document.createElement('strong');
  const meta = document.createElement('small');
  const value = document.createElement('div');
  value.className = 'log-value';

  if (logKind === 'coin') {
    title.textContent = `${entry.nickname} · ${entry.reason || '코인 기록'}`;
    meta.textContent = fmtTime(entry.created_at);
    const amount = Number(entry.amount || 0);
    value.textContent = `${amount > 0 ? '+' : ''}${fmtNum(amount)}코인`;
    value.classList.add(amount > 0 ? 'log-positive' : 'log-negative');
  } else if (logKind === 'xp') {
    title.textContent = `${entry.nickname} · ${entry.reason || 'XP 기록'}`;
    meta.textContent = fmtTime(entry.created_at);
    const amount = Number(entry.amount || 0);
    value.textContent = `${amount > 0 ? '+' : ''}${fmtNum(amount)} XP`;
    value.classList.add(amount > 0 ? 'log-positive' : 'log-negative');
  } else if (logKind === 'transfer') {
    title.textContent = `${entry.from_nickname} → ${entry.to_nickname}`;
    meta.textContent = `${fmtTime(entry.created_at)}${entry.memo ? ' · 메모: ' + entry.memo : ''}`;
    value.textContent = fmtSilver(entry.amount_silver);
  } else if (logKind === 'penalty') {
    title.textContent = `${entry.nickname} · ${PENALTY_ACTION_LABEL[entry.action] || entry.action}`;
    const detail = entry.detail || {};
    let extra = '';
    if (entry.action === 'coin_reclaim' && detail.clamped) {
      extra = ` · 요청 ${fmtSilver(detail.requested_silver)} 중 보유분 전액 환수`;
    } else if (entry.action === 'xp_reclaim' && detail.clamped) {
      extra = ` · 요청 ${fmtNum(detail.requested_xp)} XP 중 보유분 전액 환수`;
    } else if (entry.action === 'account_freeze' && Number(detail.cancelled_open_orders || 0) > 0) {
      extra = ` · 미체결 주문 ${detail.cancelled_open_orders}건 취소`;
    }
    meta.textContent = `${fmtTime(entry.created_at)} · 사유: ${entry.reason}${extra}`;
    if (entry.action === 'coin_reclaim') value.textContent = fmtSilver(entry.amount_silver);
    else if (entry.action === 'xp_reclaim') value.textContent = `${fmtNum(entry.amount_xp)} XP`;
    else value.textContent = PENALTY_ACTION_LABEL[entry.action] || '—';
    value.classList.add('log-negative');
  }

  main.append(title, meta);
  row.append(main, value);
  return row;
}

async function loadLogs() {
  if (!teacherCode || logBusy) return;
  logBusy = true;
  const filter = ($('logFilter')?.value || '').trim();
  show('logStatus', '기록을 불러오는 중…');
  $('logPrev').disabled = true;
  $('logNext').disabled = true;
  try {
    const result = await teacherGetLogs(teacherCode, logKind, filter, logLimit, logOffset);
    const entries = result.entries || [];
    logTotal = Number(result.total || 0);
    const list = $('logList');
    list.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement('p');
      empty.className = 'small-note';
      empty.textContent = '조건에 맞는 기록이 없습니다.';
      list.append(empty);
    } else {
      entries.forEach(entry => list.append(renderLogRow(entry)));
    }
    const start = logTotal ? logOffset + 1 : 0;
    const end = Math.min(logOffset + entries.length, logTotal);
    $('logRange').textContent = logTotal ? `총 ${fmtNum(logTotal)}건 중 ${fmtNum(start)}~${fmtNum(end)}` : '총 0건';
    $('logPrev').disabled = logOffset <= 0;
    $('logNext').disabled = !result.has_more;
    show('logStatus', logTotal ? `기록 ${fmtNum(logTotal)}건을 찾았어요.` : '기록이 없습니다.');
  } catch (error) {
    $('logList').replaceChildren();
    $('logRange').textContent = '';
    show('logStatus', error.message || '기록을 불러오지 못했어요.', true);
  } finally {
    logBusy = false;
  }
}

function show(id, text, error = false) {
  $(id).textContent = text;
  $(id).classList.toggle('error-text', error);
}

/* ---------- 편지 · 대화 기록 (96번 SQL) ---------- */
function renderLetterRow(entry) {
  const row = document.createElement('div');
  row.className = 'log-row';
  const main = document.createElement('div');
  main.className = 'log-main';
  const title = document.createElement('strong');
  const meta = document.createElement('small');
  const value = document.createElement('div');
  value.className = 'log-value';

  title.textContent = `${entry.sender_nickname || '알 수 없음'} → ${entry.receiver_nickname || '알 수 없음'}`;
  const isTransfer = entry.kind === 'transfer';
  const kindLabel = isTransfer ? '💸 송금' : '✉️ 편지';
  const memo = isTransfer && entry.memo ? ` · 메모: ${entry.memo}` : '';
  meta.textContent = `${fmtTime(entry.created_at)} · ${kindLabel}${memo}`;

  const content = document.createElement('div');
  content.className = 'letter-content';
  content.textContent = entry.body || (isTransfer ? '송금' : '');
  main.append(title, meta, content);

  if (isTransfer) {
    const silver = entry.amount_silver != null
      ? Number(entry.amount_silver)
      : Math.round(Number(entry.amount || 0) * 1000);
    value.textContent = fmtSilver(silver);
    value.classList.add('log-negative');
  }
  row.append(main, value);
  return row;
}

async function loadLetters() {
  if (!teacherCode || letterBusy) return;
  letterBusy = true;
  const filter = ($('letterFilter')?.value || '').trim();
  show('letterStatus', '편지 기록을 불러오는 중…');
  try {
    const result = await teacherGetLetters(teacherCode, filter, letterKind || null, 120);
    const entries = result.entries || [];
    const list = $('letterList');
    list.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement('p');
      empty.className = 'small-note';
      empty.textContent = '조건에 맞는 편지·대화 기록이 없습니다.';
      list.append(empty);
    } else {
      entries.forEach(entry => list.append(renderLetterRow(entry)));
    }
    $('letterRange').textContent = `총 ${fmtNum(result.total || 0)}건 중 ${fmtNum(entries.length)}건 표시`;
    show('letterStatus', result.total ? `편지·대화 기록 ${fmtNum(result.total)}건을 찾았어요.` : '편지·대화 기록이 없습니다.');
  } catch (error) {
    $('letterList').replaceChildren();
    $('letterRange').textContent = '';
    show('letterStatus', error.message || '편지 기록을 불러오지 못했어요.', true);
  } finally {
    letterBusy = false;
  }
}

async function loadAccounts() {
  show('accountStatus', '계정 목록을 불러오는 중…');

  try {
    const result = await teacherGetAccounts(teacherCode);
    const accounts = result.accounts || [];
    allAccounts = accounts;
    refreshPenaltyUserSelect();
    renderPenaltyTarget();

    $('accountCount').textContent = `(${accounts.length})`;

    const list = $('accountList');
    list.innerHTML = '';

    if (!accounts.length) {
      list.textContent = '아직 생성된 계정이 없습니다.';
    }

    accounts.forEach(account => {
      const row = document.createElement('div');
      row.className = 'account-row';

      const info = document.createElement('div');
      const nameButton = document.createElement('button');

      nameButton.type = 'button';
      nameButton.className = 'account-name';
      nameButton.textContent = account.nickname;
      nameButton.onclick = () => openAccountDetail(account);

      info.append(nameButton);

      if (account.is_developer) {
        const role = document.createElement('small');
        role.textContent = '개발자';
        info.append(role);
      }

      if (account.is_teacher) {
        const role = document.createElement('small');
        role.textContent = '교사';
        info.append(role);
      }

      if (account.account_frozen) {
        const badge = document.createElement('span');
        badge.className = 'status-badge frozen';
        badge.textContent = '계좌 정지됨';
        info.append(badge);
      }

      if (account.casino_banned) {
        const badge = document.createElement('span');
        badge.className = 'status-badge casino';
        badge.textContent = '그린 센터 참가 금지됨';
        info.append(badge);
      }

      const small = document.createElement('small');

      small.textContent =
        `계정 순번 ${String(account.account_number || 0).padStart(3, '0')} · 🪙 ${Number(account.coins || 0)}` +
        ` · ⭐ XP ${Number(account.xp || 0)} · Lv.${Number(account.level || 1)}`;

      info.append(small);

      const actions = document.createElement('div');
      actions.className = 'teacher-actions';

      // 코인 지급 버튼
      const grant = document.createElement('button');

      grant.type = 'button';
      grant.className = 'btn btn-primary';
      grant.textContent = '코인 지급';
      grant.onclick = () => openCoinGrant(account);

      // XP 지급 버튼
      const grantXp = document.createElement('button');

      grantXp.type = 'button';
      grantXp.className = 'btn btn-line';
      grantXp.textContent = 'XP 지급';
      grantXp.onclick = () => openXpGrant(account);

      // 부적절한 이름 처리 버튼
      const flag = document.createElement('button');

      flag.type = 'button';
      flag.className = 'btn btn-line';
      flag.textContent = '부적절한 이름 처리';

      flag.onclick = async () => {
        if (!confirm(
          `${account.nickname}의 닉네임을 변경하도록 설정할까요?`
        )) return;

        if (!confirm('정말 진행할까요?')) return;
        if (!confirm('마지막 확인입니다. 계속할까요?')) return;

        try {
          const result = await teacherFlagNickname(
            teacherCode,
            account.nickname
          );

          alert(
            `다음 로그인 시 ${result.nickname}으로 변경됩니다.`
          );

          await loadAccounts();
        } catch (error) {
          alert(error.message || '닉네임 처리에 실패했습니다.');
        }
      };

      // 계정 삭제 버튼
      const del = document.createElement('button');

      del.type = 'button';
      del.className = 'btn btn-line';
      del.textContent = '계정 삭제';

      del.onclick = async () => {
        try {
          if (!confirm(
            `${account.nickname} 계정을 삭제할까요? (1/3)`
          )) return;

          if (!confirm(
            '계정이 영구 삭제됩니다. 계속할까요? (2/3)'
          )) return;

          if (!confirm(
            '마지막 확인입니다. 계속할까요? (3/3)'
          )) return;

          const reTeacher = prompt(
            '교사 코드를 다시 입력하세요.'
          );

          if (reTeacher === null) return;

          const developerCode = prompt(
            '개발자 코드를 입력하세요.'
          );

          if (developerCode === null) return;

          const challenge = await teacherCreateDeleteChallenge(
            reTeacher,
            account.nickname
          );

          if (!challenge.confirmation_code) {
            throw new Error(
              challenge.message ||
              '확인 코드를 만들지 못했습니다.'
            );
          }

          const entered = prompt(
            `마지막 확인 코드(5분 이내 입력):\n\n${challenge.confirmation_code}`
          );

          if (entered === null) return;

          const done = await teacherDeleteAccount(
            reTeacher,
            developerCode,
            account.nickname,
            entered.trim()
          );

          alert(done.message || '계정을 삭제했습니다.');

          await loadAccounts();
        } catch (error) {
          alert(
            error.message || '계정 삭제에 실패했습니다.'
          );
        }
      };

      // 페널티 · 기록 조회 버튼 (84번 SQL)
      const penaltyButton = document.createElement('button');

      penaltyButton.type = 'button';
      penaltyButton.className = 'btn btn-line';
      penaltyButton.textContent = '페널티·기록';
      penaltyButton.onclick = () => {
        selectPenaltyUser(account.nickname, true);
        $('penaltyCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };

      // 순서: 코인 지급 → XP 지급 → 페널티·기록 → 부적절한 이름 처리 → 계정 삭제
      actions.append(grant, grantXp, penaltyButton, flag, del);
      row.append(info, actions);
      list.append(row);
    });

    show('accountStatus', '목록을 업데이트했어요.');
  } catch (error) {
    show('accountStatus', error.message, true);
  }
}

function openCoinGrant(account) {
  selectedGrantAccount = account;

  $('coinTargetNickname').textContent = account.nickname;
  $('coinGrantAmount').value = '';
  $('coinGrantReason').value = '';

  show('coinGrantStatus', '');

  $('coinDialogBackdrop').hidden = false;
  $('coinGrantAmount').focus();
}

function closeCoinGrant() {
  $('coinDialogBackdrop').hidden = true;
  selectedGrantAccount = null;
}

function openXpGrant(account) {
  selectedXpAccount = account;

  $('xpTargetNickname').textContent = account.nickname;
  $('xpTargetLevel').textContent =
    `현재 ⭐ ${Number(account.xp || 0)} XP · Lv.${Number(account.level || 1)}`;
  $('xpGrantAmount').value = '';
  $('xpGrantReason').value = '';

  show('xpGrantStatus', '');

  $('xpDialogBackdrop').hidden = false;
  $('xpGrantAmount').focus();
}

function closeXpGrant() {
  $('xpDialogBackdrop').hidden = true;
  selectedXpAccount = null;
}

$('cancelCoinGrant').addEventListener('click', closeCoinGrant);

$('cancelXpGrant').addEventListener('click', closeXpGrant);

$('xpDialogBackdrop').addEventListener('click', event => {
  if (event.target === $('xpDialogBackdrop')) {
    closeXpGrant();
  }
});

$('coinDialogBackdrop').addEventListener('click', event => {
  if (event.target === $('coinDialogBackdrop')) {
    closeCoinGrant();
  }
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;

  if (!$('coinDialogBackdrop').hidden) {
    closeCoinGrant();
  }

  if (!$('xpDialogBackdrop').hidden) {
    closeXpGrant();
  }
});

// 코인 지급 폼 제출
$('coinGrantForm').addEventListener('submit', async event => {
  event.preventDefault();

  if (!selectedGrantAccount) {
    show('coinGrantStatus', '지급할 계정을 선택해 주세요.', true);
    return;
  }

  const amountText = $('coinGrantAmount').value.trim();
  const amount = Number(amountText);
  const reason = $('coinGrantReason').value.trim();

  if (
    !amountText ||
    !Number.isInteger(amount) ||
    amount < 1 ||
    amount > 100000
  ) {
    show(
      'coinGrantStatus',
      '코인 수는 1~100000 사이의 정수로 입력해 주세요.',
      true
    );
    return;
  }

  if (!reason || reason.length > 200) {
    show(
      'coinGrantStatus',
      '지급 코멘트를 입력해 주세요. (최대 200자)',
      true
    );
    return;
  }

  const submitButton = $('submitCoinGrant');

  submitButton.disabled = true;
  show('coinGrantStatus', '코인을 지급하는 중…');

  try {
    const result = await teacherGrantCoins(
      teacherCode,
      selectedGrantAccount.nickname,
      amount,
      reason
    );

    alert(
      `${result.nickname} 계정에 ${amount}코인을 지급했어요.\n현재 코인: ${result.coins}`
    );

    closeCoinGrant();
    await loadAccounts();
  } catch (error) {
    show(
      'coinGrantStatus',
      error.message || '코인 지급에 실패했어요.',
      true
    );
  } finally {
    submitButton.disabled = false;
  }
});

// XP 지급 폼 제출
$('xpGrantForm').addEventListener('submit', async event => {
  event.preventDefault();

  if (!selectedXpAccount) {
    show('xpGrantStatus', '지급할 계정을 선택해 주세요.', true);
    return;
  }

  const amountText = $('xpGrantAmount').value.trim();
  const amount = Number(amountText);
  const reason = $('xpGrantReason').value.trim();

  if (
    !amountText ||
    !Number.isInteger(amount) ||
    amount < 1 ||
    amount > 100000
  ) {
    show(
      'xpGrantStatus',
      'XP는 1~100000 사이의 정수로 입력해 주세요.',
      true
    );
    return;
  }

  if (!reason || reason.length > 200) {
    show(
      'xpGrantStatus',
      '지급 코멘트를 입력해 주세요. (최대 200자)',
      true
    );
    return;
  }

  const submitButton = $('submitXpGrant');

  submitButton.disabled = true;
  show('xpGrantStatus', 'XP를 지급하는 중…');

  try {
    const result = await teacherGrantXp(
      teacherCode,
      selectedXpAccount.nickname,
      amount,
      reason
    );

    alert(
      `${result.nickname} 계정에 ${amount} XP를 지급했어요.\n현재 XP: ${result.xp} · 레벨: ${result.level ?? '-'}`
    );

    closeXpGrant();
    await loadAccounts();
  } catch (error) {
    show(
      'xpGrantStatus',
      error.message || 'XP 지급에 실패했어요.',
      true
    );
  } finally {
    submitButton.disabled = false;
  }
});

/* 교사 코드 세션 키 — 채팅 관전실(teacher/chats.html)과 같은 키를 써서 한 번 확인하면 이어서 열린다. */
const TEACHER_CODE_KEY = 'gemu_teacher_code';

function storeTeacherCode(code) {
  try { sessionStorage.setItem(TEACHER_CODE_KEY, code); } catch { /* 저장 못 하면 현재 페이지에서만 사용 */ }
}

function clearTeacherCode() {
  try { sessionStorage.removeItem(TEACHER_CODE_KEY); } catch { /* 무시 */ }
}

async function enterTeacher(code) {
  await teacherGetAccounts(code);
  teacherCode = code;
  storeTeacherCode(code);

  $('gate').classList.add('hidden');
  $('panel').classList.remove('hidden');

  const settings = await getSettings();

  $('omokToggle').checked = !!settings.omok_enabled;
  $('rkToggle').checked = !!settings.rummikub_enabled;

  // 기존에 저장된 공지사항을 설정 화면에 불러옵니다.
  try {
    const announcement = await getAnnouncement();

    $('announcementEnabled').checked =
      !!announcement.enabled;

    $('announcementText').value =
      announcement.message || '';

    show(
      'announcementStatus',
      '현재 공지사항을 불러왔어요.'
    );
  } catch (announcementError) {
    show(
      'announcementStatus',
      announcementError.message ||
        '공지사항을 불러오지 못했어요.',
      true
    );
  }

  await loadAccounts();
  logOffset = 0;
  loadLogs();
  loadLetters();

  // 상점 가격 관리 (50번 SQL 이 없으면 안내 문구만 보입니다)
  initShopPrices(code);
}

$('gateform').addEventListener('submit', async event => {
  event.preventDefault();

  const code = $('code').value.trim();

  show('gateStatus', '확인 중…');

  try {
    await enterTeacher(code);
    show('gateStatus', '');
  } catch (error) {
    show(
      'gateStatus',
      error.message || '교사 코드를 확인하지 못했어요.',
      true
    );
  }
});

// 채팅 관전실에서 '← 교사 센터'로 돌아왔을 때 같은 세션의 교사 코드로 바로 이어서 연다.
(function restoreTeacherSession() {
  let saved = '';
  try { saved = sessionStorage.getItem(TEACHER_CODE_KEY) || ''; } catch { saved = ''; }
  if (!saved) return;
  show('gateStatus', '저장된 교사 코드로 확인 중…');
  enterTeacher(saved)
    .then(() => show('gateStatus', ''))
    .catch(() => {
      clearTeacherCode();
      show('gateStatus', '');
    });
})();

$('refreshAccounts').addEventListener('click', loadAccounts);

// 공지사항 저장
$('saveAnnouncement').addEventListener('click', async () => {
  const enabled = $('announcementEnabled').checked;
  const announcement = $('announcementText').value.trim();

  if (announcement.length > 300) {
    return show(
      'announcementStatus',
      '공지사항은 300자 이내로 입력해 주세요.',
      true
    );
  }

  if (enabled && !announcement) {
    return show(
      'announcementStatus',
      '표시할 공지 내용을 입력해 주세요.',
      true
    );
  }

  const button = $('saveAnnouncement');

  button.disabled = true;

  show(
    'announcementStatus',
    '공지사항을 저장하는 중…'
  );

  try {
    await teacherSaveAnnouncement(
      teacherCode,
      enabled,
      announcement
    );

    show(
      'announcementStatus',
      enabled
        ? '공지사항을 저장하고 홈 화면에 표시했어요.'
        : '공지사항을 저장했어요. 홈 화면에서는 숨겨집니다.'
    );
  } catch (error) {
    show(
      'announcementStatus',
      error.message || '공지사항 저장에 실패했어요.',
      true
    );
  } finally {
    button.disabled = false;
  }
});

// 기존 게임 설정 저장
$('saveSettings').addEventListener('click', async () => {
  try {
    await teacherSaveSettings(
      teacherCode,
      $('omokToggle').checked,
      $('rkToggle').checked
    );

    show('settingsStatus', '설정을 저장했어요.');
  } catch (error) {
    show('settingsStatus', error.message, true);
  }
});

function openAccountDetail(account) {
  window.selectedAccount = account;

  $('accountDetail').hidden = false;
  $('detailNickname').textContent = account.nickname;
  $('detailCoins').textContent = Number(account.coins || 0);
  $('detailXp').textContent = Number(account.xp || 0);
  $('detailLevel').textContent =
    `· Lv.${Number(account.level || 1)}`;

  $('detailRoles').textContent = [
    account.is_developer ? '개발자' : '',
    account.is_teacher ? '교사' : ''
  ].filter(Boolean).join(' · ') || '일반 계정';

  $('roleDeveloperCode').value = '';
  $('roleTeacherCode').value = '';

  show('roleStatus', '');
}

$('closeAccountDetail').addEventListener('click', () => {
  $('accountDetail').hidden = true;
});

$('assignDeveloper').addEventListener('click', async () => {
  const account = window.selectedAccount;

  if (!account) return;

  const code = $('roleDeveloperCode').value.trim();

  if (!code) {
    return show(
      'roleStatus',
      '개발자 코드를 입력해 주세요.',
      true
    );
  }

  try {
    const result = await developerSetAccount(
      code,
      account.nickname,
      true
    );

    show(
      'roleStatus',
      result.message || '개발자로 지정했습니다.'
    );

    await loadAccounts();
  } catch (error) {
    show('roleStatus', error.message, true);
  }
});

$('assignTeacher').addEventListener('click', async () => {
  const account = window.selectedAccount;

  if (!account) return;

  const code = $('roleTeacherCode').value.trim();

  if (!code) {
    return show(
      'roleStatus',
      '교사 코드를 입력해 주세요.',
      true
    );
  }

  try {
    const result = await teacherSetAccountRole(
      code,
      account.nickname,
      true
    );

    show(
      'roleStatus',
      result.message || '교사로 지정했습니다.'
    );

    await loadAccounts();
  } catch (error) {
    show('roleStatus', error.message, true);
  }
});

/* ---------- 페널티 · 기록 조회 이벤트 (84번 SQL) ---------- */
$('penaltyUserSelect').addEventListener('change', event => {
  selectPenaltyUser(event.target.value, true);
});

$('penaltyReasonPreset').addEventListener('change', event => {
  const value = event.target.value;
  if (value === '__custom__') {
    $('penaltyReason').value = '';
    $('penaltyReason').focus();
  } else {
    $('penaltyReason').value = value;
  }
});

$('penaltyReason').addEventListener('input', () => {
  const value = $('penaltyReason').value.trim();
  const preset = $('penaltyReasonPreset');
  const match = [...preset.options].find(o => o.value !== '__custom__' && o.value === value);
  preset.value = match ? match.value : '__custom__';
});

$('penaltyReclaimCoins').addEventListener('click', () => {
  const account = requirePenaltyTarget();
  if (!account) return;
  const reason = requirePenaltyReason();
  if (!reason) return;
  const amount = parsePenaltyAmount('penaltyCoinAmount', '환수할 코인 수');
  if (!amount) return;
  if (!confirm(
    `${account.nickname} 계정에서 ${fmtNum(amount)}코인을 환수할까요?\n\n사유: ${reason}\n\n현금 지갑(코인·실버)을 먼저 차감하고, 모자라면 은행 예금에서 차감합니다. 보유분보다 많으면 보유분 전액만 환수합니다.`
  )) return;
  runPenalty(async () => {
    const result = await teacherReclaimCoins(teacherCode, account.nickname, amount, reason);
    const message = `${result.nickname} 계정에서 ${fmtSilver(result.reclaimed_silver)}을 환수했어요.` +
      (result.clamped ? ` (요청 ${fmtSilver(result.requested_silver)} 중 보유분 전액)` : '');
    $('penaltyCoinAmount').value = '';
    await afterPenaltyChange();
    setPenaltyStatus(message);
    alert(message + `\n현금: ${fmtNum(result.coins)}코인${Number(result.silver) ? ' ' + fmtNum(result.silver) + '실버' : ''} · 은행 예금: ${Number(result.bank_balance || 0).toLocaleString('ko-KR', { maximumFractionDigits: 3 })}코인`);
  });
});

$('penaltyReclaimXp').addEventListener('click', () => {
  const account = requirePenaltyTarget();
  if (!account) return;
  const reason = requirePenaltyReason();
  if (!reason) return;
  const amount = parsePenaltyAmount('penaltyXpAmount', '환수할 XP');
  if (!amount) return;
  if (!confirm(
    `${account.nickname} 계정에서 ${fmtNum(amount)} XP를 환수할까요?\n\n사유: ${reason}\n\n보유 XP보다 많으면 보유 XP 전액만 환수합니다.`
  )) return;
  runPenalty(async () => {
    const result = await teacherReclaimXp(teacherCode, account.nickname, amount, reason);
    const message = `${result.nickname} 계정에서 ${fmtNum(result.reclaimed_xp)} XP를 환수했어요.` +
      (result.clamped ? ` (요청 ${fmtNum(result.requested_xp)} XP 중 보유분 전액)` : '');
    $('penaltyXpAmount').value = '';
    await afterPenaltyChange();
    setPenaltyStatus(message);
    alert(message + `\n현재 XP: ${fmtNum(result.xp)} · Lv.${fmtNum(result.level || 1)}`);
  });
});

$('penaltyFreeze').addEventListener('click', () => {
  const account = requirePenaltyTarget();
  if (!account) return;
  const reason = requirePenaltyReason();
  if (!reason) return;
  if (!confirm(
    `${account.nickname} 계정을 정지할까요?\n\n사유: ${reason}\n\n정지 중에는 은행 입금·출금·송금·대출·상환과 ACX 주식 매수·매도가 차단되며, 미체결 주문은 취소됩니다.`
  )) return;
  runPenalty(async () => {
    const result = await teacherSetAccountFreeze(teacherCode, account.nickname, true, reason);
    const cancelled = Number(result.cancelled_orders || 0);
    const message = `${result.nickname} 계정을 정지했어요.` + (cancelled ? ` (미체결 주문 ${cancelled}건 취소)` : '');
    await afterPenaltyChange();
    setPenaltyStatus(message);
    alert(message);
  });
});

$('penaltyUnfreeze').addEventListener('click', () => {
  const account = requirePenaltyTarget();
  if (!account) return;
  const reason = requirePenaltyReason();
  if (!reason) return;
  if (!confirm(`${account.nickname} 계정의 정지를 해제할까요?\n\n사유: ${reason}`)) return;
  runPenalty(async () => {
    const result = await teacherSetAccountFreeze(teacherCode, account.nickname, false, reason);
    const message = `${result.nickname} 계정의 정지를 해제했어요.`;
    await afterPenaltyChange();
    setPenaltyStatus(message);
    alert(message);
  });
});

$('penaltyCasinoBan').addEventListener('click', () => {
  const account = requirePenaltyTarget();
  if (!account) return;
  const reason = requirePenaltyReason();
  if (!reason) return;
  if (!confirm(
    `${account.nickname} 계정의 그린 센터 참가를 금지할까요?\n\n사유: ${reason}\n\n그린 센터 칩 구매·게임 참가·경마 마권 구매가 차단됩니다.`
  )) return;
  runPenalty(async () => {
    const result = await teacherSetCasinoBan(teacherCode, account.nickname, true, reason);
    const message = `${result.nickname} 계정의 그린 센터 참가를 금지했어요.`;
    await afterPenaltyChange();
    setPenaltyStatus(message);
    alert(message);
  });
});

$('penaltyCasinoUnban').addEventListener('click', () => {
  const account = requirePenaltyTarget();
  if (!account) return;
  const reason = requirePenaltyReason();
  if (!reason) return;
  if (!confirm(`${account.nickname} 계정의 그린 센터 참가 금지를 해제할까요?\n\n사유: ${reason}`)) return;
  runPenalty(async () => {
    const result = await teacherSetCasinoBan(teacherCode, account.nickname, false, reason);
    const message = `${result.nickname} 계정의 그린 센터 참가 금지를 해제했어요.`;
    await afterPenaltyChange();
    setPenaltyStatus(message);
    alert(message);
  });
});

document.querySelectorAll('.log-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    logKind = tab.dataset.logKind || 'coin';
    document.querySelectorAll('.log-tab').forEach(t => {
      const active = t === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    logOffset = 0;
    loadLogs();
  });
});

$('logSearch').addEventListener('click', () => {
  logOffset = 0;
  loadLogs();
});

$('logFilter').addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    event.preventDefault();
    logOffset = 0;
    loadLogs();
  }
});

$('logRefresh').addEventListener('click', () => loadLogs());

$('logPrev').addEventListener('click', () => {
  if (logBusy) return;
  logOffset = Math.max(0, logOffset - logLimit);
  loadLogs();
});

$('logNext').addEventListener('click', () => {
  if (logBusy) return;
  logOffset = logOffset + logLimit;
  loadLogs();
});

/* 편지 · 대화 기록 (96번 SQL) 이벤트 */
document.querySelectorAll('.letter-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    letterKind = tab.dataset.letterKind || '';
    document.querySelectorAll('.letter-tab').forEach(t => {
      const active = t === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    loadLetters();
  });
});

$('letterSearch')?.addEventListener('click', loadLetters);
$('letterFilter')?.addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    event.preventDefault();
    loadLetters();
  }
});
$('letterRefresh')?.addEventListener('click', loadLetters);

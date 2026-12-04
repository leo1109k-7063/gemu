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
  teacherDeleteAccount
} from '../game-api.js';
import { initShopPrices } from './teacher-shop-prices.js?v=20261204t1';

const $ = id => document.getElementById(id);

let teacherCode = '';
let selectedGrantAccount = null;
let selectedXpAccount = null;

function show(id, text, error = false) {
  $(id).textContent = text;
  $(id).classList.toggle('error-text', error);
}

async function loadAccounts() {
  show('accountStatus', '계정 목록을 불러오는 중…');

  try {
    const result = await teacherGetAccounts(teacherCode);
    const accounts = result.accounts || [];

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

      // 순서: 코인 지급 → XP 지급 → 부적절한 이름 처리 → 계정 삭제
      actions.append(grant, grantXp, flag, del);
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

$('gateform').addEventListener('submit', async event => {
  event.preventDefault();

  const code = $('code').value.trim();

  show('gateStatus', '확인 중…');

  try {
    await teacherGetAccounts(code);
    teacherCode = code;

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

    // 상점 가격 관리 (50번 SQL 이 없으면 안내 문구만 보입니다)
    initShopPrices(code);
  } catch (error) {
    show(
      'gateStatus',
      error.message || '교사 코드를 확인하지 못했어요.',
      true
    );
  }
});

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

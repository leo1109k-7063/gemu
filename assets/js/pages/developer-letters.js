// 개발자 탭 · 💬 채팅 · 편지 기능 켜기/끄기 토글 (96번 SQL · gemu_dev_set_letters_enabled)
import {
  getSession, getBankToken, saveSession, saveBankToken, loginAccount,
  getInboxBadge, devSetLettersEnabled
} from '../game-api.js?v=20261222notif1';
import { isDeveloperAccount } from '../dev-reveal.js?v=65';

const $ = id => document.getElementById(id);
const card = $('lettersToggleCard');
const toggle = $('lettersEnabledToggle');
const label = $('lettersEnabledLabel');
const current = $('lettersToggleCurrent');
const statusEl = $('lettersToggleStatus');
const unlock = $('lettersUnlock');
let busy = false;

function status(text = '', error = false) {
  if (!statusEl) return;
  statusEl.textContent = text;
  statusEl.style.color = error ? '#b42318' : '';
}

function errorText(error) {
  const m = error?.message || '';
  if (m === 'BANK_AUTH_REQUIRED') return '은행 인증이 필요해요. 계정 비밀번호를 확인해 주세요.';
  if (m === 'LETTERS_DEV_ONLY') return '서버에서 개발자 권한을 확인하지 못했어요.';
  if (m === 'LETTERS_BAD_REQUEST') return '켜기/끄기 값을 확인해 주세요.';
  return m || '요청에 실패했어요.';
}

function render(enabled) {
  const on = enabled !== false;
  if (toggle) {
    toggle.disabled = false;
    toggle.checked = on;
  }
  if (label) label.textContent = on ? '켜짐' : '꺼짐';
  if (current) {
    current.textContent = on
      ? '현재 상태: 켜짐 — 학생 화면에 채팅 · 편지 탭과 입력 · 송금 버튼이 보입니다.'
      : '현재 상태: 꺼짐 — 학생 화면에서 채팅 · 편지 탭과 버튼이 모두 숨겨집니다.';
  }
}

async function load() {
  if (!card || !isDeveloperAccount(getSession())) return;
  if (!getBankToken()) {
    if (unlock) unlock.hidden = false;
    if (toggle) toggle.disabled = true;
    if (label) label.textContent = '인증 필요';
    if (current) current.textContent = '현재 상태를 보려면 은행 인증이 필요합니다.';
    return;
  }
  try {
    const badge = await getInboxBadge();
    if (unlock) unlock.hidden = true;
    render(badge.letters_enabled !== false);
  } catch (error) {
    const m = error?.message || '';
    if (m === 'BANK_AUTH_REQUIRED') {
      if (unlock) unlock.hidden = false;
      if (toggle) toggle.disabled = true;
      if (label) label.textContent = '인증 필요';
      if (current) current.textContent = '은행 인증이 필요합니다.';
    } else {
      status(errorText(error), true);
    }
  }
}

if (card) {
  if (!isDeveloperAccount(getSession())) {
    card.hidden = true;
  } else {
    load();

    unlock?.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      const btn = unlock.querySelector('button');
      if (btn) btn.disabled = true;
      try {
        const profile = getSession();
        if (!isDeveloperAccount(profile)) throw new Error('LETTERS_DEV_ONLY');
        const result = await loginAccount(profile.nickname, $('lettersUnlockPassword').value);
        if (result.profile?.id !== profile.id || result.profile?.is_developer !== true) {
          throw new Error('LETTERS_DEV_ONLY');
        }
        saveSession({ ...profile, ...result.profile, authVersion: 2 });
        saveBankToken(profile.id, result.bank_token);
        $('lettersUnlockPassword').value = '';
        status('');
        await load();
      } catch (error) {
        status(errorText(error), true);
      } finally {
        busy = false;
        if (btn) btn.disabled = false;
      }
    });

    toggle?.addEventListener('change', async () => {
      if (busy) return;
      if (!isDeveloperAccount(getSession())) {
        toggle.checked = !toggle.checked;
        status('개발자 계정에서만 설정할 수 있습니다.', true);
        return;
      }
      const want = toggle.checked;
      busy = true;
      toggle.disabled = true;
      status(want ? '켜는 중…' : '끄는 중…');
      try {
        const result = await devSetLettersEnabled(want);
        render(result.letters_enabled !== false);
        status(
          want
            ? '💬 채팅 · 편지 기능을 켰어요. 학생 화면에 채팅 · 편지 탭과 입력 · 송금 버튼이 다시 보입니다.'
            : '💬 채팅 · 편지 기능을 껐어요. 학생 화면에서 채팅 · 편지 탭과 새 편지 · 입력 · 전송 · 송금 버튼이 모두 숨겨집니다.'
        );
      } catch (error) {
        toggle.checked = !want;
        status(errorText(error), true);
      } finally {
        busy = false;
        toggle.disabled = false;
      }
    });
  }
}

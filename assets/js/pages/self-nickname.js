import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { getSession, getBankToken, clearSession } from '../game-api.js?v=20261208bank1';
const $ = id => document.getElementById(id);
const form = $('nickname-form');
const status = $('nickname-status');
const result = $('nickname-result');
const link = $('nickname-relogin');
const button = $('nickname-submit');
const date = value => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
let currentName = '';
let completed = false;
async function call(name, body) {
  let response;
  try {
    response = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
      method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch { throw new Error('서버에 연결하지 못했습니다. 다시 시도해 주세요.'); }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (String(data?.message || '').includes('BANK_AUTH_REQUIRED')) throw new Error('홈에서 다시 로그인해 주세요.');
    if (data?.code === 'PGRST202') throw new Error('60번 SQL 적용 여부를 확인해 주세요.');
    throw new Error('서버 요청에 실패했습니다. 다시 시도해 주세요.');
  }
  if (data?.ok !== true) throw new Error(data?.message || '닉네임을 변경하지 못했습니다.');
  return data;
}
async function refresh() {
  if (completed) return;
  form.hidden = true;
  link.hidden = true;
  const token = getBankToken();
  if (!token) { status.textContent = '본인 확인을 위해 홈에서 다시 로그인해 주세요.'; link.hidden = false; return; }
  try {
    const data = await call('self_nickname_status_20261209', { p_token: token });
    currentName = data.nickname;
    if (getSession()?.nickname !== currentName) {
      status.textContent = '다른 기기에서 닉네임이 변경되었습니다. 새 닉네임으로 다시 로그인해 주세요.';
      link.hidden = false; return;
    }
    status.textContent = data.force_change ? '교사가 지정한 닉네임 변경이 대기 중입니다. 다시 로그인해 주세요.' : data.can_change ? `현재 닉네임: ${currentName}` : `다음 변경 가능일: ${date(data.next_change_at)}`;
    form.hidden = !data.can_change;
    if (data.force_change) link.hidden = false;
  } catch (error) { status.textContent = error.message; if (error.message.includes('다시 로그인')) link.hidden = false; }
}
if (form && getSession()?.authVersion === 2) {
  link.addEventListener('click', () => clearSession());
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled || completed) return;
    const token = getBankToken();
    const name = $('nickname-new').value.trim();
    const password = $('nickname-current-password').value;
    if (!token) { result.textContent = '다시 로그인해 주세요.'; link.hidden = false; return; }
    if (Array.from(name).length < 1 || Array.from(name).length > 16 || /[\u0000-\u001f\u007f]/.test(name) || name.toLowerCase() === currentName.toLowerCase()) {
      result.textContent = '현재와 다른 닉네임을 1~16글자로 입력해 주세요.'; return;
    }
    if (!/^[A-Za-z0-9]{4,8}$/.test(password)) { result.textContent = '현재 비밀번호를 확인해 주세요.'; return; }
    if (!window.confirm(`닉네임을 “${name}”으로 변경할까요? 변경 후 다시 로그인해야 합니다.`)) return;
    button.disabled = true; result.textContent = '변경 중…';
    try {
      const data = await call('self_nickname_change_20261209', { p_token: token, p_current: password, p_nickname: name });
      completed = true;
      form.reset(); form.hidden = true;
      $('nick').textContent = data.nickname;
      clearSession();
      status.textContent = `새 닉네임: ${data.nickname}`;
      result.textContent = `변경 완료! 새 닉네임과 기존 비밀번호로 다시 로그인해 주세요. 다음 변경 가능일: ${date(data.next_change_at)}`;
      link.hidden = false; link.focus();
      // 로그인 없이 보안 설정을 추가로 제출하지 않도록 숨김.
      const pwForm = $('pw-change-form'); if (pwForm) pwForm.hidden = true;
    } catch (error) {
      result.textContent = error.message;
      $('nickname-current-password').value = '';
      await refresh();
    } finally { button.disabled = false; }
  });
  refresh();
}

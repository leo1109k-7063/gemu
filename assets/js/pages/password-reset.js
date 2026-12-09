import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
const $ = id => document.getElementById(id);
const form = $('password-reset-form');
let busy = false;
function status(text) { $('reset-status').textContent = text; }
function close() { form.reset(); status(''); form.hidden = true; }
$('forgot-password').addEventListener('click', () => {
  if (busy) return;
  if (!form.hidden) return close();
  form.hidden = false;
  $('reset-nickname').value = $('nickname').value.trim();
  $('reset-code').focus();
});
$('reset-cancel').addEventListener('click', () => { if (!busy) close(); });
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const nickname = $('reset-nickname').value.trim();
  const password = $('reset-password').value;
  if (!nickname || !/^[A-Za-z0-9]{4,8}$/.test(password)) return status('닉네임과 새 비밀번호를 확인하세요.');
  if (password !== $('reset-confirm').value) return status('새 비밀번호가 서로 다릅니다.');
  busy = true;
  $('reset-submit').disabled = $('reset-cancel').disabled = true;
  status('재설정 중…');
  try {
    const response = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/teacher_reset_student_password_20261209`, {
      method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({p_nickname: nickname, p_code: $('reset-code').value, p_new_password: password})
    });
    const data = await response.json();
    if (!response.ok) throw new Error('서버 요청 실패. SQL 패치 적용 여부를 확인하세요.');
    if (!data?.ok) throw new Error(data?.message || '재설정 실패');
    close();
    $('nickname').value = nickname;
    $('password').value = '';
    $('auth-status').textContent = '비밀번호가 변경되었습니다. 새 비밀번호로 로그인하세요.';
    $('auth-status').classList.remove('error-text');
    $('password').focus();
  } catch (error) { status(error.message || '재설정에 실패했습니다.'); }
  finally {
    $('reset-code').value = '';
    $('reset-password').value = '';
    $('reset-confirm').value = '';
    busy = false;
    $('reset-submit').disabled = $('reset-cancel').disabled = false;
  }
});

// 사목(connect4) 임시 개발자 전용 잠금 — 85 SQL(`85_connect4_developer_only_I.sql`)과 같은 기준
// - 로그인 세션이 authVersion 2 + is_developer === true 이고,
// - 은행 인증 토큰으로 서버(get_game_shop_roles_20261210 → developer_role)에서도 개발자로 확인될 때만 허용합니다.
// - 조회에 실패하거나 토큰이 없으면 개발자가 아닌 것으로 처리합니다(fail closed).
import { getSession, getBankToken } from '../game-api.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

export const CONNECT4_DEV_ONLY_MESSAGE = '일시적으로 개발자만 이용할 수 있는 게임이에요.';

const RPC = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/`;

/** 로컬 세션에 저장된 개발자 표시 (1차 확인) */
export function isDeveloperSession(profile = getSession()) {
  return Boolean(profile && profile.authVersion === 2 && profile.is_developer === true);
}

/** 서버가 확인한 개발자 여부 (사목 전용 잠금 해제 기준) */
export async function isConnect4Developer(profile = getSession()) {
  if (!isDeveloperSession(profile)) return false;
  const token = getBankToken();
  if (!token) return false;
  try {
    const response = await fetch(RPC + 'get_game_shop_roles_20261210', {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ p_token: token, p_profile_id: profile.id })
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) return false;
    return data.developer_role === true;
  } catch {
    return false;
  }
}

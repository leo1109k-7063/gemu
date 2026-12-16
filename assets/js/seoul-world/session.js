// 로그인 계정의 장착 아바타 자동 로드 (학생 계정 → 게임 계정 순, 실패 시 게스트 기본값)
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

const RPC = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/`;

async function rpc(name, body) {
  const res = await fetch(RPC + name, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || `요청 실패 (${res.status})`);
  return data;
}

function readStudentLogin() {
  try {
    const v = JSON.parse(localStorage.getItem('student') || 'null');
    return v && /^[0-9a-f]{64}$/.test(v.token || '') ? v : null;
  } catch { return null; }
}

function readArcadeAuth() {
  try {
    const profile = JSON.parse(localStorage.getItem('arcade-profile') || 'null');
    const bank = JSON.parse(localStorage.getItem('gemu-bank-auth-v1') || 'null');
    return { profile, bank };
  } catch { return { profile: null, bank: null }; }
}

export async function loadPlayerAvatar() {
  // 1) 수업 학생 계정 (student 로그인 → get_my_page)
  const stu = readStudentLogin();
  if (stu) {
    try {
      const me = await rpc('get_my_page', { p_token: stu.token });
      if (me?.ok !== false && me?.avatar) {
        return { avatar: me.avatar, source: 'student', name: me.nickname || `학생 ${stu.number ?? ''}`.trim() };
      }
    } catch (err) {
      console.warn('[seoul-world] 학생 계정 아바타 조회 실패', err);
    }
  }
  // 2) 게임 계정 (arcade-profile + 은행 인증 토큰 → get_game_shop_roles_20261210)
  const { profile, bank } = readArcadeAuth();
  if (profile?.id && profile?.authVersion === 2) {
    try {
      if (bank?.token && bank.id === profile.id) {
        const shop = await rpc('get_game_shop_roles_20261210', { p_token: bank.token, p_profile_id: profile.id });
        if (shop?.ok && shop.avatar) {
          return { avatar: shop.avatar, source: 'arcade', name: shop.nickname || profile.nickname };
        }
      } else {
        // 인증 토큰이 만료됐어도 공개 조회 RPC(get_game_shop)로 저장된 외형만 읽어 본다
        const shop = await rpc('get_game_shop', { p_profile_id: profile.id });
        if (shop?.ok !== false && shop?.avatar) {
          return { avatar: shop.avatar, source: 'arcade-cache', name: shop.nickname || profile.nickname };
        }
      }
    } catch (err) {
      console.warn('[seoul-world] 게임 계정 아바타 조회 실패', err);
    }
  }
  return null;
}

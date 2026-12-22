import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY
} from './config.js';

const base = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/`;

async function rpc(name, body = {}) {
  if (
    !SUPABASE_URL ||
    !SUPABASE_ANON_KEY ||
    SUPABASE_URL.includes('YOUR_')
  ) {
    throw new Error(
      'assets/js/config.js의 Supabase 설정을 확인해 주세요.'
    );
  }

  let response;

  try {
    response = await fetch(base + name, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error('서버에 연결하지 못했어요.');
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.message ||
      data?.details ||
      data?.hint ||
      '요청에 실패했어요.'
    );
  }

  if (data?.ok === false) {
    throw new Error(data.message || '요청에 실패했어요.');
  }

  return data;
}

// 가입 제한을 위한 브라우저별 식별값. 사용자가 브라우저 데이터를 지우면
// 바뀔 수 있으므로 강력한 신원 인증 수단으로 사용하지 않습니다.
function getRegistrationDeviceId() {
  const storageKey = 'gemu-registration-device-id-v1';

  try {
    const existing = localStorage.getItem(storageKey);
    if (existing && /^[A-Za-z0-9-]{16,80}$/.test(existing)) {
      return existing;
    }

    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const newId = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(storageKey, newId);
    return newId;
  } catch {
    throw new Error('가입 제한용 브라우저 정보를 저장할 수 없어요. 브라우저 저장소 설정을 확인해 주세요.');
  }
}

// 일반 가입: '비밀번호'
// 관리자 전용 특수 가입: '비밀번호/특수코드' (코드는 서버로만 전송)
export const registerAccount = (nickname, password) => {
  const slash = password.indexOf('/');
  const passwordOnly = slash >= 0 ? password.slice(0, slash) : password;
  const specialCode = slash >= 0 ? password.slice(slash + 1) : '';

  return rpc('gemu_bank_register', {
    p_nickname: nickname,
    p_password: passwordOnly,
    p_owner_code: specialCode,
    p_device_id: getRegistrationDeviceId()
  });
};

export const loginAccount = (nickname, password) =>
  rpc('gemu_bank_login', {
    p_nickname: nickname,
    p_password: password
  });

export const getSettings = () =>
  rpc('get_game_settings');

export const getAnnouncement = () =>
  rpc('get_game_announcement');

export const teacherSaveAnnouncement = (
  code,
  enabled,
  message
) =>
  rpc('teacher_update_announcement', {
    p_code: code,
    p_enabled: enabled,
    p_message: message
  });

/* 건의사항 관련 API */

export const submitSuggestion = (
  nickname,
  category,
  message
) =>
  rpc('submit_game_suggestion', {
    p_nickname: nickname,
    p_category: category,
    p_message: message
  });

export const teacherGetSuggestions = code =>
  rpc('teacher_get_suggestions', {
    p_code: code
  });

export const teacherSetSuggestionResolved = (
  code,
  suggestionId,
  resolved
) =>
  rpc('teacher_set_suggestion_resolved', {
    p_code: code,
    p_suggestion_id: suggestionId,
    p_resolved: resolved
  });

/* 교사 관리 API */

export const teacherGetAccounts = code =>
  rpc('teacher_get_accounts', {
    p_code: code
  });

export const teacherGrantCoins = (
  code,
  nickname,
  amount,
  reason
) =>
  rpc('teacher_grant_coins', {
    p_code: code,
    p_nickname: nickname,
    p_amount: amount,
    p_reason: reason
  });

/* 교사: 페널티 · 기록 조회 (84번 SQL) */
export const teacherReclaimCoins = (code, nickname, amount, reason) =>
  rpc('teacher_reclaim_coins', {
    p_code: code,
    p_nickname: nickname,
    p_amount: amount,
    p_reason: reason
  });

export const teacherReclaimXp = (code, nickname, amount, reason) =>
  rpc('teacher_reclaim_xp', {
    p_code: code,
    p_nickname: nickname,
    p_amount: amount,
    p_reason: reason
  });

export const teacherSetAccountFreeze = (code, nickname, frozen, reason) =>
  rpc('teacher_set_account_freeze', {
    p_code: code,
    p_nickname: nickname,
    p_frozen: frozen,
    p_reason: reason
  });

export const teacherSetCasinoBan = (code, nickname, banned, reason) =>
  rpc('teacher_set_casino_ban', {
    p_code: code,
    p_nickname: nickname,
    p_banned: banned,
    p_reason: reason
  });

export const teacherGetLogs = (code, kind, nickname = '', limit = 50, offset = 0) =>
  rpc('teacher_get_logs', {
    p_code: code,
    p_kind: kind,
    p_nickname: nickname || null,
    p_limit: limit,
    p_offset: offset
  });

/* 본인 페널티 상태 · 최근 환수 이력 (홈 안내 팝업, 84번 SQL) */
export const getMyPenaltyStatus = () =>
  rpc('gemu_my_penalty_status', { p_token: getBankToken() });

/* 도박 근절 서명 상태 · 서명(계정당 1회 50코인 · 2시간 카지노 차단) (90번 SQL) */
export const getGamblingPledgeStatus = () =>
  rpc('gemu_gambling_pledge_status', { p_token: getBankToken() });

export const signGamblingPledge = watchedSeconds =>
  rpc('gemu_sign_gambling_pledge', {
    p_token: getBankToken(),
    p_watched_seconds: watchedSeconds
  });

/* 교사: XP 지급 (52번 SQL) */
export const teacherGrantXp = (
  code,
  nickname,
  amount,
  reason
) =>
  rpc('teacher_grant_xp', {
    p_code: code,
    p_nickname: nickname,
    p_amount: amount,
    p_reason: reason
  });

export const teacherSaveSettings = (
  code,
  omok,
  rummikub
) =>
  rpc('teacher_update_settings', {
    p_code: code,
    p_omok: omok,
    p_rummikub: rummikub
  });

export const teacherSetShortcut = (code, enabled) =>
  rpc('teacher_set_shortcut', {
    p_code: code,
    p_enabled: enabled
  });

export const teacherSetAccountRole = (
  code,
  nickname,
  enabled
) =>
  rpc('teacher_set_account_role', {
    p_code: code,
    p_nickname: nickname,
    p_enabled: enabled
  });

export const developerSetAccount = (
  developerCode,
  nickname,
  enabled
) =>
  rpc('developer_set_account', {
    p_developer_code: developerCode,
    p_nickname: nickname,
    p_enabled: enabled
  });

export const teacherFlagNickname = (
  code,
  nickname
) =>
  rpc('teacher_flag_nickname', {
    p_code: code,
    p_nickname: nickname
  });

export const teacherCreateDeleteChallenge = (
  code,
  nickname
) =>
  rpc('teacher_create_delete_challenge', {
    p_code: code,
    p_nickname: nickname
  });

export const teacherDeleteAccount = (
  code,
  developerCode,
  nickname,
  challenge
) =>
  rpc('teacher_delete_account', {
    p_code: code,
    p_developer_code: developerCode,
    p_nickname: nickname,
    p_challenge: challenge
  });

/* 로그인 세션 */

export function getSession() {
  try {
    return JSON.parse(
      localStorage.getItem('arcade-profile') || 'null'
    );
  } catch {
    return null;
  }
}

export function saveSession(profile) {
  localStorage.setItem(
    'arcade-profile',
    JSON.stringify(profile)
  );
}

export function clearSession() {
  const token = getBankToken();
  localStorage.removeItem('arcade-profile');
  localStorage.removeItem(BANK_KEY);
  if (token) rpc('gemu_bank_logout', { p_token: token }).catch(() => {});
}

export function requirePassword(password) {
  return /^[A-Za-z0-9]{4,8}$/.test(password);
}

export function requireNickname(nickname) {
  return nickname.length >= 1 && nickname.length <= 16;
}

/**
 * 오목 / 루미큐브 승리 보상 요청
 * 서버에서 코인과 XP를 지급하도록 요청합니다.
 */
export async function awardGameWin(gameName, matchId) {
  if (!['omok', 'rummikub'].includes(gameName)) {
    throw new Error('지원하지 않는 게임입니다.');
  }

  if (!matchId) {
    throw new Error('게임 판 ID가 없습니다.');
  }

  const profile = getSession();

  if (!profile?.nickname) {
    throw new Error('먼저 게임 계정에 로그인해 주세요.');
  }

  const result = await rpc('award_game_win', {
    p_nickname: profile.nickname,
    p_game_name: gameName,
    p_match_id: matchId
  });

  // 서버가 성공을 반환했을 때만 세션에 최신 잔액을 반영합니다.
  if (result.ok) {
    saveSession({
      ...profile,
      coins: result.coins,
      xp: result.xp
    });
  }

  return result;
}

/* ---------- 교사: 상점 가격 관리 (50번 SQL) ---------- */

export const teacherGetShopPrices = code =>
  rpc('teacher_get_shop_prices', {
    p_code: code
  });

export const teacherSetShopPrice = (code, kind, itemId, price) =>
  rpc('teacher_set_shop_price', {
    p_code: code,
    p_kind: kind,
    p_item_id: itemId,
    p_price: price
  });

/* 꾸미기 아이템의 가격·등급·필요 레벨을 한 번에 저장합니다 (52번 SQL).
   null 을 넣은 항목은 지금 값을 그대로 둡니다. */
export const teacherSetAvatarItemMeta = (
  code,
  itemId,
  price,
  rarity,
  minLevel
) =>
  rpc('teacher_set_avatar_item_meta', {
    p_code: code,
    p_item_id: itemId,
    p_price: price,
    p_rarity: rarity,
    p_min_level: minLevel
  });

export const getShopToolPrices = () =>
  rpc('get_shop_tool_prices', {});

/* 은행 인증은 기존 프로필 캐시와 별도로 저장: 게임 보상/상점 저장에 덮이지 않음. */
const BANK_KEY = 'gemu-bank-auth-v1';
export function saveBankToken(id, token) {
  if (id && /^[0-9a-f]{64}$/.test(token || '')) {
    localStorage.setItem(BANK_KEY, JSON.stringify({ id, token }));
  } else { localStorage.removeItem(BANK_KEY); }
}
export function getBankToken() {
  try {
    const a = JSON.parse(localStorage.getItem(BANK_KEY) || 'null');
    return a && a.id === getSession()?.id && /^[0-9a-f]{64}$/.test(a.token) ? a.token : null;
  } catch { return null; }
}
export const getCashStats = nickname => rpc('get_arcade_game_stats', { p_nickname: nickname });
export const getBankState = () => rpc('gemu_bank_state', { p_token: getBankToken() });
export const searchBankUsers = query => rpc('gemu_bank_search', { p_token: getBankToken(), p_query: query });
export const bankMove = (kind, amount, requestId, recipient = null) => rpc('gemu_bank_move', {
  p_token: getBankToken(), p_kind: kind, p_amount: amount, p_request_id: requestId,
  p_recipient: recipient?.id ?? null, p_recipient_nickname: recipient?.nickname ?? null
});
export const formatCoins = value => {
  try { return BigInt(value).toLocaleString('ko-KR'); } catch { return '—'; }
};

// Arcade release notes
export const readArcadeVersion = (logs=false) => rpc("arcade_version_read_20261209", {p_logs:logs});
export const manageArcadeVersion = (code,action,data={}) => rpc("arcade_version_manage_20261209", {p_code:code,p_action:action,p_data:data});

export const getPublicSuggestions = () => rpc('get_public_game_suggestions');
export const teacherSaveSuggestionReply = (code, id, resolved, reply) => rpc('teacher_save_suggestion_reply', {p_code:code,p_suggestion_id:id,p_resolved:resolved,p_reply:reply});

// 92번 SQL: 홈·카지노·증권·은행 동적 팝업 광고
export const listActivePopupAds = (page, token = getBankToken()) =>
  rpc('gemu_list_active_popup_ads', { p_page: page, p_token: token || null });
export const devListPopupAds = () =>
  rpc('gemu_dev_popup_ads_list', { p_token: getBankToken() });
export const devSavePopupAd = ad =>
  rpc('gemu_dev_popup_ad_save', { p_token: getBankToken(), p_ad: ad });
export const devTogglePopupAd = (id, active) =>
  rpc('gemu_dev_popup_ad_toggle', { p_token: getBankToken(), p_id: id, p_active: active });
export const devDeletePopupAd = id =>
  rpc('gemu_dev_popup_ad_delete', { p_token: getBankToken(), p_id: id });

/* 96번 SQL: 알림함 · 1:1 편지(채팅) · 대화창 바로 송금 · 교사 편지 기록 */
export const getInboxBadge = () =>
  rpc('gemu_inbox_badge', { p_token: getBankToken() });
export const getNotifications = (limit = 80) =>
  rpc('gemu_notifications_list', { p_token: getBankToken(), p_limit: limit });
export const markNotificationsRead = (keys = null) =>
  rpc('gemu_notification_mark_read', { p_token: getBankToken(), p_keys: keys });
export const searchLetterRecipients = query =>
  rpc('gemu_letter_recipients', { p_token: getBankToken(), p_query: query || '' });
export const getLetterThreads = () =>
  rpc('gemu_letter_threads', { p_token: getBankToken() });
export const getLetterMessages = (peerId, limit = 100) =>
  rpc('gemu_letter_messages', { p_token: getBankToken(), p_peer_id: peerId, p_limit: limit });
export const sendLetter = (toNickname, body) =>
  rpc('gemu_letter_send', { p_token: getBankToken(), p_to_nickname: toNickname, p_body: body });
export const sendLetterTransfer = (toId, amount, memo = '', idemKey = null) =>
  rpc('gemu_letter_transfer', {
    p_token: getBankToken(), p_to_id: toId, p_amount: String(amount),
    p_memo: memo || '', p_idem_key: idemKey
  });
export const teacherGetLetters = (code, query = '', kind = null, limit = 120) =>
  rpc('gemu_teacher_letters_list', {
    p_code: code, p_query: query || null, p_kind: kind || null, p_limit: limit
  });
export const devSetLettersEnabled = enabled =>
  rpc('gemu_dev_set_letters_enabled', { p_token: getBankToken(), p_enabled: enabled });

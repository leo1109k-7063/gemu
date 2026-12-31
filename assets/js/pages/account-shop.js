import {
  getSession,
  getBankToken,
  saveSession,
  saveBankToken,
  loginAccount
} from '../game-api.js';
import {
  avatarSVG,
  mountAvatar,
  normalize
} from '../avatar.js?v=71fix2';
import {
  PARTS,
  SLOTS,
  SLOT_NAMES,
  DEFAULTS
} from '../avatar-parts.js?v=71fix2';
import {
  CARD_SKINS,
  previewHTML as cardSkinPreview,
  applyCardSkin,
  storedCardSkinId,
  fetchCardSkins as fetchOwnedCardSkins,
  buyCardSkin
} from '../card-skins-data.js?v=20261224balance1';
import { planeSVG } from '../landing/menu.js?v=20261223jumbo3';
import { AIRCRAFT } from '../landing/data.js?v=20261224balance1';

const $ = id => document.getElementById(id);
const profile = getSession();

if (
  !profile ||
  profile.authVersion !== 2 ||
  !profile.id
) {
  location.replace('index.html');
  throw new Error('로그인이 필요합니다.');
}

const SUPABASE_URL =
  'https://idzbckhztsdnzablelaf.supabase.co';

const SUPABASE_KEY =
  'sb_publishable_PHyvEyFmkYgaAHdHOh1RCw_kwB7FLRo';

let shop = null;
let wearing = null;
let selected = null;
let slot = 'hair';
let busy = false;
let reauthBusy = false;

function say(message, error = false) {
  $('status').textContent = message;
  $('status').style.color =
    error ? '#b42318' : '';
}

async function rpc(name, body) {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/rpc/${name}`,
    {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    }
  );

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.message ||
      data?.details ||
      data?.hint ||
      '서버 요청에 실패했어요.'
    );
  }

  return data;
}

const level = () =>
  Number(shop?.level?.level ?? shop?.level ?? 1);

const RARITY = { common: '일반', rare: '희귀', legend: '전설', developer: 'Developer', tester: 'Tester', event: '이벤트 한정' };

const rarityOf = item => {
  const value = String(item?.rarity || 'common').toLowerCase();
  return RARITY[value] ? value : 'common';
};

/*
 * 개발자·테스터 아이템은 서버에서 '계정 권한'과 '은행 인증(로그인 세션)'을 함께 확인합니다.
 * 인증이 만료되면 진짜 개발자여도 권한이 없는 것처럼 막히므로, 두 경우를 나눠 보여 줍니다.
 */
const roleOf = item => {
  const value = rarityOf(item);
  return value === 'developer' || value === 'tester' ? value : null;
};
const roleLabel = item => roleOf(item) === 'tester' ? 'Tester' : 'Developer';
const roleAllowed = item =>
  roleOf(item) === 'developer'
    ? shop?.developer_allowed === true
    : roleOf(item) === 'tester'
      ? shop?.tester_allowed === true
      : true;

const hasRoleInAccount = item =>
  roleOf(item) === 'developer'
    ? shop?.developer_role === true || profile?.is_developer === true
    : shop?.tester_role === true || shop?.developer_role === true || profile?.is_developer === true;

/* 권한은 있는데 은행 인증이 없거나 만료돼서 막힌 상태 */
const roleAuthStuck = item => {
  if (!roleOf(item) || roleAllowed(item) || shop?.auth_ok === true) return false;
  return hasRoleInAccount(item);
};

/* 계정에 권한 자체가 없어서 살 수 없는 상태 */
const devLocked = item => roleOf(item) !== null && !roleAllowed(item) && !roleAuthStuck(item);
const devMessage = item => roleAuthStuck(item)
  ? `${roleLabel(item)} 아이템 · 인증이 필요해요`
  : `이 아이템은 ${roleLabel(item)}만 살 수 있습니다`;
const owned = id =>
  (shop?.wardrobe || []).some(x => x.id === id);

const validItems = () =>
  (shop?.items || []).filter(
    item => PARTS[item.slot]?.[item.id]
  );

/*
 * 서버(_gemu_sanitize_avatar)가 매 조회마다 현재 권한으로 거르지만,
 * 캐시된 응답·이전 화면에 남은 등급 제한(Developer/Tester) 아이템도
 * 계정 권한 기준으로 한 번 더 막는다. 소유 기록은 그대로 두고 표시·착용만 해제.
 */
function sanitizeWearing(avatar, s) {
  const out = normalize(avatar);
  const byId = new Map((s?.items || []).map(item => [item.id, item]));
  for (const slot of SLOTS) {
    const rarity = rarityOf(byId.get(out[slot]));
    if (rarity === 'developer' && s?.developer_role !== true) {
      out[slot] = DEFAULTS[slot];
    } else if (rarity === 'tester' &&
      !(s?.tester_role === true || s?.developer_role === true)) {
      out[slot] = DEFAULTS[slot];
    }
  }
  return out;
}

function drawPreview() {
  const look = selected
    ? {
        ...wearing,
        [selected.slot]: selected.id
      }
    : wearing;

  mountAvatar(
    $('preview'),
    look,
    160,
    {
      label: '내 캐릭터',
      live: true
    }
  );

  $('selected-name').textContent = selected
    ? (rarityOf(selected) === 'event'
        ? `${selected.name} · 이벤트 한정 · 기념 페이지에서 획득`
        : `${selected.name}${rarityOf(selected) !== 'common' ? ` · ${RARITY[rarityOf(selected)]}` : ''} · ${selected.price}코인`)
    : '아이템을 골라 보세요.';

  const button = $('action');
  button.disabled = !selected || busy;

  if (!selected) {
    button.textContent = '아이템 선택';
  } else if (devLocked(selected)) {
    button.textContent = devMessage(selected);
    button.disabled = true;
  } else if (
    wearing[selected.slot] === selected.id
  ) {
    button.textContent = '착용 중';
  } else if (owned(selected.id)) {
    button.textContent = roleAuthStuck(selected) ? '인증하고 착용' : '착용하기';
  } else if (roleAuthStuck(selected)) {
    button.textContent = '인증하고 구매';
  } else if (selected.min_level > level()) {
    button.textContent =
      `레벨 ${selected.min_level}부터`;
    button.disabled = true;
  } else if (shop.coins < selected.price) {
    button.textContent = '현금 부족';
    button.disabled = true;
  } else {
    button.textContent =
      `${selected.price}코인으로 구매`;
  }
}

function drawTabs() {
  $('tabs').innerHTML = SLOTS
    .filter(slotName =>
      validItems().some(
        item => item.slot === slotName
      )
    )
    .map(slotName => `
      <button
        class="btn btn-line"
        role="tab"
        aria-selected="${slotName === slot}"
        data-slot="${slotName}"
        type="button">
        ${SLOT_NAMES[slotName]}
      </button>
    `)
    .join('');
}

function drawItems() {
  const list = validItems().filter(
    item => item.slot === slot
  );

  $('items').innerHTML = list.map(item => {
    const worn =
      wearing[item.slot] === item.id;

    const has = owned(item.id);

    const locked =
      (!has && devLocked(item)) || (!has && item.min_level > level());

    const foot = worn
      ? '착용 중'
      : has
        ? '보유 중'
        : devLocked(item)
          ? devMessage(item)
          : roleAuthStuck(item)
            ? `인증 필요 · ${item.price} 코인`
            : item.min_level > level()
              ? `레벨 ${item.min_level}부터`
              : `${item.price} 코인`;

    const rarity = rarityOf(item);

    return `
      <button
        type="button"
        class="shop-item r-${rarity}${locked ? ' is-locked' : ''}"
        data-id="${item.id}"
        aria-pressed="${selected?.id === item.id}">
        ${rarity !== 'common' ? `<span class="shop-rarity">${RARITY[rarity]}</span>` : ''}
        ${avatarSVG(
          {
            ...wearing,
            [item.slot]: item.id
          },
          90,
          { label: item.name }
        )}
        <strong>${item.name}</strong>
        <small>${foot}</small>
      </button>
    `;
  }).join('') ||
    '<p>이 칸에 표시할 아이템이 없어요.</p>';
}

function render() {
  $('shop').classList.remove('hidden');

  $('hello').textContent =
    `${shop.nickname || profile.nickname}님의 캐릭터`;

  $('coins').textContent = shop.coins;
  $('level').textContent = level();

  drawTabs();
  drawItems();
  drawPreview();
}

async function load() {
  try {
    const result = await rpc(
      'get_game_shop_roles_20261210',
      {
        p_token: getBankToken(), p_profile_id: profile.id
      }
    );

    if (!result?.ok) {
      throw new Error(
        result?.message ||
        '상점을 불러오지 못했어요.'
      );
    }

    shop = result;
    wearing = sanitizeWearing(result.avatar, shop);

    render();

    if (needsReauth()) openReauth(false);
  } catch (error) {
    say(
      `${error.message} · Supabase SQL 쿼리를 실행했는지 확인해 주세요.`,
      true
    );
  }
}

$('tabs').addEventListener('click', event => {
  const button =
    event.target.closest('[data-slot]');

  if (!button) return;

  slot = button.dataset.slot;
  selected = null;

  drawTabs();
  drawItems();
  drawPreview();
});

$('items').addEventListener('click', event => {
  const button =
    event.target.closest('[data-id]');

  if (!button) return;

  selected = validItems().find(
    item => item.id === button.dataset.id
  ) || null;

  drawItems();
  drawPreview();
});

$('cancel').addEventListener('click', () => {
  selected = null;

  drawItems();
  drawPreview();

  say('미리보기를 취소했어요.');
});

$('action').addEventListener(
  'click',
  async () => {
    if (
      !selected || devLocked(selected) ||
      busy ||
      wearing[selected.slot] === selected.id
    ) {
      return;
    }

    // 권한은 있는데 은행 인증이 만료된 경우: 비밀번호로 다시 인증한 뒤 구매·착용합니다.
    if (roleAuthStuck(selected)) {
      openReauth();
      return;
    }

    const item = selected;

    busy = true;
    drawPreview();

    try {
      // 보유하지 않은 아이템만 구매
      if (!owned(item.id)) {
        const bought = await rpc(
          'buy_game_avatar_item_roles_20261210',
          {
            p_token: getBankToken(), p_profile_id: profile.id,
            p_item_id: item.id
          }
        );

        if (!bought?.ok) {
          throw new Error(
            bought?.message ||
            '구매하지 못했어요.'
          );
        }

        shop.coins = Number(bought.coins);

        shop.wardrobe = [
          ...(shop.wardrobe || []),
          {
            id: item.id,
            slot: item.slot
          }
        ];

        item.owned = true;
      }

      // 서버에 캐릭터 외형 저장
      const saved = await rpc(
        'save_game_avatar_roles_20261210',
        {
          p_token: getBankToken(), p_profile_id: profile.id,
          p_avatar: {
            ...wearing,
            [item.slot]: item.id
          }
        }
      );

      if (!saved?.ok) {
        throw new Error(
          saved?.message ||
          '캐릭터를 저장하지 못했어요.'
        );
      }

      wearing = sanitizeWearing(saved.avatar, shop);
      selected = null;

      // 화면에 표시되는 코인 값 동기화
      profile.coins = shop.coins;

      localStorage.setItem(
        'arcade-profile',
        JSON.stringify(profile)
      );

      say(`${item.name} 저장 완료!`);

      render();

    } catch (error) {
      say(error.message, true);
      await refreshShop();

    } finally {
      busy = false;
      drawPreview();
    }
  }
);

async function refreshShop() {
  try {
    shop = await rpc(
      'get_game_shop_roles_20261210',
      {
        p_token: getBankToken(), p_profile_id: profile.id
      }
    );

    wearing = sanitizeWearing(shop.avatar, shop);
    render();

  } catch (error) {
    say(error.message, true);
  }
}

/* ---------- 개발자·테스터 아이템: 비밀번호로 다시 인증 ---------- */
const needsReauth = () =>
  (shop?.items || []).some(item => roleAuthStuck(item));

function openReauth(focus = true) {
  $('reauth').classList.remove('hidden');
  say('개발자·테스터 아이템은 비밀번호로 한 번 더 인증해야 사고 쓸 수 있어요.');
  if (focus) $('reauth-password').focus();
}

function closeReauth() {
  $('reauth').classList.add('hidden');
  $('reauth-password').value = '';
}

$('reauth').addEventListener('submit', async event => {
  event.preventDefault();
  if (reauthBusy) return;
  const password = $('reauth-password').value;
  if (!/^[A-Za-z0-9]{4,8}$/.test(password)) {
    say('비밀번호는 영어와 숫자 4~8글자예요.', true);
    return;
  }
  reauthBusy = true;
  $('reauth-submit').disabled = true;
  try {
    const result = await loginAccount(profile.nickname, password);
    if (result?.profile?.id !== profile.id) {
      throw new Error('계정이 바뀌었어요. 홈에서 다시 로그인해 주세요.');
    }
    saveSession({ ...profile, ...result.profile, authVersion: 2 });
    Object.assign(profile, result.profile);
    saveBankToken(profile.id, result.bank_token);
    closeReauth();
    await load();
    say('인증했어요! 이제 개발자·테스터 아이템을 사고 쓸 수 있어요.');
  } catch (error) {
    say(error.message, true);
  } finally {
    reauthBusy = false;
    $('reauth-submit').disabled = false;
  }
});

$('reauth-cancel').addEventListener('click', closeReauth);

load();

// 상점 화면으로 돌아오면 권한 회수·해제를 바로 반영한다.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !shop || busy || reauthBusy) return;
  if (!$('reauth').classList.contains('hidden')) return;
  refreshShop();
});


/* 게임 아이템: 원래 꾸미기 상점 기능과 분리 */
let chessShopData = null;
let chessSelectedId = null;
let chessShopBusy = false;
const GAME_SKIN_VISUALS = {
  glass: {light:'#EEF3FB',dark:'#8EA7D6'},
  wood: {light:'#F0D9B5',dark:'#B58863'},
  green: {light:'#EEEED2',dark:'#769656'},
  ink: {light:'#F6F6F4',dark:'#C9C9C4'},
  neon: {light:'#2B3350',dark:'#1A2038'},
  candy: {light:'#FFF1F6',dark:'#FFC7DE'},
  marble: {light:'#F7F5F1',dark:'#C9C6C0'},
  retro: {light:'#9BBC0F',dark:'#306230'},
  cosmic: {light:'#2A2F5B',dark:'#161A38'},
  paper: {light:'#E7DCC4',dark:'#C9B892'}
};
function miniChessBoard(id) {
  const c = GAME_SKIN_VISUALS[id] || GAME_SKIN_VISUALS.ink;
  const figures = ['♜','','♞','','','♙','','♕','','','♟','','♖','','','♔'];
  return `<span class="chess-skin-mini" aria-hidden="true">${figures.map((figure, i) =>
    `<span style="background:${(Math.floor(i/4)+i%4)%2 ? c.dark : c.light};color:${i<8?'#202020':'#fff'};text-shadow:0 1px 2px #444">${figure}</span>`
  ).join('')}</span>`;
}
async function loadChessShop() {
  try {
    const data = await rpc('get_chess_skins',{p_profile_id:profile.id});
    if (!data?.ok) throw Error(data?.message || '체스 스킨을 불러오지 못했어요.');
    chessShopData = data;
    renderChessShop();
  } catch(error) {
    $('chess-shop-status').textContent = `스킨 목록 조회 실패: ${error.message} · 신규 스킨 SQL 적용 여부를 확인해 주세요.`;
  }
}
function renderChessShop() {
  if (!chessShopData) return;
  $('chess-shop-coins').textContent = chessShopData.coins;
  $('chess-shop-items').innerHTML = chessShopData.skins.map(s => {
    const defaultSkin = s.id === 'ink';
    const ownedSkin = defaultSkin || s.owned;
    return `<button type="button" class="shop-item chess-skin-card" data-chess-skin="${s.id}"
      aria-pressed="${chessSelectedId===s.id}" ${chessShopBusy?'disabled':''}>
      ${miniChessBoard(s.id)}<strong>${s.name}</strong>
      <small>${defaultSkin?'기본 지급':ownedSkin?'구매 완료':`${s.price}코인`}</small>
    </button>`;
  }).join('');
}
$('category-decoration').addEventListener('click', () => showCategory('decoration'));
$('category-game').addEventListener('click', () => showCategory('game'));
function showCategory(category) {
  const isGame = category === 'game';
  $('decoration-section').hidden = isGame;
  $('game-section').hidden = !isGame;
  $('category-decoration').setAttribute('aria-selected', String(!isGame));
  $('category-game').setAttribute('aria-selected', String(isGame));
  if (isGame) { loadChessShop(); loadCardShop(); loadAircraftShop(); }
}
$('game-tab-skins').addEventListener('click', () => showGameTab('skins'));
$('game-tab-cards').addEventListener('click', () => showGameTab('cards'));
$('game-tab-tools').addEventListener('click', () => showGameTab('tools'));
$('game-tab-aircraft').addEventListener('click', () => showGameTab('aircraft'));
function showGameTab(type) {
  $('chess-shop-view').hidden = type !== 'skins';
  $('card-shop-view').hidden = type !== 'cards';
  $('aircraft-shop-view').hidden = type !== 'aircraft';
  $('game-tools-view').hidden = type !== 'tools';
  $('game-tab-skins').setAttribute('aria-selected', String(type === 'skins'));
  $('game-tab-cards').setAttribute('aria-selected', String(type === 'cards'));
  $('game-tab-aircraft').setAttribute('aria-selected', String(type === 'aircraft'));
  $('game-tab-tools').setAttribute('aria-selected', String(type === 'tools'));
  if (type === 'aircraft') loadAircraftShop();
}
$('chess-shop-items').addEventListener('click', async event => {
  const button = event.target.closest('[data-chess-skin]');
  if (!button || chessShopBusy || !chessShopData) return;
  const item = chessShopData.skins.find(s => s.id === button.dataset.chessSkin);
  if (!item) return;
  chessSelectedId = item.id;
  renderChessShop();
  if (item.owned || item.id === 'ink') {
    $('chess-shop-status').textContent = `${item.name}은(는) 이미 보유 중이에요. 체스 게임에서 선택할 수 있어요.`;
    return;
  }
  if (Number(chessShopData.coins) < item.price) {
    $('chess-shop-status').textContent = '현금이 부족해요. 은행에서 출금할 수 있어요.'; return;
  }
  if (!confirm(`${item.name} 스킨을 ${item.price}코인으로 구매할까요?`)) return;
  chessShopBusy = true;
  renderChessShop();
  try {
    const bought = await rpc('buy_chess_skin',{p_profile_id:profile.id,p_skin_id:item.id});
    if (!bought?.ok) throw Error(bought?.message || '구매할 수 없어요.');
    item.owned = true;
    chessShopData.coins = Number(bought.coins);
    shop.coins = Number(bought.coins);
    $('coins').textContent = shop.coins;
    profile.coins = shop.coins;
    localStorage.setItem('arcade-profile', JSON.stringify(profile));
    $('chess-shop-status').textContent = `${item.name} 구매 완료! 체스 게임에서 선택해 보세요.`;
  } catch (error) {
    $('chess-shop-status').textContent = `구매 실패: ${error.message}`;
    await loadChessShop();
  } finally {
    chessShopBusy = false;
    renderChessShop();
  }
});

// 포커 카드 스킨: 게임 아이템 > 카드 스킨
let cardShopData = null;
let cardSelectedId = null;
let cardShopBusy = false;

async function loadCardShop() {
  try {
    const data = await fetchOwnedCardSkins(profile.id);
    if (!data?.ok) throw Error(data?.message || '카드 스킨을 불러오지 못했어요.');
    cardShopData = data;
    renderCardShop();
  } catch (error) {
    // SQL(50번)이 아직 없어도 기본 카드 안내만 보여 주고 상점은 계속 쓸 수 있게 합니다.
    cardShopData = null;
    $('card-shop-coins').textContent = shop ? shop.coins : '-';
    $('card-shop-items').innerHTML = CARD_SKINS.map(s => `
      <button type="button" class="shop-item" data-card-skin="${s.id}"
        aria-pressed="${storedCardSkinId(profile.id) === s.id}">
        ${cardSkinPreview(s.id, 40)}
        <strong>${s.name}</strong>
        <small>${s.isDefault ? '기본 지급' : `${s.price}코인`}</small>
      </button>`).join('');
    $('card-shop-status').textContent = `카드 스킨 목록을 서버에서 불러오지 못했어요(${error.message}) · 기본 카드는 그대로 사용할 수 있어요.`;
    renderCardShop();
  }
}

function cardOwned(skinId) {
  if (!cardShopData) return skinId === 'classic';
  return skinId === 'classic' || cardShopData.skins.some(s => s.id === skinId && s.owned);
}

function renderCardShop() {
  const current = storedCardSkinId(profile.id);
  $('card-shop-coins').textContent = cardShopData ? cardShopData.coins : (shop ? shop.coins : '-');
  $('card-shop-items').innerHTML = CARD_SKINS.map(s => {
    const ownedSkin = cardOwned(s.id);
    const serverSkin = cardShopData?.skins.find(x => x.id === s.id);
    const price = serverSkin ? Number(serverSkin.price) : s.price;
    const foot = current === s.id
      ? '착용 중'
      : s.isDefault
        ? '기본 지급'
        : ownedSkin
          ? '구매 완료 · 눌러서 착용'
          : `${price}코인`;
    return `<button type="button" class="shop-item" data-card-skin="${s.id}"
      aria-pressed="${current === s.id}" ${cardShopBusy ? 'disabled' : ''}>
      ${cardSkinPreview(s.id, 40)}
      <strong>${s.name}</strong>
      <small>${foot}</small>
    </button>`;
  }).join('');
}

$('card-shop-items').addEventListener('click', async event => {
  const button = event.target.closest('[data-card-skin]');
  if (!button || cardShopBusy) return;
  const item = CARD_SKINS.find(s => s.id === button.dataset.cardSkin);
  if (!item) return;

  // 이미 있는 스킨은 바로 착용
  if (cardOwned(item.id)) {
    applyCardSkin(item.id, { persist: true, profileId: profile.id });
    renderCardShop();
    $('card-shop-status').textContent = `${item.name} 스킨을 착용했어요. 카드게임 4종에 바로 적용됩니다.`;
    return;
  }

  if (!cardShopData) {
    $('card-shop-status').textContent = '카드 스킨 구매는 50번 SQL 적용 후 사용할 수 있어요.';
    return;
  }

  const serverSkin = cardShopData.skins.find(x => x.id === item.id);
  const price = serverSkin ? Number(serverSkin.price) : item.price;
  if (Number(cardShopData.coins) < price) {
    $('card-shop-status').textContent = '현금이 부족해요. 은행에서 출금할 수 있어요.';
    return;
  }
  if (!confirm(`${item.name} 카드 스킨을 ${price}코인으로 구매할까요?`)) return;

  cardShopBusy = true;
  renderCardShop();
  try {
    const bought = await buyCardSkin(profile.id, item.id);
    if (!bought?.ok) throw Error(bought?.message || '구매할 수 없어요.');
    cardShopData.coins = Number(bought.coins);
    const boughtSkin = cardShopData.skins.find(x => x.id === item.id);
    if (boughtSkin) boughtSkin.owned = true;
    shop.coins = Number(bought.coins);
    $('coins').textContent = shop.coins;
    profile.coins = shop.coins;
    localStorage.setItem('arcade-profile', JSON.stringify(profile));
    applyCardSkin(item.id, { persist: true, profileId: profile.id });
    $('card-shop-status').textContent = `${item.name} 구매 완료! 바로 착용했어요.`;
  } catch (error) {
    $('card-shop-status').textContent = `구매 실패: ${error.message}`;
    await loadCardShop();
  } finally {
    cardShopBusy = false;
    renderCardShop();
  }
});

// 공용 무르기 도구: 게임 아이템 > 게임 도구
// 가격·수량은 서버(game_shop_tools) 기준, 서버를 못 읽으면 25코인·5개로 동작합니다.
let undoToolPrice = 25;
let undoToolQuantity = 5;
async function loadUndoToolPrice() {
  try {
    const data = await rpc('get_shop_tool_prices', {});
    const tool = (data?.tools || []).find(t => t.id === 'undo5');
    if (tool) {
      undoToolPrice = Number(tool.price);
      undoToolQuantity = Number(tool.quantity) || 5;
    }
  } catch {
    // SQL 미적용 · 오프라인: 기본값 유지
  }
  $('undo-shop-price').textContent = undoToolPrice;
  $('undo-shop-buy').textContent = `${undoToolQuantity}개 구매 (${undoToolPrice}코인)`;
}

const showUndoQty=async()=>{
  try{$('undo-shop-quantity').textContent=await window.UndoTool.balance();}
  catch(e){$('undo-shop-status').textContent=e.message;}
};
$('game-tab-tools').addEventListener('click',showUndoQty);
$('game-tab-tools').addEventListener('click',loadUndoToolPrice);
$('undo-shop-buy').addEventListener('click',async()=>{
  const b=$('undo-shop-buy'); if(b.disabled)return;
  if(!confirm(`${undoToolPrice}코인으로 공용 무르기 도구 ${undoToolQuantity}개를 구매할까요?`))return;
  b.disabled=true;
  try{
    const v=await window.UndoTool.buy();
    $('undo-shop-quantity').textContent=v.quantity;
    $('undo-shop-status').textContent=`구매 완료! 공용 무르기 도구 ${undoToolQuantity}개를 받았어요.`;
    if(shop){shop.coins=v.coins;$('coins').textContent=v.coins;}
    if(chessShopData){chessShopData.coins=v.coins;renderChessShop();}
    if(cardShopData){cardShopData.coins=v.coins;renderCardShop();}
    else{$('card-shop-coins').textContent=v.coins;}
  }catch(e){$('undo-shop-status').textContent='구매 실패: '+e.message;}
  finally{b.disabled=false;}
});


/* =========================================================
   항공기: 게임 아이템 > 항공기 (착륙 시뮬레이터 3D 기체 해금)
   ========================================================= */
let aircraftShopData = null;
let aircraftShopBusy = false;

function aircraftFallback() {
  return {
    ok: true,
    coins: shop ? shop.coins : 0,
    aircraft: AIRCRAFT.map(a => ({
      id: a.id, name: a.name, maker: a.maker, price: a.price,
      description: a.seats + '석', is_default: a.isDefault,
      owned: a.isDefault
    }))
  };
}

async function loadAircraftShop() {
  const box = $('aircraft-shop-items');
  if (!box) return;
  try {
    const data = await rpc('get_aircraft_catalog', { p_nickname: profile.nickname });
    if (!data?.ok) throw new Error(data?.message || '기체 목록을 불러오지 못했어요.');
    aircraftShopData = data;
    $('aircraft-shop-status').textContent = '';
  } catch (error) {
    aircraftShopData = aircraftFallback();
    $('aircraft-shop-status').textContent = `기체 목록을 서버에서 불러오지 못했어요 (${error.message}) · 51번 SQL을 실행하면 구매할 수 있어요.`;
  }
  renderAircraftShop();
}

function renderAircraftShop() {
  const box = $('aircraft-shop-items');
  if (!box || !aircraftShopData) return;
  $('aircraft-shop-coins').textContent = aircraftShopData.coins ?? '-';
  box.innerHTML = aircraftShopData.aircraft.map(a => {
    const spec = AIRCRAFT.find(x => x.id === a.id);
    const owned = a.owned || a.is_default;
    const foot = owned ? (a.is_default ? '기본 지급' : '보유 중 · 착륙 3D에서 선택') : `🪙 ${a.price}코인`;
    return `<button type="button" class="shop-item aircraft-shop-card" data-aircraft-shop="${a.id}" ${aircraftShopBusy ? 'disabled' : ''}>
      <div class="aircraft-thumb">${spec ? planeSVG(spec, 84) : '✈️'}</div>
      <strong>${a.name}</strong>
      <small>${a.maker || ''} · ${a.description || ''}</small>
      <small>${foot}</small>
    </button>`;
  }).join('');
}

$('aircraft-shop-items').addEventListener('click', async event => {
  const btn = event.target.closest('[data-aircraft-shop]');
  if (!btn || aircraftShopBusy || !aircraftShopData) return;
  const item = aircraftShopData.aircraft.find(a => a.id === btn.dataset.aircraftShop);
  if (!item) return;
  if (item.owned || item.is_default) {
    $('aircraft-shop-status').textContent = `${item.name}은(는) 이미 보유 중이에요. 착륙 시뮬레이터에서 선택할 수 있어요.`;
    return;
  }
  if (Number(aircraftShopData.coins) < Number(item.price)) {
    $('aircraft-shop-status').textContent = '현금이 부족해요. 은행에서 출금할 수 있어요.';
    return;
  }
  if (!confirm(`${item.name} 기체를 ${item.price}코인으로 구매할까요?`)) return;
  aircraftShopBusy = true;
  renderAircraftShop();
  try {
    const bought = await rpc('buy_aircraft', { p_nickname: profile.nickname, p_aircraft_id: item.id });
    if (!bought?.ok) throw new Error(bought?.message || '구매할 수 없어요.');
    item.owned = true;
    aircraftShopData.coins = Number(bought.coins);
    if (shop) { shop.coins = Number(bought.coins); $('coins').textContent = shop.coins; }
    profile.coins = Number(bought.coins);
    localStorage.setItem('arcade-profile', JSON.stringify(profile));
    $('aircraft-shop-status').textContent = `${item.name} 구매 완료! 비행기 착륙시키기 3D에서 선택해 보세요.`;
  } catch (error) {
    $('aircraft-shop-status').textContent = `구매 실패: ${error.message}`;
    await loadAircraftShop();
  } finally {
    aircraftShopBusy = false;
    renderAircraftShop();
  }
});

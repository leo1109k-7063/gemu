/* =========================================================
   교사 페이지 · 상점 가격 관리
   ---------------------------------------------------------
   · 꾸미기 아이템 · 체스 스킨 · 카드 스킨 · 게임 도구의 가격을 한 화면에서 조정합니다.
   · 서버: supabase-working/50_shop_teacher_price_and_card_skins.sql
     (교사 코드 확인은 기존 teacher_code_valid 를 그대로 씁니다)
   · SQL 을 아직 실행하지 않았으면 안내 문구만 보이고 다른 교사 기능은 그대로 동작합니다.
   ========================================================= */
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

const $ = id => document.getElementById(id);

const rpcUrl = name => `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${name}`;

/* game-api.js 를 거치지 않고 바로 호출합니다.
   (예전에 브라우저에 저장된 game-api.js 가 남아 있어도 교사 페이지가 깨지지 않게 하기 위해서입니다) */
async function rpc(name, body) {
  let response;
  try {
    response = await fetch(rpcUrl(name), {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error('서버에 연결하지 못했습니다.');
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.message || data?.details || data?.hint || '서버 요청에 실패했습니다.'
    );
  }
  if (data?.ok === false) {
    throw new Error(data?.message || '요청에 실패했습니다.');
  }
  return data;
}

const teacherGetShopPrices = code =>
  rpc('teacher_get_shop_prices', { p_code: code });

const teacherSetShopPrice = (code, kind, itemId, price) =>
  rpc('teacher_set_shop_price', {
    p_code: code,
    p_kind: kind,
    p_item_id: itemId,
    p_price: price
  });

const GROUP_LABEL = {
  avatar: '꾸미기 아이템',
  chess_skin: '체스 스킨',
  card_skin: '카드 스킨',
  tool: '게임 도구',
  aircraft: '항공기'
};

const groupHint = {
  avatar: '아바타 부품 전체 · 상점·마이페이지 가격이 함께 바뀝니다.',
  chess_skin: '체스 스킨 · 구매 금액이 바로 바뀝니다.',
  card_skin: '포커 카드 스킨 · 구매 금액이 바로 바뀝니다.',
  tool: '공용 무르기 도구 묶음 · 구매 금액이 바로 바뀝니다.',
  aircraft: '착륙 시뮬레이터 3D 기체 · 상점 구매 가격이 바로 바뀝니다.'
};

let teacherCode = '';
let groups = null;
let bound = false;
let loading = false;

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

function say(text, error = false) {
  const el = $('shopPricesStatus');
  if (!el) return;
  el.textContent = text;
  el.style.color = error ? '#b42318' : '';
}

function sqlMissing(error) {
  const message = error?.message || '';
  return /Could not find the function|schema cache|PGRST202|404/i.test(message);
}

function itemLabel(kind, item) {
  const name = item.name || item.title || item.id;
  const bits = [item.id];
  if (kind === 'avatar' && item.slot) bits.push(item.slot);
  if (kind === 'chess_skin' && item.is_default) bits.push('기본 지급');
  if (kind === 'card_skin' && item.is_default) bits.push('기본 지급');
  return {
    name,
    detail: bits.filter(Boolean).join(' · '),
    free: Boolean(item.is_default),
    active: item.active !== false
  };
}

function renderRow(kind, item) {
  const info = itemLabel(kind, item);
  const price = Number(item.price ?? 0);
  return `
    <div class="price-row" data-kind="${esc(kind)}" data-id="${esc(item.id)}" data-price="${price}">
      <span class="price-name">${esc(info.name)}<small>${esc(info.detail)}</small></span>
      <input class="price-input" type="number" min="0" max="100000" step="1"
        value="${price}" ${info.free ? 'disabled' : ''}
        aria-label="${esc(info.name)} 가격">
      <button class="btn btn-line price-save" type="button" ${info.free ? 'disabled' : ''}>저장</button>
      <span class="price-state" role="status">${info.free ? '기본 지급' : ''}</span>
    </div>`;
}

function render() {
  const box = $('shopPricesGroups');
  if (!box) return;

  if (!groups?.length) {
    box.innerHTML = '<p>표시할 상점 품목이 없어요.</p>';
    return;
  }

  box.innerHTML = groups.map(group => {
    const kind = group.kind;
    const items = Array.isArray(group.items) ? group.items : [];
    const label = GROUP_LABEL[kind] || group.label || kind;
    const rows = items.map(item => renderRow(kind, item)).join('');
    const open = kind === 'avatar' ? '' : ' open';
    return `
      <details class="price-group"${open}>
        <summary>
          <strong>${esc(label)}</strong>
          <span class="price-count">${items.length}개</span>
          <span class="price-hint">${esc(groupHint[kind] || '')}</span>
        </summary>
        <div class="price-rows">${rows || '<p>품목이 없어요.</p>'}</div>
      </details>`;
  }).join('');

  box.querySelectorAll('.price-row').forEach(row => {
    const input = row.querySelector('.price-input');
    const button = row.querySelector('.price-save');
    const state = row.querySelector('.price-state');

    const save = async () => {
      const value = Number(input.value);
      if (!Number.isInteger(value) || value < 0 || value > 100000) {
        state.textContent = '0~100000 사이 정수로 넣어 주세요.';
        state.style.color = '#b42318';
        return;
      }
      const kind = row.dataset.kind;
      const id = row.dataset.id;
      if (String(value) === row.dataset.price) {
        state.textContent = '바뀐 가격이 없어요.';
        state.style.color = '';
        return;
      }

      button.disabled = true;
      state.style.color = '';
      state.textContent = '저장 중…';
      try {
        const result = await teacherSetShopPrice(teacherCode, kind, id, value);
        if (result?.ok === false) throw new Error(result.message || '저장하지 못했습니다.');
        row.dataset.price = String(value);
        state.textContent = '저장 완료';
        state.style.color = '#157347';
        const shownName = row.querySelector('.price-name')?.textContent?.split('\n')[0]?.trim() || id;
        say(`${shownName} 가격을 ${value}코인으로 저장했어요.`);
      } catch (error) {
        state.style.color = '#b42318';
        state.textContent = sqlMissing(error)
          ? '50번 SQL을 먼저 실행해 주세요.'
          : (error.message || '저장하지 못했습니다.');
      } finally {
        button.disabled = false;
      }
    };

    button.addEventListener('click', save);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); save(); }
    });
  });
}

function applyFilter() {
  const keyword = ($('shopPriceSearch')?.value || '').trim().toLowerCase();
  document.querySelectorAll('#shopPricesGroups .price-row').forEach(row => {
    const text = row.textContent.toLowerCase();
    row.hidden = Boolean(keyword) && !text.includes(keyword);
  });
  document.querySelectorAll('#shopPricesGroups .price-group').forEach(group => {
    const visible = [...group.querySelectorAll('.price-row')].some(row => !row.hidden);
    group.hidden = Boolean(keyword) && !visible;
    if (keyword) group.open = true;
  });
}

export async function loadShopPrices(code = teacherCode) {
  teacherCode = code || teacherCode;
  const box = $('shopPricesGroups');
  if (!box || loading) return;

  if (!teacherCode) {
    say('교사 코드를 먼저 확인해 주세요.', true);
    return;
  }

  loading = true;
  say('상점 가격 목록을 불러오는 중…');
  try {
    const data = await teacherGetShopPrices(teacherCode);
    if (data?.ok === false) throw new Error(data.message || '가격 목록을 불러오지 못했습니다.');
    groups = data.groups || [];
    render();
    say(`상점 품목 ${groups.reduce((n, g) => n + (g.items?.length || 0), 0)}개의 가격을 불러왔어요.`);
  } catch (error) {
    groups = null;
    box.innerHTML = '';
    if (sqlMissing(error)) {
      say('상점 가격 관리 기능은 50번 SQL을 Supabase SQL Editor에서 실행한 뒤 사용할 수 있어요. (supabase-working/50_shop_teacher_price_and_card_skins.sql)', true);
    } else {
      say(error.message || '가격 목록을 불러오지 못했습니다.', true);
    }
  } finally {
    loading = false;
  }
}

/** 교사 코드가 확인된 뒤에 한 번만 연결합니다. */
export function initShopPrices(code) {
  teacherCode = code || teacherCode;
  if (!bound) {
    bound = true;
    $('loadShopPrices')?.addEventListener('click', () => loadShopPrices());
    $('shopPriceSearch')?.addEventListener('input', applyFilter);
  }
  return loadShopPrices();
}

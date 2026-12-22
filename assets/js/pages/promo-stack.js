// 홈·카지노 광고 팝업 겹침 스택.
//  - 열려 있는 광고 모달 여러 장을 동시에 띄우고 z-index 순서대로 겹쳐 쌓습니다.
//  - 맨 위(front) 카드 하나만 조작할 수 있고, 그 카드가 닫히면 바로 뒤의 카드가 front로 드러납니다.
//  - 가려져 있는(front가 아닌) 팝업은 onBack, 맨 위로 드러나면 onFront를 호출합니다.
//    (도박 근절 영상은 가려져 있는 동안 일시정지·대기했다가 드러나면 재생·카운트다운을 시작합니다.)
//  - 페널티 안내 팝업(#penalty-notice)은 z-index 10003으로 항상 이 스택(10002 이하)보다 위에 있습니다.

const items = new Map(); // id -> { id, el, priority, onFront, onBack }
let order = []; // front가 [0]. priority 내림차순
let currentFront = null;
let nextZ = 10002;

function sortOrder() {
  order.sort((a, b) => (b.priority - a.priority) || (a.seq - b.seq));
}

function apply() {
  const front = order[0] || null;
  order.forEach((item, idx) => {
    const isFront = idx === 0;
    const { el } = item;
    el.classList.toggle('promo-front', isFront);
    el.classList.toggle('promo-back', !isFront);
    el.dataset.stack = isFront ? 'front' : 'back';
    el.style.zIndex = String(nextZ - Math.min(idx, 20));
    // 맨 위 카드만 포커스·조작 가능
    if ('inert' in el) el.inert = !isFront;
    if (isFront) el.removeAttribute('aria-hidden');
    else el.setAttribute('aria-hidden', 'true');
  });
  const prevFront = currentFront;
  currentFront = front ? front.id : null;
  if (prevFront && prevFront !== currentFront) {
    const prev = items.get(prevFront);
    if (prev && prev.open && prev.onBack) {
      try { prev.onBack(); } catch { /* 팝업이 막혀도 스택은 유지 */ }
    }
  }
  if (currentFront && currentFront !== prevFront) {
    const cur = items.get(currentFront);
    if (cur && cur.open && cur.onFront) {
      try { cur.onFront(); } catch { /* 팝업이 막혀도 스택은 유지 */ }
    }
  }
}

let seqCounter = 0;

/** 팝업을 스택에 등록합니다. priority가 클수록 위(앞)에 놓입니다. */
export function registerPromo(id, { el, priority = 0, onFront, onBack } = {}) {
  if (!el) return;
  const prev = items.get(id);
  items.set(id, { id, el, priority, onFront, onBack, open: false, seq: prev ? prev.seq : seqCounter++ });
  el.classList.add('promo-layer');
}

/** 팝업을 열어 스택에 쌓습니다. */
export function openPromo(id) {
  const item = items.get(id);
  if (!item) return;
  item.el.hidden = false;
  if (!item.open) {
    item.open = true;
    order.push(item);
  }
  sortOrder();
  apply();
}

/** 팝업을 닫고 스택에서 뺍니다. 맨 위였으면 다음 카드가 front가 됩니다. */
export function closePromo(id) {
  const item = items.get(id);
  if (!item) return;
  item.el.hidden = true;
  if (item.open) {
    item.open = false;
    order = order.filter(it => it.id !== id);
  }
  apply();
}

export function isPromoFront(id) {
  return !!order[0] && order[0].id === id;
}

export function currentFrontPromo() {
  return currentFront;
}

export function openPromoIds() {
  return order.map(it => it.id);
}

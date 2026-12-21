// 클래식 게임 센터 — 사목(connect4) 카드를 개발자가 아니면 '개발자 전용 (일시 제한)'으로 비활성화합니다.
import { isConnect4Developer } from './connect4-access.js?v=20261221devlock1';

const card = document.querySelector('[data-connect4-card]');

function lockCard() {
  if (!card) return;
  card.classList.add('is-dev-locked');
  card.removeAttribute('href');
  card.setAttribute('aria-disabled', 'true');
  card.tabIndex = -1;
  card.dataset.devLocked = 'true';
  const badge = card.querySelector('.classic-badge');
  if (badge) badge.textContent = '개발자 전용';
  const action = card.querySelector('.classic-card-action');
  if (action) action.textContent = '개발자 전용 (일시 제한)';
  card.addEventListener('click', event => event.preventDefault());
}

async function apply() {
  if (!card) return;
  let allowed = false;
  try {
    allowed = await isConnect4Developer();
  } catch {
    allowed = false;
  }
  if (allowed) {
    card.classList.remove('is-dev-locked');
    card.dataset.devLocked = 'false';
    return;
  }
  lockCard();
}

apply();

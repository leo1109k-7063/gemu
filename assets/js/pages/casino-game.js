// 카지노 계약 패널 — 게임 화면 위에 이번 판의 칩 계약을 보여 주고 정산 상태를 안내합니다.
import * as C from '../casino-api.js?v=20261229testblock1';

const game = location.pathname.split('/').pop().replace(/\.html$/, '');
const id = C.ticketId();
const box = document.createElement('section');
box.className = 'casino-ticket-panel';
box.setAttribute('aria-live', 'polite');
document.querySelector('.cg-head').after(box);
const msg = document.createElement('p');
box.append(msg);
const detail = document.createElement('p');
box.append(detail);

function showContract(t) {
  msg.textContent = t.settled_at
    ? `이미 정산한 게임 · ${C.resultText(t)}`
    : `참가비 ${C.num(t.stake)}칩 · ${C.oddsTextFor(game, t.odds)}`;
  detail.textContent = t.settled_at
    ? '이 티켓은 정산이 끝났습니다. 그린 센터에서 새 게임을 시작하세요.'
    : '설정한 확률로 딜러 패·덱 난이도가 구성되고, 이번 판의 실제 승패(클리어·포기 포함)로 칩을 정산합니다.';
}

if (!id) {
  msg.textContent = '무료 플레이 · 기존 게임 보상 유지';
  detail.textContent = '이 페이지를 열 때 게임 안 참가 창에서 참가비를 고를 수 있습니다.';
} else {
  msg.textContent = '칩 계약을 확인하는 중…';
  detail.textContent = '이 게임에서는 기존 코인·XP 보상 대신 칩만 정산합니다.';

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn btn-line';
  retry.textContent = '계약 다시 확인';
  box.append(retry);

  // 솔리테어·프리셀은 클리어 전에는 결과가 없으므로, 포기(패배) 정산 버튼을 제공합니다.
  let giveUp = null;
  if (game === 'solitaire' || game === 'freecell') {
    giveUp = document.createElement('button');
    giveUp.type = 'button';
    giveUp.className = 'btn btn-line';
    giveUp.textContent = '포기하고 칩 정산 (패배)';
    giveUp.hidden = true;
    box.append(giveUp);
  }

  let ticket = null;
  async function load() {
    retry.disabled = true;
    try {
      ticket = await C.contract(game);
      showContract(ticket);
      retry.hidden = true;
      if (giveUp) giveUp.hidden = !!ticket.settled_at;
    } catch (e) {
      msg.textContent = C.errorText(e) + ' 그린 센터에서 다시 인증할 수 있습니다.';
      retry.hidden = false;
      if (giveUp) giveUp.hidden = true;
    } finally {
      retry.disabled = false;
    }
  }

  retry.onclick = load;

  if (giveUp) {
    giveUp.onclick = async () => {
      if (!ticket || ticket.settled_at) return;
      if (!confirm('이번 판을 포기하고 패배로 칩을 정산할까요? 참가비로 낸 칩은 돌려받지 못합니다.')) return;
      giveUp.disabled = true;
      try {
        const r = await C.settle(id, game, 'lose');
        ticket = r.ticket;
        showContract(ticket);
        giveUp.hidden = true;
        window.dispatchEvent(new CustomEvent('casino-settled', { detail: r.ticket }));
      } catch (e) {
        msg.textContent = C.errorText(e);
        giveUp.disabled = false;
      }
    };
  }

  load();
  window.addEventListener('casino-settled', e => {
    if (e.detail.id === id) {
      ticket = e.detail;
      showContract(ticket);
      if (giveUp) giveUp.hidden = true;
    }
  });
}

// 🏝️ IsleWorks — 테스터 권한 게이트(Tester/Developer) 통과 후 원본 게임 스크립트를 그대로 불러온다.
// 게임 로직(assets/js/pages/isleworks_workshops.js)은 zip 원본과 바이트 단위로 동일하며 수정하지 않는다.
import { testerStatus, testerError } from '../tester-api.js?v=63';

const $ = (id) => document.getElementById(id);
const GAME_SRC = '../assets/js/pages/isleworks_workshops.js?v=20261229isle1';

function loadGame() {
  const s = document.createElement('script');
  s.src = GAME_SRC;
  s.onerror = () => {
    $('gateStatus').textContent = '게임 스크립트를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
  };
  document.body.appendChild(s);
}

async function checkGate() {
  const gate = $('gate'), status = $('gateStatus'), frame = $('isle-frame');
  try {
    const role = await testerStatus();
    if (role && role.allowed === true) {
      gate.hidden = true;
      frame.hidden = false;
      loadGame();
    } else {
      status.textContent = 'Tester 또는 Developer 권한이 있는 계정만 이용할 수 있습니다.';
    }
  } catch (e) {
    status.textContent = testerError(e);
  }
}

checkGate();

// 🏝️ IsleWorks — 테스터 권한 게이트(Tester/Developer) + 멀티 서버 연결 필수 + 후 원본 게임 스크립트 로드
// · 이 게임은 멀티플레이 전용이다: 로그인·권한·멀티 서버(단일 공유 월드 'main') 연결이 모두 되어야만 시작한다.
// · 창작 모드는 Developer 계정만 가능하다(클라이언트 UI 숨김 + 게임 코드 생존 고정 + 서버 RPC 검증).
import { testerStatus, testerError } from '../tester-api.js?v=63';
import { createIsleNet, isleJoinWorld } from './isleworks-multi.js?v=20261231isle3';

const $ = (id) => document.getElementById(id);
const GAME_SRC = '../assets/js/pages/isleworks_workshops.js?v=20261231isle4';
let busy = false;

function loadGame() {
  const catalog=document.createElement('script');
  catalog.src='../assets/js/pages/isleworks-catalog.js?v=20261231isle4';
  catalog.onerror=()=>{$('error').style.display='grid';};
  catalog.onload=()=>{
  const s = document.createElement('script');
  s.src = GAME_SRC;
  s.onerror = () => {
    $('error').style.display='grid'; $('error').querySelector('h2').textContent='게임 스크립트를 불러오지 못했습니다. 새로고침해 주세요.';
  };
  document.body.appendChild(s);
  };
  document.body.appendChild(catalog);
}

function applyRoleUi(isDev) {
  // 창작 전환·비행 버튼은 Developer 에게만 보인다. Tester/일반은 생존 고정.
  $('modeSwitch').style.display = isDev ? '' : 'none';
  $('fly').style.display = isDev ? '' : 'none';
  if (!isDev) {
    $('hint').textContent = 'WASD 이동 · SPACE 점프 · 좌클릭 길게 채굴/공격 · 우클릭 사용/설치 · I 가방 · M 지도 · R 장치 회전';
  }
  // 멀티 전용: 로컬 솔로 시작·새 섬·내보내기·가져오기 버튼은 보이지 않는다.
  for (const id of ['new', 'export', 'import']) { const el = $(id); if (el) el.style.display = 'none'; }
}

async function checkGate() {
  if (busy) return;
  busy = true;
  const gate = $('gate'), status = $('gateStatus'), frame = $('isle-frame'), retry = $('gateRetry');
  if (retry) retry.hidden = true;
  try {
    status.textContent = '권한 확인 중…';
    const role = await testerStatus();
    if (!(role && role.allowed === true)) {
      status.textContent = 'Tester 또는 Developer 권한이 있는 계정만 이용할 수 있습니다. (IsleWorks는 멀티플레이 전용입니다)';
      busy = false;
      return;
    }
    status.textContent = '멀티 서버에 연결하는 중…';
    let join;
    try {
      join = await isleJoinWorld();
    } catch (e) {
      status.textContent = '멀티 서버에 연결하지 못했습니다. IsleWorks는 멀티플레이 전용이라 서버에 연결되어야 시작할 수 있어요. 잠시 후 다시 시도해 주세요.';
      if (retry) retry.hidden = false;
      busy = false;
      return;
    }
    if(join.catalog_version !== 2){
      status.textContent = 'IsleWorks 아이템 확장 SQL(114번)이 먼저 필요합니다. 관리자에게 문의하세요.';
      if(retry)retry.hidden=false;busy=false;return;
    }
    const net = createIsleNet({ join });
    window.__ISLE_NET__ = net;
    try {
      await net.connect();
    } catch (e) {
      status.textContent = '실시간 멀티 서버에 연결하지 못했습니다. IsleWorks는 멀티플레이 전용이라 서버에 연결되어야 시작할 수 있어요. 잠시 후 다시 시도해 주세요.';
      if (retry) retry.hidden = false;
      busy = false;
      return;
    }
    applyRoleUi(net.isDeveloper === true);
    gate.hidden = true;
    frame.hidden = false;
    frame.closest('.isle-shell').classList.add('game-active');
    busy = false;
    loadGame();
  } catch (e) {
    status.textContent = testerError(e);
    busy = false;
  }
}

$('gateRetry')?.addEventListener('click', () => checkGate());
checkGate();

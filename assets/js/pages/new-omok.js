
import {
  N,
  emptyBoard,
  aiMove,
  isWin,
  isFull
} from '../omok.js';

import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY
} from '../config.js';

import { getBankToken } from '../game-api.js?v=20261208bank1';
import { claimGameXP, newXpMatchId } from '../xp-rewards.js';

const $ = (id) => document.getElementById(id);

const mode =
  document.querySelector('[data-omok-mode]')?.dataset.omokMode ||
  document.body.dataset.omokMode ||
  new URLSearchParams(location.search).get('mode') ||
  'ai';

let board;
let turn;
let over;
let winsB = 0;
let winsW = 0;
let seed = Date.now() % 2147483647;
let moves = 0;
let omokUndoHistory=[];
let omokUndoBusy=false;
let omokTurnToken=0;
let omokXpMatchId=newXpMatchId();
const refreshOmokUndo=()=>window.UndoTool.balance().then(n=>{
  if($('omok-undo-count')) $('omok-undo-count').textContent='('+n+')';
}).catch(()=>{if($('omok-undo-count')) $('omok-undo-count').textContent='(로그인 필요)';});

// 온라인 대전 상태
let onlineGameId = null;
let onlinePlayerColor = null;
let onlineOpponent = null;
let onlinePolling = false;
let onlineRequesting = false;
let onlineTimer = null;
let onlineBusy = false;

const isOnline = mode === 'online';
const isAI = mode === 'ai';
const isLocal = mode === 'pvp' || mode === 'local';

function setStatus(message) {
  const status = $('status');
  if (status) status.textContent = message;
}

function setOpponent(message) {
  const opponent = $('opponent');
  if (opponent) opponent.textContent = message;
}

function setButton(id, visible, disabled = false) {
  const button = $(id);
  if (!button) return;

  button.hidden = !visible;
  button.disabled = disabled;
}

function updateScore() {
  if ($('winsB')) $('winsB').textContent = winsB;
  if ($('winsW')) $('winsW').textContent = winsW;
}

function start() {
  if (isOnline && onlineGameId) {
    setStatus('온라인 대전 중에는 새 게임 버튼을 사용할 수 없습니다. 먼저 대전을 종료해 주세요.');
    return;
  }

  omokTurnToken++;omokUndoHistory=[];omokXpMatchId=newXpMatchId();
  board = emptyBoard();
  turn = 'black';
  over = false;
  moves = 0;

  render();
  setStatus(isAI ? '흑 차례 — 컴퓨터와 대결합니다.' : '흑 차례');

  if (isAI) {
    setOpponent('상대: 컴퓨터');
  } else if (isLocal) {
    setOpponent('상대: 플레이어 2');
  }

  if (isOnline) {
    setOpponent('온라인 상대를 찾아 주세요.');
  }
}

function render() {
  const el = $('board');
  if (!el) return;

  el.innerHTML = '';

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const cell = document.createElement('button');

      cell.type = 'button';
      cell.className = 'new-cell ' + (board[r][c] || '');
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      cell.setAttribute('aria-label', `${r + 1}행 ${c + 1}열`);
      cell.innerHTML = '<i></i>';

      const occupied = Boolean(board[r][c]);
      const aiTurn = isAI && turn === 'white';
      const notMyOnlineTurn =
        isOnline && onlinePlayerColor !== turn;

      cell.disabled =
        over ||
        occupied ||
        aiTurn ||
        (isOnline && (!onlineGameId || notMyOnlineTurn || onlineBusy || onlineRequesting));

      el.append(cell);
    }
  }

  updateScore();
}

function finishGame(winner) {
  over = true;
  if(isAI && winner) claimGameXP('omok','ai',winner==='black'?'win':'lose',omokXpMatchId);

  if (winner === 'black') {
    winsB++;
  } else if (winner === 'white') {
    winsW++;
  }

  render();

  if (winner) {
    setStatus(`${winner === 'black' ? '흑' : '백'} 승리!`);
  } else {
    setStatus('무승부!');
  }
}

// ★ AI 착수 버그 수정 ①
// byAI 매개변수로 사람과 컴퓨터의 착수를 구별
function place(r, c, byAI = false) {
  if (isOnline) {
    onlinePlace(r, c);
    return;
  }

  if (over || !board || board[r][c]) return;

  // ★ AI 착수 버그 수정 ②
  // 사람의 백돌 클릭만 차단하고 AI가 놓는 백돌은 허용
  if (isAI && turn === 'white' && !byAI) return;

  if (isAI && !byAI && turn==='black') {
    omokUndoHistory.push({board:board.map(row=>row.slice()),turn,moves,seed});
  }
  board[r][c] = turn;
  moves++;

  if (isWin(board, r, c, turn)) {
    finishGame(turn);
    return;
  }

  if (isFull(board)) {
    finishGame(null);
    return;
  }

  turn = turn === 'black' ? 'white' : 'black';

  render();
  setStatus(`${turn === 'black' ? '흑' : '백'} 차례`);

  if (isAI && turn === 'white') {
    const token=++omokTurnToken;
    setTimeout(() => {
      if (over || token!==omokTurnToken) return;

      const move = aiMove(
        board,
        seed++,
        Math.floor(moves / 2)
      );

      if (move) {
        // ★ AI 착수 버그 수정 ③
        // true를 전달하여 AI 자신의 착수임을 알림
        place(move[0], move[1], true);
      }
    }, 250);
  }
}

async function undoOmokMove(){
  if (!isAI || omokUndoBusy || over || turn!=='black' || !omokUndoHistory.length) return;
  omokUndoBusy=true;
  $('omok-undo').disabled=true;
  try {
    const result=await window.UndoTool.use('omok');
    $('omok-undo-count').textContent='('+result.quantity+')';
    const s=omokUndoHistory.pop();omokTurnToken++;
    board=s.board;turn=s.turn;moves=s.moves;seed=s.seed;
    render();setStatus('무르기 완료 — 흑 차례');
  } catch(error) {setStatus('무르기 실패: '+error.message);}
  finally {omokUndoBusy=false;$('omok-undo').disabled=false;}
}
// Identity is resolved on the server from the authenticated token, not a client nickname.
async function onlineRpc(action, args = {}) {
  const token = getBankToken();
  if (!token) throw new Error('홈에서 다시 로그인해 주세요.');
  const response = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/omok_serial_${action}_20261209`, {
    method: 'POST', headers: {'Content-Type':'application/json', apikey:SUPABASE_ANON_KEY, Authorization:`Bearer ${SUPABASE_ANON_KEY}`},
    body: JSON.stringify({p_token: token, ...args})
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) {
    if (data?.message?.includes('BANK_AUTH_REQUIRED')) throw new Error('홈에서 다시 로그인해 주세요.');
    if (data?.code === 'PGRST202') throw new Error('60번 SQL 적용 여부를 확인해 주세요.');
    throw new Error(data?.message || '온라인 요청 실패');
  }
  return data;
}
let searching = false;
function setOnlineControls(state) {
  setButton('find-online', state === 'idle', onlineBusy || onlineRequesting);
  setButton('cancel-online', state === 'searching', onlineBusy || onlineRequesting);
}
function applyOnline(data) {
  if (data.status === 'waiting') { searching = true; setOnlineControls('searching'); setStatus('상대를 찾는 중입니다.'); return; }
  if (!data.game_id || !Array.isArray(data.board) || data.board.length !== N*N) throw new Error('잘못된 대국 응답입니다.');
  searching = false;
  onlineGameId = data.game_id; onlinePlayerColor = data.color; onlineOpponent = data.opponent_nickname;
  board = Array.from({length:N},(_,r)=>data.board.slice(r*N,(r+1)*N).map(v=>v===1?'black':v===2?'white':null));
  turn = data.turn; over = data.status !== 'playing';
  setOpponent(`상대: ${onlineOpponent || '플레이어'}`);
  if (over) {
    stopPolling(); onlineGameId = null;
    setStatus(data.winner==='draw'?'무승부!':data.winner===onlinePlayerColor?'승리!':'패배!');
    setOnlineControls('idle');
  } else {
    setOnlineControls('playing'); setStatus(turn===onlinePlayerColor?'내 차례입니다.':'상대의 차례입니다.');
  }
  render();
}
async function findOpponent() {
  if (!isOnline || onlineRequesting || onlineGameId || searching) return;
  onlineRequesting = true; searching = true; over = false; setOnlineControls('searching');
  try { applyOnline(await onlineRpc('join')); if (searching || onlineGameId) startPolling(); }
  catch (error) { searching = false; setStatus(`매칭 오류: ${error.message}`); }
  finally { onlineRequesting = false; setOnlineControls(searching?'searching':onlineGameId?'playing':'idle'); }
}
async function cancelOnlineSearch() {
  if (!isOnline || !searching || onlineRequesting) return;
  onlineRequesting = true; stopPolling(); setOnlineControls('searching');
  try { await onlineRpc('leave_queue'); searching = false; setStatus('매칭을 취소했습니다.'); setOpponent(''); }
  catch (error) { setStatus(`취소 실패: ${error.message}`); startPolling(); }
  finally { onlineRequesting = false; setOnlineControls(searching?'searching':'idle'); render(); }
}
function startPolling() {
  stopPolling(); onlinePolling = true;
  onlineTimer = setInterval(async () => {
    if (!onlinePolling || onlineBusy || onlineRequesting || (!searching && !onlineGameId)) return;
    onlineRequesting = true;
    try { applyOnline(await (searching ? onlineRpc('join') : onlineRpc('state',{p_game_id:onlineGameId}))); }
    catch (error) { setStatus(`상태 조회 오류: ${error.message}`); if (error.message.includes('다시 로그인')) { stopPolling(); searching=false; onlineGameId=null; over=true; } }
    finally { onlineRequesting = false; setOnlineControls(searching?'searching':onlineGameId?'playing':'idle'); render(); }
  }, 1200);
}
function stopPolling() { onlinePolling = false; if (onlineTimer !== null) { clearInterval(onlineTimer); onlineTimer = null; } }
async function onlinePlace(r,c) {
  if (!onlineGameId || over || onlineBusy || onlineRequesting || board[r]?.[c] || turn !== onlinePlayerColor) return;
  onlineBusy=true; render();
  try { applyOnline(await onlineRpc('move',{p_game_id:onlineGameId,p_row:r,p_col:c})); }
  catch(error) { setStatus(`돌 놓기 실패: ${error.message}`); }
  finally { onlineBusy=false; setOnlineControls(searching?'searching':onlineGameId?'playing':'idle'); render(); }
}

function bindEvents() {
  $('omok-undo')?.addEventListener('click',undoOmokMove);
  if(isAI) refreshOmokUndo();
  else if($('omok-undo')) $('omok-undo').hidden=true;
  const boardElement = $('board');

  if (boardElement) {
    boardElement.addEventListener('click', (event) => {
      const cell = event.target.closest('button[data-r]');
      if (!cell) return;

      place(
        Number(cell.dataset.r),
        Number(cell.dataset.c)
      );
    });
  }

  $('reset')?.addEventListener('click', () => {
    if (isOnline) {
      setStatus('온라인 대전은 서버에서 관리됩니다. 대전을 종료하거나 매칭을 취소한 뒤 새로 시작해 주세요.');
      return;
    }

    start();
  });

  $('find-online')?.addEventListener('click', findOpponent);
  $('cancel-online')?.addEventListener('click', cancelOnlineSearch);
}

function initialize() {
  bindEvents();

  if (isOnline) {
    setOnlineControls('idle');
    setOpponent('');
    setStatus('상대 찾기를 눌러 온라인 대전을 시작하세요.');
  }

  start();
}

initialize();

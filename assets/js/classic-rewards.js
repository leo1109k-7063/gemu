// =========================================================
// 클래식 게임 공통 보상 모듈 (기존 9종 + 신규 4종)
//  - Supabase RPC `claim_classic_game_reward` 로 코인 · XP 를 함께 지급
//  - 서버 SQL: 기존 49 → 104, 신규 115_classic_puzzles_rewards_I.sql
//  - 로그인(arcade-profile) 전에는 안내만 하고 지급하지 않습니다.
// =========================================================
import * as Casino from './casino-api.js?v=20261229testblock1';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { getSession, saveSession } from './game-api.js';
import { isTesterDebugGame } from './dev-reveal.js?v=112';
import { isConnect4Developer, CONNECT4_DEV_ONLY_MESSAGE } from './classic/connect4-access.js?v=20261221devlock1';

/** 이 모듈이 담당하는 게임 목록 (서버 화이트리스트와 같아야 합니다) */
export const CLASSIC_GAMES = {
  minesweeper: '지뢰찾기',
  '2048': '2048',
  snake: '지렁이 게임',
  surf: '코스탈 서핑',
  solitaire: '클론다이크 솔리테어',
  freecell: '프리셀',
  onecard: '원카드',
  blackjack: '블랙잭 21',
  othello: '오델로',
  connect4: '사목',
  checkers: '체커',
  yutnori: '윷놀이',
  battleship: '배틀쉽'
};

export const MODE_LABEL = {
  ai_easy: '쉬움 AI',
  ai_medium: '보통 AI',
  ai_hard: '어려움 AI',
  local: '2인 대전',
  solo_easy: '혼자 도전(쉬움)',
  solo: '혼자 도전',
  solo_hard: '혼자 도전(어려움)'
};

/** 화면 안내용 보상표 (실제 지급액은 서버가 정하고 응답으로 돌려줍니다) */
export const REWARD_TABLE = {
  win: {
    ai_easy: { coins: 6, xp: 6 },
    ai_medium: { coins: 10, xp: 10 },
    ai_hard: { coins: 15, xp: 15 },
    local: { coins: 2, xp: 2 },
    solo_easy: { coins: 6, xp: 6 },
    solo: { coins: 10, xp: 10 },
    solo_hard: { coins: 15, xp: 15 }
  },
  lose: {
    ai_easy: { coins: 0, xp: 1 },
    ai_medium: { coins: 0, xp: 1 },
    ai_hard: { coins: 0, xp: 1 },
    local: { coins: 0, xp: 1 },
    solo_easy: { coins: 0, xp: 1 },
    solo: { coins: 0, xp: 1 },
    solo_hard: { coins: 0, xp: 1 }
  },
  draw: {
    ai_easy: { coins: 0, xp: 1 },
    ai_medium: { coins: 0, xp: 1 },
    ai_hard: { coins: 0, xp: 1 },
    local: { coins: 0, xp: 1 },
    solo_easy: { coins: 0, xp: 1 },
    solo: { coins: 0, xp: 1 },
    solo_hard: { coins: 0, xp: 1 }
  }
};

const rpcUrl = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/claim_classic_game_reward`;

/** 판 식별값 (서버 중복 지급 방지용) */
export function newMatchId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}

/** 화면 아래쪽 알림 */
export function toast(message, kind = 'ok') {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('cg-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'cg-toast';
    el.className = 'cg-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
  }
  el.dataset.kind = kind;
  el.textContent = message;
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.remove(), 4200);
}

/**
 * 코인 · XP 지급 요청
 * @param {{game:string, mode:string, outcome:'win'|'lose'|'draw', matchId:string}} params
 * @returns {Promise<{ok:boolean, loggedIn:boolean, duplicate?:boolean, coins?:number, xp?:number, granted_coins?:number, granted_xp?:number, message?:string}>}
 */
export async function claimClassicReward({ game, mode, outcome, matchId }) {
  if(Casino.isCasinoGame(game) && Casino.currentTicketId()) return {ok:false,loggedIn:true,message:'칩 정산 게임은 일반 보상 없음'};
  if(isTesterDebugGame(game)){toast('테스터 디버그 모드: 보상 없음');return {ok:false,loggedIn:true,message:'테스터 디버그 모드: 보상 없음'};}
  // 85: 사목(connect4)은 임시로 개발자만 보상을 받을 수 있습니다.
  if(game === 'connect4' && !(await isConnect4Developer())){toast(CONNECT4_DEV_ONLY_MESSAGE,'err');return {ok:false,loggedIn:Boolean(getSession()?.nickname),message:CONNECT4_DEV_ONLY_MESSAGE};}
  const profile = getSession();
  if (!profile?.nickname) {
    toast('로그인하면 코인과 XP를 받을 수 있어요.', 'err');
    return { ok: false, loggedIn: false, message: '로그인이 필요합니다.' };
  }
  if (!CLASSIC_GAMES[game]) {
    console.warn('[classic-rewards] 지원하지 않는 게임:', game);
    return { ok: false, loggedIn: true, message: '지원하지 않는 게임입니다.' };
  }
  const id = matchId || newMatchId();
  try {
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        p_nickname: profile.nickname,
        p_game: game,
        p_mode: mode,
        p_outcome: outcome,
        p_match_id: id
      })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.ok !== true) {
      throw new Error(result?.message || result?.details || result?.hint || `HTTP ${response.status}`);
    }

    const current = getSession();
    if (current?.nickname === profile.nickname) {
      current.coins = Math.max(Number(current.coins) || 0, Number(result.coins) || 0);
      current.xp = Math.max(Number(current.xp) || 0, Number(result.xp) || 0);
      saveSession(current);
      window.dispatchEvent?.(new CustomEvent('gemu-xp-updated', { detail: result }));
    }

    if (result.duplicate) {
      toast('이미 보상을 받은 판이에요.');
    } else if (Number(result.granted_coins) > 0 || Number(result.granted_xp) > 0) {
      toast(`🪙 +${result.granted_coins || 0} 코인 · ⭐ +${result.granted_xp || 0} XP`);
    }
    return { ...result, loggedIn: true };
  } catch (error) {
    console.error('[classic-rewards] 지급 실패', { game, mode, outcome }, error);
    const raw = String(error.message || '');
    const notReady = /Could not find the function|PGRST202|Failed to fetch|서버에 연결하지 못했어요/i.test(raw);
    toast(notReady ? '보상 기능이 아직 준비되지 않았어요. 선생님께 알려 주세요.' : `보상 지급 실패: ${raw}`, 'err');
    return { ok: false, loggedIn: true, message: notReady ? '보상 기능 준비 중' : raw };
  }
}

function removeResult() {
  document.getElementById('cg-result-overlay')?.remove();
}

/**
 * 결과 창을 띄우고 보상 지급 결과를 그 안에 표시합니다.
 * @param {{title:string, sub?:string, icon?:string, game?:string, mode?:string,
 *          outcome?:'win'|'lose'|'draw', matchId?:string, restartLabel?:string, onRestart?:()=>void}} opts
 */
export function showResult(opts) {
  if (typeof document === 'undefined') return;
  const {
    title, sub = '', icon = '🎉', game = '', mode = 'solo',
    outcome = 'win', matchId = '', restartLabel = '다시 하기', onRestart
  } = opts || {};

  removeResult();
  const casinoGame = Casino.isCasinoGame(game);
  // 주소에 티켓이 있으면(그린 센터에서 이어서 연 판) 그 티켓, 게임 안 참가 창에서 막 시작했으면 메모리 티켓을 씁니다.
  const urlTicket = casinoGame ? Casino.ticketId() : null;
  const activeTicket = casinoGame ? Casino.getActiveTicket() : null;
  const casinoTicket = urlTicket || activeTicket?.id || null;

  const overlay = document.createElement('div');
  overlay.id = 'cg-result-overlay';
  overlay.className = 'cg-result-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `
    <div class="cg-result-card">
      <div class="cg-result-icon" aria-hidden="true"></div>
      <h2></h2>
      <p class="cg-result-sub"></p>
      <p class="cg-reward-line" role="status" aria-live="polite"></p>
      <div class="cg-btns">
        <button class="btn btn-primary" type="button" data-act="restart"></button>
        <a class="btn btn-line" href="classic-game-center.html">← 클래식 게임 센터</a>
        <a class="btn btn-line" href="index.html">← 홈</a>
      </div>
    </div>`;
  overlay.querySelector('.cg-result-icon').textContent = icon;
  if (casinoGame) {
    const link=overlay.querySelector('a[href="classic-game-center.html"]');
    link.href='casino-center.html'; link.textContent='← 그린 센터';
  }
  overlay.querySelector('h2').textContent = title;
  overlay.querySelector('.cg-result-sub').textContent = sub;
  const rewardLine = overlay.querySelector('.cg-reward-line');
  const restartBtn = overlay.querySelector('[data-act="restart"]');
  restartBtn.textContent = !casinoTicket ? restartLabel : urlTicket ? '그린 센터로' : '다시 참가 · 새 판';
  restartBtn.addEventListener('click', () => {
    if(urlTicket){location.href='casino-center.html';return;}
    if(activeTicket) Casino.releaseTicket();
    removeResult();
    try { onRestart?.(); } catch (error) { console.error(error); }
  });
  document.body.append(overlay);
  restartBtn.focus?.();

  if (!game) {
    rewardLine.textContent = '';
    return overlay;
  }

  if(casinoTicket){
    const retry=document.createElement('button');retry.className='btn btn-line';retry.type='button';retry.textContent='칩 정산 다시 시도';retry.hidden=true;overlay.querySelector('.cg-btns').prepend(retry);
    const chipResult=Casino.resultOf(outcome);
    const outcomeLabel={win:'승리',push:'무승부',lose:'패배'}[chipResult];
    const hint=document.createElement('p');hint.className='cg-note';hint.textContent=`이번 판 결과: ${outcomeLabel} · 실제 게임 승패로 칩을 정산합니다.`;overlay.querySelector('.cg-result-sub').after(hint);
    async function finish(){retry.disabled=true;retry.hidden=true;rewardLine.textContent='서버에서 칩 정산 중…';try{const r=await Casino.settle(casinoTicket,game,chipResult);rewardLine.textContent='칩 정산: '+Casino.resultText(r.ticket);window.dispatchEvent(new CustomEvent('casino-settled',{detail:r.ticket}));}catch(e){rewardLine.textContent=Casino.errorText(e);retry.hidden=false;}finally{retry.disabled=false;}}
    retry.onclick=finish;finish();return overlay;
  }
  const expect = REWARD_TABLE[outcome]?.[mode];
  rewardLine.textContent = expect
    ? `예상 보상: 🪙 ${expect.coins} 코인 · ⭐ ${expect.xp} XP`
    : '';

  claimClassicReward({ game, mode, outcome, matchId }).then(result => {
    if (!rewardLine.isConnected) return;
    if (result.loggedIn === false) {
      rewardLine.textContent = '로그인 후 보상을 받을 수 있어요.';
      return;
    }
    if (result.ok && !result.duplicate) {
      rewardLine.textContent = `🪙 +${result.granted_coins || 0} 코인 · ⭐ +${result.granted_xp || 0} XP 지급!`;
    } else if (result.ok && result.duplicate) {
      rewardLine.textContent = '이미 보상을 받은 판이에요.';
    } else {
      rewardLine.textContent = '보상 지급이 되지 않았어요. (SQL 49번 적용 여부를 확인해 주세요)';
    }
  });

  return overlay;
}

/** 결과 창을 직접 닫고 싶을 때 */
export function closeResult() {
  if (typeof document !== 'undefined') removeResult();
}

/** 화면 하단에 보상 안내 문구를 심습니다. */
export function mountRewardNote(elementId, game, mode) {
  if (typeof document === 'undefined') return;
  const el = document.getElementById(elementId);
  if (!el) return;
  if(Casino.isCasinoGame(game)&&Casino.currentTicketId()){el.textContent='칩 계약 모드 · 설정 확률로 딜러·패가 구성되고 실제 게임 승패로 칩 정산 (일반 보상 없음)';return;}
  const win = REWARD_TABLE.win[mode] || REWARD_TABLE.win.solo;
  el.textContent = `이기면 🪙 ${win.coins} 코인 · ⭐ ${win.xp} XP / 지면 ⭐ ${REWARD_TABLE.lose[mode]?.xp || 1} XP`;
  el.dataset.game = game;
}

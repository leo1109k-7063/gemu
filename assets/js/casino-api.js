import { SUPABASE_URL,SUPABASE_ANON_KEY } from './config.js';
import { getSession,saveSession,getBankToken,saveBankToken,loginAccount,getGamblingPledgeStatus } from './game-api.js?v=20261222pledge1';
import { refreshTesterDebug } from './dev-reveal.js?v=112';
// 카지노 테이블은 실제 카지노에 있는 게임만 둡니다. 원카드·솔리테어·프리셀은 클래식 게임 센터로 돌아갔습니다(73 SQL 이전 티켓 호환 유지).
export const games={blackjack:'블랙잭 21',baccarat:'바카라',poker:'카지노 포커',slots:'슬롯머신',roulette:'유럽식 룰렛'};
export const OLD_GAMES={onecard:'원카드',solitaire:'클론다이크 솔리테어',freecell:'프리셀'};
export const isCasinoGame=g=>Object.hasOwn(games,g);
export const num=n=>Number(n).toLocaleString('ko-KR');
export const requestId=()=>crypto.randomUUID();
const errors={BANK_AUTH_REQUIRED:'계정 인증이 필요합니다. 다시 로그인하거나 비밀번호를 입력해 주세요.',CASINO_BAD_AMOUNT:'허용 범위의 정수를 입력하세요.',CASINO_BAD_RATE:'구매·판매율은 1~10000이며 판매율은 구매율 이하여야 합니다.',CASINO_BAD_ODDS:'게임별 확률 3개의 합은 100%여야 합니다.',CASINO_NO_COINS:'코인이 부족합니다.',CASINO_NO_CHIPS:'칩이 부족합니다.',CASINO_PENDING:'정산하지 않은 게임이 있습니다.',CASINO_CONFIG_CHANGED:'설정이 변경되었습니다. 새 조건을 확인한 뒤 다시 시도하세요.',CASINO_BAD_TICKET:'유효한 본인 게임 기록이 아닙니다.',CASINO_DEV_ONLY:'개발자 전용 기능입니다.',CASINO_ZERO_EXCHANGE:'판매 금액이 1코인 미만입니다. 칩 수량을 늘려 주세요.',CASINO_LIMIT:'잔액 한도에 도달했습니다.',CASINO_BAD_RESULT:'게임 결과를 확인하지 못해 정산하지 않았습니다.',CASINO_BAD_REQUEST:'같은 요청 번호로 다른 금액을 보냈습니다. 새로고침 후 다시 시도하세요.',CASINO_LOGIN_REQUIRED:'칩을 걸려면 먼저 아케이드 계정으로 로그인해 주세요.',CASINO_TEST_DEBUG_BLOCKED:'테스트 디버그 모드에서는 카지노 칩 베팅이 제한됩니다. 테스트 센터에서 디버그를 해제한 뒤 다시 이용해 주세요.'};
export const errorText=e=>{const m=e?.message||'';if(m.startsWith('GAMBLING_PLEDGE_BLOCKED')){return '도박 근절 서명 후 2시간 동안 그린 센터 이용이 제한됩니다. 남은 시간이 지나면 다시 이용할 수 있습니다.';}if(m.startsWith('CASINO_BANNED')){const r=m.replace(/^CASINO_BANNED:?\s*/,'').trim();return `그린 센터 참가가 금지된 계정이에요. 사유: ${r||'부적절한 코인·XP 획득'} — 칩 구매·참가가 제한됩니다.`;}return errors[m]||(/PGRST202|Could not find the function/i.test(m)?'카지노 SQL(69·70·73번)을 먼저 적용해 주세요.':m||'처리하지 못했습니다.');};
async function call(name,body={},auth=true){
 const token=getBankToken(); if(auth&&!token)throw new Error('BANK_AUTH_REQUIRED');
 const url=`${SUPABASE_URL.replace(/\/$/,'')}/rest/v1/rpc/gemu_casino_${name}`;const opts={method:'POST',headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`,'Content-Type':'application/json'},body:JSON.stringify(auth?{p_token:token,...body}:body)};
 let r;try{r=await fetch(url,opts);}catch(e){if(!['exchange','start','settle','horse_bet','horse_settle'].includes(name))throw e;try{r=await fetch(url,opts);}catch{throw new Error('연결이 끊겼습니다. 중복 거래 방지를 위해 지갑을 새로고침하고 기록을 확인하세요.');}}
 const data=await r.json().catch(()=>null);if(!r.ok||!data||data.ok===false)throw new Error(data?.message||`HTTP ${r.status}`);
 if(auth&&token===getBankToken()&&Number.isInteger(data.coins)){const p=getSession();if(p){saveSession({...p,coins:data.coins});window.dispatchEvent(new CustomEvent('gemu-xp-updated',{detail:data}));}}
 return data;
}
export async function unlock(password){const p=getSession();if(!p?.id)throw new Error('BANK_AUTH_REQUIRED');const r=await loginAccount(p.nickname,password);if(r.profile?.id!==p.id||!r.bank_token)throw new Error('BANK_AUTH_REQUIRED');saveSession({...p,...r.profile,authVersion:2});saveBankToken(p.id,r.bank_token);await refreshTesterDebug();return r;}
export const config=()=>call('config',{},false);
export const state=()=>call('state');
export const exchange=(kind,amount,revision,id)=>call('exchange',{p_kind:kind,p_amount:amount,p_revision:revision,p_request_id:id});
export const start=(game,stake,revision,id)=>call('start',{p_game:game,p_stake:stake,p_revision:revision,p_request_id:id});
export const ticket=(id,game)=>call('ticket',{p_ticket:id,p_game:game});
export const settle=(id,game,result)=>call('settle',{p_ticket:id,p_game:game,p_result:result??null});
export const resultOf=o=>o==='draw'||o==='push'?'push':o==='blackjack'||o==='win'?'win':'lose';
// 티켓 상태(_contract·_active)는 모듈 지역 변수가 아니라 전역 저장소에 둡니다.
// 같은 페이지에서 casino-api.js가 서로 다른 캐시 쿼리(?v=)로 import돼도 계약·활성 티켓이 분리되지 않도록 합니다.
const CASINO_STATE_KEY='__GEMU_CASINO_STATE__';
const casinoStore=globalThis[CASINO_STATE_KEY]||(globalThis[CASINO_STATE_KEY]={contract:null,active:null});
/** 이번 페이지의 칩 계약(티켓) — 게임이 딜러 패·난이도를 맞추는 데 씁니다. 한 번만 조회합니다. */
export function contract(game){const id=ticketId();if(!id)return Promise.resolve(null);const key=id+'|'+game;const cached=casinoStore.contract;if(cached&&cached.key===key)return cached.promise;const promise=ticket(id,game).catch(e=>{if(casinoStore.contract?.key===key)casinoStore.contract=null;throw e;});casinoStore.contract={key,promise};return promise;}
export function resetContract(){casinoStore.contract=null;}
/** 게임 안 참가 창에서 막 시작한 계약 — 주소에 티켓 없이 페이지 안에서만 유지합니다. */
export function setActiveTicket(t){casinoStore.active=t||null;}
export function getActiveTicket(){return casinoStore.active;}
export function currentTicketId(){return ticketId()||casinoStore.active?.id||null;}
export function adoptTicket(game,t){casinoStore.active=t||null;casinoStore.contract=t?{key:t.id+'|'+game,promise:Promise.resolve(t)}:null;return t;}
export function releaseTicket(){casinoStore.active=null;casinoStore.contract=null;}
// 🏇 경마 마권 칩 참가(82번 SQL) — 구매 시점 차감(멱등), 경주 종료 후 정산 지급(멱등, 마권 1장당 최대 50배 상한)
export const horseBet=(stake,id)=>call('horse_bet',{p_stake:stake,p_request_id:id});
export const horseSettle=(id,payout)=>call('horse_settle',{p_request_id:id,p_payout:payout});
export const adminGet=()=>call('admin_get');
export const adminSet=(revision,buy,sell,odds,maxStake)=>call('admin_set',{p_revision:revision,p_buy:buy,p_sell:sell,p_odds:odds,p_max_stake:maxStake??null});
export const ticketId=()=>new URLSearchParams(location.search).get('casino_ticket');
export const gameUrl=(game,id)=>`${game}.html${id?'?casino_ticket='+encodeURIComponent(id):''}`;
/** 무승부(원금 회수)가 있는 게임 — 블랙잭·바카라·포커. 슬롯·룰렛은 승/패뿐입니다. */
export const PUSH_GAMES={blackjack:true,baccarat:true,poker:true,slots:false,roulette:false};
export const oddsText=a=>a?`이익 ${a[0]}% · 원금 ${a[1]}% · 손실 ${a[2]}%`:'—';
/** 무승부가 없는 게임(슬롯·룰렛)은 승/패 비율로 환산해 표시합니다. */
export const oddsTextFor=(game,a)=>{if(!a)return '—';if(PUSH_GAMES[game]!==false)return oddsText(a);const w=Number(a[0]),l=Number(a[2]),t=w+l;if(!t)return `승/패 50:50 환산 · 무승부 없는 게임`;return `승 ${Math.round(w/t*100)}% · 패 ${Math.round(l/t*100)}% · 무승부 없는 게임`;};
export const resultText=t=>`${{win:'승리',push:'원금 회수',lose:'손실'}[t.outcome]||'정산'} · 상금 ${num(t.payout)}칩 (순손익 ${t.payout-t.stake>=0?'+':''}${num(t.payout-t.stake)}칩)`;
/** 참가비(칩)에 따른 정산 금액 — 승리 2배, 무승부 원금, 패배 0. */
export const payoutFor=(stake,result)=>result==='win'?stake*2:result==='push'?stake:0;

/* ---------- 도박 근절 서명 2시간 카지노 차단 오버레이 (90번 SQL · gemu_gambling_pledge_status) ----------
   그린 센터(casino-center.html)와 카지노 게임 6종 페이지가 모두 casino-api.js를 불러오므로,
   이 모듈이 상태를 확인해 blocked === true 이면 회색 차단 오버레이(남은 시간 HH:MM:SS)를 띄웁니다.
   서명 완료(signed_ever) 후 2시간이 지나면 오버레이가 사라지고 정상적으로 카지노를 이용할 수 있습니다. */
let pledgeGateTimer=null;
function fmtPledgeHMS(sec){const s=Math.max(0,Math.floor(sec));const h=Math.floor(s/3600),m=Math.floor((s%3600)/60);return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;}
function ensurePledgeOverlay(){
 let el=document.getElementById('pledge-block');
 if(el) return el;
 el=document.createElement('div');el.id='pledge-block';el.className='pledge-block';el.hidden=true;el.setAttribute('role','alertdialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-labelledby','pledge-block-title');
 el.innerHTML='<div class="pledge-block-card"><span class="pledge-block-badge">도박 근절 서명 완료</span><h2 class="pledge-block-title" id="pledge-block-title">도박 근절 서명 완료 — 남은 시간<span class="pledge-block-time" id="pledge-block-time">00:00:00</span></h2><p class="pledge-block-desc">서명 보상 <b>50코인</b>이 지급되었습니다.<br>그린 센터는 서명 시점부터 <b>2시간</b> 동안 이용할 수 없습니다.</p><a class="pledge-block-home" href="index.html">홈으로 돌아가기</a></div>';
 document.body.appendChild(el);return el;
}
function hidePledgeOverlay(){const el=document.getElementById('pledge-block');if(el) el.hidden=true;if(pledgeGateTimer){clearInterval(pledgeGateTimer);pledgeGateTimer=null;}document.documentElement.dataset.pledgeBlocked='0';}
export function showPledgeBlockOverlay(remainingSeconds){
 const el=ensurePledgeOverlay();const timeEl=document.getElementById('pledge-block-time');
 let left0=Math.ceil(Number(remainingSeconds)||0);
 if(!(left0>0)){hidePledgeOverlay();return;}
 let end=Date.now()+left0*1000;
 const paint=()=>{const left=Math.max(0,Math.ceil((end-Date.now())/1000));timeEl.textContent=fmtPledgeHMS(left);el.dataset.remaining=String(left);if(left<=0){hidePledgeOverlay();window.dispatchEvent(new CustomEvent('gemu-pledge-unblocked'));}};
 paint();el.hidden=false;document.documentElement.dataset.pledgeBlocked='1';
 if(pledgeGateTimer) clearInterval(pledgeGateTimer);
 pledgeGateTimer=setInterval(paint,1000);
}
export async function refreshPledgeGate(){
 if(!getSession()?.id||!getBankToken()){hidePledgeOverlay();return null;}
 try{const st=await getGamblingPledgeStatus();if(st?.blocked&&Number(st.remaining_seconds)>0) showPledgeBlockOverlay(st.remaining_seconds);else hidePledgeOverlay();return st;}catch{return null;}
}
if(typeof window!=='undefined'){
 window.addEventListener('gemu-pledge-signed',()=>{refreshPledgeGate();});
 window.addEventListener('gemu-session-ready',()=>{refreshPledgeGate();});
 if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>{refreshPledgeGate();});
 else refreshPledgeGate();
}

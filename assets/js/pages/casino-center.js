import {getSession,getBankToken,saveBankToken} from '../game-api.js?v=20261208bank1';
import * as C from '../casino-api.js?v=20261229testblock1';
import { isTesterDebugActive, refreshTesterDebug } from '../dev-reveal.js?v=112';
const $=id=>document.getElementById(id);let cfg=null,wallet=null,busy=false;
async function syncDebugBlock(){await refreshTesterDebug();const el=$('debug-block');if(el)el.hidden=!isTesterDebugActive();}
// 실제 카지노에 있는 테이블만 둡니다. 각 카드에는 「플레이」 하나뿐이고, 참가비는 게임 안 창에서 정합니다.
const descriptions={
 blackjack:['♠','21에 가까운 점수로 딜러와 대결 · 최대 5라운드'],
 baccarat:['🎴','플레이어·뱅커·타이 · 실제 드로우 룰'],
 poker:['♣','5장을 받아 최대 3장 교체 · 딜러 패와 족보 대결'],
 slots:['🎰','3릴 한 줄 페이라인 · 잭팟 연출'],
 roulette:['🎯','0~36 유럽식 휠 · 색·홀짝·대소·단일 번호']
};
for(const [g,name] of Object.entries(C.games)){const el=document.createElement('article');el.className='casino-table-card';el.innerHTML=`<span class="casino-suit">${descriptions[g]?.[0]||'♠'}</span><h3>${name}</h3><p>${descriptions[g]?.[1]||''}</p><p id="odds-${g}" class="casino-odds">확률 불러오는 중</p><div class="casino-actions"><a class="btn btn-primary" href="${C.gameUrl(g)}">플레이</a></div>`;$('tables').append(el);}
// 🏇 경마 시뮬레이터 — 카지노 칩 참가 연동 테이블(확률 설정 대상 5종과 별도 카드)
{const el=document.createElement('article');el.className='casino-table-card';el.innerHTML='<span class="casino-suit">🏇</span><h3>경마</h3><p>역대 명마 50두 · 5승식 파리뮤추얼 배당 · 일반 플레이(무료 마권) &amp; 카지노 칩으로 참가</p><p class="casino-odds">실제 경마장 편성 규칙 · 실시간 중계 · 마권 1장 최대 <span id="horse-card-max">1,500</span>칩(정산 최대 50배)</p><div class="casino-actions"><a class="btn btn-primary" href="horse-racing.html">플레이</a></div>';$('tables').append(el);}
function quote(){if(!cfg)return;for(const k of ['buy','sell']){const n=Number($(k+'-amount').value);const cost=(k==='buy'?Math.ceil:Math.floor)(n*cfg[k+'_rate']/100);$(k+'-quote').textContent=Number.isInteger(n)&&n>=1&&n<=100000?`${C.num(n)}칩 ${k==='buy'?'구매 비용':'판매 수령액'}: ${C.num(cost)}코인`:'1~1,000,000칩을 입력하세요.';}}
const gameName=g=>C.games[g]||C.OLD_GAMES[g]||g;
function render(){for(const g of Object.keys(C.games))$('odds-'+g).textContent=C.oddsTextFor(g,cfg?.odds?.[g]);const mx=C.num(Number(cfg?.max_stake)||1500);for(const id of ['max-bet-text','horse-max-bet-text','horse-card-max']){const el=$(id);if(el)el.textContent=mx;}for(const k of ['buy','sell'])$(k+'-rate').textContent=cfg?`100칩 = ${C.num(cfg[k+'_rate'])}코인 (${k==='buy'?'올림':'내림'})`:'교환율 —';quote();$('coins').textContent=wallet?C.num(wallet.coins):'—';$('chips').textContent=wallet?C.num(wallet.chips):'—';$('pending').hidden=!wallet?.pending;if(wallet?.pending){const t=wallet.pending;$('pending-text').textContent=`${gameName(t.game)} · ${t.stake}칩 · ${C.oddsTextFor(t.game,t.odds)}`;$('resume').href=C.gameUrl(t.game,t.id);}
 const h=$('history');h.replaceChildren();for(const l of wallet?.history||[]){const el=document.createElement('div');el.textContent=`${{buy:'구매',sell:'판매',stake:'참가비',settle:'정산'}[l.kind]} · 칩 ${l.chips_delta>=0?'+':''}${C.num(l.chips_delta)} · 코인 ${l.coins_delta>=0?'+':''}${C.num(l.coins_delta)} · ${new Date(l.created_at).toLocaleString('ko-KR')}`;h.append(el);}if(!h.children.length)h.textContent=wallet?'거래 기록이 없습니다.':'로그인 후 확인할 수 있습니다.';
 document.querySelectorAll('#buy-form button,#sell-form button').forEach(b=>b.disabled=busy||!wallet||!cfg);$('recover').disabled=busy; $('refresh').disabled=busy;}
function say(t){$('status').textContent=t;}
function handle(e){say(C.errorText(e));if(e.message==='BANK_AUTH_REQUIRED'){saveBankToken(null,null);wallet=null;$('unlock').hidden=!getSession()?.id;const el=$('debug-block');if(el)el.hidden=true;}}
async function run(fn){if(busy)return;busy=true;render();try{await fn();}catch(e){handle(e);if(e.message==='CASINO_CONFIG_CHANGED'||e.message==='CASINO_PENDING'){try{wallet=await C.state();cfg=wallet.config;}catch{}}}finally{busy=false;render();}}
async function load(){await run(async()=>{cfg=await C.config();wallet=null;const p=getSession();$('login-link').hidden=!!p?.id;$('unlock').hidden=!p?.id||!!getBankToken();if(!p?.id){say('게임은 로그인 없이도 플레이할 수 있고, 참가비를 내려면 로그인이 필요합니다.');const el=$('debug-block');if(el)el.hidden=true;return;}if(!getBankToken()){say('칩 거래를 하려면 계정 비밀번호로 인증하세요.');const el=$('debug-block');if(el)el.hidden=true;return;}wallet=await C.state();cfg=wallet.config;await syncDebugBlock();say('지갑을 불러왔습니다.');});}
$('refresh').onclick=load;$('unlock').onsubmit=e=>{e.preventDefault();run(async()=>{await C.unlock($('password').value);$('password').value='';$('unlock').hidden=true;wallet=await C.state();cfg=wallet.config;await syncDebugBlock();say('인증되었습니다.');});};
for(const k of ['buy','sell']){$(k+'-amount').oninput=quote;$(k+'-form').onsubmit=e=>{e.preventDefault();if(!wallet||!cfg)return;const n=Number($(k+'-amount').value);if(!Number.isInteger(n)||n<1||n>100000)return;const cost=(k==='buy'?Math.ceil:Math.floor)(n*cfg[k+'_rate']/100);if(cost<1){say('수령액이 1코인 미만입니다.');return;}if(!confirm(`${n}칩 ${k==='buy'?'구매':'판매'} · ${cost}코인. 진행할까요?`))return;run(async()=>{wallet=await C.exchange(k,n,cfg.revision,C.requestId());cfg=wallet.config;say('환전 완료');});};}
$('recover').onclick=()=>{const t=wallet?.pending;if(!t||!confirm('이번 판을 포기하고 패배로 칩을 정산할까요? 참가비로 낸 칩은 돌려받지 못합니다.'))return;run(async()=>{wallet=await C.settle(t.id,t.game);cfg=wallet.config;say(C.resultText(wallet.ticket));});};
load();

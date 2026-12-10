import * as C from '../casino-api.js?v=69';
const g=location.pathname.split('/').pop().replace(/\.html$/,'');const id=C.ticketId();
const box=document.createElement('section');box.className='casino-ticket-panel';box.setAttribute('aria-live','polite');document.querySelector('.cg-head').after(box);
const msg=document.createElement('p');box.append(msg);const detail=document.createElement('p');box.append(detail);
if(!id){msg.textContent='무료 플레이 · 기존 게임 보상 유지';detail.textContent='칩을 걸려면 카지노 센터에서 게임을 선택하세요.';}else{
 msg.textContent='칩 계약을 확인하는 중…';detail.textContent='카드 승패와 칩 정산은 별개입니다. 이 게임에서는 기존 코인·XP 보상 대신 칩만 정산합니다.';
 const retry=document.createElement('button');retry.type='button';retry.className='btn btn-line';retry.textContent='계약 다시 확인';box.append(retry);async function load(){retry.disabled=true;try{const t=await C.ticket(id,g);msg.textContent=t.settled_at?`이미 정산한 게임 · ${C.resultText(t)}`:`베팅 ${t.stake}칩 · ${C.oddsText(t.odds)}`;retry.hidden=true;}catch(e){msg.textContent=C.errorText(e)+' 카지노 센터에서 다시 인증할 수 있습니다.';retry.hidden=false;}finally{retry.disabled=false;}}retry.onclick=load;load();
 window.addEventListener('casino-settled',e=>{if(e.detail.id===id)msg.textContent=C.resultText(e.detail);});
}

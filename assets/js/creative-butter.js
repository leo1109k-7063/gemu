import {studio,post,friendly,studioSession} from './creative-api.js?v=3';
import {getBankToken} from './game-api.js';
const $=id=>document.getElementById(id), fmt=n=>Number(n||0).toLocaleString('ko-KR');
export const money=n=>Math.floor(Number(n||0)/1000).toLocaleString('ko-KR')+'코인 '+(Number(n||0)%1000).toLocaleString('ko-KR')+'실버';
export const stableLink=id=>'https://creative.leo-1109-k.workers.dev/play/'+encodeURIComponent(id);
let memory=new Map();
function getRequest(key){let v;try{v=sessionStorage.getItem(key);}catch{}if(!v){v=memory.get(key)||crypto.randomUUID();memory.set(key,v);try{sessionStorage.setItem(key,v);}catch{}}return v;}
function clearRequest(key){memory.delete(key);try{sessionStorage.removeItem(key);}catch{}}
async function mutate(kind,lots,number){
 const s=await studioSession(),key='gemu-butter:'+s.player.account_number+':'+kind+':'+(number||'')+':'+lots;
 if(!Number.isInteger(lots)||lots<1||lots>1000)throw Error('BAD_BUTTER_AMOUNT');
 const token=getBankToken();if(!token||s.bank!==token)throw Error('LOGIN_REQUIRED');
 const request=getRequest(key),out=await post('butter/'+kind,{lots,token,request,...(number?{number}:{})});clearRequest(key);return out;
}
export async function refreshButter(){
 const w=await studio('butter/wallet');
 document.querySelectorAll('[data-butter-wallet]').forEach(n=>n.textContent=fmt(w.butter)+' 버터');
 document.querySelectorAll('[data-butter-cash]').forEach(n=>n.textContent=money(w.cash_silver));
 return w;
}
export async function copyStable(id){
 const u=stableLink(id);try{await navigator.clipboard.writeText(u);return '게임 주소가 복사되었습니다.';}catch{window.prompt('게임 주소 복사',u);return '게임 주소를 확인하세요.';}
}
export function installBuy(){
 const form=$('butter-buy-form');if(!form)return;const status=$('butter-buy-status'),input=$('butter-buy-lots'),button=$('butter-buy-submit');
 const price=()=>{$('butter-buy-price').textContent=money(Number(input.value||0)*1100);};input.addEventListener('input',price);price();
 try{const msg=sessionStorage.getItem('gemu-butter-purchased');if(msg){sessionStorage.removeItem('gemu-butter-purchased');status.textContent=msg;}}catch{}
 refreshButter().then(()=>button.disabled=false).catch(e=>status.textContent=friendly(e));
 form.onsubmit=async e=>{e.preventDefault();const n=Number(input.value);if(!Number.isInteger(n)||n<1||n>1000)return;
 if(!confirm(fmt(n*1000)+' 버터를 '+money(n*1100)+'에 구매할까요?'))return;
 button.disabled=true;status.textContent='구매 처리 중…';
 try{const r=await mutate('buy',n);status.textContent='구매 완료 · 보유 '+fmt(r.butter)+' 버터';document.querySelectorAll('[data-butter-wallet]').forEach(x=>x.textContent=fmt(r.butter)+' 버터');try{sessionStorage.setItem('gemu-butter-purchased',status.textContent);}catch{}location.reload();}
 catch(e){status.textContent=friendly(e);button.disabled=false;}
 };
}
export function installDonation(number,nickname,mine){
 const section=$('butter-donate');if(!section)return;section.hidden=mine;if(mine)return;
 const form=$('butter-donate-form'),input=$('butter-donate-lots'),button=$('butter-donate-submit'),status=$('butter-donate-status');
 const show=()=>{$('butter-donate-amount').textContent=fmt(Number(input.value||0)*1000)+' 버터';};input.oninput=show;show();
 refreshButter().then(()=>button.disabled=false).catch(e=>status.textContent=friendly(e));
 form.onsubmit=async e=>{e.preventDefault();const n=Number(input.value);if(!Number.isInteger(n)||n<1||n>1000)return;if(!confirm(nickname+'님에게 '+fmt(n*1000)+' 버터를 후원할까요? 후원 후 취소할 수 없습니다.'))return;button.disabled=true;status.textContent='후원 처리 중…';
 try{const r=await mutate('donate',n,number);document.querySelectorAll('[data-butter-wallet]').forEach(x=>x.textContent=fmt(r.butter)+' 버터');status.textContent='후원 완료! 보유 '+fmt(r.butter)+' 버터';}
 catch(e){status.textContent=friendly(e);}finally{button.disabled=false;}
 };
}

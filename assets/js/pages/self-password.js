import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { getSession, getBankToken, clearSession } from '../game-api.js?v=20261208bank1';
const $=id=>document.getElementById(id);
const valid=p=>/^[A-Za-z0-9]{4,8}$/.test(p);
const date=t=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'}).format(new Date(t));
async function call(name,body){
 const r=await fetch(`${SUPABASE_URL.replace(/\/$/,'')}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const d=await r.json().catch(()=>null);
 if(!r.ok||!d||d.ok!==true){const m=d?.message||'';throw new Error(m.includes('BANK_AUTH_REQUIRED')?'홈에서 다시 로그인해 주세요.':r.ok?(m||'요청에 실패했습니다.'):'서버 요청에 실패했습니다. 56번 SQL 적용 여부를 확인하세요.');}
 return d;
}
const result=m=>{$('pw-result').textContent=m;};
const change=$('pw-change-form');
if(change&&getSession()?.authVersion===2){
 const status=$('pw-status');
 async function refresh(){
  change.hidden=true;
  if(!getBankToken()){status.textContent='보안 확인을 위해 홈에서 다시 로그인해 주세요.';$('pw-relogin').hidden=false;return;}
  try{const d=await call('self_password_status_20261209',{p_token:getBankToken()});
   status.textContent=(d.can_change?'지금 변경할 수 있습니다.':`다음 변경 가능일: ${date(d.next_change_at)}`)+(d.recovery_until?` · 복구 가능 기한: ${date(d.recovery_until)}`:'');change.hidden=!d.can_change;
  }catch(e){status.textContent=e.message;$('pw-relogin').hidden=false;}
 }
 $('pw-relogin').addEventListener('click',()=>clearSession());
 change.addEventListener('submit',async e=>{e.preventDefault();const b=$('pw-submit');if(b.disabled)return;
  const current=$('pw-current').value,newPw=$('pw-new').value;
  if(!valid(current)||!valid(newPw)||newPw==current||newPw!==$('pw-confirm').value){result('현재와 다른 새 비밀번호를 입력하고 확인란을 일치시켜 주세요.');return;}
  b.disabled=true;result('변경 중…');
  try{const d=await call('self_password_change_20261209',{p_token:getBankToken(),p_current:current,p_new:newPw});change.reset();change.hidden=true;clearSession();status.textContent=`변경 완료 · 다음 변경 가능일: ${date(d.next_change_at)}`;result(`복구 가능 기한: ${date(d.recovery_until)}. 새 비밀번호로 다시 로그인하세요.`);$('pw-relogin').hidden=false;}
  catch(e){result(e.message);await refresh();}finally{b.disabled=false;}
 });refresh();
}
const restore=$('pw-restore-form');
if(restore){$('pw-nickname').value=getSession()?.nickname||'';restore.addEventListener('submit',async e=>{e.preventDefault();const b=$('pw-restore-submit');if(b.disabled)return;
 const nick=$('pw-nickname').value.trim(),prev=$('pw-previous').value;if(!nick||!valid(prev)){result('닉네임과 이전 비밀번호를 확인하세요.');return;}
 b.disabled=true;result('복구 중…');try{const d=await call('self_password_restore_20261209',{p_nickname:nick,p_previous:prev});if(getSession()?.nickname?.toLowerCase()===nick.toLowerCase())clearSession();restore.reset();restore.hidden=true;result(`복구 완료. 이전 비밀번호로 로그인하세요. 다음 변경 가능일: ${date(d.next_change_at)}`);}catch(e){result(e.message);$('pw-previous').value='';}finally{b.disabled=false;}
 });}

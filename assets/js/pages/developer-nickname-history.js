import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { getBankToken, getSession } from '../game-api.js?v=20261208bank1';
const $=id=>document.getElementById(id); let cursor=null,filter=null,busy=false;
const status=$('history-status'), list=$('history-list'), more=$('history-more');
const format=d=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'medium'}).format(new Date(d));
function add(parent,title,detail){const row=document.createElement('div');row.className='history-row';const b=document.createElement('strong');b.textContent=title;const s=document.createElement('small');s.textContent=detail;row.append(b,s);parent.append(row);}
async function load(reset){if(busy)return;const token=getBankToken();if(!token){status.textContent='홈에서 개발자 계정으로 다시 로그인해 주세요.';$('history-login').hidden=false;return;}
 busy=true;more.disabled=true;status.textContent='불러오는 중…';
 try {const requested=reset?$('history-no').value.trim():filter; if(requested && (!/^\d+$/.test(requested)||BigInt(requested)>9223372036854775807n))throw new Error('일련번호를 확인해 주세요.');
 const r=await fetch(`${SUPABASE_URL.replace(/\/$/,'')}/rest/v1/rpc/developer_nickname_history_20261209`,{method:'POST',headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({p_token:token,p_account_number:requested||null,p_before:reset?null:cursor})});const d=await r.json();
 if(!r.ok||!d.ok)throw new Error(d.message||'조회 실패');
 if(reset){list.replaceChildren();filter=requested;cursor=null;}
 for(const h of d.rows)add(list,`${h.old_nickname} → ${h.new_nickname}`,`#${h.account_number} · ${format(h.changed_at)} · ${({self:'본인 변경',teacher_forced:'교사 지정 변경',other:'기타 변경'})[h.source]||h.source}`);
 if(reset&&!d.rows.length)add(list,'변경 이력이 없습니다.','60번 패치 이후 기록이 표시됩니다.');
 if(d.rows.length)cursor=d.rows.at(-1).cursor_id;more.hidden=d.rows.length<50;
 $('migration-summary').textContent=`자동 연결 ${d.inferred_count}건 · 확인 필요 ${d.unresolved_count}건`;$('migration-list').replaceChildren();
 for(const g of d.unresolved)add($('migration-list'),`${g.black_name} vs ${g.white_name}`,`대국 ID ${g.game_id} · 승자 ${g.winner_name||'없음'} · 흑 후보 #${g.black_no||'미확정'} / 백 후보 #${g.white_no||'미확정'}`);
 $('history-content').hidden=false;$('migration-content').hidden=false;status.textContent='개발자 권한 확인 완료';
 }catch(e){status.textContent=e.message.includes('BANK_DEV_ONLY')?'개발자 권한이 없습니다.':e.message.includes('BANK_AUTH_REQUIRED')?'홈에서 다시 로그인해 주세요.':e.message; if(e.message.includes('BANK_')){$('history-content').hidden=true;$('migration-content').hidden=true;list.replaceChildren();$('migration-list').replaceChildren();$('history-login').hidden=false;}}finally{busy=false;more.disabled=false;}}
$('history-search').addEventListener('submit',e=>{e.preventDefault();load(true);});more.addEventListener('click',()=>load(false));
if(getSession())load(true);else{status.textContent='홈에서 로그인해 주세요.';$('history-login').hidden=false;}

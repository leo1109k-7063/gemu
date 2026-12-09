import { testerStatus,testerList,testerSet,testerError } from '../tester-api.js?v=63';
const $=id=>document.getElementById(id);
let cursor=null,query='',busy=false;
function row(account){
  const el=document.createElement('div');el.className='tester-row';
  const info=document.createElement('div'), name=document.createElement('strong'), details=document.createElement('small'), button=document.createElement('button');
  name.textContent=account.nickname;button.type='button';button.className='btn btn-line';
  function update(){details.textContent=`#${account.account_number} · ${[account.is_developer?'Developer':null,account.is_tester?'Tester':null].filter(Boolean).join(' / ')||'일반 계정'}`;details.className=account.is_tester?'tester-on':'';button.textContent=account.is_tester?'지정 해제':'테스터 지정';}
  update();info.append(name,details);el.append(info,button);
  button.addEventListener('click',async()=>{
    if(busy)return;const next=!account.is_tester;
    if(!confirm(`${account.nickname} 계정의 Tester 권한을 ${next?'지정':'해제'}하시겠습니까?`))return;
    busy=true;button.disabled=true;
    try{const result=await testerSet(account.id,next);account.is_tester=result.is_tester;update();$('status').textContent='권한 변경 완료';}
    catch(e){$('status').textContent=testerError(e);if(/BANK_AUTH_REQUIRED|TESTER_DEV_ONLY/.test(e.message)){$('management').hidden=true;$('accounts').replaceChildren();}}
    finally{busy=false;button.disabled=false;}
  });return el;
}
async function load(reset){
  if(busy)return;busy=true;$('more').disabled=true;$('status').textContent='불러오는 중…';
  try{
    const role=await testerStatus();if(!role.is_developer)throw new Error('TESTER_DEV_ONLY');
    const q=reset?$('query').value.trim():query;
    const result=await testerList(q,reset?null:cursor);
    if(reset){$('accounts').replaceChildren();cursor=null;query=q;}
    for(const account of result.rows)$('accounts').append(row(account));
    if(result.rows.length)cursor=result.rows.at(-1).account_number;
    $('more').hidden=result.rows.length<50;$('management').hidden=false;
    $('status').textContent=reset&&!result.rows.length?'검색 결과가 없습니다.':'개발자 권한 확인 완료';
  }catch(e){$('status').textContent=testerError(e);$('management').hidden=true;$('accounts').replaceChildren();}
  finally{busy=false;$('more').disabled=false;}
}
$('search').addEventListener('submit',e=>{e.preventDefault();load(true);});$('more').addEventListener('click',()=>load(false));
window.addEventListener('pageshow',()=>load(true));window.addEventListener('storage',()=>load(true));load(true);

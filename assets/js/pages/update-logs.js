import {readArcadeVersion,manageArcadeVersion} from '../game-api.js?v=20261209version';
const $=id=>document.getElementById(id);
const admin=!!$('gate');
let code='', editing=null, busy=false;
function status(message,error=false){$('status').textContent=message;$('status').classList.toggle('release-error',error);}
function node(tag,text,cls){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;}
function resetEditor(){editing=null;$('editor').reset();$('editor-title').textContent='업데이트 로그 추가';$('log-version').value=$('version').value;$('release-date').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function render(s,settings=true){
 if(admin&&settings){$('version').value=s.version;$('visible').checked=s.visible;}
 if(!admin)$('current-version').textContent=s.version?`현재 버전 ${s.version}`:'현재 버전 미등록';
 const list=$('logs');list.replaceChildren();
 if(!s.logs?.length)list.append(node('p','등록된 업데이트 로그가 없습니다.'));
 for(const l of s.logs||[]){
  const card=node('article','','new-card');card.append(node('div',`${l.version} · ${l.release_date}`,'release-version'),node('h2',l.title,'release-title'),node('p',l.body,'release-body'));
  if(admin){const actions=node('div','','release-actions');const edit=node('button','수정','btn btn-line');edit.type='button';edit.onclick=()=>{if(busy)return;editing=l.id;$('editor-title').textContent='업데이트 로그 수정';$('log-version').value=l.version;$('release-date').value=l.release_date;$('log-title').value=l.title;$('log-body').value=l.body;$('editor-title').scrollIntoView({block:'center'});$('log-version').focus();};const del=node('button','삭제','btn btn-line');del.type='button';del.onclick=()=>{if(!busy&&confirm('이 업데이트 로그를 삭제할까요?'))run(async()=>{render(await manageArcadeVersion(code,'delete',{id:l.id}),false);if(editing===l.id)resetEditor();status('로그를 삭제했습니다.');});};actions.append(edit,del);card.append(actions);}
  list.append(card);
 }
}
async function run(task){if(busy)return;busy=true;const buttons=[...document.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);try{await task();}catch(e){status(e.message||'요청에 실패했습니다.',true);}finally{busy=false;buttons.forEach(b=>b.disabled=false);}}
if(admin){
 $('gate-form').onsubmit=e=>{e.preventDefault();run(async()=>{const entered=$('code').value;const s=await manageArcadeVersion(entered,'read');code=entered;$('code').value='';$('gate').classList.add('hidden');$('panel').classList.remove('hidden');render(s);resetEditor();status('교사 코드 인증 완료');});};
 $('settings').onsubmit=e=>{e.preventDefault();run(async()=>{render(await manageArcadeVersion(code,'settings',{version:$('version').value,visible:$('visible').checked}));status('버전 설정을 저장했습니다.');});};
 $('editor').onsubmit=e=>{e.preventDefault();run(async()=>{render(await manageArcadeVersion(code,'save',{id:editing,version:$('log-version').value,release_date:$('release-date').value,title:$('log-title').value,body:$('log-body').value}),false);resetEditor();status('업데이트 로그를 저장했습니다.');});};
 $('cancel').onclick=()=>{if(!busy)resetEditor();};
 $('reload').onclick=()=>run(async()=>{render(await manageArcadeVersion(code,'read'));status('새로고침 완료');});
}else{const load=()=>run(async()=>{render(await readArcadeVersion(true));status('업데이트 내역을 확인하세요.');});$('reload').onclick=load;load();}

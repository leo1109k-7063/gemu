import {studio,post,studioSession,friendly} from './creative-api.js';
import {prepareFiles} from './creative-zip.js';
const $=id=>document.getElementById(id);
let data={mine:[],published:[]},selected=null,versions=[],prepared=null,busy=false,resumeId=null;
const el=(tag,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;if(cls)x.className=cls;return x;};
const btn=(text,fn,cls='')=>{const x=el('button',text,cls);x.type='button';x.addEventListener('click',fn);return x;};
const status=(text='',err=false)=>{$('status').textContent=text;$('status').classList.toggle('error',err);};
async function run(fn){if(busy)return;busy=true;$('refresh').disabled=true;$('new-project').disabled=true;$('files').disabled=true;$('folder').disabled=true;syncUpload();try{status();await fn();}catch(e){status(friendly(e),true);}finally{busy=false;$('refresh').disabled=false;$('new-project').disabled=false;$('files').disabled=false;$('folder').disabled=false;syncUpload();}}
function tab(name){for(const x of ['public','mine']){$(x+'-panel').hidden=x!==name;$('tab-'+x).setAttribute('aria-pressed',String(x===name));}}
function openPlayer(p,v){const u=new URL('creative-player.html',location.href);u.searchParams.set('id',p.id);if(v)u.searchParams.set('version',v.id);location.href=u.href;}
function renderList(target,games,mine){
 const parent=$(target);parent.replaceChildren();
 if(!games.length){parent.append(el('p',mine?'등록한 프로젝트가 없습니다. 게임 프로젝트를 생성해 보세요.':'아직 공개된 게임이 없습니다.','subtle'));return;}
 for(const p of games){const card=el('article','','card');card.append(el('div',mine?(p.visibility==='public'?'공개 중':'비공개'):(p.creator||'Creator'),'tag'),el('h3',p.title),el('p',p.description||'설명 없음'));card.append(btn(mine?'프로젝트 관리':'플레이',()=>mine?run(()=>selectProject(p.id)):openPlayer(p),'primary'));parent.append(card);}
}
async function refresh(){const s=await studioSession();data=await studio('projects');$('identity').textContent=s.player.nickname+' · '+s.player.account_number+(data.creator?' · Creator':'');renderList('public-games',data.published,false);renderList('my-games',data.mine,true);if(selected){const p=data.mine.find(x=>x.id===selected.id);if(p){selected=p;await versionsRefresh();}else{$('manager').hidden=true;selected=null;}}}
async function selectProject(id){selected=data.mine.find(p=>p.id===id);if(!selected)return;prepared=null;resumeId=null;$('files').value='';$('folder').value='';$('entry').replaceChildren();$('entry').disabled=true;$('selection').textContent='선택된 파일 없음';$('manager').hidden=false;tab('mine');await versionsRefresh();$('manager').scrollIntoView({behavior:'smooth'});}
async function versionsRefresh(){
 const p=selected;$('project-title').textContent=p.title;$('project-description').textContent=p.description||'설명 없음';$('unpublish').disabled=p.visibility!=='public';
 versions=(await studio('versions?'+new URLSearchParams({project:p.id}))).versions;
 const o=$('versions');o.replaceChildren(el('h3','버전 관리'));
 if(!versions.length)o.append(el('p','아직 업로드한 버전이 없습니다.','subtle'));
 for(const v of versions){const r=el('div','','version'),name=el('div');name.append(el('strong','v'+v.version_no+' · '+(v.status==='ready'?'준비 완료':'업로드 대기')),el('div',v.entrypoint+' · '+Math.ceil(v.total_bytes/1024)+' KiB','subtle'));r.append(name);const a=el('div','','actions');
 if(v.status==='ready'){a.append(btn('테스트 플레이',()=>openPlayer(p,v)),btn(p.visibility==='public'&&p.published_version_id===v.id?'공개 중':'공개하기',()=>run(async()=>{await post('publish',{project:p.id,version:v.id,visibility:'public'});await refresh();status('공개되었습니다.');}),'primary'));}
 else a.append(btn('이어하기 선택',()=>{resumeId=v.id;syncUpload();status('동일한 파일을 선택하고 중단된 업로드 이어하기를 누르세요.');}));
 r.append(a);o.append(r);}
 syncUpload();
}
function syncUpload(){$('upload').disabled=busy||!prepared||!selected;$('resume').disabled=busy||!prepared||!resumeId||!selected;}
async function onFiles(list){if(!list.length)return;prepared=null;syncUpload();$('entry').replaceChildren();$('entry').disabled=true;status('파일 검사 중...');prepared=await prepareFiles([...list]);const choices=prepared.filter(f=>f.path.toLowerCase().endsWith('.html')).map(x=>x.path).sort((a,b)=>a.length-b.length);for(const path of choices){const opt=el('option',path);opt.value=path;$('entry').append(opt);}const index=choices.find(x=>x==='index.html'||x.endsWith('/index.html'));if(index)$('entry').value=index;$('entry').disabled=false;$('selection').textContent=prepared.length+'개 · '+Math.ceil(prepared.reduce((s,f)=>s+f.data.length,0)/1024)+' KiB';status('파일 검사 완료');}
async function upload(reuse){const p=selected;const manifest=prepared.map(({path,data,sha256})=>({path,size_bytes:data.length,sha256}));let v;
 if(reuse){v=versions.find(x=>x.id===resumeId&&x.status==='staging');if(!v||v.entrypoint!==$('entry').value)throw Error('같은 실행 HTML을 선택해야 합니다.');}
 else {v=(await post('versions',{project:p.id,entrypoint:$('entry').value,files:manifest})).version;resumeId=v.id;versions.unshift(v);}
 $('progress').hidden=false;$('progress').max=prepared.length;$('progress').value=0;
 try{for(const f of prepared){status('업로드 '+($('progress').value+1)+' / '+prepared.length+' · '+f.path);await studio('upload?'+new URLSearchParams({version:v.id,path:f.path}),{method:'PUT',binary:f.data});$('progress').value++;}
 await post('finalize',{version:v.id});resumeId=null;prepared=null;$('selection').textContent='업로드 완료';$('entry').replaceChildren();$('entry').disabled=true;$('files').value='';$('folder').value='';await versionsRefresh();status('업로드 완료. 테스트 플레이 또는 공개를 선택하세요.');
 }catch(e){await versionsRefresh().catch(()=>{});throw e;}finally{$('progress').hidden=true;}}
$('new-project').onclick=()=>{$('new-panel').hidden=false;$('create-form').elements.title.focus();};
$('cancel-new').onclick=()=>{$('new-panel').hidden=true;};
$('create-form').onsubmit=e=>{e.preventDefault();run(async()=>{const form=$('create-form'),fd=new FormData(form);const p=(await post('projects',{title:fd.get('title'),description:fd.get('description')})).project;$('new-panel').hidden=true;form.reset();await refresh();await selectProject(p.id);status('프로젝트가 생성되었습니다.');});};
$('refresh').onclick=()=>run(refresh);$('tab-public').onclick=()=>tab('public');$('tab-mine').onclick=()=>tab('mine');
$('files').onchange=e=>{const list=[...e.target.files];$('folder').value='';run(()=>onFiles(list));};$('folder').onchange=e=>{const list=[...e.target.files];$('files').value='';run(()=>onFiles(list));};
$('upload').onclick=()=>run(()=>upload(false));$('resume').onclick=()=>run(()=>upload(true));
$('unpublish').onclick=()=>run(async()=>{await post('publish',{project:selected.id,visibility:'private'});await refresh();status('비공개 전환되었습니다.');});
run(refresh);

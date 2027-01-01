import {studio,post,studioSession,friendly,HOST} from './creative-api.js?v=3';
import {refreshButter,stableLink,copyStable} from './creative-butter.js?v=3';
import {prepareFiles} from './creative-zip.js';
const $=id=>document.getElementById(id), GENRES=['기타','RPG','모험','시뮬레이션','퍼즐','액션','전략','스포츠','보드','교육'];
let data={mine:[],published:[]},selected=null,versions=[],prepared=null,busy=false,resumeId=null,page=0,total=0,currentTab='public';
const el=(tag,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;if(cls)x.className=cls;return x;};
const btn=(text,fn,cls='')=>{const x=el('button',text,cls);x.type='button';x.addEventListener('click',fn);return x;};
const link=(text,file,params)=>{const x=el('a',text,'action-link');x.href=file+'?'+new URLSearchParams(params);return x;};
const status=(text='',err=false)=>{$('status').textContent=text;$('status').classList.toggle('error',err);};
const count=n=>Number(n||0).toLocaleString('ko-KR'), hours=s=>{s=Number(s||0);return s>=3600?(s/3600).toFixed(1)+'시간':Math.floor(s/60)+'분';};
for(const g of GENRES){for(const x of ['genre','edit-genre']){const opt=el('option',g);opt.value=g;$(x).append(opt);}}
async function run(fn){if(busy)return;busy=true;$('refresh').disabled=true;$('new-project').disabled=true;$('files').disabled=true;$('folder').disabled=true;syncUpload();try{status();await fn();}catch(e){status(friendly(e),true);}finally{busy=false;$('refresh').disabled=false;$('new-project').disabled=false;$('files').disabled=false;$('folder').disabled=false;syncUpload();}}
function tab(name){currentTab=name;for(const x of ['public','mine','tests','mod']){$(x+'-panel').hidden=x!==name;$('tab-'+x).setAttribute('aria-pressed',String(x===name));}}
function openPlayer(p,v,grant){const u=new URL('creative-player.html',location.href);u.searchParams.set('id',p.id||p.project);if(v)u.searchParams.set('version',v.id||v);if(grant)u.searchParams.set('grant',grant);location.href=u.href;}
function compactStats(s={}){return el('div','접속 '+count(s.live)+'명 · 플레이 '+count(s.plays)+'회 · ★ '+(s.rating_count?Number(s.rating).toFixed(1):'—')+' ('+count(s.rating_count)+')','card-stats');}
function renderList(target,games,mine){
 const parent=$(target);parent.replaceChildren();
 if(!games.length){parent.append(el('p',mine?'등록한 프로젝트가 없습니다.':'조건에 맞는 게임이 없습니다.','subtle'));return;}
 for(const p of games){const card=el('article','','card'),tag=el('div',p.genre||'기타','tag');if(!mine&&p.has_thumbnail){const img=el('img','','game-thumbnail');img.src=HOST+'/thumb/'+p.id;img.alt=p.title+' 썸네일';img.loading='lazy';img.onerror=()=>img.remove();card.append(img);}card.append(tag,el('h3',p.title),el('p',p.description||'설명 없음'));const a=el('div','','actions');
 if(mine&&p.archived_at){card.append(el('small','보관됨 · 데이터 유지','subtle'));a.append(btn('복원',()=>run(async()=>{await post('project/archive',{project:p.id,archive:false});await refresh();status('비공개 상태로 복원했습니다.');}),'primary'));}
 else if(mine){card.append(el('small',p.hidden?'개발자 공개 제한':p.visibility==='public'?'공개 중':'비공개','tag'));a.append(btn('프로젝트 관리',()=>run(()=>selectProject(p.id)),'primary'));}
 else {card.append(link(p.creator||'Creator','creative-creator.html',{number:p.creator_no}),compactStats(p.stats));a.append(btn('플레이',()=>openPlayer(p),'primary'),link('상세','creative-detail.html',{id:p.id}),btn('주소 복사',()=>copyStable(p.id).then(x=>status(x)),'quiet'));}
 card.append(a);parent.append(card);}
}
function setPage(games,t,pg){page=pg;total=Number(t||0);renderList('public-games',games,false);$('result-count').textContent='게임 '+count(total)+'개';$('page-number').textContent=(page+1)+' / '+Math.max(1,Math.ceil(total/24));$('prev').disabled=page===0;$('next').disabled=(page+1)*24>=total;}
async function catalog(n=0){const q=new URLSearchParams({q:$('search').value.trim(),genre:$('genre').value,sort:$('sort').value,page:String(n)});const out=await studio('catalog?'+q);setPage(out.games,out.total,out.page);}
async function refresh(){
 const s=await studioSession();data=await studio('projects');$('identity').textContent=s.player.nickname+' · '+s.player.account_number+(data.creator?' · Creator':'');$('creator-link').hidden=!data.creator;$('income-link').hidden=!data.creator;refreshButter().catch(()=>{document.querySelector('[data-butter-wallet]').textContent='버터 조회 실패';});$('creator-link').href='creative-creator.html?'+new URLSearchParams({number:s.player.account_number});$('tab-mod').hidden=!data.dev;
 renderList('my-games',data.mine.filter(x=>!x.archived_at),true);const archived=data.mine.filter(x=>x.archived_at);$('archive-heading').hidden=!archived.length;renderList('archived-games',archived,true);$('archived-games').hidden=!archived.length;
 if(page===0&&!$('search').value&&!$('genre').value&&$('sort').value==='new')setPage(data.published,data.total,0);else await catalog(page);
 if(selected){const p=data.mine.find(x=>x.id===selected.id&&!x.archived_at);if(p){selected=p;await versionsRefresh();await statsRefresh();await invitesRefresh();}else{$('manager').hidden=true;selected=null;}}
 if(currentTab==='tests')await testsRefresh();if(currentTab==='mod'&&data.dev)await modRefresh();
}
async function selectProject(id){
 selected=data.mine.find(p=>p.id===id&&!p.archived_at);if(!selected)return;prepared=null;resumeId=null;$('files').value='';$('folder').value='';$('entry').replaceChildren();$('entry').disabled=true;$('selection').textContent='선택된 파일 없음';$('invite-created').hidden=true;
 $('manager').hidden=false;tab('mine');$('edit-title').value=selected.title;$('edit-description').value=selected.description||'';$('edit-genre').value=selected.genre||'기타';await versionsRefresh();await statsRefresh();await invitesRefresh();$('manager').scrollIntoView({behavior:'smooth'});
}
async function statsRefresh(){
 if(!selected)return;const r=await studio('stats?'+new URLSearchParams({project:selected.id})),s=r.stats||{};
 const box=$('project-stats');box.replaceChildren();
 for(const [k,v] of [['현재 접속',count(s.live)+'명'],['순수 이용자',count(s.players)+'명'],['유효 플레이',count(s.plays)+'회'],['활성 플레이 시간',hours(s.seconds)],['2회 이상 방문',count(s.returning)+'명'],['평점',s.rating_count?Number(s.rating).toFixed(2)+' / 5 ('+count(s.rating_count)+')':'평가 없음']]){const item=el('div','','metric');item.append(el('small',k),el('strong',v));box.append(item);}
 const graph=$('daily-stats');graph.replaceChildren(el('h4','최근 14일 · 한국시간'),el('p','활성 플레이 시간 / 유효 플레이 수','subtle'));const rows=r.days.map(d=>({activity_date:d,...(r.daily.find(x=>x.activity_date===d)||{})}));const max=Math.max(1,...rows.map(x=>Number(x.seconds||0)));
 for(const x of rows){const row=el('div','','daily-row'),bar=el('div','','daily-track'),fill=el('div','','daily-fill');fill.style.width=(100*Number(x.seconds||0)/max)+'%';bar.append(fill);row.append(el('span',x.activity_date.slice(5)),bar,el('span',hours(x.seconds)+' · '+count(x.plays)+'회'));graph.append(row);}
}
async function versionsRefresh(){
 const p=selected;$('project-title').textContent=p.title+(p.hidden?' · 공개 제한':'');$('project-description').textContent=p.description||'설명 없음';$('unpublish').disabled=p.visibility!=='public';
 versions=(await studio('versions?'+new URLSearchParams({project:p.id}))).versions;
 const o=$('versions');o.replaceChildren(el('h3','버전 관리'));if(!versions.length)o.append(el('p','아직 업로드한 버전이 없습니다.','subtle'));
 for(const v of versions){const r=el('div','','version'),name=el('div'),a=el('div','','actions');name.append(el('strong','v'+v.version_no+' · '+(v.status==='ready'?'준비 완료':v.status==='deleting'?'삭제 진행 중':'업로드 대기')),el('div',v.entrypoint+' · '+Math.ceil(v.total_bytes/1024)+' KiB','subtle'));r.append(name);
 if(v.status==='ready'){a.append(btn('테스트 플레이',()=>openPlayer(p,v)),link('블록 연동','creative-blocks.html',{version:v.id}),btn('초대 생성',()=>run(async()=>{const out=await post('invites',{version:v.id});showInvite(out);await invitesRefresh();})),btn(p.visibility==='public'&&p.published_version_id===v.id?'공개 중':'공개하기',()=>run(async()=>{await post('publish',{project:p.id,version:v.id,visibility:'public'});await refresh();status('공개되었습니다.');}),'primary'));}
 else if(v.status==='staging')a.append(btn('이어하기 선택',()=>{resumeId=v.id;syncUpload();status('동일한 파일을 선택하고 이어하기를 누르세요.');}));
 if(!(p.visibility==='public'&&p.published_version_id===v.id))a.append(btn(v.status==='deleting'?'삭제 재시도':'버전 삭제',()=>{if(confirm('이 버전의 게임 파일·연동 규칙만 삭제할까요? 계정 저장 데이터는 남습니다.'))run(async()=>{await post('versions/delete',{version:v.id});if(resumeId===v.id)resumeId=null;await versionsRefresh();status('버전을 삭제했습니다.');});},'danger'));
 r.append(a);o.append(r);}
 syncUpload();
}
function showInvite(out){const o=$('invite-created');o.hidden=false;o.replaceChildren(el('h3','테스트 초대 코드'),el('p','7일 동안 유효 · 로그인한 회원 최대 30명 · 통계 제외'));const url=new URL('creative-studio.html',location.href);url.searchParams.set('invite',out.code);const text=el('input');text.readOnly=true;text.value=url.href;o.append(el('strong',out.code),text,btn('초대 링크 복사',async()=>{try{await navigator.clipboard.writeText(url.href);status('복사되었습니다.');}catch{ text.select();status('선택된 주소를 복사해 주세요.');}}));}
async function invitesRefresh(){const out=await studio('invites?'+new URLSearchParams({project:selected.id})),o=$('invites');o.replaceChildren(el('h3','테스트 초대 관리'));if(!out.invites.length)o.append(el('p','등록된 초대 없음','subtle'));for(const x of out.invites){const row=el('div','','version');row.append(el('span',(x.revoked?'회수됨':Date.parse(x.expires_at)<Date.now()?'만료':'사용 가능')+' · '+new Date(x.expires_at).toLocaleString('ko-KR')));if(!x.revoked&&Date.parse(x.expires_at)>Date.now())row.append(btn('회수',()=>run(async()=>{await post('invites/revoke',{invite:x.id});await invitesRefresh();status('초대 및 관련 테스트 권한을 회수했습니다.');})));o.append(row);}}
async function testsRefresh(){const out=await studio('invites/mine'),o=$('test-games');o.replaceChildren();if(!out.grants.length)o.append(el('p','유효한 테스트 초대가 없습니다.','subtle'));for(const g of out.grants){const card=el('article','','card');card.append(el('h3',g.title),el('small','만료 '+new Date(g.expires_at).toLocaleString('ko-KR')),btn('초대 테스트',()=>openPlayer(g,g.version,g.grant),'primary'));o.append(card);}}
async function redeem(code){const g=await post('invites/redeem',{code});const url=new URL(location.href);url.searchParams.delete('invite');history.replaceState({},'',url);openPlayer(g,g.version,g.grant);}
async function modRefresh(){const out=await studio('moderation'),o=$('reports-list'),h=$('hidden-list');o.replaceChildren();h.replaceChildren();
 if(!out.reports.length)o.append(el('p','미처리 신고가 없습니다.'));for(const r of out.reports){const c=el('article','','panel');c.append(el('h3',r.creative_projects?.title||'게임'),el('p',r.reason));const a=el('div','','actions');a.append(btn('공개 제한',()=>{if(confirm('이 게임의 공개와 테스트 초대를 제한할까요?'))run(async()=>{await post('moderation',{project:r.project_id,hidden:true,report:r.id});await modRefresh();});},'danger'),btn('신고 처리',()=>run(async()=>{await post('moderation',{report:r.id});await modRefresh();})));c.append(a);o.append(c);}
 if(!out.hidden.length)h.append(el('p','공개 제한된 게임이 없습니다.'));for(const p of out.hidden){const c=el('div','','version');c.append(el('strong',p.title),btn('공개 제한 해제',()=>run(async()=>{await post('moderation',{project:p.id,hidden:false});await modRefresh();})));h.append(c);}
}
function syncUpload(){$('upload').disabled=busy||!prepared||!selected;$('resume').disabled=busy||!prepared||!resumeId||!selected;}
async function onFiles(list){if(!list.length)return;prepared=null;syncUpload();$('entry').replaceChildren();$('entry').disabled=true;status('파일 검사 중...');prepared=await prepareFiles([...list]);const choices=prepared.filter(f=>f.path.toLowerCase().endsWith('.html')).map(x=>x.path).sort((a,b)=>a.length-b.length);for(const path of choices){const opt=el('option',path);opt.value=path;$('entry').append(opt);}const index=choices.find(x=>x==='index.html'||x.endsWith('/index.html'));if(index)$('entry').value=index;$('entry').disabled=false;$('selection').textContent=prepared.length+'개 · '+Math.ceil(prepared.reduce((s,f)=>s+f.data.length,0)/1024)+' KiB';status('파일 검사 완료');}
async function upload(reuse){const p=selected,manifest=prepared.map(({path,data,sha256})=>({path,size_bytes:data.length,sha256}));let v;
 if(reuse){v=versions.find(x=>x.id===resumeId&&x.status==='staging');if(!v||v.entrypoint!==$('entry').value)throw Error('같은 실행 HTML을 선택해야 합니다.');}
 else {v=(await post('versions',{project:p.id,entrypoint:$('entry').value,files:manifest})).version;resumeId=v.id;versions.unshift(v);}
 $('progress').hidden=false;$('progress').max=prepared.length;$('progress').value=0;
 try{for(const f of prepared){status('업로드 '+($('progress').value+1)+' / '+prepared.length+' · '+f.path);await studio('upload?'+new URLSearchParams({version:v.id,path:f.path}),{method:'PUT',binary:f.data});$('progress').value++;}
 await post('finalize',{version:v.id});resumeId=null;prepared=null;$('selection').textContent='업로드 완료';$('entry').replaceChildren();$('entry').disabled=true;$('files').value='';$('folder').value='';await versionsRefresh();status('업로드 완료. 블록 연동 또는 테스트 플레이를 선택하세요.');
 }catch(e){await versionsRefresh().catch(()=>{});throw e;}finally{$('progress').hidden=true;}}
$('new-project').onclick=()=>{$('new-panel').hidden=false;$('create-form').elements.title.focus();};$('cancel-new').onclick=()=>{$('new-panel').hidden=true;};$('create-form').onsubmit=e=>{e.preventDefault();run(async()=>{const form=$('create-form'),fd=new FormData(form),p=(await post('projects',{title:fd.get('title'),description:fd.get('description')})).project;$('new-panel').hidden=true;form.reset();await refresh();await selectProject(p.id);status('프로젝트가 생성되었습니다.');});};
$('edit-form').onsubmit=e=>{e.preventDefault();run(async()=>{await post('project/edit',{project:selected.id,title:$('edit-title').value,description:$('edit-description').value,genre:$('edit-genre').value});await refresh();status('수정되었습니다.');});};
$('archive').onclick=()=>{if(confirm('프로젝트를 보관할까요? 비공개 전환되며 저장된 데이터는 유지됩니다.'))run(async()=>{await post('project/archive',{project:selected.id,archive:true});await refresh();status('보관되었습니다.');});};
$('share-project').onclick=()=>{if(selected)copyStable(selected.id).then(x=>status(x));};
$('refresh').onclick=()=>run(refresh);$('tab-public').onclick=()=>tab('public');$('tab-mine').onclick=()=>tab('mine');$('tab-tests').onclick=()=>run(async()=>{tab('tests');await testsRefresh();});$('tab-mod').onclick=()=>run(async()=>{tab('mod');await modRefresh();});$('search-form').onsubmit=e=>{e.preventDefault();run(()=>catalog(0));};$('prev').onclick=()=>run(()=>catalog(Math.max(0,page-1)));$('next').onclick=()=>run(()=>catalog(page+1));
$('files').onchange=e=>{const list=[...e.target.files];$('folder').value='';run(()=>onFiles(list));};$('folder').onchange=e=>{const list=[...e.target.files];$('files').value='';run(()=>onFiles(list));};$('upload').onclick=()=>run(()=>upload(false));$('resume').onclick=()=>run(()=>upload(true));
$('thumbnail-upload').onclick=()=>run(async()=>{const f=$('thumbnail').files[0];if(!selected||!f)throw Error('이미지를 선택하세요.');if(f.size>10*1024*1024)throw Error('원본 이미지 최대 10 MiB');const bitmap=await createImageBitmap(f);if(bitmap.width*bitmap.height>30000000){bitmap.close();throw Error('이미지가 너무 큽니다.');}const c=document.createElement('canvas');c.width=640;c.height=360;const ctx=c.getContext('2d'),scale=Math.max(640/bitmap.width,360/bitmap.height);ctx.drawImage(bitmap,(640-bitmap.width*scale)/2,(360-bitmap.height*scale)/2,bitmap.width*scale,bitmap.height*scale);bitmap.close();const blob=await new Promise(r=>c.toBlob(r,'image/webp',0.85));if(!blob||blob.type!=='image/webp'||blob.size>524288)throw Error('WebP 이미지 변환에 실패했습니다.');await studio('thumbnail?'+new URLSearchParams({project:selected.id}),{method:'PUT',binary:new Uint8Array(await blob.arrayBuffer())});$('thumbnail').value='';await refresh();status('썸네일 저장 완료');});
$('unpublish').onclick=()=>run(async()=>{await post('publish',{project:selected.id,visibility:'private'});await refresh();status('비공개 전환되었습니다.');});
$('invite-form').onsubmit=e=>{e.preventDefault();run(()=>redeem($('invite-code').value.trim()));};
run(async()=>{await refresh();const invite=new URLSearchParams(location.search).get('invite');if(invite){$('invite-code').value=invite;tab('tests');await testsRefresh();}});

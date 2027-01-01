import {post,HOST,friendly,studioSession} from './creative-api.js?v=3';
import {createFitter} from './creative-fit.js?v=20270101touch1';
import {getBankToken} from './game-api.js';
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search),id=query.get('id'),version=query.get('version'),grant=query.get('grant');
let fitter=null,port=null,frame=null,launchSeq=0,loading=false,activeBank=null;
let immersive=false;
let sessionId=null,lastActivity=0,lastPulse=0,wasActive=false,pulseBusy=false,timer=null,runRating=false;
const status=(s,err=false)=>{$('status').textContent=s;$('status').classList.toggle('error',err);};
function updateDisplay({mode,scale,pending,message=''}){
 $('native-mode').setAttribute('aria-pressed',String(mode==='native'));$('fit-mode').setAttribute('aria-pressed',String(mode==='fit'));
 $('display-info').textContent=pending?'측정 중':Math.round(scale*100)+'%';$('display-info').title=message|| (mode==='native'?'원본 터치 영역 유지':'수동으로 화면 맞춤');
 if(message&&!pending)$('display-info').textContent='원본 100%';
}
function focusGame(){try{frame?.focus({preventScroll:true});}catch{frame?.focus();}}
function clean(){
 if(timer){clearInterval(timer);timer=null;}
 if(sessionId&&getBankToken()===activeBank){post('play/tick',{session:sessionId,active:false,end:true}).catch(()=>{});}
 sessionId=null;lastActivity=0;lastPulse=0;wasActive=false;runRating=false;
 if(fitter){fitter.destroy();fitter=null;}$('native-mode').disabled=true;$('fit-mode').disabled=true;if(port){port.close();port=null;}if(frame){frame.remove();frame=null;}
}
function activeNow(){return !!frame&&document.visibilityState==='visible'&&document.hasFocus()&&document.activeElement===frame&&Date.now()-lastActivity<90000;}
async function pulse(force=false){
 if(!sessionId||pulseBusy||getBankToken()!==activeBank)return;
 const active=activeNow();if(!active&&!wasActive&&!force)return;
 if(Date.now()-lastPulse<15000&&!force)return;
 const sid=sessionId;lastPulse=Date.now();pulseBusy=true;wasActive=active;
 try{const r=await post('play/tick',{session:sid,active,end:false});if(sessionId!==sid)return;if(r.ended){sessionId=null;if(timer)clearInterval(timer);timer=null;$('playtime').textContent='통계 세션 종료 · 게임 다시 실행 시 재연결';return;}
 $('playtime').textContent='이번 세션 활성 플레이 '+Math.floor((r.seconds||0)/60)+'분 '+((r.seconds||0)%60)+'초';
 if(r.qualified&&!runRating){runRating=true;await refreshRating();}
 if((r.seconds||0)>=120&&$('rating').disabled)await refreshRating();
 }catch(e){$('playtime').textContent='통계 연결 지연 · 게임 저장에는 영향 없음';}finally{pulseBusy=false;}
}
async function refreshRating(){
 if(version||grant)return;try{const d=await (await import('./creative-api.js?v=3')).studio('detail?'+new URLSearchParams({project:id}));$('rating').disabled=!d.can_rate;if(d.my_rating)$('rating-value').value=String(d.my_rating);$('rating-status').textContent=d.my_rating?'내 평점 '+d.my_rating+' / 5':d.can_rate?'평점 등록 가능':'유효 플레이 2분부터 평점 등록 가능';}catch{}
}

async function launch(){
 if(loading)return; loading=true;const seq=++launchSeq;clean();status('게임을 준비하고 있습니다.');
 try{
 const session=await studioSession();activeBank=session.bank;const launch=await post('launch',{project:id,...(grant?{grant}:version?{version}:{})});
 if(seq!==launchSeq)return;
 sessionId=launch.session||null;if(sessionId){timer=setInterval(()=>pulse(),45000);$('playtime').textContent='활성 플레이 시간 집계 중';}else $('playtime').textContent=launch.mode==='test'?'초대 테스트 · 공개 통계 제외':'미리보기/제작자 플레이 · 공개 통계 제외';$('rating-panel').hidden=launch.mode!=='public';refreshRating();
 const url=new URL(launch.url);if(url.origin!==HOST||!url.pathname.startsWith('/g/')||launch.project!==id)throw Error('BAD_GAME_URL');
 $('title').textContent=launch.title;document.title=launch.title+' · GEMU Creative';const f=document.createElement('iframe');frame=f;
 f.title=launch.title;f.setAttribute('sandbox','allow-scripts allow-pointer-lock');f.setAttribute('referrerpolicy','no-referrer');f.allow='fullscreen';f.allowFullscreen=true;let loads=0;
 f.addEventListener('load',()=>{if(frame!==f||seq!==launchSeq)return;
 // A navigation to a different document must not inherit the old capability.
 if(++loads!==1){if(port)port.close();port=null;lastActivity=0;pulse(true);status('게임 내부 페이지 이동: 클라우드 저장 연결이 종료되었습니다. 다시 실행하면 연결됩니다.',true);return;}
 const channel=new MessageChannel();port=channel.port1;let rate=[];const ready=setTimeout(()=>{status('게임 실행됨 · SDK 연결 응답 없음');},5000);
 port.onmessage=async e=>{if(seq!==launchSeq||frame!==f||getBankToken()!==session.bank)return;const m=e.data;
 if(m?.type==='GEMU_HELLO'){clearTimeout(ready);port?.postMessage({type:'GEMU_READY',player:launch.player});status('게임 실행 중 · 계정 저장 연동됨');return;}
 if(m?.type==='GEMU_SIZE'){fitter?.report(m);return;}
 if(m?.type==='GEMU_ACTIVITY'){if(activeNow()||document.visibilityState==='visible'&&document.hasFocus()&&document.activeElement===frame){lastActivity=Date.now();if(!wasActive)pulse();}return;}
 if(m?.type!=='GEMU_SAVE'||!Number.isSafeInteger(m.id)||!['save','load','delete'].includes(m.op)||typeof m.key!=='string'||!/^[A-Za-z0-9_.-]{1,64}$/.test(m.key))return;
 const current=port,now=Date.now();rate=rate.filter(t=>now-t<60000);
 if(rate.length>=30){current?.postMessage({id:m.id,ok:false,message:'RATE_LIMIT'});return;}rate.push(now);
 try{if(m.op==='save'&&(m.value===undefined||new TextEncoder().encode(JSON.stringify(m.value)).length>65536))throw Error('SAVE_LIMIT');
 const result=await post('save',{project:launch.project,op:m.op,key:m.key,...(m.op==='save'?{value:m.value}:{})});if(current===port)current.postMessage({id:m.id,ok:true,result});}
 catch(e){if(current===port)current?.postMessage({id:m.id,ok:false,message:friendly(e)});}
 };
 port.start();f.contentWindow.postMessage({type:'GEMU_CONNECT'},'*',[channel.port2]);
 });
 f.src=url.href;$('frame-space').append(f);fitter=createFitter($('frame-space'),f,()=>port?.postMessage({type:'GEMU_MEASURE'}),updateDisplay);$('native-mode').disabled=false;$('fit-mode').disabled=false;status('게임 로딩 중');
 }catch(e){status(friendly(e),true);}finally{loading=false;}
}
$('reload').onclick=launch;
$('native-mode').onclick=()=>{fitter?.setMode('native');focusGame();};
$('fit-mode').onclick=()=>{fitter?.setMode('fit');focusGame();};
$('rating').onclick=async()=>{try{const score=Number($('rating-value').value);await post('rating',{project:id,score});await refreshRating();$('rating-status').textContent='평점 '+score+'점 저장 완료';}catch(e){$('rating-status').textContent=friendly(e);}};
document.addEventListener('visibilitychange',()=>{if(document.hidden){lastActivity=0;pulse(true);}});
window.addEventListener('blur',()=>{lastActivity=0;pulse(true);});

function syncFullscreen(){
 const full=immersive||document.fullscreenElement===$('frame-space');
 $('exit-fullscreen').hidden=!full;$('fullscreen').textContent=full?'전체 화면 종료':'전체 화면';
}
async function exitFull(){
 if(document.fullscreenElement===$('frame-space')){try{await document.exitFullscreen();}catch{}}
 immersive=false;$('frame-space').classList.remove('immersive');syncFullscreen();focusGame();
}
$('fullscreen').onclick=async()=>{
 if(immersive||document.fullscreenElement===$('frame-space')){await exitFull();return;}
 try{
  if(typeof $('frame-space').requestFullscreen!=='function')throw Error('unavailable');
  await $('frame-space').requestFullscreen();
 }catch{
  // On mobile browsers that do not provide native fullscreen, expand the
  // iframe to the browser's visible viewport without transforming it.
  immersive=true;$('frame-space').classList.add('immersive');
 }
 syncFullscreen();focusGame();
};
$('exit-fullscreen').onclick=exitFull;
document.addEventListener('fullscreenchange',syncFullscreen);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&immersive)exitFull();});
window.addEventListener('storage',()=>{if(getBankToken()!==activeBank){++launchSeq;clean();status('로그인이 종료되었습니다. 홈에서 다시 로그인해 주세요.',true);}});
window.addEventListener('pagehide',()=>{++launchSeq;clean();});
window.addEventListener('pageshow',e=>{if(e.persisted)launch();});
launch();

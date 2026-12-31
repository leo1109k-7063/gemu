import {post,HOST,friendly,studioSession} from './creative-api.js';
import {getBankToken} from './game-api.js';
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search),id=query.get('id'),version=query.get('version');
let port=null,frame=null,launchSeq=0,loading=false,activeBank=null;
const status=(s,err=false)=>{$('status').textContent=s;$('status').classList.toggle('error',err);};
function clean(){if(port){port.close();port=null;}if(frame){frame.remove();frame=null;}}
async function launch(){
 if(loading)return; loading=true;const seq=++launchSeq;clean();status('게임을 준비하고 있습니다.');
 try{
 const session=await studioSession();activeBank=session.bank;const launch=await post('launch',{project:id,...(version?{version}:{})});
 if(seq!==launchSeq)return;
 const url=new URL(launch.url);if(url.origin!==HOST||!url.pathname.startsWith('/g/')||launch.project!==id)throw Error('BAD_GAME_URL');
 $('title').textContent=launch.title;document.title=launch.title+' · GEMU Creative';const f=document.createElement('iframe');frame=f;
 f.title=launch.title;f.setAttribute('sandbox','allow-scripts allow-pointer-lock');f.setAttribute('referrerpolicy','no-referrer');f.allow='fullscreen';f.allowFullscreen=true;let loads=0;
 f.addEventListener('load',()=>{if(frame!==f||seq!==launchSeq)return;
 // A navigation to a different document must not inherit the old capability.
 if(++loads!==1){if(port)port.close();port=null;status('게임 내부 페이지 이동: 클라우드 저장 연결이 종료되었습니다. 다시 실행하면 연결됩니다.',true);return;}
 const channel=new MessageChannel();port=channel.port1;let rate=[];const ready=setTimeout(()=>{status('게임 실행됨 · SDK 연결 응답 없음');},5000);
 port.onmessage=async e=>{if(seq!==launchSeq||frame!==f||getBankToken()!==session.bank)return;const m=e.data;
 if(m?.type==='GEMU_HELLO'){clearTimeout(ready);port?.postMessage({type:'GEMU_READY',player:launch.player});status('게임 실행 중 · 계정 저장 연동됨');return;}
 if(m?.type!=='GEMU_SAVE'||!Number.isSafeInteger(m.id)||!['save','load','delete'].includes(m.op)||typeof m.key!=='string'||!/^[A-Za-z0-9_.-]{1,64}$/.test(m.key))return;
 const current=port,now=Date.now();rate=rate.filter(t=>now-t<60000);
 if(rate.length>=30){current?.postMessage({id:m.id,ok:false,message:'RATE_LIMIT'});return;}rate.push(now);
 try{if(m.op==='save'&&(m.value===undefined||new TextEncoder().encode(JSON.stringify(m.value)).length>65536))throw Error('SAVE_LIMIT');
 const result=await post('save',{project:launch.project,op:m.op,key:m.key,...(m.op==='save'?{value:m.value}:{})});if(current===port)current.postMessage({id:m.id,ok:true,result});}
 catch(e){if(current===port)current?.postMessage({id:m.id,ok:false,message:friendly(e)});}
 };
 port.start();f.contentWindow.postMessage({type:'GEMU_CONNECT'},'*',[channel.port2]);
 });
 f.src=url.href;$('frame-space').append(f);status('게임 로딩 중');
 }catch(e){status(friendly(e),true);}finally{loading=false;}
}
$('reload').onclick=launch;
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('frame-space').requestFullscreen();}catch(e){status('전체 화면을 사용할 수 없습니다.',true);}};
window.addEventListener('storage',()=>{if(getBankToken()!==activeBank){++launchSeq;clean();status('로그인이 종료되었습니다. 홈에서 다시 로그인해 주세요.',true);}});
window.addEventListener('pagehide',()=>{++launchSeq;clean();});
window.addEventListener('pageshow',e=>{if(e.persisted)launch();});
launch();

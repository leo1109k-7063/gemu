import {studio,post,friendly,studioSession} from './creative-api.js?v=3';
import {copyStable} from "./creative-butter.js?v=3";
const $=id=>document.getElementById(id),id=new URLSearchParams(location.search).get('id');let busy=false;
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
const status=(s='',bad=false)=>{$('status').textContent=s;$('status').classList.toggle('error',bad);};
const fmt=n=>Number(n||0).toLocaleString('ko-KR'),hrs=s=>Number(s||0)>=3600?(Number(s)/3600).toFixed(1)+'시간':Math.floor(Number(s||0)/60)+'분';
async function refresh(){const session=await studioSession(),d=await studio('detail?'+new URLSearchParams({project:id})),p=d.project,s=d.stats||{};$('title').textContent=p.title;$('description').textContent=(p.genre||'기타')+' · '+(p.description||'설명 없음');document.title=p.title+' · GEMU';
 const a=el('a',d.creator?.nickname||'Creator','action-link');if(d.creator?.account_number)a.href='creative-creator.html?'+new URLSearchParams({number:d.creator.account_number});$('creator').replaceChildren(a);
 const o=$('stats');o.replaceChildren();for(const [k,v] of [['현재 접속',fmt(s.live)+'명'],['순수 이용자',fmt(s.players)+'명'],['플레이 횟수',fmt(s.plays)+'회'],['활성 시간',hrs(s.seconds)],['평점',s.rating_count?Number(s.rating).toFixed(2)+' / 5':'—'],['평가 인원',fmt(s.rating_count)+'명']]){const card=el('div','','metric');card.append(el('small',k),el('strong',v));o.append(card);}
 const own=d.creator?.account_number===session.player.account_number;$('play').disabled=p.visibility!=='public'||p.hidden||!!p.archived_at;$('copy-url').disabled=$('play').disabled;$('support-creator').hidden=own||!d.creator?.account_number;$('support-creator').href=a.href;$('rate').disabled=!d.can_rate;$('rating-panel').hidden=own;$('report-panel').hidden=own||p.visibility!=='public'||p.hidden;
 if(d.my_rating)$('rating').value=String(d.my_rating);$('rating-status').textContent=d.my_rating?'내 평점: '+d.my_rating+'점 (수정 가능)':d.can_rate?'평점을 남길 수 있습니다.':'유효 플레이 1회 및 활성 시간 2분을 달성하면 평가할 수 있습니다. 현재 누적 '+fmt(d.my_seconds)+'초';}
async function run(fn){if(busy)return;busy=true;try{status();await fn();}catch(e){status(friendly(e),true);}finally{busy=false;}}
$('copy-url').onclick=()=>copyStable(id).then(x=>status(x));
$('refresh').onclick=()=>run(refresh);$('play').onclick=()=>location.href='creative-player.html?'+new URLSearchParams({id});$('rate').onclick=()=>run(async()=>{await post('rating',{project:id,score:Number($('rating').value)});await refresh();status('평점 등록 완료');});$('report-form').onsubmit=e=>{e.preventDefault();run(async()=>{await post('report',{project:id,reason:$('reason').value});$('reason').value='';status('신고가 접수되었습니다.');});};
run(refresh);

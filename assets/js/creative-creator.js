import {studio,studioSession,post,friendly} from './creative-api.js?v=3';
import {installDonation,refreshButter} from "./creative-butter.js?v=3";
const $=id=>document.getElementById(id);let number=new URLSearchParams(location.search).get('number');
const el=(tag,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;if(cls)x.className=cls;return x;};
function status(s='',bad=false){$('status').textContent=s;$('status').classList.toggle('error',bad);}
async function render(){if(!number)number=(await studioSession()).player.account_number;const d=await studio('creator?'+new URLSearchParams({number})),c=d.creator;$('name').textContent=c.nickname+' · Creator';$('bio').textContent=c.bio||'크리에이터 소개가 아직 없습니다.';$('joined').textContent='크리에이터 활동 시작 '+new Date(c.created_at).toLocaleDateString('ko-KR')+' · 공개 게임 '+d.total+'개';$('edit').hidden=!d.mine;installDonation(c.account_number,c.nickname,d.mine);if(d.mine)refreshButter().catch(()=>{});$('bio-input').value=c.bio||'';const o=$('games');o.replaceChildren();if(!d.games.length)o.append(el('p','공개 게임 없음','subtle'));
 for(const p of d.games){const card=el('article','','card'),a=el('a','게임 상세','action-link');a.href='creative-detail.html?'+new URLSearchParams({id:p.id});card.append(el('small',p.genre||'기타','tag'),el('h3',p.title),el('p',p.description||'설명 없음'),el('div','플레이 '+Number(p.stats?.plays||0).toLocaleString()+'회 · ★ '+(p.stats?.rating_count?Number(p.stats.rating).toFixed(1):'—'),'card-stats'),a);o.append(card);}}
$('bio-form').onsubmit=async e=>{e.preventDefault();try{await post('creator/profile',{bio:$('bio-input').value});await render();status('소개 저장 완료');}catch(e){status(friendly(e),true);}};
render().catch(e=>status(friendly(e),true));

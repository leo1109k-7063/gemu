import {getSession, submitSuggestion, getPublicSuggestions} from '../game-api.js?v=20261221penalty1';
const $ = id => document.getElementById(id);
const profile = getSession();
if (!profile?.nickname || profile.authVersion !== 2) { location.replace('index.html'); }
function show(id, message, error=false){ $(id).textContent=message; $(id).classList.toggle('error-text',error); }
function add(parent, tag, text, cls){const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;parent.append(el);}

// 페널티 안내 팝업의 [건의사항 바로가기]로 들어오면 ?category=페널티 정정 카테고리를 자동으로 고릅니다.
try {
  const requested = new URLSearchParams(location.search).get('category');
  if (requested) {
    const category = $('category');
    const option = [...category.options].find(o => o.value === requested);
    if (option) category.value = option.value;
  }
} catch { /* 주소를 읽지 못해도 기본 선택으로 둡니다. */ }

async function load(){
 $('refresh').disabled=true;show('listStatus','불러오는 중…');
 try {const result=await getPublicSuggestions();const items=result.suggestions || []; $('list').replaceChildren();
 for(const item of items){const card=document.createElement('article');card.className='entry';add(card,'strong',`${item.category} · ${item.resolved?'해결됨':'미해결'}`);add(card,'p',`${item.nickname} · ${new Date(item.created_at).toLocaleString('ko-KR')}`,'meta');add(card,'p',item.message);if(item.reply)add(card,'p','답변: '+item.reply,'reply');$('list').append(card);}
 show('listStatus',items.length?`최근 건의사항 ${items.length}개`:'등록된 건의사항이 없습니다.');
 }catch(e){show('listStatus',e.message,true);}finally{$('refresh').disabled=false;}
}
$('refresh').onclick=load;
$('suggestionForm').onsubmit=async e=>{e.preventDefault();const p=getSession();if(!p?.nickname || p.authVersion!==2){location.replace('index.html');return;}const message=$('message').value.trim();if(!message){show('status','내용을 입력해 주세요.',true);return;}$('send').disabled=true;try{await submitSuggestion(p.nickname,$('category').value,message);e.target.reset();show('status','건의사항을 접수했습니다.');await load();}catch(e){show('status',e.message,true);}finally{$('send').disabled=false;}};
if(profile?.nickname && profile.authVersion===2)load();

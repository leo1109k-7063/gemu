import {studio,post,friendly} from './creative-api.js?v=2';
const $=id=>document.getElementById(id), version=new URLSearchParams(location.search).get('version');
const events={start:'게임이 준비되었을 때',click:'버튼을 눌렀을 때',event:'사용자 이벤트 발생',auto:'자동 저장 주기',manual:'게임에서 직접 호출'};
const ops={save:'값 저장하기',load:'저장값 불러오기',delete:'저장값 삭제하기',exists:'저장값 존재 여부',account:'계정 번호 가져오기',nickname:'닉네임 가져오기'};
let meta=null,rules=[],dirty=false,busy=false;
const el=(tag,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;if(cls)x.className=cls;return x;};
const btn=(text,fn,cls='block-small')=>{const x=el('button',text,cls);x.type='button';x.onclick=fn;return x;};
const status=(s='',bad=false)=>{$('status').textContent=s;$('status').classList.toggle('error',bad);};
function mark(){dirty=true;status('아직 연동 규칙을 저장하지 않았습니다.');}
function change(fn,rebuild=false){fn();mark();if(rebuild)render();}
function label(name,node){const x=el('label',name);x.append(node);return x;}
function input(value,onChange,{type='text',max=160,min,step}={}){const x=el('input');x.type=type;x.value=value??'';if(type==='text')x.maxLength=max;if(min!==undefined)x.min=min;if(step!==undefined)x.step=step;x.oninput=()=>{onChange(type==='number'?Number(x.value):x.value);mark();};return x;}
function select(value,opts,onChange){const x=el('select');for(const [v,t] of Object.entries(opts)){const o=el('option',t);o.value=v;x.append(o);}x.value=value;x.onchange=()=>{onChange(x.value);mark();};return x;}
function action(op='save'){return {op,key:'progress',target:{kind:'var',path:'gameState.chapter'},...(op==='load'?{fallbackText:'1'}:{})};}
function rule(event){const row={event,actions:[action(event==='start'?'load':'save')]};if(event==='click')row.selector='#save';if(event==='event'||event==='manual')row.name='checkpoint';if(event==='auto')row.seconds=60;return row;}
function addRule(event){if(rules.length>=12)return status('이벤트 최대 12개',true);change(()=>rules.push(rule(event)),true);}
function move(arr,i,delta){const j=i+delta;if(j<0||j>=arr.length)return;change(()=>{[arr[i],arr[j]]=[arr[j],arr[i]];},true);}
function controls(arr,i){const x=el('div','','actions');const up=btn('↑',()=>move(arr,i,-1)),down=btn('↓',()=>move(arr,i,1));up.disabled=i===0;down.disabled=i===arr.length-1;const remove=btn('삭제',()=>change(()=>arr.splice(i,1),true));x.append(up,down,remove);return x;}
function actionView(r,a,i){
 const box=el('div','','block-action '+a.op),head=el('div','','block-header'),opts=r.event==='auto'?{save:ops.save}:ops;
 head.append(el('strong',String(i+1)+'. '+(ops[a.op]||'동작')),controls(r.actions,i));box.append(head);
 const row=el('div','','block-row');row.append(label('동작',select(a.op,opts,v=>{a.op=v;if(v==='load'&&a.fallbackText===undefined)a.fallbackText='null';render();})));
 if(['save','load','delete','exists'].includes(a.op))row.append(label('저장 키',input(a.key,v=>a.key=v,{max:64})));
 if(a.op!=='delete'){
  row.append(label('연결 대상',select(a.target.kind,{var:'전역 변수',dom:'DOM 요소'},v=>{a.target=v==='var'?{kind:'var',path:'gameState.chapter'}:{kind:'dom',selector:'#score',prop:'textContent'};render();})));
  if(a.target.kind==='var')row.append(label('변수 경로',input(a.target.path,v=>a.target.path=v,{max:120})));
  else row.append(label('CSS 선택자',input(a.target.selector,v=>a.target.selector=v)),label('속성',select(a.target.prop,{value:'입력값 (value)',textContent:'텍스트',checked:'체크 여부'},v=>a.target.prop=v)));
 }
 if(a.op==='load')row.append(label('데이터 없을 때 기본값 (JSON)',input(a.fallbackText??'null',v=>a.fallbackText=v,{max:4096})));
 box.append(row);return box;
}
function render(){
 const board=$('board');board.replaceChildren();if(!rules.length)board.append(el('p','위 이벤트 블록을 추가하여 연결을 시작하세요.','subtle'));
 for(const [i,r] of rules.entries()){
  const section=el('section','','block-event'),head=el('div','','block-header');head.append(el('strong',(i+1)+'. '+events[r.event]),controls(rules,i));section.append(head);
  const row=el('div','','block-row');row.append(label('이벤트',select(r.event,events,v=>{const n=rule(v);n.actions=v==='auto'?r.actions.filter(a=>a.op==='save'):r.actions;if(!n.actions.length)n.actions=[action('save')];rules[i]=n;render();})));
  if(r.event==='click')row.append(label('버튼 CSS 선택자',input(r.selector,v=>r.selector=v)));
  if(r.event==='event'||r.event==='manual')row.append(label('이벤트 이름',input(r.name,v=>r.name=v,{max:64})));
  if(r.event==='auto')row.append(label('저장 간격(초, 60~3600)',input(r.seconds,v=>r.seconds=v,{type:'number',min:60,step:15})));
  section.append(row);
  for(const [a,x] of r.actions.entries())section.append(actionView(r,x,a));
  const add=el('div','','actions');add.append(btn('+ 동작 블록',()=>{if(r.actions.length>=8)return status('이벤트당 동작 최대 8개',true);change(()=>r.actions.push(action('save')),true);}));
  section.append(add);board.append(section);
 }
}
function toConfig(){return {version:1,rules:rules.map(r=>({event:r.event,...(r.event==='click'?{selector:r.selector}:r.event==='auto'?{seconds:r.seconds}:['event','manual'].includes(r.event)?{name:r.name}:{}),actions:r.actions.map(a=>({op:a.op,...(['save','load','delete','exists'].includes(a.op)?{key:a.key}:{}),...(a.op!=='delete'?{target:a.target}:{}),...(a.op==='load'?{fallback:JSON.parse(a.fallbackText??'null')}:{})}))}))};}
function readConfig(c){if(!c||!Array.isArray(c.rules)||c.rules.length>12)throw Error('잘못된 연동 설정');return c.rules.map(r=>{if(!events[r.event]||!Array.isArray(r.actions)||r.actions.length>8||r.actions.length<1)throw Error('잘못된 이벤트/동작');return {...rule(r.event),...r,actions:r.actions.map(a=>{if(!ops[a.op])throw Error('잘못된 동작');return {...action(a.op),...a,target:{...action(a.op).target,...(a.target||{})},...(a.op==='load'?{fallbackText:JSON.stringify(Object.hasOwn(a,'fallback')?a.fallback:null)}:{})};})};});}
async function save(){if(!meta||busy)return false;busy=true;$('save').disabled=true;try{const config=toConfig();const out=await post('blocks',{version,config});rules=readConfig(out.config);dirty=false;render();status('연동 규칙 저장 완료. 다음 실행부터 적용됩니다.');return true;}catch(e){status(friendly(e),true);return false;}finally{busy=false;$('save').disabled=false;}}
for(const event of Object.keys(events))$('palette').append(btn('+ '+events[event],()=>addRule(event),''));
$('save').onclick=save;
$('preview').onclick=async()=>{if(!meta)return;if(dirty&&!await save())return;location.href='creative-player.html?'+new URLSearchParams({id:meta.project,version});};
$('template-rpg').onclick=()=>{if(rules.length&&!confirm('현재 블록을 예제로 바꿀까요?'))return;change(()=>{rules=[rule('start'),rule('auto')];},true);};
$('template-buttons').onclick=()=>{if(rules.length&&!confirm('현재 블록을 예제로 바꿀까요?'))return;change(()=>{const save=rule('click'),load=rule('click');save.selector='#save';save.actions[0].target={kind:'dom',selector:'#value',prop:'value'};load.selector='#load';load.actions=[{...action('load'),target:{kind:'dom',selector:'#value',prop:'value'},fallbackText:'""'}];rules=[save,load];},true);};
$('export').onclick=()=>{try{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(toConfig(),null,2)],{type:'application/json'}));a.href=url;a.download='gemu-blocks.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){status('기본값 JSON을 확인해 주세요.',true);}};
$('import').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>40000)throw Error('파일 크기 제한');if(rules.length&&!confirm('현재 블록을 가져온 규칙으로 교체할까요?'))return;const r=readConfig(JSON.parse(await f.text()));change(()=>rules=r,true);}catch(e){status(friendly(e),true);}finally{e.target.value='';}};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
(async()=>{try{$('save').disabled=true;$('preview').disabled=true;meta=await studio('blocks?'+new URLSearchParams({version}));rules=readConfig(meta.config);$('subtitle').textContent=meta.title+' · v'+meta.version_no+(meta.published?' · 현재 공개 중':' · 비공개/이전 버전');render();$('save').disabled=false;$('preview').disabled=false;}catch(e){status(friendly(e),true);}})();

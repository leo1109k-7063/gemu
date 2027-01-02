import { NumberMerge, GardenSnake, CoastalRun, SURF_MODES } from './arcade-puzzle-engine.js?v=20270102surf3';
import { SurfStage, SURF_PRESETS, loadSurfPreset } from './surf-2p5d.js?v=20270102surf3';
const id=document.body.dataset.arcadeGame;
const $=id=>document.getElementById(id);
const stage=$('ap-stage'), canvas=$('arcade-canvas'), ctx=canvas?.getContext('2d');
const cover=$('start-cover'), coverBtn=$('cover-button');
const keyMap={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',s:'down',a:'left',d:'right'};
let game, roundId, finished=false, paused=false, last=0, accumulator=0, held=new Set(), swipe=null, pointer=null;
let best=0, storageKey='gemu-arcade-best-v1:'+id;
let surfMode='classic', surfRatio=1, previewT=0, frameLast=0, boostQueued=false, boostBtnCache='';
const newId=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(16).slice(2);
const isRealtime=id!=='2048';
const status=(s)=>{$('ap-status').textContent=s;};

// ── 코스탈 서핑 전용 상태 (2.5D 스테이지: surf-2p5d.js) ─────────────────────────
let surf=null, surfPreset=0, dragPointer=null, dragSteer=0, hitStop=0, soundOn=true, surfResizeObs=null, hudCache='';
const fx={parts:[],pops:[],shake:0,flash:0,lean:0,trail:0};
const SURF_LABEL={classic:['거리','체력','최고 거리'],endless:['거리','체력','최고 거리'],zigzag:['연속 게이트','체력','최고 연속']};
function surfBestKey(mode){return mode==='classic'?'gemu-arcade-best-v1:surf':'gemu-arcade-surf-best-v1:'+mode;}
function loadBest(){best=0;try{const n=Number(localStorage.getItem(id==='surf'?surfBestKey(surfMode):storageKey));if(Number.isFinite(n)&&n>=0)best=n;}catch{}}
function saveBest(){try{localStorage.setItem(id==='surf'?surfBestKey(surfMode):storageKey,String(best));}catch{}}
function initSurf(){
 if(id!=='surf'||!canvas||surf)return;
 surfPreset=loadSurfPreset();
 surf=new SurfStage(canvas,{preset:surfPreset});
 soundOn=surf.audio.enabled;
 if(typeof ResizeObserver!=='undefined'){surfResizeObs=new ResizeObserver(()=>{if(surf){surf.resize();if(id==='surf'&&!finished&&(game.state!=='playing'||paused))draw();}});surfResizeObs.observe(canvas);}
 buildPresetChips();
 applyPreset(surfPreset,false);
 syncMuteButton();
}
function sizeSurfCanvas(){if(surf)surf.resize();}
function resetSurfFx(){if(surf)surf.resetFx();fx.lean=0;boostQueued=false;dragSteer=0;hitStop=0;}
function buildPresetChips(){
 const wrap=$('surf-chips');if(!wrap||wrap.children.length===SURF_PRESETS.length)return;
 wrap.replaceChildren(...SURF_PRESETS.map((p,i)=>{
  const b=document.createElement('button');b.type='button';b.className='surf-chip';b.dataset.preset=String(i);b.setAttribute('role','radio');b.setAttribute('aria-label',p.name);
  b.style.background=`linear-gradient(160deg,${p.board[0]},${p.board[1]})`;b.textContent='🏄';
  b.addEventListener('click',()=>applyPreset(i,true));return b;
 }));
}
function applyPreset(i,save=true){
 surfPreset=((i%SURF_PRESETS.length)+SURF_PRESETS.length)%SURF_PRESETS.length;
 if(surf){if(save)surf.setPreset(surfPreset);else surf.preset=surfPreset;}
 const p=SURF_PRESETS[surfPreset];
 if($('surf-surfer-name'))$('surf-surfer-name').textContent=p.name;
 const av=$('surf-avatar');if(av&&surf)surf.drawPresetIcon(av,surfPreset);
 document.querySelectorAll('.surf-chip').forEach(c=>{const on=Number(c.dataset.preset)===surfPreset;c.classList.toggle('is-active',on);c.setAttribute('aria-checked',on?'true':'false');});
 if(save&&surf)surf.audio.play('boostpick');
}
function syncMuteButton(){
 const b=$('surf-mute');if(!b||!surf)return;
 b.textContent=soundOn?'🔊':'🔇';b.setAttribute('aria-pressed',soundOn?'true':'false');b.setAttribute('aria-label',soundOn?'사운드 끄기':'사운드 켜기');
}
function toggleSound(){
 if(!surf)return;soundOn=!soundOn;surf.audio.setOn(soundOn);syncMuteButton();if(soundOn)surf.audio.play('shell');
}
function pauseLabel(txt){
 const p=$('pause');if(!p)return;
 if(id==='surf'){p.textContent=txt==='계속하기'?'▶':'⏸';p.setAttribute('aria-label',txt);p.title=txt;p.classList.toggle('is-resume',txt==='계속하기');}
 else p.textContent=txt;
}
function updateSurfModeUi(){
 if(id!=='surf')return;
 document.querySelectorAll('[data-surf-mode]').forEach(b=>{const on=b.dataset.surfMode===surfMode;b.classList.toggle('is-active',on);b.setAttribute('aria-selected',on?'true':'false');});
 const lab=SURF_LABEL[surfMode]||SURF_LABEL.classic;
 if($('stat-label-primary'))$('stat-label-primary').textContent=lab[0];
 if($('stat-label-secondary'))$('stat-label-secondary').textContent=lab[1];
 if($('stat-label-best'))$('stat-label-best').textContent=lab[2];
 const pw=$('surf-progress-wrap');if(pw)pw.classList.toggle('is-hidden',surfMode!=='classic');
 hudCache='';
}
function syncSurfHud(){
 if(id!=='surf'||!game)return;
 const m=game.mode,dist=Math.floor(game.distance);
 const rec=m==='zigzag'?game.bestStreak:dist;
 if(rec>best){best=rec;saveBest();}
 const primary=m==='zigzag'?game.streak+' 연속':dist.toLocaleString()+'m';
 const bestTxt=m==='zigzag'?best+' 연속':best.toLocaleString()+'m';
 const hearts=Math.max(0,game.lives),hStr='♥'.repeat(hearts)+'♡'.repeat(Math.max(0,3-hearts));
 const alertOn=game.state==='playing'&&game.krakenGap<25;
 const pct=m==='classic'?Math.round(Math.max(0,Math.min(1,game.distance/game.goal))*100):0;
 const key=m+'|'+primary+'|'+bestTxt+'|'+hStr+'|'+game.boosts+'|'+(game.boostTime>0?1:0)+'|'+pct+'|'+(alertOn?1:0);
 if(key!==hudCache){
  hudCache=key;
  if($('stat-primary'))$('stat-primary').textContent=primary;
  if($('stat-best'))$('stat-best').textContent=bestTxt;
  if($('stat-secondary'))$('stat-secondary').textContent=hStr;
  if($('surf-progress'))$('surf-progress').style.width=pct.toFixed(1)+'%';
  const ch=$('surf-charges');
  if(ch&&ch.children.length!==game.maxBoosts){ch.replaceChildren(...Array.from({length:game.maxBoosts},()=>{const sp=document.createElement('span');sp.className='sh-ch';sp.textContent='⚡';return sp;}));}
  if(ch)[...ch.children].forEach((c,i)=>{c.classList.toggle('on',i<game.boosts);c.classList.toggle('is-burning',game.boostTime>0&&i===game.boosts-1);});
  const al=$('surf-alert');if(al)al.hidden=!alertOn;
 }
}
function syncBoostButton(){
 const b=$('surf-boost');if(!b||!game)return;
 const key=game.boosts+'|'+(game.boostTime>0?1:0);
 if(key===boostBtnCache)return;boostBtnCache=key;
 b.dataset.charges=String(game.boosts);
 const cnt=b.querySelector('.surf-boost-count');if(cnt)cnt.textContent='×'+game.boosts;
 b.classList.toggle('is-active',game.boostTime>0);
}
function surfCoverDetail(){
 return surfMode==='zigzag'?'좌우로 번갈아 서는 깃발 게이트를 연속으로 통과하세요!':surfMode==='classic'?'조개를 모으고 암초·부표를 피해 1,500m를 완주하세요!':'끝없이 이어지는 바다에서 최고 거리에 도전하세요!';
}
function surfStartStatus(){
 return surfMode==='classic'?'조개를 모으고 암초·부표를 피해 1,500m를 완주하세요.':surfMode==='zigzag'?'깃발 게이트 사이를 통과하세요! ⚡ 부스트로 크라켄을 따돌리세요.':'⚡ 부스트로 크라켄을 따돌리며 어디까지 갈 수 있을까요?';
}
function updateDragSteer(e){
 if(id!=='surf'||!stage)return;
 const rect=stage.getBoundingClientRect();
 // 손가락 위치를 화면 중앙 기준 좌우 각도(-1..1)로: 가장자리 쪽이면 급회전(±62°), 중앙 부근은 부드러운 카빙
 const rel=(e.clientX-rect.left-rect.width/2)/(rect.width*.34);
 const v=Math.max(-1,Math.min(1,rel));
 dragSteer=Math.abs(v)<.08?0:v;
}
function updateStats(){
 if(id==='surf'){syncSurfHud();syncBoostButton();return;}
 const value=game.score;
 if(value>best){best=value;saveBest();}
 $('stat-primary').textContent=id==='snake'?value+'/'+game.goal:value;
 $('stat-secondary').textContent=id==='snake'?game.body.length:Math.max(...game.cells);
 $('stat-best').textContent=best;
}
function overlay(title,detail,label,kind){
 $('cover-title').textContent=title;$('cover-detail').textContent=detail;coverBtn.textContent=label;if(kind)cover.dataset.kind=kind;cover.hidden=false;
}
function reset(force=false){
 if(!force&&game&&!finished&&((id==='2048'&&game.score>0)||(isRealtime&&game.state==='playing'))&&!window.confirm('진행 중인 게임을 포기할까요?'))return false;
 game=id==='2048'?new NumberMerge():id==='snake'?new GardenSnake():new CoastalRun(Math.random,{mode:surfMode});
 roundId=newId();finished=false;paused=false;held.clear();accumulator=0;last=0;pointer=null;swipe=null;dragSteer=0;$('ap-reward').textContent='';
 pauseLabel('일시정지');$('pause').disabled=isRealtime;
 loadBest();
 if(id==='surf'){initSurf();sizeSurfCanvas();resetSurfFx();updateSurfModeUi();boostBtnCache='';applyPreset(surfPreset,false);}
 if(id==='2048'){cover.hidden=true;status('방향키 또는 스와이프로 타일을 합치세요.');}
 else if(id==='surf'){overlay('서핑 준비',surfCoverDetail(),'서핑 시작','ready');status('서핑 시작 버튼 또는 방향키로 출발하세요.');}
 else{overlay('준비 완료','과일 25개를 모아 보세요.','시작');status('시작 버튼으로 게임을 시작하세요.');}
 draw();updateStats();return true;
}
function start(){
 if(finished){reset(true);if(!isRealtime)return;}
 if(game.state==='ready')game.state='playing';
 paused=false;held.clear();cover.hidden=true;last=0;accumulator=0;pauseLabel('일시정지');$('pause').disabled=false;
 status(id==='snake'?'벽과 자신의 몸을 피하세요.':id==='surf'?surfStartStatus():'타일을 합쳐 보세요.');
 if(id==='surf'){resetSurfFx();previewT=0;hudCache='';if(surf)surf.audio.unlock();}
}
function pause(){
 if(!isRealtime||game.state!=='playing'||finished)return;
 if(paused){start();return;}
 paused=true;held.clear();pointer=null;last=0;pauseLabel('계속하기');overlay('일시정지','준비되면 계속하세요.','계속하기','pause');status('일시정지');
}
function checkEnd(){
 if(finished||!['won','lost'].includes(game.state))return;
 finished=true;paused=false;held.clear();$('pause').disabled=true;
 const won=game.state==='won', match=roundId;
 let detail,title,st;
 if(id==='2048'){detail='점수 '+game.score;title=won?'🎉 목표 달성!':'게임 종료';st=won?'승리했습니다!':'다시 도전해 보세요.';}
 else if(id==='snake'){detail='과일 '+game.score+'개';title=won?'🎉 목표 달성!':'게임 종료';st=won?'승리했습니다!':'다시 도전해 보세요.';}
 else{
  const d=Math.floor(game.distance), byKraken=game.lostReason==='kraken';
  if(game.mode==='zigzag')detail='최고 연속 '+game.bestStreak+'회 · 점수 '+game.score+'점 · 거리 '+d.toLocaleString()+'m';
  else if(game.mode==='endless')detail='거리 '+d.toLocaleString()+'m · 최고 기록 '+Math.max(best,d).toLocaleString()+'m · 조개 '+game.score+'개';
  else detail='거리 '+d.toLocaleString()+'m · 조개 '+game.score+'개';
  title=won?'🎉 1,500m 완주!':byKraken?'🦑 크라켄에게 잡혔다!':'게임 종료';
  st=won?'승리했습니다!':byKraken?'크라켄이 따라잡았습니다. 가속(↑)·부스트(⚡)로 거리를 벌리세요!':'다시 도전해 보세요.';
 }
 overlay(title,detail,'다시 하기','end');status(st);$('ap-reward').textContent='보상 확인 중…';
 if(id==='surf'&&surf)surf.audio.play(won?'win':'lose');
 (async()=>{
  try{
   const {claimClassicReward}=await import('../classic-rewards.js?v=20261231c4');
   const r=await claimClassicReward({game:id,mode:'solo',outcome:won?'win':'lose',matchId:match});
   if(roundId!==match)return;
   $('ap-reward').textContent=!r.loggedIn?'로그인하면 보상을 받을 수 있어요.':r.ok?(r.duplicate?'이미 보상을 받은 판입니다.':`🪙 +${r.granted_coins||0} 코인 · ⭐ +${r.granted_xp||0} XP 지급!`):'보상 지급 실패: '+(r.message||'SQL 적용 여부를 확인하세요.');
  }catch{if(roundId===match)$('ap-reward').textContent='보상 서버 연결 실패. 개인 기록은 유지됩니다.';}
 })();
}
function command(dir,repeat=false){
 if(finished||paused||game.state==='ready')return;
 if(id==='2048'){game.move(dir);draw();updateStats();checkEnd();}
 else if(id==='snake'&&!repeat)game.steer(dir);
}
function roundRect(x,y,w,h,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
function circle(x,y,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
function drawSnake(){
 const W=canvas.width,N=game.size,S=W/N;
 ctx.fillStyle='#eaf5e7';ctx.fillRect(0,0,W,W);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  if((x+y)%2===0){ctx.fillStyle='#dfefdf';ctx.fillRect(x*S,y*S,S,S);}
  // small dot suggests a garden plot without copying a branded snake field
  if((x*3+y*7)%11===0){circle(x*S+S*.24,y*S+S*.78,1.7,'#c4e0ce');}
 }
 if(game.fruit){const x=(game.fruit.x+.5)*S,y=(game.fruit.y+.5)*S;circle(x,y+1,S*.31,'#e9664c');circle(x-3,y-2,S*.11,'#ffac84');ctx.strokeStyle='#416b47';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,y-S*.24);ctx.lineTo(x+6,y-S*.43);ctx.stroke();ctx.fillStyle='#489b63';ctx.beginPath();ctx.ellipse(x+7,y-S*.36,5,3,-.5,0,Math.PI*2);ctx.fill();}
 // Connected rounded segments, a pale underside and dark indigo head.
 for(let i=game.body.length-1;i>=0;i--){
  const p=game.body[i],x=p.x*S,y=p.y*S;
  const color=i===0?'#285470':i%2?'#429f91':'#3a8c87';
  if(i>0){const q=game.body[i-1];ctx.strokeStyle=color;ctx.lineWidth=S*.65;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x+S/2,y+S/2);ctx.lineTo((q.x+.5)*S,(q.y+.5)*S);ctx.stroke();}
  roundRect(x+S*.08,y+S*.08,S*.84,S*.84,S*.33,color);
  if(i>0)roundRect(x+S*.26,y+S*.29,S*.48,S*.17,4,'#8bd6be');
 }
 const h=game.body[0],x=(h.x+.5)*S,y=(h.y+.5)*S;
 const [dx,dy]=({up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]})[game.dir];
 for(const side of [-1,1]){const ex=x+dx*S*.15-dy*side*S*.17,ey=y+dy*S*.15+dx*side*S*.17;circle(ex,ey,4.3,'#f0fbff');circle(ex+dx*1.8,ey+dy*1.8,2.3,'#142d3e');}
}

// ══════════════════════════════════════════════════════════════════════════
// 코스탈 서핑 2.5D — 렌더링·이펙트·사운드는 SurfStage(surf-2p5d.js)가 담당.
// 여기서는 엔진 이벤트를 스테이지로 넘기고 프레임을 그리기만 한다.
// ══════════════════════════════════════════════════════════════════════════
function drainSurfEvents(){
 if(!game.events||!game.events.length)return;
 if(surf){for(const ev of game.events)surf.onEvent(ev,game);}
 game.events.length=0;
}
function drawSurf(){
 if(!surf||!game)return;
 const t=(game.state==='playing'&&!paused)?game.t:previewT;
 surf.draw(game,{t,preset:surfPreset});
}
function draw(){
 if(id==='2048'){
  const board=$('number-board');
  if(board.children.length!==16){board.replaceChildren(...Array.from({length:16},()=>{const t=document.createElement('div');t.className='ap-tile';return t;}));}
  game.cells.forEach((n,i)=>{const t=board.children[i];t.dataset.value=n;t.textContent=n||'';t.setAttribute('aria-label',`${Math.floor(i/4)+1}행 ${i%4+1}열: ${n||'빈칸'}`);});
 }else if(id==='snake')drawSnake();else drawSurf();
}
function loop(ts){
 const frameDt=frameLast?Math.min(.08,(ts-frameLast)/1000):0;frameLast=ts;
 if(isRealtime&&game&&surf)surf.updateFx(frameDt);
 if(id==='surf')previewT+=frameDt;
 if(isRealtime&&game.state==='playing'&&!paused&&!finished){
  const dt=last?Math.min(.08,(ts-last)/1000):0;
  if(id==='snake'){
   accumulator+=dt*1000;
   while(accumulator>=game.interval&&game.state==='playing'){accumulator-=game.interval;game.tick();draw();updateStats();checkEnd();}
   last=ts;
  }else if(id==='surf'){
   const input=Object.fromEntries([...held].map(k=>[k,true]));
   if(boostQueued){input.boost=true;boostQueued=false;}
   if(dragSteer!==0){input.steer=dragSteer;input.left=false;input.right=false;}
   if(hitStop>0){
    hitStop=Math.max(0,hitStop-dt);
    draw();updateStats();last=ts;
   }else{
    const beforeJump=game.jumpTime;
    game.step(dt,input);
    if(surf){
     surf.frame(dt,game);
     if(beforeJump>0&&game.jumpTime<=0)surf.landing(surf.sx(game.x,game),surf.PY+6*surf.ui);
     if(surf.fx.hitStop>0){hitStop=surf.fx.hitStop;surf.fx.hitStop=0;}
    }
    drainSurfEvents();
    draw();updateStats();checkEnd();
    last=ts;
   }
  }else{
   game.step(dt,Object.fromEntries([...held].map(k=>[k,true])));draw();updateStats();checkEnd();
   last=ts;
  }
 }else{
  last=0;
  if(id==='surf'&&!finished)draw();
 }
 if(isRealtime)requestAnimationFrame(loop);
}
const isBoostKey=e=>e.key===' '||e.key==='Spacebar'||e.key==='Shift';
document.addEventListener('keydown',e=>{
 if(id==='surf'&&surf)surf.audio.unlock();
 if(id==='surf'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)){
  const lk=e.key.toLowerCase();
  if(lk==='p'){e.preventDefault();if(game.state==='playing'&&!finished){if(paused)start();else pause();}else if(finished){reset(true);}return;}
  if(lk==='m'){e.preventDefault();toggleSound();return;}
 }
 if(id==='surf'&&isBoostKey(e)){
  if(e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
  e.preventDefault();if(game.state==='ready'&&!finished)start();if(!paused&&!finished){held.add('boost');boostQueued=true;}return;
 }
 const dir=keyMap[e.key]||keyMap[e.key.toLowerCase()];if(!dir)return;
 if(e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
 e.preventDefault();if(game.state==='ready'&&!finished)start();if(id==='surf'){if(!paused&&!finished)held.add(dir);}else command(dir,e.repeat);
});
document.addEventListener('keyup',e=>{
 if(id==='surf'&&isBoostKey(e)){held.delete('boost');return;}
 const dir=keyMap[e.key]||keyMap[e.key.toLowerCase()];if(dir)held.delete(dir);
});
document.querySelectorAll('[data-dir]').forEach(btn=>{
 const dir=btn.dataset.dir;
 btn.addEventListener('pointerdown',e=>{e.preventDefault();try{btn.setPointerCapture?.(e.pointerId);}catch{}if(game.state==='ready')start();if(id==='surf'){if(!paused&&!finished)held.add(dir);}else command(dir);});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(ev,()=>held.delete(dir));
 btn.addEventListener('click',e=>{if(e.detail===0&&id!=='surf'){if(game.state==='ready')start();command(dir);}});
});
// 코스탈 서핑: ⚡ 부스트 버튼 · 모드 탭
const boostBtn=$('surf-boost');
if(boostBtn){
 boostBtn.addEventListener('pointerdown',e=>{e.preventDefault();if(surf)surf.audio.unlock();try{boostBtn.setPointerCapture?.(e.pointerId);}catch{}if(game.state==='ready'&&!finished)start();if(!paused&&!finished){held.add('boost');boostQueued=true;} });
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])boostBtn.addEventListener(ev,()=>held.delete('boost'));
 boostBtn.addEventListener('click',e=>{if(e.detail===0){if(game.state==='ready'&&!finished)start();if(!paused&&!finished)boostQueued=true;}});
}
document.querySelectorAll('[data-surf-mode]').forEach(btn=>{
 btn.addEventListener('click',()=>{
  const m=btn.dataset.surfMode;if(!SURF_MODES.includes(m)||m===surfMode)return;
  if(game&&!finished&&game.state==='playing'&&!window.confirm('진행 중인 게임을 포기하고 모드를 바꿀까요?'))return;
  if(surf)surf.audio.unlock();surfMode=m;reset(true);
 });
});
stage.addEventListener('pointerdown',e=>{
 if(e.target.closest('button')||!cover.hidden||finished||paused)return;
 if(pointer!==null)return;pointer=e.pointerId;try{stage.setPointerCapture?.(pointer);}catch{}swipe={x:e.clientX,y:e.clientY};
 if(id==='surf'){if(surf)surf.audio.unlock();dragPointer=pointer;updateDragSteer(e);}
});
stage.addEventListener('pointermove',e=>{
 if(pointer!==e.pointerId||!swipe)return;
 if(id==='surf')updateDragSteer(e);
});
stage.addEventListener('pointerup',e=>{
 if(pointer!==e.pointerId||!swipe)return;
 const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
 if(id!=='surf'&&Math.max(Math.abs(dx),Math.abs(dy))>=15)command(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up');
 held.clear();pointer=null;swipe=null;dragSteer=0;dragPointer=null;
});
for(const ev of ['pointercancel','lostpointercapture'])stage.addEventListener(ev,()=>{held.clear();pointer=null;swipe=null;dragSteer=0;dragPointer=null;});
// 코스탈 서핑: 서퍼 프리셋 화살표 · 사운드 토글
if(id==='surf'){
 const prevBtn=$('surf-prev'),nextBtn=$('surf-next'),muteBtn=$('surf-mute');
 if(prevBtn)prevBtn.addEventListener('click',()=>applyPreset(surfPreset-1,true));
 if(nextBtn)nextBtn.addEventListener('click',()=>applyPreset(surfPreset+1,true));
 if(muteBtn)muteBtn.addEventListener('click',toggleSound);
}
$('restart').addEventListener('click',()=>reset());
$('pause').addEventListener('click',pause);
coverBtn.addEventListener('click',()=>{if(id==='surf'&&surf)surf.audio.unlock();start();});
window.addEventListener('blur',()=>{held.clear();if(isRealtime&&game.state==='playing'&&!paused)pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){held.clear();if(isRealtime&&game.state==='playing'&&!paused)pause();}});
window.addEventListener('resize',()=>{if(id==='surf'){sizeSurfCanvas();draw();}});
reset(true);if(isRealtime)requestAnimationFrame(loop);

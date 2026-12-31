import { NumberMerge, GardenSnake, CoastalRun } from './arcade-puzzle-engine.js?v=20261231c4';
const id=document.body.dataset.arcadeGame;
const $=id=>document.getElementById(id);
const stage=$('ap-stage'), canvas=$('arcade-canvas'), ctx=canvas?.getContext('2d');
const cover=$('start-cover'), coverBtn=$('cover-button');
const keyMap={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',s:'down',a:'left',d:'right'};
let game, roundId, finished=false, paused=false, last=0, accumulator=0, held=new Set(), swipe=null, pointer=null;
let best=0, storageKey='gemu-arcade-best-v1:'+id;
try{const n=Number(localStorage.getItem(storageKey));if(Number.isFinite(n)&&n>=0)best=n;}catch{}
const newId=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(16).slice(2);
const isRealtime=id!=='2048';
const status=(s)=>{$('ap-status').textContent=s;};
const recordValue=()=>id==='surf'?Math.floor(game.distance):game.score;
function updateStats(){
 const value=recordValue();
 if(value>best){best=value;try{localStorage.setItem(storageKey,String(best));}catch{}}
 $('stat-primary').textContent=id==='surf'?value+'m':id==='snake'?value+'/'+game.goal:value;
 $('stat-secondary').textContent=id==='surf'?'♥'.repeat(Math.max(0,game.lives))+'♡'.repeat(Math.max(0,3-game.lives)):id==='snake'?game.body.length:Math.max(...game.cells);
 $('stat-best').textContent=best+(id==='surf'?'m':'');
}
function overlay(title,detail,label){
 $('cover-title').textContent=title;$('cover-detail').textContent=detail;coverBtn.textContent=label;cover.hidden=false;
}
function reset(force=false){
 if(!force&&game&&!finished&&((id==='2048'&&game.score>0)||(isRealtime&&game.state==='playing'))&&!window.confirm('진행 중인 게임을 포기할까요?'))return false;
 game=id==='2048'?new NumberMerge():id==='snake'?new GardenSnake():new CoastalRun();
 roundId=newId();finished=false;paused=false;held.clear();accumulator=0;last=0;pointer=null;swipe=null;$('ap-reward').textContent='';
 $('pause').textContent='일시정지';$('pause').disabled=isRealtime;
 if(id==='2048'){cover.hidden=true;status('방향키 또는 스와이프로 타일을 합치세요.');}
 else{overlay('준비 완료',id==='snake'?'과일 25개를 모아 보세요.':'암초와 부표를 피해 1,500m 완주에 도전하세요.','시작');status('시작 버튼으로 게임을 시작하세요.');}
 draw();updateStats();return true;
}
function start(){
 if(finished){reset(true);if(!isRealtime)return;}
 if(game.state==='ready')game.state='playing';
 paused=false;held.clear();cover.hidden=true;last=0;accumulator=0;$('pause').textContent='일시정지';$('pause').disabled=false;status(id==='snake'?'벽과 자신의 몸을 피하세요.':id==='surf'?'조개 0개 · 암초와 부표를 피하세요.':'타일을 합쳐 보세요.');
}
function pause(){
 if(!isRealtime||game.state!=='playing'||finished)return;
 if(paused){start();return;}
 paused=true;held.clear();pointer=null;last=0;$('pause').textContent='계속하기';overlay('일시정지','준비되면 계속하세요.','계속하기');status('일시정지');
}
function checkEnd(){
 if(finished||!['won','lost'].includes(game.state))return;
 finished=true;paused=false;held.clear();$('pause').disabled=true;
 const won=game.state==='won', match=roundId;
 const detail=id==='2048'?'점수 '+game.score:id==='snake'?'과일 '+game.score+'개':'거리 '+Math.floor(game.distance)+'m · 조개 '+game.score+'개';
 overlay(won?'🎉 목표 달성!':'게임 종료',detail,'다시 하기');status(won?'승리했습니다!':'다시 도전해 보세요.');$('ap-reward').textContent='보상 확인 중…';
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
function drawSurf(){
 const W=canvas.width,H=canvas.height,playerY=112,scaleX=W/100,scaleZ=3.65;
 const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#357e9e');bg.addColorStop(.48,'#53bdc3');bg.addColorStop(1,'#176a96');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 // Distinct wave bands travel past the surfer; procedural rather than borrowed assets.
 ctx.lineWidth=2;
 for(let i=0;i<19;i++){const y=((i*37-game.distance*scaleZ*.72)%H+H)%H;ctx.strokeStyle=i%3===0?'#ffffff55':'#d2faff31';ctx.beginPath();for(let x=0;x<=W;x+=8){const py=y+Math.sin(x*.034+i*.9+game.t*.8)*6;if(x===0)ctx.moveTo(x,py);else ctx.lineTo(x,py);}ctx.stroke();}
 // Far edge sand streaks, decorative, not collidable.
 for(const x of [0,W]){ctx.fillStyle='#e0eac729';ctx.fillRect(x===0?0:x-11,0,11,H);}
 for(const o of game.objects){const x=o.x*scaleX,y=playerY+(o.z-game.distance)*scaleZ,r=o.r*scaleX;if(y<-40||y>H+40)continue;
  if(o.type==='reef'){
   ctx.fillStyle='#11485b38';ctx.beginPath();ctx.ellipse(x+3,y+7,r+5,r*.65+6,0,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='#536f76';ctx.beginPath();ctx.moveTo(x-r,y+r*.25);ctx.lineTo(x-r*.57,y-r*.7);ctx.lineTo(x+r*.2,y-r*.92);ctx.lineTo(x+r,y-r*.1);ctx.lineTo(x+r*.62,y+r*.55);ctx.closePath();ctx.fill();
   ctx.fillStyle='#9eb0a5';ctx.beginPath();ctx.moveTo(x-r*.57,y-r*.7);ctx.lineTo(x+r*.2,y-r*.92);ctx.lineTo(x+r*.4,y-r*.35);ctx.lineTo(x-r*.3,y-r*.05);ctx.closePath();ctx.fill();
  }else if(o.type==='buoy'){
   ctx.strokeStyle='#dcfcfc99';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(x,y,r+3,r*.66+3,0,0,Math.PI*2);ctx.stroke();
   circle(x,y,r*.84,'#e89440');roundRect(x-r*.2,y-r*1.18,r*.4,r*.8,2,'#ffe9b7');circle(x,y,r*.34,'#ffdc8b');
  }else{circle(x,y,r*.65,'#fff4c6');ctx.strokeStyle='#c9886c';ctx.lineWidth=1.8;for(let j=-2;j<=2;j++){ctx.beginPath();ctx.moveTo(x,y+r*.4);ctx.lineTo(x+j*r*.23,y-r*.45);ctx.stroke();}}
 }
 const px=game.x*scaleX;
 // Foam wake and board with person seen from above.
 for(let i=0;i<9;i++){const y=playerY-19-i*7,spread=5+i*1.7;circle(px-spread+Math.sin(i+game.t*8)*2,y,2.8-i*.13,'#e4ffff99');circle(px+spread,y-2,2.8-i*.13,'#e4ffff99');}
 if(game.invincible>0&&Math.floor(game.invincible*9)%2===0)ctx.globalAlpha=.4;
 ctx.save();ctx.translate(px,playerY);ctx.rotate((held.has('left')?-.17:held.has('right')?.17:0));
 ctx.fillStyle='#15496355';ctx.beginPath();ctx.ellipse(3,5,13,24,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#f4c557';ctx.beginPath();ctx.ellipse(0,0,9,25,0,0,Math.PI*2);ctx.fill();
 roundRect(-2,-21,4,42,2,'#fcf4ce');roundRect(-8,-8,16,17,5,'#235368');
 roundRect(-15,-6,8,4,2,'#f1b48d');roundRect(7,-6,8,4,2,'#f1b48d');circle(0,9,6,'#f1b48d');circle(0,11,4.7,'#263942');
 ctx.restore();ctx.globalAlpha=1;
 // Progress strip anchored to the top of the stage.
 roundRect(14,14,W-28,6,3,'#12354a70');roundRect(14,14,Math.max(1,(W-28)*game.distance/game.goal),6,3,'#ffe6a0');
 ctx.fillStyle='#fff';ctx.font='700 13px system-ui';ctx.fillText('조개 '+game.score+'  ·  '+Math.round(game.speed)+' m/s',15,39);
}
function draw(){
 if(id==='2048'){
  const board=$('number-board');
  if(board.children.length!==16){board.replaceChildren(...Array.from({length:16},()=>{const t=document.createElement('div');t.className='ap-tile';return t;}));}
  game.cells.forEach((n,i)=>{const t=board.children[i];t.dataset.value=n;t.textContent=n||'';t.setAttribute('aria-label',`${Math.floor(i/4)+1}행 ${i%4+1}열: ${n||'빈칸'}`);});
 }else if(id==='snake')drawSnake();else drawSurf();
}
function loop(ts){
 if(isRealtime&&game.state==='playing'&&!paused&&!finished){
  const dt=last?Math.min(.08,(ts-last)/1000):0;
  if(id==='snake'){
   accumulator+=dt*1000;
   while(accumulator>=game.interval&&game.state==='playing'){accumulator-=game.interval;game.tick();draw();updateStats();checkEnd();}
  }else{
   game.step(dt,Object.fromEntries([...held].map(k=>[k,true])));draw();updateStats();checkEnd();
  }
  last=ts;
 }else last=0;
 requestAnimationFrame(loop);
}
document.addEventListener('keydown',e=>{
 const dir=keyMap[e.key]||keyMap[e.key.toLowerCase()];if(!dir)return;
 if(e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
 e.preventDefault();if(game.state==='ready'&&!finished)start();if(id==='surf'){if(!paused&&!finished)held.add(dir);}else command(dir,e.repeat);
});
document.addEventListener('keyup',e=>{const dir=keyMap[e.key]||keyMap[e.key.toLowerCase()];if(dir)held.delete(dir);});
document.querySelectorAll('[data-dir]').forEach(btn=>{
 const dir=btn.dataset.dir;
 btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture?.(e.pointerId);if(game.state==='ready')start();if(id==='surf'){if(!paused&&!finished)held.add(dir);}else command(dir);});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(ev,()=>held.delete(dir));
 btn.addEventListener('click',e=>{if(e.detail===0&&id!=='surf'){if(game.state==='ready')start();command(dir);}});
});
stage.addEventListener('pointerdown',e=>{
 if(e.target.closest('button')||!cover.hidden||finished||paused)return;
 if(pointer!==null)return;pointer=e.pointerId;stage.setPointerCapture?.(pointer);swipe={x:e.clientX,y:e.clientY};
});
stage.addEventListener('pointermove',e=>{
 if(pointer!==e.pointerId||!swipe)return;
 if(id==='surf'){const dx=e.clientX-swipe.x;held.delete('left');held.delete('right');if(Math.abs(dx)>8)held.add(dx<0?'left':'right');}
});
stage.addEventListener('pointerup',e=>{
 if(pointer!==e.pointerId||!swipe)return;
 const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
 if(id!=='surf'&&Math.max(Math.abs(dx),Math.abs(dy))>=15)command(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up');
 held.clear();pointer=null;swipe=null;
});
for(const ev of ['pointercancel','lostpointercapture'])stage.addEventListener(ev,()=>{held.clear();pointer=null;swipe=null;});
$('restart').addEventListener('click',()=>reset());
$('pause').addEventListener('click',pause);
coverBtn.addEventListener('click',start);
window.addEventListener('blur',()=>{held.clear();if(isRealtime&&game.state==='playing'&&!paused)pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){held.clear();if(isRealtime&&game.state==='playing'&&!paused)pause();}});
reset(true);if(isRealtime)requestAnimationFrame(loop);

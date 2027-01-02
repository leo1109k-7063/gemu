import { NumberMerge, GardenSnake, CoastalRun, SURF_MODES, SURF_WORLD_WIDTH, SURF_VIEW_SPAN, SURF_NPC_BOARDS, SURF_NPC_SUITS, SURF_NPC_HAIR, SURF_NPC_SKIN } from './arcade-puzzle-engine.js?v=20270102surf2';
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

// ── 코스탈 서핑 전용 상태 ──────────────────────────────────────────────
const SW=480, SH=560, PY=118, SX=SW/SURF_VIEW_SPAN, SZ=3.65, WORLD_W=SURF_WORLD_WIDTH;
const fx={parts:[],pops:[],shake:0,flash:0,flashColor:'#ff5c6c',lean:0,trail:0};
const SURF_LABEL={classic:['거리','체력','최고 거리'],endless:['거리','체력','최고 거리'],zigzag:['연속 게이트','체력','최고 연속']};
function surfBestKey(mode){return mode==='classic'?'gemu-arcade-best-v1:surf':'gemu-arcade-surf-best-v1:'+mode;}
function loadBest(){best=0;try{const n=Number(localStorage.getItem(id==='surf'?surfBestKey(surfMode):storageKey));if(Number.isFinite(n)&&n>=0)best=n;}catch{}}
function saveBest(){try{localStorage.setItem(id==='surf'?surfBestKey(surfMode):storageKey,String(best));}catch{}}
function sizeSurfCanvas(){
 if(id!=='surf'||!canvas)return;
 const dpr=Math.min(2,Math.max(1,window.devicePixelRatio||1));
 const w=Math.round(SW*dpr),h=Math.round(SH*dpr);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 surfRatio=dpr;
}
function resetSurfFx(){fx.parts.length=0;fx.pops.length=0;fx.shake=0;fx.flash=0;fx.lean=0;fx.trail=0;boostQueued=false;}
function updateSurfModeUi(){
 if(id!=='surf')return;
 document.querySelectorAll('[data-surf-mode]').forEach(b=>{const on=b.dataset.surfMode===surfMode;b.classList.toggle('is-active',on);b.setAttribute('aria-selected',on?'true':'false');});
 const lab=SURF_LABEL[surfMode]||SURF_LABEL.classic;
 if($('stat-label-primary'))$('stat-label-primary').textContent=lab[0];
 if($('stat-label-secondary'))$('stat-label-secondary').textContent=lab[1];
 if($('stat-label-best'))$('stat-label-best').textContent=lab[2];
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
 return surfMode==='zigzag'?'좌우로 번갈아 서는 깃발 게이트를 연속으로 통과하세요!':'끝없이 이어지는 바다에서 최고 거리에 도전하세요!';
}
function surfStartStatus(){
 return surfMode==='classic'?'조개를 모으고 암초·부표를 피해 1,500m를 완주하세요.':surfMode==='zigzag'?'깃발 게이트 사이를 통과하세요! ⚡ 부스트로 크라켄을 따돌리세요.':'⚡ 부스트로 크라켄을 따돌리며 어디까지 갈 수 있을까요?';
}

function updateStats(){
 if(id==='surf'){
  const m=game.mode;
  const rec=m==='zigzag'?game.bestStreak:Math.floor(game.distance);
  if(rec>best){best=rec;saveBest();}
  $('stat-primary').textContent=m==='zigzag'?game.streak+' 연속':rec.toLocaleString()+'m';
  $('stat-secondary').textContent='♥'.repeat(Math.max(0,game.lives))+'♡'.repeat(Math.max(0,3-game.lives));
  $('stat-best').textContent=m==='zigzag'?best+' 연속':best.toLocaleString()+'m';
  syncBoostButton();
  return;
 }
 const value=game.score;
 if(value>best){best=value;saveBest();}
 $('stat-primary').textContent=id==='snake'?value+'/'+game.goal:value;
 $('stat-secondary').textContent=id==='snake'?game.body.length:Math.max(...game.cells);
 $('stat-best').textContent=best;
}
function overlay(title,detail,label){
 $('cover-title').textContent=title;$('cover-detail').textContent=detail;coverBtn.textContent=label;cover.hidden=false;
}
function reset(force=false){
 if(!force&&game&&!finished&&((id==='2048'&&game.score>0)||(isRealtime&&game.state==='playing'))&&!window.confirm('진행 중인 게임을 포기할까요?'))return false;
 game=id==='2048'?new NumberMerge():id==='snake'?new GardenSnake():new CoastalRun(Math.random,{mode:surfMode});
 roundId=newId();finished=false;paused=false;held.clear();accumulator=0;last=0;pointer=null;swipe=null;$('ap-reward').textContent='';
 $('pause').textContent='일시정지';$('pause').disabled=isRealtime;
 loadBest();
 if(id==='surf'){sizeSurfCanvas();resetSurfFx();updateSurfModeUi();boostBtnCache='';}
 if(id==='2048'){cover.hidden=true;status('방향키 또는 스와이프로 타일을 합치세요.');}
 else if(id==='surf'){overlay('준비 완료',surfMode==='classic'?'암초와 부표를 피해 1,500m 완주에 도전하세요.':surfCoverDetail(),'시작');status('시작 버튼으로 게임을 시작하세요.');}
 else{overlay('준비 완료','과일 25개를 모아 보세요.','시작');status('시작 버튼으로 게임을 시작하세요.');}
 draw();updateStats();return true;
}
function start(){
 if(finished){reset(true);if(!isRealtime)return;}
 if(game.state==='ready')game.state='playing';
 paused=false;held.clear();cover.hidden=true;last=0;accumulator=0;$('pause').textContent='일시정지';$('pause').disabled=false;
 status(id==='snake'?'벽과 자신의 몸을 피하세요.':id==='surf'?surfStartStatus():'타일을 합쳐 보세요.');
 if(id==='surf'){resetSurfFx();previewT=0;}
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
 overlay(title,detail,'다시 하기');status(st);$('ap-reward').textContent='보상 확인 중…';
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
// 코스탈 서핑 — 100% 자체 Canvas 드로잉(오리지널). 외부 에셋/이미지 없음.
// ══════════════════════════════════════════════════════════════════════════
function addPart(x,y,vx,vy,life,size,color,alpha=1,grav=50,shape=0){if(fx.parts.length>240)return;fx.parts.push({x,y,vx,vy,life,max:life,size,color,alpha,grav,shape});}
function burst(x,y,n,colors,sMin,sMax,life,size,grav=40){
 for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,sp=sMin+Math.random()*(sMax-sMin);addPart(x,y,Math.cos(a)*sp,Math.sin(a)*sp,life*(.6+Math.random()*.6),size*(.55+Math.random()*.75),colors[(Math.random()*colors.length)|0],1,grav,Math.random()<.22?1:0);}
}
function popup(text,x,y,color,size=15){fx.pops.push({text,x,y,life:1.05,max:1.05,color,size});if(fx.pops.length>30)fx.pops.shift();}
function updateFx(dt){
 if(!dt)return;
 if(fx.shake>0)fx.shake=Math.max(0,fx.shake-dt*2.4);
 if(fx.flash>0)fx.flash=Math.max(0,fx.flash-dt*3.2);
 for(let i=fx.parts.length-1;i>=0;i--){const p=fx.parts[i];p.life-=dt;if(p.life<=0){fx.parts.splice(i,1);continue;}p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.grav*dt;p.vx*=(1-1.4*dt);}
 for(let i=fx.pops.length-1;i>=0;i--){const p=fx.pops[i];p.life-=dt;if(p.life<=0){fx.pops.splice(i,1);continue;}p.y-=34*dt;}
}
function screenX(wx){return (wx-game.camX)*SX;}
function surfEventFx(ev){
 const sx=screenX(ev.x!==undefined?ev.x:game.x);
 const sy=PY+(ev.z-game.distance)*SZ;
 switch(ev.type){
  case 'pickup':
   if(ev.kind==='shell'){
    burst(sx,sy,8,['#fff3c4','#ffe27a','#ffffff'],25,90,.45,3.2,30);
    popup(ev.combo>=2?`콤보 ×${ev.combo}  +${ev.gain}`:`+${ev.gain}`,sx,sy-10,ev.combo>=2?'#ffe27a':'#fff7d6',ev.combo>=2?16:14);
   }else if(ev.kind==='boost'){
    burst(sx,sy,10,['#ffe27a','#fff8d0','#ffb02e'],30,110,.5,3.4,10);
    popup('⚡ 부스트 충전',sx,sy-10,'#ffe27a',14);
   }else if(ev.kind==='boostmax'){popup('+'+ev.gain+' (부스트 가득)',sx,sy-10,'#ffe27a',13);}
   else if(ev.kind==='heart'){
    if(ev.heal){burst(sx,sy,10,['#ff8fb3','#ffd0de','#ffffff'],28,100,.55,3.4,-20);popup('♥ 체력 +1',sx,sy-10,'#ffb3c8',15);}
    else popup('+'+ev.gain,sx,sy-10,'#ffb3c8',14);
   }else if(ev.kind==='ramp')popup('+'+ev.gain,sx,sy-10,'#bff5ff',13);
   break;
  case 'jump':
   burst(sx,sy,14,['#ffffff','#bff5ff','#7fe6ff'],40,150,.55,3.6,50);
   popup('점프!',sx,sy-16,'#c9f8ff',17);
   fx.shake=Math.max(fx.shake,.16);
   break;
  case 'whirl':
   burst(sx,sy,18,['#cfe8ff','#8fd4ff','#ffffff'],40,160,.6,3.6,20);
   popup('소용돌이!',sx,sy-14,'#d6ecff',16);
   fx.shake=Math.max(fx.shake,.4);fx.flash=Math.max(fx.flash,.25);fx.flashColor='#3aa6ff';
   break;
  case 'hit':
   burst(sx,sy,20,['#ffffff','#ffd36a','#ff7a89'],50,190,.6,4.2,120);
   popup('-1 ♥',sx,sy-16,'#ff9aa5',17);
   fx.shake=Math.max(fx.shake,.55);fx.flash=Math.max(fx.flash,.5);fx.flashColor='#ff5c6c';
   break;
  case 'dodge':
   for(let i=0;i<4;i++)addPart(sx+(Math.random()-.5)*12,sy+(Math.random()-.5)*8,(Math.random()-.5)*40,-20-Math.random()*30,.4,2.6,'#ffffff',.8,60,0);
   break;
  case 'booststart':
   burst(sx,sy,16,['#ffe27a','#fff8d0','#ffd35c'],40,150,.55,3.6,10);
   popup('⚡ 부스트!',sx,PY-34,'#ffe27a',18);
   fx.shake=Math.max(fx.shake,.2);
   break;
  case 'gatepass':
   burst(sx,sy,16,['#fff3c4','#ffe27a','#9ff5c0','#ffffff'],30,150,.6,3.6,20);
   popup(ev.streak>1?`연속 ${ev.streak}!  +${ev.gain}`:`게이트 통과 +${ev.gain}`,sx,sy-14,'#fff3c4',ev.streak>=3?17:15);
   break;
  case 'gatemiss':
   popup('게이트 놓침',sx,sy-10,'#c6d4e0',14);
   fx.shake=Math.max(fx.shake,.12);
   break;
 }
}
function drainSurfEvents(){if(!game.events||!game.events.length)return;for(const ev of game.events)surfEventFx(ev);game.events.length=0;}
function landingSplash(){
 const px=screenX(game.x),py=PY+6;
 burst(px,py,16,['#ffffff','#d6f8ff','#9fe9ff'],40,150,.5,3.4,120);
 for(const s of [-1,1])addPart(px+s*11,py-4,s*70,-40,.5,3.2,'#ffffff',.9,150,1);
 fx.shake=Math.max(fx.shake,.2);
}
function boostTrail(){
 const px=screenX(game.x),py=PY+8;
 addPart(px+(Math.random()-.5)*18,py+Math.random()*8,(Math.random()-.5)*30,-70-Math.random()*40,.4,2.8,Math.random()<.5?'#ffe27a':'#fff8d0',.9,30,0);
}

function drawSea(W,H,t,d,camX){
 const bg=ctx.createLinearGradient(0,0,0,H);
 bg.addColorStop(0,'#0a4c6b');bg.addColorStop(.2,'#0e7f8e');bg.addColorStop(.5,'#16ada4');bg.addColorStop(.78,'#2bc9b6');bg.addColorStop(1,'#0f6f9a');
 ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 const camL=camX,camR=camX+SURF_VIEW_SPAN;
 // 햇빛 스파클(반짝임) — 월드 좌표 타일(100단위)에 고정되어 좌우 카메라 이동에 따라 함께 흐른다
 const t0=Math.floor(camL/SURF_VIEW_SPAN),t1=Math.floor(camR/SURF_VIEW_SPAN);
 for(let tile=t0;tile<=t1;tile++){
  for(let i=0;i<14;i++){
   const gid=tile*14+i,sd=gid*127.31;
   const wx=tile*SURF_VIEW_SPAN+(Math.sin(sd*1.7)*.5+.5)*SURF_VIEW_SPAN;
   if(wx<camL-4||wx>camR+4)continue;
   const sx=(wx-camX)*SX;
   const sp=.5+.35*(Math.sin(sd*2.1)*.5+.5);
   let fy=((Math.cos(sd*2.3)*.5+.5)*H-d*SZ*sp)%H;if(fy<0)fy+=H;
   const tw=Math.max(0,Math.sin(t*2.4+sx*.05+i*1.87));
   const a=tw*tw*.6*(.35+.65*(Math.sin(sd)*.5+.5));
   if(a<.04)continue;
   const len=4+5*(.5+.5*Math.sin(sd*3.1));
   ctx.strokeStyle=`rgba(255,255,228,${a.toFixed(3)})`;ctx.lineWidth=1.5;
   ctx.beginPath();ctx.moveTo(sx-len,fy);ctx.lineTo(sx+len,fy);ctx.moveTo(sx,fy-len*.42);ctx.lineTo(sx,fy+len*.42);ctx.stroke();
  }
 }
 // 흐르는 물결 곡선 + 포말 점선 — 월드 x에 고정된 위상이라 좌우로 함께 흐른다
 const worldOff=camX*SX;
 for(let i=0;i<17;i++){
  const off=(i*37-d*SZ*.72)%H,y=(off<0?off+H:off)-24;
  const amp=4.5+2.2*Math.sin(i*1.3);
  ctx.beginPath();
  for(let x=-8;x<=W+8;x+=12){const py=y+Math.sin((x+worldOff)*.03+i*.9+t*.8)*amp;if(x===-8)ctx.moveTo(x,py);else ctx.lineTo(x,py);}
  ctx.strokeStyle=i%3===0?'rgba(255,255,255,.13)':'rgba(210,250,255,.07)';ctx.lineWidth=i%3===0?2.2:1.4;ctx.setLineDash([]);ctx.stroke();
  if(i%3===0){
   ctx.setLineDash([10+(i%4)*5,26+(i%5)*9]);ctx.lineDashOffset=-(d*.55+i*13+t*14+worldOff);
   ctx.strokeStyle='rgba(255,255,255,.34)';ctx.lineWidth=2.4;ctx.stroke();ctx.setLineDash([]);
  }
 }
 // 월드에 떠 있는 포말 무리(작은 거품 점) — 좌우 카메라 이동이 눈에 보이게 넓은 바다에 흩어져 있다
 for(let i=0;i<72;i++){
  const wx=((i*0.6180339+0.137)%1)*WORLD_W;
  const sx=(wx-camX)*SX;
  if(sx<-16||sx>W+16)continue;
  let fy=((i*97.3-d*SZ*(.38+.22*((i*7)%5)/4))%(H+70));if(fy<0)fy+=H+70;fy-=30;
  const a=.10+.12*((i*13)%5)/4+.05*Math.sin(t*1.7+i);
  if(a<=.03)continue;
  ctx.fillStyle=`rgba(235,255,250,${Math.min(.32,a).toFixed(3)})`;
  ctx.beginPath();ctx.ellipse(sx,fy,4+(i%5)*1.4+.8*Math.sin(t*1.9+i),1.5,0,0,Math.PI*2);ctx.fill();
 }
}
function drawWorldEdges(W,H,t,camX){
 // 월드 양 끝의 얕은 모래 해안선 — 카메라가 월드 경계 가까이 갈 때만 월드 좌표로 흘러 들어온다
 const leftWater=(10-camX)*SX;
 if(leftWater>-4){
  const sandX=(4-camX)*SX;
  if(sandX>0){ctx.fillStyle='#f2dfae';ctx.fillRect(0,0,sandX,H);ctx.fillStyle='rgba(214,186,128,.55)';ctx.fillRect(Math.max(0,sandX-10),0,Math.min(10,sandX),H);}
  if(leftWater>0){
   const g=ctx.createLinearGradient(sandX,0,leftWater,0);
   g.addColorStop(0,'rgba(244,228,182,.9)');g.addColorStop(.3,'rgba(150,240,220,.75)');g.addColorStop(.7,'rgba(80,215,200,.32)');g.addColorStop(1,'rgba(80,215,200,0)');
   ctx.fillStyle=g;ctx.fillRect(Math.max(0,sandX),0,Math.max(0,Math.min(W,leftWater+24)-Math.max(0,sandX)),H);
   for(const [depth,width,alpha] of [[5,7,.4],[2,3.2,.85]]){
    ctx.beginPath();
    for(let y=-12;y<=H+12;y+=7){
     const dpt=depth+Math.sin(y*.043+t*1.5)*4.5+Math.sin(y*.11-t*2.2)*2.4;
     const x=(10-dpt-camX)*SX;
     if(y===-12)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=`rgba(255,255,255,${alpha})`;ctx.lineWidth=width;ctx.stroke();
   }
  }
 }
 const rightWater=(WORLD_W-10-camX)*SX;
 if(rightWater<W+4){
  const sandX=(WORLD_W-4-camX)*SX;
  if(sandX<W){ctx.fillStyle='#f2dfae';ctx.fillRect(Math.min(W,sandX),0,Math.max(0,W-sandX),H);}
  if(rightWater<W){
   const g=ctx.createLinearGradient(rightWater,0,sandX,0);
   g.addColorStop(0,'rgba(80,215,200,0)');g.addColorStop(.3,'rgba(80,215,200,.32)');g.addColorStop(.7,'rgba(150,240,220,.75)');g.addColorStop(1,'rgba(244,228,182,.9)');
   ctx.fillStyle=g;ctx.fillRect(Math.max(0,rightWater-24),0,Math.max(0,Math.min(W,sandX)-Math.max(0,rightWater-24)),H);
   for(const [depth,width,alpha] of [[5,7,.4],[2,3.2,.85]]){
    ctx.beginPath();
    for(let y=-12;y<=H+12;y+=7){
     const dpt=depth+Math.sin(y*.043+t*1.5+.8)*4.5+Math.sin(y*.11-t*2.1)*2.4;
     const x=(WORLD_W-10+dpt-camX)*SX;
     if(y===-12)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=`rgba(255,255,255,${alpha})`;ctx.lineWidth=width;ctx.stroke();
   }
  }
 }
}
function drawStartLine(W,H,t,d,camX){
 const y=PY+(0-d)*SZ;if(y<-40||y>H+30)return;
 // 월드 좌표 체커 라인(화면 전체 폭)
 ctx.fillStyle='rgba(255,255,255,.14)';ctx.fillRect(0,y-5,W,10);
 const cell=4,c0=Math.floor(camX/cell),c1=Math.ceil((camX+SURF_VIEW_SPAN)/cell);
 for(let c=c0;c<c1;c++){
  const sx=(c*cell-camX)*SX;
  ctx.fillStyle=c%2?'rgba(255,255,255,.5)':'rgba(20,60,80,.45)';
  ctx.fillRect(sx,y-4,cell*SX+.5,8);
 }
 // 월드 부표 줄(24단위 간격)
 for(let bx=12;bx<WORLD_W;bx+=24){
  const px=(bx-camX)*SX;if(px<-14||px>W+14)continue;
  const py=y+Math.sin(t*2.4+bx)*1.5;
  ctx.fillStyle='rgba(5,35,55,.25)';ctx.beginPath();ctx.ellipse(px+1.5,py+3,7,4.5,0,0,Math.PI*2);ctx.fill();
  circle(px,py,6.5,'#ffffff');circle(px,py+1,5,'#ff7b3d');circle(px-1.5,py-1.5,2,'rgba(255,255,255,.7)');
 }
}
function drawFinish(W,H,t,d,camX){
 if(game.mode!=='classic')return;
 const y=PY+(game.goal-d)*SZ;if(y<-190||y>H+130)return;
 // 화면 폭을 가로지르는 넓은 체커 결승선(월드 좌표 고정) — 어느 x로 통과해도 결승
 const cell=5,c0=Math.floor(camX/cell),c1=Math.ceil((camX+SURF_VIEW_SPAN)/cell);
 for(let row=0;row<2;row++)for(let c=c0;c<c1;c++){
  ctx.fillStyle=(c+row)%2?'#ffffff':'#132434';
  const sx=(c*cell-camX)*SX;
  ctx.fillRect(sx,y-6+row*6,cell*SX+.5,6);
 }
 // 월드 결승 부표(48단위마다)
 for(let bx=24;bx<WORLD_W;bx+=48){
  const px=(bx-camX)*SX;if(px<-24||px>W+24)continue;
  const by=y+6;
  ctx.fillStyle='rgba(4,30,50,.3)';ctx.beginPath();ctx.ellipse(px+3,by+8,17,9,0,0,Math.PI*2);ctx.fill();
  circle(px,by,14,'#ffffff');circle(px,by,10,'#1a86c8');circle(px-3,by-4,4,'rgba(255,255,255,.75)');
 }
 // 화면을 가로지르는 거대한 FINISH 아치
 const ay=y-88;
 for(const side of [-1,1]){
  const bx=side<0?16:W-16;
  ctx.strokeStyle='#4a3520';ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(bx,ay+8);ctx.lineTo(bx,y-4);ctx.stroke();
  const fw=36,fh=24,fx0=bx+(side<0?3:-3-fw),fy0=ay+2;
  for(let r=0;r<4;r++)for(let c=0;c<5;c++){ctx.fillStyle=(r+c)%2?'#101820':'#ffffff';ctx.fillRect(fx0+c*fw/5+Math.sin(t*3+c*.6+r)*1.2,fy0+r*fh/4,fw/5+0.5,fh/4+0.5);}
  circle(bx,ay-2,5,'#ffd35c');
 }
 ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(16,ay);ctx.quadraticCurveTo(W/2,ay+26,W-16,ay);ctx.stroke();
 for(let i=0;i<17;i++){
  const f=i/16,bx=16+(W-32)*f,by2=(1-f)*(1-f)*ay+2*f*(1-f)*(ay+26)+f*f*ay;
  ctx.fillStyle=i%2?'#ff5252':'#ffd35c';ctx.beginPath();ctx.moveTo(bx-7,by2);ctx.lineTo(bx+7,by2);ctx.lineTo(bx,by2+13);ctx.closePath();ctx.fill();
 }
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='800 16px system-ui';ctx.lineWidth=4;ctx.strokeStyle='rgba(5,30,50,.72)';ctx.strokeText('FINISH · 1,500m',W/2,ay+4);
 ctx.fillStyle='#fff7d0';ctx.fillText('FINISH · 1,500m',W/2,ay+4);
 ctx.textAlign='left';ctx.textBaseline='alphabetic';
}
function drawGates(W,H,t,d,camX){
 for(const o of game.objects){
  if(o.type!=='gate')continue;
  const y=PY+(o.z-d)*SZ;if(y<-70||y>H+70)continue;
  const cx=(o.x-camX)*SX,half=o.r*SX,passed=o.done;
  if(cx+half<-40||cx-half>W+40)continue;
  const grd=ctx.createLinearGradient(cx-half,0,cx+half,0);
  grd.addColorStop(0,'rgba(255,255,255,0)');grd.addColorStop(.5,`rgba(255,241,170,${passed?.08:.2})`);grd.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=grd;ctx.fillRect(cx-half,y-17,half*2,34);
  ctx.strokeStyle=passed?'rgba(160,255,200,.6)':'rgba(255,255,255,.65)';ctx.lineWidth=2;ctx.setLineDash([6,6]);ctx.lineDashOffset=t*22;
  ctx.beginPath();ctx.moveTo(cx-half,y);ctx.lineTo(cx+half,y);ctx.stroke();ctx.setLineDash([]);
  const colors=passed?['#9ff5c0','#e8ffe9']:['#ff8a4c','#ffe07a'];
  for(const side of [-1,1]){
   const fx0=cx+side*half,sway=Math.sin(t*4+o.z*.3+side)*3;
   ctx.strokeStyle='#3a2a1a';ctx.lineWidth=3.4;ctx.lineCap='round';
   ctx.beginPath();ctx.moveTo(fx0,y+4);ctx.lineTo(fx0+sway*.35,y-46);ctx.stroke();
   ctx.fillStyle='rgba(5,35,55,.28)';ctx.beginPath();ctx.ellipse(fx0+1,y+6,7,4,0,0,Math.PI*2);ctx.fill();
   circle(fx0,y+3,6.5,'#ffffff');circle(fx0,y+4,4.6,colors[0]);
   ctx.fillStyle=side<0?colors[0]:colors[1];
   ctx.beginPath();ctx.moveTo(fx0+sway*.35,y-46);
   ctx.quadraticCurveTo(fx0+side*18+sway,y-43,fx0+side*26+sway,y-34+Math.sin(t*5+o.z)*2);
   ctx.quadraticCurveTo(fx0+side*14+sway,y-30,fx0+sway*.35,y-27);
   ctx.closePath();ctx.fill();
   ctx.fillStyle='rgba(255,255,255,.55)';ctx.beginPath();ctx.moveTo(fx0+sway*.35,y-40);ctx.lineTo(fx0+side*18+sway,y-38);ctx.lineTo(fx0+side*17+sway,y-35);ctx.lineTo(fx0+sway*.35,y-36);ctx.closePath();ctx.fill();
  }
 }
}
function drawReef(x,y,r,t){
 ctx.fillStyle='rgba(4,32,52,.32)';ctx.beginPath();ctx.ellipse(x+3,y+r*.32,r+4,r*.56+5,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(x,y+r*.24,r+5,r*.58+5,0,0,Math.PI*2);ctx.stroke();
 ctx.strokeStyle='rgba(255,255,255,.28)';ctx.lineWidth=6;ctx.beginPath();ctx.ellipse(x,y+r*.24,r+8,r*.58+8,0,0,Math.PI*2);ctx.stroke();
 const g=ctx.createLinearGradient(x-r,y-r,x+r,y+r);g.addColorStop(0,'#5d7f86');g.addColorStop(.55,'#3c5b66');g.addColorStop(1,'#243e4c');
 ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x-r,y+r*.22);ctx.lineTo(x-r*.62,y-r*.62);ctx.lineTo(x-r*.05,y-r*.95);ctx.lineTo(x+r*.62,y-r*.5);ctx.lineTo(x+r,y+r*.05);ctx.lineTo(x+r*.55,y+r*.5);ctx.closePath();ctx.fill();
 ctx.fillStyle='#92aaa4';ctx.beginPath();ctx.moveTo(x-r*.62,y-r*.62);ctx.lineTo(x-r*.05,y-r*.95);ctx.lineTo(x+r*.28,y-r*.41);ctx.lineTo(x-r*.25,y-r*.12);ctx.closePath();ctx.fill();
 ctx.fillStyle='#c7d6c7';ctx.beginPath();ctx.moveTo(x-r*.05,y-r*.95);ctx.lineTo(x+r*.62,y-r*.5);ctx.lineTo(x+r*.28,y-r*.41);ctx.closePath();ctx.fill();
 circle(x+r*.18,y+r*.12,r*.16,'rgba(110,190,150,.75)');circle(x-r*.32,y+r*.16,r*.1,'rgba(110,190,150,.6)');
}
function drawBuoy(x,y,r,o,t){
 const bob=Math.sin(t*2.1+(o.phase||o.z*.7))*r*.12,yb=y+bob;
 ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=2.6;ctx.beginPath();ctx.ellipse(x,y+r*.22,r+4,r*.54+4,0,0,Math.PI*2);ctx.stroke();
 ctx.fillStyle='rgba(4,32,52,.3)';ctx.beginPath();ctx.ellipse(x+2,y+r*.3,r+1,r*.5+3,0,0,Math.PI*2);ctx.fill();
 const g=ctx.createRadialGradient(x-r*.3,yb-r*.35,r*.1,x,yb,r);g.addColorStop(0,'#ffb15c');g.addColorStop(.55,'#f07f22');g.addColorStop(1,'#b84e0c');
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,yb,r*.88,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='rgba(255,243,205,.95)';ctx.lineWidth=Math.max(2,r*.2);ctx.beginPath();ctx.arc(x,yb,r*.55,0,Math.PI*2);ctx.stroke();
 circle(x,yb-r*.02,r*.3,'#ffe6a8');circle(x-r*.28,yb-r*.32,r*.14,'rgba(255,255,255,.7)');
 circle(x,yb-r*.95,r*.22,'#fff6cf');ctx.strokeStyle='rgba(255,240,170,.55)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,yb-r*.95,r*.22+4+Math.sin(t*3+o.z)*1.5,0,Math.PI*2);ctx.stroke();
}
function drawIsland(x,y,r,o,t){
 const seed=o.seed||0;
 ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(x,y+r*.14,r+7,r*.66+7,0,0,Math.PI*2);ctx.stroke();
 ctx.strokeStyle='rgba(255,255,255,.33)';ctx.lineWidth=9;ctx.beginPath();ctx.ellipse(x,y+r*.14,r+11,r*.66+11,0,0,Math.PI*2);ctx.stroke();
 ctx.fillStyle='rgba(3,28,48,.36)';ctx.beginPath();ctx.ellipse(x+3,y+r*.24,r+2,r*.64+2,0,0,Math.PI*2);ctx.fill();
 const sg=ctx.createRadialGradient(x-r*.25,y-r*.2,r*.15,x,y,r);sg.addColorStop(0,'#ffefc2');sg.addColorStop(.55,'#f2d592');sg.addColorStop(1,'#cfa660');
 ctx.fillStyle=sg;ctx.beginPath();ctx.ellipse(x,y,r,r*.64,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='rgba(190,150,90,.5)';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y+r*.05,r*.78,r*.45,0,0,Math.PI*2);ctx.stroke();
 // 야자수
 const tx=x+Math.sin(seed)*r*.15,baseY=y+r*.05,lean=Math.sin(t*1.3+seed)*.06;
 ctx.strokeStyle='#8a5a2b';ctx.lineWidth=Math.max(3,r*.14);ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(tx,baseY);ctx.quadraticCurveTo(tx-r*.18+lean*r*4,baseY-r*.7,tx-r*.05+lean*r*6,baseY-r*1.35);ctx.stroke();
 ctx.strokeStyle='rgba(255,220,160,.5)';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(tx-1,baseY);ctx.quadraticCurveTo(tx-r*.18-1+lean*r*4,baseY-r*.7,tx-r*.05-1+lean*r*6,baseY-r*1.35);ctx.stroke();
 const topX=tx-r*.05+lean*r*6,topY=baseY-r*1.35,sway=Math.sin(t*1.8+seed)*.14;
 for(let i=0;i<7;i++){
  const ang=-Math.PI*.92+i*(Math.PI*.84/6)+sway,len=r*(.82+.18*Math.sin(i*2.1+seed));
  const ex=topX+Math.cos(ang)*len,ey=topY+Math.sin(ang)*len*.72+len*.2;
  const mx=topX+Math.cos(ang)*len*.55,my=topY+Math.sin(ang)*len*.4-len*.12;
  ctx.strokeStyle=i%2?'#2f9c5c':'#1d7a4a';ctx.lineWidth=Math.max(2.5,r*.13);ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(topX,topY);ctx.quadraticCurveTo(mx,my,ex,ey);ctx.stroke();
  ctx.strokeStyle='rgba(140,230,150,.5)';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(topX,topY);ctx.quadraticCurveTo(mx,my-1.5,ex,ey-1.5);ctx.stroke();
 }
 circle(topX-r*.16,topY+r*.2,r*.13,'#6b4222');circle(topX+r*.14,topY+r*.22,r*.12,'#7b4d29');
}
function drawLog(x,y,r,o,t){
 const rot=(o.rot||0)+Math.sin(t*1.4+(o.bob||0))*.05,bob=Math.sin(t*2+(o.bob||0))*1.5;
 ctx.save();ctx.translate(x,y+bob);ctx.rotate(rot);
 ctx.fillStyle='rgba(4,32,52,.3)';ctx.beginPath();ctx.ellipse(2,r*.36,r*1.5,r*.42,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=2.4;ctx.beginPath();ctx.ellipse(0,r*.32,r*1.52,r*.5,0,0,Math.PI*2);ctx.stroke();
 const lg=ctx.createLinearGradient(0,-r*.5,0,r*.5);lg.addColorStop(0,'#b07c48');lg.addColorStop(.5,'#8a5a2f');lg.addColorStop(1,'#5c3a1c');
 ctx.fillStyle=lg;ctx.beginPath();ctx.roundRect(-r*1.45,-r*.42,r*2.9,r*.84,r*.42);ctx.fill();
 ctx.strokeStyle='rgba(60,35,15,.5)';ctx.lineWidth=1.4;
 for(const k of [-.7,-.2,.3,.8]){ctx.beginPath();ctx.moveTo(r*k,-r*.3);ctx.lineTo(r*k+r*.12,r*.3);ctx.stroke();}
 ctx.fillStyle='#e2b77a';ctx.beginPath();ctx.ellipse(r*1.38,0,r*.18,r*.36,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#a8763c';ctx.lineWidth=1.2;ctx.beginPath();ctx.ellipse(r*1.38,0,r*.1,r*.2,0,0,Math.PI*2);ctx.stroke();
 circle(-r*.5,-r*.12,r*.13,'rgba(100,170,110,.8)');circle(r*.3,-r*.2,r*.09,'rgba(100,170,110,.7)');
 ctx.restore();
}
function drawNpcSurfer(x,y,r,o,t,d,camX){
 const board=SURF_NPC_BOARDS[(o.board|0)%SURF_NPC_BOARDS.length]||'#ff7b6b';
 const suit=SURF_NPC_SUITS[(o.suit|0)%SURF_NPC_SUITS.length]||'#143b5a';
 const hairIdx=(o.hair|0)%SURF_NPC_HAIR.length;
 const hairColor=SURF_NPC_HAIR[hairIdx]||'#2a2320';
 const skin=SURF_NPC_SKIN[(o.skin|0)%SURF_NPC_SKIN.length]||'#f3c09a';
 const phase=o.phase||0,age=o.age||0;
 const bob=Math.sin(t*3+phase)*1.5;
 // 실시간 물보라(웨이크) 리본 — 엔진이 기록한 월드 좌표 꼬리를 카메라 좌표로 그린다
 const wake=o.wake&&o.wake.length>1?o.wake:null;
 if(wake){
  ctx.lineCap='round';ctx.lineJoin='round';
  for(let i=1;i<wake.length;i++){
   const f=i/(wake.length-1);
   const ax=(wake[i-1].x-camX)*SX,ay=PY+(wake[i-1].z-d)*SZ;
   const bx=(wake[i].x-camX)*SX,by=PY+(wake[i].z-d)*SZ;
   ctx.strokeStyle=`rgba(255,255,255,${(.10+.36*f).toFixed(3)})`;ctx.lineWidth=2.2+5.2*f;
   ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();
   ctx.strokeStyle=`rgba(190,250,255,${(.18+.30*f).toFixed(3)})`;ctx.lineWidth=1.2+1.6*f;
   ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();
  }
  for(let i=2;i<wake.length;i+=3){
   const f=i/(wake.length-1),ax=(wake[i].x-camX)*SX,ay=PY+(wake[i].z-d)*SZ;
   circle(ax+Math.sin(t*5+i)*4,ay,1.6+f*2.4,`rgba(255,255,255,${(.22+.3*f).toFixed(2)})`);
  }
 }
 const carving=(o.pattern==='carve'||o.pattern==='pace')?Math.cos(o.freq*age+phase)*.16:0;
 const wob=Math.sin(t*2.6+phase)*.1+carving;
 const heading=(o.heading||0)+wob;
 ctx.save();
 ctx.translate(x,y+bob);
 ctx.rotate(heading);
 // 수면 그림자 + 보드
 ctx.fillStyle='rgba(4,32,52,.3)';ctx.beginPath();ctx.ellipse(2,5,r*.8,r*1.24,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle=board;ctx.beginPath();ctx.ellipse(0,0,r*.5,r*1.24,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='rgba(255,255,255,.75)';ctx.beginPath();ctx.roundRect(-1.3,-r*.86,2.6,r*1.72,1.3);ctx.fill();
 ctx.fillStyle='rgba(255,255,255,.38)';ctx.beginPath();ctx.ellipse(-r*.2,-r*.5,r*.13,r*.32,-.2,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#1a2630';ctx.beginPath();ctx.moveTo(0,r*1.2);ctx.lineTo(0,r*1.42);ctx.lineTo(-r*.16,r*1.28);ctx.closePath();ctx.fill();
 // 다리
 ctx.strokeStyle=skin;ctx.lineWidth=Math.max(2,r*.18);ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(-r*.22,-r*.06);ctx.lineTo(-r*.34,r*.2);ctx.moveTo(r*.22,-r*.06);ctx.lineTo(r*.34,r*.2);ctx.stroke();
 // 몸통(수트)
 ctx.fillStyle=suit;ctx.beginPath();ctx.roundRect(-r*.38,-r*.34,r*.76,r*.72,r*.3);ctx.fill();
 ctx.strokeStyle='rgba(8,26,40,.55)';ctx.lineWidth=1;ctx.stroke();
 ctx.fillStyle='rgba(255,255,255,.45)';ctx.beginPath();ctx.roundRect(-r*.07,-r*.28,r*.14,r*.58,r*.07);ctx.fill();
 // 팔(카빙 방향으로 균형)
 const lean=wob*2.2;
 ctx.strokeStyle=skin;ctx.lineWidth=Math.max(2,r*.17);
 ctx.beginPath();ctx.moveTo(-r*.36,-r*.24);ctx.lineTo(-r*.86,-r*.06+lean*r*.4);ctx.moveTo(r*.36,-r*.24);ctx.lineTo(r*.86,-r*.06-lean*r*.4);ctx.stroke();
 circle(-r*.88,-r*.05+lean*r*.4,r*.14,skin);circle(r*.88,-r*.05-lean*r*.4,r*.14,skin);
 // 머리 + 머리 스타일
 circle(0,-r*.5,r*.31,skin);
 ctx.fillStyle=hairColor;
 if(hairIdx===0){ctx.beginPath();ctx.arc(0,-r*.54,r*.28,Math.PI*.96,Math.PI*2.04);ctx.closePath();ctx.fill();}
 else if(hairIdx===1){ctx.beginPath();ctx.arc(0,-r*.54,r*.28,Math.PI*.96,Math.PI*2.04);ctx.closePath();ctx.fill();ctx.beginPath();ctx.roundRect(-r*.24,-r*.5,r*.48,r*.55,r*.2);ctx.fill();}
 else if(hairIdx===2){ctx.beginPath();ctx.arc(0,-r*.56,r*.28,Math.PI,Math.PI*2);ctx.fill();circle(0,-r*.86,r*.16,hairColor);}
 else if(hairIdx===3){for(let k=-2;k<=2;k++){const a=-Math.PI/2+k*.42;ctx.beginPath();ctx.moveTo(Math.cos(a-.24)*r*.25,-r*.54+Math.sin(a-.24)*r*.25);ctx.lineTo(Math.cos(a)*r*.44,-r*.54+Math.sin(a)*r*.44);ctx.lineTo(Math.cos(a+.24)*r*.25,-r*.54+Math.sin(a+.24)*r*.25);ctx.closePath();ctx.fill();}}
 else if(hairIdx===4){ctx.fillStyle='#fff6e0';ctx.beginPath();ctx.roundRect(-r*.24,-r*.8,r*.48,r*.2,r*.1);ctx.fill();ctx.fillStyle='rgba(220,44,54,.85)';ctx.beginPath();ctx.roundRect(-r*.1,-r*.84,r*.2,r*.12,r*.06);ctx.fill();ctx.fillStyle=hairColor;ctx.beginPath();ctx.arc(0,-r*.6,r*.2,Math.PI,Math.PI*2);ctx.fill();}
 else{ctx.beginPath();ctx.arc(0,-r*.52,r*.3,Math.PI*.9,Math.PI*2.1);ctx.closePath();ctx.fill();}
 // 선글라스 힌트
 ctx.fillStyle='rgba(20,34,48,.75)';ctx.beginPath();ctx.roundRect(-r*.19,-r*.56,r*.38,r*.11,r*.05);ctx.fill();
 ctx.restore();
 // 점프/부스트로 스칠 때 작은 물튀김
 if(o.bump>0){for(let k=0;k<4;k++){const a=k*1.57+phase;circle(x+Math.cos(a)*r*(1.1+o.bump),y+Math.sin(a)*r*.6,2.2*o.bump+1,`rgba(255,255,255,${(.7*o.bump).toFixed(2)})`);}}
}
function drawBoat(x,y,r,o,t){
 const dir=(o.vx||1)>=0?1:-1,bob=Math.sin(t*2.1+(o.phase||0))*1.6;
 ctx.lineCap='round';
 ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=2.6;
 for(const s of [-1,1]){ctx.beginPath();ctx.moveTo(x-dir*r*.9,y+s*r*.2);ctx.quadraticCurveTo(x-dir*r*2.1,y+s*r*.5,x-dir*r*3.2,y+s*r*1.0);ctx.stroke();}
 for(let k=1;k<=5;k++)circle(x-dir*(r*.9+k*r*.42),y+Math.sin(k*1.7+t*4)*(2+k*.5),3.2-k*.35,`rgba(255,255,255,${(.55-k*.08).toFixed(2)})`);
 ctx.save();ctx.translate(x,y+bob);ctx.rotate(dir>0?0:Math.PI);
 ctx.fillStyle='rgba(4,32,52,.34)';ctx.beginPath();ctx.ellipse(2,5,r*1.5,r*.78,0,0,Math.PI*2);ctx.fill();
 const hg=ctx.createLinearGradient(0,-r*.7,0,r*.7);hg.addColorStop(0,'#ffffff');hg.addColorStop(.5,'#e8eef2');hg.addColorStop(1,'#aab8c2');
 ctx.fillStyle=hg;ctx.beginPath();ctx.moveTo(r*1.5,0);ctx.quadraticCurveTo(r*.7,-r*.82,-r*.9,-r*.68);ctx.lineTo(-r*1.25,-r*.5);ctx.lineTo(-r*1.25,r*.5);ctx.lineTo(-r*.9,r*.68);ctx.quadraticCurveTo(r*.7,r*.82,r*1.5,0);ctx.closePath();ctx.fill();
 ctx.fillStyle='#1f8fb8';ctx.beginPath();ctx.moveTo(r*1.1,0);ctx.quadraticCurveTo(r*.4,-r*.4,-r*.7,-r*.4);ctx.lineTo(-r*.7,r*.4);ctx.quadraticCurveTo(r*.4,r*.4,r*1.1,0);ctx.closePath();ctx.fill();
 ctx.fillStyle='#ffffff';ctx.beginPath();ctx.roundRect(-r*.45,-r*.32,r*.8,r*.64,r*.16);ctx.fill();
 ctx.fillStyle='#7fd3f2';ctx.beginPath();ctx.roundRect(-r*.34,-r*.24,r*.58,r*.48,r*.1);ctx.fill();
 ctx.fillStyle='rgba(255,255,255,.75)';ctx.fillRect(-r*.05,-r*.24,2,r*.48);
 ctx.fillStyle='#22303c';ctx.beginPath();ctx.roundRect(-r*1.3,-r*.16,r*.3,r*.32,2);ctx.fill();
 ctx.restore();
}
function drawWhirl(x,y,r,o,t){
 const spin=(o.spin||0)+t*2.6;
 const g=ctx.createRadialGradient(x,y,r*.1,x,y,r*1.08);
 g.addColorStop(0,'rgba(4,26,46,.92)');g.addColorStop(.35,'rgba(10,70,96,.8)');g.addColorStop(.7,'rgba(40,170,180,.35)');g.addColorStop(1,'rgba(120,230,220,0)');
 ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(x,y,r*1.08,r*.78,0,0,Math.PI*2);ctx.fill();
 for(let k=0;k<4;k++){
  const a0=spin+k*Math.PI/2;
  ctx.strokeStyle=`rgba(255,255,255,${(.5-k*.06).toFixed(2)})`;ctx.lineWidth=3.4-k*.5;ctx.lineCap='round';
  ctx.beginPath();
  for(let i=0;i<=18;i++){
   const f=i/18,ang=a0+f*3.4,rad=r*(.18+f*.92);
   const px=x+Math.cos(ang)*rad,py=y+Math.sin(ang)*rad*.72;
   if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
  }
  ctx.stroke();
 }
 for(let k=0;k<7;k++){const a=spin*1.4+k*.9,rad=r*(.3+.1*k);circle(x+Math.cos(a)*rad,y+Math.sin(a)*rad*.72,2.6-k*.15,'rgba(255,255,255,.65)');}
 circle(x,y,r*.16,'rgba(2,18,34,.9)');
}
function drawShell(x,y,r,o,t){
 const yy=y+Math.sin(t*3+o.z*.4)*2;
 const glow=ctx.createRadialGradient(x,yy,1,x,yy,r*2);glow.addColorStop(0,'rgba(255,247,200,.5)');glow.addColorStop(1,'rgba(255,247,200,0)');
 ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,yy,r*2,0,Math.PI*2);ctx.fill();
 ctx.save();ctx.translate(x,yy);ctx.rotate(Math.sin(t*1.2+o.z)*.15);
 const sg=ctx.createLinearGradient(0,-r,0,r);sg.addColorStop(0,'#fff7e6');sg.addColorStop(.6,'#ffd9c2');sg.addColorStop(1,'#f4a98c');
 ctx.fillStyle=sg;ctx.beginPath();ctx.moveTo(0,r*.7);ctx.arc(0,r*.1,r*.95,Math.PI*.12,Math.PI*.88,true);ctx.closePath();ctx.fill();
 ctx.strokeStyle='rgba(190,120,90,.6)';ctx.lineWidth=1.4;
 for(let k=-2;k<=2;k++){ctx.beginPath();ctx.moveTo(0,r*.68);ctx.lineTo(k*r*.32,r*.1-r*.84);ctx.stroke();}
 circle(0,r*.66,r*.16,'#fff3dc');
 ctx.restore();
}
function drawRamp(x,y,r,o,t){
 const pulse=1+Math.sin(t*4)*.04;
 const g0=ctx.createRadialGradient(x,y,2,x,y,r*1.7);g0.addColorStop(0,'rgba(140,240,255,.45)');g0.addColorStop(1,'rgba(140,240,255,0)');
 ctx.fillStyle=g0;ctx.beginPath();ctx.arc(x,y,r*1.7,0,Math.PI*2);ctx.fill();
 ctx.save();ctx.translate(x,y);ctx.scale(pulse,pulse);
 const g1=ctx.createLinearGradient(0,-r*1.2,0,r*.9);g1.addColorStop(0,'#ffffff');g1.addColorStop(.35,'#a6f3ff');g1.addColorStop(.7,'#2bb7d6');g1.addColorStop(1,'#1272a0');
 ctx.fillStyle=g1;ctx.beginPath();ctx.moveTo(-r*1.2,r*.7);ctx.quadraticCurveTo(-r*.9,-r*.2,-r*.1,-r*.95);ctx.quadraticCurveTo(r*.9,-r*1.25,r*1.15,-r*.1);ctx.quadraticCurveTo(r*1.05,r*.55,r*.7,r*.7);ctx.closePath();ctx.fill();
 ctx.strokeStyle='rgba(255,255,255,.92)';ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-r*.85,r*.35);ctx.quadraticCurveTo(-r*.55,-r*.35,-r*.05,-r*.8);ctx.stroke();
 ctx.strokeStyle='#ffffff';ctx.lineWidth=3.2;ctx.lineJoin='round';
 for(const dy of [0,-r*.34]){ctx.beginPath();ctx.moveTo(-r*.34,r*.3+dy);ctx.lineTo(0,-r*.08+dy);ctx.lineTo(r*.34,r*.3+dy);ctx.stroke();}
 ctx.restore();
}
function drawBoostItem(x,y,r,o,t){
 const yy=y+Math.sin(t*4+o.z*.3)*2,p=.5+.5*Math.sin(t*6);
 const gl=ctx.createRadialGradient(x,yy,1,x,yy,r*2.6);gl.addColorStop(0,`rgba(255,225,110,${(.55+p*.25).toFixed(2)})`);gl.addColorStop(.5,'rgba(255,200,60,.22)');gl.addColorStop(1,'rgba(255,200,60,0)');
 ctx.fillStyle=gl;ctx.beginPath();ctx.arc(x,yy,r*2.6,0,Math.PI*2);ctx.fill();
 const og=ctx.createRadialGradient(x-r*.3,yy-r*.35,r*.1,x,yy,r*1.05);og.addColorStop(0,'#fff9d8');og.addColorStop(.6,'#ffc83a');og.addColorStop(1,'#e0830b');
 ctx.fillStyle=og;ctx.beginPath();ctx.arc(x,yy,r*1.05,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,yy,r*1.05,0,Math.PI*2);ctx.stroke();
 ctx.save();ctx.translate(x,yy);ctx.scale(r*.075,r*.075);
 ctx.fillStyle='#4a2a00';ctx.beginPath();ctx.moveTo(2,-12);ctx.lineTo(-7,1);ctx.lineTo(-1,1);ctx.lineTo(-3,12);ctx.lineTo(7,-1);ctx.lineTo(1,-1);ctx.closePath();ctx.fill();
 ctx.fillStyle='#fffbe6';ctx.beginPath();ctx.moveTo(1.5,-10.5);ctx.lineTo(-5.4,0);ctx.lineTo(-0.5,0);ctx.lineTo(-2.4,10.5);ctx.lineTo(5.8,-0.5);ctx.lineTo(0.5,-0.5);ctx.closePath();ctx.fill();
 ctx.restore();
}
function drawHeart(x,y,r,o,t){
 const yy=y+Math.sin(t*3.4+o.z*.5)*2,beat=1+.06*Math.sin(t*7);
 const gl=ctx.createRadialGradient(x,yy,1,x,yy,r*2.1);gl.addColorStop(0,'rgba(255,140,170,.5)');gl.addColorStop(1,'rgba(255,140,170,0)');
 ctx.fillStyle=gl;ctx.beginPath();ctx.arc(x,yy,r*2.1,0,Math.PI*2);ctx.fill();
 ctx.save();ctx.translate(x,yy);ctx.scale(beat,beat);
 ctx.fillStyle='rgba(255,255,255,.22)';ctx.beginPath();ctx.arc(0,0,r*1.2,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='rgba(255,255,255,.65)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,r*1.2,0,Math.PI*2);ctx.stroke();
 const s=r*.06;ctx.scale(s,s);
 ctx.fillStyle='#ff4f7d';ctx.beginPath();ctx.moveTo(0,10);ctx.bezierCurveTo(-16,-2,-10,-14,-1,-7);ctx.bezierCurveTo(1,-9,2,-9,1,-7);ctx.bezierCurveTo(10,-14,16,-2,0,10);ctx.closePath();ctx.fill();
 ctx.fillStyle='rgba(255,255,255,.65)';ctx.beginPath();ctx.ellipse(-4.5,-3.5,2.4,1.7,-.5,0,Math.PI*2);ctx.fill();
 ctx.restore();
}
function drawObjects(W,H,t,d,camX){
 const list=game.objects.filter(o=>o.type!=='gate');
 list.sort((a,b)=>b.z-a.z); // 먼 것부터 그려 가까운 것이 위에 오게
 for(const o of list){
  const y=PY+(o.z-d)*SZ;if(y<-80||y>H+90)continue;
  const x=(o.x-camX)*SX;if(x<-80||x>W+80)continue;
  const r=o.r*SX;
  switch(o.type){
   case 'reef':drawReef(x,y,r,t);break;
   case 'buoy':drawBuoy(x,y,r,o,t);break;
   case 'island':drawIsland(x,y,r,o,t);break;
   case 'log':drawLog(x,y,r,o,t);break;
   case 'surfer':drawNpcSurfer(x,y,r,o,t,d,camX);break;
   case 'boat':drawBoat(x,y,r,o,t);break;
   case 'whirlpool':drawWhirl(x,y,r,o,t);break;
   case 'shell':drawShell(x,y,r,o,t);break;
   case 'ramp':drawRamp(x,y,r,o,t);break;
   case 'boost':drawBoostItem(x,y,r,o,t);break;
   case 'heart':drawHeart(x,y,r,o,t);break;
  }
 }
}
function drawWake(W,H,t,d,camX){
 const px=(game.x-camX)*SX,py=PY,lean=fx.lean,boost=game.boostTime>0;
 const len=boost?96:60,spreadK=boost?1.55:1;
 for(const side of [-1,1]){
  ctx.beginPath();
  for(let i=0;i<=14;i++){
   const f=i/14,y=py+4-f*len;
   const spread=3+f*f*24*spreadK;
   const wob=Math.sin(t*7+f*6+side*1.3)*(1.5+f*5)*(boost?1.4:1);
   const x=px+side*spread+wob+lean*f*12;
   if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.strokeStyle=boost?'rgba(255,236,150,.5)':'rgba(230,255,255,.42)';ctx.lineWidth=boost?4.4:3.2;ctx.stroke();
  ctx.strokeStyle=boost?'rgba(255,255,255,.65)':'rgba(255,255,255,.36)';ctx.lineWidth=1.4;ctx.stroke();
 }
 for(let i=0;i<7;i++){
  const f=(i+.4)/7,y=py+2-f*len,spread=4+f*f*23*spreadK,wob=Math.sin(t*7+f*6)*(1.5+f*5),a=.5*(1-f*.6);
  circle(px-spread+wob+lean*f*10,y,3.1-f*1.6,`rgba(255,255,255,${a.toFixed(2)})`);
  circle(px+spread-wob*.6+lean*f*10,y-1.5,2.7-f*1.3,`rgba(255,255,255,${(a*.8).toFixed(2)})`);
 }
}
function drawSurfer(W,H,t,d,camX){
 const px=(game.x-camX)*SX,py=PY;
 const jumping=game.jumpTime>0;
 const jp=jumping?1-game.jumpTime/game.jumpDuration:0;
 const lift=jumping?Math.sin(Math.PI*jp):0;
 const boost=game.boostTime>0;
 const wob=game.whirlTime>0?Math.sin(t*24)*.16:0;
 const scale=(1+lift*.28)*(boost?1.06:1);
 const lean=fx.lean*.34+wob;

 if(boost){
  // 빛나는 오라
  const aura=ctx.createRadialGradient(px,py-4,4,px,py-4,58+Math.sin(t*18)*5);
  aura.addColorStop(0,'rgba(255,236,140,.55)');aura.addColorStop(.45,'rgba(255,190,60,.25)');aura.addColorStop(1,'rgba(255,190,60,0)');
  ctx.fillStyle=aura;ctx.beginPath();ctx.arc(px,py-4,62,0,Math.PI*2);ctx.fill();
  // 스피드 라인
  ctx.lineCap='round';
  for(let i=0;i<10;i++){
   const seed=i*13.7,lx=px+Math.sin(seed)*70,ph=((t*2.2+i*.37)%1);
   const ly=py-86+ph*150,len=16+18*((i*7)%5)/4;
   ctx.strokeStyle=`rgba(255,248,200,${(.5*(1-ph)).toFixed(2)})`;ctx.lineWidth=2;
   ctx.beginPath();ctx.moveTo(lx,ly);ctx.lineTo(lx+Math.sin(seed)*4+lean*8,ly+len);ctx.stroke();
  }
 }
 // 그림자(점프하면 분리되어 아래에 작게)
 ctx.fillStyle=`rgba(4,30,46,${(.32*(1-lift*.55)).toFixed(3)})`;
 ctx.beginPath();ctx.ellipse(px+lean*5,py+9+lift*12,15-lift*3.5,25-lift*5,0,0,Math.PI*2);ctx.fill();
 // 무적 깜빡임
 const blink=game.invincible>0&&!jumping&&!boost&&Math.floor(game.invincible*10)%2===0;
 if(blink)ctx.globalAlpha=.42;
 ctx.save();
 ctx.translate(px,py-lift*10);ctx.rotate(lean);ctx.scale(scale,scale);
 // 보드
 const bg=ctx.createLinearGradient(-11,-26,11,28);bg.addColorStop(0,'#ffe27a');bg.addColorStop(.5,'#ffab2e');bg.addColorStop(1,'#e3610f');
 ctx.fillStyle=bg;ctx.beginPath();ctx.ellipse(0,2,10.5,27,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='rgba(90,40,0,.5)';ctx.lineWidth=1.3;ctx.stroke();
 ctx.fillStyle='rgba(255,247,214,.9)';ctx.beginPath();ctx.roundRect(-1.7,-19,3.4,40,1.7);ctx.fill();
 ctx.fillStyle='rgba(255,255,255,.55)';ctx.beginPath();ctx.ellipse(-4,17,2.2,5.5,-.2,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#22313c';ctx.beginPath();ctx.moveTo(0,26);ctx.lineTo(0,31);ctx.lineTo(-3.2,28);ctx.closePath();ctx.fill();
 // 다리·발
 ctx.strokeStyle='#e8a877';ctx.lineWidth=4.4;ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(-4.2,8);ctx.lineTo(-5.4,17);ctx.moveTo(4.2,8);ctx.lineTo(5.4,17);ctx.stroke();
 ctx.fillStyle='#1c2f42';ctx.beginPath();ctx.ellipse(-5.4,18,3.4,2.2,-.15,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(5.4,18,3.4,2.2,.15,0,Math.PI*2);ctx.fill();
 // 몸통(래시가드) — 뒤에서 본 3/4 뷰
 const tg=ctx.createLinearGradient(-8,-6,8,10);tg.addColorStop(0,'#35c3d4');tg.addColorStop(.6,'#1b8fb0');tg.addColorStop(1,'#116883');
 ctx.fillStyle=tg;ctx.beginPath();ctx.roundRect(-7.5,-7,15,17,5.5);ctx.fill();
 ctx.strokeStyle='rgba(9,50,70,.55)';ctx.lineWidth=1.1;ctx.stroke();
 ctx.fillStyle='rgba(255,255,255,.88)';ctx.beginPath();ctx.moveTo(0,-4.5);ctx.lineTo(3.6,1.5);ctx.lineTo(1.4,1.5);ctx.lineTo(1.4,5);ctx.lineTo(-1.4,5);ctx.lineTo(-1.4,1.5);ctx.lineTo(-3.6,1.5);ctx.closePath();ctx.fill();
 // 팔
 ctx.strokeStyle='#f3b98f';ctx.lineWidth=4.6;ctx.lineCap='round';
 const armSwing=Math.sin(t*6)*1.2;
 ctx.beginPath();ctx.moveTo(-6.6,-3.6);ctx.quadraticCurveTo(-12,-2+armSwing,-15.5,2-armSwing);ctx.stroke();
 ctx.beginPath();ctx.moveTo(6.6,-3.6);ctx.quadraticCurveTo(12,-2-armSwing,15.5,2+armSwing);ctx.stroke();
 circle(-15.8,2.4-armSwing,2.4,'#f9cba6');circle(15.8,2.4+armSwing,2.4,'#f9cba6');
 // 머리(뒤통수)
 circle(0,-11.5,6.6,'#f3b98f');
 ctx.fillStyle='#2c2a35';ctx.beginPath();ctx.arc(0,-12,6.1,Math.PI*.98,Math.PI*2.02);ctx.quadraticCurveTo(0,-6.4,-6.1,-12);ctx.closePath();ctx.fill();
 ctx.strokeStyle='rgba(120,160,220,.6)';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(-1.5,-13.2,3.4,Math.PI*1.05,Math.PI*1.55);ctx.stroke();
 ctx.strokeStyle='#ffd35c';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(0,-11.5,6.4,Math.PI*.12,Math.PI*.88);ctx.stroke();
 ctx.restore();
 ctx.globalAlpha=1;
}
function drawKraken(W,H,t,d,camX){
 const gap=game.krakenGap,p=1-Math.max(0,Math.min(1,gap/52));
 if(p<=.06)return;
 const tipY=48+(PY-60)*p,cx=(game.x-camX)*SX;
 const arms=[[-.85,-36],[1.0,32],[-.3,6],[.5,-10],[-1.4,-4]];
 arms.forEach(([ox,dx],idx)=>{
  const bx=cx+ox*46+Math.sin(t*1.4+idx)*10;
  const tipX=bx+dx+Math.sin(t*3.1+idx*1.7)*16*(1-p*.3)+fx.lean*14*p;
  const ty=tipY-((idx%2)*9)+Math.sin(t*2.3+idx)*5;
  const midX=(bx+tipX)/2+Math.sin(t*2+idx*2.1)*26*(1.25-p*.4),midY=(36+ty)/2;
  // 2차 베지어를 표본으로 잘라 끝으로 갈수록 가늘어지는 촉수 리본을 그린다
  const N=14,lp=[],rp=[],mid=[];
  const pt=(f)=>[(1-f)*(1-f)*bx+2*f*(1-f)*midX+f*f*tipX,(1-f)*(1-f)*36+2*f*(1-f)*midY+f*f*ty];
  for(let i=0;i<=N;i++){
   const f=i/N,[qx,qy]=pt(f),[tx2,ty2]=pt(Math.min(1,f+.012));
   let nx=-(ty2-qy),ny=(tx2-qx);const nl=Math.hypot(nx,ny)||1;nx/=nl;ny/=nl;
   const w=8.6*Math.pow(1-f,.78)+2.2;
   lp.push([qx+nx*w,qy+ny*w]);rp.push([qx-nx*w,qy-ny*w]);mid.push([qx,qy]);
  }
  ctx.beginPath();ctx.moveTo(lp[0][0],lp[0][1]);
  for(let i=1;i<=N;i++)ctx.lineTo(lp[i][0],lp[i][1]);
  for(let i=N;i>=0;i--)ctx.lineTo(rp[i][0],rp[i][1]);
  ctx.closePath();ctx.fillStyle='#6a34a6';ctx.fill();
  ctx.strokeStyle='rgba(34,10,62,.85)';ctx.lineWidth=1.6;ctx.lineJoin='round';ctx.stroke();
  ctx.beginPath();ctx.moveTo(mid[2][0],mid[2][1]-1.6);
  for(let i=3;i<=N;i++)ctx.lineTo(mid[i][0],mid[i][1]-1.6);
  ctx.strokeStyle='rgba(190,138,244,.55)';ctx.lineWidth=2.4;ctx.lineCap='round';ctx.stroke();
  for(const k of [3,6,9,11]){const q=mid[k];circle(q[0],q[1],2.3*(1-k*.035),'rgba(255,190,220,.8)');}
  circle(tipX,ty,5.3,'#7b3fbd');circle(tipX-1.3,ty-1.3,1.9,'rgba(220,185,255,.85)');
 });
}
function drawParticles(){
 for(const p of fx.parts){
  const a=Math.max(0,p.alpha*Math.min(1,p.life/p.max*1.6));
  ctx.globalAlpha=a;
  if(p.shape===1){ctx.strokeStyle=p.color;ctx.lineWidth=Math.max(1,p.size*.42);ctx.beginPath();ctx.arc(p.x,p.y,p.size*1.7,0,Math.PI*2);ctx.stroke();}
  else{ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,Math.max(.6,p.size*Math.min(1,p.life/p.max+.25)),0,Math.PI*2);ctx.fill();}
  ctx.globalAlpha=1;
 }
}
function drawPops(){
 ctx.textAlign='center';ctx.textBaseline='middle';
 for(const p of fx.pops){
  ctx.globalAlpha=Math.min(1,p.life/.35);
  ctx.font=`800 ${p.size}px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif`;
  ctx.lineWidth=3.5;ctx.strokeStyle='rgba(4,24,40,.72)';ctx.strokeText(p.text,p.x,p.y);
  ctx.fillStyle=p.color;ctx.fillText(p.text,p.x,p.y);
  ctx.globalAlpha=1;
 }
 ctx.textAlign='left';ctx.textBaseline='alphabetic';
}
function drawHud(W,H,t,d){
 const x0=8,y0=6,w=W-16,h=50;
 roundRect(x0,y0,w,h,14,'rgba(5,31,52,.62)');
 ctx.strokeStyle='rgba(255,255,255,.14)';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(x0,y0,w,h,14);ctx.stroke();
 ctx.textBaseline='middle';
 if(game.mode==='classic'){
  const bx=20,by=17,bw=240,bh=8;
  roundRect(bx,by,bw,bh,4,'rgba(255,255,255,.16)');
  const frac=Math.max(0,Math.min(1,game.distance/game.goal));
  const fg=ctx.createLinearGradient(bx,0,bx+bw,0);fg.addColorStop(0,'#ffe27a');fg.addColorStop(1,'#7ff2d6');
  ctx.fillStyle=fg;ctx.beginPath();ctx.roundRect(bx,by,Math.max(bh,bw*frac),bh,4);ctx.fill();
  ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(bx+bw+3,by-4);ctx.lineTo(bx+bw+13,by);ctx.lineTo(bx+bw+3,by+4);ctx.closePath();ctx.fill();
  ctx.textAlign='left';ctx.fillStyle='#eaf8ff';ctx.font='800 13px system-ui';ctx.fillText(Math.floor(game.distance).toLocaleString()+' / 1,500m',bx,by+22);
 }else if(game.mode==='endless'){
  ctx.textAlign='left';ctx.fillStyle='#eaf8ff';ctx.font='800 20px system-ui';ctx.fillText(Math.floor(game.distance).toLocaleString()+'m',20,24);
  ctx.fillStyle='rgba(190,225,240,.82)';ctx.font='700 11px system-ui';ctx.fillText('최고 '+Math.max(best,Math.floor(game.distance)).toLocaleString()+'m',20,43);
 }else{
  ctx.textAlign='left';ctx.fillStyle='#fff3c4';ctx.font='800 19px system-ui';ctx.fillText('연속 '+game.streak+' 게이트',20,24);
  ctx.fillStyle='rgba(190,225,240,.82)';ctx.font='700 11px system-ui';ctx.fillText('최고 연속 '+Math.max(best,game.bestStreak)+'회',20,43);
 }
 ctx.textAlign='right';
 ctx.font='800 15px system-ui';ctx.fillStyle='#fff2c4';ctx.fillText('🐚 '+game.score,332,22);
 ctx.font='700 12px system-ui';ctx.fillStyle='rgba(200,230,245,.9)';ctx.fillText(Math.round(game.speed)+' m/s',332,41);
 // ⚡ 부스트 번개 게이지 (최대 3칸)
 const gx=344,gy=13,gw=22,gh=22,gap=5;
 for(let i=0;i<game.maxBoosts;i++){
  const sx=gx+i*(gw+gap),lit=i<game.boosts;
  roundRect(sx,gy,gw,gh,6,lit?'rgba(255,208,74,.95)':'rgba(255,255,255,.12)');
  if(lit){ctx.strokeStyle='rgba(255,255,255,.65)';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(sx+1,gy+1,gw-2,gh-2,5);ctx.stroke();}
  const cx=sx+gw/2,cy=gy+gh/2;
  ctx.beginPath();ctx.moveTo(cx+1.5,cy-7);ctx.lineTo(cx-4,cy+1);ctx.lineTo(cx-.2,cy+1);ctx.lineTo(cx-1.5,cy+7);ctx.lineTo(cx+4,cy-1);ctx.lineTo(cx+.5,cy-1);ctx.closePath();
  ctx.fillStyle=lit?'#5a2c00':'rgba(255,255,255,.3)';ctx.fill();
 }
 if(game.boostTime>0){
  const f=game.boostTime/game.boostDuration,bw=w-16;
  roundRect(x0+8,y0+h-4,bw,3,1.5,'rgba(255,255,255,.16)');
  ctx.fillStyle='#ffe27a';ctx.beginPath();ctx.roundRect(x0+8,y0+h-4,bw*f,3,1.5);ctx.fill();
 }
 if(game.krakenGap<25){
  const pulse=.5+.5*Math.sin(t*9),cw=172,ch=24,cx=W/2-cw/2,cy=y0+h+4;
  roundRect(cx,cy,cw,ch,12,`rgba(190,28,52,${(.55+pulse*.35).toFixed(2)})`);
  ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font='800 12.5px system-ui';
  ctx.fillText('🦑 크라켄이 따라붙고 있어!',W/2,cy+ch/2+1);
 }
 ctx.textAlign='left';ctx.textBaseline='alphabetic';
}
function drawSurf(){
 ctx.setTransform(surfRatio,0,0,surfRatio,0,0);
 const W=SW,H=SH,t=(game.state==='playing'&&!paused)?game.t:previewT,d=game.distance,camX=game.camX;
 let shx=0,shy=0;
 if(fx.shake>0){const a=fx.shake*7;shx=(Math.random()-.5)*a;shy=(Math.random()-.5)*a;}
 ctx.save();ctx.translate(shx,shy);
 drawSea(W,H,t,d,camX);
 drawWorldEdges(W,H,t,camX);
 drawStartLine(W,H,t,d,camX);
 if(game.mode==='zigzag')drawGates(W,H,t,d,camX);
 drawFinish(W,H,t,d,camX);
 drawObjects(W,H,t,d,camX);
 drawWake(W,H,t,d,camX);
 drawSurfer(W,H,t,d,camX);
 drawKraken(W,H,t,d,camX);
 drawParticles();
 ctx.restore();
 if(fx.flash>0){ctx.globalAlpha=Math.min(.35,fx.flash*.5);ctx.fillStyle=fx.flashColor;ctx.fillRect(0,0,W,H);ctx.globalAlpha=1;}
 drawPops();
 drawHud(W,H,t,d);
 ctx.setTransform(1,0,0,1,0,0);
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
 if(isRealtime&&game)updateFx(frameDt);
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
   const beforeX=game.x,beforeJump=game.jumpTime;
   game.step(dt,input);
   const leanTarget=Math.max(-1,Math.min(1,(game.x-beforeX)/(dt*43||1)));
   fx.lean+=(leanTarget-fx.lean)*Math.min(1,dt*9);
   if(beforeJump>0&&game.jumpTime<=0)landingSplash();
   if(game.boostTime>0){fx.trail+=dt;if(fx.trail>.03){fx.trail=0;boostTrail();}}
   drainSurfEvents();
   draw();updateStats();checkEnd();
   last=ts;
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
 if(id==='surf'&&isBoostKey(e)){
  if(e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
  e.preventDefault();if(game.state==='ready'&&!finished)start();if(!paused&&!finished)held.add('boost');return;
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
 btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture?.(e.pointerId);if(game.state==='ready')start();if(id==='surf'){if(!paused&&!finished)held.add(dir);}else command(dir);});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(ev,()=>held.delete(dir));
 btn.addEventListener('click',e=>{if(e.detail===0&&id!=='surf'){if(game.state==='ready')start();command(dir);}});
});
// 코스탈 서핑: ⚡ 부스트 버튼 · 모드 탭
const boostBtn=$('surf-boost');
if(boostBtn){
 boostBtn.addEventListener('pointerdown',e=>{e.preventDefault();boostBtn.setPointerCapture?.(e.pointerId);if(game.state==='ready'&&!finished)start();if(!paused&&!finished)held.add('boost');});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])boostBtn.addEventListener(ev,()=>held.delete('boost'));
 boostBtn.addEventListener('click',e=>{if(e.detail===0){if(game.state==='ready'&&!finished)start();if(!paused&&!finished)boostQueued=true;}});
}
document.querySelectorAll('[data-surf-mode]').forEach(btn=>{
 btn.addEventListener('click',()=>{
  const m=btn.dataset.surfMode;if(!SURF_MODES.includes(m)||m===surfMode)return;
  if(game&&!finished&&game.state==='playing'&&!window.confirm('진행 중인 게임을 포기하고 모드를 바꿀까요?'))return;
  surfMode=m;reset(true);
 });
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
window.addEventListener('resize',()=>{if(id==='surf'){sizeSurfCanvas();draw();}});
reset(true);if(isRealtime)requestAnimationFrame(loop);

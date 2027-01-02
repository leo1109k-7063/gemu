// ══════════════════════════════════════════════════════════════════════════════
// 코스탈 서핑 2.5D 렌더러 + 절차적 Web Audio + 서퍼 프리셋 (?v=20270102surf3)
//  · 100% 자체 Canvas 코드 드로잉 — 외부 이미지·스프라이트·오디오 에셋 없음
//  · 셀 셰이딩(짙은 틸 아웃라인 + 2단 하이라이트 + 수면 그림자 + 물결 링)
//  · 다이내믹 뷰포트: ResizeObserver가 CSS 크기를 읽어 논리 W×H·스케일 s·DPR 계산
// ══════════════════════════════════════════════════════════════════════════════
import { SURF_NPC_BOARDS, SURF_NPC_SUITS, SURF_NPC_HAIR, SURF_NPC_SKIN } from './arcade-puzzle-engine.js?v=20270102surf3';
const TAU=Math.PI*2, PI=Math.PI;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,k)=>a+(b-a)*k;
// hex 색 섞기(밝게/어둡게) — NPC 보드·수트에 2톤 셀 셰이딩용
function mixHex(a,b,t){
 const pa=parseInt(a.slice(1),16),pb=parseInt(b.slice(1),16);
 const ar=(pa>>16)&255,ag=(pa>>8)&255,ab=pa&255,br=(pb>>16)&255,bg=(pb>>8)&255,bb=pb&255;
 const r=Math.round(ar+(br-ar)*t),g=Math.round(ag+(bg-ag)*t),bl=Math.round(ab+(bb-ab)*t);
 return '#'+((1<<24)|(r<<16)|(g<<8)|bl).toString(16).slice(1);
}
const VIEW_HALF=50; // SURF_VIEW_SPAN/2 — camX는 화면 왼쪽 끝(가시 폭 100 기준)
const OUT='rgba(7,44,66,.92)'; // 셀 아웃라인(짙은 틸/네이비)
const OUT_SOFT='rgba(7,44,66,.55)';

export const SURF_PRESET_KEY='gemu-surf-surfer-v1';
export const SURF_SOUND_KEY='gemu-surf-sound-v1';

// 서퍼 프리셋 5종 — 보드/패턴/래시가드/머리/선글라스
export const SURF_PRESETS=Object.freeze([
 {id:'blue',name:'클래식 블루',color:'#2f9bff',board:['#49b4ff','#1c5fd6'],stripe:'#ffffff',pattern:'stripe',suit:['#2bb8e6','#0f5f96'],accent:'#eaf8ff',hair:'#232733',skin:'#f3b98f',hairStyle:0,glasses:true},
 {id:'coral',name:'선셋 코랄',color:'#ff6b74',board:['#ffa06b','#ff4f6d'],stripe:'#ffe27a',pattern:'chevron',suit:['#ff8a5c','#b32a4e'],accent:'#ffe27a',hair:'#6b4222',skin:'#f9cba6',hairStyle:1,glasses:false},
 {id:'mint',name:'네온 민트',color:'#2ee6a6',board:['#4bf2bd','#0fa98c'],stripe:'#eaff6b',pattern:'stripe',suit:['#25d9ac','#0d6b5c'],accent:'#eaff6b',hair:'#d9b25f',skin:'#e8a877',hairStyle:3,glasses:true},
 {id:'gold',name:'골드 옐로우',color:'#ffb020',board:['#ffe066','#ff9a1f'],stripe:'#ffffff',pattern:'star',suit:['#ffc93c','#d9680f'],accent:'#fff3b0',hair:'#3a2a1a',skin:'#f3c09a',hairStyle:4,glasses:true},
 {id:'purple',name:'나이트 퍼플',color:'#9b6bff',board:['#b48cff','#5a2ad6'],stripe:'#ff7bd5',pattern:'dots',suit:['#8a5cf0','#34206e'],accent:'#ff9be0',hair:'#b3472f',skin:'#c98b5e',hairStyle:2,glasses:false},
]);

export function loadSurfPreset(){
 try{const i=Number(localStorage.getItem(SURF_PRESET_KEY));if(Number.isInteger(i)&&i>=0&&i<SURF_PRESETS.length)return i;}catch{}
 return 0;
}
export function saveSurfPreset(i){try{localStorage.setItem(SURF_PRESET_KEY,String(i));}catch{}}

// ── Web Audio 절차적 효과음 ───────────────────────────────────────────────────
export class SurfAudio{
 constructor(){this.ac=null;this.enabled=true;try{this.enabled=localStorage.getItem(SURF_SOUND_KEY)!=='off';}catch{}this.noiseBuf=null;}
 unlock(){if(!this.ac){const AC=window.AudioContext||window.webkitAudioContext;if(AC){try{this.ac=new AC();}catch{this.ac=null;}}}if(this.ac&&this.ac.state==='suspended'){this.ac.resume().catch(()=>{});}}
 setOn(on){this.enabled=!!on;try{localStorage.setItem(SURF_SOUND_KEY,this.enabled?'on':'off');}catch{}if(this.enabled)this.unlock();}
 noise(){if(this.noiseBuf)return this.noiseBuf;const ac=this.ac,len=Math.floor(ac.sampleRate*.8),buf=ac.createBuffer(1,len,ac.sampleRate),d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;this.noiseBuf=buf;return buf;}
 tone(f0,f1,dur,{type='sine',gain=.1,delay=0,curve='exp'}={}){
  const ac=this.ac,t0=ac.currentTime+delay,o=ac.createOscillator(),g=ac.createGain();
  o.type=type;o.frequency.setValueAtTime(Math.max(20,f0),t0);
  if(f1&&f1!==f0){if(curve==='exp')o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t0+dur);else o.frequency.linearRampToValueAtTime(Math.max(20,f1),t0+dur);}
  g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(gain,t0+Math.min(.03,dur*.25));g.gain.exponentialRampToValueAtTime(.0001,t0+dur);
  o.connect(g).connect(ac.destination);o.start(t0);o.stop(t0+dur+.03);
 }
 hiss(dur,{f0=1200,f1=600,gain=.08,q=1,delay=0,type='bandpass'}={}){
  const ac=this.ac,t0=ac.currentTime+delay,s=ac.createBufferSource();s.buffer=this.noise();s.loop=true;
  const fl=ac.createBiquadFilter();fl.type=type;fl.Q.value=q;fl.frequency.setValueAtTime(f0,t0);fl.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t0+dur);
  const g=ac.createGain();g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(gain,t0+Math.min(.04,dur*.3));g.gain.exponentialRampToValueAtTime(.0001,t0+dur);
  s.connect(fl).connect(g).connect(ac.destination);s.start(t0);s.stop(t0+dur+.03);
 }
 play(name){
  if(!this.enabled)return;this.unlock();if(!this.ac||this.ac.state!=='running')return;
  try{
   switch(name){
    case 'shell':this.tone(880,1320,.11,{type:'sine',gain:.07});this.tone(1320,1760,.12,{type:'triangle',gain:.045,delay:.06});break;
    case 'combo':this.tone(1046,1568,.12,{type:'sine',gain:.075});this.tone(1568,2093,.14,{type:'triangle',gain:.05,delay:.07});break;
    case 'boostpick':this.tone(988,1480,.1,{type:'triangle',gain:.07});this.tone(1480,1976,.12,{type:'sine',gain:.05,delay:.06});break;
    case 'heart':this.tone(659,880,.14,{type:'sine',gain:.08});this.tone(880,1108,.16,{type:'sine',gain:.06,delay:.09});break;
    case 'jump':this.tone(260,820,.2,{type:'triangle',gain:.08});this.hiss(.22,{f0:600,f1:2600,gain:.05,q:.8});break;
    case 'land':this.hiss(.22,{f0:900,f1:180,gain:.12,q:.6,type:'lowpass'});this.tone(150,70,.18,{type:'sine',gain:.1});break;
    case 'boost':this.tone(180,900,.42,{type:'sawtooth',gain:.05});this.tone(270,1200,.42,{type:'triangle',gain:.06});this.hiss(.5,{f0:500,f1:3200,gain:.07,q:.7});break;
    case 'hit':this.tone(170,52,.28,{type:'sine',gain:.16});this.hiss(.18,{f0:700,f1:120,gain:.14,q:.5,type:'lowpass'});break;
    case 'kraken':this.tone(72,48,.65,{type:'sine',gain:.14});this.tone(96,64,.6,{type:'triangle',gain:.06,delay:.05});this.hiss(.7,{f0:180,f1:60,gain:.07,q:.5,type:'lowpass'});break;
    case 'gate':[660,880,1174].forEach((f,i)=>this.tone(f,f*1.02,.13,{type:'triangle',gain:.06,delay:i*.055}));break;
    case 'win':[523,659,784,1046,1318].forEach((f,i)=>this.tone(f,f,.24,{type:'triangle',gain:.085,delay:i*.11}));this.tone(262,392,.6,{type:'sine',gain:.05});break;
    case 'lose':[392,330,262].forEach((f,i)=>this.tone(f,f*.98,.26,{type:'triangle',gain:.075,delay:i*.15}));break;
    case 'whirl':this.hiss(.85,{f0:1800,f1:180,gain:.085,q:1.2});this.tone(420,90,.8,{type:'sine',gain:.04});break;
    case 'nearmiss':this.hiss(.2,{f0:500,f1:2400,gain:.075,q:.9});this.tone(1320,1760,.1,{type:'sine',gain:.05,delay:.06});break;
    case 'gatemiss':this.tone(330,220,.18,{type:'triangle',gain:.05});break;
    case 'dodge':this.hiss(.14,{f0:900,f1:1800,gain:.045,q:.8});break;
   }
  }catch{}
 }
}

// ── 공용 드로잉 헬퍼 ──────────────────────────────────────────────────────────
function rrp(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r);}
function ellp(c,x,y,rx,ry,rot=0){c.beginPath();c.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),rot,0,TAU);}
function starPath(c,cx,cy,R,r,n,rot=-PI/2){
 c.beginPath();
 for(let i=0;i<n*2;i++){const a=rot+i*PI/n,rad=i%2?r:R;const x=cx+Math.cos(a)*rad,y=cy+Math.sin(a)*rad;if(i===0)c.moveTo(x,y);else c.lineTo(x,y);}
 c.closePath();
}
// 점들을 부드럽게 잇는 곡선(quadratic midpoint)
function smoothPath(c,pts,dy=0){
 if(!pts.length)return;
 c.moveTo(pts[0][0],pts[0][1]+dy);
 for(let i=1;i<pts.length-1;i++){
  const mx=(pts[i][0]+pts[i+1][0])/2,my=(pts[i][1]+pts[i+1][1])/2+dy;
  c.quadraticCurveTo(pts[i][0],pts[i][1]+dy,mx,my);
 }
 const l=pts[pts.length-1];c.lineTo(l[0],l[1]+dy);
}

// ── 서퍼 일러스트 (로컬 좌표: 보드 반길이 5.6 단위 기준) ────────────────────────
//  st: {t, seed, carve(0..1), pose, sx, sy, moving}
function paintRider(c,p,st){
 const t=st.t||0,seed=st.seed||0,pose=(st.pose||0)+(st.carve||0)*.9;
 const SXK=st.sx||1,SYK=st.sy||1;
 // ─ 보드 ─
 c.save();c.scale(SXK,SYK);
 const bg=c.createLinearGradient(-2.2,-5.6,2.2,5.8);bg.addColorStop(0,p.board[0]);bg.addColorStop(1,p.board[1]);
 c.fillStyle=bg;
 c.beginPath();c.moveTo(0,-5.7);
 c.bezierCurveTo(1.55,-4.7,2.15,-2.2,2.05,.5);
 c.bezierCurveTo(1.95,3.0,1.15,5.0,0,5.95);
 c.bezierCurveTo(-1.15,5.0,-1.95,3.0,-2.05,.5);
 c.bezierCurveTo(-2.15,-2.2,-1.55,-4.7,0,-5.7);c.closePath();c.fill();
 c.save();c.clip();
 if(p.pattern==='stripe'){c.fillStyle=p.stripe;c.fillRect(-.52,-6,1.04,12);c.fillRect(-1.74,-6,.3,12);c.fillRect(1.44,-6,.3,12);}
 else if(p.pattern==='chevron'){c.strokeStyle=p.stripe;c.lineWidth=.48;c.lineJoin='miter';for(let k=-4;k<=4;k++){c.beginPath();c.moveTo(-2.3,k*1.35);c.lineTo(0,k*1.35+1.15);c.lineTo(2.3,k*1.35);c.stroke();}}
 else if(p.pattern==='star'){c.fillStyle=p.stripe;starPath(c,0,1.3,1.25,.55,5);c.fill();starPath(c,0,-3.5,.62,.28,5);c.fill();}
 else if(p.pattern==='dots'){c.fillStyle=p.stripe;for(let k=-4;k<=3;k++){const x=((k&1)?1:-1)*.85;c.beginPath();c.arc(x,k*1.3,.42,0,TAU);c.fill();}}
 c.fillStyle='rgba(255,255,255,.42)';ellp(c,-1.05,1.5,.4,1.95,-.08);c.fill();
 c.fillStyle='rgba(255,255,255,.24)';ellp(c,-.82,-3.4,.32,1.2,.12);c.fill();
 c.fillStyle='rgba(4,30,50,.25)';ellp(c,1.25,.5,.34,3.6,.05);c.fill();
 c.restore();
 c.strokeStyle=OUT;c.lineWidth=.34;c.lineJoin='round';c.stroke();
 // 노즈 마크
 c.fillStyle='rgba(255,255,255,.8)';c.beginPath();c.moveTo(0,5.15);c.lineTo(.5,4.3);c.lineTo(-.5,4.3);c.closePath();c.fill();
 // 테일 패드
 c.fillStyle='rgba(10,30,46,.5)';c.beginPath();c.roundRect(-.72,-5.35,1.44,1.05,.4);c.fill();
 c.restore();
 // ─ 다리 ─
 c.strokeStyle=p.skin;c.lineWidth=1.05;c.lineCap='round';
 c.beginPath();c.moveTo(-1.0,-.3);c.quadraticCurveTo(-1.42,.5,-1.08,1.45+pose*.18);c.stroke();
 c.beginPath();c.moveTo(1.0,-.3);c.quadraticCurveTo(1.42,.5,1.08,1.45-pose*.18);c.stroke();
 c.fillStyle='#17324a';
 ellp(c,-1.1,1.72,.55,.34);c.fill();ellp(c,1.1,1.72,.55,.34);c.fill();
 c.fillStyle='rgba(255,255,255,.35)';ellp(c,-1.22,1.64,.22,.1);c.fill();ellp(c,.98,1.64,.22,.1);c.fill();
 // ─ 반바지 ─
 c.fillStyle=p.suit[1];rrp(c,-1.5,-1.02,3.0,1.8,.78);c.fill();
 c.strokeStyle='rgba(6,30,48,.55)';c.lineWidth=.24;c.stroke();
 c.fillStyle=p.accent;rrp(c,-1.5,-.2,3.0,.32,.16);c.fill();
 // ─ 상체(래시가드) ─
 const tg=c.createLinearGradient(-1.7,-3.4,1.7,-.5);tg.addColorStop(0,p.suit[0]);tg.addColorStop(1,p.suit[1]);
 c.fillStyle=tg;rrp(c,-1.62,-3.4,3.24,2.78,1.15);c.fill();
 c.strokeStyle='rgba(6,30,48,.62)';c.lineWidth=.26;c.stroke();
 c.fillStyle=p.accent;rrp(c,-.42,-3.05,.84,2.05,.42);c.fill();
 c.fillStyle='rgba(255,255,255,.32)';ellp(c,-.98,-2.62,.4,.7,-.25);c.fill();
 c.fillStyle='rgba(6,30,48,.2)';rrp(c,.55,-3.1,.9,2.2,.5);c.fill();
 // ─ 팔(균형 자세) ─
 const sw=Math.sin(t*5+seed)*(.42+(st.carve||0)*.8)+pose*1.1;
 const lh=[-3.55,-1.05+sw],rh=[3.55,-1.05-sw];
 c.strokeStyle=p.skin;c.lineWidth=1.02;
 c.beginPath();c.moveTo(-1.45,-2.72);c.quadraticCurveTo(-2.8,-2.2+sw*.4,lh[0],lh[1]);c.stroke();
 c.beginPath();c.moveTo(1.45,-2.72);c.quadraticCurveTo(2.8,-2.2-sw*.4,rh[0],rh[1]);c.stroke();
 c.fillStyle=p.skin;c.beginPath();c.arc(lh[0],lh[1],.56,0,TAU);c.fill();c.beginPath();c.arc(rh[0],rh[1],.56,0,TAU);c.fill();
 c.strokeStyle='rgba(120,70,40,.35)';c.lineWidth=.18;c.beginPath();c.arc(lh[0],lh[1],.56,0,TAU);c.stroke();c.beginPath();c.arc(rh[0],rh[1],.56,0,TAU);c.stroke();
 // ─ 머리 ─
 c.fillStyle=p.skin;c.beginPath();c.arc(0,-4.08,1.44,0,TAU);c.fill();
 c.strokeStyle='rgba(90,52,28,.5)';c.lineWidth=.2;c.stroke();
 // 귀(작게)
 c.fillStyle=p.skin;ellp(c,-1.4,-3.95,.3,.42);c.fill();ellp(c,1.4,-3.95,.3,.42);c.fill();
 // ─ 머리카락 6종 ─
 const hs=p.hairStyle|0;c.fillStyle=p.hair;
 const cap=()=>{c.beginPath();c.arc(0,-4.15,1.48,PI*.98,PI*2.02);c.quadraticCurveTo(0,-3.25,-1.45,-4.15);c.closePath();c.fill();};
 if(hs===0){cap();}
 else if(hs===1){ // 긴 머리
  c.beginPath();c.roundRect(-1.32,-4.7,2.64,3.45,1.25);c.fill();
  c.fillStyle='rgba(255,255,255,.16)';rrp(c,-.95,-4.2,.3,2.5,.15);c.fill();
 }
 else if(hs===2){ // 번머리
  cap();c.beginPath();c.arc(0,-5.68,.78,0,TAU);c.fill();
  c.strokeStyle=p.accent;c.lineWidth=.3;c.beginPath();c.arc(0,-5.0,1.0,PI*1.15,PI*1.85);c.stroke();
 }
 else if(hs===3){ // 뾰족 스파이크
  c.beginPath();c.arc(0,-4.15,1.42,PI,PI*2);c.fill();
  for(let k=-2;k<=2;k++){const a=-PI/2+k*.44;c.beginPath();c.moveTo(Math.cos(a-.22)*1.32,-4.15+Math.sin(a-.22)*1.32);c.lineTo(Math.cos(a)*2.1,-4.15+Math.sin(a)*2.1);c.lineTo(Math.cos(a+.22)*1.32,-4.15+Math.sin(a+.22)*1.32);c.closePath();c.fill();}
 }
 else if(hs===4){ // 캡모자
  c.fillStyle=p.accent;c.beginPath();c.arc(0,-4.2,1.5,PI*1.02,PI*1.98);c.closePath();c.fill();
  c.fillStyle='rgba(20,50,70,.78)';ellp(c,0,-3.22,1.42,.42);c.fill();
  c.fillStyle=p.hair;c.beginPath();c.arc(0,-4.7,.3,0,TAU);c.fill();
 }
 else { // 웨이브 컬
  for(let k=-2;k<=2;k++){c.beginPath();c.arc(k*.62,-4.55+Math.abs(k)*.26,.78,0,TAU);c.fill();}
  c.beginPath();c.arc(0,-4.2,1.2,PI,PI*2);c.fill();
 }
 // 하이라이트
 c.strokeStyle='rgba(255,255,255,.25)';c.lineWidth=.3;c.lineCap='round';c.beginPath();c.arc(-.2,-4.35,.95,PI*1.05,PI*1.48);c.stroke();
 // 선글라스(뒤통수 너머로 살짝 보이는 앞면) — 선명한 글린트
 if(p.glasses){
  c.fillStyle='#132539';c.beginPath();c.roundRect(-1.34,-3.18,2.68,.64,.3);c.fill();
  c.strokeStyle='rgba(190,240,255,.55)';c.lineWidth=.16;c.stroke();
  c.fillStyle='rgba(150,235,255,.82)';rrp(c,-1.14,-3.06,.74,.28,.13);c.fill();rrp(c,.4,-3.06,.74,.28,.13);c.fill();
 }
 // 악센트 머리띠(일부)
 if(st.band){c.fillStyle=st.band;rrp(c,-1.38,-4.55,2.76,.34,.17);c.fill();}
}

export class SurfStage{
 constructor(canvas,opts={}){
  this.canvas=canvas;this.ctx=canvas.getContext('2d');
  this.W=480;this.H=560;this.dpr=1;this.s=4;this.PY=120;this.ui=1;
  this.preset=opts.preset??loadSurfPreset();
  this.audio=opts.audio||new SurfAudio();
  this.fx={parts:[],pops:[],rings:[],shake:0,flash:0,flashColor:'#ff5c6c',lean:0,trail:0,trailT:0,spray:0,wakeAcc:0,hitStop:0,boostGlow:0};
  this.resize();
 }
 // ─ 크기: CSS 픽셀 기준 논리 W×H + DPR(최대 2) — ResizeObserver가 호출 ─
 resize(){
  const cv=this.canvas;if(!cv)return;
  const rect=cv.getBoundingClientRect();
  const cssW=Math.max(220,Math.round(rect.width||480));
  const cssH=Math.max(240,Math.round(rect.height||560));
  const dpr=Math.min(2,Math.max(1,(typeof window!=='undefined'&&window.devicePixelRatio)||1));
  const bw=Math.round(cssW*dpr),bh=Math.round(cssH*dpr);
  if(cv.width!==bw||cv.height!==bh){cv.width=bw;cv.height=bh;}
  this.W=cssW;this.H=cssH;this.dpr=dpr;
  // 1 화면 단위(px) — 세로 150단위·가로 112단위가 들어오도록. 데스크톱 와이드에서는 수평으로 더 넓게 보인다.
  let sc=Math.min(cssW/104,cssH/146);
  sc=Math.max(sc,cssW/250); // 보이는 월드 가로 폭 ≤ 250단위(월드 360의 약 70%)
  this.s=clamp(sc,2.6,7.5);
  this.PY=Math.round(cssH*.23);
  this.ui=clamp(this.s/4.2,.86,1.4);
 }
 setPreset(i){this.preset=((i%SURF_PRESETS.length)+SURF_PRESETS.length)%SURF_PRESETS.length;saveSurfPreset(this.preset);}
 resetFx(){const f=this.fx;f.parts.length=0;f.pops.length=0;f.rings.length=0;f.shake=0;f.flash=0;f.lean=0;f.trail=0;f.trailT=0;f.spray=0;f.wakeAcc=0;f.hitStop=0;f.boostGlow=0;}
 // ─ 월드→화면 좌표 ─
 sx(wx,game){return this.W/2+(wx-(game.camX+VIEW_HALF))*this.s;}
 sy(wz,game){return this.PY+(wz-game.distance)*this.s;}
 // ─ 파티클/링/팝업 ─
 addPart(x,y,vx,vy,life,size,color,alpha=1,grav=50,shape=0){if(this.fx.parts.length>260)return;this.fx.parts.push({x,y,vx,vy,life,max:life,size,color,alpha,grav,shape});}
 burst(x,y,n,colors,sMin,sMax,life,size,grav=40,shape=0){
  for(let i=0;i<n;i++){const a=Math.random()*TAU,sp=sMin+Math.random()*(sMax-sMin),col=colors[(Math.random()*colors.length)|0];this.addPart(x,y,Math.cos(a)*sp,Math.sin(a)*sp,life*(.6+Math.random()*.6),size*(.55+Math.random()*.75),col,1,grav,Math.random()<.22?1:shape);}
 }
 ring(x,y,r0,r1,life,color,lw=3){this.fx.rings.push({x,y,r0,r1,life,max:life,color,lw});if(this.fx.rings.length>20)this.fx.rings.shift();}
 popup(text,x,y,color,size=15){this.fx.pops.push({text,x,y,life:1.05,max:1.05,color,size});if(this.fx.pops.length>24)this.fx.pops.shift();}
 shake(v){this.fx.shake=Math.max(this.fx.shake,v);}
 hitStop(sec){this.fx.hitStop=Math.max(this.fx.hitStop,sec);}
 updateFx(dt){
  if(!dt)return;
  const f=this.fx;
  if(f.shake>0)f.shake=Math.max(0,f.shake-dt*2.2);
  if(f.flash>0)f.flash=Math.max(0,f.flash-dt*3.0);
  if(f.boostGlow>0)f.boostGlow=Math.max(0,f.boostGlow-dt*2.5);
  for(let i=f.parts.length-1;i>=0;i--){const p=f.parts[i];p.life-=dt;if(p.life<=0){f.parts.splice(i,1);continue;}p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.grav*dt;p.vx*=(1-1.4*dt);}
  for(let i=f.rings.length-1;i>=0;i--){const r=f.rings[i];r.life-=dt;if(r.life<=0){f.rings.splice(i,1);continue;}}
  for(let i=f.pops.length-1;i>=0;i--){const p=f.pops[i];p.life-=dt;if(p.life<=0){f.pops.splice(i,1);continue;}p.y-=36*dt;}
 }
 // ─ 이벤트 → 연출 + 효과음 ────────────────────────────────────────────────────
 onEvent(ev,game){
  const fx=this.fx;
  const ex=ev.x!==undefined?ev.x:game.x, ez=ev.z!==undefined?ev.z:game.distance;
  const sx=this.sx(ex,game), sy=this.sy(ez,game);
  const A=(n)=>this.audio.play(n);
  switch(ev.type){
   case 'pickup':
    if(ev.kind==='shell'){
     this.burst(sx,sy,8,['#fff3c4','#ffe27a','#ffffff'],30*this.ui,100*this.ui,.45,3.2*this.ui,30);
     this.ring(sx,sy,4*this.ui,26*this.ui,.35,'rgba(255,240,170,.9)',2.4);
     this.popup(ev.combo>=2?`콤보 ×${ev.combo}  +${ev.gain}`:`+${ev.gain}`,sx,sy-12*this.ui,ev.combo>=2?'#ffe27a':'#fff7d6',ev.combo>=2?16:14);
     A(ev.combo>=2?'combo':'shell');
    }else if(ev.kind==='boost'){
     this.burst(sx,sy,10,['#ffe27a','#fff8d0','#ffb02e'],30*this.ui,110*this.ui,.5,3.4*this.ui,10);
     this.popup('⚡ 부스트 충전',sx,sy-12*this.ui,'#ffe27a',14);
     A('boostpick');
    }else if(ev.kind==='boostmax'){this.popup('+'+ev.gain+' (부스트 가득)',sx,sy-12*this.ui,'#ffe27a',13);A('boostpick');}
    else if(ev.kind==='heart'){
     if(ev.heal){this.burst(sx,sy,10,['#ff8fb3','#ffd0de','#ffffff'],28*this.ui,100*this.ui,.55,3.4*this.ui,-20);this.popup('♥ 체력 +1',sx,sy-12*this.ui,'#ffb3c8',15);A('heart');}
     else{this.popup('+'+ev.gain,sx,sy-12*this.ui,'#ffb3c8',14);A('shell');}
    }else if(ev.kind==='ramp')this.popup('+'+ev.gain,sx,sy-12*this.ui,'#bff5ff',13);
    break;
   case 'jump':
    this.burst(sx,sy,14,['#ffffff','#bff5ff','#7fe6ff'],40*this.ui,160*this.ui,.55,3.6*this.ui,50);
    this.ring(sx,sy+6*this.ui,6*this.ui,44*this.ui,.4,'rgba(220,250,255,.95)',3.2);
    this.popup('점프!',sx,sy-20*this.ui,'#c9f8ff',17);
    this.shake(.2);A('jump');
    break;
   case 'whirl':
    this.burst(sx,sy,20,['#cfe8ff','#8fd4ff','#ffffff'],40*this.ui,170*this.ui,.6,3.6*this.ui,20);
    this.popup('소용돌이!',sx,sy-16*this.ui,'#d6ecff',16);
    this.shake(.45);fx.flash=Math.max(fx.flash,.25);fx.flashColor='#3aa6ff';A('whirl');
    break;
   case 'hit':
    this.burst(sx,sy,22,['#ffffff','#ffd36a','#ff7a89'],50*this.ui,200*this.ui,.6,4.2*this.ui,120);
    this.ring(sx,sy,8*this.ui,58*this.ui,.45,'rgba(255,190,200,.95)',4);
    this.popup('-1 ♥',sx,sy-20*this.ui,'#ff9aa5',18);
    this.shake(.75);fx.flash=Math.max(fx.flash,.55);fx.flashColor='#ff5c6c';this.hitStop(.08);A('hit');
    break;
   case 'dodge':
    for(let i=0;i<5;i++)this.addPart(sx+(Math.random()-.5)*16,sy+(Math.random()-.5)*10,(Math.random()-.5)*40,-20-Math.random()*30,.4,2.6*this.ui,'#ffffff',.8,60,0);
    A('dodge');
    break;
   case 'booststart':
    this.burst(sx,sy,18,['#ffe27a','#fff8d0','#ffd35c'],40*this.ui,170*this.ui,.55,3.6*this.ui,10);
    this.ring(sx,sy,10*this.ui,70*this.ui,.45,'rgba(255,230,130,.95)',4);
    this.popup('⚡ 부스트!',sx,this.PY-8*this.ui,'#ffe27a',19);
    this.shake(.22);fx.boostGlow=1;A('boost');
    break;
   case 'gatepass':
    this.burst(sx,sy,16,['#fff3c4','#ffe27a','#9ff5c0','#ffffff'],30*this.ui,150*this.ui,.6,3.6*this.ui,20);
    this.ring(sx,sy,10*this.ui,50*this.ui,.4,'rgba(160,255,200,.9)',3);
    this.popup(ev.streak>1?`연속 ${ev.streak}!  +${ev.gain}`:`게이트 통과 +${ev.gain}`,sx,sy-14*this.ui,'#fff3c4',ev.streak>=3?17:15);
    A('gate');
    break;
   case 'gatemiss':
    this.popup('게이트 놓침',sx,sy-12*this.ui,'#c6d4e0',14);
    this.shake(.14);A('gatemiss');
    break;
   case 'nearmiss':{
    const side=ev.side||1;
    for(let i=0;i<7;i++)this.addPart(sx+sx/this.W*0+side*(8+i*2)*this.ui,sy+(Math.random()-.5)*14,(Math.random()-.5)*30,-30-Math.random()*40,.5,2.6*this.ui,'#ffffff',.85,40,0);
    this.ring(sx,sy,6*this.ui,34*this.ui,.32,'rgba(255,255,255,.85)',2.2);
    this.popup('아슬아슬! +1',sx,sy-16*this.ui,'#b9f6ff',14);
    A('nearmiss');
    break;
   }
  }
 }
 // ─ 매 프레임 ambient 파티클(카빙 스프레이·부스트 불꽃·웨이크 물보라) ──────────
 frame(dt,game){
  if(!dt||game.state!=='playing')return;
  const fx=this.fx,ui=this.ui,s=this.s;
  const px=this.sx(game.x,game),py=this.PY;
  const hf=Math.abs(game.heading)/game.headingMax;
  // 카빙/급회전: 회전 바깥쪽으로 흰 물보라 스프레이
  if(hf>.12){
   const side=-Math.sign(game.heading);
   fx.spray+=dt*(28+95*hf);
   while(fx.spray>=1){
    fx.spray-=1;
    const back=(2.2+Math.random()*2.2)*s,f=Math.random();
    this.addPart(px+side*(1.6+f*1.1)*s,py+(back-2)*s+ (Math.random()-.5)*1.4*s,
      side*(60+150*hf*f)*(1+Math.random()*.5)+game.lateral*.25,-(60+130*f)*s/4*(1+Math.random()*.6),
     .32+Math.random()*.26,(2.2+Math.random()*2.4)*ui,Math.random()<.4?'#dffcff':'#ffffff',.92,180,Math.random()<.3?2:0);
   }
  }
  // 보드 꼬리 잔물보라
  fx.wakeAcc+=dt*(game.speed>10?18:0);
  while(fx.wakeAcc>=1){
   fx.wakeAcc-=1;
   const sd=Math.random()<.5?-1:1;
   this.addPart(px+sd*(.9+Math.random()*1.6)*s,py+(2.4+Math.random()*1.4)*s,sd*(14+26*Math.random()),-(8+20*Math.random())*s*.4,.3+Math.random()*.22,(1.8+Math.random()*1.8)*ui,'#ffffff',.6,90,0);
  }
  // 부스트: 황금/시안 불꽃이 뒤로 흐른다
  if(game.boostTime>0){
   fx.trailT+=dt;
   if(fx.trailT>=.016){
    fx.trailT=0;
    const n=2;
    for(let i=0;i<n;i++){
     const sd=Math.random()<.5?-1:1;
     this.addPart(px+sd*(1.3+Math.random()*1.6)*s,py+(1.5+Math.random()*2.2)*s,sd*(10+30*Math.random()),(20+80*Math.random())*s*.4,.34+Math.random()*.26,(2+Math.random()*2.6)*ui,Math.random()<.45?'#fff3a8':'#8ff0ff',.95,0,Math.random()<.35?3:0);
    }
   }
  }
 }
 landing(x,y){
  x=x??this.W/2;y=y??(this.PY+5*this.ui);
  this.burst(x,y,18,['#ffffff','#d6f8ff','#9fe9ff'],40*this.ui,170*this.ui,.52,3.5*this.ui,130);
  this.ring(x,y,6*this.ui,52*this.ui,.45,'rgba(235,255,255,.95)',3.4);
  for(const sgn of [-1,1])this.addPart(x+sgn*11*this.ui,y-3,sgn*80,-46,.5,3.2*this.ui,'#ffffff',.92,170,1);
  this.shake(.24);this.audio.play('land');
 }

 // ═══════════════════════════════════════════════════════════════════════════
 // 바다 — 멀티 레이어 수면
 // ═══════════════════════════════════════════════════════════════════════════
 drawSea(game,t){
  const c=this.ctx,{W,H,s,PY}=this;
  const bg=c.createLinearGradient(0,0,0,H);
  bg.addColorStop(0,'#0a58ad');bg.addColorStop(.16,'#0b7fc6');bg.addColorStop(.4,'#11aad0');bg.addColorStop(.66,'#1bd0bd');bg.addColorStop(.86,'#18b3c9');bg.addColorStop(1,'#1084c2');
  c.fillStyle=bg;c.fillRect(0,0,W,H);
  const d=game.distance,center=game.camX+VIEW_HALF;
  // 심해 음영 패치 — 크고 은은한 짙은 물결 덩어리
  for(let i=0;i<18;i++){
   const wx=(i*137.5+23)%360;
   const span=230;let dz=((i*67.3-d*.9)%span+span)%span-45;
   const x=this.sx(wx,game),y=PY+dz*s;
   if(x<-140||x>W+140||y<-160||y>H+160)continue;
   const rx=(15+(i%4)*6)*s,ry=rx*.52;
   const g=c.createRadialGradient(x,y,rx*.1,x,y,rx);
   g.addColorStop(0,'rgba(4,58,120,.26)');g.addColorStop(.6,'rgba(4,70,130,.12)');g.addColorStop(1,'rgba(4,70,130,0)');
   c.fillStyle=g;ellp(c,x,y,rx,ry);c.fill();
  }
  // 수면 아래 산호·해초 실루엣
  c.save();
  for(let i=0;i<12;i++){
   const wx=(i*97.1+41)%360;
   const span=210;let dz=((i*83.7-d*.85)%span+span)%span-40;
   const x=this.sx(wx,game),y=PY+dz*s;
   if(x<-90||x>W+90||y<-110||y>H+110)continue;
   const k=s*(.8+.25*(i%3));
   c.fillStyle='rgba(6,84,118,.34)';
   ellp(c,x,y,3.2*k,1.5*k);c.fill();
   c.beginPath();
   for(let b=-1;b<=1;b++){
    const bx=x+b*1.9*k,sway=Math.sin(t*.8+i+b)*.5*k;
    c.moveTo(bx-.55*k,y+.2*k);c.quadraticCurveTo(bx-.8*k+sway,y-1.6*k,bx+sway,y-(2.6+Math.abs(b)*-.4)*k);c.quadraticCurveTo(bx+.8*k+sway,y-1.6*k,bx+.55*k,y+.2*k);c.closePath();
   }
   c.fill();
   c.fillStyle='rgba(10,108,138,.26)';ellp(c,x,y,4.4*k,2.0*k);c.fill();
  }
  c.restore();
  this.drawWaves(game,t);
  this.drawSparkles(game,t);
 }
 drawWaves(game,t){
  const c=this.ctx,{W,H,s,PY}=this;
  const d=game.distance,center=game.camX+VIEW_HALF;
  const per=27;
  const ahead=(H-PY)/s;
  const n0=Math.floor((d-50)/per),n1=Math.floor((d+ahead+14)/per);
  const step=Math.max(16,W/40);
  c.lineCap='round';c.lineJoin='round';
  for(let n=n0;n<=n1;n++){
   const wz=n*per+((n&1)?9.5:0);
   const yb=PY+(wz-d)*s;
   if(yb<-40||yb>H+40)continue;
   for(const [off,strength] of [[0,1],[-4.2,.6]]){
    const pts=[];
    for(let x=-step;x<=W+step;x+=step){
     const wx=center+(x-W/2)/s;
     const amp=(1.15+.8*Math.sin(wx*.09+n*1.3))*s;
     const yy=yb+off*s+Math.sin(wx*.19+n*1.7+t*.75)*amp*.6+Math.sin(wx*.068-t*.5+n*.7)*amp*.55;
     pts.push([x,yy]);
    }
    // 가로 방향 알파 변조(한 번의 스트로크로 물결 머리의 밝고 어두운 구간을 만든다)
    const g=c.createLinearGradient(0,0,W,0);
    for(let k=0;k<=10;k++){const wv=.5+.5*Math.sin(k*.95+n*1.9+t*.4+off*.3);g.addColorStop(k/10,`rgba(232,255,250,${((.08+.42*wv)*strength).toFixed(3)})`);}
    c.strokeStyle=g;c.lineWidth=(2.5+ (off===0?0:.6))*s*.62;
    c.beginPath();smoothPath(c,pts);c.stroke();
    // 부드러운 아래 그림자
    const g2=c.createLinearGradient(0,0,W,0);
    for(let k=0;k<=10;k++){const wv=.5+.5*Math.sin(k*.95+n*1.9+t*.4+.9);g2.addColorStop(k/10,`rgba(4,60,110,${((.05+.13*wv)*strength).toFixed(3)})`);}
    c.strokeStyle=g2;c.lineWidth=6*s*.62;c.beginPath();smoothPath(c,pts,4.5*s*.4);c.stroke();
    // 크레스트(둥근 흰 파도 머리) — 물결 마루에 둥근 캡
    if(off===0){
     for(let i=2;i<pts.length-2;i++){
      const [x,y]=pts[i];
      if(!(y<pts[i-1][1]&&y<=pts[i+1][1]))continue;
      const wx=center+(x-W/2)/s,wv=.5+.5*Math.sin(wx*.05+n*1.1+t*.33);
      if(wv<.4)continue;
      const len=(4+4.5*wv)*s*.6,al=(.3*wv).toFixed(3);
      c.fillStyle=`rgba(255,255,255,${al})`;
      ellp(c,x,y-1.0*s*.4,len,len*.27);c.fill();
      c.fillStyle=`rgba(214,250,250,${(+al*.62).toFixed(3)})`;
      ellp(c,x-len*.22,y-len*.16,len*.62,len*.15);c.fill();
     }
    }
   }
  }
 }
 drawSparkles(game,t){
  const c=this.ctx,{W,H,s,PY}=this;
  const camL=game.camX,camR=camL+100;
  const t0=Math.floor(camL/100),t1=Math.floor(camR/100);
  for(let tile=t0;tile<=t1;tile++){
   for(let i=0;i<12;i++){
    const gid=tile*12+i,sd=gid*127.31;
    const wx=tile*100+(Math.sin(sd*1.7)*.5+.5)*100;
    if(wx<camL-4||wx>camR+4)continue;
    const x=this.sx(wx,game);
    const sp=.5+.35*(Math.sin(sd*2.1)*.5+.5);
    let y=((Math.cos(sd*2.3)*.5+.5)*(H+80)-game.distance*s*sp*.22)%(H+80);if(y<0)y+=H+80;y-=40;
    const tw=Math.max(0,Math.sin(t*2.4+x*.05+i*1.87));
    const a=tw*tw*.72*(.35+.65*(Math.sin(sd)*.5+.5));
    if(a<.05)continue;
    const r=(4+5*(.5+.5*Math.sin(sd*3.1)))*s/4.2;
    c.fillStyle=`rgba(255,255,236,${a.toFixed(3)})`;
    // 다이아몬드 반짝임
    c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r*.42,y);c.lineTo(x,y+r);c.lineTo(x-r*.42,y);c.closePath();c.fill();
    c.strokeStyle=`rgba(255,255,240,${(a*.7).toFixed(3)})`;c.lineWidth=1.2;
    c.beginPath();c.moveTo(x-r*1.5,y);c.lineTo(x+r*1.5,y);c.moveTo(x,y-r*1.3);c.lineTo(x,y+r*1.3);c.stroke();
   }
  }
 }
 // 수면 물결 링 + 거품 호 — 모든 오브젝트 공용
 ripple(x,y,r,t,seed,strength=1){
  const c=this.ctx;
  for(let k=0;k<2;k++){
   const ph=((t*.55+seed*.137+k*.5)%1),rr=r*(1+ph*.5),al=(1-ph)*(.5-k*.12)*strength;
   c.strokeStyle=`rgba(255,255,255,${al.toFixed(3)})`;c.lineWidth=(2.6-k*.9)*(.9+ph*.5);
   ellp(c,x,y+rr*.16,rr,rr*.56);c.stroke();
  }
 }
 foamArcs(x,y,rx,ry,t,seed,alpha=.8,count=3){
  const c=this.ctx;c.lineCap='round';
  for(let k=0;k<count;k++){
   const a0=t*.6+seed+k*TAU/count;
   c.strokeStyle=`rgba(255,255,255,${(alpha*(.55+.45*Math.sin(a0*1.3+seed))).toFixed(3)})`;c.lineWidth=Math.max(1.6,rx*.1);
   c.beginPath();c.ellipse(x,y,a0>0?rx:rx,ry,0,a0,a0+.85);c.stroke();
  }
 }
 shadow(x,y,rx,ry,alpha=.34){const c=this.ctx;c.fillStyle=`rgba(3,26,50,${alpha})`;ellp(c,x+rx*.09,y+ry*.34,rx,ry);c.fill();}
 // ═══════════════════════════════════════════════════════════════════════════
 // 해변 출발 구역 — 모래사장 + 나무 부두(Pier) + 파라솔 + 출렁이는 해변 파도
 // ═══════════════════════════════════════════════════════════════════════════
 drawBeach(game,t){
  const c=this.ctx,{W,H,s,PY}=this,d=game.distance;
  if(d>78)return;
  const center=game.camX+VIEW_HALF;
  const shoreZ=(wx)=>1.6+2.2*Math.sin(wx*.16+t*1.25)+1.05*Math.sin(wx*.37-t*1.9);
  const yShoreAt=(wx)=>PY+(shoreZ(wx)-d)*s;
  const yC=yShoreAt(center);
  if(yC<-70)return;
  const fade=clamp((78-d)/22,0,1);
  const step=Math.max(12,W/44);
  const pts=[];for(let x=-step;x<=W+step*2;x+=step){const wx=center+(x-W/2)/s;pts.push([x,PY+(shoreZ(wx)-d)*s]);}
  c.save();
  c.globalAlpha=Math.min(1,fade+.15);
  // 1) 모래사장 채우기 (화면 위쪽 = 뒤쪽 해변)
  const sg=c.createLinearGradient(0,Math.min(0,yC-90*s/4),0,yC);
  sg.addColorStop(0,'#fff5d6');sg.addColorStop(.1,'#fbe6ad');sg.addColorStop(.7,'#f7d58e');sg.addColorStop(1,'#eec278');
  c.fillStyle=sg;
  c.beginPath();c.moveTo(-step,-60);c.lineTo(W+step,-60);c.lineTo(W+step,pts[pts.length-1][1]);
  for(let i=pts.length-1;i>=0;i--)c.lineTo(pts[i][0],pts[i][1]);
  c.closePath();c.fill();
  // 모래 결(은은한 물결 줄무늬)
  c.strokeStyle='rgba(212,166,96,.22)';c.lineWidth=Math.max(1,s*.35);
  for(let k=1;k<=3;k++){
   c.beginPath();for(let i=0;i<pts.length;i+=2){const x=pts[i][0],y=pts[i][1]-k*7.5*s*.42+Math.sin(x*.03+k*2+t*.6)*s*.5;i===0?c.moveTo(x,y):c.lineTo(x,y);}c.stroke();
  }
  // 2) 젖은 모래(짙은 띠)
  c.strokeStyle='rgba(196,140,74,.5)';c.lineWidth=9*s*.42;c.lineJoin='round';c.beginPath();smoothPath(c,pts,-3*s*.42);c.stroke();
  // 3) 얕은 청록 물 (해변 → 바다로 갈수록 사라짐)
  const wg=c.createLinearGradient(0,yC,0,yC+17*s);
  wg.addColorStop(0,'rgba(168,252,236,.6)');wg.addColorStop(.5,'rgba(86,224,215,.34)');wg.addColorStop(1,'rgba(60,208,204,0)');
  c.fillStyle=wg;
  c.beginPath();c.moveTo(pts[0][0],pts[0][1]);
  for(const pt of pts)c.lineTo(pt[0],pt[1]);
  for(let i=pts.length-1;i>=0;i--)c.lineTo(pts[i][0],pts[i][1]+17*s);
  c.closePath();c.fill();
  // 4) 흰 해변 파도(출렁이는 거품) — 굵은 거품선 + 점선 물결
  c.lineCap='round';c.lineJoin='round';
  c.strokeStyle='rgba(255,255,255,.92)';c.lineWidth=5.6*s*.42;c.beginPath();smoothPath(c,pts);c.stroke();
  c.strokeStyle='rgba(255,255,255,.42)';c.lineWidth=4*s*.42;c.setLineDash([14*s*.42,12*s*.42]);c.lineDashOffset=-t*34;c.beginPath();smoothPath(c,pts,2.4*s);c.stroke();c.setLineDash([]);
  // 거품 뭉게구름(생동감)
  for(let i=1;i<pts.length;i+=2){
   const [x,y]=pts[i],wv=Math.sin(x*.045+t*1.8+i)*.5+.5;
   if(wv<.45)continue;
   c.fillStyle=`rgba(255,255,255,${(.55*wv).toFixed(2)})`;ellp(c,x,y+1.4*s,5.2*s*.42,2.6*s*.42);c.fill();
  }
  // 5) 모래 위 조개껍질·자갈 디테일(월드 고정)
  for(let i=0;i<44;i++){
   const wx=(i*83.7+11)%360,wz=-3.5-((i*17.3)%42);
   const x=this.sx(wx,game),y=this.sy(wz,game);
   if(y<yShoreAt(wx)-3*s||y<-10)continue;
   if(x<-10||x>W+10)continue;
   const k=(i%3)+1;
   c.fillStyle=i%4===0?'rgba(255,170,150,.75)':'rgba(214,170,104,.6)';
   ellp(c,x,y,1.5*s*.5*k,1.0*s*.5*k,(i%5)*.4);c.fill();
  }
  // 6) 해변 소품(뒤→앞 순서로 그린다)
  const props=[
   {k:'palm',wx:118,wz:-13.5,r:9.5,seed:1.1,lean:.1},
   {k:'palm',wx:252,wz:-14.5,r:8.5,seed:2.6,lean:-.12},
   {k:'parasol',wx:138,wz:-10.5,c1:'#ff5c6c',c2:'#ffffff',r:6.4},
   {k:'parasol',wx:226,wz:-11.5,c1:'#22b5dc',c2:'#ffffff',r:6.0},
   {k:'towels',wx:158,wz:-6.2},
   {k:'parasol',wx:203,wz:-15,c1:'#ffd84d',c2:'#ff7b3a',r:6.8},
   {k:'rack',wx:210,wz:-3.6},
   {k:'bucket',wx:146,wz:-3.2},
   {k:'parasol',wx:112,wz:-7,c1:'#8b6bff',c2:'#ffffff',r:5.8},
  ].sort((a,b)=>a.wz-b.wz);
  for(const p of props){
   const x=this.sx(p.wx,game),y=this.sy(p.wz,game);
   if(x<-80||x>W+80)continue;
   const ysh=yShoreAt(p.wx);
   if(p.wz<0&&y>ysh+2*s)continue; // 물에 잠기면 생략
   if(p.k==='palm')this.drawPalm(x,y,p.r*s,t,p.seed,{lean:p.lean});
   else if(p.k==='parasol')this.drawParasol(x,y,p.r*s,t,p.c1,p.c2,6.4*s);
   else if(p.k==='towels')this.drawTowels(x,y,s);
   else if(p.k==='rack')this.drawBoardRack(x,y,s,t);
   else if(p.k==='bucket')this.drawBucket(x,y,s);
  }
  // 7) 나무 부두(Pier) — 모래에서 바다로 뻗어 나가고, 서퍼가 이 끝에서 바다로 미끄러져 출발
  this.drawPier(game,t);
  c.restore();
 }
 drawParasol(x,y,r,t,c1,c2,poleH){
  const c=this.ctx;
  const sw=Math.sin(t*1.2+x*.02)*r*.035;
  c.fillStyle='rgba(70,52,26,.22)';ellp(c,x+r*.55,y+r*.42,r*1.12,r*.42);c.fill();
  const tx=x+sw,ty=y-poleH;
  c.lineCap='round';
  c.strokeStyle=OUT_SOFT;c.lineWidth=r*.16;c.beginPath();c.moveTo(x,y);c.lineTo(tx,ty);c.stroke();
  c.strokeStyle='#f6f1e4';c.lineWidth=r*.1;c.beginPath();c.moveTo(x,y);c.lineTo(tx,ty);c.stroke();
  c.strokeStyle='rgba(120,100,70,.45)';c.lineWidth=r*.03;c.beginPath();c.moveTo(x+r*.03,y);c.lineTo(tx+r*.03,ty);c.stroke();
  // 돔 캔버스
  c.save();c.beginPath();c.ellipse(tx,ty,r,r*.66,0,PI,TAU);c.closePath();c.clip();
  c.fillStyle=c2;c.fillRect(tx-r,ty-r,tx*0+2*r,r);
  c.fillStyle=c1;
  for(let i=0;i<6;i+=2){
   const a0=PI+i*PI/6,a1=PI+(i+1)*PI/6;
   c.beginPath();c.moveTo(tx,ty);c.ellipse(tx,ty,r,r*.66,0,a0,a1);c.closePath();c.fill();
  }
  c.fillStyle='rgba(255,255,255,.28)';ellp(c,tx-r*.35,ty-r*.3,r*.5,r*.2,-.35);c.fill();
  c.restore();
  // 외곽선 + 스캘럽 아래 테두리
  c.strokeStyle=OUT;c.lineWidth=r*.09;c.lineJoin='round';
  c.beginPath();c.ellipse(tx,ty,r,r*.66,0,PI,TAU);c.stroke();
  c.beginPath();
  for(let i=0;i<6;i++){const xa=tx-r+ (2*r)*i/6,xb=tx-r+(2*r)*(i+1)/6;c.moveTo(xa,ty);c.quadraticCurveTo((xa+xb)/2,ty+r*.2,xb,ty);}
  c.stroke();
  // 꼭지
  c.fillStyle='#ffe27a';c.beginPath();c.arc(tx,ty-r*.05,r*.11,0,TAU);c.fill();
  c.strokeStyle=OUT_SOFT;c.lineWidth=r*.05;c.stroke();
 }
 drawTowels(x,y,s){
  const c=this.ctx;
  for(const [dx,rot,c1,c2] of [[-1.6,-.14,'#ff7b9c','#ffffff'],[1.9,.12,'#39c7e0','#ffe27a']]){
   c.save();c.translate(x+dx*s,y);c.rotate(rot);
   c.fillStyle='rgba(70,52,26,.2)';rrp(c,-3.2*s+.6*s,-2.4*s+.8*s,6.4*s,4.8*s,1.1*s);c.fill();
   c.fillStyle=c1;rrp(c,-3.2*s,-2.4*s,6.4*s,4.8*s,1.1*s);c.fill();
   c.fillStyle=c2;c.fillRect(-3.0*s,-.6*s,6.0*s,.9*s);c.fillRect(-3.0*s,1.2*s,6.0*s,.5*s);
   c.strokeStyle=OUT_SOFT;c.lineWidth=Math.max(1,s*.28);c.beginPath();c.roundRect(-3.2*s,-2.4*s,6.4*s,4.8*s,1.1*s);c.stroke();
   c.restore();
  }
 }
 drawBoardRack(x,y,s,t){
  const c=this.ctx;
  c.fillStyle='rgba(70,52,26,.22)';ellp(c,x+1.2*s,y+1.0*s,5.5*s,1.9*s);c.fill();
  const cols=[SURF_PRESETS[1],SURF_PRESETS[2],SURF_PRESETS[3],SURF_PRESETS[4]];
  cols.forEach((p,i)=>{
   const bx=x+(i-1.5)*2.2*s,by=y+(i%2)*.5*s,rot=(i-1.5)*.11+Math.sin(t*1.1+i)*.02;
   c.save();c.translate(bx,by);c.rotate(rot);
   const g=c.createLinearGradient(-1.2*s,-3*s,1.2*s,3*s);g.addColorStop(0,p.board[0]);g.addColorStop(1,p.board[1]);
   c.fillStyle=g;c.beginPath();c.moveTo(0,-4.4*s);c.bezierCurveTo(1.2*s,-3.2*s,1.35*s,-.4*s,1.15*s,2.2*s);c.bezierCurveTo(.95*s,3.6*s,.4*s,4.0*s,0,4.05*s);c.bezierCurveTo(-.4*s,4.0*s,-.95*s,3.6*s,-1.15*s,2.2*s);c.bezierCurveTo(-1.35*s,-.4*s,-1.2*s,-3.2*s,0,-4.4*s);c.closePath();c.fill();
   c.strokeStyle=OUT;c.lineWidth=Math.max(1.2,s*.3);c.stroke();
   c.fillStyle=p.stripe;c.fillRect(-.22*s,-4.4*s,.44*s,8.4*s);
   c.fillStyle='rgba(255,255,255,.35)';ellp(c,-.5*s,1.2*s,.26*s,1.6*s,-.08);c.fill();
   c.restore();
  });
 }
 drawBucket(x,y,s){
  const c=this.ctx;
  c.fillStyle='rgba(70,52,26,.22)';ellp(c,x+.8*s,y+.4*s,2.0*s,.8*s);c.fill();
  c.fillStyle='#ff5c7a';c.beginPath();c.moveTo(x-1.5*s,y-1.6*s);c.lineTo(x+1.5*s,y-1.6*s);c.lineTo(x+1.1*s,y+.3*s);c.lineTo(x-1.1*s,y+.3*s);c.closePath();c.fill();
  c.strokeStyle=OUT_SOFT;c.lineWidth=Math.max(1,s*.28);c.stroke();
  c.fillStyle='#ffe27a';c.fillRect(-1.3*s,-.9*s,2.6*s,.34*s);
  c.strokeStyle='#1d9fbe';c.lineWidth=Math.max(1,s*.28);c.beginPath();c.arc(x,y-1.6*s,1.25*s,PI*1.05,PI*1.95);c.stroke();
  // 작은 모래성 옆에
  c.fillStyle='#e8c076';c.beginPath();c.moveTo(x+1.6*s,y+.3*s);c.lineTo(x+2.0*s,y-1.3*s);c.lineTo(x+2.4*s,y+.3*s);c.closePath();c.fill();c.fillRect(x+3.9*s-1.4*s,y-.9*s,2.1*s,1.2*s);
  c.fillStyle='#f7d894';c.fillRect(x+2.5*s,y-1.8*s,.5*s,.7*s);
  c.fillStyle='#ff7b9c';c.beginPath();c.moveTo(x+3.0*s,y-1.8*s);c.lineTo(x+3.75*s,y-1.6*s);c.lineTo(x+3.0*s,y-1.35*s);c.closePath();c.fill();
 }
 drawPalm(x,baseY,r,t,seed,opts={}){
  const c=this.ctx;
  const sway=Math.sin(t*1.45+seed)*r*.07;
  const topX=x+sway+(opts.lean||0)*r,topY=baseY-r*2.05;
  // 그림자
  c.fillStyle='rgba(70,70,40,.2)';ellp(c,x+r*.85,baseY+r*.1,r*1.0,r*.3,.15);c.fill();
  // 줄기(셀 2톤)
  c.lineCap='round';
  const trunk=(dx,dy,lw,col)=>{c.strokeStyle=col;c.lineWidth=lw;c.beginPath();c.moveTo(x+dx,baseY+dy);c.quadraticCurveTo(x-r*.24+dx+sway*.4,baseY-r*1.05+dy,topX+dx,topY+dy);c.stroke();};
  trunk(0,0,r*.36,OUT);trunk(0,0,r*.25,'#9a6330');trunk(-r*.05,-r*.02,r*.09,'#d39a5c');trunk(r*.08,r*.02,r*.06,'rgba(70,40,16,.4)');
  c.strokeStyle='rgba(80,44,16,.6)';c.lineWidth=Math.max(1,r*.045);
  for(let k=1;k<=4;k++){
   const f=k/5,qx=(1-f)*(1-f)*x+2*f*(1-f)*(x-r*.24+sway*.4)+f*f*topX,qy=(1-f)*(1-f)*baseY+2*f*(1-f)*(baseY-r*1.05)+f*f*topY;
   const dxq=sway*.4,qdx=(topX-x)*.9;
   c.beginPath();c.moveTo(qx-r*.13,qy-r*.01);c.lineTo(qx+r*.13,qy+r*.04);c.stroke();
  }
  // 잎 7장(잎맥 있는 두 겹)
  for(let i=0;i<7;i++){
   const ang=-PI*.96+i*(PI*.92/6)+Math.sin(t*1.7+seed+i*.4)*.1,len=r*(.95+.16*Math.sin(i*2.1+seed));
   const ex=topX+Math.cos(ang)*len,ey=topY+Math.sin(ang)*len*.7+len*.24;
   const cx=topX+Math.cos(ang)*len*.55,cy=topY+Math.sin(ang)*len*.38-len*.2;
   const nx=-Math.sin(ang),ny=Math.cos(ang),bulge=len*.24;
   // 어두운 아래잎
   c.fillStyle=i%2?'#187a4a':'#136c44';
   c.beginPath();c.moveTo(topX,topY);c.quadraticCurveTo(cx+nx*bulge,cy+ny*bulge,ex,ey);c.quadraticCurveTo(cx-nx*bulge*.85,cy-ny*bulge*.85,topX,topY);c.closePath();c.fill();
   c.strokeStyle=OUT_SOFT;c.lineWidth=Math.max(1,r*.05);c.stroke();
   // 밝은 윗면
   c.fillStyle=i%2?'#35b86c':'#2aa75f';
   c.beginPath();c.moveTo(topX,topY);c.quadraticCurveTo(cx+nx*bulge*.6,cy+ny*bulge*.6,ex*.94+topX*.06,ey*.94+topY*.06);c.quadraticCurveTo(cx,cy,topX,topY);c.closePath();c.fill();
   // 잎맥
   c.strokeStyle='rgba(210,255,190,.55)';c.lineWidth=Math.max(1,r*.045);c.beginPath();c.moveTo(topX,topY);c.quadraticCurveTo(cx,cy,ex,ey);c.stroke();
   // 작은 잎맥 가지
   c.lineWidth=Math.max(.8,r*.03);c.strokeStyle='rgba(210,255,190,.35)';
   for(let k=1;k<=3;k++){const f=k/4,px=(1-f)*(1-f)*topX+2*f*(1-f)*cx+f*f*ex,py=(1-f)*(1-f)*topY+2*f*(1-f)*cy+f*f*ey;c.beginPath();c.moveTo(px,py);c.lineTo(px+nx*bulge*.35*(1-f)+Math.cos(ang)*len*.1,py+ny*bulge*.35*(1-f)+Math.sin(ang)*len*.07);c.stroke();}
  }
  // 코코넛 2개
  for(const [dx,dy,rr] of [[-.17,.24,.15],[.15,.27,.135]]){
   c.fillStyle='#6b3f1d';c.beginPath();c.arc(topX+dx*r,topY+dy*r,r*rr,0,TAU);c.fill();
   c.strokeStyle=OUT_SOFT;c.lineWidth=Math.max(1,r*.05);c.stroke();
   c.fillStyle='rgba(255,210,150,.45)';c.beginPath();c.arc(topX+dx*r-r*.04,topY+dy*r-r*.04,r*rr*.4,0,TAU);c.fill();
  }
 }
 drawPier(game,t){
  const c=this.ctx,{W,H,s}=this;
  const X0=166,X1=194,ZA=-22,ZB=9.5;
  const xl=this.sx(X0,game),xr=this.sx(X1,game);
  if(xr<-30||xl>W+30)return;
  const yTop=this.sy(ZA,game),yBot=this.sy(ZB,game);
  if(yBot<-40||yTop>H+40)return;
  const w=xr-xl;
  // 물 밑 그림자
  c.fillStyle='rgba(4,30,55,.24)';c.beginPath();c.roundRect(xl+4*s*.45,yTop+2*s*.45,w,yBot-yTop,3*s*.5);c.fill();
  // 데크 기본
  const dg=c.createLinearGradient(xl,0,xr,0);dg.addColorStop(0,'#a8743e');dg.addColorStop(.28,'#d8a66a');dg.addColorStop(.62,'#c9955a');dg.addColorStop(1,'#96653a');
  c.fillStyle=dg;c.fillRect(xl,yTop,w,yBot-yTop);
  // 널판(2.1단위 간격) — 이음새 + 하이라이트
  for(let z=ZA;z<=ZB;z+=2.1){
   const y=this.sy(z,game);
   c.fillStyle='rgba(64,36,16,.55)';c.fillRect(xl,y,w,Math.max(1,s*.22));
   c.fillStyle='rgba(255,230,180,.2)';c.fillRect(xl,y+Math.max(1,s*.22),w,Math.max(1,s*.12));
   // 못 머리
   c.fillStyle='rgba(40,24,10,.55)';
   for(const fx of [.12,.88]){c.beginPath();c.arc(xl+w*fx,y+s*.95,Math.max(.9,s*.13),0,TAU);c.fill();}
  }
  // 양옆 빔
  c.fillStyle='#7d5027';c.fillRect(xl-1.5*s*.45,yTop,1.5*s*.45,yBot-yTop);c.fillRect(xr,yTop,1.5*s*.45,yBot-yTop);
  c.fillStyle='rgba(255,220,160,.25)';c.fillRect(xl-1.5*s*.45,yTop,Math.max(1,s*.1),yBot-yTop);
  // 말뚝(Deck 가장자리 위 둥근 기둥 머리 + 물속 기둥)
  for(const [px,pw] of [[xl,xr]]){
   for(let z=ZA+3;z<ZB;z+=5.5){
    const y=this.sy(z,game);
    // 물속 기둥(바깥쪽으로 살짝)
    const o=px===xl?-1.5*s*.45:1.5*s*.45;
    c.fillStyle='#5e3b1c';c.beginPath();c.roundRect(px+(px===xl?-o*1.4:0),y-s*.3,Math.abs(o)*1.4,s*2.4,s*.5);c.fill();
    // 물보라 링
    c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=Math.max(1.2,s*.24);c.beginPath();c.ellipse(px,(px===xl?-o*1.4:0)+ (px===xl?0:Math.abs(o)*1.4)+y+s*2.0,s*1.5,s*.6,0,0,TAU);c.stroke();
    // 기둥 머리
    c.fillStyle='#6b4222';c.beginPath();c.arc(px,y,s*.72,0,TAU);c.fill();
    c.strokeStyle=OUT_SOFT;c.lineWidth=Math.max(1,s*.2);c.stroke();
    c.fillStyle='rgba(255,220,160,.5)';c.beginPath();c.arc(px-s*.2,y-s*.2,s*.26,0,TAU);c.fill();
   }
  }
  // 부두 끝단 마감(바다 쪽 둥근 널판 + 말뚝)
  {
   const yEnd=this.sy(ZB,game),k2=s*.45;
   c.fillStyle='#c9955a';c.beginPath();c.roundRect(xl-2*k2,yEnd-1.5*k2,w+4*k2,3*k2,1.5*k2);c.fill();
   c.strokeStyle=OUT_SOFT;c.lineWidth=Math.max(1.2,k2*1.2);c.stroke();
   c.fillStyle='#7d5027';for(const fx2 of [.05,.95]){c.beginPath();c.arc(xl+w*fx2,yEnd,k2*1.5,0,TAU);c.fill();}
  }
  // 출발 표지판(부두 위, z=-4) — 작은 나무 팻말
  {
   const y=this.sy(-9.5,game),cx=this.sx(170.5,game),k=s*.45;
   if(y>-60&&y<H+60){
    c.fillStyle='#5e3b1c';c.fillRect(cx-1.2*k,y-13*k,2.4*k,13*k);
    c.fillStyle='#f7d58e';c.beginPath();c.roundRect(cx-15*k,y-25*k,30*k,13*k,2.5*k);c.fill();
    c.strokeStyle=OUT;c.lineWidth=Math.max(1.2,k*1.4);c.stroke();
    c.fillStyle='#7a4a1d';c.font=`800 ${8.5*k}px system-ui,sans-serif`;c.textAlign='center';c.textBaseline='middle';
    c.fillText('START',cx,y-18.5*k);
    c.textAlign='left';c.textBaseline='alphabetic';
   }
  }
  // 부두 끝(바다 쪽) 구조대 튜브
  {
   const y=this.sy(ZB-1.5,game),cx=this.sx(180,game);
   if(y>-30&&y<H+30){
    c.strokeStyle='rgba(255,255,255,.8)';c.lineWidth=Math.max(2,s*.8);c.beginPath();c.arc(cx,y,s*1.7,0,TAU);c.stroke();
    for(let k=0;k<4;k++){const a=k*PI/2+.4;c.strokeStyle='#ff5c5c';c.lineWidth=Math.max(2,s*.82);c.beginPath();c.arc(cx,y,s*1.7,a,a+.55);c.stroke();}
   }
  }
 }
 // 월드 양 끝의 모래 해안선 (동적 스케일·카메라 중심 좌표)
 drawWorldEdges(game,t){
  const c=this.ctx,{W,H,s}=this;
  const leftX=this.sx(4,game);
  if(leftX>-4){
   const g=c.createLinearGradient(leftX,0,leftX+6*s,0);
   g.addColorStop(0,'#f7e2b2');g.addColorStop(.6,'#efd39a');g.addColorStop(1,'#e3bd7a');
   c.fillStyle=g;c.fillRect(0,0,Math.max(0,leftX),H);
   const wg=c.createLinearGradient(leftX,0,leftX+6*s,0);
   wg.addColorStop(0,'rgba(190,252,238,.8)');wg.addColorStop(.5,'rgba(96,226,214,.4)');wg.addColorStop(1,'rgba(80,215,200,0)');
   c.fillStyle=wg;c.fillRect(Math.max(0,leftX),0,Math.max(0,6*s+8),H);
   for(const [dpt,lw,al] of [[1.2,3.2,.92],[4.6,2.2,.4]]){
    c.beginPath();
    for(let y=-12;y<=H+12;y+=14){
     const dpt2=dpt+Math.sin(y*.045+t*1.5)*1.1+Math.sin(y*.11-t*2.2)*.6;
     const x=this.sx(4+dpt2+2.4,game);
     if(y===-12)c.moveTo(x,y);else c.lineTo(x,y);
    }
    c.lineJoin='round';c.lineCap='round';c.strokeStyle=`rgba(255,255,255,${al})`;c.lineWidth=lw*s*.42;c.stroke();
   }
   this.drawOuterBeach(-1,game,t);
  }
  const rightX=this.sx(356,game);
  if(rightX<W+4){
   const g=c.createLinearGradient(rightX,0,rightX-6*s,0);
   g.addColorStop(0,'#f7e2b2');g.addColorStop(.6,'#efd39a');g.addColorStop(1,'#e3bd7a');
   c.fillStyle=g;c.fillRect(Math.min(W,rightX),0,Math.max(0,W-rightX),H);
   const wg=c.createLinearGradient(rightX,0,rightX-6*s,0);
   wg.addColorStop(0,'rgba(190,252,238,.8)');wg.addColorStop(.5,'rgba(96,226,214,.4)');wg.addColorStop(1,'rgba(80,215,200,0)');
   c.fillStyle=wg;c.fillRect(Math.max(0,rightX-6*s-8),0,Math.max(0,6*s+8),H);
   for(const [dpt,lw,al] of [[1.2,3.2,.92],[4.6,2.2,.4]]){
    c.beginPath();
    for(let y=-12;y<=H+12;y+=14){
     const dpt2=dpt+Math.sin(y*.045+t*1.5+.8)*1.1+Math.sin(y*.11-t*2.1)*.6;
     const x=this.sx(356-dpt2-2.4,game);
     if(y===-12)c.moveTo(x,y);else c.lineTo(x,y);
    }
    c.lineJoin='round';c.lineCap='round';c.strokeStyle=`rgba(255,255,255,${al})`;c.lineWidth=lw*s*.42;c.stroke();
   }
   this.drawOuterBeach(1,game,t);
  }
 }
 drawOuterBeach(side,game,t){
  const c=this.ctx,{W,H,s}=this;
  const edgeX=side>0?356:4;
  // 모래 결
  c.strokeStyle='rgba(206,160,96,.3)';c.lineWidth=Math.max(1,s*.3);
  for(let k=0;k<7;k++){
   const x=this.sx(edgeX+side*(5+k*6.5),game);if(x<-20||x>W+20)continue;
   c.beginPath();
   for(let y=-10;y<=H+10;y+=26){const xx=x+Math.sin(y*.045+k*1.7+t*.4)*s*1.3,yy=y+Math.sin(y*.03+k)*s*.5;if(y===-10)c.moveTo(xx,yy);else c.lineTo(xx,yy);}
   c.stroke();
  }
  // 바깥 모래밭 소품(팜·파라솔·타월) — 월드 좌표 반복 배치
  const cols=[['#ff5c6c','#ffffff'],['#22b5dc','#ffffff'],['#ffd84d','#ff7b3a'],['#8b6bff','#ffffff'],['#2ee6a6','#ffffff']];
  const baseZ=Math.floor((game.distance-56)/44)*44;
  for(let k=0;k<6;k++){
   const wz=baseZ+k*44+14;
   for(let col=0;col<6;col++){
    const seed=k*17+col*31;
    const wx=edgeX+side*(12+col*16+((seed*7)%9));
    const x=this.sx(wx,game);if(x<-70||x>W+70)continue;
    const y=this.sy(wz+(seed*5)%15,game);if(y<-70||y>H+70)continue;
    const kind=seed%5;
    if(kind===0||kind===1)this.drawPalm(x,y,(6.2+(seed%4))*s*.82,t,seed*.7,{lean:side*(.04+.05*((seed%3)-1))});
    else if(kind===2||kind===3){const cc=cols[seed%cols.length];this.drawParasol(x,y,(5.4+(seed%3))*s*.86,t,cc[0],cc[1],5.4*s);this.drawTowels(x+s*3.2,y+s*1.7,s);}
    else{this.drawPalm(x,y,(5.4+(seed%3))*s*.82,t,seed*.5,{lean:side*.07});this.drawParasol(x+side*3.4*s,y+s*2.2,t,5.0*s,cols[(seed+2)%cols.length][0],'#ffffff',4.6*s);}
   }
  }
 }
 // 결승 아치 (완주 모드) — 화면을 가로지르는 넓은 체커 라인 + 양끝 FINISH 아치
 drawFinish(game,t){
  if(game.mode!=='classic')return;
  const c=this.ctx,{W,H,s}=this;const y=this.sy(game.goal,game);
  if(y<-210*s/4.2||y>H+150*s/4.2)return;
  const k=s/4.4;
  const cell=5,leftW=game.camX+VIEW_HALF-W/(2*s),rightW=game.camX+VIEW_HALF+W/(2*s);
  const c0=Math.floor(leftW/cell),c1=Math.ceil(rightW/cell);
  // 체커 라인
  c.fillStyle='rgba(255,255,255,.12)';c.fillRect(0,y-7*k,W,14*k);
  for(let row=0;row<2;row++)for(let cc=c0;cc<c1;cc++){
   c.fillStyle=(cc+row)%2?'#ffffff':'#132434';
   const x=this.sx(cc*cell,game);
   c.fillRect(x,y-7*k+row*7*k,cell*s+.5,7*k);
  }
  // 월드 결승 부표(48단위마다) — 흰/파랑 줄무늬 입체 부표
  for(let bx=24;bx<360;bx+=48){
   const px=this.sx(bx,game);if(px<-30||px>W+30)continue;
   const by=y+Math.sin(t*2.4+bx)*1.5*k;
   this.shadow(px,by+3*k,12*k,6*k,.3);
   ellp(c,px,by+6*k,15*k,8*k);c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=2.4*k;c.stroke();
   c.fillStyle='#ffffff';c.beginPath();c.arc(px,by,13*k,0,TAU);c.fill();
   c.strokeStyle=OUT;c.lineWidth=2*k;c.stroke();
   c.fillStyle='#1a86c8';c.beginPath();c.arc(px,by,9*k,0,TAU);c.fill();
   c.fillStyle='#ffd35c';c.beginPath();c.arc(px,by,3.4*k,0,TAU);c.fill();
   c.fillStyle='rgba(255,255,255,.7)';ellp(c,px-3.5*k,by-4*k,3.2*k,2*k,-.5);c.fill();
  }
  // 양끝 아치 기둥 + 체커 배너 + 화환
  const ay=y-92*k;
  for(const side of [-1,1]){
   const bx=side<0?18*k:W-18*k;
   c.strokeStyle=OUT;c.lineWidth=8*k;c.lineCap='round';c.beginPath();c.moveTo(bx,ay+10*k);c.lineTo(bx,y-2*k);c.stroke();
   c.strokeStyle='#b07a3c';c.lineWidth=5.4*k;c.beginPath();c.moveTo(bx,ay+10*k);c.lineTo(bx,y-2*k);c.stroke();
   c.strokeStyle='rgba(255,220,160,.5)';c.lineWidth=1.4*k;c.beginPath();c.moveTo(bx-1.2*k,ay+10*k);c.lineTo(bx-1.2*k,y-2*k);c.stroke();
   // 기둥 위 둥근 장식
   c.fillStyle='#ffd35c';c.beginPath();c.arc(bx,ay-2*k,6*k,0,TAU);c.fill();c.strokeStyle=OUT;c.lineWidth=1.8*k;c.stroke();
   // 체커 배너
   const fw=42*k,fh=28*k,fx0=bx+(side<0?2*k:-2*k-fw),fy0=ay+2*k;
   c.save();c.shadowColor='rgba(4,24,40,.35)';c.shadowBlur=6*k;c.shadowOffsetY=3*k;
   c.fillStyle='#fff';c.fillRect(fx0,fy0,fw,fh);c.restore();
   for(let r=0;r<4;r++)for(let q=0;q<5;q++){
    if((r+q)%2===0)continue;
    c.fillStyle='#12212f';c.fillRect(fx0+q*fw/5+Math.sin(t*3+q*.6+r)*1.1*k,fy0+r*fh/4,fw/5+.5,fh/4+.5);
   }
   c.strokeStyle=OUT;c.lineWidth=2*k;c.strokeRect(fx0,fy0,fw,fh);
  }
  // 화환(깃발 줄)
  c.strokeStyle='rgba(255,255,255,.9)';c.lineWidth=2.4*k;c.beginPath();c.moveTo(18*k,ay+4*k);c.quadraticCurveTo(W/2,ay+30*k,W-18*k,ay+4*k);c.stroke();
  const flags=Math.max(12,Math.round(W/(34*k)));
  for(let i=0;i<=flags;i++){
   const f=i/flags,bx=18*k+(W-36*k)*f,by2=(1-f)*(1-f)*ay+2*f*(1-f)*(ay+30*k)+f*f*ay+4*k;
   c.fillStyle=i%2?'#ff5c5c':'#ffd35c';c.beginPath();c.moveTo(bx-7*k,by2);c.lineTo(bx+7*k,by2);c.lineTo(bx,by2+13*k);c.closePath();c.fill();
   c.strokeStyle=OUT_SOFT;c.lineWidth=1*k;c.stroke();
  }
  // FINISH 텍스트
  c.textAlign='center';c.textBaseline='middle';
  c.font=`900 ${19*k}px system-ui,"Apple SD Gothic Neo",sans-serif`;
  c.lineWidth=5*k;c.strokeStyle='rgba(5,30,50,.8)';c.strokeText('FINISH · 1,500m',W/2,ay+10*k);
  c.fillStyle='#fff7d0';c.fillText('FINISH · 1,500m',W/2,ay+10*k);
  c.textAlign='left';c.textBaseline='alphabetic';
 }
 // 지그재그 게이트 — 좌우 해상 삼각 깃발 부표 + 수면 위 가이드 띠
 drawGates(game,t){
  const c=this.ctx,{W,H,s}=this;
  for(const o of game.objects){
   if(o.type!=='gate')continue;
   const y=this.sy(o.z,game);if(y<-90*s/4.2||y>H+80*s/4.2)continue;
   const cx=this.sx(o.x,game),half=o.r*s,passed=o.done;
   if(cx+half<-60||cx-half>W+60)continue;
   // 수면 위 은은한 가이드 띠
   const grd=c.createLinearGradient(cx-half,0,cx+half,0);
   const a0=passed?.1:.26;
   grd.addColorStop(0,'rgba(255,244,170,0)');grd.addColorStop(.5,`rgba(255,244,170,${a0})`);grd.addColorStop(1,'rgba(255,244,170,0)');
   c.fillStyle=grd;c.fillRect(cx-half,y-20*s*.42,half*2,40*s*.42);
   // 물결 점선 가이드
   c.strokeStyle=passed?'rgba(160,255,200,.72)':'rgba(255,255,255,.8)';c.lineWidth=2.4*s*.42;c.setLineDash([7*s*.42,7*s*.42]);c.lineDashOffset=-t*26;
   c.beginPath();c.moveTo(cx-half+6*s*.42,y);c.lineTo(cx+half-6*s*.42,y);c.stroke();c.setLineDash([]);
   // 양끝 해상 부표 + 삼각 깃발
   const colors=passed?['#7ff0a8','#d8ffe4']:['#ff7a3d','#ffd35c'];
   for(const side of [-1,1]){
    const fx=cx+side*half,sway=Math.sin(t*4+o.z*.3+side)*3.4*s*.42;
    const k=s*.42;
    // 물결 링 + 그림자
    c.strokeStyle='rgba(255,255,255,.6)';c.lineWidth=2.2*k;ellp(c,fx,y+5*k,9*k,4.5*k);c.stroke();
    c.fillStyle='rgba(4,30,50,.3)';ellp(c,fx+1.5*k,y+5*k,7*k,3.6*k);c.fill();
    // 부표 몸통(빨강/흰 줄무늬 콘)
    c.fillStyle='#f7fbff';c.beginPath();c.moveTo(fx-6.4*k,y+4*k);c.lineTo(fx+6.4*k,y+4*k);c.lineTo(fx+3.4*k,y-5*k);c.lineTo(fx-3.4*k,y-5*k);c.closePath();c.fill();
    c.fillStyle=colors[0];c.beginPath();c.moveTo(fx-5.7*k,y+1.2*k);c.lineTo(fx+5.7*k,y+1.2*k);c.lineTo(fx+4.6*k,y-1.8*k);c.lineTo(fx-4.6*k,y-1.8*k);c.closePath();c.fill();
    c.strokeStyle=OUT;c.lineWidth=1.7*k;c.beginPath();c.moveTo(fx-6.4*k,y+4*k);c.lineTo(fx-3.4*k,y-5*k);c.lineTo(fx+3.4*k,y-5*k);c.lineTo(fx+6.4*k,y+4*k);c.closePath();c.stroke();
    // 깃대
    c.strokeStyle=OUT;c.lineWidth=3.4*k;c.lineCap='round';c.beginPath();c.moveTo(fx,y-4*k);c.lineTo(fx+sway*.4,y-48*k);c.stroke();
    c.strokeStyle='#fff';c.lineWidth=2*k;c.beginPath();c.moveTo(fx,y-4*k);c.lineTo(fx+sway*.4,y-48*k);c.stroke();
    // 삼각 깃발
    c.fillStyle=side<0?colors[0]:colors[1];
    c.beginPath();c.moveTo(fx+sway*.4,y-47*k);
    c.quadraticCurveTo(fx+side*18*k+sway,y-44*k,fx+side*27*k+sway,y-34*k+Math.sin(t*5+o.z)*2*k);
    c.quadraticCurveTo(fx+side*14*k+sway,y-29*k,fx+sway*.4,y-26*k);c.closePath();c.fill();
    c.strokeStyle=OUT;c.lineWidth=1.5*k;c.stroke();
    c.fillStyle='rgba(255,255,255,.55)';c.beginPath();c.moveTo(fx+sway*.4,y-41*k);c.lineTo(fx+side*17*k+sway,y-39*k);c.lineTo(fx+side*16*k+sway,y-35*k);c.lineTo(fx+sway*.4,y-36*k);c.closePath();c.fill();
    // 부표 위 작은 램프
    c.fillStyle='#fff3a0';c.beginPath();c.arc(fx,y-6*k,2.2*k,0,TAU);c.fill();
   }
  }
 }
 // ═══════════════════════════════════════════════════════════════════════════
 // 수면 오브젝트 — 셀 셰이딩 + 입체 그림자 + 물결 링
 // ═══════════════════════════════════════════════════════════════════════════
 drawObjects(game,t){
  const c=this.ctx,{W,H,s}=this;
  const list=game.objects.filter(o=>o.type!=='gate');
  list.sort((a,b)=>b.z-a.z); // 먼 것(아래)부터 그려 가까운 것(위)이 위에 오게
  for(const o of list){
   const y=this.sy(o.z,game);if(y<-30*s||y>H+20*s)continue;
   const x=this.sx(o.x,game);if(x<-34*s||x>W+34*s)continue;
   const r=o.r*s;
   switch(o.type){
    case 'reef':this.drawReef(x,y,r,o,t);break;
    case 'buoy':this.drawBuoy(x,y,r,o,t);break;
    case 'island':this.drawIsland(x,y,r,o,t);break;
    case 'log':this.drawLog(x,y,r,o,t);break;
    case 'surfer':this.drawNpcSurfer(x,y,o,t,game);break;
    case 'boat':this.drawBoat(x,y,r,o,t);break;
    case 'whirlpool':this.drawWhirl(x,y,r,o,t);break;
    case 'shell':this.drawShell(x,y,r,o,t);break;
    case 'ramp':this.drawRamp(x,y,r,o,t);break;
    case 'boost':this.drawBoostItem(x,y,r,o,t);break;
    case 'heart':this.drawHeart(x,y,r,o,t);break;
   }
  }
 }
 drawIsland(x,y,r,o,t){
  const c=this.ctx,seed=o.seed||0;
  this.ripple(x,y+r*.1,r*1.34,t,seed,.8);
  const pool=c.createRadialGradient(x,y,r*.2,x,y,r*1.66);
  pool.addColorStop(0,'rgba(160,252,234,.92)');pool.addColorStop(.5,'rgba(62,220,208,.62)');pool.addColorStop(.82,'rgba(40,190,200,.28)');pool.addColorStop(1,'rgba(40,190,200,0)');
  c.fillStyle=pool;ellp(c,x,y,r*1.66,r*1.04);c.fill();
  this.foamArcs(x,y,r*1.3,r*.8,t,seed,.9,4);
  this.shadow(x,y+r*.08,r*1.0,r*.62,.42);
  // 모래 언덕 3톤
  c.fillStyle='#d9a55c';ellp(c,x,y+r*.05,r,r*.64);c.fill();
  c.strokeStyle=OUT;c.lineWidth=Math.max(1.6,r*.075);c.stroke();
  c.fillStyle='#f3cf89';ellp(c,x-r*.03,y-r*.07,r*.91,r*.55);c.fill();
  c.fillStyle='#ffe9b3';ellp(c,x-r*.12,y-r*.19,r*.67,r*.34);c.fill();
  c.strokeStyle='rgba(255,252,224,.8)';c.lineWidth=Math.max(1,r*.055);c.beginPath();c.ellipse(x-r*.1,y-r*.11,r*.78,r*.45,0,PI*1.08,PI*1.72);c.stroke();
  // 작은 바위 2개
  const rock=(rx,ry,rr,col)=>{
   c.fillStyle=col;c.beginPath();c.moveTo(rx-rr,ry+rr*.5);c.lineTo(rx-rr*.55,ry-rr*.6);c.lineTo(rx+rr*.35,ry-rr*.8);c.lineTo(rx+rr,ry+rr*.2);c.lineTo(rx+rr*.5,ry+rr*.55);c.closePath();c.fill();
   c.strokeStyle=OUT_SOFT;c.lineWidth=Math.max(1,r*.035);c.stroke();
   c.fillStyle='rgba(255,255,255,.32)';c.beginPath();c.moveTo(rx-rr*.5,ry-rr*.5);c.lineTo(rx+rr*.3,ry-rr*.7);c.lineTo(rx+rr*.15,ry-rr*.2);c.lineTo(rx-rr*.4,ry-rr*.05);c.closePath();c.fill();
  };
  rock(x-r*.62,y+r*.16,r*.2,'#8fa5a2');rock(x+r*.62,y+r*.12,r*.14,'#7f9a99');
  // 풀 숱
  c.strokeStyle='#2f9c5c';c.lineWidth=Math.max(1.2,r*.055);c.lineCap='round';
  for(const [gx,gy,kk] of [[-.42,.02,.9],[.36,-.02,.8],[.06,-.3,.7]]){
   for(let b=-1;b<=1;b++){c.beginPath();c.moveTo(x+gx*r,y+gy*r);c.quadraticCurveTo(x+gx*r+b*r*.08,y+gy*r-r*.14,x+gx*r+b*r*.17,y+gy*r-r*.26*kk);c.stroke();}
  }
  // 야자수(바람 흔들림)
  this.drawPalm(x+Math.sin(seed)*r*.14,y+r*.02,r*.84,t,seed,{lean:Math.cos(seed)*.08});
 }
 drawReef(x,y,r,o,t){
  const c=this.ctx,seed=(o.z||0)*.37;
  this.ripple(x,y+r*.1,r*1.36,t,seed,.7);
  this.shadow(x,y,r*.98,r*.56,.38);
  this.foamArcs(x,y+r*.18,r*1.16,r*.62,t,seed,.85,3);
  const poly=(pts,fill)=>{c.beginPath();pts.forEach(([px,py],i)=>{if(i===0)c.moveTo(x+px*r,y+py*r);else c.lineTo(x+px*r,y+py*r);});c.closePath();c.fillStyle=fill;c.fill();};
  // 밑면(어두운 3톤)
  poly([[-.96,.28],[-.66,-.5],[-.08,-.96],[.52,-.72],[.98,-.12],[.74,.42],[.1,.54]],'#5f7c84');
  // 왼쪽 윗면 하이라이트
  poly([[-.66,-.5],[-.08,-.96],[.3,-.42],[-.26,-.1]],'#aec1b8');
  poly([[-.08,-.96],[.52,-.72],[.3,-.42]],'#cdd9cf');
  // 오른쪽 면 중간톤
  poly([[.3,-.42],[.52,-.72],[.98,-.12],[.56,.16]],'#88a39d');
  // 아래 어두운 면
  poly([[-.26,-.1],[.3,-.42],[.56,.16],[.74,.42],[.1,.54],[-.5,.42]],'#3d5a66');
  // 외곽선
  c.beginPath();[[-.96,.28],[-.66,-.5],[-.08,-.96],[.52,-.72],[.98,-.12],[.74,.42],[.1,.54]].forEach(([px,py],i)=>{if(i===0)c.moveTo(x+px*r,y+py*r);else c.lineTo(x+px*r,y+py*r);});c.closePath();
  c.strokeStyle=OUT;c.lineWidth=Math.max(1.6,r*.09);c.lineJoin='round';c.stroke();
  // 균열
  c.strokeStyle='rgba(10,40,55,.5)';c.lineWidth=Math.max(1,r*.045);c.beginPath();c.moveTo(x-.06*r,y-.9*r);c.lineTo(x+.08*r,y-.5*r);c.lineTo(x-.1*r,y-.16*r);c.stroke();
  // 이끼
  for(const [mx,my,mr] of [[-.34,.12,.16],[.34,.02,.11],[-.02,-.62,.08],[.5,.3,.08]]){
   c.fillStyle='rgba(86,182,110,.9)';ellp(c,x+mx*r,y+my*r,mr*r,mr*r*.7);c.fill();
   c.fillStyle='rgba(170,236,160,.75)';ellp(c,x+mx*r-mr*r*.2,y+my*r-mr*r*.25,mr*r*.45,mr*r*.3);c.fill();
  }
  // 물보라 방울
  for(let k=0;k<4;k++){
   const a=t*1.8+k*1.7+seed,rr=r*(1.12+.1*Math.sin(a));
   c.fillStyle=`rgba(255,255,255,${(.55+.3*Math.sin(a*2)).toFixed(2)})`;
   c.beginPath();c.arc(x+Math.cos(a)*rr,y+Math.sin(a)*rr*.58,r*.09,0,TAU);c.fill();
  }
 }
 drawBuoy(x,y,r,o,t){
  const c=this.ctx,ph=o.phase||(o.z*.7);
  this.ripple(x,y+r*.24,r*1.22,t,ph,.8);
  const bob=Math.sin(t*2.3+ph)*r*.14,tilt=Math.sin(t*1.9+ph)*.15;
  this.shadow(x,y+r*.2,r*.88,r*.42,.34);
  c.save();c.translate(x,y+bob);
  // 물에 잠긴 밑동
  c.fillStyle='#0d3350';ellp(c,0,r*.44,r*.78,r*.3);c.fill();
  c.rotate(tilt);
  const body=()=>{c.beginPath();c.moveTo(-r*.64,r*.44);c.quadraticCurveTo(-r*.3,r*.52,0,r*.52);c.quadraticCurveTo(r*.3,r*.52,r*.64,r*.44);c.lineTo(r*.33,-r*.58);c.quadraticCurveTo(0,-r*.68,-r*.33,-r*.58);c.closePath();};
  const bg=c.createLinearGradient(-r*.62,0,r*.62,0);bg.addColorStop(0,'#a81b2a');bg.addColorStop(.32,'#ff6258');bg.addColorStop(.62,'#ef3a40');bg.addColorStop(1,'#98141f');
  c.fillStyle=bg;body();c.fill();
  // 흰 줄무늬(클립)
  c.save();body();c.clip();
  c.fillStyle='#f7fbff';c.fillRect(-r,-r*.26,r*2,r*.42);c.fillRect(-r,r*.2,r*2,r*.18);
  c.fillStyle='rgba(255,255,255,.4)';c.fillRect(-r*.5,-r*.7,r*.24,r*1.4);
  c.fillStyle='rgba(60,0,12,.3)';c.fillRect(r*.26,-r*.7,r*.4,r*1.4);
  c.restore();
  c.strokeStyle=OUT;c.lineWidth=Math.max(1.6,r*.085);c.lineJoin='round';body();c.stroke();
  // 상단 캡 + 랜턴
  c.fillStyle='#1c3a55';c.beginPath();c.roundRect(-r*.32,-r*.94,r*.64,r*.36,r*.1);c.fill();c.strokeStyle=OUT;c.lineWidth=Math.max(1.2,r*.06);c.stroke();
  const blink=.5+.5*Math.sin(t*5.2+ph);
  const gl=c.createRadialGradient(0,-r*1.1,1,0,-r*1.1,r*.95);gl.addColorStop(0,`rgba(255,238,130,${(.5+.42*blink).toFixed(2)})`);gl.addColorStop(1,'rgba(255,224,90,0)');
  c.fillStyle=gl;c.beginPath();c.arc(0,-r*1.1,r*.95,0,TAU);c.fill();
  c.fillStyle=blink>.35?'#fff8b8':'#ffd54d';c.beginPath();c.arc(0,-r*1.08,r*.19,0,TAU);c.fill();c.strokeStyle='rgba(130,80,0,.65)';c.lineWidth=Math.max(1,r*.045);c.stroke();
  c.strokeStyle=OUT;c.lineWidth=r*.07;c.beginPath();c.arc(0,-r*1.3,r*.15,PI,TAU);c.stroke();
  c.restore();
 }
 drawLog(x,y,r,o,t){
  const c=this.ctx,rot=(o.rot||0)+Math.sin(t*1.4+(o.bob||0))*.06,bob=Math.sin(t*2+(o.bob||0))*r*.12;
  this.ripple(x,y+r*.18,r*1.7,t,o.bob||0,.62);
  this.shadow(x,y+bob,r*1.48,r*.44,.32);
  c.save();c.translate(x,y+bob);c.rotate(rot);
  const lg=c.createLinearGradient(0,-r*.46,0,r*.46);lg.addColorStop(0,'#c99258');lg.addColorStop(.45,'#9a683a');lg.addColorStop(1,'#5d3a1a');
  c.fillStyle=lg;c.beginPath();c.roundRect(-r*1.5,-r*.44,r*3.0,r*.88,r*.44);c.fill();
  c.strokeStyle=OUT;c.lineWidth=Math.max(1.5,r*.085);c.stroke();
  // 껍질 결
  c.strokeStyle='rgba(66,38,14,.6)';c.lineWidth=Math.max(1,r*.05);c.lineCap='round';
  for(const k of [-1.1,-.66,-.2,.28,.74]){c.beginPath();c.moveTo(r*k,-r*.3);c.quadraticCurveTo(r*(k+.12),0,r*(k+.05),r*.3);c.stroke();}
  c.strokeStyle='rgba(255,220,170,.5)';c.lineWidth=r*.085;c.beginPath();c.moveTo(-r*1.26,-r*.27);c.quadraticCurveTo(0,-r*.37,r*1.2,-r*.28);c.stroke();
  // 나이테 단면(오른쪽)
  c.fillStyle='#eed2a2';c.beginPath();c.ellipse(r*1.42,0,r*.22,r*.42,0,0,TAU);c.fill();
  c.strokeStyle=OUT;c.lineWidth=Math.max(1.3,r*.07);c.stroke();
  c.strokeStyle='#b68348';c.lineWidth=Math.max(1,r*.045);
  ellp(c,r*1.42,0,r*.155,r*.29);c.stroke();ellp(c,r*1.42,0,r*.085,r*.16);c.stroke();
  c.fillStyle='#8a5a2f';c.beginPath();c.arc(r*1.42,0,r*.03,0,TAU);c.fill();
  // 물자국
  c.fillStyle='rgba(20,84,116,.26)';c.beginPath();c.roundRect(-r*1.46,r*.16,r*2.92,r*.26,r*.13);c.fill();
  // 이끼
  for(const [mx,my,mr] of [[-.62,-.15,.14],[.26,-.23,.1],[-.1,.1,.08]]){
   c.fillStyle='rgba(86,182,110,.9)';ellp(c,r*mx,r*my,r*mr,r*mr*.7);c.fill();
   c.fillStyle='rgba(170,236,160,.7)';ellp(c,r*mx-r*mr*.2,r*my-r*mr*.25,r*mr*.45,r*mr*.3);c.fill();
  }
  c.restore();
 }
 drawWhirl(x,y,r,o,t){
  const c=this.ctx,spin=(o.spin||0)+t*2.4;
  this.ripple(x,y,r*1.1,t,o.spin||0,.45);
  const g=c.createRadialGradient(x,y,r*.08,x,y,r*1.34);
  g.addColorStop(0,'rgba(2,15,40,.97)');g.addColorStop(.28,'rgba(5,44,88,.92)');g.addColorStop(.58,'rgba(12,104,142,.66)');g.addColorStop(.84,'rgba(40,180,192,.34)');g.addColorStop(1,'rgba(90,220,215,0)');
  c.fillStyle=g;ellp(c,x,y,r*1.56,r*1.02);c.fill();
  // 소용돌이 나선 팔 5개(반투명 거품 리본)
  c.lineCap='round';
  for(let k=0;k<5;k++){
   const a0=spin+k*TAU/5;
   c.beginPath();
   for(let i=0;i<=16;i++){
    const f=i/16,ang=a0+f*3.2,rad=r*(.16+f*.98);
    const px=x+Math.cos(ang)*rad,py=y+Math.sin(ang)*rad*.68;
    if(i===0)c.moveTo(px,py);else c.lineTo(px,py);
   }
   c.strokeStyle=`rgba(214,248,255,${(k%2?.5:.36).toFixed(3)})`;c.lineWidth=r*.17;c.stroke();
   c.strokeStyle='rgba(255,255,255,.68)';c.lineWidth=r*.062;c.stroke();
   for(let j=2;j<=6;j++){
    const f=j/8,ang=a0+f*3.2,rad=r*(.16+f*.95),al=.55-.07*j;
    c.fillStyle=`rgba(240,255,255,${al.toFixed(2)})`;c.beginPath();c.arc(x+Math.cos(ang)*rad,y+Math.sin(ang)*rad*.68,Math.max(.8,r*.055),0,TAU);c.fill();
   }
  }
  // 흡입 입자(안쪽으로 빨려드는 거품)
  for(let i=0;i<10;i++){
   const ph=((t*.42+i*.1)%1),ang=spin*.8+i*.63+ph*3.6,rad=r*(1.3-ph*1.1),al=.8*(1-ph*.25);
   c.fillStyle=`rgba(232,252,255,${al.toFixed(2)})`;
   c.beginPath();c.arc(x+Math.cos(ang)*rad,y+Math.sin(ang)*rad*.68,Math.max(.8,r*.06*(1-ph*.4)),0,TAU);c.fill();
  }
  // 깊은 중심
  c.fillStyle='rgba(1,10,28,.97)';ellp(c,x,y,r*.22,r*.155);c.fill();
  c.strokeStyle='rgba(180,246,250,.7)';c.lineWidth=r*.055;ellp(c,x,y,r*.31,r*.21);c.stroke();
 }
 drawBoat(x,y,r,o,t){
  const c=this.ctx,dir=(o.vx||1)>=0?1:-1,ph=o.phase||0,bob=Math.sin(t*2.2+ph)*r*.1;
  // 항적 웨이크(V자 물보라) — 배 뒤쪽
  c.lineCap='round';
  for(const sd of [-1,1]){
   c.beginPath();c.moveTo(x-dir*r*.9,y+sd*r*.16);c.quadraticCurveTo(x-dir*r*1.9,y+sd*r*.44,x-dir*r*3.1,y+sd*r*1.06);
   c.strokeStyle='rgba(255,255,255,.5)';c.lineWidth=r*.18;c.stroke();
   c.strokeStyle='rgba(210,250,255,.4)';c.lineWidth=r*.065;c.stroke();
  }
  for(let k=1;k<=5;k++){
   const f=k/5;c.fillStyle=`rgba(255,255,255,${(.66-f*.44).toFixed(2)})`;
   c.beginPath();c.arc(x-dir*(r*.92+f*r*1.9),y+Math.sin(k*1.9+t*5+ph)*r*.18,r*(.22-f*.11),0,TAU);c.fill();
  }
  this.ripple(x,y,r*1.52,t,ph,.5);
  this.shadow(x,y+bob,r*1.34,r*.62,.36);
  c.save();c.translate(x,y+bob);c.rotate((dir>0?0:PI)+Math.sin(t*2.4+ph)*.045);
  const hull=()=>{c.beginPath();c.moveTo(r*1.55,0);c.quadraticCurveTo(r*.8,-r*.78,-r*.85,-r*.66);c.lineTo(-r*1.25,-r*.5);c.lineTo(-r*1.25,r*.5);c.lineTo(-r*.85,r*.66);c.quadraticCurveTo(r*.8,r*.78,r*1.55,0);c.closePath();};
  const hg=c.createLinearGradient(0,-r*.8,0,r*.8);hg.addColorStop(0,'#ffffff');hg.addColorStop(.45,'#eef3f7');hg.addColorStop(.72,'#c6d3dd');hg.addColorStop(1,'#8fa3b3');
  c.fillStyle=hg;hull();c.fill();
  c.save();hull();c.clip();
  c.fillStyle='#1b8fc4';c.fillRect(-r*1.3,r*.06,r*3,r*.34);
  c.fillStyle='rgba(255,255,255,.7)';c.fillRect(-r*1.3,r*.02,r*3,r*.07);
  c.fillStyle='rgba(20,60,90,.2)';c.beginPath();c.ellipse(0,r*.24,r*1.6,r*.7,0,0,TAU);c.fill();
  c.restore();
  c.strokeStyle=OUT;c.lineWidth=r*.16;c.lineJoin='round';hull();c.stroke();
  // 갑판
  c.fillStyle='#f6e7c8';c.beginPath();c.moveTo(r*1.05,0);c.quadraticCurveTo(r*.5,-r*.4,-r*.62,-r*.36);c.lineTo(-r*.62,r*.36);c.quadraticCurveTo(r*.5,r*.4,r*1.05,0);c.closePath();c.fill();
  c.strokeStyle='rgba(96,74,42,.42)';c.lineWidth=r*.05;c.stroke();
  // 선실
  c.fillStyle='#ffffff';c.beginPath();c.roundRect(-r*.56,-r*.31,r*.84,r*.62,r*.14);c.fill();
  c.strokeStyle=OUT;c.lineWidth=r*.12;c.stroke();
  // 유리창
  c.fillStyle='#5fd0f2';c.beginPath();c.roundRect(-r*.44,-r*.2,r*.25,r*.4,r*.06);c.fill();c.beginPath();c.roundRect(-r*.12,-r*.2,r*.25,r*.4,r*.06);c.fill();
  c.fillStyle='rgba(255,255,255,.72)';c.beginPath();c.roundRect(-r*.42,-r*.17,r*.075,r*.19,r*.03);c.fill();c.beginPath();c.roundRect(-r*.1,-r*.17,r*.075,r*.19,r*.03);c.fill();
  // 지붕
  c.fillStyle='#f8fbff';c.beginPath();c.roundRect(-r*.64,-r*.38,r*1.0,r*.13,r*.065);c.fill();c.strokeStyle=OUT;c.lineWidth=r*.06;c.stroke();
  // 마스트+깃발
  c.strokeStyle=OUT;c.lineWidth=r*.09;c.beginPath();c.moveTo(r*.08,-r*.36);c.lineTo(r*.08,-r*.68);c.stroke();
  c.fillStyle='#ff5c5c';c.beginPath();c.moveTo(r*.08,-r*.68);c.lineTo(r*.44,-r*.56+Math.sin(t*6)*r*.03);c.lineTo(r*.08,-r*.45);c.closePath();c.fill();
  // 앞유리
  c.fillStyle='#3a5570';c.beginPath();c.moveTo(r*.28,-r*.3);c.lineTo(r*.64,-r*.16);c.lineTo(r*.64,r*.16);c.lineTo(r*.28,r*.3);c.closePath();c.fill();
  c.strokeStyle='rgba(160,230,255,.65)';c.lineWidth=r*.05;c.stroke();
  // 후미 엔진 + 프로펠러 물보라
  c.fillStyle='#26384a';c.beginPath();c.roundRect(-r*1.36,-r*.17,r*.32,r*.34,r*.09);c.fill();
  c.strokeStyle=OUT;c.lineWidth=r*.06;c.stroke();
  c.strokeStyle='rgba(255,255,255,.8)';c.lineWidth=r*.08;c.beginPath();c.ellipse(-r*1.46,0,r*.1,r*.3,0,0,TAU);c.stroke();
  // 선수 물보라
  c.fillStyle='rgba(255,255,255,.9)';c.beginPath();c.arc(r*1.52,r*.1,r*.11,0,TAU);c.fill();c.beginPath();c.arc(r*1.36,r*.32,r*.085,0,TAU);c.fill();
  c.restore();
 }
 drawRamp(x,y,r,o,t){
  const c=this.ctx,pulse=1+Math.sin(t*4)*.04;
  const g0=c.createRadialGradient(x,y,2,x,y,r*1.9);g0.addColorStop(0,'rgba(140,240,255,.5)');g0.addColorStop(1,'rgba(140,240,255,0)');
  c.fillStyle=g0;c.beginPath();c.arc(x,y,r*1.9,0,TAU);c.fill();
  this.ripple(x,y+r*.34,r*1.22,t,o.z||0,.5);
  this.shadow(x,y+r*.22,r*1.14,r*.5,.3);
  c.save();c.translate(x,y);c.scale(pulse,pulse);
  // 3D 옆면(오른쪽)
  c.fillStyle='#0f5a8c';
  c.beginPath();c.moveTo(r*.95,-r*.62);c.lineTo(r*1.16,-r*.44);c.lineTo(r*1.16,r*.6);c.lineTo(r*.86,r*.78);c.lineTo(r*.58,r*.86);c.lineTo(r*.6,r*.2);c.closePath();c.fill();
  c.strokeStyle=OUT;c.lineWidth=r*.07;c.lineJoin='round';c.stroke();
  // 경사로 앞면
  const face=()=>{c.beginPath();c.moveTo(-r*1.32,r*.7);c.quadraticCurveTo(-r*1.02,-r*.1,-r*.4,-r*.78);c.quadraticCurveTo(0,-r*1.05,r*.4,-r*.78);c.quadraticCurveTo(r*1.02,-r*.1,r*1.32,r*.7);c.quadraticCurveTo(0,r*.98,-r*1.32,r*.7);c.closePath();};
  const fg=c.createLinearGradient(0,-r*1.05,0,r*.8);fg.addColorStop(0,'#e9fdff');fg.addColorStop(.24,'#7fe9ff');fg.addColorStop(.58,'#1fb0e2');fg.addColorStop(1,'#0c5f9a');
  c.fillStyle=fg;face();c.fill();
  c.strokeStyle=OUT;c.lineWidth=r*.09;c.stroke();
  // 흐르는 파도 줄무늬
  c.save();face();c.clip();
  c.lineCap='round';
  for(let k=0;k<3;k++){
   const off=((t*1.4+k/3)%1),yy=-r*.98+off*r*1.78;
   c.strokeStyle=`rgba(255,255,255,${(.45+.35*Math.sin(off*PI)).toFixed(2)})`;c.lineWidth=r*.13;
   c.beginPath();for(let i=0;i<=10;i++){const xx=-r*1.2+i*r*.24;if(i===0)c.moveTo(xx,yy);else c.lineTo(xx,yy+Math.sin(i*1.1+t*4+k)*r*.1);}c.stroke();
  }
  c.restore();
  // 상단 립 하이라이트
  c.strokeStyle='rgba(255,255,255,.95)';c.lineWidth=r*.14;c.lineCap='round';c.beginPath();c.moveTo(-r*.42,-r*.72);c.quadraticCurveTo(0,-r*.99,r*.42,-r*.72);c.stroke();
  // 화살표 하이라이트(위로 흐르는 셰브런)
  const a=Math.sin(t*6)*r*.06;
  c.strokeStyle='#ffe27a';c.lineWidth=r*.17;c.lineJoin='round';c.lineCap='round';
  for(const dy of [0,-r*.36]){c.beginPath();c.moveTo(-r*.38,r*.32+dy+a);c.lineTo(0,-r*.04+dy+a);c.lineTo(r*.38,r*.32+dy+a);c.stroke();}
  c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=r*.06;
  for(const dy of [0,-r*.36]){c.beginPath();c.moveTo(-r*.3,r*.27+dy+a);c.lineTo(0,-r*.02+dy+a);c.lineTo(r*.3,r*.27+dy+a);c.stroke();}
  c.restore();
  this.foamArcs(x,y+r*.64,r*1.26,r*.3,t,o.z||0,.85,3);
 }
 drawShell(x,y,r,o,t){
  const c=this.ctx,yy=y+Math.sin(t*3+o.z*.4)*r*.2;
  const glow=c.createRadialGradient(x,yy,1,x,yy,r*2.1);glow.addColorStop(0,'rgba(255,247,200,.55)');glow.addColorStop(1,'rgba(255,247,200,0)');
  c.fillStyle=glow;c.beginPath();c.arc(x,yy,r*2.1,0,TAU);c.fill();
  this.ripple(x,y+r*.2,r*r*0+ r*1.02,t,o.z||0,.42);
  this.shadow(x,y+r*.5,r*.5,r*.22,.24);
  c.save();c.translate(x,yy);c.rotate(Math.sin(t*1.2+o.z)*.15);
  const fan=()=>{c.beginPath();c.moveTo(0,r*.68);c.arc(0,r*.68,r*1.34,-PI*.84,-PI*.16);c.closePath();};
  const sg=c.createLinearGradient(0,-r,0,r);sg.addColorStop(0,'#fffbf0');sg.addColorStop(.55,'#ffdac4');sg.addColorStop(1,'#f4a98c');
  c.fillStyle=sg;fan();c.fill();
  c.strokeStyle=OUT;c.lineWidth=Math.max(1.4,r*.075);c.lineJoin='round';c.stroke();
  c.save();fan();c.clip();
  c.strokeStyle='rgba(196,124,94,.62)';c.lineWidth=Math.max(1,r*.055);
  for(let k=1;k<=5;k++){const a=-PI*.84+(PI*.68)*k/6;c.beginPath();c.moveTo(0,r*.68);c.lineTo(Math.cos(a)*r*1.4,r*.68+Math.sin(a)*r*1.4);c.stroke();}
  c.fillStyle='rgba(255,255,255,.6)';ellp(c,-r*.42,-r*.36,r*.34,r*.15,-.6);c.fill();
  c.restore();
  c.fillStyle='#fff3dc';c.beginPath();c.arc(0,r*.66,r*.17,0,TAU);c.fill();c.strokeStyle=OUT_SOFT;c.lineWidth=r*.05;c.stroke();
  c.restore();
 }
 drawHeart(x,y,r,o,t){
  const c=this.ctx,yy=y+Math.sin(t*3.4+o.z*.5)*r*.2,beat=1+.07*Math.sin(t*7);
  const gl=c.createRadialGradient(x,yy,1,x,yy,r*2.2);gl.addColorStop(0,'rgba(255,130,165,.55)');gl.addColorStop(1,'rgba(255,130,165,0)');
  c.fillStyle=gl;c.beginPath();c.arc(x,yy,r*2.2,0,TAU);c.fill();
  this.ripple(x,y+r*.2,r*1.0,t,o.z||0,.42);
  this.shadow(x,y+r*.54,r*.5,r*.22,.24);
  c.save();c.translate(x,yy);c.scale(beat,beat);c.scale(r*.078,r*.078);
  const hp=()=>{c.beginPath();c.moveTo(0,11);c.bezierCurveTo(-17,-2,-11,-15,-1,-7.5);c.bezierCurveTo(1,-9.6,2,-9.6,1,-7.5);c.bezierCurveTo(11,-15,17,-2,0,11);c.closePath();};
  const hg=c.createLinearGradient(-10,-12,8,11);hg.addColorStop(0,'#ff9ab6');hg.addColorStop(.5,'#ff4f7d');hg.addColorStop(1,'#c21f52');
  c.fillStyle=hg;hp();c.fill();
  c.strokeStyle='rgba(92,10,40,.9)';c.lineWidth=1.7;c.lineJoin='round';c.stroke();
  c.fillStyle='rgba(255,255,255,.8)';c.beginPath();c.ellipse(-4.8,-4.2,2.9,1.9,-.5,0,TAU);c.fill();
  c.fillStyle='rgba(255,255,255,.5)';c.beginPath();c.arc(-7.2,-1.2,1,0,TAU);c.fill();
  c.restore();
 }
 drawBoostItem(x,y,r,o,t){
  const c=this.ctx,yy=y+Math.sin(t*4+o.z*.3)*r*.2,p=.5+.5*Math.sin(t*6);
  const gl=c.createRadialGradient(x,yy,1,x,yy,r*2.8);gl.addColorStop(0,`rgba(255,226,110,${(.55+p*.28).toFixed(2)})`);gl.addColorStop(.5,'rgba(255,200,60,.24)');gl.addColorStop(1,'rgba(255,200,60,0)');
  c.fillStyle=gl;c.beginPath();c.arc(x,yy,r*2.8,0,TAU);c.fill();
  this.ripple(x,y+r*.24,r*1.08,t,o.z||0,.45);
  this.shadow(x,y+r*.56,r*.52,r*.22,.24);
  // 회전 빛살
  c.strokeStyle=`rgba(255,246,180,${(.5+.35*p).toFixed(2)})`;c.lineWidth=r*.11;c.lineCap='round';
  for(let k=0;k<8;k++){const a=k*TAU/8+t*1.4;c.beginPath();c.moveTo(x+Math.cos(a)*r*1.24,yy+Math.sin(a)*r*1.24);c.lineTo(x+Math.cos(a)*r*(1.44+.18*p),yy+Math.sin(a)*r*(1.44+.18*p));c.stroke();}
  const og=c.createRadialGradient(x-r*.32,yy-r*.36,r*.1,x,yy,r*1.05);og.addColorStop(0,'#fffbe0');og.addColorStop(.55,'#ffcb3e');og.addColorStop(1,'#e2830c');
  c.fillStyle=og;c.beginPath();c.arc(x,yy,r*1.04,0,TAU);c.fill();
  c.strokeStyle='rgba(255,255,255,.9)';c.lineWidth=r*.1;c.stroke();
  c.strokeStyle='rgba(255,255,255,.4)';c.lineWidth=r*.05;c.beginPath();c.arc(x,yy,r*.82,0,TAU);c.stroke();
  c.save();c.translate(x,yy);c.scale(r*.082,r*.082);
  c.fillStyle='#5a2c00';c.beginPath();c.moveTo(2,-12);c.lineTo(-7,1);c.lineTo(-1,1);c.lineTo(-3,12);c.lineTo(7,-1);c.lineTo(1,-1);c.closePath();c.fill();
  c.fillStyle='#fffbe6';c.beginPath();c.moveTo(1.5,-10.5);c.lineTo(-5.4,0);c.lineTo(-.5,0);c.lineTo(-2.4,10.5);c.lineTo(5.8,-.5);c.lineTo(.5,-.5);c.closePath();c.fill();
  c.restore();
 }
 // ═══════════════════════════════════════════════════════════════════════════
 // 서퍼 · NPC · 웨이크 · 크라켄 · 이펙트 · 최종 드로우
 // ═══════════════════════════════════════════════════════════════════════════
 basePalette(p){
  const board=SURF_NPC_BOARDS[(p.board|0)%SURF_NPC_BOARDS.length]||'#ff7b6b';
  const suit=SURF_NPC_SUITS[(p.suit|0)%SURF_NPC_SUITS.length]||'#143b5a';
  const hair=SURF_NPC_HAIR[(p.hair|0)%SURF_NPC_HAIR.length]||'#2a2320';
  const skin=SURF_NPC_SKIN[(p.skin|0)%SURF_NPC_SKIN.length]||'#f3c09a';
  const patterns=['stripe','chevron','star','dots'],stripes=['#ffffff','#ffe27a','#eaff6b','#ffd0e8'],accents=['#ffffff','#ffe27a','#7ff0ff','#ffb86b','#c8ffb0','#ff9ad0'];
  return {board:[mixHex(board,'#ffffff',.35),board],stripe:stripes[(p.board|0)%stripes.length],pattern:patterns[(p.board|0)%patterns.length],suit:[mixHex(suit,'#ffffff',.28),suit],accent:accents[(p.suit|0)%accents.length],hair,skin,hairStyle:(p.hair|0)%6,glasses:(p.board|0)%2===0};
 }
 npcPal(o){return o.__pal||(o.__pal=this.basePalette(o));}
 drawNpcSurfer(x,y,o,t,game){
  const c=this.ctx,{s,ui}=this;
  const pal=this.npcPal(o),phase=o.phase||0,age=o.age||0;
  const L=o.r*1.42; // 보드 반길이(월드 단위)
  const k=(s*L)/5.6;
  // 실시간 웨이크 리본(월드 좌표 꼬리 → 화면)
  const wake=o.wake&&o.wake.length>1?o.wake:null;
  if(wake){
   c.lineCap='round';c.lineJoin='round';
   for(let i=1;i<wake.length;i++){
    const f=i/(wake.length-1);
    const ax=this.sx(wake[i-1].x,game),ay=this.sy(wake[i-1].z,game);
    const bx=this.sx(wake[i].x,game),by=this.sy(wake[i].z,game);
    c.strokeStyle=`rgba(255,255,255,${(.08+.34*f).toFixed(3)})`;c.lineWidth=(1.6+4.4*f)*s*.5;
    c.beginPath();c.moveTo(ax,ay);c.lineTo(bx,by);c.stroke();
    c.strokeStyle=`rgba(190,250,255,${(.16+.3*f).toFixed(3)})`;c.lineWidth=(.9+1.4*f)*s*.5;
    c.beginPath();c.moveTo(ax,ay);c.lineTo(bx,by);c.stroke();
   }
   for(let i=1;i<wake.length;i+=3){
    const f=i/(wake.length-1),ax=this.sx(wake[i].x,game)+(i%2?1:-1)*Math.sin(t*5+i)*3*ui,ay=this.sy(wake[i].z,game);
    c.fillStyle=`rgba(255,255,255,${(.24+.32*f).toFixed(2)})`;
    c.beginPath();c.arc(ax,ay,(1.4+f*2.2)*ui,0,TAU);c.fill();
   }
  }
  const bob=Math.sin(t*3+phase)*1.6*ui;
  const carving=(o.pattern==='carve'||o.pattern==='pace')?Math.cos(o.freq*age+phase)*.5:0;
  const wob=Math.sin(t*2.6+phase)*.1+carving*.22;
  const bump=o.bump||0;
  const hx=x+Math.sin(t*11+phase)*bump*5*ui, hy=y+bob-bump*4*ui;
  // 그림자
  this.shadow(hx,hy+3.6*s*.6,3.3*s*(1+bump*.15),2.0*s*(1+bump*.15),.3);
  // 발밑 작은 물결 링
  c.strokeStyle='rgba(255,255,255,.42)';c.lineWidth=2*s*.42;ellp(c,hx,hy+3.4*s*.6,3.6*s,2.2*s);c.stroke();
  c.save();
  c.translate(hx,hy);
  c.rotate((o.heading||0)+wob);
  c.scale(k,k);
  paintRider(c,pal,{t,seed:phase,carve:carving*.6,pose:clamp(-(o.vx||0)/26,-.6,.6)});
  c.restore();
  // 튕김/충돌 물튀김
  if(bump>0){
   for(let q=0;q<6;q++){
    const a=q*TAU/6+phase;
    c.fillStyle=`rgba(255,255,255,${(.75*bump).toFixed(2)})`;
    c.beginPath();c.arc(hx+Math.cos(a)*(4+6*bump)*ui,hy+Math.sin(a)*(3+4*bump)*ui,(1.4+1.4*bump)*ui,0,TAU);c.fill();
   }
  }
 }
 drawPlayerWake(game,t){
  const c=this.ctx,{s}=this,fx=this.fx;
  const px=this.sx(game.x,game),py=this.PY,lean=fx.lean,boost=game.boostTime>0;
  const carve=Math.abs(game.heading)/game.headingMax;
  const len=(boost?23:12.5)*s,spreadK=boost?1.4:1;
  c.lineCap='round';c.lineJoin='round';
  for(const side of [-1,1]){
   const wide=1+(side===-Math.sign(game.heading)?carve*.55:0);
   c.beginPath();
   for(let i=0;i<=14;i++){
    const f=i/14,y=py+3*s*.6-f*len*(wide*.5+.7);
    const spread=(1.4+f*f*5.4*spreadK*wide)*s;
    const wob=Math.sin(t*7+f*6+side*1.3)*(.6+f*2.2)*(boost?1.5:1)*s*.42;
    const x=px+side*spread+wob+lean*f*4.5*s*.6;
    if(i===0)c.moveTo(x,y);else c.lineTo(x,y);
   }
   c.strokeStyle=boost?'rgba(255,236,150,.5)':'rgba(232,255,255,.4)';c.lineWidth=(boost?4.0:2.4)*s*.42;c.stroke();
   c.strokeStyle=boost?'rgba(255,255,255,.7)':'rgba(255,255,255,.36)';c.lineWidth=1.3*s*.42;c.stroke();
  }
  for(let i=0;i<8;i++){
   const f=(i+.4)/8,y=py+1.6*s-f*len*1.05,spread=(2.0+f*f*5.2*spreadK)*s,wob=Math.sin(t*7+f*6)*(.6+f*2.2)*s*.42,a=.55*(1-f*.62);
   c.fillStyle=`rgba(255,255,255,${a.toFixed(2)})`;
   c.beginPath();c.arc(px-spread+wob+lean*f*4.2*s*.6,y,(3.0-f*1.6)*s*.42,0,TAU);c.fill();
   c.beginPath();c.arc(px+spread-wob*.6+lean*f*4.2*s*.6,y-1.3*s*.42,(2.6-f*1.3)*s*.42,0,TAU);c.fill();
  }
  // 카빙 스프레이 부채꼴(회전 바깥쪽으로 뿜어지는 흰 물보라)
  if(carve>.1&&game.jumpTime<=0){
   const side=-Math.sign(game.heading);
   const bx=px+side*(2.0+1.4*carve)*s,by=py+2.4*s*(.4+.6*(1-carve));
   c.save();c.translate(bx,by);c.rotate(side*(.45+.25*carve));
   for(let k=0;k<3;k++){
    c.fillStyle=`rgba(255,255,255,${((.34-k*.08)*carve).toFixed(3)})`;
    ellp(c,side*(k*1.5)*s*carve,0,(2.6+2.4*carve-k*.5)*s,(.85+.5*carve-k*.14)*s,-.25*side);c.fill();
   }
   c.restore();
  }
 }
 drawPlayer(game,t,presetIdx){
  const c=this.ctx,{s,ui}=this,fx=this.fx;
  const px=this.sx(game.x,game),py=this.PY;
  const jumping=game.jumpTime>0;
  const jp=jumping?1-game.jumpTime/game.jumpDuration:0;
  const lift=jumping?Math.sin(PI*jp):0;
  const boost=game.boostTime>0;
  const wob=game.whirlTime>0?Math.sin(t*24)*.16:0;
  const hf=Math.abs(game.heading)/game.headingMax;
  const rot=(game.heading*PI/180)*.6+fx.lean*.1+wob;
  const scale=(1+lift*.26)*(boost?1.06:1);
  // 부스트 오라(보드 뒤)
  if(boost){
   const aura=c.createRadialGradient(px,py-2*s*.6,4,px,py-2*s*.6,(17+Math.sin(t*18)*1.4)*s);
   aura.addColorStop(0,'rgba(255,240,150,.6)');aura.addColorStop(.42,'rgba(255,196,70,.28)');aura.addColorStop(1,'rgba(255,180,40,0)');
   c.fillStyle=aura;c.beginPath();c.arc(px,py-2*s*.6,18*s,0,TAU);c.fill();
  }
  // 그림자(점프하면 분리되어 커지고 옅어진다)
  this.shadow(px+rot*7*s,py+6.4*s*.6+lift*10*s,3.4*s*(1-lift*.28),4.9*s*(1-lift*.22),.34*(1-lift*.5));
  // 발밑 물결 링
  if(!jumping){
   c.strokeStyle='rgba(255,255,255,.6)';c.lineWidth=2.4*s*.42;ellp(c,px,py+4.4*s*.6,4.6*s,3.0*s);c.stroke();
   c.strokeStyle='rgba(255,255,255,.3)';c.lineWidth=3.8*s*.42;ellp(c,px,py+4.4*s*.6,5.8*s,3.8*s);c.stroke();
  }
  // 무적 깜빡임
  const blink=game.invincible>0&&!jumping&&!boost&&Math.floor(game.invincible*10)%2===0;
  if(blink)c.globalAlpha=.42;
  c.save();
  c.translate(px,py-lift*11*s);
  c.rotate(rot);
  c.scale(s*scale,s*scale);
  paintRider(c,SURF_PRESETS[presetIdx%SURF_PRESETS.length],{t,seed:0,carve:hf,pose:clamp(game.lateral/40,-1,1),sx:1,sy:jumping?1.07:1});
  c.restore();
  c.globalAlpha=1;
  // 점프 중 살짝 들린 보드 주변 물방울
  if(jumping&&lift>.2){
   for(let k=0;k<3;k++){const a=t*9+k*2.1;c.fillStyle=`rgba(220,250,255,${(.5*lift).toFixed(2)})`;c.beginPath();c.arc(px+Math.cos(a)*5*s,py+Math.sin(a)*3*s+4*s,lift*1.1*s*.42,0,TAU);c.fill();}
  }
 }
 // ─ 크라켄: 등장/추격/잠수 ────────────────────────────────────────────────────
 drawKraken(game,t){
  const c=this.ctx,{s,PY}=this;
  const gap=game.krakenGap,p=clamp(1-gap/(game.krakenMax*.92),0,1);
  if(p<=.03)return;
  const R=11.5*s;
  const cx=this.sx(game.x,game)+Math.sin(t*1.3)*R*.22;
  const baseY=PY*.46;
  const e=clamp((p-.07)/.5,0,1); // 머리 수면 위로 솟는 정도
  const headY=-R*.86+e*(baseY+R*.86);
  const reach=(PY*.92+46)*(.32+.68*p);
  // 1) 수면 아래 거대한 그림자
  const sg=c.createRadialGradient(cx,baseY+R*.24,R*.2,cx,baseY+R*.24,R*3.0);
  sg.addColorStop(0,`rgba(2,12,34,${(.62*p+.1).toFixed(3)})`);sg.addColorStop(.55,`rgba(3,18,44,${(.34*p).toFixed(3)})`);sg.addColorStop(1,'rgba(3,18,44,0)');
  c.fillStyle=sg;ellp(c,cx,baseY+R*.3,R*3.0,R*1.22);c.fill();
  // 2) 뒤쪽 촉수 5개
  this.krakenArms(c,{cx,headY,R,t,p,reach,back:true});
  // 3) 머리
  if(e>.06){
   const hy=headY;
   // 물보라 링
   for(let k=0;k<2;k++){
    const ph=((t*.6+k*.5)%1),rr=R*(1.15+ph*.62);
    c.strokeStyle=`rgba(255,255,255,${((1-ph)*.55*e).toFixed(2)})`;c.lineWidth=R*.085;
    ellp(c,cx,baseY+(hy-baseY)*.62+R*.1,rr,rr*.32);c.stroke();
   }
   const bodyPath=()=>{c.beginPath();c.moveTo(cx-R*1.06,hy+R*.1);c.bezierCurveTo(cx-R*1.14,hy-R*.92,cx-R*.5,hy-R*1.24,cx,hy-R*1.24);c.bezierCurveTo(cx+R*.5,hy-R*1.24,cx+R*1.14,hy-R*.92,cx+R*1.06,hy+R*.1);c.bezierCurveTo(cx+R*.7,hy+R*.64,cx-R*.7,hy+R*.64,cx-R*1.06,hy+R*.1);c.closePath();};
   const hg=c.createRadialGradient(cx-R*.36,hy-R*.52,R*.08,cx,hy,R*1.36);
   hg.addColorStop(0,'#ff8db3');hg.addColorStop(.36,'#e23a76');hg.addColorStop(.72,'#a31c58');hg.addColorStop(1,'#5c0d3d');
   c.fillStyle=hg;bodyPath();c.fill();
   c.strokeStyle='#38092e';c.lineWidth=Math.max(2.2,R*.085);c.lineJoin='round';c.stroke();
   c.fillStyle='rgba(255,255,255,.3)';ellp(c,cx-R*.34,hy-R*.74,R*.5,R*.2,-.35);c.fill();
   c.fillStyle='rgba(255,255,255,.18)';ellp(c,cx-R*.56,hy-R*.48,R*.2,R*.1,-.6);c.fill();
   // 반점
   c.fillStyle='rgba(110,10,62,.5)';
   for(const [dx,dy,rx,ry] of [[.55,-.5,.16,.11],[.74,-.16,.11,.08],[.3,-.88,.12,.08],[-.66,-.18,.13,.09],[.54,-.88,.08,.06]]){ellp(c,cx+dx*R,hy+dy*R,rx*R,ry*R,.3);c.fill();}
   // 눈 2개(크고 선명한 만화풍 — 가끔 깜빡)
   const blink=Math.sin(t*1.6+1)>.965?.14:1;
   const look=clamp((this.sx(game.x,game)-cx)/R*1.2,-1,1);
   for(const sd of [-1,1]){
    const ex=cx+sd*R*.42,ey=hy-R*.02;
    c.fillStyle='#ffffff';ellp(c,ex,ey,R*.275,R*.315*blink);c.fill();
    c.strokeStyle='#4a0c36';c.lineWidth=R*.055;c.stroke();
    if(blink>.5){
     c.fillStyle='#ff4f8f';c.beginPath();c.arc(ex+look*R*.06,ey+R*.045,R*.155,0,TAU);c.fill();
     c.fillStyle='#26061d';c.beginPath();c.arc(ex+look*R*.06,ey+R*.05,R*.085,0,TAU);c.fill();
     c.fillStyle='rgba(255,255,255,.95)';c.beginPath();c.arc(ex-R*.05,ey-R*.05,R*.06,0,TAU);c.fill();
     c.fillStyle='rgba(255,255,255,.55)';c.beginPath();c.arc(ex+R*.09,ey+R*.11,R*.03,0,TAU);c.fill();
    }else{c.strokeStyle='#4a0c36';c.lineWidth=R*.07;c.beginPath();c.moveTo(ex-R*.22,ey);c.lineTo(ex+R*.22,ey);c.stroke();}
    // 사나운 눈썹
    c.strokeStyle='#38092e';c.lineWidth=R*.11;c.lineCap='round';
    c.beginPath();c.moveTo(ex-sd*R*.32,ey-R*.4);c.lineTo(ex+sd*R*.22,ey-R*.25);c.stroke();
   }
   // 입 + 작은 송곳니
   c.strokeStyle='#38092e';c.lineWidth=R*.08;c.lineCap='round';
   c.beginPath();c.moveTo(cx-R*.32,hy+R*.3);c.quadraticCurveTo(cx,hy+R*.47,cx+R*.32,hy+R*.3);c.stroke();
   c.fillStyle='#ffffff';
   for(const sd of [-1,1]){c.beginPath();c.moveTo(cx+sd*R*.2,hy+R*.34);c.lineTo(cx+sd*R*.11,hy+R*.48);c.lineTo(cx+sd*R*.04,hy+R*.33);c.closePath();c.fill();}
   // 아가미 주름 3줄
   c.strokeStyle='rgba(80,8,46,.55)';c.lineWidth=R*.05;
   for(let k=0;k<3;k++){c.beginPath();c.arc(cx-R*.78+k*R*.05,hy+R*.16,R*.26,R*.32,R*.9);c.stroke();}
  }
  // 4) 앞쪽 촉수 3개(플레이어 쪽으로 뻗음)
  this.krakenArms(c,{cx,headY,R,t,p,reach,back:false});
 }
 krakenArms(c,{cx,headY,R,t,p,reach,back}){
  const defs=back
   ?[{a:-1.18,L:.82,w:.34,ph:.3},{a:1.18,L:.82,w:.34,ph:1.7},{a:-.64,L:.76,w:.4,ph:2.4},{a:.64,L:.76,w:.4,ph:3.6},{a:.02,L:.66,w:.36,ph:4.9}]
   :[{a:-.34,L:1.0,w:.44,ph:5.6},{a:.36,L:1.0,w:.44,ph:.9},{a:.02,L:1.08,w:.42,ph:3.1}];
  const N=16;
  for(let ti=0;ti<defs.length;ti++){
   const d=defs[ti];
   const bx=cx+Math.sin(d.a)*R*.66, by=headY+R*.36+(back?R*.05:R*.16);
   const dirx=Math.sin(d.a), diry=Math.cos(d.a);
   const perpx=Math.cos(d.a), perpy=-Math.sin(d.a);
   const L=reach*d.L*(.45+.55*p)+R*.3;
   const pts=[],ws=[];
   for(let i=0;i<=N;i++){
    const f=i/N,dist=f*L;
    const lat=Math.sin(f*5.4+t*2.7+d.ph)*R*(.12+.55*f)+Math.sin(f*2.6-t*1.8+d.ph*1.3)*R*.22*f-Math.sin(d.a)*f*f*R*.6*(back?.4:1);
    const x=bx+dirx*dist+perpx*lat, y=by+diry*dist+perpy*lat;
    pts.push([x,y]);
    ws.push(R*d.w*(1-f*.8)*(1+.22*Math.sin(f*PI*3+t*3+d.ph))+R*.035);
   }
   const left=[],right=[];
   for(let i=0;i<=N;i++){
    const a=pts[Math.max(0,i-1)],b=pts[Math.min(N,i+1)];
    let nx=-(b[1]-a[1]),ny=(b[0]-a[0]);const nl=Math.hypot(nx,ny)||1;nx/=nl;ny/=nl;
    left.push([pts[i][0]+nx*ws[i],pts[i][1]+ny*ws[i]]);right.push([pts[i][0]-nx*ws[i],pts[i][1]-ny*ws[i]]);
   }
   const path=()=>{c.beginPath();c.moveTo(left[0][0],left[0][1]);for(let i=1;i<=N;i++)c.lineTo(left[i][0],left[i][1]);for(let i=N;i>=0;i--)c.lineTo(right[i][0],right[i][1]);c.closePath();};
   const tip=pts[N];
   const tg=c.createLinearGradient(bx,by,tip[0],tip[1]);
   tg.addColorStop(0,'#b32764');tg.addColorStop(.45,'#8f1a55');tg.addColorStop(1,'#d94f8a');
   c.fillStyle=tg;path();c.fill();
   c.strokeStyle='#38092e';c.lineWidth=Math.max(1.8,R*.07);c.lineJoin='round';c.stroke();
   // 밝은 윗면 하이라이트
   c.beginPath();c.moveTo(pts[1][0],pts[1][1]-ws[1]*.42);
   for(let i=2;i<=N-1;i++)c.lineTo(pts[i][0],pts[i][1]-ws[i]*.42);
   c.strokeStyle='rgba(255,160,200,.5)';c.lineWidth=R*.075;c.lineCap='round';c.stroke();
   // 빨판(교차 배치)
   for(let si=0;si<5;si++){
    const f=.18+si*.155,i=Math.round(f*N),a=pts[Math.max(0,i-1)],b=pts[Math.min(N,i+1)];
    let nx=-(b[1]-a[1]),ny=(b[0]-a[0]);const nl=Math.hypot(nx,ny)||1;nx/=nl;ny/=nl;
    const sgn=si%2?1:-1;
    const sx=pts[i][0]+nx*ws[i]*.3*sgn,sy=pts[i][1]+ny*ws[i]*.3*sgn;
    const sr=ws[i]*.5;
    c.fillStyle='#ffd6e4';c.beginPath();c.arc(sx,sy,sr,0,TAU);c.fill();
    c.strokeStyle='#b8346e';c.lineWidth=Math.max(1,sr*.28);c.stroke();
    c.fillStyle='#8c1a55';c.beginPath();c.arc(sx,sy,sr*.42,0,TAU);c.fill();
   }
   // 끝 동그란 팁
   c.fillStyle='#d95a94';c.beginPath();c.arc(tip[0],tip[1],R*.11,0,TAU);c.fill();
   c.strokeStyle='#38092e';c.lineWidth=Math.max(1.4,R*.05);c.stroke();
   c.fillStyle='rgba(255,255,255,.5)';c.beginPath();c.arc(tip[0]-R*.03,tip[1]-R*.03,R*.04,0,TAU);c.fill();
   // 물보라(촉수 시작점)
   c.fillStyle='rgba(255,255,255,.75)';ellp(c,bx,by+R*.05,R*.34,R*.13);c.fill();
   for(let k=0;k<2;k++){const a2=t*4+d.ph+k*2.4;c.fillStyle='rgba(235,252,255,.72)';c.beginPath();c.arc(bx+Math.cos(a2)*R*.4,by+Math.sin(a2)*R*.16-R*.08,R*.05,0,TAU);c.fill();}
  }
 }
 drawFxLayer(){
  const c=this.ctx,fx=this.fx;
  for(const r of fx.rings){
   const k=1-r.life/r.max,rr=r.r0+(r.r1-r.r0)*Math.sqrt(k);
   c.globalAlpha=Math.min(1,r.life/r.max*1.3);
   c.strokeStyle=r.color;c.lineWidth=Math.max(.8,r.lw*(1-k*.5));c.beginPath();c.ellipse(r.x,r.y,rr,rr*.62,0,0,TAU);c.stroke();
  }
  c.globalAlpha=1;
  for(const p of fx.parts){
   const a=Math.max(0,p.alpha*Math.min(1,p.life/p.max*1.6));
   c.globalAlpha=a;
   if(p.shape===1){c.strokeStyle=p.color;c.lineWidth=Math.max(1,p.size*.42);c.beginPath();c.arc(p.x,p.y,p.size*1.7,0,TAU);c.stroke();}
   else if(p.shape===2){c.fillStyle=p.color;c.beginPath();c.ellipse(p.x,p.y,p.size*.72,p.size*1.35,p.vx*.008,0,TAU);c.fill();}
   else if(p.shape===3){const r=p.size*1.5;c.fillStyle=p.color;c.beginPath();c.moveTo(p.x,p.y-r);c.lineTo(p.x+r*.36,p.y);c.lineTo(p.x,p.y+r);c.lineTo(p.x-r*.36,p.y);c.closePath();c.fill();}
   else{c.fillStyle=p.color;c.beginPath();c.arc(p.x,p.y,Math.max(.6,p.size*Math.min(1,p.life/p.max+.25)),0,TAU);c.fill();}
  }
  c.globalAlpha=1;
 }
 drawPops(){
  const c=this.ctx;
  c.textAlign='center';c.textBaseline='middle';
  for(const p of this.fx.pops){
   c.globalAlpha=Math.min(1,p.life/.35);
   const size=Math.round(p.size*this.ui);
   c.font=`800 ${size}px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif`;
   c.lineWidth=Math.max(3,size*.23);c.strokeStyle='rgba(4,24,40,.78)';c.strokeText(p.text,p.x,p.y);
   c.fillStyle=p.color;c.fillText(p.text,p.x,p.y);
   c.globalAlpha=1;
  }
  c.textAlign='left';c.textBaseline='alphabetic';
 }
 drawBoostScreen(game,t){
  const c=this.ctx,{W,H}=this;
  const g=c.createRadialGradient(W/2,H*.55,Math.min(W,H)*.3,W/2,H*.55,Math.max(W,H)*.72);
  g.addColorStop(0,'rgba(255,220,100,0)');g.addColorStop(.62,'rgba(255,200,60,.12)');g.addColorStop(.86,'rgba(255,170,30,.26)');g.addColorStop(1,'rgba(120,235,255,.34)');
  c.fillStyle=g;c.fillRect(0,0,W,H);
  c.lineCap='round';
  const k=H/640;
  // 화면 가장자리 스피드 라인 — 좌우 끝 여백을 따라 아래로 쏜살같이 흐른다
  for(const sd of [-1,1]){
   for(let i=0;i<7;i++){
    const ph=((t*2.4+i*.143)%1),yy=ph*(H+Math.max(140,160*k))-90*k,len=(70+52*((i*7)%5)/4)*k;
    const edge=10*k+((i*37)%100)/100*W*.1;
    const x=W/2+sd*(W/2-edge);
    c.strokeStyle=`rgba(255,248,210,${(.6*(1-Math.abs(ph-.5)*1.7)).toFixed(3)})`;c.lineWidth=Math.max(1.4,2.3*k);
    c.beginPath();c.moveTo(x,yy);c.lineTo(x-sd*16*k*(.35+ph*.7),yy+len);c.stroke();
   }
  }
 }
 // ─ 전체 프레임 ──────────────────────────────────────────────────────────────
 draw(game,{t=0,preset=0}={}){
  const c=this.ctx,{W,H}=this,fx=this.fx;
  c.setTransform(this.dpr,0,0,this.dpr,0,0);
  c.clearRect(0,0,W,H);
  let shx=0,shy=0;
  if(fx.shake>0){const a=fx.shake*9*this.ui;shx=(Math.random()-.5)*a;shy=(Math.random()-.5)*a;}
  c.save();c.translate(shx,shy);
  this.drawSea(game,t);
  this.drawBeach(game,t);
  this.drawWorldEdges(game,t);
  if(game.mode==='zigzag')this.drawGates(game,t);
  this.drawFinish(game,t);
  this.drawObjects(game,t);
  this.drawPlayerWake(game,t);
  this.drawPlayer(game,t,preset);
  this.drawKraken(game,t);
  this.drawFxLayer();
  c.restore();
  if(game.boostTime>0)this.drawBoostScreen(game,t);
  if(fx.flash>0){c.globalAlpha=Math.min(.36,fx.flash*.55);c.fillStyle=fx.flashColor;c.fillRect(0,0,W,H);c.globalAlpha=1;}
  this.drawPops();
  c.setTransform(1,0,0,1,0,0);
 }
 drawPresetIcon(canvas,index){
  if(!canvas)return;
  const dpr=Math.min(2,Math.max(1,window.devicePixelRatio||1)),size=48;
  const bw=Math.round(size*dpr),bh=Math.round(size*dpr);
  if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
  const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,size,size);
  c.save();c.translate(size/2,size/2+3.4);c.scale(size/14.2,size/14.2);
  paintRider(c,SURF_PRESETS[index%SURF_PRESETS.length],{t:.8+index*.7,pose:.35,seed:index});
  c.restore();
 }
}

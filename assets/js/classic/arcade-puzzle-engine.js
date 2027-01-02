// Original small arcade engines. All simulation state is independent of the UI.
export const DIR = Object.freeze({up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]});
export function mergeLine(line) {
  const nums=line.filter(Boolean), result=[]; let gain=0;
  for(let i=0;i<nums.length;i++){
    if(nums[i]===nums[i+1]) { const sum=nums[i]*2; result.push(sum); gain+=sum; i++; }
    else result.push(nums[i]);
  }
  while(result.length<line.length) result.push(0);
  return {line:result,gain};
}
export class NumberMerge {
  constructor(rng=Math.random){this.rng=rng;this.size=4;this.cells=Array(16).fill(0);this.score=0;this.state='playing';this.spawn();this.spawn();}
  spawn(){const empty=this.cells.map((v,i)=>v===0?i:-1).filter(i=>i>=0);if(empty.length)this.cells[empty[Math.floor(this.rng()*empty.length)]]=this.rng()<.9?2:4;}
  canMove(){return this.cells.some((v,i)=>!v||(i%4<3&&v===this.cells[i+1])||(i<12&&v===this.cells[i+4]));}
  move(dir){
    if(this.state!=='playing'||!Object.hasOwn(DIR,dir))return false;
    const next=this.cells.slice();let gain=0;
    for(let row=0;row<4;row++){
      const ids=Array.from({length:4},(_,i)=>dir==='left'||dir==='right'?row*4+i:i*4+row);
      if(dir==='right'||dir==='down')ids.reverse();
      const m=mergeLine(ids.map(i=>this.cells[i]));gain+=m.gain;ids.forEach((id,i)=>next[id]=m.line[i]);
    }
    if(next.every((n,i)=>n===this.cells[i])){if(!this.canMove())this.state='lost';return false;}
    this.cells=next;this.score+=gain;this.spawn();
    if(this.cells.some(n=>n>=2048))this.state='won';else if(!this.canMove())this.state='lost';
    return true;
  }
}
export class GardenSnake {
  constructor(rng=Math.random){this.rng=rng;this.size=18;this.body=[{x:8,y:9},{x:7,y:9},{x:6,y:9}];this.dir='right';this.pending=null;this.score=0;this.goal=25;this.state='ready';this.fruit=this.randomFruit();}
  randomFruit(){
    const occupied=new Set(this.body.map(p=>p.y*this.size+p.x));
    const free=Array.from({length:this.size**2},(_,i)=>i).filter(i=>!occupied.has(i));
    if(!free.length)return null;
    const k=free[Math.floor(this.rng()*free.length)];return{x:k%this.size,y:Math.floor(k/this.size)};
  }
  steer(dir){
    if(!Object.hasOwn(DIR,dir)||!['ready','playing'].includes(this.state)||this.pending)return false;
    const a=DIR[this.dir],b=DIR[dir];if(a[0]+b[0]===0&&a[1]+b[1]===0)return false;
    if(dir===this.dir)return true;this.pending=dir;return true;
  }
  get interval(){return Math.max(78,185-this.score*4);}
  tick(){
    if(this.state!=='playing')return;
    if(this.pending){this.dir=this.pending;this.pending=null;}
    const [dx,dy]=DIR[this.dir],head={x:this.body[0].x+dx,y:this.body[0].y+dy};
    const eat=this.fruit&&head.x===this.fruit.x&&head.y===this.fruit.y;
    const test=eat?this.body:this.body.slice(0,-1);
    if(head.x<0||head.x>=this.size||head.y<0||head.y>=this.size||test.some(p=>p.x===head.x&&p.y===head.y)){this.state='lost';return;}
    this.body.unshift(head);
    if(eat){this.score++;if(this.score>=this.goal){this.state='won';this.fruit=null;}else this.fruit=this.randomFruit();}
    else this.body.pop();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 코스탈 서핑 (CoastalRun) — 오리지널 엔진
//  · 넓은 오픈 오션: 월드 폭 360(가시 화면 100의 3.6배) + 플레이어 추적 카메라 camX(진행 방향 리드)
//  · 모드: classic(1,500m 완주) · endless(무한) · zigzag(연속 깃발 게이트)
//  · 장애물: reef · buoy · island · log · boat(동적) · whirlpool
//  · NPC 서퍼 무리: 항상 13명이 넓은 바다 곳곳에서 크로싱·카빙·지그재그·페이스 4패턴으로 활기차게 주행
//  · 아이템: shell · ramp(점프대) · boost(부스트 번개) · heart(하트)
//  · 크라켄 추격: krakenGap(0이면 잡힘 → lostReason='kraken')
//  · 모든 스폰 행은 넓은 바다 어디서든 통과 가능한 통로(gap)를 보장한다.
// ─────────────────────────────────────────────────────────────────────────────
export const SURF_MODES = Object.freeze(['classic','endless','zigzag']);
export const SURF_GOAL = 1500;
export const SURF_KRAKEN_MAX = 60;
export const SURF_BOOST_MAX = 3;
export const SURF_BOOST_DURATION = 3.2;
export const SURF_JUMP_DURATION = 1.15;
export const SURF_WHIRL_DURATION = 1.0;
export const SURF_WORLD_WIDTH = 360;
export const SURF_VIEW_SPAN = 100;
export const SURF_MIN_X = 10;
export const SURF_MAX_X = SURF_WORLD_WIDTH - 10;
export const SURF_CAM_LEAD = 11;
// 카빙(다각도 스티어링): 서퍼 헤딩 각도(도). 0°=정면 아래(최고 전진), ±SURF_HEADING_MAX=급회전(빠른 횡이동·약한 감속)
export const SURF_HEADING_MAX = 62;
export const SURF_HEADING_RATE = 13;
// 아슬아슬 회피(Near Miss): 충돌 판정 경계(반지름+2.2) 밖에서 이 거리 안으로 스치면 보너스
export const SURF_NEAR_MISS = 7;
export const SURF_NPC_TARGET = 13;
export const SURF_NPC_SPAWN_Z = 125;
export const SURF_NPC_PATTERNS = Object.freeze(['cross','carve','zigzag','pace']);
export const SURF_NPC_BOARDS = Object.freeze(['#ff7b6b','#3fe0c5','#ffd84d','#b07bff','#3a6df0','#ff9f43','#ff5fa2','#2ee6a6']);
export const SURF_NPC_SUITS = Object.freeze(['#143b5a','#3a2f52','#0f5d6c','#6a2d5a','#a64b2a','#1f4aa0','#2b2f36','#0f7a5a']);
export const SURF_NPC_HAIR = Object.freeze(['#2a2320','#3a2a1a','#6b4222','#d9b25f','#232733','#b3472f']);
export const SURF_NPC_SKIN = Object.freeze(['#f3c09a','#e8a877','#c98b5e','#f9d3b4','#8d5a3c']);
const SURF_STEER = 43;
const SURF_HEAD_RAD = Math.PI/180;
const SURF_SIN_MAX = Math.sin(SURF_HEADING_MAX*SURF_HEAD_RAD);
const SURF_HAZARD = Object.freeze(['reef','buoy','island','log','boat','whirlpool','surfer']);
const clamp=(v,lo,hi)=>v<lo?lo:v>hi?hi:v;
// 월드 좌우 경계에서 부드럽게 되튀는 왕복 궤적 (동적 장애물·NPC 공용)
function surfWrapX(x,vx,t){const lo=SURF_MIN_X,hi=SURF_MAX_X,span=hi-lo;let p=((x-lo)+vx*t)%(2*span);if(p<0)p+=2*span;return p<=span?lo+p:lo+2*span-p;}
function surfPick(list,r){let sum=0;for(const [,w] of list)sum+=w;let acc=0;const target=r*sum;for(const [k,w] of list){acc+=w;if(target<=acc)return k;}return list[list.length-1][0];}
// 월드 좌우 경계에서 한 스텝 이동 후 반사(속도 방향을 뒤집어 실제 왕복 궤적을 만든다)
function surfBounceStep(o,dt){o.x+=o.vx*dt;if(o.x<SURF_MIN_X){o.x=SURF_MIN_X+(SURF_MIN_X-o.x);o.vx=Math.abs(o.vx);}else if(o.x>SURF_MAX_X){o.x=SURF_MAX_X-(o.x-SURF_MAX_X);o.vx=-Math.abs(o.vx);}return o.x;}

export class CoastalRun {
  constructor(rng=Math.random, options={}){
    this.rng=rng;
    this.mode=SURF_MODES.includes(options?.mode)?options.mode:'classic';
    this.x=SURF_WORLD_WIDTH/2;this.speed=28;this.distance=0;this.lives=3;this.score=0;
    // 카빙 헤딩(도): 입력 방향으로 부드럽게 꺾이고, 각도에 따라 횡속도·전진속도·물보라가 달라진다
    this.heading=0;this.headingTarget=0;this.headingMax=SURF_HEADING_MAX;
    this.lateral=0;this.carve=0;this.nearMisses=0;this.nearMissT=0;
    this.goal=this.mode==='classic'?SURF_GOAL:Infinity;
    this.state='ready';this.objects=[];this.nextRow=45;this.invincible=0;this.t=0;
    // 카메라(월드 좌표 기준 화면 왼쪽 끝) — 플레이어를 부드럽게 추적하고 진행 방향으로 살짝 앞서 본다
    this.camX=this.x-SURF_VIEW_SPAN/2;this.camLook=0;
    // 부스트
    this.boosts=1;this.maxBoosts=SURF_BOOST_MAX;this.boostTime=0;this.boostDuration=SURF_BOOST_DURATION;
    this._boostHeld=false;
    // 점프 · 소용돌이 · 콤보
    this.jumpTime=0;this.jumpDuration=SURF_JUMP_DURATION;
    this.whirlTime=0;this.whirlDuration=SURF_WHIRL_DURATION;
    this.combo=0;this.comboTimer=0;this.bestCombo=0;
    // 크라켄
    this.krakenMax=SURF_KRAKEN_MAX;this.krakenGap=SURF_KRAKEN_MAX;this.lostReason=null;
    // 지그재그
    this.streak=0;this.bestStreak=0;this.nextGateZ=this.mode==='zigzag'?52:Infinity;
    this._gateCenter=SURF_WORLD_WIDTH/2;
    this._gateSide=rng()<.5?-1:1;
    this.nextSceneryZ=this.mode==='zigzag'?30:Infinity;
    // 스폰 공정성 추적
    this._prevRowZ=0;this._lastGap=this.x;
    this.events=[];
    this.seedNpcs();
  }
  get boosting(){return this.boostTime>0;}
  get airborne(){return this.jumpTime>0;}
  get krakenClose(){return this.krakenGap<SURF_KRAKEN_MAX*.42;}
  activateBoost(){
    if(this.state!=='playing'||this.boostTime>0||this.boosts<=0)return false;
    this.boosts--;this.boostTime=this.boostDuration;
    this.events.push({type:'booststart',x:this.x,z:this.distance});
    return true;
  }
  obstacleMenu(){
    const d=this.distance,list=[['reef',3.4],['buoy',3.2]];
    if(d>45||this.mode!=='classic')list.push(['log',1.5]);
    if(d>120||this.mode!=='classic')list.push(['boat',1.25]);
    if(d>110||this.mode!=='classic')list.push(['island',1.2]);
    if(d>190||this.mode!=='classic')list.push(['whirlpool',1.1]);
    return list;
  }
  makeObstacle(type,x,z){
    const r=this.rng,base={x,z,type,used:false};
    switch(type){
      case 'reef':return{...base,r:3.6+r()*3.0};
      case 'buoy':return{...base,r:3.4+r()*2.4,phase:r()*6.283};
      case 'log':return{...base,r:4.2+r()*2.0,rot:(r()-.5)*.8,bob:r()*6.283};
      case 'island':return{...base,x:clamp(x,20,SURF_WORLD_WIDTH-20),r:6.3+r()*2.1,seed:r()*6.283};
      case 'surfer':{const dir=r()<.5?-1:1;return{...base,r:3.2+r()*1.0,vx:dir*(5+r()*6),phase:r()*6.283};}
      case 'boat':{const dir=r()<.5?-1:1;return{...base,r:4.4+r()*1.2,vx:dir*(6+r()*5),phase:r()*6.283};}
      case 'whirlpool':return{...base,x:clamp(x,20,SURF_WORLD_WIDTH-20),r:6.2+r()*1.8,spin:r()*6.283};
    }
    return null;
  }
  // ── NPC 서퍼 ──────────────────────────────────────────────────────────────
  makeNpc(z,nearPlayer=false){
    const r=this.rng;
    const pattern=SURF_NPC_PATTERNS[Math.min(SURF_NPC_PATTERNS.length-1,Math.floor(r()*SURF_NPC_PATTERNS.length))];
    const dir=r()<.5?-1:1;
    const x=nearPlayer?clamp(this.x+(r()*2-1)*84,SURF_MIN_X+8,SURF_MAX_X-8):SURF_MIN_X+8+r()*(SURF_MAX_X-SURF_MIN_X-16);
    const o={
      type:'surfer',npc:true,x,z,r:3.2+r()*1.0,used:false,pattern,dir,
      board:Math.floor(r()*SURF_NPC_BOARDS.length),suit:Math.floor(r()*SURF_NPC_SUITS.length),
      hair:Math.floor(r()*SURF_NPC_HAIR.length),skin:Math.floor(r()*SURF_NPC_SKIN.length),
      phase:r()*6.283,age:0,heading:dir*Math.PI/2,dodgeT:0,bump:0,
      wake:[],wakeT:0,amp:8+r()*16,freq:.7+r()*.9,baseX:x,
      vx:dir*(6+r()*5),vz:(r()*2-1)*2.8,flipEvery:1.3+r()*1.2,nextFlip:0
    };
    o.nextFlip=o.flipEvery*(.6+r()*.4);
    if(pattern==='carve'){
      o.amp=8+r()*10;o.freq=.55+r()*.65;
      o.baseX=clamp(x,SURF_MIN_X+o.amp+2,SURF_MAX_X-o.amp-2);
      o.x=o.baseX+o.amp*Math.sin(o.phase);
      o.vx=o.amp*o.freq*Math.cos(o.phase);
      o.vz=2.5+r()*4.5;
    }else if(pattern==='pace'){
      o.amp=5+r()*7;o.freq=.5+r()*.55;
      const side=r()<.5?-1:1;
      o.baseX=clamp(this.x+side*(30+r()*32),SURF_MIN_X+o.amp+2,SURF_MAX_X-o.amp-2);
      o.x=o.baseX+o.amp*Math.sin(o.phase);
      o.vx=o.amp*o.freq*Math.cos(o.phase);
      o.vz=0;
    }else if(pattern==='cross'){
      o.vx=dir*(6+r()*5);o.vz=(r()*2-1)*2.8;
    }else{ // zigzag
      o.vx=dir*(5+r()*4);o.vz=(r()*2-1)*2.8;
      o.flipEvery=1.3+r()*1.2;o.nextFlip=o.flipEvery;
    }
    return o;
  }
  seedNpcs(){
    // 시작 화면부터 넓은 바다가 활기차도록 NPC 서퍼를 미리 배치(플레이어 진행선 앞쪽 z≥26)
    for(let i=0;i<SURF_NPC_TARGET;i++){
      const o=this.makeNpc(26+this.rng()*118,true);
      this.objects.push(o);
    }
  }
  ensureNpcs(){
    let n=0;for(const o of this.objects)if(o.npc&&!o.used)n++;
    let guard=0;
    while(n<SURF_NPC_TARGET&&guard++<40){
      const near=this.rng()<.5;
      // 스폰 여유: 가시 화면 앞쪽(약 121m) 바깥에서만 새로 등장해 갑자기 튀어나오지 않는다
      const z=this.distance+SURF_NPC_SPAWN_Z+this.rng()*55;
      const o=this.makeNpc(z,near);
      for(let k=0;k<6;k++){
        let bad=false;
        for(const b of this.objects){
          if(b.used||b===o)continue;
          if(Math.abs(b.z-o.z)<11&&Math.abs(b.x-o.x)<b.r+o.r+9){bad=true;break;}
        }
        if(!bad)break;
        o.x=clamp(o.x+(this.rng()<.5?-1:1)*(18+this.rng()*22),SURF_MIN_X+8,SURF_MAX_X-8);
        if(o.pattern==='pace'||o.pattern==='carve'){o.baseX=clamp(o.x,SURF_MIN_X+o.amp+2,SURF_MAX_X-o.amp-2);o.x=o.baseX+o.amp*Math.sin(o.phase);}
      }
      this.objects.push(o);n++;
    }
  }
  updateNpc(o,dt){
    o.age+=dt;
    if(o.dodgeT>0)o.dodgeT=Math.max(0,o.dodgeT-dt);
    if(o.bump>0)o.bump=Math.max(0,o.bump-dt*1.6);
    const p=o.pattern;
    if(p==='cross'){
      surfBounceStep(o,dt);o.z+=o.vz*dt;
    }else if(p==='carve'){
      const a=o.freq*o.age+o.phase;
      o.x=o.baseX+o.amp*Math.sin(a);o.vx=o.amp*o.freq*Math.cos(a);o.z+=o.vz*dt;
    }else if(p==='zigzag'){
      o.x+=o.vx*dt;
      if(o.x<SURF_MIN_X+6){o.x=SURF_MIN_X+6+(SURF_MIN_X+6-o.x);o.vx=Math.abs(o.vx);}
      if(o.x>SURF_MAX_X-6){o.x=SURF_MAX_X-6-(o.x-(SURF_MAX_X-6));o.vx=-Math.abs(o.vx);}
      if(o.age>=o.nextFlip){o.vx=-o.vx;o.nextFlip+=o.flipEvery;}
      o.z+=o.vz*dt;
    }else if(p==='pace'){
      const a=o.freq*o.age+o.phase;
      o.x=o.baseX+o.amp*Math.sin(a);o.vx=o.amp*o.freq*Math.cos(a);
      const dz=o.z-this.distance;
      let tv;
      if(dz>78)tv=0;
      else if(dz>42)tv=this.speed*.76;
      else if(dz>15)tv=this.speed*.995;
      else tv=this.speed*1.05;
      if(o.age>8)tv-=Math.min(12,(o.age-8)*1.4);
      o.vz+=(tv-o.vz)*Math.min(1,dt*2.2);
      o.z+=o.vz*dt;
    }else{
      if(o.vx)surfBounceStep(o,dt);
      if(o.vz)o.z+=o.vz*dt;
    }
    // 보드 방향(진행 각도) 부드럽게 추종
    const target=Math.atan2(o.vx,o.vz||0.0001);
    let d=target-(o.heading||0);while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;
    o.heading=(o.heading||0)+d*Math.min(1,dt*6);
    // 실시간 물보라(웨이크) 꼬리 기록 — 월드 좌표로 남아 카메라와 함께 흐른다
    o.wakeT=(o.wakeT||0)+dt;
    if(o.wakeT>=.11){
      o.wakeT=0;if(!o.wake)o.wake=[];
      o.wake.push({x:o.x,z:o.z});
      if(o.wake.length>11)o.wake.shift();
    }
  }
  placeItem(gap,z){
    const roll=this.rng();
    if(roll<.5)this.objects.push({x:gap,z:z+10,r:3.5,type:'shell',used:false});
    else if(roll<.56)this.objects.push({x:gap,z:z-6,r:5,type:'ramp',used:false});
    else if(roll<.615)this.objects.push({x:gap,z:z+10,r:3.8,type:'boost',used:false});
    else if(roll<.66&&this.lives<3)this.objects.push({x:gap,z:z+10,r:3.5,type:'heart',used:false});
  }
  // 넓은 바다 곳곳에도 아이템이 보이도록 플레이어 수역 근처 자유 수역에 추가 아이템을 흩뿌린다
  placeBonusItem(z,gap){
    const r=this.rng;
    for(let k=0;k<2;k++){
      if(r()>.58)continue;
      const bx=clamp(this.x+(r()*2-1)*52,16,SURF_MAX_X-6);
      const roll=r();
      let type=null,rad=3.5;
      if(roll<.72){type='shell';rad=3.5;}
      else if(roll<.84){type='boost';rad=3.8;}
      else if(roll<.92){type='ramp';rad=5;}
      else if(roll<.98&&this.lives<3){type='heart';rad=3.5;}
      if(!type)continue;
      const iz=z+(k===0?4:-8);
      let clear=true;
      for(const b of this.objects){
        if(b.used)continue;
        if(b.type==='gate'){
          if(Math.abs(b.z-iz)<8&&Math.abs(b.x-bx)<b.r+rad+5){clear=false;break;}
          continue;
        }
        if(Math.abs(b.z-iz)<b.r+rad+4&&Math.abs(b.x-bx)<b.r+rad+2){clear=false;break;}
        if(b.vx&&Math.abs(b.z-iz)<10){
          const eta=Math.max(0,(iz-this.distance)/Math.max(18,this.speed));
          const px=b.npc?b.x:surfWrapX(b.x,b.vx,eta);
          if(Math.abs(px-bx)<b.r+rad+6){clear=false;break;}
        }
      }
      if(clear)this.objects.push({x:bx,z:iz,r:rad,type,used:false});
    }
  }
  spawn(){
    // Each row has one wide navigable corridor(gap) meandering across the wide ocean.
    const r=this.rng,z=this.nextRow,dist=this.distance;
    const etaRow=Math.max(0,z-this._prevRowZ),maxShift=Math.min(64,SURF_STEER*etaRow/Math.max(20,this.speed)*.78);
    const gap=clamp(this._lastGap+(r()*2-1)*maxShift,26,SURF_WORLD_WIDTH-26);
    this._lastGap=gap;this._prevRowZ=z;
    const diff=this.mode==='classic'?Math.min(1,dist/1500):Math.min(1,dist/2400);
    const density=.36+.19*diff;
    const menu=this.obstacleMenu();
    let placed=0;
    for(let i=0;i<18;i++){
      const bx=18+i*19;
      if(r()>=density)continue;
      const type=surfPick(menu,r());
      const o=this.makeObstacle(type,bx+(r()-.5)*5,z);
      if(!o)continue;
      if(Math.abs(o.x-gap)<o.r+11)continue;
      if(o.vx){
        const eta=Math.max(0,(z-dist)/Math.max(18,this.speed));
        if(Math.abs(surfWrapX(o.x,o.vx,eta)-gap)<o.r+11)continue;
      }
      // 같은 행의 정적 장애물끼리 충분한 통과 간격(장애물 경계 사이 10 이상)을 보장한다
      if(!o.vx){
        let crowded=false;
        for(const b of this.objects){
          if(b.used||b.npc||b.vx||b.z!==z||b.type==='gate')continue;
          if(Math.abs(b.x-o.x)<o.r+b.r+10){crowded=true;break;}
        }
        if(crowded)continue;
      }
      this.objects.push(o);placed++;
    }
    if(!placed){
      this.objects.push({x:clamp(gap<=SURF_WORLD_WIDTH/2?gap+28:gap-28,SURF_MIN_X+4,SURF_MAX_X-4),z,r:4.5,type:'reef',used:false});
    }
    this.placeItem(gap,z);
    this.placeBonusItem(z,gap);
    const shrink=this.mode==='endless'?Math.min(6,dist/420):Math.min(3,dist/900);
    this.nextRow=z+23+r()*13-shrink;
  }
  spawnGate(){
    // 지그재그: 중앙 광장(월드 중심 180) 좌/우를 번갈아 세우는 깃발 게이트 쌍 + 통로 밖 약한 장애물
    const r=this.rng,z=this.nextGateZ,c=this._gateCenter;
    this._gateSide=-this._gateSide;
    const x=c+this._gateSide*(19+r()*7);
    const half=11;
    this.objects.push({x,z,r:half,type:'gate',used:false,done:false});
    this.placeItem(x,z);
    if(r()<.55){
      const side=x>c?-1:1;
      const type=surfPick(this.obstacleMenu(),r());
      const o=this.makeObstacle(type,clamp(x+side*(30+r()*8),16,SURF_MAX_X-6),z);
      if(o&&!o.vx&&Math.abs(o.x-x)>=o.r+half+8)this.objects.push(o);
      else if(o&&o.vx){
        const eta=Math.max(0,(z-this.distance)/Math.max(18,this.speed));
        if(Math.abs(surfWrapX(o.x,o.vx,eta)-x)>=o.r+half+8)this.objects.push(o);
      }
    }
    this.placeBonusItem(z,x);
    const shrink=Math.min(4,this.distance/900);
    this.nextGateZ=z+44+r()*8-shrink;
  }
  spawnScenery(){
    // 지그재그 모드: 게이트 통로(중앙 ±37) 밖 넓은 바다에도 섬·부표·유목·암초·소용돌이 풍경을 펼친다
    const r=this.rng,z=this.nextSceneryZ,c=this._gateCenter;
    const side=r()<.5?-1:1;
    const type=surfPick([['island',1.5],['buoy',2.2],['reef',1.8],['log',1.5],['whirlpool',1.0]],r());
    const o=this.makeObstacle(type,c+side*(48+r()*18),z);
    if(o){
      let bad=false;
      for(const b of this.objects){
        if(b.used)continue;
        if(Math.abs(b.z-o.z)<o.r+b.r+5&&Math.abs(b.x-o.x)<o.r+b.r+5){bad=true;break;}
      }
      if(!bad)this.objects.push(o);
    }
    this.nextSceneryZ=z+26+r()*18;
  }
  step(dt,{left=false,right=false,up=false,down=false,boost=false,steer:analog=null}={}){
    if(this.state!=='playing'||!Number.isFinite(dt)||dt<=0)return;
    dt=Math.min(dt,.05);this.t+=dt;
    if(boost&&!this._boostHeld)this.activateBoost();
    this._boostHeld=!!boost;
    if(this.boostTime>0)this.boostTime=Math.max(0,this.boostTime-dt);
    if(this.jumpTime>0)this.jumpTime=Math.max(0,this.jumpTime-dt);
    if(this.whirlTime>0)this.whirlTime=Math.max(0,this.whirlTime-dt);
    if(this.comboTimer>0){this.comboTimer-=dt;if(this.comboTimer<=0)this.combo=0;}
    const boosting=this.boostTime>0,airborne=this.jumpTime>0;
    const steer=airborne?26:this.whirlTime>0?28:SURF_STEER;
    // 아날로그(터치 드래그) 조향이 있으면 우선, 없으면 좌우 입력
    const raw=Number.isFinite(analog)?clamp(analog,-1,1):(right?1:0)-(left?1:0);
    const dirIn=Math.abs(raw)<.04?0:raw;
    // 다각도 카빙: 헤딩 목표(±SURF_HEADING_MAX)로 부드럽게 꺾는다
    this.headingTarget=dirIn*this.headingMax;
    const hr=airborne?6:this.whirlTime>0?6:SURF_HEADING_RATE;
    this.heading+=(this.headingTarget-this.heading)*Math.min(1,dt*hr);
    if(Math.abs(this.heading)<.05)this.heading=0;
    const hf=Math.abs(this.heading)/this.headingMax;
    // 정면(0°) 100%, 대각선 ~65%, 급회전(±62°) 100%의 steer — 43 m/s 상한은 그대로 유지
    const lateral=steer*Math.sin(this.heading*SURF_HEAD_RAD)/SURF_SIN_MAX;
    this.lateral=lateral;this.carve=hf;
    this.x=clamp(this.x+lateral*dt,SURF_MIN_X,SURF_MAX_X);
    if(this.nearMissT>0)this.nearMissT=Math.max(0,this.nearMissT-dt);
    // 카메라 추적: 플레이어를 부드럽게 따라가고, 이동 방향 쪽을 살짝 더 보여 준다(look-ahead)
    this.camLook+=(dirIn-this.camLook)*Math.min(1,dt*3.2);
    const camTarget=clamp(this.x-SURF_VIEW_SPAN/2+this.camLook*SURF_CAM_LEAD,0,SURF_WORLD_WIDTH-SURF_VIEW_SPAN);
    this.camX+=(camTarget-this.camX)*Math.min(1,dt*6.5);
    const base=this.mode==='classic'?28+Math.min(8,this.distance/190):this.mode==='endless'?28+Math.min(22,this.distance/140):28+Math.min(6,this.distance/260);
    let target;
    if(boosting)target=64;
    else if(this.whirlTime>0)target=Math.max(10,base*.34);
    else if(this.mode==='classic')target=up?43:down?17:base;
    else target=up?base*1.5:down?base*.62:base;
    // 급회전(카빙)은 약간의 감속을 만든다 — 정면일수록 최고 전진 속도
    if(!boosting)target*=1-.13*hf*hf;
    this.speed+=(target-this.speed)*Math.min(1,dt*(boosting?5:3));
    const last=this.distance;
    this.distance=Math.min(this.goal,this.distance+this.speed*dt);
    this.invincible=Math.max(0,this.invincible-dt);
    // 크라켄 거리: 정상 주행·가속·부스트로 벌어지고 느려지면 좁혀진다.
    let drift;
    if(boosting)drift=46;
    else if(this.whirlTime>0)drift=-9;
    else if(down)drift=-3.2;
    else if(up)drift=6.5;
    else drift=3.4-Math.min(1.4,this.distance/1200);
    if(this.mode==='endless')drift-=Math.min(.9,this.distance/2600);
    else if(this.mode==='zigzag')drift-=Math.min(.5,this.distance/3000);
    this.krakenGap=clamp(this.krakenGap+drift*dt,0,this.krakenMax);

    if(this.mode==='zigzag'){while(this.nextGateZ<this.distance+120)this.spawnGate();while(this.nextSceneryZ<this.distance+120)this.spawnScenery();}
    else{while(this.nextRow<this.distance+110)this.spawn();}
    for(const o of this.objects){
      if(o.npc)this.updateNpc(o,dt);
      else if(o.vx)surfBounceStep(o,dt);
    }
    this.ensureNpcs();

    for(const o of this.objects){
      if(o.type==='gate'){
        if(o.done||o.z<last||o.z>this.distance)continue;
        o.done=true;
        if(Math.abs(o.x-this.x)<=o.r+1.5){
          this.streak++;if(this.streak>this.bestStreak)this.bestStreak=this.streak;
          const gain=2+Math.min(6,this.streak-1);
          this.score+=gain;this.krakenGap=clamp(this.krakenGap+4,0,this.krakenMax);
          this.events.push({type:'gatepass',streak:this.streak,gain,x:o.x,z:o.z});
        }else{
          this.streak=0;
          this.events.push({type:'gatemiss',x:o.x,z:o.z});
        }
        continue;
      }
      if(o.used||o.z<last-2||o.z>this.distance+2||Math.abs(o.x-this.x)>o.r+2.2){
        // 아슬아슬 회피: 장애물이 플레이어 옆을 스쳐 지나간 순간(충돌 경계 밖 SURF_NEAR_MISS 안쪽)
        if(o.z>=last&&o.z<=this.distance&&!o.nearMissed&&!airborne&&!boosting&&SURF_HAZARD.includes(o.type)){
          const gapN=Math.abs(o.x-this.x)-o.r;
          if(gapN>2.2&&gapN<SURF_NEAR_MISS){
            o.nearMissed=true;this.nearMisses++;this.nearMissT=.8;this.score+=1;
            this.krakenGap=clamp(this.krakenGap+1.5,0,this.krakenMax);
            this.events.push({type:'nearmiss',kind:o.type,x:o.x,z:o.z,side:o.x>=this.x?1:-1});
          }
        }
        continue;
      }
      const kind=o.type;
      if(kind==='shell'){
        o.used=true;this.combo++;this.comboTimer=5;if(this.combo>this.bestCombo)this.bestCombo=this.combo;
        const gain=1+(this.combo>=2?Math.min(5,this.combo-1):0);this.score+=gain;
        this.events.push({type:'pickup',kind:'shell',gain,combo:this.combo,x:o.x,z:o.z});
        continue;
      }
      if(kind==='ramp'){
        o.used=true;
        if(!airborne&&!boosting){this.jumpTime=this.jumpDuration;this.events.push({type:'jump',x:o.x,z:o.z});}
        else{this.score+=1;this.events.push({type:'pickup',kind:'ramp',gain:1,x:o.x,z:o.z});}
        continue;
      }
      if(kind==='boost'){
        o.used=true;
        if(this.boosts<this.maxBoosts){this.boosts++;this.events.push({type:'pickup',kind:'boost',gain:0,x:o.x,z:o.z});}
        else{this.score+=3;this.events.push({type:'pickup',kind:'boostmax',gain:3,x:o.x,z:o.z});}
        continue;
      }
      if(kind==='heart'){
        o.used=true;
        if(this.lives<3){this.lives++;this.events.push({type:'pickup',kind:'heart',heal:true,x:o.x,z:o.z});}
        else{this.score+=5;this.events.push({type:'pickup',kind:'heart',gain:5,x:o.x,z:o.z});}
        continue;
      }
      if(kind==='whirlpool'){
        o.used=true;
        if(airborne||boosting||this.whirlTime>0)continue;
        this.whirlTime=this.whirlDuration;this.speed*=.55;this.invincible=Math.max(this.invincible,.9);this.combo=0;
        this.krakenGap=clamp(this.krakenGap-12,0,this.krakenMax);
        this.events.push({type:'whirl',x:o.x,z:o.z});
        if(this.krakenGap<=0){this.state='lost';this.lostReason='kraken';break;}
        continue;
      }
      // 단단한 장애물 (reef · buoy · island · log · surfer · boat)
      if(airborne||boosting){
        if(o.npc){
          // NPC 서퍼: 점프로 뛰어넘거나 부스트로 지나가면 안 사라지고 물보라만 튕긴다
          if((o.dodgeT||0)<=0){o.dodgeT=.9;o.bump=1;this.events.push({type:'dodge',kind,x:o.x,z:o.z});}
        }else{o.used=true;this.events.push({type:'dodge',kind,x:o.x,z:o.z});}
        continue;
      }
      if(this.invincible!==0)continue;
      o.used=true;this.lives--;this.invincible=1.6;this.combo=0;
      this.krakenGap=clamp(this.krakenGap-18,0,this.krakenMax);
      this.events.push({type:'hit',kind,x:o.x,z:o.z});
      if(this.lives<=0){this.state='lost';this.lostReason='lives';break;}
      if(this.krakenGap<=0){this.state='lost';this.lostReason='kraken';break;}
    }
    this.objects=this.objects.filter(o=>!o.used&&o.z>this.distance-25);
    if(this.state==='playing'&&this.krakenGap<=0){this.state='lost';this.lostReason='kraken';}
    if(this.state==='playing'&&this.distance>=this.goal)this.state='won';
  }
}

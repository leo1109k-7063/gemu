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
//  · 모드: classic(1,500m 완주) · endless(무한) · zigzag(연속 깃발 게이트)
//  · 장애물: reef · buoy · island · log · surfer · boat(동적) · whirlpool
//  · 아이템: shell · ramp(점프대) · boost(부스트 번개) · heart(하트)
//  · 크라켄 추격: krakenGap(0이면 잡힘 → lostReason='kraken')
//  · 모든 스폰 행은 이전 행에서 닿을 수 있는 위치에 넓은 통로(gap)를 보장한다.
// ─────────────────────────────────────────────────────────────────────────────
export const SURF_MODES = Object.freeze(['classic','endless','zigzag']);
export const SURF_GOAL = 1500;
export const SURF_KRAKEN_MAX = 60;
export const SURF_BOOST_MAX = 3;
export const SURF_BOOST_DURATION = 3.2;
export const SURF_JUMP_DURATION = 1.15;
export const SURF_WHIRL_DURATION = 1.0;
const SURF_STEER = 43;
const clamp=(v,lo,hi)=>v<lo?lo:v>hi?hi:v;
// 예측·실제 이동에 같이 쓰는 좌우 왕복 궤적 (6~94 구간)
function surfWrapX(x,vx,t){const lo=6,hi=94,span=hi-lo;let p=((x-lo)+vx*t)%(2*span);if(p<0)p+=2*span;return p<=span?lo+p:lo+2*span-p;}
function surfPick(list,r){let sum=0;for(const [,w] of list)sum+=w;let acc=0;const target=r*sum;for(const [k,w] of list){acc+=w;if(target<=acc)return k;}return list[list.length-1][0];}

export class CoastalRun {
  constructor(rng=Math.random, options={}){
    this.rng=rng;
    this.mode=SURF_MODES.includes(options?.mode)?options.mode:'classic';
    this.x=50;this.speed=28;this.distance=0;this.lives=3;this.score=0;
    this.goal=this.mode==='classic'?SURF_GOAL:Infinity;
    this.state='ready';this.objects=[];this.nextRow=45;this.invincible=0;this.t=0;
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
    this._gateSide=rng()<.5?-1:1;
    // 스폰 공정성 추적
    this._prevRowZ=0;this._lastGap=50;
    this.events=[];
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
    if(d>70||this.mode!=='classic')list.push(['surfer',1.35]);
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
      case 'island':return{...base,x:clamp(x,13,87),r:6.3+r()*2.1,seed:r()*6.283};
      case 'surfer':{const dir=r()<.5?-1:1;return{...base,r:3.2+r()*1.0,vx:dir*(5+r()*6),phase:r()*6.283};}
      case 'boat':{const dir=r()<.5?-1:1;return{...base,r:4.4+r()*1.2,vx:dir*(6+r()*5),phase:r()*6.283};}
      case 'whirlpool':return{...base,x:clamp(x,13,87),r:6.2+r()*1.8,spin:r()*6.283};
    }
    return null;
  }
  // 통로(gap)에 아이템 하나를 놓는다 · rng 소비 순서는 테스트 재현을 위해 고정
  placeItem(gap,z){
    const roll=this.rng();
    if(roll<.5)this.objects.push({x:gap,z:z+10,r:3.5,type:'shell',used:false});
    else if(roll<.56)this.objects.push({x:gap,z:z-6,r:5,type:'ramp',used:false});
    else if(roll<.615)this.objects.push({x:gap,z:z+10,r:3.8,type:'boost',used:false});
    else if(roll<.66&&this.lives<3)this.objects.push({x:gap,z:z+10,r:3.5,type:'heart',used:false});
  }
  spawn(){
    // Each row has one wide navigable corridor, reachable from the previous row's corridor.
    const r=this.rng,z=this.nextRow,dist=this.distance;
    const etaRow=Math.max(0,z-this._prevRowZ),maxShift=Math.min(64,SURF_STEER*etaRow/Math.max(20,this.speed)*.78);
    const gap=clamp(this._lastGap+(r()*2-1)*maxShift,18,82);
    this._lastGap=gap;this._prevRowZ=z;
    const diff=this.mode==='classic'?Math.min(1,dist/1500):Math.min(1,dist/2400);
    const density=.44+.2*diff;
    const menu=this.obstacleMenu();
    let placed=0;
    for(const bx of [9,25,42,59,75,91]){
      if(r()>=density)continue;
      const type=surfPick(menu,r());
      const o=this.makeObstacle(type,bx+(r()-.5)*5,z);
      if(!o)continue;
      if(Math.abs(o.x-gap)<o.r+11)continue;
      if(o.vx){
        const eta=Math.max(0,(z-dist)/Math.max(18,this.speed));
        if(Math.abs(surfWrapX(o.x,o.vx,eta)-gap)<o.r+11)continue;
      }
      this.objects.push(o);placed++;
    }
    if(!placed){
      // 홀수 판이어도 최소 하나의 암초는 두되, 통로 반대편(±28)에 두어 길을 막지 않는다.
      this.objects.push({x:gap<=50?gap+28:gap-28,z,r:4.5,type:'reef',used:false});
    }
    this.placeItem(gap,z);
    const shrink=this.mode==='endless'?Math.min(6,dist/420):Math.min(3,dist/900);
    this.nextRow=z+23+r()*13-shrink;
  }
  spawnGate(){
    // 지그재그: 좌/우를 번갈아 세우는 깃발 게이트 쌍 + 게이트 통로 밖에만 놓는 약한 장애물
    const r=this.rng,z=this.nextGateZ;
    this._gateSide=-this._gateSide;
    const x=50+this._gateSide*(19+r()*7);
    const half=11;
    this.objects.push({x,z,r:half,type:'gate',used:false,done:false});
    this.placeItem(x,z);
    if(r()<.5){
      const side=x>50?-1:1;
      const type=surfPick(this.obstacleMenu(),r());
      const o=this.makeObstacle(type,clamp(x+side*(30+r()*8),8,92),z);
      if(o&&!o.vx&&Math.abs(o.x-x)>=o.r+half+8)this.objects.push(o);
      else if(o&&o.vx){
        const eta=Math.max(0,(z-this.distance)/Math.max(18,this.speed));
        if(Math.abs(surfWrapX(o.x,o.vx,eta)-x)>=o.r+half+8)this.objects.push(o);
      }
    }
    const shrink=Math.min(4,this.distance/900);
    this.nextGateZ=z+44+r()*8-shrink;
  }
  step(dt,{left=false,right=false,up=false,down=false,boost=false}={}){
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
    this.x=clamp(this.x+((right?1:0)-(left?1:0))*steer*dt,4,96);
    const base=this.mode==='classic'?28+Math.min(8,this.distance/190):this.mode==='endless'?28+Math.min(22,this.distance/140):28+Math.min(6,this.distance/260);
    let target;
    if(boosting)target=64;
    else if(this.whirlTime>0)target=Math.max(10,base*.34);
    else if(this.mode==='classic')target=up?43:down?17:base;
    else target=up?base*1.5:down?base*.62:base;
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

    if(this.mode==='zigzag'){while(this.nextGateZ<this.distance+120)this.spawnGate();}
    else{while(this.nextRow<this.distance+110)this.spawn();}
    for(const o of this.objects){if(o.vx)o.x=surfWrapX(o.x,o.vx,dt);}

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
      if(o.used||o.z<last-2||o.z>this.distance+2||Math.abs(o.x-this.x)>o.r+2.2)continue;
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
      if(airborne||boosting){o.used=true;this.events.push({type:'dodge',kind,x:o.x,z:o.z});continue;}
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

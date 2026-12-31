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
export class CoastalRun {
  constructor(rng=Math.random){this.rng=rng;this.x=50;this.speed=28;this.distance=0;this.lives=3;this.score=0;this.goal=1500;this.state='ready';this.objects=[];this.nextRow=45;this.invincible=0;this.t=0;}
  spawn(){
    // Each row has one wide navigable corridor. Positions are world metres ahead.
    const gap=18+this.rng()*64, safe=19;
    for(let x of [9,25,42,59,75,91]){
      if(Math.abs(x-gap)<safe)continue;
      if(this.rng()<.45)continue;
      this.objects.push({x:x+(this.rng()-.5)*5,z:this.nextRow,r:3.6+this.rng()*3.2,type:this.rng()<.5?'reef':'buoy',used:false});
    }
    if(this.rng()<.55)this.objects.push({x:gap,z:this.nextRow+10,r:3.5,type:'shell',used:false});
    this.nextRow+=23+this.rng()*13;
  }
  step(dt,{left=false,right=false,up=false,down=false}={}){
    if(this.state!=='playing'||!Number.isFinite(dt)||dt<=0)return;
    dt=Math.min(dt,.05);this.t+=dt;
    const target=up?43:down?17:28+Math.min(8,this.distance/190);
    this.speed+=(target-this.speed)*Math.min(1,dt*3);
    const last=this.distance;
    this.distance=Math.min(this.goal,this.distance+this.speed*dt);
    this.x=Math.max(4,Math.min(96,this.x+((right?1:0)-(left?1:0))*43*dt));
    this.invincible=Math.max(0,this.invincible-dt);
    while(this.nextRow<this.distance+110)this.spawn();
    for(const o of this.objects){
      if(o.used||o.z<last-2||o.z>this.distance+2||Math.abs(o.x-this.x)>o.r+2.2)continue;
      if(o.type==='shell'){o.used=true;this.score++;}
      else if(this.invincible===0){o.used=true;this.lives--;this.invincible=1.6;if(this.lives<=0){this.state='lost';break;}}
    }
    this.objects=this.objects.filter(o=>!o.used&&o.z>this.distance-25);
    if(this.state==='playing'&&this.distance>=this.goal)this.state='won';
  }
}

// Shared procedural character locomotion and reversible car boarding.
// Values use metres, seconds and radians; output objects may be reused.
export const WALK_SPEED=1.8, RUN_SPEED=4.8, SPRINT_SPEED=7.2;
export const BOARD_SECONDS=2.25;
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
export const smooth=n=>{n=clamp(n);return n*n*(3-2*n)};
const mix=(a,b,t)=>a+(b-a)*t;
export function approachSpeed(current,target,dt){
 const rate=target>current?5.8:9.5;
 return current+clamp(target-current,-rate*dt,rate*dt);
}
export function gaitDistance(speed,running){
 return running?mix(1.5,2.45,clamp((speed-2)/5.2)):0.97;
}
// Stand clear of the driver's door; this point is outside the car silhouette.
export function standPoint(p){return {x:p.side*(p.doorX+.76),z:p.doorZ-.25};}
// Compute approach using short, collision-tested paths around a conservative car rectangle.
// The player's actual start is preserved; no automatic teleport.
export function approachPath(start,end,width,length,clear){
 const hx=width/2+.36,hz=length/2+.36;
 const corners=[{x:-hx,z:-hz},{x:-hx,z:hz},{x:hx,z:hz},{x:hx,z:-hz}];
 const nodes=[start,end,...corners], n=nodes.length;
 const edge=(a,b)=>{
  const d=Math.hypot(a.x-b.x,a.z-b.z), steps=Math.max(1,Math.ceil(d/.16));
  for(let i=1;i<=steps;i++){
   const t=i/steps,x=mix(a.x,b.x,t),z=mix(a.z,b.z,t);
   if(Math.abs(x)<hx-.04&&Math.abs(z)<hz-.04)return Infinity;
   if(!clear(x,z))return Infinity;
  }
  return d;
 };
 const dist=nodes.map(()=>Infinity),prev=nodes.map(()=>-1),done=nodes.map(()=>false);dist[0]=0;
 for(let k=0;k<n;k++){
  let i=-1;for(let j=0;j<n;j++)if(!done[j]&&(i<0||dist[j]<dist[i]))i=j;
  if(i<0||!Number.isFinite(dist[i])||i===1)break;done[i]=true;
  for(let j=1;j<n;j++)if(!done[j]&&i!==j){const d=dist[i]+edge(nodes[i],nodes[j]);if(d<dist[j]){dist[j]=d;prev[j]=i}}
 }
 if(!Number.isFinite(dist[1]))return null;
 const path=[];for(let i=1;i>=0;i=prev[i]){path.unshift(nodes[i]);if(i===0)break;}
 return path;
}
// Keyframes: reach, clear doorway, duck and lift leg, settle, shut door.
// Replaying in reverse produces a matching exit. Poses are sampled with no per-frame arrays.
const KEYS=[
 // time, side fraction, seat turn, sit, duck, reach, step, door
 [0,0,0,0,0,0,0,0],
 [.34,0,0,0,.08,1,0,.15],
 [.75,.06,.1,.05,.16,.8,0,1],
 [1.08,.32,.35,.46,.82,.35,1,1],
 [1.55,.86,.85,.92,1,0,.50,1],
 [1.82,1,1,1,.28,0,0,1],
 [2.25,1,1,1,0,0,0,0]
];
export function sampleBoard(p,time,out={}){
 time=clamp(time,0,BOARD_SECONDS);
 let i=0;while(i<KEYS.length-2&&time>KEYS[i+1][0])i++;
 const a=KEYS[i],b=KEYS[i+1],t=smooth((time-a[0])/(b[0]-a[0]));
 const u=mix(a[1],b[1],t),turn=mix(a[2],b[2],t);
 out.x=mix(p.side*(p.doorX+.76),p.seatX,u);
 out.z=mix(p.doorZ-.25,p.seatZ,u);
 out.yaw=-p.side*Math.PI/2*(1-turn);
 out.sit=mix(a[3],b[3],t);out.duck=mix(a[4],b[4],t);
 out.reach=mix(a[5],b[5],t);out.step=mix(a[6],b[6],t);
 out.door=mix(a[7],b[7],t);out.inside=u;
 return out;
}

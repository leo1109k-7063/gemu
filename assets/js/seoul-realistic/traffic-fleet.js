// Shared open-world traffic. All traffic car identities originate in VEHICLE_MAP.
// Far visuals are baked from exactly the same makeCar meshes; near full models
// and occupants can be transferred, without changing colour/model, to the player.
import * as T from '../landing/vendor/three.module.min.js';
import {VEHICLE_MAP} from '../vehicles/data.js?v=20261229cars6';
import {makeCar} from '../vehicles/model.js?v=20270101motion1';
import {createAvatar} from './avatar.js?v=20270101motion1';
import {getPhysics} from './vehicle-physics.js?v=20261230gta1';
import {TRAFFIC_LODS} from './traffic-lod-data.js?v=20270101traffic2';
import {bodyOf,obbContact,brakeTarget,moveTowardSpeed} from './openworld-physics.js?v=20270101traffic2';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t;
const ids=Object.keys(TRAFFIC_LODS), weighted=['avante','avante','sonata','sonata','grandeur','tucson','tucson','carnival','ray','sorento'];
const colours=[0xe8e8e8,0x25282b,0x929ca4,0xa9a59c,0x374b64,0x585b60,0x7e4548];
const driverPresets=['hood','suit','casual','vice'];
const skin=[0xc8a486,0xe2bca1,0xa87958,0xd1a88a];
const shirt=[0x304763,0x49565a,0xe1d8c7,0x73565a];
const rand=a=>a[Math.floor(Math.random()*a.length)];
export function disposeTrafficModel(model){
 const g=new Set(),m=new Set(),tex=new Set();
 model.g.removeFromParent();
 model.g.traverse(o=>{if(o.isMesh){g.add(o.geometry);for(const a of [].concat(o.material))if(a)m.add(a);}});
 for(const a of g)a?.dispose();
 for(const a of m){for(const v of Object.values(a))if(v?.isTexture)tex.add(v);a.dispose();}
 for(const t of tex)t.dispose();
}
function decode(x){
 const g=new T.BufferGeometry(),p=new Float32Array(x.p.length);
 for(let i=0;i<p.length;i++)p[i]=x.p[i]*.001;
 g.setAttribute('position',new T.BufferAttribute(p,3));g.setIndex(x.i);g.computeVertexNormals();
 if(x.c){const c=new Float32Array(x.c.length*3),tmp=new T.Color();for(let i=0;i<x.c.length;i++){tmp.setHex(x.c[i]);c[i*3]=tmp.r;c[i*3+1]=tmp.g;c[i*3+2]=tmp.b;}g.setAttribute('color',new T.BufferAttribute(c,3));}
 g.computeBoundingSphere();return g;
}
export function sampleTrafficRoad(s,d){
 if(d<=s[0].dist)return s[0];if(d>=s.at(-1).dist)return s.at(-1);
 let l=0,r=s.length-1;while(r-l>1){const m=(l+r)>>1;if(s[m].dist<=d)l=m;else r=m;}
 const a=s[l],b=s[r],u=(d-a.dist)/Math.max(.001,b.dist-a.dist);
 let tx=mix(a.tx,b.tx,u),tz=mix(a.tz,b.tz,u),len=Math.hypot(tx,tz)||1;tx/=len;tz/=len;
 return {x:mix(a.x,b.x,u),y:mix(a.y,b.y,u),z:mix(a.z,b.z,u),tx,tz,nx:-tz,nz:tx,dist:d,ground:a.ground&&b.ground};
}
export function createOpenTraffic(group,roadInfos,opts={}){
 const mobile=!!opts.mobile,N=opts.count??(mobile?36:84);
 const spawn=opts.spawn||{x:0,z:190},sample=opts.sample||sampleTrafficRoad;
 const drivable=roadInfos.filter(r=>r.samples?.length>1&&!r.def.walkOnly&&r.def.kind!=='alley'&&r.length>=7&&(r.def.oneway?(r.def.lanes||1)>=1&&(r.width||r.def.width||6)>=2.7:(r.def.lanes||2)>=2&&(r.width||r.def.width||6)>=4.8));
 const spawnGrid=new Map(),endGrid=new Map(),cell=110;
 const key=(x,z,size=cell)=>Math.floor(x/size)+','+Math.floor(z/size);
 const add=(m,k,v)=>{let a=m.get(k);if(!a)m.set(k,a=[]);a.push(v);};
 const half=r=>Math.max(1,r.def.oneway?r.def.lanes:Math.floor(r.def.lanes/2));
 const width=r=>r.def.laneW||Math.max(2.6,Math.min(3.4,(r.width||r.def.width||6)/Math.max(2,r.def.lanes||2)));
 const laneOffset=(r,dir,lane)=>r.def.oneway?-(r.hw||r.width*.5)+(lane+.5)*width(r):dir*((r.medianW||0)*.5+(lane+.5)*width(r));
 const canDir=(r,d)=>d===1||!r.def.oneway;
 const junction=(r,s)=>r.cuts?.some(([a,b])=>s>a-6&&s<b+6);
 for(const r of drivable){
  for(const dir of [1,-1])if(canDir(r,dir)){const p=dir===1?r.samples[0]:r.samples.at(-1);add(endGrid,key(p.x,p.z,10),{r,dir,p});}
  if(r.length<46)continue;
  for(let d=12;d<r.length-10;d+=Math.max(15,r.length/25)){if(junction(r,d))continue;const p=sample(r.samples,d);add(spawnGrid,key(p.x,p.z),{r,d,x:p.x,z:p.z});}
 }
 const fleet=[],bodies=[],tmp=new T.Object3D(),col=new T.Color();tmp.rotation.order='YXZ';
 const headGeo=new T.SphereGeometry(.105,8,6),torsoGeo=new T.BoxGeometry(.29,.38,.19),headMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.9}),shirtMat=headMat.clone();
 const headBatch=new T.InstancedMesh(headGeo,headMat,Math.max(1,N)),torsoBatch=new T.InstancedMesh(torsoGeo,shirtMat,Math.max(1,N));
 headBatch.frustumCulled=torsoBatch.frustumCulled=false;group.add(headBatch,torsoBatch);
 const mats={paint:new T.MeshStandardMaterial({color:0xffffff,roughness:.42,metalness:.3,side:T.DoubleSide}),
 detail:new T.MeshStandardMaterial({vertexColors:true,roughness:.7,side:T.DoubleSide}),
 glass:new T.MeshStandardMaterial({vertexColors:true,roughness:.27,transparent:true,opacity:.49,depthWrite:false,side:T.DoubleSide})};
 const batches=new Map();
 // Instanced matrices compacted each frame; budget is total N not N per type.
 for(const id of ids){
  const o={};for(const [k,mesh] of Object.entries(TRAFFIC_LODS[id].parts)){const m=new T.InstancedMesh(decode(mesh),mats[k],Math.max(1,N));m.count=0;m.frustumCulled=false;group.add(m);o[k]=m;}batches.set(id,o);
 }
 let elapsed=0,paused=false,night=0,lastStream=-10,focus={...spawn},nextDetailAt=0,uid=0;
 let obstacleProvider=()=>[],playerProvider=()=>null;
 const fullLimit=mobile?1:2,visibleDistance=mobile?195:280;
 const fulls=new Set();let remoteRendered=0;
 const wheelA=new T.Vector3(),wheelB=new T.Vector3(),worldPos=new T.Vector3(),pose={};
 function location(c){
  if(c.link){
   const l=c.link,t=clamp(l.t,0,1),u=1-t;
   return {x:u*u*l.a.x+2*u*t*l.mid.x+t*t*l.b.x,y:mix(l.a.y,l.b.y,t),z:u*u*l.a.z+2*u*t*l.mid.z+t*t*l.b.z,
    heading:Math.atan2(2*u*(l.mid.x-l.a.x)+2*t*(l.b.x-l.mid.x),2*u*(l.mid.z-l.a.z)+2*t*(l.b.z-l.mid.z))};
  }
  const p=sample(c.info.samples,c.s),o=laneOffset(c.info,c.dir,c.lane);
  const x=p.x+p.nx*o,z=p.z+p.nz*o,y=opts.groundY&&p.ground?opts.groundY(x,z):p.y;
  return {x,y,z,heading:Math.atan2(p.tx*c.dir,p.tz*c.dir)};
 }
 function sync(c){
  const p=location(c),b=c.body;
  let pitch=0,steer=0;
  if(c.link){const l=c.link;pitch=-Math.atan2(l.b.y-l.a.y,Math.max(.5,l.len));}
  else {const h=c.def.WB*.5,front=sample(c.info.samples,clamp(c.s+c.dir*h,0,c.info.length)),rear=sample(c.info.samples,clamp(c.s-c.dir*h,0,c.info.length));pitch=-Math.atan2(front.y-rear.y,c.def.WB);const turn=Math.atan2(front.tx*c.dir,front.tz*c.dir)-Math.atan2(rear.tx*c.dir,rear.tz*c.dir);steer=clamp(Math.atan2(Math.sin(turn),Math.cos(turn))*2,-.75,.75);}
  Object.assign(b,p,{pitch,steer,yaw:p.heading,speed:c.speed,vx:Math.sin(p.heading)*c.speed,vz:Math.cos(p.heading)*c.speed,dir:c.dir,laneIdx:c.lane,s:c.s,road:c.info.def.name,roadId:c.info.def.id,roadLen:c.info.length,wheelBottom:p.y,roadSurfaceY:p.y});
 }
 function desired(c){const k=c.info.def.kind,v=(c.info.def.speed|| (k==='expressway'?90:k==='arterial'?50:35))/3.6;return Math.min(v,c.physics.vmaxMs)*(c.speedFactor||.84);}
 function nearbySamples(px,pz,min,max){
  const a=[];for(let ix=Math.floor((px-max)/cell);ix<=Math.floor((px+max)/cell);ix++)for(let iz=Math.floor((pz-max)/cell);iz<=Math.floor((pz+max)/cell);iz++){
   for(const p of spawnGrid.get(ix+','+iz)||[]){const d=Math.hypot(p.x-px,p.z-pz);if(d>=min&&d<=max)a.push(p);}
  }return a;
 }
 function removeFull(c,keep=false){
  if(!c.model)return;
  fulls.delete(c);
  if(!keep){disposeTrafficModel(c.model);c.driverRig?.releaseOutfit();c.driverRig?.group.removeFromParent();}
  c.model=null;c.driverRig=null;
 }
 function spawnCar(c,px,pz,min=35,max=270){
  const near=nearbySamples(px,pz,min,max);if(!near.length)return false;
  for(let k=0;k<24;k++){
   const opt=rand(near),r=opt.r,id=rand(weighted),def=VEHICLE_MAP[id],phys=getPhysics(id);if(!phys)continue;
   const dir=r.def.oneway?1:(Math.random()<.5?1:-1),lane=Math.floor(Math.random()*half(r)),s=opt.d;
   const p=sample(r.samples,s),o=laneOffset(r,dir,lane),x=p.x+p.nx*o,z=p.z+p.nz*o;
   if(fleet.some(q=>q!==c&&q.active&&Math.abs(q.body.y-p.y)<2&&Math.hypot(x-q.body.x,z-q.body.z)<(q.def.L+def.L)*.5+3))continue;
   if(obstacleProvider().some(q=>Math.abs(q.y-p.y)<2&&Math.hypot(x-q.x,z-q.z)<7))continue;
   removeFull(c);const i=++uid,driver=i%4,color=rand(colours);
   Object.assign(c,{id:i,active:true,info:r,dir,lane,s,def,physics:phys,color,driverPreset:driverPresets[driver],driver,link:null,next:null,speedFactor:.68+Math.random()*.27,holdUntil:0,respawnAt:0,deadAt:0,wheel:0});
   c.speed=desired(c)*.65;
   c.body=bodyOf(x,z,p.y,Math.atan2(p.tx*dir,p.tz*dir),def.W,def.L,def.H,phys.massKg);
   Object.assign(c.body,{id:i,i:c.slot,type:id,modelId:id,name:def.name,def,len:def.L,color,occupied:true});
   sync(c);return true;
  }return false;
 }
 for(let i=0;i<N;i++){const c={slot:i,active:false,respawnAt:0};fleet.push(c);spawnCar(c,spawn.x,spawn.z,28,320);}
 function route(c){
  const p=c.dir===1?c.info.samples.at(-1):c.info.samples[0],fx=p.tx*c.dir,fz=p.tz*c.dir;
  const choices=[];
  for(let ix=Math.floor((p.x-8)/10);ix<=Math.floor((p.x+8)/10);ix++)for(let iz=Math.floor((p.z-8)/10);iz<=Math.floor((p.z+8)/10);iz++)
   for(const o of endGrid.get(ix+','+iz)||[]){
    if(o.r===c.info||Math.abs(o.p.y-p.y)>1.7||Math.hypot(o.p.x-p.x,o.p.z-p.z)>7.5)continue;
    const nx=o.p.tx*o.dir,nz=o.p.tz*o.dir,dot=fx*nx+fz*nz,cross=fx*nz-fz*nx;
    if(dot<-.52)continue;
    const intent=cross<-.42?'left':cross>.42?'right':'straight';
    if(intent==='left'&&c.lane!==0)continue;
    if(intent==='left'&&c.info.signals?.some(a=>a.dir===c.dir&&Math.abs(a.d-p.dist)<65&&a.shape!=='four'))continue;
    choices.push({...o,intent,weight:dot>.8?4:1});
   }
  if(!choices.length)return null;
  let n=Math.random()*choices.reduce((s,o)=>s+o.weight,0);for(const o of choices){n-=o.weight;if(n<=0)return o;}return choices.at(-1);
 }
 function startLink(c,o){
  const a=location(c),s=o.dir===1?0:o.r.length,p=sample(o.r.samples,s),lane=clamp(c.lane,0,half(o.r)-1),off=laneOffset(o.r,o.dir,lane);
  const b={x:p.x+p.nx*off,y:p.y,z:p.z+p.nz*off},distance=Math.hypot(a.x-b.x,a.z-b.z);
  const mid={x:(a.x+b.x)*.5+Math.sin(a.heading)*Math.min(3,distance*.28),z:(a.z+b.z)*.5+Math.cos(a.heading)*Math.min(3,distance*.28)};
  c.link={a,b,mid,t:0,len:Math.max(1.5,distance*1.15),o,lane,s};c.next=null;
 }
 function advance(c,dt){
  let step=c.speed*dt;
  if(c.link){const l=c.link;l.t+=step/l.len;if(l.t>=1){c.info=l.o.r;c.dir=l.o.dir;c.lane=l.lane;c.s=l.s;c.link=null;}return;}
  const remaining=c.dir===1?c.info.length-c.s:c.s;
  if(remaining<70&&c.next===null)c.next=route(c)||false;
  c.s+=c.dir*Math.min(step,remaining);
  if(remaining<=step+.01){if(c.next)startLink(c,c.next);else {c.speed=0;if(!c.deadAt)c.deadAt=elapsed;}}
 }
 function driverPose(c,dt){
  const model=c.model,rig=c.driverRig,b=c.body,p=model.boardingPoints.find(p=>p.front&&p.side<0);if(!p)return;
  model.g.position.set(b.x,b.y,b.z);model.g.rotation.order='YXZ';model.g.rotation.set(b.pitch||0,b.heading,0);model.g.visible=true;
  model.update(dt,{rolling:c.speed>.1,steer:b.steer||0,lights:night>.2,time:elapsed,signal:c.next?.intent==='left'?'left':c.next?.intent==='right'?'right':'off'});
  c.wheel-=c.speed*dt/Math.max(.2,c.def.r);for(const w of model.wheels)w.spin.rotation.x=c.wheel;
  const scale=rig.model.scale.y;worldPos.set(p.seatX,p.seatY+.075*scale-.59*scale,p.seatZ);model.g.localToWorld(worldPos);
  rig.group.position.copy(worldPos);rig.group.rotation.y=b.heading;rig.group.visible=true;
  pose.sit=1;pose.duck=0;pose.legDown=(p.seatY+.075*scale-p.floorY-.10*scale)/scale;pose.legForward=.41;pose.roofDuck=clamp(Math.acos(clamp((p.ceiling-p.seatY-.27*scale)/(.54*scale),0,1))-.08,0,.66);
  model.steering.localToWorld(wheelA.set(-.115,0,0));model.steering.localToWorld(wheelB.set(.115,0,0));pose.wheelL=wheelA;pose.wheelR=wheelB;
  rig.boardPose(dt,pose);
 }
 function ensureFull(c,force=false){
  if(c.model)return true;
  if(!force&&elapsed<nextDetailAt)return false;
  if(fulls.size>=fullLimit){let victim=null,far=-1;for(const q of fulls){const d=Math.hypot(q.body.x-focus.x,q.body.z-focus.z);if(d>far){far=d;victim=q;}}if(!force&&far<Math.hypot(c.body.x-focus.x,c.body.z-focus.z)+6)return false;if(victim)removeFull(victim);}
  c.model=makeCar({...c.def,color:'#'+c.color.toString(16).padStart(6,'0')});
  c.model.g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  c.driverRig=createAvatar({preset:c.driverPreset});c.driverRig.setLOD(1);
  group.add(c.model.g,c.driverRig.group);fulls.add(c);nextDetailAt=elapsed+1.0;driverPose(c,0);return true;
 }
 function render(dt){
  const cursors=new Map(ids.map(id=>[id,0]));let people=0,near=null,nearD=Infinity;
  const player=playerProvider()||focus;
  for(const c of fleet){
   if(!c.active)continue;const b=c.body,d=Math.hypot(b.x-focus.x,b.z-focus.z),pd=Math.hypot(b.x-player.x,b.z-player.z);
   if(c.model&&pd>29)removeFull(c);
   if(!c.model&&pd<18&&Math.abs((player.y??b.y)-b.y)<3&&pd<nearD){near=c;nearD=pd;}
   }
  if(near&&elapsed>=nextDetailAt)ensureFull(near);
  for(const c of fleet){
   if(!c.active)continue;const b=c.body,d=Math.hypot(b.x-focus.x,b.z-focus.z);
   if(c.model){driverPose(c,dt);continue;}if(d>visibleDistance)continue;
   tmp.position.set(b.x,b.y,b.z);tmp.rotation.set(b.pitch||0,b.heading,0);tmp.scale.set(1,1,1);tmp.updateMatrix();
   const batch=batches.get(c.def.id),i=cursors.get(c.def.id);cursors.set(c.def.id,i+1);
   for(const m of Object.values(batch))m.setMatrixAt(i,tmp.matrix);
   batch.paint.setColorAt(i,col.setHex(c.color));
   const seat=TRAFFIC_LODS[c.def.id].point;
   worldPos.set(seat.seatX,Math.min(seat.ceiling-.12,seat.seatY+.70),seat.seatZ).applyMatrix4(tmp.matrix);
   tmp.position.copy(worldPos);tmp.updateMatrix();headBatch.setMatrixAt(people,tmp.matrix);headBatch.setColorAt(people,col.setHex(skin[c.driver]));
   tmp.position.y-=Math.min(seat.ceiling-.12,seat.seatY+.70)-seat.seatY-.31;tmp.updateMatrix();torsoBatch.setMatrixAt(people,tmp.matrix);torsoBatch.setColorAt(people++,col.setHex(shirt[c.driver]));
  }

  for(const [id,batch] of batches){for(const [k,m] of Object.entries(batch)){m.count=cursors.get(id);m.instanceMatrix.needsUpdate=true;if(k==='paint'&&m.instanceColor)m.instanceColor.needsUpdate=true;}}
  remoteRendered=people;headBatch.count=torsoBatch.count=people;for(const m of [headBatch,torsoBatch]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
 }
 function tick(dt){
  bodies.length=0;for(const c of fleet)if(c.active)bodies.push(c.body);
  const player=playerProvider(),owned=obstacleProvider(),obstacles=bodies.concat(owned);
  for(const c of fleet){
   if(!c.active)continue;const b=c.body,remaining=c.dir===1?c.info.length-c.s:c.s;
   if(!c.link&&remaining<70&&c.next===null)c.next=route(c)||false;
   let target=desired(c),stopGap=Infinity;
   if(c.link)target=Math.min(target,5.0);
   if(c.holdUntil>elapsed)target=0;
   if(!c.link){
    if(c.next===false){stopGap=Math.min(stopGap,Math.max(0,remaining-.1));if(remaining<.3&&!c.deadAt)c.deadAt=elapsed;}
    for(const a of c.info.signals||[]){
     if(a.dir!==c.dir)continue;
     const gap=(a.d-c.s)*c.dir-c.def.L*.5-.6;
     const intended=c.next&&Math.abs(a.d-(c.dir===1?c.info.length:0))<60?c.next.intent:'straight';
     // Right turns wait for straight green as a conservative game convention.
     const ph=opts.signalPhase?.(a,elapsed,intended==='left'?'left':'straight')||'green';
     if(gap>=-.10&&ph!=='green')stopGap=Math.min(stopGap,Math.max(0,gap));
    }
    if(junction(c.info,c.s))target=Math.min(target,7);
   }
   const forwardX=Math.sin(b.heading),forwardZ=Math.cos(b.heading);
   for(const o of obstacles){
    if(o===b||Math.abs(b.y-o.y)>2)continue;
    const dx=o.x-b.x,dz=o.z-b.z;if(Math.abs(dx)>36||Math.abs(dz)>36)continue;
    const f=dx*forwardX+dz*forwardZ,lat=Math.abs(dx*forwardZ-dz*forwardX),w=o.width||o.def?.W||1.9,l=o.length||o.def?.L||4.5;
    if(f>0&&lat<(w+c.def.W)*.52+.15)stopGap=Math.min(stopGap,Math.max(0,f-(l+c.def.L)*.5-1.9));
   }
   if(player&&!player.inCar&&Math.abs(player.y-b.y)<1.8){const dx=player.x-b.x,dz=player.z-b.z,f=dx*forwardX+dz*forwardZ,lat=Math.abs(dx*forwardZ-dz*forwardX);if(f>0&&lat<c.def.W*.5+.65)stopGap=Math.min(stopGap,Math.max(0,f-c.def.L*.5-1.3));}
   target=brakeTarget(target,stopGap,3.4);
   c.speed=moveTowardSpeed(c.speed,target,dt,2.25,5.2);
   const oldS=c.s,oldLink=c.link,oldT=oldLink?.t,oldInfo=c.info,oldDir=c.dir,oldLane=c.lane,oldNext=c.next;
   // Enforce the stop-line front bumper (even at a delayed frame).
   const travel=Math.min(c.speed*dt,stopGap);if(stopGap<.005)c.speed=0;
   const keepSpeed=c.speed;if(dt>0)c.speed=travel/dt;advance(c,dt);c.speed=keepSpeed;
   const pos=location(c),ghost={...b,...pos};
   let blocked=false;
   for(const o of obstacles){if(o===b)continue;if(obbContact(ghost,o,.08)){blocked=true;break;}}
   if(blocked){c.s=oldS;c.info=oldInfo;c.dir=oldDir;c.lane=oldLane;c.next=oldNext;c.link=oldLink;if(oldLink)oldLink.t=oldT;c.speed=0;}
   sync(c);
  }
 }
 function update(raw,focusPos){
  const dt=Math.min(.10,Math.max(0,raw||0));elapsed+=dt;
  if(focusPos){focus.x=focusPos.x;focus.z=focusPos.z;focus.y=focusPos.y;}
  if(elapsed-lastStream>.7){lastStream=elapsed;for(const c of fleet){
   if(c.active){const d=Math.hypot(c.body.x-focus.x,c.body.z-focus.z);if(d>420||(c.deadAt&&elapsed-c.deadAt>8&&d>65)){c.active=false;removeFull(c);c.respawnAt=elapsed;c.deadAt=0;}}
   if(!c.active&&elapsed>=c.respawnAt)spawnCar(c,focus.x,focus.z,65,310);
  }}
  bodies.splice(0,bodies.length,...fleet.filter(c=>c.active).map(c=>c.body));
  if(!paused){const n=Math.max(1,Math.ceil(dt/.033));for(let i=0;i<n;i++)tick(dt/n);}
  render(dt);
 }
 function nearest(x,y,z,max=8.5){
  let result=null,bd=max;for(const c of fleet){if(!c.active||Math.abs(c.body.y-y)>1.7||c.link||c.speed>3.0)continue;const d=Math.hypot(c.body.x-x,c.body.z-z)-Math.min(1.1,c.def.L*.18);if(d<bd){bd=d;result={...c.body,trafficId:c.id,def:c.def,source:'traffic',occupied:true};}}
  return result;
 }
 function prepare(id){
  const c=fleet.find(q=>q.active&&q.id===id);if(!c||c.speed>3||c.link)return null;
  if(!ensureFull(c,true))return null;
  return {...c.body,trafficId:id,def:c.def,model:c.model,driverRig:c.driverRig,physics:c.physics,source:'traffic',occupied:true};
 }
 function take(id){
  const c=fleet.find(q=>q.active&&q.id===id);if(!c||!c.model||c.speed>3)return null;
  const obj={...c.body,trafficId:id,def:c.def,model:c.model,driverRig:c.driverRig,physics:c.physics,source:'traffic',occupied:true};
  c.active=false;c.respawnAt=elapsed+10;removeFull(c,true);bodies.splice(0,bodies.length,...fleet.filter(q=>q.active).map(q=>q.body));
  return obj;
 }
 function impact(id,relativeSpeed){const c=fleet.find(q=>q.active&&q.id===id);if(c){c.speed=Math.max(0,c.speed-relativeSpeed*.6);c.holdUntil=elapsed+Math.min(3,.6+relativeSpeed*.12);sync(c);}}
 function getPositions(){return bodies;}
 function getStats(){const types={};for(const c of fleet)if(c.active){const k=c.def.id;types[k]??={name:c.def.name,count:0};types[k].count++;}return {count:fleet.filter(c=>c.active).length,types,typeCount:Object.keys(types).length,drivers:fleet.filter(c=>c.active).length,fullModels:fulls.size,fullModelLimit:fullLimit,remoteRendered,visibleDistance};}
 function recenter(x,z){focus.x=x;focus.z=z;for(const c of fleet){if((!c.active&&elapsed<c.respawnAt)||(c.active&&Math.hypot(c.body.x-x,c.body.z-z)<300))continue;removeFull(c);c.active=false;c.respawnAt=elapsed;spawnCar(c,x,z,30,300);}bodies.splice(0,bodies.length,...fleet.filter(c=>c.active).map(c=>c.body));render(0);}
 function getRoadCamera(i,ds,up,off=0){const c=fleet[i];if(!c?.active)return null;const p=sample(c.info.samples,clamp(c.s+ds*c.dir,0,c.info.length));return {pos:[p.x+p.nx*off,p.y+up,p.z+p.nz*off],target:[c.body.x,c.body.y+.9,c.body.z],road:c.info.def.name};}
 bodies.push(...fleet.filter(c=>c.active).map(c=>c.body));render(0);
 return {get count(){return fleet.filter(c=>c.active).length;},update,getPositions,getBodies:()=>bodies,getStats,recenter,setPaused:v=>paused=!!v,setNight:k=>night=k,getNight:()=>night,getRoadCamera,nearest,prepare,take,impact,setObstacleProvider:f=>obstacleProvider=f||(()=>[]),setPlayerProvider:f=>playerProvider=f||(()=>null),get cars(){return fleet;},types:ids};
}

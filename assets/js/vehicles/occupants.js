// Showroom-only articulated boarding demonstration. Geometry is derived from
// the project's own Seoul humanoid generator; independent disposable clones.
import * as T from '../landing/vendor/three.module.min.js';
import {torsoSurface,neckSurface,pelvisSurface,headSurface,hairSurface,earSurface,eyePatch,browPatch,mouthPatch,armSurface,legSurface,makeFlex,handSurface,shoeSurface,reducedSurface} from '../seoul-realistic/human-geometry.js';
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t, ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const TAU=2*Math.PI;
function rig(parent,slot,scale){
 const g=new T.Group();g.name='showroom occupant '+slot;g.scale.setScalar(scale);parent.add(g);
 const mat=(c,roughness=.82)=>new T.MeshStandardMaterial({color:c,roughness,side:T.DoubleSide});
 const skin=mat([0xc69775,0xd6ad8a,0xb9896a,0xd8b18f][slot%4]),shirt=mat([0x405c79,0xa19885,0x7b4949,0x567367][slot%4]),pants=mat(0x303743),hair=mat(0x262525),shoe=mat(0x26282b),eye=mat(0xf1ede7),iris=mat(0x362b24),lip=mat(0x975f53);
 const geometries=new Set(),materials=new Set([skin,shirt,pants,hair,shoe,eye,iris,lip]),skeletons=[];
 const group=(p,x=0,y=0,z=0)=>{let o=new T.Group();o.position.set(x,y,z);p.add(o);return o};
 const add=(p,geo,m,x=0,y=0,z=0)=>{let copy=reducedSurface(geo,2).clone();geometries.add(copy);let o=new T.Mesh(copy,m);o.position.set(x,y,z);o.castShadow=true;p.add(o);return o};
 const flex=(p,geo,m,len)=>{let copy=geo.clone();geometries.add(copy);let f=makeFlex(copy,m,len);f.mesh.castShadow=true;p.add(f.mesh);skeletons.push(f.mesh.skeleton);return f.bone};
 const hips=group(g),spine=group(hips,0,.06),chest=group(spine,0,.24),neck=group(chest,0,.14),head=group(neck,0,.10,.005);
 add(hips,pelvisSurface(),pants);add(spine,torsoSurface('tee','m'),shirt);add(chest,neckSurface(),skin);
 add(head,headSurface(slot%4,true),skin);add(head,hairSurface('side_part'),hair);
 for(const side of [-1,1]){
  add(head,earSurface(side),skin);add(head,eyePatch(slot%4,side,'white'),eye);add(head,eyePatch(slot%4,side,'iris'),iris);add(head,browPatch(slot%4,side),hair);
 }
 add(head,mouthPatch(slot%4,'upper'),lip);add(head,mouthPatch(slot%4,'lower'),lip);
 const arms=[],legs=[];
 for(const side of [-1,1]){
  const shoulder=group(chest,side*.187,.087),elbow=group(shoulder,0,-.29),wrist=group(elbow,0,-.26);
  const arm=flex(shoulder,armSurface('long',side),shirt,.29);add(wrist,handSurface(),skin);
  arms.push({shoulder,elbow,wrist,bone:arm,side});
  const hip=group(hips,side*.092,-.02),knee=group(hip,0,-.42),ankle=group(knee,0,-.43);
  const leg=flex(hip,legSurface('jeans'),pants,.42);add(ankle,shoeSurface('running_shoes',false,side),shoe);add(ankle,shoeSurface('running_shoes',true,side),shoe);
  legs.push({hip,knee,ankle,bone:leg,side});
 }
 function pose({sit=0,walk=0,phase=0,reach=0,duck=0,step=0,down=.45,z=.43,driver=false}={}){
  hips.rotation.set(0,0,0);spine.rotation.set(.06+duck*.42-sit*.11,0,0);chest.rotation.set(0,0,0);head.rotation.set(-duck*.19,0,0);
  const D=clamp(down,.04,.73),F=clamp(z,.25,.70),dist=Math.min(.848,Math.hypot(D,F));
  const k=Math.acos(clamp((dist*dist-.42*.42-.43*.43)/(2*.42*.43),-1,1)),h=Math.atan2(-F,D)-Math.atan2(.43*Math.sin(k),.42+.43*Math.cos(k));
  for(let i=0;i<2;i++){
   const l=legs[i],a=arms[i],w=Math.sin(phase+i*Math.PI)*walk,st=step*(i===0?1:.35);
   l.hip.rotation.set(mix(-.04+w*.43-st*.82,h,sit),0,mix(l.side*.025,0,sit));l.knee.rotation.x=mix(.06+Math.max(0,-w)*.66+st*.92,k,sit);
   l.ankle.rotation.x=-l.hip.rotation.x-l.knee.rotation.x;l.bone.rotation.copy(l.knee.rotation);
   a.shoulder.rotation.set(mix(-w*.32-reach*.9,driver?-.76:-.35,sit),0,a.side*mix(.12,.07,sit));
   a.elbow.rotation.x=mix(-.18-reach*.48,driver?-.84:-1.05,sit);a.bone.rotation.copy(a.elbow.rotation);
  }
 }
 function dispose(){g.removeFromParent();for(const x of skeletons)x.dispose?.();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();}
 return {g,pose,dispose,scale};
}
function busPoints(model){
 const fy=model.type.floor,rows=model.seatRows;
 // Two different destination rows; follow the existing door coordinates/aisle.
 return model.doorAt.map((z,slot)=>{
  const candidates=rows.filter(v=>Math.abs(v-model.doorAt[1])>.75);
  const seatZ=(slot===0?[...candidates].sort((a,b)=>b-a):[...candidates].sort((a,b)=>a-b))[0]??rows[0];
  return {slot,side:-1,front:slot===0,bus:true,label:slot===0?'앞문':'뒷문',doorX:model.W/2,doorZ:z,seatX:model.seatXs.at(-1),seatZ,seatY:fy+.445,ceiling:model.H-.15,floorY:fy,sillY:fy};
 });
}
export function makeBoarding(model){
 const points=model.boardingPoints||busPoints(model),states=points.map(()=>({actor:null,occupied:false}));let active=null;
 const duration=p=>p.bus?5.7:4.6;
 const scaleFor=p=>p.bus?.95:clamp((p.ceiling-p.seatY-.045)/.77,.88,.96);
 const standY=a=>.98*a.scale;
 const hipY=(p,a)=>p.seatY+.095*a.scale;
 const down=(p,a)=>(hipY(p,a)-p.floorY-.12*a.scale)/a.scale;
 // Paths are authored relative to the actual door aperture and seat coordinates,
 // with a continuous hip/shoulder/knee pose and one lifted leg at the sill.
 function carFrame(p,a,t){
  const S=p.side,x=p.doorX,z=p.doorZ,sy=hipY(p,a),low=p.ceiling-p.seatY<.86,stand=standY(a);
  const seat={x:p.seatX,y:sy,z:p.seatZ,yaw:0,sit:1,duck:0,walk:0,reach:0,step:0};
  const frames=[
   [0,{x:S*(x+1.03),y:stand,z:z-.48,yaw:-S*.92,walk:1}],
   [.82,{x:S*(x+.51),y:stand,z:z-.08,yaw:-S*Math.PI/2,walk:.3,reach:.9}],
   [1.42,{x:S*(x+.48),y:stand-.025,z:z-.035,yaw:-S*1.2,reach:.72}],
   [1.95,{x:S*(x+.29),y:Math.max(sy+.18,stand-.29),z:z,yaw:-S*.55,sit:.39,duck:.65,step:.92}],
   [2.56,{x:S*(x+.02),y:Math.max(p.floorY+.2,Math.min(sy+.05,p.ceiling-.74*a.scale)),z:mix(z,p.seatZ,.45),yaw:-S*.25,sit:.82,duck:low?.93:.68,step:.55}],
   [3.27,{...seat,duck:low?.24:.10}],
   [3.66,seat],[4.6,seat]
  ];
  return frame(frames,t,p,a);
 }
 function busFrame(p,a,t){
  const stand=standY(a),fy=p.floorY,seat={x:p.seatX,y:hipY(p,a),z:p.seatZ,yaw:0,sit:1};
  return frame([[0,{x:-(p.doorX+1.0),y:stand,z:p.doorZ-.25,yaw:Math.PI/2,walk:1}],
   [.9,{x:-(p.doorX+.45),y:stand,z:p.doorZ,yaw:Math.PI/2,reach:.3}],
   [1.5,{x:-(p.doorX+.24),y:stand+fy*.25,z:p.doorZ,yaw:Math.PI/2,step:.75}],
   [2.2,{x:-p.doorX+.2,y:stand+fy,z:p.doorZ,yaw:Math.PI/2,walk:.7,step:.4}],
   [2.9,{x:0,y:stand+fy,z:p.doorZ,yaw:p.seatZ>p.doorZ?0:Math.PI,walk:.8}],
   [4.1,{x:0,y:stand+fy,z:p.seatZ+.14,yaw:Math.PI/2,walk:1}],
   [4.8,{x:p.seatX*.75,y:mix(stand+fy,seat.y,.65),z:p.seatZ,yaw:0,sit:.65,duck:.3}],
   [5.2,seat],[5.7,seat]],t,p,a);
 }
 function frame(frames,t,p,a){
  let i=0;while(i<frames.length-2&&t>frames[i+1][0])i++;
  const [ta,A]=frames[i],[tb,B]=frames[i+1],k=ease((t-ta)/(tb-ta));
  const v={};for(const key of ['x','y','z','yaw','sit','duck','walk','reach','step'])v[key]=mix(A[key]??0,B[key]??0,k);
  a.g.position.set(v.x,v.y,v.z);a.g.rotation.y=v.yaw;
  a.pose({...v,phase:t*TAU*1.55,down:down(p,a),z:p.bus?.36:.46,driver:!p.bus&&p.front&&p.side<0});
 }
 function apply(p,a,t){p.bus?busFrame(p,a,t):carFrame(p,a,t);}
 function toggle(slot,manual=0){
  if(active||!points[slot])return false;
  const p=points[slot],s=states[slot],exit=s.occupied;
  if(!s.actor)s.actor=rig(model.g,slot,scaleFor(p));
  active={slot,t:0,exit,manual:clamp(manual),lastManual:clamp(manual)};
  apply(p,s.actor,exit?duration(p):0);return true;
 }
 function update(dt,manual=0){
  const amounts=points.map(()=>manual);
  if(active){
   const {slot,exit}=active,p=points[slot],s=states[slot],D=duration(p);
   active.t=Math.min(D,active.t+Math.max(0,dt));
   const t=exit?D-active.t:active.t;
   // Door reaches full clearance before a person intersects the aperture.
   const open=ease((t-.55)/.83)*(1-ease((t-(p.bus?5.15:3.65))/(p.bus?.55:.95)));
   amounts[slot]=Math.max(manual,open);
   apply(p,s.actor,t);
   if(active.t>=D){s.occupied=!exit;if(exit){s.actor.dispose();s.actor=null}active=null;}
  }
  return amounts;
 }
 return {points,states,toggle,update,get active(){return active},dispose(){for(const s of states){s.actor?.dispose();s.actor=null;s.occupied=false}active=null},
  setDriverView(v){for(let i=0;i<points.length;i++)if(states[i].actor)states[i].actor.g.visible=!(v&&!active&&!points[i].bus&&points[i].front&&points[i].side<0)}};
}

import * as T from '../landing/vendor/three.module.min.js';
import {box,cyl,mat,labelTexture,Batch,bakeStatics} from './prims.js';
import {rail,railDipY,metroStation,subwayLines,routes} from './map.js';
import {glassPane,subwayTile,stoneLedge,destLed} from './textures.js';

/* ==========================================================================
   철도 · 지하철 에셋
   · 기관차+객차 (대차·바퀴·팬터그래프·전조등·도색·창문 불빛)
   · 지하철 전동차 (역내 정차/통과)
   · 반지하 역사 단면(승강장·선로·에스컬레이터·역명판)
   ========================================================================== */
const steel=mat(0x9aa3a9,{metalness:.72,roughness:.32});
function wheelSet(parent,x,y,z,r=.46,w=.22){
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);
  for(const s of [-1,1]){const t=cyl(g,r,r,w,s*w/2,0,0,mat(0x24282c,{roughness:.9}),16);t.rotation.z=Math.PI/2;const rim=cyl(g,r*.62,r*.62,w+.02,s*w/2,0,0,steel,14);rim.rotation.z=Math.PI/2;cyl(g,r*.18,r*.18,w+.04,s*w/2,0,0,mat(0x3a4045),8).rotation.z=Math.PI/2;}
  box(g,r*1.9,.12,r*1.9,0,r*.72,0,mat(0x3a3f44));
  return g;
}
function bogie(parent,z){
  const g=new T.Group();g.position.set(0,0,z);parent.add(g);
  box(g,2.3,.34,3.0,0,.62,0,mat(0x2f3438));
  for(const dz of [-.9,.9])wheelSet(g,0,.46,dz,.42,.2);
  box(g,.26,.5,.26,.9,.95,0,steel);box(g,.26,.5,.26,-.9,.95,0,steel);
  return g;
}
function trainCar(len,bodyColor,stripeColor,{door=true,windows=6,warm=false}={}){
  const g=new T.Group();
  const body=mat(bodyColor,{roughness:.44,metalness:.18}),stripe=mat(stripeColor,{roughness:.4}),winM=mat(0x1c2a36,{metalness:.55,roughness:.16,emissive:0x2a3a44,emissiveIntensity:.15}),dark=mat(0x2b3035),roofM=mat(0x9aa1a4,{roughness:.55});
  box(g,3.0,2.9,len,0,2.15,0,body);
  box(g,3.04,.34,len-.2,0,2.25,0,stripe);
  box(g,2.9,.42,len-.1,0,3.75,0,roofM);
  box(g,2.8,.5,len-.4,0,4.02,0,roofM);
  box(g,2.94,.5,len,0,.72,0,dark);
  for(let k=0;k<windows;k++)for(const s of [-1,1]){
    const z=-len/2+1.6+k*((len-3.2)/(windows-1));
    box(g,.06,1.0,1.7,s*1.51,2.98,z,winM);
    box(g,.08,.10,1.9,s*1.515,2.42,z,dark);
  }
  for(const end of [-1,1]){
    box(g,2.1,1.2,.08,0,2.9,end*(len/2-.04),winM);
    box(g,1.9,1.6,.06,0,1.55,end*(len/2-.02),dark);
  }
  if(door)for(const s of [-1,1])for(const dz of [-len*.22,len*.22]){
    box(g,.07,2.1,1.3,s*1.525,1.85,dz,mat(0x39424a));
    box(g,.075,1.0,1.26,s*1.53,2.55,dz,winM);
    box(g,.08,.1,1.4,s*1.53,3.0,dz,mat(0xd0d3d2));
  }
  for(const dz of [-len/2+.55,len/2-.55])bogie(g,dz);
  // 지붕 설비
  box(g,1.1,.28,2.2,0,4.35,-len*.2,dark);box(g,1.1,.22,1.6,0,4.3,len*.18,mat(0x7e868b));
  return g;
}
export function makeTrain({cars=3,body=0xd9dee1,stripe=0x2f5fa8,loco=false}={}){
  const g=new T.Group();
  const len=18.4;
  for(let i=0;i<cars;i++){
    const cz=(i-(cars-1)/2)*len;
    if(i===0&&loco){
      const cab=trainCar(len,body,stripe,{windows:5,door:false});
      cab.position.z=cz;
      // 유선형 기관차 앞부분
      const nose=mat(body,{roughness:.4,metalness:.2});
      box(cab,2.98,.9,2.2,0,1.2,len/2+.9,nose);
      box(cab,2.5,.6,1.6,0,2.2,len/2+1.5,nose);
      box(cab,1.6,.5,1.0,0,2.9,len/2+1.8,nose);
      box(cab,1.1,1.0,.08,0,3.1,len/2+2.25,mat(0x16242f,{roughness:.15,metalness:.5}));
      box(cab,2.4,.18,.1,0,1.28,len/2+2.18,mat(0xfff2c0,{emissive:0xfff2c0,emissiveIntensity:1.2}));
      box(cab,2.2,.2,.14,0,1.0,len/2+2.2,mat(0x2b3035));
      for(const s of [-1,1])box(cab,.34,.26,.12,s*.95,1.62,len/2+2.2,mat(0xfff3c4,{emissive:0xfff3c4,emissiveIntensity:1.6}));
      g.add(cab);
    }else{
      const car=trainCar(len,body,stripe,{windows:6});
      car.position.z=cz;g.add(car);
    }
  }
  // 팬터그래프(객차 지붕) — 접이식 암
  const pan=new T.Group();pan.position.set(0,4.6,-len*.2);g.add(pan);
  for(const s of [-1,1]){const a1=new T.Mesh(new T.BoxGeometry(.07,1.15,.07),steel);a1.position.set(s*.34,.5,0);a1.rotation.z=s*.72;pan.add(a1);const a2=new T.Mesh(new T.BoxGeometry(.07,.95,.07),steel);a2.position.set(s*.72,1.28,0);a2.rotation.z=-s*.6;pan.add(a2);}
  box(pan,2.0,.06,.14,0,1.72,0,steel);
  box(pan,1.5,.1,.32,0,1.78,0,mat(0x4a5258));
  // 연결기
  const couplers=[];
  for(const end of [-1,1]){const c=box(g,.22,.22,.7,0,.86,end*((cars-1)/2*len+len/2+.3),mat(0x3a4045));couplers.push(c);}
  const wheels=g.children.filter(o=>o.type==='Group');
  return {g,len,cars,pantograph:pan,couplers};
}

/* ---------------------------------------------------------------- 지하철 전동차 */
export function makeSubwayTrain({cars=3,lineColor=0x00a84d}={}){
  const g=new T.Group();
  const silver=mat(0xcfd6da,{metalness:.5,roughness:.3}),green=mat(lineColor,{roughness:.38}),dark=mat(0x2a3036),win=mat(0x1a2833,{metalness:.5,roughness:.15,emissive:0xf2e2b0,emissiveIntensity:.35}),roofM=mat(0x8e979c);
  const len=16.2;
  for(let i=0;i<cars;i++){
    const cz=(i-(cars-1)/2)*len,car=new T.Group();car.position.z=cz;g.add(car);
    box(car,2.9,2.7,len,0,1.95,0,silver);
    box(car,2.94,.26,len-.2,0,1.5,0,green);
    box(car,2.8,.3,len-.1,0,3.35,0,roofM);
    box(car,2.86,.5,len,0,.65,0,dark);
    box(car,2.9,.14,len-.2,0,.35,0,mat(0x3a4045));
    for(let k=0;k<6;k++)for(const s of [-1,1]){const z=-len/2+1.4+k*((len-2.8)/5);box(car,.05,.86,1.3,s*1.46,2.55,z,win);box(car,.06,.08,1.45,s*1.47,2.1,z,dark);}
    for(const s of [-1,1])for(const dz of [-4.6,0,4.6]){box(car,.05,1.9,1.15,s*1.47,1.75,dz,mat(0x9aa4ab));box(car,.055,.8,1.1,s*1.475,2.5,dz,win);}
    for(const end of [-1,1])box(car,1.9,1.1,.06,0,2.5,end*(len/2-.02),win);
    for(const dz of [-len/2+.5,len/2-.5]){box(car,2.2,.3,2.6,0,.5,dz,dark);for(const s of [-1,1])for(const wz of [-.75,.75]){const w=cyl(car,.36,.36,.2,s*.75,.36,dz+wz,mat(0x24282c),14);w.rotation.z=Math.PI/2;}}
    box(car,.8,.16,1.6,0,3.5,0,mat(0x6f777c));
  }
  // 전두부 — 둥근 유선형
  const head=new T.Group();head.position.z=(cars-1)/2*len+len/2;g.add(head);
  box(head,2.7,2.2,1.6,0,1.8,.5,silver);
  box(head,2.3,1.2,1.2,0,2.6,.9,silver);
  box(head,1.6,.9,1.2,0,3.05,1.0,silver);
  box(head,2.0,.7,.08,0,2.5,1.62,win);
  box(head,1.8,.16,.1,0,1.25,1.62,mat(0xfff4c6,{emissive:0xfff4c6,emissiveIntensity:1.4}));
  for(const s of [-1,1])box(head,.28,.22,.1,s*.8,1.55,1.63,mat(0xffd9a0,{emissive:0xffd9a0,emissiveIntensity:1.3}));
  box(head,2.4,.3,1.0,0,3.5,.9,green);
  // 지붕 팬터그래프
  const pan=new T.Group();pan.position.set(0,3.55,-(cars-1)/2*len);g.add(pan);
  for(const s of [-1,1]){const a=new T.Mesh(new T.BoxGeometry(.06,.9,.06),steel);a.position.set(s*.3,.4,0);a.rotation.z=s*.7;pan.add(a);}
  box(pan,1.7,.05,.12,0,1.05,0,steel);
  return {g,len,cars};
}

/* ---------------------------------------------------------------- 반지하 역사 */
export function buildTransit(world,batch){
  const out={};
  /* ===== 지상 선로 위 기차(기관차 + 객차) ===== */
  const train=makeTrain({cars:3,body:0xd9dee1,stripe:0x2f5fa8,loco:true});
  train.g.position.set(rail.x+0.2,.42,-560);world.add(train.g);
  out.train=train;
  // 정박 중인 열차(역 승강장)
  const parked=makeTrain({cars:2,body:0xcfd6da,stripe:0x2f5fa8,loco:false});
  parked.g.position.set(rail.x-2.6,.42,rail.stationZ+6);world.add(parked.g);
  out.parked=parked;
  /* ===== 지하철 전동차 + 반지하 역사 ===== */
  const M=metroStation;
  const g=new T.Group();g.position.set(M.x,0,M.z);world.add(g);
  const wallM=mat(0xffffff,{map:subwayTile(),roughness:.85}),floorM=mat(0x8a8f8c),concrete=mat(0xa8aca6),lineM=mat(M.color,{roughness:.45}),tactile=mat(0xe0b53a,{roughness:.7});
  // 바닥·선로
  box(g,M.w,.3,M.d,0,.15,0,concrete);
  box(g,M.w-2,.12,M.d-2,0,.32,0,mat(0x6f7270,{map:null}));
  // 승강장(남쪽) / 선로(북쪽)
  box(g,M.w-3,1.0,6.2,0,.85,M.d/2-3.4,floorM);
  box(g,M.w-3.1,.06,6.0,0,1.38,M.d/2-3.4,mat(0xb9bdb8));
  box(g,M.w-3.4,.05,.34,0,1.41,M.d/2-6.4,tactile);
  box(g,M.w-3.4,.04,.16,0,1.415,M.d/2-5.6,mat(0xe8c33a));
  // 벽체 — 도로 쪽(남)은 낮게, 나머지는 높게 (단면 연출)
  const hN=3.0;
  box(g,M.w,1.5,.5,0,.75,-M.d/2+.25,wallM);
  box(g,M.w,hN,.4,0,hN/2-0.4,-M.d/2+.2,wallM);
  for(const s of [-1,1])box(g,.45,hN,M.d,s*(M.w/2-.22),hN/2-0.4,0,wallM);
  box(g,M.w,1.1,.45,0,.55,M.d/2-.22,concrete);
  box(g,M.w,.12,.55,0,1.12,M.d/2-.22,stoneLedge);
  // 선로 2선
  for(const z of [-3.0,3.2]){
    box(g,M.w-.6,.16,2.4,0,.44,z,mat(0x6b6459));
    for(let x=-M.w/2+1;x<M.w/2-1;x+=1.4)box(g,.24,.12,2.2,x,.52,z,mat(0x5a4634));
    for(const dz of [-.72,.72])box(g,M.w-.6,.12,.12,0,.6,z+dz,steel);
  }
  // 역명판·노선 배지
  for(const s of [-1,1]){
    const sign=new T.Mesh(new T.PlaneGeometry(9,1.6),new T.MeshBasicMaterial({map:labelTexture(`${M.line}  ${M.name}  ${M.name==='청파역'?'CHEONGPA':'CHEONGPA'}`, '#0f3d33','#f7fbf8',640,128),side:T.DoubleSide}));
    sign.position.set(s*(M.w/2-.25),2.35,.6);sign.rotation.y=s>0?-Math.PI/2:Math.PI/2;g.add(sign);
    const badge=new T.Mesh(new T.CircleGeometry(.5,24),new T.MeshBasicMaterial({color:M.color,side:T.DoubleSide}));
    badge.position.set(s*(M.w/2-.27),2.35,-4.2);badge.rotation.y=s>0?-Math.PI/2:Math.PI/2;g.add(badge);
    const num=new T.Mesh(new T.PlaneGeometry(.6,.6),new T.MeshBasicMaterial({map:labelTexture('2','#00a84d','#fff',128,128),transparent:true,side:T.DoubleSide}));
    num.position.set(s*(M.w/2-.29),2.35,-4.2);num.rotation.y=s>0?-Math.PI/2:Math.PI/2;g.add(num);
  }
  // 기둥·천장 등·조명
  for(let x=-M.w/2+7;x<M.w/2-4;x+=10){box(g,.34,hN,.34,x,hN/2-.4,-2.2,concrete);box(g,1.2,.16,.4,x,hN-.45,-2.2,mat(0xfff0c8,{emissive:0xffe9b0,emissiveIntensity:.9}));}
  // 에스컬레이터/계단 (남쪽 벽 바깥 → 승강장)
  const stair=new T.Group();stair.position.set(-M.w/2+10,0,M.d/2+2.6);g.add(stair);
  box(stair,7.4,.3,5.0,0,.15,0,concrete);
  for(let i=0;i<7;i++)box(stair,6.6,.16,.62,0,.3+i*.16,-1.4+i*.45,mat(0xb0b4ae));
  for(const s of [-1,1]){box(stair,.14,1.0,5.0,s*3.5,.8,0,mat(0x9fa8a6,{metalness:.4}));box(stair,.06,.8,5.0,s*3.5,1.7,0,mat(0x9fc8d8,{transparent:true,opacity:.35,depthWrite:false}));}
  box(stair,7.6,.16,5.2,0,3.2,0,mat(0xe3e7e6));
  for(const s of [-1,1])box(stair,.16,3.2,.16,s*3.5,1.6,-2.4,mat(0x8d99a2));
  const msign=new T.Mesh(new T.PlaneGeometry(3.4,1.0),new T.MeshBasicMaterial({map:labelTexture(`${M.name}  지하 2층`,'#f5f8f7','#123a2e',512,128),side:T.DoubleSide}));
  msign.position.set(-M.w/2+10,3.9,M.d/2+5.0);g.add(msign);
  // 터널 포털(양 끝)
  for(const s of [-1,1]){
    const px=s*(M.w/2-0.1);
    box(g,1.2,3.2,9.6,px,1.6,-1.0,mat(0x54595c));
    box(g,1.4,.6,9.0,px,3.0,-1.0,concrete);
    const hole=box(g,.5,2.2,8.0,px+(-s)*.3,1.5,-1.0,mat(0x0b0f12));
    box(g,1.5,1.2,3.8,px,4.3,-1.0,stoneLedge);
  }
  // 지하철 전동차
  const sub=makeSubwayTrain({cars:3,lineColor:M.color});
  sub.g.position.set(M.x,1.02,M.z-3.2);world.add(sub.g);
  bakeStatics(g);
  out.metro={group:g,train:sub,stair,base:{x:M.x,z:M.z},state:'idle'};
  /* ===== 지하철 출입구 (기존 정류장 앞) ===== */
  const exits=[];
  for(const def of subwayLines){
    const stop=routes.trunk.stops[def.stop];if(!stop)continue;
    const a=Math.atan2(stop.dx,stop.dz),rx=-stop.dz,rz=stop.dx;
    const eg=new T.Group();eg.position.set(stop.curbX+rx*9.2,0,stop.curbZ+rz*9.2);eg.rotation.y=a;world.add(eg);
    // 계단 입구(아래로)
    box(eg,7.8,.3,5.4,-1.0,.15,0,mat(0xc2c6be));
    box(eg,6.4,.6,4.2,-1.0,-.18,0,mat(0x1a1e21));
    for(let i=0;i<7;i++)box(eg,6.0,.16,3.4,-1.0,-.1-i*.2,0,mat(0xb6bbb3));
    box(eg,6.2,.4,.5,-1.0,.3,2.0,mat(0xe0b53a));
    // 유리 캐노피
    for(const [px,pz] of [[-4.6,-2.3],[-4.6,2.3],[1.4,-2.3],[1.4,2.3]])box(eg,.16,3.3,.16,px,1.65,pz,mat(0x8d99a2));
    box(eg,7.6,.18,5.4,-1.2,3.4,0,mat(0xdde2e2));
    box(eg,7.0,.08,4.8,-1.2,3.28,0,mat(0x9ab6c4,{transparent:true,opacity:.5,depthWrite:false}));
    for(const z of [-2.3,2.3])box(eg,6.8,.06,.9,-1.2,2.5,z,mat(0x9ab6c4,{transparent:true,opacity:.45,depthWrite:false}));
    // 노선 배지·역명판·출구번호
    const signTex=new T.CanvasTexture(subwaySignCanvas(def));signTex.colorSpace=T.SRGBColorSpace;
    const sign=new T.Mesh(new T.PlaneGeometry(1.9,1.9),new T.MeshBasicMaterial({map:signTex,side:T.DoubleSide}));
    sign.position.set(2.2,2.7,-2.3);sign.rotation.y=Math.PI/2;eg.add(sign);
    const badge=new T.Mesh(new T.CircleGeometry(.46,20),new T.MeshBasicMaterial({color:def.color}));
    badge.position.set(2.05,3.7,0);badge.rotation.y=Math.PI/2;eg.add(badge);
    const bnum=new T.Mesh(new T.PlaneGeometry(.5,.5),new T.MeshBasicMaterial({map:labelTexture(def.line[0],'#'+def.color.toString(16).padStart(6,'0'),'#fff',128,128),transparent:true}));
    bnum.position.set(2.03,3.7,0);bnum.rotation.y=Math.PI/2;eg.add(bnum);
    const name=new T.Mesh(new T.PlaneGeometry(4.6,.8),new T.MeshBasicMaterial({map:labelTexture(`${def.line} ${def.name} ${def.exit}번 출입구`,'#f7faf9','#123a2e',640,128),side:T.DoubleSide}));
    name.position.set(-1.0,3.62,2.75);eg.add(name);
    bakeStatics(eg);
    exits.push(eg);
  }
  out.exits=exits;
  return out;
}
function subwaySignCanvas(def){
  const c=document.createElement('canvas');c.width=256;c.height=256;const a=c.getContext('2d');
  a.fillStyle='#f7f9fc';a.fillRect(0,0,256,256);
  a.fillStyle='#'+def.color.toString(16).padStart(6,'0');a.beginPath();a.arc(62,62,34,0,Math.PI*2);a.fill();
  a.fillStyle='#fff';a.font='bold 44px sans-serif';a.textAlign='center';a.textBaseline='middle';a.fillText(def.line[0],62,64);
  a.fillStyle='#123047';a.font='bold 40px sans-serif';a.textAlign='left';a.fillText(def.name,108,64);
  a.fillStyle='#33475c';a.font='bold 30px sans-serif';a.fillText(def.line,22,140);
  a.fillStyle='#5a6b7c';a.font='bold 26px sans-serif';a.fillText(def.exit+'번 출입구',22,192);
  a.strokeStyle='#'+def.color.toString(16).padStart(6,'0');a.lineWidth=10;a.strokeRect(5,5,246,246);
  return c;
}

/* ---------------------------------------------------------------- 매 프레임 갱신 */
export function updateTransit(transit,t){
  // 지상 열차: map/sim이 위치를 계산하므로 main에서 처리. 여기서는 바퀴 회전 등 연출만.
  if(transit.train){transit.train.pantograph.position.y=4.6+Math.sin(t*2)*.012;}
  const m=transit.metro;
  if(m){
    const P=44,DWELL=9,RUN=16,half=RUN/2,p=((t%P)+P)%P;
    let x=-999,visible=true;
    if(p<half)x=-292+(p/half)*44;              // 서쪽에서 진입 → 승강장
    else if(p<half+DWELL)x=-248;                // 정차
    else if(p<half+DWELL+half)x=-248+((p-half-DWELL)/half)*54;
    else visible=false;
    m.train.g.visible=visible;
    if(visible){m.train.g.position.x=x;m.train.g.rotation.y=0;}
    m.state=p<half?'approach':p<half+DWELL?'dwell':'depart';
  }
}

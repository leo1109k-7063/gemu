import * as T from '../landing/vendor/three.module.min.js';
import {roads,routes,intersections,stopLineOffset,rail,groundHeight,nearestRoad,lanesPerDirection,laneWidth} from './map.js?v=20261211mark1';
import {mat,box,cyl,labelTexture,rand,bakeStatics} from './prims.js?v=20261211mark1';
import {destLed} from './textures.js?v=20261211mark1';
import {signalForDir,RAILRUN,CROSSINGS,crossingActiveAt,roadLimit} from './sim.js?v=20261211mark1';

/* ==========================================================================
   AI 교통 — 세단·SUV·택시·화물·스포츠카, 다른 노선 버스, 자전거
   · 차로를 따라 주행하고 앞차와의 거리를 유지한다
   · 교차로 신호(동서/남북 위상)에 맞춰 정지선 앞에서 대기한다
   · 시간대별 교통량·정체 계수로 차량 수와 목표 속도가 바뀐다
   ========================================================================== */
const carbody={}, carGlass=mat(0x1d2c38,{metalness:.45,roughness:.18}), tyre=mat(0x1d2023,{roughness:.95}),
  rimM=mat(0xaab3ba,{metalness:.7,roughness:.3}), lampOn=mat(0xfff6d8,{emissive:0xfff4cc,emissiveIntensity:1.5}),
  lampOff=mat(0xdfe3e2,{roughness:.4}), tailOn=mat(0xff2a1e,{emissive:0xff2a1e,emissiveIntensity:1.4}),
  tailOff=mat(0x7a1612,{roughness:.5}), plateM=mat(0xe8e6dc,{roughness:.6}), blackM=mat(0x14181c,{roughness:.7});
const CAR_COLORS=[0xf2f3f4,0xc9cdd1,0x2a2f34,0x555c63,0x1f3555,0x8d2b2b,0x2c5f8f,0xe8e9ea,0xb9a37a,0x3f6b4a,0x8a8f96,0xd9d3c6];
function bodyMat(c){if(!carbody[c])carbody[c]=mat(c,{roughness:.34,metalness:.32});return carbody[c];}
const wheelGeo=new T.CylinderGeometry(.33,.33,.24,14);
const wheelUnit=new T.CylinderGeometry(.2,.2,.26,10);

function addWheel(g,x,z,r=.33){
  const w=new T.Group();w.position.set(x,r,z);g.add(w);
  const t=new T.Mesh(wheelGeo,tyre);t.scale.setScalar(r/.33);t.rotation.z=Math.PI/2;w.add(t);
  const rim=new T.Mesh(wheelUnit,rimM);rim.scale.setScalar(r/.33);rim.rotation.z=Math.PI/2;w.add(rim);
  return w;
}
function mergeParts(parts){
  const pos=[],norm=[],uv=[];
  for(const p of parts){const g=new T.BoxGeometry(p[0],p[1],p[2]).toNonIndexed();const m=new T.Matrix4().makeTranslation(p[3]||0,p[4]||0,p[5]||0);g.applyMatrix4(m);pos.push(...g.attributes.position.array);norm.push(...g.attributes.normal.array);uv.push(...g.attributes.uv.array);g.dispose();}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return geo;
}
// Longitudinal eight-point section loft; shared geometry vocabulary for painted shells.
function shell(sections){
  const v=[],ix=[];for(const [z,w,y0,y1] of sections){const a=w/2,h=y1-y0;for(const [x,y] of [[-a*.78,y0],[-a,y0+h*.22],[-a,y1-h*.22],[-a*.76,y1],[a*.76,y1],[a,y1-h*.22],[a,y0+h*.22],[a*.78,y0]])v.push(x,y,z);}
  for(let i=0;i<sections.length-1;i++)for(let j=0;j<8;j++){const a=i*8+j,b=i*8+(j+1)%8,c=b+8,d=a+8;ix.push(a,d,b,b,d,c);}
  for(let j=1;j<7;j++){ix.push(0,j,j+1);const a=(sections.length-1)*8;ix.push(a,a+j+1,a+j);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();return g;
}
function makeCar(kind='sedan',color=0xf2f3f4){
  const g=new T.Group(),m=bodyMat(color);
  let L=4.5,W=1.82,low=.62,bodyH=.55,cabH=.55,cabL=2.25,cabZ=-.18;
  if(kind==='suv'){L=4.75;W=1.95;low=.72;bodyH=.72;cabH=.66;cabL=2.6;cabZ=-.1;}
  if(kind==='taxi'){L=4.6;W=1.84;}
  if(kind==='truck'){L=6.4;W=2.1;low=.85;bodyH=.5;}
  if(kind==='sports'){L=4.4;W=1.96;low=.48;bodyH=.42;cabH=.42;cabL=1.9;cabZ=-.35;}
  if(kind==='van'){L=5.2;W=1.95;low=.72;bodyH=.8;cabH=.85;cabL=3.4;cabZ=-.2;}
  const bodyParts=[[W,bodyH,L,0,low,0],[W*.96,.16,L*.96,0,low+bodyH/2+.02,0]];
  const glassParts=[];
  if(kind==='truck'){
    bodyParts.push([W,.9,1.9,0,low+.45,1.9],[W*.94,.62,.9,0,low+1.05,2.2]);
    const cargo=box(g,W,2.0,3.6,0,low+1.15,-1.0,mat(0xe9eaeb,{roughness:.6}));
    box(g,W*.98,.12,3.6,0,low+2.18,-1.0,mat(0x9aa2a8));
  }else{
    bodyParts.push([W*.9,cabH,cabL,0,low+bodyH/2+cabH/2,cabZ]);
    glassParts.push([W*.86,cabH*.72,.06,0,low+bodyH/2+cabH*.55,cabZ+cabL/2-.02],[W*.92,cabH*.62,cabL*.72,0,low+bodyH/2+cabH*.58,cabZ-.05]);
  }
  for(const s of [-1,1])bodyParts.push([.16,.1,.24,s*(W/2+.04),low+bodyH*.75,cabZ+cabL/2-.3]);
  const bodyMesh=new T.Mesh(mergeParts(bodyParts),m);
  if(kind==='truck')g.add(bodyMesh);else{
    const top=low+bodyH*.5,bot=low-bodyH*.5;
    g.add(new T.Mesh(shell([[-L*.5,W*.78,bot+.08,top-.06],[-L*.42,W,bot,top],[-L*.23,W,bot,top+.05],[L*.23,W,bot,top+.05],[L*.42,W*.98,bot,top],[L*.5,W*.74,bot+.08,top-.10]]),m));
    const y=top,zt=cabZ;g.add(new T.Mesh(shell([[zt-cabL*.54,W*.86,y,y+.04],[zt-cabL*.34,W*.76,y,y+cabH],[zt+cabL*.25,W*.76,y,y+cabH],[zt+cabL*.55,W*.86,y,y+.04]]),carGlass));
    g.add(new T.Mesh(shell([[zt-cabL*.34,W*.75,y+cabH-.05,y+cabH+.025],[zt+cabL*.25,W*.75,y+cabH-.05,y+cabH+.025]]),m));
    for(const side of [-1,1]){for(const z of [zt-.55,zt+.48]){box(g,.035,.045,.22,side*(W/2+.014),top-.07,z,plateM);}
      box(g,.035,bodyH*.68,.035,side*(W/2+.012),low,zt,blackM);
      box(g,.20,.10,.26,side*(W/2+.06),top+.05,zt+cabL*.38,m);
    }
  }
  if(glassParts.length&&kind==='truck'){const gm=new T.Mesh(mergeParts(glassParts),carGlass);g.add(gm);}
  const head=[];const tail=[];
  for(const s of [-1,1]){
    head.push([.42,.16,.08,s*(W/2-.34),low+.16,L/2-.02]);
    tail.push([.44,.16,.08,s*(W/2-.34),low+.22,-L/2+.02]);
  }
  const headMesh=new T.Mesh(mergeParts(head),lampOff);g.add(headMesh);
  const tailMesh=new T.Mesh(mergeParts(tail),tailOff);g.add(tailMesh);
  box(g,W*.76,.14,.07,0,low+.03,L/2+.01,blackM);
  for(let j=0;j<4;j++)box(g,W*.65,.016,.075,0,low-.02+j*.04,L/2+.045,rimM);
  box(g,.5,.14,.04,0,low-.06,-L/2-.04,plateM);
  box(g,.5,.16,.03,0,low-.06,L/2+.03,plateM);
  const wheels=[addWheel(g,-W/2+.06,L/2-1.0),addWheel(g,W/2-.06,L/2-1.0),addWheel(g,-W/2+.06,-L/2+1.0),addWheel(g,W/2-.06,-L/2+1.0)];
  if(kind==='truck')wheels.push(addWheel(g,-W/2+.06,-L/2+2.2,.36),addWheel(g,W/2-.06,-L/2+2.2,.36));
  if(kind==='taxi'){
    box(g,.78,.28,.32,0,low+bodyH/2+cabH+.16,0,mat(0xffc23a,{emissive:0xffb020,emissiveIntensity:.35}));
    box(g,.6,.1,.24,0,low+bodyH/2+cabH+.16,0,mat(0x1b2a38));
  }
  box(g,.05,.3,.05,W*.2,low+bodyH/2+cabH+.2,cabZ-.4,blackM);
  for(const w of wheels)w.userData.anim=true;
  bakeStatics(g);
  return {g,kind,L,W,h:low+bodyH+cabH,wheels,head:[headMesh],tail:[tailMesh],brake:false};
}

/* 다른 노선 AI 버스 */
function makeAIBus(route){
  const g=new T.Group(),L=route.id==='village'?8.8:11.2,W=2.5,H=3.0;
  const body=mat(route.color,{roughness:.4,metalness:.12}),glass=mat(0x22323d,{metalness:.4,roughness:.2}),roofM=mat(0xeff0ec,{roughness:.45});
  box(g,W,.5,L,0,.8,0,body);
  box(g,W,.9,L-.2,0,1.45,0,body);
  box(g,W-.1,1.1,L-.1,0,2.45,0,glass);
  box(g,W,.18,L-.1,0,3.05,0,roofM);
  box(g,W*.9,.2,1.6,0,3.2,-.6,roofM);
  for(let z=-L/2+1;z<L/2-1;z+=1.5)for(const s of [-1,1])box(g,.06,.06,.1,s*1.26,1.95,z,mat(0xd6dad8));
  for(const z of [-L/2+1.8,L/2-3.2])for(const s of [-1,1])box(g,.06,2.0,1.1,s*1.26,1.55,z,mat(0x37454f));
  for(const z of [L/2-2.0,-L/2+2.0])for(const s of [-1,1]){const w=addWheel(g,s*1.12,z,.46);}
  box(g,W*.9,.3,.1,0,.9,L/2+.02,mat(0x1a222a));
  for(const side of [-1,1]){
    for(let z=-L/2+1.5;z<L/2-1;z+=1.45){box(g,.075,1.05,.07,side*(W/2+.015),2.45,z,blackM);box(g,.045,.045,1.30,side*(W/2+.025),2.0,z,plateM);}
    box(g,.10,.12,.50,side*(W/2+.20),2.55,L/2-.25,blackM);box(g,.14,.36,.23,side*(W/2+.28),2.38,L/2-.12,carGlass);
    box(g,.055,.55,2.0,side*(W/2+.02),1.25,-L*.27,plateM);
  }
  for(let j=0;j<10;j++)box(g,1.6,.035,.08,0,3.32,-.6+j*.095,blackM);
  box(g,.48,.16,.035,0,.65,-L/2-.05,plateM);
  const dest=new T.Mesh(new T.PlaneGeometry(1.9,.3),new T.MeshBasicMaterial({map:destLed(route.no,route.name,'#ffc23a')}));
  dest.position.set(0,2.8,L/2+.06);g.add(dest);
  const side=new T.Mesh(new T.PlaneGeometry(3.2,.5),new T.MeshBasicMaterial({map:labelTexture(`${route.no} ${route.name}`,'#132433','#ffe08a',512,96)}));
  side.position.set(W/2+.01,2.0,0);side.rotation.y=Math.PI/2;g.add(side);
  const hl=box(g,W*.7,.18,.06,0,.95,L/2+.02,lampOff),tl=box(g,W*.7,.16,.06,0,1.0,-L/2-.02,tailOff);
  for(const grp of g.children)if(grp.type==='Group')grp.userData.anim=true;
  hl.userData.anim=true;tl.userData.anim=true;
  bakeStatics(g);
  return {g,L,W,head:hl,tail:tl};
}

/* 자전거 + 탑승자 */
function makeBike(color=0x2b6fb5){
  const g=new T.Group();
  const frame=mat(color,{metalness:.5,roughness:.4});
  for(const z of [-.55,.55]){const w=new T.Group();w.position.set(0,.34,z);const t=new T.Mesh(new T.TorusGeometry(.32,.035,6,16),tyre);t.rotation.y=Math.PI/2;w.add(t);const sp=new T.Mesh(new T.TorusGeometry(.32,.008,4,12),rimM);sp.rotation.y=Math.PI/2;w.add(sp);g.add(w);}
  box(g,.06,.06,.95,0,.6,0,frame);
  box(g,.06,.5,.06,0,.5,-.5,frame);box(g,.06,.5,.06,0,.5,.5,frame);
  box(g,.3,.04,.06,0,.82,-.45,blackM);box(g,.3,.04,.06,0,.82,.45,blackM);
  box(g,.34,.16,.06,0,.86,-.5,blackM);
  box(g,.36,.55,.26,0,1.15,0,mat(0x3f5f8a));
  const head=new T.Mesh(new T.SphereGeometry(.13,10,8),mat(0xe0b08a));head.position.set(0,1.52,0);g.add(head);
  box(g,.14,.4,.14,0,1.0,-.2,mat(0x2d3440));
  return {g,wheels:g.children.filter(o=>o.type==='Group'&&o.position.y===.34)};
}

/* ---------- 차로·연결 그래프 ---------- */
function buildGraph(){
  const key=(x,z)=>`${Math.round(x)},${Math.round(z)}`;
  const nodes=new Map();
  roads.forEach((r,i)=>{
    r.idx=i;
    for(const [end,p] of [['a',r.a],['b',r.b]]){
      const k=key(...p);let arr=nodes.get(k);if(!arr)nodes.set(k,arr=[]);arr.push({road:r,end});
    }
  });
  return nodes;
}
const keyOf=(x,z)=>`${Math.round(x)},${Math.round(z)}`;

export function createTraffic(scene,{maxCars=64,maxBikes=10,busCount=4}={}){
  const root=new T.Group();scene.add(root);
  const nodes=buildGraph();
  const cars=[],buses=[],bikes=[];
  const types=['sedan','sedan','sedan','suv','suv','taxi','truck','sports','van','sedan'];
  const roadPool=[];
  for(const r of roads){
    const len=Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]);
    if(len<10||r.type==='depot'||r.w<7)continue;
    const weight=Math.max(1,Math.round(len/120))*(r.type==='highway'?2:1)*(r.w>=12?2:1);
    for(let i=0;i<weight;i++)roadPool.push(r);
  }
  function laneOffsets(r){const n=lanesPerDirection(r),lw=laneWidth(r);return Array.from({length:n},(_,i)=>(i+.5)*lw);}
  function spawnCar(i){
    const r=roadPool[Math.floor(rand()*roadPool.length)];
    const len=Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]);
    const dir=rand()<.5?1:-1;
    const lanes=laneOffsets(r),lane=lanes[Math.floor(rand()*lanes.length)];
    let t=.05+rand()*.9; for(let j=0;j<20&&cars.some(c=>c.road===r&&c.dir===dir&&c.lane===lane&&Math.abs(c.t-t)*len<10);j++)t=.05+rand()*.9;
    const kind=types[Math.floor(rand()*types.length)];
    const color=kind==='taxi'?0xe0e2e3:CAR_COLORS[Math.floor(rand()*CAR_COLORS.length)];
    const car=makeCar(kind,color);root.add(car.g);
    Object.assign(car,{road:r,dir,lane,t,len,kind,color,speed:0,desired:0,brake:false,vis:true,fixT:0,fixX:0,fixZ:0,heading:0,visual:0,stopped:0});
    // 시작 위치
    const p=carPos(car);car.g.position.set(p.x,p.y+.12,p.z);car.visual=p.heading;car.g.rotation.y=p.heading;
    cars.push(car);
  }
  function carPos(car){
    const r=car.road,ux=(r.b[0]-r.a[0])/car.len,uz=(r.b[1]-r.a[1])/car.len;
    const baseX=r.a[0]+ux*car.len*car.t,baseZ=r.a[1]+uz*car.len*car.t;
    const rx=-uz*car.dir,rz=ux*car.dir;
    return {x:baseX+rx*car.lane,z:baseZ+rz*car.lane,y:(r.y0||0)+((r.y1||0)-(r.y0||0))*car.t,heading:Math.atan2(car.dir*ux,car.dir*uz)};
  }
  for(let i=0;i<maxCars;i++)spawnCar(i);
  // 다른 노선 버스
  const routeList=Object.values(routes);
  for(let i=0;i<busCount;i++){
    const route=routeList[i%routeList.length];
    const b=makeAIBus(route);root.add(b.g);
    buses.push({mesh:b,route,s:route.total*((i+.35)/busCount),speed:0,wait:0,dir:1,axis:route.id==='branch'||route.id==='loop'?'ns':'ew'});
  }
  // 자전거
  for(let i=0;i<maxBikes;i++){
    const bikePool=roadPool.filter(r=>r.type!=='highway'&&r.type!=='ramp'&&!r.bridge);
    const r=bikePool[Math.floor(rand()*bikePool.length)]||roadPool[0];
    const dir=rand()<.5?1:-1;
    const bike=makeBike(CAR_COLORS[Math.floor(rand()*CAR_COLORS.length)]);
    root.add(bike.g);
    bikes.push({mesh:bike,road:r,dir,t:.1+rand()*.8,len:Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]),speed:4+rand()*2,pedal:rand()*6,phase:rand()*6});
  }

  /* -------- 신호/정체 도우미 -------- */
  /* 도로에 등록된 교차로 목록(road.xs)에서 앞쪽 신호를 찾는다 — 사선 도로도 동일. */
  function signalsAhead(car,time){
    const xs=car.road.xs||[];
    let best=null;
    for(const it of xs){
      if(!it.L.light||it.L.elevated)continue;
      const d=(it.t-car.t)*car.len*car.dir;
      if(d>-6&&d<80&&(!best||d<best.d)){
        const ux=(car.road.b[0]-car.road.a[0])/car.len,uz=(car.road.b[1]-car.road.a[1])/car.len;
        best={L:it.L,d,phase:signalForDir(it.L,time,ux*car.dir,uz*car.dir)};
      }
    }
    const ux=(car.road.b[0]-car.road.a[0])/car.len*car.dir,uz=(car.road.b[1]-car.road.a[1])/car.len*car.dir;
    const x=car.road.a[0]+(car.road.b[0]-car.road.a[0])*car.t,z=car.road.a[1]+(car.road.b[1]-car.road.a[1])*car.t;
    for(const L of intersections){if(!L.light||L.elevated)continue;const dx=L.x-x,dz=L.z-z,d=dx*ux+dz*uz;if(d<0||d>65||Math.abs(dx*uz-dz*ux)>4||best&&d>=best.d)continue;best={L,d,phase:signalForDir(L,time,ux,uz)};}
    return best;
  }
  /* -------- 매 프레임 -------- */
  let lastSlot='day',cap=maxCars;
  function update(dt,time,slot,congestion,focus){
    lastSlot=slot;
    const fx=focus?focus.x:null,fz=focus?focus.z:null;
    const active=Math.min(cap,Math.round(maxCars*Math.min(1,congestion.cars/1.75)));
    // 차량 그룹(도로·방향·차로)
    const groups=new Map();
    for(const car of cars){
      const near=fx===null||Math.hypot(car.g.position.x-fx,car.g.position.z-fz)<460;
      car.moving=(cars.indexOf(car)<active);
      car.g.visible=car.vis=car.moving&&near;
    }
    for(const car of cars){
      if(!car.moving)continue;
      const k=`${car.road.idx}|${car.dir}|${Math.round(car.lane)}`;
      let arr=groups.get(k);if(!arr)groups.set(k,arr=[]);arr.push(car);
    }
    for(const arr of groups.values())arr.sort((a,b)=>a.dir>0?a.t-b.t:b.t-a.t);
    const speedScale={morning:.8,day:1,school:.9,evening:.72,night:1.12}[slot]||1;
    const spatial=new Map(),cell=20,key=(x,z)=>`${Math.floor(x/cell)},${Math.floor(z/cell)}`;
    for(const c of cars)if(c.moving){const p=carPos(c),k=key(p.x,p.z);if(!spatial.has(k))spatial.set(k,[]);spatial.get(k).push({c,...p});}
    if(focus&&Number.isFinite(focus.heading)){const k=key(focus.x,focus.z);if(!spatial.has(k))spatial.set(k,[]);spatial.get(k).push({c:{L:12,speed:Math.abs(focus.speed||0)},...focus});}
    let sumRatio=0,sumCars=0;
    for(const car of cars){
      if(!car.moving)continue;
      const base={sedan:12.5,suv:12,taxi:13.5,truck:9.5,sports:15.5,van:11.5}[car.kind]||12;
      let target=Math.min(base*speedScale,roadLimit(car.road)/3.6);
      // 교차로 근처 감속
      const r=car.road,ux=(r.b[0]-r.a[0])/car.len,uz=(r.b[1]-r.a[1])/car.len;
      const px=r.a[0]+ux*car.len*car.t,pz=r.a[1]+uz*car.len*car.t;
      // 정체: 도심(x -300..350, z -260..120) 안에서는 차량 밀도가 높을 때 느려진다
      const inCore=px>-320&&px<380&&pz>-280&&pz<160;
      if(inCore)target*=congestion.city;
      // 앞차 거리 유지
      const k=`${car.road.idx}|${car.dir}|${Math.round(car.lane)}`,arr=groups.get(k);
      const idx=arr.indexOf(car);const ahead=arr[idx+1];
      if(ahead){
        const gap=Math.abs(ahead.t-car.t)*car.len-(ahead.kind==='truck'?6.4:4.8);
        if(gap<12)target=Math.min(target,Math.max(0,ahead.speed+ (gap-3)*.9));
        if(gap<2.4)target=0;
      }
      const cp=carPos(car),cx=Math.floor(cp.x/cell),cz=Math.floor(cp.z/cell);
      for(let ix=cx-1;ix<=cx+1;ix++)for(let iz=cz-1;iz<=cz+1;iz++)for(const o of spatial.get(`${ix},${iz}`)||[]){if(o.c===car||Math.abs((o.y||0)-cp.y)>2)continue;const dx=o.x-cp.x,dz=o.z-cp.z,along=(dx*ux+dz*uz)*car.dir,lat=Math.abs(dx*uz-dz*ux);if(along>0&&along<25&&lat<2.5){const gap=along-(car.L+(o.c.L||5))/2-2;target=Math.min(target,Math.max(0,gap*.85));}}
      // 신호
      const sig=signalsAhead(car,time);
      if(sig){
        const stop=sig.d-Math.max(4,(sig.L.radius||0)+3);
        if(sig.phase!=='green'&&stop>=-0.15)target=Math.min(target,Math.max(0,(stop-1.5)*.9));
      }
      // 철도 건널목
      for(const c of CROSSINGS){
        const along=(c.x-px)*(car.dir*ux)+(c.z-pz)*(car.dir*uz);
        const lat=Math.abs((c.x-px)*(-car.dir*uz)+(c.z-pz)*(car.dir*ux));
        if(along>-6&&along<44&&lat<12&&crossingActiveAt(c.z,time))target=Math.min(target,Math.max(0,(along-4)*.8));
      }
      // 가속/감속
      const acc=car.speed<target?2.6:-6.5;
      car.speed+=(target-car.speed)*Math.min(1,dt*(car.speed<target?1.1:2.4));
      car.speed=Math.max(0,Math.min(car.speed,target+Math.max(0,car.speed-target)*.25));if(ahead)car.speed=Math.min(car.speed,Math.max(0,(Math.abs(ahead.t-car.t)*car.len-(ahead.L+car.L)/2-2)/Math.max(dt,.001)));if(sig&&sig.phase!=='green'){const remain=sig.d-Math.max(4,(sig.L.radius||0)+3)-car.L/2;if(remain>=0)car.speed=Math.min(car.speed,remain/Math.max(dt,.001));}
      car.brake=target<car.speed-.4||car.speed<.4;
      sumRatio+=car.speed/Math.max(1,target);sumCars++;
      // 진행
      car.t+=car.dir*car.speed*dt/car.len;
      if(car.t>=1||car.t<=0){advance(car,car.t>=1?'b':'a');}
      const p=carPos(car);
      // 회전 보정(코너에서 차선 이동을 부드럽게)
      if(car.fixT>0){car.fixT-=dt;const f=Math.max(0,car.fixT)/.55;p.x+=car.fixX*f;p.z+=car.fixZ*f;}
      car.g.position.set(p.x,p.y+.12,p.z);car.visual+=Math.atan2(Math.sin(p.heading-car.visual),Math.cos(p.heading-car.visual))*Math.min(1,dt*7);car.g.rotation.y=car.visual;
      if(car.vis){
        for(const w of car.wheels)w.rotation.y+=car.speed*dt/.33;
        if(car.tail)for(const t of car.tail)t.material=car.brake?tailOn:tailOff;
        const night=slot==='night'||slot==='evening';
        if(car.head)for(const h of car.head)h.material=night?lampOn:lampOff;
      }
    }
    /* -------- AI 버스 -------- */
    for(const b of buses){
      const route=b.route;
      if(b.s>=route.total-.01){b.speed=0;b.wait=0;b.s=0;}
      const p=routePoint(route,b.s);
      // 정류장 정차
      let targetSpeed=b.wait>0?0:Math.min(roadLimit(nearestRoad(p.x,p.z))/3.6,9.5*(slot==='night'?1.1:1)*congestion.city);
      const nextStop=route.stops.find(s=>s.at>b.s+.4&&s.at-b.s<26);
      if(nextStop&&b.wait<=0&&nextStop.at-b.s<6){b.wait=5.5;b.s=nextStop.at;}
      if(b.wait>0){b.wait-=dt;targetSpeed=0;}
      const ux=Math.sin(p.heading),uz=Math.cos(p.heading);for(const L of intersections){if(!L.light||L.elevated)continue;const dx=L.x-p.x,dz=L.z-p.z,d=dx*ux+dz*uz;if(d<0||d>65||Math.abs(dx*uz-dz*ux)>5)continue;if(signalForDir(L,time,ux,uz)!=='green'){const gap=d-(L.radius||L.maxW/2)-5;if(gap>=-2)targetSpeed=Math.min(targetSpeed,Math.max(0,gap*.9));}}
      for(const c of cars){if(!c.moving)continue;const q=carPos(c),dx=q.x-p.x,dz=q.z-p.z,d=dx*ux+dz*uz;if(d>0&&d<24&&Math.abs(dx*uz-dz*ux)<2.8)targetSpeed=Math.min(targetSpeed,Math.max(0,(d-9)*.85));}
      for(const c of CROSSINGS){const dx=c.x-p.x,dz=c.z-p.z,d=dx*ux+dz*uz;if(d>0&&d<45&&Math.abs(dx*uz-dz*ux)<12&&crossingActiveAt(c.z,time))targetSpeed=Math.min(targetSpeed,Math.max(0,(d-8)*.8));}
      b.speed=Math.min(targetSpeed,b.speed+dt*2);b.s=Math.min(route.total,b.s+b.speed*dt);
      const bnear=fx===null||Math.hypot(p.x-fx,p.z-fz)<520;
      b.mesh.g.visible=bnear;
      if(bnear){b.mesh.g.position.set(p.x,groundHeight(p.x,p.z,b.mesh.g.position.y)+.12,p.z);b.mesh.g.rotation.y=p.heading;}
      for(const w of b.mesh.g.children)if(w.type==='Group')w.rotation.y+=b.speed*dt/.46;
    }
    /* -------- 자전거 -------- */
    for(const bk of bikes){
      const br=bk.road,bux=(br.b[0]-br.a[0])/bk.len,buz=(br.b[1]-br.a[1])/bk.len;const bs=signalsAhead({road:br,t:bk.t,len:bk.len,dir:bk.dir},time);const v=bs&&bs.phase!=='green'&&bs.d<Math.max(6,(bs.L.radius||0)+4)&&bs.d>=0?0:bk.speed;bk.t+=bk.dir*v*dt/bk.len;
      if(bk.t>1||bk.t<0){bk.dir*=-1;bk.t=Math.min(.99,Math.max(.01,bk.t));}
      const r=bk.road,ux=(r.b[0]-r.a[0])/bk.len,uz=(r.b[1]-r.a[1])/bk.len;
      const bx=r.a[0]+ux*bk.len*bk.t, bz=r.a[1]+uz*bk.len*bk.t;
      const off=(r.w/2-.9)*bk.dir;
      bk.mesh.g.position.set(bx-uz*off,.26,bz+ux*off);
      bk.mesh.g.rotation.y=Math.atan2(bk.dir*ux,bk.dir*uz);
      bk.phase+=dt*7*bk.speed/5;
      for(const w of bk.mesh.wheels)w.rotation.x+=bk.speed*dt/.32;
    }
    return {congestion:sumCars?Math.max(0,Math.min(1.4,sumRatio/sumCars)):1,cars:cars.filter(c=>c.vis).length};
  }
  function advance(car,endKey){
    const r=car.road;
    const p=endKey==='b'?r.b:r.a;
    const list=nodes.get(keyOf(...p))||[];
    const fwd={x:(r.b[0]-r.a[0])/car.len*car.dir,z:(r.b[1]-r.a[1])/car.len*car.dir};
    let best=null,bestDot=-2;
    for(const n of list){
      if(n.road===r)continue;
      if(Math.abs((endKey==='b'?r.y1:r.y0)-(n.end==='a'?n.road.y0:n.road.y1))>1.5)continue;
      if((r.type==='highway')!==(n.road.type==='highway')&&r.type!=='ramp'&&n.road.type!=='ramp')continue;
      const nr=n.road,nl=Math.hypot(nr.b[0]-nr.a[0],nr.b[1]-nr.a[1]);
      const nux=(nr.b[0]-nr.a[0])/nl,nuz=(nr.b[1]-nr.a[1])/nl;
      const dir=n.end==='a'?1:-1;
      const dot=nux*dir*fwd.x+nuz*dir*fwd.z;
      if(dot>bestDot){bestDot=dot;best={road:nr,end:n.end,dir,len:nl};}
    }
    if(!best||bestDot<-.5){car.t=endKey==='b'?.999:.001;car.speed=0;return;}
    // 새 차선으로 이동
    const old=carPos(car);
    car.road=best.road;car.dir=best.dir;car.len=best.len;
    const lanes=laneOffsets(best.road);car.lane=lanes.reduce((a,b)=>Math.abs(a-car.lane)<Math.abs(b-car.lane)?a:b);
    car.t=best.end==='a'?0.001:.999;
    const np=carPos(car);
    car.fixX=old.x-np.x;car.fixZ=old.z-np.z;car.fixT=.55;
    car.speed=Math.min(car.speed,7);
  }
  function routePoint(route,s){
    const seg=route.segs.find(v=>s<=v.start+v.len)||route.segs[route.segs.length-1];
    const t=Math.min(1,Math.max(0,(s-seg.start)/seg.len));
    const dx=(seg.b[0]-seg.a[0])/seg.len,dz=(seg.b[1]-seg.a[1])/seg.len;
    const x=seg.a[0]+dx*seg.len*t,z=seg.a[1]+dz*seg.len*t,r=nearestRoad(x,z),off=Math.max(1.2,r.w/2-(r.type==='highway'?2:0)-laneWidth(r)/2);
    const st=route.stops.find(p=>Math.abs(p.at-s)<.5);if(st)return {x:st.x,z:st.z,heading:Math.atan2(st.dx,st.dz)};
    return {x:x-dz*off,z:z+dx*off,heading:Math.atan2(dx,dz)};
  }

  function status(){
    let moving=0,total=0;
    for(const c of cars){if(!c.vis)continue;total++;if(c.speed>2)moving++;}
    const ratio=total?moving/total:0;
    return ratio>.72?'원활':ratio>.45?'서행':'정체';
  }
  function setCap(n){cap=Math.max(4,Math.min(maxCars,n|0));}
  return {root,cars,buses,bikes,update,status,nodes,setCap,get cap(){return cap;}};
}

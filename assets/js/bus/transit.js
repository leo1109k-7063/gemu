import * as T from '../landing/vendor/three.module.min.js';
import {box,cyl,mat,labelTexture,Batch,bakeStatics} from './prims.js?v=20261223bushq3';
import {rail,railPose,railDipY,routes,metroLines,landmarks,nearestRoad} from './map.js?v=20261223bushq3';
import {metroDepth,metroSchedule} from './metro-service.js?v=20261223bushq3';
import {person} from './vehicle.js?v=20261223bushq4';
import {subwayTile,stoneLedge} from './textures.js?v=20261223bushq4';

/* ==========================================================================
   철도 · 지하철 에셋
   · 지상 열차: 고속열차(KTX형)·여객열차(ITX/무궁화형)·화물열차(컨테이너/유조/벌크)
   · 지하철: 3개 노선 전동차 + 지상 출입구·개착역(반지하)·고가역
   ========================================================================== */
const steel=mat(0x9aa3a9,{metalness:.72,roughness:.32});
const darkM=mat(0x2b3035),glassDark=mat(0x1b2a36,{metalness:.5,roughness:.16,emissive:0x2a3a44,emissiveIntensity:.18});
const KFONT='"Noto Sans KR","Noto Sans CJK KR",system-ui,sans-serif';
const hexC=c=>'#'+c.toString(16).padStart(6,'0');

function wheel(car,x,y,z,r=.42){
  const g=new T.Group();g.position.set(x,y,z);car.add(g);
  const t=cyl(g,r,r,.2,0,0,0,mat(0x24282c,{roughness:.9}),14);t.rotation.z=Math.PI/2;
  const rim=cyl(g,r*.6,r*.6,.22,0,0,0,steel,12);rim.rotation.z=Math.PI/2;
  return g;
}
function bogie(car,z){
  box(car,2.0,.24,2.45,0,.62,z,mat(0x2f3438));
  for(const sd of [-1,1]){
    box(car,.15,.23,2.48,sd*.96,.57,z,darkM);
    for(const dz of [-.9,.9]){wheel(car,sd*.9,.44,z+dz,.4);
      box(car,.18,.25,.30,sd*1.02,.51,z+dz,steel);
      cyl(car,.09,.09,.15,sd*.94,.77,z+dz,darkM,8);}
  }
}
function roundedRoof(g,len,cy,w,h,m){
  const pos=[],ix=[],n=24;
  for(const z of [-len/2,len/2])for(let j=0;j<=n;j++){const a=j/n*Math.PI;pos.push(Math.cos(a)*w,cy+Math.sin(a)*h,z);}
  for(let j=0;j<n;j++){const a=j,b=j+1,c=j+n+1,d=c+1;ix.push(a,b,c,b,d,c);}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(ix);geo.computeVertexNormals();g.add(new T.Mesh(geo,m));
}
/* 일반 객차 — 창문 띠·출입문·지붕 냉방 */
function coach(parent,{len=18.4,body=0xd9dee1,stripe=0x2f5fa8,stripes=2,windows=7,door=true,zi=0,roofBand=0x9aa1a4}){
  const g=new T.Group();g.position.z=zi;parent.add(g);
  const bodyM=mat(body,{roughness:.44,metalness:.16}),stripeM=mat(stripe,{roughness:.4}),roofM=mat(roofBand,{roughness:.55});
  box(g,3.0,2.9,len,0,2.15,0,bodyM);
  for(let i=0;i<stripes;i++)box(g,3.04,.30,len-.2,0,2.62-i*.42,0,stripeM);
  roundedRoof(g,len-.10,3.60,1.49,.65,roofM);
  box(g,2.94,.5,len,0,.72,0,darkM);
  for(let k=0;k<windows;k++)for(const s of [-1,1])box(g,.06,1.0,(len-3.4)/windows-.4,s*1.51,2.95,-len/2+1.9+k*((len-3.6)/Math.max(1,windows-1)),glassDark);
  for(const end of [-1,1]){box(g,2.1,1.2,.08,0,2.9,end*(len/2-.04),glassDark);box(g,1.9,1.6,.06,0,1.55,end*(len/2-.02),darkM);}
  if(door)for(const s of [-1,1])for(const dz of [-len*.24,len*.24]){
    box(g,.07,2.1,1.3,s*1.525,1.85,dz,mat(0x39424a));
    box(g,.075,1.0,1.26,s*1.53,2.55,dz,glassDark);
  }
  for(const dz of [-len/2+2.7,len/2-2.7])bogie(g,dz);
  box(g,1.0,.3,2.0,0,4.32,-len*.18,darkM);
  for(const side of [-1,1]){for(let j=0;j<12;j++)box(g,.04,.035,.12,side*1.52,1.18,-len*.2+j*.15,darkM);
    for(const dz of [-len*.24,len*.24]){box(g,.035,1.65,.035,side*1.57,1.84,dz,darkM);box(g,.045,.20,.06,side*1.57,1.70,dz+.28,steel);}}
  for(let j=0;j<8;j++)box(g,1.0,.045,.06,0,4.50,-len*.18-.7+j*.2,steel);
  return g;
}
/* 기관차 — 유선형 앞코(고속열차) 또는 각진 차체(여객·화물) */
function loco(parent,{len=18.4,body=0xdfe4e8,stripe=0x1a4f9c,sleek=true,zi=0,panto=true}){
  const g=new T.Group();g.position.z=zi;parent.add(g);
  const bodyM=mat(body,{roughness:.36,metalness:.22}),stripeM=mat(stripe,{roughness:.4});
  box(g,2.98,2.6,len,0,2.05,0,bodyM);
  box(g,3.02,.26,len-.2,0,2.9,0,stripeM);
  box(g,2.9,.34,len-.2,0,3.32,0,mat(0x9aa1a4));
  box(g,2.9,.42,len,0,.7,0,darkM);
  if(sleek){
    const sections=[[0,1.48,.86,3.50],[.45,1.46,.87,3.46],[.9,1.36,.88,3.28],[1.5,1.20,.91,3.00],[2.1,1.02,.94,2.62],[2.7,.76,.97,2.18],[3.12,.51,1.0,1.82],[3.35,.27,1.04,1.58],[3.40,.10,1.16,1.46]];
    const vertices=[],indices=[];for(const [z,w,lo,hi] of sections)for(let i=0;i<24;i++){const a=i*Math.PI/12;vertices.push(Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.72*w,(lo+hi)/2+Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.72*(hi-lo)/2,len/2+z);}
    for(let j=0;j<sections.length-1;j++)for(let i=0;i<24;i++){const a=j*24+i,b=j*24+(i+1)%24;indices.push(a,b,a+24,b,b+24,a+24);}
    const tip=vertices.length/3;vertices.push(0,1.31,len/2+3.42);for(let j=0;j<24;j++)indices.push(tip,tip-24+j,tip-24+(j+1)%24);
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();const nose=new T.Mesh(geo,bodyM);nose.material=bodyM.clone();nose.material.side=T.DoubleSide;g.add(nose);
    const wind=box(g,1.48,.64,.07,0,2.92,len/2+1.34,mat(0x16242f,{roughness:.12,metalness:.55}));wind.rotation.x=-.68;
    for(const sd of [-1,1]){
      const m=box(g,.28,.12,.055,sd*.68,1.69,len/2+2.65,mat(0xfff3c4,{emissive:0xfff3c4,emissiveIntensity:1.0}));m.rotation.y=sd*.48;
    }
    box(g,2.2,.10,.14,0,3.32,len/2+.45,stripeM);
  }else{
    box(g,2.96,1.4,1.2,0,2.1,len/2+.6,bodyM);
    box(g,2.2,.9,.08,0,2.5,len/2+1.2,mat(0x16242f,{roughness:.15,metalness:.5}));
    box(g,2.4,.18,.1,0,1.2,len/2+1.22,mat(0xfff2c0,{emissive:0xfff2c0,emissiveIntensity:1.2}));
    for(const s of [-1,1])box(g,.3,.22,.1,s*.95,1.6,len/2+1.22,mat(0xfff3c4,{emissive:0xfff3c4,emissiveIntensity:1.4}));
    for(const s of [-1,1])box(g,.1,.8,2.4,s*1.5,2.4,0,glassDark);
  }
  for(const dz of [-len/2+2.8,len/2-2.8])bogie(g,dz);
  if(panto){box(g,1.4,.1,.3,0,3.62,-1.0,steel);box(g,.08,.7,.08,-.5,3.9,-1.0,steel);box(g,.08,.7,.08,.5,3.9,-1.0,steel);}
  return g;
}
/* 지상 열차 한 편성 */
function surfaceTrain(kind){
  const g=new T.Group();
  let cars=4,len=18.4;
  if(kind==='ktx'){
    cars=5;len=19.2;
    loco(g,{len,body:0xf0f3f5,stripe:0x1a4f9c,sleek:true,zi:(cars-1)/2*len});
    for(let i=1;i<cars;i++)coach(g,{len,body:0xf0f3f5,stripe:0x1a4f9c,stripes:2,windows:7,zi:((cars-1)/2-i)*len,roofBand:0xb9c2c8});
  }else if(kind==='itx'){
    cars=5;
    loco(g,{len,body:0xeef1f3,stripe:0xc0392b,sleek:false,zi:(cars-1)/2*len});
    for(let i=1;i<cars;i++)coach(g,{len,body:0xf2f4f5,stripe:0xc0392b,stripes:2,windows:7,zi:((cars-1)/2-i)*len});
  }else if(kind==='mugunghwa'){
    cars=4;
    loco(g,{len,body:0x2f4f7a,stripe:0xd9b23a,sleek:false,zi:(cars-1)/2*len});
    for(let i=1;i<cars;i++)coach(g,{len,body:0xe9e4d6,stripe:0x2f6f52,stripes:2,windows:7,zi:((cars-1)/2-i)*len});
  }else{ // 화물
    cars=6;
    const locoM=loco(g,{len,body:0x27466b,stripe:0xd8a02c,sleek:false,zi:(cars-1)/2*len,panto:false});
    const flats=[];
    for(let i=1;i<cars;i++){
      const z=((cars-1)/2-i)*len;
      box(g,2.9,.32,len-1.2,0,1.0,z,darkM);
      box(g,2.7,.2,len-1.0,0,1.18,z,mat(0x584a3a));
      const t=(i-1)%3;
      if(t===0){ // 컨테이너 2단
        const cols=[0xc0392b,0x2f6f9c,0x2e7d4f,0xd8a02c,0x8e4b8b];
        for(let k=0;k<2;k++)for(let q=0;q<2;q++)box(g,2.5,2.3,6.6,0,2.4+k*2.4,z-3.6+q*7.2,mat(cols[(i+k+q)%cols.length],{roughness:.7}));
        for(let k=0;k<2;k++)box(g,2.56,.08,13.6,0,3.55+k*2.4,z,mat(0x4a4a4a));
      }else if(t===1){ // 유조차
        const tank=new T.Mesh(new T.CylinderGeometry(1.45,1.45,len-2.4,18),mat(0xc9cdd1,{metalness:.5,roughness:.35}));
        tank.rotation.x=Math.PI/2;tank.position.set(0,2.6,z);g.add(tank);
        box(g,2.2,.2,len-2,0,3.98,z,mat(0x9aa1a4));
        cyl(g,.5,.5,.4,0,4.1,z,mat(0x707880));
      }else{ // 벌크(석탄) 화차
        box(g,2.8,1.9,len-1.6,0,2.2,z,mat(0x3f4a55,{roughness:.8}));
        box(g,2.5,.4,len-2.0,0,3.05,z,mat(0x23282c));
        box(g,2.86,.16,len-1.4,0,3.2,z,mat(0x6f7880));
      }
      for(const dz of [-len/2+.9,len/2-.9])bogie(g,z+dz);
      flats.push(z);
    }
  }
  const total=cars*len;
  const units=[];
  for(let i=0;i<cars;i++){const offset=((cars-1)/2-i)*len;const unit=new T.Group();unit.userData.offset=offset;units.push(unit);}
  for(const child of [...g.children]){const i=Math.max(0,Math.min(cars-1,Math.round((cars-1)/2-child.position.z/len)));const unit=units[i];unit.add(child);child.position.z-=unit.userData.offset;}
  for(const unit of units){g.add(unit);bakeStatics(unit);}
  return {g,len:total,cars,kind,units};
}

/* ---------------------------------------------------------------- 지하철 */
function stationSignCanvas({lineNo,lineName,stationName,color,transfer}){
  const c=document.createElement('canvas');c.width=1024;c.height=192;const a=c.getContext('2d');
  a.fillStyle='#f7fafc';a.fillRect(0,0,1024,192);
  a.fillStyle=hexC(color);a.beginPath();a.arc(96,96,62,0,Math.PI*2);a.fill();
  a.fillStyle='#fff';a.font=`bold 74px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';a.fillText(lineNo,96,100);
  a.fillStyle='#12283a';a.font=`bold 76px ${KFONT}`;a.textAlign='left';a.fillText(stationName,190,86);
  a.fillStyle='#4a6478';a.font=`bold 40px ${KFONT}`;a.fillText(lineName,192,148);
  if(transfer&&transfer.length){
    for(let i=0;i<transfer.length;i++){
      const t=metroLines.find(l=>l.id===transfer[i]);if(!t)continue;
      a.fillStyle=hexC(t.color);a.beginPath();a.arc(880+i*60,60,26,0,Math.PI*2);a.fill();
      a.fillStyle='#fff';a.font=`bold 34px ${KFONT}`;a.textAlign='center';a.fillText(t.no,880+i*60,62);
    }
  }
  a.strokeStyle=hexC(color);a.lineWidth=12;a.strokeRect(6,6,1012,180);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
}
const signCache=new Map();
const stationSign=st=>{const k=st.lineId+st.name;let t=signCache.get(k);if(!t){t=stationSignCanvas({lineNo:st.lineNo,lineName:st.lineName,stationName:st.name,color:st.color,transfer:st.transfer});signCache.set(k,t);}return t;};

function subwayCar(parent,{len=16.2,lineColor=0x00a84d,zi=0}){
  const g=new T.Group();g.position.z=zi;parent.add(g);
  const silver=mat(0xcfd6da,{metalness:.5,roughness:.3}),lineM=mat(lineColor,{roughness:.38}),dark=mat(0x2a3036),
    win=mat(0x1a2833,{metalness:.5,roughness:.15,emissive:0xf2e2b0,emissiveIntensity:.35}),roofM=mat(0x8e979c);
  box(g,2.9,.16,len,0,.72,0,silver);box(g,2.9,.22,len,0,3.16,0,silver);
  g.userData.doors=[];
  for(const side of [-1,1]){let prev=-len/2;for(const z of [-4.6,0,4.6,len/2+.7]){const end=Math.min(len/2,z-.7),w=end-prev;if(w>.1)box(g,.10,2.35,w,side*1.40,1.94,(prev+end)/2,silver);prev=z+.7;}
    for(const z of [-4.6,0,4.6])for(const d of [-1,1]){const panel=new T.Group();panel.userData.anim=true;panel.position.set(side*1.47,0,z+d*.35);g.add(panel);box(panel,.08,1.95,.69,0,1.76,0,silver);box(panel,.09,.66,.55,side*.01,2.38,0,win);g.userData.doors.push({panel,z:z+d*.35,d});}
  }
  
  box(g,2.9,.12,len-.2,0,2.95,0,lineM);
  roundedRoof(g,len-.10,3.21,1.45,.26,roofM);
  box(g,2.86,.5,len,0,.65,0,dark);
  for(const z of [-6.5,-2.3,2.3,6.5])for(const s of [-1,1])box(g,.05,.86,1.5,s*1.46,2.55,z,win);
  
  for(const end of [-1,1])box(g,1.9,1.1,.06,0,2.5,end*(len/2-.02),win);
  box(g,.8,.16,1.6,0,3.5,0,mat(0x6f777c));
  for(const dz of [-len*.34,len*.34])bogie(g,dz);
  
  for(let j=0;j<9;j++)box(g,.76,.035,.05,0,3.61,-.7+j*.17,dark);
  return g;
}
function subwayTrain(line,{cars=3}={}){
  const g=new T.Group(),len=16.2;
  const units=[];for(let i=0;i<cars;i++)units.push(subwayCar(g,{len,lineColor:line.color,zi:(i-(cars-1)/2)*len}));
  // 전두부
  const head=new T.Group();head.position.z=(cars-1)/2*len+len/2;g.add(head);
  const silver=mat(0xcfd6da,{metalness:.5,roughness:.3}),lineM=mat(line.color,{roughness:.38}),win=mat(0x1a2833,{metalness:.5,roughness:.15,emissive:0xf2e2b0,emissiveIntensity:.4});
  box(head,2.7,2.2,1.6,0,1.8,.5,silver);
  box(head,2.3,1.2,1.2,0,2.6,.9,silver);
  box(head,1.6,.9,1.2,0,3.05,1.0,silver);
  box(head,2.0,.7,.08,0,2.5,1.62,win);
  for(const sd of [-1,1]){
    box(head,.34,.16,.095,sd*.86,1.25,1.62,mat(0xfff4c6,{emissive:0xfff4c6,emissiveIntensity:1.1}));
    box(head,.055,.65,.04,sd*.34,2.5,1.68,darkM);
  }
  box(head,2.4,.3,1.0,0,3.5,.9,lineM);
  const rear=head.clone(true);rear.position.z=-head.position.z;rear.rotation.y=Math.PI;g.add(rear);
  // 행선판
  const dc=document.createElement('canvas');dc.width=512;dc.height=128;const a=dc.getContext('2d');
  a.fillStyle='#08131c';a.fillRect(0,0,512,128);a.fillStyle=hexC(line.color);a.fillRect(0,0,14,128);
  a.fillStyle='#ffd45a';a.font=`bold 56px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';a.fillText(`${line.no} ${line.stations[line.stations.length-1].name} 방면`,290,66,470);
  const dt=new T.CanvasTexture(dc);dt.colorSpace=T.SRGBColorSpace;
  const dest=new T.Mesh(new T.PlaneGeometry(1.9,.42),new T.MeshBasicMaterial({map:dt}));
  dest.position.set(0,3.05,1.66);head.add(dest);
  const dest2=dest.clone();dest2.position.set(0,3.05,-((cars-1)/2*len+len/2)-.02);dest2.rotation.y=Math.PI;g.add(dest2);
  return {g,len:cars*len,cars,doors:units.flatMap(u=>u.userData.doors)};
}

/* 지상 출입구 — 캐노피·계단·폴사인(노선 배지 + 역명) */
function entrance(st,line,ang){
  const g=new T.Group();world_pos(g,st);
  g.rotation.y=ang;
  const conc=mat(0xc2c6be,{roughness:.9}),steel2=mat(0x8d99a2,{metalness:.5,roughness:.4}),
    glass=mat(0x9ab6c4,{transparent:true,opacity:.45,depthWrite:false}),tac=mat(0xe0b53a,{roughness:.7});
  box(g,7.6,.3,5.2,0,.15,0,conc);
  box(g,6.2,.5,4.0,0,-.2,0,mat(0x1a1e21));
  for(let i=0;i<9;i++)box(g,5.5,.15,.42,0,.16-i*.13,1.7-i*.43,mat(0xb6bbb3));
  box(g,6.2,.06,.5,0,.32,1.9,tac);
  for(const [px,pz] of [[-4.2,-2.2],[-4.2,2.2],[3.0,-2.2],[3.0,2.2]])box(g,.16,3.3,.16,px,1.65,pz,steel2);
  box(g,7.6,.18,5.2,0,3.4,0,mat(0xdde2e2));
  box(g,7.0,.08,4.8,0,3.28,0,glass);
  // 폴사인
  box(g,.22,4.4,.22,3.3,2.2,0,steel2);
  const sign=new T.Mesh(new T.PlaneGeometry(3.0,.56),new T.MeshBasicMaterial({map:stationSign(st),side:T.DoubleSide}));
  sign.position.set(3.3,4.15,0);sign.rotation.y=Math.PI/2;g.add(sign);
  const name=new T.Mesh(new T.PlaneGeometry(4.2,.8),new T.MeshBasicMaterial({map:stationSign(st),side:T.DoubleSide}));
  name.position.set(0,3.72,2.7);g.add(name);
  return g;
}
function world_pos(g,st){g.position.set(st.ex,0,st.ez);}

/* 개착역(반지하 단면) — 선로 방향을 따라 승강장·역명판 */
function cutStation(st,line,ang){
  const g=new T.Group();g.position.set(st.x,0,st.z);g.rotation.y=ang;
  const W=64,D=30;
  const wallM=mat(0xffffff,{map:subwayTile(),roughness:.85}),floorM=mat(0x8a8f8c),conc=mat(0xa8aca6),
    lineM=mat(line.color,{roughness:.45}),tac=mat(0xe0b53a,{roughness:.7}),glass=mat(0x9fc8d8,{transparent:true,opacity:.35,depthWrite:false});
  box(g,W,.3,D,0,.15,0,conc);
  box(g,W-2,.12,D-2,0,.32,0,mat(0x6f7270));
  // 승강장 2면
  for(const s of [-1,1]){
    box(g,W-4,1.0,6.0,0,.85,s*(D/2-4.2),floorM);
    box(g,W-4.1,.06,5.8,0,1.38,s*(D/2-4.2),mat(0xb9bdb8));
    box(g,W-4.4,.05,.34,0,1.41,s*(D/2-6.0),tac);
  }
  // 선로 2선
  for(const z of [-2.4,2.4]){
    box(g,W-.6,.16,2.3,0,.44,z,mat(0x6b6459));
    for(let x=-W/2+1;x<W/2-1;x+=1.4)box(g,.24,.12,2.1,x,.52,z,mat(0x5a4634));
    for(const dz of [-.7,.7])box(g,W-.6,.12,.12,0,.6,z+dz,steel);
  }
  // 벽체
  for(const s of [-1,1]){
    box(g,W,3.0,.5,0,1.5,s*(D/2-.25),wallM);
    box(g,.45,3.0,D,s*(W/2-.22),1.1,0,wallM);
    const sign=new T.Mesh(new T.PlaneGeometry(15,2.6),new T.MeshBasicMaterial({map:stationSign(st),side:T.DoubleSide}));
    sign.position.set(0,2.2,s*(D/2-.55));sign.rotation.y=s>0?Math.PI:0;g.add(sign);
  }
  for(const s of [-1,1])box(g,.45,3.0,D,s*(W/2-.22),1.1,0,wallM);
  // 기둥·조명
  for(let x=-W/2+7;x<W/2-4;x+=10){box(g,.34,3.0,.34,x,1.3,0,conc);box(g,1.2,.16,.4,x,2.85,0,mat(0xfff0c8,{emissive:0xffe9b0,emissiveIntensity:.9}));}
  // 스크린도어
  for(const s of [-1,1])for(let x=-W/2+3;x<W/2-3;x+=4.2)box(g,.08,1.5,3.4,x,1.9,s*(D/2-7.6),glass);
  // 계단
  const stair=new T.Group();stair.position.set(-W/2+8,0,D/2+2.2);g.add(stair);
  box(stair,7.0,.3,4.6,0,.15,0,conc);
  for(let i=0;i<7;i++)box(stair,6.2,.16,.6,0,.3+i*.16,-1.3+i*.42,mat(0xb0b4ae));
  for(const s of [-1,1])box(stair,.12,1.0,4.6,s*3.3,.8,0,mat(0x9fa8a6,{metalness:.4}));
  box(stair,7.2,.16,4.8,0,3.2,0,mat(0xe3e7e6));
  const msign=new T.Mesh(new T.PlaneGeometry(5.0,1.0),new T.MeshBasicMaterial({map:stationSign(st),side:T.DoubleSide}));
  msign.position.set(-W/2+8,3.8,D/2+5.0);g.add(msign);
  return g;
}

/* 고가역 — 고가 선로 위 승강장 */
function elevStation(st,line,ang){
  const g=new T.Group();g.position.set(st.x,0,st.z);g.rotation.y=ang;
  const W=60,D=20,y=9.2;
  const conc=mat(0xc3c6c0,{roughness:.88}),deckM=mat(0x9aa3a9,{roughness:.7}),lineM=mat(line.color,{roughness:.45}),tac=mat(0xe0b53a,{roughness:.7});
  box(g,W,.9,D,0,y,0,conc);
  box(g,W-6,.06,D-6,0,y+.5,0,mat(0xb9bdb8));
  for(const s of [-1,1]){box(g,W-6,.05,.34,0,y+.52,s*4.4,tac);box(g,W,1.0,.3,0,y+1.0,s*(D/2-.2),mat(0xd6d8d2));}
  for(const z of [-2.2,2.2]){box(g,W-.4,.2,2.0,0,y+.6,z,mat(0x6b6459));for(const dz of [-.6,.6])box(g,W-.4,.1,.1,0,y+.75,z+dz,steel);}
  for(let x=-W/2+8;x<W/2-6;x+=12)for(const s of [-1,1])box(g,.4,y,.4,x,y/2,s*(D/2-2.4),conc);
  for(let x=-W/2+6;x<W/2-6;x+=12){box(g,1.2,.16,3.0,x,y+4.4,0,mat(0xfff0c8,{emissive:0xffe9b0,emissiveIntensity:.8}));for(const s of [-1,1])box(g,.14,4.0,.14,x,y+2.4,s*(D/2-2.4),deckM);}
  box(g,W,.14,D*0.74,0,y+4.6,0,mat(0xe3e7e6));
  for(const s of [-1,1]){
    const sign=new T.Mesh(new T.PlaneGeometry(13,2.2),new T.MeshBasicMaterial({map:stationSign(st),side:T.DoubleSide}));
    sign.position.set(0,y+2.9,s*(D/2-.9));sign.rotation.y=s>0?Math.PI:0;g.add(sign);
  }
  // 계단(지상으로)
  const stair=new T.Group();stair.position.set(W/2-4,0,D/2+2);g.add(stair);
  for(let i=0;i<16;i++)box(stair,3.4,.3,1.0,0,.3+i*.55,i*.55,conc);
  return g;
}

function undergroundStation(st,line,ang){
  const g=new T.Group();g.position.set(st.x,metroDepth(line),st.z);g.rotation.y=ang;
  const wall=mat(0xffffff,{map:subwayTile(),roughness:.8}),floor=mat(0xb3b8b6),lineM=mat(line.color),glass=mat(0xb0d6e4,{transparent:true,opacity:.32,depthWrite:false}),lamp=mat(0xffffff,{emissive:0xe8f3ff,emissiveIntensity:.9});
  box(g,16,.3,60,0,-.15,0,floor);box(g,16,.25,60,0,5.1,0,wall);
  const doors=[],people=[];
  for(const side of [-1,1]){
    box(g,5,.75,59,side*4.3,.375,0,floor);box(g,.28,.05,59,side*2.15,.79,0,mat(0xe4bd38));
    box(g,.28,5,60,side*7.85,2.5,0,wall);box(g,.08,.42,60,side*7.65,3.1,0,lineM);
    for(const z of [-20,0,20]){const sign=new T.Mesh(new T.PlaneGeometry(7,1.3),new T.MeshBasicMaterial({map:stationSign(st),side:T.DoubleSide}));sign.position.set(side*7.6,2.65,z);sign.rotation.y=Math.PI/2;g.add(sign);}
    let prev=-28;for(const z of [-16.2,0,16.2].flatMap(v=>[-4.6,0,4.6].map(d=>v+d))){const end=z-.72;if(end>prev){box(g,.08,2.35,end-prev,side*1.85,1.925,(prev+end)/2,glass);box(g,.15,2.4,.10,side*1.85,1.95,end,steel);}prev=z+.72;
      for(const d of [-1,1]){const panel=new T.Group();panel.userData.anim=true;panel.userData.dynamic=true;panel.position.set(side*1.85,.75,z+d*.36);g.add(panel);box(panel,.09,2.4,.71,0,1.2,0,glass);box(panel,.14,.12,.71,0,2.4,0,steel);doors.push({panel,z:z+d*.36,d});}}
    box(g,.08,2.35,28-prev,side*1.85,1.925,(prev+28)/2,glass);box(g,.19,.16,56,side*1.85,3.18,0,steel);
    for(const z of [-20,-10,0,10,20])box(g,.6,.10,5,side*4.8,4.91,z,lamp);
    for(let i=0;i<2;i++){const n=person(g,i===0?'adult':'student',i+Number(line.no)*3);n.g.userData.dynamic=true;n.g.userData.anim=true;const z=i===0?-4.6:4.6;n.g.position.set(side*3.5,.75,z);people.push({n,side,z,i});}
  }
  for(const side of [-1,1])box(g,.12,.1,60,side*.72,.12,0,steel);
  for(let z=-29;z<30;z+=1.4)box(g,2.2,.12,.24,0,.04,z,mat(0x5b5145));
  bakeStatics(g);return {g,doors,people,st,line};
}
function stationAnimation(rec,state,t){const active=state.station===rec.st,open=active?state.open:0;for(const d of rec.doors)d.panel.position.z=d.z+d.d*.69*open;for(const {n,side,z,i} of rec.people){const e=active?state.elapsed:0;const f=Math.max(0,Math.min(1,(e-3-i*.7)/3.8));n.g.position.set(side*(3.5-3.1*f),.75,z);n.g.rotation.y=-side*Math.PI/2;n.g.visible=!active||e<7+i*.7;n.walk(t,active&&f>0&&f<1,1);}}
/* ---------------------------------------------------------------- 조립 */
export function placeSurfaceTrain(tr,z,dir=1){for(const unit of tr.units){const p=railPose(z+unit.userData.offset*dir,tr.track*2.7);unit.position.set(p.x,p.y+.45,p.z);unit.rotation.y=p.yaw+(dir<0?Math.PI:0);}}
export function buildTransit(world,B){
  const out={trains:[],metro:{lines:[]},stations:[],underground:[]};
  /* ===== 지상 열차 4편성 (KTX·ITX·무궁화·화물) ===== */
  const schedule=[
    {kind:'ktx',dir:1,track:1},
    {kind:'itx',dir:-1,track:-1},
    {kind:'mugunghwa',dir:1,track:1},
    {kind:'freight',dir:-1,track:-1}
  ];
  for(const sc of schedule){
    const tr=surfaceTrain(sc.kind);
    tr.track=sc.track;placeSurfaceTrain(tr,-800,sc.dir);
    world.add(tr.g);
    tr.g.userData.dynamic=true;
    out.trains.push({g:tr.g,kind:sc.kind,dir:sc.dir,track:sc.track,len:tr.len,units:tr.units});
  }
  /* ===== 지하철 노선별 역·전동차 ===== */
  for(const line of metroLines){
    for(const st of line.stations){
      st.lineId=line.id;st.lineName=line.name;st.lineNo=line.no;st.color=line.color;
      // 경로 방향(접선)과 출입구 자리 계산
      const seg=line.segs.find(sg=>st.d>=sg.start&&st.d<=sg.start+sg.len)||line.segs[0];
      const ang=Math.atan2((seg.b[0]-seg.a[0])/seg.len,(seg.b[1]-seg.a[1])/seg.len);
      const ug=undergroundStation(st,line,ang);ug.g.userData.dynamic=true;world.add(ug.g);out.underground.push(ug);
      // 출입구: 선로 직각 방향으로 16~32m 중 도로에 붙지 않는 자리
      if(!st.ex||!st.ez){
        const px=Math.cos(ang),pz=-Math.sin(ang);
        let ex=st.x+pz*18,ez=st.z-px*18;
        for(const [ox,oz] of [[0,18],[0,-18],[18,0],[-18,0],[26,-8],[-26,8],[14,26],[-14,-26]]){
          const cx=st.x+ox,cz=st.z+oz;
          if(nearestEdge(cx,cz)>4.5){ex=cx;ez=cz;break;}
        }
        st.ex=ex;st.ez=ez;
      }
      const eg=entrance(st,line,ang);world.add(eg);
      out.stations.push(st);
    }
    // 전동차 1편성(왕복) + 지선 1편성
    for(let k=0;k<1;k++){
      const tr=subwayTrain(line,{cars:3});
      tr.g.visible=true;bakeStatics(tr.g);tr.g.userData.dynamic=true;world.add(tr.g);
      out.metro.lines.push({line,train:tr,dir:k===0?1:-1,offset:k*line.total*.45});
    }
  }
  // Underground track and tunnel shell, continuous at a fixed line depth.
  const tunnelM=mat(0x555a60),trackM=mat(0x797e83),ball=mat(0x4b4640);
  for(const line of metroLines){const y=metroDepth(line);for(const sg of line.segs){const x=(sg.a[0]+sg.b[0])/2,z=(sg.a[1]+sg.b[1])/2,d=sg.start+sg.len/2,ang=Math.atan2(sg.b[0]-sg.a[0],sg.b[1]-sg.a[1]);if(line.stations.some(st=>Math.abs(st.d-d)<31))continue;
    B.box(ball,x,y-.1,z,4.8,.2,sg.len+.2,ang);for(const side of [-1,1]){B.box(trackM,x+Math.cos(ang)*side*.72,y+.12,z-Math.sin(ang)*side*.72,.11,.1,sg.len+.2,ang);B.box(tunnelM,x+Math.cos(ang)*side*2.6,y+2.4,z-Math.sin(ang)*side*2.6,.25,4.8,sg.len+.2,ang);}B.box(tunnelM,x,y+4.9,z,5.4,.2,sg.len+.2,ang);
  }}
  return out;
}
function nearestEdge(x,z){const r=nearestRoad(x,z);return r?(r.dist-r.w/2):1e9;}

function buildYard(st,line,ang,world){
  const g=new T.Group();g.position.set(st.x,0,st.z);g.rotation.y=ang;
  const conc=mat(0xb9bcb7,{roughness:.95}),ball=mat(0x8b8377,{roughness:1});
  box(g,120,.2,60,0,.1,0,conc);
  for(let i=0;i<4;i++){
    const z=-21+i*14;
    box(g,110,.16,3.0,0,.2,z,ball);
    for(const dz of [-.9,.9])box(g,110,.1,.1,0,.34,z+dz,steel);
  }
  for(let i=0;i<3;i++){
    const tr=subwayTrain(line,{cars:2});
    tr.g.position.set(-30+i*30,0.5,-21+i*14);
    tr.g.rotation.y=Math.PI/2;
    g.add(tr.g);
  }
  box(g,90,6,20,0,3,-40,mat(0x8d99a2,{roughness:.7}));
  const s=new T.Mesh(new T.PlaneGeometry(9,1.6),new T.MeshBasicMaterial({map:labelTexture('북부 차량기지','#123f6a','#f4f6f8',640,128),side:T.DoubleSide}));
  s.position.set(0,4.4,-29.8);g.add(s);
  world.add(g);
}

/* ---------------------------------------------------------------- 매 프레임 */
const _v=new T.Vector3();
function pointOnLine(line,d){
  let dd=Math.max(0,Math.min(line.total,d));
  for(const sg of line.segs){
    if(dd<=sg.len||sg===line.segs[line.segs.length-1]){
      const t=Math.min(1,dd/sg.len);
      return {x:sg.a[0]+(sg.b[0]-sg.a[0])*t,z:sg.a[1]+(sg.b[1]-sg.a[1])*t,
        hx:Math.atan2(sg.b[0]-sg.a[0],sg.b[1]-sg.a[1])};
    }
    dd-=sg.len;
  }
  return {x:line.path[0][0],z:line.path[0][1],hx:0};
}
export function updateTransit(transit,t){
 if(!transit||!transit.metro)return;
 for(const ent of transit.metro.lines){const {line,train}=ent;const state=metroSchedule(line,t);const p=pointOnLine(line,state.d);train.g.visible=true;train.g.position.set(p.x,metroDepth(line),p.z);train.g.rotation.y=p.hx+(state.dir<0?Math.PI:0);for(const d of train.doors)d.panel.position.z=d.z+d.d*.67*state.open;for(const st of transit.underground)if(st.line===line)stationAnimation(st,state,t);}
}

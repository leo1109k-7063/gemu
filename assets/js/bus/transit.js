import * as T from '../landing/vendor/three.module.min.js';
import {box,cyl,mat,labelTexture,Batch,bakeStatics} from './prims.js?v=20261210densefinal';
import {rail,railPose,railDipY,routes,metroLines,landmarks,nearestRoad} from './map.js?v=20261210densefinal';
import {subwayTile,stoneLedge} from './textures.js?v=20261210densefinal';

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
  box(car,2.2,.32,2.8,0,.62,z,mat(0x2f3438));
  for(const dz of [-.9,.9])for(const s of [-1,1])wheel(car,s*.9,.44,z+dz,.4);
}
/* 일반 객차 — 창문 띠·출입문·지붕 냉방 */
function coach(parent,{len=18.4,body=0xd9dee1,stripe=0x2f5fa8,stripes=2,windows=7,door=true,zi=0,roofBand=0x9aa1a4}){
  const g=new T.Group();g.position.z=zi;parent.add(g);
  const bodyM=mat(body,{roughness:.44,metalness:.16}),stripeM=mat(stripe,{roughness:.4}),roofM=mat(roofBand,{roughness:.55});
  box(g,3.0,2.9,len,0,2.15,0,bodyM);
  for(let i=0;i<stripes;i++)box(g,3.04,.30,len-.2,0,2.62-i*.42,0,stripeM);
  box(g,2.9,.42,len-.1,0,3.75,0,roofM);
  box(g,2.72,.5,len-.4,0,4.02,0,roofM);
  box(g,2.94,.5,len,0,.72,0,darkM);
  for(let k=0;k<windows;k++)for(const s of [-1,1])box(g,.06,1.0,(len-3.4)/windows-.4,s*1.51,2.95,-len/2+1.9+k*((len-3.6)/Math.max(1,windows-1)),glassDark);
  for(const end of [-1,1]){box(g,2.1,1.2,.08,0,2.9,end*(len/2-.04),glassDark);box(g,1.9,1.6,.06,0,1.55,end*(len/2-.02),darkM);}
  if(door)for(const s of [-1,1])for(const dz of [-len*.24,len*.24]){
    box(g,.07,2.1,1.3,s*1.525,1.85,dz,mat(0x39424a));
    box(g,.075,1.0,1.26,s*1.53,2.55,dz,glassDark);
  }
  for(const dz of [-len/2+.6,len/2-.6])bogie(g,dz);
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
    const sections=[[0,1.48,1.1,3.36],[.9,1.44,1.05,3.30],[1.9,1.20,1.03,2.95],[2.8,.82,1.0,2.28],[3.35,.30,1.06,1.68]];
    const vertices=[],indices=[];for(const [z,w,lo,hi] of sections)for(let i=0;i<24;i++){const a=i*Math.PI/12;vertices.push(Math.cos(a)*w,(lo+hi)/2+Math.sin(a)*(hi-lo)/2,len/2+z);}
    for(let j=0;j<sections.length-1;j++)for(let i=0;i<24;i++){const a=j*24+i,b=j*24+(i+1)%24;indices.push(a,b,a+24,b,b+24,a+24);}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();const nose=new T.Mesh(geo,bodyM);nose.material=bodyM.clone();nose.material.side=T.DoubleSide;g.add(nose);
    box(g,1.5,.9,.08,0,2.85,len/2+1.55,mat(0x16242f,{roughness:.12,metalness:.55}));
    box(g,2.4,.18,.1,0,1.12,len/2+3.2,mat(0xfff2c0,{emissive:0xfff2c0,emissiveIntensity:1.3}));
    for(const s of [-1,1])box(g,.34,.24,.1,s*1.0,1.6,len/2+3.18,mat(0xfff3c4,{emissive:0xfff3c4,emissiveIntensity:1.6}));
    box(g,2.2,.10,.14,0,3.32,len/2+.45,stripeM);
  }else{
    box(g,2.96,1.4,1.2,0,2.1,len/2+.6,bodyM);
    box(g,2.2,.9,.08,0,2.5,len/2+1.2,mat(0x16242f,{roughness:.15,metalness:.5}));
    box(g,2.4,.18,.1,0,1.2,len/2+1.22,mat(0xfff2c0,{emissive:0xfff2c0,emissiveIntensity:1.2}));
    for(const s of [-1,1])box(g,.3,.22,.1,s*.95,1.6,len/2+1.22,mat(0xfff3c4,{emissive:0xfff3c4,emissiveIntensity:1.4}));
    for(const s of [-1,1])box(g,.1,.8,2.4,s*1.5,2.4,0,glassDark);
  }
  for(const dz of [-len/2+.7,len/2-.7])bogie(g,dz);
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
  box(g,2.9,2.7,len,0,1.95,0,silver);
  box(g,2.94,.26,len-.2,0,1.5,0,lineM);
  box(g,2.9,.12,len-.2,0,2.95,0,lineM);
  box(g,2.8,.3,len-.1,0,3.35,0,roofM);
  box(g,2.86,.5,len,0,.65,0,dark);
  for(let k=0;k<6;k++)for(const s of [-1,1]){const z=-len/2+1.4+k*((len-2.8)/5);box(g,.05,.86,1.3,s*1.46,2.55,z,win);}
  for(const s of [-1,1])for(const dz of [-4.6,0,4.6]){box(g,.05,1.9,1.15,s*1.47,1.75,dz,mat(0x9aa4ab));box(g,.055,.8,1.1,s*1.475,2.5,dz,win);}
  for(const end of [-1,1])box(g,1.9,1.1,.06,0,2.5,end*(len/2-.02),win);
  box(g,.8,.16,1.6,0,3.5,0,mat(0x6f777c));
  for(const dz of [-len*.34,len*.34])bogie(g,dz);
  for(const side of [-1,1])for(const dz of [-4.6,0,4.6]){box(g,.045,1.9,.035,side*1.50,1.75,dz,dark);box(g,.05,.22,.06,side*1.51,1.7,dz+.25,lineM);box(g,.06,.13,1.23,side*1.48,.78,dz,dark);}
  for(let j=0;j<9;j++)box(g,.76,.035,.05,0,3.61,-.7+j*.17,dark);
  return g;
}
function subwayTrain(line,{cars=3}={}){
  const g=new T.Group(),len=16.2;
  for(let i=0;i<cars;i++)subwayCar(g,{len,lineColor:line.color,zi:(i-(cars-1)/2)*len});
  // 전두부
  const head=new T.Group();head.position.z=(cars-1)/2*len+len/2;g.add(head);
  const silver=mat(0xcfd6da,{metalness:.5,roughness:.3}),lineM=mat(line.color,{roughness:.38}),win=mat(0x1a2833,{metalness:.5,roughness:.15,emissive:0xf2e2b0,emissiveIntensity:.4});
  box(head,2.7,2.2,1.6,0,1.8,.5,silver);
  box(head,2.3,1.2,1.2,0,2.6,.9,silver);
  box(head,1.6,.9,1.2,0,3.05,1.0,silver);
  box(head,2.0,.7,.08,0,2.5,1.62,win);
  box(head,1.8,.16,.1,0,1.25,1.62,mat(0xfff4c6,{emissive:0xfff4c6,emissiveIntensity:1.4}));
  box(head,2.4,.3,1.0,0,3.5,.9,lineM);
  // 행선판
  const dc=document.createElement('canvas');dc.width=512;dc.height=128;const a=dc.getContext('2d');
  a.fillStyle='#08131c';a.fillRect(0,0,512,128);a.fillStyle=hexC(line.color);a.fillRect(0,0,14,128);
  a.fillStyle='#ffd45a';a.font=`bold 56px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';a.fillText(`${line.no} ${line.stations[line.stations.length-1].name} 방면`,290,66,470);
  const dt=new T.CanvasTexture(dc);dt.colorSpace=T.SRGBColorSpace;
  const dest=new T.Mesh(new T.PlaneGeometry(1.9,.42),new T.MeshBasicMaterial({map:dt}));
  dest.position.set(0,3.05,1.66);head.add(dest);
  const dest2=dest.clone();dest2.position.set(0,3.05,-((cars-1)/2*len+len/2)-.02);dest2.rotation.y=Math.PI;g.add(dest2);
  return {g,len:cars*len,cars};
}

/* 지상 출입구 — 캐노피·계단·폴사인(노선 배지 + 역명) */
function entrance(st,line,ang){
  const g=new T.Group();world_pos(g,st);
  g.rotation.y=ang;
  const conc=mat(0xc2c6be,{roughness:.9}),steel2=mat(0x8d99a2,{metalness:.5,roughness:.4}),
    glass=mat(0x9ab6c4,{transparent:true,opacity:.45,depthWrite:false}),tac=mat(0xe0b53a,{roughness:.7});
  box(g,7.6,.3,5.2,0,.15,0,conc);
  box(g,6.2,.5,4.0,0,-.2,0,mat(0x1a1e21));
  for(let i=0;i<7;i++)box(g,6.0,.16,3.2,0,-.05-i*.2,0,mat(0xb6bbb3));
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

/* ---------------------------------------------------------------- 조립 */
export function placeSurfaceTrain(tr,z,dir=1){for(const unit of tr.units){const p=railPose(z+unit.userData.offset*dir,tr.track*2.7);unit.position.set(p.x,p.y+.45,p.z);unit.rotation.y=p.yaw+(dir<0?Math.PI:0);}}
export function buildTransit(world,B){
  const out={trains:[],metro:{lines:[]},stations:[]};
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
  // 역에 정박한 여객열차·화물열차 (정적) — 곡선 선로 정렬(railPose)에 맞춰 배치
  const parked=surfaceTrain('mugunghwa');
  parked.track=-1;placeSurfaceTrain(parked,rail.stationZ+120,1);world.add(parked.g);
  const parkedF=surfaceTrain('freight');
  parkedF.track=1;placeSurfaceTrain(parkedF,rail.stationZ-150,1);world.add(parkedF.g);
  /* ===== 지하철 노선별 역·전동차 ===== */
  for(const line of metroLines){
    for(const st of line.stations){
      st.lineId=line.id;st.lineName=line.name;st.lineNo=line.no;st.color=line.color;
      // 경로 방향(접선)과 출입구 자리 계산
      const seg=line.segs.find(sg=>st.d>=sg.start&&st.d<=sg.start+sg.len)||line.segs[0];
      const ang=Math.atan2((seg.b[0]-seg.a[0])/seg.len,(seg.b[1]-seg.a[1])/seg.len);
      if(st.type==='cut'){const g=cutStation(st,line,ang);world.add(g);}
      else if(st.type==='elev'){const g=elevStation(st,line,ang);world.add(g);}
      else if(st.type==='yard'){buildYard(st,line,ang,world);}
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
    for(let k=0;k<(line.kind==='ring'?2:1);k++){
      const tr=subwayTrain(line,{cars:3});
      tr.g.visible=false;bakeStatics(tr.g);tr.g.userData.dynamic=true;world.add(tr.g);
      out.metro.lines.push({line,train:tr,dir:k===0?1:-1,offset:k*line.total*.45});
    }
  }
  /* 고가역이 있는 노선은 그 구간을 고가 교각·상판으로 받친다 */
  for(const line of metroLines){
    const el=line.stations.find(st=>st.type==='elev');
    if(!el)continue;
    const sg=line.segs.find(v=>el.d>=v.start-1&&el.d<=v.start+v.len+1)||line.segs[0];
    const ux=(sg.b[0]-sg.a[0])/sg.len,uz=(sg.b[1]-sg.a[1])/sg.len,ang=Math.atan2(ux,uz);
    for(let d=el.d-126;d<el.d+126;d+=26){
      let acc=0,p=null;
      for(const s2 of line.segs){
        if(d<=acc+s2.len){const t=Math.max(0,Math.min(1,(d-acc)/s2.len));p=[s2.a[0]+(s2.b[0]-s2.a[0])*t,s2.a[1]+(s2.b[1]-s2.a[1])*t];break;}
        acc+=s2.len;
      }
      if(!p)continue;
      B.box(mat(0xc3c6c0,{roughness:.88}),p[0],4.6,p[1],2.6,9.2,2.6);
      B.box(mat(0x9aa3a9,{roughness:.7}),p[0],9.35,p[1],17,.7,26,ang);
      for(const s2 of [-1,1])B.box(mat(line.color),p[0]+Math.cos(ang)*s2*8.2,9.9,p[1]-Math.sin(ang)*s2*8.2,.3,.4,26,ang);
    }
  }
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
  let dd=((d%line.total)+line.total)%line.total;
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
  for(const ent of transit.metro.lines){
    const {line,train,dir,offset}=ent;
    const speed=13.5;
    let d=offset+t*speed*dir;
    const p=pointOnLine(line,d);
    // 역 접근/정차 구간에서만 보이게 (나머지는 지하)
    let vis=false,y=-40,cur=null;
    for(const st of line.stations){
      let delta=d-st.d;
      delta=((delta%line.total)+line.total)%line.total;
      if(delta>line.total/2)delta-=line.total;
      if(Math.abs(delta)<52){vis=true;cur=st;y=st.type==='elev'?9.45:(st.type==='yard'?0.62:0.92);}
    }
    train.g.visible=vis;
    if(!vis){train.g.position.set(p.x,y,p.z);continue;}
    // 정차역에서는 잠시 멈춘 것처럼 보이도록 속도를 늦춘다
    if(cur){
      let delta=d-cur.d;delta=((delta%line.total)+line.total)%line.total;if(delta>line.total/2)delta-=line.total;
      if(Math.abs(delta)<26){const back=pointOnLine(line,cur.d);train.g.position.set(back.x,y,back.z);train.g.rotation.y=back.hx+(dir<0?Math.PI:0);continue;}
    }
    train.g.position.set(p.x,y,p.z);
    train.g.rotation.y=p.hx+(dir<0?Math.PI:0);
  }
}

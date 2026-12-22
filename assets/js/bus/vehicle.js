import * as T from '../landing/vendor/three.module.min.js';
import {box,cyl,mat,labelTexture} from './world.js?v=20261222bushq1';
import {bakeStatics} from './prims.js?v=20261222bushq1';
import {BUS_TYPES,busTypeById} from './sim.js?v=20261222bushq1';
import {seatFabric,floorGrip,destLed,busPanel,busSideArt,busGrille,busPlate} from './textures.js?v=20261222bushq1';

/* ==========================================================================
   버스 3D (2026-12-22 HQ) — 실제 한국 대표 차종 기반
   · low     : 현대 일렉시티 ELEC CITY (저상 전기 시내버스, 블랙 하이그로시 마스크·LED DRL·루프 배터리)
   · mid     : 현대 뉴 슈퍼 에어로시티 (CNG 지선버스, 크롬바 그릴·세로 램프·루프 CNG 탱크)
   · mini    : 현대 카운티 (소형 마을버스, 원박스 밴형·숏노즈)
   · express : 현대 유니버스 UNIVERSE (우등 고속, 유선형 에어로 프론트·수하물칸·리어 스포일러)
   바퀴는 steerGroup(조향) → spinGroup(구름, 로컬 X축) 2단 그룹으로 분리해
   전진 v>0 에서 spin.rotation.x += v·dt/r, 후진은 자동으로 반대 방향으로 구른다.
   ========================================================================== */
const KFONT='"Noto Sans KR","Noto Sans CJK KR",system-ui,sans-serif';
const rubber=mat(0x14181c,{roughness:.96});
const blackTrim=mat(0x0c1015,{roughness:.55});
const glossBlack=new T.MeshPhysicalMaterial({color:0x07090d,roughness:.12,metalness:.5,clearcoat:1,clearcoatRoughness:.08});
const chromeM=new T.MeshStandardMaterial({color:0xd9dfe4,metalness:.95,roughness:.12});
const alloyM=new T.MeshStandardMaterial({color:0xb4bdc5,metalness:.86,roughness:.24});
const steelM=mat(0x8d99a2,{metalness:.55,roughness:.36});
const darkM=mat(0x20272f,{roughness:.7});
const seatFabricM={};
function seatMat(hex){if(!seatFabricM[hex])seatFabricM[hex]=mat(0xffffff,{map:seatFabric(hex),roughness:.92});return seatFabricM[hex];}
const floorM=mat(0xffffff,{map:floorGrip(),roughness:.96});
const lcdM=mat(0x22303a,{emissive:0x2a4a5a,emissiveIntensity:.3});
/* 보행자 NPC 섹션에서 쓰는 공용 재질 */
const cream=mat(0xe1e3e0),amber=mat(0xffa621,{emissive:0xff9a12,emissiveIntensity:.5}),red=mat(0xc93037,{emissive:0xcc1010,emissiveIntensity:.25}),whiteLight=mat(0xf4f4e9,{emissive:0xfff4cf,emissiveIntensity:.65}),silver=mat(0xa6afb5,{metalness:.68,roughness:.32}),metal=mat(0x8d99a2,{metalness:.42,roughness:.4}),dark=mat(0x24303a),black=mat(0x10171e),glassOld=mat(0x7fabc4,{transparent:true,opacity:.20,roughness:.14,depthWrite:false});
const paintCache=new Map();
function paint(color,rough=.32,clear=.68,metal=.22){
  const k=color+'|'+rough+'|'+clear;let m=paintCache.get(k);
  if(!m){m=new T.MeshPhysicalMaterial({color,roughness:rough,metalness:metal,clearcoat:clear,clearcoatRoughness:.15});paintCache.set(k,m);}
  return m;
}
const glassCache=new Map();
function busGlass(color,opacity){const k=color+'|'+opacity;let m=glassCache.get(k);if(!m){m=new T.MeshPhysicalMaterial({color,roughness:.04,metalness:.2,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,clearcoat:1,clearcoatRoughness:.04});glassCache.set(k,m);}return m;}
const LV={village:{roof:0xf4f5f0,stripe:0xffffff},branch:{roof:0xf0f1ec,stripe:0xffffff},trunk:{roof:0xeff0ec,stripe:0xdce6f4},express:{roof:0x20283a,stripe:0xd8b45a}};

/* ---------- 지오메트리 헬퍼 ---------- */
/** 초타원 단면을 z축으로 스윕한 매끄러운 차체 셸 (둥근 모서리·유선형 노즈) */
function loftGeometry(sections,seg=26,opts={}){
  const pos=[],uv=[],idx=[],n=seg,yns=[];
  sections.forEach((s,si)=>{
    const cy=(s.yt+s.yb)/2,hh=Math.max(.001,(s.yt-s.yb)/2),p=s.p||6;
    for(let i=0;i<n;i++){
      const a=i/n*Math.PI*2,c=Math.cos(a),sn=Math.sin(a);
      const sgn=Math.sign(sn),yn=sgn*Math.pow(Math.abs(sn),2/p);
      pos.push(s.hw*Math.sign(c)*Math.pow(Math.abs(c),2/p),cy+hh*yn,s.z);
      uv.push(i/n,si/(sections.length-1));yns.push(yn);
    }
  });
  const openTop=opts.openTop??null,openBot=opts.openBot??null;
  for(let si=0;si<sections.length-1;si++)for(let i=0;i<n;i++){
    const i2=(i+1)%n,a=si*n+i,b=si*n+i2,c=(si+1)*n+i,d=(si+1)*n+i2;
    const y0=Math.min(yns[a],yns[b]),y1=Math.max(yns[a],yns[b]);
    if(openTop!==null&&y0>openTop)continue;    // 상판 개구부(객실)
    if(openBot!==null&&y1<openBot)continue;    // 하판 개구부
    idx.push(a,b,c,b,d,c);
  }
  const cap=si=>{const base=si*n,cy=(sections[si].yt+sections[si].yb)/2,ci=pos.length/3;pos.push(0,cy,sections[si].z);uv.push(.5,.5);
    for(let i=0;i<n;i++){const a=base+i,b=base+(i+1)%n;if(si===0)idx.push(ci,b,a);else idx.push(ci,a,b);}};
  cap(0);cap(sections.length-1);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();return g;
}
/** 곡률 있는 유리(앞·뒤 유리): 아래 모서리(y0,z0) → 위 모서리(y1,z1), 가운데가 bulge 만큼 앞으로 */
function glassCurve(halfW,y1,z1,bulgeTop,y0,z0,bulgeBot,mat,n=10){
  const pos=[],uv=[],idx=[];
  for(let i=0;i<=n;i++){const t=i/n,x=-halfW+2*halfW*t,u=x/halfW,b=1-u*u;
    pos.push(x,y0,z0+bulgeBot*b, x,y1,z1+bulgeTop*b);uv.push(t,0,t,1);}
  for(let i=0;i<n;i++){const a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  return new T.Mesh(g,mat);
}
/** 두 점을 잇는 박스 빔 */
function beam(parent,ax,ay,az,bx,by,bz,sx,sz,m){
  const dx=bx-ax,dy=by-ay,dz=bz-az,len=Math.hypot(dx,dy,dz)||.001;
  const o=new T.Mesh(new T.BoxGeometry(sx,len,sz),m);
  o.position.set((ax+bx)/2,(ay+by)/2,(az+bz)/2);
  o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx/len,dy/len,dz/len));
  parent.add(o);return o;
}
function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}

export function makeBus(scene,route,typeId='low'){
  const bt=busTypeById(typeId),L=bt.len,W=bt.width,H=bt.height,FY=bt.floor,front=L/2,back=-L/2;
  const g=new T.Group();scene.add(g);
  const livery=LV[bt.livery]||LV.trunk;
  const bodyColor=bt.id==='express'?0x242c40:route.color;
  const body=paint(bodyColor);
  const roofM=paint(bt.id==='express'?0x1d2434:livery.roof,.46,.35,.14);
  const roofDS=new T.MeshStandardMaterial({color:bt.id==='express'?0x1d2434:livery.roof,roughness:.46,metalness:.18,side:T.DoubleSide});
  const trim=mat(bt.id==='express'?0x0d1116:0x141a20,{roughness:.5,metalness:.2});
  const bumperM=mat(bt.id==='express'?0x1a2131:0x181e24,{roughness:.5,metalness:.28});
  const stripeM=mat(livery.stripe,{roughness:.35,metalness:.3});
  const wr=.40+bt.len*.006,hw=W/2;
  const winY=FY+Math.min(1.72,(H-FY)*.60),winH=Math.min(.95,(H-FY)*.30);
  const sill=winY-winH/2,wtop=winY+winH/2;
  const bottom=bt.id==='express'?.40:bt.id==='mini'?.34:.30;
  const fz=front-1.30,rz=bt.id==='mini'?back+2.6:-1.05;
  const isLow=bt.id==='low',isMid=bt.id==='mid',isMini=bt.id==='mini',isExp=bt.id==='express';
  const rake=isExp?.58:isMini?.34:isLow?.16:.12;
  const nose=isExp?.55:isMini?.30:isLow?.20:.16;
  const pB=isExp?4.2:isMini?5.2:isLow?7.0:6.0;
  const wsBotY=sill-(isExp?.16:0),wsTopY=wtop+(isExp?.02:0),wsTopZ=front-rake,wsBotZ=front-.02;
  const ovF={mini:1.30,mid:2.0,low:2.25,express:2.6}[bt.id],ovR={mini:1.50,mid:2.2,low:2.6,express:2.9}[bt.id];
  const axleF=front-ovF,axleR=back+ovR;

  /* ======================= 차체 셸 ======================= */
  const lowerSecs=[
    {z:back,hw:hw*.955,yb:bottom+.10,yt:sill-.16,p:pB},
    {z:back+.16,hw:hw*.995,yb:bottom+.02,yt:sill-.02,p:pB},
    {z:back+.55,hw:1,yb:bottom,yt:sill,p:pB},
    {z:back+L*.30,hw:hw,yb:bottom,yt:sill,p:pB},
    {z:front-L*.30,hw:hw,yb:bottom,yt:sill,p:pB},
    {z:front-nose-.55,hw:hw,yb:bottom,yt:sill-(isExp?.03:0),p:pB},
    {z:front-nose,hw:hw*.99,yb:bottom+.005,yt:sill-(isExp?.08:0),p:pB},
    {z:front-.10,hw:hw*.955,yb:bottom+.06,yt:sill-(isExp?.12:.02),p:pB*.86},
    {z:front+.004,hw:hw*.86,yb:bottom+.20,yt:sill-(isExp?.17:.08),p:2.8},
  ];
  lowerSecs[2].hw=hw;
  const lowerMesh=new T.Mesh(loftGeometry(lowerSecs,28,{openTop:.72}),body);g.add(lowerMesh);
  const roofSecs=[
    {z:back+.02,hw:hw*.90,yb:wtop+.02,yt:H-.09,p:pB},
    {z:back+.22,hw:hw*.985,yb:wtop,yt:H-.02,p:pB},
    {z:back+L*.28,hw:hw,yb:wtop,yt:H,p:pB},
    {z:front-L*.28,hw:hw,yb:wtop,yt:H-(isExp?.03:0),p:pB},
    {z:wsTopZ-.55,hw:hw,yb:wtop,yt:H-(isExp?.05:0),p:pB},
    {z:wsTopZ-.07,hw:hw*.94,yb:wtop+.01,yt:H-.08,p:pB*.8},
    {z:wsTopZ+.02,hw:hw*.80,yb:wsTopY+.03,yt:H-.22,p:2.6},
  ];
  g.add(new T.Mesh(loftGeometry(roofSecs,28,{openBot:-.72}),roofDS));
  box(g,W*.84,.10,.24,0,wsTopY+.055,wsTopZ-.04,roofM);

  /* 유리 */
  const glassMat=busGlass(isExp?0x2a3f52:0x8fc2d8,isExp?.46:.24);
  const sideGlassLeaf=new T.MeshStandardMaterial({color:0xa8d0e2,transparent:true,opacity:.30,roughness:.05,metalness:.2,depthWrite:false,side:T.DoubleSide});

  /* 앞·뒤 유리 + A필러 */
  const ws=glassCurve(hw-.13,wsTopY,wsTopZ,.14,wsBotY,wsBotZ,.10,glassMat,12);g.add(ws);
  for(const s of [-1,1])beam(g,s*(hw-.10),wsBotY,wsBotZ-.02,s*(hw-.14),wsTopY,wsTopZ-.02,.10,.11,trim);
  // 상단 선바이저 밴드(그린 틴트)
  const wsBand=glassCurve(hw-.14,wsTopY,wsTopZ+.002,.14,wsTopY-.11,wsTopZ+.012,.14,new T.MeshBasicMaterial({color:0x16324a,transparent:true,opacity:.36,side:T.DoubleSide,depthWrite:false}),10);g.add(wsBand);

  /* ======================= 옆면 창문·기둥 ======================= */
  const doorsZ=[fz,rz],doorHalf=[.56,.62];
  const pillarZ=[];for(let z=back+.32;z<front-.28;z+=1.36)pillarZ.push(z);
  const bays=[];let prev=back+.26;
  for(const pz of pillarZ){bays.push([prev,pz]);prev=pz;}
  bays.push([prev,front-.30]);
  const inDoor=(z0,z1)=>z1>fz-.60&&z0<fz+.60||z1>rz-.66&&z0<rz+.66;
  for(const s of [-1,1]){
    // 기둥
    for(const pz of pillarZ){
      if(s===-1&&(Math.abs(pz-fz)<.72||Math.abs(pz-rz)<.78))continue;
      box(g,.07,wtop-sill+.06,.085,s*(hw-.025),(sill+wtop)/2,pz,isExp?glossBlack:trim);
      box(g,.085,.05,.10,s*(hw-.01),sill+.005,pz,chromeM); // 창틀 하단 크롬
    }
    // 창유리(베이별 — 도어 구간 제외)
    for(const [z0,z1] of bays){
      if(s===-1&&inDoor(z0,z1))continue;
      const zc=(z0+z1)/2,wz=Math.max(.1,z1-z0-.07);
      const pane=new T.Mesh(new T.PlaneGeometry(wz,Math.max(.1,wtop-sill-.07)),sideGlassLeaf);
      pane.position.set(s*(hw-.035),(sill+wtop)/2,zc);pane.rotation.y=s>0?Math.PI/2:-Math.PI/2;g.add(pane);
      // 유리 상단·하단 몰딩
      box(g,.05,.045,wz,s*(hw-.018),wtop-.028,zc,isExp?glossBlack:trim);
      box(g,.05,.045,wz,s*(hw-.018),sill+.028,zc,isExp?chromeM:trim);
    }
    // 측면 하부 도색 데칼
    const art=busSideArt({type:bt.id,color:bodyColor,stripe:'#'+livery.stripe.toString(16).padStart(6,'0'),no:route.no,name:route.name,model:bt.modelEn,front,back,L,flip:s<0,doorZs:[fz,rz],express:isExp});
    const bandH=sill-bottom-.06;
    const sideDecal=new T.Mesh(new T.PlaneGeometry(L-.14,bandH),new T.MeshBasicMaterial({map:art,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
    sideDecal.position.set(s*(hw+.006),bottom+.03+bandH/2,0);sideDecal.rotation.y=s>0?Math.PI/2:-Math.PI/2;g.add(sideDecal);
    // 하부 스커트 몰딩
    box(g,.06,.09,L-.28,s*(hw+.005),bottom+.05,0,isExp?bumperM:blackTrim);
    // 사이드 마커 램프
    for(const z of [front-1.0,back+.8])box(g,.04,.06,.14,s*(hw+.01),bottom+.22,z,mat(0xffa422,{emissive:0xff9a12,emissiveIntensity:.4}));
    // 휠 아치
    for(const az of [axleF,axleR]){
      const arch=new T.Mesh(new T.TorusGeometry(wr+.10,.055,6,16,Math.PI),trim);
      arch.position.set(s*(hw+.012),wr,az);arch.rotation.y=Math.PI/2;g.add(arch);
      const well=new T.Mesh(new T.CircleGeometry(wr+.105,20),mat(0x05070a,{roughness:.95}));
      well.position.set(s*(hw+.008),wr,az);well.rotation.y=s>0?Math.PI/2:-Math.PI/2;g.add(well);
    }
  }

  /* ======================= 전면부 (차종별 마스크) ======================= */
  const headMat=mat(0xf6f8f4,{emissive:0xfff6dc,emissiveIntensity:1.0,roughness:.15});
  const drlMat=mat(0xdff1ff,{emissive:0xcfeaff,emissiveIntensity:1.7,roughness:.2});
  const fogMat=mat(0xfff1c8,{emissive:0xffe8a8,emissiveIntensity:.9});
  const tailMat=mat(0xd52a26,{emissive:0xd01812,emissiveIntensity:.75,roughness:.25});
  const tailAmber=mat(0xff9a1e,{emissive:0xff8a10,emissiveIntensity:.4});
  const sigL=mat(0xffa422,{emissive:0xffa422,emissiveIntensity:0}),sigR=mat(0xffa422,{emissive:0xffa422,emissiveIntensity:0});
  const indM=s=>s>0?sigL:sigR;
  const revMat=mat(0xf0f0e6,{roughness:.3});
  const frontBandY0=bottom+.20,frontBandY1=sill-(isExp?.17:.08);
  const fmY=(frontBandY0+frontBandY1)/2,fmH=frontBandY1-frontBandY0;
  const zf=front+.04;
  if(isLow){
    // 일렉시티: 블랙 하이그로시 풀 마스크 + 가로형 LED DRL + 슬림 램프 + 루프 배터리
    box(g,W*.88,fmH+.10,.075,0,fmY+.02,zf+.012,glossBlack);
    box(g,W*.70,.05,.02,0,fmY+fmH*.36,zf+.052,drlMat);
    for(const s of [-1,1]){
      box(g,.52,.085,.05,s*hw*.60,fmY+fmH*.16,zf+.055,headMat);
      box(g,.07,.26,.05,s*(hw*.82),fmY+fmH*.12,zf+.055,headMat);
      box(g,.30,.06,.04,s*hw*.60,fmY-fmH*.14,zf+.055,drlMat);
      cyl(g,.075,.075,.05,s*hw*.66,frontBandY0+.02,zf+.03,fogMat,14).rotation.x=Math.PI/2;
    }
    // 엠블럼
    const em=new T.Mesh(new T.CircleGeometry(.075,20),chromeM);em.scale.set(1.7,1,1);em.position.set(0,fmY+fmH*.02,zf+.06);g.add(em);
    // 하부 범퍼·리ップ
    box(g,W*.99,.26,.22,0,bottom+.12,front+.01,bumperM);
    box(g,W*.82,.06,.05,0,bottom+.03,zf+.01,glossBlack);
    box(g,W*.5,.025,.02,0,fmY+fmH*.44,zf+.05,mat(0x49b6ff,{emissive:0x2a8dff,emissiveIntensity:.8}));
  }else if(isMid){
    // 뉴 슈퍼 에어로시티: 크롬바 그릴 + 사각 헤드램프 2단 + 은색 가니쉬
    const gr=new T.Mesh(new T.PlaneGeometry(1.22,.40),new T.MeshStandardMaterial({map:busGrille('mid'),transparent:true,roughness:.35,metalness:.45}));
    gr.position.set(0,fmY+fmH*.06,zf+.056);g.add(gr);
    box(g,1.34,.05,.03,0,fmY+fmH*.06+.235,zf+.05,chromeM);
    for(const s of [-1,1]){
      box(g,.46,.34,.05,s*hw*.70,fmY+fmH*.06,zf+.045,chromeM);
      box(g,.30,.11,.055,s*hw*.70,fmY+fmH*.06+.085,zf+.052,headMat);
      box(g,.30,.11,.055,s*hw*.70,fmY+fmH*.06-.075,zf+.052,headMat);
      box(g,.16,.07,.05,s*hw*.86,fmY+fmH*.06+.18,zf+.05,indM(s));
      cyl(g,.085,.085,.05,s*hw*.66,bottom+.20,front+.115,fogMat,14).rotation.x=Math.PI/2;
    }
    box(g,W*.99,.32,.24,0,bottom+.14,front+.02,bumperM);
    box(g,W*.8,.05,.04,0,bottom+.02,zf,bumperM);
  }else if(isMini){
    // 카운티: 숏노즈 원박스 — 작은 크롬 그릴 + 가로 램프 + 보디컬러 범퍼
    const gr=new T.Mesh(new T.PlaneGeometry(.86,.28),new T.MeshStandardMaterial({map:busGrille('mini'),transparent:true,roughness:.4,metalness:.4}));
    gr.position.set(0,fmY+fmH*.06,zf+.056);g.add(gr);
    for(const s of [-1,1]){
      box(g,.34,.17,.05,s*hw*.70,fmY+fmH*.06,zf+.045,chromeM);
      box(g,.27,.115,.055,s*hw*.70,fmY+fmH*.06,zf+.05,headMat);
      box(g,.10,.07,.05,s*hw*.90,fmY+fmH*.06-.01,zf+.045,indM(s));
      cyl(g,.075,.075,.05,s*hw*.68,bottom+.17,front+.13,fogMat,14).rotation.x=Math.PI/2;
    }
    box(g,W*.99,.28,.20,0,bottom+.13,front+.015,body);
    box(g,W*.86,.07,.05,0,bottom+.015,zf,blackTrim);
    box(g,W*.55,.10,.05,0,bottom+.24,zf+.012,blackTrim);
  }else{
    // 유니버스: 유선형 보디컬러 마스크 + 크롬 가니쉬 + 스위프 램프 + 대형 범퍼
    box(g,1.46,.20,.07,0,bottom+.27,front+.045,glossBlack);
    for(let j=0;j<3;j++)box(g,1.34,.018,.03,0,bottom+.20+j*.07,front+.085,chromeM);
    box(g,1.30,.06,.05,0,fmY+fmH*.10,zf+.045,chromeM);
    for(const s of [-1,1]){
      const hl=box(g,.56,.12,.06,s*hw*.66,fmY+fmH*.16,zf+.04,headMat);hl.rotation.z=s*.22;
      const dr=box(g,.44,.045,.05,s*hw*.66,fmY+fmH*.04,zf+.052,drlMat);dr.rotation.z=s*.12;
      box(g,.18,.06,.05,s*hw*.86,fmY+fmH*.16,zf+.03,indM(s));
      cyl(g,.08,.08,.05,s*hw*.66,bottom+.20,front+.16,fogMat,14).rotation.x=Math.PI/2;
      box(g,.26,.03,.03,s*hw*.70,bottom+.115,front+.17,drlMat);
    }
    const em=new T.Mesh(new T.CircleGeometry(.075,20),chromeM);em.scale.set(1.6,1,1);em.position.set(0,fmY+fmH*.10,zf+.08);g.add(em);
    box(g,W*.99,.30,.20,0,bottom+.10,front+.02,bumperM);
    box(g,W*.94,.06,.06,0,bottom+.02,front+.08,glossBlack);
  }
  // 번호판(앞)
  const plateTxt=isExp?'서울74사 9001':isMini?'서울74사 3021':isMid?'서울74사 5511':'서울74사 1021';
  const plateMat=new T.MeshBasicMaterial({map:busPlate(plateTxt)});
  const plateF=new T.Mesh(new T.PlaneGeometry(.56,.15),plateMat);plateF.position.set(0,bottom+(isExp?.115:.17),front+(isExp?.17:.125));g.add(plateF);
  // 앞 LED 행선판
  const destTex=destLed(route.no,route.name,isExp?'#ffd27a':'#ffc23a',isExp?'우등고속':isMini?'마을버스':'간선 · '+bt.fuel);
  const destW=isMini?1.5:isExp?2.3:2.15,destH=isMini?.28:isExp?.34:.33;
  const destY=Math.min(H-.16,wtop+(H-wtop)*.46);
  const dest=new T.Mesh(new T.PlaneGeometry(destW,destH),new T.MeshBasicMaterial({map:destTex}));
  dest.position.set(0,destY,wsTopZ-.035+ (isMini?.0:.0));g.add(dest);
  // 행선판 하우징
  box(g,destW+.08,destH+.05,.04,0,destY,wsTopZ-.07,blackTrim);

  /* ======================= 후면부 ======================= */
  const zr=back-.045;
  // 후면 유리
  const rws=glassCurve(hw-.16,wtop-.01,back-.03,.02,sill+.03,back-.01,.02,glassMat,8);g.add(rws);
  for(const s of [-1,1])beam(g,s*(hw-.12),sill+.03,back-.01,s*(hw-.13),wtop-.01,back-.03,.09,.10,trim);
  // 후면 패널(유리 아래) — 엔진룸/배터리
  box(g,W*.92,.035,.05,0,(sill+bottom)/2,back-.045,isExp?bumperM:mat(0x2b333b,{roughness:.7}));
  if(isExp){
    for(let j=0;j<6;j++)box(g,1.25,.025,.03,0,sill-.24+j*.055,back-.07,blackTrim);
    box(g,1.34,.3,.04,0,sill-.1,back-.055,bumperM);
  }
  for(const s of [-1,1]){
    if(isExp){
      box(g,.62,.14,.05,s*hw*.52,sill-.20,zr,tailMat);
      box(g,.16,.12,.05,s*hw*.87,sill-.20,zr,tailMat);
      box(g,.16,.06,.05,s*hw*.52,sill-.30,zr,indM(s));
    }else{
      box(g,.20,.40,.05,s*(hw-.24),bottom+(sill-bottom)*.62,zr,tailMat);
      box(g,.20,.12,.05,s*(hw-.24),bottom+(sill-bottom)*.62+.26,zr,indM(s));
      box(g,.14,.09,.05,s*(hw-.24),bottom+(sill-bottom)*.62-.26,zr,revMat);
    }
  }
  box(g,W*.45,.05,.04,0,wtop+.10,back-.02,mat(0xff3020,{emissive:0xff2010,emissiveIntensity:.7}));
  box(g,W*.985,.30,.20,0,bottom+.14,back-.02,bumperM);
  const plateR=new T.Mesh(new T.PlaneGeometry(.56,.15),plateMat);plateR.position.set(0,bottom+.17,back-(isExp?.15:.125));plateR.rotation.y=Math.PI;g.add(plateR);
  if(!isExp){
    const destR=new T.Mesh(new T.PlaneGeometry(isMini?1.25:1.85,isMini?.24:.31),new T.MeshBasicMaterial({map:destTex}));
    destR.position.set(0,Math.min(H-.14,wtop+.20),back-.035);destR.rotation.y=Math.PI;g.add(destR);
    box(g,(isMini?1.25:1.85)+.08,(isMini?.24:.31)+.06,.04,0,Math.min(H-.14,wtop+.20),back-.012,blackTrim);
  }
  // 후면 엠블럼·모델명
  const badge=new T.Mesh(new T.PlaneGeometry(1.0,.13),new T.MeshBasicMaterial({map:canvasTex(512,64,(a,w,h)=>{a.clearRect(0,0,w,h);a.fillStyle='#dfe7ee';a.font=`italic 900 46px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';a.fillText(bt.modelEn,w/2,h/2,w-10);}),transparent:true}));
  badge.position.set(0,sill-.31,back-.07);badge.rotation.y=Math.PI;g.add(badge);

  /* ======================= 사이드미러·와이퍼 ======================= */
  const mirrorMat=new T.MeshStandardMaterial({color:0xcfe2ee,metalness:1,roughness:.03});
  for(const s of [-1,1]){
    beam(g,s*(hw-.10),sill+.16,front-.04,s*(hw+.32),sill+.52,front+.34,.04,.04,blackTrim);
    beam(g,s*(hw-.18),sill+.36,front-.04,s*(hw+.30),sill+.40,front+.32,.03,.03,blackTrim);
    box(g,.12,.36,.20,s*(hw+.34),sill+.42,front+.36,isExp?body:blackTrim);
    const mg=new T.Mesh(new T.PlaneGeometry(.10,.30),mirrorMat);mg.position.set(s*(hw+.34),sill+.42,front+.259);mg.rotation.y=Math.PI;g.add(mg);
    const cv=new T.Mesh(new T.CircleGeometry(.035,12),mirrorMat);cv.position.set(s*(hw+.34),sill+.27,front+.26);cv.rotation.y=Math.PI;cv.scale.set(1,1.3,1);g.add(cv);
    // 와이퍼
    const pivotX=s*(hw*.52);
    beam(g,pivotX,sill+.04,wsBotZ+.05,pivotX-s*.34,sill+.34,wsBotZ-.04,.022,.022,blackTrim);
    box(g,.03,.02,.5,pivotX-s*.24,sill+.30,wsBotZ-.02,blackTrim).rotation.x=.28;
  }

  /* ======================= 루프 장비 ======================= */
  const roofEq=(zc,len,wd,he,col=0xe3e7e4)=>{
    const rg=new T.Mesh(loftGeometry([
      {z:zc-len/2,hw:wd*.40,yb:H-.01,yt:H+he*.55,p:3.2},
      {z:zc-len/2+.14,hw:wd*.50,yb:H-.01,yt:H+he*.92,p:3.6},
      {z:zc+len/2-.14,hw:wd*.50,yb:H-.01,yt:H+he*.92,p:3.6},
      {z:zc+len/2,hw:wd*.40,yb:H-.01,yt:H+he*.55,p:3.2},
    ],18),mat(col,{roughness:.5,metalness:.15}));g.add(rg);
    for(let i=-1;i<=1;i++)box(g,wd*.80,.02,.05,zc+i*len*.22,H+he*.93,0,mat(0x8d959c,{roughness:.6})).rotation.y=Math.PI/2;
  };
  if(isLow){
    roofEq(-.6,5.2,W*.68,.17,0xe9ece8);      // 루프 일체형 배터리 팩
    roofEq(-3.55,1.35,W*.72,.30,0xdfe3e0);   // 후방 공조
    roofEq(3.05,.9,.62,.055,0xcfd5d2);        // 비상 해치
  }else if(isMid){
    roofEq(-.55,4.4,W*.60,.30,0xdde1de);      // CNG 탱크 커버
    for(const z of [-2.1,-.55,1.0])box(g,W*.61,.35,.06,0,H+.15,z,mat(0x6f7a83,{roughness:.5}));
    roofEq(-3.35,1.25,W*.68,.24,0xdfe3e0);    // 후방 공조
    roofEq(2.7,.85,.6,.05,0xcfd5d2);
  }else if(isMini){
    roofEq(-.2,1.9,W*.70,.28,0xe4e8e4);       // 루프 공조
    roofEq(2.35,.8,.56,.05,0xcfd5d2);
  }else{
    roofEq(-1.9,2.4,W*.70,.28,0xd9dee0);      // 후방 대형 공조
    roofEq(1.9,.9,.6,.06,0xbfc6ca);
    // 리어 스포일러 윙
    box(g,W*.92,.07,.44,0,H-.06,back+.08,body);
    for(const s of [-1,1])box(g,.07,.26,.5,s*(hw*.86),H-.15,back+.10,body);
    box(g,W*.86,.03,.05,0,H-.02,back-.14,glossBlack);
  }
  box(g,.04,.36,.04,hw*.2,H+.16,isExp?back+.4:back+.45,blackTrim); // 안테나

  /* ======================= 바퀴 (steerGroup → spinGroup) ======================= */
  const wheels=[];
  const tireGeo=new T.LatheGeometry([[wr*.58,-.16],[wr*.86,-.16],[wr*.985,-.115],[wr,0],[wr*.985,.115],[wr*.86,.16],[wr*.58,.16]].map(p=>new T.Vector2(p[0],p[1])),20);
  tireGeo.rotateZ(Math.PI/2); // 축 = X
  const rimGeo=new T.CylinderGeometry(wr*.63,wr*.63,.235,20);rimGeo.rotateZ(Math.PI/2);
  const hubGeo=new T.CylinderGeometry(wr*.22,wr*.22,.27,14);hubGeo.rotateZ(Math.PI/2);
  const discGeo=new T.CylinderGeometry(wr*.50,wr*.50,.03,18);discGeo.rotateZ(Math.PI/2);
  function addWheel(x,z,frontWheel){
    const steer=new T.Group();steer.position.set(x,wr,z);g.add(steer);
    const spin=new T.Group();steer.add(spin);
    spin.add(new T.Mesh(tireGeo,rubber));
    spin.add(new T.Mesh(rimGeo,alloyM));
    spin.add(new T.Mesh(hubGeo,darkM));
    const disc=new T.Mesh(discGeo,mat(0x6f7780,{metalness:.7,roughness:.45}));disc.position.x=x>0?-.06:.06;spin.add(disc);
    // 알로이 스포크(로컬 YZ 평면에서 X축 둘레로 회전)
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,sp=new T.Mesh(new T.BoxGeometry(.05,wr*.52,.085),alloyM);
      sp.position.set(x>0?.10:-.10,Math.cos(a)*wr*.30,Math.sin(a)*wr*.30);sp.rotation.x=a;spin.add(sp);
    }
    // 휠 볼트
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;const b=new T.Mesh(new T.CylinderGeometry(.014,.014,.29,6),steelM);b.rotation.z=Math.PI/2;b.position.set(0,Math.cos(a)*wr*.13,Math.sin(a)*wr*.13);spin.add(b);}
    wheels.push({steer,spin,x,z,front:frontWheel,r:wr});
    return steer;
  }
  for(const s of [-1,1]){addWheel(s*(hw-.115),axleF,true);addWheel(s*(hw-.115),axleR,false);}
  // 머드플랩
  for(const s of [-1,1])for(const az of [axleF,axleR])box(g,.05,.28,.30,s*(hw-.01),bottom-.03,az-wr-.02,blackTrim);

  /* ======================= 출입문 ======================= */
  function door(z,width=1.05){
    const d=new T.Group();d.position.set(-hw-.018,FY-.04,z);g.add(d);
    // 문틀·문 개구부(어두운 웰)
    box(g,.03,wtop-FY+.20,width+.10,-hw+.014,(FY+wtop)/2+.04,z,mat(0x070a0d,{roughness:.95}));
    for(const zz of [z-width/2-.05,z+width/2+.05])box(g,.06,wtop-FY+.18,.055,-hw-.008,(FY+wtop)/2+.04,zz,trim);
    box(g,.06,.07,width+.16,-hw-.008,wtop+.075,z,trim);
    const leaves=[];
    const leafH=wtop+.06-(FY-.10),frameM=isExp?trim:mat(0x181f26,{roughness:.45,metalness:.35});
    for(const sign of [-1,1]){
      const pivot=new T.Group();pivot.position.set(0,0,sign*(width/2-.015));d.add(pivot);
      const lz=-sign*width/4; // 리프 중심
      // 프레임
      box(pivot,.055,leafH,.06,0,leafH/2,lz-sign*(width/4-.035),frameM);
      box(pivot,.055,leafH,.055,0,leafH/2,-sign*.03,frameM);
      box(pivot,.055,.16,width/2,-0, .06,lz,frameM);
      box(pivot,.055,.07,width/2,0,leafH-.04,lz,frameM);
      box(pivot,.06,.055,width/2,0,leafH*.60,lz,frameM); // 허리 레일
      // 상단 유리
      const gl=new T.Mesh(new T.BoxGeometry(.02,leafH*.60-.20,width/2-.10),sideGlassLeaf);gl.position.set(0,leafH*.60+(leafH*.40)/2-.02,lz);pivot.add(gl);
      // 하단 패널(차체색)
      box(pivot,.05,leafH*.60-.24,width/2-.09,0,(leafH*.60-.24)/2+.07,lz,body);
      box(pivot,.055,.05,width/2-.07,0,leafH*.42,lz,stripeM);
      // 가장자리 옐로 스트립·손잡이
      box(pivot,.062,leafH*.55,.022,0,leafH*.52,lz-sign*(width/4-.075),mat(0xf2c230,{roughness:.5}));
      box(pivot,.07,.28,.03,0,leafH*.52,lz+sign*.02,steelM);
      leaves.push({pivot,sign});
    }
    // 문턱·노란 미끄럼 방지선·스텝
    box(g,.50,.07,width+.02,-hw+.25,FY-.075,z,mat(0x2a323a,{roughness:.9}));
    box(g,.06,.05,width+.02,-hw+.015,FY-.03,z,mat(0xe8c33a));
    box(g,.06,.10,width+.06,-hw-.01,FY+.62,z,mat(0xffa621,{emissive:0xff9a12,emissiveIntensity:.5}));
    // 공압 실린더 암
    const pa=cyl(g,.042,.042,.95,-hw+.18,FY+1.62,z,steelM,8);pa.rotation.z=.5;
    box(g,.11,.14,.11,-hw+.18,FY+2.07,z,blackTrim);
    return leaves;
  }
  const doors=[door(fz,1.05),door(rz,1.15)];

  /* ======================= 운전석·대시보드 ======================= */
  const dashZ=front-.78;
  const dashTop=FY+Math.min(1.04,(H-FY)*.41);
  const ceilY=wtop+.035;
  const dashBase=isExp?0x1d1a18:isLow?0x1a2027:isMini?0x1c2026:0x1d232a;
  const dashM=mat(dashBase,{roughness:.62});
  const dashSoft=mat(isExp?0x2b2521:0x252d36,{roughness:.85});
  const dashAccent=isLow?mat(0x1d4e9c,{roughness:.35,metalness:.4,emissive:0x1a5cff,emissiveIntensity:.35}):isExp?mat(0x5c452f,{roughness:.35,metalness:.2}):mat(0x3a444e,{roughness:.45,metalness:.35});
  // 상판(스컬프트) — 앞쪽 윈드실드 베이스 카울만 남기고 운전석 앞은 계기반 개구부
  box(g,W-.10,.09,.46,0,dashTop+.01,dashZ+.27,dashSoft);
  const cowl=box(g,W-.14,.13,.30,0,dashTop+.085,dashZ+.50,dashSoft);cowl.rotation.x=.42;
  box(g,W-.20,.34,.26,0,dashTop-.24,dashZ+.04,dashM);
  box(g,W-.24,.44,.34,0,dashTop-.62,dashZ+.06,mat(0x12171c,{roughness:.85}));
  box(g,W-.16,.04,.22,0,dashTop+.085,dashZ+.47,dashAccent); // 가니쉬 스트립
  // 계기반 후드(클러스터 위 — 시야를 가리지 않게 상단에 배치)
  box(g,.84,.05,.36,.04,dashTop+.385,dashZ-.30,dashSoft);
  box(g,.055,.20,.36,-.38,dashTop+.27,dashZ-.30,dashSoft);
  box(g,.055,.20,.36,.46,dashTop+.27,dashZ-.30,dashSoft);
  // 계기판 캔버스(768×320)
  const dashCv=document.createElement('canvas');dashCv.width=768;dashCv.height=320;
  const dashCtx=dashCv.getContext('2d');
  const dashTex=new T.CanvasTexture(dashCv);dashTex.colorSpace=T.SRGBColorSpace;dashTex.anisotropy=8;
  const clusterMesh=new T.Mesh(new T.PlaneGeometry(.74,.308),new T.MeshBasicMaterial({map:dashTex,transparent:true}));
  clusterMesh.position.set(.04,dashTop+.20,dashZ-.385);clusterMesh.rotation.y=Math.PI;clusterMesh.rotation.x=.14;g.add(clusterMesh);
  // 센터 콘솔(내비/라디오 스크린)
  box(g,.44,.24,.30,-.78,dashTop+.02,dashZ-.02,dashM);
  const navTex=canvasTex(320,200,(a,w,h)=>{
    const gr=a.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#0f2338');gr.addColorStop(1,'#0a1626');a.fillStyle=gr;a.fillRect(0,0,w,h);
    a.fillStyle='#7fd4ff';a.font=`900 28px ${KFONT}`;a.fillText(route.no+' '+route.name,14,36);
    a.strokeStyle='#2f7ec4';a.lineWidth=5;a.beginPath();a.moveTo(20,170);a.bezierCurveTo(90,110,160,150,300,70);a.stroke();
    a.fillStyle='#ffd75a';a.beginPath();a.arc(160,128,9,0,7);a.fill();
    a.fillStyle='#9fc0d8';a.font=`700 16px ${KFONT}`;a.fillText('다음 정류장 · '+route.stops[Math.min(1,route.stops.length-1)].name,14,192);
  });
  const nav=new T.Mesh(new T.PlaneGeometry(.34,.21),new T.MeshBasicMaterial({map:navTex}));
  nav.position.set(-.78,dashTop+.075,dashZ-.175);nav.rotation.y=Math.PI;g.add(nav);
  // 송풍구·버튼
  for(let i=0;i<3;i++)box(g,.15,.05,.06,-.52+i*.18,dashTop+.075,dashZ+.38,mat(0x39444e,{roughness:.5}));
  for(let i=0;i<4;i++)box(g,.05,.05,.025,.22+i*.085,dashTop+.02,dashZ-.115,new T.MeshBasicMaterial({color:[0xff5a4a,0xffc23a,0x5ce0a0,0x49c8ff][i]}));
  // 통신 마이크 거치대·마이크(구스넥)
  box(g,.14,.26,.10,-.58,dashTop+.16,dashZ+.12,darkM);
  beam(g,-.42,dashTop+.12,dashZ+.10,-.46,dashTop+.38,dashZ-.02,.016,.016,blackTrim);
  cyl(g,.028,.02,.10,-.46,dashTop+.43,dashZ-.05,blackTrim,8).rotation.x=Math.PI/2;
  // 도어 CCTV 모니터
  box(g,.30,.20,.05,-.50,dashTop+.47,dashZ-.24,blackTrim);
  box(g,.24,.14,.01,-.50,dashTop+.47,dashZ-.268,lcdM);
  cyl(g,.022,.022,.16,-.50,dashTop+.34,dashZ-.24,blackTrim,8);
  // 소화기
  cyl(g,.085,.085,.46,-hw+.36,FY+.26,dashZ-.55,mat(0xc4382f,{roughness:.5}),12);
  box(g,.10,.07,.10,-hw+.36,FY+.53,dashZ-.55,blackTrim);
  // 운전석 보호격벽(저상·중형·고속)
  if(!isMini){
    const part=new T.Mesh(new T.PlaneGeometry(1.5,1.22),busGlass(0xbfe0ee,.14));part.rotation.y=Math.PI/2;part.position.set(.02,FY+.95,dashZ-.95);part.material.side=T.DoubleSide;part.material.depthWrite=false;g.add(part);
    box(g,.05,1.34,.06,.02,FY+.95,dashZ-.21,blackTrim);box(g,.05,1.34,.06,.02,FY+.95,dashZ-1.69,blackTrim);
    box(g,.06,.055,1.54,.02,FY+1.62,dashZ-.95,blackTrim);
  }
  // 스티어링 컬럼·스토크
  beam(g,.72,FY+1.00,front-1.16,.62,dashTop-.10,dashZ-.10,.09,.09,darkM);
  for(const s of [-1,1]){
    const st=cyl(g,.022,.026,.30,.72+s*.17,FY+1.01,front-1.34,blackTrim,8);st.rotation.z=Math.PI/2;st.rotation.y=s*.25;
    cyl(g,.032,.032,.07,.72+s*.31,FY+1.00,front-1.37,blackTrim,8).rotation.z=Math.PI/2;
  }
  // 스티어링 휠(스포크·혼캡·엠블럼)
  const steering=new T.Group();steering.position.set(.72,FY+1.00,front-1.16);steering.rotation.x=-.62;g.add(steering);
  steering.add(new T.Mesh(new T.TorusGeometry(.225,.028,10,34),mat(0x14181d,{roughness:.7,metalness:.1})));
  const hub=new T.Mesh(new T.CylinderGeometry(.088,.095,.055,18),mat(0x1f252c,{roughness:.55,metalness:.3}));hub.rotation.x=Math.PI/2;steering.add(hub);
  const emb=new T.Mesh(new T.CircleGeometry(.042,16),chromeM);emb.position.z=.03;emb.scale.set(1.5,1,1);steering.add(emb);
  box(steering,.41,.048,.035,0,-.012,.012,darkM);
  box(steering,.048,.19,.035,0,-.10,.012,darkM);
  for(const s of [-1,1]){box(steering,.11,.032,.042,s*.15,-.012,.026,chromeM);box(steering,.045,.028,.048,s*.205,-.09,.028,darkM);}
  // 페달
  box(g,.20,.06,.30,.96,FY+.62,front-1.70,blackTrim);box(g,.19,.04,.26,.44,FY+.62,front-1.90,blackTrim);
  box(g,.06,.26,.06,.96,FY+.50,front-1.76,steelM);box(g,.06,.24,.06,.44,FY+.50,front-1.96,steelM);
  // 기어 레버(스티어링 오른쪽 대시보드)
  beam(g,.98,FY+1.06,dashZ-.10,.96,FY+1.36,dashZ-.18,.045,.045,steelM);
  const gk=new T.Mesh(new T.CapsuleGeometry(.048,.06,4,10),mat(isExp?0x2a2320:0x20262d,{roughness:.55,metalness:.3}));gk.position.set(.96,FY+1.40,dashZ-.19);g.add(gk);
  // 운전석 시트(서스펜션·쿠션·등받이·헤드레스트·암레스트)
  cyl(g,.16,.19,.26,.62,FY+.16,front-2.06,darkM,14); // 에어 서스펜션
  box(g,.46,.10,.48,.62,FY+.42,front-2.02,seatMat(isExp?0x4a2530:0x2c4a72));
  box(g,.46,.62,.14,.62,FY+.78,front-2.24,seatMat(isExp?0x4a2530:0x2c4a72));
  box(g,.36,.20,.12,.62,FY+1.16,front-2.26,seatMat(isExp?0x4a2530:0x2c4a72));
  for(const s of [-1,1])box(g,.07,.10,.42,.62+s*.25,FY+.55,front-2.02,darkM); // 암레스트
  box(g,.05,.40,.05,.40,FY+.62,front-2.16,steelM);
  // 선바이저·룸미러
  box(g,.95,.04,.20,0,ceilY-.09,front-1.58,mat(0x222830));
  const rmStalk=cyl(g,.02,.02,.24,0,ceilY-.28,front-.52,blackTrim,6);rmStalk.rotation.x=.4;
  box(g,.36,.15,.05,0,ceilY-.40,front-.46,blackTrim);
  const rm=new T.Mesh(new T.PlaneGeometry(.30,.11),new T.MeshStandardMaterial({color:0xb9d2de,metalness:1,roughness:.05}));rm.position.set(0,ceilY-.40,front-.432);rm.rotation.y=Math.PI;g.add(rm);

  /* 계기판 드로잉 (현대 버스 디지털 클러스터) */
  let dashAcc=0;
  function drawCluster(s){
    const a=dashCtx,Wc=dashCv.width,Hc=dashCv.height;a.clearRect(0,0,Wc,Hc);
    const bg=a.createLinearGradient(0,0,0,Hc);bg.addColorStop(0,'#0b1219');bg.addColorStop(.55,'#070d13');bg.addColorStop(1,'#04080c');
    a.fillStyle=bg;a.fillRect(0,0,Wc,Hc);
    a.strokeStyle='#1c2c3a';a.lineWidth=4;a.strokeRect(3,3,Wc-6,Hc-6);
    // 좌: 속도계
    const kmh=Math.round(Math.abs(s.speed)*3.6),frac=Math.min(1,kmh/bt.maxSpeed);
    const cx=178,cy=170,R=118;
    a.fillStyle='#0a141c';a.beginPath();a.arc(cx,cy,R+10,0,7);a.fill();
    a.lineWidth=13;a.strokeStyle='#16242f';a.beginPath();a.arc(cx,cy,R,Math.PI*.75,Math.PI*2.25);a.stroke();
    const cg=a.createLinearGradient(cx-R,cy,cx+R,cy);cg.addColorStop(0,'#37b6ff');cg.addColorStop(1,'#6de3ff');
    a.strokeStyle=cg;a.beginPath();a.arc(cx,cy,R,Math.PI*.75,Math.PI*.75+Math.PI*1.5*frac);a.stroke();
    a.strokeStyle='#9fb4c4';a.lineWidth=3;
    for(let i=0;i<=10;i++){const an=Math.PI*.75+i/10*Math.PI*1.5;a.beginPath();a.moveTo(cx+Math.cos(an)*(R-16),cy+Math.sin(an)*(R-16));a.lineTo(cx+Math.cos(an)*(R-4),cy+Math.sin(an)*(R-4));a.stroke();}
    a.fillStyle='#f2fbff';a.font=`900 86px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';a.fillText(kmh,cx,cy-6);
    a.fillStyle='#7fa8c2';a.font=`700 24px ${KFONT}`;a.fillText('km/h',cx,cy+58);
    a.fillStyle='#5f8198';a.font=`700 17px ${KFONT}`;a.fillText(bt.id==='express'?'UNIVERSE':bt.id==='low'?'ELEC CITY':bt.id==='mid'?'AERO CITY':'COUNTY',cx,cy+R+2);
    // 우: RPM/전력 게이지
    const rx=446,ry=170,R2=92;
    a.fillStyle='#0a141c';a.beginPath();a.arc(rx,ry,R2+8,0,7);a.fill();
    const rpm=Math.min(1,s.rpm/2600);a.lineWidth=11;a.strokeStyle='#16242f';a.beginPath();a.arc(rx,ry,R2,Math.PI*.8,Math.PI*2.2);a.stroke();
    a.strokeStyle=isLow?'#59e0a8':'#ffb648';a.beginPath();a.arc(rx,ry,R2,Math.PI*.8,Math.PI*.8+Math.PI*1.4*rpm);a.stroke();
    a.fillStyle='#d7e7f2';a.font=`800 34px ${KFONT}`;a.fillText(isLow?Math.round(88-Math.min(40,s.time*.01))+'%':(s.rpm/1000).toFixed(1),rx,ry-4);
    a.fillStyle='#7fa8c2';a.font=`700 17px ${KFONT}`;a.fillText(isLow?'BATTERY':'×1000 RPM',rx,ry+32);
    // 기어
    const gbox={x:588,y:34,w:150,h:112};
    a.fillStyle='#0c1720';a.beginPath();a.roundRect(gbox.x,gbox.y,gbox.w,gbox.h,14);a.fill();a.strokeStyle='#22384a';a.lineWidth=3;a.stroke();
    a.fillStyle='#7dffb0';a.font=`900 84px ${KFONT}`;
    a.fillText(s.gear===-2?'P':s.gear===-1?'R':s.gear===0?'N':s.trans==='auto'?'D'+(s.autoGear||1):String(s.gear),gbox.x+gbox.w/2,gbox.y+gbox.h/2+2);
    // 도어·방향·주차·벨
    const lamp=(x,y,w,h,on,label,col)=>{a.fillStyle=on?col:'#14232e';a.beginPath();a.roundRect(x,y,w,h,6);a.fill();a.fillStyle=on?'#06111a':'#48606f';a.font=`800 19px ${KFONT}`;a.textAlign='center';a.fillText(label,x+w/2,y+h/2+1);};
    lamp(584,158,70,34,s.door[0],'앞문','#ffc23a');lamp(662,158,70,34,s.door[1],'뒷문','#ffc23a');
    // 방향등 화살표
    a.fillStyle=s.signal==='left'?'#3dff8a':'#14261c';a.beginPath();a.moveTo(596,244);a.lineTo(564,226);a.lineTo(564,262);a.closePath();a.fill();
    a.fillStyle=s.signal==='right'?'#3dff8a':'#14261c';a.beginPath();a.moveTo(700,244);a.lineTo(732,226);a.lineTo(732,262);a.closePath();a.fill();
    lamp(592,276,54,32,s.hand,'P','#ff4d4d');lamp(654,276,54,32,s.bell,'벨','#ff4d4d');
    // 좌하단 연료/배터리 바·냉각수
    const bx=34,by=276,bw=250,bh=18;
    a.fillStyle='#12b8a8';a.fillRect(bx,by,bw,bh);a.fillStyle='#0c1a22';a.fillRect(bx,by+bh/2-1,bw,2);
    a.fillStyle='#9fc4d8';a.font=`700 18px ${KFONT}`;a.textAlign='left';a.fillText(isLow?'배터리':'연료',bx,by-8);
    a.textAlign='right';a.fillStyle='#5c7d92';a.fillText(`ODO ${Math.round(s.time*18+12480).toLocaleString('ko-KR')} km`,Wc-18,Hc-14);
    a.textAlign='left';a.fillStyle='#6f96ad';a.font=`700 17px ${KFONT}`;a.fillText(`${route.no} ${route.name} · ${bt.model}`,24,Hc-14);
  }
  drawCluster({speed:0,rpm:800,gear:-2,trans:'auto',autoGear:1,door:[false,false],signal:'off',hand:true,bell:false,time:0});

  /* ======================= 교통카드 단말기 ======================= */
  const bellMats=[];
  const reader=new T.Group();reader.position.set(-.48,FY+1.0,fz+.55);reader.rotation.y=Math.PI*.16;g.add(reader);
  box(reader,.09,.86,.09,0,-.40,0,steelM);
  cyl(reader,.16,.20,.05,0,-.84,0,darkM,14);
  box(reader,.36,.42,.22,0,.23,0,mat(0x22353f,{roughness:.4,metalness:.25}));
  box(reader,.27,.17,.025,0,.30,-.124,mat(0x9cdaa8,{emissive:0x81cf8a,emissiveIntensity:.42}));
  box(reader,.20,.075,.025,0,.10,-.125,mat(0xffa621,{emissive:0xff9a12,emissiveIntensity:.4}));
  for(let i=0;i<3;i++)box(reader,.03,.03,.02,-.08+i*.06,.155,-.124,new T.MeshBasicMaterial({color:i===0?0x7dffb0:0x2b4a38}));
  box(reader,.30,.035,.05,0,.445,-.09,glossBlack);
  const readerHit=new T.Mesh(new T.BoxGeometry(.85,1.2,.66),new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));readerHit.userData.anim=true;
  readerHit.position.copy(reader.position);readerHit.position.y+=.1;g.add(readerHit);

  /* ======================= 객실 ======================= */
  const floorPlate=new T.Mesh(new T.PlaneGeometry(W-.34,L-.9),floorM);
  floorPlate.rotation.x=-Math.PI/2;floorPlate.position.set(0,FY+.065,.3);g.add(floorPlate);
  // 노란 승차감지 스트립
  box(g,W-.4,.012,.10,0,FY+.072,fz+.3,mat(0xe8c33a,{roughness:.6}));
  // 천장 마감·LED 스트립·냉방 덕트
  const headCol=isExp?0x2c3138:0xd2d6d4;
  // 천장 마감(창 상단 높이의 버스 실내 천장) + 앞 헤더
  box(g,W-.16,.045,L-.95,0,ceilY,-.06,mat(headCol,{roughness:.95}));
  box(g,W-.24,.05,.34,0,ceilY+.01,wsTopZ-.10,mat(headCol,{roughness:.95}));
  box(g,W-.16,.06,.10,0,ceilY-.035,wsTopZ-.28,mat(0x2a3138,{roughness:.7}));
  // 창 아래 실내 벽 마감 패널(도어 구간 제외)
  const sillWallM=mat(isExp?0x3a3f47:0xd6d9d5,{roughness:.9});
  const wallSegs=l=>[[back+.25,fz-.58],[fz+.58,rz-.66],[rz+.66,front-.55]];
  for(const s of [-1,1]){
    const segs=s>0?[[back+.25,front-.55]]:wallSegs();
    for(const [z0,z1] of segs){if(z1-z0<.2)continue;box(g,.04,sill-FY-.10,z1-z0,s*(hw-.115),(sill+FY)/2+.02,(z0+z1)/2,sillWallM);}
    box(g,.16,.08,L-2.6,s*(hw-.32),ceilY-.055,0,mat(0xe4e7e3,{roughness:.6}));
    for(let z=back+1.3;z<front-1.2;z+=.9)box(g,.10,.03,.12,s*(hw-.32),ceilY-.085,z,mat(0x8c949c));
    box(g,.06,.035,L-2.2,s*(hw*.40),ceilY-.022,-.1,mat(0xfff4dc,{emissive:0xffedc0,emissiveIntensity:1.05}));
  }
  // 손잡이 봉·스트랩·하차벨
  for(const s of [-1,1]){
    const rail=cyl(g,.022,.022,L-3.0,s*(hw*.52),ceilY-.20,-.35,steelM,8);rail.rotation.x=Math.PI/2;
    for(const pz of [back+1.9,fz-1.1,-.2,rz+.7])cyl(g,.022,.022,ceilY-FY-.02,s*(hw*.52),(ceilY+FY)/2-.01,pz,steelM,8);
    const strapN=Math.floor((L-4.4)/1.05);
    const strap=new T.InstancedMesh(new T.TorusGeometry(.058,.013,6,12),mat(isExp?0xcdb37a:0xf0ede4,{roughness:.85}),strapN);
    let si=0;
    for(let z=back+1.5;z<front-3.2&&si<strapN;z+=1.05){
      const o=new T.Object3D();o.position.set(s*(hw*.52),ceilY-.50,z);o.updateMatrix();strap.setMatrixAt(si++,o.matrix);
      box(g,.035,.24,.035,s*(hw*.52),ceilY-.38,z,mat(0x2a3138));
    }
    g.add(strap);
    for(let z=back+2.0;z<front-4;z+=3.6){const bm=new T.MeshBasicMaterial({color:0x7a1a14});box(g,.085,.12,.085,s*(hw-.27),FY+1.48,z,bm);bellMats.push(bm);}
  }
  // 좌석 배치(2+2 / 2+1) — 인스턴싱
  const seatHex=isExp?0x4d2833:isMid?0x2e4d78:isLow?0x2c4668:0x35507a;
  const seatM=seatMat(seatHex),seatBlue=seatMat(0x2f5588),seatShell=mat(0x1b2027,{roughness:.5,metalness:.2});
  const seatXs=bt.seatLayout==='2+1'?[-1.02,-.45,.98]:[-.88,.88];
  const rows=[];for(let z=back+1.1;z<front-2.9;z+=bt.id==='express'?1.02:.94)rows.push(z);
  const seats=[];for(const z of rows)for(const x of seatXs)seats.push({x,z,priority:z<back+3.0});
  const cushion=new T.InstancedMesh(unitBox,seatM,seats.length),backr=new T.InstancedMesh(unitBox,seatM,seats.length),headr=new T.InstancedMesh(unitBox,seatM,seats.length),legs=new T.InstancedMesh(unitBox,steelM,seats.length*2),shells=new T.InstancedMesh(unitBox,seatShell,seats.length),prio=new T.InstancedMesh(unitBox,seatBlue,seats.length);
  let prioN=0;
  const o=new T.Object3D();
  seats.forEach((st,i)=>{
    o.rotation.set(0,0,0);
    o.position.set(st.x,FY+.38,st.z);o.scale.set(.56,.13,.50);o.updateMatrix();cushion.setMatrixAt(i,o.matrix);
    o.position.set(st.x,FY+.66,st.z-.22);o.scale.set(.56,.56,.13);o.updateMatrix();backr.setMatrixAt(i,o.matrix);
    o.position.set(st.x,FY+.99,st.z-.24);o.scale.set(.50,.18,.14);o.updateMatrix();headr.setMatrixAt(i,o.matrix);
    o.position.set(st.x,FY+.66,st.z-.30);o.scale.set(.58,.60,.035);o.updateMatrix();shells.setMatrixAt(i,o.matrix);
    o.position.set(st.x-.22,FY+.24,st.z);o.scale.set(.05,.40,.05);o.updateMatrix();legs.setMatrixAt(i*2,o.matrix);
    o.position.set(st.x+.22,FY+.24,st.z);o.updateMatrix();legs.setMatrixAt(i*2+1,o.matrix);
    if(st.priority){o.position.set(st.x,FY+.655,st.z+.005);o.scale.set(.34,.20,.02);o.updateMatrix();prio.setMatrixAt(prioN++,o.matrix);}
  });
  prio.count=prioN;
  g.add(cushion,backr,headr,legs,shells,prio);
  // 우등석: 팔걸이·커튼·독서등
  if(isExp){
    const arm=new T.InstancedMesh(unitBox,steelM,seats.length*2);
    seats.forEach((st,i)=>{o.rotation.set(0,0,0);o.position.set(st.x-.25,FY+.57,st.z+.12);o.scale.set(.07,.08,.36);o.updateMatrix();arm.setMatrixAt(i*2,o.matrix);o.position.set(st.x+.25,FY+.57,st.z+.12);o.updateMatrix();arm.setMatrixAt(i*2+1,o.matrix);});
    g.add(arm);
    for(const s of [-1,1])box(g,.03,.62,1.1,s*(hw-.12),winY+.42,-L*.1,mat(0x8a2b3a,{roughness:.9}));
    for(let z=back+1.4;z<front-3;z+=2.4)for(const s of [-1,1])box(g,.12,.10,.18,s*(hw-.27),FY+1.52,z,mat(0xfff0c0,{emissive:0xffe8b0,emissiveIntensity:.55}));
  }
  // 노선도 안내판
  const mapCv=document.createElement('canvas');mapCv.width=768;mapCv.height=160;
  {const a=mapCv.getContext('2d');a.fillStyle='#0e2838';a.fillRect(0,0,768,160);a.fillStyle='#ffffff';a.font=`800 26px ${KFONT}`;a.fillText(`노선도  ${route.no}  ${route.name}`,16,34);
    a.strokeStyle='#5fa8d8';a.lineWidth=5;a.beginPath();a.moveTo(26,86);a.lineTo(742,86);a.stroke();
    const n=route.stops.length;
    route.stops.forEach((st,i)=>{const x=26+(716)*i/Math.max(1,n-1);a.fillStyle='#'+route.color.toString(16).padStart(6,'0');a.beginPath();a.arc(x,86,9,0,7);a.fill();a.strokeStyle='#fff';a.lineWidth=2;a.stroke();a.fillStyle='#cfe6f5';a.font=`700 12px ${KFONT}`;a.textAlign='center';a.fillText(st.name.slice(0,5),x,122);});}
  const mapT=new T.CanvasTexture(mapCv);mapT.colorSpace=T.SRGBColorSpace;
  const routeMap=new T.Mesh(new T.PlaneGeometry(L*.34,.30),new T.MeshBasicMaterial({map:mapT}));
  routeMap.position.set(-hw+.10,wtop-.22,-L*.24);routeMap.rotation.y=-Math.PI/2;g.add(routeMap);
  box(g,.02,.34,L*.34+.04,-hw+.075,wtop-.22,-L*.24,blackTrim);
  const capSign=new T.Mesh(new T.PlaneGeometry(.82,.30),new T.MeshBasicMaterial({map:labelTexture(`${bt.capacity}인승`,'#f0f2ee','#1b344e',256,96)}));
  capSign.position.set(hw-.09,wtop-.22,-L*.26);capSign.rotation.y=Math.PI/2;g.add(capSign);

  /* 애니메이션 부품 표시 후 정적 박스 베이킹 */
  for(const w of wheels){} // steer/spin 그룹은 그룹 단위로 anim 표시 (자식 박스 제외)
  for(const w of wheels){w.steer.userData.anim=true;}
  for(const d of doors)for(const l of d)l.pivot.userData.anim=true;
  steering.userData.anim=true;reader.userData.anim=true;clusterMesh.userData.anim=true;
  const turnLights=[{x:-1,m:sigR},{x:1,m:sigL}];
  bakeStatics(g);

  /* ---------- 단말기 반환 ---------- */
  return {g,L,W,H,front,back,eyeY:FY+Math.min(1.45,(H-FY)*.62),doors,wheels,steering,turnLights,doorAt:[fz,rz],cluster:{canvas:dashCv,ctx:dashCtx,texture:dashTex},readerHit,type:bt,typeId:bt.id,capacityVisible:bt.visible,seatXs,seatRows:rows,
    update(dt,s){
      for(let i=0;i<2;i++)for(const {pivot,sign} of doors[i])pivot.rotation.y=sign*(s.doorAnim[i]*1.5);
      // 바퀴 구름: 전진(v>0) → spin.rotation.x += v·dt/r, 후진 → 반대. 앞바퀴 조향은 steer.rotation.y.
      for(const w of wheels){
        w.spin.rotation.x+=s.speed*dt/w.r;
        if(w.front)w.steer.rotation.y=s.steer*.42;
      }
      steering.rotation.z=-s.steer*1.7;
      dashAcc+=dt;if(dashAcc>.12){dashAcc=0;drawCluster(s);dashTex.needsUpdate=true;}
      const night=s.slot==='night'||s.slot==='evening';
      headMat.emissiveIntensity=night?2.8:.95;drlMat.emissiveIntensity=night?2.4:1.7;
      tailMat.emissiveIntensity=night?1.5:.75;fogMat.emissiveIntensity=night?1.8:.8;
      for(const l of turnLights)l.m.emissiveIntensity=(s.signal===(l.x<0?'right':'left')&&Math.floor(s.time*2.5)%2===0)?2.2:.05;
      const bellOn=s.bell&&Math.floor(s.time*3)%2===0;for(const m of bellMats)m.color.setHex(bellOn?0xff3524:0x7a1a14);
    }};
}

/* ==========================================================================
   보행자 NPC — 성인 남/여, 초등 남/여, 중·고 남/여, 노인 남/여
   공용 지오메트리·머티리얼만 써서 수십 명을 그려도 가볍게 유지한다.
   ========================================================================== */
const unitBox=new T.BoxGeometry(1,1,1),pedUnitBox=new T.BoxGeometry(1,1,1),headGeo=new T.SphereGeometry(.15,12,9),hairGeo=new T.SphereGeometry(.157,12,8,0,Math.PI*2,0,Math.PI*.55),caneGeo=new T.CylinderGeometry(.018,.018,.92,6);
const M={
  skin:[0xe8b68c,0xdfae86,0xc4926a,0x9c694c].map(c=>mat(c)),
  hairDark:[0x2a2320,0x3b2c24,0x171513,0x4a3629].map(c=>mat(c)),
  hairWhite:mat(0xd9dad4),hairGrey:mat(0xa9a49c),
  suit:[0x2c3d5c,0x3a3f47,0x1f2a38,0x44506b].map(c=>mat(c)),
  blouse:[0xb85c6a,0x6a8fb5,0xd9cfc0,0x7a5c8f,0xc98f4e].map(c=>mat(c)),
  tee:[0x4b9fd4,0xe0a13a,0x5cb87a,0xd4626b,0x8f7fd0].map(c=>mat(c)),
  uniform:[0x1f2d4d,0x2b2b33,0x3b2f4a].map(c=>mat(c)),
  vest:[0x5c6b52,0x6b5a4a,0x44515f,0x7d6a53].map(c=>mat(c)),
  cardigan:[0xb0a18c,0x8d7f96,0x7f8f7a,0xa8927f].map(c=>mat(c)),
  pants:[0x2f3a48,0x2a2f36,0x3d4657,0x59504a].map(c=>mat(c)),
  skirt:[0x3b3f52,0x5a4a52,0x2f3a48].map(c=>mat(c)),
  shoes:mat(0x23282c),bag:[0x764a3c,0x2f3d5c,0x3f5c48,0x8a5a3a].map(c=>mat(c)),
  accentRed:mat(0xa63a3a),accentBlue:mat(0x2f5f9e),belt:mat(0x1a1d22)
};
const KINDS={
  man:{h:1.78,build:1.0,hair:'short',top:'suit',bottom:'pants'},
  woman:{h:1.68,build:.93,hair:'long',top:'blouse',bottom:'skirt'},
  boy:{h:1.24,build:.94,hair:'short',top:'tee',bottom:'shorts',bag:'backpack'},
  girl:{h:1.2,build:.9,hair:'pony',top:'tee',bottom:'skirt',bag:'backpack'},
  teen_boy:{h:1.61,build:.97,hair:'short',top:'uniform',bottom:'pants',bag:'shoulder'},
  teen_girl:{h:1.56,build:.9,hair:'long',top:'uniform',bottom:'skirt',bag:'shoulder'},
  senior_man:{h:1.62,build:.96,hair:'white',top:'vest',bottom:'pants',cane:true,stoop:.1},
  senior_woman:{h:1.5,build:.92,hair:'whiteLong',top:'cardigan',bottom:'skirt',cane:true,stoop:.12}
};
const KIND_LIST=Object.keys(KINDS);
const pick=(arr,i)=>arr[i%arr.length];
function part(parent,m,w,h,d,x,y,z){const o=new T.Mesh(unitBox,m);o.scale.set(w,h,d);o.position.set(x,y,z);parent.add(o);return o;}
const legacyKind=(type,index)=>type==='student'?pick(['teen_boy','teen_girl'],index):type==='child'?pick(['boy','girl'],index):type==='senior'?pick(['senior_man','senior_woman'],index):pick(['man','woman'],index);
export function person(parent,profile,index=0){
  const kind=typeof profile==='string'?legacyKind(profile,index):(profile?.kind||legacyKind('adult',index));
  const K=KINDS[kind]||KINDS.man,g=new T.Group();parent.add(g);
  const sc=K.h/1.78;g.scale.set(sc*K.build,sc,sc*K.build);
  const skin=pick(M.skin,index),hairC=K.hair==='white'||K.hair==='whiteLong'?(index%2?M.hairWhite:M.hairGrey):pick(M.hairDark,index+1);
  const top=K.top==='suit'?pick(M.suit,index):K.top==='blouse'?pick(M.blouse,index):K.top==='tee'?pick(M.tee,index):K.top==='uniform'?pick(M.uniform,index):K.top==='vest'?pick(M.vest,index):pick(M.cardigan,index);
  const bottom=K.bottom==='shorts'?pick(M.pants,index+2):K.bottom==='skirt'?pick(M.skirt,index):pick(M.pants,index);
  const hipY=K.h??0;
  const torso=new T.Group();torso.position.y=0;g.add(torso);if(K.stoop)torso.rotation.x=0;
  // 몸통
  part(torso,top,.34,.50,.21,0,1.2,0);
  if(K.top==='suit'){part(torso,top,.36,.46,.23,0,1.19,0);part(torso,cream,.05,.30,.02,0,1.28,.115);part(torso,K.hair==='long'?M.accentRed:M.accentBlue,.09,.11,.02,.06,1.36,.115);}
  if(K.top==='uniform'){part(torso,top,.35,.46,.22,0,1.2,0);part(torso,M.accentBlue,.07,.34,.02,.09,1.24,.115);}
  if(K.top==='vest'){part(torso,top,.31,.44,.20,0,1.19,0);part(torso,cream,.30,.34,.19,0,1.22,.012);}
  if(K.top==='cardigan'){part(torso,top,.32,.42,.20,0,1.2,0);part(torso,M.hairWhite,.10,.30,.02,0,1.26,.108);}
  if(K.top==='blouse')part(torso,M.belt,.34,.05,.215,0,1.02,0);
  // 허리/치마
  if(K.bottom==='skirt'){const sk=part(torso,bottom,.38,.20,.27,0,.94,0);sk.scale.x=.38;sk.scale.z=.27;}
  else if(K.bottom==='shorts')part(torso,bottom,.33,.16,.22,0,.97,0);
  // 머리
  const head=new T.Mesh(headGeo,skin);head.position.y=1.61;torso.add(head);
  const hair=new T.Mesh(hairGeo,hairC);hair.position.y=1.645;torso.add(hair);
  if(K.hair==='long'||K.hair==='whiteLong'){part(torso,hairC,.30,.34,.14,0,1.47,-.075);}
  if(K.hair==='pony'){part(torso,hairC,.13,.30,.12,0,1.44,-.15);}
  if(K.hair==='whiteLong')part(torso,hairC,.32,.20,.16,0,1.58,-.06);
  part(torso,skin,.07,.08,.07,0,1.5,0);
  // 다리
  const legs=[];
  for(const s of [-1,1]){
    const l=new T.Group();l.position.set(s*.095,.94,0);g.add(l);
    part(l,bottom,.13,.62,.14,0,-.31,0);
    part(l,M.shoes,.145,.11,.25,0,-.66,.055);
    legs.push(l);
  }
  // 팔
  const arms=[];
  for(const s of [-1,1]){
    const a=new T.Group();a.position.set(s*.235,1.37,0);g.add(a);
    part(a,K.top==='uniform'||K.top==='suit'?top:top,.10,.42,.11,0,-.19,0);
    part(a,skin,.095,.13,.10,0,-.44,0);
    arms.push(a);
    if(K.cane&&s===-1){const cane=new T.Mesh(caneGeo,mat(0x6b5138));cane.position.set(0,-.86,-.02);a.add(cane);}
  }
  // 가방
  if(K.bag==='backpack'){part(torso,pick(M.bag,index),.30,.34,.15,0,1.22,-.17);part(torso,M.belt,.05,.40,.02,.10,1.20,-.10);}
  if(K.bag==='shoulder'){part(torso,pick(M.bag,index+1),.24,.28,.10,.25,1.18,-.02);part(torso,M.belt,.04,.42,.02,.14,1.22,-.02);}
  // 노인: 지팡이·굽은 등
  if(K.stoop){torso.rotation.x=K.stoop;head.position.z=.02;}
  for(const l of legs)l.userData.anim=true;
  for(const a of arms)a.userData.anim=true;
  bakeStatics(g);
  const stride=kind==='senior_man'||kind==='senior_woman'?.6:kind.startsWith('teen')?.85:1;
  return {g,kind,walk(t,moving,speed=1){const f=t*(7.2+speed*1.6)*stride;for(let i=0;i<2;i++){legs[i].rotation.x=moving?Math.sin(f+i*Math.PI)*.52*stride:0;arms[i].rotation.x=moving?-Math.sin(f+i*Math.PI)*.34*stride:0;}}};
}

/* 길가 보행자: 인도(보도)를 따라 왕복. 정류장·시장·학교 주변 도로에서 뽑는다. */
export function createWalkers(parent,count,roads,stops=[]){
  const list=[],cands=[];
  const near=(r)=>{if(r.type==='highway'||r.type==='bridge'||r.type==='ramp')return false;const mx=(r.a[0]+r.b[0])/2,mz=(r.a[1]+r.b[1])/2;if(Math.hypot(mx,mz)>900)return true;return stops.some(s=>Math.hypot(s.curbX-mx,s.curbZ-mz)<110||Math.hypot(s.x-mx,s.z-mz)<110);};
  for(const r of roads)if(near(r)&&Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1])>12)cands.push(r);
  if(!cands.length)for(const r of roads)if(r.type!=='highway'&&r.type!=='bridge')cands.push(r);
  let guard=0;
  while(list.length<count&&guard++<count*14&&cands.length){
    const r=cands[Math.floor(Math.random()*cands.length)],dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len,rx=-uz,rz=ux;
    const side=Math.random()<.5?-1:1,off=r.w<5.4?0.7:r.w/2+1.5;
    const t0=.06+Math.random()*.22,t1=Math.max(t0+.18,.58+Math.random()*.34);
    const ax=r.a[0]+ux*len*t0+rx*off*side,az=r.a[1]+uz*len*t0+rz*off*side,bx=r.a[0]+ux*len*t1+rx*off*side,bz=r.a[1]+uz*len*t1+rz*off*side;
    if(Math.hypot(ax-bx,az-bz)<4)continue;
    const kind=KIND_LIST[(list.length*3+Math.floor(Math.random()*KIND_LIST.length))%KIND_LIST.length];
    const npc=person(parent,{kind},list.length);
    const t=Math.random();
    npc.g.position.set(ax+(bx-ax)*t,.26,az+(bz-az)*t);
    npc.g.rotation.y=Math.atan2(bx-ax,bz-az);
    list.push({npc,ax,az,bx,bz,t,dir:1,speed:.72+Math.random()*.72,pause:0,kind});
  }
  return list;
}
export function updateWalkers(walkers,dt,time,focus){
  for(const w of walkers){
    if(focus){
      const d=Math.hypot(w.npc.g.position.x-focus.x,w.npc.g.position.z-focus.z);
      w.npc.g.visible=d<(focus.near||230);
      
    }
    if(w.pause>0){w.pause-=dt;w.npc.walk(time,false);continue;}
    const len=Math.hypot(w.bx-w.ax,w.bz-w.az)||1;
    w.t+=w.dir*w.speed*dt/len;
    if(w.t>1){w.t=1;w.dir=-1;w.pause=.4+Math.random()*1.6;}
    else if(w.t<0){w.t=0;w.dir=1;w.pause=.4+Math.random()*1.6;}
    const x=w.ax+(w.bx-w.ax)*w.t,z=w.az+(w.bz-w.az)*w.t;
    w.npc.g.position.x=x;w.npc.g.position.z=z;
    const ex=(w.bx-w.ax)*w.dir,ez=(w.bz-w.az)*w.dir;
    if(ex||ez)w.npc.g.rotation.y=Math.atan2(ex,ez);
    w.npc.walk(time,true,w.speed);
  }
}

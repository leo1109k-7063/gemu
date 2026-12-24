import * as T from '../landing/vendor/three.module.min.js';
import {box,cyl,mat,labelTexture} from './world.js?v=20261223bushq4';
import {bakeStatics} from './prims.js?v=20261223bushq3';
import {BUS_TYPES,busTypeById} from './sim.js?v=20261223bushq3';
import {seatFabric,floorGrip,destLed,busPanel,busSideArt,busGrille,busPlate} from './textures.js?v=20261223bushq4';
import {frontCapGeo,capPatch,roundedGlassGeo,busFrontSpec,busFrontArt,BUS_FRONT_KEY,glassReflectionTex} from './artwork.js?v=20261223bushq4';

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
    if(opts.cut){
      const x=(pos[a*3]+pos[b*3]+pos[c*3]+pos[d*3])/4;
      const y=(pos[a*3+1]+pos[b*3+1]+pos[c*3+1]+pos[d*3+1])/4;
      const z=(sections[si].z+sections[si+1].z)/2;
      if(opts.cut(x,y,z))continue;
    }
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
/* ---------- 2026-12-23 HQ2: 곡면 프론트 셸 헬퍼 ---------- */
/** 초타원 링을 z0 평면에 두고 +z로 crown 만큼 부푼 돔(전면 마스크·헤더) — 링 경계는 로프트 단면과 정확히 일치 */
function domeZFn(Ax,cy,Hy,p,z0,crown){
  return (x,y)=>{const q=Math.pow(Math.abs(x/Ax),p)+Math.pow(Math.abs((y-cy)/Hy),p);return z0+crown*Math.max(0,1-Math.pow(q,2/p));};
}
function domeGeo(Ax,cy,Hy,p,z0,crown,radial=10,seg=40){
  const pos=[],uv=[],idx=[];
  pos.push(0,cy,z0+crown);uv.push(.5,.5);
  for(let r=1;r<=radial;r++){const rr=r/radial;
    for(let i=0;i<seg;i++){const a=i/seg*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
      const x=rr*Ax*Math.sign(c)*Math.pow(Math.abs(c),2/p),y=cy+rr*Hy*Math.sign(s)*Math.pow(Math.abs(s),2/p);
      pos.push(x,y,z0+crown*(1-rr*rr));uv.push((x+Ax)/(2*Ax),(y-(cy-Hy))/(2*Hy));}}
  const ring=(r,i)=>1+(r-1)*seg+(i%seg);
  for(let i=0;i<seg;i++)idx.push(0,ring(1,i),ring(1,i+1));
  for(let r=1;r<radial;r++)for(let i=0;i<seg;i++){const a=ring(r,i),b=ring(r,i+1),c=ring(r+1,i),d=ring(r+1,i+1);idx.push(a,c,b,b,c,d);}
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();return g;
}
/** 돔/곡면 위의 임의 사각 패치(램프·판넬 등) — zFn(x,y)+lift 로 곡면에 밀착 */
function surfPatch(x0,x1,y0,y1,nx,ny,zFn,lift=0){
  const pos=[],uv=[],idx=[];
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const fx=i/nx,fy=j/ny,x=x0+(x1-x0)*fx,y=y0+(y1-y0)*fy;pos.push(x,y,zFn(x,y)+lift);uv.push(fx,fy);}
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const q=j*(nx+1)+i,b=q+1,c=q+nx+1,d=c+1;idx.push(q,b,c,b,d,c);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
/** 베벨 둥근 사각기둥(대시보드 후드·스위치 판넬·하우징) */
function roundBoxGeo(w,h,d,r=0.04,bev=0.015){
  const s=new T.Shape(),x=-w/2,y=-h/2,rr=Math.min(r,w/2-.001,h/2-.001);
  s.moveTo(x+rr,y);s.lineTo(x+w-rr,y);s.quadraticCurveTo(x+w,y,x+w,y+rr);s.lineTo(x+w,y+h-rr);s.quadraticCurveTo(x+w,y+h,x+w-rr,y+h);
  s.lineTo(x+rr,y+h);s.quadraticCurveTo(x,y+h,x,y+h-rr);s.lineTo(x,y+rr);s.quadraticCurveTo(x,y,x+rr,y);
  const g=new T.ExtrudeGeometry(s,{depth:Math.max(.001,d-bev*2),bevelEnabled:true,bevelThickness:bev,bevelSize:bev,bevelSegments:3,curveSegments:8});
  g.translate(0,0,-(d)/2+bev);g.computeVertexNormals();return g;
}
function rbox(g,w,h,d,x,y,z,m,r=.04,bev=.015){const o=new T.Mesh(roundBoxGeo(w,h,d,r,bev),m);o.position.set(x,y,z);g.add(o);return o;}


/* ==========================================================================
   전면 마스크 페인팅 (2026-12-23 HQ2) — 곡면 돔 UV(x:-1..1, y:0=바닥..1=카울)에
   차종별 실차 전면(램프·그릴·범퍼·엠블럼)을 그린다. emissive 캔버스로 야간 점등.
   ========================================================================== */
function frontFaceArt(bt,route){
  const type=bt.id,W=1024,H=512;
  const c=document.createElement('canvas');c.width=W;c.height=H;const a=c.getContext('2d');
  const ce=document.createElement('canvas');ce.width=W;ce.height=H;const em=ce.getContext('2d');
  em.fillStyle='#000';em.fillRect(0,0,W,H);
  const PX=x=>Math.round((x*.5+.5)*W),PY=y=>Math.round((1-y)*H),SW=W/2,SH=H;
  const hex=n=>'#'+n.toString(16).padStart(6,'0');
  const col=type==='express'?0x242c40:route.color;
  a.fillStyle=hex(col);a.fillRect(0,0,W,H);
  // 클리어코트 반사 음영(하늘 반사 ↑, 지면 반사 ↓)
  let gr=a.createLinearGradient(0,0,0,H);
  gr.addColorStop(0,'rgba(255,255,255,.20)');gr.addColorStop(.14,'rgba(255,255,255,.04)');gr.addColorStop(.42,'rgba(255,255,255,0)');
  gr.addColorStop(.80,'rgba(0,0,0,.08)');gr.addColorStop(1,'rgba(0,0,0,.30)');a.fillStyle=gr;a.fillRect(0,0,W,H);
  const rect=(x0,x1,y0,y1,fill,r=0,stroke=null,lw=3)=>{a.beginPath();a.roundRect(PX(x0),PY(y1),(x1-x0)*SW,(y1-y0)*SH,r);if(fill){a.fillStyle=fill;a.fill();}if(stroke){a.strokeStyle=stroke;a.lineWidth=lw;a.stroke();}};
  const ell=(cx,cy,rx,ry,fill,stroke=null,lw=3)=>{a.beginPath();a.ellipse(PX(cx),PY(cy),rx*SW,ry*SH,0,0,Math.PI*2);if(fill){a.fillStyle=fill;a.fill();}if(stroke){a.strokeStyle=stroke;a.lineWidth=lw;a.stroke();}};
  const poly=(pts,fill,stroke=null,lw=3)=>{a.beginPath();pts.forEach(([x,y],i)=>i?a.lineTo(PX(x),PY(y)):a.moveTo(PX(x),PY(y)));a.closePath();if(fill){a.fillStyle=fill;a.fill();}if(stroke){a.strokeStyle=stroke;a.lineWidth=lw;a.stroke();}};
  const hgrad=(x0,x1,c0,c1)=>{const g=a.createLinearGradient(PX(x0),0,PX(x1),0);g.addColorStop(0,c0);g.addColorStop(1,c1);return g;};
  const vgrad=(y0,y1,c0,c1)=>{const g=a.createLinearGradient(0,PY(y1),0,PY(y0));g.addColorStop(0,c0);g.addColorStop(1,c1);return g;};
  // emissive primitives
  const eRect=(x0,x1,y0,y1,r=0,colr='#ffffff')=>{em.fillStyle=colr;em.shadowColor=colr;em.shadowBlur=10;em.beginPath();em.roundRect(PX(x0),PY(y1),(x1-x0)*SW,(y1-y0)*SH,r);em.fill();};
  const eEll=(cx,cy,rx,ry,colr='#ffffff')=>{em.fillStyle=colr;em.shadowColor=colr;em.shadowBlur=10;em.beginPath();em.ellipse(PX(cx),PY(cy),rx*SW,ry*SH,0,0,Math.PI*2);em.fill();};
  const ePoly=(pts,colr='#ffffff')=>{em.fillStyle=colr;em.shadowColor=colr;em.shadowBlur=10;em.beginPath();pts.forEach(([x,y],i)=>i?em.lineTo(PX(x),PY(y)):em.moveTo(PX(x),PY(y)));em.closePath();em.fill();};
  const emClear=()=>{em.shadowBlur=0;em.shadowColor='transparent';};
  const fog=(x,y)=>{ell(x,y,.072,.062,'#0b0f14',null,0);ell(x,y,.052,.044,null,'#b9c3cb',3);ell(x,y,.040,.033,vgrad(y-.03,y+.03,'#fffdf2','#cfd8de'));eEll(x,y,.034,.028,'#fff2cc');emClear();};
  const emblem=(cy,rx=.088,ry=.078)=>{ell(0,cy,rx,ry,'#0c1117','#c9d2d9',4);ell(0,cy,rx*.66,ry*.62,null,'#aeb8c0',2);};

  if(type==='low'){
    /* 현대 일렉시티 — 매끈한 곡면 마스크 + 슬림 LED 램프 밴드 */
    rect(-1,1,0,.074,'#0d1116');                                   // 하단 블랙 립
    rect(-.995,.995,.074,.092,'rgba(196,206,215,.55)');              // 크롬 라인
    rect(-.34,.34,.112,.214,'#080b0f',16);                          // 하단 인테이크
    for(let i=0;i<3;i++)rect(-.30,.30,.126+i*.026,.136+i*.026,'rgba(120,135,148,.45)');
    fog(-.60,.156);fog(.60,.156);
    rect(-.88,.88,.395,.645,'#090d12',46);                          // 램프 밴드(하이그로시)
    rect(-.86,.86,.60,.622,'rgba(255,255,255,.06)');
    for(const s of [-1,1]){
      const P=[[s*.34,.448],[s*.86,.512],[s*.86,.612],[s*.50,.612],[s*.34,.522]];
      poly(P,hgrad(s*.34,s*.86,'#cfe6f5','#f6fbff'),'#7fa8c4',3);
      ell(s*.50,.565,.055,.040,'#33434f');ell(s*.50,.565,.042,.030,'#eaf4fa');
      ell(s*.66,.575,.050,.036,'#33434f');ell(s*.66,.575,.038,.027,'#eaf4fa');
      ePoly(P,'#fff3d6');
      eEll(s*.50,.565,.040,.028,'#fff6e0');eEll(s*.66,.575,.036,.025,'#fff6e0');emClear();
      rect(s*.34,s*.86,.412,.424,'#dff2ff');eRect(s*.34,s*.86,.412,.424,3,'#cfeaff');emClear(); // 수평 DRL
    }
    emblem(.775,.095,.082);
    rect(-.995,.995,.938,.985,'rgba(0,0,0,.22)');                     // 카울 밑 그늘
  }else if(type==='mid'){
    /* 현대 뉴 슈퍼 에어로시티 — 크롬바 그릴 + 2단 사각 램프 + 블랙 범퍼 */
    rect(-1,1,0,.05,'#0b0e12');
    rect(-1,1,.05,.235,'#22272d');rect(-.995,.995,.218,.240,'rgba(196,204,210,.55)');
    rect(-.24,.24,.075,.185,'#090c10',14);for(let i=0;i<3;i++)rect(-.21,.21,.092+i*.028,.102+i*.028,'rgba(120,135,148,.4)');
    fog(-.58,.13);fog(.58,.13);
    rect(-.245,.245,.40,.675,'#0a0e13',30,'#ccd4da',7);              // 크롬 테두리 그릴
    for(let i=0;i<4;i++){const y=.438+i*.052;rect(-.215,.215,y,y+.022,vgrad(y,y+.022,'#eef2f5','#9aa6af'));}
    emblem(.535,.070,.088);
    for(const s of [-1,1]){
      const x0=s>0?.47:-.85,x1=s>0?.85:-.47;
      rect(x0,x1,.452,.648,'#cfd6dc',12);rect(x0+s*(s>0?.022:-.022),x1-(s>0?.022:-.022),.470,.630,'#161c22',8);
      rect(x0+(s>0?.04:-.04),x1-(s>0?.04:-.04),.548,.618,vgrad(.548,.618,'#fbfdff','#c3d6e6'),4);
      rect(x0+(s>0?.04:-.04),x1-(s>0?.04:-.04),.480,.536,vgrad(.480,.536,'#f6fbff','#bfd4e4'),4);
      eRect(x0+(s>0?.04:-.04),x1-(s>0?.04:-.04),.548,.618,4,'#fff2d4');
      eRect(x0+(s>0?.04:-.04),x1-(s>0?.04:-.04),.480,.536,4,'#fff2d4');emClear();
      rect(s*.85,s*.925,.465,.625,s>0?'rgba(255,170,30,.92)':'rgba(255,170,30,.92)',5);
    }
    rect(-.995,.995,.945,.985,'rgba(0,0,0,.20)');
  }else if(type==='mini'){
    /* 현대 카운티 — 숏노즈 원박스, 작은 크롬 그릴 + 가로 램프 */
    rect(-1,1,0,.052,'#0c1014');rect(-.995,.995,.052,.068,'rgba(196,206,215,.45)');
    rect(-.215,.215,.085,.195,'#090c10',12);for(let i=0;i<3;i++)rect(-.185,.185,.10+i*.026,.11+i*.026,'rgba(120,135,148,.4)');
    fog(-.54,.14);fog(.54,.14);
    rect(-.20,.20,.44,.645,'#0b0f14',22,'#c8d0d6',6);
    for(let i=0;i<3;i++){const y=.48+i*.05;rect(-.17,.17,y,y+.024,vgrad(y,y+.024,'#eef2f5','#9aa6af'));}
    emblem(.565,.060,.075);
    for(const s of [-1,1]){
      const x0=s>0?.40:-.74,x1=s>0?.74:-.40;
      rect(x0,x1,.462,.63,'#cfd6dc',10);rect(x0+s*(s>0?.02:-.02),x1-(s>0?.02:-.02),.478,.614,'#161c22',7);
      rect(x0+(s>0?.035:-.035),x1-(s>0?.035:-.035),.494,.600,vgrad(.494,.600,'#fbfdff','#c7d8e6'),5);
      eRect(x0+(s>0?.035:-.035),x1-(s>0?.035:-.035),.494,.600,5,'#fff2d4');emClear();
      rect(s*.78,s*.87,.478,.612,'rgba(255,170,30,.92)',4);
    }
    rect(-.995,.995,.945,.985,'rgba(0,0,0,.20)');
  }else{
    /* 현대 유니버스 — 유선형 보디컬러 마스크 + 크롬 그릴 + 스위프 램프 + 대형 범퍼 */
    rect(-1,1,0,.04,'#07090d');
    rect(-1,1,.04,.232,'#10151d');rect(-.995,.995,.212,.232,'rgba(200,208,214,.55)');
    rect(-.36,.36,.052,.135,'#05080c',12);for(let i=0;i<3;i++)rect(-.32,.32,.068+i*.022,.077+i*.022,'rgba(120,135,148,.35)');
    fog(-.63,.128);fog(.63,.128);
    rect(-.295,.295,.335,.625,'#090c11',26,'#cdd5db',7);
    for(let i=0;i<3;i++){const y=.372+i*.072;rect(-.255,.255,y,y+.03,vgrad(y,y+.03,'#f2f5f8','#95a2ac'));}
    emblem(.50,.068,.082);
    for(const s of [-1,1]){
      const P=[[s*.40,.462],[s*.60,.474],[s*.88,.535],[s*.88,.632],[s*.56,.632],[s*.40,.545]];
      poly([[s*.39,.455],[s*.60,.466],[s*.895,.530],[s*.895,.640],[s*.555,.640],[s*.39,.552]],'#cdd5db');
      poly(P,vgrad(.46,.63,'#f8fcff','#b9d2e6'),'#7fa1bd',3);
      ell(s*.55,.572,.050,.036,'#2f3f4c');ell(s*.55,.572,.037,.026,'#f0f7fc');
      ell(s*.72,.598,.046,.030,'#2f3f4c');ell(s*.72,.598,.034,.022,'#f0f7fc');
      ePoly(P,'#fff1d0');eEll(s*.55,.572,.036,.025,'#fff6e0');eEll(s*.72,.598,.032,.021,'#fff6e0');emClear();
      poly([[s*.40,.474],[s*.88,.560],[s*.88,.575],[s*.40,.487]],'#d9f0ff');ePoly([[s*.40,.474],[s*.88,.560],[s*.88,.575],[s*.40,.487]],'#cfeaff');emClear();
    }
    rect(-.995,.995,.94,.985,'rgba(0,0,0,.24)');
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const emi=new T.CanvasTexture(ce);emi.colorSpace=T.SRGBColorSpace;emi.anisotropy=8;
  return {map,emi};
}

export function makeBus(scene,route,typeId='low'){
  const bt=busTypeById(typeId),L=bt.len,W=bt.width,H=bt.height,FY=bt.floor,front=L/2,back=-L/2,hw=W/2;
  const g=new T.Group();scene.add(g);
  const livery=LV[bt.livery]||LV.trunk;
  const isLow=bt.id==='low',isMid=bt.id==='mid',isMini=bt.id==='mini',isExp=bt.id==='express';
  const bodyColor=isExp?0x242c40:route.color;
  const body=paint(bodyColor,.28,.72,.24);
  const roofCol=isExp?0x1d2434:bodyColor;
  const roofM=paint(roofCol,.42,.42,.16);
  const roofDS=new T.MeshStandardMaterial({color:roofCol,roughness:.42,metalness:.18});
  const trim=mat(isExp?0x0d1116:0x141a20,{roughness:.5,metalness:.2});
  const bumperM=mat(isExp?0x1a2131:0x181e24,{roughness:.5,metalness:.28});
  const stripeM=mat(livery.stripe,{roughness:.35,metalness:.3});
  // Visual wheel radius only; retain existing driving geometry and animation.
  const wr=.40+bt.len*.006;
  const winY=FY+Math.min(1.72,(H-FY)*.60),winH=Math.min(.95,(H-FY)*.30);
  const sill=winY-winH/2,wtop=winY+winH/2;
  const bottom=isExp?.40:isMini?.34:.30;
  const fz=front-1.30,rz=isMini?back+2.6:-1.05;
  const ovF={mini:1.30,mid:2.0,low:2.25,express:2.6}[bt.id],ovR={mini:1.50,mid:2.2,low:2.6,express:2.9}[bt.id];
  const axleF=front-ovF,axleR=axleF-bt.wheelbase;
  const pB=isExp?8.0:isMini?8.0:isLow?10.0:9.0;
  const pRoof=4.0;

  /* ---------- 2026-12-23 v3: 실물 사진 기반 곡면 전면 캡 ---------- */
  const FS=busFrontSpec(bt),hole=FS.hole,K=BUS_FRONT_KEY[bt.id];
  const dC=FS.dC,lean=FS.lean,planP=FS.planP;
  const zShoulder=front-dC;
  const zPlan=x=>front-dC*Math.pow(Math.abs(x)/hw,planP);
  const leanY=y=>lean*Math.pow(Math.min(1,Math.max(0,(y-bottom)/(H-bottom))),1.45);
  const zAt=(x,y)=>zPlan(x)-leanY(y)*(1-Math.pow(Math.abs(x)/hw,planP));
  const lowCy=(bottom+sill)/2,lowHy=(sill-bottom)/2,roofCy=(wtop+H)/2,roofHy=(H-wtop)/2;
  const yBot=x=>{const q=Math.min(1,Math.abs(x)/hw);return lowCy-lowHy*Math.pow(Math.max(0,1-Math.pow(q,pB)),1/pB);};
  const yTop=x=>{const q=Math.min(1,Math.abs(x)/hw);return roofCy+roofHy*Math.pow(Math.max(0,1-Math.pow(q,pRoof)),1/pRoof);};

  /* ======================= 차체 셸 ======================= */
  // 1) 하부 차체 — 뒤→앞(앞 코너 랩 zShoulder) 매끈한 로프트
  const lowerBackSecs=[
    {z:back,hw:hw*.955,yb:bottom+.10,yt:sill-.16,p:pB},
    {z:back+.16,hw:hw*.995,yb:bottom+.02,yt:sill-.02,p:pB},
    {z:back+.55,hw:hw,yb:bottom,yt:sill,p:pB},
    {z:back+L*.30,hw:hw,yb:bottom,yt:sill,p:pB},
    {z:Math.max(back+L*.30+.1,zShoulder-.70),hw:hw,yb:bottom,yt:sill,p:pB},
    {z:zShoulder-.004,hw:hw,yb:bottom,yt:sill,p:pB},
  ];
  // Real wheel/door openings in the painted shell, not black discs pasted on it.
  const wheelCut=wr+.055, sideDoorWidths=[1.05,1.15];
  const shellCut=(x,y,z)=>Math.abs(x)>hw*.64&&(
    [axleF,axleR].some(a=>Math.abs(z-a)<wheelCut&&y<wr+Math.sqrt(Math.max(0,wheelCut*wheelCut-(z-a)**2)))||
    (x<0&&y>FY-.10&&[fz,rz].some((d,i)=>Math.abs(z-d)<sideDoorWidths[i]/2+.015)));
  const dense=[];
  for(let i=0;i<lowerBackSecs.length-1;i++){
    const a=lowerBackSecs[i],b=lowerBackSecs[i+1],n=Math.max(1,Math.ceil((b.z-a.z)/.055));
    for(let j=0;j<n;j++){const t=j/n,o={};for(const k of ['z','hw','yb','yt','p'])o[k]=a[k]+(b[k]-a[k])*t;dense.push(o);}
  }
  dense.push(lowerBackSecs.at(-1));
  g.add(new T.Mesh(loftGeometry(dense,64,{openTop:.93,cut:shellCut}),body));
  // 2) 루프 — 앞 단면은 전면 캡 상단 실루엣과 일치
  const roofSecs=[
    {z:back+.02,hw:hw*.90,yb:wtop+.02,yt:H-.09,p:pB},
    {z:back+.22,hw:hw*.985,yb:wtop,yt:H-.02,p:pB},
    {z:back+L*.28,hw:hw,yb:wtop,yt:H,p:pB},
    {z:Math.max(back+L*.28+.1,zShoulder-.55),hw:hw,yb:wtop,yt:H,p:pRoof},
    {z:zShoulder-.004,hw:hw,yb:wtop,yt:H,p:pRoof},
  ];
  g.add(new T.Mesh(loftGeometry(roofSecs,32,{openBot:-.93}),roofDS));
  // 3) 전면 캡 — 정면 사진 비율 그대로의 곡면 셸 (앞유리 개구부 포함)
  const face=busFrontArt(bt,route);
  const frontMat=new T.MeshPhysicalMaterial({map:face.map,emissiveMap:face.emi,emissive:0xffffff,emissiveIntensity:.45,roughness:.26,metalness:isExp?.48:.18,clearcoat:1,clearcoatRoughness:.06,side:T.DoubleSide});
  g.add(new T.Mesh(frontCapGeo({hw,yb:bottom,yt:H,yBot,yTop,zAt,nx:64,ny:56,hole}),frontMat));
  // 4) 루프 앞 바이저 스트립 (캡 상단 ↔ 루프 단면 사이 빈틈 없이)
  {
    const n=44,pos=[],uv=[],idx=[];
    for(let i=0;i<=n;i++){const x=-hw+2*hw*i/n,y=yTop(x),zf=zAt(x,y),zb=zShoulder;
      pos.push(x,y+.002,zf,x,y+.002,zb);uv.push(i/n,0,i/n,1);}
    for(let i=0;i<n;i++){const q=i*2;idx.push(q,q+2,q+1,q+1,q+2,q+3);}
    const vg=new T.BufferGeometry();vg.setAttribute('position',new T.Float32BufferAttribute(pos,3));vg.setAttribute('uv',new T.Float32BufferAttribute(uv,2));vg.setIndex(idx);vg.computeVertexNormals();
    const vm=FS.visor==='black'?new T.MeshPhysicalMaterial({color:0x07090d,roughness:.14,metalness:.5,clearcoat:1,side:T.DoubleSide}):new T.MeshStandardMaterial({color:roofCol,roughness:.42,metalness:.18,side:T.DoubleSide});
    g.add(new T.Mesh(vg,vm));
  }
  // 5) 앞유리 (둥근 사각 곡면, 반투명 틴팅)
  const glassMat=new T.MeshPhysicalMaterial({color:FS.glassTint,roughness:.04,metalness:.5,transparent:true,opacity:FS.glassOp,depthWrite:false,side:T.DoubleSide,clearcoat:1,clearcoatRoughness:.03});
  g.add(new T.Mesh(roundedGlassGeo({cx:hole.cx,cy:hole.cy,hw:hole.hw,hh:hole.hh,r:hole.r,zAt,lift:-.006,nu:26,nv:22}),glassMat));
  // 하늘 반사 오버레이(바깥쪽 앞면만 — 실내 시점에서는 컬링되어 도로 시야를 가리지 않음)
  {
    const reflMat=new T.MeshBasicMaterial({map:glassReflectionTex(0x8fb4d0,isExp?1.25:1),transparent:true,opacity:isExp?.92:.82,depthWrite:false,side:T.FrontSide});
    g.add(new T.Mesh(roundedGlassGeo({cx:hole.cx,cy:hole.cy,hw:hole.hw,hh:hole.hh,r:hole.r,zAt,lift:.004,nu:26,nv:22}),reflMat));
  }
  const gasketM=mat(0x0c1014,{roughness:.62,metalness:.1});

  /* ======================= 전면 3D 디테일 ======================= */
  const tailMat=mat(0xd52a26,{emissive:0xd01812,emissiveIntensity:.75,roughness:.25});
  const sigL=mat(0xffa422,{emissive:0xffa422,emissiveIntensity:0}),sigR=mat(0xffa422,{emissive:0xffa422,emissiveIntensity:0});
  const indM=s=>s>0?sigL:sigR;
  const revMat=mat(0xf0f0e6,{roughness:.3});
  // 3D 엠블럼 (크롬 H)
  {
    const ey=K.emblem.y,ez=zAt(0,ey);
    const eg=new T.Group();eg.position.set(0,ey,ez+.014);g.add(eg);
    const rt=new T.Mesh(new T.TorusGeometry(K.emblem.rx,.011,8,24),chromeM);rt.scale.set(1.0,K.emblem.ry/K.emblem.rx,1);eg.add(rt);
    const h1=new T.Mesh(new T.BoxGeometry(K.emblem.rx*.92,.013,.012),chromeM);h1.position.z=.006;eg.add(h1);
    for(const sx of [-1,1]){const v=new T.Mesh(new T.BoxGeometry(.013,K.emblem.ry*.72,.012),chromeM);v.position.set(sx*K.emblem.rx*.40,0,.006);eg.add(v);}
  }
  // 방향지시등 3D 렌즈 (점멸 재질)
  for(const sgn of [-1,1]){
    let x0,x1,y0,y1;
    if(isLow){x0=sgn*.86-.062;x1=sgn*.86+.062;y0=.615-.050;y1=.615+.050;}
    else if(isMid){x0=Math.min(sgn*.94,sgn*1.13);x1=Math.max(sgn*.94,sgn*1.13);y0=1.26;y1=1.42;}
    else if(isMini){x0=Math.min(sgn*.90,sgn*.99);x1=Math.max(sgn*.90,sgn*.99);y0=1.04;y1=1.31;}
    else{x0=Math.min(sgn*.96,sgn*1.17);x1=Math.max(sgn*.96,sgn*1.17);y0=1.29;y1=1.45;}
    const lm=isLow?new T.CircleGeometry(.062,20):capPatch({x0,x1,y0,y1,zAt,nx:3,ny:4,lift:.010});
    const lens=new T.Mesh(lm,sgn>0?sigL:sigR);
    if(isLow){lens.position.set(sgn*.86,.615,zAt(sgn*.86,.615)+.010);}
    g.add(lens);
  }
  // Real recessed headlamp projectors with chrome bezels (paint artwork remains underneath).
  const lensMat=new T.MeshPhysicalMaterial({color:0xdce9f3,metalness:.38,roughness:.12,clearcoat:1,emissive:0xc3d3e2,emissiveIntensity:.18});
  const projectors=isLow?[[.88,.82,.077,.077]]:isMid?[[.80,1.10,.063,.069],[.985,1.20,.05,.058]]:isMini?[[.75,1.10,.058,.070],[.92,1.16,.034,.05]]:[[.88,1.09,.058,.064],[1.05,1.20,.048,.056]];
  for(const sd of [-1,1])for(const [cx,cy,rx,ry] of projectors){
    const x=sd*cx,zz=zAt(x,cy),slope=(zAt(x+.005,cy)-zAt(x-.005,cy))/.01;
    const holder=new T.Group();holder.position.set(x,cy,zz+.008);holder.rotation.y=-Math.atan(slope);g.add(holder);
    const bezel=new T.Mesh(new T.TorusGeometry(rx+.008,.007,6,20),chromeM);bezel.scale.y=ry/rx;holder.add(bezel);
    const lens=new T.Mesh(new T.SphereGeometry(1,16,8),lensMat);lens.scale.set(rx,ry,.016);holder.add(lens);
  }
  // 번호판 (앞)
  const plateTxt=isExp?'서울74사 9001':isMini?'서울74사 3021':isMid?'서울74사 5511':'서울74사 1021';
  const plateMat=new T.MeshBasicMaterial({map:busPlate(plateTxt)});
  {
    const py=K.plate.y;
    g.add(new T.Mesh(capPatch({x0:-.26,x1:.26,y0:py-.074,y1:py+.074,zAt,nx:4,ny:2,lift:.022}),plateMat));
  }
  // LED 행선판 — 저상·고속은 유리 안쪽(상단), 중형·소형은 헤더 하우징에
  const destTex=destLed(route.no,route.name,isExp?'#ffd27a':'#ffc23a',isExp?'우등고속':isMini?'마을버스':'간선 · '+bt.fuel);
  {
    const D=FS.dest;
    if(D.behind){
      g.add(new T.Mesh(capPatch({x0:D.x0-.05,x1:D.x1+.05,y0:D.y0-.035,y1:D.y1+.035,zAt,nx:14,ny:4,lift:.010}),new T.MeshBasicMaterial({color:0x05070a})));
      g.add(new T.Mesh(capPatch({x0:D.x0,x1:D.x1,y0:D.y0,y1:D.y1,zAt,nx:14,ny:4,lift:.014}),new T.MeshBasicMaterial({map:destTex})));
    }else{
      g.add(new T.Mesh(capPatch({x0:D.x0-.06,x1:D.x1+.06,y0:D.y0-.035,y1:D.y1+.035,zAt,nx:16,ny:4,lift:.010}),gasketM));
      g.add(new T.Mesh(capPatch({x0:D.x0,x1:D.x1,y0:D.y0,y1:D.y1,zAt,nx:14,ny:4,lift:.016}),new T.MeshBasicMaterial({map:destTex})));
    }
  }
  // 와이퍼 — 앞유리 하단에 나란히 파킹
  const wiperM=new T.MeshStandardMaterial({color:0x0e1216,roughness:.6,metalness:.2,side:T.DoubleSide});
  const wStrand=(x0,y0,x1,y1,w,lift,n=10)=>{
    const pos=[],idx=[];
    for(let i=0;i<=n;i++){const t=i/n,x=x0+(x1-x0)*t,y=y0+(y1-y0)*t,dx=x1-x0,dy=y1-y0,l=Math.hypot(dx,dy)||1,nx=-dy/l*w/2,ny=dx/l*w/2;
      pos.push(x-nx,y-ny,zAt(x,y)+lift,x+nx,y+ny,zAt(x,y)+lift);}
    for(let i=0;i<n;i++){const q=i*2;idx.push(q,q+2,q+1,q+1,q+2,q+3);}
    const gg=new T.BufferGeometry();gg.setAttribute('position',new T.Float32BufferAttribute(pos,3));gg.setIndex(idx);gg.computeVertexNormals();
    return new T.Mesh(gg,wiperM);
  };
  {
    const hy=hole.cy-hole.hh,wm=isMini?.80:.96;
    for(const sgn of [-1,1]){
      const bx=sgn*wm*.5,by=hy+.115;
      const hub=new T.Mesh(new T.CylinderGeometry(.030,.035,.03,12),blackTrim);hub.position.set(sgn*wm*.92,hy+.035,zAt(sgn*wm*.92,hy+.035)+.012);hub.rotation.x=Math.PI/2;g.add(hub);
      g.add(wStrand(sgn*wm*.92,hy+.035,sgn*wm*.5,by,.024,.016));                        // 암
      g.add(wStrand(sgn*wm*.98,by-.01,sgn*.05,by+.02,.040,.022));                        // 블레이드
      g.add(wStrand(sgn*wm*.98,by-.01,sgn*.05,by+.02,.014,.032));
    }
  }
  // 사이드미러 (차종별 실차 스타일 암 + 하우징)
  const mirrorMat=new T.MeshStandardMaterial({color:0xcfe2ee,metalness:1,roughness:.03});
  const mirrorShell=mat(0x10151b,{roughness:.45,metalness:.3});
  for(const sgn of [-1,1]){
    const my=wtop+.06,mx=sgn*(hw+.26),mz=front-.40;
    const ay=isExp?H-.30:wtop+.44,az=front-.30;
    beam(g,sgn*hw*.90,ay,az,mx,my+.17,mz+.05,.036,.036,isExp?glossBlack:blackTrim);
    beam(g,sgn*hw*.985,wtop-.10,front-.40,mx,my-.12,mz+.05,.030,.030,blackTrim);
    rbox(g,.17,.45,.10,mx,my,mz,mirrorShell,.05,.02);
    const mg=new T.Mesh(new T.PlaneGeometry(.13,.39),mirrorMat);mg.position.set(mx,my,mz-.052);mg.rotation.y=Math.PI;g.add(mg);
    rbox(g,.12,.14,.09,mx,my-.36,mz+.01,mirrorShell,.035,.015);
    const cg=new T.Mesh(new T.CircleGeometry(.042,14),mirrorMat);cg.position.set(mx,my-.36,mz-.036);cg.rotation.y=Math.PI;cg.scale.set(1.1,1.2,1);g.add(cg);
  }

  /* ======================= 옆면 창문·기둥 ======================= */
  const doorsZ=[fz,rz],doorHalf=[.56,.62];
  // Each real bus family has different window module spacing.
  const moduleLen=isMini?1.23:isExp?1.72:isLow?1.59:1.38;
  const pillarZ=[];for(let z=back+.38+moduleLen;z<zShoulder-.38;z+=moduleLen)pillarZ.push(z);
  const bays=[];let prev=back+.25;
  for(const pz of pillarZ){bays.push([prev,pz]);prev=pz;}
  bays.push([prev,zShoulder-.08]);
  const rightBays=bays.flatMap(([z0,z1])=>{
    let segments=[[z0,z1]];
    for(const [d,h] of [[fz,.56],[rz,.61]])segments=segments.flatMap(([a,b])=>b<=d-h||a>=d+h?[[a,b]]:[[a,Math.min(b,d-h)],[Math.max(a,d+h),b]].filter(([u,v])=>v-u>.14));
    return segments;
  });
  const sideGlassLeaf=new T.MeshStandardMaterial({color:0xa8d0e2,transparent:true,opacity:.30,roughness:.05,metalness:.2,depthWrite:false,side:T.DoubleSide});
  for(const s of [-1,1]){
    for(const pz of pillarZ){
      if(s===-1&&(Math.abs(pz-fz)<.72||Math.abs(pz-rz)<.78))continue;
      box(g,.07,wtop-sill+.06,.085,s*(hw-.025),(sill+wtop)/2,pz,isExp?glossBlack:trim);
      box(g,.085,.05,.10,s*(hw-.01),sill+.005,pz,chromeM);
    }
    for(const [z0,z1] of (s<0?rightBays:bays)){
      const zc=(z0+z1)/2,wz=Math.max(.1,z1-z0-.07);
      const pane=new T.Mesh(new T.PlaneGeometry(wz,Math.max(.1,wtop-sill-.07)),sideGlassLeaf);
      pane.position.set(s*(hw-.035),(sill+wtop)/2,zc);pane.rotation.y=s>0?Math.PI/2:-Math.PI/2;g.add(pane);
      box(g,.05,.045,wz,s*(hw-.018),wtop-.028,zc,isExp?glossBlack:trim);
      box(g,.05,.045,wz,s*(hw-.018),sill+.028,zc,isExp?chromeM:trim);
      if(isMid||isMini){box(g,.035,.026,wz*.90,s*(hw-.014),wtop-.25,zc,trim);}
      if(isLow){box(g,.023,.016,wz*.80,s*(hw-.014),wtop-.15,zc,blackTrim);}
      if(isExp){box(g,.030,.027,wz,s*(hw-.017),wtop-.08,zc,glossBlack);}

    }
    // 앞 코너 포스트 (캡과 사이드 창을 잇는 A필러)
    box(g,.085,wtop-sill+.10,.14,s*(hw-.030),(sill+wtop)/2,zShoulder-.075,isExp?glossBlack:trim);
    // 측면 하부 도색 데칼
    const art=busSideArt({type:bt.id,color:bodyColor,stripe:'#'+livery.stripe.toString(16).padStart(6,'0'),no:route.no,name:route.name,model:bt.modelEn,front,back,L,flip:s<0,doorZs:[fz,rz],express:isExp,axles:[axleF,axleR],wheelR:wheelCut,wheelY:wr,bandBottom:bottom+.03,bandH:sill-bottom-.06,floor:FY});
    const bandH=sill-bottom-.06;
    const sideDecal=new T.Mesh(new T.PlaneGeometry(L,bandH),new T.MeshBasicMaterial({map:art,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
    sideDecal.position.set(s*(hw+.006),bottom+.03+bandH/2,0);sideDecal.rotation.y=s>0?Math.PI/2:-Math.PI/2;g.add(sideDecal);
    // 서울 간선·지선 공식 도색: 창 상단 흰색 밴드 (지붕 라인까지)
    if(isLow||isMid){
      const bl=zShoulder-back-.55;
      box(g,.035,.18,bl,s*(hw+.008),wtop+.12,(back+zShoulder)/2-.1,stripeM);
      box(g,.20,.02,bl*.92,s*(hw-.13),H+.005,(back+zShoulder)/2-.1,stripeM);
    }
    // 하부 스커트 몰딩
    // Skirt segments stop at the actual wheel apertures and doorway.
    let skirts=[[back+.14,front-.14]];
    for(const [a,r] of [...[axleF,axleR].map(z=>[z,wheelCut]),...(s<0?[[fz,.54],[rz,.59]]:[])])
      skirts=skirts.flatMap(([u,v])=>v<=a-r||u>=a+r?[[u,v]]:[[u,Math.min(v,a-r)],[Math.max(u,a+r),v]].filter(([m,n])=>n-m>.06));
    for(const [a,b] of skirts)box(g,.045,.065,b-a,s*(hw-.005),bottom+.05,(a+b)/2,isExp?bumperM:blackTrim);
    // 사이드 마커 램프
    for(const z of [front-1.0,back+.8])box(g,.04,.06,.14,s*(hw+.01),bottom+.22,z,mat(0xffa422,{emissive:0xff9a12,emissiveIntensity:.4}));
    // 휠 아치
    for(const az of [axleF,axleR]){
      const arch=new T.Mesh(new T.TorusGeometry(wr+.045,.028,6,22,Math.PI),trim);
      arch.position.set(s*(hw+.008),wr,az);arch.rotation.y=Math.PI/2;g.add(arch);
      // Recessed wheel-well backing, behind tire/rim instead of hiding them.
      const well=new T.Mesh(new T.CircleGeometry(wr+.040,24),mat(0x111417,{roughness:.95}));
      well.position.set(s*(hw-.34),wr,az);well.rotation.y=s>0?Math.PI/2:-Math.PI/2;g.add(well);
    }
  }

  /* ======================= 후면부 ======================= */
  const zr=back-.045;
  const rearTop=wtop-(isExp?.10:.025), rearBottom=sill+(isExp?.12:.035);
  const rearWidth=hw-(isMini?.19:isExp?.25:.16);
  const rearG=glassCurve(rearWidth,rearTop,back-.047,-.025,rearBottom,back-.035,-.018,glassMat,20);
  g.add(rearG);
  // Rear glass perimeter and painted pillars: unlike the old single floating pane.
  for(const yy of [rearTop,rearBottom])box(g,rearWidth*2+.10,.07,.09,0,yy,back-.025,blackTrim);
  for(const sd of [-1,1])box(g,.14,rearTop-rearBottom+.08,.10,sd*(rearWidth+.075),(rearTop+rearBottom)/2,back+.006,body);
  if(isLow||isMid){
    const vy=sill-.40;
    for(let i=0;i<8;i++)box(g,isLow?1.23:1.55,.025,.035,0,vy-i*.042,back-.067,blackTrim);
  }
  if(isMini){box(g,W*.70,.035,.026,0,rearBottom-.10,back-.065,chromeM);}
  if(isExp){box(g,W*.78,.038,.026,0,rearBottom-.10,back-.072,chromeM);}

  for(const s of [-1,1])beam(g,s*(hw-.12),sill+.03,back-.01,s*(hw-.13),wtop-.01,back-.03,.09,.10,trim);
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
      const x=s*(hw-(isMini?.19:.23)),y=bottom+(sill-bottom)*.60;
      if(isLow){
        rbox(g,.24,.69,.075,x,y,zr,glossBlack,.055,.012);
        for(let k=0;k<4;k++)rbox(g,.16,.115,.035,x,y+.24-k*.16,zr-.055,[tailMat,tailMat,indM(s),revMat][k],.045,.008);
      }else if(isMid){
        rbox(g,.22,.57,.07,x,y,zr,blackTrim,.035,.01);
        for(let k=0;k<3;k++)rbox(g,.17,.14,.03,x,y+.18-k*.18,zr-.05,[indM(s),tailMat,revMat][k],.022,.006);
      }else{
        rbox(g,.17,.44,.07,x,y,zr,blackTrim,.035,.01);
        for(let k=0;k<3;k++)rbox(g,.13,.11,.03,x,y+.13-k*.13,zr-.05,[indM(s),tailMat,revMat][k],.018,.006);
      }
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
  const badge=new T.Mesh(new T.PlaneGeometry(1.0,.13),new T.MeshBasicMaterial({map:canvasTex(512,64,(a,w,h)=>{a.clearRect(0,0,w,h);a.fillStyle='#dfe7ee';a.font=`italic 900 46px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';a.fillText(bt.modelEn,w/2,h/2,w-10);}),transparent:true}));
  badge.position.set(0,sill-.31,back-.07);badge.rotation.y=Math.PI;g.add(badge);

  /* ======================= 루프 장비 ======================= */
  const roofEq=(zc,len,wd,he,col=0xe3e7e4)=>{
    const rg=new T.Mesh(loftGeometry([
      {z:zc-len/2,hw:wd*.40,yb:H-.01,yt:H+he*.55,p:3.2},
      {z:zc-len/2+.14,hw:wd*.50,yb:H-.01,yt:H+he*.92,p:3.6},
      {z:zc+len/2-.14,hw:wd*.50,yb:H-.01,yt:H+he*.92,p:3.6},
      {z:zc+len/2,hw:wd*.40,yb:H-.01,yt:H+he*.55,p:3.2},
    ],18),mat(col,{roughness:.5,metalness:.15}));g.add(rg);
    for(let i=-1;i<=1;i++)box(g,wd*.80,.02,.05,0,H+he*.93,zc+i*len*.22,mat(0x8d959c,{roughness:.6}));
  };
  if(isLow){
    roofEq(-.6,5.2,W*.68,.17,0xe9ece8);
    roofEq(-3.55,1.35,W*.72,.30,0xdfe3e0);
    roofEq(3.05,.9,.62,.055,0xcfd5d2);
  }else if(isMid){
    roofEq(-.55,4.4,W*.60,.30,0xdde1de);
    for(const z of [-2.1,-.55,1.0])box(g,W*.61,.35,.06,0,H+.15,z,mat(0x6f7a83,{roughness:.5}));
    roofEq(-3.35,1.25,W*.68,.24,0xdfe3e0);
    roofEq(2.7,.85,.6,.05,0xcfd5d2);
  }else if(isMini){
    roofEq(-.2,1.9,W*.70,.28,0xe4e8e4);
    roofEq(2.35,.8,.56,.05,0xcfd5d2);
  }else{
    roofEq(-1.9,2.4,W*.70,.28,0xd9dee0);
    roofEq(1.9,.9,.6,.06,0xbfc6ca);
    box(g,W*.92,.07,.44,0,H-.06,back+.08,body);
    for(const s of [-1,1])box(g,.07,.26,.5,s*(hw*.86),H-.15,back+.10,body);
    box(g,W*.86,.03,.05,0,H-.02,back-.14,glossBlack);
  }
  box(g,.04,.36,.04,hw*.2,H+.16,isExp?back+.4:back+.45,blackTrim);

  /* ======================= 바퀴 (steerGroup → spinGroup) ======================= */
  const wheels=[];
  const tireGeo=new T.LatheGeometry([[wr*.58,-.16],[wr*.86,-.16],[wr*.985,-.115],[wr,0],[wr*.985,.115],[wr*.86,.16],[wr*.58,.16]].map(p=>new T.Vector2(p[0],p[1])),20);
  tireGeo.rotateZ(Math.PI/2);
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
    const faceSign=Math.sign(x),rimFace=faceSign*.139;
    const rimRing=new T.Mesh(new T.TorusGeometry(wr*.59,.018,8,32),alloyM);rimRing.rotation.y=Math.PI/2;rimRing.position.x=rimFace;spin.add(rimRing);
    const holes=isMini?6:10;
    const pg=new T.InstancedMesh(new T.CircleGeometry(wr*.067,12),darkM,holes);
    const bolts=new T.InstancedMesh(new T.CylinderGeometry(.018,.018,.023,6),steelM,holes);
    const wo=new T.Object3D();
    for(let i=0;i<holes;i++){
      const a=i*Math.PI*2/holes;
      wo.rotation.set(0,faceSign*Math.PI/2,0);wo.position.set(rimFace,Math.cos(a)*wr*.43,Math.sin(a)*wr*.43);wo.updateMatrix();pg.setMatrixAt(i,wo.matrix);
      wo.rotation.set(0,0,Math.PI/2);wo.position.set(rimFace+faceSign*.011,Math.cos(a)*wr*.24,Math.sin(a)*wr*.24);wo.updateMatrix();bolts.setMatrixAt(i,wo.matrix);
    }
    spin.add(pg,bolts);
    wheels.push({steer,spin,x,z,front:frontWheel,r:wr});
    return steer;
  }
  for(const s of [-1,1]){addWheel(s*(hw-.142),axleF,true);addWheel(s*(hw-.142),axleR,false);}
  for(const s of [-1,1])for(const az of [axleF,axleR])box(g,.05,.24,.30,s*(hw-.055),bottom-.015,az-wr-.02,blackTrim);

  /* ======================= 출입문 ======================= */
  function door(z,width=1.05){
    const d=new T.Group();d.position.set(-hw-.018,FY-.04,z);g.add(d);
    // Door reveal only; no opaque plate across an opening door.
    for(const q of [-1,1])box(g,.12,wtop-FY+.12,.055,-hw+.06,(FY+wtop)/2+.02,z+q*(width/2+.028),blackTrim);
    for(const zz of [z-width/2-.05,z+width/2+.05])box(g,.06,wtop-FY+.18,.055,-hw-.008,(FY+wtop)/2+.04,zz,trim);
    box(g,.06,.07,width+.16,-hw-.008,wtop+.075,z,trim);
    const leaves=[];
    const leafH=wtop+.06-(FY-.10),frameM=isExp?trim:mat(0x181f26,{roughness:.45,metalness:.35});
    for(const sign of [-1,1]){
      const pivot=new T.Group();pivot.position.set(0,0,sign*(width/2-.015));d.add(pivot);
      const lz=-sign*width/4;
      box(pivot,.055,leafH,.06,0,leafH/2,lz-sign*(width/4-.035),frameM);
      box(pivot,.055,leafH,.055,0,leafH/2,-sign*.03,frameM);
      box(pivot,.055,.16,width/2,-0, .06,lz,frameM);
      box(pivot,.055,.07,width/2,0,leafH-.04,lz,frameM);
      box(pivot,.06,.055,width/2,0,leafH*.60,lz,frameM);
      const lowerPanel=isExp?.53:isMini?.40:isMid?.37:.20;
      const glassBottom=leafH*lowerPanel+.06,glassTop=leafH-.075;
      const gl=new T.Mesh(new T.BoxGeometry(.021,glassTop-glassBottom,width/2-.10),sideGlassLeaf);gl.position.set(0,(glassTop+glassBottom)/2,lz);pivot.add(gl);
      box(pivot,.05,leafH*lowerPanel-.07,width/2-.09,0,leafH*lowerPanel/2+.01,lz,body);
      box(pivot,.055,.05,width/2-.07,0,leafH*.42,lz,stripeM);
      box(pivot,.062,leafH*.55,.022,0,leafH*.52,lz-sign*(width/4-.075),mat(0xf2c230,{roughness:.5}));
      box(pivot,.07,.28,.03,0,leafH*.52,lz+sign*.02,steelM);
      leaves.push({pivot,sign});
    }
    box(g,.50,.07,width+.02,-hw+.25,FY-.075,z,mat(0x2a323a,{roughness:.9}));
    box(g,.06,.05,width+.02,-hw+.015,FY-.03,z,mat(0xe8c33a));
    box(g,.035,.035,width+.06,-hw-.01,FY+.025,z,mat(0xe8c33a));
    const pa=cyl(g,.042,.042,.95,-hw+.18,FY+1.62,z,steelM,8);pa.rotation.z=.5;
    box(g,.11,.14,.11,-hw+.18,FY+2.07,z,blackTrim);
    return leaves;
  }
  const doors=[door(fz,1.05),door(rz,1.15)];

  /* ======================= 운전석·대시보드 (2026-12-23 v3 — 계기판 낮고 작게, 넓은 도로 시야) ======================= */
  const dashZ=front-.86;
  const dashTop=FY+Math.min(1.0,(H-FY)*.40);
  const ceilY=wtop+.035;
  const dashBase=isExp?0x1d1a18:isLow?0x1a2027:isMini?0x1c2026:0x1d232a;
  const dashM=mat(dashBase,{roughness:.62});
  const dashSoft=mat(isExp?0x2b2521:0x252d36,{roughness:.85});
  const dashDark=mat(0x0f1419,{roughness:.9});
  const dashAccent=isExp?mat(0x5c452f,{roughness:.35,metalness:.2}):mat(0x2c3946,{roughness:.4,metalness:.45});
  const DRVX=.55;
  // 1) 상판 패드 + 낮은 카울
  rbox(g,W-.16,.09,.92,0,dashTop-.035,dashZ+.06,dashSoft,.06,.03);
  rbox(g,W-.20,.07,.28,0,dashTop+.020,dashZ+.42,dashSoft,.05,.025).rotation.x=.22;
  rbox(g,W-.20,.05,.22,0,dashTop+.052,dashZ+.28,dashAccent,.02,.012);
  // 2) 하부 대시 셸
  rbox(g,W-.24,.42,.32,0,dashTop-.26,dashZ+.02,dashM,.07,.035);
  // 1b) 카울 상판 — 대시 앞단에서 앞유리 하단(캡)까지 빈틈 없이 연결
  {
    const yb=hole.cy-hole.hh+.012, zf=front-.40, xw=hw-.16, n=10, pos=[], idx=[];
    for(let i=0;i<=n;i++){const x=-xw+2*xw*i/n;pos.push(x,dashTop+.036,zf, x,yb,zAt(x,yb)+.006);}
    for(let i=0;i<n;i++){const q=i*2;idx.push(q,q+1,q+2,q+1,q+3,q+2);}
    const dg=new T.BufferGeometry();dg.setAttribute('position',new T.Float32BufferAttribute(pos,3));dg.setIndex(idx);dg.computeVertexNormals();
    g.add(new T.Mesh(dg,new T.MeshStandardMaterial({color:isExp?0x1c1815:0x14181d,roughness:.9,side:T.DoubleSide})));
  }
  rbox(g,W-.30,.26,.22,0,dashTop-.58,dashZ+.06,dashDark,.06,.03);
  // 3) 디지털 클러스터 — 작고 낮게(상단이 운전자 시선 아래), 후드는 얇게
  const clW=isMini?.50:.58,clH=clW*320/768,clY=dashTop+.14,clZ=dashZ-.24;
  rbox(g,clW+.07,clH+.05,.16,DRVX,clY-.005,clZ+.085,dashM,.05,.025);
  rbox(g,clW+.10,.024,.15,DRVX,clY+clH/2+.038,clZ+.055,dashSoft,.02,.01).rotation.x=-.10;
  rbox(g,.04,clH+.04,.15,DRVX-clW/2-.045,clY,clZ+.065,dashM,.018,.01);
  rbox(g,.04,clH+.04,.15,DRVX+clW/2+.045,clY,clZ+.065,dashM,.018,.01);
  const dashCv=document.createElement('canvas');dashCv.width=768;dashCv.height=320;
  const dashCtx=dashCv.getContext('2d');
  const dashTex=new T.CanvasTexture(dashCv);dashTex.colorSpace=T.SRGBColorSpace;dashTex.anisotropy=8;
  const clFrame=new T.Mesh(new T.PlaneGeometry(clW+.026,clH+.026),new T.MeshStandardMaterial({color:0x05080b,roughness:.4,metalness:.2}));
  clFrame.position.set(DRVX,clY,clZ+.004);clFrame.rotation.y=Math.PI;g.add(clFrame);
  const clusterMesh=new T.Mesh(new T.PlaneGeometry(clW,clH),new T.MeshBasicMaterial({map:dashTex,transparent:true,alphaTest:.01}));
  clusterMesh.position.set(DRVX,clY,clZ);clusterMesh.rotation.y=Math.PI;g.add(clusterMesh);
  // 5) 센터 콘솔(내비/라디오)
  rbox(g,.44,.26,.10,-.50,dashTop+.09,dashZ-.02,dashM,.05,.025);
  const navTex=canvasTex(320,200,(a,w,h)=>{
    const gr=a.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#0f2338');gr.addColorStop(1,'#0a1626');a.fillStyle=gr;a.fillRect(0,0,w,h);
    a.fillStyle='#7fd4ff';a.font=`900 28px ${KFONT}`;a.fillText(route.no+' '+route.name,14,36);
    a.strokeStyle='#2f7ec4';a.lineWidth=5;a.beginPath();a.moveTo(20,170);a.bezierCurveTo(90,110,160,150,300,70);a.stroke();
    a.fillStyle='#ffd75a';a.beginPath();a.arc(160,128,9,0,7);a.fill();
    a.fillStyle='#9fc0d8';a.font=`700 16px ${KFONT}`;a.fillText('다음 정류장 · '+route.stops[Math.min(1,route.stops.length-1)].name,14,192);
  });
  const nav=new T.Mesh(new T.PlaneGeometry(.36,.225),new T.MeshBasicMaterial({map:navTex}));
  nav.position.set(-.50,dashTop+.09,dashZ-.074);nav.rotation.y=Math.PI;g.add(nav);
  // 6) 스위치 패널 + 버튼
  rbox(g,.42,.10,.05,-.02,dashTop+.045,dashZ-.365,dashM,.03,.015);
  for(let i=0;i<4;i++){const b=rbox(g,.060,.036,.02,.10+i*.085,dashTop+.045,dashZ-.390,new T.MeshBasicMaterial({color:[0xb9503f,0xc79a3e,0x5f9a7a,0x4a7fa6][i]}),.010,.005);b.rotation.y=Math.PI;}
  // 7) 송풍구·마이크·도어 CCTV
  for(let i=0;i<2;i++){const v=rbox(g,.22,.05,.05,.34-i*.32,dashTop+.035,dashZ+.30,mat(0x1b222a,{roughness:.7}),.024,.012);v.rotation.x=.22;}
  rbox(g,.12,.18,.09,-.90,dashTop+.10,dashZ+.10,darkM,.03,.015);
  beam(g,-.86,dashTop+.10,dashZ+.08,-.90,dashTop+.34,dashZ-.02,.016,.016,blackTrim);
  cyl(g,.028,.02,.10,-.90,dashTop+.39,dashZ-.05,blackTrim,8).rotation.x=Math.PI/2;
  rbox(g,.23,.16,.05,-.24,dashTop+.25,dashZ-.14,blackTrim,.03,.015);
  const cctv=new T.Mesh(new T.PlaneGeometry(.19,.115),lcdM);cctv.position.set(-.24,dashTop+.25,dashZ-.168);cctv.rotation.y=Math.PI;g.add(cctv);
  // 8) 소화기
  cyl(g,.085,.085,.46,-hw+.36,FY+.26,dashZ-.55,mat(0xc4382f,{roughness:.5}),12);
  box(g,.10,.07,.10,-hw+.36,FY+.53,dashZ-.55,blackTrim);
  // 9) 운전석 보호격벽
  if(!isMini){
    const part=new T.Mesh(new T.PlaneGeometry(1.5,1.22),busGlass(0xbfe0ee,.14));part.rotation.y=Math.PI/2;part.position.set(.02,FY+.95,dashZ-.95);part.material.side=T.DoubleSide;part.material.depthWrite=false;g.add(part);
    box(g,.05,1.34,.06,.02,FY+.95,dashZ-.21,blackTrim);box(g,.05,1.34,.06,.02,FY+.95,dashZ-1.69,blackTrim);
    box(g,.06,.055,1.54,.02,FY+1.62,dashZ-.95,blackTrim);
  }
  // 10) 조향 컬럼·스토크·스티어링 휠
  const wcY=dashTop-.07,wcZ=front-1.36,wTilt=isExp?.30:.36;
  const rod=(ax,ay,az,bx,by,bz,r,m,seg=12)=>{const dx=bx-ax,dy=by-ay,dz=bz-az,len=Math.hypot(dx,dy,dz)||.001;
    const o=new T.Mesh(new T.CylinderGeometry(r,r,len,seg),m);o.position.set((ax+bx)/2,(ay+by)/2,(az+bz)/2);
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx/len,dy/len,dz/len));g.add(o);return o;};
  const axX=0,axY=Math.sin(wTilt),axZ=-Math.cos(wTilt);
  rod(DRVX,wcY-axY*.10,wcZ-axZ*.10,DRVX,dashTop-.16,dashZ-.24,.046,darkM,14);
  rbox(g,.18,.12,.09,DRVX,dashTop-.15,dashZ-.30,dashM,.035,.018);
  const steering=new T.Group();steering.position.set(DRVX,wcY,wcZ);steering.rotation.x=-wTilt;g.add(steering);
  const rimM=mat(0x14181d,{roughness:.82,metalness:.08});
  steering.add(new T.Mesh(new T.TorusGeometry(.21,.032,12,40),rimM));
  const hubOut=new T.Mesh(new T.CylinderGeometry(.092,.085,.07,22),mat(0x1b2229,{roughness:.5,metalness:.3}));hubOut.rotation.x=Math.PI/2;hubOut.position.z=-.01;steering.add(hubOut);
  const hubCap=new T.Mesh(new T.CylinderGeometry(.060,.068,.03,22),mat(0x222a32,{roughness:.45,metalness:.35}));hubCap.rotation.x=Math.PI/2;hubCap.position.z=.03;steering.add(hubCap);
  const emb=new T.Mesh(new T.CircleGeometry(.034,18),chromeM);emb.position.z=.046;emb.scale.set(1.35,1,1);steering.add(emb);
  for(const sgn of [-1,1]){const sp=rbox(steering,.15,.044,.026,sgn*.110,-.018,.004,mat(0x1c232b,{roughness:.6,metalness:.25}),.02,.01);sp.rotation.z=sgn*.16;}
  rbox(steering,.05,.14,.026,0,-.108,.004,mat(0x1c232b,{roughness:.6,metalness:.25}),.018,.008);
  const stalkM=mat(0x12171c,{roughness:.6,metalness:.25});
  rod(DRVX-.03,wcY-.03,wcZ+.14,DRVX-.24,wcY-.07,wcZ+.09,.015,stalkM,8);
  rod(DRVX+.03,wcY-.05,wcZ+.14,DRVX+.26,wcY-.10,wcZ+.11,.015,stalkM,8);
  for(const sx of [-1,1]){const cap=new T.Mesh(new T.CylinderGeometry(.026,.026,.075,12),blackTrim);cap.position.set(DRVX+sx*.255,wcY-(sx<0?.07:.10),wcZ+(sx<0?.09:.11));cap.rotation.z=Math.PI/2;g.add(cap);}
  // 11) 페달
  rbox(g,.20,.05,.28,DRVX+.22,FY+.36,wcZ-.62,darkM,.03,.015);rbox(g,.19,.04,.26,DRVX-.28,FY+.36,wcZ-.74,darkM,.03,.015);
  // 12) 기어 레버 + 운전석 시트
  rod(DRVX+.44,dashTop-.02,dashZ-.20,DRVX+.42,dashTop+.26,dashZ-.28,.028,steelM,10);
  const gk=new T.Mesh(new T.CapsuleGeometry(.048,.06,4,10),mat(isExp?0x2a2320:0x20262d,{roughness:.55,metalness:.3}));gk.position.set(DRVX+.42,dashTop+.31,dashZ-.29);g.add(gk);
  cyl(g,.16,.19,.26,DRVX,FY+.16,front-2.06,darkM,14);
  box(g,.46,.10,.48,DRVX,FY+.42,front-2.02,seatMat(isExp?0x4a2530:0x2c4a72));
  box(g,.46,.62,.14,DRVX,FY+.78,front-2.24,seatMat(isExp?0x4a2530:0x2c4a72));
  box(g,.36,.20,.12,DRVX,FY+1.16,front-2.26,seatMat(isExp?0x4a2530:0x2c4a72));
  for(const s of [-1,1])box(g,.07,.10,.42,DRVX+s*.25,FY+.55,front-2.02,darkM);
  box(g,.05,.40,.05,DRVX-.22,FY+.62,front-2.16,steelM);
  // 13) 선바이저·룸미러
  const rmStalk=cyl(g,.02,.02,.14,0,ceilY-.05,front-.56,blackTrim,6);rmStalk.rotation.x=.35;
  rbox(g,.34,.13,.05,0,ceilY-.15,front-.52,blackTrim,.04,.02);
  const rm=new T.Mesh(new T.PlaneGeometry(.28,.09),new T.MeshStandardMaterial({color:0xb9d2de,metalness:1,roughness:.05}));rm.position.set(0,ceilY-.15,front-.492);rm.rotation.y=Math.PI;g.add(rm);

  /* 계기판 드로잉 (현대 버스 디지털 클러스터) */
  let dashAcc=0;
  function drawCluster(s){
    const a=dashCtx,Wc=dashCv.width,Hc=dashCv.height;a.clearRect(0,0,Wc,Hc);
    const bg=a.createLinearGradient(0,0,0,Hc);bg.addColorStop(0,'#0c141c');bg.addColorStop(.55,'#070d13');bg.addColorStop(1,'#04080c');
    a.fillStyle=bg;a.fillRect(0,0,Wc,Hc);
    a.strokeStyle='#1c2c3a';a.lineWidth=4;a.strokeRect(3,3,Wc-6,Hc-6);
    a.textBaseline='middle';
    a.textAlign='left';a.fillStyle='#6f96ad';a.font=`700 21px ${KFONT}`;a.fillText(`${route.no} ${route.name} · ${bt.model}`,24,28);
    a.textAlign='right';a.fillStyle='#5c7d92';a.fillText(isExp?'우등고속':isMini?'마을버스':'간선',Wc-24,28);
    const kmh=Math.round(Math.abs(s.speed)*3.6),frac=Math.min(1,kmh/bt.maxSpeed);
    const cx=150,cy=162,R=100;
    a.fillStyle='#0a141c';a.beginPath();a.arc(cx,cy,R+10,0,7);a.fill();
    a.lineWidth=12;a.strokeStyle='#16242f';a.beginPath();a.arc(cx,cy,R,Math.PI*.75,Math.PI*2.25);a.stroke();
    const cg=a.createLinearGradient(cx-R,cy,cx+R,cy);cg.addColorStop(0,'#37b6ff');cg.addColorStop(1,'#6de3ff');
    a.strokeStyle=cg;a.beginPath();a.arc(cx,cy,R,Math.PI*.75,Math.PI*.75+Math.PI*1.5*frac);a.stroke();
    a.strokeStyle='#9fb4c4';a.lineWidth=3;
    for(let i=0;i<=10;i++){const an=Math.PI*.75+i/10*Math.PI*1.5;a.beginPath();a.moveTo(cx+Math.cos(an)*(R-15),cy+Math.sin(an)*(R-15));a.lineTo(cx+Math.cos(an)*(R-4),cy+Math.sin(an)*(R-4));a.stroke();}
    a.textAlign='center';a.fillStyle='#f2fbff';a.font=`900 84px ${KFONT}`;a.fillText(kmh,cx,cy-4);
    a.fillStyle='#7fa8c2';a.font=`700 24px ${KFONT}`;a.fillText('km/h',cx,cy+52);
    const rx=348,ry=162,R2=78;
    a.fillStyle='#0a141c';a.beginPath();a.arc(rx,ry,R2+8,0,7);a.fill();
    const rpm=Math.min(1,s.rpm/2600);a.lineWidth=10;a.strokeStyle='#16242f';a.beginPath();a.arc(rx,ry,R2,Math.PI*.8,Math.PI*2.2);a.stroke();
    a.strokeStyle=isLow?'#59e0a8':'#ffb648';a.beginPath();a.arc(rx,ry,R2,Math.PI*.8,Math.PI*.8+Math.PI*1.4*rpm);a.stroke();
    a.fillStyle='#d7e7f2';a.font=`800 36px ${KFONT}`;a.fillText(isLow?Math.round(88-Math.min(40,s.time*.01))+'%':(s.rpm/1000).toFixed(1),rx,ry-6);
    a.fillStyle='#7fa8c2';a.font=`700 17px ${KFONT}`;a.fillText(isLow?'BATTERY':'×1000 RPM',rx,ry+28);
    const gbox={x:514,y:20,w:128,h:104};
    a.fillStyle='#0c1720';a.beginPath();a.roundRect(gbox.x,gbox.y,gbox.w,gbox.h,14);a.fill();a.strokeStyle='#22384a';a.lineWidth=3;a.stroke();
    a.fillStyle='#7dffb0';a.font=`900 76px ${KFONT}`;a.textAlign='center';
    a.fillText(s.gear===-2?'P':s.gear===-1?'R':s.gear===0?'N':s.trans==='auto'?'D'+(s.autoGear||1):String(s.gear),gbox.x+gbox.w/2,gbox.y+gbox.h/2+2);
    const lamp=(x,y,w,h,on,label,col)=>{a.fillStyle=on?col:'#14232e';a.beginPath();a.roundRect(x,y,w,h,6);a.fill();a.fillStyle=on?'#06111a':'#48606f';a.font=`800 21px ${KFONT}`;a.textAlign='center';a.fillText(label,x+w/2,y+h/2+1);};
    lamp(512,140,64,36,s.door[0],'앞문','#ffc23a');lamp(582,140,64,36,s.door[1],'뒷문','#ffc23a');
    a.fillStyle=s.signal==='left'?'#3dff8a':'#14261c';a.beginPath();a.moveTo(522,238);a.lineTo(490,218);a.lineTo(490,258);a.closePath();a.fill();
    a.fillStyle=s.signal==='right'?'#3dff8a':'#14261c';a.beginPath();a.moveTo(722,238);a.lineTo(754,218);a.lineTo(754,258);a.closePath();a.fill();
    lamp(514,272,62,36,s.hand,'P','#ff4d4d');lamp(582,272,62,36,s.bell,'벨','#ff4d4d');
    const bx=24,by=286,bw=210,bh=14;
    a.fillStyle='#12b8a8';a.fillRect(bx,by,bw,bh);a.fillStyle='#0c1a22';a.fillRect(bx,by+bh/2-1,bw,2);
    a.textAlign='left';a.fillStyle='#9fc4d8';a.font=`700 19px ${KFONT}`;a.fillText(isLow?'배터리':'연료',bx,by-16);
    a.textAlign='right';a.fillStyle='#7fa0b4';a.font=`700 21px ${KFONT}`;a.fillText(`ODO ${Math.round(s.time*18+12480).toLocaleString('ko-KR')} km`,Wc-20,Hc-18);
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
  box(g,W-.4,.012,.10,0,FY+.072,fz+.3,mat(0xe8c33a,{roughness:.6}));
  const headCol=isExp?0x3a4046:0x9aa1a4;
  const headM=mat(headCol,{roughness:.95});
  // 천장(캐빈) — 앞 헤더에서 앞유리 상단까지 경사지게 올라가 유리에 천장이 걸리지 않게
  const zHead=front-1.65;
  {const z0=back+.24,z1=zHead;box(g,W-.14,.045,z1-z0,0,ceilY,(z0+z1)/2,headM);}
  {
    const hTop=hole.cy+hole.hh+.02,xw=W/2-.05,nx=16,pos=[],idx=[];
    for(let i=0;i<=nx;i++){const x=-xw+2*xw*i/nx;
      pos.push(x,ceilY,zHead);
      pos.push(x,(ceilY+hTop)/2+.03,zHead+(zAt(x,hTop)+.004-zHead)*.55);
      pos.push(x,hTop,zAt(x,hTop)+.004);
    }
    for(let i=0;i<nx;i++){const a=i*3,b=a+1,c=a+2,d=a+3,e=a+4,f=a+5;idx.push(a,b,d,b,e,d,b,c,e,c,f,e);}
    const hg=new T.BufferGeometry();hg.setAttribute('position',new T.Float32BufferAttribute(pos,3));hg.setIndex(idx);hg.computeVertexNormals();
    g.add(new T.Mesh(hg,new T.MeshStandardMaterial({color:headCol,roughness:.95,side:T.DoubleSide})));
  }
  // 앞유리 상단 헤더 몰딩(짙은 색)
  box(g,W-.30,.045,.09,0,hole.cy+hole.hh-.01,zAt(0,hole.cy+hole.hh)-.038,mat(0x222930,{roughness:.75}));
  // 실내 좌우 A필러 트림
  for(const s of [-1,1]){
    beam(g,s*(hole.hw+.07),hole.cy-hole.hh-.06,zShoulder-.06,s*(hole.hw+.07),hole.cy+hole.hh+.05,zShoulder-.06,.07,.10,mat(0x252c34,{roughness:.8}));
    for(const zz of [zHead+ .1]) box(g,.07,ceilY-(hole.cy-hole.hh)-.02,.06,s*(hole.hw+.07),(ceilY+hole.cy-hole.hh)/2,zShoulder-.05,mat(0x252c34,{roughness:.8}));
  }
  const sillWallM=mat(isExp?0x3a3f47:0xd6d9d5,{roughness:.9});
  const wallSegs=()=>[[back+.25,rz-.66],[rz+.66,fz-.58],[fz+.58,zShoulder-.30]];
  for(const s of [-1,1]){
    const segs=s>0?[[back+.25,zShoulder-.30]]:wallSegs();
    for(const [z0,z1] of segs){if(z1-z0<.2)continue;box(g,.04,sill-FY-.06,z1-z0,s*(hw-.095),(sill+FY)/2+.045,(z0+z1)/2,sillWallM);}
    box(g,.16,.08,L-2.6,s*(hw-.32),ceilY-.055,0,mat(0xe4e7e3,{roughness:.6}));
    for(let z=back+1.3;z<front-1.2;z+=.9)box(g,.10,.03,.12,s*(hw-.32),ceilY-.085,z,mat(0x8c949c));
    box(g,.06,.035,L-2.2,s*(hw*.40),ceilY-.022,-.1,mat(0xfff4dc,{emissive:0xffedc0,emissiveIntensity:1.05}));
  }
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
  const seatHex=isExp?0x4d2833:isMid?0x2e4d78:isLow?0x2c4668:0x35507a;
  const seatM=seatMat(seatHex),seatBlue=seatMat(0x2f5588),seatShell=mat(0x1b2027,{roughness:.5,metalness:.2});
  const seatXs=bt.seatLayout==='2+1'?[-.86,-.30,.84]:[-.80,.80];
  const rows=[];for(let z=back+1.1;z<front-2.9;z+=bt.id==='express'?1.02:.94)rows.push(z);
  const seats=[];for(const z of rows)for(const x of seatXs)seats.push({x,z,priority:z<back+3.0});
  const paddedGeo=roundBoxGeo(1,1,1,.10,.025);
  const cushion=new T.InstancedMesh(paddedGeo,seatM,seats.length),backr=new T.InstancedMesh(paddedGeo,seatM,seats.length),headr=new T.InstancedMesh(paddedGeo,seatM,seats.length),legs=new T.InstancedMesh(unitBox,steelM,seats.length*2),shells=new T.InstancedMesh(unitBox,seatShell,seats.length),prio=new T.InstancedMesh(unitBox,seatBlue,seats.length);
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
  if(isExp){
    const arm=new T.InstancedMesh(unitBox,steelM,seats.length*2);
    seats.forEach((st,i)=>{o.rotation.set(0,0,0);o.position.set(st.x-.25,FY+.57,st.z+.12);o.scale.set(.07,.08,.36);o.updateMatrix();arm.setMatrixAt(i*2,o.matrix);o.position.set(st.x+.25,FY+.57,st.z+.12);o.updateMatrix();arm.setMatrixAt(i*2+1,o.matrix);});
    g.add(arm);
    for(const s of [-1,1])box(g,.03,.62,1.1,s*(hw-.12),winY+.42,-L*.1,mat(0x8a2b3a,{roughness:.9}));
    for(let z=back+1.4;z<front-3;z+=2.4)for(const s of [-1,1])box(g,.12,.10,.18,s*(hw-.27),FY+1.52,z,mat(0xfff0c0,{emissive:0xffe8b0,emissiveIntensity:.55}));
  }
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
  for(const w of wheels){w.steer.userData.anim=true;}
  for(const d of doors)for(const l of d)l.pivot.userData.anim=true;
  steering.userData.anim=true;reader.userData.anim=true;clusterMesh.userData.anim=true;clFrame.userData.anim=true;
  const turnLights=[{x:-1,m:sigR},{x:1,m:sigL}];
  bakeStatics(g);

  return {g,L,W,H,front,back,eyeY:FY+Math.min(1.45,(H-FY)*.62),doors,wheels,steering,turnLights,doorAt:[fz,rz],cluster:{canvas:dashCv,ctx:dashCtx,texture:dashTex,mesh:clusterMesh},readerHit,type:bt,typeId:bt.id,capacityVisible:bt.visible,seatXs,seatRows:rows,
    update(dt,s){
      for(let i=0;i<2;i++)for(const {pivot,sign} of doors[i])pivot.rotation.y=sign*(s.doorAnim[i]*1.5);
      for(const w of wheels){
        w.spin.rotation.x+=s.speed*dt/w.r;
        if(w.front)w.steer.rotation.y=s.steer*.42;
      }
      steering.rotation.z=-s.steer*1.7;
      dashAcc+=dt;if(dashAcc>.12){dashAcc=0;drawCluster(s);dashTex.needsUpdate=true;}
      const night=s.slot==='night'||s.slot==='evening';
      frontMat.emissiveIntensity=night?1.5:.5;
      tailMat.emissiveIntensity=night?1.5:.75;
      for(const l of turnLights)l.m.emissiveIntensity=((s.signal==='hazard'||s.signal===(l.x<0?'right':'left'))&&Math.floor(s.time*2.5)%2===0)?2.4:.05;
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

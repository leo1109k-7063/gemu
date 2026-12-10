import * as T from '../landing/vendor/three.module.min.js';
import {mat,box,cyl,labelTexture} from './prims.js?v=20261210terrain3';
import {metroLines} from './map.js?v=20261210terrain3';
import {metroSchedule} from './metro-service.js?v=20261210terrain3';
import {person} from './vehicle.js?v=20261210terrain3';
import {subwayTile,floorGrip,seatFabric,storefront,signBoard,ledSign,stoneLedge,glassPane,tactile,curtainGlass} from './textures.js?v=20261210terrain3';

/* ==========================================================================
   실내 — 도시 밖 전용 공간(x≈4600)에 한 번씩 짓고, 들어갈 때 그 자리로 이동한다.
   · 가게·세탁소·오피스 로비·아파트 로비·주택·아트리움 몰
   · 지하철역(개찰구·발매기·에스컬레이터·승강장·스크린도어·도착안내·전동차 진입)
   · 기차역 승강장, 랜드마크(타워 로비·전망대·운동장·시청·공항·대학·백화점)
   ========================================================================== */
const KFONT='"Noto Sans KR","Noto Sans CJK KR",system-ui,sans-serif';
const FLOOR=0.0,WALLH=4.2;

const M={
  wallT:mat(0xdcd7ca,{roughness:.92}),
  wallG:mat(0xcfd6d8,{roughness:.9}),
  brick:mat(0xb08968,{roughness:.95}),
  wood:mat(0x9a7048,{roughness:.9}),
  darkWood:mat(0x5a4030,{roughness:.9}),
  tileFloor:mat(0xd8d4c8,{roughness:.55,metalness:.06}),
  woodFloor:mat(0xc0a077,{roughness:.75}),
  concrete:mat(0xc6c8c4,{roughness:.9}),
  steel:mat(0x9aa4ac,{metalness:.6,roughness:.35}),
  darkSteel:mat(0x4a5258,{metalness:.5,roughness:.45}),
  black:mat(0x22282c,{roughness:.7}),
  white:mat(0xdfe3e0,{roughness:.68}),
  glass:mat(0x9dc3d4,{transparent:true,opacity:.28,depthWrite:false,roughness:.1,metalness:.3}),
  neon:mat(0xfff2c8,{emissive:0xffe9b0,emissiveIntensity:1.1}),
  neonBlue:mat(0xbfe6ff,{emissive:0x8fd4ff,emissiveIntensity:.9}),
  green:mat(0x4f8f5a,{roughness:.9}),
  red:mat(0xb34a3f,{roughness:.85}),
  yellow:mat(0xe0b53a,{roughness:.7}),
  seat:mat(0xffffff,{map:seatFabric(0x2f5588),roughness:.9}),
  seatRed:mat(0xffffff,{map:seatFabric(0x8a3a44),roughness:.9}),
  floorGrip:mat(0xffffff,{map:floorGrip(),roughness:.95}),
  subway:mat(0xffffff,{map:subwayTile(),roughness:.8}),
  stone:mat(0xcfc9ba,{roughness:.85,map:stoneLedge()}),
  curb:mat(0x8a8f8c,{roughness:.9})
};

function canvasTex(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
}
function textPlane(text,{w=6,h=1.2,bg='#12325a',fg='#f2f6fa',sub='',glow=false}={}){
  const t=canvasTex(1024,Math.round(1024*h/w),(a,W,H)=>{
    a.fillStyle=bg;a.fillRect(0,0,W,H);
    a.fillStyle=fg;a.font=`bold ${Math.round(H*(sub?.42:.56))}px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';
    a.fillText(text,W/2,sub?H*.42:H/2,W-30);
    if(sub){a.fillStyle='#9fd0e8';a.font=`bold ${Math.round(H*.22)}px ${KFONT}`;a.fillText(sub,W/2,H*.76,W-40);}
    if(glow){a.strokeStyle='#8fd4ff';a.lineWidth=6;a.strokeRect(6,6,W-12,H-12);}
  });
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,side:T.DoubleSide}));
  return m;
}

/* 공통 방 — 바닥·벽·천장·조명 */
function room(g,w,d,{wall=M.wallT,floor=M.tileFloor,h=WALLH,ceiling=true,baseM=M.curb,lights=4,label=''}={}){
  const wallH=h;
  box(g,w,.1,d,0,-.05,0,floor);
  // 벽 4면(문 쪽 z=+d/2 은 벽 대신 문틀만)
  box(g,w,wallH,.25,0,wallH/2,-d/2,wall);
  box(g,.25,wallH,d,-w/2,wallH/2,0,wall);
  box(g,.25,wallH,d,w/2,wallH/2,0,wall);
  box(g,3.2,wallH,.25,0,wallH/2,d/2,wall);              // 문 벽(가운데 개구부는 문틀 장식으로 처리)
  for(const s of [-1,1])box(g,(w-3.2)/2,wallH,.25,s*(w+3.2)/4,wallH/2,d/2,wall);
  // 걸레받이
  for(const s of [-1,1]){box(g,w,.16,.08,0,.08,-d/2+.18,baseM);box(g,.08,.16,d,s*(w/2-.12),.08,0,baseM);}
  if(ceiling)box(g,w,.2,d,0,wallH+.1,0,mat(0xe8ebe9,{roughness:.95}));
  for(let i=0;i<lights;i++){
    const x=-w/2+w*(i+.5)/lights;
    box(g,2.6,.12,.5,x,wallH-.16,0,M.neon);
    box(g,3.0,.06,.7,x,wallH-.24,0,M.white);
  }
  // 출입문(유리 자동문)
  box(g,3.0,.12,.12,0,2.5,d/2-.02,M.darkSteel);
  for(const s of [-1,1])box(g,1.35,2.4,.08,s*.72,1.2,d/2-.05,M.glass);
  box(g,3.2,.2,.3,0,2.62,d/2-.1,M.darkSteel);
  if(label){const s=textPlane(label,{w:4.4,h:.8,bg:'#123c52',fg:'#ffe9a8'});s.position.set(0,3.2,d/2-.2);s.rotation.y=Math.PI;g.add(s);}
  return {wall,zDoor:d/2};
}

/* ---------- 가게 ---------- */
function shopRoom(kind){
  const g=new T.Group(),W=18,D=12;
  room(g,W,D,{floor:kind==='laundromat'?M.floorGrip:M.tileFloor,label:''});
  // 카운터
  box(g,5.4,1.05,.9,-3.6,0.52,-2.2,M.wood);
  box(g,5.6,.12,1.05,-3.6,1.1,-2.2,M.white);
  box(g,1.0,.6,.6,-.4,.3,-2.2,M.darkSteel);
  // 진열대
  for(let i=0;i<3;i++){
    const x=-2.4+i*3.4;
    box(g,2.8,1.5,.7,x,.75,-4.6,M.white);
    for(let k=0;k<3;k++)box(g,2.6,.06,.6,x,.35+k*.5,-4.58,M.steel);
    for(let k=0;k<4;k++)box(g,.4,.4,.4,x-1+k*.66,.45,-4.5,mat([0xd2553f,0x3f7ac2,0x4f9a5a,0xe0b53a][k],{roughness:.7}));
  }
  // 냉장고
  box(g,3.4,2.2,.8,6.6,1.1,-4.5,mat(0x3b4a55,{roughness:.35,metalness:.3}));
  box(g,3.2,1.9,.1,6.6,1.2,-4.1,mat(0x9fd7ff,{emissive:0x6fb8e8,emissiveIntensity:.5}));
  // 테이블(카페·분식)
  if(kind==='cafe'||kind==='restaurant'||kind==='bakery'){
    for(const [x,z] of [[3.0,-1.4],[6.4,-1.4],[3.0,1.6],[6.4,1.6]]){
      box(g,1.5,.1,1.5,x,.76,z,M.wood);
      box(g,.16,.76,.16,x,.38,z,M.darkSteel);
      for(const s of [-1,1])box(g,.5,.06,.5,x+s*.5,.46,z,M.seat);
    }
  }
  // 벽면 포스터·메뉴
  const menu=textPlane(kind==='cafe'?'MENU · 커피 · 디저트':'판매 상품 · 오늘의 특가',{w:5,h:1.4,bg:'#1b2a33',fg:'#ffe9a8'});
  menu.position.set(0,2.5,-D/2+.2);g.add(menu);
  const open=textPlane('OPEN 24H',{w:2.6,h:.8,bg:'#0f4a3a',fg:'#b9ffd8',glow:true});
  open.position.set(-W/2+.2,2.4,-1);open.rotation.y=Math.PI/2;g.add(open);
  return {group:g,colliders:[{x:-3.6,z:-2.2,w:5.6,d:1.1},{x:0,z:-4.6,w:11,d:1.0},{x:6.6,z:-4.5,w:3.6,d:1.0}],size:{w:W,d:D}};
}

/* ---------- 햇살빨래방 ---------- */
function laundromatRoom(){
  const g=new T.Group(),W=22,D=16;
  room(g,W,D,{floor:M.floorGrip,wall:mat(0xe4dccc,{roughness:.9}),label:'햇살빨래방'});
  // 세탁기 벽
  for(let i=0;i<7;i++){
    const x=-8+i*2.6;
    box(g,2.2,2.2,1.6,x,.1+1.1,-5.2,M.white);
    box(g,1.5,.22,1.5,x,1.62,-4.4,M.darkSteel);            // 도어 링
    cyl(g,.62,.62,.16,x,1.0,-4.35,mat(0x9fc4d2,{transparent:true,opacity:.55}),18).rotation.x=Math.PI/2;
    box(g,2.0,.28,.3,x,2.42,-4.4,mat(0x2f6fb5,{roughness:.5}));
    box(g,.5,.12,.06,x+.6,2.42,-4.24,mat(0xbfffe0,{emissive:0x8fffc8,emissiveIntensity:.8}));
  }
  // 건조기 벽(오른쪽)
  for(let i=0;i<4;i++){
    const z=-4+i*2.8;
    box(g,2.4,2.3,2.2,W/2-1.6,1.15,z,M.white);
    box(g,1.6,.2,1.6,W/2-2.9,1.15,z,M.darkSteel);
    cyl(g,.6,.6,.16,W/2-2.95,1.1,z,mat(0x9fc4d2,{transparent:true,opacity:.5}),16).rotation.z=Math.PI/2;
  }
  // 접이식 테이블·의자·정수기
  for(const [x,z] of [[-2,2.6],[3.4,2.6]]){box(g,3.4,.12,1.6,x,.78,z,M.white);box(g,.14,.78,.14,x,.39,z,M.steel);for(const s of [-1,1])box(g,.6,.06,.9,x+s*1.9,.48,z,M.seat);}
  box(g,1.0,1.7,.7,-9,0.85,2.6,M.white);
  box(g,3.2,.2,1.0,0,2.9,-2.4,M.neon);                     // 형광등
  const sign=textPlane('셀프 빨래 · 건조 · 24시간',{w:8,h:1.2,bg:'#123c52',fg:'#ffe9a8',glow:true});
  sign.position.set(0,3.1,-D/2+.2);g.add(sign);
  const zone=textPlane('세탁기 1~7 · 건조기 8~11',{w:6,h:.8,bg:'#1b2a33',fg:'#bfe6ff'});
  zone.position.set(W/2-.2,2.4,-2);zone.rotation.y=-Math.PI/2;g.add(zone);
  return {group:g,colliders:[{x:0,z:-5.2,w:17.5,d:2.2},{x:W/2-1.6,z:-1.4,w:3,d:14},{x:-2,z:2.6,w:4.2,d:2},{x:3.4,z:2.6,w:4.2,d:2}],size:{w:W,d:D}};
}

/* ---------- 오피스 로비 ---------- */
function lobbyRoom(){
  const g=new T.Group(),W=26,D=20;
  room(g,W,D,{floor:mat(0xcfcabf,{roughness:.35,metalness:.15}),wall:M.stone,h:5.4,label:'로비'});
  // 리셉션
  box(g,8,1.2,1.4,0,.6,-3,M.darkWood);
  box(g,8.2,.12,1.6,0,1.26,-3,M.stone);
  box(g,1.1,.5,.8,-2.6,1.5,-3,M.black);
  // 엘리베이터 4기
  for(let i=0;i<4;i++){
    const x=-6+i*4;
    box(g,3.0,3.2,.4,x,1.9,-D/2+.3,M.steel);
    box(g,2.4,2.7,.06,x,1.6,-D/2+.52,M.glass);
    box(g,.24,.4,.06,x+.9,2.2,-D/2+.56,mat(0xffe08a,{emissive:0xffc94a,emissiveIntensity:.9}));
  }
  // 안내 표지·기둥·소파
  const dir=textPlane('1F 로비 · 2F 카페 · 3~9F 사무실',{w:7,h:1.0,bg:'#12325a',fg:'#eaf4ff'});
  dir.position.set(0,3.4,-D/2+.6);g.add(dir);
  for(const x of [-9,9]){cyl(g,.45,.45,5.4,x,2.7,2,M.stone,14);box(g,2.6,.12,2.6,x,.08,2,M.curb);}
  for(const x of [-5,5]){box(g,4.2,.5,1.4,x,.45,4,M.seat);box(g,4.2,.7,.3,x,.9,4.6,M.darkSteel);}
  // 화분·샹들리에
  for(const x of [-11,11]){cyl(g,.7,.5,.9,x,.45,6,M.darkWood,12);cyl(g,1.0,1.2,1.6,x,1.6,6,M.green,10);}
  const ch=new T.Mesh(new T.CylinderGeometry(2.6,2.6,.3,24),M.neon);ch.position.set(0,4.4,0);g.add(ch);
  const ch2=new T.Mesh(new T.CylinderGeometry(1.6,1.6,.2,20),M.white);ch2.position.set(0,4.6,0);g.add(ch2);
  return {group:g,colliders:[{x:0,z:-3,w:8.4,d:1.8},{x:0,z:-D/2+.4,w:W,d:1},{x:-5,z:4,w:4.4,d:1.6},{x:5,z:4,w:4.4,d:1.6}],size:{w:W,d:D}};
}

/* ---------- 아파트 로비 ---------- */
function aptLobbyRoom(){
  const g=new T.Group(),W=12,D=10;
  room(g,W,D,{floor:M.tileFloor,wall:mat(0xdcd6c8,{roughness:.9}),h:3.4,lights:2,label:'1단지 101동'});
  for(let i=0;i<6;i++)box(g,.9,.9,.4,-4+i*1.6,1.6,-D/2+.3,M.steel);
  box(g,3.0,2.6,.4,3,1.4,-D/2+.3,M.steel);
  box(g,2.4,2.2,.06,3,1.2,-D/2+.52,M.glass);
  box(g,1.4,.1,1.6,-3.4,.5,1.4,M.wood);
  box(g,.12,.5,.12,-3.4,.25,1.4,M.darkSteel);
  const s=textPlane('우편함 · 101~106호',{w:4,h:.7,bg:'#1b3a52',fg:'#eaf4ff'});
  s.position.set(-2,2.6,-D/2+.6);g.add(s);
  return {group:g,colliders:[{x:0,z:-D/2+.4,w:W,d:1},{x:3,z:-D/2+.4,w:3.4,d:1}],size:{w:W,d:D}};
}

/* ---------- 주택 실내 ---------- */
function houseRoom(){
  const g=new T.Group(),W=14,D=12;
  room(g,W,D,{floor:M.woodFloor,wall:mat(0xe7ddc9,{roughness:.92}),h:2.8,lights:3,label:'우리 집'});
  box(g,5,1.0,1.2,-2,.5,1.5,M.wood);                 // 식탁
  for(const [x,z] of [[-3.4,-.2],[-.6,-.2],[-3.4,2.6],[-.6,2.6]])box(g,.7,.06,.7,x,.46,z,M.seat);
  box(g,4.4,.6,1.6,3.4,.4,-3.4,M.seatRed);           // 소파
  box(g,4.4,.8,.3,3.4,.8,-4.1,M.seatRed);
  box(g,2.6,.5,1.2,3.4,.3,-1.2,M.wood);              // TV장
  box(g,2.2,1.2,.1,3.4,1.5,-1.1,M.black);
  box(g,2.6,1.6,.6,-W/2+1.2,1.0,-2,M.white);         // 냉장고
  box(g,1.2,.9,.6,1.6,.45,4.4,M.wood);               // 신발장
  return {group:g,colliders:[{x:-2,z:1.5,w:5.2,d:1.4},{x:3.4,z:-3.4,w:4.6,d:2},{x:-W/2+1.2,z:-2,w:1.4,d:1.4}],size:{w:W,d:D}};
}

/* ---------- 아트리움 몰 ---------- */
function mallRoom(){
  const g=new T.Group(),W=44,D=30;
  room(g,W,D,{floor:mat(0xdad6cc,{roughness:.35,metalness:.1}),wall:mat(0xe6e3da,{roughness:.85}),h:9,lights:6,label:'CENTRAL'});
  // 2층 테라스
  box(g,W-.6,.4,D-6,0,4.6,-3,M.white);
  box(g,W-.6,.9,.3,0,5.0,2.4,M.steel);
  for(let i=0;i<24;i++)box(g,.14,.9,.14,-W/2+1+i*1.8,4.98,2.4,M.steel);
  // 에스컬레이터
  for(const s of [-1,1]){
    const esc=new T.Mesh(new T.BoxGeometry(2.4,.3,12),M.steel);
    esc.position.set(s*7,2.3,-1);esc.rotation.x=.31;g.add(esc);
    for(let i=0;i<8;i++){const t=-5+i*1.4;box(g,2.2,.12,.8,s*7,.6+i*.31-.31*0, -1+t*.96,M.darkSteel);}
  }
  // 상점들(1층·2층)
  for(let i=0;i<6;i++){
    const x=-16+i*6.4;
    box(g,5.6,3.0,.4,x,1.5,-D/2+.4,M.glass);
    const s=textPlane(['FASHION','SPORTS','BEAUTY','BOOKS','CAFE','TOYS'][i],{w:4.2,h:.7,bg:'#1b2a33',fg:'#ffe9a8'});
    s.position.set(x,3.4,-D/2+.6);g.add(s);
    if(i%2===0){box(g,5.6,2.6,.4,x,7.2,-D/2+.4,M.glass);}
  }
  // 중앙 조형물·화단
  const fountain=new T.Mesh(new T.CylinderGeometry(4,4,.7,28),mat(0x9fc9dd,{roughness:.2,metalness:.25}));
  fountain.position.set(0,.35,1);g.add(fountain);
  const column=new T.Mesh(new T.CylinderGeometry(.8,.8,6,16),M.stone);column.position.set(0,3,1);g.add(column);
  for(const [x,z] of [[-12,6],[12,6]]){box(g,2.4,.6,2.4,x,.3,z,M.darkWood);cyl(g,1.1,1.4,1.8,x,1.6,z,M.green,10);}
  // 스카이라이트
  box(g,W-8,.2,8,0,8.9,0,M.neonBlue);
  return {group:g,colliders:[{x:0,z:1,w:8.4,d:8.4},{x:0,z:-D/2+.5,w:W,d:1.2},{x:-16,z:6,w:4,d:4},{x:16,z:6,w:4,d:4}],size:{w:W,d:D}};
}

/* ---------- 지하철역 ---------- */
function subwayRoom(station){
  const g=new T.Group(),W=64,D=40;
  const lineName=station&&station.lineName||'1호선',lineNo=station&&station.lineNo||'1',stName=station&&station.name||'중앙역';
  const color=station&&station.color||0x0052a4;
  const cHex='#'+color.toString(16).padStart(6,'0');
  const wallM=mat(0xdfe3e6,{roughness:.85}),floorM=mat(0xffffff,{map:subwayTile(),color:0x9aa1a0,roughness:.66}),darkFloor=mat(0x707674,{roughness:.8});
  room(g,W,D,{floor:floorM,wall:wallM,h:5.4,lights:8,ceiling:true});
  // 바닥 타일 띠
  box(g,W,0.02,6,0,0.011,10,mat(0x8f9694,{roughness:.6}));
  box(g,W,0.02,1.2,0,0.012,0,mat(0xd8c24a,{roughness:.6}));
  // 벽 타일 띠 + 노선 띠
  for(const sgn of [-1,1]){
    box(g,W-1,.7,.06,0,3.2,sgn*(D/2-.14),mat(color,{roughness:.55}));
    box(g,W-1,.12,.06,0,2.8,sgn*(D/2-.14),M.white);
  }
  // 개찰구 6기 (z=0)
  for(let i=0;i<6;i++){
    const x=-6+i*2.4;
    box(g,1.4,1.05,.9,x,.53,0,M.steel);
    box(g,1.1,.1,.36,x,1.01,.12,mat(0x9fffc8,{emissive:0x6fffa8,emissiveIntensity:1}));
    box(g,.34,.9,.5,x-.62,.45,0,M.darkSteel);
    box(g,.34,.9,.5,x+.62,.45,0,M.darkSteel);
  }
  box(g,15,.9,.16,0,.45,0,M.darkSteel);
  const gateS=textPlane('개찰구 · TAP',{w:4.4,h:.7,bg:'#123a5c',fg:'#eaf4ff'});
  gateS.position.set(9,2.6,.2);g.add(gateS);
  const bigName=textPlane(`${lineNo}  ${stName}`,{w:12,h:2.2,bg:cHex,fg:'#ffffff'});
  bigName.position.set(0,3.7,1.4);g.add(bigName);
  // 자판기·화분·안내 입간판
  for(const x of [-20,-16]){
    box(g,1.6,2.0,1.0,x,1.0,12,M.white);
    box(g,1.2,1.4,.08,x,1.2,12.52,mat(0x9fd7ff,{emissive:0x6fb8e8,emissiveIntensity:.55}));
  }
  for(const x of [-13,13]){cyl(g,.8,.6,.8,x,.4,13,M.darkWood,14);cyl(g,1.2,1.4,1.6,x,1.6,13,M.green,10);}
  for(const [x,z] of [[-9,11],[9,11]]){
    box(g,.7,.95,.42,x,.48,z,mat(0x1b2a33));
    box(g,.62,.4,.06,x,1.15,z+.22,mat(0xbfe6ff,{emissive:0x8fd4ff,emissiveIntensity:.5}));
  }
  for(const x of [-8,8]){cyl(g,.34,.34,.9,x,.45,6,M.darkSteel,10);}
  // 발매기·충전기 (왼쪽 벽)
  for(let i=0;i<3;i++){
    const z=6+i*2.6;
    box(g,.9,1.9,1.7,-W/2+1.2,.95,z,M.white);
    box(g,.06,.75,1.2,-W/2+1.66,1.45,z,mat(0x2f6fb5,{emissive:0x1f5fa5,emissiveIntensity:.5}));
    box(g,.06,.4,.9,-W/2+1.66,.9,z,M.darkSteel);
  }
  const tk=textPlane('승차권 발매 · 충전',{w:5.4,h:.9,bg:'#123a5c',fg:'#eaf4ff'});
  tk.position.set(-W/2+.5,3.0,9);tk.rotation.y=Math.PI/2;g.add(tk);
  // 대합실 벤치·노선도
  for(const x of [-16,-10,-2,4]){
    box(g,3.6,.12,1.0,x,.48,8,M.wood);
    for(const s2 of [-1,1])box(g,.14,.48,.14,x+s2*1.6,.24,8,M.steel);
  }
  const mapBoard=textPlane(`${lineNo}호선 노선도 · ${stName}`,{w:11,h:2.0,bg:'#0f2b3d',fg:'#dff1ff'});
  mapBoard.position.set(14,2.9,-D/2+.4);g.add(mapBoard);
  // 계단 (양쪽, 승강장으로 내려간다)
  for(const sx of [-1,1]){
    for(let i=0;i<7;i++)box(g,5.0,.22,1.0,sx*17,.14-i*.14,5-i*1.05,mat(0xb6bbb6));
    for(const b of [-1,1])box(g,.12,1.0,7,sx*17+b*2.6,.6,1.6,M.glass);
  }
  // 승강장 바닥(살짝 낮게)
  box(g,W-4,.2,14,0,-.1,-9,darkFloor);
  box(g,W-4,.03,1.4,0,-.04,-2.2,mat(0xe0b53a,{roughness:.6}));
  // Platform screen doors aligned with the three-car train.
  const psd=[],doorX=[-17.2,0,17.2].flatMap(v=>[-5,0,5].map(d=>v+d)).sort((a,b)=>a-b);let prev=-29;
  for(const x of doorX){if(x-.7>prev)box(g,x-.7-prev,2.5,.09,(prev+x-.7)/2,1.25,-14.6,M.glass);prev=x+.7;for(const d of [-1,1]){const leaf=box(g,.69,2.45,.09,x+d*.35,1.225,-14.6,M.glass);psd.push({leaf,x:x+d*.35,d});}box(g,.18,2.5,.18,x-.75,1.25,-14.6,M.steel);}
  box(g,29-prev,2.5,.09,(prev+29)/2,1.25,-14.6,M.glass);box(g,58,.2,.24,0,2.6,-14.6,M.steel);
  // 선로
  box(g,W-2,.2,5.0,0,-.2,-17.2,mat(0x4d4740));
  for(const dz of [-.8,.8])box(g,W-2,.12,.12,0,-.02,-17.2+dz,M.steel);
  for(let x=-W/2+2;x<W/2-2;x+=2.4)box(g,.22,.1,4.4,x,-.1,-17.2,mat(0x3b332b));
  // 역명판·LED 도착안내
  for(const sx of [-1,1]){
    const nm=textPlane(`${lineNo}  ${stName}`,{w:9,h:1.8,bg:cHex,fg:'#ffffff'});
    nm.position.set(sx*(W/2-.3),2.9,-10);nm.rotation.y=-sx*Math.PI/2;g.add(nm);
  }
  const ledCv=canvasTex(1024,160,(a,W2,H)=>{
    a.fillStyle='#06121a';a.fillRect(0,0,W2,H);
    a.fillStyle=cHex;a.fillRect(0,0,12,H);
    a.fillStyle='#9fe8ff';a.font=`bold 58px ${KFONT}`;a.textAlign='left';a.textBaseline='middle';
    a.fillText(`${lineNo}호선  ${stName}행   2분 후 도착`,26,H/2);
  });
  const led=new T.Mesh(new T.PlaneGeometry(13,2.0),new T.MeshBasicMaterial({map:ledCv}));
  led.position.set(0,3.5,-14.5);g.add(led);
  // 전동차 — 선로 위를 지나 승강장에 정차한다
  const trainDoors=[];const makeCar=zi=>{
    const c=new T.Group();c.position.z=zi;
    const body=mat(0xcfd6da,{metalness:.5,roughness:.3});box(c,3,.14,16.4,0,.08,0,body);box(c,3,.2,16.4,0,2.75,0,body);
    for(const side of [-1,1]){let start=-8.2;for(const d of [-5,0,5,8.9]){const end=Math.min(8.2,d-.7);if(end>start)box(c,.10,2.55,end-start,side*1.47,1.42,(start+end)/2,body);start=d+.7;}}

    
    box(c,3.04,.2,16.2,0,2.55,0,mat(color,{roughness:.4}));
    for(const z of [-6.8,-2.5,2.5,6.8])for(const s2 of [-1,1])box(c,.06,1.0,1.4,s2*1.52,2.0,z,mat(0x1a2833,{emissive:0xf2e2b0,emissiveIntensity:.45}));
    for(const s2 of [-1,1])for(const dz of [-5,0,5])for(const d of [-1,1]){const leaf=box(c,.07,2.2,.69,s2*1.53,1.2,dz+d*.35,body);trainDoors.push({leaf,z:dz+d*.35,d});}
    box(c,2.6,.3,15,0,2.9,0,mat(0x8e979c));
    return c;
  };
  const train=new T.Group();train.position.set(0,-.05,-16.25);train.rotation.y=Math.PI/2;g.add(train);
  for(let i=0;i<3;i++)train.add(makeCar((i-1)*17.2));
  const headT=textPlane(`${lineNo} ${stName}`,{w:3,h:.6,bg:'#08131c',fg:'#ffd45a'});
  headT.position.set(0,2.5,17.3);train.add(headT);
  // 천장 환기·조명
  for(let i=0;i<4;i++)box(g,7,.14,.6,-18+i*12,5.3,-4,M.neon);
  const riders=[];for(let i=0;i<6;i++){const n=person(g,i%3===0?'student':'adult',i);n.g.position.set(doorX[i],0,-9.5);riders.push(n);}
  return {group:g,colliders:[
      {x:0,z:0,w:13,d:1.2},{x:0,z:8,w:44,d:1.4},{x:-W/2+1.2,z:9,w:1.6,d:9},
      {x:-17,z:1.5,w:5.6,d:8},{x:17,z:1.5,w:5.6,d:8},{x:0,z:-14.6,w:W,d:.6}
    ],size:{w:W,d:D},spawn:{x:0,z:16,yaw:Math.PI},
    train,
    update:(dt,t)=>{
      const line=metroLines.find(l=>l.id===station?.lineId);if(!line)return;const state=metroSchedule(line,t||0),at=state.station?.name===station.name;
      const open=at?state.open:0;for(const d of psd)d.leaf.position.x=d.x+d.d*.69*open;for(const d of trainDoors)d.leaf.position.z=d.z+d.d*.69*open;
      const near=state.to?.name===station.name||state.from?.name===station.name;train.visible=at||near;train.position.x=at?0:state.to?.name===station.name?-state.dir*85*(1-state.progress):state.dir*85*(state.progress||0);train.rotation.y=Math.PI/2;
      for(let i=0;i<riders.length;i++){const n=riders[i],e=at?state.elapsed:0,f=Math.max(0,Math.min(1,(e-3-i*.35)/4.5));n.g.position.set(doorX[i],0,-9.5-6.5*f);n.g.rotation.y=Math.PI;n.g.visible=!at||f<1;n.walk(t||0,at&&f>0&&f<1,1);}
    },
    info:`${lineNo}호선 ${stName}`};
}

/* ---------- 기차역 ---------- */
function trainRoom(){
  const g=new T.Group(),W=70,D=34;
  room(g,W,D,{floor:M.tileFloor,wall:mat(0xded9cc,{roughness:.9}),h:7,lights:6,label:'한빛역'});
  // 매표소
  for(let i=0;i<3;i++){
    const x=-W/2+8+i*3.2;
    box(g,2.8,1.4,.8,x,.7,8,M.darkWood);
    box(g,2.9,.1,1.0,x,1.45,8,M.stone);
  }
  const tk=textPlane('승차권 매표소 · TICKETS',{w:8,h:1.0,bg:'#12325a',fg:'#eaf4ff'});
  tk.position.set(-W/2+11,3.4,8.6);g.add(tk);
  // 대합실 의자
  for(let i=0;i<6;i++){const x=-12+i*4.8;box(g,4.2,.14,1.2,x,.5,2,M.wood);for(const s of [-1,1])box(g,.16,.5,.16,x+s*1.8,.25,2,M.steel);}
  // 출발 안내판
  const boardCv=canvasTex(1024,384,(a,W2,H)=>{
    a.fillStyle='#0a1620';a.fillRect(0,0,W2,H);
    a.fillStyle='#ffd45a';a.font=`bold 52px ${KFONT}`;a.fillText('출발 열차 안내',30,64);
    const rows=[['KTX 101','부산','10:20','정시'],['ITX 1021','강릉','10:35','정시'],['무궁화 1203','목포','10:50','3분 지연'],['화물 302','대전','11:10','정시']];
    rows.forEach((r,i)=>{a.fillStyle=i===3?'#ffb0a0':'#dff1ff';a.font=`bold 40px ${KFONT}`;a.fillText(r[0],30,150+i*58);a.fillText(r[1],300,150+i*58);a.fillText(r[2],560,150+i*58);a.fillText(r[3],800,150+i*58);});
  });
  const board=new T.Mesh(new T.PlaneGeometry(14,5.2),new T.MeshBasicMaterial({map:boardCv}));
  board.position.set(0,4.0,-2);g.add(board);
  // 승강장(양쪽)
  for(const s of [-1,1]){
    box(g,W-4,1.0,7,0,.5,s*11,M.curb);
    box(g,W-4,.06,6.6,0,1.02,s*11,mat(0xbcbfba));
    box(g,W-4,.05,.5,0,1.06,s*13.9,M.yellow);
    for(let x=-W/2+6;x<W/2-4;x+=12)box(g,4.2,.14,1.0,x,.55,s*10.4,M.wood);
    for(let x=-W/2+8;x<W/2-6;x+=16){box(g,.2,4.2,.2,x,2.1,s*8,M.steel);box(g,1.2,.14,.4,x,4.1,s*7.6,M.neon);}
    // 선로
    box(g,W-4,.2,3.4,0,.25,s*16,M.darkSteel);
    for(const dz of [-.8,.8])box(g,W-4,.12,.12,0,.4,s*16+dz,M.steel);
  }
  const nm=textPlane('한빛역  HANBIT STATION',{w:14,h:2.2,bg:'#12325a',fg:'#f4f6f8'});
  nm.position.set(0,5.2,-6);g.add(nm);
  return {group:g,colliders:[{x:0,z:8,w:W,d:1.6},{x:0,z:2,w:26,d:1.4},{x:0,z:11,w:W,d:7},{x:0,z:-11,w:W,d:7}],size:{w:W,d:D},spawn:{x:0,z:14,yaw:Math.PI}};
}

/* ---------- 랜드마크 실내 ---------- */
function towerRoom(){
  const g=new T.Group(),W=34,D=26;
  room(g,W,D,{floor:mat(0xd9d5cb,{roughness:.22,metalness:.25}),wall:M.stone,h:8,lights:6,label:'SKY TOWER'});
  // 로비 데스크·엘리베이터 홀·표시
  box(g,10,1.3,1.6,0,.65,-4,M.darkWood);
  box(g,10.2,.12,1.8,0,1.36,-4,M.stone);
  for(let i=0;i<6;i++){
    const x=-9+i*3.6;
    box(g,2.6,3.4,.4,x,2.0,-D/2+.4,M.steel);
    box(g,2.0,2.8,.06,x,1.7,-D/2+.62,M.glass);
  }
  const up=textPlane('전망대 120F  ▲',{w:8,h:1.4,bg:'#12325a',fg:'#8fe3ff',glow:true});
  up.position.set(0,4.6,-D/2+.8);g.add(up);
  // 대리석 기둥·소파·조형물
  for(const x of [-12,12]){cyl(g,.7,.7,8,x,4,2,M.stone,16);}
  for(const [x,z] of [[-7,3],[7,3]]){box(g,5,.5,1.6,x,.45,z,M.seat);box(g,5,.8,.3,x,.9,z+.7,M.darkSteel);}
  // 높은 천장 샹들리에
  for(const z of [-3,3]){const c=new T.Mesh(new T.TorusGeometry(1.8,.09,6,28),M.neon);c.rotation.x=Math.PI/2;c.position.set(0,6.4,z);g.add(c);}
  // 전망대(엘리베이터 옆 계단으로 위층 느낌) — 유리 벽
  box(g,W-2,.2,10,0,8.2,-6,M.neonBlue);
  return {group:g,colliders:[{x:0,z:-4,w:10.4,d:2},{x:0,z:-D/2+.4,w:W,d:1},{x:-7,z:3,w:5.2,d:2},{x:7,z:3,w:5.2,d:2}],size:{w:W,d:D}};
}
function stadiumRoom(){
  const g=new T.Group(),W=70,D=54;
  // 관중석 단면 + 필드
  box(g,W-6,.2,D-8,0,.1,0,mat(0x4f8f56,{roughness:1}));
  box(g,W-14,.06,D-16,0,.22,0,mat(0x3f7a45,{roughness:1}));
  box(g,W-12,.05,.4,0,.26,0,M.white);
  for(const s of [-1,1]){
    box(g,W,1.2,4,0,.6,s*(D/2-2),mat(0xcfd4d0,{roughness:.85}));
    box(g,W,1.2,3.2,0,1.6,s*(D/2-4.4),M.seat);
    box(g,W,1.2,3.2,0,2.7,s*(D/2-6.6),M.seatRed);
  }
  // 조명·스코어보드
  for(const s of [-1,1])box(g,1.2,9,1.2,s*W/2-2,4.5,-D/2+3,M.steel);
  const sc=textPlane('한빛 2 : 1 서울',{w:16,h:4,bg:'#0b1626',fg:'#ffd45a',glow:true});
  sc.position.set(0,7,-D/2+.6);g.add(sc);
  const roof=new T.Mesh(new T.BoxGeometry(W,0.3,D),mat(0xdfe4e6,{roughness:.8}));roof.position.set(0,10,0);g.add(roof);
  return {group:g,colliders:[{x:0,z:D/2-3,w:W,d:6},{x:0,z:-D/2+3,w:W,d:6}],size:{w:W,d:D},spawn:{x:0,z:D/2-10,yaw:Math.PI}};
}
function airportRoom(){
  const g=new T.Group(),W=80,D=46;
  room(g,W,D,{floor:mat(0xdad7ce,{roughness:.35}),wall:mat(0xe4e8ea,{roughness:.7}),h:9,lights:8,label:'출발'});
  // 체크인 카운터
  for(let i=0;i<10;i++){
    const x=-W/2+7+i*7;
    box(g,5.4,1.3,1.6,x,.65,8,M.darkWood);
    box(g,5.6,.1,1.8,x,1.36,8,M.white);
    box(g,1.2,.7,.1,x+.9,1.9,8.2,mat(0x2f6fb5,{emissive:0x1f5fa5,emissiveIntensity:.4}));
    box(g,2.2,.5,.06,x-1,3.4,8.2,mat(0x0b1626));
  }
  const ck=textPlane('체크인 카운터 A ~ J',{w:12,h:1.2,bg:'#0d2b45',fg:'#eaf4ff'});
  ck.position.set(0,5.2,8.6);g.add(ck);
  // 출발 안내판
  const cv=canvasTex(1024,420,(a,W2,H)=>{
    a.fillStyle='#08131c';a.fillRect(0,0,W2,H);
    a.fillStyle='#ffd45a';a.font=`bold 48px ${KFONT}`;a.fillText('DEPARTURES · 출발',30,58);
    const rows=[['OZ 101','도쿄','10:20','탑승 12A'],['KE 703','방콕','10:45','탑승 8'],['7C 1201','제주','11:10','지연 20분'],['LJ 205','오사카','11:35','탑승 21']];
    rows.forEach((r,i)=>{a.fillStyle=i===2?'#ffb0a0':'#cfe6f5';a.font=`bold 36px ${KFONT}`;a.fillText(r[0],30,140+i*72);a.fillText(r[1],270,140+i*72);a.fillText(r[2],520,140+i*72);a.fillText(r[3],760,140+i*72);});
  });
  const board=new T.Mesh(new T.PlaneGeometry(16,6.4),new T.MeshBasicMaterial({map:cv}));
  board.position.set(0,4.6,-2);g.add(board);
  // 대기 좌석·수하물 벨트
  for(let i=0;i<8;i++){const x=-16+i*4.6;box(g,4.2,.14,1.2,x,.5,2,M.seat);for(const s of [-1,1])box(g,.16,.5,.16,x+s*1.8,.25,2,M.steel);}
  const belt=new T.Mesh(new T.TorusGeometry(6,.6,8,28),M.darkSteel);belt.rotation.x=-Math.PI/2;belt.position.set(0,.7,4);g.add(belt);
  // 유리 커튼월
  for(let i=0;i<12;i++)box(g,6,8,.2,-W/2+6+i*6.6,4,-D/2+.2,M.glass);
  return {group:g,colliders:[{x:0,z:8,w:W,d:2},{x:0,z:2,w:40,d:1.6},{x:0,z:4,w:13,d:13},{x:0,z:-D/2+.4,w:W,d:1}],size:{w:W,d:D},spawn:{x:0,z:20,yaw:Math.PI}};
}
function cityhallRoom(){
  const g=new T.Group(),W=36,D=24;
  room(g,W,D,{floor:M.stone,wall:M.stone,h:6,lights:5,label:'민원실'});
  // 민원 창구
  for(let i=0;i<8;i++){
    const x=-14+i*4;
    box(g,3.4,1.2,1.2,x,.6,4,M.darkWood);
    box(g,3.5,.1,1.4,x,1.26,4,M.white);
    box(g,1.6,.5,.06,x,1.9,4.6,mat(0x123a5c));
  }
  const s=textPlane('민원 창구 1 ~ 8 · 여권 · 주민등록',{w:14,h:1.4,bg:'#123a5c',fg:'#eaf4ff'});
  s.position.set(0,3.6,4.6);g.add(s);
  // 안내데스크·대기 의자·기둥
  box(g,8,1.2,1.4,0,.6,-6,M.stone);
  for(let i=0;i<4;i++){const z=-2+i*2.6;box(g,8,.14,1.2,0,.5,z,M.seat);}
  for(const x of [-12,12])cyl(g,.6,.6,6,x,3,0,M.stone,14);
  return {group:g,colliders:[{x:0,z:4,w:32,d:1.6},{x:0,z:-6,w:8.4,d:1.8},{x:0,z:1,w:8.4,d:8}],size:{w:W,d:D}};
}
function universityRoom(){
  const g=new T.Group(),W=40,D=30;
  room(g,W,D,{floor:M.woodFloor,wall:mat(0xe6dfcb,{roughness:.9}),h:8,lights:5,label:'본관 홀'});
  // 강당 좌석
  for(let i=0;i<8;i++){const z=-8+i*2.2;box(g,20,.14,1.0,0,.4,z,M.seatRed);box(g,20,.7,.3,0,.75,z+1,M.seatRed);}
  box(g,22,.3,.6,0,.2,9,M.stone);              // 연단
  const s=textPlane('한빛대학교 본관 대강당',{w:14,h:1.6,bg:'#123a5c',fg:'#ffe9a8'});
  s.position.set(0,4.2,-D/2+.6);g.add(s);
  for(const x of [-14,14])cyl(g,.6,.6,8,x,4,-6,M.stone,14);
  return {group:g,colliders:[{x:0,z:0,w:21,d:18},{x:0,z:9,w:22,d:1}],size:{w:W,d:D},spawn:{x:0,z:12,yaw:Math.PI}};
}
function observatoryRoom(){
  const g=new T.Group(),W=30,D=30;
  // 원형 전망대(원통 유리) — 방 대신 원형 바닥
  const floor=new T.Mesh(new T.CylinderGeometry(15,15,.3,36),mat(0xcfd6d8,{roughness:.5}));floor.position.y=-.15;g.add(floor);
  const glassWall=new T.Mesh(new T.CylinderGeometry(14.6,14.6,4.2,36,1,true),mat(0x9dc3d4,{transparent:true,opacity:.22,side:T.DoubleSide,depthWrite:false}));glassWall.position.y=2.1;g.add(glassWall);
  const roof=new T.Mesh(new T.CylinderGeometry(15.2,15.2,.4,36),mat(0xe8ece9,{roughness:.8}));roof.position.y=4.4;g.add(roof);
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2;box(g,.3,4.2,.3,Math.cos(a)*14.4,2.1,Math.sin(a)*14.4,M.steel);}
  const ring=new T.Mesh(new T.TorusGeometry(12,.12,6,40),M.steel);ring.rotation.x=-Math.PI/2;ring.position.y=1.1;g.add(ring);
  // 망원경·안내·벤치
  for(const a of [0.6,2.4,4.2]){
    const x=Math.cos(a)*8,z=Math.sin(a)*8;
    cyl(g,.18,.3,1.3,x,.65,z,M.darkSteel,10);
    const tube=new T.Mesh(new T.CylinderGeometry(.22,.28,1.8,10),M.steel);tube.rotation.z=Math.PI/2.6;tube.position.set(x,.9+ .5,z);g.add(tube);
  }
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2;box(g,3.2,.12,1.0,Math.cos(a)*11,0.5,Math.sin(a)*11,M.wood);}
  const s=textPlane('북악 전망대 · 해발 342m',{w:10,h:1.4,bg:'#12325a',fg:'#8fe3ff',glow:true});
  s.position.set(0,3.4,-14.2);g.add(s);
  return {group:g,colliders:[],size:{w:W,d:D},spawn:{x:0,z:11,yaw:Math.PI}};
}

/* ==========================================================================
   실내 호스트 — 건물별로 한 번 짓고, 들어갈 때 도시 밖 전용 칸으로 옮긴다.
   ========================================================================== */
export function createInteriorHost(scene){
  const root=new T.Group();scene.add(root);
  const cache=new Map();
  let active=null,activeRec=null,activeSlot=null,slot=0;
  const SLOT_W=140,SLOT_D=120,COLS=8;
  function slotPos(i){return {x:5200+(i%COLS)*SLOT_W,z:-2600+Math.floor(i/COLS)*SLOT_D};}

  function make(rec){
    let r;
    switch(rec.kind){
      case 'shop': r=shopRoom(rec.shop||'cafe');break;
      case 'laundromat': r=laundromatRoom();break;
      case 'lobby': r=lobbyRoom();break;
      case 'apartment': r=aptLobbyRoom();break;
      case 'house': r=houseRoom();break;
      case 'mall': r=mallRoom();break;
      case 'subway': r=subwayRoom(rec.station);break;
      case 'train': r=trainRoom();break;
      case 'landmark':
        r=rec.sub==='tower'?towerRoom():rec.sub==='stadium'?stadiumRoom():rec.sub==='airport'?airportRoom():
          rec.sub==='cityhall'?cityhallRoom():rec.sub==='university'?universityRoom():rec.sub==='observatory'?observatoryRoom():
          rec.sub==='mall'?mallRoom():lobbyRoom();
        break;
      default: r=lobbyRoom();
    }
    // 실내 전용 조명 — 도시 태양광이 벽에 가려 어두워지지 않도록
    const amb=new T.HemisphereLight(0xffffff,0x9a948a,.58);
    r.group.add(amb);
    const dir=new T.DirectionalLight(0xfff6e8,.32);
    dir.position.set(6,12,8);r.group.add(dir);
    r.group.visible=false;
    root.add(r.group);
    return r;
  }
  function keyOf(rec){return `${rec.kind}|${rec.sub||''}|${rec.shop||''}|${rec.name||''}|${rec.line||''}`;}

  return {
    root,
    open(rec){
      const key=keyOf(rec);
      let ent=cache.get(key);
      if(!ent){ent=make(rec);cache.set(key,ent);ent.slot=slot++;const p=slotPos(ent.slot);ent.group.position.set(p.x,0,p.z);}
      if(active)active.group.visible=false;
      active=ent;activeRec=rec;activeSlot=ent.group.position;
      ent.group.visible=true;
      const sp=ent.spawn||{x:0,z:(ent.size?ent.size.d/2-3:4),yaw:Math.PI};
      const sz=ent.size||{w:20,d:16};
      return {x:activeSlot.x+sp.x,z:activeSlot.z+sp.z,yaw:sp.yaw,colliders:(ent.colliders||[]).map(b=>({...b,x:b.x+activeSlot.x,z:b.z+activeSlot.z})),size:sz,
        bounds:{x0:activeSlot.x-sz.w/2+.5,x1:activeSlot.x+sz.w/2-.5,z0:activeSlot.z-sz.d/2+.5,z1:activeSlot.z+sz.d/2-.6},
        exit:{x:activeSlot.x,z:activeSlot.z+sz.d/2-.6,w:4,d:2.4},
        name:rec.name||'',kind:rec.kind,update:ent.update,train:ent.train||null,info:ent.info||''};
    },
    close(){
      if(active)active.group.visible=false;
      active=null;activeRec=null;activeSlot=null;
    },
    get isOpen(){return !!active;},
    get current(){return activeRec;},
    update(dt,t){
      if(!active)return;
      if(active.update)active.update(dt,t);
      if(active.train){
        // 전동차 진입/정차/출발
        const tr=active.train;
        if(tr.userData.z===undefined)tr.userData.z=60;
        // subwayRoom.update가 z를 시간에 따라 계산
        const bag=active.update?null:null;
      }
    },
    // 자동문 등 소품
    cache
  };
}

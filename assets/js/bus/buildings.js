import * as T from '../landing/vendor/three.module.min.js';
import {links,roads,nearestRoad,CITY,river,landmarks,depot,parkZones,metroLines,rail,railX,highwayIC,highway,landZone,openLots} from './map.js?v=20261210terrain3';
import {mat,box,cyl,rand,labelTexture} from './prims.js?v=20261210terrain3';
import {brick,tileWall,plaster,concretePanel,curtainGlass,apartmentFacade,officeFacade,storefront,awning,signBoard,ledSign,stoneLedge,roof,gravel,tactile} from './textures.js?v=20261210terrain3';
import {Y,offsetPoly} from './roads.js?v=20261210terrain3';

/* ==========================================================================
   건물 — 개성 있는 7가지 유형 + 모든 가로변 건물 실내 출입
   배치는 점유 그리드로 보장한다: 도로·건물·공원 위에 겹쳐 놓지 않는다.
   ========================================================================== */
const CELL=1.5; // 1.5m 점유 그리드 — 4m 골목 양옆에 건물이 바짝 붙을 수 있다
/* 햇살빨래방 자리 — 중앙대로 남쪽, 경인로 동쪽 (건물 배치 전에 미리 비워 둔다) */
const LAUNDRO={x:-393,z:-30};
const GX=Math.ceil((CITY.x1-CITY.x0)/CELL)+2,GZ=Math.ceil((CITY.z1-CITY.z0)/CELL)+2;
const grid=new Uint8Array(GX*GZ);
const gidx=(x,z)=>Math.floor((x-CITY.x0)/CELL)+Math.floor((z-CITY.z0)/CELL)*GX;

export function buildBuildings(world,B,ctx){
  const {colliders,facilities,enterables,addTree}=ctx;
  const occupied=(ctx.occupied&&ctx.occupied.length===GX*GZ)?ctx.occupied:new Uint8Array(GX*GZ);
  occupied.fill(0);

  /* ---------- 점유 마킹 ---------- */
  const markRect=(x,z,w,d,val=1)=>{
    const x0=Math.floor((x-w/2-CITY.x0)/CELL),x1=Math.ceil((x+w/2-CITY.x0)/CELL);
    const z0=Math.floor((z-d/2-CITY.z0)/CELL),z1=Math.ceil((z+d/2-CITY.z0)/CELL);
    for(let ix=Math.max(0,x0);ix<Math.min(GX,x1);ix++)for(let iz=Math.max(0,z0);iz<Math.min(GZ,z1);iz++)occupied[ix+iz*GX]=Math.max(occupied[ix+iz*GX],val);
  };
  const markCircle=(x,z,r,val=1)=>{
    const x0=Math.floor((x-r-CITY.x0)/CELL),x1=Math.ceil((x+r-CITY.x0)/CELL);
    const z0=Math.floor((z-r-CITY.z0)/CELL),z1=Math.ceil((z+r-CITY.z0)/CELL);
    for(let ix=Math.max(0,x0);ix<Math.min(GX,x1);ix++)for(let iz=Math.max(0,z0);iz<Math.min(GZ,z1);iz++){
      const cx=CITY.x0+(ix+.5)*CELL,cz=CITY.z0+(iz+.5)*CELL;
      if(Math.hypot(cx-x,cz-z)<r)occupied[ix+iz*GX]=Math.max(occupied[ix+iz*GX],val);
    }
  };
  const free=(x,z,w,d)=>{
    if(['forest','vacant'].includes(landZone(x,z,Math.hypot(w,d)/2)))return false;
    const x0=Math.floor((x-w/2-CITY.x0)/CELL),x1=Math.ceil((x+w/2-CITY.x0)/CELL);
    const z0=Math.floor((z-d/2-CITY.z0)/CELL),z1=Math.ceil((z+d/2-CITY.z0)/CELL);
    if(x0<1||z0<1||x1>=GX-1||z1>=GZ-1)return false;
    for(let ix=x0;ix<x1;ix++)for(let iz=z0;iz<z1;iz++)if(occupied[ix+iz*GX])return false;
    return true;
  };

  // 도로변(보도 바깥 2.2m까지) 점유
  for(const r of roads){
    const len=r.len,ux=(r.b[0]-r.a[0])/len,uz=(r.b[1]-r.a[1])/len;
    const pad=r.w<5.4?0.3:r.w<8.2?1.2:2.6;
    for(let t=0;t<=len;t+=CELL*.7){
      const x=r.a[0]+ux*t,z=r.a[1]+uz*t;
      markCircle(x,z,r.w/2+pad);
    }
  }
  // 특수 구역
  markRect(depot.x,depot.z,depot.w+26,depot.d+24);
  for(const L of landmarks)markRect(L.x,L.z,L.w+34,L.d+34);
  for(const p of parkZones)markRect(p.x,p.z,p.w,p.d);
  for(let z=rail.from;z<=rail.to;z+=6)markCircle(railX(z),z,14);
  markRect((river.x0+river.x1)/2,0,river.x1-river.x0+40,1700);
  for(const ic of highwayIC)markCircle(ic.x,180,90);
  // 지하철 출입구 자리
  for(const ln of metroLines)for(const st of ln.stations){
    markCircle(st.ex||st.x,st.ez||st.z,11);
    if(st.type==='cut')markCircle(st.x,st.z,40);
    else if(st.type==='elev')markCircle(st.x,st.z,36);
    else if(st.type==='yard')markRect(st.x,st.z,120,70);
  }
  markRect(LAUNDRO.x,LAUNDRO.z,LAUNDRO.w+16,LAUNDRO.d+16);

  /* ---------- 재질 팔레트 ---------- */
  const facades=[
    mat(0xffffff,{map:brick(0),roughness:.93}),mat(0xffffff,{map:brick(1),roughness:.93}),mat(0xffffff,{map:brick(3),roughness:.93}),
    mat(0xffffff,{map:tileWall('#dcd6c6'),roughness:.86}),mat(0xffffff,{map:tileWall('#c3c7c1'),roughness:.86}),
    mat(0xffffff,{map:tileWall('#c8b49d'),roughness:.88}),mat(0xffffff,{map:concretePanel(),roughness:.9}),
    mat(0xffffff,{map:plaster('#ded5c2'),roughness:.92}),mat(0xffffff,{map:plaster('#cfc0ad'),roughness:.92}),
    mat(0xffffff,{map:apartmentFacade('#d3cbb9'),roughness:.85}),mat(0xffffff,{map:apartmentFacade('#c1b7a4'),roughness:.85}),
    mat(0xffffff,{map:officeFacade(),roughness:.7}),mat(0xffffff,{map:curtainGlass(),roughness:.34,metalness:.3})
  ];
  const roofTop=mat(0x6f757a,{map:roof(),roughness:.95});
  const trimWhite=mat(0xe9e7e0,{roughness:.8});
  const trimDark=mat(0x3f4750,{roughness:.6});
  const acM=mat(0xd3d5d1,{roughness:.72});
  const glassM=mat(0x86a8ba,{roughness:.22,metalness:.4});
  const darkGlass=mat(0x2f4a5e,{roughness:.2,metalness:.45});
  const woodM=mat(0x8a6746,{roughness:.9});
  const roofTileM=mat(0x8a4b3c,{roughness:.85});
  const roofTileM2=mat(0x4a5a66,{roughness:.85});
  const shutM=mat(0x9aa0a2,{metalness:.4,roughness:.6});
  const signMats=[
    ['햇살빨래방','#f3efe3','#2a5a74'],['온기 세탁소','#e9f3f7','#2b5f7a'],['청춘 카페','#2a211b','#f2cf8a'],
    ['별빛 분식','#8d2f2f','#ffe9b0'],['국수 한 그릇','#f0e6cf','#7a2f22'],['싱싱 청과','#1f6f3f','#f3f8e8'],
    ['종합 철물','#3b4750','#f0d27a'],['행복 부동산','#123a5c','#8fd0ff'],['서울 약국','#1f7a58','#f2fbf5'],
    ['골목 서점','#4a3526','#f0dcae'],['미소 미용실','#7a2f5b','#ffd8ea'],['바삭 치킨','#8a3a1f','#ffd98a'],
    ['한빛 편의점','#0d5a4a','#d8fff2'],['우리 빵집','#6b4423','#ffe6b8'],['동네 정육','#8e3b46','#ffe4e0']
  ].map(([t,bg,fg])=>{const tx=signBoard(t,bg,fg,{w:1024,h:192,sub:''});return new T.MeshBasicMaterial({map:tx,transparent:true});});
  const shopKinds=['laundromat','cafe','market','convenience','restaurant','bakery','hardware','pharmacy'];
  const shopMats=shopKinds.map(k=>{const m=new T.MeshBasicMaterial({map:storefront(k)});m.userData.base=.5;return m;});
  const awningMats=[awning('#c8403a','#f3ede0'),awning('#2f6fb5','#eef3f7'),awning('#2e8a5a','#f0f5e9'),awning('#d99a2b','#f7f0dd')].map(t=>mat(0xffffff,{map:t,roughness:.85}));

  /* 박공지붕 인스턴싱 */
  const gableParts=[];
  function gable(x,y,z,w,h,d,ry,m){gableParts.push({x,y,z,w,h,d,ry,m});}

  /* ==========================================================================
     건물 유형
     ========================================================================== */
  function facadeFor(i){return facades[i%facades.length];}
  function rooftop(x,z,w,d,h,kind){
    B.box(roofTop,x,h+.16,z,w+.5,.32,d+.5);
    B.box(trimWhite,x,h+.02,z,w+.9,.18,d+.9);
    // 난간
    for(const s of [-1,1]){
      B.box(trimWhite,x+s*(w/2-.06),h+.55,z,.12,.8,d+.2);
      B.box(trimWhite,x,h+.55,z+s*(d/2-.06),w+.2,.8,.12);
    }
    if(kind==='office'||kind==='apartment'){
      // 냉각탑·물탱크·헬리패드
      const n=2+Math.floor(rand()*3);
      for(let i=0;i<n;i++)B.box(acM,x+(rand()-.5)*w*.5,h+.9,z+(rand()-.5)*d*.5,2.2+rand()*2,.9,1.6+rand()*1.4);
      if(rand()<.55){B.cyl(acM,x+w*.18,h+1.6,z-d*.14,2.4,2.6);B.cyl(trimDark,x+w*.18,h+2.95,z-d*.14,2.6,.18);}
      if(w>20&&rand()<.4){const hx=x-w*.16,hz=z+d*.16;B.cyl(mat(0x4a5258),hx,h+.05,hz,7,.1,20);B.cyl(mat(0xf2f2e6),hx,h+.08,hz,6,.06,20);B.cyl(mat(0xf2f2e6),hx,h+.09,hz,1.1,.08,14);}
      if(rand()<.5)B.cyl(trimDark,x-w*.2,h+3.2,z+d*.1,.08,6);
    }else if(kind==='house'||kind==='villa'){
      B.cyl(acM,x+w*.2,h+.9,z-d*.2,1.4,1.4);
      if(rand()<.4)B.cyl(mat(0x6c7a86),x-w*.2,h+1.4,z+d*.2,1.0,2.0);
    }
  }

  function storefrontStrip(cx,cz,ry,width,kindIdx,h){
    const s=Math.floor(rand()*shopMats.length);
    const depth=0.06;
    const nx=Math.sin(ry),nz=Math.cos(ry);
    B.plane(shopMats[s],cx+nx*depth,1.62,cz+nz*depth,width,2.55,0,ry,0);
    // 어닝
    B.box(awningMats[s%awningMats.length],cx+nx*.7,3.02,cz+nz*.7,width*.96,.12,1.4,ry);
    // 간판
    const sm=signMats[Math.floor(rand()*signMats.length)];
    B.plane(sm,cx+nx*.12,3.82,cz+nz*.12,Math.min(width*.92,7),1.1,0,ry,0);
    // 출입문
    B.box(trimDark,cx+nx*.05,1.3,cz+nz*.05,1.5,2.2,.12,ry);
    B.box(mat(0xfff2c8,{emissive:0xffe9b0,emissiveIntensity:.5}),cx+nx*.05,2.45,cz+nz*.05,1.4,.16,.1,ry);
    return {kind:shopKinds[s%shopKinds.length],name:signMats.indexOf(sm)};
  }

  /* 가로변 상가건물 — 2~4층, 1층 상점 + 위층 사무/주거 */
  function shopBuilding(x,z,w,d,ry,front,idx){
    const floors=2+Math.floor(rand()*3);
    const fh=3.4,h=floors*fh;
    const m=facadeFor(idx);
    B.box(mat(0xc3bfb4,{roughness:.9}),x,Y.pad-.07,z,w+3.4,.14,d+3.4,ry);
    B.box(m,x,h/2+Y.pad,z,w,h,d,ry);
    B.box(trimWhite,x,Y.pad+.25,z,w+.3,.5,d+.3,ry);
    for(let f=1;f<floors;f++)B.box(trimWhite,x,Y.pad+f*fh,z,w+.22,.14,d+.22,ry);
    rooftop(x,z,w,d,h,floors>2?'villa':'house');
    // 상점 정면
    const info=storefrontStrip(front.x,front.z,front.ry,Math.min(w*.78,8.4),idx,h);
    // 위층 창
    for(let f=1;f<floors;f++)for(let i=-1;i<=1;i++){
      const off=i*w*.28;
      B.box(darkGlass,front.x+Math.cos(front.ry)*off+Math.sin(front.ry)*.06,Y.pad+f*fh+1.5,front.z-Math.sin(front.ry)*off+Math.cos(front.ry)*.06,2.0,1.5,.1,front.ry);
    }
    // 측면 창
    for(let f=1;f<floors;f++)for(const s of [-1,1])B.box(darkGlass,x+Math.sin(ry+Math.PI/2)*s*(w/2+.05),Y.pad+f*fh+1.5,z+Math.cos(ry+Math.PI/2)*s*(w/2+.05),1.6,1.4,.08,ry+Math.PI/2);
    // L자·ㄷ자 날개 (25%) — 직각으로 붙은 부속동
    let wingW=0,wingD=0;
    if(rand()<.25&&w>11){
      wingW=w*.55;wingD=d*.8;
      const ox=Math.sin(ry+Math.PI/2)*(w/2+wingW/2-.6),oz=Math.cos(ry+Math.PI/2)*(w/2+wingW/2-.6);
      B.box(m,x+ox,(floors-1)*fh/2+Y.pad,z+oz,wingW,(floors-1)*fh,wingD,ry);
      B.box(roofTop,x+ox,(floors-1)*fh+Y.pad,z+oz,wingW+.4,.3,wingD+.4,ry);
      for(let f=1;f<floors;f++)B.box(trimWhite,x+ox,Y.pad+f*fh,z+oz,wingW+.2,.12,wingD+.2,ry);
      wingW=Math.abs(ox)+wingW/2;wingD=Math.abs(oz)+wingD/2;
    }
    colliders.push({x,z,w:w+.4+Math.abs(wingW)*1.2,d:d+.4+Math.abs(wingD)*1.2,ry});
    enterables.push({kind:'shop',shop:info.kind,x:front.x,z:front.z,ry,doorX:front.x+Math.sin(front.ry)*.9,doorZ:front.z+Math.cos(front.ry)*.9,w,d,name:info.kind});
    return h;
  }

  /* 사무 타워 — 계단식 세트백 + 유리 커튼월 + 헬리패드 */
  function officeTower(x,z,w,d,ry,front,idx){
    const baseH=14+rand()*10,tier1=10+rand()*12,tier2=8+rand()*10;
    B.box(mat(0xc9c5ba,{roughness:.9}),x,Y.pad-.07,z,w+5,.14,d+5,ry);
    B.box(mat(0xffffff,{map:officeFacade(),roughness:.68}),x,baseH/2+Y.pad,z,w,baseH,d,ry);
    for(let f=1;f<Math.floor(baseH/3.6);f++)B.box(trimWhite,x,Y.pad+f*3.6,z,w+.16,.1,d+.16,ry);
    // 2단 세트백
    const w2=w*.74,d2=d*.74;
    B.box(mat(0xffffff,{map:curtainGlass(),roughness:.3,metalness:.3}),x+w*.06,baseH+tier1/2,z-d*.04,w2,tier1,d2,ry);
    const w3=w*.5,d3=d*.5;
    B.box(mat(0xffffff,{map:curtainGlass(),roughness:.3,metalness:.3}),x+w*.02,baseH+tier1+tier2/2,z,w3,tier2,d3,ry);
    rooftop(x,z,w3,d3,baseH+tier1+tier2,'office');
    // 로비 캐노피 + 회전문
    const nx=Math.sin(front.ry),nz=Math.cos(front.ry);
    B.box(glassM,front.x+nx*1.2,Y.pad+3.6,front.z+nz*1.2,Math.min(w*.7,18),.28,6,front.ry);
    B.box(darkGlass,front.x+nx*.1,Y.pad+2.4,front.z+nz*.1,Math.min(w*.6,15),4.6,.2,front.ry);
    for(const s of [-1,1])B.box(trimDark,front.x+nx*1.2+Math.cos(front.ry)*s*3.4,Y.pad+1.9,front.z+nz*1.2-Math.sin(front.ry)*s*3.4,.28,3.8,.28);
    colliders.push({x,z,w:w+.5,d:d+.5,ry});
    enterables.push({kind:'lobby',x:front.x,z:front.z,ry,doorX:front.x+nx*1.4,doorZ:front.z+nz*1.4,w,d,name:'오피스 로비'});
    return baseH+tier1+tier2;
  }

  /* 아파트 — 판상형 + 발코니 그리드 + 옥상 물탱크 */
  function apartment(x,z,w,d,ry,front,idx){
    const floors=9+Math.floor(rand()*8),fh=2.9,h=floors*fh;
    B.box(mat(0xbdb9ae,{roughness:.9}),x,Y.pad-.07,z,w+4,.14,d+4,ry);
    const m=mat(0xffffff,{map:apartmentFacade(idx%2?'#d3cbb9':'#c1b7a4'),roughness:.86});
    B.box(m,x,h/2+Y.pad,z,w,h,d,ry);
    // 세대별 발코니
    const cols=Math.max(3,Math.floor(w/4.4));
    for(let f=1;f<floors;f++)for(let c=0;c<cols;c++){
      const off=(c-(cols-1)/2)*(w/cols);
      B.box(trimWhite,x+Math.cos(ry)*off+f0(ry),Y.pad+f*fh,z-Math.sin(ry)*off+f1(ry),w/cols*.62,.9,.7,ry);
      B.box(darkGlass,x+Math.cos(ry)*off+f0(ry),Y.pad+f*fh+1.35,z-Math.sin(ry)*off+f1(ry),w/cols*.52,1.3,.1,ry);
    }
    function f0(r){return Math.sin(r)*(d/2+.35);}
    function f1(r){return Math.cos(r)*(d/2+.35);}
    // 코어·계단실
    B.box(m,x+w*.34,h/2+Y.pad,z,w*.16,h+2,d*.7,ry);
    rooftop(x,z,w,d,h,'apartment');
    B.box(trimWhite,front.x,Y.pad+2.4,front.z,Math.min(w*.5,10),.3,4,front.ry);
    B.box(darkGlass,front.x,Y.pad+1.3,front.z,4.4,2.6,.16,front.ry);
    colliders.push({x,z,w:w+.4,d:d+.4,ry});
    enterables.push({kind:'apartment',x:front.x,z:front.z,ry,doorX:front.x+Math.sin(front.ry)*1.2,doorZ:front.z+Math.cos(front.ry)*1.2,w,d,name:'아파트 1단지'});
    return h;
  }

  /* 빌라·주택 — 박공지붕, 계단식, 담장·정원 */
  function house(x,z,w,d,ry,front,idx,villa){
    const floors=villa?3+Math.floor(rand()*2):2,h=floors*3.0;
    const m=facadeFor(idx);
    B.box(m,x,h/2+Y.pad,z,w,h,d,ry);
    if(villa){
      // 계단식 세트백
      B.box(m,x,h+h*.2,z,w*.8,h*.4,d*.8,ry);
      gable(x,h+h*.4,z,w*.86,2.2+rand()*1.6,d*.86,ry,rand()<.5?roofTileM:roofTileM2);
    }else{
      gable(x,h,z,w+.9,2.6+rand()*1.2,d+.9,ry,rand()<.5?roofTileM:roofTileM2);
    }
    // 창·문·발코니
    for(let f=0;f<floors;f++)for(const s of [-1,1])B.box(darkGlass,x+Math.cos(ry)*s*w*.26+Math.sin(ry)*(d/2+.06),Y.pad+f*3+.9+1.2,z-Math.sin(ry)*s*w*.26+Math.cos(ry)*(d/2+.06),1.5,1.4,.08,ry);
    B.box(darkGlass,front.x,Y.pad+1.2,front.z,1.4,2.3,.14,front.ry);
    B.box(woodM,front.x+Math.sin(front.ry)*1.4,Y.pad+2.9,front.z+Math.cos(front.ry)*1.4,2.6,.16,1.6,front.ry);
    // 담장
    for(const s of [-1,1])B.box(mat(0xc9bfa8),x+Math.cos(ry)*s*(w/2+1.6),Y.pad+.55,z-Math.sin(ry)*s*(w/2+1.6),.22,1.1,d+3,ry);
    colliders.push({x,z,w:w+.4,d:d+.4,ry});
    enterables.push({kind:'house',x:front.x,z:front.z,ry,doorX:front.x+Math.sin(front.ry)*1.6,doorZ:front.z+Math.cos(front.ry)*1.6,w,d,name:'주택'});
    return h;
  }

  /* 유리 아트리움 상가 — 커튼월 + 아케이드 */
  function atriumMall(x,z,w,d,ry,front,idx){
    const h=10+rand()*6;
    B.box(mat(0xffffff,{map:curtainGlass(),roughness:.28,metalness:.3}),x,h/2+Y.pad,z,w,h,d,ry);
    // 아케이드 기둥
    for(let i=-1;i<=1;i++)B.box(trimWhite,front.x+Math.cos(front.ry)*i*w*.3,Y.pad+2.8,front.z-Math.sin(front.ry)*i*w*.3,1.1,5.6,1.1,front.ry);
    B.box(mat(0xe8ecec),front.x+Math.sin(front.ry)*.9,Y.pad+5.7,front.z+Math.cos(front.ry)*.9,w*.94,.3,3.4,front.ry);
    // 유리 지붕
    B.box(glassM,x,h+.9,z,w*.8,.3,d*.8,ry);
    B.box(trimWhite,x,h+1.15,z,w*.84,.12,d*.84,ry);
    const s=Math.floor(rand()*signMats.length);
    B.plane(signMats[s],front.x+Math.sin(front.ry)*.2,Y.pad+7.4,front.z+Math.cos(front.ry)*.2,Math.min(w*.7,10),1.5,0,front.ry,0);
    B.box(darkGlass,front.x,Y.pad+1.6,front.z,w*.6,3.2,.2,front.ry);
    colliders.push({x,z,w:w+.4,d:d+.4,ry});
    enterables.push({kind:'mall',x:front.x,z:front.z,ry,doorX:front.x+Math.sin(front.ry)*1.4,doorZ:front.z+Math.cos(front.ry)*1.4,w,d,name:'아트리움 상가'});
    return h;
  }

  /* 필로티 주거·상가 — 1층이 뚫린 기둥 구조 */
  function piloti(x,z,w,d,ry,front,idx){
    const floors=4+Math.floor(rand()*3),h=floors*3.2;
    const m=facadeFor(idx);
    // 상부 매스
    B.box(m,x,3.6+h/2+Y.pad,z,w,h,d,ry);
    // 기둥
    for(let i=-1;i<=1;i++)for(const s of [-1,1])B.box(trimWhite,x+Math.cos(ry)*i*w*.36+Math.sin(ry)*s*d*.36,Y.pad+1.8,z-Math.sin(ry)*i*w*.36+Math.cos(ry)*s*d*.36,.55,3.6,.55,ry);
    B.box(trimWhite,x,Y.pad+3.55,z,w+.3,.4,d+.3,ry);
    // 1층 상점
    storefrontStrip(front.x,front.z,front.ry,Math.min(w*.7,7.5),idx,h);
    for(let f=1;f<floors;f++)for(let i=-1;i<=1;i++)B.box(darkGlass,front.x+Math.cos(front.ry)*i*w*.28+Math.sin(front.ry)*.06,Y.pad+3.6+f*3.2,z+Math.cos(front.ry)*.06-Math.sin(front.ry)*i*w*.28,1.8,1.4,.1,front.ry);
    rooftop(x,z,w,d,3.6+h,'office');
    colliders.push({x,z,w:w+.4,d:d+.4,ry});
    enterables.push({kind:'shop',shop:'cafe',x:front.x,z:front.z,ry,doorX:front.x+Math.sin(front.ry)*.9,doorZ:front.z+Math.cos(front.ry)*.9,w,d,name:'카페'});
    return 3.6+h;
  }

  /* ---------- 배치 ---------- */
  const stats={try:0,free:0,placed:0};
  function place(link,side,t,idx,kind){
    stats.try++;
    const a=[link.pts[0][0],link.pts[0][1]];
    // 링크 위 점
    let acc=0,p=null,dir=[0,1];
    for(let i=1;i<link.pts.length;i++){
      const segLen=Math.hypot(link.pts[i][0]-link.pts[i-1][0],link.pts[i][1]-link.pts[i-1][1]);
      if(t<=acc+segLen||i===link.pts.length-1){
        const u=(t-acc)/Math.max(.001,segLen);
        p=[link.pts[i-1][0]+(link.pts[i][0]-link.pts[i-1][0])*u,link.pts[i-1][1]+(link.pts[i][1]-link.pts[i-1][1])*u];
        dir=[(link.pts[i][0]-link.pts[i-1][0])/segLen,(link.pts[i][1]-link.pts[i-1][1])/segLen];
        break;
      }
      acc+=segLen;
    }
    if(!p)return;
    const nx=-dir[1]*side,nz=dir[0]*side;
    const lw=link.wAt?link.wAt(t):link.w;
    const narrow=lw<5.4;
    const sw=narrow?3.6:lw<8.2?1.2:link.type==='old'?1.5:3.0;
    const gap=narrow?0.4:1.6;
    const setback=lw/2+sw+(narrow?0:2.0);
    const ry=Math.atan2(-nx,-nz);         // 정면이 도로를 향한다
    const w=narrow?(kind==='house'?4.8+rand()*2.2:5.6+rand()*3.0):(kind==='house'?8.5:kind==='villa'?11:12+rand()*7);
    const d=narrow?7.4+rand()*3.4:(kind==='house'?9:kind==='villa'?12:11+rand()*7);
    const cx=p[0]+nx*(setback+d/2),cz=p[1]+nz*(setback+d/2);
    if(!free(cx,cz,w+gap,d+gap))return;
    stats.free++;
    if(Math.hypot(cx-0,cz-0)>50&&cx>river.x0-16&&cx<river.x1+16)return;
    const front={x:cx-nx*(d/2),z:cz-nz*(d/2),ry};
    const h=kind==='office'?officeTower(cx,cz,w,d,ry,front,idx)
      :kind==='apartment'?apartment(cx,cz,w,d,ry,front,idx)
      :kind==='mall'?atriumMall(cx,cz,w,d,ry,front,idx)
      :kind==='piloti'?piloti(cx,cz,w,d,ry,front,idx)
      :kind==='house'?house(cx,cz,w,d,ry,front,idx,false)
      :kind==='villa'?house(cx,cz,w,d,ry,front,idx,true)
      :shopBuilding(cx,cz,w,d,ry,front,idx);
    markRect(cx,cz,w+(narrow?1.2:3),d+(narrow?1.2:3));
    stats.placed++;
    facilities.push({kind:'building',name:'',x:cx,z:cz,w,d,h});
    /* 골목 뒤채 — 블록 안쪽을 한 겹 더 채워 대림동처럼 다닥다닥하게 */
    if(narrow&&rand()<.62){
      const bw=6.2+rand()*2.6,bd=6.4+rand()*2.8;
      const bset=setback+d+2.4;
      const bx=p[0]+nx*(bset+bd/2),bz=p[1]+nz*(bset+bd/2);
      if(free(bx,bz,bw+.4,bd+.4)){
        const bh=3+rand()*5;
        const bm=facadeFor(idx+3);
        B.box(mat(0xc3bfb4,{roughness:.9}),bx,Y.pad-.07,bz,bw+1.6,.14,bd+1.6,ry);
        B.box(bm,bx,Y.pad+bh/2,bz,bw,bh,bd,ry);
        rooftop(bx,bz,bw,bd,bh,rand()<.5?'house':'villa');
        colliders.push({x:bx,z:bz,w:bw+.3,d:bd+.3,ry});
        markRect(bx,bz,bw+1.2,bd+1.2);
        stats.placed++;
        facilities.push({kind:'building',name:'',x:bx,z:bz,w:bw,d:bd,h:bh});
      }
    }
    // 옥상 간판(도로 쪽)
    if(h>18&&rand()<.5){
      const t=signMats[Math.floor(rand()*signMats.length)];
      B.plane(t,front.x+Math.sin(front.ry)*.3,h-1.5,front.z+Math.cos(front.ry)*.3,Math.min(w*.7,8),1.3,0,front.ry,0);
    }
  }

  let idx=0;
  /* 1) 가로변 건물 — 모든 도로(골목 포함)의 양쪽 */
  for(const link of links){
    if(link.type==='highway'||link.type==='ramp'||link.noSidewalk)continue;
    if(link.bridge)continue;
    const total=link.total;
    const step=link.w<5.4?7.5:link.type==='alley'?12:16;
    for(const side of [-1,1]){
      for(let t=link.w<5.4?5:12;t<total-(link.w<5.4?5:12);t+=step){
        const r=rand();
        const kind=['mountain','south','airport'].includes(link.district)&&link.type!=='city'?(r<.65?'house':r<.9?'villa':'shop'):['nw','se'].includes(link.district)&&link.w>=12?(r<.50?'apartment':r<.7?'office':r<.85?'mall':'shop'):link.w<5.4?(r<.42?'shop':r<.72?'house':'villa')
          :link.type==='alley'?(r<.5?'house':r<.8?'villa':'shop')
          :link.type==='old'?(r<.35?'house':r<.7?'villa':'shop')
          :link.type==='avenue'?(r<.3?'office':r<.5?'apartment':r<.72?'mall':'shop')
          :(r<.18?'office':r<.34?'apartment':r<.46?'mall':r<.58?'piloti':'shop');
        place(link,side,t+(rand()-.5)*5,idx++,kind);
      }
    }
  }
  /* 2) 블록 내부 — 비어 있는 곳을 채운다 */
  for(let x=CITY.x0+40;x<CITY.x1-30;x+=19)for(let z=CITY.z0+30;z<CITY.z1-30;z+=19){
    if(x>river.x0-20&&x<river.x1+20)continue;
    const xx=x+(rand()-.5)*7,zz=z+(rand()-.5)*7;
    if(landZone(xx,zz)==='forest'||landZone(xx,zz)==='vacant')continue;
    if(!free(xx,zz,20,20))continue;
    if(rand()<.035){addTree(xx,zz,.9+rand()*.5);continue;}
    const rural=landZone(xx,zz)==='suburb';
    if(rural&&rand()<.82){addTree(xx,zz,1+rand()*.7);continue;}
    const r=rand();
    const kind=rural?(r<.78?'house':'villa'):r<.34?'apartment':r<.55?'villa':r<.7?'house':r<.85?'shop':'office';
    const w=kind==='house'?8+rand()*3:12+rand()*9,d=kind==='house'?9+rand()*3:12+rand()*9;
    if(!free(xx,zz,w+3,d+3))continue;
    const ry=Math.floor(rand()*4)*Math.PI/2+ (rand()-.5)*.3;
    const nx=Math.sin(ry+Math.PI),nz=Math.cos(ry+Math.PI);
    const front={x:xx+nx*(d/2),z:zz+nz*(d/2),ry:ry+Math.PI};
    const h=kind==='office'?officeTower(xx,zz,w,d,ry,front,idx++)
      :kind==='apartment'?apartment(xx,zz,w,d,ry,front,idx++)
      :kind==='shop'?shopBuilding(xx,zz,w,d,ry,front,idx++)
      :house(xx,zz,w,d,ry,front,idx++,kind==='villa');
    markRect(xx,zz,w+3,d+3);
    facilities.push({kind:'building',name:'',x:xx,z:zz,w,d,h});
  }

  /* 햇살빨래방 — 간선 101 중앙시장 앞의 특별 상가(직접 만든 쇼케이스) */
  buildLaundromat(world,B,colliders,enterables,facilities,{markRect,free,signMats,awningMats,shopMats,glassM,trimWhite,trimDark,metalM:shutM,roofTop});

  /* 박공지붕 인스턴싱 */
  flushGables(world,gableParts);
  return {grid,markRect,markCircle,free,stats};
}

/* ---------- 박공지붕 지오메트리 ---------- */
let GABLE_GEO=null;
function gableGeometry(){
  if(GABLE_GEO)return GABLE_GEO;
  // 단위 박공: 폭 1, 높이 1, 길이 1. 지붕면 2 + 박공면 2
  const p=[],n=[],uv=[],idx=[];
  const push=(x,y,z,nx,ny,nz,u,v)=>{p.push(x,y,z);n.push(nx,ny,nz);uv.push(u,v);};
  // 앞 지붕면
  push(-.5,0,-.5,0,.7,-.7,0,0);push(.5,0,-.5,0,.7,-.7,1,0);push(0,1,-.5,0,.7,-.7,.5,1);
  // 뒤 지붕면
  push(-.5,0,.5,0,.7,.7,0,0);push(0,1,.5,0,.7,.7,.5,1);push(.5,0,.5,0,.7,.7,1,0);
  // 좌 박공
  push(-.5,0,-.5,-1,0,0,0,0);push(-.5,0,.5,-1,0,0,1,0);push(-.5,1,0,-1,0,0,.5,1);
  // 우 박공
  push(.5,0,-.5,1,0,0,0,0);push(.5,1,0,1,0,0,.5,1);push(.5,0,.5,1,0,0,1,0);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  GABLE_GEO=g;return g;
}
const _gm=new T.Matrix4(),_gq=new T.Quaternion(),_gp=new T.Vector3(),_gs=new T.Vector3(),_ge=new T.Euler();
function flushGables(world,parts){
  if(!parts.length)return;
  const byMat=new Map();
  for(const q of parts){let a=byMat.get(q.m);if(!a)byMat.set(q.m,a=[]);a.push(q);}
  for(const [m,arr] of byMat){
    const im=new T.InstancedMesh(gableGeometry(),m,arr.length);
    arr.forEach((q,i)=>{
      _gp.set(q.x,q.y,q.z);_ge.set(0,q.ry||0,0);_gq.setFromEuler(_ge);_gs.set(q.w,q.h,q.d);
      _gm.compose(_gp,_gq,_gs);im.setMatrixAt(i,_gm);
    });
    im.instanceMatrix.needsUpdate=true;im.castShadow=false;im.receiveShadow=true;
    world.add(im);
  }
}

/* ==========================================================================
   햇살빨래방 — 유리 너머 세탁기가 보이는 2층 벽돌 상가 + 실내 출입
   ========================================================================== */
function buildLaundromat(world,B,colliders,enterables,facilities,M){
  const x=LAUNDRO.x,z=LAUNDRO.z,w=26,d=17,h=9.2;
  const brickM=mat(0xffffff,{map:brick(3),roughness:.9});
  B.box(brickM,x,h/2+Y.pad,z,w,h,d);
  B.box(M.trimWhite,x,h+.3,z,w+.6,.6,d+.6);
  B.box(mat(0xd9d2c2),x,h+.65,z,w+.9,.3,d+.9);
  for(let i=0;i<4;i++){
    const wx=x-w/2+3.6+i*6.2;
    B.box(M.trimDark,wx,6.6,z-d/2-.11,2.9,2.1,.16);
    B.box(M.glassM,wx,6.6,z-d/2-.21,2.5,1.7,.1);
    B.box(M.trimWhite,wx,5.5,z-d/2-.23,3.2,.16,.4);
  }
  // 1층 대형 유리 3면 + 세탁기 실루엣
  const front=-d/2-.12;
  for(let i=0;i<3;i++)B.plane(M.shopMats[0],x-w/2+4.6+i*8.0,1.62,z+front-0.02,7.0,2.95,0,Math.PI,0);
  for(let i=0;i<4;i++)B.box(M.trimDark,x-w/2+1.2+i*7.6,1.6,z+front,.26,3.2,.26);
  B.box(M.trimDark,x,3.24,z+front,w-.6,.3,.4);
  B.box(M.awningMats[0],x-5.0,3.46,z+front-.95,11.4,.16,2.1);
  B.box(M.awningMats[0],x-5.0,3.2,z+front-1.9,11.4,.5,.12);
  // 네온 간판
  const signTex=signBoard('햇살빨래방','#123c52','#ffe9a8',{sub:'SELF LAUNDRY · 24H',w:1024,h:192,glow:true});signTex.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(11.5,2.1),new T.MeshBasicMaterial({map:signTex,transparent:true}));
  sign.position.set(x-3.8,4.75,z+front-.45);sign.rotation.y=Math.PI;world.add(sign);
  const neon=new T.Mesh(new T.PlaneGeometry(6.4,1.15),new T.MeshBasicMaterial({map:ledSign('세탁 · 건조 · 24시간','#ff8a4d')}));
  neon.position.set(x+5.6,4.7,z+front-.4);neon.rotation.y=Math.PI;world.add(neon);
  const roofSign=new T.Mesh(new T.PlaneGeometry(9.4,1.7),new T.MeshBasicMaterial({map:signBoard('햇살빨래방','#f4efe2','#1d4f68',{w:1024,h:192})}));
  roofSign.position.set(x,h+1.7,z+front+.4);roofSign.rotation.y=Math.PI;world.add(roofSign);
  for(const s of [-1,1])B.box(M.trimDark,x+s*4.4,h+1.0,z+front+.4,.14,2.3,.14);
  // 야외 의자·수레·화분
  for(const px of [x-8.4,x+8.4]){B.box(mat(0x3d6fb0),px,.58,z+front-2.0,1.15,.1,.62);B.box(M.trimDark,px,.32,z+front-2.0,.08,.5,.5);}
  for(const px of [x-10.4,x-2.8,x+3.6]){B.box(mat(0x8a5a3c),px,.4,z+front-1.3,.86,.72,.86);B.box(mat(0x3f7a45),px,.84,z+front-1.3,.96,.42,.96);}
  // 출입문(자동문)
  B.box(mat(0x9fc4d2,{transparent:true,opacity:.5}),x+7.6,Y.pad+1.35,z+front+.03,2.6,2.7,.1);
  colliders.push({x,z,w:w+.4,d:d+.4});
  enterables.push({kind:'laundromat',x,z,ry:Math.PI,w,d,doorX:x+7.6,doorZ:z+front+.9,name:'햇살빨래방'});
  facilities.push({kind:'laundromat',name:'햇살빨래방',x,z,w,d});
  M.markRect(x,z,w+8,d+8);
}

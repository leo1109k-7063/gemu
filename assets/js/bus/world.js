import * as T from '../landing/vendor/three.module.min.js';
import {roads,routes,nearestRoad,toll,intersections,medianLane,medianStops,stopLineOffset,rail,railDipY,tunnel,subwayLines,highwayIC,depot,metroStation,schoolZones,project,overpasses} from './map.js';
import {mat,box,cyl,labelTexture,Batch,rand,resetSeed,bakeStatics,bakeDirect} from './prims.js';
import {asphalt,sidewalk,tactile,roof,gravel,brick,tileWall,concretePanel,plaster,curtainGlass,apartmentFacade,officeFacade,storefront,awning,signBoard,ledSign,destLed,stoneLedge,subwayTile,seatFabric,floorGrip,glassPane} from './textures.js';
import {buildTransit,updateTransit} from './transit.js';
import {signalPhase,crossSignalPhase} from './sim.js';
export {mat,box,cyl,labelTexture} from './prims.js';

const KFONT='"Noto Sans KR","Noto Sans CJK KR",system-ui,sans-serif';
const hex=c=>'#'+c.toString(16).padStart(6,'0');

/* ---------- 노면 데칼 ---------- */
function decalCanvas(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c;}
const decalTexCache=new WeakMap();
const decalQueue=new Map();
function roadDecal(world,w,l,canvas,dx,dz,x,z,y=.268){
  let tex=decalTexCache.get(canvas);
  if(!tex){tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;decalTexCache.set(canvas,tex);}
  let arr=decalQueue.get(canvas);if(!arr)decalQueue.set(canvas,arr=[]);
  const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(-dz,0,dx),new T.Vector3(dx,0,dz),new T.Vector3(0,1,0)));
  arr.push({x,y,z,w,l,q});
}
function flushDecals(world){
  const pv=new T.Vector3(),sv=new T.Vector3(),mm=new T.Matrix4();
  for(const [canvas,arr] of decalQueue){
    const tex=decalTexCache.get(canvas);
    const m=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3});
    const im=new T.InstancedMesh(new T.PlaneGeometry(1,1),m,arr.length);
    arr.forEach((d,i)=>{pv.set(d.x,d.y,d.z);sv.set(d.w,d.l,1);mm.compose(pv,d.q,sv);im.setMatrixAt(i,mm);});
    im.instanceMatrix.needsUpdate=true;im.renderOrder=2;im.frustumCulled=false;world.add(im);
  }
}
const _cvs=new Map();
const memo=(key,fn)=>{let v=_cvs.get(key);if(!v)_cvs.set(key,v=fn());return v;};
const arrowCanvas=kind=>memo('arrow'+kind,()=>decalCanvas(256,512,(a,w,h)=>{
  a.fillStyle='#f2f4f6';a.strokeStyle='#f2f4f6';a.lineWidth=46;a.lineCap='butt';a.shadowColor='rgba(0,0,0,.35)';a.shadowBlur=4;
  if(kind==='left'||kind==='right'){
    const s=kind==='left'?-1:1;
    a.beginPath();a.moveTo(w/2,470);a.lineTo(w/2,190);a.stroke();
    a.beginPath();a.moveTo(w/2+s*92,190);a.lineTo(w/2,110);a.lineTo(w/2,270);a.closePath();a.fill();
  }else{
    a.beginPath();a.moveTo(w/2,478);a.lineTo(w/2,110);a.stroke();
    a.beginPath();a.moveTo(w/2,26);a.lineTo(w/2-86,168);a.lineTo(w/2+86,168);a.closePath();a.fill();
  }
}));
const textCanvas=(text,{fg='#f2f4f6',w=256,h=512,font='bold 118px'}={})=>memo('text'+text+fg+w+h,()=>decalCanvas(w,h,(a)=>{
  const chars=[...text],n=chars.length;
  const size=Math.min(h/n*.92,w*.84);
  a.fillStyle=fg;a.font=font.includes('%')?`bold ${Math.round(size)}px "Noto Sans KR",system-ui,sans-serif`:`bold ${Math.round(size)}px "Noto Sans KR",system-ui,sans-serif`;
  a.textAlign='center';a.textBaseline='middle';
  chars.forEach((ch,i)=>{a.save();a.translate(w/2,h*(n-i-.5)/n);a.rotate(-Math.PI/2);a.fillText(ch,0,0);a.restore();});
}));
const limitCanvas=n=>memo('limit'+n,()=>decalCanvas(256,256,(a,w,h)=>{
  a.fillStyle='#e9edf2';a.beginPath();a.arc(w/2,h/2,100,0,7);a.fill();
  a.fillStyle='#c9393a';a.beginPath();a.arc(w/2,h/2,94,0,7);a.fill();
  a.fillStyle='#f7f9fb';a.beginPath();a.arc(w/2,h/2,72,0,7);a.fill();
  a.fillStyle='#1b232b';a.font='bold 108px sans-serif';a.textAlign='center';a.textBaseline='middle';a.fillText(String(n),w/2,h/2+6);
}));
const diamondCanvas=()=>memo('diamond',()=>decalCanvas(256,384,(a,w,h)=>{
  a.strokeStyle='#f2f4f6';a.lineWidth=26;a.beginPath();a.moveTo(w/2,24);a.lineTo(w-30,h/2);a.lineTo(w/2,h-24);a.lineTo(30,h/2);a.closePath();a.stroke();
}));
const schoolCanvas=()=>memo('school',()=>decalCanvas(512,512,(a,w,h)=>{
  a.fillStyle='rgba(196,58,52,.85)';a.fillRect(0,0,w,h);
  a.fillStyle='#f7f2e4';a.font=`bold 96px ${KFONT}`;a.textAlign='center';a.fillText('어린이',w/2,200);a.fillText('보호구역',w/2,320);
  a.strokeStyle='#f7f2e4';a.lineWidth=16;a.strokeRect(24,24,w-48,h-48);
}));
const busZoneCanvas=()=>memo('buszone',()=>decalCanvas(512,128,(a,w,h)=>{
  a.strokeStyle='#e8c33a';a.lineWidth=16;a.setLineDash([46,30]);a.beginPath();a.moveTo(20,h/2);a.lineTo(w-20,h/2);a.stroke();
  a.setLineDash([]);a.fillStyle='#e8c33a';a.font=`bold 44px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';a.fillText('버스 정차구역',w/2,h/2);
}));
const bikeCanvas=()=>memo('bike',()=>decalCanvas(256,512,(a,w,h)=>{
  a.strokeStyle='#f2f4f6';a.lineWidth=14;a.beginPath();a.arc(w/2,150,54,0,7);a.stroke();a.beginPath();a.arc(w/2,400,54,0,7);a.stroke();
  a.beginPath();a.moveTo(w/2,150);a.lineTo(w/2-40,270);a.lineTo(w/2+30,300);a.lineTo(w/2+8,400);a.moveTo(w/2,400);a.lineTo(w/2+50,270);a.lineTo(w/2+4,255);a.stroke();
  a.beginPath();a.moveTo(w/2+2,120);a.lineTo(w/2+44,120);a.stroke();
}));
const manholeCanvas=()=>memo('manhole',()=>decalCanvas(128,128,(a,w,h)=>{
  a.fillStyle='rgba(40,44,48,.55)';a.beginPath();a.arc(w/2,h/2,52,0,7);a.fill();
  a.strokeStyle='rgba(130,136,140,.5)';a.lineWidth=4;a.beginPath();a.arc(w/2,h/2,44,0,7);a.stroke();
  a.strokeStyle='rgba(120,126,130,.40)';for(let i=-30;i<=30;i+=14){a.beginPath();a.moveTo(w/2+i,h/2-30);a.lineTo(w/2+i,h/2+30);a.stroke();}
}));
function medianTile(){return decalCanvas(128,512,(a,w,h)=>{
  a.fillStyle='#17456f';a.fillRect(0,0,w,h);
  for(let i=0;i<220;i++){a.fillStyle='rgba(255,255,255,.06)';a.fillRect(rand()*w,rand()*h,2,2);}
  a.fillStyle='#c23b3b';a.fillRect(0,0,9,h);a.fillRect(w-9,0,9,h);
  a.strokeStyle='rgba(240,245,250,.9)';a.lineWidth=3;a.setLineDash([16,14]);a.beginPath();a.moveTo(19,0);a.lineTo(19,h);a.moveTo(w-19,0);a.lineTo(w-19,h);a.stroke();a.setLineDash([]);
  const chars=[...'버스전용차로'],n=chars.length,size=Math.min(h/n*.58,w*.44);
  a.fillStyle='rgba(238,244,251,.92)';a.font=`bold ${Math.round(size)}px "Noto Sans KR",sans-serif`;a.textAlign='center';a.textBaseline='middle';
  chars.forEach((ch,i)=>{a.save();a.translate(w/2,h*(n-i-.5)/n);a.rotate(-Math.PI/2);a.fillText(ch,0,0);a.restore();});
});}
function hipassCanvas(){return decalCanvas(256,512,(a,w,h)=>{
  a.strokeStyle='#6fe3ff';a.lineWidth=26;a.setLineDash([90,60]);a.beginPath();a.moveTo(w/2,10);a.lineTo(w/2,h-10);a.stroke();
});}

/* ---------- 신호등 헤드 텍스처 ---------- */
function signalHeadCanvas(state){
  return decalCanvas(512,128,(a,w,h)=>{
    a.fillStyle='#14181c';a.fillRect(0,0,w,h);
    a.fillStyle='#0a0d10';a.fillRect(6,6,w-12,h-12);
    a.fillStyle='#1e252b';a.fillRect(10,10,w-20,h-20);
    const lens=[['red','#ff2c1e'],['yellow','#ffc32e'],['left','#2ee07a'],['green','#2ee07a']];
    lens.forEach(([key,col],i)=>{
      const x=70+i*124,y=h/2,r=38;
      // 후드
      a.fillStyle='#0d1114';a.beginPath();a.arc(x,y-6,r+10,Math.PI,0);a.fill();a.fillRect(x-r-10,y-6,2*(r+10),10);
      a.fillStyle='#2a3238';a.beginPath();a.arc(x,y,r+4,0,7);a.fill();
      const on=(state==='red'&&key==='red')||(state==='yellow'&&key==='yellow')||(state==='green'&&key==='green');
      if(on){a.shadowColor=col;a.shadowBlur=30;a.fillStyle=col;a.beginPath();a.arc(x,y,r,0,7);a.fill();a.shadowBlur=0;a.fillStyle='rgba(255,255,255,.55)';a.beginPath();a.arc(x-10,y-10,r*.34,0,7);a.fill();}
      else{a.fillStyle='#1a2024';a.beginPath();a.arc(x,y,r,0,7);a.fill();a.fillStyle='rgba(255,255,255,.05)';a.beginPath();a.arc(x-8,y-8,r*.35,0,7);a.fill();}
      if(key==='left'){a.strokeStyle=on?col:'#20282e';a.lineWidth=9;a.beginPath();a.moveTo(x+16,y+2);a.lineTo(x-14,y+2);a.lineTo(x-4,y-12);a.moveTo(x-14,y+2);a.lineTo(x-4,y+16);a.stroke();}
    });
    a.fillStyle='#333c43';a.fillRect(0,h-16,w,6);
  });
}
function pedCanvas(state){
  return decalCanvas(128,256,(a,w,h)=>{
    a.fillStyle='#12161a';a.fillRect(0,0,w,h);a.fillStyle='#1d242a';a.fillRect(8,8,w-16,h-16);
    const draw=(cx,cy,col,walk)=>{
      a.strokeStyle=col;a.fillStyle=col;a.lineWidth=9;a.lineCap='round';
      a.beginPath();a.arc(cx,cy-40,10,0,7);a.fill();
      if(walk){a.beginPath();a.moveTo(cx,cy-26);a.lineTo(cx+2,cy+6);a.moveTo(cx+2,cy+6);a.lineTo(cx-14,cy+38);a.moveTo(cx+2,cy+6);a.lineTo(cx+18,cy+38);a.moveTo(cx,cy-18);a.lineTo(cx+18,cy-2);a.moveTo(cx,cy-18);a.lineTo(cx-16,cy-4);a.stroke();}
      else{a.beginPath();a.moveTo(cx,cy-26);a.lineTo(cx,cy+8);a.moveTo(cx,cy+8);a.lineTo(cx-10,cy+40);a.moveTo(cx,cy+8);a.lineTo(cx+10,cy+40);a.moveTo(cx,cy-18);a.lineTo(cx-16,cy+6);a.moveTo(cx,cy-18);a.lineTo(cx+16,cy+6);a.stroke();}
    };
    draw(w/2,86,state==='red'?'#ff3427':'#2a1211',false);
    draw(w/2,188,state==='green'?'#3dff8a':'#10261a',true);
    a.strokeStyle='#2c343a';a.lineWidth=3;a.strokeRect(8,8,w-16,h-16);
  });
}

/* ---------- 시간대 ---------- */
const skyCache=new Map();
function skyTexture(slot){if(skyCache.has(slot.id))return skyCache.get(slot.id);const c=document.createElement('canvas');c.width=8;c.height=256;const a=c.getContext('2d'),g=a.createLinearGradient(0,0,0,256);g.addColorStop(0,hex(slot.skyTop));g.addColorStop(.55,hex(slot.skyBottom));g.addColorStop(1,hex(slot.fog));a.fillStyle=g;a.fillRect(0,0,8,256);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;skyCache.set(slot.id,t);return t;}
const glowMats=[];
export function applyTimeOfDay(scene,lights,slot,renderer){
  scene.background=skyTexture(slot);
  if(scene.fog){scene.fog.color.setHex(slot.fog);scene.fog.density=slot.fogDensity;}
  lights.sun.color.setHex(slot.sunColor);lights.sun.intensity=slot.sunIntensity;lights.sun.position.fromArray(slot.sunPos);
  lights.hemi.color.setHex(slot.hemiSky);lights.hemi.groundColor.setHex(slot.hemiGround);lights.hemi.intensity=slot.hemiIntensity;
  lights.fill.intensity=slot.headlight?.26:.36;
  lights.lamp.emissiveIntensity=slot.lamp;
  for(const m of glowMats)m.emissiveIntensity=(m.userData.base||.6)*((slot.lamp||0)*1.4+.06);
  if(renderer)renderer.toneMappingExposure=slot.exposure;
}
const SIGNAL_ON={red:0xff3b24,yellow:0xffc32e,green:0x2ee07a},SIGNAL_OFF={red:0x3a1414,yellow:0x3a2f0f,green:0x0f2f1c};
const SIG_MATS={red:new T.MeshBasicMaterial({map:new T.CanvasTexture(signalHeadCanvas('red'))}),yellow:new T.MeshBasicMaterial({map:new T.CanvasTexture(signalHeadCanvas('yellow'))}),green:new T.MeshBasicMaterial({map:new T.CanvasTexture(signalHeadCanvas('green'))})};
const PED_MATS={red:new T.MeshBasicMaterial({map:new T.CanvasTexture(pedCanvas('red'))}),green:new T.MeshBasicMaterial({map:new T.CanvasTexture(pedCanvas('green'))})};
for(const m of Object.values(SIG_MATS))m.map.colorSpace=T.SRGBColorSpace;
for(const m of Object.values(PED_MATS))m.map.colorSpace=T.SRGBColorSpace;
export function setSignalState(sig,phase){if(sig.head)sig.head.material=SIG_MATS[phase]||SIG_MATS.green;if(sig.ped)sig.ped.material=phase==='red'?PED_MATS.green:PED_MATS.red;}

/* ========================================================================== */
export function buildWorld(scene){
  resetSeed(81473);
  const world=new T.Group();scene.add(world);
  const colliders=[],facilities=[],overlaps=[];
  const B=new Batch(world);
  const hemi=new T.HemisphereLight(0xd8ebff,0x8b8976,2.2);scene.add(hemi);
  const sun=new T.DirectionalLight(0xffedd1,2.45);sun.position.set(-150,180,-100);scene.add(sun);
  const fill=new T.DirectionalLight(0xc9e1ff,.36);fill.position.set(120,30,120);scene.add(fill);
  // 그림자 방향광(저사양에서는 main이 shadowMap을 끔)
  sun.castShadow=false;

  /* ---------- 바탕·물 ---------- */
  const grassM=mat(0x93aa84,{map:gravel(),roughness:1}),waterM=mat(0x3f7e9c,{roughness:.18,metalness:.22}),bankM=mat(0xb9b7aa);
  box(world,1800,.5,1050,50,-.32,0,grassM);
  box(world,225,.25,1050,115,-.10,0,waterM);
  for(const x of [1,229])box(world,4,.8,1050,x,.05,0,bankM);

  /* ---------- 도로·보도·정류장 바닥 ---------- */
  const asphaltM=mat(0x777d82,{map:asphalt(),roughness:.96}),sidewalkM=mat(0xbfc0ba,{map:sidewalk(),roughness:.95}),curbM=mat(0xcfd0c8,{roughness:.85});
  const whiteM=mat(0xf3f5f4,{roughness:.6}),yellowM=mat(0xe7bd3e,{roughness:.65}),redM=mat(0xb14a42,{roughness:.8}),greenM=mat(0x2f8a5a,{roughness:.8}),metalM=mat(0x6d7883,{metalness:.45,roughness:.45});
  const tactileM=mat(0xd9b23e,{map:tactile(),roughness:.8}),poleM=mat(0x5f6a72,{metalness:.5,roughness:.5}),lampM=mat(0xfff1c8,{emissive:0xffe3a0,emissiveIntensity:.5});
  const trunkM=mat(0x725541,{roughness:.95}),leafM=mat(0x466f43,{roughness:.9}),leaf2=mat(0x638b4d,{roughness:.9});
  const treeGeo=new T.IcosahedronGeometry(1,1),treeM=new T.InstancedMesh(treeGeo,leaf2,1400),obj=new T.Object3D();let nt=0;
  function addTree(x,z,s=1){if(nearestRoad(x,z).edge<1.6)return;instTree(x,z,s);}
  function instTree(x,z,s=1){
    if(nt>=1400)return;
    B.cyl(trunkM,x,1.7*s,z,.28*s,3.4*s);
    obj.position.set(x,3.7*s,z);obj.scale.set(1.9*s,2.3*s,1.9*s);obj.rotation.y=rand()*6.28;obj.updateMatrix();treeM.setMatrixAt(nt++,obj.matrix);
  }
  world.userData.signals=[];
  roads.forEach((r,i)=>{
    const {a,b,w,type}=r;const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),ux=dx/l,uz=dz/l,rx=-uz,rz=ux;
    const y=.075+(i%9)*.0018;
    // 보도 (도로 좌우) — 차도보다 살짝 높게
    const sw=type==='alley'?1.7:type==='old'?1.4:type==='highway'?3.6:type==='bridge'?3.4:3.0;
    if(type!=='bridge'){
      for(const s of [-1,1]){
        const off=(w/2+sw/2)*s;
        const ax=a[0]+rx*off,az=a[1]+rz*off,bx=b[0]+rx*off,bz2=b[1]+rz*off;
        B.box(sidewalkM,(ax+bx)/2,.13,(az+bz2)/2,sw,.34,l+sw*.9,Math.atan2(dx,dz));
        // 점자블록(보도 안쪽) — 주요 간선만
        if(w>=12)B.box(tactileM,(ax+bx)/2,.305,(az+bz2)/2,.34,.02,l,Math.atan2(dx,dz));
        // 연석
        const cx=a[0]+rx*(w/2+.16)*s,cz=a[1]+rz*(w/2+.16)*s,dx2=b[0]+rx*(w/2+.16)*s,dz2=b[1]+rz*(w/2+.16)*s;
        B.box(curbM,(cx+dx2)/2,.22,(cz+dz2)/2,.32,.16,l,Math.atan2(dx,dz));
      }
    }
    // 차도
    B.box(asphaltM,(a[0]+b[0])/2,y+.09,(a[1]+b[1])/2,w,.18,l+.1,Math.atan2(dx,dz));
    B.box(asphaltM,a[0],y+.09,a[1],w,.18,w,0);B.box(asphaltM,b[0],y+.09,b[1],w,.18,w,0);
    const top=y+.18+.002;
    // 차선: 위계별 차로 수(골목 2 · 시내 4 · 간선 6 · 고속 8)에 맞춰 그린다
    const ang=Math.atan2(dx,dz);
    const laneCount=w>=30?8:w>=22?6:w>=14?4:2;
    if(type!=='alley'&&type!=='old'){
      for(const s of [-1,1])B.box(yellowM,(a[0]+b[0])/2+rx*.18*s,top,(a[1]+b[1])/2+rz*.18*s,.14,.02,l,ang);
      const bounds=[];
      for(let k=1;k<laneCount/2;k++)bounds.push(w*(k/laneCount));
      for(const off of bounds)for(const s of [-1,1])for(let t=7;t<l-7;t+=9){
        B.box(whiteM,a[0]+ux*t+rx*off*s,top,a[1]+uz*t+rz*off*s,.14,.02,4.2,ang);
      }
      for(const s of [-1,1])B.box(whiteM,(a[0]+b[0])/2+rx*(w/2-.36)*s,top,(a[1]+b[1])/2+rz*(w/2-.36)*s,.13,.02,l,ang);
      if(type==='highway'){
        // 갓길(비상주차대) 경계선과 노면 반사판
        for(const s of [-1,1])B.box(whiteM,(a[0]+b[0])/2+rx*(w/2-1.5)*s,top+.001,(a[1]+b[1])/2+rz*(w/2-1.5)*s,.10,.02,l,ang);
        for(let t=6;t<l-6;t+=12)for(const s of [-1,1])B.box(mat(0xffd56a,{emissive:0xffc23a,emissiveIntensity:.5}),(a[0]+b[0])/2+rx*(w/2-1.5)*s,top+.01,(a[1]+b[1])/2+rz*(w/2-1.5)*s,.12,.02,.34,ang);
      }
    }else{
      for(let t=6;t<l-6;t+=8)B.box(whiteM,a[0]+ux*t,top,a[1]+uz*t,.12,.02,3,ang);
    }
    // 자전거 전용 띠(도심 4차로 이상 가장자리)
    if(w>=14&&w<30&&type==='city'&&(i%3===0)){
      for(const s of [-1,1])B.box(greenM,(a[0]+b[0])/2+rx*(w/2-1.35)*s,top+.002,(a[1]+b[1])/2+rz*(w/2-1.35)*s,.9,.012,l*.96,ang);
    }
    // 맨홀
    if(w>=12)for(let t=18;t<l-10;t+=34)roadDecal(world,.9,.9,manholeCanvas(),ux,uz,a[0]+ux*t-rx*1.2,top+.006,a[1]+uz*t-rz*1.2);    // 가로등(보도 바깥쪽) + 가로수 자리는 아래에서
    if(type!=='highway'&&type!=='bridge')for(let t=20;t<l-14;t+=44){
      for(const s of [-1,1]){
        const x=a[0]+ux*t+rx*(w/2+1.5)*s,z=a[1]+uz*t+rz*(w/2+1.5)*s;
        B.cyl(poleM,x,3.2,z,.16,6.4);
        B.box(poleM,x+ux*0,z,2.2,.12,.14,ang);
        B.box(lampM,x,6.35,z,.66,.18,.34,ang);
      }
    }
  });

  /* ---------- 교차로 횡단보도·정지선·화살표·표지 ---------- */
  const signalCaseM=mat(0x1b2026,{roughness:.6}),signalHoodM=mat(0x12171b,{roughness:.6});
  const headList=[];
  function addHead(kind,light,x,y,z,ry,w=2.2,h=.55){
    const q=new T.Quaternion().setFromEuler(new T.Euler(0,ry,0));
    const matrix=new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,1));
    headList.push({kind,light,matrix});
  }
  const crossCanvas=decalCanvas(256,256,(a,w,h)=>{a.fillStyle='#f2f4f6';for(let x=0;x<w;x+=64)a.fillRect(x,0,36,h);});
  for(const L of intersections){
    const {x,z,rwEW,rwNS}=L;
    // 동서 도로를 가로지르는 횡단보도(남북 방향 줄무늬)
    for(const sx of [-1,1]){
      const cx=x+sx*(rwNS/2+2.6);
      for(let k=-Math.floor(rwEW/2/.9);k<=Math.floor(rwEW/2/.9);k++)B.box(whiteM,cx,.272,z+k*.9,.62,.018,3.4);
      B.box(whiteM,cx,.273,z-rwEW/2+2.0,.55,.02,3.4);
    }
    // 남북 도로를 가로지르는 횡단보도
    for(const sz of [-1,1]){
      const cz=z+sz*(rwEW/2+2.6);
      for(let k=-Math.floor(rwNS/2/.9);k<=Math.floor(rwNS/2/.9);k++)B.box(whiteM,x+k*.9,.272,cz,3.4,.018,.62);
    }
    // 정지선(동서 방향 진입)
    B.box(whiteM,x-stopLineOffset,.272,z+rwEW/4-1.0,.55,.02,rwEW/2-1.2);
    B.box(whiteM,x+stopLineOffset,.272,z-rwEW/4+1.0,.55,.02,rwEW/2-1.2);
    // 진행 화살표
    roadDecal(world,2.2,6.0,arrowCanvas('straight'),1,0,x-stopLineOffset-14,z-rwEW/4);
    roadDecal(world,2.0,5.4,arrowCanvas('left'),1,0,x-stopLineOffset-15,z-rwEW/4-2.6);
    roadDecal(world,2.0,5.4,arrowCanvas('right'),1,0,x-stopLineOffset-15,z-rwEW/4+2.6);
    // 횡단보도 예고 마름모
    roadDecal(world,1.9,2.8,diamondCanvas(),1,0,x-stopLineOffset-24,z-rwEW/4);
    // 신호등
    buildSignals(L,B,facilities);
    // 맨홀/배수구
    B.box(metalM,x+rwNS/2-1.2,.276,z+rwEW/2-1.2,.6,.02,.4);
  }
  function buildSignals(L,B,facilities){
    const {x,z,rwEW,rwNS}=L;
    const major=isMajor(x,z);
    const ew=[
      {hx:x-rwNS/2-2.0,hz:z-rwEW/4,px:x-rwNS/2-2.0,pz:z-rwEW/2-2.0,ry:-Math.PI/2},
      {hx:x+rwNS/2+2.0,hz:z+rwEW/4,px:x+rwNS/2+2.0,pz:z+rwEW/2+2.0,ry:Math.PI/2}
    ];
    for(const a of ew){
      B.cyl(poleM,a.px,3.1,a.pz,.2,6.2);
      const len=Math.abs(a.hz-a.pz)+.6;
      B.box(poleM,a.px,6.25,(a.hz+a.pz)/2,.14,.14,len);
      B.box(signalCaseM,a.hx,6.25,a.hz,2.3,.62,.14,a.ry);
      B.box(signalHoodM,a.hx,6.58,a.hz,2.34,.1,.34,a.ry);
      addHead('ew',L,a.hx+(a.ry<0?-.09:.09),6.25,a.hz,a.ry);
    }
    if(major){
      const ns=[
        {hx:x+rwNS/4,hz:z-rwEW/2-2.0,px:x+rwNS/2+2.0,pz:z-rwEW/2-2.0,ry:Math.PI},
        {hx:x-rwNS/4,hz:z+rwEW/2+2.0,px:x-rwNS/2-2.0,pz:z+rwEW/2+2.0,ry:0}
      ];
      for(const a of ns){
        B.cyl(poleM,a.px,3.1,a.pz,.2,6.2);
        const len=Math.abs(a.hx-a.px)+.6;
        B.box(poleM,(a.hx+a.px)/2,6.25,a.pz,len,.14,.14);
        B.box(signalCaseM,a.hx,6.25,a.hz,.14,.62,2.3,a.ry);
        B.box(signalHoodM,a.hx,6.58,a.hz,.34,.1,2.34,a.ry);
        addHead('ns',L,a.hx,6.25,a.hz+(a.ry===Math.PI?-.09:.09),a.ry);
      }
      for(const sz of [-1,1]){
        const px=x-rwNS/2-2.4,pz=z+sz*(rwEW/2+2.9);
        B.cyl(poleM,px,1.35,pz,.11,2.7);
        addHead('ped',L,px+.10,2.55,pz,Math.PI/2,.44,.9);
      }
    }
    facilities.push({kind:'signal',x,z,w:Math.max(rwEW,rwNS)+6,d:Math.max(rwEW,rwNS)+6});
  }
  function isMajor(x,z){
    for(const r of Object.values(routes))for(const s of r.segs){const p=project(x,z,s.a,s.b);if(p.dist<Math.max(rwOf(x,z),12))return true;}
    return false;
  }
  function rwOf(x,z){const r=nearestRoad(x,z);return r?r.w:12;}

  /* ---------- 버스중앙차로 ---------- */
  const medianBase=new T.CanvasTexture(medianTile());medianBase.colorSpace=T.SRGBColorSpace;medianBase.wrapT=T.RepeatWrapping;medianBase.anisotropy=8;
  for(const [x0,x1] of medianLane.segments){
    const len=x1-x0,cx=(x0+x1)/2;
    const t=medianBase.clone();t.needsUpdate=true;t.wrapT=T.RepeatWrapping;t.repeat.set(1,len/34);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
    const m=new T.Mesh(new T.PlaneGeometry(medianLane.width,len),new T.MeshBasicMaterial({map:t,polygonOffset:true,polygonOffsetFactor:-1}));
    m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0,0,1),new T.Vector3(1,0,0),new T.Vector3(0,1,0)));
    m.position.set(cx,.283,medianLane.z);m.name='median-lane';world.add(m);
  }
  /* 중앙 섬 승강장 + 정류장 쉘터 */
  const islandBody=mat(0xc6cbc6,{roughness:.9}),tactile2M=mat(0xe0b53a,{roughness:.7}),railM=mat(0x8d99a2,{metalness:.4,roughness:.4}),roofM=mat(0xe6e8e4,{roughness:.5}),glassM=mat(0x9cbdc7,{transparent:true,opacity:.30,depthWrite:false}),signFrame=mat(0x37424a,{metalness:.5});
  function ledBoard(g,text,color,x=-1.0,y=2.30,z=0,w=2.4,h=.5){
    const cv=decalCanvas(512,96,(a)=>{a.fillStyle='#08131c';a.fillRect(0,0,512,96);a.fillStyle=hex(color);a.fillRect(0,0,10,96);a.fillStyle='#a8f0ff';a.font='bold 42px "Noto Sans KR",sans-serif';a.textAlign='left';a.textBaseline='middle';a.fillText(text,26,50);});
    const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t}));m.position.set(x,y,z);m.rotation.y=Math.PI/2;g.add(m);return m;
  }
  function bench(g,x,z,w=2.6){box(g,.5,.1,w,x,.62,z,metalM);box(g,.5,.42,.1,x,.82,z+w/2-.1,metalM);box(g,.12,.34,.12,x-.16,.44,z-w/2+.2,metalM);box(g,.12,.34,.12,x-.16,.44,z+w/2-.2,metalM);}
  /* ---------- 정류장 5단계 ---------- */
  const stopNameTex=(name,sub='',bg='#f7f9fb',fg='#173a5c',w=640,h=128)=>
    labelTexture(sub?`${name}  ${sub}`:name,bg,fg,w,h);
  function stopPole(g,color,stop,route,y=2.7,scale=1){
    box(g,.10,2.9*scale,.10,0,1.45*scale,0,metalM);
    const tex=stopNameTex(stop.name,route.no);
    const sign=new T.Mesh(new T.PlaneGeometry(2.6*scale,.62*scale),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));
    sign.position.set(0,y,0);sign.rotation.y=Math.PI/2;g.add(sign);
    box(g,2.7*scale,.72*scale,.08,0,y,0,signFrame);
  }
  function benchLong(g,x,z,w=2.8){box(g,.5,.1,w,x,.6,z,metalM);for(const dz of [-w/2+.2,w/2-.2]){box(g,.5,.42,.1,x,.8,z+dz,metalM);box(g,.12,.34,.12,x-.18,.42,z+dz,metalM);}}
  function routeMapPlate(g,route,stop,x=-1.1,y=1.5,z=0,w=1.2,h=.8){
    const cv=decalCanvas(512,320,(a)=>{a.fillStyle='#0f2b3d';a.fillRect(0,0,512,320);a.fillStyle='#fff';a.font=`bold 30px ${KFONT}`;a.fillText(`${route.no} ${route.name}`,20,40);let yy=86;for(const st of route.stops){a.fillStyle=st.name===stop.name?'#ffd166':'#'+route.color.toString(16).padStart(6,'0');a.beginPath();a.arc(34,yy,9,0,7);a.fill();a.fillStyle=st.name===stop.name?'#ffe9a8':'#cfe6f5';a.font=`bold 22px ${KFONT}`;a.fillText(st.name,60,yy+7);yy+=36;}});
    const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t}));
    m.position.set(x,y,z);m.rotation.y=Math.PI/2;g.add(m);
  }
  /* 1) 간이형 — 표지판 기둥만 */
  function stopSignOnly(g,color,stop,route){
    stopPole(g,color,stop,route,2.7,1.0);
    box(g,.6,.5,.6,.75,.25,-1.2,mat(0x3d6b46));                  // 쓰레기통
    box(g,.7,.06,1.2,0,.02,1.4,tactile2M);                       // 점자블록
  }
  /* 2) 의자형 — 표지판 + 벤치 */
  function stopBench(g,color,stop,route){
    stopPole(g,color,stop,route,2.75,1.1);
    benchLong(g,-.85,0,2.4);
    box(g,1.6,.10,2.6,-.9,2.45,0,color);                         // 작은 차양
    for(const z of [-1.2,1.2])box(g,.09,2.4,.09,-1.6,1.2,z,metalM);
    box(g,.64,.5,.5,.8,.25,-1.5,mat(0x3d6b46));
    box(g,2.2,.06,.8,0,.02,1.5,tactile2M);
  }
  /* 3) 지붕 소형 쉘터 — 이름 간판 + 의자 + 지붕 + 노선도 */
  function stopShelter(g,color,stop,route){
    box(g,.11,2.8,.11,0,1.4,0,metalM);
    box(g,.16,.7,.7,0,2.6,0,color);
    box(g,2.5,.16,5.4,-.1,3.0,0,color);
    box(g,2.5,.06,5.4,-.1,3.10,0,mat(0xdfe4e6));
    for(const z of [-2.6,2.6])box(g,.13,2.8,.13,-1.25,1.4,z,metalM);
    box(g,.1,2.0,5.0,-1.32,1.85,0,glassM);
    for(const z of [-2.6,-1.3,0,1.3,2.6])box(g,.12,2.05,.08,-1.34,1.85,z,signFrame);
    benchLong(g,-.9,0,2.8);
    stopPole(g,color,stop,route,3.35,1.15);
    routeMapPlate(g,route,stop,-1.15,1.55,2.1,1.1,.7);
    box(g,.9,.5,.5,.8,.25,-2.2,mat(0x3d6b46));
    box(g,2.3,.06,1.0,0,.02,1.8,tactile2M);
  }
  /* 4) 대형 스마트 쉘터 — 대형 지붕 + 긴 벤치 + LED 도착안내 + 조명 */
  function stopSmart(g,color,stop,route){
    box(g,.14,3.2,.14,0,1.6,0,metalM);
    box(g,.18,.8,.8,0,3.0,0,color);
    box(g,3.1,.18,8.4,-.2,3.35,0,color);
    box(g,3.1,.07,8.4,-.2,3.46,0,mat(0xdfe4e6));
    for(const z of [-4.0,0,4.0])for(const x of [-1.55,1.15])box(g,.13,3.2,.13,x,1.6,z,metalM);
    box(g,.1,2.25,7.6,-1.48,2.05,0,glassM);
    for(const z of [-3.8,-1.9,0,1.9,3.8])box(g,.12,2.3,.1,-1.5,2.05,z,signFrame);
    box(g,2.6,.08,8.0,-.25,3.28,0,mat(0xfff0c8,{emissive:0xffe6b0,emissiveIntensity:.8}));
    benchLong(g,-1.0,-2.2,3.0);benchLong(g,-1.0,2.2,3.0);
    // LED 도착 안내 전광판
    ledBoard(g,`${route.no} ${route.name} | ${stop.name}`,route.color,-1.55,2.55,-3.9,3.2,.5);
    ledBoard(g,`다음 버스 3분 · ${stop.place==='market'?'시장':stop.place==='company'?'업무지구':stop.place==='university'?'대학':'도심'} 방면`,route.color,-1.55,2.05,-3.9,3.2,.4);
    stopPole(g,color,stop,route,3.75,1.25);
    routeMapPlate(g,route,stop,-1.5,1.45,2.6,1.3,.85);
    // 자판기·안내데스크·조명 기둥
    box(g,.8,1.8,.6,1.0,.9,3.6,mat(0xd7dcdf));box(g,.7,.5,.04,1.0,1.35,3.32,mat(0x2f6fb5));
    box(g,.5,.9,.4,-1.3,.45,-4.6,mat(0x4a6a52));
    for(const z of [-3.2,3.2])box(g,.7,.1,.4,-.6,3.0,z,mat(0xfff4d0,{emissive:0xffe8b0,emissiveIntensity:.9}));
    box(g,2.8,.06,1.4,0,.02,2.0,tactile2M);
  }
  /* 5) 고속터미널 승차홈 — 대형 캐노피 + 승차홈 번호 + 대합실 */
  function stopTerminalBay(g,color,stop,route){
    box(g,1.2,3.6,1.2,0,1.8,-3,metalM);
    box(g,4.2,.22,7.2,-.4,3.9,-2.4,mat(0xdfe4e6));
    for(const z of [-5.6,1.0])for(const x of [-2.2,1.0])box(g,.18,3.8,.18,x,1.9,z,metalM);
    box(g,.12,2.4,6.2,-2.1,1.9,-2.4,glassM);
    benchLong(g,-1.5,-4.2,3.4);benchLong(g,-1.5,-.6,3.4);
    const bay=new T.Mesh(new T.PlaneGeometry(3.2,1.1),new T.MeshBasicMaterial({map:labelTexture(`${stop.name} · 승차홈 1`,'#f0c53a','#1b2230',640,128),side:T.DoubleSide}));
    bay.position.set(0,4.55,-2.4);bay.rotation.y=Math.PI/2;g.add(bay);
    ledBoard(g,`${route.no} ${route.name} | ${stop.name}`,route.color,-2.15,2.7,-3.4,3.4,.5);
    routeMapPlate(g,route,stop,-2.14,1.5,-.2,1.3,.9);
    box(g,3.6,.06,4.2,0,.02,2.4,tactile2M);
    box(g,1.0,1.0,1.0,1.5,.5,-5,mat(0x3d6b46));
  }
  const stopTier=(s,route)=>{
    if(s.median)return 'island';
    if(route.id==='express')return 'terminal';
    if(s.place==='mountain')return 'sign';
    if(route.id==='village'||s.name.includes('구도심'))return 'bench';
    if(s.place==='market'||s.place==='company'||s.place==='university'||s.place==='terminal')return 'smart';
    return 'shelter';
  };
  for(const route of Object.values(routes))for(const s of route.stops){
    if(s.median)continue;
    const g=new T.Group();g.position.set(s.curbX,.22,s.curbZ);g.rotation.y=Math.atan2(s.dx,s.dz);world.add(g);
    const cm=mat(route.color),tier=stopTier(s,route);
    if(tier==='sign')stopSignOnly(g,cm,s,route);
    else if(tier==='bench')stopBench(g,cm,s,route);
    else if(tier==='shelter')stopShelter(g,cm,s,route);
    else if(tier==='smart')stopSmart(g,cm,s,route);
    else if(tier==='terminal')stopTerminalBay(g,cm,s,route);
    bakeStatics(g);
    facilities.push({kind:'shelter:'+tier,route:route.id,name:s.name,x:s.curbX,z:s.curbZ,w:8,d:5});
  }
  // 버스 정류장 표시(보도 위 노란 점선) — 모든 정류장
  for(const route of Object.values(routes))for(const s of route.stops){
    if(s.median)continue;
    const rx=-s.dz,rz=s.dx;
    for(let k=-4;k<=4;k++)B.box(whiteM,s.curbX+rx*1.7+s.dx*k*1.4,.31,s.curbZ+rz*1.7+s.dz*k*1.4,.9,.02,.16,Math.atan2(s.dx,s.dz));
  }

  /* ==========================================================================
     건물 — 외벽 텍스처 · 창틀 · 몰딩 · 어닝 · 간판 · 유리 너머 실내
     ========================================================================== */
  const facades=[
    mat(0xffffff,{map:brick(0),roughness:.92}),mat(0xffffff,{map:brick(1),roughness:.92}),mat(0xffffff,{map:brick(2),roughness:.92}),
    mat(0xffffff,{map:tileWall('#d9d3c2'),roughness:.85}),mat(0xffffff,{map:tileWall('#c4c8c2'),roughness:.85}),
    mat(0xffffff,{map:concretePanel(),roughness:.9}),mat(0xffffff,{map:plaster('#d9d1bf'),roughness:.92}),
    mat(0xffffff,{map:apartmentFacade('#cfc7b5'),roughness:.85}),mat(0xffffff,{map:apartmentFacade('#c2b8a6'),roughness:.85}),
    mat(0xffffff,{map:officeFacade(),roughness:.7}),mat(0xffffff,{map:curtainGlass(),roughness:.36,metalness:.25}),
    mat(0xffffff,{map:tileWall('#b9a58e'),roughness:.9})
  ];
  const roofTop=mat(0x70767a,{map:roof(),roughness:.95});
  const trimWhite=mat(0xe8e6df,{roughness:.8}),trimDark=mat(0x3f4750,{roughness:.6}),acM=mat(0xd7d9d5,{roughness:.7});
  const shopKinds=['laundromat','cafe','market','convenience','restaurant','bakery','hardware','pharmacy'];
  const shopSigns=[
    ['햇살빨래방','#f3efe3','#2a5a74'],['온기 세탁소','#e9f3f7','#2b5f7a'],['청춘 카페','#2a211b','#f2cf8a'],
    ['별빛 분식','#8d2f2f','#ffe9b0'],['국수 한 그릇','#f0e6cf','#7a2f22'],['싱싱 청과','#1f6f3f','#f3f8e8'],
    ['종합 철물','#3b4750','#f0d27a'],['행복 부동산','#123a5c','#8fd0ff'],['서울 약국','#1f7a58','#f2fbf5'],
    ['골목 서점','#4a3526','#f0dcae'],['미소 미용실','#7a2f5b','#ffd8ea'],['바삭 치킨','#8a3a1f','#ffd98a']
  ];
  const signMats=shopSigns.map(([t,bg,fg])=>new T.MeshBasicMaterial({map:signBoard(t,bg,fg,{w:1024,h:192,sub:''}),transparent:true}));
  const awningMats=[awning('#c8403a','#f3ede0'),awning('#2f6fb5','#eef3f7'),awning('#2e8a5a','#f0f5e9'),awning('#d99a2b','#f7f0dd')].map(t=>mat(0xffffff,{map:t,roughness:.85}));
  const shopMats=shopKinds.map(k=>{
    const m=new T.MeshBasicMaterial({map:storefront(k)});m.userData.base=.55;glowMats.push(m);return m;
  });
  const signMatsAll=signMats.slice(); // 간판은 낮에도 보이게

  // 특수 구역(건물 배치 제외)
  const exclusions=[
    {x:depot.x,z:depot.z,w:depot.w+18,d:depot.d+18},
    {x:metroStation.x,z:metroStation.z,w:metroStation.w+16,d:metroStation.d+24},
    {x:-478,z:-126,w:36,d:26}      // 햇살빨래방 쇼케이스
  ];
  const landmarkZones=[];
  for(const route of Object.values(routes))for(const s of route.stops){const rx=-s.dz,rz=s.dx;landmarkZones.push({x:s.curbX+rx*16,z:s.curbZ+rz*16,r:24});}
  function blocked(x,z,w,d){
    for(const e of exclusions)if(Math.abs(x-e.x)<(e.w+w)/2&&Math.abs(z-e.z)<(e.d+d)/2)return true;
    return false;
  }
  // 도로변 건물 여부
  function nearRoad(x,z){const r=nearestRoad(x,z);return r&&r.edge<11?r:null;}
  const shopUsed=new Set();

  /* 도시 블록 건물 */
  for(let x=-748;x<812;x+=32)for(let z=-470;z<470;z+=32){
    if(x>-16&&x<251)continue;
    const xx=x+(rand()-.5)*5,zz=z+(rand()-.5)*5;
    const old=xx>410&&zz<-190,alley=xx<-300&&zz<-190;
    const w=old?9+rand()*8:12+rand()*6,d=old?9+rand()*9:12+rand()*6;
    let clear=true;
    for(const dx of [-w/2-2,0,w/2+2])for(const dz of [-d/2-2,0,d/2+2]){
      const nr=nearestRoad(xx+dx,zz+dz);if(nr.edge<3){clear=false;break;}
    }
    if(!clear)continue;
    if(colliders.some(c=>Math.abs(xx-c.x)<(w+c.w)/2+1.2&&Math.abs(zz-c.z)<(d+c.d)/2+1.2))continue;
    if(landmarkZones.some(v=>Math.hypot(xx-v.x,zz-v.z)<v.r))continue;
    if(blocked(xx,zz,w,d))continue;
    if(Math.abs(xx-depot.x)<depot.w/2+14&&Math.abs(zz-depot.z)<depot.d/2+14)continue;
    // 공원/수변 녹지
    if(rand()<.10){addTree(xx,zz,.9+rand()*.6);continue;}
    const h=old||alley?5+rand()*9:7+Math.pow(rand(),2)*36;
    let fi;
    if(old)fi=rand()<.6?Math.floor(rand()*3):6;
    else if(xx>-60||xx>280&&zz>-60)fi=9+Math.floor(rand()*3);
    else fi=Math.floor(rand()*6);
    if(zz>-260&&zz<60&&Math.abs(xx)<300)fi=rand()<.45?10:9;        // 중심 업무지구
    const m=facades[fi];
    B.box(m,xx,h/2+.1,zz,w,h,d,0);
    // 옥상
    B.box(roofTop,xx,h+.32,zz,w+.36,.5,d+.36);
    B.box(trimWhite,xx,h+.12,zz,w+.5,.22,d+.5);
    // 옥상 설비·물탱크·안테나
    if(h>12){
      const tx=xx+(rand()-.5)*w*.4,tz=zz+(rand()-.5)*d*.4;
      B.cyl(acM,tx,h+1.0,tz,2.2,1.8);B.cyl(trimDark,tx,h+1.95,tz,2.4,.16);
      for(let k=0;k<3;k++)B.box(acM,xx+(rand()-.5)*w*.6,h+.62,zz+(rand()-.5)*d*.6,1.1+rand()*.8,.5,.9+rand()*.6);
      if(rand()<.5)B.cyl(poleM,xx+(rand()-.5)*w*.5,h+2.6,zz+(rand()-.5)*d*.5,.06,3.2);
      if(rand()<.35)B.plane(signMats[Math.floor(rand()*signMats.length)],xx,h+2.4,zz-d/2-.10,w*.7,1.2,0,Math.PI,0);
    }
    // 도로에 면한 창틀·몰딩
    const nr=nearRoad(xx,zz);
    if(nr&&h>6){
      const floors=Math.min(10,Math.floor(h/3.4));
      for(let f=1;f<=floors;f++){B.box(trimWhite,xx,.1+f*3.4,zz,w*.92,.14,d+.18);}
      // 코너 몰딩
      B.box(trimWhite,xx-w/2-.06,h/2+.2,zz,.16,h,d);
      B.box(trimWhite,xx+w/2+.06,h/2+.2,zz,.16,h,d);
    }
    // 1층 상점 (도로에 가까운 건물만, 최대 120곳)
    if(nr&&h<30&&shopUsed.size<140){
      const dx=nr.dx,dz=nr.dz;
      const toRoad=(nr.x-xx)*dx+(nr.z-zz)*dz;
      let fx,fz,ry;
      if(Math.abs(dx)>Math.abs(dz)){
        const side=toRoad>0?1:-1; fx=xx+side*(w/2+.06); fz=zz; ry=side>0?Math.PI/2:-Math.PI/2;
        addStorefront(fx,fz,Math.min(d*.86,9),ry,xx,zz);
      }else{
        const side=toRoad>0?1:-1; fx=xx; fz=zz+side*(d/2+.06); ry=side>0?0:Math.PI;
        addStorefront(fx,fz,Math.min(w*.86,9),ry,xx,zz);
      }
    }
    colliders.push({x:xx,z:zz,w,d});
  }
  function addStorefront(fx,fz,width,ry,cx,cz){
    if(width<3)return;
    const idx=Math.floor(rand()*shopKinds.length);
    const signIdx=Math.floor(rand()*signMats.length);
    const key=`${Math.round(cx)},${Math.round(cz)}`;if(shopUsed.has(key))return;shopUsed.add(key);
    B.plane(shopMats[idx],fx,1.55,fz,width,2.5,0,ry,0);
    // 어닝
    const ox=ry===Math.PI/2?.55:ry===-Math.PI/2?-.55:0,oz=ry===0?.55:ry===Math.PI?-.55:0;
    B.box(awningMats[idx%awningMats.length],fx+ox,3.05,fz+oz,ry===0||ry===Math.PI?width*.96:1.3,.14,ry===0||ry===Math.PI?1.3:width*.96);
    // 간판
    const sx=fx+(ry===Math.PI/2?.14:ry===-Math.PI/2?-.14:0),sz=fz+(ry===0?.14:ry===Math.PI?-.14:0);
    B.plane(signMatsAll[signIdx],sx,3.85,sz,Math.min(width*.9,7),1.15,0,ry,0);
    // 출입문·계단
    B.box(trimDark,fx,1.25,fz,ry===0||ry===Math.PI?.06:1.2,2.1,ry===0||ry===Math.PI?1.2:.06);
  }

  /* 햇살빨래방 쇼케이스 — 외벽 벽돌 + 큰 유리 너머 세탁기 + 네온 간판 */
  (function laundromat(){
    const x=-478,z=-126,w=24,d=16,h=9;
    const brickM=mat(0xffffff,{map:brick(3),roughness:.9});
    box(world,w,h,d,x,h/2+.1,z,brickM);
    box(world,w+.5,.5,d+.5,x,h+.3,z,trimWhite);
    box(world,w+.7,.3,d+.7,x,h+.62,z,stoneLedge);
    // 2층 창문(발코니/창틀)
    for(let i=0;i<4;i++){const wx=x-w/2+3.4+i*5.4;
      box(world,2.8,2.0,.16,wx,6.3,z-d/2-.10,trimDark);
      box(world,2.4,1.6,.1,wx,6.3,z-d/2-.20,glassM);
      box(world,3.1,.16,.42,wx,5.28,z-d/2-.22,trimWhite);
      box(world,2.9,.16,.1,wx,7.34,z-d/2-.24,trimWhite);
    }
    // 1층 대형 유리 + 실내 세탁기
    const front=-d/2-.12;
    for(let i=0;i<3;i++){
      B.plane(shopMats[0],x-w/2+4.4+i*7.6,1.6,z+front-0.02,6.7,2.9,0,Math.PI,0);
    }
    // 유리 기둥(창틀)
    for(let i=0;i<4;i++)box(world,.26,3.1,.26,x-w/2+1.0+i*7.3,1.6,z+front,trimDark);
    box(world,w-.6,.3,.4,x,3.15,z+front,trimDark);
    // 어닝
    const awnM=awningMats[0];
    box(world,11,.16,2.0,x-4.4,3.42,z+front-1.0,awnM);
    box(world,11,.5,.12,x-4.4,3.18,z+front-2.0,awnM);
    // 네온/LED 간판
    const signTex=signBoard('햇살빨래방','#123c52','#ffe9a8',{sub:'SELF LAUNDRY · 24H',w:1024,h:192,glow:true});
    signTex.colorSpace=T.SRGBColorSpace;
    const signM=new T.MeshBasicMaterial({map:signTex,transparent:true});
    const sign=new T.Mesh(new T.PlaneGeometry(11,2.0),signM);sign.position.set(x-3.6,4.6,z+front-0.5);sign.rotation.y=Math.PI;world.add(sign);
    const neon=new T.Mesh(new T.PlaneGeometry(6.2,1.1),new T.MeshBasicMaterial({map:ledSign('세탁 · 건조 · 24시간','#ff8a4d')}));
    neon.position.set(x+5.4,4.55,z+front-0.4);neon.rotation.y=Math.PI;world.add(neon);
    // 옥상 간판
    const roofSign=new T.Mesh(new T.PlaneGeometry(9,1.6),new T.MeshBasicMaterial({map:signBoard('햇살빨래방','#f4efe2','#1d4f68',{w:1024,h:192})}));
    roofSign.position.set(x,h+1.6,z+front+0.4);roofSign.rotation.y=Math.PI;world.add(roofSign);
    for(const s of [-1,1])box(world,.14,2.2,.14,x+s*4.2,h+.9,z+front+0.4,trimDark);
    // 야외 의자·세탁물 수레·화분
    for(const px of [x-8,x+8]){box(world,1.1,.1,.6,px,.55,z+front-1.9,mat(0x3d6fb0));box(world,.08,.45,.5,px,.3,z+front-1.9,metalM);}
    box(world,1.2,1.0,.8,x+9.8,.6,z+front-1.4,mat(0xe2e6e8));
    for(const px of [x-10,x-2.6,x+3.4]){box(world,.8,.7,.8,px,.38,z+front-1.2,mat(0x8a5a3c));box(world,.9,.4,.9,px,.78,z+front-1.2,mat(0x3f7a45));}
    colliders.push({x,z,w,d});
    facilities.push({kind:'laundromat',x,z,w,d});
  })();

  /* ---------- 장소 랜드마크 (정류장별) ---------- */
  const beige=mat(0xd8cdb8),brickM2=mat(0xb96a52,{map:brick(1)}),officeGlass=mat(0x6f93ab,{roughness:.28,metalness:.34}),schoolWall=mat(0xe4dcc8),hillM=mat(0x4f7a45),plazaM=mat(0xcfcbc2),canopyM=mat(0xdfe4e6);
  const winM=mat(0x7d94a8),trimM=mat(0x536b7d),yardM=mat(0x9fc48f),fenceM=mat(0x5f8f5a),orangeM=mat(0xd88b3a),woodM=mat(0x7a6148),cream2=mat(0xc9c2b2),gateM=mat(0xb6ae9c),greyM=mat(0xd7dbdd);
  for(const s of routes.trunk.stops.concat(routes.village.stops,routes.express.stops,routes.loop.stops,routes.branch.stops,routes.night.stops)){
    if(s.terminal&&s.place==='terminal'&&s.name.includes('종점'))continue;
    if(s.name==='서부 차고지')continue;
    const a=Math.atan2(s.dx,s.dz),cs=Math.cos(a),sn=Math.sin(a),rx=-s.dz,rz=s.dx;
    let bx=s.curbX+rx*16,bz=s.curbZ+rz*16,okLandmark=false;
    for(let k=0;k<4;k++){
      const nx=s.curbX+rx*(16+k*7),nz=s.curbZ+rz*(16+k*7);
      if(nearestRoad(nx,nz).edge>2.5){bx=nx;bz=nz;okLandmark=true;break;}
    }
    if(!okLandmark)continue;
    const lp=(lx,lz)=>[bx+lx*cs+lz*sn,bz-lx*sn+lz*cs];
    const add=(m,lx,y,lz,w,h,d,rot=0)=>{const [x,z]=lp(lx,lz);B.box(m,x,y,z,w,h,d,a+rot);};
    const place=s.place;
    if(place==='apartment'){
      for(const lz of [-16,0,16]){add(beige,-16,15,lz,14,30,10);add(roofTop,-16,30.5,lz,14.8,.7,10.8);add(winM,-9,15,lz,.3,29,9.2);
        for(let k=0;k<7;k++)add(winM,-9.1,3.2+k*4.2,lz,.5,1.0,8.8);
        add(beige,-7.4,15.6,lz,2.6,4.4,3.2);add(roofTop,-7.4,17.9,lz,3.0,.4,3.6);
        add(greyM,-17.4,31.8,lz-2,2.6,2.4,2.6);add(greyM,-13.4,31.8,lz+2,2.6,2.4,2.6);}
      add(plazaM,-4,.16,0,10,.3,44);
      add(trimWhite,-7.8,15,0,.3,30,10.2);
    }else if(place==='company'){
      add(officeGlass,-13,22,0,16,44,14);add(trimM,-4.6,22,0,.5,43,13.6);add(plazaM,-3,.18,0,12,.32,30);add(winM,-6,2.6,0,1.2,5.2,5.2);
      add(officeGlass,-15,50,0,12,14,11);add(trimM,-8.8,50,0,.5,13,10.6);
      for(let k=1;k<11;k++){add(trimWhite,-13,4+k*4,0,16.5,.18,.4);add(trimWhite,-13,4+k*4,-7.2,16.5,.18,.4);}
      add(canopyM,-2.6,4.2,0,5.2,.25,9);for(const lz of [-3.6,3.6])add(metalM,-1.4,2.1,lz,.2,4.2,.2);
      // 유리 로비 내부 실루엣
      add(mat(0x123047,{emissive:0x0d2030,emissiveIntensity:.3}),-5.6,2.7,0,.1,4.6,10);
    }else if(place==='market'){
      add(brickM2,-14,4.6,0,18,9,26);add(canopyM,-6,7.2,0,4,.4,26);
      for(let i=0;i<7;i++)add(awningMats[i%4],-5.4,5.4,-11+i*3.7,3.2,.5,2.6);
      add(awningMats[0],-4.6,3.4,0,.5,2.4,24);
      for(const [lz,txt,col] of [[-9,'시장','#c0392b'],[-3,'청과','#1f6f3f'],[3,'빵집','#b9791f'],[9,'정육','#8e3b46']]){
        const sg=new T.Mesh(new T.PlaneGeometry(3.6,.8),new T.MeshBasicMaterial({map:labelTexture(txt,col,'#fff',256,64)}));
        const [gx,gz]=lp(-4.9,lz);sg.position.set(gx,7.4,gz);sg.rotation.y=a+Math.PI/2;world.add(sg);
      }
      add(winM,-6.4,3.0,0,.2,2.4,20);
    }else if(place==='school'){
      add(schoolWall,-17,9,0,40,18,14);add(roofTop,-17,17.6,0,40.6,.8,14.6);add(yardM,-4,.14,0,24,.2,34);add(fenceM,-4,.6,16,24,.4,1.2);add(fenceM,-4,.6,-16,24,.4,1.2);
      add(metalM,-3.6,1.9,9,.2,3.8,.2);add(orangeM,-3.6,3.4,9,.16,1.1,1.4);add(metalM,-3.6,1.9,-9,.2,3.8,.2);add(orangeM,-3.6,3.4,-9,.16,1.1,1.4);
      add(woodM,-30,1.6,0,3,3.2,3);
      add(schoolWall,-9,11,12,6,22,6);add(roofTop,-9,22.4,12,6.6,.6,6.6);add(mat(0xf4f2e8),-8.6,19,12.2,.2,3,3);
      for(const lz of [-12,12]){add(brickM2,-2.4,2.2,lz,1.2,4.4,1.2);add(roofTop,-2.4,4.6,lz,1.6,.3,1.6);}
      // 학교 울타리·현수막
      for(let lz=-14;lz<=14;lz+=2.4)add(fenceM,-15,.75,lz,.08,1.5,.08);
      add(mat(0xd23b3b),-15,2.2,0,.1,.9,10);
    }else if(place==='university'){
      add(cream2,-19,12,0,26,24,20);add(roofTop,-19,24.4,0,26.6,.8,20.6);add(beige,-2,2.6,0,3.4,5.2,3.4);add(beige,-15,2.6,0,3.4,5.2,3.4);
      add(beige,-8,4.2,0,3.4,3.2,3.4);add(plazaM,-6,.16,0,12,.26,26);
      add(cream2,-9,14,14,5,28,5);add(roofTop,-9,28.4,14,5.6,.6,5.6);
      for(const lz of [-2,2])add(beige,-2.2,3.4,lz,2.2,6.8,2.2);add(metalM,-.6,7.2,0,3.6,.3,.3);
    }else if(place==='mountain'){
      const [hx,hz]=lp(-38,0);const hill=new T.Mesh(new T.ConeGeometry(32,18,14),hillM);hill.position.set(hx,8.6,hz);world.add(hill);
      for(const [lx,lz] of [[-20,-10],[-22,8],[-26,-2],[-16,12],[-30,4],[-18,-16]])add(leafM,lx,6,lz,6,7,6);
      add(woodM,-10,1.4,4,1.2,2.8,1.2);
      for(const lz of [-3.2,3.2])add(woodM,-9.5,2.6,lz,.5,5.2,.5);
      add(woodM,-9.5,5.2,0,.6,.6,7.4);add(woodM,-9.5,4.7,0,.5,.5,6.2);
      const gate=new T.Mesh(new T.PlaneGeometry(4.2,.9),new T.MeshBasicMaterial({map:labelTexture('등산로  TRAIL','#4a3a22','#f4ecd8',256,64),side:T.DoubleSide}));
      const [gx,gz]=lp(-9.2,0);gate.position.set(gx,4.9,gz);gate.rotation.y=a+Math.PI/2;world.add(gate);
      for(const [lx,lz,sx] of [[-13,-8,2.2],[-16,6,3],[-20,-14,2.6]]){const [rx2,rz2]=lp(lx,lz);const rock=new T.Mesh(new T.IcosahedronGeometry(sx,0),mat(0x8d8b84));rock.position.set(rx2,sx*.5,rz2);world.add(rock);}
      add(woodM,-13,1.5,0,4,3,5);add(roofTop,-13,3.2,0,4.6,.4,5.6);
    }else if(place==='terminal'){
      if(s.route?false:false){}
      for(const [lx,lz] of [[-6,-8],[-6,8],[-20,-8],[-20,8]])add(metalM,lx,3.4,lz,.5,6.8,.5);
      add(canopyM,-13,7.4,0,17,.5,20);add(greyM,-28,4,-4,16,8,10);add(greyM,-28,4,8,16,8,10);
    }
    // 간판
    const label=new T.Mesh(new T.PlaneGeometry(place==='university'?7:5.4,.95),new T.MeshBasicMaterial({map:labelTexture(s.name,'#123047','#ffe9a8'),transparent:true}));
    label.rotation.y=a+Math.PI/2;const [sx,sz]=lp(place==='mountain'?-9:-2.2,0);label.position.set(sx,place==='mountain'?3.6:6.2,sz);world.add(label);
    // 랜드마크 발자국(겹침 검사용)
    const fp=place==='school'?{w:44,d:18}:place==='apartment'?{w:26,d:46}:place==='university'?{w:30,d:24}:{w:28,d:24};
    facilities.push({kind:'landmark:'+place,name:s.name,x:bx,z:bz,w:fp.w,d:fp.d});
  }

  /* ---------- 가로수 배치 ---------- */
  for(const r of roads){
    const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],l=Math.hypot(dx,dz);if(r.type==='highway'||r.type==='bridge'||l<20)continue;
    for(let t=14;t<l-10;t+=30){
      for(const sign of [-1,1]){
        const x=r.a[0]+dx/l*t-dz/l*(r.w/2+3.0)*sign,z=r.a[1]+dz/l*t+dx/l*(r.w/2+3.0)*sign;
        if(nearestRoad(x,z).edge<1.4||colliders.some(b=>Math.abs(x-b.x)<b.w/2+2&&Math.abs(z-b.z)<b.d/2+2))continue;
        if(rand()<.62)instTree(x,z,.75+rand()*.6);
        else {B.box(mat(0x2f4a3a),x,.5,z,.9,.12,.9);B.box(leaf2,x,.85,z,1.2,.6,1.2);}
      }
    }
  }
  treeM.count=nt;world.add(treeM);

  /* ---------- 신호등 레지스트리 ---------- */

  /* ---------- 한남대교 ---------- */
  const bridgeSteel=mat(0x7f96a6,{metalness:.45,roughness:.42}),bridgeConc=mat(0xbfc4c2,{roughness:.85});
  for(const x of [-10,50,110,170,230]){for(const z of [-188.5,-171.5])B.box(bridgeConc,x,-3.4,z,4.4,6.4,3.2);B.box(bridgeConc,x,-.55,-180,4.8,1.2,20.4);}
  for(const x of [-30,270])for(const z of [-192,-168])B.box(bridgeConc,x,1.4,z,3.2,3.4,3.2);
  for(const z of [-190.2,-169.8]){
    const arch=new T.Mesh(new T.TorusGeometry(78,1.15,8,48,Math.PI),bridgeSteel);
    arch.position.set(120,3.2,z);arch.scale.y=.46;world.add(arch);
    for(let t=0;t<=1;t+=.071){const ang=Math.PI*t,ax=120+78*Math.cos(ang),ay=3.2+78*Math.sin(ang)*.46;if(ay<4.2)continue;
      const h=new T.Mesh(new T.CylinderGeometry(.09,.09,ay-2.4,6),bridgeSteel);h.position.set(ax,(ay+2.4)/2,z);world.add(h);}
    for(let x=-36;x<=276;x+=13)B.box(bridgeSteel,x,1.2,z,.22,1.6,.22);
  }
  for(const [x,z,ry] of [[-44,-166.6,0],[284,-166.6,0],[-44,-193.4,Math.PI],[284,-193.4,Math.PI]]){
    const plaque=new T.Mesh(new T.PlaneGeometry(5.4,1.4),new T.MeshBasicMaterial({map:labelTexture('한남대교 HANNAM BR.','#12325a','#f4f6f8',512,128),side:T.DoubleSide}));
    plaque.position.set(x,4.4,z);plaque.rotation.y=ry;world.add(plaque);
  }

  /* ---------- 톨게이트 ---------- */
  const tollGroup=new T.Group();tollGroup.position.set(toll.x,0,toll.z);world.add(tollGroup);
  const booth=mat(0xe8e4da),glass2=mat(0x638d9f,{roughness:.2,metalness:.3}),redM2=mat(0xcc3636);
  for(const z of [-14,-10,-6,-2,2,6,10,14]){box(tollGroup,3,2.6,2.4,0,1.55,z,booth);box(tollGroup,3.04,1.0,2.44,0,1.95,z,glass2);box(tollGroup,4,.3,3.2,0,3.0,z,redM2);}
  box(tollGroup,8,.5,34,0,5.6,0,metalM);for(const z of [-18,18])box(tollGroup,.55,5.5,.55,0,2.85,z,metalM);
  const sign=new T.Mesh(new T.PlaneGeometry(8,1.4),new T.MeshBasicMaterial({map:labelTexture('하이패스 · TOLL','#155b42'),side:T.DoubleSide}));sign.rotation.y=-Math.PI/2;sign.position.set(-4.1,5.3,0);tollGroup.add(sign);

  /* ---------- 지상 철도·건널목 ---------- */
  const railSteel=mat(0x9aa3a9,{metalness:.72,roughness:.32});
  const railBallast=mat(0x8b8377,{map:gravel(),roughness:1}),railSleeper=mat(0x5a4634);
  function railStrip(z0,z1,y0,y1){
    const len=Math.hypot(z1-z0,y1-y0)||1,my=(y0+y1)/2,mz=(z0+z1)/2,tilt=Math.atan2(y1-y0,z1-z0);
    B.boxRot(railBallast,rail.x,my+.02,mz,6.8,.22,len,-tilt,0,0);
    for(const off of [-3.42,-1.98,1.98,3.42])B.boxRot(railSteel,rail.x+off,my+.24,mz,.16,.16,len,-tilt,0,0);
    for(let z=z0;z<z1;z+=2.6)B.box(railSleeper,rail.x,my+.14,z,6.0,.12,.5);
  }
  railStrip(rail.from,rail.dip.from,0,0);
  for(let z=rail.dip.from;z<rail.dip.to;z+=10)railStrip(z,z+10,railDipY(z),railDipY(z+10));
  railStrip(rail.dip.to,rail.to,0,0);
  const crossZ=rail.crossZ,crossX=rail.x,crossBarriers=[];
  box(world,13,.07,18.2,crossX,.19,crossZ,mat(0x3c4147));
  const xMark=decalCanvas(256,256,a=>{a.strokeStyle='#e8c33a';a.lineWidth=24;a.beginPath();a.moveTo(28,28);a.lineTo(228,228);a.moveTo(228,28);a.lineTo(28,228);a.stroke();});
  roadDecal(world,8.6,8.6,xMark,1,0,crossX-15,crossZ);
  roadDecal(world,2.5,7.0,textCanvas('철길건널목'),1,0,crossX-25,crossZ-4.6);
  B.box(whiteM,crossX-12,.272,crossZ+4.5,.6,.02,9);
  const mkBarrier=(bx,bz,dir)=>{
    const g=new T.Group();g.position.set(bx,0,bz);world.add(g);
    box(g,.24,2.5,.24,0,1.25,0,metalM);
    box(g,.86,.6,.5,0,2.62,0,mat(0x262b2f));
    const lens=[];
    for(const s of [-1,1]){const m=new T.MeshBasicMaterial({color:0x3a1010});lens.push(m);const c=new T.Mesh(new T.CircleGeometry(.15,12),m);c.position.set(s*.24,2.64,dir*.27);c.rotation.y=dir>0?0:Math.PI;g.add(c);}
    const cb=new T.Group();cb.position.set(0,1.95,dir*.12);g.add(cb);
    const b1=box(cb,1.5,.18,.06,0,0,0,mat(0xf0efe6));b1.rotation.z=.72;
    const b2=box(cb,1.5,.18,.06,0,0,0,mat(0xf0efe6));b2.rotation.z=-.72;
    const arm=new T.Group();arm.position.set(0,1.18,0);arm.rotation.x=-dir*1.32;g.add(arm);
    for(let i=0;i<7;i++)box(arm,.15,.15,1.2,0,0,dir*(.6+i*1.2),i%2?mat(0xd23b32):mat(0xefefe4));
    crossBarriers.push({arm,lens,up:-dir*1.32,down:0});
  };
  mkBarrier(crossX-10,-170.6,-1);mkBarrier(crossX+10,-189.4,1);

  /* ---------- 기차역 ---------- */
  const stZ=rail.stationZ;
  for(const px of [rail.x-7.2,rail.x+7.2]){
    box(world,6,.9,64,px,.45,stZ,mat(0xb9bdb6));
    box(world,5.6,.06,63,px,.93,stZ,mat(0xd6d8d2));
    box(world,.5,.06,63,px+(px<rail.x?-2.4:2.4),.95,stZ,tactile2M);
    for(let z=stZ-30;z<=stZ+30;z+=10)box(world,.2,3.2,.2,px+(px<rail.x?-2.5:2.5),2.5,z,metalM);
    box(world,5.8,.24,62,px+(px<rail.x?-0.4:0.4),4.1,stZ,mat(0xdfe4e6));
    for(let z=stZ-26;z<=stZ+26;z+=13)box(world,.5,.9,1.8,px,1.5,z,mat(0x4a6a86));
  }
  box(world,11,5.2,18,rail.x-16,2.6,stZ,mat(0xd8d2c4));
  box(world,11.4,.5,18.4,rail.x-16,5.4,stZ,roofTop);
  const stSign=new T.Mesh(new T.PlaneGeometry(6.4,1.2),new T.MeshBasicMaterial({map:labelTexture('한빛역  HANBIT','#12325a','#f4f6f8',512,128),side:T.DoubleSide}));stSign.position.set(rail.x-16,4.3,stZ+9.15);world.add(stSign);
  for(const px of [rail.x-7.2,rail.x+7.2]){const s2=new T.Mesh(new T.PlaneGeometry(5.2,1.0),new T.MeshBasicMaterial({map:labelTexture('한빛역','#ffffff','#12325a'),side:T.DoubleSide}));s2.position.set(px,3.4,stZ-31);world.add(s2);}

  /* ---------- 터널 ---------- */
  const tz=tunnel.z,t0=tunnel.x,t1=tunnel.to,tw=tunnel.halfW,th=tunnel.height;
  const tunnelWall=mat(0x72787c,{roughness:.92,map:concretePanel()}),tunnelDark=mat(0x454b4f,{roughness:.95}),portalM=mat(0xb9bdb9);
  for(const zz of [tz-tw,tz+tw])box(world,t1-t0,th,.6,(t0+t1)/2,th/2,zz,tunnelWall);
  // 상단은 열린 구조(절개지) — 하늘과 도시가 보이도록 덮개를 두지 않는다.
  for(const zz of [tz-tw+.3,tz+tw-.3])box(world,t1-t0,.5,.5,(t0+t1)/2,th-.25,zz,tunnelDark);
  for(const px of [t0,t1]){
    for(const zz of [tz-tw-.9,tz+tw+.9])B.box(portalM,px,(th+1.4)/2,zz,3.2,th+1.4,2.6);
    B.box(portalM,px,th+.8,tz,3.2,1.6,tw*2+5.2);
  }
  for(let x=t0+6;x<t1-4;x+=8)box(world,.5,.12,.5,x,th-.25,tz,mat(0xfff0c0,{emissive:0xffe9a8,emissiveIntensity:.9}));
  const hillM2=mat(0x5c7d4e,{roughness:.95,map:gravel()});
  box(world,54,12,26,-568,6,tz-30,hillM2);box(world,54,12,26,-568,6,tz+30,hillM2);box(world,54,8,26,-568,11,tz,hillM2);
  colliders.push({x:-568,z:tz-30,w:54,d:26},{x:-568,z:tz+30,w:54,d:26});

  /* ---------- 고속도로 ---------- */
  const soundGlass=mat(0xa8c6d4,{transparent:true,opacity:.26,depthWrite:false}),medianWall=mat(0xc9cdc9,{roughness:.9});
  for(const side of [-1,1]){
    const bz=180+side*17.2;
    for(const [x0,x1] of [[-652,-62],[292,642]]){
      const len=x1-x0,cx=(x0+x1)/2;
      box(world,len,1.0,.2,cx,.7,bz,medianWall);
      box(world,len,2.0,.08,cx,2.2,bz,soundGlass);
      for(let x=x0;x<=x1;x+=9)B.cyl(poleM,x,1.9,bz,.16,3.8);
      box(world,len,.12,.24,cx,3.75,bz,metalM);
    }
  }
  for(const [x0,x1] of [[-652,-62],[292,642]]){const len=x1-x0,cx=(x0+x1)/2;box(world,len,.85,.7,cx,.52,180,medianWall);}
  for(let x=-640;x<=636;x+=44)for(const side of [-1,1]){B.cyl(poleM,x,4.6,180+side*15.8,.18,9.2);B.box(lampM,x,9.3,180+side*14.7,2.2,.18,.4);}
  for(const ic of highwayIC){
    const dir=ic.side;
    for(let i=0;i<6;i++){
      const t0b=i/6,t1b=(i+1)/6,r=58,ang0=t0b*Math.PI/2,ang1=t1b*Math.PI/2;
      const ax=ic.x+dir*Math.sin(ang0)*r,az=180+dir*(16+(1-Math.cos(ang0))*r);
      const bx=ic.x+dir*Math.sin(ang1)*r,bz2=180+dir*(16+(1-Math.cos(ang1))*r);
      B.box(asphaltM,(ax+bx)/2,.22,(az+bz2)/2,7.5,.16,Math.hypot(bx-ax,bz2-az)+.4,Math.atan2(bx-ax,bz2-az));
      B.box(whiteM,(ax+bx)/2,.30,(az+bz2)/2,.2,.03,Math.hypot(bx-ax,bz2-az)+.4,Math.atan2(bx-ax,bz2-az));
    }
    const gx=ic.x+dir*30;
    for(const s of [-1,1])B.cyl(poleM,gx,4.4,180+s*13,.3,8.8);
    B.box(metalM,gx,8.6,180,28,.5,.5);
    const sg=new T.Mesh(new T.PlaneGeometry(9,2.2),new T.MeshBasicMaterial({map:labelTexture(ic.tag+'  IC','#0d5c3c','#ffffff',512,128),side:T.DoubleSide}));sg.position.set(gx,7.2,180);world.add(sg);
  }
  for(const op of overpasses){
    const {x,w}=op,deckY=6.6,deckLen=58;
    const conc=mat(0xc3c6c0,{roughness:.88,map:concretePanel()}),rail=mat(0xd6d8d2,{roughness:.7});
    // 고가 상판
    B.box(conc,x,deckY,180,w+.8,.9,deckLen);
    B.box(mat(0x6f7780,{roughness:.8}),x,deckY+.55,180,w+.3,.25,deckLen);
    for(const s of [-1,1]){
      box(world,.28,1.1,deckLen,x+s*(w/2-.05),deckY+1.0,180,rail);
      for(let z=180-deckLen/2+2;z<180+deckLen/2;z+=4)box(world,.34,.34,.34,x+s*(w/2-.05),deckY+1.0,z,metalM);
    }
    // 교각
    for(const zz of [158,202])for(const s of [-1,1]){
      box(world,1.5,deckY,1.5,x+s*(w/2-1.5),deckY/2,zz,conc);
      box(world,2.6,.5,2.6,x+s*(w/2-1.5),.3,zz,mat(0x9b9e98));
    }
    // 접속 램프(남/북)
    for(const dir of [-1,1]){
      const rampLen=32,drop=deckY,ang=Math.atan2(drop,rampLen);
      const cz=180+dir*(deckLen/2+rampLen/2);
      const slab=new T.Mesh(new T.BoxGeometry(w,.75,Math.hypot(rampLen,drop)),conc);
      slab.position.set(x,deckY/2+.1,cz);slab.rotation.x=dir*ang;world.add(slab);
      for(const s of [-1,1]){
        const rl=new T.Mesh(new T.BoxGeometry(.24,.8,Math.hypot(rampLen,drop)),rail);
        rl.position.set(x+s*(w/2-.05),deckY/2+1.0,cz);rl.rotation.x=dir*ang;world.add(rl);
      }
    }
    // 고가차도 표지
    const osign=new T.Mesh(new T.PlaneGeometry(5.2,1.0),new T.MeshBasicMaterial({map:labelTexture('고가차도  OVERPASS','#1b4a6b','#f2f8ff',512,96),side:T.DoubleSide}));
    osign.position.set(x,deckY+2.0,180);osign.rotation.y=0;world.add(osign);
    facilities.push({kind:'overpass',x,z:180,w:w+2,d:deckLen,skip:true});
  }
  for(const gx of [-560,300]){
    for(const s of [-1,1])B.cyl(poleM,gx,4.6,180+s*13.2,.28,9.2);
    B.box(metalM,gx,9.0,180,29,.45,.45);
    const sg=new T.Mesh(new T.PlaneGeometry(11,2.4),new T.MeshBasicMaterial({map:labelTexture('경부고속도로  GYEONGBU EXPWY','#0d5c3c','#ffffff',640,128),side:T.DoubleSide}));sg.position.set(gx,7.6,180);world.add(sg);
  }

  /* ---------- 차고지 ---------- */
  buildDepot(world,B,colliders,facilities);

  /* ---------- 어린이보호구역 ---------- */
  for(const zone of schoolZones){
    roadDecal(world,zone.w-1,zone.d*.9,schoolCanvas(),0,1,zone.x,zone.z,0.272);
    for(const s of [-1,1]){
      const px=zone.x+(zone.w/2+3.2)*s,pz=zone.z-zone.d/2+2;
      B.cyl(poleM,px,2.6,pz,.13,5.2);
      const t=new T.Mesh(new T.PlaneGeometry(1.5,1.5),new T.MeshBasicMaterial({map:new T.CanvasTexture(schoolCanvas()),side:T.DoubleSide}));
      t.position.set(px,3.1,pz);t.rotation.y=Math.PI/2*s;world.add(t);
      B.box(whiteM,zone.x+s*(zone.w/2-.6),.274,zone.z,.4,.02,zone.d*.9);
    }
    roadDecal(world,2.4,6.4,limitCanvas(30),0,1,zone.x,zone.z-zone.d/2+6);
  }

  /* ---------- 노면 표시(속도·버스·자전거·하이패스) ---------- */
  for(const [x,z] of [[-596,-172.6],[-430,-172.6],[-250,-172.6],[150,-172.6],[480,-172.6],[720,-172.6]])roadDecal(world,2.6,7.5,limitCanvas(50),1,0,x,z);
  for(const s of medianStops){
    roadDecal(world,2.6,7.2,textCanvas('버스'),s.dx,s.dz,s.x-s.dx*24,s.z-s.dz*24);
    roadDecal(world,2.2,5.2,textCanvas('BUS'),s.dx,s.dz,s.x-s.dx*33,s.z-s.dz*33);
    roadDecal(world,2.2,6.4,busZoneCanvas(),s.dx,s.dz,s.curbX-s.dx*2,s.curbZ-s.dz*2,.28);
  }
  for(const [x,z] of [[-500,-180],[300,-180],[-300,60],[-410,-300]])roadDecal(world,1.4,4.0,bikeCanvas(),0,1,x,z);
  const hipCanvas=hipassCanvas();
  for(let x=-560;x<-430;x+=8)roadDecal(world,1.0,5.4,hipCanvas,1,0,x,180);
  roadDecal(world,2.6,6.4,textCanvas('하이패스'),1,0,-470,174);

  /* ---------- 지하철 출입구·지하철역 (transit) ---------- */
  const transit=buildTransit(world,B);
  // transit의 출입구/역을 시설 목록에 등록
  for(const def of subwayLines)facilities.push({kind:'subwayExit',name:def.name,x:0,z:0,w:0,d:0,skip:true});
  facilities.push({kind:'metroStation',x:metroStation.x,z:metroStation.z,w:metroStation.w,d:metroStation.d});

  /* ---------- 배치 마무리 ---------- */
  bakeDirect(world);
  B.flush();
  flushDecals(world);
  /* 신호등 헤드 인스턴싱: 상태별 InstancedMesh 9개로 모든 교차로를 그린다 */
  const sigMeshes={};
  const sigGroups={ew:['green','yellow','red'],ns:['green','yellow','red'],ped:['green','red']};
  for(const kind in sigGroups)for(const state of sigGroups[kind]){
    const cap=Math.max(1,headList.filter(h=>h.kind===kind).length);
    const material=(kind==='ped'?PED_MATS:SIG_MATS)[state];
    const im=new T.InstancedMesh(new T.PlaneGeometry(1,1),material,cap);
    im.count=0;im.frustumCulled=false;world.add(im);sigMeshes[kind+'|'+state]=im;
  }
  function updateSignals(time){
    const cnt={};
    for(const hd of headList){
      const phase=hd.kind==='ped'?(crossSignalPhase(hd.light,time)==='green'?'green':'red'):(hd.kind==='ns'?crossSignalPhase(hd.light,time):signalPhase(hd.light,time));
      const key=hd.kind+'|'+phase,im=sigMeshes[key];if(!im)continue;
      const i=cnt[key]||0;if(i>=im.instanceMatrix.count)continue;
      im.setMatrixAt(i,hd.matrix);cnt[key]=i+1;
    }
    for(const key in sigMeshes){const im=sigMeshes[key];im.count=cnt[key]||0;im.instanceMatrix.needsUpdate=true;}
  }
  updateSignals(0);

  /* ---------- 겹침 검사 ---------- */
  // 도로 위를 침범한 건물/랜드마크/시설을 검사한다(중앙 승강장·톨게이트는 의도된 배치로 제외).
  for(const f of facilities){
    if(f.skip||f.kind==='signal')continue;
    const nr=nearestRoad(f.x,f.z);
    if(!nr)continue;
    if(f.kind==='metroStation')continue;
    const limit=nr.w/2+1.0;
    if(nr.dist<limit)overlaps.push({kind:f.kind,name:f.name||'',x:+f.x.toFixed(1),z:+f.z.toFixed(1),roadDist:+nr.dist.toFixed(2),need:+limit.toFixed(2)});
  }
  for(const c of colliders){
    const nr=nearestRoad(c.x,c.z);
    if(nr&&nr.dist<nr.w/2+2.0)overlaps.push({kind:'building',x:+c.x.toFixed(1),z:+c.z.toFixed(1),roadDist:+nr.dist.toFixed(2)});
  }

  const lights={hemi,sun,fill,lamp:lampM};
  const api={world,colliders,facilities,overlaps,lights,signals:[],signalHeads:headList,updateSignals,transit,train:transit.train?transit.train.g:null,crossings:[{z:crossZ,x:crossX,barriers:crossBarriers}],updateTransit:t=>updateTransit(transit,t),depot,metroStation};
  return api;
}

/* ==========================================================================
   차고지 — 배차실·정비 베이·세차 게이트·충전/주유·예비 버스·진출입 게이트
   ========================================================================== */
function buildDepot(world,B,colliders,facilities){
  const {x,z,w,d}=depot;
  const roofD=mat(0x70767a,{map:roof(),roughness:.95}),trimW=mat(0xe8e6df,{roughness:.8});
  const conc=mat(0xb9bcb7,{map:concretePanel(),roughness:.95}),steel=mat(0x6f7c86,{metalness:.45,roughness:.45}),glass=mat(0x86a8ba,{transparent:true,opacity:.4,depthWrite:false});
  // 야드 바닥
  B.box(conc,x,.12,z,w,.24,d);
  // 외곽 담장
  for(const s of [-1,1]){B.box(mat(0xa9a89e),x+s*w/2,.85,z,.5,1.7,d);B.box(mat(0xa9a89e),x,.85,z+s*d/2,w,1.7,.5);}
  // 정비동(차고) — 4개 베이
  const shedX=x-24,shedZ=z-34;
  B.box(conc,shedX,4.2,shedZ,74,8.4,26);
  B.box(roofD,shedX,8.7,shedZ,76,.8,27);
  B.box(trimW,shedX,8.9,shedZ,77,.3,28);
  for(let i=0;i<4;i++){
    const bx=shedX-26+i*17.3;
    B.box(mat(0x151a1e),bx,2.2,shedZ+13.1,12,4.4,.2);              // 베이 개구부
    B.box(steel,bx,4.7,shedZ+13.2,12.6,.5,.32);
    B.box(mat(0xe8b422),bx,4.45,shedZ+13.3,12.6,.22,.12);
    // 베이 내부 정비 리프트
    B.box(mat(0x3c444a),bx,1.0,shedZ+8,6,.2,2.2);
    B.cyl(mat(0xd6a02a),bx-2.6,1.3,shedZ+8,.3,2.6);B.cyl(mat(0xd6a02a),bx+2.6,1.3,shedZ+8,.3,2.6);
  }
  // 배차실(사무동)
  B.box(mat(0xd7d3c6),shedX+48,3.2,z-34,20,6.4,14);
  B.box(roofD,shedX+48,6.6,z-34,21,.6,15);
  for(let i=0;i<4;i++)B.box(glass,shedX+40+i*4.4,4.2,z-27.1,3.0,1.8,.16);
  B.box(mat(0x17466b),shedX+48,5.6,z-27.2,10,1.2,.12);
  const dsign=new T.Mesh(new T.PlaneGeometry(8,1.2),new T.MeshBasicMaterial({map:labelTexture('서부 차고지  배차실','#123f6a','#f4f6f8',640,128),side:T.DoubleSide}));
  dsign.position.set(shedX+48,3.4,z-26.9);world.add(dsign);
  // 세차 게이트 + 회전 브러시
  const washX=x+22,washZ=z+6;
  for(const s of [-1,1])B.box(steel,washX+s*5,3.0,washZ,.5,6.0,.5);
  B.box(steel,washX,6.0,washZ,10.6,.5,.6);
  for(const s of [-1,1]){const brush=new T.Mesh(new T.CylinderGeometry(.55,.55,4.6,14),mat(0x2f6fb0,{roughness:.9}));brush.position.set(washX+s*3.4,2.9,washZ);brush.rotation.z=.06*s;world.add(brush);}
  const wsign=new T.Mesh(new T.PlaneGeometry(7,1.0),new T.MeshBasicMaterial({map:labelTexture('세차 · WASH','#1d6a8c','#eaf7ff',512,128),side:T.DoubleSide}));wsign.position.set(washX,5.0,washZ+3.2);world.add(wsign);
  // 충전·주유
  for(let i=0;i<3;i++){
    const cx=x+30+i*7,cz=z+30;
    B.box(mat(0xe3e6e6),cx,1.1,cz,1.4,2.2,1.0);B.box(mat(0x2d6bb5),cx,2.3,cz,1.5,.4,1.1);
    B.box(mat(0xe8c33a),cx,1.5,cz+.52,.8,.5,.04);
    B.cyl(steel,cx+.9,1.4,cz,.1,2.8);
  }
  const fsign=new T.Mesh(new T.PlaneGeometry(7,1.0),new T.MeshBasicMaterial({map:labelTexture('충전 · FUEL','#1a5c3c','#eafff2',512,128),side:T.DoubleSide}));fsign.position.set(x+37,3.3,z+30);world.add(fsign);
  // 예비 버스 3대(정박)
  for(let i=0;i<3;i++){
    const bx=x-2+i*16,bz=z+26;
    const g=new T.Group();g.position.set(bx,0.28,bz);world.add(g);
    const col=i===0?0x1e65bb:i===1?0x24854d:0xbb394b;
    box(g,2.5,2.9,11,0,1.75,0,mat(col,{roughness:.4}));box(g,2.3,1.0,10.2,0,2.7,0,mat(0x2a343c));box(g,2.44,.22,10.4,0,1.0,0,mat(0xf0f1ed));
    for(const zz of [-3.6,3.6])for(const s of [-1,1]){const wh=cyl(g,.46,.46,.3,s*1.12,.46,zz,mat(0x202326),16);wh.rotation.z=Math.PI/2;}
    box(g,2.2,.9,.06,0,2.1,5.52,mat(0x1a2833));box(g,1.9,.28,.06,0,2.85,5.53,mat(0xffc94a,{emissive:0xffb43a,emissiveIntensity:.4}));
  }
  // 진출입 게이트(차단기)
  const gate=depot.gate;
  B.cyl(steel,gate.x-6.8,1.3,-174,.14,2.6);B.box(mat(0x262b2f),gate.x-6.8,2.6,-174,.5,.5,.5);
  const arm=new T.Mesh(new T.BoxGeometry(7,.16,.16),mat(0xe8e8e0));arm.position.set(gate.x-3.4,1.9,-174);world.add(arm);
  for(let i=0;i<7;i++)box(world,.9,.17,.17,gate.x-6.6+i*.9,1.9,-174,i%2?mat(0xd23b32):mat(0xf2f2ea));
  const gsign=new T.Mesh(new T.PlaneGeometry(6,1.4),new T.MeshBasicMaterial({map:labelTexture('서부 차고지  WEST DEPOT','#0f3b58','#ffe9a8',640,128),side:T.DoubleSide}));gsign.position.set(gate.x,3.6,-177.4);gsign.rotation.y=Math.PI;world.add(gsign);
  colliders.push({x:shedX,z:shedZ,w:76,d:27},{x:shedX+48,z:z-34,w:21,d:15});
  facilities.push({kind:'depot',x,z,w,d:Math.max(d,120)});
}

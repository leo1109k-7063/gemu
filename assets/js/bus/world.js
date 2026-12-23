import * as T from '../landing/vendor/three.module.min.js';
import {roads,links,routes,nearestRoad,toll,intersections,stopLineOffset,rail,railX,railPose,railDipY,railCrossings,tunnel,subwayLines,highwayIC,depot,metroStation,metroLines,schoolZones,project,overpasses,landmarks,CITY,river,highway,ramps,groundHeight,medianStops,mountainHeight,mountainMask,landZone,openLots,signalLegs,lanesPerDirection,laneWidth} from './map.js?v=20261223bushq3';
import {mat,box,cyl,labelTexture,Batch,RibbonBatch,bakeWorld,rand,resetSeed,createDistanceRenderer} from './prims.js?v=20261223bushq3';
import {asphalt,sidewalk,tactile,roof,gravel,brick,tileWall,concretePanel,plaster,curtainGlass,apartmentFacade,officeFacade,storefront,awning,signBoard,ledSign,destLed,stoneLedge,subwayTile,seatFabric,floorGrip,glassPane,envEquirect} from './textures.js?v=20261223bushq4';
import {buildTransit,updateTransit} from './transit.js?v=20261223bushq4';
import {signalPhase,crossSignalPhase,signalForDir,slotById,roadLimit} from './sim.js?v=20261223bushq3';
import {buildRoads,Y} from './roads.js?v=20261223bushq4';
import {buildBuildings} from './buildings.js?v=20261223bushq4';
import {buildLandmarks} from './landmarks.js?v=20261223bushq4';
export {mat,box,cyl,labelTexture} from './prims.js?v=20261223bushq3';

const KFONT='"Noto Sans KR","Noto Sans CJK KR",system-ui,sans-serif';
const hex=c=>'#'+c.toString(16).padStart(6,'0');

/* ---------- 노면 데칼 ---------- */
function decalCanvas(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c;}
const decalTexCache=new WeakMap();
const decalQueue=new Map();
function roadDecal(world,w,l,canvas,dx,dz,x,z,y=Y.decal){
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
    const m=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4});
    const im=new T.InstancedMesh(new T.PlaneGeometry(1,1),m,arr.length);
    arr.forEach((d,i)=>{pv.set(d.x,d.y,d.z);sv.set(d.w,d.l,1);mm.compose(pv,d.q,sv);im.setMatrixAt(i,mm);});
    im.instanceMatrix.needsUpdate=true;im.renderOrder=3;im.frustumCulled=false;world.add(im);
  }
  decalQueue.clear();
}
const _cvs=new Map();
const memo=(key,fn)=>{let v=_cvs.get(key);if(!v)_cvs.set(key,v=fn());return v;};
const arrowCanvas=kind=>memo('arrow'+kind,()=>decalCanvas(256,512,(a,w,h)=>{
  a.fillStyle='#f2f4f6';a.strokeStyle='#f2f4f6';a.lineWidth=46;a.lineCap='butt';
  if(kind==='left'||kind==='right'){
    const s=kind==='left'?-1:1;
    a.beginPath();a.moveTo(w/2,470);a.lineTo(w/2,190);a.stroke();
    a.beginPath();a.moveTo(w/2+s*92,190);a.lineTo(w/2,110);a.lineTo(w/2,270);a.closePath();a.fill();
  }else{
    a.beginPath();a.moveTo(w/2,478);a.lineTo(w/2,110);a.stroke();
    a.beginPath();a.moveTo(w/2,26);a.lineTo(w/2-86,168);a.lineTo(w/2+86,168);a.closePath();a.fill();
  }
}));
const textCanvas=(text,{fg='#f2f4f6',w=256,h=512}={})=>memo('text'+text+fg+w+h,()=>decalCanvas(w,h,(a)=>{
  const chars=[...text],n=chars.length;
  const size=Math.min(h/n*.92,w*.84);
  a.fillStyle=fg;a.font=`bold ${Math.round(size)}px "Noto Sans KR",system-ui,sans-serif`;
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
const busDiamondCanvas=()=>memo('busdiamond',()=>decalCanvas(256,384,(a,w,h)=>{
  a.strokeStyle='#eef4fb';a.lineWidth=30;a.beginPath();a.moveTo(w/2,26);a.lineTo(w-30,h/2);a.lineTo(w/2,h-26);a.lineTo(30,h/2);a.closePath();a.stroke();
  a.fillStyle='#eef4fb';a.font='bold 40px "Noto Sans KR",sans-serif';a.textAlign='center';a.fillText('BUS',w/2,h/2+14);
}));
const schoolCanvas=()=>memo('school',()=>decalCanvas(512,512,(a,w,h)=>{
  a.fillStyle='rgba(196,58,52,.82)';a.fillRect(0,0,w,h);
  a.fillStyle='#f7f2e4';a.font=`bold 96px ${KFONT}`;a.textAlign='center';a.fillText('어린이',w/2,200);a.fillText('보호구역',w/2,320);
  a.strokeStyle='#f7f2e4';a.lineWidth=16;a.strokeRect(24,24,w-48,h-48);
}));
const bikeCanvas=()=>memo('bike',()=>decalCanvas(256,512,(a,w,h)=>{
  a.strokeStyle='#f2f4f6';a.lineWidth=14;a.beginPath();a.arc(w/2,150,54,0,7);a.stroke();a.beginPath();a.arc(w/2,400,54,0,7);a.stroke();
  a.beginPath();a.moveTo(w/2,150);a.lineTo(w/2-40,270);a.lineTo(w/2+30,300);a.lineTo(w/2+8,400);a.moveTo(w/2,400);a.lineTo(w/2+50,270);a.lineTo(w/2+4,255);a.stroke();
}));
const manholeCanvas=()=>memo('manhole',()=>decalCanvas(128,128,(a,w,h)=>{
  a.fillStyle='rgba(36,40,44,.5)';a.beginPath();a.arc(w/2,h/2,52,0,7);a.fill();
  a.strokeStyle='rgba(140,146,150,.45)';a.lineWidth=4;a.beginPath();a.arc(w/2,h/2,44,0,7);a.stroke();
}));

/* ---------- 신호등 헤드 ---------- */
function signalHeadCanvas(state){
  return decalCanvas(512,128,(a,w,h)=>{
    a.fillStyle='#14181c';a.fillRect(0,0,w,h);
    a.fillStyle='#0a0d10';a.fillRect(6,6,w-12,h-12);
    a.fillStyle='#1e252b';a.fillRect(10,10,w-20,h-20);
    const lens=[['red','#ff2c1e'],['yellow','#ffc32e'],['left','#2ee07a'],['green','#2ee07a']];
    lens.forEach(([key,col],i)=>{
      const x=70+i*124,y=h/2,r=38;
      a.fillStyle='#0d1114';a.beginPath();a.arc(x,y-6,r+10,Math.PI,0);a.fill();a.fillRect(x-r-10,y-6,2*(r+10),10);
      a.fillStyle='#2a3238';a.beginPath();a.arc(x,y,r+4,0,7);a.fill();
      const on=(state==='red'&&key==='red')||(state==='yellow'&&key==='yellow')||(state==='green'&&key==='green');
      if(on){a.shadowColor=col;a.shadowBlur=30;a.fillStyle=col;a.beginPath();a.arc(x,y,r,0,7);a.fill();a.shadowBlur=0;a.fillStyle='rgba(255,255,255,.55)';a.beginPath();a.arc(x-10,y-10,r*.34,0,7);a.fill();}
      else{a.fillStyle='#1a2024';a.beginPath();a.arc(x,y,r,0,7);a.fill();}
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
      else{a.beginPath();a.moveTo(cx,cy-26);a.lineTo(cx,cy+8);a.moveTo(cx,cy+8);a.lineTo(cx-12,cy+40);a.moveTo(cx,cy+8);a.lineTo(cx+12,cy+40);a.moveTo(cx,cy-16);a.lineTo(cx+16,cy+2);a.moveTo(cx,cy-16);a.lineTo(cx-16,cy+2);a.stroke();}
    };
    if(state==='red'){draw(w/2,86,'#ff3b2e',false);a.strokeStyle='#2a1414';a.lineWidth=9;a.beginPath();a.arc(w/2,190,32,0,7);a.stroke();}
    else{draw(w/2,86,'#22402c',false);draw(w/2,190,'#2ee07a',true);}
  });
}
const SIG_MATS={red:new T.MeshBasicMaterial({map:new T.CanvasTexture(signalHeadCanvas('red'))}),yellow:new T.MeshBasicMaterial({map:new T.CanvasTexture(signalHeadCanvas('yellow'))}),green:new T.MeshBasicMaterial({map:new T.CanvasTexture(signalHeadCanvas('green'))})};
const PED_MATS={red:new T.MeshBasicMaterial({map:new T.CanvasTexture(pedCanvas('red'))}),green:new T.MeshBasicMaterial({map:new T.CanvasTexture(pedCanvas('green'))})};
for(const m of Object.values(SIG_MATS))m.map.colorSpace=T.SRGBColorSpace;
for(const m of Object.values(PED_MATS))m.map.colorSpace=T.SRGBColorSpace;
export function setSignalState(sig,phase){if(sig.head)sig.head.material=SIG_MATS[phase]||SIG_MATS.green;if(sig.ped)sig.ped.material=phase==='red'?PED_MATS.green:PED_MATS.red;}

/* ---------- 하늘 ---------- */
const skyCache=new Map();
function skyTexture(slot){
  if(skyCache.has(slot.id))return skyCache.get(slot.id);
  const c=document.createElement('canvas');c.width=64;c.height=512;
  const a=c.getContext('2d'),g=a.createLinearGradient(0,0,0,512);
  const night=(slot.lamp||0)>.6;
  g.addColorStop(0,hex(slot.skyTop));
  g.addColorStop(.34,hex(slot.skyTop));
  g.addColorStop(.58,hex(slot.skyBottom));
  g.addColorStop(.74,hex(slot.fog));
  g.addColorStop(.80,night?'#131c2b':'#e8eef2');
  g.addColorStop(1,night?'#070c14':'#cfd9df');
  a.fillStyle=g;a.fillRect(0,0,64,512);
  // 태양/달 광휘
  const sp=slot.sunPos||[0,120,0],az=(Math.atan2(sp[0],sp[2])/(Math.PI*2)+.5)*64%64,elev=Math.max(.08,Math.min(.8,sp[1]/340));
  const sy=512*.78-elev*190;
  for(const ox of [-64,0,64]){const rg=a.createRadialGradient(az+ox,sy,2,az+ox,sy,84);rg.addColorStop(0,night?'rgba(200,220,255,.55)':'rgba(255,246,220,.95)');rg.addColorStop(.3,night?'rgba(140,170,220,.20)':'rgba(255,232,190,.45)');rg.addColorStop(1,'rgba(255,230,180,0)');a.fillStyle=rg;a.fillRect(az+ox-88,sy-88,176,176);}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.LinearFilter;t.minFilter=T.LinearFilter;skyCache.set(slot.id,t);return t;
}
const glowMats=[];
export function applyTimeOfDay(scene,lights,slot,renderer){
  scene.background=skyTexture(slot);
  scene.environment=envEquirect(slot);
  if(scene.fog){scene.fog.color.setHex(slot.fog);scene.fog.density=slot.fogDensity;}
  lights.sun.color.setHex(slot.sunColor);lights.sun.intensity=slot.sunIntensity;lights.sun.position.fromArray(slot.sunPos);
  lights.hemi.color.setHex(slot.hemiSky);lights.hemi.groundColor.setHex(slot.hemiGround);lights.hemi.intensity=slot.hemiIntensity;
  lights.fill.intensity=slot.headlight?.26:.36;
  lights.lamp.emissiveIntensity=slot.lamp;
  for(const m of glowMats)m.emissiveIntensity=(m.userData.base||.6)*((slot.lamp||0)*1.4+.06);
  if(renderer)renderer.toneMappingExposure=slot.exposure;
}

/* ========================================================================== */
export function buildWorld(scene){
  resetSeed(20261206);
  const world=new T.Group();scene.add(world);
  const colliders=[],facilities=[],overlaps=[],enterables=[];
  const B=new Batch(world),RB=new RibbonBatch();
  const hemi=new T.HemisphereLight(0xd8ebff,0x8b8976,2.2);scene.add(hemi);
  const sun=new T.DirectionalLight(0xffedd1,2.45);sun.position.set(-150,180,-100);scene.add(sun);
  const sun2=new T.DirectionalLight(0xbfd9ff,.5);sun2.position.set(240,120,180);scene.add(sun2);
  const fill=new T.DirectionalLight(0xc9e1ff,.36);fill.position.set(120,30,120);scene.add(fill);
  sun.castShadow=false;

  /* ---------- 바탕·물 ---------- */
  const grassM=mat(0x8ea57f,{map:gravel(),roughness:1}),grass2=mat(0x7f9a72,{roughness:1}),waterM=mat(0x3d7b9a,{roughness:.16,metalness:.25}),bankM=mat(0xbcbaad);
  const spanX=CITY.x1-CITY.x0+600,spanZ=CITY.z1-CITY.z0+600,cx0=(CITY.x0+CITY.x1)/2,cz0=(CITY.z0+CITY.z1)/2;
  box(world,8000,.5,8000,cx0,-.36,cz0,grassM);
  box(world,spanX,.5,spanZ,cx0,-.34,cz0,grass2);
  box(world,river.x1-river.x0,.3,spanZ,(river.x0+river.x1)/2,Y.water,cz0,waterM);
  for(const x of [river.x0,river.x1])box(world,5,.9,spanZ,x,.05,cz0,bankM);
  const walkM=mat(0xd7d3c4,{roughness:.9}),greenBelt=mat(0x6d9455,{roughness:1});
  for(const x of [river.x0-13,river.x1+13]){box(world,15,.18,spanZ-70,x,.03,cz0,walkM);box(world,11,.14,spanZ-70,x+(x<100?-16:16),.02,cz0,greenBelt);}

  // Continuous wooded hill, with graded shoulders next to roads.
  function terrainY(x,z){const h=mountainHeight(x,z);if(!h)return 0;const r=nearestRoad(x,z);const q=Math.max(0,Math.min(1,((r?.edge??100)-3)/30));return h*q*q*(3-2*q);}
  const hillGeo=new T.PlaneGeometry(440,490,100,110);hillGeo.rotateX(-Math.PI/2);const hp=hillGeo.attributes.position;
  for(let i=0;i<hp.count;i++){const x=hp.getX(i)-1090,z=hp.getZ(i)+500;hp.setXYZ(i,x,terrainY(x,z)+.018,z);}hillGeo.computeVertexNormals();world.add(new T.Mesh(hillGeo,mat(0x65834e,{roughness:1})));
  /* ---------- 나무 ---------- */
  const trunkM=mat(0x725541,{roughness:.95}),leafM=mat(0x466f43,{roughness:.9}),leafM2=mat(0x638b4d,{roughness:.9});
  const treeGeo=new T.IcosahedronGeometry(1,0);
  const treeIM=new T.InstancedMesh(treeGeo,leafM2,6500);const obj=new T.Object3D();let nt=0;
  function instTree(x,z,s=1,tone=0){
    if(nt>=6500)return;
    const h=terrainY(x,z);
    B.cyl(trunkM,x,h+1.7*s,z,.3*s,3.4*s);
    obj.position.set(x,h+3.7*s,z);obj.scale.set(1.9*s,2.4*s,1.9*s);obj.rotation.y=rand()*6.28;obj.updateMatrix();
    treeIM.setMatrixAt(nt++,obj.matrix);
  }
  function addTree(x,z,s=1){
    const r=nearestRoad(x,z);
    if(r&&r.edge<2.0)return;
    if(colliders.some(b=>Math.abs(x-b.x)<b.w/2+1.6&&Math.abs(z-b.z)<b.d/2+1.6))return;
    instTree(x,z,s);
  }

  /* ---------- 도로 ---------- */
  const rm=buildRoads(world,B,RB,{addTree});
  RB.flush(world);

  // Only mark a general straight approach where a matching road exists; no fictitious turn lanes.
  for(const j of intersections){if(!j.light)continue;for(const l of signalLegs(j)){
    const {dx,dz,w,reach,r}=l;
    if(w<12)continue;
    const d=reach+8,lw=laneWidth(r),x=j.x+dx*d+dz*lw/2,z=j.z+dz*d-dx*lw/2;
    const n=nearestRoad(x,z);if(n.edge>-.8||intersections.some(q=>q!==j&&!q.elevated&&Math.hypot(q.x-x,q.z-z)<(q.radius||0)+5))continue;
    if(signalLegs(j).some(q=>q.dx*dx+q.dz*dz<-.95))roadDecal(world,1.0,4.5,arrowCanvas('straight'),-dx,-dz,x,z,Y.mark+.004);
  }}

  /* ---------- 신호등 ---------- */
  const signalCaseM=mat(0x1b2026,{roughness:.6}),signalHoodM=mat(0x12171b,{roughness:.6});
  const headList=[];
  const _pq=new T.Quaternion(),_pe=new T.Euler(),_pm=new T.Matrix4(),_pv=new T.Vector3(),_ps=new T.Vector3();
  function addHead(kind,light,x,y,z,ry,w=2.2,h=.55,dir=null){
    _pe.set(0,ry,0);_pq.setFromEuler(_pe);_pv.set(x,y,z);_ps.set(w,h,1);
    headList.push({kind,light,dir,matrix:_pm.compose(_pv,_pq,_ps).clone()});
  }
  for(const L of intersections){
    if(!L.light)continue;
    for(const l of signalLegs(L)){
        const dx=-l.dx,dz=-l.dz,rw=l.r,rx=-dz,rz=dx;
        const px0=L.x-dx*(l.reach+3)+rx*(rw.w/2+1.2),pz0=L.z-dz*(l.reach+3)+rz*(rw.w/2+1.2);
        const armLen=rw.w/4+1.2;
        B.cyl(rm.poleM,px0,3.1,pz0,.18,6.2);
        B.box(rm.poleM,px0-rx*armLen/2,6.25,pz0-rz*armLen/2,.14,.14,armLen,Math.atan2(-rx,-rz));
        const hx=px0-rx*armLen,hz=pz0-rz*armLen,ry2=Math.atan2(-dx,-dz);
        B.box(signalCaseM,hx,6.25,hz,2.3,.62,.14,ry2);
        B.box(signalHoodM,hx,6.58,hz,2.34,.1,.34,ry2);
        addHead('a',L,hx-dx*.10,6.25,hz-dz*.10,ry2,2.2,.55,[dx,dz]);
    }
    // Place pedestrian heads on both actual sidewalk ends of each zebra crossing.
    for(const l of signalLegs(L))for(const side of [-1,1]){
      const px=-l.dz*side,pz=l.dx*side,cd=l.reach-1.5;
      const cx=L.x+l.dx*cd+px*(l.w/2+1),cz=L.z+l.dz*cd+pz*(l.w/2+1);
      B.cyl(rm.poleM,cx,1.35,cz,.11,2.7);
      addHead('ped',L,cx,2.55,cz,Math.atan2(-px,-pz),.44,.9,[l.dx,l.dz]);
    }
    facilities.push({kind:'signal',x:L.x,z:L.z,w:Math.max(L.w1,L.w2)+6,d:Math.max(L.w1,L.w2)+6,skip:true});
  }

  /* ---------- 가로등·가로수·맨홀 ---------- */
  for(const link of links){
    if(link.type==='highway'||link.w<5.4)continue;   // 좁은 골목엔 가로등·가로수를 세우지 않는다
    const total=link.total;
    const step=link.w<8.2?60:44;
    for(let t=20;t<total-14;t+=step){
      let acc=0,p=null,dir=[0,1];
      for(let i=1;i<link.pts.length;i++){
        const segLen=Math.hypot(link.pts[i][0]-link.pts[i-1][0],link.pts[i][1]-link.pts[i-1][1]);
        if(t<=acc+segLen||i===link.pts.length-1){
          const u=(t-acc)/Math.max(.001,segLen);
          p=[link.pts[i-1][0]+(link.pts[i][0]-link.pts[i-1][0])*u,link.pts[i-1][1]+(link.pts[i][1]-link.pts[i-1][1])*u];
          dir=[(link.pts[i][0]-link.pts[i-1][0])/segLen,(link.pts[i][1]-link.pts[i-1][1])/segLen];break;
        }
        acc+=segLen;
      }
      if(!p)continue;
      const ang=Math.atan2(dir[0],dir[1]);
      const sw=rm.swOf(link);
      for(const s of [-1,1]){
        const lx=p[0]-dir[1]*(link.w/2+sw*.6)*s,lz=p[1]+dir[0]*(link.w/2+sw*.6)*s;
        if(nearestRoad(lx,lz).dist<link.w/2+1)continue;
        B.cyl(rm.poleM,lx,3.4,lz,.16,6.8);
        B.box(rm.poleM,lx+Math.cos(ang)*.9,6.6,lz-Math.sin(ang)*.9,2.0,.14,.14,ang);
        B.box(rm.lampM,lx+Math.cos(ang)*1.7,6.5,lz-Math.sin(ang)*1.7,.62,.16,.3,ang);
      }
      // 가로수(보도 바깥)
      if(rand()<.75&&link.type!=='old'&&link.type!=='alley'){
        for(const s of [-1,1]){
          const tx=p[0]-dir[1]*(link.w/2+sw*.55)*s,tz=p[1]+dir[0]*(link.w/2+sw*.55)*s;
          if(nearestRoad(tx,tz).dist<link.w/2+1.2)continue;
          if(rand()<.55)instTree(tx,tz,.72+rand()*.5);
          else B.box(mat(0x2f4a3a),tx,.5,tz,.9,.12,.9);
        }
      }
      if(link.w>=12&&rand()<.5)roadDecal(world,.95,.95,manholeCanvas(),dir[0],dir[1],p[0]-dir[1]*1.6,p[1]+dir[0]*1.6,Y.decal);
    }
  }

  // Speed markings follow actual road geometry and the simulation's limit.
  for(const l of links){if(l.w<9||l.ramp||l.type==='highway'||l.bridge)continue;
    for(let k=0;k<l.segs.length;k+=12){const r=l.segs[k];if(r.len<5||Math.max(r.y0,r.y1)>.2)continue;
      const dx=(r.b[0]-r.a[0])/r.len,dz=(r.b[1]-r.a[1])/r.len,x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2;
      if(intersections.some(j=>!j.elevated&&Math.hypot(j.x-x,j.z-z)<(j.radius||0)+12))continue;
      for(const side of [-1,1]){const off=laneWidth(r)/2*side;roadDecal(world,1.7,4.2,limitCanvas(roadLimit(r)),dx*side,dz*side,x-dz*off,z+dx*off,Y.mark+.004);}
    }
  }

  /* ---------- 중앙버스차로 노면표시(버스전용 마름모·문자) — 가장 안쪽 차로 ---------- */
  for(const link of links){
    if(!link.busLane)continue;
    for(const seg of link.segs){
      if(seg.len<24||seg.ramp)continue;
      const dx=(seg.b[0]-seg.a[0])/seg.len,dz=(seg.b[1]-seg.a[1])/seg.len,ang=Math.atan2(dx,dz);
      const off=Math.max(1.6,laneWidth(seg)/2);
      for(let t=26;t<seg.len-16;t+=42){
        const x=seg.a[0]+dx*t,z=seg.a[1]+dz*t;
        if(intersections.some(j=>!j.elevated&&Math.hypot(j.x-x,j.z-z)<(j.radius||0)+10))continue;
        for(const s of [-1,1]){
          roadDecal(world,1.5,2.4,busDiamondCanvas(),dx,dz,x-dz*off*s,z+dx*off*s,Y.mark+.004);
          roadDecal(world,1.4,4.0,textCanvas('버스전용'),dx,dz,x-dz*off*s+dx*6.4,z+dx*off*s+dz*6.4,Y.mark+.004);
        }
      }
    }
  }

  /* ---------- 어린이보호구역 — 노면 표시·30 제한·표지판 ---------- */
  for(const zone of schoolZones){
    roadDecal(world,zone.w-1,zone.d*.9,schoolCanvas(),0,1,zone.x,zone.z,Y.mark+.004);
    for(const s of [-1,1]){
      const px=zone.x+(zone.w/2+3.4)*s,pz=zone.z-zone.d/2+2;
      B.cyl(rm.poleM,px,2.6,pz,.13,5.2);
      const t=new T.Mesh(new T.PlaneGeometry(1.5,1.5),new T.MeshBasicMaterial({map:new T.CanvasTexture(schoolCanvas()),side:T.DoubleSide}));
      t.position.set(px,3.1,pz);t.rotation.y=Math.PI/2*s;world.add(t);
    }
    roadDecal(world,2.4,6.4,limitCanvas(30),0,1,zone.x,zone.z-zone.d/2+6,Y.mark+.004);
  }

  /* ---------- 고속도로 시설 ---------- */
  const soundGlass=mat(0xa8c6d4,{transparent:true,opacity:.24,depthWrite:false,side:T.DoubleSide}),medianWall=mat(0xc9cdc9,{roughness:.9});
  const hwSpans=[[highway.from,-20],[272,highway.to]];
  for(const side of [-1,1]){
    const bz=highway.z+side*17.2;
    const gaps=highwayIC.flatMap(i=>[[i.x-180,i.x-65],[i.x+(i.x===-150?35:65),i.x+(i.x===-150?110:180)]]).sort((a,b)=>a[0]-b[0]);
    const spans=[];for(const [a,b] of hwSpans){let cur=a;for(const [g0,g1] of gaps){if(g1<=cur||g0>=b)continue;if(g0>cur)spans.push([cur,g0]);cur=Math.max(cur,g1);}if(cur<b)spans.push([cur,b]);}
    for(const [x0,x1] of spans){
      const len=x1-x0,cx=(x0+x1)/2;
      B.box(medianWall,cx,.7,bz,len,1.0,.24);
      B.box(soundGlass,cx,2.2,bz,len,2.4,.1);
      for(let x=x0;x<=x1;x+=26)B.cyl(rm.poleM,x,1.9,bz,.16,3.8);
      B.box(rm.steelM,cx,3.75,bz,len,.12,.24);
    }
  }
  for(const [x0,x1] of hwSpans){const len=x1-x0,cx=(x0+x1)/2;B.box(medianWall,cx,.52,highway.z,len,.85,.7);}
  for(const gx of [-980,120,860]){
    for(const s of [-1,1])B.cyl(rm.poleM,gx,4.6,highway.z+s*13.4,.28,9.2);
    B.box(rm.steelM,gx,9.0,highway.z,29,.45,.45);
    const sg=new T.Mesh(new T.PlaneGeometry(11,2.4),new T.MeshBasicMaterial({map:labelTexture('경부고속도로  GYEONGBU EXPWY','#0d5c3c','#ffffff',640,128),side:T.DoubleSide}));
    sg.position.set(gx,7.6,highway.z);world.add(sg);
  }
  /* 강 위 고속도로 교량 교각 */
  const bridgeConc=mat(0xbfc4c2,{roughness:.85});
  for(const x of [-10,40,90,140,190,240])for(const z of [highway.z-13,highway.z+13])B.box(bridgeConc,x,-3.0,z,4.2,6.0,2.6);

  /* ---------- 고가·램프 교각과 난간 ---------- */
  for(const link of links){
    if(!link.elev||link.type==='highway')continue;
    for(let i=1;i<link.pts.length;i++){
      const a=link.pts[i-1],b=link.pts[i];
      const ya=link.elev(0),ha=0;
      const segLen=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const y0=linkYe(link,a),y1=linkYe(link,b);
      if(Math.max(y0,y1)<.6)continue;
      // 교각
      const steps=Math.max(1,Math.round(segLen/26));
      for(let k=0;k<=steps;k++){
        const t=k/steps,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t,y=y0+(y1-y0)*t;
        if(y<1.2)continue;
        B.cyl(bridgeConc,x,y/2,z,1.5,y);
        B.box(bridgeConc,x,y+.1,z,3.4,.5,3.4);
      }
      // 난간
      const dir=[(b[0]-a[0])/segLen,(b[1]-a[1])/segLen];
      for(const s of [-1,1]){
        const off=link.w/2-.1;
        B.boxRot(rm.railM,(a[0]+b[0])/2-dir[1]*off*s,(y0+y1)/2+.55,(a[1]+b[1])/2+dir[0]*off*s,.16,.9,segLen,
          -Math.atan2(y1-y0,segLen),Math.atan2(dir[0],dir[1]),0);
      }
    }
  }
  function linkYe(link,p){
    let best=0,bd=1e9;
    for(let i=0;i<link.pts.length;i++){
      const d=Math.hypot(link.pts[i][0]-p[0],link.pts[i][1]-p[1]);
      if(d<bd){bd=d;best=link.elev?link.elev(link.acc[i]):0;}
    }
    return best;
  }

  /* ---------- 톨게이트 ---------- */
  const tollGroup=new T.Group();tollGroup.position.set(toll.x,0,toll.z);world.add(tollGroup);
  const booth=mat(0xe8e4da),glass2=mat(0x638d9f,{roughness:.2,metalness:.3}),redM2=mat(0xcc3636);
  for(const z of [-14,-10,-6,-2,2,6,10,14]){box(tollGroup,3,2.6,2.4,0,1.55,z,booth);box(tollGroup,3.04,1.0,2.44,0,1.95,z,glass2);box(tollGroup,4,.3,3.2,0,3.0,z,redM2);}
  box(tollGroup,8,.5,34,0,5.6,0,rm.steelM);
  for(const z of [-18,18])box(tollGroup,.55,5.5,.55,0,2.85,z,rm.steelM);
  const sign=new T.Mesh(new T.PlaneGeometry(8,1.4),new T.MeshBasicMaterial({map:labelTexture('하이패스 · TOLL','#155b42'),side:T.DoubleSide}));
  sign.rotation.y=-Math.PI/2;sign.position.set(-4.1,5.3,0);tollGroup.add(sign);

  /* ---------- 지상 철도·건널목·기차역 ---------- */
  const railSteel=mat(0x9aa3a9,{metalness:.72,roughness:.32});
  const railBallast=mat(0x8b8377,{map:gravel(),roughness:1}),railSleeper=mat(0x5a4634);
  function railStrip(z0,z1){
    for(const [off,w,h,m] of [[0,6.8,.22,railBallast],...[-3.42,-1.98,1.98,3.42].map(o=>[o,.16,.16,railSteel])]){const a=railPose(z0,off),b=railPose(z1,off),dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y;B.boxRot(m,(a.x+b.x)/2,(a.y+b.y)/2+(off?.24:.02),(a.z+b.z)/2,w,h,Math.hypot(dx,dz,dy)+.08,-Math.atan2(dy,Math.hypot(dx,dz)),Math.atan2(dx,dz),0);}
  }
  for(let z=rail.from;z<rail.to;z+=5)railStrip(z,Math.min(z+5,rail.to));
  for(let z=rail.from;z<rail.to;z+=2.6){const p=railPose(z);B.boxRot(railSleeper,p.x,p.y+.14,p.z,6,.12,.5,0,p.yaw,0);}
  const viaDek=mat(0xb9bdb6,{roughness:.85});
  for(let z=rail.viaduct.from;z<rail.viaduct.to;z+=8){const p=railPose(z+4);B.boxRot(viaDek,p.x,p.y-.55,p.z,8.6,.7,8.15,0,p.yaw,0);}
  for(let z=rail.viaduct.from+16;z<rail.viaduct.to-8;z+=26){const p=railPose(z);B.box(viaDek,p.x,p.y/2,p.z,2.6,p.y,2.6);}
  const railHillM=mat(0x5c7d4e,{roughness:.95,map:gravel()});
  box(world,90,26,140,rail.x,12,rail.tunnel.from+70,railHillM);
  for(const z of [rail.tunnel.from,rail.tunnel.to])B.box(mat(0x8d8f88),rail.x,3.2,z,10,7.2,1.2);
  colliders.push({x:rail.x,z:rail.tunnel.from+70,w:90,d:140});
  const xMark=decalCanvas(256,256,a=>{a.strokeStyle='#e8c33a';a.lineWidth=24;a.beginPath();a.moveTo(28,28);a.lineTo(228,228);a.moveTo(228,28);a.lineTo(28,228);a.stroke();});
  const crossingSets=[];
  const mkBarrier=(bx,bz,dir)=>{
    const g=new T.Group();g.position.set(bx,0,bz);g.userData.dynamic=true;world.add(g);
    box(g,.24,2.5,.24,0,1.25,0,rm.poleM);
    box(g,.86,.6,.5,0,2.62,0,mat(0x262b2f));
    const lens=[];
    for(const s2 of [-1,1]){const m=new T.MeshBasicMaterial({color:0x3a1010});lens.push(m);const c=new T.Mesh(new T.CircleGeometry(.15,12),m);c.position.set(s2*.24,2.64,dir*.27);c.rotation.y=dir>0?0:Math.PI;g.add(c);}
    const cb=new T.Group();cb.position.set(0,1.95,dir*.12);g.add(cb);
    const b1=box(cb,1.5,.18,.06,0,0,0,mat(0xf0efe6));b1.rotation.z=.72;
    const b2=box(cb,1.5,.18,.06,0,0,0,mat(0xf0efe6));b2.rotation.z=-.72;
    const arm=new T.Group();arm.position.set(0,1.18,0);arm.rotation.x=-dir*1.32;g.add(arm);
    for(let i=0;i<7;i++)box(arm,.15,.15,1.2,0,0,dir*(.6+i*1.2),i%2?mat(0xd23b32):mat(0xefefe4));
    return {arm,lens,up:-dir*1.32,down:0};
  };
  for(const c of railCrossings){
    const crossZ=c.z,crossX=rail.x;
    B.box(mat(0x3c4147),crossX,Y.mark,crossZ,13,.06,18.2);
    roadDecal(world,8.6,8.6,xMark,1,0,crossX-15,crossZ,Y.cross);
    roadDecal(world,2.5,7.0,textCanvas('철길건널목'),1,0,crossX-26,crossZ-4.8,Y.cross);
    const bars=[mkBarrier(crossX-10,crossZ+9.4,-1),mkBarrier(crossX+10,crossZ-9.4,1)];
    crossingSets.push({z:crossZ,x:crossX,barriers:bars});
    facilities.push({kind:'crossing',name:'철길건널목',x:crossX,z:crossZ,w:16,d:16,skip:true});
  }
  /* 한빛 기차역 */
  const stZ=rail.stationZ;
  for(const px of [rail.x-7.2,rail.x+7.2]){
    B.box(viaDek,px,.45,stZ,6,.9,64);
    B.box(mat(0xd6d8d2),px,.93,stZ,5.6,.06,63);
    B.box(rm.tactileM,px+(px<rail.x?-2.4:2.4),.95,stZ,.5,.06,63);
    for(let z=stZ-30;z<=stZ+30;z+=10)B.box(rm.poleM,px+(px<rail.x?-2.5:2.5),2.5,z,.2,3.2,.2);
    B.box(mat(0xdfe4e6),px+(px<rail.x?-0.4:0.4),4.1,stZ,5.8,.24,62);
    for(let z=stZ-26;z<=stZ+26;z+=13)B.box(mat(0x4a6a86),px,1.5,z,.5,.9,1.8);
  }
  B.box(mat(0xd8d2c4),rail.x-16,2.6,stZ,11,5.2,18);
  B.box(mat(0x70767a),rail.x-16,5.4,stZ,11.4,.5,18.4);
  const stSign=new T.Mesh(new T.PlaneGeometry(6.4,1.2),new T.MeshBasicMaterial({map:labelTexture('한빛역  HANBIT','#12325a','#f4f6f8',512,128),side:T.DoubleSide}));
  stSign.position.set(rail.x-16,4.3,stZ+9.15);world.add(stSign);

  /* ---------- 터널 ---------- */
  const tz=tunnel.z,t0=tunnel.x,t1=tunnel.to,tw=tunnel.halfW,th=tunnel.height;
  const tunnelWall=mat(0x72787c,{roughness:.92,map:concretePanel()}),tunnelDark=mat(0x454b4f,{roughness:.95}),portalM=mat(0xb9bdb9);
  for(const zz of [tz-tw,tz+tw])box(world,t1-t0,th,.6,(t0+t1)/2,th/2,zz,tunnelWall);
  for(const zz of [tz-tw+.3,tz+tw-.3])box(world,t1-t0,.5,.5,(t0+t1)/2,th-.25,zz,tunnelDark);
  for(const px of [t0,t1]){
    for(const zz of [tz-tw-.9,tz+tw+.9])B.box(portalM,px,(th+1.4)/2,zz,3.2,th+1.4,2.6);
    B.box(portalM,px,th+.8,tz,3.2,1.6,tw*2+5.2);
  }
  B.box(tunnelWall,(t0+t1)/2,th+.4,tz,t1-t0,.8,tw*2+1.2);
  for(let x=t0+6;x<t1-4;x+=8)box(world,.5,.12,.5,x,th-.25,tz,mat(0xfff0c0,{emissive:0xffe9a8,emissiveIntensity:.9}));

  /* ---------- 차고지 ---------- */
  buildDepot(world,B,colliders,facilities,rm);

  /* District stop furniture and legible roadside direction boards. */
  const stopSeen=[];
  const shelterM=mat(0x344a58,{metalness:.55,roughness:.35}),roofStop=mat(0x71848c,{metalness:.35}),seatStop=mat(0x9b7653);
  const board=(text,x,y,z,ry,w,h,bg='#155e49')=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:labelTexture(text,bg,'#ffffff',1024,256),side:T.DoubleSide}));m.position.set(x,y,z);m.rotation.y=ry;world.add(m);};
  for(const r of Object.values(routes))for(const st of r.stops){
    const x=st.curbX,z=st.curbZ,ang=Math.atan2(st.dx,st.dz),rx=-st.dz,rz=st.dx;
    if(st.unverified||groundHeight(x,z,0)>1||x>river.x0&&x<river.x1||stopSeen.some(p=>Math.hypot(x-p.x,z-p.z)<12))continue;
    const nr=nearestRoad(x,z);if(!st.median&&nr&&nr.edge<.1)continue;
    stopSeen.push({x,z});const size=st.median?8:(st.sw>=2.8?5.4:0);
    B.box(shelterM,x,1.55,z,.13,3.1,.13);
    board(r.no+'  '+st.name,x,2.95,z,ang+Math.PI/2,Math.min(3.5,Math.max(2.2,size)),.65,'#15446a');
    if(size&&(st.median||[-2.7,2.7].every(k=>[-.73,.73].every(o=>{const n=nearestRoad(x+st.dx*k+rx*o,z+st.dz*k+rz*o);return n.edge>.15&&n.edge<st.sw+.15;})))){const sx=x,sz=z;
      // 쉘터: 4기둥 + 지붕 + 유리 배면 + 벤치 + 노선 안내판
      for(const k of [-1,1])for(const o of [-1,1])B.box(shelterM,sx+st.dx*k*size*.42+rx*o*.60,1.45,sz+st.dz*k*size*.42+rz*o*.60,.11,2.9,.11);
      B.box(roofStop,sx,2.90,sz,1.52,.16,size+.10,ang);
      B.box(shelterM,sx,2.96,sz,1.30,.10,size,ang);
      // 유리 벽(뒤쪽)·측면 일부
      const gx=sx-rx*.60,gz=sz-rz*.60;
      B.box(glass2,gx,1.55,gz,1.16,2.2,size*.86,ang);
      B.box(shelterM,gx,2.68,gz,1.20,.09,size*.90,ang);B.box(shelterM,gx,1.50,gz,1.20,.06,size*.90,ang);
      B.box(shelterM,sx+st.dx*size*.42-rx*.30,1.55,sz+st.dz*size*.42-rz*.30,.90,2.2,.09,ang);
      // 벤치(등받이·좌판·다리)
      B.box(seatStop,sx,.52,sz,.42,.09,size*.62,ang);
      B.box(seatStop,sx+rx*.2,.78,sz+rz*.2,.07,.34,size*.62,ang);
      for(const k of [-1,1])B.box(shelterM,sx+st.dx*k*size*.24,.27,sz+st.dz*k*size*.24,.30,.46,.10,ang);
      // 노선 안내판(지붕 아래)
      const sg=new T.Mesh(new T.PlaneGeometry(size*.86,.36),new T.MeshBasicMaterial({map:labelTexture(r.no+'  '+r.name+'  ·  '+st.name,'#123c66','#ffffff',768,128),side:T.DoubleSide}));
      sg.position.set(sx,2.66,sz);sg.rotation.y=ang;world.add(sg);
    }
  }
  const signed=[];
  for(const l of links){if(!l.name||!['trunk','highway','city'].includes(l.type)||l.pts.length<3)continue;
    const a=l.pts[Math.floor(l.pts.length*.3)],c=l.pts[Math.floor(l.pts.length*.3)+1];if(!c)continue;
    const len=Math.hypot(c[0]-a[0],c[1]-a[1])||1,dx=(c[0]-a[0])/len,dz=(c[1]-a[1])/len;
    const x=a[0]-dz*(l.w/2+2),z=a[1]+dx*(l.w/2+2);if(x>river.x0&&x<river.x1)continue;
    if(signed.some(p=>p.name===l.name&&Math.hypot(p.x-x,p.z-z)<230))continue;signed.push({name:l.name,x,z});
    const y=groundHeight(x,z,0);B.box(shelterM,x,y+2.7,z,.18,5.4,.18);
    board(l.name,x,y+5.3,z,Math.atan2(dx,dz),5.8,1.45,l.type==='highway'?'#16613e':'#17528c');
  }
  /* ---------- 건물·랜드마크 ---------- */
  const bctx={colliders,facilities,enterables,addTree,occupied:null,nearRoad:nearestRoad};
  const bgrid=buildBuildings(world,B,bctx);
  for(let x=-1300;x<-870;x+=8)for(let z=260;z<745;z+=8){const xx=x+(rand()-.5)*7,zz=z+(rand()-.5)*7;if(!mountainMask(xx,zz)||Math.hypot(xx+1090,zz-500)<36)continue;const r=nearestRoad(xx,zz);if(r&&r.edge<4)continue;instTree(xx,zz,.75+rand()*1.0);}

  buildLandmarks(world,B,colliders,facilities,enterables);

  /* ---------- 대중교통(지하철·기차) ---------- */
  const transit=buildTransit(world,B);
  for(const st of transit.stations)facilities.push({kind:'subwayStation',name:st.name,line:st.lineName,lineNo:st.lineNo,color:st.color,x:st.x,z:st.z,w:0,d:0,skip:true});
  for(const st of transit.stations){
    enterables.push({kind:'subway',name:st.name,line:st.lineNo,lineName:st.lineName,color:st.color,
      x:st.x,z:st.z,ry:0,w:26,d:26,doorX:st.ex,doorZ:st.ez,station:st});
  }
  // 기차역 실내
  enterables.push({kind:'train',name:'한빛역',x:rail.x,z:stZ,ry:0,w:20,d:40,doorX:rail.x-16,doorZ:stZ+9,name:'한빛역'});
  // 지하철 출입구 앞 소광장·화분
  const plazaMat=mat(0xc7c3b8,{roughness:.9});
  for(const st of transit.stations){
    if(!st.ex)continue;
    B.box(plazaMat,st.ex,.015,st.ez,13,.03,11);
    for(const s2 of [-1,1]){B.box(mat(0x8a7a62),st.ex+s2*5.2,.42,st.ez+4.2,1.6,.5,1.6);B.cyl(mat(0x4f8f5a),st.ex+s2*5.2,.9,st.ez+4.2,1.5,1.1,10);}
  }

  /* ---------- 마무리 배칭 ---------- */
  B.flush();
  flushDecals(world);
  treeIM.count=nt;world.add(treeIM);
  bakeWorld(world);
  let distanceRenderer=null;
  const updateMapMode=(camera,mode)=>{if(mode==='near'&&!distanceRenderer)distanceRenderer=createDistanceRenderer(world);if(distanceRenderer)distanceRenderer(camera,mode);};

  /* ---------- 신호등 인스턴싱 ---------- */
  const sigMeshes={};
  const sigGroups={a:['green','yellow','red'],b:['green','yellow','red'],ped:['green','red']};
  for(const kind in sigGroups)for(const state of sigGroups[kind]){
    const cap=Math.max(1,headList.filter(h=>h.kind===kind).length);
    const material=(kind==='ped'?PED_MATS:SIG_MATS)[state];
    const im=new T.InstancedMesh(new T.PlaneGeometry(1,1),material,cap);
    im.count=0;im.userData.dynamic=true;im.frustumCulled=false;world.add(im);sigMeshes[kind+'|'+state]=im;
  }
  function updateSignals(time){
    const cnt={};
    for(const hd of headList){
      const phase=hd.kind==='ped'?(signalForDir(hd.light,time,...hd.dir)==='red'&&signalForDir(hd.light,time-2,...hd.dir)==='red'&&signalForDir(hd.light,time+3,...hd.dir)==='red'?'green':'red'):hd.dir?signalForDir(hd.light,time,...hd.dir):hd.kind==='ped'?(hd.light.axes?.length>2?'red':crossSignalPhase(hd.light,time)==='green'?'green':'red'):(hd.kind==='b'?crossSignalPhase(hd.light,time):signalPhase(hd.light,time));
      const key=hd.kind+'|'+phase,im=sigMeshes[key];if(!im)continue;
      const i=cnt[key]||0;if(i>=im.instanceMatrix.count)continue;
      im.setMatrixAt(i,hd.matrix);cnt[key]=i+1;
    }
    for(const key in sigMeshes){const im=sigMeshes[key];im.count=cnt[key]||0;im.instanceMatrix.needsUpdate=true;}
  }
  updateSignals(0);

  /* ---------- 겹침 검사 ---------- */
  for(const f of facilities){
    if(f.skip||f.kind==='signal')continue;
    if(f.kind==='landmark3d'&&f.name==='한강 사장교 주탑')continue;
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

  const lights={hemi,sun,fill,lamp:rm.lampM};
  const api={world,updateMapMode,colliders,facilities,overlaps,lights,enterables,signals:intersections.filter(L=>L.light).map(light=>({light})),signalHeads:headList,updateSignals,
    transit,trains:transit.trains||[],train:(transit.trains&&transit.trains[0])?transit.trains[0].g:null,
    crossings:crossingSets,updateTransit:t=>updateTransit(transit,t),metro:transit.metro,depot,metroStation,
    bgrid,enterFlags:{}};
  return api;
}

/* ==========================================================================
   차고지 — 배차실·정비 베이·세차 게이트·충전/주유·예비 버스·진출입 게이트
   ========================================================================== */
function buildDepot(world,B,colliders,facilities,rm){
  const {x,z,w,d}=depot;
  const roofTop=mat(0x70767a,{map:roof(),roughness:.95}),trimW=mat(0xe8e6df,{roughness:.8});
  const conc=mat(0xb9bcb7,{map:concretePanel(),roughness:.95}),steel=mat(0x6f7c86,{metalness:.45,roughness:.45});
  const glass=mat(0x86a8ba,{transparent:true,opacity:.4,depthWrite:false});
  B.box(conc,x,.12,z,w,.24,d);
  for(const s of [-1,1]){B.box(mat(0xa9a89e),x+s*w/2,.85,z,.5,1.7,d);B.box(mat(0xa9a89e),x,.85,z+s*d/2,w,1.7,.5);}
  const shedX=x-24,shedZ=z-30;
  B.box(conc,shedX,4.2,shedZ,74,8.4,26);
  B.box(roofTop,shedX,8.7,shedZ,76,.8,27);
  B.box(trimW,shedX,8.9,shedZ,77,.3,28);
  for(let i=0;i<4;i++){
    const bx=shedX-26+i*17.3;
    B.box(mat(0x151a1e),bx,2.2,shedZ+13.1,12,4.4,.2);
    B.box(steel,bx,4.7,shedZ+13.2,12.6,.5,.32);
    B.box(mat(0xe8b422),bx,4.45,shedZ+13.3,12.6,.22,.12);
    B.box(mat(0x3c444a),bx,1.0,shedZ+8,6,.2,2.2);
    B.cyl(mat(0xd6a02a),bx-2.6,1.3,shedZ+8,.3,2.6);B.cyl(mat(0xd6a02a),bx+2.6,1.3,shedZ+8,.3,2.6);
  }
  B.box(mat(0xd7d3c6),shedX+48,3.2,z-30,20,6.4,14);
  B.box(roofTop,shedX+48,6.6,z-30,21,.6,15);
  for(let i=0;i<4;i++)B.box(glass,shedX+40+i*4.4,4.2,z-23.1,3.0,1.8,.16);
  B.box(mat(0x17466b),shedX+48,5.6,z-23.2,10,1.2,.12);
  const dsign=new T.Mesh(new T.PlaneGeometry(8,1.2),new T.MeshBasicMaterial({map:labelTexture('서부 차고지  배차실','#123f6a','#f4f6f8',640,128),side:T.DoubleSide}));
  dsign.position.set(shedX+48,3.4,z-22.9);world.add(dsign);
  const washX=x+22,washZ=z+6;
  for(const s of [-1,1])B.box(steel,washX+s*5,3.0,washZ,.5,6.0,.5);
  B.box(steel,washX,6.0,washZ,10.6,.5,.6);
  for(const s of [-1,1]){const brush=new T.Mesh(new T.CylinderGeometry(.55,.55,4.6,14),mat(0x2f6fb0,{roughness:.9}));brush.position.set(washX+s*3.4,2.9,washZ);brush.rotation.z=.06*s;world.add(brush);}
  const wsign=new T.Mesh(new T.PlaneGeometry(7,1.0),new T.MeshBasicMaterial({map:labelTexture('세차 · WASH','#1d6a8c','#eaf7ff',512,128),side:T.DoubleSide}));
  wsign.position.set(washX,5.0,washZ+3.2);world.add(wsign);
  for(let i=0;i<3;i++){
    const cx=x+30+i*7,cz=z+30;
    B.box(mat(0xe3e6e6),cx,1.1,cz,1.4,2.2,1.0);B.box(mat(0x2d6bb5),cx,2.3,cz,1.5,.4,1.1);
    B.box(mat(0xe8c33a),cx,1.5,cz+.52,.8,.5,.04);
    B.cyl(steel,cx+.9,1.4,cz,.1,2.8);
  }
  const fsign=new T.Mesh(new T.PlaneGeometry(7,1.0),new T.MeshBasicMaterial({map:labelTexture('충전 · FUEL','#1a5c3c','#eafff2',512,128),side:T.DoubleSide}));
  fsign.position.set(x+37,3.3,z+30);world.add(fsign);
  for(let i=0;i<3;i++){
    const bx=x-2+i*16,bz=z+26;
    const g=new T.Group();g.position.set(bx,Y.road,bz);g.userData.dynamic=true;world.add(g);
    const col=i===0?0x1e65bb:i===1?0x24854d:0xbb394b;
    box(g,2.5,2.9,11,0,1.75,0,mat(col,{roughness:.4}));box(g,2.3,1.0,10.2,0,2.7,0,mat(0x2a343c));box(g,2.44,.22,10.4,0,1.0,0,mat(0xf0f1ed));
    for(const zz of [-3.6,3.6])for(const s of [-1,1]){const wh=cyl(g,.46,.46,.3,s*1.12,.46,zz,mat(0x202326),16);wh.rotation.z=Math.PI/2;}
    box(g,2.2,.9,.06,0,2.1,5.52,mat(0x1a2833));box(g,1.9,.28,.06,0,2.85,5.53,mat(0xffc94a,{emissive:0xffb43a,emissiveIntensity:.4}));
  }
  const gate=depot.gate;
  B.cyl(steel,gate.x-6.8,1.3,-180,.14,2.6);B.box(mat(0x262b2f),gate.x-6.8,2.6,-180,.5,.5,.5);
  const arm=new T.Mesh(new T.BoxGeometry(7,.16,.16),mat(0xe8e8e0));arm.position.set(gate.x-3.4,1.9,-180);world.add(arm);
  for(let i=0;i<7;i++)box(world,.9,.17,.17,gate.x-6.6+i*.9,1.9,-180,i%2?mat(0xd23b32):mat(0xf2f2ea));
  const gsign=new T.Mesh(new T.PlaneGeometry(6,1.4),new T.MeshBasicMaterial({map:labelTexture('서부 차고지  WEST DEPOT','#0f3b58','#ffe9a8',640,128),side:T.DoubleSide}));
  gsign.position.set(gate.x,3.6,-183.4);gsign.rotation.y=Math.PI;world.add(gsign);
  colliders.push({x:shedX,z:shedZ,w:76,d:27},{x:shedX+48,z:z-30,w:21,d:15});
  facilities.push({kind:'depot',x,z,w,d:Math.max(d,120)});
}

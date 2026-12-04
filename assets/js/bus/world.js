import * as T from '../landing/vendor/three.module.min.js';
import {roads,routes,nearestRoad,toll,intersections,medianLane,medianStops,stopLineOffset,rail,railDipY,tunnel,subwayLines,highwayIC} from './map.js';
let seed=81473;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
export const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.78,...extra});
export function box(parent,w,h,d,x,y,z,m){const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);parent.add(o);return o;}
export function cyl(parent,r1,r2,h,x,y,z,m,n=12){const o=new T.Mesh(new T.CylinderGeometry(r1,r2,h,n),m);o.position.set(x,y,z);parent.add(o);return o;}
export function labelTexture(text,bg='#1b3e6a',fg='#fff',w=512,h=128){const c=document.createElement('canvas');c.width=w;c.height=h;const a=c.getContext('2d');a.fillStyle=bg;a.fillRect(0,0,w,h);a.fillStyle=fg;a.font=`bold ${Math.floor(h*.5)}px sans-serif`;a.textAlign='center';a.textBaseline='middle';a.fillText(text,w/2,h/2,w*.94);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;}
function texNoise(base,detail,repeat){const c=document.createElement('canvas');c.width=c.height=128;const a=c.getContext('2d');a.fillStyle=base;a.fillRect(0,0,128,128);for(let i=0;i<4000;i++){a.fillStyle=detail;a.globalAlpha=rand()*.23;a.fillRect(rand()*128,rand()*128,1+rand()*2,1+rand()*2);}const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(repeat,repeat);return t;}
function buildingTexture(base,rows,cols,shop=false){const c=document.createElement('canvas');c.width=256;c.height=512;const a=c.getContext('2d');a.fillStyle=base;a.fillRect(0,0,256,512);const h=512/rows,w=256/cols;for(let j=0;j<rows;j++){a.fillStyle='#ffffff24';a.fillRect(0,j*h,256,2);for(let i=0;i<cols;i++){const x=i*w+w*.18,y=j*h+h*.18;a.fillStyle='#424b50';a.fillRect(x-2,y-2,w*.64+4,h*.62+4);const g=a.createLinearGradient(x,y,x+w*.64,y+h*.62);g.addColorStop(0,rand()<.15?'#e9d4a0':'#a2bfcd');g.addColorStop(1,'#354c62');a.fillStyle=g;a.fillRect(x,y,w*.64,h*.62);a.fillStyle='#ffffff55';a.fillRect(x+w*.30,y,2,h*.62);}}if(shop){a.fillStyle='#263f51';a.fillRect(0,430,256,82);a.fillStyle='#d3e9ef';for(let i=0;i<3;i++)a.fillRect(8+i*84,459,75,53);a.fillStyle='#e4c987';a.fillRect(7,435,242,19);a.font='bold 12px sans-serif';a.textAlign='center';a.fillStyle='#3c4046';a.fillText(['CAFE','MARKET','BAKERY'][Math.floor(rand()*3)],128,449);}const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}
const hex=c=>'#'+c.toString(16).padStart(6,'0');

/* ---------- 노면 데칼(텍스처) ---------- */
function decalCanvas(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c;}
const decalTexCache=new WeakMap();
function roadDecal(world,w,l,canvas,dx,dz,x,z,y=.286){
  let tex=decalTexCache.get(canvas);
  if(!tex){tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;decalTexCache.set(canvas,tex);}
  const m=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3});
  const mesh=new T.Mesh(new T.PlaneGeometry(w,l),m);
  const basis=new T.Matrix4().makeBasis(new T.Vector3(-dz,0,dx),new T.Vector3(dx,0,dz),new T.Vector3(0,1,0));
  mesh.quaternion.setFromRotationMatrix(basis);mesh.position.set(x,y,z);mesh.name='decal';
  world.add(mesh);return mesh;
}
const arrowCanvas=kind=>decalCanvas(256,512,(a,w,h)=>{
  a.fillStyle='#f4f6f8';a.strokeStyle='#f4f6f8';a.lineWidth=46;a.lineCap='butt';
  if(kind==='left'||kind==='right'){
    const s=kind==='left'?-1:1;
    a.beginPath();a.moveTo(w/2,470);a.lineTo(w/2,190);a.stroke();
    a.beginPath();a.moveTo(w/2+s*92,190);a.lineTo(w/2,110);a.lineTo(w/2,270);a.closePath();a.fill();
  }else{
    a.beginPath();a.moveTo(w/2,478);a.lineTo(w/2,110);a.stroke();
    a.beginPath();a.moveTo(w/2,26);a.lineTo(w/2-86,168);a.lineTo(w/2+86,168);a.closePath();a.fill();
  }
});
// 노면 글자는 운전자 쪽(아래)부터 읽히도록 글자를 진행방향으로 하나씩 세워 쓴다.
const textCanvas=(text,{fg='#f4f6f8',w=256,h=512}={})=>decalCanvas(w,h,(a)=>{
  const chars=[...text],n=chars.length;
  const size=Math.min(h/n*.92,w*.84);
  a.fillStyle=fg;a.font=`bold ${Math.round(size)}px "Noto Sans KR", system-ui, sans-serif`;
  a.textAlign='center';a.textBaseline='middle';
  chars.forEach((ch,i)=>{a.save();a.translate(w/2,h*(n-i-.5)/n);a.rotate(-Math.PI/2);a.fillText(ch,0,0);a.restore();});
});
const limitCanvas=n=>decalCanvas(256,256,(a,w,h)=>{
  a.strokeStyle='#e9edf2';a.lineWidth=22;a.beginPath();a.arc(w/2,h/2,92,0,Math.PI*2);a.stroke();
  a.fillStyle='#f4f6f8';a.font='bold 130px sans-serif';a.textAlign='center';a.textBaseline='middle';a.fillText(String(n),w/2,h/2+6);
});
function medianTile(){return decalCanvas(128,512,(a,w,h)=>{
  a.fillStyle='#1c4e88';a.fillRect(0,0,w,h);
  for(let i=0;i<220;i++){a.fillStyle='rgba(255,255,255,.06)';a.fillRect(rand()*w,rand()*h,2,2);}
  a.fillStyle='#c23b3b';a.fillRect(0,0,9,h);a.fillRect(w-9,0,9,h);
  a.strokeStyle='rgba(240,245,250,.9)';a.lineWidth=3;a.setLineDash([16,14]);a.beginPath();a.moveTo(19,0);a.lineTo(19,h);a.moveTo(w-19,0);a.lineTo(w-19,h);a.stroke();a.setLineDash([]);
  const chars=[...'버스전용차로'],n=chars.length,size=Math.min(h/n*.9,w*.68);
  a.fillStyle='#eef4fb';a.font=`bold ${Math.round(size)}px sans-serif`;a.textAlign='center';a.textBaseline='middle';
  chars.forEach((ch,i)=>{a.save();a.translate(w/2,h*(n-i-.5)/n);a.rotate(-Math.PI/2);a.fillText(ch,0,0);a.restore();});
});}
function hipassCanvas(){return decalCanvas(256,512,(a,w,h)=>{
  a.strokeStyle='#6fe3ff';a.lineWidth=26;a.setLineDash([90,60]);a.beginPath();a.moveTo(w/2,10);a.lineTo(w/2,h-10);a.stroke();
});}

/* ---------- 시간대 환경 ---------- */
const skyCache=new Map();
function skyTexture(slot){if(skyCache.has(slot.id))return skyCache.get(slot.id);const c=document.createElement('canvas');c.width=8;c.height=256;const a=c.getContext('2d'),g=a.createLinearGradient(0,0,0,256);g.addColorStop(0,hex(slot.skyTop));g.addColorStop(.55,hex(slot.skyBottom));g.addColorStop(1,hex(slot.fog));a.fillStyle=g;a.fillRect(0,0,8,256);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;skyCache.set(slot.id,t);return t;}
export function applyTimeOfDay(scene,lights,slot,renderer){
  scene.background=skyTexture(slot);
  if(scene.fog){scene.fog.color.setHex(slot.fog);scene.fog.density=slot.fogDensity;}
  lights.sun.color.setHex(slot.sunColor);lights.sun.intensity=slot.sunIntensity;lights.sun.position.fromArray(slot.sunPos);
  lights.hemi.color.setHex(slot.hemiSky);lights.hemi.groundColor.setHex(slot.hemiGround);lights.hemi.intensity=slot.hemiIntensity;
  lights.fill.intensity=slot.headlight?.26:.36;
  lights.lamp.emissiveIntensity=slot.lamp;
  if(renderer)renderer.toneMappingExposure=slot.exposure;
}
const SIGNAL_ON={red:0xff3b24,yellow:0xffc32e,green:0x2ee07a},SIGNAL_OFF={red:0x3a1414,yellow:0x3a2f0f,green:0x0f2f1c};
export function setSignalState(sig,phase){for(const k of ['red','yellow','green'])sig.mats[k].color.setHex(phase===k?SIGNAL_ON[k]:SIGNAL_OFF[k]);}

export function buildWorld(scene){seed=81473;const world=new T.Group();scene.add(world);const colliders=[];
const hemi=new T.HemisphereLight(0xd8ebff,0x8b8976,2.2);scene.add(hemi);
const sun=new T.DirectionalLight(0xffedd1,2.45);sun.position.set(-150,180,-100);scene.add(sun);
const fill=new T.DirectionalLight(0xc9e1ff,.36);fill.position.set(120,30,120);scene.add(fill);
const grass=mat(0x91a982,{map:texNoise('#91a982','#445e32',24)}),asphalt=mat(0x5e666d,{map:texNoise('#b0b3b6','#444b4f',2)}),side=mat(0xb8b9b4),white=mat(0xe8e9de),yellow=mat(0xe5bc47),metal=mat(0x647681),water=mat(0x447e9b,{roughness:.24,metalness:.16});box(world,1800,.5,1050,50,-.5,0,grass);box(world,225,.25,1050,115,.015,0,water);for(const x of [1,229])box(world,4,.7,1050,x,.05,0,side);
const batch=new Map();function inst(m,x,y,z,w,h,d,angle=0){let arr=batch.get(m);if(!arr)batch.set(m,arr=[]);arr.push([x,y,z,w,h,d,angle]);}
const segment=(a,b,w,h,y,m)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);inst(m,(a[0]+b[0])/2,y,(a[1]+b[1])/2,w,h,l+.08,Math.atan2(dx,dz));};
for(const r of roads){const {a,b,w,type}=r;const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),ux=dx/l,uz=dz/l,rx=-uz,rz=ux;const hw=type==='highway';segment(a,b,w+3,.16,.09,side);segment(a,b,w,.14,.19,asphalt);inst(asphalt,a[0],.19,a[1],w,.14,w,0);inst(asphalt,b[0],.19,b[1],w,.14,w,0);for(const sign of [-1,1]){const off=(w/2-.32)*sign;segment([a[0]+rx*off,a[1]+rz*off],[b[0]+rx*off,b[1]+rz*off],.13,.025,.276,white);if(type==='bridge'||(hw&&a[0]===-50)){const off2=(w/2+.9)*sign;segment([a[0]+rx*off2,a[1]+rz*off2],[b[0]+rx*off2,b[1]+rz*off2],.20,.22,.94,metal);for(let t=3;t<l;t+=8)inst(metal,a[0]+ux*t+rx*off2,.59,a[1]+uz*t+rz*off2,.17,.85,.17);}}
if(w>=12)for(let t=9;t<l-8;t+=9){const x=a[0]+ux*t,z=a[1]+uz*t;if(hw){for(const off of [-w/4,0,w/4])inst(off===0?yellow:white,x+rx*off,.277,z+rz*off,.15,.023,4,Math.atan2(dx,dz));}else inst(yellow,x,.277,z,.15,.023,4,Math.atan2(dx,dz));}
if(type==='bridge'||(hw&&a[0]===-50)){for(let t=30;t<l;t+=70){const x=a[0]+ux*t,z=a[1]+uz*t;inst(side,x,-2.0,z,w*.76,3.2,3);}}
}
// Crosswalks at the major urban junctions and distinct bridge support structure.
for(const x of [-650,-530,-410,-290,-170,-50,280,400,520,640,760])for(const z of [-180,-60,60,300]){if(x>=520&&z===-180)continue;for(const dir of [-1,1]){for(let k=-4;k<=4;k++){inst(white,x+k*.85,.282,z+dir*8.1,.46,.018,2.5);inst(white,x+dir*8.1,.283,z+k*.85,2.5,.018,.46);}}}
/* ---------- 한남대교: 아치 + 교각 + 상·하부 거더 + 교명판 ---------- */
const bridgeSteel=mat(0x7f96a6,{metalness:.45,roughness:.42}),bridgeConc=mat(0xbfc4c2,{roughness:.85});
for(const x of [-10,50,110,170,230]){for(const z of [-188.5,-171.5]){box(world,4.4,6.4,3.2,x,-3.4,z,bridgeConc);}box(world,4.8,1.2,20.4,x,-.55,-180,bridgeConc);}
for(const x of [-30,270])for(const z of [-192,-168]){inst(bridgeConc,x,1.4,z,3.2,3.4,3.2);}
for(const z of [-190.2,-169.8]){
  const arch=new T.Mesh(new T.TorusGeometry(78,1.15,8,48,Math.PI),bridgeSteel);
  arch.position.set(120,3.2,z);arch.scale.y=.46;world.add(arch);
  for(let t=0;t<=1;t+=.071){const ang=Math.PI*t,ax=120+78*Math.cos(ang),ay=3.2+78*Math.sin(ang)*.46;if(ay<4.2)continue;
    const h=new T.Mesh(new T.CylinderGeometry(.09,.09,ay-2.4,6),bridgeSteel);h.position.set(ax,(ay+2.4)/2,z);world.add(h);}
  for(let x=-36;x<=276;x+=13)inst(bridgeSteel,x,1.2,z,.22,1.6,.22);
}
for(const [x,z,ry] of [[-44,-166.6,0],[284,-166.6,0],[-44,-193.4,Math.PI],[284,-193.4,Math.PI]]){
  const plaque=new T.Mesh(new T.PlaneGeometry(5.4,1.4),new T.MeshBasicMaterial({map:labelTexture('한남대교 HANNAM BR.','#12325a','#f4f6f8',512,128),side:T.DoubleSide}));
  plaque.position.set(x,4.4,z);plaque.rotation.y=ry;world.add(plaque);
}
// Unique buildings, procedural facades, roofs, trees and street furniture.
const landmarkZones=[];for(const route of Object.values(routes))for(const s of route.stops){const rx=-s.dz,rz=s.dx;landmarkZones.push({x:s.curbX+rx*15,z:s.curbZ+rz*15,r:26});}
const facade=[];for(let i=0;i<12;i++){const colors=['#c9c5b8','#b3bcc0','#d6c5af','#9cabb4','#c6cfd0','#b9a69c'];facade.push(mat(0xffffff,{map:buildingTexture(colors[i%6],i<6?4:9,3,i%3===0)}));}const roof=mat(0x65717c),trunk=mat(0x725541),leaf=mat(0x466f43),leaf2=mat(0x638b4d),pole=mat(0x5d686e),lamp=mat(0xf4edd4,{emissive:0xffe3a0,emissiveIntensity:.14});
for(let x=-730;x<810;x+=26)for(let z=-470;z<470;z+=26){if(x>-12&&x<247)continue;const xx=x+(rand()-.5)*8,zz=z+(rand()-.5)*8,old=xx>410&&zz<-190,alley=xx<-300&&zz<-190;const w=old?9+rand()*9:13+rand()*9,d=old?9+rand()*10:13+rand()*9;let clear=true;for(const dx of [-w/2-2,0,w/2+2])for(const dz of [-d/2-2,0,d/2+2])if(nearestRoad(xx+dx,zz+dz).edge<3)clear=false;if(!clear)continue;if(landmarkZones.some(zz2=>Math.hypot(xx-zz2.x,zz-zz2.z)<zz2.r))continue;if(rand()<.18){inst(trunk,xx,1.6,zz,.35,3,.35);inst(leaf,xx,4,zz,4.5,4.5,4.5);continue;}const h=old||alley?5+rand()*9:7+Math.pow(rand(),2)*43;const m=facade[(h>20?6:0)+Math.floor(rand()*6)];inst(m,xx,h/2+.1,zz,w,h,d);inst(roof,xx,h+.38,zz,w+.3,.55,d+.3);if(h>13)inst(roof,xx+w*.12,h+1.1,zz,d*.26,1.1,d*.25);colliders.push({x:xx,z:zz,w,d});}
const treeGeo=new T.IcosahedronGeometry(1,1),treeM=new T.InstancedMesh(treeGeo,leaf2,1000),obj=new T.Object3D();let nt=0;for(const r of roads){const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],l=Math.hypot(dx,dz);if(r.type==='highway'||r.type==='bridge')continue;for(let t=24;t<l-15;t+=36){for(const sign of [-1,1]){const x=r.a[0]+dx/l*t-dz/l*(r.w/2+2.3)*sign,z=r.a[1]+dz/l*t+dx/l*(r.w/2+2.3)*sign;if(nearestRoad(x,z).edge<1||colliders.some(b=>Math.abs(x-b.x)<b.w/2+2&&Math.abs(z-b.z)<b.d/2+2))continue;if(rand()<.56&&nt<1000){inst(trunk,x,1.6,z,.27,3,.27);obj.position.set(x,3.5,z);obj.scale.set(1.75,2.1,1.75);obj.rotation.y=rand()*6.28;obj.updateMatrix();treeM.setMatrixAt(nt++,obj.matrix);}else{inst(pole,x,3.2,z,.14,6.4,.14);inst(lamp,x,6.35,z,.6,.18,.5);}}}}treeM.count=nt;world.add(treeM);
// Bridge rail and toll plaza.
const tollGroup=new T.Group();tollGroup.position.set(toll.x,0,toll.z);world.add(tollGroup);const booth=mat(0xe8e4da),glass=mat(0x638d9f,{roughness:.2,metalness:.3}),red=mat(0xcc3636);
for(const z of [-14,-7]){box(tollGroup,3,2.6,2.4,0,1.55,z,booth);box(tollGroup,3.04,1.0,2.44,0,1.95,z,glass);box(tollGroup,4,.3,3.2,0,3.0,z,red);}
for(const z of [7,14]){box(tollGroup,3,2.6,2.4,0,1.55,z,booth);box(tollGroup,3.04,1.0,2.44,0,1.95,z,glass);box(tollGroup,4,.3,3.2,0,3.0,z,red);}
box(tollGroup,8,.5,32,0,5.6,0,metal);for(const z of [-17,17])box(tollGroup,.55,5.5,.55,0,2.85,z,metal);const sign=new T.Mesh(new T.PlaneGeometry(8,1.4),new T.MeshBasicMaterial({map:labelTexture('하이패스 · TOLL','#155b42'),side:T.DoubleSide}));sign.rotation.y=-Math.PI/2;sign.position.set(-4.1,5.3,0);tollGroup.add(sign);

/* ---------- 버스중앙차로 노면 ---------- */
const medianBase=new T.CanvasTexture(medianTile());medianBase.colorSpace=T.SRGBColorSpace;medianBase.wrapT=T.RepeatWrapping;medianBase.anisotropy=4;
for(const [x0,x1] of medianLane.segments){
  const len=x1-x0,cx=(x0+x1)/2;
  const t=medianBase.clone();t.needsUpdate=true;t.wrapT=T.RepeatWrapping;t.repeat.set(1,len/34);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
  const m=new T.Mesh(new T.PlaneGeometry(medianLane.width,len),new T.MeshBasicMaterial({map:t,polygonOffset:true,polygonOffsetFactor:-1}));
  // 노면 방향(+X 진행)에 맞춰 U=오른쪽(Z), V=진행방향(X)
  m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0,0,1),new T.Vector3(1,0,0),new T.Vector3(0,1,0)));
  m.position.set(cx,.283,medianLane.z);m.name='median-lane';world.add(m);
}

/* ---------- 중앙버스정류장(중앙 섬 승강장) ---------- */
const islandBody=mat(0xc9cdc9),tactile=mat(0xe8c33a,{emissive:0x8a6d10,emissiveIntensity:.12}),railM=mat(0x8d99a2,{metalness:.4,roughness:.4}),roofM=mat(0xe6e8e4,{roughness:.5}),glassM=mat(0x9cbdc7,{transparent:true,opacity:.34,depthWrite:false});
/* 정류장 규모별 디자인: 소형(간이) · 중대형(스마트 쉘터) · 중앙섬 승강장 */
function ledBoard(g,text,color,x=-1.0,y=2.30,z=0,w=2.4,h=.5){
  const cv=document.createElement('canvas');cv.width=512;cv.height=96;const a=cv.getContext('2d');
  a.fillStyle='#08131c';a.fillRect(0,0,512,96);a.fillStyle='#'+color.toString(16).padStart(6,'0');a.fillRect(0,0,10,96);
  a.fillStyle='#a8f0ff';a.font='bold 44px system-ui,sans-serif';a.textAlign='left';a.textBaseline='middle';a.fillText(text,26,50);
  const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t}));
  m.position.set(x,y,z);m.rotation.y=Math.PI/2;g.add(m);return m;
}
function bench(g,x,z,w=2.6){box(g,.5,.1,w,x,.62,z,metal);box(g,.5,.42,.1,x,.82,z+w/2-.1,metal);box(g,.12,.34,.12,x-.16,.44,z-w/2+.2,metal);box(g,.12,.34,.12,x-.16,.44,z+w/2-.2,metal);}
function shelterSmall(g,color,stop){
  box(g,.1,2.6,.1,0,1.3,0,metal);
  const s=new T.Mesh(new T.PlaneGeometry(1.5,.5),new T.MeshBasicMaterial({map:labelTexture(stop.name,'#ffffff','#1b344e'),side:T.DoubleSide}));
  s.rotation.y=Math.PI/2;s.position.set(.02,2.28,0);g.add(s);
  box(g,1.4,.1,2.4,-.75,2.05,0,color);
  for(const z of [-1.1,1.1])box(g,.08,2.0,.08,-1.35,1.0,z,metal);
  bench(g,-1.05,0,1.9);
  box(g,.5,.5,.5,.9,.25,-1.5,mat(0x3d6b46));
}
function shelterMedium(g,color,stop,route){
  box(g,.11,2.7,.11,0,1.35,0,metal);
  box(g,.16,.65,.65,0,2.5,0,color);
  box(g,2.2,.15,5.8,-.1,2.9,0,color);
  for(const z of [-2.7,2.7])box(g,.12,2.7,.12,-1.15,1.35,z,metal);
  box(g,.1,1.8,5.2,-1.2,1.75,0,glassM);
  box(g,.72,.14,3.4,-.85,.56,0,metal);
  bench(g,-.95,0,2.8);
  ledBoard(g,`${route.no} ${route.name} | ${stop.name}`,route.color,-1.18,2.34,-1.9,3.0,.46);
  const p=new T.Mesh(new T.PlaneGeometry(2.4,.6),new T.MeshBasicMaterial({map:labelTexture(stop.name,'#ffffff','#1b344e'),side:T.DoubleSide}));
  p.rotation.y=Math.PI/2;p.position.set(-.05,2.53,0);g.add(p);
  const ad=new T.Mesh(new T.PlaneGeometry(1.5,.8),new T.MeshBasicMaterial({map:labelTexture('BUS','#123','#8ff',256,128),transparent:true}));
  ad.rotation.y=Math.PI/2;ad.position.set(-.82,1.55,2.2);g.add(ad);
}

function shelter(g,color,w=.11){box(g,w,2.7,w,0,1.35,0,metal);box(g,.16,.65,.65,0,2.5,0,color);box(g,2.2,.15,5.8,-.1,2.9,0,color);for(const z of [-2.7,2.7])box(g,.12,2.7,.12,-1.15,1.35,z,metal);box(g,.1,1.8,5.2,-1.2,1.75,0,glassM);box(g,.72,.14,3.4,-.85,.56,0,metal);}
for(const s of medianStops){
  const a=Math.atan2(s.dx,s.dz),g=new T.Group();g.position.set(s.curbX,0,s.curbZ);g.rotation.y=a;world.add(g);
  box(g,2.2,.34,30,0,.17,0,islandBody);
  box(g,.26,.05,29.4,1.02,.36,0,tactile);
  for(const z of [-14.5,14.5])box(g,2.1,.05,.3,0,.36,z,tactile);
  for(const z of [-15,-9,9,15])box(g,.08,1.05,.08,-1.02,.86,z,railM);
  box(g,.06,.06,6.2,-1.02,1.34,-12,railM);box(g,.06,.06,6.2,-1.02,1.34,12,railM);
  const medColor=s.place==='market'?0x2f7d4a:s.place==='university'?0x6a3d8f:0x1e65bb;
  shelter(g,mat(medColor));
  ledBoard(g,`중앙 ${s.name} | ${s.place==='apartment'?'주거':s.place==='market'?'시장':s.place==='university'?'대학':'도심'}`,medColor,-.9,2.42,-6.2,3.4,.5);
  const p=new T.Mesh(new T.PlaneGeometry(4.4,.62),new T.MeshBasicMaterial({map:labelTexture(s.name,'#ffffff','#1b344e'),side:T.DoubleSide}));
  p.rotation.y=Math.PI/2;p.position.set(1.0,2.55,0);g.add(p);
  const plate=new T.Mesh(new T.PlaneGeometry(1.1,.5),new T.MeshBasicMaterial({map:labelTexture('중앙','#1e65bb','#fff',256,128),transparent:true}));
  plate.rotation.y=Math.PI/2;plate.position.set(1.0,1.5,-3);g.add(plate);
}
// Side shelters for non-median stops.
const stopTier=s=>(s.place==='mountain'||(s.place==='terminal'&&s.name.includes('종점'))||s.name.includes('구도심'))?'small':'medium';
for(const route of Object.values(routes))for(const s of route.stops){
  if(s.median)continue;
  const g=new T.Group();g.position.set(s.curbX,.22,s.curbZ);g.rotation.y=Math.atan2(s.dx,s.dz);world.add(g);
  const cm=mat(route.color);
  if(stopTier(s)==='small')shelterSmall(g,cm,s);else shelterMedium(g,cm,s,route);
}

/* ---------- 장소 랜드마크: 회사·시장·아파트·학교·대학교·산길·터미널 ---------- */
const beige=mat(0xd8cdb8),brick=mat(0xb96a52),officeGlass=mat(0x6f93ab,{roughness:.28,metalness:.34}),schoolWall=mat(0xe4dcc8),hillM=mat(0x4f7a45),plazaM=mat(0xcfcbc2),awning=[mat(0xd8493f),mat(0x2f6fb5),mat(0xe0a52a),mat(0x2f8b5a)],canopyM=mat(0xdfe4e6);
const winM=mat(0x7d94a8),trimM=mat(0x536b7d),yardM=mat(0x9fc48f),fenceM=mat(0x5f8f5a),orangeM=mat(0xd88b3a),woodM=mat(0x7a6148),cream2=mat(0xc9c2b2),gateM=mat(0xb6ae9c),greyM=mat(0xd7dbdd);
for(const s of routes.trunk.stops.concat(routes.village.stops,routes.express.stops)){
  if(s.terminal&&s.place==='terminal'&&s.name.includes('종점'))continue;
  const a=Math.atan2(s.dx,s.dz),cs=Math.cos(a),sn=Math.sin(a),rx=-s.dz,rz=s.dx;
  const bx=s.curbX+rx*15,bz=s.curbZ+rz*15;
  const lp=(lx,lz)=>[bx+lx*cs+lz*sn,bz-lx*sn+lz*cs];
  const add=(m,lx,y,lz,w,h,d,rot=0)=>{const [x,z]=lp(lx,lz);inst(m,x,y,z,w,h,d,a+rot);};
  const place=s.place;
  if(place==='apartment'){
    for(const lz of [-16,0,16]){add(beige,-14,15,lz,14,30,10);add(roof,-14,30.6,lz,14.6,.7,10.6);add(winM,-8.2,15,lz,.3,29,9.4);for(let k=0;k<6;k++)add(winM,-8.0,4+k*4.6,lz,.5,.9,8.6);
      add(beige,-6.4,15.6,lz,2.6,4.4,3.2);add(roof,-6.4,17.9,lz,3.0,.4,3.6);
      add(greyM,-16,31.8,lz-2,2.6,2.4,2.6);add(greyM,-12,31.8,lz+2,2.6,2.4,2.6);}
    add(plazaM,-4,.14,0,10,.26,44);
  }else if(place==='company'){
    add(officeGlass,-12,22,0,16,44,14);add(trimM,-4.2,22,0,.4,43,13.6);add(plazaM,-3,.16,0,12,.3,30);add(winM,-6,2.6,0,1.2,5.2,5.2);
    add(officeGlass,-14,50,0,12,14,11);add(trimM,-8.2,50,0,.4,13,10.6);
    for(let k=1;k<11;k++){add(trimM,-12,4+k*4,0,16.4,.18,.3);add(trimM,-12,4+k*4,-7,16.4,.18,.3);}
    add(canopyM,-2.6,4.2,0,5.2,.25,9);for(const lz of [-3.6,3.6])add(metal,-1.4,2.1,lz,.2,4.2,.2);
  }else if(place==='market'){
    add(brick,-13,4.6,0,18,9,26);add(canopyM,-6,7.2,0,4,.4,26);
    for(let i=0;i<7;i++)add(awning[i%4],-5.4,5.4,-11+i*3.7,3.2,.5,2.6);
    add(awning[0],-4.6,3.4,0,.5,2.4,24);
    for(const [lz,txt,col] of [[-9,'시장','#c0392b'],[-3,'청과','#1f6f3f'],[3,'빵집','#b9791f'],[9,'정육','#8e3b46']]){
      const sg=new T.Mesh(new T.PlaneGeometry(3.6,.8),new T.MeshBasicMaterial({map:labelTexture(txt,col,'#fff',256,64)}));
      sg.position.set(bx+(-4.1)*cs+lz*sn, 7.4, bz-(-4.1)*sn+lz*cs);sg.rotation.y=a+Math.PI/2;world.add(sg);}
  }else if(place==='school'){
    add(schoolWall,-16,9,0,40,16,14);add(roof,-16,17.4,0,40.6,.8,14.6);add(yardM,-4,.12,0,24,.18,34);add(fenceM,-4,.6,16,24,.4,1.2);add(fenceM,-4,.6,-16,24,.4,1.2);
    add(metal,-3.6,1.9,9,.2,3.8,.2);add(orangeM,-3.6,3.4,9,.16,1.1,1.4);add(metal,-3.6,1.9,-9,.2,3.8,.2);add(orangeM,-3.6,3.4,-9,.16,1.1,1.4);
    add(woodM,-30,1.6,0,3,3.2,3);
    add(schoolWall,-9,11,12,6,22,6);add(roof,-9,22.4,12,6.6,.6,6.6);add(mat(0xf4f2e8),-8.6,19,12.2,.2,3,3);
    for(const lz of [-12,12]){add(brick,-2.4,2.2,lz,1.2,4.4,1.2);add(roof,-2.4,4.6,lz,1.6,.3,1.6);}
  }else if(place==='university'){
    add(cream2,-18,12,0,26,24,20);add(roof,-18,24.4,0,26.6,.8,20.6);add(beige,-2,2.6,0,3.4,5.2,3.4);add(beige,-14,2.6,0,3.4,5.2,3.4);
    add(beige,-8,4.2,0,3.4,3.2,3.4);add(plazaM,-6,.14,0,12,.24,26);
    add(cream2,-9,14,14,5,28,5);add(roof,-9,28.4,14,5.6,.6,5.6);
    for(const lz of [-2,2])add(beige,-2.2,3.4,lz,2.2,6.8,2.2);add(metal,-.6,7.2,0,3.6,.3,.3);
  }else if(place==='mountain'){
    const [hx,hz]=lp(-36,0);const hill=new T.Mesh(new T.ConeGeometry(30,17,12),hillM);hill.position.set(hx,8.4,hz);world.add(hill);
    for(const [lx,lz] of [[-20,-10],[-22,8],[-26,-2],[-16,12],[-30,4],[-18,-16]])add(leaf2,lx,6,lz,6,7,6);
    add(woodM,-10,1.4,4,1.2,2.8,1.2);
    // 등산로 목재 아치 게이트 + 바위 + 안내소
    for(const lz of [-3.2,3.2])add(woodM,-9.5,2.6,lz,.5,5.2,.5);
    add(woodM,-9.5,5.2,0,.6,.6,7.4);add(woodM,-9.5,4.7,0,.5,.5,6.2);
    const gate=new T.Mesh(new T.PlaneGeometry(4.2,.9),new T.MeshBasicMaterial({map:labelTexture('등산로  TRAIL','#4a3a22','#f4ecd8',256,64),side:T.DoubleSide}));
    gate.position.set(bx+(-9.2)*cs,bz-(-9.2)*sn);gate.position.set(bx+(-9.2)*cs,4.9,bz-(-9.2)*sn);gate.rotation.y=a+Math.PI/2;world.add(gate);
    for(const [lx,lz,sx] of [[-13,-8,2.2],[-16,6,3],[-20,-14,2.6]]){const [gx,gz]=lp(lx,lz);const rock=new T.Mesh(new T.IcosahedronGeometry(sx,0),mat(0x8d8b84));rock.position.set(gx,sx*.5,gz);world.add(rock);}
    add(woodM,-13,1.5,0,4,3,5);add(roof,-13,3.2,0,4.6,.4,5.6);
  }else if(place==='terminal'){
    for(const [lx,lz] of [[-6,-8],[-6,8],[-20,-8],[-20,8]])add(metal,lx,3.4,lz,.5,6.8,.5);
    add(canopyM,-13,7.4,0,17,.5,20);add(greyM,-28,4,-4,16,8,10);add(greyM,-28,4,8,16,8,10);
  }
  // 간판
  const label=new T.Mesh(new T.PlaneGeometry(place==='university'?7:5.4,.95),new T.MeshBasicMaterial({map:labelTexture(s.name,'#123047','#ffe9a8'),transparent:true}));
  label.rotation.y=a+Math.PI/2;const [sx,sz]=lp(place==='mountain'?-9:-2.2,0);label.position.set(sx,place==='mountain'?3.6:6.2,sz);world.add(label);
}

/* ---------- 고속터미널: 진입 광장 + 대형 캐노피 + 승차홈 ---------- */
for(const s of routes.express.stops){
  if(s.place!=='terminal')continue;
  const cx=s.x,cz=s.z,g2=new T.Group();world.add(g2);
  box(g2,34,.5,24,cx,6.8,cz,canopyM);
  for(const px of [-13,0,13])for(const pz of [-10.5,10.5])box(g2,.5,6.6,.5,cx+px,3.3,cz+pz,metal);
  box(g2,34,.6,.4,cx,6.5,cz-11.6,mat(0x8fa0aa));
  box(g2,36,6.2,10,cx,3.1,cz+18,mat(0xdfd9c9));box(g2,37,.7,11,cx,6.5,cz+18,roof);
  const ts=new T.Mesh(new T.PlaneGeometry(11,1.6),new T.MeshBasicMaterial({map:labelTexture(s.name,'#12325a','#f4f6f8',512,96),side:T.DoubleSide}));
  ts.position.set(cx,7.6,cz+18);ts.rotation.y=Math.PI;world.add(ts);
  const bay=new T.Mesh(new T.PlaneGeometry(16,.9),new T.MeshBasicMaterial({map:labelTexture('승차홈  PLATFORM','#f0c53a','#1b2230',512,96)}));
  bay.rotation.x=-Math.PI/2;bay.position.set(cx,.23,cz+5);world.add(bay);
  box(g2,20,.06,.3,cx,.24,cz-5.4,white);
  colliders.push({x:cx,z:cz+18,w:36,d:10});
}
/* ---------- 신호등 ---------- */
const signals=[],sigPole=mat(0x424e58,{metalness:.35,roughness:.5}),sigCase=mat(0x191f25),lensGeo=new T.CircleGeometry(.29,18);
for(const L of intersections){
  const px=L.x+10.5,pz=L.z+9.6;
  cyl(world,.16,.2,6.8,px,3.4,pz,sigPole,8);
  box(world,.18,.18,9.2,px,6.5,pz-4.6,sigPole);
  box(world,.2,.5,.2,px,6.5,pz-0.2,sigPole);
  const hx=px-.12,hy=5.95,hz=L.z+4.4;
  box(world,.62,1.05,2.5,hx,hy,hz,sigCase);
  const mats={};
  ['red','yellow','green'].forEach((k,i)=>{
    const m=new T.MeshBasicMaterial({color:SIGNAL_OFF[k]});mats[k]=m;
    const lens=new T.Mesh(lensGeo,m);lens.rotation.y=-Math.PI/2;
    lens.position.set(hx-.33,hy,hz-.75+i*.75);world.add(lens);
  });
  signals.push({light:L,mats});
}
/* ---------- 노면 표시: 정지선·화살표·BUS/버스·제한속도·하이패스 ---------- */
for(const L of intersections){
  const line=L.x-stopLineOffset;
  inst(white,line,.284,L.z+4.5,.6,.02,9);
  const a=Math.PI/2;
  roadDecal(world,2.4,6.2,arrowCanvas('straight'),1,0,line-16,L.z+2.1);
  roadDecal(world,2.2,5.6,arrowCanvas('left'),1,0,line-15,L.z+5.6);
  roadDecal(world,2.2,5.6,arrowCanvas('right'),1,0,line-15,L.z+7.9);
}
roadDecal(world,2.6,7.5,textCanvas('50',{font:'bold 190px sans-serif',w:256,h:512}),1,0,-596,-172.6);
roadDecal(world,2.6,7.5,textCanvas('50',{font:'bold 190px sans-serif',w:256,h:512}),1,0,-250,-172.6);
roadDecal(world,2.6,7.5,textCanvas('50',{font:'bold 190px sans-serif',w:256,h:512}),1,0,150,-172.6);
roadDecal(world,2.6,7.5,textCanvas('50',{font:'bold 190px sans-serif',w:256,h:512}),1,0,480,-172.6);
roadDecal(world,2.6,7.5,textCanvas('30',{font:'bold 190px sans-serif',w:256,h:512}),1,0,-660,-112.5);
for(const s of medianStops){
  roadDecal(world,2.6,7.2,textCanvas('버스',{font:'bold 118px sans-serif'}),s.dx,s.dz,s.x-s.dx*24,s.z-s.dz*24);
  roadDecal(world,2.2,5.2,textCanvas('BUS',{font:'bold 96px sans-serif'}),s.dx,s.dz,s.x-s.dx*33,s.z-s.dz*33);
}
for(const s of routes.village.stops.slice(1,4)){
  roadDecal(world,2.2,6,arrowCanvas('straight'),s.dx,s.dz,s.x-s.dx*18,s.z-s.dz*18);
}
// 하이패스 유도선
const hipCanvas=hipassCanvas();
for(let x=-560;x<-430;x+=8)roadDecal(world,1.0,5.4,hipCanvas,1,0,x,180);
roadDecal(world,2.6,6.4,textCanvas('하이패스',{font:'bold 88px sans-serif'}),1,0,-470,180-6);
// 중앙 승강장 횡단보도
for(const s of medianStops)for(let k=0;k<6;k++)inst(white,s.x+20,.283,-180+k*1.7,.5,.02,4.4);

/* ==========================================================================
   지상 철도 · 기차역 · 철도 건널목 · 지하철 출입구 · 터널 · 고속도로
   ========================================================================== */
function sleeperTexture(){
  const c=document.createElement('canvas');c.width=128;c.height=256;const a=c.getContext('2d');
  a.fillStyle='#8b8377';a.fillRect(0,0,128,256);
  for(let i=0;i<700;i++){a.fillStyle='rgba(255,255,255,.09)';a.fillRect(rand()*128,rand()*256,2,2);}
  for(let y=6;y<256;y+=32){a.fillStyle='#5a4634';a.fillRect(4,y,120,13);a.fillStyle='#3d2d1c';a.fillRect(4,y+10,120,3);}
  const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
const railSteel=mat(0x9aa3a9,{metalness:.72,roughness:.32}),sleeperBase=sleeperTexture();
function railStrip(z0,z1,y0,y1){
  const len=Math.hypot(z1-z0,y1-y0)||1,my=(y0+y1)/2,mz=(z0+z1)/2,tilt=Math.atan2(y1-y0,z1-z0);
  const tex=sleeperBase.clone();tex.needsUpdate=true;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(1,Math.max(1,len/4.2));tex.colorSpace=T.SRGBColorSpace;
  const ball=new T.Mesh(new T.PlaneGeometry(6.6,len),new T.MeshStandardMaterial({map:tex,roughness:.95}));
  ball.rotateX(-Math.PI/2);ball.rotateX(-tilt);ball.position.set(rail.x,my+.07,mz);world.add(ball);
  for(const off of [-3.42,-1.98,1.98,3.42]){const r=new T.Mesh(new T.BoxGeometry(.16,.16,len),railSteel);r.position.set(rail.x+off,my+.24,mz);r.rotation.x=-tilt;world.add(r);}
}
railStrip(rail.from,rail.dip.from,0,0);
for(let z=rail.dip.from;z<rail.dip.to;z+=10)railStrip(z,z+10,railDipY(z),railDipY(z+10));
railStrip(rail.dip.to,rail.to,0,0);
/* 철도 건널목 */
const crossZ=rail.crossZ,crossX=rail.x,crossBarriers=[];
box(world,13,.07,18.2,crossX,.19,crossZ,mat(0x3c4147));
const xMark=decalCanvas(256,256,a=>{a.strokeStyle='#f0c53a';a.lineWidth=24;a.beginPath();a.moveTo(28,28);a.lineTo(228,228);a.moveTo(228,28);a.lineTo(28,228);a.stroke();});
roadDecal(world,8.6,8.6,xMark,1,0,crossX-15,crossZ);
roadDecal(world,2.5,7.0,textCanvas('철길건널목'),1,0,crossX-25,crossZ-4.6);
inst(white,crossX-12,.284,crossZ+4.5,.6,.02,9);
const mkBarrier=(bx,bz,dir)=>{
  const g=new T.Group();g.position.set(bx,0,bz);world.add(g);
  box(g,.24,2.5,.24,0,1.25,0,metal);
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
mkBarrier(crossX-10,-170.6,-1);
mkBarrier(crossX+10,-189.4,1);
/* 열차 */
function makeTrain(color=0xd9dee1){
  const g=new T.Group();world.add(g);
  const body=mat(color,{metalness:.25,roughness:.42}),stripe=mat(0x2f5fa8),winM=mat(0x1e2b36,{metalness:.5,roughness:.18}),roofM=mat(0x9aa3a8),skirt=mat(0x33383c);
  for(const cz of [-20,0,20]){
    box(g,3.0,3.0,18.6,0,1.9,cz,body);
    box(g,3.04,.34,18.6,0,2.05,cz,stripe);
    box(g,2.86,.5,18.0,0,3.42,cz,roofM);
    for(let k=0;k<6;k++)for(const s of [-1,1])box(g,.06,.95,1.6,s*1.51,2.75,cz-7.5+k*3,winM);
    box(g,1.9,.4,18.2,0,.38,cz,skirt);
  }
  box(g,2.7,1.2,.35,0,2.6,30.2,winM);
  const head=new T.MeshBasicMaterial({color:0xfff2c0});
  for(const s of [-1,1])box(g,.5,.28,.12,s*.9,1.05,30.3,head);
  g.position.set(rail.x+2.7,.45,-560);
  return g;
}
const train=makeTrain();
/* 기차역 */
const stZ=rail.stationZ;
for(const px of [rail.x-7.2,rail.x+7.2]){
  box(world,6,.9,64,px,.45,stZ,mat(0xb9bdb6));
  box(world,5.6,.06,63,px,.93,stZ,mat(0xd6d8d2));
  box(world,.5,.06,63,px+(px<rail.x?-2.4:2.4),.95,stZ,tactile);
  for(let z=stZ-30;z<=stZ+30;z+=10)box(world,.2,3.2,.2,px+(px<rail.x?-2.5:2.5),2.5,z,metal);
  box(world,5.8,.24,62,px+(px<rail.x?-0.4:0.4),4.1,stZ,mat(0xdfe4e6));
  for(let z=stZ-26;z<=stZ+26;z+=13)box(world,.5,.9,1.8,px,1.5,z,mat(0x4a6a86));
}
box(world,11,5.2,18,rail.x-16,2.6,stZ,mat(0xd8d2c4));
box(world,11.4,.5,18.4,rail.x-16,5.4,stZ,roof);
const stSign=new T.Mesh(new T.PlaneGeometry(6.4,1.2),new T.MeshBasicMaterial({map:labelTexture('한빛역  HANBIT','#12325a','#f4f6f8',512,128),side:T.DoubleSide}));
stSign.position.set(rail.x-16,4.3,stZ+9.15);world.add(stSign);
for(const px of [rail.x-7.2,rail.x+7.2]){const s2=new T.Mesh(new T.PlaneGeometry(5.2,1.0),new T.MeshBasicMaterial({map:labelTexture('한빛역','#ffffff','#12325a'),side:T.DoubleSide}));s2.position.set(px,3.4,stZ-31);world.add(s2);}
const parked=makeTrain(0xcfd6da);parked.position.set(rail.x-2.7,.45,stZ+4);
/* 지하철 출입구 */
function subwaySignCanvas(def){
  const c=document.createElement('canvas');c.width=256;c.height=256;const a=c.getContext('2d');
  a.fillStyle='#f7f9fc';a.fillRect(0,0,256,256);
  a.fillStyle='#'+def.color.toString(16).padStart(6,'0');a.beginPath();a.arc(62,62,34,0,Math.PI*2);a.fill();
  a.fillStyle='#fff';a.font='bold 44px sans-serif';a.textAlign='center';a.textBaseline='middle';a.fillText(def.line[0],62,64);
  a.fillStyle='#123047';a.font='bold 44px sans-serif';a.textAlign='left';a.fillText(def.name,108,64);
  a.fillStyle='#33475c';a.font='bold 32px sans-serif';a.fillText(def.line,22,138);
  a.fillStyle='#5a6b7c';a.font='bold 28px sans-serif';a.fillText(def.exit+'번 출입구',22,190);
  a.strokeStyle='#'+def.color.toString(16).padStart(6,'0');a.lineWidth=10;a.strokeRect(5,5,246,246);
  return c;
}
for(const def of subwayLines){
  const stop=routes.trunk.stops[def.stop];if(!stop)continue;
  const a=Math.atan2(stop.dx,stop.dz),rx=-stop.dz,rz=stop.dx;
  const g=new T.Group();g.position.set(stop.curbX+rx*8.5,0,stop.curbZ+rz*8.5);g.rotation.y=a;world.add(g);
  box(g,7.6,.36,4.8,-1.4,.18,0,mat(0xbfc4bc));
  box(g,6.2,.5,3.6,-1.4,-.55,0,mat(0x1a1e21));
  for(let i=0;i<6;i++)box(g,1.0,.18,3.4,-3.6+i*.95,-.18-i*.26,0,mat(0xb6bbb3));
  for(const s of [-1,1]){box(g,6.6,.06,1.05,-1.6,1.05,s*2.15,mat(0x9fc8d8,{transparent:true,opacity:.4,depthWrite:false}));box(g,6.6,.06,.08,-1.6,1.62,s*2.15,metal);}
  for(const [px,pz] of [[-4.4,-2.2],[-4.4,2.2],[1.2,-2.2],[1.2,2.2]])box(g,.16,3.2,.16,px,1.6,pz,metal);
  box(g,7.4,.2,5.2,-1.5,3.28,0,mat(0xdfe4e6));
  box(g,7.0,.1,4.8,-1.5,3.15,0,mat(0x9ab6c4,{transparent:true,opacity:.45,depthWrite:false}));
  box(g,.16,3.0,.16,1.6,1.5,-2.2,metal);
  const signTex=new T.CanvasTexture(subwaySignCanvas(def));signTex.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(1.7,1.7),new T.MeshBasicMaterial({map:signTex,side:T.DoubleSide}));
  sign.position.set(1.72,2.6,-2.2);sign.rotation.y=Math.PI/2;g.add(sign);
  const badge=new T.Mesh(new T.CircleGeometry(.42,20),new T.MeshBasicMaterial({color:def.color}));
  badge.position.set(1.55,3.55,0);badge.rotation.y=Math.PI/2;g.add(badge);
}
/* 산 아래 터널 */
const tz=tunnel.z,t0=tunnel.x,t1=tunnel.to,tw=tunnel.halfW,th=tunnel.height;
const tunnelWall=mat(0x72787c,{roughness:.92}),tunnelDark=mat(0x454b4f,{roughness:.95}),portalM=mat(0xb9bdb9);
for(const zz of [tz-tw,tz+tw])box(world,t1-t0,th,.6,(t0+t1)/2,th/2,zz,tunnelWall);
box(world,t1-t0,.7,tw*2,(t0+t1)/2,th,tz,tunnelDark);
for(const px of [t0,t1]){
  for(const zz of [tz-tw-.9,tz+tw+.9])box(world,3.2,th+1.4,2.6,px,(th+1.4)/2,zz,portalM);
  box(world,3.2,1.6,tw*2+5.2,px,th+.8,tz,portalM);
}
for(let x=t0+6;x<t1-4;x+=8)box(world,.5,.12,.5,x,th-.25,tz,mat(0xfff0c0,{emissive:0xffe9a8,emissiveIntensity:.9}));
const hillM2=mat(0x5c7d4e,{roughness:.95});
box(world,54,12,26,-568,6,tz-30,hillM2);box(world,54,12,26,-568,6,tz+30,hillM2);
box(world,54,8,26,-568,11,tz,hillM2);
colliders.push({x:-568,z:tz-30,w:54,d:26},{x:-568,z:tz+30,w:54,d:26});
for(const [hx,hz] of [[-590,-208],[-552,-206],[-586,-152],[-548,-150],[-570,-196],[-600,-160]]){inst(trunk,hx,12.5,hz,.4,3.6,.4);inst(leaf2,hx,15.4,hz,6,5.5,6);}
/* 고속도로: 방음벽·중앙분리대·가로등·IC 램프·안내 표지 */
const soundGlass=mat(0xa8c6d4,{transparent:true,opacity:.26,depthWrite:false}),medianWall=mat(0xc9cdc9,{roughness:.9});
for(const side of [-1,1]){
  const bz=180+side*12.8;
  for(const [x0,x1] of [[-652,-62],[292,642]]){
    const len=x1-x0,cx=(x0+x1)/2;
    box(world,len,1.0,.2,cx,.7,bz,medianWall);
    box(world,len,2.0,.08,cx,2.2,bz,soundGlass);
    for(let x=x0;x<=x1;x+=9)inst(pole,x,1.9,bz,.16,3.8,.16);
    box(world,len,.12,.24,cx,3.75,bz,metal);
  }
}
for(const [x0,x1] of [[-652,-62],[292,642]]){
  const len=x1-x0,cx=(x0+x1)/2;box(world,len,.85,.7,cx,.52,180,medianWall);
}
for(let x=-640;x<=636;x+=44)for(const side of [-1,1]){inst(pole,x,4.6,180+side*11.6,.18,9.2,.18);inst(lamp,x,9.3,180+side*11.6- side*1.1,2.2,.18,.4);}
for(const ic of highwayIC){
  const dir=ic.side;
  for(let i=0;i<6;i++){
    const t0b=i/6,t1b=(i+1)/6,r=58,ang0=t0b*Math.PI/2,ang1=t1b*Math.PI/2;
    const ax=ic.x+dir*Math.sin(ang0)*r,az=180+dir*(12+(1-Math.cos(ang0))*r);
    const bx=ic.x+dir*Math.sin(ang1)*r,bz2=180+dir*(12+(1-Math.cos(ang1))*r);
    const mx=(ax+bx)/2,mz=(az+bz2)/2,l=Math.hypot(bx-ax,bz2-az);
    inst(asphalt,mx,.22,mz,7.5,.16,l+.4,Math.atan2(bx-ax,bz2-az));
    inst(white,mx,.30,mz,.2,.03,l+.4,Math.atan2(bx-ax,bz2-az));
  }
  const gx=ic.x+dir*30;
  for(const s of [-1,1])inst(pole,gx,4.4,180+s*13,.3,8.8,.3);
  inst(metal,gx,8.6,180,28,.5,.5);
  const sign=new T.Mesh(new T.PlaneGeometry(9,2.2),new T.MeshBasicMaterial({map:labelTexture(ic.tag+'  IC','#0d5c3c','#ffffff',512,128),side:T.DoubleSide}));
  sign.position.set(gx,7.2,180);sign.rotation.y=0;world.add(sign);
}
// 노선 안내 표지(경부고속도로)
for(const gx of [-560,300]){
  for(const s of [-1,1])inst(pole,gx,4.6,180+s*13.2,.28,9.2,.28);
  inst(metal,gx,9.0,180,29,.45,.45);
  const sign=new T.Mesh(new T.PlaneGeometry(11,2.4),new T.MeshBasicMaterial({map:labelTexture('경부고속도로  GYEONGBU EXPWY','#0d5c3c','#ffffff',640,128),side:T.DoubleSide}));
  sign.position.set(gx,7.6,180);world.add(sign);
}

for(const [m,arr] of batch){const im=new T.InstancedMesh(new T.BoxGeometry(1,1,1),m,arr.length);for(let i=0;i<arr.length;i++){const [x,y,z,w,h,d,a]=arr[i];obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(0,a,0);obj.updateMatrix();im.setMatrixAt(i,obj.matrix);}im.receiveShadow=true;world.add(im);}
return {world,colliders,lights:{hemi,sun,fill,lamp},signals,train,crossings:[{z:crossZ,x:crossX,barriers:crossBarriers}]};}

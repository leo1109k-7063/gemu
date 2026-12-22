import * as T from '../landing/vendor/three.module.min.js';

/* 공용 재질·프리미티브·인스턴싱 배치 */
export const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.78,...extra});
export function box(parent,w,h,d,x,y,z,m,ry=0){const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);if(ry)o.rotation.y=ry;parent.add(o);return o;}
export function cyl(parent,r1,r2,h,x,y,z,m,n=12){const o=new T.Mesh(new T.CylinderGeometry(r1,r2,h,n),m);o.position.set(x,y,z);parent.add(o);return o;}
let _seed=81473;
export const rand=()=>{_seed=(Math.imul(_seed,1664525)+1013904223)>>>0;return _seed/4294967296;};
export function resetSeed(v=81473){_seed=v;}
const KFONT='"Noto Sans KR","Noto Sans CJK KR",system-ui,sans-serif';
export function labelTexture(text,bg='#1b3e6a',fg='#fff',w=512,h=128){
  const c=document.createElement('canvas');c.width=w;c.height=h;const a=c.getContext('2d');
  a.fillStyle=bg;a.fillRect(0,0,w,h);a.fillStyle=fg;a.font=`bold ${Math.floor(h*.5)}px ${KFONT}`;
  a.textAlign='center';a.textBaseline='middle';a.fillText(text,w/2,h/2,w*.94);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}

/* ==========================================================================
   Batcher — 같은 재질의 박스/원기둥/평면을 InstancedMesh 한 번에 그린다.
   도시 규모 디테일(창틀·몰딩·간판·가로등·노면표시)을 드로우콜 부담 없이 쌓기 위한 장치.
   ========================================================================== */
const unitBox=new T.BoxGeometry(1,1,1);
const unitCyl=new T.CylinderGeometry(.5,.5,1,12);
const unitPlane=new T.PlaneGeometry(1,1);
/* 같은 모양의 재질은 하나의 InstancedMesh로 합친다(드로우콜 절감). */
function matKey(m){
  return [m.type,m.color?m.color.getHexString():'',m.roughness,m.metalness,m.emissive?m.emissive.getHexString():'',m.emissiveIntensity,m.transparent,m.opacity,m.side,m.map?m.map.uuid:''].join('|');
}
export class Batch{
  constructor(parent){this.parent=parent;this.boxes=new Map();this.cyls=new Map();this.planes=new Map();this.obj=new T.Object3D();this.mats=new Map();}
  mat(m){const k=matKey(m);let v=this.mats.get(k);if(!v)this.mats.set(k,v=m);return {k,m:v};}
  box(m,x,y,z,w,h,d,ry=0){const {k,m:mm}=this.mat(m);let a=this.boxes.get(k);if(!a)this.boxes.set(k,a=[]);a.push([x,y,z,w,h,d,ry,0,0,mm]);}
  boxRot(m,x,y,z,w,h,d,rx,ry,rz){const {k,m:mm}=this.mat(m);let a=this.boxes.get(k);if(!a)this.boxes.set(k,a=[]);a.push([x,y,z,w,h,d,ry,rx,rz,mm]);}
  cyl(m,x,y,z,dia,h,ry=0){const {k,m:mm}=this.mat(m);let a=this.cyls.get(k);if(!a)this.cyls.set(k,a=[]);a.push([x,y,z,dia,h,ry,mm]);}
  plane(m,x,y,z,w,h,rx=0,ry=0,rz=0){const {k,m:mm}=this.mat(m);let a=this.planes.get(k);if(!a)this.planes.set(k,a=[]);a.push([x,y,z,w,h,rx,ry,rz,mm]);}
  flush(){
    for(const [k,arr] of this.boxes){
      const m=arr[0][9];const im=new T.InstancedMesh(unitBox,m,arr.length);im.receiveShadow=true;im.userData.batchKey=k;
      for(let i=0;i<arr.length;i++){const [x,y,z,w,h,d,ry,rx,rz]=arr[i];this.obj.position.set(x,y,z);this.obj.rotation.set(rx||0,ry||0,rz||0);this.obj.scale.set(w,h,d);this.obj.updateMatrix();im.setMatrixAt(i,this.obj.matrix);}
      im.instanceMatrix.needsUpdate=true;this.parent.add(im);
    }
    for(const [k,arr] of this.cyls){
      const m=arr[0][6];const im=new T.InstancedMesh(unitCyl,m,arr.length);im.receiveShadow=true;im.userData.batchKey=k;
      for(let i=0;i<arr.length;i++){const [x,y,z,dia,h,ry]=arr[i];this.obj.position.set(x,y,z);this.obj.rotation.set(0,ry||0,0);this.obj.scale.set(dia,h,dia);this.obj.updateMatrix();im.setMatrixAt(i,this.obj.matrix);}
      im.instanceMatrix.needsUpdate=true;this.parent.add(im);
    }
    for(const [k,arr] of this.planes){
      const m=arr[0][8];const im=new T.InstancedMesh(unitPlane,m,arr.length);im.userData.batchKey=k;
      for(let i=0;i<arr.length;i++){const [x,y,z,w,h,rx,ry,rz]=arr[i];this.obj.position.set(x,y,z);this.obj.rotation.set(rx,ry,rz);this.obj.scale.set(w,h,1);this.obj.updateMatrix();im.setMatrixAt(i,this.obj.matrix);}
      im.instanceMatrix.needsUpdate=true;this.parent.add(im);
    }
  }
}

/* 정적 박스 메시를 재질별 InstancedMesh로 구워 드로우콜을 줄인다.
   userData.anim 이 붙은 그룹(바퀴·문·계기 등)의 자식은 제외한다. */
/* ==========================================================================
   RibbonBatch — 폴리라인을 따라 폭이 일정한 띠(도로·보도·차선)를 만든다.
   세그먼트를 겹쳐 쌓지 않으므로 z-fighting·틈이 생기지 않는다.
   재질별로 하나의 BufferGeometry로 합쳐 드로우콜도 적다.
   ========================================================================== */
export class RibbonBatch{
  constructor(){this.groups=new Map();}
  add(material,pts,halfW,lift=0,uvScale=.12){
    if(!pts||pts.length<2)return;
    const center=pts[Math.floor(pts.length/2)];
    const key=matKey(material)+'|'+Math.floor(center[0]/160)+','+Math.floor(center[1]/160);
    let g=this.groups.get(key);
    if(!g)this.groups.set(key,g={m:material,pos:[],nor:[],uv:[],idx:[],base:0});
    const n=pts.length;
    const dirs=[];
    for(let i=0;i<n;i++){
      const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)];
      let dx=b[0]-a[0],dz=b[1]-a[1];const len=Math.hypot(dx,dz)||1;
      dirs.push([dx/len,dz/len]);
    }
    let acc=0;const v0=g.base;
    for(let i=0;i<n;i++){
      const p=pts[i],d=dirs[i];
      const px=-d[1],pz=d[0];
      if(i>0)acc+=Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1]);
      const y=p[2]+lift,hw=Array.isArray(halfW)?halfW[i]:halfW;
      g.pos.push(p[0]+px*hw,y,p[1]+pz*hw, p[0]-px*hw,y,p[1]-pz*hw);
      g.nor.push(0,1,0,0,1,0);
      g.uv.push(0,acc*uvScale,1,acc*uvScale);
    }
    for(let i=0;i<n-1;i++){
      const a=v0+i*2;
      g.idx.push(a,a+2,a+1, a+1,a+2,a+3);
    }
    g.base+=n*2;
  }
  flush(parent){
    for(const [,g] of this.groups){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(g.pos,3));
      geo.setAttribute('normal',new T.Float32BufferAttribute(g.nor,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(g.uv,2));
      geo.setIndex(g.idx);
      const mesh=new T.Mesh(geo,g.m);
      mesh.receiveShadow=true;geo.computeBoundingSphere();mesh.frustumCulled=true;
      parent.add(mesh);
    }
    this.groups.clear();
  }
}

/* 정적 박스 메시를 재질별 InstancedMesh로 굽는다(도시 전체 배칭). */
export function bakeStatics(root){
  root.updateMatrixWorld(true);
  const invRoot=root.matrixWorld.clone().invert();
  const buckets=new Map(),remove=[];
  root.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh||!o.geometry||o.geometry.type!=='BoxGeometry')return;
    let p=o;
    while(p&&p!==root){if(p.userData&&p.userData.anim)return;p=p.parent;}
    const k=matKey(o.material);
    let arr=buckets.get(k);if(!arr)buckets.set(k,arr=[]);
    const pos=new T.Vector3(),quat=new T.Quaternion(),scl=new T.Vector3();
    o.updateMatrix();new T.Matrix4().multiplyMatrices(invRoot,o.matrixWorld).decompose(pos,quat,scl);
    const gp=o.geometry.parameters||{width:1,height:1,depth:1};
    scl.set((gp.width||1)*scl.x,(gp.height||1)*scl.y,(gp.depth||1)*scl.z);
    arr.push({pos,quat,scl,m:o.material});
    remove.push(o);
  });
  for(const o of remove)o.parent&&o.parent.remove(o);
  const unit=new T.BoxGeometry(1,1,1);
  for(const [k,arr] of buckets){
    if(!arr.length)continue;
    const im=new T.InstancedMesh(unit,arr[0].m,arr.length);
    const mm=new T.Matrix4();
    arr.forEach((v,i)=>{mm.compose(v.pos,v.quat,v.scl);im.setMatrixAt(i,mm);});
    im.instanceMatrix.needsUpdate=true;root.add(im);
  }
  return root;
}

/* parent의 직계 자식 박스 메시만 재질별로 합친다(그룹 내부 애니메이션은 보존). */
export function bakeDirect(parent){
  const buckets=new Map(),remove=[];
  for(const o of parent.children){
    if(!o.isMesh||o.isInstancedMesh||!o.geometry||o.geometry.type!=='BoxGeometry')continue;
    const k=matKey(o.material);
    let arr=buckets.get(k);if(!arr)buckets.set(k,arr=[]);
    const pos=new T.Vector3(),quat=new T.Quaternion(),scl=new T.Vector3();
    o.updateMatrix();o.matrix.decompose(pos,quat,scl);
    const gp=o.geometry.parameters||{width:1,height:1,depth:1};
    scl.set((gp.width||1)*scl.x,(gp.height||1)*scl.y,(gp.depth||1)*scl.z);
    arr.push({pos,quat,scl,m:o.material});remove.push(o);
  }
  for(const o of remove)parent.remove(o);
  const unit=new T.BoxGeometry(1,1,1),mm=new T.Matrix4();
  for(const [k,arr] of buckets){
    const im=new T.InstancedMesh(unit,arr[0].m,arr.length);
    arr.forEach((v,i)=>{mm.compose(v.pos,v.quat,v.scl);im.setMatrixAt(i,mm);});
    im.instanceMatrix.needsUpdate=true;parent.add(im);
  }
}

/* ==========================================================================
   bakeWorld — static world 전체를 재질별 InstancedMesh로 합친다.
   · userData.dynamic 하위(열차·차량·버스·보행자)는 제외
   · 박스/원기둥만 대상(평면·라벨은 그대로)
   ========================================================================== */
export function bakeWorld(root){
  root.updateMatrixWorld(true);
  const buckets=new Map(),remove=[];
  const pos=new T.Vector3(),quat=new T.Quaternion(),scl=new T.Vector3();
  root.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh||!o.geometry)return;
    let p=o;
    while(p&&p!==root){if(p.userData&&p.userData.dynamic)return;p=p.parent;}
    const g=o.geometry,pr=g.parameters||{};
    let kind=null,sx=1,sy=1,sz=1;
    if(g.type==='BoxGeometry'){kind='b';sx=pr.width||1;sy=pr.height||1;sz=pr.depth||1;}
    else if(g.type==='CylinderGeometry'){if(pr.radiusTop!==pr.radiusBottom)return;kind='c';sx=(pr.radiusTop||1)*2;sy=pr.height||1;sz=sx;}
    else return;
    const m=o.material;if(!m||Array.isArray(m)||m.transparent&&m.opacity<.02)return;
    const k=kind+'|'+matKey(m);
    let arr=buckets.get(k);if(!arr)buckets.set(k,arr=[]);
    arr.push({mw:o.matrixWorld.clone(),sx,sy,sz,m,kind});
    remove.push(o);
  });
  const unitBox=new T.BoxGeometry(1,1,1),unitCyl=new T.CylinderGeometry(.5,.5,1,12);
  for(const [,arr] of buckets){
    const im=new T.InstancedMesh(arr[0].kind==='c'?unitCyl:unitBox,arr[0].m,arr.length);
    const mm=new T.Matrix4();
    arr.forEach((v,i)=>{
      v.mw.decompose(pos,quat,scl);
      scl.multiply(new T.Vector3(v.sx,v.sy,v.sz));
      mm.compose(pos,quat,scl);
      im.setMatrixAt(i,mm);
    });
    im.instanceMatrix.needsUpdate=true;
    im.receiveShadow=true;im.frustumCulled=false;
    root.add(im);
  }
  for(const o of remove){if(o.parent)o.parent.remove(o);}
  return buckets.size;
}

export function createDistanceRenderer(root){
 const cell=160, tiles=[], split=[], matrix=new T.Matrix4(), pos=new T.Vector3();
 root.updateMatrixWorld(true);
 for(const o of [...root.children]){if(o.userData.dynamic)continue;
   if(o.isInstancedMesh&&o.count>0){const buckets=new Map();for(let i=0;i<o.count;i++){o.getMatrixAt(i,matrix);pos.setFromMatrixPosition(matrix);const k=Math.floor(pos.x/cell)+','+Math.floor(pos.z/cell);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(i);}
     if(buckets.size>1){const parts=[];for(const ids of buckets.values()){const im=new T.InstancedMesh(o.geometry,o.material,ids.length);im.userData={...o.userData};im.receiveShadow=o.receiveShadow;im.castShadow=o.castShadow;im.position.copy(o.position);im.quaternion.copy(o.quaternion);im.scale.copy(o.scale);ids.forEach((id,i)=>{o.getMatrixAt(id,matrix);im.setMatrixAt(i,matrix);if(o.instanceColor){const c=new T.Color();o.getColorAt(id,c);im.setColorAt(i,c);}});im.instanceMatrix.needsUpdate=true;im.computeBoundingBox();root.add(im);parts.push(im);}root.remove(o);split.push([o,parts]);}
   }
 }
 root.updateMatrixWorld(true);
 for(const o of root.children){if(o.userData.dynamic||!o.isMesh)continue;const box=new T.Box3().setFromObject(o);if(box.isEmpty())continue;const size=box.getSize(new T.Vector3());if(size.x>1000||size.z>1000)continue;tiles.push({o,box,original:o.visible});}
 let lastX=Infinity,lastZ=Infinity,lastMode='';
 return (camera,mode='full')=>{const p=camera.position;if(mode===lastMode&&Math.hypot(p.x-lastX,p.z-lastZ)<18)return;lastMode=mode;lastX=p.x;lastZ=p.z;const radius=matchMedia('(pointer:coarse)').matches?330:500;for(const {o,box,original} of tiles){const dx=Math.max(box.min.x-p.x,0,p.x-box.max.x),dz=Math.max(box.min.z-p.z,0,p.z-box.max.z);o.visible=original&&(mode!=='near'||dx*dx+dz*dz<radius*radius);} };
}

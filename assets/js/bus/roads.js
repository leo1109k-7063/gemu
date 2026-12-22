import * as T from '../landing/vendor/three.module.min.js';
import {roads,links,intersections,highway,highwayIC,ramps,overpasses,medianStops,routes,nearestRoad,river,groundHeight,lanesPerDirection,laneWidth,signalLegs,railX,railCrossings} from './map.js?v=20261223bushq2';
import {mat,box,cyl,Batch,RibbonBatch,rand} from './prims.js?v=20261223bushq2';
import {asphalt,sidewalk,tactile,roof,gravel,concretePanel} from './textures.js?v=20261223bushq2';

/* ==========================================================================
   표면 높이 규칙 — 모든 면을 서로 다른 높이에 둔다(겹침·z-fighting 0건의 근거)
   지형 0 / 차도 0.08 / 교차로 패치 0.10 / 노면표시 0.115 / 유도선 0.125
   횡단보도 0.12 / 보도 0.16 / 보도 경계석 0.17 / 건물 대지 0.19
   ========================================================================== */
export const Y={terrain:0,water:-.12,road:.08,junction:.10,mark:.115,guide:.13,cross:.12,sidewalk:.16,curb:.17,pad:.19,decal:.13};

/* ---------- 링크 파라미터 헬퍼 ---------- */
function distsOf(link){
  if(link._acc)return link._acc;
  const acc=[0];
  for(let i=1;i<link.pts.length;i++)acc.push(acc[i-1]+Math.hypot(link.pts[i][0]-link.pts[i-1][0],link.pts[i][1]-link.pts[i-1][1]));
  link._acc=acc;link._total=acc[acc.length-1];
  return acc;
}
/* [x,z,y,거리,폭] — 구간별 가변 차로(2~8차로)를 그대로 따라간다 */
function pointAt(link,d){
  const acc=distsOf(link);
  const total=acc[acc.length-1];
  d=Math.max(0,Math.min(total,d));
  let i=1;while(i<acc.length&&acc[i]<d)i++;
  const i0=Math.max(0,i-1),i1=Math.min(acc.length-1,i);
  const seg=Math.max(1e-6,acc[i1]-acc[i0]);
  const t=(d-acc[i0])/seg;
  const a=link.pts[i0],b=link.pts[i1];
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,link.elev?link.elev(d):0,d,link.wAt?link.wAt(d):link.w];
}
function subPoly(link,d0,d1){
  const out=[];
  const acc=distsOf(link),total=acc[acc.length-1];
  d0=Math.max(0,d0);d1=Math.min(total,d1);
  if(d1-d0<.2)return out;
  out.push(pointAt(link,d0));
  for(let i=1;i<acc.length;i++){
    if(acc[i]>d0&&acc[i]<d1)out.push([link.pts[i][0],link.pts[i][1],link.elev?link.elev(acc[i]):0,acc[i],link.wAt?link.wAt(acc[i]):link.w]);
  }
  out.push(pointAt(link,d1));
  return out;
}
/* 링크에서 교차로 때문에 비울 구간을 계산 */
function cutsOf(link){
  if(link._cuts)return link._cuts;
  const acc=distsOf(link);
  const arr=[];
  for(const seg of link.segs){
    const base=acc[seg.i-1];
    for(const c of seg.cuts){
      if(c.j&&c.j.elevated)continue;
      arr.push({d:base+c.t*seg.len,r:c.r});
    }
  }
  arr.sort((a,b)=>a.d-b.d);
  link._cuts=arr;
  return arr;
}
function keepIntervals(link,extra=0){
  const total=distsOf(link)[distsOf(link).length-1];
  const cuts=cutsOf(link);
  const out=[];
  let cur=0;
  for(const c of cuts){
    const a=c.d-c.r-extra,b=c.d+c.r+extra;
    if(a>cur+.4)out.push([cur,Math.min(a,total)]);
    cur=Math.max(cur,b);
  }
  if(cur<total-.4)out.push([cur,total]);
  return out.filter(([a,b])=>b-a>.8);
}

/* ==========================================================================
   도로·보도·차선
   ========================================================================== */
export function buildRoads(world,B,RB,opt={}){
  const addTree=opt.addTree||(()=>{});
  const asphaltM=mat(0x6f757a,{map:asphalt(),roughness:.97});
  const junctionM=asphaltM.clone();junctionM.polygonOffset=true;junctionM.polygonOffsetFactor=-2;junctionM.polygonOffsetUnits=-3;
  const sidewalkM=mat(0xbfc0ba,{map:sidewalk(),roughness:.95});
  const curbM=mat(0xd2d3cb,{roughness:.88});
  const whiteM=mat(0xf1f3f2,{roughness:.62});
  const yellowM=mat(0xe3b83a,{roughness:.7});
  const blueM=mat(0x1c62b8,{roughness:.62});
  const redM=mat(0xa8503f,{roughness:.85});
  const greenM=mat(0x2f8a5a,{roughness:.85});
  const tactileM=mat(0xd9b23e,{map:tactile(),roughness:.85});
  const poleM=mat(0x5f6a72,{metalness:.5,roughness:.5});
  const lampM=mat(0xfff1c8,{emissive:0xffe3a0,emissiveIntensity:.35});
  const trunkM=mat(0x725541,{roughness:.95}),leafM=mat(0x466f43,{roughness:.9}),leafM2=mat(0x638b4d,{roughness:.9});
  const concM=mat(0xb9bdb6,{roughness:.9,map:concretePanel()});
  const railM=mat(0xd8dcd8,{metalness:.35,roughness:.5});
  const steelM=mat(0x8b959c,{metalness:.55,roughness:.4});

  const swOf=link=>link.w<5.4?0:link.w<8.2?1.2:link.type==='highway'?3.4:3.0;

  /* ---------- 차도 (폭이 바뀌는 구간은 RibbonBatch가 그대로 테이퍼) ---------- */
  for(const link of links){
    const iv=[[0,link.total]];
    if(!iv.length&&link.total>40)console.warn('NOROAD',link.id,link.type,link.total.toFixed(1));
    for(const [a,b] of iv){
      const pts=subPoly(link,a,b);
      RB.add(asphaltM,pts,pts.map(p=>p[4]/2),Y.road);
    }
  }

  /* ---------- 교차로 패치 + 보도 코너 링 ---------- */
  for(const L of intersections){
    if(L.elevated&&L.maxW<8)continue;
    const y=Math.max(...L.roads.map(o=>o.road.y0*(1-o.t)+o.road.y1*o.t),0);
    const pts=[];
    for(const {road:r,t} of L.roads){
      const dx=(r.b[0]-r.a[0])/r.len,dz=(r.b[1]-r.a[1])/r.len;
      const reach=Math.min(L.maxW*.65+2, Math.max(r.w/2+1, L.maxW/2));
      for(const sign of [-1,1])for(const side of [-1,1])pts.push([L.x+dx*reach*sign-dz*r.w/2*side,L.z+dz*reach*sign+dx*r.w/2*side]);
    }
    pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    const hull=[];for(const q of pts){while(hull.length>=2&&cross(hull.at(-2),hull.at(-1),q)<=0)hull.pop();hull.push(q);}
    const n=hull.length;for(const q of pts.slice(0,-1).reverse()){while(hull.length>n&&cross(hull.at(-2),hull.at(-1),q)<=0)hull.pop();hull.push(q);}hull.pop();
    if(hull.length>=3){const geo=new T.BufferGeometry();const pos=[],uv=[],idx=[];for(const q of hull){pos.push(q[0],y+Y.junction,q[1]);uv.push(q[0]*.12,q[1]*.12);}for(let i=1;i<hull.length-1;i++)idx.push(0,i+1,i);geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();const mesh=new T.Mesh(geo,junctionM);mesh.receiveShadow=true;world.add(mesh);}
  }

  /* ---------- 보도·연석·점자 ---------- */
  for(const link of links){
    const sw=link.noSidewalk||link.type==='highway'||link.ramp?0:swOf(link);
    if(sw>0)for(const [a,b] of keepIntervals(link,0.6)){
      const pts=subPoly(link,a,b);
      for(const side of [-1,1]){
        RB.add(sidewalkM,mapY(offsetBy(pts,p=>(p[4]/2+sw/2)*side),Y.sidewalk),sw/2,0,.5);
        RB.add(curbM,mapY(offsetBy(pts,p=>(p[4]/2+.10)*side),Y.curb),.10,0,1);
        const tac=offsetBy(pts.filter(p=>p[4]>=12),p=>(p[4]/2+sw-.42)*side);
        if(tac.length>1)RB.add(tactileM,mapY(tac,Y.sidewalk+.012),.20,0,1);
      }
    }
    // Markings stop before the junction and crossing; no random bicycle or turn lanes.
    if(link.w<6)continue;
    const n=lanesPerDirection(link),lw=laneWidth(link);
    for(const [a,b] of keepIntervals(link,5.8)){
      const pts=subPoly(link,a,b);
      const runs=runsWhere(pts,p=>!railCrossings.some(c=>Math.abs(p[1]-c.z)<8&&Math.abs(p[0]-railX(c.z))<12));
      for(const run of runs){
        if(link.type==='highway'){for(const side of [-1,1])RB.add(yellowM,mapY(offsetBy(run,()=>.55*side),Y.mark),.075,0,1);}else if(!link.ramp)RB.add(yellowM,mapY(run,Y.mark),.075,0,1);
        for(const side of [-1,1]){
          if(link.w>=8.2||link.ramp)RB.add(whiteM,mapY(offsetBy(run,p=>(p[4]/2-(link.type==='highway'?2:.15))*side),Y.mark),.075,0,1);
          if(!link.ramp)for(let k=1;k<n;k++){
            /* 중앙버스전용차로 — 가장 안쪽 차로 경계는 청색 실선 */
            if(link.busLane&&k===1)RB.add(blueM,mapY(offsetBy(run,()=>k*lw*side),Y.mark+.004),.10,0,1);
            else dashed(offsetBy(run,()=>k*lw*side),link.type==='highway'?10:3,link.type==='highway'?10:5,Y.mark,whiteM,.075,RB);
          }
        }
      }
    }
  }

  /* ---------- 중앙섬 버스 정류장 ---------- */
  const islandMat=mat(0xc9cec9,{roughness:.9});
  for(const st of medianStops){
    const len=64,ang=Math.atan2(st.dx,st.dz);
    const side=st.side||1;
    const ix=st.curbX+(-st.dz)*1.7*side,iz=st.curbZ+st.dx*1.7*side;
    B.box(islandMat,ix,Y.sidewalk-.08,iz,3.6,.16,len,ang);
    for(const s of [-1,1])B.box(curbM,ix+(-st.dz)*1.82*s,Y.curb-.06,iz+st.dx*1.82*s,.12,.12,len,ang);
    for(let t=-len/2+3;t<len/2;t+=6)B.box(tactileM,ix+st.dx*t,Y.sidewalk+.01,iz+st.dz*t,2.4,.02,.5,ang);
  }

  // Inbound stop line only; zebra bars span the carriageway without entering sidewalks.
  for(const j of intersections){
    if(!j.light||j.elevated)continue;
    for(const leg of signalLegs(j)){
      const {dx,dz,w,reach}=leg,px=dz,pz=-dx,ang=Math.atan2(dx,dz);
      const cd=reach-1.5,cx=j.x+dx*cd,cz=j.z+dz*cd;
      const count=Math.floor((w-.4)/1.0);
      for(let i=0;i<count;i++){const off=(i-(count-1)/2);B.box(whiteM,cx+px*off,Y.cross,cz+pz*off,.5,.012,3,ang);}
      const stop=reach+1.0;
      B.box(whiteM,j.x+dx*stop+px*w/4,Y.cross,j.z+dz*stop+pz*w/4,w/2-.25,.012,.45,ang);
    }
  }

  return {asphaltM,sidewalkM,curbM,whiteM,yellowM,blueM,redM,greenM,tactileM,poleM,lampM,trunkM,leafM,leafM2,concM,railM,steelM,swOf};
}
const crossArrows=[];

/* ---------- 유틸 ---------- */
function mapY(pts,y){return pts.map(p=>[p[0],p[1],(p[2]||0)+y,0]);}
/* 점마다 다른 거리만큼 옆으로 밀기(가변 차로 보도·경계선) */
export function offsetBy(pts,fn){
  const out=[];
  for(let i=0;i<pts.length;i++){
    const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
    let dx=b[0]-a[0],dz=b[1]-a[1];const len=Math.hypot(dx,dz)||1;dx/=len;dz/=len;
    const off=fn(pts[i]);
    out.push([pts[i][0]-dz*off,pts[i][1]+dx*off,pts[i][2],off]);
  }
  return out;
}
export function offsetPoly(pts,off){
  const out=[];
  for(let i=0;i<pts.length;i++){
    const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
    let dx=b[0]-a[0],dz=b[1]-a[1];const len=Math.hypot(dx,dz)||1;dx/=len;dz/=len;
    out.push([pts[i][0]-dz*off,pts[i][1]+dx*off,pts[i][2]]);
  }
  return out;
}
/* 조건에 맞는 연속 구간만 남긴다(폭이 좁아지는 곳에서 차선이 끊긴다) */
function runsWhere(pts,ok){
  const out=[];let cur=[];
  for(const p of pts){
    if(ok(p))cur.push(p);
    else{if(cur.length>1)out.push(cur);cur=[];}
  }
  if(cur.length>1)out.push(cur);
  return out;
}
function sampleQuad(a,c,b,n){
  const out=[];
  for(let i=0;i<=n;i++){
    const t=i/n,u=1-t;
    out.push([u*u*a[0]+2*u*t*c[0]+t*t*b[0],u*u*a[1]+2*u*t*c[1]+t*t*b[1]]);
  }
  return out;
}
function dashPoly(pts,on,off,RB,m,width,y){
  let acc=0;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i];
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    let t0=0;
    while(t0<len){
      const phase=(acc+t0)%(on+off);
      const segLen=Math.min(len-t0,phase<on?on-phase:on+off-phase);
      if(phase<on&&segLen>.25){
        const p0=[a[0]+(b[0]-a[0])*t0/len,a[1]+(b[1]-a[1])*t0/len,y+(a[2]||0)+((b[2]||0)-(a[2]||0))*t0/len];
        const p1=[a[0]+(b[0]-a[0])*(t0+segLen)/len,a[1]+(b[1]-a[1])*(t0+segLen)/len,y+(a[2]||0)+((b[2]||0)-(a[2]||0))*(t0+segLen)/len];
        RB.add(m,[p0,p1],width,0,1);
      }
      t0+=Math.max(1e-5,segLen);
    }
    acc+=len;
  }
}
function dashed(pts,on,off,y,m,width,RB){
  let acc=0;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i];
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    let t0=0;
    while(t0<len){
      const phase=(acc+t0)%(on+off);
      const segLen=Math.min(len-t0,phase<on?on-phase:on+off-phase);
      if(phase<on&&segLen>.3){
        const p0=[a[0]+(b[0]-a[0])*t0/len,a[1]+(b[1]-a[1])*t0/len,y+(a[2]||0)+((b[2]||0)-(a[2]||0))*t0/len];
        const p1=[a[0]+(b[0]-a[0])*(t0+segLen)/len,a[1]+(b[1]-a[1])*(t0+segLen)/len,y+(a[2]||0)+((b[2]||0)-(a[2]||0))*(t0+segLen)/len];
        RB.add(m,[p0,p1],width,0,1);
      }
      t0+=Math.max(1e-5,segLen);
    }
    acc+=len;
  }
}
export {crossArrows};

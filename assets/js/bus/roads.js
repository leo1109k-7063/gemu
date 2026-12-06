import * as T from '../landing/vendor/three.module.min.js';
import {roads,links,intersections,highway,highwayIC,ramps,overpasses,medianStops,routes,nearestRoad,river,groundHeight} from './map.js?v=20261206v5';
import {mat,box,cyl,Batch,RibbonBatch,rand} from './prims.js?v=20261206v5';
import {asphalt,sidewalk,tactile,roof,gravel,concretePanel} from './textures.js?v=20261206v5';

/* ==========================================================================
   표면 높이 규칙 — 모든 면을 서로 다른 높이에 둔다(겹침·z-fighting 0건의 근거)
   지형 0 / 차도 0.08 / 교차로 패치 0.10 / 노면표시 0.115 / 횡단보도 0.12
   보도 0.16 / 보도 경계석 0.17 / 건물 대지 0.19
   ========================================================================== */
export const Y={terrain:0,water:-.12,road:.08,junction:.10,mark:.115,cross:.12,sidewalk:.16,curb:.17,pad:.19,decal:.13};

/* ---------- 링크 파라미터 헬퍼 ---------- */
function distsOf(link){
  if(link._acc)return link._acc;
  const acc=[0];
  for(let i=1;i<link.pts.length;i++)acc.push(acc[i-1]+Math.hypot(link.pts[i][0]-link.pts[i-1][0],link.pts[i][1]-link.pts[i-1][1]));
  link._acc=acc;link._total=acc[acc.length-1];
  return acc;
}
function pointAt(link,d){
  const acc=distsOf(link);
  const total=acc[acc.length-1];
  d=Math.max(0,Math.min(total,d));
  let i=1;while(i<acc.length&&acc[i]<d)i++;
  const i0=Math.max(0,i-1),i1=Math.min(acc.length-1,i);
  const seg=Math.max(1e-6,acc[i1]-acc[i0]);
  const t=(d-acc[i0])/seg;
  const a=link.pts[i0],b=link.pts[i1];
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,link.elev?link.elev(d):0];
}
function subPoly(link,d0,d1,step=7){
  const out=[];
  const acc=distsOf(link),total=acc[acc.length-1];
  d0=Math.max(0,d0);d1=Math.min(total,d1);
  if(d1-d0<.2)return out;
  out.push(pointAt(link,d0));
  for(let i=1;i<acc.length;i++){
    if(acc[i]>d0&&acc[i]<d1)out.push([link.pts[i][0],link.pts[i][1],link.elev?link.elev(acc[i]):0]);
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

  const roadY=link=>Y.road;
  const swOf=link=>link.type==='alley'?1.6:link.type==='old'?1.5:link.type==='highway'?3.4:3.0;

  /* ---------- 차도 ---------- */
  for(const link of links){
    if(link.type==='ramp'){ /* 램프도 같은 방식 */ }
    const iv=keepIntervals(link,0);
    if(!iv.length&&link.total>40)console.warn('NOROAD',link.id,link.type,link.total.toFixed(1),JSON.stringify(cutsOf(link).slice(0,6)));
    for(const [a,b] of iv){
      const pts=subPoly(link,a,b);
      RB.add(asphaltM,pts,link.w/2,rodY(link));
    }
  }
  function rodY(link){return Y.road;}

  /* ---------- 교차로 패치 + 보도 코너 링 ---------- */
  for(const L of intersections){
    if(L.elevated&&(L.w1<8||L.w2<8))continue;
    const w=Math.max(L.w1,L.w2);
    const y=Math.max(...(L.roads||[]).map(o=>o.road.y0*(1-o.t)+o.road.y1*o.t),Y.road);
    B.box(asphaltM,L.x,y+.01,L.z,w+2,.06,w+2,Math.atan2(L.d1[0],L.d1[1]));
    const sw=3.0,S=w+2+sw*2;
    const ang=Math.atan2(L.d1[0],L.d1[1]);
    const px=-L.d1[1],pz=L.d1[0];
    // 사각 링(보도) — 네 변
    const h=(S-(w+2))/2;
    for(const s of [-1,1]){
      B.box(sidewalkM,L.x+px*s*(S/2-h/2),Y.sidewalk-.08,L.z+pz*s*(S/2-h/2),S,.16,h,ang);
      B.box(sidewalkM,L.x+L.d1[0]*s*(S/2-h/2),Y.sidewalk-.08,L.z+L.d1[1]*s*(S/2-h/2),S-2*h,.16,h,ang);
    }
  }

  /* ---------- 보도·연석·차선·점자 ---------- */
  for(const link of links){
    if(link.type==='highway'||link.noSidewalk)continue;
    const sw=swOf(link);
    const iv=keepIntervals(link,0.6);
    for(const [a,b] of iv){
      const pts=subPoly(link,a,b);
      for(const s of [-1,1]){
        // 보도 띠: 링크 법선 방향으로 w/2+sw/2
        const off=(link.w/2+sw/2)*s;
        const band=offsetPoly(pts,off);
        RB.add(sidewalkM,mapY(band,Y.sidewalk),sw/2,0,.5);
        // 연석(도로 쪽 경계)
        const curb=offsetPoly(pts,(link.w/2+.14)*s);
        RB.add(curbM,mapY(curb,Y.curb),.16,0,1);
        // 점자블록(보도 안쪽)
        if(link.w>=12){
          const tac=offsetPoly(pts,(link.w/2+sw-.42)*s);
          RB.add(tactileM,mapY(tac,Y.sidewalk+.012),.20,0,1);
        }
      }
    }
    /* 차선 */
    const ang=Math.atan2(link.pts[1][0]-link.pts[0][0],link.pts[1][1]-link.pts[0][1]);
    const lanes=Math.max(2,Math.round(link.w/3.5));
    const li=keepIntervals(link,1.2);
    for(const [a,b] of li){
      const pts=subPoly(link,a,b);
      // 중앙선
      if(link.w>=11){
        for(const s of [-1,1])RB.add(yellowM,mapY(offsetPoly(pts,.19*s),Y.mark),.075,0,1);
      }
      // 차로 경계 점선
      if(link.w>=12&&link.type!=='highway'){
        for(let k=1;k<lanes/2;k++){
          const off=link.w*((k)/lanes);
          for(const s of [-1,1])dashed(offsetPoly(pts,off*s),3.4,5.6,Y.mark,whiteM,.07,RB);
        }
      }
      // 바깥 경계선
      for(const s of [-1,1])RB.add(whiteM,mapY(offsetPoly(pts,(link.w/2-.34)*s),Y.mark),.07,0,1);
      // 중앙버스전용차로 — 청색 실선 + 마름모 + '버스전용'
      if(link.busLane){
        for(const s of [-1,1])RB.add(blueM,mapY(offsetPoly(pts,4.35*s),Y.mark+.004),.10,0,1);
        for(const s of [-1,1])dashed(offsetPoly(pts,3.15*s),2.2,9,Y.mark+.004,blueM,.06,RB);
      }
      // 자전거 띠
      if(link.w>=14&&link.type==='city'&&(link.id%4===0)){
        for(const s of [-1,1])RB.add(greenM,mapY(offsetPoly(pts,(link.w/2-1.5)*s),Y.mark+.002),.75,0,1);
      }
      // 고속도로 갓길 경계
      if(link.type==='highway'){
        for(const s of [-1,1])RB.add(whiteM,mapY(offsetPoly(pts,(link.w/2-2.4)*s),Y.mark),.08,0,1);
      }
    }
  }

  /* ---------- 중앙섬 버스 정류장 ---------- */
  const islandMat=mat(0xc9cec9,{roughness:.9});
  for(const st of medianStops){
    const len=64,ang=Math.atan2(st.dx,st.dz);
    // 섬은 도로 중앙에, 버스는 섬 옆 차로에 정차한다
    const side=st.side||1;
    const ix=st.curbX-(-st.dz)*1.7*side,iz=st.curbZ-st.dx*1.7*side;
    B.box(islandMat,ix,Y.sidewalk-.08,iz,3.6,.16,len,ang);
    for(const s of [-1,1])B.box(curbM,ix+(-st.dz)*1.82*s,Y.curb-.06,iz+st.dx*1.82*s,.12,.12,len,ang);
    for(let t=-len/2+3;t<len/2;t+=6)B.box(tactileM,ix+st.dx*t,Y.sidewalk+.01,iz+st.dz*t,2.4,.02,.5,ang);
  }

  /* ---------- 횡단보도·정지선·화살표 ---------- */
  for(const L of intersections){
    if(L.elevated)continue;
    for(let k=0;k<L.roads.length;k++){
      const rw=L.roads[k].road,ow=k===0?L.w2:L.w1;
      const ux=(rw.b[0]-rw.a[0])/rw.len,uz=(rw.b[1]-rw.a[1])/rw.len;
      const ang=Math.atan2(ux,uz),px=-uz,pz=ux;
      for(const sx of [-1,1]){
        const cd=ow/2+2.6;
        const cx=L.x+ux*cd*sx,cz=L.z+uz*cd*sx;
        // 정지선
        for(const side of [-1,1])B.box(whiteM,cx+ux*sx*1.2+px*side*rw.w/4,Y.cross,cz+uz*sx*1.2+pz*side*rw.w/4,rw.w/2-1.8,.02,.5,ang);
        // 줄무늬
        const n=Math.floor(rw.w/2/1.15);
        for(let i=-n;i<=n;i++)B.box(whiteM,cx+px*i*1.15,Y.cross,cz+pz*i*1.15,.66,.02,3.2,ang);
        // 화살표는 데칼로(아래 flushDecals에서)
        crossArrows.push({x:cx+ux*sx*15,z:cz+uz*sx*15,dx:ux*sx,dz:uz*sx,px,pz});
      }
    }
  }
  return {asphaltM,sidewalkM,curbM,whiteM,yellowM,blueM,redM,greenM,tactileM,poleM,lampM,trunkM,leafM,leafM2,concM,railM,steelM,swOf};
}
const crossArrows=[];

/* ---------- 유틸 ---------- */
function mapY(pts,y){return pts.map(p=>[p[0],p[1],y]);}
export function offsetPoly(pts,off){
  const out=[];
  for(let i=0;i<pts.length;i++){
    const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
    let dx=b[0]-a[0],dz=b[1]-a[1];const len=Math.hypot(dx,dz)||1;dx/=len;dz/=len;
    out.push([pts[i][0]-dz*off,pts[i][1]+dx*off,pts[i][2]]);
  }
  return out;
}
function dashed(pts,on,off,y,m,width,RB){
  let acc=0;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i];
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    let t0=0;
    while(t0<len){
      const phase=(acc+t0)%(on+off);
      const segLen=Math.min(len-t0,on-Math.min(phase,on));
      if(phase<on&&segLen>.3){
        const p0=[a[0]+(b[0]-a[0])*t0/len,a[1]+(b[1]-a[1])*t0/len,y];
        const p1=[a[0]+(b[0]-a[0])*(t0+segLen)/len,a[1]+(b[1]-a[1])*(t0+segLen)/len,y];
        RB.add(m,[p0,p1],width,0,1);
      }
      t0+=Math.max(.25,segLen);
    }
    acc+=len;
  }
}
export {crossArrows};

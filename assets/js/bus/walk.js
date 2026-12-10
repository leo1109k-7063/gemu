import * as T from '../landing/vendor/three.module.min.js';
import {nearestRoad,groundHeight,CITY} from './map.js?v=20261210densefinal';

/* ==========================================================================
   도보 모드 — 1인칭. 인도·횡단보도·건물 실내를 걸어 다닌다.
   충돌은 AABB 목록(건물·시설·실내 벽)으로 처리한다.
   ========================================================================== */
export const EYE=1.66;

export function createWalk(scene,camera){
  const w={
    x:0,z:0,y:0,yaw:0,pitch:0,vx:0,vz:0,speed:0,
    mode:'street',          // street | inside
    inside:null,            // 실내 컨텍스트
    bob:0,run:false
  };
  w.place=(x,z,yaw=0)=>{w.x=x;w.z=z;w.yaw=yaw;w.pitch=0;w.vx=w.vz=0;if(w.mode!=='inside')w.mode='street';};
  return w;
}

/* 원형 플레이어 vs AABB 충돌 해소 */
function resolve(w,r,boxes){
  for(const b of boxes){
    if(b.w<=0||b.d<=0)continue;
    const halfW=b.w/2+r,halfD=b.d/2+r;
    const cx=b.x,cz=b.z;
    if(w.x>cx-halfW&&w.x<cx+halfW&&w.z>cz-halfD&&w.z<cz+halfD){
      const dxl=(w.x)-(cx-halfW),dxr=(cx+halfW)-w.x,dzl=(w.z)-(cz-halfD),dzr=(cz+halfD)-w.z;
      const m=Math.min(dxl,dxr,dzl,dzr);
      if(m===dxl)w.x=cx-halfW;
      else if(m===dxr)w.x=cx+halfW;
      else if(m===dzl)w.z=cz-halfD;
      else w.z=cz+halfD;
    }
  }
}

/* dt 프레임 이동 — input:{f,b,l,r,run} */
export function updateWalk(w,dt,input,colliders,opt={}){
  const acc=input.run?7.4:3.6;
  let fx=0,fz=0;
  if(input.f)fz+=1;if(input.b)fz-=1;if(input.l)fx-=1;if(input.r)fx+=1;
  const len=Math.hypot(fx,fz)||1;
  if(fx||fz){fx/=len;fz/=len;}
  const sin=Math.sin(w.yaw),cos=Math.cos(w.yaw);
  // yaw: 카메라가 -z를 바라보는 기준
  const dx=(fx*cos+fz*sin)*acc,dz=(-fx*sin+fz*cos)*acc;
  w.vx+=(dx-w.vx)*Math.min(1,dt*12);w.vz+=(dz-w.vz)*Math.min(1,dt*12);
  const step=Math.hypot(w.vx,w.vz)*dt;
  w.speed=Math.hypot(w.vx,w.vz);
  const nx=w.x+w.vx*dt,nz=w.z+w.vz*dt;
  w.x=nx;w.z=nz;
  resolve(w,.34,colliders||[]);
  if(opt.clamp!==false){
    w.x=Math.max(CITY.x0+6,Math.min(CITY.x1-6,w.x));
    w.z=Math.max(CITY.z0+6,Math.min(CITY.z1-6,w.z));
  }
  if(w.mode==='street'){
    const r=nearestRoad(w.x,w.z);
    // 차도 위면 낮게, 인도면 살짝 높게
    const onRoad=r&&r.dist<r.w/2;
    const h=groundHeight(w.x,w.z,w.y);
    w.y=h+(onRoad?0.08:0.16);
    w.bob+=step*(onRoad?0:1)*7;
  }
  return step;
}

/* 눈높이 카메라 */
export function walkCamera(w,camera){
  const bobY=w.mode==='street'?Math.sin(w.bob*2)*.035*Math.min(1,w.speed/4):0;
  camera.position.set(w.x+w.vx*.02,w.y+EYE+bobY,w.z+w.vz*.02);
  const cp=Math.cos(w.pitch),sp=Math.sin(w.pitch);
  const tx=w.x+Math.sin(w.yaw)*cp*10,ty=w.y+EYE+bobY+sp*10,tz=w.z+Math.cos(w.yaw)*cp*10;
  camera.lookAt(tx,ty,tz);
}

/* 가장 가까운 출입구 */
export function nearDoor(w,enterables,maxDist=3.4){
  let best=null,bd=maxDist;
  for(const e of enterables){
    if(!e.doorX&&e.doorX!==0)continue;
    const d=Math.hypot(w.x-e.doorX,w.z-e.doorZ);
    if(d<bd){bd=d;best=e;}
  }
  return best;
}

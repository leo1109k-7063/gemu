/* ==========================================================================
   gemu 버스 — 도시 지도 (v6)
   ─ 도시 영역: x -1150 ~ +1350 / z -850 ~ +850
   ─ 레퍼런스
     · 지하철: 대전 1호선처럼 여러 번 꺾이고 굽이치는 노선 (구도심→하천→
       계획지구(시청·정부청사)→외곽)을 1·2·3호선에 재현
     · 골목: 소제동·은행동식 4m 안팎의 좁고 난잡한 골목 미로
       (ㄱ자·ㄷ자·Y자 꺾임, 비정형 교차, 막다른 골목)
     · 직각: 신도시 계획지구 2곳만 정사각 격자로 유지
     · 계룡로변: 완만하게 휘는 주 간선 + 철도 병행 + 제각각 블록·Y자·
       오거리·어긋난 사거리의 불규칙 동네
   ─ 도로는 '링크(폴리라인)' 단위로 깔고, 교차점에서 잘라 그린다.
     (겹침·z-fighting 0건의 근거: 세그먼트는 교차로 안쪽을 비우고,
      교차로는 전용 패치가 덮는다. 골목 4m 폭도 같은 규칙)
   ─ 고속도로는 신호 없는 본선, 교차 도로는 y≈7m 고가, IC는 실제 주행
     가능한 곡선 램프 + 합류/분류 차로
   ========================================================================== */

/* 도로 위계 — 골목 3.8~4.8m / 골목간선 6m / 구도심 9m / 시내 16m / 대로 20m / 간선 24m / 고속 32m */
export const ROAD_W={alley:4.4,alleyW:6.0,lane:7.5,old:9,city:16,avenue:20,trunk:24,highway:32,bridge:24,depot:12,ramp:7.4,service:11};
export const CITY={x0:-1150,x1:1350,z0:-850,z1:850};
export const river={x0:0,x1:250};
export const highway={z:180,from:-1150,to:1350,deckY:7.0};

/* ---------- 기본 수학 ---------- */
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function project(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1e-6,t=Math.min(1,Math.max(0,((x-a[0])*dx+(z-a[1])*dz)/(len*len)));return {x:a[0]+dx*t,z:a[1]+dz*t,t,len,dist:Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t),dx:dx/len,dz:dz/len};}
function catmull(p0,p1,p2,p3,t){
  const f=(a,b,c,d)=>a*(-.5*t*t*t+t*t-.5*t)+b*(1.5*t*t*t-2.5*t*t+1)+c*(-1.5*t*t*t+2*t*t+.5*t)+d*(.5*t*t*t-.5*t*t);
  return [f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])];
}
/* Catmull-Rom 폴리라인 샘플러 (큰 도로의 완만한 곡선) */
export function sampleCurve(pts,step=16){
  if(pts.length<2)return pts.slice();
  const out=[];const P=[pts[0],...pts,pts[pts.length-1]];
  for(let i=1;i<P.length-2;i++){
    const segLen=Math.hypot(P[i+1][0]-P[i][0],P[i+1][1]-P[i][1]);
    const n=Math.max(1,Math.round(segLen/step));
    for(let k=0;k<n;k++)out.push(catmull(P[i-1],P[i],P[i+1],P[i+2],k/n));
  }
  out.push(pts[pts.length-1]);
  return out;
}
/* 골목용 샘플러 — 곡선 보정 없이 꺾인 모서리를 그대로 살린다(ㄱ자·ㄷ자) */
export function sampleSharp(pts,step=7){
  if(pts.length<2)return pts.slice();
  const out=[];
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const n=Math.max(1,Math.round(len/step));
    for(let k=0;k<n;k++)out.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);
  }
  out.push(pts[pts.length-1]);
  return out;
}
/* 결정론적 난수 — 새로고침해도 도시가 같다 */
let _geoSeed=20261210;
const grnd=()=>{_geoSeed=(Math.imul(_geoSeed,1664525)+1013904223)>>>0;return _geoSeed/4294967296;};

/* ==========================================================================
   링크 — 폴리라인 하나가 도로 하나. y 프로파일(고가·램프)을 가질 수 있다.
   ========================================================================== */
export const links=[];
export const roads=[];
let linkSeq=0;
function addLink(pts,w,type,opt={}){
  const id=linkSeq++;
  if(pts.length===2 && ['nw','ne','se'].includes(opt.district) && !opt.name && !opt.busLane && !opt.elev){const [a,b]=pts;const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len>65){const bend=2.2*Math.sin((a[0]+b[0])/280+(a[1]+b[1])/350);pts=[a,[(a[0]+b[0])/2-dz/len*bend,(a[1]+b[1])/2+dx/len*bend],b];opt={...opt,curved:true};}}
  const sampled=opt.preSampled?pts:((opt.sharp||!opt.curved)?sampleSharp(pts,opt.step||12):sampleCurve(pts,opt.step||16));
  const clean=[];
  for(const p of sampled){
    const last=clean[clean.length-1];
    if(!last||Math.hypot(p[0]-last[0],p[1]-last[1])>.5)clean.push([+p[0],+p[1]]);
  }
  if(clean.length<2)clean.push([clean[0][0]+1,clean[0][1]]);
  const acc=[0];
  for(let i=1;i<clean.length;i++)acc.push(acc[i-1]+Math.hypot(clean[i][0]-clean[i-1][0],clean[i][1]-clean[i-1][1]));
  const total=acc[acc.length-1];
  let autoElev=null;
  if(!opt.elev&&type!=='highway'&&!opt.noAutoOverpass){
    /* 고속도로 본선과 같은 높이로 만나는 구간은 자동으로 고가(y=7m)로 넘긴다. */
    let crossD=null;
    for(let i=1;i<clean.length;i++){
      const a=clean[i-1],b=clean[i];
      if((a[1]-highway.z)*(b[1]-highway.z)<=0&&Math.abs(b[1]-a[1])>.01){
        const t=(highway.z-a[1])/(b[1]-a[1]);
        const d=acc[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1])*t;
        if(d>40&&d<total-40){crossD=d;break;}
      }
    }
    if(crossD!=null){
      const a=Math.min(95,Math.max(26,crossD-6)),b=Math.min(95,Math.max(26,total-crossD-6));
      autoElev=[[0,0],[Math.max(0,crossD-a),0],[crossD-32>0?crossD-32:Math.max(3,crossD-14),highway.deckY],
        [crossD+32<total?crossD+32:Math.min(total-3,crossD+14),highway.deckY],[Math.min(total,crossD+b),0],[total,0]];
    }
  }
  /* 가변 차로 — 같은 도로라도 구간마다 폭이 넓어졌다 좁아진다(2~8차로) */
  const wp=[]; // keep a stable carriageway width; no repeated lane-width bulges
  if(opt.name==='간선 101')w=24;
  if(opt.name==='계룡로')w=24;
  const wAt=d=>{
    if(!wp.length)return w;
    if(d<=wp[0][0])return wp[0][1];
    for(let i=1;i<wp.length;i++){
      if(d<=wp[i][0]){
        const t=(d-wp[i-1][0])/Math.max(1e-6,wp[i][0]-wp[i-1][0]);
        return wp[i-1][1]+(wp[i][1]-wp[i-1][1])*t;
      }
    }
    return wp[wp.length-1][1];
  };
  const wAvg=wp.length?(()=>{let sum=0;for(let i=1;i<clean.length;i++){sum+=wAt(acc[i])*Math.hypot(clean[i][0]-clean[i-1][0],clean[i][1]-clean[i-1][1]);}return total>0?sum/total:w;})():w;
  const elev=(opt.elev||autoElev||[[0,0],[total,0]]).slice().sort((a,b)=>a[0]-b[0]);
  const yAt=d=>{
    if(!elev.length)return 0;
    if(d<=elev[0][0])return elev[0][1];
    for(let i=1;i<elev.length;i++){
      if(d<=elev[i][0]){
        const t=(d-elev[i-1][0])/Math.max(1e-6,elev[i][0]-elev[i-1][0]);
        const s=t*t*(3-2*t);
        return elev[i-1][1]+(elev[i][1]-elev[i-1][1])*s;
      }
    }
    return elev[elev.length-1][1];
  };
  const L={id,pts:clean,w:wAvg,type,acc,name:opt.name||'',busLane:!!opt.busLane,noSidewalk:!!opt.noSidewalk,
    bridge:!!opt.bridge,ramp:!!opt.ramp,total,elev:yAt,wAt,lanesAt:d=>Math.max(1,Math.round(wAt(d)/3.6)),
    wpts:wp,segs:[],from:clean[0],to:clean[clean.length-1],district:opt.district||''};
  for(let i=1;i<clean.length;i++){
    const a=clean[i-1],b=clean[i];
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(len<.4)continue;
    const w0=wAt(acc[i-1]),w1=wAt(acc[i]);
    const seg={id:roads.length,a,b,w:(w0+w1)/2,w0,w1,type,link:L,i,len,y0:yAt(acc[i-1]),y1:yAt(acc[i]),cuts:[],busLane:L.busLane,bridge:L.bridge,ramp:L.ramp};
    roads.push(seg);L.segs.push(seg);
  }
  links.push(L);
  return L;
}
const L=(pts,w,type,opt)=>addLink(pts,w,type,opt);
const grid=(cols,rows,w,fn)=>{for(const z of rows)for(let i=1;i<cols.length;i++)fn([cols[i-1],z],[cols[i],z],w);for(const x of cols)for(let i=1;i<rows.length;i++)fn([x,rows[i-1]],[x,rows[i]],w);};
/* 골목 폭 — 3.8~4.8m 사이에서 제각각 */
const alleyW=()=>+(3.8+grnd()*1.0).toFixed(2);

/* ==========================================================================
   1) 서북 신도시 — 계획구역(정사각 격자). 여기만 규칙적이다.
   ========================================================================== */
const nwCols=[-1140,-1055,-970,-885,-800],nwRows=[-820,-735,-650,-565,-485];
grid(nwCols,nwRows,ROAD_W.city,([ax,az],[bx,bz])=>{
  const isAve=(ax===-970&&bx===-970)||(az===-650&&bz===-650);
  L([[ax,az],[bx,bz]],isAve?ROAD_W.avenue:ROAD_W.city,'city',{name:isAve?'신도시 대로':'',district:'nw'});
});
/* 신도시 → 간선 101 연결 */
L([[-970,-485],[-970,-380],[-970,-180]],ROAD_W.avenue,'city',{name:'신도시 간선',busLane:true,district:'nw'});
L([[-1140,-485],[-1140,-420],[-1140,-300]],ROAD_W.city,'city',{district:'nw'});

/* ==========================================================================
   2) 계룡로 — 완만하게 휘는 남북 간선(철도와 나란히). 자동 고가로 고속도로 통과
   ========================================================================== */
const gyPts=[[-450,-850],[-450,-460],[-430,-220],[-430,420],[-450,650],[-450,850]];
const gyW=z=>z<-700?20:z<-360?24:z<-120?28:z<260?32:z<470?24:20;
const gyWpts=(()=>{const out=[];let d=0;out.push([0,gyW(gyPts[0][1])]);
  for(let i=1;i<gyPts.length;i++){d+=Math.hypot(gyPts[i][0]-gyPts[i-1][0],gyPts[i][1]-gyPts[i-1][1]);out.push([d,gyW(gyPts[i][1])]);}
  return out;})();
export const gyeongin=L(gyPts,ROAD_W.trunk,'trunk',{name:'계룡로',busLane:true,step:14,district:'gyeongin',wpts:gyWpts});
const gxAt=z=>{
  for(let i=1;i<gyPts.length;i++){
    if(z<=gyPts[i][1]){
      const t=(z-gyPts[i-1][1])/(gyPts[i][1]-gyPts[i-1][1]);
      return gyPts[i-1][0]+(gyPts[i][0]-gyPts[i-1][0])*t;
    }
  }
  return gyPts[gyPts.length-1][0];
};
export const GYEONGIN={xAt:gxAt,pts:gyPts};

/* 계룡로 양옆 동네 — 제각각 각도로 비틀린 블록, Y자·오거리, 어긋난 사거리 */
const jit=(a)=>(grnd()-.5)*a;
const crossZ=[];
for(let z=-800;z<=410;z+=52+grnd()*40)crossZ.push(z);
export const schoolZones=[];
crossZ.forEach((z0,i)=>{
  if(z0>-232&&z0<-130)return;      // 101 터널 구간은 비운다
  if(z0>-98&&z0<-26)return;        // 중앙대로와 나란히 붙지 않게
  if(z0>126&&z0<232)return;        // 고속도로 고가 구간
  const z=z0+jit(6),x=gxAt(z);
  const w=(i%3===0)?ROAD_W.service:ROAD_W.old;
  // 동서 골목: 서쪽 이면도로 → 계룡로 → 서비스로. 점마다 미묘하게 비틀린다
  const pts=[[x-152+jit(10),z+jit(8)],[x-96+jit(9),z+jit(9)],[x-40+jit(8),z+jit(8)],[x+jit(6),z+jit(6)],[x+22+jit(7),z+jit(7)]];
  L(pts,w,'old',{name:(i%5===1)?'계룡로 이면길':'',step:12,district:'gyeongin'});
  // Y자·사선으로 이웃 블록과 이어지는 좁은 길
  if(i>0&&i%3===1){
    L([[x-96,z+jit(6)],[x-150,z-46+jit(8)],[x-152,z-70]],ROAD_W.alleyW,'alley',{sharp:true,district:'gyeongin'});
  }
  if(i%4===2){
    L([[x-40,z+jit(5)],[x-20,z+40+jit(8)],[x-10,z+56]],ROAD_W.alleyW,'alley',{sharp:true,district:'gyeongin'});
  }
  // 오거리: 서비스로 쪽에서 두 갈래가 한 점으로 모인다
  if(i%6===3){
    L([[x+22,z],[x+44,z-26+jit(6)],[x+58,z-44]],ROAD_W.alley,'alley',{sharp:true,district:'gyeongin'});
    L([[x+22,z],[x+50,z+8],[x+66,z+18]],ROAD_W.alley,'alley',{sharp:true,district:'gyeongin'});
  }
  if(i===2||i===9||i===15)schoolZones.push({x:x-96,z:z,w:14,d:52});
});
/* 이면도로(남북) — 끊긴 구간을 섞어 블록 크기를 제각각으로 */
const gLanes=[{v:-152,w:ROAD_W.service},{v:-96,w:ROAD_W.lane},{v:-40,w:ROAD_W.lane},{v:22,w:ROAD_W.service}];
for(const lane of gLanes){
  const zs=[];
  for(let z=-830;z<=410;z+=46)zs.push([gxAt(z)+lane.v+jit(6),z+jit(5)]);
  for(let i=1;i<zs.length;i++){
    if(zs[i][1]>-232&&zs[i][1]<-130)continue;
    if(zs[i][1]>126&&zs[i][1]<232)continue;
    if(grnd()<.14)continue;             // 블록 크기 변화(끊긴 이면도로)
    const t=grnd();
    const pts=t<.34?[zs[i-1],zs[i]]:[zs[i-1],[(zs[i-1][0]+zs[i][0])/2+jit(7),(zs[i-1][1]+zs[i][1])/2+jit(7)],zs[i]];
    L(pts,lane.w,lane.w>=10?'service':'old',{step:18,district:'gyeongin'});
  }
}
/* 신도시 ↔ 계룡로 연결로 */
L([[-800,-565],[-740,-552],[-680,-560],[-598,-556]],ROAD_W.city,'city',{district:'gyeongin'});

/* ==========================================================================
   3) 중심 대로 — 간선 101(중앙버스전용차로) + 도심 대로
   ========================================================================== */
const trunkX=[-1140,-1055,-970,-885,-800,-726,-620,-520,-450,-330,-150,-55,120,280,420,520,640,760,880,1000,1150,1250,1330];
/* 101 간선 폭 — 서쪽 5차로 → 도심·강변 8차로 → 동쪽 4차로 */
const w101=x=>x<-960?20:x<-560?24:x<300?32:x<700?24:x<1050?20:16;
for(let i=1;i<trunkX.length;i++){
  const a=[trunkX[i-1],-180],b=[trunkX[i],-180];
  const riverSeg=(trunkX[i-1]<280&&trunkX[i]>0);
  const len=Math.abs(b[0]-a[0]);
  L([a,b],w101(a[0]),riverSeg?'bridge':'trunk',{busLane:true,name:'간선 101',bridge:riverSeg,noSidewalk:riverSeg,district:'core',
    wpts:[[0,w101(a[0])],[len*.55,(w101(a[0])+w101(b[0]))/2],[len,w101(b[0])]]});
}
/* 도심 대로 A(z=-60) — 강 동쪽에서 살짝 꺾이고, 동쪽 끝은 백화점 앞에서 멈춘다 */
L([[-650,-60],[620,-60],[960,-110]],ROAD_W.avenue,'city',{name:'중앙대로',district:'core',
  wpts:[[0,16],[190,20],[400,24],[700,24],[900,20],[1150,16],[1290,20],[1530,16]]});
/* 종단 대로 — 강 서쪽 중앙IC길 · 동쪽 중앙로 */
L([[-150,-560],[-150,-420],[-150,-300],[-150,-180],[-150,-60],[-150,70],[-150,180],[-150,290],[-150,420],[-150,540],[-150,640],[-150,780]],ROAD_W.avenue,'city',{name:'중앙IC길',district:'core',
  wpts:[[0,16],[200,20],[300,20],[480,24],[560,24],[700,20],[1000,16],[1340,16]]});
L([[520,-560],[520,-180],[520,70],[520,180],[520,290],[520,780]],ROAD_W.city,'city',{name:'중앙로',district:'core'});
/* 구도심 남북 보조축 */
L([[820,-620],[820,-420],[820,-180],[820,-60]],ROAD_W.city,'city',{district:'core'});
L([[400,-560],[400,-420],[400,-180]],ROAD_W.city,'city',{district:'core'});
L([[400,-60],[400,120]],ROAD_W.city,'city',{district:'core'});

/* ==========================================================================
   4) 강변 간선 — 강을 따라 흐르는 곡선 (강변북로 / 올림픽대로)
   ========================================================================== */
export const riverRoadW=L([[-55,-850],[-55,850]],ROAD_W.trunk,'trunk',{name:'강변북로',district:'core'});
export const riverRoadE=L([[300,-850],[300,850]],ROAD_W.trunk,'trunk',{name:'올림픽대로',district:'core'});

/* ==========================================================================
   5) 서대전·구도심(강 서쪽) — 비스듬히 비틀린 블록과 Y자
   ========================================================================== */
const seLanes=[-290,-232,-96];
for(const x of seLanes){
  const w=x===-96?ROAD_W.city:ROAD_W.city;
  L([[x,150],[x+jit(7),60],[x+jit(6),-60],[x+jit(7),-200],[x+jit(8),-330],[x+jit(7),-450]],w,'city',{district:'seodaejeon'});
}
for(const z of [-330,-260,-420]){
  L([[-300,z+jit(7)],[-232,z+jit(9)],[-96,z+jit(8)],[-36,z+jit(7)]],ROAD_W.old,'old',{district:'seodaejeon'});
}
L([[-290,-260],[-232,-330],[-180,-300],[-96,-330]],ROAD_W.alleyW,'alley',{sharp:true,district:'seodaejeon'});
L([[-232,-200],[-290,-120],[-232,-60]],ROAD_W.alley,'alley',{sharp:true,district:'seodaejeon'});
L([[-96,60],[-160,120],[-96,146]],ROAD_W.alley,'alley',{sharp:true,district:'seodaejeon'});

/* ==========================================================================
   6) 동부 구도심 — 굽은 길·사선·Y자가 얽힌 오래된 동네 (시장·역세권)
   ========================================================================== */
L([[400,-420],[470,-372],[556,-392],[622,-330],[712,-352],[760,-420]],ROAD_W.old,'old',{name:'구도심길',district:'oldtown'});
L([[470,-372],[492,-266],[520,-180]],ROAD_W.old,'old',{district:'oldtown'});
L([[556,-392],[566,-262],[640,-180]],ROAD_W.old,'old',{district:'oldtown'});
L([[622,-330],[566,-262]],ROAD_W.old,'old',{district:'oldtown'});
L([[622,-330],[712,-244],[760,-180]],ROAD_W.old,'old',{district:'oldtown'});
L([[712,-244],[712,-352]],ROAD_W.old,'old',{district:'oldtown'});
L([[492,-266],[566,-262]],ROAD_W.old,'old',{district:'oldtown'});
L([[566,-262],[712,-244]],ROAD_W.old,'old',{district:'oldtown'});
L([[492,-266],[430,-200],[452,-120]],ROAD_W.alleyW,'alley',{sharp:true,district:'oldtown'});
L([[452,-120],[540,-84],[660,-96]],ROAD_W.alleyW,'alley',{sharp:true,district:'oldtown'});
L([[760,-420],[806,-498],[700,-566],[598,-540],[520,-620],[430,-600],[378,-522],[400,-420]],ROAD_W.old,'old',{district:'oldtown'});
L([[712,-352],[788,-300],[796,-244],[800,-186]],ROAD_W.old,'old',{district:'oldtown'});
L([[520,-180],[560,-118],[540,-62]],ROAD_W.old,'old',{district:'oldtown'});
/* 시장 뒤 골목 — 4m 미로의 씨앗 */
L([[470,-372],[462,-300],[500,-250]],ROAD_W.alley,'alley',{sharp:true,district:'oldtown'});
L([[622,-330],[640,-270],[690,-250]],ROAD_W.alley,'alley',{sharp:true,district:'oldtown'});
L([[690,-250],[740,-230],[760,-180]],ROAD_W.alley,'alley',{sharp:true,district:'oldtown'});

/* ==========================================================================
   7) 소제동 골목 미로 — 좁고 난잡한 골목(ㄱ자·ㄷ자·Y자·막다른 골목)
   ========================================================================== */
function alleyMaze({x0,z0,x1,z1,cell=28,seed=1,jitter=5,drop=.18,dmin=3.8,dmax=4.8,district='daerim'}){
  let s=seed>>>0;const r=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  const nx=Math.max(2,Math.round((x1-x0)/cell)),nz=Math.max(2,Math.round((z1-z0)/cell));
  const dx=(x1-x0)/nx,dz=(z1-z0)/nz,nodes=[];
  for(let i=0;i<=nx;i++){
    nodes[i]=[];
    for(let j=0;j<=nz;j++){
      const edge=(i===0||i===nx||j===0||j===nz);
      nodes[i][j]=[x0+i*dx+(edge?0:(r()-.5)*2*jitter),z0+j*dz+(edge?0:(r()-.5)*2*jitter)];
    }
  }
  const bw=()=>+(dmin+r()*(dmax-dmin)).toFixed(2);
  const silk=(a,b)=>{
    const t=r();
    let pts;
    if(t<.34)pts=[a,[b[0],a[1]],b];                        // ㄱ자
    else if(t<.55)pts=[a,[a[0],b[1]],b];                   // ㄴ자(반대)
    else if(t<.72)pts=[a,[(a[0]+b[0])/2+(r()-.5)*7,(a[1]+b[1])/2+(r()-.5)*7],b]; // 살짝 꺾인 길
    else pts=[a,b];
    L(pts,bw(),'alley',{sharp:true,step:6,district});
  };
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
    if(i<nx&&r()>drop)silk(nodes[i][j],nodes[i+1][j]);
    if(j<nz&&r()>drop)silk(nodes[i][j],nodes[i][j+1]);
  }
  /* Y자·비정형 대각 골목 */
  const nd=Math.round((nx+nz)*.7),seenDiag=new Set();
  for(let k=0;k<nd;k++){
    const i=1+Math.floor(r()*(nx-1)),j=1+Math.floor(r()*(nz-1));
    const bi=i+(r()<.5?-1:1),bj=j+(r()<.5?-1:1);
    if(!nodes[bi]||!nodes[bi][bj])continue;
    const dk=Math.min(i*100+j,bi*100+bj)+':'+Math.max(i*100+j,bi*100+bj);
    if(seenDiag.has(dk))continue;seenDiag.add(dk);
    const a=nodes[i][j],b=nodes[bi][bj];
    if(Math.hypot(a[0]-b[0],a[1]-b[1])<12)continue;
    const ca=Math.abs((b[0]-a[0])/(Math.hypot(b[0]-a[0],b[1]-a[1])||1));
    if(ca<.28||ca>.94)continue;
    L([a,[(a[0]+b[0])/2+(r()-.5)*5,(a[1]+b[1])/2+(r()-.5)*5],b],bw(),'alley',{sharp:true,step:6,district});
  }
  /* 막다른 골목 — 한 점에서만 이어지는 짧은 골목 */
  for(let k=0;k<Math.round((nx+nz)*.45);k++){
    const i=1+Math.floor(r()*Math.max(1,nx-1)),j=1+Math.floor(r()*Math.max(1,nz-1));
    const a=nodes[i][j],ang=Math.PI/4+k*Math.PI/2+(r()-.5)*.5,len=13+r()*16;
    L([a,[a[0]+Math.cos(ang)*len,a[1]+Math.sin(ang)*len]],bw(),'alley',{sharp:true,step:6,district});
  }
  return {nodes,nx,nz};
}
/* 소제동 — 계룡로 서쪽, 철도 남쪽의 다닥다닥한 골목 마을 */
const drm=alleyMaze({x0:-660,z0:430,x1:-470,z1:740,cell:24,seed:7717,jitter:5,drop:.10,district:'daerim'});
/* 은행동 — 도심 한복판 상가 골목 */
const myd=alleyMaze({x0:336,z0:-168,x1:504,z1:-84,cell:24,seed:3311,jitter:4,drop:.10,dmin:3.8,dmax:4.6,district:'myeongdong'});
/* 골목 미로 ↔ 큰길 연결(입구) */
L([[-482,468],[-470,470],[gxAt(470)-15,472]],ROAD_W.alleyW,'alley',{sharp:true,district:'daerim'});
L([[-482,612],[-470,610],[gxAt(610)-15,606]],ROAD_W.alleyW,'alley',{sharp:true,district:'daerim'});
L([[-560,430],[-556,410]],ROAD_W.alleyW,'alley',{sharp:true,district:'daerim'});
L([[-660,520],[-690,512]],ROAD_W.alleyW,'alley',{sharp:true,district:'daerim'});
L([[-600,740],[-600,752]],ROAD_W.alleyW,'alley',{sharp:true,district:'daerim'});
L([[504,-120],[520,-118]],ROAD_W.alleyW,'alley',{sharp:true,district:'myeongdong'});
L([[336,-120],[320,-120]],ROAD_W.alleyW,'alley',{sharp:true,district:'myeongdong'});
L([[420,-168],[420,-180]],ROAD_W.alleyW,'alley',{sharp:true,district:'myeongdong'});

/* ==========================================================================
   8) 동남 신도시 — 계획구역(정사각 격자)
   ========================================================================== */
const seCols=[880,970,1060,1150,1240,1330],seRows=[360,450,540,630,720,800];
grid(seCols,seRows,ROAD_W.city,([ax,az],[bx,bz])=>{
  const isAve=(ax===1060&&bx===1060)||(az===540&&bz===540);
  L([[ax,az],[bx,bz]],isAve?ROAD_W.avenue:ROAD_W.city,'city',{district:'se'});
});

/* ==========================================================================
   9) 동북 대학가 — 격자 + 사선 대학로가 X자
   ========================================================================== */
const neCols=[840,950,1060,1170,1280],neRows=[-800,-690,-580,-470];
/* 대학 캠퍼스 자리는 한 블록을 크게 비워 둔다(x=1060 중간 구간 생략) */
grid(neCols,neRows,ROAD_W.city,([ax,az],[bx,bz])=>{
  if(ax===1060&&bx===1060&&az>=-800)return;
  L([[ax,az],[bx,bz]],ROAD_W.city,'city',{district:'ne'});
});
L([[1060,-470],[1060,-180]],ROAD_W.city,'city',{district:'ne'});
L([[840,-470],[945,-690]],ROAD_W.avenue,'city',{name:'대학로',district:'ne'});
L([[1060,-690],[1170,-470]],ROAD_W.city,'city',{district:'ne'});
L([[1280,-470],[1280,-180]],ROAD_W.city,'city',{district:'ne'});
L([[840,-470],[840,-180]],ROAD_W.city,'city',{district:'ne'});
/* 대학가 뒤 골목(원룸촌) — 블록 하나 안쪽 */
alleyMaze({x0:862,z0:-682,x1:938,z1:-488,cell:33,seed:5151,jitter:4,drop:.28,district:'ne'});

/* ==========================================================================
   10) 남부 주거지 · 공항 진입
   ========================================================================== */
const sCols=[-300,-230],sRows=[540,620,700,780];
for(const z of sRows)for(let i=1;i<sCols.length;i++)L([[sCols[i-1],z+jit(5)],[sCols[i],z+jit(5)]],ROAD_W.city,'city',{district:'south'});
for(const x of sCols)for(let i=1;i<sRows.length;i++)L([[x+jit(4),sRows[i-1]],[x+jit(4),sRows[i]]],ROAD_W.city,'city',{district:'south'});
L([[-230,540],[-150,540]],ROAD_W.city,'city',{district:'south'});
L([[-230,700],[-150,700]],ROAD_W.city,'city',{district:'south'});
L([[-230,780],[-150,780]],ROAD_W.city,'city',{district:'south'});
/* 공항로 — 공항 터미널 앞을 지나 계룡로 남단과 이어진다 */
L([[-1140,795],[-980,790],[-860,780],[-740,770],[-660,752],[-540,748],[-470,752],[-448,758]],ROAD_W.avenue,'city',{name:'공항로',district:'airport'});
L([[-985,790],[-985,754],[-1000,730],[-1000,715]],ROAD_W.city,'city',{district:'airport',name:'공항 진입로'});
L([[-1090,795],[-1090,735],[-1060,715],[-1000,715],[-940,715],[-910,735],[-910,784]],12,'city',{district:'airport',name:'터미널 승하차로',noAutoOverpass:true});

/* ==========================================================================
   11) 산자락 우회도로(서쪽) — 완만한 곡선 + 헤어핀
   ========================================================================== */
export const mountainPass=L([[-1140,40],[-1040,130],[-1096,240],[-1010,330],[-1060,420],[-980,480],[-900,500],[-840,540],[-760,520],[-690,510]],ROAD_W.old,'old',{name:'산자락길',district:'mountain'});
L([[-1140,-40],[-1140,40]],ROAD_W.old,'old',{district:'mountain'});
L([[-690,510],[-700,600],[-720,700],[-736,770]],ROAD_W.old,'old',{district:'mountain'});
L([[-840,540],[-820,690],[-800,760]],ROAD_W.old,'old',{district:'mountain'});

/* ==========================================================================
   12) 고속도로 + 입체교차로(IC)
   ========================================================================== */
export const highwayIC=[
  {x:-885,z:highway.z,tag:'서부IC'},
  {x:-150,z:highway.z,tag:'중앙IC'},
  {x:520,z:highway.z,tag:'동부IC'},
  {x:1150,z:highway.z,tag:'동남IC'}
];
L([[-1150,180],...highwayIC.flatMap(i=>[[i.x-175,180],[i.x+(i.x===-150?105:175),180]]),[1350,180]].sort((a,b)=>a[0]-b[0]),ROAD_W.highway,'highway',{name:'경부고속도로',bridge:true,noSidewalk:true,noAutoOverpass:true});
/* 신도시 대로 → 고속도로를 넘어 남부까지 (서부IC) */
L([[-885,-485],[-885,-300],[-885,-100],[-885,70],[-885,180],[-885,290],[-885,420]],ROAD_W.avenue,'city',{name:'신도시대로',noAutoOverpass:true,elev:[[0,0],[555,0],[633,highway.deckY],[697,highway.deckY],[775,0],[905,0]],
  wpts:[[0,20],[520,20],[600,24],[700,24],[780,20],[905,20]]});
/* 동남 신도시 ↔ 도심 고가(동남IC) */
L([[1150,-30],[1150,70],[1150,180],[1150,290],[1150,360]],ROAD_W.avenue,'city',{name:'동남대로',noAutoOverpass:true,elev:[[0,0],[100,0],[180,highway.deckY],[240,highway.deckY],[320,0],[390,0]],
  wpts:[[0,16],[120,16],[160,24],[230,24],[280,20],[390,16]]});
export const overpasses=[
  {x:-885,z:180,w:ROAD_W.avenue,deckY:highway.deckY},
  {x:-412,z:180,w:ROAD_W.trunk,deckY:highway.deckY},
  {x:-150,z:180,w:ROAD_W.avenue,deckY:highway.deckY},
  {x:-55,z:180,w:ROAD_W.trunk,deckY:highway.deckY},
  {x:300,z:180,w:ROAD_W.trunk,deckY:highway.deckY},
  {x:520,z:180,w:ROAD_W.city,deckY:highway.deckY},
  {x:820,z:180,w:ROAD_W.city,deckY:highway.deckY},
  {x:1150,z:180,w:ROAD_W.avenue,deckY:highway.deckY}
];
export const ramps=[];
function diamondRamp(ic){
  const {x}=ic;
  const quad=[{sx:-1,sz:-1},{sx:1,sz:-1},{sx:-1,sz:1},{sx:1,sz:1}];
  for(const q of quad){
    const run=x===-150&&q.sx===1?105:175;
    const pts=[[x+q.sx*run,180],[x+q.sx*run*.8,180+q.sz*12],[x+q.sx*run*.54,180+q.sz*24],[x+q.sx*run*.25,180+q.sz*53],[x,180+q.sz*110]];
    const curvePts=sampleCurve(pts,6);
    const lk=L(curvePts,5.5,'ramp',{preSampled:true,ramp:true,name:`${ic.tag} 램프`,noSidewalk:true,noAutoOverpass:true});
    ramps.push({link:lk,ic,sx:q.sx,sz:q.sz});
  }
}
for(const ic of highwayIC)diamondRamp(ic);
/* 고속도로 진출입 연결로(터미널·물류) */
L([[-1088,120],[-1010,70],[-885,70]],ROAD_W.city,'city',{district:'express'});
L([[1150,290],[1230,290],[1290,236]],ROAD_W.city,'city',{district:'express'});

/* ==========================================================================
   13) 다리 — 강 위 남북 4개
   ========================================================================== */
L([[-58,-560],[120,-560],[298,-560]],ROAD_W.city,'bridge',{bridge:true,noSidewalk:true});
L([[-58,420],[120,420],[298,420]],ROAD_W.city,'bridge',{bridge:true,noSidewalk:true});
L([[-38,-640],[130,-640],[314,-640]],ROAD_W.avenue,'bridge',{bridge:true,noSidewalk:true});
L([[300,640],[-52,640]],ROAD_W.city,'bridge',{bridge:true,noSidewalk:true});
/* 운동장 진입 순환로(서·남측을 감싼다) */
L([[520,300],[600,300],[640,340],[640,400],[600,430],[520,430]],ROAD_W.city,'city',{district:'south'});

/* ==========================================================================
   14) 차고지 · 터널
   ========================================================================== */
export const depot={x:-760,z:-252,w:150,d:112,gate:{x:-736,z:-190},accessRoad:{a:[-736,-180],b:[-736,-196],w:12}};
L([depot.accessRoad.a,depot.accessRoad.b],depot.accessRoad.w,'depot');
export const tunnel={x:-1108,to:-1061,z:-180,halfW:11.4,height:7.2};

/* ==========================================================================
   교차로 검출 — 도로 폭과 무관하게 모든 교차·접합을 잡는다.
   · 넓은 도로(≥8m)가 만나면 신호 교차로, 골목(3.8~4.8m)은 무신호 접합
   · 잘라 그리기 반경은 상대 도로 폭에 맞춘다(작은 골목이 사라지지 않게 상한)
   ========================================================================== */
// New district connections, before intersection indexing.
const expoPath=[[520,420],[600,430],[680,465],[760,500],[880,540],[970,540],[1060,540]];
L(expoPath,ROAD_W.avenue,'city',{name:'엑스포로',sharp:true,district:'se'});
const suburbPath=[[-736,770],[-690,770],[-630,794],[-570,804],[-510,790],[-448,758]];
L(suburbPath,ROAD_W.old,'old',{name:'외삼로',sharp:true,district:'south'});
L([[-690,770],[-680,820],[-620,830]],ROAD_W.lane,'old',{name:'외삼마을길',sharp:true,district:'south'});
L([[-1060,420],[-1110,462],[-1120,515],[-1080,570],[-980,480]],ROAD_W.alleyW,'alley',{name:'대동 산복길',sharp:true,district:'mountain'});
L([[880,450],[830,460],[790,420],[760,380],[700,380]],ROAD_W.old,'old',{name:'대전천로',sharp:true,district:'south'});
L([[1060,-470],[1150,-420],[1240,-350],[1280,-180]],ROAD_W.city,'city',{name:'동서대로',sharp:true,district:'ne'});
// Connected residential infill: preserve parks, campuses, airport, river, IC and railway corridor.
{
 const C=64, buckets=new Map();
 const key=(x,z)=>`${x},${z}`;
 function index(r){for(let i=Math.floor(Math.min(r.a[0],r.b[0])/C);i<=Math.floor(Math.max(r.a[0],r.b[0])/C);i++)for(let j=Math.floor(Math.min(r.a[1],r.b[1])/C);j<=Math.floor(Math.max(r.a[1],r.b[1])/C);j++){const k=key(i,j);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(r);}}
 roads.forEach(index);
 function nearby(x,z,rad){const set=new Set();for(let i=Math.floor((x-rad)/C);i<=Math.floor((x+rad)/C);i++)for(let j=Math.floor((z-rad)/C);j<=Math.floor((z+rad)/C);j++)for(const r of buckets.get(key(i,j))||[])set.add(r);return set;}
 const reserved=[[-700,80,90,75],[420,700,90,70],[930,-300,65,65],[-1075,-525,50,48],[-191,-120,38,38],[700,300,72,72],[-842,-525,52,42],[900,-159,63,54],[1060,-635,100,105],[-1080,660,300,140],[-1090,500,65,65],[-760,-252,90,75]];
 const safe=(x,z)=>x>CITY.x0+12&&x<CITY.x1-12&&z>CITY.z0+12&&z<CITY.z1-12&&(x<-27||x>277)&&Math.abs(z-180)>28&&Math.abs(x-railX(z))>21&&!highwayIC.some(i=>Math.hypot(x-i.x,z-180)<115)&&!reserved.some(([a,b,w,d])=>Math.abs(x-a)<w&&Math.abs(z-b)<d)&&!schoolZones.some(s=>Math.abs(x-s.x)<45&&Math.abs(z-s.z)<45);
 function near(x,z,rad=180){let best=null;for(const r of nearby(x,z,rad)){if(r.type==='highway'||r.ramp||r.bridge||Math.max(Math.abs(r.y0),Math.abs(r.y1))>.5)continue;const a=project(x,z,r.a,r.b);if(a.dist<rad&&(!best||a.dist<best.dist))best={...a,r};}return best;}
 function add(a,b,mid){const pts=sampleCurve([a,mid,b],9);if(pts.some(([x,z])=>!safe(x,z)))return false;for(let i=2;i<pts.length-2;i++){const [x,z]=pts[i];const n=near(x,z,22);if(n&&n.dist<n.r.w/2+4&&Math.hypot(x-a[0],z-a[1])>22&&Math.hypot(x-b[0],z-b[1])>22)return false;}const l=L(pts,6.4,'lane',{preSampled:true,noAutoOverpass:true,district:'infill'});l.segs.forEach(index);return true;}
 // Search both axes for opposing streets. Staggered sampling avoids repetitive square blocks.
 for(const spacing of [82,55,38])for(let z=-810;z<825;z+=spacing)for(let x=-1110;x<1320;x+=spacing){const xx=x+8*Math.sin(z/141+x/290),zz=z+9*Math.cos(x/180-z/240);if(!safe(xx,zz))continue;const n=near(xx,zz,130);if(!n||n.dist<spacing*.36)continue;
  for(const angle of [0,Math.PI/2,.35,Math.PI/2+.35]){const ux=Math.cos(angle),uz=Math.sin(angle);let ends=[];for(const sign of [-1,1]){let found=null;for(let d=12;d<=155;d+=6){const a=xx+ux*d*sign,b=zz+uz*d*sign;if(!safe(a,b))break;const hit=near(a,b,11);if(hit&&hit.dist<9){found=[hit.x,hit.z];break;}}ends.push(found);}if(ends.every(Boolean)&&Math.hypot(ends[0][0]-ends[1][0],ends[0][1]-ends[1][1])>35&&add(ends[0],ends[1],[xx,zz]))break;}
 }
}

export const intersections=[];
{
  const CELL=42,buckets=new Map();
  const put=(r)=>{
    const x0=Math.min(r.a[0],r.b[0]),x1=Math.max(r.a[0],r.b[0]);
    const z0=Math.min(r.a[1],r.b[1]),z1=Math.max(r.a[1],r.b[1]);
    for(let ix=Math.floor((x0-8)/CELL);ix<=Math.floor((x1+8)/CELL);ix++)
      for(let iz=Math.floor((z0-8)/CELL);iz<=Math.floor((z1+8)/CELL);iz++){
        const k=ix+','+iz;let arr=buckets.get(k);if(!arr)buckets.set(k,arr=[]);arr.push(r);
      }
  };
  for(const r of roads)put(r);
  const seen=new Set(),cands=[];
  const segInt=(a,b,c,d)=>{
    const rx=b[0]-a[0],rz=b[1]-a[1],sx=d[0]-c[0],sz=d[1]-c[1];
    const den=rx*sz-rz*sx;if(Math.abs(den)<1e-6)return null;
    const t=((c[0]-a[0])*sz-(c[1]-a[1])*sx)/den,u=((c[0]-a[0])*rz-(c[1]-a[1])*rx)/den;
    if(t<-1e-4||t>1+1e-4||u<-1e-4||u>1+1e-4)return null;
    return {t,u,x:a[0]+rx*t,z:a[1]+rz*t};
  };
  for(const arr of buckets.values()){
    for(let i=0;i<arr.length;i++)for(let j=i+1;j<arr.length;j++){
      const r1=arr[i],r2=arr[j];
      if(r1.link===r2.link)continue;
      if(r1.link.ramp&&r2.link.ramp)continue;
      if(r1.type==='highway'||r2.type==='highway')continue;
      const key=Math.min(r1.id,r2.id)+','+Math.max(r1.id,r2.id);
      if(seen.has(key))continue;seen.add(key);
      if(Math.abs(r1.a[0]-r2.a[0])>90&&Math.abs(r1.a[0]-r2.b[0])>90&&Math.abs(r1.b[0]-r2.a[0])>90&&Math.abs(r1.b[0]-r2.b[0])>90)continue;
      const u1=[(r1.b[0]-r1.a[0])/r1.len,(r1.b[1]-r1.a[1])/r1.len];
      const u2=[(r2.b[0]-r2.a[0])/r2.len,(r2.b[1]-r2.a[1])/r2.len];
      if(Math.abs(u1[0]*u2[0]+u1[1]*u2[1])>.999)continue;
      const hit=segInt(r1.a,r1.b,r2.a,r2.b);if(!hit)continue;
      if(Math.abs((r1.y0+(r1.y1-r1.y0)*hit.t)-(r2.y0+(r2.y1-r2.y0)*hit.u))>1.0)continue;
      cands.push({x:hit.x,z:hit.z,segs:[{r:r1,t:hit.t},{r:r2,t:hit.u}]});
    }
  }
  /* 링크 끝점이 다른 도로 안쪽에 닿는 T자 — 완만한 각도라 교차 검출이 놓친 경우 */
  for(const lk of links){
    if(lk.type==='highway')continue;
    for(const end of [lk.from,lk.to]){
      const ix=Math.floor(end[0]/CELL),iz=Math.floor(end[1]/CELL);
      for(let ax=ix-1;ax<=ix+1;ax++)for(let az=iz-1;az<=iz+1;az++){
        const arr=buckets.get(ax+','+az);if(!arr)continue;
        for(const r of arr){
          if(r.link===lk||r.link.ramp||r.type==='highway')continue;
          const p=project(end[0],end[1],r.a,r.b);
          if(p.dist>Math.min(3.5,r.w/2))continue;
          const er=end===lk.from?lk.segs[0]:lk.segs[lk.segs.length-1],et=end===lk.from?0:1;
          if(Math.abs((er.y0+(er.y1-er.y0)*et)-(r.y0+(r.y1-r.y0)*p.t))>1)continue;
          cands.push({x:p.x,z:p.z,segs:[{r,t:p.t},{r:er,t:et}]});
        }
      }
    }
  }
  /* 6m 안의 후보는 하나의 교차로로 합친다 */
  const groups=[];
  for(const c of cands){
    let g=groups.find(g=>Math.hypot(g.x-c.x,g.z-c.z)<6.5);
    if(!g){g={x:c.x,z:c.z,segSet:new Set()};groups.push(g);}
    for(const s of c.segs)g.segSet.add(s);
  }
  for(const g of groups){
    const byRoad=new Map();
    for(const s of g.segSet){const prev=byRoad.get(s.r.id);if(!prev||Math.abs(s.t-.5)<Math.abs(prev.t-.5))byRoad.set(s.r.id,s);}
    const segs=[...byRoad.values()];
    if(new Set(segs.map(s=>s.r.link)).size<2)continue;
    const maxW=Math.max(...segs.map(s=>s.r.w));
    const wide=segs.filter(s=>s.r.w>=9&&!s.r.link.ramp);
    const light=segs.every(s=>s.r.w>=9&&!s.r.link.ramp)&&new Set(wide.map(s=>s.r.link)).size>=2&&maxW>=16;
    const elevated=segs.some(s=>{const y=s.r.y0+(s.r.y1-s.r.y0)*s.t;return y>1.0;});
    const j={id:'i'+intersections.length,x:+g.x.toFixed(2),z:+g.z.toFixed(2),
      w1:segs[0].r.w,w2:(segs[1]||segs[0]).r.w,
      d1:[(segs[0].r.b[0]-segs[0].r.a[0])/segs[0].r.len,(segs[0].r.b[1]-segs[0].r.a[1])/segs[0].r.len],
      d2:(segs[1]?[(segs[1].r.b[0]-segs[1].r.a[0])/segs[1].r.len,(segs[1].r.b[1]-segs[1].r.a[1])/segs[1].r.len]:[0,1]),
      roads:[],light:light&&!elevated,elevated,cycle:46,green:19,yellow:3,maxW};
    j.axes=[];for(const o of segs.filter(o=>o.r.w>=8)){const r=o.r,u=[(r.b[0]-r.a[0])/r.len,(r.b[1]-r.a[1])/r.len];if(!j.axes.some(v=>Math.abs(v[0]*u[0]+v[1]*u[1])>.94))j.axes.push(u);}
    if(j.axes.length<2)j.light=false;if(j.axes.length>2){j.cycle=j.axes.length*23;}if(j.axes.length)j.d1=j.axes[0];
    j.offset=((((-j.x*.07-j.z*.03)%j.cycle)+j.cycle)%j.cycle);
    for(const s of segs){
      const r=s.r;
      const otherMax=Math.max(...segs.filter(o=>o!==s).map(o=>o.r.w),0);
      const ux=(r.b[0]-r.a[0])/r.len,uz=(r.b[1]-r.a[1])/r.len;
      let rad=otherMax/2+3;
      for(const o of segs){if(o.r.link===r.link)continue;const v=o.r, vx=(v.b[0]-v.a[0])/v.len,vz=(v.b[1]-v.a[1])/v.len;const sin=Math.abs(ux*vz-uz*vx);if(sin>.12)rad=Math.max(rad,Math.min(48,(v.w/2+r.w/2*Math.abs(ux*vx+uz*vz))/sin+2));}
      j.radius=Math.max(j.radius||0,rad);
      rad=Math.min(rad,r.link.total);
      r.cuts.push({t:s.t,r:Math.max(0.6,rad),j});
      (r.xs||(r.xs=[])).push({L:j,t:s.t});
      j.roads.push({road:r,t:s.t});
    }
    intersections.push(j);
  }
  for(const r of roads)if(r.xs)r.xs.sort((a,b)=>a.t-b.t);
}

// Single cross-section definition for paint and NPC lanes.
export function lanesPerDirection(r){return r.type==='highway'?Math.max(1,Math.floor((r.w/2-2.0)/3.25)):Math.max(1,Math.floor(r.w/6.4));}
export function laneWidth(r){return (r.w/2-(r.type==='highway'?2.0:0))/lanesPerDirection(r);}
export function signalLegs(j){
 if(j.legs)return j.legs;
 const out=[];
 for(const {road:r} of j.roads){const ux=(r.b[0]-r.a[0])/r.len,uz=(r.b[1]-r.a[1])/r.len;
  for(const sign of [-1,1]){const dx=ux*sign,dz=uz*sign;
   const reach=Math.max(j.radius||0,j.maxW/2)+3;
   const x=j.x+dx*reach,z=j.z+dz*reach;
   const n=nearestRoad(x,z);if(!n||(n.link!==r.link&&(!r.link.name||n.link.name!==r.link.name))||n.dist>1.8)continue;
   if(out.some(l=>l.dx*dx+l.dz*dz>.96))continue;
   out.push({dx,dz,w:r.w,r,reach});
  }
 }
 return out;
}

/* ==========================================================================
   높이 조회 — 고가·램프 위 차량/보행자 y
   ========================================================================== */
const elevatedSegs=()=>roads.filter(r=>r.y0>.15||r.y1>.15);
let _elevCache=null;
export function groundHeight(x,z,hint=0){
  if(!_elevCache)_elevCache=elevatedSegs();
  let cands=[];
  for(const r of _elevCache){
    const p=project(x,z,r.a,r.b);
    if(p.dist<r.w/2+2.2&&Math.abs(p.x-x)<r.len) cands.push({h:r.y0+(r.y1-r.y0)*p.t,d:p.dist});
  }
  if(!cands.length)return 0;
  if(hint<1.0&&cands.every(c=>c.h>2.0)){for(const r of roads){if(Math.max(r.y0,r.y1)>1.0)continue;const p=project(x,z,r.a,r.b);if(p.dist<r.w/2){cands.push({h:0,d:p.dist});break;}}}
  cands.sort((a,b)=>Math.abs(a.h-hint)-Math.abs(b.h-hint)||a.d-b.d);
  return cands[0].h;
}

/* ==========================================================================
   노선(버스) — 폴리라인 경로 위 정류장
   ========================================================================== */
export const placeInfo={
  apartment:{label:'아파트 1단지',kind:'주거지'},
  company:{label:'회사·시청',kind:'업무지구'},
  market:{label:'시장',kind:'시장'},
  school:{label:'학교',kind:'학교'},
  university:{label:'대학교',kind:'대학교'},
  mountain:{label:'산길',kind:'산길'},
  terminal:{label:'차고지·터미널',kind:'터미널'}
};
let nearIndex=null;const NC=64;
export function nearestRoad(x,z){if(!nearIndex){nearIndex=new Map();for(const r of roads){for(let i=Math.floor(Math.min(r.a[0],r.b[0])/NC);i<=Math.floor(Math.max(r.a[0],r.b[0])/NC);i++)for(let j=Math.floor(Math.min(r.a[1],r.b[1])/NC);j<=Math.floor(Math.max(r.a[1],r.b[1])/NC);j++){const k=i+','+j;if(!nearIndex.has(k))nearIndex.set(k,[]);nearIndex.get(k).push(r);}}}let best=null;const seen=new Set(),ix=Math.floor(x/NC),iz=Math.floor(z/NC);for(let k=0;k<50;k++){for(let i=ix-k;i<=ix+k;i++)for(let j=iz-k;j<=iz+k;j++){if(k&&Math.max(Math.abs(i-ix),Math.abs(j-iz))!==k)continue;for(const r of nearIndex.get(i+','+j)||[]){if(seen.has(r))continue;seen.add(r);const p=project(x,z,r.a,r.b),edge=p.dist-r.w/2;if(!best||edge<best.edge)best={...p,...r,edge};}}if(best&&best.edge+50<k*NC)break;}return best;}
export const nearestRoads=(x,z,n=3)=>roads.map(r=>{const p=project(x,z,r.a,r.b);return {r,p,edge:p.dist-r.w/2};}).sort((a,b)=>a.edge-b.edge).slice(0,n);

function makeRoute(id,no,name,color,pts,stopDefs,desc,opt={}){
  const path=opt.curved?sampleCurve(pts,opt.step||18):pts.map(p=>[+p[0],+p[1]]);
  const segs=[];let total=0;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    segs.push({a,b,len,start:total,dx:(b[0]-a[0])/len,dz:(b[1]-a[1])/len});total+=len;
  }
  const pAt=d=>{
    const sg=segs.find(v=>d<=v.start+v.len)||segs[segs.length-1];
    const t=clamp((d-sg.start)/sg.len,0,1);
    return {x:sg.a[0]+sg.dx*sg.len*t,z:sg.a[1]+sg.dz*sg.len*t,dx:sg.dx,dz:sg.dz,roadWidth:(()=>{const r=nearestRoad(sg.a[0]+sg.dx*sg.len*t,sg.a[1]+sg.dz*sg.len*t);return r?r.w:16;})()};
  };
  const stops=stopDefs.map((def,i)=>{
    const [sName,rawD,place='terminal',opts={}]=def;
    const d=clamp(rawD,0,total), lo=i?Math.max(0,(clamp(stopDefs[i-1][1],0,total)+d)/2):0, hi=i+1<stopDefs.length?Math.min(total,(d+clamp(stopDefs[i+1][1],0,total))/2):total;
    /* 중앙버스전용차로 정류장 — 정의된 중앙섬 승강장 자리를 그대로 쓴다(중앙차로 5.3m·버스 2.15m) */
    if(opts.median){
      const pos=pAt(d),rx=-pos.dz,rz=pos.dx;
      return {name:sName,place,median:true,d,side:1,at:d,x:pos.x+rx*2.15,z:pos.z+rz*2.15,curbX:pos.x+rx*5.3,curbZ:pos.z+rz*5.3,
        dx:pos.dx,dz:pos.dz,sw:8,roadId:null,terminal:i===stopDefs.length-1,routeId:id};
    }
    let best=null;
    for(let delta=0;delta<=Math.max(d-lo,hi-d)+4;delta+=4)for(const sign of delta?[-1,1]:[1]){
      const at=clamp(d+delta*sign,lo,hi),pos=pAt(at);
      for(const r of roads){
        if(r.w<6||r.link.noSidewalk||r.link.ramp||r.type==='highway'||r.type==='bridge'||Math.max(r.y0,r.y1)>.3)continue;
        if(Math.abs(r.a[0]-pos.x)>r.len+45||Math.abs(r.a[1]-pos.z)>r.len+45)continue;
        const q=project(pos.x,pos.z,r.a,r.b), dot=q.dx*pos.dx+q.dz*pos.dz;
        if(q.dist>35||Math.abs(dot)<.85)continue;
        const dx=q.dx*Math.sign(dot),dz=q.dz*Math.sign(dot),rx=-dz,rz=dx,sw=r.w<8.2?1.2:3;
        const off=r.w/2+sw/2, cx=q.x+rx*off,cz=q.z+rz*off;
        if(cx>river.x0-3&&cx<river.x1+3||Math.abs(cx-railX(cz))<15)continue;
        const along=r.link.acc[r.i-1]+q.t*r.len;
        if(r.link.segs.some(seg=>seg.cuts.some(c=>!c.j.elevated&&Math.abs(r.link.acc[seg.i-1]+c.t*seg.len-along)<c.r+6)))continue;
        if(intersections.some(j=>!j.elevated&&Math.hypot(j.x-q.x,j.z-q.z)<10))continue;
        if([-3,0,3].some(k=>{const n=nearestRoad(cx+dx*k,cz+dz*k);return n.edge<.25||n.edge>sw+.4;}))continue;
        const score=delta+q.dist*3;
        if(!best||score<best.score)best={score,at,x:q.x+rx*(r.w/2-1.65),z:q.z+rz*(r.w/2-1.65),curbX:cx,curbZ:cz,dx,dz,sw,roadId:r.id};
      }
      if(best&&best.score<=delta)break;
    }
    if(!best){const pos=pAt(d),r=nearestRoad(pos.x,pos.z),q=project(pos.x,pos.z,r.a,r.b),sign=Math.sign(q.dx*pos.dx+q.dz*pos.dz)||1,dx=q.dx*sign,dz=q.dz*sign,sw=r.w<8.2?1.2:3;best={at:d,x:q.x-dz*(r.w/2-1.65),z:q.z+dx*(r.w/2-1.65),curbX:q.x-dz*(r.w/2+sw/2),curbZ:q.z+dx*(r.w/2+sw/2),dx,dz,sw,roadId:r.id,unverified:true};}
    return {...best,name:sName,place,median:false,d:best.at,side:1,terminal:i===stopDefs.length-1,routeId:id};
  });
  return {id,no,name,color,path,pts,segs,total,stops,desc};
}
const R=[];
/* 간선 101 — 중앙버스전용차로. 정류장은 중앙섬 승강장 */
R.push(makeRoute('trunk','101','간선버스',0x1e65bb,[[-790,-180],[1330,-180]],[
  ['서부 차고지',44,'terminal',{side:-1}],
  ['계룡로 아파트',300,'apartment',{median:true}],
  ['중앙시장',640,'market',{median:true}],
  ['서대전네거리',740,'company',{median:true}],
  ['회사·시청광장',1160,'company',{median:true}],
  ['대학교',1420,'university',{median:true}],
  ['동부역',1670,'company',{median:true}],
  ['동남신도시 입구',1930,'company',{median:true}],
  ['동부 종점',2080,'terminal',{median:true}]
],'약 2.1 km · 9개 정류장 · 중앙버스전용차로·시청·동부역·신도시'));
/* 마을 03 — 구도심 골목 */
R.push(makeRoute('village','마을 03','마을버스',0x24854d,[[400,-420],[470,-372],[492,-266],[566,-262],[622,-330],[712,-244],[760,-180],[640,-180],[640,-60]],[
  ['구도심 입구',40,'terminal'],
  ['한빛아파트',190,'apartment'],
  ['학교(초·중·고)',300,'school'],
  ['구시장',420,'market'],
  ['산길 앞',520,'mountain'],
  ['마을 종점',690,'terminal']
],'약 0.8 km · 6개 정류장 · 구도심의 좁고 굽은 골목'));
/* 고속 9001 — 고속터미널·IC 램프·고속도로 */
const wRamp=ramps.find(v=>v.ic.tag==='서부IC'&&v.sx===-1&&v.sz===-1).link;
const eRamp=ramps.find(v=>v.ic.tag==='동남IC'&&v.sx===1&&v.sz===1).link;
const exprPts=[[-1088,120],[-1010,70],...wRamp.pts.slice().reverse(),[-20,180],[272,180],...eRamp.pts,[1230,290],[1290,236]];
const exprLen=exprPts.reduce((t,p,i)=>i?t+Math.hypot(p[0]-exprPts[i-1][0],p[1]-exprPts[i-1][1]):0,0);
R.push(makeRoute('express','9001','고속버스',0xbb394b,exprPts,[
  ['서부 고속터미널',70,'terminal'],
  ['중앙 나들목',Math.round(exprLen*.44),'mountain'],
  ['동부 고속터미널',Math.round(exprLen-70),'terminal']
],'약 2.6 km · 3개 정류장 · 터미널 승차홈·IC 램프·경부고속도로 8차로'));
/* 순환 01 — 도심 한 바퀴(중앙대로·중앙로·간선101·강변북로) */
R.push(makeRoute('loop','01','순환버스',0x0e8f86,[[-50,-62],[60,-56],[220,-64],[330,-58],[430,-66],[512,-74],[524,-100],[520,-180],[380,-180],[200,-180],[60,-180],[-38,-186],[-36,-150],[-54,-110],[-40,-78],[-50,-62]],[
  ['서대전',60,'market'],
  ['중앙시장',300,'market'],
  ['동부시장',560,'company'],
  ['문화의 거리',800,'company'],
  ['순환 종점',1240,'terminal']
],'약 1.3 km · 5개 정류장 · 도심을 한 바퀴 도는 순환'));
/* 지선 5511 — 신도시 주거·학교·시장 */
R.push(makeRoute('branch','5511','지선버스',0x7a4fbf,[[-970,-820],[-970,-650],[-885,-650],[-885,-565],[-800,-565],[-800,-735],[-1055,-735],[-1055,-565],[-1140,-565],[-1140,-650],[-970,-650]],[
  ['신도시 센터',90,'company'],
  ['신도시 아파트',265,'apartment'],
  ['아파트 1단지',450,'apartment'],
  ['푸른초등학교',640,'school'],
  ['새솔시장',820,'market'],
  ['새솔아파트',940,'apartment'],
  ['한빛고등학교',1180,'school'],
  ['북문시장',1330,'market']
],'약 1.4 km · 8개 정류장 · 서부 신도시·주거단지·학교·시장을 잇는 지선'));
/* 심야 N62 — 강을 두 번 건너는 순환 */
R.push(makeRoute('night','N62','심야버스',0x2b3b8f,[[-58,-60],[-58,-180],[120,-180],[298,-180],[298,-60],[520,-60],[520,420],[298,420],[120,420],[-58,420],[-58,240],[-58,-60]],[
  ['중앙시장',260,'market'],
  ['강변역',700,'company'],
  ['동부역',1180,'company'],
  ['야시장',1720,'market'],
  ['시청광장',2060,'company']
],'약 2.2 km · 5개 정류장 · 강을 두 번 건너는 야간 거점 순환'));
R.push(makeRoute('expo','705','엑스포 간선',0x2374c6,expoPath,[['한빛종합운동장',35,'company'],['엑스포공원',160,'company'],['도안신도시',300,'apartment'],['도안중앙',520,'terminal']],'엑스포로 · 운동장 · 도안신도시'));
R.push(makeRoute('suburb','외곽 21','외곽 마을',0x39864b,suburbPath,[['외삼마을',20,'terminal'],['외삼리 입구',105,'mountain'],['공항 배후마을',195,'apartment'],['계룡로 남단',285,'terminal']],'외삼로 · 교외 주택 · 공항 배후마을'));
export const routes={};for(const r of R)routes[r.id]=r;
for(const j of intersections)if(j.light){j.legs=signalLegs(j);if(j.legs.length<3)j.light=false;}

export function routePosition(r,d){
  const s=r.segs.find(v=>d<=v.start+v.len)||r.segs.at(-1),t=clamp((d-s.start)/s.len,0,1);
  return {x:s.a[0]+s.dx*s.len*t,z:s.a[1]+s.dz*s.len*t,dx:s.dx,dz:s.dz};
}
export function routeProject(r,x,z,near=0){
  let best;
  for(const s of r.segs){
    const p=project(x,z,s.a,s.b),at=s.start+p.t*s.len;
    const weight=p.dist+Math.min(60,Math.abs(at-near)*.06);
    if(!best||weight<best.weight)best={...p,at,weight};
  }
  return best;
}
export const medianLane={z:-180,width:0,segments:[]};
export const stopLineOffset=11.2;
export const toll={x:-640,z:180};
export const medianStops=routes.trunk.stops.filter(s=>s.median);

/* ==========================================================================
   철도 — 지상 복선. 도시를 세로로 관통(계룡로와 나란히).
   ========================================================================== */
export const rail={x:-330,from:-820,to:820,stationZ:-244,
  dip:{from:140,to:220,y:-2.4},viaduct:{from:-820,to:-620,y:6.2},tunnel:{from:690,to:820}};
// Smooth railway alignment; fixed station, crossing and tunnel approaches.
export function railX(z){
  const knots=[[-820,-365],[-690,-365],[-560,-350],[-400,-330],[-310,-330],[-125,-330],[0,-355],[120,-350],[220,-330],[310,-315],[385,-330],[455,-330],[560,-305],[650,-330],[820,-330]];
  for(let i=1;i<knots.length;i++)if(z<=knots[i][0]){const [a,x]=knots[i-1],[b,y]=knots[i];const t=clamp((z-a)/(b-a),0,1);return x+(y-x)*t*t*(3-2*t);}
  return -330;
}
export function railPose(z,off=0){const dx=(railX(z+.5)-railX(z-.5));const yaw=Math.atan2(dx,1);return {x:railX(z)+off*Math.cos(yaw),z:z-off*Math.sin(yaw),yaw,y:railDipY(z)};}

export const railDipY=z=>{
  const d=rail.dip;if(z>=d.from&&z<=d.to){const m=(d.from+d.to)/2,h=(d.to-d.from)/2,t=Math.abs(z-m)/h;return d.y*(1-t*t);}
  const v=rail.viaduct;if(z>=v.from&&z<=v.to){const a=Math.max(0,Math.min(1,(z-v.from)/40)),b=Math.max(0,Math.min(1,(v.to-z)/40));return v.y*Math.min(a,b);}
  return 0;
};
export const railCrossings=[{z:-180},{z:420}];

/* ==========================================================================
   지하철 — 대전 1호선처럼 여러 번 꺾이는 노선. 역은 도시 거점에 붙인다.
   · L1: 구도심(동부역·중앙로) → 한빛역 → 서대전(남쪽으로 꺾임) →
        계룡로변 → 서북 신도시(시청·정부청사) → 유성온천·반석
   · L2: 도심 순환(강을 두 번 건너고 네 번 꺾인다)
   · L3: 서→동을 사선으로 가로지르는 지그재그
   ========================================================================== */
export const landmarks=[
  {kind:'tower',name:'한빛탑',x:-191,z:-120,w:46,d:46,icon:'🏙',night:'led',door:{x:-191,z:-94}},
  {kind:'stadium',name:'한빛종합운동장',x:700,z:300,w:100,d:100,icon:'🏟',night:'flood',door:{x:700,z:352}},
  {kind:'cityhall',name:'시청사 시계탑',x:-842,z:-525,w:72,d:54,icon:'🏛',night:'clock',door:{x:-842,z:-490}},
  {kind:'mall',name:'센트럴 백화점',x:900,z:-159,w:92,d:74,icon:'🏬',night:'led',door:{x:900,z:-112}},
  {kind:'bridge',name:'갑천 사장교 주탑',x:120,z:-180,w:100,d:34,icon:'🌉',night:'cable'},
  {kind:'observatory',name:'북악 전망타워',x:-1090,z:500,w:60,d:60,icon:'🗼',night:'beacon',door:{x:-1090,z:530}},
  {kind:'university',name:'한빛대학교 본관',x:1060,z:-635,w:96,d:70,icon:'🎓',night:'clock',door:{x:1060,z:-599}},
  {kind:'airport',name:'서남 국제공항',x:-1000,z:660,w:150,d:120,icon:'✈',night:'led',door:{x:-1000,z:698}}
];

/* 역 자리 — 도로·철도·랜드마크를 피해 출입구 위치를 미리 정한다 */
function clearance(x,z){
  const r=nearestRoad(x,z);
  let c=r?r.dist-r.w/2:1e9;
  const railC=Math.abs(x-railX(z));
  if(Math.abs(z)>rail.tunnel.from-10&&Math.abs(z)<rail.tunnel.to+10)c=Math.min(c,railC-16);
  else if(railC<16)c=Math.min(c,railC-16);
  for(const l of landmarks){
    const dx=Math.max(0,Math.abs(x-l.x)-l.w/2-8),dz=Math.max(0,Math.abs(z-l.z)-l.d/2-8);
    c=Math.min(c,Math.hypot(dx,dz));
  }
  return c;
}
function pickEntrance(st){
  let best=null;
  for(const rr of [15,19,23,27,35,45,60])for(let k=0;k<28;k++){
    const a=k/28*Math.PI*2,ex=st.x+Math.cos(a)*rr,ez=st.z+Math.sin(a)*rr;
    if(ex>river.x0-12&&ex<river.x1+12)continue;
    if(ex<CITY.x0+16||ex>CITY.x1-16||ez<CITY.z0+16||ez>CITY.z1-16)continue;
    const sc=Math.min(clearance(ex,ez),28)-Math.abs(rr-20)*.08;
    if(!best||sc>best.sc)best={x:+ex.toFixed(1),z:+ez.toFixed(1),sc};
  }
  return best||{x:st.x<125?Math.min(st.x,-20):Math.max(st.x,270),z:st.z+18};
}

export const metroLines=[

  {id:'L1',no:'1',name:'1호선 판암선',color:0x0052a4,
   path:[[1300,-10],[1180,-40],[1040,-70],[900,-102],[790,-126],[660,-150],[560,-136],[452,-108],[350,-96],[240,-112],[120,-150],[30,-200],[-330,-244],[-408,-160],[-420,-60],[-470,10],[-520,-60],[-560,-170],[-610,-280],[-670,-370],[-730,-440],[-800,-470],[-860,-520],[-930,-585],[-1000,-655],[-1060,-715],[-1100,-775]],
   stations:[[1272,-10,'판암역','yard'],[1090,-60,'신흥역'],[920,-96,'대동역'],[790,-126,'동부역'],[660,-150,'중앙로역'],[500,-118,'중구청역'],[350,-96,'강변역'],[-100,-218,'오룡역'],[-330,-244,'한빛역'],[-420,-60,'서대전역'],[-520,-60,'용문역'],[-610,-280,'청파역'],[-800,-470,'시청역','cut'],[-930,-585,'정부청사역','cut'],[-1000,-655,'유성온천역'],[-1100,-775,'반석역']]},
  {id:'L2',no:'2',name:'2호선 한빛순환선',color:0x00a84d,
   path:[[-330,-244],[-260,-320],[-100,-360],[60,-350],[220,-330],[380,-372],[520,-330],[650,-250],[720,-140],[700,-60],[640,20],[560,90],[470,140],[300,150],[150,190],[0,220],[-150,260],[-300,300],[-420,240],[-470,140],[-480,20],[-450,-100],[-400,-200],[-330,-244]],
   stations:[[-330,-244,'한빛역'],[-100,-360,'충무로역'],[380,-372,'중앙시장역'],[650,-250,'동부시장역'],[700,-60,'성수역','elev'],[560,90,'강변시장역'],[300,150,'대학역'],[-150,260,'남문역'],[-300,300,'문화의거리역'],[-470,140,'서부시장역']]},
  {id:'L3',no:'3',name:'3호선 강변선',color:0xef7c1c,
   path:[[-1140,-120],[-1040,-70],[-930,-40],[-830,-60],[-720,-120],[-620,-190],[-520,-160],[-430,-90],[-350,-40],[-250,-120],[-150,-60],[-40,-20],[60,-70],[160,-30],[260,-90],[350,-30],[450,30],[540,-40],[640,-120],[740,-20],[830,80],[930,180],[1030,270],[1130,340],[1230,400],[1300,430]],
   stations:[[-1140,-120,'서부공원역'],[-930,-40,'과학관역'],[-720,-120,'신도시남역'],[-520,-160,'계룡로역'],[-350,-40,'도마역'],[-250,-120,'가수원역'],[-40,-20,'강변북역'],[350,-30,'갑천시장역'],[450,30,'중구청앞역'],[540,-40,'백화점역'],[740,-20,'센트럴역'],[930,180,'갑천역'],[1130,340,'동남신도시역']]},
  {id:'L4',no:'4',name:'4호선 엑스포선',color:0x8e51a5,path:[[-330,-244],[-150,-180],[120,-180],[350,-96],[520,120],[520,420],[760,500],[1060,540],[1240,720]],stations:[[-330,-244,'한빛역'],[-150,-180,'서대전네거리'],[350,-96,'강변역'],[520,120,'시청남역'],[520,420,'엑스포역','elev'],[760,500,'도안역','elev'],[1060,540,'도안중앙역','elev'],[1240,720,'외곽차량기지','yard']]}
];
/* 역 좌표를 경로 위로 붙이고(거점 위치 유지), 출입구 자리를 미리 계산 */
for(const ln of metroLines){
  ln.curved=sampleCurve(ln.path,12);
  ln.segs=[];let total=0;
  for(let i=1;i<ln.curved.length;i++){
    const a=ln.curved[i-1],b=ln.curved[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(len<.5)continue;
    ln.segs.push({a,b,len,start:total});total+=len;
  }
  ln.total=total;
  ln.path=ln.curved;
  ln.stations=ln.stations.map((def,i)=>{
    const [x,z,name,type]=def;
    /* 거점 좌표를 경로에 투영해 진행거리 d를 잡는다 */
    let best=null;
    for(const sg of ln.segs){
      const p=project(x,z,sg.a,sg.b),d=sg.start+p.t*sg.len;
      if(p.x>river.x0-35&&p.x<river.x1+35)continue;
      const w=p.dist+(i===0?0:Math.abs(d-ln.total*(i/(ln.stations.length-1)))*.02);
      if(!best||w<best.w)best={w,d,p,sg};
    }
    const t=best.p.t,sg=best.sg;
    return {name,x:+(sg.a[0]+(sg.b[0]-sg.a[0])*t).toFixed(1),z:+(sg.a[1]+(sg.b[1]-sg.a[1])*t).toFixed(1),d:best.d,
      type:'under',lineId:ln.id,lineName:ln.name,lineNo:ln.no,color:ln.color,
      ux:(sg.b[0]-sg.a[0])/sg.len,uz:(sg.b[1]-sg.a[1])/sg.len};
  });
  for(const st of ln.stations){
    const e=pickEntrance(st);st.ex=e.x;st.ez=e.z;
  }
}
for(const line of metroLines)for(const st of line.stations){
  st.transfer=metroLines.filter(o=>o!==line&&o.stations.some(t=>t.name===st.name&&Math.hypot(t.x-st.x,t.z-st.z)<80)).map(o=>o.id);
}
export const subwayLines=metroLines.flatMap(Ln=>Ln.stations.map(st=>({name:st.name,line:Ln.name,lineNo:Ln.no,color:Ln.color,x:st.x,z:st.z,type:st.type})));
export const metroStation=(metroLines[0].stations.find(s=>s.name==='한빛역'))||metroLines[0].stations[1];

/* ==========================================================================
   특수구역
   ========================================================================== */
export const parkZones=[
  {x:-700,z:80,w:150,d:120,name:'시민공원'},
  {x:420,z:700,w:150,d:110,name:'강변공원'},
  {x:930,z:-300,w:110,d:110,name:'대학공원'},
  {x:-1075,z:-525,w:80,d:76,name:'신도시 근린공원'}
];

// Shared zoning for buildings, forest and map preview.
export const openLots=[{x:-900,z:290,w:70,d:55},{x:850,z:650,w:92,d:72},{x:1120,z:-650,w:80,d:65}];
export function mountainMask(x,z,pad=0){return Math.hypot((x+1090)/(220+pad),(z-500)/(245+pad))<1;}
export function mountainHeight(x,z){const r=Math.hypot((x+1090)/220,(z-500)/245);if(r>=1)return 0;const f=Math.max(0,1-r*r);const base=33*Math.pow(f,1.65)+4*Math.sin((x+1090)*.032)*Math.sin((z-500)*.023)*f;return Math.max(0,base);}
export function landZone(x,z,pad=0){if(mountainMask(x,z,pad))return 'forest';if(openLots.some(p=>Math.abs(x-p.x)<p.w/2+pad&&Math.abs(z-p.z)<p.d/2+pad))return 'vacant';if(z>740||x>1180||x< -1050)return 'suburb';return 'city';}

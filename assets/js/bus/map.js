/* ==========================================================================
   gemu 버스 — 도시 지도 (3배 확대판)
   ─ 도시 영역: x -1150 ~ +1350 / z -850 ~ +850 (면적 약 3배)
   ─ 서부 신도시·동남 신도시는 계획도시 격자, 구도심·강변·산자락은 곡선·사선
   ─ 고속도로는 맵 끝에서 끝까지 8차로 + IC 4곳
   ========================================================================== */
export const roads=[];
/* 도로 위계 — 골목 2차로 / 시내 4차로 / 대로 6차로 / 간선 8차로 / 고속 8차로+갓길 */
export const ROAD_W={alley:7,old:9,city:16,avenue:20,trunk:24,highway:32,bridge:24,depot:12};
export const CITY={x0:-1150,x1:1350,z0:-850,z1:850};
export const river={x0:0,x1:250};
export const highway={z:180,from:-1150,to:1350};

const add=(a,b,w=ROAD_W.city,type='city')=>{const r={id:roads.length,a:[+a[0],+a[1]],b:[+b[0],+b[1]],w,type};roads.push(r);return r;};
const poly=(pts,w,type)=>{for(let i=1;i<pts.length;i++)add(pts[i-1],pts[i],w,type);};
const lerpP=(p0,p1,p2,p3,t)=>{
  const f=(a,b,c,d)=>a*(-.5*t*t*t+t*t-.5*t)+b*(1.5*t*t*t-2.5*t*t+1)+c*(-1.5*t*t*t+2*t*t+.5*t)+d*(.5*t*t*t-.5*t*t);
  return [f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])];
};
/* Catmull-Rom 곡선 도로 — 완만한 곡선을 여러 세그먼트로 근사한다. */
function curve(pts,w,type,step=30){
  const out=[];const P=[pts[0],...pts,pts[pts.length-1]];
  for(let i=1;i<P.length-2;i++){
    const segLen=Math.hypot(P[i+1][0]-P[i][0],P[i+1][1]-P[i][1]);
    const n=Math.max(1,Math.round(segLen/step));
    for(let k=0;k<n;k++)out.push(lerpP(P[i-1],P[i],P[i+1],P[i+2],k/n));
  }
  out.push(pts[pts.length-1]);
  poly(out,w,type);
  return out;
}
export const sampleCurve=curve;

/* --------------------------------------------------------------------------
   1) 중심부 격자 — 서부(서구)와 동부(동구) 도심. 계획구역이라 정사각 블록.
   -------------------------------------------------------------------------- */
const coreRows=[-420,-300,-180,-60,60,180,300,420];
const coreW=[-650,-530,-410,-290,-170,-50];
const coreE=[280,400,520,640,760,820];
for(const z of coreRows){
  const w=z===-180?ROAD_W.trunk:ROAD_W.city;
  if(z!==180)for(let i=1;i<coreW.length;i++)add([coreW[i-1],z],[coreW[i],z],w,'city');
  for(let i=1;i<coreE.length;i++){
    if(z<-180&&coreE[i-1]>=400)continue;           // 구도심(비정형) 구역
    add([coreE[i-1],z],[coreE[i],z],w,'city');
  }
}
for(const x of [...coreW,...coreE])for(let i=1;i<coreRows.length;i++){
  const z0=coreRows[i-1],z1=coreRows[i];
  if(z1<=-180&&x>=400)continue;                    // 구도심 구역 제외
  if(z1===180){add([x,z0],[x,164],ROAD_W.city);add([x,196],[x,z1],ROAD_W.city);}
  else add([x,z0],[x,z1],ROAD_W.city);
}

/* --------------------------------------------------------------------------
   2) 서부 신도시 (계획도시) — x -1140~-650 / z -800~-420, 정사각 블록
   -------------------------------------------------------------------------- */
const nwCols=[-1140,-1020,-900,-800,-650],nwRows=[-800,-680,-560,-420];
for(const z of nwRows)for(let i=1;i<nwCols.length;i++)add([nwCols[i-1],z],[nwCols[i],z],z===-560?ROAD_W.avenue:ROAD_W.city,'city');
for(const x of nwCols)for(let i=1;i<nwRows.length;i++)add([x,nwRows[i-1]],[x,nwRows[i]],x===-1020?ROAD_W.avenue:ROAD_W.city,'city');
// 신도시 중심축을 간선(101)과 연결
add([-1020,-420],[-1020,-180],ROAD_W.trunk,'trunk');

/* --------------------------------------------------------------------------
   3) 동남 신도시 (계획도시) — x 820~1300 / z 300~720
   -------------------------------------------------------------------------- */
const seCols=[820,980,1140,1300],seRows=[300,440,580,720];
for(const z of seRows)for(let i=1;i<seCols.length;i++)add([seCols[i-1],z],[seCols[i],z],z===440?ROAD_W.trunk:ROAD_W.avenue,'city');
for(const x of seCols)for(let i=1;i<seRows.length;i++)add([x,seRows[i-1]],[x,seRows[i]],x===980?ROAD_W.trunk:ROAD_W.avenue,'city');
add([980,180],[980,300],ROAD_W.trunk,'trunk');       // 동남IC ↔ 신도시
add([1140,180],[1140,300],ROAD_W.avenue,'city');

/* --------------------------------------------------------------------------
   4) 동북 지구 — 대학가·주거. 격자 + 사선 대학로가 X자로 교차
   -------------------------------------------------------------------------- */
const neCols=[820,980,1140,1300],neRows=[-800,-660,-520,-380];
for(const z of neRows)for(let i=1;i<neCols.length;i++)add([neCols[i-1],z],[neCols[i],z],ROAD_W.city);
for(const x of neCols)for(let i=1;i<neRows.length;i++)add([x,neRows[i-1]],[x,neRows[i]],ROAD_W.city);
add([820,-380],[1140,-660],ROAD_W.avenue,'city');    // 대학로(사선)
add([980,-660],[1140,-380],ROAD_W.city,'city');      // X자 사선
add([1300,-380],[1300,-180],ROAD_W.city);            // 남측 연결
add([820,-380],[820,-60],ROAD_W.city);

/* --------------------------------------------------------------------------
   5) 남부 주거지 (서부) — 살짝 어긋난 준격자
   -------------------------------------------------------------------------- */
const sCols=[-650,-500,-350,-200,-50],sRows=[540,660];
for(const z of sRows)for(let i=1;i<sCols.length;i++)add([sCols[i-1],z],[sCols[i],z],ROAD_W.city);
for(const x of sCols)add([x,420],[x,660],ROAD_W.city);
add([-450,660],[-450,780],ROAD_W.old,'old');
add([-250,660],[-250,780],ROAD_W.old,'old');
add([-450,780],[-250,780],ROAD_W.old,'old');

/* --------------------------------------------------------------------------
   6) 구도심 (동부) — 굽은 골목·사선. 기존 배치를 유지하며 확장.
   -------------------------------------------------------------------------- */
const old=[[400,-420],[465,-365],[550,-390],[620,-325],[715,-350],[760,-420]];
for(let i=1;i<old.length;i++)add(old[i-1],old[i],9,'old');
for(const [a,b] of [[[400,-300],[465,-365]],[[465,-365],[492,-260]],[[492,-260],[520,-180]],[[550,-390],[565,-260]],[[565,-260],[640,-180]],[[620,-325],[565,-260]],[[620,-325],[715,-245]],[[715,-245],[760,-180]],[[715,-350],[715,-245]],[[492,-260],[565,-260]],[[565,-260],[715,-245]]])add(a,b,9,'old');
// 구도심 북쪽 확장(곡선 골목)
curve([[760,-420],[800,-500],[700,-560],[600,-540],[520,-620],[430,-600],[380,-520],[400,-420]],9,'old',34);
curve([[715,-350],[800,-300],[820,-240],[800,-180]],9,'old',30);
curve([[520,-180],[560,-120],[540,-60]],9,'old',30);

/* --------------------------------------------------------------------------
   7) 구도심 (서부) — 신도시와 중심부 사이의 곡선 주거지
   -------------------------------------------------------------------------- */
curve([[-650,-560],[-540,-600],[-430,-540],[-330,-600],[-220,-560],[-130,-610],[-50,-560]],16,'city',34);
curve([[-650,-680],[-540,-720],[-430,-660],[-330,-720],[-220,-680],[-120,-730],[-50,-680]],ROAD_W.city,'city',34);
add([-650,-680],[-650,-800],ROAD_W.alley,'alley');
add([-50,-680],[-50,-560],ROAD_W.city);
// 사선 지름길
add([-540,-600],[-430,-660],ROAD_W.alley,'alley');
add([-330,-600],[-330,-720],ROAD_W.alley,'alley');
add([-130,-610],[-130,-730],ROAD_W.alley,'alley');

/* --------------------------------------------------------------------------
   8) 산자락 우회도로 (서쪽 산지) — 급하지 않은 곡선
   -------------------------------------------------------------------------- */
export const mountainPass=curve([[-1140,-40],[-1040,60],[-1090,190],[-960,300],[-1010,440],[-880,530],[-760,500]],12,'old',30);
add([-1140,-180],[-1140,-40],ROAD_W.old,'old');
add([-880,530],[-880,660],ROAD_W.old,'old');
add([-880,660],[-650,660],ROAD_W.old,'old');

/* --------------------------------------------------------------------------
   9) 강변 간선도로 — 강을 따라 흐르는 곡선 (강변북로 / 올림픽대로)
   -------------------------------------------------------------------------- */
export const riverRoadW=curve([[-45,-850],[-30,-620],[-52,-380],[-28,-140],[-46,80],[-26,320],[-48,560],[-30,850]],ROAD_W.trunk,'trunk',42);
export const riverRoadE=curve([[295,-850],[312,-640],[288,-400],[316,-160],[292,60],[318,300],[296,540],[314,850]],ROAD_W.trunk,'trunk',42);

/* --------------------------------------------------------------------------
   10) 고속도로 본선 + 입체교차(고가차도) + IC
   -------------------------------------------------------------------------- */
add([highway.from,highway.z],[-20,highway.z],ROAD_W.highway,'highway');
add([-20,highway.z],[270,highway.z],ROAD_W.highway,'highway');   // 강 위 교량 구간
add([270,highway.z],[highway.to,highway.z],ROAD_W.highway,'highway');
export const overpasses=[...coreW,...coreE].map(x=>({x,w:ROAD_W.city,z:highway.z}));
export const highwayIC=[
  {x:-1020,z:highway.z,side:1,tag:'서부IC'},
  {x:-170,z:highway.z,side:-1,tag:'중앙IC'},
  {x:640,z:highway.z,side:1,tag:'동부IC'},
  {x:1140,z:highway.z,side:-1,tag:'동남IC'}
];
// 고속터미널 진입과 IC 연결로
add([-1086,120],[-1044,120],14,'city');
add([-1044,120],[-1044,180],ROAD_W.city);
add([640,180],[640,236],ROAD_W.city);
add([640,236],[1240,236],ROAD_W.city);
add([1240,236],[1268,236],14,'city');

/* --------------------------------------------------------------------------
   11) 다리 — 남북 4개. z=-180 간선 101 교량은 별도로 표시한다.
   -------------------------------------------------------------------------- */
add([-50,-180],[280,-180],ROAD_W.bridge,'bridge');
add([-50,-560],[280,-560],ROAD_W.city,'bridge');
add([-50,420],[280,420],ROAD_W.city,'bridge');
add([-30,-620],[310,-620],ROAD_W.avenue,'bridge');

/* --------------------------------------------------------------------------
   12) 차고지 진입로·골목·터널
   -------------------------------------------------------------------------- */
export const depot={x:-726,z:-238,w:150,d:116,gate:{x:-700,z:-174},accessRoad:{a:[-780,-180],b:[-648,-180],w:12}};
add([-1140,-180],[-792,-180],ROAD_W.trunk,'trunk');   // 서부 신도시 ↔ 간선 101
add(depot.accessRoad.a,depot.accessRoad.b,depot.accessRoad.w,'depot');
for(const x of [-590,-470,-350]){add([x,-420],[x,-300],7,'alley');add([x,-300],[x,-180],7,'alley');}
for(const z of [-360,-240]){add([-650,z],[-530,z],7,'alley');add([-530,z],[-410,z],7,'alley');add([-410,z],[-290,z],7,'alley');}
// 서부 주거 골목(곡선)
curve([[-650,-300],[-600,-250],[-650,-200]],7,'alley',22);
curve([[-470,-300],[-430,-250],[-470,-200]],7,'alley',22);

/* --------------------------------------------------------------------------
   신호 교차로 — 도로 쌍의 실제 교차점을 기하학적으로 검출한다.
   사선·곡선·삼거리도 방향 벡터(d1·d2)를 함께 저장해 AI·신호등이 따라간다.
   -------------------------------------------------------------------------- */
const CYCLE=44,GREEN=18,YELLOW=3;
const segInt=(a,b,c,d)=>{
  const rx=b[0]-a[0],rz=b[1]-a[1],sx=d[0]-c[0],sz=d[1]-c[1];
  const den=rx*sz-rz*sx;if(Math.abs(den)<1e-7)return null;
  const t=((c[0]-a[0])*sz-(c[1]-a[1])*sx)/den,u=((c[0]-a[0])*rz-(c[1]-a[1])*rx)/den;
  if(t<-.001||t>1.001||u<-.001||u>1.001)return null;
  return {t,u,x:a[0]+rx*t,z:a[1]+rz*t};
};
export const intersections=[];
const taken=[];
const nodeMap=new Map();
for(const r of roads)for(const p of [r.a,r.b]){const k=Math.round(p[0]/3)+','+Math.round(p[1]/3);nodeMap.set(k,(nodeMap.get(k)||0)+1);}
const nodeRoads=(x,z)=>nodeMap.get(Math.round(x/3)+','+Math.round(z/3))||0;
for(let i=0;i<roads.length;i++){
  const r1=roads[i],l1=Math.hypot(r1.b[0]-r1.a[0],r1.b[1]-r1.a[1]);
  if(l1<12)continue;
  const u1x=(r1.b[0]-r1.a[0])/l1,u1z=(r1.b[1]-r1.a[1])/l1;
  for(let j=i+1;j<roads.length;j++){
    const r2=roads[j],l2=Math.hypot(r2.b[0]-r2.a[0],r2.b[1]-r2.a[1]);
    if(l2<12)continue;
    const u2x=(r2.b[0]-r2.a[0])/l2,u2z=(r2.b[1]-r2.a[1])/l2;
    const dot=Math.abs(u1x*u2x+u1z*u2z);
    if(dot>.975)continue;                       // 거의 평행 → 교차로 아님
    const hit=segInt(r1.a,r1.b,r2.a,r2.b);if(!hit)continue;
    const endA=hit.t<.02||hit.t>.98,endB=hit.u<.02||hit.u>.98;
    if(endA&&endB&&nodeRoads(hit.x,hit.z)<3)continue;   // 곡선이 꺾이는 지점은 교차로가 아니다
    if(r1.type==='highway'||r2.type==='highway')continue;   // 고속도로는 무신호 입체교차
    if(r1.type==='bridge'&&r2.type==='bridge')continue;
    const w1=r1.w,w2=r2.w;
    if(Math.min(w1,w2)<8)continue;
    if(w1>=30||w2>=30)continue;
    if(taken.some(p=>Math.abs(p.x-hit.x)<12&&Math.abs(p.z-hit.z)<12))continue;
    taken.push({x:hit.x,z:hit.z});
    const L={id:'i'+intersections.length,x:+hit.x.toFixed(2),z:+hit.z.toFixed(2),
      d1:[u1x,u1z],d2:[u2x,u2z],w1,w2,rwEW:w1,rwNS:w2,
      cycle:CYCLE,green:GREEN,yellow:YELLOW,
      offset:((((-hit.x/12)%CYCLE)+CYCLE)%CYCLE),
      roads:[{road:r1,t:hit.t},{road:r2,t:hit.u}]};
    intersections.push(L);
    // 도로별 교차로 인덱스 (traffic.js가 앞쪽 신호를 빨리 찾는다)
    (r1.xs||(r1.xs=[])).push({L,t:hit.t});
    (r2.xs||(r2.xs=[])).push({L,t:hit.u});
  }
}
for(const r of roads)if(r.xs)r.xs.sort((a,b)=>a.t-b.t);
export const medianLane={z:-180,width:3.6,segments:[[-660,-58],[286,634]]};
export const stopLineOffset=11.2;

export const placeInfo={
  apartment:{label:'아파트 1단지',kind:'주거지'},
  company:{label:'회사·시청',kind:'업무지구'},
  market:{label:'시장',kind:'시장'},
  school:{label:'학교',kind:'학교'},
  university:{label:'대학교',kind:'대학교'},
  mountain:{label:'산길',kind:'산길'},
  terminal:{label:'차고지·터미널',kind:'터미널'}
};

export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function project(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),t=Math.min(1,Math.max(0,((x-a[0])*dx+(z-a[1])*dz)/(len*len)));return {x:a[0]+dx*t,z:a[1]+dz*t,t,len,dist:Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t),dx:dx/len,dz:dz/len};}
export function nearestRoad(x,z){let best=null;for(const r of roads){const p=project(x,z,r.a,r.b);const edge=p.dist-r.w/2;if(!best||edge<best.edge)best={...p,...r,edge};}return best;}
/* 정류장 정의: [이름, 구간, 구간 내 위치, 장소종류, 옵션] */
function route(id,no,name,color,path,stopDefs,desc){let total=0;const segs=[];for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);segs.push({a,b,len,start:total});total+=len;}const stops=stopDefs.map((def,i)=>{
  const [sName,seg,t,place='terminal',opts={}]=def;const sg=segs[seg];
  const dx=(sg.b[0]-sg.a[0])/sg.len,dz=(sg.b[1]-sg.a[1])/sg.len;
  const median=!!opts.median;
  const roadW=(ox,oz)=>{let w=null,best=1e9;for(const r of roads){const rdx=r.b[0]-r.a[0],rdz=r.b[1]-r.a[1],l=Math.hypot(rdx,rdz);if(Math.abs(rdx/l*dx+rdz/l*dz)<.98)continue;const p=project(ox,oz,r.a,r.b);if(p.dist<best){best=p.dist;w=r.w;}}return w||16;};
  const otherEdge=(x,z)=>roads.reduce((best,r)=>{const rdx=r.b[0]-r.a[0],rdz=r.b[1]-r.a[1],l=Math.hypot(rdx,rdz);if(Math.abs(rdx/l*dx+rdz/l*dz)>.98)return best;const p=project(x,z,r.a,r.b);return Math.min(best,p.dist-r.w/2);},1e9);
  const w=roadW(sg.a[0]+dx*sg.len*t,sg.a[1]+dz*sg.len*t);
  const margin=Math.min(.42,16/sg.len);
  let at=Math.min(1-margin,Math.max(margin,t)),curbX=0,curbZ=0,found=false;
  for(let step=0;step<=48&&!found;step++){
    for(const dir of (step?[1,-1]:[1])){
      const tt=Math.min(1-margin,Math.max(margin,at+dir*step*.008));
      const ox=sg.a[0]+dx*sg.len*tt,oz=sg.a[1]+dz*sg.len*tt;
      const co=median?4.6:w/2+1.4;
      for(const side of (median?[1]:[1,-1])){
        const cx=ox-dz*co*side,cz=oz+dx*co*side;
        if(otherEdge(cx,cz)>2.0){curbX=cx;curbZ=cz;at=tt;found=true;break;}
      }
      if(found)break;
    }
  }
  if(!found){const ox=sg.a[0]+dx*sg.len*at,oz=sg.a[1]+dz*sg.len*at;const co=median?4.6:w/2+1.4;curbX=ox-dz*co;curbZ=oz+dx*co;}
  const ox2=sg.a[0]+dx*sg.len*at,oz2=sg.a[1]+dz*sg.len*at;
  return {name:sName,seg,t:at,place,median,x:ox2-dz*(median?2.0:w/4),z:oz2+dx*(median?2.0:w/4),curbX,curbZ,dx,dz,at:sg.start+sg.len*at,terminal:i===stopDefs.length-1};
});
return {id,no,name,color,path,segs,total,stops,desc};}

export const routes={
trunk:route('trunk','101','간선버스',0x1e65bb,[[-726,-180],[-50,-180],[280,-180],[640,-180],[640,60]], [
  ['서부 차고지',0,.02,'terminal'],
  ['아파트 1단지',0,.13,'apartment',{median:true}],
  ['중앙시장',0,.30,'market',{median:true}],
  ['서부 경찰서 앞',0,.62,'company'],
  ['회사·시청광장',0,.82,'company',{median:true}],
  ['대학교',2,.16,'university',{median:true}],
  ['동부역',2,.70,'company',{median:true}],
  ['동남신도시 입구',3,.55,'company'],
  ['동부 종점',3,.87,'terminal']
],'약 1.6 km · 9개 정류장 · 중앙버스차로·도심 대로·강변대교·신도시'),
village:route('village','마을 03','마을버스',0x24854d,[[400,-420],[465,-365],[492,-260],[565,-260],[620,-325],[715,-350],[715,-245],[760,-180],[640,-180],[640,-60]], [
  ['구도심 입구',0,.15,'terminal'],
  ['한빛아파트',1,.45,'apartment'],
  ['학교(초·중·고)',2,.52,'school'],
  ['구시장',4,.50,'market'],
  ['산길 앞',5,.55,'mountain'],
  ['마을 종점',8,.80,'terminal']
],'약 0.9 km · 6개 정류장 · 구도심의 좁고 굽은 골목'),
express:route('express','9001','고속버스',0xbb394b,[[-1086,120],[-1044,120],[-1044,180],[-20,180],[270,180],[640,180],[640,236],[1240,236],[1268,236]], [
  ['서부 고속터미널',0,.42,'terminal'],
  ['중앙 나들목',2,.55,'mountain'],
  ['동부 고속터미널',6,.5,'terminal']
],'약 2.5 km · 3개 정류장 · 터미널 승차홈·톨게이트·경부고속도로 8차로'),
loop:route('loop','01','순환버스',0x0e8f86,[[-650,-60],[-50,-60],[-50,300],[-650,300],[-650,-60]], [
  ['서부시장',0,.52,'market'],
  ['시청 뒤뜰',1,.55,'company'],
  ['중앙도서관',2,.55,'university'],
  ['문화의 거리',3,.5,'company'],
  ['순환 종점',0,.02,'terminal']
],'약 1.9 km · 5개 정류장 · 확장된 도심을 한 바퀴 도는 순환 노선'),
branch:route('branch','5511','지선버스',0x7a4fbf,[[-1020,-340],[-1020,-180],[-410,-180],[-410,-300],[-530,-300],[-530,-420],[-290,-420],[-290,-180]], [
  ['신도시 센터',0,.25,'company'],
  ['신도시 아파트',0,.80,'apartment'],
  ['아파트 1단지',1,.60,'apartment'],
  ['푸른초등학교',1,.93,'school'],
  ['새솔시장',2,.55,'market'],
  ['새솔아파트',3,.60,'apartment'],
  ['한빛고등학교',4,.55,'school'],
  ['북문시장',5,.92,'market']
],'약 1.6 km · 8개 정류장 · 서부 신도시·주거단지·학교·시장을 잇는 지선'),
night:route('night','N62','심야버스',0x2b3b8f,[[-650,-180],[-50,-180],[280,-180],[640,-180],[640,420],[280,420],[-50,420],[-50,-180]], [
  ['중앙시장',0,.20,'market'],
  ['강변역',1,.35,'company'],
  ['동부역',2,.72,'company'],
  ['야시장',3,.50,'market'],
  ['시청광장',5,.50,'company']
],'약 3.4 km · 5개 정류장 · 강을 두 번 건너는 야간 거점 순환')};

export function routePosition(r,d){const s=r.segs.find(v=>d<=v.start+v.len)||r.segs.at(-1),t=clamp((d-s.start)/s.len,0,1),dx=(s.b[0]-s.a[0])/s.len,dz=(s.b[1]-s.a[1])/s.len;return {x:s.a[0]+dx*s.len*t,z:s.a[1]+dz*s.len*t,dx,dz};}
export function routeProject(r,x,z,near=0){let best;for(const s of r.segs){const p=project(x,z,s.a,s.b),at=s.start+p.t*s.len,weight=p.dist+Math.min(60,Math.abs(at-near)*.06);if(!best||weight<best.weight)best={...p,at,weight};}return best;}
export const toll={x:-405,z:180};
export const medianStops=routes.trunk.stops.filter(s=>s.median);

/* ==========================================================================
   철도 — 지상 본선(복선)은 도시를 세로로 관통한다.
   ========================================================================== */
export const rail={x:-330,from:-820,to:820,crossZ:-180,crossZ2:420,stationZ:-244,
  dip:{from:140,to:220,y:-2.4}, viaduct:{from:-820,to:-620,y:6.2}, tunnel:{from:690,to:820}};
export const railDipY=z=>{
  const d=rail.dip;if(z>=d.from&&z<=d.to){const m=(d.from+d.to)/2,h=(d.to-d.from)/2,t=Math.abs(z-m)/h;return d.y*(1-t*t);}
  const v=rail.viaduct;if(z>=v.from&&z<=v.to){const a=Math.max(0,Math.min(1,(z-v.from)/40)),b=Math.max(0,Math.min(1,(v.to-z)/40));return v.y*Math.min(a,b);}
  return 0;
};
export const railCrossings=[{z:-180},{z:420}];
/* 간선 101의 지하 터널 */
export const tunnel={x:-592,to:-545,z:-180,halfW:11.4,height:7.2};

/* ==========================================================================
   지하철 — 3개 노선 / 18개 역(환승 3곳)
   ========================================================================== */
export const metroLines=[
  {id:'L1',no:'1',name:'1호선 청파선',color:0x0052a4,kind:'ns',x:-120,
   path:[[-120,-800],[-120,-300],[-120,640]],
   stations:[
     {name:'북부차량기지',x:-120,z:-800,type:'yard'},
     {name:'산성역',x:-120,z:-640,type:'under'},
     {name:'구도심역',x:-120,z:-460,type:'under'},
     {name:'청파역',x:-120,z:-300,type:'under',transfer:['L2']},
     {name:'중앙역',x:-120,z:-130,type:'cut'},
     {name:'시청역',x:-120,z:-60,type:'under',transfer:['L2','L3']},
     {name:'대학로역',x:-120,z:240,type:'under'},
     {name:'남문역',x:-120,z:420,type:'under'},
     {name:'남부터미널역',x:-120,z:640,type:'under'}
   ]},
  {id:'L2',no:'2',name:'2호선 한빛순환선',color:0x00a84d,kind:'ring',x:520,
   path:[[-120,-300],[520,-300],[520,300],[-120,300],[-120,-300]],
   stations:[
     {name:'청파역',x:-120,z:-300,type:'under',transfer:['L1']},
     {name:'한빛역',x:180,z:-300,type:'under'},
     {name:'동부역',x:520,z:-60,type:'elev',transfer:['L3']},
     {name:'운동장역',x:520,z:120,type:'under'},
     {name:'대학역',x:180,z:300,type:'under'},
     {name:'시청역',x:-120,z:-60,type:'under',transfer:['L1','L3']}
   ]},
  {id:'L3',no:'3',name:'3호선 강변선',color:0xef7c1c,kind:'ew',x:-60,
   path:[[-1080,-60],[-120,-60],[520,-60],[1240,-60]],
   stations:[
     {name:'서부신도시역',x:-980,z:-60,type:'under'},
     {name:'과학관역',x:-700,z:-60,type:'under'},
     {name:'시청역',x:-120,z:-60,type:'under',transfer:['L1','L2']},
     {name:'강변역',x:330,z:-60,type:'under'},
     {name:'동부역',x:520,z:-60,type:'elev',transfer:['L2']},
     {name:'백화점역',x:900,z:-60,type:'cut'},
     {name:'동남신도시역',x:1180,z:-60,type:'under'}
   ]}
];
// 노선별 역 좌표를 경로 위 거리(d)로 변환해 둔다.
for(const L of metroLines){
  L.segs=[];let total=0;
  for(let i=1;i<L.path.length;i++){const a=L.path[i-1],b=L.path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);L.segs.push({a,b,len,start:total});total+=len;}
  L.total=total;
  for(const st of L.stations){
    let bd=0,best=1e9;
    for(const sg of L.segs){const p=project(st.x,st.z,sg.a,sg.b);const d=sg.start+p.len*p.t;const dist=Math.hypot(st.x-p.x,st.z-p.z);if(dist<best){best=dist;bd=d;}}
    st.d=bd;st.lineId=L.id;
  }
}
export const subwayLines=metroLines.flatMap(L=>L.stations.map(st=>({name:st.name,line:L.name,lineNo:L.no,color:L.color,x:st.x,z:st.z,type:st.type})));
export const metroStation=metroLines[0].stations.find(s=>s.name==='중앙역');

/* ==========================================================================
   대표 3D 랜드마크 (멀리서도 식별되는 것들)
   ========================================================================== */
export const landmarks=[
  {kind:'tower',name:'한빛 스카이타워',x:-350,z:110,w:44,d:44,icon:'🏙',night:'led'},
  {kind:'stadium',name:'한빛종합운동장',x:460,z:114,w:96,d:96,icon:'🏟',night:'flood'},
  {kind:'cityhall',name:'시청사 시계탑',x:-350,z:-110,w:70,d:52,icon:'🏛',night:'clock'},
  {kind:'mall',name:'센트럴 백화점',x:900,z:-120,w:92,d:74,icon:'🏬',night:'led'},
  {kind:'bridge',name:'한강 사장교 주탑',x:120,z:-180,w:100,d:34,icon:'🌉',night:'cable'},
  {kind:'observatory',name:'북악 전망타워',x:-1000,z:250,w:60,d:60,icon:'🗼',night:'beacon'},
  {kind:'university',name:'한빛대학교 본관',x:338,z:-250,w:96,d:70,icon:'🎓',night:'clock'},
  {kind:'airport',name:'서남 국제공항',x:-950,z:700,w:140,d:120,icon:'✈',night:'led'}
];

/* ==========================================================================
   버스 차고지 · 지하철 역사 · 어린이보호구역
   ========================================================================== */
export const schoolZones=[{x:-410,z:-301,w:18,d:66},{x:-290,z:-420,w:18,d:60},{x:-890,z:-560,w:18,d:60}];

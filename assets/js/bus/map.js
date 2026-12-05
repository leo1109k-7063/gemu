export const roads=[];
/* 도로 위계 — 골목 2차로 / 시내 4차로 / 간선 6차로 / 고속도로 8차로+갓길
   폭: alley 7m · old 9m · city 16m · trunk 24m · highway 32m
   고속도로(z=180)는 세로 도로와 평면 교차하지 않는다 → 세로 도로를 본선 앞에서 끊고 입체교차로를 올린다. */
export const ROAD_W={alley:7,old:9,city:16,trunk:24,highway:32,bridge:24,depot:12};
const add=(a,b,w=ROAD_W.city,type='city')=>roads.push({a,b,w,type});
const row=[-420,-300,-180,-60,60,180,300,420], west=[-650,-530,-410,-290,-170,-50], east=[280,400,520,640,760];
const rowW=z=>z===180?ROAD_W.highway:z===-180?ROAD_W.trunk:ROAD_W.city;
for(const z of row){for(let i=1;i<west.length;i++)add([west[i-1],z],[west[i],z],rowW(z),z===180?'highway':'city');for(let i=1;i<east.length;i++){if(z===-300&&i>=2)continue;add([east[i-1],z],[east[i],z],rowW(z),z===180?'highway':'city');}}
for(const x of [...west,...east])for(let i=1;i<row.length;i++){
  if(x>=520&&row[i]<=-180)continue;
  let a=[x,row[i-1]],b=[x,row[i]];
  if(a[1]===180)a=[x,196]; if(b[1]===180)b=[x,164];
  if(Math.abs(b[1]-a[1])>4)add(a,b,ROAD_W.city);
}
add([-50,-180],[280,-180],ROAD_W.bridge,'bridge');add([-50,180],[280,180],ROAD_W.highway,'highway');
// 고속도로 입체교차로(고가차도) — 세로 도로가 본선 위를 건너간다.
export const overpasses=[...west,...east].map(x=>({x,w:ROAD_W.city,z:180}));
// 고속터미널 진입 광장(승차홈)
add([-694,120],[-652,120],14,'city');add([636,236],[676,236],14,'city');
for(const x of [-590,-470,-350]){add([x,-420],[x,-300],7,'alley');add([x,-300],[x,-180],7,'alley');}
for(const z of [-360,-240]){add([-650,z],[-530,z],7,'alley');add([-530,z],[-410,z],7,'alley');add([-410,z],[-290,z],7,'alley');}
// Irregular old town: bends and angled streets replace the grid.
const old=[ [400,-420],[465,-365],[550,-390],[620,-325],[715,-350],[760,-420] ];
for(let i=1;i<old.length;i++)add(old[i-1],old[i],9,'old');
for(const [a,b] of [[[400,-300],[465,-365]],[[465,-365],[492,-260]],[[492,-260],[520,-180]],[[550,-390],[565,-260]],[[565,-260],[640,-180]],[[620,-325],[565,-260]],[[620,-325],[715,-245]],[[715,-245],[760,-180]],[[715,-350],[715,-245]],[[492,-260],[565,-260]],[[565,-260],[715,-245]]])add(a,b,9,'old');

/* ==========================================================================
   신호 교차로 — 격자에서 두 도로가 만나는 모든 지점을 자동 검출한다.
   · phase(간선 101 진행방향=동서)는 cycle 중 green+amber까지 녹색/황색, 이후 적색
   · 남북 방향은 반대 위상(동서가 적색일 때 녹색)으로 교차로 충돌을 막는다
   · offset은 +X 방향 43km/h 녹색 물결이 되도록 x좌표로 정한다
   ========================================================================== */
const roadWidthAt=(x,z,axis)=>{let w=0;for(const r of roads){if(Math.abs(r.b[0]-r.a[0])<1&&axis==='ew')continue;if(Math.abs(r.b[1]-r.a[1])<1&&axis==='ns')continue;const p=project(x,z,r.a,r.b);if(p.dist<=r.w/2+.5)w=Math.max(w,r.w);}return w;};
const hasRoad=(x,z)=>{for(const r of roads){const p=project(x,z,r.a,r.b);if(p.dist<r.w/2-1&&p.len>20)return true;}return false;};
const hasDir=(x,z,axis)=>{for(const r of roads){const horiz=Math.abs(r.b[0]-r.a[0])>Math.abs(r.b[1]-r.a[1]);if((axis==='ew')!==horiz)continue;const p=project(x,z,r.a,r.b);if(p.dist<r.w/2-1&&p.len>20)return true;}return false;};
const CYCLE=44,GREEN=18,YELLOW=3;
export const intersections=[];
for(const x of [...west,...east])for(const z of row){
  if(z===180)continue;                       // 고속도로는 신호 없는 입체교차
  if(!hasDir(x,z,'ew')||!hasDir(x,z,'ns'))continue;
  const rwEW=roadWidthAt(x,z,'ew'),rwNS=roadWidthAt(x,z,'ns');
  if(!rwEW||!rwNS)continue;
  if(rwEW<8||rwNS<8)continue;
  intersections.push({id:`i${intersections.length}`,x,z,rwEW,rwNS,cycle:CYCLE,green:GREEN,yellow:YELLOW,offset:(((x/CYCLE*3.6)*-1)%CYCLE+CYCLE)%CYCLE});
}
// 버스중앙차로: z=-180 대로의 중앙 차로(강변대교 구간은 제외).
export const medianLane={z:-180,width:3.6,segments:[[-652,-58],[286,634]]};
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
/* 정류장 정의: [이름, 구간, 구간 내 위치, 장소종류, 옵션]
   median:true → 버스중앙차로의 중앙 승강장 정차(간선 101) */
function route(id,no,name,color,path,stopDefs,desc){let total=0;const segs=[];for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);segs.push({a,b,len,start:total});total+=len;}const stops=stopDefs.map((def,i)=>{
  const [sName,seg,t,place='terminal',opts={}]=def;const sg=segs[seg];
  const dx=(sg.b[0]-sg.a[0])/sg.len,dz=(sg.b[1]-sg.a[1])/sg.len;
  const median=!!opts.median;
  // 이 구간이 놓인 도로의 실제 폭을 찾는다(교차로에서 다른 도로에 낚이지 않도록).
  const roadW=(ox,oz)=>{let w=null,best=1e9;for(const r of roads){const rdx=r.b[0]-r.a[0],rdz=r.b[1]-r.a[1],l=Math.hypot(rdx,rdz);if(Math.abs(rdx/l*dx+rdz/l*dz)<.98)continue;const p=project(ox,oz,r.a,r.b);if(p.dist<best){best=p.dist;w=r.w;}}return w||16;};
  // 같은 방향(진행축) 도로는 제외하고, 교차하는 다른 도로와의 여유만 본다.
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
trunk:route('trunk','101','간선버스',0x1e65bb,[[-650,-180],[-50,-180],[280,-180],[640,-180],[640,60]], [
  ['서부 차고지',0,.045,'terminal'],
  ['아파트 1단지',0,.245,'apartment',{median:true}],
  ['중앙시장',0,.445,'market',{median:true}],
  ['회사·시청광장',0,.715,'company',{median:true}],
  ['대학교',2,.16,'university',{median:true}],
  ['동부역',2,.70,'company',{median:true}],
  ['동부 종점',3,.87,'terminal']
],'약 1.5 km · 7개 정류장 · 중앙버스차로·도심 대로·강변대교'),
village:route('village','마을 03','마을버스',0x24854d,[[400,-420],[465,-365],[492,-260],[565,-260],[620,-325],[715,-350],[715,-245],[760,-180],[640,-180],[640,-60]], [
  ['구도심 입구',0,.15,'terminal'],
  ['아파트 1단지',1,.45,'apartment'],
  ['학교(초·중·고)',2,.52,'school'],
  ['구시장',4,.50,'market'],
  ['산길 앞',5,.55,'mountain'],
  ['마을 종점',8,.80,'terminal']
],'약 0.9 km · 6개 정류장 · 구도심의 좁고 굽은 골목'),
express:route('express','9001','고속버스',0xbb394b,[[-688,120],[-655,120],[-655,180],[-50,180],[280,180],[640,180],[640,236],[672,236]], [
  ['서부 고속터미널',0,.42,'terminal'],
  ['산길 앞 나들목',2,.62,'mountain'],
  ['동부 고속터미널',6,.45,'terminal']
],'약 1.6 km · 3개 정류장 · 터미널 승차홈·톨게이트·고속도로'),
loop:route('loop','01','순환버스',0x0e8f86,[[-530,-60],[-290,-60],[-290,60],[-530,60],[-530,-60]], [
  ['서부시장',0,.52,'market'],
  ['시청 뒤뜰',1,.55,'company'],
  ['중앙도서관',2,.55,'university'],
  ['문화의 거리',3,.5,'company'],
  ['순환 종점',0,.02,'terminal']
],'약 1.2 km · 5개 정류장 · 도심을 한 바퀴 도는 순환 노선'),
branch:route('branch','5511','지선버스',0x7a4fbf,[[-410,-180],[-410,-300],[-530,-300],[-530,-420],[-290,-420],[-290,-180]], [
  ['아파트 1단지',0,.35,'apartment'],
  ['푸른초등학교',0,.93,'school'],
  ['서부시장',1,.55,'market'],
  ['새솔아파트',2,.6,'apartment'],
  ['한빛고등학교',3,.55,'school'],
  ['중앙시장',4,.92,'market']
],'약 1.1 km · 6개 정류장 · 주거단지·학교·시장을 잇는 지선'),
night:route('night','N62','심야버스',0x2b3b8f,[[-170,-180],[280,-180],[280,60],[400,60],[400,300],[-170,300],[-170,-180]], [
  ['중앙시장',0,.06,'market'],
  ['강변역',1,.35,'company'],
  ['동부역',2,.5,'company'],
  ['야시장',4,.5,'market'],
  ['시청광장',5,.5,'company']
],'약 1.8 km · 5개 정류장 · 야간 주요 거점을 잇는 심야 순환')};
export function routePosition(r,d){const s=r.segs.find(v=>d<=v.start+v.len)||r.segs.at(-1),t=clamp((d-s.start)/s.len,0,1),dx=(s.b[0]-s.a[0])/s.len,dz=(s.b[1]-s.a[1])/s.len;return {x:s.a[0]+dx*s.len*t,z:s.a[1]+dz*s.len*t,dx,dz};}
export function routeProject(r,x,z,near=0){let best;for(const s of r.segs){const p=project(x,z,s.a,s.b),at=s.start+p.t*s.len,weight=p.dist+Math.min(60,Math.abs(at-near)*.06);if(!best||weight<best.weight)best={...p,at,weight};}return best;}
export const toll={x:-405,z:180};
// 간선 101의 중앙 승강장 정류장 목록(월드·시뮬레이션 공용)
export const medianStops=routes.trunk.stops.filter(s=>s.median);

/* ==========================================================================
   철도·지하철·고속도로 확장 구간
   ========================================================================== */
// 지상 철도(복선) — 도심을 세로로 관통. 간선 101과는 z=-180에서 평면 건널목,
// 고속도로(z=180) 아래는 선로가 낮아지는 지하 통과 구간.
export const rail={x:-330,from:-520,to:520,crossZ:-180,stationZ:-244,dip:{from:145,to:215,y:-2.0}};
export const railDipY=z=>{const {from,to,y}=rail.dip;if(z<from||z>to)return 0;const m=(from+to)/2,h=(to-from)/2,t=Math.abs(z-m)/h;return y*(1-t*t);};
// 간선 101의 지하 터널(서부 차고지와 아파트 1단지 사이 산 아래)
export const tunnel={x:-592,to:-545,z:-180,halfW:11.4,height:7.2};
// 지하철 출입구 — 아파트·중앙시장·시청광장·대학교 앞
export const subwayLines=[
  {stop:1,line:'1호선',name:'한빛역',exit:'1',color:0x0052a4},
  {stop:2,line:'2호선',name:'청파역',exit:'2',color:0x00a84d},
  {stop:3,line:'3호선',name:'솔밭역',exit:'3',color:0xef7c1c},
  {stop:4,line:'4호선',name:'강변역',exit:'4',color:0x00a5de}
];
// 고속도로 IC(램프) 위치
export const highwayIC=[{x:-520,z:180,side:1,tag:'서울 방면'},{x:520,z:180,side:-1,tag:'동부IC'}];

/* ==========================================================================
   버스 차고지 · 지하철 역사(반지하 단면) · 어린이보호구역
   ========================================================================== */
// 서부 차고지: 간선 101 기점 서쪽. 진입로를 도로 격자에 연결한다.
export const depot={x:-726,z:-238,w:150,d:116,gate:{x:-700,z:-174},accessRoad:{a:[-780,-180],b:[-648,-180],w:12}};
add(depot.accessRoad.a,depot.accessRoad.b,depot.accessRoad.w,'depot');
// 지하철 2호선 청파역 반지하 단면(시청광장 앞 블록)
export const metroStation={x:-95,z:-130,w:54,d:26,name:'청파역',line:'2호선',color:0x00a84d,exitStop:2};
// 어린이보호구역(학교 앞 도로) — 노면을 붉게 칠하고 30km/h 제한
export const schoolZones=[{x:-410,z:-301,w:18,d:66},{x:-290,z:-420,w:18,d:60}];


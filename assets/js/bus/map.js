export const roads=[];
const add=(a,b,w=12,type='city')=>roads.push({a,b,w,type});
const row=[-420,-300,-180,-60,60,180,300,420], west=[-650,-530,-410,-290,-170,-50], east=[280,400,520,640,760];
for(const z of row){for(let i=1;i<west.length;i++)add([west[i-1],z],[west[i],z],z===180?24:z===-180?18:12,z===180?'highway':'city');for(let i=1;i<east.length;i++){if(z===-300&&i>=2)continue;add([east[i-1],z],[east[i],z],z===180?24:z===-180?18:12,z===180?'highway':'city');}}
for(const x of [...west,...east])for(let i=1;i<row.length;i++){if(x>=520&&row[i]<=-180)continue;add([x,row[i-1]],[x,row[i]],x===-650||x===640?16:12);}
add([-50,-180],[280,-180],18,'bridge');add([-50,180],[280,180],24,'highway');
// 고속터미널 진입 광장(승차홈)
add([-694,120],[-652,120],14,'city');add([636,236],[676,236],14,'city');
for(const x of [-590,-470,-350]){add([x,-420],[x,-300],7,'alley');add([x,-300],[x,-180],7,'alley');}
for(const z of [-360,-240]){add([-650,z],[-530,z],7,'alley');add([-530,z],[-410,z],7,'alley');add([-410,z],[-290,z],7,'alley');}
// Irregular old town: bends and angled streets replace the grid.
const old=[ [400,-420],[465,-365],[550,-390],[620,-325],[715,-350],[760,-420] ];
for(let i=1;i<old.length;i++)add(old[i-1],old[i],9,'old');
for(const [a,b] of [[[400,-300],[465,-365]],[[465,-365],[492,-260]],[[492,-260],[520,-180]],[[550,-390],[565,-260]],[[565,-260],[640,-180]],[[620,-325],[565,-260]],[[620,-325],[715,-245]],[[715,-245],[760,-180]],[[715,-350],[715,-245]],[[492,-260],[565,-260]],[[565,-260],[715,-245]]])add(a,b,9,'old');

// 도심 간선도로 신호등(간선 101 동쪽 방향 진입 기준). 주기는 녹색→황색→적색.
export const intersections=[
  {id:'s1',x:-410,z:-180,cycle:24,green:11,yellow:3.5,offset:0},
  {id:'s2',x:-290,z:-180,cycle:24,green:11,yellow:3.5,offset:8},
  {id:'s3',x:-170,z:-180,cycle:24,green:11,yellow:3.5,offset:16},
  {id:'s4',x:400,z:-180,cycle:24,green:11,yellow:3.5,offset:4}
];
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
export function project(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(len*len),0,1);return {x:a[0]+dx*t,z:a[1]+dz*t,t,len,dist:Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t),dx:dx/len,dz:dz/len};}
export function nearestRoad(x,z){let best=null;for(const r of roads){const p=project(x,z,r.a,r.b);const edge=p.dist-r.w/2;if(!best||edge<best.edge)best={...p,...r,edge};}return best;}
/* 정류장 정의: [이름, 구간, 구간 내 위치, 장소종류, 옵션]
   median:true → 버스중앙차로의 중앙 승강장 정차(간선 101) */
function route(id,no,name,color,path,stopDefs,desc){let total=0;const segs=[];for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);segs.push({a,b,len,start:total});total+=len;}const stops=stopDefs.map((def,i)=>{const [sName,seg,t,place='terminal',opts={}]=def;const s=segs[seg],dx=(s.b[0]-s.a[0])/s.len,dz=(s.b[1]-s.a[1])/s.len,ox=s.a[0]+dx*s.len*t,oz=s.a[1]+dz*s.len*t,r=nearestRoad(ox,oz);const median=!!opts.median,lane=median?2.0:r.w/4,curbOff=median?4.6:r.w/2+1.4;return {name:sName,seg,t,place,median,x:ox-dz*lane,z:oz+dx*lane,curbX:ox-dz*curbOff,curbZ:oz+dx*curbOff,dx,dz,at:s.start+s.len*t,terminal:i===stopDefs.length-1};});return {id,no,name,color,path,segs,total,stops,desc};}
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
],'약 1.6 km · 3개 정류장 · 터미널 승차홈·톨게이트·고속도로')};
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

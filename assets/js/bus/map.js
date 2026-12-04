export const roads=[];
const add=(a,b,w=12,type='city')=>roads.push({a,b,w,type});
const row=[-420,-300,-180,-60,60,180,300,420], west=[-650,-530,-410,-290,-170,-50], east=[280,400,520,640,760];
for(const z of row){for(let i=1;i<west.length;i++)add([west[i-1],z],[west[i],z],z===180?24:z===-180?18:12,z===180?'highway':'city');for(let i=1;i<east.length;i++){if(z===-300&&i>=2)continue;add([east[i-1],z],[east[i],z],z===180?24:z===-180?18:12,z===180?'highway':'city');}}
for(const x of [...west,...east])for(let i=1;i<row.length;i++){if(x>=520&&row[i]<=-180)continue;add([x,row[i-1]],[x,row[i]],x===-650||x===640?16:12);}
add([-50,-180],[280,-180],18,'bridge');add([-50,180],[280,180],24,'highway');
for(const x of [-590,-470,-350]){add([x,-420],[x,-300],7,'alley');add([x,-300],[x,-180],7,'alley');}
for(const z of [-360,-240]){add([-650,z],[-530,z],7,'alley');add([-530,z],[-410,z],7,'alley');add([-410,z],[-290,z],7,'alley');}
// Irregular old town: bends and angled streets replace the grid.
const old=[ [400,-420],[465,-365],[550,-390],[620,-325],[715,-350],[760,-420] ];
for(let i=1;i<old.length;i++)add(old[i-1],old[i],9,'old');
for(const [a,b] of [[[400,-300],[465,-365]],[[465,-365],[492,-260]],[[492,-260],[520,-180]],[[550,-390],[565,-260]],[[565,-260],[640,-180]],[[620,-325],[565,-260]],[[620,-325],[715,-245]],[[715,-245],[760,-180]],[[715,-350],[715,-245]],[[492,-260],[565,-260]],[[565,-260],[715,-245]]])add(a,b,9,'old');
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function project(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(len*len),0,1);return {x:a[0]+dx*t,z:a[1]+dz*t,t,len,dist:Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t),dx:dx/len,dz:dz/len};}
export function nearestRoad(x,z){let best=null;for(const r of roads){const p=project(x,z,r.a,r.b);const edge=p.dist-r.w/2;if(!best||edge<best.edge)best={...p,...r,edge};}return best;}
function route(id,no,name,color,path,stopDefs,desc){let total=0;const segs=[];for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);segs.push({a,b,len,start:total});total+=len;}const stops=stopDefs.map(([name,seg,t],i)=>{const s=segs[seg],dx=(s.b[0]-s.a[0])/s.len,dz=(s.b[1]-s.a[1])/s.len,x=s.a[0]+dx*s.len*t,z=s.a[1]+dz*s.len*t,r=nearestRoad(x,z),lane=r.w/4;return {name,seg,t,x:x-dz*lane,z:z+dx*lane,curbX:x-dz*(r.w/2+1.4),curbZ:z+dx*(r.w/2+1.4),dx,dz,at:s.start+s.len*t,terminal:i===stopDefs.length-1};});return {id,no,name,color,path,segs,total,stops,desc};}
export const routes={
trunk:route('trunk','101','간선버스',0x1e65bb,[[-650,-180],[-50,-180],[280,-180],[640,-180],[640,60]], [['서부 차고지',0,.045],['중앙시장',0,.40],['시청·광장',0,.76],['강변대교 동단',2,.13],['동부역',2,.77],['동부 종점',3,.87]],'약 1.5 km · 6개 정류장 · 도심 대로와 강변대교'),
village:route('village','마을 03','마을버스',0x24854d,[[400,-420],[465,-365],[492,-260],[565,-260],[620,-325],[715,-350],[715,-245],[760,-180],[640,-180],[640,-60]], [['구도심 입구',0,.15],['언덕 주택가',1,.43],['작은 도서관',2,.52],['구시장',4,.50],['초등학교',5,.55],['마을회관',7,.55],['마을 종점',8,.80]],'약 0.9 km · 7개 정류장 · 구도심의 좁고 굽은 골목'),
express:route('express','9001','고속버스',0xbb394b,[[-650,60],[-650,180],[-50,180],[280,180],[640,180],[640,300]], [['서부 고속터미널',0,.25],['동부 고속터미널',4,.75]],'약 1.5 km · 2개 터미널 · 톨게이트와 고속도로')};
export function routePosition(r,d){const s=r.segs.find(v=>d<=v.start+v.len)||r.segs.at(-1),t=clamp((d-s.start)/s.len,0,1),dx=(s.b[0]-s.a[0])/s.len,dz=(s.b[1]-s.a[1])/s.len;return {x:s.a[0]+dx*s.len*t,z:s.a[1]+dz*s.len*t,dx,dz};}
export function routeProject(r,x,z,near=0){let best;for(const s of r.segs){const p=project(x,z,s.a,s.b),at=s.start+p.t*s.len,weight=p.dist+Math.min(60,Math.abs(at-near)*.06);if(!best||weight<best.weight)best={...p,at,weight};}return best;}
export const toll={x:-405,z:180};

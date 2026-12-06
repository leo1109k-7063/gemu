/* ==========================================================================
   gemu 버스 — 도시 지도 (v5)
   ─ 도시 영역: x -1150 ~ +1350 / z -850 ~ +850
   ─ 도로는 '링크(폴리라인)' 단위로 깔고, 교차점에서 잘라 그린다.
     (겹침·z-fighting 0건의 근거: 세그먼트는 교차로 안쪽을 비우고,
      교차로는 전용 패치가 덮는다)
   ─ 계획구역 2곳(서부·동남 신도시)만 정사각 격자, 나머지는 곡선·사선·
     Y자·오거리의 비정형 도로망
   ─ 고속도로는 신호 없는 본선, 교차 도로는 y≈7m 고가, IC는 실제 주행
     가능한 곡선 램프 + 합류/분류 차로
   ========================================================================== */

/* 도로 위계 — 골목 2차로 / 시내 4차로 / 대로 6차로 / 간선 8차로 / 고속 8차로+갓길 */
export const ROAD_W={alley:7,old:9,city:16,avenue:20,trunk:24,highway:32,bridge:24,depot:12,ramp:7.4,service:11};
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
/* Catmull-Rom 폴리라인 샘플러 */
export function sampleCurve(pts,step=16){
  const out=[];const P=[pts[0],...pts,pts[pts.length-1]];
  for(let i=1;i<P.length-2;i++){
    const segLen=Math.hypot(P[i+1][0]-P[i][0],P[i+1][1]-P[i][1]);
    const n=Math.max(1,Math.round(segLen/step));
    for(let k=0;k<n;k++)out.push(catmull(P[i-1],P[i],P[i+1],P[i+2],k/n));
  }
  out.push(pts[pts.length-1]);
  return out;
}

/* ==========================================================================
   링크 — 폴리라인 하나가 도로 하나. y 프로파일(고가·램프)을 가질 수 있다.
   ========================================================================== */
export const links=[];
export const roads=[];
let linkSeq=0;
function addLink(pts,w,type,opt={}){
  const id=linkSeq++;
  const sampled=opt.preSampled?pts:sampleCurve(pts,opt.step||16);
  const clean=[];
  for(const p of sampled){
    const last=clean[clean.length-1];
    if(!last||Math.hypot(p[0]-last[0],p[1]-last[1])>.5)clean.push([+p[0],+p[1]]);
  }
  if(clean.length<2)clean.push([clean[0][0]+1,clean[0][1]]);
  // 누적 거리 → 고도 프로파일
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
    if(crossD!=null)autoElev=[[0,0],[crossD-95,0],[crossD-32,highway.deckY],[crossD+32,highway.deckY],[crossD+95,0],[total,0]];
  }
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
  const L={id,pts:clean,w,type,acc,name:opt.name||'',busLane:!!opt.busLane,noSidewalk:!!opt.noSidewalk,
    bridge:!!opt.bridge,ramp:!!opt.ramp,total,elev:yAt,segs:[],from:clean[0],to:clean[clean.length-1]};
  for(let i=1;i<clean.length;i++){
    const a=clean[i-1],b=clean[i];
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(len<.4)continue;
    const seg={id:roads.length,a,b,w,type,link:L,i,len,y0:yAt(acc[i-1]),y1:yAt(acc[i]),cuts:[],busLane:L.busLane,bridge:L.bridge,ramp:L.ramp};
    roads.push(seg);L.segs.push(seg);
  }
  links.push(L);
  return L;
}
const L=(pts,w,type,opt)=>addLink(pts,w,type,opt);
const grid=(cols,rows,w,fn)=>{for(const z of rows)for(let i=1;i<cols.length;i++)fn([cols[i-1],z],[cols[i],z],w);for(const x of cols)for(let i=1;i<rows.length;i++)fn([x,rows[i-1]],[x,rows[i]],w);};

/* ==========================================================================
   1) 서부 신도시 — 계획구역(정사각 격자). 여기만 규칙적이다.
   ========================================================================== */
const nwCols=[-1140,-1020,-900,-780,-680],nwRows=[-800,-690,-580,-470];
grid(nwCols,nwRows,ROAD_W.city,([ax,az],[bx,bz],w)=>{
  const isAve=(ax===-1020&&bx===-1020)||(az===-580&&bz===-580);
  L([[ax,az],[bx,bz]],isAve?ROAD_W.avenue:ROAD_W.city,'city',{name:isAve?'신도시 대로':''});
});
L([[-1020,-470],[-1020,-420],[-1020,-300],[-1020,-180]],ROAD_W.trunk,'trunk',{name:'신도시 간선',busLane:true});

/* ==========================================================================
   2) 동남 신도시 — 계획구역(정사각 격자)
   ========================================================================== */
const seCols=[880,1000,1120,1260,1330],seRows=[360,480,600,720,800];
grid(seCols,seRows,ROAD_W.city,([ax,az],[bx,bz])=>{L([[ax,az],[bx,bz]],ROAD_W.city,'city');});
L([[1120,360],[1120,180]],ROAD_W.avenue,'city',{name:'동남대로'});
L([[1000,360],[1000,180]],ROAD_W.city,'city');

/* ==========================================================================
   3) 중심 대로 — 정직선 간선 101(중앙버스전용차로) + 도심 대로
   ========================================================================== */
/* 간선 101: 서부 차고지 → 시청 → 동부역 → 동남 신도시. 교량 구간은 별도 y 없음 */
const trunkX=[-1140,-1020,-880,-726,-592,-478,-350,-150,-50,120,280,420,640,820,1000,1200,1330];
for(let i=1;i<trunkX.length;i++){
  const a=[trunkX[i-1],-180],b=[trunkX[i],-180];
  const riverSeg=(trunkX[i-1]<280&&trunkX[i]>0);
  L([a,b],ROAD_W.trunk,'bridge',{busLane:true,name:'간선 101',bridge:riverSeg,noSidewalk:riverSeg});
}
/* 도심 대로 A(z=-60) · B(z=-300) — 비정형: 강 동쪽에서 살짝 꺾인다 */
L([[-650,-60],[-450,-60],[-150,-60],[120,-60],[300,-64],[520,-60],[700,-70],[820,-96]],ROAD_W.avenue,'city',{name:'중앙대로'});
L([[-650,-300],[-420,-300],[-150,-300],[120,-300],[330,-296],[520,-300],[700,-288],[820,-320]],ROAD_W.city,'city');
/* 종단 대로 C(x=-50) · D(x=520) — 고속도로 구간은 자동 고가 */
L([[-50,-560],[-50,-420],[-50,-300],[-50,-180],[-50,-60],[-46,120],[-50,300],[-50,420],[-44,640]],ROAD_W.city,'city',{name:'중앙로'});
L([[520,-560],[520,-420],[520,-300],[520,-180],[520,-60],[516,120],[520,300],[520,420],[526,640]],ROAD_W.city,'city');
/* 중앙IC 교차로 — 도심과 남부를 잇는 종단로 */
L([[-150,-60],[-150,60],[-150,180],[-150,300],[-150,540],[-150,780]],ROAD_W.avenue,'city',{name:'중앙IC길'});

/* ==========================================================================
   4) 강변 간선 — 강을 따라 흐르는 곡선 (강변북로 / 올림픽대로)
   ========================================================================== */
export const riverRoadW=L([[-52,-850],[-38,-640],[-60,-430],[-36,-220],[-58,-10],[-34,200],[-56,420],[-38,640],[-52,850]],ROAD_W.trunk,'trunk',{name:'강변북로'});
export const riverRoadE=L([[298,-850],[314,-660],[290,-440],[318,-230],[294,-20],[320,210],[296,430],[316,650],[300,850]],ROAD_W.trunk,'trunk',{name:'올림픽대로'});

/* ==========================================================================
   5) 구도심(동부) — 굽은 골목·사선·Y자
   ========================================================================== */
L([[400,-420],[470,-372],[556,-392],[622,-330],[712,-352],[760,-420]],ROAD_W.old,'old',{name:'구도심길'});
L([[470,-372],[492,-266],[520,-180]],ROAD_W.old,'old');
L([[556,-392],[566,-262],[640,-180]],ROAD_W.old,'old');
L([[622,-330],[566,-262]],ROAD_W.old,'old');
L([[622,-330],[712,-244],[760,-180]],ROAD_W.old,'old');
L([[712,-244],[712,-352]],ROAD_W.old,'old');
L([[492,-266],[566,-262]],ROAD_W.old,'old');
L([[566,-262],[712,-244]],ROAD_W.old,'old');
L([[492,-266],[430,-200],[452,-120]],ROAD_W.alley,'alley');
L([[452,-120],[540,-84],[660,-96]],ROAD_W.alley,'alley');
/* 구도심 북쪽 곡선 골목 */
L([[760,-420],[806,-498],[700,-566],[598,-540],[520,-620],[430,-600],[378,-522],[400,-420]],ROAD_W.old,'old');
L([[712,-352],[802,-300],[820,-240],[806,-180]],ROAD_W.old,'old');
L([[520,-180],[560,-118],[540,-62]],ROAD_W.old,'old');

/* ==========================================================================
   6) 서부 구도심 — 신도시와 도심 사이 곡선 주거지
   ========================================================================== */
L([[-650,-560],[-540,-600],[-430,-540],[-330,-600],[-220,-560],[-130,-610],[-52,-560]],ROAD_W.city,'city');
L([[-650,-680],[-540,-720],[-430,-660],[-330,-720],[-220,-680],[-120,-730],[-50,-680]],ROAD_W.city,'city');
L([[-650,-680],[-650,-800]],ROAD_W.alley,'alley');
L([[-50,-680],[-50,-560]],ROAD_W.city,'city');
L([[-540,-600],[-432,-660]],ROAD_W.alley,'alley');
L([[-330,-600],[-330,-720]],ROAD_W.alley,'alley');
L([[-130,-610],[-130,-730]],ROAD_W.alley,'alley');
/* 시청 앞 광장 삼거리를 만드는 사선 */
L([[-350,-300],[-350,-180],[-252,-96],[-150,-60]],ROAD_W.city,'city');

/* ==========================================================================
   7) 산자락 우회도로(서쪽) — 완만한 곡선 + 헤어핀
   ========================================================================== */
export const mountainPass=L([[-1140,-40],[-1040,58],[-1092,190],[-960,300],[-1012,440],[-880,520],[-760,498]],ROAD_W.old,'old',{name:'산자락길'});
L([[-1140,-180],[-1140,-40]],ROAD_W.old,'old');
L([[-880,520],[-880,660],[-650,660]],ROAD_W.old,'old');
L([[-760,498],[-650,560],[-650,660]],ROAD_W.old,'old');

/* ==========================================================================
   8) 남부 주거지 + 공항 진입
   ========================================================================== */
const sCols=[-680,-520,-350,-200,-60],sRows=[540,660,780];
for(const z of sRows)for(let i=1;i<sCols.length;i++)L([[sCols[i-1],z],[sCols[i],z]],ROAD_W.city,'city');
for(const x of sCols)L([[x,420],[x,540],[x,660]],ROAD_W.city,'city');
L([[-520,660],[-520,780]],ROAD_W.old,'old');
L([[-200,660],[-200,780]],ROAD_W.old,'old');
L([[-350,780],[-60,780]],ROAD_W.old,'old');
/* 공항(Airport) 진입로 — 남서쪽 */
L([[-1140,700],[-1020,700],[-950,760],[-880,780]],ROAD_W.avenue,'city',{name:'공항대로'});
L([[-1020,700],[-1020,660]],ROAD_W.city,'city');

/* ==========================================================================
   9) 동북 지구 — 대학가. 격자 + 사선 대학로가 X자
   ========================================================================== */
const neCols=[820,940,1060,1180,1300],neRows=[-800,-690,-580,-470];
grid(neCols,neRows,ROAD_W.city,([ax,az],[bx,bz])=>L([[ax,az],[bx,bz]],ROAD_W.city,'city'));
L([[820,-470],[940,-690]],ROAD_W.avenue,'city',{name:'대학로'});
L([[1060,-690],[1180,-470]],ROAD_W.city,'city');
L([[1300,-470],[1300,-180]],ROAD_W.city,'city');
L([[820,-470],[820,-180]],ROAD_W.city,'city');

/* ==========================================================================
   10) 고속도로 + 입체교차로(IC)
   본선: 신호 없는 왕복 8차로. 교차 도로는 y=7.0 고가로 완전 분리.
   IC: 다이아몬드형 곡선 램프 4개. 실제 주행 가능한 폭 7.4m·구배 프로파일.
   ========================================================================== */
export const highwayIC=[
  {x:-880,z:highway.z,tag:'서부IC'},
  {x:-150,z:highway.z,tag:'중앙IC'},
  {x:520,z:highway.z,tag:'동부IC'},
  {x:1260,z:highway.z,tag:'동남IC'}
];
/* 본선 3구간(강 교량 구간 포함) */
L([[-1150,180],[-20,180],[272,180],[1350,180]],ROAD_W.highway,'highway',{name:'경부고속도로',bridge:true,noSidewalk:true,noAutoOverpass:true});
/* 신도시 대로 → 고속도로를 넘어 남부까지 (서부IC) */
L([[-880,-470],[-880,-300],[-880,-100],[-880,60],[-880,180],[-880,300],[-880,420]],ROAD_W.avenue,'city',{name:'신도시대로',noAutoOverpass:true,elev:[[0,0],[230,0],[325,highway.deckY],[385,highway.deckY],[480,0],[700,0],[890,0]]});
/* 동남 신도시 ↔ 도심 고가(동남IC) */
L([[1260,-30],[1260,90],[1260,180],[1260,270],[1260,360]],ROAD_W.avenue,'city',{name:'동남대로',noAutoOverpass:true,elev:[[0,0],[90,0],[180,highway.deckY],[240,highway.deckY],[330,0],[390,0]]});
export const overpasses=[
  {x:-880,z:180,w:ROAD_W.avenue,deckY:highway.deckY},
  {x:-150,z:180,w:ROAD_W.avenue,deckY:highway.deckY},
  {x:520,z:180,w:ROAD_W.city,deckY:highway.deckY},
  {x:1260,z:180,w:ROAD_W.avenue,deckY:highway.deckY}
];
export const ramps=[];
function diamondRamp(ic){
  const {x}=ic;
  const quad=[{sx:-1,sz:-1},{sx:1,sz:-1},{sx:-1,sz:1},{sx:1,sz:1}];
  for(const q of quad){
    const pts=[[x+q.sx*10,180+q.sz*26],[x+q.sx*40,180+q.sz*46],[x+q.sx*72,180+q.sz*62],[x+q.sx*108,180+q.sz*52],[x+q.sx*142,180+q.sz*18],[x+q.sx*158,180+q.sz*8]];
    const curvePts=sampleCurve(pts,10);
    let total=0;const acc=[0];
    for(let i=1;i<curvePts.length;i++){total+=Math.hypot(curvePts[i][0]-curvePts[i-1][0],curvePts[i][1]-curvePts[i-1][1]);acc.push(total);}
    const elev=[[0,highway.deckY-0.15],[total*.30,highway.deckY-1.4],[total*.62,2.6],[total*.9,0.24],[total,0.16]];
    const lk=L(curvePts,ROAD_W.ramp,'ramp',{preSampled:true,elev,name:`${ic.tag} 램프`,bridge:true,noSidewalk:true,noAutoOverpass:true});
    ramps.push({link:lk,ic,sx:q.sx,sz:q.sz});
  }
}
for(const ic of highwayIC)diamondRamp(ic);

/* 고속도로 진출입 연결로(터미널·물류) */
L([[-1088,120],[-1044,120],[-1044,180]],ROAD_W.city,'city');
L([[1240,236],[1240,180]],ROAD_W.city,'city');

/* ==========================================================================
   11) 다리 — 남북 4개 (강 위)
   ========================================================================== */
L([[-50,-560],[120,-560],[298,-560]],ROAD_W.city,'bridge',{bridge:true,noSidewalk:true});
L([[-50,420],[120,420],[298,420]],ROAD_W.city,'bridge',{bridge:true,noSidewalk:true});
L([[-38,-640],[130,-640],[314,-640]],ROAD_W.avenue,'bridge',{bridge:true,noSidewalk:true});
L([[300,640],[-40,640]],ROAD_W.city,'bridge',{bridge:true,noSidewalk:true});

/* ==========================================================================
   12) 차고지·골목·터널
   ========================================================================== */
export const depot={x:-760,z:-252,w:150,d:112,gate:{x:-736,z:-190},accessRoad:{a:[-790,-180],b:[-690,-180],w:12}};
L([depot.accessRoad.a,depot.accessRoad.b],depot.accessRoad.w,'depot');
for(const x of [-590,-470,-350]){L([[x,-420],[x,-300]],7,'alley');L([[x,-300],[x,-180]],7,'alley');}
for(const z of [-360,-240])for(const [x0,x1] of [[-650,-530],[-530,-410],[-410,-290]])L([[x0,z],[x1,z]],7,'alley');
L([[-650,-300],[-604,-250],[-650,-200]],7,'alley');
L([[-470,-300],[-430,-250],[-470,-200]],7,'alley');

/* ==========================================================================
   교차로 검출 — 세그먼트 교차 + 공유 끝점(삼거리). 잘라 그리기용 반경 포함.
   ========================================================================== */
export const intersections=[];
const taken=[];
const nodeMap=new Map();
const key=(x,z)=>Math.round(x/2.5)+','+Math.round(z/2.5);
for(const r of roads){for(const p of [r.a,r.b]){const k=key(p[0],p[1]);let a=nodeMap.get(k);if(!a)nodeMap.set(k,a=[]);a.push(r);}}
const CYCLE=46,GREEN=19,YELLOW=3;
function pushJunction(j){
  if(taken.some(p=>Math.abs(p.x-j.x)<9&&Math.abs(p.z-j.z)<9))return null;
  taken.push({x:j.x,z:j.z});
  j.id='i'+intersections.length;
  j.cycle=CYCLE;j.green=GREEN;j.yellow=YELLOW;
  j.offset=((((-j.x*.07-j.z*.03)%CYCLE)+CYCLE)%CYCLE);
  intersections.push(j);
  return j;
}
const segInt=(a,b,c,d)=>{
  const rx=b[0]-a[0],rz=b[1]-a[1],sx=d[0]-c[0],sz=d[1]-c[1];
  const den=rx*sz-rz*sx;if(Math.abs(den)<1e-8)return null;
  const t=((c[0]-a[0])*sz-(c[1]-a[1])*sx)/den,u=((c[0]-a[0])*rz-(c[1]-a[1])*rx)/den;
  if(t<-1e-4||t>1+1e-4||u<-1e-4||u>1+1e-4)return null;
  return {t,u,x:a[0]+rx*t,z:a[1]+rz*t};
};
const sameLink=(r1,r2)=>r1.link===r2.link;
/* 끝점 공유(삼거리·사거리) — 격자 전체가 여기서 처리된다 */
for(const [,arr] of nodeMap){
  const uniq=[];for(const r of arr)if(!uniq.includes(r))uniq.push(r);
  if(uniq.length<2)continue;
  const p=uniq[0].a[0]===uniq[0].b[0]?null:null;
  // 공유점 좌표
  let px=null,pz=null;
  for(const r of uniq)for(const q of [r.a,r.b])if(!px&&nodeMap.get(key(q[0],q[1]))&&uniq.includes(r)){px=q[0];pz=q[1];}
  if(px==null)continue;
  const at=uniq.filter(r=>project(px,pz,r.a,r.b).dist<1.2&&r.len>6);
  if(at.length<2)continue;
  const a0=at[0],b0=at[1];
  const ua=[(a0.b[0]-a0.a[0])/a0.len,(a0.b[1]-a0.a[1])/a0.len],ub=[(b0.b[0]-b0.a[0])/b0.len,(b0.b[1]-b0.a[1])/b0.len];
  if(Math.abs(ua[0]*ub[0]+ua[1]*ub[1])>.99)continue;
  if(a0.type==='highway'||b0.type==='highway'||a0.ramp||b0.ramp)continue;
  if(Math.min(a0.w,b0.w)<8)continue;
  const j=pushJunction({x:+px.toFixed(2),z:+pz.toFixed(2),w1:a0.w,w2:b0.w,d1:ua,d2:ub,roads:[],light:true});
  if(!j)continue;
  const rr=[];
  for(const r of at.slice(0,4)){
    const pr=project(px,pz,r.a,r.b);
    rr.push({road:r,t:pr.t});
    r.cuts.push({t:pr.t,r:Math.max(r.w,a0.w,b0.w)/2+1.6,j});
    (r.xs||(r.xs=[])).push({L:j,t:pr.t});
  }
  j.roads=rr;
}
/* 세그먼트 교차 — 곡선·사선이 만나는 곳 */
for(let i=0;i<roads.length;i++){
  const r1=roads[i];if(r1.len<10)continue;
  for(let j=i+1;j<roads.length;j++){
    const r2=roads[j];
    if(sameLink(r1,r2))continue;
    if(r2.len<10)continue;
    if(Math.abs(r1.a[0]-r2.a[0])>200&&Math.abs(r1.a[0]-r2.b[0])>200)continue;
    const u1=[(r1.b[0]-r1.a[0])/r1.len,(r1.b[1]-r1.a[1])/r1.len];
    const u2=[(r2.b[0]-r2.a[0])/r2.len,(r2.b[1]-r2.a[1])/r2.len];
    if(Math.abs(u1[0]*u2[0]+u1[1]*u2[1])>.995)continue;
    const hit=segInt(r1.a,r1.b,r2.a,r2.b);if(!hit)continue;
    if(Math.min(r1.w,r2.w)<8)continue;
    if([r1.type,r2.type].includes('highway'))continue;      // 고속도로는 무신호 입체
    if(r1.ramp||r2.ramp)continue;
    // 이미 끝점에서 만난 교차로는 건너뛴다
    const nearEnd=(r1.len-hit.t*r1.len<4||hit.t*r1.len<4)&&(r2.len-hit.u*r2.len<4||hit.u*r2.len<4);
    if(nearEnd)continue;
    const jj=pushJunction({x:+hit.x.toFixed(2),z:+hit.z.toFixed(2),w1:r1.w,w2:r2.w,d1:u1,d2:u2,
      roads:[{road:r1,t:hit.t},{road:r2,t:hit.u}],light:true});
    if(!jj)continue;
    const rad=Math.max(r1.w,r2.w)/2+1.7;
    r1.cuts.push({t:hit.t,r:rad,j:jj});r2.cuts.push({t:hit.u,r:rad,j:jj});
    (r1.xs||(r1.xs=[])).push({L:jj,t:hit.t});
    (r2.xs||(r2.xs=[])).push({L:jj,t:hit.u});
  }
}
/* 고가·램프가 지나는 교차로는 신호 없이 통과(입체) */
for(const j of intersections){
  if(j.roads.some(o=>o.road.y0>1.2||o.road.y1>1.2)){j.light=false;j.elevated=true;}
}
for(const r of roads)if(r.xs)r.xs.sort((a,b)=>a.t-b.t);
export const medianLane={z:-180,width:0,segments:[]};
export const stopLineOffset=11.2;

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
export function nearestRoad(x,z){let best=null;for(const r of roads){const p=project(x,z,r.a,r.b);const edge=p.dist-r.w/2;if(!best||edge<best.edge)best={...p,...r,edge};}return best;}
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
    const [sName,d,place='terminal',opts={}]=def;
    const pos=pAt(d);
    const median=!!opts.median;
    const side=opts.side||1;
    const off=(median?2.0:pos.roadWidth/2+1.6)*side;
    const rx=-pos.dz,rz=pos.dx;
    const busOff=median?3.3:off*.45;
    return {name:sName,place,median,d,side,at:d,x:pos.x+rx*busOff,z:pos.z+rz*busOff,
      curbX:pos.x+rx*off,curbZ:pos.z+rz*off,dx:pos.dx,dz:pos.dz,
      terminal:i===stopDefs.length-1,routeId:id};
  });
  return {id,no,name,color,path,pts,segs,total,stops,desc};
}
const R=[];
/* 간선 101 — 중앙버스전용차로. 정류장은 중앙섬 승강장 */
R.push(makeRoute('trunk','101','간선버스',0x1e65bb,[[-790,-180],[1330,-180]],[
  ['서부 차고지',44,'terminal',{side:-1}],
  ['아파트 1단지',420,'apartment',{median:true}],
  ['중앙시장',760,'market',{median:true}],
  ['서부 경찰서 앞',1010,'company',{median:true}],
  ['회사·시청광장',1270,'company',{median:true}],
  ['대학교',1560,'university',{median:true}],
  ['동부역',1810,'company',{median:true}],
  ['동남신도시 입구',1990,'company',{median:true}],
  ['동부 종점',2090,'terminal',{median:true}]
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
/* 고속 9001 — 고속터미널·IC·고속도로 */
R.push(makeRoute('express','9001','고속버스',0xbb394b,[[-1088,120],[-1044,120],[-1044,180],[-20,180],[272,180],[1240,180],[1240,236],[1300,236]],[
  ['서부 고속터미널',70,'terminal'],
  ['중앙 나들목',900,'mountain'],
  ['동부 고속터미널',2300,'terminal']
],'약 2.5 km · 3개 정류장 · 터미널 승차홈·IC 램프·경부고속도로 8차로'));
/* 순환 01 — 도심 한 바퀴(곡선) */
R.push(makeRoute('loop','01','순환버스',0x0e8f86,[[-650,-60],[-450,-60],[-150,-60],[120,-64],[300,-120],[400,-60],[300,120],[120,300],[-150,300],[-450,300],[-650,300],[-650,-60]],[
  ['서부시장',90,'market'],
  ['시청 뒤뜰',700,'company'],
  ['중앙도서관',1500,'university'],
  ['문화의 거리',2200,'company'],
  ['순환 종점',2700,'terminal']
],'약 1.8 km · 5개 정류장 · 도심을 한 바퀴 도는 곡선 순환',{curved:true}));
/* 지선 5511 — 신도시 주거·학교·시장 */
R.push(makeRoute('branch','5511','지선버스',0x7a4fbf,[[-1020,-340],[-1020,-180],[-880,-180],[-880,-300],[-780,-300],[-780,-470],[-900,-470],[-900,-580],[-1020,-580],[-1140,-580],[-1140,-470]],[
  ['신도시 센터',90,'company'],
  ['신도시 아파트',400,'apartment'],
  ['아파트 1단지',760,'apartment'],
  ['푸른초등학교',1050,'school'],
  ['새솔시장',1290,'market'],
  ['새솔아파트',1520,'apartment'],
  ['한빛고등학교',1780,'school'],
  ['북문시장',2050,'market']
],'약 1.9 km · 8개 정류장 · 서부 신도시·주거단지·학교·시장을 잇는 지선'));
/* 심야 N62 — 강을 두 번 건너는 순환 */
R.push(makeRoute('night','N62','심야버스',0x2b3b8f,[[-650,-180],[120,-180],[298,-180],[298,-60],[520,-60],[520,-180],[640,-180],[640,420],[520,420],[298,420],[120,420],[-50,420],[-50,-60],[-150,-60],[-450,-60],[-650,-60],[-650,-180]],[
  ['중앙시장',520,'market'],
  ['강변역',980,'company'],
  ['동부역',1400,'company'],
  ['야시장',1900,'market'],
  ['시청광장',2650,'company']
],'약 2.6 km · 5개 정류장 · 강을 두 번 건너는 야간 거점 순환'));
export const routes={};for(const r of R)routes[r.id]=r;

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
export const toll={x:-405,z:180};
export const medianStops=routes.trunk.stops.filter(s=>s.median);

/* ==========================================================================
   철도 — 지상 복선. 도시를 세로로 관통.
   ========================================================================== */
export const rail={x:-330,from:-820,to:820,stationZ:-244,
  dip:{from:140,to:220,y:-2.4},viaduct:{from:-820,to:-620,y:6.2},tunnel:{from:690,to:820}};
export const railDipY=z=>{
  const d=rail.dip;if(z>=d.from&&z<=d.to){const m=(d.from+d.to)/2,h=(d.to-d.from)/2,t=Math.abs(z-m)/h;return d.y*(1-t*t);}
  const v=rail.viaduct;if(z>=v.from&&z<=v.to){const a=Math.max(0,Math.min(1,(z-v.from)/40)),b=Math.max(0,Math.min(1,(v.to-z)/40));return v.y*Math.min(a,b);}
  return 0;
};
export const railCrossings=[{z:-180},{z:420}];
export const tunnel={x:-592,to:-545,z:-180,halfW:11.4,height:7.2};

/* ==========================================================================
   지하철 — 3개 노선, 부드러운 커브. 도시 전역에 고르게.
   ========================================================================== */
export const metroLines=[
  {id:'L1',no:'1',name:'1호선 청파선',color:0x0052a4,
   path:[[-1090,-700],[-1000,-560],[-880,-420],[-700,-330],[-520,-300],[-330,-268],[-120,-300],[-60,-180],[60,-120],[280,-160],[430,-200],[560,-140],[700,-60],[880,40],[1060,180],[1200,340]],
   stations:['북서 차량기지','산자락역','서부신도시역','구청역','청파역','중앙역','시청역','강변북역','한빛대역','동부역','백화점역','동남신도시역']},
  {id:'L2',no:'2',name:'2호선 한빛순환선',color:0x00a84d,
   path:[[-350,-300],[-150,-330],[120,-330],[330,-260],[520,-300],[640,-180],[700,0],[620,180],[460,300],[240,340],[-20,330],[-260,260],[-420,120],[-460,-90],[-430,-240],[-350,-300]],
   stations:['충무로역','청파역','중앙시장역','시청역','동부역','성수역','운동장역','강변역','대학역','남문역','문화의거리역','서부시장역']},
  {id:'L3',no:'3',name:'3호선 강변선',color:0xef7c1c,
   path:[[-1140,60],[-980,60],[-820,20],[-650,-40],[-450,-60],[-260,-90],[-60,-120],[120,-60],[280,20],[420,60],[520,-20],[620,-60],[760,-120],[900,-120],[1040,-40],[1180,80],[1330,180]],
   stations:['서부공원역','과학관역','신도시남역','시청역','강변북역','강변역','한강역','동부역','백화점역','센트럴역','동남신도시역']}
];
/* 곡선 경로를 세그먼트로 */
for(const ln of metroLines){
  ln.curved=sampleCurve(ln.path,14);
  ln.segs=[];let total=0;
  for(let i=1;i<ln.curved.length;i++){
    const a=ln.curved[i-1],b=ln.curved[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(len<.5)continue;
    ln.segs.push({a,b,len,start:total});total+=len;
  }
  ln.total=total;
  ln.path=ln.curved;
  // 역을 경로 위 거리에 균등 배치
  const n=ln.stations.length;
  ln.stations=ln.stations.map((name,i)=>{
    const d=total*(i/(n-1))+ (i===0?0:0);
    let acc=0,st=null;
    for(const sg of ln.segs){
      if(d<=acc+sg.len||sg===ln.segs.at(-1)){
        const t=clamp((d-acc)/sg.len,0,1);
        st={x:sg.a[0]+(sg.b[0]-sg.a[0])*t,z:sg.a[1]+(sg.b[1]-sg.a[1])*t,d,
          ux:(sg.b[0]-sg.a[0])/sg.len,uz:(sg.b[1]-sg.a[1])/sg.len};
        break;
      }
      acc+=sg.len;
    }
    const type=ln.id==='L2'&&i===4?'elev':(ln.id==='L1'&&i===0?'yard':(i%4===2?'cut':'under'));
    return {name,x:+st.x.toFixed(1),z:+st.z.toFixed(1),d,type,lineId:ln.id,lineName:ln.name,lineNo:ln.no,color:ln.color,
      ux:st.ux,uz:st.uz};
  });
  // 환승역 표시
  for(const st of ln.stations){
    for(const other of metroLines){
      if(other===ln)continue;
      for(const st2 of other.stations){
        if(st.name===st2.name&&Math.hypot(st.x-st2.x,st.z-st2.z)<40){
          st.transfer=[...(st.transfer||[]),other.id];
          st.x=(st.x+st2.x)/2;st.z=(st.z+st2.z)/2;
        }
      }
    }
  }
}
export const subwayLines=metroLines.flatMap(Ln=>Ln.stations.map(st=>({name:st.name,line:Ln.name,lineNo:Ln.no,color:Ln.color,x:st.x,z:st.z,type:st.type})));
export const metroStation=(metroLines[0].stations.find(s=>s.name==='중앙역'))||metroLines[0].stations[1];

/* ==========================================================================
   대표 랜드마크 — 위치는 도시 구조에 맞춰 배치
   ========================================================================== */
export const landmarks=[
  {kind:'tower',name:'한빛 스카이타워',x:-352,z:60,w:46,d:46,icon:'🏙',night:'led',door:{x:-352,z:84}},
  {kind:'stadium',name:'한빛종합운동장',x:700,z:300,w:100,d:100,icon:'🏟',night:'flood',door:{x:700,z:352}},
  {kind:'cityhall',name:'시청사 시계탑',x:-352,z:-96,w:72,d:54,icon:'🏛',night:'clock',door:{x:-352,z:-68}},
  {kind:'mall',name:'센트럴 백화점',x:900,z:-64,w:92,d:74,icon:'🏬',night:'led',door:{x:900,z:-26}},
  {kind:'bridge',name:'한강 사장교 주탑',x:120,z:-180,w:100,d:34,icon:'🌉',night:'cable'},
  {kind:'observatory',name:'북악 전망타워',x:-980,z:250,w:60,d:60,icon:'🗼',night:'beacon',door:{x:-980,z:280}},
  {kind:'university',name:'한빛대학교 본관',x:338,z:-250,w:96,d:70,icon:'🎓',night:'clock',door:{x:338,z:-214}},
  {kind:'airport',name:'서남 국제공항',x:-980,z:690,w:150,d:120,icon:'✈',night:'led',door:{x:-980,z:628}}
];

/* ==========================================================================
   어린이보호구역 · 특수구역
   ========================================================================== */
export const schoolZones=[{x:-410,z:-301,w:18,d:66},{x:-290,z:-420,w:18,d:60},{x:-890,z:-560,w:18,d:60}];
export const parkZones=[
  {x:-700,z:80,w:150,d:120,name:'시민공원'},
  {x:180,z:560,w:160,d:120,name:'강변공원'},
  {x:880,z:-300,w:120,d:120,name:'대학공원'}
];

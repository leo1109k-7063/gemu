import {clamp,nearestRoad,routeProject,routePosition,toll,intersections,stopLineOffset,CITY,river} from './map.js?v=20261223bushq3';
export const prices={adult:1500,student:900,child:550};
export const typeName={adult:'일반',student:'청소년',child:'어린이'};
/* ==========================================================================
   차종 — 차체 크기·정원·주행 특성이 실제 3D와 시뮬레이션에 함께 반영된다.
   recommend: 노선 규모별 추천 차종
   ========================================================================== */
export const BUS_TYPES=[
  {id:'mini',name:'현대 카운티 마을버스',short:'소형',model:'현대 카운티',modelEn:'COUNTY',maker:'현대자동차',fuel:'디젤',engine:'2.5 디젤 170마력',len:7.6,width:2.18,height:2.86,floor:.62,capacity:22,visible:12,seats:11,seatLayout:'2+1',maxSpeed:78,accel:2.7,steer:.64,wheelbase:4.4,livery:'village',desc:'골목길에 강한 7.6m 소형차 · 현대 카운티 (디젤)'},
  {id:'mid',name:'뉴 슈퍼 에어로시티 지선버스',short:'중형',model:'뉴 슈퍼 에어로시티',modelEn:'NEW SUPER AERO CITY',maker:'현대자동차',fuel:'CNG',engine:'CNG 290마력',len:9.4,width:2.4,height:3.06,floor:.66,capacity:45,visible:18,seats:23,seatLayout:'2+2',maxSpeed:90,accel:2.3,steer:.55,wheelbase:5.1,livery:'branch',desc:'지선·순환에 알맞은 9.4m · 뉴 슈퍼 에어로시티 (CNG)'},
  {id:'low',name:'현대 일렉시티 저상 시내버스',short:'대형 저상',model:'일렉시티 ELEC CITY',modelEn:'ELEC CITY',maker:'현대자동차',fuel:'전기',engine:'전기 모터 250kW',len:11.4,width:2.52,height:3.16,floor:.58,capacity:72,visible:26,seats:27,seatLayout:'2+2',maxSpeed:96,accel:2.05,steer:.49,wheelbase:5.7,livery:'trunk',desc:'중앙차로 간선용 저상 11.4m · 현대 일렉시티 (전기)'},
  {id:'express',name:'현대 유니버스 우등 고속버스',short:'우등 고속',model:'유니버스 UNIVERSE',modelEn:'UNIVERSE',maker:'현대자동차',fuel:'디젤',engine:'6.7 디젤 425마력',len:12.2,width:2.55,height:3.5,floor:.78,capacity:34,visible:16,seats:21,seatLayout:'2+1',maxSpeed:112,accel:2.2,steer:.46,wheelbase:6.1,livery:'express',desc:'2+1 우등석 고속 12.2m · 현대 유니버스 (디젤)'}
];
export const busTypeById=id=>BUS_TYPES.find(t=>t.id===id)||BUS_TYPES[2];
export function recommendedTypes(routeId){
  switch(routeId){
    case 'suburb':
    case 'village': return ['mini','mid'];
    case 'branch': return ['mid','low'];
    case 'loop': return ['low','mid'];
    case 'express': return ['express'];
    case 'night': return ['mid','low'];
    default: return ['low','mid'];
  }
}
export const kindName={man:'남성',woman:'여성',boy:'초등 남',girl:'초등 여',teen_boy:'중·고 남',teen_girl:'중·고 여',senior_man:'노인 남',senior_woman:'노인 여'};
export const kindType=k=>k==='teen_boy'||k==='teen_girl'?'student':k==='boy'||k==='girl'?'child':'adult';

/* ==========================================================================
   운행 시간대 — 하늘/안개/태양/가로등과 장소별 승객 수요를 함께 바꾼다.
   demand: {장소: {n: 기대 승차 묶음 수, alight: 하차 비율, mix: 구성원 비중}}
   ========================================================================== */
const P=(n,alight,mix)=>({n,alight,mix});
export const TIME_SLOTS=[
  {id:'morning',label:'출근',clock:'08:00',skyTop:0x5f9fd8,skyBottom:0xdbe9f2,fog:0xc4d8e6,fogDensity:.0015,
   sunColor:0xffe2b8,sunIntensity:2.42,sunPos:[320,120,-260],hemiSky:0xd8ebff,hemiGround:0x8b8976,hemiIntensity:2.1,exposure:1.2,lamp:.06,headlight:false,
   demand:{
     apartment:P(2.4,.08,{worker:.58,student:.22,child:.08,senior:.02,adult:.10}),
     company:P(1.0,.55,{worker:.75,adult:.20,senior:.05}),
     market:P(0.8,.25,{senior:.20,adult:.60,worker:.15,child:.05}),
     school:P(1.3,.50,{student:.50,child:.35,worker:.10,adult:.05}),
     university:P(1.5,.50,{student:.80,worker:.10,adult:.10}),
     mountain:P(0.3,.10,{senior:.50,adult:.50}),
     terminal:P(1.4,.10,{worker:.45,adult:.35,senior:.10,student:.10})
   }},
  {id:'day',label:'낮',clock:'11:30',skyTop:0x4f95de,skyBottom:0xcfe4f4,fog:0xc9dcec,fogDensity:.0014,
   sunColor:0xfff6e0,sunIntensity:2.7,sunPos:[60,300,-80],hemiSky:0xe2f0ff,hemiGround:0x8b8976,hemiIntensity:2.35,exposure:1.15,lamp:0,headlight:false,
   demand:{
     apartment:P(0.9,.25,{adult:.45,senior:.20,child:.10,worker:.15,student:.10}),
     company:P(0.7,.30,{worker:.50,adult:.35,senior:.15}),
     market:P(2.0,.30,{senior:.40,adult:.45,child:.10,worker:.05}),
     school:P(0.4,.20,{student:.30,child:.30,adult:.40}),
     university:P(1.1,.30,{student:.60,adult:.30,worker:.10}),
     mountain:P(1.8,.25,{senior:.55,adult:.40,child:.05}),
     terminal:P(1.0,.15,{adult:.55,senior:.20,worker:.15,child:.10})
   }},
  {id:'school',label:'하교',clock:'16:00',skyTop:0x6c9fd0,skyBottom:0xf0e2c8,fog:0xdccfba,fogDensity:.0015,
   sunColor:0xffe6c0,sunIntensity:2.28,sunPos:[-180,180,-300],hemiSky:0xf2e6d4,hemiGround:0x8b8068,hemiIntensity:2.05,exposure:1.2,lamp:.12,headlight:false,
   demand:{
     apartment:P(1.2,.30,{student:.30,child:.30,senior:.10,adult:.25,worker:.05}),
     company:P(0.6,.25,{worker:.60,adult:.30,senior:.10}),
     market:P(1.4,.30,{senior:.20,adult:.40,student:.25,child:.15}),
     school:P(3.4,.15,{child:.45,student:.45,adult:.10}),
     university:P(2.0,.20,{student:.85,adult:.10,worker:.05}),
     mountain:P(1.1,.20,{senior:.50,adult:.45,child:.05}),
     terminal:P(1.6,.10,{student:.30,adult:.35,worker:.20,child:.15})
   }},
  {id:'evening',label:'퇴근',clock:'18:30',skyTop:0x3c4f7a,skyBottom:0xf2a05e,fog:0xc98a64,fogDensity:.0017,
   sunColor:0xff9a55,sunIntensity:1.9,sunPos:[-520,60,-120],hemiSky:0xffd9c0,hemiGround:0x6b5a4a,hemiIntensity:1.5,exposure:1.16,lamp:.78,headlight:true,
   demand:{
     apartment:P(2.6,.60,{worker:.40,student:.20,child:.15,senior:.05,adult:.20}),
     company:P(3.2,.20,{worker:.80,adult:.17,senior:.03}),
     market:P(1.5,.30,{senior:.20,adult:.50,worker:.20,student:.10}),
     school:P(0.8,.20,{student:.30,child:.20,adult:.40,senior:.10}),
     university:P(1.6,.30,{student:.70,worker:.15,adult:.15}),
     mountain:P(0.9,.30,{senior:.50,adult:.45,child:.05}),
     terminal:P(1.9,.10,{worker:.55,adult:.35,senior:.10})
   }},
  {id:'night',label:'야간',clock:'22:00',skyTop:0x040a16,skyBottom:0x12243b,fog:0x101d30,fogDensity:.0021,
   sunColor:0xa9c4f0,sunIntensity:.72,sunPos:[240,200,160],hemiSky:0x3f5680,hemiGround:0x121820,hemiIntensity:.78,exposure:1.34,lamp:1.85,headlight:true,
   demand:{
     apartment:P(0.9,.45,{worker:.40,adult:.45,student:.10,senior:.05}),
     company:P(0.8,.10,{worker:.50,adult:.45,senior:.05}),
     market:P(0.5,.20,{adult:.60,senior:.25,worker:.15}),
     school:P(0.2,.05,{student:.40,adult:.60,worker:0,child:0,senior:0}),
     university:P(0.7,.20,{student:.60,adult:.35,worker:.05}),
     mountain:P(0.15,.05,{senior:.40,adult:.60}),
     terminal:P(0.7,.20,{adult:.55,worker:.30,senior:.15})
   }}
];
export const TIME_BY_ID=Object.fromEntries(TIME_SLOTS.map(t=>[t.id,t]));
export const slotById=id=>TIME_BY_ID[id]||TIME_SLOTS[0];

export function signalPhase(light,time){const t=((time+light.offset)%light.cycle+light.cycle)%light.cycle;return t<light.green?'green':t<light.green+light.yellow?'yellow':'red';}
/* 남북축 위상: 동서축이 녹색/황색인 동안 적색, 나머지(주기 끝 황색 제외)에 녹색 */
export function crossSignalPhase(light,time){const t=((time+light.offset)%light.cycle+light.cycle)%light.cycle;const n=light.cycle-light.green-light.yellow*2;const s=t-light.green-light.yellow;return s<0?'red':s<n?'green':s<n+light.yellow?'yellow':'red';}
export function phaseFor(light,time,axis='ew'){return axis==='ns'?crossSignalPhase(light,time):signalPhase(light,time);}
export const phaseName={green:'녹색',yellow:'황색',red:'적색'};
/* 도로 방향 벡터에 맞춰 신호 위상을 고른다 — 사선·곡선 도로도 동일하게 동작. */
export function signalForDir(L,time,vx,vz){
  const d1=L.d1||[1,0],dot=Math.abs(vx*d1[0]+vz*d1[1]);
  if(!L.light)return 'green';
  if(L.axes&&L.axes.length>2){let k=0,best=-1;L.axes.forEach((a,i)=>{const v=Math.abs(vx*a[0]+vz*a[1]);if(v>best){best=v;k=i;}});const t=((time+L.offset)%L.cycle+L.cycle)%L.cycle-k*23;return t>=0&&t<18?'green':t>=18&&t<21?'yellow':'red';}
  return dot>=.707?signalPhase(L,time):crossSignalPhase(L,time);
}
export function nextSignal(s){
  const vx=Math.sin(s.heading),vz=Math.cos(s.heading);let best=null;
  for(const L of intersections){
    if(!L.light)continue;
    const along=(L.x-s.x)*vx+(L.z-s.z)*vz;
    const lat=Math.abs((L.x-s.x)*(-vz)+(L.z-s.z)*vx);
    if(along>-6&&along<240&&lat<16&&(!best||along<best.dist))best={light:L,dist:along,phase:signalForDir(L,s.time,vx,vz),axis:'a'};
  }
  return best;
}

/* 지상 철도: 열차 위치와 건널목 차단 상태(시간 기반) */
export const RAILRUN={x:-330,crossZ:-180,from:-820,length:1640,
  trains:[{id:'ktx',speed:30,offset:0,dir:1},{id:'itx',speed:24,offset:410,dir:-1},
          {id:'mugunghwa',speed:30,offset:820,dir:1},{id:'freight',speed:24,offset:1230,dir:-1}]};
export const CROSSINGS=[{x:-330,z:-180},{x:-330,z:420}];
export function trainStates(t){
  return RAILRUN.trains.map(tr=>{
    const d=((tr.offset+t*tr.speed)%RAILRUN.length+RAILRUN.length)%RAILRUN.length;
    const z=tr.dir>0?RAILRUN.from+d:RAILRUN.from+RAILRUN.length-d;
    return {z,dir:tr.dir,id:tr.id};
  });
}
export function trainZ(t){return trainStates(t)[0].z;}
export function crossingActiveAt(z,t){return trainStates(t).some(st=>Math.abs(st.z-z)<150);}
export function crossingActive(t){return crossingActiveAt(RAILRUN.crossZ,t);}
export function crossingInfo(s){
  const vx=Math.sin(s.heading),vz=Math.cos(s.heading);let best=null;
  for(const c of CROSSINGS){
    const along=(c.x-s.x)*vx+(c.z-s.z)*vz;
    const lat=Math.abs((c.x-s.x)*(-vz)+(c.z-s.z)*vx);
    if(along>-16&&along<220&&lat<34&&(!best||along<best.dist))best={dist:along,active:crossingActiveAt(c.z,s.time),trainZ:trainZ(s.time)};
  }
  return best;
}

export function createState(route,trans,slotId='morning',typeId='low'){const s=route.stops[0];return {route,trans,slot:slotId,type:typeId,busType:busTypeById(typeId),x:s.x,z:s.z,heading:Math.atan2(s.dx,s.dz),speed:0,steer:0,gear:trans==='auto'?-2:0,rpm:800,door:[false,false],doorAnim:[0,0],signal:'off',hand:false,stopIndex:0,progress:s.at,time:0,score:100,passengers:0,boarded:0,alighted:0,revenue:0,tollPaid:false,done:false,crashCooldown:0,violations:0,redRuns:0,crossingRuns:0,prevX:s.x,prevZ:s.z,offTime:0,overTime:0,bell:false,bellT:0,missedBell:0};}
export const GEAR_RATIOS=[0,18,33,48,67,85,105];
/* 시간대별 교통량·정체 계수 (HUD·AI 차량 공용) */
export const CONGESTION={morning:{cars:1.6,city:.62,speed:.78,label:'출근 정체'},day:{cars:1.0,city:1.0,speed:1.0,label:'원활'},school:{cars:1.15,city:.92,speed:.95,label:'보통'},evening:{cars:1.75,city:.55,speed:.7,label:'퇴근 정체'},night:{cars:.4,city:1.25,speed:1.12,label:'한산'}};
export const congestionFor=id=>CONGESTION[id]||CONGESTION.day;
export function trafficStatus(level){return level<.55?'정체':level<.82?'서행':'원활';}
export function gearName(s){return s.gear===-2?'P':s.gear===-1?'R':s.gear===0?'N':s.trans==='auto'?'D'+(s.autoGear||1):String(s.gear);}
export function selectGear(s,next,clutch=false,brake=false){
 if(!Number.isInteger(next)||next<(s.trans==='auto'?-2:-1)||next>(s.trans==='auto'?1:6))return false;
 if(next===s.gear)return true;
 if((next<0||s.gear<0)&&Math.abs(s.speed)>.25)return false;
 if(s.trans==='manual'&&!clutch)return false;
 if(s.trans==='auto'&&s.gear===-2&&!brake)return false;
 s.gear=next;return true;
}
export function shift(s,d,clutch=false,brake=false){return selectGear(s,clamp(s.gear+d,s.trans==='auto'?-2:-1,s.trans==='auto'?1:6),clutch,brake);}
export function simulationMinute(start,time){const [h,m]=slotById(start).clock.split(':').map(Number);return (h*60+m+Math.floor(time/2.4))%1440;}
export function liveSlot(start,time){const m=simulationMinute(start,time);return m>=360&&m<600?'morning':m>=600&&m<900?'day':m>=900&&m<1020?'school':m>=1020&&m<1200?'evening':'night';}
export function stopDistance(s){const p=s.route.stops[s.stopIndex];return p?Math.hypot(s.x-p.x,s.z-p.z):Infinity;}
export function atStop(s){const p=s.route.stops[s.stopIndex];return !!p&&stopDistance(s)<(s.route.id==='village'?7:9)&&Math.abs(s.speed)<.38&&Math.cos(s.heading)*p.dz+Math.sin(s.heading)*p.dx>.60;}
export function roadLimit(r){return r.type==='highway'?90:r.w<10||r.type==='alley'||r.type==='old'?30:50;}

export function tick(s,input,dt,colliders=[]){
  s.time+=dt;s.crashCooldown=Math.max(0,s.crashCooldown-dt);s.prevX=s.x;s.prevZ=s.z;
  const bt=s.busType||busTypeById('low');
  const r=nearestRoad(s.x,s.z),limit=roadLimit(r),steerTarget=Number.isFinite(input.wheel)?input.wheel:(input.left?1:0)-(input.right?1:0);
  s.steer+=(steerTarget-s.steer)*Math.min(1,dt*4.5);
  const gear=s.gear,manual=s.trans==='manual',ratio=manual?([0,18,33,48,67,85,105][Math.max(0,gear)]||18):100,speedkm=Math.abs(s.speed)*3.6;
  const max=gear<0?15:manual?ratio:bt.maxSpeed,traction=gear===0||gear===-2||manual&&input.clutch?0:gear<0?-1:1,locked=s.door.some(Boolean)||s.doorAnim.some(v=>v>.04)||s.hand||gear===-2;
  let a=(input.gas&&!input.brake&&!locked?traction*(manual?bt.accel*.98-(Math.max(1,gear)-1)*.18:bt.accel)*Math.max(.08,1-speedkm/(max+5)):0);
  a-=s.speed*.014+Math.sign(s.speed)*.075;if(input.brake||locked)a-=Math.sign(s.speed)*(locked?8:5.4);
  let next=s.speed+a*dt;if((!input.gas||input.brake||locked||gear===0)&&s.speed*next<=0)next=0;if(locked&&Math.abs(next)<.25)next=0;
  s.speed=clamp(next,-15/3.6,bt.maxSpeed/3.6);s.autoGear=Math.max(1,Math.min(6,1+Math.floor(Math.abs(s.speed)*3.6/16)));
  if(Math.abs(s.speed)>.05){
    s.heading+=Math.tan(s.steer*bt.steer)*s.speed/bt.wheelbase*dt/(1+speedkm/48);
    const nx=s.x+Math.sin(s.heading)*s.speed*dt,nz=s.z+Math.cos(s.heading)*s.speed*dt;
    const wet=nx>river.x0&&nx<river.x1&&nearestRoad(nx,nz).edge>-.9,len=bt.len/2-.6;
    const hit=[-len,0,len].some(offset=>{const x=nx+Math.sin(s.heading)*offset,z=nz+Math.cos(s.heading)*offset;return colliders.some(b=>Math.abs(x-b.x)<b.w/2+1.15&&Math.abs(z-b.z)<b.d/2+1.15);});
    if(wet||hit||nx<CITY.x0+12||nx>CITY.x1-12||nz<CITY.z0+12||nz>CITY.z1-12){s.speed=0;if(!s.crashCooldown){s.score=Math.max(0,s.score-8);s.violations++;s.crashCooldown=2;return '충돌 / 도로를 벗어났습니다.';}}
    else{s.x=nx;s.z=nz;}
  }
  for(let i=0;i<2;i++)s.doorAnim[i]+=(Number(s.door[i])-s.doorAnim[i])*Math.min(1,dt*5);
  s.rpm=Math.round(800+(input.gas?450:0)+speedkm/(manual?Math.max(1,gear):Math.max(1,Math.ceil(speedkm/18)))*52);
  const p=routeProject(s.route,s.x,s.z,s.progress);s.progress=p.at;
  let warning='';
  // 신호 위반: 진행 방향의 정지선을 적색에 통과하면 감점 (사선·곡선 교차로 포함)
  const hvx=Math.sin(s.heading),hvz=Math.cos(s.heading);
  for(const L of intersections){
    if(!L.light)continue;
    const along=(L.x-s.x)*hvx+(L.z-s.z)*hvz;
    const lat=Math.abs((L.x-s.x)*(-hvz)+(L.z-s.z)*hvx);
    const stopD=Math.max(L.radius||0,L.maxW/2)+4;
    const prevAlong=(L.x-s.prevX)*hvx+(L.z-s.prevZ)*hvz;
    if(prevAlong>stopD&&along<=stopD&&lat<Math.max(L.w1,L.w2)/2+3&&Math.abs(s.speed)>.8&&signalForDir(L,s.time,hvx,hvz)==='red'){
      s.score=Math.max(0,s.score-6);s.violations++;s.redRuns++;warning='신호 위반! 적색 신호에 진입했습니다.';
    }
  }
  for(const c of CROSSINGS){
    const along=(c.x-s.x)*hvx+(c.z-s.z)*hvz;
    const lat=Math.abs((c.x-s.x)*(-hvz)+(c.z-s.z)*hvx);
    const prevAlong=(c.x-s.prevX)*hvx+(c.z-s.prevZ)*hvz;
    if(prevAlong>2&&along<=2&&lat<11&&Math.abs(s.speed)>.8&&crossingActiveAt(c.z,s.time)){s.score=Math.max(0,s.score-8);s.violations++;s.crossingRuns++;warning='건널목 통과 위반! 차단기가 내려져 있습니다.';}
  }
  if(r.edge>1.3&&Math.abs(s.speed)>1){s.offTime+=dt;if(s.offTime>3){s.offTime=0;s.score=Math.max(0,s.score-2);warning=warning||'차도를 벗어났습니다.';}}else s.offTime=0;
  /* 하차벨: 다음 정류장에서 내릴 승객이 있으면 접근 시 벨이 울리고,
     정차·하차 없이 지나치면 무정차 감점. */
  const curStop=s.route.stops[s.stopIndex];
  if(curStop&&s.stopIndex>0&&s.passengers>0&&!s.bell){
    const d=stopDistance(s);
    if(d<72&&d>4&&alightRatio(curStop,s.slot)>.10){s.bell=true;s.bellT=0;}
  }
  if(s.bell&&curStop){
    s.bellT+=dt;
    if(!atStop(s)&&s.progress>curStop.at+26&&Math.abs(s.speed)>1.2){
      s.bell=false;s.missedBell++;s.violations++;s.score=Math.max(0,s.score-5);
      warning='하차벨 무정차! 승객이 내리지 못했습니다 · 안전점수 −5';
    }
  }
  if(speedkm>limit+5){s.overTime+=dt;if(s.overTime>4){s.overTime=0;s.score=Math.max(0,s.score-2);warning=warning||'제한속도 초과';}}else s.overTime=0;
  if(s.route.id==='express'&&!s.tollPaid&&Math.abs(s.z-toll.z)<15&&Math.abs(s.x-toll.x)<8){s.tollPaid=true;s.revenue-=1200;if(speedkm>32){s.score=Math.max(0,s.score-5);warning='톨게이트 과속 · 통행료 1,200원';}else warning='하이패스 결제 · 1,200원';}
  return warning;
}
export function recover(s){const stop=s.route.stops[s.stopIndex];if(!stop)return;const p=routePosition(s.route,Math.min(s.progress,stop.at));const r=nearestRoad(p.x,p.z),lane=r.w/4;s.x=p.x-p.dz*lane;s.z=p.z+p.dx*lane;s.heading=Math.atan2(p.dx,p.dz);s.speed=0;s.score=Math.max(0,s.score-3);s.door=[false,false];s.doorAnim=[0,0];s.hand=false;}

const KIND_BY_CAT={worker:['man','man','woman'],adult:['man','woman','woman'],student:['teen_boy','teen_girl'],child:['boy','boy','girl'],senior:['senior_man','senior_woman']};
function pickKind(cat,random){const arr=KIND_BY_CAT[cat]||KIND_BY_CAT.adult;return arr[Math.min(arr.length-1,Math.floor(random()*arr.length))];}
export function demandFor(stop,slotId='morning'){const slot=slotById(slotId);return slot.demand[stop.place]||slot.demand.apartment;}
/* 장소 + 시간대에 따라 승차 묶음과 구성원(직장인/학생/어린이/노인/일반)을 만든다. */
export function groupsFor(stop,index,route,slotId='morning',random=Math.random){
  if(stop.terminal&&index===route.stops.length-1)return [];
  const p=demandFor(stop,slotId);
  let n=Math.round(p.n*(1.0+random()*1.6));
  if(route.id==='express')n=Math.round(n*.85);
  n=Math.max(0,Math.min(12,n));
  const totalW=Object.values(p.mix).reduce((a,b)=>a+b,0),groups=[];
  for(let i=0;i<n;i++){
    let r=random()*totalW,cat='adult';
    for(const k in p.mix){r-=p.mix[k];if(r<=0){cat=k;break;}}
    const kind=pickKind(cat,random),type=kindType(kind);
    let count=1;
    if((cat==='child'||cat==='student')&&random()<.42)count=2;
    else if(cat==='senior'&&random()<.4)count=2;
    else if(cat==='adult'&&random()<.22)count=2;
    const manual=(type!=='adult'||count>1)&&random()<.18;
    groups.push({type,kind,count,manual,paid:false,cat});
  }
  return groups;
}
export function alightRatio(stop,slotId='morning'){return demandFor(stop,slotId).alight;}
export function fareAmount(group){return prices[group.type]*group.count;}
export function verifyFare(group,type,count){return !!group&&group.type===type&&group.count===count;}

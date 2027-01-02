// 코스탈 서핑 풀버전(모드 3종 · 신규 장애물 · 아이템 · 크라켄 · 지그재그 게이트) 검증
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../assets/js/classic/arcade-puzzle-engine.js',import.meta.url),'utf8');
const {CoastalRun,SURF_MODES,SURF_GOAL,SURF_KRAKEN_MAX,SURF_BOOST_MAX,SURF_JUMP_DURATION}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));

function seeded(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
function wrapX(x,vx,t){const lo=6,hi=94,span=hi-lo;let p=((x-lo)+vx*t)%(2*span);if(p<0)p+=2*span;return p<=span?lo+p:lo+2*span-p;}
const plays=(o)=>o&&!o.used&&['reef','buoy','island','log','surfer','boat','whirlpool'].includes(o.type);

// ── 1. 모드 계약 ────────────────────────────────────────────────
assert.deepEqual([...SURF_MODES],['classic','endless','zigzag']);
const c0=new CoastalRun(seeded(1));
assert.equal(c0.mode,'classic');assert.equal(c0.goal,SURF_GOAL);assert.equal(c0.goal,1500);
assert.equal(c0.boosts,1);assert.equal(c0.maxBoosts,SURF_BOOST_MAX);assert.equal(c0.krakenGap,SURF_KRAKEN_MAX);
assert.equal(c0.lostReason,null);
assert.equal(new CoastalRun(seeded(1),{mode:'endless'}).goal,Infinity);
assert.equal(new CoastalRun(seeded(1),{mode:'zigzag'}).goal,Infinity);
assert.equal(new CoastalRun(seeded(1),{mode:'없는모드'}).mode,'classic');

// ── 2. 모든 장애물 · 아이템 종류가 실제로 스폰된다 ─────────────────────
function survey(mode,seed,steps){
  const run=new CoastalRun(seeded(seed),{mode});run.state='playing';
  const seen=new Set();
  for(let i=0;i<steps&&run.state==='playing';i++){
    run.invincible=2;run.krakenGap=run.krakenMax;if(i%30===0)run.lives=2;
    run.step(.05,{});
    for(const o of run.objects)seen.add(o.type);
  }
  return{run,seen};
}
const union=new Set(),endlessSeen=new Set(),zigSeen=new Set();
for(let s=1;s<=10;s++)for(const t of survey('classic',s,3000).seen)union.add(t);
for(let s=1;s<=4;s++)for(const t of survey('endless',s,1500).seen)endlessSeen.add(t);
for(let s=1;s<=6;s++)for(const t of survey('zigzag',s,1500).seen)zigSeen.add(t);
const required=['reef','buoy','island','log','surfer','boat','whirlpool','shell','ramp','boost','heart'];
for(const t of required)assert.ok(union.has(t),`classic 스폰 누락: ${t}`);
for(const t of ['island','log','surfer','boat','whirlpool','gate'])assert.ok(zigSeen.has(t),`zigzag 스폰 누락: ${t}`);
for(const t of ['island','boat','whirlpool','boost','ramp'])assert.ok(endlessSeen.has(t),`endless 스폰 누락: ${t}`);

// ── 3. 점프대: 1.15초 공중 · 공중에서 장애물 무시 · 착지 후 피격 정상 ───────
{
  const r=new CoastalRun(seeded(3));r.state='playing';
  r.objects=[{x:50,z:1,r:5,type:'ramp',used:false}];r.step(.05);
  assert.ok(r.jumpTime>0&&r.airborne);assert.equal(r.lives,3);assert.equal(r.score,0);
  assert.ok(Math.abs(r.jumpTime-SURF_JUMP_DURATION)<1e-9);
  const reef={x:50,z:r.distance+8,r:5,type:'reef',used:false};r.objects.push(reef);
  let airTime=.05;
  while(r.jumpTime>0){r.step(.05,{});airTime+=.05;}
  assert.ok(airTime>1.05&&airTime<1.25,`점프 지속 ${airTime}`);
  assert.equal(r.lives,3,'공중에서는 장애물에 맞지 않아야 한다');
  assert.equal(reef.used,true);
  r.invincible=0;
  const reef2={x:r.x,z:r.distance+8,r:5,type:'reef',used:false};r.objects=[reef2];
  for(let i=0;i<12;i++)r.step(.05,{});
  assert.equal(r.lives,2,'착지 후에는 장애물에 맞아야 한다');
}
// ── 4. 부스트: 초기 1개 · 발동/지속 · 면역 · 크라켄 따돌림 · 최대 3 ─────────
{
  const b=new CoastalRun(seeded(4));b.state='playing';
  assert.equal(b.boosts,1);
  b.step(.05,{boost:true});
  assert.equal(b.boosts,0);assert.ok(b.boostTime>0);assert.ok(b.boosting);
  b.step(.05,{boost:true});assert.equal(b.boosts,0);
  b.boosts=1;b.step(.05,{boost:true});assert.equal(b.boosts,1,'누르고 있어도 재발동하지 않는다');
  b.step(.05,{boost:false});
  for(let i=0;i<20;i++)b.step(.05,{});
  assert.ok(b.speed>45,`부스트 속도 ${b.speed}`);
  // 부스트 중 장애물 면역 + 통과 처리
  const reef={x:b.x,z:b.distance+6,r:5,type:'reef',used:false};b.objects=[reef];
  const lives=b.lives;
  for(let i=0;i<8;i++)b.step(.05,{});
  assert.equal(b.lives,lives);assert.equal(reef.used,true);
  // 크라켄 따돌림
  const k=new CoastalRun(seeded(4));k.state='playing';k.krakenGap=30;k.activateBoost();
  for(let i=0;i<20;i++)k.step(.05,{});
  assert.ok(k.krakenGap>50,`부스트 중 크라켄 거리 ${k.krakenGap}`);
  // 지속 시간
  const dur=new CoastalRun(seeded(4));dur.state='playing';assert.equal(dur.activateBoost(),true);
  let t=0;while(dur.boostTime>0){dur.step(.05,{});t+=.05;}
  assert.ok(t>2.6&&t<3.4,`부스트 잔여 ${t}`);
  assert.equal(dur.activateBoost(),false,'부스트 중에는 겹쳐 켤 수 없다');
  // 부스트 아이템 충전 + 최대 3
  const p=new CoastalRun(seeded(5));p.state='playing';
  p.objects=[{x:50,z:1,r:3.8,type:'boost',used:false}];p.step(.05);assert.equal(p.boosts,2);
  p.boosts=3;p.invincible=0;p.objects=[{x:p.x,z:p.distance+1,r:3.8,type:'boost',used:false}];p.step(.05);
  assert.equal(p.boosts,3);assert.equal(p.score,3);
}
// ── 5. 하트: 회복(최대 3) · 가득이면 보너스 점수 ───────────────────────
{
  const h=new CoastalRun(seeded(6));h.state='playing';h.lives=2;
  h.objects=[{x:50,z:1,r:3.5,type:'heart',used:false}];h.step(.05);assert.equal(h.lives,3);
  h.invincible=0;h.score=0;
  h.objects=[{x:h.x,z:h.distance+1,r:3.5,type:'heart',used:false}];h.step(.05);
  assert.equal(h.lives,3);assert.equal(h.score,5);
}
// ── 6. 소용돌이: 체력 감소 없음 · 약 1초 감속·흔들림 · 크라켄 접근 ───────────
{
  const w=new CoastalRun(seeded(7));w.state='playing';const sp0=w.speed;
  w.objects=[{x:50,z:1,r:7,type:'whirlpool',used:false}];w.step(.05);
  assert.equal(w.lives,3);assert.ok(w.whirlTime>0);assert.ok(w.speed<sp0*.7,`감속 ${w.speed}`);
  assert.ok(w.krakenGap<w.krakenMax,'소용돌이는 크라켄을 가깝게 만든다');
  let t=.05;while(w.whirlTime>0){w.step(.05,{});t+=.05;}
  assert.ok(t>.95&&t<1.15,`소용돌이 지속 ${t}`);
  for(let i=0;i<40;i++)w.step(.05,{});
  assert.ok(w.speed>24,'소용돌이 후 속도가 회복된다');
  // 점프 중에는 소용돌이도 무시
  const j=new CoastalRun(seeded(7));j.state='playing';j.jumpTime=1;
  j.objects=[{x:50,z:1,r:7,type:'whirlpool',used:false}];j.step(.05);
  assert.equal(j.whirlTime,0);assert.equal(j.lives,3);
  // 부스트 중에도 무시
  const bb=new CoastalRun(seeded(7));bb.state='playing';bb.boosts=1;bb.activateBoost();
  bb.objects=[{x:50,z:1,r:7,type:'whirlpool',used:false}];bb.step(.05);
  assert.equal(bb.whirlTime,0);assert.equal(bb.lives,3);
}
// ── 7. 크라켄: 감속하면 따라붙고 정상 주행이면 벌어진다 · 완전히 잡히면 게임 오버 ──
{
  const g=new CoastalRun(seeded(8));g.state='playing';g.krakenGap=20;
  for(let i=0;i<40;i++)g.step(.05,{});
  assert.ok(g.krakenGap>22,`정상 주행 회복 ${g.krakenGap}`);
  const up=new CoastalRun(seeded(8));up.state='playing';up.krakenGap=20;
  for(let i=0;i<40;i++)up.step(.05,{up:true});
  assert.ok(up.krakenGap>g.krakenGap,'가속하면 더 빨리 벌어진다');
  const slow=new CoastalRun(seeded(8));slow.state='playing';slow.krakenGap=20;
  for(let i=0;i<40;i++)slow.step(.05,{down:true});
  assert.ok(slow.krakenGap<20,`감속하면 좁혀진다 ${slow.krakenGap}`);
  const caught=new CoastalRun(seeded(8));caught.state='playing';caught.krakenGap=.02;
  caught.step(.05,{down:true});
  assert.equal(caught.state,'lost');assert.equal(caught.lostReason,'kraken');
  // 충돌은 크라켄을 18m 가깝게
  const hit=new CoastalRun(seeded(8));hit.state='playing';hit.krakenGap=50;
  hit.objects=[{x:50,z:1,r:5,type:'reef',used:false}];hit.step(.05);
  assert.equal(hit.lives,2);assert.ok(hit.krakenGap>=32&&hit.krakenGap<32.6,`충돌 후 거리 ${hit.krakenGap}`);
  // 체력 소진은 lostReason='lives'
  const dead=new CoastalRun(seeded(8));dead.state='playing';dead.lives=1;
  dead.objects=[{x:50,z:1,r:5,type:'reef',used:false}];dead.step(.05);
  assert.equal(dead.state,'lost');assert.equal(dead.lostReason,'lives');
}
// ── 8. 지그재그 게이트: 통과 카운트·점수·놓치면 리셋 · 좌우 번갈아 스폰 ─────────
{
  const z=new CoastalRun(seeded(10),{mode:'zigzag'});z.state='playing';z.nextGateZ=1e9;
  z.objects=[{x:20,z:1,r:11,type:'gate',used:false,done:false}];z.x=50;z.step(.05);
  assert.equal(z.streak,0);assert.equal(z.bestStreak,0);
  assert.equal(z.events.filter(e=>e.type==='gatemiss').length,1);
  z.invincible=0;z.objects=[{x:50,z:z.distance+1,r:11,type:'gate',used:false,done:false}];z.step(.05);
  assert.equal(z.streak,1);assert.equal(z.bestStreak,1);assert.equal(z.score,2);
  z.objects=[{x:50,z:z.distance+1,r:11,type:'gate',used:false,done:false}];z.step(.05);
  assert.equal(z.streak,2);assert.equal(z.score,5);
  assert.equal(z.events.filter(e=>e.type==='gatepass').length,2);
  z.objects=[{x:10,z:z.distance+1,r:11,type:'gate',used:false,done:false}];z.step(.05);
  assert.equal(z.streak,0);assert.equal(z.bestStreak,2);
  // 자동 스폰: 좌/우 번갈아, 항상 통과 가능한 간격
  const zs=new CoastalRun(seeded(21),{mode:'zigzag'});zs.state='playing';
  let prevSide=0,turns=0,lastGateZ=0,count=0;
  for(let i=0;i<1500;i++){
    zs.invincible=2;zs.krakenGap=zs.krakenMax;zs.lives=3;
    const before=new Set(zs.objects.filter(o=>o.type==='gate').map(o=>o.z));
    zs.step(.05,{});
    for(const o of zs.objects){
      if(o.type!=='gate'||before.has(o.z))continue;
      const side=o.x<50?-1:1;
      if(prevSide&&lastGateZ<o.z){assert.notEqual(side,prevSide,'게이트는 좌우 번갈아 세워진다');turns++;assert.ok(o.z-lastGateZ>=34,`게이트 간격 ${o.z-lastGateZ}`);}
      prevSide=side;lastGateZ=o.z;count++;
    }
  }
  assert.ok(count>=15&&turns>=10,`게이트 ${count}개 / 좌우 전환 ${turns}`);
  // 게이트 통로에는 다른 장애물이 없다
  for(const o of zs.objects){if(o.type!=='gate'||o.done)continue;for(const b of zs.objects){if(b===o||b.used||b.type==='gate'||b.z!==o.z)continue;assert.ok(Math.abs(b.x-o.x)>=b.r+o.r,`게이트 통로 침범 ${b.type}`);}}
}
// ── 9. 콤보: 연속 조개 획득 보너스 + 이벤트 팝업 데이터 ────────────────────
{
  const c=new CoastalRun(seeded(12));c.state='playing';
  c.objects=[{x:50,z:1,r:3.5,type:'shell',used:false}];c.step(.05);
  assert.equal(c.score,1);assert.equal(c.combo,1);
  c.invincible=0;c.objects=[{x:c.x,z:c.distance+1,r:3.5,type:'shell',used:false}];c.step(.05);
  assert.equal(c.combo,2);assert.equal(c.score,3);
  const ev=c.events.filter(e=>e.type==='pickup'&&e.kind==='shell');
  assert.equal(ev.length,2);assert.equal(ev[1].gain,2);assert.equal(ev[1].combo,2);
  // 시간이 지나면 콤보 초기화
  c.comboTimer=.06;c.objects=[];c.step(.05,{});c.step(.05,{});
  assert.equal(c.combo,0);
  // 피격 시 콤보 초기화
  const k=new CoastalRun(seeded(12));k.state='playing';k.combo=3;k.comboTimer=5;
  k.objects=[{x:50,z:1,r:5,type:'reef',used:false}];k.step(.05);
  assert.equal(k.combo,0);
}
// ── 10. 동적 장애물은 좌우로 움직이고 범위를 벗어나지 않는다 ─────────────────
{
  const d=new CoastalRun(seeded(13));d.state='playing';
  const surfer={x:20,z:30,r:4,vx:9,type:'surfer',used:false};d.objects=[surfer];d.step(.05);
  assert.ok(surfer.x>20,`서퍼 이동 ${surfer.x}`);
  let min=99,max=-99;for(let i=0;i<400;i++){d.step(.05,{});min=Math.min(min,surfer.x);max=Math.max(max,surfer.x);}
  assert.ok(min>=5.5&&max<=94.5,`범위 ${min}~${max}`);
}
// ── 11. 무한 모드: 1,500m를 넘어도 끝나지 않고 속도·밀도가 오른다 ───────────
{
  const e=new CoastalRun(seeded(11),{mode:'endless'});e.state='playing';
  let maxObjs=0;
  for(let i=0;i<3000;i++){e.invincible=2;e.krakenGap=e.krakenMax;e.lives=3;e.step(.05,{});maxObjs=Math.max(maxObjs,e.objects.length);}
  assert.equal(e.state,'playing');assert.ok(e.distance>1500,`거리 ${e.distance}`);assert.ok(e.speed>40,`속도 ${e.speed}`);
  const start=new CoastalRun(seeded(11),{mode:'endless'});start.state='playing';start.step(.05,{});
  assert.ok(e.speed>start.speed,'거리에 따라 속도가 오른다');
}
// ── 12. 공정성: 회피 경로(gap) 보장 + 자동 조종 봇 완주 ─────────────────────
function botInput(run){
  const sp=Math.max(20,run.speed);
  const upcoming=run.objects.filter(o=>!o.used&&plays(o)&&o.z-run.distance>-2&&o.z-run.distance<75);
  const rows=[];
  for(const o of upcoming){const r=rows.find(r=>Math.abs(r.z-o.z)<1.5);if(r)r.items.push(o);else rows.push({z:o.z,items:[o]});}
  rows.sort((a,b)=>a.z-b.z);
  if(!rows.length)return{left:false,right:false};
  const dz0=rows[0].z-run.distance,reach=43*Math.max(0,dz0)/sp*.9;
  const evalX=(cx,row)=>{let m=1e9;for(const o of row.items){const dz=o.z-run.distance;const eta=Math.max(0,dz/sp);const ox=o.vx?wrapX(o.x,o.vx,eta):o.x;m=Math.min(m,Math.abs(cx-ox)-o.r-2.2);}return m;};
  let bestX=run.x,best=-1e9;
  const lo=Math.max(4,run.x-reach),hi=Math.min(96,run.x+reach);
  for(let cx=lo;cx<=hi+1e-9;cx+=1){
    const s0=evalX(cx,rows[0]);
    const s1=rows[1]?evalX(cx,rows[1]):12;
    const s2=rows[2]?evalX(cx,rows[2]):12;
    const score=Math.min(s0,9)*10+Math.min(s1,9)*3+Math.min(s2,9)-Math.abs(cx-run.x)*.03;
    if(score>best){best=score;bestX=cx;}
  }
  return {left:bestX<run.x-1,right:bestX>run.x+1};
}
// 12a. 각 행마다 장애물이 없는 통로가 존재하는가 (정적 행 기준)
{
  const run=new CoastalRun(seeded(31),{mode:'endless'});run.state='playing';
  const rows=new Map();let checked=0;
  for(let i=0;i<1500&&run.state==='playing';i++){
    run.invincible=2;run.krakenGap=run.krakenMax;run.lives=3;run.step(.05,{});
    for(const o of run.objects){if(o.used||!plays(o)||o.vx)continue;const key=Math.round(o.z);if(!rows.has(key))rows.set(key,[]);rows.get(key).push(o);}
  }
  for(const [,list] of rows){
    let free=false;
    for(let cx=4;cx<=96&&!free;cx+=1){if(list.every(o=>Math.abs(cx-o.x)>o.r+2.2))free=true;}
    assert.ok(free,`통로 없는 행 z=${list[0].z}`);checked++;
  }
  assert.ok(checked>=60,`검사한 행 ${checked}`);
}
// 12b. 자동 조종 봇: 완주 모드 20판 모두 1,500m 통과 · 무한 모드 60초 생존
{
  for(let s=1;s<=20;s++){
    const run=new CoastalRun(seeded(100+s));run.state='playing';
    let t=0;
    while(run.state==='playing'&&t<120){run.step(.05,botInput(run));t+=.05;}
    assert.equal(run.state,'won',`seed ${s}: ${run.state} ${run.lostReason} @${Math.round(run.distance)}m lives ${run.lives}`);
    assert.ok(run.distance===1500);
  }
  for(let s=1;s<=8;s++){
    const run=new CoastalRun(seeded(200+s),{mode:'endless'});run.state='playing';
    let t=0;while(run.state==='playing'&&t<60){run.step(.05,botInput(run));t+=.05;}
    assert.equal(run.state,'playing',`endless seed ${s}: ${run.state} ${run.lostReason} @${Math.round(run.distance)}m`);
    assert.ok(run.distance>1700,`endless ${Math.round(run.distance)}m`);
  }
}
console.log('PASS: surf modes(3) · obstacles(7종+gate) · items(ramp/boost/heart/shell) · kraken · zigzag streak · combo · dynamic · endless · fairness(20 classic runs won, 8 endless 60s).');

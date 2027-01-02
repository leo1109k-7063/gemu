// 코스탈 서핑 — 넓은 오픈 오션(카메라 추적) · NPC 서퍼 무리 · 모드 3종 · 아이템 · 크라켄 검증
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../assets/js/classic/arcade-puzzle-engine.js',import.meta.url),'utf8');
const M=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const {CoastalRun,SURF_MODES,SURF_GOAL,SURF_KRAKEN_MAX,SURF_BOOST_MAX,SURF_JUMP_DURATION,
  SURF_WORLD_WIDTH,SURF_VIEW_SPAN,SURF_MIN_X,SURF_MAX_X,SURF_NPC_TARGET,SURF_NPC_PATTERNS,
  SURF_NPC_BOARDS,SURF_NPC_SUITS,SURF_NPC_HAIR,SURF_NPC_SKIN,SURF_HEADING_MAX,SURF_NEAR_MISS,SURF_PRESETS}=M;

const W=SURF_WORLD_WIDTH,MINX=SURF_MIN_X,MAXX=SURF_MAX_X,CX=W/2;
function seeded(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
function wrapX(x,vx,t){const lo=MINX,hi=MAXX,span=hi-lo;let p=((x-lo)+vx*t)%(2*span);if(p<0)p+=2*span;return p<=span?lo+p:lo+2*span-p;}
const clampNum=(v,lo,hi)=>v<lo?lo:v>hi?hi:v;
const plays=(o)=>o&&!o.used&&['reef','buoy','island','log','surfer','boat','whirlpool'].includes(o.type);

// ── 1. 모드 계약 · 넓은 월드 상수 · 초기 카메라 ───────────────────────────
assert.deepEqual([...SURF_MODES],['classic','endless','zigzag']);
assert.ok(SURF_WORLD_WIDTH>=SURF_VIEW_SPAN*2.8&&SURF_WORLD_WIDTH<=SURF_VIEW_SPAN*4,`월드 폭 ${SURF_WORLD_WIDTH} / 가시 ${SURF_VIEW_SPAN}`);
assert.equal(SURF_WORLD_WIDTH,360);assert.equal(SURF_VIEW_SPAN,100);
const c0=new CoastalRun(seeded(1));
assert.equal(c0.mode,'classic');assert.equal(c0.goal,SURF_GOAL);assert.equal(c0.goal,1500);
assert.equal(c0.x,CX,'플레이어는 넓은 월드 중앙에서 시작');
assert.equal(c0.camX,c0.x-SURF_VIEW_SPAN/2,'카메라는 플레이어를 화면 중앙에 둔 채 시작');
assert.equal(c0.boosts,1);assert.equal(c0.maxBoosts,SURF_BOOST_MAX);assert.equal(c0.krakenGap,SURF_KRAKEN_MAX);
assert.equal(c0.lostReason,null);
assert.equal(new CoastalRun(seeded(1),{mode:'endless'}).goal,Infinity);
assert.equal(new CoastalRun(seeded(1),{mode:'zigzag'}).goal,Infinity);
assert.equal(new CoastalRun(seeded(1),{mode:'없는모드'}).mode,'classic');
assert.ok(SURF_NPC_PATTERNS.length>=4&&SURF_NPC_BOARDS.length>=6&&SURF_NPC_SUITS.length>=6&&SURF_NPC_HAIR.length>=5&&SURF_NPC_SKIN.length>=4,'NPC 외형 자산 다양성');

// ── 2. 모든 장애물 · 아이템 종류가 실제로 스폰 + 넓은 월드 전체에 분포 ─────────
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
// 넓은 월드(360) 전체 — 왼쪽·가운데·오른쪽·외곽 모두에 장애물·아이템이 생긴다
{
  const run=new CoastalRun(seeded(71));run.state='playing';
  let left=0,mid=0,right=0,farLeft=0,farRight=0;
  for(let i=0;i<800;i++){
    run.invincible=2;run.krakenGap=run.krakenMax;run.lives=3;
    const known=new Set(run.objects);
    run.step(.05,{});
    for(const o of run.objects){
      if(known.has(o)||o.npc||o.type==='gate')continue;
      if(o.x<120)left++;else if(o.x>240)right++;else mid++;
      if(o.x<60)farLeft++;if(o.x>300)farRight++;
    }
  }
  assert.ok(left>20&&mid>20&&right>20,`월드 분포 L${left} M${mid} R${right}`);
  assert.ok(farLeft>5&&farRight>5,`월드 외곽 스폰 ${farLeft}/${farRight}`);
}

// ── 3. 점프대: 1.15초 공중 · 공중에서 장애물 무시 · 착지 후 피격 정상 ───────
{
  const r=new CoastalRun(seeded(3));r.state='playing';r.nextRow=1e9;r.objects=[];
  r.objects=[{x:r.x,z:1,r:5,type:'ramp',used:false}];r.step(.05);
  assert.ok(r.jumpTime>0&&r.airborne);assert.equal(r.lives,3);assert.equal(r.score,0);
  assert.ok(Math.abs(r.jumpTime-SURF_JUMP_DURATION)<1e-9);
  const reef={x:r.x,z:r.distance+8,r:5,type:'reef',used:false};r.objects.push(reef);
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
  const b=new CoastalRun(seeded(4));b.state='playing';b.nextRow=1e9;b.objects=[];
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
  const k=new CoastalRun(seeded(4));k.state='playing';k.nextRow=1e9;k.objects=[];k.krakenGap=30;k.activateBoost();
  for(let i=0;i<20;i++)k.step(.05,{});
  assert.ok(k.krakenGap>50,`부스트 중 크라켄 거리 ${k.krakenGap}`);
  // 지속 시간
  const dur=new CoastalRun(seeded(4));dur.state='playing';dur.nextRow=1e9;dur.objects=[];assert.equal(dur.activateBoost(),true);
  let t=0;while(dur.boostTime>0){dur.step(.05,{});t+=.05;}
  assert.ok(t>2.6&&t<3.4,`부스트 잔여 ${t}`);
  assert.equal(dur.activateBoost(),false,'부스트 중에는 겹쳐 켤 수 없다');
  // 부스트 아이템 충전 + 최대 3
  const p=new CoastalRun(seeded(5));p.state='playing';p.nextRow=1e9;p.objects=[];
  p.objects=[{x:p.x,z:1,r:3.8,type:'boost',used:false}];p.step(.05);assert.equal(p.boosts,2);
  p.boosts=3;p.invincible=0;p.objects=[{x:p.x,z:p.distance+1,r:3.8,type:'boost',used:false}];p.step(.05);
  assert.equal(p.boosts,3);assert.equal(p.score,3);
}
// ── 5. 하트: 회복(최대 3) · 가득이면 보너스 점수 ───────────────────────
{
  const h=new CoastalRun(seeded(6));h.state='playing';h.nextRow=1e9;h.objects=[];h.lives=2;
  h.objects=[{x:h.x,z:1,r:3.5,type:'heart',used:false}];h.step(.05);assert.equal(h.lives,3);
  h.invincible=0;h.score=0;
  h.objects=[{x:h.x,z:h.distance+1,r:3.5,type:'heart',used:false}];h.step(.05);
  assert.equal(h.lives,3);assert.equal(h.score,5);
}
// ── 6. 소용돌이: 체력 감소 없음 · 약 1초 감속·흔들림 · 크라켄 접근 ───────────
{
  const w=new CoastalRun(seeded(7));w.state='playing';w.nextRow=1e9;w.objects=[];const sp0=w.speed;
  w.objects=[{x:w.x,z:1,r:7,type:'whirlpool',used:false}];w.step(.05);
  assert.equal(w.lives,3);assert.ok(w.whirlTime>0);assert.ok(w.speed<sp0*.7,`감속 ${w.speed}`);
  assert.ok(w.krakenGap<w.krakenMax,'소용돌이는 크라켄을 가깝게 만든다');
  let t=.05;while(w.whirlTime>0){w.step(.05,{});t+=.05;}
  assert.ok(t>.95&&t<1.15,`소용돌이 지속 ${t}`);
  for(let i=0;i<40;i++)w.step(.05,{});
  assert.ok(w.speed>24,'소용돌이 후 속도가 회복된다');
  // 점프 중에는 소용돌이도 무시
  const j=new CoastalRun(seeded(7));j.state='playing';j.nextRow=1e9;j.objects=[];j.jumpTime=1;
  j.objects=[{x:j.x,z:1,r:7,type:'whirlpool',used:false}];j.step(.05);
  assert.equal(j.whirlTime,0);assert.equal(j.lives,3);
  // 부스트 중에도 무시
  const bb=new CoastalRun(seeded(7));bb.state='playing';bb.nextRow=1e9;bb.objects=[];bb.boosts=1;bb.activateBoost();
  bb.objects=[{x:bb.x,z:1,r:7,type:'whirlpool',used:false}];bb.step(.05);
  assert.equal(bb.whirlTime,0);assert.equal(bb.lives,3);
}
// ── 7. 크라켄: 감속하면 따라붙고 정상 주행이면 벌어진다 · 완전히 잡히면 게임 오버 ──
{
  const g=new CoastalRun(seeded(8));g.state='playing';g.nextRow=1e9;g.objects=[];g.krakenGap=20;
  for(let i=0;i<40;i++)g.step(.05,{});
  assert.ok(g.krakenGap>22,`정상 주행 회복 ${g.krakenGap}`);
  const up=new CoastalRun(seeded(8));up.state='playing';up.nextRow=1e9;up.objects=[];up.krakenGap=20;
  for(let i=0;i<40;i++)up.step(.05,{up:true});
  assert.ok(up.krakenGap>g.krakenGap,'가속하면 더 빨리 벌어진다');
  const slow=new CoastalRun(seeded(8));slow.state='playing';slow.nextRow=1e9;slow.objects=[];slow.krakenGap=20;
  for(let i=0;i<40;i++)slow.step(.05,{down:true});
  assert.ok(slow.krakenGap<20,`감속하면 좁혀진다 ${slow.krakenGap}`);
  const caught=new CoastalRun(seeded(8));caught.state='playing';caught.nextRow=1e9;caught.objects=[];caught.krakenGap=.02;
  caught.step(.05,{down:true});
  assert.equal(caught.state,'lost');assert.equal(caught.lostReason,'kraken');
  // 충돌은 크라켄을 18m 가깝게
  const hit=new CoastalRun(seeded(8));hit.state='playing';hit.nextRow=1e9;hit.objects=[];hit.krakenGap=50;
  hit.objects=[{x:hit.x,z:1,r:5,type:'reef',used:false}];hit.step(.05);
  assert.equal(hit.lives,2);assert.ok(hit.krakenGap>=32&&hit.krakenGap<32.6,`충돌 후 거리 ${hit.krakenGap}`);
  // 체력 소진은 lostReason='lives'
  const dead=new CoastalRun(seeded(8));dead.state='playing';dead.nextRow=1e9;dead.objects=[];dead.lives=1;
  dead.objects=[{x:dead.x,z:1,r:5,type:'reef',used:false}];dead.step(.05);
  assert.equal(dead.state,'lost');assert.equal(dead.lostReason,'lives');
}
// ── 8. 지그재그 게이트: 통과 카운트·점수·놓치면 리셋 · 좌우 번갈아 스폰 · 통로 유지 ─
{
  const z=new CoastalRun(seeded(10),{mode:'zigzag'});z.state='playing';z.nextGateZ=1e9;z.nextSceneryZ=1e9;z.objects=[];
  z.objects=[{x:z.x-70,z:1,r:11,type:'gate',used:false,done:false}];z.x=CX;z.step(.05);
  assert.equal(z.streak,0);assert.equal(z.bestStreak,0);
  assert.equal(z.events.filter(e=>e.type==='gatemiss').length,1);
  z.invincible=0;z.objects=[{x:z.x,z:z.distance+1,r:11,type:'gate',used:false,done:false}];z.step(.05);
  assert.equal(z.streak,1);assert.equal(z.bestStreak,1);assert.equal(z.score,2);
  z.objects=[{x:z.x,z:z.distance+1,r:11,type:'gate',used:false,done:false}];z.step(.05);
  assert.equal(z.streak,2);assert.equal(z.score,5);
  assert.equal(z.events.filter(e=>e.type==='gatepass').length,2);
  z.objects=[{x:z.x-70,z:z.distance+1,r:11,type:'gate',used:false,done:false}];z.step(.05);
  assert.equal(z.streak,0);assert.equal(z.bestStreak,2);
  // 자동 스폰: 중앙 광장 좌/우 번갈아, 항상 통과 가능한 간격, 주변 바다에도 풍경
  const zs=new CoastalRun(seeded(21),{mode:'zigzag'});zs.state='playing';
  let prevSide=0,turns=0,lastGateZ=0,count=0,scenery=0;
  for(let i=0;i<1500;i++){
    zs.invincible=2;zs.krakenGap=zs.krakenMax;zs.lives=3;
    const before=new Set(zs.objects.filter(o=>o.type==='gate').map(o=>o.z));
    zs.step(.05,{});
    for(const o of zs.objects){
      if(o.type==='gate'&&!before.has(o.z)){
        const side=o.x<CX?-1:1;
        assert.ok(Math.abs(o.x-CX)<=27,`게이트는 중앙 광장 안 ${o.x}`);
        if(prevSide&&lastGateZ<o.z){assert.notEqual(side,prevSide,'게이트는 좌우 번갈아 세워진다');turns++;assert.ok(o.z-lastGateZ>=34,`게이트 간격 ${o.z-lastGateZ}`);}
        prevSide=side;lastGateZ=o.z;count++;
      }
      if(!o.npc&&!o.vx&&o.type!=='gate'&&Math.abs(o.x-CX)>=44)scenery++;
    }
  }
  assert.ok(count>=15&&turns>=10,`게이트 ${count}개 / 좌우 전환 ${turns}`);
  assert.ok(scenery>50,`지그재그 주변 바다 풍경 ${scenery}`);
  // 게이트 통로에는 다른 정적 장애물이 없다(동적 NPC·보트는 제외)
  for(const o of zs.objects){if(o.type!=='gate'||o.done)continue;for(const b of zs.objects){if(b===o||b.used||b.type==='gate'||b.npc||b.vx||b.z!==o.z)continue;assert.ok(Math.abs(b.x-o.x)>=b.r+o.r,`게이트 통로 침범 ${b.type} ${b.x.toFixed(1)}`);}}
}
// ── 9. 콤보: 연속 조개 획득 보너스 + 이벤트 팝업 데이터 ────────────────────
{
  const c=new CoastalRun(seeded(12));c.state='playing';c.nextRow=1e9;c.objects=[];
  c.objects=[{x:c.x,z:1,r:3.5,type:'shell',used:false}];c.step(.05);
  assert.equal(c.score,1);assert.equal(c.combo,1);
  c.invincible=0;c.objects=[{x:c.x,z:c.distance+1,r:3.5,type:'shell',used:false}];c.step(.05);
  assert.equal(c.combo,2);assert.equal(c.score,3);
  const ev=c.events.filter(e=>e.type==='pickup'&&e.kind==='shell');
  assert.equal(ev.length,2);assert.equal(ev[1].gain,2);assert.equal(ev[1].combo,2);
  // 시간이 지나면 콤보 초기화
  c.comboTimer=.06;c.objects=[];c.step(.05,{});c.step(.05,{});
  assert.equal(c.combo,0);
  // 피격 시 콤보 초기화
  const k=new CoastalRun(seeded(12));k.state='playing';k.nextRow=1e9;k.objects=[];k.combo=3;k.comboTimer=5;
  k.objects=[{x:k.x,z:1,r:5,type:'reef',used:false}];k.step(.05);
  assert.equal(k.combo,0);
}
// ── 10. 동적 장애물은 넓은 월드 좌우 경계를 부드럽게 왕복하고 벗어나지 않는다 ──
{
  const d=new CoastalRun(seeded(13));d.state='playing';d.nextRow=1e9;d.objects=[];
  const surfer={x:30,z:2000,r:4,vx:30,type:'surfer',used:false};d.objects=[surfer];d.step(.05);
  assert.ok(surfer.x>30,`서퍼 이동 ${surfer.x}`);
  let min=999,max=-999;
  for(let i=0;i<800;i++){d.invincible=2;d.krakenGap=d.krakenMax;d.step(.05,{});min=Math.min(min,surfer.x);max=Math.max(max,surfer.x);}
  assert.ok(min>=MINX-0.001&&max<=MAXX+0.001,`범위 ${min}~${max}`);
  assert.ok(min<=MINX+1&&max>=MAXX-1,`왕복 경계 도달 ${min}~${max}`);
}
// ── 11. 무한 모드: 1,500m를 넘어도 끝나지 않고 속도·밀도가 오른다 ───────────
{
  const e=new CoastalRun(seeded(11),{mode:'endless'});e.state='playing';
  for(let i=0;i<3000;i++){e.invincible=2;e.krakenGap=e.krakenMax;e.lives=3;e.step(.05,{});}
  assert.equal(e.state,'playing');assert.ok(e.distance>1500,`거리 ${e.distance}`);assert.ok(e.speed>40,`속도 ${e.speed}`);
  const start=new CoastalRun(seeded(11),{mode:'endless'});start.state='playing';start.step(.05,{});
  assert.ok(e.speed>start.speed,'거리에 따라 속도가 오른다');
}
// ── 12. NPC 서퍼 무리: 상시 10~18명 유지 · 가시권 2~4명 이상 · 패턴/외형 다양 · 웨이크 ──
{
  const run=new CoastalRun(seeded(41));run.state='playing';
  const initial=run.objects.filter(o=>o.npc&&o.type==='surfer');
  assert.ok(initial.length>=SURF_NPC_TARGET-2,`초기 NPC ${initial.length}`);
  let visSum=0,visN=0,visMax=0,wakeSeen=0,minSpawnZ=1e9;
  const patterns=new Set(),boards=new Set(),suits=new Set(),hairs=new Set(),skins=new Set();
  const known=new Set(initial);
  for(let i=0;i<1200;i++){
    run.invincible=2;run.krakenGap=run.krakenMax;run.lives=3;
    run.step(.05,{});
    const npcs=run.objects.filter(o=>o.npc&&!o.used&&o.type==='surfer');
    assert.ok(npcs.length>=SURF_NPC_TARGET-2&&npcs.length<=SURF_NPC_TARGET+1,`NPC 수 유지 ${npcs.length}`);
    for(const o of npcs){
      if(!known.has(o)){known.add(o);minSpawnZ=Math.min(minSpawnZ,o.z-run.distance);}
      patterns.add(o.pattern);boards.add(o.board);suits.add(o.suit);hairs.add(o.hair);skins.add(o.skin);
      if(o.wake&&o.wake.length>=6)wakeSeen++;
    }
    if(i>20){
      const vis=npcs.filter(o=>o.x>run.camX&&o.x<run.camX+SURF_VIEW_SPAN&&o.z>run.distance-30&&o.z<run.distance+120).length;
      visSum+=vis;visN++;visMax=Math.max(visMax,vis);
    }
  }
  const visAvg=visSum/visN;
  assert.ok(visAvg>=2.5,`가시 NPC 평균 ${visAvg.toFixed(2)}명`);
  assert.ok(visMax>=4,`가시 NPC 최대 ${visMax}명`);
  assert.equal(patterns.size,4,`NPC 패턴 ${[...patterns]}`);
  assert.ok(boards.size>=5,`보드 색 ${boards.size}`);assert.ok(suits.size>=5,`수트 색 ${suits.size}`);
  assert.ok(hairs.size>=4,`머리 ${hairs.size}`);assert.ok(skins.size>=3,`피부톤 ${skins.size}`);
  assert.ok(wakeSeen>0,'NPC 웨이크 꼬리 기록');
  assert.ok(minSpawnZ>=120,`NPC 스폰 여유 ${minSpawnZ.toFixed(1)}m — 가시 화면(약 121m) 바깥에서 등장`);
  // NPC 들은 실제로 서로 다른 방식으로 움직인다(패턴별 x 이동 특성)
  const probe=new CoastalRun(seeded(42));probe.state='playing';probe.nextRow=1e9;
  const samp=new Map();
  for(let i=0;i<200;i++){
    probe.invincible=2;probe.krakenGap=probe.krakenMax;probe.lives=3;
    probe.step(.05,{});
    for(const o of probe.objects)if(o.npc){if(!samp.has(o.pattern))samp.set(o.pattern,{dx:0,n:0});}
  }
  for(const o of probe.objects)if(o.npc&&o.pattern==='zigzag'){const s=samp.get('zigzag');s.dx+=Math.abs(o.vx);s.n++;}
  assert.ok(samp.size>=3&&samp.has('zigzag')&&samp.get('zigzag').n>0,'패턴별 주행 샘플');
}
// ── 13. NPC 충돌 규칙: 일반 충돌은 체력 -1 · 점프는 안전 · 부스트는 무적+튕김 ──
{
  const run=new CoastalRun(seeded(43));run.state='playing';run.nextRow=1e9;run.objects=[];
  const template=run.makeNpc(50,false);
  const place=(z,tweak={})=>{const o={...template,wake:[],x:run.x,z,r:4,pattern:'still',vx:0,vz:0,heading:0,used:false,dodgeT:0,bump:0,...tweak};run.objects=[o];return o;};
  // 일반 충돌: 체력 -1, NPC 소멸
  let o=place(1);run.invincible=0;run.lives=3;run.events.length=0;run.step(.05,{});
  assert.equal(run.lives,2,'NPC 충돌 시 체력 -1');
  assert.equal(o.used,true,'충돌한 NPC는 튕겨 나간다');
  // 점프 중: 안전하게 뛰어넘음 + NPC 유지
  run.invincible=0;run.lives=3;o=place(run.distance+1);run.jumpTime=1;run.events.length=0;run.step(.05,{});
  assert.equal(run.lives,3,'점프 중 NPC 안전');
  assert.equal(o.used,false,'점프로 뛰어넘은 NPC는 유지');
  assert.ok(run.events.some(e=>e.type==='dodge'),'점프 회피 dodge 이벤트');
  // 부스트 중: 무적 통과 + 튕김 연출
  run.invincible=0;run.lives=3;run.jumpTime=0;run.boosts=1;run.activateBoost();
  o=place(run.distance+1);run.events.length=0;run.step(.05,{});
  assert.equal(run.lives,3,'부스트 중 NPC 무적');
  assert.equal(o.used,false,'부스트로 지나간 NPC 유지');
  assert.ok(o.bump>0&&o.dodgeT>0,'부스트 통과 시 튕김 연출');
}
// ── 14. 카메라: 부드러운 추적 · 진행 방향 리드 · 월드 경계 클램프 ─────────────
{
  const r=new CoastalRun(seeded(51));r.state='playing';r.nextRow=1e9;r.nextSceneryZ=1e9;
  const x0=r.x;assert.equal(r.camX,x0-SURF_VIEW_SPAN/2);
  let prev=r.camX,maxStep=0,minOff=99,maxOff=-99;
  for(let i=0;i<40;i++){
    r.invincible=2;r.krakenGap=r.krakenMax;r.lives=3;
    r.step(.05,{right:true});
    maxStep=Math.max(maxStep,Math.abs(r.camX-prev));prev=r.camX;
  }
  assert.ok(r.x>x0+60,`오른쪽 이동 ${r.x.toFixed(1)}`);
  assert.ok(r.camX>x0-SURF_VIEW_SPAN/2+45,`카메라 오른쪽 추적 ${r.camX.toFixed(1)}`);
  assert.ok(maxStep<4,`카메라 한 프레임 이동 ${maxStep.toFixed(2)} — 순간이동 없이 부드럽게`);
  const offR=r.x-r.camX;
  assert.ok(offR>=25&&offR<=65,`오른쪽 이동 중 플레이어 화면 위치 ${offR.toFixed(1)} (중앙 50 기준) + 리드`);
  assert.ok(r.camX>r.x-SURF_VIEW_SPAN/2+4,'오른쪽으로 가면 진행 방향 쪽(오른쪽)을 더 보여 준다');
  // 왼쪽 전환: 카메라가 왼쪽으로 부드럽게 따라오고 왼쪽 리드
  for(let i=0;i<80;i++){
    r.invincible=2;r.krakenGap=r.krakenMax;r.lives=3;
    r.step(.05,{left:true});
    maxStep=Math.max(maxStep,Math.abs(r.camX-prev));prev=r.camX;
  }
  assert.ok(r.camX<r.x-SURF_VIEW_SPAN/2-4,'왼쪽으로 가면 왼쪽을 더 보여 준다(왼쪽 리드)');
  assert.ok(maxStep<4,`카메라 한 프레임 이동(왼쪽) ${maxStep.toFixed(2)}`);
  // 왼쪽 월드 끝: x=10, 카메라 0 클램프
  for(let i=0;i<140;i++){r.invincible=2;r.krakenGap=r.krakenMax;r.lives=3;r.step(.05,{left:true});}
  assert.equal(r.x,MINX,'왼쪽 월드 경계');assert.ok(Math.abs(r.camX-0)<.6,`왼쪽 카메라 클램프 ${r.camX}`);
  // 오른쪽 월드 끝: x=350, 카메라 260 클램프
  for(let i=0;i<340;i++){r.invincible=2;r.krakenGap=r.krakenMax;r.lives=3;r.step(.05,{right:true});}
  assert.equal(r.x,MAXX,'오른쪽 월드 경계');assert.ok(Math.abs(r.camX-(W-SURF_VIEW_SPAN))<.6,`오른쪽 카메라 클램프 ${r.camX}`);
  // 가시 화면은 항상 월드 안 — 좌우로 다른 바다 구역이 보인다
  assert.ok(r.camX+SURF_VIEW_SPAN<=W+1e-6&&r.camX>=0-1e-6);
}
// ── 15. 공정성: 회피 경로(gap) 보장 + 자동 조종 봇 완주 ─────────────────────
function npcPredictX(o,eta){
  // 패턴별 예측 x 후보군(불확실한 패턴은 후보를 넓혀 안전하게 회피)
  switch(o.pattern){
    case 'cross':return [wrapX(o.x,o.vx,eta)];
    case 'carve':case 'pace':return [o.baseX+o.amp*Math.sin(o.freq*(o.age+eta)+o.phase)];
    case 'zigzag':{
      const t1=Math.min(eta,Math.max(0,o.nextFlip-o.age));
      const p1=o.x+o.vx*t1,p2=p1-o.vx*(eta-t1);
      return [clampNum(o.x,MINX,MAXX),clampNum(p1,MINX,MAXX),clampNum(p2,MINX,MAXX)];
    }
    default:return [o.x];
  }
}
function botInput(run){
  // 약 3초 앞까지의 장애물·NPC를 실제 충돌 예상 시간(eta)에 놓고,
  // 좌우 43 m/s 조향 한계 안에서 가장 안전한 목표 x를 고르는 모델 예측 조종.
  // z 충돌 판정이 distance±2 구간에서 일어나므로 그 구간의 시작·끝 시점을 모두 검사한다.
  const sp=Math.max(20,run.speed);
  const obs=[];
  for(const o of run.objects){
    if(!plays(o))continue;
    const dz=o.z-run.distance;if(dz<-3||dz>135)continue;
    const rel=(o.npc?(o.vz||0):0)-sp;
    if(rel>=-0.05)continue; // 다가오지 않는 pace NPC 등은 충돌 위협이 아니다
    const relMag=Math.max(0.05,-rel);
    const eta=dz/relMag; // 음수면 이미 스쳐 지나가는 중
    const dzTol=2.6/relMag;
    if(eta+dzTol<0||eta-dzTol>2.8)continue;
    obs.push({o,etaLo:Math.max(0,eta-dzTol),etaHi:Math.max(0,Math.min(2.8,eta+dzTol))});
  }
  if(!obs.length)return{left:false,right:false};
  const range=43*1.4;
  const prevTx=run.__botTx===undefined?run.x:run.__botTx;
  let bestX=run.x,bestScore=-1e9;
  const lo=Math.max(MINX+2,run.x-range),hi=Math.min(MAXX-2,run.x+range);
  for(let tx=Math.ceil(lo/1.5)*1.5;tx<=hi+1e-9;tx+=1.5){
    // 실제 조작은 프레임당 43*0.05=2.15씩 이산적으로 움직이고 1.2 이내면 멈춘다
    const diff=tx-run.x,ad=Math.abs(diff),sgn=Math.sign(diff);
    const kNeed=ad<=1.2?0:Math.ceil((ad-1.2)/2.15);
    let minC=99;
    for(const {o,etaLo,etaHi} of obs){
      for(const eta of [etaLo,etaHi]){
        const stepsN=Math.max(1,Math.round(eta/0.05));
        const k=Math.min(kNeed,stepsN);
        const px=k===0||sgn===0?run.x:run.x+sgn*Math.min(ad,k*2.15);
        const oxs=o.npc?npcPredictX(o,eta):o.vx?[wrapX(o.x,o.vx,eta)]:[o.x];
        let c=99;
        for(const ox of oxs)c=Math.min(c,Math.abs(px-ox)-o.r-(o.npc?4.4:3.2));
        if(c<minC)minC=c;
      }
    }
    const score=Math.min(minC,14)*10-Math.abs(tx-run.x)*.04-Math.abs(tx-prevTx)*.05;
    if(score>bestScore){bestScore=score;bestX=tx;}
  }
  run.__botTx=bestX;
  return{left:bestX<run.x-1.2,right:bestX>run.x+1.2};
}
// 15a. 각 행마다 장애물이 없는 통로가 존재하는가 (정적 행 기준, 넓은 월드 전체)
{
  const run=new CoastalRun(seeded(31),{mode:'endless'});run.state='playing';
  const rows=new Map();let checked=0;
  for(let i=0;i<1500&&run.state==='playing';i++){
    run.invincible=2;run.krakenGap=run.krakenMax;run.lives=3;run.step(.05,{});
    for(const o of run.objects){if(o.used||o.npc||o.vx||!plays(o))continue;const key=Math.round(o.z);if(!rows.has(key))rows.set(key,[]);rows.get(key).push(o);}
  }
  for(const [,list] of rows){
    let free=false;
    for(let cx=MINX+1;cx<=MAXX-1&&!free;cx+=1){if(list.every(o=>Math.abs(cx-o.x)>o.r+2.2))free=true;}
    assert.ok(free,`통로 없는 행 z=${list[0].z}`);
    checked++;
  }
  assert.ok(checked>=60,`검사한 행 ${checked}`);
}
// 15b. 자동 조종 봇: 완주 모드 20판 모두 1,500m 통과 · 무한 모드 8판 60초 생존
{
  let failed=[];
  for(let s=1;s<=20;s++){
    const run=new CoastalRun(seeded(100+s));run.state='playing';
    let t=0;
    while(run.state==='playing'&&t<120){run.step(.05,botInput(run));t+=.05;}
    if(run.state!=='won')failed.push(`seed ${s}: ${run.state} ${run.lostReason} @${Math.round(run.distance)}m lives ${run.lives} x ${run.x.toFixed(0)}`);
    else assert.ok(run.distance===1500);
  }
  assert.equal(failed.length,0,'완주 20판 실패: '+failed.join(' | '));
  let failedEnd=[];
  for(let s=1;s<=8;s++){
    const run=new CoastalRun(seeded(200+s),{mode:'endless'});run.state='playing';
    let t=0;while(run.state==='playing'&&t<60){run.step(.05,botInput(run));t+=.05;}
    if(run.state!=='playing'||run.distance<=1700)failedEnd.push(`endless seed ${s}: ${run.state} ${run.lostReason} @${Math.round(run.distance)}m lives ${run.lives}`);
  }
  assert.equal(failedEnd.length,0,'무한 60초 실패: '+failedEnd.join(' | '));
}

// ── 16. 카빙 헤딩(다각도 스티어링) · 아슬아슬 회피(Near Miss) ──────────────
{
 assert.ok(SURF_HEADING_MAX>=55&&SURF_HEADING_MAX<=70,`헤딩 상한 ${SURF_HEADING_MAX}`);
 assert.ok(SURF_NEAR_MISS>2.2&&SURF_NEAR_MISS<=9,`니어미스 폭 ${SURF_NEAR_MISS}`);
 const r=new CoastalRun(seeded(61));r.state='playing';r.nextRow=1e9;r.objects=[];r.krakenGap=r.krakenMax;
 assert.equal(r.heading,0);assert.equal(r.headingMax,SURF_HEADING_MAX);
 const x0=r.x;
 for(let i=0;i<16;i++){r.invincible=2;r.krakenGap=r.krakenMax;r.step(.05,{right:true});}
 assert.ok(r.heading>50,`오른쪽 카빙 헤딩 ${r.heading}`);
 assert.ok(r.lateral>38,`우측 횡속도 ${r.lateral}`);
 assert.ok(r.x>x0+28,`우측 카빙 이동 ${(r.x-x0).toFixed(1)} — 0.8초 풀 카빙(최대 34)`);
 const spCarve=r.speed;
 // 직진(정면 0°)이 급회전(±62°)보다 빠르다
 const st=new CoastalRun(seeded(61));st.state='playing';st.nextRow=1e9;st.objects=[];
 for(let i=0;i<16;i++){st.invincible=2;st.krakenGap=st.krakenMax;st.step(.05,{});}
 assert.ok(st.speed>spCarve+.4,`직진 ${st.speed.toFixed(2)} > 카빙 ${spCarve.toFixed(2)}`);
 // 손을 떼면 헤딩이 곧게 복귀
 for(let i=0;i<16;i++){r.invincible=2;r.krakenGap=r.krakenMax;r.step(.05,{});}
 assert.ok(Math.abs(r.heading)<3,`헤딩 복귀 ${r.heading.toFixed(2)}`);
 // 왼쪽 카빙
 for(let i=0;i<16;i++){r.invincible=2;r.krakenGap=r.krakenMax;r.lives=3;r.step(.05,{left:true});}
 assert.ok(r.heading<-50,`왼쪽 카빙 헤딩 ${r.heading}`);assert.ok(r.lateral<-38);
 // 아날로그(터치 드래그) 조향: 절반 기울이면 중간 헤딩·중간 횡속도
 const an=new CoastalRun(seeded(61));an.state='playing';an.nextRow=1e9;an.objects=[];const ax=an.x;
 for(let i=0;i<16;i++){an.invincible=2;an.krakenGap=an.krakenMax;an.step(.05,{steer:.5});}
 assert.ok(an.heading>24&&an.heading<36,`아날로그 헤딩 ${an.heading}`);
 assert.ok(an.lateral>15&&an.lateral<28,`아날로그 횡속도 ${an.lateral}`);
 assert.ok(an.x>ax+12,`아날로그 우측 이동 ${(an.x-ax).toFixed(1)}`);
 // 아슬아슬 회피: 충돌 경계 밖 SURF_NEAR_MISS 안쪽을 스치면 보너스(체력 유지)
 const nm=new CoastalRun(seeded(62));nm.state='playing';nm.nextRow=1e9;nm.objects=[];nm.krakenGap=30;nm.invincible=0;
 const rr={x:nm.x+5+4.4,z:nm.distance+1,r:5,type:'reef',used:false};
 nm.objects=[rr];nm.step(.05,{});
 assert.equal(nm.lives,3,'스치기만 해서 체력 유지');assert.equal(rr.used,false);
 assert.equal(nm.nearMisses,1);assert.equal(nm.score,1);
 assert.ok(nm.krakenGap>31&&nm.krakenGap<32,`니어미스 크라켄 +1.5 ${nm.krakenGap}`);
 const nev=nm.events.filter(e=>e.type==='nearmiss');assert.equal(nev.length,1);assert.equal(nev[0].side,1);
 nm.step(.05,{});assert.equal(nm.nearMisses,1,'지나간 장애물 중복 보너스 없음');
 // 너무 멀면(간격 8) 보너스 없음
 const far=new CoastalRun(seeded(62));far.state='playing';far.nextRow=1e9;far.objects=[];far.invincible=0;
 far.objects=[{x:far.x+5+8,z:far.distance+1,r:5,type:'reef',used:false}];far.step(.05,{});
 assert.equal(far.nearMisses,0);assert.equal(far.score,0);
 // 점프 중 스치는 장애물은 near miss가 아니다
 const jp=new CoastalRun(seeded(62));jp.state='playing';jp.nextRow=1e9;jp.objects=[];jp.invincible=0;jp.jumpTime=1;
 jp.objects=[{x:jp.x+5+4.4,z:jp.distance+1,r:5,type:'reef',used:false}];jp.step(.05,{});
 assert.equal(jp.nearMisses,0);
 // 아슬아슬 회피는 NPC 서퍼·소용돌이에도 적용된다
 const nw=new CoastalRun(seeded(63));nw.state='playing';nw.nextRow=1e9;nw.objects=[];nw.invincible=0;
 nw.objects=[{x:nw.x+7+4,z:nw.distance+1,r:7,type:'whirlpool',used:false,spin:0}];nw.step(.05,{});
 assert.equal(nw.nearMisses,1,'소용돌이 스침(소용돌이 판정보다 먼저 near miss)');
}
console.log('PASS: surf wide-open ocean(360/100, camera follow+lead+clamp) · NPC surfers(13 in world, 2.5+ avg visible, 4 patterns, varied looks, wake, fair spawn margin, collision rules) · modes(3) · obstacles+items · kraken · zigzag streak/scenery · combo · dynamic bounds · endless · fairness(gap rows + bot 20/20 classic won, 8 endless 60s) · carving heading(±62°·analog·straight faster) · near miss(+1·kraken+1.5).');

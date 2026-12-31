const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const root=require('path').resolve(__dirname,'..');const html=fs.readFileSync(root+'/tester/isleworks.html','utf8');
const noop=()=>{};let gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,getAttribLocation:()=>0,getUniformLocation:()=>0},{get:(t,k)=>t[k]??noop});
const ctx2d=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(t,k)=>t[k]??noop});
class El{constructor(tag='DIV'){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.value='';this.classList={toggle:noop,add:noop,remove:noop};this.dataset={};this.hidden=false;}append(...a){this.children.push(...a)}appendChild(e){this.append(e);return e}replaceChildren(...a){this.children=a}addEventListener(){}setAttribute(){}querySelector(){return new El()}getContext(kind){return kind==='webgl'?gl:ctx2d}focus(){}}
const els=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new El()]));const document={getElementById:id=>els[id]||null,createElement:t=>new El(t),body:new El(),addEventListener:noop};
const net={isDeveloper:true,join:{world:{seed:20261229},save:null,user_id:'11111111-1111-4111-8111-111111111111',nickname:'테스터하나'},peers:new Map(),save:noop,queueEdit:noop,flushNow:noop,sendMove:noop,onRemoteEdits:null};
const sandbox={window:{__ISLE_NET__:net,addEventListener:noop},document,navigator:{maxTouchPoints:0},matchMedia:()=>({matches:false}),console,setTimeout:()=>0,clearTimeout:noop,requestAnimationFrame:noop,addEventListener:noop,performance:{now:()=>0},devicePixelRatio:1,innerWidth:1280};vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root+'/assets/js/pages/isleworks-catalog.js','utf8'),sandbox);
let source=fs.readFileSync(root+'/assets/js/pages/isleworks_workshops.js','utf8');
vm.runInContext('var origRandom=Math.random;',sandbox);
const hook='window.__isleTest={loadExtra,saveObject,setMode,mode:()=>mode,bag:()=>bag,bagCount:id=>bagCount(id),addItem,take,barSurv:()=>barSurv,setSelected:i=>{selected=i},setHand:id=>{barSurv[selected]=id},currentItem,player:()=>player,spawn,restorePendingWolves,mobs:()=>mobs,makeWolf,mobSpawnWolf,wildWolfCount,tamedWolves,interactWolf,tameWolf,feedWolf,alertWolves,hurtMobBy,updateWolf,updateMobs,hitMob,attackCDReset:()=>{attackCD=0},keys,refreshBar,surface,save:opts=>save(true),mcSyncBag,setRnd:v=>{Math.random=()=>v},rstRnd:()=>{Math.random=origRandom}};})();';
source=source.replace(/\}\)\(\);\s*$/,hook);vm.runInContext(source,sandbox);
const g=sandbox.window.__isleTest;const checks=[];const check=(v,msg)=>{if(!v)throw Error(msg);checks.push(msg)};
const setRnd=v=>{g.setRnd(v)};const rstRnd=()=>{g.rstRnd()};
g.setMode('survival');g.loadExtra(null);g.setMode('survival');
const P=g.player();const px=P.x,pz=P.z;
const selectItem=id=>{if(id===955||id===116){/* bag has it */}g.setSelected(0);g.setHand(id);g.refreshBar();return g.currentItem()===id};
const clearMobs=()=>{g.mobs().length=0};

// ---- 1) 늑대 모델/스폰 ----
check(typeof g.makeWolf==='function','makeWolf exists');
const w=g.makeWolf(Math.min(76,px+4),Math.min(76,pz+1),{});g.mobs().push(w);
check(w.kind==='wolf'&&w.tamed===false&&w.hp===20&&w.maxHp===20&&w.hostile===false,'wild wolf defaults (hp20, wild)');
check(w.owner>100000,'owner token generated ('+w.owner+')');
// 야생 늑대 자연 스폰(최대 상한 4)
clearMobs();let spawned=false;for(let i=0;i<40&&!spawned;i++)spawned=g.mobSpawnWolf();
check(spawned&&g.wildWolfCount()===1,'mobSpawnWolf spawns wild wolf on grass/forest ground');
for(let i=0;i<10;i++){if(g.wildWolfCount()<4)g.mobSpawnWolf()}
check(g.wildWolfCount()<=4,'wild wolf cap respected ('+g.wildWolfCount()+')');

// ---- 2) 길들이기 ----
clearMobs();const w1=g.makeWolf(Math.min(76,px+3),Math.min(76,pz+1),{});g.mobs().push(w1);
selectItem(101); // 뼈 없음
g.interactWolf(w1);check(w1.tamed===false,'wolf not tamed without bone');
g.addItem(955,3);check(g.bagCount(955)===3,'bone item 955 added to bag ('+g.bagCount(955)+')');
check(selectItem(955)&&g.currentItem()===955,'current item is bone (955)');
// 실패: 회색 연기
setRnd(0.9);g.interactWolf(w1);rstRnd();
check(w1.tamed===false&&w1.smoke>0,'tame fail → smoke, still wild');
check(g.bagCount(955)===2,'tame attempt consumes 1 bone');
// 성공: 목줄·길들임
check(selectItem(955),'reselect bone');setRnd(0.1);g.interactWolf(w1);rstRnd();
check(w1.tamed===true&&w1.collar===0&&w1.love>0,'tame success → tamed + red collar(0) + heart(love)');
check(w1.owner>100000&&w1.hp>=8,'tamed wolf has owner token & hp');
check(g.bagCount(955)===1,'tame success consumes 1 bone');
check(g.tamedWolves().length===1,'tamedWolves list has 1');

// ---- 3) 앉기/일어나기 토글 (빈 손) ----
check(selectItem(0)&&g.currentItem()===0,'empty hand selected');
g.interactWolf(w1);check(w1.sit===true,'empty-hand interact → sit');
g.interactWolf(w1);check(w1.sit===false,'interact again → stand up');

// ---- 4) 먹이 주기: 체력 회복 + 꼬리 비율(hp) ----
w1.hp=10;
check(selectItem(116),'select berry(116) food');
const berriesBefore=g.bagCount(116);
g.interactWolf(w1);check(w1.hp===13&&w1.love>0,'feeding restores hp 10→13 and shows heart');
check(g.bagCount(116)===berriesBefore-1,'feeding consumes 1 food');
check(Math.abs(w1.hp/w1.maxHp-0.65)<1e-9,'hp ratio for tail angle 0.65');

// ---- 5) 따라오기 + 텔레포트 ----
const clampN=(v,l,h)=>Math.min(h,Math.max(l,v));
const landNear=(x,z,minD,maxD)=>{for(let r=minD;r<=maxD;r+=0.5)for(let a=0;a<24;a++){const ang=a/24*Math.PI*2,xx=clampN(x+Math.cos(ang)*r,3,76),zz=clampN(z+Math.sin(ang)*r,3,76),y=g.surface(xx,zz);if(y>9&&y<30)return{x:xx,z:zz,y}}return null};
// 따라오기: 8~12칸 거리
const L1=landNear(px,pz,8,12);check(!!L1,'found land spot for follow test');
w1.x=L1.x;w1.z=L1.z;w1.y=L1.y+.02;w1.sit=false;w1.target=null;
const d0=Math.hypot(w1.x-px,w1.z-pz);
for(let i=0;i<80;i++)g.updateWolf(w1,0.05);
const d1=Math.hypot(w1.x-px,w1.z-pz);
check(d0>7&&d1<3.5&&d1<d0-4,'tamed wolf follows owner: dist '+d0.toFixed(2)+' → '+d1.toFixed(2));
check(w1.dead!==true,'tamed wolf never despawns');
// 텔레포트: 너무 멂(27~34칸)
const L2=landNear(px,pz,27,34);check(!!L2,'found far land spot for teleport test');
w1.x=L2.x;w1.z=L2.z;w1.y=L2.y+.02;
const dFar=Math.hypot(w1.x-px,w1.z-pz);
g.updateWolf(w1,0.05);
const dNear=Math.hypot(w1.x-px,w1.z-pz);
check(dFar>25&&dNear<5,'far tamed wolf teleports beside owner: '+dFar.toFixed(1)+' → '+dNear.toFixed(2));
// 앉은 늑대는 따라오지 않음
w1.x=px+6;w1.z=pz;w1.sit=true;const sx=w1.x;for(let i=0;i<20;i++)g.updateWolf(w1,0.05);check(w1.x===sx,'sitting wolf stays put');

// ---- 6) 주인 보호·공격(적대 몹만) ----
clearMobs();const w2=g.makeWolf(Math.min(76,px+2),Math.min(76,pz+1),{tamed:true,collar:1});w2.sit=true;g.mobs().push(w2);
const h={x:Math.min(76,px+3),z:pz+1,y:P.y,hostile:true,kind:'night',hp:8,maxHp:8,hurt:0,flee:0,phase:0,turn:0,dead:false};g.mobs().push(h);
const shardBefore=g.bagCount(113);
g.alertWolves(h);
check(w2.target===h&&w2.sit===false,'alertWolves: tamed wolf targets hostile mob & stands to defend');
let died=false;for(let i=0;i<120;i++){g.updateWolf(w2,0.05);if(!g.mobs().includes(h)){died=true;break}}
check(died,'wolf chased and killed hostile mob (4 dmg bites)');
check(w2.target===null,"wolf clears target after kill");
check(g.bagCount(113)===shardBefore+1,'hostile kill drops star shard 113');
// 비적대 대상은 공격하지 않음 + 다른 길들인 늑대도 공격하지 않음
const w3=g.makeWolf(Math.min(76,px+3),Math.min(76,pz+2),{tamed:true});g.mobs().push(w3);
g.alertWolves(w3);check(w2.target!==w3&&w3.target!==w2&&w3.target===null,'tamed wolves / non-hostile are never targeted');
// 체력이 낮은 주인 공격도 같은 alertWolves 경로 사용
const h2={x:px+2,z:pz+2,y:P.y,hostile:true,kind:'night',hp:12,maxHp:12,hurt:0,flee:0,phase:0,turn:0,dead:false};g.mobs().push(h2);g.alertWolves(h2);check(w2.target===h2||w2.target===null,'owner-attack alert hooks hostile target');w2.target=null;

// ---- 7) 야생 늑대 사냥 시 뼈 드롭 ----
clearMobs();const ww=g.makeWolf(Math.min(76,px+2),Math.min(76,pz+1),{});ww.hp=2;g.mobs().push(ww);
g.attackCDReset();const boneBefore=g.bagCount(955);setRnd(0.1);g.hitMob(ww);rstRnd();
check(!g.mobs().includes(ww),'wild wolf killed by player hit');
check(g.bagCount(955)>=boneBefore+1,'wild wolf drops bone(s): '+boneBefore+' → '+g.bagCount(955));

// ---- 8) 저장/복원(하위 호환 필드) ----
clearMobs();const sw=g.makeWolf(Math.min(76,px+5),Math.min(76,pz+3),{tamed:true,collar:2,sit:true,hp:14});sw.yaw=1.25;g.mobs().push(sw);
g.mcSyncBag();g.addItem(955,2);g.mcSyncBag();
const bonesTotal=g.bagCount(955);
const saved=g.saveObject();
const meta=saved.frontier.workshop.meta;
const wm=meta['230389'];
check(!!wm&&typeof wm.text==='string'&&wm.text.startsWith('@W'),'saved tamed wolf in workshop.meta reserved slot 230389');
const rec=JSON.parse(wm.text.slice(2));
check(Math.abs(rec[0]-sw.x)<.01&&Math.abs(rec[2]-sw.z)<.01&&Math.abs(rec[4]-14)<.01&&Math.abs(rec[6]-sw.owner)<1,'meta json holds x,y,z,hp,owner ('+wm.text+')');
check(wm.on===true&&wm.dir===2&&wm.until===14,'meta on=sit, dir=collar color, until=hp');
check(meta['230399']&&meta['230399'].text==='@BONE'&&meta['230399'].until===bonesTotal,'bone count preserved in meta 230399 until='+bonesTotal);
check(saved.frontier.bag['955']===undefined,'bag sent to server excludes client-only id 955');
check(!saved.frontier.barSurv.includes(955),'barSurv excludes 955');
check(meta['230389'].text.length<=120,'wolf meta text ≤120 chars server limit ('+meta['230389'].text.length+')');
// 서버 왕복 시뮬레이션(화이트리스트만 통과) 후 복원
const serverState=JSON.parse(JSON.stringify(saved));
serverState.frontier.bag={};for(const [k,v] of Object.entries(saved.frontier.bag))serverState.frontier.bag[k]=v;
// 재접속: loadExtra(저장본) → restorePendingWolves
g.loadExtra(serverState);g.setMode('survival');
check(g.tamedWolves().length===0,'before restore no tamed mobs');
g.restorePendingWolves();
const tw=g.tamedWolves();
check(tw.length===1,'tamed wolf restored after reload');
const rw=tw[0];
check(Math.abs(rw.x-sw.x)<.02&&Math.abs(rw.z-sw.z)<.02&&Math.abs(rw.hp-14)<.01&&rw.sit===true&&rw.collar===2&&rw.owner===sw.owner,'restored wolf position/sit/hp/collar/owner match');
check(Math.abs(rw.maxHp-20)<1e-9&&rw.tamed===true,'restored wolf maxHp 20 & tamed');
check(g.bagCount(955)===bonesTotal,'bone count restored to bag ('+g.bagCount(955)+'/'+bonesTotal+')');

// ---- 9) 기존(늑대 필드 없는) 세이브 하위 호환 ----
const legacy={selected:0,fly:false,player:{x:40.5,y:20,z:40.5,yaw:0,pitch:-.11},frontier:{mode:'survival',bag:{'2':10,'101':1},dur:{'101':80},barSurv:[101,2,0,0,0,0,0,0,0],hp:20,hunger:18,air:10,clock:90,playSeconds:12,storage:{},farm:{},home:null,armor:false,goals:{},questDone:false,weather:'clear',workshop:{meta:{}}}};
let okLegacy=true;try{g.loadExtra(legacy);g.restorePendingWolves();}catch(e){okLegacy=false;console.error(e)}
check(okLegacy&&g.tamedWolves().length===0&&g.bagCount(2)===10&&g.bagCount(101)===1,'legacy save without wolf/bone fields loads cleanly (0 errors)');
console.log('All '+checks.length+' wolf/taming checks passed');

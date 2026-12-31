const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const root=require('path').resolve(__dirname,'..');const html=fs.readFileSync(root+'/tester/isleworks.html','utf8');
const noop=()=>{};let gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,getAttribLocation:()=>0,getUniformLocation:()=>0},{get:(t,k)=>t[k]??noop});
const ctx2d=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(t,k)=>t[k]??noop});
class El{constructor(tag='DIV'){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.value='';this.classList={toggle:noop,add:noop,remove:noop};this.dataset={};this.hidden=false;}append(...a){this.children.push(...a)}appendChild(e){this.append(e);return e}replaceChildren(...a){this.children=a}addEventListener(){}setAttribute(){}querySelector(){return new El()}getContext(kind){return kind==='webgl'?gl:ctx2d}focus(){}}
const els=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new El()]));const document={getElementById:id=>els[id]||null,createElement:t=>new El(t),body:new El(),addEventListener:noop};
const net={isDeveloper:true,join:{world:{seed:20261229},save:null},peers:new Map(),save:noop,queueEdit:noop,flushNow:noop,sendMove:noop,onRemoteEdits:null};
const sandbox={window:{__ISLE_NET__:net,addEventListener:noop},document,navigator:{maxTouchPoints:0},matchMedia:()=>({matches:false}),console,setTimeout:()=>0,clearTimeout:noop,requestAnimationFrame:noop,addEventListener:noop,performance:{now:()=>0},devicePixelRatio:1,innerWidth:1280};vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root+'/assets/js/pages/isleworks-catalog.js','utf8'),sandbox);
let source=fs.readFileSync(root+'/assets/js/pages/isleworks_workshops.js','utf8');
const hook='window.__isleTest={get,raw,edit,mineRule,mineAccess,mineHint,toolSpeed,toolMeta,PICK_TIER,MINE_TIER_NAMES,hardness,mineBlock,mining,keys,setMode,mode:()=>mode,bag:()=>bag,barSurv:()=>barSurv,setBar:a=>{barSurv=a.slice()},player:()=>player,setPlayer:p=>Object.assign(player,p),stop:()=>{running=false},resume:()=>{running=true},loadExtra,saveObject,refreshBar,addItem,bagCount:(id)=>bagCount(id),restorePendingWolves,spawn,mobs:()=>mobs,updateMobs,recipes,EXTRA_BLOCKS,isItem,itemLabel,makeWolf,interactWolf,tameWolf,feedWolf,alertWolves,hurtMobBy,hitMob,tamedWolves,currentItem,attackCDReset:()=>{attackCD=0},surface,mcRebuildFromBag};})();';
source=source.replace(/\}\)\(\);\s*$/,hook);vm.runInContext(source,sandbox);
const g=sandbox.window.__isleTest;const checks=[];const check=(v,msg)=>{if(!v)throw Error(msg);checks.push(msg)};
g.stop();g.setMode('survival');

// ---- 1) 전 블록 전수 분류 ----
const allIds=[];for(let i=1;i<=57;i++)allIds.push(i);for(let i=200;i<=231;i++)allIds.push(i);for(const id of g.EXTRA_BLOCKS.keys())allIds.push(id);
const tierHist={};const unbreakable=[];let maxTier=0;
for(const id of allIds){const r=g.mineRule(id);check(r&&typeof r==='object','rule exists '+id);
 if(r.unbreakable||r.tier>=99){unbreakable.push(id);continue}
 check(['pick','axe','shovel','none'].includes(r.tool),'tool class valid '+id);
 check(Number.isInteger(r.tier)&&r.tier>=0&&r.tier<=4,'tier 0..4 '+id);
 if(r.tier>0)check(r.tool==='pick','tier>0 blocks require pick '+id);
 tierHist[r.tier]=(tierHist[r.tier]||0)+1;maxTier=Math.max(maxTier,r.tier);}
check(allIds.length===57+32+255,'classified total = 344 blocks ('+allIds.length+')');
check(unbreakable.includes(11)&&unbreakable.includes(43),'water & piston head unbreakable-rule handled');
check(maxTier===4,'max required tier is 4');
check(g.MINE_TIER_NAMES.length===5,'tier names 0..4');
check(tierHist[1]>0&&tierHist[2]>0&&tierHist[3]>0&&tierHist[4]>0,'tiers 1..4 all used ('+JSON.stringify(tierHist)+')');

// 대표 규칙 매핑
const expect=(id,tool,tier)=>{const r=g.mineRule(id);check(r.tool===tool&&r.tier===tier,'rule '+id+' expected '+tool+'/'+tier+' got '+r.tool+'/'+r.tier)};
expect(3,'pick',1); expect(7,'pick',1); expect(8,'pick',1); expect(13,'pick',1); expect(24,'pick',1); expect(17,'pick',1); expect(14,'pick',2); expect(9,'pick',2);
expect(300,'pick',1); expect(359,'pick',1); expect(360,'axe',0); expect(407,'axe',0); expect(408,'axe',0); expect(411,'pick',0); expect(504,'axe',0); expect(518,'pick',0);
expect(529,'pick',2); expect(530,'pick',2); expect(531,'pick',3); expect(532,'pick',3); expect(533,'pick',4); expect(536,'pick',4); expect(537,'pick',0); expect(554,'pick',0);
expect(1,'shovel',0); expect(4,'shovel',0); expect(10,'shovel',0); expect(5,'axe',0); expect(15,'axe',0); expect(23,'axe',0); expect(6,'axe',0); expect(22,'pick',0); expect(200,'axe',0); expect(231,'axe',0);

// 도구 티어 목록
const tiersByTool={};for(const id of Object.keys(g.toolMeta)){if(g.toolMeta[id].type==='pick'){const t=g.PICK_TIER[id]||1;tiersByTool[t]=tiersByTool[t]||[];tiersByTool[t].push(+id)}}
for(const t of [1,2,3,4])check(tiersByTool[t]&&tiersByTool[t].length>0,'pick tier '+t+' exists: '+JSON.stringify(tiersByTool[t]));
check(g.PICK_TIER[101]===1&&g.PICK_TIER[102]===2&&g.PICK_TIER[817]===3&&g.PICK_TIER[103]===4,'tier mapping 101/102/817/103');

// ---- 2) 속도 배율 ----
g.loadExtra(null);g.setMode('survival'); // 시작 생존 가방(101 등)
check(g.bagCount(101)>0,'newSurvival starts with 101 pick');
const handStone=g.toolSpeed(3,0), pickStone=g.toolSpeed(3,101), axeStone=g.toolSpeed(3,104);
check(Math.abs(handStone-.25)<1e-9,'hand on stone speed 0.25 (4x slower than old bare hand 1)');
check(Math.abs(pickStone-2.3)<1e-9,'101 pick on stone speed 2.3');
check(Math.abs(axeStone-.25)<1e-9,'axe on stone = wrong tool speed 0.25');
const tHandStone=g.hardness(3)/handStone, tPickStone=g.hardness(3)/pickStone;
check(Math.abs(tHandStone/g.hardness(3)-4)<1e-6,'hand mining time is 4x old bare-hand time');
check(tPickStone<tHandStone/5,'pick 101 on stone much faster than hand ('+tPickStone.toFixed(2)+'s vs '+tHandStone.toFixed(2)+'s)');
// 철급(531 tier3)
g.addItem(102,1);g.addItem(817,1);g.addItem(847,1);
const sHand531=g.toolSpeed(531,0),s102=g.toolSpeed(531,102),s817=g.toolSpeed(531,817),s847=g.toolSpeed(531,847);
check(Math.abs(sHand531-.25)<1e-9,'hand on tier3 block speed 0.25');
check(s102>0&&s102<s817,'tier2 pick slower than tier3 on tier3 block ('+s102+')');
check(s847>s817,'higher tier pick accelerates ('+s847+' > '+s817+')');
check(g.mineAccess(531,102).ok===false&&g.mineAccess(531,817).ok===true&&g.mineAccess(531,847).ok===true,'mineAccess gating tier3 block');
check(g.mineAccess(300,101).ok===true&&g.mineAccess(300,0).ok===false,'tier1 block ok with 101 only');
check(g.mineAccess(5,0).ok===true&&g.mineAccess(5,0).soft===true,'soft block ok with bare hand');
// 크리에이티브 즉시
g.setMode('creative');check(g.toolSpeed(531,0)===50,'creative toolSpeed 50');g.setMode('survival');

// ---- 3) mineBlock 드롭 조건/기반암/창작 ----
function clearArea(){for(let x=60;x<=66;x++)for(let z=60;z<=66;z++)for(let y=27;y<=31;y++)try{g.raw(x,y,z,0)}catch(_){}}
function place(x,y,z,t){try{g.raw(x,y,z,t)}catch(_){}}
g.loadExtra(null);g.setMode('survival');g.setBar([0,0,0,0,0,0,0,0,0]);clearArea();
g.addItem(101,1);g.addItem(102,1);g.addItem(103,1);
const bagSum=()=>Object.values(g.bag()).reduce((a,b)=>a+b,0);
// 맨손 돌: 드롭 0, 블록은 부서짐
place(62,28,62,3);let before=bagSum();g.setBar([0,0,0,0,0,0,0,0,0]);
let ok=g.mineBlock({x:62,y:28,z:62,t:3});check(ok===true&&g.get(62,28,62)===0,'hand breaks stone block (takes long) but removes it');
check((g.bag()[3]||0)===0&&bagSum()===before,'hand mining stone drops 0 items');
// 101 곡괭이 돌: 드롭 O
place(62,28,62,3);g.setBar([101,0,0,0,0,0,0,0,0]);ok=g.mineBlock({x:62,y:28,z:62,t:3});check(ok&&(g.bag()[3]||0)===1,'101 pick stone drops stone block');
// 14 별수정 광맥(tier2): 101 미달 드롭 0, 102 드롭 113
place(62,28,62,14);g.setBar([101,0,0,0,0,0,0,0,0]);before=g.bag()[113]||0;g.mineBlock({x:62,y:28,z:62,t:14});check((g.bag()[113]||0)===before,'tier1 pick on tier2 ore drops 0');
place(62,28,62,14);g.setBar([102,0,0,0,0,0,0,0,0]);g.mineBlock({x:62,y:28,z:62,t:14});check((g.bag()[113]||0)===before+1,'102 pick on 14 drops star shard 113');
// 533 tier4: 102 미달 0, 103 드롭
place(62,28,62,533);g.setBar([102,0,0,0,0,0,0,0,0]);before=g.bag()[533]||0;g.mineBlock({x:62,y:28,z:62,t:533});check((g.bag()[533]||0)===before,'tier2 pick on tier4 block drops 0');
place(62,28,62,533);g.setBar([103,0,0,0,0,0,0,0,0]);g.mineBlock({x:62,y:28,z:62,t:533});check((g.bag()[533]||0)===before+1,'103 pick on 533 drops block');
// 529 tier2: 101 0, 102 O
place(62,28,62,529);g.setBar([101,0,0,0,0,0,0,0,0]);before=g.bag()[529]||0;g.mineBlock({x:62,y:28,z:62,t:529});check((g.bag()[529]||0)===before,'101 on 529 alloy block drops 0');
place(62,28,62,529);g.setBar([102,0,0,0,0,0,0,0,0]);g.mineBlock({x:62,y:28,z:62,t:529});check((g.bag()[529]||0)===before+1,'102 on 529 drops block');
// 부드러운 블록: 맨손 드롭(흙1→2, 목재5→5, 잎6 확률, 유리22→22)
g.setBar([0,0,0,0,0,0,0,0,0]);place(62,28,62,1);before=g.bag()[2]||0;g.mineBlock({x:62,y:28,z:62,t:1});check((g.bag()[2]||0)===before+1,'hand grass drops dirt');
place(62,28,62,5);before=g.bag()[5]||0;g.mineBlock({x:62,y:28,z:62,t:5});check((g.bag()[5]||0)===before+1,'hand log drops wood');
place(62,28,62,22);before=g.bag()[22]||0;g.mineBlock({x:62,y:28,z:62,t:22});check((g.bag()[22]||0)===before+1,'hand glass drops itself');
// 기반암(y===0): 생존 채굴 불가
place(62,0,62,3);ok=g.mineBlock({x:62,y:0,z:62,t:3});check(ok===false&&g.get(62,0,62)===3,'bedrock layer y=0 unbreakable in survival');
// 물 11: 규칙상 채굴 불가
check(g.mineRule(11).unbreakable===true&&g.mineBlock({x:62,y:28,z:62,t:11})===false,'water block not breakable');
// 창작 모드 즉시 파괴(도구 없이도)
g.setMode('creative');place(62,28,62,531);g.setBar([0,0,0,0,0,0,0,0,0]);ok=g.mineBlock({x:62,y:28,z:62,t:531});check(ok===true&&g.get(62,28,62)===0,'creative instant break tier3 block without tool');
g.setMode('survival');

// ---- 4) 소프트락(테크트리) 검증 ----
g.loadExtra(null);g.setMode('survival');
check(g.bagCount(101)>0,'start: 101 pick in bag');
g.addItem(102,1);g.addItem(817,1);g.addItem(103,1);
check(g.mineAccess(5,0).ok===true,'wood(5) obtainable by hand');
const rec=(id)=>g.recipes.find(r=>r[0]===id);
check(!!rec(15)&&!!rec(119)&&!!rec(16)&&!!rec(101),'base recipes 15/119/16/101 exist');
check(rec(16)[3]==='hand'&&rec(101)[3]==='bench','bench=hand, 101=bench');
check(g.mineAccess(3,101).ok===true,'stone(3) mineable by starting 101 (tier1) → craft 101 again');
for(const id of [13,24])check(g.mineRule(id).tier<=1,'tier1 ore '+id+' mineable by 101');
check(rec(111)&&rec(112)&&rec(102),"ingot/fuel/102 recipes exist");
check(rec(102)[2]['111']===3&&rec(102)[2]['119']===2,'102 recipe from 111+119');
check(g.mineRule(14).tier===2&&g.mineAccess(14,102).ok===true,'14 star vein needs tier2 102');
check(g.mineRule(9).tier===2,'9 glowing crystal tier2');
check(rec(816)&&rec(817)&&rec(827),'816/817/827 recipes exist');
check(g.PICK_TIER[817]===3&&g.PICK_TIER[827]===3,'817/827 are tier3 picks');
check(g.mineRule(531).tier<=3&&g.mineAccess(531,817).ok===true,'531 alloy block minable at tier3');
check(rec(103)&&g.PICK_TIER[103]===4&&g.mineRule(533).tier===4&&g.mineAccess(533,103).ok===true,'103 tier4 pick can mine tier4 blocks');
check(rec(837)&&g.PICK_TIER[837]===4,'837 also tier4');
// 모든 tier>0 블록은 그 티어 이상의 도구가 존재
for(const id of allIds){const r=g.mineRule(id);if(r.unbreakable||r.tier<=0||r.tier>=99)continue;check((tiersByTool[r.tier]||[]).length>0,'tool exists for required tier '+r.tier+' of block '+id)}
// 시작 가방으로 손으로 얻을 수 있는 것부터 모든 티어 도구 제작 경로 재료 확인 (명시 체인)
check(g.mineRule(17).tier===1&&g.mineAccess(17,101).ok===true,'kiln(17) mineable with 101 for smelting');
check(g.mineRule(13).tier===1&&g.mineRule(24).tier===1,'13 copper & 24 carbon tier1');
check(rec(111)[2]['13']===1&&rec(111)[2]['112']===1&&rec(112)[2]['5']===2,'111 from 13+112, 112 from wood 5');
check(rec(816)[2]['111']===2&&rec(817)[2]['816']===3,'817 from 816(111+112)');
check(rec(103)[2]['113']===3&&rec(103)[2]['111']===2&&rec(103)[2]['119']===1,'103 from star shard 113(tier2)→tier4');
console.log('checks passed:',checks.length);
console.log('All '+checks.length+' mining rule checks passed');
console.log('tierHist',JSON.stringify(tierHist),'tiersByTool',JSON.stringify(tiersByTool));

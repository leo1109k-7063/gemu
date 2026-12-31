// IsleWorks — Minecraft-style bag / crafting / chest engine verification (no browser, mock DOM/GL)
// 실행: node tests/isleworks-mc-verify.cjs
const fs=require('fs'),vm=require('vm');
const root=require('path').resolve(__dirname,'..');
const html=fs.readFileSync(root+'/tester/isleworks.html','utf8');
const noop=()=>{};let gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,getAttribLocation:()=>0,getUniformLocation:()=>0},{get:(t,k)=>t[k]??noop});
const ctx2d=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(t,k)=>t[k]??noop});
class El{constructor(tag='DIV'){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.value='';this.className='';this.classList={toggle:noop,add:noop,remove:noop,contains:()=>false};this.dataset={};this.hidden=false;this.disabled=false;}append(...a){this.children.push(...a)}appendChild(e){this.append(e);return e}replaceChildren(...a){this.children=a}addEventListener(){}setAttribute(){}querySelector(){return new El()}getContext(kind){return kind==='webgl'?gl:ctx2d}focus(){}}
const els=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new El()]));
const document={getElementById:id=>els[id]||null,createElement:t=>new El(t),body:new El(),addEventListener:noop};
let saved=null;
const net={isDeveloper:true,join:{world:{seed:20261229,id:'main'},user_id:'test-user',save:null},peers:new Map(),save:o=>{saved=o},queueEdit:noop,flushNow:noop,sendMove:noop};
const sandbox={window:{__ISLE_NET__:net,addEventListener:noop},document,navigator:{maxTouchPoints:0},matchMedia:()=>({matches:false}),console,setTimeout:()=>0,clearTimeout:noop,requestAnimationFrame:noop,addEventListener:noop,performance:{now:()=>0},devicePixelRatio:1,localStorage:undefined};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root+'/assets/js/pages/isleworks-catalog.js','utf8'),sandbox);
let source=fs.readFileSync(root+'/assets/js/pages/isleworks_workshops.js','utf8');
const hook='window.__isleTest={get,raw,edit,loadExtra,saveObject,openInventory,closeInventory,play,pause,refreshBar,renderInventory,recipes,toolMeta,EXTRA_BLOCKS,EXTRA_ITEMS,isItem,isBlock,mode:()=>mode,setMode,bag:()=>bag,player:()=>player,stop:()=>{running=false},resume:()=>{running=true},setPlayer:p=>Object.assign(player,p),setInventory:t=>{inventoryOpen=true;inventoryTab=t;renderInventory()},selected:()=>currentItem(),mcContainers,mcClick,mcQuickMove,mcDragDistribute,mcGridMatches,mcGridMatch,mcCraftOnce,mcCraftMax,mcFillRecipe,mcReturnCursor,mcReturnCraft,mcTouchAct,mcTouchButtons,mcSyncBag,state:()=>({invMain,invHot,invOverflow,cursor,craftGrid,chestSlots,barSurv,mcBench,mcKiln,mcPicked}),setBench:b=>{mcBench=b},setKiln:k=>{mcKiln=k},setBook:b=>{mcBookOpen=b},setCursor:c=>{cursor=c},setSel:i=>{selected=i},select};})();';
if(!/\}\)\(\);\s*$/.test(source))throw Error('bootstrap tail not found');
source=source.replace(/\}\)\(\);\s*$/,hook);
vm.runInContext(source,sandbox);
const g=sandbox.window.__isleTest;
const checks=[];const check=(v,msg,detail)=>{if(!v){console.error('FAIL '+msg+(detail?(' | '+JSON.stringify(detail)):''));process.exitCode=1;throw Error(msg)}checks.push(msg)};
const total=o=>Object.values(o).reduce((a,b)=>a+b,0);
const bagTotal=()=>total(g.bag());
const slotTotal=()=>{const s=g.state();let n=0;for(const a of [...s.invMain,...s.invHot,...s.invOverflow])if(a)n+=a.n;if(s.cursor)n+=s.cursor.n;for(const a of s.craftGrid)if(a)n+=a.n;return n};
const BAG=g.mcContainers.bag,CR=g.mcContainers.craft,CH=g.mcContainers.chest;
const setStations=(b,k)=>{const p=g.player(),x=Math.floor(p.x),y=Math.floor(p.y),z=Math.floor(p.z);g.raw(x,y,z,b?16:0);g.raw(x+1,y,z,k?17:0);};

// ---- A. 구버전(109) 저장 → MC 슬롯 자동 변환 (0손실) ----
const legacy={selected:0,fly:false,player:{x:40.5,y:16,z:49.5,yaw:0,pitch:-0.1},frontier:{mode:'survival',bag:{2:64,3:10,15:10,101:1,116:5,5:100,300:5,554:2,800:3},dur:{101:50},barSurv:[2,3,15,101,116,0,0,0,0],hp:20,hunger:20,air:10,clock:90,playSeconds:0,storage:{},farm:{},home:null,armor:false,goals:{},questDone:false,weather:'clear',workshop:{meta:{}}}};
g.loadExtra(JSON.parse(JSON.stringify(legacy)));
g.play();
let st=g.state();
check(st.invHot[0].id===2&&st.invHot[0].n===64,'legacy→hotbar 0 keeps 2×64');
check(st.invHot[3].id===101&&st.invHot[3].n===1&&st.invHot[4].id===116&&st.invHot[4].n===5,'legacy→hotbar 101·116 preserved');
check(st.invMain[0].id===5&&st.invMain[0].n===64&&st.invMain[1].id===5&&st.invMain[1].n===36,'legacy→main stacked 5: 64+36 split into 2 slots');
check(st.invMain[2].id===300&&st.invMain[2].n===5&&st.invMain[3].id===554&&st.invMain[4].id===800&&st.invMain[4].n===3,'legacy→main new catalog items preserved');
check(JSON.stringify(g.bag())===JSON.stringify({2:64,3:10,15:10,101:1,116:5,5:100,300:5,554:2,800:3})&&bagTotal()===slotTotal(),'legacy conversion zero-loss (bag == slot sum)',g.bag());
check(st.barSurv.join()==='2,3,15,101,116,0,0,0,0','barSurv mirrors hotbar');

// ---- B. 좌클릭: 들기·놓기·합치기·스왑 ----
g.setInventory('items');
g.mcClick(BAG,0,false);st=g.state();
check(st.cursor&&st.cursor.id===5&&st.cursor.n===64&&!st.invMain[0],'left-click picks up stack');
g.mcClick(BAG,5,false);st=g.state();
check(!st.cursor&&st.invMain[5].id===5&&st.invMain[5].n===64,'left-click places into empty slot');
g.mcClick(BAG,5,false);g.mcClick(BAG,2,false);st=g.state();
check(st.invMain[2].id===5&&st.invMain[2].n===64&&st.cursor.id===300&&st.cursor.n===5,'left-click swaps different item');
g.mcClick(BAG,0,false);st=g.state();
check(!st.cursor&&st.invMain[0].id===300&&st.invMain[0].n===5,'swapped stack placed to empty slot');
g.mcClick(BAG,2,false);g.mcClick(BAG,1,false);st=g.state();
check(st.invMain[1].id===5&&st.invMain[1].n===64&&st.cursor&&st.cursor.id===5&&st.cursor.n===36,'left-click merges same item up to stack limit 64');
g.mcClick(BAG,6,false);st=g.state();
check(!st.cursor&&st.invMain[6].id===5&&st.invMain[6].n===36,'merge remainder placed to empty slot');
check(bagTotal()===slotTotal()&&bagTotal()===200,'items conserved after left ops',bagTotal());

// ---- C. 우클릭: 절반 나누기 / 1개 놓기 ----
g.mcClick(BAG,6,true);st=g.state();
check(st.cursor&&st.cursor.id===5&&st.cursor.n===18&&st.invMain[6].n===18,'right-click splits stack in half (36→18+18)');
g.mcClick(BAG,7,true);st=g.state();
check(st.invMain[7]&&st.invMain[7].id===5&&st.invMain[7].n===1&&st.cursor.n===17,'right-click places one item');
g.mcClick(BAG,7,true);st=g.state();
check(st.invMain[7].n===2&&st.cursor.n===16,'right-click adds one onto same-item slot');
g.mcClick(BAG,0,true);st=g.state();
check(st.invMain[0].id===300&&st.cursor.n===16,'right-click with different item does nothing');
g.mcClick(BAG,8,false);st=g.state();
check(!st.cursor&&st.invMain[8].id===5&&st.invMain[8].n===16,'left-click places remaining cursor');
check(bagTotal()===slotTotal()&&bagTotal()===200,'items conserved after right ops');

// ---- D. Shift+클릭(빠른 이동): 핫바 ↔ 메인 ----
const before={bag:JSON.stringify(g.bag())};
g.mcQuickMove(BAG,0);st=g.state(); // 300×5 main → hotbar first empty (idx5)
check(!st.invMain[0]&&st.invHot[5]&&st.invHot[5].id===300&&st.invHot[5].n===5,'quick move main→hotbar');
g.mcQuickMove(BAG,32);st=g.state(); // hot5 → main
check(st.invHot[5]===null&&st.invMain[0]&&st.invMain[0].id===300,'quick move hotbar→main');
check(JSON.stringify(g.bag())===before.bag,'quick move conserves bag totals');

// ---- E. 드래그 분배 (좌: 균등 / 우: 1개씩) ----
g.mcClick(BAG,1,false); // pick real stack main1 = 5×64
g.mcDragDistribute(BAG,[9,10,11,12],false);g.mcSyncBag();st=g.state();
check(!st.cursor&&st.invMain[9].n===16&&st.invMain[10].n===16&&st.invMain[11].n===16&&st.invMain[12].n===16,'left-drag distributes evenly (64→16×4)');
g.mcClick(BAG,6,true);st=g.state(); // right-click split main6 18 → cursor 9
check(st.cursor&&st.cursor.n===9,'right-click splits 18 → cursor 9');
g.mcDragDistribute(BAG,[13,14,15,16],true);g.mcSyncBag();st=g.state();
check(st.cursor&&st.cursor.n===5&&st.invMain[13].n===1&&st.invMain[14].n===1&&st.invMain[15].n===1&&st.invMain[16].n===1,'right-drag places one per hovered slot (9 → 4 slots + 5 left)');
g.mcClick(BAG,17,false);st=g.state();
check(!st.cursor&&st.invMain[17].n===5,'remaining cursor stack placed');
check(bagTotal()===slotTotal()&&bagTotal()===200,'items conserved after drag',{bag:bagTotal(),slots:slotTotal()});

// ---- F. 닫을 때 커서 자동 복귀 (유실 0) ----
g.mcClick(BAG,9,false); // pick 16
st=g.state();check(st.cursor&&st.cursor.n===16,'cursor holds item before close');
const totBefore=bagTotal();
g.closeInventory();st=g.state();
check(st.cursor===null&&bagTotal()===totBefore&&slotTotal()===totBefore,'closeInventory returns cursor item to bag (0 loss)',{bag:bagTotal(),slots:slotTotal()});
check(g.bag()['5']===100,'plank total restored after close',g.bag()['5']);

// ---- G. 저장/재로드 (구 저장 포맷 하위 호환) ----
const so=g.saveObject();
check(so.frontier.bag['300']===5&&so.frontier.barSurv.length===9,'saveObject keeps bag dict + barSurv');
g.loadExtra(JSON.parse(JSON.stringify(so)));st=g.state();
check(bagTotal()===slotTotal()&&total(so.frontier.bag)===bagTotal(),'reload from save keeps all items',{a:total(so.frontier.bag),b:bagTotal()});

// ---- H. 36칸 초과(넘침) 무손실 ----
g.loadExtra({selected:0,fly:false,frontier:{mode:'survival',bag:{2:64*40},dur:{},barSurv:[0,0,0,0,0,0,0,0,0],hp:20,hunger:20,air:10,clock:90,playSeconds:0,storage:{},farm:{},home:null,armor:false,goals:{},questDone:false,weather:'clear',workshop:{meta:{}}}});
st=g.state();
check(st.invMain.filter(Boolean).length===27&&st.invOverflow.length===13,'40 stacks → 27 main slots + 13 overflow stacks (no loss)',{h:st.invHot.filter(Boolean).length,m:st.invMain.filter(Boolean).length,o:st.invOverflow.length});
check(bagTotal()===64*40&&slotTotal()===64*40,'overflow items all counted');
g.mcClick(BAG,36,false);st=g.state();
check(st.cursor&&st.cursor.n===64,'overflow slot clickable with cursor');
g.mcClick(BAG,0,false);st=g.state(); // main0 has 2×64 too? swap similar → place back to main0? main0 occupied 2×64 → swap
check(bagTotal()===64*40&&slotTotal()===64*40,'overflow move conserved');
// 50종 구버전 저장 → overflow
const many={};for(let i=1;i<=50;i++)many[i]=i;
g.loadExtra({selected:0,fly:false,frontier:{mode:'survival',bag:many,dur:{},barSurv:[0,0,0,0,0,0,0,0,0],hp:20,hunger:20,air:10,clock:90,playSeconds:0,storage:{},farm:{},home:null,armor:false,goals:{},questDone:false,weather:'clear',workshop:{meta:{}}}});
st=g.state();
check(bagTotal()===1275&&slotTotal()===1275&&st.invOverflow.length>0,'legacy 50-kind bag → 36 slots + overflow, 0 loss',{bag:bagTotal(),slots:slotTotal(),ov:st.invOverflow.length});

// ---- I. 2×2 손 제작 (그리드 매칭·1회 제작·최대 제작) ----
g.loadExtra(JSON.parse(JSON.stringify(legacy)));g.play();setStations(false,false);g.setInventory('craft');g.renderInventory();
st=g.state();
check(st.craftGrid.length===9&&g.state().mcBench===false,'craft grid state exists (no bench → 2×2)');
g.mcClick(BAG,0,false);st=g.state(); // main0 = 5×64 (planks)
check(st.cursor&&st.cursor.id===5&&st.cursor.n===64,'picked main0 plank stack');
g.mcClick(CR,0,false);st=g.state();
check(st.craftGrid[0]&&st.craftGrid[0].id===5&&st.craftGrid[0].n===64,'cursor stack placed into 2×2 craft cell');
let matches=g.mcGridMatches();
check(matches.includes(g.recipes.find(r=>r[0]===15)),'2×2 grid {5:1} matches planks→판재 recipe');
const planksBefore=g.bag()['15']||0;
g.mcCraftOnce();st=g.state();
check((g.bag()['15']||0)===planksBefore+4&&st.craftGrid[0].n===63,'craft once consumes 1 ingredient, yields 4');
g.mcCraftMax();st=g.state();
check(!st.craftGrid[0]&&(g.bag()['15']||0)===planksBefore+4+63*4,'shift/max craft crafts until cell empty (63 more)');
check(g.bag()['5']===36,'64-stack consumed, second 36-stack untouched',g.bag()['5']);
check(bagTotal()===slotTotal(),'craft conserves totals');

// ---- J. 3×3 작업대 제작 + 중복 레시피 선택 ----
g.loadExtra({selected:0,fly:false,frontier:{mode:'survival',bag:{3:3,119:2,13:1,112:1},dur:{},barSurv:[3,119,0,0,0,0,0,0,0],hp:20,hunger:20,air:10,clock:90,playSeconds:0,storage:{},farm:{},home:null,armor:false,goals:{},questDone:false,weather:'clear',workshop:{meta:{}}}});
g.play();setStations(true,true);g.setInventory('craft');g.renderInventory();
st=g.state();
check(st.craftGrid.length===9&&g.state().mcBench===true&&g.state().mcKiln===true,'bench/kiln blocks nearby → 3×3 grid mode');
g.mcFillRecipe(g.recipes.find(r=>r[0]===101));st=g.state();
check(st.craftGrid.filter(Boolean).length===5&&st.craftGrid[0].id===3&&st.craftGrid[2].id===3&&st.craftGrid[3].id===119&&st.craftGrid[4].id===119,'recipe book fills 3×3 pattern (3 stone in row + 2 sticks)');
matches=g.mcGridMatches();
check(matches.some(r=>r[0]===101)&&matches.some(r=>r[0]===104)&&matches.length===2,'duplicate ingredient recipes both matched (101·104)');
check(g.mcGridMatch()[0]===101,'default picks first candidate 101');
g.mcFillRecipe(g.recipes.find(r=>r[0]===104));st=g.state();
check(st.mcPicked&&st.mcPicked[0]===104&&g.mcGridMatch()[0]===104,'choosing candidate in recipe book sets result (104)');
g.mcCraftOnce();st=g.state();
check(g.bag()['104']===1&&!st.craftGrid[0],'result click crafts chosen recipe (stone axe)');
check(g.bag()['3']===undefined&&g.bag()['119']===undefined,'ingredients consumed exactly');

// ---- K. 레시피 북: 전 제작법(464종) 전수 매핑·제작 가능 검증 ----
const allRecipes=g.recipes;
check(allRecipes.length===464,'total recipes = 464 (53 base + 1 + 410 catalog)',allRecipes.length);
setStations(true,true);
let gridDone=0,directDone=0,failed=[];
for(const r of allRecipes){
  const bag={};for(const [id,n] of Object.entries(r[2]))bag[id]=n+2;
  g.loadExtra({selected:0,fly:false,frontier:{mode:'survival',bag,dur:{},barSurv:[0,0,0,0,0,0,0,0,0],hp:20,hunger:20,air:10,clock:90,playSeconds:0,storage:{},farm:{},home:null,armor:false,goals:{},questDone:false,weather:'clear',workshop:{meta:{}}}});
  g.play();setStations(true,true);g.setInventory('craft');g.renderInventory();
  const out0=g.bag()[r[0]]||0;
  g.mcFillRecipe(r);
  const s=g.state();
  const inGrid=s.craftGrid.some(Boolean);
  if(inGrid){
    const m=g.mcGridMatches();
    if(!m.includes(r)){failed.push([r[0],'no-match']);continue}
    g.mcCraftOnce();
    if((g.bag()[r[0]]||0)!==out0+r[1]){failed.push([r[0],'yield',g.bag()[r[0]],out0]);continue}
    gridDone++;
  }else{
    if((g.bag()[r[0]]||0)!==out0+r[1]){failed.push([r[0],'direct-yield']);continue}
    directDone++;
  }
}
check(failed.length===0,'all 464 recipes mapped & craftable (grid '+gridDone+' + direct '+directDone+')',failed.slice(0,5));
// 2×2(손)에서도 손 전용 제작법 전부 가능: total<=4 → grid, >4 → direct craft
setStations(false,false);
let handGrid=0,handDirect=0,handFail=[];
for(const r of allRecipes.filter(r=>r[3]==='hand')){
  const bag={};for(const [id,n] of Object.entries(r[2]))bag[id]=n+2;
  g.loadExtra({selected:0,fly:false,frontier:{mode:'survival',bag,dur:{},barSurv:[0,0,0,0,0,0,0,0,0],hp:20,hunger:20,air:10,clock:90,playSeconds:0,storage:{},farm:{},home:null,armor:false,goals:{},questDone:false,weather:'clear',workshop:{meta:{}}}});
  g.play();setStations(false,false);g.setInventory('craft');g.renderInventory();
  const out0=g.bag()[r[0]]||0;
  g.mcFillRecipe(r);
  const s=g.state();
  if(s.craftGrid.some(Boolean)){const m=g.mcGridMatches();if(!m.includes(r)){handFail.push([r[0],'no-match2x2']);continue}g.mcCraftOnce();if((g.bag()[r[0]]||0)!==out0+r[1]){handFail.push([r[0],'yield2x2']);continue}handGrid++}
  else{if((g.bag()[r[0]]||0)!==out0+r[1]){handFail.push([r[0],'direct2x2']);continue}handDirect++}
}
check(handFail.length===0,'all 69 hand recipes craftable without bench (grid '+handGrid+' + direct '+handDirect+')',handFail);

// ---- L. 제작 창 닫을 때 그리드 재료·커서 자동 복귀 (유실 0) ----
g.loadExtra(JSON.parse(JSON.stringify(legacy)));g.play();setStations(false,false);g.setInventory('craft');g.renderInventory();
g.mcClick(BAG,0,false);g.mcClick(CR,0,false);st=g.state();
check(st.craftGrid[0]&&st.craftGrid[0].id===5&&st.craftGrid[0].n===64,'materials left on craft grid');
g.mcClick(BAG,27,false);st=g.state();check(st.cursor&&st.cursor.id===2&&st.cursor.n===64,'cursor holds item while craft grid occupied');
g.closeInventory();st=g.state();
check(st.cursor===null&&!st.craftGrid.some(Boolean)&&g.bag()['5']===100&&g.bag()['2']===64&&slotTotal()===bagTotal()&&bagTotal()===200,'closing craft returns grid materials + cursor to bag (0 loss)',{b5:g.bag()['5'],b2:g.bag()['2'],slots:slotTotal(),bag:bagTotal()});

// ---- M. 상자 ↔ 가방 (같은 커서 엔진·빠른 이동·저장 동기화) ----
g.loadExtra({selected:0,fly:false,player:{x:40.5,y:16,z:49.5,yaw:0,pitch:-0.1},frontier:{mode:'survival',bag:{2:70,3:5,116:4},dur:{},barSurv:[2,3,116,0,0,0,0,0,0],hp:20,hunger:20,air:10,clock:90,playSeconds:0,storage:{},farm:{},home:null,armor:false,goals:{},questDone:false,weather:'clear',workshop:{meta:{}}}});
g.play();
const px=Math.floor(g.player().x),py=Math.floor(g.player().y),pz=Math.floor(g.player().z);
g.raw(px+1,py,pz,23);
g.setInventory('chest');g.renderInventory();
st=g.state();
check(st.chestSlots.length===27&&st.chestSlots.filter(Boolean).length===0,'chest tab loads 27 empty chest slots');
check(st.invHot[0].id===2&&st.invHot[0].n===64&&st.invMain[0].id===2&&st.invMain[0].n===6,'bag slots rebuilt alongside chest');
g.mcQuickMove(BAG,27);st=g.state();
check(st.chestSlots[0]&&st.chestSlots[0].id===2&&st.chestSlots[0].n===64&&!st.invHot[0],'shift-click bag→chest moves whole stack');
g.mcClick(CH,0,true);st=g.state();
check(st.cursor&&st.cursor.id===2&&st.cursor.n===32&&st.chestSlots[0].n===32,'right-click in chest splits 64→32+32');
g.mcClick(BAG,32,true);st=g.state();
check(st.cursor.n===31&&st.invHot[5]&&st.invHot[5].id===2&&st.invHot[5].n===1,'right-click places one from cursor into bag slot');
g.mcClick(BAG,32,false);st=g.state();
check(!st.cursor&&st.invHot[5].n===32,'left-click merges remaining cursor onto same item (1+31=32)');
g.mcQuickMove(BAG,32);st=g.state();
check(!st.invHot[5]&&st.chestSlots[0].n===64,'shift-click bag→chest merges into existing chest stack');
g.mcClick(CH,0,false);g.mcClick(BAG,32,false);st=g.state();
check(!st.cursor&&st.invHot[5].n===64&&!st.chestSlots[0],'left-click moves stack chest→bag (swap-free)');
g.mcClick(BAG,32,false);st=g.state();check(st.cursor&&st.cursor.n===64,'cursor holds bag item before closing chest');
g.closeInventory();st=g.state();
check(st.cursor===null&&(g.bag()['2']||0)===70&&slotTotal()===bagTotal(),'closing chest returns cursor item to bag slots (0 loss)',{bag2:g.bag()['2'],bagslots:slotTotal()});
check((g.bag()['2']||0)+st.chestSlots.reduce((a,x)=>a+(x&&x.id===2?x.n:0),0)===70,'chest+bag item total conserved (70)',{bag2:g.bag()['2']});
check(st.chestSlots[0]===null||st.chestSlots[0]===undefined,'chest empty after all items returned');
g.setInventory('chest');g.renderInventory();st=g.state();
check(st.chestSlots.filter(Boolean).length===0,'storage dict synced (empty chest reloads empty)');

// ---- N. 창작 모드는 기존 팔레트 유지 ----
g.setMode('creative');g.setInventory('items');g.renderInventory();
check(els.invGrid.children.length>=470,'creative palette still lists >=470 items (unchanged)');
g.setMode('survival');

console.log(checks.join('\n'));
console.log('All '+checks.length+' MC inventory checks passed');

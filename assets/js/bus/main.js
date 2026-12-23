import {placeSurfaceTrain} from './transit.js?v=20261223bushq4';
import * as T from '../landing/vendor/three.module.min.js';
import {groundHeight,roads,routes,nearestRoad,routePosition,clamp,toll,intersections,stopLineOffset,medianStops,placeInfo,rail,railDipY,subwayLines,CITY,river,landmarks} from './map.js?v=20261223bushq3';
import {buildWorld,box,mat,applyTimeOfDay,setSignalState} from './world.js?v=20261223bushq4';
import {makeBus,person,createWalkers,updateWalkers} from './vehicle.js?v=20261223bushq4';
import {createState,gearName,shift,selectGear,liveSlot,simulationMinute,stopDistance,atStop,roadLimit,tick,recover,groupsFor,fareAmount,verifyFare,typeName,alightRatio,demandFor,TIME_SLOTS,TIME_BY_ID,slotById,signalPhase,crossSignalPhase,phaseName,nextSignal,trainZ,trainStates,crossingActive,crossingActiveAt,crossingInfo,RAILRUN,CROSSINGS,congestionFor,trafficStatus,BUS_TYPES,busTypeById,recommendedTypes} from './sim.js?v=20261223bushq3';
import {createTraffic} from './traffic.js?v=20261223bushq4';
import {createMapView} from './mapview.js?v=20261223bushq3';
import {createInteriorHost} from './interiors.js?v=20261223bushq4';
import {createWalk,updateWalk,walkCamera,nearDoor,EYE} from './walk.js?v=20261223bushq3';
const $=id=>document.getElementById(id),coarse=matchMedia('(pointer:coarse)').matches;let gazeYaw=0,gazePitch=0,gazeActive=false;
let player=null,interiorHost=null,walking=false,walkInput={f:false,b:false,l:false,r:false,run:false},walkPrompt='',lastInteract=0;
let softGL=false;
let renderer,scene,camera,world,bus,s,playing=false,paused=false,route=routes.trunk,trans='auto',slotId='morning',busType='low',view=0,lookRight=false,lookAngle=0,dragAngle=0,dragPitch=0,groups=[],waiting=[],onboard=[],alighters=[],fareType='adult',fareCount=1,pending=null,stage='idle',boardTimer=0,alightRemaining=0,stopServed=false,notice='',noticeUntil=0,last=performance.now(),hudAcc=0,audio,engineOsc,engineGain,acc=0,frames=0,quality=1,walkers=[],walkTime=0,freeCam=false,traffic=null,trafficInfo={congestion:1,label:'원활'},mapView=null;let mapMode='full',driveStart='morning';const input={left:false,right:false,gas:false,brake:false};
const npcRoot=new T.Group(),pedRoot=new T.Group(),stopMark=new T.Group();const map=$('map').getContext('2d');const status=(msg,sec=3)=>{notice=msg;noticeUntil=performance.now()+sec*1000;};
// 교통카드 단말기: 화면 표시 + 모바일 배경막 + 상태 클래스
const setReader=open=>{$('reader').hidden=!open;const bd=$('readerBackdrop');if(bd)bd.hidden=!open;document.body.classList.toggle('reader-open',open);};
function init(){renderer=new T.WebGLRenderer({canvas:$('scene'),antialias:true,powerPreference:'high-performance'});{const gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info');const glName=dbg?String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)):'';softGL=/swiftshader|llvmpipe|software/i.test(glName);}renderer.setPixelRatio(softGL?Math.min(devicePixelRatio||1,.8):Math.min(devicePixelRatio||1,coarse?1.15:1.5));renderer.setSize(innerWidth,innerHeight,false);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;renderer.shadowMap.enabled=!coarse&&!softGL;renderer.shadowMap.type=T.PCFSoftShadowMap;scene=new T.Scene();scene.fog=new T.FogExp2(0xa7c9e4,.0015);world=buildWorld(scene);interiorHost=createInteriorHost(scene);player=createWalk(scene,camera);scene.add(npcRoot,stopMark,pedRoot);const allStops=Object.values(routes).flatMap(r=>r.stops);walkers=createWalkers(pedRoot,softGL?36:coarse?65:150,roads,allStops);traffic=createTraffic(scene,{maxCars:softGL?58:coarse?110:220,maxBikes:softGL?8:coarse?12:24,busCount:softGL?5:coarse?8:16});camera=new T.PerspectiveCamera(69,innerWidth/innerHeight,.07,2600);camera.position.set(-770,16,-205);camera.lookAt(-700,4,-178);const marker=new T.Mesh(new T.RingGeometry(3.5,3.9,40),new T.MeshBasicMaterial({color:0x5ff5ae,side:T.DoubleSide,transparent:true,opacity:.82,depthWrite:false}));marker.rotation.x=-Math.PI/2;marker.position.y=.32;stopMark.add(marker);const post=new T.Mesh(new T.CylinderGeometry(.12,.12,5,8),new T.MeshBasicMaterial({color:0x7fffc2,transparent:true,opacity:.5}));post.position.y=2.8;stopMark.add(post);stopMark.visible=false;applySlot(slotId,true);syncSignals(0);wireMap();window.addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.fov=innerWidth/innerHeight<1.05?78:69;camera.updateProjectionMatrix();});}
function syncSignals(t){if(world&&world.updateSignals)world.updateSignals(t);}
function wireMap(){mapView=createMapView(world);if(!mapView)return;const open=$('openMap'),close=$('mapClose');if(open)open.onclick=()=>mapView.open();const mini=$('miniMap');if(mini){mini.onclick=()=>mapView.open();mini.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();mapView.open();}};}if(close)close.onclick=()=>mapView.close();for(const b of document.querySelectorAll('#mapSlots [data-mslot]'))b.onclick=()=>mapView.setSlot(b.dataset.mslot);for(const c of document.querySelectorAll('#mapLayers [data-layer]'))c.onchange=()=>mapView.toggleLayer(c.dataset.layer,c.checked);}
function applySlot(id,quiet){slotId=id;const slot=slotById(id);for(const b of document.querySelectorAll('[data-slot]'))b.classList.toggle('selected',b.dataset.slot===id);if(scene&&world)applyTimeOfDay(scene,world.lights,slot,renderer);if(!quiet)status(`${slot.clock} ${slot.label} 운행 · 하늘과 승객 수요가 바뀝니다.`,2.4);}
function audioInit(){try{if(!audio){audio=new (window.AudioContext||window.webkitAudioContext)();engineOsc=audio.createOscillator();engineGain=audio.createGain();const f=audio.createBiquadFilter();f.type='lowpass';f.frequency.value=180;engineOsc.type='sawtooth';engineOsc.frequency.value=35;engineGain.gain.value=0;engineOsc.connect(f).connect(engineGain).connect(audio.destination);engineOsc.start();}audio.resume().catch(()=>{});}catch{}}
function sound(freq=860,duration=.13,vol=.06){if(!audio)return;const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=freq;o.type=freq<350?'triangle':'sine';g.gain.setValueAtTime(vol,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+duration);}
function bellChime(){sound(1180,.16,.055);setTimeout(()=>sound(880,.22,.05),150);}
function clearNPC(){npcRoot.clear();waiting=[];alighters=[];}
function selectRoute(id){route=routes[id];const rec=recommendedTypes(id);if(!rec.includes(busType))busType=rec[0];for(const el of document.querySelectorAll('[data-route]'))el.classList.toggle('selected',el.dataset.route===id);$('routeDesc').textContent=route.desc;updateVehicleUI();}
function updateVehicleUI(){const rec=recommendedTypes(route.id);for(const el of document.querySelectorAll('[data-vehicle]')){const id=el.dataset.vehicle;el.classList.toggle('selected',id===busType);el.classList.toggle('recommended',rec.includes(id));}const bt=busTypeById(busType);const el=$('vehicle');if(el)el.textContent=`${bt.short} ${bt.capacity}인승`;const vs=$('vehSpec');if(vs)vs.textContent=`${bt.maker} ${bt.model} (${bt.modelEn}) · 전장 ${bt.len}m · 정원 ${bt.capacity}인 · ${bt.fuel} ${bt.engine} · 최고 ${bt.maxSpeed}km/h`;}
function selectVehicle(id){if(!BUS_TYPES.some(t=>t.id===id))return;busType=id;updateVehicleUI();const bt=busTypeById(id);status(`${bt.maker} ${bt.model} 선택 · ${bt.fuel}(${bt.engine}) · ${bt.len}m · 정원 ${bt.capacity}인 · 최고 ${bt.maxSpeed}km/h`,3.2);}
function spawnVehScene(){if(!scene)return;}
function bumpBusTex(){if(!bus||!renderer)return;bus.g.traverse(o=>{if(!o.isMesh||!o.material)return;const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms){if(!m)continue;for(const k of ['map','emissiveMap','alphaMap']){const t=m[k];if(t&&t.isCanvasTexture){t.needsUpdate=true;if(renderer.initTexture)renderer.initTexture(t);}}}});}
function disposeBusG(root){if(!root)return;root.traverse(o=>{if(!o.isMesh)return;if(o.geometry&&!o.userData.shareGeo)o.geometry.dispose();const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms){if(!m)continue;for(const k of ['map','emissiveMap','alphaMap']){const t=m[k];if(t&&t.isCanvasTexture)t.dispose();}m.dispose();}});}
function start(){if(!renderer)return;audioInit();applySlot(slotId,true);if(bus){scene.remove(bus.g);disposeBusG(bus.g);}clearNPC();onboard=[];driveStart=slotId;s=createState(route,trans,slotId,busType);setupGearGate();bus=makeBus(scene,route,busType);bus.g.traverse(o=>{if(o.isMesh)o.receiveShadow=true;});bumpBusTex();setTimeout(()=>{if(bus&&renderer)bumpBusTex();},260);bus.g.position.set(s.x,groundHeight(s.x,s.z,Math.max(0,bus.g.position.y-.085))+.085,s.z);bus.g.rotation.y=s.heading;view=0;freeCam=false;lookRight=false;dragAngle=0;dragPitch=0;lookAngle=0;playing=true;paused=false;pending=null;notice='';$('menu').hidden=true;$('finish').hidden=true;$('hud').hidden=false;$('resume').hidden=true;setReader(false);const bt=busTypeById(busType);$('routeBadge').textContent=`${route.no} · ${route.name} · ${bt.short} · ${slotById(slotId).label}`;$('routeBadge').style.background='#'+route.color.toString(16).padStart(6,'0');prepareStop();updateHUD();updateCamera(1);status(`${slotById(slotId).clock} ${slotById(slotId).label} 운행 시작 · ${bt.name} · 정차 후 앞문을 열어 승객을 태우세요.`,5);}
function prepareStop(){clearNPC();pending=null;stage='idle';stopServed=false;boardTimer=0;fareType='adult';fareCount=1;setReader(false);const p=s.route.stops[s.stopIndex];if(!p){stopMark.visible=false;return;}stopMark.position.set(p.x,0,p.z);stopMark.visible=true;groups=groupsFor(p,s.stopIndex,s.route,slotId);let n=0;const spread=p.median?.5:0,gap=p.median?.5:0,perRow=p.median?6:12,step=p.median?.78:.65;for(const group of groups){group.npcs=[];for(let i=0;i<group.count;i++){const npc=person(npcRoot,{kind:group.kind},n);const k=n++;const right={x:-p.dz,z:p.dx};npc.g.position.set(p.curbX+right.x*spread-p.dx*(k%perRow)*step,.26,p.curbZ+right.z*spread-p.dz*(k%perRow)*step);npc.g.position.x+=right.x*Math.floor(k/perRow)*gap;npc.g.position.z+=right.z*Math.floor(k/perRow)*gap;npc.g.rotation.y=Math.atan2(-right.x,-right.z);group.npcs.push(npc);waiting.push(npc);}}
const ratio=alightRatio(p,slotId);alightRemaining=p.terminal?s.passengers:Math.min(s.passengers,Math.round(s.passengers*ratio)+(Math.random()<.35?1:0));if(s.stopIndex&&s.passengers&&alightRemaining===0&&Math.random()<.4)alightRemaining=1;}
function worldPoint(x,y,z){return bus.g.localToWorld(new T.Vector3(x,y,z));}
function toggleDoor(i){if(!playing||paused)return;if(!s.door[i]&&Math.abs(s.speed)>.4){status('완전히 정차한 뒤 문을 열어 주세요.');return;}if(s.door[i]&&((i===0&&(pending||stage==='boarding'))||(i===1&&alighters.length))){status('승하차가 끝날 때까지 문을 열어 주세요.');return;}s.door[i]=!s.door[i];sound(s.door[i]?420:270,.18,.035);if(s.door[i]&&!atStop(s))status('정류장 정차 위치에서 문을 열어 주세요.');}
function moveNPC(npc,target,dt,speed=2.9){const pos=npc.g.position,dx=target.x-pos.x,dz=target.z-pos.z,d=Math.hypot(dx,dz);if(d>.08){const m=Math.min(d,dt*speed);pos.x+=dx/d*m;pos.z+=dz/d*m;npc.g.rotation.y=Math.atan2(dx,dz);}pos.y+=(target.y-pos.y)*Math.min(1,dt*6);npc.walk(s.time,d>.08);return d<.15&&Math.abs(pos.y-target.y)<.15;}
function spawnOnboard(group){for(let k=0;k<group.count;k++){if(onboard.length>=bus.capacityVisible)break;const p=person(bus.g,{kind:group.kind},onboard.length+2);const i=onboard.length;const z=bus.back+1.2+Math.floor(i/2)*.92;const x=(bus.seatXs?bus.seatXs[i%bus.seatXs.length]:.86);p.g.position.set(x,FYOF(bus),Math.min(bus.front-2.8,z));p.g.scale.y*=.68;p.g.rotation.y=0;onboard.push(p);}}
function FYOF(b){return b.type?b.type.floor+.06:.93;}
function readerOpen(){if(pending&&lookRight&&view===0){setReader(true);updateReader();}}
function toggleLook(){if(!playing||paused)return;lookRight=!lookRight;if(lookRight){view=0;dragAngle=0;dragPitch=0;readerOpen();}else setReader(false);}
function updateReader(){const txt=pending?`${typeName[pending.type]} ${pending.count}명 요청\n${typeName[fareType]} ${fareCount}명 선택`:'카드를 대 주세요';$('readerDisplay').textContent=txt;$('fareCount').textContent=`${fareCount}명`;for(const b of document.querySelectorAll('[data-fare]'))b.classList.toggle('selected',b.dataset.fare===fareType);}
function confirmFare(){if(!pending)return;if(!verifyFare(pending,fareType,fareCount)){$('readerDisplay').textContent='요금 종류 또는 인원을 확인하세요';sound(250,.2);return;}pending.paid=true;pending=null;stage='boarding';setReader(false);lookRight=false;sound(1040,.13);status('교통카드 결제 완료');}

/* ======================= 도보 모드 / 실내 ======================= */
const fadeEl=()=>$('fade');
function fadeFlash(ms=260){const f=fadeEl();if(!f)return;f.classList.add('on');setTimeout(()=>f.classList.remove('on'),ms);}
function nearBus(){if(!bus||!s)return 99;return Math.hypot(player.x-s.x,player.z-s.z);}
function canExitBus(){return playing&&!paused&&s&&Math.abs(s.speed)<.35;}
function exitBus(){
  if(!playing||paused)return;
  if(!canExitBus()){status('완전히 정차한 뒤 하차할 수 있습니다.',2.6);return;}
  bus.g.updateMatrixWorld(true);
  const p=worldPoint(-2.15,0,bus.doorAt[0]-.1);
  player.place(p.x,p.z,s.heading-Math.PI/2);
  player.mode='street';walking=true;
  $('hud').classList.add('walking');
  $('walkBar').hidden=false;$('walkUse').hidden=true;$('walkBoard').hidden=false;
  document.querySelectorAll('.actions,.controls,.dash').forEach(el=>el.style.display='none');
  for(const k in walkInput)walkInput[k]=false;
  setReader(false);
  fadeFlash();
  status('도보 모드 · 건물 앞에서 E로 입장, 버스 근처에서 탑승',5);
  syncJoy();
}
function boardBus(){
  if(!bus||nearBus()>7.5){status('버스 가까이에서 탑승할 수 있습니다.',2.4);return;}
  walking=false;player.inside=null;$('hud').classList.remove('walking');
  $('walkBar').hidden=true;$('joy').hidden=true;
  document.querySelectorAll('.actions,.controls,.dash').forEach(el=>el.style.display='');
  for(const k in input)input[k]=false;delete input.wheel;
  fadeFlash();
  status('운전석으로 복귀했습니다.',2.4);
  updateCamera(1);
}
function enterPlace(rec){
  if(!interiorHost)return;
  const ctx=interiorHost.open(rec);
  player.inside=ctx;player.place(ctx.x,ctx.z,ctx.yaw);player.mode='inside';
  if(world&&world.lights){world.lights.hemi.intensity=.3;world.lights.sun.intensity=.2;world.lights.fill.intensity=.08;}
  walking=true;
  $('hud').classList.add('walking');
  $('walkBar').hidden=false;$('walkUse').hidden=false;$('walkBoard').hidden=true;
  document.querySelectorAll('.actions,.controls,.dash').forEach(el=>el.style.display='none');
  fadeFlash();
  $('walkBoard').textContent='나가기 E';
  status(`${rec.name||'실내'} · 나가려면 입구에서 E`,4);
}
function exitPlace(){
  const rec=player.inside&&interiorHost?interiorHost.current:null;
  if(interiorHost)interiorHost.close();
  if(rec&&rec.doorX!==undefined&&rec.doorX!==null){
    const nx=Math.sin(rec.ry||0),nz=Math.cos(rec.ry||0);
    player.place(rec.doorX+nx*2.2,rec.doorZ+nz*2.2,Math.atan2(nx,nz));
  }else player.place(player.x,player.z+2,player.yaw);
  player.mode='street';player.inside=null;
  if(scene&&world)applyTimeOfDay(scene,world.lights,slotById(slotId),renderer);
  $('walkBoard').textContent='버스 탑승';
  fadeFlash();
  status('밖으로 나왔습니다.',2);
}
function interact(){
  if(!walking)return;
  if(player.mode==='inside'){
    const c=player.inside;
    if(c&&Math.hypot(player.x-c.exit.x,player.z-c.exit.z)<3.2)exitPlace();
    else status('입구(문) 쪽으로 가서 E를 눌러 나갑니다.',2);
    return;
  }
  if(nearBus()<7.5){boardBus();return;}
  const door=nearDoor(player,world.enterables||[],3.6);
  if(door)enterPlace(door);
  else status('출입구 근처에서 E를 누르면 들어갈 수 있습니다.',2.4);
}
function doExitBus(){if(walking)boardBus();else exitBus();}
function syncJoy(){const j=$('joy');if(j)j.hidden=!walking;}

function service(dt){if(!atStop(s))return;const p=s.route.stops[s.stopIndex];if(!p)return;
if(s.door[1]&&s.doorAnim[1]>.8&&alightRemaining>0&&alighters.length===0){const old=onboard.pop();if(old)bus.g.remove(old.g);const npc=person(npcRoot,{kind:old?old.kind:'adult'},s.alighted);npc.g.position.copy(worldPoint(-.8,.94,bus.doorAt[1]));alighters.push({npc,phase:0});}
for(let i=alighters.length-1;i>=0;i--){const a=alighters[i],target=a.phase===0?worldPoint(-2.05,0,bus.doorAt[1]):new T.Vector3(p.curbX-p.dx*10,.25,p.curbZ-p.dz*10);if(moveNPC(a.npc,target,dt,2.8)){if(a.phase===0){a.phase=1;alightRemaining--;s.passengers--;s.alighted++;}else{npcRoot.remove(a.npc.g);alighters.splice(i,1);}}}
if(groups.length&&s.door[0]&&s.doorAnim[0]>.8){const g=groups[0];if(stage==='idle'){stage='approach';boardTimer=0;}if(stage==='approach'){let ready=true;for(let i=0;i<g.npcs.length;i++){const n=g.npcs[i],target=worldPoint(-1.95-i*.50,0,bus.doorAt[0]-.20);if(!moveNPC(n,target,dt))ready=false;}if(ready){if(g.manual){pending=g;stage='fare';fareType='adult';fareCount=1;status(`승객: ${typeName[g.type]} ${g.count}명 찍어 주세요! Q로 고개를 돌리세요.`,8);readerOpen();}else{g.paid=true;stage='boarding';sound(900,.1);}}}if(stage==='boarding'){boardTimer+=dt;let all=true;for(let i=0;i<g.npcs.length;i++){const n=g.npcs[i];if(!n.g.parent)continue;if(boardTimer<i*.08){all=false;continue;}if(moveNPC(n,worldPoint(-.45,.95,bus.doorAt[0]-.4),dt,3.0)){npcRoot.remove(n.g);}else all=false;}if(all){s.passengers+=g.count;s.boarded+=g.count;s.revenue+=fareAmount(g);spawnOnboard(g);groups.shift();stage='idle';}}}
if(!groups.length&&!alightRemaining&&!alighters.length&&!stopServed){stopServed=true;if(!(s.stopIndex===0&&!s.boarded))status(p.terminal?'종점 도착! 문을 닫으면 운행이 종료됩니다.':'승하차 완료 · 문을 닫고 출발하세요.',5);}
if(stopServed&&!s.door.some(Boolean)&&s.doorAnim.every(v=>v<.05)){if(p.terminal){finish();return;}s.stopIndex++;s.bell=false;prepareStop();}
if(!alightRemaining&&!alighters.length&&s.bell)s.bell=false;}
function finish(){playing=false;paused=false;$('hud').hidden=true;$('finish').hidden=false;setReader(false);const won=Math.round(s.score);$('result').textContent=`${s.route.no} ${s.route.name} · ${slotById(slotId).clock} ${slotById(slotId).label} · 안전점수 ${won}/100 · 승차 ${s.boarded}명 · 하차 ${s.alighted}명 · 운송수입 ${s.revenue.toLocaleString('ko-KR')}원 · 운행 ${Math.floor(s.time/60)}분 ${Math.floor(s.time%60)}초`;if(engineGain)engineGain.gain.value=0;}
function togglePause(){if(!playing)return;paused=!paused;if(paused){lookRight=false;setReader(false);}$('menu').hidden=!paused;$('resume').hidden=!paused;$('hud').hidden=paused;for(const k in input)input[k]=false;delete input.wheel;if(paused&&engineGain)engineGain.gain.value=0;}
function cameraMode(){freeCam=false;view=(view+1)%3;lookRight=false;dragAngle=dragPitch=0;setReader(false);status(['운전석 시점','외부 추적 시점','높은 시점'][view],1.5);}
function gazeAllowed(){return !coarse&&playing&&!paused&&$('reader').hidden!==false&&!document.body.classList.contains('reader-open');}
function updateCamera(dt){if(!bus)return;bus.g.updateMatrixWorld(true);
const gate=gazeAllowed(),gy=gate?gazeYaw:0,gp=gate?gazePitch:0;
const wantYaw=lookRight?-1.15:clamp(dragAngle+gy,-1.5,1.5),wantPitch=clamp(dragPitch+gp,-.5,.55);
lookAngle+=(wantYaw-lookAngle)*Math.min(1,dt*8);
let pos,target;
if(view===0){const narrow=innerWidth/innerHeight<1.05,ex=.55,ez=narrow?bus.front-1.66:bus.front-2.30;pos=worldPoint(ex,bus.eyeY,ez);target=worldPoint(ex+Math.sin(lookAngle)*8,bus.eyeY-.02+wantPitch*5-(lookRight?1.55:0),ez+Math.cos(lookAngle)*8);camera.position.copy(pos);camera.lookAt(target);}
else{const angle=lookAngle;pos=worldPoint(Math.sin(angle)*14,view===1?5.5:14,-(view===1?12:20)*Math.cos(angle));target=worldPoint(0,1.7,3);camera.position.lerp(pos,Math.min(1,dt*7));camera.lookAt(target);}}function drawMap(){const c=map,W=220,H=150,scale=s.route.id==='village'?.52:.22,cx=s.x,cz=s.z;const pt=(x,z)=>[W/2+(x-cx)*scale,H/2+(z-cz)*scale];c.fillStyle='#142b3a';c.fillRect(0,0,W,H);c.fillStyle='#285e83';const [wx]=pt(river.x0,0);c.fillRect(wx,0,(river.x1-river.x0)*scale,H);c.lineCap='round';
const med=pt(-660,-180),med2=pt(634,-180);c.strokeStyle='#2f7ec4';c.lineWidth=4;c.beginPath();c.moveTo(...med);c.lineTo(...med2);c.stroke();
for(const r of roads){const a=pt(...r.a),b=pt(...r.b);c.strokeStyle=r.type==='highway'?'#788f9a':'#4a6574';c.lineWidth=r.w*scale*.7;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();}c.strokeStyle='#75c6ff';c.lineWidth=2.5;c.beginPath();s.route.path.forEach((p,i)=>i?c.lineTo(...pt(...p)):c.moveTo(...pt(...p)));c.stroke();for(const [i,p] of s.route.stops.entries()){const [x,z]=pt(p.x,p.z);c.beginPath();c.arc(x,z,i===s.stopIndex?4:2.5,0,Math.PI*2);c.fillStyle=i<s.stopIndex?'#647983':i===s.stopIndex?'#ffda67':p.median?'#9fe4ff':'#b8f7db';c.fill();}
for(const sig of world.signals){const [x,z]=pt(sig.light.x,sig.light.z),ph=signalPhase(sig.light,s.time);if(Math.abs(x)<W&&Math.abs(z)<H){c.beginPath();c.arc(x,z,2.4,0,Math.PI*2);c.fillStyle=ph==='green'?'#4bec8c':ph==='yellow'?'#ffcf4a':'#ff5a4a';c.fill();}}
c.save();c.translate(W/2,H/2);c.rotate(-s.heading);c.fillStyle='#fff';c.beginPath();c.moveTo(0,7);c.lineTo(-4,-5);c.lineTo(0,-3);c.lineTo(4,-5);c.closePath();c.fill();c.restore();}
const clockText=st=>{const m=simulationMinute(driveStart,st.time);return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;};
function updateHUD(){const r=nearestRoad(s.x,s.z),p=s.route.stops[s.stopIndex],slot=slotById(slotId);$('speed').textContent=Math.round(Math.abs(s.speed)*3.6);$('gear').textContent=gearName(s)+(s.hand?' · 주차':'');updateGearGate();$('rpm').textContent=(s.rpm/1000).toFixed(1)+' ×1000 rpm';$('limit').textContent='제한 '+roadLimit(r);$('passengers').textContent='승객 '+s.passengers+'/'+bus.capacityVisible;$('score').textContent='안전 '+s.score;$('fare').textContent='수입 '+s.revenue.toLocaleString('ko-KR')+'원';$('district').textContent=r.type==='highway'?'고속도로':r.type==='bridge'?'강변대교':r.type==='old'?'구도심':r.type==='alley'?'골목길':'도심 일반도로';$('clock').textContent=`${clockText(s)} · ${slot.label}`;$('nextStop').textContent=p?`${s.stopIndex+1}/${s.route.stops.length} · ${p.name}`:'운행 종료';if(p){const d=demandFor(p,slotId),hint=p.terminal?'종점 · 하차':d.n>=2?'승차 많음':d.n>=1?'보통':d.n>0?'한산':'하차 위주';$('stopKind').textContent=`${placeInfo[p.place].kind} · ${hint}`;}else $('stopKind').textContent='';
const dist=stopDistance(s);let guide='';if(p){const aim=routePosition(s.route,Math.min(p.at,s.progress+32));const desired=Math.atan2(aim.x-s.x,aim.z-s.z);const a=Math.atan2(Math.sin(desired-s.heading),Math.cos(desired-s.heading));guide=atStop(s)?`정차 · 승차 ${groups.reduce((n,g)=>n+g.count,0)} / 하차 ${alightRemaining}`:`${Math.round(dist)}m · ${Math.abs(a)<.35?'↑ 직진':Math.abs(a)>2.35?'↶ 방향 확인':a>0?'← 좌회전':'→ 우회전'}`;if(stopServed)guide='승하차 완료 · 문 닫기';if(pending)guide=`특별 요금 요청 · ${typeName[pending.type]} ${pending.count}명`;if(s.route.id==='express'&&!s.tollPaid&&s.x<toll.x&&s.x>toll.x-85&&Math.abs(s.z-toll.z)<20)guide='톨게이트 30km/h 이하 · 하이패스';}$('direction').textContent=guide;
const near=nextSignal(s),cross=crossingInfo(s),tr=$('traffic');
if(cross&&cross.dist<110){
  tr.className='traffic '+(cross.active?'red':'green');
  $('trafficText').textContent=`건널목 ${cross.active?'차단기 작동 · 열차 접근':'통과 가능'} · ${Math.max(0,Math.round(cross.dist))}m`;
}else if(near){tr.className='traffic '+near.phase;$('trafficText').textContent=`앞 교차로 ${phaseName[near.phase]} · ${Math.max(0,Math.round(near.dist))}m`;}else{tr.className='traffic none';$('trafficText').textContent='교차로 접근 없음';}
const congEl=$('congestion');if(congEl){const c=trafficInfo.congestion;congEl.textContent='교통 '+trafficInfo.label;congEl.className='cong '+(c<.55?'jam':c<.82?'slow':'free');}
$('progress').firstElementChild.style.width=100*clamp(s.progress/s.route.total,0,1)+'%';for(const [i,id] of ['frontStatus','rearStatus'].entries()){const e=$(id);e.textContent=(i?'뒷문 ':'앞문 ')+(s.door[i]?'열림':'닫힘');e.classList.toggle('on',s.door[i]);}$('signalStatus').textContent='방향등 '+(s.signal==='off'?'OFF':s.signal==='left'?'←':'→');$('bellStatus').textContent='하차벨 '+(s.bell?'ON':'OFF');$('bellStatus').classList.toggle('bell',!!s.bell);$('message').textContent=performance.now()<noticeUntil?notice:pending?`Q 또는 오른쪽 버튼 → ${typeName[pending.type]} ${pending.count}명 결제`:'';
if(walking){const d=nearDoor(player,world.enterables||[],3.6);const nb=nearBus();$('walkHint').textContent=
  player.mode==='inside'?(Math.hypot(player.x-player.inside.exit.x,player.z-player.inside.exit.z)<3.2?'E · 나가기':'실내 · E로 나가기(입구)'):
  nb<7.5?'G · 버스 탑승':d?`E · ${d.name||'건물'} 들어가기`:'WASD 이동 · Shift 달리기 · G 하차/탑승';
  $('walkUse').textContent=player.mode==='inside'?'나가기 E':'입장 E';
  $('walkUse').hidden=player.mode==='inside'?false:!(d&&nb>=7.5);
  $('walkBoard').hidden=player.mode==='inside'?true:nb>=7.5;
  $('walkBoard').textContent=player.mode==='inside'?'나가기 E':'탑승 G';}$('look').classList.toggle('active',lookRight);$('leftSignal').classList.toggle('active',s.signal==='left');$('rightSignal').classList.toggle('active',s.signal==='right');$('parking').classList.toggle('active',s.hand);$('front').classList.toggle('active',s.door[0]);$('rear').classList.toggle('active',s.door[1]);drawMap();}
function updateRail(t){
  const st=trainStates(t);
  if(world.trains)world.trains.forEach((tr,i)=>{
    const s2=st[i];if(!s2){tr.g.visible=false;return;}
    tr.g.visible=true;
    placeSurfaceTrain(tr,s2.z,s2.dir);
  });
  const blink=Math.floor(t*3)%2===0;
  for(const c of world.crossings){
    const active=crossingActiveAt(c.z,t);
    for(const b of c.barriers){
      const target=active?b.down:b.up;b.arm.rotation.x+=(target-b.arm.rotation.x)*.12;
      b.lens.forEach((m,i)=>m.color.setHex(active?(blink===(i===0)?0xff2b20:0x3a1010):0x3a1010));
    }
  }
}
let perfFps=0;
function loop(now){requestAnimationFrame(loop);const elapsed=Math.max(0,(now-last)/1000),dt=Math.min(.05,elapsed);last=now;if(!renderer)return;if(playing&&!paused){const live=liveSlot(driveStart,s.time);if(live!==slotId){applySlot(live,true);s.slot=live;}const wasBell=s.bell;const warn=tick(s,input,dt,world.colliders);if(warn)status(warn,4);if(s.bell&&!wasBell){bellChime();status('하차벨 · 다음 정류장에서 내릴 승객이 있습니다',3.2);}bus.g.position.set(s.x,groundHeight(s.x,s.z,Math.max(0,bus.g.position.y-.085))+.085,s.z);bus.g.rotation.y=s.heading;bus.g.updateMatrixWorld(true);bus.update(dt,s);service(dt);if(!freeCam){if(walking){updateWalk(player,dt,walkInput,player.inside?player.inside.colliders:world.colliders,{clamp:player.mode!=='inside'});if(player.mode==='inside'&&player.inside){const b=player.inside.bounds;if(b){player.x=Math.max(b.x0,Math.min(b.x1,player.x));player.z=Math.max(b.z0,Math.min(b.z1,player.z));}}walkCamera(player,camera);if(interiorHost)interiorHost.update(dt,s?s.time:0);}else updateCamera(dt);}syncSignals(s.time);
    const ti=traffic?traffic.update(dt,s.time,slotId,congestionFor(slotId),{x:walking?player.x:s.x,z:walking?player.z:s.z,heading:walking?undefined:s.heading,speed:s.speed}):null;if(ti){trafficInfo={congestion:ti.congestion,label:traffic.status()};}
    const pedestrianCount=Math.round(walkers.length*Math.min(1,congestionFor(slotId).cars/1.75));
    updateWalkers(walkers,dt,s.time,{x:walking?player.x:s.x,z:walking?player.z:s.z,near:coarse?180:270});walkers.forEach((w,i)=>{if(i>=pedestrianCount)w.npc.g.visible=false;});
    if(world.updateTransit)world.updateTransit(s.time);
    updateRail(s.time);if(playing&&engineOsc){engineOsc.frequency.setTargetAtTime(24+s.rpm*.026,audio.currentTime,.12);engineGain.gain.setTargetAtTime(.012+Math.abs(s.speed)*.0008+(input.gas?.018:0),audio.currentTime,.15);}hudAcc+=dt;if(hudAcc>.10){hudAcc=0;updateHUD();}}world.updateMapMode(camera,mapMode);renderer.render(scene,camera);acc+=elapsed;frames++;if(acc>4){const fps=frames/acc;perfFps=fps;if(fps<29&&quality>0.65){quality-=.15;renderer.setPixelRatio((softGL?Math.min(devicePixelRatio||1,.8):Math.min(devicePixelRatio||1,coarse?1.15:1.5))*quality);}else if(fps<24&&traffic&&traffic.cap>18){traffic.setCap(Math.round(traffic.cap*.8));}
    if(fps<26)walkers.forEach((w,i)=>{w.npc.g.visible=i%2===0;});else if(fps>34)walkers.forEach(w=>{w.npc.g.visible=true;});
    acc=0;frames=0;}}
const keyHold={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',ShiftLeft:'clutch',ShiftRight:'clutch'};
function signal(side){if(!s||!playing||paused)return;s.signal=s.signal===side?'off':side;}
function parking(){if(!s||!playing||paused)return;s.hand=!s.hand;status(s.hand?'주차 브레이크 작동':'주차 브레이크 해제');}
function changeGear(d){if(!s||!playing||paused)return;if(!shift(s,d,!!input.clutch,!!input.brake))status('정차·브레이크 또는 클러치 조건을 확인하세요.');else sound(340,.08,.02);}
window.addEventListener('keydown',e=>{
 if(walking){
   if(e.code==='Escape'){togglePause();return;}
   const wk={KeyW:'f',ArrowUp:'f',KeyS:'b',ArrowDown:'b',KeyA:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r'}[e.code];
   if(wk){e.preventDefault();walkInput[wk]=true;return;}
   if(e.code==='ShiftLeft'||e.code==='ShiftRight'){walkInput.run=true;return;}
   if(e.code==='KeyE'||e.code==='Space'){e.preventDefault();interact();return;}
   if(e.code==='KeyG'){e.preventDefault();doExitBus();return;}
   return;
 }
 if(!playing||paused&&e.code!=='Escape')return;if(keyHold[e.code]){e.preventDefault();if(!paused)input[keyHold[e.code]]=true;return;}if(e.repeat)return;const f={Digit1:()=>toggleDoor(0),Digit2:()=>toggleDoor(1),KeyR:toggleLook,KeyC:cameraMode,KeyF:()=>changeGear(1),KeyV:()=>changeGear(-1),KeyQ:()=>signal('left'),KeyE:()=>signal('right'),KeyP:parking,KeyH:()=>sound(180,.4,.11),KeyG:()=>exitBus(),Space:parking,Escape:togglePause}[e.code];if(f){e.preventDefault();f();}});window.addEventListener('keyup',e=>{
  if(walking){
    const wk={KeyW:'f',ArrowUp:'f',KeyS:'b',ArrowDown:'b',KeyA:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r'}[e.code];
    if(wk)walkInput[wk]=false;
    if(e.code==='ShiftLeft'||e.code==='ShiftRight')walkInput.run=false;
    return;
  }
  if(keyHold[e.code])input[keyHold[e.code]]=false;});window.addEventListener('blur',()=>{for(const k in input)input[k]=false;delete input.wheel;});document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing&&!paused)togglePause();});
/* 모바일 조이스틱(도보 모드) */
(function(){
  const j=$('joy'),knob=j?j.querySelector('i'):null;
  if(!j)return;let id=null,cx=0,cy=0;
  const set=(dx,dy)=>{const R=44;const len=Math.hypot(dx,dy);const k=len>R?R/len:1;dx*=k;dy*=k;
    knob.style.transform=`translate(${dx}px,${dy}px)`;
    const nx=dx/R,ny=dy/R;
    walkInput.l=nx<-.25;walkInput.r=nx>.25;walkInput.f=ny<-.25;walkInput.b=ny>.25;walkInput.run=Math.hypot(nx,ny)>.85;};
  j.addEventListener('pointerdown',e=>{e.preventDefault();id=e.pointerId;j.setPointerCapture(id);const r=j.getBoundingClientRect();cx=r.left+r.width/2;cy=r.top+r.height/2;set(e.clientX-cx,e.clientY-cy);});
  j.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;set(e.clientX-cx,e.clientY-cy);});
  const up=e=>{if(e.pointerId!==id)return;id=null;knob.style.transform='translate(0,0)';walkInput.l=walkInput.r=walkInput.f=walkInput.b=walkInput.run=false;};
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])j.addEventListener(ev,up);
})();
for(const b of document.querySelectorAll('[data-hold]')){const k=b.dataset.hold,up=()=>{input[k]=false;b.classList.remove('active');};b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);input[k]=true;b.classList.add('active');});for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,up);}

const touchLayout=matchMedia('(pointer: coarse), (max-width: 760px)');
const nav=$('hud').querySelector('.nav'),topright=$('hud').querySelector('.topright');
const mobilePanels={doors:document.createElement('div'),signals:document.createElement('div')};
for(const [k,v] of Object.entries(mobilePanels)){v.className='mobile-'+k;nav.append(v);}
const mobileTargets={front:mobilePanels.doors,rear:mobilePanels.doors,leftSignal:mobilePanels.signals,rightSignal:mobilePanels.signals,exitBus:topright,parking:mobilePanels.doors,recover:mobilePanels.doors};
const origins={};for(const id in mobileTargets){const e=$(id),mark=document.createComment(id);e.before(mark);origins[id]=mark;}
function arrangeMobile(){for(const id in mobileTargets){const el=$(id);if(touchLayout.matches)mobileTargets[id].append(el);else origins[id].after(el);}document.body.classList.toggle('touch-drive',touchLayout.matches);}
arrangeMobile();touchLayout.addEventListener('change',arrangeMobile);
const wheel=$('touchWheel'),rim=$('wheelRim');let wheelPointer=null,angle=0,prevAngle=0;
function pointerAngle(e){const r=wheel.getBoundingClientRect();return Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2);}
wheel.addEventListener('pointerdown',e=>{if(e.target.closest('button')||wheelPointer!==null)return;e.preventDefault();wheelPointer=e.pointerId;wheel.setPointerCapture(e.pointerId);prevAngle=pointerAngle(e);angle=0;});
wheel.addEventListener('pointermove',e=>{if(e.pointerId!==wheelPointer)return;const a=pointerAngle(e);angle=clamp(angle+Math.atan2(Math.sin(a-prevAngle),Math.cos(a-prevAngle)),-2.35,2.35);prevAngle=a;input.wheel=-angle/2.35;rim.style.transform=`rotate(${angle}rad)`;});
function releaseWheel(e){if(e.pointerId!==wheelPointer)return;wheelPointer=null;delete input.wheel;angle=0;rim.style.transform='rotate(0rad)';}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])wheel.addEventListener(ev,releaseWheel);
$('wheelHorn').onclick=()=>sound(180,.4,.11);
const gate=$('gearGate'),knob=$('gearKnob');let gatePositions=[],gearPointer=null;
function setupGearGate(){const manual=trans==='manual';$('mobileGear').classList.toggle('manual',manual);$('clutchPedal').hidden=!manual;gatePositions=manual?[{g:1,x:18,y:16},{g:2,x:18,y:84},{g:3,x:50,y:16},{g:4,x:50,y:84},{g:5,x:82,y:16},{g:6,x:82,y:84},{g:0,x:50,y:50},{g:-1,x:100,y:84}]:[{g:-2,x:50,y:12},{g:-1,x:50,y:37},{g:0,x:50,y:63},{g:1,x:50,y:88}];gate.replaceChildren(knob);for(const pos of gatePositions){const b=document.createElement('button');b.className='gear-position';b.style.left=pos.x+'%';b.style.top=pos.y+'%';b.textContent=pos.g===-2?'P':pos.g===-1?'R':pos.g===0?'N':manual?pos.g:'D';b.onclick=()=>chooseMobileGear(pos.g);gate.append(b);}updateGearGate();}
function chooseMobileGear(g){if(!s||!playing||paused)return;if(!selectGear(s,g,!!input.clutch,!!input.brake))status('정차·브레이크 또는 클러치 조건을 확인하세요.');else sound(340,.08,.02);updateGearGate();}
function updateGearGate(){if(!s||gearPointer!==null)return;const p=gatePositions.find(p=>p.g===s.gear);if(p){knob.style.left=p.x+'%';knob.style.top=p.y+'%';}}
knob.addEventListener('pointerdown',e=>{e.preventDefault();gearPointer=e.pointerId;knob.setPointerCapture(e.pointerId);});
knob.addEventListener('pointermove',e=>{if(e.pointerId!==gearPointer)return;const r=gate.getBoundingClientRect();knob.style.left=clamp((e.clientX-r.left)/r.width*100,0,100)+'%';knob.style.top=clamp((e.clientY-r.top)/r.height*100,0,100)+'%';});
knob.addEventListener('pointerup',e=>{if(e.pointerId!==gearPointer)return;gearPointer=null;const r=gate.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*100,y=(e.clientY-r.top)/r.height*100;const best=gatePositions.reduce((a,b)=>Math.hypot(a.x-x,a.y-y)<Math.hypot(b.x-x,b.y-y)?a:b);chooseMobileGear(best.g);});
for(const ev of ['pointercancel','lostpointercapture'])knob.addEventListener(ev,()=>{gearPointer=null;updateGearGate();});

let drag=null,downAt=null;
const ray=new T.Raycaster(),ndc=new T.Vector2();
function openReaderPanel(){if(!bus)return false;lookRight=true;view=0;dragAngle=0;setReader(true);updateReader();return true;}
function clickReaderAt(cx,cy){
  if(!bus||!bus.readerHit||!camera)return false;
  const r=$('scene').getBoundingClientRect();
  ndc.set(((cx-r.left)/r.width)*2-1,-((cy-r.top)/r.height)*2+1);
  ray.setFromCamera(ndc,camera);
  const hit=ray.intersectObject(bus.readerHit,true);
  if(hit.length){openReaderPanel();return true;}
  return false;
}
$('scene').addEventListener('pointerdown',e=>{if(!playing||paused)return;if(walking){lookDrag={x:e.clientX,y:e.clientY};$('scene').setPointerCapture(e.pointerId);return;}drag={x:e.clientX,y:e.clientY};downAt={x:e.clientX,y:e.clientY};$('scene').setPointerCapture(e.pointerId);});
let lookDrag=null;
$('scene').addEventListener('pointermove',e=>{
  if(walking){if(lookDrag){player.yaw-=(e.clientX-lookDrag.x)*.0045;player.pitch=clamp(player.pitch-(e.clientY-lookDrag.y)*.0032,-.9,.9);lookDrag={x:e.clientX,y:e.clientY};}return;}
  if(!coarse){gazeYaw=clamp(-(e.clientX-innerWidth/2)/Math.max(1,innerWidth/2)*1.18,-1.18,1.18);gazePitch=clamp(-(e.clientY-innerHeight/2)/Math.max(1,innerHeight/2)*.34,-.42,.48);}
  if(!drag)return;
  dragAngle=clamp(dragAngle-(e.clientX-drag.x)*.007,-1.4,1.4);dragPitch=clamp(dragPitch-(e.clientY-drag.y)*.004,-.45,.45);drag={x:e.clientX,y:e.clientY};
  if(view===0&&pending&&dragAngle<-.72){lookRight=true;readerOpen();}
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])$('scene').addEventListener(event,e=>{
  if(walking){lookDrag=null;return;}
  if(event==='pointerup'&&downAt&&Math.hypot(e.clientX-downAt.x,e.clientY-downAt.y)<8)clickReaderAt(e.clientX,e.clientY);
  drag=null;downAt=null;
});
for(const e of document.querySelectorAll('[data-route]'))e.onclick=()=>selectRoute(e.dataset.route);for(const e of document.querySelectorAll('[data-vehicle]'))e.onclick=()=>selectVehicle(e.dataset.vehicle);for(const e of document.querySelectorAll('[data-slot]'))e.onclick=()=>applySlot(e.dataset.slot);for(const e of document.querySelectorAll('[data-trans]'))e.onclick=()=>{trans=e.dataset.trans;for(const b of document.querySelectorAll('[data-trans]'))b.classList.toggle('selected',b===e);};for(const e of document.querySelectorAll('[data-fare]'))e.onclick=()=>{fareType=e.dataset.fare;updateReader();};$('countUp').onclick=()=>{fareCount=clamp(fareCount+1,1,8);updateReader();};$('countDown').onclick=()=>{fareCount=clamp(fareCount-1,1,8);updateReader();};$('fareConfirm').onclick=confirmFare;$('readerClose').onclick=()=>{lookRight=false;setReader(false);};$('readerBackdrop').onclick=()=>{lookRight=false;setReader(false);};for(const e of document.querySelectorAll('[data-mapmode]'))e.onclick=()=>{mapMode=e.dataset.mapmode;for(const q of document.querySelectorAll('[data-mapmode]'))q.classList.toggle('selected',q===e);};$('start').onclick=start;$('resume').onclick=togglePause;$('pause').onclick=togglePause;$('camera').onclick=cameraMode;$('look').onclick=toggleLook;$('front').onclick=()=>toggleDoor(0);$('rear').onclick=()=>toggleDoor(1);$('upGear').onclick=()=>changeGear(1);$('downGear').onclick=()=>changeGear(-1);$('horn').onclick=()=>sound(180,.4,.11);$('leftSignal').onclick=()=>signal('left');$('rightSignal').onclick=()=>signal('right');$('parking').onclick=parking;$('recover').onclick=()=>{if(pending||stage==='boarding'||alighters.length){status('승하차가 끝난 뒤 복귀하세요.');return;}recover(s);stage='idle';status('도로로 복귀했습니다. 안전점수 −3');};$('again').onclick=()=>{$('finish').hidden=true;$('menu').hidden=false;$('resume').hidden=true;};
$('exitBus').onclick=()=>doExitBus();
$('walkUse').onclick=()=>interact();
$('walkBoard').onclick=()=>{if(player&&player.mode==='inside')exitPlace();else boardBus();};
selectRoute('trunk');try{init();requestAnimationFrame(loop);}catch(e){console.error(e);$('loadError').textContent='3D 화면을 시작할 수 없습니다. WebGL을 지원하는 브라우저에서 실행해 주세요. '+e.message;$('start').disabled=true;}
/* ---------------- 모바일 HUD 배치 동기화 ----------------
   하단 HUD는 .controls → .actions → .dash 순서로 쌓입니다.
   버튼 줄바꿈/안내문 길이로 높이가 변해도 겹치지 않도록 실측값을 CSS 변수로 넘깁니다. */
const hudActions=document.querySelector('.actions'),hudControls=document.querySelector('.controls'),hudNav=document.querySelector('.nav'),hudTop=document.querySelector('.top'),hudMap=document.querySelector('.map');
function syncHudVars(){const root=document.documentElement.style;const ctl=hudControls?hudControls.offsetHeight:0;if(hudActions)root.setProperty('--actions-h',hudActions.offsetHeight+'px');if(ctl){root.setProperty('--controls-h',ctl+'px');root.setProperty('--stack-0',(ctl+12)+'px');}else root.setProperty('--stack-0','0px');if(hudNav&&hudNav.offsetHeight)root.setProperty('--nav-h',hudNav.offsetHeight+'px');if(hudTop&&hudTop.offsetHeight)root.setProperty('--top-h',hudTop.offsetHeight+'px');if(hudMap&&hudMap.offsetHeight)root.setProperty('--map-h',hudMap.offsetHeight+'px');}
if(window.ResizeObserver){const ro=new ResizeObserver(()=>syncHudVars());for(const el of [hudActions,hudControls,hudNav,hudTop,hudMap])if(el)ro.observe(el);}
window.addEventListener('resize',syncHudVars);window.addEventListener('orientationchange',()=>setTimeout(syncHudVars,180));syncHudVars();
if(coarse){document.addEventListener('contextmenu',e=>e.preventDefault());document.addEventListener('gesturestart',e=>e.preventDefault());}

/* ---------------- 검증용 디버그 API ---------------- */
function sampleDemand(slotId2,stopIndex){const p=route.stops[stopIndex??1];let n=12345;const rnd=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);let g=0,ppl=0;const mix={};for(let i=0;i<400;i++){const gr=groupsFor(p,stopIndex??1,route,slotId2,rnd);g+=gr.length;ppl+=gr.reduce((a,x)=>a+x.count,0);for(const x of gr)mix[x.cat]=(mix[x.cat]||0)+x.count;}return {place:p.place,stop:p.name,groups:+(g/400).toFixed(2),people:+(ppl/400).toFixed(2),mix:Object.fromEntries(Object.entries(mix).map(([k,v])=>[k,+(v/400).toFixed(2)]))};}
window.__bus={
  get scene(){return scene;},
  get renderer(){return renderer;},
  get cam(){return camera;},
  get busObj(){return bus;},
  get trafficObj(){return traffic;},
  get simState(){return s;},
  get player(){return player;},
  get walking(){return walking;},
  get enterables(){return world?world.enterables.map(e=>({kind:e.kind,name:e.name,sub:e.sub,shop:e.shop,doorX:e.doorX,doorZ:e.doorZ,x:e.x,z:e.z,ry:e.ry})):[];},
  exitBus(){exitBus();return {walking,mode:player.mode,x:player.x,z:player.z};},
  boardBus(){boardBus();return walking;},
  walkTo(x,z,yaw){if(!player)return null;if(!walking){exitBus();}player.place(x,z,yaw==null?player.yaw:yaw);walking=true;return {x:player.x,z:player.z};},
  enterAt(i){const e=(world.enterables||[])[i];if(!e)return null;player.place(e.doorX,e.doorZ,Math.atan2(e.x-e.doorX,e.z-e.doorZ)+Math.PI);enterPlace(e);return {mode:player.mode,name:e.name,kind:e.kind};},
  interact(){interact();return {walking,mode:player?player.mode:null};},
  get walkInput(){return {...walkInput};},
  dbgWalk(){if(!player)return null;const inside=(world.colliders||[]).filter(b=>Math.abs(player.x-b.x)<b.w/2+.34&&Math.abs(player.z-b.z)<b.d/2+.34).slice(0,5);
    return {input:{...walkInput},vel:[+player.vx.toFixed(2),+player.vz.toFixed(2)],inside};},
  get walkInfo(){return player?{x:+player.x.toFixed(2),z:+player.z.toFixed(2),y:+player.y.toFixed(2),yaw:+player.yaw.toFixed(2),pitch:+player.pitch.toFixed(2),mode:player.mode}:null;},
  get robo(){return {world,colliders:world&&world.colliders,enterables:world&&world.enterables};},
  get ready(){return !!renderer&&!!s;},
  get fps(){return +perfFps.toFixed(1);},
  get renderInfo(){return renderer?{calls:renderer.info.render.calls,tri:renderer.info.render.triangles,progs:renderer.info.programs.length}:null;},
  get overlaps(){return world?world.overlaps.slice(0,40):[];},
  get floaters(){if(!scene)return [];const out=[];const v=new T.Vector3();scene.traverse(o=>{if((o.isMesh||o.isSprite)&&!o.isInstancedMesh){o.getWorldPosition(v);if(v.y>30&&Math.abs(v.x)<2000&&Math.abs(v.z)<2000)out.push({g:o.geometry?o.geometry.type:'-',x:Math.round(v.x),y:Math.round(v.y),z:Math.round(v.z),mat:o.material&&o.material.type});}});return out.slice(0,50);},
  get overlapCount(){return world?world.overlaps.length:0;},
  get playing(){return playing;},
  get paused(){return paused;},
  get slot(){return slotId;},
  setSlot(id){applySlot(id);return slotId;},
  slots(){return TIME_SLOTS.map(t=>({id:t.id,label:t.label,clock:t.clock}));},
  preview(slotId2,stopIndex){return sampleDemand(slotId2||slotId,stopIndex);},
  stops(){return route.stops.map((p,i)=>({i,name:p.name,place:p.place,x:+p.x.toFixed(1),z:+p.z.toFixed(1),curbX:+p.curbX.toFixed(1),curbZ:+p.curbZ.toFixed(1),dx:p.dx,dz:p.dz,median:!!p.median,terminal:p.terminal}));},
  route(){return route.id;},
  get world(){return {medianStops:medianStops.length,signals:world?(world.signalHeads?world.signalHeads.length:0):0,decals:world?world.world.children.filter(o=>o.isInstancedMesh).length:0,walkers:walkers.length,lanes:world?world.world.children.filter(o=>o.name==='median-lane').length:0,trafficCars:traffic?traffic.cars.length:0};},
  signals(){return world?world.signals.map(sig=>({x:sig.light.x,phase:signalPhase(sig.light,s?s.time:0),dist:s?+(sig.light.x-stopLineOffset-s.x).toFixed(1):null})):[];},
  rail(){return {trainZ:+trainZ(s?s.time:0).toFixed(1),active:s?crossingActive(s.time):false,crossings:world?world.crossings.length:0,trains:world?world.trains.length:0,states:s?trainStates(s.time).map(t=>Math.round(t.z)):[]};},
  landmarks(){return landmarks.map(l=>({name:l.name,x:l.x,z:l.z}));},
  get city(){return {roads:roads.length,intersections:intersections.length,routes:Object.values(routes).map(r=>({id:r.id,total:Math.round(r.total),stops:r.stops.length})),bounds:CITY};},
  pedestrians(n=6){return walkers.slice(0,n).map(w=>({x:+w.npc.g.position.x.toFixed(2),z:+w.npc.g.position.z.toFixed(2),t:+w.t.toFixed(3),kind:w.kind}));},
  get state(){return s?{speedKmh:+(Math.abs(s.speed)*3.6).toFixed(1),gear:gearName(s),door:[...s.door],doorAnim:s.doorAnim.map(v=>+v.toFixed(2)),signal:s.signal,hand:s.hand,stopIndex:s.stopIndex,stops:s.route.stops.length,passengers:s.passengers,boarded:s.boarded,alighted:s.alighted,revenue:s.revenue,score:s.score,redRuns:s.redRuns,crossingRuns:s.crossingRuns,violations:s.violations,progress:Math.round(s.progress),stage,hasPending:!!pending,pendingType:pending?pending.type:null,pendingCount:pending?pending.count:null,pendingKind:pending?pending.kind:null,fareType,fareCount,waiting:groups.reduce((n,g)=>n+g.count,0),kinds:groups.map(g=>g.kind),view,lookRight,look:+lookAngle.toFixed(2),gazeYaw:+gazeYaw.toFixed(2),slot:slotId,time:+s.time.toFixed(1),bell:!!s.bell,missedBell:s.missedBell,busType,capacity:s.busType.capacity,len:s.busType.len,maxSpeed:s.busType.maxSpeed}:null;},
  get input(){return {...input};},
  setInput(k,v){if(k in input)input[k]=!!v;return {...input};},
  gear(d){changeGear(d);return gearName(s);},
  door(i){toggleDoor(i);return !!s.door[i];},
  signal(side){signal(side);return s.signal;},
  parking(){parking();return s.hand;},
  camera(){cameraMode();return view;},
  look(){toggleLook();return {lookRight,reader:$('reader').hidden===false};},
  recover(){recover(s);return true;},
  forceFare(){if(groups[0])groups[0].manual=true;return !!groups[0];},
  finish(){finish();return {playing,result:$('result').textContent};},
  fare(type,count){fareType=type;if(count)fareCount=count;updateReader();return {fareType,fareCount};},
  confirm(){confirmFare();return {stage,hasPending:!!pending};},
  teleport(x,z,heading,speed){if(!s)return null;s.x=x;s.z=z;if(heading!=null)s.heading=heading;if(speed!=null)s.speed=speed;s.prevX=x;freeCam=false;return {x:s.x,z:s.z};},
  freeCam(x,y,z,tx,ty,tz){freeCam=true;camera.position.set(x,y,z);camera.lookAt(tx,ty,tz);return true;},
  waiters(){return waiting.map(n=>({kind:n.kind,x:+n.g.position.x.toFixed(1),y:+n.g.position.y.toFixed(2),z:+n.g.position.z.toFixed(1)}));},
  setTime(t){if(s)s.time=t;return s?s.time:0;},
  gotoStop(i){if(!s)return null;const p=s.route.stops[i];if(!p)return null;s.stopIndex=i;s.x=p.x;s.z=p.z;s.heading=Math.atan2(p.dx,p.dz);s.speed=0;s.door=[false,false];s.doorAnim=[0,0];s.prevX=p.x;prepareStop();updateHUD();return this.state;},
  setPassengers(n){if(s)s.passengers=Math.max(0,Math.min(500,n|0));return s?s.passengers:0;},
  approachStop(i,dist=60){if(!s)return null;const p=s.route.stops[i];if(!p)return null;s.stopIndex=i;s.x=p.x-p.dx*dist;s.z=p.z-p.dz*dist;s.heading=Math.atan2(p.dx,p.dz);s.speed=0;s.prevX=s.x;prepareStop();return {x:s.x,z:s.z,stop:p.name};},
  fastForward(sec=1){if(!s||!playing)return null;const steps=Math.max(1,Math.round(sec/.05));for(let i=0;i<steps&&playing&&!paused;i++){const warn=tick(s,input,.05,world.colliders);if(warn)status(warn,4);bus.g.position.set(s.x,groundHeight(s.x,s.z,Math.max(0,bus.g.position.y-.085))+.085,s.z);bus.g.rotation.y=s.heading;bus.g.updateMatrixWorld(true);bus.update(.05,s);service(.05);}updateHUD();return this.state;},
  readerScreen(){if(!bus||!bus.readerHit||!camera)return null;bus.g.updateMatrixWorld(true);const v=new T.Vector3();bus.readerHit.getWorldPosition(v);v.project(camera);return {x:Math.round((v.x*.5+.5)*innerWidth),y:Math.round((-v.y*.5+.5)*innerHeight),z:+v.z.toFixed(3)};},
  reader(){const r=$('reader').getBoundingClientRect();return {hidden:$('reader').hidden,backdrop:$('readerBackdrop').hidden,body:document.body.classList.contains('reader-open'),display:$('readerDisplay').textContent,rect:{x:+r.x.toFixed(1),y:+r.y.toFixed(1),w:+r.width.toFixed(1),h:+r.height.toFixed(1)}};},
  get overlaps(){return world?world.overlaps:[];},
  get facilities(){return world?world.facilities.map(f=>({kind:f.kind,name:f.name||'',x:+(f.x||0).toFixed(1),z:+(f.z||0).toFixed(1)})).slice(0,400):[];},
  setCap(n){if(traffic)traffic.setCap(n);return traffic?traffic.cap:0;},
  get traffic(){return traffic?{cars:traffic.cars.filter(c=>c.vis).length,cap:traffic.cap,bikes:traffic.bikes.length,buses:traffic.buses.length,status:traffic.status(),carsPos:traffic.cars.slice(0,5).map(c=>({x:+c.g.position.x.toFixed(1),z:+c.g.position.z.toFixed(1),kmh:+(c.speed*3.6).toFixed(0),brake:c.brake}))}:null;},
  get stats(){return renderer?{calls:renderer.info.render.calls,tris:renderer.info.render.triangles,fps:Math.round(perfFps),pixelRatio:renderer.getPixelRatio(),objects:scene.children.length}:null;},
  get matStats(){if(!world)return [];const out=[];world.world.traverse(o=>{if(o.isInstancedMesh&&o.material){out.push({color:o.material.color?o.material.color.getHexString():'-',count:o.count,map:!!o.material.map,type:o.material.type,key:(o.userData.batchKey||'').slice(0,90)});}});out.sort((a,b)=>b.count-a.count);return {total:out.length,singles:out.filter(o=>o.count===1).length,top:out.slice(0,12),bottom:out.slice(-12)};},
  busVisible(v){if(bus)bus.g.visible=!!v;return !!bus;},
  get camInfo(){if(!camera||!bus)return null;const b=bus.g.position,cpos=camera.position;const f=new T.Vector3();camera.getWorldDirection(f);return {bus:{x:+b.x.toFixed(1),y:+b.y.toFixed(1),z:+b.z.toFixed(1),ry:+bus.g.rotation.y.toFixed(2)},cam:{x:+cpos.x.toFixed(1),y:+cpos.y.toFixed(1),z:+cpos.z.toFixed(1)},dir:{x:+f.x.toFixed(2),y:+f.y.toFixed(2),z:+f.z.toFixed(2)},front:bus.front,back:bus.back};},
  get meshStats(){const out=[];scene.children.forEach((c,i)=>{let m=0,im=0;c.traverse(o=>{if(o.isInstancedMesh)im++;else if(o.isMesh)m++;});if(m||im)out.push({i,type:c.type,m,im});});return out;},
  gotoCam(x,y,z,tx,ty,tz){freeCam=true;camera.position.set(x,y,z);camera.lookAt(tx,ty,tz);renderer.render(scene,camera);return true;},
  routes(){return Object.values(routes).map(r=>({id:r.id,no:r.no,name:r.name,stops:r.stops.length,total:Math.round(r.total)}));},
  busTypes(){return BUS_TYPES.map(t=>({id:t.id,name:t.name,len:t.len,capacity:t.capacity,maxSpeed:t.maxSpeed}));},
  vehicle(){return {id:busType,name:busTypeById(busType).name,recommended:recommendedTypes(route.id),badges:[...document.querySelectorAll('[data-vehicle]')].map(b=>({id:b.dataset.vehicle,rec:b.classList.contains('recommended'),sel:b.classList.contains('selected')}))};},
  pickVehicle(id){selectVehicle(id);return this.vehicle();},
  startType(id){if(id)selectVehicle(id);start();return this.state;},
  approach(){const g=groups[0];if(!g)return null;return {stage,doorAnim:+s.doorAnim[0].toFixed(2),atStop:atStop(s),speedMps:+s.speed.toFixed(3),manual:!!g.manual,npcs:g.npcs.map((n,i)=>{const t=bus?worldPoint(-1.95-i*.50,0,bus.doorAt[0]-.20):null;return t?{x:+n.g.position.x.toFixed(2),z:+n.g.position.z.toFixed(2),d:+Math.hypot(n.g.position.x-t.x,n.g.position.z-t.z).toFixed(2)}:null;})};},
  hud(){const box=sel=>{const el=document.querySelector(sel);if(!el)return null;const r=el.getBoundingClientRect();return {x:+r.x.toFixed(1),y:+r.y.toFixed(1),w:+r.width.toFixed(1),h:+r.height.toFixed(1),right:+r.right.toFixed(1),bottom:+r.bottom.toFixed(1),display:getComputedStyle(el).display,vis:getComputedStyle(el).visibility};};return {actions:box('.actions'),controls:box('.controls'),dash:box('.dash'),nav:box('.nav'),map:box('.map'),message:box('#message'),top:box('.top'),reader:box('#reader'),clock:box('#clock'),traffic:box('#traffic'),vars:{actions:getComputedStyle(document.documentElement).getPropertyValue('--actions-h').trim(),controls:getComputedStyle(document.documentElement).getPropertyValue('--controls-h').trim(),nav:getComputedStyle(document.documentElement).getPropertyValue('--nav-h').trim()}};}
};

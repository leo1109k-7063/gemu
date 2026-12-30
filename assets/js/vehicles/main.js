import * as T from '../landing/vendor/three.module.min.js';
import {testerStatus,testerError} from '../tester-api.js?v=63';
import {VEHICLES,VEHICLE_MAP,CATS} from './data.js?v=20261229cars3';
import {makeCar} from './model.js?v=20261229cars6';
import {makeBoarding} from './occupants.js?v=20261229cars3';
import {getSpecs,SPEC_SOURCES} from './specs.js?v=20261230cars7';
import {getVehiclePhysicsProfile,PHYSICS_STATUS} from './physics-specs.js?v=20261230cars7';
const $=id=>document.getElementById(id),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let current=null,selected=VEHICLES[0],filter='all',serial=0,busMod,renderer,scene,camera,ground,key,fill,env,stage;
let az=.72,el=.23,dist=8,preset='orbit',night=false,auto=false,rolling=false,lights=false,doors=false,doorAmount=0,steer=0,prev=0,raf=0;
let signal="off",boarding=null,ortho,renderCamera,boardState="";
let target=new T.Vector3(),pointer=new Map(),pinch=0,loading=false;
const colors=new Map(),busCache=new Map(),visible=()=>VEHICLES.filter(d=>(filter==='all'||d.cat===filter)&&[d.name,d.en,d.id,d.era].some(s=>s.toLowerCase().includes($('search').value.trim().toLowerCase())));
function pressed(id,v){$(id).setAttribute('aria-pressed',String(v))}
function renderList(){
 const list=$('vehicleList');list.replaceChildren();const items=visible();$('quantity').textContent=items.length+' / '+VEHICLES.length;
 if(!items.length){const x=document.createElement('p');x.className='empty';x.textContent='검색 결과가 없습니다.';list.append(x)}
 for(const d of items){let b=document.createElement('button');b.className='vehicle-item';b.dataset.id=d.id;b.type='button';b.setAttribute('aria-pressed',String(d===selected));let sw=document.createElement('i');sw.className='swatch';sw.style.background=d.color;let text=document.createElement('span');text.className='item-name';let name=document.createElement('b');name.textContent=d.name;let era=document.createElement('small');era.textContent=d.en+' · '+d.era;text.append(name,era);b.append(sw,text);b.onclick=()=>choose(d);list.append(b)}
}
function renderFilters(){for(const [id,label] of CATS){let b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-pressed',String(filter===id));b.onclick=()=>{filter=id;for(const x of $('filters').children)x.setAttribute('aria-pressed',String(b===x));renderList()};$('filters').append(b)}}
function resize(){const {width,height}=stage.getBoundingClientRect();if(width<1||height<1)return;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();if(ortho)updateOrtho()}
function disposeCar(m){const gs=new Set(),ms=new Set();m.g.traverse(o=>{if(o.isMesh){gs.add(o.geometry);for(const a of [].concat(o.material))ms.add(a)}});gs.forEach(g=>g.dispose());ms.forEach(m=>{if(m.map)m.map.dispose();m.dispose()})}
function updateOrtho(){
 if(!current||!ortho)return;
 const aspect=camera.aspect||1,vertical=dist*2*Math.tan(camera.fov*Math.PI/360);
 Object.assign(ortho,{left:-vertical*aspect/2,right:vertical*aspect/2,top:vertical/2,bottom:-vertical/2});ortho.updateProjectionMatrix();
}
function setPreset(p,init=false){
 preset=p;for(const b of document.querySelectorAll('[data-cam]'))b.setAttribute('aria-pressed',String(b.dataset.cam===p));
 if(!current)return;
 const {L,H,W}=current,aspect=Math.max(.55,camera.aspect),vfov=camera.fov*Math.PI/360;
 const fit=(w,h)=>Math.max(w/aspect,h)/(2*Math.tan(vfov)) *1.25;
 target.set(0,H*.47,0);
 if(p==='front'){az=0;el=0;dist=fit(W+.5,H+.35)}
 else if(p==='rear'){az=Math.PI;el=0;dist=fit(W+.5,H+.35)}
 else if(p==='side'){az=Math.PI/2;el=0;dist=fit(L+.3,H+.35)}
 else if(p==='top'){az=0;el=Math.PI/2-.001;dist=fit(W+.55,L+.35);target.y=H*.5}
 else if(p==='orbit'){az=.72;el=.19;dist=fit(L*.82+W*.65,H+L*.16)*1.07}
 else if(p==='driver'){auto=false;pressed('auto',false)}
 updateOrtho();boarding?.setDriverView(p==='driver');
}
function viewCamera(){
 if(!current)return;
 if(preset==='driver'){
  renderCamera=camera;
  if(current.eye){camera.position.copy(current.eye);camera.lookAt(current.target)}
  else {camera.position.set(-current.W*.24,current.eyeY,current.L/2-1.10);camera.lookAt(-current.W*.20,current.eyeY-.08,current.L/2+6)}
  return;
 }
 renderCamera=['front','rear','side','top'].includes(preset)?ortho:camera;
 if(renderCamera===ortho)updateOrtho();
 renderCamera.position.set(target.x+Math.sin(az)*Math.cos(el)*dist,target.y+Math.sin(el)*dist,target.z+Math.cos(az)*Math.cos(el)*dist);renderCamera.lookAt(target)
}
function setLighting(){
 document.body.classList.toggle('night',night);
 scene.background.set(night?0x182335:0xc7d0d8);
 ground.material.color.set(night?0x334054:0xaab3bd);
 key.intensity=night?1.4:3.5;key.color.set(night?0x9dbbff:0xfff1dc);fill.intensity=night?1.2:2.1;scene.environmentIntensity=night?.52:1.15;renderer.toneMappingExposure=night?.82:1.13;
}
function updateInfo(d){$('name').textContent=d.name;$('english').textContent=d.en;$('category').textContent=CATS.find(x=>x[0]===d.cat)?.[1]+' · '+d.era;$('features').textContent=d.features;for(const [id,val] of [['length',d.L],['width',d.W],['height',d.H],['wheelbase',d.WB]])$(id).textContent=val.toFixed(2)+' m';$('paint').value=colors.get(d.id)||d.color;$('paint').disabled=!!d.busId;$('restore').disabled=!!d.busId}
function showSpecs(d,m){
 const spec=getSpecs(d,m),grid=$('specDetails');grid.replaceChildren();
 if(!spec)return;
 const values=[['차체 형식',spec.kind],['승차 정원',spec.seats+(String(spec.seats).includes('정원')?'':'명')],['엔진 / 동력원',spec.engine],['최고출력',spec.power],['구동 방식',spec.drive],['변속기',spec.gear],['도어',m.typeId?'2개 출입문':d.doors+'개'],['축간 거리',d.WB.toFixed(3)+' m']];
 if(!m.typeId){values.push(['최저지상고 (모델)',Math.round(d.clear*1000)+' mm'],['앞/뒤 오버행 (모델)',Math.round(d.fo*1000)+' / '+Math.round((d.L-d.WB-d.fo)*1000)+' mm'],['타이어 외경 (모델)',Math.round(2*d.r*1000)+' mm'],['타이어 폭 (모델)',Math.round(d.tw*1000)+' mm']);}
 for(const [k,v] of values){const item=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;item.append(dt,dd);grid.append(item)}
 $('specNote').textContent=(spec.note?spec.note+' · ':'')+'위 치수는 3D 모델의 참고값입니다. 아래 주행 물리 제원은 별도로 선정한 실차 대표 트림의 수치입니다.';
 const link=$('specSource');link.hidden=!SPEC_SOURCES[d.id];if(!link.hidden)link.href=SPEC_SOURCES[d.id];else link.removeAttribute('href');
}
// R7: one numeric profile per vehicle. Exports data without starting a driving simulation.
const physicsFormat=(v,d=1)=>Number(v).toLocaleString('ko-KR',{maximumFractionDigits:d});
function showPhysics(d){
 const profile=getVehiclePhysicsProfile(d),grid=$('physicsDetails'),tuning=$('physicsTuning'),sources=$('physicsSources'),button=$('physicsExport');
 grid.replaceChildren();tuning.replaceChildren();sources.replaceChildren();button.disabled=!profile;
 $('physicsTrim').textContent='';$('physicsNote').textContent='';
 if(!profile)return;
 const p=profile.physics,e=profile.evidence;
 $('physicsTrim').textContent=profile.trim+' · '+p.drive+' · '+(d.id==='avante'?'IVT':p.forwardGears===1?'단일 감속기':p.forwardGears+'단');
 function add(where,title,key,unit,precision=1){
  const ev=e[key],item=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd'),mark=document.createElement('small');
  dt.textContent=title;dd.textContent=ev.value===null?'—':physicsFormat(ev.value,precision)+(unit?' '+unit:'');
  mark.className='evidence-label ev-'+ev.status;mark.textContent=PHYSICS_STATUS[ev.status];
  const nums=ev.sources.map(x=>x+1);
  if(nums.length)mark.textContent+=' ['+nums.join(', ')+']';
  if(ev.note)mark.title=ev.note;
  if(ev.note){const msg=document.createElement('span');msg.className='evidence-note';msg.textContent=ev.note;dd.append(mark,msg)}else dd.append(mark);
  item.append(dt,dd);where.append(item);
 }
 add(grid,'최고속도','topSpeedKph','km/h',0);
 add(grid,'0–100 km/h 가속','accel0To100S','초',2);
 if(p.accel0To50S!==null)add(grid,'0–50 km/h 가속','accel0To50S','초',2);
 add(grid,'기준 중량','massKg','kg',0);
 add(grid,p.brakeReferenceSpeedKph+'–0 km/h 제동거리','brakeDistanceM','m',2);
 add(grid,'등가 평균 감속도','brakeDecelMps2','m/s²',2);
 add(grid,'등가 평균 제동력','brakeForceN','N',0);
 add(grid,'최소 회전반경','minTurningRadiusM','m',3);
 add(grid,'최고출력','powerKw','kW',1);
 add(grid,'최대토크','torqueNm','Nm',1);
 add(grid,'물리 축거','wheelbaseM','m',4);
 add(tuning,'전륜 구동력 배분','frontDriveFraction','',2);
 add(tuning,'전륜 제동 배분','frontBrakeFraction','',2);
 add(tuning,'공기저항계수 Cd','dragCoefficient','',3);
 add(tuning,'전면 투영면적','frontalAreaM2','m²',2);
 add(tuning,'구름저항계수','rollingResistanceCoefficient','',3);
 $('physicsNote').textContent='제조사·실측·참고·계산·추정 구분. 제동력은 기준 중량×평균 감속도의 등가값(건조·평지, 운전자 반응거리 제외)이며 실제 캘리퍼 제동력이나 순간 최대값이 아닙니다. '+profile.massBasis+' · '+profile.turningBasis+(profile.note?' · '+profile.note:'');
 for(const [i,src] of profile.sources.entries()){
  const li=document.createElement('li'),a=document.createElement('a');a.textContent=(i+1)+'. '+src.label;a.href=src.url;a.target='_blank';a.rel='noopener noreferrer';li.append(a);sources.append(li)
 }
 button.onclick=()=>{const json=new Blob([JSON.stringify({id:d.id,schemaVersion:1,...profile},null,2)],{type:'application/json'}),url=URL.createObjectURL(json),a=document.createElement('a');a.href=url;a.download=d.id+'-physics.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
}
function showBoarding(force=false){
 const box=$('boardingDoors'),active=boarding?.active,signature=boarding?boarding.states.map(s=>Number(s.occupied)).join('')+':'+(active?.slot??'-')+':'+loading:'none';
 if(!force&&signature===boardState)return;boardState=signature;box.replaceChildren();
 $('clearBoarding').disabled=!boarding||!!active||loading;
 $('doors').disabled=!!active||loading;$('roll').disabled=!!active||loading;
 if(!boarding)return;
 const order=[...boarding.points].sort((a,b)=>Number(b.front)-Number(a.front)||a.side-b.side);
 for(const p of order){
  const state=boarding.states[p.slot],b=document.createElement('button'),label=document.createElement('b'),tag=document.createElement('span');
  b.type='button';b.dataset.door=String(p.slot);label.textContent=p.label;tag.textContent=active?.slot===p.slot?(active.exit?'내리는 중…':'타는 중…'):state.occupied?'하차':'탑승';
  b.append(label,tag);b.disabled=!!active||loading;b.setAttribute('aria-pressed',String(state.occupied));b.setAttribute('aria-label',p.label+' '+tag.textContent);
  b.onclick=()=>{if(!boarding?.toggle(p.slot,doorAmount))return;rolling=false;pressed('roll',false);auto=false;pressed('auto',false);setPreset('orbit');az=p.side*(p.front?1.02:1.92);el=.21;dist*=1.12;target.y=Math.max(current.H*.52,.78);showBoarding(true);};box.append(b);
 }
 $('boardingStatus').textContent=active?boarding.points[active.slot].label+(active.exit?' 하차 중…':' 탑승 중…'):boarding.states.filter(s=>s.occupied).length+'명 탑승 중 · 문을 선택하여 탑승하거나 내립니다.';
}
async function choose(d){
 const token=++serial;selected=d;loading=true;$('loading').hidden=false;$('loading').textContent='차량 모델 생성 중…';renderList();updateInfo(d);showPhysics(d);showBoarding(true);
 await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));if(token!==serial)return;
 let next;
 try{
  if(d.busId){busMod=busMod||await import('../bus/vehicle.js?v=20261224bushq5');if(token!==serial)return;next=busCache.get(d.id);if(!next){const col=new T.Color(d.color).getHex();let route={no:d.busId==='express'?'고속':d.busId==='mini'?'마포 08':d.busId==='mid'?'7016':'273',name:'서울역 · 합정',color:col,stops:[{name:'서울역'},{name:'합정'}]};next=busMod.makeBus(scene,route,d.busId);busCache.set(d.id,next)}}
  else {next=makeCar(d);if(colors.has(d.id))next.setColor(colors.get(d.id))}
  if(token!==serial){if(!d.busId)disposeCar(next);else scene.remove(next.g);return}
  boarding?.dispose();boarding=null;
  if(current&&current!==next){scene.remove(current.g);if(!current.typeId)disposeCar(current)}
  current=next;scene.add(current.g);boarding=makeBoarding(current);doorAmount=0;doors=false;rolling=false;steer=0;$('steering').value=0;pressed('doors',false);pressed('roll',false);$('doors').textContent='도어 열기';
  current.g.position.set(0,0,0);setPreset('orbit',true);viewCamera();$('loading').hidden=true;loading=false;showSpecs(d,current);showBoarding(true);
 }catch(e){console.error(e);if(token===serial){$('loading').textContent='모델을 불러오지 못했습니다. 다른 차량을 선택해 주세요.';loading=false;showBoarding(true)}}
}
function zoom(k){if(!current||preset==='driver')return;dist=clamp(dist*k,Math.max(current.W*.9,1.6),current.L*5)}
function onMove(e){
 if(!pointer.has(e.pointerId)||!current)return;
 const old=pointer.get(e.pointerId);pointer.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointer.size===2){let a=[...pointer.values()],v=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(pinch>0&&v>0)zoom(pinch/v);pinch=v;return}
 if(preset==='driver')return;
 if(preset!=='orbit'){preset='orbit';boarding?.setDriverView(false);for(const b of document.querySelectorAll('[data-cam]'))b.setAttribute('aria-pressed',String(b.dataset.cam==='orbit'))}
 auto=false;pressed('auto',false);az-=(e.clientX-old.x)*.007;el=clamp(el+(e.clientY-old.y)*.006,.025,1.55)
}
function bind(){
 $('search').addEventListener('input',renderList);
 document.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>setPreset(b.dataset.cam));
 $('clearBoarding').onclick=()=>{if(boarding&&!boarding.active){boarding.dispose();showBoarding(true)}};
 $('doors').onclick=()=>{if(boarding?.active)return;doors=!doors;pressed('doors',doors);$('doors').textContent=doors?'도어 닫기':'도어 열기'};
 $('lights').onclick=()=>{lights=!lights;pressed('lights',lights)};
 for(const [id,mode] of [['leftSignal','left'],['rightSignal','right'],['hazard','hazard']])$(id).onclick=()=>{signal=signal===mode?'off':mode;for(const [i,m] of [['leftSignal','left'],['rightSignal','right'],['hazard','hazard']])pressed(i,signal===m)};
 $('roll').onclick=()=>{if(boarding?.active)return;rolling=!rolling;pressed('roll',rolling)};
 $('auto').onclick=()=>{auto=!auto;if(auto&&preset!=='orbit')setPreset('orbit');pressed('auto',auto)};
 $('night').onclick=()=>{night=!night;pressed('night',night);setLighting()};
 $('steering').oninput=()=>steer=+$('steering').value;
 $('paint').oninput=()=>{if(!loading&&current?.setColor){current.setColor($('paint').value);colors.set(selected.id,$('paint').value)}};
 $('restore').onclick=()=>{if(!loading&&current?.setColor){current.setColor(selected.color);$('paint').value=selected.color;colors.delete(selected.id)}};
 $('zoomIn').onclick=()=>zoom(.83);$('zoomOut').onclick=()=>zoom(1.22);
 $('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}};
 const c=$('scene');c.addEventListener('pointerdown',e=>{pointer.set(e.pointerId,{x:e.clientX,y:e.clientY});c.setPointerCapture(e.pointerId);pinch=0});
 c.addEventListener('pointermove',onMove);for(const k of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(k,e=>{pointer.delete(e.pointerId);pinch=0});
 c.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(e.deltaY*.0012))},{passive:false});
 window.addEventListener('keydown',e=>{if(['INPUT','TEXTAREA','BUTTON'].includes(document.activeElement?.tagName))return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){const a=visible();let i=a.indexOf(selected);if(a.length){e.preventDefault();choose(a[(i+(e.key==='ArrowRight'?1:-1)+a.length)%a.length])}}else if(e.key.toLowerCase()==='d')$('doors').click();else if(e.key.toLowerCase()==='h')$('lights').click()});
 window.addEventListener('resize',resize);new ResizeObserver(resize).observe(stage);
}
function start(){
 $('gate').hidden=true;$('showroom').hidden=false;stage=$('stage');
 try{
  renderer=new T.WebGLRenderer({canvas:$('scene'),antialias:true,alpha:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.outputColorSpace=T.SRGBColorSpace;
  scene=new T.Scene();scene.background=new T.Color(0xc7d0d8);camera=new T.PerspectiveCamera(34,1,.025,130);ortho=new T.OrthographicCamera(-3,3,3,-3,.025,130);renderCamera=camera;
  const room=new T.Scene();room.background=new T.Color(0x7d8794);const panelMat=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide});
  for(const [x,y,z,w,h,rx,ry] of [[0,7,0,8,8,Math.PI/2,0],[-6,2,4,6,4,0,Math.PI/2],[5,2,-2,7,3,0,-Math.PI/2],[0,3,-6,7,3,0,0]]){let o=new T.Mesh(new T.PlaneGeometry(w,h),panelMat);o.position.set(x,y,z);o.rotation.set(rx,ry,0);room.add(o)}
  const pmrem=new T.PMREMGenerator(renderer);env=pmrem.fromScene(room,.04);scene.environment=env.texture;pmrem.dispose();room.traverse(o=>{if(o.isMesh)o.geometry.dispose()});panelMat.dispose();
  ground=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({color:0xaab3bd,roughness:.82,metalness:0}));ground.rotation.x=-Math.PI/2;ground.position.y=-.018;ground.receiveShadow=true;scene.add(ground);
  scene.add(new T.HemisphereLight(0xffffff,0x788799,1.75));key=new T.DirectionalLight(0xfff6e6,3.5);key.position.set(8,11,7);key.castShadow=true;key.shadow.mapSize.set(1536,1536);Object.assign(key.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:.1,far:35});key.shadow.normalBias=.023;key.shadow.bias=-.00015;scene.add(key);fill=new T.DirectionalLight(0xcddfff,2.0);fill.position.set(-6,5,-6);scene.add(fill);
  resize();setLighting();renderFilters();renderList();bind();choose(selected);
  const frame=t=>{let dt=Math.min(.045,(t-(prev||t))/1000);prev=t;doorAmount+=(Number(doors)-doorAmount)*Math.min(1,dt*5);if(current){
    const doorAmounts=boarding?.update(dt,doorAmount)||[];showBoarding();boarding?.setDriverView(preset==='driver');
    if(current.typeId){current.update(dt,{speed:rolling?2.5:0,steer,doorAnim:doorAmounts.length===2?doorAmounts:[doorAmount,doorAmount],door:doorAmounts.map(a=>a>.5),rpm:rolling?1100:800,gear:1,trans:'auto',autoGear:1,signal,hand:!rolling,bell:false,time:t/1000,slot:lights?'night':'day'})}
    else current.update(dt,{rolling,steer,doorAmount,doorAmounts,lights,signal,time:t/1000});
    if(auto&&preset!=='driver')az+=dt*.42;viewCamera()
   }renderer.render(scene,renderCamera||camera);raf=requestAnimationFrame(frame)};raf=requestAnimationFrame(frame);
 }catch(e){console.error(e);$('showroom').hidden=true;$('gate').hidden=false;$('gateStatus').textContent='3D 그래픽을 시작하지 못했습니다. WebGL 지원 브라우저에서 열어 주세요.'}
}
(async()=>{try{const role=await testerStatus();if(role?.allowed===true)start();else $('gateStatus').textContent='Tester 또는 Developer 권한이 있는 계정만 이용할 수 있습니다.'}catch(e){$('gateStatus').textContent=testerError(e)}})();

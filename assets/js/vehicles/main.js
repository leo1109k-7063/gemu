import * as T from '../landing/vendor/three.module.min.js';
import {testerStatus,testerError} from '../tester-api.js?v=63';
import {VEHICLES,VEHICLE_MAP,CATS} from './data.js?v=20261224cars2';
import {makeCar} from './model.js?v=20261224cars2';
const $=id=>document.getElementById(id),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let current=null,selected=VEHICLES[0],filter='all',serial=0,busMod,renderer,scene,camera,ground,key,fill,env,stage;
let az=.72,el=.23,dist=8,preset='orbit',night=false,auto=false,rolling=false,lights=false,doors=false,doorAmount=0,steer=0,prev=0,raf=0;
let signal="off";
let target=new T.Vector3(),pointer=new Map(),pinch=0,loading=false;
const colors=new Map(),busCache=new Map(),visible=()=>VEHICLES.filter(d=>(filter==='all'||d.cat===filter)&&[d.name,d.en,d.id,d.era].some(s=>s.toLowerCase().includes($('search').value.trim().toLowerCase())));
function pressed(id,v){$(id).setAttribute('aria-pressed',String(v))}
function renderList(){
 const list=$('vehicleList');list.replaceChildren();const items=visible();$('quantity').textContent=items.length+' / '+VEHICLES.length;
 if(!items.length){const x=document.createElement('p');x.className='empty';x.textContent='검색 결과가 없습니다.';list.append(x)}
 for(const d of items){let b=document.createElement('button');b.className='vehicle-item';b.dataset.id=d.id;b.type='button';b.setAttribute('aria-pressed',String(d===selected));let sw=document.createElement('i');sw.className='swatch';sw.style.background=d.color;let text=document.createElement('span');text.className='item-name';let name=document.createElement('b');name.textContent=d.name;let era=document.createElement('small');era.textContent=d.en+' · '+d.era;text.append(name,era);b.append(sw,text);b.onclick=()=>choose(d);list.append(b)}
}
function renderFilters(){for(const [id,label] of CATS){let b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-pressed',String(filter===id));b.onclick=()=>{filter=id;for(const x of $('filters').children)x.setAttribute('aria-pressed',String(b===x));renderList()};$('filters').append(b)}}
function resize(){const {width,height}=stage.getBoundingClientRect();if(width<1||height<1)return;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix()}
function disposeCar(m){const gs=new Set(),ms=new Set();m.g.traverse(o=>{if(o.isMesh){gs.add(o.geometry);for(const a of [].concat(o.material))ms.add(a)}});gs.forEach(g=>g.dispose());ms.forEach(m=>{if(m.map)m.map.dispose();m.dispose()})}
function setPreset(p,init=false){
 preset=p;for(const b of document.querySelectorAll('[data-cam]'))b.setAttribute('aria-pressed',String(b.dataset.cam===p));
 if(!current)return;let {L,H,W}=current,aspect=Math.max(.72,camera.aspect),scale=Math.max(L/Math.min(1.55,aspect),H*1.55,W)*1.59;
 target.set(0,H*.46,0);dist=scale;
 if(p==='front'){az=0;el=.13;dist=Math.max(W,H)*2.0;target.z=L*.28}
 else if(p==='rear'){az=Math.PI;el=.13;dist=Math.max(W,H)*2.0;target.z=-L*.28}
 else if(p==='side'){az=Math.PI/2;el=.055;dist=scale*1.12}
 else if(p==='top'){az=0;el=Math.PI/2-.012;dist=scale*1.05}
 else if(p==='orbit'){az=.72;el=.25;dist=scale*1.08}
 else if(p==='driver'){auto=false;pressed('auto',false)}
}
function viewCamera(){
 if(!current)return;
 if(preset==='driver'){
  if(current.eye){camera.position.copy(current.eye);camera.lookAt(current.target)}
  else {camera.position.set(-current.W*.24,current.eyeY,current.L/2-1.10);camera.lookAt(-current.W*.20,current.eyeY-.08,current.L/2+6)}
  return;
 }
 camera.position.set(target.x+Math.sin(az)*Math.cos(el)*dist,target.y+Math.sin(el)*dist,target.z+Math.cos(az)*Math.cos(el)*dist);camera.lookAt(target)
}
function setLighting(){
 document.body.classList.toggle('night',night);
 scene.background.set(night?0x182335:0xc7d0d8);
 ground.material.color.set(night?0x334054:0xaab3bd);
 key.intensity=night?1.4:3.5;key.color.set(night?0x9dbbff:0xfff1dc);fill.intensity=night?1.2:2.1;scene.environmentIntensity=night?.52:1.15;renderer.toneMappingExposure=night?.82:1.13;
}
function updateInfo(d){$('name').textContent=d.name;$('english').textContent=d.en;$('category').textContent=CATS.find(x=>x[0]===d.cat)?.[1]+' · '+d.era;$('features').textContent=d.features;for(const [id,val] of [['length',d.L],['width',d.W],['height',d.H],['wheelbase',d.WB]])$(id).textContent=val.toFixed(2)+' m';$('paint').value=colors.get(d.id)||d.color;$('paint').disabled=!!d.busId;$('restore').disabled=!!d.busId}
async function choose(d){
 const token=++serial;selected=d;loading=true;$('loading').hidden=false;$('loading').textContent='차량 모델 생성 중…';renderList();updateInfo(d);
 await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));if(token!==serial)return;
 let next;
 try{
  if(d.busId){busMod=busMod||await import('../bus/vehicle.js?v=20261224bushq5');if(token!==serial)return;next=busCache.get(d.id);if(!next){const col=new T.Color(d.color).getHex();let route={no:d.busId==='express'?'고속':d.busId==='mini'?'마포 08':d.busId==='mid'?'7016':'273',name:'서울역 · 합정',color:col,stops:[{name:'서울역'},{name:'합정'}]};next=busMod.makeBus(scene,route,d.busId);busCache.set(d.id,next)}}
  else {next=makeCar(d);if(colors.has(d.id))next.setColor(colors.get(d.id))}
  if(token!==serial){if(!d.busId)disposeCar(next);else scene.remove(next.g);return}
  if(current&&current!==next){scene.remove(current.g);if(!current.typeId)disposeCar(current)}
  current=next;scene.add(current.g);doorAmount=0;doors=false;rolling=false;steer=0;$('steering').value=0;pressed('doors',false);pressed('roll',false);$('doors').textContent='도어 열기';
  current.g.position.set(0,0,0);setPreset('orbit',true);viewCamera();$('loading').hidden=true;loading=false;
 }catch(e){console.error(e);if(token===serial){$('loading').textContent='모델을 불러오지 못했습니다. 다른 차량을 선택해 주세요.';loading=false}}
}
function zoom(k){if(!current||preset==='driver')return;dist=clamp(dist*k,Math.max(current.W*.9,1.6),current.L*5)}
function onMove(e){
 if(!pointer.has(e.pointerId)||!current)return;
 const old=pointer.get(e.pointerId);pointer.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointer.size===2){let a=[...pointer.values()],v=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(pinch>0&&v>0)zoom(pinch/v);pinch=v;return}
 if(preset==='driver')return;
 if(preset!=='orbit'){preset='orbit';for(const b of document.querySelectorAll('[data-cam]'))b.setAttribute('aria-pressed',String(b.dataset.cam==='orbit'))}
 auto=false;pressed('auto',false);az-=(e.clientX-old.x)*.007;el=clamp(el+(e.clientY-old.y)*.006,.025,1.55)
}
function bind(){
 $('search').addEventListener('input',renderList);
 document.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>setPreset(b.dataset.cam));
 $('doors').onclick=()=>{doors=!doors;pressed('doors',doors);$('doors').textContent=doors?'도어 닫기':'도어 열기'};
 $('lights').onclick=()=>{lights=!lights;pressed('lights',lights)};
 for(const [id,mode] of [['leftSignal','left'],['rightSignal','right'],['hazard','hazard']])$(id).onclick=()=>{signal=signal===mode?'off':mode;for(const [i,m] of [['leftSignal','left'],['rightSignal','right'],['hazard','hazard']])pressed(i,signal===m)};
 $('roll').onclick=()=>{rolling=!rolling;pressed('roll',rolling)};
 $('auto').onclick=()=>{auto=!auto;if(auto&&preset==='driver')setPreset('orbit');pressed('auto',auto)};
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
  scene=new T.Scene();scene.background=new T.Color(0xc7d0d8);camera=new T.PerspectiveCamera(42,1,.025,130);
  const room=new T.Scene();room.background=new T.Color(0x7d8794);const panelMat=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide});
  for(const [x,y,z,w,h,rx,ry] of [[0,7,0,8,8,Math.PI/2,0],[-6,2,4,6,4,0,Math.PI/2],[5,2,-2,7,3,0,-Math.PI/2],[0,3,-6,7,3,0,0]]){let o=new T.Mesh(new T.PlaneGeometry(w,h),panelMat);o.position.set(x,y,z);o.rotation.set(rx,ry,0);room.add(o)}
  const pmrem=new T.PMREMGenerator(renderer);env=pmrem.fromScene(room,.04);scene.environment=env.texture;pmrem.dispose();room.traverse(o=>{if(o.isMesh)o.geometry.dispose()});panelMat.dispose();
  ground=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({color:0xaab3bd,roughness:.82,metalness:0}));ground.rotation.x=-Math.PI/2;ground.position.y=-.018;ground.receiveShadow=true;scene.add(ground);
  scene.add(new T.HemisphereLight(0xffffff,0x788799,1.75));key=new T.DirectionalLight(0xfff6e6,3.5);key.position.set(8,11,7);key.castShadow=true;key.shadow.mapSize.set(1536,1536);Object.assign(key.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:.1,far:35});key.shadow.normalBias=.023;key.shadow.bias=-.00015;scene.add(key);fill=new T.DirectionalLight(0xcddfff,2.0);fill.position.set(-6,5,-6);scene.add(fill);
  resize();setLighting();renderFilters();renderList();bind();choose(selected);
  const frame=t=>{let dt=Math.min(.045,(t-(prev||t))/1000);prev=t;doorAmount+=(Number(doors)-doorAmount)*Math.min(1,dt*5);if(current){
    if(current.typeId){current.update(dt,{speed:rolling?2.5:0,steer,doorAnim:[doorAmount,doorAmount],door:[doors,doors],rpm:rolling?1100:800,gear:1,trans:'auto',autoGear:1,signal,hand:!rolling,bell:false,time:t/1000,slot:lights?'night':'day'})}
    else current.update(dt,{rolling,steer,doorAmount,lights,signal,time:t/1000});
    if(auto&&preset!=='driver')az+=dt*.42;viewCamera()
   }renderer.render(scene,camera);raf=requestAnimationFrame(frame)};raf=requestAnimationFrame(frame);
 }catch(e){console.error(e);$('showroom').hidden=true;$('gate').hidden=false;$('gateStatus').textContent='3D 그래픽을 시작하지 못했습니다. WebGL 지원 브라우저에서 열어 주세요.'}
}
(async()=>{try{const role=await testerStatus();if(role?.allowed===true)start();else $('gateStatus').textContent='Tester 또는 Developer 권한이 있는 계정만 이용할 수 있습니다.'}catch(e){$('gateStatus').textContent=testerError(e)}})();

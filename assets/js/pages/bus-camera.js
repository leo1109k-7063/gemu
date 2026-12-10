import {testCenter} from '../test-center-api.js?v=65';
const $=id=>document.getElementById(id), keys=new Set();
let renderer,active=false;
async function boot(){
 await testCenter('list');
 $('status').textContent='도시 맵 불러오는 중…';
 const response=await fetch(new URL('../../../bus.html',import.meta.url),{cache:'no-store'});
 if(!response.ok)throw Error('버스 소스를 찾을 수 없습니다.');
 const html=await response.text(), version=html.match(/assets\/js\/bus\/main\.js\?v=([\w.-]+)/)?.[1];
 if(!version)throw Error('버스 맵 버전을 확인할 수 없습니다.');
 const mod=n=>import(`../bus/${n}.js?v=${version}`);
 const [T,M,W,V,S,C]=await Promise.all([import('../landing/vendor/three.module.min.js'),mod('map'),mod('world'),mod('vehicle'),mod('sim'),mod('traffic')]);
 const coarse=matchMedia('(pointer:coarse)').matches, canvas=$('scene');
 renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,coarse?1:1.5));renderer.setSize(innerWidth,innerHeight,false);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;renderer.shadowMap.enabled=!coarse;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene();scene.fog=new T.FogExp2(0xa7c9e4,.001);const world=W.buildWorld(scene), camera=new T.PerspectiveCamera(69,innerWidth/innerHeight,.07,3000);camera.rotation.order='YXZ';
 const ped=new T.Group();scene.add(ped);const walkers=V.createWalkers(ped,coarse?22:46,M.roads,Object.values(M.routes).flatMap(r=>r.stops));const traffic=C.createTraffic(scene,{maxCars:coarse?34:72,maxBikes:coarse?8:16,busCount:coarse?4:7});
 let yaw=0,pitch=-.35,time=0,slot='day',running=true,last=performance.now(),hud=0;
 const home=()=>{camera.position.set(-770,85,-205);yaw=-Math.PI/2;pitch=-.35;};home();
 const option=(select,value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o);};
 option($('place'),'','장소로 이동');const places=[...M.landmarks,...Object.values(M.routes).flatMap(r=>r.stops)];for(const [i,p] of places.entries())option($('place'),String(i),p.name);
 $('place').onchange=()=>{if($('place').value==='')return;const p=places[Number($('place').value)];camera.position.set(p.x,35,p.z+35);yaw=0;pitch=-.4;$('place').value='';};
 for(const t of S.TIME_SLOTS)option($('slot'),t.id,`${t.label} ${t.clock}`);$('slot').value=slot;
 const lighting=()=>W.applyTimeOfDay(scene,world.lights,S.slotById(slot),renderer);lighting();$('slot').onchange=()=>{slot=$('slot').value;lighting();};
 $('reset').onclick=home;$('traffic').onclick=()=>{running=!running;$('traffic').textContent=running?'NPC 일시정지':'NPC 재개';};
 const supported=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyQ','KeyE','ShiftLeft','ShiftRight']);
 window.addEventListener('keydown',e=>{if(!active||['SELECT','BUTTON','INPUT'].includes(document.activeElement?.tagName))return;if(supported.has(e.code)){e.preventDefault();keys.add(e.code);}});window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear());document.addEventListener('visibilitychange',()=>keys.clear());
 for(const b of document.querySelectorAll('[data-key]')){const k=b.dataset.key;b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(k);};for(const n of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,()=>keys.delete(k));}
 let drag=null,px=0,py=0;canvas.onpointerdown=e=>{if(drag!==null)return;drag=e.pointerId;px=e.clientX;py=e.clientY;canvas.setPointerCapture(drag);document.activeElement?.blur();};canvas.onpointermove=e=>{if(e.pointerId!==drag)return;yaw-=(e.clientX-px)*.004;pitch=Math.max(-1.55,Math.min(1.55,pitch-(e.clientY-py)*.004));px=e.clientX;py=e.clientY;};for(const n of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(n,e=>{if(e.pointerId===drag)drag=null;});
 window.addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();});
 const forward=new T.Vector3(),right=new T.Vector3(),move=new T.Vector3();const held=(...k)=>k.some(x=>keys.has(x));
 function frame(now){if(!active)return;requestAnimationFrame(frame);const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;camera.rotation.set(pitch,yaw,0,'YXZ');camera.getWorldDirection(forward);right.set(Math.cos(yaw),0,-Math.sin(yaw));move.set(0,0,0);move.addScaledVector(forward,Number(held('KeyW','ArrowUp'))-Number(held('KeyS','ArrowDown')));move.addScaledVector(right,Number(held('KeyD','ArrowRight'))-Number(held('KeyA','ArrowLeft')));move.y+=Number(held('Space','KeyE'))-Number(held('KeyQ'));if(move.lengthSq())camera.position.addScaledVector(move.normalize(),dt*Number($('speed').value)*(held('ShiftLeft','ShiftRight')?3:1));
 const p=camera.position;p.x=Math.max(M.CITY.x0-300,Math.min(M.CITY.x1+300,p.x));p.z=Math.max(M.CITY.z0-300,Math.min(M.CITY.z1+300,p.z));p.y=Math.max(-80,Math.min(1200,p.y));
 if(running){time+=dt;world.updateSignals(time);traffic.update(dt,time,slot,S.congestionFor(slot),{x:p.x,z:p.z});V.updateWalkers(walkers,dt,time,{x:p.x,z:p.z});world.updateTransit(time);const states=S.trainStates(time);world.trains.forEach((tr,i)=>{const st=states[i];tr.g.visible=!!st;if(st){tr.g.position.set(S.RAILRUN.x+tr.track*2.7,.45+M.railDipY(st.z),st.z);tr.g.rotation.y=st.dir>0?0:Math.PI;}});for(const c of world.crossings){const on=S.crossingActiveAt(c.z,time);for(const b of c.barriers){b.arm.rotation.x+=( (on?b.down:b.up)-b.arm.rotation.x)*.12;b.lens.forEach((m,i)=>m.color.setHex(on&&((Math.floor(time*3)%2===0)===(i===0))?0xff2b20:0x3a1010));}}}
 renderer.render(scene,camera);hud+=dt;if(hud>.2){hud=0;$('info').textContent=`X ${p.x.toFixed(0)} · Y ${p.y.toFixed(0)} · Z ${p.z.toFixed(0)} | WASD · Space/Q · 드래그`;}}
 $('gate').hidden=true;for(const id of ['scene','bar','pad','right','info'])$(id).hidden=false;active=true;requestAnimationFrame(frame);
 async function recheck(){try{await testCenter('list');}catch{active=false;keys.clear();location.replace('index.html');}}window.addEventListener('focus',recheck);window.addEventListener('pageshow',e=>{if(e.persisted)recheck();});
}
boot().catch(e=>{$('status').textContent='시작 실패: '+String(e.message||e);renderer?.dispose();});

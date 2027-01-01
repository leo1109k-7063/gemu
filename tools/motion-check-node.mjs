import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);const {createCanvas}=require('@napi-rs/canvas');
class Element extends EventTarget{
 constructor(){super();this.style={};this.classList={toggle(){}};this.clientWidth=110;this.clientHeight=110;}
 getBoundingClientRect(){return {left:0,top:0,width:110,height:110};}setPointerCapture(){}
}
const elements=new Map();globalThis.window=new EventTarget();globalThis.document=new EventTarget();
document.createElement=(n)=>createCanvas(1,1);
document.getElementById=(id)=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id)};
document.querySelector=()=>new Element();document.body=new Element();
globalThis.matchMedia=()=>({matches:false});
globalThis.KeyboardEvent=class extends Event{constructor(t,o){super(t,{cancelable:true});Object.assign(this,o)}};

import * as T from '../assets/js/landing/vendor/three.module.min.js';
import {createAvatar} from '../assets/js/seoul-realistic/avatar.js?v=20270101motion1';
import {createControls} from '../assets/js/seoul-realistic/controls.js?v=20270101motion1';
import {createDriveSystem} from '../assets/js/seoul-realistic/drive.js?v=20270101motion1';
import {sampleBoard,approachPath,standPoint,BOARD_SECONDS} from '../assets/js/seoul-realistic/character-motion.js?v=20270101motion1';
const canvas=document.querySelector('canvas'), scene=new T.Scene(), camera=new T.PerspectiveCamera(62,canvas.clientWidth/canvas.clientHeight,.1,500);
const renderer={render(){scene.updateMatrixWorld(true)},info:{memory:{}}};
scene.background=new T.Color(0xa5b7c4);scene.add(new T.HemisphereLight(0xffffff,0x6a6762,2.0));
const sun=new T.DirectionalLight(0xffffff,2);sun.position.set(4,9,5);scene.add(sun);
const ground=new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshStandardMaterial({color:0x647176}));ground.rotation.x=-Math.PI/2;scene.add(ground);
const grid=new T.GridHelper(100,100);grid.position.y=.005;scene.add(grid);
let block=false;
const world={worldHalf:500,waterY:-5,groundInfo:()=>({y:0,water:false,bridge:false}),heightAt:()=>0,buildings:[],buildingsNear:()=>[],obstacleAt:()=>block?{x0:-1,x1:1,z0:-1,z1:1}:null,roads:{roadInfos:[],traffic:{getPositions:()=>[]}},time:'noon'};
const rig=createAvatar();scene.add(rig.group);
const controls=createControls({camera,dom:canvas,map:{landmarkById:()=>null},world,rig,isTouch:matchMedia('(pointer:coarse)').matches});
controls.attachMobile({joyEl:document.getElementById('joy'),knobEl:document.getElementById('knob'),jumpEl:document.getElementById('jump'),runEl:document.getElementById('run')});
const events=[],drive=createDriveSystem({scene,camera,world,controls,rig,weapons:{setTrigger(){}},npcs:{npcs:[],getPedestrians:()=>[]},onEvent:(a,b)=>events.push(a),toast:()=>{}});
controls.setActionGuard(()=>drive.isDriving());
const tick=(dt=1/60)=>{const p=controls.player;if(drive.isDriving())drive.update(dt);else{controls.update(dt);rig.update(dt,{phase:p.phase,moving:p.moving,running:p.running,onGround:p.onGround,vy:p.vy,speed:p.speed,facingYaw:p.facingYaw,swim:p.swim});drive.update(dt)}};
const step=(n=60)=>{for(let i=0;i<n;i++)tick()};
const render=()=>renderer.render(scene,camera);
const assert=(v,msg)=>{if(!v)throw Error(msg);return msg};
const near=(a,b,t=.02)=>Math.abs(a-b)<t;
const checks=[];
const test=(v,msg)=>checks.push(assert(v,msg));
function walkCheck(){
 controls.placeAt(0,0); controls.keys.add('KeyW');step(60);
 test(controls.player.speed>1.65&&controls.player.speed<1.9,'Keyboard walk 1.8 m/s');
 controls.keys.add('ShiftLeft');step(80);test(controls.player.speed>4.6&&controls.player.speed<4.9,'Keyboard run 4.8 m/s');
 controls.releaseInputs();step(60);test(!controls.player.moving,'Release stops movement');
 controls.placeAt(0,0);window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}));step(12);test(!controls.player.onGround&&controls.player.y>0.4,'Jump ascent');
 window.dispatchEvent(new KeyboardEvent('keyup',{code:'Space'}));step(90);test(controls.player.onGround&&near(controls.player.y,0),'Landing returns to terrain');
}
function boardCheck(id){
 controls.placeAt(0,0,0,0);controls.cam.yaw=Math.PI;
 const car=drive.summon(id);test(!!car,'Summon '+id);
 const point=car.model.boardingPoints.find(p=>p.front&&p.side<0),end=standPoint(point);
 test(!approachPath({x:0,z:0},end,car.def.W,car.def.L,()=>true),'Reject inside-body route');
 test(drive.enter(car),'Begin actual boarding '+id);let maxDoor=0,steps=0;
 while(drive.isTransitioning()&&steps++<800){tick();maxDoor=Math.max(maxDoor,...car.doorAmounts);}
 test(steps<800&&drive.isDriving()&&!drive.isTransitioning(),'Boarding completes '+id);
 test(maxDoor>.9&&car.doorAmounts.every(n=>n===0),'Door opens then closes');
 test(rig.group.visible&&!rig.weaponMount.visible,'Original player remains visible and weapon hidden');
 const seat=car.model.g.localToWorld(new T.Vector3(point.seatX,point.seatY,point.seatZ));
 test(Math.hypot(rig.group.position.x-seat.x,rig.group.position.z-seat.z)<.08,'Player aligns with real seat');
 test([rig.group.position.x,rig.group.position.y,rig.parts.hipL.rotation.x].every(Number.isFinite),'Finite seated pose');
 const h=rig.parts.head.getWorldPosition(new T.Vector3());console.log('ROOF',id,'head top',h.y+.17*rig.model.scale.y,'ceiling',point.ceiling,'seat',point.seatY,'hips',rig.parts.hips.getWorldPosition(new T.Vector3()).y);
 render();
 car.vF=5;test(!drive.exit(),'Reject exit at speed');car.vF=0;
 block=true;test(!drive.exit(),'Reject obstructed door');block=false;
 test(drive.exit(),'Begin exit');steps=0;while(drive.isTransitioning()&&steps++<250)tick();
 test(!drive.isDriving()&&rig.weaponMount.visible&&near(controls.player.y,0),'Exit restores walking and mount');
 test(car.doorAmounts.every(n=>n===0),'Exit door closes');
}
window.qa={checks,rig,controls,drive,tick,step,render,walkCheck,boardCheck,runAll(){walkCheck();boardCheck('avante');drive.clearAll();boardCheck('battista');drive.clearAll();render();document.getElementById('log').textContent=checks.join('\n');return checks}, stats:()=>({...renderer.info.memory})};
document.getElementById('log').textContent='Ready';
render();

console.log(window.qa.runAll());
controls.placeAt(0,0);const el=document.getElementById('joy');
function touch(type,x,y){const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:1,clientX:x,clientY:y,pointerType:'touch'});el.dispatchEvent(e)}
touch('pointerdown',55,30);step(60);const speed=controls.player.speed;test(speed>.5&&speed<1.7,'Mobile analog joystick input');
touch('pointercancel',55,30);step(60);test(controls.player.speed<.05,'Mobile pointer cancel stops movement');
console.log('TOTAL',checks.length,checks.slice(-2));
// Resource ownership regression: skeleton textures are per-rig; wardrobe geometries stay shared.
let skinMeshes=0,disposals=0;
rig.group.traverse(n=>{if(n.isSkinnedMesh){skinMeshes++;n.skeleton.computeBoneTexture();n.skeleton.boneTexture.addEventListener('dispose',()=>disposals++);}});
rig.releaseOutfit();let remaining=0;rig.group.traverse(n=>{if(n.isSkinnedMesh)remaining++});
test(skinMeshes>0&&disposals===skinMeshes&&remaining===0,'Avatar outfit release disposes all owned bone textures');
rig.setLOD(2);rig.setPreset('vice');test(rig.group.visible,'Released avatar can rebuild its outfit');
controls.placeAt(0,0,0,0);controls.cam.yaw=Math.PI;
const manual=createDriveSystem({scene,camera,world,controls,rig,weapons:{setTrigger(){}},npcs:{npcs:[]},manualGear:true,ignitionRequired:true});
const c=manual.summon('avante');
const tx=new Set();c.model.g.traverse(n=>{if(n.isMesh)for(const v of Object.values(n.material))if(v?.isTexture)tx.add(v)});
let freed=0;for(const t of tx)t.addEventListener('dispose',()=>freed++);
test(controls.isSolidAt(c.x,c.z,c.y),'Parked vehicle has player collision');
test(manual.enter(c),'Manual drive boarding starts');
for(let i=0;i<800&&manual.isTransitioning();i++)manual.update(1/60);
test(manual.isDriving()&&!manual.isTransitioning()&&!manual.getState().ignition,'Busan style boarding retains ignition-off state');
test(manual.setIgnition(true)===true,'Manual drive ignition can be started after boarding');
manual.exit(true);test(!manual.isDriving()&&rig.weaponMount.visible,'Forced dismount for map teleport restores state');
manual.clearAll();test(tx.size>0&&freed===tx.size,'Car removal releases all owned badge textures');
console.log('TOTAL FINAL',checks.length,checks.slice(-7),{skinMeshes,disposals,carTextures:tx.size,freed});

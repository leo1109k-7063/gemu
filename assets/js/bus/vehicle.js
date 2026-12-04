import * as T from '../landing/vendor/three.module.min.js';
import {box,cyl,mat,labelTexture} from './world.js';
const dark=mat(0x24303a),rubber=mat(0x202326),silver=mat(0xa6afb5,{metalness:.68,roughness:.32}),cream=mat(0xe1e3e0),seat=mat(0x344d72),floor=mat(0x646b70),metal=mat(0x8d99a2,{metalness:.42,roughness:.4}),black=mat(0x10171e),glass=mat(0x7fabc4,{transparent:true,opacity:.20,roughness:.14,depthWrite:false}),amber=mat(0xffa621,{emissive:0xff9a12,emissiveIntensity:.5}),red=mat(0xc93037,{emissive:0xcc1010,emissiveIntensity:.25}),whiteLight=mat(0xf4f4e9,{emissive:0xfff4cf,emissiveIntensity:.65});
export function makeBus(scene,route){const g=new T.Group();scene.add(g);const body=mat(route.color,{roughness:.37,metalness:.12}),roof=mat(0xf0f1ed,{roughness:.42}),trim=mat(0x182b3c),L=route.id==='village'?8.8:11.4,H=3.2,W=2.52;const front=L/2,back=-L/2;const fz=front-1.28,rz=-1.05;
box(g,W,.36,L,0,.67,0,dark);box(g,W-.22,.28,L-.12,0,.90,0,body);box(g,.12,.92,L-.12,1.20,1.26,0,body);for(const [a,b] of [[back,rz-.55],[rz+.55,fz-.55],[fz+.55,front]])box(g,.12,.92,b-a,-1.20,1.26,(a+b)/2,body);for(const z of [front-.07,back+.07])box(g,W-.1,.92,.13,0,1.26,z,body);box(g,W,.22,L-.16,0,H-.13,0,roof);box(g,W-.04,.1,L-.55,0,.91,0,floor);box(g,.1,.18,L-.15,1.20,1.69,0,cream);for(const [a,b] of [[back,rz-.55],[rz+.55,fz-.55],[fz+.55,front]])box(g,.1,.18,b-a,-1.20,1.69,(a+b)/2,cream);box(g,2.48,.18,L-.1,0,2.94,0,trim);box(g,2.38,.19,.28,0,3.13,front-.3,body);box(g,2.38,.19,.28,0,3.13,back+.3,body);
// Soft contact shadow, independent of device shadow-map support.
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;const ctx=shadowCanvas.getContext('2d'),grad=ctx.createRadialGradient(64,64,13,64,64,62);grad.addColorStop(0,'rgba(0,0,0,.55)');grad.addColorStop(.55,'rgba(0,0,0,.32)');grad.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);const shadow=new T.Mesh(new T.PlaneGeometry(W*1.8,L*1.25),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.014;g.add(shadow);
// Cab and body glazing, side posts, destination signage.
for(const s of [-1,1]){for(let z=back+.22;z<front-.12;z+=1.35){if(s===-1&&(Math.abs(z-fz)<.9||Math.abs(z-rz)<.9))continue;box(g,.095,1.18,.09,s*1.22,2.31,z,trim);}for(let z=back+.8;z<front-.4;z+=1.35){if(s===-1&&(Math.abs(z-fz)<1.0||Math.abs(z-rz)<1.0))continue;box(g,.035,1.07,1.25,s*1.235,2.32,z,glass);}box(g,.08,.10,L-.15,s*1.265,1.18,0,cream);box(g,.11,.16,L-.25,s*1.26,.88,0,black);}
box(g,W-.12,1.12,.035,0,2.36,front-.035,glass);box(g,W-.14,.96,.035,0,2.32,back+.04,glass);for(const x of [-1.20,1.20]){box(g,.11,1.29,.11,x,2.32,front-.045,trim);box(g,.11,1.29,.11,x,2.32,back+.045,trim);}box(g,.045,1.14,.06,0,2.33,front-.04,trim);box(g,W-.1,.29,.09,0,2.91,front,trim);const frontSign=new T.Mesh(new T.PlaneGeometry(2.12,.28),new T.MeshBasicMaterial({map:labelTexture(`${route.no}  ${route.name}`,'#142329','#ffce63')}));frontSign.position.set(0,2.92,front+.055);g.add(frontSign);const rearSign=frontSign.clone();rearSign.rotation.y=Math.PI;rearSign.position.set(0,2.92,back-.055);g.add(rearSign);
for(const z of [front,back]){box(g,W+.03,.26,.22,0,.68,z,dark);box(g,1.12,.27,.055,0,1.20,z+(z>0?.06:-.06),dark);for(const x of [-.92,.92]){box(g,.38,.25,.07,x,1.1,z+(z>0?.065:-.065),z>0?whiteLight:red);box(g,.22,.13,.08,x,1.43,z+(z>0?.07:-.07),amber);}}const plate=new T.Mesh(new T.PlaneGeometry(.54,.15),new T.MeshBasicMaterial({map:labelTexture('서울 74  1021','#f5cc4f','#222')}));plate.position.set(0,.86,front+.12);g.add(plate);
box(g,1.55,.20,2.3,0,3.27,-1,cream);for(let j=0;j<9;j++)box(g,1.2,.025,.045,0,3.38,-1.8+j*.18,dark);
const wheels=[];for(const z of [front-2.0,back+1.9])for(const s of [-1,1]){const p=new T.Group();p.position.set(s*1.13,.49,z);g.add(p);const wheel=new T.Group();p.add(wheel);const tire=cyl(wheel,.49,.49,.32,0,0,0,rubber,28);tire.rotation.z=Math.PI/2;const rim=cyl(wheel,.32,.32,.34,0,0,0,silver,24);rim.rotation.z=Math.PI/2;const hub=cyl(wheel,.12,.12,.36,0,0,0,dark,12);hub.rotation.z=Math.PI/2;for(let i=0;i<6;i++){const a=i*Math.PI/3;cyl(wheel,.028,.028,.37,0,Math.cos(a)*.21,Math.sin(a)*.21,silver,6).rotation.z=Math.PI/2;}wheels.push({p,wheel,front:z>0});}
// Folding passenger doors mounted on the right side (negative local X).
function door(z){const d=new T.Group();d.position.set(-1.27,.75,z);g.add(d);const leaves=[];for(const sign of [-1,1]){const pivot=new T.Group();pivot.position.z=sign*.53;d.add(pivot);for(const dz of [-.03,-sign*.49])box(pivot,.075,2.11,.055,0,1.05,dz,trim);box(pivot,.075,.09,.52,0,2.07,-sign*.26,trim);box(pivot,.075,.09,.52,0,.05,-sign*.26,trim);box(pivot,.085,.94,.42,-.01,1.51,-sign*.26,glass);box(pivot,.09,.46,.44,0,.27,-sign*.26,body);box(pivot,.10,.035,.44,-.02,.99,-sign*.26,cream);leaves.push({pivot,sign});}return leaves;}
// Hide the side body strip in the door opening by overlaying a step and door recess.
const doors=[door(fz),door(rz)];for(const z of [fz,rz]){box(g,.42,.08,1.07,-1.1,.7,z,black);box(g,.06,.08,1.08,-1.29,.75,z,amber);}
// Cockpit, passenger seats, grab poles and ceiling lights.
box(g,1.18,.44,.73,.62,1.52,front-.77,dark);box(g,.88,.12,.42,.63,1.82,front-.68,black);box(g,.33,.16,.24,.65,1.90,front-.66,mat(0x536b78));box(g,.46,.08,.14,.65,1.91,front-.83,black);const steering=new T.Group();steering.position.set(.65,1.83,front-1.1);steering.rotation.x=-.67;g.add(steering);const wheel=new T.Mesh(new T.TorusGeometry(.25,.033,10,32),black);steering.add(wheel);box(steering,.46,.05,.05,0,0,0,black);box(steering,.05,.23,.05,0,-.11,0,black);cyl(steering,.075,.075,.06,0,0,0,dark).rotation.x=Math.PI/2;box(g,.42,.11,.45,.65,1.1,front-1.9,seat);box(g,.42,.60,.13,.65,1.42,front-2.12,seat);
for(let z=back+.75;z<front-2.8;z+=.93)for(const s of [-1,1]){if(s===-1&&Math.abs(z-rz)<.95)continue;box(g,.59,.12,.52,s*.86,1.12,z,seat);box(g,.59,.60,.12,s*.86,1.46,z-.22,seat);box(g,.09,.38,.12,s*.86,.98,z,silver);}for(const x of [-.51,.51]){box(g,.06,.06,L-2.3,x,2.82,-.2,amber);for(let z=back+1;z<front-3.4;z+=2.7)box(g,.05,1.82,.05,x,1.89,z,amber);}for(let z=back+1;z<front-1;z+=2)box(g,.55,.04,.43,0,2.90,z,whiteLight);
const reader=new T.Group();reader.position.set(-.50,1.64,fz+.42);reader.rotation.y=Math.PI*.14;g.add(reader);box(reader,.09,.73,.09,0,-.34,0,amber);box(reader,.32,.38,.19,0,.18,0,mat(0x233741));box(reader,.23,.15,.025,0,.25,-.109,mat(0x9cdaa8,{emissive:0x81cf8a,emissiveIntensity:.35}));box(reader,.17,.07,.025,0,.07,-.11,amber);
for(const x of [-1.45,1.45]){box(g,.45,.07,.07,x*.89,2.64,front-.3,black);box(g,.16,.45,.20,x,2.48,front-.25,black);box(g,.13,.34,.02,x,2.48,front-.36,silver);}
/* ---------- 운전석 계기판(실시간 캔버스) ---------- */
const dashCv=document.createElement('canvas');dashCv.width=512;dashCv.height=256;
const dashCtx=dashCv.getContext('2d');
const dashTex=new T.CanvasTexture(dashCv);dashTex.colorSpace=T.SRGBColorSpace;
const dashMat=new T.MeshBasicMaterial({map:dashTex,transparent:true});
const clusterMesh=new T.Mesh(new T.PlaneGeometry(.86,.38),dashMat);
clusterMesh.position.set(.34,1.80,front-.72);clusterMesh.rotation.y=Math.PI;clusterMesh.rotation.x=.30;g.add(clusterMesh);
let dashAcc=0;
function drawCluster(s){
  const a=dashCtx,W=dashCv.width,H=dashCv.height;
  a.clearRect(0,0,W,H);
  a.fillStyle='#071019';a.fillRect(0,0,W,H);
  a.strokeStyle='#22323d';a.lineWidth=6;a.strokeRect(4,4,W-8,H-8);
  const kmh=Math.round(Math.abs(s.speed)*3.6),frac=Math.min(1,kmh/90);
  const cx=132,cy=140,r=86;
  a.lineWidth=13;a.strokeStyle='#1b2b36';a.beginPath();a.arc(cx,cy,r,Math.PI*.75,Math.PI*2.25);a.stroke();
  a.strokeStyle='#49c8ff';a.beginPath();a.arc(cx,cy,r,Math.PI*.75,Math.PI*.75+Math.PI*1.5*frac);a.stroke();
  a.fillStyle='#eaf7ff';a.font='bold 62px system-ui,sans-serif';a.textAlign='center';a.textBaseline='middle';a.fillText(kmh,cx,cy-2);
  a.font='bold 18px system-ui,sans-serif';a.fillStyle='#79a6c0';a.fillText('km/h',cx,cy+44);
  // RPM 막대
  const rpm=Math.min(1,s.rpm/2600),bx=270,by=60,bw=196,bh=26;
  a.fillStyle='#12202a';a.fillRect(bx,by,bw,bh);
  for(let i=0;i<20;i++){const on=i/20<rpm;a.fillStyle=on?(i>15?'#ff5a4a':'#5ce0a0'):'#1b2b36';a.fillRect(bx+4+i*(bw-8)/20,by+4,(bw-8)/20-2,bh-8);}
  a.fillStyle='#8fb4c9';a.font='bold 15px system-ui,sans-serif';a.textAlign='left';a.fillText('RPM  '+(s.rpm/1000).toFixed(1)+' ×1000',bx,by-8);
  // 기어
  a.fillStyle='#0e1a24';a.fillRect(bx,by+40,60,62);
  a.fillStyle='#7dffb0';a.font='bold 46px system-ui,sans-serif';a.textAlign='center';a.fillText(s.gear===-1?'R':s.gear===0?'N':s.trans==='auto'?'D':String(s.gear),bx+30,by+72);
  // 문·방향등·주차
  const sy=by+48;
  const lamp=(x,on,label,col)=>{a.fillStyle=on?col:'#1b2b36';a.fillRect(x,sy,34,26);a.fillStyle=on?'#07131c':'#4d6675';a.font='bold 17px system-ui,sans-serif';a.textAlign='center';a.fillText(label,x+17,sy+19);};
  lamp(bx+72,s.door[0],'앞','#ffc23a');lamp(bx+112,s.door[1],'뒤','#ffc23a');
  a.fillStyle=s.signal==='left'?'#3dff8a':'#16301f';a.beginPath();a.moveTo(bx+156,sy+13);a.lineTo(bx+186,sy);a.lineTo(bx+186,sy+26);a.closePath();a.fill();
  a.fillStyle=s.signal==='right'?'#3dff8a':'#16301f';a.beginPath();a.moveTo(bx+230,sy+13);a.lineTo(bx+200,sy);a.lineTo(bx+200,sy+26);a.closePath();a.fill();
  a.fillStyle=s.hand?'#ff4d4d':'#16301f';a.fillRect(bx+72,sy+34,74,22);
  a.fillStyle=s.hand?'#fff':'#4d6675';a.font='bold 14px system-ui,sans-serif';a.textAlign='center';a.fillText('P',bx+109,sy+50);
  a.fillStyle='#7c95a6';a.font='bold 14px system-ui,sans-serif';a.textAlign='left';a.fillText('BUS 101  ·  ECO DRIVE',bx+2,H-16);
}
drawCluster({speed:0,rpm:800,gear:1,trans:'auto',door:[false,false],signal:'off',hand:false});
/* ---------- 대시보드 · 스위치 · 송풍구 · 페달 ---------- */
box(g,1.05,.16,.55,.36,1.70,front-.95,mat(0x1a232b));
for(let i=0;i<4;i++)box(g,.16,.05,.06,-.02+i*.14,1.80,front-.98,mat(0x3c4a54));
box(g,.30,.13,.22,-.42,1.74,front-.86,mat(0x213039));
const swCols=[0xff5a4a,0xffc23a,0x5ce0a0,0x49c8ff];
for(let i=0;i<4;i++)box(g,.055,.05,.03,.72+i*.10,1.80,front-.72,new T.MeshBasicMaterial({color:swCols[i]}));
const colM=new T.Mesh(new T.CylinderGeometry(.055,.075,.52,10),mat(0x2b3843));
colM.position.set(.65,1.62,front-1.02);colM.rotation.x=1.05;g.add(colM);
const lever=new T.Group();lever.position.set(.40,1.70,front-1.02);g.add(lever);
box(lever,.045,.045,.42,0,0,0,mat(0x333f49));
box(lever,.07,.07,.10,0,0,.22,mat(0x8aa0ae));
box(g,.16,.05,.30,.95,.92,front-1.66,black);
box(g,.16,.05,.30,.45,.92,front-1.90,black);
box(g,.06,.22,.06,.95,.80,front-1.72,metal);box(g,.06,.22,.06,.45,.80,front-1.96,metal);
box(g,1.7,.05,.22,0,3.02,front-1.42,mat(0x232a30));      // 선바이저
const mirrorStalk=new T.Mesh(new T.CylinderGeometry(.02,.02,.22,6),black);mirrorStalk.position.set(.1,3.0,front-.46);mirrorStalk.rotation.x=.4;g.add(mirrorStalk);
box(g,.34,.14,.05,.1,2.92,front-.42,black);
box(g,.29,.10,.012,.1,2.92,front-.393,mat(0xb9d2de,{metalness:.9,roughness:.08}));
for(const s of [-1,1]){
  const arm=new T.Mesh(new T.CylinderGeometry(.022,.022,.34,6),black);arm.position.set(s*1.30,2.30,front+.02);arm.rotation.z=s*1.4;g.add(arm);
  box(g,.08,.36,.22,s*1.44,2.12,front+.03,black);
  box(g,.012,.29,.17,s*1.40,2.12,front+.03,mat(0xc6dae4,{metalness:.95,roughness:.06}));
  const wiper=new T.Mesh(new T.BoxGeometry(.022,.022,.62),black);wiper.position.set(s*.60,2.02,front+.01);wiper.rotation.x=1.22;wiper.rotation.z=s*.26;g.add(wiper);
}
box(g,.03,1.5,1.1,-.62,1.75,front-2.35,glass);           // 운전석 보호 칸막이
box(g,.03,.05,1.1,-.62,2.52,front-2.35,metal);
/* ---------- 교통카드 단말기 LCD/LED ---------- */
box(reader,.20,.10,.02,0,.25,-.112,mat(0x1b2f23,{emissive:0x2f6b3f,emissiveIntensity:.5}));
for(let i=0;i<3;i++)box(reader,.03,.03,.02,-.08+i*.06,.13,-.112,new T.MeshBasicMaterial({color:i===0?0x7dffb0:0x2b4a38}));
box(reader,.14,.02,.02,0,-.05,-.112,mat(0x0d1418));
const readerHit=new T.Mesh(new T.BoxGeometry(.80,1.15,.62),new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));
readerHit.position.copy(reader.position);readerHit.position.y+=.12;g.add(readerHit);
/* ---------- 객실: 덕트·실내등·손잡이 스트랩·하차벨·노선도·좌석 ---------- */
for(const s of [-1,1]){
  box(g,.24,.14,L-4.6,s*1.08,2.87,-.9,mat(0xd9dcd6));
  for(let z=back+1.4;z<front-3.6;z+=1.1)box(g,.14,.02,.09,s*1.08,2.79,z,mat(0x8794a0));
  box(g,.045,.035,L-5,s*.80,2.90,-1.0,mat(0xfff0c8,{emissive:0xffe8b0,emissiveIntensity:.9}));
  for(let z=back+1.2;z<front-3.6;z+=1.15){
    box(g,.035,.22,.035,s*.80,2.55,z,mat(0x2a3138));
    const ring=new T.Mesh(new T.TorusGeometry(.055,.014,6,12),mat(0xe8e6de));ring.position.set(s*.80,2.40,z);g.add(ring);
  }
  box(g,.09,.12,.09,s*.51,1.42,back+3.2,mat(0xd84a4a));
  box(g,.03,.05,.03,s*.556,1.42,back+3.2,new T.MeshBasicMaterial({color:0xff8080}));
}
for(let z=back+.75;z<front-2.8;z+=.93)for(const s of [-1,1]){
  if(s===-1&&Math.abs(z-rz)<.95)continue;
  box(g,.50,.16,.46,s*.86,1.72,z-.20,seat);            // 헤드레스트
  box(g,.05,.34,.05,s*.86,1.44,z-.02,silver);           // 프레임
}
const mapCv=document.createElement('canvas');mapCv.width=512;mapCv.height=128;
{const a=mapCv.getContext('2d');a.fillStyle='#0f2b3d';a.fillRect(0,0,512,128);a.fillStyle='#fff';a.font='bold 22px system-ui,sans-serif';a.fillText('노선도  '+route.no+'  '+route.name,14,32);let x=14;for(const st of route.stops){a.fillStyle='#'+route.color.toString(16).padStart(6,'0');a.beginPath();a.arc(x,78,8,0,Math.PI*2);a.fill();a.fillStyle='#cfe6f5';a.font='bold 13px system-ui,sans-serif';a.fillText(st.name.slice(0,6),x-12,108);x+=Math.min(96,430/route.stops.length);}}
const mapTex=new T.CanvasTexture(mapCv);mapTex.colorSpace=T.SRGBColorSpace;
const routeMap=new T.Mesh(new T.PlaneGeometry(1.7,.42),new T.MeshBasicMaterial({map:mapTex}));
routeMap.position.set(-1.02,2.55,front-4.2);routeMap.rotation.y=Math.PI/2;g.add(routeMap);
const floorCv=document.createElement('canvas');floorCv.width=64;floorCv.height=64;
{const a=floorCv.getContext('2d');a.fillStyle='#5c6a72';a.fillRect(0,0,64,64);a.strokeStyle='#4a565d';a.lineWidth=3;for(let i=-64;i<64;i+=16){a.beginPath();a.moveTo(i,0);a.lineTo(i+64,64);a.stroke();a.beginPath();a.moveTo(i+64,0);a.lineTo(i,64);a.stroke();}}
const floorTex=new T.CanvasTexture(floorCv);floorTex.wrapS=floorTex.wrapT=T.RepeatWrapping;floorTex.repeat.set(2,L/2);floorTex.colorSpace=T.SRGBColorSpace;
const floorPlate=new T.Mesh(new T.PlaneGeometry(W-.5,L-1.2),new T.MeshStandardMaterial({map:floorTex,roughness:.9}));
floorPlate.rotation.x=-Math.PI/2;floorPlate.position.set(0,.965,0);g.add(floorPlate);

const turnLights=[];for(const x of [-1.1,1.1])for(const z of [front+.07,back-.07]){const m=mat(0xffa422,{emissive:0xffa422,emissiveIntensity:0});turnLights.push({x,m});box(g,.13,.13,.07,x,1.42,z,m);}
return {g,L,front,back,doors,wheels,steering,turnLights,doorAt:[fz,rz],cluster:{canvas:dashCv,ctx:dashCtx,texture:dashTex},readerHit,update(dt,s){for(let i=0;i<2;i++)for(const {pivot,sign} of doors[i])pivot.rotation.y=sign*(s.doorAnim[i]*1.46);for(const {p,wheel,front} of wheels){wheel.rotation.x+=s.speed*dt/.49;if(front)p.rotation.y=s.steer*.42;}steering.rotation.z=-s.steer*1.7;lever.rotation.z=s.signal==='left'?.28:s.signal==='right'?-.28:0;dashAcc+=dt;if(dashAcc>.12){dashAcc=0;drawCluster(s);dashTex.needsUpdate=true;}for(const l of turnLights)l.m.emissiveIntensity=(s.signal===(l.x<0?'right':'left')&&Math.floor(s.time*2.5)%2===0)?2.1:.05;}};}

/* ==========================================================================
   보행자 NPC — 성인 남/여, 초등 남/여, 중·고 남/여, 노인 남/여
   공용 지오메트리·머티리얼만 써서 수십 명을 그려도 가볍게 유지한다.
   ========================================================================== */
const unitBox=new T.BoxGeometry(1,1,1),headGeo=new T.SphereGeometry(.15,12,9),hairGeo=new T.SphereGeometry(.157,12,8,0,Math.PI*2,0,Math.PI*.55),caneGeo=new T.CylinderGeometry(.018,.018,.92,6);
const M={
  skin:[0xe8b68c,0xdfae86,0xc4926a,0x9c694c].map(c=>mat(c)),
  hairDark:[0x2a2320,0x3b2c24,0x171513,0x4a3629].map(c=>mat(c)),
  hairWhite:mat(0xd9dad4),hairGrey:mat(0xa9a49c),
  suit:[0x2c3d5c,0x3a3f47,0x1f2a38,0x44506b].map(c=>mat(c)),
  blouse:[0xb85c6a,0x6a8fb5,0xd9cfc0,0x7a5c8f,0xc98f4e].map(c=>mat(c)),
  tee:[0x4b9fd4,0xe0a13a,0x5cb87a,0xd4626b,0x8f7fd0].map(c=>mat(c)),
  uniform:[0x1f2d4d,0x2b2b33,0x3b2f4a].map(c=>mat(c)),
  vest:[0x5c6b52,0x6b5a4a,0x44515f,0x7d6a53].map(c=>mat(c)),
  cardigan:[0xb0a18c,0x8d7f96,0x7f8f7a,0xa8927f].map(c=>mat(c)),
  pants:[0x2f3a48,0x2a2f36,0x3d4657,0x59504a].map(c=>mat(c)),
  skirt:[0x3b3f52,0x5a4a52,0x2f3a48].map(c=>mat(c)),
  shoes:mat(0x23282c),bag:[0x764a3c,0x2f3d5c,0x3f5c48,0x8a5a3a].map(c=>mat(c)),
  accentRed:mat(0xa63a3a),accentBlue:mat(0x2f5f9e),belt:mat(0x1a1d22)
};
const KINDS={
  man:{h:1.78,build:1.0,hair:'short',top:'suit',bottom:'pants'},
  woman:{h:1.68,build:.93,hair:'long',top:'blouse',bottom:'skirt'},
  boy:{h:1.24,build:.94,hair:'short',top:'tee',bottom:'shorts',bag:'backpack'},
  girl:{h:1.2,build:.9,hair:'pony',top:'tee',bottom:'skirt',bag:'backpack'},
  teen_boy:{h:1.61,build:.97,hair:'short',top:'uniform',bottom:'pants',bag:'shoulder'},
  teen_girl:{h:1.56,build:.9,hair:'long',top:'uniform',bottom:'skirt',bag:'shoulder'},
  senior_man:{h:1.62,build:.96,hair:'white',top:'vest',bottom:'pants',cane:true,stoop:.1},
  senior_woman:{h:1.5,build:.92,hair:'whiteLong',top:'cardigan',bottom:'skirt',cane:true,stoop:.12}
};
const KIND_LIST=Object.keys(KINDS);
const pick=(arr,i)=>arr[i%arr.length];
function part(parent,m,w,h,d,x,y,z){const o=new T.Mesh(unitBox,m);o.scale.set(w,h,d);o.position.set(x,y,z);parent.add(o);return o;}
const legacyKind=(type,index)=>type==='student'?pick(['teen_boy','teen_girl'],index):type==='child'?pick(['boy','girl'],index):type==='senior'?pick(['senior_man','senior_woman'],index):pick(['man','woman'],index);
export function person(parent,profile,index=0){
  const kind=typeof profile==='string'?legacyKind(profile,index):(profile?.kind||legacyKind('adult',index));
  const K=KINDS[kind]||KINDS.man,g=new T.Group();parent.add(g);
  const sc=K.h/1.78;g.scale.set(sc*K.build,sc,sc*K.build);
  const skin=pick(M.skin,index),hairC=K.hair==='white'||K.hair==='whiteLong'?(index%2?M.hairWhite:M.hairGrey):pick(M.hairDark,index+1);
  const top=K.top==='suit'?pick(M.suit,index):K.top==='blouse'?pick(M.blouse,index):K.top==='tee'?pick(M.tee,index):K.top==='uniform'?pick(M.uniform,index):K.top==='vest'?pick(M.vest,index):pick(M.cardigan,index);
  const bottom=K.bottom==='shorts'?pick(M.pants,index+2):K.bottom==='skirt'?pick(M.skirt,index):pick(M.pants,index);
  const hipY=K.h??0;
  const torso=new T.Group();torso.position.y=0;g.add(torso);if(K.stoop)torso.rotation.x=0;
  // 몸통
  part(torso,top,.34,.50,.21,0,1.2,0);
  if(K.top==='suit'){part(torso,top,.36,.46,.23,0,1.19,0);part(torso,cream,.05,.30,.02,0,1.28,.115);part(torso,K.hair==='long'?M.accentRed:M.accentBlue,.09,.11,.02,.06,1.36,.115);}
  if(K.top==='uniform'){part(torso,top,.35,.46,.22,0,1.2,0);part(torso,M.accentBlue,.07,.34,.02,.09,1.24,.115);}
  if(K.top==='vest'){part(torso,top,.31,.44,.20,0,1.19,0);part(torso,cream,.30,.34,.19,0,1.22,.012);}
  if(K.top==='cardigan'){part(torso,top,.32,.42,.20,0,1.2,0);part(torso,M.hairWhite,.10,.30,.02,0,1.26,.108);}
  if(K.top==='blouse')part(torso,M.belt,.34,.05,.215,0,1.02,0);
  // 허리/치마
  if(K.bottom==='skirt'){const sk=part(torso,bottom,.38,.20,.27,0,.94,0);sk.scale.x=.38;sk.scale.z=.27;}
  else if(K.bottom==='shorts')part(torso,bottom,.33,.16,.22,0,.97,0);
  // 머리
  const head=new T.Mesh(headGeo,skin);head.position.y=1.61;torso.add(head);
  const hair=new T.Mesh(hairGeo,hairC);hair.position.y=1.645;torso.add(hair);
  if(K.hair==='long'||K.hair==='whiteLong'){part(torso,hairC,.30,.34,.14,0,1.47,-.075);}
  if(K.hair==='pony'){part(torso,hairC,.13,.30,.12,0,1.44,-.15);}
  if(K.hair==='whiteLong')part(torso,hairC,.32,.20,.16,0,1.58,-.06);
  part(torso,skin,.07,.08,.07,0,1.5,0);
  // 다리
  const legs=[];
  for(const s of [-1,1]){
    const l=new T.Group();l.position.set(s*.095,.94,0);g.add(l);
    part(l,bottom,.13,.62,.14,0,-.31,0);
    part(l,M.shoes,.145,.11,.25,0,-.66,.055);
    legs.push(l);
  }
  // 팔
  const arms=[];
  for(const s of [-1,1]){
    const a=new T.Group();a.position.set(s*.235,1.37,0);g.add(a);
    part(a,K.top==='uniform'||K.top==='suit'?top:top,.10,.42,.11,0,-.19,0);
    part(a,skin,.095,.13,.10,0,-.44,0);
    arms.push(a);
    if(K.cane&&s===-1){const cane=new T.Mesh(caneGeo,mat(0x6b5138));cane.position.set(0,-.86,-.02);a.add(cane);}
  }
  // 가방
  if(K.bag==='backpack'){part(torso,pick(M.bag,index),.30,.34,.15,0,1.22,-.17);part(torso,M.belt,.05,.40,.02,.10,1.20,-.10);}
  if(K.bag==='shoulder'){part(torso,pick(M.bag,index+1),.24,.28,.10,.25,1.18,-.02);part(torso,M.belt,.04,.42,.02,.14,1.22,-.02);}
  // 노인: 지팡이·굽은 등
  if(K.stoop){torso.rotation.x=K.stoop;head.position.z=.02;}
  const stride=kind==='senior_man'||kind==='senior_woman'?.6:kind.startsWith('teen')?.85:1;
  return {g,kind,walk(t,moving,speed=1){const f=t*(7.2+speed*1.6)*stride;for(let i=0;i<2;i++){legs[i].rotation.x=moving?Math.sin(f+i*Math.PI)*.52*stride:0;arms[i].rotation.x=moving?-Math.sin(f+i*Math.PI)*.34*stride:0;}}};
}

/* 길가 보행자: 인도(보도)를 따라 왕복. 정류장·시장·학교 주변 도로에서 뽑는다. */
export function createWalkers(parent,count,roads,stops=[]){
  const list=[],cands=[];
  const near=(r)=>{if(r.type==='highway'||r.type==='bridge')return false;const mx=(r.a[0]+r.b[0])/2,mz=(r.a[1]+r.b[1])/2;if(Math.hypot(mx,mz)>900)return true;return stops.some(s=>Math.hypot(s.curbX-mx,s.curbZ-mz)<110||Math.hypot(s.x-mx,s.z-mz)<110);};
  for(const r of roads)if(near(r)&&Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1])>45)cands.push(r);
  if(!cands.length)for(const r of roads)if(r.type!=='highway'&&r.type!=='bridge')cands.push(r);
  let guard=0;
  while(list.length<count&&guard++<count*14&&cands.length){
    const r=cands[Math.floor(Math.random()*cands.length)],dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len,rx=-uz,rz=ux;
    const side=Math.random()<.5?-1:1,off=r.w/2+1.5;
    const t0=.06+Math.random()*.22,t1=Math.max(t0+.18,.58+Math.random()*.34);
    const ax=r.a[0]+ux*len*t0+rx*off*side,az=r.a[1]+uz*len*t0+rz*off*side,bx=r.a[0]+ux*len*t1+rx*off*side,bz=r.a[1]+uz*len*t1+rz*off*side;
    if(Math.hypot(ax-bx,az-bz)<8)continue;
    const kind=KIND_LIST[(list.length*3+Math.floor(Math.random()*KIND_LIST.length))%KIND_LIST.length];
    const npc=person(parent,{kind},list.length);
    const t=Math.random();
    npc.g.position.set(ax+(bx-ax)*t,.26,az+(bz-az)*t);
    npc.g.rotation.y=Math.atan2(bx-ax,bz-az);
    list.push({npc,ax,az,bx,bz,t,dir:1,speed:.72+Math.random()*.72,pause:0,kind});
  }
  return list;
}
export function updateWalkers(walkers,dt,time){
  for(const w of walkers){
    if(w.pause>0){w.pause-=dt;w.npc.walk(time,false);continue;}
    const len=Math.hypot(w.bx-w.ax,w.bz-w.az)||1;
    w.t+=w.dir*w.speed*dt/len;
    if(w.t>1){w.t=1;w.dir=-1;w.pause=.4+Math.random()*1.6;}
    else if(w.t<0){w.t=0;w.dir=1;w.pause=.4+Math.random()*1.6;}
    const x=w.ax+(w.bx-w.ax)*w.t,z=w.az+(w.bz-w.az)*w.t;
    w.npc.g.position.x=x;w.npc.g.position.z=z;
    const ex=(w.bx-w.ax)*w.dir,ez=(w.bz-w.az)*w.dir;
    if(ex||ez)w.npc.g.rotation.y=Math.atan2(ex,ez);
    w.npc.walk(time,true,w.speed);
  }
}

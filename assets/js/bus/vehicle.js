import * as T from '../landing/vendor/three.module.min.js';
import {box,cyl,mat,labelTexture} from './world.js?v=20261211drive1';
import {bakeStatics} from './prims.js?v=20261211drive1';
import {BUS_TYPES,busTypeById} from './sim.js?v=20261211drive1';
import {seatFabric,floorGrip,destLed,busPanel} from './textures.js?v=20261211drive1';

const dark=mat(0x24303a),rubber=mat(0x202326),silver=mat(0xa6afb5,{metalness:.68,roughness:.32}),cream=mat(0xe1e3e0),seatM=mat(0xffffff,{map:seatFabric(0x30496e),roughness:.9}),seatBlue=mat(0xffffff,{map:seatFabric(0x2f5588),roughness:.9}),seatRed=mat(0xffffff,{map:seatFabric(0x8a3a44),roughness:.9}),floorM=mat(0xffffff,{map:floorGrip(),roughness:.96}),metal=mat(0x8d99a2,{metalness:.42,roughness:.4}),black=mat(0x10171e),glass=mat(0x7fabc4,{transparent:true,opacity:.20,roughness:.14,depthWrite:false}),amber=mat(0xffa621,{emissive:0xff9a12,emissiveIntensity:.5}),red=mat(0xc93037,{emissive:0xcc1010,emissiveIntensity:.25}),whiteLight=mat(0xf4f4e9,{emissive:0xfff4cf,emissiveIntensity:.65});
const unit=new T.BoxGeometry(1,1,1);
const LV={village:{roof:0xf4f5f0,stripe:0xffffff},branch:{roof:0xf0f1ec,stripe:0xffffff},trunk:{roof:0xeff0ec,stripe:0xdce6f4},express:{roof:0x252b36,stripe:0xd8b45a}};

export function makeBus(scene,route,typeId='low'){
  const bt=busTypeById(typeId),L=bt.len,W=bt.width,H=bt.height,FY=bt.floor,front=L/2,back=-L/2;
  const g=new T.Group();scene.add(g);
  const livery=LV[bt.livery]||LV.trunk;
  const bodyColor=bt.id==='express'?0x2c3448:route.color;
  const body=mat(bodyColor,{roughness:.34,metalness:.16});
  const roofM=mat(livery.roof,{roughness:.45});
  const trim=mat(bt.id==='express'?0x1a2029:0x182b3c);
  const stripeM=mat(livery.stripe,{roughness:.4});
  const wr=.40+bt.len*.006,winY=FY+Math.min(1.72,(H-FY)*.60),winH=Math.min(.95,(H-FY)*.30);
  const fz=front-1.30,rz=bt.id==='mini'?back+2.6:-1.05;

  /* ---------- 차체 ---------- */
  box(g,W,.34,L,0,wr+.02,0,dark);                              // 하부 프레임
  box(g,W-.18,.34,L-.12,0,wr+.20,0,body);                       // 스커트
  box(g,W-.14,.12,L-.2,0,FY,0,floorM);                           // 바닥 슬래브
  for(const s of [-1,1])box(g,.10,winY-winH/2-FY,L-.14,s*(W/2-.05),(FY+winY-winH/2)/2,0,body);   // 창 아래 측벽
  for(const s of [-1,1])box(g,.10,Math.max(.2,H-.18-(winY+winH/2)),L-.14,s*(W/2-.05),(winY+winH/2+H-.18)/2,0,body); // 창 위 측벽
  for(const s of [-1,1])box(g,.07,.10,L-.2,s*(W/2-.01),FY+1.0,0,cream);   // 허리선
  box(g,W-.05,.08,L-.1,0,FY+.98,0,stripeM);                     // 도색 띠
  box(g,W,.18,L-.06,0,H-.09,0,roofM);                           // 지붕
  // 실내 라이너(차체색이 실내로 보이지 않게 어두운 마감)
  box(g,W-.18,winY-winH/2-FY-.06,.04,0,(FY+winY-winH/2)/2+.02,front-.14,mat(0x222b33));
  box(g,W-.18,Math.max(.1,H-(winY+winH/2)-.12),.04,0,(winY+winH/2+H-.12)/2,front-.14,mat(0x222b33));
  for(const s of [-1,1])box(g,.04,winY-winH/2-FY-.1,L-.3,s*(W/2-.13),(FY+winY-winH/2)/2,0,mat(0x222b33));
  box(g,W-.3,.16,L-1.6,0,H+.06,0,mat(0xdfe2dc));                // 지붕 패널
  // 창틀 기둥·유리
  for(const s of [-1,1]){
    for(let z=back+.5;z<front-.6;z+=1.42){
      if(s===-1&&(Math.abs(z-fz)<.95||Math.abs(z-rz)<.95))continue;
      box(g,.09,winH+.05,.09,s*(W/2-.06),winY,z,trim);
      const wg=box(g,.035,winH,1.32,s*(W/2-.025),winY,z,glass);
      box(g,.05,.06,1.36,s*(W/2-.02),winY+winH/2+.02,z,trim);   // 상단 몰딩
      box(g,.06,.09,1.36,s*(W/2-.02),winY-winH/2-.03,z,mat(0xd9dcd6)); // 창턱
    }
    box(g,.10,.16,L-.3,s*(W/2+.01),FY+.25,0,black);             // 측면 범퍼
    // 휠 아치
    for(const z of [front-2.0,back+1.9])box(g,.08,.5,1.35,s*(W/2+.02),wr+.25,z,trim);
    // 패널 이음새
    for(let z=back+1.2;z<front-1;z+=2.4)box(g,.02,.62,.03,s*(W/2+.035),FY+.62,z,trim);
  }
  // 전·후면
  box(g,W,.86,.1,0,FY+.55,front-.02,body);
  box(g,W,winY-winH/2-FY-.2,.12,0,FY+.2+(winY-winH/2-FY-.2)/2,front-.06,body);   // 앞 하부 패널
  box(g,W,H-(winY+winH/2)-.08,.12,0,H-.04-(H-(winY+winH/2)-.08)/2,front-.06,body); // 앞 상부 패널
  for(const s of [-1,1])box(g,.16,winH+.1,.12,s*(W/2-.08),winY,front-.06,trim);
  box(g,W,.3,.14,0,H-.22,front,trim);
  box(g,W-.16,winH,.04,0,winY,front-.03,glass);
  box(g,.1,1.1,.1,-W/2+.12,winY,front-.04,trim);box(g,.1,1.1,.1,W/2-.12,winY,front-.04,trim);
  box(g,W,.9,.1,0,FY+.5,back+.02,body);box(g,W-.12,.86,.04,0,winY,back+.03,glass);
  // 도색 띠(앞뒤)
  box(g,W-.05,.22 ,.06,0,FY+1.0,front+.01,stripeM);box(g,W-.05,.22,.06,0,FY+1.0,back-.01,stripeM);
  // LED 행선판
  const destTex=destLed(route.no,route.name,bt.id==='express'?'#ffd27a':'#ffc23a');
  const dest=new T.Mesh(new T.PlaneGeometry(2.1,.32),new T.MeshBasicMaterial({map:destTex}));
  dest.position.set(0,H-.42,front+.075);g.add(dest);
  const destR=dest.clone();destR.rotation.y=Math.PI;destR.position.set(0,H-.42,back-.075);g.add(destR);
  // 측면 노선번호
  for(const s of [-1,1]){
    const num=new T.Mesh(new T.PlaneGeometry(1.6,.5),new T.MeshBasicMaterial({map:labelTexture(`${route.no} ${route.name}`,'#10202e','#ffe28a',512,96)}));
    num.position.set(s*(W/2+.04),FY+.72,front-3.1);num.rotation.y=s>0?Math.PI/2:-Math.PI/2;g.add(num);
  }
  // 전조등·후미등·방향지시등
  const turnLights=[];
  for(const z of [front,back]){
    box(g,W+.02,.24,.2,0,wr+.18,z,dark);
    for(const x of [-.92,.92]){
      box(g,.36,.2,.07,x,FY+.42,z+(z>0?.055:-.055),z>0?whiteLight:red);
      const tm=mat(0xffa422,{emissive:0xffa422,emissiveIntensity:0});
      box(g,.22,.14,.07,x,FY+.72,z+(z>0?.06:-.06),tm);turnLights.push({x,m:tm});
    }
    box(g,1.1,.3,.05,0,FY+.42,z+(z>0?.058:-.058),dark);
  }
  // 번호판
  const plate=new T.Mesh(new T.PlaneGeometry(.56,.15),new T.MeshBasicMaterial({map:labelTexture(bt.id==='express'?'서울 74 9001':'서울 74 1021','#f5cc4f','#222')}));
  plate.position.set(0,FY+.16,front+.08);g.add(plate);
  // 루프 AC·안테나
  box(g,W*.66,.26,L*.38,0,H+.22,-L*.1,mat(0xe8eae6));
  for(let i=0;i<5;i++)box(g,W*.6,.04,.06,0,H+.36,-L*.22+i*.34,mat(0xb9bebc));
  box(g,.04,.5,.04,W*.2,H+.45,-L*.36,black);
  /* ---------- 바퀴 ---------- */
  const wheels=[];
  for(const z of [front-2.0,back+1.9])for(const s of [-1,1]){
    const p=new T.Group();p.position.set(s*(W/2-.13),wr,z);g.add(p);
    const wheel=new T.Group();p.add(wheel);
    const tire=cyl(wheel,wr,wr,.32,0,0,0,rubber,24);tire.rotation.z=Math.PI/2;
    const rim=cyl(wheel,wr*.62,wr*.62,.34,0,0,0,silver,20);rim.rotation.z=Math.PI/2;
    cyl(wheel,wr*.16,wr*.16,.36,0,0,0,dark,10).rotation.z=Math.PI/2;
    for(let i=0;i<6;i++){const a=i*Math.PI/3;cyl(wheel,.026,.026,.37,0,Math.cos(a)*wr*.4,Math.sin(a)*wr*.4,silver,6).rotation.z=Math.PI/2;}
    wheels.push({p,wheel,front:z>0});
  }
  /* ---------- 출입문 (접이식 + 공압 암) ---------- */
  function door(z,width=1.05){
    const d=new T.Group();d.position.set(-W/2+.02,FY-.02,z);g.add(d);
    const leaves=[];
    for(const sign of [-1,1]){
      const pivot=new T.Group();pivot.position.z=sign*.52;d.add(pivot);
      box(pivot,.07,H-FY-.45,.06,0,(H-FY)/2-.1,-sign*.49,trim);
      box(pivot,.06,.09,.5,0,H-FY-.33,-sign*.26,trim);
      box(pivot,.06,.09,.5,0,.04,-sign*.26,trim);
      box(pivot,.08,1.15,.42,-.01,1.52,-sign*.26,glass);
      box(pivot,.09,.42,.44,0,.28,-sign*.26,body);
      box(pivot,.10,.05,.46,-.02,1.02,-sign*.26,stripeM);
      box(pivot,.02,.72,.7,.045,(H-FY)/2-.1,-sign*.3,mat(0x9fc0d0,{transparent:true,opacity:.16,depthWrite:false}));
      leaves.push({pivot,sign});
    }
    return leaves;
  }
  const doors=[door(fz,1.05),door(rz,1.15)];
  for(const z of [fz,rz]){
    box(g,.5,.10,1.2,-W/2+.10,FY+.02,z,black);                 // 문턱
    box(g,.13,.05,1.22,-W/2+.04,FY+.09,z,mat(0xe8c33a));       // 미끄럼 방지 노랑
    box(g,.06,.1,1.0,-W/2-.01,FY+.62,z,amber);                 // 하차벨 표시등
    // 공압 실린더(문 개폐 암)
    const cylA=new T.Mesh(new T.CylinderGeometry(.045,.045,.95,8),metal);
    cylA.position.set(-W/2+.16,FY+1.6,z);cylA.rotation.z=.5;g.add(cylA);
    box(g,.12,.16,.12,-W/2+.16,FY+2.05,z,black);
  }
  /* ---------- 운전석 ---------- */
  const dashZ=front-.78;
  const dashTop=FY+Math.min(1.06,(H-FY)*.42);
  box(g,W-.16,.18,1.05,0,dashTop,dashZ-.30,dark);            // 계기판 카울(상단)
  box(g,W-.24,.06,.5,0,dashTop+.10,dashZ-.78,mat(0x101820));   // 카울 앞면
  box(g,W-.30,.34,.22,0,dashTop-.06,dashZ-.86,mat(0x1d2830)); // 프런트 패널
  box(g,W-.2,.18,.66,0,FY+.98,dashZ,dark);                       // 대시보드 상판
  box(g,W-.4,.36,.5,0,FY+.74,dashZ+.16,mat(0x1a232b));           // 하단 패널
  for(let i=0;i<5;i++)box(g,.17,.05,.06,-.4+i*.18,FY+.9,dashZ-.26,mat(0x3c4a54)); // 송풍구
  for(let i=0;i<4;i++)box(g,.05,.05,.03,.62+i*.10,FY+1.02,dashZ-.28,new T.MeshBasicMaterial({color:[0xff5a4a,0xffc23a,0x5ce0a0,0x49c8ff][i]}));
  box(g,.5,.2,.26,.34,FY+.92,dashZ-.34,mat(0x2b3843));           // 라디오
  box(g,.16,.06,.02,.34,FY+.98,dashZ-.48,mat(0x7de0ff,{emissive:0x3aa0c0,emissiveIntensity:.4}));
  box(g,.24,.26,.2,-.55,FY+.86,dashZ-.30,mat(0x213039));         // 통신 마이크 거치대
  box(g,.34,.24,.18,-.30,FY+1.62,dashZ-.02,black);               // 도어 카메라 모니터
  box(g,.3,.2,.02,-.30,FY+1.62,dashZ-.12,mat(0x22303a));
  box(g,.26,.16,.01,-.30,FY+1.62,dashZ-.13,mat(0x6f8fa3,{emissive:0x2a4a5a,emissiveIntensity:.25}));
  // 계기판
  const dashCv=document.createElement('canvas');dashCv.width=512;dashCv.height=256;
  const dashCtx=dashCv.getContext('2d');
  const dashTex=new T.CanvasTexture(dashCv);dashTex.colorSpace=T.SRGBColorSpace;
  const clusterMesh=new T.Mesh(new T.PlaneGeometry(.9,.4),new T.MeshBasicMaterial({map:dashTex,transparent:true}));
  clusterMesh.position.set(.30,dashTop+.05,dashZ-.32);clusterMesh.rotation.y=Math.PI;clusterMesh.rotation.x=.28;g.add(clusterMesh);
  let dashAcc=0;
  function drawCluster(s){
    const a=dashCtx,Wc=dashCv.width,Hc=dashCv.height;a.clearRect(0,0,Wc,Hc);
    a.fillStyle='#071019';a.fillRect(0,0,Wc,Hc);a.strokeStyle='#22323d';a.lineWidth=6;a.strokeRect(4,4,Wc-8,Hc-8);
    const kmh=Math.round(Math.abs(s.speed)*3.6),frac=Math.min(1,kmh/bt.maxSpeed),cx=132,cy=140,r=86;
    a.lineWidth=13;a.strokeStyle='#1b2b36';a.beginPath();a.arc(cx,cy,r,Math.PI*.75,Math.PI*2.25);a.stroke();
    a.strokeStyle='#49c8ff';a.beginPath();a.arc(cx,cy,r,Math.PI*.75,Math.PI*.75+Math.PI*1.5*frac);a.stroke();
    a.fillStyle='#eaf7ff';a.font='bold 62px system-ui,sans-serif';a.textAlign='center';a.textBaseline='middle';a.fillText(kmh,cx,cy-2);
    a.font='bold 18px system-ui,sans-serif';a.fillStyle='#79a6c0';a.fillText('km/h',cx,cy+44);
    const rpm=Math.min(1,s.rpm/2600),bx=270,by=60,bw=196,bh=26;
    a.fillStyle='#12202a';a.fillRect(bx,by,bw,bh);
    for(let i=0;i<20;i++){const on=i/20<rpm;a.fillStyle=on?(i>15?'#ff5a4a':'#5ce0a0'):'#1b2b36';a.fillRect(bx+4+i*(bw-8)/20,by+4,(bw-8)/20-2,bh-8);}
    a.fillStyle='#8fb4c9';a.font='bold 15px system-ui,sans-serif';a.textAlign='left';a.fillText('RPM  '+(s.rpm/1000).toFixed(1)+' ×1000',bx,by-8);
    a.fillStyle='#0e1a24';a.fillRect(bx,by+40,60,62);
    a.fillStyle='#7dffb0';a.font='bold 46px system-ui,sans-serif';a.textAlign='center';a.fillText(s.gear===-2?'P':s.gear===-1?'R':s.gear===0?'N':s.trans==='auto'?'D'+(s.autoGear||1):String(s.gear),bx+30,by+72);
    const sy=by+48,lamp=(x,on,label,col)=>{a.fillStyle=on?col:'#1b2b36';a.fillRect(x,sy,34,26);a.fillStyle=on?'#07131c':'#4d6675';a.font='bold 17px system-ui,sans-serif';a.textAlign='center';a.fillText(label,x+17,sy+19);};
    lamp(bx+72,s.door[0],'앞','#ffc23a');lamp(bx+112,s.door[1],'뒤','#ffc23a');
    a.fillStyle=s.signal==='left'?'#3dff8a':'#16301f';a.beginPath();a.moveTo(bx+156,sy+13);a.lineTo(bx+186,sy);a.lineTo(bx+186,sy+26);a.closePath();a.fill();
    a.fillStyle=s.signal==='right'?'#3dff8a':'#16301f';a.beginPath();a.moveTo(bx+230,sy+13);a.lineTo(bx+200,sy);a.lineTo(bx+200,sy+26);a.closePath();a.fill();
    a.fillStyle=s.hand?'#ff4d4d':'#16301f';a.fillRect(bx+72,sy+34,74,22);a.fillStyle=s.hand?'#fff':'#4d6675';a.font='bold 14px system-ui,sans-serif';a.textAlign='center';a.fillText('P',bx+109,sy+50);
    a.fillStyle=s.bell?'#ff3524':'#2a1414';a.fillRect(bx+150,by+34,30,22);a.fillStyle=s.bell?'#fff':'#4d6675';a.font='bold 13px system-ui,sans-serif';a.textAlign='center';a.fillText('벨',bx+165,by+50);
    a.fillStyle='#7c95a6';a.font='bold 13px system-ui,sans-serif';a.textAlign='left';a.fillText(`${bt.id==='express'?'EXPRESS':'BUS'} ${route.no} · ${bt.short} · ${bt.capacity}인승`,bx+2,Hc-14);
  }
  drawCluster({speed:0,rpm:800,gear:1,trans:'auto',door:[false,false],signal:'off',hand:false});
  // 스티어링·페달·운전석
  const steering=new T.Group();steering.position.set(.62,FY+1.02,front-1.18);steering.rotation.x=-.62;g.add(steering);
  const swheel=new T.Mesh(new T.TorusGeometry(.25,.035,10,28),black);steering.add(swheel);
  box(steering,.46,.05,.05,0,0,0,black);box(steering,.05,.23,.05,0,-.11,0,black);
  cyl(steering,.075,.075,.06,0,0,0,dark).rotation.x=Math.PI/2;
  box(g,.16,.05,.3,.95,FY+.66,front-1.7,black);box(g,.16,.05,.3,.45,FY+.66,front-1.94,black);
  box(g,.06,.22,.06,.95,FY+.54,front-1.76,metal);box(g,.06,.22,.06,.45,FY+.54,front-2.0,metal);
  box(g,.44,.12,.46,.62,FY+.52,front-2.0,seatM);                // 운전석 쿠션
  box(g,.44,.62,.14,.62,FY+.88,front-2.22,seatM);              // 운전석 등받이
  box(g,.36,.2,.12,.62,FY+1.25,front-2.24,seatM);              // 헤드레스트
  box(g,.06,.4,.06,.4,FY+.68,front-2.18,silver);
  // 선바이저·미러·와이퍼
  box(g,.95,.04,.2,0,H-.11,front-1.55,mat(0x232a30));
  const mstalk=new T.Mesh(new T.CylinderGeometry(.02,.02,.24,6),black);mstalk.position.set(.1,H-.55,front-.5);mstalk.rotation.x=.4;g.add(mstalk);
  box(g,.36,.15,.05,.1,H-.66,front-.44,black);box(g,.3,.11,.012,.1,H-.66,front-.415,mat(0xb9d2de,{metalness:.9,roughness:.08}));
  for(const s of [-1,1]){
    const arm=new T.Mesh(new T.CylinderGeometry(.022,.022,.36,6),black);arm.position.set(s*(W/2-.14),winY,front+.02);arm.rotation.z=s*1.4;g.add(arm);
    box(g,.09,.4,.24,s*(W/2+.14),winY-.16,front+.03,black);
    box(g,.012,.32,.19,s*(W/2+.10),winY-.16,front+.03,mat(0xc6dae4,{metalness:.95,roughness:.06}));
    const wiper=new T.Mesh(new T.BoxGeometry(.022,.022,.7),black);wiper.position.set(s*.55,winY-.45,front+.02);wiper.rotation.x=1.2;wiper.rotation.z=s*.26;g.add(wiper);
  }
  // 소화기·컵홀더·티켓 단말기
  box(g,.18,.46,.18,-W/2+.42,FY+.34,dashZ-.5,mat(0xc4382f));
  box(g,.1,.1,.1,-W/2+.42,FY+.6,dashZ-.5,black);
  box(g,.22,.12,.22,.82,FY+1.0,dashZ-.5,mat(0x1a232b));
  const bellMats=[];
  const reader=new T.Group();reader.position.set(-.48,FY+1.0,fz+.55);reader.rotation.y=Math.PI*.16;g.add(reader);
  box(reader,.1,.8,.1,0,-.36,0,amber);
  box(reader,.34,.4,.2,0,.2,0,mat(0x233741));
  box(reader,.25,.16,.025,0,.27,-.114,mat(0x9cdaa8,{emissive:0x81cf8a,emissiveIntensity:.35}));
  box(reader,.18,.07,.025,0,.08,-.115,amber);
  for(let i=0;i<3;i++)box(reader,.03,.03,.02,-.08+i*.06,.13,-.114,new T.MeshBasicMaterial({color:i===0?0x7dffb0:0x2b4a38}));
  const readerHit=new T.Mesh(new T.BoxGeometry(.85,1.2,.66),new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));readerHit.userData.anim=true;
  readerHit.position.copy(reader.position);readerHit.position.y+=.1;g.add(readerHit);
  /* ---------- 객실 ---------- */
  const floorPlate=new T.Mesh(new T.PlaneGeometry(W-.4,L-1.0),floorM);
  floorPlate.rotation.x=-Math.PI/2;floorPlate.position.set(0,FY+.065,.35);g.add(floorPlate);
  // 좌석 배치(2+2 / 2+1) — 인스턴싱
  const seatXs=bt.seatLayout==='2+1'?[-1.02,-.45,.98]:[-.88,.88];
  const rows=[];for(let z=back+1.1;z<front-2.9;z+=bt.id==='express'?1.02:.94)rows.push(z);
  const seats=[];
  for(const z of rows)for(const x of seatXs)seats.push({x,z,priority:z<back+3.0});
  const cushion=new T.InstancedMesh(unit,seatM,seats.length),backr=new T.InstancedMesh(unit,seatM,seats.length),headr=new T.InstancedMesh(unit,seatM,seats.length),legs=new T.InstancedMesh(unit,silver,seats.length*2);
  const o=new T.Object3D();
  const prio=new T.InstancedMesh(unit,seatBlue,seats.length);
  seats.forEach((st,i)=>{
    const m=st.priority?seatBlue:seatM;
    o.position.set(st.x,FY+.36,st.z);o.rotation.set(0,0,0);o.scale.set(.56,.13,.5);o.updateMatrix();cushion.setMatrixAt(i,o.matrix);
    o.position.set(st.x,FY+.62,st.z-.22);o.scale.set(.56,.56,.12);o.updateMatrix();backr.setMatrixAt(i,o.matrix);
    o.position.set(st.x,FY+.95,st.z-.24);o.scale.set(.5,.17,.13);o.updateMatrix();headr.setMatrixAt(i,o.matrix);
    o.position.set(st.x-.22,FY+.22,st.z);o.scale.set(.05,.36,.05);o.updateMatrix();legs.setMatrixAt(i*2,o.matrix);
    o.position.set(st.x+.22,FY+.22,st.z);o.updateMatrix();legs.setMatrixAt(i*2+1,o.matrix);
    if(st.priority){o.position.set(st.x,FY+.62,st.z+.02);o.scale.set(.34,.2,.02);o.updateMatrix();prio.setMatrixAt(i,o.matrix);}
  });
  g.add(cushion,backr,headr,legs);
  // 우등석: 팔걸이·커튼·독서등
  if(bt.id==='express'){
    const arm=new T.InstancedMesh(unit,metal,seats.length*2);const arm2=new T.InstancedMesh(unit,metal,seats.length*2);
    seats.forEach((st,i)=>{o.position.set(st.x-.24,FY+.56,st.z+.12);o.scale.set(.07,.08,.36);o.updateMatrix();arm.setMatrixAt(i,o.matrix);o.position.set(st.x+.24,FY+.56,st.z+.12);o.updateMatrix();arm2.setMatrixAt(i,o.matrix);});
    g.add(arm,arm2);
    for(const s of [-1,1])box(g,.03,.62,1.1,s*(W/2-.12),winY+.42,-L*.1,mat(0x8a2b3a,{roughness:.9}));
    for(let z=back+1.4;z<front-3;z+=2.4)for(const s of [-1,1])box(g,.12,.1,.18,s*(W/2-.28),FY+1.55,z,mat(0xfff0c0,{emissive:0xffe8b0,emissiveIntensity:.5}));
  }
  // 손잡이 봉·스트랩·하차벨·냉방 덕트·조명
  for(const s of [-1,1]){
    box(g,.24,.14,L-3.2,s*(W/2-.30),H-.42,-.4,mat(0xd9dcd6));
    for(let z=back+1.4;z<front-3.4;z+=1.05)box(g,.15,.03,.08,s*(W/2-.30),H-.52,z,mat(0x8794a0));
    box(g,.045,.04,L-4.0,s*(W/2-.52),H-.30,-.7,mat(0xfff0c8,{emissive:0xffe8b0,emissiveIntensity:.9}));
    const strap=new T.InstancedMesh(new T.TorusGeometry(.055,.012,6,10),mat(0xe8e6de),Math.floor((L-5)/1.05));
    let si=0;
    for(let z=back+1.4;z<front-3.4&&si<strap.count;z+=1.05){
      o.position.set(s*(W/2-.52),H-.62,z);o.rotation.set(0,0,0);o.scale.set(1,1,1);o.updateMatrix();strap.setMatrixAt(si++,o.matrix);
      box(g,.035,.22,.035,s*(W/2-.52),H-.50,z,mat(0x2a3138));
    }
    g.add(strap);
    for(let z=back+2.0;z<front-4;z+=3.6){const bm=new T.MeshBasicMaterial({color:0x7a1a14});box(g,.09,.12,.09,s*(W/2-.28),FY+1.45,z,bm);bellMats.push(bm);}
  }
  // 노선도·안내 표지·정류장 표시
  const mapCv=document.createElement('canvas');mapCv.width=512;mapCv.height=128;
  {const a=mapCv.getContext('2d');a.fillStyle='#0f2b3d';a.fillRect(0,0,512,128);a.fillStyle='#fff';a.font='bold 21px "Noto Sans KR",sans-serif';a.fillText(`노선도  ${route.no}  ${route.name}`,14,30);let x=18;for(const st of route.stops){a.fillStyle='#'+route.color.toString(16).padStart(6,'0');a.beginPath();a.arc(x,76,8,0,Math.PI*2);a.fill();a.fillStyle='#cfe6f5';a.font='bold 12px "Noto Sans KR",sans-serif';a.fillText(st.name.slice(0,6),x-13,110);x+=Math.min(96,430/route.stops.length);}}
  const mapTex=new T.CanvasTexture(mapCv);mapTex.colorSpace=T.SRGBColorSpace;
  const routeMap=new T.Mesh(new T.PlaneGeometry(1.8,.45),new T.MeshBasicMaterial({map:mapTex}));
  routeMap.position.set(-W/2+.10,FY+1.72,-L*.28);routeMap.rotation.y=-Math.PI/2;g.add(routeMap);
  const capSign=new T.Mesh(new T.PlaneGeometry(.8,.3),new T.MeshBasicMaterial({map:labelTexture(`${bt.capacity}인승`,'#f0f2ee','#1b344e',256,96)}));
  capSign.position.set(W/2-.09,FY+1.75,-L*.30);capSign.rotation.y=Math.PI/2;g.add(capSign);
  /* 애니메이션 부품 표시 후 정적 박스 베이킹 */
  for(const w of wheels)w.p.userData.anim=true;
  for(const d of doors)for(const l of d)l.pivot.userData.anim=true;
  steering.userData.anim=true;reader.userData.anim=true;clusterMesh.userData.anim=true;
  for(const l of turnLights){l.m.userData.anim=true;}
  for(const m of bellMats)m.userData.anim=true;
  bakeStatics(g);
  /* ---------- 단말기 반환 ---------- */
  return {g,L,W,H,front,back,eyeY:FY+Math.min(1.45,(H-FY)*.62),doors,wheels,steering,turnLights,doorAt:[fz,rz],cluster:{canvas:dashCv,ctx:dashCtx,texture:dashTex},readerHit,type:bt,typeId:bt.id,capacityVisible:bt.visible,seatXs,seatRows:rows,
    update(dt,s){
      for(let i=0;i<2;i++)for(const {pivot,sign} of doors[i])pivot.rotation.y=sign*(s.doorAnim[i]*1.5);
      for(const {p,wheel,front} of wheels){wheel.rotation.x+=s.speed*dt/wr;if(front)p.rotation.y=s.steer*.42;}
      steering.rotation.z=-s.steer*1.7;
      dashAcc+=dt;if(dashAcc>.12){dashAcc=0;drawCluster(s);dashTex.needsUpdate=true;}
      for(const l of turnLights)l.m.emissiveIntensity=(s.signal===(l.x<0?'right':'left')&&Math.floor(s.time*2.5)%2===0)?2.1:.05;
      const bellOn=s.bell&&Math.floor(s.time*3)%2===0;for(const m of bellMats)m.color.setHex(bellOn?0xff3524:0x7a1a14);
    }};
}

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
  for(const l of legs)l.userData.anim=true;
  for(const a of arms)a.userData.anim=true;
  bakeStatics(g);
  const stride=kind==='senior_man'||kind==='senior_woman'?.6:kind.startsWith('teen')?.85:1;
  return {g,kind,walk(t,moving,speed=1){const f=t*(7.2+speed*1.6)*stride;for(let i=0;i<2;i++){legs[i].rotation.x=moving?Math.sin(f+i*Math.PI)*.52*stride:0;arms[i].rotation.x=moving?-Math.sin(f+i*Math.PI)*.34*stride:0;}}};
}

/* 길가 보행자: 인도(보도)를 따라 왕복. 정류장·시장·학교 주변 도로에서 뽑는다. */
export function createWalkers(parent,count,roads,stops=[]){
  const list=[],cands=[];
  const near=(r)=>{if(r.type==='highway'||r.type==='bridge'||r.type==='ramp')return false;const mx=(r.a[0]+r.b[0])/2,mz=(r.a[1]+r.b[1])/2;if(Math.hypot(mx,mz)>900)return true;return stops.some(s=>Math.hypot(s.curbX-mx,s.curbZ-mz)<110||Math.hypot(s.x-mx,s.z-mz)<110);};
  for(const r of roads)if(near(r)&&Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1])>12)cands.push(r);
  if(!cands.length)for(const r of roads)if(r.type!=='highway'&&r.type!=='bridge')cands.push(r);
  let guard=0;
  while(list.length<count&&guard++<count*14&&cands.length){
    const r=cands[Math.floor(Math.random()*cands.length)],dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len,rx=-uz,rz=ux;
    const side=Math.random()<.5?-1:1,off=r.w<5.4?0.7:r.w/2+1.5;
    const t0=.06+Math.random()*.22,t1=Math.max(t0+.18,.58+Math.random()*.34);
    const ax=r.a[0]+ux*len*t0+rx*off*side,az=r.a[1]+uz*len*t0+rz*off*side,bx=r.a[0]+ux*len*t1+rx*off*side,bz=r.a[1]+uz*len*t1+rz*off*side;
    if(Math.hypot(ax-bx,az-bz)<4)continue;
    const kind=KIND_LIST[(list.length*3+Math.floor(Math.random()*KIND_LIST.length))%KIND_LIST.length];
    const npc=person(parent,{kind},list.length);
    const t=Math.random();
    npc.g.position.set(ax+(bx-ax)*t,.26,az+(bz-az)*t);
    npc.g.rotation.y=Math.atan2(bx-ax,bz-az);
    list.push({npc,ax,az,bx,bz,t,dir:1,speed:.72+Math.random()*.72,pause:0,kind});
  }
  return list;
}
export function updateWalkers(walkers,dt,time,focus){
  for(const w of walkers){
    if(focus){
      const d=Math.hypot(w.npc.g.position.x-focus.x,w.npc.g.position.z-focus.z);
      w.npc.g.visible=d<(focus.near||230);
      
    }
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

import * as T from '../landing/vendor/three.module.min.js';
import {landmarks,nearestRoad,CITY} from './map.js?v=20261210metro2';
import {mat,box,cyl,labelTexture} from './prims.js?v=20261210metro2';
import {concretePanel,curtainGlass,stoneLedge,gravel,roof} from './textures.js?v=20261210metro2';
import {Y} from './roads.js?v=20261210metro2';

/* ==========================================================================
   대표 랜드마크 — 곡면·트러스·커튼월·첨탑·계단식 매스·야간 조명
   각 랜드마크는 실내(interiors.js)와 연결되는 door 좌표를 가진다.
   ========================================================================== */
export function buildLandmarks(world,B,colliders,facilities,enterables){
  const conc=mat(0xd9d7ce,{roughness:.86}),
    conc2=mat(0xb9bdb6,{roughness:.9,map:concretePanel()}),
    glass=mat(0xffffff,{map:curtainGlass(),roughness:.24,metalness:.34}),
    darkGlass=mat(0x2b4459,{roughness:.16,metalness:.5}),
    white=mat(0xeceee9,{roughness:.65}),
    steel=mat(0x9aa4ac,{metalness:.62,roughness:.3}),
    stone=mat(0xd2cbb9,{roughness:.9}),
    dark=mat(0x2b333a,{roughness:.6}),
    grass=mat(0x4e7d46,{roughness:1}),
    track=mat(0xb2593f,{roughness:.95});
  const glow=(color,base=1)=>{const m=new T.MeshBasicMaterial({color});m.userData.base=base;return m;};
  const cv=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c;};
  const texOf=c=>{const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;};
  const panel=(text,sub,x,y,z,ry,w=18,h=2.6,bg='#0d2233',fg='#8fe3ff')=>{
    const c=cv(1024,180,(a,W,H)=>{a.fillStyle=bg;a.fillRect(0,0,W,H);a.fillStyle=fg;a.font='bold 78px "Noto Sans KR",system-ui,sans-serif';a.textAlign='center';a.textBaseline='middle';a.fillText(text,W/2,sub?62:92,W-40);
      if(sub){a.fillStyle='#9fd0e8';a.font='bold 40px "Noto Sans KR",system-ui,sans-serif';a.fillText(sub,W/2,132,W-60);}});
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texOf(c),side:T.DoubleSide}));
    m.position.set(x,y,z);m.rotation.y=ry;world.add(m);return m;
  };

  for(const L of landmarks){
    const {x,z,kind}=L;
    const add=(w,h,d,px,py,pz,m,ry=0)=>B.box(m,px,py,pz,w,h,d,ry);
    if(kind==='tower'){
      // Daejeon Expo-inspired circular observation tower, not a survey replica.
      const disc=(rt,rb,h,y,m)=>{const o=new T.Mesh(new T.CylinderGeometry(rt,rb,h,48),m);o.position.set(x,y,z);world.add(o);};
      disc(24,27,1.2,.7,stone);disc(28,29,.16,.15,stone);
      for(let k=0;k<12;k++){const a=k*Math.PI/6;const px=x+Math.cos(a)*23,pz=z+Math.sin(a)*23;add(.34,3.1,.34,px,1.55,pz,steel);add(.9,.25,.9,px,3.15,pz,glow(0xffe6bc));}
      for(let k=0;k<16;k++){const a=k*Math.PI/8;const beam=new T.Mesh(new T.BoxGeometry(.42,7,.52),steel);beam.position.set(x+Math.cos(a)*11,63,z+Math.sin(a)*11);beam.rotation.z=Math.cos(a)*.65;beam.rotation.x=-Math.sin(a)*.65;world.add(beam);}
disc(9,14,4,3,conc);disc(4.4,6.5,58,33,white);
      for(let k=0;k<8;k++){const a=k*Math.PI/4;add(.5,55,.5,x+Math.cos(a)*4.7,33,z+Math.sin(a)*4.7,steel);}
      disc(15,5,5,63,steel);disc(16,15,3,67,white);disc(15,15,5,71,darkGlass);disc(17,15,2,74.5,white);disc(10,17,3,77,steel);disc(2.4,4,10,83,white);disc(.45,1.2,12,94,steel);
      for(let k=0;k<32;k++){const a=k*Math.PI/16;add(.16,4.8,.16,x+Math.cos(a)*15,71,z+Math.sin(a)*15,steel);}
      const ring=new T.Mesh(new T.TorusGeometry(16,.25,8,64),glow(0x8edcff));ring.rotation.x=Math.PI/2;ring.position.set(x,73.7,z);world.add(ring);
      add(15,4,8,x,2.1,z+20,darkGlass);panel('한빛탑','HANBIT TOWER',x,4.8,z+24.1,0,14,2.1);
      colliders.push({x,z,w:32,d:32});facilities.push({kind:'landmark3d',name:L.name,x,z,w:54,d:54,icon:L.icon});enterables.push({kind:'landmark',sub:'tower',x,z,ry:0,w:32,d:32,doorX:x,doorZ:z+27,name:L.name});
    }
    else if(kind==='stadium'){
      /* 종합운동장 — 트러스 지붕 링 + 관중석 + 조명타워 + 잔디 */
      const R=52,r=30,H=22;
      const bowl=new T.Mesh(new T.CylinderGeometry(R,R*.86,H,40,1,true),mat(0xe7eae4,{roughness:.8,side:T.DoubleSide}));
      bowl.position.set(x,H/2,z);world.add(bowl);
      const seats=new T.Mesh(new T.CylinderGeometry(r+3,r+9,H*.72,40,1,true),mat(0x2f5f8f,{roughness:.9,side:T.DoubleSide}));
      seats.position.set(x,H*.42,z);world.add(seats);
      // 지붕 트러스
      const ring=new T.Mesh(new T.TorusGeometry(R+1.2,1.4,6,44),steel);ring.rotation.x=-Math.PI/2;ring.position.set(x,H+3,z);world.add(ring);
      for(let i=0;i<24;i++){
        const a=i/24*Math.PI*2;
        const g=new T.Mesh(new T.BoxGeometry(.4,.4,14),steel);
        g.position.set(x+Math.cos(a)*(R-5),H+3,z+Math.sin(a)*(R-5));
        g.rotation.y=-a;g.rotation.x=.16;world.add(g);
      }
      // 필드
      const pitch=new T.Mesh(new T.CylinderGeometry(r-1,r-1,.4,40),grass);pitch.position.set(x,.55,z);world.add(pitch);
      const lane=new T.Mesh(new T.TorusGeometry(r-4.5,.35,6,48),track);lane.rotation.x=-Math.PI/2;lane.position.set(x,.78,z);world.add(lane);
      for(const dz of [-7,7])B.box(white,x,.8,z+dz,r-6,.06,.35);
      // 조명타워 4기
      for(const a of [Math.PI*.25,Math.PI*.75,Math.PI*1.25,Math.PI*1.75]){
        const sx=x+Math.cos(a)*(R+3),sz=z+Math.sin(a)*(R+3);
        add(2.2,30,2.2,sx,15,sz,steel);
        add(9,5,1.6,sx,31,sz,dark,a);
        for(let i=0;i<4;i++)for(let j=0;j<2;j++)add(1.5,1.2,.3,sx-3+i*2,30+j*1.6,sz+.9,glow(0xfff8d8,1.3),a);
      }
      // 외벽 게이트
      add(18,8,2,x,Y.pad+4,z+R+2,conc);
      panel('한빛종합운동장','HANBIT STADIUM',x,Y.pad+13,z+R+1,0,26,3.2);
      add(120,.3,120,x,Y.pad,z,stone);
      colliders.push({x,z,w:104,d:104});
      facilities.push({kind:'landmark3d',name:L.name,x,z,w:110,d:110,icon:L.icon});
      enterables.push({kind:'landmark',sub:'stadium',x,z,ry:0,w:100,d:100,doorX:x,doorZ:z+R+3,name:L.name});
    }
    else if(kind==='cityhall'){
      /* 시청사 — 열주랑 + 중앙 시계탑 + 유리 파사드 */
      add(76,3,58,x,Y.pad+1.5,z,stone);
      add(70,20,44,x,Y.pad+10,z-4,conc);
      for(let i=0;i<9;i++)add(2.0,17,2.0,x-32+i*8,Y.pad+8.5,z+19,white);
      add(70,2.2,10,x,Y.pad+19,z+19,conc);
      add(66,12,1.0,x,Y.pad+11,z+17.4,darkGlass);
      // 계단식 상부
      add(34,6,28,x,Y.pad+23,z-4,conc);
      // 시계탑
      add(20,38,20,x,Y.pad+45,z-8,conc);
      add(22,2,22,x,Y.pad+64,z-8,white);
      for(const [ry,dx,dz] of [[0,0,10.3],[Math.PI,0,-10.3],[Math.PI/2,10.3,0],[-Math.PI/2,-10.3,0]]){
        const c=cv(256,256,(a,W,H)=>{a.fillStyle='#f6f4ea';a.fillRect(0,0,W,H);a.strokeStyle='#1d2b36';a.lineWidth=9;a.beginPath();a.arc(128,128,104,0,7);a.stroke();
          for(let k=0;k<12;k++){const ang=k/12*Math.PI*2;a.beginPath();a.moveTo(128+Math.cos(ang)*94,128+Math.sin(ang)*94);a.lineTo(128+Math.cos(ang)*78,128+Math.sin(ang)*78);a.stroke();}
          a.lineWidth=8;a.beginPath();a.moveTo(128,128);a.lineTo(128+Math.cos(-1.1)*68,128+Math.sin(-1.1)*68);a.stroke();
          a.lineWidth=5;a.beginPath();a.moveTo(128,128);a.lineTo(128+Math.cos(2.1)*88,128+Math.sin(2.1)*88);a.stroke();});
        const m=new T.Mesh(new T.PlaneGeometry(13,13),new T.MeshBasicMaterial({map:texOf(c)}));
        m.position.set(x+dx,Y.pad+47,z-8+dz);m.rotation.y=ry;world.add(m);
      }
      const dome=new T.Mesh(new T.SphereGeometry(10,20,12,0,Math.PI*2,0,Math.PI/2),mat(0x2e6f52,{roughness:.55,metalness:.3}));
      dome.position.set(x,Y.pad+65,z-8);world.add(dome);
      add(1.0,6,1.0,x,Y.pad+73,z-8,steel);
      // 광장·분수
      add(80,.3,26,x,Y.pad,z+32,stone);
      const fnt=new T.Mesh(new T.CylinderGeometry(9,9,.6,24),mat(0x7fb6cf,{roughness:.2,metalness:.3}));fnt.position.set(x,Y.pad+.3,z+36);world.add(fnt);
      panel('한빛 시청','CITY HALL',x,Y.pad+21,z+16,0,22,3.0);
      colliders.push({x,z,w:78,d:60});
      facilities.push({kind:'landmark3d',name:L.name,x,z,w:80,d:64,icon:L.icon});
      enterables.push({kind:'landmark',sub:'cityhall',x,z,ry:0,w:74,d:56,doorX:x,doorZ:z+20,name:L.name});
    }
    else if(kind==='mall'){
      /* 센트럴 백화점 — 유리 아트리움 + LED 파사드 + 캐노피 */
      add(96,44,76,x,Y.pad+22,z,conc);
      add(74,38,1.2,x,Y.pad+19,z+38.4,glass);
      for(let i=0;i<9;i++)add(1.0,38,.6,x-36+i*9,Y.pad+19,z+38.9,steel);
      // 아트리움 곡면 지붕
      const atr=new T.Mesh(new T.CylinderGeometry(18,18,60,20,1,true,0,Math.PI),mat(0xb9d4e2,{roughness:.3,metalness:.3,side:T.DoubleSide}));
      atr.rotation.z=Math.PI/2;atr.position.set(x,Y.pad+44,z-6);world.add(atr);
      add(96,2.4,78,x,Y.pad+45,z,white);
      // LED 미디어 파사드
      const led=cv(768,384,(a,W,H)=>{a.fillStyle='#0b1626';a.fillRect(0,0,W,H);
        const g=a.createLinearGradient(0,0,W,H);g.addColorStop(0,'#ff5a6a');g.addColorStop(.5,'#8f5bff');g.addColorStop(1,'#39c2ff');
        a.fillStyle=g;a.fillRect(40,40,W-80,H-80);a.fillStyle='#0b1626';a.font='bold 96px sans-serif';a.textAlign='center';a.textBaseline='middle';a.fillText('SALE',W/2,H/2-20);
        a.fillStyle='#fff';a.font='bold 54px "Noto Sans KR",sans-serif';a.fillText('센트럴 백화점',W/2,H/2+90);});
      const ledM=new T.Mesh(new T.PlaneGeometry(30,15),new T.MeshBasicMaterial({map:texOf(led)}));
      ledM.position.set(x-24,Y.pad+30,z+38.8);world.add(ledM);
      // 캐노피·입구
      add(44,.8,16,x,Y.pad+7,z+46,white);
      for(const dx of [-20,20])add(1.1,7,1.1,x+dx,Y.pad+3.5,z+52,steel);
      add(40,9,1.4,x,Y.pad+4.6,z+45.6,glass);
      for(let i=0;i<6;i++)add(1.2,9,.4,x-20+i*8,Y.pad+4.6,z+45.9,steel);
      panel('센트럴 백화점','CENTRAL DEPARTMENT STORE',x,Y.pad+50,z+39,0,30,3.6);
      // 옥상 설비
      for(let i=0;i<4;i++)add(6,3,6,x-30+i*20,Y.pad+47,z-24,dark);
      colliders.push({x,z,w:98,d:78});
      facilities.push({kind:'landmark3d',name:L.name,x,z,w:100,d:82,icon:L.icon});
      enterables.push({kind:'landmark',sub:'mall',x,z,ry:0,w:94,d:74,doorX:x,doorZ:z+47,name:L.name});
    }
    else if(kind==='bridge'){
      /* 한강 사장교 — 주탑 2기·케이블·야간 조명 (한강대교 위) */
      const pylons=[62,178],H=62;
      for(const px of pylons)for(const dz of [-11.5,11.5]){
        // 다리 위 주탑
        const pylon=new T.Mesh(new T.BoxGeometry(3.4,H,2.6),conc);pylon.position.set(px,H/2,z+dz);world.add(pylon);
        const cap=new T.Mesh(new T.BoxGeometry(4.2,2.4,3.4),white);cap.position.set(px,H-1,z+dz);world.add(cap);
      }
      // 상단 가로보
      for(const px of pylons){const beam=new T.Mesh(new T.BoxGeometry(3.2,2.2,26),conc);beam.position.set(px,H-2,z);world.add(beam);}
      for(const px of pylons)for(const dir of [-1,1])for(let i=1;i<=8;i++){
        const ex=px+dir*i*11;if(ex<-46||ex>292)continue;
        const topY=H-4-i*.5,botY=2.4,len=Math.hypot(ex-px,topY-botY);
        for(const dz of [-11.5,11.5]){
          const cab=new T.Mesh(new T.BoxGeometry(.18,len,.18),mat(0xf2f4f6,{metalness:.6,roughness:.3}));
          cab.position.set((px+ex)/2,(topY+botY)/2,z+dz);cab.rotation.z=Math.atan2(ex-px,topY-botY);world.add(cab);
        }
      }
      // 난간·조명·현판
      for(const dz of [-12.2,12.2]){
        B.box(steel,120,1.5,z+dz,340,1.5,.24);
        for(let px=-40;px<=290;px+=13)B.box(steel,px,1.7,z+dz,.2,1.9,.2);
        for(let px=-30;px<=286;px+=26)B.box(glow(0xfff0c0,.9),px,1.8,z+dz,.6,.2,.3);
      }
      for(const [px,pz,ry] of [[-44,z+12.4,0],[290,z+12.4,0],[-44,z-12.4,Math.PI],[290,z-12.4,Math.PI]])
        panel('한강대교','HANGANG BRIDGE',px,5.4,pz,ry,10,2.0,'#12325a','#eaf4ff');
      facilities.push({kind:'landmark3d',name:L.name,x,z,w:100,d:34,icon:L.icon});
    }
    else if(kind==='observatory'){
      /* 북악 전망타워 — 산 위 원형 전망대 + 첨탑 + 비콘 */
      const hill=new T.Mesh(new T.ConeGeometry(56,36,20),mat(0x52764a,{roughness:.98}));hill.position.set(x,Y.pad+15,z);world.add(hill);
      add(30,1.6,30,x,Y.pad+33,z,stone);
      for(let i=0;i<6;i++){const a=i/6*Math.PI*2;add(1.0,18,1.0,x+Math.cos(a)*10,Y.pad+42,z+Math.sin(a)*10,steel);}
      const deck=new T.Mesh(new T.CylinderGeometry(17,15,3.2,24),white);deck.position.set(x,Y.pad+52,z);world.add(deck);
      const win=new T.Mesh(new T.CylinderGeometry(14.4,14.4,6,24,1,true),darkGlass);win.position.set(x,Y.pad+56.6,z);world.add(win);
      for(let i=0;i<12;i++){const a=i/12*Math.PI*2;add(.5,6,.5,x+Math.cos(a)*14.4,Y.pad+56.6,z+Math.sin(a)*14.4,steel);}
      const cap=new T.Mesh(new T.CylinderGeometry(16,14,2,24),white);cap.position.set(x,Y.pad+60.6,z);world.add(cap);
      const ringL=new T.Mesh(new T.TorusGeometry(15.5,.35,6,32),glow(0xfff0c0,.9));ringL.rotation.x=-Math.PI/2;ringL.position.set(x,Y.pad+62,z);world.add(ringL);
      const mast=new T.Mesh(new T.CylinderGeometry(1.0,.5,26,10),steel);mast.position.set(x,Y.pad+75,z);world.add(mast);
      const beacon=new T.Mesh(new T.SphereGeometry(1.4,10,8),glow(0xff3b30,1.4));beacon.position.set(x,Y.pad+88,z);world.add(beacon);
      panel('북악 전망타워','BUKAK OBSERVATORY',x,Y.pad+53,z+18.4,0,20,2.8);
      colliders.push({x,z,w:70,d:70});
      facilities.push({kind:'landmark3d',name:L.name,x,z,w:80,d:80,icon:L.icon});
      enterables.push({kind:'landmark',sub:'observatory',x,z,ry:0,w:60,d:60,doorX:x,doorZ:z+21,name:L.name});
    }
    else if(kind==='university'){
      /* 한빛대 본관 — 열주 현관 + 돔 + 시계광장 */
      add(110,.3,80,x,Y.pad,z,stone);
      add(72,22,34,x,Y.pad+11,z-6,mat(0xe6dfcb,{roughness:.9}));
      for(let i=0;i<8;i++){const cx=x-31+i*8.9;cyl(world,1.2,1.2,20,cx,Y.pad+10,z+12.6,white,12);}
      add(72,2.4,6,x,Y.pad+21,z+12.6,mat(0xe6dfcb,{roughness:.9}));
      add(64,14,1.0,x,Y.pad+11,z+10.8,darkGlass);
      // 중앙 포털 + 돔
      add(26,26,26,x,Y.pad+13,z-6,mat(0xe6dfcb,{roughness:.9}));
      const dome=new T.Mesh(new T.SphereGeometry(12,22,12,0,Math.PI*2,0,Math.PI/2),mat(0x2e6f52,{roughness:.5,metalness:.35}));
      dome.position.set(x,Y.pad+26,z-6);world.add(dome);
      add(1.0,8,1.0,x,Y.pad+36,z-6,steel);
      // 시계광장·탑
      add(96,.3,30,x,Y.pad,z+34,stone);
      const ck=new T.Mesh(new T.CylinderGeometry(2.2,2.2,16,12),white);ck.position.set(x,Y.pad+8,z+34);world.add(ck);
      panel('한빛대학교','HANBIT UNIVERSITY',x,Y.pad+24,z+13.4,0,26,3.2);
      for(const sx of [-26,26])add(3.6,1.4,3.6,x+sx,Y.pad+1,z+30,grass);
      colliders.push({x,z,w:112,d:82});
      facilities.push({kind:'landmark3d',name:L.name,x,z,w:116,d:86,icon:L.icon});
      enterables.push({kind:'landmark',sub:'university',x,z,ry:0,w:100,d:74,doorX:x,doorZ:z+13,name:L.name});
    }
    else if(kind==='airport'){
      /* 서남 국제공항 — 곡면 지붕 터미널 + 관제탑 + 활주로 */
      const runway=mat(0x22262b,{roughness:.93}),apron=mat(0x777e82,{roughness:.95});
      B.box(apron,x,Y.pad+.1,z-30,300,.2,150);
      const rx=x-145,rz=z-99,len=540;
      B.box(runway,rx,Y.pad+.25,rz,len,.18,34);
      for(const side of [-1,1]){B.box(white,rx,Y.pad+.36,rz+side*15.8,len-3,.03,.24);for(let i=-len/2+8;i<len/2;i+=12)B.box(glow(0xffffff,.7),rx+i,Y.pad+.39,rz+side*17.2,.24,.08,.24);}
      for(let i=-len/2+40;i<len/2-40;i+=18)B.box(white,rx+i,Y.pad+.36,rz,9,.03,.38);
      for(const side of [-1,1]){for(let k=-5;k<=5;k++)B.box(white,rx+side*(len/2-9),Y.pad+.37,rz+k*2.5,12,.03,1.25);for(const k of [-1,1])B.box(white,rx+side*(len/2-53),Y.pad+.37,rz+k*7,14,.03,3);const n=new T.Mesh(new T.PlaneGeometry(9,8),new T.MeshBasicMaterial({map:labelTexture(side===-1?'09':'27','#22262b','#ffffff',256,256)}));n.rotation.x=-Math.PI/2;n.rotation.z=side*Math.PI/2;n.position.set(rx+side*(len/2-29),Y.pad+.38,rz);world.add(n);}
      B.box(runway,x-60,Y.pad+.22,z-64,20,.16,66);
      B.box(mat(0xe4b94a),x-60,Y.pad+.34,z-64,.18,.02,66);
      B.box(apron,x,Y.pad+.12,z+49,158,.12,23);
      for(let i=-66;i<=66;i+=12)B.box(white,x+i,Y.pad+.21,z+53,.18,.02,7);
      for(const side of [-1,1]){add(3,3.5,3,x+side*72,Y.pad+1.75,z+47,glass);add(4,.25,4,x+side*72,Y.pad+3.6,z+47,white);}
      // 터미널 본관
      add(150,16,44,x,Y.pad+8,z+8,conc);
      add(140,11,1.2,x,Y.pad+8,z+30.4,glass);
      for(let i=0;i<12;i++)add(1.0,11,.5,x-66+i*12,Y.pad+8,z+30.9,steel);
      // 곡면 지붕
      const roofG=new T.Mesh(new T.CylinderGeometry(30,30,150,24,1,true,0,Math.PI),mat(0xbcccd8,{roughness:.35,metalness:.35,side:T.DoubleSide}));
      roofG.rotation.z=Math.PI/2;roofG.scale.y=.42;roofG.position.set(x,Y.pad+18,z+4);world.add(roofG);
      // 관제탑
      cyl(world,3.2,3.6,46,x+70,Y.pad+23,z-34,white,14);
      add(12,7,12,x+70,Y.pad+48,z-34,darkGlass);
      add(14,1.6,14,x+70,Y.pad+52.4,z-34,white);
      cyl(world,.4,.4,10,x+70,Y.pad+58,z-34,steel,8);
      const beacon=new T.Mesh(new T.SphereGeometry(.9,8,6),glow(0xff3b30,1.3));beacon.position.set(x+70,Y.pad+63,z-34);world.add(beacon);
      // 게이트·캐노피
      add(160,.8,14,x,Y.pad+7,z+38,white);
      for(let i=0;i<8;i++)add(1.2,7,1.2,x-70+i*20,Y.pad+3.5,z+43,steel);
      panel('서남 국제공항','WEST-SOUTH INTL AIRPORT',x,Y.pad+21,z+31,0,40,4.0);
      // 계류장 항공기 실루엣
      for(const dx of [-100,-60,60,100]){
        add(26,3.6,4,x+dx,Y.pad+2,z-52,white);
        add(6,1.2,18,x+dx,Y.pad+4,z-60,white);
        add(3.2,4,3.2,x+dx,Y.pad+3,z-52,darkGlass);
      }
      colliders.push({x,z:z+8,w:150,d:44});
      facilities.push({kind:'landmark3d',name:L.name,x,z,w:170,d:140,icon:L.icon});
      enterables.push({kind:'landmark',sub:'airport',x,z,ry:0,w:150,d:120,doorX:x,doorZ:z+38,name:L.name});
    }
  }
}

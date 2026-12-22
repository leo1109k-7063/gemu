/* Exterior paint only. Each aircraft owns its canvas textures; no shared mutable cache.
   Future UI can pass decoded HTMLImageElement/ImageBitmap/canvas as bodyLogo/tailLogo.
   Do not pass URLs here; loading and validation belong to the future customization UI. */
import * as THREE from './vendor/three.module.min.js';
const details = {
  a220:{doors:[.16,.60,.84],reg:'HL2203',title:'GEMU AIR',name:'A220',pitch:.53},
  b737:{doors:[.15,.57,.82],reg:'HL7378',title:'GEMU AIR',name:'737',pitch:.52},
  a320:{doors:[.14,.56,.83],reg:'HL3201',title:'GEMU AIR',name:'A320',pitch:.54},
  b787:{doors:[.12,.34,.62,.86],reg:'HL8087',title:'GEMU AIR',name:'787',pitch:.56},
  b777:{doors:[.11,.30,.52,.72,.88],reg:'HL7773',title:'GEMU 777',name:'777',pitch:.55},
  b747:{doors:[.075,.27,.47,.66,.85],reg:'HL7481',title:'GEMU 747',name:'747',pitch:.51},
  a380:{doors:[.065,.25,.44,.63,.82],reg:'HL3801',title:'GEMU AIR',name:'A380',pitch:.49}
};

/* ---- 점보(747-8 · A380-800) 전용 도장 배치 ----------------------------------
   u(둘레): 0=정상단, +X(우현) 방향으로 증가.  v(길이): 0=기수 끝 → 1=꼬리 끝.
   창문/도어의 세로(높이)는 u 방향, 가로(기체 길이)는 v 방향입니다. */
const jdetail = {
  b747: {
    uMain: 0.262, uUpper: 0.127,
    main: { x0: 9.7, x1: 68.0, pitch: 0.54, h: 0.39, w: 0.27 },
    upper: { x0: 10.0, x1: 27.1, pitch: 0.54, h: 0.37, w: 0.27 },
    doorsMain: [10.3, 24.8, 37.3, 50.8, 63.4],
    doorsUpper: [8.7],
    stripe: { u: 0.297, w: 0.20, accentU: 0.2795, accentW: 0.05 },
    title: { x: 20.5, u: 0.186, size: 0.92 },
    reg: { x: 65.6, u: 0.225, size: 0.40 },
    door: { w: 1.07, h: 1.92, winH: 0.34, winW: 0.24, offset: 0.18 },
    doorU: { w: 1.07, h: 1.55, winH: 0.32, winW: 0.23, offset: 0.12 },
    glass: { xb: 3.80, xt: 5.95, slant: 0.16, panes: [[3.0, 11.5], [12.6, 22.4], [23.8, 36.8]], side: [38.2, 49.5, 4.45, 5.85] }
  },
  a380: {
    uMain: 0.259, uUpper: 0.153,
    main: { x0: 10.4, x1: 63.8, pitch: 0.54, h: 0.40, w: 0.27 },
    upper: { x0: 9.4, x1: 63.8, pitch: 0.54, h: 0.40, w: 0.27 },
    doorsMain: [10.6, 23.6, 37.0, 50.4, 62.6],
    doorsUpper: [9.3, 36.4, 56.4],
    stripe: { u: 0.294, w: 0.20, accentU: 0.2765, accentW: 0.05 },
    title: { x: 21.5, u: 0.206, size: 1.0 },
    reg: { x: 63.0, u: 0.232, size: 0.42 },
    door: { w: 1.07, h: 1.92, winH: 0.34, winW: 0.24, offset: 0.18 },
    doorU: { w: 1.07, h: 1.70, winH: 0.32, winW: 0.24, offset: 0.14 },
    glass: { xb: 2.95, xt: 4.95, slant: 0.14, panes: [[3.0, 12.4], [13.4, 24.4], [25.8, 40.8]], side: [42.2, 54.5, 3.50, 4.75] }
  }
};

function texture(w,h) {
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  t.flipY=false;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=4;
  return t;
}
function rounded(g,x,y,w,h,r){g.beginPath();g.roundRect(x,y,w,h,Math.min(r,w/2,h/2));}
function logo(g,img,x,y,w,h){
  if(!img)return false;
  const iw=img.naturalWidth||img.videoWidth||img.width,ih=img.naturalHeight||img.videoHeight||img.height;
  if(!iw||!ih)return false;
  const scale=Math.min(w/iw,h/ih);g.drawImage(img,x-iw*scale/2,y-ih*scale/2,iw*scale,ih*scale);return true;
}
function label(g,t,x,y,size,color){g.font=`600 ${size}px Arial, sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillStyle=color;g.fillText(t,x,y);}

/* 점보 객실 창문 (캔버스 ww = 둘레(높이) 방향, hh = 길이 방향) */
function jwin(g,cx,cy,ww,hh){
  const r=Math.min(ww,hh)*0.30;
  rounded(g,cx-ww/2-1.3,cy-hh/2-1.3,ww+2.6,hh+2.6,r+1);g.fillStyle='#aeb7bf';g.fill();
  rounded(g,cx-ww/2,cy-hh/2,ww,hh,r);
  const gr=g.createLinearGradient(cx-ww/2,0,cx+ww/2,0);
  gr.addColorStop(0,'#9dbdd4');gr.addColorStop(.42,'#54758f');gr.addColorStop(1,'#263b4d');g.fillStyle=gr;g.fill();
}

function drawJumboBody(g,w,h,spec,config,high){
  const J=jdetail[spec.id];
  const L=spec.length, R=spec.fuselageR;
  const uPx=w/(2*Math.PI*R), vPx=h/L;
  const du=m=>m/(2*Math.PI*R)*w, dv=m=>m*vPx;
  const {body:base,stripe,accent}=spec.livery;
  const rx=w/(2*Math.PI); // u 0..1 → px
  g.fillStyle=base;g.fillRect(0,0,w,h);
  // 배(하단) 패널 — u 0.34~0.66
  g.fillStyle=spec.livery.belly||'#e4e8ec';g.fillRect(w*.345,0,w*.31,h);
  // 판금 이음새
  g.strokeStyle='rgba(80,94,108,.10)';g.lineWidth=1;
  for(let m=3.2;m<L-1;m+=3.1){g.beginPath();g.moveTo(0,m*vPx);g.lineTo(w,m*vPx);g.stroke();}
  for(const q of [.10,.34,.66,.90]){g.beginPath();g.moveTo(w*q,0);g.lineTo(w*q,h);g.stroke();}

  const sideMark=(cx,cy,side,fn)=>{g.save();g.translate(cx,cy);g.transform(0,side,side,0,0,0);fn();g.restore();};

  for(const side of [1,-1]){
    const U=uc=>side===1?uc*w:(1-uc)*w;       // u → canvas x
    // 치트라인: 파란 띠 + 금색 얇은 선
    const x0=J.main.x0-1.0, x1=L-spec.tailLen*0.52;
    g.fillStyle=stripe;g.fillRect(U(J.stripe.u)-du(J.stripe.w)/2,x0*vPx,du(J.stripe.w),(x1-x0)*vPx);
    g.fillStyle=accent;g.fillRect(U(J.stripe.accentU)-du(J.stripe.accentW)/2,x0*vPx+2,du(J.stripe.accentW),(x1-x0)*vPx-4);

    // 객실 창문 — 메인 데크
    const mrow=J.main;
    for(let x=mrow.x0;x<=mrow.x1;x+=mrow.pitch){
      if(J.doorsMain.some(d=>Math.abs(x-d)<0.86))continue;
      jwin(g,U(J.uMain),x*vPx,du(mrow.h),dv(mrow.w));
    }
    // 윗층(747 어퍼덱 · A380 전장 상층 데크) 창문
    const urow=J.upper;
    for(let x=urow.x0;x<=urow.x1;x+=urow.pitch){
      if(J.doorsUpper.some(d=>Math.abs(x-d)<0.86))continue;
      jwin(g,U(J.uUpper),x*vPx,du(urow.h),dv(urow.w));
    }
    // 도어 (메인 데크 · 윗층)
    const drawDoor=(xd,uc,sz)=>{
      const cx=U(uc), cy=xd*vPx;
      const hw=du(sz.h)/2, hh=dv(sz.w)/2;
      g.fillStyle='rgba(0,0,0,0.035)';
      rounded(g,cx-hw,cy-hh,hw*2,hh*2,3);g.fill();
      g.strokeStyle='#8894a0';g.lineWidth=1.8;
      rounded(g,cx-hw,cy-hh,hw*2,hh*2,3);g.stroke();
      jwin(g,cx,cy+0,du(sz.winH),dv(sz.winW));
      g.fillStyle='#7f8b95';g.fillRect(cx+hw*0.42,cy+hh*0.36,du(0.05),dv(0.18));
    };
    for(const xd of J.doorsMain)drawDoor(xd,J.uMain,J.door);
    for(const xd of J.doorsUpper)drawDoor(xd,J.uUpper,J.doorU);

    // 항공사 타이틀 / 등록기호
    sideMark(U(J.title.u),J.title.x*vPx,side,()=>{
      if(!logo(g,config.bodyLogo,0,0,L*.22*vPx,du(J.title.size)))
        label(g,config.title,0,0,du(J.title.size),stripe);
    });
    sideMark(U(J.reg.u),J.reg.x*vPx,side,()=>label(g,config.registration,0,0,du(J.reg.size),'#4a5866'));

    // 조종석 앞유리 — 6장(좌우 3장씩) + 측면 슬라이딩 창 1장
    const G=J.glass;
    const drawPane=(a0,a1,xb,xt,sl)=>{
      const u0=a0/360,u1=a1/360;
      const c0=side===1?u0*w:(1-u0)*w, c1=side===1?u1*w:(1-u1)*w;
      const lo=Math.min(c0,c1), hi=Math.max(c0,c1), mid=(lo+hi)/2;
      const inset=(hi-lo)*0.10;
      g.beginPath();
      g.moveTo(lo+inset*0.5+ (side===1?0:0),xb*vPx);
      g.lineTo(hi-inset*0.5, (xb+sl)*vPx);
      g.lineTo(hi-inset, xt*vPx);
      g.lineTo(lo+inset, (xt+sl)*vPx);
      g.lineTo(lo+inset*0.5, xb*vPx);
      g.closePath();
      const gr=g.createLinearGradient(0,xb*vPx,0,xt*vPx);
      gr.addColorStop(0,'#243441');gr.addColorStop(.45,'#44637c');gr.addColorStop(1,'#8bacC4');
      g.fillStyle=gr;g.fill();
      g.strokeStyle='#c3ccd4';g.lineWidth=Math.max(1.6,du(0.035));g.lineJoin='round';g.stroke();
    };
    if(side===1){
      for(const [a0,a1] of G.panes)drawPane(a0,a1,G.xb,G.xt,G.slant);
    }else{
      for(const [a0,a1] of G.panes)drawPane(a0,a1,G.xb,G.xt,G.slant);
    }
    drawPane(G.side[0],G.side[1],G.side[2],G.side[3],0.10);
  }
}

export function createExteriorLivery(spec, {high=true}={}){
  const d=details[spec.id]||details.a220;
  const body=texture(high?1024:512,high?4096:2048),tail=texture(512,512),wing=texture(512,512),engine=texture(512,512);
  const jumbo=spec.id==='b747'||spec.id==='a380';
  const hump=null;
  let config={title:d.title,registration:d.reg,bodyLogo:null,tailLogo:null};
  const draw=()=>{
    const {body:base,stripe,accent}=spec.livery;
    let g=body.image.getContext('2d'),w=body.image.width,h=body.image.height;
    if(jumbo){
      drawJumboBody(g,w,h,spec,config,high);
      body.needsUpdate=true;
    }else{
      const L=spec.length,R=spec.fuselageR, u=w/(2*Math.PI*R),v=h/L;
      g.fillStyle=base;g.fillRect(0,0,w,h);
      g.fillStyle=spec.livery.belly||'#e1e5e9';g.fillRect(w*.34,0,w*.32,h);
      // Subtle panel seams, no checkerboard or baked directional lighting.
      g.strokeStyle='rgba(80,94,108,.12)';g.lineWidth=1.1;
      for(let m=2;m<L;m+=3.1){g.beginPath();g.moveTo(0,m*v);g.lineTo(w,m*v);g.stroke();}
      for(const q of [.11,.34,.66,.89]){g.beginPath();g.moveTo(w*q,0);g.lineTo(w*q,h);g.stroke();}
      for(const side of [-1,1]){
        const x=(side===1?.205:.795)*w, band=(side===1?.275:.725)*w;
        g.fillStyle=stripe;g.fillRect(band-.09*u,spec.noseLen*.65*v,.18*u,(L-spec.noseLen*.65-spec.tailLen*.55)*v);
        g.fillStyle=accent;g.fillRect(band+.11*u,spec.noseLen*.65*v,.045*u,(L-spec.noseLen*.65-spec.tailLen*.55)*v);
        const window=(cx,cy,ww,hh)=>{
          rounded(g,cx-ww/2-1.5,cy-hh/2-1.5,ww+3,hh+3,ww*.30);g.fillStyle='#aab4bf';g.fill();
          rounded(g,cx-ww/2,cy-hh/2,ww,hh,ww*.28);
          const grad=g.createLinearGradient(cx-ww/2,cy,cx+ww/2,cy);grad.addColorStop(0,'#7893a9');grad.addColorStop(.28,'#354c60');grad.addColorStop(1,'#101d2a');g.fillStyle=grad;g.fill();
        };
        const ww=(spec.id==='b787'?.39:spec.id==='a380'?.29:.32)*u,hh=(spec.id==='a380'?.235:.27)*v;
        for(let m=spec.noseLen+1.0;m<L-spec.tailLen-.65;m+=d.pitch){
          if(d.doors.some(a=>Math.abs(m-a*L)<.82))continue;
          window(x,m*v,ww,hh);
        }
        for(const a of d.doors){const cy=a*L*v, dw=1.67*u,dh=.94*v;
          rounded(g,x-dw*.45,cy-dh/2,dw,dh,4);g.strokeStyle='#84909a';g.lineWidth=1.8;g.stroke();window(x,cy,ww,hh*.78);
          g.fillStyle='#77838d';g.fillRect(x+dw*.32,cy+dh*.25,.06*u,.19*v);
        }
        // Body title and logo read correctly on both sides of the wrapped cylinder.
        const sideMark=(cx,cy,fn)=>{g.save();g.translate(cx,cy);g.transform(0,side,side,0,0,0);fn();g.restore();};
        sideMark(x-side*.074*w,L*.27*v,()=>{if(!logo(g,config.bodyLogo,0,0,L*.23*v,.65*u))label(g,config.title,0,0,.58*u,stripe);});
        sideMark(x-side*.045*w,L*.87*v,()=>label(g,config.registration,0,0,.24*u,'#455363'));
      }
      // Six windshield panes across the crown and shoulders. Angled outlines follow the nose.
      const glass=high?({a220:[.74,.27,.056,.10],b737:[.75,.28,.057,.22],a320:[.72,.27,.060,.04],b787:[.81,.32,.065,.08],b777:[.76,.29,.058,.16],a380:[.70,.30,.062,.06]}[spec.id]||[.72,.30,.057,.12]):[.72,.30,.057,.12];
      const center=spec.noseLen*glass[0]*v, height=spec.noseLen*glass[1]*v;
      for(const side of [-1,1])for(let j=0;j<3;j++){
        const a=.012+j*glass[2],b=a+glass[2]-.007;
        for(const off of [-w,0,w]){
          const X=q=>off+side*q*w;
          g.beginPath();g.moveTo(X(a),center-height*.47+j*height*glass[3]);g.lineTo(X(b),center-height*.37+j*height*(glass[3]+.08));g.lineTo(X(b+.008),center+height*.47+j*height*.09);g.lineTo(X(a+.004),center+height*.50);g.closePath();
          const grad=g.createLinearGradient(0,center-height/2,0,center+height/2);grad.addColorStop(0,'#708da5');grad.addColorStop(.4,'#263d50');grad.addColorStop(1,'#101b28');g.fillStyle=grad;g.fill();g.strokeStyle='#53616d';g.lineWidth=2.5;g.stroke();
        }
      }
      body.needsUpdate=true;
    }
    g=tail.image.getContext('2d');w=512;h=512;g.fillStyle=stripe;g.fillRect(0,0,w,h);
    g.fillStyle=accent;g.beginPath();g.moveTo(0,h*.82);g.bezierCurveTo(w*.4,h*.7,w*.5,h*.36,w,0);g.lineTo(w,h*.24);g.bezierCurveTo(w*.5,h*.66,w*.5,h*.89,0,h*.96);g.fill();
    if(!logo(g,config.tailLogo,w*.48,h*.46,w*.65,h*.46))label(g,d.name,w*.48,h*.46,72,'#fff');tail.needsUpdate=true;
    g=wing.image.getContext('2d');g.fillStyle='#d8dde2';g.fillRect(0,0,512,512);g.fillStyle='#b7c0c8';g.fillRect(0,0,23,512);
    g.strokeStyle='rgba(74,87,99,.23)';g.lineWidth=1.5;for(const x of [90,340,420]){g.beginPath();g.moveTo(x,0);g.lineTo(x,512);g.stroke();}for(let y=75;y<512;y+=90){g.beginPath();g.moveTo(23,y);g.lineTo(512,y);g.stroke();}wing.needsUpdate=true;
    g=engine.image.getContext('2d');g.fillStyle=base;g.fillRect(0,0,512,512);g.fillStyle='#c7cfd5';g.fillRect(0,0,512,25);g.fillStyle='#707e89';g.fillRect(0,470,512,42);g.strokeStyle='rgba(65,80,92,.22)';g.strokeRect(0,180,512,2);g.strokeRect(0,355,512,2);engine.needsUpdate=true;
  };
  draw();
  return {body,tail,wing,engine,hump,getOptions(){return {...config};},update(options={}){config={...config,...options};draw();},dispose(){for(const t of [body,tail,wing,engine,hump])if(t)t.dispose();}};
}

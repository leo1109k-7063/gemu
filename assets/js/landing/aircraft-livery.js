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
export function createExteriorLivery(spec, {high=true}={}){
  const d=details[spec.id]||details.a220;
  const body=texture(high?1024:512,high?4096:2048),tail=texture(512,512),wing=texture(512,512),engine=texture(512,512);
  // 747 전용: 2층 혹(어퍼덱) 외피 텍스처 — 윗층 창문 줄과 혹 앞쪽 조종실 앞유리를 그립니다.
  const hump=spec.id==='b747'?texture(high?512:256,high?512:256):null;
  let config={title:d.title,registration:d.reg,bodyLogo:null,tailLogo:null};
  const draw=()=>{
    const {body:base,stripe,accent}=spec.livery;
    let g=body.image.getContext('2d'),w=body.image.width,h=body.image.height;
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
        // A380: 완전 2층 풀더블덱 — 윗층 창문 줄을 크라운 쪽(약 38°)에 한 줄 더 그립니다.
        if(spec.id==='a380')window(x+(side===1?-0.10:0.10)*w,m*v,ww*.86,hh*.84);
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
    // 747은 조종실 앞유리가 위쪽 어퍼덱(혹) 텍스처에 그려집니다.
    const glass=high?({a220:[.74,.27,.056,.10],b737:[.75,.28,.057,.22],a320:[.72,.27,.060,.04],b787:[.81,.32,.065,.08],b777:[.76,.29,.058,.16],a380:[.70,.30,.062,.06]}[spec.id]||[.72,.30,.057,.12]):[.72,.30,.057,.12];
    const center=spec.noseLen*glass[0]*v, height=spec.noseLen*glass[1]*v;
    if(spec.id!=='b747')for(const side of [-1,1])for(let j=0;j<3;j++){
      const a=.012+j*glass[2],b=a+glass[2]-.007;
      for(const off of [-w,0,w]){
        const X=q=>off+side*q*w;
        g.beginPath();g.moveTo(X(a),center-height*.47+j*height*glass[3]);g.lineTo(X(b),center-height*.37+j*height*(glass[3]+.08));g.lineTo(X(b+.008),center+height*.47+j*height*.09);g.lineTo(X(a+.004),center+height*.50);g.closePath();
        const grad=g.createLinearGradient(0,center-height/2,0,center+height/2);grad.addColorStop(0,'#708da5');grad.addColorStop(.4,'#263d50');grad.addColorStop(1,'#101b28');g.fillStyle=grad;g.fill();g.strokeStyle='#53616d';g.lineWidth=2.5;g.stroke();
      }
    }
    body.needsUpdate=true;
    if(hump){
      const {body:base,stripe,accent}=spec.livery;
      g=hump.image.getContext('2d');w=hump.image.width;h=hump.image.height;
      const hu=w/(2*Math.PI*R), hl=L*0.36, vp=h/hl;
      g.fillStyle=base;g.fillRect(0,0,w,h);
      g.strokeStyle='rgba(80,94,108,.14)';g.lineWidth=1.1;
      for(let i=1;i<9;i++){g.beginPath();g.moveTo(0,h*i/9);g.lineTo(w,h*i/9);g.stroke();}
      for(const q of [.10,.90]){g.beginPath();g.moveTo(w*q,0);g.lineTo(w*q,h);g.stroke();}
      // 치트라인 — 동체 스트라이프가 혹 옆면(u≈0.23·0.77)으로 매끈하게 이어집니다.
      for(const us of [.228,.772]){
        g.fillStyle=stripe;g.fillRect(us*w-.11*hu,h*.05,.22*hu,h*.90);
        g.fillStyle=accent;g.fillRect(us*w+.125*hu,h*.05,.055*hu,h*.90);
      }
      // 윗층(어퍼덱) 창문 줄
      const ww=Math.max(2,.30*hu), wh=Math.max(2,.26*vp), pitch=Math.max(3,.52*vp);
      for(const ux of [.165,.835]){
        for(let y=h*.115;y<h*.86;y+=pitch){
          rounded(g,ux*w-ww/2-1,y-wh/2-1,ww+2,wh+2,3);g.fillStyle='#aab4bf';g.fill();
          rounded(g,ux*w-ww/2,y-wh/2,ww,wh,ww*.28);
          const grd=g.createLinearGradient(ux*w-ww/2,0,ux*w+ww/2,0);grd.addColorStop(0,'#7893a9');grd.addColorStop(1,'#101d2a');g.fillStyle=grd;g.fill();
        }
      }
      // 어퍼덱 도어 2짝(좌·우 앞쪽)
      for(const dx of [.265,.735]){
        g.strokeStyle='#84909a';g.lineWidth=1.6;g.strokeRect(dx*w-0.55*hu,h*.085,1.1*hu,h*.085);
      }
      // 혹 앞쪽 6분할 조종실 앞유리 (u=0이 윗면 중앙)
      const gy0=h*.016,gy1=h*.082,spread=.158;
      for(let j=0;j<6;j++){
        const ua=-spread+2*spread*j/6+.004, ub=-spread+2*spread*(j+1)/6-.004;
        for(const off of [0,w,-w]){
          const x0=ua*w+off,x1=ub*w+off;if(x1<-4||x0>w+4)continue;
          g.beginPath();g.moveTo(x0+1.5,gy0);g.lineTo(x1-1.5,gy0);g.lineTo(x1,gy1-2);g.lineTo(x1-1.5,gy1);g.lineTo(x0+1.5,gy1);g.lineTo(x0,gy1-2);g.closePath();
          const grd=g.createLinearGradient(0,gy0,0,gy1);grd.addColorStop(0,'#708da5');grd.addColorStop(.42,'#263d50');grd.addColorStop(1,'#101b28');g.fillStyle=grd;g.fill();g.strokeStyle='#53616d';g.lineWidth=1.6;g.stroke();
        }
      }
      hump.needsUpdate=true;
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

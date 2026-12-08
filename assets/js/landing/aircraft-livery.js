/* Exterior paint only. Each aircraft owns its canvas textures; no shared mutable cache.
   Future UI can pass decoded HTMLImageElement/ImageBitmap/canvas as bodyLogo/tailLogo.
   Do not pass URLs here; loading and validation belong to the future customization UI. */
import * as THREE from './vendor/three.module.min.js';
const details = {
  a220:{doors:[.16,.60,.84],reg:'HL2203',title:'GEMU AIR',name:'A220',pitch:.53},
  b737:{doors:[.15,.57,.82],reg:'HL7378',title:'GEMU AIR',name:'737',pitch:.52},
  a320:{doors:[.14,.56,.83],reg:'HL3201',title:'GEMU AIR',name:'A320',pitch:.54},
  b787:{doors:[.12,.34,.62,.86],reg:'HL8087',title:'GEMU AIR',name:'787',pitch:.56},
  b777:{doors:[.11,.30,.52,.72,.88],reg:'HL7773',title:'GEMU 777',name:'777',pitch:.55}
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
      const ww=(spec.id==='b787'?.39:.32)*u,hh=.27*v;
      for(let m=spec.noseLen+1.0;m<L-spec.tailLen-.65;m+=d.pitch){if(!d.doors.some(a=>Math.abs(m-a*L)<.82))window(x,m*v,ww,hh);}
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
    const glass=high?({a220:[.74,.27,.056,.10],b737:[.75,.28,.057,.22],a320:[.72,.27,.060,.04],b787:[.81,.32,.065,.08],b777:[.76,.29,.058,.16]}[spec.id]||[.72,.30,.057,.12]):[.72,.30,.057,.12];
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
    g=tail.image.getContext('2d');w=512;h=512;g.fillStyle=stripe;g.fillRect(0,0,w,h);
    g.fillStyle=accent;g.beginPath();g.moveTo(0,h*.82);g.bezierCurveTo(w*.4,h*.7,w*.5,h*.36,w,0);g.lineTo(w,h*.24);g.bezierCurveTo(w*.5,h*.66,w*.5,h*.89,0,h*.96);g.fill();
    if(!logo(g,config.tailLogo,w*.48,h*.46,w*.65,h*.46))label(g,d.name,w*.48,h*.46,72,'#fff');tail.needsUpdate=true;
    g=wing.image.getContext('2d');g.fillStyle='#d8dde2';g.fillRect(0,0,512,512);g.fillStyle='#b7c0c8';g.fillRect(0,0,23,512);
    g.strokeStyle='rgba(74,87,99,.23)';g.lineWidth=1.5;for(const x of [90,340,420]){g.beginPath();g.moveTo(x,0);g.lineTo(x,512);g.stroke();}for(let y=75;y<512;y+=90){g.beginPath();g.moveTo(23,y);g.lineTo(512,y);g.stroke();}wing.needsUpdate=true;
    g=engine.image.getContext('2d');g.fillStyle=base;g.fillRect(0,0,512,512);g.fillStyle='#c7cfd5';g.fillRect(0,0,512,25);g.fillStyle='#707e89';g.fillRect(0,470,512,42);g.strokeStyle='rgba(65,80,92,.22)';g.strokeRect(0,180,512,2);g.strokeRect(0,355,512,2);engine.needsUpdate=true;
  };
  draw();
  return {body,tail,wing,engine,getOptions(){return {...config};},update(options={}){config={...config,...options};draw();},dispose(){for(const t of [body,tail,wing,engine])t.dispose();}};
}

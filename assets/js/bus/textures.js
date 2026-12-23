import * as T from '../landing/vendor/three.module.min.js';

/* ==========================================================================
   절차적 고해상도 텍스처 라이브러리
   — 건물 외벽(벽돌/타일/패널/커튼월), 상점 유리 너머 실내, 어닝, 간판,
     노면/보도, 버스 내장재까지 캔버스로 그려 한 번만 만들어 재사용한다.
   ========================================================================== */
const cache=new Map();
const KFONT='"Noto Sans KR","Noto Sans CJK KR","Malgun Gothic",system-ui,sans-serif';

export function makeCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function tex(key,w,h,draw,{rx=1,ry=1,aniso=8,clamp=false}={}){
  if(cache.has(key))return cache.get(key);
  const c=makeCanvas(w,h);draw(c.getContext('2d'),w,h);
  const t=new T.CanvasTexture(c);
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=aniso;
  t.wrapS=t.wrapT=clamp?T.ClampToEdgeWrapping:T.RepeatWrapping;
  t.repeat.set(rx,ry);t.needsUpdate=true;cache.set(key,t);return t;
}
export function texFromCanvas(c,{rx=1,ry=1,aniso=8,clamp=false}={}){
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=aniso;
  t.wrapS=t.wrapT=clamp?T.ClampToEdgeWrapping:T.RepeatWrapping;t.repeat.set(rx,ry);return t;
}
let seed=97531;
export const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const pick=a=>a[Math.floor(rnd()*a.length)];
const shade=(hex,f)=>{const n=parseInt(hex.slice(1),16),r=Math.min(255,Math.max(0,((n>>16)&255)*f)),g=Math.min(255,Math.max(0,((n>>8)&255)*f)),b=Math.min(255,Math.max(0,(n&255)*f));return `rgb(${r|0},${g|0},${b|0})`;};

/* ---------------------------------------------------------------- 노면 */
export function asphalt(){return tex('asphalt',512,512,(a,w,h)=>{
  a.fillStyle='#4b5054';a.fillRect(0,0,w,h);
  for(let i=0;i<26000;i++){const v=90+rnd()*80;a.fillStyle=`rgba(${v},${v+2},${v+3},${.06+rnd()*.16})`;a.fillRect(rnd()*w,rnd()*h,1+rnd()*2.2,1+rnd()*2.2);}
  for(let i=0;i<70;i++){a.strokeStyle=`rgba(28,30,32,${.05+rnd()*.12})`;a.lineWidth=.6+rnd()*1.6;a.beginPath();let x=rnd()*w,y=rnd()*h;a.moveTo(x,y);for(let k=0;k<7;k++){x+=(rnd()-.5)*26;y+=(rnd()-.5)*26;a.lineTo(x,y);}a.stroke();}
  // 타이어 자국(진행방향으로 옅게)
  for(const x of [w*.30,w*.70]){const g=a.createLinearGradient(x-26,0,x+26,0);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.5,'rgba(18,20,22,.13)');g.addColorStop(1,'rgba(0,0,0,0)');a.fillStyle=g;a.fillRect(x-26,0,52,h);}
  // 패치 자국
  a.fillStyle='rgba(34,37,39,.25)';a.fillRect(40,300,120,70);a.fillStyle='rgb(69,74,77)';a.fillRect(44,304,112,62);
}, {rx:1,ry:1,aniso:16});}
export function sidewalk(){return tex('sidewalk',512,512,(a,w,h)=>{
  a.fillStyle='#9b9c96';a.fillRect(0,0,w,h);
  const n=8,s=w/n;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const v=.92+rnd()*.13;a.fillStyle=`rgb(${150*v|0},${151*v|0},${145*v|0})`;a.fillRect(i*s+2,j*s+2,s-4,s-4);
    a.fillStyle='rgba(255,255,255,.06)';a.fillRect(i*s+3,j*s+3,s-6,2);
    a.fillStyle='rgba(0,0,0,.05)';a.fillRect(i*s+3,j*s+s-5,s-6,2);
  }
  a.strokeStyle='rgba(70,72,68,.5)';a.lineWidth=2;for(let i=0;i<=n;i++){a.beginPath();a.moveTo(i*s,0);a.lineTo(i*s,h);a.moveTo(0,i*s);a.lineTo(w,i*s);a.stroke();}
  for(let i=0;i<500;i++){a.fillStyle=`rgba(60,62,58,${rnd()*.08})`;a.fillRect(rnd()*w,rnd()*h,2+rnd()*4,2+rnd()*4);}
},{rx:2,ry:2,aniso:8});}
export function tactile(){return tex('tactile',256,256,(a,w,h)=>{
  a.fillStyle='#d7a92c';a.fillRect(0,0,w,h);
  for(let y=12;y<h;y+=28)for(let x=12;x<w;x+=28){a.fillStyle='#e7bf47';a.beginPath();a.arc(x,y,7,0,7);a.fill();a.fillStyle='rgba(120,80,10,.35)';a.beginPath();a.arc(x+1.5,y+2,7,0,7);a.fill();}
},{rx:1,ry:4});}
export function roof(){return tex('roof',256,256,(a,w,h)=>{
  a.fillStyle='#6d7377';a.fillRect(0,0,w,h);
  for(let i=0;i<7000;i++){const v=90+rnd()*70;a.fillStyle=`rgba(${v},${v},${v},${.1+rnd()*.2})`;a.fillRect(rnd()*w,rnd()*h,1.5,1.5);}
  a.fillStyle='rgba(40,44,46,.18)';for(let i=0;i<9;i++)a.fillRect(rnd()*w,rnd()*h,20+rnd()*60,10+rnd()*30);
},{rx:3,ry:3});}
export function gravel(){return tex('gravel',256,256,(a,w,h)=>{
  a.fillStyle='#7f816f';a.fillRect(0,0,w,h);
  for(let i=0;i<9000;i++){const v=70+rnd()*90;a.fillStyle=`rgb(${v},${v},${v*.9})`;a.fillRect(rnd()*w,rnd()*h,1+rnd()*3,1+rnd()*3);}
},{rx:6,ry:6});}

/* ---------------------------------------------------------------- 건물 외벽 */
const BRICKS=[['#a9604a','#d8cbb8'],['#8e5443','#cfc3b2'],['#b57a5c','#e0d4c2'],['#7c5a4c','#c9c0b1']];
export function brick(i=0){const [base,mortar]=BRICKS[i%BRICKS.length];return tex('brick'+i,512,512,(a,w,h)=>{
  a.fillStyle=mortar;a.fillRect(0,0,w,h);
  const bh=26,bw=64;
  for(let row=0;row<h/bh;row++)for(let col=-1;col<w/bw+1;col++){
    const off=row%2?bw/2:0,x=col*bw+off,y=row*bh,v=.82+rnd()*.36;
    a.fillStyle=shade(base,v);a.fillRect(x+2,y+2,bw-4,bh-4);
    a.fillStyle='rgba(255,255,255,.10)';a.fillRect(x+3,y+3,bw-6,2);
    a.fillStyle='rgba(0,0,0,.16)';a.fillRect(x+3,y+bh-5,bw-6,2);
    if(rnd()<.18){a.fillStyle=`rgba(50,40,34,${.08+rnd()*.16})`;a.fillRect(x+4+rnd()*30,y+4+rnd()*12,10+rnd()*20,4+rnd()*10);}
  }
},{rx:2,ry:2,aniso:8});}
export function tileWall(base='#c9c0ae',grout='#a49c8d'){return tex('tile'+base,512,512,(a,w,h)=>{
  a.fillStyle=grout;a.fillRect(0,0,w,h);
  const n=16,s=w/n;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){const v=.9+rnd()*.16;a.fillStyle=shade(base,v);a.fillRect(i*s+1.5,j*s+1.5,s-3,s-3);a.fillStyle='rgba(255,255,255,.10)';a.fillRect(i*s+2,j*s+2,s-4,2);}
  for(let i=0;i<40;i++){a.fillStyle=`rgba(70,66,58,${rnd()*.10})`;a.fillRect(rnd()*w,rnd()*h,6+rnd()*40,4+rnd()*40);}
},{rx:3,ry:3});}
export function concretePanel(){return tex('panel',512,512,(a,w,h)=>{
  a.fillStyle='#b9bab3';a.fillRect(0,0,w,h);
  for(let i=0;i<9000;i++){const v=170+rnd()*45;a.fillStyle=`rgba(${v},${v},${v-4},${.08+rnd()*.14})`;a.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd()*2);}
  a.strokeStyle='rgba(90,90,86,.35)';a.lineWidth=3;
  for(const x of [0,w/2,w]){a.beginPath();a.moveTo(x,0);a.lineTo(x,h);a.stroke();}
  for(const y of [0,h/2,h]){a.beginPath();a.moveTo(0,y);a.lineTo(w,y);a.stroke();}
  for(let i=0;i<10;i++){const x=rnd()*w,y=rnd()*h;a.fillStyle=`rgba(70,72,68,${.05+rnd()*.08})`;a.fillRect(x,y,2,40+rnd()*120);}
  for(const [x,y] of [[18,18],[w-18,18],[18,h-18],[w-18,h-18]]){a.fillStyle='#8d8f88';a.beginPath();a.arc(x,y,4,0,7);a.fill();}
},{rx:2,ry:2});}
export function plaster(base='#d8d0be'){return tex('plaster'+base,512,512,(a,w,h)=>{
  a.fillStyle=base;a.fillRect(0,0,w,h);
  for(let i=0;i<16000;i++){const v=.94+rnd()*.12;a.fillStyle=`rgba(255,255,255,${rnd()*.05})`;a.fillRect(rnd()*w,rnd()*h,1.5,1.5);}
  for(let i=0;i<26;i++){a.strokeStyle=`rgba(112,104,88,${.05+rnd()*.10})`;a.lineWidth=.8+rnd();a.beginPath();let x=rnd()*w,y=rnd()*h;a.moveTo(x,y);for(let k=0;k<5;k++){x+=(rnd()-.5)*18;y+=rnd()*10;a.lineTo(x,y);}a.stroke();}
  a.fillStyle='rgba(90,86,74,.08)';a.fillRect(0,h-70,w,70);
},{rx:2,ry:2});}
export function curtainGlass(){return tex('curtain',512,512,(a,w,h)=>{
  a.fillStyle='#31424f';a.fillRect(0,0,w,h);
  const cols=6,rows=10,cw=w/cols,ch=h/rows;
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const x=i*cw+3,y=j*ch+3,g=a.createLinearGradient(x,y,x+cw,y+ch);
    const lit=rnd()<.22;
    g.addColorStop(0,lit?'#f4e2b0':'#93afc4');g.addColorStop(.45,lit?'#e8cd8f':'#5b7b95');g.addColorStop(1,lit?'#c9a866':'#2c4459');
    a.fillStyle=g;a.fillRect(x,y,cw-6,ch-6);
    a.fillStyle='rgba(255,255,255,.28)';a.fillRect(x,y,cw-6,2);
    if(lit){a.fillStyle='rgba(60,40,20,.35)';a.fillRect(x+4,y+ch-18,cw-14,8);}
    else if(rnd()<.25){a.fillStyle='rgba(20,30,38,.35)';a.fillRect(x+3,y+ch*.3,cw-12,ch*.4);}
  }
  a.fillStyle='#8f9ba3';for(let i=0;i<=cols;i++)a.fillRect(i*cw-1,0,3,h);for(let j=0;j<=rows;j++)a.fillRect(0,j*ch-1,w,3);
},{rx:1,ry:1});}
export function apartmentFacade(base='#cbc4b3'){return tex('apt'+base,512,512,(a,w,h)=>{
  a.fillStyle=base;a.fillRect(0,0,w,h);
  for(let i=0;i<9000;i++){a.fillStyle=`rgba(255,255,255,${rnd()*.05})`;a.fillRect(rnd()*w,rnd()*h,2,2);}
  const floors=7,fh=h/floors;
  for(let f=0;f<floors;f++){
    const y=f*fh;
    a.fillStyle='rgba(90,84,70,.20)';a.fillRect(0,y+fh-8,w,8);          // 층간 띠
    // 발코니 창
    a.fillStyle='#6d7f8d';a.fillRect(28,y+14,w*.52,fh-40);
    const g=a.createLinearGradient(0,y,0,y+fh);g.addColorStop(0,'#a9c4d4');g.addColorStop(.5,'#7192a5');g.addColorStop(1,'#3f5a6b');
    a.fillStyle=g;a.fillRect(32,y+18,w*.52-8,fh-48);
    a.fillStyle='#c9c2b1';a.fillRect(28+w*.52/2-4,y+14,8,fh-40);         // 창틀 기둥
    a.fillStyle='rgba(255,255,255,.30)';a.fillRect(32,y+18,w*.52-8,3);
    // 실내(커튼·가구) 실루엣
    if(rnd()<.6){a.fillStyle='rgba(30,40,48,.30)';a.fillRect(40+rnd()*60,y+fh-52,26+rnd()*30,26);}
    if(rnd()<.5){a.fillStyle='rgba(240,232,210,.25)';a.fillRect(36,y+20,12,fh-58);}
    // 에어컨 실외기
    a.fillStyle='#dad9d1';a.fillRect(w*.68,y+fh-52,42,30);a.strokeStyle='#9a9a92';a.lineWidth=2;a.strokeRect(w*.68,y+fh-52,42,30);a.beginPath();a.arc(w*.68+21,y+fh-37,11,0,7);a.stroke();
    // 창틀
    a.strokeStyle='#8d8b80';a.lineWidth=3;a.strokeRect(28,y+14,w*.52,fh-40);
  }
  a.fillStyle='rgba(80,76,64,.22)';a.fillRect(0,0,10,h);a.fillRect(w-10,0,10,h);
},{rx:1,ry:1});}
export function officeFacade(){return tex('office',512,512,(a,w,h)=>{
  a.fillStyle='#8e8f86';a.fillRect(0,0,w,h);
  const rows=6,cols=8,ch=h/rows,cw=w/cols;
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=i*cw,y=j*ch;
    a.fillStyle='#6a7076';a.fillRect(x+3,y+9,cw-6,ch-22);
    const g=a.createLinearGradient(x,y,x+cw,y+ch);g.addColorStop(0,'#b7cbd8');g.addColorStop(.6,'#6f8ea3');g.addColorStop(1,'#3d5568');
    a.fillStyle=g;a.fillRect(x+6,y+12,cw-12,ch-28);
    a.fillStyle='rgba(255,255,255,.32)';a.fillRect(x+6,y+12,cw-12,2);
    if(rnd()<.2){a.fillStyle='rgba(245,232,196,.55)';a.fillRect(x+6,y+12,cw-12,ch-28);}
    a.fillStyle='rgba(40,42,46,.35)';a.fillRect(x+3,y+ch-13,cw-6,4);
  }
  a.fillStyle='#7c7d75';for(let j=0;j<=rows;j++)a.fillRect(0,j*ch-2,w,4);
  for(let i=0;i<=cols;i++)a.fillRect(i*cw-1,0,3,h);
},{rx:1,ry:1});}

/* ---------------------------------------------------------------- 상점 유리 너머 실내 */
/* 햇살빨래방처럼 '유리창 너머 설비'가 보이는 상점 유리 텍스처.
   종류: laundromat / cafe / market / convenience / restaurant / bakery / hardware / pharmacy */
export function storefront(kind='laundromat'){
  return tex('store:'+kind,1024,512,(a,w,h)=>{
    // 실내 바탕(따뜻한 조명)
    const ink=a.createLinearGradient(0,0,0,h);ink.addColorStop(0,'#f3e9cf');ink.addColorStop(.55,'#e7d6b0');ink.addColorStop(1,'#b9a681');
    a.fillStyle=ink;a.fillRect(0,0,w,h);
    // 천장 조명
    a.fillStyle='#fff7dd';a.fillRect(0,0,w,18);
    for(let x=40;x<w;x+=150){const g=a.createRadialGradient(x,26,4,x,26,80);g.addColorStop(0,'rgba(255,248,220,.95)');g.addColorStop(1,'rgba(255,248,220,0)');a.fillStyle=g;a.fillRect(x-80,0,160,120);}
    // 바닥
    a.fillStyle='#8f8574';a.fillRect(0,h*.72,w,h*.28);
    a.strokeStyle='rgba(255,255,255,.10)';a.lineWidth=2;for(let x=0;x<w;x+=80){a.beginPath();a.moveTo(x,h*.72);a.lineTo(x-40,h);a.stroke();}
    a.fillStyle='rgba(60,50,36,.18)';a.fillRect(0,h*.72,w,6);
    if(kind==='laundromat'){
      // 세탁기 2열 — 유리문·원형 도어·세제통·버튼
      for(let row=0;row<2;row++)for(let i=0;i<6;i++){
        const x=40+i*158,y=h*.24+row*126,ww=120,hh=112;
        a.fillStyle='#e9eaec';a.fillRect(x,y,ww,hh);
        a.fillStyle=row? '#d6d9dc':'#f2f3f5';a.fillRect(x+4,y+4,ww-8,hh-8);
        a.fillStyle='#2a3138';a.fillRect(x+8,y+hh-26,ww-16,18);
        a.fillStyle='#8fe0ff';a.fillRect(x+12,y+hh-23,ww-40,12);
        a.fillStyle='#c9ced3';a.beginPath();a.arc(x+ww/2,y+hh*.44,34,0,7);a.fill();
        a.fillStyle='#25313b';a.beginPath();a.arc(x+ww/2,y+hh*.44,26,0,7);a.fill();
        const g=a.createRadialGradient(x+ww/2-8,y+hh*.4,3,x+ww/2,y+hh*.46,28);g.addColorStop(0,'#bfe6f5');g.addColorStop(.55,'#6f9aae');g.addColorStop(1,'#1c2a33');a.fillStyle=g;a.beginPath();a.arc(x+ww/2,y+hh*.44,24,0,7);a.fill();
        a.fillStyle='rgba(255,255,255,.5)';a.beginPath();a.ellipse(x+ww/2-10,y+hh*.38,9,5,-.5,0,7);a.fill();
        a.fillStyle='#4a545c';a.fillRect(x+ww/2-34,y+hh*.80,68,4);
      }
      // 접이식 의자·세제 자판기
      a.fillStyle='#3d6fb0';a.fillRect(w-120,h*.55,70,14);a.fillStyle='#2f5588';a.fillRect(w-116,h*.58,6,64);a.fillRect(w-66,h*.58,6,64);
      a.fillStyle='#d24a44';a.fillRect(14,h*.52,64,120);a.fillStyle='#f2c14a';a.fillRect(22,h*.55,48,32);
    }else if(kind==='cafe'){
      a.fillStyle='#5b3f2f';a.fillRect(0,h*.46,w,14);                 // 카운터 상판
      a.fillStyle='#3f2c20';a.fillRect(0,h*.5,w,h*.22);
      for(let i=0;i<9;i++){a.fillStyle='#2a1d15';a.fillRect(30+i*120,h*.45,54,44);}  // 바리스타 장비
      for(let i=0;i<4;i++){const x=120+i*230;a.fillStyle='#8a6a4a';a.fillRect(x,h*.63,70,10);a.fillRect(x+8,h*.63,6,46);a.fillRect(x+56,h*.63,6,46);a.fillStyle='#e8dcc4';a.beginPath();a.arc(x+22,h*.60,9,0,7);a.fill();a.beginPath();a.arc(x+46,h*.60,9,0,7);a.fill();}
      a.fillStyle='rgba(30,18,10,.55)';a.fillRect(0,0,w,54);          // 상단 사인
      a.fillStyle='#f3d9a0';a.font=`bold 34px ${KFONT}`;a.textAlign='center';a.fillText('COFFEE  ·  ROASTERY',w/2,38);
      for(let x=90;x<w;x+=210){a.strokeStyle='#2a1d15';a.lineWidth=4;a.beginPath();a.moveTo(x,0);a.lineTo(x,72);a.stroke();a.fillStyle='#f0d59a';a.beginPath();a.arc(x,80,15,0,7);a.fill();}
    }else if(kind==='market'){
      for(let row=0;row<3;row++){
        const y=h*.30+row*100;a.fillStyle='#c9cdc7';a.fillRect(0,y+52,w,10);a.fillStyle='#8c9490';a.fillRect(0,y+62,w,6);
        for(let i=0;i<18;i++){const x=12+i*56;const col=pick(['#d94f3d','#e79a2c','#5aa04a','#e2c94a','#8a5bb5','#d9d3c4']);a.fillStyle=col;a.beginPath();a.arc(x+18,y+34,15,0,7);a.fill();a.fillStyle='rgba(255,255,255,.28)';a.beginPath();a.arc(x+13,y+29,5,0,7);a.fill();}
      }
      a.fillStyle='#2f4b3a';a.fillRect(0,0,w,40);a.fillStyle='#f4e7b5';a.font=`bold 28px ${KFONT}`;a.textAlign='center';a.fillText('싱싱  청과  ·  야채',w/2,29);
    }else if(kind==='convenience'){
      for(let row=0;row<4;row++){const y=60+row*100;
        a.fillStyle='#e7e9e6';a.fillRect(20,y,w-40,72);
        for(let i=0;i<22;i++){a.fillStyle=pick(['#d94b45','#3f7fd0','#e6b23c','#4fa25d','#8a63b8','#e9eef2']);a.fillRect(28+i*44,y+8,34,52);}
        a.fillStyle='rgba(0,0,0,.10)';a.fillRect(20,y+66,w-40,6);
      }
      a.fillStyle='#1f8a5b';a.fillRect(0,0,w,40);a.fillStyle='#fff';a.font=`bold 30px ${KFONT}`;a.textAlign='center';a.fillText('24시  편의점',w/2,29);
    }else if(kind==='restaurant'){
      for(let i=0;i<4;i++){const x=90+i*240;a.fillStyle='#6b4b32';a.fillRect(x,h*.64,96,12);a.fillRect(x+10,h*.66,8,60);a.fillRect(x+78,h*.66,8,60);a.fillStyle='#d9c9a8';a.beginPath();a.arc(x+26,h*.62,14,0,7);a.fill();a.beginPath();a.arc(x+62,h*.62,14,0,7);a.fill();}
      a.fillStyle='#7c3a2c';a.fillRect(0,0,w,60);a.fillStyle='#f6dfae';a.font=`bold 34px ${KFONT}`;a.textAlign='center';a.fillText('할머니  손맛  국밥',w/2,42);
      for(let x=120;x<w;x+=280){a.fillStyle='rgba(255,210,140,.8)';a.beginPath();a.arc(x,90,12,0,7);a.fill();}
    }else if(kind==='bakery'){
      for(let row=0;row<3;row++){const y=h*.34+row*96;a.fillStyle='#8a5e3c';a.fillRect(0,y+56,w,12);
        for(let i=0;i<16;i++){a.fillStyle=pick(['#d9a356','#c2823c','#e7bf7c','#a9682f']);a.beginPath();a.ellipse(30+i*62,y+38,22,14,0,0,7);a.fill();a.fillStyle='rgba(255,255,255,.25)';a.beginPath();a.ellipse(24+i*62,y+32,8,4,0,0,7);a.fill();}}
      a.fillStyle='#4a2f1e';a.fillRect(0,0,w,44);a.fillStyle='#f7e2b0';a.font=`bold 30px ${KFONT}`;a.textAlign='center';a.fillText('방금 구운 빵  ·  BAKERY',w/2,32);
    }else if(kind==='hardware'){
      for(let row=0;row<4;row++){const y=60+row*104;a.fillStyle='#7a7f7c';a.fillRect(0,y+72,w,8);for(let i=0;i<20;i++){a.fillStyle=pick(['#b5513f','#3f6fa8','#6b6f72','#c9a23c']);a.fillRect(20+i*48,y+22,34,52);a.fillStyle='rgba(0,0,0,.2)';a.fillRect(20+i*48,y+22,34,8);}}
      a.fillStyle='#3a3f42';a.fillRect(0,0,w,42);a.fillStyle='#f0d27a';a.font=`bold 28px ${KFONT}`;a.textAlign='center';a.fillText('철물  ·  공구  ·  열쇠',w/2,30);
    }else{ // pharmacy
      for(let row=0;row<3;row++){const y=70+row*110;for(let i=0;i<14;i++){a.fillStyle='#eef1f0';a.fillRect(20+i*70,y,58,86);a.fillStyle=pick(['#3f8f6a','#3f6fa8','#c04a4a']);a.fillRect(26+i*70,y+8,46,20);a.fillStyle='#c9d2cf';a.fillRect(26+i*70,y+34,46,40);}}
      a.fillStyle='#2f7a5c';a.fillRect(0,0,w,46);a.fillStyle='#eaf7ef';a.font=`bold 30px ${KFONT}`;a.textAlign='center';a.fillText('약국  PHARMACY',w/2,32);
    }
    // 유리 반사(대각선 광택) + 창틀 + 하단 광고띠
    const gl=a.createLinearGradient(0,0,w,h*.9);gl.addColorStop(0,'rgba(255,255,255,.34)');gl.addColorStop(.22,'rgba(255,255,255,.10)');gl.addColorStop(.4,'rgba(255,255,255,0)');gl.addColorStop(.78,'rgba(180,215,235,.16)');gl.addColorStop(1,'rgba(255,255,255,.05)');
    a.fillStyle=gl;a.fillRect(0,0,w,h);
    a.strokeStyle='#2f3a43';a.lineWidth=10;a.strokeRect(0,0,w,h);
    for(let x=w/3;x<w;x+=w/3){a.fillStyle='#37424b';a.fillRect(x-5,0,10,h);}
    a.fillStyle='#37424b';a.fillRect(0,h*.14,w,8);
    a.fillStyle='rgba(20,24,28,.55)';a.fillRect(0,h-42,w,42);
    a.fillStyle='#f2f4f6';a.font=`bold 20px ${KFONT}`;a.textAlign='center';a.fillText(kind==='laundromat'?'셀프빨래  ·  24시간  ·  건조 무료':kind==='cafe'?'OPEN 07:00 - 22:00':kind==='market'?'매일 새벽 4시 경매':'영업중  OPEN',w/2,h-14);
  },{aniso:8});}

/* ---------------------------------------------------------------- 어닝·간판·표지 */
export function awning(c1='#c8403a',c2='#f3ede0'){return tex('awn'+c1+c2,512,128,(a,w,h)=>{
  for(let x=0;x<w;x+=64){a.fillStyle=(x/64)%2?c2:c1;a.fillRect(x,0,64,h);}
  const g=a.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,255,255,.22)');g.addColorStop(.6,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.25)');a.fillStyle=g;a.fillRect(0,0,w,h);
  a.strokeStyle='rgba(0,0,0,.18)';a.lineWidth=2;for(let x=0;x<w;x+=64){a.beginPath();a.moveTo(x,0);a.lineTo(x,h);a.stroke();}
},{rx:1,ry:1});}
export function signBoard(text,bg='#1d2a37',fg='#ffe9a8',{sub='',w=1024,h=192,glow=false,border=true}={}){
  return tex('sign:'+text+bg+fg+sub, w,h,(a,W,H)=>{
    a.fillStyle=bg;a.fillRect(0,0,W,H);
    if(glow){const g=a.createRadialGradient(W/2,H/2,10,W/2,H/2,W*.6);g.addColorStop(0,'rgba(255,240,190,.20)');g.addColorStop(1,'rgba(0,0,0,0)');a.fillStyle=g;a.fillRect(0,0,W,H);}
    if(border){a.strokeStyle='rgba(255,255,255,.22)';a.lineWidth=8;a.strokeRect(6,6,W-12,H-12);}
    a.fillStyle=fg;a.font=`bold ${Math.floor(H*(sub?.44:.52))}px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';
    a.fillText(text,W/2,H*(sub?.42:.52),W*.9);
    if(sub){a.fillStyle='rgba(255,255,255,.7)';a.font=`bold ${Math.floor(H*.17)}px ${KFONT}`;a.fillText(sub,W/2,H*.78,W*.85);}
  },{aniso:8});}
export function ledSign(text,color='#ff6a3d'){return tex('led:'+text+color,512,128,(a,w,h)=>{
  a.fillStyle='#0a0d12';a.fillRect(0,0,w,h);
  a.fillStyle=color;a.font=`bold 62px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';a.shadowColor=color;a.shadowBlur=18;a.fillText(text,w/2,h/2,w*.92);
  a.shadowBlur=0;a.globalCompositeOperation='lighter';for(let i=0;i<400;i++){a.fillStyle='rgba(255,255,255,.06)';a.fillRect(rnd()*w,rnd()*h,2,2);}
},{aniso:4});}
export function destLed(no,name,color='#ffb43a',sub=''){
  return tex('dest2:'+no+name+color+sub,1024,192,(a,w,h)=>{
    a.fillStyle='#07090c';a.fillRect(0,0,w,h);
    const g=a.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(30,40,52,.55)');g.addColorStop(.5,'rgba(8,10,14,0)');g.addColorStop(1,'rgba(0,0,0,.45)');a.fillStyle=g;a.fillRect(0,0,w,h);
    // LED dot matrix: draw glyphs on offscreen, then sample to dots
    const off=makeCanvas(w,h),o=off.getContext('2d',{willReadFrequently:true});
    o.textBaseline='middle';
    const numW=Math.min(360,w*(String(no).length>4?.42:.32));
    o.textAlign='center';o.fillStyle=color;o.font=`900 ${Math.floor(h*.72)}px ${KFONT}`;
    o.shadowColor=color;o.shadowBlur=14;o.fillText(String(no),numW/2+14,h*.52);
    o.shadowBlur=0;
    // divider
    o.fillStyle='rgba(255,220,140,.55)';o.fillRect(numW+8,h*.16,4,h*.68);
    o.textAlign='left';o.fillStyle='#ffe9a8';o.font=`800 ${Math.floor(h*.44)}px ${KFONT}`;
    o.fillText(name,numW+28,h*(sub?.40:.52),w-numW-60);
    if(sub){o.fillStyle='#bfe6ff';o.font=`700 ${Math.floor(h*.22)}px ${KFONT}`;o.fillText(sub,numW+30,h*.80,w-numW-70);}
    const step=4,img=o.getImageData(0,0,w,h).data;
    for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
      const ix=(y*w+x)*4,al=img[ix+3];
      if(al>40){a.fillStyle=`rgba(${img[ix]},${img[ix+1]},${img[ix+2]},${Math.min(1,al/200)})`;a.beginPath();a.arc(x+step/2,y+step/2,1.55,0,7);a.fill();}
      else{a.fillStyle='rgba(255,255,255,.028)';a.fillRect(x+1,y+1,1,1);}
    }
    a.strokeStyle='rgba(120,140,160,.55)';a.lineWidth=6;a.strokeRect(3,3,w-6,h-6);
    a.fillStyle='rgba(255,255,255,.05)';a.fillRect(8,8,w-16,3);
  },{clamp:true,aniso:4});}

/* ---------------------------------------------------------------- 버스 내장재 */
export function seatFabric(base=0x33496b){const c='#'+base.toString(16).padStart(6,'0');return tex('seat'+base,256,256,(a,w,h)=>{
  a.fillStyle=c;a.fillRect(0,0,w,h);
  for(let i=0;i<6000;i++){a.fillStyle=`rgba(255,255,255,${rnd()*.05})`;a.fillRect(rnd()*w,rnd()*h,1.5,1.5);}
  a.strokeStyle='rgba(255,255,255,.16)';a.lineWidth=2;a.setLineDash([7,6]);
  for(let x=24;x<w;x+=48){a.beginPath();a.moveTo(x,10);a.lineTo(x,h-10);a.stroke();}
  a.setLineDash([]);a.strokeStyle='rgba(0,0,0,.22)';a.lineWidth=4;a.strokeRect(4,4,w-8,h-8);
},{rx:1,ry:1,clamp:true});}
export function floorGrip(){return tex('floorgrip',256,256,(a,w,h)=>{
  a.fillStyle='#5a6269';a.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=32)for(let x=0;x<w;x+=32){
    a.fillStyle='rgba(255,255,255,.10)';a.fillRect(x+4,y+6,24,7);
    a.fillStyle='rgba(0,0,0,.22)';a.fillRect(x+4,y+13,24,4);
    a.fillStyle='rgba(210,215,220,.35)';a.fillRect(x+6,y+20,20,2);
  }
  for(let i=0;i<2500;i++){a.fillStyle=`rgba(255,255,255,${rnd()*.06})`;a.fillRect(rnd()*w,rnd()*h,1.5,1.5);}
},{rx:2,ry:8});}
export function busPanel(base=0xf0f1ed){const c='#'+base.toString(16).padStart(6,'0');return tex('buspanel'+base,256,256,(a,w,h)=>{
  a.fillStyle=c;a.fillRect(0,0,w,h);
  a.strokeStyle='rgba(0,0,0,.10)';a.lineWidth=3;
  for(const y of [46,128,210]){a.beginPath();a.moveTo(0,y);a.lineTo(w,y);a.stroke();}
  a.fillStyle='rgba(0,0,0,.05)';for(let y=0;y<h;y+=42)a.fillRect(0,y,w,2);
  for(let i=0;i<1200;i++){a.fillStyle=`rgba(255,255,255,${rnd()*.06})`;a.fillRect(rnd()*w,rnd()*h,2,2);}
},{rx:4,ry:2});}
export function glassPane(){return tex('glasspane',256,256,(a,w,h)=>{
  const g=a.createLinearGradient(0,0,w,h);g.addColorStop(0,'#cfe6f2');g.addColorStop(.4,'#8fb4c8');g.addColorStop(.7,'#5b7f95');g.addColorStop(1,'#39546a');a.fillStyle=g;a.fillRect(0,0,w,h);
  a.fillStyle='rgba(255,255,255,.35)';a.beginPath();a.moveTo(0,80);a.lineTo(w,0);a.lineTo(w,40);a.lineTo(0,130);a.fill();
  a.fillStyle='rgba(255,255,255,.12)';a.beginPath();a.moveTo(0,180);a.lineTo(w,90);a.lineTo(w,120);a.lineTo(0,210);a.fill();
},{clamp:true});}
export function stoneLedge(){return tex('ledge',256,128,(a,w,h)=>{
  a.fillStyle='#c7c2b4';a.fillRect(0,0,w,h);
  for(let i=0;i<2600;i++){a.fillStyle=`rgba(${120+rnd()*90|0},${118+rnd()*88|0},${110+rnd()*80|0},.15)`;a.fillRect(rnd()*w,rnd()*h,1.5,1.5);}
  a.fillStyle='rgba(255,255,255,.16)';a.fillRect(0,0,w,10);a.fillStyle='rgba(0,0,0,.18)';a.fillRect(0,h-12,w,12);
},{rx:2,ry:1});}
export function subwayTile(){return tex('subwaytile',256,256,(a,w,h)=>{
  a.fillStyle='#dfe6e2';a.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=32)for(let x=0;x<w;x+=64){a.fillStyle='rgba(180,190,186,.55)';a.fillRect(x+(y/32%2?32:0),y,60,28);a.fillStyle='rgba(255,255,255,.45)';a.fillRect(x+(y/32%2?32:0)+2,y+2,54,4);}
  a.strokeStyle='rgba(120,130,126,.5)';a.lineWidth=2;for(let y=0;y<=h;y+=32){a.beginPath();a.moveTo(0,y);a.lineTo(w,y);a.stroke();}
},{rx:3,ry:2});}
export function hazardStripe(){return tex('hazard',128,128,(a,w,h)=>{
  a.fillStyle='#e8b422';a.fillRect(0,0,w,h);a.fillStyle='#20242a';
  for(let i=-h;i<w;i+=40){a.beginPath();a.moveTo(i,0);a.lineTo(i+20,0);a.lineTo(i+20+h,h);a.lineTo(i+h,h);a.closePath();a.fill();}
},{rx:2,ry:1});}
export function neonFrame(color='#ff4d9d'){return tex('neon'+color,256,128,(a,w,h)=>{
  a.fillStyle='#0b0e14';a.fillRect(0,0,w,h);
  a.strokeStyle=color;a.lineWidth=6;a.shadowColor=color;a.shadowBlur=16;a.strokeRect(14,14,w-28,h-28);
  a.fillStyle=color;a.font=`bold 40px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';a.fillText('OPEN',w/2,h/2);
},{clamp:true});}

/* ==========================================================================
   버스 외장·도장·에디션 텍스처 (2026-12-22 HQ)
   ========================================================================== */
const hexc=n=>'#'+n.toString(16).padStart(6,'0');

/* 측면 도색 데칼 — 앞→뒤 레이아웃. flip=true 이면 좌측면(뒤→앞)용.
   사양: {type,color,stripe,no,name,model,front,back,L,flip,doorZs,express} */
export function busSideArt(o){
  const key='sideart:'+[o.type,o.color,o.stripe,o.no,o.name,o.model,o.flip?1:0,o.L,o.wheelR,o.floor].join('|');
  return tex(key,2048,384,(a,w,h)=>{
    const {front,back,L,flip}=o;const px=z=>{const t=(flip?(z-back):(front-z))/L;return Math.max(0,Math.min(1,t))*w;};
    const yb=h; // bottom of lower body = canvas bottom
    const bodyC=hexc(o.color);
    const stripeC=o.stripe||'#ffffff';
    // helper: band polygon between z0..z1 with top/bottom function
    const band=(z0,z1,ytop,ybot,col)=>{a.fillStyle=col;a.beginPath();a.moveTo(px(z0),ytop);a.lineTo(px(z1),ytop);a.lineTo(px(z1),ybot);a.lineTo(px(z0),ybot);a.closePath();a.fill();};
    // panel seam lines
    a.strokeStyle='rgba(0,0,0,.22)';a.lineWidth=3;
    for(let z=back+.9;z<front-.6;z+=1.32){if((o.doorZs||[]).some(dz=>Math.abs(z-dz)<.72))continue;a.beginPath();a.moveTo(px(z),30);a.lineTo(px(z),h-6);a.stroke();}
    a.strokeStyle='rgba(255,255,255,.16)';a.lineWidth=2;
    for(let z=back+.9;z<front-.6;z+=1.32){if((o.doorZs||[]).some(dz=>Math.abs(z-dz)<.72))continue;a.beginPath();a.moveTo(px(z)+3,30);a.lineTo(px(z)+3,h-6);a.stroke();}
    if(o.express){
      // 유니버스: 골드 더블 핀스트라이프 + 하부 대형 수하물칸 도어
      band(back+.2,front-.2,h*.40,h*.40+9,stripeC);
      band(back+.2,front-.2,h*.40+16,h*.40+21,'rgba(255,255,255,.55)');
      const lug=[[back+.5,back+3.6],[back+3.95,back+7.05],[back+7.4,front-1.4]];
      lug.forEach(([z0,z1],i)=>{
        const x0=px(z0),x1=px(z1),xa=Math.min(x0,x1),xb=Math.max(x0,x1);
        a.strokeStyle='rgba(8,10,14,.65)';a.lineWidth=5;a.beginPath();a.roundRect(xa+10,h*.52,Math.max(20,xb-xa-20),h*.40,18);a.stroke();
        a.fillStyle='rgba(255,255,255,.06)';a.fillRect(xa+14,h*.55,Math.max(10,xb-xa-28),6);
        const hx=(xa+xb)/2;const hy=h*.62;
        a.fillStyle='#c8d0d6';a.beginPath();a.roundRect(hx-34,hy-8,68,16,8);a.fill();
        a.fillStyle='#5c666e';a.fillRect(hx-22,hy-3,44,4);
      });
      // 모델 배지
      a.fillStyle='#d8b45a';a.font=`italic 900 40px ${KFONT}`;a.textAlign='left';a.fillText('UNIVERSE',px(front-.4)+12,h*.30);
      a.fillStyle='rgba(255,255,255,.85)';a.font=`800 26px ${KFONT}`;a.fillText('EXPRESS  우등고속',px(front-.4)+14,h*.30+42);
    }else if(o.type==='low'){
      // 일렉시티: 블루 간선 — 화이트·스카이블루 스우시 + ELECTRIC 배지
      a.fillStyle='rgba(255,255,255,.92)';a.beginPath();
      a.moveTo(px(back+.1),h*.42);a.quadraticCurveTo(px((front+back)/2),h*.18,px(front-.4),h*.36);
      a.lineTo(px(front-.4),h*.52);a.quadraticCurveTo(px((front+back)/2),h*.34,px(back+.1),h*.58);a.closePath();a.fill();
      a.fillStyle='#8fd2ff';a.beginPath();
      a.moveTo(px(back+.1),h*.62);a.quadraticCurveTo(px((front+back)/2),h*.40,px(front-.4),h*.58);
      a.lineTo(px(front-.4),h*.66);a.quadraticCurveTo(px((front+back)/2),h*.48,px(back+.1),h*.70);a.closePath();a.fill();
      a.fillStyle='#eaf6ff';a.font=`italic 900 34px ${KFONT}`;a.textAlign='right';a.fillText('ELEC CITY',px(back+.6),h*.34);
      a.fillStyle='#bfe6ff';a.font=`700 22px ${KFONT}`;a.fillText('ELECTRIC · ZERO EMISSION',px(back+.6),h*.34+30);
    }else if(o.type==='mid'){
      // 뉴 슈퍼 에어로시티: 그린 지선 — 화이트 웨이브 밴드
      a.fillStyle='rgba(255,255,255,.94)';a.beginPath();
      a.moveTo(px(back+.1),h*.50);a.bezierCurveTo(px(back+L*.3),h*.34,px(back+L*.55),h*.62,px(front-.3),h*.44);
      a.lineTo(px(front-.3),h*.62);a.bezierCurveTo(px(back+L*.55),h*.80,px(back+L*.3),h*.52,px(back+.1),h*.68);a.closePath();a.fill();
      a.fillStyle='#e8f5ee';a.font=`italic 900 30px ${KFONT}`;a.textAlign='right';a.fillText('NEW SUPER AERO CITY',px(back+.5),h*.34);
      a.fillStyle='rgba(255,255,255,.8)';a.font=`700 20px ${KFONT}`;a.fillText('CNG · 저공해',px(back+.5),h*.34+28);
    }else{
      // 카운티: 마을버스 — 그린·옐로우 라인
      band(back+.1,front-.2,h*.48,h*.48+12,'rgba(255,255,255,.92)');
      band(back+.1,front-.2,h*.48+18,h*.48+26,'#ffd75a');
      a.fillStyle='#fff';a.font=`italic 900 30px ${KFONT}`;a.textAlign='right';a.fillText('COUNTY',px(back+.4),h*.34);
    }
    // 대형 노선번호 (앞문 뒤쪽 하부)
    const numZ=o.type==='express'?front-2.2:front-o.front-0.3; // back from front door? place mid-front lower
    const nzc=o.type==='express'?front-3.3:(o.doorZs&&o.doorZs[0]!==undefined?o.doorZs[0]-1.25:front-2.6);
    a.save();a.fillStyle='rgba(10,16,24,.55)';a.beginPath();a.roundRect(px(nzc)-(o.flip?-1:1)*62-62,h*.56,124,86,14);a.fill();a.restore();
    a.fillStyle='#ffffff';a.font=`900 72px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';a.fillText(String(o.no),px(nzc),h*.56+42,116);
    a.fillStyle='rgba(255,255,255,.9)';a.font=`800 18px ${KFONT}`;a.fillText(o.name,px(nzc),h*.56+100,150);
    a.textBaseline='alphabetic';
    // 하단 스커트 리벳·패널 음영
    a.fillStyle='rgba(0,0,0,.22)';a.fillRect(0,h-14,w,14);
    for(let x=10;x<w;x+=22){a.fillStyle='rgba(255,255,255,.25)';a.beginPath();a.arc(x,h-24,2,0,7);a.fill();}
    // 충전구/주유구 도어
    const fz=back+1.05;const fx=px(fz);a.strokeStyle='rgba(0,0,0,.4)';a.lineWidth=4;a.beginPath();a.roundRect(fx-26,h*.70,52,62,8);a.stroke();
    a.fillStyle='rgba(0,0,0,.25)';a.beginPath();a.arc(fx,h*.70+22,6,0,7);a.fill();
    // 먼지·오염 살짝
    const gr=a.createLinearGradient(0,h*.78,0,h);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(20,22,26,.32)');a.fillStyle=gr;a.fillRect(0,h*.78,w,h*.22);
    // Match shell cuts, so printed paint never crosses an open door or tire.
    if(o.axles&&o.bandH){
      const py=y=>h*(1-(y-o.bandBottom)/o.bandH);
      a.save();a.globalCompositeOperation='destination-out';a.fillStyle='#000';
      for(const z of o.axles){
        const rx=o.wheelR/L*w,ry=o.wheelR/o.bandH*h,x=px(z),y=py(o.wheelY);
        a.beginPath();a.ellipse(x,y,rx,ry,0,Math.PI,2*Math.PI);a.lineTo(x+rx,h+2);a.lineTo(x-rx,h+2);a.closePath();a.fill();
      }
      if(flip)for(let i=0;i<o.doorZs.length;i++){const x=px(o.doorZs[i]),ww=(i?1.18:1.08)/L*w;a.fillRect(x-ww/2,0,ww,py(o.floor-.10));}
      a.fillRect(0,0,w*.025,h);a.fillRect(w*.975,0,w*.025,h);a.restore();
    }
  },{clamp:true,aniso:8});
}

/* 전면 그릴 캔버스 — 에어로시티/카운티의 크롬바 그릴 */
export function busGrille(kind='mid'){
  return tex('grille:'+kind,512,160,(a,w,h)=>{
    a.clearRect(0,0,w,h);
    a.fillStyle='#0d1115';a.beginPath();a.roundRect(6,6,w-12,h-12,26);a.fill();
    if(kind==='mid'){
      for(let i=0;i<4;i++){const y=20+i*32;a.fillStyle='#b9c2c9';a.fillRect(24,y,w-48,12);a.fillStyle='rgba(255,255,255,.55)';a.fillRect(24,y,w-48,3);a.fillStyle='rgba(0,0,0,.4)';a.fillRect(24,y+9,w-48,3);}
    }else{
      for(let i=0;i<3;i++){const y=28+i*38;a.fillStyle='#9aa5ad';a.fillRect(30,y,w-60,10);a.fillStyle='rgba(255,255,255,.5)';a.fillRect(30,y,w-60,2);}
    }
    // 현대 엠블럼(타원 H)
    a.save();a.translate(w/2,h/2);a.fillStyle='#10151b';a.beginPath();a.ellipse(0,0,44,30,0,0,7);a.fill();
    a.strokeStyle='#cfd6db';a.lineWidth=7;a.beginPath();a.ellipse(0,0,40,26,0,0,7);a.stroke();
    a.beginPath();a.moveTo(-16,-12);a.quadraticCurveTo(-20,0,-16,12);a.moveTo(-16,0);a.lineTo(16,0);a.moveTo(16,-12);a.quadraticCurveTo(20,0,16,12);a.stroke();a.restore();
  },{clamp:true});
}

/* 번호판 */
export function busPlate(text,bg='#f4f5f1'){
  return tex('plate:'+text+bg,256,64,(a,w,h)=>{
    a.fillStyle=bg;a.beginPath();a.roundRect(2,2,w-4,h-4,8);a.fill();
    a.strokeStyle='#1b2026';a.lineWidth=4;a.beginPath();a.roundRect(4,4,w-8,h-8,7);a.stroke();
    a.fillStyle='#14181d';a.font=`900 40px ${KFONT}`;a.textAlign='center';a.textBaseline='middle';a.fillText(text,w/2,h/2+2,w-18);
  },{clamp:true});
}

/* 하늘 반사 환경맵(등장방형) — PBR 금속·유리에 반사 */
export function envEquirect(slot){
  const key='env:'+slot.id;if(cache.has(key))return cache.get(key);
  const c=makeCanvas(256,128),a=c.getContext('2d');
  const g=a.createLinearGradient(0,0,0,64);
  g.addColorStop(0,hexc(slot.skyTop));g.addColorStop(.6,hexc(slot.skyBottom));g.addColorStop(1,hexc(slot.fog));
  a.fillStyle=g;a.fillRect(0,0,256,64);
  // 태양 광휘
  const sp=slot.sunPos||[100,100,0],az=(Math.atan2(sp[0],sp[2])/(Math.PI*2)+.5)*256%256, elev=Math.max(.12,Math.min(.9,sp[1]/320));
  const sy=64-elev*52;
  for(const ox of [-256,0,256]){const rg=a.createRadialGradient(az+ox,sy,2,az+ox,sy,42);rg.addColorStop(0,'rgba(255,250,230,.95)');rg.addColorStop(.25,'rgba(255,236,190,.55)');rg.addColorStop(1,'rgba(255,230,180,0)');a.fillStyle=rg;a.fillRect(az+ox-46,sy-46,92,92);}
  // 지평선 도시 스카이라인 실루엣
  a.fillStyle=slot.skyTop;for(let i=0;i<46;i++){const bw=3+rnd()*8,bh=2+rnd()*10;a.fillRect(i*5.6,64-bh,bw,bh+1);}
  // 지면
  const gg=a.createLinearGradient(0,64,0,128);
  gg.addColorStop(0,slot.lamp>.5?'#1c222b':'#7d8489');gg.addColorStop(.35,slot.lamp>.5?'#10141a':'#5f676d');gg.addColorStop(1,slot.lamp>.5?'#080a0e':'#3c4247');
  a.fillStyle=gg;a.fillRect(0,64,256,64);
  const t=new T.CanvasTexture(c);t.mapping=T.EquirectangularReflectionMapping;t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;cache.set(key,t);return t;
}

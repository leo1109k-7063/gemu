// All sizes are in CSS pixels. iframe origin stays isolated; no DOM access.
export function fitRect(availW,availH,contentW,contentH){
 const w=Math.max(1,Math.floor(availW)),h=Math.max(1,Math.floor(availH));
 const cw=Math.max(w,Math.min(8192,Math.ceil(contentW||w))),ch=Math.max(h,Math.min(8192,Math.ceil(contentH||h)));
 const scale=Math.min(1,w/cw,h/ch);
 return {width:cw,height:ch,scale,left:Math.max(0,(w-cw*scale)/2),top:Math.max(0,(h-ch*scale)/2)};
}
export function createFitter(space,frame,onMeasure){
 let wantW=0,wantH=0,attempts=0,viewW=0,viewH=0,disposed=false,lastSize=null,resetting=false;
 const paint=()=>{if(disposed)return;const w=space.clientWidth,h=space.clientHeight;if(w<1||h<1)return;const r=fitRect(w,h,wantW,wantH);Object.assign(frame.style,{width:r.width+'px',height:r.height+'px',left:r.left+'px',top:r.top+'px',transform:'scale('+r.scale+')'});lastSize=r;};
 const reset=()=>{if(disposed)return;if(space.clientWidth===viewW&&space.clientHeight===viewH)return;viewW=space.clientWidth;viewH=space.clientHeight;wantW=wantH=0;attempts=0;resetting=true;paint();requestAnimationFrame(()=>{resetting=false;onMeasure();});};
 const ro=new ResizeObserver(reset);ro.observe(space);reset();
 return {report(m){if(disposed||resetting||!lastSize||![m.width,m.height,m.viewportWidth,m.viewportHeight].every(x=>Number.isFinite(x)&&x>=1&&x<=100000))return;
  // Ignore stale measurements from the previous iframe viewport. Bound expansion to avoid CSS resize feedback.
  if(Math.abs(m.viewportWidth-lastSize.width)>2||Math.abs(m.viewportHeight-lastSize.height)>2)return;
  const w=Math.min(8192,Math.ceil(m.width)),h=Math.min(8192,Math.ceil(m.height));
  if((w>lastSize.width+2||h>lastSize.height+2)&&attempts<5){attempts++;wantW=Math.max(w,wantW);wantH=Math.max(h,wantH);paint();requestAnimationFrame(onMeasure);}
 },reset(){viewW=viewH=0;reset();},destroy(){disposed=true;ro.disconnect();}};
}

// Native viewport is the default. Size reports NEVER resize a game in native mode.
// A manually requested fit freezes the original layout dimensions once, then only
// recomputes the visible scale when the surrounding viewport changes.
export function fitRect(availW,availH,contentW,contentH){
 const limit=n=>Math.max(1,Math.min(8192,Math.ceil(n||1)));
 const w=Math.max(1,Math.floor(availW)),h=Math.max(1,Math.floor(availH));
 const cw=limit(contentW||w),ch=limit(contentH||h),scale=Math.min(1,w/cw,h/ch);
 return {width:cw,height:ch,scale,left:Math.max(0,(w-cw*scale)/2),top:Math.max(0,(h-ch*scale)/2)};
}
export function createFitter(space,frame,onMeasure,onChange=()=>{}){
 let mode='native',size=null,sample=null,pending=false,disposed=false,timer=null,observer=null;
 let viewW=0,viewH=0;
 const clearTimer=()=>{if(timer!==null)clearTimeout(timer);timer=null;};
 const dimensions=()=>[space.clientWidth,space.clientHeight];
 const notify=(scale=1,message='')=>onChange({mode,scale,pending,message});
 function nativePaint(){
  Object.assign(frame.style,{width:'100%',height:'100%',left:'0px',top:'0px',transform:'none',transformOrigin:'0 0'});
 }
 function paint(){
  if(disposed)return;
  const [w,h]=dimensions();
  if(mode!=='fit'||!size||w<1||h<1){nativePaint();notify(1);return;}
  const r=fitRect(w,h,size.width,size.height);
  Object.assign(frame.style,{width:r.width+'px',height:r.height+'px',left:r.left+'px',top:r.top+'px',transform:r.scale===1?'none':'scale('+r.scale+')',transformOrigin:'0 0'});
  notify(r.scale);
 }
 // Reject stale reports from an iframe layout that was just resized.
 const matches=(m,w,h)=>m&&Math.abs(m.viewportWidth-w)<=3&&Math.abs(m.viewportHeight-h)<=3;
 function finish(m){
  if(disposed||!pending||mode!=='fit')return;
  pending=false;clearTimer();
  const [w,h]=dimensions();
  size={width:Math.max(w,Math.min(8192,Math.ceil(m.width))),height:Math.max(h,Math.min(8192,Math.ceil(m.height)))};
  paint();
 }
 function requestFit(){
  if(disposed)return;
  clearTimer();size=null;mode='fit';pending=true;nativePaint();notify(1,'화면 크기 측정 중');
  const [w,h]=dimensions();
  // The v3 content SDK reports on startup; its last matching native sample is
  // sufficient even when the SDK suppresses duplicate measurement messages.
  if(matches(sample,w,h)){finish(sample);return;}
  onMeasure();
  timer=setTimeout(()=>{
   if(disposed||!pending)return;
   mode='native';pending=false;size=null;nativePaint();notify(1,'크기 확인 불가 · 원본으로 유지');
  },1800);
 }
 function setNative(){
  if(disposed)return;
  clearTimer();pending=false;mode='native';size=null;nativePaint();notify(1);onMeasure();
 }
 function resize(){
  if(disposed)return;
  const [w,h]=dimensions();
  if(w===viewW&&h===viewH)return;
  viewW=w;viewH=h;
  // Native mode is responsive by CSS. Fitted mode keeps its chosen layout
  // dimensions (no new in-game resize/re-centering loop during play).
  if(mode==='fit'&&size)paint();
  else {nativePaint();if(pending)onMeasure();}
 }
 if(typeof ResizeObserver==='function'){observer=new ResizeObserver(resize);observer.observe(space);}
 else if(typeof window!=='undefined')window.addEventListener('resize',resize);
 nativePaint();notify(1);resize();
 return {
  report(m){
   if(disposed||!m||![m.width,m.height,m.viewportWidth,m.viewportHeight].every(x=>Number.isFinite(x)&&x>=1&&x<=100000))return;
   const [w,h]=dimensions();
   // Only store measurements from the unscaled viewport. Reports from the
   // fitted document may be triggered by dynamic game content: ignore them.
   if((mode==='native'||pending)&&matches(m,w,h)){
    sample={width:m.width,height:m.height,viewportWidth:m.viewportWidth,viewportHeight:m.viewportHeight};
    if(pending)finish(sample);
   }
  },
  setMode(value){if(value==='fit')requestFit();else if(value==='native')setNative();},
  getMode(){return mode;},
  destroy(){disposed=true;clearTimer();observer?.disconnect();if(!observer&&typeof window!=='undefined')window.removeEventListener('resize',resize);}
 };
}

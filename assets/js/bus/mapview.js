import {roads,routes,intersections,highwayIC,depot,metroStation,toll,rail,railX,railCrossings,subwayLines,metroLines,landmarks,schoolZones,overpasses,CITY,river,highway,ramps} from './map.js?v=20261222bushq1';
import {TIME_SLOTS,demandFor,congestionFor,trafficStatus} from './sim.js?v=20261222bushq1';

/* ==========================================================================
   🗺️ 도시 맵 — 시간대·레이어 + 확대/축소(휠·핀치·버튼) + 드래그 이동
   ========================================================================== */
const PLACE_ICON={apartment:'🏠',company:'🏢',market:'🛒',school:'🏫',university:'🎓',mountain:'⛰',terminal:'🚌'};
const PLACE_LABEL={apartment:'아파트',company:'회사·시청',market:'시장',school:'학교',university:'대학교',mountain:'산길',terminal:'터미널'};
const TIER_LABEL={sign:'간이형',bench:'의자형',shelter:'소형 쉘터',smart:'스마트 쉘터',terminal:'터미널 승차홈',island:'중앙섬 승강장'};
const TIER_SIZE={sign:2.6,bench:3.2,shelter:4.0,smart:5.2,terminal:5.6,island:5.0};
const WORLD={x0:CITY.x0-30,x1:CITY.x1+30,z0:CITY.z0-30,z1:CITY.z1+30};
const hex=c=>'#'+c.toString(16).padStart(6,'0');

export function createMapView(world){
  const el=document.getElementById('mapView'),cv=document.getElementById('cityMap'),tip=document.getElementById('mapTip');
  if(!el||!cv)return null;
  const c=cv.getContext('2d');
  let slot='morning',open=false;
  let zoom=1,panX=0,panZ=0;              // pan: 월드 단위 중심 오프셋
  const layers={subway:true,traffic:true,demand:true,facilities:true,routes:true,stops:true};
  const stops=Object.values(routes).flatMap(r=>r.stops);
  const facilities=(world&&world.facilities||[]).filter(f=>!f.skip&&f.kind!=='signal');

  /* 화면 좌표 변환 — 줌·팬 반영 */
  function makeT(W,H,pad){
    const spanX=WORLD.x1-WORLD.x0,spanZ=WORLD.z1-WORLD.z0;
    const base=Math.min((W-pad*2)/spanX,(H-pad*2)/spanZ);
    const s=base*zoom;
    const cx0=(WORLD.x0+WORLD.x1)/2+panX,cz0=(WORLD.z0+WORLD.z1)/2+panZ;
    return {W,H,pad,s,base,zoom,
      x:W/2+(0)*0,   // reserved
      px:(x)=>W/2+(x-cx0)*s,
      pz:(z)=>H/2+(z-cz0)*s,
      toWorld:(mx,my)=>({x:cx0+(mx-W/2)/s,z:cz0+(my-H/2)/s})};
  }
  function clampPan(T){
    const spanX=WORLD.x1-WORLD.x0,spanZ=WORLD.z1-WORLD.z0;
    const halfW=T.W/(2*T.s),halfH=T.H/(2*T.s);
    const cx=(WORLD.x0+WORLD.x1)/2,cz=(WORLD.z0+WORLD.z1)/2;
    panX=Math.max(-spanX/2+Math.min(halfW,spanX/3),Math.min(spanX/2-Math.min(halfW,spanX/3),panX));
    panZ=Math.max(-spanZ/2+Math.min(halfH,spanZ/3),Math.min(spanZ/2-Math.min(halfH,spanZ/3),panZ));
    void cx;void cz;
  }
  let T=makeT(800,500,14),lastRect=null;
  function trafficColor(x,z,r,slotId){
    const cg=congestionFor(slotId);
    const core=Math.max(0,1-Math.hypot(x-40,z+20)/620);
    const peak=slotId==='morning'||slotId==='evening'?.45:slotId==='school'?.2:.08;
    let free=cg.speed-core*peak;
    if(r.type==='highway')free+=.16;
    if(r.type==='alley'||r.type==='old')free+=.10;
    free=Math.max(.05,Math.min(1,free));
    return free>.72?'#3fbf76':free>.45?'#e0a83a':'#d5483c';
  }
  function demandColor(n){return n>=2.6?'#d6453a':n>=1.6?'#e8893a':n>=1?'#e0c04a':n>.4?'#6db3c8':'#4f7f96';}

  function render(){
    const rect=cv.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    cv.width=Math.round(rect.width*dpr);cv.height=Math.round(rect.height*dpr);
    c.setTransform(dpr,0,0,dpr,0,0);
    const W=rect.width,H=rect.height,pad=14;
    c.clearRect(0,0,W,H);
    const bg=c.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#0d2438');bg.addColorStop(1,'#0a1a29');c.fillStyle=bg;c.fillRect(0,0,W,H);
    T=makeT(W,H,pad);clampPan(T);T=makeT(W,H,pad);lastRect={W,H,pad};
    const P=(x,z)=>[T.px(x),T.pz(z)];
    // 물길
    c.fillStyle='#123a52';{const a=P(river.x0,WORLD.z0),b=P(river.x1,WORLD.z1);c.fillRect(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1]));}
    // 도로(+정체)
    c.lineCap='round';
    for(const r of roads){
      const [ax,az]=P(...r.a),[bx,bz]=P(...r.b);
      if(layers.traffic){
        const midx=(r.a[0]+r.b[0])/2,midz=(r.a[1]+r.b[1])/2;
        c.strokeStyle=trafficColor(midx,midz,r,slot);c.globalAlpha=.85;
        c.lineWidth=Math.max(1.4,r.w*T.s*.85);c.beginPath();c.moveTo(ax,az);c.lineTo(bx,bz);c.stroke();c.globalAlpha=1;
      }else{
        c.strokeStyle=r.type==='highway'?'#3d5364':r.type==='bridge'?'#4a6478':'#2d4355';
        c.lineWidth=Math.max(1,r.w*T.s*.7);c.beginPath();c.moveTo(ax,az);c.lineTo(bx,bz);c.stroke();
      }
    }
    // 고속도로 강조
    c.strokeStyle='#63839c';c.lineWidth=Math.max(3,32*T.s);c.lineCap='butt';
    c.beginPath();c.moveTo(...P(highway.from,highway.z));c.lineTo(...P(highway.to,highway.z));c.stroke();
    // 철도
    c.strokeStyle='#8f9aa2';c.lineWidth=2;c.setLineDash([5,4]);
    c.beginPath();c.moveTo(...P(railX(rail.from),rail.from));for(let z=rail.from+5;z<=rail.to;z+=5)c.lineTo(...P(railX(z),z));c.stroke();c.setLineDash([]);

    const placed=[];
    const tryLabel=(text,px,pz,color='#dbe8f3',size=9)=>{
      c.font=`bold ${size}px "Noto Sans KR",sans-serif`;const w=c.measureText(text).width,h=size+1;
      for(const b of placed)if(px<b.x+b.w+3&&px+w>b.x-3&&pz<b.y+b.h+2&&pz+h>b.y-2)return false;
      placed.push({x:px,y:pz-h/2,w,h});c.fillStyle=color;c.textAlign='left';c.textBaseline='middle';c.fillText(text,px,pz);return true;
    };
    const chip=(text,px,pz,bg,fg='#fff',size=8)=>{
      c.font=`bold ${size}px "Noto Sans KR",sans-serif`;const w=c.measureText(text).width+8,h=size+5;
      for(const b of placed)if(px-w/2<b.x+b.w+2&&px+w/2>b.x-2&&pz-h/2<b.y+b.h+2&&pz+h/2>b.y-2)return false;
      placed.push({x:px-w/2,y:pz-h/2,w,h});
      c.fillStyle=bg;c.beginPath();c.roundRect(px-w/2,pz-h/2,w,h,3);c.fill();
      c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';c.fillText(text,px,pz+.5);return true;
    };

    /* 지하철 */
    if(layers.subway){
      for(const L of metroLines){
        c.strokeStyle=hex(L.color);c.lineWidth=Math.max(2,3.4*Math.sqrt(zoom));c.lineJoin='round';c.globalAlpha=.95;
        c.beginPath();
        L.path.forEach((p,i)=>{const [x,z]=P(...p);i?c.lineTo(x,z):c.moveTo(x,z);});
        c.stroke();c.globalAlpha=1;
        const mid=L.path[Math.floor(L.path.length/2)],[mx,mz]=P(...mid);
        if(zoom>1.2||T.base>.08)chip(L.name,mx,mz,hex(L.color),'#fff',8.5);
      }
      const seen=new Set();
      for(const L of metroLines)for(const st of L.stations){
        const k=st.name+'|'+Math.round(st.x)+'|'+Math.round(st.z);
        const [x,z]=P(st.x,st.z);
        c.fillStyle='#0d2438';c.beginPath();c.arc(x,z,4.6,0,7);c.fill();
        c.fillStyle=hex(L.color);c.beginPath();c.arc(x,z,3.4,0,7);c.fill();
        c.strokeStyle='#eaf6ff';c.lineWidth=1;c.stroke();
        if(!seen.has(k)){
          seen.add(k);
          if(st.transfer&&st.transfer.length){c.strokeStyle='#ffd45a';c.lineWidth=1.6;c.beginPath();c.arc(x,z,6.2,0,7);c.stroke();}
          if(zoom>1.5||T.base>.07)tryLabel(st.name,x+7,z,'#eaf6ff',8.5);
        }
      }
    }
    /* 버스 노선 */
    if(layers.routes)for(const r of Object.values(routes)){
      c.strokeStyle=hex(r.color);c.lineWidth=Math.max(1.4,1.8*Math.sqrt(zoom));c.globalAlpha=.85;c.beginPath();
      r.path.forEach((p,i)=>{const [x,z]=P(...p);i?c.lineTo(x,z):c.moveTo(x,z);});c.stroke();c.globalAlpha=1;
    }
    /* 시설 */
    if(layers.facilities){
      const mark=(x,z,label,color,size=4,shape='rect')=>{
        const [px,pz]=P(x,z);c.fillStyle=color;
        if(shape==='circle'){c.beginPath();c.arc(px,pz,size,0,7);c.fill();}
        else{c.beginPath();c.roundRect(px-size,pz-size,size*2,size*2,2);c.fill();}
        if(label)tryLabel(label,px+size+3,pz,'#dbe8f3',8.5);
      };
      mark(depot.x,depot.z,'차고지','#c98a2e',4.5);
      mark(toll.x,toll.z,'톨게이트','#b0703a',3.6);
      mark(rail.x,rail.stationZ,'한빛역(기차)','#7f93a8',4.2);
      for(const c2 of railCrossings)mark(rail.x,c2.z,'건널목','#b5453c',3.2,'circle');
      for(const ic of highwayIC)mark(ic.x,highway.z,ic.tag,'#2e7d5a',3.6);
      for(const op of overpasses){const [ox,oz]=P(op.x,highway.z);c.strokeStyle='#96b2c6';c.lineWidth=1.8;c.beginPath();c.moveTo(ox-3,oz);c.lineTo(ox+3,oz);c.stroke();}
      for(const L of landmarks){
        const [px,pz]=P(L.x,L.z);
        c.fillStyle='rgba(18,40,58,.85)';c.beginPath();c.arc(px,pz,Math.max(7,9*Math.sqrt(zoom)),0,7);c.fill();
        c.strokeStyle='#ffd45a';c.lineWidth=1.4;c.stroke();
        c.font=`${Math.round(11*Math.min(1.4,Math.sqrt(zoom)))}px system-ui,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='#ffe9a8';
        c.fillText(L.icon||'★',px,pz+1);
        if(zoom>1.05||T.base>.07)tryLabel(L.name,px+10,pz,'#ffe9a8',9);
      }
      for(const f of facilities){
        if(f.kind&&f.kind.startsWith('landmark:')){
          const k=f.kind.split(':')[1];if(!PLACE_ICON[k])continue;
          mark(f.x,f.z,zoom>1.4?`${PLACE_LABEL[k]||''} ${f.name||''}`.trim():'',k==='market'?'#c77f2e':k==='company'?'#4f7fb5':k==='school'?'#7fa85a':k==='university'?'#8a6fb0':k==='apartment'?'#a88f6a':'#5f8f5a',3.2);
        }
      }
    }
    /* 승객 수요 */
    if(layers.demand){
      for(const s of stops){
        const n=demandFor(s,slot).n;
        const [x,z]=P(s.curbX,s.curbZ);
        const rad=2.6+Math.min(7,n*4.5);
        c.fillStyle=demandColor(n);c.globalAlpha=.72;c.beginPath();c.arc(x,z,rad,0,7);c.fill();c.globalAlpha=1;
        c.strokeStyle='rgba(255,255,255,.5)';c.lineWidth=.8;c.stroke();
      }
    }
    /* 정류장 */
    if(layers.stops){
      for(const s of stops){
        const [x,z]=P(s.curbX,s.curbZ);
        const tier=stopTierFor(s),sz=TIER_SIZE[tier]||3;
        c.fillStyle=s.median?'#1e65bb':'#eaf2f8';c.beginPath();c.arc(x,z,sz*.72,0,7);c.fill();
        c.strokeStyle='#12283a';c.lineWidth=.8;c.stroke();
      }
    }
    c.fillStyle='#9fc0d8';c.font='bold 10px "Noto Sans KR",sans-serif';c.textAlign='left';c.textBaseline='alphabetic';
    const cur=TIME_SLOTS.find(t=>t.id===slot);
    c.fillText(`${cur.label} ${cur.clock} · ${trafficStatus(1-((1-congestionFor(slot).speed)*.55))}   ×${zoom.toFixed(1)}`,14,18);
  }
  function stopTierFor(s){
    if(s.median)return 'island';
    const f=facilities.find(f=>f.kind&&f.kind.startsWith('shelter:')&&f.name===s.name);
    if(f)return f.kind.split(':')[1];
    if(s.sw<2.8||s.place==='mountain')return 'sign';
    return 'shelter';
  }
  function setSlot(id){slot=id;render();document.querySelectorAll('#mapSlots [data-mslot]').forEach(b=>b.classList.toggle('selected',b.dataset.mslot===id));}
  function toggleLayer(name,on){layers[name]=on;render();}
  function openView(){open=true;el.hidden=false;zoom=1;panX=panZ=0;requestAnimationFrame(()=>{render();setTimeout(render,80);setTimeout(render,240);});}
  function closeView(){open=false;el.hidden=true;}
  function isOpen(){return open;}
  function zoomAt(factor,mx,my){
    const before=T.toWorld(mx==null?T.W/2:mx,my==null?T.H/2:my);
    zoom=Math.max(.6,Math.min(9,zoom*factor));
    T=makeT(lastRect?lastRect.W:800,lastRect?lastRect.H:500,14);
    const after=T.toWorld(mx==null?T.W/2:mx,my==null?T.H/2:my);
    panX+=(before.x-after.x);panZ+=(before.z-after.z);
    render();
  }

  /* ---------- 입력: 휠·드래그·핀치 ---------- */
  const pointers=new Map();
  let dragStart=null,pinchDist=0;
  cv.addEventListener('wheel',e=>{e.preventDefault();zoomAt(e.deltaY<0?1.18:1/1.18,e.offsetX,e.offsetY);},{passive:false});
  cv.addEventListener('pointerdown',e=>{
    cv.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===1)dragStart={x:e.clientX,y:e.clientY,panX,panZ};
    if(pointers.size===2){const a=[...pointers.values()];pinchDist=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);}
  });
  cv.addEventListener('pointermove',e=>{
    if(pointers.has(e.pointerId))pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===2){
      const a=[...pointers.values()];const d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);
      if(pinchDist>0){const r=cv.getBoundingClientRect();zoomAt(d/pinchDist,(a[0].x+a[1].x)/2-r.left,(a[0].y+a[1].y)/2-r.top);}
      pinchDist=d;return;
    }
    if(dragStart&&pointers.size===1){
      const s=T.s;
      panX=dragStart.panX-(e.clientX-dragStart.x)/s;
      panZ=dragStart.panZ-(e.clientY-dragStart.y)/s;
      render();
      return;
    }
    // 툴팁
    if(!tip)return;
    const r=cv.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top;
    let best=null,bd=16;
    for(const s of stops){const d=Math.hypot(mx-T.px(s.curbX),my-T.pz(s.curbZ));if(d<bd){bd=d;best={name:s.name,sub:`${TIER_LABEL[stopTierFor(s)]} · ${PLACE_LABEL[s.place]} · 수요 ${demandFor(s,slot).n.toFixed(1)}`};}}
    for(const st of subwayLines){const d=Math.hypot(mx-T.px(st.x),my-T.pz(st.z));if(d<bd){bd=d;best={name:st.name,sub:`${st.line} · ${st.type==='cut'?'개착역':st.type==='elev'?'고가역':st.type==='yard'?'차량기지':'지하역'}`};}}
    for(const L of landmarks){const d=Math.hypot(mx-T.px(L.x),my-T.pz(L.z));if(d<bd){bd=d;best={name:L.name,sub:'대표 랜드마크 · E로 입장'};}}
    if(best){tip.hidden=false;tip.style.left=(mx+12)+'px';tip.style.top=(my+12)+'px';tip.textContent=`${best.name} — ${best.sub}`;}
    else tip.hidden=true;
  });
  const endPointer=e=>{
    pointers.delete(e.pointerId);
    if(pointers.size<2)pinchDist=0;
    if(pointers.size===0)dragStart=null;
  };
  for(const ev of ['pointerup','pointercancel','pointerleave','lostpointercapture'])cv.addEventListener(ev,endPointer);
  const zi=document.getElementById('mapZoomIn'),zo=document.getElementById('mapZoomOut'),zr=document.getElementById('mapReset');
  if(zi)zi.onclick=()=>zoomAt(1.35);
  if(zo)zo.onclick=()=>zoomAt(1/1.35);
  if(zr)zr.onclick=()=>{zoom=1;panX=panZ=0;render();};
  window.addEventListener('resize',()=>{if(open)render();});
  if(window.ResizeObserver)new ResizeObserver(()=>{if(open)render();}).observe(cv);
  render();
  return {open:openView,close:closeView,isOpen,setSlot,toggleLayer,render,zoomIn:()=>zoomAt(1.35),zoomOut:()=>zoomAt(1/1.35),reset:()=>{zoom=1;panX=panZ=0;render();},get slot(){return slot;},get zoom(){return zoom;}};
}

import {roads,routes,intersections,highwayIC,depot,metroStation,toll,rail,subwayLines,schoolZones,overpasses} from './map.js';
import {TIME_SLOTS,demandFor,congestionFor,trafficStatus} from './sim.js';

/* ==========================================================================
   🗺️ 도시 맵 — 시간대·레이어를 바꿔 지하철/정체/수요/시설·노선을 겹쳐 본다.
   ========================================================================== */
const PLACE_ICON={apartment:'🏠',company:'🏢',market:'🛒',school:'🏫',university:'🎓',mountain:'⛰',terminal:'🚌'};
const PLACE_LABEL={apartment:'아파트',company:'회사·시청',market:'시장',school:'학교',university:'대학교',mountain:'산길',terminal:'터미널'};
const TIER_LABEL={sign:'간이형',bench:'의자형',shelter:'소형 쉘터',smart:'스마트 쉘터',terminal:'터미널 승차홈',island:'중앙섬 승강장'};
const TIER_SIZE={sign:2.6,bench:3.2,shelter:4.0,smart:5.2,terminal:5.6,island:5.0};
const WORLD={x0:-820,x1:880,z0:-520,z1:520};

export function createMapView(world){
  const el=document.getElementById('mapView'),cv=document.getElementById('cityMap'),tip=document.getElementById('mapTip');
  if(!el||!cv)return null;
  const c=cv.getContext('2d');
  let slot='morning',open=false,hover=null;
  const layers={subway:true,traffic:true,demand:true,facilities:true,routes:true,stops:true};
  const stops=Object.values(routes).flatMap(r=>r.stops);
  // 시설(월드에서 전달) + 정적 시설
  const facilities=(world&&world.facilities||[]).filter(f=>!f.skip&&f.kind!=='signal');
  const w2c=(x,z,W,H,pad)=>{
    const spanX=WORLD.x1-WORLD.x0,spanZ=WORLD.z1-WORLD.z0,portrait=H>W*1.12;
    // 세로 화면에서는 도시를 90° 돌려 긴 축을 화면 세로로 쓴다.
    const s=portrait?Math.min((W-pad*2)/spanZ,(H-pad*2)/spanX):Math.min((W-pad*2)/spanX,(H-pad*2)/spanZ);
    const usedW=(portrait?spanZ:spanX)*s,usedH=(portrait?spanX:spanZ)*s;
    return {x:pad+(portrait?(z-WORLD.z0):(x-WORLD.x0))*s+(W-pad*2-usedW)/2,z:pad+(portrait?(x-WORLD.x0):(z-WORLD.z0))*s+(H-pad*2-usedH)/2,s,portrait};
  };
  let lastTransform=null;
  function trafficColor(x,z,r,slotId){
    const cg=congestionFor(slotId);
    const core=Math.max(0,1-Math.hypot(x-40,z+20)/480);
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
    const W=rect.width,H=rect.height,pad=18;
    c.clearRect(0,0,W,H);
    const bg=c.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#0d2438');bg.addColorStop(1,'#0a1a29');c.fillStyle=bg;c.fillRect(0,0,W,H);
    const T=w2c(0,0,W,H,pad);lastTransform={W,H,pad,s:T.s,portrait:T.portrait};window.__mapDebug={W,H,pad,portrait:T.portrait,s:T.s,rectW:rect.width,rectH:rect.height};
    const P=(x,z)=>{const p=w2c(x,z,W,H,pad);return [p.x,p.z];};
    // 물길·녹지
    c.fillStyle='#123a52';{const a=P(1,-520),b=P(229,520);c.fillRect(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1]));}
    // 정체 레이어(도로 아래쪽에 넓게)
    for(const r of roads){
      const [ax,az]=P(...r.a),[bx,bz]=P(...r.b);
      c.lineCap='round';
      if(layers.traffic){
        const midx=(r.a[0]+r.b[0])/2,midz=(r.a[1]+r.b[1])/2;
        c.strokeStyle=trafficColor(midx,midz,r,slot);c.globalAlpha=.85;
        c.lineWidth=Math.max(2.5,r.w*T.s*.85);c.beginPath();c.moveTo(ax,az);c.lineTo(bx,bz);c.stroke();c.globalAlpha=1;
      }else{
        c.strokeStyle=r.type==='highway'?'#3d5364':r.type==='bridge'?'#4a6478':'#2d4355';
        c.lineWidth=Math.max(1.5,r.w*T.s*.7);c.beginPath();c.moveTo(ax,az);c.lineTo(bx,bz);c.stroke();
      }
    }
    // 고속도로 본선 강조
    c.strokeStyle='#5a7890';c.lineWidth=Math.max(5,32*T.s);c.beginPath();c.moveTo(...P(-652,180));c.lineTo(...P(642,180));c.stroke();
    if(layers.subway){
      // 지하철 2호선(청파역 축) — 역 배지
      const sts=subwayLines.map(d=>routes.trunk.stops[d.stop]).filter(Boolean);
      if(sts.length){
        c.strokeStyle='#00a84d';c.lineWidth=3.2;c.setLineDash([7,5]);c.beginPath();
        sts.forEach((s,i)=>{const [x,z]=P(s.curbX,s.curbZ);i?c.lineTo(x,z):c.moveTo(x,z);});c.stroke();c.setLineDash([]);
        for(const [i,d] of subwayLines.entries()){
          const s=routes.trunk.stops[d.stop];if(!s)continue;const [x,z]=P(s.curbX,s.curbZ);
          c.fillStyle='#'+d.color.toString(16).padStart(6,'0');c.beginPath();c.arc(x,z,7,0,7);c.fill();
          c.fillStyle='#fff';c.font='bold 8px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(d.line[0],x,z+1);
          c.fillStyle='#cfe8de';c.font='bold 9px system-ui,sans-serif';c.fillText(d.name,x,z+16);
        }
        const [mx,mz]=P(metroStation.x,metroStation.z);
        c.fillStyle='#0f3d33';c.strokeStyle='#00a84d';c.lineWidth=2;c.beginPath();c.roundRect(mx-10,mz-6,20,12,3);c.fill();c.stroke();
        c.fillStyle='#8ff0c0';c.font='bold 8px system-ui,sans-serif';c.fillText('청파역 역사',mx,mz+15);
      }
    }
    // 노선 경로
    if(layers.routes)for(const r of Object.values(routes)){
      c.strokeStyle='#'+r.color.toString(16).padStart(6,'0');c.lineWidth=2.2;c.globalAlpha=.92;c.beginPath();
      r.path.forEach((p,i)=>{const [x,z]=P(...p);i?c.lineTo(x,z):c.moveTo(x,z);});c.stroke();c.globalAlpha=1;
    }
    // 시설
    if(layers.facilities){
      const placed=[];
      const tryLabel=(text,px,pz)=>{c.font='bold 9px "Noto Sans KR",sans-serif';const w=c.measureText(text).width,h=10;for(const b of placed)if(px<b.x+b.w+3&&px+w>b.x-3&&pz<b.y+b.h+2&&pz+h>b.y-2)return false;placed.push({x:px,y:pz-h/2,w,h});c.fillStyle='#dbe8f3';c.textAlign='left';c.textBaseline='middle';c.fillText(text,px,pz);return true;};
      const mark=(x,z,label,color,size=4)=>{const [px,pz]=P(x,z);c.fillStyle=color;c.beginPath();c.roundRect(px-size,pz-size,size*2,size*2,2);c.fill();if(label)tryLabel(label,px+size+3,pz);};
      mark(depot.x,depot.z,'차고지','#c98a2e',5);
      mark(toll.x,toll.z,'톨게이트','#b0703a');
      mark(-330,-244,'기차역','#7f93a8');
      for(const ic of highwayIC)mark(ic.x,180,ic.tag,'#2e7d5a');
      for(const op of overpasses){const [ox,oz]=P(op.x,180);c.strokeStyle='#96b2c6';c.lineWidth=2;c.beginPath();c.moveTo(ox-4,oz);c.lineTo(ox+4,oz);c.stroke();}
      mark(rail.x,rail.crossZ,'건널목','#b5453c');
      {const a=P(rail.x,-520),b=P(rail.x,520);c.strokeStyle='#8f9aa2';c.lineWidth=2;c.setLineDash([5,4]);c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();c.setLineDash([]);}
      for(const f of facilities){
        if(f.kind&&f.kind.startsWith('landmark:')){
          const k=f.kind.split(':')[1];if(!PLACE_ICON[k])continue;mark(f.x,f.z,`${PLACE_LABEL[k]||''} ${f.name||''}`.trim(),k==='market'?'#c77f2e':k==='company'?'#4f7fb5':k==='school'?'#7fa85a':k==='university'?'#8a6fb0':k==='apartment'?'#a88f6a':'#5f8f5a',3.4);
        }
      }
    }
    // 승객 수요
    if(layers.demand){
      for(const s of stops){
        const n=demandFor(s,slot).n;
        const [x,z]=P(s.curbX,s.curbZ);
        const rad=3+Math.min(8,n*5);
        c.fillStyle=demandColor(n);c.globalAlpha=.72;c.beginPath();c.arc(x,z,rad,0,7);c.fill();c.globalAlpha=1;
        c.strokeStyle='rgba(255,255,255,.5)';c.lineWidth=.8;c.stroke();
      }
    }
    // 정류장 규모(심볼)
    if(layers.stops){
      for(const s of stops){
        const [x,z]=P(s.curbX,s.curbZ);
        const tier=stopTierFor(s);
        const sz=TIER_SIZE[tier]||3;
        c.fillStyle=s.median?'#1e65bb':'#eaf2f8';c.beginPath();c.arc(x,z,sz*.75,0,7);c.fill();
        c.strokeStyle='#12283a';c.lineWidth=.8;c.stroke();
        if(tier==='smart'||tier==='terminal'||tier==='island'){c.fillStyle='#0f2233';c.font='bold 7px "Noto Sans KR",sans-serif';c.textAlign='center';c.fillText('●',x,z+2);}
      }
    }
    // 확대 없이도 읽히는 주요 라벨
    c.fillStyle='#9fc0d8';c.font='bold 10px "Noto Sans KR",sans-serif';c.textAlign='left';c.textBaseline='alphabetic';
    c.fillText(`${TIME_SLOTS.find(t=>t.id===slot).label} ${TIME_SLOTS.find(t=>t.id===slot).clock} · ${trafficStatus(1-((1-congestionFor(slot).speed)*.55))}`,14,20);
  }
  function stopTierFor(s){
    if(s.median)return 'island';
    // 노선 정보가 stop에 없으므로 이름/장소 기반 추정 + 월드 시설 매칭
    const f=facilities.find(f=>f.kind&&f.kind.startsWith('shelter:')&&f.name===s.name);
    if(f)return f.kind.split(':')[1];
    if(s.place==='mountain')return 'sign';
    return 'shelter';
  }
  function setSlot(id){slot=id;render();document.querySelectorAll('#mapSlots [data-mslot]').forEach(b=>b.classList.toggle('selected',b.dataset.mslot===id));}
  function toggleLayer(name,on){layers[name]=on;render();}
  function openView(){open=true;el.hidden=false;requestAnimationFrame(()=>{render();setTimeout(render,80);setTimeout(render,240);});}
  function closeView(){open=false;el.hidden=true;}
  function isOpen(){return open;}
  // hover tooltip
  cv.addEventListener('pointermove',e=>{
    const r=cv.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,T=lastTransform;
    if(!T){tip.hidden=true;return;}
    let best=null,bd=16;
    for(const s of stops){const p=w2c(s.curbX,s.curbZ,T.W,T.H,T.pad),x=p.x,z=p.z,d=Math.hypot(mx-x,my-z);if(d<bd){bd=d;best={name:s.name,sub:`${TIER_LABEL[stopTierFor(s)]} · ${PLACE_LABEL[s.place]} · 수요 ${demandFor(s,slot).n.toFixed(1)}`};}}
    if(best){tip.hidden=false;tip.style.left=(mx+12)+'px';tip.style.top=(my+12)+'px';tip.textContent=`${best.name} — ${best.sub}`;}
    else tip.hidden=true;
  });
  cv.addEventListener('pointerleave',()=>{tip.hidden=true;});
  window.addEventListener('resize',()=>{if(open)render();});
  if(window.ResizeObserver)new ResizeObserver(()=>{if(open)render();}).observe(cv);
  render();
  return {open:openView,close:closeView,isOpen,setSlot,toggleLayer,render,get slot(){return slot;}};
}

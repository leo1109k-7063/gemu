// Shared Korean horizontal signal head rendering, instanced by shape/aspect.
import * as T from '../landing/vendor/three.module.min.js';
import {signalState} from '../busan-realistic/signal-controller.js?v=20270101traffic2';
export function buildSignalHeads(group,signalSpots){
  // Korean horizontal signal heads: R/Y/left arrow/G or R/Y/G.
  function signalLens(shape,state){
    const four=shape==='four',slots=four?['red','yellow','left','green']:['red','yellow','green'];
    const canvas=document.createElement('canvas');canvas.width=slots.length*72;canvas.height=80;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#161a1d';ctx.fillRect(0,0,canvas.width,80);
    for(let i=0;i<slots.length;i++){
      const k=slots[i],x=36+i*72,y=40,on=k===state||(state==='left'&&k==='red')||(state==='leftYellow'&&k==='yellow');
      const color=k==='red'?'#ff3326':k==='yellow'?'#ffbe23':'#27ee82';
      ctx.beginPath();ctx.arc(x,y,32,0,Math.PI*2);ctx.fillStyle='#080c0d';ctx.fill();
      ctx.beginPath();ctx.arc(x,y,27,0,Math.PI*2);ctx.fillStyle=k==='left'?'#151e20':on?color:k==='red'?'#3a1717':k==='yellow'?'#3c3118':'#133830';ctx.fill();
      if(k==='left'){
        ctx.fillStyle=on?color:'#294b40';ctx.beginPath();ctx.moveTo(x-20,y);ctx.lineTo(x-2,y-17);ctx.lineTo(x-2,y-7);ctx.lineTo(x+19,y-7);ctx.lineTo(x+19,y+7);ctx.lineTo(x-2,y+7);ctx.lineTo(x-2,y+17);ctx.closePath();ctx.fill();
      }
      ctx.beginPath();ctx.arc(x,y,28,0,Math.PI*2);ctx.strokeStyle='#454b4c';ctx.lineWidth=2;ctx.stroke();
    }
    const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;return t;
  }
  const headBatches={},states=['red','yellow','green','left','leftYellow'];
  const dm=new T.Object3D(),housingMat=new T.MeshStandardMaterial({color:0x191d20,roughness:.8});
  for(const shape of ['three','four']){
    const spots=signalSpots.filter(h=>h.approach.shape===shape),w=shape==='four'?1.57:1.18,geo=new T.PlaneGeometry(w,.43);
    if(!spots.length)continue;
    const housing=new T.InstancedMesh(new T.BoxGeometry(w+.025,.46,.19),housingMat,spots.length);
    for(let i=0;i<spots.length;i++){
      const h=spots[i];dm.rotation.set(0,Math.atan2(-h.tx*h.dir,-h.tz*h.dir),0);
      dm.position.set(h.hx,(h.centerY??h.y+5.96),h.hz);dm.updateMatrix();housing.setMatrixAt(i,dm.matrix);
      dm.position.set(h.hx-h.tx*h.dir*.101,(h.centerY??h.y+5.96),h.hz-h.tz*h.dir*.101);dm.updateMatrix();h.matrix=dm.matrix.clone();
    }group.add(housing);housing.instanceMatrix.needsUpdate=true;
    for(const state of shape==='four'?states:states.slice(0,3)){
      const m=new T.InstancedMesh(geo,new T.MeshBasicMaterial({map:signalLens(shape,state),toneMapped:false}),spots.length);
      m.count=0;m.frustumCulled=false;group.add(m);headBatches[shape+':'+state]=m;
    }
  }
  let lastPhaseSlot=-1;
  function updateHeads(clock){
    const slot=Math.floor(clock*8);if(slot===lastPhaseSlot)return;lastPhaseSlot=slot;
    const n={};for(const k of Object.keys(headBatches))n[k]=0;
    for(const h of signalSpots){const k=h.approach.shape+':'+signalState(h.approach,clock);headBatches[k]?.setMatrixAt(n[k]++,h.matrix);}
    for(const [k,m] of Object.entries(headBatches)){m.count=n[k];m.instanceMatrix.needsUpdate=true;}
  }
  updateHeads(0);
  return updateHeads;
}

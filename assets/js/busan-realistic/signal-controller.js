// Korean horizontal 3/4-light junction controller. Derived game timings,
// not a live municipal signal plan. Both visual and driving AI share this clock.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function configureSignalGroup(g){
 const axes=[0,1].map(axis=>{
  const a=g.approaches.filter(x=>x.axis===axis&&!x.noHead);
  const capacity=Math.max(1,...a.map(x=>x.info.def.oneway?x.info.def.lanes:Math.ceil(x.info.def.lanes/2)));
  const left=a.some(x=>x.shape==='four');
  // larger roads receive a longer green interval; left is after straight.
  return {straight:clamp(18+capacity*5,23,43),left:left?clamp(6+capacity*2,10,16):0,yellow:3,clear:2};
 });
 const duration=q=>q.straight+q.yellow+q.clear+(q.left?q.left+q.yellow+q.clear:0);
 const slots=axes.map(duration),cycle=slots[0]+slots[1];
 g.signalPlan={axes,slots,cycle,offset:(g.id*13.137)%cycle};return g.signalPlan;
}
export function signalState(a,time){
 const p=a.group.signalPlan;
 if(!p)return 'red';
 const t=((time+p.offset)%p.cycle+p.cycle)%p.cycle;
 const axis=t<p.slots[0]?0:1,local=axis===0?t:t-p.slots[0],q=p.axes[axis];
 if(axis!==a.axis)return 'red';
 if(local<q.straight)return 'green';
 if(local<q.straight+q.yellow)return 'yellow';
 const l=local-q.straight-q.yellow-q.clear;
 if(l<0||!q.left)return 'red';
 if(a.shape==='four'&&l<q.left)return 'left';
 if(a.shape==='four'&&l<q.left+q.yellow)return 'leftYellow';
 return 'red';
}
export function movementPhase(a,time,intent='straight'){
 const s=signalState(a,time);
 if(intent==='left'&&a.shape==='four')return s==='left'?'green':s==='leftYellow'?'yellow':'red';
 if(intent==='left')return 'red'; // no unverified protected left on a 3-light signal
 return s==='green'?'green':s==='yellow'?'yellow':'red';
}

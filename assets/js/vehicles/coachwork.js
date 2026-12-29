/* R6 original reference-led coachwork lofts.
 * Every design is hand-authored from proportional observations of photographs.
 * No photo, texture, proprietary model or game geometry is used at runtime.
 * Section: [q, full-width fraction, outer belt height, hood center height,
 * inner character ridge height, fender crown height, rocker width, waist inset].
 * Heights are fractions of overall vehicle height; width ratios refer to half-width.
 * Separate transverse sections describe actual mass, not color over a generic box.
 */
import * as T from '../landing/vendor/three.module.min.js';
const C=(x,a=0,b=1)=>Math.max(a,Math.min(x,b)), M=(a,b,t)=>a+(b-a)*t, S=t=>t*t*(3-2*t), V=(x,y,z)=>new T.Vector3(x,y,z);
const rows={
 huracan:{
  character:'faceted wedge',cab:[-.61,-.32,.12,.49],base:.85,roof:.69,peak:-.10,roofCrown:.026,angular:true,edge:.96,roll:[.965,.94,.53],nose:[.962,.875,.55],front:[.115,.155,1.55],rear:[.045,.135,2.0],line:.52,
  sections:[
   [-1,.87,.525,.55,.55,.545,.91,.015],[-.88,.97,.615,.62,.635,.64,.94,.012],[-.63,1,.67,.63,.665,.688,.93,.018],[-.43,.975,.70,.665,.70,.715,.85,.075],[-.19,.90,.665,.645,.67,.675,.82,.108],[.08,.90,.634,.64,.645,.646,.86,.086],[.32,.955,.637,.661,.664,.671,.92,.035],[.55,1,.666,.658,.665,.686,.96,.012],[.73,.967,.594,.583,.591,.62,.96,.012],[.88,.91,.487,.486,.49,.507,.94,.014],[1,.87,.405,.420,.421,.429,.93,.009]],
  intakes:[{p:[[-.47,.21],[-.31,.13],[-.13,.23],[-.31,.53]],depth:.065}],
  lamps:[[.34,.976],[.53,.921],[.90,.862],[.94,.922],[.82,1.045],[.40,1.075]],
  vents:[],splitter:[.042,.014],hoodLine:[[.47,.51],[.64,.52],[.89,.49],[.979,.34]],
 },
 battista:{
  character:'flowing haunches',cab:[-.65,-.32,.12,.49],base:.80,roof:.665,peak:-.10,roofCrown:.044,edge:.955,roll:[.76,.73,.50],nose:[.865,.65,.53],front:[.08,.245,2.45],rear:[.075,.24,2.4],line:.55,
  sections:[
   [-1,.82,.515,.53,.53,.54,.88,.024],[-.85,.94,.62,.615,.615,.64,.90,.015],[-.64,1,.675,.635,.66,.715,.94,.015],[-.43,1,.672,.644,.67,.713,.80,.095],[-.20,.89,.604,.62,.636,.65,.77,.14],[.05,.86,.594,.615,.627,.62,.82,.13],[.31,.94,.606,.617,.64,.65,.91,.05],[.58,1,.661,.632,.636,.703,.94,.015],[.73,.96,.565,.541,.543,.606,.93,.02],[.88,.88,.465,.456,.458,.481,.90,.02],[1,.81,.39,.411,.411,.404,.91,.015]],
  intakes:[{p:[[-.49,.78],[-.36,.60],[-.23,.65],[-.31,.86]],depth:.052}],
  lamps:[[.18,1.027],[.42,.971],[.88,.913],[.95,.955],[.86,1.055],[.34,1.080]],
  vents:[],splitter:[.024,.012],hoodLine:[[.49,.60],[.63,.60],[.83,.57],[.96,.34]]
 },
 divo:{
  character:'muscular crowned aero',cab:[-.70,-.36,.13,.48],base:.82,roof:.69,peak:-.09,roofCrown:.038,edge:.955,roll:[.81,.79,.54],nose:[.915,.76,.54],front:[.060,.17,1.9],rear:[.045,.14,1.8],line:.47,
  sections:[
   [-1,.91,.57,.59,.59,.58,.92,.015],[-.84,.98,.66,.655,.665,.678,.94,.01],[-.61,1,.73,.67,.715,.750,.93,.013],[-.39,.995,.725,.673,.70,.738,.84,.09],[-.12,.90,.651,.677,.676,.683,.76,.12],[.12,.91,.636,.66,.663,.66,.84,.085],[.35,.96,.65,.663,.665,.686,.93,.024],[.58,1,.696,.685,.673,.73,.96,.014],[.75,.968,.595,.602,.588,.628,.96,.013],[.91,.91,.508,.53,.51,.53,.95,.012],[1,.88,.463,.495,.476,.473,.94,.011]],
  intakes:[{p:[[-.49,.23],[-.35,.27],[-.28,.49],[-.36,.80],[-.48,.89]],depth:.070}],
  lamps:[[.41,1.02],[.60,.956],[.90,.899],[.945,.95],[.89,1.12],[.55,1.10]],
  vents:[],splitter:[.050,.017],hoodLine:[[.48,.48],[.62,.49],[.83,.45],[.97,.26]],
 },
 senna:{
  character:'faceted aero channels',cab:[-.62,-.35,.10,.49],base:.78,roof:.63,peak:-.12,roofCrown:.029,angular:true,edge:.964,roll:[.92,.88,.50],nose:[.952,.84,.54],front:[.10,.195,1.65],rear:[.055,.14,1.8],line:.46,
  sections:[
   [-1,.88,.53,.55,.55,.56,.92,.015],[-.86,.97,.625,.613,.63,.65,.93,.012],[-.61,1,.70,.63,.69,.732,.93,.014],[-.38,.96,.685,.61,.655,.70,.76,.16],[-.13,.85,.586,.595,.615,.624,.75,.20],[.13,.85,.584,.608,.612,.615,.80,.19],[.32,.93,.605,.6,.62,.65,.91,.08],[.52,1,.671,.58,.621,.698,.95,.02],[.71,.975,.569,.505,.54,.596,.96,.02],[.87,.905,.45,.407,.448,.476,.97,.01],[1,.83,.355,.371,.383,.397,.96,.012]],
  intakes:[{p:[[-.52,.38],[-.39,.28],[-.25,.49],[-.35,.86],[-.49,.92]],depth:.072},{p:[[-.24,.33],[.18,.34],[.27,.73],[-.20,.75]],depth:.027,glass:true}],
  lamps:[[.46,.992],[.62,.91],[.89,.815],[.953,.884],[.947,1.068],[.83,1.16],[.52,1.096]],
  vents:[{p:[[.58,.22],[.79,.29],[.84,.48],[.57,.49]],depth:.032}],splitter:[.070,.022],hoodLine:[[.49,.48],[.63,.46],[.83,.39],[.97,.25]]
 },
 sf90:{
  character:'sweeping sculpted panels',cab:[-.61,-.30,.10,.50],base:.805,roof:.66,peak:-.08,roofCrown:.031,edge:.962,roll:[.80,.77,.52],nose:[.90,.72,.54],front:[.09,.215,2.2],rear:[.04,.16,2.1],line:.52,
  sections:[
   [-1,.91,.55,.56,.56,.57,.94,.01],[-.85,.99,.625,.63,.64,.65,.94,.016],[-.63,1,.692,.64,.67,.716,.94,.014],[-.40,.975,.681,.654,.665,.707,.81,.097],[-.14,.89,.622,.629,.638,.643,.79,.135],[.12,.88,.606,.627,.637,.635,.85,.106],[.35,.956,.623,.637,.655,.661,.91,.045],[.53,1,.675,.646,.662,.700,.96,.015],[.71,.985,.579,.548,.559,.603,.95,.02],[.89,.93,.475,.471,.473,.496,.95,.013],[1,.87,.405,.426,.435,.440,.95,.01]],
  intakes:[{p:[[-.49,.76],[-.35,.62],[-.24,.78],[-.38,.91]],depth:.055}],
  lamps:[[.28,1.024],[.49,.972],[.89,.922],[.958,.952],[.88,1.045],[.37,1.10]],
  vents:[{p:[[.61,.37],[.79,.38],[.84,.49],[.64,.52]],depth:.022}],splitter:[.048,.015],hoodLine:[[.50,.57],[.65,.56],[.86,.47],[.976,.28]]
 },
 viper:{
  character:'long muscular hood',cab:[-.76,-.48,-.15,.19],base:.82,roof:.67,peak:-.34,roofCrown:.041,edge:.955,roll:[.72,.74,.53],nose:[.875,.67,.53],front:[.065,.18,2.4],rear:[.035,.19,2.2],line:.57,
  sections:[
   [-1,.86,.505,.55,.55,.54,.91,.02],[-.87,.97,.61,.62,.63,.65,.93,.013],[-.60,1,.663,.64,.66,.697,.95,.015],[-.34,.94,.636,.635,.646,.652,.87,.066],[-.08,.88,.603,.64,.635,.632,.83,.106],[.16,.89,.594,.649,.65,.642,.84,.105],[.35,.95,.608,.652,.652,.657,.90,.063],[.55,1,.642,.663,.651,.681,.95,.014],[.73,.98,.59,.595,.582,.619,.96,.014],[.90,.93,.484,.487,.501,.521,.95,.01],[1,.86,.39,.436,.420,.418,.95,.015]],
  intakes:[{p:[[.22,.30],[.34,.36],[.33,.73],[.18,.79]],depth:.054}],
  lamps:[[.45,1.008],[.60,.947],[.88,.784],[.959,.85],[.91,1.04],[.53,1.12]],
  vents:[{p:[[.35,.27],[.60,.27],[.68,.39],[.38,.44]],depth:.034},{p:[[.48,-.19],[.70,-.15],[.73,.15],[.48,.19]],depth:.041,single:true}],splitter:[.068,.021],hoodLine:[[.19,.65],[.42,.67],[.80,.61],[.97,.35]]
 },
 f812:{
  character:'flowing front-engined GT',cab:[-.76,-.49,-.08,.26],base:.825,roof:.685,peak:-.29,roofCrown:.043,edge:.962,roll:[.78,.76,.52],nose:[.89,.73,.53],front:[.085,.23,2.5],rear:[.03,.17,2.2],line:.53,
  sections:[
   [-1,.88,.55,.59,.59,.57,.91,.014],[-.86,.97,.635,.64,.655,.655,.94,.013],[-.64,1,.675,.66,.682,.709,.95,.01],[-.35,.95,.641,.652,.668,.666,.85,.07],[-.08,.89,.604,.65,.645,.643,.79,.12],[.20,.89,.604,.648,.65,.646,.84,.10],[.38,.96,.616,.636,.65,.660,.91,.035],[.56,1,.65,.641,.647,.687,.95,.012],[.74,.98,.562,.553,.557,.598,.96,.012],[.90,.91,.452,.476,.474,.492,.95,.012],[1,.84,.382,.423,.416,.411,.93,.018]],
  intakes:[{p:[[.14,.20],[.32,.25],[.36,.51],[.20,.43]],depth:.033}],
  lamps:[[.48,1.024],[.68,.935],[.91,.775],[.958,.847],[.91,1.023],[.59,1.11]],
  vents:[{p:[[.40,.41],[.66,.43],[.72,.51],[.46,.58]],depth:.022}],splitter:[.038,.013],hoodLine:[[.26,.62],[.48,.63],[.81,.57],[.97,.34]]
 }
};
export const COACHWORK=rows;
function interp(xs,ys,x,linear=false){
 x=C(x,xs[0],xs.at(-1));let i=0;while(i<xs.length-2&&x>xs[i+1])i++;
 const h=xs[i+1]-xs[i],t=C((x-xs[i])/h);if(linear)return M(ys[i],ys[i+1],t);
 const d=j=>{if(j===0)return (ys[1]-ys[0])/(xs[1]-xs[0]);if(j===xs.length-1)return (ys[j]-ys[j-1])/(xs[j]-xs[j-1]);let a=(ys[j]-ys[j-1])/(xs[j]-xs[j-1]),b=(ys[j+1]-ys[j])/(xs[j+1]-xs[j]);return a*b<=0?0:2*a*b/(a+b)};
 return (2*t*t*t-3*t*t+1)*ys[i]+(t*t*t-2*t*t+t)*h*d(i)+(-2*t*t*t+3*t*t)*ys[i+1]+(t*t*t-t*t)*h*d(i+1);
}
export function referenceLoft(d,half,hw,qr,qf,ar){
 const ref=rows[d.id];if(!ref)return null;
 const {H,r,clear}=d,xs=ref.sections.map(s=>s[0]),cols=Array.from({length:7},(_,j)=>ref.sections.map(s=>s[j+1])),cache=new Map();
 function sec(q){const key=q.toFixed(7);if(cache.has(key))return cache.get(key);const a=cols.map(col=>interp(xs,col,q));
  // Exact wheel clearance independent of photographic proportion.
  const z=q*half;for(const wheel of [qr*half,qf*half]){const dz=Math.abs(z-wheel);if(dz<ar+.02){let y=(r+Math.sqrt(Math.max(0,ar*ar-dz*dz))+.025)/H;a[1]=Math.max(a[1],y);a[4]=Math.max(a[4],y+.008);}}
  if(cache.size>14000)cache.clear();cache.set(key,a);return a;
 }
 const width=q=>hw*sec(q)[0],yTop=q=>sec(q)[1]*H,bottom=q=>clear+.012+.018*Math.pow(Math.abs(q),5);
 const endWeight=q=>q>=0?S(C((q-Math.max(.63,qf))/(1-Math.max(.63,qf)))):S(C((Math.min(-.72,qr)-q)/(Math.min(-.72,qr)+1)));
 const shape=q=>q>=0?ref.front:ref.rear;
 const setback=(q,t)=>{const [set]=shape(q);return set*endWeight(q)*Math.pow(C(t),1.5)};
 const corner=(q,t)=>{const [,rad]=shape(q);return rad*endWeight(q)*(.72+.28*C(t))};
 const centerX=(q,t)=>{const a=sec(q),w=a[0],t1=C(t);
  const f=C((q-qr)/(qf-qr)),line=({
    huracan:.37+.18*(1-f),battista:.28+.26*Math.sin(Math.PI*f),
    divo:.35+.14*(1-f),senna:.26+.28*Math.sin(Math.PI*f),
    sf90:.29+.24*(1-f),viper:.35+.22*f,f812:.28+.22*f
  })[d.id];
  // Longitudinally sweeping character line. The indentation belongs to
  // the sheet-metal section, not an equally high stripe along every car.
  const pinch=a[6]*(ref.angular?.84:.72);
  let x=interp([0,.15,line,.74,1],[a[5],Math.min(.975,a[5]+.053),1-pinch,1,.99*ref.edge],t1,ref.angular);
  return hw*w*x;
 };
 const crossLift=(q,u)=>{const a=sec(q),v=Math.abs(C(u,-1,1));return H*(interp([0,.52,.84,1],[a[2],a[3],a[4],a[1]],v,ref.angular)-a[1])};
 const topRaw=(q,u)=>{const a=sec(q),uu=C(u,-1,1),pow=shape(q)[2];return V(centerX(q,1)*uu,H*a[1]+crossLift(q,uu),q*half-Math.sign(q)*(setback(q,1)+corner(q,1)*Math.pow(Math.abs(uu),pow)))};
 const sideRaw=(sign,q,t)=>V(sign*centerX(q,t),M(bottom(q),yTop(q),C(t)),q*half-Math.sign(q)*(setback(q,t)+corner(q,t)));
 const frontSculpt=(u,t)=>{
  const x=Math.abs(u),a=(p,w)=>ref.angular?Math.max(0,1-Math.abs(x-p)/w):Math.exp(-Math.pow((x-p)/w,2)),b=(p,w)=>ref.angular?Math.max(0,1-Math.abs(t-p)/w):Math.exp(-Math.pow((t-p)/w,2));
  const shape=({
   huracan:.056*a(0,.52)*b(.70,.31)-.043*a(.70,.29)*b(.41,.37)+.028*a(.55,.18)*b(.23,.23),
   battista:.034*a(0,.84)*b(.72,.26)-.020*a(.70,.33)*b(.37,.3),
   divo:.048*a(0,.33)*b(.57,.47)-.041*a(.65,.35)*b(.43,.39),
   senna:.062*a(0,.44)*b(.71,.38)-.069*a(.74,.30)*b(.54,.45),
   sf90:.041*a(0,.64)*b(.71,.27)-.031*a(.72,.30)*b(.41,.36),
   viper:.032*a(0,.68)*b(.68,.32)-.023*a(.76,.25)*b(.39,.30),
   f812:.038*a(0,.73)*b(.72,.27)-.036*a(.70,.36)*b(.37,.35)
  })[d.id];return shape*Math.pow(Math.max(0,1-x*x),.7)*Math.sin(Math.PI*C(t));
 };
 const endRaw=(sign,u,t)=>{const k=C(t),uu=C(u,-1,1),pow=shape(sign)[2];return V(centerX(sign,k)*uu,M(bottom(sign),yTop(sign),k)+crossLift(sign,uu)*k*k,sign*(half-setback(sign,k)-corner(sign,k)*Math.pow(Math.abs(uu),pow)+(sign===1?frontSculpt(uu,k):0)))};
 function cubic(a,b,c,d,t){let k=1-t;return a.clone().multiplyScalar(k*k*k).addScaledVector(b,3*k*k*t).addScaledVector(c,3*k*t*t).addScaledVector(d,t*t*t)}
 function handles(a,j,b,da,db){const ch=a.distanceTo(b),h0=Math.min(ch*.42,a.distanceTo(j)*.8),h1=Math.min(ch*.42,b.distanceTo(j)*.8);return [a,a.clone().addScaledVector(da.normalize(),h0),b.clone().addScaledVector(db.normalize(),-h1),b]}
 const rollCache=new Map(),noseCache=new Map(),wrapCache=new Map();
 const curve=(cache,key,create,k)=>{let a=cache.get(key);if(!a){a=create();if(cache.size>18000)cache.clear();cache.set(key,a)}return cubic(a[0],a[1],a[2],a[3],k)};

 const [u0,st0,sj]=ref.roll;
 const roll=(q,s,k)=>curve(rollCache,q.toFixed(7)+'/'+s,()=>{const a=topRaw(q,s*u0),j=topRaw(q,s),b=sideRaw(s,q,st0);return handles(a,j,b,topRaw(q,s*(u0+.0002)).sub(topRaw(q,s*(u0-.0002))),sideRaw(s,q,st0-.0002).sub(sideRaw(s,q,st0+.0002)))},k);
 // Preserve cabin/door apertures while continuing shoulder roll on both haunches.
 const topBase=(q,u)=>Math.abs(u)>u0?roll(q,Math.sign(u),sj*C((Math.abs(u)-u0)/(1-u0))):topRaw(q,u);
 const sideBase=(s,q,t)=>t>st0?roll(q,s,sj+(1-sj)*C((1-t)/(1-st0))):sideRaw(s,q,t);
 const endBase=(s,u,t)=>{
  const p=endRaw(s,u,t),wt=S(C((t-st0)/(1-st0))),wu=S(C((Math.abs(u)-u0)/(1-u0))),sign=Math.sign(u)||1;
  if(wt)p.addScaledVector(topBase(s,u).sub(topRaw(s,u)),wt);
  if(wu)p.addScaledVector(sideBase(sign,s,t).sub(sideRaw(sign,s,t)),wu);
  if(wt&&wu)p.addScaledVector(topBase(s,sign).sub(topRaw(s,sign)),-wt*wu);
  return p;
 };
 const [nq,nt,nj]=ref.nose;
 const nose=(u,k)=>curve(noseCache,u.toFixed(7),()=>{const a=topBase(nq,u),j=topBase(1,u),b=endBase(1,u,nt);return handles(a,j,b,topBase(nq+.0002,u).sub(topBase(nq-.0002,u)),endBase(1,u,nt-.0002).sub(endBase(1,u,nt+.0002)))},k);
 const top=(q,u)=>q>nq?nose(u,nj*C((q-nq)/(1-nq))):topBase(q,u);
 const end=(s,u,t)=>s===1&&t>nt?nose(u,nj+(1-nj)*C((1-t)/(1-nt))):endBase(s,u,t);
 const side=(s,q,t)=>{const p=sideBase(s,q,t);if(q<=nq)return p;const wq=S(C((q-nq)/(1-nq))),wt=S(C((t-nt)/(1-nt)));
  if(wt)p.addScaledVector(top(q,s).sub(topBase(q,s)),wt);
  if(wq)p.addScaledVector(end(1,s,t).sub(endBase(1,s,t)),wq);
  if(wq&&wt)p.addScaledVector(top(1,s).sub(topBase(1,s)),-wq*wt);return p;
 };
 // Plan-view corner radii independently rounded or bevelled. Smooth GT
 // bumpers turn into the side panel, instead of meeting it like a box lid.
 const cornerQ=ref.angular?.967:ref===rows.divo?.925:.895;
 const cornerU=ref.angular?.965:ref===rows.divo?.89:.84, cj=.52;
 const wrap=(lat,sg,t,k)=>curve(wrapCache,lat+'/'+sg+'/'+t.toFixed(7),()=>{
  const a=side(lat,sg*cornerQ,t),j=side(lat,sg,t),b=end(sg,lat*cornerU,t);
  return handles(a,j,b,side(lat,sg*(cornerQ+.0002),t).sub(side(lat,sg*(cornerQ-.0002),t)),end(sg,lat*(cornerU-.0002),t).sub(end(sg,lat*(cornerU+.0002),t)));
 },k);
 const sideFinal=(lat,q,t)=>Math.abs(q)>cornerQ?wrap(lat,Math.sign(q),t,cj*C((Math.abs(q)-cornerQ)/(1-cornerQ))):side(lat,q,t);
 const endFinal=(sg,u,t)=>Math.abs(u)>cornerU?wrap(Math.sign(u),sg,t,cj+(1-cj)*C((1-Math.abs(u))/(1-cornerU))):end(sg,u,t);
 const topFinal=(q,u)=>{
  const p=top(q,u);if(Math.abs(q)<=cornerQ)return p;
  const sg=Math.sign(q),lat=Math.sign(u)||1,wq=S(C((Math.abs(q)-cornerQ)/(1-cornerQ))),wu=S(C((Math.abs(u)-cornerU)/(1-cornerU)));
  if(wu)p.addScaledVector(sideFinal(lat,q,1).sub(side(lat,q,1)),wu);
  if(wq)p.addScaledVector(endFinal(sg,u,1).sub(end(sg,u,1)),wq);
  if(wu&&wq)p.addScaledVector(sideFinal(lat,sg,1).sub(side(lat,sg,1)),-wu*wq);
  return p;
 };
 return {ref,yTop,width,bottom,top:topFinal,side:sideFinal,end:endFinal,section:sec,clearance:(q,t)=>sideFinal(1,q,t).y,release:()=>{cache.clear();rollCache.clear();noseCache.clear();wrapCache.clear()}};
}

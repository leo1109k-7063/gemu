/* Original parametric automotive meshes. Length +Z at nose. No exterior
 * photographs or borrowed 3D assets. Body panels, glass, wheels and every
 * optical/grille insert are generated from separate 3D surface profiles. */
import * as T from '../landing/vendor/three.module.min.js';
import {FACES,R} from './faces.js?v=20261224cars2';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t), V=(x,y,z)=>new T.Vector3(x,y,z);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const M=(c,metalness=.25,roughness=.37,more={})=>new T.MeshStandardMaterial({color:c,metalness,roughness,side:T.DoubleSide,...more});
const mesh=(g,m,p)=>{let o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const box=(p,m,x,y,z,w,h,d)=>{let o=mesh(new T.BoxGeometry(w,h,d),m,p);o.position.set(x,y,z);return o};
const cyl=(p,m,x,y,z,r,h,axis='x',n=32)=>{let g=new T.CylinderGeometry(r,r,h,n);if(axis==='x')g.rotateZ(-Math.PI/2);if(axis==='z')g.rotateX(Math.PI/2);let o=mesh(g,m,p);o.position.set(x,y,z);return o};
function pipe(p,m,points,r=.012,segments=5){
 const v=points.map(a=>Array.isArray(a)?V(...a):a), curve=new T.CatmullRomCurve3(v,false,'centripetal');
 if(v.length<2||v[0].distanceTo(v[v.length-1])<1e-6&&v.length===2)return;
 return mesh(new T.TubeGeometry(curve,Math.max(2,v.length*3),r,segments,false),m,p);
}
const rect=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
const bounds=p=>[Math.min(...p.map(v=>v[0])),Math.min(...p.map(v=>v[1])),Math.max(...p.map(v=>v[0])),Math.max(...p.map(v=>v[1]))];
function crossAt(p,y){const x=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];if((a[1]<=y&&y<b[1])||(b[1]<=y&&y<a[1]))x.push(mix(a[0],b[0],(y-a[1])/(b[1]-a[1])))}return x.sort((a,b)=>a-b)}
function spans(poly,holes,y){let x=crossAt(poly,y),r=[];for(let i=0;i+1<x.length;i+=2)r.push([x[i],x[i+1]]);for(const h of holes){const a=crossAt(h,y);for(let i=0;i+1<a.length;i+=2){const l=a[i],u=a[i+1];r=r.flatMap(([s,e])=>u<=s||l>=e?[[s,e]]:[...(l>s?[[s,l]]:[]),...(u<e?[[u,e]]:[])])}}return r}
function patch(p,m,poly,map,holes=[],step=.045,flip=false){
 const [,y0,,y1]=bounds(poly);const source=[poly,...holes].flat().map(v=>v[1]);for(let y=y0;y<y1;y+=step)source.push(y);
 const levels=[...new Set(source.map(y=>+y.toFixed(7)))].sort((a,b)=>a-b);const pos=[],norm=[],idx=[];
 function vert(x,y){const v=map(x,y),a=map(x+1e-4,y).sub(map(x-1e-4,y)),b=map(x,y+1e-4).sub(map(x,y-1e-4));const n=a.cross(b).normalize();if(flip)n.negate();pos.push(v.x,v.y,v.z);norm.push(n.x,n.y,n.z);return pos.length/3-1}
 for(let i=0;i<levels.length-1;i++){
  let a=levels[i],b=levels[i+1];if(b-a<1e-6)continue;let e=Math.min(1e-6,(b-a)/8);
  let sa=spans(poly,holes,a+e),sb=spans(poly,holes,b-e),sm=spans(poly,holes,(a+b)/2);
  for(let j=0;j<sm.length;j++){
   const c=sm[j],near=(s,c)=>s.reduce((best,k)=>Math.abs((k[0]+k[1]-c[0]-c[1])/2)<Math.abs((best[0]+best[1]-c[0]-c[1])/2)?k:best,s[0]||c);
   const l=sa.length===sm.length?sa[j]:near(sa,c),r=sb.length===sm.length?sb[j]:near(sb,c);const n=Math.max(1,Math.ceil(Math.max(l[1]-l[0],r[1]-r[0])/step)),start=pos.length/3;
   for(let k=0;k<=n;k++){const t=k/n;vert(mix(l[0],l[1],t),a);vert(mix(r[0],r[1],t),b)}
   for(let k=0;k<n;k++){let v=start+k*2;flip?idx.push(v,v+1,v+2,v+1,v+3,v+2):idx.push(v,v+2,v+1,v+1,v+2,v+3)}
  }
 }
 if(!idx.length)return null;const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));g.setIndex(idx);return mesh(g,m,p)
}
function outline(p,m,poly,map,r=.006){for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];const len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(len/.09));pipe(p,m,Array.from({length:n+1},(_,j)=>map(mix(a[0],b[0],j/n),mix(a[1],b[1],j/n))),r,4)}}
const ball=(p,m,x,y,z,sx,sy,sz)=>{let o=mesh(new T.SphereGeometry(1,16,10),m,p);o.scale.set(sx,sy,sz);o.position.set(x,y,z);return o};
function profile(xs,ys,q){q=clamp(q,-1,1);let i=0;while(i<xs.length-2&&q>xs[i+1])i++;let t=clamp((q-xs[i])/(xs[i+1]-xs[i]),0,1);
 // Shape preserving cubic interpolation, rather than identical rounded boxes.
 const slope=j=>{if(!j)return (ys[1]-ys[0])/(xs[1]-xs[0]);if(j===xs.length-1)return (ys[j]-ys[j-1])/(xs[j]-xs[j-1]);let a=(ys[j]-ys[j-1])/(xs[j]-xs[j-1]),b=(ys[j+1]-ys[j])/(xs[j+1]-xs[j]);return a*b<=0?0:2*a*b/(a+b)};
 let h=xs[i+1]-xs[i],t2=t*t,t3=t2*t;return (2*t3-3*t2+1)*ys[i]+(t3-2*t2+t)*h*slope(i)+(-2*t3+3*t2)*ys[i+1]+(t3-t2)*h*slope(i+1)
}
// Batch the individual body/grille/spoke parts into material meshes for
// mobile performance, keeping doors, steering and rolling wheels independent.
function batch(root,skip=new Set()){
 root.updateMatrixWorld(true);
 const inv=new T.Matrix4().copy(root.matrixWorld).invert(), bins=new Map(), remove=[];
 function visit(o){
  if(o!==root&&skip.has(o))return;
  if(o.isMesh&&!Array.isArray(o.material)){
   if(o.material.map)return;
   const g=o.geometry,px=g.attributes.position,nn=g.attributes.normal;if(!px||!nn)return;
   let bin=bins.get(o.material);if(!bin){bin={p:[],n:[],i:[]};bins.set(o.material,bin)}
   let tr=new T.Matrix4().multiplyMatrices(inv,o.matrixWorld),nm=new T.Matrix3().getNormalMatrix(tr),base=bin.p.length/3,v=new T.Vector3(),n=new T.Vector3();
   for(let j=0;j<px.count;j++){v.fromBufferAttribute(px,j).applyMatrix4(tr);n.fromBufferAttribute(nn,j).applyMatrix3(nm).normalize();bin.p.push(v.x,v.y,v.z);bin.n.push(n.x,n.y,n.z)}
   if(g.index){for(let j=0;j<g.index.count;j++)bin.i.push(base+g.index.getX(j))}else for(let j=0;j<px.count;j++)bin.i.push(base+j);
   remove.push(o);
  }else for(const ch of o.children)visit(ch);
 }
 visit(root);
 for(const o of remove){o.parent.remove(o);o.geometry.dispose()}
 for(const [m,b] of bins){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));g.setIndex(b.i);g.computeBoundingSphere();mesh(g,m,root)}
}
export function makeCar(d){
 const g=new T.Group();g.name=d.id;const {L,W,H,r,tw,clear,cab,roofW}=d,half=L/2,hw=W/2;
 const front=half-d.fo,rear=front-d.WB,qr=rear/half,qf=front/half,xs=[-1,qr,0,qf,1];
 const body=M(d.color,.56,.29), dark=M('#111820',.2,.38),rubber=M('#191c20',.05,.87),trim=M('#292c31',.45,.44),chrome=M('#c4ccd2',.85,.23),metal=M('#9299a2',.84,.28),white=M('#fcf9ec',.35,.24),red=M('#9f151d',.26,.24);
 const seatmat=M(d.id==='fleetwood'?'#ac8a74':'#252b31',.04,.79),dashmat=M('#222832',.1,.65);
 const glass=M('#385364',.24,.13,{transparent:true,opacity:.51,depthWrite:false}), glassDark=M('#152a38',.35,.19,{transparent:true,opacity:.72,depthWrite:false});
 const lens=M('#343e48',.52,.18),redlens=M('#861a26',.4,.2);
 const drl=M('#dcefff',.22,.24,{emissive:'#dcefff',emissiveIntensity:.45}),tail=M('#ff3b35',.24,.27,{emissive:'#ff251e',emissiveIntensity:.38}),beams=[drl,tail];
 const accent=d.accent?M(d.accent,.42,.3):trim;
 const yTop=q=>H*profile(xs,d.belt,q);
 const width=q=>hw*profile(xs,d.plan,q);
 const bottom=q=>clear+(d.offroad?.02:.04)*Math.pow(Math.abs(q),6);
 const cross=t=>{t=clamp(t,0,1);return profile([0,.16,.46,.68,.88,1],d.boxy?[.91,.99,1,1,.99,.96]:[.83,.95,1,1,.97,.89],t)};
 const topCrown=q=>Math.min(.065,.043*H)*(d.boxy?.35:1)*Math.max(.45,1-.35*Math.abs(q));
 // Plan-view corner radii and nose rake are separately tuned. The low
 // supercar lights sit on a swept-back prow, unlike upright SUV fascias.
 const frontLean=({huracan:.36,battista:.48,divo:.24,senna:.44,sf90:.40,viper:.30,xe8:.15,f812:.39,ctsv:.10,gtr35:.16,r34:.075,mustang:.13,hellcat:.043,demon:.042,camaro:.18,firebird:.21,charger:.09,urus:.24,range:.07,raptor:.025,wrangler:.01,gladiator:.01,gclass:.017,fleetwood:.022,seville:.055,a6:.13,a8:.12,ae86:.09,modely:.40,tucson:.13,avante:.22,sportage:.11,sorento:.06,seltos:.07,ray:.017,carnival:.06,sonata:.23,santafe:.027,grandeur:.10})[d.id]??.10;
 const backLean=d.boxy||d.pickup||d.offroad?.018:d.cat==='super'?.12:d.mid?.09:.06;
 const endBlend=q=>smooth(clamp((Math.abs(q)-.44)/.56,0,1));
 const rake=(q,t)=>(q>0?frontLean:backLean)*endBlend(q)*Math.pow(clamp(t,0,1),1.7);
 const corner=(q,t)=> (q<0?d.round[0]:d.round[1])*endBlend(q)*(.85+.15*t);
 const shoulder=(q,u)=>{const p=Math.exp(-Math.pow((q-qf)/.24,2))+.68*Math.exp(-Math.pow((q-qr)/.25,2));const edge=(1-u*u)*Math.pow(Math.abs(u),2)*4;return (d.cat==='super'||d.mid?.12:d.cat==='sport'?.072:d.boxy?.016:.045)*p*edge*(1-Math.pow(Math.abs(q),7))};
 const side=(s,q,t,o=0)=>V(s*(width(q)*cross(t)+o),mix(bottom(q),yTop(q),t),q*half-Math.sign(q)*(corner(q,t)+rake(q,t)));
 const top=(q,u,o=0)=>V(u*width(q)*cross(1),yTop(q)+topCrown(q)*(1-u*u)+shoulder(q,u)+o,q*half-Math.sign(q)*(rake(q,1)+corner(q,1)*Math.pow(Math.abs(u),2.7)));
 const end=(s,u,t,o=0)=>V(u*width(s)*cross(t),mix(bottom(s),yTop(s),t)+topCrown(s)*(1-u*u)*Math.pow(clamp(t,0,1),3),s*(half-rake(s,t)-corner(s,t)*Math.pow(Math.abs(u),2.7)-.035*(1-t)**2*(1-u*u)+o));
 const ar=r+(d.offroad?.067:.041);const sidePoly=[[-1,0]];
 // Solve each arch in world coordinates. A curved nose must not drag the
 // actual wheel opening away from the physical axle.
 const atYZ=(z,y,force=null)=>{
  let a=-1,b=1,t=0;
  for(let i=0;i<26;i++){let q=(a+b)/2;t=force??clamp((y-bottom(q))/(yTop(q)-bottom(q)),.005,.985);if(side(1,q,t).z<z)a=q;else b=q}
  let q=(a+b)/2;t=force??clamp((y-bottom(q))/(yTop(q)-bottom(q)),.005,.985);return [q,t]
 };
 const archPoints=axle=>Array.from({length:31},(_,j)=>{let a=Math.PI-j*Math.PI/30;return atYZ(axle+ar*Math.cos(a),r+ar*Math.sin(a))});
 const archPolys=[];
 for(const axle of [rear,front]){
  const arc=archPoints(axle),a=atYZ(axle-ar,0,0),b=atYZ(axle+ar,0,0);archPolys.push([a,...arc,b]);sidePoly.push(a,...arc,b);
 }
 sidePoly.push([1,0],[1,1],[-1,1]);
 const doors=[],wheels=[],headlamps=[];
 const indicators=[-1,1].map(()=>M("#a66b20",.25,.3,{emissive:"#ff9b16",emissiveIntensity:0}));
 const projector=M("#d9e5ed",.35,.22,{emissive:"#fff6e5",emissiveIntensity:0});
 const doorY0=d.offroad?.13:.12,doorY1=.93,doorStart=Math.max(qr+ar/half+.028,cab[0]+(d.doors===2?.01:.035)),doorEnd=Math.min(qf-ar/half-.018,cab[3]-.018);
 const dc=d.doors===4?2:1;
 const doorPolys=Array.from({length:dc},(_,i)=>{let a=mix(doorStart,doorEnd,i/dc)+.008,b=mix(doorStart,doorEnd,(i+1)/dc)-.008;return R(a,doorY0,b,doorY1,.026)});
 const roofA=cab[0],roofB=cab[3];
 const topHoles=[rect(roofA,-.88,roofB,.88)];
 if(d.pickup){topHoles.push(rect(-.94,-.74,roofA-.025,.74))}
 patch(g,body,rect(-1,-1,1,1),(q,u)=>top(q,u),topHoles,.045,true);
 // chassis and sill floor
 box(g,dark,0,clear+.045,(front+rear)*.5,W*.78,.085,d.WB+.33);
 for(const s of [-1,1]){
  patch(g,body,sidePoly,(q,t)=>side(s,q,t),doorPolys,.045,s===-1);
  for(let ax=0;ax<2;ax++){
   const axle=[rear,front][ax],ap=archPolys[ax],arc=ap.slice(1,-1),pa=arc.map(([q,t])=>side(s,q,t,d.clad||d.offroad?.013:.003));
   pipe(g,d.clad||d.offroad?dark:body,pa,d.offroad?.030:d.clad?.019:.011,6);
   patch(g,dark,ap,(q,t)=>side(s,q,t,-tw*.71),[],.06,s===-1);
   if(d.offroad||d.clad){
    // Thick wraparound fender flares, with a width-changing outer lip.
    const mat=d.offroad?dark:trim,outer=ar+(d.offroad?.105:.043),pts=[],idx=[];
    for(let j=0;j<=44;j++){let a=Math.PI-j*Math.PI/44;
     for(let k=0;k<3;k++){let rad=mix(ar,outer,k/2),z=axle+rad*Math.cos(a),y=r+rad*Math.sin(a),[q,t]=atYZ(z,y),v=side(s,q,t,(d.offroad?.082:.026)*Math.sin(Math.PI*k/2));v.y=y;v.z=z;pts.push(v.x,v.y,v.z)}
     if(j<44)for(let k=0;k<2;k++){let n=j*3+k;idx.push(n,n+1,n+3,n+1,n+4,n+3)}
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setIndex(idx);geo.computeVertexNormals();mesh(geo,mat,g);
   }
  }
  if(d.clad||d.offroad)patch(g,dark,rect(qr+ar/half,0,qf-ar/half,.12),(q,t)=>side(s,q,t,.013),[],.055,s===-1);
  else pipe(g,trim,[side(s,qr+ar/half,0.035),side(s,0,.035),side(s,qf-ar/half,.035)],.018,6);
  // The hinged door is a separately cut body panel, not an overlay.
  for(let i=0;i<doorPolys.length;i++){
   const dp=doorPolys[i],[a,,b]=bounds(dp),pivot=side(s,b,.48),hinge=new T.Group(),panel=new T.Group();
   hinge.position.copy(pivot);panel.position.copy(pivot).negate();hinge.add(panel);g.add(hinge);
   patch(panel,body,dp,(q,t)=>side(s,q,t,.001),[],.034,s===-1);
   outline(panel,trim,dp,(q,t)=>side(s,q,t,-.002),.004);
   // Inner door trim moves with the exterior skin.
   patch(panel,seatmat,dp,(q,t)=>side(s,q,t,-.055),[],.065,s===-1);
   let h=side(s,a+(b-a)*.22,.86,.013);box(panel,d.flush?body:d.chrome?chrome:trim,h.x,h.y,h.z,.022,.029,.105);
   doors.push({group:hinge,panel,pivot,side:s,mode:i===0&&d.slider?'slide':d.doorMode||'hinged'});
  }
  // shoulder crease plus model-specific recessed side intake
  const crease=Array.from({length:20},(_,i)=>side(s,mix(-.78,.78,i/19),d.sideCrease==='diamond'?.40+.35*Math.abs(i/19-.45):.77-.10*Math.sin(i/19*Math.PI),.002));
  // Door seam already provides a continuous shoulder contour without a fixed floating trim.
  if(d.sideScoop){
   let p=d.sideScoop==='c'?[[qr+.20,.23],[qr+.38,.41],[qr+.25,.79],[qr+.10,.94],[qr+.38,.88],[qr+.52,.62],[qr+.48,.30]]:
   d.sideScoop==='gill'?[[qf-.33,.25],[qf-.14,.44],[qf-.15,.82],[qf-.30,.65]]:
   d.sideScoop==='senna'?[[qr+.10,.20],[qr+.53,.34],[qr+.63,.78],[qr+.36,.94],[qr+.09,.77]]:
   d.sideScoop==='angular'?[[qr+.18,.19],[qr+.54,.51],[qr+.53,.77],[qr+.15,.67]]:
   [[qr+.10,.25],[qr+.53,.39],[qr+.43,.75],[qr+.10,.83]];
   patch(g,dark,p,(q,t)=>side(s,q,t,.011),doorPolys,.027,s===-1);
   for(const door of doors.filter(x=>x.side===s)){const [a,,b]=bounds(doorPolys[doors.filter(x=>x.side===s).indexOf(door)]);patch(door.panel,dark,p,(q,t)=>side(s,q,t,.011),[rect(-1,-1,a,2),rect(b,-1,1,2)],.027,s===-1);}
   // Intake edge remains flush; no protruding overlapping outline.
   if(d.sideScoop==='gill')for(let j=0;j<3;j++)pipe(g,metal,[side(s,qf-.305+j*.044,.43,.022),side(s,qf-.285+j*.044,.71,.022)],.009,4);
  }
  if(d.sideExhaust){let v=side(s,-.14,.045,-.015);cyl(g,chrome,v.x,v.y+.035,v.z,.044,.27,'z');cyl(g,dark,v.x,v.y+.035,v.z-.14,.033,.014,'z')}
  if(d.steps){const a=side(s,0,.02,.075);box(g,trim,a.x,a.y,a.z,.16,.045,d.WB-2*ar)}
  if(d.panda){
   // Black bumper / rocker section and black lower door insert.
   const band=rect(-.98,0,.98,.29);
   let bandHoles=doorPolys;
   patch(g,dark,band,(q,t)=>side(s,q,t,.006),[...bandHoles,...archPolys],.04,s===-1);
   for(const door of doors.filter(x=>x.side===s)){const i=doors.filter(x=>x.side===s).indexOf(door),[a,,b]=bounds(doorPolys[i]);patch(door.panel,dark,rect(a+.006,.13,b-.006,.29),(q,t)=>side(s,q,t,.010),[],.045,s===-1)}
  }
  if(d.stripeGold||d.vinyl){let mm=d.stripeGold?M('#bd964e',.55,.3):trim;for(let j=0;j<2;j++)pipe(g,mm,Array.from({length:20},(_,i)=>side(s,mix(-.84,.84,i/19),.18+j*.045,.013)),.009,5)}
 }
 // Cabin: roof stations, sloped front/rear windshields, fully 3D side windows.
 const [rb,rr,fr,fb]=cab,roofHeight=q=>H*(1-(d.boxy?.012:.027)*Math.pow((q-(rr+fr)/2)/Math.max(.1,(fr-rr)/2),2));
 const roofHalf=q=>hw*roofW*(1-(d.boxy?.014:.055)*Math.pow(clamp((q-(rr+fr)/2)/Math.max(.1,(fr-rr)/2),-1,1),2));
 const cabTop=q=>q<rr?mix(yTop(rb),roofHeight(rr),smooth(clamp((q-rb)/(rr-rb),0,1))):q>fr?mix(roofHeight(fr),yTop(fb),smooth(clamp((q-fr)/(fb-fr),0,1))):roofHeight(q);
 const cabX=(q,t)=>{let base=width(q)*cross(1)*.89,rf=q<rr?mix(base,roofHalf(rr),clamp((q-rb)/(rr-rb),0,1)):q>fr?mix(roofHalf(fr),base,clamp((q-fr)/(fb-fr),0,1)):roofHalf(q);return mix(base,rf,t)};
 const cside=(s,q,t,o=0)=>V(s*(cabX(q,t)+o),mix(yTop(q)+topCrown(q)*.20,cabTop(q),t),q*half);
 const roof=(q,u,o=0)=>V(u*cabX(q,1),cabTop(q)+topCrown(q)*.85*(1-u*u)+o,q*half);
 const sideCab=rect(rb,0,fb,1);
 const glassStart=rb+(rr-rb)*.30,glassEnd=fb-(fb-fr)*.20;
 // Approximate front/rear quarter panes and B-pillar spacing per body class.
 const breaks=d.doors===4?[glassStart, mix(glassStart,glassEnd,.18),mix(glassStart,glassEnd,.54),mix(glassStart,glassEnd,.92),glassEnd]:[glassStart,mix(glassStart,glassEnd,.30),glassEnd];
 const windows=[];for(let i=0;i<breaks.length-1;i++){let a=breaks[i]+.010,b=breaks[i+1]-.010;if(b-a>.02)windows.push(R(a,.13,b,.88,.025))}
 for(const s of [-1,1]){
  const sideDoors=doors.filter(d=>d.side===s);
  // Split the cabin skin at the actual door seams; frames and glass share the hinge.
  const cuts=sideDoors.map((door,i)=>{const [a,,b]=bounds(doorPolys[i]);return rect(Math.max(rb,a),0,Math.min(fb,b),1)});
  const frame=d.blackRoof?trim:body;
  patch(g,frame,sideCab,(q,t)=>cside(s,q,t),[...windows,...cuts],.025,s===-1);
  for(let i=0;i<cuts.length;i++)patch(sideDoors[i].panel,frame,cuts[i],(q,t)=>cside(s,q,t),windows,.025,s===-1);
  for(const win of windows){
   const [a,,b]=bounds(win);const edges=[a,b,...cuts.flatMap(c=>{const [l,,r]=bounds(c);return [l,r].filter(x=>x>a&&x<b)})].sort((a,b)=>a-b);
   for(let j=0;j<edges.length-1;j++){const l=edges[j],r=edges[j+1],mid=(l+r)/2;const k=cuts.findIndex(c=>{const [x,,y]=bounds(c);return mid>x&&mid<y});const host=k<0?g:sideDoors[k].panel;
    patch(host,glass,win,(q,t)=>cside(s,q,t,-.006),[rect(-1,-1,l,2),rect(r,-1,1,2)],.025,s===-1);
   }
  }
  const frontDoor=sideDoors[sideDoors.length-1], q=Math.min(fb-.045,bounds(doorPolys[doorPolys.length-1])[2]-.035),loc=side(s,q,.99),y=loc.y+.09;
  const host=frontDoor.panel, x=s*(Math.max(Math.abs(loc.x),cabX(q,.25))+.16);
  pipe(host,trim,[V(loc.x,y-.07,loc.z),V(x,y,loc.z-.025)],.019,7);
  ball(host,body,x,y+.025,loc.z-.045,.095,.055,.105);
  ball(host,chrome,x,y+.025,loc.z-.139,.068,.038,.008);
  ball(host,indicators[s<0?0:1],x+s*.087,y+.025,loc.z-.025,.009,.014,.041);
 }
 const frontGlass=R(fr+.014,-.88,fb-.018,.88,.04),backGlass=R(rb+.018,-.86,rr-.014,.86,.035);
 const winholes=[frontGlass,backGlass];let sunroof=null;
 if(d.glassRoof){sunroof=R(rr+.035,-.86,fr-.035,.86,.06);if(fr-rr>.08)winholes.push(sunroof);else sunroof=null}
 patch(g,d.blackRoof||d.vinyl?trim:body,rect(rb,-1,fb,1),roof,winholes,.035,true);
 for(const p of [frontGlass,backGlass,...(sunroof?[sunroof]:[])]){patch(g,p===sunroof?glassDark:glass,p,(q,u)=>roof(q,u,-.012),[],.033,true);outline(g,trim,p,(q,u)=>roof(q,u,.002),.009)}
 // wipers on the windscreen base, and an interior that follows the cabin.
 for(const s of [-1,1])pipe(g,dark,[roof(fb-.039,s*.55,.015),roof(fb-.09,s*.13,.015)],.009,4);
 const floorY=clear+.23,innerZ=(rb+fb)*half/2;
 box(g,seatmat,0,floorY,innerZ,W*.69,.075,(fb-rb)*half*.94);
 const seatZ=mix(rr,fr,.58)*half;
 const seatW=Math.min(.49,W*.27),sh=Math.min(.48,(H-floorY)*.43),sy=floorY+.16;
 for(const s of [-1,1]){
  let x=s*W*.18;
  ball(g,seatmat,x,sy,seatZ,seatW*.49,.095,.23);
  let back=ball(g,seatmat,x,sy+sh*.58,seatZ-.18,seatW*.46,sh*.65,.09);back.rotation.x=-.14;
  ball(g,seatmat,x,sy+sh*1.22,seatZ-.205,seatW*.29,.11,.066);
 }
 if(d.doors===4||d.threeRows){let z=Math.max(-half+.53,mix(rb,rr,.42)*half);ball(g,seatmat,0,sy,z,W*.35,.10,.25);ball(g,seatmat,0,sy+sh*.60,z-.18,W*.34,sh*.57,.09)}
 let dashZ=mix(fr,fb,.60)*half,dashY=Math.min(yTop(fr)+.06,H*.73);
 ball(g,dashmat,0,dashY,dashZ,W*.38,.10,.18);
 box(g,trim,0,sy+.04,seatZ+.16,.17,.15,.65);
 box(g,dark,0,dashY+.07,dashZ-.12,.20,.105,.022);
 let steering=new T.Group();steering.position.set(-W*.18,dashY+.045,dashZ-.23);steering.rotation.x=-.35;g.add(steering);
 mesh(new T.TorusGeometry(.145,.018,9,32),trim,steering);
 box(steering,dashmat,0,0,0,.18,.043,.03);box(steering,dashmat,0,-.06,0,.04,.11,.03);cyl(steering,dashmat,0,0,0,.055,.045,'z');
 // Projected sculpted end fascia. Inserts follow the same curvature as the
 // shell. Intake cores are recessed; trim and optics are individual meshes.
 function fascia(s,items){
  const apertures=items.map(f=>f.p);
  const lampHoles=items.filter(f=>f.kind==='lamp').map(f=>f.p);
  patch(g,body,rect(-1,0,1,1),(u,t)=>end(s,u,t),apertures,.028,s<0);
  const map=(o)=>(u,t)=>end(s,u,t,o);
  // Beveled inside wall between the cut sheet metal and separate lamp /
  // grille backing, so the apertures are genuine openings in the fascia.
  function reveal(p,depth){const pos=[],ind=[];for(let i=0;i<p.length;i++){let a=p[i],b=p[(i+1)%p.length],v=[end(s,a[0],a[1],0),end(s,b[0],b[1],0),end(s,a[0],a[1],depth),end(s,b[0],b[1],depth)];let n=pos.length/3;for(let q of v)pos.push(q.x,q.y,q.z);ind.push(n,n+1,n+2,n+2,n+1,n+3)}let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(ind);geo.computeVertexNormals();mesh(geo,trim,g)}
  const stroke=(p,m,a,r=.009,o=.036)=>{if(o<0&&a.some(([x,y])=>lampHoles.some(h=>spans(h,[],y).some(([l,r])=>x>=l&&x<=r))))return;return pipe(p,m,a.map(([x,y])=>end(s,x,y,o)),r,5)};
  for(const f of items.filter(f=>f.kind!=='lamp')){
   const p=f.p,[a,b,c,e]=bounds(p);reveal(p,-.032);patch(g,dark,p,map(-.032),lampHoles,.035,s<0);
   if(!lampHoles.some(h=>{const [x,y,z,w]=bounds(h);return x<c&&z>a&&y<e&&w>b}))outline(g,f.frame?chrome:trim,p,map(.002),f.frame?.009:.004);
   if(f.kind!=='intake'){
    let gap=f.kind==='gem'?.11:f.kind==='mesh'?.085:.075;
    if(f.kind==='vertical'){for(let x=a+.03;x<c;x+=gap){let pp=p.map(([x,y])=>[y,x]);for(const [l,r] of spans(pp,[],x))stroke(g,chrome,[[x,l+.012],[x,r-.012]],.008,-.012)}}
    else {
     for(let y=b+.025;y<e-.012;y+=gap)for(const [l,r] of spans(p,[],y)){if(r-l<.02)continue;stroke(g,f.kind==='horizontal'?metal:trim,[[l+.008,y],[(l+r)*.5,y],[r-.008,y]],f.kind==='horizontal'?.006:.0035,-.012)}
     if(f.kind==='mesh'||f.kind==='gem'){
      const pp=p.map(([x,y])=>[y,x]);for(let x=a+.035;x<c;x+=gap*(f.kind==='gem'?1.2:1.35))for(const [l,r] of spans(pp,[],x)){if(r-l<.025)continue;stroke(g,f.kind==='gem'?metal:trim,[[x,l+.01],[x,r-.01]],f.kind==='gem'?.007:.0035,-.009)}
     }
    }
   }
  }
  for(const f of items.filter(f=>f.kind==='lamp')){
   const p=f.p,[a,b,c,e]=bounds(p),cx=(a+c)/2,cy=(b+e)/2,w=c-a,h=e-b,ss=cx<0?-1:1,lit=f.red?tail:drl;
   reveal(p,-.006);patch(g,f.red?redlens:lens,p,map(.001),[],.026,s<0);outline(g,trim,p,map(.004),.004);
   let line=[],lines=[],kind=f.sig;
   if(Math.abs(cx)>.12){const yy=b+h*.24;const intervals=spans(p,[],yy);if(intervals.length){const [lo,hi]=intervals[0];const u=mix(lo,hi,cx<0?.25:.75);const v=end(s,u,yy,.012);ball(g,indicators[cx<0?0:1],v.x,v.y,v.z,Math.min(.045,(hi-lo)*hw*.18),Math.min(.018,h*(yTop(s)-clear)*.12),.012);}}
   if(!f.red){const v=end(s,cx,cy,.013);ball(g,projector,v.x,v.y,v.z,Math.min(.045,w*hw*.19),Math.min(.027,h*(yTop(s)-clear)*.20),.013);}
   const xy=(xx,yy)=>[mix(a,c,ss<0?1-xx:xx),mix(b,e,yy)];
   const ln=(...pts)=>pts.map(([x,y])=>xy(x,y));
   if(kind==='round'||kind==='racetrack'){
    let inner=p.map(([x,y])=>[mix(cx,x,.77),mix(cy,y,.73)]);outline(g,lit,inner,map(.010),f.red?.008:.007);
    if(kind==='round'&&!f.red){const v=end(s,cx,cy,.016);ball(g,projector,v.x,v.y,v.z,w*hw*.21,h*(yTop(s)-clear)*.23,.018)}
   }else{
    if(kind==='y')lines=[ln([.10,.76],[.48,.46],[.90,.85]),ln([.48,.46],[.48,.19])];
    else if(kind==='L'||kind==='c'||kind==='boomerang')lines=[ln([.13,.79],[.82,.79],[.88,.23],...(kind==='c'?[[.25,.21]]:[]))];
    else if(kind==='H')lines=[ln([.20,.16],[.20,.85]),ln([.80,.16],[.80,.85]),ln([.20,.51],[.80,.51])];
    else if(kind==='vertical')lines=[ln([.55,.12],[.55,.89])];
    else if(kind==='three'||kind==='four'||kind==='double'){
     let n=kind==='three'?3:kind==='four'?4:2;
     for(let j=0;j<n;j++){let x=(j+.5)/n;lines.push(ln([x-.055,.30],[x+.055,.78]))}
    }else if(kind==='grid'){for(let j=0;j<6;j++)lines.push(ln([(j+.25)/6,.35],[(j+.78)/6,.35]),ln([(j+.25)/6,.65],[(j+.78)/6,.65]))}
    else if(kind==='rect')lines=[ln([.12,.30],[.88,.30],[.88,.75],[.12,.75],[.12,.30])];
    else lines=[ln([.07,.58],[.93,.58])];
    // Clip all LED paths to their real polygon rather than bbox corners.
    for(const l of lines)for(let k=0;k<l.length-1;k++){
     const a1=l[k],b1=l[k+1],pts=[];let seg=[];
     for(let j=0;j<=15;j++){let u=mix(a1[0],b1[0],j/15),t=mix(a1[1],b1[1],j/15),inside=spans(p,[],t).some(([lo,hi])=>u>=lo+.008&&u<=hi-.008);if(inside)seg.push([u,t]);else if(seg.length){pts.push(seg);seg=[]}}
     if(seg.length)pts.push(seg);for(let seg of pts)if(seg.length>1)stroke(g,lit,seg,Math.min(.011,h*(yTop(s)-clear)*.12),.012);
    }
   }
  }
 }
 const fas=FACES[d.style];fascia(1,fas.front);fascia(-1,fas.rear);
 if(d.panda)for(const s of [-1,1])patch(g,dark,rect(-.99,0,.99,.36),(u,t)=>end(s,u,t,.004),fas[s===1?'front':'rear'].map(f=>f.p),.035,s<0);
 // Small lettering plates are the only raster material; all bodywork and
 // lighting geometry above remains sculpted. There are no borrowed logos.
 if(typeof document!=='undefined'){
  const badge=(s,u,t,label,w,h,col='#dde2e7')=>{
   const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const ctx=canvas.getContext('2d');if(!ctx)return;
   ctx.clearRect(0,0,512,128);ctx.fillStyle=col;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 86px Arial, sans-serif';ctx.fillText(label,256,65,500);
   const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
   const mat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,side:T.FrontSide,polygonOffset:true,polygonOffsetFactor:-2});const tag=new T.Mesh(new T.PlaneGeometry(w,h),mat);
   const x=end(s,u+.002*s,t).sub(end(s,u-.002*s,t)).normalize(),y=end(s,u,t+.002).sub(end(s,u,t-.002)).normalize(),z=x.clone().cross(y).normalize();y.copy(z.clone().cross(x));
   tag.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));tag.position.copy(end(s,u,t,.030));tag.renderOrder=5;g.add(tag);
  };
  // Tail nameplates and distinctive full-width front lettering.
  const rearLabel=({huracan:'LAMBORGHINI',battista:'BATTISTA',divo:'BUGATTI',senna:'McLAREN',sf90:'FERRARI',viper:'VIPER',xe8:'JAGUAR',f812:'FERRARI',ctsv:'V',gtr35:'GT-R',r34:'GT-R',mustang:'GT',hellcat:'SRT',demon:'SRT',camaro:'ZL1',firebird:'TRANS AM',charger:'DODGE',urus:'LAMBORGHINI',range:'RANGE ROVER',raptor:'FORD',wrangler:'JEEP',gladiator:'JEEP',gclass:'G 63',fleetwood:'CADILLAC',seville:'SEVILLE',a6:'A6',a8:'A8',ae86:'TRUENO',modely:'TESLA',tucson:'TUCSON',avante:'AVANTE',sportage:'SPORTAGE',sorento:'SORENTO',seltos:'SELTOS',ray:'RAY',carnival:'CARNIVAL',sonata:'SONATA',santafe:'SANTA FE',grandeur:'GRANDEUR'})[d.id];
  if(rearLabel)badge(-1,0,d.id==='range'?.57:d.cat==='super'?.52:.45,rearLabel,Math.min(.65,.075*rearLabel.length),.055);
  if(d.id==='raptor')badge(1,0,.62,'F O R D',.90,.125,'#b9c0c7');
  if(d.id==='range')badge(1,0,.97,'RANGE ROVER',.77,.062,'#abb2b8');
  if(d.id==='wrangler'||d.id==='gladiator')badge(1,0,.98,'JEEP',.23,.048);
 }

 // Front splitter and rear diffuser plus plate mount (no source brand artwork).
 for(const s of [-1,1]){
  const a=[];for(let i=0;i<=20;i++)a.push(end(s,mix(-.91,.91,i/20),.055,.015));
  pipe(g,d.accent?accent:trim,a,d.cat==='super'?.021:.015,6);
 }
 if(d.offroad){
  for(const s of [-1,1]){
   const v=end(s,0,.10,.047),m=d.id==='gclass'?trim:dark;box(g,m,0,v.y,v.z,W*.93,.13,.20);
   if(s===1&&d.id!=='gclass')for(const side of [-1,1]){let t=end(1,side*.34,.13,.14);let tor=mesh(new T.TorusGeometry(.041,.009,6,16),red,g);tor.position.copy(t);tor.rotation.y=Math.PI/2}
  }
 }
 if(d.cat==='super'||d.mid){
  for(const s of [-1,1]){const a=qr+ar/half+.014,b=qf-ar/half-.014;if(a<b)patch(g,d.accent?accent:dark,R(a,.03,b,.12,.02),(q,t)=>side(s,q,t,.026),[],.035,s===-1)}
 }
 if(d.cat==='super'||d.mid||d.wing==='high'||d.wing==='tower'){
  for(let i=-3;i<=3;i++){let x=i*W*.104;box(g,trim,x,clear+.032,-half+.23,.024,.085,.24)}
 }
 const concealedExhaust=new Set(['ray','avante','sonata','tucson','seltos','sorento','santafe','sportage','carnival','grandeur','fleetwood','seville','range','modely','raptor','wrangler','gladiator']);
 if(!d.ev&&!d.sideExhaust&&!concealedExhaust.has(d.id)){
  let n=['huracan','gtr35','r34','f812','ctsv','mustang','camaro','urus','gclass'].includes(d.id)?4:2;
  for(let j=0;j<n;j++){
   let u=(j<n/2?-1:1)*(.57+.15*(j%(n/2))),v=end(-1,u,.12,0);
   // Tips end flush with the diffuser rather than hanging behind the car.
   cyl(g,chrome,v.x,v.y,v.z+.029,.038,.073,'z');
   cyl(g,dark,v.x,v.y,v.z-.010,.028,.008,'z');
  }
 }
 // Hood and rear deck surface detailing follows the exact hood profile.
 const hood0=fb+.028,hood1=.94;
 if(hood1>hood0+.07){
  for(const s of [-1,1]){
   let u=d.boxy?.74:.62;pipe(g,body,Array.from({length:14},(_,i)=>top(mix(hood0,hood1,i/13),s*u,.009)),.009,4);
   if(d.hood==='vents'||d.hood==='gills'||d.hood==='ridge'){
    let a=mix(hood0,hood1,.19),b=mix(hood0,hood1,.56);const p=[[a,s*.23],[b,s*.30],[b-.065,s*.43],[a,s*.42]];
    patch(g,d.hood==='ridge'?body:dark,p,(q,u)=>top(q,u,.009),[],.032,true);
    if(d.hood!=='ridge')for(let j=0;j<4;j++)pipe(g,trim,[top(mix(a,b,j/4),s*.27,.017),top(mix(a,b,j/4),s*.40,.017)],.008,4)
   }
  }
  if(d.hood==='scoop'||d.hood==='demon'||d.hood==='shaker'){
   const q=mix(hood0,hood1,.42),z=q*half,y=top(q,0).y;let o=box(g,body,0,y+.045,z,d.hood==='demon'?.61:.41,.105,.39);o.rotation.x=-.06;box(g,dark,0,y+.054,z+.199,d.hood==='demon'?.55:.34,.060,.023);
  }
  if(d.popups)for(const s of [-1,1]){let q=.87,u=s*.65,v=top(q,u,.012);box(g,body,v.x,v.y+.04,v.z,.27,.09,.26);const h=box(g,lens,v.x,v.y+.067,v.z+.12,.22,.10,.018);box(g,drl,h.position.x,h.position.y,h.position.z+.01,.19,.055,.012)}
  if(d.stripes)for(const s of [-1,1])patch(g,white,rect(hood0,s*.14-.09,hood1,s*.14+.09),(q,u)=>top(q,u,.013),[],.065,true);
 }
 if(d.mid){
  const a=-.93,b=rb-.015;
  if(b>a+.02){const p=R(a,-.56,b,.56,.03);patch(g,dark,p,(q,u)=>top(q,u,.013),[],.045,true);for(let i=0;i<7;i++)pipe(g,trim,[top(mix(a,b,i/7),-.50,.023),top(mix(a,b,i/7),.50,.023)],.012,5)}
 }
 if(d.pickup){
  let a=-.94,b=rb-.025,z=(a+b)*half/2,len=(b-a)*half,bedY=Math.max(clear+.40,r+.08);
  box(g,dark,0,bedY,z,W*.69,.065,len);for(const s of [-1,1]){box(g,body,s*W*.38,bedY+.15,z,.093,.33,len);for(let j=0;j<4;j++)box(g,trim,s*W*(.1+j*.064),bedY+.042,z,.023,.017,len*.91)}
  box(g,body,0,bedY+.15,-half+.11,W*.76,.33,.10);box(g,dark,0,bedY+.15,b*half,W*.72,.32,.06);
 }
 if(d.wing){
  const q=d.wing==='roof'?rr+.012:-.91,v=d.wing==='roof'?roof(q,0):top(q,0),h={lip:.045,split:.078,high:.28,tower:.47,mid:.20,roof:.035}[d.wing]||.05;
  const wh=W*(d.wing==='tower'?.96:d.wing==='roof'?.88:.91),wz=v.z-(d.wing==='roof'?.10:.015),wy=v.y+h;
  if(h>.12)for(const s of [-1,1]){let p=V(s*wh*.30,wy,wz);pipe(g,trim,[top(-.79,s*.53,.015),V(p.x,p.y-.055,p.z+.075),p],.037,7)}
  let aero=box(g,d.wing==='lip'?body:trim,0,wy,wz,wh,.038,d.wing==='tower'?.29:.20);aero.rotation.x=-.115;
  if(h>.12)for(const s of [-1,1])box(g,d.accent?accent:trim,s*wh*.5,wy+.005,wz,.032,.12,.30);
 }
 if(d.rails)for(const s of [-1,1]){const a=rr+.04,b=fr-.04;let pts=Array.from({length:12},(_,i)=>roof(mix(a,b,i/11),s*.80,.050));pipe(g,trim,pts,.026,8);for(const q of [a,b]){let v=roof(q,s*.8,.018);box(g,trim,v.x,v.y,v.z,.06,.053,.11)}}
 // Off-road external hinges, spare wheel, running boards and rugged bumpers.
 if(d.offroad)for(const s of [-1,1])for(const q of [doorEnd-.035,doorStart+.04])for(const t of [.40,.80]){let v=side(s,q,t,.024);box(g,trim,v.x,v.y,v.z,.035,.045,.105)}
 // True tyre cross sections, rim dish, individual spokes, rotors, static caliper.
 function tyre(parent,x,y,z,isFront,s,rrad=r,twidth=tw,spare=false){
  let steer=new T.Group();steer.position.set(x,y,z);parent.add(steer);let spin=new T.Group();steer.add(spin);
  const dis=rrad,rrim=rrad*(d.offroad?.60:.73),h=twidth/2;
  const profile=[[rrim,-h*.78],[rrad*.91,-h*.96],[rrad*.98,-h*.74],[rrad,-h*.45],[rrad,h*.45],[rrad*.98,h*.74],[rrad*.91,h*.96],[rrim,h*.78],[rrim,-h*.78]].map(([x,y])=>new T.Vector2(x,y));
  let tg=new T.LatheGeometry(profile,48);tg.rotateZ(-Math.PI/2);mesh(tg,rubber,spin);
  const boltMat=d.id==='firebird'?M('#b9984e',.65,.3):metal;
  // spare uses local X as axis, entire group rotated below
  cyl(spin,trim,0,0,0,rrim*.97,twidth*.83,'x');
  let out=s*(h*.83),ring=mesh(new T.TorusGeometry(rrim*.92,.013,7,48),boltMat,spin);ring.rotation.y=Math.PI/2;ring.position.x=out;
  cyl(spin,metal,s*h*.38,0,0,rrim*.77,.025,'x');
  const n=d.spokes||7;
  for(let i=0;i<n;i++){let a=i*2*Math.PI/n,rot=new T.Group();rot.rotation.x=a;spin.add(rot);
   let spoke=box(rot,boltMat,out*.89,rrim*.53,0,.036,rrim*.76,d.offroad?.063:n>8?.026:.042);spoke.rotation.x=.12;
   if(n===5&&!d.offroad){let sp=box(rot,boltMat,out*.84,rrim*.54,.047,.032,rrim*.62,.025);sp.rotation.x=-.15}
  }
  cyl(spin,boltMat,out,0,0,rrim*.25,.035,'x');
  for(let i=0;i<5;i++){let a=i*2*Math.PI/5;cyl(spin,dark,out+s*.02,rrim*.16*Math.cos(a),rrim*.16*Math.sin(a),.011,.015,'x',8)}
  box(steer,d.cat==='super'||d.cat==='sport'?red:dark,s*h*.50,rrim*.48,rrim*.38,.062,.105,.071);
  if(d.offroad){for(let i=0;i<24;i++){let a=i*2*Math.PI/24,bb=new T.Group();bb.rotation.x=a;spin.add(bb);box(bb,rubber,0,rrad*.994,0,twidth*.79,.019,.041);box(bb,rubber,twidth*.32,rrad*.96,.03,twidth*.20,.025,.049)}}
  if(!spare)wheels.push({steer,spin,isFront});
  return steer;
 }
 for(const z of [rear,front])for(const s of [-1,1])tyre(g,s*(hw-tw*.50+.016),r,z,z===front,s);
 if(d.spare){let t=tyre(g,0,Math.max(.66,H*.43),-half-.12,false,1,r*.91,tw*.87,true);t.rotation.y=Math.PI/2}
 if(d.chrome)for(const s of [-1,1])pipe(g,chrome,Array.from({length:20},(_,i)=>side(s,mix(-.93,.93,i/19),.72,.011)),.010,5);
 g.updateMatrixWorld(true);
 const moving=new Set([...doors.map(d=>d.group),...wheels.map(w=>w.steer),steering]);
 batch(g,moving);batch(steering);
 for(const d of doors)batch(d.group);
 for(const w of wheels){batch(w.steer,new Set([w.spin]));batch(w.spin)}
 g.updateMatrixWorld(true);
 const eye=V(-W*.18,Math.min(H-.13,sy+sh+.12),seatZ+.04);
 let angle=0;
 const update=(dt,state={})=>{
  angle-=(state.rolling?2.5:0)*dt/Math.max(.2,r);steering.rotation.z=-(state.steer||0)*1.65;
  for(const w of wheels){w.steer.rotation.y=w.isFront?(state.steer||0)*.58:0;w.spin.rotation.x=angle}
  for(const d of doors){const a=state.doorAmount||0;d.group.position.copy(d.pivot);d.group.rotation.set(0,0,0);if(d.mode==='slide'){d.group.position.x+=d.side*a*.13;d.group.position.z-=a*.58}else if(d.mode==='butterfly'){d.group.rotation.x=a*.85;d.group.rotation.y=-d.side*a*.67}else d.group.rotation.y=-d.side*a*1.02}
  drl.emissiveIntensity=state.lights?2.0:.27;tail.emissiveIntensity=state.lights?2.2:.23;projector.emissiveIntensity=state.lights?4:0;
  const blink=Math.floor((state.time||0)*2)%2===0; indicators.forEach((m,i)=>m.emissiveIntensity=blink&&(state.signal==='hazard'||state.signal===(i===0?'left':'right'))?4:0);
 };
 return {g,body,doors,wheels,beams,eye,target:V(eye.x,eye.y-.065,half+8),L,W,H,update,setColor:c=>body.color.set(c)};
}

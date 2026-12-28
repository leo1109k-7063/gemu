// Procedural human face and scalp V4 — original meshes and pixel-generated material maps.
// No downloaded models, textures, images, scans, or animation clips.
// Coordinate system: metres, +Y up, +Z forward. The face UV seam is behind the skull.
import * as T from '../landing/vendor/three.module.min.js';
const PI=Math.PI, TAU=2*PI, cache=new Map(), texCache=new Map();
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)), mix=(a,b,t)=>a+(b-a)*t;
const sm=t=>{t=clamp(t);return t*t*(3-2*t);}, G=(x,s)=>Math.exp(-((x/s)**2));
const seed=(x,y,s=0)=>{let n=Math.imul(x+8192,374761393)+Math.imul(y+8192,668265263)+Math.imul(s+937,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
function noise(x,y,s=0){let i=Math.floor(x),j=Math.floor(y),a=sm(x-i),b=sm(y-j);return mix(mix(seed(i,j,s),seed(i+1,j,s),a),mix(seed(i,j+1,s),seed(i+1,j+1,s),a),b);}
function get(key,fn){if(!cache.has(key))cache.set(key,fn());return cache.get(key);}
function spline(rows,y){
 let k=0;while(k<rows.length-2&&y>rows[k+1][0])k++;
 const a=rows[k],b=rows[k+1],p=rows[Math.max(0,k-1)],q=rows[Math.min(rows.length-1,k+2)],h=b[0]-a[0],t=clamp((y-a[0])/h);
 return a.slice(1).map((v,i)=>{const j=i+1,d=(b[j]-v)/h,d0=(b[j]-p[j])/(b[0]-p[0]),d1=(q[j]-v)/(q[0]-a[0]);const m0=d*d0>0?Math.sign(d)*Math.min(Math.abs(d0),3*Math.abs(d)):0,m1=d*d1>0?Math.sign(d)*Math.min(Math.abs(d1),3*Math.abs(d)):0;return (2*t*t*t-3*t*t+1)*v+(t*t*t-2*t*t+t)*h*m0+(-2*t*t*t+3*t*t)*b[j]+(t*t*t-t*t)*h*m1;});
}
function surf(rows,cols,fn,reverse=false,morph=false){
 const pos=[],uv=[],col=[],morphPos=[],idx=[];
 for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
  const r=fn(i/rows,j/cols);pos.push(...r.p);uv.push(...(r.uv||[j/cols,i/rows]));if(r.c)col.push(...r.c);if(morph)morphPos.push(...(r.closed||r.p));
 }
 for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
  const a=i*(cols+1)+j,b=a+cols+1;
  if(reverse)idx.push(a,b,a+1,b,b+1,a+1);else idx.push(a,a+1,b,b,a+1,b+1);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(col.length===pos.length)g.setAttribute('color',new T.Float32BufferAttribute(col,3));else{const w=new Float32Array(pos.length).fill(1);g.setAttribute('color',new T.Float32BufferAttribute(w,3));}
 g.setIndex(idx);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();g.userData.grid={rows,cols,reverse};
 // Smooth the UV seam for closed cylindrical surfaces.
 const n=g.attributes.normal;
 for(let i=0;i<=rows;i++){const a=i*(cols+1),b=a+cols;if(Math.hypot(pos[a*3]-pos[b*3],pos[a*3+1]-pos[b*3+1],pos[a*3+2]-pos[b*3+2])<.00001){const v=new T.Vector3(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z);}}
 if(morph){g.morphAttributes.position=[new T.Float32BufferAttribute(morphPos,3)];}
 return g;
}
// y, half-width, forward radius from centre, back radius from centre, depth centre.
// A narrower mandible; forehead, temporal bone and cranial vault have distinct profiles.
// V4.3: the V4.2 front-face planes had been pulled back too far (flat/sunken midface with a
// beak-like nose). The forward radii and depth centres are restored through forehead, brow,
// cheek, mouth and chin so the side profile sweeps in one soft convex curve, the chin keeps
// the shorter V4.2 mandible but sits forward again, and the occipital volume still peaks at
// eye level then tapers into the nape.
const SHAPE=[
 [-.064,.0010,.003,.003,.039],[-.058,.026,.032,.030,.030],
 [-.049,.047,.052,.066,.024],[-.036,.062,.064,.064,.014],
 [-.016,.071,.071,.066,.004],[.004,.075,.071,.078,-.004],
 [.026,.079,.078,.088,-.008],[.048,.079,.086,.098,-.010],
 [.072,.078,.089,.099,-.012],[.095,.080,.091,.097,-.012],
 [.117,.077,.087,.091,-.013],[.139,.063,.077,.078,-.014],
 [.156,.041,.048,.052,-.014],[.166,.019,.025,.027,-.014],[.171,.0005,.001,.001,-.014]
];
const Y_BOTTOM=-.064, Y_TOP=.171;
export function identity(desc){
 const h=(desc.hair.color>>>0)^((desc.hair.style||'').split('').reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619),2166136261));
 return (Math.abs(h+(desc.height*100|0)*17+(desc.build==='sturdy'?31:desc.build==='slim'?7:0))%4)+(desc.frame==='f'?4:0);
}
function profile(y,id){
 let [rx,rz,bz,zc]=spline(SHAPE,clamp(y,Y_BOTTOM,Y_TOP));const f=id>=4,k=id%4;
 const jaw=1-sm((y+.014)/.076);rx*= (f?.96:1)*(1+(k-1.5)*.022)*(1+jaw*((f?-.065:.020)+(k-1.5)*.032));
 rz*=1+(k-1.5)*.025;bz*=1+(k-1.5)*.018;
 return [rx,rz,bz,zc];
}
const eyeCenter=(id,side)=>side*(.0325+(id%4-1.5)*.0010);
const eyeY=(id,side)=>.054+(id>=4?.001:0)+side*(id%4-1.5)*.00030;
// Midline nose projection (metres) from columella base up to nasion.
// V4.3: a softer, shorter dorsum grown from the restored face plane — the bridge starts at
// the sellion (upper-lid level), rises evenly to a rounded tip and turns back under the alae.
const NOSE_RIDGE=[[-.014,0],[-.010,.0035],[-.006,.0125],[-.002,.0170],[.002,.0215],[.006,.0235],[.010,.0228],[.015,.0198],[.020,.0170],[.027,.0138],[.035,.0102],[.044,.0062],[.052,.0020],[.058,0]];
function noseRidge(x,y,k,f){
 const h=spline(NOSE_RIDGE,clamp(y,-.014,.058))[0]*(f?.86:1);
 const w=mix(.0155+k*.0005,.0115+k*.0005,sm(clamp((y-.006)/.044,0,1)))*(f?.93:1);
 return h*Math.exp(-((Math.abs(x)/w)**2));
}
function faceFeatures(x,y,id){
 const f=id>=4,k=id%4,ax=Math.abs(x),cx=Math.abs(eyeCenter(id,1)),ey=eyeY(id,Math.sign(x)||1);
 const cheek=G(ax-.047,.025)*G(y-.023,.026),temple=G(ax-.066,.014)*G(y-.074,.024);
 const orbit=G(ax-cx,.020)*G(y-ey,.0155);
 const innerEye=G(ax-(cx-.015),.007)*G(y-ey,.011);
 const brow=G(ax-.032,.028)*G(y-.076,.0125);
 const glabella=.0038*G(x,.013)*G(y-.076,.011);
 const forehead=.0022*G(x,.050)*G(y-.104,.030);
 // Sellion sits at the upper-lid level with only a soft dip; the V4.2 notch at .044 was cut too deep.
 const nasion=-.0015*G(x,.012)*G(y-.057,.010);
 // Soft projecting nose: dorsum, rounded tip, alar wings with a crease instead of a flat patch.
 const nose=noseRidge(x,y,k,f);
 const tipRound=(f?.0022:.0026)*G(x,.015)*G(y-.006,.009);
 const alae=(f?.0080:.0094+k*.0004)*G(ax-.0138,.0068)*G(y-.0005,.0082)-.0040*G(ax-.0202,.0038)*G(y+.001,.008);
 const snout=.0032*G(x,.027)*G(y+.004,.016);
 const philtrum=.0016*G(ax-.0045,.0028)*G(y+.010,.008)-.0022*G(x,.0030)*G(y+.011,.007);
 const mouth=.0100*G(x,.030)*G(y+.020,.014);
 const chin=(f?.0074:.0094)*G(x,.031)*G(y+.049,.016);
 const underlip=-.0042*G(x,.020)*G(y+.035,.007);
 const foldX=.019+Math.max(0,-y)*.42;
 const ns=-.0022*G(ax-foldX,.0042)*G(y+.012,.017);
 // Mandible border: a soft ridge from the gonion up to the chin, with the submandibular
 // plane falling away just under it so the jawline reads instead of blending into the neck.
 const yJ=-.050+.026*sm(clamp(ax/.056,0,1));
 const jawEdge=.0024*G(y-yJ,.0075)*sm((ax+.006)/.022);
 const subJaw=-.0020*G(y-(yJ-.017),.011)*sm((ax-.004)/.028);
 return .0115*cheek-.0040*temple-.0135*orbit-.0026*innerEye+(f?.0040:.0062)*brow+glabella+forehead+nasion+nose+tipRound+alae+snout+philtrum+mouth+chin+underlip+ns+jawEdge+subJaw;
}
export function faceZ(x,y,id){
 const [r,d,,c]=profile(y,id),co=Math.sqrt(Math.max(0,1-(x/Math.max(r,.0001))**2));
 // flatter front plane than an ellipsoid, smoothly turns at the cheekbone
 const base=c+d*Math.pow(co,.72);
 return base+Math.pow(co,1.5)*faceFeatures(x,y,id);
}
function point(y,a,id){
 const [r,d,b,c]=profile(y,id),cs=Math.cos(a),x=r*Math.sin(a);
 return [x,y,cs>=0?c+d*Math.pow(cs,.72)+Math.pow(cs,1.5)*faceFeatures(x,y,id):c+b*cs];
}
export function realisticHead(id,low=false){
 return get('head'+id+low,()=>surf(low?28:94,low?44:128,(v,u)=>{
  const y=mix(Y_BOTTOM,Y_TOP,v),a=(u-.5)*TAU,p=point(y,a,id),x=p[0],front=Math.max(0,Math.cos(a));
  const orbital=G(Math.abs(x)-.034,.019)*G(y-.055,.016)*front;
  const jaw=G(y+.048,.017)*Math.max(0,front),chin=G(x,.025)*G(y+.047,.012);
  const s=1-.048*orbital-.025*jaw+.014*chin;
  return {p,c:[s,s,s]};
 }));
}
// Raw, deterministic image generation; no network or external assets.
function makeTex(w,h,fn,srgb=false){
 const data=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const vals=fn(x,y,(x+.5)/w,(y+.5)/h),i=(y*w+x)*4;
  data[i]=Math.round(clamp(vals[0])*255);data[i+1]=Math.round(clamp(vals[1]??vals[0])*255);data[i+2]=Math.round(clamp(vals[2]??vals[0])*255);data[i+3]=255;
 }
 const t=new T.DataTexture(data,w,h,T.RGBAFormat,T.UnsignedByteType);
 t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping;t.needsUpdate=true;return t;
}
/** Face tint, roughness and microscopic pore height share UVs. 512x512; four styles cached. */
export function faceMaps(id,hasBeard=false){
 const key='face'+(id>=4?'f':'m')+(id%2)+(hasBeard?'b':'');
 if(texCache.has(key))return texCache.get(key);
 const female=id>=4,s=id%2;
 const map=makeTex(512,512,(i,j,u,v)=>{
  const y=mix(Y_BOTTOM,Y_TOP,v),a=(u-.5)*TAU,[rx]=profile(y,id),x=Math.sin(a)*rx,fr=Math.max(0,Math.cos(a))**2,ax=Math.abs(x);
  const mottling=(noise(i/26,j/26,9+s)-.5)*.040+(noise(i/5,j/5,13)-.5)*.018;
  const cheek=G(ax-.046,.021)*G(y-.020,.026)*fr;
  const nose=G(x,.022)*G(y-.002,.015)*fr;
  const eye=G(ax-.033,.023)*G(y-.052,.012)*fr;
  const beard=(female?0:hasBeard?.145+s*.018:.026+s*.012)*(G(ax-.029,.039)*G(y+.037,.021)+.58*G(x,.028)*G(y+.011,.009))*fr;
  const freckles=(seed(i,j,5+s)>.968&&y>.005&&y<.036&&fr>.5?(.025+s*.028):0);
  const jaw=G(y+.054,.021)*fr*.028;
  const noseWing=G(ax-.019,.008)*G(y+.001,.011)*fr*.046;
  const fold=G(ax-(.020+Math.max(0,-y)*.42),.0045)*G(y+.011,.015)*fr*.038;
  const r=.974+mottling-.042*eye-.016*beard-jaw-freckles-noseWing-fold;
  const g=.966+mottling-.043*cheek-.035*nose-.067*eye-beard-jaw-freckles*1.35-noseWing-fold;
  const b=.961+mottling-.055*cheek-.046*nose-.044*eye-beard*.63-jaw*.8-freckles*1.65-noseWing-fold;
  return [r,g,b];
 },true);
 const rough=makeTex(256,256,(i,j,u,v)=>{
  const y=mix(Y_BOTTOM,Y_TOP,v),a=(u-.5)*TAU,[rx]=profile(y,id),x=rx*Math.sin(a),fr=Math.max(0,Math.cos(a));
  const shine=(G(x,.021)*G(y-.034,.060)+.5*G(x,.045)*G(y-.108,.033))*fr;
  const q=.62-.20*shine+(noise(i/5,j/5,3)-.5)*.085;return [q,q,q];
 });
 const bump=makeTex(512,512,(i,j,u,v)=>{
  const n=noise(i/2.3,j/2.3,23),micro=seed(i,j,31),large=noise(i/12,j/12,4);
  const q=.5+.10*(n-.5)+.07*(micro-.5)+.10*(large-.5)-(micro>.935?.10:0);return [q,q,q];
 });
 const result={map,rough,bump};texCache.set(key,result);return result;
}
export function bodyMaps(){
 if(texCache.has('body'))return texCache.get('body');
 const map=makeTex(128,256,(i,j)=>{const d=.97+(noise(i/25,j/27,17)-.5)*.035+(seed(i,j,22)-.5)*.009;return [d,d*.994,d*.986];},true);
 const bump=makeTex(128,256,(i,j)=>{const d=.5+(noise(i/2,j/2,31)-.5)*.20+(seed(i,j,55)-.5)*.12;return [d,d,d];});
 const o={map,bump};texCache.set('body',o);return o;
}
function aperture(id,side,q){
 const cx=eyeCenter(id,side),cy=eyeY(id,side),f=id>=4,k=id%4;
 const w=.0160+(k-1.5)*.00045;
 const x=cx+w*q,corner=cy+side*q*(.0013+(f?.0007:0)),shape=Math.pow(Math.max(0,1-q*q),.72);
 const upper=corner+shape*(.0056+(f?.0008:0)+k*.00020);
 const lower=corner-shape*(.0038+(f?.0003:0));
 const closed=corner-shape*.0025;
 return {x,upper,lower,closed,w,cx,cy,shape};
}
function globeZ(x,y,id,side){
 const cx=eyeCenter(id,side),cy=eyeY(id,side),q=(x-cx)/.017;
 return faceZ(x,y,id)+.0012+.0024*Math.pow(Math.max(0,1-q*q-((y-cy)/.013)**2),1.1);
}
/** Iris fibres are generated as a mapped color image, clipped by the actual almond aperture. **/
export function irisTexture(color=0x3b2d21){
 const key='iris'+color;if(texCache.has(key))return texCache.get(key);
 const c=new T.Color(color);c.convertLinearToSRGB();const rgb=[c.r,c.g,c.b];
 const t=makeTex(256,128,(i,j,u,v)=>{
  const x=(u-.5)*.032,y=(v-.5)*.018,rad=Math.hypot(x,y),ang=Math.atan2(y,x),r=rad/.0070;
  const shadow=G(y-.006,.003)*.07,corner=Math.pow(Math.abs(x)/.016,3);
  if(rad<.0026)return [.026,.022,.021];
  if(r<1){
   const spoke=.60+.18*Math.sin(ang*83+Math.sin(r*19)*1.4)+.11*Math.sin(ang*131+r*14)+.10*Math.sin(ang*47+r*31);
   const ring=1-.40*sm((r-.82)/.18),inner=.58+sm((r-.42)/.20)*.42;
   return rgb.map(k=>clamp((k*.95+.075)*(.72+spoke*.60)*ring*inner));
  }
  const veins=(noise(i/15,j/2,5)>.75?.010*corner:0),s=.865-.10*corner-shadow;
  return [s+.030,s-.024-veins,s-.040-veins];
 },true);texCache.set(key,t);return t;
}
export function eyeGlobe(id,side){
 return get('globe'+id+side,()=>surf(16,40,(v,u)=>{
  const q=u*2-1,e=aperture(id,side,q),y=mix(e.lower,e.upper,v),z=globeZ(e.x,y,id,side);
  return {p:[e.x,y,z],closed:[e.x,e.closed,z-.002],uv:[.5+(e.x-e.cx)/.032,.5+(y-e.cy)/.018]};
 },false,true));
}
export function eyelid(id,side,upper){
 return get('lid'+id+side+upper,()=>surf(12,44,(v,u)=>{
  const q=u*2-1,e=aperture(id,side,q),edge=upper?e.upper:e.lower;
  const thickness=(upper?.0062:.0042)*Math.pow(Math.max(0,1-q*q),.55)+.0007;
  const dir=upper?1:-1,outer=edge+dir*thickness,y=mix(edge,outer,v),yc=mix(e.closed,outer,v);
  const z=faceZ(e.x,y,id)+(globeZ(e.x,edge,id,side)-faceZ(e.x,edge,id))*(1-sm(v))+.00018+.00040*Math.sin(v*PI)*e.shape;
  const zc=faceZ(e.x,yc,id)+(globeZ(e.x,e.closed,id,side)-faceZ(e.x,e.closed,id))*(1-sm(v))+.00024;
  const shade=1-(upper?.115:.055)*Math.exp(-(((v-.04)/.20)**2))-.070*G(v-.58,.085)*e.shape-.05*(upper?G(v-.35,.10):0);
  return {p:[e.x,y,z],closed:[e.x,yc,zc],c:[shade,shade*.975,shade*.965]};
 },!upper,true));
}
export function eyeLine(id,side,upper){
 return get('eyeLine'+id+side+upper,()=>surf(4,48,(v,u)=>{
  const e=aperture(id,side,2*u-1),y=upper?e.upper:e.lower,off=(v-.5)*(upper?.0017:.00045)*e.shape;
  return {p:[e.x,y+off,globeZ(e.x,y,id,side)+.00050],closed:[e.x,e.closed+off,globeZ(e.x,e.closed,id,side)+.00068]};
 },false,true));
}
// Soft 3D upper/lower lips and defined philtrum rather than a flat dark oval.
function lipBounds(id,u){
 const f=id>=4,k=id%4,x=(u-.5)*(.0475+k*.0011),s=Math.pow(Math.max(0,Math.sin(u*PI)),.84);
 const mid=-.0205+(.0015+.0008*k/3)*Math.abs(u-.5)*2-.00055*G(x,.005);
 const cupid=.76+.24*G(Math.abs(x)-.0065,.0072);
 return {x,mid,top:mid+(.0052+(f?.0012:0))*s*cupid,bottom:mid-(.0063+(f?.0006:0))*s,s};
}
export function lips(id,part){
 return get('lip'+id+part,()=>surf(part==='line'?3:14,48,(v,u)=>{
  const e=lipBounds(id,u),line=part==='line',upper=part==='upper';
  const y=line?e.mid+(v-.5)*.00075*e.s:mix(e.mid,upper?e.top:e.bottom,v);
  const z=faceZ(e.x,y,id)+.00020+(line?.0011:(.0018*Math.sin(v*PI*.92)+.0006*(1-v))*e.s);
  const hue=line?.63:.84+.16*Math.sin(v*PI); const c=[hue, hue*(upper?.90:.96),hue*(upper?.91:.96)];
  return {p:[e.x,y,z],c};
 },part==='lower'));
}
export function nostril(id,side){
 // Tucked into the alar crease just behind the nose tip; visible from below/front.
 return get('nostril'+id+side,()=>surf(5,24,(v,u)=>{
  const x=side*(.0120+(u-.5)*.0060),y=-.0048+(v-.5)*.0022*Math.sin(u*PI)+.0011*(u-.5);
  return {p:[x,y,faceZ(x,y,id)+.00040]};
 },side<0));
}
function addRibbon(pos,uv,col,indices,points,width,normal,color){
 const start=pos.length/3;
 for(let i=0;i<points.length;i++){
  const p=points[i],d=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(i-1,0)]).normalize();
  const n=normal(p),s=new T.Vector3().crossVectors(d,n).normalize().multiplyScalar(width(i/(points.length-1)));
  for(const side of [-1,1]){const q=p.clone().addScaledVector(s,side);pos.push(q.x,q.y,q.z);uv.push(side===-1?0:1,i/(points.length-1));col.push(...color(i/(points.length-1),side));}
  if(i){const a=start+2*(i-1),b=a+2;indices.push(a,b,a+1,a+1,b,b+1);}
 }
}
function ribbonGeometry(p,u,c,i){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(i);g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();return g;
}
export function eyebrow(id,side){
 return get('brow4'+id+side,()=>{
  const p=[],u=[],c=[],idx=[],normal=()=>new T.Vector3(0,0,1);
  const k=id%4,f=id>=4;
  // Brow centre line: inner head -> soft arch -> tapered tail.
  const cy=q=>.0686+.0062*Math.sin(Math.pow(q,.82)*Math.PI)*(.84+.16*k/3)-.0009*(k-1.5)+.0012*q;
  const half=q=>{const inner=sm(clamp(q/.22)),taper=Math.pow(Math.max(0,1-q),.74);return ((f?.0022:.0028)+.00030)*(.20+.80*inner)*taper+.00022;};
  const N=28,pts=[];
  for(let i=0;i<=N;i++){const q=i/N,ax=.0128+q*.0455,x=side*ax,y=cy(q);pts.push(new T.Vector3(x,y,faceZ(x,y,id)+.00056));}
  addRibbon(p,u,c,idx,pts,q=>2*half(clamp(q)),normal,q=>{const s=.34+.26*Math.sin(Math.PI*clamp(q));return [s,s,s];});
  // Fine directional strokes along the band so edges stay soft instead of a painted line.
  for(let h=0;h<84;h++){
   const q=seed(h,2,id),ax=.013+q*.045,x=side*ax,y=cy(q)+(seed(h,3,id)-.5)*half(q)*1.7;
   const len=(.0026+.0024*seed(h,4,id))*(1-.42*q),angle=mix(.30,.95,q);
   const hp=[];
   for(let j=0;j<=3;j++){const t=j/3,X=x+side*len*t*Math.sin(angle)*(.55+.45*(1-q)),Y=y+len*t*Math.cos(angle)*(.88-.5*t);hp.push(new T.Vector3(X,Y,faceZ(X,Y,id)+.00095+.0002*Math.sin(t*PI)));}
   const tone=.52+.40*seed(h,5,id);addRibbon(p,u,c,idx,hp,t=>.00030*(1-t*.72),normal,t=>[tone,tone,tone]);
  }
  return ribbonGeometry(p,u,c,idx);
 });
}
export function beardStubble(id){
 return get('beard4'+id,()=>{
  const p=[],u=[],c=[],idx=[],normal=()=>new T.Vector3(0,0,1);
  for(let i=0;i<650;i++){
   const x=(seed(i,87,id)-.5)*.112,y=-.049+seed(i,88,id)*.042,ax=Math.abs(x);
   const jaw=G(y+.037+.011*(ax/.06),.017)*sm((ax+.013)/.042);
   const moustache=G(y+.0105,.0042)*G(ax-.013,.0135);
   if(seed(i,89,id)>Math.min(.96,jaw+.70*moustache)||ax>profile(y,id)[0]*.90||Math.abs(x)<.022&&y>-.031&&y<-.012)continue;
   const len=.0010+.0018*seed(i,90,id),pts=[];
   for(let j=0;j<=3;j++){const t=j/3,X=x+Math.sign(x)*.00065*t,Y=y-len*t;pts.push(new T.Vector3(X,Y,faceZ(X,Y,id)+.00065+.00035*t));}
   const tone=.52+.42*seed(i,92,id);addRibbon(p,u,c,idx,pts,t=>.00015*(1-t*.65),normal,()=>[tone,tone,tone]);
  }
  return ribbonGeometry(p,u,c,idx);
 });
}
// Ear with separate helix, concha and antihelix contours on a single cup.
// The cup is tilted so the front edge tucks into the skull and the back rim stands off ~1.5 cm.
export function realisticEar(id,side){
 return get('ear'+id+side,()=>surf(28,48,(v,u)=>{
  const a=u*TAU,r=Math.sin(v*PI/2),shape=1+.065*Math.sin(3*a+.35);
  const cx0=(id>=4?.0750:.0770)+(id%4-1.5)*.0015;
  const ly=Math.cos(a)*.0270*r*shape;
  const lz=Math.sin(a)*.0132*r+.0024*Math.cos(a)*r;
  const helix=.0054*G(r-.88,.10),anti=.0028*G(r-.50,.15)*(1-.38*Math.cos(a));
  const concha=-.0040*G(r-.26,.24)*(1+.32*Math.sin(a));
  const tragus=.0026*G(a-Math.PI*.5,.55)*G(r-.5,.30);
  const lobe=.0016*G(a-Math.PI,1.1)*G(r-.72,.30);
  const out=.0022-.55*lz+helix+anti+concha+tragus+lobe;
  const x=side*(cx0+out),y=.035+ly,z=-.0125+lz;
  const shade=.90+.085*G(r-.86,.15)-.095*G(r-.26,.30);
  return {p:[x,y,z],c:[shade,shade*.92,shade*.90]};
 },side>0));
}
export function earBack(id,side){
 return get('earBack'+id+side,()=>new T.SphereGeometry(1,22,18).scale(.007,.026,.013).translate(side*((id>=4?.0750:.0770)+(id%4-1.5)*.0015+.0035),.035,-.0125));
}
// Hair volume terminates at a realistic, softly irregular scalp line. Swept hair uses
// a material with fibre normals and independent tapered, directional tufts.
// V4.2 nape hairline: sits lower behind the ear and tapers into the nape instead of
// cutting off high on the occiput, and keeps a soft temple recess above the ear.
const HAIR_LINE=[[0,-.018],[.36,-.016],[.64,-.008],[.86,.008],[1.04,.028],[1.22,.048],[1.42,.064],[1.68,.0690],[1.74,.066],[1.82,.045],[1.89,.041],[1.97,.060],[2.08,.079],[2.22,.089],[2.55,.106],[2.85,.118],[Math.PI,.124]];
function hairCurve(d){
 let i=0;while(i<HAIR_LINE.length-2&&d>HAIR_LINE[i+1][0])i++;
 const a=HAIR_LINE[i],b=HAIR_LINE[i+1];return mix(a[1],b[1],sm((d-a[0])/(b[0]-a[0])));
}
function hairLine(a,style,id){
 const k=id%4,d=Math.PI-Math.abs(a); // 0 = nape centre, π = forehead centre
 const long=['bob','long_straight','wavy_medium','tied','bun','twin_tails'].includes(style);
 let y=hairCurve(d);
 if(style==='short_crop')y-=.002;
 else if(style==='side_part')y+=.004;
 else if(style==='buzz'||style==='mohawk')y+=.007*sm(d/1.9);
 else if(style==='curly')y-=.004;
 else if(long)y+=.003+.020*sm(d/3.1);
 const wiggle=(long?.0007:.0014)*Math.sin(a*19+k)+.0006*Math.sin(a*47+.4);
 return y+wiggle;
}
function scalpPoint(style,id,v,u,extra=0){
 const a=(u-.5)*TAU,close=style==='buzz'||style==='mohawk',curly=style==='curly',side=style==='side_part';
 const end=hairLine(a,style,id),y=mix(.171,end,v);
 const skew=(side?.37:style==='short_crop'?.10:0)*Math.sin(v*PI*.92);
 const ang=a+skew,[x,,z]=point(y,ang,id);
 const scalpZ=-.014,backF=Math.max(0,-Math.cos(a));
 const radius=Math.sin(Math.min(1,v)*(PI*.62)),edge=sm((1-v)/.15);
 const topVol=close?.0016:curly?.0105:style==='spiky'?.0085:side?.0105*(.77+.23*Math.sin(a+1.2)):style==='short_crop'?.0068:.0062;
 const tuft=close?0:.00065*Math.sin(ang*25+v*11)+.00035*Math.sin(ang*54+v*5);
 const vol=(topVol+tuft)*edge+.0016+.0016*backF*sm(v/.4);
 const yy=y+sm(1-v)*(close?.0028:topVol*1.30)+extra*.45;
 const length=Math.hypot(x,z-scalpZ)||1;
 return new T.Vector3(x+x/length*(vol*radius+extra),yy,z+(z-scalpZ)/length*(vol*radius+extra));
}
export function scalpHair(style,id){
 return get('scalp'+style+id,()=>surf(48,84,(v,u)=>{
  const p=scalpPoint(style,id,v,u);
  const q=.83+.11*Math.sin(u*TAU*53+v*13+Math.sin(u*TAU*9)*1.4)**2+.04*Math.sin(u*TAU*23+v*6);
  return {p:[p.x,p.y,p.z],c:[q,q,q],uv:[u,v]};
 },true));
}
export function hairStrands(style,id){
 return get('hairStrands'+style+id,()=>{
  const p=[],u=[],c=[],idx=[],norm=v=>new T.Vector3(v.x,(v.y-.055)*.72,v.z+.012).normalize();
  if(style==='buzz')return ribbonGeometry([0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0],[1,1,1,1,1,1,1,1,1],[0,1,2]);
  const long=['bob','long_straight','wavy_medium','tied','bun','twin_tails'].includes(style);
  const count=style==='curly'?220:style==='spiky'||style==='mohawk'?130:230;
  for(let j=0;j<count;j++){
   const baseU=seed(j,5,id),start=.11+.47*seed(j,6,id),len=.28+.63*seed(j,7,id);
   if(style==='mohawk'&&Math.abs(Math.sin((baseU-.5)*TAU))>.45)continue;
   const points=[],wav=style==='curly'?.017:long?.006:.003,phase=seed(j,8,id)*TAU;
   for(let k=0;k<=16;k++){
    const t=k/16,v=clamp(start+t*len,0,1),shift=style==='side_part'?.15*t:style==='short_crop'?.036*t:0;
    const u=baseU+shift+wav*Math.sin(t*TAU*(style==='curly'?2.5:1.25)+phase)*Math.sin(t*PI);
    const spike=(style==='spiky'||style==='mohawk'?.014:style==='curly'?.004:.00095)*Math.sin(t*PI);
    const pt=scalpPoint(style,id,v,u,spike+.0006*Math.sin(t*PI));if(style==='curly')pt.y+=.003*Math.sin(t*TAU*2.5+phase);points.push(pt);
   }
   const tone=.72+.27*seed(j,9,id);
   addRibbon(p,u,c,idx,points,t=>(.00038+.00066*seed(j,10,id))*Math.sin(Math.PI*(.075+.925*t))**.6,norm,t=>[tone,tone,tone]);
  }
  return ribbonGeometry(p,u,c,idx);
 });
}
export function hairMaps(){
 if(texCache.has('hair'))return texCache.get('hair');
 const map=makeTex(512,256,(i,j,u,v)=>{
  const strand=(i+.65*Math.sin(j/30+i/55)+.3*Math.sin(j/7))/2.1,grain=.76+.19*seed(Math.floor(strand),0,55)+.04*noise(i/4,j/20,52);
  const d=grain*(.90+.10*Math.cos((strand%1)*TAU))*(.95+.05*G(v-.55,.24));return [d,d,d];
 },true);
 const bump=makeTex(512,256,(i,j)=>{const q=.5+.16*Math.sin((i+.6*Math.sin(j/29+i/55))*TAU/2.1)+.085*(noise(i/2,j/12,8)-.5);return [q,q,q];});
 const result={map,bump};texCache.set('hair',result);return result;
}
export function longHair(style,id){
 return get('longHair'+style+id,()=>{
  const long=style==='long_straight',wave=style==='wavy_medium',bob=style==='bob';
  const end=long?-.33:wave?-.20:-.08;
  return surf(46,88,(v,u)=>{
   // swept panel around the rear and side, with varying layered ends
   const a=mix(PI*.46,PI*1.54,u),front=Math.abs(Math.sin(a)),y=mix(.101,end,v)+.026*G(front-1,.25)*(v*v)+(v**6)*(.007*Math.sin(a*34)+.006*Math.sin(a*17));
   const wig=wave?.008*Math.sin(v*17+a*8):.0013*Math.sin(a*16+v*8);
   const r=mix(.079,bob?.104:long?.135:.117,sm(v))+.006*G(v-.60,.23)+wig;
   const ridge=.0012*Math.sin(a*128+v*5)+.0015*Math.sin(a*40+v*11);
   let x=Math.sin(a)*(r+ridge),z=-.015+Math.cos(a)*(r*.94+wig+ridge);
   if(v>.20)z-=.015*sm((v-.2)/.8); // hair behind shoulders
   const t=.77+.17*Math.sin(a*78+v*8)**2;
   return {p:[x,y,z],c:[t,t,t],uv:[u,v]};
  },true);
 });
}
// Tapered swept locks for tied, bun and twin-tail hair. Elliptical cross section with striated surface.
export function tiedHair(style,id){
 return get('tied'+style+id,()=>{
  const parts=[];
  const count=style==='twin_tails'?2:1;
  for(let k=0;k<count;k++){
   const sign=style==='twin_tails'?(k?1:-1):0;
   const bun=style==='bun',len=bun?.072:style==='tied'?.22:.205;
   parts.push(surf(40,42,(v,u)=>{
    const a=u*TAU,amp=bun?.040*Math.sin(PI*v):mix(.029,.011,sm(v))*Math.sin(PI*Math.min(.99,v+.15))**.6;
    const cx=sign*(.087+.038*v),yy=(bun?.136:.090)-len*v+.026*Math.sin(PI*v)*(bun?1:0);
    const z=-.103-.032*Math.sin(v*PI)-v*.03+Math.cos(a)*(amp*.80+.00075*Math.sin(a*33+v*7));
    return {p:[cx+Math.sin(a)*amp,yy,z],c:[.82+.15*Math.sin(a*34+v*6)**2,.82+.15*Math.sin(a*34+v*6)**2,.82+.15*Math.sin(a*34+v*6)**2]};
   },true));
  }
  return parts;
 });
}

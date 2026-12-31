// Procedural human face and scalp V5 — original integrated mask-like mesh and pixel-generated albedo.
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
// V5: restrained, continuous face relief. All facial pigment follows this single
// closed surface; no separate eye, nostril, lash, eyebrow or lip overlays.
const SHAPE=[
 [-.064,.0007,.002,.002,.032],[-.060,.030,.030,.029,.029],
 [-.050,.047,.045,.048,.024],[-.035,.061,.057,.063,.013],
 [-.016,.069,.065,.074,.003],[.004,.074,.072,.080,-.005],
 [.026,.078,.078,.087,-.008],[.048,.078,.084,.095,-.010],
 [.072,.078,.088,.098,-.012],[.095,.079,.089,.097,-.012],
 [.117,.077,.085,.091,-.013],[.139,.063,.073,.077,-.014],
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
const eyeCenter=(id,side)=>side*(.0315+(id%4-1.5)*.00065);
const eyeY=(id,side)=>.052+(id>=4?.001:0)+side*(id%4-1.5)*.00016;
const eyeHalf=id=>.0153+(id%4-1.5)*.00028;
function eyeShape(id,side,x){
 const q=(x-eyeCenter(id,side))/eyeHalf(id),shape=Math.pow(Math.max(0,1-q*q),.86);
 const axis=eyeY(id,side)+side*q*(id>=4?.0012:.0007);
 return {q,axis,upper:axis+shape*(id>=4?.0053:.0048),lower:axis-shape*.0039,shape};
}
function mouthShape(id,x){
 const f=id>=4,k=id%4,q=x/(.023+k*.00030),s=Math.pow(Math.max(0,1-q*q),.95);
 const line=-.0233+.0016*q*q-.00035*G(x,.004);
 const cupid=.72+.28*G(Math.abs(x)-.006,.006);
 return {q,line,top:line+s*(f?.0042:.0034)*cupid,bottom:line-s*(f?.0050:.0044),s};
}
// Continuous small nose relief, gently sloped root and a rounded base.
const NOSE_RIDGE=[[-.019,0],[-.014,.0010],[-.009,.0038],[-.004,.0088],[.001,.0140],[.006,.0185],
 [.010,.0200],[.016,.0188],[.023,.0155],[.031,.0115],[.040,.0075],[.049,.003],[.060,0]];
function noseRidge(x,y,k,f){
 if(y<-.019||y>.060)return 0;
 const h=spline(NOSE_RIDGE,y)[0]*(f?.88:1)*(1+(k-1.5)*.022);
 const w=mix(.0165,.0115,sm((y-.005)/.043));
 return h*G(x,w);
}
function faceFeatures(x,y,id){
 const f=id>=4,k=id%4,ax=Math.abs(x),side=x<0?-1:1,cx=Math.abs(eyeCenter(id,1)),ey=eyeY(id,side);
 const cheek=.0080*G(ax-.048,.027)*G(y-.020,.032);
 const orbit=-.0070*G(ax-cx,.020)*G(y-ey,.0130);
 const eyeSoft=.0040*G(ax-cx,.013)*G(y-ey,.0068);
 const brow=(f?.0017:.0036)*G(ax-cx,.027)*G(y-.071,.014);
 const temple=-.0025*G(ax-.068,.014)*G(y-.081,.030);
 const nose=noseRidge(x,y,k,f);
 const alae=(f?.0032:.0040)*G(ax-.012,.0070)*G(y+.001,.0085);
 const philtrum=.0008*G(ax-.004,.003)*G(y+.010,.009)-.0010*G(x,.0035)*G(y+.011,.006);
 const m=mouthShape(id,x),lips=.0021*m.s*(G(y-(m.line+.002),.0035)+G(y-(m.line-.0025),.0035));
 const mouth=.0040*G(x,.032)*G(y+.022,.014);
 const chin=.0042*G(x,.030)*G(y+.045,.014);
 const underlip=-.0016*G(x,.023)*G(y+.033,.007);
 return cheek+orbit+eyeSoft+brow+temple+nose+alae+philtrum+lips+mouth+chin+underlip;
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
 return get('head'+id+low,()=>surf(low?32:86,low?48:112,(v,u)=>{
  const y=mix(Y_BOTTOM,Y_TOP,v),a=(u-.5)*TAU,p=point(y,a,id);
  // Neutral surfaces leave the actual lighting to the renderer. No baked black eye sockets.
  return {p,c:[1,1,1]};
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
// V5 skin albedo. The texture is generated in the same anatomical coordinates
// as the head. Colour is absolute sRGB, avoiding tinted eye whites on darker skin.
const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255];
const blend=(dst,src,w)=>{w=clamp(w);for(let i=0;i<3;i++)dst[i]=mix(dst[i],src[i],w);};
const edge=(d,aa=.00048)=>sm((d+aa)/(aa*2));
function pigment(x,y,id,skin,lip,beard,closed,fr,i,j){
 const ax=Math.abs(x),side=x<0?-1:1,k=id%4;
 const diffuse=(noise(i/19,j/19,6+k)-.5)*.014+(seed(i,j,9)-.5)*.004;
 const cheek=G(ax-.040,.026)*G(y-.014,.027)*fr;
 const eyeSoft=G(ax-.032,.022)*G(y-.051,.013)*fr;
 const tint=G(x,.023)*G(y-.003,.018)*fr;
 let c=skin.map((v,k)=>clamp(v+diffuse+(k===0?.013:-.012)*cheek-(k===0?.007:.014)*tint-.018*eyeSoft));
 if(fr<.15)return c;
 // Slight beard shadow only. Tiny facial details cannot protrude or flicker at low LOD.
 if(beard&&id<4){
  const stubble=(G(y+.040,.020)*G(x,.055)+.36*G(y+.010,.0045)*G(ax-.014,.013))*fr;
  blend(c,[skin[0]*.64,skin[1]*.65,skin[2]*.72],.32*stubble*(.85+.15*seed(i,j,11)));
 }
 // Brow: small tapered stroke, gentle arch, soft edges rather than striping.
 const q=(ax-.013)/.044;
 if(q>=0&&q<=1){
  const by=.0648+.0040*Math.sin(q*Math.PI)+.0009*q;
  const half=(id>=4?.0019:.0026)*Math.pow(Math.sin(Math.PI*q),.56)+.00038;
  let w=edge(half-Math.abs(y-by),.00065)*edge(Math.min(q,1-q)*.044,.0012);
  const brow=skin.map((v,i)=>Math.max(.055,v*(i===0?.34:.30)));
  blend(c,brow,w*(.84+.09*seed(i,j,17)));
 }
 // Relaxed almond opening. Only the narrow opening is painted; no dark surrounding ring.
 const e=eyeShape(id,side,x);
 if(Math.abs(e.q)<1.12){
  const end=(1-Math.abs(e.q))*eyeHalf(id),f=clamp(e.shape);
  const upper=closed?e.axis-.0017*f:e.upper,lower=closed?upper:e.lower;
  const crease=.15*G(y-(e.upper+.0021*f),.0009)*f;
  blend(c,skin.map(v=>v*.72),crease);
  if(!closed){
   const coverage=edge(Math.min(upper-y,y-lower,end),.00045);
   if(coverage>0){
    const sclera=[.83,.80,.75],shade=.08*G(y-upper,.0016)+.045*Math.abs(e.q)**2;
    const irisY=eyeY(id,side)+.00055,dx=x-eyeCenter(id,side),dy=y-irisY;
    const r=Math.hypot(dx,dy),rad=.0061,angle=Math.atan2(dy,dx);
    let eye=sclera.map(v=>v-shade);
    const fibers=.042*Math.sin(angle*34+r*1900)+.018*Math.sin(angle*57);
    const iris=[.25+fibers,.17+fibers*.65,.115+fibers*.42];
    const rim=sm((r-.0051)/.00095);
    blend(iris,[.088,.068,.052],rim*.85);
    blend(iris,[.035,.032,.030],edge(.00245-r,.00035));
    blend(iris,[.91,.89,.85],.88*edge(.00076-Math.hypot(dx+.0018,dy-.0018),.00030));
    blend(eye,iris,edge(rad-r,.00035));
    blend(c,eye,coverage);
   }
   const lash=G(y-upper,.00075)*f*edge(end,.00065);
   blend(c,[.17,.115,.09],.72*lash);
   const lowerLine=G(y-lower,.00053)*f*edge(end,.00065);
   blend(c,lip,.22*lowerLine);
  }else{
   blend(c,skin.map(v=>v*.42),.67*G(y-upper,.00062)*f*edge(end,.00065));
  }
 }
 // Nose openings are soft, recessed shadows, rather than visible black circles.
 const ns=Math.sqrt(((ax-.0111)/.0032)**2+((y+.0031+.12*(ax-.0111))/.0011)**2);
 blend(c,skin.map(v=>v*.49),.54*edge((1-ns)*.0015,.0007));
 // Muted upper/lower vermilion follows the head shape; a single fine seam closes the mouth.
 const m=mouthShape(id,x);
 if(Math.abs(m.q)<1.1){
  const end=(1-Math.abs(m.q))*.023;
  const coverage=edge(Math.min(m.top-y,y-m.bottom,end),.00066);
  const upper=y>=m.line;
  blend(c,lip,coverage*(upper?.57:.47));
  const seam=G(y-m.line,.00076)*m.s*edge(end,.00085);
  blend(c,lip.map(v=>v*.42),.76*seam);
  const corner=G(Math.abs(m.q)-.91,.12)*G(y-m.line,.0017);
  blend(c,skin.map(v=>v*.55),corner*.21);
 }
 return c;
}
export function faceMaps(id,hasBeard=false,skinHex=0xd7a37c,lipHex=0xb26058,closed=false){
 const key='face5|'+id+'|'+skinHex+'|'+lipHex+'|'+!!hasBeard+'|'+closed;
 if(texCache.has(key))return texCache.get(key);
 const skin=rgb(skinHex),lip=rgb(lipHex),W=512,H=256;
 let map;
 if(closed){
  // Generate the small closed-eye band from a copy of the open map. Everything else is identical.
  const orig=faceMaps(id,hasBeard,skinHex,lipHex,false).map;
  const data=new Uint8Array(orig.image.data);
  const j0=Math.max(0,Math.floor((.035-Y_BOTTOM)/(Y_TOP-Y_BOTTOM)*H)),j1=Math.min(H,Math.ceil((.076-Y_BOTTOM)/(Y_TOP-Y_BOTTOM)*H));
  for(let j=j0;j<j1;j++){
   const y=mix(Y_BOTTOM,Y_TOP,(j+.5)/H),[rx]=profile(y,id);
   for(let i=0;i<W;i++){
    const a=((i+.5)/W-.5)*TAU,fr=Math.max(0,Math.cos(a))**2,x=Math.sin(a)*rx;
    if(fr<.15||Math.abs(Math.abs(x)-Math.abs(eyeCenter(id,1)))>eyeHalf(id)+.003)continue;
    const c=pigment(x,y,id,skin,lip,hasBeard,true,fr,i,j),idx=(j*W+i)*4;
    for(let k=0;k<3;k++)data[idx+k]=Math.round(clamp(c[k])*255);
   }
  }
  map=new T.DataTexture(data,W,H,T.RGBAFormat,T.UnsignedByteType);
  map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.wrapS=T.RepeatWrapping;map.wrapT=T.ClampToEdgeWrapping;map.needsUpdate=true;
 }else{
  // Cache the cross-sections by row. 512x256 is enough to preserve eyes/mouth at normal distance.
  const rows=Array.from({length:H},(_,j)=>{const y=mix(Y_BOTTOM,Y_TOP,(j+.5)/H);return [y,profile(y,id)[0]];});
  const angles=Array.from({length:W},(_,i)=>{const a=((i+.5)/W-.5)*TAU;return [Math.sin(a),Math.max(0,Math.cos(a))**2];});
  map=makeTex(W,H,(i,j)=>{const [y,rx]=rows[j],[sin,fr]=angles[i];return pigment(sin*rx,y,id,skin,lip,hasBeard,false,fr,i,j);},true);
 }
 const result={map};texCache.set(key,result);return result;
}
export function bodyMaps(){
 if(texCache.has('body'))return texCache.get('body');
 const map=makeTex(128,256,(i,j)=>{const d=.97+(noise(i/25,j/27,17)-.5)*.035+(seed(i,j,22)-.5)*.009;return [d,d*.994,d*.986];},true);
 const bump=makeTex(128,256,(i,j)=>{const d=.5+(noise(i/2,j/2,31)-.5)*.20+(seed(i,j,55)-.5)*.12;return [d,d,d];});
 const o={map,bump};texCache.set('body',o);return o;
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
// Ear with separate helix, concha and antihelix contours on a single cup.
// The cup is tilted so the front edge tucks into the skull and the back rim stands off ~1.5 cm.
export function realisticEar(id,side){
 return get('ear'+id+side,()=>surf(28,48,(v,u)=>{
  const a=u*TAU,r=Math.sin(v*PI/2),shape=1+.065*Math.sin(3*a+.35);
  const cx0=(id>=4?.0750:.0770)+(id%4-1.5)*.0015;
  const ly=Math.cos(a)*.0270*r*shape;
  const lz=Math.sin(a)*.0132*r+.0024*Math.cos(a)*r;
  const helix=.0032*G(r-.88,.14),anti=.0016*G(r-.50,.20)*(1-.38*Math.cos(a));
  const concha=-.0020*G(r-.26,.28)*(1+.24*Math.sin(a));
  const tragus=.0026*G(a-Math.PI*.5,.55)*G(r-.5,.30);
  const lobe=.0016*G(a-Math.PI,1.1)*G(r-.72,.30);
  const out=.0022-.55*lz+helix+anti+concha+tragus+lobe;
  const x=side*(cx0+out),y=.035+ly,z=-.0125+lz;
  const shade=.98+.012*G(r-.86,.15)-.045*G(r-.26,.30);
  return {p:[x,y,z],c:[shade,shade*.98,shade*.97]};
 },side>0));
}
export function earBack(id,side){
 return get('earBack'+id+side,()=>new T.SphereGeometry(1,22,18).scale(.007,.026,.013).translate(side*((id>=4?.0750:.0770)+(id%4-1.5)*.0015+.0035),.035,-.0125));
}
// Hair volume terminates at a realistic, softly irregular scalp line. Swept hair uses
// a material with fibre normals and independent tapered, directional tufts.
// V4.2 nape hairline: sits lower behind the ear and tapers into the nape instead of
// cutting off high on the occiput, and keeps a soft temple recess above the ear.
const HAIR_LINE=[[0,-.018],[.36,-.016],[.64,-.008],[.86,.008],[1.04,.028],[1.22,.048],[1.42,.064],[1.68,.0690],[1.74,.066],[1.82,.056],[1.89,.055],[1.97,.064],[2.08,.079],[2.22,.089],[2.55,.106],[2.85,.118],[Math.PI,.124]];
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
 const wiggle=(long?.0005:.00065)*Math.sin(a*19+k)+.00025*Math.sin(a*47+.4);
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
 const tuft=close?0:.00035*Math.sin(ang*25+v*11)+.00018*Math.sin(ang*54+v*5);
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

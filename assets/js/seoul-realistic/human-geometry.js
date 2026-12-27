// Original procedural humanoid geometry. Metres, +Z forward, +Y up.
// Indexed surfaces share smooth normals. No third-party character assets.
import * as T from '../landing/vendor/three.module.min.js';
const PI = Math.PI, TAU = PI * 2;
const cache = new Map();
const clamp = (x,a,b)=>Math.max(a,Math.min(b,x));
const mix = (a,b,t)=>a+(b-a)*t;
const gauss = (x,s)=>Math.exp(-((x/s)**2));
const smooth = t=>t*t*(3-2*t);
function cached(key,fn){ if(!cache.has(key)) cache.set(key,fn()); return cache.get(key); }
// Samples an anatomical cross-section profile using monotone easing-free cubic interpolation.
function interp(rows,y){
  let k=0; while(k<rows.length-2 && y>rows[k+1][0]) k++;
  const a=rows[k],b=rows[k+1],p=rows[Math.max(0,k-1)],q=rows[Math.min(rows.length-1,k+2)];
  const t=clamp((y-a[0])/(b[0]-a[0]),0,1), h=b[0]-a[0];
  return a.slice(1).map((v,i)=>{
    const j=i+1, slope=(b[j]-v)/h;
    const s0=(b[j]-p[j])/(b[0]-p[0]),s1=(q[j]-v)/(q[0]-a[0]);
    const m0=slope*s0>0?Math.sign(slope)*Math.min(Math.abs(s0),3*Math.abs(slope)):0;
    const m1=slope*s1>0?Math.sign(slope)*Math.min(Math.abs(s1),3*Math.abs(slope)):0;
    return (2*t**3-3*t*t+1)*v+(t**3-2*t*t+t)*h*m0+(-2*t**3+3*t*t)*b[j]+(t**3-t*t)*h*m1;
  });
}
function surface(rows,cols,fn,reverse=false){
  const p=[],u=[],c=[],idx=[];
  for(let i=0;i<=rows;i++) for(let j=0;j<=cols;j++){
    const v=i/rows,w=j/cols, r=fn(v,w);
    p.push(...r.pos);u.push(w,v);if(r.color)c.push(...r.color);
  }
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const a=i*(cols+1)+j,b=a+cols+1;
    if(reverse)idx.push(a,b,a+1,b,b+1,a+1);else idx.push(a,a+1,b,b,a+1,b+1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(u,2));
  if(c.length)g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  g.setIndex(idx);g.userData.grid={rows,cols,reverse};g.computeVertexNormals();
  // Weld shading at the duplicate UV seam of full circular surfaces.
  const n=g.attributes.normal;
  for(let i=0;i<=rows;i++){
    const a=i*(cols+1),b=a+cols;
    if(Math.hypot(p[a*3]-p[b*3],p[a*3+1]-p[b*3+1],p[a*3+2]-p[b*3+2])<1e-5){
      const v=new T.Vector3(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();
      n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z);
    }
  }
  g.computeBoundingBox();g.computeBoundingSphere();return g;
}
function loft(key,profile,{rings=30,sides=24,fold=0,pleats=0,axis='y'}={}){
  return cached(key,()=>surface(rings,sides,(v,w)=>{
    const y=mix(profile[0][0],profile.at(-1)[0],v),[rx,rz,zc=0,xc=0]=interp(profile,y);
    const a=w*TAU;
    const wr=fold*(Math.sin(v*48+a*3)*.47+Math.sin(v*79-a*5)*.22+Math.sin(v*18+a*2)*.31) + pleats*Math.cos(a*18)*(1-v)*.5;
    const x=xc+Math.sin(a)*Math.max(.0001,rx+wr),z=zc+Math.cos(a)*Math.max(.0001,rz+wr);
    return {pos:axis==='z'?[x,z,y]:[x,y,z]};
  },axis==='z'));
}
// Face: skull, jaw, cheekbone, eye sockets, nose bridge, lips and chin form one continuous surface.
const HEAD=[
  [-.076,.001,.008,.029],[-.066,.032,.036,.031],[-.050,.052,.055,.018],
  [-.027,.068,.073,.010],[.002,.076,.084,.002],[.034,.083,.092,-.006],
  [.065,.083,.094,-.009],[.100,.087,.093,-.012],[.127,.080,.083,-.014],
  [.150,.054,.057,-.014],[.164,.023,.031,-.013],[.169,.0005,.0005,-.013]
];
// Coarser index buffer for distant NPCs; retains original skin attributes and silhouettes.
const lodCache=new WeakMap();
export function reducedSurface(g){
  if(lodCache.has(g))return lodCache.get(g);
  const grid=g.userData.grid;if(!grid)return g;
  const {rows,cols,reverse}=grid;
  const step=3, a=[],b=[],idx=[];
  for(let i=0;i<rows;i+=step)a.push(i);a.push(rows);
  for(let j=0;j<cols;j+=step)b.push(j);b.push(cols);
  for(let i=0;i<a.length-1;i++)for(let j=0;j<b.length-1;j++){
    const v=a[i]*(cols+1)+b[j],w=a[i+1]*(cols+1)+b[j],x=a[i]*(cols+1)+b[j+1],y=a[i+1]*(cols+1)+b[j+1];
    if(reverse)idx.push(v,w,x,w,y,x);else idx.push(v,x,w,w,x,y);
  }
  const low=new T.BufferGeometry();for(const name in g.attributes)low.setAttribute(name,g.attributes[name]);
  low.setIndex(idx);low.boundingBox=g.boundingBox;low.boundingSphere=g.boundingSphere;
  lodCache.set(g,low);return low;
}
export function faceVariant(desc){
  // Fixed variation by appearance rather than random geometry each time an NPC respawns.
  return ((desc.hair.color>>>0)+desc.skin.length*31+(desc.build==='sturdy'?2:desc.build==='slim'?1:0))%4+(desc.frame==='f'?4:0);
}
function headR(y,variant){
  let [rx,rz,zc]=interp(HEAD,clamp(y,-.076,.169));
  const f=variant>=4, id=variant%4;
  rx*= (f?.96:1)*(1+(id-1.5)*.018);
  rx*=1+(f?-.06:.065+(id-1.5)*.035)*(1-smooth(clamp((y+.05)/.10,0,1)));
  rz*=1+(id-1.5)*.025;
  return [rx,rz,zc];
}
function detailZ(x,y,variant){
  const ax=Math.abs(x), id=variant%4, n=.90+id*.085;
  return -.011*gauss(ax-.035,.023)*gauss(y-.053,.018) // orbital depression
    +.011*gauss(ax-.042,.032)*gauss(y-.020,.025) // cheek
    +.006*gauss(ax-.034,.028)*gauss(y-.080,.012) // brow ridge
    +(.023*n)*gauss(x,.010+id*.0015)*gauss(y-.037,.045) // nasal bridge
    +(.039*n)*gauss(x,.013+id*.0015)*gauss(y-.005,.016) // tip
    +(.015*n)*gauss(ax-.014,.009)*gauss(y+.002,.010) // nostril wings
    +.009*gauss(x,.027)*gauss(y+.027,.015) // mouth muzzle
    +.010*gauss(x,.031)*gauss(y+.054,.014) // chin
    -.004*gauss(x,.023)*gauss(y+.039,.006);
}
function frontZ(x,y,variant){
  const [r,d,c]=headR(y,variant);
  return c+d*Math.sqrt(Math.max(0,1-(x/Math.max(.001,r))**2))+detailZ(x,y,variant);
}
export function headSurface(v=0,low=false){
  return cached('face:'+v+':'+low,()=>surface(low?28:72,low?40:104,(t,w)=>{
    const y=mix(-.076,.169,t),a=w*TAU,[rx,rz,zc]=headR(y,v), x=Math.sin(a)*rx;
    const front=Math.max(0,Math.cos(a))**5;
    const z=zc+Math.cos(a)*rz+front*detailZ(x,y,v);
    const blush=gauss(Math.abs(x)-.050,.024)*gauss(y-.009,.027)*front;
    const eye=gauss(Math.abs(x)-.037,.026)*gauss(y-.052,.013)*front;
    const shade=gauss(y+.058,.030)*.045+(Math.cos(a)<0?.012:0);
    return {pos:[x,y,z],color:[1-shade-eye*.06,1-shade-blush*.10-eye*.09,1-shade-blush*.12-eye*.07]};
  }));
}
// Match the exact parametric face surface, including the forward-facing weighting.
function actualZ(x,y,v){
  const [r,d,c]=headR(y,v),cos=Math.sqrt(Math.max(0,1-(x/Math.max(.001,r))**2));
  return c+d*cos+cos**5*detailZ(x,y,v);
}
// Surface patches conform to face instead of protruding spheres/block eyes.
function patch(key,v,fn,rows=12,cols=28){
  return cached(key+':'+v,()=>surface(rows,cols,(a,b)=>{
    const [x,y,offset=0]=fn(a,b);
    return {pos:[x,y,actualZ(x,y,v)+offset]};
  }));
}
export function eyePatch(v,side,kind){
  const cx=side*.0345, cy=.052, width=.0175;
  const shape=(u)=>Math.max(0,Math.sin(PI*u))**.76;
  if(kind==='rim'||kind==='white'){
    const rim=kind==='rim';
    return patch('eye'+side+kind,v,(a,b)=>{
      const y=cy+side*(b-.5)*.003+(a-.5)*(rim?.0125:.0090)*shape(b);
      const x=cx+(b-.5)*2*(rim?width+.001:width);
      return [x,y,(rim?.0018:.0027)+(rim?0:.0025)*shape(b)*Math.sin(PI*a)];
    });
  }
  return cached('eye'+side+kind+v,()=>{
    const r=kind==='iris'?.0061:kind==='pupil'?.0028:.00075;
    return surface(8,22,(a,b)=>{
      const rad=(1-a)*r, ang=b*TAU;
      const x=cx+rad*Math.sin(ang)+(kind==='glint'?.0017:0),y=cy+rad*Math.cos(ang)+(kind==='glint'?.002:0);
      return {pos:[x,y,actualZ(x,y,v)+ (kind==='iris'?.0058:kind==='pupil'?.0061:.0068)]};
    },true);
  });
}
export function browPatch(v,side){
  return patch('brow'+side,v,(a,b)=>{
    const x=side*(.016+b*.044),y=.075+Math.sin(b*PI)*.004-b*.003+(a-.5)*.0048*Math.sin(PI*b)**.48;
    return [x,y,.0015];
  });
}
export function mouthPatch(v,kind){
  return patch('mouth'+kind,v,(a,b)=>{
    const x=(b-.5)*.047,s=Math.max(0,Math.sin(PI*b))**.72;
    const mid=-.027+Math.abs(b-.5)*.004-.0015*Math.cos(b*PI*4);
    let lo=-.0058*s, hi=.0043*s*(1+.18*Math.cos(b*PI*4));
    if(kind==='line'){lo=-.0008*s;hi=.00065*s;}
    return [x,mid+mix(lo,hi,a),kind==='line'?.0026:.0016+Math.sin(a*PI)*s*.0008];
  });
}
export function nostrilPatch(v,side){
  return patch('nostril'+side,v,(a,b)=>[side*.013+(b-.5)*.009,-.006+(a-.5)*.004*Math.sin(PI*b),.0016]);
}
export function earSurface(side){
  return cached('ear'+side,()=>surface(18,28,(v,w)=>{
    const a=w*TAU,t=PI*v, q=Math.sin(t);
    const x=side*(.080+Math.cos(t)*.012+q*.006*Math.cos(a));
    const y=.032+.027*q*Math.sin(a), z=-.002+.014*q*Math.cos(a)+.008*Math.sin(a);
    return {pos:[x,y,z]};
  },side===-1));
}
export function earInset(side){
  return cached('earInset'+side,()=>new T.SphereGeometry(1,16,12).scale(.003,.015,.007).translate(side*.093,.032,.003));
}
// Anatomical upper body with clavicle-to-neck taper and subtle cloth drape.
export function torsoSurface(style='tee'){
  const bulky=style==='oversized'||style==='coat', crop=style==='crop', vest=style==='vest';
  const k=bulky?1.08:style==='slim'?.96:1;
  const rows=[
    [crop?.105:-.090,(crop?.154:.180)*k,(crop?.106:.122)*k,0],[crop?.112:-.080,(crop?.151:.180)*k,(crop?.105:.122)*k,0],
    [.045,.164*k,.114*k,0],[.135,.150*k,.103*k,0],
    [.205,.166*k,.114*k,.001],[.268,.188*k,.117*k,0],
    [.315,(vest?.173:.201)*k,.097*k,0],[.344,(vest?.150:.179)*k,.075,0],
    [.365,.137,.064,0],[.378,.075,.052,0],[.383,.051,.046,0],[.385,.001,.001,0]
  ].filter((r,i,all)=>i===0||r[0]>all[i-1][0]);
  return loft('torso'+style,rows,{rings:30,sides:36,fold:bulky?.0017:.0009});
}
export function neckSurface(){
  return loft('neck-real',[[.058,.072,.062,0],[.105,.058,.051,-.002],[.139,.046,.043,-.002],[.177,.047,.045,.004],[.195,.053,.047,.009]],{rings:16,sides:25});
}
export function pelvisSurface(){
  return cached('pelvis-real2',()=>surface(22,36,(v,w)=>{
    const a=w*TAU, y=mix(-.08,.10,v), [rx,rz,zc]=interp([[-.08,.157,.067,-.005],[-.035,.169,.092,-.005],[.025,.165,.103,-.006],[.10,.147,.099,0]],y);
    const crotch=.062*(1-v)**3*Math.abs(Math.cos(a))**7;
    return {pos:[Math.sin(a)*rx,y-crotch,zc+Math.cos(a)*rz]};
  }));
}
export function skirtSurface(long,pleat){
  const bottom=long?-.57:-.23;
  return loft('skirt:'+long+pleat,[[bottom,.242*(long?1.12:1),.15*(long?1.18:1),0],[bottom+.012,.242*(long?1.12:1),.15*(long?1.18:1),0],[-.06,.183,.12,-.005],[.035,.162,.105,0],[.09,.149,.099,0]],{rings:30,sides:54,fold:.002,pleats:pleat?.018:.005});
}
// Skin weights transition continuously through elbow or knee. Each limb is one mesh.
function weighted(g,joint,width){
  if(g.attributes.skinIndex)return g;
  const si=[],sw=[],p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const t=smooth(clamp(((-p.getY(i))-joint+width)/(width*2),0,1));
    si.push(0,1,0,0);sw.push(1-t,t,0,0);
  }
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));return g;
}
export function armSurface(kind){
  const long=kind==='long', short=kind==='short';
  const r=long?1.08:1;
  if(short)return loft('armShortReal',[[-.167,.055,.052,0],[-.158,.056,.053,0],[-.12,.058,.054,0],[-.055,.061,.056,0],[0,.057,.051,0],[.025,.045,.040,0],[.035,.001,.001,0]],{rings:18,sides:22,fold:.0013});
  return weighted(loft('armReal'+kind,[
    [-.555,.024*r,.023*r,0],[-.53,.029*r,.027*r,0],[-.46,.036*r,.030*r,.004],
    [-.38,.043*r,.037*r,.005],[-.32,.039*r,.035*r,-.002],[-.29,.040*r,.038*r,0],
    [-.24,.044*r,.043*r,.004],[-.16,.050*r,.046*r,.004],
    [-.08,.052*r,.049*r,0],[0,.048*r,.047*r,0],[.022,.035*r,.034*r,0],[.033,.001,.001,0]
  ],{rings:38,sides:22,fold:long?.0016:0}),.29,.075);
}
export function legSurface(kind){
  const bare=kind==='skin', loose=kind==='wide_cargo', formal=kind==='slacks'||kind==='chinos', r=bare? .84:loose?1.16:formal?1.045:1;
  return weighted(loft('legReal'+kind,[
    [-.858,.034*r,.038*r,-.005],[-.80,.043*r,.045*r,0],[-.725,.052*r,.057*r,-.006],
    [-.62,.066*r,.065*r,-.008],[-.53,.060*r,.058*r,0],[-.45,.055*r,.055*r,.006],
    [-.42,.060*r,.062*r,.010],[-.35,.068*r,.067*r,.004],[-.25,.078*r,.079*r,-.002],
    [-.13,.088*r,.087*r,-.006],[-.025,.082*r,.085*r,-.006],[.035,.071*r,.073*r,0],[.058,.001,.001,0]
  ],{rings:42,sides:24,fold:bare?0:.0022}),.42,.082);
}
export function shortsSurface(){
  return loft('shortsReal',[[-.226,.075,.074,0],[-.218,.077,.075,0],[-.12,.092,.091,-.006],[-.025,.094,.094,-.006],[.05,.068,.075,0],[.071,.001,.001,0]],{rings:22,sides:24,fold:.002});
}
export function makeFlex(geometry,material,joint){
  const mesh=new T.SkinnedMesh(geometry,material);
  const a=new T.Bone(),b=new T.Bone();
  a.add(b);b.position.y=-joint;mesh.add(a);
  mesh.updateMatrixWorld(true);mesh.bind(new T.Skeleton([a,b]));
  mesh.frustumCulled=false; // animated limb bounds; parent avatar uses distance LOD.
  return {mesh,bone:b};
}
export function handSurface(){
  return loft('palm-real',[[-.100,.014,.011,.009],[-.089,.032,.017,.006],[-.058,.034,.019,.003],[-.027,.029,.020,0],[-.008,.024,.021,0],[.006,.024,.022,0]],{rings:16,sides:24});
}
export function fingerSurface(length,r){
  return loft('digit:'+length+':'+r,[[-length,.001,.001,.007],[-length+.008,r*.82,r*.77,.004],[-length*.58,r*.91,r*.87,.001],[-.01,r,r,0],[.006,r*.8,r*.8,0]],{rings:12,sides:12});
}
export function shoeSurface(style,sole=false){
  const dress=style==='dress_shoes', runner=style==='running_shoes', boot=style==='chelsea_boots'||style==='hightop_sneakers';
  const end=dress?.185:.19;
  let profile;
  if(sole) profile=[[-.083,.001,.001,-.09],[-.075,.041,.013,-.096],[-.028,.052,.014,-.096],[.08,.055,.014,-.096],[.14,.052,.014,-.096],[end,.034,.010,-.092],[end+.011,.001,.001,-.089]];
  else profile=[[-.080,.001,.001,-.045],[-.068,.043,.044,-.041],[-.025,.049,boot?.084:.060,boot?.015:-.021],[.027,.051,boot?.078:.055,boot?.010:-.022],[.075,.053,runner?.047:.041,-.035],[.132,.054,.034,-.047],[end-.006,.038,.024,-.054],[end+.006,.001,.001,-.060]];
  return loft('shoeReal'+style+sole,profile,{rings:25,sides:24,axis:'z'});
}
// Hair lies on the skull, with varying hairline and directional strand ridges.
export function hairSurface(style){
  const close=style==='buzz', long=['bob','long_straight','wavy_medium','tied','bun','twin_tails'].includes(style);
  return cached('hairShell'+style,()=>surface(36,60,(v,w)=>{
    const a=w*TAU,front=Math.cos(a),side=Math.abs(Math.sin(a));
    const end=front>0?mix(.116,.063,smooth(side)) + .003*Math.sin(a*8+.4):mix(.006,.063,smooth(side));
    const y=mix(.175,end,v);
    const [rx,rz,zc]=headR(Math.min(.166,y-.006),0);
    const volume=close?.004:style==='curly'?.012:.008;
    const ridge=(close?.0004:.0014)*Math.sin(a*(style==='curly'?32:45)+v*(style==='side_part'?13:7)+Math.sin(a*5)*1.2);
    const cap=Math.sin(PI*.5*v);
    const xx=Math.sin(a)*(rx+(volume+ridge)*cap), zz=zc+Math.cos(a)*(rz+(volume+ridge)*cap);
    return {pos:[xx,y+(1-v)*(close?0:.009),zz],color:[.88+.12*Math.sin(a*43+v*7)**2,.88+.12*Math.sin(a*43+v*7)**2,.88+.12*Math.sin(a*43+v*7)**2]};
  },true));
}
export function hairFall(style){
  const long=style==='long_straight',wave=style==='wavy_medium',bob=style==='bob';
  const yEnd=long?-.34:wave?-.22:bob?-.085:-.025;
  return cached('fall'+style,()=>surface(34,48,(v,w)=>{
    const y=mix(yEnd,.105,v),a=mix(PI*.43,PI*1.57,w);
    const r=mix(long?.138:.113,.089,smooth(v));
    const waveR=wave?Math.sin(v*16+w*13)*.009:0;
    const strand=.0022*Math.cos(w*TAU*24+v*2);
    return {pos:[Math.sin(a)*(r+waveR+strand),y+(.014*Math.cos(w*TAU*8))*(1-v),-.010+Math.cos(a)*(r*.92+waveR+strand)],color:[.93,.93,.93]};
  }));
}
// Connected trouser pattern: left/right garment panels reach the waist and share
// the centre seam. The waistband remains on the pelvis while hip/knee bend below it.
export function pantsPanel(side,kind,short=false){
  return cached('pantsPanel:'+side+kind+short,()=>{
    const r=kind==='wide_cargo'?1.13:kind==='slacks'||kind==='chinos'?1.04:1;
    const profile=short?
      [[-.245,.075,.074,0],[-.233,.077,.075,0],[-.13,.091,.087,-.004],[-.03,.088,.089,-.006],[.105,.082,.086,0]]:
      [[-.878,.036*r,.039*r,-.005],[-.81,.043*r,.045*r,0],[-.74,.052*r,.057*r,-.006],[-.64,.064*r,.065*r,-.008],[-.55,.060*r,.058*r,0],[-.47,.055*r,.055*r,.006],[-.44,.060*r,.062*r,.010],[-.37,.068*r,.067*r,.004],[-.27,.077*r,.079*r,-.002],[-.15,.086*r,.087*r,-.006],[-.03,.086*r,.089*r,-.006],[.105,.082,.086,0]];
    const g=surface(short?26:48,30,(v,w)=>{
      const y=mix(profile[0][0],.105,v),a=w*TAU,[rx,rz,zc]=interp(profile,y);
      const blend=smooth(clamp((y+.175)/.23,0,1));
      const legX=side*.092+Math.sin(a)*rx;
      const outer=side*Math.sin(a)>0;
      const waistWidth=mix(.171,.151,smooth(clamp((y+.04)/.14,0,1)));
      const pelvisX=outer?waistWidth*Math.sin(a):0;
      const pelvisZ=Math.cos(a)*mix(.107,.100,smooth(clamp((y+.04)/.14,0,1)))-.003;
      const fold=.0015*Math.sin(v*48+a*5)+.0008*Math.sin(v*90-a*2);
      return {pos:[mix(legX,pelvisX,blend)+Math.sin(a)*fold*(1-blend),y,mix(zc+Math.cos(a)*rz,pelvisZ,blend)+Math.cos(a)*fold*(1-blend)]};
    });
    const si=[],sw=[],p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i),hip=smooth(clamp((.035-y)/.18,0,1));
      const knee=smooth(clamp((-.44-y+.073)/.146,0,1))*hip;
      si.push(0,1,2,0);sw.push(1-hip,hip-knee,knee,0);
    }
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));
    return g;
  });
}
export function makePantsFlex(geometry,material,side){
  const mesh=new T.SkinnedMesh(geometry,material);
  const a=new T.Bone(),b=new T.Bone(),c=new T.Bone();mesh.add(a);a.add(b);b.add(c);
  b.position.set(side*.092,-.02,0);c.position.y=-.42;
  mesh.updateMatrixWorld(true);mesh.bind(new T.Skeleton([a,b,c]));mesh.frustumCulled=false;
  return {mesh,hip:b,knee:c};
}

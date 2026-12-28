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
  // clothMat/ vertexColors 재질은 color 속성이 없으면 three.js 가 검정(0,0,0)으로 그리므로
  // 색을 지정하지 않은 연속 표면에는 흰색(1,1,1)을 채워 넣는다.
  if(c.length===p.length)g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  else{const w=new Float32Array(p.length).fill(1);g.setAttribute('color',new T.Float32BufferAttribute(w,3));}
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
export function reducedSurface(g,step=3){
  if(g.morphAttributes?.position?.length)return g;
  let levels=lodCache.get(g);if(!levels){levels=new Map();lodCache.set(g,levels);}
  if(levels.has(step))return levels.get(step);
  const grid=g.userData.grid;if(!grid)return g;
  const {rows,cols,reverse}=grid;
  const a=[],b=[],idx=[];
  for(let i=0;i<rows;i+=step)a.push(i);a.push(rows);
  for(let j=0;j<cols;j+=step)b.push(j);b.push(cols);
  for(let i=0;i<a.length-1;i++)for(let j=0;j<b.length-1;j++){
    const v=a[i]*(cols+1)+b[j],w=a[i+1]*(cols+1)+b[j],x=a[i]*(cols+1)+b[j+1],y=a[i+1]*(cols+1)+b[j+1];
    if(reverse)idx.push(v,w,x,w,y,x);else idx.push(v,x,w,w,x,y);
  }
  const low=new T.BufferGeometry();for(const name in g.attributes)low.setAttribute(name,g.attributes[name]);
  low.setIndex(idx);low.boundingBox=g.boundingBox;low.boundingSphere=g.boundingSphere;
  levels.set(step,low);return low;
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
// Individual garment silhouettes and anatomical volumes. Wrinkles are localized
// around the armpits, waist and hem; seams follow the underlying fabric surface.
function torsoRows(style,frame){
  const bulky=style==='oversized'||style==='coat',crop=style==='crop',vest=style==='vest',jacket=style==='jacket'||style==='blazer';
  const k=bulky?1.075:jacket?1.035:style==='slim'?.96:1, f=frame==='f';
  const rows=[
    [crop?.103:-.086,(crop?.149:.177)*k,.112*k,-.004],
    [crop?.112:-.074,(crop?.151:.177)*k,.110*k,-.004],
    [.035,.163*k,.106*k,-.003],[.121,(f?.142:.151)*k,.101*k,-.006],
    [.194,(f?.157:.169)*k,.109*k,-.003],[.256,.181*k,.111*k,-.002],
    [.292,.192*k,.104*k,-.003],[.323,(vest?.167:.199)*k,.088*k,0],
    [.347,(vest?.145:.178)*k,.072*k,0],[.366,.120,.063,0],
    [.376,.071,.052,0],[.381,.051,.046,0]
  ];
  return rows.filter((r,i)=>i<2||r[0]>rows[1][0]);
}
function bodyPoint(style,frame,y,a){
  const rows=torsoRows(style,frame),[rx,rz,zc]=interp(rows,y),f=frame==='f',front=Math.max(0,Math.cos(a)),back=Math.max(0,-Math.cos(a)),side=Math.abs(Math.sin(a));
  const X=Math.sin(a)*rx,foldAmp=style==='blazer'?.0017:style==='oversized'||style==='coat'?.0036:.0025;
  // chest and scapular masses; muscular torso is not a round cylinder
  const pec=(f?.010:.008)*gauss(Math.abs(X)-.077,.047)*gauss(y-.248,.047)*front;
  const abs=.004*gauss(X,.070)*gauss(y-.115,.055)*front;
  const shoulder=.0055*gauss(Math.abs(X)-.135,.052)*gauss(y-.303,.034)*front;
  const scap=.006*gauss(Math.abs(X)-.083,.052)*gauss(y-.265,.059)*back;
  const hem=gauss(y-(style==='crop'?.125:-.042),.048);
  const armpit=gauss(y-.247,.075)*side**4;
  const waist=gauss(y-.075,.074)*side**2;
  const wave=foldAmp*(.87*hem*Math.sin(y*98+a*5)+.95*armpit*Math.sin(y*110-a*7+.4)+.66*waist*Math.sin(y*79+a*4)+.18*Math.sin(y*58-a*6));
  const z=zc+Math.cos(a)*(rz+wave)+pec+abs+shoulder-scap;
  const shade=1-.065*hem*(.5+.5*Math.sin(y*98+a*5))-.045*armpit*(.5+.5*Math.sin(y*110-a*7+.4));
  return {pos:[X+Math.sin(a)*wave,y,z],color:[shade,shade,shade]};
}
export function torsoSurface(style='tee',frame='m'){
  const rows=torsoRows(style,frame);
  return cached('torso4'+style+frame,()=>surface(46,54,(v,u)=>{
    const y=mix(rows[0][0],rows.at(-1)[0],v);
    return bodyPoint(style,frame,y,u*TAU);
  }));
}
function torsoZ(style,frame,x,y){
  const rows=torsoRows(style,frame),[rx]=interp(rows,y),a=Math.asin(clamp(x/rx,-.995,.995));
  return bodyPoint(style,frame,y,a).pos[2];
}
function clothPatch(key,style,frame,fn,rows=22,cols=30){
  return cached('tailor4'+key+style+frame,()=>surface(rows,cols,(v,u)=>{
    const [x,y,d=0]=fn(v,u); return {pos:[x,y,torsoZ(style,frame,x,y)+.0017+d]};
  }));
}
export function jacketPanel(style,frame,kind){
  return clothPatch(kind,style,frame,(v,u)=>{
    const y=mix(.112,.366,v);
    const width=kind==='inner'?mix(.008,.055,smooth(v)):.020;
    const x=(2*u-1)*width;
    return [x,y,.0012];
  });
}
export function jacketLapel(style,frame,side){
  return clothPatch('lapel'+side,style,frame,(v,u)=>{
    const y=mix(.157,.365,v),outer=mix(.011,.092,smooth(v)),inner=mix(.007,.042,v);
    const x=side*mix(inner,outer,u);
    const notch=.013*gauss(v-.76,.05)*u;
    return [x,y-notch,.0025+.006*Math.sin(PI*u)*Math.sin(PI*v)];
  },26,14);
}
export function tailoredNeck(style,frame,kind){
  const rows=torsoRows(style,frame);
  // thin rounded binding following collar line; rings are fabric, not floating blocks
  return cached('binding'+kind+style+frame,()=>surface(8,56,(v,u)=>{
    const a=u*TAU,cs=Math.cos(a),drop=kind==='polo'?.022:kind==='hood'?.007:.018;
    const y=.376-drop*Math.max(0,cs)+(v-.5)*.011;
    const q=bodyPoint(style,frame,clamp(y,rows[0][0],.381),a).pos;
    return {pos:[q[0]+Math.sin(a)*.0035,q[1],q[2]+cs*.0035]};
  }));
}
// Crossbody strap that follows the torso surface (front & back) instead of a straight floating bar.
export function crossbodyStrap(style,frame,back=false){
  return cached('cbstrap4'+style+frame+back,()=>surface(26,6,(v,u)=>{
    const rows=torsoRows(style,frame),sign=back?-1:1,t=v;
    const dx=(-.146-.112)*sign,dy=.030-.340,dl=Math.hypot(dx,dy)||1,px=-dy/dl,py=dx/dl;
    const x=mix(.112*sign,-.146*sign,t)+px*(u-.5)*.034;
    const y=clamp(mix(.340,.030,t)+py*(u-.5)*.034,rows[0][0]+.012,.368);
    const [rx]=interp(rows,y),s=clamp(x/Math.max(rx,.001),-.985,.985);
    const a=back?Math.PI-Math.asin(s):Math.asin(s);
    const q=bodyPoint(style,frame,y,a).pos,off=.0052;
    return {pos:[q[0]+Math.sin(a)*off,y,q[2]+Math.cos(a)*off],color:[.94,.94,.94]};
  }));
}
// V4.2 backpack shoulder strap: one continuous band that rides the torso surface from the
// chest, over the shoulder ridge, and down the back, so it stays glued to the body in
// standing, walking and fallen poses (replaces the old straight boxes that floated).
export function backpackStrap(style,frame,side){
  return cached('bpstrap4'+style+frame+side,()=>{
    const rows=torsoRows(style,frame),N=36,W=.036;
    const yLo=.185,yTop=.369,yBack=.248;
    const rxAt=yy=>Math.max(interp(rows,clamp(yy,rows[0][0],.381))[0],.001);
    const at=t=>{
      if(t<=.46){
        const u=t/.46,y=mix(yLo,yTop,u*.62+smooth(u)*.38),x=side*mix(.098,.086,smooth(u));
        return [y,Math.asin(clamp(x/rxAt(y),-.985,.985))];
      }
      if(t<=.62){
        const u=(t-.46)/.16,af=Math.asin(clamp(side*.086/rxAt(yTop),-.985,.985));
        return [yTop+.0025*Math.sin(PI*u),mix(af,PI-af,smooth(u))];
      }
      const u=(t-.62)/.38,y=mix(yTop,yBack,u*.62+smooth(u)*.38),x=side*mix(.086,.100,smooth(u));
      return [y,PI-Math.asin(clamp(x/rxAt(y),-.985,.985))];
    };
    const P=(y,a)=>{const q=bodyPoint(style,frame,clamp(y,rows[0][0]+.004,.381),a).pos;return new T.Vector3(q[0],q[1],q[2]);};
    return surface(N,4,(v,u)=>{
      const t=v,[y,a]=at(t),[y2,a2]=at(Math.min(1,t+.006)),[y1,a1]=at(Math.max(0,t-.006));
      const p=P(y,a),tg=P(y2,a2).sub(P(y1,a1)).normalize(),ea=.02,ey=.001;
      const dy=P(clamp(y+ey,rows[0][0],.381),a).sub(P(clamp(y-ey,rows[0][0],.381),a));
      const da=P(y,a+ea).sub(P(y,a-ea));
      const n=new T.Vector3().crossVectors(da,dy).normalize();
      const b=new T.Vector3().crossVectors(n,tg).normalize();
      const w=(u-.5)*W,off=.0056+.0012*Math.sin(PI*Math.min(1,t/.12))+.0012*Math.sin(PI*Math.max(0,(1-t)/.12));
      const q=p.clone().addScaledVector(b,w).addScaledVector(n,off);
      const shade=.95-.05*Math.abs(u-.5)*2;
      return {pos:[q.x,q.y,q.z],color:[shade,shade,shade]};
    },true);
  });
}
// Ribbed hem band that hugs the torso surface instead of a floating cylinder (no z-fighting).
export function tailoredHem(style,frame){
  return cached('hemrib4'+style+frame,()=>surface(6,54,(v,u)=>{
    const rows=torsoRows(style,frame),y0=rows[0][0]+.004,y1=y0+.030;
    const a=u*TAU,y=mix(y0,y1,v),q=bodyPoint(style,frame,y,a).pos,cs=Math.cos(a),sn=Math.sin(a);
    const off=.0026+.0010*Math.sin(v*PI);
    const shade=.93-.05*Math.sin(v*PI);
    return {pos:[q[0]+sn*off,y,q[2]+cs*off],color:[shade,shade,shade]};
  }));
}
export function tailoredPocket(style,frame,side,chest=false){
  return clothPatch('pocket'+side+chest,style,frame,(v,u)=>{
    const x=side*(.058+.077*u),y=(chest?.233:.012)+.022*u+(v-.5)*.012;
    return [x,y,.0016+Math.sin(PI*v)*.0008];
  },6,26);
}
export function zipperBand(style,frame){
  const rows=torsoRows(style,frame),lo=Math.max(rows[0][0]+.016,.0),hi=.354;
  return clothPatch('zipper',style,frame,(v,u)=>[(u-.5)*.009,mix(lo,hi,v),.0029],42,5);
}
export function zipperTeeth(style,frame){
  const rows=torsoRows(style,frame),lo=Math.max(rows[0][0]+.016,.0),hi=.354;
  return clothPatch('zipperTeeth',style,frame,(v,u)=>{
    const y=mix(lo,hi,v);return [(u-.5)*.0029,y,.0045+.0006*Math.sin(v*TAU*40)];
  },80,3);
}
export function tailorSeam(style,frame,kind,side=1){
  return clothPatch('seam'+kind+side,style,frame,(v,u)=>{
    if(kind==='shoulder'){
      const x=side*mix(.055,.171,v),y=.362-.030*v+(u-.5)*.003;
      return [x,y,.0006];
    }
    if(kind==='front'){
      const y=mix(Math.max(torsoRows(style,frame)[0][0]+.01,.0),.284,v),x=side*(.141-.011*Math.sin(v*PI))+(u-.5)*.0025;
      return [x,y,.0006];
    }
    return [side*mix(.03,.15,v),.020+(u-.5)*.003,.0007];
  },32,4);
}
export function tailoredTie(style,frame){
 return clothPatch('tie',style,frame,(v,u)=>{
  const y=mix(.146,.333,v),w=mix(.026,.016,v)*smooth(clamp(v/.07,0,1));
  return [(u-.5)*w,y,.0045+.0011*Math.sin(PI*u)];
 },24,12);
}
export function tieKnot(style,frame){
 return clothPatch('tieKnot',style,frame,(v,u)=>[(u-.5)*mix(.019,.027,v),mix(.315,.345,v),.007+.001*Math.sin(u*PI)],12,12);
}
export function neckSurface(){
  // V4.2: the upper cervical column sits slightly back so the chin overhangs it and the nape tapers in.
  return loft('neck-real2',[[.058,.072,.062,0],[.105,.056,.050,0],[.139,.046,.042,-.004],[.177,.045,.042,-.004],[.195,.044,.038,-.003]],{rings:16,sides:25});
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
export function armSurface(kind,side=1){
  const long=kind==='long', short=kind==='short';
  const r=long?1.11:1;
  if(short)return loft('armShortReal4'+side,[[-.167,.051,.048,.001],[-.158,.055,.050,.001],[-.12,.056,.053,.001],[-.055,.058,.054,0,-side*.002],[0,.054,.049,0,-side*.009],[.023,.043,.039,0,-side*.023],[.036,.012,.014,0,-side*.034],[.040,.001,.001,0,-side*.036]],{rings:18,sides:22,fold:.0013});
  return weighted(loft('armReal4'+kind+side,[
    [-.555,.021*r,.021*r,0],[-.53,.026*r,.024*r,0],[-.46,.035*r,.029*r,.004],
    [-.38,.040*r,.037*r,.006],[-.32,.037*r,.035*r,-.002],[-.29,.036*r,.037*r,0],
    [-.24,.043*r,.041*r,.004],[-.16,.048*r,.048*r,.003],
    [-.08,.052*r,.051*r,-.002,-side*.001],[0,.048*r,.047*r,0,-side*.007],[.022,.037*r,.035*r,0,-side*.020],[.034,.001,.001,0,-side*.031]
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
export function shoeSurface(style,sole=false,side=1){
  const dress=style==='dress_shoes',run=style==='running_shoes',boot=style==='chelsea_boots'||style==='hightop_sneakers',sandals=style==='sandals';
  const profile=[
    [-.080,.001,-.070],[-.071,.031,-.040],[-.053,.043,boot?.073:.002],
    [-.023,.049,boot?.083:.030],[.023,.049,boot?.060:.026],
    [.065,.051,.012],[.111,.055,-.012],[.155,.051,-.028],
    [dress?.183:.192,.032,-.044],[dress?.194:.203,.001,-.075]
  ];
  return cached('shoe4'+style+sole+side,()=>surface(42,38,(v,u)=>{
    const z=mix(profile[0][0],profile.at(-1)[0],v),[r,top]=interp(profile,z),a=u*TAU;
    const cs=Math.cos(a),sn=Math.sin(a),w=sole?r+.003*Math.sin(PI*v):r;
    const shift=-side*.009*gauss(z-.148,.052),x=shift+w*sn;
    const y=sole?-.098+.012*Math.sign(cs)*Math.pow(Math.abs(cs),.23):
      cs>=0?-.087+(top+.087)*Math.pow(cs,.73):-.087-.001*Math.abs(cs);
    const edge=1-.07*Math.pow(Math.abs(sn),4);return {pos:[x,y,z],color:[edge,edge,edge]};
  },true));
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
    const r=kind==='wide_cargo'?1.19:kind==='slacks'||kind==='chinos'?1.08:1;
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
      const kneeF=gauss(y+.44,.095),cuffF=gauss(y+.82,.065),hipF=gauss(y+.16,.076);
      const fold=.0028*kneeF*Math.sin(y*117+a*3)+.0026*cuffF*Math.sin(y*151-a*3)+.0016*hipF*Math.sin(y*90+a*5)+.0005*Math.sin(v*90-a*2);
      const crease=(kind==='slacks'||kind==='chinos')?.0025*Math.pow(Math.abs(Math.cos(a)),28)*smooth(clamp((-y-.10)/.15,0,1)):0;
      return {pos:[mix(legX,pelvisX,blend)+Math.sin(a)*fold*(1-blend),y,mix(zc+Math.cos(a)*rz,pelvisZ,blend)+Math.cos(a)*(fold+crease)*(1-blend)]};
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

/*
 * GEOMETRIC ROLLING STOCK – 2026-12-23
 * Entirely new shell and mechanical model, using the original game API.
 * Zero exterior body image textures: holes, glass, recesses, door skins,
 * corner radii, headlights, crash structures and grilles are actual meshes.
 * Only lettering & electronic display characters use canvas textures.
 */
import * as T from '../landing/vendor/three.module.min.js';
import {getCarSpecs,getLiveryBands,colorAt} from './data.js?v=20261223trains14';
import {profileFor} from './sculpt-profiles.js?v=20261223trains14';
import {BoxBatch,CylBatch,mergeTransformed} from './batch.js?v=20261223trains5';
export const GAP=.62,CONTACT_Y=5.16;
const v3=(x,y,z)=>new T.Vector3(x,y,z), clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
const YUP=v3(0,1,0),QX=new T.Quaternion().setFromAxisAngle(v3(0,0,1),Math.PI/2),QZ=new T.Quaternion().setFromAxisAngle(v3(1,0,0),Math.PI/2);
const TAU=Math.PI*2;
function smooth(points,t){
  t=clamp(t);let i=0;while(i<points.length-2&&points[i+1][0]<t)i++;
  const a=points[i],b=points[i+1],d=b[0]-a[0],u=clamp((t-a[0])/d);
  const prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+2)];
  const slope=(p,q)=>(q[1]-p[1])/Math.max(1e-8,q[0]-p[0]);
  const sec=slope(a,b),sa=i===0?sec:slope(prev,a),sb=i===points.length-2?sec:slope(b,next);
  const m0=sa*sec<=0?0:Math.sign(sec)*Math.min(Math.abs(sa),Math.abs(sec)*2),m1=sb*sec<=0?0:Math.sign(sec)*Math.min(Math.abs(sb),Math.abs(sec)*2);
  return (2*u**3-3*u*u+1)*a[1]+(u**3-2*u*u+u)*m0*d+(-2*u**3+3*u*u)*b[1]+(u**3-u*u)*m1*d;
}
function rr(x0,y0,x1,y1,r=.04){
  r=Math.max(0,Math.min(r,(x1-x0)/2-.0001,(y1-y0)/2-.0001));
  if(r<.0001)return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  const a=[];
  for(const [x,y,start] of [[x1-r,y0+r,-Math.PI/2],[x1-r,y1-r,0],[x0+r,y1-r,Math.PI/2],[x0+r,y0+r,Math.PI]]){
    for(let i=0;i<=4;i++){const q=start+i*Math.PI/8;a.push([x+r*Math.cos(q),y+r*Math.sin(q)]);}
  }return a;
}
function roundedPoly(points,r=.05){
  const result=[];
  for(let i=0;i<points.length;i++){
    const a=points[(i+points.length-1)%points.length],b=points[i],c=points[(i+1)%points.length];
    const d1=Math.hypot(a[0]-b[0],a[1]-b[1]),d2=Math.hypot(c[0]-b[0],c[1]-b[1]),s1=Math.min(.3,r/d1),s2=Math.min(.3,r/d2);
    const u=[lerp(b[0],a[0],s1),lerp(b[1],a[1],s1)],v=[lerp(b[0],c[0],s2),lerp(b[1],c[1],s2)];
    for(let j=0;j<=4;j++){const t=j/4;result.push([(1-t)**2*u[0]+2*t*(1-t)*b[0]+t*t*v[0],(1-t)**2*u[1]+2*t*(1-t)*b[1]+t*t*v[1]]);}
  }return result;
}
const loop=d=>d.poly?roundedPoly(d.poly,d.rad):rr(d.z0,d.y0,d.z1,d.y1,d.rad);
function shrink(poly,sx=.90,sy=sx){const x=poly.reduce((s,p)=>s+p[0],0)/poly.length,y=poly.reduce((s,p)=>s+p[1],0)/poly.length;return poly.map(p=>[lerp(x,p[0],sx),lerp(y,p[1],sy)]);}
function bbox(poly){return [Math.min(...poly.map(p=>p[0])),Math.min(...poly.map(p=>p[1])),Math.max(...poly.map(p=>p[0])),Math.max(...poly.map(p=>p[1]))];}
function ellipse(x,y,rx,ry,n=24){return Array.from({length:n},(_,i)=>[x+rx*Math.cos(i*TAU/n),y+ry*Math.sin(i*TAU/n)]);}
function lampLoop(l){
  if(l.kind==='round')return ellipse(l.z,l.y,l.w/2,l.h/2);
  if(l.kind==='snake')return roundedPoly([[l.z-l.w/2,l.y-l.h*.35],[l.z+l.w/2,l.y-l.h*.48+l.tilt*.05],[l.z+l.w*.48,l.y+l.h*.40+l.tilt*.05],[l.z-l.w*.43,l.y+l.h*.43]],.022);
  return rr(l.z-l.w/2,l.y-l.h/2,l.z+l.w/2,l.y+l.h/2,Math.min(l.w*.12,l.h*.24));
}
function makeMat(clay){
  const standard=(c,extra={})=>new T.MeshStandardMaterial({color:clay?0xf1f0ed:c,roughness:clay?.75:.48,metalness:clay?0:.22,...(clay?{}:extra),side:T.DoubleSide});
  return {shell:standard(0xffffff,{roughness:.36,metalness:.26}),frame:standard(0x20262b,{roughness:.66}),
    metal:standard(0xa4aab0,{roughness:.28,metalness:.78}),rubber:standard(0x26282c,{roughness:.88}),
    glass:clay?standard(0xffffff):new T.MeshPhysicalMaterial({color:0x426074,roughness:.09,metalness:.14,transparent:true,opacity:.58,depthWrite:false,side:T.DoubleSide,clearcoat:1,clearcoatRoughness:.09}),
    lens:standard(0xdce5e8,{roughness:.15,metalness:.38}),dark:standard(0x20242b),
    light:standard(0xf1f0e7,{emissive:0xffe9b0,emissiveIntensity:0}),
    tail:standard(0xaa1824,{emissive:0xff1830,emissiveIntensity:0}),
    intLight:standard(0xe7e5db,{emissive:0xffedcb,emissiveIntensity:0}),
    wheel:new T.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.57,metalness:clay?0:.60}),
    batch:new T.MeshStandardMaterial({color:0xffffff,roughness:.66,metalness:clay?0:.16}),
  };
}
/* Analytical normals for parametric skins. Side and front map have opposite winding. */
function mappedNormal(map,u,v,flip){
  if(map.normal)return map.normal(u,v);
  const d=.00008,a=map(u-d,v,0),b=map(u+d,v,0),c=map(u,v-d,0),e=map(u,v+d,0);
  const n=b.sub(a).cross(e.sub(c));if(n.lengthSq()<1e-12)n.set(0,1,0);else n.normalize();
  return flip?n.negate():n;
}
function geom(ps,ns,cs,uv,ix){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ps,3));
  if(ns.length)g.setAttribute('normal',new T.Float32BufferAttribute(ns,3));if(cs.length)g.setAttribute('color',new T.Float32BufferAttribute(cs,3));if(uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(ix.length)g.setIndex(ix);if(!ns.length)g.computeVertexNormals();return g;
}
/*
 * Scanline polygon tessellation. Every polygon edge endpoint becomes a band
 * boundary. Even-odd intervals subtract holes exactly, not by pixel alpha.
 * Same boundary loops are reused for recessed reveals and glazing.
 */
function surface(outline,holes,map,{flip=false,depth=0,color=null,steps=.075,yStep=.032,bands=[],uvBox=null,breaks=[],paintSplits=[]}={}){
  const polygons=[outline,...holes],ys=new Set(bands);for(const p of polygons)for(const v of p)ys.add(v[1]);
  const bounds=bbox(outline);for(let y=bounds[1]+yStep;y<bounds[3];y+=yStep)ys.add(y);
  const rows=[...ys].filter(y=>y>=bounds[1]-1e-8&&y<=bounds[3]+1e-8).sort((a,b)=>a-b).filter((y,i,a)=>i===0||y-a[i-1]>1e-7);
  const ps=[],ns=[],cs=[],uv=[],ix=[],C=new T.Color();
  function vertex(u,v,c){const p=map(u,v,depth),n=mappedNormal(map,u,v,flip);ps.push(p.x,p.y,p.z);ns.push(n.x,n.y,n.z);
    if(color){C.set(c);cs.push(C.r,C.g,C.b);}if(uvBox)uv.push((u-uvBox[0])/(uvBox[2]-uvBox[0]),(v-uvBox[1])/(uvBox[3]-uvBox[1]));return ps.length/3-1;}
  for(let k=0;k<rows.length-1;k++){
    const y0=rows[k],y1=rows[k+1],ym=(y0+y1)/2;if(y1-y0<1e-7)continue;
    const edges=[];
    for(const p of polygons)for(let j=0;j<p.length;j++){
      const a=p[j],b=p[(j+1)%p.length];if((a[1]>ym)===(b[1]>ym))continue;
      const get=y=>lerp(a[0],b[0],(y-a[1])/(b[1]-a[1]));edges.push({m:get(ym),a:get(y0),b:get(y1)});
    }
    edges.sort((a,b)=>a.m-b.m);if(edges.length%2)throw Error('odd aperture contour');
    const paintEdges=paintSplits.map(fn=>({m:fn(ym),a:fn(y0),b:fn(y1)}));
    for(let j=0;j<edges.length;j+=2){
      const left=edges[j],right=edges[j+1];if(right.m-left.m<1e-6)continue;
      const sub=[left,right];
      for(const cut of paintEdges){
        if(cut.m>left.m+1e-6&&cut.m<right.m-1e-6)sub.push({m:cut.m,a:clamp(cut.a,left.a,right.a),b:clamp(cut.b,left.b,right.b)});
      }
      sub.sort((a,b)=>a.m-b.m);
      for(let h=0;h<sub.length-1;h++){
        const a=sub[h],b=sub[h+1];if(b.m-a.m<1e-6)continue;
        const col=color?color(ym,(a.m+b.m)/2):null;
        const divisions=Math.max(1,Math.ceil(Math.max(b.a-a.a,b.b-a.b)/steps));
        const ts=Array.from({length:divisions+1},(_,i)=>i/divisions);
        for(const x of breaks){const t=(x-a.m)/(b.m-a.m);if(t>1e-5&&t<1-1e-5)ts.push(t);}
        ts.sort((a,b)=>a-b);const uniq=ts.filter((v,i)=>i===0||v-ts[i-1]>1e-6);
        const n=uniq.length-1,start=ps.length/3;
        for(const t of uniq){vertex(lerp(a.a,b.a,t),y0,col);vertex(lerp(a.b,b.b,t),y1,col);}
        for(let i=0;i<n;i++){const a=start+2*i,b=a+2,c=a+1,d=a+3;if(flip)ix.push(a,c,b,b,c,d);else ix.push(a,b,c,b,d,c);}
      }
    }

  }
  return geom(ps,ns,cs,uv,ix);
}
/* Reveal ring: actual wall thickness between exterior cut edge and recessed insert. */
function reveal(outer,inner,map,d0=0,d1=-.065){
  const ps=[],ix=[];const n=outer.length;
  for(let i=0;i<n;i++){const a=outer[i],b=inner[i],p=map(a[0],a[1],d0),q=map(b[0],b[1],d1);ps.push(...p.toArray(),...q.toArray());}
  for(let i=0;i<n;i++){const a=2*i,b=2*((i+1)%n);ix.push(a,b,a+1,b,b+1,a+1);}
  return geom(ps,[],[],[],ix);
}
/* Static meshes with identical material are merged once per car. */
class Collector{
  constructor(parent){this.parent=parent;this.buckets=new Map();}
  add(g,m){if(!g.attributes.position.count){g.dispose();return;}let a=this.buckets.get(m);if(!a)this.buckets.set(m,a=[]);a.push(g);}
  flush(){
    for(const [m,gs] of this.buckets){
      const p=[],n=[],c=[],uv=[],ix=[];let start=0;
      for(const g of gs){const a=g.attributes.position,b=g.attributes.normal,col=g.attributes.color,u=g.attributes.uv;
        for(let j=0;j<a.count;j++){p.push(a.getX(j),a.getY(j),a.getZ(j));n.push(b.getX(j),b.getY(j),b.getZ(j));if(m.vertexColors)c.push(col?col.getX(j):1,col?col.getY(j):1,col?col.getZ(j):1);if(m.map)uv.push(u?u.getX(j):0,u?u.getY(j):0);}
        if(g.index)for(let j=0;j<g.index.count;j++)ix.push(start+g.index.getX(j));else for(let j=0;j<a.count;j++)ix.push(start+j);
        start+=a.count;g.dispose();
      }
      const mesh=new T.Mesh(geom(p,n,c,uv,ix),m);this.parent.add(mesh);
    }
    this.buckets.clear();
  }
}
function rectDisplay(txt,clay,w=512,h=96,fg='#ffcc72',background=true){
  if(clay||typeof document==='undefined')return null;
  const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');if(!ctx)return null;
  if(background){ctx.fillStyle='#101619';ctx.fillRect(0,0,w,h);}ctx.font='bold '+Math.round(h*.73)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=fg;ctx.fillText(txt,w/2,h/2,w*.92);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return new T.MeshBasicMaterial({map:t,side:T.DoubleSide,transparent:!background,depthWrite:background});
}
function dimensions(cfg,p){
  return getCarSpecs(cfg).map(s=>{
    const lead=s.nose!=='none';const high=cfg.cat==='highspeed';
    const len=high?(lead?p.length:(cfg.id==='ktx-1'?s.len:18.7)):(p.length?(s.double?s.len:lead?p.length:(p.coachLength??p.length)):s.len);
    const bottom=s.double?s.cy-s.h:p.shellBottom??s.cy-s.h,roof=s.double?s.cy+s.h:p.roofY??s.cy+s.h;
    return {...s,len,cy:(roof+bottom)/2,h:(roof-bottom)/2,w:p.width?p.width/2:s.w,noseLen:lead?(p.noseLen??cfg.nose.len):0,
      carType:high?(lead?'loco':'coach'):s.carType,powered:cfg.cat==='line1'||(cfg.cat==='itx')||lead};
  });
}
/* A car side is the actual x-y projection of a curved shell with window openings.
 * Front end is a height/lateral setback surface. These share the SAME outline.
 */
function sculpture(spec,p){
  const bottom=spec.cy-spec.h,height=spec.h*2,w=spec.w,tip=spec.len/2,rear=-tip,lead=spec.nose!=='none',start=tip-spec.noseLen;
  const width=t=>Math.max(0,smooth(p.section,clamp(t)));
  const y=t=>bottom+height*t;
  const frontScale=lead?p.scale:1,drop=lead?(p.noseDrop||0):0,faceY=t=>y(t)-drop*(1-t);
  const outlineYs=[...new Set([...Array.from({length:65},(_,i)=>i/64),...p.section.map(a=>a[0]),...(lead?p.spine.map(a=>a[0]):[]),...(lead&&p.faceFrac?p.faceFrac.map(a=>a[0]):[]),...(lead&&p.noseSection?p.noseSection.map(a=>a[0]):[])])].sort((a,b)=>a-b);
  const frac=t=>lead?(p.faceFrac?smooth(p.faceFrac,t):frontScale):1;
  const fw=t=>lead&&p.noseSection?smooth(p.noseSection,t):width(t)*frac(t);
  // An independently tapered cross-section at every elevation; no clipped flat
  // slab at the junction between a pointed nose and the passenger body.
  const centerX=t=>lead?Math.max(start+.002,tip-smooth(p.spine,t)):tip;
  const setback=(u,t)=>{const room=Math.max(.001,centerX(t)-start-.001),widthAt=Math.max(.01,fw(t)),q=clamp(Math.abs(u)/widthAt);
    const power=p.corner||p.power,rounded=1-Math.sqrt(Math.max(0,1-q*q));
    const mix=p.planBlend??(power>4?.20:power>3?.40:.65);
    const raw=p.edge*(p.edgeByHeight?smooth(p.edgeByHeight,t):1)*Math.pow(widthAt,power)*lerp(Math.pow(q,power),rounded,mix)*(.71+.29*Math.sin(Math.PI*t));
    return room*(-Math.expm1(-raw/room));};
  const xf=(u,t)=>lead?centerX(t)-setback(u,t):tip;
  const edgeX=t=>xf(fw(t),t);
  // Longitudinal plan taper, shared by every exterior opening and fitting.
  // Leave the passenger body, cross-sections and height profile unchanged.
  const taper=lead?(p.noseTaper||0):0;
  const planScale=x=>{const f=clamp((x-start)/Math.max(.001,tip-start));return lead&&p.planTaper?smooth(p.planTaper,f):1-taper*f*f*(3-2*f);};
  const faceMap=(u,t,d=0)=>{const x=xf(u,t);return v3(x+d,faceY(t),u*w*planScale(x));};
  if(lead)faceMap.normal=(u,t)=>{
    const d=.00012,a=faceMap(u-d,t),b=faceMap(u+d,t),c=faceMap(u,t-d),e=faceMap(u,t+d);
    const n=e.sub(c).cross(b.sub(a)).normalize();
    const rel=Math.abs(u)/Math.max(.001,fw(t)),blend=clamp((rel-.88)/.12);
    // At the actual outer seam the normal must equal the side shell normal.
    if(blend>0){
      const diff=w*(fw(t+d)-fw(t-d))/(2*d*(height+drop));
      const sd=Math.sign(u)||1;
      const target=taper?mappedNormal(sideMap(sd),edgeX(t),t,sd<0):v3(0,-diff,sd).normalize();
      n.lerp(target,blend*blend*(3-2*blend)).normalize();
    }return n;
  };
  const ease=(x,t)=>{
    const a=lead?clamp((x-start)/Math.max(.001,edgeX(t)-start)):0;
    return a*a*(3-2*a);
  };
  const sideY=(x,t)=>y(t)-drop*(1-t)*ease(x,t);
  const sideMap=sd=>(x,t,d=0)=>v3(x,sideY(x,t),sd*(w*lerp(width(t),fw(t),ease(x,t))*planScale(x)+d));
  // Convert a measured side elevation in metres to the shared parametric skin.
  const sideT=(x,Y)=>{let a=0,b=1;for(let i=0;i<28;i++){const t=(a+b)/2;if(sideY(x,t)<Y)a=t;else b=t;}return (a+b)/2;};
  const capY=(t,x)=>sideY(x,t);

  // Flat floor and broad roof crown terminate in actual horizontal panels.
  const contour=(fn)=>[...outlineYs.map(t=>[fn(t),t]),...outlineYs.slice().reverse().map(t=>[-fn(t),t])];
  const frontOutline=contour(fw);
  const sideOutline=[[rear,0],...outlineYs.map(t=>[edgeX(t),t]),[rear,1]];
  const rearMap=(u,t,d=0)=>v3(rear-d,y(t),u*w),rearOutline=contour(width);
  const capOutline=t=>{
    const e=edgeX(t),k=Math.max(1,Math.ceil((e-rear)/.16)),right=[],front=[];
    for(let i=0;i<=k;i++){const x=lerp(rear,e,i/k);right.push([x,sideMap(1)(x,t).z]);}
    for(let i=1;i<64;i++){const u=lerp(fw(t),-fw(t),i/64);const q=faceMap(u,t);front.push([q.x,q.z]);}
    return [...right,...front,...right.slice().reverse().map(([x,z])=>[x,-z])];
  };
  return {bottom,height,w,tip,rear,start,y,width,edgeX,faceY,faceMap,sideMap,sideY,sideT,capY,planScale,drop,frontOutline,sideOutline,rearMap,rearOutline,lead,capOutline,outlineYs};

}
/* Door/window locations are geometric openings, not stripes. */
function sideLayout(cfg,s,p,sc){
  const lead=sc.lead,L=s.len;
  const doors=[],windows=[],cabDoors=[];
  if(s.carType==='loco'&&p.powerCab){
    const P=p.powerCab,at=(d,t)=>[sc.tip-d,t],poly=pts=>roundedPoly(pts.map(([d,t])=>at(d,t)),.018);
    const [d,w,t0,t1]=P.door;
    const outline=poly([[d+w/2,t0],[d-w/2,t0],[d-w/2,t1-.02],[d+w/2,t1]]);
    if(contained(outline,sc.sideOutline))cabDoors.push({poly:outline,window:null,x:sc.tip-d,t0,t1});
    else console.warn(cfg.id,'power crew door clipped');
    for(const pts of P.glass){
      const q=poly(pts),b=bbox(q);
      if(contained(q,sc.sideOutline)&&!cabDoors.some(v=>overlaps(v.poly,q)))windows.push({poly:q,x0:b[0],x1:b[2],t0:b[1],t1:b[3],cab:true});
      else console.warn(cfg.id,'power cab side window clipped',JSON.stringify(b));
    }
    const mask=poly(P.glassMask),vents=[];
    // Each grill is an actual opening behind a separate ribbed screen.
    for(const [kind,range] of [['roof',P.roofVent],['body',P.bodyVent]]){
      const [a,b,lo,hi]=range;
      const count=kind==='roof'?4:3,spacing=(b-a)/count;
      for(let i=0;i<count;i++){
        const near=a+i*spacing+.035,far=a+(i+1)*spacing-.035;
        const q=rr(sc.tip-far,lo,sc.tip-near,hi,.010);
        if(contained(q,sc.sideOutline)&&![...windows,...cabDoors,...vents].some(v=>overlaps(v.poly,q)))vents.push({poly:q,kind});
        else console.warn(cfg.id,'power intake clipped',kind,i);
      }
    }
    return {doors,windows,cabDoors,vents,mask};
  }
  const door=(x,w,h,y0)=>{const t0=clamp((y0-sc.bottom)/sc.height,.022,.26),t1=clamp(t0+h/sc.height,t0+.40,.87);
    doors.push({x,w,t0,t1,poly:rr(x-w/2,t0,x+w/2,t1,p.doorR)});};
  if(cfg.cat==='line1'){
    for(const x of [-.366,-.128,.128,.366].map(a=>a*L))door(x,1.36,1.87,sc.bottom+.055);
  }else if(s.carType==='loco'){
    door(Math.min(sc.start-.78,sc.tip-4),.75,1.82,sc.bottom+.12);
  }else{
    const last=lead?sc.start-1.35:sc.tip-1.7;
    const dw=p.doorWidth||1.0;
    door(-L/2+1.72,dw,1.85,s.double?sc.bottom+.38:p.floorY??(sc.bottom+.08));
    if((!lead||!p.frontStyle)&&last>-L/2+3.2)door(last,dw,1.85,s.double?sc.bottom+.38:p.floorY??(sc.bottom+.08));
  }
  const frontBound=lead?((p.frontStyle||p.metroCab)?sc.tip-p.cabDoorDist-p.cabDoorWidth/2-1.0:Math.min(sc.start-.45,sc.edgeX(.66)-1.16)):sc.tip-.50;
  const blocks=doors.map(d=>[d.x-d.w/2-.23,d.x+d.w/2+.23]).sort((a,b)=>a[0]-b[0]);
  let cur=sc.rear+.48;const gaps=[];
  for(const [a,b] of blocks){if(a>cur)gaps.push([cur,Math.min(a,frontBound)]);cur=Math.max(cur,b);}
  if(cur<frontBound)gaps.push([cur,frontBound]);
  const window=(x0,x1,t0,t1,cab=false)=>{if(x1-x0>.36&&t1>t0)windows.push({x0,x1,t0,t1,cab,poly:rr(x0,t0,x1,t1,cab?.045:cfg.cat==='line1'?.025:.055)});};
  if(s.carType!=='loco'){
    for(const [a,b] of gaps){
      if(b-a<.70)continue;
      const n=Math.max(1,Math.round((b-a)/p.sideWindow)),slot=(b-a)/n;
      for(let i=0;i<n;i++){
        const x=a+i*slot,trim=cfg.cat==='line1'?.18:.105;
        if(s.double){
          window(x+trim,x+slot-trim,.18,.36);window(x+trim,x+slot-trim,.57,.78);
        }else window(x+trim,x+slot-trim,cfg.cat==='line1'?.28:(p.seatWindow?.[0]??.32),cfg.cat==='line1'?.64:(p.seatWindow?.[1]??.65));
      }
    }
  }
  if(lead&&(p.frontStyle||p.metroCab)){
    // Each control-car side is measured in x-distance behind the actual prow.
    // Clip only the slightly slanted upper corner to the actual outer boundary.
    const point=(dist,Y)=>{
      let x=sc.tip-dist,t=sc.sideT(x,Y);
      for(let i=0;i<5;i++){x=Math.min(x,sc.edgeX(t)-.065);t=sc.sideT(x,Y);}
      return [x,t];
    };
    const d=p.cabDoorDist,w=p.cabDoorWidth,lo=p.floorY-.08,hi=p.cabDoorTop;
    const corners=[point(d+w/2,lo),point(d-w/2,lo),point(d-w/2,hi-.08),point(d+w/2,hi)];
    const outline=roundedPoly(corners,.024);
    const at=(u,v)=>corners[0].map((_,i)=>lerp(lerp(corners[0][i],corners[1][i],u),lerp(corners[3][i],corners[2][i],u),v));
    const win=roundedPoly([at(.23,.49),at(.77,.49),at(.77,.89),at(.23,.89)],.017);
    if(contained(outline,sc.sideOutline)&&contained(win,outline)){
      cabDoors.push({poly:outline,window:win,x:sc.tip-d,t0:sc.sideT(sc.tip-d,lo),t1:sc.sideT(sc.tip-d,hi)});
    }else console.warn(cfg.id,"cab door clipped",contained(outline,sc.sideOutline),contained(win,outline),JSON.stringify(bbox(outline)),JSON.stringify(bbox(win)));
    const cd=p.cabSideDist,cw=p.cabSideWidth,cy=p.cabSideY,ch=p.cabSideH;
    const sidepts=(p.frontStyle==='cheongchun'||p.metroCab)?
      [point(cd+cw/2,cy-ch/2),point(cd-cw/2,cy-ch/2),point(cd-cw/2+.06,cy+ch/2),point(cd+cw/2,cy+ch/2)]:
      [point(cd+cw/2,cy-ch/2),point(cd-cw/2,cy-ch*.36),point(cd+cw*.25,cy+ch/2),point(cd+cw/2,cy+ch/2)];
    const poly=roundedPoly(sidepts,.027),b=bbox(poly);
    if(contained(poly,sc.sideOutline)&&!cabDoors.some(q=>overlaps(q.poly,poly))){
      windows.push({poly,x0:b[0],x1:b[2],t0:b[1],t1:b[3],cab:true});
    }else console.warn(cfg.id,"cab side clipped",contained(poly,sc.sideOutline),cabDoors.some(q=>overlaps(q.poly,poly)),JSON.stringify(b));
  }else if(lead){
    const hi=cfg.cat==='highspeed',itx=cfg.cat==='itx',x1=Math.min(sc.edgeX(.77)-.19,sc.start+(hi?1.02:itx?.95:.22)),x0=x1-(hi?1.12:itx?1.24:.70);
    const t0=itx?.555:.57,t1=hi?.82:itx?.825:.79;
    if(!doors.some(d=>x0<d.x+d.w/2+.10&&x1>d.x-d.w/2-.10)&&!windows.some(r=>x0<r.x1+.08&&x1>r.x0-.08)){
      const old=windows.length;window(x0,x1,t0,t1,true);
      if(windows.length>old&&p.cabSide!=='square'){
        const k=p.cabSide==='itx-v'?.43:p.cabSide==='itx-round'?.22:p.cabSide==='itx-square'?.13:hi?.42:.12;
        windows.at(-1).poly=roundedPoly([[x0,t0],[x1,t0],[x1-k,t1],[x0+.055,t1]],.035);
      }
    }
  }
  return {doors,windows,cabDoors};
}
function insidePolygon(p,poly){
  let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }return hit;
}
const contained=(a,b)=>a.every(p=>insidePolygon(p,b));
function overlaps(a,b){
  if(a.some(p=>insidePolygon(p,b))||b.some(p=>insidePolygon(p,a)))return true;
  const d=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){
    const p=a[i],q=a[(i+1)%a.length],r=b[j],s=b[(j+1)%b.length];
    if(d(p,q,r)*d(p,q,s)<0&&d(r,s,p)*d(r,s,q)<0)return true;
  }return false;
}
function makeTrainCar(cfg,s,p,parts,mats,clay){
  const g=new T.Group();g.name=cfg.id+'-car-'+s.index;
  const sc=sculpture(s,p),layout=sideLayout(cfg,s,p,sc),stat=new Collector(g),box=new BoxBatch(),cyl=new CylBatch();
  const power=s.carType==='loco'?p.powerCab:null;
  const livery=p.bodyPaint||getLiveryBands(cfg,s),paint=t=>clay?0xf1f0ed:colorAt(sc.y(t),livery);
  const frontPaint=p.facePaint?((t,u=0)=>{
    if(clay)return 0xf1f0ed;
    let c=p.facePaint.base;
    for(const shape of p.facePaint.zones)if(insidePolygon([u,t],shape.poly))c=shape.color;
    return c;
  }):p.frontStyle?((t,u)=>{
    if(clay)return 0xf1f0ed;u=Math.abs(u);
    if(p.frontStyle==='saemaeul')return t<.30?'#bc1928':'#41454b';
    if(p.frontStyle==='cheongchun')return t>.60?(u>.73?'#58b747':'#25272b'):'#cdd1d3';
    return t>.85?'#4b5057':(u<(.39+.08*t)?'#273b4b':'#c51e2e');
  }):(t=>clay?0xf1f0ed:p.frontColors?(p.frontColors.find(q=>t<q[0])?.[1]??p.frontColors.at(-1)[1]):paint(t));
  const sidePaint=power?((t,x)=>{
    if(clay)return 0xf1f0ed;
    let c=paint(t);
    for(const q of power.paint)if(insidePolygon([sc.tip-x,t],q.poly))c=q.color;
    return c;
  }):sc.lead&&p.sideCheek?((t,x)=>clay?0xf1f0ed:sc.tip-x<smooth(p.sideCheek.distance,t)?p.sideCheek.c:paint(t)):sc.lead&&p.frontStyle?((t,x)=>{
    if(clay)return 0xf1f0ed;const dist=sc.tip-x,Y=sc.sideY(x,t);
    if(dist>p.noseLen+.35)return paint(t);
    if(p.frontStyle==='saemaeul'){
      if(Y>1.25+dist*.60)return '#41454b';
      if(Y> .11+dist*.75)return '#c9212b';
      return '#24292e';
    }
    if(p.frontStyle==='maeum'){
      if(Y>1.58+dist*.55)return '#373e47';
      const line=.88+Math.min(1.0,dist*.36);
      return Y<line-.09?'#343b42':Y<line+.11?'#e6e7e9':'#c51e2e';
    }
    return Y>1.91+dist*.47?'#55b745':Y<.65?'#9ba1a4':'#c7cbd0';
  }):paint;
  const bands=[livery.roofY,...livery.bands.flatMap(b=>[b.y0,b.y1])].map(y=>(y-sc.bottom)/sc.height);
  const sideSplits=[],frontSplits=[];
  const faceRows=p.facePaint?.zones.flatMap(q=>q.poly.map(v=>v[1]))||[];
  if(sc.lead&&!clay&&p.facePaint){
    for(const shape of p.facePaint.zones)for(let i=0;i<shape.poly.length;i++){
      const [a,b]=[shape.poly[i],shape.poly[(i+1)%shape.poly.length]];
      if(Math.abs(a[1]-b[1])>1e-7)frontSplits.push(t=>t>=Math.min(a[1],b[1])-1e-8&&t<=Math.max(a[1],b[1])+1e-8?lerp(a[0],b[0],(t-a[1])/(b[1]-a[1])):NaN);
    }
  }
  const powerRows=power?power.paint.flatMap(q=>q.poly.map(v=>v[1])):[];
  if(power&&!clay)for(const shape of power.paint)for(let i=0;i<shape.poly.length;i++){
    const a=shape.poly[i],b=shape.poly[(i+1)%shape.poly.length];
    if(Math.abs(a[1]-b[1])>1e-7)sideSplits.push(t=>t>=Math.min(a[1],b[1])-1e-8&&t<=Math.max(a[1],b[1])+1e-8?sc.tip-lerp(a[0],b[0],(t-a[1])/(b[1]-a[1])):NaN);
  }
  if(sc.lead&&!clay&&p.sideCheek&&!power)sideSplits.push(t=>sc.tip-smooth(p.sideCheek.distance,t));
  const doorPaint=(t)=>clay?0xf1f0ed:(p.doorColors?p.doorColors.find(q=>t<q.t)?.c||p.doorColors.at(-1).c:paint(t));
  const doorBands=p.doorColors?[...bands,...p.doorColors.map(q=>q.t)]:bands;
  if(sc.lead&&p.frontStyle&&!clay){
    const edge=sc.tip-p.noseLen-.35;
    const root=threshold=>t=>{
      let a=0,b=p.noseLen+.35;
      const f=d=>sc.sideY(sc.tip-d,t)-threshold(d);
      if(f(a)*f(b)>0)return f(a)>0?edge:sc.tip;
      for(let i=0;i<16;i++){const m=(a+b)/2;if(f(m)*f(a)>0)a=m;else b=m;}
      return sc.tip-(a+b)/2;
    };
    sideSplits.push(()=>edge);
    if(p.frontStyle==='saemaeul')sideSplits.push(root(d=>1.25+d*.60),root(d=>.11+d*.75));
    if(p.frontStyle==='maeum')sideSplits.push(root(d=>1.58+d*.55),root(d=>.79+Math.min(1,d*.36)),root(d=>.99+Math.min(1,d*.36)));
    if(p.frontStyle==='cheongchun')sideSplits.push(root(d=>1.91+d*.47),root(()=>.65));
    if(p.frontStyle==='maeum')frontSplits.push(t=>-.39-.08*t,t=>.39+.08*t);
    if(p.frontStyle==='cheongchun')frontSplits.push(()=>-.73,()=>.73);
  }
  const col=c=>clay?0xf1f0ed:c;
  const B=(x,y,z,a,b,c,m,q)=>box.add(x,y,z,a,b,c,col(m),q);
  const C=(x,y,z,r,h,m,q)=>cyl.add(x,y,z,r,h,col(m),q);
  const bar=(a,b,t,c)=>box.bar(a,b,t,col(c));
  const skin=mats.shell;skin.vertexColors=true;
  const doorGroups=new Map(),wheelPositions=new Map([[-1,[]],[1,[]]]);
  const frontLoops=sc.lead?[...p.windows.map(loop),...p.lamps.map(lampLoop),...(p.led?[loop(p.led)]:[]),...(p.gangway?[loop(p.gangway.outer)]:[]),...(p.hatch?[loop(p.hatch)]:[]),...(p.fascia?[loop(p.fascia)]:[]),...(p.pods||[]).map(loop),...(p.intake?[loop(p.intake)]:[])]:[];
  const sharedRows=[...bands,...faceRows,...powerRows,...(layout.vents||[]).flatMap(q=>q.poly.map(v=>v[1])),...(p.sideCheek?p.sideCheek.distance.map(q=>q[0]):[]),...(p.frontStyle?[.30,.60,.85]:[]),...(sc.lead&&p.frontColors?p.frontColors.map(q=>q[0]):[]),...sc.outlineYs,...frontLoops.flatMap(q=>q.map(v=>v[1])),...layout.doors.flatMap(q=>q.poly.map(v=>v[1])),...layout.windows.flatMap(q=>q.poly.map(v=>v[1])),...layout.cabDoors.flatMap(q=>[...q.poly,...(q.window||[])].map(v=>v[1]))];
  // Keep the ITX resolution unchanged; sample short commuter cabs more economically.
  const noseSamples=p.frontStyle?49:sc.lead&&p.planTaper?(p.noseTaper>=.5?41:p.noseTaper>=.12?27:19):15;
  const noseBreaks=sc.lead?Array.from({length:noseSamples},(_,i)=>sc.start+(sc.tip-sc.start)*i/(noseSamples-1)):[];
  for(const t of [0,1]){
    const plane=(x,z,d=0)=>v3(x,sc.capY(t,x)+d,z);
    stat.add(surface(sc.capOutline(t),[],plane,{flip:t===1,color:()=>clay?0xf1f0ed:t===1?(power?power.roofColor:livery.roof):livery.skirt||livery.base,steps:.65,yStep:.10}),skin);
  }
  const aperture=(outer,map,flip,depth=-.065,material=mats.glass,trim=mats.frame,innerScale=.87)=>{
    const inside=shrink(outer,innerScale,innerScale);
    stat.add(reveal(outer,inside,map,0,depth),trim);
    stat.add(surface(inside,[],map,{flip,depth,steps:.18,yStep:.045}),material);
    return inside;
  };
  const sideSign=!power&&cfg.sideText?rectDisplay(cfg.sideText,clay,512,96,cfg.sideTextColor||'#1f477e',false):null;
  for(const side of [-1,1]){
    const map=sc.sideMap(side),flip=side<0;
    stat.add(surface(sc.sideOutline,[...layout.doors.map(v=>v.poly),...layout.windows.map(v=>v.poly),...layout.cabDoors.map(v=>v.poly),...(layout.vents||[]).map(v=>v.poly)],map,{flip,color:sidePaint,paintSplits:sideSplits,bands:sc.lead?sharedRows:bands,breaks:noseBreaks,steps:1.35,yStep:sc.lead?1:.036}),skin);
    if(power&&layout.mask&&contained(layout.mask,sc.sideOutline)&&layout.windows.every(w=>contained(w.poly,layout.mask))){
      stat.add(surface(layout.mask,layout.windows.map(w=>w.poly),map,{flip,depth:.008,steps:.09,yStep:.018}),mats.frame);
    }
    for(const win of layout.windows){
      const inside=aperture(win.poly,map,flip,win.cab?-.039:-.052,mats.glass,mats.frame,win.cab?.955:.94);
      if(p.rib&&cfg.cat==='line1'){
        const a=(win.t1-win.t0)*.62+win.t0,mid=rr(win.x0+.045,a-.004,win.x1-.045,a+.004,.002);
        stat.add(surface(mid,[],map,{flip,depth:-.023,steps:.35}),mats.metal);
      }
    }
    for(const d of layout.cabDoors){
      const panel=shrink(d.poly,.975,.985),win=d.window;
      stat.add(reveal(d.poly,panel,map,0,-.022),mats.rubber);
      stat.add(surface(panel,win?[win]:[],map,{flip,color:sidePaint,paintSplits:sideSplits,...(p.sideCheek||power?{bands:sharedRows}:{}),depth:-.014,steps:.075,yStep:.022}),skin);
      if(win){const glass=shrink(win,.92,.94);stat.add(reveal(win,glass,map,-.014,-.045),mats.rubber);
      stat.add(surface(glass,[],map,{flip,depth:-.045,steps:.08}),mats.glass);}
      const b=bbox(panel);
      if(power){
        // Recessed door perimeter gasket remains visible on the silver bodyside.
        const q=shrink(panel,1.028,1.009);
        stat.add(surface(q,[panel],map,{flip,depth:.012,steps:.035,yStep:.025}),mats.frame);
      }
      for(const x of [b[0]-.075,b[2]+.075]){
        const y0=sc.sideT(x,(p.floorY??sc.bottom+.12)+.04),y1=sc.sideT(x,(p.floorY??sc.bottom+.12)+(power?1.57:1.00));
        const a=map(x,y0,.050),z=map(x,y1,.050);bar(a,z,.034,0x9aa1a8);
      }
      const handle=map(b[2]-.11,b[1]+(b[3]-b[1])*.29,.012);B(handle.x,handle.y,handle.z,.12,.038,.04,0xc0c4c8);
      const step=map(d.x,d.t0,.035);B(step.x,step.y-.08,step.z,.43,.045,.20,0x80858a);
    }
    for(const door of layout.doors){
      const inner=shrink(door.poly,.955,.978);
      stat.add(reveal(door.poly,inner,map,0,-.035),mats.rubber);
      const {x,w,t0,t1}=door;
      // doorway frame, no solid wall exists behind the door.
      const single=cfg.cat!=='line1';
      for(const sign of single?[x<0?1:-1]:[-1,1]){
        const xa=single?x-w/2+.025:sign<0?x-w/2+.025:x+.012,xb=single?x+w/2-.025:sign<0?x-.012:x+w/2-.025;
        const leaf=rr(xa,t0+.009,xb,t1-.009,.014),h=t1-t0,win=rr(xa+.085,t0+h*.47,xb-.085,t0+h*.82,.022);
        const key=[side,sign,w].join(':');let entry=doorGroups.get(key);
        if(!entry){const panel=new T.Group();entry={panel,pc:new Collector(panel),side,sign,travel:(single?w:w/2)+.035,count:0};doorGroups.set(key,entry);g.add(panel);parts.doors.push(entry);}
        const {panel,pc}=entry;entry.count++;
        pc.add(surface(leaf,[win],map,{flip,depth:-.016,color:p.doorColors?doorPaint:paint,bands:p.doorColors?doorBands:bands,steps:.16}),skin);
        pc.add(reveal(leaf,shrink(leaf,.985,.985),map,-.016,-.053),mats.metal);
        const wp=shrink(win,.87,.91);pc.add(reveal(win,wp,map,-.016,-.058),mats.rubber);
        pc.add(surface(wp,[],map,{flip,depth:-.058,steps:.15}),mats.glass);
        
        const hx=sign<0?xb-.05:xa+.05,hy=sc.y(t0+h*.35),hz=map(hx,t0+h*.35,.007).z;
        const handle=new T.BoxGeometry(.025,.18,.022);handle.translate(hx,hy,hz);pc.add(handle,mats.metal);
      }
      B(x,sc.y(t0)-.015,side*(s.w-.13),w,.065,.28,0x949ca0);
      const z=side*(s.w-.055);B(x,sc.y(t1)+.026,z,w+.13,.035,.035,0x454a4e);
      if(single){B(x,sc.y(t0)-.10,side*(s.w-.14),w-.11,.052,.33,0x8d9398);}

    }
    if(sideSign){
      // Only typography is a texture; geometry remains identical in white mode.
      const mid=(sc.rear+sc.start)/2,t=clamp((cfg.sideTextY-sc.bottom)/sc.height,.12,.84);
      const sign=rr(mid-1.07,t-.038,mid+1.07,t+.038,.001);
      const geo=surface(sign,[],map,{flip,depth:.029,steps:.24,uvBox:bbox(sign)});
      if(side<0){const a=geo.attributes.uv;for(let i=0;i<a.count;i++)a.setX(i,1-a.getX(i));}
      stat.add(geo,sideSign);
    }
    if(p.rib){
      for(const t of [.125,.153,.182,.70,.73]){
        let x=sc.rear+.24;const spans=[];
        for(const d of layout.doors){const end=d.x-d.w/2-.04;if(end>x)spans.push([x,end]);x=Math.max(x,d.x+d.w/2+.04);}
        if(x<sc.start-.1)spans.push([x,sc.start-.1]);
        for(const [a,b] of spans)if(b-a>.05){const rib=rr(a,t,b,t+.007,.002);stat.add(surface(rib,[],map,{flip,depth:.022,steps:.8}),mats.metal);}
      }
    }
    if(power){
      for(const vent of layout.vents){
        const q=vent.poly,bb=bbox(q),upper=vent.kind==='roof';
        const inner=shrink(q,.987,.93);
        stat.add(reveal(q,inner,map,0,-.038),mats.metal);
        stat.add(surface(inner,[],map,{flip,depth:-.040,steps:.28,yStep:.03,...(upper?{}:{color:()=>clay?'#f1f0ed':'#70777b'})}),upper?mats.dark:skin);
        const spacing=upper?.125:.072,th=upper?.055:.050;
        for(let x=bb[0]+.045;x<bb[2]-.055;x+=spacing){
          const slant=upper?-.035:0,l=bb[1]+.011,h=bb[3]-.011;
          const slat=[[x,l],[x+th,l],[x+th+slant,h],[x+slant,h]];
          stat.add(surface(slat,[],map,{flip,depth:.002,steps:.08,yStep:.04,color:()=>clay?'#f1f0ed':upper?'#44494d':'#b9bcba'}),skin);
        }
        const border=shrink(q,1.005,1.02);
        stat.add(reveal(border,q,map,.012,.002),mats.metal);
      }
      // Service covers, seams and fasteners in the forward fairing.
      for(const pts of power.access){
        const q=roundedPoly(pts.map(([d,t])=>[sc.tip-d,t]),.018);
        if(!contained(q,sc.sideOutline))continue;
        const inner=shrink(q,.975,.93);
        stat.add(surface(q,[inner],map,{flip,depth:.012,steps:.055,yStep:.03}),mats.frame);
        const b=bbox(inner),h=map(b[2]-.09,(b[1]+b[3])/2,.012);
        B(h.x,h.y,h.z,.032,.08,.025,0x4b5257);
      }
      const {d,t,w,h}=power.logo,mid=sc.tip-d;
      const mark=(txt,y,height,color)=>{
        if(!txt)return;const q=rr(mid-w/2,y-height/2,mid+w/2,y+height/2,.003);
        if(!contained(q,sc.sideOutline))return;
        const mat=rectDisplay(txt,clay,640,128,color,false);if(!mat)return;
        const geo=surface(q,[],map,{flip,depth:.020,uvBox:bbox(q),steps:.075});
        if(side<0){const a=geo.attributes.uv;for(let i=0;i<a.count;i++)a.setX(i,1-a.getX(i));}
        stat.add(geo,mat);
      };
      mark(power.logoText,t,h,power.logoText==='SRT'?'#64334b':'#1d4b95');
      mark(power.logoSub,t-h*.68,h*.42,'#374550');
    }else if(s.carType==='loco'){
      // Real power-car intake banks, raised louvers and grilles.
      const a=sc.rear+2.0,b=Math.min(sc.start-1.8,sc.rear+10.3);
      for(let x=a;x<b-1;x+=1.85){
        const q=rr(x,.40,x+1.53,.69,.02);stat.add(surface(q,[],map,{flip,depth:.012,steps:.15}),mats.rubber);
        for(let i=0;i<12;i++){
          const lx=x+.075+i*.117,rib=rr(lx,.415,lx+.045,.675,.002);stat.add(surface(rib,[],map,{flip,depth:.043,steps:.15}),mats.metal);
        }
      }
    }
  }
  for(const e of doorGroups.values())e.pc.flush();
  // Non-cab rear end and inter-car gangway: polygon back plate plus actual recess.
  const rearHole=rr(-.34,.19,.34,.88,.035);
  stat.add(surface(sc.rearOutline,[rearHole],sc.rearMap,{flip:false,color:paint,bands}),skin);
  aperture(rearHole,sc.rearMap,false,-.10,mats.dark,mats.rubber,.91);
  if(!sc.lead){
    const frontHole=rr(-.34,.19,.34,.88,.035);stat.add(surface(sc.frontOutline,[frontHole],sc.faceMap,{flip:true,color:paint,bands}),skin);
    aperture(frontHole,sc.faceMap,true,-.10,mats.dark,mats.rubber,.91);
  }else{
    const map=sc.faceMap,windows=p.windows.map(loop),lamps=p.lamps.map(lampLoop),led=p.led?loop(p.led):null,gang=p.gangway?loop(p.gangway.outer):null,hatch=p.hatch?loop(p.hatch):null;
    const intake=p.intake?loop(p.intake):null;
    const holes=[...windows,...lamps,...(led?[led]:[]),...(gang?[gang]:[]),...(hatch?[hatch]:[]),...(intake?[intake]:[])];
    const outside=holes.filter(q=>!contained(q,sc.frontOutline));
    if(outside.length)console.warn(cfg.id,'front aperture extends to shoulder',outside.length);
    const valid=holes.filter(q=>contained(q,sc.frontOutline));
    const regions=[];
    function fitRegion(desc,depth,body=false){
      let mask=loop(desc);
      const maxAt=t=>{
        let mx=0;for(let i=0;i<sc.frontOutline.length;i++){
          const a=sc.frontOutline[i],b=sc.frontOutline[(i+1)%sc.frontOutline.length];
          if(Math.abs(a[1]-b[1])<1e-9)continue;
          if(t>=Math.min(a[1],b[1])&&t<=Math.max(a[1],b[1]))mx=Math.max(mx,Math.abs(lerp(a[0],b[0],(t-a[1])/(b[1]-a[1]))));
        }return mx;
      };
      mask=mask.map(([u,t])=>[clamp(u,-maxAt(t)*.986,maxAt(t)*.986),t]);
      if(!contained(mask,sc.frontOutline)||valid.some(q=>overlaps(q,mask)&&!contained(q,mask))||regions.some(q=>overlaps(q.mask,mask))){
        if(p.frontStyle||p.facePaint)console.warn(cfg.id,'region overlap',body?'body':'dark',desc.poly?.[0],JSON.stringify({boundary:contained(mask,sc.frontOutline),partial:valid.filter(q=>overlaps(q,mask)&&!contained(q,mask)).map(bbox),other:regions.filter(q=>overlaps(q.mask,mask)).map(q=>bbox(q.mask))}));return;
      }
      regions.push({mask,depth,body,inside:valid.filter(q=>contained(q,mask))});
    }
    for(const pod of p.pods||[])fitRegion(pod,-.026,!!pod.body);
    if(p.fascia)fitRegion(p.fascia,-.015,false);
    const inset=regions.flatMap(q=>q.inside),exterior=[...valid.filter(q=>!inset.includes(q)),...regions.map(q=>q.mask)];
    stat.add(surface(sc.frontOutline,exterior,map,{flip:true,color:frontPaint,paintSplits:frontSplits,bands:sharedRows,steps:.033,yStep:1}),skin);
    const baseDepth=q=>regions.find(r=>r.inside.includes(q))?.depth??0;
    for(const r of regions){
      parts.fasciaCount=(parts.fasciaCount||0)+1;
      stat.add(reveal(r.mask,r.mask,map,0,r.depth),mats.frame);
      stat.add(surface(r.mask,r.inside,map,{flip:true,depth:r.depth,steps:.035,yStep:.013,...(r.body?{color:frontPaint,paintSplits:frontSplits}:{})}),r.body?skin:mats.frame);
    }
    const windowDepth=-(p.glassDepth??.055);
    for(const win of windows){
      if(!valid.includes(win))continue;
      const base=baseDepth(win),inner=shrink(win,p.windowTrim??.945,p.windowTrim??.945);
      stat.add(reveal(win,inner,map,base,base+windowDepth),mats.rubber);
      stat.add(surface(inner,[],map,{flip:true,depth:base+windowDepth,steps:.055,yStep:.023}),mats.glass);
      if(p.wind==='split'){
        const b=bbox(inner);stat.add(surface(rr(-.012,b[1],.012,b[3],.005),[],map,{flip:true,depth:base+windowDepth+.012}),mats.frame);
      }
    }
    if(gang&&valid.includes(gang)){
      const panel=shrink(gang,.965,.98),win=loop(p.gangway.win);
      stat.add(reveal(gang,panel,map,0,-.052),mats.rubber);
      stat.add(surface(panel,[win],map,{flip:true,depth:-.040,color:p.facePaint?frontPaint:paint,paintSplits:frontSplits,bands:p.facePaint?sharedRows:bands}),skin);
      const gw=shrink(win,.88,.88);stat.add(reveal(win,gw,map,-.040,-.115),mats.rubber);
      stat.add(surface(gw,[],map,{flip:true,depth:-.115}),mats.glass);
      const hh=map(.20,.43,.006);B(hh.x,hh.y,hh.z,.047,.17,.035,0xb8bfc4);
      const railA=map(-.23,.13,.055),railB=map(-.23,.49,.055);bar(railA,railB,.027,0xc0c6ca);
    }
    if(led&&valid.includes(led)){
      const base=baseDepth(led),inner=shrink(led,.91,.84);stat.add(reveal(led,inner,map,base,base-.035),mats.rubber);
      const t=rectDisplay(cfg.dest,clay);const m=t||mats.dark;
      stat.add(surface(inner,[],map,{flip:true,depth:base-.034,uvBox:t?(p.facePaint?(()=>{const b=bbox(inner);return [b[2],b[1],b[0],b[3]]})():bbox(inner)):null,steps:.12}),m);
    }
    for(let i=0;i<lamps.length;i++){
      const outer=lamps[i],l=p.lamps[i];if(!valid.includes(outer))continue;
      const base=baseDepth(outer),middle=shrink(outer,.88,.86),inside=shrink(middle,.94,.92);
      stat.add(reveal(outer,middle,map,base,base-.025),mats.metal);
      stat.add(reveal(middle,inside,map,base-.025,base-.046),mats.rubber);
      stat.add(surface(inside,[],map,{flip:true,depth:base-.046,steps:.05,yStep:.015}),l.tail||s.nose==='tail'?mats.tail:mats.light);
      // protruding reflector rings on old circular lamps are true geometry.
      if(l.kind==='round'){const rim=shrink(outer,1.03,1.03);stat.add(reveal(rim,outer,map,base+.014,base+.006),mats.metal);}
      else if(l.kind==='snake'){const small=shrink(inside,.65,.52);stat.add(reveal(inside,small,map,base-.046,base-.030),mats.lens);}
    }
    if(hatch&&valid.includes(hatch)){
      const panel=shrink(hatch,p.openCoupler?.94:.97,.96),base=baseDepth(hatch);
      stat.add(reveal(hatch,panel,map,base,base-(p.openCoupler?.33:.028)),mats.rubber);
      stat.add(surface(panel,[],map,{flip:true,depth:base-(p.openCoupler?.33:.016),...(p.openCoupler?{}:{color:frontPaint,paintSplits:frontSplits,bands:p.facePaint?sharedRows:bands})}),p.openCoupler?mats.dark:skin);
      const b=bbox(panel);
      if(p.openCoupler){
        const q=map(0,(b[1]+b[3])/2,-.24);
        B(q.x-.03,q.y,0,.48,.22,.39,0x292d31);
        B(q.x+.28,q.y,0,.22,.25,.30,0x353b40);
        for(const sd of [-1,1]){
          const a=map(sd*.24,b[1]+.055,-.13),z=map(sd*.37,b[3]-.06,-.08);
          bar(a,z,.050,0x1f2224);
          const x=map(sd*.55,b[3]-.028,.017);
          for(let j=0;j<(p.frontStyle?4:0);j++)B(x.x+.014,x.y-j*.060,x.z,.065,.042,.19,0x9fa6aa);
        }
      }else if(cfg.id!=='ktx-1'){
        stat.add(surface(rr(-.005,b[1]+.005,.005,b[3]-.005,.002),[],map,{flip:true,depth:base-.008}),mats.frame);
      }
    }
    if(p.hornGrilles){
      for(const [u,t] of p.hornGrilles){
        const q=ellipse(u,t,.080,.033,28);
        stat.add(surface(q,[],map,{flip:true,depth:-.012,steps:.028}),mats.dark);
        for(let i=-3;i<=3;i++){
          const y=t+i*.008,half=.076*Math.sqrt(Math.max(0,1-((y-t)/.034)**2));
          stat.add(surface(rr(u-half,y-.0017,u+half,y+.0017,.001),[],map,{flip:true,depth:-.005,steps:.055}),mats.metal);
        }
      }
    }
    if(intake&&valid.includes(intake)){
      const base=baseDepth(intake),inner=shrink(intake,.90,.82);
      stat.add(reveal(intake,inner,map,base,base-.045),mats.rubber);
      stat.add(surface(inner,[],map,{flip:true,depth:base-.045,steps:.028}),mats.dark);
      const bb=bbox(inner);
      for(let i=0;i<5;i++){const t=lerp(bb[1]+.003,bb[3]-.003,i/4),span=lerp(.32,.39,i/4);
        stat.add(surface(rr(-span,t-.0016,span,t+.0016,.001),[],map,{flip:true,depth:base-.024,steps:.08}),mats.frame);}
    }
    // Stock-specific printed fleet number and lettering on the molded skin.
    for(const mark of [p.frontMark,p.secondMark,p.thirdMark].filter(Boolean)){
      const q=loop(mark.rect);
      if(!contained(q,sc.frontOutline)||valid.some(h=>overlaps(q,h)))continue;
      const txt=mark.text==='number'?cfg.number:mark.text==='short'?cfg.number.slice(-2):mark.text;
      const mat=rectDisplay(txt,clay,512,128,mark.color,false);
      if(mat)stat.add(surface(q,[],map,{flip:true,depth:.012,uvBox:(()=>{const b=bbox(q);return [b[2],b[1],b[0],b[3]]})(),steps:.045}),mat);
    }
    for(const desc of p.grilles||[]){
      const q=loop(desc);if(!contained(q,sc.frontOutline))continue;
      stat.add(surface(q,[],map,{flip:true,depth:.012,steps:.035}),mats.dark);
      const b=bbox(q);
      for(let j=1;j<5;j++){const t=lerp(b[1],b[3],j/5);stat.add(surface(rr(b[0]+.02,t-.0015,b[2]-.02,t+.0015,.001),[],map,{flip:true,depth:.020}),mats.frame);}
    }
    // Wipers are car-specific hinged bars attached to the real windshield.
    for(let i=0;i<(p.cabWiper==='single'?1:Math.min(cfg.front.wipers||1,2));i++){
      const sign=i===0?-1:1,win=windows.length===1?windows[0]:windows[i%windows.length],b=bbox(win);
      const u=windows.length===1?(p.cabWiper==='single'?.02:sign*.34):(b[0]+b[2])/2,t=b[1]+(p.cabWiper?.022:.069),base=baseDepth(win),armDepth=base+windowDepth+.024;
      const pos=map(u,t,armDepth),pivot=new T.Group();pivot.position.copy(pos);
      const armLen=p.cabWiper?.58:.42;const arm=new T.Mesh(new T.BoxGeometry(.023,armLen,.024),mats.rubber);arm.position.y=armLen/2;pivot.add(arm);
      const blade=new T.Mesh(new T.BoxGeometry(.018,p.cabWiper?.68:.48,.035),mats.rubber);blade.position.set(.018,armLen+.035,0);pivot.add(blade);const rest=p.cabWiper==='low'?sign*1.12:p.cabWiper==='single'?-.55:sign*.26;pivot.rotation.x=rest;
      // align arm to local windshield slope rather than a vertical floating prop.
      const q=map(u,Math.min(b[3]-.015,t+.17),armDepth).sub(pos).normalize();
      const carrier=new T.Group();carrier.position.copy(pos);carrier.quaternion.setFromUnitVectors(YUP,q);pivot.position.set(0,0,0);carrier.add(pivot);g.add(carrier);
      parts.wipers.push({pivot,sign,rest});
    }
    // Distinct solid pilots and pocket geometry, below the shell.
    const tip=sc.tip;const skirt=p.skirtShape;
    if(p.noseDrop){ /* full lower fairing is part of the continuous outer shell */ }else if(skirt==='beam'||skirt==='flat'){
      B(tip-.19,sc.bottom-.12,0,.34,.25,s.w*1.93*sc.planScale(tip-.19),0x32383d);
      for(const sd of [-1,1])B(tip-.04,sc.bottom-.14,sd*.99*sc.planScale(tip-.04),.17,.17,.28,0x35383c);
    }else{
      const aero=skirt==='aero',itx=cfg.cat==='itx',high=cfg.cat==='highspeed';
      const wide=high?.62:itx?.88:skirt==='crash'?.92:.90;
      const top=sc.bottom+.075,low=sc.bottom-(p.lowerFairing??(aero?.19:.26));
      const outline=roundedPoly([[-wide,.34],[-wide*.95,1],[wide*.95,1],[wide,.34],[wide*.72,0],[-wide*.72,0]],.09);
      const mold=(u,t,d=0)=>{
        const x=sc.faceMap(u,.04).x-(high?.32:itx?.14:.10)-(.34*(1-t))-.10*Math.abs(u)**2;
        return v3(x+d,lerp(low,top,t),u*s.w*sc.planScale(x));
      };
      const inner=shrink(outline,.95,.95);
      stat.add(reveal(outline,inner,mold,-.62,0),mats.dark);
      stat.add(surface(inner,[],mold,{flip:true,steps:.067,yStep:.05}),mats.dark);
      if(!aero&&!itx)B(tip-.24,sc.bottom-.115,0,.24,.17,.43,0x25292c);
    }
    if(cfg.cat==='line1'&&!p.openCoupler){
      const cx=sc.faceMap(0,.025).x;B(cx-.21,sc.bottom-.14,0,.50,.22,.35,0x202328);B(cx+.045,sc.bottom-.14,0,.14,.20,.23,0x41464b);
      for(const sd of [-1,1])bar(v3(cx-.35,sc.bottom-.085,sd*.23),v3(cx-.12,sc.bottom-.20,sd*.40),.035,0x262a30);
    }
    // Driver cabin, real clear glazing and dashboard positioned rear of windshield.
    if(s.nose==='front'||power){
      const win=p.windows[0],b=bbox(loop(win)),y0=map(0,b[1]).y,x0=map(0,b[1],-.22).x;
      const cabEnd=p.frontStyle?Math.min(sc.tip-p.cabDoorDist+.15,x0-.73):Math.min(sc.start-.10,x0-.42);const cabFloor=p.floorY??(sc.bottom+.10);
      B(cabEnd-.55,cabFloor,0,3.0,.10,s.w*1.72,0x707377);
      B(cabEnd+.32,y0-.18,0,.73,.30,s.w*1.52,0x30363d);
      B(cabEnd+.18,y0-.02,-.48,.47,.08,.72,0x414b54);
      B(cabEnd-.50,cabFloor+.46,-.55,.46,.13,.48,0x33414d);B(cabEnd-.73,cabFloor+.79,-.55,.12,.66,.47,0x33414d);
      C(cabEnd-.48,cabFloor+.21,-.55,.13,.36,0x343a3f);
      bar(v3(cabEnd+.12,y0-.01,-.63),v3(cabEnd+.08,y0+.18,-.63),.04,0x343941);
      B(cabEnd-1.62,sc.bottom+sc.height*.49,0,.085,sc.height*.85,s.w*1.76,0x434950);
      if(s.nose==='front')parts.cabLocal={eye:v3(cabEnd-.38,Math.min(sc.y(.72),y0+.32),-.55),look:v3(x0+10,y0+.28,0)};
    }
  }
  // Floor/ceiling and seat layout are physically behind glazing. No painted interior.
  const cabinEnd=sc.lead?sc.start-1.72:sc.tip-.55,ca=sc.rear+.65,cb=Math.max(ca+2,cabinEnd),len=cb-ca,cx=(ca+cb)/2,floor=s.double?sc.bottom+.11:p.floorY??(sc.bottom+.11),ceil=sc.y(.90);
  B(cx,floor,0,len,.10,s.w*1.76,0x5e6569);
  B(cx,ceil,0,len,.055,s.w*1.52,0xd9d9d5);
  const seat=cfg.lightSeats||0x344e6c;
  for(const sd of [-1,1]){
    B(cx,ceil-.17,sd*(s.w-.32),len,.045,.33,0xd9dedb);
    B(cx,floor+.12,sd*(s.w-.12),len,.22,.07,0xd2d6d6);
    if(!power){const strip=new T.Mesh(new T.BoxGeometry(len,.036,.09),mats.intLight);strip.position.set(cx,ceil-.067,sd*.56);g.add(strip);}
    if(s.carType!=='loco'){
      if(cfg.cat==='line1'){
        for(const w of layout.windows.filter(v=>!v.cab)){
          const mx=(w.x0+w.x1)/2,ww=w.x1-w.x0;
          B(mx,floor+.49,sd*(s.w-.38),ww,.14,.50,seat);
          B(mx,floor+.76,sd*(s.w-.16),ww,.48,.13,seat);
          if(s.index===1){for(const x of [w.x0+.07,w.x1-.07])C(x,(floor+ceil)/2,sd*.46,.025,ceil-floor,0xa3aaae);}
        }
      }else{
        for(let x=ca+.45;x<cb-.3;x+=.96){
          if(layout.doors.some(d=>Math.abs(d.x-x)<.88))continue;
          for(const z of [sd*(s.w-.38),sd*(s.w-.88)]){
            B(x,floor+.48,z,.49,.14,.43,seat);B(x-.23,floor+.88,z,.12,.76,.43,seat);
            B(x-.23,floor+1.29,z,.12,.15,.38,0xd6d7d2);B(x,floor+.66,z-sd*.22,.39,.05,.055,0x63686c);
          }
          if(s.double){const fl2=sc.y(.49);B(x,fl2+.45,sd*(s.w-.42),.44,.12,.46,seat);B(x-.21,fl2+.77,sd*(s.w-.42),.11,.57,.46,seat);}
        }
      }
    }
  }
  if(power){
    for(let x=sc.rear+2.05;x<sc.start-2.0;x+=2.4){
      B(x,floor+.90,0,2.05,1.67,1.70,0x6b7378);
      for(const sd of [-1,1])B(x,floor+1.06,sd*.88,1.85,1.20,.07,0x4d5559);
      B(x,floor+1.79,0,1.7,.10,1.38,0x454d51);
    }
  }
  if(s.double)B(cx,sc.y(.47),0,len,.10,s.w*1.72,0x65686a);
  if(cfg.cat==='line1'){
    for(const sd of [-1,1])bar(v3(ca,ceil-.20,sd*.46),v3(cb,ceil-.20,sd*.46),.035,0xb8c0c3);
  }
  if(s.index===parts.interiorCarIndex){parts.interiorLocal={eye:v3(ca+1.6,floor+1.36,0),look:v3(cb-1,floor+1.26,0)};}
  // Real roof fixtures, varied by generation, tucked behind the tapered cab.
  const roof=sc.y(1),acEnd=sc.lead?sc.start-1.3:sc.tip-1.3;
  const unitN=power?0:s.carType==='loco'?1:p.roofAC;
  if(power){
    const px=sc.rear+power.pantographRear;
    B(px,roof+.012,0,3.32,.09,1.50,0x5c656b);
    for(const sd of [-1,1])B(px,roof+.075,sd*.78,3.45,.13,.15,0xa2a9af);
    for(const x of [px-1.32,px+1.42]){
      for(let j=0;j<5;j++)C(x,roof+.074+j*.045,-.39,.11-.005*j,.025,0x7b8286);
      C(x,roof+.31,-.39,.042,.08,0x41494e);
    }
    bar(v3(px-1.32,roof+.33,-.39),v3(px+1.42,roof+.33,-.39),.039,0x999fa2);
    B(px+1.39,roof+.13,.38,.43,.22,.48,0x525a5f);
    for(let x=sc.rear+5.3;x<sc.start-.65;x+=2.15)
      B(x,roof+.013,0,.019,.025,1.05,0x727b7f);
  }
  for(let i=0;i<unitN;i++){
    const x=lerp(sc.rear+2.8,acEnd-1.2,(i+.5)/unitN),w=s.carType==='loco'?1.1:1.68,h=s.double?.13:cfg.cat==='line1'?.23:.16;
    B(x,roof+h*.29,0,2.0,h,w,0xb7bec2);
    for(const sd of [-1,1])for(let j=0;j<9;j++)B(x-.78+j*.18,roof+h*.40,sd*(w/2+.007),.065,h*.65,.025,0x565f65);
    for(const f of [-.50,.50]){C(x+f,roof+h*.83,0,.30,.035,0x41484b);C(x+f,roof+h*.86,0,.085,.026,0x8d9598);}
  }
  // Underframe: wheelsets, flanges, air bags, dampers, brake disks & distinct cabinets.
  const bogieOffset=s.carType==='loco'?3.05:s.len>22?3.10:2.65;
  const frontOffset=sc.lead&&p.frontBogie?p.frontBogie:bogieOffset+(s.carType==='loco'?1.15:0);
  const axleHalf=p.axleHalf||.98;
  for(const bx of [sc.rear+bogieOffset,sc.tip-frontOffset]){
    B(bx,.60,0,2*axleHalf+.66,.23,1.90,0x353a40);
    for(const sd of [-1,1]){
      B(bx,.55,sd*.94,2*axleHalf+.59,.25,.15,0x31373e);B(bx,.68,sd*.93,1.1,.13,.18,0x464d52);
      C(bx,.81,sd*.78,.23,.15,0x25292d);C(bx,.89,sd*.78,.21,.04,0x8a9198);
      for(const dx of [-axleHalf,axleHalf]){
        B(bx+dx,.51,sd*.99,.35,.30,.24,0x444b50);
        for(let j=0;j<4;j++)C(bx+dx,.70+j*.043,sd*.94,.09,.025,0x7b8287);
        bar(v3(bx+dx*.64,.82,sd*.95),v3(bx+dx,.44,sd*.95),.067,0x8a9296);
      }
    }
    for(const dx of [-axleHalf,axleHalf]){
      C(bx+dx,.445,0,.08,1.82,0x777e82,QZ);
      for(const sd of [-1,1]){
        wheelPositions.get(sd).push(v3(bx+dx,.445,sd*.7175));
      }
    }
  }
  for(const [sd,positions] of wheelPositions){
    const components=[[.43,.117,0,0x626970],[.454,.028,-sd*.061,0x818990],[.34,.135,0,0x32383e],[.15,.19,0,0x73797e]].map(([r,h,z,c])=>{
      const geo=new T.CylinderGeometry(r,r,h,24);geo.rotateX(Math.PI/2);
      return {geo,matrix:new T.Matrix4().makeTranslation(0,0,z),color:col(c)};
    });
    const geo=mergeTransformed(components);for(const c of components)c.geo.dispose();
    const mesh=new T.InstancedMesh(geo,mats.wheel,positions.length);mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    g.add(mesh);parts.wheels.push({mesh,positions});
  }
  for(const x of [-3.5,-.7,2.0]){
    const w=s.carType==='loco'?1.75:1.47;
    B(x,.61,0,w,.42,1.91,0x3b4247);
    for(const sd of [-1,1]){B(x,.61,sd*.97,w-.10,.32,.045,0x525a60);for(let j=0;j<6;j++)B(x-w*.39+j*w*.15,.62,sd*.998,.055,.25,.025,0x272d31);}
  }
  if(p.skirt)for(const sd of [-1,1]){
    const x0=sc.rear+.35,x1=sc.lead?sc.start-.18:sc.tip-.35;
    const spans=[[x0,sc.rear+bogieOffset-1.60],[sc.rear+bogieOffset+1.60,sc.tip-frontOffset-1.60],[sc.tip-frontOffset+1.60,x1]];
    for(const [a,b] of spans){
      if(b-a<.20||a>=x1)continue;const end=Math.min(b,x1),top=sc.bottom+.045,low=sc.bottom-.27;
      const panel=roundedPoly([[a,top],[end,top],[end-.16,low],[a+.16,low]],.08);
      const map=(x,y,d=0)=>v3(x,y,sd*(s.w*(.93+.045*clamp((y-low)/(top-low)))+d));
      stat.add(surface(panel,[],map,{flip:sd<0,steps:.5,yStep:.065,...(power?{color:()=>clay?'#f1f0ed':power.skirt}:{})}),power?skin:mats.dark);
      stat.add(reveal(panel,shrink(panel,.98,.97),map,-.18,0),mats.dark);
    }
  }
  if((cfg.panto?.on||[]).includes(s.index)&&(cfg.panto.type!=='none'||cfg.id==='itx-saemaeul')||cfg.id==='itx-saemaeul'&&s.index===1){
    const pg=makePanto(cfg.panto?.type==='diamond'?'diamond':'single',roof,clay,mats);
    pg.g.position.x=power?sc.rear+power.pantographRear:0;if(power&&s.nose==='front')pg.leadingPower=true;g.add(pg.g);parts.pantos.push(pg);
  }
  const bm=box.build(mats.batch),cm=cyl.build(mats.batch);if(bm)g.add(bm);if(cm)g.add(cm);
  stat.flush();
  return g;
}
/* Physically articulated panto: same control state and contact height. */
function makePanto(type,roof,clay,mats){
  const g=new T.Group();g.position.y=roof;const links=[],base=new T.Mesh(new T.BoxGeometry(1.25,.08,.80),mats.metal);base.position.y=.12;g.add(base);
  for(const x of [-.45,.45])for(const z of [-.28,.28]){const a=new T.Mesh(new T.CylinderGeometry(.075,.085,.15,12),mats.rubber);a.position.set(x,.065,z);g.add(a);}
  const head=new T.Group();g.add(head);
  for(const x of [-.12,.12]){const m=new T.Mesh(new T.BoxGeometry(.095,.035,1.55),mats.rubber);m.position.set(x,0,0);head.add(m);}
  const bar=(a,b)=>{const m=new T.Mesh(new T.BoxGeometry(.038,1,.038),mats.metal);g.add(m);links.push({m,a,b});};
  if(type==='diamond')for(const sd of [-1,1])for(const z of [-.32,.32]){bar(['base',0,z],['knee',sd,z]);bar(['knee',sd,z],['top',0,z]);}
  else for(const z of [-.31,.31]){bar(['base',-.46,z],['knee',1,z]);bar(['knee',1,z],['top',0,z]);}
  function animate(f){
    const top=Math.max(.37,CONTACT_Y-roof-.017),h=.25+(top-.25)*f;head.position.y=h;
    const knee=type==='diamond'?Math.sqrt(Math.max(.12,.95**2-((h-.19)/2)**2)):.42+(1-f)*.39;
    const point=p=>p[0]==='base'?v3(p[1],.18,p[2]):p[0]==='knee'?v3(knee*p[1],(.18+h)/2,p[2]):v3(0,h-.035,p[2]);
    for(const {m,a,b} of links){const p=point(a),q=point(b),d=q.clone().sub(p);m.position.copy(p).add(q).multiplyScalar(.5);m.scale.y=d.length();m.quaternion.setFromUnitVectors(YUP,d.normalize());}
  }
  animate(.85);return {g,animate};
}
export function buildTrain(cfg,{clay=false}={}){
  const p=profileFor(cfg.id);if(!p)throw Error('Unknown train blueprint: '+cfg.id);
  const specs=dimensions(cfg,p),root=new T.Group(),mats=makeMat(clay);
  const parts={doors:[],wheels:[],wipers:[],pantos:[],cabLocal:null,interiorLocal:null,interiorCarIndex:specs.findIndex((s,i)=>i>0&&s.carType!=='loco'&&!s.double)};
  if(parts.interiorCarIndex<0)parts.interiorCarIndex=1;
  const total=specs.reduce((a,s)=>a+s.len,0)+GAP*(specs.length-1),cars=[];
  let cursor=total/2;
  for(const s of specs){
    const x=cursor-s.len/2;cursor-=s.len+GAP;
    const g=makeTrainCar(cfg,s,p,parts,mats,clay);g.position.x=x;if(s.nose==='tail')g.rotation.y=Math.PI;root.add(g);cars.push({cx:x,spec:s,group:g});
    if(s.index<specs.length-1){
      const pos=x-s.len/2-GAP/2;
      for(let i=0;i<6;i++){
        const q=new T.Mesh(new T.BoxGeometry(GAP/6-.008,2.23+(i%2)*.035,1.91+(i%2)*.055),mats.rubber);q.position.set(pos-GAP/2+(i+.5)*GAP/6,2.04,0);root.add(q);
      }
      const joint=new T.Mesh(new T.BoxGeometry(GAP+.10,.25,.38),mats.metal);joint.position.set(pos,.68,0);root.add(joint);
    }
  }
  const state={doorOpen:0,interior:false,heads:false,raise:.85,night:false};
  let wheelAngle=0;const wm=new T.Matrix4(),wq=new T.Quaternion(),ws=v3(1,1,1),axis=v3(0,0,1);
  const info={cfg,root,total,cars,specs,parts,mats,state,frontX:total/2,
    get wheelAngle(){return wheelAngle;},
    setNight(v){state.night=!!v;},setDoorOpen(v){state.doorOpen=clamp(v);},setInterior(v){state.interior=!!v;},setHeads(v){state.heads=!!v;},
    update(dt,time,runningSpeed){
      wheelAngle=(wheelAngle-runningSpeed*dt/.43)%TAU;
      wq.setFromAxisAngle(axis,wheelAngle);for(const {mesh,positions} of parts.wheels){positions.forEach((p,i)=>mesh.setMatrixAt(i,wm.compose(p,wq,ws)));mesh.instanceMatrix.needsUpdate=true;}
      for(const d of parts.doors){d.panel.position.x=d.sign*d.travel*state.doorOpen;d.panel.position.z=d.side*.065*state.doorOpen;}
      const target=runningSpeed>.05?1:.86;state.raise+=(target-state.raise)*Math.min(1,dt*3.4);
      for(const p of parts.pantos)p.animate(p.leadingPower?0:state.raise);
      for(const w of parts.wipers)w.pivot.rotation.x=(w.rest??w.sign*.26)+(runningSpeed>.05?Math.sin(time*1.9+w.sign*.35)*.29:0);
      if(!clay){mats.light.emissiveIntensity=state.heads?2.5:0;mats.tail.emissiveIntensity=state.heads?1.65:0;mats.intLight.emissiveIntensity=state.interior?1.1:0;}
    }};
  info.update(0,0,0);return info;
}
export function disposeObject(root){
  const g=new Set(),m=new Set(),t=new Set();
  root.traverse(o=>{if(o.geometry)g.add(o.geometry);if(o.material)for(const mat of Array.isArray(o.material)?o.material:[o.material])m.add(mat);});
  for(const x of g)x.dispose();for(const x of m){if(x.map)t.add(x.map);x.dispose();}for(const x of t)x.dispose();
}

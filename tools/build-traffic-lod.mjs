// Bake clustered LODs directly from the player's original makeCar meshes.
// Node + @napi-rs/canvas, run from repo root. No external model assets.
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import * as T from '../assets/js/landing/vendor/three.module.min.js';
import {makeCar} from '../assets/js/vehicles/model.js?v=20270101motion1';
import {VEHICLE_MAP} from '../assets/js/vehicles/data.js?v=20261229cars6';
const {createCanvas}=createRequire(import.meta.url)('@napi-rs/canvas');
globalThis.document={createElement:()=>createCanvas(1,1)};
const ids=['avante','sonata','grandeur','tucson','carnival','ray','sorento'];
const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
function bake(id){
 const def=VEHICLE_MAP[id],model=makeCar(def);model.g.updateMatrixWorld(true);
 const bins={paint:{p:[],i:[],c:[],m:new Map(),tri:new Set()},detail:{p:[],i:[],c:[],m:new Map(),tri:new Set()},glass:{p:[],i:[],c:[],m:new Map(),tri:new Set()}};
 model.g.traverse(o=>{
  if(!o.isMesh||Array.isArray(o.material)||!o.geometry?.attributes.position)return;
  const mt=o.material;if(mt.map)return; // tiny label textures are intentionally omitted at distance
  const key=mt===model.body?'paint':mt.transparent?'glass':'detail',bin=bins[key],g=o.geometry,ps=g.attributes.position;
  const hex=mt.color?.getHex()??0xffffff;
  const color=key==='paint'?0xffffff:hex;
  const step=key==='paint'?.13:key==='glass'?.15:.19;
  function index(n){
   v.fromBufferAttribute(ps,n).applyMatrix4(o.matrixWorld);
   const ix=Math.round(v.x/step),iy=Math.round(v.y/step),iz=Math.round(v.z/step),k=ix+','+iy+','+iz+','+color;
   if(bin.m.has(k))return bin.m.get(k);
   const i=bin.p.length/3;bin.m.set(k,i);bin.p.push(Math.round(v.x*1000),Math.round(v.y*1000),Math.round(v.z*1000));bin.c.push(color);return i;
  }
  const idx=g.index,n=idx?.count??ps.count;
  for(let k=0;k<n;k+=3){
    const i=index(idx?idx.getX(k):k),j=index(idx?idx.getX(k+1):k+1),l=index(idx?idx.getX(k+2):k+2);
    if(i===j||j===l||l===i)continue;
    const canon=[i,j,l].sort((a,b)=>a-b).join(',');if(bin.tri.has(canon))continue;bin.tri.add(canon);bin.i.push(i,j,l);
  }
 });
 const point=model.boardingPoints.find(p=>p.front&&p.side<0);
 const packed=Object.fromEntries(Object.entries(bins).map(([k,v])=>[k,{p:v.p,i:v.i,c:k==='paint'?undefined:v.c}]));
 console.log(id,Object.fromEntries(Object.entries(packed).map(([k,v])=>[k,[v.p.length/3,v.i.length/3]])));
 return {point,parts:packed};
}
const data=Object.fromEntries(ids.map(id=>[id,bake(id)]));
writeFileSync('assets/js/seoul-realistic/traffic-lod-data.js','// Generated from original makeCar model; millimetres, clustered vertices.\nexport const TRAFFIC_LODS='+JSON.stringify(data)+';\n');

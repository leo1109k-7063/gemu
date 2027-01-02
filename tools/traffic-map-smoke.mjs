// Actual Busan and Seoul map data smoke test. No browser/GPU required.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import * as T from '../assets/js/landing/vendor/three.module.min.js';
const {createCanvas}=createRequire(import.meta.url)('@napi-rs/canvas');
globalThis.document={createElement:()=>createCanvas(1,1)};
globalThis.fetch=async raw=>{const url=new URL(raw);url.search='';try{return new Response(await readFile(fileURLToPath(url)),{status:200});}catch{return new Response(null,{status:404});}};
const {buildRoads}=await import('../assets/js/busan-realistic/roads.js');
const scene=new T.Scene(), start=performance.now(),api=buildRoads(scene,{low:true,mobile:true,vehicleCount:36});
await api.ready;
const heads=api.signalHeads.reduce((a,h)=>(a[h.approach.shape]=(a[h.approach.shape]||0)+1,a),{});
assert.ok(heads.three>0&&heads.four>0,'Actual Busan data uses both signal head shapes');
assert.ok(api.traffic.count>0,'Actual Busan spawn has traffic');
let bad=0;for(const g of api.junctionIndex.groups){if(!g.signalPlan)continue;for(let t=0;t<g.signalPlan.cycle;t+=1){
 const a=g.approaches.filter(q=>!q.noHead);
 const ok=axis=>a.some(q=>q.axis===axis&&(api.junctionIndex.phase(q,t)==='green'||api.junctionIndex.phase(q,t,'left')==='green'));
 if(ok(0)&&ok(1))bad++;
}}
assert.equal(bad,0,'No conflicting axis phase in configured Busan junctions');
const focus={x:1780*3.04,z:-920*2.7735,y:0};for(let i=0;i<120;i++)api.traffic.update(1/60,focus);
assert.ok(api.traffic.getBodies().every(b=>[b.x,b.y,b.z,b.heading,b.pitch].every(Number.isFinite)));
console.log('BUSAN',JSON.stringify({roads:api.roadInfos.length,signals:heads,groups:api.junctionIndex.groups.filter(g=>g.signalPlan).length,traffic:api.traffic.getStats(),timeMs:Math.round(performance.now()-start)}));
const seoul=await import('../assets/js/seoul-realistic/roads.js');const sec=seoul.buildRoads(new T.Scene(),{low:true,mobile:false,vehicleCount:84});
for(let i=0;i<120;i++)sec.traffic.update(1/60,{x:0,y:0,z:190});
assert.equal(sec.traffic.getStats().fullModelLimit,2,'Desktop LOD budget');
assert.ok(sec.traffic.count>0&&sec.traffic.getBodies().every(b=>[b.x,b.y,b.z,b.heading,b.pitch].every(Number.isFinite)));
assert.ok(sec.signalHeads.length>0&&sec.junctionIndex.groups.some(g=>g.signalPlan),'Existing Seoul intersections have active signal heads');
console.log('SEOUL',JSON.stringify({roads:sec.roadInfos.length,signals:sec.signalHeads.length,traffic:sec.traffic.getStats()}));

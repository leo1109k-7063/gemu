// Headless runtime smoke test for the original procedural human meshes.
// Node.js 22+; no third-party packages, DOM, GPU or asset downloads required.
// Run: node tools/seoul_human_v4_check.mjs
import * as T from '../assets/js/landing/vendor/three.module.min.js';
import {createAvatar,randomOutfit,presetOutfit,AVATAR_PRESETS} from '../assets/js/seoul-realistic/avatar.js?v=20261228human4fix1';
import {TOPS,BOTTOMS,HAIRS,SHOES,ACCESSORIES,SKIN_TONES,mulberry32} from '../assets/js/seoul-realistic/wardrobe.js';
const noop=()=>{},gradient=()=>({addColorStop:noop});
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop});
globalThis.document={createElement:()=>({width:128,height:128,getContext:()=>context})};
const rig=createAvatar({deferOutfit:true}),v=new T.Vector3(),rng=mulberry32(20261228);
const outfits=AVATAR_PRESETS.map(p=>presetOutfit(p.id));
const catalog=Array.from({length:Math.max(TOPS.length,BOTTOMS.length,HAIRS.length,SHOES.length,ACCESSORIES.length)},(_,i)=>{
 const d=randomOutfit(rng,{top:TOPS[i%TOPS.length].id,bottom:BOTTOMS[i%BOTTOMS.length].id,shoes:SHOES[i%SHOES.length].id,forceAccessory:ACCESSORIES[i%ACCESSORIES.length].id});
 d.hair.style=HAIRS[i%HAIRS.length].id;d.skin=SKIN_TONES[i%SKIN_TONES.length].id;d.beard=d.frame==='m'&&i%3===0;return d;
});outfits.push(...catalog);
let cases=0,invalid=0,skinned=0,morph=0,high=0,near=0,mid=0,groundMin=Infinity,groundMax=-Infinity;
const triangleCount=()=>{let n=0;rig.group.traverse(o=>{if(o.visible&&o.isMesh)n+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});return n;};
for(let i=0;i<outfits.length;i++)for(let pose=0;pose<5;pose++){
 rig.setOutfit(outfits[i]);rig.setLOD(3);
 for(let j=0;j<20;j++)rig.update(1/30,{moving:pose===1||pose===2,running:pose===2,onGround:pose!==3,phone:pose===4,phase:j*.25+i*.37,speed:pose===2?11:pose===1?1.5:0,vy:pose===3?5:0});
 rig.group.updateMatrixWorld(true);let minY=Infinity;
 rig.group.traverse(o=>{
  if(!o.visible||!o.isMesh)return;const g=o.geometry,p=g.attributes.position;
  if(o.isSkinnedMesh){o.skeleton.update();skinned++;const w=g.attributes.skinWeight;if(!w||w.count!==p.count)invalid++;else for(let j=0;j<w.count;j++)if(Math.abs(w.getX(j)+w.getY(j)+w.getZ(j)+w.getW(j)-1)>.001)invalid++;}
  if(g.morphAttributes.position){morph++;if(g.morphAttributes.position[0].count!==p.count)invalid++;}
  for(let j=0;j<p.count;j++){o.getVertexPosition(j,v);v.applyMatrix4(o.matrixWorld);if(![v.x,v.y,v.z].every(Number.isFinite))invalid++;if(o!==rig.shadow)minY=Math.min(minY,v.y);}
 });
 if(pose!==3){groundMin=Math.min(groundMin,minY);groundMax=Math.max(groundMax,minY);}
 high+=triangleCount();rig.setLOD(2);near+=triangleCount();rig.setLOD(1);mid+=triangleCount();rig.setLOD(0);if(rig.group.visible)invalid++;cases++;
}
console.log(JSON.stringify({cases,invalid,skinned,morph,avgTriangles:{player:Math.round(high/cases),nearNPC:Math.round(near/cases),midNPC:Math.round(mid/cases)},groundedFootMinM:+groundMin.toFixed(3),groundedFootMaxM:+groundMax.toFixed(3),catalog:{tops:TOPS.length,bottoms:BOTTOMS.length,hair:HAIRS.length,shoes:SHOES.length,accessories:ACCESSORIES.length}},null,2));
if(invalid)process.exitCode=1;

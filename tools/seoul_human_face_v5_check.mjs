// V5 face-specific checks. Run against the patched source using Node 22+.
import assert from 'node:assert/strict';
import { identity, realisticHead, faceMaps } from '../assets/js/seoul-realistic/human-face-v4.js?v=20261231face5';
import { createAvatar, presetOutfit, AVATAR_PRESETS } from '../assets/js/seoul-realistic/avatar.js?v=20261231face5';
import { SKIN_TONES } from '../assets/js/seoul-realistic/wardrobe.js';
const noop=()=>{},gradient=()=>({addColorStop:noop});
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop});
globalThis.document={createElement:()=>({width:128,height:128,getContext:()=>context})};
let meshes=0,mapPairs=0,blinkFrames=0;
for(let id=0;id<8;id++){
 for(const low of [false,true]){
  const g=realisticHead(id,low);
  for(const a of [g.attributes.position,g.attributes.normal,g.attributes.uv])assert(a.array.every(Number.isFinite));
  for(const i of g.index.array)assert(i>=0&&i<g.attributes.position.count);
  assert.equal(g.attributes.uv.count,g.attributes.position.count);
  meshes++;
 }
 for(const skin of [SKIN_TONES[0],SKIN_TONES[2],SKIN_TONES[5]]){
  const open=faceMaps(id,id%2===0,skin.color,skin.lip,false).map;
  const shut=faceMaps(id,id%2===0,skin.color,skin.lip,true).map;
  assert.equal(open.image.width,512);assert.equal(open.image.height,256);
  const a=open.image.data,b=shut.image.data;
  let changed=0;
  for(let j=0;j<a.length;j+=4){
   assert.equal(a[j+3],255);assert.equal(b[j+3],255);
   if(a[j]!==b[j]||a[j+1]!==b[j+1]||a[j+2]!==b[j+2]){
    changed++;const row=Math.floor(j/4/512);
    assert(row>=107&&row<154,'blink changed a non-eye area');
   }
  }
  assert(changed>100&&changed<3000,'unreasonable blink mask size');
  mapPairs++;
 }
}
const rig=createAvatar({deferOutfit:true});
for(const p of AVATAR_PRESETS){
 const desc=presetOutfit(p.id);rig.setOutfit(desc);
 let face;
 rig.group.traverse(o=>{if(o.name==='human-face-integrated-v5'){assert(!face);face=o;}});
 assert(face);
 for(const lod of [3,2,1]){
  rig.setLOD(lod);
  assert(face.visible);assert(face.material.map);
  assert.equal(face.userData.highMaterial.map,faceMaps(identity(desc),!!desc.beard,(SKIN_TONES.find(x=>x.id===desc.skin)||SKIN_TONES[2]).color,(SKIN_TONES.find(x=>x.id===desc.skin)||SKIN_TONES[2]).lip,false).map);
 }
 rig.setLOD(3);
 const open=face.material;let blinked=0;
 for(let f=0;f<240;f++){
  rig.update(1/30,{onGround:true});
  if(face.material!==open)blinked++;
 }
 assert(blinked>0&&blinked<30,'blink not working or eyes stayed closed');
 blinkFrames+=blinked;
 rig.setLOD(1);assert.equal(face.material,open);
}
console.log(JSON.stringify({meshes,mapPairs,presets:AVATAR_PRESETS.length,blinkFrames,invalid:0},null,2));

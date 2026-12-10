/* Public-facing scenery, illustrative geometry, not survey/operational data.
   Positions are approximate geographic anchors; road alignments are schematic. */
import * as THREE from './vendor/three.module.min.js';
const D=Math.PI/180;
const profiles={
 ICN:{roof:'wave',marks:[['공항 교통센터',37.448,126.451,'hall',180,100,24],['파라다이스시티',37.440,126.456,'hotel',210,140,38]],roads:[['인천대교',[[37.424,126.49],[37.414,126.55],[37.405,126.62]],true],['공항고속도로',[[37.48,126.47],[37.52,126.51],[37.55,126.56]]]]},
 GMP:{roof:'flat',marks:[['롯데몰 김포공항',37.571,126.802,'mall',220,150,35]],roads:[['공항대로',[[37.56,126.81],[37.56,126.85],[37.55,126.89]]]]},
 CJU:{roof:'flat',marks:[['도두봉',33.508,126.468,'hill',230,230,65],['제주항',33.524,126.54,'port',280,90,15]],roads:[['공항로',[[33.503,126.495],[33.499,126.508],[33.495,126.52]]]]},
 PUS:{roof:'wave',marks:[['낙동강 하구 시가지',35.13,128.96,'city',400,300,50]],roads:[['낙동강변 도로',[[35.12,128.96],[35.16,128.97],[35.22,128.99]]]]},
 HND:{roof:'wave',marks:[['도쿄 도심 스카이라인',35.63,139.76,'city',700,500,115],['도쿄 게이트 브리지',35.612,139.827,'bridge',900,32,70]],roads:[['수도고속 완간선',[[35.58,139.75],[35.60,139.78],[35.62,139.81]]]]},
 NRT:{roof:'flat',marks:[['나리타 시가지',35.78,140.32,'city',500,400,35]],roads:[['히가시칸토 자동차도',[[35.75,140.34],[35.78,140.35],[35.81,140.39]]],['겐오도',[[35.72,140.42],[35.75,140.45],[35.80,140.46]]]]},
 KIX:{roof:'wave',marks:[['린쿠 게이트 타워',34.411,135.30,'hotel',45,45,256]],roads:[['스카이 게이트 브리지',[[34.435,135.25],[34.425,135.27],[34.414,135.29]],true]]},
 HKG:{roof:'wave',marks:[['퉁충 시가지',22.287,113.943,'city',500,350,105]],roads:[['북란타우 고속도로',[[22.289,113.95],[22.30,114.00],[22.32,114.04]]]]},
 SIN:{roof:'garden',marks:[['Jewel Changi',1.3602,103.9897,'dome',200,150,37]],roads:[['East Coast Parkway',[[1.33,103.97],[1.32,103.94],[1.31,103.90]]]]},
 JFK:{roof:'flat',marks:[['TWA Hotel',40.645, -73.776,'hall',100,65,18],['퀸스 시가지',40.68,-73.81,'city',600,500,48]],roads:[['Van Wyck Expressway',[[40.67,-73.80],[40.70,-73.81],[40.73,-73.82]]],['Belt Parkway',[[40.66,-73.85],[40.67,-73.79],[40.67,-73.74]]]]}
};
export function sceneryProfile(id){return profiles[id]||{marks:[],roads:[],roof:'flat'};}
const material=(color)=>new THREE.MeshLambertMaterial({color});
function box(g,w,h,d,x,y,z,m){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);g.add(o);return o;}
function anchor(ap,lat,lon){return {x:(lon-ap.origin.lon)*111320*Math.cos(ap.origin.lat*D),z:(lat-ap.origin.lat)*111320};}
export function addPublicScenery(world){
 const p=sceneryProfile(world.airport.id), ap=world.airport;
 const glass=material('#7595a8'),wall=material('#d5d7d3'),roof=material('#b5c7ce'),road=material('#555d64'),green=material('#568153');
 for(const [name,lat,lon,kind,w,d,h] of p.marks){const a=anchor(ap,lat,lon);
  // No decorative buildings on operational areas or water. Hills are represented by existing terrain instead.
  if(kind==='hill'||world.terrain?.isFacility(a.x,a.z)|| (kind!=='bridge'&&world.terrain?.isWater(a.x,a.z)))continue;
  world.addSceneryChunk(a.x,a.z,Math.max(w,d),()=>{const g=new THREE.Group();g.name=name;g.position.set(a.x,0,a.z);
   if(kind==='dome'){const o=new THREE.Mesh(new THREE.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2),glass);o.scale.set(w/2,h,d/2);g.add(o);box(g,w*.85,5,d*.85,0,2.5,0,wall);}
   else if(kind==='city'){for(let i=0;i<24;i++){const bh=h*(.35+((i*17)%19)/22);box(g,w/8,bh,d/7,(i%6-2.5)*w/6,bh/2,(Math.floor(i/6)-1.5)*d/4,i%3===0?glass:wall);}}
   else if(kind==='bridge'){box(g,w,5,d,0,h*.35,0,road);for(const side of [-1,1]){box(g,12,h,15,side*w*.2,h/2,0,wall);for(let k=1;k<=5;k++){const ax=side*w*.2,bx=ax+side*k*w*.045,ay=h*.9,by=h*.35+3;const v=new THREE.Vector3(bx-ax,by-ay,0);const cable=new THREE.Mesh(new THREE.CylinderGeometry(.7,.7,v.length(),5),wall);cable.position.set((ax+bx)/2,(ay+by)/2,0);cable.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());g.add(cable);}}}
   else if(kind==='hotel'&&h>150){box(g,w,h*.90,d,0,h*.45,0,glass);box(g,w*.86,h*.10,d*.86,0,h*.95,0,wall);for(let k=1;k<18;k++)box(g,w*1.012,1,d*1.012,0,k*h*.05,0,wall);}
   else {box(g,w,h*.78,d,0,h*.39,0,wall);box(g,w*1.01,h*.27,d*1.01,0,h*.63,0,glass);if(kind==='hall'){const o=new THREE.Mesh(new THREE.SphereGeometry(1,20,10,0,Math.PI*2,0,Math.PI/2),roof);o.scale.set(w*.52,h*.25,d*.55);o.position.y=h*.78;g.add(o);}else box(g,w*1.02,2,d*1.02,0,h*.79,0,roof);}
   return g;});}
 for(const [name,points,bridge] of p.roads){for(let i=1;i<points.length;i++){const a=anchor(ap,...points[i-1]),b=anchor(ap,...points[i]);const len=Math.hypot(b.x-a.x,b.z-a.z),n=Math.ceil(len/500);for(let j=0;j<n;j++){const u=(j+.5)/n,x=a.x+(b.x-a.x)*u,z=a.z+(b.z-a.z)*u;if(world.terrain?.isFacility(x,z)||(!bridge&&world.terrain?.isWater(x,z)))continue;world.addSceneryChunk(x,z,len/n,()=>{const g=new THREE.Group();g.name=name;g.position.set(x,0,z);g.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);box(g,24,bridge?3:.18,len/n+2,0,bridge?10:.19,0,road);box(g,.35,.03,len/n,0,bridge?11.6:.31,0,wall);if(bridge)box(g,5,10,5,0,5,0,wall);return g;});}}}
}

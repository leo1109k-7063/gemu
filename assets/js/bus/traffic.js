import * as T from '../landing/vendor/three.module.min.js';
import {roads,routes,intersections,stopLineOffset,rail,groundHeight,nearestRoad,lanesPerDirection,laneWidth} from './map.js?v=20261223bushq3';
import {mat,box,cyl,labelTexture,rand,bakeStatics} from './prims.js?v=20261223bushq3';
import {destLed} from './textures.js?v=20261223bushq4';
import {carFrontArt,capPatch,busFrontArt} from './artwork.js?v=20261223bushq4';
import {signalForDir,RAILRUN,CROSSINGS,crossingActiveAt,roadLimit,busTypeById} from './sim.js?v=20261223bushq3';

/* ==========================================================================
   AI 교통 (2026-12-22 HQ) — 실제 한국 대표 차종 기반
   · sonata   현대 쏘나타 (DN8) 세단
   · grandeur 현대 그랜저 (GN7) 세단
   · taxi     쏘나타 택시 (은색/주황, 루프 택시 갓등)
   · suv      기아 쏘렌토 / 현대 싼타페 SUV
   · carnival 기아 카니발 미니밴(MPV)
   · truck    현대 포터 II 1톤 화물트럭 (청색 캡 + 적재함)
   · van      현대 스타리아 밴/택배 탑차
   바퀴는 steerGroup(앞바퀴 조향) → spinGroup(로컬 X축 구름) 2단 구조.
   spin.rotation.x += v·dt/r (전진 v>0 앞으로, 후진 자동 반대).
   ========================================================================== */
const carbody={}, carGlass=new T.MeshPhysicalMaterial({color:0x1a2a3a,metalness:.65,roughness:.06,clearcoat:1,clearcoatRoughness:.05}),
  tyre=mat(0x14171a,{roughness:.96}), rimM=new T.MeshStandardMaterial({color:0x7f8a94,metalness:.72,roughness:.40}),
  hubM=mat(0x22282e,{roughness:.5}), lampOn=new T.MeshBasicMaterial({color:0xfff6d8}),
  lampOff=mat(0xdfe3e2,{roughness:.25,metalness:.2}),
  tailOn=new T.MeshBasicMaterial({color:0xff2a1e}), tailOff=mat(0x7a1612,{roughness:.4,metalness:.15}),
  plateM=mat(0xe8e6dc,{roughness:.6}), blackM=mat(0x14181c,{roughness:.7}),
  chromeM=new T.MeshStandardMaterial({color:0xd6dde2,metalness:.95,roughness:.12}),
  claddingM=mat(0x23272c,{roughness:.8}),
  taxiSignM=new T.MeshStandardMaterial({color:0xffc23a,emissive:0xffb020,emissiveIntensity:.5,roughness:.4}),
  lightsM=null;
const CAR_COLORS=[0xf2f3f4,0xc9cdd1,0x24292e,0x555c63,0x1f3555,0x8d2b2b,0x2c5f8f,0xe8e9ea,0xb9a37a,0x3f6b4a,0x8a8f96,0xd9d3c6,0x6b7078,0x0f1418];
function bodyMat(c){if(!carbody[c])carbody[c]=new T.MeshPhysicalMaterial({color:c,roughness:.30,metalness:.35,clearcoat:.85,clearcoatRoughness:.12});return carbody[c];}
function glassMatFor(kind){return carGlass;}

/* ---------- 지오메트리 헬퍼 ---------- */
function loftGeo(sections,seg=10){
  const pos=[],uv=[],idx=[],n=seg;
  sections.forEach((s,si)=>{
    const cy=(s.yt+s.yb)/2,hh=Math.max(.001,(s.yt-s.yb)/2),p=s.p||4.5;
    for(let i=0;i<n;i++){const a=i/n*Math.PI*2,c=Math.cos(a),sn=Math.sin(a);
      pos.push(s.hw*Math.sign(c)*Math.pow(Math.abs(c),2/p),cy+hh*Math.sign(sn)*Math.pow(Math.abs(sn),2/p),s.z);uv.push(i/n,si/(sections.length-1));}
  });
  for(let si=0;si<sections.length-1;si++)for(let i=0;i<n;i++){const a=si*n+i,b=si*n+(i+1)%n,c=(si+1)*n+i,d=(si+1)*n+(i+1)%n;idx.push(a,b,c,b,d,c);}
  const cap=si=>{const base=si*n,cy=(sections[si].yt+sections[si].yb)/2,ci=pos.length/3;pos.push(0,cy,sections[si].z);uv.push(.5,.5);for(let i=0;i<n;i++){const a=base+i,b=base+(i+1)%n;if(si===0)idx.push(ci,b,a);else idx.push(ci,a,b);}};
  cap(0);cap(sections.length-1);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
/** 여러 지오메트리를 하나로 병합 (휠 림+스포크 등 드로우콜 절감) */
function mergeGeo(items){
  const pos=[],nor=[],uv=[];
  for(const it of items){
    const src=it.geo.index?it.geo.toNonIndexed():it.geo.clone();
    const m=new T.Matrix4(),e=new T.Euler(it.rx||0,it.ry||0,it.rz||0);
    m.compose(new T.Vector3(it.x||0,it.y||0,it.z||0),new T.Quaternion().setFromEuler(e),new T.Vector3(it.sx||1,it.sy||1,it.sz||1));
    src.applyMatrix4(m);
    pos.push(...src.attributes.position.array);nor.push(...src.attributes.normal.array);
    if(src.attributes.uv)uv.push(...src.attributes.uv.array);else uv.push(...new Array(src.attributes.position.count*2).fill(0));
    src.dispose();
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return g;
}
const wheelGeoCache=new Map();
function wheelGeos(r,width){
  const key=r+'|'+width;let v=wheelGeoCache.get(key);if(v)return v;
  const tire=new T.LatheGeometry([[r*.60,-width/2],[r*.90,-width/2],[r,-width*.25],[r,width*.25],[r*.90,width/2],[r*.60,width/2]].map(p=>new T.Vector2(p[0],p[1])),10);
  tire.rotateZ(Math.PI/2);
  const rimCyl=new T.CylinderGeometry(r*.62,r*.62,width*.70,14);rimCyl.rotateZ(Math.PI/2);
  const hubCyl=new T.CylinderGeometry(r*.16,r*.16,width*.80,8);hubCyl.rotateZ(Math.PI/2);
  const spokes=[];for(let i=0;i<5;i++){const a=i*Math.PI*2/5;spokes.push({geo:new T.BoxGeometry(width*.76,r*.13,r*.50),y:Math.cos(a)*r*.32,z:Math.sin(a)*r*.32,rx:a});}
  const rim=mergeGeo([{geo:rimCyl},{geo:hubCyl}].concat(spokes.map((s,i)=>({geo:s.geo,y:s.y,z:s.z,rx:s.rx}))));
  v={tire,rim};wheelGeoCache.set(key,v);return v;
}
/** 2단 바퀴: steer(조향) → spin(구름, 로컬 X축) */
function addWheel(parent,x,z,r,width=.22,front=false){
  const {tire,rim}=wheelGeos(r,width);
  const steer=new T.Group();steer.position.set(x,r-(r*(1-Math.cos(Math.PI/10))),z);parent.add(steer); // 10각 라테 회전체의 내접 여유만큼 내려 타이어 밑면을 지면에 정확히 접지
  steer.userData.anim=true; // bakeStatics 보호
  const spin=new T.Group();steer.add(spin);
  spin.add(new T.Mesh(tire,tyre));
  spin.add(new T.Mesh(rim,rimM));
  return {steer,spin,r,front,x,z};
}

/* ---------- 실차 기반 차종 정의 ---------- */
const MODELS={
  sonata:{L:4.90,W:1.86,H:1.44,belt:.84,bot:.23,r:.34,axF:.92,axR:3.78,hood:.86,cabin:{rz:-1.46,fz:1.02,roofF:.36,roofR:-.88,taper:.80},grille:'sonata'},
  grandeur:{L:5.00,W:1.90,H:1.47,belt:.86,bot:.23,r:.35,axF:.94,axR:3.84,hood:.90,cabin:{rz:-1.50,fz:1.06,roofF:.34,roofR:-.90,taper:.81},grille:'grandeur'},
  taxi:{L:4.90,W:1.86,H:1.44,belt:.84,bot:.23,r:.34,axF:.92,axR:3.78,hood:.86,cabin:{rz:-1.46,fz:1.02,roofF:.36,roofR:-.88,taper:.80},grille:'sonata',sign:true},
  suv:{L:4.82,W:1.92,H:1.72,belt:.99,bot:.29,r:.37,axF:.96,axR:3.80,hood:.86,cabin:{rz:-2.20,fz:1.04,roofF:.54,roofR:-1.82,taper:.85},grille:'suv',cladding:true,rails:true},
  carnival:{L:5.15,W:1.99,H:1.76,belt:1.01,bot:.29,r:.37,axF:1.00,axR:4.08,hood:.92,cabin:{rz:-2.44,fz:1.22,roofF:.70,roofR:-2.20,taper:.87},grille:'suv',cladding:true,rails:true,sliding:true},
  truck:{L:5.10,W:1.74,H:1.98,belt:1.08,bot:.32,r:.32,axF:.85,axR:1.65,hood:.55,cabin:{rz:1.05,fz:2.28,roofF:1.86,roofR:1.22,taper:.90},grille:'truck',truck:true},
  van:{L:5.25,W:1.99,H:2.05,belt:1.06,bot:.29,r:.37,axF:1.00,axR:4.12,hood:.52,cabin:{rz:-2.50,fz:1.86,roofF:1.60,roofR:-2.40,taper:.90},grille:'van',van:true},
};

/* ---------- 2026-12-23 v3: 실물 사진 기반 차체 로프트 ---------- */
/** 위·아래 폭이 다른 사다리꼴 초타원 단면 로프트 (승용차 캐빈 텀블홈·부드러운 곡면) */
function loft2(sections, seg = 14) {
  const pos = [], uv = [], idx = [], n = seg;
  sections.forEach((s, si) => {
    const cy = (s.yt + s.yb) / 2, hh = Math.max(.001, (s.yt - s.yb) / 2), p = s.p || 3.2;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const xn = Math.sign(c) * Math.pow(Math.abs(c), 2 / p), yn = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / p);
      const hwT = s.hwT ?? s.hw, hwB = s.hwB ?? s.hw, hw = hwB + (hwT - hwB) * (yn + 1) / 2;
      pos.push(hw * xn, cy + hh * yn, s.z); uv.push(i / n, si / (sections.length - 1));
    }
  });
  for (let si = 0; si < sections.length - 1; si++) for (let i = 0; i < n; i++) {
    const a = si * n + i, b = si * n + (i + 1) % n, c = (si + 1) * n + i, d = (si + 1) * n + (i + 1) % n; idx.push(a, b, c, b, d, c);
  }
  const cap = si => { const base = si * n, cy = (sections[si].yt + sections[si].yb) / 2, ci = pos.length / 3; pos.push(0, cy, sections[si].z); uv.push(.5, .5); for (let i = 0; i < n; i++) { const a = base + i, b = base + (i + 1) % n; if (si === 0) idx.push(ci, b, a); else idx.push(ci, a, b); } };
  cap(0); cap(sections.length - 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function beamMesh(parent, ax, ay, az, bx, by, bz, sx, sz, m) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || .001;
  const o = new T.Mesh(new T.BoxGeometry(sx, len, sz), m);
  o.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx / len, dy / len, dz / len));
  parent.add(o); return o;
}

export function makeCar(kind = 'sonata', color = 0xf2f3f4) {
  if (kind === 'sedan') kind = rand() < .5 ? 'sonata' : 'grandeur';
  if (kind === 'sports') kind = 'sonata';
  const P = MODELS[kind] || MODELS.sonata;
  const g = new T.Group(), m = bodyMat(kind === 'taxi' ? color : color), L = P.L, W = P.W, hw = W / 2, H = P.H, belt = P.belt, bot = P.bot, r = P.r;
  const front = L / 2, back = -L / 2;
  const cladding = k => P.cladding ? claddingM : bodyMat(k);
  const style = kind === 'taxi' ? 'sonata' : P.grille === 'van' ? 'van' : P.grille === 'suv' ? (kind === 'carnival' ? 'carnival' : 'suv') : P.grille === 'grandeur' ? 'grandeur' : P.grille === 'truck' ? 'truck' : 'sonata';
  const hoodY = P.truck ? 1.46 : P.van ? belt - .07 : P.cladding ? belt - .12 : belt - .17;
  const tailMatM = new T.MeshStandardMaterial({ color: 0xc4241f, emissive: 0xff1a10, emissiveIntensity: .45, roughness: .3 });
  const commGlass = carGlass;

  if (P.truck) {
    /* 현대 포터 II 1톤 화물트럭 */
    box(g, W * .72, .22, L * .96, 0, .56, 0, blackM);                 // 섀시
    // 캡 (숏오버 캡오버) — 매끈한 로프트
    const cabSections = [
      { z: .35, hw: hw * .90, yb: .66, yt: 1.38, hwB: hw * .90, hwT: hw * .90, p: 3.0 },
      { z: .52, hw: hw * .99, yb: .64, yt: 1.52, hwB: hw * .99, hwT: hw * .96, p: 3.6 },
      { z: 1.20, hw: hw, yb: .64, yt: 1.90, hwB: hw, hwT: hw * .90, p: 3.8 },
      { z: 1.95, hw: hw, yb: .64, yt: 1.98, hwB: hw, hwT: hw * .88, p: 3.8 },
      { z: 2.30, hw: hw * .98, yb: .66, yt: 1.78, hwB: hw * .98, hwT: hw * .88, p: 3.4 },
      { z: 2.44, hw: hw * .94, yb: .70, yt: 1.52, hwB: hw * .94, hwT: hw * .88, p: 3.0 },
    ];
    g.add(new T.Mesh(loft2(cabSections, 14), m));
    // 앞유리·측면 유리
    const ws = new T.Mesh(new T.PlaneGeometry(W * .80, .64), commGlass); ws.position.set(0, 1.62, 2.30); ws.rotation.x = -.30; g.add(ws);
    for (const s of [-1, 1]) {
      const sw = new T.Mesh(new T.PlaneGeometry(.98, .54), commGlass); sw.position.set(s * (hw * .995), 1.62, 1.50); sw.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(sw);
      beamMesh(g, s * hw * .93, 1.34, 2.28, s * hw * .88, 1.94, 1.98, .06, .10, m);
      beamMesh(g, s * hw * .94, 1.32, 1.02, s * hw * .90, 1.95, 1.02, .055, .09, m);
      box(g, .16, .08, .10, s * (hw + .10), 1.46, 2.10, blackM);   // 미러
      beamMesh(g, s * hw * .98, 1.36, 2.16, s * (hw + .10), 1.44, 2.08, .03, .03, blackM);
    }
    // 적재함 (짐칸)
    const bedZ = -.72, bedL = 3.05, bedW = W * 1.02;
    box(g, bedW, .14, bedL, 0, .86, bedZ, mat(0x4a5158, { roughness: .7 }));
    box(g, bedW, .40, .07, 0, 1.11, bedZ + bedL / 2, mat(0x2a5ea8, { roughness: .5 }));
    for (const s of [-1, 1]) {
      box(g, .07, .42, bedL, s * (bedW / 2 - .04), 1.12, bedZ, mat(0xd9dde0, { roughness: .5, metalness: .3 }));
      for (let i = 0; i < 3; i++) box(g, .09, .06, bedL * .33, s * (bedW / 2 - .04), 1.31, bedZ - bedL * .33 + i * bedL * .33, mat(0x2a5ea8, { roughness: .5 }));
    }
    box(g, bedW, .42, .07, 0, 1.12, back + .04, mat(0xd9dde0, { roughness: .5, metalness: .3 }));
    box(g, .95, .52, .95, 0, 1.22, bedZ - .5, mat(0xb98a55, { roughness: .8 }));
    box(g, .72, .38, .74, .08, 1.16, bedZ + .62, mat(0xc9a06a, { roughness: .8 }));
    // 앞코(전면 패널) — 사진 비율 페인트 + 3D 범퍼
    const nw = hw * .90, ny0 = .74, ny1 = 1.50, nz0 = 2.46;
    const zAt = (x, y) => nz0 + .035 - .075 * Math.pow(Math.abs(x) / nw, 2.6) - .03 * (y - ny0) / (ny1 - ny0);
    const art = carFrontArt('truck', color, { hw: nw, yBot: ny0, yTop: ny1, L, style: 'truck' });
    const fMat = new T.MeshPhysicalMaterial({ map: art.map, emissiveMap: art.emi, emissive: 0xffffff, emissiveIntensity: .35, roughness: .30, metalness: .2, clearcoat: 1, clearcoatRoughness: .08, side: T.DoubleSide });
    g.add(new T.Mesh(capPatch({ x0: -nw, x1: nw, y0: ny0, y1: ny1, zAt, nx: 16, ny: 12 }), fMat));
    box(g, W * .97, .16, .22, 0, .66, front - .02, mat(0x8d959c, { roughness: .45, metalness: .3 })); // 강철 범퍼
    for (const s of [-1, 1]) box(g, W * .22, .055, .04, s * hw * .66, 1.20, back - .02, tailMatM);
    const axFz = front - P.axF, axRz = back + P.axR;
    for (const s of [-1, 1]) for (const z of [axFz, axRz]) {
      const well = new T.Mesh(new T.CircleGeometry(r * .96, 16), mat(0x06080b, { roughness: .95 })); well.position.set(s * hw * .93, r, z); well.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(well);
      const a = new T.Mesh(new T.TorusGeometry(r + .045, .022, 6, 16, Math.PI), mat(0x23272c, { roughness: .8 })); a.position.set(s * (hw + .004), r, z); a.rotation.y = Math.PI / 2; g.add(a);
    }
    const wheels = [addWheel(g, -hw + .115, axFz, r, .22, true), addWheel(g, hw - .115, axFz, r, .22, true), addWheel(g, -hw + .118, axRz, r, .24, false), addWheel(g, hw - .118, axRz, r, .24, false)];
    bakeStatics(g);
    return { g, kind, L, W, h: H, wheels, head: [], tail: [], frontMat: fMat, tailMat: tailMatM, brake: false };
  }

  /* ---------- 승용차 공통: 부드러운 하부 차체 로프트 ---------- */
  const cb = P.cabin, cowlZ = cb.fz;
  const noseZ = front - .10, noseW = hw * .93;
  const hoodBase = belt - .01;
  const lower = [
    { z: back, hw: hw * .70, yb: bot + .16, yt: belt - .22, hwB: hw * .70, hwT: hw * .70, p: 2.5 },
    { z: back + .10, hw: hw * .93, yb: bot + .05, yt: belt - .07, hwB: hw * .93, hwT: hw * .93, p: 3.2 },
    { z: back + .44, hw: hw * .995, yb: bot + .01, yt: belt - .01, hwB: hw * .995, hwT: hw * .995, p: 3.6 },
    { z: cb.rz - .12, hw: hw, yb: bot, yt: belt, hwB: hw, hwT: hw, p: 3.7 },
    { z: cowlZ + .06, hw: hw, yb: bot, yt: belt, hwB: hw, hwT: hw, p: 3.7 },
    { z: cowlZ - .22, hw: hw, yb: bot, yt: belt - .035, hwB: hw, hwT: hw * .985, p: 3.6 },
    { z: cowlZ - (cowlZ - noseZ) * .55, hw: hw, yb: bot + .005, yt: hoodY + .06, hwB: hw, hwT: hw * .975, p: 3.5 },
    { z: noseZ + .22, hw: hw * .985, yb: bot + .02, yt: hoodY + .025, hwB: hw * .985, hwT: hw * .95, p: 3.4 },
    { z: noseZ, hw: noseW, yb: bot + .06, yt: hoodY - .015, hwB: noseW, hwT: noseW * .95, p: 3.0 },
  ];
  g.add(new T.Mesh(loft2(lower, 18), m));

  /* ---------- 캐빈(그린하우스) 유리 + 루프 패널 ---------- */
  const tp = cb.taper;
  const cabin = [
    { z: cb.rz - .03, yb: belt - .03, yt: belt + .05, hwB: hw * .80, hwT: hw * .74, p: 2.5 },
    { z: cb.rz + .12, yb: belt - .03, yt: belt + .16, hwB: hw * .88, hwT: hw * tp * .90, p: 2.8 },
    { z: cb.rz + .42, yb: belt - .03, yt: H - .07, hwB: hw * .96, hwT: hw * tp, p: 3.1 },
    { z: cb.roofR, yb: belt - .03, yt: H, hwB: hw * .97, hwT: hw * tp * .90, p: 3.1 },
    { z: cb.roofF, yb: belt - .03, yt: H, hwB: hw * .97, hwT: hw * tp * .90, p: 3.1 },
    { z: cb.fz - .30, yb: belt - .03, yt: H - .05, hwB: hw * .96, hwT: hw * tp, p: 2.9 },
    { z: cb.fz - .10, yb: belt - .03, yt: belt + .24, hwB: hw * .92, hwT: hw * .80, p: 2.7 },
    { z: cb.fz, yb: belt - .03, yt: belt + .05, hwB: hw * .85, hwT: hw * .80, p: 2.5 },
  ];
  g.add(new T.Mesh(loft2(cabin, 16), commGlass));
  // 루프 패널(차체색) — 유리 위를 덮는 둥근 캡
  const roof = [
    { z: cb.roofR - .10, yb: H - .16, yt: H - .04, hwB: hw * tp * .82, hwT: hw * tp * .80, p: 2.6 },
    { z: cb.roofR + .04, yb: H - .12, yt: H + .005, hwB: hw * tp * .90, hwT: hw * tp * .88, p: 2.9 },
    { z: cb.roofF - .04, yb: H - .12, yt: H + .005, hwB: hw * tp * .90, hwT: hw * tp * .88, p: 2.9 },
    { z: cb.roofF + .10, yb: H - .16, yt: H - .04, hwB: hw * tp * .82, hwT: hw * tp * .80, p: 2.6 },
  ];
  g.add(new T.Mesh(loft2(roof, 14), m));
  // A·B·C 필러 — 몸통 곡면을 따라가는 얇은 기둥
  const zMid = (cb.roofF + cb.roofR) / 2;
  for (const s of [-1, 1]) {
    beamMesh(g, s * hw * .875, belt + .01, cb.fz - .14, s * hw * tp * .925, H - .035, cb.roofF - .02, .05, .085, m);     // A
    beamMesh(g, s * hw * .955, belt - .01, zMid, s * hw * tp * .955, H - .01, zMid, .045, .09, mat(0x14181c, { roughness: .5 })); // B
    beamMesh(g, s * hw * .895, belt + .00, cb.rz + .10, s * hw * tp * .93, H - .045, cb.roofR + .03, .06, .10, m);      // C
    // 도어 손잡이 · 벨트라인 크롬 · 사이드미러
    for (const z of [zMid + .42, zMid - .36]) box(g, .028, .032, .20, s * (hw + .008), belt - .085, z, chromeM);
    box(g, .035, .026, (cowlZ - cb.rz) * .80, s * (hw + .006), belt - .025, (cowlZ + cb.rz) / 2, chromeM);
    box(g, .18, .085, .12, s * (hw + .10), belt + .085, cb.fz - .19, m);
    box(g, .06, .05, .05, s * (hw + .015), belt + .085, cb.fz - .19, blackM);
    if (P.rails) box(g, .05, .05, (cb.roofF - cb.roofR) * .72, s * hw * tp * .78, H + .045, (cb.roofF + cb.roofR) / 2, chromeM);
    if (P.sliding) box(g, .022, .028, (cb.roofF - cb.roofR) * .42, s * (hw * .985 + .004), belt + .16, (cb.roofF + cb.roofR) / 2 - .1, blackM);
  }
  // 샤크핀 안테나
  beamMesh(g, 0, H + .01, cb.roofR + .18, 0, H + .10, cb.roofR + .30, .05, .15, m);

  /* ---------- 휠 아치 · 타이어 ---------- */
  const axFz = front - P.axF, axRz = front - P.axR;
  const archM = P.cladding ? claddingM : m;
  const wellM = mat(0x06080b, { roughness: .95 });
  for (const s of [-1, 1]) for (const z of [axFz, axRz]) {
    const well = new T.Mesh(new T.CircleGeometry(r * .96, 18), wellM); well.position.set(s * hw * .935, r, z); well.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(well);
    const a = new T.Mesh(new T.TorusGeometry(r + .048, .026, 6, 20, Math.PI), archM); a.position.set(s * (hw * .985), r + .005, z); a.rotation.y = Math.PI / 2; g.add(a);
  }
  const wheels = [
    addWheel(g, -hw + .115, axFz, r, .22, true), addWheel(g, hw - .115, axFz, r, .22, true),
    addWheel(g, -hw + .118, axRz, r, .24, false), addWheel(g, hw - .118, axRz, r, .24, false),
  ];

  /* ---------- 전면부 — 실물 사진 비율 곡면 페인트 ---------- */
  const ny0 = bot + .035, ny1 = hoodY + .0;
  const zAt = (x, y) => noseZ + .075 - .065 * Math.pow(Math.abs(x) / noseW, 2.5) - .030 * (y - ny0) / Math.max(.01, ny1 - ny0);
  const art = carFrontArt(kind, color, { hw: noseW, yBot: ny0, yTop: ny1, L, style });
  const fMat = new T.MeshPhysicalMaterial({ map: art.map, emissiveMap: art.emi, emissive: 0xffffff, emissiveIntensity: .32, roughness: .28, metalness: .32, clearcoat: 1, clearcoatRoughness: .07, side: T.DoubleSide });
  g.add(new T.Mesh(capPatch({ x0: -noseW, x1: noseW, y0: ny0, y1: ny1, zAt, nx: 22, ny: 16 }), fMat));
  // 하부 립 (작게)
  box(g, W * .80, .05, .10, 0, bot + .015, front - .06, blackM);

  /* ---------- 후면부 ---------- */
  const ty = kind === 'suv' || kind === 'carnival' ? belt + .02 : belt - .16;
  for (const s of [-1, 1]) {
    const tl = box(g, W * .24, .055, .04, s * hw * .62, ty, back - .015, tailMatM);
    box(g, W * .08, .045, .04, s * hw * .86, ty - .005, back - .015, mat(0x9a1612, { roughness: .35 }));
  }
  box(g, W * .50, .03, .035, 0, (kind === 'suv' || kind === 'carnival') ? H - .16 : belt + .05, back - .01, tailMatM);
  box(g, W * .52, .13, .025, 0, bot + .24, back - .045, plateM);

  /* 택시 루프 갓등 */
  if (kind === 'taxi') {
    box(g, .42, .05, .20, 0, H + .045, zMid - .05, blackM);
    box(g, .40, .14, .22, 0, H + .135, zMid - .05, taxiSignM);
    box(g, .30, .07, .18, 0, H + .13, zMid - .05, mat(0x1b2a38));
    box(g, .44, .07, .02, 0, H + .15, zMid + .065, mat(0xfff3c4, { emissive: 0xffe9a0, emissiveIntensity: .6 }));
  }

  bakeStatics(g);
  return { g, kind, L, W, h: H, wheels, head: [], tail: [], frontMat: fMat, tailMat: tailMatM, brake: false };
}

/* 다른 노선 AI 버스 — 실제 시내버스 실루엣 */
function makeAIBus(route){
  const g=new T.Group(),L=route.id==='village'?8.8:11.2,W=2.5,H=3.05,hw=W/2,r=.47,isV=route.id==='village';
  const body=new T.MeshPhysicalMaterial({color:route.color,roughness:.34,metalness:.2,clearcoat:.55,clearcoatRoughness:.18});
  const glass=carGlass,roofM=mat(0xeff0ec,{roughness:.46}),trim=mat(0x161b21,{roughness:.5}),bot=.32,sill=1.72,wtop=2.56;
  const front=L/2,back=-L/2;
  const lower=[{z:back,hw:hw*.95,yb:bot+.10,yt:sill-.14,p:5.5},{z:back+.2,hw:hw*.995,yb:bot+.02,yt:sill-.02,p:6},{z:back+.7,hw:hw,yb:bot,yt:sill,p:6},{z:front-1.2,hw:hw,yb:bot,yt:sill,p:6},{z:front-.25,hw:hw*.99,yb:bot+.02,yt:sill-.02,p:6},{z:front-.08,hw:hw*.94,yb:bot+.07,yt:sill-.07,p:4.5},{z:front+.01,hw:hw*.84,yb:bot+.2,yt:sill-.14,p:2.8}];
  g.add(new T.Mesh(loftGeo(lower,14),body));
  const roof=[{z:back+.02,hw:hw*.9,yb:wtop+.02,yt:H-.08,p:5},{z:back+.25,hw:hw*.985,yb:wtop,yt:H-.02,p:6},{z:front-1.4,hw:hw,yb:wtop,yt:H,p:6},{z:front-.35,hw:hw*.93,yb:wtop+.02,yt:H-.08,p:5},{z:front-.08,hw:hw*.80,yb:wtop+.06,yt:H-.2,p:2.6}];
  g.add(new T.Mesh(loftGeo(roof,14),roofM));
  // 루프 장비
  g.add(new T.Mesh(loftGeo([{z:-4.0,hw:hw*.34,yb:H-.01,yt:H+.2,p:3.2},{z:-3.8,hw:hw*.4,yb:H-.01,yt:H+.30,p:3.5},{z:-2.7,hw:hw*.4,yb:H-.01,yt:H+.30,p:3.5},{z:-2.5,hw:hw*.34,yb:H-.01,yt:H+.2,p:3.2}],14),mat(0xd9ddda,{roughness:.5})));
  // 측면 창문(짙은 유리 띠 + 기둥)
  for(const s of [-1,1]){
    const pane=new T.Mesh(new T.PlaneGeometry(L-1.1,wtop-sill-.12),glass);pane.position.set(s*(hw-.03),(sill+wtop)/2,0);pane.rotation.y=s>0?Math.PI/2:-Math.PI/2;g.add(pane);
    for(let z=back+.7;z<front-.6;z+=1.4)box(g,.06,wtop-sill+.05,.09,s*(hw-.015),(sill+wtop)/2,z,trim);
    box(g,.05,.05,L-.9,s*(hw-.01),wtop+.02,0,trim);box(g,.05,.05,L-.9,s*(hw-.01),sill-.02,0,trim);
    // 도어
    for(const dz of (s<0?[front-1.35,-1.0]:[])){box(g,.07,wtop-sill+.6,.95,s*(hw-.02),(sill+wtop)/2+.15,dz,mat(0x1c2a36,{roughness:.35,metalness:.3}));box(g,.075,.5,.7,s*(hw-.025),sill+.35,dz,trim);}
    // 휠 아치
    for(const az of [front-2.4,back+2.5]){const a=new T.Mesh(new T.TorusGeometry(r+.10,.055,6,14,Math.PI),trim);a.position.set(s*(hw+.008),r,az);a.rotation.y=Math.PI/2;g.add(a);}
    // 사이드 미러
    box(g,.1,.3,.2,s*(hw+.24),sill+.48,front+.22,trim);
  }
  // Low-cost real-family front art, fitted to existing NPC dimensions (no physics changes).
  const bt=busTypeById(isV?'mini':route.id==='branch'?'mid':route.id==='express'?'express':'low');
  const face=busFrontArt(bt,route),zAt=(x,y)=>front+.015-.15*(Math.abs(x)/hw)**3-.07*((y-bot)/(H-bot));
  g.add(new T.Mesh(capPatch({x0:-hw*.95,x1:hw*.95,y0:bot,y1:H-.03,zAt,nx:18,ny:16}),new T.MeshStandardMaterial({map:face.map,emissiveMap:face.emi,emissive:0xffffff,emissiveIntensity:.5,roughness:.38,metalness:.22})));
  const ws=new T.Mesh(new T.PlaneGeometry(W*.82, .77),glass);ws.position.set(0,2.15,front+.018);g.add(ws);
  const dest=new T.Mesh(new T.PlaneGeometry(isV?1.30:1.82,.27),new T.MeshBasicMaterial({map:destLed(route.no,route.name,'#ffc23a','시내버스')}));
  dest.position.set(0,2.72,front+.025);g.add(dest);
  const destR=dest.clone();destR.rotation.y=Math.PI;destR.position.set(0,2.75,back-.061);g.add(destR);
  const tl=mat(0xc4241f,{emissive:0xff1a10,emissiveIntensity:.6,roughness:.3}),amber=mat(0xffa422,{emissive:0xff9a12,emissiveIntensity:.5});
  const rw=new T.Mesh(new T.PlaneGeometry(W*.82,.78),glass);rw.position.set(0,2.16,back-.06);rw.rotation.y=Math.PI;g.add(rw);
  for(const sd of [-1,1]){box(g,.23,.57,.06,sd*(hw-.23),1.18,back-.06,trim);
    for(let k=0;k<3;k++)box(g,.16,.13,.03,sd*(hw-.23),1.35-k*.17,back-.102,k===1?amber:tl);
    for(let j=0;j<5;j++)box(g,1.08,.025,.025,0,.9-j*.05,back-.07,trim);}
  box(g,.52,.15,.045,0,.57,back-.11,plateM);
  box(g,W*.95,.19,.15,0,bot+.11,back-.02,trim);
  // 바퀴 (2단 구조)
  const wheels=[];
  for(const az of [front-2.4,back+2.5])for(const s of [-1,1])wheels.push(addWheel(g,s*(hw-.12),az,r,.30,az>0));
  bakeStatics(g);
  return {g,L,W,h:H,wheels};
}

/* 자전거 + 탑승자 */
function makeBike(color=0x2b6fb5){
  const g=new T.Group();const frame=mat(color,{metalness:.5,roughness:.4});
  for(const z of [-.55,.55]){const w=new T.Group();w.position.set(0,.34,z);w.userData.anim=true;const t=new T.Mesh(new T.TorusGeometry(.32,.035,6,16),tyre);t.rotation.y=Math.PI/2;w.add(t);const sp=new T.Mesh(new T.TorusGeometry(.32,.008,4,12),rimM);sp.rotation.y=Math.PI/2;w.add(sp);g.add(w);}
  box(g,.06,.06,.95,0,.6,0,frame);
  box(g,.06,.5,.06,0,.5,-.5,frame);box(g,.06,.5,.06,0,.5,.5,frame);
  box(g,.3,.04,.06,0,.82,-.45,blackM);box(g,.3,.04,.06,0,.82,.45,blackM);
  box(g,.34,.16,.06,0,.86,-.5,blackM);
  box(g,.36,.55,.26,0,1.15,0,mat(0x3f5f8a));
  const head=new T.Mesh(new T.SphereGeometry(.13,10,8),mat(0xe0b08a));head.position.set(0,1.52,0);g.add(head);
  box(g,.14,.4,.14,0,1.0,-.2,mat(0x2d3440));
  return {g,wheels:g.children.filter(o=>o.type==='Group'&&o.userData.anim&&o.position.y===.34)};
}


/* ---------- 차로·연결 그래프 ---------- */
function buildGraph(){
  const key=(x,z)=>`${Math.round(x)},${Math.round(z)}`;
  const nodes=new Map();
  roads.forEach((r,i)=>{
    r.idx=i;
    for(const [end,p] of [['a',r.a],['b',r.b]]){
      const k=key(...p);let arr=nodes.get(k);if(!arr)nodes.set(k,arr=[]);arr.push({road:r,end});
    }
  });
  return nodes;
}
const keyOf=(x,z)=>`${Math.round(x)},${Math.round(z)}`;

export function createTraffic(scene,{maxCars=64,maxBikes=10,busCount=4}={}){
  const root=new T.Group();scene.add(root);
  const nodes=buildGraph();
  const cars=[],buses=[],bikes=[];
  const types=['sonata','sonata','sonata','grandeur','grandeur','taxi','taxi','suv','suv','carnival','truck','truck','van','van','sonata','suv'];
  const roadPool=[];
  for(const r of roads){
    const len=Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]);
    if(len<10||r.type==='depot'||r.w<7)continue;
    const weight=Math.max(1,Math.round(len/120))*(r.type==='highway'?2:1)*(r.w>=12?2:1);
    for(let i=0;i<weight;i++)roadPool.push(r);
  }
  function laneOffsets(r){const n=lanesPerDirection(r),lw=laneWidth(r);return Array.from({length:n},(_,i)=>(i+.5)*lw);}
  function spawnCar(i){
    const r=roadPool[Math.floor(rand()*roadPool.length)];
    const len=Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]);
    const dir=rand()<.5?1:-1;
    const lanes=laneOffsets(r),lane=lanes[Math.floor(rand()*lanes.length)];
    let t=.05+rand()*.9; for(let j=0;j<20&&cars.some(c=>c.road===r&&c.dir===dir&&c.lane===lane&&Math.abs(c.t-t)*len<10);j++)t=.05+rand()*.9;
    const kind=types[Math.floor(rand()*types.length)];
    const color=kind==='taxi'?(rand()<.55?0xe6e8e9:0xe98a2b):CAR_COLORS[Math.floor(rand()*CAR_COLORS.length)];
    const car=makeCar(kind,color);root.add(car.g);
    Object.assign(car,{road:r,dir,lane,t,len,kind,color,speed:0,desired:0,brake:false,vis:true,fixT:0,fixX:0,fixZ:0,heading:0,visual:0,stopped:0});
    // 시작 위치
    const p=carPos(car);car.g.position.set(p.x,p.y+.068,p.z);car.visual=p.heading;car.g.rotation.y=p.heading;
    cars.push(car);
  }
  function carPos(car){
    const r=car.road,ux=(r.b[0]-r.a[0])/car.len,uz=(r.b[1]-r.a[1])/car.len;
    const baseX=r.a[0]+ux*car.len*car.t,baseZ=r.a[1]+uz*car.len*car.t;
    const rx=-uz*car.dir,rz=ux*car.dir;
    return {x:baseX+rx*car.lane,z:baseZ+rz*car.lane,y:(r.y0||0)+((r.y1||0)-(r.y0||0))*car.t,heading:Math.atan2(car.dir*ux,car.dir*uz)};
  }
  for(let i=0;i<maxCars;i++)spawnCar(i);
  // 다른 노선 버스
  const routeList=Object.values(routes);
  for(let i=0;i<busCount;i++){
    const route=routeList[i%routeList.length];
    const b=makeAIBus(route);root.add(b.g);
    buses.push({mesh:b,route,s:route.total*((i+.35)/busCount),speed:0,wait:0,dir:1,axis:route.id==='branch'||route.id==='loop'?'ns':'ew'});
  }
  // 자전거
  for(let i=0;i<maxBikes;i++){
    const bikePool=roadPool.filter(r=>r.type!=='highway'&&r.type!=='ramp'&&!r.bridge);
    const r=bikePool[Math.floor(rand()*bikePool.length)]||roadPool[0];
    const dir=rand()<.5?1:-1;
    const bike=makeBike(CAR_COLORS[Math.floor(rand()*CAR_COLORS.length)]);
    root.add(bike.g);
    bikes.push({mesh:bike,road:r,dir,t:.1+rand()*.8,len:Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]),speed:4+rand()*2,pedal:rand()*6,phase:rand()*6});
  }

  /* -------- 신호/정체 도우미 -------- */
  /* 도로에 등록된 교차로 목록(road.xs)에서 앞쪽 신호를 찾는다 — 사선 도로도 동일. */
  function signalsAhead(car,time){
    const xs=car.road.xs||[];
    let best=null;
    for(const it of xs){
      if(!it.L.light||it.L.elevated)continue;
      const d=(it.t-car.t)*car.len*car.dir;
      if(d>-6&&d<80&&(!best||d<best.d)){
        const ux=(car.road.b[0]-car.road.a[0])/car.len,uz=(car.road.b[1]-car.road.a[1])/car.len;
        best={L:it.L,d,phase:signalForDir(it.L,time,ux*car.dir,uz*car.dir)};
      }
    }
    const ux=(car.road.b[0]-car.road.a[0])/car.len*car.dir,uz=(car.road.b[1]-car.road.a[1])/car.len*car.dir;
    const x=car.road.a[0]+(car.road.b[0]-car.road.a[0])*car.t,z=car.road.a[1]+(car.road.b[1]-car.road.a[1])*car.t;
    for(const L of intersections){if(!L.light||L.elevated)continue;const dx=L.x-x,dz=L.z-z,d=dx*ux+dz*uz;if(d<0||d>65||Math.abs(dx*uz-dz*ux)>4||best&&d>=best.d)continue;best={L,d,phase:signalForDir(L,time,ux,uz)};}
    return best;
  }
  /* -------- 매 프레임 -------- */
  let lastSlot='day',cap=maxCars;
  function update(dt,time,slot,congestion,focus){
    lastSlot=slot;
    const fx=focus?focus.x:null,fz=focus?focus.z:null;
    const active=Math.min(cap,Math.round(maxCars*Math.min(1,congestion.cars/1.75)));
    // 차량 그룹(도로·방향·차로)
    const groups=new Map();
    for(const car of cars){
      const near=fx===null||Math.hypot(car.g.position.x-fx,car.g.position.z-fz)<460;
      car.moving=(cars.indexOf(car)<active);
      car.g.visible=car.vis=car.moving&&near;
    }
    for(const car of cars){
      if(!car.moving)continue;
      const k=`${car.road.idx}|${car.dir}|${Math.round(car.lane)}`;
      let arr=groups.get(k);if(!arr)groups.set(k,arr=[]);arr.push(car);
    }
    for(const arr of groups.values())arr.sort((a,b)=>a.dir>0?a.t-b.t:b.t-a.t);
    const speedScale={morning:.8,day:1,school:.9,evening:.72,night:1.12}[slot]||1;
    const spatial=new Map(),cell=20,key=(x,z)=>`${Math.floor(x/cell)},${Math.floor(z/cell)}`;
    for(const c of cars)if(c.moving){const p=carPos(c),k=key(p.x,p.z);if(!spatial.has(k))spatial.set(k,[]);spatial.get(k).push({c,...p});}
    if(focus&&Number.isFinite(focus.heading)){const k=key(focus.x,focus.z);if(!spatial.has(k))spatial.set(k,[]);spatial.get(k).push({c:{L:12,speed:Math.abs(focus.speed||0)},...focus});}
    let sumRatio=0,sumCars=0;
    for(const car of cars){
      if(!car.moving)continue;
      const base={sonata:12.5,grandeur:12.5,taxi:13.5,suv:12,carnival:12,truck:9.5,van:11.5,sedan:12.5,sports:15}[car.kind]||12;
      let target=Math.min(base*speedScale,roadLimit(car.road)/3.6);
      // 교차로 근처 감속
      const r=car.road,ux=(r.b[0]-r.a[0])/car.len,uz=(r.b[1]-r.a[1])/car.len;
      const px=r.a[0]+ux*car.len*car.t,pz=r.a[1]+uz*car.len*car.t;
      // 정체: 도심(x -300..350, z -260..120) 안에서는 차량 밀도가 높을 때 느려진다
      const inCore=px>-320&&px<380&&pz>-280&&pz<160;
      if(inCore)target*=congestion.city;
      // 앞차 거리 유지
      const k=`${car.road.idx}|${car.dir}|${Math.round(car.lane)}`,arr=groups.get(k);
      const idx=arr.indexOf(car);const ahead=arr[idx+1];
      if(ahead){
        const gap=Math.abs(ahead.t-car.t)*car.len-(ahead.L+car.L)/2-1.0;
        if(gap<12)target=Math.min(target,Math.max(0,ahead.speed+ (gap-3)*.9));
        if(gap<2.4)target=0;
      }
      const cp=carPos(car),cx=Math.floor(cp.x/cell),cz=Math.floor(cp.z/cell);
      for(let ix=cx-1;ix<=cx+1;ix++)for(let iz=cz-1;iz<=cz+1;iz++)for(const o of spatial.get(`${ix},${iz}`)||[]){if(o.c===car||Math.abs((o.y||0)-cp.y)>2)continue;const dx=o.x-cp.x,dz=o.z-cp.z,along=(dx*ux+dz*uz)*car.dir,lat=Math.abs(dx*uz-dz*ux);if(along>0&&along<25&&lat<2.5){const gap=along-(car.L+(o.c.L||5))/2-2;target=Math.min(target,Math.max(0,gap*.85));}}
      // 신호
      const sig=signalsAhead(car,time);
      if(sig){
        const stop=sig.d-Math.max(4,(sig.L.radius||0)+3);
        if(sig.phase!=='green'&&stop>=-0.15)target=Math.min(target,Math.max(0,(stop-1.5)*.9));
      }
      // 철도 건널목
      for(const c of CROSSINGS){
        const along=(c.x-px)*(car.dir*ux)+(c.z-pz)*(car.dir*uz);
        const lat=Math.abs((c.x-px)*(-car.dir*uz)+(c.z-pz)*(car.dir*ux));
        if(along>-6&&along<44&&lat<12&&crossingActiveAt(c.z,time))target=Math.min(target,Math.max(0,(along-4)*.8));
      }
      // 가속/감속
      const acc=car.speed<target?2.6:-6.5;
      car.speed+=(target-car.speed)*Math.min(1,dt*(car.speed<target?1.1:2.4));
      car.speed=Math.max(0,Math.min(car.speed,target+Math.max(0,car.speed-target)*.25));if(ahead)car.speed=Math.min(car.speed,Math.max(0,(Math.abs(ahead.t-car.t)*car.len-(ahead.L+car.L)/2-2)/Math.max(dt,.001)));if(sig&&sig.phase!=='green'){const remain=sig.d-Math.max(4,(sig.L.radius||0)+3)-car.L/2;if(remain>=0)car.speed=Math.min(car.speed,remain/Math.max(dt,.001));}
      car.brake=target<car.speed-.4||car.speed<.4;
      sumRatio+=car.speed/Math.max(1,target);sumCars++;
      // 진행
      car.t+=car.dir*car.speed*dt/car.len;
      if(car.t>=1||car.t<=0){advance(car,car.t>=1?'b':'a');}
      const p=carPos(car);
      // 회전 보정(코너에서 차선 이동을 부드럽게)
      if(car.fixT>0){car.fixT-=dt;const f=Math.max(0,car.fixT)/.55;p.x+=car.fixX*f;p.z+=car.fixZ*f;}
      car.g.position.set(p.x,p.y+.068,p.z);
      const dh=Math.atan2(Math.sin(p.heading-car.visual),Math.cos(p.heading-car.visual));
      car.visual+=dh*Math.min(1,dt*7);car.g.rotation.y=car.visual;
      car.steerVis=(car.steerVis||0)+((Math.max(-.5,Math.min(.5,dh*3.5)))-(car.steerVis||0))*Math.min(1,dt*6);
      if(car.vis){
        // 2단 바퀴: spin은 로컬 X축 구름(v·dt/r, 후진은 자동 반대), 앞바퀴 steer만 Y축 조향
        for(const w of car.wheels){w.spin.rotation.x+=car.speed*dt/w.r;if(w.front)w.steer.rotation.y=car.steerVis;}
        const night=slot==='night'||slot==='evening';
        if(car.frontMat)car.frontMat.emissiveIntensity=night?1.5:.32;
        if(car.tailMat)car.tailMat.emissiveIntensity=car.brake?1.7:(night?1.2:.45);

      }
    }
    /* -------- AI 버스 -------- */
    for(const b of buses){
      const route=b.route;
      if(b.s>=route.total-.01){b.speed=0;b.wait=0;b.s=0;}
      const p=routePoint(route,b.s);
      // 정류장 정차
      let targetSpeed=b.wait>0?0:Math.min(roadLimit(nearestRoad(p.x,p.z))/3.6,9.5*(slot==='night'?1.1:1)*congestion.city);
      const nextStop=route.stops.find(s=>s.at>b.s+.4&&s.at-b.s<26);
      if(nextStop&&b.wait<=0&&nextStop.at-b.s<6){b.wait=5.5;b.s=nextStop.at;}
      if(b.wait>0){b.wait-=dt;targetSpeed=0;}
      const ux=Math.sin(p.heading),uz=Math.cos(p.heading);for(const L of intersections){if(!L.light||L.elevated)continue;const dx=L.x-p.x,dz=L.z-p.z,d=dx*ux+dz*uz;if(d<0||d>65||Math.abs(dx*uz-dz*ux)>5)continue;if(signalForDir(L,time,ux,uz)!=='green'){const gap=d-(L.radius||L.maxW/2)-5;if(gap>=-2)targetSpeed=Math.min(targetSpeed,Math.max(0,gap*.9));}}
      for(const c of cars){if(!c.moving)continue;const q=carPos(c),dx=q.x-p.x,dz=q.z-p.z,d=dx*ux+dz*uz;if(d>0&&d<24&&Math.abs(dx*uz-dz*ux)<2.8)targetSpeed=Math.min(targetSpeed,Math.max(0,(d-9)*.85));}
      for(const c of CROSSINGS){const dx=c.x-p.x,dz=c.z-p.z,d=dx*ux+dz*uz;if(d>0&&d<45&&Math.abs(dx*uz-dz*ux)<12&&crossingActiveAt(c.z,time))targetSpeed=Math.min(targetSpeed,Math.max(0,(d-8)*.8));}
      b.speed=Math.min(targetSpeed,b.speed+dt*2);b.s=Math.min(route.total,b.s+b.speed*dt);
      const bnear=fx===null||Math.hypot(p.x-fx,p.z-fz)<520;
      b.mesh.g.visible=bnear;
      if(bnear){
        const prev=b.visual??p.heading,dh=Math.atan2(Math.sin(p.heading-prev),Math.cos(p.heading-prev));
        b.visual=p.heading;
        b.steerVis=(b.steerVis||0)+((Math.max(-.4,Math.min(.4,dh*2.5)))-(b.steerVis||0))*Math.min(1,dt*5);
        b.mesh.g.position.set(p.x,groundHeight(p.x,p.z,b.mesh.g.position.y)+.082,p.z);b.mesh.g.rotation.y=p.heading;
        for(const w of b.mesh.wheels){w.spin.rotation.x+=b.speed*dt/w.r;if(w.front)w.steer.rotation.y=b.steerVis;}
      }
    }
    /* -------- 자전거 -------- */
    for(const bk of bikes){
      const br=bk.road,bux=(br.b[0]-br.a[0])/bk.len,buz=(br.b[1]-br.a[1])/bk.len;const bs=signalsAhead({road:br,t:bk.t,len:bk.len,dir:bk.dir},time);const v=bs&&bs.phase!=='green'&&bs.d<Math.max(6,(bs.L.radius||0)+4)&&bs.d>=0?0:bk.speed;bk.t+=bk.dir*v*dt/bk.len;
      if(bk.t>1||bk.t<0){bk.dir*=-1;bk.t=Math.min(.99,Math.max(.01,bk.t));}
      const r=bk.road,ux=(r.b[0]-r.a[0])/bk.len,uz=(r.b[1]-r.a[1])/bk.len;
      const bx=r.a[0]+ux*bk.len*bk.t, bz=r.a[1]+uz*bk.len*bk.t;
      const off=(r.w/2-.9)*bk.dir;
      bk.mesh.g.position.set(bx-uz*off,.26,bz+ux*off);
      bk.mesh.g.rotation.y=Math.atan2(bk.dir*ux,bk.dir*uz);
      bk.phase+=dt*7*bk.speed/5;
      for(const w of bk.mesh.wheels)w.rotation.x+=bk.speed*dt/.32;
    }
    return {congestion:sumCars?Math.max(0,Math.min(1.4,sumRatio/sumCars)):1,cars:cars.filter(c=>c.vis).length};
  }
  function advance(car,endKey){
    const r=car.road;
    const p=endKey==='b'?r.b:r.a;
    const list=nodes.get(keyOf(...p))||[];
    const fwd={x:(r.b[0]-r.a[0])/car.len*car.dir,z:(r.b[1]-r.a[1])/car.len*car.dir};
    let best=null,bestDot=-2;
    for(const n of list){
      if(n.road===r)continue;
      if(Math.abs((endKey==='b'?r.y1:r.y0)-(n.end==='a'?n.road.y0:n.road.y1))>1.5)continue;
      if((r.type==='highway')!==(n.road.type==='highway')&&r.type!=='ramp'&&n.road.type!=='ramp')continue;
      const nr=n.road,nl=Math.hypot(nr.b[0]-nr.a[0],nr.b[1]-nr.a[1]);
      const nux=(nr.b[0]-nr.a[0])/nl,nuz=(nr.b[1]-nr.a[1])/nl;
      const dir=n.end==='a'?1:-1;
      const dot=nux*dir*fwd.x+nuz*dir*fwd.z;
      if(dot>bestDot){bestDot=dot;best={road:nr,end:n.end,dir,len:nl};}
    }
    if(!best||bestDot<-.5){car.t=endKey==='b'?.999:.001;car.speed=0;return;}
    // 새 차선으로 이동
    const old=carPos(car);
    car.road=best.road;car.dir=best.dir;car.len=best.len;
    const lanes=laneOffsets(best.road);car.lane=lanes.reduce((a,b)=>Math.abs(a-car.lane)<Math.abs(b-car.lane)?a:b);
    car.t=best.end==='a'?0.001:.999;
    const np=carPos(car);
    car.fixX=old.x-np.x;car.fixZ=old.z-np.z;car.fixT=.55;
    car.speed=Math.min(car.speed,7);
  }
  function routePoint(route,s){
    const seg=route.segs.find(v=>s<=v.start+v.len)||route.segs[route.segs.length-1];
    const t=Math.min(1,Math.max(0,(s-seg.start)/seg.len));
    const dx=(seg.b[0]-seg.a[0])/seg.len,dz=(seg.b[1]-seg.a[1])/seg.len;
    const x=seg.a[0]+dx*seg.len*t,z=seg.a[1]+dz*seg.len*t,r=nearestRoad(x,z),off=Math.max(1.2,r.w/2-(r.type==='highway'?2:0)-laneWidth(r)/2);
    const st=route.stops.find(p=>Math.abs(p.at-s)<.5);if(st)return {x:st.x,z:st.z,heading:Math.atan2(st.dx,st.dz)};
    return {x:x-dz*off,z:z+dx*off,heading:Math.atan2(dx,dz)};
  }

  function status(){
    let moving=0,total=0;
    for(const c of cars){if(!c.vis)continue;total++;if(c.speed>2)moving++;}
    const ratio=total?moving/total:0;
    return ratio>.72?'원활':ratio>.45?'서행':'정체';
  }
  function setCap(n){cap=Math.max(4,Math.min(maxCars,n|0));}
  return {root,cars,buses,bikes,update,status,nodes,setCap,get cap(){return cap;}};
}

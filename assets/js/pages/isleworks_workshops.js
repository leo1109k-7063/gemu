
(()=>{
'use strict';
const $=id=>document.getElementById(id), canvas=$('view'),gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance'});
if(!gl){$('error').style.display='grid';return;}
const isTouch=matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>1;document.body.classList.toggle('touch',isTouch);
if(isTouch)$('intro').textContent='왼쪽 조이스틱으로 이동하고, 화면을 밀어 둘러보세요. 파괴 버튼을 길게 눌러 채굴하고, 설치 버튼으로 장치·주민과 상호작용하세요. 가방의 지도와 회로 안내를 확인하세요.';
const W=80,H=36,C=16,CS=16,SEA=7,TAU=Math.PI*2;
const EXP=window.__ISLE_CATALOG__;
if(!EXP){$('error').style.display='grid';return}
const EXTRA_BLOCKS=new Map(EXP.blocks.map(b=>[b.id,b])), EXTRA_ITEMS=new Map(EXP.items.map(b=>[b.id,b]));
const isNewDoor=t=>t>=200&&t<=231;
const isManualDoor=t=>t===26||t===27||t>=200&&t<=215;
const isMotorDoor=t=>t===40||t===41||t>=216&&t<=231;
const isDoor=t=>isManualDoor(t)||isMotorDoor(t);
const isBlock=t=>Number.isInteger(t)&&(t>=1&&t<=57||isNewDoor(t)||EXTRA_BLOCKS.has(t));
const isWorldBlock=t=>t===0||isBlock(t);
const isPlaceable=t=>isBlock(t)&&!isNewDoor(t)&&![20,21,27,29,41,43,53].includes(t);
const isItem=t=>Number.isInteger(t)&&(isBlock(t)&&!isNewDoor(t)||t>=101&&t<=124||EXTRA_ITEMS.has(t)||t===955);
// 멀티 전용 — 게이트(assets/js/pages/isleworks-multi.js)가 연결한 NET 이 없으면 시작하지 않는다.
const NET=window.__ISLE_NET__;
if(!NET||typeof NET.save!=='function'){$('error').style.display='grid';return;}
const IS_DEV=NET.isDeveloper===true;
let seed=NET.world&&Number.isFinite(NET.world.seed)?NET.world.seed:20261229, edits={}, vox=new Uint16Array(W*W*H),chunks=new Map(),dirty=new Set(),started=false,running=false,fly=false,audioOn=false,audioCtx=null,selected=0,changed=0,booting=true;
let player={x:40.5,y:16,z:49.5,yaw:0,pitch:-.11,vy:0,ground:false},last=0,rendered=0,saveTimer=0,hit=null,toastTimer,remoteLabels=null;
const clamp=(a,l,h)=>Math.min(h,Math.max(l,a)), mix=(a,b,t)=>a+(b-a)*t, lerp=mix;
// ===== 마크식 렌더 거리(청크 단위) · 기기별 자동 기본값 · localStorage 유지 =====
const RD_KEY='isleworks_render_dist_v1',RD_MIN=1,RD_MAX=5;
function rdAutoDefault(){const narrow=(typeof innerWidth==='number'&&innerWidth<720)||isTouch;return narrow?2:3}
let renderDistance=rdAutoDefault();try{if(typeof localStorage!=='undefined'){const v=parseInt(localStorage.getItem(RD_KEY)||'',10);if(Number.isFinite(v))renderDistance=clamp(v,RD_MIN,RD_MAX)}}catch(_){}
function rdMeters(){return renderDistance*CS}
function rdFogK(){const D=Math.max(20,rdMeters()+6);return 2.7/(D*D)}
function rdFar(){return clamp(rdMeters()*1.35+26,48,260)}
function chunkNearestDist(cx,cz){const x0=cx*CS,x1=x0+CS,z0=cz*CS,z1=z0+CS;const dx=player.x<x0?x0-player.x:player.x>x1?player.x-x1:0;const dz=player.z<z0?z0-player.z:player.z>z1?player.z-z1:0;return Math.hypot(dx,dz)}
let rdVisibleChunks=0,rdTotalChunks=0;
function rdLabel(){return renderDistance+' 청크 · 약 '+rdMeters()+' m'}
const index=(x,y,z)=>x+W*(z+W*y);function inb(x,y,z){return x>=0&&z>=0&&y>=0&&x<W&&z<W&&y<H;}function get(x,y,z){return inb(x,y,z)?vox[index(x,y,z)]:0}function raw(x,y,z,t){if(inb(x,y,z))vox[index(x,y,z)]=t}function solid(t){if(isNewDoor(t))return (t%2)===0;if(EXTRA_BLOCKS.has(t))return !['plant','mat'].includes(EXTRA_BLOCKS.get(t).shape);return t!==0&&![11,20,21,27,28,29,31,32,33,34,35,36,37,38,41,45,46,47,49,50,51,53].includes(t)}
function hash(x,z,s=seed){let h=Math.imul(x|0,0x85ebca6b)^Math.imul(z|0,0xc2b2ae35)^s;h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);return ((h^(h>>>16))>>>0)/4294967296}
function noise(x,z,s){const a=Math.floor(x),b=Math.floor(z);let u=x-a,v=z-b;u=u*u*(3-2*u);v=v*v*(3-2*v);return mix(mix(hash(a,b,s),hash(a+1,b,s),u),mix(hash(a,b+1,s),hash(a+1,b+1,s),u),v)}
function height(x,z){const d=Math.hypot((x-W*.5)/39,(z-W*.5)/37),n=noise(x/18,z/18,seed),m=noise(x/7,z/7,seed^0x5c73),r=noise(x/3,z/3,seed^813);return clamp(Math.floor(16 + (n-.5)*12+(m-.5)*5+(r-.5)*1.7-d*d*13),3,25)}
const names=['','초지','붉은 흙','현무암','모래','줄무늬 목재','청록 잎','크림 벽돌','자주빛 타일','유광 수정','해변 자갈','바닷물','황금 잎'];
const palette=[1,2,3,4,5,6,7,8,9]; 
// The atlas is generated locally: each cell is an original procedural material.
const tiles=[
 [99,164,104], [122,100,68], [153,100,72], [120,131,140], [217,194,143], [149,109,67], [190,149,88], [62,131,111], [218,207,177], [147,104,145], [92,190,195], [151,148,135], [58,137,174], [187,167,73], [119,125,119], [71,112,128], [190,151,104], [117,85,57], [87,92,97], [238,188,80], [112,68,47], [79,168,99], [207,174,58], [113,189,197], [163,112,62], [95,92,91], [153,92,105], [127,91,57], [127,91,57], [104,73,56], [228,163,70], [221,209,139], [220,191,145], [154,122,95], [74,62,102], [246,181,85], [93,72,118],
 [85,134,136],[132,111,76],[166,145,99],[100,122,126],[126,90,125],[82,122,112],[92,137,125],[120,111,149],[95,110,105],[112,145,145],[112,145,145],[147,134,100],[158,142,105],[114,132,137],[88,143,155],[148,109,138],[91,118,139],[74,126,147],[173,138,76],[145,104,69],[159,123,75],[149,110,69],[149,110,69],[132,118,89],[83,142,115],[121,160,116],[113,142,151],[90,230,198],[70,102,104],[181,125,75]
];
const BASE_TILES=tiles.length, ACOLS=64;
for(const b of EXP.blocks){b.tile=tiles.length;tiles.push(b.color)}
// 늑대 목줄 4색(붉음·금빛·푸른·초록)·하트용 원색 타일(아틀라스 끝에 추가)
const WOLF_TILE_BASE=tiles.length;tiles.push([202,46,40],[228,170,48],[48,112,206],[60,150,84],[124,126,132],[70,72,82],[178,172,158]); // 0..3 목줄4색, 4..6 늑대 털(회색·짙은·밝은)
const TS=30, AROWS=Math.ceil(tiles.length/ACOLS), atlas=document.createElement('canvas');atlas.width=TS*ACOLS;atlas.height=TS*AROWS;const actx=atlas.getContext('2d'),img=actx.createImageData(atlas.width,atlas.height);
function tileUV(t){const xx=t%ACOLS*TS,yy=Math.floor(t/ACOLS)*TS,u0=(xx+.35)/atlas.width,u1=(xx+TS-.35)/atlas.width,v0=(yy+.35)/atlas.height,v1=(yy+TS-.35)/atlas.height;return [[u0,v1],[u1,v1],[u1,v0],[u0,v0]]}
function extraColor(t,x,y){const b=EXP.blocks[t-BASE_TILES],p=b.pattern;let q=(hash(x+t*31,y+7,654321)-.5)*15;
 if(p==='brick'||p==='plank')q+=(y%8===0||((x+(Math.floor(y/8)%2)*8)%16===0))?-36:5;
 if(p==='grain')q+=Math.sin(x*1.6+Math.sin(y*.3))*14;
 if(p==='stone')q+=(hash(x>>2,y>>2,t)>.6?12:-9);
 if(p==='tile'||p==='metal')q+=(x<2||x>27||y<2||y>27)?-30:Math.sin((x+y)*.2)*8;
 if(p==='mosaic')q+=(x%6===0||y%6===0)?-35:hash(x>>2,y>>2,t)*32-15;
 if(p==='fabric')q+=(x%3===0||y%3===0)?-13:9;
 if(p==='grid')q+=(x%8===0||y%8===0)?-28:8;
 if(p==='glass')q+=(x<2||x>27||y<2||y>27)?-35:12;
 if(p==='leaf')q+=Math.sin(x*.8+y*.65)*20;
 return b.color.map(v=>clamp(Math.round(v+q),0,255))}

function colorFor(t,x,y){if(t>=WOLF_TILE_BASE)return tiles[t].map(v=>clamp(Math.round(v+(hash(x,y,t)-.5)*16),0,255));if(t>=BASE_TILES)return extraColor(t,x,y);const b=tiles[t];let n=(hash(x+t*31,y+7,654321)-.5)*16, shade=(hash(x>>2,y>>2,t*197)-.5)*10;let col=b.slice();if(t===1&&y<8+Math.floor(hash(x,2,22)*5)){col=[94,155,99]}if(t===3){const v=y+Math.floor(Math.sin(x*.45)*3);if(v%11===0||v%11===1)shade-=15}if(t===5){shade+=(Math.sin(x*1.7+Math.sin(y*.24))*.5+.5)*19-9;if(x%11===0)shade-=17}if(t===6){let r=Math.hypot(x-15.5,y-15.5);shade+=Math.sin(r*1.6)*19}if(t===7||t===13){shade+=(hash(x>>2,y>>2,t)>.64?18:-4);if(hash(x,y,t+1)>.92)shade+=13}if(t===8){let row=Math.floor(y/8),xx=(x+(row%2)*8)%16;if(y%8===0||xx===0){col=[159,153,137];n*=.5}}if(t===9){if(x===0||y===0||x===31||y===31)shade-=25;else if(x===1||y===1)shade+=23}if(t===10){shade+=Math.sin((x+y)*.23)*24;if(x-y>=-1&&x-y<=0)shade+=35;}if(t===11){shade+=(hash(x>>1,y>>1,11)-.5)*26}if(t===12){n*=.35;shade=Math.sin(y*.7+Math.sin(x*.26))*5;}
if(t===14||t===15||t===25){let v=hash(x>>2,y>>2,t*51);if(v>.64)col=t===14?[205,127,79]:t===15?[87,211,203]:[44,44,48];else col=[112,122,128]}if(t===16){if(y%8===0)shade-=28;if((x+(Math.floor(y/8)%2)*12)%24===0)shade-=25}if(t===17||t===18||t===24){if(x<3||x>28||y<3||y>28)shade-=26;if(t===18&&x>9&&x<23&&y>12&&y<24)col=[35,38,39];if(t===24&&y>13&&y<18)shade-=28}if(t===19||t===30||t===31){if(x<3||x>28||y<3||y>28)shade-=45;else col=t===31?[230,238,151]:[248,196,75]}if(t===20&&x%7<3)shade-=24;if(t===21||t===22){if(x%7<3||y%9<2)shade-=28}if(t===23){if(x===0||y===0||x===31||y===31)shade+=60;else shade+=(x-y<4&&x-y>0?55:-9)}if([27,28].includes(t)&&x%8===0)shade-=30;if(t===29&&x>11&&x<21&&y>9&&y<23)col=[60,62,64];if(t>=37&&t<=63){if(x<2||y<2||x>29||y>29)shade-=28;if(x===4||x===27||y===4||y===27)shade+=10;if(t>=40&&t<=44&&x>9&&x<23&&y>9&&y<23)shade+=15;if(t===45||t===50||t===63){if(x%8===0||y%8===0)shade-=14}}if(t===64){col=[79,224,192];shade+=(Math.sin(x*.8)+Math.sin(y*.8))*5}if(t===65)col=[62,94,94];if(t===66){shade+=(x%7===0?14:-4)}return col.map(v=>clamp(Math.round(v+n+shade),0,255))}
for(let t=0;t<tiles.length;t++)for(let y=0;y<TS;y++)for(let x=0;x<TS;x++){const rgb=colorFor(t,x,y),i=(((Math.floor(t/ACOLS)*TS+y)*atlas.width+(t%ACOLS)*TS+x)*4);img.data.set([...rgb,255],i)}
actx.putImageData(img,0,0);const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
function faceTile(t,f){if(EXTRA_BLOCKS.has(t))return EXTRA_BLOCKS.get(t).tile;if(isNewDoor(t))return isMotorDoor(t)?46:27;switch(t){case 1:return f===2?0:f===3?2:1;case 2:return 2;case 3:return 3;case 4:return 4;case 5:return f===2||f===3?6:5;case 6:return 7;case 7:return 8;case 8:return 9;case 9:return 10;case 10:return 11;case 11:return 12;case 12:return 13;default:return t>=13&&t<=30?t+1:t>=31&&t<=57?t+6:3}}
function icon(t){const c=document.createElement('canvas');c.width=c.height=64;c.className='tileicon';const a=c.getContext('2d');a.imageSmoothingEnabled=false;function side(tile,xx,yy,ux,uy,vx,vy,dark){a.save();a.setTransform(ux/TS,uy/TS,vx/TS,vy/TS,xx,yy);a.drawImage(atlas,tile%ACOLS*TS,Math.floor(tile/ACOLS)*TS,TS,TS,0,0,TS,TS);a.fillStyle='rgba(15,25,30,'+dark+')';a.fillRect(0,0,TS,TS);a.restore();}side(faceTile(t,0),32,28,24,-13,0,25,.24);side(faceTile(t,4),8,15,24,13,0,25,.12);side(faceTile(t,2),8,15,24,-13,24,13,0);return c}
for(let i=0;i<9;i++){const b=document.createElement('button');b.className='slot';b.addEventListener('pointerdown',e=>{e.stopPropagation();select(i)});$('bar').append(b)}
function select(i){selected=(i+9)%9;refreshBar();if(inventoryOpen){syncInvSlots();renderInventory()}}
function shader(type,src){let sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh}
function program(v,f){let p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
const sky=program(`attribute vec2 p;varying vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}`,`
precision mediump float;varying vec2 q;uniform vec3 fw,rt,up;uniform vec2 scale;uniform float time,day;
float hash(vec2 p){return fract(sin(dot(p,vec2(131.7,247.9)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
void main(){vec3 d=normalize(fw+q.x*scale.x*rt+q.y*scale.y*up);vec3 c=mix(vec3(.77,.85,.81),vec3(.31,.63,.76),smoothstep(-.06,.78,d.y));vec3 s=normalize(vec3(-.58,.59,-.54));float z=max(0.,dot(d,s));c+=vec3(.25,.20,.10)*pow(z,15.);c=mix(c,vec3(1.,.95,.75),smoothstep(.9976,.9992,z));if(d.y>.045){vec2 u=d.xz/(d.y+.15)*2.1+vec2(time*.009,0.);float f=n(u)*.54+n(u*2.03)*.27+n(u*4.13)*.13+n(u*8.2)*.06;float cloud=smoothstep(.49,.69,f)*smoothstep(.04,.19,d.y);c=mix(c,vec3(.95,.965,.92),cloud*.8);}vec3 night=mix(vec3(.10,.15,.22),vec3(.018,.032,.080),smoothstep(-.05,.7,d.y));vec2 starUV=vec2(atan(d.z,d.x),asin(clamp(d.y,-1.,1.)))*95.;float st=hash(floor(starUV));float spark=st>.988?1.-smoothstep(.035,.18,length(fract(starUV)-.5)):0.;night+=spark*.70*step(.03,d.y);float moon=smoothstep(.9978,.9993,max(0.,dot(d,normalize(vec3(.45,.65,.52)))));night=mix(night,vec3(.83,.89,.87),moon);c=mix(night,c,clamp((day-.2)*1.2,0.,1.));gl_FragColor=vec4(c,1.);}
`);
const world=program(`attribute vec3 p;attribute vec2 uv;attribute float light;attribute float water;uniform mat4 vp;uniform vec3 eye;varying vec2 vuv;varying float vl,vw,dist;varying vec3 pos;void main(){gl_Position=vp*vec4(p,1.);pos=p;vuv=uv;vl=light;vw=water;dist=length(p-eye);}`,`
precision mediump float;uniform sampler2D tex;uniform float time,day,fogK;uniform vec3 lamps[6];varying vec2 vuv;varying float vl,vw,dist;varying vec3 pos;
void main(){vec3 c=texture2D(tex,vuv).rgb*vl;if(vw>2.5){vec2 cell=vec2(fract(vuv.x*${ACOLS}.),fract(vuv.y*${AROWS}.));if(cell.x>.09&&cell.x<.91&&cell.y>.09&&cell.y<.91&&abs(cell.x-cell.y)>.045)discard;}if(vw>.5&&vw<1.5){float w=sin(pos.x*1.4+pos.z*.8+time*1.4)+sin(pos.z*2.2-pos.x*.54-time*.8);c+=vec3(.04,.065,.06)*w;c=mix(c,vec3(.43,.72,.75),.23);}float l=0.;for(int i=0;i<6;i++){float d=length(pos-lamps[i]);l=max(l,max(0.,1.-d/8.));}vec3 base=c;c*=max(day,.15);c+=base*l*.92*vec3(1.,.73,.39);if(vw>1.5&&vw<2.5)c=mix(c,base,max(l,.85));c+=vec3(.012,.010,.018);float fog=1.-exp(-dist*dist*fogK);c=mix(c,mix(vec3(.055,.085,.14),vec3(.73,.83,.81),clamp((day-.2)*1.2,0.,1.)),fog*.93);gl_FragColor=vec4(c,1.);}
`);
const line=program(`attribute vec3 p;uniform mat4 vp;void main(){gl_Position=vp*vec4(p,1.);}`,`precision mediump float;void main(){gl_FragColor=vec4(.99,.97,.70,1.);}`);
const loc=(p,s)=>gl.getAttribLocation(p,s),uni=(p,s)=>gl.getUniformLocation(p,s);const ws={p:loc(world,'p'),uv:loc(world,'uv'),light:loc(world,'light'),water:loc(world,'water'),vp:uni(world,'vp'),eye:uni(world,'eye'),time:uni(world,'time'),day:uni(world,'day'),fogK:uni(world,'fogK'),lamps:uni(world,'lamps[0]'),tex:uni(world,'tex')},ss={p:loc(sky,'p'),fw:uni(sky,'fw'),rt:uni(sky,'rt'),up:uni(sky,'up'),scale:uni(sky,'scale'),time:uni(sky,'time'),day:uni(sky,'day')},ls={p:loc(line,'p'),vp:uni(line,'vp')};
const oceanbuf=gl.createBuffer();const oceanData=[];function oceanRect(x0,z0,x1,z1){for(const [x,z] of [[x0,z1],[x1,z1],[x1,z0],[x0,z1],[x1,z0],[x0,z0]])oceanData.push(x,SEA+.82,z,(12*TS+16)/atlas.width,(TS*.5)/atlas.height,1,1)}oceanRect(-150,-150,W+150,0);oceanRect(-150,W,W+150,W+150);oceanRect(-150,0,0,W);oceanRect(W,0,W+150,W);gl.bindBuffer(gl.ARRAY_BUFFER,oceanbuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(oceanData),gl.STATIC_DRAW);const skybuf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,skybuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const linebuf=gl.createBuffer();
const faces=[
 {n:[1,0,0],v:[[1,0,1],[1,0,0],[1,1,0],[1,1,1]],l:.82},
 {n:[-1,0,0],v:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]],l:.92},
 {n:[0,1,0],v:[[0,1,1],[1,1,1],[1,1,0],[0,1,0]],l:1.09},
 {n:[0,-1,0],v:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],l:.61},
 {n:[0,0,1],v:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]],l:.77},
 {n:[0,0,-1],v:[[1,0,0],[0,0,0],[0,1,0],[1,1,0]],l:.98}
];
// Frontier survival systems — all assets and logic are generated inside this file.
const ITEMS={
  13:'동광석',14:'별수정 광맥',15:'판재',16:'제작대',17:'제련로',18:'온기등',19:'경작지',20:'새싹',21:'황금뿌리 작물',22:'빛유리',23:'보급 상자',24:'탄소 광석',25:'휴식 자리',26:'닫힌 문',27:'열린 문',28:'연결 신호기',29:'작동 신호기',30:'항로 표지',31:'구리 전선',32:'펄스 버튼',33:'감지판',34:'지연기',35:'NOT 반전기',36:'AND 논리기',37:'OR 논리기',38:'XOR 논리기',39:'펄스 램프',40:'모터 문',41:'열린 모터 문',42:'밀기 피스톤',43:'피스톤 헤드',44:'자동 설치기',45:'햇빛 감지기',46:'펄스 타이머',47:'변화 감지기',48:'물 밸브',49:'청동 종',50:'안내판',51:'사다리',52:'해치',53:'열린 해치',54:'공방 안내책',55:'자동 수확기',56:'점착 피스톤',57:'자동 운반기',
  101:'석재 채굴망치',102:'동합금 채굴망치',103:'별수정 채굴망치',104:'돌날 도끼',105:'동합금 도끼',106:'작업 삽',107:'정원 갈퀴',108:'방어구',109:'동합금 검',110:'별빛 검',111:'동합금 주괴',112:'탄소 연료',113:'별수정 조각',114:'황금뿌리 씨앗',115:'황금뿌리',116:'해안 열매',117:'정령 고기',118:'구운 고기',119:'나무 손잡이',120:'돌조각',121:'장비 수리 키트',122:'빈 물통',123:'물 담긴 물통',124:'해안 코인'
};
const itemLabel=id=>isNewDoor(+id)?(isMotorDoor(+id)?'모터 문':'회전 문')+(+id%2?' · 열림':' · 닫힘'):names[id]||ITEMS[id]||'빈 칸';
const toolMeta={101:{type:'pick',speed:2.3,max:85},102:{type:'pick',speed:3.8,max:180},103:{type:'pick',speed:5.7,max:350},104:{type:'axe',speed:2.6,max:100},105:{type:'axe',speed:4.4,max:220},106:{type:'shovel',speed:3.5,max:140},107:{type:'hoe',speed:1.2,max:160},109:{type:'sword',speed:1,max:180,damage:5},110:{type:'sword',speed:1,max:350,damage:8}};
const foodValues={115:4,116:3,117:2,118:8};
const itemGlyph={101:'⛏',102:'⛏',103:'⛏',104:'🪓',105:'🪓',106:'⚒',107:'⚒',108:'◈',109:'⚔',110:'⚔',111:'▰',112:'◆',113:'✦',114:'🌱',115:'🥕',116:'🫐',117:'🍖',118:'🍗',119:'╱',120:'◆',121:'✚',122:'▣',123:'💧',124:'◉'};
let fluidQueue=[],fluidLevel={},fluidTimer=0;let mode='survival',bag={},dur={},barSurv=[101,104,2,5,116,114,15,18,109],barCreative=[1,2,3,4,5,6,7,8,9],hp=20,hunger=20,air=10,clock=90,weather='clear',weatherTimer=95,playSeconds=0,foodTimer=0,healTimer=0,mobTimer=0,autoTimer=0,miningHeld=false,mineKey='',mineProgress=0,attackCD=0,damageCD=0,drownCD=0,inventoryOpen=false,inventoryTab='items',storage={},farm={},home=null,armor=false,goals={},mobs=[],lamps=new Set(),groundCache=new Uint8Array(W*W),lampPoints=new Float32Array(18),questDone=false;
let invMain=Array(27).fill(null),invHot=Array(9).fill(null),invOverflow=[],cursor=null,craftGrid=Array(9).fill(null),mcBench=false,mcKiln=false,mcBookOpen=!isTouch,mcPicked=null,mcSel=null,mcDrag=null,mcPointer={x:0,y:0},mcHover=null,mcLastTap={key:'',t:0,wasEmpty:false},mcLastRes={t:0},chestSlots=Array(27).fill(null),chestKey=null,chestLoaded=false;
const recipes=[
 [15,4,{5:1},'hand'],[119,4,{15:2},'hand'],[16,1,{15:6},'hand'],[101,1,{3:3,119:2},'bench'],[104,1,{3:3,119:2},'bench'],[106,1,{3:2,119:2},'bench'],[107,1,{3:2,119:2},'bench'],[17,1,{3:8},'bench'],[111,1,{13:1,112:1},'kiln'],[112,3,{5:2},'kiln'],[102,1,{111:3,119:2},'bench'],[105,1,{111:3,119:2},'bench'],[103,1,{113:3,111:2,119:1},'bench'],[109,1,{111:2,119:1},'bench'],[110,1,{113:2,111:2,119:1},'bench'],[108,1,{111:6},'bench'],[18,3,{112:1,119:1},'hand'],[7,4,{3:4},'bench'],[8,4,{3:3,113:1},'bench'],[9,2,{113:1,22:1},'bench'],[22,2,{4:2,112:1},'kiln'],[23,1,{15:8},'bench'],[25,1,{15:3,6:4},'bench'],[26,1,{15:5},'bench'],[28,1,{111:1,119:1,113:1},'bench'],[30,1,{113:5,111:4,18:2,22:2},'bench'],[118,1,{117:1,112:1},'kiln'],[121,1,{111:1,15:2},'bench'],[122,1,{111:3},'bench'],[31,12,{111:2,113:1},'bench'],[32,2,{15:1,31:1},'hand'],[33,2,{15:2,31:1},'hand'],[34,2,{31:3,3:2,113:1},'bench'],[35,2,{31:2,113:1,15:1},'bench'],[36,1,{31:3,113:1,7:1},'bench'],[37,1,{31:3,113:1,7:1},'bench'],[38,1,{31:4,113:2,7:1},'bench'],[39,2,{18:2,31:2,22:1},'bench'],[40,1,{111:3,15:4,31:1},'bench'],[42,1,{111:2,15:3,3:3,31:2},'bench'],[56,1,{42:1,6:4,113:1},'bench'],[44,1,{23:1,111:2,31:2},'bench'],[45,1,{22:2,31:2,113:1},'bench'],[46,1,{34:1,31:2,111:1},'bench'],[47,1,{31:2,22:1,113:1},'bench'],[48,1,{122:1,31:2,111:1},'bench'],[49,1,{111:3,15:2},'bench'],[50,3,{15:3,119:1},'hand'],[51,4,{119:5},'hand'],[52,2,{15:4},'hand'],[54,1,{15:2,6:2},'hand'],[55,1,{107:1,23:1,31:2},'bench'],[57,1,{23:1,111:2,31:2},'bench']
];
for(const b of EXP.blocks)ITEMS[b.id]=b.name;
for(const b of EXP.items){ITEMS[b.id]=b.name;itemGlyph[b.id]=b.glyph;if(b.tool)toolMeta[b.id]=b.tool;if(b.food)foodValues[b.id]=b.food}
// 뼈(955): 카탈로그 410종·서버 아이템 화이트리스트 밖의 클라이언트 아이템. 가방에는 955로 존재하고 저장 시 workshop.meta 예약 슬롯(230399)에 수량을 보존한다.
const BONE_ID=955;ITEMS[955]='뼈';itemGlyph[955]='🦴';
recipes.push([120,4,{3:1},'hand'],...EXP.recipes);
const inventoryCategories=['전체','건축','장식','정원','공방','재료','식재료','음식','장비','도구'];
let invQuery='',invCategory='전체';
const itemCategory=id=>EXTRA_BLOCKS.get(id)?.category||EXTRA_ITEMS.get(id)?.category||(toolMeta[id]||id===108?'장비':foodValues[id]?'음식':id>=101?'재료':id>=28?'공방':'건축');
function matchesInventory(id){return (invCategory==='전체'||itemCategory(id)===invCategory)&&(!invQuery||itemLabel(id).toLowerCase().includes(invQuery.toLowerCase()))}
function bagCount(id){return bag[id]||0}
const MC_STACK=64,mcLimit=id=>(toolMeta[id]||id===108||(EXTRA_ITEMS.get(id)&&EXTRA_ITEMS.get(id).armor))?1:MC_STACK;
function mcGet(i){return i<27?invMain[i]:i<36?invHot[i-27]:(invOverflow[i-36]||null)}
function mcSetSlot(i,v){if(i<27)invMain[i]=v||null;else if(i<36)invHot[i-27]=v||null;else invOverflow[i-36]=v||null;if(invOverflow.length){while(invOverflow.length&&!invOverflow[invOverflow.length-1])invOverflow.pop()}}
function mcBagLen(){return 36+invOverflow.length}
function mcOrder(){const o=[];for(let i=27;i<36;i++)o.push(i);for(let i=0;i<27;i++)o.push(i);for(let i=36;i<mcBagLen();i++)o.push(i);return o}
function mcSlotTotal(id){id=+id;let n=0;for(let i=0;i<36;i++){const s=mcGet(i);if(s&&s.id===id)n+=s.n}for(const s of invOverflow)if(s&&s.id===id)n+=s.n;return n}
function mcAddToBag(id,n){id=+id;if(!isItem(id)||n<=0)return n;const lim=mcLimit(id);let left=n;for(const i of mcOrder()){if(left<=0)break;const s=mcGet(i);if(s&&s.id===id&&s.n<lim){const a=Math.min(lim-s.n,left);s.n+=a;left-=a}}for(const i of mcOrder()){if(left<=0)break;if(!mcGet(i)){const a=Math.min(lim,left);mcSetSlot(i,{id,n:a});left-=a}}while(left>0){const a=Math.min(lim,left);invOverflow.push({id,n:a});left-=a}return 0}
function mcLayoutKey(){try{return 'isleworks_layout_v1:'+(((NET.join||{}).user_id)||'guest')+':'+((((NET.join||{}).world||{}).id)||'main')}catch(_){return 'isleworks_layout_v1:guest:main'}}
function mcSaveLayout(){try{if(typeof localStorage==='undefined')return;localStorage.setItem(mcLayoutKey(),JSON.stringify({v:1,m:invMain.map(s=>s?[s.id,s.n]:0),h:invHot.map(s=>s?[s.id,s.n]:0),o:invOverflow.map(s=>s?[s.id,s.n]:0)}))}catch(_){}}
function mcLoadLayout(){try{if(typeof localStorage==='undefined')return false;const raw=localStorage.getItem(mcLayoutKey());if(!raw)return false;const o=JSON.parse(raw);if(!o||o.v!==1||!Array.isArray(o.m)||!Array.isArray(o.h)||o.m.length!==27||o.h.length!==9)return false;const fix=v=>{if(!v)return null;const id=+v[0],n=Math.floor(+v[1]);return isItem(id)&&n>0&&n<=mcLimit(id)?{id,n}:null};const m=o.m.map(fix),h=o.h.map(fix),ov=(Array.isArray(o.o)?o.o:[]).map(fix).filter(Boolean);const sums={};for(const s of [...m,...h,...ov])if(s)sums[s.id]=(sums[s.id]||0)+s.n;for(const [k,v] of Object.entries(bag))if((sums[k]||0)!==v)return false;for(const k of Object.keys(sums))if(!bag[k])return false;invMain=m;invHot=h;invOverflow=ov;return true}catch(_){return false}}
function mcRebuildFromBag(){
  invMain=Array(27).fill(null);invHot=Array(9).fill(null);invOverflow=[];cursor=null;craftGrid=Array(9).fill(null);mcPicked=null;mcSel=null;
  if(mcLoadLayout()){barSurv=invHot.map(s=>s&&s.n>0?s.id:0);return}
  const remain={};for(const [id,n] of Object.entries(bag))if(isItem(+id)&&n>0)remain[id]=Math.floor(n);
  const bar=(mode==='creative'?barCreative:barSurv)||[];
  for(let i=0;i<9;i++){const id=Number(bar[i])||0;if(id&&isItem(id)&&(remain[id]||0)>0){const n=Math.min(remain[id],mcLimit(id));invHot[i]={id,n};remain[id]-=n;if(remain[id]<=0)delete remain[id]}}
  const ids=Object.keys(remain).map(Number).filter(isItem).sort((a,b)=>a-b);let mi=0;
  for(const id of ids){let n=remain[id];while(n>0){const a=Math.min(mcLimit(id),n);const st={id,n:a};if(mi<27)invMain[mi++]=st;else invOverflow.push(st);n-=a}}
  barSurv=invHot.map(s=>s&&s.n>0?s.id:0);
}
function mcSyncBag(){
  const sums={},add=s=>{if(s&&s.n>0&&isItem(s.id))sums[s.id]=(sums[s.id]||0)+s.n};
  for(let i=0;i<36;i++)add(mcGet(i));for(const s of invOverflow)add(s);add(cursor);for(const s of craftGrid)add(s);
  for(const k of Object.keys(bag))if(!sums[k])delete bag[k];
  for(const k of Object.keys(sums))bag[k]=sums[k];
  barSurv=invHot.map(s=>s&&s.n>0?s.id:0);
  if(mode==='survival'){for(const k of Object.keys(dur))if(!bag[k]||!toolMeta[k])delete dur[k];for(const k of Object.keys(bag))if(toolMeta[k]&&dur[k]==null)dur[k]=toolMeta[k].max}
  mcSaveLayout();
}
function mcClampBag(){const rem={...bag};const idx=[];for(let i=0;i<36;i++)idx.push(i);for(let i=36;i<mcBagLen();i++)idx.push(i);for(const i of idx){const s=mcGet(i);if(!s)continue;const id=s.id;if(!rem[id]||rem[id]<=0){mcSetSlot(i,null);continue}if(s.n>rem[id])s.n=rem[id];rem[id]-=s.n}mcSyncBag()}
function addItem(id,n=1){id=+id;if(!isItem(id)){bag[id]=(bag[id]||0)+n;save(true);return bag[id]||0}if(toolMeta[id]&&dur[id]==null)dur[id]=toolMeta[id].max;mcAddToBag(id,n);mcSyncBag();save(true);return bag[id]||0}
function take(id,n=1){
  id=+id;const need=n;if(mcSlotTotal(id)<need)return false;let left=need;
  const idxs=[27+selected];for(let i=27;i<36;i++)if(i!==27+selected)idxs.push(i);for(let i=0;i<27;i++)idxs.push(i);
  for(const i of idxs){if(left<=0)break;const s=mcGet(i);if(s&&s.id===id){const d=Math.min(s.n,left);s.n-=d;left-=d;if(s.n<=0)mcSetSlot(i,null)}}
  for(let i=invOverflow.length-1;i>=0&&left>0;i--){const s=invOverflow[i];if(s&&s.id===id){const d=Math.min(s.n,left);s.n-=d;left-=d;if(s.n<=0)invOverflow[i]=null}}
  while(invOverflow.length&&!invOverflow[invOverflow.length-1])invOverflow.pop();
  mcSyncBag();
  if(armor&&!bagCount(108)&&!EXP.items.some(i=>i.armor&&bagCount(i.id)))armor=false;
  save(true);return true;
}
function currentItem(){return (mode==='creative'?barCreative:barSurv)[selected]||0}
function itemNode(id){if(isBlock(id))return icon(id);const s=document.createElement('span');s.className='itemGlyph';s.textContent=itemGlyph[id]||'·';const col=EXTRA_ITEMS.get(id)?.color;if(col)s.style.color='rgb('+col.join(',')+')';return s}
function refreshBar(){const slots=mode==='creative'?barCreative:barSurv;for(let i=0;i<9;i++){const el=$('bar').children[i];if(!el)continue;const id=slots[i]||0;el.replaceChildren(itemNode(id));let k=document.createElement('em');k.textContent=i+1;el.append(k);let count=document.createElement('small');count.className='amount';const n=mode==='creative'?'∞':(id?(invHot[i]&&invHot[i].id===id?invHot[i].n:bagCount(id)):0);count.textContent=mode==='creative'?'∞':(toolMeta[id]&&n?Math.round((dur[id]??toolMeta[id].max)/toolMeta[id].max*100)+'%':(n||''));el.append(count);el.title=itemLabel(id);el.setAttribute('aria-label',itemLabel(id));el.classList.toggle('active',i===selected)}let id=currentItem();$('material').textContent=itemLabel(id)+(mode==='survival'&&id&&!(invHot[selected]&&invHot[selected].id===id)?' · 없음':'')}
function newSurvival(){resetWorkshop();fluidQueue=[];fluidLevel={};bag={};dur={};invMain=Array(27).fill(null);invHot=Array(9).fill(null);invOverflow=[];cursor=null;craftGrid=Array(9).fill(null);mcPicked=null;mcSel=null;barSurv=[101,104,2,5,116,114,15,18,109];barCreative=[1,15,28,31,39,34,42,40,32];addItem(101);addItem(104);addItem(116,4);addItem(114,3);addItem(15,4);addItem(31,8);addItem(28);addItem(39);hp=hunger=20;air=10;clock=90;playSeconds=0;weather='clear';weatherTimer=95;foodTimer=healTimer=mobTimer=autoTimer=0;storage={};farm={};home=null;armor=false;goals={};mobs=[];questDone=false;damageCD=attackCD=0;mineProgress=0;mineKey='';miningHeld=false;selected=0;mode='survival'}
function validMode(v){return v==='creative'&&IS_DEV?'creative':'survival'}
function loadExtra(o){newSurvival();if(!o||!o.frontier)return;let f=o.frontier;mode=validMode(f.mode);bag={};for(const [id,n] of Object.entries(f.bag||{}))if(isItem(+id)&&Number.isFinite(n)&&n>0)bag[id]=Math.min(999999,Math.floor(n));dur={};for(const id of Object.keys(toolMeta))if(bag[id])dur[id]=clamp(Number(f.dur?.[id])||toolMeta[id].max,1,toolMeta[id].max);function safeBar(a,def){return Array.isArray(a)&&a.length===9?a.map(id=>Number.isInteger(id)&&(id===0||isItem(id))?id:0):def}
barSurv=safeBar(f.barSurv,barSurv);barCreative=safeBar(f.barCreative,barCreative);hp=clamp(Number(f.hp)||20,1,20);hunger=clamp(Number(f.hunger)||0,0,20);air=clamp(Number(f.air)||10,0,10);clock=clamp(Number(f.clock)||90,0,1e8);playSeconds=clamp(Number(f.playSeconds)||0,0,1e8);storage=f.storage&&typeof f.storage==='object'?f.storage:{};farm=f.farm&&typeof f.farm==='object'?f.farm:{};home=f.home&&Number.isFinite(f.home.x)&&Number.isFinite(f.home.y)&&Number.isFinite(f.home.z)?f.home:null;armor=!!f.armor&&(bagCount(108)>0||EXP.items.some(i=>i.armor&&bagCount(i.id)>0));goals=f.goals||{};questDone=!!f.questDone;weather=f.weather==='rain'?'rain':'clear';mcRebuildFromBag();loadWorkshop(f);if(!IS_DEV){mode='survival';fly=false}else fly=mode==='creative'&&!!o.fly}
function saveObject(){const bagOut={};for(const [k,v] of Object.entries(bag))if(+k!==955)bagOut[k]=v;const storageOut={};for(const [k,box] of Object.entries(storage)){const b={};for(const [id,n] of Object.entries(box||{}))if(+id!==955)b[id]=n;storageOut[k]=b}const barS=barSurv.map(id=>id===955?0:id),barC=barCreative.map(id=>id===955?0:id);return {seed,edits,player,fly,selected,frontier:{mode,bag:bagOut,dur,barSurv:barS,barCreative:barC,hp,hunger,air,clock,playSeconds,storage:storageOut,farm,home,armor,goals,questDone,weather,workshop:workshopSave()}}}
function setMode(val){mode=validMode(val);if(mode!=='creative'){mode='survival';fly=false;player.vy=0}syncFly();refreshBar();syncHUD();$('modeButton').textContent=mode==='survival'?'생존 모드':'창작 모드';$('modeLabel').textContent=mode==='survival'?'생존 · 자원 채집과 탐험':'창작 · 무제한 재료와 자유 비행';$('modeSwitch').textContent=mode==='survival'?'창작으로 바꾸기':'생존으로 바꾸기';$('modeSwitch').style.display=IS_DEV?'':'none';$('fly').style.display=IS_DEV?'':'none'}
function daylight(){return clamp(.20+Math.max(0,Math.sin((clock%480)/480*TAU))*.90,.17,1)}
function isNight(){return (clock%480)>245}
function syncHUD(){let time=Math.floor((clock%480)/480*24*60+360)%1440;let h=Math.floor(time/60),m=time%60;$('clock').textContent=(isNight()?'☾ ':'☀ ')+'DAY '+(Math.floor(clock/480)+1)+' · '+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+(weather==='rain'?' · 비':'');$('vitals').style.display=mode==='survival'?'grid':'none';$('hpFill').style.width=hp/20*100+'%';$('foodFill').style.width=hunger/20*100+'%';$('airFill').style.width=air/10*100+'%';$('hpN').textContent=Math.ceil(hp)+'/20';$('foodN').textContent=Math.ceil(hunger)+'/20';$('airRow').style.display=air<9.9?'grid':'none';$('rain').classList.toggle('raining',weather==='rain');$('modeLabel').textContent=mode==='survival'?'생존 · 자원 채집과 탐험':'창작 · 무제한 재료와 자유 비행'}
function stationNear(type){let xx=Math.floor(player.x),yy=Math.floor(player.y),zz=Math.floor(player.z),best=null,bd=5;for(let z=zz-4;z<=zz+4;z++)for(let x=xx-4;x<=xx+4;x++)for(let y=yy-3;y<=yy+3;y++)if(get(x,y,z)===type){let d=Math.hypot(x+.5-player.x,y+.5-player.y,z+.5-player.z);if(d<bd){best={x,y,z};bd=d}}return best}
function canCraft(r,near){if(mode==='creative')return true;if(r[2]&&Object.entries(r[2]).some(([id,n])=>bagCount(id)<n))return false;return r[3]==='hand'||(near?near[r[3]]:stationNear(r[3]==='bench'?16:17)!==null)}
function craft(r){if(!canCraft(r))return;if(mode==='survival')for(const [id,n] of Object.entries(r[2]))take(+id,n);addItem(r[0],r[1]);if(r[0]===108)armor=true;goals.craft=true;if(r[0]===111)goals.smelting=true;refreshBar();renderInventory();save(true);beep(true);toast(itemLabel(r[0])+' '+r[1]+'개 제작')}
function assign(id){(mode==='creative'?barCreative:barSurv)[selected]=+id;refreshBar();renderInventory();toast('슬롯 '+(selected+1)+'에 '+itemLabel(id)+' 지정')}
function getChest(){let p=stationNear(23);if(!p)return null;let k=index(p.x,p.y,p.z);return storage[k]||=(Object.create(null))}
function transferChest(id,into,all=false){let box=getChest();if(box===null)return;let n=all?(into?bagCount(id):box[id]||0):1;if(n<=0)return;if(into){if(!take(id,n))return;box[id]=(box[id]||0)+n}else{if((box[id]||0)<n)return;box[id]-=n;addItem(id,n);if(!box[id])delete box[id]}refreshBar();renderInventory();save(true)}
function cell(id,n,cb,sub){let b=document.createElement('button');b.className='invCell';b.append(itemNode(+id));let title=document.createElement('span');title.textContent=itemLabel(id);b.append(title);let count=document.createElement('small');count.textContent=sub||String(n);b.append(count);b.onclick=cb;return b}
function renderInventory(){if(!inventoryOpen)return;let grid=$('invGrid'),sc=grid.scrollTop;grid.replaceChildren();grid.className='invGrid';$('invTitle').textContent=mode==='creative'?'창작 보관함':'탐험 가방';$('invSub').textContent='슬롯 '+(selected+1)+' 선택 중 · 아이템을 눌러 배치';['items','craft','chest','quest','map','guide','trade','machine','sign'].forEach(k=>$('tab-'+k).classList.toggle('chosen',k===inventoryTab));for(const k of ['trade','machine','sign'])$('tab-'+k).classList.toggle('visible',inventoryTab===k||k==='trade'&&!!tradeTarget||k==='machine'&&deviceTarget!=null&&DEVICE_MACHINE.has(blockAt(deviceTarget))||k==='sign'&&deviceTarget!=null&&blockAt(deviceTarget)===50);
 if(inventoryTab==='items'&&mode==='survival'){$('invFilter').hidden=true;renderMcBag(grid);mcAfterRender(grid,sc);return}
 if(inventoryTab==='craft'&&mode==='survival'){$('invFilter').hidden=!mcBookOpen;renderMcCraft(grid);mcAfterRender(grid,sc);return}
 if(inventoryTab==='chest'){$('invFilter').hidden=true;renderMcChest(grid);mcAfterRender(grid,sc);return}
 $('invFilter').hidden=!['items','craft'].includes(inventoryTab);
 if(workshopInventory(grid,inventoryTab)){mcAfterRender(grid,sc);return}
if(inventoryTab==='items'){
 let ids=(mode==='creative'?[...Array.from({length:57},(_,i)=>i+1).filter(isPlaceable),...Object.keys(ITEMS).map(Number).filter(i=>i>100&&isItem(i))]:Object.keys(bag).map(Number).filter(isItem).sort((a,b)=>a-b)).filter(matchesInventory);$('invSub').textContent='슬롯 '+(selected+1)+' · '+ids.length+'종 · 눌러서 배치';
 if(!ids.length){grid.textContent='조건에 맞는 아이템이 없습니다.'}else ids.forEach(id=>grid.append(cell(id,mode==='creative'?'∞':bagCount(id),()=>assign(id),toolMeta[id]&&mode==='survival'?Math.round((dur[id]||0)/toolMeta[id].max*100)+'%':null)));
}else if(inventoryTab==='craft'){
 let bench=!!stationNear(16),kiln=!!stationNear(17);$('invSub').textContent='손 제작 가능 · 제작대 '+(bench?'가까움':'필요')+' · 제련로 '+(kiln?'가까움':'필요');
 for(const r of recipes.filter(r=>matchesInventory(r[0]))){let b=document.createElement('button');b.className='recipe';b.disabled=!canCraft(r,{bench,kiln});b.append(itemNode(r[0]));let desc=document.createElement('div');let strong=document.createElement('b');strong.textContent=itemLabel(r[0])+' ×'+r[1];desc.append(strong);let small=document.createElement('small');small.textContent=Object.entries(r[2]).map(([id,n])=>itemLabel(id)+' '+n+' ('+bagCount(id)+')').join(' · ')+' / '+({hand:'손',bench:'제작대',kiln:'제련로'}[r[3]]);desc.append(small);b.append(desc);b.onclick=()=>craft(r);grid.append(b)}
}else{
 let tasks=[['wood','목재 채집'],['craft','첫 아이템 제작'],['ore','광맥 채굴'],['smelting','동합금 제련'],['farm','황금뿌리 수확'],['combat','밤등불 격퇴'],['beacon','섬 정상에 항로 표지 설치']];$('invSub').textContent='항로 표지를 만들어 섬의 탐험을 완성하세요.';for(const [k,n] of tasks){let d=document.createElement('div');d.className='questRow';d.textContent=(goals[k]?'✓  ':'○  ')+n;grid.append(d)}
}
mcAfterRender(grid,sc);
}
function openInventory(tab='items'){mcLastTap={key:'',t:0,wasEmpty:false};mcLastRes={t:0};invQuery='';invCategory='전체';$('invSearch').value='';$('invCategory').value='전체';if(!started||!running)return;if(tradeTarget&&Math.hypot(tradeTarget.x-player.x,tradeTarget.y-player.y,tradeTarget.z-player.z)>6)tradeTarget=null;if(deviceTarget!==null&&!deviceNearby(deviceTarget))deviceTarget=null;inventoryOpen=true;inventoryTab=tab;mcDrag=null;mcPicked=null;if(tab==='chest')chestLoaded=false;running=false;keys.clear();miningHeld=false;joy.x=joy.y=0;touchJump=touchDown=false;$('nub').style.transform='';$('inventory').classList.remove('hidden');if(document.pointerLockElement===canvas)document.exitPointerLock();syncInvSlots();renderInventory()}
function closeInventory(){if(!inventoryOpen)return;mcLastTap={key:'',t:0,wasEmpty:false};mcLastRes={t:0};mcReturnCraft();mcReturnCursor();inventoryOpen=false;chestLoaded=false;$('inventory').classList.add('hidden');play()}
/* ======================= Minecraft-style inventory engine ======================= */
function mcElm(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
function mcItemInfo(id){id=+id;if(!id)return null;if(id===955)return {name:'뼈',cat:'재료',desc:'야생 늑대 길들이기 · 길들인 늑대 먹이(체력 회복)'};const ex=EXTRA_ITEMS.get(id),bl=EXTRA_BLOCKS.get(id),tm=toolMeta[id];let desc='';if(tm){desc=({pick:'곡괭이',axe:'도끼',shovel:'삽',hoe:'갈퀴',sword:'검'}[tm.type]||'도구')+' · 내구도 '+(dur[id]??tm.max)+'/'+tm.max+(tm.damage?' · 공격력 '+tm.damage:'')}else if(foodValues[id])desc='음식 · 포만감 +'+foodValues[id];else if(ex&&ex.armor)desc='보호구 · 받는 피해 감소';else if(ex&&ex.action)desc='휴대 도구 · 사용하면 효과';else if(bl)desc='블록 · 경도 '+bl.hard;else if(isBlock(id))desc='블록 · 경도 '+hardness(id);else desc='재료 아이템';return {name:itemLabel(id),cat:itemCategory(id),desc}}
const mcContainers={
 bag:{kind:'bag',get:mcGet,set:mcSetSlot,len:mcBagLen,push:(id,n)=>{invOverflow.push({id,n})}},
 craft:{kind:'craft',get:i=>craftGrid[i]||null,set:(i,v)=>{craftGrid[i]=v||null},len:()=>mcBench?9:4},
 chest:{kind:'chest',get:i=>chestSlots[i]||null,set:(i,v)=>{if(v)chestSlots[i]=v||null;else{chestSlots[i]=null;while(chestSlots.length>27&&!chestSlots[chestSlots.length-1])chestSlots.pop()}},len:()=>Math.max(27,chestSlots.length),push:(id,n)=>{chestSlots.push({id,n})}}
};
function mcChestActive(){return inventoryTab==='chest'&&chestKey!=null}
function mcSect(label,sub){const d=mcElm('div','mcSect');d.append(mcElm('b',null,label));if(sub)d.append(mcElm('span',null,sub));return d}
function mcPositionCursor(){const c=$('mcCursor');if(!c||!cursor)return;c.style.left=(mcPointer.x+8)+'px';c.style.top=(mcPointer.y+8)+'px'}
function mcRenderCursor(){let c=$('mcCursor');if(!cursor){if(c)c.style.display='none';return}if(!c){c=mcElm('div');c.id='mcCursor';document.body.append(c)}c.style.display='flex';c.replaceChildren(itemNode(cursor.id));if(cursor.n>1)c.append(mcElm('span','mcCount',String(cursor.n)));mcPositionCursor()}
function mcUpdateInfo(){const el=$('mcInfo');if(!el)return;let id=0;if(cursor)id=cursor.id;else if(mcHover){const c=mcContainers[mcHover.cont];const s=c&&c.get(mcHover.i);if(s)id=s.id}if(!id&&isTouch&&mcSel){const c=mcContainers[mcSel.cont];const s=c&&c.get(mcSel.i);if(s)id=s.id}if(cursor){const i=mcItemInfo(cursor.id);el.textContent='✋ '+i.name+' ×'+cursor.n+' · '+i.cat+' — '+i.desc}else if(id){const i=mcItemInfo(id);el.textContent=i.name+' · '+i.cat+' — '+i.desc}else el.textContent='마우스를 올리거나 칸을 탭하면 아이템 정보가 표시됩니다.'}
function mcInfoEl(){let el=$('mcInfo');if(!el){el=mcElm('div','mcInfo');el.id='mcInfo'}return el}
function mcAfterRender(grid,sc){try{grid.scrollTop=sc}catch(_){}mcRenderCursor();mcUpdateInfo()}
function mcChanged(cont){if(cont.kind==='bag'){mcSyncBag();refreshBar();save(true)}else if(cont.kind==='chest'){mcSyncChest();save(true)}else if(cont.kind==='craft'){mcSyncBag()}renderInventory()}
function mcSyncChest(){if(chestKey==null)return;const d={};for(const s of chestSlots)if(s&&s.n>0)d[s.id]=(d[s.id]||0)+s.n;if(Object.keys(d).length)storage[chestKey]=d;else storage[chestKey]={}}
function mcLoadChest(key){const box=storage[key]&&typeof storage[key]==='object'?storage[key]:{};chestSlots=[];const ids=Object.keys(box).map(Number).filter(isItem).sort((a,b)=>a-b);for(const id of ids){let n=Math.floor(Number(box[id])||0);const lim=mcLimit(id);while(n>lim){chestSlots.push({id,n:lim});n-=lim}if(n>0)chestSlots.push({id,n})}while(chestSlots.length<27)chestSlots.push(null)}
function mcInsertInto(cont,id,n,lo,hi){const lim=mcLimit(id);let left=n;for(let j=lo;j<hi&&left>0;j++){const t=cont.get(j);if(t&&t.id===id&&t.n<lim){const a=Math.min(lim-t.n,left);t.n+=a;left-=a}}for(let j=lo;j<hi&&left>0;j++){if(!cont.get(j)){const a=Math.min(lim,left);cont.set(j,{id,n:a});left-=a}}return left}
function mcReturnCursor(){if(!cursor)return false;const c=cursor;cursor=null;mcAddToBag(c.id,c.n);mcSyncBag();refreshBar();save(true);return true}
function mcReturnCraft(){let any=false;for(let i=0;i<9;i++){const s=craftGrid[i];if(s){mcAddToBag(s.id,s.n);craftGrid[i]=null;any=true}}if(any){mcSyncBag();refreshBar();save(true)}return any}
function mcPutInSelected(id){id=+id;const hi=27+selected,s=mcGet(hi);if(s&&s.id===id)return;if(s){mcSetSlot(hi,null);mcAddToBag(s.id,s.n)}for(let i=0;i<36;i++){if(i===hi)continue;const t=mcGet(i);if(t&&t.id===id){t.n--;if(t.n<=0)mcSetSlot(i,null);mcSetSlot(hi,{id,n:1});break}}mcSyncBag();refreshBar()}
function mcClick(cont,i,right){
 const s=cont.get(i);
 if(!right){
  if(!cursor){if(s){cursor={id:s.id,n:s.n};cont.set(i,null)}}
  else if(!s){cont.set(i,{id:cursor.id,n:cursor.n});cursor=null}
  else if(s.id===cursor.id){const lim=mcLimit(s.id),a=Math.min(lim-s.n,cursor.n);if(a>0){s.n+=a;cursor.n-=a;if(cursor.n<=0)cursor=null}}
  else{const t={id:s.id,n:s.n};cont.set(i,{id:cursor.id,n:cursor.n});cursor=t}
 }else{
  if(!cursor){if(s){const half=Math.ceil(s.n/2);cursor={id:s.id,n:half};s.n-=half;if(s.n<=0)cont.set(i,null)}}
  else if(!s){cont.set(i,{id:cursor.id,n:1});cursor.n--;if(cursor.n<=0)cursor=null}
  else if(s.id===cursor.id){const lim=mcLimit(s.id);if(s.n<lim){s.n++;cursor.n--;if(cursor.n<=0)cursor=null}}
 }
 mcChanged(cont);
}
function mcDragDistribute(cont,vis,right){
 if(!cursor)return;const id=cursor.id,lim=mcLimit(id);
 if(right){for(const i of vis){if(cursor.n<=0)break;const s=cont.get(i);if(!s){cont.set(i,{id,n:1});cursor.n--}else if(s.id===id&&s.n<lim){s.n++;cursor.n--}}}
 else{const empt=vis.filter(i=>!cont.get(i));if(empt.length){const k=empt.length,share=Math.floor(cursor.n/k),rem=cursor.n%k;empt.forEach((i,idx)=>{const want=share+(idx<rem?1:0),a=Math.min(lim,want);if(a<=0)return;cont.set(i,{id,n:a});cursor.n-=a})}else{const partial=vis.filter(i=>{const s=cont.get(i);return s&&s.id===id&&s.n<lim});if(!partial.length)return;const share=Math.floor(cursor.n/partial.length),rem=cursor.n%partial.length;partial.forEach((i,idx)=>{const s=cont.get(i),a=Math.min(lim-s.n,share+(idx<rem?1:0));s.n+=a;cursor.n-=a})}}
 if(cursor.n<=0)cursor=null;
}
function mcQuickMove(cont,i){
 const s=cont.get(i);if(!s)return;
 const id=s.id;
 if(cont.kind==='craft'){mcAddToBag(id,s.n);cont.set(i,null);mcSyncBag();refreshBar();save(true);renderInventory();return}
 if(cont.kind==='chest'){let left=mcInsertInto(mcContainers.bag,id,s.n,27,36);if(left>0)left=mcInsertInto(mcContainers.bag,id,left,0,27);if(left>0)mcContainers.bag.push(id,left);cont.set(i,null);mcSyncBag();mcSyncChest();refreshBar();save(true);renderInventory();return}
 if(cont.kind==='bag'){
  if(mcChestActive()){let left=mcInsertInto(mcContainers.chest,id,s.n,0,27);if(left>0)mcContainers.chest.push(id,left);cont.set(i,null);mcSyncBag();mcSyncChest();refreshBar();save(true);renderInventory();return}
  if(i>=36){let left=mcInsertInto(mcContainers.bag,id,s.n,0,27);if(left>0)left=mcInsertInto(mcContainers.bag,id,left,27,36);if(left<=0)cont.set(i,null);else s.n=left}
  else if(i<27){const left=mcInsertInto(mcContainers.bag,id,s.n,27,36);if(left<=0)cont.set(i,null);else s.n=left}
  else{const left=mcInsertInto(mcContainers.bag,id,s.n,0,27);if(left<=0)cont.set(i,null);else s.n=left}
  mcSyncBag();refreshBar();save(true);renderInventory();return;
 }
}
function mcSlotPointerDown(e,kind,i){if(!inventoryOpen)return;e.preventDefault();const cont=mcContainers[kind];if(!cont)return;mcPointer.x=e.clientX||0;mcPointer.y=e.clientY||0;mcSel={cont:kind,i};
 const now=performance.now(),key=kind+':'+i;
 // 마크식 더블클릭/빠른 두 번 탭: 첫 클릭이 빈 커서로 이 칸의 스택을 집어 올린 직후(300ms 내) 같은 칸을 다시 누르면 → 빠른 이동
 const dbl=mcLastTap.key===key&&now-mcLastTap.t<=300&&mcLastTap.wasEmpty&&cursor&&!cont.get(i);
 const remember=wasEmpty=>{mcLastTap={key,t:performance.now(),wasEmpty}};
 if(e.shiftKey&&e.pointerType==='mouse'){remember(cursor===null);mcQuickMove(cont,i);return}
 if(dbl){cont.set(i,{id:cursor.id,n:cursor.n});cursor=null;mcLastTap={key:'',t:0,wasEmpty:false};mcQuickMove(cont,i);return}
 if(e.pointerType!=='mouse'){const wasEmpty=cursor===null;mcClick(cont,i,false);remember(wasEmpty);return}
 if(e.button!==0&&e.button!==2){remember(cursor===null);return}
 remember(cursor===null);
 mcDrag={kind,i,button:e.button,visited:[i],pointerId:e.pointerId,wasEmpty:cursor===null};
}
function mcDragEnter(e,kind,i){if(!mcDrag||!cursor)return;if(e.pointerType==='mouse'&&e.buttons===0){mcDrag=null;return}if(mcDrag.kind!==kind)return;if(!mcDrag.visited.includes(i))mcDrag.visited.push(i)}
function mcDocPointerUp(e){if(!mcDrag)return;const d=mcDrag;mcDrag=null;const cont=mcContainers[d.kind];if(!cont)return;if(d.visited.length>1&&cursor){mcDragDistribute(cont,d.visited,d.button===2);mcChanged(cont);return}if(e.button!==d.button)return;mcClick(cont,d.i,d.button===2);mcLastTap={key:d.kind+':'+d.i,t:performance.now(),wasEmpty:!!d.wasEmpty}}
function mcTouchSel(){if(!mcSel)return null;const cont=mcContainers[mcSel.cont];if(!cont||mcSel.i<0||mcSel.i>=cont.len())return null;return {cont,i:mcSel.i}}
function mcTouchAct(kind){const t=mcTouchSel();if(!t){toast('먼저 칸을 탭하세요.');return}
 if(kind==='quick'){mcQuickMove(t.cont,t.i);return}
 const s=t.cont.get(t.i);
 if(kind==='half'){if(!cursor){if(s)mcClick(t.cont,t.i,true);return}if(!s||(s.id===cursor.id&&s.n<mcLimit(s.id))){const half=Math.ceil(cursor.n/2),put=Math.min(half,mcLimit(cursor.id)-(s?s.n:0));if(put>0){if(s)s.n+=put;else t.cont.set(t.i,{id:cursor.id,n:put});cursor.n-=put;if(cursor.n<=0)cursor=null;mcChanged(t.cont)}}return}
 if(kind==='one'){if(!cursor){if(!s)return;cursor={id:s.id,n:1};s.n--;if(s.n<=0)t.cont.set(t.i,null);mcChanged(t.cont);return}if(!s){t.cont.set(t.i,{id:cursor.id,n:1});cursor.n--;if(cursor.n<=0)cursor=null;mcChanged(t.cont);return}if(s.id===cursor.id&&s.n<mcLimit(s.id)){s.n++;cursor.n--;if(cursor.n<=0)cursor=null;mcChanged(t.cont)}return}
}
function mcTouchButtons(){const row=mcElm('div','mcTouch');const add=(label,fn)=>{const b=mcElm('button','mcBtn',label);b.type='button';b.onclick=fn;row.append(b)};add('1개 놓기',()=>mcTouchAct('one'));add('반 나누기',()=>mcTouchAct('half'));add('빠른 이동',()=>mcTouchAct('quick'));return row}
function mcSlotEl(cont,i,opts={}){
 const isRes=opts.isResult===true;
 const s=isRes?null:cont.get(i);
 const b=mcElm('button','mcSlot');b.type='button';b.dataset.cont=cont.kind;b.dataset.idx=String(i);
 if(opts.cls)b.className+=' '+opts.cls;
 if(isRes){
  b.className+=' mcResult'+(opts.disabled?' off':'');
  if(opts.res){b.append(itemNode(opts.res[0]));b.append(mcElm('span','mcCount',String(opts.count)));if(opts.alt)b.append(mcElm('span','mcAlt',opts.alt));b.title=itemLabel(opts.res[0])+' ×'+opts.count;b.setAttribute('aria-label',itemLabel(opts.res[0]))}else{b.title='재료를 그리드에 놓으면 결과가 표시됩니다.';b.setAttribute('aria-label','제작 결과 없음')}
  b.addEventListener('pointerdown',e=>{e.preventDefault();if(!opts.res)return;const now=performance.now();const dbl=cursor===null&&now-mcLastRes.t<=300;if(e.pointerType!=='mouse'){mcLastRes.t=performance.now();if(dbl)mcCraftMax();else mcCraftOnce();return}if(e.shiftKey){mcCraftMax();return}if(e.button===2){mcCycleResult();return}mcLastRes.t=performance.now();if(dbl)mcCraftMax();else mcCraftOnce()});
  b.addEventListener('contextmenu',e=>e.preventDefault());
  return b;
 }
 if(s){
  b.classList.add('has');b.append(itemNode(s.id));
  if(s.n>1)b.append(mcElm('span','mcCount',s.n>9999?'9999+':String(s.n)));
  if(toolMeta[s.id]&&mode==='survival'){const mx=toolMeta[s.id].max,v=clamp(dur[s.id]??mx,0,mx),bar=mcElm('i','mcDur');const fill=mcElm('b');fill.style.width=(v/mx*100).toFixed(0)+'%';if(v/mx<=.2)bar.classList.add('low');bar.append(fill);b.append(bar)}
  b.title=itemLabel(s.id)+(s.n>1?' ×'+s.n:'');b.setAttribute('aria-label',itemLabel(s.id)+(s.n>1?' '+s.n+'개':''));
 }
 if(opts.sel)b.classList.add('sel');
 b.addEventListener('pointerdown',e=>mcSlotPointerDown(e,cont.kind,i));
 b.addEventListener('pointerenter',e=>{mcHover={cont:cont.kind,i};mcDragEnter(e,cont.kind,i);mcUpdateInfo()});
 b.addEventListener('pointerleave',()=>{if(mcHover&&mcHover.cont===cont.kind&&mcHover.i===i){mcHover=null;mcUpdateInfo()}});
 b.addEventListener('contextmenu',e=>e.preventDefault());
 return b;
}
function mcGridEl(cont,from,to,cols,cls,opt){const g=mcElm('div','mcGrid '+(cls||''));g.style.gridTemplateColumns='repeat('+cols+',minmax(0,1fr))';for(let i=from;i<to;i++)g.append(mcSlotEl(cont,i,opt?opt(i):{}));return g}
function mcBagBlock(wrap){
 const bagC=mcContainers.bag;
 wrap.append(mcSect('가방','메인 9×3'));
 wrap.append(mcGridEl(bagC,0,27,9,'g9'));
 if(invOverflow.length){wrap.append(mcSect('넘침 보관','가방 27칸이 가득 차 추가된 아이템'));wrap.append(mcGridEl(bagC,36,mcBagLen(),9,'g9',i=>({cls:'mcOver'})))}
 wrap.append(mcSect('핫바','화면 아래 9칸과 연동 · 선택 '+(selected+1)+'번'));
 wrap.append(mcGridEl(bagC,27,36,9,'g9 mcHot',i=>({sel:i-27===selected})));
}
function renderMcBag(grid){
 grid.classList.add('mc-host');$('invTitle').textContent='탐험 가방';$('invSub').textContent='좌클릭: 들기·놓기·합치기·스왑 · 우클릭: 1개 놓기/절반 나누기 · Shift+클릭/더블클릭: 빠른 이동 · 드래그: 분배';
 const wrap=mcElm('div','mcInv');wrap.append(mcInfoEl());if(isTouch)wrap.append(mcTouchButtons());mcBagBlock(wrap);grid.append(wrap);
}
function mcGridMatches(){
 const size=mcBench?9:4,cells={};let total=0;
 for(let i=0;i<size;i++){const s=craftGrid[i];if(s&&s.n>0){cells[s.id]=(cells[s.id]||0)+1;total++}}
 if(!total)return [];
 const out=[];
 for(const r of recipes){const ing=r[2]||{},keys=Object.keys(ing);let sum=0;for(const k of keys)sum+=ing[k];if(sum!==total)continue;let ok=true;for(const k of keys)if(cells[k]!==ing[k]){ok=false;break}if(!ok)continue;if(r[3]==='bench'&&!mcBench)continue;if(r[3]==='kiln'&&!mcKiln)continue;out.push(r)}
 return out;
}
function mcGridMatch(){const m=mcGridMatches();if(!m.length)return null;return mcPicked&&m.includes(mcPicked)?mcPicked:m[0]}
function mcCycleResult(){const m=mcGridMatches();if(m.length<2)return;const cur=mcPicked&&m.includes(mcPicked)?mcPicked:m[0];mcPicked=m[(m.indexOf(cur)+1)%m.length];renderInventory();toast('조합법: '+itemLabel(mcPicked[0])+' ×'+mcPicked[1])}
function mcConsumeGrid(){for(let i=0;i<(mcBench?9:4);i++){const s=craftGrid[i];if(s&&s.n>0){s.n--;if(s.n<=0)craftGrid[i]=null}}}
function mcCraftOnce(){const r=mcGridMatch();if(!r)return false;mcConsumeGrid();mcAddToBag(r[0],r[1]);if(r[0]===108)armor=true;goals.craft=true;if(r[0]===111)goals.smelting=true;mcSyncBag();refreshBar();save(true);beep(true);toast(itemLabel(r[0])+' '+r[1]+'개 제작');renderInventory();return true}
function mcCraftMax(){let n=0,last=null;for(let k=0;k<999;k++){const r=mcGridMatch();if(!r)break;mcConsumeGrid();mcAddToBag(r[0],r[1]);if(r[0]===108)armor=true;goals.craft=true;if(r[0]===111)goals.smelting=true;last=r;n++}if(!n){toast('제작할 수 있는 조합이 없어요.');return}mcSyncBag();refreshBar();save(true);beep(true);toast(itemLabel(last[0])+' '+last[1]+'개 ×'+n+'회 제작');renderInventory()}
function mcFillRecipe(r){
 const ing=r[2]||{},keys=Object.keys(ing).map(Number),total=keys.reduce((a,k)=>a+ing[k],0);
 mcReturnCraft();mcReturnCursor();
 if(r[3]==='bench'&&!mcBench){toast('제작대 근처에서 사용하세요.');return}
 if(r[3]==='kiln'&&!mcKiln){toast('제련로 근처에서 사용하세요.');return}
 for(const k of keys)if(mcSlotTotal(k)<ing[k]){toast(itemLabel(r[0])+' 재료가 부족해요: '+itemLabel(k)+' '+(ing[k]-mcSlotTotal(k))+'개 더 필요');renderInventory();return}
 const size=mcBench?9:4;
 if(total>size){if(!canCraft(r,{bench:mcBench,kiln:mcKiln})){toast('재료가 부족해요.');return}craft(r);return}
 let cell=0;const order=[...keys].sort((a,b)=>ing[b]-ing[a]||a-b);
 for(const id of order){for(let n=0;n<ing[id];n++){if(!take(id,1))break;craftGrid[cell++]={id,n:1}}}
 mcPicked=r;mcSyncBag();refreshBar();save(true);renderInventory();toast(itemLabel(r[0])+' 조합법을 그리드에 배치했어요');
}
function mcRecipeColor(id){const b=EXTRA_BLOCKS.get(id);if(b)return 'rgb('+b.color.join(',')+')';const it=EXTRA_ITEMS.get(id);if(it&&it.color)return 'rgb('+it.color.join(',')+')';const pal=['#7fb069','#d9c07a','#9fb3c8','#c98b6b','#8e7cc3','#69b3a2','#d4a5a5','#a8b56b','#b08d57','#7a9e9f'];return pal[id%pal.length]}
function mcMini(r){const ing=r[2]||{},total=Object.keys(ing).reduce((a,k)=>a+ing[k],0);const cols=(r[3]==='bench'||total>4)?3:2;const cells=Array(cols*cols).fill(0);let c=0;const order=Object.keys(ing).map(Number).sort((a,b)=>ing[b]-ing[a]||a-b);for(const id of order)for(let n=0;n<ing[id]&&c<cells.length;n++)cells[c++]=id;const m=mcElm('div','mcMini');m.style.gridTemplateColumns='repeat('+cols+',1fr)';for(const id of cells){const i=mcElm('i');if(id){i.style.background=mcRecipeColor(id);i.title=itemLabel(id)}m.append(i)}return m}
function mcCanFill(r){const ing=r[2]||{},keys=Object.keys(ing),total=keys.reduce((a,k)=>a+ing[k],0);if(r[3]==='bench'&&!mcBench)return false;if(r[3]==='kiln'&&!mcKiln)return false;if(total>(mcBench?9:4))return canCraft(r,{bench:mcBench,kiln:mcKiln});for(const k of keys)if(mcSlotTotal(k)+((cursor&&cursor.id===+k)?cursor.n:0)<ing[k])return false;return true}
function mcRecipeBook(){
 const box=mcElm('div','mcBook');const list=recipes.filter(r=>matchesInventory(r[0]));
 box.append(mcElm('div','mcBookHead','📖 레시피 북 · '+list.length+'종 표시 / 전체 '+recipes.length+'종 · 누르면 그리드에 자동 배치'));
 const lst=mcElm('div','mcBookList'),size=mcBench?9:4;
 for(const r of list){
  const total=Object.keys(r[2]).reduce((a,k)=>a+r[2][k],0);
  const b=mcElm('button','mcRecipe');b.type='button';if(!mcCanFill(r))b.classList.add('off');
  b.append(itemNode(r[0]));
  const d=mcElm('div','mcRecipeTxt');d.append(mcElm('b',null,itemLabel(r[0])+' ×'+r[1]));
  d.append(mcElm('small',null,Object.entries(r[2]).map(([id,n])=>itemLabel(+id)+' '+n+' ('+bagCount(+id)+')').join(' · ')+' · '+({hand:'손',bench:'제작대',kiln:'제련로'}[r[3]])+(total>size?' · 직접 제작':'')+(mcPicked===r?' · 선택됨':'')));
  b.append(d);b.append(mcMini(r));b.onclick=()=>mcFillRecipe(r);lst.append(b);
 }
 box.append(lst);return box;
}
function renderMcCraft(grid){
 mcBench=!!stationNear(16);mcKiln=!!stationNear(17);
 if(!mcBench){let moved=false;for(let i=4;i<9;i++){const s=craftGrid[i];if(s){mcAddToBag(s.id,s.n);craftGrid[i]=null;moved=true}}if(moved){mcSyncBag();refreshBar();save(true)}}
 grid.classList.add('mc-host');$('invTitle').textContent='제작 · 제련';$('invSub').textContent=(mcBench?'작업대 3×3':'손 제작 2×2')+' · 제련로 '+(mcKiln?'가까움':'필요')+' · 결과 클릭=1회 · Shift+클릭/최대 제작=연속';
 const wrap=mcElm('div','mcInv mcCraft');
 const matches=mcGridMatches(),res=matches.length?(mcPicked&&matches.includes(mcPicked)?mcPicked:matches[0]):null;
 const row=mcElm('div','mcCraftRow');
 row.append(mcGridEl(mcContainers.craft,0,mcBench?9:4,mcBench?3:2,'mcCraftGrid '+(mcBench?'g3':'g2'),i=>({cls:'craftCell'})));
 row.append(mcElm('div','mcArrow','→'));
 row.append(mcSlotEl(mcContainers.craft,-1,{isResult:true,res:res,count:res?res[1]:0,disabled:!res,alt:matches.length>1?((matches.indexOf(res)+1)+'/'+matches.length):''}));
 wrap.append(row);
 const btns=mcElm('div','mcBtns');
 const bmax=mcElm('button','mcBtn','최대 제작');bmax.type='button';bmax.disabled=!res;bmax.onclick=()=>mcCraftMax();btns.append(bmax);
 if(matches.length>1){const bn=mcElm('button','mcBtn','다음 조합법 ('+matches.length+')');bn.type='button';bn.onclick=()=>mcCycleResult();btns.append(bn)}
 const bk=mcElm('button','mcBtn'+(mcBookOpen?' on':''),'📖 레시피 북 '+(mcBookOpen?'접기':'열기'));bk.type='button';bk.onclick=()=>{mcBookOpen=!mcBookOpen;renderInventory()};btns.append(bk);
 wrap.append(btns);
 if(isTouch)wrap.append(mcTouchButtons());
 wrap.append(mcInfoEl());
 mcBagBlock(wrap);
 if(mcBookOpen)wrap.append(mcRecipeBook());
 grid.append(wrap);
}
function renderMcChest(grid){
 grid.classList.add('mc-host');
 const p=stationNear(23);
 if(!p){chestKey=null;chestLoaded=false;chestSlots=Array(27).fill(null);$('invSub').textContent='보급 상자를 설치하고 가까이 다가가세요.';grid.append(mcElm('div','mcEmpty','보급 상자를 설치하고 가까이 다가가세요.'));return}
 const key=index(p.x,p.y,p.z);
 if(!chestLoaded||chestKey!==key){chestKey=key;getChest();mcLoadChest(key);chestLoaded=true}
 $('invSub').textContent='상자 ↔ 가방 · Shift+클릭/더블클릭 빠른 이동 · 우클릭 1개/절반 · 드래그 분배 · 닫을 때 커서는 가방으로 자동 복귀';
 const wrap=mcElm('div','mcInv mcChest');wrap.append(mcInfoEl());if(isTouch)wrap.append(mcTouchButtons());
 const cc=mcContainers.chest,len=Math.max(27,chestSlots.length);
 wrap.append(mcSect('📦 보급 상자',len>27?(len-27)+'칸 초과 보관 포함':'27칸'));
 wrap.append(mcGridEl(cc,0,len,9,'g9',i=>({cls:i>=27?'mcOver':''})));
 mcBagBlock(wrap);
 grid.append(wrap);
}
function damage(n,reason){if(mode!=='survival'||damageCD>0)return;hp=Math.max(0,hp-n*(armor?.65:1));damageCD=.65;$('flash').classList.add('hurt');setTimeout(()=>$('flash').classList.remove('hurt'),180);if(hp<=0){respawn(reason)}syncHUD()}
function respawn(reason){if(home&&home.x>0&&home.x<W&&home.z>0&&home.z<W&&!collision(home.x,home.y,home.z)){player.x=home.x;player.y=home.y;player.z=home.z;player.vy=0}else spawn();hp=20;hunger=16;air=10;damageCD=2.5;miningHeld=false;mineProgress=0;for(const id of Object.keys(bag))if(!toolMeta[id]&&+id!==108)bag[id]=Math.ceil(bag[id]*.75);mcClampBag();refreshBar();toast((reason||'탐험 실패')+' · 구조되어 돌아왔어요. 일부 재료 분실');save(true)}
function wear(id){if(mode!=='survival'||!toolMeta[id]||!bagCount(id))return;dur[id]=(dur[id]??toolMeta[id].max)-1;if(dur[id]<=0){take(id,1);if(bagCount(id))dur[id]=toolMeta[id].max;toast(itemLabel(id)+' 파손')}refreshBar();save(true)}
function hardness(t){if(EXTRA_BLOCKS.has(t))return EXTRA_BLOCKS.get(t).hard;if(isDoor(t))return .8;return [0,.35,.35,1.8,.3,1.2,.22,1.3,.9,2, .5,0,.22,2.3,3.2,.8,.8,2,.38,.35,.15,.25,.5,.8,1.8,.45,.8,.8,.75,.75,2.7][t]||.8}
// ===== 마크식 채굴 규칙: 전 블록 도구 계열·최소 티어·속도 배율·드롭 조건 =====
// 티어: 0=맨손 가능, 1=석재 채굴망치(나무급·101), 2=동합금 채굴망치(102), 3=철빛 합금 채굴망치(817·827), 4=별수정 채굴망치(103·837·847·857·867·877·887)
const MINE_TIER_NAMES=['맨손','석재 채굴망치','동합금 채굴망치','철빛 합금 채굴망치','별수정 채굴망치'];
const PICK_TIER={101:1,102:2,817:3,827:3,837:4,847:4,857:4,867:4,877:4,887:4,103:4};
// 기본 블록 1~57: [도구, 최소티어]. 99=채굴 불가(기반암=월드 최하층 y===0, 물=11, 피스톤 헤드=43은 별도 처리)
const BASE_MINE={
 1:['shovel',0],2:['shovel',0],3:['pick',1],4:['shovel',0],5:['axe',0],6:['axe',0],7:['pick',1],8:['pick',1],9:['pick',2],10:['shovel',0],11:['none',99],
 12:['axe',0],13:['pick',1],14:['pick',2],15:['axe',0],16:['axe',0],17:['pick',1],18:['pick',0],19:['shovel',0],20:['none',0],21:['none',0],22:['pick',0],23:['axe',0],24:['pick',1],25:['axe',0],26:['axe',0],27:['axe',0],
 28:['pick',0],29:['pick',0],30:['pick',0],31:['pick',0],32:['pick',0],33:['pick',0],34:['pick',0],35:['pick',0],36:['pick',0],37:['pick',0],38:['pick',0],39:['pick',0],40:['pick',0],41:['pick',0],42:['pick',0],43:['none',99],44:['pick',0],45:['pick',0],46:['pick',0],47:['pick',0],48:['pick',0],49:['pick',0],50:['axe',0],51:['axe',0],52:['axe',0],53:['axe',0],54:['axe',0],55:['pick',0],56:['pick',0],57:['pick',0]
};
// 114 카탈로그 합금 저장 덩어리(529~536): 앞 4종(철빛~흑철) tier2/3, 수정 4종(해왕~흑진주) tier4(최고 등급)
const ALLOY_BLOCK_TIER={529:2,530:2,531:3,532:3,533:4,534:4,535:4,536:4};
const _mineRuleCache=new Map();
function mineRule(t){
 let r=_mineRuleCache.get(t);if(r)return r;
 if(!Number.isInteger(t)||t<=0||t===11||t===43)r={tool:'none',tier:99,unbreakable:t===11||t<=0||t>9999,hard:1};
 else if(isDoor(t))r={tool:'axe',tier:0,hard:.8};
 else if(EXTRA_BLOCKS.has(t)){
  const b=EXTRA_BLOCKS.get(t);let tool=b.tool==='pick'?'pick':b.tool==='axe'?'axe':'none';let tier=0;
  if(ALLOY_BLOCK_TIER[t]!==undefined)tier=ALLOY_BLOCK_TIER[t];
  else if(t>=300&&t<=359)tier=1; // 114 석재 건축 10종(다듬은 판·기둥·난간·격자 포함): 석재 계열 → tier1
  r={tool,tier,hard:b.hard};
 }else{
  const e=BASE_MINE[t]||['pick',0];r={tool:e[0],tier:e[1],hard:hardness(t)};
 }
 _mineRuleCache.set(t,r);return r;
}
function toolTierOf(id){if(!toolMeta[id])return 0;if(toolMeta[id].type==='pick')return PICK_TIER[id]||1;return 1}
function mineAccess(t,id){ // ok=빠른 채굴+드롭 가능(티어0은 항상 드롭). preferred=계열은 맞지만 티어 미달일 수 있음
 const rule=mineRule(t);if(rule.unbreakable||rule.tier>=99)return {ok:false,unbreakable:true,rule};
 const has=!!toolMeta[id]&&(mode==='creative'||bagCount(id)>0);const cls=has?toolMeta[id].type:null;const tier=has?toolTierOf(id):0;
 if(rule.tier===0)return {ok:true,soft:true,cls,tier,rule,preferred:has&&cls===rule.tool};
 return {ok:has&&cls===rule.tool&&tier>=rule.tier,cls,tier,rule,preferred:has&&cls===rule.tool};
}
function mineHint(t){const r=mineRule(t);if(r.tool==='pick')return (MINE_TIER_NAMES[r.tier]||'더 좋은 곡괭이')+' 이상이 필요해요 — 아이템이 나오지 않았어요';if(r.tool==='axe')return '도끼가 필요해요 — 아이템이 나오지 않았어요';if(r.tool==='shovel')return '삽이 필요해요 — 아이템이 나오지 않았어요';return '적합한 도구가 필요해요 — 아이템이 나오지 않았어요'}
function toolSpeed(t,id){
 if(mode==='creative')return 50;
 const rule=mineRule(t);if(rule.unbreakable||rule.tier>=99)return 0;
 const acc=mineAccess(t,id),a=toolMeta[id],has=!!a&&bagCount(id)>0;
 if(rule.tier===0)return (has&&acc.cls===rule.tool)?a.speed:1;
 if(acc.ok)return a.speed*(1+(acc.tier-rule.tier)*.10); // 적합 도구+충족 티어: 티어가 높을수록 가속
 return (acc.preferred?a.speed:1)*.25; // 티어 미달 또는 맨손·부적합 도구: 4배 느림
}
function mineBlock(h){let id=currentItem(),t=h.t,k=index(h.x,h.y,h.z);const rule=mineRule(t);
 if(t===43){toast('피스톤 본체를 채굴하세요.');return false}
 if(h.y===0||rule.unbreakable||rule.tier>=99){if(mode==='survival'&&h.y===0)toast('기반암은 부술 수 없어요 — 채굴할 수 없습니다.');return false}
 if(isDoor(t)){const ds=doorParts(h.x,h.y,h.z,t);if(mode==='survival'){addItem(isMotorDoor(t)?40:26);wear(id)}for(const part of ds)edit(h.x,part.y,h.z,0);refreshBar();beep(false);return true}
 if([42,56].includes(t)){let head=nearKey(k,meta(k).dir);if(blockAt(head)===43&&meta(head).owner===k){let [x,y,z]=coords(head);edit(x,y,z,0)}}
 if(mode==='survival'&&DEVICE_MACHINE.has(t)){for(let [id2,n] of Object.entries(machineItems(k)))addItem(+id2,n)}
 if(mode==='survival'){
  const acc=mineAccess(t,id);
  if(!acc.ok){ // 티어 미달·부적합 도구: 블록은 부서지지만 아이템 드롭 0 (내구도는 소모)
   if(edit(h.x,h.y,h.z,0)){delete farm[k];let above=get(h.x,h.y+1,h.z);if([20,21].includes(above)){edit(h.x,h.y+1,h.z,0);delete farm[index(h.x,h.y+1,h.z)]}if(toolMeta[id]&&bagCount(id))wear(id);refreshBar();beep(false);toast(mineHint(t));return true}
   return false
  }
  let drop=({1:2,13:13,14:113,20:114,21:115,24:112,27:26,29:28,41:40,53:52})[t]||t;if(t===21){addItem(114,2);goals.farm=true}if(t===6||t===12){if(Math.random()<.45)addItem(116);if(Math.random()<.25)addItem(114)}if(t===5)goals.wood=true;if([13,14,24].includes(t))goals.ore=true;if(t===23){let k=index(h.x,h.y,h.z);for(const [item,n] of Object.entries(storage[k]||{}))addItem(+item,n);delete storage[k]}addItem(drop);wear(id)
 }
 if(edit(h.x,h.y,h.z,0)){delete farm[index(h.x,h.y,h.z)];let above=get(h.x,h.y+1,h.z);if([20,21].includes(above)){edit(h.x,h.y+1,h.z,0);delete farm[index(h.x,h.y+1,h.z)]}refreshBar();beep(false);return true}return false
}
function tryUse(h){let id=currentItem(),has=mode==='creative'||bagCount(id)>0;
 const force=(keys.has('ShiftLeft')||keys.has('ShiftRight')||placeOnly)&&isPlaceable(id);if(force){if(has&&h?.prev)placeWorkshopBlock(h.prev,id);else toast('배치할 재료가 없거나 공간이 없습니다.');return true}
 let resident=targetResident(h);if(resident){tradeTarget=resident;openInventory('trade');return true}
 const wolfMob=targetMob(h);if(wolfMob&&wolfMob.kind==='wolf'){interactWolf(wolfMob);return true}
 if(h&&isManualDoor(h.t)){toggleDoor(h.x,h.y,h.z);beep(true);return true}if(h&&DYNAMIC.has(h.t)&&useDevice(h))return true;
 if(has&&foodValues[id]&&mode==='survival'){if(hunger>=20){toast('이미 배가 부릅니다.');return true}take(id);hunger=Math.min(20,hunger+foodValues[id]);refreshBar();syncHUD();beep(true);return true}
 if(has&&id===121){if(mode==='survival'){let chosen=Object.keys(dur).map(Number).find(i=>dur[i]<toolMeta[i].max);if(chosen){take(id);dur[chosen]=toolMeta[chosen].max;toast(itemLabel(chosen)+' 수리 완료');refreshBar()}else toast('수리할 도구가 없어요.')}return true}
 if(has&&(id===108||EXTRA_ITEMS.get(id)?.armor)){if(mode==='survival'){armor=!armor;toast('방어구 '+(armor?'착용':'해제'))}return true}
 if(has&&id===122){let e=eye(),f=basis().f;for(let dist=0;dist<6;dist+=.18){let x=Math.floor(e[0]+f[0]*dist),y=Math.floor(e[1]+f[1]*dist),z=Math.floor(e[2]+f[2]*dist),t=get(x,y,z);if(t===11){edit(x,y,z,0);if(mode==='survival'){take(122);addItem(123);mcPutInSelected(123)}refreshBar();beep(true);return true}if(solid(t))break}toast('물 표면을 겨냥하세요.');return true}
 if(has&&id===123&&h?.prev){let {x,y,z}=h.prev;if(edit(x,y,z,11)){enqueueWater(x,y,z,0);if(mode==='survival'){take(123);addItem(122);mcPutInSelected(122)}refreshBar()}return true}
 if(has&&EXTRA_ITEMS.get(id)?.action){useExtraItem(id);return true}
 if(!h)return true;

 if(h.t===16||h.t===17){openInventory('craft');return true}if(h.t===23){openInventory('chest');return true}
 if(h.t===25){home={x:h.x+.5,y:h.y+1.02,z:h.z+.5};if(isNight()){clock=Math.floor(clock/480+1)*480+28;hp=Math.min(20,hp+5);mobs=mobs.filter(m=>!m.hostile);toast('휴식 완료 · 아침이 밝았어요.')}else toast('휴식 자리 등록 · 밤에 잠들 수 있습니다.');save(true);return true}
 if(has&&toolMeta[id]?.type==='hoe'&&[1,2].includes(h.t)&&!get(h.x,h.y+1,h.z)){edit(h.x,h.y,h.z,19);wear(id);return true}
 if(has&&id===114&&h.t===19&&get(h.x,h.y+1,h.z)===0){let y=h.y+1;if(edit(h.x,y,h.z,20)){farm[index(h.x,y,h.z)]=playSeconds+38;if(mode==='survival')take(id);refreshBar();beep(true)}return true}
 if(!has){toast('보유한 재료가 없습니다. 가방에서 확인하세요.');return true}
 if(isPlaceable(id)&&h.prev)placeWorkshopBlock(h.prev,id);
 return true
}
function targetMob(block){let e=eye(),f=basis().f,best=null,min=block?Math.hypot(block.x+.5-e[0],block.y+.5-e[1],block.z+.5-e[2])+.3:5.2;for(const m of mobs){let p=[m.x-e[0],m.y+(m.hostile?.75:.55)-e[1],m.z-e[2]],a=p[0]*f[0]+p[1]*f[1]+p[2]*f[2];if(a<0||a>min||a>5)continue;let d=Math.hypot(p[0]-a*f[0],p[1]-a*f[1],p[2]-a*f[2]);if(d<(m.hostile?.69:.7)){best=m;min=a}}return best}
function hitMob(m){if(attackCD>0)return;attackCD=.44;let id=currentItem(),d=mode==='creative'?20:bagCount(id)?toolMeta[id]?.damage||2:2;m.hp-=d;m.hurt=.25;m.flee=5;wear(id);beep(false);if(m.hostile)alertWolves(m);if(m.hp<=0){mobs=mobs.filter(n=>n!==m);if(mode==='survival'){if(m.kind==='wolf'){if(!m.tamed)addItem(955,1+Math.floor(Math.random()*2))}else addItem(m.hostile?113:117,m.hostile?1:2);if(m.hostile)goals.combat=true;refreshBar()}toast(m.hostile?'밤등불 격퇴':m.kind==='wolf'?'늑대 사냥 · 뼈 획득':'자원 획득')}}
function mining(dt){if(!miningHeld){if(mineProgress>0)mineProgress=Math.max(0,mineProgress-dt*.3);$('mining').style.opacity=0;return}let h=pick(),mob=targetMob(h);if(mob){hitMob(mob);mineProgress=0;$('mining').style.opacity=0;return}if(!h||h.y===0){mineKey='';mineProgress=0;$('mining').style.opacity=0;return}if(mode==='survival'){const mr=mineRule(h.t);if(mr.unbreakable){const uk='unbreak:'+h.t;if(mineKey!==uk){mineKey=uk;toast('기반암은 부술 수 없어요 — 채굴할 수 없습니다.')}mineProgress=0;$('mining').style.opacity=0;return}}let k=index(h.x,h.y,h.z)+':'+h.t;if(k!==mineKey){mineKey=k;mineProgress=0}mineProgress+=dt*toolSpeed(h.t,currentItem())/hardness(h.t);$('mining').style.opacity=1;$('mineFill').style.width=clamp(mineProgress*100,0,100)+'%';if(mineProgress>=1){mineBlock(h);mineProgress=0;mineKey=''}}
function startMining(){miningHeld=true;if(mode==='creative'){let h=pick(),mob=targetMob(h);if(mob)hitMob(mob);else if(h&&h.y>0)mineBlock(h);attackCD=.16}else mining(.10)}
function stopMining(){miningHeld=false}
function enqueueWater(x,y,z,l){let k=index(x,y,z);if(!inb(x,y,z)||l>5||fluidQueue.length>150||fluidLevel[k]!=null&&fluidLevel[k]<=l)return;fluidLevel[k]=l;fluidQueue.push({x,y,z,l})}
function flowWater(){let n=Math.min(10,fluidQueue.length);while(n--){let {x,y,z,l}=fluidQueue.shift();if(get(x,y,z)!==11)continue;if(y>1&&get(x,y-1,z)===0){edit(x,y-1,z,11);enqueueWater(x,y-1,z,l);continue}if(l>=5)continue;for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){if(inb(x+dx,y,z+dz)&&get(x+dx,y,z+dz)===0){edit(x+dx,y,z+dz,11);enqueueWater(x+dx,y,z+dz,l+1)}}}}
function buildRuins(){const sp=spawnPoint();for(let q=0;q<3;q++){let a=q*TAU/3+hash(q,999,seed)*.8,x=Math.round(40+Math.cos(a)*20),z=Math.round(40+Math.sin(a)*20),y=height(x,z)+1;if(y<SEA+2||Math.hypot(x-sp.x,z-sp.z)<8||y>H-6)continue;for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){raw(x+dx,y-1,z+dz,7);for(let dy=0;dy<4;dy++)raw(x+dx,y+dy,z+dz,0)}for(let dx of [-2,2])for(let dz of [-2,2])for(let dy=0;dy<3;dy++)raw(x+dx,y+dy,z+dz,7);for(let dx=-2;dx<=2;dx++)raw(x+dx,y+2,z-2,8);raw(x,y,z,23);raw(x+1,y,z-1,18);let k=index(x,y,z);if(edits[k]!==0&&storage[k]==null)storage[k]={116:3,112:3,13:2,114:2};}}
function caveNoise(x,y,z){return noise(x/7+y*.31,z/7-y*.16,seed^0xa984)}
function underground(){for(let z=1;z<W-1;z++)for(let x=1;x<W-1;x++){let h=height(x,z);groundCache[x+z*W]=h;for(let y=1;y<h-2;y++){if(get(x,y,z)!==3)continue;let n=caveNoise(x,y,z),v=hash(x+y*173,z,seed^0x777);if(y>2&&y<h-4&&n>.76)raw(x,y,z,0);else if(v>.963)raw(x,y,z,y<8&&v>.987?14:13);else if(v<.025)raw(x,y,z,24)}}
 // Walkable sloping mine mouths cut from different hills into branching caverns.
 const sp=spawnPoint();for(let i=0;i<5;i++){let a=i*TAU/5+hash(i,9,seed)*.6,sx=Math.round(40+Math.cos(a)*17),sz=Math.round(40+Math.sin(a)*17),base=height(sx,sz);if(base<9)continue;let heading=Math.atan2(40-sz,40-sx);for(let k=0;k<16;k++){let x=Math.round(sx+Math.cos(heading)*k),z=Math.round(sz+Math.sin(heading)*k),y=Math.max(3,base-1-Math.floor(k*.62));for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(let dy=0;dy<=2;dy++)if(inb(x+dx,y+dy,z+dz)&&Math.hypot(x+dx-sp.x,z+dz-sp.z)>4&&y+dy>0)raw(x+dx,y+dy,z+dz,0);if(k>2&&k%4===0)raw(x+2,y+1,z,13)}}
}
function worldLights(){lamps.clear();fluidQueue=[];fluidLevel={};for(let i=0;i<vox.length;i++)if([18,29,30].includes(vox[i])||EXTRA_BLOCKS.get(vox[i])?.glow)lamps.add(i)}
function lightData(){let out=[];for(let i of lamps){let x=i%W,z=Math.floor(i/W)%W,y=Math.floor(i/(W*W)),d=(x-player.x)**2+(y-player.y)**2+(z-player.z)**2;if(d<256)out.push([x+.5,y+.55,z+.5,d])}out.sort((a,b)=>a[3]-b[3]);for(let i=0;i<6;i++)lampPoints.set(out[i]?out[i].slice(0,3):[-90,-90,-90],i*3);return lampPoints}
function surface(x,z){x=Math.floor(x);z=Math.floor(z);if(x<0||x>=W||z<0||z>=W)return 0;for(let y=H-2;y>0;y--)if(solid(get(x,y,z))&&!isDoor(get(x,y,z))&&![5,6,12,20,21,26,27,28,29].includes(get(x,y,z))&&!solid(get(x,y+1,z))&&!solid(get(x,y+2,z)))return y+1;return 0}
function mobSpawn(hostile){for(let i=0;i<25;i++){let a=Math.random()*TAU,r=hostile?10+Math.random()*9:5+Math.random()*19,x=clamp(player.x+Math.cos(a)*r,2,W-3),z=clamp(player.z+Math.sin(a)*r,2,W-3),y=surface(x,z);if(y<=SEA+1||get(Math.floor(x),y,Math.floor(z))!==0)continue;mobs.push({x,z,y:y+.02,yaw:Math.random()*TAU,hp:hostile?12:8,hostile,turn:Math.random()*3,hurt:0,flee:0,phase:Math.random()*TAU});return}}
// ===== 늑대(Wolf) & 길들이기(Taming) =====
const WOLF_MAX=20,WOLF_OWNER_MAX=10,WOLF_WILD_CAP=4;
const WOLF_COLLARS=[{name:'붉은 목줄',tile:WOLF_TILE_BASE},{name:'금빛 목줄',tile:WOLF_TILE_BASE+1},{name:'푸른 목줄',tile:WOLF_TILE_BASE+2},{name:'초록 목줄',tile:WOLF_TILE_BASE+3}];
let ownerHash=0;
function wolfOwnerToken(){if(ownerHash)return ownerHash;const j=NET.join||{};const s=String(j.user_id||j.nickname||'guest');let h=7;for(let i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))>>>0;ownerHash=(h%900000)+100000;return ownerHash}
function wildWolfCount(){return mobs.filter(m=>m.kind==='wolf'&&!m.tamed).length}
function tamedWolves(){return mobs.filter(m=>m.kind==='wolf'&&m.tamed)}
function makeWolf(x,z,opts={}){let y=surface(x,z);if(y<=0)y=SEA+2;const m={x,z,y:y+.02,yaw:opts.yaw!==undefined?opts.yaw:Math.random()*TAU,hp:WOLF_MAX,maxHp:WOLF_MAX,hostile:false,kind:'wolf',tamed:false,sit:false,collar:0,owner:wolfOwnerToken(),turn:Math.random()*3,hurt:0,flee:0,phase:Math.random()*TAU,love:0,smoke:0,target:null,atk:0,tele:0,alert:0};return Object.assign(m,opts)}
function nearTree(x,z){for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){const ix=clamp(x+dx,0,W-1),iz=clamp(z+dz,0,W-1),sy=surface(ix+.5,iz+.5);if(sy>0&&[5,12,6].includes(get(ix,Math.min(H-1,sy+2),iz)))return true}return false}
function mobSpawnWolf(){for(let i=0;i<30;i++){let a=Math.random()*TAU,r=10+Math.random()*21,x=clamp(player.x+Math.cos(a)*r,3,W-4),z=clamp(player.z+Math.sin(a)*r,3,W-4),ix=Math.floor(x),iz=Math.floor(z),y=surface(x,z);if(y<=SEA+1||get(ix,y,iz)!==0||get(ix,y+1,iz)!==0)continue;const g=get(ix,y-1,iz);if(g!==1&&g!==2)continue;if(hash(ix,iz,seed^4242)>.40&&!nearTree(ix,iz))continue;mobs.push(makeWolf(x,z));return true}return false}
function restorePendingWolves(){if(!pendingTamed.length)return;const list=pendingTamed;pendingTamed=[];for(const w of list){if(!Number.isFinite(w.x)||!Number.isFinite(w.z))continue;const m=makeWolf(w.x,w.z,{yaw:w.yaw,hp:w.hp,maxHp:WOLF_MAX,owner:w.owner||wolfOwnerToken(),tamed:true,sit:!!w.sit,collar:w.collar||0});if(Number.isFinite(w.y))m.y=w.y;mobs.push(m)}}
function feedWolf(m,id){const heal=foodValues[id]||0;if(!heal)return false;const before=m.hp;m.hp=Math.min(m.maxHp||WOLF_MAX,m.hp+Math.max(3,heal));m.love=1.2;m.hurt=0;if(mode==='survival')take(id,1);refreshBar();beep(true);save(true);toast('늑대에게 먹이를 줬어요 · 체력 '+Math.round(m.hp)+'/'+(m.maxHp||WOLF_MAX)+(m.hp>before?' (+'+Math.round(m.hp-before)+')':''));return true}
function tameWolf(m){if(m.tamed)return true;if(mode==='survival'&&bagCount(955)<=0){toast('길들이려면 뼈가 필요해요.');return true}
 if(mode==='survival')take(955,1);refreshBar();
 if(Math.random()<.4){m.tamed=true;m.sit=false;m.collar=0;m.owner=wolfOwnerToken();m.maxHp=WOLF_MAX;m.hp=Math.max(m.hp,8);m.love=1.5;m.smoke=0;m.target=null;goals.tame=true;toast('늑대를 길들였어요! 빈 손으로 우클릭하면 앉기/따라오기');beep(true);save(true)}
 else{m.smoke=1.1;m.flee=2.5;toast('아직 경계하고 있어요 · 뼈를 조금 더 줘 보세요');beep(false);save(true)}
 return true}
function interactWolf(m){const id=currentItem(),has=mode==='creative'||bagCount(id)>0;
 if(!m.tamed){if(id===955&&has)return tameWolf(m);toast('야생 늑대가 경계합니다 · 뼈(🦴)를 들고 우클릭해 길들이세요.');return true}
 if(has&&foodValues[id]&&m.hp<(m.maxHp||WOLF_MAX))return feedWolf(m,id);
 m.sit=!m.sit;m.target=null;if(!m.sit)m.alert=0;toast(m.sit?'늑대가 앉았어요':'늑대가 일어나 따라옵니다');save(true);return true}
function alertWolves(target){if(!target||!target.hostile)return;for(const w of tamedWolves()){const d=Math.hypot(w.x-player.x,w.z-player.z);if(d<18){w.target=target;w.sit=false;w.alert=9}}}
function hurtMobBy(m,d){if(!m||m.dead)return;m.hp-=d;m.hurt=.25;m.flee=5;beep(false);if(m.hp<=0){mobs=mobs.filter(n=>n!==m);if(mode==='survival'){if(m.hostile){addItem(113,1);goals.combat=true}else if(m.kind==='wolf'){if(!m.tamed)addItem(955,1+Math.floor(Math.random()*2))}else addItem(117,2);refreshBar()}toast(m.hostile?'밤등불 격퇴':m.kind==='wolf'?'늑대 사냥': '자원 획득')}}
function updateWolf(m,dt){
 const dxo=player.x-m.x,dzo=player.z-m.z,do_=Math.hypot(dxo,dzo);
 if(!m.tamed){let speed=.9;if(m.flee>0){m.yaw=Math.atan2(-dxo,-dzo);speed=3.2}else if(m.turn<0){m.turn=1.5+Math.random()*4;m.yaw+=Math.random()*2-1;speed=.55}
  let nx=m.x+Math.sin(m.yaw)*speed*dt,nz=m.z+Math.cos(m.yaw)*speed*dt,ny=surface(nx,nz);const keep=Math.hypot(nx-player.x,nz-player.z)>.9;
  if(ny>SEA&&Math.abs(ny-m.y)<1.4&&keep){m.x=nx;m.z=nz;m.y=mix(m.y,ny,Math.min(1,dt*9))}else m.yaw+=Math.PI*.7;
  if(do_>52)m.dead=true;return}
 if(m.atk>0)m.atk-=dt;if(m.alert>0)m.alert-=dt;
 let t=m.target;if(t&&(t.dead||!mobs.includes(t))){t=m.target=null}
 if(t&&Math.hypot(t.x-m.x,t.z-m.z)>22){t=m.target=null}
 if(t){const dx=t.x-m.x,dz=t.z-m.z,d=Math.hypot(dx,dz);m.yaw=Math.atan2(dx,dz);if(d>1.2){const sp=4.1,nx=m.x+Math.sin(m.yaw)*sp*dt,nz=m.z+Math.cos(m.yaw)*sp*dt,ny=surface(nx,nz);if(ny>SEA&&Math.abs(ny-m.y)<2.2){m.x=nx;m.z=nz;m.y=mix(m.y,ny,Math.min(1,dt*10))}}
  if(d<1.6&&Math.abs(t.y-m.y)<2&&m.atk<=0){m.atk=1.0;m.hurt=.08;hurtMobBy(t,4);if(!mobs.includes(t))m.target=null}return}
 if(m.sit)return;
 if(do_>26){let found=null;for(let i=0;i<24;i++){const a=Math.random()*TAU,r=1.2+Math.random()*2.2,x=clamp(player.x+Math.cos(a)*r,2,W-3),z=clamp(player.z+Math.sin(a)*r,2,W-3),y=surface(x,z);if(y>SEA+1&&get(Math.floor(x),y,Math.floor(z))===0&&get(Math.floor(x),y+1,Math.floor(z))===0&&Math.abs(y-player.y)<3.5){found={x,z,y}}}
  if(found){m.x=found.x;m.z=found.z;m.y=found.y+.02;m.yaw=Math.atan2(player.x-m.x,player.z-m.z)}return}
 if(do_>2.1){const sp=do_>7?4.0:2.1;m.yaw=Math.atan2(dxo,dzo);let nx=m.x+Math.sin(m.yaw)*sp*dt,nz=m.z+Math.cos(m.yaw)*sp*dt,ny=surface(nx,nz);
  if(ny>SEA&&Math.abs(ny-m.y)<1.6&&Math.hypot(nx-player.x,nz-player.z)>1.25){m.x=nx;m.z=nz;m.y=mix(m.y,ny,Math.min(1,dt*9))}}
}
function updateMobs(dt){mobTimer-=dt;if(mobTimer<=0){mobTimer=3;if(mobs.filter(m=>!m.hostile&&m.kind!=='wolf').length<13)mobSpawn(false);if(wildWolfCount()<WOLF_WILD_CAP)mobSpawnWolf();if(isNight()&&mode==='survival'&&mobs.filter(m=>m.hostile).length<8)mobSpawn(true)}if(!isNight())mobs=mobs.filter(m=>!m.hostile);
 const rdV=rdMeters()+CS;
 for(let m of mobs){let dx=player.x-m.x,dz=player.z-m.z,dist=Math.hypot(dx,dz);m.hurt=Math.max(0,m.hurt-dt);m.flee=Math.max(0,m.flee-dt);m.love=Math.max(0,(m.love||0)-dt);m.smoke=Math.max(0,(m.smoke||0)-dt);m.turn-=dt;
  if(m.kind==='wolf'){updateWolf(m,dt);continue}
  if(dist>rdV){if(dist>46)m.dead=true;continue}
  let speed=.75;if(m.hostile&&dist<20&&mode==='survival'){m.yaw=Math.atan2(dx,dz);speed=1.8;if(dist<1.65&&Math.abs(player.y-m.y)<1.5){damage(2,'밤등불에게 습격당함');alertWolves(m)}}else if(m.flee>0){m.yaw=Math.atan2(-dx,-dz);speed=2.5}else if(m.turn<0){m.turn=1.5+Math.random()*4;m.yaw+=Math.random()*2-1;speed=.6}let nx=m.x+Math.sin(m.yaw)*speed*dt,nz=m.z+Math.cos(m.yaw)*speed*dt,ny=surface(nx,nz);if(ny>SEA&&Math.abs(ny-m.y)<1.35&&Math.hypot(nx-player.x,nz-player.z)>.6){m.x=nx;m.z=nz;m.y=mix(m.y,ny,Math.min(1,dt*9))}else m.yaw+=Math.PI*.75;if(dist>46)m.dead=true}mobs=mobs.filter(m=>!m.dead)}
const mobbuf=gl.createBuffer();
function modelBox(data,m,x,y,z,w,h,d,tile,phase=0){let sn=Math.sin(m.yaw),cs=Math.cos(m.yaw),uvs=tileUV(tile);for(let f of faces)for(let k of [0,1,2,0,2,3]){let v=f.v[k],xx=x+v[0]*w,zz=z+v[2]*d;data.push(m.x+xx*cs+zz*sn,m.y+y+v[1]*h+phase,m.z-xx*sn+zz*cs,...uvs[k],m.hurt>0?1.4:f.l,m.hostile&&tile===35?2:0)}}
function drawWolf(data,m,time){
 const sit=!!m.sit,tamed=!!m.tamed,ratio=clamp(m.hp/(m.maxHp||WOLF_MAX),0,1),ph=m.phase||0,coat=WOLF_TILE_BASE+4,dark=WOLF_TILE_BASE+5,light=WOLF_TILE_BASE+6;
 const swing=Math.sin(time*(m.tamed?7:9)+ph);
 const bodyY=sit?.20:.30;
 modelBox(data,m,-.22,bodyY-(sit?.08:0),-.42,.44,.42,.80,coat);
 if(sit)modelBox(data,m,-.20,bodyY,-.16,.40,.36,.32,coat);
 modelBox(data,m,-.20,.36-(sit?.06:0),.28,.40,.44,.26,coat);
 const hy=sit?.60:.64;
 modelBox(data,m,-.18,hy,.36,.36,.34,.34,dark);
 modelBox(data,m,-.10,hy-.08,.68,.20,.16,.20,light);
 modelBox(data,m,-.04,hy+.02,.86,.08,.06,.05,dark);
 modelBox(data,m,-.165,hy+.32,.38,.10,.16,.10,dark);modelBox(data,m,.065,hy+.32,.38,.10,.16,.10,dark);
 modelBox(data,m,-.10,hy+.10,.70,.05,.05,.025,19);modelBox(data,m,.05,hy+.10,.70,.05,.05,.025,19);
 for(const [i,j] of [[-1,-1],[1,-1],[-1,1],[1,1]]){const front=j>0;if(sit&&!front)continue;const sw=(i*j>0?swing:-swing)*(sit?0:.035);modelBox(data,m,i*.16-.065,.02,j*.30-.065+sw,.13,sit?.26:.34,.13,front?light:coat)}
 const tailY=sit?.10:(.48-(1-ratio)*.30)+Math.sin(time*5+ph)*(m.tamed?.03:.05);
 modelBox(data,m,-.065,tailY-.07,-.66-(sit?.12:0),.13,.14,.34,coat);
 if(tamed){const c=WOLF_COLLARS[m.collar||0]||WOLF_COLLARS[0];modelBox(data,m,-.225,.49-(sit?.06:0),.27,.45,.13,.15,c.tile)}
 if(m.love>0){const ly=1.20+Math.sin(time*6+ph)*.07;modelBox(data,m,-.145,ly,.44,.095,.095,.05,WOLF_TILE_BASE);modelBox(data,m,-.05,ly,.44,.095,.095,.05,WOLF_TILE_BASE);modelBox(data,m,-.10,ly-.075,.44,.10,.10,.05,WOLF_TILE_BASE)}
 if(m.smoke>0){for(let i=0;i<4;i++){const sy=.55+i*.22+Math.sin(time*4+i)*.05;modelBox(data,m,-.10+Math.sin(time*3+i)*.18,sy,.22,.12,.12,.12,14)}}
}
function drawMobs(time){if(!mobs.length)return;let data=[];const rdc=rdMeters()+CS;for(let m of mobs){if(Math.hypot(m.x-player.x,m.z-player.z)>rdc)continue;
 if(m.kind==='wolf'){drawWolf(data,m,time);continue}
 if(m.hostile){let b=Math.sin(time*3+m.phase)*.12+.17;modelBox(data,m,-.32,.2,-.32,.64,.65,.64,34,b);modelBox(data,m,-.25,.86,-.25,.5,.12,.5,36,b);modelBox(data,m,-.19,.39,.31,.38,.18,.10,35,b);for(let i of [-1,1]){modelBox(data,m,i*.40-.09,.27,-.18,.18,.43,.36,34,b);modelBox(data,m,i*.20-.06,.03,-.06,.12,.24,.12,36,b)}}else{modelBox(data,m,-.32,.25,-.46,.64,.52,.92,32);modelBox(data,m,-.25,.52,.37,.5,.43,.43,33);modelBox(data,m,-.17,.53,.77,.34,.18,.16,32);for(let i of [-1,1]){modelBox(data,m,i*.20-.07,.88,.43,.14,.22,.17,32);modelBox(data,m,i*.18-.04,.78,.79,.08,.08,.025,34);for(let j of [-1,1])modelBox(data,m,i*.22-.075,.02,j*.28-.07,.15,.27+Math.sin(time*7+m.phase+i*j)*.04,.15,33)}modelBox(data,m,-.09,.37,-.62,.18,.2,.22,32)}}if(!data.length)return;gl.bindBuffer(gl.ARRAY_BUFFER,mobbuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);attrib(ws.p,3,28,0);attrib(ws.uv,2,28,12);attrib(ws.light,1,28,20);attrib(ws.water,1,28,24);gl.drawArrays(gl.TRIANGLES,0,data.length/7)}
function updateFrontier(dt){fluidTimer+=dt;if(fluidTimer>.22){fluidTimer=0;flowWater()}playSeconds+=dt;clock+=dt;damageCD=Math.max(0,damageCD-dt);attackCD=Math.max(0,attackCD-dt);if(weatherTimer<=0){weather=weather==='rain'?'clear':Math.random()>.45?'rain':'clear';weatherTimer=65+Math.random()*140}else weatherTimer-=dt;
 if(mode==='survival'){const submerged=get(Math.floor(player.x),Math.floor(player.y+1.58),Math.floor(player.z))===11;air=clamp(air+(submerged?-1.5:4)*dt,0,10);if(air<=0){drownCD-=dt;if(drownCD<=0){damage(2,'수중 호흡 부족');drownCD=1.4}}else drownCD=0;let moving=keys.has('KeyW')||keys.has('KeyA')||keys.has('KeyS')||keys.has('KeyD')||Math.hypot(joy.x,joy.y)>.1;foodTimer+=dt*(moving&&keys.has('ShiftLeft')?2.8:moving?1.3:.45);if(foodTimer>=20){hunger=Math.max(0,hunger-1);foodTimer=0}healTimer+=dt;if(healTimer>5){healTimer=0;if(hunger>=16&&hp<20){hp=Math.min(20,hp+1);hunger=Math.max(0,hunger-.6)}else if(hunger<=0)damage(1,'허기')}}mining(dt);updateMobs(dt);
 for(const [k,ready] of Object.entries(farm)){let i=+k;if(vox[i]!==20){delete farm[k];continue}if(playSeconds>=ready){let x=i%W,z=Math.floor(i/W)%W,y=Math.floor(i/(W*W));edit(x,y,z,21);delete farm[k]}}
 autoTimer+=dt;if(autoTimer>18){autoTimer=0;save(true)}}

// Pulse-workshop expansion: original copper-wave circuit simulation and coastal settlement.
const DIRS=[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0]], SIX=[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0],[0,1,0],[0,-1,0]];
const CIRCUITS=new Set([28,29,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,55,56,57,...Array.from({length:16},(_,i)=>216+i)]);
const ORIENTED=new Set([34,35,36,37,38,42,44,47,48,50,51,52,53,55,56,57]);
const GATES=new Set([34,35,36,37,38]);
const SOURCES=new Set([28,29,32,33,45,46,47]);
const DYNAMIC=new Set([...CIRCUITS,50,51,52,53,54]);
const DEVICE_MACHINE=new Set([44,55,57]);
const IMMUTABLE_PUSH=new Set([...DYNAMIC,11,16,17,18,23,25,26,27,30,20,21,...Array.from({length:32},(_,i)=>200+i)]);
let cmeta={}, circuit=new Set(), cRuntime=new Map(), signal=new Map(),wireSignal=new Map(), consumerPower=new Map(),circuitClock=0,logicTick=0,cMeshDirty=true,cMeshCount=0,placeOnly=false,deviceTarget=null,tradeTarget=null,settlement=null,residents=[],residentTick=0,villageMapDirty=true,mapImage=null,beacons=[],pendingTamed=[];
const cbuf=gl.createBuffer();
function coords(k){return [k%W,Math.floor(k/(W*W)),Math.floor(k/W)%W]}
function keyAt(x,y,z){return inb(x,y,z)?index(x,y,z):-1}
function nearKey(k,d){let [x,y,z]=coords(k),[a,b,c]=SIX[d];return keyAt(x+a,y+b,z+c)}
function blockAt(k){return k>=0?vox[k]:0}
function facing(){const f=basis().f;return Math.abs(f[0])>Math.abs(f[2])?f[0]>0?1:3:f[2]>0?2:0}
function meta(k){let m=cmeta[k];if(!m||typeof m!=='object'||Array.isArray(m))m=cmeta[k]={};m.dir=Number.isInteger(m.dir)?((m.dir%4)+4)%4:0;return m}
function runtime(k){if(!cRuntime.has(k))cRuntime.set(k,{out:false,input:false,desired:false,due:0,last:null,pulse:0});return cRuntime.get(k)}
function resetWorkshop(){cmeta={};circuit.clear();cRuntime.clear();signal.clear();wireSignal.clear();consumerPower.clear();circuitClock=0;logicTick=0;cMeshDirty=true;settlement=null;residents=[];deviceTarget=tradeTarget=null;placeOnly=false;residentTick=0;villageMapDirty=true;mapImage=null;pendingTamed=[]}
function loadWorkshop(f){if(!f)return;let saved=f.workshop;if(!saved||typeof saved!=='object')return;let boneLoad=0;for(const [k,v] of Object.entries(saved.meta||{})){if(!v||typeof v!=='object'||Array.isArray(v))continue;const kk=+k;
if(Number.isInteger(kk)&&kk>=230389&&kk<230400){if(v.text==='@BONE'){boneLoad=clamp(Math.floor(Number(v.until)||0),0,999999)}else if(typeof v.text==='string'&&v.text.startsWith('@W')){try{const rec=JSON.parse(v.text.slice(2));if(Array.isArray(rec)&&rec.length>=7&&rec.slice(0,6).every(Number.isFinite))pendingTamed.push({x:rec[0],y:rec[1],z:rec[2],yaw:rec[3],hp:clamp(rec[4],1,WOLF_MAX),owner:Math.round(rec[6])||wolfOwnerToken(),sit:!!v.on,collar:Number.isInteger(v.dir)?((v.dir%4)+4)%4:0})}catch(_){}}continue}
if(Number.isInteger(kk)&&kk>=0&&kk<vox.length&&v&&typeof v==='object'&&!Array.isArray(v)){let m={dir:Number.isInteger(v.dir)?((v.dir%4)+4)%4:0,delay:clamp(Math.round(Number(v.delay)||2),1,4),period:clamp(Number(v.period)||1.2,.4,4),on:!!v.on,owner:Number.isInteger(v.owner)?v.owner:-1,extended:!!v.extended,until:clamp(Number(v.until)||0,0,1e8),text:typeof v.text==='string'?v.text.slice(0,120):''};if(v.items&&typeof v.items==='object'){m.items={};for(const [id,n] of Object.entries(v.items))if(isItem(+id)&&Number.isFinite(n)&&n>0)m.items[id]=Math.min(9999,Math.floor(n))}cmeta[k]=m}}
if(boneLoad>0){mcAddToBag(955,boneLoad);mcSyncBag()}}
function packReservedMeta(){const meta={};for(const [k,v] of Object.entries(cmeta)){if(+k>=230389)continue;meta[k]=v}
let bones=bag[955]||0;for(const box of Object.values(storage))if(box&&typeof box==='object'&&box[955])bones+=box[955];if(cursor&&cursor.id===955)bones+=cursor.n;for(const g of craftGrid)if(g&&g.id===955)bones+=g.n;bones=clamp(Math.floor(bones),0,1e8);
meta['230399']={dir:0,delay:2,period:1.2,on:false,owner:-1,extended:false,until:bones,text:'@BONE'};
let wi=0;for(const w of tamedWolves()){if(wi>=WOLF_OWNER_MAX)break;const rec=[Math.round(w.x*100)/100,Math.round(w.y*100)/100,Math.round(w.z*100)/100,Math.round((w.yaw||0)*100)/100,Math.round(w.hp*100)/100,Math.round((w.maxHp||WOLF_MAX)*100)/100,Math.round(w.owner||wolfOwnerToken())];const txt='@W'+JSON.stringify(rec);if(txt.length>120)continue;
meta[String(230389+wi)]={dir:(w.collar||0)%4,delay:2,period:1.2,on:!!w.sit,owner:(w.owner||wolfOwnerToken())%230400,extended:false,until:Math.max(0,Math.min(1e8,w.hp||1)),text:txt};wi++}return {meta}}
function workshopSave(){return packReservedMeta()}
function changedCircuit(x,y,z,old,t){
 const k=index(x,y,z);if(CIRCUITS.has(old)||CIRCUITS.has(t)){if(CIRCUITS.has(t))circuit.add(k);else circuit.delete(k);if(old!==t&&!(old===28&&t===29||old===29&&t===28||old===40&&t===41||old===41&&t===40)){cRuntime.delete(k);signal.delete(k);wireSignal.delete(k);consumerPower.delete(k)}}
 if(DYNAMIC.has(old)||DYNAMIC.has(t))cMeshDirty=true;
 if(old!==t&&!(isMotorDoor(old)&&isMotorDoor(t))&&!([28,29].includes(old)&&[28,29].includes(t))&&!([40,41].includes(old)&&[40,41].includes(t))&&!([52,53].includes(old)&&[52,53].includes(t))){if(!DYNAMIC.has(t)||old!==0&&old!==11)delete cmeta[k]}
 villageMapDirty=true;
}
function rebuildWorkshop(){circuit.clear();cRuntime.clear();signal.clear();wireSignal.clear();consumerPower.clear();for(let i=0;i<vox.length;i++){let t=vox[i];if(CIRCUITS.has(t))circuit.add(i);if(DYNAMIC.has(t)&&!isNewDoor(t))meta(i)}for(const k of Object.keys(cmeta))if(!DYNAMIC.has(vox[+k]))delete cmeta[k];cMeshDirty=true;villageMapDirty=true;logicTick=0;circuitClock=0}
function occupied(x,y,z){return x+1>player.x-.29&&x<player.x+.29&&z+1>player.z-.29&&z<player.z+.29&&y+1>player.y&&y<player.y+1.69||[...residents,...(NET.peers?.values()||[])].some(n=>Math.abs(n.x-(x+.5))<.65&&Math.abs(n.z-(z+.5))<.65&&n.y<y+1&&n.y+1.55>y)}
function emitsTo(k,dest,outputs){if(!outputs.get(k))return false;let t=blockAt(k);return GATES.has(t)||t===47?nearKey(k,meta(k).dir)===dest:true}
function sourceValue(k,t){let m=meta(k),r=runtime(k);
 if(t===29)return true;if(t===28)return false;
 if(t===32)return (m.until||0)>playSeconds;
 if(t===33){let [x,y,z]=coords(k);return Math.abs(player.x-x-.5)<.63&&Math.abs(player.z-z-.5)<.63&&player.y>=y-.08&&player.y<y+.55||[...residents,...mobs].some(n=>Math.abs(n.x-x-.5)<.65&&Math.abs(n.z-z-.5)<.65&&n.y>=y-.1&&n.y<y+.65)}
 if(t===45)return daylight()>.57;
 if(t===46)return !!m.on&&Math.floor(playSeconds/(m.period||1.2))%2===0;
 if(t===47){let rear=nearKey(k,(m.dir+2)%4),v=blockAt(rear);if(r.last!==null&&r.last!==v)r.pulse=logicTick+2;r.last=v;return r.pulse>logicTick}
 return false
}
function computeSignals(outputs){
 const wires=new Map(),q=[];
 function feed(k,p){if(blockAt(k)!==31||p<=0||(wires.get(k)||0)>=p)return;wires.set(k,p);q.push([k,p])}
 for(const [k,on] of outputs)if(on){let t=blockAt(k);if(GATES.has(t)||t===47)feed(nearKey(k,meta(k).dir),15);else for(let d=0;d<6;d++)feed(nearKey(k,d),15)}
 for(let i=0;i<q.length;i++){let [k,p]=q[i];if((wires.get(k)||0)>p)continue;for(let d=0;d<6;d++)feed(nearKey(k,d),p-1)}
 return wires
}
function fromSide(k,d,outputs,wires){let other=nearKey(k,d);return (wires.get(other)||0)>0||emitsTo(other,k,outputs)}
function anyInput(k,outputs,wires,exclude=-1){for(let d=0;d<6;d++)if(d!==exclude&&fromSide(k,d,outputs,wires))return true;return false}
function mapDiff(a,b){if(a.size!==b.size)return true;for(const [k,v] of a)if(b.get(k)!==v)return true;return false}
function openMotorDoor(k,power){let t=blockAt(k);if(!isMotorDoor(t))return;let [x,y,z]=coords(k);setDoor(x,y,z,power)}
function movePiston(k,power){
 let t=blockAt(k),m=meta(k),d=m.dir,head=nearKey(k,d);if(head<0)return;let [hx,hy,hz]=coords(head);
 if(power){if(blockAt(head)===43&&meta(head).owner===k){m.extended=true;return}if(blockAt(head)===43)return;
 let chain=[],a=head;while(a>=0&&blockAt(a)!==0){let b=blockAt(a);if(chain.length>=3||IMMUTABLE_PUSH.has(b))return;chain.push(a);a=nearKey(a,d)}
 if(a<0)return;let [ax,ay,az]=coords(a);if(occupied(ax,ay,az)||occupied(hx,hy,hz))return;
 for(let i=chain.length-1;i>=0;i--){let from=chain[i],to=nearKey(from,d),[x,y,z]=coords(to),v=blockAt(from);edit(x,y,z,v)}
 edit(hx,hy,hz,43);meta(head).dir=d;meta(head).owner=k;m.extended=true;cMeshDirty=true;
 }else if(blockAt(head)===43&&meta(head).owner===k){edit(hx,hy,hz,0);m.extended=false;if(t===56){let next=nearKey(head,d),b=blockAt(next);if(b&&!IMMUTABLE_PUSH.has(b)&&!occupied(hx,hy,hz)){let [nx,ny,nz]=coords(next);edit(hx,hy,hz,b);edit(nx,ny,nz,0)}}cMeshDirty=true}
}
function machineItems(k){let m=meta(k);if(!m.items||typeof m.items!=='object')m.items={};return m.items}
function machineAdd(k,id,n){let a=machineItems(k);a[id]=(a[id]||0)+n}
function machineTake(k,id,n){let a=machineItems(k);if((a[id]||0)<n)return false;a[id]-=n;if(a[id]<=0)delete a[id];return true}
function getStoreAt(k){let t=blockAt(k);if(t===23)return storage[k]||=(Object.create(null));if(DEVICE_MACHINE.has(t))return machineItems(k);return null}
function moveOne(from,to){if(!from||!to||from===to)return false;let id=Object.keys(from).find(id=>from[id]>0);if(!id)return false;from[id]--;if(!from[id])delete from[id];to[id]=(to[id]||0)+1;return true}
function runMachine(k,t){
 let m=meta(k),front=nearKey(k,m.dir),back=nearKey(k,(m.dir+2)%4);if(front<0)return;let [x,y,z]=coords(front),box=machineItems(k),v=blockAt(front);
 if(t===44){if(!Object.keys(box).some(id=>box[id]>0))moveOne(getStoreAt(back),box);let id=Object.keys(box).map(Number).find(i=>box[i]>0&&(i===114||isPlaceable(i)));if(!id)return;
  if(id===114&&v===0&&get(x,y-1,z)===19){if(edit(x,y,z,20)){farm[front]=playSeconds+38;machineTake(k,id,1)}}else if(id!==114&&v===0&&!occupied(x,y,z)){if(placeWorkshopBlock({x,y,z},id,{dir:m.dir,automation:true})){machineTake(k,id,1)}}
 }else if(t===55){if(v===21){machineAdd(k,115,1);machineAdd(k,114,2);edit(x,y,z,20);farm[front]=playSeconds+38} else if(v===20){}else if(v===0&&get(x,y-1,z)===19){if(machineTake(k,114,1)){edit(x,y,z,20);farm[front]=playSeconds+38}}let out=getStoreAt(back);if(out)moveOne(box,out);
 }else if(t===57){let a=getStoreAt(back),b=getStoreAt(front);if(a&&b)moveOne(a,b);else if(a)moveOne(a,box);else if(b)moveOne(box,b)}
}
function stepCircuit(){
 logicTick++;let outputs=new Map();
 for(const k of circuit){let t=blockAt(k);if(SOURCES.has(t))outputs.set(k,sourceValue(k,t));else if(GATES.has(t))outputs.set(k,runtime(k).out)}
 let wires=computeSignals(outputs),next=new Map(outputs);
 for(const k of circuit){let t=blockAt(k);if(!GATES.has(t))continue;let m=meta(k),r=runtime(k),rear=fromSide(k,(m.dir+2)%4,outputs,wires),a=fromSide(k,(m.dir+1)%4,outputs,wires),b=fromSide(k,(m.dir+3)%4,outputs,wires),want=t===34?rear:t===35?!rear:t===36?a&&b:t===37?a||b:a!==b;
 if(t===34){if(want!==r.desired){r.desired=want;r.due=logicTick+clamp(Math.round(m.delay||2),1,4)}if(logicTick>=r.due)r.out=r.desired}else r.out=want;next.set(k,r.out)}
 // Recompute wire power from current outputs, then actuate every consumer.
 let nextWires=computeSignals(next),nextPower=new Map();
 for(const k of [...circuit]){let t=blockAt(k);if(!isMotorDoor(t)&&![39,42,44,48,49,55,56,57].includes(t))continue;if(isNewDoor(t)&&isMotorDoor(t)&&(t-216)%4>=2&&isMotorDoor(blockAt(nearKey(k,5))))continue;let m=meta(k),r=runtime(k),p=anyInput(k,next,nextWires,[42,44,48,55,56,57].includes(t)?m.dir:-1);nextPower.set(k,p);let rising=p&&!r.input;r.input=p;
 if(isMotorDoor(t)){let [dx,dy,dz]=coords(k),parts=doorParts(dx,dy,dz,t);p=p||parts.some(a=>anyInput(index(dx,a.y,dz),next,nextWires));nextPower.set(k,p);openMotorDoor(k,p)}
 if(t===42||t===56)movePiston(k,p);
 if(t===39){if(p)lamps.add(k);else lamps.delete(k)}
 if(DEVICE_MACHINE.has(t)&&rising)runMachine(k,t);
 if(t===48){let dest=nearKey(k,m.dir);if(dest>=0){let [x,y,z]=coords(dest);if(rising&&blockAt(dest)===0){edit(x,y,z,11);enqueueWater(x,y,z,0);m.on=true}if(!p&&m.on){if(blockAt(dest)===11)edit(x,y,z,0);m.on=false}}}
 if(t===49&&rising){let [x,y,z]=coords(k);if(Math.hypot(player.x-x,player.y-y,player.z-z)<18){beep(true);toast('청동 종이 울립니다.')}for(const n of residents)n.gather=playSeconds+20}
 }
 if(mapDiff(signal,next)||mapDiff(wireSignal,nextWires)||mapDiff(consumerPower,nextPower))cMeshDirty=true;
 signal=next;wireSignal=nextWires;consumerPower=nextPower
}
function circuitActive(k){return !!(signal.get(k)||consumerPower.get(k)||(wireSignal.get(k)||0)>0)}
function blockBox(data,x,y,z,w,h,d,tile,emit=false){if(w<=0||h<=0||d<=0)return;let uvs=tileUV(tile);for(const f of faces)for(const i of [0,1,2,0,2,3]){let v=f.v[i];data.push(x+v[0]*w,y+v[1]*h,z+v[2]*d,...uvs[i],f.l,emit===3?3:emit?2:0)}}
function obox(data,x,y,z,dir,bx,by,bz,w,h,d,tile,emit=false){let ax=bx,az=bz,aw=w,ad=d;if(dir===1){ax=1-bz-d;az=bx;aw=d;ad=w}else if(dir===2){ax=1-bx-w;az=1-bz-d}else if(dir===3){ax=bz;az=1-bx-w;aw=d;ad=w}blockBox(data,x+ax,y+by,z+az,aw,h,ad,tile,emit)}
function wireVisual(data,k,x,y,z){let p=wireSignal.get(k)||0,t=p?64:65;blockBox(data,x+.38,y+.025,z+.38,.24,.065,.24,t,!!p);
 for(let d=0;d<6;d++){let n=nearKey(k,d);if(!CIRCUITS.has(blockAt(n)))continue;if(d<4)obox(data,x,y,z,d,.42,.025,0,.16,.065,.5,t,!!p);else if(d===4)blockBox(data,x+.43,y+.075,z+.43,.14,.925,.14,t,!!p);else blockBox(data,x+.43,y,z+.43,.14,.055,.14,t,!!p)}
}
function rebuildCircuitMesh(){let a=[];for(let k=0;k<vox.length;k++){let t=vox[k];if(!DYNAMIC.has(t))continue;let [x,y,z]=coords(k),m=meta(k),dir=m.dir,p=circuitActive(k),tile=faceTile(t,0),led=p?64:65;
 if(t===31){wireVisual(a,k,x,y,z);continue}
 if(t===28||t===29){blockBox(a,x+.2,y,z+.2,.6,.17,.6,66);blockBox(a,x+.42,y+.15,z+.42,.16,t===29?.44:.20,.16,led,t===29);if(t===28)blockBox(a,x+.42,y+.28,z+.18,.16,.12,.35,65);continue}
 if(t===32||t===33){blockBox(a,x+.12,y,z+.12,.76,.07,.76,66);blockBox(a,x+(t===32?.31:.15),y+.07,z+(t===32?.31:.15),t===32?.38:.7,p?.045:.11,t===32?.38:.7,led,p);continue}
 if(GATES.has(t)||[45,46,47].includes(t)){obox(a,x,y,z,dir,.04,0,.04,.92,.14,.92,tile);obox(a,x,y,z,dir,.40,.14,.04,.20,.15,.22,led,p);obox(a,x,y,z,dir,.22,.14,.35,.56,.15,.30,tile);if(GATES.has(t)){if([36,37,38].includes(t)){obox(a,x,y,z,dir,.02,.14,.42,.22,.10,.16,66);obox(a,x,y,z,dir,.76,.14,.42,.22,.10,.16,66)}else obox(a,x,y,z,dir,.40,.14,.76,.20,.10,.22,66)}if(t===45)blockBox(a,x+.18,y+.19,z+.18,.64,.09,.64,23);if(t===46)blockBox(a,x+.35,y+.29,z+.35,.30,.18,.30,led,p);continue}
 if(t===39){blockBox(a,x,y,z,1,1,1,p?64:tile,p);continue}
 if(isMotorDoor(t)){drawShape(a,x,y,z,t,doorShape(x,y,z,t));continue}
 if([42,56].includes(t)){obox(a,x,y,z,dir,.04,.04,.16,.92,.92,.80,tile);obox(a,x,y,z,dir,.20,.20,0,.60,.60,.20,66);if(p)obox(a,x,y,z,dir,.39,.39,0,.22,.22,.10,64,true);continue}
 if(t===43){obox(a,x,y,z,dir,.37,.37,0,.26,.26,1,66);obox(a,x,y,z,dir,.12,.12,0,.76,.76,.20,tile);continue}
 if([44,48,55,57].includes(t)){obox(a,x,y,z,dir,.04,0,.04,.92,.9,.92,tile);obox(a,x,y,z,dir,.24,.25,0,.52,.44,.10,65);obox(a,x,y,z,dir,.40,.9,.30,.20,.10,.20,led,p);continue}
 if(t===49){blockBox(a,x+.08,y,z+.08,.13,1,.13,66);blockBox(a,x+.79,y,z+.08,.13,1,.13,66);blockBox(a,x+.08,y+.88,z+.08,.84,.12,.16,66);blockBox(a,x+.27,y+.32,z+.27,.46,.49,.46,p?64:tile,p);blockBox(a,x+.20,y+.28,z+.20,.60,.13,.60,tile);continue}
 if(t===50){obox(a,x,y,z,dir,.44,0,.45,.12,.70,.12,5);obox(a,x,y,z,dir,.08,.52,.38,.84,.38,.10,tile);continue}
 if(t===51){obox(a,x,y,z,dir,.12,0,.85,.10,1,.10,5);obox(a,x,y,z,dir,.78,0,.85,.10,1,.10,5);for(let i=0;i<4;i++)obox(a,x,y,z,dir,.22,.08+i*.24,.85,.56,.07,.10,tile);continue}
 if(t===52||t===53){if(t===52)obox(a,x,y,z,dir,0,.05,0,1,.13,1,tile);else obox(a,x,y,z,dir,0,0,.84,1,1,.14,tile);continue}
 if(t===54){blockBox(a,x+.07,y,z+.07,.86,.86,.86,tile);blockBox(a,x+.04,y+.86,z+.04,.92,.14,.92,8);blockBox(a,x+.18,y+.99,z+.22,.64,.055,.56,23);continue}
 }
 gl.bindBuffer(gl.ARRAY_BUFFER,cbuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.STATIC_DRAW);cMeshCount=a.length/7;cMeshDirty=false
}
function drawCircuits(){if(cMeshDirty)rebuildCircuitMesh();if(!cMeshCount)return;gl.bindBuffer(gl.ARRAY_BUFFER,cbuf);attrib(ws.p,3,28,0);attrib(ws.uv,2,28,12);attrib(ws.light,1,28,20);attrib(ws.water,1,28,24);gl.drawArrays(gl.TRIANGLES,0,cMeshCount)}
function circuitTarget(h){return h&&DYNAMIC.has(h.t)?index(h.x,h.y,h.z):-1}
function rotateTarget(){let h=pick(),k=circuitTarget(h);if(k<0||!ORIENTED.has(h.t)){toast('방향을 가진 장치를 겨냥하세요.');return}let m=meta(k);if([42,56].includes(h.t)&&m.extended){toast('피스톤을 먼저 끄세요.');return}m.dir=(m.dir+1)%4;cMeshDirty=true;toast(itemLabel(h.t)+' 방향: '+['북','동','남','서'][m.dir]);save(true)}
function useDevice(h){if(!h||!DYNAMIC.has(h.t))return false;let t=h.t,k=index(h.x,h.y,h.z),m=meta(k);
 if(t===28||t===29){edit(h.x,h.y,h.z,t===28?29:28);toast('스위치 '+(t===28?'켜짐':'꺼짐'));beep(true);return true}
 if(t===32){m.until=playSeconds+1.2;beep(true);return true}
 if(t===33){toast('감지판 위에 올라서면 신호가 발생해요.');return true}
 if(t===34){m.delay=((m.delay||2)%4)+1;toast('지연 '+(m.delay*.12).toFixed(2)+'초');cMeshDirty=true;save(true);return true}
 if([35,36,37,38,45,47].includes(t)){toast(t===45?'낮에 신호를 출력합니다.':t===47?'뒤 블록의 변화를 감지합니다.':'R로 방향을 바꿀 수 있어요.');return true}
 if(t===46){if(keys.has('AltLeft')||keys.has('AltRight')){m.period=m.period>=2.4?.4:(m.period||1.2)+.4;toast('펄스 간격 '+m.period.toFixed(1)+'초')}else {m.on=!m.on;toast('펄스 타이머 '+(m.on?'시작':'정지'))}save(true);return true}
 if(isMotorDoor(t)||[39,42,56,48].includes(t)){toast(itemLabel(t)+' · '+(circuitActive(k)?'신호 ON':'신호 OFF'));return true}
 if(t===49){beep(true);toast('청동 종을 울렸어요.');for(let n of residents)n.gather=playSeconds+20;return true}
 if(DEVICE_MACHINE.has(t)){deviceTarget=k;openInventory('machine');return true}
 if(t===50){deviceTarget=k;openInventory('sign');return true}
 if(t===54){openInventory('guide');return true}
 if(t===52||t===53){if(t===53&&occupied(h.x,h.y,h.z)){toast('해치에서 비켜서세요.');return true}edit(h.x,h.y,h.z,t===52?53:52);return true}
 return false
}
function transferDevice(id,into,all=false){if(deviceTarget==null||!DEVICE_MACHINE.has(blockAt(deviceTarget))||!deviceNearby(deviceTarget))return;let box=machineItems(deviceTarget),n=all?(into?bagCount(id):box[id]||0):1;if(n<=0)return;if(into){if(!take(id,n))return;machineAdd(deviceTarget,id,n)}else if(machineTake(deviceTarget,id,n))addItem(id,n);refreshBar();renderInventory();save(true)}
function deviceNearby(k){let [x,y,z]=coords(k);return Math.hypot(player.x-x-.5,player.y-y-.5,player.z-z-.5)<6.5}
function editSign(){if(deviceTarget==null||blockAt(deviceTarget)!==50||!deviceNearby(deviceTarget))return;let inp=$('signInput');meta(deviceTarget).text=inp.value.slice(0,120);toast('안내판 저장 완료');save(true);renderInventory()}
function labelFor(h){if(!h)return '';if(isDoor(h.t))return itemLabel(h.t);let k=index(h.x,h.y,h.z),t=h.t;if(t===50)return meta(k).text||'안내판 · 우클릭 편집';if(t===31)return itemLabel(t)+' · '+(wireSignal.get(k)||0)+'/15';if(CIRCUITS.has(t))return itemLabel(t)+' · '+(circuitActive(k)?'ON':'OFF')+(ORIENTED.has(t)?' · '+['북','동','남','서'][meta(k).dir]:'');return itemLabel(t)}
function placeWorkshopBlock(pos,id,opts={}){
 let {x,y,z}=pos;
 if(!isPlaceable(id)||!inb(x,y,z)||y===0||![0,11].includes(get(x,y,z)))return false;
 if(!opts.automation&&mode==='survival'&&!bagCount(id))return false;
 let dir=opts.dir??facing();
 if(id===26||id===40){
  if(!inb(x,y+1,z)||![0,11].includes(get(x,y+1,z))||!solid(get(x,y-1,z))||occupied(x,y,z)||occupied(x,y+1,z)){if(!opts.automation)toast('문은 바닥과 위쪽 두 칸의 빈 공간이 필요해요.');return false}
  const base=id===26?200:216;edit(x,y,z,base+dir*4);edit(x,y+1,z,base+dir*4+2);
 }else{
  if((solid(id)||EXTRA_BLOCKS.get(id)?.shape==='mat')&&occupied(x,y,z))return false;
  if(!edit(x,y,z,id))return false;
  if(DYNAMIC.has(id)){meta(index(x,y,z)).dir=dir;cMeshDirty=true}
  if(id===11)enqueueWater(x,y,z,0);
  if(id===30){if(y>=height(x,z)&&y>=15){goals.beacon=questDone=true;toast('항로 표지가 켜졌어요! 섬 탐험 완성.')}else toast('더 높은 지점에 항로 표지를 설치하세요.')}
 }
 if(!opts.automation){if(mode==='survival')take(id);refreshBar();beep(true)}return true
}
function ladderNear(){let px=Math.floor(player.x),py=Math.floor(player.y+.35),pz=Math.floor(player.z);for(let x=px-1;x<=px+1;x++)for(let z=pz-1;z<=pz+1;z++)for(let y=py-1;y<=py+1;y++)if(get(x,y,z)===51&&Math.hypot(player.x-x-.5,player.z-z-.5)<.85)return true;return false}
function pickShape(t,k){if(isDoor(t)){let [x,y,z]=coords(k);return doorShape(x,y,z,t)[0]}if(EXTRA_BLOCKS.has(t))return null;if(t===53)return orientBox([0,0,.84,1,1,1],meta(k).dir);if(t===31||t===33)return [0,0,0,1,.12,1];if(t===32)return [.1,0,.1,.9,.24,.9];if(GATES.has(t)||[45,46,47].includes(t))return [0,0,0,1,.42,1];if([28,29].includes(t))return [.15,0,.15,.85,.66,.85];if([20,21].includes(t))return [.15,0,.15,.85,t===20?.25:.72,.85];if(t===52)return [0,0,0,1,.18,1];return null}
function rayBox(e,d,x,y,z,b){if(!b)return true;let lo=0,hi=7;for(let i=0;i<3;i++){let c=[x,y,z][i],mn=c+b[i],mx=c+b[i+3];if(Math.abs(d[i])<1e-8){if(e[i]<mn||e[i]>mx)return false}else{let a=(mn-e[i])/d[i],f=(mx-e[i])/d[i];lo=Math.max(lo,Math.min(a,f));hi=Math.min(hi,Math.max(a,f));if(hi<lo)return false}}return true}
function villageSet(x,y,z,t,dir=0){raw(x,y,z,t);if(DYNAMIC.has(t)){let k=index(x,y,z);if(!cmeta[k])cmeta[k]={dir};}}
function buildVillage(){
 const sp=spawnPoint(),choices=[[22,25],[58,24],[22,55],[58,55],[40,60],[40,20]],rank=[];
 for(let [x,z] of choices){let sum=0,v=0,n=0,vals=[];for(let dx=-10;dx<=10;dx+=3)for(let dz=-10;dz<=10;dz+=3){let h=height(x+dx,z+dz);sum+=h;n++;vals.push(h)}let avg=sum/n;for(let h of vals)v+=(h-avg)**2;let dd=Math.hypot(x-sp.x,z-sp.z);rank.push({x,z,y:clamp(Math.round(avg),SEA+3,20),score:avg*.65-v/n*.58+(dd>20?4:-12)})}
 rank.sort((a,b)=>b.score-a.score);let {x:cx,z:cz,y:base}=rank[0];settlement={x:cx,z:cz,y:base+1,name:'해안 공방 마을',bounds:[cx-12,cz-12,cx+12,cz+12],homes:[]};
 // Terraced foundations keep the streets usable and do not erase deeper caves.
 for(let dz=-13;dz<=13;dz++)for(let dx=-13;dx<=13;dx++){let x=cx+dx,z=cz+dz;if(!inb(x,base,z))continue;let edge=Math.max(Math.abs(dx),Math.abs(dz)),old=height(x,z),h=edge<=11?base:Math.round(mix(base,old,(edge-11)/2));for(let y=Math.max(1,Math.min(h,old)-3);y<=h;y++)raw(x,y,z,y===h?1:2);for(let y=h+1;y<H;y++)raw(x,y,z,0);groundCache[x+z*W]=h}
 const Y=base+1;
 function put(dx,y,dz,t,dir=0){villageSet(cx+dx,y,cz+dz,t,dir)}
 for(let d=-11;d<=11;d++)for(let a=-1;a<=1;a++){put(d,base,a,10);put(a,base,d,10)}
 for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++)put(dx,base,dz,7)
 function house(x0,z0,w,d,front,special,roof){
  for(let x=x0;x<x0+w;x++)for(let z=z0;z<z0+d;z++){put(x,base,z,15);for(let y=Y;y<Y+3;y++){let edge=x===x0||x===x0+w-1||z===z0||z===z0+d-1;if(!edge)continue;let corner=(x===x0||x===x0+w-1)&&(z===z0||z===z0+d-1);put(x,y,z,corner?5:y===Y+1&&((x-x0)%3===1||(z-z0)%3===1)?22:7)}}
  // Original staggered copper-tile roof.
  for(let z=z0-1;z<=z0+d;z++)for(let x=x0-1;x<=x0+w;x++){let rise=Math.max(0,Math.min(x-x0,x0+w-1-x));put(x,Y+3+Math.min(2,rise),z,roof)}
  let doorx=x0+Math.floor(w/2),doorz=front===2?z0+d-1:z0,inside=front===2?doorz-1:doorz+1;put(doorx,Y,doorz,26);put(doorx,Y+1,doorz,26);
  put(x0+1,Y,z0+1,25);put(x0+w-2,Y,z0+1,23);put(x0+1,Y,z0+d-2,special);let chestKey=index(cx+x0+w-2,Y,cz+z0+1);if(edits[chestKey]!==0&&storage[chestKey]==null)storage[chestKey]={116:2,15:3};
  let doorWorld={x:cx+doorx+.5,z:cz+doorz+.5},porch={x:cx+doorx+.5,z:cz+doorz+(front===2?1.5:-.5)},home={x:cx+doorx+.5,z:cz+inside+.5};settlement.homes.push({door:doorWorld,porch,home});
 }
 house(-11,-10,8,7,2,16,8);house(4,-10,8,7,2,17,5);house(-11,4,8,7,0,54,5);house(4,4,8,7,0,54,8);
 // Shared farm, small spring, communal bell and market.
 for(let dx=-10;dx<=-5;dx++)for(let dz=-2;dz<=2;dz++){put(dx,base,dz,19);if(dx!==-8){put(dx,Y,dz,21)}else put(dx,base,dz,11)}
 for(let dx=5;dx<=10;dx++)for(let dz=-2;dz<=2;dz++)put(dx,base,dz,7);
 // Visible demonstration: switch -> wire -> relay -> lamp, with signal-powered gate.
 put(5,Y,1,28);put(6,Y,1,31);put(7,Y,1,34,1);put(8,Y,1,31);put(9,Y,1,39);put(8,Y,0,31);put(8,Y,-1,40,0);
 put(5,Y,-1,50,0);let sk=index(cx+5,Y,cz-1);if(!cmeta[sk].text)cmeta[sk].text='청동 회로 실습: 스위치를 켜면 전선을 통해 지연기, 램프, 문이 작동합니다.';
 put(0,Y,-3,49);put(3,Y,3,54);put(-3,Y,3,50);let mk=index(cx-3,Y,cz+3);if(!cmeta[mk].text)cmeta[mk].text='해안 공방 마을에 오신 것을 환영합니다. 주민을 만나 자원을 거래하세요.';
 // Spring basin & sheltered market.
 for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){if(Math.max(Math.abs(dx),Math.abs(dz))===2)put(dx,Y,dz,7);else if(Math.max(Math.abs(dx),Math.abs(dz))<=1)put(dx,base,dz,11)}
 for(let dx of [5,10])for(let dz of [-2,2])for(let y=Y;y<Y+3;y++)put(dx,y,dz,5);
 for(let dx=5;dx<=10;dx++)for(let dz=-2;dz<=2;dz++)put(dx,Y+3,dz,8);
 villageMapDirty=true
}
const jobs=[
 {name:'마루',job:'재배가',color:32,offers:[[115,3,124,2],[116,4,124,2],[124,2,114,5],[124,3,118,3]]},
 {name:'누리',job:'제련공',color:34,offers:[[13,3,124,3],[112,4,124,2],[124,3,111,2],[124,7,102,1]]},
 {name:'솔',job:'목공',color:33,offers:[[5,3,124,2],[3,6,124,2],[124,2,15,8],[124,4,23,1]]},
 {name:'별',job:'회로 기술자',color:36,offers:[[113,1,124,4],[124,2,31,8],[124,3,34,2],[124,5,42,1],[124,4,39,2]]}
];
function resetResidents(){residents=[];if(!settlement)return;let s=settlement;for(let i=0;i<jobs.length;i++){let h=s.homes[i];residents.push({id:i,...jobs[i],x:h.porch.x,z:h.porch.z,y:s.y+.02,yaw:0,home:h,route:[],goal:null,wait:1+i*.6,phase:i*1.2,gather:0,tradeCount:0})}}
function nodeWalkable(x,z,y){if(!inb(x,y,z)||!solid(get(x,y-1,z)))return false;return (!solid(get(x,y,z))||isManualDoor(get(x,y,z)))&&(!solid(get(x,y+1,z))||isManualDoor(get(x,y+1,z)))}
function findRoute(n,gx,gz){let y=Math.floor(n.y),sx=Math.floor(n.x),sz=Math.floor(n.z);gx=Math.floor(gx);gz=Math.floor(gz);let start=sx+sz*W,goal=gx+gz*W;if(start===goal)return [];let q=[start],prev=new Map([[start,-1]]),s=settlement;
 for(let j=0;j<q.length&&j<1100;j++){let k=q[j];if(k===goal){let path=[];while(k!==start){path.push({x:k%W+.5,z:Math.floor(k/W)+.5});k=prev.get(k)}return path.reverse()}let x=k%W,z=Math.floor(k/W);for(let [dx,_,dz] of DIRS){let xx=x+dx,zz=z+dz,kk=xx+zz*W;if(xx<s.x-12||xx>s.x+12||zz<s.z-12||zz>s.z+12||prev.has(kk)||!nodeWalkable(xx,zz,y))continue;prev.set(kk,k);q.push(kk)}}return []}
function updateResidents(dt){if(!settlement)return;let s=settlement;const rdV=rdMeters()+CS;for(let n of residents){if(Math.hypot(n.x-player.x,n.z-player.z)>rdV){if(n.wait>0)n.wait-=dt;continue}if(n.wait>0){n.wait-=dt;continue}if(n.route.length===0){let night=isNight(),targets=[{x:s.x+.5,z:s.z-4.5},{x:s.x-4.5,z:s.z+.5},{x:s.x+.5,z:s.z+4.5},{x:s.x+4.5,z:s.z+.5},n.home.porch];let g=night?n.home.home:n.gather>playSeconds?targets[0]:targets[Math.floor(Math.random()*targets.length)];n.route=findRoute(n,g.x,g.z);if(!n.route.length){n.wait=2+Math.random()*4;continue}}
 let g=n.route[0],dx=g.x-n.x,dz=g.z-n.z,d=Math.hypot(dx,dz);if(d<.08){n.x=g.x;n.z=g.z;n.route.shift();if(!n.route.length)n.wait=2+Math.random()*3;continue}let x=Math.floor(g.x),z=Math.floor(g.z),y=Math.floor(n.y);if(isManualDoor(get(x,y,z))&&!doorOpen(get(x,y,z)))setDoor(x,y,z,true);if(!nodeWalkable(x,z,y)){n.route=[];n.wait=1;continue}let step=Math.min(d,dt*1.65);n.x+=dx/d*step;n.z+=dz/d*step;n.yaw=Math.atan2(dx,dz)}}
function targetResident(block){let e=eye(),f=basis().f,best=null,min=block?Math.hypot(block.x+.5-e[0],block.y+.5-e[1],block.z+.5-e[2])-.15:5.6;for(let n of residents){let a=[n.x-e[0],n.y+.8-e[1],n.z-e[2]],p=a[0]*f[0]+a[1]*f[1]+a[2]*f[2];if(p<0||p>min||p>5||Math.hypot(a[0]-p*f[0],a[1]-p*f[1],a[2]-p*f[2])>.66)continue;min=p;best=n}return best}
function trade(n,offer){if(inventoryOpen&&Math.hypot(n.x-player.x,n.y-player.y,n.z-player.z)>6){toast('주민에게 가까이 다가가세요.');return}let [cost,cnt,out,num]=offer;if(mode!=='creative'&&bagCount(cost)<cnt)return;if(mode!=='creative')take(cost,cnt);addItem(out,num);n.tradeCount++;refreshBar();renderInventory();save(true);toast(n.name+'와 거래 완료')}
function drawResidents(time){if(!residents.length)return;let data=[];const rdC=rdMeters()+CS;for(let n of residents){if(Math.hypot(n.x-player.x,n.z-player.z)>rdC)continue;let walk=n.route.length>0&&n.wait<=0,sw=walk?Math.sin(time*8+n.phase)*.045:0;modelBox(data,n,-.23,.48,-.15,.46,.62,.30,n.color);modelBox(data,n,-.20,1.10,-.19,.40,.38,.38,32);modelBox(data,n,-.23,1.40,-.21,.46,.15,.42,33);modelBox(data,n,-.22,1.11,-.20,.07,.26,.40,33);modelBox(data,n,-.13,1.24,.19,.08,.055,.025,34);modelBox(data,n,.05,1.24,.19,.08,.055,.025,34);modelBox(data,n,-.15,1.15,.19,.30,.06,.02,66);for(let j of [-1,1]){modelBox(data,n,j*.29-.07,.52+sw*j,-.09,.14,.49,.18,n.color);modelBox(data,n,j*.12-.09,.04,-.10+sw*j,.18,.45,.20,33);modelBox(data,n,j*.12-.09,0,-.125+sw*j,.18,.11,.29,34)}modelBox(data,n,-.18,.51,.15,.36,.49,.05,31)}
 gl.bindBuffer(gl.ARRAY_BUFFER,mobbuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);attrib(ws.p,3,28,0);attrib(ws.uv,2,28,12);attrib(ws.light,1,28,20);attrib(ws.water,1,28,24);gl.drawArrays(gl.TRIANGLES,0,data.length/7)}
function villageCompass(){if(!settlement)return '';let dx=settlement.x+.5-player.x,dz=settlement.z+.5-player.z,d=Math.hypot(dx,dz);let bearing=(Math.atan2(dx,-dz)*180/Math.PI+360)%360;return d<8?'마을 광장': '마을 '+['북','북동','동','남동','남','남서','서','북서'][Math.round(bearing/45)%8]+' '+Math.round(d)+'m'}
function drawMap(canvas){canvas.width=canvas.height=320;const c=canvas.getContext('2d');if(!c)return;let scale=4;
 if(villageMapDirty||!mapImage){let map=document.createElement('canvas');map.width=map.height=320;let a=map.getContext('2d');for(let z=0;z<W;z++)for(let x=0;x<W;x++){let t=0,y=H-1;for(;y>0;y--){t=get(x,y,z);if(t!==0&&![20,21,31,32,33].includes(t))break}let col=EXTRA_BLOCKS.has(t)?'rgb('+EXTRA_BLOCKS.get(t).color.join(',')+')':t===11?'#4889a1':t===4?'#e6d0a0':t===5||t===12?'#a08f54':t===6?'#317b70':t===7||t===8||t===15?'#b7ab91':t===10?'#9a9690':'#669a70';a.fillStyle=col;a.fillRect(x*scale,z*scale,scale,scale)}mapImage=map;villageMapDirty=false}
 c.drawImage(mapImage,0,0);if(settlement){c.strokeStyle='#ffe99c';c.lineWidth=3;let b=settlement.bounds;c.strokeRect(b[0]*scale,b[1]*scale,(b[2]-b[0]+1)*scale,(b[3]-b[1]+1)*scale);c.font='bold 11px system-ui';c.fillStyle='#fff4c8';c.fillText('공방 마을',settlement.x*scale-23,settlement.z*scale-3)}
 c.fillStyle='#fff';c.beginPath();c.arc(player.x*scale,player.z*scale,4,0,TAU);c.fill();c.strokeStyle='#23352e';c.stroke();let f=basis().f;c.beginPath();c.moveTo(player.x*scale,player.z*scale);c.lineTo((player.x+f[0]*3)*scale,(player.z+f[2]*3)*scale);c.strokeStyle='#fff';c.lineWidth=2;c.stroke()
}
function workshopInventory(grid,tab){
 if(tab==='map'){let d=document.createElement('div');d.className='mapPane';let c=document.createElement('canvas');c.className='mapCanvas';drawMap(c);d.append(c);let cap=document.createElement('p');cap.textContent=settlement?'해안 공방 마을: X '+settlement.x+', Z '+settlement.z+' · '+villageCompass():'마을 위치 없음';d.append(cap);grid.append(d);return true}
 if(tab==='trade'){let n=tradeTarget;if(!n){grid.textContent='주민에게 가까이 다가가 우클릭하세요.';return true}$('invSub').textContent=n.name+' · '+n.job+' · 해안 코인 '+bagCount(124)+'개';for(let offer of n.offers){let [cost,num,out,count]=offer,b=document.createElement('button');b.className='recipe';b.disabled=mode!=='creative'&&bagCount(cost)<num;b.append(itemNode(out));let d=document.createElement('div'),h=document.createElement('b'),sm=document.createElement('small');h.textContent=itemLabel(out)+' ×'+count;sm.textContent=itemLabel(cost)+' ×'+num+' 필요 · 보유 '+bagCount(cost);d.append(h,sm);b.append(d);b.onclick=()=>trade(n,offer);grid.append(b)}return true}
 if(tab==='machine'){if(deviceTarget==null||!DEVICE_MACHINE.has(blockAt(deviceTarget))){grid.textContent='장치를 겨냥하고 우클릭하세요.';return true}let t=blockAt(deviceTarget),box=machineItems(deviceTarget);$('invSub').textContent=itemLabel(t)+' · '+(t===44?'상자에서 앞쪽으로 블록 설치':t===55?'앞쪽 작물 수확 후 뒤 상자 전송':'뒤 보관함 → 앞 보관함 운반')+' · 상승 신호 1회당 1회';let a=document.createElement('div'),b=document.createElement('div');a.className=b.className='chestGroup';let h=document.createElement('h3');h.textContent='가방 → 장치';a.append(h);for(let [id,n] of Object.entries(bag))a.append(cell(+id,n,e=>transferDevice(+id,true,e.shiftKey)));h=document.createElement('h3');h.textContent='장치 → 가방';b.append(h);for(let [id,n] of Object.entries(box))if(n>0)b.append(cell(+id,n,e=>transferDevice(+id,false,e.shiftKey)));grid.append(a,b);return true}
 if(tab==='sign'){if(deviceTarget==null||blockAt(deviceTarget)!==50){grid.textContent='안내판을 우클릭하세요.';return true}let box=document.createElement('div');box.className='signPane';let inp=document.createElement('textarea');inp.id='signInput';inp.maxLength=120;inp.value=meta(deviceTarget).text||'';inp.placeholder='표지에 표시할 글';let b=document.createElement('button');b.className='primary';b.textContent='안내판 저장';b.onclick=editSign;box.append(inp,b);grid.append(box);return true}
 if(tab==='guide'){let guides=[['전원','스위치(우클릭), 버튼(1.2초), 감지판, 햇빛 감지기, 펄스 타이머(우클릭 ON/OFF, Alt+우클릭 간격 변경)'],['전선','장치나 전선의 바로 옆·위·아래에 놓으면 연결됩니다. 전선은 한 칸마다 세기가 1 감소하고, 최대 15칸 전달합니다.'],['방향','장치를 놓을 때 바라보는 방향이 출력 방향입니다. R 또는 화면의 회전 버튼으로 바꿉니다. 청록 단자가 출력, 구리색 단자가 입력입니다.'],['지연기·NOT','뒤에서 신호를 받고 앞쪽으로 출력합니다. 지연기는 우클릭할 때마다 0.12~0.48초로 변경됩니다.'],['AND·OR·XOR','왼쪽·오른쪽 신호를 받아 앞쪽으로 출력합니다. AND=둘 다, OR=하나 이상, XOR=정확히 하나.'],['자동화','모터문·램프·피스톤은 신호에 반응합니다. 일반 피스톤은 최대 3개 블록을 밀고, 점착 피스톤은 끌어옵니다.'],['농장','타이머 → 수확기(앞 작물, 뒤 상자). 자동 설치기는 내부 또는 뒤 상자의 블록을 앞에 설치합니다. 운반기는 뒤 상자의 아이템을 앞 상자로 이동합니다.'],['배치만','Shift+우클릭 또는 모바일 배치 전용 버튼을 사용하면 장치를 작동하지 않고 옆에 블록을 놓습니다.'],['마을','지도 탭에서 마을 위치를 찾으세요. 마을 실습 회로의 스위치를 켜 보세요. 주민은 우클릭으로 거래할 수 있습니다.']];for(let [h,desc] of guides){let d=document.createElement('div');d.className='guideRow';let b=document.createElement('b');b.textContent=h;let p=document.createElement('span');p.textContent=desc;d.append(b,p);grid.append(d)}return true}return false
}
function workshopTick(dt){circuitClock+=dt;if(circuitClock>=.12){circuitClock-=.12;stepCircuit()}updateResidents(dt)}

function ao(x,y,z,f,v){let axes=[0,1,2].filter(i=>f.n[i]===0),p=[x+f.n[0],y+f.n[1],z+f.n[2]],a=p.slice(),b=p.slice(),c=p.slice();a[axes[0]]+=v[axes[0]]?1:-1;b[axes[1]]+=v[axes[1]]?1:-1;c[axes[0]]=a[axes[0]];c[axes[1]]=b[axes[1]];let s=solid(get(...a))?1:0,t=solid(get(...b))?1:0,u=solid(get(...c))?1:0;return s&&t?.72:1-(s+t+u)*.085}
function build(cx,cz){let data=[];for(let z=cz*C;z<Math.min(W,(cz+1)*C);z++)for(let x=cx*C;x<Math.min(W,(cx+1)*C);x++)for(let y=0;y<H;y++){let t=get(x,y,z);if(!t||DYNAMIC.has(t))continue;if(isManualDoor(t)){drawShape(data,x,y,z,t,doorShape(x,y,z,t));continue}const ex=EXTRA_BLOCKS.get(t);if(ex&&ex.shape!=='cube'){drawShape(data,x,y,z,t,extraShapes(ex.shape));continue}for(let i=0;i<6;i++){const f=faces[i],adj=get(x+f.n[0],y+f.n[1],z+f.n[2]);if(t===11?(adj!==0):([20,21,22,26,27,28,29].includes(t)?t===adj&&t===22:solid(adj)&&!isDoor(adj)&&(!EXTRA_BLOCKS.has(adj)||EXTRA_BLOCKS.get(adj).shape==='cube')&&![22,26,28,29].includes(adj)&&!DYNAMIC.has(adj)))continue;if(y===0&&i===3)continue;const tl=faceTile(t,i),uvs=tileUV(tl),shade=f.l*(.94+hash(x+y*111,z,14)*.085)*(y<groundCache[x+z*W]-4?.42:1);let lights=f.v.map(v=>t===11?1:shade*ao(x,y,z,f,v));for(const k of [0,1,2,0,2,3]){let v=f.v[k];let part=t===20?.22:t===21?.68:t===25?.24:t===28||t===29?.35:t===18?.78:1;let sx=t===20||t===21?.54:t===26?.18:t===27?.18:1,sz=t===20||t===21?.54:t===26?1:t===27?.18:1;data.push(x+(1-sx)*.5+v[0]*sx,y+v[1]*part-(t===11&&v[1]===1?.18:0),z+(1-sz)*.5+v[2]*sz,...uvs[k],lights[k],[18,29,30].includes(t)?2:t===22?3:t===11?1:EXTRA_BLOCKS.get(t)?.glow?2:0)}}}let key=cx+','+cz,obj=chunks.get(key)||{buffer:gl.createBuffer()};obj.cx=cx;obj.cz=cz;gl.bindBuffer(gl.ARRAY_BUFFER,obj.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);obj.count=data.length/7;chunks.set(key,obj)}
function mark(x,z){for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){let cx=Math.floor((x+dx)/C),cz=Math.floor((z+dz)/C);if(cx>=0&&cz>=0&&cx<W/C&&cz<W/C)dirty.add(cx+','+cz)}}
function spawnPoint(){let best={x:40,z:40,v:-1};for(let z=22;z<=58;z++)for(let x=22;x<=58;x++){let h=height(x,z),score=h+(.25*(height(x+1,z)+height(x-1,z)+height(x,z+1)+height(x,z-1))-h)*.8+hash(x,z,seed^779)*.12;if(score>best.v)best={x,z,v:score}}return best}
function generate(){vox.fill(0);const sp=spawnPoint();for(let z=0;z<W;z++)for(let x=0;x<W;x++){let h=height(x,z);for(let y=0;y<=h;y++){let t=y===h?(h<=SEA+1?4:1):y>=h-3?(h<=SEA+1?4:2):3;if(y===h&&h<SEA-2)t=10;raw(x,y,z,t)}for(let y=h+1;y<=SEA;y++)raw(x,y,z,11)}
underground();for(let z=3;z<W-3;z++)for(let x=3;x<W-3;x++){let h=height(x,z);if(h<=SEA+2||h>H-8||Math.hypot(x-sp.x,z-sp.z)<5||hash(x,z,seed^600)>.013||get(x,h+1,z)!==0)continue;let tall=3+Math.floor(hash(x,z,seed^909)*3),color=hash(x,z,seed^999)>.79?12:6;for(let i=1;i<=tall;i++)raw(x,h+i,z,5);for(let oy=-1;oy<=2;oy++){let radius=oy===2?1:2;for(let dz=-radius;dz<=radius;dz++)for(let dx=-radius;dx<=radius;dx++){if(Math.abs(dx)+Math.abs(dz)>radius*1.5||get(x+dx,h+tall+oy,z+dz)!==0)continue;raw(x+dx,h+tall+oy,z+dz,color)}}}
buildRuins();buildVillage();for(const [k,t] of Object.entries(edits)){let i=Number(k);if(Number.isInteger(i)&&i>=0&&i<vox.length&&isWorldBlock(t))vox[i]=t}
worldLights();rebuildWorkshop();resetResidents();dirty.clear();for(let cz=0;cz<W/C;cz++)for(let cx=0;cx<W/C;cx++)build(cx,cz);
}
function spawn(){let {x,z}=spawnPoint();let y=H-1;while(y>1&&!solid(get(x,y-1,z)))y--;const dx=x-W/2,dz=z-W/2,yaw=Math.hypot(dx,dz)>4?Math.atan2(-dx,dz):-.56;player={x:x+.5,z:z+.5,y:y+.02,yaw,pitch:-.18,vy:0,ground:false};}

// 로컬(localStorage) 세이브 없음 — 서버의 공유 월드(변경분) + 내 계정 세이브로만 시작한다.
let loaded=null;
{const j=NET.join||{};if(j.world&&Number.isFinite(j.world.seed))seed=j.world.seed;edits={};const je=j.edits||{};for(const [k,t] of Object.entries(je)){const i=Number(k),v=Number(t);if(Number.isInteger(i)&&i>=0&&i<vox.length&&isWorldBlock(v))edits[i]=v}changed=Object.keys(edits).length;if(j.save&&typeof j.save==='object')loaded=j.save;if(loaded&&!IS_DEV){if(loaded.frontier&&typeof loaded.frontier==='object')loaded.frontier={...loaded.frontier,mode:'survival'};loaded.fly=false}}
loadExtra(loaded);if(!loaded){bag={};dur={};barSurv=[0,0,0,0,0,0,0,0,0];hp=20;hunger=20;mcRebuildFromBag()}generate();spawn();restorePendingWolves();
if(loaded&&loaded.player&&[loaded.player.x,loaded.player.y,loaded.player.z,loaded.player.yaw,loaded.player.pitch].every(Number.isFinite)){let p=loaded.player;if(p.x>1&&p.x<W-1&&p.z>1&&p.z<W-1&&p.y>0&&p.y<H+15&&!collision(p.x,p.y,p.z)){Object.assign(player,p,{vy:0,ground:false});fly=IS_DEV&&mode==='creative'&&!!loaded.fly}}
if(loaded){$('start').textContent='섬 이어서 탐험';selected=clamp(Number(loaded.selected)||0,0,8)}refreshBar();booting=false;
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1650)}
function netState(){const o=saveObject();o.catalog_version=2;delete o.seed;delete o.edits;if(!IS_DEV){o.fly=false;if(o.frontier)o.frontier.mode='survival'}return o}
function save(silent=false){if(booting)return true;clearTimeout(saveTimer);saveTimer=0;if(silent){NET.save(netState());return true}const pr=NET.save(netState(),{manual:true});if(pr&&pr.then)pr.then(r=>{if(r&&r.ok)toast(r.skipped?'이미 계정에 저장되어 있어요.':'계정에 저장했어요.');else toast('계정 저장 실패 · 연결을 확인해 주세요.')});return true}
function fresh(){toast('멀티 월드는 모두가 같은 섬 하나를 공유해서 새 섬을 만들 수 없어요.')}
function orientBox(b,dir){let [x,y,z,X,Y,Z]=b;if(dir===1)return [1-Z,y,x,1-z,Y,X];if(dir===2)return [1-X,y,1-Z,1-x,Y,1-z];if(dir===3)return [z,y,1-X,Z,Y,1-x];return b}
function doorOpen(t){return isNewDoor(t)?!!(t%2):t===27||t===41}
function doorDir(x,y,z,t){if(isNewDoor(t))return Math.floor((t-(isMotorDoor(t)?216:200))/4);if(isMotorDoor(t))return meta(index(x,y,z)).dir;
 const side=(solid(get(x-1,y,z))?1:0)+(solid(get(x+1,y,z))?1:0),front=(solid(get(x,y,z-1))?1:0)+(solid(get(x,y,z+1))?1:0);return front>side?1:0}
function doorShape(x,y,z,t,open=doorOpen(t)){return [orientBox(open?[0,0,0,.13,1,1]:[0,0,0,1,1,.13],doorDir(x,y,z,t))]}
function doorParts(x,y,z,t){if(!isDoor(t))return [];
 if(isNewDoor(t)){const base=isMotorDoor(t)?216:200,upper=(t-base)%4>=2,by=upper?y-1:y,lo=t-(upper?2:0);let a=[];for(let i=0;i<2;i++){let v=get(x,by+i,z);if(isNewDoor(v)&&Math.floor((v-base)/4)===Math.floor((lo-base)/4)&&((v-base)%4>=2)===(i===1)&&isMotorDoor(v)===isMotorDoor(t))a.push({y:by+i,t:v})}return a}
 const family=v=>isDoor(v)&&!isNewDoor(v)&&isMotorDoor(v)===isMotorDoor(t);
 let a=[{y,t}];if(family(get(x,y+1,z)))a.push({y:y+1,t:get(x,y+1,z)});else if(family(get(x,y-1,z)))a.unshift({y:y-1,t:get(x,y-1,z)});return a}
function setDoor(x,y,z,open){let t=get(x,y,z),parts=doorParts(x,y,z,t);if(!parts.length)return false;if(!open&&parts.some(p=>occupied(x,p.y,z)))return false;for(const p of parts){let next=isNewDoor(p.t)?p.t-(p.t%2)+(open?1:0):isMotorDoor(p.t)?(open?41:40):(open?27:26);if(p.t!==next)edit(x,p.y,z,next)}return true}
function toggleDoor(x,y,z){if(!setDoor(x,y,z,!doorOpen(get(x,y,z))))toast('문에서 비켜서세요.')}
function extraShapes(shape){switch(shape){
 case 'slab':return [[0,0,0,1,.5,1]];
 case 'mat':return [[0,0,0,1,.065,1]];
 case 'pillar':return [[.23,0,.23,.77,1,.77]];
 case 'rail':return [[.39,0,.39,.61,1,.61],[0,.25,.45,1,.45,.55],[0,.7,.45,1,.9,.55]];
 case 'lattice':return [[0,0,.44,1,.13,.56],[0,.44,.44,1,.56,.56],[0,.87,.44,1,1,.56],[0,0,.44,.13,1,.56],[.44,0,.44,.56,1,.56],[.87,0,.44,1,1,.56]];
 case 'pane':return [[0,0,.44,1,1,.56]];
 case 'pot':return [[.16,0,.16,.84,.13,.84],[.13,.13,.13,.87,.58,.87]];
 case 'plant':return [[.44,0,.44,.56,.75,.56],[.12,.38,.4,.88,.54,.6],[.4,.55,.12,.6,.71,.88]];
 default:return [[0,0,0,1,1,1]]
}}
function drawShape(data,x,y,z,t,boxes){let ex=EXTRA_BLOCKS.get(t);for(const b of boxes)blockBox(data,x+b[0],y+b[1],z+b[2],b[3]-b[0],b[4]-b[1],b[5]-b[2],faceTile(t,0),ex?.pattern==='glass'?3:!!ex?.glow)}
function collisionBoxes(x,y,z,t){if(isDoor(t))return doorShape(x,y,z,t);if(t===52)return [orientBox([0,.05,0,1,.18,1],meta(index(x,y,z)).dir)];if(t===53)return [orientBox([0,0,.84,1,1,1],meta(index(x,y,z)).dir)];let b=EXTRA_BLOCKS.get(t);if(b)return b.shape==='plant'?[]:extraShapes(b.shape);return solid(t)?[[0,0,0,1,1,1]]:[]}
function collision(x,y,z){let r=.29,eps=.0001;if(x-r<0||z-r<0||x+r>=W||z+r>=W||y<.01||y>H+18)return true;for(let yy=Math.floor(y+eps);yy<=Math.floor(y+1.69-eps);yy++)for(let zz=Math.floor(z-r+eps);zz<=Math.floor(z+r-eps);zz++)for(let xx=Math.floor(x-r+eps);xx<=Math.floor(x+r-eps);xx++)for(const b of collisionBoxes(xx,yy,zz,get(xx,yy,zz)))if(x+r>xx+b[0]+eps&&x-r<xx+b[3]-eps&&y+1.69>yy+b[1]+eps&&y<yy+b[4]-eps&&z+r>zz+b[2]+eps&&z-r<zz+b[5]-eps)return true;return false}
function waterAt(x,y,z){return get(Math.floor(x),Math.floor(y),Math.floor(z))===11}
function inWater(){return waterAt(player.x,player.y+.08,player.z)||waterAt(player.x,player.y+.6,player.z)||waterAt(player.x,player.y+1.3,player.z)}
function shoreStep(x,z){if(!inWater()&&!waterAt(player.x,player.y-.25,player.z))return false;
 // Require clear vertical path, clear destination and a supporting bank (not floating air).
 for(let rise=.10;rise<=1.51;rise+=.10){const yy=player.y+rise;if(collision(player.x,yy,player.z))return false;if(!collision(x,yy,z)&&collision(x,yy-.12,z)){player.y=yy;player.vy=0;player.ground=true;return true}}
 return false
}
function moveAxis(axis,delta){let steps=Math.max(1,Math.ceil(Math.abs(delta)/.12)),d=delta/steps;for(let i=0;i<steps;i++){let p={x:player.x,y:player.y,z:player.z};p[axis]+=d;if(collision(p.x,p.y,p.z)){if(axis==='y'){if(d<0){player.ground=true;if(player.vy< -11.5&&!inWater())damage(Math.floor((-player.vy-9)*.70),'추락')}player.vy=0;return false}if(!fly&&shoreStep(p.x,p.z)){player[axis]+=d;continue}return false}player[axis]+=d}return true}
function useExtraItem(id){const a=EXTRA_ITEMS.get(id)?.action;if(!a)return false;
 if(a==='compass'){toast(villageCompass());return true}if(a==='depth'){toast('현재 높이 '+Math.floor(player.y)+' · 해수면 '+(SEA+1));return true}if(a==='clock'){toast($('clock').textContent);return true}
 if(a==='heal'){if(hp>=20){toast('이미 체력이 가득합니다.');return true}hp=Math.min(20,hp+6)}
 if(a==='air'){if(air>=10){toast('호흡이 충분합니다.');return true}air=10}
 if(a==='repair'){let k=Object.keys(dur).find(k=>dur[k]<toolMeta[k].max);if(!k){toast('수리할 장비가 없어요.');return true}dur[k]=toolMeta[k].max}
 if(a==='home'){if(home&&!collision(home.x,home.y,home.z)){Object.assign(player,home,{vy:0})}else spawn()}
 if(mode==='survival')take(id);refreshBar();syncHUD();save(true);beep(true);toast(itemLabel(id)+' 사용');return true
}

let keys=new Set(),joy={x:0,y:0},touchJump=false,touchDown=false,jumpQueued=false;function basis(){let y=player.yaw,p=player.pitch,sy=Math.sin(y),cy=Math.cos(y),sp=Math.sin(p),cp=Math.cos(p);return {f:[sy*cp,sp,-cy*cp],r:[cy,0,sy],u:[-sy*sp,cp,cy*sp]}}
function eye(){return [player.x,player.y+1.58,player.z]}
function update(dt){let fw=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-joy.y,rt=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+joy.x,len=Math.hypot(fw,rt);if(len>1){fw/=len;rt/=len}let y=player.yaw,water=inWater(),spd=fly?8.5:water?2.65:keys.has('ShiftLeft')?6.6:4.8;
moveAxis('x',(Math.sin(y)*fw+Math.cos(y)*rt)*spd*dt);moveAxis('z',(-Math.cos(y)*fw+Math.sin(y)*rt)*spd*dt);
if(!fly&&ladderNear()){let v=(keys.has('Space')||touchJump||fw>.2?1:0)-(keys.has('ShiftLeft')||touchDown||fw<-.2?1:0);player.vy=0;moveAxis('y',v*2.6*dt);player.ground=false}else if(fly){let v=(keys.has('Space')||touchJump?1:0)-(keys.has('ShiftLeft')||keys.has('ControlLeft')||touchDown?1:0);moveAxis('y',v*6.0*dt);player.vy=0;player.ground=false}else{const jumping=jumpQueued||touchJump||keys.has('Space'),diving=keys.has('ShiftLeft')||keys.has('ShiftRight')||keys.has('ControlLeft')||keys.has('ControlRight')||touchDown,wet=inWater();if(jumping&&(player.ground||water||wet)){player.vy=water||wet?5.4:7.7;player.ground=false}if(wet&&!jumping){if(diving)player.vy=Math.max(-3.4,player.vy-16*dt);else{let surfaceWet=waterAt(player.x,player.y+1.15,player.z);player.vy=surfaceWet?Math.min(1.6,player.vy+3.6*dt):Math.max(-.65,player.vy-4*dt)}}else player.vy=Math.max(wet?-1.8:-22,player.vy-(wet?4:22)*dt);player.ground=false;moveAxis('y',player.vy*dt);if(player.y<.14){spawn();toast('섬으로 돌아왔어요.')}}jumpQueued=false;
}
function pick(){const e=eye(),d=basis().f;let x=Math.floor(e[0]),y=Math.floor(e[1]),z=Math.floor(e[2]),step=d.map(v=>v>=0?1:-1),delta=d.map(v=>v===0?1e9:Math.abs(1/v)),t=[x,y,z].map((v,i)=>Math.abs(d[i])<1e-8?1e9:((step[i]>0?v+1:v)-e[i])/d[i]),prev=null,dist=0;for(let k=0;k<40&&dist<=7;k++){let b=get(x,y,z);if(b!==0&&b!==11&&(EXTRA_BLOCKS.has(b)?extraShapes(EXTRA_BLOCKS.get(b).shape).some(box=>rayBox(e,d,x,y,z,box)):rayBox(e,d,x,y,z,pickShape(b,index(x,y,z)))))return{x,y,z,t:b,prev};if(b===0||b===11)prev={x,y,z};let a=t[0]<t[1]?(t[0]<t[2]?0:2):(t[1]<t[2]?1:2);dist=t[a];t[a]+=delta[a];if(a===0)x+=step[0];if(a===1)y+=step[1];if(a===2)z+=step[2]}return null}
function edit(x,y,z,t){if(!inb(x,y,z)||y===0||!isWorldBlock(t))return false;const old=get(x,y,z);if(old===t)return false;raw(x,y,z,t);const ii=index(x,y,z);changedCircuit(x,y,z,old,t);if([18,29,30].includes(t)||EXTRA_BLOCKS.get(t)?.glow)lamps.add(ii);else lamps.delete(ii);edits[ii]=t;if(t===0&&y<=SEA+1){for(let [dx,dy,dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,0,1],[0,0,-1]])if(get(x+dx,y+dy,z+dz)===11)enqueueWater(x+dx,y+dy,z+dz,0)}changed=Object.keys(edits).length;mark(x,z);NET.queueEdit(ii,t);save(true);return true}
// 다른 플레이어의 블록 변경분(delta)을 내 월드에 반영한다(재전파하지 않음).
function applyRemoteEdits(list){if(!Array.isArray(list))return;let n=0;for(const e of list){if(!Array.isArray(e))continue;const k=Number(e[0]),t=Number(e[1]);if(!Number.isInteger(k)||k<W*W||k>=vox.length||!isWorldBlock(t))continue;const old=vox[k];if(old===t)continue;const x=k%W,y=Math.floor(k/(W*W)),z=Math.floor(k/W)%W;raw(x,y,z,t);changedCircuit(x,y,z,old,t);if([18,29,30].includes(t)||EXTRA_BLOCKS.get(t)?.glow)lamps.add(k);else lamps.delete(k);edits[k]=t;if(t===0)delete farm[k];mark(x,z);n++}if(n)changed=Object.keys(edits).length}
NET.onRemoteEdits=applyRemoteEdits;
function beep(place){if(!audioOn)return;try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();audioCtx.resume();const len=Math.floor(audioCtx.sampleRate*.075),buf=audioCtx.createBuffer(1,len,audioCtx.sampleRate),a=buf.getChannelData(0);for(let i=0;i<len;i++)a[i]=(Math.random()*2-1)*Math.exp(-i/(len*.22))*.16;let src=audioCtx.createBufferSource(),filter=audioCtx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=place?950:520;src.buffer=buf;src.connect(filter).connect(audioCtx.destination);src.start()}catch(e){}}
function action(place){if(!running)return;if(place)tryUse(pick());else{startMining();if(mode!=='creative')mining(.35);stopMining()}}
let downShown=null,jumpLabel='';
function syncWaterControls(){const showDown=fly||inWater()||ladderNear();if(showDown!==downShown){downShown=showDown;$('down').style.visibility=showDown?'visible':'hidden'}const label=fly||inWater()?'상승':'점프';if(label!==jumpLabel){jumpLabel=label;const sm=$('jump').querySelector('small');if(sm)sm.textContent=label}}
function syncFly(){$('fly').textContent='비행 '+(fly?'ON':'OFF');$('fly').classList.toggle('active',fly);syncWaterControls();}
syncFly();setMode(mode);function toggleFly(){if(!IS_DEV){toast('비행과 창작 모드는 Developer만 사용할 수 있습니다.');return}if(mode!=='creative'){toast('비행은 창작 모드에서 가능합니다.');return}fly=!fly;player.vy=0;syncFly();toast(fly?'비행: SPACE 상승 · SHIFT 하강':'걷기 모드');if(isTouch&&fly)toast('비행: 상승·하강 버튼 사용')}
function resize(){let d=Math.min(devicePixelRatio||1,1.65),w=Math.round(canvas.clientWidth*d),h=Math.round(canvas.clientHeight*d);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}gl.viewport(0,0,w,h)}
function matmul(a,b){let c=new Float32Array(16);for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)c[j*4+i]+=a[k*4+i]*b[j*4+k];return c}
function vpMatrix(b,e,aspect,far=126){const {f,r,u}=b,dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),view=[r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-dot(r,e),-dot(u,e),dot(f,e),1];let s=1/Math.tan(70*Math.PI/360),near=.06;const proj=[s/aspect,0,0,0,0,s,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0];return matmul(proj,view)}
function attrib(i,n,stride,offset){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride,offset)}
// ---- 멀티: 다른 접속자 아바타·닉네임 표시 ----
function updateRemotePeers(dt){const peers=NET.peers;if(!peers||!peers.size)return;const k=Math.min(1,dt*9),now=performance.now();for(const [id,p] of peers){p.x+=(p.tx-p.x)*k;p.y+=(p.ty-p.y)*k;p.z+=(p.tz-p.z)*k;let da=p.tyaw-p.yaw;while(da>Math.PI)da-=TAU;while(da<-Math.PI)da+=TAU;p.yaw+=da*k;if(now-p.seen>45000)peers.delete(id)}}
function drawRemotePlayers(time){const peers=NET.peers;if(!peers||!peers.size)return;let data=[];const rdP=rdMeters()+CS;for(const p of peers.values()){if(Math.hypot(p.x-player.x,p.z-player.z)>rdP)continue;const sw=Math.sin(time*5+p.x)*.03,m={x:p.x,y:p.y,z:p.z,yaw:p.yaw,hurt:0,hostile:false};for(const j of [-1,1]){modelBox(data,m,j*.13-.08,.02,-.06+j*sw,.16,.5,.20,33);modelBox(data,m,j*.13-.08,.52,-.10+j*sw,.16,.55,.22,p.isDeveloper?35:36)}for(const j of [-1,1])modelBox(data,m,j*.36-.07,.55,-.07,.14,.48,.18,p.isDeveloper?36:35);modelBox(data,m,-.20,1.08,-.20,.40,.38,.40,33);modelBox(data,m,-.22,1.32,-.22,.44,.16,.46,32);modelBox(data,m,-.13,1.22,.20,.08,.055,.025,34);modelBox(data,m,.05,1.22,.20,.08,.055,.025,34);if(p.mode==='creative')modelBox(data,m,-.18,1.62,-.18,.36,.14,.36,19)}if(!data.length)return;gl.bindBuffer(gl.ARRAY_BUFFER,mobbuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);attrib(ws.p,3,28,0);attrib(ws.uv,2,28,12);attrib(ws.light,1,28,20);attrib(ws.water,1,28,24);gl.drawArrays(gl.TRIANGLES,0,data.length/7)}
function updateRemoteLabels(vp){const peers=NET.peers;if(!remoteLabels){const d=document.createElement('div');d.id='remoteLabels';d.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:1';const fr=$('isle-frame')||document.body;fr.appendChild(d);remoteLabels=d}if(!peers||!peers.size){if(remoteLabels.childElementCount)remoteLabels.replaceChildren();return}const w=canvas.clientWidth,h=canvas.clientHeight,seen=new Set();for(const p of peers.values()){if(Math.hypot(p.x-player.x,p.z-player.z)>rdMeters()+CS){const old=remoteLabels.querySelector('[data-pid="'+p.id+'"]');if(old)old.style.display='none';continue}seen.add(String(p.id));let el=remoteLabels.querySelector('[data-pid="'+p.id+'"]');if(!el){el=document.createElement('div');el.dataset.pid=p.id;el.style.cssText='position:absolute;transform:translate(-50%,-100%);white-space:nowrap;font-size:11px;font-weight:700;color:#fff;background:#0e2322cc;border:1px solid #ffffff55;border-radius:6px;padding:2px 6px;text-shadow:0 1px 2px #000';remoteLabels.appendChild(el)}const lb=(p.isDeveloper?'🛠 ':'')+p.nickname+(p.fly?' ✈':'');if(el.textContent!==lb)el.textContent=lb;const X=p.x,Y=p.y+2.05,Z=p.z,cx=vp[0]*X+vp[4]*Y+vp[8]*Z+vp[12],cy=vp[1]*X+vp[5]*Y+vp[9]*Z+vp[13],cw=vp[3]*X+vp[7]*Y+vp[11]*Z+vp[15];if(cw<=.02){el.style.display='none';continue}const sx=(cx/cw*.5+.5)*w,sy=(-cy/cw*.5+.5)*h;if(sx<-100||sx>w+100||sy<-40||sy>h+60){el.style.display='none';continue}el.style.display='block';el.style.left=sx.toFixed(1)+'px';el.style.top=sy.toFixed(1)+'px'}for(const el of [...remoteLabels.children])if(!seen.has(el.dataset.pid))el.remove()}
function render(time){resize();let b=basis(),e=eye(),aspect=canvas.width/canvas.height,vp=vpMatrix(b,e,aspect,rdFar());gl.clearColor(.73,.83,.81,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(sky);gl.bindBuffer(gl.ARRAY_BUFFER,skybuf);attrib(ss.p,2,0,0);gl.uniform3fv(ss.fw,b.f);gl.uniform3fv(ss.rt,b.r);gl.uniform3fv(ss.up,b.u);gl.uniform2f(ss.scale,Math.tan(70*Math.PI/360)*aspect,Math.tan(70*Math.PI/360));gl.uniform1f(ss.time,time);gl.uniform1f(ss.day,daylight());gl.drawArrays(gl.TRIANGLES,0,3);gl.disableVertexAttribArray(ss.p);
gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.useProgram(world);gl.uniformMatrix4fv(ws.vp,false,vp);gl.uniform3fv(ws.eye,e);gl.uniform1f(ws.time,time);gl.uniform1f(ws.day,daylight());gl.uniform1f(ws.fogK,rdFogK());gl.uniform3fv(ws.lamps,lightData());gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(ws.tex,0);
const rdNow=rdMeters();rdVisibleChunks=0;rdTotalChunks=chunks.size;
gl.bindBuffer(gl.ARRAY_BUFFER,oceanbuf);attrib(ws.p,3,28,0);attrib(ws.uv,2,28,12);attrib(ws.light,1,28,20);attrib(ws.water,1,28,24);gl.drawArrays(gl.TRIANGLES,0,oceanData.length/7);
for(const chunk of chunks.values()){const vis=chunk.count&&chunkNearestDist(chunk.cx,chunk.cz)<=rdNow;chunk.visible=!!vis;if(!vis)continue;rdVisibleChunks++;gl.bindBuffer(gl.ARRAY_BUFFER,chunk.buffer);attrib(ws.p,3,28,0);attrib(ws.uv,2,28,12);attrib(ws.light,1,28,20);attrib(ws.water,1,28,24);gl.drawArrays(gl.TRIANGLES,0,chunk.count)}drawCircuits();drawMobs(time);drawResidents(time);drawRemotePlayers(time);for(let i of [ws.p,ws.uv,ws.light,ws.water])gl.disableVertexAttribArray(i);
if(hit&&running){let {x,y,z}=hit,a=.003;const v=[[-a,-a,-a],[1+a,-a,-a],[1+a,1+a,-a],[-a,1+a,-a],[-a,-a,1+a],[1+a,-a,1+a],[1+a,1+a,1+a],[-a,1+a,1+a]].map(v=>[x+v[0],y+v[1],z+v[2]]),arr=[];for(const [i,j] of [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]])arr.push(...v[i],...v[j]);gl.disable(gl.CULL_FACE);gl.useProgram(line);gl.bindBuffer(gl.ARRAY_BUFFER,linebuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.DYNAMIC_DRAW);attrib(ls.p,3,0,0);gl.uniformMatrix4fv(ls.vp,false,vp);gl.drawArrays(gl.LINES,0,24);gl.disableVertexAttribArray(ls.p)}updateRemoteLabels(vp);
}
function tick(t){const dt=Math.min(.05,(t-(last||t))/1000);last=t;if(running){update(dt);updateFrontier(dt);workshopTick(dt);hit=pick();syncWaterControls()}updateRemotePeers(dt);if(started)NET.sendMove({x:player.x,y:player.y,z:player.z,yaw:player.yaw,mode,fly});if(dirty.size){const list=[];for(const key of dirty){const [cx,cz]=key.split(',').map(Number);list.push([chunkNearestDist(cx,cz),key,cx,cz])}list.sort((a,b)=>a[0]-b[0]);const budget=2;let built=0;for(const [,key,cx,cz] of list){if(built>=budget)break;dirty.delete(key);build(cx,cz);built++}}render(t/1000);if((rendered++%15)===0){$('status').textContent='X '+Math.floor(player.x)+'  ·  Y '+Math.floor(player.y)+'  ·  Z '+Math.floor(player.z)+'  |  '+changed+' 변경';syncHUD();let rn=running&&targetResident(hit),m=running&&(hit||rn);$('target').style.display=m?'block':'none';if(m)$('target').textContent=rn?rn.name+' · '+rn.job+' · 우클릭 거래':labelFor(hit);$('villageInfo').textContent=villageCompass();let rot=running&&hit&&(ORIENTED.has(hit.t)||hit.t===46);$('rotateBtn').classList.toggle('visible',!!rot);$('rotateBtn').textContent=hit&&hit.t===46?'간격 변경':'회전 ↻';$('workshopHint').style.display=rot?'block':'none';if(rot)$('workshopHint').textContent=hit.t===46?'Alt+우클릭 간격 · Shift+우클릭 배치':'R 회전 · Shift+우클릭 배치'}requestAnimationFrame(tick)}
function look(dx,dy,s=.0026){player.yaw=(player.yaw+dx*s)%TAU;player.pitch=clamp(player.pitch-dy*s,-Math.PI/2+.025,Math.PI/2-.025)}
let fallback=false,drag=null;
function play(){if(cursor||craftGrid.some(Boolean)){mcReturnCraft();mcReturnCursor()}started=true;running=true;inventoryOpen=false;chestLoaded=false;$('inventory').classList.add('hidden');$('modal').classList.add('hidden');keys.clear();if(!isTouch&&canvas.requestPointerLock){try{const p=canvas.requestPointerLock();if(p&&p.catch)p.catch(()=>{fallback=true;$('hint').textContent='마우스 드래그로 시점 · 클릭 파괴/설치 · WASD 이동'+(IS_DEV?' · F 비행':'')})}catch(e){fallback=true}}else if(!isTouch)fallback=true;canvas.focus()}
function pause(){running=false;miningHeld=false;keys.clear();joy.x=joy.y=0;touchJump=touchDown=false;jumpQueued=false;drag=null;$('nub').style.transform='';$('modal').classList.remove('hidden');$('modalTitle').textContent='잠시 휴식';$('start').textContent='탐험 계속하기';if(document.pointerLockElement===canvas)document.exitPointerLock();save(true)}
document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement===canvas){fallback=false;running=true;$('modal').classList.add('hidden')}else if(started&&!isTouch&&!fallback&&running)pause()});
document.addEventListener('pointerlockerror',()=>{if(started&&running){fallback=true;$('hint').textContent='마우스 드래그로 시점 · 클릭 파괴/설치 · WASD 이동'+(IS_DEV?' · F 비행':'')}});
document.addEventListener('mousemove',e=>{if(running&&document.pointerLockElement===canvas)look(e.movementX,e.movementY)});
document.addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)&&running)e.preventDefault();if(inventoryOpen){if(e.target&&['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)&&e.code!=='Escape')return;if(['Escape','KeyI','Tab'].includes(e.code)){e.preventDefault();closeInventory()}else if(/^Digit[1-9]$/.test(e.code)){select(+e.code.slice(-1)-1)}return}if(e.code==='Escape'&&running){pause();return}if(!running)return;if(['KeyI','Tab','KeyM'].includes(e.code)){e.preventDefault();openInventory(e.code==='KeyM'?'map':'items');return}keys.add(e.code);if(e.repeat)return;if(/^Digit[1-9]$/.test(e.code))select(+e.code.slice(-1)-1);if(e.code==='KeyF')toggleFly();if(e.code==='Space')jumpQueued=true;if(e.code==='KeyR'){rotateTarget()};if(e.code==='KeyE')save();if(e.code==='KeyQ')tryUse(pick())});
document.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();stopMining();joy.x=joy.y=0;touchJump=touchDown=false});canvas.addEventListener('contextmenu',e=>e.preventDefault());canvas.addEventListener('wheel',e=>{if(running){e.preventDefault();select(selected+(e.deltaY>0?1:-1))}},{passive:false});
canvas.addEventListener('pointerdown',e=>{if(!running)return;e.preventDefault();if(isTouch||fallback){drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false,button:e.button};canvas.setPointerCapture(e.pointerId)}else{if(e.button===2)action(true);else if(e.button===0)startMining()}});
canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId||!running)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>4)drag.moved=true;look(dx,dy,isTouch?.0048:.004)});
canvas.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;if(!isTouch&&!drag.moved)action(drag.button===2);drag=null});canvas.addEventListener('pointercancel',()=>{drag=null;stopMining()});document.addEventListener('pointerup',e=>{if(e.button===0)stopMining()});
let stickId=null;function stick(e){let r=$('stick').getBoundingClientRect(),x=e.clientX-(r.left+r.width/2),y=e.clientY-(r.top+r.height/2),max=r.width*.31,d=Math.hypot(x,y),scale=d>max?max/d:1;joy.x=x*scale/max;joy.y=y*scale/max;$('nub').style.transform='translate('+x*scale+'px,'+y*scale+'px)'}
$('stick').addEventListener('pointerdown',e=>{if(!running)return;e.preventDefault();stickId=e.pointerId;$('stick').setPointerCapture(e.pointerId);stick(e)});$('stick').addEventListener('pointermove',e=>{if(stickId===e.pointerId)stick(e)});for(const ev of ['pointerup','pointercancel','lostpointercapture'])$('stick').addEventListener(ev,e=>{if(stickId===e.pointerId){stickId=null;joy.x=joy.y=0;$('nub').style.transform=''}});
function hold(id,fn){let b=$(id);b.addEventListener('pointerdown',e=>{if(!running)return;e.preventDefault();b.setPointerCapture(e.pointerId);fn(true)});for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>fn(false))}
hold('jump',v=>{touchJump=v;if(v)jumpQueued=true});hold('down',v=>touchDown=v);hold('break',v=>{if(v)startMining();else stopMining()});$('place').onclick=()=>action(true);$('start').onclick=play;$('menu').onclick=pause;$('fly').onclick=toggleFly;$('save').onclick=()=>save();$('new').onclick=fresh;$('new').style.display='none';$('export').style.display='none';$('import').style.display='none';$('sound').onclick=()=>{audioOn=!audioOn;$('sound').textContent=audioOn?'효과음 끄기':'효과음 켜기';if(audioOn)beep(true)};
function syncInvSlots(){for(let i=0;i<9;i++)$('invBar').children[i].classList.toggle('chosen',i===selected)}
for(let i=0;i<9;i++){let b=document.createElement('button');b.textContent=String(i+1);b.onclick=()=>select(i);$('invBar').append(b)}syncInvSlots();
for(let k of ['items','craft','chest','quest','map','guide','trade','machine','sign'])$('tab-'+k).onclick=()=>{if(inventoryTab!==k){mcReturnCraft();mcReturnCursor();mcDrag=null}inventoryTab=k;invQuery='';invCategory='전체';$('invSearch').value='';$('invCategory').value='전체';renderInventory()};
if(typeof document.addEventListener==='function'){document.addEventListener('pointerup',e=>mcDocPointerUp(e));document.addEventListener('pointermove',e=>{mcPointer.x=e.clientX;mcPointer.y=e.clientY;mcPositionCursor()});document.addEventListener('pointercancel',()=>{mcDrag=null})}
for(const name of inventoryCategories){const opt=document.createElement('option');opt.value=opt.textContent=name;$('invCategory').append(opt)}$('invSearch').oninput=e=>{invQuery=e.target.value.trim();renderInventory()};$('invCategory').onchange=e=>{invCategory=e.target.value;renderInventory()};
$('rotateBtn').onclick=()=>{let h=pick();if(h?.t===46){let m=meta(index(h.x,h.y,h.z));m.period=m.period>=2.4?.4:(m.period||1.2)+.4;toast('펄스 간격 '+m.period.toFixed(1)+'초');save(true)}else rotateTarget()};$('placeToggle').onclick=()=>{placeOnly=!placeOnly;$('placeToggle').classList.toggle('active',placeOnly);toast(placeOnly?'배치 전용 ON':'배치 전용 OFF')};$('invClose').onclick=closeInventory;$('bagButton').onclick=()=>openInventory();$('modeButton').onclick=pause;$('modeSwitch').onclick=()=>{if(!IS_DEV){toast('창작 모드는 Developer만 가능합니다.');return}setMode(mode==='creative'?'survival':'creative');save(true)};
$('export').onclick=()=>toast('멀티 전용에서는 내보내기를 지원하지 않아요.');$('import').onclick=()=>toast('멀티 전용에서는 가져오기를 지원하지 않아요.');$('fileInput').onchange=null;
function applyRenderDistance(v,saveLs=true){renderDistance=clamp(Math.round(Number(v)||rdAutoDefault()),RD_MIN,RD_MAX);if(saveLs){try{if(typeof localStorage!=='undefined')localStorage.setItem(RD_KEY,String(renderDistance))}catch(_){}}const inp=$('rdRange'),out=$('rdVal');if(inp){try{inp.value=String(renderDistance)}catch(_){}}if(out)out.textContent=rdLabel()}
function setupRenderDistanceUI(){try{if(typeof document.querySelector!=='function')return;const host=document.querySelector('#modal .dialog');if(!host||typeof host.insertBefore!=='function')return;const box=document.createElement('div');box.className='rdBox';box.id='rdBox';const lab=document.createElement('label');lab.textContent='렌더 거리';lab.setAttribute('for','rdRange');const inp=document.createElement('input');inp.type='range';inp.id='rdRange';inp.min=String(RD_MIN);inp.max=String(RD_MAX);inp.step='1';inp.value=String(renderDistance);inp.addEventListener('input',()=>applyRenderDistance(inp.value));const out=document.createElement('span');out.id='rdVal';out.textContent=rdLabel();const hint=document.createElement('small');hint.textContent='청크 16m · 낮을수록 가볍고 빠릅니다 (기본: 모바일 2 / 데스크톱 3) · 단계 '+RD_MIN+'~'+RD_MAX;box.append(lab,inp,out,hint);const anchor=host.querySelector('.secondary')||host.querySelector('.note');if(anchor&&typeof host.insertBefore==='function')host.insertBefore(box,anchor);else host.append(box)}catch(_){}}
setupRenderDistanceUI();applyRenderDistance(renderDistance,false);
syncHUD();

addEventListener('pagehide',()=>{if(started)NET.flushNow(netState(),{keepalive:true,force:true})});document.addEventListener('visibilitychange',()=>{if(document.hidden&&started)NET.flushNow(netState(),{keepalive:true})});requestAnimationFrame(tick);
})();

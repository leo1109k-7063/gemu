// Browser-only ZIP reader. Central directory, stored/deflate, no encryption/ZIP64,
// CRC32, size limits and path checking. Does not load executable game content.
const MAX_FILE=8*1024*1024,MAX_TOTAL=50*1024*1024,MAX_FILES=256;
const ALLOWED=new Set('html htm css js mjs json txt csv xml png jpg jpeg webp gif svg ico avif mp3 wav ogg opus m4a mp4 webm woff woff2 ttf otf glb gltf bin wasm data map'.split(' '));
export function cleanPath(p){if(typeof p!=='string'||!p||p.length>200||!/^[a-zA-Z0-9_ .@+/-]+$/.test(p)||p.split('/').some(x=>!x||x==='.'||x==='..'||x.trim()!==x)||!ALLOWED.has(p.split('.').pop().toLowerCase()))throw Error('지원하지 않는 파일 경로 또는 유형: '+p);return p;}
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i&1)?(0xedb88320^(i>>>1)):(i>>>1);return i>>>0;});
function crc32(a){let c=0xffffffff;for(const x of a)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
async function inflate(compressed,limit){if(!globalThis.DecompressionStream)throw Error('ZIP을 풀 수 없는 브라우저입니다. 최신 Chrome/Edge 또는 개별 파일을 사용하세요.');const read=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();let sum=0;const parts=[];try{while(true){const {done,value}=await read.read();if(done)break;sum+=value.length;if(sum>limit){await read.cancel();throw Error('ZIP 압축 해제 크기 제한 초과');}parts.push(value);}}finally{read.releaseLock();}const b=new Uint8Array(sum);let i=0;for(const a of parts){b.set(a,i);i+=a.length;}return b;}
export async function unpackZip(file){
 if(file.size>MAX_TOTAL)throw Error('ZIP 최대 50 MiB');const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer);const U16=p=>v.getUint16(p,true),U32=p=>v.getUint32(p,true);
 let end=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--){if(U32(i)===0x06054b50&&i+22+U16(i+20)===b.length){end=i;break;}}
 if(end<0||U16(end+4)||U16(end+6)||U16(end+8)!==U16(end+10))throw Error('ZIP 구조 오류 또는 분할 ZIP');const count=U16(end+10), cdSize=U32(end+12), cd=U32(end+16);
 if(count>MAX_FILES+256||cd+cdSize>end||cd> end)throw Error('ZIP 파일 수/구조 제한');let ptr=cd,total=0;const files=[],seen=new Set(),decode=new TextDecoder('utf-8',{fatal:true});
 for(let n=0;n<count;n++){
 if(ptr+46>cd+cdSize||U32(ptr)!==0x02014b50)throw Error('ZIP 중앙 디렉터리 오류');
 const flags=U16(ptr+8),method=U16(ptr+10),crc=U32(ptr+16),packed=U32(ptr+20),size=U32(ptr+24),nl=U16(ptr+28),xl=U16(ptr+30),cl=U16(ptr+32),disk=U16(ptr+34),attr=U32(ptr+38),off=U32(ptr+42);
 if(ptr+46+nl+xl+cl>cd+cdSize||disk||flags&1||flags&0x40||![0,8].includes(method))throw Error('암호화/지원하지 않는 ZIP');
 const name=decode.decode(b.subarray(ptr+46,ptr+46+nl));ptr+=46+nl+xl+cl;
 if(((attr>>>16)&0xf000)===0xa000)throw Error('ZIP 심볼릭 링크 불가');
 if(name.endsWith('/'))continue;
 if(name.startsWith('__MACOSX/')||name.split('/').pop()==='.DS_Store')continue;
 cleanPath(name);if(seen.has(name))throw Error('중복 경로: '+name);seen.add(name);
 if(size>MAX_FILE||total+size>MAX_TOTAL||files.length>=MAX_FILES||off+30>cd||U32(off)!==0x04034b50)throw Error('ZIP 파일 수/용량/구조 제한');
 if(U16(off+6)!==flags||U16(off+8)!==method)throw Error('ZIP 로컬 헤더 오류');
 const lnl=U16(off+26),lxl=U16(off+28),start=off+30+lnl+lxl;if(start+packed>cd||decode.decode(b.subarray(off+30,off+30+lnl))!==name)throw Error('ZIP 파일 경로 불일치');
 const raw=b.subarray(start,start+packed),data=method===0?raw.slice():await inflate(raw,size);
 if(data.length!==size||crc32(data)!==crc)throw Error('ZIP CRC/크기 오류: '+name);
 files.push({path:name,data});total+=size;
 }
 if(ptr!==cd+cdSize||!files.length)throw Error('ZIP 내용 없음 또는 디렉터리 오류');
 return files;
}
export async function prepareFiles(list){
 if(!list.length)throw Error('파일을 선택하세요.');let files;
 if(list.length===1&&list[0].name.toLowerCase().endsWith('.zip'))files=await unpackZip(list[0]);
 else {files=[];let total=0;if(list.length>MAX_FILES)throw Error('최대 256개 파일');for(const f of list){const path=cleanPath(f.webkitRelativePath||f.name);total+=f.size;if(f.size>MAX_FILE||total>MAX_TOTAL)throw Error('파일 8 MiB / 프로젝트 버전 50 MiB 제한');files.push({path,data:new Uint8Array(await f.arrayBuffer())});}}
 // ZIPs with a single root folder may be retained as-is: relative paths still resolve.
 const paths=new Set();let total=0;for(const f of files){if(paths.has(f.path))throw Error('중복 경로');paths.add(f.path);total+=f.data.length;f.sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',f.data)),x=>x.toString(16).padStart(2,'0')).join('');}
 if(total===0||total>MAX_TOTAL||!files.some(f=>f.path.toLowerCase().endsWith('.html')))throw Error('실행 가능한 HTML 파일이 필요합니다.');
 return files;
}

import {getBankToken,getSession} from './game-api.js';
export const API='https://creater.leo-1109-k.workers.dev';
export const HOST='https://creative.leo-1109-k.workers.dev';
let auth=null, pending=null;
export async function studioSession(force=false){
 const bank=getBankToken(),owner=getSession()?.id;if(!bank||!owner){auth=null;throw new Error('LOGIN_REQUIRED');}
 if(!force&&auth?.bank===bank&&auth.expires_at>Date.now()/1000+15)return auth;
 if(!force&&pending?.bank===bank)return pending.promise;
 const promise=(async()=>{const r=await fetch(API+'/v1/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:bank})});const t=await r.json();if(!r.ok||!t.ok)throw new Error(t.message||'LOGIN_REQUIRED');if(getBankToken()!==bank)throw new Error('LOGIN_CHANGED');auth={...t,bank};return auth;})();
 pending={bank,promise};try{return await promise;}finally{if(pending?.promise===promise)pending=null;}
}
export async function studio(path,{method='GET',body,binary}={},retry=true){
 const bank=getBankToken();const session=await studioSession();if(!bank||getBankToken()!==bank||session.bank!==bank)throw new Error('LOGIN_CHANGED');const header={Authorization:'Bearer '+session.token};if(body!==undefined)header['Content-Type']='application/json';if(binary)header['Content-Type']='application/octet-stream';
 const r=await fetch(API+'/v1/'+path,{method,headers:header,body:binary?binary:body===undefined?undefined:JSON.stringify(body)});
 if(getBankToken()!==bank)throw new Error('LOGIN_CHANGED');if(r.status===401&&retry){await studioSession(true);if(getBankToken()!==bank)throw new Error('LOGIN_CHANGED');return studio(path,{method,body,binary},false);}
 const out=await r.json();if(!r.ok||!out.ok)throw new Error(out.message||'REQUEST_FAILED');return out;
}
export const post=(path,body)=>studio(path,{method:'POST',body});
export function friendly(e){const c=e?.message||String(e);return ({LOGIN_REQUIRED:'홈에서 먼저 로그인해 주세요.',MAIN_AUTH_FAILED:'계정 인증에 실패했습니다. SQL 119 적용 또는 재로그인을 확인해 주세요.',ORIGIN_FORBIDDEN:'Cloudflare의 ALLOWED_ORIGINS 설정을 확인하세요.',PROJECT_LIMIT:'초기 프로젝트 제한(5개)에 도달했습니다.',VERSION_LIMIT:'게임당 초기 버전 제한(5개)에 도달했습니다.',FILE_LIMIT:'파일 개수·용량 제한을 확인하세요.',STORAGE_USER_LIMIT:'회원당 창작 게임 저장 공간 100 MiB 제한입니다.',STORAGE_GLOBAL_LIMIT:'스튜디오 초기 저장 공간 한도에 도달했습니다.',SAVE_TOO_FAST:'저장이 너무 빠릅니다. 잠시 후 다시 시도하세요.',STORAGE_UPLOAD_FAILED:'Storage 업로드 실패: 버킷 및 서버 키를 확인하세요.',UPLOAD_INCOMPLETE:'누락된 파일이 있습니다.',SAVE_LIMIT:'저장 데이터 용량 또는 항목 제한에 도달했습니다.',DATABASE_ERROR:'제2 DB 설정 및 N05 적용을 확인하세요.'})[c]||c;}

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
export function friendly(e){const c=e?.message||String(e);return ({LOGIN_REQUIRED:'홈에서 먼저 로그인해 주세요.',MAIN_AUTH_FAILED:'계정 인증에 실패했습니다. SQL 119 적용 또는 재로그인을 확인해 주세요.',ORIGIN_FORBIDDEN:'Cloudflare의 ALLOWED_ORIGINS 설정을 확인하세요.',PROJECT_LIMIT:'초기 프로젝트 제한(5개)에 도달했습니다.',VERSION_LIMIT:'게임당 초기 버전 제한(5개)에 도달했습니다.',FILE_LIMIT:'파일 개수·용량 제한을 확인하세요.',STORAGE_USER_LIMIT:'회원당 창작 게임 저장 공간 100 MiB 제한입니다.',STORAGE_GLOBAL_LIMIT:'스튜디오 초기 저장 공간 한도에 도달했습니다.',SAVE_TOO_FAST:'저장이 너무 빠릅니다. 잠시 후 다시 시도하세요.',BAD_BLOCKS:'블록 설정을 확인하세요. 자동 이벤트는 60초 이상 및 저장 동작만 가능해요.',RATING_NOT_ELIGIBLE:'유효 플레이 1회와 활성 시간 2분이 필요합니다.',INVITE_INVALID:'초대가 만료되었거나 취소되었습니다.',INVITE_FULL:'초대 이용 한도에 도달했습니다.',VERSION_PUBLISHED:'공개 중인 버전을 비공개로 전환한 뒤 삭제하세요.',UPLOAD_BUSY:'파일 업로드 진행 중입니다. 중단했다면 최대 10분 후 재시도하거나 삭제하세요.',STORAGE_DELETE_FAILED:'Storage 삭제 실패. 다시 시도하세요.',GAME_HIDDEN:'공개 제한된 게임입니다.',DEV_ONLY:'개발자 권한이 필요합니다.',CREATOR_NOT_FOUND:'크리에이터 프로필을 찾을 수 없습니다.',GAME_FORBIDDEN:'이 게임에 접근할 수 없습니다.',STORAGE_UPLOAD_FAILED:'Storage 업로드 실패: 버킷 및 서버 키를 확인하세요.',UPLOAD_INCOMPLETE:'누락된 파일이 있습니다.',SAVE_LIMIT:'저장 데이터 용량 또는 항목 제한에 도달했습니다.',DATABASE_ERROR:'제2 DB 설정 및 N05~N07 적용을 확인하세요.',CONFIG_MAIN_SERVICE_KEY:'creater Worker의 MAIN_SERVICE_KEY 설정이 필요합니다.',MAIN_ECONOMY_ERROR:'제1 DB의 120번 SQL 및 서버 키 설정을 확인하세요.',BANK_NO_CASH:'현금이 부족합니다.',BANK_CASH_LIMIT:'현금 한도를 초과했습니다.',BANK_AUTH_REQUIRED:'로그인 인증이 만료되었습니다. 다시 로그인하세요.',BAD_BUTTER_AMOUNT:'1~1,000묶음 중 선택하세요.',NOT_ENOUGH_BUTTER:'보유 버터가 부족합니다.',SELF_DONATION:'자신에게는 후원할 수 없습니다.',REQUEST_CONFLICT:'같은 구매 요청의 값이 달라졌습니다.'})[c]||c;}

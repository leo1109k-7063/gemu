import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { getBankToken } from './game-api.js?v=20261208bank1';
async function call(name, args={}) {
  const token=getBankToken();
  if(!token) throw new Error('BANK_AUTH_REQUIRED');
  const response=await fetch(`${SUPABASE_URL.replace(/\/$/,'')}/rest/v1/rpc/${name}`, {
    method:'POST', headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`,'Content-Type':'application/json'},
    body:JSON.stringify({p_token:token,...args})
  });
  const data=await response.json();
  if(!response.ok || !data?.ok) throw new Error(data?.message || '요청 실패');
  return data;
}
export const testerStatus=()=>call('gemu_tester_status_20261209');
export const testerList=(query,after)=>call('gemu_tester_list_20261209',{p_query:query,p_after:after});
export const testerSet=(id,enabled)=>call('gemu_tester_set_20261209',{p_target:id,p_enabled:enabled});
export function testerError(error){
  const msg=String(error?.message||'');
  if(msg.includes('BANK_AUTH_REQUIRED')) return '홈에서 다시 로그인해 주세요.';
  if(msg.includes('TESTER_DEV_ONLY')) return '개발자 권한이 없습니다.';
  return '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}
